// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photoCommands, photoAction, photoKey, photoKeydown, labelPhotoKeys } from '../photo-keys.js';
import { findCommands } from '../commands.js';

function fixture() {
  const calls = [], controls = {};
  const add = (selector, name, attrs={}) => controls[selector] = {
    attrs, closest(){return false}, getAttribute(k){return attrs[k]},
    setAttribute(k,v){attrs[k]=v}, click(){calls.push(name)},
    dispatchEvent(e){calls.push(name+':'+e.type)}
  };
  for (const id of ['brush','eraser','group','ungroup','strokes','up','down','duplicate','move','pan','zoom','zoomIn','zoomOut','crop','newPaint','commit']) {
    add('[data-b="'+id+'"]', id);
  }
  for (const [name,min,max] of [['hardness',0,100],['flow',1,100],['size',1,512]])
    Object.assign(add('[data-brush="'+name+'"]', name), {min,max,value:'80'});
  add('input.jp-custom-edge','custom').checked=false;
  add('.jp-cropping','cropbox').hidden=true;
  add('[data-tab="0"]','layers');
  const panel={querySelector:sel=>controls[sel] || null};
  function press(key,opts={},ready=true){
    const e={key,preventDefault(){this.defaultPrevented=true},...opts};
    photoKeydown(e,panel,ready,()=>calls.push('help'));
    return !!e.defaultPrevented;
  }
  return {calls,controls,panel,press};
}

test('Photo keys map actual tools and Cmd/Ctrl layer operations',()=>{
  const {press,calls,controls}=fixture();
  for (const key of ['b','e','v','h','c','+','-','0','?']) assert.ok(press(key));
  assert.deepEqual(calls,['brush','brush','eraser','move','pan','crop','zoomIn','zoomOut','zoom','help']);
  calls.length=0;
  for(const mod of [{ctrlKey:true},{metaKey:true}]){
    press('g',mod);press('G',{...mod,shiftKey:true});press('j',mod);press('[',mod);press(']',mod);
  }
  assert.deepEqual(calls,Array(2).fill(['group','ungroup','duplicate','down','up']).flat());
  controls['[data-b="up"]'].disabled=true;
  assert.ok(press(']',{ctrlKey:true}));assert.equal(calls.length,10);
  assert.ok(press('N',{shiftKey:true}));assert.ok(press('S',{shiftKey:true}));
  assert.deepEqual(calls.slice(-3),['brush','newPaint','strokes']);
});

test('Keyboard focus, gestures, composition and browser controls are not hijacked',()=>{
  const {press,calls,controls}=fixture();
  for(const opts of [{target:{closest:()=>true}},{target:{isContentEditable:true}},{isComposing:true},{keyCode:229},{ctrlKey:true,altKey:true},{ctrlKey:true,metaKey:true},{metaKey:true,shiftKey:true}]){
    assert.equal(press('j',opts),false);
  }
  assert.equal(press('v',{},false),false);
  assert.equal(press('0',{metaKey:true}),false);
  assert.equal(press('n',{ctrlKey:true,shiftKey:true}),false);
  assert.equal(press('e',{repeat:true}),true);
  assert.equal(press('!',{shiftKey:true,code:'Digit1'}),false);
  assert.equal(press('Enter'),false);
  assert.deepEqual(calls,[]);
  controls['.jp-cropping'].hidden=false;
  assert.equal(press('Enter',{},false),true);
  assert.deepEqual(calls,['commit']);
});

test('Soft edge and flow shortcuts update live sliders, clamp and preserve the brush setting',()=>{
  const {press,calls,controls}=fixture();
  controls['[data-b="brush"]'].attrs['aria-pressed']='true';
  press('}',{shiftKey:true,code:'BracketRight'});
  assert.equal(controls['[data-brush="hardness"]'].value,'100');
  press('{',{shiftKey:true,code:'BracketLeft'});
  assert.equal(controls['[data-brush="hardness"]'].value,'75');
  assert.deepEqual(calls,['custom:change','hardness:input','hardness:input']);
  press('!',{shiftKey:true,code:'Digit1'});
  assert.equal(controls['[data-brush="flow"]'].value,'10');
  press(')',{shiftKey:true,code:'Digit0'});
  assert.equal(controls['[data-brush="flow"]'].value,'100');
  press(']');
  assert.equal(controls['[data-brush="size"]'].value,'101');
  assert.equal(photoKey({key:'9',code:'Digit9',shiftKey:true}), 'flow9');
});

test('Command metadata is searchable, filterable, and works from hidden tabs',()=>{
  const {calls,controls,panel}=fixture();
  assert.equal(findCommands('soften edge',photoCommands)[0].shortcut,'Shift [');
  assert.deepEqual(findCommands('soften edge'),[]);
  controls['[data-b="group"]'].closest=()=>true;
  photoAction(panel,'group')();
  assert.deepEqual(calls,['layers','group']);
  controls['[data-b="group"]'].disabled=true;
  assert.equal(photoAction(panel,'group'),undefined);
  labelPhotoKeys(panel);
  assert.equal(controls['[data-b="ungroup"]'].attrs['aria-keyshortcuts'],'Control+Shift+G Meta+Shift+G');
});
