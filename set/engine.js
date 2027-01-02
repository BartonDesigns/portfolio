import {makeDisplay} from './lcd.js?v=2';
import {makeTraveler} from './traveler.js?v=2';
import * as T from './vendor/three.module.min.js';
import {makeWorld,makePad,shadow} from './world.js?v=2';
import {makeLoot} from './loot.js?v=2';
import {categories as cats} from './state.js?v=2';
const $=s=>document.getElementById(s);
const clamp=(a,l,h)=>Math.min(h,Math.max(l,a));
const vec=()=>new T.Vector3();
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
export function initEngine(buttons,focusPrize){
 let canvas=$('scene'),gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
 if(!gl)throw Error('No WebGL2');
 let renderer=new T.WebGLRenderer({canvas,context:gl,antialias:false,alpha:false});
 const display=makeDisplay(renderer);
 let scene=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.1,235);
 const {pet,shade,update,village}=makeWorld(scene);
 // Keep a color and depth buffer for the village when the tracking camera is still.
 // Only characters, particles and collectibles need a fresh geometry pass then.
 scene.traverse(o=>o.layers.enable(1));
 for(const obj of [pet,shade,...village.villagers.flatMap(v=>[v.o,v.sh])]){
   obj.traverse(o=>o.layers.disable(1))
 }
 scene.traverse(o=>{if(!o.layers.isEnabled(1)||o.isLight||o.isPoints)o.layers.enable(2)});
 let staticPass=null,still=false, gpuFence=null;
 const screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{base:{value:null},distanceMap:{value:null}},depthTest:true,depthWrite:true,
  vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 vUv; uniform sampler2D base;uniform sampler2D distanceMap;
   void main(){gl_FragDepth=texture2D(distanceMap,vUv).x;gl_FragColor=texture2D(base,vUv);
   #include <colorspace_fragment>
   }`
 }));
 screen.renderOrder=-999;screen.frustumCulled=false;screen.layers.set(2);scene.add(screen);
 function drawWorld(){
  const useStill=!explore&&Math.abs(yaw)+Math.abs(tilt)<.0003;
  if(useStill){
   const {width:w,height:h}=display.target;
   if(!staticPass||w!==staticPass.width||h!==staticPass.height){
     staticPass?.dispose();
     staticPass=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h),samples:0});
     screen.material.uniforms.base.value=staticPass.texture;
     screen.material.uniforms.distanceMap.value=staticPass.depthTexture;
     still=false
   }
   if(!still){
     renderer.setRenderTarget(staticPass);cam.layers.set(1);
     renderer.render(scene,cam);renderer.setRenderTarget(null);still=true
   }
   cam.layers.set(2)
  }else {still=false;cam.layers.set(0)}
  display.render(scene,cam)
 }
 const hero=makeTraveler(T);
 const playerShadow=shadow(scene,0,.046,0,1.56,1.1,.46);
 let stepStrength=0, facing=Math.PI, firstPerson=false, blend=0,origin=new T.Vector3(),originQ=new T.Quaternion();
 scene.add(hero);
 const marker=$('place'), viewpoint=$('pointofview');
 function changeView(){
   firstPerson=!firstPerson;
   viewpoint.textContent=firstPerson?'Third person':'First person';
   hero.visible=!firstPerson;
   playerShadow.visible=!firstPerson;
   targetTilt=firstPerson?(portrait?-.16:.085):0;
   tilt=targetTilt;blend=1;locked=-1;
   $('explore').classList.toggle('first',firstPerson)
 }
 viewpoint.onclick=changeView;
 let slots=cats.map((c,i)=>{
  let pad=makePad(scene,c.glow),item=makeLoot(T,i);scene.add(item);
  return {pad,item,control:buttons[i],sx:0,sy:0,scale:1,fly:0,hot:0,alive:true}
 });
 scene.traverse(o=>{if(!o.layers.isEnabled(1))o.layers.enable(2)});
 let W,H,A,portrait,baseY,baseZ,basePitch,fov,dist,petX,petZ,petS,now=0,jumped=-10,explore=false;
 let yaw=0,tilt=0,targetYaw=0,targetTilt=0,drag=null,hovered=-1;
 let active=-1,locked=-1;
 let ax=0,az=0,walkX=0,walkZ=0,lastWalk=0;
 const keys=new Set();
 const stick=$('stick'),knob=stick.firstElementChild;
 function moveJoystick(e){
   const r=stick.getBoundingClientRect(),u=(e.clientX-r.left-r.width/2)/(.34*r.width),v=(e.clientY-r.top-r.height/2)/(.34*r.height);
   const mag=Math.max(1,Math.hypot(u,v));walkX=u/mag;walkZ=v/mag;
   knob.style.transform='translate('+walkX*r.width*.28+'px,'+walkZ*r.width*.28+'px)';
 }
 function stopStick(){walkX=walkZ=0;knob.style.transform='none'}
 stick.addEventListener('pointerdown',e=>{stick.setPointerCapture(e.pointerId);moveJoystick(e)});
 stick.addEventListener('pointermove',e=>{if(stick.hasPointerCapture(e.pointerId))moveJoystick(e)});
 stick.addEventListener('lostpointercapture',stopStick);
 addEventListener('keydown',e=>{if(explore&&!win&&!$('book').open&&!e.altKey&&!e.metaKey&&!e.ctrlKey){keys.add(e.key.toLowerCase());if(e.key.startsWith('Arrow'))e.preventDefault()}});
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
 function pauseInput(){keys.clear();stopStick();drag=null}
 addEventListener('blur',pauseInput);
 let lastFrame=0,prizeTime=0,win=false,winK=0;
 const drawn=new T.Vector3(),center=vec(),look=vec();
 let stored=new Map();
 const rayAt=(x,y)=>{
  const ray=vec().set(x*2-1,1-y*2,.45).unproject(cam).sub(cam.position).normalize();
  return cam.position.clone().addScaledVector(ray,-cam.position.y/ray.y)
 };
 function point(t){return drawn.copy(t).project(cam)}
 function adjust(){
  still=false;
  W=innerWidth;H=innerHeight;A=W/H;portrait=A<=1.1;
  display.resize(W,H);
  if(prizeRenderer)sizePrize();
  const fy=portrait?clamp(1.44-.74*(A-.45),.93,1.48):clamp(1.135/A,.45,1.02);
  const horizon=portrait?.08:clamp(-.085+(A-1.4)*.24,-.1,.11);
  fov=2*Math.atan(fy/2);dist=portrait?15:17.9;
  basePitch=Math.atan((.5-horizon)*fy);
  baseY=dist*Math.tan(basePitch+Math.atan(((portrait?.55:.542)-.5)*fy));baseZ=dist;
  const trackPad=A>.625&&portrait;
  const insets=getComputedStyle($('hud'));
  const safeTop=(parseFloat(insets.top)||0)/H, safeBottom=(parseFloat(insets.bottom)||0)/H;
  const topLine=(trackPad?.363:H<680?.393:.413)+Math.max(0,safeTop-.017)*.86;
  const bottomLine=(trackPad?.635:.659)-Math.max(0,safeBottom-.02)*.47;
  if(portrait){
    // Keep both rows inside the clearing irrespective of the camera frustum.
    const slope=y=>Math.tan(basePitch+Math.atan((y-.5)*fy));
    baseY=6.75/(1/slope(topLine)-1/slope(bottomLine));
    baseZ=4.85+baseY/slope(bottomLine);
  }
  if(explore){
   cam.fov=portrait?72:54;cam.aspect=A;cam.updateProjectionMatrix();
   return
  }
  yaw=tilt=targetTilt=targetYaw=0;ax=0;az=baseZ*.57;
  cam.fov=fov*180/Math.PI;cam.aspect=A;cam.updateProjectionMatrix();cameraPose(0);
  // Display order is independent from permanent category IDs in the save file.
  const layout=portrait?[2,3,1,0,4]:[2,1,0,3,4];
  for(let i=0;i<5;i++){
   const s=slots[layout[i]], rear=portrait&&i<2;
   const x=portrait?(rear?[.272,.728][i]:[.177,.5,.823][i-2]):.5+.186*(i-2);
   const y=portrait?(rear?topLine:bottomLine):.51+.046*Math.abs(i-2);
   let p=rayAt(x,y),vis=rayAt(1,y).x*2;
   s.sx=p.x;s.sz=p.z;
   s.scale=portrait?Math.min(vis*(rear?.079:.0605),vis/A*(rear?.044:.038)):Math.min(vis*.0333,vis/A*.062);
   s.factor=portrait?clamp(.73/A,1.16,1.5):1.245;
   if(layout[i]===0){s.scale*=portrait?1.065:1.10;s.factor*=portrait?1.08:1.11}
   s.pad.group.position.copy(p);s.pad.group.scale.setScalar(s.scale);
   s.width=portrait?Math.min(W*(rear?.393:.305),H*(rear?.277:.27)):Math.min(W*.151,268);
   if(layout[i]===0&&!portrait)s.width*=1.09;
   s.control.style.setProperty('--plate',s.width+'px');
   s.plateHeight=s.control.querySelector('.plate').offsetHeight;
   s.lastX=s.lastY=null;
  }
  const foot=portrait?(H<755?.87:.876)-safeBottom*.65:.945-safeBottom*.52;
  const heroAt=rayAt(.5,foot),meter=rayAt(1,foot).x*2/A;
  const size=Math.min(1.46,meter*(portrait?.060:.117));
  hero.position.copy(heroAt);hero.position.y=.039;hero.scale.setScalar(size);hero.rotation.y=Math.PI-.15;
  playerShadow.position.set(heroAt.x,.046,heroAt.z);playerShadow.scale.setScalar(size);
  petS=size*.63;petX=heroAt.x-size*.98;petZ=heroAt.z-.19*size;
  pet.scale.setScalar(petS);shade.scale.setScalar(petS);
  pet.position.set(petX,.037,petZ);shade.position.set(petX,.037,petZ);
  ax=heroAt.x;az=heroAt.z;
  if(!portrait&&A<1.3)hero.scale.multiplyScalar(.88);
  $('hint').style.left=(.5+.091/A)*100+'%';
  $('hint').style.top=(foot-.082)*100+'%';
  tick(0,now);
 }
 function cameraPose(dt){
  let sm=1-Math.exp(-dt*12);
  yaw+=(targetYaw-yaw)*sm;tilt+=(targetTilt-tilt)*sm;
  if(explore){
    const u=walkX+Number(keys.has('d'))-Number(keys.has('a'));
    const v=walkZ+Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
    targetYaw+=dt*1.95*(Number(keys.has('arrowleft'))-Number(keys.has('arrowright')));
    const length=Math.hypot(u,v),speed=4.25*dt/Math.max(1,length);
    const stepX=(u*Math.cos(yaw)+v*Math.sin(yaw))*speed;
    const stepZ=(v*Math.cos(yaw)-u*Math.sin(yaw))*speed;
    let x=clamp(ax+stepX,-11.74,11.74),z=clamp(az+stepZ,-29.8,16.43);
    if(z< -11.1&&Math.abs(x)>1.31){
      if(az>=-11.1)z=-11.1;
      else x=clamp(x,-1.306,1.306)
    }
    for(const ob of village.blocks){
      const w=ob.dx+.33,h=ob.dz+.32,dx=x-ob.x,dz=z-ob.z;
      if(Math.abs(dx)<w&&Math.abs(dz)<h){
        if(w-Math.abs(dx)<h-Math.abs(dz))x=ob.x+(dx<0?-w:w);
        else z=ob.z+(dz<0?-h:h)
      }
    }
    for(const s of slots){
     const dx=x-s.sx,dz=z-s.sz,d=Math.hypot(dx,dz),edge=s.scale*1.73+.28;
     if(d<edge&&d>.001){x=s.sx+dx*edge/d;z=s.sz+dz*edge/d}
    }
    const walk=Math.hypot(ax-x,az-z);
    stepStrength+=(Math.min(1,walk/Math.max(.001,dt*2.61))-stepStrength)*sm;
    if(length>.01||keys.has('arrowleft')||keys.has('arrowright'))locked=-1;
    if(length>.01){
      let a=Math.atan2(stepX,stepZ)-facing;
      facing+=Math.atan2(Math.sin(a),Math.cos(a))*sm
    }
    ax=x;az=z;
    lastWalk+=dt*Math.min(1,length)*10;
    const onBridge=z< -14.64;
    const floor=onBridge?.104:.035;
    const size=hero.scale.x;
    hero.position.set(x,floor,z);hero.rotation.y=facing;
    playerShadow.position.set(x,floor+.01,z);
    const qx=x+.96*size*Math.cos(facing)-.47*size*Math.sin(facing),qz=z-.96*size*Math.sin(facing)-.47*size*Math.cos(facing);
    petX+=(qx-petX)*sm*.58;petZ+=(qz-petZ)*sm*.58;
    pet.position.set(petX,floor+.12*stepStrength*Math.abs(Math.sin(lastWalk*.95)),petZ);
    shade.position.set(petX,floor+.01,petZ);
    pet.rotation.y=facing;
    let nearby=null;
    const neighbors=['Mika','Jun','Kit'];
    for(let i=0;i<village.villagers.length;i++){
     const a=village.villagers[i].o;
     if(Math.hypot(x-a.position.x,z-a.position.z)<2.38)nearby={title:'Talk to '+neighbors[i],line:[
      'I keep a log of every find. Hold an item in the square to mark its exact number.',
      'The blue shop sells card sleeves. I always carry three when I rip Prismatic packs!',
      'Follow the bridge to the grove. My little sprout bird loves the shade up there.'
     ][i]}
    }
    if(!nearby){
     if(Math.hypot(x-2.3,z+5.4)<2.1)nearby={title:'Read sign',line:'North to Grove Trail across Willow Bridge. South to Sunleaf Square and Cottage Lane.'};
     else if(Math.hypot(x+6.2,z+5.45)<2.9)nearby={title:'Village clinic',line:'Your little companion is happy and healthy. Off you go!'};
     else if(Math.hypot(x-5.6,z+5.2)<2.4)nearby={title:'Card shop',line:'We’re out in the square for the show. Check the logbook for the latest counts.'}
    }
    const prompt=$('interact');
    if(prompt.dataset.key!==(nearby?.title||'')){
      prompt.hidden=!nearby;prompt.textContent=nearby?.title||'';prompt.dataset.key=nearby?.title||'';
      prompt.onclick=nearby?()=>{prompt.classList.toggle('talking');prompt.textContent=prompt.classList.contains('talking')?nearby.line:nearby.title}:null;
      prompt.classList.remove('talking')
    }
    const local=onBridge?'Willow Bridge':z< -5.15?(x>2?'Market Lane':x< -2?'Research Lab':'North Lane'):z>9.44?'Cottage Lane':'Sunleaf Square';
    const place=z< -23.8?'Grove Trail':local;
    if(marker.textContent!==place)marker.textContent=place;
    if(firstPerson){
      cam.position.set(x,floor+1.68+(reduce?0:.04*Math.sin(lastWalk)),z);
      cam.rotation.set(-.12+tilt,yaw,0,'YXZ')
    }else{
      let theta=clamp(.472-tilt,.13,1.22),dist=portrait?5.57:7.1;
      cam.position.set(x+Math.sin(yaw)*Math.cos(theta)*dist,floor+.86+Math.sin(theta)*dist,z+Math.cos(yaw)*Math.cos(theta)*dist);
      cam.rotation.set(-theta,yaw,0,'YXZ')
    }
    blend=Math.min(1,blend+dt*1.77);
    if(blend<1){const e=(1-blend)**3;cam.position.lerp(origin,e);cam.quaternion.slerp(originQ,e)}
    const vx=cam.position.x-x,vz=cam.position.z-z,vh=cam.position.y-1;
    for(const [house,hx,hz,r,h] of village.canopies){
      const progress=clamp(((hx-x)*vx+(hz-z)*vz)/Math.max(.01,vx*vx+vz*vz),0,1);
      const obstructs=!firstPerson&&progress>.021&&Math.hypot(hx-x-vx*progress,hz-z-vz*progress)<r+.56&&progress*vh<h;
      house.visible=!obstructs
    }
  }else{
    const angle=yaw*.76,dx=baseZ*Math.sin(angle);
    cam.position.set(dx,baseY+tilt*baseZ,baseZ*Math.cos(angle));
    cam.rotation.set(-basePitch-tilt*.91,angle,0,'YXZ')
  }
  cam.updateMatrixWorld()
 }
 function tick(dt,t){
  cameraPose(dt);
  update(t,cam);
  hero.userData.animate(explore?now:t,explore?stepStrength:0);
  if(!explore){
    pet.rotation.y=.42+yaw*.9;
    pet.position.y=.037+Math.sin(Math.PI*clamp((t-jumped)/.49,0,1))*petS*.63
  }
  for(let i=0;i<slots.length;i++){
   const s=slots[i],scale=s.scale,b=s.control;
   const dx=cam.position.x-ax,dz=cam.position.z-az;
   const u=clamp(((s.sx-ax)*dx+(s.sz-az)*dz)/Math.max(.02,dx*dx+dz*dz),0,1);
   const covered=explore&&!firstPerson&&u>.035&&Math.hypot(ax+dx*u-s.sx,az+dz*u-s.sz)<1.48*scale+.35&&u*cam.position.y<scale*3.7;
   s.pad.group.visible=!covered;
   const target=(explore?active:hovered)===i&&s.alive?1:0;
   s.hot+=(target-s.hot)*(1-Math.exp(-dt*14));
   let rot=explore?Math.atan2(ax-s.sx,az-s.sz):Math.atan2(cam.position.x-s.sx,cam.position.z-s.sz);
   s.pad.update(t+i,s.alive,rot);
   let amount=(reduce?0:.094*Math.sin(t*1.94+i*1.21));
   let bounce=(t-s.fly<.52&&s.fly>0?Math.sin(Math.PI*clamp((t-s.fly)/.52,0,1))*.45:0);
   s.item.position.set(s.sx,scale*(1.29+s.factor+amount+s.hot*.17+bounce),s.sz);
   s.item.rotation.set(explore?(firstPerson?.015:-.16):portrait?-.25:-.16,rot+.24*Math.sin(t*1.06+i*2.7)+bounce*2,.062*Math.cos(t*1.62+i*2.4));
   s.item.scale.setScalar(scale*s.factor*(1+.06*s.hot));s.item.visible=s.alive&&!covered;
   if(explore)continue;
   center.set(s.sx,0,s.sz);
   let pt=point(center),x=(pt.x+1)*.5*W,y=(1-pt.y)*.5*H;
   let base=point(look.set(s.sx,0,s.sz+1.5*scale));let y2=(1-base.y)*.5*H;
   let anchor=Math.round(y+Math.max(3,(y2-y)*.64));
   let high=point(look.set(s.sx,(1.65+s.factor*2)*scale,s.sz)),yt=Math.round((1-high.y)*.5*H);
   let left=Math.round(clamp(x-s.width/2,3,W-s.width-3));
   if(s.lastX!==left||s.lastY!==anchor||s.lastTop!==yt||s.plateHeight<=0){
     let height=b.querySelector('.plate').offsetHeight;
     s.plateHeight=height;s.lastX=left;s.lastY=anchor;s.lastTop=yt;
     b.style.setProperty('--x',left+'px');b.style.setProperty('--y',yt+'px');
     b.style.setProperty('--anchor',(anchor-yt)+'px');b.style.setProperty('--tall',(anchor-yt+height)+'px');
   }
  }
  if(explore)selectPrize()
 }
 // Screen-space hit testing covers both the floating model and its stand.
 // Center aim is hands-free. Explicit taps lock a prize until the next move.
 const selector=$('selector'),testPoint=vec();
 function pick(x,y,manual=false){
   if(!explore||blend<.5)return -1;
   const unit=H/(2*Math.tan(cam.fov*Math.PI/360));
   let best=-1,score=Infinity;
   for(const [i,s] of slots.entries()){
     if(!s.pad.group.visible)continue;
     const d=Math.hypot(ax-s.sx,az-s.sz);
     if(d>14||az < -5.4)continue;
     const near=d-s.scale*1.77;
     const inspectRange=firstPerson?11:1.82;
     const candidate=manual||i===locked;
     if(!candidate&&near>inspectRange)continue;
     const a=s.item.position;
     const top=testPoint.copy(a).applyMatrix4(cam.matrixWorldInverse);
     const depth=-top.z;
     if(depth<.18)continue;
     const px=W*.5+unit*top.x/depth,py=H*.5-unit*top.y/depth;
     const r=s.scale*unit/depth;
     const pad=testPoint.set(s.sx,s.scale*.61,s.sz).project(cam);
     const bx=(pad.x+1)*W*.5,by=(1-pad.y)*H*.5;
     if(px<-r||px>W+r||Math.min(py,by)>H||Math.max(py,by)<0)continue;
     s.pointerX=px;s.pointerY=py-r*s.factor*1.11;
     if(!manual&&i===locked)return i;
     const itemDist=Math.hypot(px-x,py-y)/Math.max(26,r*s.factor*1.17);
     const baseDist=Math.hypot(bx-x,(by-y)*1.46)/Math.max(26,r*1.82);
     const gap=Math.hypot(px-x,Math.max(0,py-y,y-by))/Math.max(22,r*1.11);
     let hit=Math.min(itemDist,baseDist,gap);
     if(manual){
       if(hit>1.12)continue;
       hit+=depth*.025
     }else if(firstPerson){
       if(hit>1.18&&Math.hypot(px-x,py-y)>Math.min(W,H)*.119){
         if(near>1.3||Math.abs(px-x)>Math.max(r*1.6,W*.16))continue;
         hit=1.2
       }
       hit+=d*.052
     }else hit=near;
     if(hit<score){score=hit;best=i}
   }
   return best
 }
 function selectPrize(inspect=false){
   let k=pick(W/2,H/2);
   if(locked!==k)locked=-1;
   if($('interact').dataset.key&&locked<0)k=-1;
   if(k!==active||inspect){
     active=k;
     focusPrize(k,inspect);
     selector.hidden=k<0
   }
   $('interact').hidden=active>=0||!$('interact').dataset.key;
   if(active<0)return;
   const s=slots[active];
   const tx=clamp(s.pointerX,16,W-16),ty=clamp(s.pointerY-19,76,H-40);
   selector.style.transform='translate('+Math.round(tx)+'px,'+Math.round(ty)+'px)'
 }
 let prizeRenderer,prizeDisplay,prizeScene,prizeCam,chosen,bits=[];
 function sizePrize(){
   prizeDisplay.resize(W,H);
   prizeCam.aspect=A;prizeCam.updateProjectionMatrix()
 }
 function prepWin(k){
   if(!prizeRenderer){
    prizeRenderer=new T.WebGLRenderer({canvas:$('prize'),antialias:false,alpha:true});
    prizeDisplay=makeDisplay(prizeRenderer);
    prizeScene=new T.Scene();prizeCam=new T.PerspectiveCamera(35,A,.1,30);prizeCam.position.set(0,.05,6);
    const cross=new T.Shape();
    for(let i=0;i<9;i++){const a=Math.PI*i/4,r=i%2?.27:1;cross[i?'lineTo':'moveTo'](Math.sin(a)*r*.76,Math.cos(a)*r)}
    const shape=new T.ShapeGeometry(cross);
    for(let i=0;i<28;i++){
     let bit=new T.Mesh(shape,new T.MeshBasicMaterial({color:i%3?'#fffeee':'#ffe338',side:T.DoubleSide}));
     prizeScene.add(bit);bits.push(bit)
    }
    sizePrize()
   }
   if(chosen)prizeScene.remove(chosen);
   if(!stored.has(k))stored.set(k,slots[k].item.clone());
   chosen=stored.get(k);chosen.visible=true;chosen.position.set(0,0,0);prizeScene.add(chosen);
   pauseInput();win=true;winK=k;prizeTime=performance.now();renderPrize(0)
 }
 function renderPrize(sec){
   let a=reduce?1:clamp(sec/.75,0,1),turn=Math.pow(1-a,3);
   let size=Math.min(.750,A*1.24)*(1-turn*.78+Math.sin(a*Math.PI)*.14);
   chosen.scale.setScalar(size);
   chosen.position.y=.035+(reduce?0:.052*Math.cos(sec*3.8));
   chosen.rotation.set(-.115,Math.PI*2*turn+(reduce?.05:.36*Math.sin(sec*2.7)),reduce?0:Math.sin(sec*3.9)*.076);
   bits.forEach((bit,i)=>{
    const phase=i/28*Math.PI*2+(reduce?0:sec*.34);
    const h=1.19+Math.cos(i*4.82)*.26;
    const r=(.02+.093*Math.pow(Math.sin(5*i+(reduce?0:sec*3.67)),4))*(.13+size);
    bit.position.set(Math.sin(phase)*size*h*1.29,Math.cos(phase)*size*h,.56*Math.cos(phase+.31));
    bit.scale.setScalar(r);bit.rotation.z=.25*Math.cos(phase*4);
   });
   prizeDisplay.render(prizeScene,prizeCam)
 }
 function frame(time){
   requestAnimationFrame(frame);
   if(document.hidden)return;
   if(gpuFence){
     let pending=gl.clientWaitSync(gpuFence,0,0)===gl.TIMEOUT_EXPIRED;
     if(pending&&!win)return;
     gl.deleteSync(gpuFence);gpuFence=null
   }
   let dt=Math.min(.075,(time-lastFrame)/1000);if(dt<1/(reduce?24:62)&&time>=lastFrame)return;
   lastFrame=time;now+=dt;
   if(win){renderPrize((performance.now()-prizeTime)/1000);return}
   if($('book').open)return;
   tick(dt,reduce?0:now);drawWorld();if(!gl.isContextLost()){gpuFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}
 }
 function pointerdown(e){
   if(e.target!==canvas&&e.target.closest('.spot')===null)return;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:targetYaw,oy:targetTilt,moved:false}
 }
 function pointermove(e){
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.abs(dx)+Math.abs(dy)<7&&!drag.moved)return;
  drag.moved=true;locked=-1;
  const bound=portrait?.069:.247;
  targetYaw=explore?drag.ox+dx/W*(portrait?2.18:3.18):clamp(drag.ox-dx/W*.8,-bound,bound);
  targetTilt=explore?clamp(drag.oy+dy/H*1.52,firstPerson?-.88:-.75,firstPerson?.89:.36):clamp(drag.oy-dy/H*.31,-.063,.088)
 }
 let suppress=0;
 function pointerup(e){
   if(!drag||drag.id!==e.pointerId)return;
   if(drag.moved){suppress=performance.now()+140}
   if(!drag.moved&&e.type==='pointerup'&&e.target===canvas&&explore&&!win&&!$('book').open){
     locked=pick(e.clientX,e.clientY,true);
     selectPrize(locked>=0)
   }
   if(!drag.moved&&e.target===canvas&&!explore){
    const p=point(center.set(petX,.82*petS,petZ));if(Math.hypot((p.x+1)*W*.5-e.clientX,(1-p.y)*H*.5-e.clientY)<H*.115)jump()
   }
   drag=null;
   if(!explore)targetYaw=targetTilt=0
 }
 function jump(){jumped=now}
 window.addEventListener('pointerdown',pointerdown);window.addEventListener('pointermove',pointermove);
 window.addEventListener('pointerup',pointerup);window.addEventListener('pointercancel',pointerup);
 addEventListener('resize',adjust);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gpuFence=null;still=false;$('announce').textContent='Restoring the island'});
 canvas.addEventListener('webglcontextrestored',adjust);
 adjust();drawWorld();requestAnimationFrame(frame);
 document.fonts.ready.then(adjust);
 return {hover:i=>hovered=i, prevent:()=>!!drag?.moved||performance.now()<suppress,
  setCounts(arr){slots.forEach((s,i)=>s.alive=arr[i]>0)},
  bounce(i){slots[i].fly=now;jump()},
  show:prepWin,hide(){win=false;jump()},
  pauseInput,
  explore(on){
   active=locked=hovered=-1;selector.hidden=true;focusPrize(-1);
   $('explore').classList.remove('first');
   $('interact').hidden=true;$('interact').dataset.key='';origin.copy(cam.position);originQ.copy(cam.quaternion);blend=reduce?1:0;
   explore=on;keys.clear();stopStick();drag=null;
   firstPerson=false;viewpoint.textContent='First person';hero.visible=playerShadow.visible=true;
   for(const [house] of village.canopies)house.visible=true;
   facing=Math.PI;stepStrength=0;targetYaw=yaw=targetTilt=tilt=0;
   if(on){
    hero.scale.setScalar(1.01);playerShadow.scale.setScalar(1.01);
    petS=.62;pet.scale.setScalar(petS);shade.scale.setScalar(petS)
   }
   adjust()
  },
  get exploring(){return explore}
 }
}
