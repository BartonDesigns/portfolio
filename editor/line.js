// SPDX-License-Identifier: MIT
// Distance is measured in CSS pixels. Sample frequency never sets the
// stabilizer strength. Save the resulting points, not a device-dependent filter.
export const linePresets={Smooth:[88,0],Natural:[35,0],Rugged:[5,90]};
export const linePanel=`<div class="line-feel" role="group" aria-label="Line feel">
  <div class="line-choices">${Object.keys(linePresets).map((name,i)=>
    '<button type="button" data-feel="'+name+'" aria-pressed="'+(i===1)+'">'+
    '<svg viewBox="0 0 60 14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="'+
    ['M2 11 C20 -7 39 20 58 3','M2 11 Q11 3 18 4 T32 8 Q39 11 44 8 T58 3','M2 11 L8 6 10 8 15 3 21 5 24 3 26 7 29 6 32 10 37 8 40 12 44 7 48 9 53 4 55 6 58 3'][i]+'"/></svg>'+name+'</button>').join('')}
  </div>
  <div class="line-tuning">${['Smoothing','Roughness'].map((label,i)=>
    '<label>'+label+'<span data-meter="'+i+'">'+linePresets.Natural[i]+'%</span><input type="range" min="0" max="100" value="'+linePresets.Natural[i]+'" data-line="'+i+'" aria-label="'+label+'"></label>').join('')}</div>
</div>`;
export const lineStyles=`
.line-feel{min-width:0;margin:2px 0 6px}
.line-feel .line-choices,.line-feel .line-tuning{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.line-feel .line-choices button{font-size:12px;line-height:1.2;display:grid;justify-items:center;align-content:center;gap:2px;min-height:43px;padding:4px 1px;min-width:0}
.line-feel .line-choices svg{width:54px;max-width:90%;height:13px;pointer-events:none}
.line-feel .line-tuning{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:7px}
.line-feel .line-tuning label{display:grid;grid-template-columns:1fr auto;gap:2px;min-width:0;font-size:12px;align-items:center}
.line-feel .line-tuning span{font-size:11px;font-variant-numeric:tabular-nums;color:#616773}
.line-feel .line-tuning input[type=range]{grid-column:1/-1;width:100%;min-width:0;height:25px;min-height:25px;padding:0;margin:0;border:0;accent-color:#3853d9}
`;
export function bindFeel(root,update){
  const find=s=>root.querySelector(s);
  const sliders=[0,1].map(i=>find('[data-line="'+i+'"]'));
  let values=linePresets.Natural.slice();
  const read=()=>({smooth:values[0],rough:values[1]});
  function sync(){
    sliders.forEach((slider,i)=>{
      slider.value=String(values[i]);
      find('[data-meter="'+i+'"]').textContent=values[i]+'%';
    });
    for(const [k,pair] of Object.entries(linePresets))
      find('[data-feel="'+k+'"]').setAttribute('aria-pressed',String(values.every((v,i)=>pair[i]===v)));
  }
  sliders.forEach((slider,i)=>slider.oninput=()=>{values[i]=+slider.value;sync();update(read())});
  for(const [k,pair] of Object.entries(linePresets)){
    find('[data-feel="'+k+'"]').onclick=e=>{e.stopPropagation();values=pair.slice();sync();update(read())};
  }
  sync();
  return read;
}

