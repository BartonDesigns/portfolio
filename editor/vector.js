// MIT • Designer Josh Editor • static SVG subset, no remote dependencies
const NS = 'http://www.w3.org/2000/svg';
const geometry = new Map(Object.entries({
  rect:'x y width height rx ry', circle:'cx cy r', ellipse:'cx cy rx ry',
  line:'x1 y1 x2 y2', polyline:'points', polygon:'points', path:'d', text:'x y'
}).map(([type,keys])=>[type,keys.split(' ')]));
const common = 'fill stroke stroke-width opacity stroke-linecap stroke-linejoin fill-rule fill-opacity stroke-opacity transform font-size font-family font-weight text-anchor letter-spacing'.split(' ');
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
  ['Rect','R','M4 5H20V19H4Z'],
  ['Ellipse','E','M21 12A9 8 0 1 1 3 12A9 8 0 1 1 21 12Z'],
  ['Line','L','M4 20 20 4'],
  ['Pencil','P','M4 15 16 3 21 8 9 20 3 21Z M13 6 18 11'],
  ['Text','T','M5 7V4H19V7 M12 4V20 M8 20H16']
];
const markup=`<style>
.je-ve{height:100%;min-height:440px;color:var(--ink,#212631);background:white;display:flex;flex-direction:column;font:14px/1.35 system-ui,sans-serif;--bd:var(--line,#dfe2e8);--ac:var(--accent,#3853d9)}
.je-ve *{box-sizing:border-box}
.je-ve button,.je-ve input{font:inherit;color:inherit;background:white;border:1px solid var(--bd);border-radius:8px;padding:6px 9px;min-height:34px;min-width:0}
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
.je-ve input:not([type=color]){font-size:16px}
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
<div class="ve-board"><svg tabindex="0" role="group" aria-label="Vector artboard. Use the Layers list to select, arrow keys to move and Delete to remove."></svg><span class="ve-status" hidden></span></div>
<div class="ve-side">
<div class="ve-tabs"><button data-pane="edit" aria-pressed="true">Properties</button><button data-pane="layers" aria-pressed="false">Layers</button></div>
<div class="ve-properties">
<fieldset class="ve-section ve-props">
<strong class="ve-title"></strong>
<div class="ve-hint"></div>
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
  return {poly,segments:result};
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
  if(model.poly)return {points:model.segments.map(s=>s.p.join(',')).join(' ')};
  return {d:model.segments.map(s=>s.cmd+s.p.join(' ')).join(' ')};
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
  let snapping=true,sorting=null;
  let data=sample(), tool='Select', selected=-1, drag=null, disposed=false;
  const history=[],redo=[], defaults={fill:palette[3],stroke:palette[0],'stroke-width':0,opacity:1,'font-size':68};
  const layer=()=>data.layers[selected], node=()=>art.children[selected];
  const snapshot=()=>JSON.stringify([data,selected]);
  function restore(s){[data,selected]=JSON.parse(s);tool='Select';render()}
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
    if(!node())return;
    const scale=svg.getScreenCTM()?.a;
    if(!scale||!svg.clientWidth)return;
    const b=bounds(node()),ink=layer().locked?'#737b8c':'#3853d9',unit=1/scale;
    const draw=(tag,atts)=>{const s=svgNode(tag,{fill:'none',stroke:ink,'stroke-width':1.4*unit,'pointer-events':'none',...atts});overlay.append(s);return s};
    const line=(x1,y1,x2,y2,stroke=ink)=>draw('line',{x1,y1,x2,y2,stroke,'stroke-width':unit});
    const handle=(x,y,id,cursor,dot=false)=>{
      const size=(dot?4.2:4)*unit;
      const n=draw(dot?'circle':'rect',{...(dot?{cx:x,cy:y,r:size}:{x:x-size,y:y-size,width:size*2,height:size*2,rx:unit}),fill:'white'});
      const hit=draw('circle',{cx:x,cy:y,r:(coarse?13:8)*unit,fill:'transparent',stroke:'none',cursor,'pointer-events':'all'});
      hit.dataset.handle=id;
      hit.onpointerenter=()=>n.setAttribute('fill','#b6ccff');hit.onpointerleave=()=>n.setAttribute('fill','white');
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
        let last=null,start=null;const nodes=[];
        for(const [index,{cmd,p}] of model.segments.entries()){
          if(cmd==='Z'){last=start;continue}
          const at=j=>new DOMPoint(p[j],p[j+1]).matrixTransform(matrix),end=at(p.length-2);
          if(cmd==='M')start=end;
          for(let j=0;j<p.length-2;j+=2){
            const control=at(j),connect=j===0?last:end;
            if(connect)line(connect.x,connect.y,control.x,control.y);
            if(cmd==='Q')line(end.x,end.y,control.x,control.y);
            nodes.push([control,index,j,true]);
          }
          nodes.push([end,index,p.length-2,false]);last=end;
        }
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
    const inking=tool==='Pencil',l=layer(),a=inking?pencil:l?.attrs||defaults,text=l?.type==='text';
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
    else if(l)$('.ve-hint').textContent='Drag handles to resize or rotate. Shift constrains; Alt skips snap.';
    if(inking)$('.ve-hint').textContent='Drag to draw or tap for a dot. Press A for nodes, V to select.';
    field('fill').closest('.ve-row').hidden=inking;
    field('stroke-width').min=inking?'0.01':'0';
    ui.querySelectorAll('[data-color]').forEach(b=>{
      b.title=(inking?'Stroke ':'Fill ')+b.dataset.color;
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
    cmd('undo').disabled=!history.length;cmd('redo').disabled=!redo.length;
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
    selected=i;tool=name;sidebar();outline();
  }
  function apply(patch){
    okay(!drag&&!sorting,'Finish drawing first.');
    const i=patch?.index??selected;
    okay(Number.isInteger(i)&&data.layers[i],'Select a layer first.');
    okay(!data.layers[i].locked,'Unlock the layer before editing.');
    edit(()=>{
      selected=i;tool='Select';
      const l=layer();
      if(patch.attrs)l.attrs={...l.attrs,...patch.attrs};
      if(patch.text!==undefined){okay(l.type==='text','Select a text layer.');l.text=patch.text}
    });
  }
  function draw(input){
    okay(!disposed&&!drag&&!sorting,'Finish editing before drawing.');
    const next=appendDrawing(data,input),added=next.layers.length-data.layers.length;
    edit(()=>{data=next;selected=data.layers.length-1;tool='Select'});
    return {added,layerCount:data.layers.length};
  }
  function change(k,v){
    if(k==='width'||k==='height'){edit(()=>data.view[k==='width'?2:3]=+v);return}
    if(k==='name'){if(layer()&&!layer().locked)edit(()=>layer().name=v.trim());return}
    if(k==='text'){apply({text:v});return}
    if(['x','y','w','h'].includes(k)){
      const b=bounds(node()),m=baseMatrix(node());
      const t=new DOMMatrix();
      if(k==='x'||k==='y')t.translateSelf(k==='x'?+v-b.x:0,k==='y'?+v-b.y:0);
      else t.translateSelf(b.x,b.y).scaleSelf(k==='w'?+v/b.w:1,k==='h'?+v/b.h:1).translateSelf(-b.x,-b.y);
      edit(()=>transform(layer().attrs,t.multiply(m)));return;
    }
    if(k==='clear'){k='fill';v=v?'none':defaults.fill==='none'?palette[3]:defaults.fill}
    const a={[k]:k==='opacity'?+v/100:v};
    if(k==='stroke-width'&&+v>0)a.stroke=field('stroke').value;
    if(k==='stroke'&&+field('stroke-width').value===0)a['stroke-width']=3;
    if(layer())apply({attrs:a});
    else{Object.assign(tool==='Pencil'?pencil:defaults,attrs('rect',a));sidebar()}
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
  function command(c){
    if(drag)return;
    if(c==='undo'||c==='redo'){
      const [from,to]=c==='undo'?[history,redo]:[redo,history];
      if(from.length){
        const inking=tool==='Pencil';
        to.push(snapshot());restore(from.pop());
        if(inking)select(-1,'Pencil');
      }
      return;
    }
    if(c==='svg'||c==='png'){download(c==='png').catch(e=>api.status(e.message));return}
    if(c==='snap'){snapping=!snapping;cmd('snap').setAttribute('aria-pressed',String(snapping));return}
    if(c==='blank'){edit(()=>{data.layers=[];selected=-1;tool='Select'});return}
    if(!layer()||layer().locked)return;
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
    if(b.dataset.pane){pane(b.dataset.pane);return}
    if(b.dataset.action){
      const i=+b.closest('[data-row]').dataset.row;
      edit(()=>{selected=i;if(tool==='Pencil')tool='Select';data.layers[i][b.dataset.action]=!data.layers[i][b.dataset.action]});return;
    }
    if(b.dataset.tool){
      const name=b.dataset.tool;
      select(name==='Nodes'||(tool==='Nodes'&&name==='Select')?selected:-1,name);pane('edit');
    }
    else if(b.dataset.color)change(tool==='Pencil'?'stroke':'fill',b.dataset.color);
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
    if(commit&&from!==to)edit(()=>{data.layers.splice(to,0,data.layers.splice(from,1)[0]);selected=to;if(tool==='Pencil')tool='Select'});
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
    if(drag.kind==='ink'){drag.preview.remove();drag=null;return}
    const old=drag.old;drag=null;restore(old);
  }
  svg.onpointerdown=guard(e=>{
    if(drag||sorting||e.button!==0)return;
    e.preventDefault();svg.focus({preventScroll:true});
    if(tool==='Pencil'){
      if(e.isPrimary===false)return;
      okay(data.layers.length<1500,'Layer limit reached.');
      const points=[point(e)],preview=svgNode('path',{...pencil,d:inkPath(points),'pointer-events':'none'});
      drag={kind:'ink',points,preview,id:e.pointerId};
      art.append(preview);
      svg.setPointerCapture(e.pointerId);return;
    }
    const start=point(e),old=snapshot(),{x,y}=start;
    if(tool==='Select'||tool==='Nodes'){
      const handle=e.target.dataset.handle;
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
        drag={start,old,id:e.pointerId,kind,base,b,model,inverse,idx,j,origin:[coords[j],coords[j+1]]};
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
        a.fill='none';a['stroke-width']=+a['stroke-width']||5;a['stroke-linecap']='round';a['stroke-linejoin']='round';
      }else if(a.fill==='none'&&!+a['stroke-width'])a['stroke-width']=3;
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
    if(finish&&points.length>1)points[points.length-1]=tip;
    const d=inkPath(points);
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
      Object.assign(a,pointPatch(model,idx,j,origin[0]+dx*inverse.a+dy*inverse.c,origin[1]+dx*inverse.b+dy*inverse.d));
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
    if(e.target.tagName==='INPUT')return;
    const key=e.key.toUpperCase(),mod=e.ctrlKey||e.metaKey;
    if(key==='ESCAPE'){endSort(false);cancel();select(-1);return}
    if(drag||sorting)return;
    if(mod&&key==='Z'){e.preventDefault();command(e.shiftKey?'redo':'undo');return}
    if(mod&&key==='D'){e.preventDefault();command('copy');return}
    if(mod||e.altKey)return;
    const name=tools.find(t=>t[1]===key)?.[0];
    if(name){select(name==='Nodes'||name==='Select'?selected:-1,name);pane('edit');return}
    if(!layer()||layer().locked)return;
    if(key==='DELETE'||key==='BACKSPACE'){e.preventDefault();command('del');return}
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(Array.isArray(delta)){
      e.preventDefault();const m=new DOMMatrix().translate(...delta.map(n=>n*(e.shiftKey?10:1)));
      edit(()=>transform(layer().attrs,m.multiply(baseMatrix(node()))));
    }
  });
  const observer=new ResizeObserver(size);observer.observe(svg.parentElement);render();
  return {
    async importFiles(files){
      okay(files.length===1&&files[0].size<=3000000,'Choose one SVG file up to 3 MB.');
      const next=parseSVG(await files[0].text());
      if(disposed)return;
      endSort(false);cancel();edit(()=>{data=next;selected=-1;tool='Select'});
      api.status('SVG opened. '+data.layers.length+' editable layers.');
    },
    async save(){okay(!drag&&!sorting,'Finish the vector edit before saving.');return validateVector(data)},
    suspend(){endSort(false);cancel()},
    async load(project){
      const next=validateVector(project);endSort(false);cancel();data=next;selected=-1;tool='Select';history.length=redo.length=0;render();
    },
    apply,draw,
    destroy(){cancel();disposed=true;observer.disconnect();ui.remove()}
  };
}
export const vector={id:'vector',label:'Vector',formats:'SVG (basic shapes, paths and text, up to 3 MB)',mount};
