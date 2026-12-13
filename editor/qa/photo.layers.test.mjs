// SPDX-License-Identifier: MIT
// node --test photo.layers.test.mjs [or run beside editor/photo.js]
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
const path=['./photo.js','../photo.js','../dist/photo.js','../editor/photo.js'].map(x=>new URL(x,import.meta.url)).find(x=>fs.existsSync(x));
const file=fs.readFileSync(path,'utf8');
const {initial,checkLayer,checkStack,processLayer,composite,instance,serialize,deserialize,fresh,looks,transform}=await import('data:text/javascript;base64,'+Buffer.from(file+';export {initial,checkLayer,checkStack,processLayer,composite,instance,serialize,deserialize,fresh,looks,transform}').toString('base64'));
const fake=(w=64,h=32,original=null)=>({original,image:{width:w,height:h}});
const base=fake(), raster=instance(base,'Original'), adj=instance(null,'Adjustment');
test('manual edits are copies: save shares one encoded original per distinct asset and never embeds bitmaps',()=>{
 const doc=fresh(base,'test'), top=fake(24,24,'data:image/png;base64,AA==');
 doc.layers.push({...instance(top,'Overlay'),angle:45,x:13,opacity:68,filter:'film'},{...instance(top,'Overlay copy'),blend:'screen'},adj);doc.index=3;
 const saved=serialize(doc);
 assert.deepEqual(saved.layers.map(l=>l.source),[0,1,1,null]);
 assert.deepEqual(saved.sources,[top.original]);
 assert.equal(saved.layers[1].filter,'film');assert.equal(saved.index,3);
 assert.ok(!JSON.stringify(saved).includes('"asset"'));
 saved.layers[1].opacity=0;saved.state.crop[0]=9;assert.equal(doc.layers[1].opacity,68);assert.equal(doc.s.crop[0],0);
});
test('layer limits protect source and document integrity',async()=>{
 for(const patch of [{x:129},{scale:Infinity},{opacity:-1},{visible:0},{angle:181},{strength:101},{filter:'constructor'},{blend:'plus-lighter'},{label:''},{tint:-101}])assert.throws(()=>checkLayer({...raster,...patch},base,64,32));
 assert.throws(()=>checkLayer({...adj,x:3},null,64,32));
 assert.throws(()=>checkLayer({...adj,blend:'screen'},null,64,32));
 assert.throws(()=>checkStack(Array(25).fill(raster)));
 assert.throws(()=>checkStack([instance(fake(5000,4500),'a'),instance(fake(5000,4500),'b')]));
 assert.doesNotThrow(()=>checkStack(Array(24).fill(instance(fake(5000,4500),'same'))));
 const valid=serialize(fresh(base,'test'));
 for(const patch of [{index:1},{layers:[]},{sources:['https://example.org']},{layers:[{...valid.layers[0],source:null}]}])await assert.rejects(()=>deserialize({...valid,...patch},()=>true));
});
test('adjustments preserve alpha, interpolate opacity in RGB, and filter strength remains separate',()=>{
 const data=Uint8ClampedArray.from([10,20,30,49,255,20,210,220]);
 const ctx={getImageData(){return {data}},putImageData(){}};
 processLayer(ctx,{...adj,filter:'invert',opacity:50},2,1);
 assert.deepEqual([...data],[128,128,128,49,128,128,128,220]);
 for(const filter of Object.keys(looks)){
   const prior=data.slice();processLayer(ctx,{...adj,filter,strength:0},2,1);assert.deepEqual(data,prior);
   processLayer(ctx,{...adj,filter},2,1);assert.equal(data[3],49);assert.equal(data[7],220);
 }
});
test('composite paints visible rasters bottom-up with their own modes and transforms; hidden sources skipped',()=>{
 const doc=fresh(base,'Original'),src=fake(20,20),captures=[];
 doc.layers.push({...instance(fake(),'hidden'),visible:false},{...instance(src,'Top'),blend:'screen',opacity:27,angle:30,scale:80});
 const ctx={save(){},restore(){},scale(){},rotate(){},translate(){},drawImage(img){captures.push([img,this.globalAlpha,this.globalCompositeOperation])}};
 const out={getContext(){return ctx}};composite(doc,out,64,32);
 assert.deepEqual(captures,[[base.image,1,'source-over'],[src.image,.27,'screen']]);
});
test('re-open saved stack and legacy photo after actual validation; unknown filters refused',async()=>{
 const original='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a1cAAAAASUVORK5CYII=';
 // Browser fixture separately exercises real image decoding. Here the mocked
 // reader supplies known dimensions to test the real deserialization path.
 globalThis.Image=class {set src(v){this.naturalWidth=64;this.naturalHeight=32;this.onload()}};
 globalThis.document={createElement(){return {getContext(){return {drawImage(){}}}}}};
 const src=fake(64,32,original);
 const doc=fresh(src,'Sample',{...initial(64,32),exposure:1.5});
 doc.layers.push({...adj,filter:'film',opacity:73});doc.index=1;
 const data=serialize(doc),round=await deserialize(JSON.parse(JSON.stringify(data)),()=>true);
 assert.deepEqual(serialize(round),data);
 const {layers,index,sources,...legacy}=data;
 const old=await deserialize(legacy,()=>true);
 assert.equal(old.layers[0].exposure,1.5);assert.equal(old.layers.length,1);
 data.layers[0].filter='not-a-filter';
 await assert.rejects(()=>deserialize(data,()=>true));
 delete globalThis.Image;delete globalThis.document;
});

