// SPDX-License-Identifier: MIT
const controls = {
  exposure: ['Exposure', 3, .05], contrast: ['Contrast', 100],
  highlights: ['Highlights', 100], shadows: ['Shadows', 100],
  warmth: ['Temperature', 100], tint: ['Tint', 100],
  saturation: ['Saturation', 100], vibrance: ['Vibrance', 100], vignette: ['Vignette', 100]
};
const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(x,hi));
const initial = (w,h) => ({...Object.fromEntries(Object.keys(controls).map(k=>[k,0])),
  turn:0, flip:false, crop:[0,0,w,h]});

function validate(raw,w,h) {
  const state = initial(w,h);
  for(const [k,[,max]] of Object.entries(controls)){
    if(!Number.isFinite(raw[k]) || Math.abs(raw[k])>max) throw Error('Invalid photo adjustment.');
    state[k]=raw[k];
  }
  if(![0,1,2,3].includes(raw.turn) || typeof raw.flip!=='boolean' ||
    !Array.isArray(raw.crop) || raw.crop.length!==4 || !raw.crop.every(Number.isInteger)) throw Error('Invalid photo transform.');
  const [x,y,a,b] = raw.crop;
  if(x<0||y<0||a<1||b<1||x+a>w||y+b>h) throw Error('Crop outside photo.');
  return {...state,turn:raw.turn,flip:raw.flip,crop:[x,y,a,b]};
}

function grade(bytes,width,height,s,row=0) {
  const light=2**s.exposure, contrast=2**(s.contrast/70), sat=1+s.saturation/100;
  const red=s.warmth*.46+s.tint*.12, green=-s.tint*.34, blue=-s.warmth*.46+s.tint*.12;
  for(let i=0,n=0;i<bytes.length;i+=4,n++) {
    const r=bytes[i],g=bytes[i+1],b=bytes[i+2],l=.2126*r+.7152*g+.0722*b;
    const t=clamp(l*light/255);
    const tone=s.shadows*.85*(1-t)**2+s.highlights*.85*t*t;
    const chroma=sat*(1+s.vibrance*.01*(1-(Math.max(r,g,b)-Math.min(r,g,b))/255));
    const edge=s.vignette ? ((n%width+.5)/width-.5)**2+((row+Math.floor(n/width)+.5)/height-.5)**2 : 0;
    const v=1-s.vignette*.04*edge*edge;
    const mid=128+(l*light-128)*contrast+tone, gain=chroma*light*contrast;
    bytes[i]=v*(mid+(r-l)*gain+red);
    bytes[i+1]=v*(mid+(g-l)*gain+green);
    bytes[i+2]=v*(mid+(b-l)*gain+blue);
  }
}


// A document retains its original print. Instance copies share the original bitmap
// until save, when each distinct source is embedded once, outside of edit history.
const mixes=['source-over','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','hard-light','soft-light','difference','exclusion','hue','saturation','color','luminosity'];
const looks={none:'Original',mono:'Silver print',sepia:'Sepia',teal:'Teal & amber',film:'Faded film',chrome:'Chrome',invert:'Negative',duo:'Indigo duotone',poster:'Posterize',threshold:'Threshold'};
const maxLayers=24, maxPixels=36000000, maxLength=56000000;
const toneKeys=Object.keys(controls);
const neutral=()=>Object.fromEntries(toneKeys.map(k=>[k,0]));
const instance=(asset,label)=>({asset,label,visible:true,opacity:100,blend:'source-over',x:0,y:0,angle:0,scale:100,filter:'none',strength:100,...neutral()});
const isObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const within=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
// Ash atelier. Pressure ribbons are rasterized at document resolution, never
// from the screen buffer. Per-stroke maximum coverage prevents event-rate
// buildup. Sparse 128px masks keep the working set local to the mark.
const tips = {
  charcoal:['Kiln charcoal',84,82,82], bristle:['Boar bristle',128,93,84],
  moss:['Crypt moss',188,82,94], ember:['Ember dust',174,100,96],
  mist:['Ash wash',260,36,42], ink:['Iron ink',24,100,12], erase:['Eraser',100,100,0]
};
const paintLimit={points:240000,strokes:4096,work:360000000};
const paintError=()=>{throw Error('Brush limit reached. Use a shorter stroke, smaller tip or a fresh document.')};
const only=(v,keys)=>isObject(v)&&Object.keys(v).every(k=>keys.includes(k));
function strokeSpec(o,W,H,budget){
  if(!only(o,['points','preset','color','size','flow','grain','seed','sizePressure','flowPressure','hardness'])||typeof o.preset!=='string'||!Object.hasOwn(tips,o.preset)||
    !Array.isArray(o.points)||!o.points.length||o.points.length>8192)throw Error('Invalid paint stroke.');
  const {preset,color='#382a22',size=tips[preset][1],flow=tips[preset][2],grain=tips[preset][3],seed=1,sizePressure=96,flowPressure=100,hardness}=o;
  if(typeof color!=='string'||!/^#[a-f0-9]{6}$/i.test(color)||!within(size,1,512)||!within(flow,1,100)||
    !within(sizePressure,0,100)||(hardness!==undefined&&!within(hardness,0,100))||!within(flowPressure,0,100)||!within(grain,0,100)||!Number.isInteger(seed)||!within(seed,1,2147483647))throw Error('Invalid brush settings.');
  budget.points+=o.points.length;budget.strokes++;
  if(budget.points>paintLimit.points||budget.strokes>paintLimit.strokes)paintError();
  const points=[];
  for(const p of o.points){
    if(!Array.isArray(p)||![2,3].includes(p.length)||!within(p[0],0,W)||!within(p[1],0,H)||
      p.length===3&&!within(p[2],0,1))throw Error('Invalid paint coordinates or pressure.');
    const [x,y,f=1]=p,a=points.at(-1);
    const d=a?Math.hypot(x-a[0],y-a[1]):0;
    // Matches the subdivision in rasterStroke, including many repeated taps.
    const pad=size+2;
    budget.work+=Math.max(1,Math.ceil(d/Math.max(16,size)))*(Math.min(d,Math.max(16,size))+pad)**2;
    if(budget.work>paintLimit.work)paintError();
    points.push([x,y,f]);
  }
  return {preset,color,size,flow,grain,seed,sizePressure,flowPressure,...(hardness===undefined?{}:{hardness}),points};
}
const emptyBudget=()=>({points:0,strokes:0,work:0});
function paintSource(raw,W,H,prev){
  if(!Array.isArray(raw)||raw.length>paintLimit.strokes)paintError();
  const budget=prev?{...prev.budget}:emptyBudget(),strokes=prev?prev.strokes.slice():[];
  for(const s of raw)strokes.push(strokeSpec(s,W,H,budget));
  return {image:{width:W,height:H},strokes,budget};
}
function hash2(x,y,seed){
  let n=Math.imul(x,1597334677)^Math.imul(y,3812015801)^seed;
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function field(x,y,seed){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
  const a=hash2(i,j,seed),b=hash2(i+1,j,seed),c=hash2(i,j+1,seed),d=hash2(i+1,j+1,seed);
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}
// 0% gives a soft falloff from the center; 100% retains the one-pixel antialias edge.
function brushEdge(u,hardness){
  if(hardness===100)return 1;
  const f=clamp((1-u)/(1-hardness/100));
  return f*f*(3-2*f);
}
// ctx only needs getImageData / putImageData. The same renderer can be tested
// headlessly. The mask is in global pixels, so adjacent tiles have no seams.
function rasterStroke(ctx,W,H,s){
  const {size,preset,seed,points,hardness}=s,tiles=new Map(),T=128;
  const bristle=preset==='bristle',mist=preset==='mist',ink=preset==='ink'||preset==='erase';
  const amount=s.grain/100,flow=s.flow/100,color=parseInt(s.color.slice(1),16),red=color>>>16,green=color>>8&255,blue=color&255;
  function segment(ax,ay,ap,bx,by,bp,prev,next){
    const dx=bx-ax,dy=by-ay,d2=dx*dx+dy*dy,len=Math.sqrt(d2),ra=widthAt(s,ap),rb=widthAt(s,bp),r=Math.max(ra,rb),da=densityAt(s,ap),db=densityAt(s,bp);
    const x0=Math.max(0,Math.floor(Math.min(ax,bx)-r-.5)),x1=Math.min(W,Math.ceil(Math.max(ax,bx)+r+.5));
    const y0=Math.max(0,Math.floor(Math.min(ay,by)-r-.5)),y1=Math.min(H,Math.ceil(Math.max(ay,by)+r+.5));
    for(let yt=y0;yt<y1;yt=(yt|127)+1)for(let xt=x0;xt<x1;xt=(xt|127)+1){
      const left=xt&~127,top=yt&~127,key=top*W+left;
      let tile=tiles.get(key);
      if(!tile){tile={left,top,mask:new Uint8Array(T*T),x0:xt,y0:yt,x1:0,y1:0};tiles.set(key,tile)}
      const xmax=Math.min(x1,left+T),ymax=Math.min(y1,top+T);
      tile.x0=Math.min(xt,tile.x0);tile.y0=Math.min(yt,tile.y0);
      tile.x1=Math.max(xmax,tile.x1);tile.y1=Math.max(ymax,tile.y1);
      for(let y=yt;y<ymax;y++)for(let x=xt;x<xmax;x++){
        const xx=x+.5-ax,yy=y+.5-ay,t=d2?clamp((xx*dx+yy*dy)/d2):0;
        // Interior caps only fill the outside wedge at a bend. Let a
        // neighboring span own its projection, avoiding pressure terraces.
        if(t===0&&prev&&xx*(ax-prev[0])+yy*(ay-prev[1])<0)continue;
        if(t===1&&next&&(xx-dx)*(next[0]-bx)+(yy-dy)*(next[1]-by)>0)continue;
        const px=xx-t*dx,py=yy-t*dy,rad=ra+(rb-ra)*t;
        const d=Math.sqrt(px*px+py*py);if(d>=rad+.5)continue;
        const u=d/rad,edge=clamp(rad+.5-d);
        let a=edge*(da+(db-da)*t);
        if(hardness!==undefined)a*=brushEdge(u,hardness);
        else if(mist)a*=Math.max(0,1-u*u)**3;
        else if(!ink)a*=clamp((1-u)*(bristle?6:2.2));
        if(bristle){
          const v=(len?(dx*yy-dy*xx)/len:yy)/Math.max(1,size/78);
          const hairs=.68*hash2(Math.floor(v),0,seed)+.32*hash2(Math.floor(v*3),1,seed);
          a*=1-amount*clamp((.78-hairs)*2.5);
        }
        const j=(y-top)*T+x-left,alpha=Math.round(a*255);
        if(alpha>tile.mask[j])tile.mask[j]=alpha;
      }
    }
  }
  for(let i=points.length===1?0:1;i<points.length;i++){
    const [ax,ay,ap]=points[Math.max(0,i-1)],[bx,by,bp]=points[i];
    const n=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/Math.max(16,size)));
    let x=ax,y=ay,p=ap;
    for(let j=1;j<=n;j++){
      const t=j/n,X=ax+(bx-ax)*t,Y=ay+(by-ay)*t,P=ap+(bp-ap)*t;
      segment(x,y,p,X,Y,P,j>1?points[i-1]:points[i-2],j<n?points[i]:points[i+1]);x=X;y=Y;p=P;
    }
  }
  for(const {mask,left,top,x0,x1,y0,y1} of tiles.values()){
    if(x0>=x1||y0>=y1)continue;
    const image=ctx.getImageData(x0,y0,x1-x0,y1-y0),d=image.data;
    let j=0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++,j+=4){
      let a=mask[(y-top)*T+x-left]/255;
      if(!a)continue;
      if(amount){
        // Single-pixel tooth + two independent fields, sampled without tiling.
        const fine=hash2(x,y,seed),mid=field(x*.29,y*.29,seed^91),coarse=field(x*.056,y*.056,seed^137);
        let grain;
        if(preset==='moss')grain=clamp((coarse*.48+mid*.32+fine*.2-.39)*6);
        else if(preset==='ember')grain=clamp((mid*.5+fine*.31+coarse*.19-.728)*20)*(.4+.6*fine);
        else if(preset==='charcoal')grain=clamp((fine*.53+mid*.29+coarse*.18-.27)*2);
        else grain=.23+.48*fine+.19*mid+.1*coarse;
        a*=1-amount*(1-grain);
      }
      a*=flow;
      if(preset==='erase'){d[j+3]*=1-a;continue}
      const old=d[j+3]/255*(1-a),out=a+old;
      if(out===0)continue;
      d[j]=(red*a+d[j]*old)/out;d[j+1]=(green*a+d[j+1]*old)/out;d[j+2]=(blue*a+d[j+2]*old)/out;d[j+3]=255*out;
    }
    ctx.putImageData(image,x0,y0);
  }
}
// Immutable stroke lists in history; only the visible document keeps bitmaps.
const surfaces=new WeakMap();
function surface(asset){
  if(!asset.strokes)return asset.image;
  let c=surfaces.get(asset);
  if(!c){
    c=document.createElement('canvas');c.width=asset.image.width;c.height=asset.image.height;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Canvas unavailable. Try a smaller image.');
    const hidden=new Set(asset.hidden);
    asset.strokes.forEach((s,i)=>{if(!hidden.has(i))rasterStroke(ctx,c.width,c.height,s)});
    surfaces.set(asset,c);
  }
  return c;
}
function releasePaint(prev,next){
  if(!prev)return;
  const keep=new Set(next?.layers.map(l=>l.asset));
  for(const {asset} of prev.layers)if(asset?.strokes&&!keep.has(asset)){
    const c=surfaces.get(asset);if(c)c.width=c.height=0;
    surfaces.delete(asset);
  }
}
function blankSource(width,height){
  if(!Number.isInteger(width)||!Number.isInteger(height)||!within(width,1,4096)||!within(height,1,4096))throw Error('Canvas sides must be 1 to 4096 pixels.');
  return {image:{width,height},original:{kind:'blank-v1',width,height},blank:true};
}
// Pen sensor samples are calibrated before the ribbon is interpolated. Width
// blooms earlier than pigment so light touches leave a thin translucent line.
function response(v,curve='balanced'){
  return v ** (curve==='soft'?.62:curve==='firm'?1.65:1);
}
function widthAt(s,p){return Math.max(.5,s.size*.5*(1-s.sizePressure/100*(1-p**.76)))}
function densityAt(s,p){return 1-s.flowPressure/100*(1-p**1.22)}
function finishPen(points,size,taper){
  if(points.length<2||!taper)return points;
  const out=points.map(p=>p.slice()),last=out.length-1;
  let total=0;
  for(let i=last;i>0;i--)total+=Math.hypot(out[i][0]-out[i-1][0],out[i][1]-out[i-1][1]);
  const length=Math.min(total*.38,Math.max(3,size*1.35)*taper/100);
  if(length<.5)return points;
  let distance=0;
  for(let i=last;i>0;i--){
    const a=out[i-1],b=out[i],d=Math.hypot(a[0]-b[0],a[1]-b[1]);
    if(distance+d>length){
      const k=(length-distance)/d;
      out.splice(i,0,[b[0]+(a[0]-b[0])*k,b[1]+(a[1]-b[1])*k,b[2]+(a[2]-b[2])*k]);
      b[2]*=distance/length;
      break;
    }
    b[2]*=distance/length;
    distance+=d;
  }
  return out;
}

