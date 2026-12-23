// SPDX-License-Identifier: MIT
import {mountArtboardPanel} from './artboard-panel.js?v=studio-context-1';
import {mountArtboardTool} from './artboard-tool.js?v=studio-context-1';

const limit=64;
const key=()=>crypto.getRandomValues(new Uint32Array(3)).join('-');
const validate=(condition,message='Invalid artboard data.')=>{if(!condition)throw Error(message)};
const position=n=>Number.isFinite(n)&&Math.abs(n)<=1000000;
const validName=s=>typeof s==='string'&&s.trim()&&s.length<=100&&!/[\x00-\x1f]/.test(s);
const sourceKey=id=>'artboard-'+id;
const tidy=n=>Math.round(n*1000)/1000;
const first=()=>({id:'1',name:'Artboard 1',x:0,y:0});
const start=()=>({rows:[first()],active:'1',all:false,explicit:false});

// Each artboard owns a complete local stack. Source IDs are document-wide so
// links to folders and layers survive moves between boards.
export function readArtboards(input,validateVector){
  if(input.artboards===undefined){
    const doc=validateVector(input),state=start();
    if(doc.layers.some(l=>l.boardId===sourceKey('1')))state.active=state.rows[0].id=key();
    return {doc,state};
  }
  validate(input.version===1&&Array.isArray(input.artboards)&&input.artboards.length&&input.artboards.length<=limit);
  validate(input.fitAll===undefined||typeof input.fitAll==='boolean');
  const ids=new Set();
  function claim(id){
    validate(!ids.has(id),'Duplicate artboard or source ID.');
    ids.add(id);
  }
  let count=0;
  const rows=input.artboards.map(row=>{
    const {id,name,x,y}=row||{};
    validate(typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id)&&validName(name)&&position(x)&&position(y));
    claim(sourceKey(id));
    const doc=validateVector({version:1,view:row.view,folders:row.folders,layers:row.layers});
    count+=doc.layers.length;
    validate(count<=1500,'Use up to 1,500 vector layers across artboards.');
    for(const f of doc.folders||[])claim('group-'+f.id);
    for(const layer of doc.layers){
      layer.boardId??='v-'+key();
      claim(layer.boardId);
    }
    return {id,name:name.trim(),x,y,doc};
  });
  const active=input.activeArtboard??rows[0].id;
  const item=rows.find(r=>r.id===active);
  validate(item);
  const doc=item.doc;
  delete item.doc;
  return {doc,state:{rows,active,all:!!input.fitAll,explicit:true}};
}

