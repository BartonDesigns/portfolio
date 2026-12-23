// SPDX-License-Identifier: MIT
// Artboard controls share the document's active board and undo history.
export function mountArtboardPanel({ui,items,current,editMode,showAll,choose,action,status}){
  const bar=document.createElement('div'),panel=document.createElement('details');
  const icon=d=>`<svg viewBox="0 0 24 24" class="je-icon" aria-hidden="true"><path d="${d}"/></svg>`;
  const fields={x:'X position',y:'Y position',w:'Width',h:'Height'};
  bar.className='ve-document-bar';
  bar.innerHTML=`
    <div class="ve-artboard-controls" role="group" aria-label="Artboards">
      <button type="button" data-artboard="tool" aria-label="Artboard tool" aria-keyshortcuts="Shift+O" title="Artboard tool (Shift + O)">
        ${icon('M6 2v16h16M2 6h16v16M10 10h4v4h-4z')}<span>Artboards</span>
      </button>
      <select class="ve-artboard-picker" aria-label="Active artboard"></select>
      <button type="button" data-artboard="add" aria-label="Add artboard" title="Add artboard">${icon('M5 12h14M12 5v14')}</button>
      <button type="button" data-artboard="fitAll" aria-label="Fit all artboards" title="Fit all artboards">
        ${icon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z')}<span>Fit all</span>
      </button>
      <span class="ve-artboard-more">
        ${icon('M5 12h.5M12 12h.5M19 12h.5')}
        <select aria-label="Artboard actions" title="Artboard actions">
          <option value="" disabled selected>Artboard actions</option>
          <option value="rename">Rename artboard…</option>
          <option value="duplicate">Duplicate artboard</option>
          <option value="fit">Fit to selection or artwork</option>
          <option value="up">Move artboard up</option>
          <option value="down">Move artboard down</option>
          <option value="delete">Delete artboard…</option>
        </select>
      </span>
    </div>
    <div class="ve-artboard-editor" role="group" aria-label="Artboard settings" hidden>
      <input data-artboard-field="name" aria-label="Artboard name" maxlength="100" placeholder="Artboard name">
      <div class="ve-artboard-fields">
        ${Object.entries(fields).map(([key,label])=>`<label>${key.toUpperCase()}<input type="number" step="any" required
          aria-label="Artboard ${label.toLowerCase()}" data-artboard-field="${key}" ${['w','h'].includes(key)?'min="1" max="16384"':''}></label>`).join('')}
      </div>
      <label title="Move the artwork when changing the artboard position"><input type="checkbox" data-artboard-field="moveArtwork" checked>Move artwork</label>
      <button type="button" data-artboard="fit" title="Fit to selection or artwork" aria-label="Fit to selection or artwork">Fit</button>
      <button type="button" data-artboard="done" title="Finish editing artboards">Done</button>
    </div>`;
  const editor=bar.querySelector('.ve-artboard-editor'),viewpoint=ui.querySelector('.ve-viewpoint');
  if(viewpoint)editor.before(viewpoint);
  ui.querySelector('.ve-main').before(bar);
  panel.className='ve-artboards';
  panel.innerHTML=`
    <summary>Artboards <span></span></summary>
    <div class="ve-artboard-list"></div>
    <select class="ve-artboard-send" aria-label="Move selection to artboard"><option value="">Move selection to artboard…</option></select>
    <button type="button" data-artboard="up" title="Move artboard up" aria-label="Move artboard up">${icon('m6 15 6-6 6 6')}</button>
    <button type="button" data-artboard="down" title="Move artboard down" aria-label="Move artboard down">${icon('m6 9 6 6 6-6')}</button>`;
  const group=ui.querySelector('.ve-folder-bar [data-fn="group"]');
  const up=panel.querySelector('[data-artboard="up"]'),down=panel.querySelector('[data-artboard="down"]');
  ui.querySelector('.ve-stack').prepend(panel);
  const picker=bar.querySelector('.ve-artboard-picker'),more=bar.querySelector('.ve-artboard-more select');
  const list=panel.querySelector('.ve-artboard-list'),send=panel.querySelector('.ve-artboard-send');
  const field=key=>editor.querySelector('[data-artboard-field="'+key+'"]');
  const button=key=>bar.querySelector('[data-artboard="'+key+'"]');
  const name=field('name'),move=field('moveArtwork');
  const numberFields=Object.keys(fields).map(field);

  function run(fn){
    try{fn()}
    catch(error){status(error.message);paint()}
  }
  function command(cmd){
    if(cmd==='rename'){
      if(!editMode())action('tool');
      name.focus();name.select();
    }else if(cmd==='done'){
      action('tool');button('tool').focus();
    }else action(cmd);
  }
  more.onchange=()=>{
    const cmd=more.value;more.value='';
    if(cmd)run(()=>command(cmd));
  };
  picker.onchange=()=>run(()=>choose(picker.value));
  send.onchange=()=>{
    const id=send.value;send.value='';
    if(id)run(()=>action('send',id));
  };
  for(const container of [bar.querySelector('.ve-artboard-controls'),editor,panel]){
    container.onclick=e=>{
      e.stopPropagation();
      const cmd=e.target.closest('[data-artboard]')?.dataset.artboard;
      if(cmd){
        run(()=>command(cmd));
        if(container===panel&&!e.detail){
          const control=cmd==='up'?up:down;
          (control.disabled?list.querySelector('[aria-current=true]'):control).focus();
        }
      }
    };
    for(const event of ['input','change','pointerdown'])container.addEventListener(event,e=>e.stopPropagation());
    container.onkeydown=e=>{
      // Keep typing and arrow keys in these controls out of Vector's tool shortcuts.
      if(e.target.matches('input,select')||e.key===' '||e.key==='Enter')e.stopPropagation();
    };
  }
  for(const input of [name,...numberFields]){
    input.onkeydown=e=>{
      if(e.key==='Escape'||e.key==='Enter'){
        e.preventDefault();
        if(e.key==='Escape')input.value=input.defaultValue;
        input.blur();
      }
    };
    input.onchange=()=>{
      if(input===name){
        const value=name.value.trim();
        if(!value)status('Enter an artboard name.');
        else if(value!==name.defaultValue)run(()=>action('rename',value));
      }else if(!input.checkValidity())status(input.validationMessage);
      else if(input.valueAsNumber!==+input.defaultValue){
        const [x,y,w,h]=numberFields.map(el=>el.valueAsNumber);
        run(()=>action('resize',{x,y,w,h,moveArtwork:move.checked}));
      }
      input.value=input.defaultValue;
    };
  }

  function row(){
    const el=document.createElement('div');
    el.className='ve-artboard-row';
    el.innerHTML='<button type="button" class="ve-artboard-choose"><span></span><small></small></button>';
    el.firstElementChild.onclick=()=>run(()=>choose(el.dataset.artboardId));
    return el;
  }
  let previousId,previousTotal;
  function revealActive(){
    const row=up.parentElement;
    if(!panel.open||!list.clientHeight)return;
    if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop;
    else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)
      list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight;
  }
  panel.ontoggle=revealActive;
  function paint(){
    const boards=items(),id=current(),index=boards.findIndex(b=>b.id===id),active=boards[index];
    if(!active)return;
    const editing=editMode(),all=showAll(),total=boards.length;
    button('tool').setAttribute('aria-pressed',String(editing));
    button('fitAll').setAttribute('aria-pressed',String(all));
    button('fitAll').title=all?'Show active artboard':'Fit all artboards';
    editor.hidden=!editing;
    for(const input of [name,...numberFields]){
      const value=String(active[input.dataset.artboardField]);
      input.defaultValue=value;
      if(id!==previousId||input!==document.activeElement)input.value=value;
    }
    for(const [cmd,disabled] of [['up',index===0],['down',index===total-1],['delete',total===1]]){
      more.querySelector('[value="'+cmd+'"]').disabled=disabled;
    }
    send.hidden=total===1||!!group?.disabled;
    if(previousTotal!==total){
      panel.querySelector('summary span').textContent=total;
      if(total===1||!previousTotal||previousTotal===1)panel.open=total>1;
      while(list.childElementCount>total)list.lastElementChild.remove();
      while(list.childElementCount<total)list.append(row());
      picker.length=total;send.length=total+1;
      previousTotal=total;
    }
    boards.forEach((board,i)=>{
      const selected=i===index,label=(i+1)+' · '+board.name;
      for(const option of [picker.options[i],send.options[i+1]]){
        if(option.value!==board.id)option.value=board.id;
        if(option.text!==label)option.text=label;
      }
      send.options[i+1].disabled=selected;
      const el=list.children[i],pick=el.firstElementChild;
      el.dataset.artboardId=board.id;
      pick.setAttribute('aria-current',String(selected));
      pick.title=board.name+' · '+board.w+' × '+board.h;
      if(pick.firstElementChild.textContent!==label)pick.firstElementChild.textContent=label;
      if(pick.lastElementChild.textContent!==String(board.count))pick.lastElementChild.textContent=board.count;
      pick.lastElementChild.setAttribute('aria-label',board.count+' '+(board.count===1?'object':'objects'));
    });
    picker.value=id;picker.title=active.name;
    up.disabled=index===0;down.disabled=index===total-1;
    if(up.parentElement!==list.children[index]||previousId!==id){
      list.children[index].append(up,down);
      revealActive();
    }
    previousId=id;
  }
  return {paint};
}