// Folders are pass-through ranges in the existing bottom-to-top stack. They
// never allocate canvases or flatten assets. Child visibility stays independent.
const shown=l=>l.visible&&l.group?.visible!==false;
function groupRange(layers,index){
  const id=layers[index].group?.id;
  let lo=index,hi=index;
  if(id){
    while(lo>0&&layers[lo-1].group?.id===id)lo--;
    while(hi+1<layers.length&&layers[hi+1].group?.id===id)hi++;
  }
  return [lo,hi];
}
function validateGroups(layers){
  const ids=new Set();
  let prev;
  for(const {group:g} of layers){
    if(g!==undefined){
      if(!only(g,['id','label','visible','collapsed'])||!Number.isInteger(g.id)||!within(g.id,1,maxLayers)||
        typeof g.label!=='string'||!g.label.trim()||g.label.length>80||typeof g.visible!=='boolean'||
        typeof g.collapsed!=='boolean')throw Error('Invalid layer group.');
      if(g.id!==prev?.id){
        if(ids.has(g.id))throw Error('Group members must be adjacent.');
        ids.add(g.id);
      }else if(g.label!==prev.label||g.visible!==prev.visible||g.collapsed!==prev.collapsed)throw Error('Inconsistent layer group.');
    }
    prev=g;
  }
}
function makeGroup(doc,end=doc.index){
  const {layers,index}=doc,lo=Math.min(index,end),hi=Math.max(index,end);
  if(!Number.isInteger(end)||lo<0||hi>=layers.length||layers.slice(lo,hi+1).some(l=>l.group))throw Error('Select adjacent ungrouped layers.');
  const used=new Set(layers.map(l=>l.group?.id));
  let id=1;while(used.has(id))id++;
  const group={id,label:'Group '+id,visible:true,collapsed:false};
  return {...doc,layers:layers.map((l,i)=>i>=lo&&i<=hi?{...l,group}:l)};
}
function changeGroup(doc,id,patch){
  return {...doc,layers:doc.layers.map(l=>{
    if(l.group?.id!==id)return l;
    if(patch)return {...l,group:{...l.group,...patch}};
    const {group,...child}=l;
    return {...child,visible:shown(l)};
  })};
}
function moveLayer(doc,from,to){
  const layers=doc.layers.slice();
  if(from===to||to<0||to>=layers.length)return doc;
  // Within one group move a child; crossing a boundary moves intact folders.
  if(layers[from].group?.id===layers[to].group?.id){
    layers.splice(to,0,layers.splice(from,1)[0]);return {...doc,layers,index:to};
  }
  const [lo,hi]=groupRange(layers,from),[a,b]=groupRange(layers,to);
  const block=layers.splice(lo,hi-lo+1),at=from<to?b+1-block.length:a;
  layers.splice(at,0,...block);
  return {...doc,layers,index:at+from-lo};
}
function addLayer(doc,l){
  const parent=doc.layers[doc.index].group,layers=doc.layers.slice();
  let index=doc.index+1;
  if(parent?.visible){
    if(parent.collapsed){
      for(let i=0;i<layers.length;i++)if(layers[i].group?.id===parent.id)layers[i]={...layers[i],group:{...parent,collapsed:false}};
    }
    l={...l,group:{...parent,collapsed:false}};
  }else if(parent){
    index=groupRange(layers,doc.index)[1]+1;
    l={...l};delete l.group;
  }
  layers.splice(index,0,l);return {...doc,layers,index};
}
// Stroke visibility is separate from pressure samples. Preserve erase ordering
// and copy on write, even for a layer duplicated from the same paint source.
function withHidden(asset,hidden){
  if(hidden===undefined)return asset;
  if(!Array.isArray(hidden)||hidden.length>asset.strokes.length||
    hidden.some((n,i)=>!Number.isInteger(n)||n<0||n>=asset.strokes.length||i>0&&hidden[i-1]>=n))throw Error('Invalid hidden stroke list.');
  if(hidden.length)asset.hidden=hidden.slice();
  return asset;
}
function reviseMark(asset,index,patch){
  if(!Number.isInteger(index)||!asset?.strokes?.[index])throw Error('Select a paint stroke.');
  const {width,height}=asset.image,marks=asset.strokes.slice(),hidden=new Set(asset.hidden);
  const order=marks.map((_,i)=>i);
  if(patch==='toggle'){
    if(hidden.has(index))hidden.delete(index);else hidden.add(index);
  }else if(patch==='delete'){
    marks.splice(index,1);order.splice(index,1);
  }else if(patch==='up'||patch==='down'){
    const next=index+(patch==='up'?1:-1);
    if(next<0||next>=marks.length)return asset;
    marks.splice(next,0,marks.splice(index,1)[0]);order.splice(next,0,order.splice(index,1)[0]);
  }else{
    if(!only(patch,['size','flow','grain','color','preset']))throw Error('Invalid stroke adjustment.');
    marks[index]=strokeSpec({...marks[index],...patch},width,height,emptyBudget());
  }
  // Never mutate a shared source. Revalidate size-dependent render limits
  // before committing changes, but share unmodified point lists in history.
  let budget=asset.budget;
  if(patch==='delete'||typeof patch==='object'&&'size' in patch){
    budget=emptyBudget();for(const m of marks)strokeSpec(m,width,height,budget);
  }
  return withHidden({image:asset.image,strokes:marks,budget},order.flatMap((old,i)=>hidden.has(old)?[i]:[]));
}
function markAt(asset,x,y,tolerance){
  const hidden=new Set(asset.hidden);
  let closest=-1,best=tolerance;
  for(let i=asset.strokes.length-1;i>=0;i--){
    if(hidden.has(i))continue;
    const s=asset.strokes[i];
    for(let j=0;j<s.points.length;j++){
      const [ax,ay,ap]=s.points[Math.max(0,j-1)],[bx,by,bp]=s.points[j];
      const dx=bx-ax,dy=by-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1));
      const edge=Math.hypot(x-ax-t*dx,y-ay-t*dy)-widthAt(s,ap+(bp-ap)*t);
      if(edge<=0)return i;
      if(edge<best){best=edge;closest=i}
    }
  }
  return closest;
}
function checkLayer(o,asset,W,H){
  if(!isObject(o)||typeof o.label!=='string'||!o.label.trim()||o.label.length>240||typeof o.visible!=='boolean'||
    !within(o.opacity,0,100)||!mixes.includes(o.blend)||!within(o.angle,-180,180)||!within(o.scale,1,500)||
    !within(o.x,-W*2,W*2)||!within(o.y,-H*2,H*2)||typeof o.filter!=='string'||!Object.hasOwn(looks,o.filter)||
    !within(o.strength,0,100)||!asset&&(o.blend!=='source-over'||o.angle!==0||o.scale!==100||o.x!==0||o.y!==0))throw Error('Invalid photo layer.');
  const out=instance(asset,o.label);
  for(const key of Object.keys(out))if(key!=='asset')out[key]=o[key];
  if(o.group!==undefined){validateGroups([o]);out.group={...o.group}}
  for(const k of toneKeys)if(!within(out[k],-controls[k][1],controls[k][1]))throw Error('Invalid photo adjustment.');
  return out;
}
function checkStack(layers){
  validateGroups(layers);
  if(layers.length>maxLayers)throw Error('Use up to 24 photo layers.');
  let pixels=0,bytes=0,work=0,points=0;
  for(const a of new Set(layers.map(l=>l.asset)))if(a){
    if(!a.blank)pixels+=a.image.width*a.image.height;
    if(a.budget){work+=a.budget.work;points+=a.budget.points}
    bytes+=a.original?.length||0;
  }
  if(work>paintLimit.work||points>paintLimit.points)paintError();
  if(pixels>maxPixels||bytes>maxLength)throw Error('Use up to 36 MP and 40 MB of source photos combined. Resize a layer first.');
}
function filterPixel(d,i,k,m){
  const r=d[i],g=d[i+1],b=d[i+2],l=.2126*r+.7152*g+.0722*b,p=l/255;
  let R,G,B;
  switch(k){
    case 'mono': R=G=B=128+(l-128)*1.16;break;
    case 'sepia': R=l*1.05+20;G=l*.94+10;B=l*.74+6;break;
    case 'teal': R=r+40*p-18;G=g+12*(1-p);B=b+23-45*p;break;
    case 'film': R=r*.86+28;G=g*.84+24;B=b*.76+33;break;
    case 'chrome': R=128+(r-128)*1.18+(r-l)*.25;G=128+(g-128)*1.18+(g-l)*.25;B=128+(b-128)*1.18+(b-l)*.25;break;
    case 'invert': R=255-r;G=255-g;B=255-b;break;
    case 'duo': R=16+236*p;G=20+184*p;B=80+51*p;break;
    case 'poster': R=Math.round(r/51)*51;G=Math.round(g/51)*51;B=Math.round(b/51)*51;break;
    case 'threshold': R=G=B=l>=128?255:0;break;
    default:return;
  }
  d[i]=r+m*(clamp(R,0,255)-r);
  d[i+1]=g+m*(clamp(G,0,255)-g);
  d[i+2]=b+m*(clamp(B,0,255)-b);
}
function processLayer(c,l,width,height){
  const gradeOn=toneKeys.some(k=>l[k]!==0),filterOn=l.filter!=='none'&&l.strength>0;
  if(!gradeOn&&!filterOn)return;
  for(let row=0;row<height;row+=192){
    const pixels=c.getImageData(0,row,width,Math.min(192,height-row)), d=pixels.data;
    // Adjustments affect only RGB of what is already below them. Drawing
    // source-over would wrongly increase translucent pixels' alpha.
    const prev=!l.asset&&l.opacity<100?d.slice():null;
    if(gradeOn)grade(d,width,height,l,row);
    if(filterOn)for(let i=0;i<d.length;i+=4)filterPixel(d,i,l.filter,l.strength/100);
    if(prev)for(let i=0;i<d.length;i+=4)for(let j=i;j<i+3;j++)d[j]=prev[j]+(d[j]-prev[j])*l.opacity/100;
    c.putImageData(pixels,0,row);
  }
}
function transform(c,W,H,s,width,height,l){
  const [x,y,w,h]=s.crop;
  c.translate(width/2,height/2);
  c.rotate(s.turn*Math.PI/2);
  c.scale((s.flip?-1:1)*(s.turn%2?height:width)/w,(s.turn%2?width:height)/h);
  c.translate(W/2+l.x-x-w/2,H/2+l.y-y-h/2);
  c.rotate(l.angle*Math.PI/180);
  const img=surface(l.asset), fit=Math.min(W/img.width,H/img.height)*l.scale/100;
  c.scale(fit,fit);
  c.imageSmoothingQuality='high';
  c.drawImage(img,-img.width/2,-img.height/2);
}
function render(src,s,canvas,width,before=false,white=false) {
  const [x,y,w,h]=s.crop,swap=s.turn%2;
  const height=Math.max(1,Math.round(width*(swap?w/h:h/w)));
  canvas.width=width; canvas.height=height;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.save();c.translate(width/2,height/2);c.rotate(s.turn*Math.PI/2);
  c.scale(s.flip?-1:1,1);
  const a=swap?height:width,b=swap?width:height;
  c.imageSmoothingQuality='high';
  c.drawImage(src,x,y,w,h,-a/2,-b/2,a,b);c.restore();
  if(!before && Object.keys(controls).some(k=>s[k]!==0)){
    for(let row=0;row<height;row+=512){
      const rows=Math.min(512,height-row), pixels=c.getImageData(0,row,width,rows);
      grade(pixels.data,width,height,s,row);c.putImageData(pixels,0,row);
    }
  }
  if(white){c.globalCompositeOperation='destination-over';c.fillStyle='white';c.fillRect(0,0,width,height)}
}

