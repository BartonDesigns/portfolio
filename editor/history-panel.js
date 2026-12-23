// SPDX-License-Identifier: MIT
const modes={photo:'Photo',vector:'Vector',video:'Video',board:'Idea Board'};
const glyphs={
  history:'M3 4v5h5 M3 9a9 9 0 1 1 .6 7 M12 7v5l3 2',
  close:'M6 6l12 12 M6 18L18 6',
  zoom:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6 M3 3l6 6 M21 3l-6 6 M3 21l6-6 M21 21l-6-6',
  plus:'M5 12h14 M12 5v14',minus:'M5 12h14',
  download:'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',
  named:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z',
  current:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6',
  safety:'M12 2l8 3v7c0 4-4 8-8 10-4-2-8-6-8-10V5z M8 12l3 3 5-6',
  source:'M5 3h10l4 4v14H5z M14 3v5h5 M9 13h6 M9 17h4',
  auto:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2'
};
const icon=id=>'<svg class="je-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[id]+'"/></svg>';
const titles={current:'Current version',named:'Named version',auto:'Autosave',safety:'Safety copy',source:'Earlier project'};
const dateFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
const timeFormat=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',second:'2-digit'});

// Keep the same decoded image and source alive when expanding the preview.
// Scale is relative to the fitted artwork. Pan never exposes empty space
// past an image edge, even when the device rotates during a gesture.
const viewerMarkup=`
        <div class="jh-viewer" hidden>
          <div id="jh-viewer-title"><b></b><small></small></div>
          <div class="jh-zoom-tools">
            <button type="button" data-history-action="zoom-out" aria-label="Zoom out">${icon('minus')}</button>
            <output aria-label="Zoom relative to fit"></output>
            <button type="button" data-history-action="zoom-in" aria-label="Zoom in">${icon('plus')}</button>
            <button type="button" data-history-action="fit" title="Fit preview">Fit</button>
          </div>
          <button type="button" data-history-action="exit" aria-label="Close full-screen preview" title="Close full-screen preview">${icon('close')}</button>
        </div>
        <div class="jh-frame" tabindex="-1"><p role="status">Loading versions…</p></div>
`;
function previewViewer(dialog,standalone){
  const frame=dialog.querySelector('.jh-frame'),toolbar=dialog.querySelector('.jh-viewer');
  const button=id=>dialog.querySelector('[data-history-action="'+id+'"]');
  const expand=button('zoom'),exit=button('exit'),plus=button('zoom-in'),minus=button('zoom-out');
  const output=toolbar.querySelector('output'),pointers=new Map();
  const limit=10,clamp=(v,max)=>Math.min(max,Math.max(-max,v));
  let image,scale=1,x=0,y=0,tap,lastTap;
  const full=()=>!toolbar.hidden;
  function draw(){
    if(!image||!full())return;
    const w=frame.clientWidth,h=frame.clientHeight;
    const ratio=Math.min(w/image.naturalWidth,h/image.naturalHeight)*scale;
    const width=image.naturalWidth*ratio,height=image.naturalHeight*ratio;
    x=clamp(x,Math.max(0,(width-w)/2));
    y=clamp(y,Math.max(0,(height-h)/2));
    image.style.width=width+'px';image.style.height=height+'px';
    image.style.transform='translate(-50%,-50%) translate('+x+'px,'+y+'px)';
    output.value=Math.round(scale*100)+'%';
    minus.disabled=scale<=1;plus.disabled=scale>=limit;
    frame.classList.toggle('jh-zoomed',scale>1);
  }
  function fit(){scale=1;x=y=0;draw()}
  function toggle(on){
    if(on===full()||!image)return;
    dialog.classList.toggle('jh-expanded',on);
    toolbar.hidden=!on;
    expand?.setAttribute('aria-expanded',String(on));
    if(on){
      const row=dialog.querySelector('[data-version-id][aria-pressed=true]');
      toolbar.querySelector('b').textContent=standalone?.title||row.querySelector('b').textContent;
      toolbar.querySelector('small').textContent=standalone?.detail??row.querySelector('small').textContent;
      dialog.setAttribute('aria-labelledby','jh-viewer-title');
      dialog.scrollTop=0;
      fit();exit.focus({preventScroll:true});
    }else{
      dialog.setAttribute('aria-labelledby','je-history-title');
      pointers.clear();tap=lastTap=null;
      image.removeAttribute('style');
      frame.classList.remove('jh-zoomed');
      expand.focus({preventScroll:true});
    }
  }
  function change(factor,from,to=from){
    const next=Math.max(1,Math.min(limit,scale*factor));
    const rect=frame.getBoundingClientRect();
    const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    // Anchor the zoom to the pixel under the pinch midpoint or cursor.
    x=(to?to.x-cx:0)-((from?from.x-cx:0)-x)*next/scale;
    y=(to?to.y-cy:0)-((from?from.y-cy:0)-y)*next/scale;
    scale=next;draw();
  }
  const position=e=>({x:e.clientX,y:e.clientY});
  function gesture(){
    const [a,b]=pointers.values();
    if(!b)return {...a,d:1};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))};
  }
  frame.onpointerdown=e=>{
    if(!image||e.button!==0||pointers.size>=2)return;
    const p=position(e);
    pointers.set(e.pointerId,p);
    if(frame.hasPointerCapture(e.pointerId)||e.isTrusted)frame.setPointerCapture(e.pointerId);
    if(pointers.size===2){
      tap=lastTap=null;toggle(true);
    }else tap={...p,time:Date.now()};
  };
  frame.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const start=gesture(),p=position(e);
    pointers.set(e.pointerId,p);
    if(tap&&Math.hypot(p.x-tap.x,p.y-tap.y)>8)tap=null;
    if(!full())return;
    const end=gesture();
    change(end.d/start.d,start,end);
  };
  frame.onpointerup=frame.onpointercancel=frame.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return;
    if(e.type==='pointerup'&&tap&&Date.now()-tap.time<450){
      if(!full())toggle(true);
      else if(lastTap&&tap.time-lastTap.time<360&&Math.hypot(tap.x-lastTap.x,tap.y-lastTap.y)<32){
        if(scale>1)fit();else change(2.5,tap);
        tap=null;
      }
      lastTap=tap;
    }else lastTap=null;
    tap=null;
  };
  frame.addEventListener('wheel',e=>{
    if(!full())return;
    e.preventDefault();
    change(Math.exp(-e.deltaY*(e.deltaMode===1?.05:.002)),position(e));
  },{passive:false});
  if(expand)expand.onclick=()=>toggle(true);
  exit.onclick=()=>standalone?dialog.close():toggle(false);
  plus.onclick=()=>change(1.5);
  minus.onclick=()=>change(1/1.5);
  button('fit').onclick=fit;
  const observer=new ResizeObserver(draw);observer.observe(frame);
  return {
    setImage(img){
      toggle(false);image=img;if(expand)expand.disabled=!img;
      frame.classList.toggle('jh-interactive',!!img);
      if(img)img.draggable=false;
      if(standalone)toggle(true);
    },
    cancel(){if(!full())return false;toggle(false);return true},
    keydown(e){
      if(!full()||e.ctrlKey||e.metaKey||e.altKey)return;
      const keys={'+':()=>change(1.5),'=':()=>change(1.5),'-':()=>change(1/1.5),'0':fit,
        ArrowUp:()=>{y+=60},ArrowDown:()=>{y-=60},ArrowLeft:()=>{x+=60},ArrowRight:()=>{x-=60}};
      if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]();draw()}
    },
    destroy(){observer.disconnect();pointers.clear()}
  };
}

