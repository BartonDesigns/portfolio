// SPDX-License-Identifier: MIT
// Context-only commands sit beside the very same actions used by the menu
// bar. The object clipboard, undo stacks and keyboard bindings are shared.
const item=(name,action,enabled=true,key='')=>({name,action,enabled,key});
const branch=(name,items,heading)=>({name,items,heading,enabled:items.some(i=>i?.enabled)});
const enabled=(root)=>[...root.querySelectorAll('button:enabled')];
const input='input,select,textarea,[contenteditable],[role=textbox],[role=combobox]';
const outside=(v,limit)=>Math.max(6,Math.min(v,limit-6));

function transformDialog({modal,editor,run},kind,anchors=false){
  const move=kind==='move',scale=kind==='scale';
  const title=move?(anchors?'Move anchors':'Move'):scale?'Scale':'Rotate';
  const dialog=modal(title),form=document.createElement('form');
  const fields=move?['Horizontal','Vertical']:scale?['Width (%)','Height (%)']:['Angle (°)'];
  const boxes=fields.map((name,i)=>{
    const label=document.createElement('label'),field=document.createElement('input');
    label.textContent=name;
    field.type='number';field.step='any';field.required=true;
    field.min=scale?'0.01':'-1000000';field.max=scale?'10000':'1000000';
    field.value=scale?100:move?0:15;field.autofocus=i===0;
    label.append(field);form.append(label);
    return field;
  });
  if(scale){
    const label=document.createElement('label'),lock=document.createElement('input');
    label.className='je-proportions';lock.type='checkbox';lock.checked=true;
    label.append(lock,document.createTextNode('Keep proportions'));form.append(label);
    boxes.forEach((box,i)=>box.oninput=()=>{if(lock.checked)boxes[1-i].value=box.value});
    lock.onchange=()=>{if(lock.checked)boxes[1].value=boxes[0].value};
  }
  const submit=document.createElement('button');
  submit.textContent='Apply';submit.type='submit';form.append(submit);
  form.onsubmit=e=>{
    e.preventDefault();
    const [a,b=0]=boxes.map(n=>n.valueAsNumber);
    dialog.close();run(()=>editor.numericTransform(kind,a,b));
  };
  dialog.append(form);dialog.showModal();boxes[0].select();
}
function entries(config,context){
  const {panel,editor:ed,pin,clip}=config;
  const {kind,where,folder,parent}=context;
  // Hit testing may just have changed the selection. Resolve all commands
  // now so they get the current IDs, enabled states and inspector buttons.
  const groups=config.actions('Object');
  const commands=Object.values(groups).flat();
  const find=name=>commands.find(i=>i?.name===name);
  const row=selector=>panel.querySelector(selector);
  const command=(name,id,key='')=>item(name,()=>ed.command(id),!row('[data-c="'+id+'"]')?.disabled,key);
  const start=[find('Undo'),find('Redo'),null];
  const pasteHere=item('Paste here',()=>ed.paste(clip.layers,where.x-clip.x,where.y-clip.y),!!clip&&!!where);
  const pasteInPlace=find('Paste in place');
  const reveal=(name,selector)=>({...item(name,()=>{
    const field=row(selector);field.focus();field.select?.();
  }),panel:true});
  const folderButtons=f=>{
    const header=row('.ve-folder[data-folder="'+f.id+'"]');
    const toggle=(label,key)=>item(label,()=>header.querySelector(key).click(),!!header?.querySelector(key));
    return [
      toggle('Solo','.ve-solo'),
      toggle(f.hidden?'Show folder':'Hide folder','[data-folder-visibility]'),
      toggle(f.locked?'Unlock folder':'Lock folder','[data-folder-visibility] + button')
    ];
  };
  const boards=ed.artboards, owner=boards?.current();
  const sheets=boards?.documents()||[];
  const destinationsByBoard=sheets.filter(s=>s.id!==owner).map(s=>item(s.name,()=>boards.action('send',s.id)));
  if(kind==='artboard')return [
    find('Fit artboard'),find('Fit all artboards'),
    item('Artboard settings…',()=>{
      if(!boards.editing())boards.action('tool');
      row('[data-artboard-field=name]').select();
    }),null,
    find('New artboard'),find('Duplicate artboard'),
    item('Delete artboard',()=>boards.action('delete'),sheets.length>1),null,
    item('Link artboard to Idea Board',()=>pin(true,[boards.sourceKey(owner)]),boards.explicit()&&!!boards.layers().length),
    find('Export SVG'),find('Export PNG')
  ];
  if(kind==='drawing')return [...start,
    command('Finish path','finish','Enter'),command('Close path','close'),command('Cancel path','cancel-path','Esc')];
  if(kind==='folder'){
    const prefix='.ve-folder[data-folder="'+folder.id+'"] ';
    const toggle=row(prefix+'[aria-expanded]');
    return [
      item('Select contents',()=>ed.selectIndices(folder.available),!!folder.available.length),
      item(folder.collapsed?'Expand folder':'Collapse folder',()=>toggle.click()),
      ...folderButtons(folder),null,
      reveal('Rename folder…',prefix+'input'),
      item('Duplicate folder',()=>ed.folderAction(folder.id,'duplicate')),
      item('Ungroup',()=>ed.folderAction(folder.id,'ungroup'),!folder.locked&&!!folder.count),
      ...(!folder.count?[item('Delete empty folder',()=>row(prefix+'[data-folder-visibility]').previousElementSibling.click(),!folder.locked)]:[]),null,
      item('Link folder to Idea Board',()=>pin(true,[folder.key]),!!folder.count),
      item('Copy snapshot to Idea Board',()=>pin(false,[folder.key]),!!folder.count)
    ];
  }
  if(kind==='blocked'){
    const target='.ve-layer[data-row="'+context.index+'"] ';
    const toggle=(label,flag)=>item(label,()=>row(target+'[data-action="'+flag+'"]').click(),!parent?.locked);
    return [
      toggle(context.item.hidden?'Show layer':'Hide layer','hidden'),
      toggle(context.item.locked?'Unlock layer':'Lock layer','locked'),
      ...(parent?[null,...folderButtons(parent)]:[]),null,
      item('Link layer to Idea Board',()=>pin(true,[context.boardId]))
    ];
  }
  if(kind==='blank')return [
    ...start,...(where?[pasteHere]:[find('Paste')]),pasteInPlace,null,
    {...find('All'),name:'Select all'},...(context.hasSelection?[find('Deselect')]:[]),
    ...(context.locked?[find('Unlock all')]:[]),...(context.hidden?[find('Show all')]:[]),
    find('New layer folder'),null,
    find('New artboard'),find('Duplicate artboard'),find('Fit artboard'),find('Fit all artboards'),find('Zoom in'),find('Zoom out'),find('Outline'),find('Snap to objects'),find('Artboard tool')
  ];
  const transform=kind=>item(kind[0].toUpperCase()+kind.slice(1)+'…',()=>transformDialog(config,kind));
  if(kind==='anchor')return [
    ...start,
    item('Move anchors…',()=>transformDialog(config,'move',true)),
    find('Add anchor after selection'),find('Remove anchor'),null,
    command('Smooth','smooth'),command('Corner','corner'),
    {...command('Link handles','link'),checked:row('[data-c=link]').getAttribute('aria-pressed')==='true',enabled:context.points===1},
    null,find('Selection'),find('Deselect'),find('Link selection to Idea Board')
  ];
  const pasteOptions=branch('Paste options',[
    ...(where?[pasteHere]:[]),pasteInPlace,
    find('Paste in front'),find('Paste in back')
  ]);
  const align=[['Left','left'],['Center horizontally','center'],['Right','right'],
    ['Top','top'],['Center vertically','middle'],['Bottom','bottom']];
  if(context.count>2)align.push(['Distribute horizontally','space-x'],['Distribute vertically','space-y']);
  const select=[find('Same fill color'),find('All text objects'),find('Inverse selection'),find('Deselect')];
  if(parent)select.unshift(item('Folder contents',()=>ed.selectIndices(parent.available)),null);
  if(context.hitItems.length){
    select.unshift(...context.hitItems.map(({index,label})=>item(label,()=>ed.selectIndices([index]))),null);
  }
  const destinations=context.folders.map(f=>item(f.name,()=>ed.folderAction(f.id,'move'),
    !f.locked&&(!parent||f.id!==parent.id||context.count>1)));
  if(context.grouped)destinations.unshift(item('Top level',()=>ed.folderAction('','move')),null);
  return [
    ...(context.text?[find('Edit text…'),find('Choose font…'),null]:[]),
    ...(context.path&&context.count===1?[find('Direct selection'),find('Add Anchor Point'),null]:[]),
    find('Cut'),find('Copy'),find('Paste'),pasteOptions,find('Duplicate'),find('Delete'),null,
    branch('Transform',[transform('move'),transform('scale'),transform('rotate'),null,
      find('Reflect horizontally'),item('Reflect vertically',()=>ed.numericTransform('reflect-y',0,0)),find('Free transform')]),
    branch('Arrange',['Bring to front','Bring forward','Send backward','Send to back'].map(find)),
    branch('Align',align.map(([label,axis])=>item(label,()=>ed.alignItems(axis))),context.count>1?'To selection':'To artboard'),
    branch('Select',select,context.hitItems.length?'Other objects here':''),
    branch('Edit colors',[find('Gradient'),find('Swap fill and stroke'),null,...groups.Effect]),
    find('Group'),...(context.grouped?[find('Ungroup')]:[]),
    ...(destinations.length?[branch('Move to folder',destinations)]:[]),
    ...(destinationsByBoard.length?[branch('Move to artboard',destinationsByBoard)]:[]),
    null,...(context.count===1?[find('Rename layer…')]:[]),find('Lock selection'),find('Hide selection'),
    null,find('Link selection to Idea Board')
  ];
}

