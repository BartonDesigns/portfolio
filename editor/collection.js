// SPDX-License-Identifier: MIT
// The protected starter contains the final sheet plus its own migration map.
// Documents saved after the move are reopened directly, never reassembled.
const pages = p => {
  const v=p?.modes.vector;
  return v?.artboards || (v ? [v] : []);
};
const isOriginal = b => b.folders?.some(f=>f.id==='overview'||/^study-\d\d$/.test(f.id));
const isDirection = f => /^direction-\d\d$/.test(f.id);
const isGrid = b => b.folders?.some(isDirection);
const gridSheet = sheets => sheets.find(b=>isGrid(b)&&b.folders.some(f=>f.id==='overview'))||sheets.find(isGrid);
function overviewHidden(folder){
  if(folder.id==='overview'||isDirection(folder))return false;
  if(/^study-\d\d$/.test(folder.id))return true;
  return !!folder.hidden;
}

// Opening the collection returns to its contact sheet. Keep every layer,
// individual eye, custom folder, other artboard and linked source intact.
export function overviewProject(project){
  const vector=project?.modes?.vector;
  const sheet=gridSheet(vector?.artboards||[]);
  if(!sheet)return project;
  const change=sheet.folders.some(f=>!!f.hidden!==overviewHidden(f));
  if(!change&&project.active==='vector'&&vector.activeArtboard===sheet.id&&!vector.fitAll)return project;
  const artboards=vector.artboards.map(b=>{
    if(b!==sheet||!change)return b;
    const folders=b.folders.map(f=>{
      if(!!f.hidden===overviewHidden(f))return f;
      const next={...f};
      if(f.hidden)delete next.hidden;
      else next.hidden=true;
      return next;
    });
    return {...b,folders};
  });
  const next={...vector,artboards,activeArtboard:sheet.id,fitAll:false};
  return {...project,active:'vector',modes:{...project.modes,vector:next}};
}
const fonts = projects => {
  const parts=new Map();
  for(const project of projects){
    for(const f of project?.modes.vector.fonts||[]){
      const key=f.id+'/'+f.unicode;
      if(parts.has(key)&&parts.get(key).url!==f.url)throw Error('Conflicting embedded fonts.');
      parts.set(key,f);
    }
  }
  return [...parts.values()];
};

// Incorporate recovered changes to properties that still have their original
// values locally. A more recent local edit wins on each conflicting property.
function reconcile(next,local,before){
  const result={...local};
  if(before&&before.type===local.type){
    if(local.text===before.text&&next.text!==before.text)result.text=next.text;
    result.attrs={...local.attrs};
    for(const key of new Set([...Object.keys(before.attrs),...Object.keys(next.attrs)])){
      if(local.attrs[key]!==before.attrs[key])continue;
      if(next.attrs[key]===undefined)delete result.attrs[key];
      else result.attrs[key]=next.attrs[key];
    }
  }
  if(!local.folder||local.folder==='overview')result.folder=next.folder;
  return result;
}

function originalLayers(sheet,source,map){
  const recovered=new Map(sheet.layers.map(l=>[l.boardId,l]));
  const local=new Map(source.layers.map(l=>[l.boardId,l]));
  const layers=[];
  for(const next of sheet.layers){
    const id=next.boardId, l=local.get(id);
    if(!l){
      // The last row, its rules and edits added in the recovery copy are
      // new. Other absent layers may have been deleted deliberately.
      if(map.added.includes(id)||map.placements.some(p=>p.folder===next.folder))layers.push(next);
      continue;
    }
    const merged=reconcile(next,l,map.before[id]);
    if(id===map.header&&l.text===map.fromCaption)merged.text=next.text;
    if(id===map.paper)merged.attrs={...l.attrs,height:next.attrs.height};
    layers.push(merged);
  }
  for(const l of source.layers)if(!recovered.has(l.boardId))layers.push(l);
  return layers;
}

