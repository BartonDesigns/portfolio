// Five original inventory models. Color-baked facets keep the inventory legible
// at a distance, independent of the time of day or the scenery's lighting.
const tau = Math.PI * 2, {sin,cos} = Math;
const circle = (n, fn) => Array.from({length:n}, (_,i) => fn(i*tau/n,i));
const point = (angle,r,y,d=r) => [sin(angle)*r,y,cos(angle)*d];
function batch(T, root, map=null) {
  const pos=[], uv=[], rgb=[], palette=new Map();
  function vertex(a,c) {
    if(!palette.has(c)) palette.set(c,new T.Color(c));
    const color=palette.get(c);
    pos.push(a[0],a[1],a[2]); rgb.push(color.r,color.g,color.b);
    if(map) uv.push(a[3],a[4]);
  }
  function tri(a,b,c,col) {vertex(a,col);vertex(b,col);vertex(c,col)}
  function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
  function finish(edge=0,scale=1.03) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    if(map) g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,toneMapped:false}));
    if(edge) {
      const rim=new T.Mesh(g,new T.MeshBasicMaterial({color:edge,side:T.BackSide,toneMapped:false}));
      rim.scale.setScalar(scale); mesh.add(rim);
    }
    root.add(mesh);
    return mesh;
  }
  return {tri,quad,finish};
}
function flash(b,x,y,z,r,shade=0xffffff) {
  const p=circle(8,(a,i)=>[x+sin(a)*r*(i%2?.235:.77),y+cos(a)*r*(i%2?.235:1),z]);
  p.forEach((v,i)=>b.tri([x,y,z],p[(i+1)%8],v,shade));
}
function diamond(T,root) {
  const b=batch(T,root);
  const ring=(r,y)=>circle(12,(a)=>point(a+tau/24,r,y,r*.84));
  const table=ring(.55,.87), crown=ring(.65,.80), belt=ring(1.13,.31), rim=ring(1.13,.24), toe=[0,-.99,0];
  const stars=circle(12,(a)=>point(a+tau/12,.92,.584,.774));
  const keel=circle(12,(a)=>point(a+tau/12,.64,-.18,.536));
  const fire=[0xeaffff,0x66f6ff,0xc1ffff,0x55daff,0x21bdff,0x8afeff];
  const sky=[0x1aa9ff,0x06deff,0x1194f1,0x52ffff,0x28cbff,0x75ecff];
  const ice=[0x326bff,0x1a4fcb,0x307dff,0x0fb2fd,0x0758d1,0x0789e7];
  for(let i=0;i<12;i++){
    const j=(i+1)%12,h=(i+11)%12,k=i%6;
    b.tri([0,.87,0],table[i],table[j],i%3?0xefffff:0xa9fbff);
    b.quad(crown[i],crown[j],table[j],table[i],i%2?0xb1fbff:0xffffff);
    b.tri(stars[i],crown[j],crown[i],fire[k]);
    b.tri(belt[i],stars[i],crown[i],i%2?0x31dfff:sky[k]);
    b.tri(belt[i],crown[i],stars[h],i%2?0xf6ffff:fire[k]);
    b.tri(belt[i],belt[j],stars[i],sky[(k+2)%6]);
    b.quad(rim[i],rim[j],belt[j],belt[i],i%3===1?0x8bfaff:0xeaffff);
    b.tri(keel[i],rim[j],rim[i],i%2?0x179eff:0x067bea);
    b.tri(keel[h],keel[i],rim[i],i%2?0x57ffff:0x1bc4fc);
    b.tri(toe,keel[i],keel[h],ice[k]);
  }
  b.finish(0x083e84,1.028);
  const f=batch(T,root);
  flash(f,-.57,.44,.88,.232);
  flash(f,.56,-.011,.65,.118);
  flash(f,.29,.69,.73,.073);
  flash(f,-.38,.44,-.96,.203);
  f.finish();
}

