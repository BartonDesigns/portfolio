// SPDX-License-Identifier: MIT
import {linePanel,lineStyles,bindFeel,shapeLine} from './line.js?v=studio-fluid-1';
import {defaultRamp,validateRamp,canvasRamp} from './ramps.js?v=studio-fonts-1';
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
  round:['Soft round',64,40,0],
  charcoal:['Kiln charcoal',84,82,82], bristle:['Boar bristle',128,93,84],
  moss:['Crypt moss',188,82,94], ember:['Ember dust',174,100,96],
  mist:['Ash wash',260,36,42], ink:['Iron ink',24,100,12], erase:['Eraser',100,100,0]
};
const brushModes=['normal','multiply','screen','overlay','darken','lighten','soft-light','color-dodge','color-burn','difference'];
const newBrush=s=>s.roughness!==undefined||s.preset==='round'||s.opacity!==undefined||s.mix!==undefined||s.mode!==undefined||s.alphaLock!==undefined;
const dabSpacing=diameter=>Math.max(.5,diameter*.15);
const paintLimit={points:240000,strokes:4096,work:360000000};
const paintError=()=>{throw Error('Brush limit reached. Use a shorter stroke, smaller tip or a fresh document.')};
const only=(v,keys)=>isObject(v)&&Object.keys(v).every(k=>keys.includes(k));
function strokeSpec(o,W,H,budget){
  if(!only(o,['points','preset','color','size','flow','grain','seed','sizePressure','flowPressure','hardness','opacity','mode','mix','alphaLock','roughness'])||typeof o.preset!=='string'||!Object.hasOwn(tips,o.preset)||
    !Array.isArray(o.points)||!o.points.length||o.points.length>8192)throw Error('Invalid paint stroke.');
  const {preset,color='#382a22',size=tips[preset][1],flow=tips[preset][2],grain=tips[preset][3],seed=1,sizePressure=96,flowPressure=100,hardness}=o;
  if(typeof color!=='string'||!/^#[a-f0-9]{6}$/i.test(color)||!within(size,1,512)||!within(flow,1,100)||
    !within(sizePressure,0,100)||(hardness!==undefined&&!within(hardness,0,100))||!within(flowPressure,0,100)||!within(grain,0,100)||!Number.isInteger(seed)||!within(seed,1,2147483647))throw Error('Invalid brush settings.');
  const modern=newBrush(o),{opacity=100,mode='normal',mix=0,alphaLock=false}=o;
  if(o.roughness!==undefined&&!within(o.roughness,0,100))throw Error('Invalid brush roughness.');
  if(!within(opacity,0,100)||!within(mix,0,100)||!brushModes.includes(mode)||typeof alphaLock!=='boolean')throw Error('Invalid brush blending settings.');
  budget.points+=o.points.length;budget.strokes++;
  if(budget.points>paintLimit.points||budget.strokes>paintLimit.strokes)paintError();
  const points=[];
  for(const p of o.points){
    if(!Array.isArray(p)||![2,3].includes(p.length)||!within(p[0],0,W)||!within(p[1],0,H)||
      p.length===3&&!within(p[2],0,1))throw Error('Invalid paint coordinates or pressure.');
    const [x,y,f=1]=p,a=points.at(-1);
    const d=a?Math.hypot(x-a[0],y-a[1]):0;
    // Older ribbons keep their original budget. New brushes spend work on
    // fixed-distance dabs. Include a full dab per interval for pressure jumps.
    if(modern)budget.work+=(1+d/dabSpacing(size))*(size+3)**2;
    else budget.work+=Math.max(1,Math.ceil(d/Math.max(16,size)))*(Math.min(d,Math.max(16,size))+(size+2))**2;
    if(budget.work>paintLimit.work)paintError();
    points.push([x,y,f]);
  }
  return {preset,color,size,flow,grain,seed,sizePressure,flowPressure,...(hardness===undefined?{}:{hardness}),
    ...(modern?{opacity,mode,mix,alphaLock}:{}),...(o.roughness===undefined?{}:{roughness:o.roughness}),points};
}
const emptyBudget=()=>({points:0,strokes:0,work:0});
function paintSource(raw,W,H,prev){
  if(!Array.isArray(raw)||raw.length>paintLimit.strokes)paintError();
  const budget=prev?{...prev.budget}:emptyBudget(),strokes=prev?prev.strokes.slice():[];
  for(const s of raw)strokes.push(strokeSpec(s,W,H,budget));
  return {image:{width:W,height:H},strokes,budget,...(prev?.underpaint?{underpaint:prev.underpaint}:{})};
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
// Stationary paper grain is shared by both renderers.
function tooth(x,y,preset,amount,seed){
  const fine=hash2(x,y,seed),mid=field(x*.29,y*.29,seed^91),coarse=field(x*.056,y*.056,seed^137);
  let grain;
  if(preset==='moss')grain=clamp((coarse*.48+mid*.32+fine*.2-.39)*6);
  else if(preset==='ember')grain=clamp((mid*.5+fine*.31+coarse*.19-.728)*20)*(.4+.6*fine);
  else if(preset==='charcoal')grain=clamp((fine*.53+mid*.29+coarse*.18-.27)*2);
  else grain=.23+.48*fine+.19*mid+.1*coarse;
  return 1-amount*(1-grain);
}
// ctx only needs getImageData / putImageData. The same renderer can be tested
// headlessly. The mask is in global pixels, so adjacent tiles have no seams.
function rasterRibbon(ctx,W,H,s){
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
      if(amount)a*=tooth(x,y,preset,amount,seed);
      a*=flow;
      if(preset==='erase'){d[j+3]*=1-a;continue}
      const old=d[j+3]/255*(1-a),out=a+old;
      if(out===0)continue;
      d[j]=(red*a+d[j]*old)/out;d[j+1]=(green*a+d[j+1]*old)/out;d[j+2]=(blue*a+d[j+2]*old)/out;d[j+3]=255*out;
    }
    ctx.putImageData(image,x0,y0);
  }
}

// Blend unassociated sRGB channel values using the same separable modes as
// compositing a layer. Source-over and alpha lock are handled separately.
function brushChannel(b,s,mode){
  switch(mode){
    case 'multiply':return b*s/255;
    case 'screen':return b+s-b*s/255;
    case 'overlay':return b<127.5?2*b*s/255:255-2*(255-b)*(255-s)/255;
    case 'darken':return Math.min(b,s);
    case 'lighten':return Math.max(b,s);
    case 'difference':return Math.abs(b-s);
    case 'color-dodge':return b===0?0:s===255?255:Math.min(255,b*255/(255-s));
    case 'color-burn':return b===255?255:s===0?0:Math.max(0,255-(255-b)*255/s);
    case 'soft-light':{
      const x=b/255,y=s/255;
      if(y<=.5)return b-(1-2*y)*b*(1-x);
      const D=x<=.25?((16*x-12)*x+4)*x:Math.sqrt(x);
      return b+(2*y-1)*(D*255-b);
    }
    default:return s;
  }
}

// A pigment reservoir follows the brush along its path. Sample untouched paint
// near the tip. Alpha weighting prevents transparent pixels from leaking black
// into the mixture, and the pigment travels across gaps in the painted area.
function wetTip(ctx,W,H,paint,amount){
  const load=paint.slice(),color=paint.slice();
  let patch,left,top,w,h,loaded=false;
  return (x,y,r)=>{
    const cx=Math.min(W-1,Math.floor(x)),cy=Math.min(H-1,Math.floor(y));
    const stride=Math.min(12,Math.floor(r*.4));
    if(!patch||Math.max(0,cx-stride)<left||Math.min(W-1,cx+stride)>=left+w||
      Math.max(0,cy-stride)<top||Math.min(H-1,cy+stride)>=top+h){
      left=Math.max(0,cx-32);top=Math.max(0,cy-32);
      w=Math.min(W-left,64);h=Math.min(H-top,64);
      patch=ctx.getImageData(left,top,w,h).data;
    }
    let weight=0,red=0,green=0,blue=0;
    for(let v=-stride;v<=stride;v+=stride||1)for(let u=-stride;u<=stride;u+=stride||1){
      const px=cx+u,py=cy+v;
      if(px<0||px>=W||py<0||py>=H)continue;
      const i=((py-top)*w+px-left)*4,k=patch[i+3]*(v?1:2)*(u?1:2);
      red+=k*patch[i];green+=k*patch[i+1];blue+=k*patch[i+2];weight+=k;
    }
    if(weight){
      const fraction=Math.min(1,weight/(255*(stride?16:4)));
      const pickup=(loaded ? .24 : 1)*fraction;
      load[0]+=(red/weight-load[0])*pickup;
      load[1]+=(green/weight-load[1])*pickup;
      load[2]+=(blue/weight-load[2])*pickup;
      loaded=true;
      for(let c=0;c<3;c++)color[c]=paint[c]+(load[c]-paint[c])*amount;
    }
    return color;
  };
}

// Integrate along arc length, carrying the remainder through pointer events.
// Stationary samples cost no pigment. A return pass builds up to opacity.
function walkBrush(s,stamp){
  const path=s.points;
  let [x,y,p=1]=path[0],offset=0,spacing=0,tx=1,ty=0;
  for(let i=1;i<path.length;i++){
    const [u,v,q=1]=path[i],dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
    if(len>0){
      tx=dx/len;ty=dy/len;
      while(offset<=len+1e-8){
        const t=Math.min(1,offset/len),pressure=p+(q-p)*t,r=widthAt(s,pressure);
        stamp(x+dx*t,y+dy*t,r,pressure,tx,ty,1);
        spacing=dabSpacing(r*2);offset+=spacing;
      }
      offset-=len;
    }
    x=u;y=v;p=q;
  }
  if(!spacing)stamp(x,y,widthAt(s,p),p,1,0,1);
  else if(offset<spacing-1e-8){
    stamp(x,y,widthAt(s,p),p,tx,ty,1-offset/spacing);
  }
}

