// SPDX-License-Identifier: MIT
// Best-effort labels for local fonts. The browser's FontFace loader validates the file.
const weights = {thin:100,extralight:200,ultralight:200,light:300,regular:400,normal:400,
  medium:500,semibold:600,demibold:600,bold:700,extrabold:800,ultrabold:800,black:900,heavy:900};
const label = s => s.replace(/[^\p{L}\p{M}\p{N} -]+/gu,' ').replace(/ +/g,' ').trim().slice(0,96);
function fromFilename(filename) {
  const stem = filename.slice(0,512).replace(/\.(?:otf|ttf|woff2?)$/i,'').replace(/[_. -]+/g,' ').trim();
  const suffix = stem.match(/ (?:([1-9]00) ?)?(?:((?:(?:extra|ultra|semi|demi) ?)?(?:light|bold)|regular|thin|medium|black|heavy) ?)?(italic|oblique|normal)?$/i);
  const family = label(stem.slice(0,suffix?.index)) || label(stem) || 'Custom font';
  const weight = Number(suffix?.[1]) || weights[suffix?.[2]?.replace(' ','').toLowerCase()] || 400;
  return {family, weight, style:/^(italic|oblique)$/i.test(suffix?.[3]) ? 'italic' : 'normal'};
}

// WOFF1 stores each table separately, optionally compressed with zlib.
async function inflate(bytes, size) {
  // Feed small chunks so even a forged compressed table can't expand all at once.
  let pos = 0;
  const stream = new ReadableStream({pull(controller) {
    if (pos >= bytes.length) return controller.close();
    controller.enqueue(bytes.subarray(pos,pos+2048));
    pos += 2048;
  }});
  const reader = stream.pipeThrough(new DecompressionStream('deflate')).getReader();
  const out = new Uint8Array(size);
  let offset = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) return offset === size ? new DataView(out.buffer) : null;
    if (offset + value.length > size) { await reader.cancel(); return null; }
    out.set(value,offset);
    offset += value.length;
  }
}
function tag(view, i) {
  return String.fromCharCode(...new Uint8Array(view.buffer,view.byteOffset+i,4));
}
async function table(file, key, woff) {
  const count = file.getUint16(woff ? 12 : 4), start = woff ? 44 : 12, step = woff ? 20 : 16;
  if (count > 256 || start + count*step > file.byteLength) return;
  for (let p=start; p<start+count*step; p+=step) {
    if (tag(file,p) !== key) continue;
    const offset = file.getUint32(p+(woff ? 4 : 8)), size = file.getUint32(p+12);
    const packed = woff ? file.getUint32(p+8) : size;
    if (!packed || packed > size || size > 524288 || offset+packed > file.byteLength) return;
    if (packed === size) return new DataView(file.buffer,offset,size);
    return inflate(new Uint8Array(file.buffer,offset,packed),size);
  }
}
function familyName(names) {
  if (!names || names.byteLength < 6) return;
  const end = 6 + names.getUint16(2)*12, start = names.getUint16(4);
  if (end > start || start > names.byteLength) return;
  let best = 0, family;
  for (let p=6; p<end; p+=12) {
    const platform = names.getUint16(p), language = names.getUint16(p+4), id = names.getUint16(p+6);
    // Prefer WWS and typographic family to the legacy four-style family.
    if (![1,16,21].includes(id) || ![0,1,3].includes(platform)) continue;
    const score = id*10 + (platform !== 1 ? 3 : 0) + (language === 0x409 ? 2 : language === 0 ? 1 : 0);
    const size = names.getUint16(p+8), offset = start + names.getUint16(p+10);
    if (score <= best || size > 512 || offset+size > names.byteLength) continue;
    const bytes = new Uint8Array(names.buffer,names.byteOffset+offset,size);
    const text = label(new TextDecoder(platform === 1 ? 'macintosh' : 'utf-16be').decode(bytes));
    if (text) { best = score; family = text; }
  }
  return family;
}
function readAxis(info, axes) {
  if (!axes || axes.byteLength < 16) return;
  const start = axes.getUint16(4), count = axes.getUint16(8), step = axes.getUint16(10);
  if (count > 256 || step < 20 || start+count*step > axes.byteLength) return;
  for (let p=start; p<start+count*step; p+=step) {
    if (tag(axes,p) !== 'wght') continue;
    const [min,weight,max] = [4,8,12].map(i=>Math.round(axes.getInt32(p+i)/65536));
    if (1 <= min && min <= weight && weight <= max && max <= 1000 && min < max) {
      info.range = [min,max];
      info.weight = weight;
    }
    return;
  }
}
export async function readFontInfo(buffer, filename = '') {
  const info = fromFilename(filename);
  const file = new DataView(buffer);
  if (file.byteLength < 14) return info;
  const woff = tag(file,0) === 'wOFF';
  // WOFF2 has a shared Brotli stream, so use its filename.
  if (!woff && file.getUint32(0) !== 0x10000 && !['OTTO','true'].includes(tag(file,0))) return info;
  const get = key => table(file,key,woff).catch(()=>null);
  const os2 = await get('OS/2');
  if (os2?.byteLength >= 64) {
    const weight = os2.getUint16(4);
    if (weight >= 1 && weight <= 1000) info.weight = weight;
    info.style = os2.getUint16(62) & 0x201 ? 'italic' : 'normal';
  }
  info.family = familyName(await get('name')) || info.family;
  readAxis(info,await get('fvar'));
  return info;
}
export default readFontInfo;