// A heat-sealed holographic pouch, with its own reflective foil rather than a
// light-dependent material. Working on a 64 x 80 grid keeps the seams crisp.
function satchel(T,root) {
  const positions=[];
  const layer=(inset,z,c=2,top=inset,bottom=inset)=> {
    const x=32-inset,t=40-top,b=-40+bottom;
    return [[-x+c,t,z],[-x,t-c,z],[-x,b+c,z],[-x+c,b,z],[x-c,b,z],[x,b+c,z],[x,t-c,z],[x-c,t,z]];
  };
  const layers=[layer(0,-.65),layer(0,.65),layer(2,1.4),layer(4,3.2,2,11,5),
                layer(7,5,2,18,12),layer(8,5,2,19,13)];
  for(let l=1;l<layers.length;l++) {
    const before=layers[l-1],after=layers[l];
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      positions.push(...before[i],...before[j],...after[i],...after[i],...before[j],...after[j]);
    }
  }
  const back=layers[0];
  for(let i=0;i<8;i++)positions.push(0,0,-.65,...back[(i+1)%8],...back[i]);
  const shell=new T.BufferGeometry();
  shell.setAttribute('position',new T.Float32BufferAttribute(positions.map(v=>v/40),3));
  const foil=new T.ShaderMaterial({
    side:T.DoubleSide,toneMapped:false,
    vertexShader:`
      varying vec3 bag;
      varying float angle;
      void main(){
        bag=position*40.;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        angle=dot(normalize(modelViewMatrix[0].xyz),normalize(-eye.xyz));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec3 bag;
      varying float angle;
      void main(){
        vec2 p=floor(bag.xy)+.5;
        float x=abs(p.x),y=p.y;
        float edge=min(32.-x,40.-abs(y));
        float odd=mod(p.x+p.y,2.);
        // Step both the spectrum and the reflected strip lights into LCD pixels.
        float sweep=p.x-.54*p.y+angle*24.;
        float band=sweep/48.+.045*odd+.09*step(28.,x);
        vec3 color=.56+.43*cos(6.2831853*(floor(band*14.)/14.+vec3(.0,.33,.67)));
        color=color*vec3(.91,.88,1.)+vec3(.055,.055,.21);
        float strip=abs(mod(sweep+12.,27.)-13.5);
        color*=.56+.44*step(4.,strip);
        if(strip<2.8||strip>12.)color=mix(color,vec3(.9,1.,1.),.71);
        if(strip<1.1)color=vec3(1.);
        // Folded margins, bottom crimp and a pair of locking rails.
        if(x>28.||y< -35.||y>37.)color*=.50+.5*odd;
        if(x>27.&&x<28.||y< -34.&&y> -35.||y>36.&&y<37.)color=vec3(.95,1.,1.);
        if(y>25.&&y<31.){
          if(y>30.||y<26.)color=vec3(.037,.043,.18);
          else if(y>29.||y<27.)color=vec3(.8,.96,1.);
          else color*=.42+.58*step(1.4,mod(p.x,3.));
        }
        if(edge<1.15)color=vec3(.035,.025,.14);
        if(edge>1.&&edge<2.)color=vec3(.79,.89,1.);
        if(bag.z>4.94)color=vec3(.035,.05,.19);
        gl_FragColor=vec4(clamp(color,0.,1.),1.);
        #include <colorspace_fragment>
      }`
  });
  root.add(new T.Mesh(shell,foil));
  const details=batch(T,root);
  // All three inserts are separate cards sitting behind the clear front.
  function rect(x,y,w,h,z,color,rot=0,cx=0,cy=0) {
    const v=(u,v)=>[(cx+u*cos(rot)-v*sin(rot))/40,(cy+u*sin(rot)+v*cos(rot))/40,z/40];
    details.quad(v(x,y),v(x+w,y),v(x+w,y+h),v(x,y+h),color);
  }
  const ink=0x24194d,white=0xfffbe1;
  function pixelStar(cx,cy,z,unit){
    const lines=[1,1,2,2,7,6,5,4,4,5,5,3,1];
    for(let y=0;y<lines.length;y++){
      const u=lines[y],gap=y>10?(y-10)*2:0;
      const half=y>10?5:u;
      for(const side of [-1,1]) {
        const x=side<0?-half:gap;
        const tint=y<5?white:side<0?0xffee57:0xffab20;
        rect(cx+x*unit,cy+(5-y)*unit,(half-gap)*unit,unit,z,tint);
      }
    }
  }
  for(const side of [-1,1,0]){
    const z=side<0?.2:side>0?1.35:2.5;
    const stamp=(x,y,w,h,d,c)=>rect(x,y,w,h,z+d,c,-side*.28,side*8.6,-2);
    const theme=side===0?[0x5025a5,0xf375ee]:side<0?[0x0861a7,0x58ffe2]:[0xda2855,0xffc43b];
    stamp(-14,-19,28,38,0,ink);
    stamp(-13,-18,26,36,.1,0xffb231);
    stamp(-12,-17,24,34,.2,0xfff49e);
    stamp(-11,-16,22,32,.3,theme[0]);
    stamp(-10,13,14,2,.4,white);
    stamp(6,13,4,2,.4,theme[1]);
    stamp(-10,-10,20,21,.4,theme[1]);
    stamp(-9,-9,18,19,.5,ink);
    stamp(-9,-13,13,1,.5,white);
    stamp(-9,-15,9,1,.5,theme[1]);
    for(let i=0;i<3;i++)stamp(5+i*2,-15,1,3,.5,0xffd647);
  }
  pixelStar(0,-1,3.3,1.12);
  // Large star on the foil reverse stays legible when the pouch spins.
  rect(-13,-17,26,26,-.86,ink);
  pixelStar(0,-4,-1.02,1.58);
  // Reinforced hanging slot, zipper pull and lower heat weld.
  rect(-8,32,16,4,3.4,ink);rect(-7,32,14,1,3.5,white);
  rect(12,23,8,8,4,ink);rect(13,24,6,6,4.1,0xffbe35);
  rect(14,19,6,9,5,ink);rect(15,20,4,7,5.2,0xffcc49);
  rect(15,22,1,5,5.3,white);rect(16,21,2,3,5.4,ink);
  for(let i=0;i<3;i++){
    const x=-10+i*10;
    rect(x-3,-33,6,3,4.4,ink);rect(x-1,-34,2,5,4.5,white);
    rect(x-2,-32,4,1,4.6,white);
  }
  details.finish();
  // Specular slashes on the clear film move with the viewing angle.
  const glass=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec2 v;
      varying float angle;
      void main(){
        v=uv;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        angle=dot(normalize(modelViewMatrix[0].xyz),normalize(-eye.xyz));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 v;
      varying float angle;
      void main(){
        vec2 p=floor(v*48.)/48.;
        float d=fract(p.x-.66*p.y+angle*.4+.25);
        float shine=d<.10?.26:d>.14&&d<.17?.42:.045;
        gl_FragColor=vec4(.78,.98,1.,shine);
        #include <colorspace_fragment>
      }`
  });
  const film=new T.Mesh(new T.PlaneGeometry(1.2,1.2),glass);
  film.position.set(0,-.075,.126);root.add(film);
  const stars=batch(T,root);
  flash(stars,-.65,.5,.16,.17);flash(stars,.595,-.645,.15,.13);
  flash(stars,.38,.76,.14,.092);stars.finish();
}

function anniversaryNumber(block) {
  // Each digit has its own silhouette. Leave both ends of the bolt exposed.
  const digits=[
    ['1111110','1111111','0000011','0011110','0011110','0000011','0000011','1111111','1111110'],
    ['0111110','1111111','1100011','1100011','1100011','1100011','1100011','1111111','0111110']
  ];
  const stamp=(size,dy,color)=>digits.forEach((rows,n)=>rows.forEach((row,y)=>{
    for(let x=0;x<7;x++)if(row[x]==='1'){
      const paint=color||['#fffeb8','#fffff7','#fffef7','#fffef7','#fff9c8','#ffec62','#ffe549','#ffd028','#ffb517'][y];
      block(26+n*120+x*12-size,125+y*14-size+dy,12+size*2,14+size*2,paint);
    }
  }));
  stamp(14,9,'#992246');
  stamp(13,0,'#fff9b7');
  stamp(10,5,'#241944');
  stamp(10,0,'#241944');
  stamp(3,3,'#c25019');
  stamp(0,0);
}

function artwork(T,kind,variant) {
  const c=document.createElement('canvas');
  c.width=256;c.height=384;
  const g=c.getContext('2d');
  const ramp=(colors,x=256,y=0)=>{
    const grad=g.createLinearGradient(0,0,x,y);
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    return grad;
  };
  const block=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  function path(pts,fill,edge=null,stroke=1) {
    g.beginPath();
    for(const [x,y] of pts)g.lineTo(x,y);
    g.closePath();
    if(edge){g.lineJoin='round';g.strokeStyle=edge;g.lineWidth=stroke;g.stroke()}
    if(fill){g.fillStyle=fill;g.fill()}
  }
  const burst=(x,y,n,w,h,ratio=1,offset=0)=>circle(n*2,(a,i)=>[x+w*sin(a+offset)*(i%2?ratio:1),y-h*cos(a+offset)*(i%2?ratio:1)]);
  const star=(x,y,w,color='#fff')=>path(burst(x,y,4,w*.76,w,.22),color);
  const coin=(x,y,r,color)=>{g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,tau);g.fill()};
  const metal=ramp(['#ffb413','#fff480','#fff8b6','#ffac14','#ffe45b','#ff9715','#fff26b']);
  const foil=ramp(['#6e80b2','#effaff','#96bad8','#fff','#a4caf5','#fdffff','#7c90bb']);
  const layout=['#233d98','#51dbff','#615de7','#ff86ec','#fff68c','#73ffeb','#30aafa'];
  const rainbow=ramp(layout.slice(variant+1).concat(layout.slice(0,variant+1)),165,321);
  if(kind===2){
    block(0,0,256,384,rainbow);
    for(let i=0;i<18;i++){
      const t=i*tau/18;
      path([[128,185],[128+315*cos(t),185+315*sin(t)],[128+315*cos(t+.24),185+315*sin(t+.24)]],i%2?'#ffffff52':'#263c9242');
    }
    for(let i=0;i<3;i++)path(burst(128,192,4,96+i*33,126+i*49),null,i%2?'#ffffff':'#3433ab',i%2?7:4);
    path([[29,54],[59,136],[128,10],[195,136],[227,54],[204,107],[128,58],[58,108]],'#efffff');
    const diamond=[[128,82],[198,147],[182,239],[128,294],[73,239],[57,147]];
    path(diamond,'#3b216d','#ffffff',22);path(diamond,'#3b216d','#332e80',10);
    const inner=[[128,129],[164,157],[155,218],[128,245],[99,218],[91,157]];
    const colors=['#f8fbff','#53f2ff','#1697ff','#8942e9','#ffa3fa','#fff5ff'];
    for(let i=0;i<6;i++)path([diamond[i],diamond[(i+1)%6],inner[(i+1)%6],inner[i]],colors[i]);
    path(inner,'#382b9b');
    path(burst(128,184,4,24,44,.29),'#fff478','#ffffff',5);
    star(69,135,30);star(181,234,21);star(210,99,14);star(39,279,15);
  }else if(kind===3){
    block(0,0,256,384,metal);
    for(const [n,c] of [[10,'#ad4b10'],[14,'#fff7bd'],[18,'#f99410'],[25,'#9c1a23'],[29,'#ffcb0a']])block(n,n,256-n*2,384-n*2,c);
    for(let i=0;i<20;i++){
      const t=i*tau/20, at=a=>[128+99*cos(a),192+157*sin(a)];
      path([[128,192],at(t),at(t+.19)],i%2?'#fff565':'#ffef58');
    }
    for(const [r,c] of [[98,'#bc4217'],[93,'#fff59c'],[87,'#ee7015'],[75,'#cc2842'],[57,'#94204a']])coin(128,193,r,c);
    for(const x of [43,213]) for (const y of [44,340]){
      path(burst(x,y,4,17,19,.49),'#fffddb','#97362d',5);
      path(burst(x,y,4,10,11,.67),'#ff4d2c');
    }
    const bolt=[[135,64],[66,206],[112,204],[70,319],[195,170],[144,170],[194,65]];
    path(bolt.map(([x,y])=>[x+5,y+9]),'#7d1737','#7d1737',19);
    path(bolt,'#ffea12','#fffce2',12);
    path([[138,71],[76,198],[91,189],[159,70]],'#fffb76');
    path([[132,197],[91,282],[181,178]],'#ffbe03');
    star(57,143,26);star(194,241,26);star(154,319,18);
  }else{
    block(0,0,256,384,ramp(['#041758','#1f65f1','#42dffe','#247aff','#18287a'],108,322));
    for(let i=0;i<12;i++){
      const t=tau*i/12;
      path([[128,188],[128+320*cos(t),188+320*sin(t)],[128+320*cos(t+.31),188+320*sin(t+.31)]],'#06185955');
    }
    for(const y of [110,129,147])path([[0,y],[256,y-112],[256,y-105],[0,y+7]],'#60f1ff');
    path([[0,0],[256,0],[256,44],[0,137]],'#ff273d','#ffe785',10);
    path([[0,304],[256,234],[256,384],[0,384]],'#ee152f','#ffcf24',13);
    path([[0,350],[256,276],[256,304],[0,375]],'#a01334');
    path([[0,326],[256,252],[256,260],[0,334]],'#ff8c25');
    path([[6,231],[111,164],[135,218],[0,284],[0,268],[91,219],[20,243]],'#ff4624','#fff6ac',9);
    const crest=burst(136,180,5,89,91,.55,.2);
    path(crest,'#ffe933','#061443',29);
    path(crest,'#ffe933','#fff',15);
    for(let i=0;i<10;i+=2)path([crest[i],crest[i+1],[136,180]],'#ff9620');
    path(burst(136,180,5,44,45,.57,.2),'#fffdd3');
    star(78,166,22);star(206,91,19);star(205,262,24);star(65,295,13);
  }
  if(kind!==3){
    for(let i=0;i<2;i++){
      const y=i*340;
      block(0,y,256,44,kind===2?rainbow:foil);
      for(let x=0;x<256;x+=10){
        block(x,y,4,44,'#182e7055');block(x+4,y,3,44,'#ffffff9c');
      }
      block(0,y+(i?0:36),256,7,'#191042');
      block(0,y+(i?6:32),256,4,'#faffff');
    }
  }
  for(const [x,w,a] of [[104,39,.21],[151,8,.3],[278,43,.12],[329,12,.19]]){
    g.globalAlpha=a;
    path([[x,0],[x+w,0],[x+w-215,384],[x-215,384]],'#fff');
  }
  g.globalAlpha=1;
  if(kind===3)anniversaryNumber(block);
  // Sample original pack illustrations onto a low-resolution cartridge grid.
  const pixels=document.createElement('canvas');
  pixels.width=64;pixels.height=96;
  const ctx=pixels.getContext('2d');
  ctx.drawImage(c,0,0,64,96);
  const t=new T.CanvasTexture(pixels);
  t.colorSpace=T.SRGBColorSpace;
  t.magFilter=T.NearestFilter;
  t.minFilter=T.NearestMipmapLinearFilter;
  return t;
}
function packageModel(T,kind,idx,map,holder){
  const b=batch(T,holder,map);
  const sideColor=kind===2?0x302367:kind===3?0x9d380f:0x132450;
  if(kind===3){
    const w=.602,h=.885;
    function at(z,r){
      return [[-w+r,h],[-w,h-r],[-w,-h+r],[-w+r,-h],[w-r,-h],[w,-h+r],[w,h-r],[w-r,h]]
        .map(([x,y])=>[x,y,z,x/(2*w)+.5,y/(2*h)+.5]);
    }
    const f=at(.046,.055),bk=at(-.046,.055);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      b.tri([0,0,.046,.5,.5],f[i],f[j],0xffffff);
      b.tri([0,0,-.046,.5,.5],bk[j],bk[i],0xffffff);
      b.quad(f[i],bk[i],bk[j],f[j],0xcf8833);
    }
  }else{
    const w=kind===2?.528:.62,h=kind===2?.848:.97;
    const xs=[-1,-.91,-.66,0,.66,.91,1], swell=[0,.64,.92,1,.92,.64,0];
    const cuts=[-1,-.80,-.696,-.538,.538,.696,.80,1],puff=[.007,.011,.074,.091,.091,.074,.011,.007];
    for(const side of [1,-1]){
      const grid=cuts.map((y,j)=>xs.map((x,i)=>[x*w,y*h,side*(.012+swell[i]*puff[j]),(x+1)*.5,(y+1)*.5]));
      for(let j=0;j<cuts.length-1;j++)for(let i=0;i<xs.length-1;i++){
        const row=grid[j],up=grid[j+1];
        const col=[0x8895ba,0xfbffff,0xffffff,0xffffff,0xded9ed,0x7b7da4][i];
        if(side>0) b.quad(row[i],row[i+1],up[i+1],up[i],col);
        else b.quad(row[i+1],row[i],up[i],up[i+1],col);
      }
      const sidePt=(x,y,z)=>[x*w,y*h,z,.015,.45];
      b.quad(sidePt(side,-1,.012),sidePt(side,-1,-.012),sidePt(side,1,-.012),sidePt(side,1,.012),sideColor);
      for(let i=0;i<xs.length-1;i++){
        const end=(x,sign)=>[xs[x]*w,side*h,sign*(.012+.007*swell[x]),(xs[x]+1)*.5,.02];
        b.quad(end(i,-1),end(i+1,-1),end(i+1,1),end(i,1),0xbcd4ec);
      }
    }
  }
  const m=b.finish(sideColor,1.024);
  if(kind===4){
    m.rotation.set(-.075,-.18,-.105);
  }else{
    const d=kind===3?.323:.388;
    m.position.set(d*idx,idx?-.036:.069,idx?-.17:.146);
    m.rotation.set(0,-idx*.12,idx?(kind===3?-.219:-.264)*idx:-.045);
  }
}
export function makeLoot(T,kind){
  const root=new T.Group();
  if(kind===0) diamond(T,root);
  else if(kind===1) satchel(T,root);
  else if(kind===2) for(const i of [-1,1,0])packageModel(T,kind,i,artwork(T,kind,i),root);
  else if(kind===3||kind===4){
    const map=artwork(T,kind,0);
    for(const i of kind===4?[0]:[-1,1,0])packageModel(T,kind,i,map,root);
  }
  return root;
}
