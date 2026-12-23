// SPDX-License-Identifier: MIT
const modes={photo:'Photo',vector:'Vector',video:'Video',board:'Idea Board'};
const glyphs={
  history:'M3 4v5h5 M3 9a9 9 0 1 1 .6 7 M12 7v5l3 2',
  close:'M6 6l12 12 M6 18L18 6',
  zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6 M7 10h6 M10 7v6',
  fit:'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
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
          <button type="button" data-history-action="zoom" aria-label="Zoom in" disabled>${icon('zoom')}</button>
        </div>
        <div class="jh-frame" tabindex="-1"><p role="status">Loading versions…</p></div>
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
  const form=$('form'),input=$('input'),submit=$('button[type=submit]'),zoom=action('zoom');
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
  function setZoom(on){
    frame.classList.toggle('jh-zoomed',on);
    frame.tabIndex=on?0:-1;
    zoom.innerHTML=icon(on?'fit':'zoom');
    zoom.title=on?'Fit preview':'Zoom in';
    zoom.setAttribute('aria-label',zoom.title);
    frame.scrollLeft=(frame.scrollWidth-frame.clientWidth)/2;
    frame.scrollTop=(frame.scrollHeight-frame.clientHeight)/2;
  }
  zoom.onclick=()=>setZoom(!frame.classList.contains('jh-zoomed'));
  function message(text){
    const p=document.createElement('p');p.setAttribute('role','status');p.textContent=text;frame.replaceChildren(p);
  }
  async function render(){
    if(!selected)return;
    // Ignore any earlier preview that resolves after navigation or close.
    const token=++serial;
    ready=false;controls();
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.historyMode===mode));
    zoom.disabled=true;setZoom(false);error.hidden=true;detail.textContent='';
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
        zoom.disabled=false;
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
    if(writing||!form.hidden)e.preventDefault();
    if(!writing&&!form.hidden)prompt();
  };
  dialog.onkeydown=e=>e.stopPropagation();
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
    serial++;dialog.remove();
  }
}
