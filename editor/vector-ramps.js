// SPDX-License-Identifier: MIT
import {validateRamp,rampGeometry} from './ramps.js?v=studio-fonts-1';
export const rampKey=target=>target==='stroke'?'strokeGradient':'gradient';
export function setRamp(layer,target,value){
  const key=rampKey(target);
  if(value==null){delete layer[key];return}
  const ramp=validateRamp(value);
  layer[key]=ramp;
  if(!layer.attrs[target]||layer.attrs[target]==='none')layer.attrs[target]=ramp.stops[0].color;
  if(target==='stroke'&&+layer.attrs['stroke-width']===0)layer.attrs['stroke-width']='3';
}
export function putRamp(defs,shape,l,target,id,make){
  const ramp=l[rampKey(target)];
  if(!ramp)return;
  const geo=rampGeometry(ramp);
  // A line with a zero-width bounding box has no SVG object gradient space.
  if(l.type==='line'){
    const a=l.attrs,x1=+a.x1||0,y1=+a.y1||0,x2=+a.x2||0,y2=+a.y2||0;
    const w=Math.max(1,Math.abs(x2-x1)),h=Math.max(1,Math.abs(y2-y1));
    geo.gradientUnits='userSpaceOnUse';
    geo.gradientTransform='translate('+Math.min(x1,x2)+' '+Math.min(y1,y2)+') scale('+w+' '+h+')';
  }
  const el=make(ramp.type+'Gradient',{id,...geo,'data-ramp':[ramp.angle,ramp.x,ramp.y,ramp.scale].join(' ')});
  for(const stop of ramp.stops)el.append(make('stop',{offset:stop.at+'%','stop-color':stop.color}));
  defs.append(el);
  shape.setAttribute(target,'url(#'+id+')');
}
// Only read Studio's local gradient values. No user CSS, URL or transform
// is copied. Geometry is rebuilt from the validated numeric controls.
export function readRamps(svg){
  const gradients=new Map();
  for(const defs of [...svg.children].filter(n=>n.nodeName==='defs')){
    if(defs.attributes.length||defs.textContent.trim())throw Error('Unsupported SVG definitions.');
    for(const el of defs.children){
      const kind=el.nodeName,id=el.getAttribute('id'),coords=el.getAttribute('data-ramp')?.split(' ');
      const bad=()=>{throw Error('Only Studio gradient definitions are supported.')};
      if(!['linearGradient','radialGradient'].includes(kind)||!/^jsr-[fs]-\d+$/.test(id)||gradients.has(id)||
         !coords||coords.length!==4||!coords.every(n=>/^\d+(\.\d+)?$/.test(n))||el.children.length>32)bad();
      for(const a of el.attributes)if(!['id','data-ramp','x1','x2','y1','y2','cx','cy','r','gradientUnits','gradientTransform'].includes(a.name))bad();
      const [angle,x,y,scale]=coords.map(Number);
      const stops=[...el.children].map(n=>{
        const offset=n.getAttribute('offset');
        if(n.nodeName!=='stop'||n.children.length||n.attributes.length!==2||!/^\d+(\.\d+)?%$/.test(offset))bad();
        return {at:parseFloat(offset),color:n.getAttribute('stop-color')};
      });
      gradients.set(id,validateRamp({type:kind==='linearGradient'?'linear':'radial',angle,x,y,scale,stops}));
    }
    defs.remove();
  }
  return gradients;
}
