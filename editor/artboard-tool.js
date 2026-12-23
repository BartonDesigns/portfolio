// SPDX-License-Identifier: MIT
// An editor-only overlay. Entries in layout() are in outer SVG coordinates,
// while labels, handles and the live measurement badge stay in screen pixels.
const NS='http://www.w3.org/2000/svg';
const limit=16384;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const round=v=>Math.round(v*1000)/1000;
const position=(event,inverse)=>new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse);
const pointIn=(p,b)=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;
function node(tag,attrs,text){
  const el=document.createElementNS(NS,tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  if(text!=null)el.textContent=text;
  return el;
}

function resize(b,edge,dx,dy,constrain){
  const hx=edge.includes('w')?-1:edge.includes('e')?1:0;
  const hy=edge.includes('n')?-1:edge.includes('s')?1:0;
  let w=b.w+hx*dx,h=b.h+hy*dy;
  if(constrain){
    // Project a corner drag onto the original diagonal. An edge handle
    // changes the other dimension symmetrically about the center.
    const ratio=hx&&hy?(w*b.w+h*b.h)/(b.w*b.w+b.h*b.h):hx?w/b.w:h/b.h;
    const scale=clamp(ratio,1/Math.min(b.w,b.h),limit/Math.max(b.w,b.h));
    w=b.w*scale;h=b.h*scale;
  }
  w=round(clamp(w,1,limit));h=round(clamp(h,1,limit));
  return {x:round(b.x+(1-hx)*(b.w-w)/2),y:round(b.y+(1-hy)*(b.h-h)/2),w,h};
}

function geometry(d,e){
  const p=position(e,d.inverse),origin=d.source;
  let dx=p.x-d.start.x,dy=p.y-d.start.y;
  if(d.handle)return resize(origin,d.handle,dx,dy,e.shiftKey);
  if(!origin){
    const w=round(clamp(e.shiftKey?Math.max(Math.abs(dx),Math.abs(dy)):Math.abs(dx),1,limit));
    const h=e.shiftKey?w:round(clamp(Math.abs(dy),1,limit));
    return {x:round(d.start.x-(dx<0?w:0)),y:round(d.start.y-(dy<0?h:0)),w,h};
  }
  if(e.shiftKey){
    if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;
  }
  return {x:round(origin.x+dx),y:round(origin.y+dy),w:origin.w,h:origin.h};
}

export function mountArtboardTool({board,svg,layout,enabled,activate,commit,create,dirty,status}){
  const root=node('g',{class:'ve-at-layer'}),frames=node('g',{}),ghost=node('g',{'aria-hidden':'true'});
  const readout=document.createElement('span');
  readout.className='ve-at-readout';readout.hidden=true;
  board.append(readout);
  root.append(frames,ghost);svg.append(root);
  const measure=document.createElement('canvas').getContext('2d');
  measure.font='600 11px system-ui,sans-serif';
  const coarse=matchMedia('(pointer:coarse)');
  const controller=new AbortController();
  const on=(target,type,fn)=>target.addEventListener(type,fn,{capture:true,signal:controller.signal});
  let drag=null,lastTap=null,lastFocus=null,disposed=false;

  function label(b,width){
    const number=String(b.index+1).padStart(2,'0');
    const full=number+' · '+b.name;
    const max=Math.max(28,Math.min(width,244))-14;
    let title=full;
    if(measure.measureText(title).width>max){
      const chars=Array.from(full);
      let low=number.length,high=chars.length;
      while(low+1<high){
        const n=Math.floor((low+high)/2);
        if(measure.measureText(chars.slice(0,n).join('')+'…').width>max)high=n;
        else low=n;
      }
      title=low>number.length+3?chars.slice(0,low).join('')+'…':number;
    }
    const group=node('g',{class:'ve-at-label','data-artboard-label':b.id,role:'button',
      tabindex:0,'aria-label':'Artboard '+(b.index+1)+', '+b.name,'aria-pressed':!!b.active});
    group.append(node('title',{},full+' · Double-click to fit'),
      node('rect',{x:0,y:-28,width:Math.ceil(measure.measureText(title).width)+14,height:20,rx:5}),
      node('text',{x:7,y:-14},title));
    return group;
  }
  function handles(g,w,h){
    for(const edge of ['nw','n','ne','e','sw','w','s','se']){
      if(edge!=='se'&&(w<26||h<26))continue;
      if(edge.length===1&&(edge==='n'||edge==='s'?w:h)<48)continue;
      const x=edge.includes('w')?0:edge.includes('e')?w:w/2;
      const y=edge.includes('n')?0:edge.includes('s')?h:h/2;
      const handle=node('g',{class:'ve-at-handle','data-artboard-handle':edge,
        transform:'translate('+x+' '+y+')',cursor:edge+'-resize','aria-hidden':'true'});
      handle.append(node('rect',{x:-4,y:-4,width:8,height:8,rx:1.5}),
        node('circle',{r:coarse.matches?13:8,fill:'transparent'}));
      g.append(handle);
    }
  }
  function paint(){
    if(disposed)return;
    const tool=enabled();
    board.classList.toggle('ve-at-editing',tool);
    if(!tool&&drag)cancel();
    if(root!==svg.lastElementChild)svg.append(root);
    frames.replaceChildren();
    const list=layout();
    if(!tool&&list.length<=1)return;
    const matrix=svg.getScreenCTM();
    if(!matrix)return;
    const px=1/Math.hypot(matrix.a,matrix.b);
    if(!Number.isFinite(px))return;
    // Keep selection handles accessible where artboards overlap.
    const sorted=list.map((entry,index)=>({index,...entry})).sort((a,b)=>Number(!!a.active)-Number(!!b.active));
    for(const b of sorted){
      const w=b.w/px,h=b.h/px;
      const group=node('g',{class:'ve-at-frame'+(b.active?' ve-at-current':''),'data-artboard-id':b.id,
        transform:'translate('+b.x+' '+b.y+') scale('+px+')'});
      group.append(node('rect',{class:'ve-at-edge',width:w,height:h,'aria-hidden':'true'}));
      group.append(label(b,w));
      if(tool&&b.active)handles(group,w,h);
      frames.append(group);
    }
    if(drag?.box)preview();
  }

  function preview(){
    const {box:b,operation,clientX,clientY,source,offset}=drag;
    const name={move:'Move',duplicate:'Duplicate',resize:'Resize',create:'New artboard'}[operation];
    ghost.replaceChildren(node('rect',{class:'ve-at-ghost',x:b.x+offset.x,y:b.y+offset.y,width:b.w,height:b.h,
      'vector-effect':'non-scaling-stroke'}));
    board.dataset.artboardDrag=operation;
    readout.textContent=name+'   '+(operation==='move'||operation==='duplicate'?
      'ΔX '+round(b.x-source.x)+'   ΔY '+round(b.y-source.y):b.w+' × '+b.h);
    readout.hidden=false;
    const bounds=board.getBoundingClientRect();
    const x=clientX-bounds.left,y=clientY-bounds.top;
    const maxX=bounds.width-readout.offsetWidth-5,maxY=bounds.height-readout.offsetHeight-5;
    readout.style.left=Math.max(5,Math.min(maxX,x+14))+'px';
    readout.style.top=Math.max(5,Math.min(maxY,y+40<=bounds.height?y+14:y-38))+'px';
  }
  function cancel(){
    const previous=drag;
    drag=null;
    ghost.replaceChildren();readout.hidden=true;
    delete board.dataset.artboardDrag;
    if(previous&&board.hasPointerCapture(previous.pointer))board.releasePointerCapture(previous.pointer);
    return !!previous;
  }
  function report(error){
    cancel();status(error.message||String(error));
  }
  function hit(e,p){
    const id=e.target.closest?.('.ve-at-frame')?.dataset.artboardId;
    const boards=layout();
    if(id!=null)return boards.find(b=>String(b.id)===id);
    return boards.find(b=>b.active&&pointIn(p,b))||boards.findLast(b=>pointIn(p,b));
  }
  function stop(e){e.preventDefault();e.stopImmediatePropagation()}
  function focus(id){
    lastTap=null;
    lastFocus={id,time:performance.now()};
    activate(id,true);
  }
  function down(e){
    if(e.button!==0||e.defaultPrevented||board.matches('[data-hand],[data-zoom-tool]'))return;
    const tool=enabled(),isLabel=!!e.target.closest?.('.ve-at-label');
    if(!tool&&!isLabel)return;
    stop(e);
    if(drag||dirty()||e.isPrimary===false&&e.pointerType==='touch')return;
    try{
      // Snapshot before activation, which can synchronously re-render the SVG.
      const inverse=svg.getScreenCTM().inverse(),start=position(e,inverse);
      if(!Number.isFinite(start.x)||!Number.isFinite(start.y))return;
      const entry=hit(e,start);
      const source=entry&&{...entry};
      const handle=e.target.closest?.('.ve-at-handle')?.dataset.artboardHandle;
      const tap=source&&!handle&&lastTap?.id===source.id&&performance.now()-lastTap.time<450&&
        Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<6;
      lastTap=null;
      svg.focus({preventScroll:true});
      if(tap&&!tool){focus(source.id);return}
      const offset={x:0,y:0};
      if(source&&!source.active){
        activate(source.id);
        // A new active artboard can shift the SVG origin. Preview in the
        // new frame but commit coordinates relative to the original one.
        const current=layout().find(b=>b.id===source.id);
        if(!current)return;
        offset.x=current.x-source.x;offset.y=current.y-source.y;
      }
      if(!tool){
        if(source)lastTap={id:source.id,time:performance.now(),x:e.clientX,y:e.clientY};
        return;
      }
      // A rapid second press can be a drag after selection. Only count it
      // as a double click when the pointer is released without moving.
      drag={pointer:e.pointerId,source,handle,inverse,start,offset,tap,x:e.clientX,y:e.clientY,duplicate:e.altKey};
      // Real pointers are captured on the stable board, never on a handle
      // which can be replaced when the active artboard changes.
      if(e.isTrusted)board.setPointerCapture(e.pointerId);
    }catch(error){report(error)}
  }
  function update(e){
    const d=drag;
    if(!d.box&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<3)return;
    d.clientX=e.clientX;d.clientY=e.clientY;
    d.operation=!d.source?'create':d.handle?'resize':d.duplicate||e.altKey?'duplicate':'move';
    d.box=geometry(d,e);
    preview();
  }
  function track(e){
    if(!drag||drag.pointer!==e.pointerId)return;
    stop(e);
    try{
      if(!enabled()||dirty())return cancel();
      update(e);
      if(e.type!=='pointerup')return;
      const {box,source,handle,operation,tap}=drag;
      cancel();
      if(!box){
        if(tap){focus(source.id);return}
        if(source&&!handle)lastTap={id:source.id,time:performance.now(),x:e.clientX,y:e.clientY};
        return;
      }
      if(!source)create(box);
      else if(operation==='duplicate'||Object.keys(box).some(k=>box[k]!==source[k]))commit(source.id,box,operation);
    }catch(error){report(error)}
  }
  on(board,'pointerdown',down);
  on(window,'pointermove',track);
  on(window,'pointerup',track);
  for(const type of ['pointercancel','lostpointercapture'])on(board,type,e=>{
    if(drag?.pointer===e.pointerId)cancel();
  });
  on(window,'blur',()=>{lastTap=null;cancel()});
  on(window,'keydown',e=>{
    if(drag&&e.key==='Escape'){stop(e);cancel();return}
    const label=e.target.closest?.('.ve-at-label');
    if(label&&root.contains(label)&&['Enter',' '].includes(e.key)){
      stop(e);
      if(dirty())return;
      const b=layout().find(b=>String(b.id)===label.dataset.artboardLabel);
      if(b)try{svg.focus({preventScroll:true});activate(b.id,e.key==='Enter')}catch(error){report(error)}
    }
  });
  on(board,'dblclick',e=>{
    if(!enabled()&&!e.target.closest?.('.ve-at-label'))return;
    stop(e);
    if(dirty()||board.matches('[data-hand],[data-zoom-tool]'))return;
    try{
      const b=hit(e,position(e,svg.getScreenCTM().inverse()));
      if(b&&!(lastFocus?.id===b.id&&performance.now()-lastFocus.time<500)){cancel();focus(b.id)}
    }catch(error){report(error)}
  });
  function destroy(){
    disposed=true;controller.abort();cancel();
    board.classList.remove('ve-at-editing');
    root.remove();readout.remove();
  }
  return {paint,cancel,destroy};
}
