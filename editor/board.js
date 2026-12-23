// SPDX-License-Identifier: MIT
const modes={photo:'Photo',vector:'Vector',video:'Video'};
const LIMIT=96, BUDGET=64*1024*1024, GAP=24;
const atMost=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
const cleanText=(s,n)=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,' ').slice(0,n);
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const within=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
function check(test,message='Invalid Idea Board data.'){if(!test)throw Error(message)}
function checkImage(url){
  check(typeof url==='string'&&url.length<5*1024*1024,'Invalid or oversized board preview.');
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  check(match&&match[2].length>=20&&match[2].length%4===0,'Expected a PNG, JPEG or WebP board preview.');
  const header=atob(match[2].slice(0,16));
  const signature={png:header.startsWith('\x89PNG\r\n\x1a\n'),jpeg:header.startsWith('\xff\xd8\xff'),
    webp:header.startsWith('RIFF')&&header.endsWith('WEBP')};
  check(signature[match[1]],'Invalid board preview.');
  return url;
}
async function decode(url){
  const img=new Image();img.src=url;
  try{await img.decode()}catch{throw Error('A board preview could not be decoded.')}
  check(within(img.naturalWidth,1,1024)&&within(img.naturalHeight,1,1024),'Invalid board preview dimensions.');
  return img;
}
function budget(cards){
  check(cards.length<=LIMIT,'The board holds up to '+LIMIT+' items.');
  check(cards.reduce((sum,c)=>sum+(c.image?.length||0),0)<=BUDGET,'Remove some items to keep board previews under 64 MiB.');
}
export function validateBoard(data){
  check(data?.version===1&&(data.cards===undefined||Array.isArray(data.cards)));
  const raw=data.cards||[];
  check(raw.length<=LIMIT);
  const cards=Array.from(raw,item=>{
    const {mode,id,name,kind,image,linked,x,y,w,h,note=''}=item||{};
    check(within(x,-100000,100000)&&within(y,-100000,100000)&&within(w,192,1200)&&within(h,152,1200));
    check(atMost(note,1200));
    if(mode==='note')return {mode,x,y,w,h,note};
    check(Object.hasOwn(modes,mode)&&typeof mode==='string'&&typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id));
    check(typeof linked==='boolean'&&atMost(name,240)&&atMost(kind,60));
    return {mode,id,name,kind,image:checkImage(image),linked,x,y,w,h,note};
  });
  budget(cards);return {version:1,cards};
}

