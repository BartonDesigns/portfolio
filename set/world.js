import {makeTraveler} from './traveler.js?v=2';
import {makeLab,makeShop} from './lab.js?v=2';
import {makeSign,makeLamp,makePost,makeBike} from './street.js?v=2';
import * as T from './vendor/three.module.min.js';
import {makeHouse,makeLighthouse,makeMill} from './town.js?v=2';
import {makePet} from './pet.js?v=2';
const TAU = Math.PI*2;
let seed=20277;
const rand=()=> ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const R=(a,b)=>a+(b-a)*rand(),pick=a=>a[Math.floor(rand()*a.length)];
const V=(x,y,z)=>new T.Vector3(x,y,z);
const materials=new Map();
function material(c,plain=false){
 if (c?.isMaterial) return c;
 const id=c+' '+plain;
 if(!materials.has(id))materials.set(id,plain?new T.MeshBasicMaterial({color:c}):new T.MeshLambertMaterial({color:c,flatShading:true}));
 return materials.get(id)
}
function put(group,o,x=0,y=0,z=0,s=1,rot=0){group.add(o);o.position.set(x,y,z);o.scale.setScalar(s);o.rotation.y=rot;return o}
const cube=new T.BoxGeometry(1,1,1);
const ball=new T.IcosahedronGeometry(1,1), rock=new T.DodecahedronGeometry(1,0);
function mesh(g,geo,c,x,y,z){return put(g,new T.Mesh(geo,material(c)),x,y,z)}
function box(g,c,x,y,z,w,h,d,ry=0){let m=mesh(g,cube,c,x,y,z);m.scale.set(w,h,d);m.rotation.y=ry;return m}
function puff(g,c,x,y,z,w,h=w,d=w,lo=false){let m=mesh(g,lo?rock:ball,c,x,y,z);m.scale.set(w,h,d);m.rotation.y=R(-3,3);return m}
function cylinder(g,c,x,y,z,r,r2,h,n=12){return mesh(g,new T.CylinderGeometry(r,r2,h,n),c,x,y,z)}
function pole(g,c,a,b,r,n=7,r2=r){let v=b.clone().sub(a),p=a.clone().lerp(b,.5),m=cylinder(g,c,p.x,p.y,p.z,r2,r,v.length(),n);m.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return m}
export function bake(g){
 g.updateMatrixWorld(true);const batches={};
 g.traverse(o=>{
  if(!o.isMesh)return;
  let m=o.material;if(Array.isArray(m))m=m[0];
  let key=m.isMeshBasicMaterial?'basic':'diffuse',b=batches[key]??={p:[],n:[],c:[]};
  let gg=o.geometry;let p=gg.attributes.position,n=gg.attributes.normal;
  let v=V(0,0,0),norm=new T.Matrix3().getNormalMatrix(o.matrixWorld),col=m.color||new T.Color(0xffffff);
  for(let j=0;j<(gg.index?.count??p.count);j++){
    let a=gg.index?gg.index.getX(j):j;
    v.fromBufferAttribute(p,a).applyMatrix4(o.matrixWorld);b.p.push(v.x,v.y,v.z);
    if(n)v.fromBufferAttribute(n,a).applyNormalMatrix(norm);else v.set(0,1,0);
    b.n.push(v.x,v.y,v.z);b.c.push(col.r,col.g,col.b);
  }
 });
 const baked=new T.Group();
 for(let [key,b] of Object.entries(batches)){
  let geo=new T.BufferGeometry();
  for(let [name,raw] of [['position',b.p],['normal',b.n],['color',b.c]])geo.setAttribute(name,new T.Float32BufferAttribute(raw,3));
  let mat=key==='basic'?new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}):new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
  baked.add(new T.Mesh(geo,mat))
 }
 return baked
}
function canvasMap(size,paint){
 let c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);
 let map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map
}
let blob;
export function shadow(g,x,y,z,w,d,opacity=.3){
 blob??=canvasMap(64,(ctx,s)=>{const grad=ctx.createRadialGradient(32,32,0,32,32,32);
 grad.addColorStop(0,'#fff');grad.addColorStop(.64,'#ffffffd8');grad.addColorStop(1,'#ffffff00');ctx.fillStyle=grad;ctx.fillRect(0,0,s,s)});
 let sh=mesh(g,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:blob,transparent:true,opacity,color:0x123952,depthWrite:false}),x,y,z);
 sh.rotation.x=-Math.PI/2;return sh
}
function island(g,x,y,z,r,h){
 let n=15;
 cylinder(g,'#80959b',x,y-h/2-.16,z,r,r*1.13,h,n);
 cylinder(g,'#98c851',x,y-.18,z,r*.96,r*1.02,.56,n);
 for(let i=0;i<16;i++){
 let a=i*TAU/16,ra=R(.8,.99)*r;
 let xx=x+Math.sin(a)*ra,zz=z+Math.cos(a)*ra;
 let m=puff(g,pick(['#809296','#557274','#779795']),xx,y-h*.75,zz,r*.23,h*R(.56,.82),r*.24,true);
 puff(g,pick(['#529747','#65b03b','#7bbb35']),xx,y-.36,zz,r*.23,.72,r*.22,true);
 }
}
function town(g,scene){
 const mill=makeMill(T),blades=mill.getObjectByName('blades');
 const carrier=new T.Group();carrier.position.copy(blades.position);blades.position.set(0,0,0);blades.removeFromParent();carrier.add(bake(blades));
 const moving=put(scene,new T.Group(),-20.2,1,-21,.995,.32);moving.add(carrier);
 island(g,-20.6,1,-21,7,6);
 put(g,mill,-20.2,1,-21,.995,.32);
 island(g,19.7,.28,-24,6.35,5.6);
 put(g,makeLighthouse(T),19.8,.37,-24,.87,-.54);
 for(let j=0;j<8;j++)tree(g,20+Math.cos(j*TAU/8)*4,-24+Math.sin(j*TAU/8)*4,3,.31,1);
  for(let i=0;i<36;i++){
  let a=TAU*i/36, z=-Math.cos(a)*R(61,105),x=Math.sin(a)*R(64,105);
  let s=R(3.4,10);
  let h=(z<0&&Math.abs(x)<24)?R(3,7):R(6,16);
  let tint=pick(['#4a92a7','#6cabb6','#258ea6','#529bad','#6a94bc']);
  for(let j=0;j<4;j++){
   let w=R(.58,1.12)*s;
   let m=puff(g,tint,x+R(-s*.96,s*.96),-2.3,z+R(-2,2),w,h*R(.64,1.15),w);
   m.rotation.z=R(-.28,.28)
  }
 }
 for(let [x,z,s,h] of [[-16,-47,8,6],[-9,-52,4,4],[21,-48,7,5],[7,-56,3,4.2],[-37,-28,14,7],[38,-25,10,8]]){
  island(g,x,-.1,z,s,5.6);
  for(let i=0;i<3;i++)tree(g,x+R(-s*.76,s*.76),z+R(-1,1),h*R(.54,.99),-.13,i%2)
 }
 return carrier
}
function sky(scene,g){
 let dome=new T.Mesh(new T.SphereGeometry(144,44,32),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:`varying vec3 d;
 void main(){vec3 dir=normalize(d); float h=max(dir.y,0.0);
 vec3 low=vec3(.56,.92,1.0), mid=vec3(.048,.56,.98),high=vec3(.023,.21,.82);
 vec3 c=mix(low,mid,smoothstep(-.03,.155,h));c=mix(c,high,smoothstep(.06,.43,h));
 float a=max(0.,dot(dir,normalize(vec3(-.29,.31,-1.0))));
 c+=vec3(.15,.081,.01)*pow(a,17.);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`
 }));dome.frustumCulled=false;dome.renderOrder=-100;scene.add(dome);
 const clouds=new T.Group();
 for(let i=0;i<28;i++){
   let a=i*TAU/28+R(-.02,.02),s=R(.6,1.36);
   let o=put(clouds,new T.Group(),Math.sin(a)*R(63,76),R(6.4,17),-Math.cos(a)*66,s,-a);
   let col=material('#fffefa',true),shade=material('#d3f5ff',true);
   puff(o,shade,0,0,0,9,1.28,2);
   for(let j=-3;j<=3;j++){
    let h=(4-Math.abs(j))*R(.52,1.22);
    puff(o,col,j*2.12,h*.60,.2,2.2,h+.53,1.9)
   }
 }
 const cloudbatch=bake(clouds);scene.add(cloudbatch);
 const sea=mesh(scene,new T.PlaneGeometry(230,230),new T.ShaderMaterial({
 uniforms:{uTime:{value:0}},vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
 fragmentShader:`varying vec3 p;uniform float uTime;
 void main(){
  vec2 uv=p.xz;
  float wave=sin(uv.x*2.+uTime*1.7+sin(uv.y*2.))*sin(uv.y*13.9-uTime*2.3)+sin(uv.x*1.1+uv.y*7.+uTime);
  vec3 color=mix(vec3(.015,.82,.77),vec3(.024,.33,.83),smoothstep(16.,56.,length(p.xz)));
  color+=vec3(.05,.09,.07)*step(.58,wave)+.72*step(1.73,wave);
  gl_FragColor=vec4(mix(color,vec3(.44,.8,.97),smoothstep(50.,95.,length(p.xz))),1.);
  #include <colorspace_fragment>
 }`
 }),0,-2.1,0);sea.rotation.x=-Math.PI*.5;
 let boat=new T.Group();
 cylinder(boat,'#bd5c38',0,0,0,1,.65,.56,10).scale.set(1.5,1,.84);
 pole(boat,'#8b5540',V(0,0,0),V(0,3.6,0),.06);
 function sail(c,...pts){let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.computeVertexNormals();mesh(boat,geo,material(c,true),0,0,0)}
 sail('#fffdf2',-1.54,.61,0,-.11,.52,0,-.11,3.36,0);
 sail('#ff7152',.1,.56,0,1.24,.65,0,.1,2.65,0);
 let yacht=bake(boat);scene.add(yacht);
 let flock=[];for(let i=0;i<8;i++){
  let obj=new T.Group(),wings=[];
  for(let k of [-1,1]){
    let w=put(obj,new T.Group());
    box(w,material('#23547a',true),k*.25,0,0,.59,.068,.14);
    box(w,material('#23547a',true),k*.62,-.044,0,.27,.058,.079).rotation.z=-k*.4;
    wings.push(w)
  }
  flock.push({obj,wings});scene.add(obj)
 }
 return (t,cam)=>{
  dome.position.copy(cam.position);cloudbatch.rotation.y=.016*Math.sin(t*.12);
  sea.material.uniforms.uTime.value=t;
  yacht.position.set(Math.sin(t*.072-1.34)*5,-1.91+.14*Math.cos(t*1.6),-32);yacht.rotation.z=Math.sin(t*.83)*.06;
  flock.forEach(({obj,wings},i)=>{
   let a=.041*t+i*.194+.1;
   obj.position.set(28*Math.sin(a-.68),7.3+Math.sin(i*3.33)*2.1+Math.sin(t*1.3+i)*.37,-29+4*Math.cos(a*1.1));
   obj.scale.setScalar(.65+i%3*.13);
   wings[0].rotation.z=-.33-.36*Math.cos(t*4+i);wings[1].rotation.z=-wings[0].rotation.z
  })
 }
}
export function makeWorld(scene){
 let hemi=new T.HemisphereLight(0xfffaff,0xb7c9ff,1.99);scene.add(hemi);
 let sun=new T.DirectionalLight(0xfff2d1,2.14);sun.position.set(-8,13,5);scene.add(sun);
 scene.fog=new T.FogExp2(0xa7e6fc,.0094);
 let staticSet=new T.Group();const updateSky=sky(scene,staticSet);
 terrain(staticSet,scene);
 const sails=town(staticSet,scene), village=district(staticSet,scene);
 let merged=bake(staticSet);scene.add(merged);
 const pet=put(scene,makePet(T),0,0,6.8,1,0), shade=shadow(scene,0,.036,6.8,1.63,.86,.49);
 let fireflies=new Float32Array(160*3), dots=new T.BufferGeometry();
 for(let i=0;i<fireflies.length;i+=3){fireflies[i]=R(-20,20);fireflies[i+1]=R(.4,6);fireflies[i+2]=R(-10,11)}
 dots.setAttribute('position',new T.BufferAttribute(fireflies,3));
 let dust=new T.Points(dots,new T.PointsMaterial({color:0xfff7b1,size:.052,opacity:.83,transparent:true,depthWrite:false}));scene.add(dust);
 return {pet,shade,village,update(t,cam){
  village.update(t);
  sails.rotation.z=t*.28;pet.userData.animate(t);updateSky(t,cam);
  dust.position.set(Math.sin(t*.24),Math.sin(t*.86)*.4+Math.cos(t*.31),Math.cos(t*.41))
 }}
}
export function makePad(scene,color){
 let g=new T.Group(),base=new T.Group();let c=new T.Color(color);
 let deep=c.clone().multiplyScalar(.47);
 let soft=c.clone().lerp(new T.Color(0xffffff),.42);
 for(let [y,rt,rb,h,col] of [
  [.105,1.68,1.54,.17,'#816759'],[.214,1.74,1.69,.11,'#fff0ca'],[.382,1.63,1.65,.25,'#3f526b'],
  [.419,1.66,1.67,.12,color],[.55,1.77,1.77,.135,'#596780'],[.645,1.76,1.77,.115,'#ffebc8'],
  [.745,1.61,1.75,.105,'#fff2d7'],[.811,1.4,1.45,.044,'#374967'],[.85,1.35,1.35,.042,deep],
  [.881,1.28,1.30,.046,material(color,true)],[.909,1.076,1.1,.024,soft]
 ])cylinder(base,col,0,y,0,rt,rb,h,32);
 for(let i=0;i<12;i++){
  let a=TAU*i/12;
  box(base,'#e3cfa9',Math.sin(a)*1.64,.377,Math.cos(a)*1.64,.16,.23,.105,a);
  box(base,'#cbad80',Math.sin(a)*1.53,.797,Math.cos(a)*1.53,.028,.016,.231,a)
 }
 const b=bake(base);g.add(b);shadow(g,.24,.029,-.09,4.52,4.1,.42);shadow(g,0,.932,0,2.13,1.25,.38);
 let beam=mesh(g,new T.CylinderGeometry(1.47,1.14,2.78,40,1,true),new T.ShaderMaterial({
  uniforms:{col:{value:c}},transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 u;uniform vec3 col;void main(){float a=pow(1.-u.y,2.3)*(.25+.06*sin(u.x*125.66));gl_FragColor=vec4(col,a);}'
 }),0,2.33,0);
 let sparkle=new T.Group(),star=new T.Shape();
 star.moveTo(0,1);for(let i=1;i<=8;i++){let a=i*TAU/8,r=i%2?.276:1;star.lineTo(r*Math.sin(a)*.72,r*Math.cos(a))}
 const sg=new T.ShapeGeometry(star);
 for(let i=0;i<10;i++)mesh(sparkle,sg,new T.MeshBasicMaterial({color:i%3?'#fffbe0':color,side:T.DoubleSide}),0,0,0)
 g.add(sparkle);scene.add(g);
 return {group:g,update(t,active,angle){
  sparkle.visible=beam.visible=active;
  if(active)sparkle.children.forEach((s,i)=>{
   let a=t*(.51+i%4*.062)+i*.62832,f=(t*.27+i*5.62)%1;
   s.position.set(Math.cos(a)*1.29,1.01+f*3.2,Math.sin(a)*.88);s.rotation.y=angle;
   s.scale.setScalar((.10+.079*Math.sin(a*9.4))*Math.sin(f*Math.PI));
  });
 }}
}
// The orchard and wildflower field share a single painted ground map.
const orchardPalette=[
  [0x136652,0x238443,0x3ba73b,0x77c542,0xaddf54],
  [0x125653,0x18775a,0x1c9758,0x41b954,0x83db54],
  [0x306337,0x468733,0x62ab33,0x88c931,0xc5e45c]
];
function tree(g,x,z,h,y=0,variant=0) {
  const p=orchardPalette[variant%3]||orchardPalette[0];
  const trunk=0x885033;
  const turn=R(0,TAU), side=Math.cos(turn)*.04*h;
  pole(g,trunk,V(x,y,z),V(x+side,y+.57*h,z),h*.079,7,h*.043);
  for(let j=0;j<3;j++){
    const a=turn+j*TAU/3;
    pole(g,0x985c33,V(x+side*.45,y+h*.28,z),
       V(x+Math.cos(a)*h*.18,y+h*.55,z+Math.sin(a)*h*.18),h*.044,5,h*.024);
    pole(g,0x7d4b35,V(x+Math.cos(a)*h*.141,y+.008,z+Math.sin(a)*h*.141),
       V(x,y+h*.136,z),h*.035,5,h*.06);
  }
  function leaves(c,dx,dy,dz,r,ry){
    const m=puff(g,c,x+dx*h,y+dy*h,z+dz*h,h*r,h*ry,h*r*.97,true);
    if(m)m.rotation.y=R(0,TAU);
  }
  leaves(p[0],0,.514,0,.324,.175);
  for(let j=0;j<5;j++) {
    const a=turn+j*TAU/5, dx=Math.cos(a),dz=Math.sin(a);
    const b=R(.55,.624);
    leaves(p[j%2+1],dx*.174,b,dz*.174,.205,.19);
    if(j%2===0) leaves(p[3],dx*.222,b+.089,dz*.222,.121,.129);
  }
  leaves(p[2],0,.705,0,.298,.238);
  leaves(p[3],-.028,.838,.003,.22,.181);
  leaves(p[4],-.104,.915,.039,.104,.085);
}

