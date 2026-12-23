// SPDX-License-Identifier: MIT
// A viewpoint is a reversible displacement in each path's own coordinate
// system. Preserve any transforms the designer has applied to that path.
export function mountViewpoint({ui,art,doc,blocked,matrix,transform,edit,outline,status}){
  const bar=document.createElement('div');
  bar.className='ve-viewpoint';
  bar.hidden=true;
  bar.innerHTML=`
    <div class="ve-shift" title="Shift the selected artboard’s perspective">
      <label>Viewpoint <span></span></label>
      <button type="button" data-at="-100" title="Left viewpoint">Left</button>
      <input type="range" aria-label="Viewpoint" min="-100" max="100" value="0" step="1">
      <button type="button" data-at="100" title="Right viewpoint">Right</button>
      <button type="button" data-at="0" title="Restore the original viewpoint">Reset</button>
    </div>`;
  ui.querySelector('.ve-main').before(bar);
  const controls=bar.querySelector('.ve-shift'), slider=controls.querySelector('input');
  const display=controls.querySelector('span');
  let moving=[], bases;
  function label(value){
    display.textContent=value===null?'Mixed':(value>0?'+':'')+value;
    slider.setAttribute('aria-valuetext',value===null?'Mixed':value===0?'Center':Math.abs(value)+(value<0?' left':' right'));
  }
  function refresh(){
    bases=null;
    const {layers}=doc();
    moving=layers.flatMap((l,i)=>l.viewShift&&!blocked(l)?[{layer:l,node:art.children[i]}]:[]);
    bar.hidden=!moving.length;
    const value=moving[0]?.layer.viewShift.at||0;
    slider.value=value;
    label(moving.some(m=>m.layer.viewShift.at!==value)?null:value);
  }
  function cancel(){
    if(bases){
      for(const {node,layer} of moving){
        if(layer.attrs.transform)node.setAttribute('transform',layer.attrs.transform);
        else node.removeAttribute('transform');
      }
      outline();
    }
    refresh();
  }
  function attempt(action){
    try{action()}catch(error){cancel();status(error.message)}
  }
  function update(at,commit){
    if(!moving.length)return;
    bases??=moving.map(({node})=>matrix(node));
    const values=moving.map(({layer},i)=>{
      const shift=layer.viewShift, delta=(at-shift.at)/100;
      const m=bases[i].multiply(new DOMMatrix([1,0,(shift.shear||0)*delta,1,shift.dx*delta,0]));
      const attrs={};
      transform(attrs,m);
      return attrs.transform;
    });
    if(commit){
      if(moving.every(({layer})=>layer.viewShift.at===at))return cancel();
      edit(()=>moving.forEach(({layer},i)=>{
        layer.attrs.transform=values[i];
        layer.viewShift.at=at;
      }));
    }else{
      moving.forEach(({node},i)=>node.setAttribute('transform',values[i]));
      label(at);
      outline();
    }
  }
  bar.onclick=event=>{
    event.stopPropagation();
    const button=event.target.closest('button');
    if(button)attempt(()=>update(+button.dataset.at,true));
  };
  slider.oninput=event=>{event.stopPropagation();attempt(()=>update(+slider.value,false))};
  slider.onchange=event=>{event.stopPropagation();attempt(()=>update(+slider.value,true))};
  slider.onpointercancel=cancel;
  slider.onkeydown=event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel();slider.blur()}
  };
  return {refresh};
}