const paths={
  add:'M5 12h14M12 5v14',note:'M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8M8 12h4',
  arrange:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  undo:'M9 4 3 10l6 6 M3 10h11a6 6 0 0 1 0 12h-3',
  redo:'M15 4l6 6-6 6 M21 10H10a6 6 0 0 0 0 12h3',
  png:'M12 3v13m-5-5 5 5 5-5 M4 16v5h16v-5',
  refresh:'M20 9a8.5 8.5 0 0 0-15-3L3 9m0-5v5h5 M4 15a8.5 8.5 0 0 0 15 3l2-3m0 5v-5h-5',
  zoomIn:'M5 12h14m-7-7v14',zoomOut:'M5 12h14',fit:'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
  link:'M9 14.8a4.9 4.9 0 0 1 0-7l3.3-3.3a4.95 4.95 0 1 1 7 7l-2 2 M15 9.2a4.9 4.9 0 0 1 0 7l-3.3 3.3a4.95 4.95 0 1 1-7-7l2-2',
  unlink:'M12 5l1-1a5 5 0 0 1 7 7l-1.5 1.5M12 19l-1 1a5 5 0 0 1-7-7l1.5-1.5 M4 4l16 16 M4 7H1m6-3V1m10 19v3m3-6h3',
  locate:'M13 4h7v7m0-7L10 14 M10 5H4v15h15v-6',
  delete:'M4 7h16M9 7V4h6v3 M6 7l1 14h10l1-14 M10 11v6m4-6v6',
  close:'M6 6l12 12M6 18 18 6',edit:'M4 16 16 4l4 4L8 20H4zM13 7l4 4',
  resize:'M7 19 19 7m-5 12 5-5',front:'M8 8h12v12H8zM5 16H3V3h13v2'
};
const icon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
function button(id,name,label='',symbol=id){
  return '<button type="button" data-board="'+id+'" title="'+name+'" aria-label="'+name+'">'+icon(symbol)+(label?'<span>'+label+'</span>':'')+'</button>';
}
const markup=`
<div class="ib-tools">
  <div class="ib-label"><strong>Idea Board</strong><span class="ib-count"></span></div>
  ${button('add','Add items','Add items')}${button('note','Add a note','Note')}${button('arrange','Arrange cards','Arrange')}
  ${button('refresh','Refresh linked items')}
  <i></i>${button('undo','Undo')}${button('redo','Redo')}
  ${button('png','Export board as PNG','Export PNG')}
</div>
<div class="ib-stage" tabindex="0" role="region" aria-label="Idea Board canvas. Drag the background to pan. Use arrow keys to move a selected card.">
  <div class="ib-world"></div>
  <div class="ib-empty">
    <div class="ib-illustration" aria-hidden="true"><i></i><i></i><i></i></div>
    <h2>Gather your ideas here</h2>
    <p>Bring in layers, objects and video stills. Keep them linked to your edits or save a snapshot.</p>
    <div>${button('start','Choose items for the board','Add items','add')}${button('first-note','Start with a note','Write a note','note')}</div>
  </div>
</div>
<div class="ib-foot">
  <div class="ib-selected" hidden>
    <span class="ib-name"></span>
    ${button('selected-link','Break link','','unlink')}${button('locate','Open source')}${button('edit','Edit note')}${button('front','Bring to front')}${button('delete','Remove from board')}
  </div>
  <span class="ib-hint">Drag to move · Pull a corner to resize</span>
  <div class="ib-zoom">${button('zoomOut','Zoom out')}<output>100%</output>${button('zoomIn','Zoom in')}${button('fit','Fit board')}</div>
</div>
<div class="ib-message" role="status" hidden></div>
<dialog class="ib-picker" aria-label="Add items to Idea Board">
  <header><h2>Add items</h2>${button('close','Close picker')}</header>
  <div class="ib-modes"></div>
  <input type="search" placeholder="Find a source" aria-label="Search sources" maxlength="240" autocomplete="off">
  <div class="ib-options"></div>
  <div class="ib-source-list"></div>
  <div class="ib-submit">
    <label><input type="checkbox" checked> Keep linked to source</label>
    <button type="button" class="ib-send">Add to board</button>
  </div>
  <p class="ib-error" role="alert" hidden></p>
</dialog>
<dialog class="ib-editor" aria-label="Board note">
  <header><h2>Note</h2>${button('close','Close note')}</header>
  <textarea maxlength="1200" placeholder="Write your idea…" aria-label="Note" rows="6"></textarea>
  <div><button type="button" class="ib-send">Save note</button></div>
</dialog>`;