function bush(g,x,z,s=1,y=0){
  const p=pick(orchardPalette);
  puff(g,p[0],x,y+.22*s,z,s*.76,s*.316,s*.527,true);
  for(let i=-1;i<=1;i++){
    const a=i*.443*s, b=s*(i===0?.434:R(.218,.337));
    puff(g,p[2],x+a,y+b,z+s*R(-.153,.132),s*.411,s*.391,s*.411,true);
  }
  puff(g,p[3],x-.139*s,y+.589*s,z+.133*s,.36*s,.242*s,.293*s,true);
}

function terrain(g,shadows){
  const stains=[];
  const darker=(x,z,w,d,a=.24)=>stains.push([x,z,w,d,a]);
  const inland=(x,z)=>x*x+(z-32)*(z-32)<47.8*47.8;
  const clearing=(x,z)=>Math.hypot(x/13,(z-1.15)/5.8);
  function onTrail(x,z){
    return Math.abs(x)<1.62 || (Math.abs(x)<11.25 && (Math.abs(z+3.96)<1.08||Math.abs(z-1.14)<1.67||Math.abs(z-11.67)<1.13))||
     (Math.abs(Math.abs(x)-5.9)<1.13&&z> -7&&z<3.7)||(Math.abs(Math.abs(x)-10.62)<.94&&z>1&&z<11);
  }
  function growing(x,z){return inland(x,z)&&!onTrail(x,z)&&z<15&&!((Math.abs(x)<10.42&&z<4.91&&z>-2.37)||(z<-6.04&&Math.abs(x)>1.92)||(z>4&&z<10.5&&Math.abs(x)<2.45))}
  // Weathered earth and a thin grassy lip at the water's edge.
  cylinder(g,0x946045,0,-2.275,32,47.78,47.48,3.612,96);
  cylinder(g,0xc88b59,0,-.525,32,47.873,47.856,.575,96);
  cylinder(g,0x579739,0,-.215,32,47.99,47.931,.334,96);

  function plant(x,z,h,v){
    tree(g,x,z,h,0,v);
    darker(x+h*.099,z-.037*h,h*.44,h*.34,.31);
    darker(x,z,h*.155,h*.11,.39);
  }
  for(let i=0;i<24;i++){let a=i*TAU/24;if(i>7&&i<17)continue;plant(Math.sin(a)*18,16+Math.cos(a)*8,5.2+1.36*Math.sin(a*2),i%2)}
  for(let i=0;i<10;i++)plant(-17+i*3.9,23,R(4.2,6.4),i%2)
  // Shared indexed geometry per color for leaves, blades and blossoms.
  const batches=new Map();
  function polygon(c,pts){
    let b=batches.get(c);
    if(!b){b={pos:[],idx:[]};batches.set(c,b)}
    const i=b.pos.length/3;
    for(const v of pts)b.pos.push(v[0],v[1],v[2]);
    for(let j=2;j<pts.length;j++)b.idx.push(i,i+j-1,i+j);
  }
  function sprig(x,z,h){
    const c=pick([0x398d3a,0x60ab2b,0x4e9a31,0x66b638,0x6fb633]);
    const n=4+Math.floor(rand()*4);
    for(let i=0;i<n;i++){
      const a=R(0,TAU), dx=Math.cos(a),dz=Math.sin(a),r=R(.28,.88)*h;
      const X=x+dx*r*.433,Z=z+dz*r*.433,H=R(.46,1.09)*h,w=R(.088,.184)*h;
      const k=rand()<.32?pick([0x99d934,0xbce848,0x94ce29]):c;
      // Each blade leans out and up; its face is tilted toward the camera.
      polygon(k,[[X-w,0,Z],[X+w,0,Z],[X+.627*r*dx+.45*w,H*.7,Z+.512*r*dz-H*.27],[X+r*dx,H,Z+.775*r*dz-H*.53]]);
    }
  }
  for(let j=0;j<1490;j++){
    const x=R(-15.2,15.2), z=R(-14.4,13);
    if(growing(x,z))sprig(x,z,R(.094,.345));
  }
  for(let j=0;j<395;j++){
    const t=R(0,TAU), s=R(1.004,1.111);
    const x=Math.cos(t)*13*s,z=1.15+Math.sin(t)*5.8*s;
    if(growing(x,z))sprig(x,z,R(.105,.249));
  }
  function flower(x,z,h,c){
    const l=R(-.145,.145)*h, radius=h*R(.225,.39);
    polygon(0x478b2b,[[x-.022,0,z],[x+.022,0,z],[x+l+.014,h,z],[x+l-.014,h,z]]);
    for(const sign of [-1,1]){
      const k=sign*h;
      polygon(0x6ead24,[[x-.027,h*.225,z],[x+.027,h*.225,z],[x+k*.52,h*.67,z-.123*h]]);
    }
    const X=x+l;
    const a0=R(0,TAU), count=5;
    function tip(a,r,d=0){
      return [X+Math.cos(a)*radius*r,h+Math.sin(a)*radius*r*.817+d*.525,z-Math.sin(a)*radius*r*.575+d];
    }
    const heart=[];
    for(let k=0;k<count;k++){
      const a=a0+k*TAU/count;
      polygon(c,[tip(a,0),tip(a-.57,.773),tip(a-.187,1.025),tip(a+.199,1.012),tip(a+.59,.737)]);
      heart.push(tip(a,.466,radius*.101));
    }
    polygon(c===0xffd429?0xf17a1c:0xffc02d,heart);
  }
  const blossomColors=[0xfff6da,0xffd429,0xff617e,0xfafff6,0xff9160,0xae83ee];
  const clusters=[
    [-3.7,5.45,18,0],[3.58,5.32,17,2],[-4.1,6.84,17,2],[4.22,6.44,18,1],[-5.48,4.4,10,1],[5.58,4.19,10,3],[-10.1,-3.89,13,3],[-8.8,-4.31,14,2],[-6.44,-4.52,9,1],[-3.53,-5.18,9,0],
    [3.43,-5.07,13,1],[5.36,-4.73,8,2],[9.43,-3.71,14,3],[11.1,-2.57,16,1],
    [-7.46,-6.21,10,4],[-5.17,-9.79,9,3],[5.76,-9.19,9,5],[8.21,-7.86,12,1],
    [-10.45,5.27,12,1],[-8.11,6.13,11,2],[-7.21,6.87,14,3],[-5.44,7.35,16,1],
    [-4.73,8.06,10,2],[-2.17,8.55,7,0],[.36,8.72,5,1],[1.77,7.9,8,3],
    [3.48,7.31,14,2],[4.92,7.88,14,0],[6.01,6.98,13,1],[7.69,6.47,16,4],
    [10.08,5.36,10,3],[3.04,10.14,9,1],[-3.91,10.41,11,5],[.92,11.4,12,0]
  ];
  for(const [x0,z0,n,kind] of clusters){
    for(let j=0;j<n;j++){
      const a=R(0,TAU),r=Math.sqrt(rand());
      const x=x0+r*Math.cos(a)*1.08,z=z0+r*Math.sin(a)*.586;
      if(!growing(x,z))continue;
      const h=R(.234,.486);
      sprig(x,z,h*.63);
      flower(x,z,h,blossomColors[rand()<.8?kind:(kind+2)%6]);
    }
  }
  for(const [color,b] of batches) {
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(b.pos.length/3*2),2));
    geom.setIndex(b.idx);
    geom.computeVertexNormals();
    mesh(g,geom,color,0,0,0);
  }

  // One 16×16 texel tile per metre. All stamps land on whole texels, including
  // the clipped corners of the path and the scalloped edges of the grass.
  const map=canvasMap(44*16,(ctx,size)=>{
    const K=size/44,X=x=>Math.round((x+22)*K),Z=z=>Math.round((z+16)*K);
    ctx.imageSmoothingEnabled=false;
    ctx.fillStyle='#75bf50';
    ctx.fillRect(0,0,size,size);
    function stamp(x,y,rows,colors,flip=false){
      for(let j=0;j<rows.length;j++){
        const row=rows[j];
        for(let i=0;i<row.length;i++){
          const c=colors[row[i]];
          if(c){ctx.fillStyle=c;ctx.fillRect(x+(flip?row.length-i-1:i),y+j,1,1)}
        }
      }
    }
    // Step across horizontal bands in a low, faceted ellipse.
    function patch(x,z,w,d,c,slant=0,step=2){
      const cx=X(x),cy=Z(z),h=Math.max(1,Math.round(d*K/step)),r=w*K;
      ctx.fillStyle=c;
      for(let j=-h;j<h;j++){
        const f=(j+.5)/h;
        const a=Math.round(r*(1-.28*Math.abs(f)-.49*f*f)/step);
        ctx.fillRect(cx+step*(Math.round(f*slant*h)-a),cy+j*step,2*a*step,step);
      }
    }
    const field=['#4aaf543d','#aada4938','#acda5754','#4d984738','#37955532'];
    for(let k=0;k<620;k++){
      patch(R(-19,19),R(-15.62,24),R(.623,2.55),R(.364,1.39),pick(field),R(-.5,.5),3);
    }
    const roads=[[0,2,2.94,36],[0,-3.97,22,1.97],[0,1.2,21.4,3.47],[0,11.68,23,2.46],
      [-6.21,-2.11,1.95,9],[5.69,-2.18,1.95,9],[-10.65,6.55,1.97,11.29],[10.65,6.56,1.97,11.29],
      [-6.61,13.94,1.72,5.94],[7.62,13.94,1.72,5.94],[-12.76,4.78,4.9,1.94],[12.76,6.55,4.9,1.94]];
    function brick(x,y,w,h,color,cut=1){
      ctx.fillStyle=color;
      ctx.fillRect(x,y+cut,w,h-2*cut);
      for(let i=0;i<cut;i++){
        ctx.fillRect(x+cut-i,y+i,w-2*(cut-i),1);
        ctx.fillRect(x+cut-i,y+h-i-1,w-2*(cut-i),1);
      }
    }
    for(const [p,color] of [[5,'#9bd24e'],[3,'#ad7647'],[2,'#deb16e'],[0,'#f5d698']]){
      for(const [x,z,w,h] of roads){
        const l=X(x-w/2)-p,t=Z(z-h/2)-p;
        brick(l,t,X(x+w/2)+p-l,Z(z+h/2)+p-t,color,4+Math.round(p/2));
      }
    }
    // Mark grass, sand and the curb before adding stones. No grass stamps on paths.
    const ground=ctx.getImageData(0,0,size,size).data;
    const sample=(x,y)=>ground[4*(y*size+x)];
    for(const sign of [-1,1]){
      for(let j=0;j<54;j++){
        const x=X(1.45*sign)-2,y=Z(-15+j*.6)-4,z=-15+j*.6;
        if(Math.abs(z+4)<1.3||Math.abs(z-1.2)<2.03||Math.abs(z-11.68)<1.43)continue;
        brick(x,y,5,9,'#b98250');
        brick(x,y,4,8,j%3?'#ffeaba':'#efd19b');
        ctx.fillStyle='#fff5ce';ctx.fillRect(x+1,y,2,1);
      }
      for(let j=0;j<12;j++){
        const x=X(sign*(3.81+j*.391))-3;
        brick(x,Z(-.54),6,44,j%2?'#e5bb7d':'#eac185');
        for(let k=0;k<3;k++)brick(x,Z(-.54)+k*15,5,13,'#f1cc91');
      }
    }
    const blades=['...2..','1..1.2','.2011.','..00..'],sprout=['..2..','1.1.2','.010.'];
    const lawn=[['#3d9748','#4da941','#afdc54'],['#54a54a','#68b345','#b7da4d']];
    const blossom=['..33..','.3443.','..33..','1.01.2','.1001.'];
    const petals=['#398644','#4eac41','#c0db5c','#fff6bb','#efa235'];
    const stone=['.111.','12221','.000.'];
    const earth=['#dab06a','#fedf97','#ffe9b0'];
    const glints=['#a9da51','#5ca645','#90ce4d','#a3d452'];
    const sands=['#e9c183','#fadd9a','#fee5a2','#e4b87b'];
    for(let j=0;j<19600;j++){
      const x=X(R(-20,20)),y=Z(R(-15.8,19)),k=R(0,1),tone=Math.floor(R(0,4)),flip=rand()<.5;
      const v=sample(x,y);
      if(v===245){
        if(k<.15){ctx.fillStyle=sands[tone];ctx.fillRect(x,y,k<.055?3:2,1)}
        if(k>.982&&sample(x+4,y+2)===245)stamp(x,y,stone,earth);
      }else if(v<150){
        if(k<.21){ctx.fillStyle=glints[tone];ctx.fillRect(x,y,k<.082?2:1,1)}
        if(k>.905&&sample(x+6,y+5)<150){
          if(k>.995)stamp(x,y,blossom,petals,flip);
          else stamp(x,y,k>.952?blades:sprout,lawn[tone%2],flip);
        }
      }
    }
    for(let k=0;k<210;k++){
      const x=R(-10,10),z=R(-13,15);
      if(onTrail(x,z)){
        const y=Z(z),u=X(x),flip=rand()<.5;
        if(sample(u-2,y)===245&&sample(u+3,y+2)===245)stamp(u-2,y,stone,earth,flip);
      }
    }
    for(const [x,z] of [[-6.23,-8.59],[5.82,-8.33],[12.08,-3.89],[-13.05,-3.45],[-13.79,5.3],[14.3,6.6]])
      patch(x+.67,z-.39,3.55,2.59,'#29322947',.06);
    for(const [x,z,w,d,a] of stains){
      patch(x,z,w*1.07,d*1.067,'rgba(28,83,43,'+(a*.373)+')');
      patch(x,z,w,d,'rgba(28,76,39,'+a+')');
    }
  });
  map.magFilter=T.NearestFilter;
  map.minFilter=T.NearestMipmapNearestFilter;
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  const groundMat=new T.MeshLambertMaterial({map});
  function disk(x,z,y,rx,rz){
    const geo=new T.CircleGeometry(1,96);
    const a=geo.attributes.position,uv=geo.attributes.uv;
    for(let j=0;j<a.count;j++){
      const u=a.getX(j)*rx, v=a.getY(j)*rz;
      a.setXYZ(j,u,v,0);
      uv.setXY(j,(22+x+u)/44,(28-z+v)/44);
    }
    const m=mesh(shadows,geo,groundMat,x,y,z);
    m.rotation.x=-Math.PI/2;
    m.receiveShadow=true;
  }
  disk(0,32,0,48,48);
  
}
function district(g,scene){
 const blocks=[],canopies=[],villagers=[];
 const stand=(x,z,dx,dz,tall=4)=>blocks.push({x,z,dx,dz,tall});
 function building(o,x,z,s,rot,w,d){
   const home=put(scene,bake(o),x,0,z,s,rot),c=Math.abs(Math.cos(rot)),t=Math.abs(Math.sin(rot));
   shadow(scene,x+.35,.028,z,w*s*1.52,d*s*1.62,.55).rotation.z=rot;
   stand(x,z,(c*w+t*d)*s*.46,(c*d+t*w)*s*.46,4.9*s);
   canopies.push([home,x,z,s*(w+d)/4,5.1*s]);
 }
 building(makeLab(T),-6.22,-8.83,1.05,.06,7.75,5);
 building(makeShop(T),5.67,-8.15,1.1,-.05,5.91,4.7);
 building(makeHouse(T,0),-13.05,-3.56,1.11,.61,5.1,4);
 building(makeHouse(T,0),12.12,-3.93,1.1,-.52,5.1,4);
 building(makeHouse(T,1),-13.75,5.3,1.17,1.36,5.1,4);
 building(makeHouse(T,0),14.41,6.64,1.26,-1.38,5.1,4);
 building(makeHouse(T,2),-6.85,18.42,1.1,Math.PI-.17,5.1,4);
 building(makeHouse(T,0),7.86,18,1.1,-Math.PI+.14,5.1,4);
 let xx;
 for(let [x,z] of [[-6.22,-8.83],[5.67,-8.15]]) {
   for(let i=0;i<5;i++){
    const c=pick(['#fff4db','#fff4db','#f4d9a9','#e3c59d']);
    box(g,c,x,.029,z+2.69+i*.59,1.77,.055,.555);
    box(g,'#fffadf',x-.45,.06,z+2.71+i*.59,.028,.02,.55)
   }
 }
 function prop(make,x,z,s,rot,width){
  put(g,make(T),x,.018,z,s,rot);shadow(scene,x+.11,.032,z,width*2.6,width*1.38,.4);
  stand(x,z,width*.64,width*.31,make===makeLamp?3.2:1.45)
 }
 prop(makeBike,-4.32,-5.62,.93,.21,1.02);prop(makeBike,7.65,-5.87,.91,-.09,1);
 prop(makeBike,-11.07,4.46,.88,1.68,1);prop(makePost,-7.97,-5.22,1.09,.24,.45);
 prop(makePost,10.28,-1.54,1,-.69,.45);prop(makePost,5.76,14.94,1.04,2.72,.45);
 prop(makeSign,2.31,-5.4,1.03,-.21,.95);prop(makeSign,-4.96,12.48,1.06,.52,.99);
 for(let [x,z,a] of [[-9.3,-4.68,.3],[-2.55,-5.1,0],[9.28,-4.23,-.36],[2.05,-10.56,0],[-9.68,5.7,.38],[9.16,5.73,-.38],[-4.3,15,2.8],[4.3,15,3.2]]){
   prop(makeLamp,x,z,1.06,a,.37)
 }
 function pickets(x1,z1,x2,z2,color='#ffeab7'){
  const h=.75,d=Math.hypot(x2-x1,z2-z1),angle=Math.atan2(x1-x2,z1-z2);
  const n=Math.ceil(d/.385);
  for(let i=0;i<=n;i++){
   const x=x1+(x2-x1)*i/n,z=z1+(z2-z1)*i/n;
   box(g,color,x,h*.5,z,.145,h,.244,angle);
   box(g,'#fff7dc',x,h,z,.157,.071,.251,angle)
  }
  for(let y of [.18,.56])box(g,'#dfa975',(x1+x2)*.5,y,(z1+z2)*.5,.126,.126,d,angle);
  stand((x1+x2)/2,(z1+z2)/2,Math.abs(x1-x2)*.5+.08,Math.abs(z1-z2)*.5+.08,h)
 }
 pickets(-10.18,-2.65,-7.45,-2.65);pickets(-5.02,-2.65,-2.16,-2.65);
 pickets(2.16,-2.65,4.5,-2.65);pickets(6.88,-2.65,9.8,-2.65);
 pickets(-10.1,5.14,-6.24,5.14);pickets(6.3,5.14,10.1,5.14);
 pickets(-9.34,14.53,-4.27,14.53);pickets(4.26,14.53,9.27,14.53);
 for(let sign of [-1,1]){
  for(let j=0;j<6;j++)bush(g,sign*(2.54+j*1.04),-12,.935);
  for(let j=0;j<4;j++)bush(g,sign*(6.79+j*.99),5.49,.815);
  for(let j=0;j<6;j++)bush(g,sign*(5+j*.86),14.95,.96);
  for(let j=0;j<7;j++){
    let x=sign*(3+j*1.22),z=-12.64+Math.max(0,j-4)*.59;
    tree(g,x,z,R(4.65,6.76),0,j%2);stand(x,z,.4,.38)
  }
  for(let j=0;j<6;j++){
   let z=-4.5+j*3;
   tree(g,sign*16.5,z,R(4.87,6.45),0,j%2)
  }
  for(let [x,z,h] of [[11.32,.15,4.17],[11.81,1.89,4.3],[11.82,8.11,4.84],[9.96,9.24,4.46],[11.7,11.41,4.5],[12.58,13.74,5.45]]){
   tree(g,sign*x,z,h,0,1);stand(sign*x,z,.44,.44)
  }
  for(let [x,z,w] of [[3.5,-2.24,1.1],[8.3,-2.16,1.2],[8.3,5.86,1.7],[7.8,13.89,1.75]]){
    box(g,'#83523d',x*sign,.11,z,w*2,.215,.59);
    for(let k=0;k<w*5;k++){
      let n= x*sign-w+.21+k*.39;
      puff(g,'#2a8a43',n,.269,z,.267,.26,.29,true);
      puff(g,k%2?'#ff6464':'#ffeacd',n,.457,z+.029,.172,.164,.177,true);
      puff(g,'#ffcc2d',n,.502,z+.155,.079,.08,.079,true)
    }
  }
 }
 // A small wooden crossing to a hillside lane.
 island(g,0,-.05,-32,10,3.9);
 for(let i=0;i<26;i++){
  let z=-14.8-i*.358;
  box(g,i%3?'#cf9054':'#d59c60',0,.028,z,3.37,.144,.341)
 }
 for(let side of [-1,1]){
   for(let i=0;i<6;i++){
    let x=side*1.6,z=-15-i*1.79;
    box(g,'#894332',x,-.44,z,.25,2.97,.25);
    box(g,'#ecb842',x,1,z,.29,.17,.29)
   }
   for(let y of [.43,.87])box(g,'#ce4636',side*1.6,y,-19.46,.162,.14,9.32);
   for(let j=0;j<4;j++)tree(g,side*(3.26+R(-.4,.64)),-24.04-j*2.88,4.61,-.016,j%2);
   for(let j=0;j<4;j++)tree(g,side*(5.35+R(-.2,.64)),-25.07-j*2.75,5.3,-.016,j%2)
 }
 put(g,makeHouse(T,1),0,.05,-33,1.13,.02);
 for(let i=0;i<18;i++)box(g,i%2?'#ebc27a':'#ecc983',0,.098,-24.35-i*.349,2.73,.015,.351);
 for(let i=0;i<6;i++)tree(g,R(-5.6,5.5),R(-38.5,-35.1),R(5,9));
 // Neighbors patrol the lane. Their sizes and clothing differ from the player.
 for(let i=0;i<3;i++){
   const o=makeTraveler(T,i+1);
   const a=[.74,.86,.77][i];
   o.scale.setScalar(a);scene.add(o);
   const sh=shadow(scene,0,.036,0,a*1.57,a*.98,.46);
   villagers.push({o,sh})
 }
 return {blocks,canopies,villagers,update(t){
    for(let i=0;i<villagers.length;i++){
     const v=villagers[i],f=t*.43+i*2.1;
     const x=i===0?-5.95+Math.cos(f)*2.65:i===1?5.22+1.99*Math.cos(f):.66;
     const z=i===0?-3.79:i===1?-4.04:-9.65+3.11*Math.cos(f);
     v.o.position.set(x,.042,z);v.sh.position.set(x,.036,z);
     let a=Math.tanh(Math.sin(f)*4);
     v.o.rotation.y=i===2?(a+1)*1.58:-a*1.4;
     v.o.userData.animate(t*.69,Math.abs(a)*.79)
    }
 }}
}