// The two noise bands follow distance along the line. A new pointer event
// cannot reroll the preceding part of a stroke.
function lineNoise(t,seed){
  const random=i=>{
    let x=Math.imul(i+seed,0x45d9f3b);
    x=Math.imul(x^(x>>>16),0x45d9f3b);
    return ((x^(x>>>16))>>>0)/2147483648-1;
  };
  const i=Math.floor(t),u=t-i;
  return random(i)*(1-u)+random(i+1)*u;
}
// Keep geometry and pressure extrema, with a bounded stack on long strokes.
function lineReduce(points,epsilon,pressureScale){
  const n=points.length;
  if(n<=2)return points;
  const keep=new Uint8Array(n),stack=[];
  // Fixed windows stop a new endpoint from moving old simplification knots.
  for(let i=0;i<n-1;i+=28){stack.push(i,Math.min(i+28,n-1));keep[i]=1}
  keep[0]=keep[n-1]=1;
  while(stack.length){
    const end=stack.pop(),start=stack.pop();
    if(end-start<2)continue;
    const a=points[start],b=points[end],dx=b[0]-a[0],dy=b[1]-a[1],dp=b[2]-a[2];
    const len=dx*dx+dy*dy;
    let best=epsilon*epsilon,at=-1;
    for(let j=start+1;j<end;j++){
      const p=points[j],u=p[0]-a[0],v=p[1]-a[1];
      const t=len?Math.min(1,Math.max(0,(u*dx+v*dy)/len)):0;
      const d=(u-t*dx)**2+(v-t*dy)**2+((p[2]-a[2]-t*dp)*pressureScale)**2;
      if(d>best){best=d;at=j}
    }
    if(at<0)continue;
    keep[at]=1;stack.push(start,at,at,end);
  }
  return points.filter((p,i)=>keep[i]);
}
export function shapeLine(raw,{smooth=35,rough=0,unit=1,width=5,seed=1,limit=8191}={}){
  if(raw.length<2)return raw;
  const s=smooth/100,r=rough/100,n=raw.length;
  const dist=new Float64Array(n);
  for(let i=1;i<n;i++)dist[i]=dist[i-1]+Math.hypot(raw[i][0]-raw[i-1][0],raw[i][1]-raw[i-1][1]);
  const length=dist[n-1];
  if(!length)return [raw[0]];
  if(!r&&(n===2||!s&&n<=limit))return raw;
  // Regularly spaced samples for the smoothing kernel. Preserve endpoints
  // and sparse hand-placed corners. A dense tablet and a slow mouse can
  // describe the same curve with very different event counts.
  const step=Math.max(unit*1.15,length/8190),sample=[],arcs=[];
  let i=1;
  for(let j=0;j*step<length;j++){
    const d=j*step;
    while(i<n-1&&dist[i]<d)i++;
    const a=raw[i-1],b=raw[i],t=(d-dist[i-1])/(dist[i]-dist[i-1]||1);
    sample.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);
    arcs.push(d);
  }
  if(sample.length>1&&length-arcs.at(-1)<step*.25){sample.pop();arcs.pop()}
  sample.push(raw[n-1]);arcs.push(length);
  const last=sample.length-1;
  const radius=Math.min(20,Math.max(1,Math.round((1+17*s*s)*unit/step)));
  const widthCSS=width/unit,amount=r*unit*(2.8+Math.min(7,widthCSS*.08));
  const span=unit*(3.2+Math.min(7,widthCSS*.09));
  const trace=sample.map((p,i)=>{
    if(!i||i===last)return i?raw.at(-1):raw[0];
    const range=Math.min(i,last-i,radius),d=arcs[i];
    let x=p[0],y=p[1],f=p[2];
    if(s){
      let dx=0,dy=0,df=0,sum=range+1;
      for(let j=1;j<=range;j++){
        const a=sample[i-j],b=sample[i+j],weight=range+1-j;
        dx+=(a[0]+b[0]-2*p[0])*weight;dy+=(a[1]+b[1]-2*p[1])*weight;
        df+=(a[2]+b[2]-2*p[2])*weight;sum+=2*weight;
      }
      // Preserve deliberate turns: both arms must also be nearly straight.
      const k=Math.min(i,last-i,Math.max(6,range)),l=sample[i-k],h=sample[i+k];
      const ax=x-l[0],ay=y-l[1],bx=h[0]-x,by=h[1]-y;
      const len=Math.hypot(ax,ay)*Math.hypot(bx,by);
      const corner=len>.86*(k*step)**2&&ax*bx+ay*by<.26*len;
      const mix=(corner?0:Math.min(1,s*1.65))/sum;
      x+=dx*mix;y+=dy*mix;f+=df*.5*s/sum;
    }
    if(r){
      const a=sample[i-1],b=sample[i+1],dx=b[0]-a[0],dy=b[1]-a[1];
      const k=Math.min(1,d/span,(length-d)/span);
      const wave=.68*lineNoise(d/span,seed)+.32*lineNoise(2.66*d/span,seed^333);
      const move=k*amount*wave/(Math.hypot(dx,dy)||1);
      x-=dy*move;y+=dx*move;
    }
    return [x,y,Math.max(0,Math.min(1,f))];
  });
  // A second, smaller symmetric pass for polished ink, with corners held
  // in place and a pinned tip. No extra time lag or accumulated drag.
  const strength=Math.max(0,(s-.56)/.44);
  const path=!strength?trace:trace.map((p,i)=>{
    const k=Math.min(i,last-i,Math.max(1,Math.floor(radius*.66)));
    if(!k)return p;
    const a=trace[i-k],b=trace[i+k];
    const ux=p[0]-a[0],uy=p[1]-a[1],vx=b[0]-p[0],vy=b[1]-p[1];
    const cos=(ux*vx+uy*vy)/(Math.hypot(ux,uy)*Math.hypot(vx,vy)||1);
    const mix=strength*Math.min(1,Math.max(0,(cos-.35)*3))/(k+1)**2;
    let x=0,y=0;
    for(let j=1;j<=k;j++){
      x+=(trace[i-j][0]+trace[i+j][0]-2*p[0])*(k+1-j);
      y+=(trace[i-j][1]+trace[i+j][1]-2*p[1])*(k+1-j);
    }
    return [p[0]+x*mix,p[1]+y*mix,p[2]];
  });
  let tol=unit*(.12+.26*s*s);
  const scale=Math.max(unit*4,width*.42);
  let compact=lineReduce(path,tol,scale);
  for(let i=0;compact.length>limit&&i<8;i++){
    tol*=1.7;compact=lineReduce(path,tol,scale);
  }
  if(compact.length>limit)compact=Array.from({length:limit},(_,i)=>compact[Math.round(i*(compact.length-1)/(limit-1))]);
  return compact;
}
