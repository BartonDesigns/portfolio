// SPDX-License-Identifier: MIT
// node --test editor/video.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('./video.js',import.meta.url),'utf8')
const {validateSequence,splitSequence,motionAt,upsertKey,trimEdge,locate}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const src=[{duration:8}]
const clip={src:0,in:0,out:6,volume:.5,speed:1}
const motion=[{time:1,zoom:1,x:0,y:0,opacity:0},{time:5,zoom:3,x:1,y:-1,opacity:1}]
const animated={...clip,motion}
const almost=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
test('v1 without motion is untouched',()=>{
  assert.deepEqual(validateSequence([clip],src),[clip])
  assert.deepEqual(motionAt(clip,1),{zoom:1,x:0,y:0,opacity:1})
})
test('key data survives JSON; no caller references survive validation',()=>{
  const a=validateSequence([animated],src)
  assert.deepEqual(JSON.parse(JSON.stringify(a)),[animated])
  a[0].motion[0].x=1
  assert.equal(motion[0].x,0)
})
test('invalid, duplicate, unsorted and excessive keys are rejected',()=>{
  for(const k of [{time:-1},{time:10},{zoom:NaN},{zoom:0},{x:-1.1},{y:1.1},{opacity:-.1},{opacity:1.1}]){
    assert.throws(()=>validateSequence([{...clip,motion:[{...motion[0],...k}]}],src))
  }
  for(const value of [null,'', [null],[motion[0],motion[0]],motion.slice().reverse(),Array(257).fill(motion[0])]){
    assert.throws(()=>validateSequence([{...clip,motion:value}],src))
  }
})
test('linear motion clamps outside endpoints and can update a single parameter',()=>{
  assert.deepEqual(motionAt(animated,0),{zoom:1,x:0,y:0,opacity:0})
  assert.deepEqual(motionAt(animated,3),{zoom:2,x:.5,y:-.5,opacity:.5})
  assert.deepEqual(motionAt(animated,6),{zoom:3,x:1,y:-1,opacity:1})
  const keys=upsertKey(animated,3,{opacity:.25})
  assert.deepEqual(keys[1],{time:3,zoom:2,x:.5,y:-.5,opacity:.25})
  assert.equal(upsertKey({...clip,motion:keys},3,{opacity:.75}).length,3)
})
test('splitting before, on, within and after keys preserves the full curve',()=>{
  for(const t of [.5,1,2.63,5,5.5]){
    const clips=validateSequence(splitSequence([animated],0,t),src)
    for(let i=0;i<=180;i++){
      const p=i/30,old=motionAt(animated,p),next=motionAt(clips[p<t?0:1],p)
      for(const key of Object.keys(old))almost(old[key],next[key])
    }
  }
})
test('split allows exactly one output-grid frame, not zero, at every rate',()=>{
  for(const speed of [.5,.75,1,1.25,1.5,2]){
    const c={...clip,speed}
    assert.throws(()=>splitSequence([c],0,speed/31))
    assert.equal(splitSequence([c],0,speed/30).length,2)
    assert.equal(splitSequence([c],0,6-speed/30).length,2)
    assert.throws(()=>splitSequence([c],0,6))
  }
})
test('seeking and nudging respect source in, speed and sequence boundaries',()=>{
  const clips=[{...clip,in:1,out:5,speed:2},{...clip,in:3,out:5,speed:.5}]
  assert.deepEqual(locate(clips,-2),{i:0,pos:1})
  assert.deepEqual(locate(clips,2),{i:1,pos:3})
  assert.deepEqual(locate(clips,5),{i:1,pos:4.5})
  assert.deepEqual(locate(clips,9),{i:1,pos:5})
  almost(locate(clips,2-1/30).pos,5-2/30)
  almost(locate(clips,2+1/30).pos,3+.5/30)
})
test('direct trim clamps to media bounds and leaves a visible timeline frame',()=>{
  const c={...clip,in:1,speed:2}
  almost(trimEdge(c,'in',-4,8),0)
  almost(trimEdge(c,'out',5,8),8)
  almost(trimEdge(c,'out',-10,8),1+2/30)
  almost(trimEdge(c,'in',20,8),6-2/30)
  almost(trimEdge(c,'in',.04,8),1+2/30)
})