export function mountContext({nav,active,prepare,busy,execute,report,keys,mac}){
  const main=document.createElement('div'),sub=document.createElement('div');
  main.id='je-context';sub.id='je-context-sub';sub.className='je-context-sub';
  for(const menu of [main,sub]){
    menu.setAttribute('role','menu');menu.tabIndex=-1;menu.hidden=true;
    menu.oncontextmenu=e=>e.preventDefault();nav.append(menu);
  }
  let previous=null,trigger=null,hover,typed='',typedAt=0;
  const contains=target=>main.contains(target)||sub.contains(target);
  const reset=()=>{
    clearTimeout(hover);
    trigger?.setAttribute('aria-expanded','false');trigger=null;
    sub.hidden=true;sub.replaceChildren();
  };
  function back(){
    const button=trigger;
    reset();
    button?.focus({preventScroll:true});
  }
  function close(restore=false){
    if(main.hidden)return;
    reset();main.hidden=true;main.replaceChildren();typed='';
    if(restore&&previous?.isConnected)previous.focus({preventScroll:true});
    previous=null;
  }
  function position(menu,x,y){
    menu.hidden=false;
    menu.style.left=outside(x,window.innerWidth-menu.offsetWidth)+'px';
    menu.style.top=outside(y,window.innerHeight-menu.offsetHeight)+'px';
    menu.scrollTop=0;
  }
  function openSub(button,items,heading,focus){
    if(trigger!==button){
      reset();trigger=button;button.setAttribute('aria-expanded','true');
      populate(sub,items,heading,button.getAttribute('aria-label'));
      const r=button.getBoundingClientRect();sub.hidden=false;
      const w=sub.offsetWidth,right=r.right+2,left=r.left-w-2;
      const room=window.innerWidth-right;
      const fitsRight=room>=w+6;
      // A short viewport or a narrow phone may force the flyout over its
      // parent. Keep a way back even when no sibling controls are reachable.
      if(!fitsRight&&left<6){
        const b=document.createElement('button');
        b.className='je-context-back';b.type='button';b.tabIndex=-1;
        b.setAttribute('role','menuitem');b.setAttribute('aria-label','Back to previous menu');
        b.textContent=button.getAttribute('aria-label');b.onclick=back;
        sub.prepend(b);
      }
      position(sub,fitsRight||left<6&&room>r.left?right:left,r.top-6);
    }
    if(focus)sub.querySelector('button:enabled:not(.je-context-back)')?.focus();
  }
  function populate(menu,items,heading,label){
    menu.replaceChildren();menu.setAttribute('aria-label',label);
    if(heading){
      const header=document.createElement('div');
      header.className='je-context-title';header.textContent=heading;header.setAttribute('aria-hidden','true');menu.append(header);
    }
    for(const i of items){
      if(!i){
        const line=document.createElement('div');line.setAttribute('role','separator');menu.append(line);continue;
      }
      const b=document.createElement('button');
      b.type='button';b.textContent=i.name;b.tabIndex=-1;b.disabled=!i.enabled;
      b.setAttribute('aria-label',i.name);b.setAttribute('role',i.checked==null?'menuitem':'menuitemcheckbox');
      if(i.checked!=null)b.setAttribute('aria-checked',String(i.checked));
      if(i.key){
        const k=document.createElement('kbd');k.textContent=keys(i.key);k.setAttribute('aria-hidden','true');b.append(k);
      }
      if(i.items){
        b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',sub.id);
      }
      if(menu===main)b.onpointerenter=e=>{
        if(e.pointerType==='touch')return;
        clearTimeout(hover);
        if(trigger!==b)hover=setTimeout(()=>{
          if(b.isConnected&&b.matches(':hover'))i.items&&!b.disabled?openSub(b,i.items,i.heading,false):reset();
        },160);
      };
      b.onclick=()=>{
        clearTimeout(hover);
        if(i.items){openSub(b,i.items,i.heading,true);return}
        close(true);execute(i);
      };
      menu.append(b);
    }
  }
  function show(target,e){
    const config=prepare();
    if(!config)return;
    const {panel,editor}=config,svg=panel.querySelector('.ve-board>svg');
    const anchor=target.closest('.ve-layer,.ve-folder')||(!e&&panel.querySelector('.ve-board [data-handle]'))||svg;
    const box=anchor.getBoundingClientRect();
    const x=e?e.clientX:box.left+box.width/2,y=e?e.clientY:box.top+box.height/2;
    close();
    const context=editor.targetContext(target,e);
    if(!context)return;
    previous=target.closest('.ve-layer,.ve-folder')&&target.isConnected?target.closest('button')||svg:svg;
    populate(main,entries(config,context),context.title,'Vector context menu');
    position(main,x,y);
    (e?main:enabled(main)[0]||main).focus({preventScroll:true});
  }
  const area=target=>target.closest?.('#panel-vector .ve-board, #panel-vector .ve-layer, #panel-vector .ve-folder, #panel-vector .ve-artboard-row, #panel-vector .ve-list');
  const eligible=target=>active()==='vector'&&area(target)&&!target.closest(input)&&!busy();
  document.addEventListener('contextmenu',e=>{
    if(e.defaultPrevented||!eligible(e.target))return;
    e.preventDefault();
    try{show(e.target,e)}catch(error){report(error)}
  },true);
  document.addEventListener('pointerdown',e=>{
    if(!contains(e.target))close();
    // macOS can report Control-click as a primary-button press. Let the
    // platform emit contextmenu without starting a stroke or moving a shape.
    if(mac&&e.ctrlKey&&e.button===0&&eligible(e.target)&&!e.target.dataset.handle)e.stopPropagation();
  },true);
  document.addEventListener('focusin',e=>{if(!contains(e.target))close()});
  window.addEventListener('blur',()=>close());
  window.addEventListener('resize',()=>close());
  main.onscroll=()=>{if(!sub.hidden)reset()};
  function keydown(e){
    const {key,target}=e;
    if((key==='ContextMenu'||key==='F10'&&e.shiftKey)&&active()==='vector'&&!target.closest?.(input)&&
       (target===document||target===document.body||target.closest?.('#panel-vector')||contains(target))){
      e.preventDefault();e.stopPropagation();
      show(target.closest?.('#panel-vector')?target:document.querySelector('#panel-vector .ve-board>svg'),null);
      return true;
    }
    if(main.hidden)return false;
    if(key==='Tab'||e.metaKey||e.ctrlKey||e.altKey){close(true);return false}
    e.preventDefault();e.stopPropagation();clearTimeout(hover);
    if(key==='Escape'||key==='ArrowLeft'){
      if(trigger)back();
      else close(true);
      return true;
    }
    const root=sub.contains(target)?sub:main;
    const list=enabled(root),index=list.indexOf(target);
    if(key==='ArrowRight'&&target.hasAttribute?.('aria-haspopup'))target.click();
    else if(key==='Enter'||key===' '){if(index!==-1)target.click()}
    else{
      let next;
      if(key==='ArrowDown')next=list[(index+1)%list.length];
      if(key==='ArrowUp')next=list[index<=0?list.length-1:index-1];
      if(key==='Home')next=list[0];
      if(key==='End')next=list.at(-1);
      if(key.length===1){
        const now=performance.now(),letter=key.toLowerCase();
        typed=now-typedAt<600?typed+letter:letter;typedAt=now;
        const order=[...list.slice(index+1),...list.slice(0,index+1)];
        const find=text=>order.find(b=>b.getAttribute('aria-label').toLowerCase().startsWith(text));
        next=find(typed)||find(letter);
      }
      if(next){if(root===main)reset();next.focus();next.scrollIntoView({block:'nearest'})}
    }
    return true;
  }
  return {close,keydown};
}
