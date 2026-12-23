// SPDX-License-Identifier: MIT
import {unlockPage} from '../editor/unlock.js?v=studio-history-1';

const endpoint='https://parallax-review-barton.justchilldudeitsgood.chatgpt.site/live';
const el=id=>document.getElementById(id);
const stage=el('stage');
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

async function unlock(){
  // Read just the encrypted starter. Never mount, run or copy the studio UI.
  const response=await fetch('/editor/parallax.html',{cache:'no-store',credentials:'omit',redirect:'error'});
  if(!response.ok)throw Error();
  const encoded=/<script id="je-starter" type="application\/octet-stream">\s*([A-Za-z0-9+/]+=*)\s*<\/script>/.exec(await response.text());
  if(!encoded)throw Error();
  const holder=el('je-starter');
  holder.textContent=encoded[1];
  const ready=unlockPage('Parallax');
  holder.remove();
  el('je-gate').querySelector('[role="status"]').textContent=window.crypto?.subtle?'':'Use HTTPS to open this review.';
  return ready;
}

// Fullscreen API support varies on iOS and in embedded browsers. Start with
// an edge-to-edge layout and keep it in place if the browser declines.
function presentation(){
  const root=el('review'),button=el('full');
  const isFull=()=>root.hasAttribute('data-full');
  const native=()=>document.fullscreenElement||document.webkitFullscreenElement;
  let entered=false;
  function quiet(hide){
    root.toggleAttribute('data-quiet',hide);
  }
  function set(active){
    quiet(false);
    root.toggleAttribute('data-full',active);
    button.title=active?'Exit full screen (Esc)':'Full screen (F)';
    button.setAttribute('aria-label',active?'Exit full screen':'Enter full screen');
    button.setAttribute('aria-keyshortcuts',active?'Escape F':'F');
  }
  async function exit(){
    set(false);
    if(native()===root){
      try{await (document.exitFullscreen||document.webkitExitFullscreen)?.call(document)}
      catch{if(native()===root)set(true)}
    }
  }
  async function toggle(){
    if(isFull())return exit();
    set(true);
    const request=root.requestFullscreen||root.webkitRequestFullscreen;
    try{await request?.call(root)}
    catch{ /* Remain in the full-window layout. */ }
  }
  function update(){
    if(native()===root){
      entered=true;
      if(!isFull())exit();
    }else if(entered){entered=false;set(false)}
  }
  document.addEventListener('fullscreenchange',update);
  document.addEventListener('webkitfullscreenchange',update);
  button.onclick=toggle;
  return {
    tap:()=>quiet(!root.hasAttribute('data-quiet')),
    toggle,
    reveal:()=>quiet(false),
    escape(){
      if(isFull()){exit();return true}
      if(root.hasAttribute('data-quiet')){quiet(false);return true}
      return false;
    }
  };
}