// A direct preview never opens history or replaces the active artboard.
export async function showPreview(mode,{url,detail}){
  if(!url)throw Error(detail||'There is no visible artwork to preview.');
  const dialog=document.createElement('dialog'),img=new Image();
  let viewer;
  try{
    const title=modes[mode]+' preview';
    img.alt=title;img.src=url;
    await img.decode();
    dialog.id='je-history';
    dialog.innerHTML='<div class="jh-body"><section>'+viewerMarkup+'</section></div>';
    dialog.querySelector('.jh-frame').replaceChildren(img);
    viewer=previewViewer(dialog,{title,detail:detail||''});
    dialog.onkeydown=e=>{e.stopPropagation();viewer.keydown(e)};
    dialog.onkeyup=e=>e.stopPropagation();
    document.body.append(dialog);
    const closed=new Promise(resolve=>{dialog.onclose=resolve});
    dialog.showModal();viewer.setImage(img);
    await closed;
  }finally{
    viewer?.destroy();dialog.remove();
    if(url.startsWith('blob:'))URL.revokeObjectURL(url);
  }
}

// The modal only gets read-only previews. It never mounts a version in the active editor.
export async function showHistory({list,preview,restore,save,download}){
  const dialog=document.createElement('dialog');
  dialog.id='je-history';
  dialog.setAttribute('aria-labelledby','je-history-title');
  dialog.innerHTML=`
    <header>
      ${icon('history')}<div><h2 id="je-history-title">Version history</h2><span>Saved in this browser</span></div>
      <button type="button" data-history-action="save">${icon('named')}Save current version</button>
      <button type="button" data-history-action="close" aria-label="Close version history" autofocus>${icon('close')}</button>
    </header>
    <div class="jh-body">
      <nav aria-label="Saved versions"></nav>
      <section aria-label="Read-only preview">
        <div class="jh-toolbar">
          <div role="group" aria-label="Preview tab">
            ${Object.entries(modes).map(([id,name])=>'<button type="button" data-history-mode="'+id+'">'+name+'</button>').join('')}
          </div>
          <button type="button" data-history-action="zoom" aria-label="Full-screen preview" title="Full-screen preview" aria-expanded="false" disabled>${icon('zoom')}</button>
        </div>
        ${viewerMarkup}
        <div class="jh-detail" role="status"></div>
      </section>
    </div>
    <p class="jh-error" role="alert" hidden></p>
    <footer>
      <strong></strong>
      <button type="button" data-history-action="download" title="Download this version as an unencrypted project">${icon('download')}Download</button>
      <button type="button" data-history-action="restore" class="jh-primary" disabled>Restore version</button>
    </footer>
    <form hidden>
      <div>
        <label>Save current version<input name="version" placeholder="Version name" maxlength="80" autocomplete="off" required></label>
        <p></p>
      </div>
      <button type="button" data-history-action="cancel">Cancel</button>
      <button type="submit" class="jh-primary"></button>
    </form>`;
  const $=selector=>dialog.querySelector(selector);
  const action=id=>$('[data-history-action="'+id+'"]');
  const nav=$('nav'),frame=$('.jh-frame'),detail=$('.jh-detail'),error=$('.jh-error');
  const tabs=[...dialog.querySelectorAll('[data-history-mode]')];
  const form=$('form'),input=$('input'),submit=$('button[type=submit]'),viewer=previewViewer(dialog);
  let selected,mode,serial=0,writing=false,ready=false;
  const closed=new Promise(resolve=>{dialog.onclose=()=>resolve()});
  const fail=e=>{
    error.textContent=e?.message||'Could not load this version.';
    error.hidden=false;
  };
  function controls(){
    action('save').disabled=!selected||writing;
    action('restore').disabled=!ready||writing||selected?.kind==='current';
    action('download').disabled=!selected||writing;
    action('close').disabled=writing;
    for(const el of [$('header'),$('.jh-body'),$('footer')])el.inert=writing||!form.hidden;
    form.inert=writing;
    dialog.setAttribute('aria-busy',String(writing));
  }
  function message(text){
    const p=document.createElement('p');p.setAttribute('role','status');p.textContent=text;frame.replaceChildren(p);
  }
  async function render(){
    if(!selected)return;
    // Ignore any earlier preview that resolves after navigation or close.
    const token=++serial;
    ready=false;controls();
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.historyMode===mode));
    viewer.setImage(null);error.hidden=true;detail.textContent='';
    message('Loading preview…');
    try{
      const result=await preview(selected.id,mode);
      if(token!==serial||!dialog.open)return;
      detail.textContent=result.detail||'';
      if(result.url){
        const img=new Image();
        img.alt=modes[mode]+' preview of '+selected.label;
        img.src=result.url;
        await img.decode();
        if(token!==serial||!dialog.open)return;
        frame.replaceChildren(img);
        viewer.setImage(img);
      }else message('No '+modes[mode]+' preview available');
      ready=true;
    }catch(e){
      if(token!==serial||!dialog.open)return;
      message('Preview unavailable');fail(e);
    }
    controls();
  }
  function choose(item,row){
    if(writing||!form.hidden)return;
    selected=item;
    mode??=document.documentElement.dataset.project==='Parallax'?'vector':modes[item.active]?item.active:'vector';
    for(const other of nav.children){
      other.setAttribute('aria-pressed',String(other===row));
      other.tabIndex=other===row?0:-1;
    }
    $('footer strong').textContent=row.title;
    row.scrollIntoView({block:'nearest'});
    render();
  }
  async function refresh(id){
    const items=await list();
    if(!dialog.open)return;
    if(!items.length)throw Error('No versions are available.');
    nav.replaceChildren();
    for(const item of items){
      const row=document.createElement('button');
      row.type='button';row.dataset.versionId=item.id;
      const type=Object.hasOwn(titles,item.kind)?item.kind:'auto';
      row.innerHTML=icon(type)+'<span><b></b><small></small></span>';
      const name=item.label||titles[type];
      const date=new Date(item.time);
      const when=item.time&&Number.isFinite(date.getTime())?
        dateFormat.format(date)+' · '+timeFormat.format(date):titles[type];
      row.title=name+' · '+when;
      row.querySelector('b').textContent=name;
      row.querySelector('small').textContent=when;
      row.onclick=()=>choose(item,row);
      nav.append(row);
    }
    const i=Math.max(0,items.findIndex(item=>item.id===id));
    nav.children[i].click();
    if(id)nav.children[i].focus();
  }
  nav.onkeydown=e=>{
    const next={ArrowUp:e.target.previousElementSibling,ArrowDown:e.target.nextElementSibling,
      Home:nav.firstElementChild,End:nav.lastElementChild}[e.key];
    if(next instanceof HTMLButtonElement){
      e.preventDefault();next.focus();next.click();
    }
  };
  for(const button of tabs)button.onclick=()=>{
    if(selected&&!writing&&form.hidden){mode=button.dataset.historyMode;render()}
  };
  function prompt(kind){
    const naming=kind==='save',open=!!kind;
    form.hidden=!open;$('footer').hidden=open;error.hidden=true;
    controls();
    if(!open){action(form.dataset.prompt).focus();return}
    form.dataset.prompt=kind;
    $('label').hidden=input.disabled=!naming;
    input.value='';
    $('form p').textContent=naming?'Give your current edits a name.':
      'Restore “'+$('footer strong').textContent+'” across all four tabs? Your current edits will be saved as a separate version first.';
    submit.dataset.historyAction=naming?'create':'confirm';
    submit.textContent=naming?'Save version':'Restore version';
    (naming?input:action('cancel')).focus();
  }
  action('save').onclick=()=>prompt('save');
  action('restore').onclick=()=>prompt('restore');
  action('cancel').onclick=()=>prompt();
  action('close').onclick=()=>dialog.close();
  dialog.oncancel=e=>{
    if(viewer.cancel()){e.preventDefault();return}
    if(writing||!form.hidden)e.preventDefault();
    if(!writing&&!form.hidden)prompt();
  };
  dialog.onkeydown=e=>{e.stopPropagation();viewer.keydown(e)};
  dialog.onkeyup=e=>e.stopPropagation();
  async function perform(task){
    if(writing)return;
    writing=true;controls();error.hidden=true;
    try{return await task()}
    catch(e){fail(e)}
    finally{writing=false;controls()}
  }
  action('download').onclick=()=>perform(()=>download(selected.id));
  form.onsubmit=async e=>{
    e.preventDefault();
    if(writing||form.hidden)return;
    if(form.dataset.prompt==='save'){
      const name=input.value.trim();
      if(!name){fail(Error('Enter a version name.'));input.focus();return}
      const id=await perform(()=>save(name));
      if(!id){input.focus();return}
      prompt();
      try{await refresh(id)}catch(e){fail(e)}
    }else if(ready&&selected.kind!=='current'){
      await perform(async()=>{await restore(selected.id);dialog.close()});
      if(dialog.open)action('cancel').focus();
    }
  };
  document.body.append(dialog);
  try{
    controls();dialog.showModal();
    refresh().catch(e=>{message('Versions unavailable');fail(e)});
    await closed;
  }finally{
    serial++;viewer.destroy();dialog.remove();
  }
}
