// MIT • Designer Josh Editor • static SVG subset, optional web fonts
import {linePanel,lineStyles,bindFeel,shapeLine} from './line.js?v=studio-fluid-1';
import {validatedFolders,folderFor,visibleArtwork,putInFolder} from './folders.js?v=studio-fonts-1';
import {defaultRamp,validateRamp} from './ramps.js?v=studio-fonts-1';
import {rampKey,setRamp,putRamp,readRamps} from './vector-ramps.js?v=studio-fonts-1';
const NS = 'http://www.w3.org/2000/svg';
const geometry = new Map(Object.entries({
  rect:'x y width height rx ry', circle:'cx cy r', ellipse:'cx cy rx ry',
  line:'x1 y1 x2 y2', polyline:'points', polygon:'points', path:'d', text:'x y'
}).map(([type,keys])=>[type,keys.split(' ')]));
const common = 'fill stroke stroke-width opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset fill-rule fill-opacity stroke-opacity transform font-size font-family font-weight font-style text-anchor letter-spacing'.split(' ');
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
      case 'font-family': valid=/^[\p{L}\p{M}\p{N} ,'"_-]{1,160}$/u.test(s); break;
      case 'font-weight': valid=/^(normal|bold|[1-9]\d{0,2}|1000)$/.test(s); break;
      case 'font-style': valid=/^(normal|italic|oblique)$/.test(s); break;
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
  const folders=validatedFolders(data.folders),ids=new Set(folders.map(f=>f.id));
  const boardIds=new Set(folders.map(f=>'group-'+f.id));
  let size=0;
  const layers=data.layers.map(l=>{
    okay(geometry.has(l?.type),'Unsupported vector layer.');
    const item={type:l.type,attrs:attrs(l.type,l.attrs)};
    if(l.viewShift!==undefined){
      const {dx,at,shear=0}=l.viewShift||{};
      okay(l.type==='path'&&Number.isFinite(dx)&&Math.abs(dx)<=16384&&Number.isFinite(at)&&Math.abs(at)<=100&&
        Number.isFinite(shear)&&Math.abs(shear)<=10,'Invalid viewpoint settings.');
      item.viewShift={dx,at,...(shear?{shear}:{})};
    }
    if(l.boardId!==undefined){
      okay(typeof l.boardId==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(l.boardId)&&!boardIds.has(l.boardId)&&!l.boardId.startsWith('group-'),'Invalid or duplicate vector source ID.');
      boardIds.add(l.boardId);item.boardId=l.boardId;
    }
    for(const key of ['gradient','strokeGradient'])if(l[key]!==undefined)item[key]=validateRamp(l[key]);
    if(l.folder!==undefined){okay(ids.has(l.folder),'Missing layer folder.');item.folder=l.folder}
    for(const key of ['locked','hidden']){
      if(l[key]!==undefined){okay(typeof l[key]==='boolean','Invalid layer flag.');if(l[key])item[key]=true}
    }
    if(l.name!==undefined){okay(safeText(l.name)&&l.name.length<=100,'Invalid layer name.');if(l.name.trim())item.name=l.name.trim()}
    if(l.type==='text'){okay(safeText(l.text));item.text=l.text}
    size+=JSON.stringify(item).length;
    okay(size<=3000000,'Project exceeds 3 MB of vector data.');
    return item;
  });
  return {version:1,view:checkView(data.view),layers,...(folders.length?{folders}:{})};
}
export function parseSVG(source,readFonts){
  // Count embedded Studio fonts separately from the 3 MB artwork budget.
  let fonts;
  if(readFonts&&source.includes('<style id="josh-fonts">')){
    const start=source.indexOf('<style id="josh-fonts">'),end=source.indexOf('</style>',start);
    okay(end>start&&end-start<=105000000,'Invalid Studio font data.');
    fonts=readFonts(source.slice(start+'<style id="josh-fonts">'.length,end));
    source=source.slice(0,start)+source.slice(end+'</style>'.length);
  }
  okay(source.length<=3000000,'SVG artwork is larger than 3 MB.');
  const xml=source.trim().replace(/^<\?xml\s+[^?]*\?>/,'');
  okay(!/<[!?]/.test(xml.replace(/<!--[\s\S]*?-->/g,'')) && !/<!DOCTYPE|<!ENTITY|<\?/i.test(xml),'Remove XML declarations, processing instructions and DTDs.');
  const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
  const svg=doc.documentElement;
  okay(svg.nodeName==='svg'&&!doc.querySelector('parsererror'),'Not a valid SVG.');
  const gradients=readRamps(svg);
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
    const ramps={};
    if(!group)for(const target of ['fill','stroke']){
      const ref=/^url\(#(jsr-[fs]-\d+)\)$/.exec(raw[target]);
      if(!ref)continue;
      const value=gradients.get(ref[1]);
      okay(value,'Missing gradient definition.');
      raw[target]=value.stops[0].color;ramps[rampKey(target)]=value;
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
      layers.push({type:t,attrs:merged,...ramps,...(t==='text'?{text:el.textContent}:{})});
    }
  }
  read(svg,{},0);
  okay(layers.length,'SVG has no editable shapes.');
  const data=validateVector({version:1,view,layers});
  if(fonts)data.fonts=fonts;
  return data;
}
function svgNode(tag,a={},text){
  const n=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(a))n.setAttribute(k,v);
  if(text!==undefined)n.textContent=text;
  return n;
}
export function vectorElement(data,css,pixels,scope=''){
  const {view,layers}=visibleArtwork(validateVector(data));
  const art=svgNode('svg',{viewBox:view.join(' '),width:pixels?.[0]??view[2],height:pixels?.[1]??view[3]});
  if(css)art.append(svgNode('style',{id:'josh-fonts'},css));
  const defs=svgNode('defs');
  if(layers.some(l=>l.gradient||l.strokeGradient))art.append(defs);
  layers.forEach((l,i)=>{
    const n=svgNode(l.type,l.attrs,l.text);
    for(const k of ['fill','stroke'])putRamp(defs,n,l,k,scope+'jsr-'+k[0]+'-'+i,svgNode);
    art.append(n);
  });
  return art;
}
function serialize(data,css,pixels){
  return new XMLSerializer().serializeToString(vectorElement(data,css,pixels));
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
  ['Pen','P','M2 22 7 7 16 4 20 8 17 17 2 22ZM2 22 10 14 M10 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM16 4 19 1 23 5 20 8'],
  ['AddAnchor','Shift+A','M2 22 6 10 14 7 17 10 14 18 2 22ZM2 22 9 15M9 12a2 2 0 1 1 0 4 2 2 0 0 1 0-4M19 1V7M16 4H22'],
  ['Rect','M','M4 5H20V19H4Z'],
  ['Ellipse','L','M21 12A9 8 0 1 1 3 12A9 8 0 1 1 21 12Z'],
  ['Line','\\','M4 20 20 4'],
  ['Pencil','N','M4 15 16 3 21 8 9 20 3 21Z M13 6 18 11'],
  ['Brush','B','M7 15C1 15 5 22 1 22C12 23 12 18 10 16L21 5Q23 1 19 3L7 15Z M7 15L10 16'],
  ['Text','T','M5 7V4H19V7 M12 4V20 M8 20H16'],
  ['Gradient','G','M3 4H21V20H3Z M6 7V17 M9 7V17 M12 7V17 M14 7V17 M16 7V17 M18 7V17'],
  ['Lasso','Q','M7 16C-3 12 4 2 13 3C24 3 25 15 14 16Q11 17 8 15C4 12 3 18 7 19Q10 20 13 16Q16 14 16 21'],
  ['Eyedropper','I','M4 17L14 7L17 10L7 20L3 21Z M11 5L19 13 M14 7L18 3Q21 1 22 5L17 10'],
  ['Rotate','R','M3 10A9 9 0 1 1 5 18 M3 4V10H9 M10 12H14 M12 10V14'],
  ['Scale','S','M3 12V3H21V21H12 M3 14H10V21H3Z M10 14L17 7 M12 7H17V12'],
  ['Transform','E','M5 6V18 M7 20H17 M19 18V6 M17 4H7 M3 2H7V6H3Z M17 2H21V6H17Z M3 18H7V22H3Z M17 18H21V22H17Z M9 9L16 13L13 14L12 17Z'],
  ['Eraser','Shift+E','M3 14L14 3Q15 2 16 3L21 8Q22 9 21 10L11 20H8L3 15Z M8 9L15 16 M10 20H21']
];
const toolLabel={Nodes:'Direct Selection',AddAnchor:'Add Anchor Point',Brush:'Paintbrush',Transform:'Free Transform',Eraser:'Object Eraser'};
const toolHints={
  AddAnchor:'Double-click or double-tap a path edge to insert a point. Drag the new anchor to adjust it.',
  Gradient:'Drag across a shape to set the gradient. Choose Fill or Stroke below.',
  Lasso:'Draw around anchors. Shift adds points. Nudge with arrows or press A to drag them.',
  Eyedropper:'Click a shape to sample its fill. Shift samples its stroke. X switches the destination.',
  Rotate:'Drag around the center to rotate. Shift snaps to 15°.',
  Scale:'Drag away from the center to scale. Hold Shift for uniform scaling.',
  Transform:'Drag to move, resize or rotate. Ctrl or ⌘ drag an edge to skew. Alt scales from center.',
  Eraser:'Drag across whole objects to mark them red. Release to delete. Esc cancels.'
};
const pointTool=name=>['Nodes','AddAnchor','Lasso'].includes(name);
const keepsSelection=name=>pointTool(name)||['Gradient','Select','Eyedropper','Rotate','Scale','Transform'].includes(name);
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
@media(max-width:1720px){.je-ve .ve-bar [data-tool]:not([aria-pressed=true]) span{display:none}}
@media(max-width:1150px){.je-ve .ve-bar [data-tool] span{display:none}}
.je-ve .ve-bar{scrollbar-width:thin}
.je-ve .ve-board [data-erasing]{stroke:#c11632!important;opacity:.66!important}
.je-ve .ve-board [data-erasing]:not([fill=none]){fill:#ed314a!important}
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
${tools.map(([name,key,d])=>`<button data-tool="${name}" aria-label="${toolLabel[name]||name}" title="${toolLabel[name]||name} (${key})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg><span>${name==='Nodes'?'Direct':name==='AddAnchor'?'Add point':name}</span></button>`).join('')}
<button data-c="snap" title="Snap to artboard and object edges or centers. Hold Alt to bypass." aria-pressed="true">Snap</button><div class="ve-spacer"></div>
<button data-c="undo" title="Undo (Ctrl or ⌘ Z)">Undo</button>
<button data-c="redo" title="Redo (Ctrl or ⌘ Shift Z)">Redo</button>
<button data-c="blank" title="Clear the active artboard">Clear</button>
<button data-c="svg">Export SVG</button>
<button data-c="png">PNG</button>
</div>
<div class="ve-main">
<div class="ve-board"><svg tabindex="0" role="group" aria-label="Vector artboard. Tap artwork to select. Use Direct Selection to select anchors, arrows to move and Delete to remove."></svg><span class="ve-status" hidden></span></div>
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
<div class="ve-row"><button data-c="split" title="Bisect the segment after this anchor (+)">Add midpoint</button><button data-c="remove-node">Delete anchor</button></div>
</div>
<input data-field="text" aria-label="Text content" maxlength="4096">
<div class="ve-type" hidden>
<button type="button" class="ve-font" aria-label="Choose font" aria-haspopup="dialog"><span>Arial</span><small class="ve-font-style"></small></button>
<div class="ve-row">
<label>Size <input data-field="font-size" aria-label="Type size" type="number" min="1" max="4096" step="any"></label>
<label>Tracking <input data-field="letter-spacing" aria-label="Letter spacing" type="number" min="-4096" max="4096" step="any"></label>
</div>
</div>
<div class="ve-row">
<label>Fill <input data-field="fill" type="color"></label>
<label><input data-field="clear" type="checkbox">None</label>
</div>
<div class="ve-colors"></div>
<details class="ve-line ve-gradient" hidden><summary>Gradient</summary>
<div class="ve-row"><select aria-label="Gradient target" class="ve-grad-target"><option value="fill">Fill</option><option value="stroke">Stroke</option></select>
<label><input type="checkbox" class="ve-grad-enabled"> Enabled</label></div>
<div class="ve-ramp"></div>
</details>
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
  // Keep shape primitives intact until the first point edit.
  if (l.type==='line')return pathModel({type:'path',attrs:{d:'M'+(+a.x1||0)+' '+(+a.y1||0)+' L'+(+a.x2||0)+' '+(+a.y2||0)}});
  if (l.type==='rect'&&!+a.rx&&!+a.ry){
    const x=+a.x||0,y=+a.y||0;
    return pathModel({type:'path',attrs:{d:'M'+x+' '+y+' h'+(+a.width||0)+' v'+(+a.height||0)+' H'+x+' Z'}});
  }
  if(l.type==='ellipse'||l.type==='circle'){
    const x=+a.cx||0,y=+a.cy||0,u=+(a.r??a.rx)||0,v=+(a.r??a.ry)||0;
    const h=u*.55228474983,k=v*.55228474983;
    const pts=[[x+u,y],[x+u,y+k,x+h,y+v,x,y+v],[x-h,y+v,x-u,y+k,x-u,y],
      [x-u,y-k,x-h,y-v,x,y-v],[x+h,y-v,x+u,y-k,x+u,y]];
    return {poly:false,closed:false,segments:[...pts.map((p,i)=>({cmd:i?'C':'M',p:p.map(round)})),{cmd:'Z',p:[]}]};
  }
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
  return {...c,count,split:room&&(ok||c.duplicate&&model.segments[c.end].p.length>2),remove:count>(c.closed?3:2),
    smooth:ok&&(!c.closed||c.duplicate||!c.first&&i!==c.end||room)};
}
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// The same subdivision supplies the hit test and the two final Béziers.
function divideCurve(points,t){
  const left=[points[0]],right=[points.at(-1)];
  while(points.length>1){
    points=points.slice(1).map((p,i)=>lerp(points[i],p,t));
    left.push(points[0]);right.push(points.at(-1));
  }
  return [left,right.reverse()];
}
function curvePoints(a,segment){
  const result=[a];
  for(let k=0;k<segment.p.length;k+=2)result.push(segment.p.slice(k,k+2));
  return result;
}
function splitSegment(model,i,t=.5){
  const c=canChange(model,i),s=model.segments;
  okay(c?.split,'Choose a segment on a path with fewer than 800 points.');
  okay(t>0&&t<1,'Choose a point between two anchors.');
  let j=c.next;
  if(j==null&&c.closed){
    const p=lerp(tail(s[c.end]),tail(s[c.start]),t);
    s.splice(c.end+1,0,{cmd:'L',p});return c.end+1;
  }
  if(j==null)j=i; // open endpoint, use its incoming segment
  const segment=s[j],points=curvePoints(tail(s[j-1]),segment);
  const halves=divideCurve(points,t).map(part=>({cmd:segment.cmd,p:part.slice(1).flat()}));
  s.splice(j,1,...halves);
  return j;
}

// Measure in screen pixels so skewed, reflected and scaled layers use the
// same hit area. Keep t, then subdivide the original local geometry at t.
function nearestSegment(model,matrix,x,y,tolerance){
  const screen=([u,v])=>[matrix.a*u+matrix.c*v+matrix.e-x,matrix.b*u+matrix.d*v+matrix.f-y];
  let best=null,limit=tolerance;
  function search(points,i,lo=0,hi=1,depth=0){
    const a=points[0],b=points.at(-1);
    // A Bézier never leaves its control hull. Most segments are discarded
    // immediately. Test flatness against equal parameter steps to handle
    // collinear control points with a nonuniform speed or a reversal.
    if(points.every(p=>p[0]>limit)||points.every(p=>p[0]<-limit)||
       points.every(p=>p[1]>limit)||points.every(p=>p[1]<-limit))return;
    for(let k=1;depth<18&&k<points.length-1;k++){
      const [u,v]=lerp(a,b,k/(points.length-1));
      if(Math.hypot(points[k][0]-u,points[k][1]-v)>.005){
        const [left,right]=divideCurve(points,.5),mid=(lo+hi)/2;
        search(left,i,lo,mid,depth+1);search(right,i,mid,hi,depth+1);return;
      }
    }
    const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
    if(!length)return;
    let t=Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/length));
    let u=a[0]+dx*t,v=a[1]+dy*t;
    if(points.length>2){
      // Refine on the actual curve, not its chord.
      for(let k=0;k<4;k++){
        const [left,right]=divideCurve(points,t);
        [u,v]=left.at(-1);
        if(k===3)break;
        const ax=(right[1][0]-left.at(-2)[0])*(points.length-1);
        const ay=(right[1][1]-left.at(-2)[1])*(points.length-1);
        const norm=ax*ax+ay*ay;
        if(!norm)break;
        const next=Math.max(0,Math.min(1,t-(u*ax+v*ay)/norm));
        if(next===t)break;
        t=next;
      }
    }
    const distance=Math.hypot(u,v);
    if(distance<=limit){
      limit=distance;
      best={i,t:lo+t*(hi-lo),distance};
    }
  }
  let start=null;
  for(const [j,segment] of model.segments.entries()){
    const prev=model.segments[j-1];
    if(segment.cmd==='M'){start=tail(segment);continue}
    if(!start||!prev?.p.length)continue;
    if(segment.cmd==='Z'){
      search([screen(tail(prev)),screen(start)],j-1);
      start=null;
    }else search(curvePoints(tail(prev),segment).map(screen),j-1);
  }
  if(model.closed&&start)search([screen(tail(model.segments.at(-1))),screen(start)],model.segments.length-1);
  return best;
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
    for(const k of geometry.get(item.type))delete item.attrs[k];
    item.type='path';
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
  open:'M3 8 L12 17 L21 8',closed:'M8 3 L17 12 L8 21',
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
  const defs=svgNode('defs'),scope='r'+Math.random().toString(36).slice(2);
  svg.append(defs);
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
  const direct=()=>pointTool(tool);
  const freehand=()=>tool==='Pencil'||tool==='Brush';
  const inking=()=>freehand()||tool==='Pen';
  const widths={Pencil:5,Brush:14};
  let paint='fill', selection=[], points=[];
  const hidden=l=>l?.hidden||folderFor(data,l)?.hidden;
  const locked=l=>l?.locked||folderFor(data,l)?.locked;
  const blocked=l=>!l||locked(l)||hidden(l);
  const selectedIndices=()=>selection.filter(i=>!blocked(data.layers[i])).sort((a,b)=>a-b);
  function setSelection(indices,pairs=[]){
    selection=[...new Set(indices)].filter(i=>Number.isInteger(i)&&data.layers[i]);
    selected=selection.at(-1)??-1;
    points=pairs;
    anchor=points.at(-1)?.[1]??null;
  }
  function selectIndices(ids){
    okay(!drag&&!sorting&&!draft.length,'Finish your edit first.');
    tool='Select';setSelection(ids.filter(i=>!blocked(data.layers[i])));sidebar();outline();
  }
  function choosePoints(pairs){
    const unique=[...new Map(pairs.map(p=>[p.join(':'),p])).values()];
    const ids=unique.map(p=>p[0]),last=ids.at(-1);
    setSelection([...ids.filter(i=>i!==last),last],unique);
  }
  // Both buttons on a Bézier handle target its owning anchor. A closed
  // contour can repeat the first endpoint, but has just one editable node.
  function handleAnchor(model,index,k){
    let active=k===0&&model.segments[index].p.length>2?index-1:index;
    if(!model.segments[active]?.p.length)active=index;
    const part=contour(model,active);
    return part?.first?part.start:active;
  }
  function chooseAnchor(owner,active,model,isPoint=true,add=false){
    const other=points.filter(([i,k])=>i!==owner||k!==active);
    const already=other.length!==points.length;
    if(add&&already&&isPoint){
      choosePoints(other);
      return false;
    }
    const changed=anchor!==active||selected!==owner;
    choosePoints([...(isPoint&&(add||already)?other:[]),[owner,active]]);
    if(changed){
      link=false;
      const {incoming,outgoing}=adjacentControls(model,anchor);
      if(incoming&&outgoing&&[incoming,outgoing].every(([i])=>model.segments[i].cmd==='C')){
        const [x,y]=tail(model.segments[anchor]);
        const [[a,b],[c,d]]=[incoming,outgoing].map(([i,k])=>{
          const v=model.segments[i].p;return [v[k]-x,v[k+1]-y];
        });
        link=a*c+b*d<0&&Math.abs(a*d-b*c)<1e-4*Math.hypot(a,b)*Math.hypot(c,d);
      }
    }
    return true;
  }
  function selectionBounds(){
    const boxes=selection.map(i=>bounds(art.children[i]));
    const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
    return {x,y,w:Math.max(...boxes.map(b=>b.x+b.w))-x,h:Math.max(...boxes.map(b=>b.y+b.h))-y};
  }
  const bases=()=>selectedIndices().map(i=>[i,baseMatrix(art.children[i])]);
  function transformSelection(matrix,start=bases()){
    for(const [i,m] of start){
      const a=data.layers[i].attrs;
      transform(a,matrix.multiply(m));
      art.children[i].setAttribute('transform',a.transform);
    }
  }
  function pointGroups(){
    const groups=new Map();
    for(const [i,j] of points){
      if(!groups.has(i))groups.set(i,[]);
      groups.get(i).push(j);
    }
    return groups;
  }
  // Collect coordinate slots before moving. A quadratic handle shared by
  // two anchors, or a coincident closing endpoint, must move only once.
  function pointMotion(){
    const records=[];
    for(const [i,indices] of pointGroups()){
      const model=pathModel(data.layers[i]),inv=baseMatrix(art.children[i]).inverse();
      okay(model&&Number.isFinite(inv.a),'Cannot edit points on a flattened transform.');
      const slots=new Map(),s=model.segments;
      function add(j,k){const p=s[j].p;slots.set(j+':'+k,[p,k,p[k],p[k+1]])}
      for(const j of indices){
        add(j,s[j].p.length-2);
        const c=contour(model,j);
        if(c?.first&&c.duplicate){add(c.start,0);add(c.end,s[c.end].p.length-2)}
        for(const ctrl of Object.values(adjacentControls(model,j)))if(ctrl)add(...ctrl);
      }
      records.push({i,model,slots,inv});
    }
    return (dx,dy)=>{
      for(const {i,model,slots,inv} of records){
        const ux=inv.a*dx+inv.c*dy,uy=inv.b*dx+inv.d*dy;
        for(const [p,k,x,y] of slots.values()){
          p[k]=round(x+ux);p[k+1]=round(y+uy);
          okay(finite(p[k])&&finite(p[k+1]),'Point out of range.');
        }
        updatePath(i,model);
      }
    };
  }
  function updatePath(i,model){
    const l=data.layers[i],n=art.children[i];
    const type=l.type;writeModel(l,model);
    if(type!==l.type){
      const next=svgNode(l.type,l.attrs);next.dataset.index=i;
      for(const k of ['fill','stroke'])if(l[rampKey(k)])next.setAttribute(k,n.getAttribute(k));
      n.replaceWith(next);
    }else for(const [key,v] of Object.entries(geometryPatch(model)))n.setAttribute(key,v);
  }
  let data=sample(), tool='Select', selected=-1, drag=null, disposed=false;
  const history=[],redo=[], defaults={fill:palette[3],stroke:palette[0],'stroke-width':0,opacity:1,'font-size':68,'font-family':'Arial, sans-serif'};
  const layer=()=>data.layers[selected], node=()=>art.children[selected];
  const colors=api.mountPalettes?.($('.ve-colors'),{choose:color=>{
    if(drag||sorting||layer()&&blocked(layer()))return;
    try{change(inking()?'stroke':paint,color)}catch(e){api.status(e.message)}
  }});
  const rampToggle=$('.ve-grad-enabled'),rampTarget=$('.ve-grad-target');
  const rampId=(k,i)=>scope+'-'+k+'-'+i;
  function previewRamp(value){
    if(!value){render();return}
    for(const i of selectedIndices()){
      const l=structuredClone(data.layers[i]),shape=art.children[i],id=rampId(paint,i);
      setRamp(l,paint,value);
      defs.querySelector('#'+id)?.remove();
      putRamp(defs,shape,l,paint,id,svgNode);
      if(paint==='stroke')shape.setAttribute('stroke-width',l.attrs['stroke-width']||1);
    }
  }
  function commitRamp(value){
    if(drag||sorting||!selectedIndices().length)return;
    try{edit(()=>{for(const i of selectedIndices())setRamp(data.layers[i],paint,value)})}
    catch(e){api.status(e.message)}
  }
  const rampPanel=api.mountRamp?.($('.ve-ramp'),{change:commitRamp,preview:previewRamp});
  rampToggle.onchange=()=>commitRamp(rampToggle.checked?defaultRamp():null);
  rampTarget.onchange=()=>{paint=rampTarget.value;sidebar()};
  const folderPanel=api.mountFolders?.({ui,doc:()=>data,pin:f=>api.pin(groupKey(f)),
    edit:fn=>{okay(!drag&&!sorting&&!draft.length,'Finish the current edit first.');edit(fn)},
    selected:selectedIndices,select:ids=>{tool='Select';setSelection(ids)},icon:symbol,pane,status:api.status});
  const viewpoint=api.mountViewpoint?.({ui,art,doc:()=>data,blocked,matrix:baseMatrix,transform,outline,
    edit:fn=>{okay(!drag&&!sorting&&!draft.length,'Finish the current edit first.');edit(fn)},
    status:api.status});
  const fonts=api.mountFonts?.(ui,{
    current:()=>layer()?.type==='text'&&!blocked(layer())?layer():tool==='Text'?{attrs:defaults,text:'Text'}:null,
    commit:patch=>{
      okay(!drag&&!sorting,'Finish the current edit first.');
      appearance(patch);
      Object.assign(defaults,patch);
    },
    refresh:()=>{if(!disposed)outline()},
    status:api.status
  });
  const boards=api.mountArtboards?.({
    ui,svg,crop,art,make:svgNode,doc:()=>data,setDoc:next=>{data=next},validateVector,render,edit,
    selected:selectedIndices,select:setSelection,bounds,status:api.status,dirty:()=>!!(drag||sorting||draft.length),
    resetTool:()=>{tool='Select';points=[];anchor=null},
    drawOther(surface,d,index){
      d.layers.forEach((l,i)=>{
        const f=folderFor(d,l);
        if(l.hidden||f?.hidden)return;
        const n=svgNode(l.type,l.attrs,l.text);
        n.dataset.passiveIndex=i;
        if(l.locked||f?.locked)n.style.pointerEvents='none';
        for(const k of ['fill','stroke'])putRamp(defs,n,l,k,rampId(k,i)+'-sheet-'+index,svgNode);
        if(l.type==='text'&&fonts){fonts.style(n,l.attrs);fonts.ensure(l)}
        surface.append(n);
      });
    }
  });
  function showDirection(id){
    okay(!drag&&!sorting&&!draft.length,'Finish the current edit first.');
    const overview=id==='overview'&&directionPicker?.overview();
    const source=boards.documents().find(b=>overview?b.doc===overview:b.doc.folders?.some(f=>f.id===id));
    okay(source,'This folder is no longer available.');
    const grid=overview||directionPicker&&/^direction-\d\d$/.test(id);
    const hide=grid?directionPicker.overviewHidden:f=>f.id!==id;
    const switchBoard=source.id!==boards.current()||boards.editing();
    const changeFolders=source.doc.folders.some(f=>!!f.hidden!==hide(f));
    const choose=()=>{
      // Focus also exits Fit all artboards and clears pan/zoom. Do this
      // even when the sheet is active and no folder needs to change.
      if(overview||switchBoard)boards.choose(source.id,true);
      if(changeFolders)for(const f of data.folders)f.hidden=hide(f);
      tool='Select';setSelection([]);
      if(overview)return;
      delete data.folders.find(f=>f.id===id).collapsed;
      if(grid)setSelection(data.layers.flatMap((l,i)=>l.folder===id&&!blocked(l)?[i]:[]));
    };
    if(changeFolders||overview&&(switchBoard||boards.snapshot().all))edit(choose);
    else{choose();outline()}
    pane('layers');
    if(overview)$('.ve-list').scrollTop=0;
    else $('.ve-folder[data-folder="'+id+'"]')?.scrollIntoView({block:'nearest'});
  }
  const directionPicker=api.mountDirectionPicker?.({ui,doc:()=>data,pages,open:id=>{
    try{showDirection(id)}catch(e){api.status(e.message);directionPicker.paint()}
  }});
  const snapshot=()=>JSON.stringify([data,selection,points,tool,link,boards?.snapshot()]);
  function restore(s){
    let ids,pairs,sheets;[data,ids,pairs,tool,link,sheets]=JSON.parse(s);
    boards?.restore(sheets);
    setSelection(ids,pairs);render();
  }
  function remember(before){
    api.changed?.();history.push(before);redo.length=0;
    while(history.length>40||history.reduce((n,s)=>n+s.length,0)>16000000)history.shift();
  }
  function edit(fn){
    const old=snapshot();
    try{fn(); data=validateVector(data);boards?.check();remember(old);render()}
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
      if(selection.includes(i)||hidden(l))continue;
      const b=bounds(art.children[i]);
      xs.push(b.x,b.x+b.w/2,b.x+b.w);ys.push(b.y,b.y+b.h/2,b.y+b.h);
    }
    return {xs,ys};
  }
  function outline(){
    overlay.replaceChildren();
    const readout=$('.ve-status');readout.hidden=true;
    if(drag?.kind==='lasso'){overlay.append(drag.preview);return}
    if(tool==='Pen'){
      const scale=svg.getScreenCTM()?.a;
      if(scale)previewPen(1/scale);
      return;
    }
    if(!node())return;
    const scale=svg.getScreenCTM()?.a;
    if(!scale||!svg.clientWidth)return;
    const b=selectionBounds(),ink=blocked(layer())?'#737b8c':'#3853d9',unit=1/scale;
    const draw=(tag,atts)=>{const s=svgNode(tag,{fill:'none',stroke:ink,'stroke-width':1.4*unit,'pointer-events':'none',...atts});overlay.append(s);return s};
    const line=(x1,y1,x2,y2,stroke=ink)=>draw('line',{x1,y1,x2,y2,stroke,'stroke-width':unit});
    const handle=(x,y,id,cursor,dot=false,owner=selected,active=false)=>{
      const size=(dot?4.2:4)*unit;
      const color=active?ink:'white';
      const n=draw(dot?'circle':'rect',{...(dot?{cx:x,cy:y,r:size}:{x:x-size,y:y-size,width:size*2,height:size*2,rx:unit}),fill:color});
      const hit=draw('circle',{cx:x,cy:y,r:(coarse?13:8)*unit,fill:'transparent',stroke:'none',cursor,'pointer-events':'all'});
      hit.dataset.handle=id;hit.dataset.path=owner;
      hit.onpointerenter=()=>n.setAttribute('fill','#b6ccff');hit.onpointerleave=()=>n.setAttribute('fill',color);
    };
    for(const k of ['x','y','w','h']){
      field(k).value=round(b[k]);field(k).disabled=(k==='w'||k==='h')&&!b[k];
    }
    if(hidden(layer()))return;
    if(drag?.moved){
      const [x,y,w,h]=data.view,g=drag.guide;
      if(g?.x!=null)line(g.x,y,g.x,y+h,'#dc278e');
      if(g?.y!=null)line(x,g.y,x+w,g.y,'#dc278e');
      readout.hidden=false;
      readout.textContent=drag.angle!=null?Math.round(drag.angle)+'°':
        drag.kind==='move'?'X '+Math.round(b.x)+'  Y '+Math.round(b.y):
        Math.round(b.w)+' × '+Math.round(b.h);
    }
    if(direct()&&!blocked(layer())){
      const groups=pointGroups();
      for(const owner of selectedIndices()){
        const item=data.layers[owner],element=art.children[owner];
        const model=pathModel(item),chosen=new Set(groups.get(owner));
        const anchor=owner===selected?points.at(-1)?.[1]:null;
        if(model){
          const matrix=baseMatrix(element);
          if(anchor!=null&&model.segments[anchor]?.p.length){
            const p=new DOMPoint(...tail(model.segments[anchor])).matrixTransform(matrix);
            field('pointX').value=round(p.x);field('pointY').value=round(p.y);
            if(drag?.kind==='anchor')readout.textContent='X '+round(p.x)+'  Y '+round(p.y);
          }
          let last=null,start=null;const nodes=[];
          const focused=anchor!=null?adjacentControls(model,anchor):null;
          const pathOutline=svgNode(item.type,{...item.attrs,'pointer-events':'none',fill:'none',stroke:ink,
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
          for(const [p,i,j,dot] of nodes)handle(p.x,p.y,'pt:'+i+':'+j,'move',dot,owner,!dot&&chosen.has(i));
        }else draw('rect',{...boxAttrs(bounds(element))});
      }
      return;
    }
    if(selection.length>1)for(const i of selection){
      draw('rect',{...boxAttrs(bounds(art.children[i])),'stroke-width':unit,'stroke-opacity':.6});
    }
    draw('rect',{x:b.x,y:b.y,width:b.w,height:b.h});
    if(blocked(layer()))return;
    const mx=b.x+b.w/2,my=b.y+b.h/2,right=b.x+b.w,bottom=b.y+b.h,space=(coarse?34:22)*unit;
    if(tool==='Scale'||tool==='Rotate'){
      const {cx=mx,cy=my,tip}=drag||{};
      draw('circle',{cx,cy,r:5*unit,fill:'white'});
      line(cx-8*unit,cy,cx+8*unit,cy);line(cx,cy-8*unit,cx,cy+8*unit);
      if(tip)line(cx,cy,tip.x,tip.y);
      if(drag?.factor)readout.textContent=drag.factor;
      return;
    }
    if(tool!=='Select'&&tool!=='Transform')return;
    if(b.w>0&&b.h>0){
      for(const [x,y,id] of [[b.x,b.y,'nw'],[right,b.y,'ne'],[right,bottom,'se'],[b.x,bottom,'sw']]){
        if(id==='se'||(b.w>=space&&b.h>=space))handle(x,y,id,id+'-resize');
      }
    }
    if(b.w>0&&(b.h===0||b.h>2*space)){handle(b.x,my,'w','ew-resize');handle(right,my,'e','ew-resize')}
    if(b.h>0&&(b.w===0||b.w>2*space)){handle(mx,b.y,'n','ns-resize');handle(mx,bottom,'s','ns-resize')}
    let ry=b.y-(coarse?24:20)*unit;
    const screen=svg.getScreenCTM();
    if(ry*screen.d+screen.f<svg.parentElement.getBoundingClientRect().top+8)ry=bottom+20*unit;
    line(mx,ry<my?b.y:bottom,mx,ry);handle(mx,ry,'rotate','grab',true);
  }
  const boxAttrs=({x,y,w,h})=>({x,y,width:w,height:h});
  // The live SVG is a window on the drawing. Reframing changes its viewBox,
  // never the document, its nested crops, or a scaled image of the canvas.
  const camera={scale:1,x:0,y:0,cx:0,cy:0,fit:0};
  function size(){
    const board=svg.parentElement,W=board.clientWidth,H=board.clientHeight;
    if(!W||!H)return;
    const css=getComputedStyle(board);
    const l=parseFloat(css.paddingLeft),r=parseFloat(css.paddingRight);
    const t=parseFloat(css.paddingTop),b=parseFloat(css.paddingBottom);
    const [vx,vy,w,h]=boards?.viewport()||data.view;
    const fit=Math.max(.0001,Math.min((W-l-r)/w,(H-t-b)/h));
    // Preserve the artboard point under the center on a window resize or
    // browser zoom. The editor's toolbar can have asymmetric padding.
    if(camera.fit&&camera.fit!==fit){
      camera.x*=fit/camera.fit;camera.y*=fit/camera.fit;
    }
    camera.fit=fit;camera.cx=(W+l-r)/2;camera.cy=(H+t-b)/2;
    const units=fit*camera.scale;
    function axis(total,center,length,pan){
      const guard=Math.min(44,total/2,length);
      const pos=Math.min(total-guard,Math.max(guard-length,center-length/2+pan));
      const start=Math.max(0,pos),end=Math.min(total,pos+length);
      return {start,size:end-start,offset:(start-pos)/units,pan:pos+length/2-center};
    }
    const x=axis(W,camera.cx,w*units,camera.x),y=axis(H,camera.cy,h*units,camera.y);
    camera.x=x.pan;camera.y=y.pan;
    Object.assign(svg.style,{position:'absolute',left:x.start+'px',top:y.start+'px',
      width:x.size+'px',height:y.size+'px'});
    const view=[vx+x.offset,vy+y.offset,x.size/units,y.size/units];
    svg.setAttribute('viewBox',view.join(' '));
    outline();boards?.handles();
  }
  function sidebar(){
    const isInk=inking(),l=layer(),a=isInk?pencil:l?.attrs||defaults,text=l?.type==='text';
    $('.ve-props').disabled=$('.ve-object').disabled=!!l&&!!blocked(l);
    $('.ve-name').hidden=!l;
    field('name').value=l?.name||'';
    field('name').disabled=!!locked(l);
    field('name').placeholder=l?.type||'';
    $('[data-pane=layers]').textContent='Layers · '+data.layers.length;
    $('.ve-title').textContent=l?l.name||l.type[0].toUpperCase()+l.type.slice(1):tool==='Select'?'Vector canvas':tool;
    $('.ve-hint').textContent=l?'Drag to move. Shift constrains resize.':tool==='Select'?'Select artwork to edit, or draw a new shape.':tool==='Text'?'Tap the canvas to place text.':'Drag on the canvas to draw.';
    if(locked(l))$('.ve-hint').textContent='Locked. Unlock in Layers to edit.';
    else if(hidden(l))$('.ve-hint').textContent='Hidden. Show in Layers to see changes.';
    else if(tool==='Nodes')$('.ve-hint').textContent=!l?'Pick a path, polygon or polyline.':pathModel(l)?'Drag square anchors or round curve handles.':'Select a path without arcs, up to 800 segments.';
    else if(l)$('.ve-hint').textContent='Drag to resize or rotate. Shift constrains, Alt skips snap.';
    if(freehand())$('.ve-hint').textContent='Drag to draw or tap for a dot. Press A for nodes, V to select.';
    if(tool==='Pen')$('.ve-hint').textContent=draft.length?'Tap or drag the next anchor. Tap the first to close, or finish for an open path.':'Tap to place an anchor. Drag as you place it to pull curve handles.';
    $('.ve-pencil-feel').hidden=!freehand();
    if(freehand())lineSample(lineFeel());
    $('.ve-path').hidden=tool!=='Pen';
    cmd('finish').disabled=draft.length<2;
    cmd('close').disabled=draft.length<3;
    cmd('cancel-path').disabled=!draft.length;
    const activeModel=direct()&&!blocked(l)?pathModel(l):null;
    const state=canChange(activeModel,anchor);
    if(activeModel)$('.ve-hint').textContent=state?
      'Drag the filled point or its handles. Arrows nudge. Link aligns both tangents.':'Select a square anchor to edit the curve.';
    if(selection.length>1)$('.ve-title').textContent=selection.length+' objects';
    if(tool==='Nodes'&&!state)$('.ve-hint').textContent='Click an anchor or drag across points. Shift adds to your selection.';
    if(points.length>1){
      $('.ve-title').textContent=points.length+' anchors · '+selection.length+(selection.length>1?' paths':' path');
      $('.ve-hint').textContent='Drag selected points together or nudge with arrows. Shift-click to add or remove.';
    }
    if(toolHints[tool]){
      $('.ve-hint').textContent=toolHints[tool];
      if(!l)$('.ve-title').textContent=toolLabel[tool]||tool;
    }
    $('.ve-nodes').hidden=!state;
    cmd('split').disabled=!state?.split||points.length>1;
    cmd('remove-node').disabled=!state?.remove;
    cmd('smooth').disabled=!state?.smooth||points.length>1;
    cmd('corner').disabled=!state||activeModel.poly||state.count<2||points.length>1;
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
    colors?.set(a[isInk?'stroke':paint]);
    $('.ve-gradient').hidden=!l||isInk;
    rampTarget.value=paint;
    const currentRamp=l?.[rampKey(paint)];
    rampToggle.checked=!!currentRamp;
    $('.ve-ramp').hidden=!currentRamp;
    if(currentRamp)rampPanel?.set(currentRamp);
    field('text').hidden=!text;field('text').value=l?.text||'';
    $('.ve-type').hidden=!text&&tool!=='Text';
    if(text||tool==='Text')fonts?.update(a);
    field('letter-spacing').value=a['letter-spacing']??0;
    field('font-size').value=a['font-size']??16;
    for(const k of ['fill','stroke'])field(k).style.outline=(isInk?'stroke':paint)===k?'2px solid #3853d9':'';
    field('fill').value=hex(a.fill);field('clear').checked=a.fill==='none';
    field('stroke').value=hex(a.stroke==='none'||!a.stroke?defaults.stroke:a.stroke);
    field('stroke-width').value=(!a.stroke||a.stroke==='none')?0:a['stroke-width']??1;
    field('opacity').value=Math.round((a.opacity??1)*100);$('output').textContent=field('opacity').value+'%';
    field('width').value=data.view[2];field('height').value=data.view[3];
    $('.ve-object').hidden=!l;
    const movable=selectedIndices();
    cmd('up').disabled=!movable.some(i=>i<data.layers.length-1&&!selection.includes(i+1));
    cmd('down').disabled=!movable.some(i=>i>0&&!selection.includes(i-1));
    cmd('snap').setAttribute('aria-pressed',String(snapping));
    cmd('undo').disabled=!history.length&&!draft.length;cmd('redo').disabled=!(draft.length?forward.length:forward.length||redo.length);
    const list=$('.ve-list');list.replaceChildren();
    if(!$('.ve-stack').hidden)data.layers.forEach((item,i)=>{
      const b=document.createElement('button'),swatch=document.createElement('i');
      b.dataset.index=i;b.setAttribute('aria-current',String(selection.includes(i)));
      swatch.style.backgroundColor=item.attrs.fill==='none'?item.attrs.stroke:item.attrs.fill||'black';
      const label=item.name||item.text||item.type+' '+(i+1);
      const row=document.createElement('div'),grip=document.createElement('span');
      row.dataset.row=i;row.dataset.selected=String(selection.includes(i));row.dataset.muted=String(!!item.hidden);row.className='ve-layer';
      grip.className='ve-grip';grip.title=locked(item)?'Unlock to reorder':'Drag to reorder';
      grip.append(symbol('grip'));b.append(swatch,document.createTextNode(label));b.title=label;
      row.append(grip,b);
      for(const [key,icon,action] of [['hidden',item.hidden?'hidden':'eye',item.hidden?'Show':'Hide'],['locked',item.locked?'locked':'unlocked',item.locked?'Unlock':'Lock']]){
        const toggle=document.createElement('button');
        toggle.dataset.action=key;toggle.append(symbol(icon));toggle.title=action+' '+label;
        toggle.setAttribute('aria-label',toggle.title);row.append(toggle);
      }
      list.prepend(row);
    });
    if(!$('.ve-stack').hidden)folderPanel?.paint();
    boards?.sidebar();directionPicker?.paint();
    ui.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));
    svg.style.cursor=({Select:'default',Text:'text',Rotate:'grab',Transform:'move',Scale:'nwse-resize'})[tool]||'crosshair';
  }
  function render(){
    if(api.boardList)for(const l of data.layers)l.boardId??='v-'+crypto.getRandomValues(new Uint32Array(4)).join('-');
    svg.setAttribute('viewBox',(boards?.viewport()||data.view).join(' '));
    crop.setAttribute('viewBox',data.view.join(' '));
    ['x','y','width','height'].forEach((k,i)=>crop.setAttribute(k,data.view[i]));
    art.replaceChildren();defs.replaceChildren();
    data.layers.forEach((l,i)=>{
      const n=svgNode(l.type,l.attrs,l.text);n.dataset.index=i;
      for(const k of ['fill','stroke'])putRamp(defs,n,l,k,rampId(k,i),svgNode);
      if(l.type==='text'&&fonts){fonts.style(n,l.attrs);fonts.ensure(l)}
      if(hidden(l))n.setAttribute('visibility','hidden');
      if(blocked(l))n.style.pointerEvents='none';
      art.append(n);
    });
    boards?.paint();viewpoint?.refresh();sidebar();size();
  }
  function select(i,name='Select'){
    anchorTap=null;
    boards?.leave();
    if(tool==='Pen'&&name!=='Pen'){
      if(draft.length>1){
        finishPath(false);
        if(i<0&&keepsSelection(name))i=selected;
      }else resetPath();
    }
    if(freehand())widths[tool]=pencil['stroke-width'];
    if(name==='Brush'||name==='Pencil')pencil['stroke-width']=widths[name];
    const keep=i>=0&&i===selected&&keepsSelection(name);
    setSelection(i<0?[]:keep?selection:[i],keep&&direct()&&pointTool(name)?points:[]);
    tool=name;
    if(name==='Gradient'){
      if(layer()&&(layer().type==='line'||layer().attrs.fill==='none'&&!layer().gradient))paint='stroke';
      $('.ve-gradient').open=true;
      if(selectedIndices().length&&!layer()[rampKey(paint)])commitRamp(defaultRamp());
    }
    sidebar();outline();
  }
  function apply(patch){
    okay(!drag&&!sorting&&!draft.length,'Finish drawing first.');
    const i=patch?.index??selected;
    okay(Number.isInteger(i)&&data.layers[i],'Select a layer first.');
    okay(!locked(data.layers[i]),'Unlock the layer before editing.');
    edit(()=>{
      setSelection([i]);tool='Select';
      const l=layer();
      if(patch.attrs)l.attrs={...l.attrs,...patch.attrs};
      for(const k of ['fill','stroke']){
        if(patch.attrs?.[k]!==undefined)delete l[rampKey(k)];
        if(patch[rampKey(k)]!==undefined)setRamp(l,k,patch[rampKey(k)]);
      }
      if(patch.text!==undefined){okay(l.type==='text','Select a text layer.');l.text=patch.text}
    });
  }
  function draw(input){
    okay(!disposed&&!drag&&!sorting&&!draft.length,'Finish editing before drawing.');
    const next=appendDrawing(data,input),added=next.layers.length-data.layers.length;
    edit(()=>{data=next;setSelection([data.layers.length-1]);tool='Select'});
    return {added,layerCount:data.layers.length};
  }
  function change(k,v){
    if(k==='width'||k==='height'){edit(()=>data.view[k==='width'?2:3]=+v);return}
    if(k==='name'){if(layer()&&!locked(layer()))edit(()=>layer().name=v.trim());return}
    if(k==='text'){apply({text:v});return}
    if(k==='pointX'||k==='pointY'){
      if(!direct()||anchor==null||blocked(layer()))return;
      const model=pathModel(layer()),base=baseMatrix(node());
      const p=new DOMPoint(...tail(model.segments[anchor])).matrixTransform(base);
      edit(()=>pointMotion()(k==='pointX'?+v-p.x:0,k==='pointY'?+v-p.y:0));
      return;
    }
    if(['x','y','w','h'].includes(k)){
      const b=selectionBounds();
      const t=new DOMMatrix();
      if(k==='x'||k==='y')t.translateSelf(k==='x'?+v-b.x:0,k==='y'?+v-b.y:0);
      else t.translateSelf(b.x,b.y).scaleSelf(k==='w'?+v/b.w:1,k==='h'?+v/b.h:1).translateSelf(-b.x,-b.y);
      edit(()=>transformSelection(t));return;
    }
    if(k==='fill'||k==='stroke')paint=k;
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
      okay(!locked(layer()),'Unlock the layer before editing.');
      edit(()=>{
        for(const i of selectedIndices()){
          const item=data.layers[i];
          if(item.type!=='text'&&Object.keys(a).some(k=>k.startsWith('font-')||k==='letter-spacing'))continue;
          for(const k of ['fill','stroke'])if(a[k]!==undefined)delete item[rampKey(k)];
          Object.assign(item.attrs,a);
        }
      });
    }else{
      Object.assign(inking()?pencil:defaults,attrs('rect',a));
      sidebar();outline();
    }
  }
  // IDs travel with a shape even through reordering, paste, undo and grouping.
  // A folder has its own stable key and may be pinned while hidden on the canvas.
  const groupKey=f=>'group-'+f.id;
  function pages(){
    return boards?.documents()||[{doc:data}];
  }
  function boardList(){
    const rows=[],seen=new Set(),multi=boards?.explicit();
    for(const {id,name,doc} of pages()){
      const prefix=multi?name+' / ':'';
      if(multi)rows.push({id:boards.sourceKey(id),name,kind:'Artboard',selected:false});
      for(let i=doc.layers.length-1;i>=0;i--){
        const l=doc.layers[i],f=folderFor(doc,l);
        if(f&&!seen.has(f.id)){
          rows.push({id:groupKey(f),name:prefix+f.name,kind:'Group',selected:false});seen.add(f.id);
        }
        rows.push({id:l.boardId,name:prefix+(f?f.name+' / ':'')+(l.name||l.text||l.type+' '+(i+1)),kind:l.type,selected:doc===data&&selection.includes(i)});
      }
    }
    return rows;
  }
  function boardSource(id){
    for(const page of pages()){
      const d=page.doc,whole=boards?.explicit()&&id===boards.sourceKey(page.id);
      const f=d.folders?.find(f=>groupKey(f)===id);
      const ids=d.layers.flatMap((l,i)=>(whole||(f?l.folder===f.id:l.boardId===id))?[i]:[]);
      if(ids.length||whole)return {ids,f,whole,page};
    }
    okay(false,'That vector source was removed.');
  }
  function boardSelect(id){
    const {ids,f,whole,page}=boardSource(id);
    if(boards&&page.id!==boards.current())boards.choose(page.id);
    if(whole){boards.choose(page.id,true);setSelection([]);pane('layers');outline();return}
    const parent=f||folderFor(data,data.layers[ids[0]]);
    if(api.projectPage&&parent?.hidden&&parent.id.startsWith('direction-')){
      showDirection(parent.id);
    }else if(api.projectPage&&parent?.hidden){
      const old=snapshot();
      for(const other of data.folders)other.hidden=other.id!==parent.id;
      remember(old);render();
    }
    if(parent)delete parent.collapsed;
    tool='Select';setSelection(ids.filter(i=>!blocked(data.layers[i])));
    pane('layers');outline();
    const row=parent?$('.ve-folder[data-folder="'+parent.id+'"]'):$('[data-row="'+ids[0]+'"]');
    row?.scrollIntoView({block:'center',inline:'nearest'});
    if(!selection.length)api.status('The source is hidden or locked. Show or unlock it in Layers to edit.');
  }
  async function boardPreview(id){
    const {ids,f,whole,page}=boardSource(id);
    const layers=ids.map(i=>structuredClone(page.doc.layers[i])).filter(l=>
      whole?!l.hidden&&!folderFor(page.doc,l)?.hidden:!f||!l.hidden);
    okay(layers.length,'This folder has no visible contents.');
    for(const l of layers){delete l.hidden;delete l.folder}
    const css=await fonts?.css(layers);
    // A hidden tab has no layout. Measure offscreen with the same typefaces.
    const probe=svgNode('svg',{width:900,height:900});
    probe.style.cssText='position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
    document.body.append(probe);
    let view;
    try{
      if(whole)view=page.doc.view;
      else{
        const boxes=layers.map(l=>{
          const n=svgNode(l.type,l.attrs,l.text);
          if(l.type==='text')fonts?.style(n,l.attrs);
          probe.append(n);
          const box=bounds(n),m=baseMatrix(n);
          const padding=l.attrs.stroke&&l.attrs.stroke!=='none'?
            (+l.attrs['stroke-width']||1)*Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d)):0;
          return {x:box.x-padding,y:box.y-padding,x2:box.x+box.w+padding,y2:box.y+box.h+padding};
        });
        const edge=(key,fn)=>fn(...boxes.map(b=>b[key]));
        const x=edge('x',Math.min),y=edge('y',Math.min);
        const w=edge('x2',Math.max)-x,h=edge('y2',Math.max)-y;
        const pad=Math.max(1,Math.max(w,h)*.025);
        view=[x-pad,y-pad,w+2*pad,h+2*pad];
      }
    }finally{probe.remove()}
    const ratio=900/Math.max(view[2],view[3]);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(view[2]*ratio));canvas.height=Math.max(1,Math.round(view[3]*ratio));
    const source=serialize({version:1,view,layers},css,[canvas.width,canvas.height]);
    const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));
    try{
      const img=new Image();img.src=url;await img.decode();
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/png');
    }finally{URL.revokeObjectURL(url)}
  }
  async function exportBoard(source,png){
    const output=visibleArtwork(validateVector(source));
    const css=await fonts?.css(output.layers);
    if(disposed)return;
    const blob=new Blob([serialize(output,css)],{type:'image/svg+xml'});
    if(!png)return blob;
    const [,,w,h]=output.view;
    okay(w*h<=16000000&&Math.max(w,h)<=8192,'PNG limit: 16 MP and 8,192 px per side. Export SVG instead.');
    const url=URL.createObjectURL(blob);
    try{
      const img=new Image();img.src=url;await img.decode();
      const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      const out=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      okay(out,'Cannot render PNG at that size.');return out;
    }finally{URL.revokeObjectURL(url)}
  }
  async function download(png){
    const name=boards?.explicit()?boards.active().name:'artwork';
    const blob=await exportBoard(data,png);
    if(!disposed)api.download(blob,name+(png?'.png':'.svg'));
  }
  async function downloadBoards(png){
    okay(!drag&&!sorting&&!draft.length,'Finish the current edit before exporting.');
    const sheets=structuredClone(pages()),files=[];
    const extension=png?'png':'svg';
    let total=0;
    for(const {name,doc} of sheets){
      api.status('Exporting artboard '+(files.length+1)+' of '+sheets.length+'…');
      const blob=await exportBoard(doc,png);
      if(disposed)return;
      total+=blob.size;
      okay(total<=320*1024*1024,'Export fewer artboards or use SVG to stay within the 320 MB ZIP limit.');
      files.push({name:String(files.length+1).padStart(2,'0')+'-'+name+'.'+extension,blob});
    }
    const zip=await api.artboardZip(files);
    if(!disposed){
      api.download(zip,'Artboards-'+extension+'.zip');
      api.status('Exported '+files.length+' artboards.');
    }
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
    edit(()=>{data=next;tool='Nodes';setSelection([data.layers.length-1])});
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
    if(!direct()||anchor==null||!model||blocked(layer()))return;
    if(c==='link'){link=!link;sidebar();return}
    if(points.length>1){
      if(c!=='remove-node')return;
      edit(()=>{
        for(const [i,indices] of pointGroups()){
          const m=pathModel(data.layers[i]);
          for(const j of indices.sort((a,b)=>b-a))dropAnchor(m,j);
          writeModel(data.layers[i],m);
        }
        setSelection(selection);
      });
      return;
    }
    edit(()=>{
      if(c==='split')anchor=splitSegment(model,anchor);
      if(c==='remove-node')anchor=dropAnchor(model,anchor);
      if(c==='smooth'||c==='corner'){
        link=c==='smooth';anchor=setSmooth(model,anchor,link);
      }
      writeModel(layer(),model);choosePoints([[selected,anchor]]);
    });
  }
  const selectedLayers=()=>selectedIndices().map(i=>structuredClone(data.layers[i]));
  function recolor(fn){
    okay(!drag&&!sorting&&!draft.length&&selectedIndices().length,'Select artwork first.');
    edit(()=>{
      for(const i of selectedIndices()){
        const a=data.layers[i].attrs;
        for(const k of ['fill','stroke']){
          const color=a[k]??(k==='fill'?'#000000':'none');
          if(color!=='none')a[k]=fn(color);
          for(const stop of data.layers[i][rampKey(k)]?.stops||[])stop.color=fn(stop.color).slice(0,7);
        }
      }
    });
  }
  // Right-clicks work against the same SVG targets and direct-selection
  // handles as primary clicks. The pointer coordinates are also used for
  // Paste here, so a zoomed or panned artboard needs no special offset.
  function targetContext(target,e){
    if(drag||sorting||disposed)return;
    const frame=target.closest?.('.ve-at-frame,.ve-artboard-row');
    if(boards&&frame&&!draft.length){
      boards.choose(frame.dataset.artboardId);
      return {kind:'artboard',title:boards.active().name};
    }
    target=boards?.target(target)||target;
    const row=target.closest('.ve-layer'),folderRow=target.closest('.ve-folder');
    const canvas=!!target.closest('.ve-board');
    const where=canvas&&e?point(e):null;
    if(draft.length)return {kind:'drawing',title:'Pen path'};
    const describe=i=>{
      const l=data.layers[i];
      return (l.name||l.text||l.type[0].toUpperCase()+l.type.slice(1)+' '+(i+1)).slice(0,60);
    };
    const folderInfo=f=>{
      const children=data.layers.flatMap((l,i)=>l.folder===f.id?[i]:[]);
      return {...f,key:groupKey(f),count:children.length,available:children.filter(i=>!blocked(data.layers[i]))};
    };
    if(folderRow){
      const f=data.folders?.find(item=>item.id===folderRow.dataset.folder);
      if(!f)return;
      return {kind:'folder',title:f.name,folder:folderInfo(f)};
    }
    let index=row?+row.dataset.row:target.parentNode===art?+target.dataset.index:-1;
    const keyboard=!e&&!row;
    if(keyboard)index=selected;
    const handle=target.dataset.handle;
    let anchorMenu=keyboard&&direct()&&anchor!=null;
    if(canvas&&e&&direct()){
      let owner=+target.dataset.path,j,model;
      if(handle?.startsWith('pt:')){
        const [,seg,k]=handle.split(':').map(Number);
        model=pathModel(data.layers[owner]);
        j=handleAnchor(model,seg,k);
      }else{
        const r=8/svg.getScreenCTM().a;
        let min=r;
        visitAnchors({x:where.x-r,y:where.y-r,w:r*2,h:r*2},(i,k,p)=>{
          const dist=Math.hypot(where.x-p.x,where.y-p.y);
          if(dist<min){owner=i;j=k;min=dist}
        });
      }
      if(j!=null){
        chooseAnchor(owner,j,model||pathModel(data.layers[owner]));
        sidebar();outline();index=owner;anchorMenu=true;
      }
    }
    if(handle&&index<0)index=selected;
    const item=data.layers[index];
    if(!item||!row&&blocked(item)){
      return {kind:'blank',title:'Artboard',where,hasSelection:!!selectedIndices().length,
        hidden:data.layers.some(hidden),locked:data.layers.some(locked)};
    }
    const parent=folderFor(data,item);
    if(blocked(item))return {kind:'blocked',title:describe(index),index,item:{...item},parent,boardId:item.boardId};
    // Clicking inside a multiselection keeps its members. Clicking another
    // object targets that object alone. Do not consume a pen draft or clear
    // the user's selection when they click the pasteboard.
    if(!selection.includes(index))selectIndices([index]);
    else if(!anchorMenu&&points.length)selectIndices(selectedIndices());
    const selectedIds=selectedIndices(),count=selectedIds.length;
    const title=anchorMenu?(points.length>1?points.length+' anchors':'Anchor point'):count>1?count+' objects':describe(index);
    const hitItems=where?document.elementsFromPoint(e.clientX,e.clientY).filter(n=>n.parentNode===art)
      .map(n=>+n.dataset.index).filter(i=>i!==index&&!blocked(data.layers[i])).map(i=>({index:i,label:describe(i)})):[];
    return {kind:anchorMenu?'anchor':'object',title,where,index,hitItems,count,
      path:!!pathModel(item),text:count===1&&item.type==='text',points:points.length,
      parent:parent&&folderInfo(parent),folders:data.folders||[],
      grouped:selectedIds.some(i=>data.layers[i].folder)};
  }
  function folderAction(id,action){
    const f=data.folders?.find(item=>item.id===id);
    okay((f||action==='move'&&!id)&&!drag&&!sorting&&!draft.length,'Choose an available folder first.');
    if(action==='duplicate'){
      edit(()=>{
        const added={...f,id:'folder-'+crypto.getRandomValues(new Uint32Array(2)).join('-'),name:f.name.slice(0,95)+' copy'};
        const copies=data.layers.filter(l=>l.folder===id).map(l=>{
          const copy=structuredClone(l);delete copy.boardId;copy.folder=added.id;return copy;
        });
        data.folders.splice(data.folders.indexOf(f)+1,0,added);
        const at=data.layers.findLastIndex(l=>l.folder===id)+1;
        data.layers.splice(at,0,...copies);
        tool='Select';setSelection(copies.flatMap((l,i)=>blocked(l)?[]:[at+i]));
      });
    }else if(action==='move'){
      const indices=selectedIndices();
      okay(indices.length&&!f?.locked,'Unlock the destination folder before moving artwork.');
      edit(()=>{
        const ids=putInFolder(data,indices,id);
        if(f)delete f.collapsed;
        setSelection(f?.hidden?[]:ids);
      });
    }else if(action==='ungroup'){
      okay(!f.locked,'Unlock the folder first.');
      edit(()=>{
        for(const l of data.layers)if(l.folder===id){
          if(f.hidden)l.hidden=true;
          delete l.folder;
        }
        data.folders=data.folders.filter(other=>other!==f);
      });
    }
  }
  // Transform each selection as one object, around its common center.
  // A direct-selection move translates only the selected path coordinates.
  function numericTransform(kind,a,b){
    okay(!drag&&!sorting&&!draft.length&&selectedIndices().length,'Select artwork first.');
    okay(finite(a)&&finite(b),'Use finite transform values.');
    if(kind==='move'&&points.length){edit(()=>pointMotion()(a,b));return}
    const box=selectionBounds(),x=box.x+box.w/2,y=box.y+box.h/2;
    const m=new DOMMatrix();
    if(kind==='move')m.translateSelf(a,b);
    else{
      m.translateSelf(x,y);
      if(kind==='rotate')m.rotateSelf(a);
      else if(kind==='scale')m.scaleSelf(a/100,b/100);
      else if(kind==='reflect-y')m.scaleSelf(1,-1);
      m.translateSelf(-x,-y);
    }
    edit(()=>transformSelection(m));
  }
  function alignItems(edge){
    const ids=selectedIndices();
    if(ids.length<2)return command('align-'+edge);
    const b=selectionBounds();
    const boxes=ids.map(i=>({...bounds(art.children[i]),i}));
    const horizontal=edge==='space-x';
    if(horizontal||edge==='space-y'){
      const pos=o=>horizontal?o.x+o.w/2:o.y+o.h/2;
      boxes.sort((a,b)=>pos(a)-pos(b));
      const start=pos(boxes[0]),step=(pos(boxes.at(-1))-start)/(boxes.length-1);
      boxes.forEach((o,i)=>o.shift=start+i*step-pos(o));
    }
    edit(()=>{
      for(const o of boxes){
        const [dx,dy]={left:[b.x-o.x,0],center:[b.x-o.x+(b.w-o.w)/2,0],right:[b.x+b.w-o.x-o.w,0],
          top:[0,b.y-o.y],middle:[0,b.y-o.y+(b.h-o.h)/2],bottom:[0,b.y+b.h-o.y-o.h],
          'space-x':[o.shift,0],'space-y':[0,o.shift]}[edge];
        transformSelection(new DOMMatrix().translate(dx,dy),[[o.i,baseMatrix(art.children[o.i])]]);
      }
    });
  }
  function paste(layers,dx=16,dy=16,duplicate=false,placement='top'){
    okay(!drag&&!sorting&&!draft.length&&layers?.length,'Choose artwork to paste.');
    const selectedIds=selectedIndices(),relative=placement!=='top'&&selectedIds.length;
    const ref=placement==='back'?selectedIds[0]:selectedIds.at(-1);
    const destination=relative&&data.layers[ref]?.folder;
    const copies=structuredClone(layers);
    for(const l of copies){
      delete l.boardId;
      if(!duplicate)delete l.folder;
      if(destination)l.folder=destination;
    }
    const checked=validateVector({...data,layers:copies}).layers;
    const offset=new DOMMatrix().translate(dx,dy);
    for(const l of checked)transform(l.attrs,offset.multiply(baseMatrix(svgNode(l.type,l.attrs))));
    edit(()=>{
      const at=duplicate?selectedIds.at(-1)+1:relative?ref+(placement==='front'?1:0):
        placement==='back'?0:data.layers.length;
      data.layers.splice(at,0,...checked);
      tool='Select';setSelection(checked.map((l,i)=>at+i));
    });
  }
  function command(c){
    if(drag||sorting||!c)return;
    if(!draft.length&&['lock-selected','hide-selected','unlock-all','show-all'].includes(c)){
      const ids=selectedIndices(),all=c.endsWith('all');
      if(!all&&!ids.length)return;
      const flag=c.includes('lock')?'locked':'hidden';
      edit(()=>{
        if(all){
          for(const item of [...data.layers,...data.folders||[]])delete item[flag];
        }else{
          for(const i of ids)data.layers[i][flag]=true;
          setSelection([]);
        }
      });
      return;
    }
    if(c==='convert-point'){
      const model=layer()&&pathModel(layer());
      if(!model||anchor==null||points.length!==1)return;
      const curved=Object.values(adjacentControls(model,anchor)).some(Boolean);
      const mode=curved?'corner':'smooth';
      if(!cmd(mode).disabled)nodeAction(mode);
      return;
    }
    if(c==='deselect'){resetPath();select(-1,direct()?tool:'Select');return}
    if(c==='select-all'||c==='same-fill'){
      if(draft.length)return;
      const color=l=>l.attrs.fill==='none'?'none':hex(l.attrs.fill||'#000000');
      if(c==='same-fill'&&!layer())return;
      const fill=layer()&&color(layer());
      selectIndices(data.layers.map((_,i)=>i).filter(i=>c==='select-all'||color(data.layers[i])===fill));return;
    }
    if(c==='toggle-paint'){paint=paint==='fill'?'stroke':'fill';sidebar();return}
    if(c==='default-colors'){appearance(inking()?{stroke:'#000000','stroke-width':1}:{fill:'#ffffff',stroke:'#000000','stroke-width':1});return}
    if(c==='none'){if(!inking())appearance({[paint]:'none'});return}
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
        to.push(snapshot());restore(from.pop());api.changed?.();
        if(['Pencil','Pen','Brush'].includes(prev))select(-1,prev);
      }
      return;
    }
    if(c==='swap'){
      if(inking()||layer()&&blocked(layer()))return;
      const swap=a=>Object.assign(a,{fill:a.stroke&&+a['stroke-width']!==0?a.stroke:'none',
        stroke:a.fill??'#000000','stroke-width':+a['stroke-width']||1,
        'stroke-opacity':a['fill-opacity']??1,'fill-opacity':a['stroke-opacity']??1});
      if(layer())edit(()=>selectedIndices().forEach(i=>{
        const l=data.layers[i];swap(l.attrs);[l.gradient,l.strokeGradient]=[l.strokeGradient,l.gradient];
      }));
      else {swap(defaults);sidebar()}
      return;
    }
    if(['smooth','corner','link','split','remove-node'].includes(c)){nodeAction(c);return}
    if(c==='svg'||c==='png'){okay(!draft.length,'Finish the path before export.');download(c==='png').catch(e=>api.status(e.message));return}
    if(c==='snap'){snapping=!snapping;cmd('snap').setAttribute('aria-pressed',String(snapping));return}
    if(c==='blank'){okay(!draft.length,'Finish or cancel the current path first.');resetPath();edit(()=>{data.layers=[];delete data.folders;setSelection([]);tool='Select'});return}
    const ids=selectedIndices();
    if(!ids.length)return;
    if(c==='copy'||c==='duplicate'){paste(selectedLayers(),16,16,true);return}
    edit(()=>{
      if(c==='del'){
        data.layers=data.layers.filter((_,i)=>!ids.includes(i));setSelection([]);
      }else if(['up','down','front','back'].includes(c)){
        const chosen=new Set(ids.map(i=>data.layers[i]));
        const a=data.layers;
        if(c==='up'||c==='down'){
          const dir=c==='up'?1:-1;
          for(const i of (dir>0?ids.reverse():ids)){
            const j=i+dir;
            if(a[j]&&!chosen.has(a[j]))[a[i],a[j]]=[a[j],a[i]];
          }
        }else{
          const rest=a.filter(l=>!chosen.has(l));
          data.layers=c==='front'?[...rest,...chosen]:[...chosen,...rest];
        }
        setSelection(data.layers.map((l,i)=>chosen.has(l)?i:-1));
      }else if(c.startsWith('align-')){
        const b=selectionBounds(),[x,y,w,h]=data.view;
        const [dx,dy]={left:[x-b.x,0],center:[x+(w-b.w)/2-b.x,0],right:[x+w-b.x-b.w,0],
          top:[0,y-b.y],middle:[0,y+(h-b.h)/2-b.y],bottom:[0,y+h-b.y-b.h]}[c.slice(6)];
        transformSelection(new DOMMatrix().translate(dx,dy));
      }else if(c==='rotate'||c==='flip'){
        const b=selectionBounds(),x=b.x+b.w/2,y=b.y+b.h/2;
        const t=new DOMMatrix().translate(x,y);
        if(c==='rotate')t.rotateSelf(15);else t.scaleSelf(-1,1);
        transformSelection(t.translate(-x,-y));
      }
    });
  }
  function clickLayer(i,add=false){
    const name=['Nodes','AddAnchor','Rotate','Scale','Transform'].includes(tool)?tool:'Select';
    if(add&&blocked(data.layers[i]))return;
    const next=add?selectedIndices():[];
    if(!next.includes(i))next.push(i);else next.splice(next.indexOf(i),1);
    tool=name;setSelection(next);sidebar();outline();
  }
  const guard=fn=>e=>{try{fn(e)}catch(err){if(drag)cancel();if(sorting)endSort(false);api.status(err.message)}};
  ui.onclick=guard(e=>{
    const b=e.target.closest('button');if(!b||drag||sorting)return;
    if(b.dataset.pane){if(tool==='Pen'&&b.dataset.pane==='layers'){finishPath(false);if(tool==='Pen')select(-1)}pane(b.dataset.pane);return}
    if(b.dataset.action){
      const i=+b.closest('[data-row]').dataset.row;
      okay(!folderFor(data,data.layers[i])?.locked,'Unlock the folder first.');
      edit(()=>{setSelection([i]);if(inking())tool='Select';data.layers[i][b.dataset.action]=!data.layers[i][b.dataset.action]});return;
    }
    if(b.dataset.tool){
      const name=b.dataset.tool;
      select(keepsSelection(name)?selected:-1,name);pane('edit');
    }
    else if(b.dataset.color)change(inking()?'stroke':paint,b.dataset.color);
    else if(b.dataset.index!==undefined){clickLayer(+b.dataset.index,e.shiftKey);svg.focus({preventScroll:true})}
    else command(b.dataset.c);
  });
  ui.oninput=e=>{
    if(layer()&&blocked(layer())||drag||sorting)return;
    if(e.target===field('opacity')){
      $('output').textContent=e.target.value+'%';
      for(const i of selectedIndices())art.children[i].setAttribute('opacity',e.target.value/100);
    }
    if(e.target===field('fill')||e.target===field('stroke'))for(const i of selectedIndices())art.children[i].setAttribute(e.target.dataset.field,e.target.value);
  };
  // A stable parent keeps pointer capture while the row order is previewed.
  const list=$('.ve-list');
  list.onpointerdown=guard(e=>{
    const grip=e.target.closest('.ve-grip');
    if(!grip||drag||sorting||e.button!==0)return;
    const row=grip.closest('[data-row]'),from=+row.dataset.row;
    if(locked(data.layers[from]))return;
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
    if(commit&&from!==to&&!locked(data.layers[to]))edit(()=>{
      const target=data.layers[to].folder;
      if(target)data.layers[from].folder=target;else delete data.layers[from].folder;
      data.layers.splice(to,0,data.layers.splice(from,1)[0]);setSelection([to]);if(inking())tool='Select'});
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
    if(drag.kind==='pen'||drag.kind==='tap'){drag=null;outline();return}
    if(drag.kind==='ink'){drag.preview.remove();drag=null;return}
    const old=drag.old;drag=null;restore(old);
  }
  // Work in artboard coordinates, applying each object's own transform.
  function visitAnchors(rect,callback){
    for(let i=data.layers.length-1;i>=0;i--){
      const item=data.layers[i];
      if(blocked(item))continue;
      const n=art.children[i],b=bounds(n);
      if(!overlaps(b,rect))continue;
      const model=pathModel(item);if(!model)continue;
      const matrix=baseMatrix(n);
      let start=null;
      for(const [j,seg] of model.segments.entries()){
        if(seg.cmd==='Z')continue;
        if(seg.cmd==='M')start=tail(seg);
        else if(model.segments[j+1]?.cmd==='Z'&&start&&samePoint(start,tail(seg)))continue;
        const p=new DOMPoint(...tail(seg)).matrixTransform(matrix);
        if(p.x>=rect.x&&p.x<=rect.x+rect.w&&p.y>=rect.y&&p.y<=rect.y+rect.h)callback(i,j,p,seg.p.length-2);
      }
    }
  }
  function overlaps(a,b){return a.x<=b.x+b.w&&a.x+a.w>=b.x&&a.y<=b.y+b.h&&a.y+a.h>=b.y}
  function marquee({x,y},finish){
    const {start:s,add}=drag;
    const box={x:Math.min(s.x,x),y:Math.min(s.y,y),w:Math.abs(x-s.x),h:Math.abs(y-s.y)};
    if(!finish){
      if(!drag.box){
        drag.box=svgNode('rect',{fill:'#3853d91a',stroke:'#3853d9','stroke-width':1,
          'vector-effect':'non-scaling-stroke','stroke-dasharray':'4 3','pointer-events':'none'});
        overlay.append(drag.box);
      }
      for(const [k,v] of Object.entries(boxAttrs(box)))drag.box.setAttribute(k,v);
      return;
    }
    if(tool==='Nodes'){
      const hits=add?[...points]:[];
      visitAnchors(box,(i,j)=>hits.push([i,j]));
      choosePoints(hits);
    }else{
      const hits=add?selectedIndices():[];
      data.layers.forEach((l,i)=>{
        if(blocked(l))return;
        const b=bounds(art.children[i]);
        if(overlaps(b,box)&&!(b.x<box.x&&b.y<box.y&&b.x+b.w>box.x+box.w&&b.y+b.h>box.y+box.h))hits.push(i);
      });
      setSelection(hits);
    }
  }
  function lasso(e,finish){
    const {trail,preview,add}=drag,inv=svg.getScreenCTM().inverse();
    for(const sample of e.getCoalescedEvents?.()||[])sampleInk(trail,point(sample,inv),inv.a);
    sampleInk(trail,point(e,inv),inv.a);
    preview.setAttribute('points',trail.map(p=>p.x+','+p.y).join(' '));
    if(!finish)return;
    const hits=add?[...points]:[];
    if(trail.length>=3){
      if(!preview.isConnected)overlay.append(preview);
      const {x,y,width:w,height:h}=preview.getBBox();
      visitAnchors({x,y,w,h},(i,j,p)=>{if(preview.isPointInFill(p))hits.push([i,j])});
    }
    choosePoints(hits);
    drag=null;sidebar();outline();
    api.status(points.length+' anchor'+(points.length===1?'':'s')+' selected.');
  }
  function sampleColor(index,stroke){
    const target=data.layers[index];
    if(blocked(target)){api.status('Click a visible, unlocked object.');return}
    const a=target.attrs,fill=a.fill??'#000000',line=a.stroke??'none';
    const color=stroke||fill==='none'?line:fill;
    if(color==='none'){api.status('No paint to sample here.');return}
    if(!layer())pencil.stroke=color;
    change(paint,color);
    api.status('Sampled '+paint+' · '+color);
  }
  function markObjects(e){
    // Pointer capture redirects event targets, so hit-test the visible artwork.
    const {last,marked}=drag,dx=e.clientX-last.x,dy=e.clientY-last.y;
    const steps=Math.min(256,Math.max(1,Math.ceil(Math.hypot(dx,dy)/2)));
    const fresh=[];
    for(let j=1;j<=steps;j++){
      const n=document.elementFromPoint(last.x+dx*j/steps,last.y+dy*j/steps);
      if(n?.parentNode!==art)continue;
      const i=+n.dataset.index;
      if(blocked(data.layers[i])||marked.has(i))continue;
      marked.add(i);fresh.push(n);
    }
    last.x=e.clientX;last.y=e.clientY;
    for(const n of fresh)n.setAttribute('data-erasing','');
    if(fresh.length){
      const readout=$('.ve-status');readout.hidden=false;
      readout.textContent=marked.size+' marked · Release to erase';
    }
  }
  let anchorTap=null,lastTouchInsert=-Infinity;
  function insertAt(e,touch=false){
    if(tool!=='AddAnchor'||drag||sorting||boards?.editing()||board.matches('[data-hand],[data-zoom-tool]'))return;
    const x=e.clientX,y=e.clientY,r=touch?12:7;
    const p=point(e),[vx,vy,w,h]=data.view;
    if(p.x<vx||p.y<vy||p.x>vx+w||p.y>vy+h)return;
    let best=null;
    for(let i=data.layers.length-1;i>=0;i--){
      const l=data.layers[i],n=art.children[i];
      if(blocked(l)||+l.attrs.opacity===0||l.type==='text')continue;
      const rect=n.getBoundingClientRect();
      const stroke=n===e.target&&l.attrs.stroke&&l.attrs.stroke!=='none';
      if(!stroke&&(x<rect.left-r||x>rect.right+r||y<rect.top-r||y>rect.bottom+r))continue;
      const model=pathModel(l),matrix=n.getScreenCTM();
      if(!model||!matrix||!Number.isFinite(matrix.inverse().a))continue;
      // Wide strokes can be hit well away from their center line.
      const onStroke=stroke&&n.isPointInStroke?.(new DOMPoint(x,y).matrixTransform(matrix.inverse()));
      const hit=nearestSegment(model,matrix,x,y,onStroke?Infinity:r);
      if(hit&&(!best||hit.distance<best.distance))best={...hit,owner:i,model};
      if(best?.distance===0)break;
    }
    if(!best){api.status('Double-click an editable path edge to add a point.');return}
    const {i,t,owner,model}=best;
    // MouseEvent coordinates may be quantized by up to one CSS pixel.
    // Reselect the existing point instead of creating a near-duplicate.
    const next=model.segments[i+1],end=next?.p.length?i+1:contour(model,i).start;
    const matrix=art.children[owner].getScreenCTM();
    const distance=j=>{
      const pt=new DOMPoint(...tail(model.segments[j])).matrixTransform(matrix);
      return Math.hypot(pt.x-x,pt.y-y);
    };
    const startGap=distance(i),endGap=distance(end);
    if(t===0||t===1||Math.min(startGap,endGap)<1.5){
      const j=startGap<=endGap?i:end,part=contour(model,j);
      chooseAnchor(owner,part.first?part.start:j,model);sidebar();outline();
      api.status('An anchor already exists here.');return;
    }
    edit(()=>{
      const j=splitSegment(model,i,t);
      writeModel(data.layers[owner],model);
      setSelection([owner]);
      chooseAnchor(owner,j,model);
    });
    api.status('Anchor added. Drag it to adjust the path.');
  }
  svg.ondblclick=guard(e=>{
    if(tool!=='AddAnchor'||e.button!==0||e.target.closest?.('[data-handle]')||performance.now()-lastTouchInsert<500)return;
    e.preventDefault();
    insertAt(e);
  });
  function touchAnchor(start,end){
    const time=performance.now();
    const distance=p=>Math.hypot(start.clientX-p.clientX,start.clientY-p.clientY);
    if(distance(end)>10||end.timeStamp-start.timeStamp>500){anchorTap=null;return}
    if(anchorTap&&time-anchorTap.time<400&&distance(anchorTap)<20){
      anchorTap=null;lastTouchInsert=time;
      insertAt(start,true);
    }else anchorTap={time,clientX:start.clientX,clientY:start.clientY};
  }
  // A first touch may start a pinch. Delay tools that would immediately
  // commit an edit until that finger lifts without a second contact.
  function tap(e,commit){
    if(e.pointerType!=='touch')return commit();
    drag={kind:'tap',id:e.pointerId,commit};
    svg.setPointerCapture(e.pointerId);
  }
  svg.onpointerdown=guard(e=>{
    if(drag||sorting||e.button!==0)return;
    const target=boards?.target(e.target)||e.target;
    if(tool==='AddAnchor'&&!target.dataset.handle){
      // Leave mouse double-click timing to the OS. Touch must wait for
      // release, so an intervening pinch cannot commit an anchor.
      svg.focus({preventScroll:true});
      if(e.pointerType==='touch'){
        e.preventDefault();tap(e,end=>touchAnchor(e,end));
      }
      return;
    }
    e.preventDefault();svg.focus({preventScroll:true});
    if(tool==='Pen'){
      if(e.isPrimary===false)return;
      const p=point(e);
      if(draft.length>2&&Math.hypot(p.x-draft[0].x,p.y-draft[0].y)*svg.getScreenCTM().a<=(coarse?16:9)){
        return tap(e,()=>finishPath(true));
      }
      okay(data.layers.length<1500&&draft.length<798,'Path limit reached. Finish the path to continue.');
      drag={kind:'pen',id:e.pointerId,anchor:{...p,dx:0,dy:0}};
      svg.setPointerCapture(e.pointerId);outline();return;
    }
    if(freehand()){
      if(e.isPrimary===false)return;
      okay(data.layers.length<1500,'Layer limit reached.');
      const points=[point(e)],preview=svgNode('path',{...pencil,d:inkPath(points),'pointer-events':'none'});
      const feel={...lineFeel(),unit:1/svg.getScreenCTM().a,width:+pencil['stroke-width']||1,seed:1+Math.floor(Math.random()*2147483646)};
      drag={kind:'ink',points,preview,feel,id:e.pointerId};
      art.append(preview);
      svg.setPointerCapture(e.pointerId);return;
    }
    const start=point(e),old=snapshot(),{x,y}=start;
    const hit=target.dataset.index==null?-1:+target.dataset.index;
    if(tool==='Gradient'){
      if(hit>=0&&!selection.includes(hit)){clickLayer(hit);tool='Gradient'}
      if(!selectedIndices().length)return;
      if(layer().type==='line'||layer().attrs.fill==='none'&&!layer().gradient)paint='stroke';
      const ramp=layer()[rampKey(paint)]||defaultRamp();
      const n=node(),inverse=n.getScreenCTM().inverse(),box=n.getBBox();
      drag={kind:'gradient',id:e.pointerId,old:snapshot(),ramp,box,inverse,from:point(e,inverse)};
      svg.setPointerCapture(e.pointerId);return;
    }
    if(tool==='Eyedropper')return tap(e,()=>sampleColor(hit,e.shiftKey));
    if(tool==='Lasso'){
      const preview=svgNode('polygon',{fill:'#3853d91a',stroke:'#3853d9','fill-rule':'evenodd',
        'vector-effect':'non-scaling-stroke','stroke-dasharray':'4 3','pointer-events':'none'});
      drag={kind:'lasso',old,id:e.pointerId,add:e.shiftKey,trail:[start],preview};
      overlay.append(preview);svg.setPointerCapture(e.pointerId);return;
    }
    if(tool==='Eraser'){
      drag={kind:'erase',old,id:e.pointerId,marked:new Set(),last:{x:e.clientX,y:e.clientY}};
      svg.setPointerCapture(e.pointerId);markObjects(e);return;
    }
    if(tool==='Rotate'||tool==='Scale'){
      if(!selectedIndices().length&&hit>=0&&!blocked(data.layers[hit]))clickLayer(hit);
      if(!selectedIndices().length){api.status('Select artwork to transform.');return}
      const b=selectionBounds(),cx=b.x+b.w/2,cy=b.y+b.h/2;
      drag={kind:tool.toLowerCase(),start,old,id:e.pointerId,base:bases(),b,cx,cy};
      svg.setPointerCapture(e.pointerId);return;
    }
    if(tool==='Select'||tool==='Nodes'||tool==='AddAnchor'||tool==='Transform'){
      let handle=target.dataset.handle,owner=+(target.dataset.path??selected);
      if(tool==='Nodes'){
        const r=(coarse?13:8)/svg.getScreenCTM().a;
        let min=r+.001;
        if(handle){
          for(const n of overlay.children){
            if(!n.dataset.handle)continue;
            const d=Math.hypot(+n.getAttribute('cx')-x,+n.getAttribute('cy')-y);
            if(d<min){min=d;handle=n.dataset.handle;owner=+n.dataset.path}
          }
        }else visitAnchors({x:x-r,y:y-r,w:2*r,h:2*r},(i,j,p,k)=>{
          const d=Math.hypot(p.x-x,p.y-y);
          if(d<min){min=d;handle='pt:'+j+':'+k;owner=i}
        });
      }
      // A full-artboard background should not prevent a marquee. Click to
      // select it explicitly first if you intend to move the background.
      const background=hit>=0&&data.layers[hit].type==='rect'&&!selection.includes(hit)&&bounds(art.children[hit]);
      const [vx,vy,vw,vh]=data.view;
      if(!handle&&(tool==='Nodes'||hit<0||background&&background.x<=vx&&background.y<=vy&&
        background.x+background.w>=vx+vw&&background.y+background.h>=vy+vh)){
        drag={kind:'marquee',start,old,id:e.pointerId,add:e.shiftKey,hit};
        svg.setPointerCapture(e.pointerId);return;
      }
      if(!handle){
        if(e.shiftKey||!selection.includes(hit))clickLayer(hit,e.shiftKey);
        if(!selection.includes(hit)||blocked(layer()))return;
      }
      const kind=!handle?'move':handle==='rotate'?'rotate':handle.startsWith('pt:')?'anchor':'resize';
      if(kind==='anchor'){
        const [,idx,j]=handle.split(':').map(Number),model=pathModel(data.layers[owner]);
        if(!model||blocked(data.layers[owner]))return;
        const base=baseMatrix(art.children[owner]);
        const inverse=base.inverse();okay(Number.isFinite(inverse.a),'Cannot edit points on a flattened transform.');
        const coords=model.segments[idx].p,isPoint=j===coords.length-2;
        if(!chooseAnchor(owner,handleAnchor(model,idx,j),model,isPoint,e.shiftKey)){
          sidebar();outline();return;
        }
        drag={start,old,id:e.pointerId,kind,base,model,inverse,idx,j,origin:[coords[j],coords[j+1]],
          motion:isPoint?pointMotion():null};
        sidebar();outline();
      }else drag={start,old,id:e.pointerId,kind,base:bases(),b:selectionBounds(),handle,
        targets:snapping&&kind==='move'?guides():null};
    }else{
      const a={...defaults};
      if(tool==='Text')return tap(e,()=>{
        if(a.fill==='none')a.fill=palette[0];
        edit(()=>{
          setSelection([data.layers.push({type:'text',attrs:{...a,x,y},text:'Text'})-1]);
          tool='Select';
        });
        pane('edit');field('text').focus();field('text').select();
      });
      for(const key of ['font-size','font-family','font-weight','font-style','letter-spacing'])delete a[key];
      if(tool==='Line'){
        a.fill='none';a['stroke-width']=+a['stroke-width']||5;
        a['stroke-linecap']??='round';a['stroke-linejoin']??='round';
        if(a.stroke==='none')a.stroke=palette[0];
      }else if(a.fill==='none'&&(!+a['stroke-width']||a.stroke==='none')){a['stroke-width']=3;a.stroke=palette[0]}
      okay(data.layers.length<1500,'Layer limit reached.');
      const type=tool.toLowerCase();
      drag={start,old,id:e.pointerId,kind:type};
      setSelection([data.layers.push({type,attrs:a})-1]);
      const n=svgNode(type,a);n.dataset.index=selected;art.append(n);
    }
    svg.setPointerCapture(e.pointerId);
  });
  const board=$('.ve-board');
  board.onpointerdown=e=>{
    if(e.target===board&&!e.defaultPrevented&&keepsSelection(tool))svg.onpointerdown(e);
  };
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
      okay(!boards||boards.layers().length<1500,'Use up to 1,500 vector layers across artboards.');
      remember(snapshot());
      data=next;drag=null;
      if(api.boardList)data.layers.at(-1).boardId??='v-'+crypto.getRandomValues(new Uint32Array(4)).join('-');
      preview.removeAttribute('pointer-events');preview.dataset.index=data.layers.length-1;
      sidebar();
    }
  }
  svg.onpointermove=guard(e=>{
    if(!drag||drag.id!==e.pointerId||drag.kind==='tap')return;
    if(drag.kind==='gradient'){
      const {ramp,box,inverse,from}=drag,to=point(e,inverse);
      const norm=p=>[(p.x-box.x)/Math.max(1,box.width),(p.y-box.y)/Math.max(1,box.height)];
      const [x,y]=norm(from),[u,v]=norm(to),dx=u-x,dy=v-y,radial=ramp.type==='radial';
      const angle=Math.atan2(dy,dx),extent=Math.abs(Math.cos(angle))+Math.abs(Math.sin(angle));
      const clamp=(n,lo=0,hi=100)=>Math.min(hi,Math.max(lo,Math.round(n)));
      drag.next={...ramp,angle:clamp((angle*180/Math.PI+360)%360,0,360),
        x:clamp(radial?x*100:(x+u)*50),y:clamp(radial?y*100:(y+v)*50),
        scale:clamp(Math.hypot(dx,dy)*(radial?200:100/extent),10,300)};
      previewRamp(drag.next);return;
    }
    if(drag.kind==='lasso')return lasso(e,false);
    if(drag.kind==='erase')return markObjects(e);
    if(drag.kind==='ink')return trace(e,false);
    if(drag.kind==='pen')return penMove(e);
    const {start:s,kind:k,base,b}=drag,{x,y}=point(e),dx=x-s.x,dy=y-s.y;
    if(!drag.moved&&Math.hypot(dx,dy)*svg.getScreenCTM().a<2)return;
    drag.moved=true;
    if(k==='marquee')return marquee({x,y},false);
    const a=layer().attrs;
    if(k==='move'){
      const useSnap=drag.targets&&!e.altKey,dist=5/svg.getScreenCTM().a;
      const sx=useSnap?snapAxis(b.x,b.w,dx,drag.targets.xs,dist):{delta:dx};
      const sy=useSnap?snapAxis(b.y,b.h,dy,drag.targets.ys,dist):{delta:dy};
      if(e.shiftKey){
        const freeze=Math.abs(dx)>Math.abs(dy)?sy:sx;freeze.delta=0;freeze.guide=null;
      }
      drag.guide={x:sx.guide,y:sy.guide};
      transformSelection(new DOMMatrix().translate(sx.delta,sy.delta),base);
    }
    if(k==='scale'){
      const {cx,cy}=drag,r=8/svg.getScreenCTM().a;
      const u=s.x-cx,v=s.y-cy;
      const factor=(delta,axis)=>Math.max(.01,1+delta/(Math.abs(axis)<r?r*Math.sign(axis||1):axis));
      let sx=Math.abs(u)<r&&Math.abs(v)>=r?1:factor(dx,u);
      let sy=Math.abs(v)<r&&Math.abs(u)>=r?1:factor(dy,v);
      if(e.shiftKey)sx=sy=Math.max(.01,Math.hypot(x-cx,y-cy)/Math.max(r,Math.hypot(u,v)));
      drag.factor=Math.round(100*sx)+'% × '+Math.round(100*sy)+'%';
      drag.tip={x,y};
      transformSelection(new DOMMatrix().translate(cx,cy).scale(sx,sy).translate(-cx,-cy),base);
    }
    if(k==='rotate'){
      drag.tip={x,y};
      const cx=b.x+b.w/2,cy=b.y+b.h/2;
      let angle=(Math.atan2(y-cy,x-cx)-Math.atan2(s.y-cy,s.x-cx))*180/Math.PI;
      angle=(angle+540)%360-180;
      if(e.shiftKey)angle=Math.round(angle/15)*15;
      drag.angle=angle;
      transformSelection(new DOMMatrix().translate(cx,cy).rotate(angle).translate(-cx,-cy),base);
    }
    if(k==='anchor'){
      const {model,inverse,idx,j,origin}=drag;
      let ux=dx,uy=dy;
      if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))uy=0;else ux=0}
      const px=origin[0]+ux*inverse.a+uy*inverse.c,py=origin[1]+ux*inverse.b+uy*inverse.d;
      if(drag.motion)drag.motion(ux,uy);
      else{moveControl(model,idx,j,px,py,anchor,link&&!e.altKey);updatePath(selected,model)}
      outline();return;
    }
    if(k==='resize'){
      const h=drag.handle;
      if(tool==='Transform'&&(e.metaKey||e.ctrlKey)&&h.length===1&&b.w&&b.h){
        const vertical=h==='n'||h==='s';
        const x=h==='w'?b.x+b.w:b.x,y=h==='n'?b.y+b.h:b.y;
        const m=new DOMMatrix();
        if(vertical)m.c=dx/(h==='n'?-b.h:b.h);else m.b=dy/(h==='w'?-b.w:b.w);
        transformSelection(new DOMMatrix().translate(x,y).multiply(m).translate(-x,-y),base);
      }else{
        const f=e.altKey?2:1,t=stretch(b,h,dx*f,dy*f,e.shiftKey);
        if(e.altKey){t.x=b.x+b.w/2;t.y=b.y+b.h/2}
        transformSelection(new DOMMatrix().translate(t.x,t.y).scale(t.sx,t.sy).translate(-t.x,-t.y),base);
      }
    }
    if(k==='rect')Object.assign(a,{x:Math.min(s.x,x),y:Math.min(s.y,y),width:Math.abs(dx),height:Math.abs(dy)});
    if(k==='ellipse')Object.assign(a,{cx:(x+s.x)/2,cy:(y+s.y)/2,rx:Math.abs(dx)/2,ry:Math.abs(dy)/2});
    if(k==='line')Object.assign(a,{x1:s.x,y1:s.y,x2:x,y2:y});
    for(const [key,v] of Object.entries(a))node().setAttribute(key,v);
    outline();
  });
  svg.onpointerup=guard(e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.kind==='tap'){
      const {commit}=drag;drag=null;commit(e);return;
    }
    if(drag.kind==='gradient'){
      const value=drag.next||drag.ramp;drag=null;
      $('.ve-gradient').open=true;commitRamp(value);return;
    }
    if(drag.kind==='lasso')return lasso(e,true);
    if(drag.kind==='erase'){
      markObjects(e);
      const {marked}=drag;drag=null;
      if(marked.size)edit(()=>{data.layers=data.layers.filter((l,i)=>!marked.has(i));setSelection([])});
      return;
    }
    if(drag.kind==='ink')return trace(e,true);
    if(drag.kind==='pen'){
      penMove(e);draft.push(drag.anchor);drag=null;forward.length=0;
      sidebar();outline();return;
    }
    if(drag.kind==='marquee'){
      if(drag.moved)marquee(point(e),true);
      else if(drag.hit>=0)clickLayer(drag.hit,drag.add);
      else if(!drag.add)setSelection([]);
      drag=null;sidebar();outline();return;
    }
    if(!drag.moved){
      if(!drag.base){api.status('Drag on the artboard to draw.');const name=tool;cancel();select(-1,name)}
      else drag=null;
      return;
    }
    data=validateVector(data);remember(drag.old);if(!['Rotate','Scale','Transform','AddAnchor'].includes(tool))tool=drag.kind==='anchor'?'Nodes':'Select';drag=null;render();
    if($('.ve-stack').hidden)$('.ve-side').scrollTop=0;
  });
  svg.onpointercancel=svg.onlostpointercapture=e=>{if(drag?.id===e.pointerId&&(e.type==='pointercancel'||e.target===svg))cancel()};
  ui.onkeydown=guard(e=>{
    if(e.defaultPrevented||e.isComposing||e.target.isContentEditable||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    const key=e.key.toUpperCase(),mod=e.ctrlKey||e.metaKey;
    if(key==='ESCAPE'&&boards?.editing()){if(!boards.cancel())boards.leave();return}
    if(key==='ESCAPE'){endSort(false);cancel();resetPath();select(-1);return}
    if(drag||sorting)return;
    if(mod&&key==='Z'){e.preventDefault();command(e.shiftKey?'redo':'undo');return}
    if(mod&&key==='D'){e.preventDefault();command('copy');return}
    if(mod&&key==='A'){e.preventDefault();command(e.shiftKey?'deselect':'select-all');return}
    if(mod&&['[',']','{','}'].includes(key)){
      const up=key===']'||key==='}';
      e.preventDefault();command(e.shiftKey?(up?'front':'back'):(up?'up':'down'));return;
    }
    if(mod||e.altKey)return;
    if(key==='ENTER'&&tool==='Pen'&&e.target===svg&&draft.length>1){e.preventDefault();finishPath(false);return}
    const action={X:e.shiftKey?'swap':'toggle-paint',D:'default-colors','/':'none',Y:'same-fill'}[key];
    if(action){e.preventDefault();command(action);return}
    if(tool==='Pen'&&draft.length&&['DELETE','BACKSPACE'].includes(key)){e.preventDefault();command('undo');return}
    const name=tools.find(t=>t[1]===(e.shiftKey&&['E','A'].includes(key)?'Shift+'+key:key))?.[0];
    if(name){e.preventDefault();select(keepsSelection(name)?selected:-1,name);pane('edit');return}
    if(blocked(layer()))return;
    const onPoint=direct()&&anchor!=null&&!blocked(layer());
    if(key==='DELETE'||key==='BACKSPACE'){e.preventDefault();command(onPoint?'remove-node':'del');return}
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(Array.isArray(delta)){
      e.preventDefault();const m=new DOMMatrix().translate(...delta.map(n=>n*(e.shiftKey?10:1)));
      if(onPoint)edit(()=>pointMotion()(m.e,m.f));
      else edit(()=>transformSelection(m));
    }
  });
  function pageKey(e){
    if(root.inert||root.hidden||disposed||e.defaultPrevented||e.isComposing||ui.contains(e.target)||
      e.target.isContentEditable||document.querySelector('dialog[open]'))return;
    ui.onkeydown(e);
  }
  document.addEventListener?.('keydown',pageKey);
  function prepareType(){
    okay(!drag&&!sorting&&!draft.length,'Finish the current edit first.');
    if(layer()?.type!=='text'||blocked(layer()))select(-1,'Text');
    pane('edit');
  }
  const observer=new ResizeObserver(size);observer.observe(svg.parentElement);render();
  return {
    artboards:boards,showDirection,downloadBoards,targetContext,folderAction,numericTransform,alignItems,selectionBounds,
    boardList,boardPreview,boardSelect,hasAnchor:()=>direct()&&anchor!=null,
    chooseFont(){prepareType();fonts.open()},
    async importFiles(files){
      if(fonts&&files.some(f=>/\.(ttf|otf|woff2?)$/i.test(f.name))){
        okay(files.every(f=>/\.(ttf|otf|woff2?)$/i.test(f.name)),'Import fonts separately from SVG artwork.');
        prepareType();
        await fonts.importFiles(files);
        return;
      }
      okay(files.length===1&&files[0].size<=108000000,'Choose one SVG file with up to 3 MB of artwork.');
      const next=parseSVG(await files[0].text(),fonts?.parseFontCSS);
      await fonts?.restore(next.fonts,next.layers);
      delete next.fonts;
      if(disposed)return;
      endSort(false);cancel();resetPath();edit(()=>{data=next;setSelection([]);tool='Select'});
      api.status('SVG opened. '+data.layers.length+' editable layers.');
    },
    async save(){
      okay(!drag&&!sorting&&!draft.length,'Finish the vector edit before saving.');
      const project=boards?.save()||validateVector(data),embedded=await fonts?.save(boards?.layers()||project.layers);
      if(embedded?.length)project.fonts=embedded;
      return project;
    },
    suspend(){anchorTap=null;endSort(false);cancel();boards?.cancel()},
    async load(project){
      const prepared=boards?.prepare(project),next=prepared?.doc||validateVector(project);
      const all=prepared?prepared.state.rows.flatMap(r=>(r.doc||next).layers):next.layers;
      await fonts?.restore(project.fonts,all);
      endSort(false);cancel();resetPath();data=next;boards?.restore(prepared?.state);
      setSelection([]);tool='Select';history.length=redo.length=0;render();
      if(data.folders?.length||boards?.explicit())pane('layers');
    },
    group:folderPanel?.group,ungroup:folderPanel?.ungroup,createFolder:folderPanel?.createFolder,
    apply,draw,selectedIndices,selectedLayers,selectIndices,command,paste,recolor,camera,refreshView:size,
    destroy(){document.removeEventListener?.('keydown',pageKey);cancel();boards?.destroy();disposed=true;fonts?.destroy();observer.disconnect();ui.remove()}
  };
}
export const vector={id:'vector',label:'Vector',formats:'SVG artwork up to 3 MB or TTF, OTF, WOFF and WOFF2 fonts',mount};
export const serializeVector=serialize;
