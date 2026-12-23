// SPDX-License-Identifier: MIT
import {mountContext} from './context-menu.js?v=studio-edges-1';
import {photoAction} from './photo-keys.js?v=studio-fluid-1';
import {mountPinch} from './board.js?v=studio-edges-1';

const mac=/Mac|iPhone|iPad/.test(navigator.platform);
const keys=s=>s.replaceAll('Mod',mac?'⌘':'Ctrl').replaceAll('Shift',mac?'⇧':'Shift')
  .replaceAll('Alt',mac?'⌥':'Alt').replaceAll(' ',mac?'':'+');
const entry=(name,action,key='',enabled=true,checked)=>({name,action,key,enabled,checked});
const shortcut=(...args)=>({...entry(...args),bind:true});
const element=(tag,text,role)=>{
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(role)el.setAttribute('role',role);
  return el;
};
const press=(el)=>el?.getAttribute('aria-pressed')==='true';
const available=el=>!!el&&!el.matches(':disabled');
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));

function modal(title){
  const dialog=element('dialog'),head=element('header'),close=element('button','×');
  dialog.className='je-menu-dialog';
  dialog.setAttribute('aria-label',title);
  close.setAttribute('aria-label','Close');
  close.onclick=()=>dialog.close();
  head.append(element('h2',title),close);dialog.append(head);
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  return dialog;
}
function newPhoto(editor,run){
  const dialog=modal('New photo canvas');
  dialog.insertAdjacentHTML('beforeend',
    '<p>Replace the Photo canvas with a transparent image. Undo brings back the previous canvas.</p>'+
    '<form><label>Width (px)<input type="number" required min="1" max="4096" name="w" value="1920" autofocus></label>'+
    '<label>Height (px)<input type="number" required min="1" max="4096" name="h" value="1080"></label><button>Create</button></form>');
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const {w,h}=e.target.elements;
    run(()=>{editor.newCanvas({width:w.valueAsNumber,height:h.valueAsNumber});dialog.close()});
  };
  dialog.showModal();
}
function shortcuts(groups,mode){
  const dialog=modal('Keyboard shortcuts'),body=element('section');
  const extra={
    vector:[['Add to or remove from selection','Shift + click'],['Nudge','Arrow keys'],['Nudge 10 units','Shift + arrows'],
      ['Pan while held','Space'],['Zoom out in Zoom tool',mac?'Option + click':'Alt + click'],['Exit focus, Hand or Zoom','Esc'],['Zoom at pointer',keys('Mod')+' + wheel'],['Zoom and pan','Two fingers'],['Finish path','Enter'],['Cancel drawing','Esc']],
    photo:[['Zoom and pan','Two fingers'],['Brush size','[  /  ]'],['Brush hardness','Shift + [  /  ]'],['Brush opacity','1–9, 0'],['Flow','Shift + 1–9, 0'],
      ['Swap mask ink','X'],['Sample brush color','Alt + click'],['Apply crop','Enter'],['Cancel crop or stroke','Esc']],
    board:[['Nudge selected card','Arrow keys'],['Remove card','Delete'],['Drag board','Drag background'],['Zoom and pan','Two fingers']],
    video:[['Step 10 frames','Shift + ← / →'],['Sequence start or end','Home / End']]
  };
  if(mode==='vector')extra.vector.push(['Open context menu','Shift + F10']);
  const add=(heading,commands)=>{
    if(!commands.length)return;
    body.append(element('h3',heading));
    for(const [label,key] of commands){
      const row=element('div');row.append(element('span',label),element('kbd',key));body.append(row);
    }
  };
  add('Workspace',[['Focus menus','F10'],['Navigate menus','← ↑ ↓ →'],['Close menu','Esc'],...extra[mode]]);
  for(const [title,items] of Object.entries(groups))add(title,items.filter(i=>i?.key).map(i=>[i.name,keys(i.key)]));
  body.append(element('p','Some browsers reserve shortcuts. The menus also work with a mouse or touch.'));
  dialog.append(body);dialog.showModal();
}

