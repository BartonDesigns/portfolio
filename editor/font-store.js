// SPDX-License-Identifier: MIT
import {readFontInfo} from './font-info.js?v=studio-fonts-1';

const ALL='U+0-10FFFF', MB=1024*1024;
const familyPattern=/^[\p{L}\p{M}\p{N} -]{1,96}$/u;
const idPattern=/^JSF[GL][0-9a-f]{16}$/;
const mimePattern=/^data:font\/(woff2?|ttf|otf);base64,[A-Za-z0-9+/]+={0,2}$/;
const weightOK=w=>Number.isInteger(w)&&w>=1&&w<=1000;
function check(test,message='Invalid embedded font.'){
  if(!test)throw Error(message);
}
function idFor(source){
  const bytes=crypto.getRandomValues(new Uint8Array(8));
  return 'JSF'+source+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
export function fontId(attrs){
  const id=attrs['font-family']?.split(',')[0];
  return idPattern.test(id)?id:null;
}
export function fontAttrs(face,weight=face.weight){
  return {'font-family':face.id?face.id+', "'+face.family+'", sans-serif':face.stack,
    'font-weight':String(weight),'font-style':face.style};
}
function unicodeIntervals(range){
  check(typeof range==='string'&&range.length<=32768);
  return range.split(',').map(pair=>{
    const m=/^U\+([\da-f]{1,6})(?:-([\da-f]{1,6}))?$/i.exec(pair.trim());
    check(m);
    const start=parseInt(m[1],16),end=m[2]?parseInt(m[2],16):start;
    check(start<=end&&end<=0x10ffff);
    return [start,end];
  });
}
const points=text=>new Set(Array.from(text,c=>c.codePointAt(0)));
function intersects(codes,intervals){
  for(const [lo,hi] of intervals)for(const cp of codes)if(cp>=lo&&cp<=hi)return true;
  return false;
}
function clean(part){
  const {id,family,style,weight,range,unicode,url}=part||{};
  check(typeof id==='string'&&idPattern.test(id)&&typeof family==='string'&&familyPattern.test(family));
  check(['normal','italic'].includes(style)&&weightOK(weight));
  if(range!=null)check(Array.isArray(range)&&range.length===2&&range.every(weightOK)&&range[0]<=weight&&range[1]>=weight);
  check(typeof url==='string'&&url.length<=45*MB&&mimePattern.test(url));
  unicodeIntervals(unicode);
  return {id,family,style,weight,...(range?{range:[...range]}:{}),unicode,url};
}

// Only our generated, data-only font rules are accepted on SVG reimport.
// Never apply a stylesheet from a user file or interpolate arbitrary CSS.
export function fontCSS(parts){
  return parts.map(clean).map(p=>
    '/*'+p.family+'*/@font-face{font-family:'+p.id+';font-style:'+p.style+';font-weight:'+
    (p.range?.join(' ')||p.weight)+';unicode-range:'+p.unicode+';src:url('+p.url+')}'
  ).join('\n');
}
export function parseFontCSS(css){
  const rows=css.split('\n',2049);
  check(rows.length<=2048);
  return rows.map(row=>{
    const m=/^\/\*([^*]+)\*\/@font-face\{font-family:([^;]+);font-style:([^;]+);font-weight:(\d+)(?: (\d+))?;unicode-range:([^;]+);src:url\(([^)]+)\)\}$/.exec(row);
    check(m);
    const [,family,id,style,lo,hi,unicode,url]=m;
    return clean({family,id,style,weight:+lo,range:hi?[+lo,+hi]:null,unicode,url});
  });
}
function asURL(buffer){
  const tag=String.fromCharCode(...new Uint8Array(buffer,0,4));
  const type=({wOF2:'woff2',wOFF:'woff',OTTO:'otf'})[tag]||'ttf';
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('Unable to read this font.'));
    reader.onload=()=>resolve(reader.result);
    reader.readAsDataURL(new Blob([buffer],{type:'font/'+type}));
  });
}
async function fetchFont(url){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(20000)});
  check(r.ok,'Google Fonts could not find this style. Try another font or import a font file.');
  return r;
}
export function googleRules(css){
  const result=[];
  for(const [,rule] of css.matchAll(/@font-face\s*\{([^}]+)\}/gi)){
    const src=rule.match(/url\(\s*["']?(https:\/\/fonts\.gstatic\.com\/[^\s"')]+)["']?\s*\)/i)?.[1];
    if(!src||new URL(src).origin!=='https://fonts.gstatic.com')continue;
    const unicode=rule.match(/unicode-range\s*:\s*([^;}]+)/i)?.[1].trim()||ALL;
    result.push({src,unicode,intervals:unicodeIntervals(unicode)});
  }
  check(result.length,'Google returned no usable font files.');
  return result;
}
async function googleIndex(face){
  const family=encodeURIComponent(face.family).replaceAll('%20','+');
  const axis=face.style==='italic'?':ital,wght@1,':':wght@';
  const r=await fetchFont('https://fonts.googleapis.com/css2?family='+family+axis+face.weight+'&display=swap');
  return googleRules(await r.text());
}
function byFont(layers){
  const texts=new Map();
  for(const l of layers){
    const id=l.type==='text'&&fontId(l.attrs);
    if(id)texts.set(id,(texts.get(id)||'')+l.text);
  }
  return texts;
}