function composite(doc,out,width,height,originalOnly=false,white=false){
  const {base,layers,s}=doc,W=base.image.width,H=base.image.height;
  // Preserve the exact legacy crop path (and its full-resolution memory budget)
  // for the common case of one untransformed image with tone adjustments.
  const single=layers[0],ratio=s.turn%2?s.crop[2]/s.crop[3]:s.crop[3]/s.crop[2];
  if(!base.blank&&(originalOnly||layers.length===1&&shown(single)&&single.opacity===100&&single.x===0&&single.y===0&&single.angle===0&&single.scale===100&&single.filter==='none'&&single.blend==='source-over')&&
      height===Math.max(1,Math.round(width*ratio))){
    render(base.image,{...s,...single},out,width,originalOnly,white);return;
  }
  out.width=width;out.height=height;
  const ctx=out.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('No canvas available. Try reducing the output size.');
  let temp;
  try{
    for(const l of originalOnly?[instance(base,'Original')]:layers){
      if(!shown(l)||l.opacity===0||l.asset?.blank)continue;
      if(!l.asset){processLayer(ctx,l,width,height);continue}
      const effects=toneKeys.some(k=>l[k]!==0)||l.filter!=='none'&&l.strength!==0;
      ctx.save();
      ctx.globalCompositeOperation=l.blend;
      ctx.globalAlpha=l.opacity/100;
      if(effects){
        // Reuse one temporary surface per composite, never one per layer.
        temp??=document.createElement('canvas');
        temp.width=width;temp.height=height;
        const t=temp.getContext('2d',{willReadFrequently:true});
        if(!t)throw Error('Try fewer or smaller photos.');
        t.save();transform(t,W,H,s,width,height,l);t.restore();
        processLayer(t,l,width,height);
        ctx.drawImage(temp,0,0);
      }else transform(ctx,W,H,s,width,height,l);
      ctx.restore();
    }
    if(white){ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height)}
  }finally{if(temp)temp.width=temp.height=0}
}
function fresh(base,name,s=initial(base.image.width,base.image.height)){
  const layer=instance(base,name.trim().slice(0,240)||'Original');
  for(const key of toneKeys)layer[key]=s[key];
  return {base,name,s,layers:[layer],index:0};
}
function serialize(doc){
  const {name,base,s,layers,index}=doc;
  const assets=[base];
  const stack=layers.map(({asset,...layer})=>{
    if(asset&&!assets.includes(asset))assets.push(asset);
    return {...layer,...(layer.group?{group:{...layer.group}}:{}),source:asset?assets.indexOf(asset):null};
  });
  // Keep original/state as the v1 entry point. Canonical color values live
  // with the original layer and are mirrored here for single-photo clients.
  const first=layers.find(l=>l.asset===base),state={...s,crop:s.crop.slice()};
  for(const key of toneKeys)state[key]=first[key];
  return {version:1,name,original:base.blank?{...base.original}:base.original,state,layers:stack,index,
    sources:assets.slice(1).map(a=>a.strokes?{kind:'paint-v1',...(a.hidden?{hidden:a.hidden.slice()}:{}),strokes:a.strokes.map(s=>({...s,points:s.points.map(p=>p.slice())}))}:a.original)};
}
async function deserialize(data,current){
  if(data?.version!==1||typeof data.name!=='string'||!data.state)throw Error('Invalid photo project.');
  const raw=data.layers,urls=data.sources;
  if(raw!==undefined){
    if(!Array.isArray(raw)||raw.length<1||raw.length>maxLayers||!Array.isArray(urls)||urls.length>=raw.length||
      !urls.every(url=>typeof url==='string'||only(url,['kind','strokes','hidden'])&&url.kind==='paint-v1'&&Array.isArray(url.strokes))||!Number.isInteger(data.index)||!within(data.index,0,raw.length-1)||
      !raw.every(o=>isObject(o)&&(o.source===null||Number.isInteger(o.source)&&within(o.source,0,urls.length)))||
      Array.from({length:urls.length+1},(_,i)=>i).some(i=>!raw.some(o=>o.source===i))||
      urls.reduce((n,u)=>n+(typeof u==='string'?u.length:0),data.original?.length||0)>maxLength)throw Error('Invalid photo layer stack.');
  }else if(urls!==undefined||data.index!==undefined)throw Error('Missing photo layer stack.');
  const base=only(data.original,['kind','width','height'])&&data.original.kind==='blank-v1'?blankSource(data.original.width,data.original.height):{original:data.original,image:data.original===null?sample():await decode(data.original)};
  if(!current())return;
  const W=base.image.width,H=base.image.height;
  const out=fresh(base,data.name.slice(0,240),validate(data.state,W,H));
  if(raw===undefined)return out;
  const assets=[base];
  let pixels=base.blank?0:W*H;
  for(const original of urls){
    if(typeof original!=='string'){
      if((pixels+=W*H)>maxPixels)throw Error('Paint stack exceeds 36 MP.');
      assets.push(withHidden(paintSource(original.strokes,W,H),original.hidden));continue;
    }
    const image=await decode(original);
    if(!current())return;
    if((pixels+=image.width*image.height)>maxPixels)throw Error('Photo stack exceeds 36 MP.');
    assets.push({image,original});
  }
  out.layers=raw.map(o=>checkLayer(o,o.source===null?null:assets[o.source],W,H));
  out.index=data.index;checkStack(out.layers);
  return out;
}
// An original built-in print. No network or account is required.
function sample(){
  const c=document.createElement('canvas');c.width=1800;c.height=1200;
  const p=c.getContext('2d'), sky=p.createLinearGradient(0,0,0,840);
  sky.addColorStop(0,'#416882');sky.addColorStop(.38,'#dfac98');sky.addColorStop(.74,'#ffb665');sky.addColorStop(1,'#ffdeb2');
  p.fillStyle=sky;p.fillRect(0,0,1800,1200);
  p.fillStyle='#fff6ce';p.beginPath();p.arc(1120,456,152,0,Math.PI*2);p.fill();
  let seed=43;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const [index,color] of ['#d78561','#b0685d','#844b50','#5b414c','#39374a','#202c3e','#101e2b'].entries()){
    p.fillStyle=color;p.beginPath();p.moveTo(0,1200);
    let rough=0;
    for(let x=0;x<=1800;x++){
      rough=.973*rough+3.4*(rand()-.5);
      const y=520+index*92+130*Math.sin(x/476+index*2)+41*Math.sin(x/199+index*8)+14*Math.sin(x/62+index)+rough;
      p.lineTo(x,y);
      if(index>=4 && rand()<.45){
        const h=(index-3)**2*rand()*6;
        p.lineTo(x+2,y-h);p.lineTo(x+5,y+1);
      }
    }
    p.lineTo(1800,1200);p.fill();
  }
  p.strokeStyle='#342f39';p.lineWidth=3;
  for(const [x,y] of [[553,338],[625,302],[668,362],[495,298],[698,252]]){
    p.beginPath();p.moveTo(x-24,y-8);p.quadraticCurveTo(x-6,y-9,x,y);
    p.quadraticCurveTo(x+9,y-12,x+23,y-13);p.stroke();
  }
  const pixels=p.getImageData(0,0,1800,1200),data=pixels.data;
  for(let i=0;i<data.length;i+=4){
    const n=18*(rand()-.5);
    data[i]+=n;data[i+1]+=n;data[i+2]+=n;
  }
  p.putImageData(pixels,0,0);return c;
}

const types='image/png,image/jpeg,image/webp,image/avif,image/bmp,image/gif,image/heic,image/heif';
function decode(url){
  if(typeof url!=='string'||url.length>56000000||!/^data:image\/(png|jpeg|webp|avif|bmp|gif|heic|heif);base64,[A-Za-z0-9+/]+={0,2}$/.test(url)) throw Error('Choose a supported raster image up to 40 MB.');
  const head=atob(url.slice(url.indexOf(',')+1,url.indexOf(',')+33));
  if(!/^(?:\x89PNG\r\n\x1a\n|\xff\xd8\xff|GIF8[79]a|BM|RIFF.{4}WEBP|.{4}ftyp(?:avif|avis|heic|heix|hevc|hevx|mif1|msf1))/s.test(head)) throw Error('Not a supported raster image.');
  return new Promise((resolve,reject)=>{
    const im=new Image();
    im.onerror=()=>reject(Error('This browser could not read the photo. Try a PNG or JPEG.'));
    im.onload=()=>{
      const w=im.naturalWidth,h=im.naturalHeight;
      if(!w||!h||w*h>24000000||Math.max(w,h)>8192) return reject(Error('Use a photo up to 24 MP, 8192 px per side.'));
      // Snapshot animated sources so repeated renders never change frames.
      const still=document.createElement('canvas');still.width=w;still.height=h;
      try{still.getContext('2d').drawImage(im,0,0);resolve(still)}catch(e){reject(e)}
    };
    im.src=url;
  });
}
function read(file){
  if(!file||!types.split(',').includes(file.type)||file.size>40000000) throw Error('Choose one browser-supported raster image up to 40 MB.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('Could not read file.'));reader.readAsDataURL(file);
  });
}

const css = [
'.jp{display:grid;grid-template-columns:minmax(0,1fr) 280px;min-height:100%;color:var(--ink,#212631);font:14px/1.4 system-ui,sans-serif;background:var(--je-matte,#f3f4f7);accent-color:var(--accent,#3853d9)}',
'.jp *{box-sizing:border-box}.jp [hidden]{display:none!important}',
'.jp :is(button,select,input[type=number]){border-radius:8px;border:1px solid #dcdedb;background:white;color:inherit;min-height:34px;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}',
'.jp button:disabled{opacity:.35;cursor:default}.jp button:enabled:hover,.jp button[aria-pressed=true]{background:#e6eae5}',
'.jp button.jp-primary{background:var(--accent,#3853d9);color:white;border-color:transparent}.jp button.jp-primary:enabled:hover{background:#273da7}',
'.jp-main{display:flex;flex-direction:column;min-width:0;position:sticky;top:0;align-self:start;height:100%;max-height:calc(100dvh - 106px);background:var(--je-matte,#f3f4f7)}.jp-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:12px 14px}',
'.jp-view{display:grid;place-items:center;flex:1;min-height:220px;padding:14px;overflow:hidden;position:relative}',
'.jp-frame{position:absolute;box-shadow:0 8px 28px #171c2320;background:repeating-conic-gradient(#eee 0 25%,white 0 50%) 0/16px 16px}',
'.jp-frame canvas{width:100%;height:100%;display:block}.jp-caption{padding:12px;text-align:center;font-size:12px;color:#626760;overflow-wrap:anywhere}',
'.jp aside{background:white;padding:16px;border-left:1px solid #e2e4e1;min-width:0}.jp section{border-top:1px solid #e7e8e6;padding:14px 0}.jp section:last-child{padding-bottom:0}',
'.jp label,.jp .jp-line{display:flex;gap:6px;align-items:center;justify-content:space-between;font-size:13px}.jp label{flex-wrap:wrap}.jp output{font-variant-numeric:tabular-nums;color:#575b57;font-size:12px}',
'.jp input[type=range]{display:block;width:100%;height:21px;margin:0 0 5px;cursor:pointer}.jp aside b{font-size:14px;font-weight:600}.jp aside .jp-line{margin-bottom:8px}.jp aside select{max-width:100%}',
'.jp .jp-box{position:absolute;border:2px solid white;box-shadow:0 0 0 10000px #0007;touch-action:none;cursor:move;background:linear-gradient(to right,#fff9 1px,transparent 1px) 0/33.333% 100%,linear-gradient(to bottom,#fff9 1px,transparent 1px) 0/100% 33.333%}',
'.jp .jp-grip{position:absolute;right:0;bottom:0;width:28px;height:28px;border-radius:50%;background:white;border:2px solid #444;cursor:nwse-resize}',
'.jp .jp-crop-fields{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}.jp input[type=number]{width:90px;max-width:100%}.jp .jp-wide{width:100%}',
'@media(max-width:780px){.jp{grid-template-columns:1fr}.jp aside{border:0}.jp-main{height:auto;max-height:none;z-index:1}.jp-view{height:31dvh;min-height:150px;flex:none}.jp-caption{padding:4px 12px 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.jp-bar{padding:8px;flex-wrap:nowrap;overflow-x:auto;white-space:nowrap;scrollbar-width:thin}.jp-bar button{flex:none}.jp input[type=range]{height:29px}.jp aside section.jp-sliders{display:grid;grid-template-columns:1fr 1fr;column-gap:18px}.jp input[type=number]{font-size:16px}}@media(max-height:500px){.jp-main{position:relative;height:auto;max-height:none}.jp-view{min-height:220px}}'
].join('');

