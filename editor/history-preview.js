// SPDX-License-Identifier: MIT
// Render only the saved document. Never switch the live editor, seek its
// video, or ask a linked card to refresh from today's source.
import {readArtboards} from './artboards.js?v=studio-context-1';
import {visibleArtwork} from './folders.js?v=studio-fonts-1';
import {fontCSS,fontId} from './font-store.js?v=studio-fonts-1';
import {vectorElement,serializeVector,validateVector} from './vector.js?v=studio-edges-1';
import {deserializePhoto,compositePhoto,releasePhoto} from './photo.js?v=studio-touch-1';
import {board} from './board.js?v=studio-edges-1';
import {video} from './video.js?v=studio-touch-1';

const count=(n,word)=>n+' '+word+(n===1?'':'s');
const canvasURL=async canvas=>{
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Could not render a preview.');
  return URL.createObjectURL(blob);
};

function typefaces(layers,fonts){
  // Only the native SVG serializer and validated, data-only font rules
  // produce markup. No styles from this version enter document.fonts.
  const ids=new Set(layers.filter(l=>l.type==='text').map(l=>fontId(l.attrs)).filter(Boolean));
  const parts=fonts.filter(f=>ids.has(f.id));
  if(new Set(parts.map(p=>p.id)).size!==ids.size)throw Error('A saved font is missing.');
  return fontCSS(parts);
}
function svgURL(doc,fonts){
  const source=serializeVector(doc,typefaces(doc.layers,fonts));
  return URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));
}

async function vectorPreview(data){
  const {state,doc}=readArtboards(data,validateVector);
  const rows=state.rows,fonts=data.fonts||[];
  if(!Array.isArray(fonts)||fonts.length>2048)throw Error('Invalid font list.');
  if(!state.all||rows.length===1){
    const visible=visibleArtwork(doc),i=rows.findIndex(row=>row.id===state.active);
    const label=state.explicit?rows[i].name:'Vector';
    const suffix=rows.length>1?' · Artboard '+(i+1)+' of '+rows.length:'';
    if(!visible.layers.length)return {detail:label+' · No visible artwork'+suffix};
    const [,,w,h]=doc.view;
    return {url:svgURL(visible,fonts),detail:label+' · '+w+' × '+h+suffix};
  }

  // Nest vector artboards instead of baking Fit All into a fixed-size PNG.
  // Use one font set and separate gradient IDs for each local layer stack.
  const sheets=rows.map(r=>({...r,doc:visibleArtwork(r.doc||doc)}));
  const left=Math.min(...rows.map(r=>r.x)),top=Math.min(...rows.map(r=>r.y));
  const width=Math.max(...sheets.map(r=>r.x+r.doc.view[2]))-left;
  const height=Math.max(...sheets.map(r=>r.y+r.doc.view[3]))-top;
  const tag=(name,attrs={})=>{
    const element=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(attrs))element.setAttribute(k,v);
    return element;
  };
  const svg=tag('svg',{viewBox:[left,top,width,height].join(' '),width,height});
  const css=typefaces(sheets.flatMap(s=>s.doc.layers),fonts);
  if(css){
    const style=tag('style');style.textContent=css;svg.append(style);
  }
  svg.append(tag('rect',{x:left,y:top,width,height,fill:'#f3f4f7'}));
  for(const [i,{x,y,doc}] of sheets.entries()){
    const [,,w,h]=doc.view;
    const surface=vectorElement(doc,null,null,'board-'+i+'-');
    surface.setAttribute('x',x);surface.setAttribute('y',y);
    surface.setAttribute('overflow','hidden');
    svg.append(tag('rect',{x,y,width:w,height:h,fill:'white'}),surface);
  }
  const source=new XMLSerializer().serializeToString(svg);
  const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));
  return {url,detail:count(rows.length,'artboard')};
}

async function photoPreview(data){
  const doc=await deserializePhoto(data,()=>true);
  const canvas=document.createElement('canvas');
  try{
    const [w,h]=doc.s.turn%2?[doc.s.crop[3],doc.s.crop[2]]:doc.s.crop.slice(2);
    const detail=w+' × '+h+' · '+count(doc.layers.length,'layer');
    if(doc.base.blank&&doc.layers.length===1)return {detail:'Blank canvas · '+detail};
    const k=Math.min(1,1600/Math.max(w,h));
    compositePhoto(doc,canvas,Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)));
    return {url:await canvasURL(canvas),detail};
  }finally{
    releasePhoto(doc);
    for(const l of doc.layers){
      const image=l.asset?.image;
      if(image instanceof HTMLCanvasElement)image.width=image.height=0;
    }
    canvas.width=canvas.height=0;
  }
}

// Use the same board export and trim-aware video decoder as the editor.
// These detached panels are never resumed and have no live source hooks.
async function mediaPreview(mod,data){
  const root=document.createElement('section');
  root.hidden=root.inert=true;
  let image;
  const panel=mod.mount(root,{status(){},download(blob){image=blob}});
  try{
    if(mod===board){
      if(!data?.cards?.length)return {detail:'No cards on this Idea Board.'};
      await panel.load(data);
      await panel.exportPNG();
      const links=data.cards.filter(c=>c.linked).length;
      return {url:URL.createObjectURL(image),detail:count(data.cards.length,'card')+' · '+links+' linked'};
    }
    const first=data?.clips?.[0];
    if(!first)return {detail:'No clips in this sequence.'};
    await panel.load({version:1,media:[data.media[first.src]],clips:[{...first,src:0}]});
    const url=await panel.boardPreview(panel.boardList()[0].id);
    return {url,detail:count(data.clips.length,'clip')+' · Midpoint of the first clip'};
  }finally{panel.destroy()}
}

// The caller owns the returned object URL until the preview is replaced.
export async function previewProject(project,mode){
  const modes=project.modes;
  switch(mode){
    case 'vector': return vectorPreview(modes.vector);
    case 'photo': return photoPreview(modes.photo);
    case 'board': return mediaPreview(board,modes.board);
    case 'video': return mediaPreview(video,modes.video);
    default: throw Error('Unknown preview tab.');
  }
}
