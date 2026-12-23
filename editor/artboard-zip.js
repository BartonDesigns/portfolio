// SPDX-License-Identifier: MIT
// Classic ZIP, stored entries. Only a slice of each image is read into JS.
const crcTable=Uint32Array.from({length:256},(_,value)=>{
  for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0);
  return value;
});
async function checksum(blob){
  let crc=0xffffffff;
  const chunk=1024*1024;
  for(let start=0;start<blob.size;start+=chunk){
    const bytes=new Uint8Array(await blob.slice(start,start+chunk).arrayBuffer());
    for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i])&255];
  }
  return (crc^0xffffffff)>>>0;
}

const encoder=new TextEncoder();
function filename(name){
  if(typeof name!=='string'||!/[.](svg|png)$/i.test(name))throw Error('Choose SVG or PNG files.');
  const ext=name.slice(-4);
  let stem=name.slice(0,-4).normalize('NFC')
    .replace(/[\\/<>:"|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'_')
    .replace(/^[.\s]+|[.\s]+$/g,'')||'Artboard';
  if(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem))stem='_'+stem;
  // Keep the ordinal and extension, even for long multibyte board names.
  const chars=Array.from(stem).slice(0,251);
  while(encoder.encode(chars.join('')).length>251)chars.pop();
  return chars.join('')+ext;
}

export async function artboardZip(files){
  if(!Array.isArray(files)||!files.length||files.length>64)throw Error('Export 1 to 64 artboards.');
  const names=new Set();
  let total=22;
  const entries=files.map(({name,blob})=>{
    if(!(blob instanceof Blob))throw Error('Missing artboard image.');
    const safe=filename(name),key=safe.toLowerCase(),path=encoder.encode(safe);
    if(names.has(key))throw Error('Use unique artboard filenames.');
    names.add(key);
    total+=30+46+2*path.length+blob.size;
    if(total>320*1024*1024)throw Error('Export fewer or smaller artboards. The ZIP limit is 320 MiB.');
    return {path,blob};
  });

  const now=new Date(),parts=[],directory=[];
  let offset=0;
  for(const {path,blob} of entries){
    const local=new DataView(new ArrayBuffer(30)),central=new DataView(new ArrayBuffer(46));
    local.setUint32(0,0x04034b50,true);
    local.setUint16(4,20,true);
    local.setUint16(6,0x0800,true); // UTF-8, compression method 0 (store).
    local.setUint16(10,(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1),true);
    local.setUint16(12,((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate(),true);
    local.setUint32(14,await checksum(blob),true);
    local.setUint32(18,blob.size,true);
    local.setUint32(22,blob.size,true);
    local.setUint16(26,path.length,true);
    parts.push(local,path,blob);

    central.setUint32(0,0x02014b50,true);
    central.setUint16(4,20,true);
    new Uint8Array(central.buffer,6,24).set(new Uint8Array(local.buffer,4,24));
    central.setUint32(42,offset,true);
    directory.push(central,path);
    offset+=local.byteLength+path.length+blob.size;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,entries.length,true);
  end.setUint16(10,entries.length,true);
  end.setUint32(12,total-offset-end.byteLength,true);
  end.setUint32(16,offset,true);
  return new Blob([...parts,...directory,end],{type:'application/zip'});
}