// Each staged project has its own live CSS namespace. Undo stores only IDs.
export class FontStore {
  scope=idFor('L');
  faces=new Map();
  bytes=0;
  closed=false;
  cssName(face){return this.scope+face.id}
  async add(part){
    check(!this.closed&&this.bytes+part.url.length<=96*MB,'Font library is full. Save and reopen the project to release unused fonts.');
    const existing=this.faces.get(part.id);
    if(existing){
      check(existing.family===part.family&&existing.style===part.style&&
        JSON.stringify(existing.range)===JSON.stringify(part.range)&&(existing.range||existing.weight===part.weight));
      const match=existing.parts.find(p=>p.unicode===part.unicode);
      if(match){check(match.url===part.url,'Font name conflict. Open this artwork in a new tab.');return existing}
    }
    const data=atob(part.url.slice(part.url.indexOf(',')+1)),bytes=new Uint8Array(data.length);
    for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
    const font=new FontFace(this.cssName(part),bytes,{weight:part.range?.join(' ')||String(part.weight),style:part.style,unicodeRange:part.unicode});
    await font.load();
    check(!this.closed,'The project was closed.');
    const {unicode,url,...meta}=part;
    const face=existing||{...meta,parts:[],loaded:[],seen:new Set()};
    document.fonts.add(font);
    face.loaded.push(font);face.parts.push(part);
    this.faces.set(part.id,face);
    this.bytes+=url.length;
    return face;
  }
  async importLocal(file){
    check(/\.(otf|ttf|woff2?)$/i.test(file.name)&&file.size>=12&&file.size<=32*MB,'Choose a TTF, OTF, WOFF or WOFF2 file up to 32 MB.');
    const bytes=await file.arrayBuffer();
    const info=await readFontInfo(bytes,file.name),url=await asURL(bytes);
    for(const face of this.faces.values())if(face.id.startsWith('JSFL')&&face.parts[0].url===url)return face;
    try{return await this.add(clean({...info,id:idFor('L'),unicode:ALL,url}))}
    catch(err){throw Error('Cannot open '+file.name.slice(0,96)+'. '+(err.name==='SyntaxError'?'Check the font file.':err.message))}
  }
  async google(family,weight,style,text){
    check(familyPattern.test(family)&&weightOK(weight)&&['italic','normal'].includes(style));
    let face=[...this.faces.values()].find(f=>f.id.startsWith('JSFG')&&f.family===family&&f.weight===weight&&f.style===style);
    if(!face){
      face={family,weight,style,id:idFor('G'),parts:[],loaded:[],seen:new Set()};
      this.faces.set(face.id,face);
    }
    await this.ensure(face,text||'Aa');
    return face;
  }
  async ensure(face,text){
    if(!face.id.startsWith('JSFG'))return;
    // Serialize requests for this face. New scripts typed while a request is in
    // flight get a second coverage check, without transmitting project text.
    if(face.pending)await face.pending;
    const codes=points(text);
    for(const cp of codes)if(face.seen.has(cp))codes.delete(cp);
    // Existing subsets remain editable offline, even for letters that were
    // absent from the saved text. Fetch an index only for new scripts.
    if(!face.index&&codes.size){
      for(const part of face.parts){
        const intervals=unicodeIntervals(part.unicode);
        for(const cp of codes)if(intervals.some(([lo,hi])=>cp>=lo&&cp<=hi)){
          codes.delete(cp);face.seen.add(cp);
        }
      }
    }
    if(face.parts.length&&(!codes.size||face.parts.some(p=>p.unicode===ALL)))return;
    if(face.pending)return this.ensure(face,text);
    const load=async()=>{
      face.index??=await googleIndex(face);
      const needed=face.index.filter(p=>intersects(codes,p.intervals));
      if(!needed.length&&!face.parts.length)needed.push(face.index.at(-1));
      for(const rule of needed){
        if(face.parts.some(p=>p.unicode===rule.unicode))continue;
        const response=await fetchFont(rule.src);
        const bytes=await response.arrayBuffer();
        check(bytes.byteLength>0&&bytes.byteLength<=32*MB);
        const {id,family,weight,style}=face;
        await this.add(clean({id,family,weight,style,unicode:rule.unicode,url:await asURL(bytes)}));
      }
      for(const cp of codes)face.seen.add(cp);
    };
    face.pending=load();
    try{await face.pending}
    catch(err){
      if(err instanceof TypeError||err.name==='TimeoutError')throw Error('Couldn’t reach Google Fonts. Check your connection or import a font file.');
      throw err;
    }finally{delete face.pending}
  }
  async restore(parts,layers){
    const text=byFont(layers);
    check(Array.isArray(parts)&&parts.length<=2048,'Invalid embedded font list.');
    const included=new Set();
    for(const part of parts){
      check(text.has(part?.id),'Unexpected embedded font.');
      await this.add(clean(part));
      included.add(part.id);
    }
    for(const [id,content] of text){
      check(included.has(id),'This artwork is missing a font file.');
      if(id.startsWith('JSFG'))this.faces.get(id).seen=points(content);
    }
  }
  async collect(layers){
    const result=[];
    for(const [id,text] of byFont(layers)){
      const face=this.faces.get(id);
      check(face,'This artwork is missing a font file.');
      await this.ensure(face,text);
      const codes=points(text),parts=face.parts.filter(p=>p.unicode===ALL||intersects(codes,unicodeIntervals(p.unicode)));
      result.push(...(parts.length?parts:face.parts.slice(0,1)));
    }
    check(result.length<=2048,'Too many embedded font subsets.');
    return structuredClone(result);
  }
  remove(id){
    const face=this.faces.get(id);
    if(!face)return;
    for(const font of face.loaded)document.fonts.delete(font);
    for(const p of face.parts)this.bytes-=p.url.length;
    this.faces.delete(id);
  }
  destroy(){
    this.closed=true;
    for(const id of this.faces.keys())this.remove(id);
  }
}
