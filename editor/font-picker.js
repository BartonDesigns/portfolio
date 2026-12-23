// SPDX-License-Identifier: MIT
import {FontStore,fontAttrs,fontId,fontCSS,parseFontCSS} from './font-store.js?v=studio-fonts-1';

const systems=[
  ['Arial','Arial, sans-serif'],['Georgia','Georgia, serif'],['Helvetica','Helvetica, Arial, sans-serif'],
  ['Times New Roman','Times New Roman, serif'],['Trebuchet MS','Trebuchet MS, sans-serif'],
  ['Verdana','Verdana, sans-serif'],['Courier New','Courier New, monospace'],
  ['System UI','system-ui'],['Serif','serif'],['Sans serif','sans-serif'],['Monospace','monospace']
].map(([family,stack])=>({family,stack,source:'System',normal:[400,700],italic:[400,700]}));
const categories={'sans-serif':'Sans serif',serif:'Serif',display:'Display',handwriting:'Handwriting',monospace:'Monospace'};
const names=['','Thin','Extra light','Light','Regular','Medium','Semibold','Bold','Extra bold','Black','Ultra black'];
const label=w=>(names[w/100]||'Weight')+' '+w;
const weightOf=a=>a['font-weight']==='bold'?700:Number(a['font-weight'])||400;
const firstName=a=>a['font-family']?.split(',')[0].replace(/['"]/g,'').trim()||'System UI';
const nearest=(options,w)=>options.reduce((a,b)=>Math.abs(b-w)<Math.abs(a-w)?b:a);
let catalog;
async function directory(){
  if(!catalog)catalog=fetch(new URL('./google-fonts.json?v=studio-fonts-1',import.meta.url))
    .then(r=>r.json()).then(rows=>rows.map(([family,category,normal,italic,range])=>
      ({family,source:'Google',category,normal,italic,range}))).catch(err=>{catalog=null;throw err});
  return catalog;
}
function weights(item,style){
  const result=new Set(item[style]);
  if(result.size&&item.range){
    const [min,max]=item.range;
    result.add(min);result.add(max);
    for(let n=100;n<=1000;n+=100)if(n>=min&&n<=max)result.add(n);
  }
  return [...result].sort((a,b)=>a-b);
}
function sourceLabel(item){
  if(item.source==='Google')return item.lookup?'Try on Google Fonts':categories[item.category]||'Google Fonts';
  if(item.source==='Imported')return item.source+' · '+item.face.weight+(item.face.style==='italic'?' italic':'');
  return item.source;
}
function variantSelect(select,item,style,w){
  select.replaceChildren();
  for(const s of ['normal','italic']){
    const options=weights(item,s);
    if(s===style&&item.range&&w>=item.range[0]&&w<=item.range[1]&&!options.includes(w))options.push(w);
    for(const n of options.sort((a,b)=>a-b))select.add(new Option(label(n)+(s==='italic'?' italic':''),s+'-'+n));
  }
  select.value=style+'-'+w;
  select.disabled=select.options.length<2;
}
const template=`
  <header><h2>Fonts</h2><button type="button" class="fp-import">Import fonts</button>
    <input type="file" hidden multiple accept=".ttf,.otf,.woff,.woff2" aria-label="Import font files">
    <button type="button" class="fp-close" aria-label="Close fonts">×</button></header>
  <div class="fp-filter">
    <input class="fp-query" type="search" maxlength="96" placeholder="Search fonts" aria-label="Search fonts" autocomplete="off" spellcheck="false" autofocus>
    <select aria-label="Filter fonts"><option value="">All fonts</option><option>Imported</option><option>System</option><option value="Google">Google Fonts</option>
    ${Object.entries(categories).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('')}</select>
  </div>
  <div class="fp-count" role="status"></div>
  <div class="fp-list" role="group" aria-label="Font families"></div>
  <div class="fp-preview">
    <div class="fp-name"></div><input aria-label="Font preview" class="fp-sample" maxlength="240" dir="auto">
    <div class="fp-controls"><select aria-label="Font style"></select>
    <input class="fp-weight" type="number" aria-label="Variable weight" step="1" hidden>
    <button type="button" class="fp-use">Use font</button></div>
    <div class="fp-note" role="status"></div>
  </div>`;

export function mountFonts(root,{current,commit,refresh,status}){
  const store=new FontStore();
  const dialog=document.createElement('dialog');
  dialog.className='je-fonts';dialog.setAttribute('aria-label','Choose a font');dialog.innerHTML=template;
  root.append(dialog);
  const $=s=>dialog.querySelector(s);
  const list=$('.fp-list'),search=$('.fp-query'),filter=$('.fp-filter select'),note=$('.fp-note');
  const sample=$('.fp-sample'),variant=$('.fp-controls select'),numeric=$('.fp-weight'),use=$('.fp-use');
  const input=$('[type=file]'),trigger=root.querySelector('.ve-font'),summary=root.querySelector('.ve-font-style');
  let google=[],results=[],chosen=null,weight=400,style='normal',ticket=0,activeFace=null,target,loadError=false;
  const keep=new Set();
  function local(){
    return [...store.faces.values()].filter(f=>f.id.startsWith('JSFL')).map(face=>({
      family:face.family,source:'Imported',face,normal:[],italic:[],[face.style]:[face.weight],range:face.range
    }));
  }
  function describe(attrs){
    const face=store.faces.get(fontId(attrs));
    if(face){
      if(face.id.startsWith('JSFL'))return local().find(item=>item.face===face);
      return google.find(f=>f.family===face.family)||{
        family:face.family,source:'Google',normal:[],italic:[],[face.style]:[face.weight]};
    }
    const family=firstName(attrs);
    return systems.find(f=>f.family===family||f.stack===attrs['font-family'])||
      {family,stack:attrs['font-family'],source:'System',normal:[400,700],italic:[400,700]};
  }
  function update(attrs){
    const item=describe(attrs);
    trigger.querySelector('span').textContent=item.family;
    trigger.title='Choose font · '+item.family;
    summary.textContent=label(weightOf(attrs))+(attrs['font-style']==='italic'?' italic':'');
  }
  function message(text,error=false){
    note.textContent=text;note.classList.toggle('fp-error',error);
  }
  function selected(item){
    return item.family===chosen?.family&&item.source===chosen.source&&item.face===chosen.face;
  }
  function drawMore(){
    const start=list.childElementCount;
    for(const item of results.slice(start,start+64)){
      const b=document.createElement('button'),name=document.createElement('span'),meta=document.createElement('small');
      name.textContent=item.family;meta.textContent=sourceLabel(item);
      if(item.face)name.style.fontFamily=store.cssName(item.face);
      else if(item.stack)name.style.fontFamily=item.stack;
      b.type='button';b.setAttribute('aria-pressed',String(selected(item)));
      b.append(name,meta);b.onclick=()=>choose(item);list.append(b);
    }
  }
  function render(){
    const query=search.value.trim(),q=query.toLowerCase(),f=filter.value;
    const match=item=>!f||f===item.source||f===item.category;
    results=[...local(),...systems,...google].filter(item=>match(item)&&item.family.toLowerCase().includes(q));
    if(q){
      const rank=item=>item.family.toLowerCase()===q?0:item.family.toLowerCase().startsWith(q)?1:2;
      results.sort((a,b)=>rank(a)-rank(b));
    }
    const count=results.length;
    // Exact-name lookup also reaches new releases between catalog updates.
    if((!f||f==='Google')&&/^[a-z0-9][a-z0-9 -]{1,95}$/i.test(query)&&
       !results.some(i=>i.source==='Google'&&i.family.toLowerCase()===q)){
      results.push({family:query,source:'Google',normal:[400],italic:[],lookup:true});
    }
    $('.fp-count').textContent=loadError?'Directory unavailable. Import a file or enter an exact family name.':
      count?count.toLocaleString()+' '+(count===1?'font':'fonts')+(f?'':' · '+google.length.toLocaleString()+' Google families'):
      f==='Imported'?'Import TTF, OTF, WOFF or WOFF2 files.':'No matches in the directory.';
    list.replaceChildren();list.scrollTop=0;drawMore();
  }
  function releasePreviews(except){
    for(const [id,face] of store.faces)if(id!==except&&id.startsWith('JSFG')&&!keep.has(id)&&!face.pending)store.remove(id);
  }
  async function preview(){
    const serial=++ticket,item=chosen;
    activeFace=null;use.disabled=true;
    sample.style.fontFamily='system-ui';sample.style.fontWeight=weight;sample.style.fontStyle=style;
    message(item.source==='Google'?'Loading '+item.family+'…':'');
    try{
      const face=item.face||(item.stack?{...item,style,weight}:await store.google(item.family,weight,style,sample.value+target.text));
      if(serial!==ticket||!dialog.open){if(!dialog.open)releasePreviews();return}
      activeFace=face;releasePreviews(face.id);
      sample.style.fontFamily=face.id?store.cssName(face):face.stack;
      use.disabled=false;
      message(item.source==='Google'?'Google Fonts · Only font requests leave this browser.':
        item.face?'Imported · Projects and SVGs include this font file.':'System font · Appearance depends on the device.');
    }catch(err){if(serial===ticket)message(err.message,true)}
  }
  function choose(item,w=weight,s=style){
    chosen=item;
    style=item[s].length?s:(s==='normal'?'italic':'normal');
    weight=item.range&&w>=item.range[0]&&w<=item.range[1]?w:nearest(weights(item,style),w);
    variantSelect(variant,item,style,weight);
    numeric.hidden=!item.range;
    if(item.range){
      [numeric.min,numeric.max]=item.range;numeric.value=weight;
      numeric.title='Weight '+numeric.min+'–'+numeric.max;
    }
    $('.fp-name').textContent=item.family+' · '+(item.source==='Google'?'Google Fonts':item.source);
    [...list.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(selected(results[i]))));
    preview();
  }
  function open(){
    target=current();
    if(!target)return;
    search.value='';filter.value='';sample.value=(target.text||'The quick brown fox').slice(0,240);
    const attrs=target.attrs;
    dialog.showModal();render();
    choose(describe(attrs),weightOf(attrs),attrs['font-style']||'normal');
    directory().then(rows=>{
      google=rows;loadError=false;
      if(!dialog.open)return;
      render();
      if(chosen.source==='Google'&&!chosen.category){
        const found=google.find(f=>f.family===chosen.family);
        if(found)choose(found);
      }
    }).catch(()=>{loadError=true;if(dialog.open)render()});
  }
  async function importFiles(files,show=true){
    const imported=[],failed=[];
    for(const file of files){
      try{imported.push(await store.importLocal(file))}
      catch(err){failed.push(err.message)}
    }
    if(!imported.length)throw Error(failed[0]||'Choose a font file.');
    if(show&&!dialog.open)open();
    if(dialog.open){
      search.value='';filter.value='Imported';render();
      const face=imported[0];choose(results.find(i=>i.face===face),face.weight,face.style);
      if(failed.length)message(failed.length+' skipped. '+failed[0],true);
    }
    return imported.length;
  }
  trigger.onclick=e=>{e.stopPropagation();open()};
  dialog.onclick=e=>{
    e.stopPropagation();
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  dialog.onclose=()=>{if(!dialog.open){ticket++;releasePreviews()}};
  $('.fp-close').onclick=()=>dialog.close();
  $('.fp-import').onclick=()=>{input.value='';input.click()};
  input.onchange=()=>{if(input.files.length)importFiles(input.files,false).catch(err=>message(err.message,true))};
  search.oninput=filter.onchange=render;
  list.onscroll=()=>{if(list.scrollTop+list.clientHeight>list.scrollHeight-180)drawMore()};
  variant.onchange=()=>{const [s,w]=variant.value.split('-');choose(chosen,+w,s)};
  numeric.onchange=()=>{if(numeric.value&&numeric.checkValidity())choose(chosen,+numeric.value);else numeric.value=weight};
  sample.oninput=()=>{
    if(activeFace?.id?.startsWith('JSFG')){
      const serial=ticket;
      store.ensure(activeFace,sample.value).catch(err=>{if(serial===ticket)message(err.message,true)});
    }
  };
  use.onclick=()=>{
    if(!activeFace||use.disabled)return;
    try{
      const selection=current();
      if(!selection||selection.attrs!==target.attrs)throw Error('The selection changed. Close Fonts and select the text again.');
      commit(fontAttrs(activeFace,weight));
      if(activeFace.id)keep.add(activeFace.id);
      dialog.close();
    }catch(err){message(err.message,true)}
  };
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.isComposing)return;
    if(e.key==='Enter'&&e.target===search){e.preventDefault();list.firstChild?.click();return}
    if(e.target!==search&&!list.contains(e.target))return;
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    e.preventDefault();
    const next=e.key==='ArrowDown'?(e.target===search?list.firstChild:e.target.nextElementSibling):e.target.previousElementSibling;
    (next||search).focus();
  };
  return {
    open,update,importFiles,parseFontCSS,
    style(node,attrs){
      const face=store.faces.get(fontId(attrs));
      if(face)node.style.fontFamily=store.cssName(face)+', sans-serif';
    },
    async restore(parts,layers){
      await store.restore(parts||[],layers);
      for(const p of parts||[])keep.add(p.id);
    },
    async save(layers){return store.collect(layers)},
    async css(layers){return fontCSS(await store.collect(layers.filter(l=>!l.hidden)))},
    ensure(l){
      const face=store.faces.get(fontId(l.attrs));
      if(!face?.id.startsWith('JSFG')||!l.text)return;
      if(![...l.text].some(c=>!face.seen.has(c.codePointAt(0))))return;
      store.ensure(face,l.text).then(refresh).catch(e=>status(e.message));
    },
    destroy(){if(dialog.open)dialog.close();store.destroy();dialog.remove()}
  };
}
