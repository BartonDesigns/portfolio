// SPDX-License-Identifier: MIT
// Render only the saved document. Never switch the live editor, seek its
// video, or ask a linked card to refresh from today's source.
import {readArtboards} from './artboards.js?v=studio-context-1';
import {visibleArtwork} from './folders.js?v=studio-fonts-1';
import {fontCSS,fontId} from './font-store.js?v=studio-fonts-1';
import {serializeVector,validateVector} from './vector.js?v=studio-history-1';
import {deserializePhoto,compositePhoto,releasePhoto} from './photo.js?v=studio-history-1';
import {board} from './board.js?v=studio-fonts-1';
import {video} from './video.js?v=studio-fonts-1';

const count=(n,word)=>n+' '+word+(n===1?'':'s');
const canvasURL=async canvas=>{
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Could not render a preview.');
  return URL.createObjectURL(blob);
};

function svgURL(doc,fonts,size){
  // Only the native SVG serializer and validated, data-only font rules
  // produce markup. No styles from this version enter document.fonts.
  const ids=new Set(doc.layers.filter(l=>l.type==='text').map(l=>fontId(l.attrs)).filter(Boolean));
  const parts=fonts.filter(f=>ids.has(f.id));
  if(new Set(parts.map(p=>p.id)).size!==ids.size)throw Error('A saved font is missing.');
  const source=serializeVector(doc,fontCSS(parts),size);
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

  // Compositing each sheet separately preserves cropping and keeps local
  // gradient IDs from colliding when an older version used Fit all.
  const sheets=rows.map(r=>({...r,doc:visibleArtwork(r.doc||doc)}));
  const left=Math.min(...rows.map(r=>r.x)),top=Math.min(...rows.map(r=>r.y));
  const width=Math.max(...sheets.map(r=>r.x+r.doc.view[2]))-left;
  const height=Math.max(...sheets.map(r=>r.y+r.doc.view[3]))-top;
  const k=2048/Math.max(width,height);
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(width*k);canvas.height=Math.ceil(height*k);
  try{
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#f3f4f7';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='white';
    for(const sheet of sheets){
      const {x,y,doc}=sheet,[,,w,h]=doc.view;
      const size=[Math.ceil(w*k),Math.ceil(h*k)];
      const img=new Image(),url=svgURL(doc,fonts,size);
      try{
        img.src=url;await img.decode();
        ctx.fillRect((x-left)*k,(y-top)*k,w*k,h*k);
        ctx.drawImage(img,(x-left)*k,(y-top)*k,w*k,h*k);
      }finally{URL.revokeObjectURL(url)}
    }
    return {url:await canvasURL(canvas),detail:count(rows.length,'artboard')};
  }finally{canvas.width=canvas.height=0}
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
