// SPDX-License-Identifier: MIT
const rampHex=/^#[0-9a-f]{6}$/i;
const rampLimit=32;
const rampPresets=[
  ['Daybreak','#182751','#7447b2','#f47476','#ffdc94'],
  ['Glacier','#073460','#0882af','#46dbcd','#d5ffeb'],
  ['Iris','#210d61','#5248f3','#b584ff','#fbe4fb'],
  ['Ember','#330513','#d33119','#ff882e','#ffe778'],
  ['Pine','#062d35','#108266','#b0db6d','#f1f9c2'],
  ['Rose','#550834','#da3978','#ffc3c1'],
  ['Brass','#512913','#f5c261','#fff6b4','#bd742d','#592b15'],
  ['Grayscale','#000000','#ffffff']
];
function rampStops(colors){
  return colors.map((color,i)=>({color:color.toLowerCase(),at:Math.round(i*1000/(colors.length-1))/10}));
}
export function defaultRamp(){
  return {type:'linear',angle:0,x:50,y:50,scale:100,stops:rampStops(rampPresets[0].slice(1))};
}
export function validateRamp(raw){
  const valid=(n,lo=0,hi=100)=>Number.isFinite(n)&&n>=lo&&n<=hi;
  const {type,angle,x,y,scale,stops}=raw||{};
  if(!['linear','radial'].includes(type)||!valid(angle,0,360)||!valid(x)||!valid(y)||!valid(scale,10,300))
    throw Error('Invalid gradient geometry.');
  if(!Array.isArray(stops)||stops.length<2||stops.length>rampLimit)throw Error('Use 2 to 32 gradient stops.');
  const clean=Array.from(stops,stop=>{
    if(!valid(stop?.at)||typeof stop.color!=='string'||!rampHex.test(stop.color))throw Error('Invalid gradient stop.');
    return {at:stop.at,color:stop.color.toLowerCase()};
  });
  return {type,angle,x,y,scale,stops:clean.sort((a,b)=>a.at-b.at)};
}

// Coordinates use the unit bounding box of the painted object. The length
// of the projected diagonal covers all four corners at any linear angle.
export function rampGeometry({type,angle,x,y,scale}){
  const cx=x/100,cy=y/100,r=scale/200;
  if(type==='radial')return {cx,cy,r};
  const radians=angle*Math.PI/180;
  const dx=Math.cos(radians),dy=Math.sin(radians),half=(Math.abs(dx)+Math.abs(dy))*r;
  const round=n=>Math.round(n*1e10)/1e10;
  return {x1:round(cx-half*dx),y1:round(cy-half*dy),x2:round(cx+half*dx),y2:round(cy+half*dy)};
}
export function canvasRamp(ctx,width,height,ramp){
  const {cx,cy,r,x1,y1,x2,y2}=rampGeometry(ramp);
  const g=ramp.type==='radial'?
    ctx.createRadialGradient(cx*width,cy*height,0,cx*width,cy*height,r*Math.max(width,height)):
    ctx.createLinearGradient(x1*width,y1*height,x2*width,y2*height);
  for(const stop of ramp.stops)g.addColorStop(stop.at/100,stop.color);
  return g;
}

