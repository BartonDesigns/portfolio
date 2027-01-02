import * as T from './vendor/three.module.min.js';
import {makeGarden,paint,shadow} from './garden.js?v=5';
import {actor} from './heroes.js?v=5';
import {treasure} from './treasure.js?v=6';
import {createLCDPalette} from './lcd-palette.js';
import {categories,positions as order} from './state.js?v=6';

const $=id=>document.getElementById(id), clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const {sin,cos,abs,PI,hypot,max,min}=Math;
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;

const colors=['#59f4ff','#ff7eb4','#bf9bff','#ffcb37','#65e67d','#55efd0'];
let twinkle;
function stage(k){
 const group=new T.Group(),stand=new T.Group(),gift=treasure(k);
 group.add(stand,gift);
 const ink='#262345',rim='#755472',gold='#ffcc54',white='#fff6ce',col=colors[k];
 // Individually painted enamel, brass bands and studs around the drum.
 const side=paint(240,19,(r,o,l)=>{
  r(0,0,240,19,ink);r(0,2,240,14,rim);
  r(0,2,240,3,white);r(0,4,240,2,'#ce8962');
  r(0,7,240,6,'#373651');r(0,14,240,2,'#e59a57');r(0,14,240,1,gold);
  for(let j=0;j<240;j+=12){
   r(j+1,7,9,5,col);r(j+1,7,9,1,'#fffbd4');r(j,12,11,1,ink);
   r(j+11,8,1,2,gold)
  }
 });
 const top=paint(96,96,(r,o,l)=>{
  for(let [radius,c] of [[48,ink],[46,white],[42,gold],[41,rim],[39,ink],[36,col],[33,white],[32,col]])o(48,48,radius,radius,c);
  for(let i=0;i<12;i++){
   let a=i*PI/6;o(48+cos(a)*43,48+sin(a)*43,2,2,rim);o(48+cos(a)*43,47+sin(a)*43,1,1,white)
  }
  o(48,48,27,27,'#fff8db60');o(48,48,18,14,'#35295845')
 });
 const cylinder=new T.Mesh(new T.CylinderGeometry(1.43,1.43,.56,40,1,true),new T.MeshBasicMaterial({map:side}));
 cylinder.position.y=.30;stand.add(cylinder);
 const plate=new T.Mesh(new T.CircleGeometry(1.438,48),new T.MeshBasicMaterial({map:top}));
 plate.rotation.x=-PI/2;plate.position.y=.582;stand.add(plate);
 shadow(stand,.05,.06,3.36,3.35);
 if(!twinkle)twinkle=paint(13,17,(r,o,l)=>{
   r(5,3,3,11,'#ffdf56');r(3,7,7,3,'#ffdf56');r(6,0,1,17,'#ffea8b');r(0,8,13,1,'#ffea8b');
   r(5,6,3,5,'#fff');r(4,7,5,3,'#fff')
 });
 const stars=[];
 for(let i=0;i<(k?4:9);i++){
   const o=new T.Sprite(new T.SpriteMaterial({map:twinkle,transparent:true,depthWrite:false}));group.add(o);stars.push(o)
 }
 return {group,stand,plate,cylinder,gift,stars,k,alive:true,lift:0,hop:-20}
}
export function initEngine(buttons,focusPrize){
 const canvas=$('scene'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 const scene=new T.Scene(),plaza=new T.OrthographicCamera(),walk=new T.PerspectiveCamera(55,1,.075,148);
 const gardenCache=new Map(),hero=actor('player'),friend=actor('pet');
 scene.add(hero,friend);scene.background=new T.Color('#338fe1');
 const slots=categories.map((_,i)=>stage(i));
 for(let s of slots)scene.add(s.group);
 const palette=createLCDPalette(scene);
 palette.attach(scene);
 const target=new T.Vector3(),coord=new T.Vector3();
 const keys=new Set(),stick=$('stick'),knob=stick.firstElementChild,selector=$('selector');
 let W,H,A,X,Y,tilt,vertical,centerY,narrow,garden,cam=plaza;
 let exploring=false,first=false,clock=0,yaw=0,pitch=0,drag=null,hover=-1,focus=-1,locked=-1;
 let x=0,z=0,pX=0,pZ=0,walkX=0,walkZ=0,lastFace='up',moving=false;
 let blocks=[],activeTalk=null,swallow=0,playerBounce=-10,shown=false,loss=false;
 const safe=() => {const css=getComputedStyle($('sound').parentElement);return Math.max(0,(parseFloat(css.top)||0)-.03*H)};
 const panel=$('explore');
 function baseCamera(){
  plaza.left=-X/2;plaza.right=X/2;plaza.top=Y/2;plaza.bottom=-Y/2;
  plaza.near=.1;plaza.far=120;plaza.updateProjectionMatrix();
  const offset=(.5-centerY)*vertical;
  const dist=39;
  plaza.position.set(0,sin(tilt)*dist,offset+cos(tilt)*dist);
  plaza.lookAt(0,0,offset);plaza.updateMatrixWorld();
 }
 function setSize(){
  W=innerWidth;H=innerHeight;A=W/H;
  const was=narrow;narrow=A<1.06;
  const ratio=min(devicePixelRatio||1,2.5,max(1,Math.sqrt(3200000/(W*H))));
  renderer.setPixelRatio(ratio);renderer.setSize(W,H,false);
  if(winRenderer)sizeReward();
  if(!gardenCache.has(narrow)){
   const village=makeGarden(narrow);
   palette.attach(village.group);
   gardenCache.set(narrow,village)
  }
  if(garden)scene.remove(garden.group);
  garden=gardenCache.get(narrow);scene.add(garden.group);
  const safeTop=safe()/H;
  X=narrow?max(12.9,20.25*A):min(27,max(25,15.5*A));
  Y=X/A;
  vertical=narrow?max(36.2,Y*1.21):max(min(33.1,Y*2.02),Y*1.32);
  tilt=Math.asin(Y/vertical);centerY=narrow?.53:.546;
  baseCamera();
  // All saved spot IDs are independent of the camera and station positions.
  const tablet=A>=.625&&W>=490;
  const rear=(tablet?.351:.401)+safeTop*.24,front=tablet?.647:.659;
  blocks=[...garden.blocks];
  for(const [i,k] of order.entries()){
   let s=slots[k],back=narrow&&(k===2||k===3||k===5);
   const px=narrow?[.5,.178,.178,.822,.822,.5][k]:[.126,.302,.5,.655,.786,.917][i];
   const py=narrow?(back?rear:front):centerY+[.064,.032,0,.026,.046,.064][i];
   const scale=narrow?min(X*(back?.076:.073),Y*(back?.054:.052)):min(X*(k===0?.044:i<2?.042:.038),Y*(k===0?.072:.065));
   s.r=scale*(k===0?1.11:1);s.px=px;s.py=py;
   s.x=(px-.5)*X;s.z=(py-centerY)*vertical;
   s.group.position.set(s.x,0,s.z);
   s.stand.scale.set(s.r,s.r,s.r);
   s.h=scale*(k===0?1.29:1.055);
   if(narrow&&k===0)s.h=min(s.h,Y*(tablet?.059:.0465));
   if(narrow&&H<660)s.h*=.93;
   s.level=.62*s.r+(narrow?.19:.15)*scale/cos(tilt)+s.h/cos(tilt);
   const btn=buttons[k],labelY=py+(narrow?.022:.031);
   const full=labelY-py+(s.level*cos(tilt)+s.h)/Y+.014;
   const bw=narrow?min(.306,.277/A):min([.16,.155,.16,.122,.123,.126][i],340/W);
   btn.style.cssText+=';--px:'+100*px+'%;--py:'+100*labelY+'%;--bw:'+bw*100+'%;--extent:'+full*100+'vh';
   btn.classList.toggle('rear',!!back);
   blocks.push([s.x,s.z,s.r*1.42,s.r*1.42,true])
  }
  const feet=narrow&&!tablet?.874:.894;
  const posZ=(feet-centerY)*vertical;
  $('hint').style.top=(feet-(narrow?.042:.05))*100+'%';
  if(!exploring||was!==narrow){
   x=0;z=posZ;pX=x-1.62;pZ=z+.22;lastFace='up';yaw=0;pitch=0;locked=-1
  }
  const size=exploring?1:narrow?min(Y*.052,X*.096):min(Y*.066,X*.05);
  hero.scale.setScalar(size);friend.scale.setScalar(size*1.11);
  if(!exploring){pX=x-(tablet&&narrow?1.13:1.35)*size;pZ=z-(tablet&&narrow?.55:.08)}
  walk.fov=narrow?71:55;walk.aspect=A;walk.updateProjectionMatrix();
  frameNeeded=true
 }
 function resetStick(){walkX=walkZ=0;knob.style.transform='none'}
 function stop(){keys.clear();resetStick();drag=null;moving=false}
 function stickMotion(e){
  const r=stick.getBoundingClientRect(),ux=(e.clientX-r.left-r.width/2)/(.33*r.width),uz=(e.clientY-r.top-r.height/2)/(.33*r.height);
  const d=max(1,hypot(ux,uz));walkX=ux/d;walkZ=uz/d;
  knob.style.transform='translate('+walkX*.28*r.width+'px,'+walkZ*.28*r.height+'px)'
 }
 stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);stickMotion(e)};
 stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))stickMotion(e)};
 stick.onlostpointercapture=resetStick;
 addEventListener('blur',stop);
 addEventListener('keydown',e=>{
  if(!exploring||e.ctrlKey||e.metaKey||e.altKey||shown||$('book').open)return;
  if(e.key.startsWith('Arrow'))e.preventDefault();keys.add(e.key.toLowerCase())
 });
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
 function setView(fp){
  first=fp;hero.visible=!fp;panel.classList.toggle('first',fp);
  $('pointofview').textContent=fp?'Third person':'First person';
  pitch=first?.052:0;locked=-1;stop()
 }
 $('pointofview').onclick=()=>setView(!first);
 function choose(k,inspect=false){
  if(k===focus&&!inspect)return;
  focus=k;focusPrize(k,inspect);selector.hidden=k===-1
 }
 function explore(on){
   exploring=on;cam=on?walk:plaza;
   setView(false);choose(-1);hover=-1;
   $('interact').hidden=true;activeTalk=null;
   if(on){x=0;z=narrow?10.7:9.2;pX=-1.24;pZ=z+.3;yaw=0;lastFace='up'}
   scene.fog=on?new T.Fog(0xbadef2,22,49):null;
   setSize()
 }
 function movement(dt){
   const u=+keys.has('d')-keys.has('a')+walkX,v=+(keys.has('s')||keys.has('arrowdown'))-(keys.has('w')||keys.has('arrowup'))+walkZ;
   const turn=+keys.has('arrowleft')-keys.has('arrowright');
   const d=hypot(u,v),step=dt*4.7/max(1,d);
   moving=d>.03;
   if(turn||moving)locked=-1;
   if(moving)lastFace=abs(u)>abs(v)?(u>0?'right':'left'):(v>0?'down':'up');
   yaw+=turn*dt*1.84;
   let ax=clamp(x+(u*cos(yaw)+v*sin(yaw))*step,-14.38,14.38);
   let az=clamp(z+(v*cos(yaw)-u*sin(yaw))*step,garden.river-8.3,15.1);
   const river=garden.river;
   if(abs(az-river)<2.68&&abs(ax)>1.29){
    if(abs(z-river)<2.68)ax=clamp(ax,-1.28,1.28);
    else az=river+Math.sign(z-river)*2.68
   }
   for(const [bx,bz,w,h,circle] of blocks){
     const dx=ax-bx,dz=az-bz,r=w+.29,f=h+.29;
     if(abs(dx)>r||abs(dz)>f)continue;
     if(circle){const len=hypot(dx,dz);if(len<r&&len>.0001){ax=bx+dx*r/len;az=bz+dz*r/len}}
     else if(r-abs(dx)<f-abs(dz))ax=bx+(dx<0?-r:r);else az=bz+(dz<0?-f:f)
   }
   x=ax;z=az;
   const follow=1-Math.exp(-dt*6.8);
   pX+=(x-1.34*cos(yaw)+.62*sin(yaw)-pX)*follow;
   pZ+=(z+1.34*sin(yaw)+.62*cos(yaw)-pZ)*follow;
   const high=abs(z-river)<3.32&&abs(x)<1.55?.095:0;
   if(first){
     cam.position.set(x,1.64+high+(moving&&!calm?.033*sin(clock*13):0),z);
     cam.rotation.set(pitch,yaw,0,'YXZ')
   }else{
     const angle=clamp(.452-pitch,.14,1.22),range=narrow?6.95:7.65;
     cam.position.set(x+sin(yaw)*cos(angle)*range,.9+high+range*sin(angle),z+cos(yaw)*cos(angle)*range);
     cam.rotation.set(-angle,yaw,0,'YXZ')
   }
   cam.updateMatrixWorld();
   const place=abs(z-river)<2.53?'Petal Bridge':z<river?'Orchard Lane':z<garden.hz+2.5?'Market Walk':z>11.9?'South Garden':'Sunleaf Square';
   if($('place').textContent!==place)$('place').textContent=place
 }
 function placeActors(t){
  const bridgeY=(a,b)=>abs(b-garden.river)<3.3&&abs(a)<1.6?.114:.035;
  hero.position.set(x,bridgeY(x,z),z);hero.userData.update(t,lastFace,exploring&&moving);
  friend.position.set(pX,bridgeY(pX,pZ)+sin(PI*clamp((t-playerBounce)/.5,0,1))*.58,pZ);
  friend.userData.update(t,exploring&&moving?lastFace:'down',exploring&&moving);
  garden.update(t,cam,exploring,x,z,first)
 }
 function items(t,dt){
   for(const s of slots){
     const dx=cam.position.x-x,dz=cam.position.z-z,p=((s.x-x)*dx+(s.z-z)*dz)/(dx*dx+dz*dz+.0001);
     s.group.visible=!(exploring&&!first&&p>.02&&p<1.18&&hypot(s.x-x-dx*p,s.z-z-dz*p)<1.55*s.r+.29);
     if(!s.group.visible)continue;
     const focusOn=(exploring?focus:hover)===s.k;
     s.lift+=((focusOn?1:0)-s.lift)*(1-Math.exp(-14*dt));
     const y=exploring?max(1.53,s.r*.59+s.h+.30):s.level;
     const height=y+(calm?0:.062*sin(t*2.22+1.7*s.k)+.12*s.lift+.45*sin(PI*clamp((t-s.hop)/.5,0,1)));
     s.gift.position.y=height;
     s.gift.scale.setScalar(s.h*(1+.046*s.lift));
     s.gift.quaternion.copy(cam.quaternion);
     if(!calm)s.gift.rotateY(.115*sin(t*1.4+s.k*1.42));
     if(s.alive)s.gift.userData.update(t);
     s.stars.forEach((star,i)=>{
       star.visible=s.alive;
       const angle=2*PI*(i/s.stars.length)+t*.34;
       const scale=s.r*(.07+.19*Math.pow(.5+.5*sin(t*3.89+i*7.32),4));
       star.position.set(sin(angle)*s.h*1.19,height+cos(angle)*s.h*1.05,.23);
       star.scale.set(scale,1.3*scale,1)
     })
   }
 }


 const project=(x,y,z)=>coord.set(x,y,z).project(cam);
 function pick(px,py,manual=false){
  let best=-1,dist=Infinity;
  if(z<garden.hz+1.12)return -1;
  for(const s of slots){
    let d=hypot(x-s.x,z-s.z);
    if(!s.group.visible||d>16)continue;
    const center=project(s.x,s.gift.position.y,s.z);
    if(center.z>1||center.z<0)continue;
    const u=(1+center.x)*W/2,v=(1-center.y)*H/2;
    const r=H/2*cam.projectionMatrix.elements[5]*s.h/max(.1,-target.set(s.x,s.gift.position.y,s.z).applyMatrix4(cam.matrixWorldInverse).z);
    const base=project(s.x,.37,s.z),by=H*(1-base.y)/2;
    if(u<-.5*r||u>W+.5*r||v-r>H||by+r<0)continue;
    s.ux=u;s.uy=v-r;
    if(!manual&&locked===s.k)return s.k;
    let diff=hypot(px-u,max(0,v-py,py-by))/max(24,r);
    if(manual){
      if(diff>1.28)continue;
      diff+=d*.015
    }else if(first){
      if(diff>1.19&&hypot(px-u,py-v)>min(W,H)*.095&&(d>3||abs(px-u)>r*1.45))continue;
      diff+=d*.025
    }else{
      diff=d-1.4*s.r;if(diff>1.62)continue
    }
    if(diff<dist){dist=diff;best=s.k}
  }
  return best
 }
 function updateFocus(inspect=false){
   let talk=null;
   const hints=[['Mina','The foil bags open right away. The diamonds wait until the end of the show.'],['Jo','Jumbo Rips open one pack. Each of the five Terastal Fest hits opens two!'],['Sol','The cherry trees along Petal Bridge bloom every spring.']];
   garden.people.forEach(({a},i)=>{if(hypot(a.position.x-x,a.position.z-z)<1.82)talk=hints[i]});
   if(!talk&&hypot(x-1.52,z-garden.hz-2.39)<1.5)talk=['Read sign','North across Petal Bridge to Orchard Lane. South to Sunleaf Square.'];
   if(!talk&&hypot(x-garden.hx,z-garden.hz-2)<1.82)talk=['Card shop','The shopkeeper is in the square today. Tap a prize to see what’s inside.'];
   if(!talk&&hypot(x+garden.hx,z-garden.hz-2)<1.82)talk=['Village clinic','Your companion is feeling great today!'];
   const selected=talk&&locked<0?-1:pick(W/2,H/2);
   if(locked!==selected)locked=-1;
   choose(selected,inspect&&selected!==-1);
   const prompt=$('interact');
   if(activeTalk!==talk?.[0]){
     activeTalk=talk?.[0];prompt.textContent=activeTalk||'';
     prompt.classList.remove('talking');
     prompt.onclick=!talk?null:()=>{prompt.textContent=prompt.classList.toggle('talking')?talk[1]:talk[0]}
   }
   prompt.hidden=!talk||focus!==-1;
   if(focus>=0){
    let s=slots[focus];
    selector.style.transform='translate('+Math.round(clamp(s.ux,14,W-14))+'px,'+Math.round(clamp(s.uy-28,70,H-40))+'px)'
   }
 }
 canvas.onpointerdown=e=>{
   if(shown||e.button!==0)return;
   canvas.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,px:e.clientX,py:e.clientY,yaw,pitch,moved:false}
 };
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.px,dy=e.clientY-drag.py;
  if(!drag.moved&&abs(dx)+abs(dy)<7)return;
  drag.moved=true;locked=-1;
  if(exploring){
    yaw=drag.yaw+dx/W*(narrow?2.22:3.36);
    pitch=clamp(drag.pitch+dy/H*1.58,first?-.95:-.72,first?.9:.31)
  }
 };
 canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(drag.moved)swallow=performance.now()+60;
  else if(exploring){
    locked=pick(e.clientX,e.clientY,true);updateFocus(locked>=0)
  }else{
   const p=project(pX,.65,pZ);if(hypot((1+p.x)*W/2-e.clientX,(1-p.y)*H/2-e.clientY)<H*.095)playerBounce=clock
  }
  drag=null
 };
 canvas.onpointercancel=()=>{drag=null};
 let winRenderer,winScene,winCam,award,when;
 const awards=new Map();
 function sizeReward(){
   winRenderer.setPixelRatio(min(devicePixelRatio||1,2.5,max(1,Math.sqrt(3000000/(W*H)))));
   winRenderer.setSize(W,H,false);winCam.left=-A;winCam.right=A;winCam.updateProjectionMatrix()
 }
 function winFrame(t){
   const elapsed=max(0,(t-when)*.001),a=calm?1:min(1,elapsed/.68),e=(1-a)**3;
   const size=min(.408,A*.714)*(1-e*.83+sin(PI*a)*.135);
   award.scale.setScalar(size);
   award.rotation.set(0,PI*2*e+(calm?0:sin(elapsed*2.6)*.26),calm?0:.058*sin(elapsed*2.73));
   award.position.y=calm?0:.021*sin(elapsed*4.6);award.userData.update(calm?0:elapsed);
   winRenderer.render(winScene,winCam)
 }
 function show(k){
  if(!winRenderer){
   winRenderer=new T.WebGLRenderer({canvas:$('prize'),alpha:true,antialias:true});
   winCam=new T.OrthographicCamera(-A,A,1,-1,.01,8);winCam.position.z=3;winScene=new T.Scene();sizeReward()
  }
  if(award)winScene.remove(award);
  if(!awards.has(k))awards.set(k,palette.attach(treasure(k)));
  award=awards.get(k);winScene.add(award);stop();shown=true;when=performance.now();winFrame(when)
 }
 let prev=0,fence=null,frameNeeded=true;
 const gl=renderer.getContext();
 function frame(ms){
   requestAnimationFrame(frame);
   if(document.hidden||loss||$('book').open)return;
   const dt=min(.084,(ms-prev)/1000);
   if(!frameNeeded&&dt<1/(exploring||shown?61:34))return;
   if(shown){prev=ms;winFrame(ms);return}
   if(fence){
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED&&!frameNeeded)return;
    gl.deleteSync(fence);fence=null
   }
   prev=ms;clock+=dt;
   const t=calm?0:clock;
   if(exploring)movement(dt);
   placeActors(t);items(t,dt);
   if(exploring)updateFocus();
   renderer.render(scene,cam);
   frameNeeded=false;
   if(!gl.isContextLost()){fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}
 }
 addEventListener('resize',setSize);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fence=null;loss=true;stop()});
 canvas.addEventListener('webglcontextrestored',()=>{loss=false;setSize()});
 scene.fog=null;setSize();frame(performance.now());
 return {
  explore,show,pauseInput:stop,hover(k){hover=k},prevent(){return performance.now()<swallow},
  setLCD(enabled){palette.setLCD(enabled);frameNeeded=true},
  setCounts(arr){slots.forEach((s,i)=>{
    s.gift.visible=s.alive=arr[i]>0;
    s.cylinder.material.color.set(s.alive?0xffffff:0x848592);s.plate.material.color.copy(s.cylinder.material.color)
  })},
  bounce(k){slots[k].hop=playerBounce=clock},hide(){shown=false;playerBounce=clock;frameNeeded=true},
  get exploring(){return exploring}
 }
}