const photoCss = `
.jp .jp-folders{margin:9px 0 6px;flex-wrap:wrap}.jp .jp-folders select{min-width:75px}
.jp .jp-folder{display:flex;gap:3px;align-items:center;border-radius:5px;background:var(--soft);padding:3px;margin-top:3px}
.jp .jp-folder button{display:flex;align-items:center;gap:4px;padding:4px 6px;flex:none;border-color:transparent;background:transparent}
.jp .jp-folder input{min-width:0;flex:1;font-weight:600;padding:4px;background:transparent;border-color:transparent}
.jp .jp-folder input:focus{background:var(--paper);border-color:var(--blue)}
.jp .jp-folder[data-current]{box-shadow:inset 2px 0 var(--blue)}
.jp .jp-row[data-child]{margin-left:12px;border-left-color:var(--line)}
.jp .jp-row .jp-unfold{min-width:28px;justify-content:center;padding:4px 3px}
.jp .jp-row[data-muted]{opacity:.65}
.jp .jp-row .jp-unfold svg,.jp .jp-folder svg{width:15px;height:15px}
.jp .jp-marks input[type=color]{width:45px;min-height:34px;padding:1px;cursor:pointer;border:1px solid var(--line);background:var(--paper);border-radius:6px}
.jp .jp-marks input.jp-mark-index{width:66px;padding:4px}
.jp .jp-marks :is(button,select){padding-inline:7px}
.jp .jp-marks{margin:8px 0;border-bottom:1px solid var(--line)}
.jp .jp-frame.jp-inspect canvas{cursor:crosshair;touch-action:none}
.jp .jp-folder input:hover{border-color:var(--line)}
@media(pointer:coarse){.jp .jp-marks button,.jp .jp-folder button,.jp .jp-row .jp-unfold,.jp .jp-folders button,.jp [data-b=strokes]{min-height:40px;min-width:34px}}

.jp{grid-template-columns:minmax(0,1fr) minmax(300px,22vw);height:100%;min-height:0;--line:var(--je-line,#dfe2e8);--blue:var(--accent,#3853d9);--soft:var(--je-matte,#f3f4f7);--paper:var(--je-paper,white);font:inherit}
.jp .jp-main{height:100%;max-height:none;min-height:0;overflow:hidden}
.jp aside{background:var(--paper);min-height:0;overflow:auto;padding:0 14px 18px;border-color:var(--line);overscroll-behavior:contain}
.jp :is(button,select,input[type=number],input[type=text]){background:var(--paper);border:1px solid var(--line);color:inherit;min-height:34px;padding:6px 9px;border-radius:7px;font:inherit;font-size:12px;font-weight:500;min-width:0}
.jp button{transition:color .12s,background-color .12s,transform .1s;white-space:nowrap}
.jp button:active:enabled{transform:scale(.96)}.jp button:enabled:hover,.jp button[aria-pressed=true]{color:var(--blue);background:color-mix(in srgb,var(--blue) 9%,var(--paper))}
.jp button.jp-primary:enabled:hover{color:white}
.jp-bar{padding:10px;flex-wrap:nowrap;overflow-x:auto;flex-shrink:0;scrollbar-width:thin;gap:5px;border-bottom:1px solid var(--line);background:var(--paper)}
.jp-bar button{flex:none;border-color:transparent}.jp-bar .jp-split{height:20px;border-left:1px solid var(--line);flex:none;margin:0 3px}
.jp .jp-bar [data-b=exportTab]{margin-left:auto}.jp button.jp-icon{padding:6px;display:inline-grid;place-items:center;width:34px;flex:none}
.jp svg{height:17px;width:17px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.6}
.jp .jp-line{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}
.jp .jp-line b{margin-right:auto}.jp .jp-line select{flex:1;min-width:0}
.jp .jp-view{min-height:0;isolation:isolate;overflow:hidden;touch-action:pan-y}
.jp-view:focus-visible{outline-offset:-4px}
.jp .jp-frame{box-shadow:0 6px 24px #11182d21,0 0 0 1px #11182d12;transform-origin:center;position:absolute}
.jp .jp-frame canvas{cursor:default}.jp .jp-frame.jp-movable canvas{cursor:move;touch-action:none}
.jp .jp-frame.jp-panning canvas{touch-action:none;cursor:grab}
.jp .jp-frame.jp-dragging canvas{cursor:grabbing}
.jp .jp-frame.jp-movable:focus-within{outline:1px solid var(--blue)}
.jp .jp-foot{padding:6px 10px;display:flex;align-items:center;gap:5px;min-height:46px}
.jp .jp-caption{flex:1;min-width:0;padding:0 8px 0 0;color:var(--muted,#67707f);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}
.jp .jp-foot button{background:transparent;border-color:transparent;flex:none}
.jp .jp-tabs{position:sticky;z-index:2;top:0;display:flex;align-items:center;gap:4px;justify-content:space-between;padding:10px 0;background:var(--paper);border-bottom:1px solid var(--line);margin-bottom:12px}
.jp .jp-tabs button{border:0;flex:auto}
.jp .jp-tabs button[aria-pressed=true]{font-weight:650}
.jp .jp-controls{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;min-width:0}
.jp .jp-rows{max-height:clamp(125px,27dvh,315px);overflow-y:auto;margin:4px 0 8px;scrollbar-width:thin}
.jp .jp-row{display:flex;align-items:center;gap:2px;padding:3px;border-radius:7px;border:1px solid transparent}
.jp .jp-row[data-selected]{background:color-mix(in srgb,var(--blue) 9%,var(--paper));border-color:color-mix(in srgb,var(--blue) 30%,var(--paper))}
.jp .jp-row button,.jp .jp-row button[aria-pressed=true]{border:0;background:transparent;text-align:left;display:flex;align-items:center;gap:8px;padding:3px 6px;min-width:0}
.jp .jp-row button:first-child{justify-content:center}
.jp .jp-row button:last-child{flex:1}
.jp .jp-row button span{flex:1;min-width:0;text-overflow:ellipsis;overflow:hidden}.jp .jp-row small{color:var(--muted,#67707f);font-size:10px;font-variant-numeric:tabular-nums}
.jp .jp-row canvas,.jp .jp-row i{width:38px;height:29px;border-radius:4px;display:grid;place-items:center;flex:none;background:#e2e7f850}
.jp .jp-row canvas{object-fit:contain}
.jp .jp-stacks{display:flex;gap:5px}.jp .jp-stacks button{flex:1}
.jp .jp-stacks [data-b=delete]{margin-left:auto;flex:0 0 auto}
.jp .jp-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 12px}
.jp .jp-grid label{min-width:0}.jp .jp-grid input[type=number]{width:70px;min-width:0;font-variant-numeric:tabular-nums}
.jp .jp-rename{width:100%;margin-bottom:9px}
.jp .jp-label{font-size:11px;color:var(--muted,#67707f);letter-spacing:.04em;text-transform:uppercase;overflow-wrap:anywhere}
.jp .jp-row[draggable=true] button:last-child{cursor:grab}
.jp .jp-row.jp-target{box-shadow:inset 0 -3px var(--blue)}
.jp .jp-row.jp-target.jp-up{box-shadow:inset 0 3px var(--blue)}
.jp .jp-grid .jp-line{flex-wrap:nowrap}.jp .jp-grip{border-radius:4px;right:-2px;bottom:-2px;height:24px;width:24px}
.jp .jp-tune input[type=range]{margin-bottom:7px}.jp small.jp-sublabel{display:block;font-size:12px;color:var(--muted,#67707f);line-height:1.45;margin:7px 0 12px}
.jp .jp-sliders{padding-top:10px}
.jp [data-b=move][aria-pressed=true],.jp [data-b=pan][aria-pressed=true]{border-color:color-mix(in srgb,var(--blue) 18%,var(--paper))}
@media(max-width:780px){
  .jp{grid-template-columns:minmax(0,1fr);grid-template-rows:53% 47%}
  .jp aside{border-top:1px solid var(--line);overscroll-behavior:auto}
  .jp .jp-bar{padding:6px}.jp .jp-foot{padding:3px 8px;min-height:39px}.jp .jp-view{height:auto;min-height:0;flex:1}
  .jp .jp-rows{max-height:185px}.jp .jp-tabs{margin-bottom:8px;padding:6px 0}
  .jp .jp-main{min-height:0;position:relative;overflow:hidden}.jp .jp-rows button{min-height:38px}
  .jp input[type=number],.jp input[type=text],.jp select{font-size:16px}.jp .jp-controls{margin-bottom:4px}
}
@media(max-height:500px){.jp{grid-template-columns:minmax(0,1fr) minmax(225px,40%);grid-template-rows:100%}.jp .jp-main{position:relative}.jp .jp-grid{grid-template-columns:1fr}.jp .jp-view{height:auto;min-height:0;flex:1}.jp aside section.jp-sliders{display:block}}
.jp .jp-stroke-top,.jp .jp-stroke-mobile,.jp [data-mark=advanced]{display:none}
@media(max-width:780px) and (min-height:501px){
  .jp.jp-stroke-mode{grid-template-rows:minmax(0,1fr) auto}
  .jp.jp-stroke-mode .jp-bar,.jp.jp-stroke-mode .jp-normal-caption,.jp.jp-stroke-mode .jp-desktop-stroke,
  .jp.jp-stroke-mode .jp-tabs,.jp.jp-stroke-mode .jp-layer-list,.jp.jp-stroke-mode .jp-layer-settings,
  .jp.jp-stroke-mode .jp-stroke-tools:not(.jp-stroke-tools-open){display:none}
  .jp.jp-stroke-mode .jp-stroke-top{display:flex;align-items:center;gap:6px;padding:5px 10px;background:var(--paper);border-bottom:1px solid var(--line)}
  .jp-stroke-top div{flex:1;min-width:0}.jp-stroke-top strong,.jp-stroke-top span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .jp-stroke-top span{font-size:11px;color:var(--muted,#67707f)}
  .jp.jp-stroke-mode .jp-stroke-mobile{display:block}
  .jp.jp-stroke-mode aside{max-height:34dvh;padding:0 12px env(safe-area-inset-bottom,0px);overscroll-behavior:contain}
  .jp.jp-stroke-mode .jp-marks{padding:8px 0;margin:0;border:0}
  .jp.jp-stroke-mode .jp-marks .jp-line{margin-bottom:5px}
  .jp.jp-stroke-mode .jp-pick-copy{font-size:12px;color:var(--muted,#67707f);margin:0 0 5px;min-height:17px}
  .jp.jp-stroke-mode .jp-foot{justify-content:center;min-height:48px;background:var(--paper);border-top:1px solid var(--line)}
  .jp.jp-stroke-mode .jp-stroke-top button,.jp.jp-stroke-mode .jp-foot button,.jp.jp-stroke-mode .jp-marks button{min-height:44px;min-width:44px}
  .jp.jp-stroke-mode [data-mark=advanced]{display:inline-block}
  .jp.jp-stroke-mode .jp-stroke-tools{border-top:1px solid var(--line);padding-top:8px}
}
@media(prefers-reduced-motion:reduce){.jp button{transition:none}}
`;
const paths={
 folder:'M2 6V4h7l3 3h10v13H2z',right:'M9 5l7 7-7 7',
 undo:'M4 10h10a6 6 0 1 1 0 12H7M10 4l-6 6 6 6',
 redo:'M20 10H10a6 6 0 1 0 0 12h7M14 4l6 6-6 6',
 move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
 crop:'M6 2v16h16M2 6h16v16M3 21L21 3',
 turn:'M4 11a8 8 0 1 1 2 7M4 4v7h7',
 flip:'M12 2v20M8 5v14H2ZM16 5v14h6Z',
 compare:'M12 2v20M4 5h16v14H4Z M5 18l6-6M5 13l6-6',
 up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',
 delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
 show:'M2 12q10-15 20 0-10 15-20 0ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 hide:'M3 3l18 18M8 6Q16 2 22 12l-3 4M5 8l-3 4q6 10 15 6',
 adjust:'M12 2a10 10 0 1 0 .01 0M12 2v20M13 6l3 3M13 10l6 6M13 14l4 4',
 zoomOut:'M4 12h16',zoomIn:'M4 12h16M12 4v16'
};
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>';
const action=(id,label)=>'<button type="button" class="jp-icon" aria-label="'+label+'" title="'+label+'" data-b="'+id+'">'+icon(id)+'</button>';
const adjust=(key,title,min,max,step=1)=>'<label><span>'+title+'</span><output></output><input aria-label="'+title+'" data-k="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
const brushCss=`
.jp .jp-tabs button{padding:6px 7px}
.jp .jp-frame.jp-brushing canvas{cursor:crosshair;touch-action:none}
.jp .jp-brush-dot{position:absolute;pointer-events:none;border:1px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #15110fa8;transform:translate(-50%,-50%)}
.jp .jp-well{border-radius:9px;background:#1e2021;padding:8px 12px;margin-bottom:12px;color:#e6c897}
.jp .jp-well canvas{width:100%;height:52px;display:block}.jp .jp-well small{font:500 10px system-ui;letter-spacing:.12em;text-transform:uppercase}
.jp .jp-brush-page :is(input[type=color],select){cursor:pointer;min-height:34px}
.jp .jp-brush-page input[type=color]{width:45px;padding:1px 3px;border:1px solid var(--line);background:var(--paper);border-radius:6px}
.jp .jp-swatch{display:flex;gap:4px;margin:5px 0 11px}
.jp .jp-swatch button{flex:1;height:30px;min-height:30px;padding:0;border:1px solid #0002}
.jp .jp-swatch button:enabled:hover{outline:2px solid var(--blue);outline-offset:1px}
.jp .jp-brush-page summary{font-size:13px;font-weight:600;cursor:pointer;margin:14px 0}
.jp .jp-brush-page details{border-top:1px solid var(--line);margin-top:12px}
.jp .jp-brush-page input[type=range]{margin-bottom:9px}.jp .jp-brush-page label{touch-action:manipulation}
.jp .jp-brush-readout{font-variant-numeric:tabular-nums}
.jp .jp-brush-page .jp-blank{margin-top:8px;border-top:1px solid var(--line);padding-top:12px}
`;
const brushSlider=(key,title,min,max,value)=>'<label><span>'+title+'</span><output></output><input aria-label="'+title+'" data-brush="'+key+'" type="range" min="'+min+'" max="'+max+'" value="'+value+'"></label>';
const brushPage=`<div class="jp-page jp-brush-page" hidden>
  <div class="jp-line"><b>Brush</b><select aria-label="Brush preset" class="jp-preset">${Object.entries(tips).map(([id,[label]])=>'<option value="'+id+'">'+label+'</option>').join('')}</select><input aria-label="Paint color" type="color" value="#d9ad73" class="jp-pigment"></div>
  <div class="jp-well"><small>Hollow forge &nbsp; / &nbsp; <span class="jp-brush-readout"></span></small><canvas width="512" height="104" aria-label="Live brush sample"></canvas></div>
  <div class="jp-swatch">${Object.entries({'Coal':'#191922','Lichen':'#82895a','Verdigris':'#4c7873','Rust':'#a4492e','Ember':'#ff8b39','Bronze':'#d9ad73','Bone':'#f2e9d8','Snow':'#ffffff'}).map(([k,v])=>'<button title="'+k+'" aria-label="'+k+'" data-pigment="'+v+'" style="background:'+v+'"></button>').join('')}</div>
  ${brushSlider('size','Diameter',1,512,84)}${brushSlider('flow','Flow',1,100,82)}${brushSlider('grain','Grain',0,100,82)}
  <div class="jp-line"><label><input type="checkbox" class="jp-custom-edge"> Custom brush edge</label></div>
  ${brushSlider('hardness','Hardness',0,100,25)}
  <div class="jp-line"><button data-b="newPaint">+ Paint layer</button><button data-b="eraser" title="Erase paint (E)">Eraser</button></div>
  <small class="jp-sublabel jp-destination"></small>
  <details><summary>Pen dynamics</summary>
  <div class="jp-line">Response<select aria-label="Pressure response" class="jp-curve"><option value="soft">Soft touch</option><option value="balanced" selected>Balanced</option><option value="firm">Firm touch</option></select></div>
  ${brushSlider('sizePressure','Pressure → size',0,100,96)}${brushSlider('flowPressure','Pressure → flow',0,100,100)}
  ${brushSlider('taper','Lift taper',0,100,65)}${brushSlider('smooth','Stabilizer',0,90,30)}
  <small class="jp-sublabel">Pen pressure controls width and pigment separately. A mouse or finger paints at full pressure. Use [ and ] for size.</small></details>
  <div class="jp-line jp-blank"><select aria-label="New canvas size" class="jp-paper"><option value="4096x4096">4K square</option><option value="3840x2160">4K landscape</option><option value="2160x3840">4K portrait</option><option value="3072x3840">4:5 portrait · Large</option><option value="2048x2560">4:5 portrait · Layers</option><option value="1280x1600">4:5 portrait · Sketch</option><option value="1920x1080">Full HD</option></select><button data-b="blank">New canvas</button></div>
  <small class="jp-sublabel">Replaces this photo with a transparent canvas. Save first to keep both.</small>
</div>`;