// Legacy paint-v1 records without paint-deposition fields must continue to
// rasterize byte for byte. In particular, their saved flow meant an alpha cap.
function rasterStroke(ctx,W,H,s,patch=null){
  if(!newBrush(s))return rasterRibbon(ctx,W,H,s);
  const {preset,seed,mode='normal',opacity=100,alphaLock=false}=s;
  const erase=preset==='erase';
  if(!opacity||erase&&alphaLock)return;
  const rgb=parseInt(s.color.slice(1),16),paint=[rgb>>>16,rgb>>8&255,rgb&255];
  const pickup=!erase&&s.mix?wetTip(patch?.src??ctx,W,H,paint,s.mix/100):null;
  const grain=s.grain/100,flow=s.flow/100,cap=opacity/100;
  const rough=(s.roughness??0)/100;
  const bounds=patch??{x0:0,y0:0,x1:W,y1:H};
  const hardness=s.hardness??(preset==='round'||preset==='mist'?0:preset==='bristle'?83:preset==='ink'||erase?100:54);
  const bristle=grain&&preset==='bristle',hairSize=Math.max(1,s.size/78);
  // Fixed-point coverage keeps even very low flow responsive on repeated passes.
  // Allocate tint only when the paint actually changes over the gesture.
  const tiles=new Map(),T=64;
  function stamp(cx,cy,r,pressure,tx,ty,fraction){
    const dose=densityAt(s,pressure)*flow*fraction;
    if(!dose)return;
    const color=pickup?pickup(cx,cy,r):paint;
    const x0=Math.max(bounds.x0,Math.floor(cx-r-.5)),x1=Math.min(bounds.x1,Math.ceil(cx+r+.5));
    const y0=Math.max(bounds.y0,Math.floor(cy-r-.5)),y1=Math.min(bounds.y1,Math.ceil(cy+r+.5));
    if(x0>=x1||y0>=y1)return;
    const soft=clamp(2*r*(1-hardness/100)-1),r2=(r+.5)**2;
    for(let top=Math.floor(y0/T)*T;top<y1;top+=T)for(let left=Math.floor(x0/T)*T;left<x1;left+=T){
      const key=top*W+left;
      let tile=tiles.get(key);
      if(!tile){
        tile={left,top,x0:x1,y0:y1,x1:0,y1:0,alpha:new Uint16Array(T*T),tint:pickup?new Uint8ClampedArray(3*T*T):null};
        tiles.set(key,tile);
      }
      const u0=Math.max(x0,left),v0=Math.max(y0,top),u1=Math.min(x1,left+T),v1=Math.min(y1,top+T);
      tile.x0=Math.min(tile.x0,u0);tile.y0=Math.min(tile.y0,v0);
      tile.x1=Math.max(tile.x1,u1);tile.y1=Math.max(tile.y1,v1);
      const {alpha,tint}=tile;
      for(let y=v0;y<v1;y++){
        const dy=y+.5-cy,dy2=dy*dy;
        let j=(y-top)*T+(u0-left);
        for(let x=u0;x<u1;x++,j++){
          const dx=x+.5-cx,d2=dx*dx+dy2;
          if(d2>=r2||!tint&&alpha[j]===65535)continue;
          const d=Math.sqrt(d2);
          // The antialias footprint stays at least a pixel for a tiny tip.
          let a=dose*((1-soft)*clamp(r+.5-d)+(soft?soft*brushEdge(d/r,hardness):0));
          if(!a)continue;
          if(bristle){
            const v=(tx*dy-ty*dx)/hairSize;
            const hairs=.68*hash2(Math.floor(v),0,seed)+.32*hash2(Math.floor(v*3),1,seed);
            a*=1-grain*clamp((.78-hairs)*2.5);
          }
          const sum=65535*a+alpha[j]*(1-a);
          if(tint&&sum>0){
            const f=65535*a/sum;
            for(let c=0;c<3;c++)tint[j*3+c]+=(color[c]-tint[j*3+c])*f;
          }
          alpha[j]=Math.round(sum);
        }
      }
    }
  }
  walkBrush(s,stamp);
  for(const {left,top,x0,y0,x1,y1,alpha,tint} of tiles.values()){
    const image=ctx.getImageData(x0,y0,x1-x0,y1-y0),d=image.data;
    let i=0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++,i+=4){
      const j=(y-top)*T+x-left;
      if(!alpha[j]||alphaLock&&!d[i+3])continue;
      let coverage=alpha[j]/65535;
      if(rough){
        // Break up the outer edge while keeping the paint at the core
        // continuous. Evaluate only once per covered pixel, in paper space.
        const texture=.68*field(x*.29,y*.29,seed^441)+.32*hash2(x,y,seed^353);
        coverage*=1-rough*clamp((texture-.34)*2.35)*(.21+.79*(1-coverage));
      }
      const a=coverage*cap*(grain?tooth(x,y,preset,grain,seed):1);
      if(erase){
        d[i+3]*=1-a;
        if(!d[i+3])d[i]=d[i+1]=d[i+2]=0;
        continue;
      }
      // Alpha lock interpolates paint within existing coverage only. Without
      // it, blend where paint overlaps and use straight pigment on bare paper.
      const base=alphaLock?1:d[i+3]/255,out=a+base*(1-a);
      if(!out)continue;
      for(let c=0;c<3;c++){
        const source=tint?tint[j*3+c]:paint[c],dest=d[i+c];
        const blended=mode==='normal'?source:source+base*(brushChannel(dest,source,mode)-source);
        d[i+c]=dest+(blended-dest)*a/out;
      }
      if(!alphaLock)d[i+3]=out*255;
    }
    ctx.putImageData(image,x0,y0);
  }
}
// Immutable stroke lists in history; only the visible document keeps bitmaps.
const surfaces=new WeakMap();
function surface(asset){
  if(!asset.strokes)return asset.image;
  if(asset.underpaint&&!asset.strokes.length)return asset.underpaint.image;
  let c=surfaces.get(asset);
  if(!c){
    c=document.createElement('canvas');c.width=asset.image.width;c.height=asset.image.height;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Canvas unavailable. Try a smaller image.');
    if(asset.underpaint)ctx.drawImage(asset.underpaint.image,0,0);
    const hidden=new Set(asset.hidden);
    asset.strokes.forEach((s,i)=>{if(!hidden.has(i))rasterStroke(ctx,c.width,c.height,s)});
    surfaces.set(asset,c);
  }
  return c;
}
function releasePaint(prev,next){
  releaseMasks(prev,next);
  if(!prev)return;
  const keep=new Set(next?.layers.map(l=>l.asset));
  for(const {asset} of prev.layers)if(asset?.strokes&&!keep.has(asset)){
    const c=surfaces.get(asset);if(c)c.width=c.height=0;
    surfaces.delete(asset);
  }
}
function previewPatch(ctx,dry,W,H,s,prev){
  const points=s.points;
  let x0=0,y0=0,x1=W,y1=H;
  if(prev){
    let i=0;
    while(i<Math.min(points.length,prev.length)&&points[i].every((v,j)=>v===prev[i][j]))i++;
    if(i===points.length&&i===prev.length)return;
    x0=W;y0=H;x1=y1=0;
    const pad=s.size*.5+2;
    for(const arr of [prev,points])for(let k=Math.max(0,i-1);k<arr.length;k++){
      const [x,y]=arr[k];
      x0=Math.min(x0,x-pad);y0=Math.min(y0,y-pad);x1=Math.max(x1,x+pad);y1=Math.max(y1,y+pad);
    }
    x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));
    x1=Math.min(W,Math.ceil(x1));y1=Math.min(H,Math.ceil(y1));
  }
  ctx.clearRect(x0,y0,x1-x0,y1-y0);
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(dry,x0,y0,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);ctx.restore();
  rasterStroke(ctx,W,H,s,{x0,y0,x1,y1,src:dry.getContext('2d',{willReadFrequently:true})});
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
// Native group numbers identify adjacent members and can be reused. Board
// references instead follow individual layers and folders across revisions.
function photoBoardId(){
  return 'p-'+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(36)).join('-');
}
function identifyPhoto(doc){
  const folders=new Map();
  const layers=doc.layers.map(layer=>{
    const group=layer.group;
    if(layer.boardId&&(!group||group.boardId))return layer;
    const next={...layer,boardId:layer.boardId??photoBoardId()};
    if(group&&!group.boardId){
      if(!folders.has(group.id))folders.set(group.id,photoBoardId());
      next.group={...group,boardId:folders.get(group.id)};
    }
    return next;
  });
  return {...doc,layers};
}
function groupRange(layers,index){
  const id=layers[index].group?.id;
  let lo=index,hi=index;
  if(id){
    while(lo>0&&layers[lo-1].group?.id===id)lo--;
    while(hi+1<layers.length&&layers[hi+1].group?.id===id)hi++;
  }
  return [lo,hi];
}
function photoBoardSource(doc,id){
  const {layers}=doc;
  const index=typeof id==='string'?layers.findIndex(l=>l.boardId===id||l.group?.boardId===id):-1;
  if(index<0)throw Error('This Photo layer or group no longer exists.');
  const group=layers[index].group?.boardId===id;
  const [lo,hi]=group?groupRange(layers,index):[index,index];
  return {lo,hi,group};
}
function photoBoardLayers(doc,id){
  const {lo,hi,group}=photoBoardSource(doc,id),{layers}=doc;
  // Show a hidden source without changing visibility on the actual canvas.
  // Keep intentionally hidden siblings out of a visible folder's composite.
  const members=layers.slice(lo,hi+1);
  const reveal=!group||!members.some(l=>l.visible);
  const preview=l=>({...l,visible:true,...(l.group?{group:{...l.group,visible:true}}:{})});
  const result=members.map(l=>reveal||l.visible?preview(l):l);
  if(!group&&layers[lo].clip){
    // A clipped layer's appearance depends on its base's coverage.
    let base=lo;
    while(base>0&&layers[base].clip)base--;
    result.unshift(preview(layers[base]));
  }else if(result.some(l=>l.visible&&!l.asset)&&!result.some(l=>l.visible&&l.asset&&!l.asset.blank)){
    // A standalone adjustment has no pixels. Render it over its backdrop.
    result.unshift(...layers.slice(0,lo));
  }
  return result;
}
function validateGroups(layers){
  const ids=new Set(),sources=new Set();
  function source(id){
    if(id===undefined)return;
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||sources.has(id))throw Error('Invalid or duplicate Photo source ID.');
    sources.add(id);
  }
  let prev;
  for(const {group:g,boardId} of layers){
    source(boardId);
    if(g!==undefined){
      if(!only(g,['id','label','visible','collapsed','boardId'])||!Number.isInteger(g.id)||!within(g.id,1,maxLayers)||
        typeof g.label!=='string'||!g.label.trim()||g.label.length>80||typeof g.visible!=='boolean'||
        typeof g.collapsed!=='boolean')throw Error('Invalid layer group.');
      if(g.id!==prev?.id){
        if(ids.has(g.id))throw Error('Group members must be adjacent.');
        source(g.boardId);
        ids.add(g.id);
      }else if(g.label!==prev.label||g.visible!==prev.visible||g.collapsed!==prev.collapsed||g.boardId!==prev.boardId)throw Error('Inconsistent layer group.');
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
// Retain hidden samples when opening and resaving legacy paint layers.
function withHidden(asset,hidden){
  if(hidden===undefined)return asset;
  if(!Array.isArray(hidden)||hidden.length>asset.strokes.length||
    hidden.some((n,i)=>!Number.isInteger(n)||n<0||n>=asset.strokes.length||i>0&&hidden[i-1]>=n))throw Error('Invalid hidden stroke list.');
  if(hidden.length)asset.hidden=hidden.slice();
  return asset;
}
// Test the actual layer pixels. Erased areas, masks and clipped highlights
// can expose another layer underneath, independent of how they were painted.
function layerAt(doc,x,y,readAlpha){
  const {width:W,height:H}=doc.base.image,alpha=new Map();
  function coverage(i){
    if(alpha.has(i))return alpha.get(i);
    const l=doc.layers[i];
    if(!l?.asset||l.asset.blank||!shown(l)||!l.opacity)return 0;
    const a=-l.angle*Math.PI/180,dx=x-W/2-l.x,dy=y-H/2-l.y;
    const u=(dx*Math.cos(a)-dy*Math.sin(a))*100/l.scale;
    const v=(dx*Math.sin(a)+dy*Math.cos(a))*100/l.scale;
    const {width:w,height:h}=l.asset.image,k=Math.min(W/w,H/h);
    const ix=Math.floor(u/k+w/2),iy=Math.floor(v/k+h/2);
    if(ix<0||ix>=w||iy<0||iy>=h)return 0;
    const mask=l.mask?maskOpacity(l.mask,W,H,u+W/2,v+H/2):1;
    const value=mask*l.opacity/100*(mask?readAlpha(l.asset,ix,iy):0);
    alpha.set(i,value);
    return value;
  }
  for(let i=doc.layers.length-1;i>=0;i--){
    let opacity=coverage(i);
    if(opacity<=0)continue;
    if(doc.layers[i].clip){
      let base=i-1;
      while(base>=0&&doc.layers[base].clip)base--;
      if(base<0||doc.layers[base].group?.id!==doc.layers[i].group?.id)continue;
      opacity*=coverage(base);
    }
    if(opacity*255>=.5)return i;
  }
  return -1;
}

// Paint masks use one grayscale channel in layer coordinates. Their coverage
// survives toggling, inversion and changes to layer effects. Pixel caches,
// like paint caches, never become part of a project or undo record.
const maskRecords=new WeakMap();
function newMask(base=255){
  if(!Number.isInteger(base)||!within(base,0,255))throw Error('Invalid mask fill.');
  return {enabled:true,invert:false,density:100,base,strokes:[]};
}
function maskSpec(mask,W,H){
  if(!only(mask,['enabled','invert','density','feather','base','strokes'])||
    typeof mask.enabled!=='boolean'||typeof mask.invert!=='boolean'||
    mask.feather!==undefined&&(!Number.isInteger(mask.feather)||!within(mask.feather,0,64))||
    !within(mask.density,0,100)||!Number.isInteger(mask.base)||!within(mask.base,0,255)||
    !Array.isArray(mask.strokes)||mask.strokes.length>paintLimit.strokes)throw Error('Invalid layer mask.');
  const saved=maskRecords.get(mask.strokes);
  if(saved&&saved.W===W&&saved.H===H)return {...mask};
  const budget=emptyBudget();
  const strokes=Array.from(mask.strokes,s=>maskMark(s,W,H,budget,false));
  maskRecords.set(strokes,{W,H,budget});
  return {...mask,strokes};
}
function maskMark(input,W,H,budget,invert){
  const s=strokeSpec(input,W,H,budget),rgb=parseInt(s.color.slice(1),16);
  const grey=Math.round((rgb>>>16)*.2126+(rgb>>8&255)*.7152+(rgb&255)*.0722);
  s.color='#'+(invert?255-grey:grey).toString(16).padStart(2,'0').repeat(3);
  // A mask paints coverage, even when the colour brush has a blend mode.
  delete s.alphaLock;delete s.mix;delete s.mode;
  return s;
}
function addMaskStroke(layer,input,W,H){
  const m=maskSpec(layer.mask,W,H);
  if(!m.enabled)throw Error('Enable the mask to paint on it.');
  const prev=maskRecords.get(m.strokes),budget={...prev.budget};
  const s=maskMark(input,W,H,budget,m.invert);
  const strokes=[...m.strokes,s];
  const rec={W,H,budget};
  // Reuse every untouched tile during a live preview or a committed stroke.
  if(prev.tiles&&prev.base===m.base){
    rec.base=m.base;rec.tiles=new Map(prev.tiles);
    if(prev.feather&&prev.feather.radius===m.feather)
      rec.feather={radius:m.feather,tiles:new Map(prev.feather.tiles)};
    drawMask(rec,s,true);
  }
  maskRecords.set(strokes,rec);
  return {...layer,mask:{...m,strokes}};
}
function releaseMasks(prev,next){
  const keep=new Set(next?.layers.map(l=>l.mask?.strokes));
  for(const l of prev?.layers||[]){
    const strokes=l.mask?.strokes;
    if(strokes&&!keep.has(strokes)){
      const rec=maskRecords.get(strokes);
      if(rec){delete rec.tiles;delete rec.feather}
    }
  }
}
// The brush rasterizer only requires getImageData and putImageData. Opaque
// RGB patches let the normal brush paint into compact, sparse 128px tiles.
// Erasing a mask restores its initial fill rather than erasing the image.
function drawMask(rec,s,copy){
  const {tiles,W,H,base}=rec,T=128,stride=Math.ceil(W/T),owned=copy?new Set():null;
  function rows(x,y,w,h,write,visit){
    for(let j=0;j<h;j++){
      const v=y+j;
      for(let u=x;u<x+w;){
        const n=Math.min(x+w-u,T-(u%T)),key=(v>>7)*stride+(u>>7);
        let tile=tiles.get(key);
        if(write&&(!tile||copy&&!owned.has(key))){
          tile=tile?tile.slice():new Uint8ClampedArray(T*T).fill(base);
          tiles.set(key,tile);owned?.add(key);
          // A 64px feather can cross at most one 128px tile boundary.
          if(rec.feather)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
            rec.feather.tiles.delete(key+dy*stride+dx);
        }
        visit(tile,(v%T)*T+u%T,(j*w+u-x)*4,n);
        u+=n;
      }
    }
  }
  rasterStroke({
    getImageData(x,y,w,h){
      const data=new Uint8ClampedArray(w*h*4);
      rows(x,y,w,h,false,(tile,k,i,n)=>{
        for(let a=0;a<n;a++,i+=4){
          data[i]=data[i+1]=data[i+2]=tile?tile[k+a]:base;
          data[i+3]=255;
        }
      });
      return {data,width:w,height:h};
    },
    putImageData({data,width:w,height:h},x,y){
      rows(x,y,w,h,true,(tile,k,i,n)=>{
        for(let a=0;a<n;a++,i+=4)tile[k+a]=base+(data[i]-base)*data[i+3]/255;
      });
    }
  },W,H,s);
}
// Separable tent filter on demand. Each output tile includes its neighbours
// in the source halo, so a feather is continuous across tile boundaries.
// Only raw mask samples survive into history or project data.
function featheredMask(rec,radius,raw){
  if(rec.feather?.radius!==radius)rec.feather={radius,tiles:new Map()};
  const {tiles}=rec.feather,T=128,stride=Math.ceil(rec.W/T);
  const n=T+2*radius;
  const r1=Math.ceil(radius/2),r2=radius-r1;
  function tileAt(tx,ty){
    const key=ty*stride+tx;
    if(tiles.has(key))return tiles.get(key);
    let touched=false;
    for(let row=Math.max(0,ty-1);row<=ty+1;row++)
      for(let col=Math.max(0,tx-1);col<=Math.min(stride-1,tx+1);col++)
        if(rec.tiles.has(row*stride+col))touched=true;
    if(!touched){tiles.set(key,null);return null}
    let a=new Float32Array(n*n),b=new Float32Array(n*n);
    const x0=tx*T-radius,y0=ty*T-radius;
    for(let j=0;j<n;j++){
      const y=clamp(y0+j,0,rec.H-1);
      for(let i=0;i<n;i++)a[j*n+i]=raw(clamp(x0+i,0,rec.W-1),y);
    }
    let w=n,h=n;
    function box(r,horizontal){
      if(!r)return;
      const count=horizontal?h:w,step=horizontal?1:n,line=horizontal?n:1,length=horizontal?w:h;
      const k=2*r+1;
      for(let j=0;j<count;j++){
        let s=0,i=j*line;
        for(let p=0;p<k;p++)s+=a[i+p*step];
        b[i]=s/k;
        for(let p=k;p<length;p++){
          s+=a[i+k*step]-a[i];i+=step;b[i]=s/k;
        }
      }
      if(horizontal)w-=r*2;else h-=r*2;
      [a,b]=[b,a];
    }
    box(r1,true);box(r2,true);box(r1,false);box(r2,false);
    const tile=new Uint8ClampedArray(T*T);
    for(let j=0;j<T;j++)tile.set(a.subarray(j*n,j*n+T),j*T);
    tiles.set(key,tile);
    return tile;
  }
  let last=-1,tile;
  return (x,y)=>{
    const key=(y>>7)*stride+(x>>7);
    if(key!==last){tile=tileAt(x>>7,y>>7);last=key}
    return tile?.[(y&127)*T+(x&127)]??rec.base;
  };
}
function coverage(mask,W,H,thumbnail=false){
  if(!mask||!thumbnail&&(!mask.enabled||mask.density===0))return null;
  const m=maskSpec(mask,W,H),rec=maskRecords.get(m.strokes);
  if(!rec.tiles||rec.base!==m.base){
    delete rec.feather;rec.tiles=new Map();rec.base=m.base;
    for(const s of m.strokes)drawMask(rec,s,false);
  }
  const stride=Math.ceil(W/128),density=m.density/100;
  const value=raw=>1-density*(m.invert?raw:255-raw)/255;
  if(!rec.tiles.size)return ()=>value(m.base);
  const raw=(x,y)=>rec.tiles.get((y>>7)*stride+(x>>7))?.[(y&127)*128+(x&127)]??m.base;
  const pixel=m.feather?featheredMask(rec,m.feather,raw):raw;
  return (u,v)=>{
    const x=clamp(u-.5,0,W-1),y=clamp(v-.5,0,H-1);
    const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;
    if(fx<1e-8&&fy<1e-8)return value(pixel(i,j));
    const ix=Math.min(W-1,i+1),jy=Math.min(H-1,j+1);
    return value((pixel(i,j)*(1-fx)+pixel(ix,j)*fx)*(1-fy)+(pixel(i,jy)*(1-fx)+pixel(ix,jy)*fx)*fy);
  };
}
function maskOpacity(mask,W,H,x,y){
  return coverage(mask,W,H)?.(x,y)??1;
}
function maskSurface(mask,W,H,width=W,height=H){
  const sample=coverage(mask,W,H,true),out=document.createElement('canvas');
  out.width=width;out.height=height;
  const ctx=out.getContext('2d');
  for(let row=0;row<height;row+=128){
    const rows=Math.min(128,height-row),pixels=ctx.createImageData(width,rows),d=pixels.data;
    for(let y=0,k=0;y<rows;y++)for(let x=0;x<width;x++,k+=4){
      d[k]=d[k+1]=d[k+2]=255*sample((x+.5)*W/width,(y+row+.5)*H/height);d[k+3]=255;
    }
    ctx.putImageData(pixels,0,row);
  }
  return out;
}
// Invert the document transform at pixel centres. A mask is linked to the
// same layer motion as its pixels, including an image fitted to the canvas.
function maskAtOutput(l,W,H,s,width,height){
  const sample=coverage(l.mask,W,H);
  if(!sample)return null;
  const [x,y,w,h]=s.crop,swap=s.turn%2,tx=s.turn*Math.PI/2,a=l.angle*Math.PI/180;
  const co=Math.cos(tx),si=Math.sin(tx),ux=(s.flip?-1:1)*w/(swap?height:width),uy=h/(swap?width:height);
  const lx=Math.cos(a)*100/l.scale,ly=Math.sin(a)*100/l.scale;
  return (i,j)=>{
    const u=i+.5-width/2,v=j+.5-height/2;
    const dx=(u*co+v*si)*ux+x+w/2-W/2-l.x,dy=(v*co-u*si)*uy+y+h/2-H/2-l.y;
    return sample(W/2+lx*dx+ly*dy,H/2+lx*dy-ly*dx);
  };
}
function canClip(layers,index){
  const l=layers[index];
  if(!l||l.asset?.blank)return false;
  for(let i=index-1;i>=0;i--){
    const below=layers[i];
    if(below.group?.id!==l.group?.id)return false;
    if(!below.clip)return !!below.asset&&!below.asset.blank;
  }
  return false;
}
function repairClips(doc){
  let layers=doc.layers;
  for(let i=0;i<layers.length;i++)if(layers[i].clip&&!canClip(layers,i)){
    if(layers===doc.layers)layers=layers.slice();
    layers[i]={...layers[i],clip:false};
  }
  return layers===doc.layers?doc:{...doc,layers};
}
function checkLayer(o,asset,W,H){
  if(!isObject(o)||typeof o.label!=='string'||!o.label.trim()||o.label.length>240||typeof o.visible!=='boolean'||
    !within(o.opacity,0,100)||!mixes.includes(o.blend)||!within(o.angle,-180,180)||!within(o.scale,1,500)||
    !within(o.x,-W*2,W*2)||!within(o.y,-H*2,H*2)||typeof o.filter!=='string'||!Object.hasOwn(looks,o.filter)||
    !within(o.strength,0,100)||!asset&&(o.blend!=='source-over'||o.angle!==0||o.scale!==100||o.x!==0||o.y!==0))throw Error('Invalid photo layer.');
  const out=instance(asset,o.label);
  for(const key of Object.keys(out))if(key!=='asset')out[key]=o[key];
  if(o.boardId!==undefined)out.boardId=o.boardId;
  if(o.mask!==undefined)out.mask=maskSpec(o.mask,W,H);
  for(const prop of ['clip','alphaLock'])if(o[prop]!==undefined){
    if(typeof o[prop]!=='boolean'||prop==='alphaLock'&&o[prop]&&!asset?.strokes)throw Error('Invalid layer flag.');
    out[prop]=o[prop];
  }
  if(o.group!==undefined){validateGroups([o]);out.group={...o.group}}
  for(const k of toneKeys)if(!within(out[k],-controls[k][1],controls[k][1]))throw Error('Invalid photo adjustment.');
  return out;
}
function checkStack(layers){
  validateGroups(layers);
  if(layers.length>maxLayers)throw Error('Use up to 24 photo layers.');
  let pixels=0,bytes=0,work=0,points=0;
  for(let i=0;i<layers.length;i++){
    const l=layers[i];
    if(l.clip&&!canClip(layers,i))throw Error('Clip to a layer in the same group.');
    if(l.mask){
      const {width,height}=layers.find(l=>l.asset)?.asset.image||{};
      const rec=maskRecords.get(l.mask.strokes);
      const m=maskSpec(l.mask,rec?.W??width,rec?.H??height);
      const {budget}=maskRecords.get(m.strokes);
      work+=budget.work;points+=budget.points;
    }
  }
  for(const a of new Set(layers.map(l=>l.asset)))if(a){
    if(!a.blank&&!a.ramp)pixels+=a.image.width*a.image.height;
    if(a.budget){work+=a.budget.work;points+=a.budget.points}
    bytes+=(a.original?.length||0)+(a.underpaint?.url.length||0);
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
function processLayer(c,l,width,height,mask=null,offset=0,rows=height){
  const gradeOn=toneKeys.some(k=>l[k]!==0),filterOn=l.filter!=='none'&&l.strength>0;
  if(!gradeOn&&!filterOn&&(!l.asset||!mask))return;
  for(let row=0;row<rows;row+=192){
    const pixels=c.getImageData(0,row,width,Math.min(192,rows-row)),d=pixels.data;
    // Adjustment masks interpolate the effect in RGB; raster masks modify
    // source coverage. Neither path erases the layers below this one.
    const prev=!l.asset&&(l.opacity<100||mask)?d.slice():null;
    if(gradeOn)grade(d,width,height,l,offset+row);
    if(filterOn)for(let i=0;i<d.length;i+=4)filterPixel(d,i,l.filter,l.strength/100);
    if(prev||mask)for(let i=0;i<d.length;i+=4){
      const a=mask?mask((i/4)%width,offset+row+Math.floor(i/4/width)):1;
      if(l.asset)d[i+3]*=a;
      else for(let j=i;j<i+3;j++)d[j]=prev[j]+(d[j]-prev[j])*a*l.opacity/100;
    }
    c.putImageData(pixels,0,row);
  }
}
// A fill stores only the ramp. Draw in document coordinates at the target
// resolution, including the translated strips used for masks and filters.
function gradientSource(ramp,width,height){
  return {image:{width,height},ramp:validateRamp(ramp)};
}
function fillGradient(c,width,height,ramp){
  c.fillStyle=canvasRamp(c,width,height,ramp);
  c.fillRect(0,0,width,height);
}
function transform(c,W,H,s,width,height,l){
  const [x,y,w,h]=s.crop;
  c.translate(width/2,height/2);
  c.rotate(s.turn*Math.PI/2);
  c.scale((s.flip?-1:1)*(s.turn%2?height:width)/w,(s.turn%2?width:height)/h);
  c.translate(W/2+l.x-x-w/2,H/2+l.y-y-h/2);
  c.rotate(l.angle*Math.PI/180);
  if(l.asset.ramp){
    c.scale(l.scale/100,l.scale/100);
    c.translate(-W/2,-H/2);
    fillGradient(c,W,H,l.asset.ramp);
    return;
  }
  const img=surface(l.asset), fit=Math.min(W/img.width,H/img.height)*l.scale/100;
  c.scale(fit,fit);
  c.imageSmoothingQuality='high';
  // Snapshot pixels are already at native resolution. Avoid a second
  // filtering pass when a pixel-aligned crop or quarter turn copies them.
  if(l.asset.underpaint&&fit===1&&l.angle===0&&Number.isInteger(l.x)&&Number.isInteger(l.y)&&
      width===(s.turn%2?h:w)&&height===(s.turn%2?w:h))c.imageSmoothingEnabled=false;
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
  if(!base.blank&&(originalOnly||layers.length===1&&single.asset===base&&!single.mask&&!single.clip&&shown(single)&&single.opacity===100&&single.x===0&&single.y===0&&single.angle===0&&single.scale===100&&single.filter==='none'&&single.blend==='source-over')&&
      height===Math.max(1,Math.round(width*ratio))){
    render(base.image,{...s,...single},out,width,originalOnly,white);return;
  }
  out.width=width;out.height=height;
  const ctx=out.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('No canvas available. Try reducing the output size.');
  // Render masks, effects and isolated clipping runs in bounded horizontal
  // strips. Each buffer is reused, regardless of the number of layers.
  const buffers=[],stride=Math.max(1,Math.floor(524288/width));
  function strip(slot,y,h,l,mask){
    const b=buffers[slot]??=document.createElement('canvas');
    if(b.width!==width)b.width=width;
    if(b.height!==h)b.height=h;
    const t=b.getContext('2d',{willReadFrequently:true});
    if(!t)throw Error('Try fewer or smaller photos.');
    t.clearRect(0,0,width,h);
    t.save();t.translate(0,-y);transform(t,W,H,s,width,height,l);t.restore();
    processLayer(t,l,width,height,mask,y,h);
    return t;
  }
  function needsPixels(l){
    return toneKeys.some(k=>l[k]!==0)||l.filter!=='none'&&l.strength!==0;
  }
  const stack=originalOnly?[instance(base,'Original')]:layers;
  try{
    for(let i=0;i<stack.length;i++){
      const l=stack[i];
      if(l.clip||!shown(l)||l.opacity===0||l.asset?.blank)continue;
      const mask=maskAtOutput(l,W,H,s,width,height);
      if(!l.asset){processLayer(ctx,l,width,height,mask);continue}
      const clipped=[];
      while(stack[i+1]?.clip&&stack[i+1].group?.id===l.group?.id){
        const child=stack[++i];
        if(shown(child)&&child.opacity>0)clipped.push({child,map:maskAtOutput(child,W,H,s,width,height)});
      }
      ctx.save();
      ctx.globalCompositeOperation=l.blend;
      ctx.globalAlpha=l.opacity/100;
      if(!clipped.length&&!mask&&!needsPixels(l)){
        transform(ctx,W,H,s,width,height,l);
      }else for(let y=0;y<height;y+=stride){
        const rows=Math.min(height-y,stride),t=strip(0,y,rows,l,mask);
        if(clipped.length){
          // The run inherits its base's coverage and blend mode exactly once.
          // Composite the children's colors onto an opaque copy, restoring
          // alpha before merging the run. This avoids fringes on soft edges.
          const basePixels=t.getImageData(0,0,width,rows),d=basePixels.data;
          const alpha=new Uint8Array(width*rows);
          for(let j=0;j<alpha.length;j++){alpha[j]=d[j*4+3];d[j*4+3]=255}
          t.putImageData(basePixels,0,0);
          for(const {child,map} of clipped){
            if(!child.asset){processLayer(t,child,width,height,map,y,rows);continue}
            t.save();
            t.globalCompositeOperation=child.blend;t.globalAlpha=child.opacity/100;
            if(map||needsPixels(child)){
              strip(1,y,rows,child,map);
              t.drawImage(buffers[1],0,0);
            }else{
              t.translate(0,-y);
              transform(t,W,H,s,width,height,child);
            }
            t.restore();
          }
          const result=t.getImageData(0,0,width,rows);
          for(let j=0;j<alpha.length;j++)result.data[j*4+3]=alpha[j];
          t.putImageData(result,0,0);
        }
        ctx.drawImage(buffers[0],0,y);
      }
      ctx.restore();
    }
    if(white){ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height)}
  }finally{for(const b of buffers)b.width=b.height=0}
}
function fresh(base,name,s=initial(base.image.width,base.image.height)){
  const layer=instance(base,name.trim().slice(0,240)||'Original');
  for(const key of toneKeys)layer[key]=s[key];
  return {base,name,s,layers:[layer],index:0};
}
function serialize(doc){
  const {name,base,s,layers,index}=doc;
  const assets=[base];
  const copyStrokes=a=>a.strokes.map(s=>({...s,points:s.points.map(p=>p.slice())}));
  const stack=layers.map(({asset,mask,...layer})=>{
    if(asset&&!assets.includes(asset))assets.push(asset);
    return {...layer,...(mask?{mask:{...mask,strokes:copyStrokes(mask)}}:{}),...(layer.group?{group:{...layer.group}}:{}),source:asset?assets.indexOf(asset):null};
  });
  // Keep original/state as the v1 entry point. Canonical color values live
  // with the original layer and are mirrored here for single-photo clients.
  const first=layers.find(l=>l.asset===base),state={...s,crop:s.crop.slice()};
  for(const key of toneKeys)state[key]=first[key];
  return {version:1,name,original:base.blank?{...base.original}:base.original,state,layers:stack,index,
    sources:assets.slice(1).map(a=>{
      if(a.ramp)return {kind:'gradient-v1',ramp:validateRamp(a.ramp)};
      return a.strokes?{kind:'paint-v1',...(a.hidden?{hidden:a.hidden.slice()}:{}),...(a.underpaint?{png:a.underpaint.url}:{}),strokes:copyStrokes(a)}:a.original;
    })};
}
async function deserialize(data,current){
  if(data?.version!==1||typeof data.name!=='string'||!data.state)throw Error('Invalid photo project.');
  const raw=data.layers,urls=data.sources;
  if(raw!==undefined){
    if(!Array.isArray(raw)||raw.length<1||raw.length>maxLayers||!Array.isArray(urls)||urls.length>=raw.length||
      !urls.every(url=>typeof url==='string'||only(url,['kind','ramp'])&&url.kind==='gradient-v1'||
        only(url,['kind','strokes','hidden','png'])&&url.kind==='paint-v1'&&Array.isArray(url.strokes)&&(url.png===undefined||typeof url.png==='string'))||
      !Number.isInteger(data.index)||!within(data.index,0,raw.length-1)||
      !raw.every(o=>isObject(o)&&(o.source===null||Number.isInteger(o.source)&&within(o.source,0,urls.length)))||
      Array.from({length:urls.length+1},(_,i)=>i).some(i=>!raw.some(o=>o.source===i))||
      urls.reduce((n,u)=>n+(typeof u==='string'?u.length:(u.png?.length||0)),data.original?.length||0)>maxLength)throw Error('Invalid photo layer stack.');
  }else if(urls!==undefined||data.index!==undefined)throw Error('Missing photo layer stack.');
  const base=only(data.original,['kind','width','height'])&&data.original.kind==='blank-v1'?blankSource(data.original.width,data.original.height):{original:data.original,image:data.original===null?sample():await decode(data.original)};
  if(!current())return;
  const W=base.image.width,H=base.image.height;
  const out=fresh(base,data.name.slice(0,240),validate(data.state,W,H));
  if(raw===undefined)return out;
  const assets=[base];
  let pixels=base.blank?0:W*H;
  for(const original of urls){
    if(original.kind==='gradient-v1'){
      assets.push(gradientSource(original.ramp,W,H));continue;
    }
    if(typeof original!=='string'){
      if((pixels+=W*H)>maxPixels)throw Error('Paint stack exceeds 36 MP.');
      let asset=withHidden(paintSource(original.strokes,W,H),original.hidden);
      if(original.png!==undefined){
        asset=await restoreRaster(asset,original.png,W,H);
        if(!current())return;
      }
      assets.push(asset);continue;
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
.jp .jp-row[data-muted]{opacity:.65}
.jp .jp-folder svg{width:15px;height:15px}
.jp .jp-folder input:hover{border-color:var(--line)}
@media(pointer:coarse){.jp .jp-folder button,.jp .jp-row button,.jp .jp-folders button,.jp .jp-foot button{min-height:40px;min-width:38px}}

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
.jp .jp-controls{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:12px;min-width:0}
.jp .jp-ramp{min-width:0;margin:4px 0 14px;scroll-margin-top:64px}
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
.jp.jp-canvas-only{grid-template-columns:minmax(0,1fr);grid-template-rows:100%}
.jp .jp-controls button{padding-inline:4px}
.jp .jp-bar [data-b=autoSelect][aria-pressed=true]{border-color:var(--blue)}
.jp .jp-frame.jp-auto canvas{cursor:pointer;touch-action:none}
.jp .jp-frame.jp-auto.jp-dragging canvas{cursor:grabbing}
@media(max-width:780px){.jp .jp-bar [data-b=pick]{order:2}.jp .jp-bar [data-b=exportTab]{order:3}}
@media(prefers-reduced-motion:reduce){.jp button{transition:none}}
`;
const paths={
 tools:'M2 4h20v16H2ZM15 4v16M18 9h1m-1 4h1',folder:'M2 6V4h7l3 3h10v13H2z',right:'M9 5l7 7-7 7',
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

.jp .jp-actions,.jp .jp-pixel-tools{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:8px 0}
.jp .jp-actions button,.jp .jp-pixel-tools button{white-space:normal;padding:6px 3px;line-height:1.2}
.jp .jp-pixel-tools{grid-template-columns:1fr 1fr}
.jp .jp-pixel-tools [data-b=stamp]{grid-column:1/-1}
.jp .jp-actions [aria-pressed=true],.jp .jp-actions .jp-enabled{border-color:var(--blue);color:var(--blue);font-weight:600}
.jp .jp-mask-settings{border-bottom:1px solid var(--line);margin:0 0 10px}
.jp .jp-mask-tools{background:var(--soft);padding:2px 8px 9px;border:1px solid var(--line);border-radius:10px;margin-bottom:12px}
.jp .jp-mask-tools button:before{content:'';display:inline-block;vertical-align:-1px;margin-right:5px;width:10px;height:10px;border:1px solid #989da8;border-radius:2px}
.jp .jp-mask-tools [data-b=maskWhite]:before{background:#fff}
.jp .jp-mask-tools [data-b=maskBlack]:before{background:#090910}
.jp .jp-mask-tools :is([data-b=solo],[data-b=endMask]):before{display:none}
.jp .jp-target-bar{display:flex;align-items:center;justify-content:space-between;color:var(--blue);font-size:12px;gap:8px;margin:0 0 9px}
.jp .jp-target-bar .jp-destination{overflow-wrap:anywhere;line-height:1.4}
.jp .jp-target-bar button{flex:none}
.jp .jp-row .jp-mask-thumb{padding:3px;position:relative;flex:0 0 auto;justify-content:center}
.jp .jp-row .jp-mask-thumb canvas{outline:1px solid #a0a4ac;outline-offset:1px;width:32px;height:25px}
.jp .jp-row .jp-mask-thumb[aria-pressed=true] canvas{outline:2px solid var(--blue)}
.jp .jp-row .jp-mask-thumb.jp-bypass:after{content:'';height:2px;width:100%;position:absolute;top:50%;left:0;transform:rotate(-36deg);background:#c93434}
.jp .jp-row[data-clip] button:last-child:before{content:'↳';color:var(--blue);font-weight:700}
.jp .jp-row[data-lock] small:before{content:'α ';color:var(--blue);font-weight:650}
.jp .jp-tip-grid{gap:0 11px}.jp .jp-tip-grid label{font-size:12px;gap:3px}
.jp .jp-tip-grid input[type=range]{height:26px;margin-bottom:6px}
.jp .jp-well canvas{height:39px}
.jp .jp-brush-page .jp-well small{display:none}
.jp .jp-brush-page .jp-well{padding:2px 10px;margin-bottom:8px}
.jp .jp-brush-page .jp-well[data-light]{background:#babbbd}
.jp .jp-layer-settings{margin-top:12px}
.jp [data-b=mask]{font-weight:600}
@media(pointer:coarse){.jp .jp-actions button,.jp .jp-pixel-tools button,.jp .jp-mask-tools button,.jp .jp-mask-thumb{min-height:39px}}
.jp .jp-frame.jp-sampling canvas{cursor:crosshair}
.jp .jp-target-bar .jp-destination{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
.jp .jp-target-bar button{min-height:36px}
.jp .jp-mask-settings .jp-actions button{font-size:12px}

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
  <div class="jp-target-bar"><span class="jp-destination" role="status"></span><button data-b="sample" aria-pressed="false" title="Sample the visible canvas (I or Alt + tap)">Sample</button><button data-b="returnLayers">Layers</button></div>
  <div class="jp-mask-tools" hidden>
    <div class="jp-actions">
      <button data-b="maskBlack" aria-pressed="true" title="Paint black to hide (X)">Hide</button>
      <button data-b="maskWhite" aria-pressed="false" title="Paint white to reveal (X)">Reveal</button>
      <button data-b="solo" title="Show the mask in grayscale" aria-pressed="false">View mask</button>
    </div>
    <button data-b="endMask" class="jp-wide">Done masking</button>
  </div>

  <div class="jp-line"><b>Brush</b><select aria-label="Brush preset" class="jp-preset">${Object.entries(tips).map(([id,[label]])=>'<option value="'+id+'">'+label+'</option>').join('')}</select><input aria-label="Paint color" type="color" value="#d9ad73" class="jp-pigment"></div>
  ${linePanel}
  <div class="jp-well"><small>Hollow forge &nbsp; / &nbsp; <span class="jp-brush-readout"></span></small><canvas width="512" height="104" aria-label="Live brush sample"></canvas></div>
  <div class="jp-swatch">${Object.entries({'Coal':'#191922','Lichen':'#82895a','Verdigris':'#4c7873','Rust':'#a4492e','Ember':'#ff8b39','Bronze':'#d9ad73','Bone':'#f2e9d8','Snow':'#ffffff'}).map(([k,v])=>'<button title="'+k+'" aria-label="'+k+'" data-pigment="'+v+'" style="background:'+v+'"></button>').join('')}</div>
  <div class="jp-palettes"></div>
  <div class="jp-line jp-brush-mode">Brush blend<select aria-label="Brush blend mode" class="jp-mode">${brushModes.map(m=>'<option value="'+m+'">'+m[0].toUpperCase()+m.slice(1).replaceAll('-',' ')+'</option>').join('')}</select></div>
  <div class="jp-grid jp-tip-grid">
    ${brushSlider('size','Diameter',1,512,64)}${brushSlider('opacity','Brush opacity',0,100,100)}
    ${brushSlider('flow','Flow',1,100,40)}${brushSlider('mix','Wet mix',0,100,0)}
    ${brushSlider('hardness','Hardness',0,100,0)}${brushSlider('grain','Grain',0,100,0)}
  </div>
  <div class="jp-line"><label><input type="checkbox" class="jp-custom-edge"> Custom brush edge</label></div>
  <div class="jp-line"><button data-b="newPaint">+ Paint layer</button><button data-b="eraser" title="Erase paint (E)">Eraser</button></div>
  <small class="jp-sublabel jp-blend-hint">Flow builds as you pass over paint. Opacity limits one gesture. Wet mix picks up color from this layer.</small>
  <details><summary>Pen dynamics</summary>
  <div class="jp-line">Response<select aria-label="Pressure response" class="jp-curve"><option value="soft">Soft touch</option><option value="balanced" selected>Balanced</option><option value="firm">Firm touch</option></select></div>
  ${brushSlider('sizePressure','Pressure → size',0,100,96)}${brushSlider('flowPressure','Pressure → flow',0,100,100)}
  ${brushSlider('taper','Lift taper',0,100,65)}
  <label><input type="checkbox" class="jp-always-taper"> Taper mouse and touch lines</label>
  <small class="jp-sublabel">Pen pressure controls width and pigment separately. Finger and mouse use full pressure until an optional taper. Use [ and ] for size.</small></details>
  <div class="jp-line jp-blank"><select aria-label="New canvas size" class="jp-paper"><option value="4096x4096">4K square</option><option value="3840x2160">4K landscape</option><option value="2160x3840">4K portrait</option><option value="3072x3840">4:5 portrait · Large</option><option value="2048x2560">4:5 portrait · Layers</option><option value="1280x1600">4:5 portrait · Sketch</option><option value="1920x1080">Full HD</option></select><button data-b="blank">New canvas</button></div>
  <small class="jp-sublabel">Replaces this photo with a transparent canvas. Save first to keep both.</small>
</div>`;

const template='<style>'+css+photoCss+brushCss+lineStyles+'</style><div class="jp">'+
  '<div class="jp-main"><div class="jp-bar">'+
  '<button data-b="pick" title="Replace the current photo document">Open photo</button><input hidden type="file" accept="'+types+'">'+
  action('undo','Undo')+action('redo','Redo')+'<span class="jp-split"></span>'+
  '<button data-b="brush" title="Brushes (B)">Brush</button>'+action('move','Move selected layer')+'<button data-b="autoSelect" aria-pressed="false" title="Auto-select layer (Shift V)">Auto-select</button>'+'<button data-b="pan">Pan</button>'+action('crop','Crop')+action('turn','Rotate canvas 90°')+action('flip','Flip canvas')+
  action('compare','Before')+'<button class="jp-primary" data-b="exportTab">Export</button></div>'+
  '<div class="jp-view" tabindex="0" aria-label="Photo canvas. Use arrow keys to nudge a selected layer. Hold Shift to move ten pixels.">'+
  '<div class="jp-frame"><canvas aria-label="Edited photo"></canvas><i hidden class="jp-brush-dot"></i><div hidden class="jp-box"><div class="jp-grip"></div></div></div></div>'+
  '<div class="jp-foot"><div class="jp-caption"></div>'+action('tools','Hide tools')+action('zoomOut','Zoom out')+'<button data-b="zoom" title="Fit canvas"></button>'+action('zoomIn','Zoom in')+'</div></div>'+
  '<aside><div class="jp-cropping" hidden><div class="jp-line"><b>Crop canvas</b><button data-b="full">Full image</button></div>'+
  '<p>Drag the crop or pull its corner. Coordinates are before rotation and flip.</p>'+
  '<div class="jp-crop-fields">'+['Left','Top','Width','Height'].map((s,i)=>'<label>'+s+'<input type="number" data-c="'+i+'"></label>').join('')+'</div>'+
  '<button data-b="cancel">Cancel</button> <button data-b="commit" class="jp-primary">Apply crop</button></div>'+
  '<div class="jp-adjust"><div class="jp-tabs">'+['Layers','Adjust','Export','Brushes'].map((t,i)=>'<button data-tab="'+i+'">'+t+'</button>').join('')+'</div>'+
  '<div class="jp-page"><div class="jp-layer-list"><div class="jp-controls"><button data-b="addPaint">+ Paint</button><button data-b="layer">+ Image</button><input class="jp-layerpick" hidden type="file" accept="'+types+'"><button data-b="gradient" title="Add an editable gradient fill">+ Gradient</button><button data-b="adjust">+ Adjustment</button></div>'+
  '<div class="jp-rows" aria-label="Layers, top first"></div><div class="jp-stacks">'+action('up','Move layer up')+action('down','Move layer down')+'<button data-b="duplicate">Duplicate</button>'+action('delete','Delete layer')+'</div>'+
  `<div class="jp-actions">
    <button data-b="mask" title="Add a white mask, or hold Alt to start with black">Add mask</button>
    <button data-b="clip" title="Confine this layer to the transparency of the base below" aria-pressed="false">Clip below</button>
    <button data-b="alphaLock" title="Keep pixel transparency while painting" aria-pressed="false">Lock alpha</button>
  </div>
  <section class="jp-mask-settings" aria-label="Layer mask" hidden>
    <div class="jp-actions">
      <button data-b="maskToggle">Disable</button>
      <button data-b="maskInvert" aria-pressed="false">Invert</button>
      <button data-b="maskRemove" title="Remove mask and recover the layer">Remove</button>
    </div>
    <label>Mask density<output>100%</output><input class="jp-density" aria-label="Mask density" type="range" min="0" max="100" value="100"></label>
    <label>Mask feather<output>0 px</output><input class="jp-feather" aria-label="Mask feather" type="range" min="0" max="64" value="0"></label>
  </section>
<div class="jp-line jp-folders"><select class="jp-range" aria-label="Group selected layer through another adjacent layer" title="Select a range of adjacent layers"></select><button data-b="group" title="Group selected range (Ctrl/⌘ G)">Group</button><button data-b="ungroup" title="Dissolve this folder (Shift Ctrl/⌘ G)">Ungroup</button></div>
</div>`+
  '<section class="jp-layer-settings"><input class="jp-rename" aria-label="Layer name" maxlength="240" type="text">'+
  '<div class="jp-ramp" hidden></div>'+
  '<div class="jp-line">Blend<select class="jp-blend" aria-label="Blend mode">'+mixes.map((m,i)=>'<option value="'+m+'">'+(i?m[0].toUpperCase()+m.slice(1).replace("-"," "):'Normal')+'</option>').join('')+'</select></div>'+
  adjust('opacity','Opacity',0,100)+'<div class="jp-geom"><div class="jp-grid">'+['x','y','scale','angle'].map((k,i)=>'<label>'+['X','Y','Size %','Angle °'][i]+'<input type="number" data-pos="'+k+'"></label>').join('')+'</div><small class="jp-sublabel">Move drags the selected layer. Auto-select picks the top visible layer under your pointer.</small><button data-b="center">Reset position & size</button></div>'+
  `<div class="jp-pixel-tools">
  <button data-b="rasterize" title="Bake this layer into editable pixels, keeping its mask and adjustments">Rasterize</button>
  <button data-b="mergeDown" title="Combine with the layer directly below">Merge down</button>
  <button data-b="stamp" title="Make a merged paintable copy of the visible stack and hide the sources">Merge visible copy</button>
</div>
`+
  '<small class="jp-sublabel jp-effect">Adjustments affect visible layers below. Open Adjust for filters and tone.</small></section></div>'+
  '<div class="jp-page jp-tune" hidden><div class="jp-line"><b>Filter</b><button data-b="reset">Reset tone & filter</button></div><p class="jp-label"></p>'+
  '<div class="jp-line"><select class="jp-filter" aria-label="Filter">'+Object.entries(looks).map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join('')+'</select></div>'+
  adjust('strength','Filter strength',0,100)+'<section class="jp-sliders">'+Object.entries(controls).map(([k,[label,max,step]])=>adjust(k,label,-max,max,step)).join('')+'</section></div>'+
  '<div class="jp-page" hidden><div class="jp-line"><b>Image</b><select aria-label="Image format" class="jp-format"><option>PNG</option><option>JPEG</option><option>WebP</option></select></div>'+
  '<label class="jp-line">Width (px)<input class="jp-size" type="number" min="1"><output class="jp-height"></output></label>'+
  '<label hidden class="jp-quality">Quality<output>92%</output><input type="range" min="1" max="100" value="92"></label>'+
  '<button class="jp-primary jp-wide" data-b="export">Export PNG</button><small hidden class="jp-matte">Transparency will become white.</small>'+
  '<small class="jp-sublabel">Exports a flat image of visible layers. Use Save for the editable project, including hidden layers and original images.</small></div>'+brushPage+'</div></aside></div>';

// A pixel layer is a native-resolution, immutable PNG plus any paint applied
// since its last bake. The PNG never includes visibility, blend or opacity
// unless multiple layers are deliberately merged. Undo shares the snapshot.
function rasterHistorySource(asset){
  return asset?.underpaint ?? (asset&&!asset.strokes&&!asset.blank&&!asset.ramp?asset:null);
}
async function restoreRaster(asset,url,W,H){
  const prefix='data:image/png;base64,';
  if(typeof url!=='string'||!url.startsWith(prefix)||url.length>maxLength)throw Error('Invalid pixel layer.');
  // Reject wrong-size images before asking the browser to allocate a surface.
  const head=atob(url.slice(prefix.length,prefix.length+32));
  const size=i=>((head.charCodeAt(i)*256+head.charCodeAt(i+1))*256+head.charCodeAt(i+2))*256+head.charCodeAt(i+3);
  if(head.slice(0,16)!=='\x89PNG\r\n\x1a\n\0\0\0\rIHDR'||size(16)!==W||size(20)!==H)throw Error('Pixel layer dimensions must match the canvas.');
  const image=await decode(url);
  if(image.width!==W||image.height!==H)throw Error('Invalid pixel layer dimensions.');
  return {...asset,underpaint:{url,image}};
}
function pixelAsset(doc,layers,raw=false){
  const {width:W,height:H}=doc.base.image;
  const c=document.createElement('canvas');
  try{
    const s=initial(W,H);
    if(raw){
      // Bake only the selected source. Keep its geometry and effects live.
      c.width=W;c.height=H;
      const ctx=c.getContext('2d',{willReadFrequently:true});
      if(!ctx)throw Error('Canvas unavailable. Try a smaller image.');
      const source=layers[0].asset;
      if(source.ramp)fillGradient(ctx,W,H,source.ramp);
      else if(!source.blank&&source.image.width===W&&source.image.height===H){
        // Avoid re-filtering translucent edges while checkpointing.
        ctx.imageSmoothingEnabled=false;
        ctx.drawImage(surface(source),0,0);
      }else if(!source.blank){
        ctx.save();
        transform(ctx,W,H,s,W,H,instance(source,'Pixels'));
        ctx.restore();
      }
    }else{
      // The document crop and rotation are non-destructive, including after
      // a merge. Always paint the uncropped, unrotated document here.
      composite({...doc,s,layers},c,W,H);
    }
    const url=c.toDataURL('image/png');
    if(!url.startsWith('data:image/png;base64,')||url.length>maxLength)throw Error('Could not save this pixel layer. Try a smaller canvas.');
    return {...paintSource([],W,H),underpaint:{image:c,url}};
  }catch(error){c.width=c.height=0;throw error}
}
function replaceWithPixels(doc,start,count,layer,bake){
  const {width,height}=doc.base.image;
  const layers=doc.layers.slice();
  const staged={...layer,asset:paintSource([],width,height)};
  layers.splice(start,count,staged);
  // The original is required by Before, Reset and old project readers.
  if(!layers.some(l=>l.asset===doc.base)){
    layers.unshift({...instance(doc.base,doc.base.blank?'Transparent base':'Original'),visible:false});
    start++;
  }
  // Refuse an oversize stack before allocating or encoding a bitmap.
  checkStack(layers);
  staged.asset=bake();
  try{checkStack(layers)}
  catch(error){
    // Only the newly allocated snapshot belongs to this failed transaction.
    const bitmap=staged.asset.underpaint.image;
    bitmap.width=bitmap.height=0;
    throw error;
  }
  return {...doc,layers,index:start};
}
function rasterizeLayer(doc){
  const l=doc.layers[doc.index];
  if(!l?.asset)throw Error('Select an image or paint layer to rasterize.');
  if(l.asset.underpaint&&!l.asset.strokes.length)return doc;
  return replaceWithPixels(doc,doc.index,1,l,()=>pixelAsset(doc,[l],true));
}
function stampVisible(doc){
  if(doc.layers.length>=maxLayers)throw Error('Free one layer for the merged copy.');
  if(!doc.layers.some(l=>shown(l)&&l.asset&&!l.asset.blank&&l.opacity>0))throw Error('Show an image or paint layer first.');
  // Leaving the sources visible would double the alpha of translucent paint.
  const layers=doc.layers.map(l=>shown(l)?{...l,visible:false}:l);
  return replaceWithPixels({...doc,layers},layers.length,0,instance(null,'Merged visible'),()=>pixelAsset(doc,doc.layers));
}
function canMergeDown(doc){
  const {layers,index:i}=doc,top=layers[i],bottom=layers[i-1];
  if(!top?.asset||!bottom?.asset||!shown(top)||!shown(bottom)||top.group?.id!==bottom.group?.id)return false;
  if(bottom.clip||layers[i+1]?.clip)return false;
  // A blend depending on the rest of the stack cannot be baked in isolation.
  const isolated=layers.slice(0,i-1).every(l=>!shown(l)||l.opacity===0||l.asset?.blank);
  return isolated||bottom.blend==='source-over'&&(top.blend==='source-over'||!!top.clip);
}
function mergeDown(doc){
  if(!canMergeDown(doc))throw Error('Choose two visible layers in the same folder with compatible blending, or merge visible instead.');
  const i=doc.index,bottom=doc.layers[i-1];
  const layer=instance(null,bottom.asset.blank?doc.layers[i].label:bottom.label);
  layer.boardId=bottom.asset.blank?doc.layers[i].boardId:bottom.boardId;
  if(bottom.group)layer.group={...bottom.group};
  return replaceWithPixels(doc,i-1,2,layer,()=>pixelAsset(doc,[bottom,doc.layers[i]]));
}
function paintCheckpoint(doc,added){
  const active=doc.layers[doc.index],asset=active.asset;
  if(!asset.strokes.length)return asset;
  const full=asset.strokes.length+added>paintLimit.strokes;
  if(!full&&asset.budget.points<paintLimit.points*.8&&asset.budget.work<paintLimit.work*.8)return asset;
  // Long drawing sessions continue on pixels. Never compact the actual undo
  // entry, and don't charge the stroke budget for previously baked paint.
  try{return rasterizeLayer(doc).layers[doc.index].asset}
  catch(error){if(full)throw error;return asset}
}

function mount(root,api){
  root.innerHTML=template;
  const q=selector=>root.querySelector(selector),all=selector=>Array.from(root.querySelectorAll(selector));
  const btn=name=>q('[data-b="'+name+'"]');
  const view=q('.jp-view'),frame=q('.jp-frame'),canvas=q('canvas'),box=q('.jp-box'),aside=q('aside'),rows=q('.jp-rows');
  const pick=q('[type=file]'),fmt=q('.jp-format'),quality=q('.jp-quality input'),size=q('.jp-size');
  const blend=q('.jp-blend'),filter=q('.jp-filter'),rename=q('.jp-rename'),add=q('.jp-layerpick');
  let doc=identifyPhoto(fresh({image:sample(),original:null},'Sierra · Sample'));
  let selectedFolder=null;
  let undo=[],redo=[],drag=null,crop=null,before=false,last=null,raf=0,serial=0,dead=false;
  let zoom=1,panX=0,panY=0,pan=false,autoSelect=false,page=0,previousWidth=0,reordering=-1;
  const dim=()=>doc.s.turn%2?[doc.s.crop[3],doc.s.crop[2]]:doc.s.crop.slice(2);
  const W=()=>doc.base.image.width,H=()=>doc.base.image.height;
  const active=()=>doc.layers[doc.index];
  const axes=()=>({x:[-2*W(),2*W()],y:[-2*H(),2*H()],angle:[-180,180],scale:[1,500]});
  const resetView=()=>{zoom=1;panX=panY=0;pan=false};
  const preset=q('.jp-preset'),pigment=q('.jp-pigment'),cursor=q('.jp-brush-dot'),curve=q('.jp-curve');
  const edgeOverride=q('.jp-custom-edge');
  const slider=k=>q('[data-brush="'+k+'"]'),value=k=>+slider(k).value;
  let pen=null,brushRaf=0,lastTip='round',swatchRaf=0;
  const paintable=l=>l.asset?.strokes&&shown(l)&&l.opacity>0;
  const brushOn=()=>page===3&&!crop&&!pan&&!before;
  let sampling=false;
  function setSampling(on){
    sampling=on;
    btn('sample').setAttribute('aria-pressed',String(on));
    frame.classList.toggle('jp-sampling',on);
    cursor.hidden=true;
  }
  btn('sample').onclick=()=>{
    if(pen||isMask())return;
    if(!brushOn())showTab(3);
    setSampling(!sampling);view.focus({preventScroll:true});
    if(sampling)api.status('Tap the visible color you want to paint with.');
  };
  function sampleColor(e){
    if(e.button!==0||pen)return;
    e.preventDefault();setSampling(false);
    const r=canvas.getBoundingClientRect();
    const x=clamp(Math.floor((e.clientX-r.left)*canvas.width/r.width),0,canvas.width-1);
    const y=clamp(Math.floor((e.clientY-r.top)*canvas.height/r.height),0,canvas.height-1);
    const rgba=canvas.getContext('2d').getImageData(x,y,1,1).data;
    if(!rgba[3]){api.status('That pixel is transparent.');return}
    const color='#'+Array.from(rgba.slice(0,3),v=>v.toString(16).padStart(2,'0')).join('');
    pigment.value=color;
    if(preset.value==='erase'){preset.value=lastTip;changeTip()}
    showTip();api.status('Sampled '+color+' from the visible canvas.');
  }
  let maskMode=false,showMask=false,whiteMask=false;
  const rampHost=q('.jp-ramp'),paletteHost=q('.jp-palettes');
  let rampPreview=null,displayedRamp=null,displayedPigment='';
  const rampPanel=api.mountRamp?.(rampHost,{
    preview(value){
      if(dead||crop||drag||pen||!active().asset?.ramp)return;
      rampPreview=value?withLayer(doc,{asset:gradientSource(value,W(),H())}):null;
      before=false;btn('compare').setAttribute('aria-pressed','false');draw();
    },
    change(value){
      if(dead||crop||drag||pen||!active().asset?.ramp)return;
      rampPreview=null;
      try{apply({gradient:value})}
      catch(e){displayedRamp=null;sync();api.status(e.message)}
    }
  });
  const pigmentPanel=api.mountPalettes?.(paletteHost,{choose(color){
    if(dead||isMask())return;
    pigment.value=color;
    if(preset.value==='erase'){preset.value=lastTip;changeTip()}
    showTip();
  }});
  const density=q('.jp-density'),feather=q('.jp-feather'),mode=q('.jp-mode');
  const isMask=()=>!!(maskMode&&active().mask?.enabled);
  const canMask=l=>!l.asset?.blank&&shown(l)&&l.opacity>0;
  function syncTargets(){
    const l=active(),m=l.mask;
    if(!m?.enabled||!canMask(l)){maskMode=showMask=false}
    btn('mask').textContent=m?'Edit mask':'Add mask';
    btn('mask').title=m?'Paint the selected mask':'Add a white mask, or hold Alt to start with black';
    btn('mask').disabled=!canMask(l);
    btn('mask').classList.toggle('jp-enabled',!!m);
    btn('clip').disabled=!l.clip&&!canClip(doc.layers,doc.index);
    btn('clip').setAttribute('aria-pressed',String(!!l.clip));
    btn('clip').textContent=l.clip?'Unclip':'Clip below';
    btn('alphaLock').disabled=!l.asset?.strokes;
    btn('alphaLock').setAttribute('aria-pressed',String(!!l.alphaLock));
    btn('rasterize').disabled=!l.asset||!!l.asset.underpaint&&!l.asset.strokes.length;
    btn('mergeDown').disabled=!canMergeDown(doc);
    btn('stamp').disabled=doc.layers.length>=maxLayers||!doc.layers.some(l=>shown(l)&&l.asset&&!l.asset.blank&&l.opacity);
    q('.jp-mask-settings').hidden=!m;
    if(m){
      btn('maskToggle').textContent=m.enabled?'Disable':'Enable';
      btn('maskInvert').setAttribute('aria-pressed',String(m.invert));
      feather.value=m.feather??0;
      feather.previousElementSibling.textContent=feather.value+' px';
      density.value=m.density;
      density.previousElementSibling.textContent=m.density+'%';
    }
    const masking=isMask(),erase=preset.value==='erase';
    q('.jp-mask-tools').hidden=!masking;
    btn('solo').setAttribute('aria-pressed',String(showMask));
    btn('maskWhite').setAttribute('aria-pressed',String(whiteMask));
    btn('maskBlack').setAttribute('aria-pressed',String(!whiteMask));
    if(sampling&&(masking||!brushOn()))setSampling(false);
    btn('sample').hidden=pigment.hidden=paletteHost.hidden=masking;
    q('.jp-swatch').hidden=masking||!!pigmentPanel;
    q('.jp-brush-mode').hidden=masking||erase;
    slider('mix').disabled=erase||masking;
    q('.jp-blend-hint').textContent=masking?'Black hides and white reveals. Press X to switch. Erase restores the starting mask.':erase?'Erase pixels from this layer only.':'Flow builds as you pass over paint. Opacity limits one gesture. Wet mix picks up color from this layer.';
  }
  function layerOp(task){
    if(pen||drag||crop)throw Error('Finish the current edit first.');
    const l=active(),m=l.mask;
    let next;
    switch(task){
      case 'gradient':{
        const n=doc.layers.filter(row=>row.asset?.ramp).length+1;
        next=addLayer(doc,instance(gradientSource(defaultRamp(),W(),H()),'Gradient '+n));
        break;
      }
      case 'rasterize':next=rasterizeLayer(doc);break;
      case 'mergeDown':next=mergeDown(doc);break;
      case 'stamp':next=stampVisible(doc);break;
      case 'alphaLock':
        if(!l.asset?.strokes)throw Error('Rasterize or select a paint layer first.');
        next=withLayer(doc,{alphaLock:!l.alphaLock});break;
      case 'clip':
        if(!l.clip&&!canClip(doc.layers,doc.index))throw Error('Select a layer above an image or paint layer in the same folder.');
        next=withLayer(doc,{clip:!l.clip});break;
      case 'revealAll':case 'hideAll':
        if(m||l.asset?.blank)throw Error('Select an unmasked image, paint or adjustment layer.');
        next=withLayer(doc,{mask:newMask(task==='hideAll'?0:255)});break;
      case 'maskToggle':case 'maskRemove':case 'maskInvert':
        if(!m)throw Error('Add a layer mask first.');
        if(task==='maskRemove'){
          const clean={...l};delete clean.mask;
          next={...doc,layers:doc.layers.map((row,i)=>i===doc.index?clean:row)};
        }else{
          const field=task==='maskToggle'?'enabled':'invert';
          next=withLayer(doc,{mask:{...m,[field]:!m[field]}});
        }
        break;
      default:throw Error('Unknown layer action.');
    }
    if(next!==doc)commit(next);
    return {index:doc.index};
  }
  function editMask(i,black=false){
    if(pen||drag||crop)return;
    if(!canMask(doc.layers[i])){api.status('Make the layer visible before editing its mask.');return}
    if(i!==doc.index)apply({index:i});
    try{
      if(!active().mask)layerOp(black?'hideAll':'revealAll');
      else if(!active().mask.enabled)layerOp('maskToggle');
      whiteMask=active().mask.invert!==(active().mask.base===0);
      maskMode=true;showMask=false;
      if(preset.value==='erase'){preset.value=lastTip;changeTip()}
      showTab(3);view.focus({preventScroll:true});
      api.status('Editing the mask for '+active().label+'.');
    }catch(e){api.status(e.message)}
  }
  btn('mask').onclick=e=>editMask(doc.index,e.altKey);
  for(const task of ['maskToggle','maskRemove','maskInvert','clip','alphaLock','rasterize','mergeDown','stamp']){
    btn(task).onclick=()=>{
      try{layerOp(task);api.status('Updated '+active().label+'.')}
      catch(e){api.status(e.message)}
    }
  }
  for(const [input,field,unit] of [[density,'density','%'],[feather,'feather',' px']]){
    input.oninput=()=>{
      if(!active().mask)return;
      if(!last)last=doc;
      doc=withLayer(doc,{mask:{...active().mask,[field]:+input.value}});
      input.previousElementSibling.textContent=input.value+unit;
      before=false;draw();
    };
    input.onchange=()=>{if(last)remember(last);last=null;sync()};
  }
  function maskColor(white){
    if(pen)return;
    whiteMask=white;
    if(preset.value==='erase'){preset.value=lastTip;changeTip()}
    syncTargets();brushState();showTip();
  }
  btn('maskBlack').onclick=()=>maskColor(false);
  btn('maskWhite').onclick=()=>maskColor(true);
  btn('solo').onclick=()=>{if(isMask()){showMask=!showMask;sync()}};
  btn('endMask').onclick=btn('returnLayers').onclick=()=>{showTab(0);showActive()};
  function appendMask(operations){
    if(dead||crop||drag||pen||!active().mask?.enabled||!canMask(active()))throw Error('Select a visible layer with an enabled mask.');
    if(!Array.isArray(operations)||!operations.length||operations.length>512)throw Error('Provide up to 512 brush gestures.');
    let l=active();
    for(const s of operations)l=addMaskStroke(l,s,W(),H());
    commit(withLayer(doc,{mask:l.mask}));
    return {added:operations.length,index:doc.index};
  }
  function maskThumb(row,l,i){
    row.toggleAttribute('data-clip',!!l.clip);row.toggleAttribute('data-lock',!!l.alphaLock);
    if(!l.mask)return;
    const b=document.createElement('button'),thumb=document.createElement('canvas');
    b.className='jp-mask-thumb';b.title='Edit mask for '+l.label;
    b.setAttribute('aria-label',b.title);
    b.classList.toggle('jp-bypass',!l.mask.enabled);
    b.setAttribute('aria-pressed',String(i===doc.index&&isMask()));
    b.onclick=e=>{
      if(e.shiftKey){apply({index:i});btn('maskToggle').click()}
      else editMask(i)
    };
    thumb.width=64;thumb.height=50;
    const img=maskSurface(l.mask,W(),H(),64,50),k=Math.min(64/img.width,50/img.height),w=k*img.width,h=k*img.height;
    thumb.getContext('2d').drawImage(img,(64-w)/2,(50-h)/2,w,h);
    b.append(thumb);row.append(b);
  }
  function previewDoc(next,width,height){
    if(isMask()&&showMask&&!before&&!crop){
      const l=next.layers[next.index];
      const k=Math.min(1,1536/Math.max(W(),H()));
      const image=maskSurface(l.mask,W(),H(),Math.max(1,Math.round(W()*k)),Math.max(1,Math.round(H()*k)));
      const solo={...instance({image},'Mask'),angle:l.angle,x:l.x,y:l.y,scale:l.scale};
      next={...next,layers:[solo]};
    }
    composite(next,canvas,width,height,before);
  }

  const lineFeel=bindFeel(root,showTip);
  function settings(){
    const masking=isMask(),roughness=lineFeel().rough;
    return {preset:preset.value,color:masking?(whiteMask?'#ffffff':'#000000'):pigment.value,
      ...(roughness?{roughness}:{}),size:value('size'),flow:value('flow'),grain:value('grain'),opacity:value('opacity'),
      mode:masking?'normal':mode.value,mix:masking?0:value('mix'),
      alphaLock:!masking&&!!active().alphaLock&&!!paintable(active()),

      ...(edgeOverride.checked?{hardness:value('hardness')}:{}),sizePressure:value('sizePressure'),flowPressure:value('flowPressure'),seed:1+Math.floor(Math.random()*2147483647)};
  }
  function sampleTip(){
    if(dead)return;
    const c=q('.jp-well canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.clearRect(0,0,c.width,c.height);
    const tip=settings(),points=[];
    tip.alphaLock=false;
    q('.jp-well').toggleAttribute('data-light',isMask()&&!whiteMask);
    if(tip.mix||tip.mode!=='normal'){
      const gradient=ctx.createLinearGradient(0,0,c.width,0);
      gradient.addColorStop(0,'#545878');gradient.addColorStop(1,'#ddd7cc');
      ctx.fillStyle=gradient;ctx.fillRect(0,0,c.width,c.height);
    }
    for(let i=0;i<=48;i++){
      const t=i/48;
      points.push([36+t*440,52+Math.sin(t*6.28)*15+4*Math.sin(i*1.57),response(Math.sin(t*Math.PI)**.7,curve.value)]);
    }
    if(tip.preset==='erase'){ctx.fillStyle='#c7a773';ctx.fillRect(0,0,c.width,c.height)}
    const size=Math.min(69,Math.max(4,tip.size*.52));
    const sample=shapeLine(points,{...lineFeel(),unit:2,width:size,seed:71});
    rasterStroke(ctx,c.width,c.height,{...tip,size,seed:71,points:sample});
  }
  function showTip(){
    if(displayedPigment!==pigment.value) pigmentPanel?.set(displayedPigment=pigment.value);
    slider('hardness').disabled=!edgeOverride.checked&&preset.value!=='round';
    for(const i of all('[data-brush]'))i.previousElementSibling.textContent=i.value+(i.dataset.brush==='size'?' px':'%');
    q('.jp-brush-readout').textContent=value('size')+' px';
    btn('eraser').setAttribute('aria-pressed',String(preset.value==='erase'));
    cancelAnimationFrame(swatchRaf);swatchRaf=requestAnimationFrame(sampleTip);
  }
  function changeTip(){
    const [label,size,flow,grain]=tips[preset.value];
    if(preset.value!=='erase')lastTip=preset.value;
    if(preset.value==='round'){edgeOverride.checked=true;slider('hardness').value=0}
    else edgeOverride.checked=false;
    syncTargets();brushState();
    slider('size').value=size;slider('flow').value=flow;slider('grain').value=grain;
    showTip();
  }
  edgeOverride.checked=true;
  preset.onchange=changeTip;
  mode.onchange=showTip;
  slider('hardness').addEventListener('input',()=>{edgeOverride.checked=true;showTip()});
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
      isMask()?'Mask · '+l.label:paintable(l)?(l.alphaLock?'Alpha locked · ':'Paint · ')+l.label:'New paint layer above '+l.label;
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
    const curr=active(),prev=!payload.newLayer&&paintable(curr)?paintCheckpoint(doc,payload.strokes.length):null;
    if(prev&&curr.alphaLock&&payload.strokes.some(s=>s?.preset==='erase'))throw Error('Unlock alpha before erasing pixels.');
    const marks=prev&&curr.alphaLock?payload.strokes.map(s=>({...s,alphaLock:true})):payload.strokes;
    if(!prev&&payload.strokes[0]?.preset==='erase')throw Error('Select a visible paint layer to erase.');
    const asset=withHidden(paintSource(marks,W(),H(),prev),prev?.hidden);
    let next;
    if(prev)next=withLayer(doc,{asset});
    else {
      next=addLayer(doc,instance(asset,payload.name?.trim()||'Paint '+(1+doc.layers.filter(l=>l.asset?.strokes).length)));
    }
    next=repairClips(next);checkStack(next.layers);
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
  btn('addPaint').onclick=()=>btn('newPaint').click();
  function localPoint(x,y,l=active()){
    const [cx,cy,w,h]=doc.s.crop,[a,b]=displacement(x,y);
    let u=cx+w/2+a,v=cy+h/2+b;
    if(paintable(l)||isMask()){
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
    const last=d.points.at(-1);
    const p=d.isPen?(final&&!e.pressure?(last?.[2]??1):response(clamp(e.pressure??1),d.curve)):1;
    const distance=last?Math.hypot(u-last[0],v-last[1]):Infinity;
    if(distance<1e-6||!final&&distance<d.feel.unit*.32&&Math.abs(p-last[2])<.03)return;
    // Retain the full gesture on high-rate devices, including the lift.
    if(d.points.length>=8191){
      d.points=d.points.filter((_,i)=>i%2===0);
    }
    d.points.push([u,v,p]);
    if(!brushRaf)brushRaf=requestAnimationFrame(previewInk);
  }
  // Only pressure and final geometry are needed for portable replay. The
  // point budget scales with dab area so very broad, rough marks stay usable.
  function shapedPaint(d){
    const points=shapeLine(d.points,d.feel).map(([x,y,p])=>[clamp(x,0,W()),clamp(y,0,H()),p]);
    return d.taper?finishPen(points,d.tip.size,d.taper):points;
  }
  function releasePreview(d){
    for(const c of [d?.work,d?.dry,d?.below])if(c)c.width=c.height=0;
  }
  // The cached image contains only the in-progress gesture on the current
  // layer. Restore the changed region, including the old endpoint, and replay
  // every dab intersecting it. This preserves wet pickup and the opacity cap.
  function previewInk(){
    brushRaf=0;
    if(!pen?.points.length||pen.noPreview)return;
    const d=pen,layer=active(),W0=W(),H0=H();
    let next;
    try{
      const points=shapedPaint(d);
      if(d.mask){
        next=withLayer(doc,{mask:addMaskStroke(layer,{...d.tip,points},W0,H0).mask});
      }else{
        const direct=paintable(layer);
        const scale=Math.min(1,Math.max(.0625,canvas.width/dim()[0]*(direct?layer.scale/100:1)),1280/Math.max(W0,H0));
        const w=Math.max(1,Math.round(W0*scale)),h=Math.max(1,Math.round(H0*scale));
        const image=d.work??=document.createElement('canvas');
        if(!d.dry||image.width!==w||image.height!==h){
          const dry=d.dry??=document.createElement('canvas');
          dry.width=image.width=w;dry.height=image.height=h;
          const src=dry.getContext('2d',{willReadFrequently:true});
          if(direct)src.drawImage(surface(layer.asset),0,0,w,h);
          d.prior=null;
        }
        const t=image.getContext('2d',{willReadFrequently:true});
        const s={...d.tip,size:Math.max(1,d.tip.size*scale),points:points.map(([x,y,p])=>[clamp(x*w/W0,0,w),clamp(y*h/H0,0,h),p])};
        const brush=strokeSpec(s,w,h,emptyBudget());
        previewPatch(t,d.dry,w,h,brush,d.prior);
        d.prior=brush.points;
        next=direct?withLayer(doc,{asset:{image,underpaint:layer.asset.underpaint}}):addLayer(doc,instance({image},'Preview'));
        const top=next.layers.at(-1);
        if(next.index===next.layers.length-1&&!top.mask&&!top.clip&&top.filter==='none'&&
           !toneKeys.some(k=>top[k]!==0)){
          // Static lower layers are independent of this gesture. Composite
          // them once, even when the document contains many large masks.
          const [width,height]=[canvas.width,canvas.height];
          if(!d.below){
            d.below=document.createElement('canvas');
            composite({...next,layers:next.layers.slice(0,-1)},d.below,width,height);
          }
          const ctx=canvas.getContext('2d');
          ctx.clearRect(0,0,width,height);ctx.drawImage(d.below,0,0);
          ctx.save();
          try{
            ctx.globalAlpha=top.opacity/100;ctx.globalCompositeOperation=top.blend;
            transform(ctx,W0,H0,next.s,width,height,top);
          }finally{ctx.restore()}
          return;
        }
      }
      previewDoc(next,canvas.width,canvas.height);
    }catch(error){d.noPreview=true;api.status(error.message)}
    finally{if(d.mask&&next)releaseMasks(next,doc)}
  }
  function startInk(e){
    if(pen||drag||e.button!==0||e.isPrimary===false)return;
    if(!isMask()&&active().alphaLock&&preset.value==='erase'){api.status('Unlock alpha before erasing pixels.');return}
    if(preset.value==='erase'&&!isMask()&&!paintable(active())){api.status('Select a visible paint layer to erase.');return}
    e.preventDefault();view.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    cancelAnimationFrame(raf);
    const rect=canvas.getBoundingClientRect(),tip=settings(),isPen=e.pointerType==='pen';
    const unit=dim()[0]/Math.max(1,rect.width)*(paintable(active())||isMask()?100/active().scale:1);
    pen={id:e.pointerId,tip,points:[],mask:isMask(),rect,isPen,curve:curve.value,
      feel:{...lineFeel(),unit,width:tip.size,seed:tip.seed,
        limit:Math.min(8191,Math.floor(108000000/(tip.size+3)**2))},
      taper:isPen||q('.jp-always-taper').checked?value('taper'):0};
    paintPoint(e);
  }
  function stopInk(e){
    if(!pen||e&&pen.id!==e.pointerId)return;
    const d=pen;
    if(e?.type==='pointerup')paintPoint(e,true);
    releasePreview(d);
    pen=null;cancelAnimationFrame(brushRaf);brushRaf=0;cursor.hidden=true;
    if(e?.type!=='pointerup'||!d.points.length){draw();return}
    try{
      const points=shapedPaint(d);
      if(d.mask)appendMask([{...d.tip,points}]);
      else paint({strokes:[{...d.tip,points}]});
    }catch(error){api.status(error.message);draw()}
  }
  canvas.onpointerleave=()=>{cursor.hidden=true};
  function hoverInk(e){
    if(e.pointerType==='touch')return;
    const rect=canvas.getBoundingClientRect(),k=rect.width/dim()[0]*(paintable(active())||isMask()?active().scale/100:1);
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
      const f=Math.min(1,k*(window.devicePixelRatio||1),(drag||last||rampPreview?1152:2048)/Math.max(w,h));
      try{
        const renderDoc=crop?{...doc,s:initial(w,h)}:rampPreview||doc;
        previewDoc(renderDoc,Math.max(1,Math.round(w*f)),Math.max(1,Math.round(h*f)));
        if(crop)showBox();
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
  const panel=q('.jp'),range=q('.jp-range');
  function toolsVisible(visible){
    const label=visible?'Hide tools':'Show tools';
    panel.classList.toggle('jp-canvas-only',!visible);
    aside.hidden=!visible;
    btn('tools').setAttribute('aria-expanded',String(visible));
    btn('tools').setAttribute('aria-label',label);
    btn('tools').title=label;
  }
  btn('tools').onclick=()=>{toolsVisible(aside.hidden);if(!aside.hidden)showActive()};
  function showTab(n){
    toolsVisible(true);
    if(pen)stopInk();
    page=n;
    if(page!==3)maskMode=showMask=false;
    if(n===3){before=false;pan=false;showTip()}
    brushState();
    all('.jp-page').forEach((el,i)=>{el.hidden=i!==n});
    all('[data-tab]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===n)));
    aside.scrollTop=0;
    if(!dead)sync();
  }
  all('[data-tab]').forEach((el,i)=>el.onclick=()=>showTab(i));
  btn('exportTab').onclick=()=>showTab(2);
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
        apply({index:i});
      };
      
      if(l.asset){
        const thumb=document.createElement('canvas');thumb.width=76;thumb.height=58;
        const im=l.asset.image,k=Math.min(76/im.width,58/im.height),w=im.width*k,h=im.height*k;
        const t=thumb.getContext('2d');
        if(l.asset.ramp){
          t.translate((76-w)/2,(58-h)/2);fillGradient(t,w,h,l.asset.ramp);
        }else if(!l.asset.blank)t.drawImage(surface(l.asset),(76-w)/2,(58-h)/2,w,h);
        select.append(thumb);
      }else{
        const ic=document.createElement('i');ic.innerHTML=icon('adjust');select.append(ic);
      }
      const label=document.createElement('span'),percent=document.createElement('small');
      label.textContent=l.label;percent.textContent=l.opacity+'%';
      select.append(label,percent);row.append(toggle);
      maskThumb(row,l,i);row.append(select);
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
    rampPreview=null;
    const ramp=l.asset?.ramp;
    rampHost.hidden=!ramp;
    if(ramp&&ramp!==displayedRamp)rampPanel?.set(ramp);
    displayedRamp=ramp;
    btn('undo').disabled=!undo.length||!!crop;btn('redo').disabled=!redo.length||!!crop;
    btn('compare').setAttribute('aria-pressed',String(before));
    for(const k of ['turn','flip','compare','crop','pan','move','autoSelect','tools','exportTab','zoom'])btn(k).disabled=!!crop;
    btn('move').setAttribute('aria-pressed',String(!pan&&!crop));
    btn('pan').setAttribute('aria-pressed',String(pan));
    frame.classList.toggle('jp-movable',!pan&&!crop&&!before&&!!l.asset&&shown(l));
    btn('autoSelect').setAttribute('aria-pressed',String(autoSelect&&!pan&&!crop&&!before&&page!==3));
    frame.classList.toggle('jp-auto',autoSelect&&!pan&&!crop&&!before&&page!==3);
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
    const caption=q('.jp-caption');
    caption.textContent=before?'Original':l.label;
    caption.title=doc.name+' · '+w+' × '+h+' px · '+caption.textContent;
    q('.jp-label').textContent=l.label+(shown(l)?'':' · hidden');
    q('.jp-geom').hidden=!l.asset;q('.jp-effect').hidden=!!l.asset;
    blend.disabled=!l.asset;blend.value=l.blend;filter.value=l.filter;rename.value=l.label;
    q('[data-k=strength]').disabled=l.filter==='none';
    btn('up').disabled=doc.index===doc.layers.length-1;btn('down').disabled=doc.index===0;
    btn('delete').disabled=l.asset===doc.base&&doc.layers.filter(o=>o.asset===doc.base).length===1;
    btn('delete').title=btn('delete').disabled?'Original retained for Before. Hide it instead.':'Delete layer';
    for(const id of ['duplicate','adjust','layer','addPaint','newPaint','gradient'])btn(id).disabled=doc.layers.length>=maxLayers;
    syncTargets();brushState();syncFolders();layerList();
    if(w!==previousWidth){size.value=w;previousWidth=w}updateSize();draw();
  }
  function display(k,v){return ['opacity','strength'].includes(k)?v+'%':(v>0?'+':'')+v}
  function remember(prev){
    api.changed?.();undo.push(prev);
    if(undo.length>70)undo.shift();
    // Never let discarded large sources accumulate across arbitrary add/delete cycles.
    const seen=new Set();let px=0,encoded=0;
    for(let i=undo.length-1;i>=0;i--){
      for(const {asset} of undo[i].layers){
        const source=rasterHistorySource(asset);
        if(!source||seen.has(source))continue;
        seen.add(source);px+=source.image.width*source.image.height;encoded+=source.url?.length||source.original?.length||0;
      }
      if(px>48000000||encoded>84000000){undo.splice(0,i+1);break}
    }
    redo=[];
  }
  function commit(next,prev=doc){
    next=identifyPhoto(repairClips(next));checkStack(next.layers);
    selectedFolder=null;
    if(next.index!==doc.index||next.layers.length!==doc.layers.length||doc.base!==next.base)maskMode=showMask=false;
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
      else if(k==='gradient'){
        if(!doc.layers[index].asset?.ramp)throw Error('Select a gradient fill layer first.');
        layer.asset=gradientSource(v,W(),H());
      }
      else if([...toneKeys,'opacity','blend','visible','angle','scale','x','y','strength','filter'].includes(k))layer[k]=v;
      else throw Error('Unknown photo adjustment.');
    }
    if('index' in patch)selectedFolder=null;
    if(index!==doc.index)maskMode=showMask=false;
    if(!Object.keys(args).length){doc={...doc,index};before=false;sync();showActive();return}
    const l=doc.layers[index];
    const next=withLayer(doc,checkLayer({...l,...layer},layer.asset||l.asset,W(),H()),index);
    next.s=validate({...doc.s,...global},W(),H());
    if('crop' in global||'turn' in global)resetView();
    commit(next);
  }
  function insert(l){
    commit(addLayer(doc,l));
  }
  function reorder(i,j){
    if(i===j||j<0||j>=doc.layers.length)return;
    commit(moveLayer(doc,i,j));
  }
  btn('up').onclick=()=>reorder(doc.index,doc.index+1);
  btn('down').onclick=()=>reorder(doc.index,doc.index-1);
  btn('duplicate').onclick=()=>insert({...active(),boardId:photoBoardId(),label:active().label.slice(0,235)+' copy'});
  btn('delete').onclick=()=>{
    if(btn('delete').disabled)return;
    const layers=doc.layers.slice();layers.splice(doc.index,1);
    commit({...doc,layers,index:Math.min(doc.index,layers.length-1)});
  };
  btn('adjust').onclick=()=>{insert(instance(null,'Adjustment '+(doc.layers.filter(l=>!l.asset).length+1)));showTab(1)};
  btn('gradient').onclick=()=>{
    try{
      layerOp('gradient');showTab(0);
      rampHost.scrollIntoView({block:'start',inline:'nearest'});
    }catch(e){api.status(e.message)}
  };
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
    selectedFolder=null;
    if(doc.index!==from.at(-1).index||doc.base!==from.at(-1).base)maskMode=showMask=false;
    if(pen)stopInk();releasePaint(doc,from.at(-1));to.push(doc);doc=from.pop();api.changed?.();previousWidth=0;before=false;drag=last=null;sync();showActive();
  }
  btn('undo').onclick=()=>history(undo,redo);btn('redo').onclick=()=>history(redo,undo);
  btn('compare').onclick=()=>{before=!before;sync()};
  btn('reset').onclick=()=>apply({...neutral(),filter:'none',strength:100});
  btn('turn').onclick=()=>apply({turn:(doc.s.turn+1)%4});
  btn('flip').onclick=()=>apply({flip:!doc.s.flip,turn:(4-doc.s.turn)%4});
  btn('move').onclick=()=>{pan=before=false;if(page===3)showTab(0);sync();view.focus({preventScroll:true})};
  btn('autoSelect').onclick=()=>{
    autoSelect=!(autoSelect&&!pan&&!before&&page!==3);
    pan=before=false;
    if(page!==0)showTab(0);else sync();
    api.status(autoSelect?'Tap to select a layer. Drag to move it.':'Move the selected layer. Hold Ctrl or ⌘ to pick another.');
    view.focus({preventScroll:true});
  };
  btn('pan').onclick=()=>{pan=!pan;sync()};
  function zoomBy(factor){
    zoom=clamp(zoom*factor,1,8);
    if(zoom<1.001)resetView();else if(page!==3&&!autoSelect)pan=true;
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
  // One scratch pixel allows both HTML images and paint canvases to be
  // tested without allocating a flattened copy of the entire document.
  let sampleContext;
  function readAlpha(asset,x,y){
    if(asset.ramp)return 1; // Gradient stops are opaque. layerAt handles masks and opacity.
    if(!sampleContext){
      const probe=document.createElement('canvas');probe.width=probe.height=1;
      sampleContext=probe.getContext('2d',{willReadFrequently:true});
    }
    sampleContext.clearRect(0,0,1,1);
    sampleContext.drawImage(surface(asset),x,y,1,1,0,0,1,1);
    return sampleContext.getImageData(0,0,1,1).data[3]/255;
  }
  canvas.onpointerdown=e=>{
    if(brushOn()){
      if(!isMask()&&(sampling||e.altKey)){sampleColor(e);return}
      startInk(e);return
    }
    if(e.button!==0||crop||drag||!pan&&before)return;
    const r=canvas.getBoundingClientRect(),[w,h]=dim();
    if(!pan&&autoSelect!==!!(e.ctrlKey||e.metaKey)){
      const [x,y,cw,ch]=doc.s.crop;
      const [u,v]=displacement(((e.clientX-r.left)/r.width-.5)*w,((e.clientY-r.top)/r.height-.5)*h);
      let index;
      try{index=layerAt(doc,x+cw/2+u,y+ch/2+v,readAlpha)}
      catch(error){api.status(error.message);return}
      if(index<0){api.status('No visible layer here.');return}
      const group=doc.layers[index].group;
      if(group?.collapsed)doc=changeGroup(doc,group.id,{collapsed:false});
      apply({index});
      api.status('Selected '+active().label+'.');
    }
    if(!pan&&(!shown(active())||!active().asset))return;
    view.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,prev:doc,x:e.clientX,y:e.clientY,kx:w/r.width,ky:h/r.height,panX,panY,pan,slop:e.pointerType==='touch'?6:1};
    frame.classList.add('jp-dragging');
  };
  canvas.onpointermove=e=>{
    if(brushOn()){
      if(!sampling)hoverInk(e);
      if(pen?.id===e.pointerId){
        const events=e.getCoalescedEvents?.();
        if(events)for(const sample of events)paintPoint(sample);
        paintPoint(e);
      }
      return;
    }
    if(!drag||drag.id!==e.pointerId||crop)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(drag.pan){panX=drag.panX+x;panY=drag.panY+y;position();return}
    if(drag.prev===doc&&Math.hypot(x,y)<drag.slop)return;
    doc=shift(drag.prev,x*drag.kx,y*drag.ky);
    for(const k of ['x','y'])q('[data-pos='+k+']').value=active()[k];
    draw();
  };
  function endDrag(e){
    if(pen){stopInk(e);return}
    if(!drag||drag.id!==e.pointerId||crop)return;
    const d=drag;drag=null;
    if(e.type==='pointercancel'){doc=d.prev;panX=d.panX;panY=d.panY}
    else if(d.prev!==doc&&!d.pan)remember(d.prev);
    sync();
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=endDrag;
  // Keep a two-finger gesture out of the document, even when the first
  // contact began moving a layer, previewing a brush stroke or sizing a crop.
  const resetPinch=api.mountPinch?.(view,()=>{
    if(pen)stopInk();
    if(drag&&crop){crop=drag.start;drag=null;showBox()}
    if(drag)endDrag({type:'pointercancel',pointerId:drag.id});
  },(factor,x,y,dx,dy)=>{
    if(crop||dead)return;
    const rect=view.getBoundingClientRect();
    const px=x-rect.left-rect.width/2,py=y-rect.top-rect.height/2;
    const previous=zoom,wasPanning=pan;
    zoom=clamp(zoom*factor,1,8);
    panX=px+dx-(px-panX)*zoom/previous;
    panY=py+dy-(py-panY)*zoom/previous;
    if(zoom<1.001)resetView();
    else if(page!==3&&!autoSelect)pan=true;
    if(wasPanning!==pan)sync();else draw();
  });
  function keys(e){
    if(e.isComposing||e.ctrlKey&&e.altKey||e.target.closest?.('dialog[open]')||document.querySelector('dialog[open]'))return;
    if(dead||root.hidden||root.inert||root.closest('[inert]')||e.defaultPrevented||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(pen){if(e.key==='Escape')stopInk();return}
    if(crop&&e.key==='Escape'){btn('cancel').click();return}
    if(crop||drag)return;
    if(aside.hidden&&e.key==='Escape'){e.preventDefault();toolsVisible(true);showActive();return}
    const cmd=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
    if(cmd&&(key==='z'||key==='y')){e.preventDefault();btn(key==='y'||e.shiftKey?'redo':'undo').click();return}
    if(cmd||e.altKey)return;
    if(sampling&&['escape','b','e'].includes(key)){
      setSampling(false);
      if(key==='escape'){e.preventDefault();return}
    }
    if(brushOn()&&!e.shiftKey&&/^[0-9]$/.test(key)){
      e.preventDefault();slider('opacity').value=(Number(key)||10)*10;showTip();return;
    }
    if(isMask()&&key==='x'){e.preventDefault();maskColor(!whiteMask);return}
    if(isMask()&&key==='escape'){e.preventDefault();btn('endMask').click();return}
    if(key==='b'||key==='e'){
      e.preventDefault();btn('brush').click();
      if((key==='e')!==(preset.value==='erase'))btn('eraser').click();return;
    }
    if(brushOn()&&(key==='['||key===']')){
      e.preventDefault();slider('size').value=Math.round(clamp(value('size')*(key==='['?.8:1.25)+(key==='['?-1:1),1,512));showTip();return;
    }
    if(!root.contains(e.target))return;
    if(key==='delete'&&page===0){e.preventDefault();btn('delete').click();return}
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
  btn('crop').onclick=()=>{toolsVisible(true);before=false;resetView();crop=doc.s.crop.slice();aside.scrollTop=0;sync();showBox()};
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
    if(pen)stopInk();releasePaint(doc,next);previousWidth=0;doc=identifyPhoto(next);selectedFolder=null;before=false;drag=last=crop=null;undo=[];redo=[];resetView();showTab(0);sync();showActive();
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
  function boardList(){
    const items=[];
    const selected=active().group?.boardId===selectedFolder?selectedFolder:active().boardId;
    const add=(item,kind)=>items.push({id:item.boardId,name:item.label,kind,selected:item.boardId===selected});
    for(let i=doc.layers.length-1;i>=0;i--){
      const l=doc.layers[i];
      if(l.group&&l.group.id!==doc.layers[i+1]?.group?.id)add(l.group,'group');
      add(l,'layer');
    }
    return items;
  }
  async function boardPreview(id){
    const layers=photoBoardLayers(doc,id);
    const [w,h]=dim(),k=Math.min(1,900/Math.max(w,h));
    const out=document.createElement('canvas');
    try{
      composite({...doc,layers},out,Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)));
      return out.toDataURL('image/webp',.92);
    }finally{out.width=out.height=0}
  }
  function boardSelect(id){
    if(dead||crop||drag||pen)throw Error('Finish the current edit first.');
    const {hi,group}=photoBoardSource(doc,id),item=doc.layers[hi];
    if(item.group?.collapsed)doc=changeGroup(doc,item.group.id,{collapsed:false});
    doc={...doc,index:hi};selectedFolder=group?id:null;
    maskMode=showMask=before=false;
    showTab(0);showActive();
    rows.querySelector(group?'[data-current]':'[data-selected]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  showTab(0);sync();
  return {
    boardList,boardPreview,boardSelect,
    importFiles,apply,paint,appendMask,layerOp,newCanvas,shortcutsReady(){return !pen&&!drag&&!crop&&!dead},suspend(){resetPinch?.();if(pen)stopInk()},
    async save(){return serialize(doc)},
    async load(data){
      const ticket=++serial;
      const next=await deserialize(data,()=>!dead&&ticket===serial);
      if(next&&!dead&&ticket===serial)install(next);
    },
    destroy(){dead=true;cancelAnimationFrame(brushRaf);cancelAnimationFrame(swatchRaf);releasePaint(doc);releasePreview(pen);pen=null;serial++;observer.disconnect();cancelAnimationFrame(raf);document.removeEventListener('keydown',keys);root.replaceChildren();doc=last=drag=null;undo=[];redo=[]}
  };
}
export const photo={id:'photo',label:'Photo',formats:'Open one photo · + Image adds a layer · PNG, JPEG, WebP, AVIF, BMP, GIF still, HEIC/HEIF where supported',mount};
export const deserializePhoto=deserialize, compositePhoto=composite, releasePhoto=releasePaint;