function bounds(items){
  const x=Math.min(...items.map(c=>c.x)),y=Math.min(...items.map(c=>c.y));
  return {x,y,w:Math.max(...items.map(c=>c.x+c.w))-x,h:Math.max(...items.map(c=>c.y+c.h))-y};
}
// Share gesture handling across the editor workspaces.
// A second finger cancels the first finger's uncommitted edit. Keep both
// touches (including the last finger to lift) out of all editing handlers.
export function mountPinch(surface,begin,move){
  const contacts=new Map(),parent=surface.parentElement;
  let pinching=false,skipClick=false;
  surface.style.touchAction='none';
  const reset=()=>{contacts.clear();pinching=skipClick=false};
  const stop=e=>{if(e.cancelable)e.preventDefault();e.stopImmediatePropagation()};
  function center(){
    const [a,b]=contacts.values();
    if(!b)return {x:a.x,y:a.y,span:1};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.max(6,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function handle(e){
    const id=e.pointerId;
    if(e.type==='pointerdown'){
      if(!surface.contains(e.target))return;
      skipClick=false;
      if(e.pointerType!=='touch')return;
      if(e.isPrimary)reset();
      contacts.set(id,{x:e.clientX,y:e.clientY});
      if(contacts.size<2)return;
      stop(e);
      if(!pinching){
        pinching=true;
        begin();
      }
      for(const pointer of contacts.keys()){
        try{surface.setPointerCapture(pointer)}catch{/* The contact may already have lifted. */}
      }
    }else if(contacts.has(id)){
      if(e.type==='pointermove'){
        const prev=pinching&&center();
        contacts.set(id,{x:e.clientX,y:e.clientY});
        if(!pinching)return;
        stop(e);
        const next=center();
        move(next.span/prev.span,prev.x,prev.y,next.x-prev.x,next.y-prev.y);
      }else{
        // Moving capture from an SVG handle to its stable parent also
        // dispatches lostpointercapture on that handle.
        if(e.type==='lostpointercapture'&&(e.target!==surface||surface.hasPointerCapture(id)))return;
        contacts.delete(id);
        if(pinching){
          stop(e);skipClick=true;
          if(!contacts.size)pinching=false;
        }
      }
    }
  }
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
    parent.addEventListener(type,handle,{capture:true,passive:false});
  }
  surface.addEventListener('click',e=>{if(skipClick&&(e.detail||e.pointerType==='touch'))stop(e)},true);
  reset.active=()=>contacts.size>0;
  return reset;
}
function mount(root,api){
  const ui=document.createElement('div');ui.className='je-ib';ui.innerHTML=markup;root.replaceChildren(ui);
  const $=s=>ui.querySelector(s),ctl=id=>$('[data-board="'+id+'"]');
  const stage=$('.ib-stage'),world=$('.ib-world'),picker=$('.ib-picker'),editor=$('.ib-editor');
  const history=[],future=[],unavailable=new Set();
  let cards=[],selected=-1,drag=null,camera={x:0,y:0,k:1},dead=false,epoch=0,refreshId=0;
  let messageTimer,firstFit=true,working=false,refreshing=null,refreshAfterDrag=false;
  const active=()=>cards[selected];
  const snapshot=()=>({cards,selected});
  const label=c=>c.mode==='note'?'Note':c.name;
  const key=c=>c.mode+':'+c.id;
  function status(text,error=false){
    if(dead)return;
    api.status(text);
    const message=$('.ib-message');message.textContent=text;message.hidden=false;
    message.classList.toggle('ib-failed',error);
    clearTimeout(messageTimer);messageTimer=setTimeout(()=>message.hidden=true,error?5000:2400);
  }
  function attempt(task){
    try{Promise.resolve(task()).catch(e=>status(e.message,true))}catch(e){status(e.message,true)}
  }
  function currentSource(c){
    return api.boardList(c.mode).find(s=>s.id===c.id);
  }
  async function source(mode,id,listed){
    const item=listed||currentSource({mode,id});
    check(item,'This source is no longer available.');
    const image=checkImage(await api.boardPreview(mode,id)),img=await decode(image);
    const name=cleanText(item.name||item.kind||modes[mode],240);
    const kind=cleanText(item.kind||modes[mode],60);
    return {mode,id,name,kind,image,w:300,h:clamp(Math.round(300*img.naturalHeight/img.naturalWidth)+54,192,430)};
  }
  function viewport(){
    const {x,y,k}=camera;
    world.style.transform='translate('+x+'px,'+y+'px) scale('+k+')';
    $('.ib-zoom output').textContent=Math.round(k*100)+'%';
    ctl('zoomIn').disabled=!cards.length||k>=3;
    ctl('zoomOut').disabled=!cards.length||k<=.05;
    ctl('fit').disabled=!cards.length;
    // Keep link actions finger-sized even when many cards are fitted on screen.
    ctl('selected-link').hidden=k>=.9||!active()||active().mode==='note';
  }
  function fit(){
    if(!stage.clientWidth||!stage.clientHeight){firstFit=true;return}
    firstFit=false;
    if(!cards.length){camera={x:0,y:0,k:1};viewport();return}
    const {x,y,w,h}=bounds(cards),margin=stage.clientWidth<600?28:80;
    const k=clamp(Math.min((stage.clientWidth-margin)/w,(stage.clientHeight-margin)/h),.001,1);
    camera={x:(stage.clientWidth-w*k)/2-x*k,y:(stage.clientHeight-h*k)/2-y*k,k};viewport();
  }
  function zoom(factor,x=stage.clientWidth/2,y=stage.clientHeight/2,dx=0,dy=0){
    if(!cards.length)return;
    const k=clamp(camera.k*factor,Math.min(camera.k,.05),3),s=k/camera.k;
    camera={x:x+(camera.x-x)*s+dx,y:y+(camera.y-y)*s+dy,k};viewport();
  }
  function controls(){
    const c=active(),visible=!!c,links=cards.filter(i=>i.linked).length;
    $('.ib-empty').hidden=!!cards.length;
    $('.ib-count').textContent=cards.length?cards.length+' · '+links+' linked':'';
    $('.ib-selected').hidden=!visible;$('.ib-hint').hidden=visible||!cards.length;
    $('.ib-name').textContent=visible?label(c):'';
    if(visible&&c.mode!=='note'){
      const control=ctl('selected-link');
      control.title=c.linked?'Break link':'Relink to source';
      control.setAttribute('aria-label',control.title);
      control.innerHTML=icon(c.linked?'unlink':'link');
    }
    ctl('locate').hidden=!visible||c.mode==='note';
    ctl('locate').disabled=!visible||unavailable.has(key(c));
    ctl('delete').disabled=ctl('edit').disabled=!visible;
    ctl('front').disabled=!visible||selected===cards.length-1;
    ctl('undo').disabled=!history.length;ctl('redo').disabled=!future.length;
    ctl('refresh').disabled=!links;ctl('arrange').disabled=cards.length<2;
    ctl('png').disabled=!cards.length;
    ctl('add').disabled=ctl('note').disabled=cards.length>=LIMIT;
    viewport();
  }
  function geometry(el,c){
    Object.assign(el.style,{left:c.x+'px',top:c.y+'px',width:c.w+'px',height:c.h+'px'});
  }
  function select(i){
    world.children[selected]?.classList.remove('ib-current');
    selected=i;world.children[i]?.classList.add('ib-current');controls();
  }
  function render(){
    const nodes=cards.map((c,i)=>{
      const card=document.createElement('article');card.tabIndex=0;card.dataset.index=i;
      card.className='ib-card'+(i===selected?' ib-current':'');
      card.setAttribute('aria-label',label(c));geometry(card,c);
      if(c.mode==='note'){
        card.classList.add('ib-paper');
        const note=document.createElement('p');note.textContent=c.note;card.append(note);
      }else{
        const missing=unavailable.has(key(c));
        card.innerHTML='<div class="ib-frame"><img alt="" draggable="false"></div>'+
          '<div class="ib-caption"><div><strong></strong><small></small></div>'+
          button('link',c.linked?'Break link':'Relink to source','',c.linked?'unlink':'link')+'</div>';
        card.querySelector('img').src=c.image;
        card.querySelector('strong').textContent=c.name;card.querySelector('strong').title=c.name;
        card.querySelector('small').textContent=modes[c.mode]+' · '+(missing?'Source unavailable':c.linked?'Linked':'Snapshot');
        const link=card.querySelector('button');link.setAttribute('aria-pressed',String(c.linked));
        card.classList.toggle('ib-missing',missing);
        if(c.note){
          const note=document.createElement('p');note.textContent=c.note;card.append(note);
        }
      }
      card.insertAdjacentHTML('beforeend',button('resize','Resize card'));
      return card;
    });
    world.replaceChildren(...nodes);controls();
  }
  // Geometry edits share immutable image strings with earlier states.
  function commit(next,index=selected){
    budget(next);history.push(snapshot());future.length=0;
    if(history.length>48)history.shift();
    let bytes=0;
    const seen=new Set(next.map(c=>c.image));
    for(let i=history.length-1;i>=0;i--){
      for(const {image} of history[i].cards)if(image&&!seen.has(image)){
        seen.add(image);bytes+=image.length;
      }
      if(bytes>BUDGET){history.splice(0,i+1);break}
    }
    cards=next;selected=index;render();api.changed?.();
  }
  function patch(index,values){
    commit(cards.map((c,i)=>i===index?{...c,...values}:c),index);
  }
  function restore(from,to){
    if(!from.length||drag||working)return;
    to.push(snapshot());({cards,selected}=from.pop());render();api.changed?.();
    if(cards.length&&cards.every(c=>{
      const {x,y,k}=camera;
      return x+(c.x+c.w)*k<0||x+c.x*k>stage.clientWidth||y+(c.y+c.h)*k<0||y+c.y*k>stage.clientHeight;
    }))fit();
    refresh();
  }
  const undo=()=>restore(history,future),redo=()=>restore(future,history);
  function remove(){
    if(!active())return;
    commit(cards.filter((_,i)=>i!==selected),-1);
  }
  function front(){
    if(!active()||selected===cards.length-1)return;
    commit([...cards.filter((_,i)=>i!==selected),active()],cards.length-1);
  }
  function layout(existing,extra){
    const next=[...existing],cols=clamp(Math.floor(stage.clientWidth/316),1,5);
    const width=Math.max(...extra.map(c=>c.w)),height=Math.max(...extra.map(c=>c.h));
    let slot=0;
    for(const c of extra){
      let x,y;
      do{
        x=(slot%cols)*(width+GAP);y=Math.floor(slot/cols)*(height+GAP);slot++;
      }while(next.some(p=>x<p.x+p.w+18&&x+c.w+18>p.x&&y<p.y+p.h+18&&y+c.h+18>p.y));
      next.push({...c,x,y});
    }
    return next;
  }
  function arrange(){if(cards.length){commit(layout([],cards));fit()}}
  function refresh(explicit=false){
    const token=++refreshId;
    const all=new Map(),pending=new Map();
    for(const c of cards){
      if(c.mode==='note')continue;
      if(!all.has(c.mode))all.set(c.mode,new Map(api.boardList(c.mode).map(s=>[s.id,s])));
      const item=all.get(c.mode).get(c.id);
      if(!item)unavailable.add(key(c));
      else if(c.linked)pending.set(key(c),{c,item});
      else unavailable.delete(key(c));
    }
    const job=async()=>{
      const updates=new Map();
      for(const [k,{c,item}] of pending){
        if(dead||token!==refreshId)return;
        try{
          const {image,name,kind}=await source(c.mode,c.id,item);
          if(dead||token!==refreshId)return;
          updates.set(k,{image,name,kind});unavailable.delete(k);
        }catch{if(token===refreshId)unavailable.add(k)}
      }
      if(dead||token!==refreshId)return;
      if(drag){refreshAfterDrag=true;return}
      let total=cards.reduce((n,c)=>n+(c.image?.length||0),0);
      cards=cards.map(c=>{
        const update=c.linked&&updates.get(key(c));
        if(!update)return c;
        const delta=update.image.length-c.image.length;
        if(total+delta>BUDGET){unavailable.add(key(c));return c}
        total+=delta;return {...c,...update};
      });
      render();
      const missing=cards.filter(c=>c.linked&&unavailable.has(key(c))).length;
      if(missing)status('Kept the last preview for '+missing+' unavailable '+(missing===1?'source.':'sources.'));
      else if(explicit)status('Linked items refreshed.');
    };
    refreshing=job().catch(e=>status(e.message,true));
    return refreshing;
  }
  async function toggleLink(i){
    const c=cards[i];
    if(c.linked){
      patch(i,{linked:false});
      status(unavailable.has(key(c))?'Snapshot saved. Use the solid chain to choose a new source.':'Snapshot saved. Use the solid chain to relink.');
      return;
    }
    if(!currentSource(c)){choose(i);return}
    patch(i,{linked:true});
    status('Linked to '+c.name+'.');
    await refresh();
  }
  async function insert(items,linked,replace=-1){
    check(!working,'Wait for the current import to finish.');
    check(items.length&&items.length+cards.length-(replace>=0?1:0)<=LIMIT,'Choose up to '+(LIMIT-cards.length)+' more items.');
    const token=epoch,extra=[];
    working=true;ui.setAttribute('aria-busy','true');
    try{
      let total=cards.reduce((n,c)=>n+(c.image?.length||0),0)-(cards[replace]?.image?.length||0);
      for(const item of items){
        const info=await source(item.mode,item.id,item);
        if(dead||token!==epoch)return 0;
        total+=info.image.length;
        check(total<=BUDGET,'These items would exceed 64 MiB of board previews.');
        extra.push({...info,linked,note:''});unavailable.delete(key(item));
      }
      if(replace>=0){
        const {mode,id,image,name,kind}=extra[0];
        patch(replace,{mode,id,image,name,kind,linked});status('Board source replaced.');
      }else{
        commit(layout(cards,extra),cards.length);fit();
        status('Added '+extra.length+' '+(linked?'linked item':'snapshot')+(extra.length===1?'':'s')+'.');
      }
      return extra.length;
    }finally{
      working=false;ui.removeAttribute('aria-busy');
    }
  }
  async function add(mode,ids,linked=true){
    check(Object.hasOwn(modes,mode)&&Array.isArray(ids)&&ids.length&&typeof linked==='boolean','Select source items first.');
    const rows=new Map(api.boardList(mode).map(s=>[s.id,s]));
    const items=[...new Set(ids)].map(id=>{
      check(rows.has(id),'A selected item is no longer available.');return {...rows.get(id),mode};
    });
    return insert(items,linked);
  }
  function note(index=-1){
    const field=editor.querySelector('textarea'),submit=editor.querySelector('.ib-send');
    const card=cards[index],standalone=!card||card.mode==='note';
    field.value=card?.note||'';
    editor.querySelector('h2').textContent=card?'Edit note':'New note';
    submit.textContent=card?'Save note':'Add note';
    field.oninput=()=>{submit.disabled=standalone&&!field.value.trim()};
    field.oninput();
    submit.onclick=()=>{
      const note=cleanText(field.value,1200).trim();
      if(standalone&&!note)return;
      if(card)patch(index,{note});
      else{commit(layout(cards,[{mode:'note',note,w:264,h:224}]),cards.length);fit()}
      editor.close();
    };
    field.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();submit.click()}};
    editor.showModal();field.focus();
  }

  // Source chooser. Keep picks across tabs, and render only the thumbnails
  // in view so a large artboard doesn't rasterize hundreds of paths on open.
  let observer,scan=0;
  const query=$('.ib-picker input[type=search]'),keep=$('.ib-submit input');
  const submit=$('.ib-submit button'),list=$('.ib-source-list'),error=$('.ib-error');
  function choose(replace=-1){
    if(working||picker.open)return;
    const replacing=replace>=0;
    const byMode=new Map(Object.keys(modes).map(mode=>[mode,api.boardList(mode).map(s=>({...s,mode}))]));
    const picks=new Map(),previews=new Map();
    let mode=cards[replace]?.mode||[...byMode].find(([,rows])=>rows.length)?.[0]||'photo';
    const supports=typeof IntersectionObserver==='function';
    function count(){
      submit.textContent=replacing?'Replace source':picks.size?'Add '+picks.size+' to board':'Add to board';
      submit.disabled=!picks.size||working;
      for(const b of $('.ib-modes').children){
        const id=b.dataset.mode,n=[...picks.values()].filter(p=>p.mode===id).length;
        b.textContent=modes[id]+(n?' ('+n+')':'');
        b.setAttribute('aria-pressed',String(mode===id));
      }
    }
    function draw(){
      const generation=++scan,q=query.value.trim().toLowerCase(),rows=byMode.get(mode);
      const filtered=rows.filter(item=>(item.name+' '+item.kind).toLowerCase().includes(q));
      const options=$('.ib-options');
      options.replaceChildren(element('span',filtered.length+' '+(filtered.length===1?'source':'sources')));
      const action=element('button','Select current');
      action.type='button';action.hidden=replacing||!rows.some(s=>s.selected);
      action.onclick=()=>{for(const c of rows)if(c.selected)picks.set(key(c),c);draw()};
      const clear=element('button','Clear all');clear.type='button';
      clear.onclick=()=>{picks.clear();draw()};options.append(action,clear);
      observer?.disconnect();
      list.replaceChildren();list.scrollTop=0;
      if(!filtered.length){
        list.append(element('p',q?'No matching sources.':'Open '+modes[mode]+' and add something to use here.'));
      }
      const queue=[],rowSource=new Map();let running=false;
      async function process(){
        if(running)return;
        running=true;
        while(queue.length&&generation===scan&&picker.open){
          const label=queue.shift(),item=rowSource.get(label);
          if(!item||!label.isConnected)continue;
          const k=key(item);
          try{
            let image=previews.get(k);
            if(!image){
              image=checkImage(await api.boardPreview(item.mode,item.id));
              if(previews.size>=16)previews.delete(previews.keys().next().value);
              previews.set(k,image);
            }
            if(generation!==scan)return;
            label.querySelector('img').src=image;
          }catch{if(generation===scan)label.querySelector('img').alt='No preview'}
        }
        running=false;
      }
      if(supports)observer=new IntersectionObserver(entries=>{
        if(generation!==scan||!observer)return;
        for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);queue.push(e.target)}
        process();
      },{root:list});
      for(const item of filtered){
        const label=element('label'),input=element('input'),img=element('img');
        img.alt='';input.type=replacing?'radio':'checkbox';input.name='ib-source';
        input.checked=picks.has(key(item));
        input.onchange=()=>{
          if(replacing)picks.clear();
          if(input.checked)picks.set(key(item),item);else picks.delete(key(item));
          count();
        };
        const details=element('span');
        details.append(element('strong',item.name),element('small',item.kind+(item.selected?' · Selected in '+modes[mode]:'')));
        label.append(input,img,details);list.append(label);rowSource.set(label,item);
        if(supports)observer.observe(label);else if(rowSource.size<=10)queue.push(label);
      }
      if(!supports)process();count();
    }
    const buttons=$('.ib-modes');buttons.replaceChildren();
    for(const id of Object.keys(modes)){
      const b=element('button',modes[id]);b.type='button';b.dataset.mode=id;
      b.onclick=()=>{mode=id;query.value='';draw()};buttons.append(b);
    }
    function element(tag,text){
      const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;
    }
    $('.ib-picker h2').textContent=replacing?'Replace missing source':'Add items';
    query.value='';query.oninput=draw;keep.checked=true;error.hidden=true;
    submit.onclick=async()=>{
      error.hidden=true;submit.disabled=true;submit.textContent='Adding…';
      const selected=[...picks.values()];
      try{
        if(await insert(selected,keep.checked,replace))picker.close();
      }catch(e){error.textContent=e.message;error.hidden=false;count()}
    };
    picker.showModal();draw();
  }
  picker.oncancel=e=>{if(working)e.preventDefault()};
  picker.onclose=()=>{
    if(picker.open)return;
    scan++;observer?.disconnect();observer=null;list.replaceChildren();
    query.oninput=submit.onclick=null;$('.ib-options').replaceChildren();$('.ib-modes').replaceChildren();
  };

  function size(c,dx,dy){
    return {...c,w:clamp(Math.round(c.w+dx),192,1200),h:clamp(Math.round(c.h+dy),152,1200)};
  }
  function move(c,dx,dy){
    return {...c,x:clamp(Math.round(c.x+dx),-100000,100000),y:clamp(Math.round(c.y+dy),-100000,100000)};
  }
  function cancel(){
    if(!drag)return;
    if(drag.from)geometry(world.children[drag.i],drag.from);
    else{camera=drag.camera;viewport()}
    drag=null;stage.classList.remove('ib-drag');
    if(refreshAfterDrag){refreshAfterDrag=false;refresh()}
  }
  const resetPinch=mountPinch(stage,()=>{
    const before=camera;
    cancel();
    camera=before;viewport();
  },(scale,x,y,dx,dy)=>{
    const box=stage.getBoundingClientRect();
    zoom(scale,x-box.left,y-box.top,dx,dy);
  });
  stage.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag||working||!cards.length)return;
    const target=e.target.closest('[data-board]');
    if(target&&target.dataset.board!=='resize')return;
    e.preventDefault();
    const card=e.target.closest('.ib-card'),i=card?+card.dataset.index:-1;
    select(i);(card||stage).focus({preventScroll:true});
    stage.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,i,x:e.clientX,y:e.clientY,from:cards[i],camera,resize:!!target};
    stage.classList.add('ib-drag');
  });
  stage.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.next&&Math.hypot(dx,dy)<2)return;
    if(!d.from){
      camera={...d.camera,x:d.camera.x+dx,y:d.camera.y+dy};viewport();return;
    }
    d.next=(d.resize?size:move)(d.from,dx/camera.k,dy/camera.k);
    geometry(world.children[d.i],d.next);
  };
  stage.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const {i,next}=drag;drag=null;stage.classList.remove('ib-drag');
    if(next){patch(i,next);world.children[i].focus({preventScroll:true})}
    if(refreshAfterDrag){refreshAfterDrag=false;refresh()}
  };
  stage.onpointercancel=stage.onlostpointercapture=e=>{if(e.pointerId===drag?.id)cancel()};
  stage.onwheel=e=>{
    if(!cards.length||drag)return;
    e.preventDefault();
    const b=stage.getBoundingClientRect();
    if(e.ctrlKey||e.metaKey)zoom(Math.exp(-clamp(e.deltaY,-200,200)*.004),e.clientX-b.left,e.clientY-b.top);
    else{camera.x-=e.shiftKey?e.deltaY:e.deltaX;camera.y-=e.shiftKey?0:e.deltaY;viewport()}
  };
  world.onfocusin=e=>{
    const card=e.target.closest('.ib-card');if(card)select(+card.dataset.index);
  };
  const actions={
    start:()=>choose(),add:()=>choose(),note:()=>note(),'first-note':()=>note(),
    undo,redo,delete:remove,front,fit,arrange,png:exportPNG,refresh:()=>refresh(true),
    zoomIn:()=>zoom(Math.SQRT2),zoomOut:()=>zoom(1/Math.SQRT2),
    edit:()=>note(selected),link:()=>toggleLink(selected),'selected-link':()=>toggleLink(selected),
    locate:()=>api.boardSelect(active().mode,active().id)
  };
  ui.onclick=e=>{
    const b=e.target.closest('[data-board]');
    if(!b||working||drag)return;
    const command=b.dataset.board;
    if(command==='close'){b.closest('dialog').close();return}
    const card=b.closest('.ib-card');
    if(card)select(+card.dataset.index);
    if(command==='resize'){
      if(!e.detail&&active())patch(selected,size(active(),e.shiftKey?-32:32,e.shiftKey?-32:32));
      return;
    }
    if(Object.hasOwn(actions,command))attempt(actions[command]);
  };
  function keydown(e){
    if(dead||root.hidden||root.inert||working||e.defaultPrevented||e.isComposing||e.altKey||
      e.target.closest?.('input,select,textarea,[contenteditable],[role="tab"],.je-menu')||document.querySelector('dialog[open]'))return;
    const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
    if(k==='escape'){e.preventDefault();if(drag)cancel();else select(-1);return}
    if(drag)return;
    let action;
    if(mod){
      if(k==='z'||k==='y')action=k==='y'||e.shiftKey?redo:undo;
      if(k==='0')action=fit;
      if(k==='='||k==='+')action=actions.zoomIn;
      if(k==='-')action=actions.zoomOut;
    }else if(active()){
      if(k==='delete'||k==='backspace')action=remove;
      if(k==='enter'&&!e.target.closest?.('button'))action=actions.edit;
      const dir={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
      if(Array.isArray(dir))action=()=>{
        const step=e.shiftKey?10:1;
        patch(selected,move(active(),dir[0]*step,dir[1]*step));
        world.children[selected].focus({preventScroll:true});
      };
    }
    if(action){e.preventDefault();attempt(action)}
  }
  document.addEventListener('keydown',keydown);
  const resize=new ResizeObserver(()=>{if(!root.hidden&&!drag)fit()});
  resize.observe(stage);

  async function exportPNG(){
    check(!drag&&!working&&cards.length,'Add items before exporting.');
    await refreshing;
    const items=cards,box=bounds(items),margin=36;
    const w=box.w+margin*2,h=box.h+margin*2;
    const k=Math.min(2,8192/w,8192/h,Math.sqrt(16000000/(w*h)));
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(w*k);canvas.height=Math.ceil(h*k);
    const ctx=canvas.getContext('2d');
    ctx.scale(k,k);ctx.fillStyle='#f2f4f8';ctx.fillRect(0,0,w+1,h+1);
    ctx.translate(margin-box.x,margin-box.y);
    function title(text,x,y,max){
      let s=text;
      while(s.length&&ctx.measureText(s+(s===text?'':'…')).width>max)s=s.slice(0,-1);
      ctx.fillText(s+(s===text?'':'…'),x,y);
    }
    function paragraph(text,x,y,width,rows,step){
      let line='';
      for(const c of text){
        if(c==='\n'||ctx.measureText(line+c).width>width){
          if(--rows===0){title(line+'…',x,y,width);return}
          ctx.fillText(line,x,y);y+=step;line='';
        }
        if(c!=='\n')line+=c;
      }
      ctx.fillText(line,x,y);
    }
    try{
      for(const c of items){
        const {x,y,w,h}=c;
        ctx.save();ctx.translate(x,y);
        ctx.fillStyle=c.mode==='note'?'#fff2b5':'#fff';
        ctx.beginPath();ctx.roundRect(0,0,w,h,10);ctx.fill();ctx.clip();
        ctx.fillStyle='#242e43';
        if(c.mode==='note'){
          ctx.font='500 18px system-ui';paragraph(c.note,18,35,w-36,Math.floor((h-32)/25),25);
        }else{
          const img=await decode(c.image),lines=c.note?Math.min(3,Math.floor((h-98)/18)):0;
          const available=h-54-(lines?lines*18+12:0);
          const ratio=Math.min(w/img.naturalWidth,available/img.naturalHeight);
          const dw=img.naturalWidth*ratio,dh=img.naturalHeight*ratio;
          ctx.fillStyle='#eff1f5';ctx.fillRect(0,0,w,available);ctx.fillStyle='#242e43';
          ctx.drawImage(img,(w-dw)/2,(available-dh)/2,dw,dh);
          ctx.font='600 14px system-ui';title(c.name,14,available+22,w-28);
          ctx.fillStyle='#55617a';ctx.font='12px system-ui';title(modes[c.mode]+' · '+c.kind,14,available+40,w-28);
          if(c.note){ctx.font='13px system-ui';paragraph(c.note,14,available+66,w-28,lines,18)}
        }
        ctx.restore();
      }
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      check(blob,'Could not export the board.');
      if(!dead)api.download(blob,'Idea Board.png');
    }finally{canvas.width=canvas.height=0}
  }
  function suspend(){
    epoch++;refreshId++;refreshing=null;refreshAfterDrag=false;resetPinch();cancel();
    if(picker.open)picker.close();if(editor.open)editor.close();
  }
  render();
  return {
    add,choose:()=>choose(),undo,redo,exportPNG,
    async save(){
      check(!drag&&!working,'Finish the current board edit first.');
      await refreshing;
      return validateBoard({version:1,cards});
    },
    async load(data){
      const clean=validateBoard(data);
      for(const c of clean.cards)if(c.image)await decode(c.image);
      suspend();history.length=future.length=0;unavailable.clear();
      cards=clean.cards;selected=-1;firstFit=true;render();
    },
    resume(){
      if(firstFit)fit();
      return refresh();
    },
    suspend,
    destroy(){dead=true;suspend();clearTimeout(messageTimer);observer?.disconnect();resize.disconnect();document.removeEventListener('keydown',keydown);ui.remove()}
  };
}
export const board={id:'board',label:'Idea Board',formats:'Photo and vector layers, groups and video stills · Drag to arrange',mount};
