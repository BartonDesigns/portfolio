// MIT • Designer Josh Editor • static SVG subset, no remote dependencies
import {linePanel,lineStyles,bindFeel,shapeLine} from './line.js?v=studio-fluid-1';
const NS = 'http://www.w3.org/2000/svg';
const geometry = new Map(Object.entries({
  rect:'x y width height rx ry', circle:'cx cy r', ellipse:'cx cy rx ry',
  line:'x1 y1 x2 y2', polyline:'points', polygon:'points', path:'d', text:'x y'
}).map(([type,keys])=>[type,keys.split(' ')]));
const common = 'fill stroke stroke-width opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset fill-rule fill-opacity stroke-opacity transform font-size font-family font-weight text-anchor letter-spacing'.split(' ');
const palette = ['#142f47','#4979c2','#91c9bf','#ff603d','#ffcc58','#fbf2de','#ffffff','#17181a'];
const num = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
const okay = (test, message='Invalid vector project.')=>{if(!test) throw Error(message)};
const finite = x=>num.test(x) && Math.abs(+x)<=1e6;
const parts = str=>str.trim().split(/[\s,]+/);
const safeText = t=>typeof t==='string' && t.length<=4096 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(t);
function validTransform(s){
  if(s.length>2048) return false;
  let rest=s;
  while(rest.length){
    let t=rest.match(/^(matrix|translate|rotate|scale|skewX|skewY)\s*\(([^()]*)\)[,\s]*/);
    if(!t) return false;
    const n=parts(t[2]);
    if(!n.every(finite) || !({matrix:[6],translate:[1,2],rotate:[1,3],scale:[1,2],skewX:[1],skewY:[1]})[t[1]].includes(n.length)) return false;
    rest=rest.slice(t[0].length);
  }
  return true;
}
function paint(s) {
  if(/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(s) || /^rgba?\(\s*[\d.%, ]+\)$/i.test(s)) return true;
  return s==='none' || (/^[a-z]+$/i.test(s) && !/^(inherit|unset|initial|currentcolor|revert)$/i.test(s) && globalThis.CSS?.supports('color',s));
}
function attrs(type, raw) {
  okay(raw && typeof raw==='object' && !Array.isArray(raw));
  const out={};
  for(const [k,v] of Object.entries(raw)){
    okay(typeof v==='string'||typeof v==='number');
    const s=String(v).trim();
    okay(common.includes(k)||geometry.get(type)?.includes(k),'Unsupported SVG attribute: '+k.slice(0,80));
    let valid;
    switch(k){
      case 'stroke': case 'fill': valid=paint(s); break;
      case 'd': valid=/^[Mm][\d\s.,eEaAcChHlLmMqQsStTvVzZ+\-]+$/.test(s) && s.length<=200000; break;
      case 'points': {const p=parts(s); valid=p.length>=4&&p.length%2===0&&p.every(finite); break;}
      case 'font-family': valid=/^[a-z0-9 ,'"_-]{1,120}$/i.test(s); break;
      case 'font-weight': valid=/^(normal|bold|[1-9]00)$/.test(s); break;
      case 'text-anchor': valid=/^(start|middle|end)$/.test(s); break;
      case 'stroke-linecap': valid=/^(butt|round|square)$/.test(s); break;
      case 'stroke-linejoin': valid=/^(round|bevel|miter)$/.test(s); break;
      case 'stroke-miterlimit': valid=finite(s)&&+s>=1;break;
      case 'stroke-dasharray': {
        const d=parts(s);
        valid=s==='none'||s.length<=1024&&d.length<=64&&!/,\s*,/.test(s)
          &&d.every(t=>finite(t)&&+t>=0)&&d.some(t=>+t>0);
        break;
      }
      case 'fill-rule': valid=/^(nonzero|evenodd)$/.test(s); break;
      case 'transform': valid=validTransform(s); break;
      case 'opacity': case 'fill-opacity': case 'stroke-opacity': valid=finite(s)&&+s>=0&&+s<=1; break;
      default: valid=finite(s)&&(!['width','height','rx','ry','r','font-size','stroke-width'].includes(k)||+s>=0);
    }
    okay(valid,'Unsupported SVG value for '+k+'. Use plain paths and solid colors.');
    out[k]=s;
  }
  return out;
}
function checkView(view) {
  okay(Array.isArray(view)&&view.length===4&&view.every(n=>typeof n==='number'&&finite(n))&&view[2]>=1&&view[3]>=1&&view[2]<=16384&&view[3]<=16384,'Use a viewBox between 1 and 16,384 units per side.');
  return [...view];
}
export function validateVector(data){
  okay(data?.version===1&&Array.isArray(data.layers)&&data.layers.length<=1500,'Expected a v1 vector project with up to 1,500 shapes.');
  let size=0;
  const layers=data.layers.map(l=>{
    okay(geometry.has(l?.type),'Unsupported vector layer.');
    const item={type:l.type,attrs:attrs(l.type,l.attrs)};
    for(const key of ['locked','hidden']){
      if(l[key]!==undefined){okay(typeof l[key]==='boolean','Invalid layer flag.');if(l[key])item[key]=true}
    }
    if(l.name!==undefined){okay(safeText(l.name)&&l.name.length<=100,'Invalid layer name.');if(l.name.trim())item.name=l.name.trim()}
    if(l.type==='text'){okay(safeText(l.text));item.text=l.text}
    size+=JSON.stringify(item).length;
    okay(size<=3000000,'Project exceeds 3 MB of vector data.');
    return item;
  });
  return {version:1,view:checkView(data.view),layers};
}
export function parseSVG(source){
  okay(source.length<=3000000,'SVG is larger than 3 MB.');
  const xml=source.trim().replace(/^<\?xml\s+[^?]*\?>/,'');
  okay(!/<[!?]/.test(xml.replace(/<!--[\s\S]*?-->/g,'')) && !/<!DOCTYPE|<!ENTITY|<\?/i.test(xml),'Remove XML declarations, processing instructions and DTDs.');
  const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
  const svg=doc.documentElement;
  okay(svg.nodeName==='svg'&&!doc.querySelector('parsererror'),'Not a valid SVG.');
  const dim=k=>Number((svg.getAttribute(k)||'').replace(/px$/,''));
  const view=svg.hasAttribute('viewBox')?parts(svg.getAttribute('viewBox')).map(Number):[0,0,dim('width'),dim('height')];
  checkView(view);
  const layers=[];
  let count=0;
  function read(el,parent,depth){
    const t=el.nodeName, group=t==='g'||el===svg;
    okay(depth<25&&++count<=2000,'SVG is too complex.');
    okay((el.namespaceURI===NS||el.namespaceURI===null)&&(group||geometry.has(t)),'Unsupported SVG element: '+t.slice(0,80)+'. Use basic shapes and paths.');
    const raw=Object.create(null);
    for(const {name,value} of el.attributes){
      if(name==='id')continue;
      if(el===svg && ['width','height','viewBox','version'].includes(name))continue;
      if(el===svg && name==='xmlns' && value===NS)continue;
      if(el===svg && name==='xmlns:xlink' && value==='http://www.w3.org/1999/xlink')continue;
      if(group&&name==='opacity'&&+value!==1)throw Error('Flatten group opacity before importing.');
      raw[name]=value;
    }
    const own=attrs(t,raw);
    if(group)delete own.opacity;
    const merged={...parent,...own};
    if(parent.transform&&own.transform)merged.transform=parent.transform+' '+own.transform;
    if(group){
      for(const node of el.childNodes){
        if(node.nodeType===1)read(node,merged,depth+1);
        else okay(node.nodeType===8||!node.textContent.trim(),'Unexpected content inside SVG group.');
      }
    }else{
      okay(!el.children.length&& (t==='text'||!el.textContent.trim()),'Nested shape content is unsupported.');
      layers.push({type:t,attrs:merged,...(t==='text'?{text:el.textContent}:{})});
    }
  }
  read(svg,{},0);
  okay(layers.length,'SVG has no editable shapes.');
  return validateVector({version:1,view,layers});
}
function svgNode(tag,a={},text){
  const n=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(a))n.setAttribute(k,v);
  if(text!==undefined)n.textContent=text;
  return n;
}
function serialize(data){
  const {view,layers}=validateVector(data);
  const art=svgNode('svg',{viewBox:view.join(' '),width:view[2],height:view[3]});
  layers.filter(l=>!l.hidden).forEach(l=>art.append(svgNode(l.type,l.attrs,l.text)));
  return new XMLSerializer().serializeToString(art);
}
function sample(){
  const [ink,blue,teal,red,gold,cream]=palette;
  const layers=[];
  const add=(type,fill,g,text)=>layers.push({type,attrs:{fill,...g},text});
  add('rect',cream,{x:0,y:0,width:1200,height:900});
  add('circle',gold,{cx:800,cy:300,r:207});
  add('path',red,{d:'M0 560 Q200 540 400 340 T790 345 Q1030 570 1200 370 L1200 900 H0Z'});
  add('path',teal,{d:'M0 405 Q155 370 380 555 T850 490 Q1010 345 1200 460 V900 H0Z'});
  add('path',blue,{d:'M0 752 C430 290 730 970 1200 520 V900 H0Z'});
  add('path',ink,{d:'M0 655 C400 508 500 997 1200 648 V900 H0Z'});
  const label=(x,y,size,fill,text,spacing=0)=>add('text',fill,{x,y,'font-size':size,'font-family':'Arial, sans-serif','font-weight':'700','letter-spacing':spacing},text);
  label(65,146,123,ink,'Pacific',-6);
  label(73,208,24,ink,'COASTAL STUDIES',6);
  label(74,840,23,cream,'CALIFORNIA     /     01',4);
  return validateVector({version:1,view:[0,0,1200,900],layers});
}
const tools=[
  ['Select','V','M5 3 20 13 13 14 10 21Z'],
  ['Nodes','A','M4 16Q5 4 19 9 M2 14H6V18H2Z M17 7H21V11H17Z M4 14L5 4H15 M13 2H17V6H13Z'],
  ['Pen','B','M2 22 7 7 16 4 20 8 17 17 2 22ZM2 22 10 14 M10 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM16 4 19 1 23 5 20 8'],
  ['Rect','R','M4 5H20V19H4Z'],
  ['Ellipse','E','M21 12A9 8 0 1 1 3 12A9 8 0 1 1 21 12Z'],
  ['Line','L','M4 20 20 4'],
  ['Pencil','P','M4 15 16 3 21 8 9 20 3 21Z M13 6 18 11'],
  ['Text','T','M5 7V4H19V7 M12 4V20 M8 20H16']
];
const markup=`<style>
.je-ve{height:100%;min-height:440px;color:var(--ink,#212631);background:white;display:flex;flex-direction:column;font:14px/1.35 system-ui,sans-serif;--bd:var(--line,#dfe2e8);--ac:var(--accent,#3853d9)}
.je-ve *{box-sizing:border-box}
.je-ve button,.je-ve input,.je-ve select{font:inherit;color:inherit;background:white;border:1px solid var(--bd);border-radius:8px;padding:6px 9px;min-height:34px;min-width:0}
.je-ve button{cursor:pointer;white-space:nowrap}
.je-ve button:hover:not(:disabled){background:#f0f2f8}
.je-ve button:disabled{opacity:.38;cursor:default}
.je-ve :focus-visible{outline:2px solid var(--ac);outline-offset:2px}
.je-ve button[aria-pressed=true],.je-ve button[aria-current=true]{background:#ecf0ff;color:var(--ac);border-color:#bdc9ff}
.je-ve .ve-bar{display:flex;align-items:center;gap:6px;padding:10px 14px;overflow:auto;border-bottom:1px solid var(--bd);flex-shrink:0}
.je-ve .ve-bar button{display:flex;align-items:center;gap:6px;flex-shrink:0}
.je-ve .ve-bar [data-tool]{border-color:transparent}
.je-ve .ve-bar [data-tool][aria-pressed=true]{border-color:#bdc9ff}
.je-ve .ve-bar [data-tool] svg{width:19px;height:19px}
.je-ve .ve-spacer{flex:1;min-width:6px}
.je-ve .ve-main{min-height:0;flex:1;display:grid;grid-template-columns:minmax(0,1fr) 258px}
.je-ve .ve-board{display:grid;place-items:center;min-height:0;min-width:0;overflow:hidden;background:#f1f2f5;padding:26px;position:relative}
.je-ve .ve-board>svg{display:block;touch-action:none;user-select:none;box-shadow:0 3px 14px #09143819;background-color:white;background-image:repeating-conic-gradient(#eeeeef 0 25%,white 0 50%);background-size:18px 18px}
.je-ve .ve-side{min-height:0;overflow:auto;border-left:1px solid var(--bd);padding:0 15px 20px}
.je-ve .ve-section{padding:15px 0;display:grid;gap:10px;border-bottom:1px solid var(--bd)}
.je-ve .ve-row{display:flex;align-items:center;gap:6px;min-width:0}
.je-ve .ve-row>*{flex:1;min-width:0}
.je-ve .ve-row label{font-size:13px;display:flex;align-items:center;gap:5px}
.je-ve input{width:100%}
.je-ve input[type=color]{padding:2px;height:34px;min-width:37px;cursor:pointer}
.je-ve .ve-row [type=checkbox]{width:16px;min-height:16px;flex:none}
.je-ve .ve-pal button{padding:0;border-radius:50%;min-height:0;aspect-ratio:1;border:1px solid #0002}
.je-ve .ve-list{display:grid;gap:4px}
.je-ve .ve-list button{text-align:left;overflow:hidden;text-overflow:ellipsis;border-color:transparent}
.je-ve .ve-list i{display:inline-block;width:13px;height:13px;margin-right:8px;border-radius:4px;border:1px solid #0002}
.je-ve .ve-path,.je-ve .ve-nodes{display:grid;gap:6px}
.je-ve .ve-nodes button,.je-ve .ve-path button{font-size:13px;padding-inline:5px}
.je-ve .ve-line{border:1px solid var(--bd);border-radius:8px;padding:7px 9px}
.je-ve .ve-line summary{cursor:pointer;font-size:13px;font-weight:600;line-height:20px}
.je-ve .ve-line[open] summary{margin-bottom:9px}
.je-ve .ve-line .ve-row+.ve-row{margin-top:7px}
.je-ve .ve-line select{font-size:13px;width:100%;padding:5px 4px}
.je-ve .ve-line label{display:grid;grid-template-columns:minmax(0,1fr);gap:4px}
.je-ve .ve-hint{font-size:13px;color:var(--muted,#67707f)}
.je-ve [hidden]{display:none!important}
@media(max-width:1050px){.je-ve .ve-bar [data-tool] span{display:none}}
@media(max-width:740px){
.je-ve .ve-main{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(200px,1fr) minmax(170px,38%)}
.je-ve .ve-side{border-left:none;border-top:1px solid var(--bd)}
.je-ve .ve-section{padding:10px 0}
.je-ve .ve-bar{padding:7px}
.je-ve .ve-board{padding:13px}
.je-ve .ve-pal button{max-width:30px}
.je-ve input:not([type=color]),.je-ve .ve-line select{font-size:16px}
}
.je-ve .ve-main{grid-template-columns:minmax(0,1fr) 278px}
.je-ve .ve-board{padding:40px 24px 24px}
.je-ve .ve-board>svg{overflow:visible}
.je-ve .ve-board .ve-status{pointer-events:none;position:absolute;top:7px;left:9px;background:#182034db;color:white;box-shadow:0 2px 5px #0002;border-radius:6px;padding:4px 9px;font:12px/16px ui-monospace,monospace}
.je-ve .ve-tabs{position:sticky;z-index:1;top:0;display:flex;gap:4px;background:white;padding:10px 0;border-bottom:1px solid var(--bd)}
.je-ve .ve-tabs button{flex:1;border:none;font-weight:600;font-size:13px}
.je-ve .ve-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.je-ve .ve-bar{gap:4px;padding:8px 10px}
.je-ve .ve-bar button{font-size:13px;padding:6px 8px}
.je-ve .ve-list{gap:2px}
.je-ve .ve-layer{display:grid;grid-template-columns:20px minmax(0,1fr) 35px 35px;align-items:center;border-radius:8px;min-height:38px}
.je-ve .ve-layer[data-selected="true"]{background:#edf1ff}
.je-ve .ve-layer button{background:transparent;border:0;padding:5px 4px;font-size:13px}
.je-ve .ve-layer button[data-action]{display:grid;place-items:center}
.je-ve .ve-layer button[data-action] svg{height:17px;width:17px}
.je-ve .ve-layer .ve-grip{width:100%;min-height:34px;display:grid;place-items:center;touch-action:none;cursor:grab;color:#768195;user-select:none}
.je-ve .ve-layer .ve-grip svg{pointer-events:none}
.je-ve .ve-layer[data-drop=before]{box-shadow:0 -2px var(--ac)}
.je-ve .ve-layer[data-drop=after]{box-shadow:0 2px var(--ac)}
.je-ve .ve-layer[data-moving]{opacity:.45}
.je-ve .ve-layer[data-muted=true] button[data-index]{opacity:.5}
.je-ve button:active:not(:disabled){transform:translateY(1px);box-shadow:inset 0 1px 4px #0002}
.je-ve .ve-section{min-width:0;grid-template-columns:minmax(0,1fr)}
.je-ve .ve-section[disabled]{opacity:.6}
.je-ve fieldset{margin:0;border:0}
.je-ve .ve-align button{padding:5px 0;display:grid;place-items:center}
.je-ve .ve-align svg{width:17px;height:17px}
.je-ve .ve-name{font-size:12px;color:var(--muted)}.je-ve .ve-name input{margin-top:5px;color:var(--ink)}
.je-ve svg [data-index]{cursor:inherit}
.je-ve .ve-bar [data-c=svg]{background:var(--ac);border-color:var(--ac);color:white}
.je-ve .ve-bar [data-c=svg]:hover{background:#3048bb}
@media(max-width:1150px){.je-ve .ve-bar [data-tool] span{display:none}}
@media(max-width:740px){
 .je-ve .ve-main{grid-template-columns:minmax(0,1fr)}
 .je-ve .ve-board{padding:34px 12px 16px}
 .je-ve .ve-tabs{padding:6px 0}
 .je-ve .ve-bar button{padding:5px 8px;min-height:38px}
 .je-ve .ve-bar{padding:5px 7px;gap:2px}
 .je-ve .ve-layer{grid-template-columns:32px minmax(0,1fr) 44px 44px;min-height:44px}
 .je-ve .ve-layer button,.je-ve .ve-layer .ve-grip{min-height:42px}
}
${lineStyles}
.je-ve .ve-feel-sample{display:block;width:100%;height:36px;margin:0 auto 2px;background:#f2f5fa;border-radius:6px}
.je-ve .ve-pencil-feel{min-width:0}
</style>
<div class="ve-bar" role="toolbar" aria-label="Vector tools">
${tools.map(([name,key,d])=>`<button data-tool="${name}" aria-label="${name}" title="${name} (${key})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg><span>${name}</span></button>`).join('')}
<button data-c="snap" title="Snap to artboard and object edges or centers. Hold Alt to bypass." aria-pressed="true">Snap</button><div class="ve-spacer"></div>
<button data-c="undo" title="Undo (Ctrl or ⌘ Z)">Undo</button>
<button data-c="redo" title="Redo (Ctrl or ⌘ Shift Z)">Redo</button>
<button data-c="blank">Blank</button>
<button data-c="svg">Export SVG</button>
<button data-c="png">PNG</button>
</div>
<div class="ve-main">
<div class="ve-board"><svg tabindex="0" role="group" aria-label="Vector artboard. Tap artwork to select. Use Nodes to select an anchor, arrows to move and Delete to remove."></svg><span class="ve-status" hidden></span></div>
<div class="ve-side">
<div class="ve-tabs"><button data-pane="edit" aria-pressed="true">Properties</button><button data-pane="layers" aria-pressed="false">Layers</button></div>
<div class="ve-properties">
<fieldset class="ve-section ve-props">
<strong class="ve-title"></strong>
<div class="ve-hint"></div>
<div class="ve-pencil-feel" hidden>${linePanel}
<svg class="ve-feel-sample" role="img" aria-label="Pencil preview" viewBox="0 0 224 36"><path fill="none" stroke-linecap="round" stroke-linejoin="round"></path></svg></div>
<div class="ve-path" hidden>
<div class="ve-row"><button data-c="finish">Finish path</button><button data-c="close">Close path</button><button data-c="cancel-path">Cancel</button></div>
</div>
<div class="ve-nodes" hidden>
<div class="ve-row"><label>X <input data-field="pointX" aria-label="Anchor X on artboard" type="number" step="any"></label><label>Y <input data-field="pointY" aria-label="Anchor Y on artboard" type="number" step="any"></label></div>
<div class="ve-row"><button data-c="smooth" title="Convert to a smooth point">Smooth</button><button data-c="corner" title="Remove curve handles at this point">Corner</button><button data-c="link" aria-pressed="false" title="Align handles when dragging. Hold Alt or Option to move independently.">Link</button></div>
<div class="ve-row"><button data-c="split" title="Bisect the segment after this anchor">Add anchor</button><button data-c="remove-node">Delete anchor</button></div>
</div>
<input data-field="text" aria-label="Text content" maxlength="4096">
<div class="ve-row">
<label>Fill <input data-field="fill" type="color"></label>
<label><input data-field="clear" type="checkbox">None</label>
</div>
<div class="ve-row ve-pal">${palette.map(c=>`<button title="Fill ${c}" aria-label="Fill ${c}" data-color="${c}" style="background:${c}"></button>`).join('')}</div>
<div class="ve-row">
<label>Stroke <input data-field="stroke" type="color"></label>
<label>px <input data-field="stroke-width" type="number" min="0" max="10000" step="any"></label>
</div>
<div class="ve-row ve-ink-options">
<label><input data-field="noStroke" type="checkbox">No stroke</label><button data-c="swap" title="Swap fill and stroke (Shift X)">Swap</button>
</div>
<details class="ve-line"><summary>Stroke &amp; fill options</summary>
<div class="ve-row">
<label>Cap<select data-field="stroke-linecap"><option value="butt">Butt</option><option value="round">Round</option><option value="square">Square</option></select></label>
<label>Join<select data-field="stroke-linejoin"><option value="miter">Miter</option><option value="round">Round</option><option value="bevel">Bevel</option></select></label>
</div>
<div class="ve-row"><label>Miter limit<input data-field="stroke-miterlimit" type="number" min="1" max="1000000" step="any"></label>
<label>Dash offset<input data-field="stroke-dashoffset" type="number" min="-1000000" max="1000000" step="any"></label></div>
<div class="ve-row"><label>Dash and gap lengths<input data-field="stroke-dasharray" placeholder="Solid · try 10 5" maxlength="1024" autocomplete="off" spellcheck="false"></label></div>
<div class="ve-row"><label>Stroke %<input data-field="stroke-opacity" type="number" min="0" max="100" step="any"></label>
<label>Fill %<input data-field="fill-opacity" type="number" min="0" max="100" step="any"></label></div>
<div class="ve-row"><label>Fill rule<select data-field="fill-rule"><option value="nonzero">Nonzero</option><option value="evenodd">Even-odd</option></select></label></div>
</details>
<label class="ve-row">Opacity <input data-field="opacity" type="range" min="0" max="100"><output></output></label>
<label class="ve-row">Type size <input data-field="font-size" type="number" min="1" max="4096" step="any"></label>
</fieldset>
<fieldset class="ve-section ve-object">
<div class="ve-row"><label>X <input data-field="x" type="number" step="any"></label><label>Y <input data-field="y" type="number" step="any"></label></div>
<div class="ve-row"><label>W <input data-field="w" type="number" min="0.01" step="any"></label><label>H <input data-field="h" type="number" min="0.01" step="any"></label></div>
<div class="ve-row ve-align" role="group" aria-label="Align to artboard">
${[['left','M3 3V21 M6 6H19V10H6Z M6 14H14V18H6Z'],['center','M12 2V22 M3 6H21V10H3Z M7 14H17V18H7Z'],['right','M21 3V21 M5 6H18V10H5Z M10 14H18V18H10Z'],['top','M3 3H21 M6 6V19H10V6Z M14 6V14H18V6Z'],['middle','M2 12H22 M6 3V21H10V3Z M14 7V17H18V7Z'],['bottom','M3 21H21 M6 5V18H10V5Z M14 10V18H18V10Z']].map(([name,d])=>`<button data-c="align-${name}" title="Align ${name} to artboard" aria-label="Align ${name} to artboard"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="${d}"/></svg></button>`).join('')}
</div>
<div class="ve-row"><button data-c="rotate">Rotate 15°</button><button data-c="flip">Flip X</button></div>
<div class="ve-row"><button data-c="copy">Duplicate</button><button data-c="del">Delete</button></div>
</fieldset>
<div class="ve-section">
<strong>Artboard</strong>
<div class="ve-row"><label>W <input data-field="width" type="number" min="1" max="16384"></label><label>H <input data-field="height" type="number" min="1" max="16384"></label></div>
</div>
</div>
<div class="ve-section ve-stack" hidden>
<div class="ve-row"><strong>Order</strong><button data-c="up" aria-label="Move layer forward">Raise</button><button data-c="down" aria-label="Move layer backward">Lower</button></div>
<label class="ve-name">Layer name<input data-field="name" aria-label="Layer name" maxlength="100"></label>
<div class="ve-list"></div>
</div>
</div></div>`;

const round=n=>Math.round(n*1e5)/1e5;
function baseMatrix(el){
  const m=el.transform.baseVal.consolidate()?.matrix;
  return m?new DOMMatrix([m.a,m.b,m.c,m.d,m.e,m.f]):new DOMMatrix();
}
function transform(a,m){
  const values=[m.a,m.b,m.c,m.d,m.e,m.f].map(round);
  okay(values.every(finite),'Transform exceeds supported range.');
  a.transform='matrix('+values.join(' ')+')';
}
function bounds(el){
  const {x,y,width,height}=el.getBBox(), m=baseMatrix(el);
  const corners=[[x,y],[x+width,y],[x,y+height],[x+width,y+height]].map(p=>new DOMPoint(...p).matrixTransform(m));
  const xx=corners.map(p=>p.x),yy=corners.map(p=>p.y);
  const left=Math.min(...xx),top=Math.min(...yy);
  return {x:left,y:top,w:Math.max(...xx)-left,h:Math.max(...yy)-top};
}
function hex(c){
  const ctx=document.createElement('canvas').getContext('2d');
  if(c&&c!=='none')ctx.fillStyle=c;
  if(ctx.fillStyle.startsWith('#'))return ctx.fillStyle.slice(0,7);
  ctx.fillRect(0,0,1,1);
  return '#'+[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(x=>x.toString(16).padStart(2,'0')).join('');
}
// Convert the SVG commands we can edit into explicit absolute segments.
// Keep source bytes intact until an actual drag. Arc commands, oversized paths,
// and unfamiliar or malformed sequences remain selectable as whole shapes.
function pathModel(l) {
  const a=l?.attrs;
  if(!a)return null;
  const poly=l.type==='polygon'||l.type==='polyline';
  const result=[];
  if(poly){
    const coords=parts(a.points||'');
    if(coords.length>1600||coords.length<4||coords.length%2||!coords.every(finite))return null;
    for(let i=0;i<coords.length;i+=2)result.push({cmd:i?'L':'M',p:[+coords[i],+coords[i+1]]});
  }else if(l.type==='path'&&a.d&&a.d.length<60000){
    const raw=a.d;
    const lex=/[MLHVQTCZSmlhvqtczs]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
    if(raw.replace(lex,'').replace(/[,\s]/g,''))return null;
    const tokens=raw.match(lex)||[];
    let i=0,x=0,y=0,mx=0,my=0,op='';
    const alpha=s=>s&&/^[a-z]$/i.test(s);
    while(i<tokens.length){
      if(result.length>=800)return null;
      if(alpha(tokens[i]))op=tokens[i++];
      if(!op)return null;
      let cmd=op.toUpperCase();
      const rel=cmd!==op,n={M:2,L:2,H:1,V:1,Q:4,T:2,C:6,S:4,Z:0}[cmd];
      if(n===undefined||i+n>tokens.length)return null;
      let p=tokens.slice(i,i+n).map(Number);i+=n;
      if(!p.every(finite))return null;
      if(cmd==='Z'){x=mx;y=my;op='';result.push({cmd,p});continue}
      if(rel)p=p.map((v,k)=>v+((cmd==='V'||k%2)?y:x));
      if(cmd==='H'){p=[p[0],y];cmd='L'}
      if(cmd==='V'){p=[x,p[0]];cmd='L'}
      if(cmd==='S'||cmd==='T'){
        const prev=result.at(-1);
        cmd=cmd==='S'?'C':'Q';
        const same=prev?.cmd===cmd;
        p=[same?2*x-prev.p.at(-4):x,same?2*y-prev.p.at(-3):y,...p];
      }
      if(!p.every(finite))return null;
      x=p.at(-2);y=p.at(-1);
      if(cmd==='M'){mx=x;my=y;op=rel?'l':'L'}
      result.push({cmd,p});
    }
  }else return null;
  if(!result.length||result[0].cmd!=='M')return null;
  return {poly,closed:l.type==='polygon',segments:result};
}
// Keep new marks within the same budget as Nodes. Thin only redundant
// samples in screen space; very long gestures retain both endpoints.
function sampleInk(points,p,unit){
  const b=points.at(-1),a=points.at(-2);
  if(b&&Math.hypot(p.x-b.x,p.y-b.y)<unit*.65)return;
  if(a){
    const x=p.x-a.x,y=p.y-a.y,dx=b.x-a.x,dy=b.y-a.y;
    const len=Math.hypot(x,y),dot=dx*x+dy*y;
    if(dot>0&&dot<len*len&&Math.abs(dx*y-dy*x)<unit*.22*len)points.pop();
  }
  points.push(p);
  if(points.length>760){
    const last=points.at(-1);
    points.splice(0,points.length,...points.filter((v,i)=>i%2===0||v===last));
  }
}
function inkPath(points){
  const xy=p=>round(p.x)+' '+round(p.y);
  let d='M'+xy(points[0]);
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    // Keep sharp reversals. Else join quadratic segments at common tangents.
    if((b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)<=0)d+=' L'+xy(b);
    else d+=' Q'+xy(b)+' '+xy({x:(b.x+c.x)/2,y:(b.y+c.y)/2});
  }
  return d+' L'+xy(points.at(-1)); // zero-length round cap paints a tap
}
// Convert the stabilized path to ordinary editable SVG commands. Strong
// smoothing interpolates each anchor with aligned, length-limited tangents.
function pencilLine(points,feel){
  const q=shapeLine(points.map(p=>[p.x,p.y,1]),{...feel,limit:760}).map(([x,y])=>({x,y}));
  const xy=p=>round(p.x)+' '+round(p.y);
  if(q.length<3)return inkPath(q);
  if(feel.rough>=35||!feel.smooth)return 'M'+q.map(xy).join(' L');
  if(feel.smooth<60)return inkPath(q);
  const tangents=q.map((p,i)=>{
    const a=q[i-1]||p,b=q[i+1]||p;
    const dx=p.x-a.x,dy=p.y-a.y,ex=b.x-p.x,ey=b.y-p.y;
    const prev=Math.hypot(dx,dy),next=Math.hypot(ex,ey);
    if(prev&&next&&dx*ex+dy*ey<.25*prev*next)return [0,0];
    const length=Math.hypot(b.x-a.x,b.y-a.y)||1;
    return [(b.x-a.x)/length,(b.y-a.y)/length];
  });
  let d='M'+xy(q[0]);
  for(let i=1;i<q.length;i++){
    const a=q[i-1],b=q[i],r=Math.hypot(b.x-a.x,b.y-a.y)/3;
    const [u,v]=tangents[i-1],[x,y]=tangents[i];
    d+=' C'+xy({x:a.x+u*r,y:a.y+v*r})+' '+xy({x:b.x-x*r,y:b.y-y*r})+' '+xy(b);
  }
  return d;
}
function appendDrawing(data,input){
  okay(input&&Object.keys(input).length===1&&Object.hasOwn(input,'layers')&&Array.isArray(input.layers)
    &&input.layers.length&&input.layers.length+data.layers.length<=1500,'Pass a nonempty layers array within the 1,500 layer limit.');
  for(const item of input.layers){
    okay(item?.type==='path'&&Object.keys(item).every(k=>['type','name','attrs'].includes(k)),
      'Only editable path layers with attrs and optional name are supported.');
  }
  const next=validateVector({...data,layers:[...data.layers,...input.layers]});
  for(const item of next.layers.slice(data.layers.length)){
    const model=pathModel(item);
    okay(model?.segments.some(seg=>['L','C','Q'].includes(seg.cmd))
      &&!/(?:[a-z]\s*,|,\s*(?:,|[a-z]|$))/i.test(item.attrs.d),
      'Use editable paths with at most 800 segments, without arcs.');
  }
  return next;
}

function pointPatch(model,index,j,x,y) {
  okay(finite(x)&&finite(y),'Point out of range.');
  const seg=model.segments[index];
  seg.p[j]=round(x);seg.p[j+1]=round(y);
  return geometryPatch(model);
}
// The native shape always remains the source of truth. Editing creates
// absolute coordinates only when an anchor or a control actually changes.
function geometryPatch(model){
  return model.poly?{points:model.segments.map(s=>s.p.join(',')).join(' ')}
    :{d:model.segments.map(s=>s.cmd+s.p.join(' ')).join(' ')};
}
const tail=s=>s.p.slice(-2);
function samePoint(a,b){return a[0]===b[0]&&a[1]===b[1]}
function contour(model,i){
  const s=model.segments;
  if(!s[i]||s[i].cmd==='Z')return null;
  let start=i,end=i;
  while(start>0&&!['M','Z'].includes(s[start].cmd))start--;
  if(s[start].cmd!=='M')return null; // implicit subpath following Z
  while(s[end+1]&&!['M','Z'].includes(s[end+1].cmd))end++;
  const closed=model.closed||s[end+1]?.cmd==='Z';
  const duplicate=closed&&end>start&&samePoint(tail(s[start]),tail(s[end]));
  const first=i===start||duplicate&&i===end;
  return {start,end,closed,duplicate,first,
    prev:first?duplicate?end:null:i,
    next:first?start<end?start+1:null:i<end?i+1:null};
}
function adjacentControls(model,index){
  const c=contour(model,index),s=model.segments;
  if(!c)return {};
  const a=s[c.prev],b=s[c.next];
  return {incoming:a?.p.length>2?[c.prev,a.p.length-4]:null,
    outgoing:b?.p.length>2?[c.next,0]:null};
}
function moveAnchor(model,i,x,y){
  const s=model.segments, [ox,oy]=tail(s[i]),c=contour(model,i);
  const shifted=new Set();
  function move(j,k){
    const id=j+':'+k;if(shifted.has(id))return;
    shifted.add(id);
    const p=s[j].p,u=round(p[k]+x-ox),v=round(p[k+1]+y-oy);
    okay(finite(u)&&finite(v),'Point out of range.');
    p[k]=u;p[k+1]=v;
  }
  move(i,s[i].p.length-2);
  if(c?.first&&c.duplicate){
    move(c.start,0);move(c.end,s[c.end].p.length-2);
  }
  for(const ctrl of Object.values(adjacentControls(model,i)))if(ctrl)move(...ctrl);
  return geometryPatch(model);
}
function moveControl(model,i,j,x,y,anchor,linked){
  if(linked&&model.segments[i].cmd==='C'&&anchor!=null){
    const {incoming,outgoing}=adjacentControls(model,anchor);
    const other=j===0?incoming:outgoing;
    if(other&&model.segments[other[0]].cmd==='C'){
      const q=model.segments[other[0]].p,k=other[1],[ax,ay]=tail(model.segments[anchor]);
      const d=Math.hypot(x-ax,y-ay),len=Math.hypot(q[k]-ax,q[k+1]-ay);
      if(d>0&&len>0){
        const u=round(ax+(ax-x)*len/d),v=round(ay+(ay-y)*len/d);
        okay(finite(u)&&finite(v),'Point out of range.');
        q[k]=u;q[k+1]=v;
      }
    }
  }
  return pointPatch(model,i,j,x,y);
}
function canChange(model,i){
  if(!model||i==null)return null;
  const c=contour(model,i);
  if(!c)return null;
  const count=c.end-c.start+1-Number(c.duplicate);
  const ok=count>1,room=model.segments.length<800;
  return {...c,count,split:ok&&room,remove:count>(c.closed?3:2),
    smooth:ok&&(!c.closed||c.duplicate||!c.first&&i!==c.end||room)};
}
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// de Casteljau subdivision retains the original curve, including quadratics.
function splitSegment(model,i){
  const c=canChange(model,i),s=model.segments;
  okay(c?.split,'Choose a segment on a path with fewer than 800 points.');
  let j=c.next;
  if(j==null&&c.closed){
    const p=lerp(tail(s[c.end]),tail(s[c.start]),.5);
    s.splice(c.end+1,0,{cmd:'L',p});return c.end+1;
  }
  if(j==null)j=i; // open endpoint, use its incoming segment
  const seg=s[j],a=tail(s[j-1]),b=tail(seg);
  let first,second;
  if(seg.cmd==='C'){
    const u=seg.p.slice(0,2),v=seg.p.slice(2,4),q=lerp(a,u,.5),r=lerp(u,v,.5),t=lerp(v,b,.5);
    const l=lerp(q,r,.5),h=lerp(r,t,.5);
    first=[...q,...l,...lerp(l,h,.5)];second=[...h,...t,...b];
  }else if(seg.cmd==='Q'){
    const q=lerp(a,seg.p,.5),r=lerp(b,seg.p,.5);
    first=[...q,...lerp(q,r,.5)];second=[...r,...b];
  }else{first=lerp(a,b,.5);second=b}
  s.splice(j,1,{cmd:seg.cmd,p:first},{cmd:seg.cmd,p:second});
  return j;
}
function dropAnchor(model,i){
  const c=canChange(model,i),s=model.segments;
  okay(c?.remove,'Keep at least two anchors on open paths or three on closed paths.');
  if(c.first){
    const newStart=tail(s[c.start+1]);
    if(c.duplicate){
      const close=s[c.end];close.p.splice(-2,2,...newStart);
    }
    s.splice(c.start,2,{cmd:'M',p:newStart});return c.start;
  }
  const prev=s[i],next=s[i+1];
  if(prev.cmd==='C'&&next?.cmd==='C')next.p.splice(0,2,...prev.p.slice(0,2));
  s.splice(i,1);
  return i-1;
}
function setSmooth(model,i,smooth){
  const c=canChange(model,i),s=model.segments;
  okay(c&&(smooth?c.smooth:c.count>1),'Choose an editable anchor first.');
  if(c.first)i=c.start;
  if(model.poly){
    if(!smooth)return i;
    if(model.closed)s.push({cmd:'Z',p:[]});
    model.poly=false;model.closed=false;
  }
  let {prev,next}=c;
  if(c.closed&&!c.duplicate&&(c.first||i===c.end)&&smooth){
    s.splice(c.end+1,0,{cmd:'L',p:tail(s[c.start])});
    if(c.first)prev=c.end+1;else next=c.end+1;
  }
  const a=tail(s[i]),left=prev==null?null:tail(s[prev-1]),right=next==null?null:tail(s[next]);
  const delta=(right||a).map((v,k)=>v-(left||a)[k]);
  const len=Math.hypot(...delta);
  if(smooth)okay(len>0,'Neighboring anchors must be distinct.');
  function cubic(j,end,other){
    if(j==null)return;
    const seg=s[j];
    if(!smooth&&seg.cmd==='L')return;
    const p=tail(s[j-1]),q=tail(seg);
    let controls=seg.cmd==='C'?seg.p.slice(0,4):seg.cmd==='Q'
      ?[...lerp(p,seg.p,2/3),...lerp(q,seg.p,2/3)]:[...p,...q];
    const d=smooth?Math.hypot(other[0]-a[0],other[1]-a[1])/(3*len):0;
    const ctrl=a.map((v,k)=>round(v+(end?-d:d)*delta[k]));
    okay(ctrl.every(finite),'Control out of range.');
    controls.splice(end?2:0,2,...ctrl);
    if(!smooth&&samePoint(p,controls)&&samePoint(q,controls.slice(2))){seg.cmd='L';seg.p=q}
    else {seg.cmd='C';seg.p=[...controls.map(round),...q]}
  }
  cubic(prev,true,left);cubic(next,false,right);return i;
}
function writeModel(item,model){
  if(!model.poly&&item.type!=='path'){
    item.type='path';delete item.attrs.points;
  }
  Object.assign(item.attrs,geometryPatch(model));
  okay(pathModel(item),'Path too complex to keep editing.');
}
function penPath(points,closed=false){
  const xy=(p,h=0)=>[round(p.x+h*p.dx),round(p.y+h*p.dy)].join(' ');
  let d='M'+xy(points[0]);
  for(let i=1;i<points.length+Number(closed);i++){
    const a=points[i-1],b=points[i%points.length];
    const curve=a.dx||a.dy||b.dx||b.dy;
    if(curve)d+=' C'+xy(a,1)+' '+xy(b,-1)+' '+xy(b);
    else if(i<points.length)d+=' L'+xy(b);
  }
  return d+(closed?' Z':'');
}
function snapAxis(start,length,delta,targets,tolerance) {
  let shift=0,guide=null,distance=tolerance;
  for(const t of targets){
    for(const fraction of [0,.5,1]){
      const gap=t-(start+delta+length*fraction);
      if(Math.abs(gap)<distance){distance=Math.abs(gap);shift=gap;guide=t}
    }
  }
  return {delta:delta+shift,guide};
}
function stretch(b,handle,dx,dy,constrain) {
  const ax=handle.includes('w')?-1:handle.includes('e')?1:0;
  const ay=handle.includes('n')?-1:handle.includes('s')?1:0;
  let sx=ax&&b.w?Math.max(.01,1+ax*dx/b.w):1;
  let sy=ay&&b.h?Math.max(.01,1+ay*dy/b.h):1;
  if(constrain)sx=sy=Math.abs(sx-1)>Math.abs(sy-1)?sx:sy;
  return {x:b.x+b.w*(1-ax)/2,y:b.y+b.h*(1-ay)/2,sx,sy};
}
const icons={
  eye:'M2 12Q12 -3 22 12Q12 27 2 12Z M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12Z',
  hidden:'M3 3L21 21 M3 10Q2 11 2 12Q6 18 12 18L14 18 M9 6Q17 4 22 12L20 15',
  locked:'M5 10H19V21H5Z M8 10V7A4 4 0 0 1 16 7V10 M12 14V17',
  unlocked:'M5 10H19V21H5Z M8 10V7A4 4 0 0 1 16 7 M12 14V17',
  grip:'M9 6H9.2 M9 12H9.2 M9 18H9.2 M15 6H15.2 M15 12H15.2 M15 18H15.2'
};
function symbol(name){
  const n=svgNode('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':name==='grip'?3:1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true});
  n.append(svgNode('path',{d:icons[name]}));return n;
}

function mount(root,api){
  const ui=document.createElement('div');ui.className='je-ve';ui.innerHTML=markup;root.replaceChildren(ui);
  const $=sel=>ui.querySelector(sel), field=k=>$('[data-field="'+k+'"]'),cmd=k=>$('[data-c="'+k+'"]');
  const svg=$('.ve-board svg'), art=svgNode('g'), overlay=svgNode('g');
  // Keep the artwork clipped, but allow outer handles in the board margin.
  const crop=svgNode('svg',{overflow:'hidden'});crop.append(art);svg.append(crop,overlay);
  const coarse=matchMedia('(pointer: coarse)').matches;
  const pencil={fill:'none',stroke:palette[0],'stroke-width':5,opacity:1,'stroke-linejoin':'round','stroke-linecap':'round'};
  let snapping=true,sorting=null,anchor=null,link=false;
  function lineSample(feel){
    const path=$('.ve-feel-sample path'),width=Math.min(9,Math.max(1,+pencil['stroke-width']||1));
    const sample=Array.from({length:55},(_,i)=>({x:9+i*3.8,y:18-8*Math.sin(i*.116)+1.9*Math.sin(i*1.82)}));
    path.setAttribute('d',pencilLine(sample,{...feel,unit:1,width,seed:71}));
    path.setAttribute('stroke',pencil.stroke);path.setAttribute('stroke-width',width);
    path.setAttribute('stroke-dasharray',pencil['stroke-dasharray']??'none');
  }
  const lineFeel=bindFeel(ui,lineSample);
  const draft=[],forward=[];
  const inking=()=>tool==='Pencil'||tool==='Pen';
  let data=sample(), tool='Select', selected=-1, drag=null, disposed=false;
  const history=[],redo=[], defaults={fill:palette[3],stroke:palette[0],'stroke-width':0,opacity:1,'font-size':68};
  const layer=()=>data.layers[selected], node=()=>art.children[selected];
  const snapshot=()=>JSON.stringify([data,selected]);
  function restore(s){[data,selected]=JSON.parse(s);tool='Select';anchor=null;render()}
  function remember(before){
    history.push(before);redo.length=0;
    while(history.length>40||history.reduce((n,s)=>n+s.length,0)>16000000)history.shift();
  }
  function edit(fn){
    const old=snapshot();
    try{fn(); data=validateVector(data);remember(old);render()}
    catch(e){restore(old);throw e}
  }
  function pane(name){
    $('.ve-properties').hidden=name!=='edit';$('.ve-stack').hidden=name!=='layers';
    ui.querySelectorAll('[data-pane]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===name)));
    if(name==='layers')sidebar();else $('.ve-list').replaceChildren();
    $('.ve-side').scrollTop=0;
  }
  function guides(){
    const [x,y,w,h]=data.view, xs=[x,x+w/2,x+w],ys=[y,y+h/2,y+h];
    if(data.layers.length<=250)for(const [i,l] of data.layers.entries()){
      if(i===selected||l.hidden)continue;
      const b=bounds(art.children[i]);
      xs.push(b.x,b.x+b.w/2,b.x+b.w);ys.push(b.y,b.y+b.h/2,b.y+b.h);
    }
    return {xs,ys};
  }
  function outline(){
    overlay.replaceChildren();
    const readout=$('.ve-status');readout.hidden=true;
    if(tool==='Pen'){
      const scale=svg.getScreenCTM()?.a;
      if(scale)previewPen(1/scale);
      return;
    }
    if(!node())return;
    const scale=svg.getScreenCTM()?.a;
    if(!scale||!svg.clientWidth)return;
    const b=bounds(node()),ink=layer().locked?'#737b8c':'#3853d9',unit=1/scale;
    const draw=(tag,atts)=>{const s=svgNode(tag,{fill:'none',stroke:ink,'stroke-width':1.4*unit,'pointer-events':'none',...atts});overlay.append(s);return s};
    const line=(x1,y1,x2,y2,stroke=ink)=>draw('line',{x1,y1,x2,y2,stroke,'stroke-width':unit});
    const handle=(x,y,id,cursor,dot=false)=>{
      const size=(dot?4.2:4)*unit;
      const color=!dot&&id.startsWith('pt:'+anchor+':')?ink:'white';
      const n=draw(dot?'circle':'rect',{...(dot?{cx:x,cy:y,r:size}:{x:x-size,y:y-size,width:size*2,height:size*2,rx:unit}),fill:color});
      const hit=draw('circle',{cx:x,cy:y,r:(coarse?13:8)*unit,fill:'transparent',stroke:'none',cursor,'pointer-events':'all'});
      hit.dataset.handle=id;
      hit.onpointerenter=()=>n.setAttribute('fill','#b6ccff');hit.onpointerleave=()=>n.setAttribute('fill',color);
    };
    for(const k of ['x','y','w','h']){
      field(k).value=round(b[k]);field(k).disabled=(k==='w'||k==='h')&&!b[k];
    }
    if(layer().hidden)return;
    if(drag?.moved){
      const [x,y,w,h]=data.view,g=drag.guide;
      if(g?.x!=null)line(g.x,y,g.x,y+h,'#dc278e');
      if(g?.y!=null)line(x,g.y,x+w,g.y,'#dc278e');
      readout.hidden=false;
      readout.textContent=drag.angle!=null?Math.round(drag.angle)+'°':
        drag.kind==='move'?'X '+Math.round(b.x)+'  Y '+Math.round(b.y):
        Math.round(b.w)+' × '+Math.round(b.h);
    }
    if(tool==='Nodes'&&!layer().locked){
      const model=drag?.model||pathModel(layer());
      if(model){
        const matrix=baseMatrix(node());
        if(anchor!=null&&model.segments[anchor]?.p.length){
          const p=new DOMPoint(...tail(model.segments[anchor])).matrixTransform(matrix);
          field('pointX').value=round(p.x);field('pointY').value=round(p.y);
          if(drag?.kind==='anchor')readout.textContent='X '+round(p.x)+'  Y '+round(p.y);
        }
        let last=null,start=null;const nodes=[];
        const focused=anchor!=null?adjacentControls(model,anchor):null;
        const pathOutline=svgNode(layer().type,{...layer().attrs,'pointer-events':'none',fill:'none',stroke:ink,
          'stroke-width':1,'stroke-dasharray':'none','stroke-opacity':.5,opacity:1,'vector-effect':'non-scaling-stroke'});
        overlay.append(pathOutline);
        for(const [index,{cmd,p}] of model.segments.entries()){
          if(cmd==='Z'){last=start;continue}
          const at=j=>new DOMPoint(p[j],p[j+1]).matrixTransform(matrix),end=at(p.length-2);
          if(cmd==='M')start=end;
          for(let j=0;j<p.length-2;j+=2){
            const match=ctrl=>ctrl&&ctrl[0]===index&&ctrl[1]===j;
            if(focused?!Object.values(focused).some(match):model.segments.length>32)continue;
            const control=at(j),connect=j===0?last:end;
            if(cmd==='C'&&connect&&control.x===connect.x&&control.y===connect.y)continue;
            if(connect)line(connect.x,connect.y,control.x,control.y);
            if(cmd==='Q')line(end.x,end.y,control.x,control.y);
            nodes.push([control,index,j,true]);
          }
          nodes.push([end,index,p.length-2,false]);last=end;
        }
        // Put the active controls last so a dense run of points cannot occlude them.
        if(focused)nodes.sort((a,b)=>Number(a[3])-Number(b[3]));
        for(const [p,i,j,dot] of nodes)handle(p.x,p.y,'pt:'+i+':'+j,'move',dot);
        return;
      }
    }
    draw('rect',{x:b.x,y:b.y,width:b.w,height:b.h});
    if(layer().locked||tool!=='Select')return;
    const mx=b.x+b.w/2,my=b.y+b.h/2,right=b.x+b.w,bottom=b.y+b.h,space=(coarse?34:22)*unit;
    if(b.w>0&&b.h>0){
      for(const [x,y,id] of [[b.x,b.y,'nw'],[right,b.y,'ne'],[right,bottom,'se'],[b.x,bottom,'sw']]){
        if(id==='se'||(b.w>=space&&b.h>=space))handle(x,y,id,id+'-resize');
      }
    }
    if(b.w>0&&(b.h===0||b.h>2*space)){handle(b.x,my,'w','ew-resize');handle(right,my,'e','ew-resize')}
    if(b.h>0&&(b.w===0||b.w>2*space)){handle(mx,b.y,'n','ns-resize');handle(mx,bottom,'s','ns-resize')}
    let ry=b.y-(coarse?24:20)*unit;
    const room=svg.getBoundingClientRect().top-svg.parentElement.getBoundingClientRect().top;
    if(ry<data.view[1]-(room-8)*unit)ry=bottom+20*unit;
    line(mx,ry<my?b.y:bottom,mx,ry);handle(mx,ry,'rotate','grab',true);
  }
  function size(){
    const board=svg.parentElement, css=getComputedStyle(board);
    const padding=parseFloat(css.paddingLeft)+parseFloat(css.paddingRight);
    const vertical=parseFloat(css.paddingTop)+parseFloat(css.paddingBottom);
    const [, ,w,h]=data.view;
    const ratio=Math.max(.0001,Math.min((board.clientWidth-padding)/w,(board.clientHeight-vertical)/h));
    svg.style.width=w*ratio+'px';svg.style.height=h*ratio+'px';outline();
  }
  function sidebar(){
    const isInk=inking(),l=layer(),a=isInk?pencil:l?.attrs||defaults,text=l?.type==='text';
    $('.ve-props').disabled=$('.ve-object').disabled=!!l?.locked;
    $('.ve-name').hidden=!l;
    field('name').value=l?.name||'';
    field('name').disabled=!!l?.locked;
    field('name').placeholder=l?.type||'';
    $('[data-pane=layers]').textContent='Layers · '+data.layers.length;
    $('.ve-title').textContent=l?l.name||l.type[0].toUpperCase()+l.type.slice(1):tool==='Select'?'Vector canvas':tool;
    $('.ve-hint').textContent=l?'Drag to move. Shift constrains resize.':tool==='Select'?'Select artwork to edit, or draw a new shape.':tool==='Text'?'Tap the canvas to place text.':'Drag on the canvas to draw.';
    if(l?.locked)$('.ve-hint').textContent='Locked. Unlock in Layers to edit.';
    else if(l?.hidden)$('.ve-hint').textContent='Hidden. Show in Layers to see changes.';
    else if(tool==='Nodes')$('.ve-hint').textContent=!l?'Pick a path, polygon or polyline.':pathModel(l)?'Drag square anchors or round curve handles.':'Select a path without arcs, up to 800 segments.';
    else if(l)$('.ve-hint').textContent='Drag to resize or rotate. Shift constrains, Alt skips snap.';
    if(tool==='Pencil')$('.ve-hint').textContent='Drag to draw or tap for a dot. Press A for nodes, V to select.';
    if(tool==='Pen')$('.ve-hint').textContent=draft.length?'Tap or drag the next anchor. Tap the first to close, or finish for an open path.':'Tap to place an anchor. Drag as you place it to pull curve handles.';
    $('.ve-pencil-feel').hidden=tool!=='Pencil';
    if(tool==='Pencil')lineSample(lineFeel());
    $('.ve-path').hidden=tool!=='Pen';
    cmd('finish').disabled=draft.length<2;
    cmd('close').disabled=draft.length<3;
    cmd('cancel-path').disabled=!draft.length;
    const activeModel=tool==='Nodes'&&l&&!l.locked&&!l.hidden?pathModel(l):null;
    const state=canChange(activeModel,anchor);
    if(activeModel)$('.ve-hint').textContent=state?
      'Drag the filled point or its handles. Arrows nudge. Link aligns both tangents.':'Select a square anchor to edit the curve.';
    $('.ve-nodes').hidden=!state;
    cmd('split').disabled=!state?.split;
    cmd('remove-node').disabled=!state?.remove;
    cmd('smooth').disabled=!state?.smooth;
    cmd('corner').disabled=!state||activeModel.poly||state.count<2;
    cmd('link').setAttribute('aria-pressed',String(link));
    $('.ve-ink-options').hidden=isInk;
    field('fill-opacity').closest('label').hidden=isInk;
    field('fill-rule').closest('.ve-row').hidden=isInk;
    field('noStroke').checked=!a.stroke||a.stroke==='none'||+a['stroke-width']===0;
    field('stroke-linecap').value=a['stroke-linecap']??'butt';
    field('stroke-linejoin').value=a['stroke-linejoin']??'miter';
    field('stroke-miterlimit').value=a['stroke-miterlimit']??4;
    field('stroke-dashoffset').value=a['stroke-dashoffset']??0;
    field('stroke-dasharray').value=a['stroke-dasharray']==='none'?'':a['stroke-dasharray']??'';
    field('fill-rule').value=a['fill-rule']??'nonzero';
    for(const key of ['fill-opacity','stroke-opacity'])field(key).value=round(100*(a[key]??1));
    field('fill').closest('.ve-row').hidden=isInk;
    field('stroke-width').min=isInk?'0.01':'0';
    ui.querySelectorAll('[data-color]').forEach(b=>{
      b.title=(isInk?'Stroke ':'Fill ')+b.dataset.color;
      b.setAttribute('aria-label',b.title);
    });
    field('text').hidden=!text;field('text').value=l?.text||'';
    field('font-size').parentElement.hidden=!text&&tool!=='Text';
    field('font-size').value=a['font-size']??16;
    field('fill').value=hex(a.fill);field('clear').checked=a.fill==='none';
    field('stroke').value=hex(a.stroke==='none'||!a.stroke?defaults.stroke:a.stroke);
    field('stroke-width').value=(!a.stroke||a.stroke==='none')?0:a['stroke-width']??1;
    field('opacity').value=Math.round((a.opacity??1)*100);$('output').textContent=field('opacity').value+'%';
    field('width').value=data.view[2];field('height').value=data.view[3];
    $('.ve-object').hidden=!l;
    cmd('up').disabled=!l||l.locked||selected===data.layers.length-1;cmd('down').disabled=selected<1||l?.locked;
    cmd('snap').setAttribute('aria-pressed',String(snapping));
    cmd('undo').disabled=!history.length&&!draft.length;cmd('redo').disabled=!(draft.length?forward.length:forward.length||redo.length);
    const list=$('.ve-list');list.replaceChildren();
    if(!$('.ve-stack').hidden)data.layers.forEach((item,i)=>{
      const b=document.createElement('button'),swatch=document.createElement('i');
      b.dataset.index=i;b.setAttribute('aria-current',String(i===selected));
      swatch.style.backgroundColor=item.attrs.fill==='none'?item.attrs.stroke:item.attrs.fill||'black';
      const label=item.name||item.text||item.type+' '+(i+1);
      const row=document.createElement('div'),grip=document.createElement('span');
      row.dataset.row=i;row.dataset.selected=String(i===selected);row.dataset.muted=String(!!item.hidden);row.className='ve-layer';
      grip.className='ve-grip';grip.title=item.locked?'Unlock to reorder':'Drag to reorder';
      grip.append(symbol('grip'));b.append(swatch,document.createTextNode(label));b.title=label;
      row.append(grip,b);
      for(const [key,icon,action] of [['hidden',item.hidden?'hidden':'eye',item.hidden?'Show':'Hide'],['locked',item.locked?'locked':'unlocked',item.locked?'Unlock':'Lock']]){
        const toggle=document.createElement('button');
        toggle.dataset.action=key;toggle.append(symbol(icon));toggle.title=action+' '+label;
        toggle.setAttribute('aria-label',toggle.title);row.append(toggle);
      }
      list.prepend(row);
    });
    ui.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));
    svg.style.cursor=tool==='Select'?'default':tool==='Text'?'text':'crosshair';
  }
  function render(){
    svg.setAttribute('viewBox',data.view.join(' '));
    crop.setAttribute('viewBox',data.view.join(' '));
    ['x','y','width','height'].forEach((k,i)=>crop.setAttribute(k,data.view[i]));
    art.replaceChildren();
    data.layers.forEach((l,i)=>{
      const n=svgNode(l.type,l.attrs,l.text);n.dataset.index=i;
      if(l.hidden)n.setAttribute('visibility','hidden');
      if(l.locked||l.hidden)n.style.pointerEvents='none';
      art.append(n);
    });
    sidebar();size();
  }
  function select(i,name='Select'){
    if(tool==='Pen'&&name!=='Pen'){
      if(draft.length>1){
        finishPath(false);
        if(i<0&&(name==='Select'||name==='Nodes'))i=selected;
      }else resetPath();
    }
    anchor=null;selected=i;tool=name;sidebar();outline();
  }
  function apply(patch){
    okay(!drag&&!sorting&&!draft.length,'Finish drawing first.');
    const i=patch?.index??selected;
    okay(Number.isInteger(i)&&data.layers[i],'Select a layer first.');
    okay(!data.layers[i].locked,'Unlock the layer before editing.');
    edit(()=>{
      selected=i;tool='Select';anchor=null;
      const l=layer();
      if(patch.attrs)l.attrs={...l.attrs,...patch.attrs};
      if(patch.text!==undefined){okay(l.type==='text','Select a text layer.');l.text=patch.text}
    });
  }
  function draw(input){
    okay(!disposed&&!drag&&!sorting&&!draft.length,'Finish editing before drawing.');
    const next=appendDrawing(data,input),added=next.layers.length-data.layers.length;
    edit(()=>{data=next;selected=data.layers.length-1;tool='Select'});
    return {added,layerCount:data.layers.length};
  }
  function change(k,v){
    if(k==='width'||k==='height'){edit(()=>data.view[k==='width'?2:3]=+v);return}
    if(k==='name'){if(layer()&&!layer().locked)edit(()=>layer().name=v.trim());return}
    if(k==='text'){apply({text:v});return}
    if(k==='pointX'||k==='pointY'){
      if(tool!=='Nodes'||anchor==null||layer()?.locked||layer()?.hidden)return;
      const model=pathModel(layer()),base=baseMatrix(node());
      const p=new DOMPoint(...tail(model.segments[anchor])).matrixTransform(base);
      p[k==='pointX'?'x':'y']=+v;
      const dest=p.matrixTransform(base.inverse());
      edit(()=>Object.assign(layer().attrs,moveAnchor(model,anchor,dest.x,dest.y)));
      return;
    }
    if(['x','y','w','h'].includes(k)){
      const b=bounds(node()),m=baseMatrix(node());
      const t=new DOMMatrix();
      if(k==='x'||k==='y')t.translateSelf(k==='x'?+v-b.x:0,k==='y'?+v-b.y:0);
      else t.translateSelf(b.x,b.y).scaleSelf(k==='w'?+v/b.w:1,k==='h'?+v/b.h:1).translateSelf(-b.x,-b.y);
      edit(()=>transform(layer().attrs,t.multiply(m)));return;
    }
    if(k==='clear'){k='fill';v=v?'none':defaults.fill==='none'?palette[3]:defaults.fill}
    if(k==='stroke-dasharray'&&!v.trim())v='none';
    if(k==='noStroke'){k='stroke';v=v?'none':field('stroke').value}
    const a={[k]:k.endsWith('opacity')?+v/100:v};
    const current=inking()?pencil:layer()?.attrs||defaults;
    if(k==='stroke-width'&&+v>0&&(!current.stroke||current.stroke==='none'))a.stroke=field('stroke').value;
    if(k==='stroke'&&v!=='none'&&+field('stroke-width').value===0)a['stroke-width']=+current['stroke-width']||3;
    try{appearance(a)}catch(err){sidebar();outline();throw err}
  }
  function appearance(a){
    if(layer()){
      okay(!layer().locked,'Unlock the layer before editing.');
      edit(()=>Object.assign(layer().attrs,a));
    }else{
      Object.assign(inking()?pencil:defaults,attrs('rect',a));
      sidebar();outline();
    }
  }
  async function download(png){
    const blob=new Blob([serialize(data)],{type:'image/svg+xml'});
    if(!png)return api.download(blob,'artwork.svg');
    const [,,w,h]=data.view;
    okay(w*h<=16000000&&Math.max(w,h)<=8192,'PNG limit: 16 MP and 8,192 px per side. Export SVG instead.');
    const url=URL.createObjectURL(blob);
    try{
      const img=new Image();img.src=url;await img.decode();
      const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      const out=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      okay(out,'Cannot render PNG at that size.');if(!disposed)return api.download(out,'artwork.png');
    }finally{URL.revokeObjectURL(url)}
  }
  function previewPen(unit){
    const samples=drag?.kind==='pen'?[...draft,drag.anchor]:draft;
    if(!samples.length)return;
    const path=penPath(samples);
    overlay.append(svgNode('path',{...pencil,d:path,'pointer-events':'none'}));
    const color='#3853d9';
    const dot=(x,y,r,fill='white')=>overlay.append(svgNode('circle',{cx:x,cy:y,r:r*unit,fill,stroke:color,'stroke-width':1.5*unit}));
    const anchor=samples.at(-1);
    if(anchor.dx||anchor.dy){
      const {x,y,dx,dy}=anchor;
      overlay.append(svgNode('line',{x1:x-dx,y1:y-dy,x2:x+dx,y2:y+dy,stroke:color,'stroke-width':unit}));
      dot(x-dx,y-dy,3);dot(x+dx,y+dy,3);
    }
    for(const [i,p] of samples.entries()){
      if(!i&&draft.length>=3)dot(p.x,p.y,8,'none');
      dot(p.x,p.y,4,p===anchor?color:'white');
    }
  }
  function resetPath(){
    draft.length=0;forward.length=0;
  }
  function finishPath(closed){
    if(draft.length<(closed?3:2)){resetPath();sidebar();outline();return}
    const attrs={...pencil,d:penPath(draft,closed)};
    const next=appendDrawing(data,{layers:[{type:'path',attrs}]});
    resetPath();
    edit(()=>{data=next;tool='Nodes';selected=data.layers.length-1;anchor=null});
  }
  function penMove(e){
    const tip=point(e),p=drag.anchor;
    let dx=tip.x-p.x,dy=tip.y-p.y;
    const dist=Math.hypot(dx,dy);
    if(dist*svg.getScreenCTM().a<(coarse?5:2))dx=dy=0;
    else if(e.shiftKey){
      const theta=Math.round(Math.atan2(dy,dx)*4/Math.PI)*Math.PI/4;
      dx=dist*Math.cos(theta);dy=dist*Math.sin(theta);
    }
    okay([p.x-dx,p.x+dx,p.y-dy,p.y+dy].every(finite),'Control out of range.');
    p.dx=round(dx);p.dy=round(dy);outline();
  }
  function nodeAction(c){
    const model=pathModel(layer());
    if(tool!=='Nodes'||anchor==null||!model||layer().hidden||layer().locked)return;
    if(c==='link'){link=!link;sidebar();return}
    edit(()=>{
      if(c==='split')anchor=splitSegment(model,anchor);
      if(c==='remove-node')anchor=dropAnchor(model,anchor);
      if(c==='smooth'||c==='corner'){
        link=c==='smooth';anchor=setSmooth(model,anchor,link);
      }
      writeModel(layer(),model);
    });
  }
  function command(c){
    if(drag)return;
    if(c==='finish'||c==='close'){finishPath(c==='close');return}
    if(c==='cancel-path'){resetPath();sidebar();outline();return}
    if(c==='undo'||c==='redo'){
      if(tool==='Pen'&&(draft.length||forward.length)){
        const [src,dst]=c==='undo'?[draft,forward]:[forward,draft];
        if(src.length){dst.push(src.pop());sidebar();outline();return}
        if(c==='redo')return;
        resetPath();
      }
      const [from,to]=c==='undo'?[history,redo]:[redo,history];
      if(from.length){
        const prev=tool;
        to.push(snapshot());restore(from.pop());
        if(prev==='Pencil'||prev==='Pen')select(-1,prev);
        if(prev==='Nodes'&&layer())select(selected,'Nodes');
      }
      return;
    }
    if(c==='swap'){
      if(inking()||layer()?.locked)return;
      const a=layer()?.attrs||defaults;
      const stroke=a.stroke&&+a['stroke-width']!==0?a.stroke:'none';
      appearance({fill:stroke,stroke:a.fill??'#000000','stroke-width':+a['stroke-width']||1,
        'stroke-opacity':a['fill-opacity']??1,'fill-opacity':a['stroke-opacity']??1});
      return;
    }
    if(['smooth','corner','link','split','remove-node'].includes(c)){nodeAction(c);return}
    if(c==='svg'||c==='png'){okay(!draft.length,'Finish the path before export.');download(c==='png').catch(e=>api.status(e.message));return}
    if(c==='snap'){snapping=!snapping;cmd('snap').setAttribute('aria-pressed',String(snapping));return}
    if(c==='blank'){okay(!draft.length,'Finish or cancel the current path first.');resetPath();edit(()=>{data.layers=[];selected=-1;tool='Select'});return}
    if(!layer()||layer().locked)return;
    anchor=null;
    edit(()=>{
      if(c==='del'){data.layers.splice(selected,1);selected=-1}
      else if(c==='copy'){
        const l=structuredClone(layer());
        transform(l.attrs,new DOMMatrix().translate(16,16).multiply(baseMatrix(node())));
        data.layers.splice(++selected,0,l);
      }else if(c==='up'||c==='down'){
        const to=selected+(c==='up'?1:-1);
        if(data.layers[to]){data.layers.splice(to,0,data.layers.splice(selected,1)[0]);selected=to}
      }else if(c.startsWith('align-')){
        const b=bounds(node()),[x,y,w,h]=data.view;
        const [dx,dy]={left:[x-b.x,0],center:[x+(w-b.w)/2-b.x,0],right:[x+w-b.x-b.w,0],
          top:[0,y-b.y],middle:[0,y+(h-b.h)/2-b.y],bottom:[0,y+h-b.y-b.h]}[c.slice(6)];
        transform(layer().attrs,new DOMMatrix().translate(dx,dy).multiply(baseMatrix(node())));
      }else if(c==='rotate'||c==='flip'){
        const b=bounds(node()),x=b.x+b.w/2,y=b.y+b.h/2;
        const t=new DOMMatrix().translate(x,y);
        if(c==='rotate')t.rotateSelf(15);else t.scaleSelf(-1,1);
        transform(layer().attrs,t.translate(-x,-y).multiply(baseMatrix(node())));
      }
    });
  }
  const guard=fn=>e=>{try{fn(e)}catch(err){if(drag)cancel();if(sorting)endSort(false);api.status(err.message)}};
  ui.onclick=guard(e=>{
    const b=e.target.closest('button');if(!b||drag||sorting)return;
    if(b.dataset.pane){if(tool==='Pen'&&b.dataset.pane==='layers'){finishPath(false);if(tool==='Pen')select(-1)}pane(b.dataset.pane);return}
    if(b.dataset.action){
      const i=+b.closest('[data-row]').dataset.row;
      edit(()=>{selected=i;anchor=null;if(inking())tool='Select';data.layers[i][b.dataset.action]=!data.layers[i][b.dataset.action]});return;
    }
    if(b.dataset.tool){
      const name=b.dataset.tool;
      select(name==='Nodes'||(tool==='Nodes'&&name==='Select')?selected:-1,name);pane('edit');
    }
    else if(b.dataset.color)change(inking()?'stroke':'fill',b.dataset.color);
    else if(b.dataset.index!==undefined){select(+b.dataset.index,tool==='Nodes'?'Nodes':'Select');svg.focus({preventScroll:true})}
    else command(b.dataset.c);
  });
  ui.oninput=e=>{
    if(layer()?.locked||drag||sorting)return;
    if(e.target===field('opacity')){
      $('output').textContent=e.target.value+'%';
      node()?.setAttribute('opacity',e.target.value/100);
    }
    if(e.target===field('fill')||e.target===field('stroke'))node()?.setAttribute(e.target.dataset.field,e.target.value);
  };
  // A stable parent keeps pointer capture while the row order is previewed.
  const list=$('.ve-list');
  list.onpointerdown=guard(e=>{
    const grip=e.target.closest('.ve-grip');
    if(!grip||drag||sorting||e.button!==0)return;
    const row=grip.closest('[data-row]'),from=+row.dataset.row;
    if(data.layers[from].locked)return;
    e.preventDefault();list.setPointerCapture(e.pointerId);
    row.dataset.moving='';sorting={from,row,to:from,id:e.pointerId};
  });
  list.onpointermove=guard(e=>{
    if(!sorting||e.pointerId!==sorting.id)return;
    const box=$('.ve-side').getBoundingClientRect();
    if(e.clientY<box.top+65)$('.ve-side').scrollTop-=12;
    else if(e.clientY>box.bottom-25)$('.ve-side').scrollTop+=12;
    const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-row]');
    if(!row||!list.contains(row))return;
    const marker=list.querySelector('[data-drop]');if(marker)delete marker.dataset.drop;
    sorting.to=+row.dataset.row;
    if(sorting.to!==sorting.from)row.dataset.drop=sorting.to>sorting.from?'before':'after';
  });
  function endSort(commit){
    if(!sorting)return;
    const {from,to,row}=sorting;sorting=null;
    delete row.dataset.moving;
    const marker=list.querySelector('[data-drop]');if(marker)delete marker.dataset.drop;
    if(commit&&from!==to)edit(()=>{data.layers.splice(to,0,data.layers.splice(from,1)[0]);selected=to;anchor=null;if(inking())tool='Select'});
  }
  list.onpointerup=guard(e=>{if(e.pointerId===sorting?.id)endSort(true)});
  list.onpointercancel=list.onlostpointercapture=e=>{if(e.pointerId===sorting?.id)endSort(false)};
  ui.onchange=guard(e=>{
    const el=e.target;
    if(!el.dataset.field||drag||sorting)return;
    if(!el.checkValidity()||(el.type==='number'&&!el.value)){sidebar();outline();return}
    change(el.dataset.field,el.type==='checkbox'?el.checked:el.value);
  });
  const point=(e,inverse=svg.getScreenCTM().inverse())=>{
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse);
    return {x:round(p.x),y:round(p.y)};
  };
  function cancel(){
    if(!drag)return;
    if(drag.kind==='pen'){drag=null;outline();return}
    if(drag.kind==='ink'){drag.preview.remove();drag=null;return}
    const old=drag.old;drag=null;restore(old);
  }
  svg.onpointerdown=guard(e=>{
    if(drag||sorting||e.button!==0)return;
    e.preventDefault();svg.focus({preventScroll:true});
    if(tool==='Pen'){
      if(e.isPrimary===false)return;
      const p=point(e);
      if(draft.length>2&&Math.hypot(p.x-draft[0].x,p.y-draft[0].y)*svg.getScreenCTM().a<=(coarse?16:9)){
        finishPath(true);return;
      }
      okay(data.layers.length<1500&&draft.length<798,'Path limit reached. Finish the path to continue.');
      drag={kind:'pen',id:e.pointerId,anchor:{...p,dx:0,dy:0}};
      svg.setPointerCapture(e.pointerId);outline();return;
    }
    if(tool==='Pencil'){
      if(e.isPrimary===false)return;
      okay(data.layers.length<1500,'Layer limit reached.');
      const points=[point(e)],preview=svgNode('path',{...pencil,d:inkPath(points),'pointer-events':'none'});
      const feel={...lineFeel(),unit:1/svg.getScreenCTM().a,width:+pencil['stroke-width']||1,seed:1+Math.floor(Math.random()*2147483646)};
      drag={kind:'ink',points,preview,feel,id:e.pointerId};
      art.append(preview);
      svg.setPointerCapture(e.pointerId);return;
    }
    const start=point(e),old=snapshot(),{x,y}=start;
    if(tool==='Select'||tool==='Nodes'){
      let handle=e.target.dataset.handle;
      if(tool==='Nodes'&&handle){
        // Several touch targets can overlap. Resolve to the closest visible
        // anchor rather than whichever DOM element was drawn last.
        let min=Infinity;
        for(const n of overlay.children){
          if(!n.dataset.handle)continue;
          const d=Math.hypot(+n.getAttribute('cx')-x,+n.getAttribute('cy')-y);
          if(d<min){min=d;handle=n.dataset.handle}
        }
      }
      if(!handle)select(e.target.dataset.index===undefined?-1:+e.target.dataset.index,tool);
      if(!layer()||layer().locked||layer().hidden)return;
      if(tool==='Nodes'&&!handle)return;
      const base=baseMatrix(node()),b=bounds(node());
      const kind=!handle?'move':handle==='rotate'?'rotate':handle.startsWith('pt:')?'anchor':'resize';
      if(kind==='anchor'){
        const [,idx,j]=handle.split(':').map(Number),model=pathModel(layer());
        if(!model)return;
        const inverse=base.inverse();okay(Number.isFinite(inverse.a),'Cannot edit points on a flattened transform.');
        const coords=model.segments[idx].p;
        const active=j===coords.length-2?idx:j===0?idx-1:idx;
        if(anchor!==active){
          anchor=model.segments[active]?.p.length?active:idx;link=false;
          const {incoming,outgoing}=adjacentControls(model,anchor);
          if(incoming&&outgoing&&[incoming,outgoing].every(([i])=>model.segments[i].cmd==='C')){
            const [x,y]=tail(model.segments[anchor]);
            const [[a,b],[c,d]]=[incoming,outgoing].map(([i,k])=>{
              const v=model.segments[i].p;return [v[k]-x,v[k+1]-y];
            });
            link=a*c+b*d<0&&Math.abs(a*d-b*c)<1e-4*Math.hypot(a,b)*Math.hypot(c,d);
          }
        }
        drag={start,old,id:e.pointerId,kind,base,b,model,inverse,idx,j,origin:[coords[j],coords[j+1]]};
        sidebar();outline();
      }else drag={start,old,id:e.pointerId,kind,base,b,handle,targets:snapping&&kind==='move'?guides():null};
    }else{
      const a={...defaults};
      if(tool==='Text'){
        if(a.fill==='none')a.fill=palette[0];
        edit(()=>{
          selected=data.layers.push({type:'text',attrs:{...a,x,y,'font-family':'Arial, sans-serif'},text:'Text'})-1;
          tool='Select';
        });
        pane('edit');field('text').focus();field('text').select();return;
      }
      delete a['font-size'];
      if(tool==='Line'){
        a.fill='none';a['stroke-width']=+a['stroke-width']||5;
        a['stroke-linecap']??='round';a['stroke-linejoin']??='round';
        if(a.stroke==='none')a.stroke=palette[0];
      }else if(a.fill==='none'&&(!+a['stroke-width']||a.stroke==='none')){a['stroke-width']=3;a.stroke=palette[0]}
      okay(data.layers.length<1500,'Layer limit reached.');
      const type=tool.toLowerCase();
      drag={start,old,id:e.pointerId,kind:type};
      selected=data.layers.push({type,attrs:a})-1;
      const n=svgNode(type,a);n.dataset.index=selected;art.append(n);
    }
    svg.setPointerCapture(e.pointerId);
  });
  function trace(e,finish){
    const {points,preview}=drag,inverse=svg.getScreenCTM().inverse();
    for(const sample of e.getCoalescedEvents?.()||[])sampleInk(points,point(sample,inverse),inverse.a);
    const tip=point(e,inverse);
    sampleInk(points,tip,inverse.a);
    if(finish){
      if(points.length>1)points[points.length-1]=tip;
      else if(points[0].x!==tip.x||points[0].y!==tip.y)points.push(tip);
    }
    const d=pencilLine(points,drag.feel);
    preview.setAttribute('d',d);
    if(finish){
      const next=appendDrawing(data,{layers:[{type:'path',attrs:{...pencil,d}}]});
      remember(snapshot());
      data=next;drag=null;
      preview.removeAttribute('pointer-events');preview.dataset.index=data.layers.length-1;
      sidebar();
    }
  }
  svg.onpointermove=guard(e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.kind==='ink')return trace(e,false);
    if(drag.kind==='pen')return penMove(e);
    const {start:s,kind:k,base,b}=drag,{x,y}=point(e),dx=x-s.x,dy=y-s.y;
    const a=layer().attrs;
    if(!drag.moved&&Math.hypot(dx,dy)*svg.getScreenCTM().a<2)return;
    drag.moved=true;
    if(k==='move'){
      const useSnap=drag.targets&&!e.altKey,dist=5/svg.getScreenCTM().a;
      const sx=useSnap?snapAxis(b.x,b.w,dx,drag.targets.xs,dist):{delta:dx};
      const sy=useSnap?snapAxis(b.y,b.h,dy,drag.targets.ys,dist):{delta:dy};
      if(e.shiftKey){
        const freeze=Math.abs(dx)>Math.abs(dy)?sy:sx;freeze.delta=0;freeze.guide=null;
      }
      drag.guide={x:sx.guide,y:sy.guide};
      transform(a,new DOMMatrix().translate(sx.delta,sy.delta).multiply(base));
    }
    if(k==='rotate'){
      const cx=b.x+b.w/2,cy=b.y+b.h/2;
      let angle=(Math.atan2(y-cy,x-cx)-Math.atan2(s.y-cy,s.x-cx))*180/Math.PI;
      angle=(angle+540)%360-180;
      if(e.shiftKey)angle=Math.round(angle/15)*15;
      drag.angle=angle;
      transform(a,new DOMMatrix().translate(cx,cy).rotate(angle).translate(-cx,-cy).multiply(base));
    }
    if(k==='anchor'){
      const {model,inverse,idx,j,origin}=drag;
      let ux=dx,uy=dy;
      if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))uy=0;else ux=0}
      const px=origin[0]+ux*inverse.a+uy*inverse.c,py=origin[1]+ux*inverse.b+uy*inverse.d;
      Object.assign(a,j===model.segments[idx].p.length-2?
        moveAnchor(model,idx,px,py):moveControl(model,idx,j,px,py,anchor,link&&!e.altKey));
    }
    if(k==='resize'){
      const t=stretch(b,drag.handle,dx,dy,e.shiftKey);
      transform(a,new DOMMatrix().translate(t.x,t.y).scale(t.sx,t.sy).translate(-t.x,-t.y).multiply(base));
    }
    if(k==='rect')Object.assign(a,{x:Math.min(s.x,x),y:Math.min(s.y,y),width:Math.abs(dx),height:Math.abs(dy)});
    if(k==='ellipse')Object.assign(a,{cx:(x+s.x)/2,cy:(y+s.y)/2,rx:Math.abs(dx)/2,ry:Math.abs(dy)/2});
    if(k==='line')Object.assign(a,{x1:s.x,y1:s.y,x2:x,y2:y});
    for(const [key,v] of Object.entries(a))node().setAttribute(key,v);
    outline();
  });
  svg.onpointerup=guard(e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.kind==='ink')return trace(e,true);
    if(drag.kind==='pen'){
      penMove(e);draft.push(drag.anchor);drag=null;forward.length=0;
      sidebar();outline();return;
    }
    if(!drag.moved){
      if(!drag.base){api.status('Drag on the artboard to draw.');const name=tool;cancel();select(-1,name)}
      else drag=null;
      return;
    }
    data=validateVector(data);remember(drag.old);tool=drag.kind==='anchor'?'Nodes':'Select';drag=null;render();
    if($('.ve-stack').hidden)$('.ve-side').scrollTop=0;
  });
  svg.onpointercancel=svg.onlostpointercapture=e=>{if(drag?.id===e.pointerId&&(e.type==='pointercancel'||e.target===svg))cancel()};
  ui.onkeydown=guard(e=>{
    if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    const key=e.key.toUpperCase(),mod=e.ctrlKey||e.metaKey;
    if(key==='ESCAPE'){endSort(false);cancel();resetPath();select(-1);return}
    if(drag||sorting)return;
    if(mod&&key==='Z'){e.preventDefault();command(e.shiftKey?'redo':'undo');return}
    if(mod&&key==='D'){e.preventDefault();command('copy');return}
    if(mod||e.altKey)return;
    if(key==='ENTER'&&tool==='Pen'&&e.target===svg&&draft.length>1){e.preventDefault();finishPath(false);return}
    if(key==='X'&&e.shiftKey){e.preventDefault();command('swap');return}
    if(tool==='Pen'&&draft.length&&['DELETE','BACKSPACE'].includes(key)){e.preventDefault();command('undo');return}
    const name=tools.find(t=>t[1]===key)?.[0];
    if(name){select(name==='Nodes'||name==='Select'?selected:-1,name);pane('edit');return}
    if(!layer()||layer().locked)return;
    const onPoint=tool==='Nodes'&&anchor!=null&&!layer().hidden;
    if(key==='DELETE'||key==='BACKSPACE'){e.preventDefault();command(onPoint?'remove-node':'del');return}
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(Array.isArray(delta)){
      e.preventDefault();const m=new DOMMatrix().translate(...delta.map(n=>n*(e.shiftKey?10:1)));
      if(onPoint){
        const model=pathModel(layer()),inverse=baseMatrix(node()).inverse();
        const [x,y]=tail(model.segments[anchor]);
        edit(()=>Object.assign(layer().attrs,moveAnchor(model,anchor,
          x+inverse.a*m.e+inverse.c*m.f,y+inverse.b*m.e+inverse.d*m.f)));
      }else edit(()=>transform(layer().attrs,m.multiply(baseMatrix(node()))));
    }
  });
  const observer=new ResizeObserver(size);observer.observe(svg.parentElement);render();
  return {
    async importFiles(files){
      okay(files.length===1&&files[0].size<=3000000,'Choose one SVG file up to 3 MB.');
      const next=parseSVG(await files[0].text());
      if(disposed)return;
      endSort(false);cancel();resetPath();edit(()=>{data=next;selected=-1;anchor=null;tool='Select'});
      api.status('SVG opened. '+data.layers.length+' editable layers.');
    },
    async save(){okay(!drag&&!sorting&&!draft.length,'Finish the vector edit before saving.');return validateVector(data)},
    suspend(){endSort(false);cancel()},
    async load(project){
      const next=validateVector(project);endSort(false);cancel();resetPath();data=next;selected=-1;anchor=null;tool='Select';history.length=redo.length=0;render();
    },
    apply,draw,
    destroy(){cancel();disposed=true;observer.disconnect();ui.remove()}
  };
}
export const vector={id:'vector',label:'Vector',formats:'SVG (basic shapes, paths and text, up to 3 MB)',mount};
