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
  layers.forEach(l=>art.append(svgNode(l.type,l.attrs,l.text)));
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
</style>
<div class="ve-bar" role="toolbar" aria-label="Vector tools">
${tools.map(([name,key,d])=>`<button data-tool="${name}" aria-label="${name}" title="${name} (${key})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg><span>${name}</span></button>`).join('')}
<div class="ve-spacer"></div>
<button data-c="undo" title="Undo (Ctrl or ⌘ Z)">Undo</button>
<button data-c="redo" title="Redo (Ctrl or ⌘ Shift Z)">Redo</button>
<button data-c="blank">Blank</button>
<button data-c="svg">Export SVG</button>
<button data-c="png">PNG</button>
</div>
<div class="ve-main">
<div class="ve-board"><svg tabindex="0" role="group" aria-label="Vector artboard. Use the Layers list to select, arrow keys to move and Delete to remove."></svg></div>
<div class="ve-side">
<div class="ve-section">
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
</div>
<div class="ve-section ve-object">
<div class="ve-row"><label>X <input data-field="x" type="number" step="any"></label><label>Y <input data-field="y" type="number" step="any"></label></div>
<div class="ve-row"><label>W <input data-field="w" type="number" min="0.01" step="any"></label><label>H <input data-field="h" type="number" min="0.01" step="any"></label></div>
<div class="ve-row"><button data-c="rotate">Rotate 15°</button><button data-c="flip">Flip X</button></div>
<div class="ve-row"><button data-c="copy">Duplicate</button><button data-c="del">Delete</button></div>
</div>
<div class="ve-section">
<div class="ve-row"><strong>Layers</strong><button data-c="up" aria-label="Move layer forward">Raise</button><button data-c="down" aria-label="Move layer backward">Lower</button></div>
<div class="ve-list"></div>
</div>
<div class="ve-section">
<strong>Artboard</strong>
<div class="ve-row"><label>W <input data-field="width" type="number" min="1" max="16384"></label><label>H <input data-field="height" type="number" min="1" max="16384"></label></div>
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
function mount(root,api){
  const ui=document.createElement('div');ui.className='je-ve';ui.innerHTML=markup;root.replaceChildren(ui);
  const $=sel=>ui.querySelector(sel), field=k=>$('[data-field="'+k+'"]'),cmd=k=>$('[data-c="'+k+'"]');
  const svg=$('.ve-board svg'), art=svgNode('g'), overlay=svgNode('g');
  svg.append(art,overlay);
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
  function outline(){
    overlay.replaceChildren();
    if(!node())return;
    const b=bounds(node()), scale=svg.getScreenCTM()?.a;
    if(!scale)return;
    overlay.append(svgNode('rect',{x:b.x,y:b.y,width:b.w,height:b.h,stroke:'#3853d9','stroke-width':1.5/scale,fill:'none','pointer-events':'none'}));
    if(b.w&&b.h){
      const handle=svgNode('circle',{cx:b.x+b.w,cy:b.y+b.h,r:7/scale,fill:'white',stroke:'#3853d9','stroke-width':2/scale,cursor:'nwse-resize'});
      handle.dataset.handle='1';overlay.append(handle);
    }
    for(const k of ['x','y','w','h']){
      field(k).value=round(b[k]);field(k).disabled=(k==='w'||k==='h')&&!b[k];
    }
  }
  function size(){
    const board=svg.parentElement, padding=2*parseFloat(getComputedStyle(board).paddingLeft);
    const [, ,w,h]=data.view;
    const ratio=Math.max(.0001,Math.min((board.clientWidth-padding)/w,(board.clientHeight-padding)/h));
    svg.style.width=w*ratio+'px';svg.style.height=h*ratio+'px';outline();
  }
  function sidebar(){
    const l=layer(),a=l?.attrs||defaults,text=l?.type==='text';
    $('.ve-title').textContent=l?l.type[0].toUpperCase()+l.type.slice(1):tool==='Select'?'Vector canvas':tool;
    $('.ve-hint').textContent=l?'Drag to move. Shift constrains resize.':tool==='Select'?'Select artwork to edit, or draw a new shape.':tool==='Text'?'Tap the canvas to place text.':'Drag on the canvas to draw.';
    field('text').hidden=!text;field('text').value=l?.text||'';
    field('font-size').parentElement.hidden=!text&&tool!=='Text';
    field('font-size').value=a['font-size']??16;
    field('fill').value=hex(a.fill);field('clear').checked=a.fill==='none';
    field('stroke').value=hex(a.stroke==='none'||!a.stroke?defaults.stroke:a.stroke);
    field('stroke-width').value=(!a.stroke||a.stroke==='none')?0:a['stroke-width']??1;
    field('opacity').value=Math.round((a.opacity??1)*100);$('output').textContent=field('opacity').value+'%';
    field('width').value=data.view[2];field('height').value=data.view[3];
    $('.ve-object').hidden=!l;
    cmd('up').disabled=!l||selected===data.layers.length-1;cmd('down').disabled=selected<1;
    cmd('undo').disabled=!history.length;cmd('redo').disabled=!redo.length;
    const list=$('.ve-list');list.replaceChildren();
    data.layers.forEach((item,i)=>{
      const b=document.createElement('button'),swatch=document.createElement('i');
      b.dataset.index=i;b.setAttribute('aria-current',String(i===selected));
      swatch.style.backgroundColor=item.attrs.fill==='none'?item.attrs.stroke:item.attrs.fill||'black';
      b.append(swatch,document.createTextNode(item.text||item.type+' '+(i+1)));list.prepend(b);
    });
    ui.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));
    svg.style.cursor=tool==='Select'?'default':tool==='Text'?'text':'crosshair';
  }
  function render(){
    svg.setAttribute('viewBox',data.view.join(' '));art.replaceChildren();
    data.layers.forEach((l,i)=>{
      const n=svgNode(l.type,l.attrs,l.text);n.dataset.index=i;art.append(n);
    });
    sidebar();size();
  }
  function select(i,name='Select'){
    selected=i;tool=name;sidebar();outline();
  }
  function apply(patch){
    okay(!drag,'Finish drawing first.');
    const i=patch?.index??selected;
    okay(Number.isInteger(i)&&data.layers[i],'Select a layer first.');
    edit(()=>{
      selected=i;tool='Select';
      const l=layer();
      if(patch.attrs)l.attrs={...l.attrs,...patch.attrs};
      if(patch.text!==undefined){okay(l.type==='text','Select a text layer.');l.text=patch.text}
    });
  }
  function change(k,v){
    if(k==='width'||k==='height'){edit(()=>data.view[k==='width'?2:3]=+v);return}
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
    else{Object.assign(defaults,attrs('rect',a));sidebar()}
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
      if(from.length){to.push(snapshot());restore(from.pop())}
      return;
    }
    if(c==='svg'||c==='png'){download(c==='png').catch(e=>api.status(e.message));return}
    if(c==='blank'){edit(()=>{data.layers=[];selected=-1;tool='Select'});return}
    if(!layer())return;
    edit(()=>{
      if(c==='del'){data.layers.splice(selected,1);selected=-1}
      else if(c==='copy'){
        const l=structuredClone(layer());
        transform(l.attrs,new DOMMatrix().translate(16,16).multiply(baseMatrix(node())));
        data.layers.splice(++selected,0,l);
      }else if(c==='up'||c==='down'){
        const to=selected+(c==='up'?1:-1);
        if(data.layers[to]){data.layers.splice(to,0,data.layers.splice(selected,1)[0]);selected=to}
      }else if(c==='rotate'||c==='flip'){
        const b=bounds(node()),x=b.x+b.w/2,y=b.y+b.h/2;
        const t=new DOMMatrix().translate(x,y);
        if(c==='rotate')t.rotateSelf(15);else t.scaleSelf(-1,1);
        transform(layer().attrs,t.translate(-x,-y).multiply(baseMatrix(node())));
      }
    });
  }
  const guard=fn=>e=>{try{fn(e)}catch(err){if(drag)cancel();api.status(err.message)}};
  ui.onclick=guard(e=>{
    const b=e.target.closest('button');if(!b||drag)return;
    if(b.dataset.tool)select(-1,b.dataset.tool);
    else if(b.dataset.color)change('fill',b.dataset.color);
    else if(b.dataset.index!==undefined){select(+b.dataset.index);$('.ve-side').scrollTop=0;svg.focus({preventScroll:true})}
    else command(b.dataset.c);
  });
  ui.oninput=e=>{if(e.target===field('opacity'))$('output').textContent=e.target.value+'%'};
  ui.onchange=guard(e=>{
    const el=e.target;
    if(!el.dataset.field||drag)return;
    if(!el.checkValidity()||(el.type==='number'&&!el.value)){sidebar();outline();return}
    change(el.dataset.field,el.type==='checkbox'?el.checked:el.value);
  });
  const point=e=>{
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return {x:round(p.x),y:round(p.y)};
  };
  function cancel(){
    if(!drag)return;
    const old=drag.old;drag=null;restore(old);
  }
  svg.onpointerdown=guard(e=>{
    if(drag||e.button!==0)return;
    e.preventDefault();svg.focus({preventScroll:true});
    const start=point(e),old=snapshot(),{x,y}=start;
    if(tool==='Select'){
      const handle=e.target.dataset.handle;
      if(!handle)select(e.target.dataset.index===undefined?-1:+e.target.dataset.index);
      if(!layer())return;
      drag={start,old,id:e.pointerId,kind:handle?'resize':'move',base:baseMatrix(node()),b:bounds(node())};
    }else{
      const a={...defaults};
      if(tool==='Text'){
        if(a.fill==='none')a.fill=palette[0];
        edit(()=>{
          selected=data.layers.push({type:'text',attrs:{...a,x,y,'font-family':'Arial, sans-serif'},text:'Text'})-1;
          tool='Select';
        });
        $('.ve-side').scrollTop=0;field('text').focus();field('text').select();return;
      }
      delete a['font-size'];
      if(tool==='Line'||tool==='Pencil'){
        a.fill='none';a['stroke-width']=+a['stroke-width']||5;a['stroke-linecap']='round';a['stroke-linejoin']='round';
      }else if(a.fill==='none'&&!+a['stroke-width'])a['stroke-width']=3;
      okay(data.layers.length<1500,'Layer limit reached.');
      const type=tool==='Pencil'?'path':tool.toLowerCase();
      if(type==='path')a.d='M'+x+' '+y;
      drag={start,old,id:e.pointerId,kind:type};
      selected=data.layers.push({type,attrs:a})-1;
      const n=svgNode(type,a);n.dataset.index=selected;art.append(n);
    }
    svg.setPointerCapture(e.pointerId);
  });
  svg.onpointermove=guard(e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {start:s,kind:k,base,b}=drag,{x,y}=point(e),dx=x-s.x,dy=y-s.y;
    const a=layer().attrs;
    if(!drag.moved&&Math.hypot(dx,dy)*svg.getScreenCTM().a<2)return;
    drag.moved=true;
    if(k==='move')transform(a,new DOMMatrix().translate(dx,dy).multiply(base));
    if(k==='resize'){
      const sx=Math.max(.01,1+dx/b.w),sy=Math.max(.01,1+dy/b.h);
      transform(a,new DOMMatrix().translate(b.x,b.y).scale(sx,e.shiftKey?sx:sy).translate(-b.x,-b.y).multiply(base));
    }
    if(k==='rect')Object.assign(a,{x:Math.min(s.x,x),y:Math.min(s.y,y),width:Math.abs(dx),height:Math.abs(dy)});
    if(k==='ellipse')Object.assign(a,{cx:(x+s.x)/2,cy:(y+s.y)/2,rx:Math.abs(dx)/2,ry:Math.abs(dy)/2});
    if(k==='line')Object.assign(a,{x1:s.x,y1:s.y,x2:x,y2:y});
    if(k==='path'&&a.d.length<199950)a.d+=' L'+x+' '+y;
    for(const [key,v] of Object.entries(a))node().setAttribute(key,v);
    outline();
  });
  svg.onpointerup=guard(e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved){
      if(!drag.base){api.status('Drag on the artboard to draw.');const name=tool;cancel();select(-1,name)}
      else drag=null;
      return;
    }
    data=validateVector(data);remember(drag.old);drag=null;tool='Select';render();
    $('.ve-side').scrollTop=0;
  });
  svg.onpointercancel=svg.onlostpointercapture=e=>{if(drag?.id===e.pointerId)cancel()};
  ui.onkeydown=guard(e=>{
    if(e.target.tagName==='INPUT')return;
    const key=e.key.toUpperCase(),mod=e.ctrlKey||e.metaKey;
    if(key==='ESCAPE'){cancel();select(-1);return}
    if(drag)return;
    if(mod&&key==='Z'){e.preventDefault();command(e.shiftKey?'redo':'undo');return}
    if(mod&&key==='D'){e.preventDefault();command('copy');return}
    if(mod||e.altKey)return;
    const name=tools.find(t=>t[1]===key)?.[0];
    if(name){select(-1,name);return}
    if(!layer())return;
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
      cancel();edit(()=>{data=next;selected=-1;tool='Select'});
      api.status('SVG opened. '+data.layers.length+' editable layers.');
    },
    async save(){return validateVector(data)},
    async load(project){
      const next=validateVector(project);cancel();data=next;selected=-1;tool='Select';history.length=redo.length=0;render();
    },
    apply,
    destroy(){disposed=true;observer.disconnect();ui.remove()}
  };
}
export const vector={id:'vector',label:'Vector',formats:'SVG (basic shapes, paths and text, up to 3 MB)',mount};
