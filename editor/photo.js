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

function slider(k,[label,max,step=1]){
  return '<label><span>'+label+'</span><output></output><input type="range" aria-label="'+label+'" min="-'+max+'" max="'+max+'" step="'+step+'" data-k="'+k+'"></label>';
}
const template='<style>'+css+'</style><div class="jp">'+
  '<div class="jp-main"><div class="jp-bar">'+
  '<button data-b="pick" class="jp-primary">Open photo</button><input hidden type="file" accept="'+types+'">'+
  '<button data-b="undo" title="Undo last edit">Undo</button><button data-b="redo">Redo</button>'+
  '<button data-b="compare" aria-pressed="false">Before</button>'+
  '<button data-b="crop">Crop</button><button data-b="turn" title="Rotate clockwise">Rotate 90°</button><button data-b="flip">Flip</button></div>'+
  '<div class="jp-view"><div class="jp-frame"><canvas aria-label="Edited photo"></canvas><div hidden class="jp-box"><div class="jp-grip"></div></div></div></div>'+
  '<div class="jp-caption"></div></div>'+
  '<aside><div class="jp-cropping" hidden><div class="jp-line"><b>Crop original</b><button data-b="full">Full image</button></div>'+
  '<p>Drag to move the crop. Pull the corner to resize, or enter pixels.</p>'+
  '<div class="jp-crop-fields">'+['Left','Top','Width','Height'].map((s,i)=>'<label>'+s+'<input type="number" data-c="'+i+'"></label>').join('')+'</div>'+
  '<button data-b="cancel">Cancel</button> <button data-b="commit" class="jp-primary">Apply crop</button></div>'+
  '<div class="jp-adjust"><div class="jp-line"><b>Adjust</b><button data-b="reset">Reset all</button></div>'+
  '<section class="jp-sliders">'+Object.entries(controls).map(([k,s])=>slider(k,s)).join('')+'</section>'+
  '<section><div class="jp-line"><b>Export</b><select aria-label="Image format"><option>PNG</option><option>JPEG</option><option>WebP</option></select></div>'+
  '<label class="jp-line">Width (px)<input class="jp-size" type="number" min="1"><output class="jp-height"></output></label>'+
  '<label hidden class="jp-quality">Quality<output>92%</output><input type="range" min="1" max="100" value="92"></label>'+
  '<button class="jp-primary jp-wide" data-b="export">Export PNG</button><small hidden class="jp-matte">Transparency will become white.</small></section></div></aside></div>';