function insertWordmarks(sheet,source,map){
  for(const {folder,group,placement,paper,source:id} of map.placements){
    const combined=isGrid(source);
    if(combined ? !source.folders.some(f=>f.id===folder) : source.id!==id)continue;
    const start=sheet.layers.findIndex(l=>l.folder===folder);
    if(start<0)continue;
    const items=combined?source.layers.filter(l=>l.folder===folder):source.layers.flatMap(l=>{
      if(l.boardId===paper.boardId)return [];
      const attrs={...l.attrs,transform:(placement+' '+(l.attrs.transform||'')).trim()};
      return [{...l,folder:!l.folder||l.folder===group?folder:l.folder,attrs}];
    });
    sheet.layers=sheet.layers.filter(l=>l.folder!==folder||(!combined&&l.boardId===id+'-caption'));
    sheet.layers.splice(start,0,...items);
    if(!combined)for(const f of source.folders||[])if(f.id!==group)sheet.folders.push(f);
  }
}

function mergePins(template,prior,supplement,map){
  const target=new Map(template.map(c=>[c.id,c]));
  const links=new Map(map.placements.flatMap(p=>[
    ['artboard-'+p.source,'group-'+p.folder],['group-'+p.group,'group-'+p.folder]
  ]));
  const cards=[], seen=new Set();
  for(const c of [...prior,...supplement]){
    if(c.mode!=='vector'){cards.push(c);continue}
    const id=links.get(c.id)||c.id.replace(/^group-study-/,'group-direction-');
    const grid=target.get(id);
    if(grid&&c.linked&&!seen.has(id)){
      seen.add(id);
      const position=links.has(c.id)?{x:grid.x,y:grid.y,w:grid.w,h:grid.h}:{};
      cards.push({...c,...position,id,name:grid.name,kind:grid.kind,image:grid.image});
    }else cards.push(links.has(c.id)?{...c,id}:c);
  }
  for(const c of template){
    if(seen.has(c.id)||cards.length>=96)continue;
    const pin={...c};
    while(cards.some(r=>pin.x<r.x+r.w&&pin.x+pin.w>r.x&&pin.y<r.y+r.h&&pin.y+pin.h>r.y))pin.y+=pin.h+24;
    cards.push(pin);
  }
  return cards;
}

export function assembleCollection(starter,original,recent,previous){
  const {migration:map,...project}=starter;
  const sources=[previous,recent,original].filter(Boolean);
  if(!sources.length||!map)return project;
  for(const src of sources)if(src.workspace!==project.workspace)throw Error('Draft belongs to a different workspace.');
  const primary=sources.find(p=>pages(p).some(isOriginal));
  if(primary&&pages(primary).some(isGrid))return primary;
  const marks=sources.find(p=>pages(p).some(b=>isGrid(b)||map.placements.some(m=>m.source===b.id)));
  if(!primary&&!marks)return sources[0];
  const out=structuredClone(project);
  const {vector,board}=out.modes;
  const sheet=vector.artboards[0];
  const source=pages(primary).find(isOriginal);
  if(source){
    sheet.layers=originalLayers(sheet,source,map);
    for(const f of source.folders||[]){
      const dest=sheet.folders.find(r=>r.id===f.id);
      if(!dest)sheet.folders.push(f);
      else if(f.locked)dest.locked=true;
    }
    for(const l of sheet.layers){
      if(l.folder?.startsWith('direction-')&&l.name?.endsWith(' · Caption')&&l.text){
        const f=sheet.folders.find(f=>f.id===l.folder);
        if(f&&l.text.length<=100)f.name=l.text.replace(/\s+\/\s+/,' · ');
      }
    }
  }
  for(const b of pages(marks))insertWordmarks(sheet,b,map);
  // Keep custom extra artboards and user pins. Only the two former
  // wordmark artboards become folders on the sheet.
  for(const src of new Set([primary,marks])){
    for(const b of pages(src)){
      if(b===source||isGrid(b)||map.placements.some(m=>m.source===b.id))continue;
      vector.artboards.push(b);
    }
  }
  vector.fonts=fonts([primary,marks,project]);
  const pins=primary?.modes.board.cards||[];
  const more=marks&&marks!==primary?(marks.modes.board.cards||[]):[];
  board.cards=mergePins(board.cards,pins,more,map);
  for(const mode of ['photo','video']){
    const custom=sources.find(p=>JSON.stringify(p.modes[mode])!==JSON.stringify(project.modes[mode]));
    if(custom)out.modes[mode]=custom.modes[mode];
  }
  return out;
}