function viewer(){
  const mode=presentation(),sheet=el('sheet'),root=el('review');
  // Windows between the rules on this project's locked 1800 × 1490 grid.
  // A resized or replacement board keeps free pan/zoom without crop presets.
  const cells=Array.from({length:14},(_,i)=>i<12?
    [80+550*(i%3),146+255*Math.floor(i/3),540,248]:
    [80+(i-12)*820,1166,815,282]);
  let current=-1,swipe=null,source,view,incoming;
  const grid=()=>view?.[2]===1800&&view[3]===1490;
  function crop(){
    if(!grid())current=-1;
    root.toggleAttribute('data-detail',current!==-1);
    el('concepts').hidden=current===-1;
    el('count').textContent=current===-1?'':(current+1)+' / 14';
    image.alt=current===-1?'Parallax logo concepts':'Parallax logo '+(current+1)+' of 14';
  }
  function choose(i){
    if(!image||!grid())return;
    cancelTap();current=i;scale=1;x=y=baseWidth=baseHeight=0;
    crop();paint();
  }
  const step=offset=>choose((current+offset+cells.length)%cells.length);
  el('previous').onclick=()=>step(-1);
  el('next').onclick=()=>step(1);
  el('overview').onclick=()=>choose(-1);
  el('browse').onclick=()=>choose(0);
  function at(point){
    if(!grid()||current!==-1||scale!==1||root.hasAttribute('data-quiet'))return -1;
    const px=(point.x/baseWidth+.5)*view[2],py=(point.y/baseHeight+.5)*view[3];
    return cells.findIndex(([a,b,w,h])=>px>=a&&px<=a+w&&py>=b&&py<=b+h);
  }
  let image,scale=1,x=0,y=0,baseWidth=0,baseHeight=0;
  const pointers=new Map();
  let tapStart,priorTap,tapTimer,doubleAt=-Infinity;
  // Once the drawing exceeds two screens, keep a movable window of three
  // half-screen strips. Most pan events only reposition the existing window.
  function windowAxis(offset,length,available){
    if(length<=available*2)return [0,1];
    const strips=Math.floor(2*length/available);
    const first=clamp(Math.floor(-offset*strips/length),0,strips-3);
    return [first/strips,3/strips];
  }
  // A fragment change can take WebKit a frame to decode. Keep the previous
  // image intact until the newest requested window is ready to replace it.
  function drawWindow(src,rect){
    if(src===image.src){
      incoming=null;
      Object.assign(sheet.style,rect);
      return;
    }
    if(scale===1)Object.assign(sheet.style,rect);
    if(incoming?.src===src)return;
    const next=incoming=new Image();
    next.draggable=false;
    next.src=src;
    next.decode().then(()=>{
      if(incoming!==next)return;
      next.alt=image.alt;
      image.replaceWith(next);image=next;
      paint();
    },()=>{if(incoming===next)incoming=null});
  }
  function paint(){
    if(!image)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    const [left,top,width,height]=cells[current]||[0,0,view[2],view[3]];
    const fit=Math.min(w/width,h/height);
    const nextWidth=width*fit,nextHeight=height*fit;
    // Preserve the point being inspected when the phone rotates.
    if(baseWidth&&baseHeight){
      x*=nextWidth/baseWidth;y*=nextHeight/baseHeight;
    }
    baseWidth=nextWidth;baseHeight=nextHeight;
    const mx=Math.max(0,(baseWidth*scale-w)/2),my=Math.max(0,(baseHeight*scale-h)/2);
    x=clamp(x,-mx,mx);y=clamp(y,-my,my);
    // Ask the SVG renderer for just this region, keeping the artwork in
    // image mode. Explicit CSS dimensions let the browser paint at device
    // resolution throughout a pinch, without upscaling a composited layer.
    const sw=baseWidth*scale,sh=baseHeight*scale;
    const sx=(w-sw)/2+x,sy=(h-sh)/2+y;
    const [u,du]=windowAxis(sx,sw,w),[v,dv]=windowAxis(sy,sh,h);
    const region=[view[0]+left+u*width,view[1]+top+v*height,du*width,dv*height];
    const src=current===-1&&du===1&&dv===1?source:source+'#svgView(viewBox('+region.join(',')+'))';
    drawWindow(src,{
      left:sx+sw*u+'px',top:sy+sh*v+'px',width:sw*du+'px',height:sh*dv+'px'
    });
    stage.toggleAttribute('data-zoomed',scale>1);
    const browse=grid()&&scale===1&&current===-1;
    stage.toggleAttribute('data-browse',browse);
    el('browse').hidden=!browse;
    el('scale').value=Math.round(scale*100)+'%';
    el('smaller').disabled=scale===1;el('larger').disabled=scale===12;
  }
  function zoom(factor,point={x:0,y:0}){
    const next=clamp(scale*factor,1,12);
    x=point.x+(x-point.x)*next/scale;y=point.y+(y-point.y)*next/scale;
    scale=next;paint();
  }
  const fit=()=>{if(current===-1)zoom(0);else choose(-1)};
  const position=e=>{
    const box=stage.getBoundingClientRect();
    return {x:e.clientX-box.left-box.width/2,y:e.clientY-box.top-box.height/2};
  };
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function gesture(){
    const [a,b]=pointers.values();
    if(!b)return {...a,d:0};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:distance(a,b)};
  }
  function cancelTap(){
    clearTimeout(tapTimer);tapStart=priorTap=null;
  }
  function quickZoom(point){
    cancelTap();doubleAt=performance.now();
    if(scale>1)zoom(0);else zoom(2.7,point);
  }
  function tap(point){
    const time=performance.now();
    if(priorTap&&time-priorTap.time<360&&distance(point,priorTap.point)<32)return quickZoom(point);
    priorTap={time,point};
    tapTimer=setTimeout(()=>{
      priorTap=null;
      const i=at(point);
      if(i!==-1)choose(i);else mode.tap();
    },320);
  }
  stage.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return;
    clearTimeout(tapTimer);
    const point=position(e);
    swipe=!pointers.size&&current!==-1&&scale===1?point:null;
    if(pointers.size)cancelTap();
    else tapStart={point,time:performance.now()};
    stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point);
    stage.toggleAttribute('data-dragging',scale>1||pointers.size>1);
  };
  stage.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const before=gesture(),point=position(e);
    if(tapStart&&distance(point,tapStart.point)>8)cancelTap();
    pointers.set(e.pointerId,point);
    const after=gesture();
    x+=after.x-before.x;y+=after.y-before.y;
    zoom(before.d&&after.d?after.d/before.d:1,after);
  };
  stage.onlostpointercapture=stage.onpointerup=stage.onpointercancel=e=>{
    if(!pointers.delete(e.pointerId)||pointers.size)return;
    stage.removeAttribute('data-dragging');paint();
    if(swipe&&e.type==='pointerup'){
      const end=position(e),dx=end.x-swipe.x,dy=end.y-swipe.y;
      swipe=null;
      if(Math.abs(dx)>Math.max(40,Math.abs(dy)*1.4)){step(dx<0?1:-1);return}
    }
    swipe=null;
    if(e.type==='pointerup'&&tapStart&&performance.now()-tapStart.time<420&&distance(position(e),tapStart.point)<=8){
      tap(position(e));
      tapStart=null;
    }else cancelTap();
  };
  // Mouse double-clicks can be slower than a touch double tap. Ignore
  // synthesized click events following a gesture we already handled.
  stage.ondblclick=e=>{
    if(performance.now()-doubleAt>500)quickZoom(position(e));
  };
  stage.addEventListener('wheel',e=>{
    e.preventDefault();cancelTap();
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
    zoom(Math.exp(-clamp(dy,-200,200)*(e.ctrlKey ? .01 : .003)),position(e));
  },{passive:false});
  // Safari can report trackpad pinches as GestureEvents instead of a wheel.
  let lastScale=1;
  for(const type of ['gesturestart','gesturechange','gestureend']){
    stage.addEventListener(type,e=>{
      e.preventDefault();
      if(type==='gesturestart')lastScale=1;
      if(!pointers.size&&type==='gesturechange'&&e.scale>0){
        zoom(e.scale/lastScale,Number.isFinite(e.clientX)?position(e):undefined);
        lastScale=e.scale;
      }
    },{passive:false});
  }
  el('larger').onclick=()=>zoom(1.5);
  el('smaller').onclick=()=>zoom(1/1.5);
  el('fit').onclick=fit;
  el('review').querySelector('header').addEventListener('pointerdown',cancelTap);
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return;
    cancelTap();
    switch(e.key){
      case 'Tab': mode.reveal();return;
      case 'f': case 'F': if(!e.repeat)mode.toggle();break;
      case '+': case '=': zoom(1.5);break;
      case '-': zoom(1/1.5);break;
      case 'Escape': if(!mode.escape())fit();break;
      case '0': fit();break;
      case 'Enter':
        if(e.target!==stage||current!==-1||!grid())return;
        choose(0);break;
      case 'ArrowLeft': if(current!==-1&&scale===1)step(-1);else{x+=64;paint()}break;
      case 'ArrowRight': if(current!==-1&&scale===1)step(1);else{x-=64;paint()}break;
      case 'ArrowUp': y+=64;paint();break;
      case 'ArrowDown': y-=64;paint();break;
      default:return;
    }
    e.preventDefault();
  });
  const observer=new ResizeObserver(paint);observer.observe(stage);
  function clear(){
    if(!image)return;
    image.remove();URL.revokeObjectURL(source);image=incoming=null;
  }
  return {
    clear(){cancelTap();observer.disconnect();clear()},
    async show(url,valid,box){
      // Decrypt and decode fully before replacing the last good image.
      const next=new Image();next.alt='Parallax logo concepts';next.draggable=false;
      let shown=false;
      try{
        // A live edit to the same board should arrive at the current crop.
        const sameView=image&&box?.length===4&&box.every((v,i)=>v===view[i]);
        next.src=sameView?url+image.src.slice(source.length):url;
        await next.decode();
        if(!valid()||!next.naturalWidth||!next.naturalHeight)throw Error();
        clear();image=next;source=url;
        view=box?.length===4&&box.every(Number.isFinite)&&box[2]>0&&box[3]>0?
          box:[0,0,image.naturalWidth,image.naturalHeight];
        sheet.append(image);sheet.hidden=false;crop();el('message').hidden=true;
        paint();shown=true;
      }finally{if(!shown)URL.revokeObjectURL(url)}
    }
  };
}