// Keep the viewport entirely separate from the saved artboard and exports.
// Zoom about the cursor or the gesture midpoint in board-local CSS pixels.
function vectorView(panel,editor,showTool){
  const board=panel.querySelector('.ve-board'),svg=board.querySelector('svg');
  const camera=editor.camera;
  let hand=false,lens=false,temporary=false,drag=null;
  function update(){
    board.toggleAttribute('data-hand',hand||temporary||!!drag);
    board.toggleAttribute('data-panning',!!drag);
    if(lens&&!temporary)board.dataset.zoomTool='in';else delete board.dataset.zoomTool;
    showTool(hand?'Hand':lens?'Zoom':'');
  }
  function zoom(factor,point,dx=0,dy=0){
    const {scale,x,y,cx,cy}=camera;
    const next=factor?clamp(scale*factor,.125,32):1;
    const bounds=board.getBoundingClientRect();
    const px=point?point.clientX-bounds.left-cx:0,py=point?point.clientY-bounds.top-cy:0;
    camera.x=factor?px+(x-px)*next/scale+dx:0;
    camera.y=factor?py+(y-py)*next/scale+dy:0;
    camera.scale=next;
    update();editor.refreshView();
  }
  const resetPinch=mountPinch(board,()=>{
    drag=null;
    editor.suspend();
    update();
  },(factor,clientX,clientY,dx,dy)=>zoom(factor,{clientX,clientY},dx,dy));
  panel.addEventListener('studio-fit',()=>{hand=lens=false;zoom(0)});
  board.addEventListener('wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey)return;
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?board.clientHeight:1);
    e.preventDefault();if(!drag)zoom(Math.exp(-clamp(pixels,-200,200)*.003),e);
  },{passive:false});
  // Safari can send trackpad pinches as GestureEvents instead of wheels.
  // Touchscreen pinches are already handled by the pointer events above.
  let lastGesture=1;
  for(const type of ['gesturestart','gesturechange','gestureend']){
    board.addEventListener(type,e=>{
      e.preventDefault();
      if(type==='gesturestart')lastGesture=1;
      if(type==='gesturechange'&&e.scale>0){
        if(!resetPinch.active()&&!drag)zoom(e.scale/lastGesture,Number.isFinite(e.clientX)?e:null);
        lastGesture=e.scale;
      }
    },{passive:false});
  }
  board.addEventListener('pointerdown',e=>{
    if(lens&&!temporary&&e.button===0){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.pointerType==='touch'){
        board.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,tap:true};return;
      }
      zoom(e.altKey?1/Math.SQRT2:Math.SQRT2,e);return;
    }
    if(!(hand||temporary||e.button===1)||e.button===2)return;
    e.stopPropagation();e.preventDefault();
    if(drag)return;
    board.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX-camera.x,y:e.clientY-camera.y};update();
  },true);
  board.addEventListener('pointermove',e=>{
    if(lens&&!temporary)board.dataset.zoomTool=e.altKey?'out':'in';
    if(drag?.id!==e.pointerId||drag.tap)return;
    camera.x=e.clientX-drag.x;camera.y=e.clientY-drag.y;editor.refreshView();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(name,e=>{
    if(e.pointerId===drag?.id){
      const magnify=drag.tap&&name==='pointerup';
      drag=null;
      if(magnify)zoom(Math.SQRT2,e);else update();
    }
  });
  panel.addEventListener('click',e=>{if((hand||lens)&&e.target.closest('[data-tool]')){hand=lens=false;update()}},true);
  return {
    board,zoom,get scale(){return camera.scale},get hand(){return hand},get lens(){return lens},
    toggle(){lens=false;hand=!hand;update();svg.focus({preventScroll:true})},
    magnify(){hand=false;lens=!lens;update();svg.focus({preventScroll:true})},
    release(){resetPinch();if(hand||temporary||lens||drag){drag=null;hand=temporary=lens=false;update()}},
    hold(on){if(temporary!==on){temporary=on;update()}}
  };
}

function colorEffect(fn){
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  return value=>{
    ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);
    const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;
    return '#'+[...fn(r,g,b),a].map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');
  };
}