// Reopening a previous download should retain edits made to the new row.
export function openCollection(starter,data,current){
  if(pages(data).some(isGrid))return data;
  if(pages(data).some(isOriginal)){
    if(data.modes.vector.artboards)return assembleCollection(starter,null,null,data);
    const extra=pages(current).filter(isGrid);
    const marks=extra.length?{...current,modes:{...current.modes,
      vector:{...current.modes.vector,artboards:extra.map(b=>({...b,folders:b.folders.filter(f=>f.id.startsWith('direction-'))}))},
      board:{cards:[]}}}:null;
    return assembleCollection(starter,data,marks);
  }
  if(starter.migration.placements.some(m=>pages(data).some(b=>b.id===m.source))){
    const out=structuredClone(current);
    const sheet=pages(out).find(isGrid);
    if(!sheet)return assembleCollection(starter,null,data);
    for(const b of pages(data))insertWordmarks(sheet,b,starter.migration);
    out.modes.vector.fonts=fonts([current,data]);
    out.active='vector';
    return out;
  }
  return data;
}

export function mountDirectionPicker({ui,doc,pages,open}){
  const controls=document.createElement('div'),allButton=document.createElement('button');
  controls.className='ve-direction-controls';
  allButton.type='button';
  allButton.className='ve-show-all';
  allButton.title='Show every direction together and fit the artboard';
  allButton.onclick=e=>{e.stopPropagation();open('overview')};
  const picker=document.createElement('select');
  picker.className='ve-direction';
  picker.setAttribute('aria-label','Show or select a direction');
  picker.title='Show or select a direction';
  controls.append(picker,allButton);
  ui.querySelector('.ve-artboard-controls').after(controls);
  picker.onclick=e=>e.stopPropagation();
  picker.onchange=e=>{
    e.stopPropagation();
    if(picker.value)open(picker.value);
  };
  const overview=()=>gridSheet(pages().map(b=>b.doc));
  function paint(){
    const folders=doc().folders||[];
    const sheet=overview();
    allButton.hidden=!sheet;
    if(sheet)allButton.textContent='Show all '+sheet.folders.filter(isDirection).length;
    picker.hidden=folders.length<2;
    controls.hidden=allButton.hidden&&picker.hidden;
    if(picker.hidden)return;
    const grid=isGrid(doc()),visible=folders.filter(f=>!f.hidden);
    const ordered=folders.slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    const directions=ordered.filter(isDirection);
    picker.replaceChildren();
    if(grid){
      picker.add(new Option('All '+directions.length+' directions','overview'));
      const group=document.createElement('optgroup');group.label='Select on artboard';
      group.append(...directions.map(f=>new Option(f.name,f.id)));picker.append(group);
      const studies=document.createElement('optgroup');studies.label='Show separately';
      for(const f of ordered)if(f.id!=='overview'&&!directions.includes(f))studies.append(new Option(f.name,f.id));
      if(studies.children.length)picker.append(studies);
    }else picker.append(...ordered.map(f=>new Option(f.name,f.id)));
    const all=grid&&folders.every(f=>!!f.hidden===overviewHidden(f));
    if(!all&&visible.length!==1)picker.prepend(new Option('Show one direction…',''));
    picker.value=all?'overview':visible.length===1?visible[0].id:'';
  }
  return {paint,overview,overviewHidden};
}