function mount(root,api){
  root.innerHTML=template;
  const q=selector=>root.querySelector(selector),all=selector=>Array.from(root.querySelectorAll(selector));
  const btn=name=>q('[data-b="'+name+'"]');
  const view=q('.jp-view'), frame=q('.jp-frame'), canvas=q('canvas'),box=q('.jp-box');
  const pick=q('[type=file]'),fmt=q('select'),quality=q('.jp-quality input'),size=q('.jp-size');
  let src=sample(), original=null, name='Sierra · Sample', s=initial(src.width,src.height);
  let undo=[],redo=[],drag=null,crop=null,before=false,last=null,raf=0,serial=0,dead=false;
  const dim=()=>s.turn%2?[s.crop[3],s.crop[2]]:s.crop.slice(2);
  function draw(){
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{
      if(dead||!view.clientWidth||!view.clientHeight)return;
      const [w,h]=crop?[src.width,src.height]:dim();
      const scale=Math.min(Math.max(1,view.clientWidth-32)/w,Math.max(1,view.clientHeight-32)/h);
      frame.style.width=w*scale+'px';frame.style.height=h*scale+'px';
      const factor=Math.min(1,scale*(window.devicePixelRatio||1),1350/Math.max(w,h));
      render(src,crop?initial(w,h):s,canvas,Math.max(1,Math.round(w*factor)),before);
      if(crop)showBox();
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
  let previousWidth=0;
  function sync(){
    const [w,h]=dim();
    btn('undo').disabled=!undo.length||!!crop;
    btn('redo').disabled=!redo.length||!!crop;
    btn('compare').setAttribute('aria-pressed',String(before));
    for(const k of ['turn','flip','compare','crop'])btn(k).disabled=!!crop;
    q('.jp-cropping').hidden=box.hidden=!crop;
    q('.jp-adjust').hidden=!!crop;
    for(const i of all('[data-k]')){
      const v=s[i.dataset.k];i.value=v;i.previousElementSibling.textContent=(v>0?'+':'')+v;
    }
    frame.style.overflow=crop?'hidden':'visible';
    q('.jp-caption').textContent=name+'   /   '+w+' × '+h+' px'+(before?'   /   Original color':'');
    if(w!==previousWidth){size.value=w;previousWidth=w}updateSize();draw();
  }
  function remember(prev){
    undo.push(prev);if(undo.length>100)undo.shift();redo=[];
  }
  function apply(patch){
    if(dead)throw Error("Photo editor no longer active.");
    if(!patch||typeof patch!=='object'||Object.keys(patch).some(k=>!Object.hasOwn(s,k)))throw Error('Unknown photo adjustment.');
    const next=validate({...s,...patch},src.width,src.height);
    remember(s);s=next;crop=drag=last=null;before=false;sync();
  }
  for(const i of all('[data-k]')){
    i.oninput=()=>{
      if(!last)last=s;
      s={...s,[i.dataset.k]:+i.value};
      before=false;
      btn('compare').setAttribute('aria-pressed','false');
      const v=+i.value;i.previousElementSibling.textContent=(v>0?'+':'')+v;
      draw();
    };
    i.onchange=()=>{if(last)remember(last);last=null;sync()};
    i.ondblclick=()=>apply({[i.dataset.k]:0});
  }
  btn('undo').onclick=()=>{if(undo.length){redo.push(s);s=undo.pop();before=false;sync()}};
  btn('redo').onclick=()=>{if(redo.length){undo.push(s);s=redo.pop();before=false;sync()}};
  btn('compare').onclick=()=>{before=!before;sync()};
  btn('reset').onclick=()=>apply(initial(src.width,src.height));
  btn('turn').onclick=()=>apply({turn:(s.turn+1)%4});
  btn('flip').onclick=()=>apply({flip:!s.flip,turn:(4-s.turn)%4});

  function showBox(){
    if(!crop)return;
    const [x,y,w,h]=crop,W=src.width,H=src.height;
    Object.assign(box.style,{left:100*x/W+'%',top:100*y/H+'%',width:100*w/W+'%',height:100*h/H+'%'});
    all('[data-c]').forEach((el,i)=>{
      el.value=crop[i];el.min=+(i>=2);el.max=[W-w,H-h,W-x,H-y][i];
    });
  }
  for(const el of all('[data-c]'))el.onchange=()=>{
    crop[+el.dataset.c]=clamp(Math.round(+el.value),+el.min,+el.max);showBox();
  };
  btn('crop').onclick=()=>{before=false;crop=s.crop.slice();sync();showBox()};
  btn('cancel').onclick=()=>{crop=drag=null;sync()};
  btn('full').onclick=()=>{crop=initial(src.width,src.height).crop;showBox()};
  btn('commit').onclick=()=>apply({crop});
  box.onpointerdown=e=>{
    if(!crop||drag)return;
    box.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,resize:e.target!==box,start:crop.slice()};
  };
  box.onpointermove=e=>{
    if(!crop||!drag||e.pointerId!==drag.id)return;
    const [x,y,w,h]=drag.start,W=src.width,H=src.height;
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
    const ext=fmt.value.toLowerCase(),mime='image/'+ext,base=name.replace(/\.[^.]+$/,'').replace(/[^\w -]/g,'_').slice(0,80);
    const out=document.createElement('canvas');
    try{
      size.onchange();
      render(src,s,out,+size.value,false,ext==='jpeg');
      const blob=await new Promise(res=>out.toBlob(res,mime,+quality.value/100));
      if(dead)return;
      if(!blob||blob.type!==mime)throw Error('Could not encode this format. Try PNG or reduce width.');
      await api.download(blob,(base||'photo')+'-edit.'+(ext==='jpeg'?'jpg':ext));
      api.status('Exported '+out.width+' × '+out.height+' '+ext.toUpperCase());
    }catch(error){api.status(error.message)}
    finally{button.disabled=false;out.width=out.height=0}
  };
  async function replace(url,filename,state,ticket){
    if(dead||ticket!==serial)return;
    const next=url===null?sample():await decode(url);
    if(ticket!==serial||dead)return;
    const nextState=state===undefined?initial(next.width,next.height):validate(state,next.width,next.height);
    previousWidth=0;src=next;original=url;name=url===null?'Sierra · Sample':filename.slice(0,240);
    s=nextState;before=false;drag=last=crop=null;undo=[];redo=[];sync();
  }
  async function importFiles(files){
    if(files.length!==1)throw Error('Photo opens one image at a time.');
    const ticket=++serial,file=files[0];
    await replace(await read(file),file.name,undefined,ticket);
    if(ticket===serial&&!dead)api.status('Photo opened. Animated formats use a still frame.');
  }
  btn('pick').onclick=()=>pick.click();
  pick.onchange=async()=>{
    try{if(pick.files.length)await importFiles(pick.files)}catch(e){api.status(e.message)}
    finally{pick.value=''}
  };
  sync();
  return {
    importFiles,apply,
    async save(){return {version:1,name,original,state:{...s,crop:s.crop.slice()}}},
    async load(data){
      if(data?.version!==1||typeof data.name!=='string'||!data.state)throw Error('Invalid photo project.');
      await replace(data.original,data.name,data.state,++serial);
    },
    destroy(){dead=true;serial++;observer.disconnect();cancelAnimationFrame(raf);root.replaceChildren();src=original=null}
  };
}
export const photo={id:'photo',label:'Photo',formats:'PNG, JPEG, WebP, AVIF, BMP, GIF still, HEIC/HEIF where supported',mount};