export function mountMenu({pin,previewCurrent,active,editor,run,report}){
  const nav=element('nav'),strip=element('div',null,'menubar'),popup=element('div',null,'menu');
  nav.className='je-menu';nav.setAttribute('aria-label','Studio menus');
  strip.setAttribute('aria-label','Application');
  popup.id='je-menu-items';popup.hidden=true;
  nav.append(strip,popup);document.body.prepend(nav);
  const tabs=document.querySelector('.je-tabs'),workspace=document.querySelector('#je-workspace');
  const panel=()=>document.getElementById('panel-'+active());
  const busy=()=>workspace.inert||!!document.querySelector('dialog[open]');
  let current=null,previous=null,mode='',view=null,vector=null,clip=null;
  const $=sel=>panel()?.querySelector(sel);
  const exitTool=element('button'),exitFocus=element('button','Exit focus');
  for(const button of [exitTool,exitFocus]){
    button.className='je-mode-exit';button.hidden=true;button.type='button';nav.append(button);
  }
  function focusMode(on){
    exitFocus.hidden=!on;document.body.classList.toggle('je-focus',on);
  }
  exitFocus.onclick=()=>focusMode(false);
  exitTool.onclick=()=>view?.release();
  function showTool(tool){
    if(exitTool.dataset.tool===tool)return;
    exitTool.dataset.tool=tool;exitTool.hidden=!tool;exitTool.textContent=tool+' ×';
    exitTool.setAttribute('aria-label','Exit '+tool+' tool');
  }
  function actions(menuName){
    const id=active(),p=id==='photo',v=id==='vector',ed=editor();
    const click=target=>()=>target.click();
    const button=(name,selector,key='',enabled=true,bind=false)=>{
      const el=$(selector);
      return (bind?shortcut:entry)(name,click(el),key,enabled&&available(el),el?.hasAttribute('aria-pressed')?press(el):undefined);
    };
    const file=[
      ...(p?[shortcut('New canvas…',()=>newPhoto(ed,run),'Mod N',ed.shortcutsReady())]:
        v?[shortcut('New artboard',()=>ed.artboards.action('add'),'Mod N'),entry('Duplicate artboard',()=>ed.artboards.action('duplicate'))]:[]),
      entry('Open project…',click(document.getElementById('je-open')),'Mod O'),
      entry('Save project',click(document.getElementById('je-save')),'Mod S'),
      ...(available(document.getElementById('je-versions'))?[
        entry('Version history…',click(document.getElementById('je-versions')))
      ]:[]),
      ...(available(document.getElementById('je-share'))?[
        entry('Share for review…',click(document.getElementById('je-share')))
      ]:[]),null,
      shortcut(p?'Import photo…':v?'Import SVG or fonts…':id==='board'?'Add board items…':'Add videos…',click(document.getElementById('je-import')),'Mod Shift P')
    ];
    const edit=[],windows=['Photo','Vector','Video'].map(title=>{
      const tab=document.getElementById('tab-'+title.toLowerCase());
      return entry(title,click(tab),'',true,id===title.toLowerCase());
    });
    windows.push(entry('Idea Board',click(document.getElementById('tab-board')),'',true,id==='board'));
    if(id!=='board')windows.push(null,shortcut('Link selection to Idea Board',()=>pin(true),'Mod Shift B'),
      entry('Copy snapshot to Idea Board',()=>pin(false)));
    const groups={File:file,Edit:edit};
    const help=[
      entry('Search commands…',click(document.getElementById('je-commands')),'Mod K'),
      shortcut('Keyboard shortcuts…',()=>shortcuts(groups,id),'F1'),
      null,entry('Studio guide',click(document.querySelector('.je-footer a[href*="guide"]'))),
      entry('Download source',click(document.querySelector('.je-footer a[download]'))),
      entry('License',click(document.querySelector('.je-footer .je-license')))
    ];
    if(p){
      const idle=ed.shortcutsReady(),crop=!$('.jp-cropping').hidden;
      const btn=(name,key,hot='',enabled=idle,bind=false)=>button(name,'[data-b="'+key+'"]',hot,enabled,bind);
      const act=(name,key,hot)=>{
        const fn=photoAction(panel(),key);return entry(name,fn,hot,idle&&!!fn);
      };
      const tab=(name,n,key='')=>button(name,'[data-tab="'+n+'"]',key,idle,!!key);
      const focus=(n,sel)=>()=>{$('[data-tab="'+n+'"]').click();$(sel).focus()};
      const rows=[...panel().querySelectorAll('.jp-row')],index=rows.findIndex(r=>r.hasAttribute('data-selected'));
      const pick=(label,i,key)=>shortcut(label,()=>{tab('Layers',0).action();ed.apply({index:+rows[i].dataset.i})},key,idle&&index>=0&&!!rows[i]&&index!==i);
      file.push(btn('Place image as layer…','layer'),null,btn('Export image…','exportTab','Mod Shift E',idle,true));
      edit.push(btn('Undo','undo','Mod Z'),btn('Redo','redo','Mod Shift Z'),null,
        act('Move tool','move','V'),act('Brush tool','brush','B'),act('Eraser','eraser','E'),act('Eyedropper','sample','I'),
        null,shortcut('Transform layer…',focus(0,'[data-pos=scale]'),'Mod T',idle&&!$('.jp-geom').hidden),
        btn('Reset position and size','center','',idle&&!$('.jp-geom').hidden));
      groups.Image=[
        ...(crop?[btn('Apply crop','commit','Enter',true),btn('Full image','full','',true),btn('Cancel crop','cancel','Esc',true)]:
          [btn('Crop canvas','crop','C')]),
        btn('Rotate canvas 90°','turn'),btn('Flip canvas horizontally','flip'),null,
        tab('Adjustments',1),shortcut('Exposure…',focus(1,'[data-k=exposure]'),'Mod L',idle),
        shortcut('Saturation…',focus(1,'[data-k=saturation]'),'Mod U',idle),btn('Reset tone and filter','reset')
      ];
      groups.Layer=[
        act('New paint layer','newPaint','Shift N'),btn('Gradient fill layer','gradient','G',idle,true),btn('New adjustment layer','adjust'),btn('Place image…','layer'),
        act('Duplicate layer','duplicate','Mod J'),btn('Delete layer','delete','Delete',idle,true),
        shortcut('Rename layer…',focus(0,'.jp-rename'),'F2',idle),null,
        act('Group layers','group','Mod G'),act('Ungroup layers','ungroup','Mod Shift G'),
        act('Bring forward','up','Mod ]'),act('Send backward','down','Mod ['),null,
        act('Add or edit mask','mask','Shift M'),...(!$('.jp-mask-settings').hidden?[
          btn('Invert mask','maskInvert'),btn('Remove mask','maskRemove')]:[]),
        btn('Clip to layer below','clip','Shift C'),btn('Lock transparency','alphaLock','/'),null,
        act('Rasterize','rasterize',''),act('Merge down','mergeDown','Mod E'),act('Merge visible copy','stamp','')
      ];
      groups.Select=[btn('Auto-select layer','autoSelect','Shift V'),null,
        pick('Top layer',0,'Alt Shift ]'),pick('Layer above',index-1,'Alt ]'),
        pick('Layer below',index+1,'Alt ['),pick('Bottom layer',rows.length-1,'Alt Shift [')];
      const filter=$('.jp-filter');
      groups.Filter=[...filter.options].map(opt=>entry(opt.text,()=>{
        ed.apply({filter:opt.value});tab('Adjust',1).action();
      },'',idle,filter.value===opt.value));
      groups.View=[btn('Zoom in','zoomIn','Mod +',idle,true),btn('Zoom out','zoomOut','Mod -',idle,true),
        btn('Fit canvas','zoom','Mod 0',idle,true),btn('Hand tool','pan','H'),null,btn('Compare original','compare')];
      windows.push(null,tab('Layers',0,'F7'),tab('Adjustments',1),tab('Brushes',3,'F5'),tab('Export',2),null,
        btn($('aside').hidden?'Show tools':'Hide tools','tools'));
    }else if(v){
      const ids=ed.selectedIndices(),count=ids.length,has=count>0;
      const drawing=!$('[data-c=cancel-path]').disabled;
      const ink=!!$('.ve-bar :is([data-tool=Pen],[data-tool=Pencil],[data-tool=Brush])[aria-pressed=true]');
      const art=[...panel().querySelectorAll('.ve-board [data-index]')];
      const text=count===1&&art[ids[0]]?.localName==='text';
      const cmd=(label,c,key='',enabled=has,bind=false)=>(bind?shortcut:entry)(label,()=>ed.command(c),key,enabled&&!drawing);
      const pane=(name,field)=>()=>{
        $('[data-pane="'+name+'"]').click();
        if(field){const el=$('[data-field="'+field+'"]');el.focus();el.select?.()}
      };
      const tool=(label,name,key)=>button(label,'[data-tool="'+name+'"]',key);
      function copy(cut){
        const layers=ed.selectedLayers();
        if(!layers.length)return;
        const b=ed.selectionBounds();
        if(cut){ed.selectIndices(ids);ed.command('del')}
        clip={layers,x:b.x+b.w/2,y:b.y+b.h/2};
      }
      const free=!drawing&&has;
      const grouped=free&&(menuName!=='Object'||ed.selectedLayers().some(l=>l.folder));
      file.push(null,cmd('Export SVG','svg','Mod Shift E',true,true),cmd('Export PNG','png','',true));
      if(ed.artboards.documents().length>1)file.push(
        entry('Export all artboards as SVGs (.zip)',()=>ed.downloadBoards(false),'',!drawing),
        entry('Export all artboards as PNGs (.zip)',()=>ed.downloadBoards(true),'',!drawing)
      );
      edit.push(button('Undo','[data-c=undo]','Mod Z'),button('Redo','[data-c=redo]','Mod Shift Z'),null,
        shortcut('Cut',()=>copy(true),'Mod X',free),shortcut('Copy',()=>copy(false),'Mod C',free),
        shortcut('Paste',()=>ed.paste(clip.layers),'Mod V',!!clip&&!drawing),
        shortcut('Paste in place',()=>ed.paste(clip.layers,0,0),'Mod Shift V',!!clip&&!drawing),
        shortcut('Paste in front',()=>ed.paste(clip.layers,0,0,false,'front'),'Mod F',!!clip&&!drawing),
        shortcut('Paste in back',()=>ed.paste(clip.layers,0,0,false,'back'),'Mod B',!!clip&&!drawing),
        cmd('Duplicate','duplicate','Mod D'),cmd('Delete','del','Delete'),null,
        cmd('Switch fill and stroke','toggle-paint','X',!ink),cmd('Swap fill and stroke','swap','Shift X',!ink),
        cmd('Default fill and stroke','default-colors','D',true),cmd('No paint','none','/',!ink));
      const front=ids.some((i,k)=>i!==art.length-count+k),back=ids.some((i,k)=>i!==k);
      groups.Object=[
        shortcut('Group',()=>ed.group(),'Mod G',free&&!!ed.group),
        shortcut('Ungroup',()=>ed.ungroup(),'Mod Shift G',grouped&&!!ed.ungroup),
        entry('New layer folder',()=>ed.createFolder(),'',!!ed.createFolder&&!drawing),
        shortcut('Rename layer…',pane('layers','name'),'F2',free&&count===1),null,
        cmd('Bring to front','front','Mod Shift ]',front),cmd('Bring forward','up','Mod ]',front),
        cmd('Send backward','down','Mod [',back),cmd('Send to back','back','Mod Shift [',back),null,
        cmd('Rotate 15°','rotate'),cmd('Reflect horizontally','flip','O',free,true),
        cmd('Lock selection','lock-selected','Mod 2',free,true),cmd('Unlock all','unlock-all','Mod Alt 2',true,true),
        cmd('Hide selection','hide-selected','Mod 3',free,true),cmd('Show all','show-all','Mod Alt 3',true,true),
        button('Add anchor after selection','[data-c=split]','+',ed.hasAnchor(),true),
        button('Remove anchor','[data-c=remove-node]','-',ed.hasAnchor(),true),
        cmd('Convert anchor','convert-point','Shift C',ed.hasAnchor(),true),
        cmd('Center horizontally','align-center'),cmd('Center vertically','align-middle'),null,
        ...[['Rotate','R'],['Scale','S'],['Transform','E']].filter(([k])=>$('[data-tool="'+k+'"]')).map(([k,key])=>tool(k==='Transform'?'Free transform':k,k,key)),
        tool('Gradient','Gradient','G'),tool('Pen','Pen','P'),tool('Pencil','Pencil','N'),tool('Brush','Brush','B'),
        tool('Rectangle','Rect','M'),tool('Ellipse','Ellipse','L'),tool('Line','Line','\\'),
        ...[['Eyedropper','I'],['Eraser','Shift E']].filter(([k])=>$('[data-tool="'+k+'"]')).map(([k,key])=>tool(k,k,key))
      ];
      groups.Type=[
        tool('Type tool','Text','T'),shortcut('Choose font…',()=>ed.chooseFont(),'Mod Shift F',!drawing),
        entry('Import fonts…',()=>{ed.chooseFont();$('.fp-import').click()},'',!drawing),
        null,entry('Edit text…',pane('edit','text'),'',text),
        entry('Type size…',pane('edit','font-size'),'',!$('.ve-type').hidden),
        entry('Tracking…',pane('edit','letter-spacing'),'',!$('.ve-type').hidden)
      ];
      groups.Select=[
        tool('Selection','Select','V'),tool('Direct selection','Nodes','A'),tool('Add Anchor Point','AddAnchor','Shift A'),...($('[data-tool=Lasso]')?[tool('Lasso','Lasso','Q')]:[]),null,
        cmd('All','select-all','Mod A',!!art.length),cmd('Deselect','deselect','Mod Shift A'),
        cmd('Same fill color','same-fill','Y'),
        entry('All text objects',()=>ed.selectIndices(art.flatMap((n,i)=>n.localName==='text'?[i]:[])),'',
          !drawing&&art.some(n=>n.localName==='text')),
        entry('Inverse selection',()=>{const selected=new Set(ids);ed.selectIndices(art.flatMap((_,i)=>selected.has(i)?[]:[i]))},'',!drawing&&!!art.length)
      ];
      const effect=(label,fn,key='')=>shortcut(label,()=>ed.recolor(colorEffect(fn)),key,free);
      groups.Effect=[
        effect('Invert colors',(r,g,b)=>[255-r,255-g,255-b],'Mod I'),
        effect('Grayscale',(r,g,b)=>Array(3).fill(.2126*r+.7152*g+.0722*b),'Mod Shift U'),
        effect('Sepia',(r,g,b)=>[.393*r+.769*g+.189*b,.349*r+.686*g+.168*b,.272*r+.534*g+.131*b]),
        null,effect('Lighten 10%',(...c)=>c.map(v=>v+.1*(255-v))),effect('Darken 10%',(...c)=>c.map(v=>v*.9))
      ];
      groups.View=[
        shortcut('Zoom in',()=>view.zoom(Math.SQRT2),'Mod +',view.scale<32),
        shortcut('Zoom out',()=>view.zoom(1/Math.SQRT2),'Mod -',view.scale>.125),
        shortcut('Fit artboard',()=>ed.artboards.action('single'),'Mod 0'),
        shortcut('Fit all artboards',()=>ed.artboards.action('all'),'Mod Shift 0'),
        shortcut('Outline',()=>$('.ve-board').classList.toggle('ve-outline'),'Mod Y',true,$('.ve-board').classList.contains('ve-outline')),
        shortcut('Zoom tool',()=>view.magnify(),'Z',true,view.lens),
        shortcut('Hand tool',()=>view.toggle(),'H',true,view.hand),
        null,button('Snap to objects','[data-c=snap]','Mod Shift ;',true,true),
        shortcut('Artboard tool',()=>ed.artboards.action('tool'),'Shift O',!drawing,ed.artboards.editing())
      ];
      windows.push(null,button('Properties','[data-pane=edit]'),button('Layers','[data-pane=layers]','F7',true,true));
    }else if(id==='board'){
      const card=(label,key,hot='',bind=false)=>button(label,'[data-board="'+key+'"]',hot,true,bind);
      file.push(null,card('Export board as PNG','png','Mod Shift E',true));
      edit.push(card('Undo','undo','Mod Z'),card('Redo','redo','Mod Shift Z'));
      groups.Board=[card('Add items…','add'),card('New note','note'),card('Arrange cards','arrange'),
        card('Refresh linked items','refresh')];
      groups.View=[card('Zoom in','zoomIn','Mod +',true),card('Zoom out','zoomOut','Mod -',true),
        card('Fit board','fit','Mod 0',true)];
    }else{
      const ready=!$('.editor').hidden;
      const clipButton=(label,attr,key='',bind=false)=>button(label,'[data-'+attr+']',key,ready,bind);
      const motion=$('.motion'),zoom=$('[data-zoom]');
      const jump=(n)=>()=>{zoom.value=n;zoom.dispatchEvent(new Event('input'))};
      file.push(null,clipButton('Export video','export','Mod Shift E',true));
      if(!$('[data-record]').hidden)file.push(button('Cancel export','[data-cancel]'));
      edit.push(ready?clipButton('Undo','undo','Mod Z'):button('Undo removal','[data-recover] button','Mod Z',!$('[data-recover]').hidden,true),
        clipButton('Redo','redo','Mod Shift Z'),null,clipButton('Split at playhead','split','S'),
        clipButton('Remove clip','remove','Delete',true));
      groups.Clip=[clipButton('Duplicate clip','duplicate','Mod D',true),clipButton('Set in point','markin','I'),clipButton('Set out point','markout','O'),
        null,clipButton('Move earlier','earlier'),clipButton('Move later','later'),null,
        entry('Speed…',()=>$('[data-speed]').focus(),'',ready&&available($('[data-speed]'))),
        entry('Audio level…',()=>$('[data-vol]').focus(),'',ready&&available($('[data-vol]')))];
      groups.Sequence=[clipButton('Play or pause','play','Space'),clipButton('Restart','start'),
        null,clipButton('Previous frame','prev','←'),clipButton('Next frame','next','→')];
      groups.Effect=[clipButton('Add keyframe','key','Shift K',true),clipButton('Remove keyframe','delkey'),
        clipButton('Previous keyframe','prevkey'),clipButton('Next keyframe','nextkey'),null,clipButton('Reset motion','clearkeys')];
      groups.View=[shortcut('Zoom in on timeline',jump(+zoom.value+1),'Mod +',ready&&available(zoom)&&+zoom.value<+zoom.max),
        shortcut('Zoom out on timeline',jump(+zoom.value-1),'Mod -',ready&&available(zoom)&&+zoom.value>0),
        shortcut('Fit timeline',jump(0),'Mod 0',ready&&available(zoom))];
      windows.push(null,entry('Motion and opacity',()=>{motion.open=!motion.open;if(motion.open)motion.scrollIntoView({block:'nearest'})},'',ready,motion.open));
    }
    groups.View.push(null,shortcut('Focus mode',()=>focusMode(exitFocus.hidden),'F',!p||ed.shortcutsReady(),!exitFocus.hidden));
    if(previewCurrent&&id!=='video')groups.View.push(entry('Full-screen preview',previewCurrent,'',!p||ed.shortcutsReady()));
    groups.Window=windows;
    groups.Help=help;
    // Reveal the inspector when a menu action opens or focuses a field in it.
    for(const item of windows)if(item)item.panel=true;
    for(const item of Object.values(groups).flat()){
      if(item&&(item.name.endsWith('…')||['C','Mod G'].includes(item.key)||item.name==='New layer folder'))item.panel=true;
    }
    return groups;
  }
  function close(restore=false){
    if(!current)return;
    current.setAttribute('aria-expanded','false');current=null;
    popup.hidden=true;popup.replaceChildren();
    if(restore&&previous?.isConnected)previous.focus({preventScroll:true});
  }
  function execute(item){
    if(!item.enabled||busy())return;
    if(!exitFocus.hidden&&item.panel)focusMode(false);
    close(true);run(item.action);
  }
  function position(){
    if(!current)return;
    const {left,bottom}=current.getBoundingClientRect();
    popup.style.top=bottom+1+'px';
    popup.style.maxHeight=Math.max(0,window.innerHeight-bottom-8)+'px';
    popup.style.left=clamp(left,6,window.innerWidth-popup.offsetWidth-6)+'px';
  }
  function focusTitle(button){
    for(const b of strip.children)b.tabIndex=b===button?0:-1;
    button.focus({preventScroll:true});
    button.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function open(button,focus=0){
    if(busy())return;
    if(!current&&!nav.contains(document.activeElement))previous=document.activeElement;
    close();
    current=button;button.setAttribute('aria-expanded','true');
    popup.setAttribute('aria-labelledby',button.id);
    const items=actions(button.textContent)[button.textContent];
    for(const item of items){
      if(!item){popup.append(element('div',null,'separator'));continue}
      const check=item.checked!==undefined;
      const b=element('button',item.name,check?'menuitemcheckbox':'menuitem');
      b.type='button';b.tabIndex=-1;b.disabled=!item.enabled;
      if(check)b.setAttribute('aria-checked',String(item.checked));
      if(item.key){
        const key=element('kbd',keys(item.key));key.setAttribute('aria-hidden','true');b.append(key);
        const combo=item.key.replace('Mod',mac?'Meta':'Control').replace(' +',' =').replace('←','ArrowLeft').replace('→','ArrowRight').replaceAll(' ','+');
        b.setAttribute('aria-keyshortcuts',combo);
      }
      b.onclick=()=>execute(item);
      popup.append(b);
    }
    popup.hidden=false;popup.scrollTop=0;position();
    if(focus!==null){
      const first=[...popup.querySelectorAll('button:enabled')].at(focus);
      if(first)first.focus();else focusTitle(button);
    }
  }
  function sync(){
    const next=active(),ed=editor();
    if(!ed||!panel())return;
    if(view&&!view.board.isConnected){vector=view=clip=null;showTool('')}
    if(next==='vector'&&ed!==vector){
      vector=ed;view=vectorView(panel(),ed,showTool);clip=null;
    }
    if(mode===next&&strip.children.length)return;
    if(mode==='vector'&&next!=='vector')view?.release();
    if(mode)focusMode(false);
    close();mode=next;
    strip.replaceChildren();
    for(const name of Object.keys(actions())){
      const b=element('button',name,'menuitem');
      b.type='button';b.id='je-menu-'+name.toLowerCase();
      b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',popup.id);
      b.tabIndex=strip.childElementCount?-1:0;
      b.onclick=()=>{if(current===b)close(true);else{focusTitle(b);open(b)}};
      b.onpointerenter=e=>{if(e.pointerType==='mouse'&&current&&b!==current)open(b)};
      strip.append(b);
    }
  }
  // The app stages a whole second workspace when opening a saved project.
  // Resolve the current panel again when tabs or mounted editors change.
  const context=mountContext({nav,active,busy,execute,report,keys,mac,
    prepare(){
      if(busy()||active()!=='vector')return;
      close();sync();view?.release();
      return {panel:panel(),editor:editor(),actions,pin,clip,modal,run};
    }
  });
  const observer=new MutationObserver(()=>{context.close();if(busy())close();sync()});
  observer.observe(tabs,{subtree:true,attributes:true,attributeFilter:['aria-selected']});
  observer.observe(workspace,{childList:true,attributes:true,attributeFilter:['inert']});
  sync();
  strip.onscroll=position;
  window.addEventListener('resize',position);
  window.addEventListener('blur',()=>{close();view?.hold(false)});
  document.addEventListener('pointerdown',e=>{
    if(!nav.contains(e.target)){close();return}
    if(!current&&!nav.contains(document.activeElement))previous=document.activeElement;
  },true);
  document.addEventListener('focusin',e=>{if(!nav.contains(e.target))close()});
  function navigate(e){
    const key=e.key,button=e.target.closest('button'),inStrip=strip.contains(button);
    if(key==='Tab'){close();return}
    if(key==='Escape'){if(current)close(true);else previous?.focus();return}
    const titles=[...strip.children],index=titles.indexOf(current||button);
    const next=(items,i,d)=>items[(i+d+items.length)%items.length];
    if(key==='ArrowLeft'||key==='ArrowRight'){
      const b=next(titles,index,key==='ArrowLeft'?-1:1);
      focusTitle(b);if(current)open(b);return;
    }
    if(inStrip&&['ArrowDown','ArrowUp','Enter',' '].includes(key)){
      open(button,key==='ArrowUp'?-1:0);return;
    }
    const list=inStrip?titles:[...popup.querySelectorAll('button:enabled')];
    if(!list.length)return;
    let to;
    if(key==='ArrowDown'||key==='ArrowUp')to=next(list,list.indexOf(button),key==='ArrowUp'?-1:1);
    else if(key==='Home'||key==='End')to=list.at(key==='Home'?0:-1);
    else if(key==='Enter'||key===' '){button?.click();return}
    else if(key.length===1){
      const i=list.indexOf(button)+1;
      to=[...list.slice(i),...list.slice(0,i)].find(b=>b.textContent.toLowerCase().startsWith(key.toLowerCase()));
    }
    if(to)inStrip?focusTitle(to):to.focus();
  }
  function keydown(e){
    if(e.defaultPrevented||busy()||e.isComposing||e.keyCode===229)return;
    if(context.keydown(e))return;
    const {key,target}=e,mod=e.metaKey||e.ctrlKey;
    if(key==='F10'&&!e.shiftKey&&!mod&&!e.altKey){
      e.preventDefault();e.stopPropagation();
      if(nav.contains(target)){close();previous?.focus()}
      else{previous=target;focusTitle(strip.firstChild)}
      return;
    }
    if((strip.contains(target)||popup.contains(target))&&!mod&&!e.altKey){
      if(current||['Tab','Enter',' ','Escape','Home','End'].includes(key)||key.startsWith('Arrow')){
        if(key!=='Tab')e.preventDefault();
        e.stopPropagation();navigate(e);return;
      }
    }
    if(key==='Escape'&&!exitFocus.hidden){
      e.preventDefault();e.stopPropagation();focusMode(false);return;
    }
    if(target.isContentEditable||target.closest?.('input,select,textarea,[contenteditable],[role=textbox],[role=combobox]'))return;
    if(e.ctrlKey&&e.metaKey)return;
    if(active()==='vector'&&editor()?.artboards?.editing()&&['Backspace','Delete'].includes(key)){e.preventDefault();e.stopPropagation();if(!e.repeat)editor().artboards.action('delete');return}
    if(mod&&e.altKey&&!(active()==='vector'&&['Digit2','Digit3'].includes(e.code)))return;
    const v=active()==='vector';
    if(!exitFocus.hidden&&active()==='photo'&&!mod&&!e.altKey&&key.toLowerCase()==='c')focusMode(false);
    if(!exitFocus.hidden&&v&&!mod&&key.toLowerCase()==='t')focusMode(false);
    if(mod&&['c','x'].includes(key.toLowerCase())&&!window.getSelection()?.isCollapsed)return;
    if(v&&!mod&&!e.altKey){
      if(key===' '&&!target.closest?.('button,a,summary')){
        e.preventDefault();e.stopPropagation();view.hold(true);return;
      }
      if((view.hand||view.lens)&&('vgapmlntbqirse\\'.includes(key.toLowerCase())||key==='Escape')){
        view.release();
        if(key==='Escape'){e.preventDefault();e.stopPropagation();return}
      }
    }
    const k=mod&&e.shiftKey&&e.code==='Digit0'?'0':mod&&e.altKey&&['Digit2','Digit3'].includes(e.code)?e.code.slice(-1):e.code==='BracketLeft'?'[':e.code==='BracketRight'?']':e.code==='Semicolon'?';':key==='='?'+':key.length===1?key.toUpperCase():key;
    if(!mod&&!e.altKey&&!['F1','F2','F5','F7','Delete','H','G','K','F','O','Z'].includes(k)&&!(v&&(['+','-','0'].includes(k)||k==='C'&&e.shiftKey)))return;
    const nodeKey=v&&editor().hasAnchor()&&['+','-'].includes(k);
    const chord=[(mod||v&&!nodeKey&&['+','-','0'].includes(k))&&'Mod',e.altKey&&'Alt',e.shiftKey&&k!=='+'&&'Shift',k].filter(Boolean).join(' ');
    const item=Object.values(actions()).flat().find(a=>a?.bind&&a.key===chord);
    if(!item||!item.enabled&&['Mod F','Mod B'].includes(chord))return;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat||['+','-','[',']'].includes(k))execute(item);
  }
  document.addEventListener('keydown',e=>{try{keydown(e)}catch(error){report(error)}},true);
  document.addEventListener('keyup',e=>{if(e.key===' ')view?.hold(false)},true);
}
