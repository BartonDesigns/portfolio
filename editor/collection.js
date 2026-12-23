// SPDX-License-Identifier: MIT
// Combine two releases without rebuilding the original stack from a template.
// The local sources stay read-only. The combined draft has its own storage key.
function hasOriginals(project, first) {
  const vector=project?.modes.vector;
  if(!vector)return false;
  const known=new Set(first.folders.map(f=>f.id));
  return (vector.artboards||[vector]).some(b=>b.folders?.some(f=>known.has(f.id)));
}

function fontsFor(boards, sources) {
  const used=new Set(boards.flatMap(b=>b.layers.map(l=>l.attrs['font-family']?.split(',')[0])));
  const parts=new Map();
  for(const font of sources){
    if(!used.has(font.id))continue;
    const key=font.id+'/'+font.unicode;
    if(parts.has(key)&&parts.get(key).url!==font.url)throw Error('Conflicting embedded fonts.');
    parts.set(key,font);
  }
  return [...parts.values()];
}

function combineCards(existing, other) {
  // Preserve original pins, notes, frozen previews and positions. Move the
  // newer group as a unit to the right so none of the old cards are covered.
  if(!other.length)return existing;
  const offset=existing.length?Math.max(...existing.map(c=>c.x+c.w))+22-Math.min(...other.map(c=>c.x)):0;
  const next=[...existing,...other.map(c=>({...c,x:c.x+offset}))];
  if(next.length>96||next.some(c=>Math.abs(c.x)>100000)||
     next.reduce((n,c)=>n+(c.image?.length||0),0)>64*1024*1024)return existing;
  return next;
}

export function assembleCollection(starter,original,recent){
  const template=starter.modes.vector;
  const [first,...rest]=template.artboards;
  const additions=new Set(rest.map(b=>'artboard-'+b.id));
  const cards=starter.modes.board.cards;
  const previous=cards.filter(c=>!additions.has(c.id));
  const extra=cards.filter(c=>additions.has(c.id));
  for(const source of [original,recent]){
    if(source&&source.workspace!==starter.workspace)throw Error('Draft belongs to a different workspace.');
  }
  // The newer page also accepted a downloaded copy of the original project.
  // If it was opened and edited there, it may be the most current copy.
  if(hasOriginals(recent,first)){
    original=recent;
    recent=null;
  }
  if(!original&&!recent)return starter;
  const source=original?.modes.vector;
  if(source?.artboards&&rest.every(b=>source.artboards.some(r=>r.id===b.id)))return original;
  const originalBoards=source?.artboards||[source?
    {...first,view:source.view,layers:source.layers,folders:source.folders||[]}:first];
  const pair=recent?.modes.vector;
  const other=pair?.artboards||[];
  const additional=other.length?[...other]:[];
  const right=rows=>Math.max(...rows.map(b=>b.x+b.view[2]))+120;
  const missing=rest.filter(b=>!additional.some(c=>c.id===b.id));
  if(missing.length){
    const shift=other.length?right(other)-Math.min(...missing.map(b=>b.x)):0;
    for(const b of missing)additional.push({...b,x:b.x+shift});
  }
  const dx=right(originalBoards)-Math.min(...additional.map(b=>b.x));
  const boards=[...originalBoards,...additional.map(b=>({...b,x:b.x+dx}))];
  const fonts=fontsFor(boards,[...source?.fonts||[],...pair?.fonts||[],...template.fonts||[]]);
  const base=original||recent||starter;
  const vector={version:1,artboards:boards,fonts,activeArtboard:originalBoards[0].id,fitAll:false};
  const existing=original?.modes.board.cards??previous;
  const added=[...recent?.modes.board.cards||[]];
  for(const c of extra)if(!added.some(a=>a.id===c.id))added.push(c);
  const board={version:1,cards:combineCards(existing,added)};
  const modes={...base.modes,vector,board};
  // Keep media edits made in the later workspace when the original tab
  // still matches the default. Separate downloads retain both histories.
  if(original&&recent){
    for(const tab of ['photo','video']){
      if(JSON.stringify(original.modes[tab])===JSON.stringify(starter.modes[tab]))modes[tab]=recent.modes[tab];
    }
  }
  return {...base,active:'vector',modes};
}

// Mirror Solo in the document bar so a direction remains reachable even
// when its layers are far below the fold. Keep the user's folder names.
export function mountDirectionPicker({ui,doc,open}) {
  const picker=document.createElement('select');
  picker.className='ve-direction';
  picker.setAttribute('aria-label','Show one direction');
  picker.title='Show one direction';
  ui.querySelector('.ve-artboard-controls').after(picker);
  picker.onclick=e=>e.stopPropagation();
  picker.onchange=e=>{
    e.stopPropagation();
    if(picker.value)open(picker.value);
  };
  return ()=>{
    const folders=doc().folders||[];
    picker.hidden=folders.length<2;
    if(picker.hidden)return;
    const ordered=folders.slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    const visible=ordered.filter(f=>!f.hidden);
    picker.replaceChildren(...ordered.map(f=>new Option(f.name,f.id)));
    if(visible.length!==1)picker.prepend(new Option('Show one direction…',''));
    picker.value=visible.length===1?visible[0].id:'';
  };
}
