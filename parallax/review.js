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

function viewer(){
  let image,scale=1,x=0,y=0;
  const pointers=new Map();
  function paint(){
    if(!image)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    const fit=Math.min(w/image.naturalWidth,h/image.naturalHeight);
    const width=image.naturalWidth*fit*scale,height=image.naturalHeight*fit*scale;
    const mx=Math.max(0,(width-w)/2),my=Math.max(0,(height-h)/2);
    x=clamp(x,-mx,mx);y=clamp(y,-my,my);
    image.style.width=width+'px';image.style.height=height+'px';
    image.style.left=(w/2+x)+'px';image.style.top=(h/2+y)+'px';
    stage.toggleAttribute('data-zoomed',scale>1);
    el('scale').value=Math.round(scale*100)+'%';
    el('smaller').disabled=scale===1;el('larger').disabled=scale===12;
  }
  function zoom(factor,point={x:0,y:0}){
    const next=clamp(scale*factor,1,12);
    x=point.x+(x-point.x)*next/scale;y=point.y+(y-point.y)*next/scale;
    scale=next;paint();
  }
  const fit=()=>zoom(0);
  const position=e=>{
    const box=stage.getBoundingClientRect();
    return {x:e.clientX-box.left-box.width/2,y:e.clientY-box.top-box.height/2};
  };
  function gesture(){
    const [a,b]=pointers.values();
    if(!b)return {...a,d:0};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  stage.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return;
    stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,position(e));
    stage.toggleAttribute('data-dragging',scale>1);
  };
  stage.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const before=gesture();
    pointers.set(e.pointerId,position(e));
    const after=gesture();
    x+=after.x-before.x;y+=after.y-before.y;
    zoom(before.d&&after.d?after.d/before.d:1,after);
  };
  stage.onlostpointercapture=stage.onpointerup=stage.onpointercancel=e=>{
    pointers.delete(e.pointerId);
    if(!pointers.size)stage.removeAttribute('data-dragging');
  };
  stage.ondblclick=e=>scale>1?fit():zoom(2.5,position(e));
  stage.addEventListener('wheel',e=>{
    e.preventDefault();
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
    zoom(Math.exp(-clamp(dy,-200,200)*(e.ctrlKey ? .01 : .003)),position(e));
  },{passive:false});
  el('larger').onclick=()=>zoom(1.5);
  el('smaller').onclick=()=>zoom(1/1.5);
  el('fit').onclick=fit;
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return;
    switch(e.key){
      case '+': case '=': zoom(1.5);break;
      case '-': zoom(1/1.5);break;
      case 'Escape': case '0': fit();break;
      case 'ArrowLeft': x+=64;paint();break;
      case 'ArrowRight': x-=64;paint();break;
      case 'ArrowUp': y+=64;paint();break;
      case 'ArrowDown': y-=64;paint();break;
      default:return;
    }
    e.preventDefault();
  });
  const observer=new ResizeObserver(paint);observer.observe(stage);
  function clear(){
    if(!image)return;
    image.remove();URL.revokeObjectURL(image.src);image=null;
  }
  return {
    clear(){observer.disconnect();clear()},
    async show(url,valid){
      // Decrypt and decode fully before replacing the last good image.
      const next=new Image();next.alt='Parallax logo concepts';next.draggable=false;
      let shown=false;
      try{
        next.src=url;await next.decode();
        if(!valid()||!next.naturalWidth||!next.naturalHeight)throw Error();
        clear();image=next;stage.append(image);el('message').hidden=true;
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
        await view.show(url,valid);
        hasImage=true;revision=next;
        updated=when.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
        sync.title='Updated '+when.toLocaleString()+'. Check for updates';
      }
      if(valid()){
        if(!hasImage)throw Error();
        status('live',updated?'Updated '+updated:'Original board · Connected');
      }
    }catch{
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
  try{
    const {previewProject}=await import('../editor/history-preview.js?v=studio-history-1');
    if(closed)return;
    const {url}=await previewProject(vault.starter(),'vector');
    if(url){
      await view.show(url,()=>!closed);hasImage=true;
      status('checking','Original board · Checking…');
    }
  }catch{ /* A shared update can still supply the picture. */ }
  if(closed)return;
  sync.onclick=poll;
  document.addEventListener('visibilitychange',()=>document.hidden?stop():poll());
  poll();
}

try{await review(await unlock())}
catch{
  const gate=el('je-gate');
  if(gate)gate.querySelector('[role="status"]').textContent='Could not load the review. Reload this page to try again.';
}
