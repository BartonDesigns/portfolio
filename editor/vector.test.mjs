// MIT. Run from this file's folder with node --test vector.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('./vector.js',import.meta.url),'utf8');
const sourceWithHelpers=source.replace(/^export /gm,'')+'\nObject.assign(globalThis,{validateVector,pathModel,pointPatch,snapAxis,stretch,sample,serialize});';
const ctx={};
vm.runInNewContext(sourceWithHelpers,ctx);
const {validateVector,pathModel,pointPatch,snapAxis,stretch,sample,serialize}=ctx;
const path=d=>pathModel({type:'path',attrs:{d}});
const json=value=>JSON.parse(JSON.stringify(value));
test('project round-trip, hidden/locked names, old sample retained',()=>{
  const data=sample();
  assert.equal(data.layers.length,9);
  assert.deepEqual(json(validateVector(data)),json(data));
  Object.assign(data.layers[2],{name:'Sky',hidden:true,locked:true});
  assert.deepEqual(json(validateVector(json(data))),json(data));
  for(const invalid of [{name:'x'.repeat(101)},{locked:'false'},{hidden:1}]){
    const bad=json(data); Object.assign(bad.layers[0],invalid);
    assert.throws(()=>validateVector(bad));
  }
});
test('serialization excludes hidden artwork and never emits editor metadata',()=>{
  const saved=sample();
  Object.assign(saved.layers[0],{name:'Private layer',hidden:true});
  saved.layers[1].locked=true;
  // Capture the serializer's DOM input. Real browser SVG and PNG covered by the browser fixture.
  ctx.document={createElementNS:(_,tag)=>({tag,attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v},append(n){this.children.push(n)}})};
  ctx.XMLSerializer=class {serializeToString(art){return JSON.stringify(art)}};
  const svg=JSON.parse(serialize(saved));
  assert.equal(svg.children.length,8);
  assert.equal(svg.children[0].tag,'circle');
  assert.doesNotMatch(JSON.stringify(svg),/Private layer|locked|hidden/);
});
test('paths normalize relative, implicit, close and smooth controls',()=>{
  const m=path('m1 2 4 6 h2 v3 q1 2 4 5 t9 10 c2 2 4 5 7 8 s1 2 3 4z l1 2');
  assert.equal(pointPatch(m,1,0,5,8).d,'M1 2 L5 8 L7 8 L7 11 Q8 13 11 16 Q14 19 20 26 C22 28 24 31 27 34 C30 37 28 36 30 38 Z L2 4');
  assert.equal(pointPatch(path('M0 0 C1 2 3 4 5 6'),1,2,8,7).d,'M0 0 C1 2 8 7 5 6');
  assert.equal(pointPatch(pathModel({type:'polygon',attrs:{points:'1,2 3,4 5,6'}}),1,0,-3,11).points,'1,2 -3,11 5,6');
  assert.equal(pointPatch(path('M1e-3,-1 L2.0-1.2'),1,0,1.1,4).d,'M0.001 -1 L1.1 4');
});
test('unhandled arcs, large paths and incomplete coordinates never partially convert',()=>{
  for(const d of ['M0 0 A5 5 45 0 1 3 4','M1 0 L1','M1 0 L1 3 V','M1 0z 1 3','M1 2'+'L4 2'.repeat(801)])assert.equal(path(d),null);
});
test('all eight handle directions keep their opposite side or corner stationary',()=>{
  const b={x:20,y:30,w:100,h:70};
  for(const h of ['n','ne','e','se','s','sw','w','nw']){
    const t=stretch(b,h,20,14,false);
    assert.equal(t.sx,h.includes('w')?.8:h.includes('e')?1.2:1);
    assert.equal(t.sy,h.includes('n')?.8:h.includes('s')?1.2:1);
    assert.equal(t.x,h.includes('w')?120:h.includes('e')?20:70);
    assert.equal(t.y,h.includes('n')?100:h.includes('s')?30:65);
    const fixed=stretch(b,h,20,14,true);assert.equal(fixed.sx,fixed.sy);
  }
  assert.equal(stretch(b,'e',-555,0,false).sx,.01);
});
test('nearest snap wins, tolerance excludes distant guides, source guardrails unchanged',()=>{
  assert.deepEqual(json(snapAxis(20,100,33,[101,102,155],5)),{delta:32,guide:102});
  assert.deepEqual(json(snapAxis(20,100,33,[0,60],5)),{delta:33,guide:null});
  const data=sample();
  for(const bad of [{onload:'x'},{fill:'url(https://example.org)'},{transform:'url(x)'},{style:'opacity:0'},{href:'javascript:foo'}]){
    const project=json(data);Object.assign(project.layers[0].attrs,bad);
    assert.throws(()=>validateVector(project));
  }
});