const template='<style>'+css+photoCss+brushCss+'</style><div class="jp">'+
  '<div class="jp-main"><div class="jp-bar">'+
  '<button data-b="pick" title="Replace the current photo document">Open photo</button><input hidden type="file" accept="'+types+'">'+
  action('undo','Undo')+action('redo','Redo')+'<span class="jp-split"></span>'+
  '<button data-b="brush" title="Brushes (B)">Brush</button>'+action('move','Move selected layer')+'<button data-b="pan">Pan</button>'+action('crop','Crop')+action('turn','Rotate canvas 90°')+action('flip','Flip canvas')+
  action('compare','Before')+'<button class="jp-primary" data-b="exportTab">Export</button></div>'+
  '<div class="jp-stroke-top"><div><strong>Select a stroke</strong><span class="jp-stroke-layer"></span></div><button data-mark="undo">Undo</button><button data-mark="exit">Done</button></div>'+
  '<div class="jp-view" tabindex="0" aria-label="Photo canvas. Use arrow keys to nudge a selected image; hold Shift to move ten pixels.">'+
  '<div class="jp-frame"><canvas aria-label="Edited photo"></canvas><i hidden class="jp-brush-dot"></i><div hidden class="jp-box"><div class="jp-grip"></div></div></div></div>'+
  '<div class="jp-foot"><div class="jp-caption jp-normal-caption"></div>'+action('zoomOut','Zoom out')+'<button data-b="zoom" title="Fit canvas"></button>'+action('zoomIn','Zoom in')+'</div></div>'+
  '<aside><div class="jp-cropping" hidden><div class="jp-line"><b>Crop canvas</b><button data-b="full">Full image</button></div>'+
  '<p>Drag the crop or pull its corner. Coordinates are before rotation and flip.</p>'+
  '<div class="jp-crop-fields">'+['Left','Top','Width','Height'].map((s,i)=>'<label>'+s+'<input type="number" data-c="'+i+'"></label>').join('')+'</div>'+
  '<button data-b="cancel">Cancel</button> <button data-b="commit" class="jp-primary">Apply crop</button></div>'+
  '<div class="jp-adjust"><div class="jp-tabs">'+['Layers','Adjust','Export','Brushes'].map((t,i)=>'<button data-tab="'+i+'">'+t+'</button>').join('')+'</div>'+
  '<div class="jp-page"><div class="jp-layer-list"><div class="jp-controls"><button data-b="layer">+ Image</button><input class="jp-layerpick" hidden type="file" accept="'+types+'"><button data-b="adjust">+ Adjustment</button></div>'+
  '<div class="jp-rows" aria-label="Layers, top first"></div><div class="jp-stacks">'+action('up','Move layer up')+action('down','Move layer down')+'<button data-b="duplicate">Duplicate</button>'+action('delete','Delete layer')+'</div>'+
  `<div class="jp-line jp-folders"><select class="jp-range" aria-label="Group selected layer through another adjacent layer" title="Select a range of adjacent layers"></select><button data-b="group" title="Group selected range (Ctrl/⌘ G)">Group</button><button data-b="ungroup" title="Dissolve this folder (Shift Ctrl/⌘ G)">Ungroup</button></div>
<button data-b="strokes" class="jp-wide" aria-expanded="false">Select a stroke</button></div>
<section class="jp-marks" hidden>
  <div class="jp-stroke-mobile"><p class="jp-pick-copy" role="status"></p><div class="jp-line jp-pick-actions" hidden><b class="jp-picked"></b></div></div>
  <div class="jp-stroke-tools">
  <div class="jp-line jp-desktop-stroke"><b>Stroke editor</b><button data-mark="locate" aria-pressed="false">Locate</button><button data-mark="close">Done</button></div>
  <small class="jp-sublabel jp-desktop-stroke">Pick a mark on this layer in the canvas, or scrub through its history. Locate shows its path, never exported.</small>
  <div class="jp-line"><button data-mark="prev" aria-label="Previous stroke">‹</button><label>Stroke <input aria-label="Stroke number" type="number" min="1" step="1" class="jp-mark-index"></label><output class="jp-total"></output><button data-mark="next" aria-label="Next stroke">›</button></div>
  <input type="range" class="jp-scrub" aria-label="Browse strokes" min="1" step="1">
  <div class="jp-line"><select aria-label="Stroke brush" class="jp-mark-preset"><option value="charcoal">Kiln charcoal</option><option value="bristle">Boar bristle</option><option value="moss">Crypt moss</option><option value="ember">Ember dust</option><option value="mist">Ash wash</option><option value="ink">Iron ink</option><option value="erase">Eraser</option></select><input type="color" class="jp-mark-color" aria-label="Stroke color"></div>
  <div class="jp-grid"><label>Size<input type="number" aria-label="Stroke size" data-mark-field="size" min="1" max="512" step="any"></label><label>Flow<input type="number" aria-label="Stroke flow" data-mark-field="flow" min="1" max="100" step="any"></label><label>Grain<input type="number" aria-label="Stroke grain" data-mark-field="grain" min="0" max="100" step="any"></label><button data-mark="toggle">Hide</button></div>
  <small class="jp-sublabel jp-pressure"></small>
  <div class="jp-stacks"><button data-mark="down">Earlier</button><button data-mark="up">Later</button><button data-mark="delete">Delete stroke</button></div>
  </div>
  <button data-mark="advanced" aria-expanded="false" class="jp-wide">Browse all strokes</button>
</section>`+
  '<section class="jp-layer-settings"><input class="jp-rename" aria-label="Layer name" maxlength="240" type="text">'+
  '<div class="jp-line">Blend<select class="jp-blend" aria-label="Blend mode">'+mixes.map((m,i)=>'<option value="'+m+'">'+(i?m[0].toUpperCase()+m.slice(1).replace("-"," "):'Normal')+'</option>').join('')+'</select></div>'+
  adjust('opacity','Opacity',0,100)+'<div class="jp-geom"><div class="jp-grid">'+['x','y','scale','angle'].map((k,i)=>'<label>'+['X','Y','Size %','Angle °'][i]+'<input type="number" data-pos="'+k+'"></label>').join('')+'</div><small class="jp-sublabel">Drag an image on the canvas. Offsets are in source pixels.</small><button data-b="center">Reset position & size</button></div>'+
  '<small class="jp-sublabel jp-effect">Adjustments affect visible layers below. Open Adjust for filters and tone.</small></section></div>'+
  '<div class="jp-page jp-tune" hidden><div class="jp-line"><b>Filter</b><button data-b="reset">Reset tone & filter</button></div><p class="jp-label"></p>'+
  '<div class="jp-line"><select class="jp-filter" aria-label="Filter">'+Object.entries(looks).map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join('')+'</select></div>'+
  adjust('strength','Filter strength',0,100)+'<section class="jp-sliders">'+Object.entries(controls).map(([k,[label,max,step]])=>adjust(k,label,-max,max,step)).join('')+'</section></div>'+
  '<div class="jp-page" hidden><div class="jp-line"><b>Image</b><select aria-label="Image format" class="jp-format"><option>PNG</option><option>JPEG</option><option>WebP</option></select></div>'+
  '<label class="jp-line">Width (px)<input class="jp-size" type="number" min="1"><output class="jp-height"></output></label>'+
  '<label hidden class="jp-quality">Quality<output>92%</output><input type="range" min="1" max="100" value="92"></label>'+
  '<button class="jp-primary jp-wide" data-b="export">Export PNG</button><small hidden class="jp-matte">Transparency will become white.</small>'+
  '<small class="jp-sublabel">Exports a flat image of visible layers. Use Save for the editable project, including hidden layers and original images.</small></div>'+brushPage+'</div></aside></div>';

