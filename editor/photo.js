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
function checkLayer(o,asset,W,H){
  if(!isObject(o)||typeof o.label!=='string'||!o.label.trim()||o.label.length>240||typeof o.visible!=='boolean'||
    !within(o.opacity,0,100)||!mixes.includes(o.blend)||!within(o.angle,-180,180)||!within(o.scale,1,500)||
    !within(o.x,-W*2,W*2)||!within(o.y,-H*2,H*2)||typeof o.filter!=='string'||!Object.hasOwn(looks,o.filter)||
    !within(o.strength,0,100)||!asset&&(o.blend!=='source-over'||o.angle!==0||o.scale!==100||o.x!==0||o.y!==0))throw Error('Invalid photo layer.');
  const out=instance(asset,o.label);
  for(const key of Object.keys(out))if(key!=='asset')out[key]=o[key];
  for(const k of toneKeys)if(!within(out[k],-controls[k][1],controls[k][1]))throw Error('Invalid photo adjustment.');
  return out;
}
function checkStack(layers){
  if(layers.length>maxLayers)throw Error('Use up to 24 photo layers.');
  let pixels=0,bytes=0;
  for(const a of new Set(layers.map(l=>l.asset)))if(a){
    pixels+=a.image.width*a.image.height;
    bytes+=a.original?.length||0;
  }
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
  const img=l.asset.image, fit=Math.min(W/img.width,H/img.height)*l.scale/100;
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
  if((originalOnly||layers.length===1&&single.visible&&single.opacity===100&&single.x===0&&single.y===0&&single.angle===0&&single.scale===100&&single.filter==='none'&&single.blend==='source-over')&&
      height===Math.max(1,Math.round(width*ratio))){
    render(base.image,{...s,...single},out,width,originalOnly,white);return;
  }
  out.width=width;out.height=height;
  const ctx=out.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('No canvas available. Try reducing the output size.');
  let temp;
  try{
    for(const l of originalOnly?[instance(base,'Original')]:layers){
      if(!l.visible||l.opacity===0)continue;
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
    return {...layer,source:asset?assets.indexOf(asset):null};
  });
  // Keep original/state as the v1 entry point. Canonical color values live
  // with the original layer and are mirrored here for single-photo clients.
  const first=layers.find(l=>l.asset===base),state={...s,crop:s.crop.slice()};
  for(const key of toneKeys)state[key]=first[key];
  return {version:1,name,original:base.original,state,layers:stack,index,sources:assets.slice(1).map(a=>a.original)};
}
async function deserialize(data,current){
  if(data?.version!==1||typeof data.name!=='string'||!data.state)throw Error('Invalid photo project.');
  const raw=data.layers,urls=data.sources;
  if(raw!==undefined){
    if(!Array.isArray(raw)||raw.length<1||raw.length>maxLayers||!Array.isArray(urls)||urls.length>=raw.length||
      !urls.every(url=>typeof url==='string')||!Number.isInteger(data.index)||!within(data.index,0,raw.length-1)||
      !raw.every(o=>isObject(o)&&(o.source===null||Number.isInteger(o.source)&&within(o.source,0,urls.length)))||
      Array.from({length:urls.length+1},(_,i)=>i).some(i=>!raw.some(o=>o.source===i))||
      urls.reduce((n,u)=>n+u.length,data.original?.length||0)>maxLength)throw Error('Invalid photo layer stack.');
  }else if(urls!==undefined||data.index!==undefined)throw Error('Missing photo layer stack.');
  const base={original:data.original,image:data.original===null?sample():await decode(data.original)};
  if(!current())return;
  const W=base.image.width,H=base.image.height;
  const out=fresh(base,data.name.slice(0,240),validate(data.state,W,H));
  if(raw===undefined)return out;
  const assets=[base];
  let pixels=W*H;
  for(const original of urls){
    const image=await decode(original);
    if(!current())return;
    if((pixels+=image.width*image.height)>maxPixels)throw Error('Photo stack exceeds 36 MP.');
    assets.push({image,original});
  }
  out.layers=raw.map(o=>checkLayer(o,o.source===null?null:assets[o.source],W,H));
  out.index=data.index;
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
@media(prefers-reduced-motion:reduce){.jp button{transition:none}}
`;
const paths={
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
const template='<style>'+css+photoCss+'</style><div class="jp">'+
  '<div class="jp-main"><div class="jp-bar">'+
  '<button data-b="pick" title="Replace the current photo document">Open photo</button><input hidden type="file" accept="'+types+'">'+
  action('undo','Undo')+action('redo','Redo')+'<span class="jp-split"></span>'+
  action('move','Move selected layer')+'<button data-b="pan">Pan</button>'+action('crop','Crop')+action('turn','Rotate canvas 90°')+action('flip','Flip canvas')+
  action('compare','Before')+'<button class="jp-primary" data-b="exportTab">Export</button></div>'+
  '<div class="jp-view" tabindex="0" aria-label="Photo canvas. Use arrow keys to nudge a selected image; hold Shift to move ten pixels.">'+
  '<div class="jp-frame"><canvas aria-label="Edited photo"></canvas><div hidden class="jp-box"><div class="jp-grip"></div></div></div></div>'+
  '<div class="jp-foot"><div class="jp-caption"></div>'+action('zoomOut','Zoom out')+'<button data-b="zoom" title="Fit canvas"></button>'+action('zoomIn','Zoom in')+'</div></div>'+
  '<aside><div class="jp-cropping" hidden><div class="jp-line"><b>Crop canvas</b><button data-b="full">Full image</button></div>'+
  '<p>Drag the crop or pull its corner. Coordinates are before rotation and flip.</p>'+
  '<div class="jp-crop-fields">'+['Left','Top','Width','Height'].map((s,i)=>'<label>'+s+'<input type="number" data-c="'+i+'"></label>').join('')+'</div>'+
  '<button data-b="cancel">Cancel</button> <button data-b="commit" class="jp-primary">Apply crop</button></div>'+
  '<div class="jp-adjust"><div class="jp-tabs">'+['Layers','Adjust','Export'].map((t,i)=>'<button data-tab="'+i+'">'+t+'</button>').join('')+'</div>'+
  '<div class="jp-page"><div class="jp-controls"><button data-b="layer">+ Image</button><input class="jp-layerpick" hidden type="file" accept="'+types+'"><button data-b="adjust">+ Adjustment</button></div>'+
  '<div class="jp-rows" aria-label="Layers, top first"></div><div class="jp-stacks">'+action('up','Move layer up')+action('down','Move layer down')+'<button data-b="duplicate">Duplicate</button>'+action('delete','Delete layer')+'</div>'+
  '<section><input class="jp-rename" aria-label="Layer name" maxlength="240" type="text">'+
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
  '<small class="jp-sublabel">Exports a flat image of visible layers. Use Save for the editable project, including hidden layers and original images.</small></div></div></aside></div>';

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
      if(dead||!view.clientWidth||!view.clientHeight)return;
      const [w,h]=crop?[W(),H()]:dim();
      const k=position();
      const f=Math.min(1,k*(window.devicePixelRatio||1),(drag||last?1152:2048)/Math.max(w,h));
      try{
        const renderDoc=crop?{...doc,s:initial(w,h)}:doc;
        composite(renderDoc,canvas,Math.max(1,Math.round(w*f)),Math.max(1,Math.round(h*f)),before);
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
  function showTab(n){
    page=n;
    all('.jp-page').forEach((el,i)=>{el.hidden=i!==n});
    all('[data-tab]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===n)));
    aside.scrollTop=0;
  }
  all('[data-tab]').forEach((el,i)=>el.onclick=()=>showTab(i));
  btn('exportTab').onclick=()=>showTab(2);
  function layerList(){
    const frag=document.createDocumentFragment();
    for(let i=doc.layers.length-1;i>=0;i--){
      const l=doc.layers[i],row=document.createElement('div'),toggle=document.createElement('button'),select=document.createElement('button');
      row.className='jp-row';row.draggable=true;row.dataset.i=i;
      row.toggleAttribute('data-selected',doc.index===i);
      toggle.title=(l.visible?'Hide ':'Show ')+l.label;toggle.setAttribute('aria-label',toggle.title);
      toggle.innerHTML=icon(l.visible?'show':'hide');
      toggle.onclick=()=>apply({index:i,visible:!l.visible});
      select.setAttribute('aria-pressed',String(doc.index===i));
      select.title='Select '+l.label;
      select.onclick=()=>apply({index:i});
      
      if(l.asset){
        const thumb=document.createElement('canvas');thumb.width=76;thumb.height=58;
        const im=l.asset.image,k=Math.min(76/im.width,58/im.height),w=im.width*k,h=im.height*k;
        thumb.getContext('2d').drawImage(im,(76-w)/2,(58-h)/2,w,h);select.append(thumb);
      }else{
        const ic=document.createElement('i');ic.innerHTML=icon('adjust');select.append(ic);
      }
      const label=document.createElement('span'),percent=document.createElement('small');
      label.textContent=l.label;percent.textContent=l.opacity+'%';
      select.append(label,percent);row.append(toggle,select);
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
    const row=rows.querySelector('[data-selected]'),r=row?.getBoundingClientRect(),p=rows.getBoundingClientRect();
    if(r)rows.scrollTop+=Math.min(0,r.top-p.top)+Math.max(0,r.bottom-p.bottom);
  }
  function sync(){
    const [w,h]=dim(),l=active();
    btn('undo').disabled=!undo.length||!!crop;btn('redo').disabled=!redo.length||!!crop;
    btn('compare').setAttribute('aria-pressed',String(before));
    for(const k of ['turn','flip','compare','crop','pan','move','exportTab','zoom'])btn(k).disabled=!!crop;
    btn('move').setAttribute('aria-pressed',String(!pan&&!crop));
    btn('pan').setAttribute('aria-pressed',String(pan));
    frame.classList.toggle('jp-movable',!pan&&!crop&&!before&&!!l.asset&&l.visible);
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
    q('.jp-label').textContent=l.label+(l.visible?'':' · hidden');
    q('.jp-geom').hidden=!l.asset;q('.jp-effect').hidden=!!l.asset;
    blend.disabled=!l.asset;blend.value=l.blend;filter.value=l.filter;rename.value=l.label;
    q('[data-k=strength]').disabled=l.filter==='none';
    btn('up').disabled=doc.index===doc.layers.length-1;btn('down').disabled=doc.index===0;
    btn('delete').disabled=l.asset===doc.base&&doc.layers.filter(o=>o.asset===doc.base).length===1;
    btn('delete').title=btn('delete').disabled?'Original retained for Before. Hide it instead.':'Delete layer';
    for(const id of ['duplicate','adjust','layer'])btn(id).disabled=doc.layers.length>=maxLayers;
    layerList();
    if(w!==previousWidth){size.value=w;previousWidth=w}updateSize();draw();
  }
  function display(k,v){return ['opacity','strength'].includes(k)?v+'%':(v>0?'+':'')+v}
  function remember(prev){
    undo.push(prev);
    if(undo.length>70)undo.shift();
    // Never let discarded large sources accumulate across arbitrary add/delete cycles.
    const seen=new Set();let px=0,encoded=0;
    for(let i=undo.length-1;i>=0;i--){
      for(const {asset} of undo[i].layers)if(asset&&!seen.has(asset)){
        seen.add(asset);px+=asset.image.width*asset.image.height;encoded+=asset.original?.length||0;
      }
      if(px>48000000||encoded>84000000){undo.splice(0,i+1);break}
    }
    redo=[];
  }
  function commit(next,prev=doc){
    checkStack(next.layers);
    remember(prev);doc=next;before=false;drag=last=crop=null;sync();showActive();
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
    if(!Object.keys(args).length){doc={...doc,index};before=false;sync();showActive();return}
    const l=doc.layers[index];
    const next=withLayer(doc,checkLayer({...l,...layer},l.asset,W(),H()),index);
    next.s=validate({...doc.s,...global},W(),H());
    if('crop' in global||'turn' in global)resetView();
    commit(next);
  }
  function insert(l){
    const layers=doc.layers.slice(),index=doc.index+1;
    layers.splice(index,0,l);commit({...doc,layers,index});
  }
  function reorder(i,j){
    if(i===j||j<0||j>=doc.layers.length)return;
    const layers=doc.layers.slice();layers.splice(j,0,layers.splice(i,1)[0]);commit({...doc,layers,index:j});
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
      if(k==='opacity')q('.jp-row[data-selected] small').textContent=i.value+'%';
      draw();
    };
    i.onchange=()=>{if(last)remember(last);last=null;sync()};
    i.ondblclick=()=>apply({[k]:['opacity','strength'].includes(k)?100:0});
  }
  function history(from,to){
    if(!from.length||crop)return;
    to.push(doc);doc=from.pop();before=false;drag=last=null;sync();showActive();
  }
  btn('undo').onclick=()=>history(undo,redo);btn('redo').onclick=()=>history(redo,undo);
  btn('compare').onclick=()=>{before=!before;sync()};
  btn('reset').onclick=()=>apply({...neutral(),filter:'none',strength:100});
  btn('turn').onclick=()=>apply({turn:(doc.s.turn+1)%4});
  btn('flip').onclick=()=>apply({flip:!doc.s.flip,turn:(4-doc.s.turn)%4});
  btn('move').onclick=()=>{pan=before=false;sync();view.focus({preventScroll:true})};
  btn('pan').onclick=()=>{pan=!pan;sync()};
  function zoomBy(factor){
    zoom=clamp(zoom*factor,1,8);
    if(zoom<1.001)resetView();else pan=true;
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
    if(e.button!==0||crop||drag||(!pan&&(!active().visible||!active().asset||before)))return;
    view.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    const r=canvas.getBoundingClientRect(),[w,h]=dim();
    drag={id:e.pointerId,prev:doc,x:e.clientX,y:e.clientY,kx:w/r.width,ky:h/r.height,panX,panY,pan};
    frame.classList.add('jp-dragging');
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId||crop)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(drag.pan){panX=drag.panX+x;panY=drag.panY+y;position();return}
    doc=shift(drag.prev,x*drag.kx,y*drag.ky);
    for(const k of ['x','y'])q('[data-pos='+k+']').value=active()[k];
    draw();
  };
  function endDrag(e){
    if(!drag||drag.id!==e.pointerId||crop)return;
    const d=drag;drag=null;
    if(e.type==='pointercancel'){doc=d.prev;panX=d.panX;panY=d.panY}
    else if(d.prev!==doc&&!d.pan)remember(d.prev);
    sync();
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=endDrag;
  function keys(e){
    if(dead||root.hidden||root.inert||root.closest('[inert]')||e.defaultPrevented||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(crop&&e.key==='Escape'){btn('cancel').click();return}
    if(crop||drag)return;
    const cmd=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
    if(cmd&&(key==='z'||key==='y')){e.preventDefault();btn(key==='y'||e.shiftKey?'redo':'undo').click();return}
    if(cmd||e.altKey||!root.contains(e.target))return;
    if(key==='delete'&&page===0){e.preventDefault();btn('delete').click();return}
    const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(dir&&active().asset&&active().visible&&!before&&e.target===view){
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
    previousWidth=0;doc=next;before=false;drag=last=crop=null;undo=[];redo=[];resetView();showTab(0);sync();showActive();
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
    importFiles,apply,
    async save(){return serialize(doc)},
    async load(data){
      const ticket=++serial;
      const next=await deserialize(data,()=>!dead&&ticket===serial);
      if(next&&!dead&&ticket===serial)install(next);
    },
    destroy(){dead=true;serial++;observer.disconnect();cancelAnimationFrame(raf);document.removeEventListener('keydown',keys);root.replaceChildren();doc=last=drag=null;undo=[];redo=[]}
  };
}
export const photo={id:'photo',label:'Photo',formats:'Open one photo · + Image adds a layer · PNG, JPEG, WebP, AVIF, BMP, GIF still, HEIC/HEIF where supported',mount};