export function mountArtboards(config){
  const {ui,svg,crop,art,make,doc,setDoc,validateVector,drawOther,render,edit,dirty,
    selected,select,bounds,status,resetTool}=config;
  let state=start(), editing=false;
  const board=svg.parentElement;
  const passive=make('g',{'data-neighbors':''});
  const paper=make('rect',{'data-paper':'',fill:'#fff'});
  const current=()=>state.active;
  const active=()=>state.rows.find(r=>r.id===state.active);
  const contents=row=>row.id===current()?doc():row.doc;
  const documents=()=>state.rows.map(row=>({id:row.id,name:row.name,doc:contents(row)}));
  const layers=()=>state.rows.flatMap(row=>contents(row).layers);
  const items=()=>state.rows.map(({id,name,x,y},index)=>{
    const d=contents(state.rows[index]);
    return {id,name,x,y,w:d.view[2],h:d.view[3],index,count:d.layers.length,active:id===current()};
  });
  const showAll=()=>state.all||editing;
  // The active crop stays in local coordinates, even when every artboard is in view.
  const origin=()=>({x:active().x-doc().view[0],y:active().y-doc().view[1]});
  function layout(){
    const offset=origin();
    return items().filter(r=>showAll()||r.active).map(r=>({...r,x:r.x-offset.x,y:r.y-offset.y}));
  }
  function viewport(){
    if(!showAll())return doc().view;
    const rects=layout();
    const x=Math.min(...rects.map(r=>r.x)),y=Math.min(...rects.map(r=>r.y));
    const w=Math.max(...rects.map(r=>r.x+r.w))-x,h=Math.max(...rects.map(r=>r.y+r.h))-y;
    const gap=editing?Math.max(w,h)*.095:0;
    return [x-gap,y-gap,w+gap*2,h+gap*2];
  }
  function switchTo(id){
    const next=state.rows.find(r=>r.id===id);
    validate(next,'Unknown artboard.');
    if(current()!==id){
      active().doc=doc();
      state.active=id;
      setDoc(next.doc);
      delete next.doc;
      select([]);
    }
  }
  const ready=()=>validate(!dirty(),'Finish the current edit first.');
  const reframe=()=>ui.dispatchEvent(new CustomEvent('studio-fit',{bubbles:true}));
  function choose(id,focus=false){
    ready();
    switchTo(id);
    if(focus){editing=false;state.all=false}
    render();
    if(focus||!showAll())reframe();
  }
  function paint(){
    const all=showAll();
    board.classList.toggle('ve-multiple',all);
    board.classList.toggle('ve-sizing',editing);
    passive.replaceChildren();
    if(!all){passive.remove();paper.remove();return}
    if(passive.parentNode!==svg){
      svg.insertBefore(passive,crop);
      svg.insertBefore(paper,crop);
    }
    for(const r of layout()){
      const box={x:r.x,y:r.y,width:r.w,height:r.h};
      if(r.active){
        for(const [attr,n] of Object.entries(box))paper.setAttribute(attr,n);
        continue;
      }
      const d=state.rows[r.index].doc;
      const surface=make('svg',{...box,viewBox:d.view.join(' '),overflow:'hidden','data-board-target':r.id});
      const [x,y,width,height]=d.view;
      surface.append(make('rect',{x,y,width,height,fill:'#fff'}));
      drawOther(surface,d,r.index);
      passive.append(surface);
    }
  }
  function check(){
    validate(state.rows.length<=limit,'Use up to '+limit+' artboards.');
    validate(layers().length<=1500,'Use up to 1,500 vector layers across artboards.');
    for(const row of state.rows){
      validate(position(row.x)&&position(row.y)&&validName(row.name),'Choose a valid artboard name and position.');
    }
  }
  function modify(fn,fit=false){
    ready();
    edit(()=>{state.explicit=true;fn();check()});
    if(fit)reframe();
  }
  function copyDoc(d){
    const result=structuredClone(d),ids=new Map();
    for(const f of result.folders||[]){
      const id='folder-'+key();
      ids.set(f.id,id);
      f.id=id;
    }
    for(const l of result.layers){
      l.boardId='v-'+key();
      if(l.folder)l.folder=ids.get(l.folder);
    }
    return result;
  }
  function add(duplicate,rect){
    const a=active(),[,,w,h]=doc().view;
    const n=state.rows.length+1;
    const left=Math.max(...items().map(r=>r.x+r.w));
    const {x,y,w:width,h:height}=rect||{x:left+Math.max(40,w*.06),y:a.y,w,h};
    const next={id:key(),name:duplicate?a.name.slice(0,95)+' copy':'Artboard '+n,x:tidy(x),y:tidy(y),
      doc:duplicate?copyDoc(doc()):{version:1,view:[0,0,tidy(width),tidy(height)],layers:[]}};
    state.rows.push(next);
    switchTo(next.id);
    state.all=true;
  }
  function resize({x,y,w,h,moveArtwork}){
    const a=active(),d=doc(),[vx,vy]=d.view;
    validate([x,y,w,h].every(Number.isFinite),'Use numeric artboard values.');
    d.view=[moveArtwork?vx:tidy(vx+x-a.x),moveArtwork?vy:tidy(vy+y-a.y),tidy(w),tidy(h)];
    a.x=tidy(x);a.y=tidy(y);
  }
  function fit(){
    const d=doc(),ids=selected();
    const boxes=(ids.length?ids:d.layers.flatMap((l,i)=>
      l.hidden||d.folders?.some(f=>l.folder===f.id&&f.hidden)?[]:[i])).map(i=>bounds(art.children[i]));
    validate(boxes.length,'Select artwork or add a visible object first.');
    const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
    const w=Math.max(...boxes.map(b=>b.x+b.w))-x,h=Math.max(...boxes.map(b=>b.y+b.h))-y;
    resize({x:active().x+x-d.view[0],y:active().y+y-d.view[1],w:Math.max(1,w),h:Math.max(1,h),moveArtwork:false});
  }
  function send(id){
    const dst=state.rows.find(r=>r.id===id),ids=new Set(selected()),from=doc();
    validate(dst&&dst!==active()&&ids.size,'Choose a selection and another artboard.');
    const to=dst.doc,chosen=from.layers.filter((l,i)=>ids.has(i));
    const keep=new Set(from.folders?.filter(f=>
      chosen.some(l=>l.folder===f.id)&&from.layers.every((l,i)=>l.folder!==f.id||ids.has(i))).map(f=>f.id));
    if(keep.size){
      to.folders=[...to.folders||[],...from.folders.filter(f=>keep.has(f.id))];
      from.folders=from.folders.filter(f=>!keep.has(f.id));
    }
    const dx=to.view[0]-from.view[0],dy=to.view[1]-from.view[1];
    for(const l of chosen){
      if(!keep.has(l.folder))delete l.folder;
      if(dx||dy)l.attrs.transform=('translate('+dx+' '+dy+') '+(l.attrs.transform||'')).trim();
    }
    from.layers=from.layers.filter((l,i)=>!ids.has(i));
    to.layers.push(...chosen);
    switchTo(id);
    select(chosen.map((l,i)=>to.layers.length-chosen.length+i));
  }
  function action(cmd,arg){
    ready();
    if(cmd==='tool'){
      editing=!editing;
      resetTool();
      if(editing)state.all=true;
      render();reframe();svg.focus({preventScroll:true});
      return;
    }
    if(['single','all','fitAll'].includes(cmd)){
      state.all=cmd==='fitAll'?!showAll():cmd==='all';
      if(!state.all)editing=false;
      render();reframe();
      return;
    }
    if(cmd==='delete'){
      validate(state.rows.length>1,'Keep at least one artboard.');
      if(doc().layers.length&&!confirm('Delete “'+active().name+'” and its contents? You can undo this edit.'))return;
    }
    modify(()=>{
      const index=state.rows.indexOf(active());
      if(cmd==='add'||cmd==='duplicate')add(cmd==='duplicate');
      else if(cmd==='delete'){
        switchTo((state.rows[index+1]||state.rows[index-1]).id);
        state.rows.splice(index,1);
        if(state.rows.length===1)state.all=false;
      }else if(cmd==='rename')active().name=arg.trim();
      else if(cmd==='up'||cmd==='down'){
        const to=index+(cmd==='up'?-1:1);
        if(state.rows[to])state.rows.splice(to,0,...state.rows.splice(index,1));
      }else if(cmd==='resize')resize(arg);
      else if(cmd==='fit')fit();
      else if(cmd==='send')send(arg);
      else throw Error('Unknown artboard action.');
    },!['rename','up','down'].includes(cmd));
  }
  function guarded(fn){
    return (...args)=>{try{return fn(...args)}catch(err){status(err.message);panel.paint()}};
  }
  const panel=mountArtboardPanel({ui,items,current,editMode:()=>editing,showAll,
    choose:guarded(choose),action:guarded(action),status});
  let startAt;
  board.addEventListener('pointerdown',()=>{startAt=origin()},true);
  const globalRect=rect=>{
    const offset=startAt||origin();
    return {...rect,x:rect.x+offset.x,y:rect.y+offset.y};
  };
  const handles=mountArtboardTool({board,svg,layout,enabled:()=>editing,
    activate:guarded(choose),dirty,status,
    create:guarded(rect=>modify(()=>add(false,globalRect(rect)),true)),
    commit:guarded((id,rect,op)=>modify(()=>{
      const target=globalRect(rect);
      switchTo(id);
      if(op==='duplicate')add(true,target);
      else resize({...target,moveArtwork:op==='move'&&ui.querySelector('[data-artboard-field="moveArtwork"]')?.checked!==false});
    },true))
  });
  function leave(){
    if(editing){editing=false;handles.cancel();render()}
  }
  function target(node){
    const owner=node.closest?.('[data-board-target]');
    if(!owner||dirty())return node;
    const index=node.dataset.passiveIndex;
    switchTo(owner.dataset.boardTarget);
    render();
    return index===undefined?paper:art.children[+index];
  }
  function save(){
    if(!state.explicit&&state.rows.length===1)return validateVector(doc());
    check();
    return {version:1,activeArtboard:current(),fitAll:state.all,artboards:state.rows.map(row=>{
      const {id,name,x,y}=row;
      const {view,folders,layers}=validateVector(contents(row));
      return {id,name,x,y,view,layers,...(folders?{folders}:{})};
    })};
  }
  return {action,choose,layout,viewport,paint,documents,layers,save,check,target,current,
    active,sourceKey,leave,editing:()=>editing,explicit:()=>state.explicit,
    sidebar:()=>panel.paint(),handles:()=>handles.paint(),
    snapshot:()=>state,restore:next=>{state=next||start()},
    prepare:input=>readArtboards(input,validateVector),
    cancel:()=>handles.cancel(),destroy:()=>handles.destroy()};
}