export function mountRamp(host,{change,preview,palettes=[]}){
  const ui=document.createElement('div');
  ui.className='je-ramp';ui.tabIndex=-1;
  ui.innerHTML=`
    <div class="jr-mode" role="group" aria-label="Gradient type">
      <button type="button" data-ramp="linear">Linear</button>
      <button type="button" data-ramp="radial">Radial</button>
      <button type="button" data-ramp="reverse" title="Reverse gradient" aria-label="Reverse gradient">Reverse</button>
    </div>
    <div class="jr-presets" role="group" aria-label="Gradient presets"></div>
    <select aria-label="Gradient preset"><option value="">More gradients…</option></select>
    <div class="jr-origin" title="Drag to set the gradient center">
      <canvas width="600" height="160" aria-label="Gradient preview"></canvas><i></i>
    </div>
    <div class="jr-track" role="group" aria-label="Gradient stops" title="Click to add a stop. Drag stops or use arrow keys to move them."></div>
    <div class="jr-actions">
      <select aria-label="Active gradient stop" title="Choose a color stop"></select>
      <button type="button" data-ramp="add" title="Add gradient stop" aria-label="Add gradient stop">+</button>
      <button type="button" data-ramp="remove" title="Remove gradient stop" aria-label="Remove gradient stop">−</button>
    </div>
    <div class="jr-stop">
      <input type="color" aria-label="Gradient stop color">
      <input type="text" maxlength="7" aria-label="Gradient stop hex color" spellcheck="false" autocomplete="off">
      <label><input type="number" aria-label="Gradient stop position" min="0" max="100" step="any" data-range="at">%</label>
    </div>
    <div class="jr-settings">
      ${[['angle','Angle','°',0,360],['scale','Scale','%',10,300],['x','X','%',0,100],['y','Y','%',0,100]]
        .map(([key,name,unit,min,max])=>'<label>'+name+'<input aria-label="Gradient '+name+'" data-range="'+key+'" type="number" min="'+min+'" max="'+max+'" step="any">'+unit+'</label>').join('')}
    </div>`;
  host.replaceChildren(ui);
  const $=selector=>ui.querySelector(selector),btn=key=>$('[data-ramp="'+key+'"]');
  const canvas=$('canvas'),origin=$('.jr-origin'),track=$('.jr-track'),presets=$('.jr-presets'),more=$('select');
  const hex=$('[type=text]'),color=$('[type=color]'),fields=[...ui.querySelectorAll('[data-range]')];
  const marks=new Map(),picker=$('.jr-actions select');
  let data=defaultRamp(),selected=data.stops[0],drag=null,original=null,initialIndex=0;
  picker.onchange=()=>{
    selected=data.stops[picker.selectedIndex];draw();
  };
  const validate=()=>validateRamp(data);
  const index=()=>data.stops.indexOf(selected);
  const limit=(n,min=0,max=100)=>Math.max(min,Math.min(max,n));
  function draw(editing=null){
    const ctx=canvas.getContext('2d');
    ctx.save();ctx.scale(canvas.width,canvas.height);
    ctx.fillStyle=canvasRamp(ctx,1,1,data);ctx.fillRect(0,0,1,1);ctx.restore();
    const point=$('.jr-origin i');
    point.style.left=data.x+'%';point.style.top=data.y+'%';
    for(const t of ['linear','radial'])btn(t).setAttribute('aria-pressed',String(data.type===t));
    btn('add').disabled=data.stops.length>=rampLimit;
    btn('remove').disabled=data.stops.length<=2;
    // A list keeps stops reachable even when several overlap at a hard edge.
    if(picker.length!==data.stops.length){
      picker.replaceChildren(...data.stops.map((_,i)=>new Option('Stop '+(i+1)+' of '+data.stops.length,String(i))));
    }
    picker.selectedIndex=index();
    if(editing!==color)color.value=selected.color;
    if(editing!==hex)hex.value=selected.color.toUpperCase();
    for(const field of fields){
      const key=field.dataset.range;
      if(editing!==field)field.value=key==='at'?selected.at:data[key];
      field.disabled=key==='angle'&&data.type==='radial';
    }
    track.style.backgroundImage='linear-gradient(to right,'+data.stops.map(s=>s.color+' '+s.at+'%').join(',')+')';
    for(const [stop,mark] of marks)if(!data.stops.includes(stop)){mark.remove();marks.delete(stop)}
    data.stops.forEach((stop,i)=>{
      let mark=marks.get(stop);
      if(!mark){
        mark=document.createElement('button');mark.type='button';
        mark.setAttribute('role','slider');mark.setAttribute('aria-valuemin','0');mark.setAttribute('aria-valuemax','100');
        mark.onfocus=()=>{if(selected!==stop){selected=stop;draw()}};
        mark.onkeydown=e=>stepStop(e,stop);
        mark.onkeyup=()=>{if(original)commit()};
        mark.onblur=()=>{if(!drag&&original)commit()};
        marks.set(stop,mark);track.append(mark);
      }
      mark.tabIndex=stop===selected?0:-1;
      mark.style.left=stop.at+'%';mark.style.setProperty('--stop',stop.color);
      mark.setAttribute('aria-label','Gradient stop '+(i+1));
      mark.setAttribute('aria-valuenow',stop.at);
      mark.setAttribute('aria-valuetext',stop.at+'%, '+stop.color);
      mark.title=stop.color.toUpperCase()+' · '+stop.at+'%';
    });
  }
  function begin(){
    if(!original){original=validate();initialIndex=index()}
  }
  function show(editing){
    data.stops.sort((a,b)=>a.at-b.at);
    draw(editing);preview?.(validate());
  }
  function commit(){
    original=null;data.stops.sort((a,b)=>a.at-b.at);
    draw();change(validate());
  }
  function cancel(){
    if(!original)return;
    data=original;original=null;selected=data.stops[initialIndex];drag=null;
    draw();preview?.(null);
  }
  function add(at){
    if(data.stops.length>=rampLimit)return;
    const stops=data.stops;
    if(at==null){
      const points=[0,...stops.map(s=>s.at),100];let gap=0;
      for(let i=1;i<points.length;i++)if(points[i]-points[i-1]>gap){
        gap=points[i]-points[i-1];at=Math.round((points[i]+points[i-1])*5)/10;
      }
    }
    const left=stops.findLast(s=>s.at<=at)||stops[0],right=stops.find(s=>s.at>=at)||stops.at(-1);
    const fraction=limit((at-left.at)/(right.at-left.at||1),0,1);
    const mix=[1,3,5].map(i=>{
      const lo=parseInt(left.color.slice(i,i+2),16),hi=parseInt(right.color.slice(i,i+2),16);
      return Math.round(lo+(hi-lo)*fraction).toString(16).padStart(2,'0');
    });
    selected={at,color:'#'+mix.join('')};stops.push(selected);
  }
  function remove(){
    if(data.stops.length<=2)return;
    const i=index();data.stops.splice(i,1);selected=data.stops[i]||data.stops.at(-1);commit();
  }
  function stepStop(e,stop){
    const key=e.key;
    if(key==='Delete'||key==='Backspace'){e.preventDefault();remove();marks.get(selected).focus();return}
    if(key==='PageUp'||key==='PageDown'){
      e.preventDefault();
      selected=data.stops[limit(index()+(key==='PageUp'?-1:1),0,data.stops.length-1)];
      draw();marks.get(selected).focus();return;
    }
    const amount=e.shiftKey?10:1;
    const moves={ArrowRight:amount,ArrowLeft:-amount,ArrowUp:amount,ArrowDown:-amount,Home:-100,End:100};
    if(!Object.hasOwn(moves,key))return;
    e.preventDefault();begin();stop.at=limit(stop.at+moves[key]);show();
  }
  const position=(v,start,size)=>Math.round(limit((v-start)*100/size)*10)/10;
  for(const el of [origin,track]){
    function move(e){
      const b=el.getBoundingClientRect(),x=position(e.clientX,b.left,b.width);
      if(el===origin){data.x=x;data.y=position(e.clientY,b.top,b.height)}
      else selected.at=drag.offset===undefined?x:position(e.clientX,drag.offset,b.width);
      show();
    }
    el.onpointerdown=e=>{
      if(e.button!==0||drag||ui.closest('fieldset:disabled'))return;
      e.preventDefault();
      if(ui.contains(document.activeElement))document.activeElement.blur();
      const hit=[...marks].find(([,b])=>b===e.target)?.[0];
      if(!hit&&el===track&&btn('add').disabled)return;
      ui.focus({preventScroll:true});el.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,el};
      if(hit){
        selected=hit;draw();marks.get(hit).focus({preventScroll:true});
        drag.offset=e.clientX-hit.at*el.getBoundingClientRect().width/100;
        return;
      }
      begin();
      if(el===track){
        const b=el.getBoundingClientRect();
        add(position(e.clientX,b.left,b.width));
      }
      move(e);
    };
    el.onpointermove=e=>{
      if(drag?.id!==e.pointerId||drag.el!==el)return;
      begin();move(e);
    };
    el.onpointerup=e=>{
      if(drag?.id!==e.pointerId||drag.el!==el)return;
      drag=null;if(original)commit();
    };
    el.onpointercancel=el.onlostpointercapture=e=>{
      if(drag?.id===e.pointerId&&drag.el===el){drag=null;cancel()}
    };
  }
  for(const field of [...fields,color,hex]){
    field.oninput=()=>{
      const key=field.dataset.range;
      if(key){
        if(!field.value||!field.checkValidity())return;
        begin();(key==='at'?selected:data)[key]=field.valueAsNumber;
      }else{
        const value=field.value.startsWith('#')?field.value:'#'+field.value;
        if(!rampHex.test(value))return;
        begin();selected.color=value.toLowerCase();
      }
      show(field);
    };
    field.onchange=field.onblur=()=>{if(original)commit();else draw()};
    field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();field.blur()}};
  }
  for(const t of ['linear','radial'])btn(t).onclick=()=>{data.type=t;commit()};
  btn('reverse').onclick=()=>{
    data.stops.reverse();for(const s of data.stops)s.at=Math.round((100-s.at)*1e8)/1e8;commit();
  };
  btn('add').onclick=()=>{add();commit();marks.get(selected).focus()};
  btn('remove').onclick=remove;
  function preset(colors){
    data.stops=rampStops(colors);selected=data.stops[0];commit();
  }
  for(const [name,...colors] of rampPresets){
    const swatch=document.createElement('button');swatch.type='button';
    swatch.title=name;swatch.setAttribute('aria-label',name+' gradient');
    swatch.style.backgroundImage='linear-gradient(115deg,'+colors.join(',')+')';
    swatch.onclick=()=>preset(colors);presets.append(swatch);
  }
  const extras=palettes.filter(p=>Array.isArray(p.colors)&&p.colors.length>=2&&p.colors.every(c=>rampHex.test(c)));
  extras.forEach((p,i)=>more.add(new Option(p.name,String(i))));
  more.hidden=!extras.length;
  more.onchange=()=>{if(more.value!=='')preset(extras[+more.value].colors.slice(0,rampLimit));more.value=''};
  ui.addEventListener('click',e=>e.stopPropagation());
  ui.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'&&(original||drag)){e.preventDefault();drag=null;cancel()}
  });
  draw();
  return {set(value){
    const next=value?validateRamp(value):defaultRamp();
    if(JSON.stringify(next)===JSON.stringify(data))return;
    const i=index();original=drag=null;data=next;
    selected=data.stops[Math.max(0,Math.min(data.stops.length-1,i))];draw();
  }};
}