async function review(vault){
  const view=viewer(),sync=el('sync'),label=el('status');
  let closed=false,timer,pending,revision=0,updated='',hasImage=false;
  function stop(){
    clearTimeout(timer);pending?.abort();pending=null;
  }
  function close(){
    closed=true;stop();document.body.hidden=true;view.clear();
  }
  window.addEventListener('pagehide',close,{once:true});
  el('lock').onclick=()=>{close();location.reload()};
  el('review').hidden=false;
  const status=(state,text)=>{
    sync.dataset.state=state;
    if(label.textContent!==text)label.textContent=text;
    sync.setAttribute('aria-label',text+'. Check for updates');
  };
  // Wait for the current revision before displaying the starting sheet.
  // A returning reviewer should never see an old board flash on each visit.
  async function original(valid){
    if(hasImage||!valid())return;
    const {previewProject}=await import('../editor/history-preview.js?v=studio-edges-1');
    if(!valid())return;
    const {url}=await previewProject(vault.starter(),'vector');
    if(!url)return;
    await view.show(url,valid);hasImage=true;
  }
  async function poll(){
    if(closed||document.hidden||pending)return;
    clearTimeout(timer);
    const request=new AbortController();
    pending=request;
    const valid=()=>!closed&&pending===request;
    const timeout=setTimeout(()=>request.abort(),12000);
    sync.setAttribute('aria-busy','true');
    try{
      const response=await fetch(endpoint+'?since='+revision,{
        credentials:'omit',cache:'no-store',redirect:'error',signal:request.signal
      });
      if(response.status!==204){
        const next=Number(response.headers.get('X-Revision'));
        if(response.status!==200||!Number.isSafeInteger(next)||next<=revision)throw Error();
        const bytes=new Uint8Array(await response.arrayBuffer());
        if(!valid())return;
        const data=await vault.readReview(bytes);
        const when=new Date(data.updatedAt);
        if(!valid()||typeof data.svg!=='string'||!Number.isFinite(data.updatedAt)||!Number.isFinite(+when))throw Error();
        const url=URL.createObjectURL(new Blob([data.svg],{type:'image/svg+xml'}));
        const box=/^<svg\b[^>]*\bviewBox="([^"]+)"/.exec(data.svg)?.[1].trim().split(/[\s,]+/).map(Number);
        await view.show(url,valid,box);
        hasImage=true;revision=next;
        updated=when.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
        sync.title='Updated '+when.toLocaleString()+'. Check for updates';
      }
      if(!hasImage)await original(valid);
      if(valid()){
        if(!hasImage)throw Error();
        status('live',updated?'Updated '+updated:'Original board · Connected');
      }
    }catch{
      if(!hasImage){
        try{await original(valid)}catch{ /* Keep the retry control available. */ }
      }
      if(valid()){
        status('paused',updated?'Paused · '+updated:hasImage?'Original board · Updates paused':'Updates paused');
        if(!hasImage)el('message').textContent='No preview available. Check your connection and try again.';
      }
    }finally{
      clearTimeout(timeout);
      if(valid()){
        pending=null;sync.removeAttribute('aria-busy');
        if(!document.hidden)timer=setTimeout(poll,10000);
      }
    }
  }
  sync.onclick=poll;
  document.addEventListener('visibilitychange',()=>document.hidden?stop():poll());
  poll();
}

try{await review(await unlock())}
catch{
  const gate=el('je-gate');
  if(gate)gate.querySelector('[role="status"]').textContent='Could not load the review. Reload this page to try again.';
}