function mount(root,api){
  root.innerHTML=template;
  const q=selector=>root.querySelector(selector),all=selector=>Array.from(root.querySelectorAll(selector));
  const btn=name=>q('[data-b="'+name+'"]');
  const view=q('.jp-view'),frame=q('.jp-frame'),canvas=q('canvas'),box=q('.jp-box'),aside=q('aside'),rows=q('.jp-rows');
  const pick=q('[type=file]'),fmt=q('.jp-format'),quality=q('.jp-quality input'),size=q('.jp-size');
  const blend=q('.jp-blend'),filter=q('.jp-filter'),rename=q('.jp-rename'),add=q('.jp-layerpick');
  let doc=fresh({image:sample(),original:null},'Sierra · Sample');
  let undo=[],redo=[],drag=null,crop=null,before=false,last=null,raf=0,serial=0,dead=false;
  let zoom=1,panX=0,panY=0,pan=false,page=0,previousWidth=0,reordering=-1;
  const dim=()=>doc.s.turn%2?[doc.s.crop[3],doc.s.crop[2]]:doc.s.crop.slice(2);
  const W=()=>doc.base.image.width,H=()=>doc.base.image.height;
  const active=()=>doc.layers[doc.index];
  const axes=()=>({x:[-2*W(),2*W()],y:[-2*H(),2*H()],angle:[-180,180],scale:[1,500]});
  const resetView=()=>{zoom=1;panX=panY=0;pan=false};
  const preset=q('.jp-preset'),pigment=q('.jp-pigment'),cursor=q('.jp-brush-dot'),curve=q('.jp-curve');
  const edgeOverride=q('.jp-custom-edge');
  const slider=k=>q('[data-brush="'+k+'"]'),value=k=>+slider(k).value;
  let pen=null,brushRaf=0,lastTip='charcoal',swatchRaf=0;
  const paintable=l=>l.asset?.strokes&&shown(l)&&l.opacity>0;
  const brushOn=()=>page===3&&!crop&&!pan&&!before;
  function settings(){
    return {preset:preset.value,color:pigment.value,size:value('size'),flow:value('flow'),grain:value('grain'),
      ...(edgeOverride.checked?{hardness:value('hardness')}:{}),sizePressure:value('sizePressure'),flowPressure:value('flowPressure'),seed:1+Math.floor(Math.random()*2147483647)};
  }
  function sampleTip(){
    if(dead)return;
    const c=q('.jp-well canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.clearRect(0,0,c.width,c.height);
    const tip=settings(),points=[];
    for(let i=0;i<=48;i++){
      const t=i/48;
      points.push([36+t*440,52+Math.sin(t*6.28)*12,response(Math.sin(t*Math.PI)**.7,curve.value)]);
    }
    if(tip.preset==='erase'){ctx.fillStyle='#c7a773';ctx.fillRect(0,0,c.width,c.height)}
    rasterStroke(ctx,c.width,c.height,{...tip,size:Math.min(74,Math.max(4,tip.size*.52)),seed:71,points});
  }
  function showTip(){
    slider('hardness').disabled=!edgeOverride.checked;
    for(const i of all('[data-brush]'))i.previousElementSibling.textContent=i.value+(i.dataset.brush==='size'?' px':'%');
    q('.jp-brush-readout').textContent=value('size')+' px';
    btn('eraser').setAttribute('aria-pressed',String(preset.value==='erase'));
    cancelAnimationFrame(swatchRaf);swatchRaf=requestAnimationFrame(sampleTip);
  }
  function changeTip(){
    const [label,size,flow,grain]=tips[preset.value];
    if(preset.value!=='erase')lastTip=preset.value;
    slider('size').value=size;slider('flow').value=flow;slider('grain').value=grain;
    showTip();
  }
  preset.onchange=changeTip;
  edgeOverride.onchange=showTip;
  for(const el of [...all('[data-brush]'),pigment,curve])el.oninput=showTip;
  for(const b of all('[data-pigment]'))b.onclick=()=>{pigment.value=b.dataset.pigment;showTip()};
  btn('eraser').onclick=()=>{preset.value=preset.value==='erase'?lastTip:'erase';changeTip()};
  btn('brush').onclick=()=>{showTab(3);view.focus({preventScroll:true})};
  function brushState(){
    cursor.hidden=true;
    btn('brush').disabled=!!crop;
    btn('brush').setAttribute('aria-pressed',String(brushOn()));
    frame.classList.toggle('jp-brushing',brushOn());
    btn('move').setAttribute('aria-pressed',String(!pan&&!crop&&!brushOn()));
    if(page!==3)return;
    const l=active();
    q('.jp-destination').textContent=before?'Showing original. Turn Before off to paint.':pan?'Panning. Tap Brush to paint.':
      paintable(l)?'Painting on '+l.label+' · '+l.asset.strokes.length+(l.asset.strokes.length===1?' stroke':' strokes'):'Your next stroke creates a new paint layer above '+l.label+'.';
  }
  function newCanvas(o){
    if(dead||crop||drag||pen||!only(o,['width','height']))throw Error('Finish the current edit first.');
    const base=blankSource(o.width,o.height),next=fresh(base,'Untitled '+o.width+' × '+o.height);
    next.layers[0].label='Transparent base';
    previousWidth=0;resetView();serial++;commit(next);showTab(3);
    api.status('Transparent canvas · '+o.width+' × '+o.height+' px. Paint or undo to restore the photo.');
    return {width:o.width,height:o.height};
  }
  btn('blank').onclick=()=>{try{const [width,height]=q('.jp-paper').value.split('x').map(Number);newCanvas({width,height})}catch(e){api.status(e.message)}};
  function paint(payload,empty=false){
    if(dead||crop||drag||pen)throw Error('Finish the current edit first.');
    if(!only(payload,['name','newLayer','strokes'])||!Array.isArray(payload.strokes)||
      (!empty&&!payload.strokes.length)||payload.strokes.length>512||
      payload.newLayer!==undefined&&typeof payload.newLayer!=='boolean'||
      payload.name!==undefined&&(typeof payload.name!=='string'||!payload.name.trim()||payload.name.length>240))throw Error('Invalid paint request. Use up to 512 strokes.');
    const curr=active(),prev=!payload.newLayer&&paintable(curr)?curr.asset:null;
    if(!prev&&payload.strokes[0]?.preset==='erase')throw Error('Select a visible paint layer to erase.');
    const asset=withHidden(paintSource(payload.strokes,W(),H(),prev),prev?.hidden);
    let next;
    if(prev)next=withLayer(doc,{asset});
    else {
      next=addLayer(doc,instance(asset,payload.name?.trim()||'Paint '+(1+doc.layers.filter(l=>l.asset?.strokes).length)));
    }
    checkStack(next.layers);
    // Transfer the native cache only if no other layer references it. Undo
    // will reconstruct a discarded cache from its immutable command list.
    const prior=prev&&surfaces.get(prev);
    if(prior&&!next.layers.some(l=>l.asset===prev)){
      surfaces.delete(prev);
      try{
        const ctx=prior.getContext('2d',{willReadFrequently:true});
        for(let i=prev.strokes.length;i<asset.strokes.length;i++)rasterStroke(ctx,W(),H(),asset.strokes[i]);
        surfaces.set(asset,prior);
      }catch(error){prior.width=prior.height=0;draw();throw error}
    }else surface(asset);
    commit(next);
    return {added:payload.strokes.length,index:doc.index,strokes:asset.strokes.length};
  }
  btn('newPaint').onclick=()=>{try{paint({newLayer:true,strokes:[]},true)}catch(e){api.status(e.message)}};
  function localPoint(x,y,l=active()){
    const [cx,cy,w,h]=doc.s.crop,[a,b]=displacement(x,y);
    let u=cx+w/2+a,v=cy+h/2+b;
    if(paintable(l)){
      const theta=-l.angle*Math.PI/180,k=100/l.scale,dx=u-W()/2-l.x,dy=v-H()/2-l.y;
      u=W()/2+k*(dx*Math.cos(theta)-dy*Math.sin(theta));
      v=H()/2+k*(dx*Math.sin(theta)+dy*Math.cos(theta));
    }
    return [u,v];
  }
  function paintPoint(e,final=false){
    const d=pen,r=d.rect,[w,h]=dim(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    if(x<0||y<0||x>1||y>1)return;
    const [u,v]=localPoint((x-.5)*w,(y-.5)*h);
    if(u<0||v<0||u>W()||v>H())return;
    const last=d.points.at(-1),p=d.isPen?response(clamp(final&&e.pressure===0?(last?.[2]??1):e.pressure),final&&e.pressure===0?'balanced':d.curve):1;
    const a=last&&!final?d.smooth:0;
    const pt=last?[u*(1-a)+a*last[0],v*(1-a)+a*last[1],p*(1-a)+a*last[2]]:[u,v,p];
    if(last&&Math.hypot(pt[0]-last[0],pt[1]-last[1])<(final?.01:Math.max(.4,d.tip.size/24)))return;
    if(d.points.length>=8191){d.full=true;return}
    d.points.push(pt);
    // The live overlay draws in view pixels. The committed stroke below goes
    // through the untouched source-space samples and native textured renderer.
    d.preview.push([x*canvas.width,y*canvas.height,pt[2]]);
    if(!brushRaf)brushRaf=requestAnimationFrame(previewInk);
  }
  function previewInk(){
    brushRaf=0;if(!pen||!pen.preview.length)return;
    const d=pen,k=canvas.width/dim()[0]*(paintable(active())?active().scale/100:1);
    const points=d.preview.splice(0);
    if(d.tail)points.unshift(d.tail);
    d.tail=points.at(-1);
    if(d.tip.preset==='erase'){
      // Only the selected layer is erased. Mark the pending path instead of
      // erasing lower layers in the flattened screen preview.
      const ctx=canvas.getContext('2d');
      ctx.save();ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
      for(const [x,y] of points)ctx.lineTo(x,y);
      ctx.strokeStyle='#1119';ctx.lineWidth=3;ctx.stroke();
      ctx.strokeStyle='#fffc';ctx.lineWidth=1;ctx.stroke();ctx.restore();return;
    }
    rasterStroke(canvas.getContext('2d'),canvas.width,canvas.height,{...d.tip,size:d.tip.size*k,points});
  }
  function startInk(e){
    if(pen||drag||e.button!==0)return;
    if(preset.value==='erase'&&!paintable(active())){api.status('Select a paint layer to erase.');return}
    e.preventDefault();view.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    cancelAnimationFrame(raf);
    pen={id:e.pointerId,tip:settings(),points:[],preview:[],rect:canvas.getBoundingClientRect(),isPen:e.pointerType==='pen',
      curve:curve.value,taper:value('taper'),smooth:value('smooth')/100};
    paintPoint(e);
  }
  function stopInk(e){
    if(!pen||e&&pen.id!==e.pointerId)return;
    const d=pen;
    if(e?.type==='pointerup')paintPoint(e,true);
    pen=null;cancelAnimationFrame(brushRaf);brushRaf=0;cursor.hidden=true;
    if(e?.type!=='pointerup'||!d.points.length){draw();return}
    try{
      const points=d.isPen?finishPen(d.points,d.tip.size,d.taper):d.points;
      paint({strokes:[{...d.tip,points}]});
      if(d.full)api.status('Stroke limit reached. Continue in a new stroke.');
    }catch(error){api.status(error.message);draw()}
  }
  canvas.onpointerleave=()=>{cursor.hidden=true};
  function hoverInk(e){
    if(e.pointerType==='touch')return;
    const rect=canvas.getBoundingClientRect(),k=rect.width/dim()[0]*(paintable(active())?active().scale/100:1);
    const size=2*widthAt(pen?.tip||settings(),pen?.points.at(-1)?.[2]??1)*k;
    cursor.hidden=false;
    Object.assign(cursor.style,{left:e.clientX-rect.left+'px',top:e.clientY-rect.top+'px',width:size+'px',height:size+'px'});
  }

  function position(){
    const [w,h]=crop?[W(),H()]:dim();
    const k=zoom*Math.min(Math.max(1,view.clientWidth-32)/w,Math.max(1,view.clientHeight-32)/h);
    const dx=Math.max(0,(w*k-view.clientWidth)/2+40),dy=Math.max(0,(h*k-view.clientHeight)/2+40);
    panX=zoom===1?0:clamp(panX,-dx,dx);panY=zoom===1?0:clamp(panY,-dy,dy);
    Object.assign(frame.style,{width:w*k+'px',height:h*k+'px',transform:'translate('+panX+'px,'+panY+'px)'});
    btn('zoom').textContent='Fit · '+Math.round(k*100)+'%';
    btn('zoomOut').disabled=crop||zoom<=1;btn('zoomIn').disabled=crop||zoom>=8;
    btn('pan').disabled=!!crop||zoom<=1;
    return k;
  }
  function draw(){
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{
      if(dead||pen||!view.clientWidth||!view.clientHeight)return;
      const [w,h]=crop?[W(),H()]:dim();
      const k=position();
      const f=Math.min(1,k*(window.devicePixelRatio||1),(drag||last?1152:2048)/Math.max(w,h));
      try{
        const renderDoc=crop?{...doc,s:initial(w,h)}:doc;
        composite(renderDoc,canvas,Math.max(1,Math.round(w*f)),Math.max(1,Math.round(h*f)),before);
        if(crop)showBox();else traceMark();
      }catch(err){api.status(err.message)}
    });
  }
  const observer=new ResizeObserver(draw);observer.observe(view);
  function updateSize(){
    const [w,h]=dim();
    size.max=w;
    q('.jp-height').textContent='× '+ Math.max(1,Math.round(clamp(+size.value,1,w)*h/w));
  }
  size.oninput=updateSize;
  size.onchange=()=>{size.value=Math.round(clamp(+size.value,1,dim()[0]));updateSize()};
  function showTab(n){
    if(pen)stopInk();
    page=n;
    if(n===3){before=false;pan=false;showTip()}
    brushState();
    all('.jp-page').forEach((el,i)=>{el.hidden=i!==n});
    all('[data-tab]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===n)));
    aside.scrollTop=0;
    if(!dead)sync();
  }
  all('[data-tab]').forEach((el,i)=>el.onclick=()=>showTab(i));
  btn('exportTab').onclick=()=>showTab(2);
  const range=q('.jp-range'),marks=q('.jp-marks'),scrub=q('.jp-scrub'),number=q('.jp-mark-index');
  const markButton=k=>q('[data-mark="'+k+'"]');
  let mark=null,locate=false,picked=false,details=false,pickDrag=null;
  const panel=q('.jp'),phone=matchMedia('(max-width:780px) and (min-height:501px)');
  const touchMode=()=>phone.matches&&mark!==null;
  const pickCopy=q('.jp-pick-copy'),pickActions=q('.jp-pick-actions'),strokeTools=q('.jp-stroke-tools');
  const pickHint=()=>zoom>1?'Tap a mark. Drag to move around.':'Tap a mark on the canvas. Zoom in for precision.';
  function mobileMarks(message){
    const open=touchMode();
    panel.classList.toggle('jp-stroke-mode',open);
    if(!open)return;
    const l=active(),n=l.asset.strokes.length;
    q('.jp-stroke-layer').textContent=l.label;
    pickCopy.textContent=message??(!paintable(l)?'This layer is hidden. Use Browse all strokes to inspect it.':picked?'Tap another mark to change selection.':pickHint());
    pickActions.hidden=!picked;
    q('.jp-picked').textContent='Stroke '+(mark+1)+' of '+n;
    markButton('undo').disabled=!undo.length;
    markButton('advanced').textContent=details?'Hide stroke controls':picked?'Edit stroke':'Browse all strokes';
    markButton('advanced').setAttribute('aria-expanded',String(details));
    strokeTools.classList.toggle('jp-stroke-tools-open',details);
    if(!details)aside.scrollTop=0;
  }
  function phoneChange(){
    pickDrag=null;
    if(touchMode()){pan=false;locate=picked}
    sync();
  }
  phone.addEventListener('change',phoneChange);
  function folderRow(frag,g,i){
    const row=document.createElement('div'),toggle=document.createElement('button'),fold=document.createElement('button'),name=document.createElement('input');
    row.className='jp-folder';row.dataset.group=g.id;
    row.toggleAttribute('data-current',active().group?.id===g.id);
    toggle.innerHTML=icon(g.visible?'show':'hide');
    toggle.title=(g.visible?'Hide ':'Show ')+g.label;toggle.setAttribute('aria-label',toggle.title);
    toggle.onclick=()=>commit(changeGroup(doc,g.id,{visible:!g.visible}));
    const [lo,hi]=groupRange(doc.layers,i);
    fold.innerHTML=icon(g.collapsed?'right':'down')+icon('folder');
    fold.title=(g.collapsed?'Expand ':'Collapse ')+g.label+' · '+(hi-lo+1)+' layers';
    fold.setAttribute('aria-label',fold.title);fold.setAttribute('aria-expanded',String(!g.collapsed));
    fold.onclick=()=>{
      if(active().group?.id===g.id)mark=null;
      doc=changeGroup(doc,g.id,{collapsed:!g.collapsed});sync();
    };
    name.type='text';name.value=g.label;name.maxLength=80;name.setAttribute('aria-label','Group name');
    name.onchange=()=>{
      const label=name.value.trim().slice(0,80);
      if(label&&label!==g.label)commit(changeGroup(doc,g.id,{label}));else name.value=g.label;
    };
    name.onkeydown=e=>{if(e.key==='Enter')name.blur();if(e.key==='Escape'){name.value=g.label;name.blur()}};
    row.append(toggle,fold,name);frag.append(row);
  }
  function syncFolders(){
    const l=active();
    btn('group').disabled=!!l.group;btn('ungroup').disabled=!l.group;
    range.hidden=!!l.group;range.replaceChildren();
    if(!l.group){
      let a=doc.index,b=doc.index;
      while(a>0&&!doc.layers[a-1].group)a--;
      while(b+1<doc.layers.length&&!doc.layers[b+1].group)b++;
      for(let i=b;i>=a;i--){
        const option=document.createElement('option');
        option.value=String(i);option.textContent=i===doc.index?'This layer':'Through '+doc.layers[i].label;
        range.append(option);
      }
      range.value=String(doc.index);
    }
    btn('up').title=btn('down').title=l.group?'Move within this group, or move the folder at its edge':'Move layer';
  }
  btn('group').onclick=()=>{
    if(active().group)return;
    const end=Number(range.value);
    try{commit(makeGroup(doc,end));showTab(0);showActive();api.status('Grouped '+(1+Math.abs(doc.index-end))+' layer(s). New layers added here join this group.')}
    catch(e){api.status(e.message)}
  };
  btn('ungroup').onclick=()=>{
    const g=active().group;
    if(g){commit(changeGroup(doc,g.id,null));showTab(0);showActive()}
  };
  function inspect(index){
    const l=active();
    picked=details=locate=false;pickDrag=null;
    if(!l.asset?.strokes?.length||index===null)mark=null;
    else mark=clamp(Math.round(index),0,l.asset.strokes.length-1);
    if(mark!==null&&l.group?.collapsed)doc=changeGroup(doc,l.group.id,{collapsed:false});
    before=false;pan=false;showTab(0);showActive();
    if(mark!==null){if(touchMode())markButton('exit').focus({preventScroll:true});else marks.scrollIntoView?.({block:'nearest'})}
    else if(phone.matches&&!btn('strokes').hidden)btn('strokes').focus({preventScroll:true});
  }
  function syncMark(){
    const l=active(),asset=l.asset,count=asset?.strokes?.length||0;
    if(!count||page!==0||crop||l.group?.collapsed)mark=null;
    if(mark!==null)mark=clamp(mark,0,count-1);
    const open=mark!==null;
    marks.hidden=!open;btn('strokes').hidden=!asset?.strokes;btn('strokes').disabled=!count;
    btn('strokes').textContent=open?'Close strokes':'Select a stroke';
    btn('strokes').setAttribute('aria-expanded',String(open));
    frame.classList.toggle('jp-inspect',open&&!pan&&!before);
    mobileMarks();
    if(!open){picked=details=locate=false;return}
    showMark();
  }
  function showMark(){
    const asset=active().asset,s=asset.strokes[mark],n=asset.strokes.length,hidden=asset.hidden?.includes(mark);
    scrub.max=number.max=n;scrub.value=number.value=mark+1;
    q('.jp-total').textContent='/ '+n;
    markButton('prev').disabled=markButton('down').disabled=mark===0;
    markButton('next').disabled=markButton('up').disabled=mark===n-1;
    markButton('toggle').textContent=hidden?'Show':'Hide';
    markButton('locate').setAttribute('aria-pressed',String(locate));
    q('.jp-mark-color').value=s.color;q('.jp-mark-color').disabled=s.preset==='erase';
    q('.jp-mark-preset').value=s.preset;
    for(const field of all('[data-mark-field]'))field.value=s[field.dataset.markField];
    q('.jp-pressure').textContent=(hidden?'Hidden · ':'')+s.points.length+' samples · Size pressure '+s.sizePressure+'% · Flow pressure '+s.flowPressure+'%';
  }
  function editMark(patch){
    if(mark===null||dead||pen||drag||crop)return;
    const old=mark;
    try{
      const asset=reviseMark(active().asset,old,patch),next=withLayer(doc,{asset});
      checkStack(next.layers);
      if(patch==='up')mark++;if(patch==='down')mark--;
      commit(next);
    }catch(e){mark=old;api.status(e.message);syncMark()}
  }
  btn('strokes').onclick=()=>inspect(mark===null?(active().asset?.strokes?.length||1)-1:null);
  markButton('close').onclick=markButton('exit').onclick=()=>inspect(null);
  markButton('undo').onclick=()=>btn('undo').click();
  markButton('advanced').onclick=()=>{
    details=!details;mobileMarks();
    if(details)strokeTools.querySelector('[data-mark=prev]').focus({preventScroll:true});
  };
  markButton('locate').onclick=()=>{locate=!locate;showMark();draw()};
  function browse(n){
    if(mark===null)return;
    if(Number.isFinite(n))mark=clamp(Math.round(n),0,active().asset.strokes.length-1);
    if(touchMode())locate=picked=true;
    showMark();mobileMarks();if(locate)draw();
  }
  markButton('prev').onclick=()=>browse(mark-1);
  markButton('next').onclick=()=>browse(mark+1);
  scrub.oninput=()=>browse(+scrub.value-1);
  number.onchange=()=>browse(number.value===''?mark:+number.value-1);
  for(const k of ['up','down','delete','toggle'])markButton(k).onclick=()=>editMark(k);
  q('.jp-mark-color').onchange=e=>editMark({color:e.target.value});
  q('.jp-mark-preset').onchange=e=>editMark({preset:e.target.value});
  for(const field of all('[data-mark-field]'))field.onchange=()=>editMark({[field.dataset.markField]:+field.value});
  function pickMark(e){
    if(!paintable(active())){if(!touchMode())api.status('Show this layer first, or browse strokes below.');return}
    const r=canvas.getBoundingClientRect(),[w,h]=dim();
    const [x,y]=localPoint(((e.clientX-r.left)/r.width-.5)*w,((e.clientY-r.top)/r.height-.5)*h);
    const slop=e.pointerType==='touch'?12:2;
    const i=markAt(active().asset,x,y,slop*w/r.width*100/active().scale);
    if(i<0){if(touchMode())mobileMarks('Try a painted area on this layer, or zoom in.');else api.status('No stroke here on '+active().label+'.');return}
    locate=true;browse(i);
  }
  function traceMark(){
    if(mark===null||!locate||before||crop)return;
    const l=active(),s=l.asset.strokes[mark],ctx=canvas.getContext('2d');
    const [x,y,w,h]=doc.s.crop,[dw,dh]=dim(),k=canvas.width/dw;
    ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(doc.s.turn*Math.PI/2);
    ctx.scale((doc.s.flip?-1:1)*k,canvas.height/dh);
    ctx.translate(W()/2+l.x-x-w/2,H()/2+l.y-y-h/2);
    ctx.rotate(l.angle*Math.PI/180);ctx.scale(l.scale/100,l.scale/100);ctx.translate(-W()/2,-H()/2);
    ctx.beginPath();ctx.lineCap='round';ctx.lineJoin='round';
    const [a,b]=s.points[0];ctx.moveTo(a,b);
    for(const [u,v] of s.points)ctx.lineTo(u,v);
    if(s.points.length===1)ctx.lineTo(a+.01,b);
    ctx.strokeStyle='#091219';ctx.lineWidth=4/(k*l.scale/100);ctx.stroke();
    ctx.strokeStyle='#72f4ff';ctx.lineWidth=2/(k*l.scale/100);ctx.stroke();ctx.restore();
  }
  function layerList(){
    const frag=document.createDocumentFragment();
    for(let i=doc.layers.length-1;i>=0;i--){
      const l=doc.layers[i],row=document.createElement('div'),toggle=document.createElement('button'),select=document.createElement('button');
      if(l.group){
        if(doc.layers[i+1]?.group?.id!==l.group.id)folderRow(frag,l.group,i);
        if(l.group.collapsed)continue;
        row.setAttribute('data-child','');
        row.toggleAttribute('data-muted',!l.group.visible);
      }
      row.className='jp-row';row.draggable=true;row.dataset.i=i;
      row.toggleAttribute('data-selected',doc.index===i);
      toggle.title=(l.visible?'Hide ':'Show ')+l.label;toggle.setAttribute('aria-label',toggle.title);
      toggle.innerHTML=icon(l.visible?'show':'hide');
      toggle.onclick=()=>apply({index:i,visible:!l.visible});
      select.setAttribute('aria-pressed',String(doc.index===i));
      select.title='Select '+l.label;
      select.onclick=e=>{
        if(e.shiftKey&&!l.group&&!active().group&&Array.from(range.options).some(o=>o.value===String(i))){
          range.value=String(i);api.status('Group '+(1+Math.abs(doc.index-i))+' adjacent layers with Group.');return;
        }
        mark=null;apply({index:i});
      };
      
      if(l.asset){
        const thumb=document.createElement('canvas');thumb.width=76;thumb.height=58;
        const im=surface(l.asset),k=Math.min(76/im.width,58/im.height),w=im.width*k,h=im.height*k;
        if(!l.asset.blank)thumb.getContext('2d').drawImage(im,(76-w)/2,(58-h)/2,w,h);select.append(thumb);
      }else{
        const ic=document.createElement('i');ic.innerHTML=icon('adjust');select.append(ic);
      }
      const label=document.createElement('span'),percent=document.createElement('small');
      label.textContent=l.label;percent.textContent=l.opacity+'%';
      select.append(label,percent);row.append(toggle);
      if(l.asset?.strokes?.length){
        const open=document.createElement('button'),expanded=i===doc.index&&mark!==null;
        open.className='jp-unfold';open.innerHTML=icon(expanded?'down':'right');
        open.title=(expanded?'Close':'Inspect')+' '+l.asset.strokes.length+' strokes on '+l.label;
        open.setAttribute('aria-label',open.title);open.setAttribute('aria-expanded',String(expanded));
        open.onclick=()=>{doc={...doc,index:i};inspect(expanded?null:l.asset.strokes.length-1)};
        row.append(open);
      }
      row.append(select);
      row.ondragstart=e=>{reordering=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','Photo layer')};
      row.ondragend=()=>{reordering=-1;clearTargets()};
      row.ondragover=e=>{
        if(reordering<0||reordering===i)return;
        e.preventDefault();clearTargets();row.classList.add('jp-target');row.classList.toggle('jp-up',i>reordering);
      };
      row.ondrop=e=>{
        if(reordering<0)return;
        e.preventDefault();e.stopPropagation();reorder(reordering,i);reordering=-1;clearTargets();
      };
      frag.append(row);
    }
    rows.replaceChildren(frag);
  }
  function clearTargets(){for(const row of all('.jp-target'))row.classList.remove('jp-target','jp-up')}
  function showActive(){
    const row=rows.querySelector('[data-selected]')||rows.querySelector('[data-current]'),r=row?.getBoundingClientRect(),p=rows.getBoundingClientRect();
    if(r)rows.scrollTop+=Math.min(0,r.top-p.top)+Math.max(0,r.bottom-p.bottom);
  }
  function sync(){
    const [w,h]=dim(),l=active();
    btn('undo').disabled=!undo.length||!!crop;btn('redo').disabled=!redo.length||!!crop;
    btn('compare').setAttribute('aria-pressed',String(before));
    for(const k of ['turn','flip','compare','crop','pan','move','exportTab','zoom'])btn(k).disabled=!!crop;
    btn('move').setAttribute('aria-pressed',String(!pan&&!crop));
    btn('pan').setAttribute('aria-pressed',String(pan));
    frame.classList.toggle('jp-movable',!pan&&!crop&&!before&&!!l.asset&&shown(l));
    frame.classList.toggle('jp-panning',pan&&!crop);
    frame.classList.toggle('jp-dragging',!!drag&&!crop);
    q('.jp-cropping').hidden=box.hidden=!crop;
    q('.jp-adjust').hidden=!!crop;
    for(const i of all('[data-k]')){
      const v=l[i.dataset.k];i.value=v;i.previousElementSibling.textContent=display(i.dataset.k,v);
    }
    for(const i of all('[data-pos]')){
      const k=i.dataset.pos;[i.min,i.max]=axes()[k];i.value=l[k];i.step='any';
    }
    frame.style.overflow=crop?'hidden':'visible';
    q('.jp-caption').textContent=doc.name+'   /   '+w+' × '+h+' px   /   '+(before?'Original':l.label);
    q('.jp-label').textContent=l.label+(shown(l)?'':' · hidden');
    q('.jp-geom').hidden=!l.asset;q('.jp-effect').hidden=!!l.asset;
    blend.disabled=!l.asset;blend.value=l.blend;filter.value=l.filter;rename.value=l.label;
    q('[data-k=strength]').disabled=l.filter==='none';
    btn('up').disabled=doc.index===doc.layers.length-1;btn('down').disabled=doc.index===0;
    btn('delete').disabled=l.asset===doc.base&&doc.layers.filter(o=>o.asset===doc.base).length===1;
    btn('delete').title=btn('delete').disabled?'Original retained for Before. Hide it instead.':'Delete layer';
    for(const id of ['duplicate','adjust','layer'])btn(id).disabled=doc.layers.length>=maxLayers;
    brushState();syncFolders();syncMark();layerList();
    if(w!==previousWidth){size.value=w;previousWidth=w}updateSize();draw();
  }
  function display(k,v){return ['opacity','strength'].includes(k)?v+'%':(v>0?'+':'')+v}
  function remember(prev){
    undo.push(prev);
    if(undo.length>70)undo.shift();
    // Never let discarded large sources accumulate across arbitrary add/delete cycles.
    const seen=new Set();let px=0,encoded=0;
    for(let i=undo.length-1;i>=0;i--){
      for(const {asset} of undo[i].layers)if(asset&&!asset.strokes&&!asset.blank&&!seen.has(asset)){
        seen.add(asset);px+=asset.image.width*asset.image.height;encoded+=asset.original?.length||0;
      }
      if(px>48000000||encoded>84000000){undo.splice(0,i+1);break}
    }
    redo=[];
  }
  function commit(next,prev=doc){
    checkStack(next.layers);
    if(next.index!==doc.index||next.layers.length!==doc.layers.length)mark=null;
    if(pen)stopInk();releasePaint(prev,next);remember(prev);doc=next;before=false;drag=last=crop=null;sync();showActive();
  }
  function withLayer(prev,patch,i=prev.index){
    const layers=prev.layers.slice(),l=layers[i];layers[i]={...l,...patch};
    return {...prev,layers,index:i};
  }
  function apply(patch){
    if(dead)throw Error('Photo editor no longer active.');
    const {index=doc.index,...args}=patch||{};
    if(!isObject(patch)||!Number.isInteger(index)||!within(index,0,doc.layers.length-1))throw Error('Invalid photo layer index.');
    const layer={},global={};
    for(const [k,v] of Object.entries(args)){
      if(['crop','turn','flip'].includes(k))global[k]=v;
      else if([...toneKeys,'opacity','blend','visible','angle','scale','x','y','strength','filter'].includes(k))layer[k]=v;
      else throw Error('Unknown photo adjustment.');
    }
    if(index!==doc.index)mark=null;
    if(!Object.keys(args).length){doc={...doc,index};before=false;sync();showActive();return}
    const l=doc.layers[index];
    const next=withLayer(doc,checkLayer({...l,...layer},l.asset,W(),H()),index);
    next.s=validate({...doc.s,...global},W(),H());
    if('crop' in global||'turn' in global)resetView();
    commit(next);
  }
  function insert(l){
    commit(addLayer(doc,l));
  }
  function reorder(i,j){
    if(i===j||j<0||j>=doc.layers.length)return;
    mark=null;commit(moveLayer(doc,i,j));
  }
  btn('up').onclick=()=>reorder(doc.index,doc.index+1);
  btn('down').onclick=()=>reorder(doc.index,doc.index-1);
  btn('duplicate').onclick=()=>insert({...active(),label:active().label.slice(0,235)+' copy'});
  btn('delete').onclick=()=>{
    if(btn('delete').disabled)return;
    const layers=doc.layers.slice();layers.splice(doc.index,1);
    commit({...doc,layers,index:Math.min(doc.index,layers.length-1)});
  };
  btn('adjust').onclick=()=>{insert(instance(null,'Adjustment '+(doc.layers.filter(l=>!l.asset).length+1)));showTab(1)};
  rename.onchange=()=>{const label=rename.value.trim().slice(0,240);if(label&&label!==active().label)commit(withLayer(doc,{label}));else rename.value=active().label};
  blend.onchange=()=>apply({blend:blend.value});
  filter.onchange=()=>apply({filter:filter.value});
  for(const i of all('[data-pos]'))i.onchange=()=>{
    const k=i.dataset.pos;if(i.value===''){i.value=active()[k];return}
    apply({[k]:clamp(+i.value,...axes()[k])});
  };
  btn('center').onclick=()=>apply({x:0,y:0,scale:100,angle:0});
  for(const i of all('[data-k]')){
    const k=i.dataset.k;
    i.oninput=()=>{
      if(!last)last=doc;
      doc=withLayer(doc,{[k]:+i.value});before=false;
      btn('compare').setAttribute('aria-pressed','false');
      i.previousElementSibling.textContent=display(k,+i.value);
      if(k==='opacity'){const pct=q('.jp-row[data-selected] small');if(pct)pct.textContent=i.value+'%'}
      draw();
    };
    i.onchange=()=>{if(last)remember(last);last=null;sync()};
    i.ondblclick=()=>apply({[k]:['opacity','strength'].includes(k)?100:0});
  }
  function history(from,to){
    if(!from.length||crop)return;
    if(pen)stopInk();releasePaint(doc,from.at(-1));to.push(doc);doc=from.pop();previousWidth=0;before=false;drag=last=null;sync();showActive();
  }
  btn('undo').onclick=()=>history(undo,redo);btn('redo').onclick=()=>history(redo,undo);
  btn('compare').onclick=()=>{before=!before;sync()};
  btn('reset').onclick=()=>apply({...neutral(),filter:'none',strength:100});
  btn('turn').onclick=()=>apply({turn:(doc.s.turn+1)%4});
  btn('flip').onclick=()=>apply({flip:!doc.s.flip,turn:(4-doc.s.turn)%4});
  btn('move').onclick=()=>{pan=before=false;if(page===3)showTab(0);sync();view.focus({preventScroll:true})};
  btn('pan').onclick=()=>{pan=!pan;sync()};
  function zoomBy(factor){
    zoom=clamp(zoom*factor,1,8);
    if(zoom<1.001)resetView();else if(page!==3&&!touchMode())pan=true;
    sync();
  }
  btn('zoomIn').onclick=()=>zoomBy(Math.SQRT2);
  btn('zoomOut').onclick=()=>zoomBy(1/Math.SQRT2);
  btn('zoom').onclick=()=>{resetView();sync()};
  function displacement(dx,dy){
    // Undo document rotation and flip before nudging the selected layer.
    const t=doc.s.turn;
    return [[dx,dy,-dx,-dy][t]*(doc.s.flip?-1:1),[dy,-dx,-dy,dx][t]];
  }
  function shift(prev,dx,dy){
    const [a,b]=displacement(dx,dy),l=prev.layers[prev.index];
    return withLayer(prev,{x:clamp(Math.round(l.x+a),-2*W(),2*W()),y:clamp(Math.round(l.y+b),-2*H(),2*H())});
  }
  canvas.onpointerdown=e=>{
    if(brushOn()){startInk(e);return}
    if(mark!==null&&!pan&&!before&&e.button===0){
      e.preventDefault();
      if(touchMode()){
        if(!e.isPrimary||pickDrag)return;
        canvas.setPointerCapture(e.pointerId);
        pickDrag={id:e.pointerId,x:e.clientX,y:e.clientY,panX,panY,moved:false};
      }else pickMark(e);
      return;
    }
    if(e.button!==0||crop||drag||(!pan&&(!shown(active())||!active().asset||before)))return;
    view.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    const r=canvas.getBoundingClientRect(),[w,h]=dim();
    drag={id:e.pointerId,prev:doc,x:e.clientX,y:e.clientY,kx:w/r.width,ky:h/r.height,panX,panY,pan};
    frame.classList.add('jp-dragging');
  };
  canvas.onpointermove=e=>{
    if(brushOn()){
      hoverInk(e);
      if(pen?.id===e.pointerId){
        const events=e.getCoalescedEvents?.();
        for(const sample of events?.length?events:[e])paintPoint(sample);
      }
      return;
    }
    if(pickDrag?.id===e.pointerId){
      const dx=e.clientX-pickDrag.x,dy=e.clientY-pickDrag.y;
      if(Math.hypot(dx,dy)>7)pickDrag.moved=true;
      if(pickDrag.moved&&zoom>1){panX=pickDrag.panX+dx;panY=pickDrag.panY+dy;position()}
      return;
    }
    if(!drag||drag.id!==e.pointerId||crop)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(drag.pan){panX=drag.panX+x;panY=drag.panY+y;position();return}
    doc=shift(drag.prev,x*drag.kx,y*drag.ky);
    for(const k of ['x','y'])q('[data-pos='+k+']').value=active()[k];
    draw();
  };
  function endDrag(e){
    if(pen){stopInk(e);return}
    if(pickDrag?.id===e.pointerId){
      const d=pickDrag;pickDrag=null;
      if(e.type==='pointerup'&&touchMode()&&!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<=7)pickMark(e);
      if(e.type==='pointercancel'){panX=d.panX;panY=d.panY;position()}
      return;
    }
    if(!drag||drag.id!==e.pointerId||crop)return;
    const d=drag;drag=null;
    if(e.type==='pointercancel'){doc=d.prev;panX=d.panX;panY=d.panY}
    else if(d.prev!==doc&&!d.pan)remember(d.prev);
    sync();
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=endDrag;
  function keys(e){
    if(e.isComposing||e.ctrlKey&&e.altKey||e.target.closest?.('dialog[open]')||document.querySelector('dialog[open]'))return;
    if(dead||root.hidden||root.inert||root.closest('[inert]')||e.defaultPrevented||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(pen){if(e.key==='Escape')stopInk();return}
    if(crop&&e.key==='Escape'){btn('cancel').click();return}
    if(crop||drag)return;
    if(mark!==null&&e.key==='Escape'){e.preventDefault();inspect(null);return}
    const cmd=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
    if(cmd&&(key==='z'||key==='y')){e.preventDefault();btn(key==='y'||e.shiftKey?'redo':'undo').click();return}
    if(cmd||e.altKey)return;
    if(key==='b'||key==='e'){
      e.preventDefault();btn('brush').click();
      if((key==='e')!==(preset.value==='erase'))btn('eraser').click();return;
    }
    if(brushOn()&&(key==='['||key===']')){
      e.preventDefault();slider('size').value=Math.round(clamp(value('size')*(key==='['?.8:1.25)+(key==='['?-1:1),1,512));showTip();return;
    }
    if(!root.contains(e.target))return;
    if(key==='delete'&&page===0){e.preventDefault();if(mark!==null)editMark('delete');else btn('delete').click();return}
    const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(dir&&active().asset&&shown(active())&&!before&&e.target===view){
      e.preventDefault();const k=e.shiftKey?10:1;commit(shift(doc,dir[0]*k,dir[1]*k));
    }
  }
  document.addEventListener('keydown',keys);
  function showBox(){
    if(!crop)return;
    const [x,y,w,h]=crop,W=doc.base.image.width,H=doc.base.image.height;
    Object.assign(box.style,{left:100*x/W+'%',top:100*y/H+'%',width:100*w/W+'%',height:100*h/H+'%'});
    all('[data-c]').forEach((el,i)=>{
      el.value=crop[i];el.min=+(i>=2);el.max=[W-w,H-h,W-x,H-y][i];
    });
  }
  for(const el of all('[data-c]'))el.onchange=()=>{
    crop[+el.dataset.c]=clamp(Math.round(+el.value),+el.min,+el.max);showBox();
  };
  btn('crop').onclick=()=>{before=false;resetView();crop=doc.s.crop.slice();aside.scrollTop=0;sync();showBox()};
  btn('cancel').onclick=()=>{crop=drag=null;sync()};
  btn('full').onclick=()=>{crop=initial(W(),H()).crop;showBox()};
  btn('commit').onclick=()=>apply({crop});
  box.onpointerdown=e=>{
    if(!crop||drag)return;
    box.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,resize:e.target!==box,start:crop.slice()};
  };
  box.onpointermove=e=>{
    if(!crop||!drag||e.pointerId!==drag.id)return;
    const [x,y,w,h]=drag.start,W=doc.base.image.width,H=doc.base.image.height;
    const rect=frame.getBoundingClientRect();
    const dx=Math.round((e.clientX-drag.x)*W/rect.width),dy=Math.round((e.clientY-drag.y)*H/rect.height);
    crop=drag.resize?[x,y,clamp(w+dx,1,W-x),clamp(h+dy,1,H-y)]:[clamp(x+dx,0,W-w),clamp(y+dy,0,H-h),w,h];
    showBox();
  };
  box.onlostpointercapture=()=>{drag=null};

  fmt.onchange=()=>{
    q('.jp-quality').hidden=fmt.value==='PNG';
    q('.jp-matte').hidden=fmt.value!=='JPEG';
    btn('export').textContent='Export '+fmt.value;
  };
  quality.oninput=()=>{quality.previousElementSibling.textContent=quality.value+'%'};
  btn('export').onclick=async e=>{
    const button=e.currentTarget;
    button.disabled=true;
    const ext=fmt.value.toLowerCase(),mime='image/'+ext,base=doc.name.replace(/\.[^.]+$/,'').replace(/[^\w -]/g,'_').slice(0,80);
    const out=document.createElement('canvas');
    try{
      size.onchange();
      const [w,h]=dim();
      composite(doc,out,+size.value,Math.max(1,Math.round(+size.value*h/w)),false,ext==='jpeg');
      const blob=await new Promise(res=>out.toBlob(res,mime,+quality.value/100));
      if(dead)return;
      if(!blob||blob.type!==mime)throw Error('Could not encode this format. Try PNG or reduce width.');
      await api.download(blob,(base||'photo')+'-edit.'+(ext==='jpeg'?'jpg':ext));
      api.status('Exported '+out.width+' × '+out.height+' '+ext.toUpperCase());
    }catch(error){api.status(error.message)}
    finally{button.disabled=false;out.width=out.height=0}
  };

  function install(next){
    mark=null;if(pen)stopInk();releasePaint(doc,next);previousWidth=0;doc=next;before=false;drag=last=crop=null;undo=[];redo=[];resetView();showTab(0);sync();showActive();
  }
  async function importFiles(files){
    if(files.length!==1)throw Error('Open a single photo. Use + Image for additional layers.');
    const ticket=++serial,file=files[0],original=await read(file),image=await decode(original);
    if(ticket!==serial||dead)return;
    install(fresh({image,original},file.name.slice(0,240)));
    api.status('Photo opened. Animated formats use a still frame.');
  }
  btn('pick').onclick=()=>pick.click();
  pick.onchange=async()=>{
    try{if(pick.files.length)await importFiles(pick.files)}catch(e){api.status(e.message)}
    finally{pick.value=''}
  };
  btn('layer').onclick=()=>add.click();
  add.onchange=async()=>{
    const file=add.files[0];if(!file)return;
    const ticket=++serial;
    try{
      const original=await read(file),image=await decode(original);
      if(dead||ticket!==serial)return;
      insert(instance({image,original},file.name.trim().slice(0,240)||'Image'));
      showTab(0);showActive();api.status('Image added. Drag it on the canvas or adjust its size.');
    }catch(e){api.status(e.message)}finally{add.value=''}
  };
  showTab(0);sync();
  return {
    importFiles,apply,paint,newCanvas,shortcutsReady(){return !pen&&!drag&&!crop&&!dead},suspend(){if(pen)stopInk()},
    async save(){return serialize(doc)},
    async load(data){
      const ticket=++serial;
      const next=await deserialize(data,()=>!dead&&ticket===serial);
      if(next&&!dead&&ticket===serial)install(next);
    },
    destroy(){dead=true;cancelAnimationFrame(brushRaf);cancelAnimationFrame(swatchRaf);releasePaint(doc);pen=null;serial++;observer.disconnect();phone.removeEventListener('change',phoneChange);cancelAnimationFrame(raf);document.removeEventListener('keydown',keys);root.replaceChildren();doc=last=drag=null;undo=[];redo=[]}
  };
}
export const photo={id:'photo',label:'Photo',formats:'Open one photo · + Image adds a layer · PNG, JPEG, WebP, AVIF, BMP, GIF still, HEIC/HEIF where supported',mount};
