// SPDX-License-Identifier: MIT
// Folder membership lives on layers. A folder's flags never overwrite the
// flags on a child, so hiding then showing a folder restores its exact state.
export function validatedFolders(raw){
  if(raw===undefined)return [];
  if(!Array.isArray(raw)||raw.length>256)throw Error('Use up to 256 vector folders.');
  const ids=new Set();
  return raw.map(row=>{
    const {id,name}=row||{};
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(id)||ids.has(id)||
       typeof name!=='string'||!name.trim()||name.length>100||/[\x00-\x1f]/.test(name))throw Error('Invalid vector folder.');
    ids.add(id);
    const folder={id,name:name.trim()};
    for(const flag of ['hidden','locked','collapsed']){
      if(row[flag]!==undefined&&typeof row[flag]!=='boolean')throw Error('Invalid vector folder state.');
      if(row[flag])folder[flag]=true;
    }
    return folder;
  });
}
export function folderFor(data,l){
  return l?.folder&&data.folders?.find(f=>f.id===l.folder);
}
export function visibleArtwork(data){
  return {...data,layers:data.layers.filter(l=>!l.hidden&&!folderFor(data,l)?.hidden)};
}
export function putInFolder(data,indices,id){
  const members=new Set(indices);
  const moving=data.layers.filter((l,i)=>members.has(i));
  const remaining=data.layers.filter((l,i)=>!members.has(i));
  let target=id?remaining.findLastIndex(l=>l.folder===id):-1;
  if(target===-1)target=indices.at(-1)-(moving.length-1)-1;
  for(const l of moving){
    if(id)l.folder=id;
    else delete l.folder;
  }
  remaining.splice(target+1,0,...moving);
  data.layers=remaining;
  return moving.map((_,i)=>target+1+i);
}
export function mountFolders({ui,doc,edit,selected,select,icon,pane,status,pin}){
  const stack=ui.querySelector('.ve-stack'),list=stack.querySelector('.ve-list');
  const bar=document.createElement('div');bar.className='ve-folder-bar';
  bar.innerHTML='<button type="button" data-fn="new">+ Folder</button><button type="button" data-fn="group">Group</button><button type="button" data-fn="ungroup">Ungroup</button>';
  const move=document.createElement('select');
  move.setAttribute('aria-label','Move selection to folder');move.className='ve-folder-move';
  list.before(bar,move);
  const members=f=>doc().layers.flatMap((l,i)=>l.folder===f.id?[i]:[]);
  function create(group){
    const data=doc(),indices=group?selected():[];
    if(group&&!indices.length)throw Error('Select artwork to group.');
    const id='folder-'+crypto.getRandomValues(new Uint32Array(2)).join('-');
    edit(()=>{
      data.folders??=[];
      data.folders.push({id,name:'Folder '+(data.folders.length+1)});
      if(group)select(putInFolder(data,indices,id));
    });
    pane('layers');
    const input=list.querySelector('[data-folder="'+id+'"] input');
    input?.focus();input?.select();
  }
  function ungroup(){
    const data=doc(),ids=new Set(selected().map(i=>data.layers[i].folder).filter(Boolean));
    if(!ids.size)throw Error('Select artwork inside a folder.');
    edit(()=>{
      for(const l of data.layers)if(ids.has(l.folder))delete l.folder;
      data.folders=data.folders.filter(f=>!ids.has(f.id));
    });
  }
  function attempt(fn){
    try{fn()}catch(err){status(err.message)}
  }
  bar.onclick=e=>{
    e.stopPropagation();
    const cmd=e.target.dataset.fn;
    if(cmd)attempt(()=>cmd==='ungroup'?ungroup():create(cmd==='group'));
  };
  move.onchange=()=>attempt(()=>{
    const id=move.value,indices=selected(),data=doc();
    if(!indices.length||id==='choose')return;
    edit(()=>{
      const f=data.folders?.find(f=>f.id===id);
      if(f?.locked)throw Error('Unlock that folder before moving artwork.');
      const moved=putInFolder(data,indices,id);
      select(f?.hidden?[]:moved);
      if(f)delete f.collapsed;
    });
  });
  function header(f){
    const row=document.createElement('div');row.className='ve-folder';row.dataset.folder=f.id;
    row.dataset.muted=String(!!f.hidden);
    const action=(label,glyph,fn)=>{
      const b=document.createElement('button');
      b.type='button';b.title=label;b.setAttribute('aria-label',label);
      if(typeof glyph==='string')b.textContent=glyph;else b.append(glyph);
      b.onclick=e=>{e.stopPropagation();attempt(()=>fn(e))};
      row.append(b);return b;
    };
    const toggle=action((f.collapsed?'Expand ':'Collapse ')+f.name,icon(f.collapsed?'closed':'open'),()=>{
      f.collapsed=!f.collapsed;
      row.parentElement.querySelectorAll('[data-owner="'+f.id+'"]').forEach(child=>child.hidden=f.collapsed);
      toggle.replaceChildren(icon(f.collapsed?'closed':'open'));
      toggle.setAttribute('aria-expanded',String(!f.collapsed));
      toggle.title=(f.collapsed?'Expand ':'Collapse ')+f.name;
      toggle.setAttribute('aria-label',toggle.title);
    });
    toggle.setAttribute('aria-expanded',String(!f.collapsed));
    const input=document.createElement('input');input.value=f.name;input.maxLength=100;
    input.setAttribute('aria-label','Folder name');input.title=f.name;
    input.onchange=()=>{const name=input.value.trim();if(name&&name!==f.name)attempt(()=>edit(()=>f.name=name));else input.value=f.name};
    input.onkeydown=e=>{if(e.key==='Enter')input.blur();if(e.key==='Escape'){input.value=f.name;input.blur()}};
    row.append(input);

    const solo=()=>edit(()=>{
      for(const other of doc().folders)other.hidden=other.id!==f.id;
      select([]);
    });
    const count=members(f).length;
    if(count){
      if(pin){
        const button=action('Link '+f.name+' to Idea Board','',()=>pin(f));
        button.className='ve-pin';
        button.innerHTML='<svg class="je-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 15l6-6m-3 8-2 2a5 5 0 0 1-7-7l3-3m12 6 3-3a5 5 0 0 0-7-7l-2 2"/></svg>';
        row.classList.add('ve-pinnable');
      }
      const only=action('Show only '+f.name,'Solo',solo);only.className='ve-solo';
    }else action('Delete empty folder '+f.name,'×',()=>edit(()=>{doc().folders=doc().folders.filter(x=>x.id!==f.id)}));
    const eye=action((f.hidden?'Show ':'Hide ')+f.name,icon(f.hidden?'hidden':'eye'),e=>{
      if(e.altKey)return solo();
      edit(()=>{f.hidden=!f.hidden;select(selected().filter(i=>doc().layers[i].folder!==f.id))});
    });
    eye.dataset.folderVisibility=f.id;eye.setAttribute('aria-pressed',String(!f.hidden));
    action((f.locked?'Unlock ':'Lock ')+f.name,icon(f.locked?'locked':'unlocked'),()=>{
      edit(()=>{f.locked=!f.locked;select(selected().filter(i=>doc().layers[i].folder!==f.id))});
    });
    return row;
  }
  function paint(){
    const data=doc(),folders=data.folders||[],indices=selected();
    bar.querySelector('[data-fn=group]').disabled=!indices.length;
    bar.querySelector('[data-fn=ungroup]').disabled=!indices.some(i=>data.layers[i]?.folder);
    move.hidden=!indices.length||!folders.length;
    move.replaceChildren(new Option('Move selection to…','choose'),new Option('Top level',''));
    for(const f of folders)move.add(new Option(f.name,f.id));
    if(!folders.length)return;
    const rows=[...list.children],seen=new Set();
    const fragment=document.createDocumentFragment();
    function add(f){
      seen.add(f.id);fragment.append(header(f));
      for(const row of rows)if(data.layers[+row.dataset.row].folder===f.id){
        row.dataset.owner=f.id;row.hidden=!!f.collapsed;
        row.dataset.muted=String(!!(f.hidden||data.layers[+row.dataset.row].hidden));
        fragment.append(row);
      }
    }
    for(const f of [...folders].reverse())if(!members(f).length)add(f);
    for(const row of rows){
      const f=folderFor(data,data.layers[+row.dataset.row]);
      if(!f)fragment.append(row);
      else if(!seen.has(f.id))add(f);
    }
    list.replaceChildren(fragment);
  }
  return {paint,createFolder:()=>create(false),group:()=>create(true),ungroup};
}
