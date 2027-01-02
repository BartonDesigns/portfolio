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

const gilt=[0x893442,0xbd5227,0xf88e18,0xffc123,0xffec55,0xfffeb2];
function rope(T,b,pts,radius){
  const rail=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  const g=new T.TubeGeometry(rail,Math.max(6,pts.length*3),radius,7,false);
  const {position:p,normal:n}=g.attributes,m=g.index.array;
  const xyz=i=>[p.getX(i),p.getY(i),p.getZ(i)];
  const shade=i=>.68*n.getY(i)+.46*n.getZ(i)-.54*n.getX(i);
  for(let i=0;i<m.length;i+=3) {
    const a=m[i],c=m[i+1],d=m[i+2];
    const l=(shade(a)+shade(c)+shade(d))/3;
    b.tri(xyz(a),xyz(c),xyz(d),gilt[Math.min(5,Math.max(0,Math.floor(2.75+3*l)))]);
  }
  g.dispose();
}
function satchel(T,root) {
  const b=batch(T,root), num=24;
  // Cloth gathers toward the drawstring and flares into a fluted opening.
  const profile=[
    [-.916,.36,.015],[-.861,.625,.026],[-.664,.814,.028],[-.333,.91,.024],
    [.005,.831,.028],[.27,.631,.066],[.44,.365,.057],[.57,.316,.046],
    [.72,.456,.082],[.925,.578,.098]
  ];
  const fabric=(a,i,row)=>{
    const [y,r,d]=profile[row],radius=r+(i%2?-1:1)*d+.018*sin(5*a+.2);
    const t=a+row*.024;
    return [sin(t)*radius,y+(row===9?.057*sin(5*a+.46)-.032*cos(a):.011*sin(3*a)),cos(t)*radius*.82];
  };
  const folds=profile.map((_,j)=>circle(num,(a,i)=>fabric(a,i,j)));
  const colors=[0x741c58,0x98185d,0xb11968,0xd9196b,0xf32778,0xff4388,0xff68a4,0xff8eb6];
  for(let i=0;i<num;i++){
    const h=(i+1)%num, angle=(i+.5)*tau/num+.126;
    b.tri([0,-.916,0],folds[0][h],folds[0][i],0x6e1a4e);
    for(let j=1;j<folds.length;j++){
      const l=cos(angle+.69)*1.69 + [0,1.1,1.9,2.8,4.0,4.7,3.6,2.1,3.1,4.3][j]
        +(i%2?1:-1)*(j>4?1.41:.44);
      const tone=o=>colors[Math.max(0,Math.min(7,Math.round(l+o)))];
      const p=folds[j-1],q=folds[j];
      b.tri(p[i],p[h],q[h],tone(-.31));
      b.tri(p[i],q[h],q[i],tone(.25));
    }
    const inside=v=>[v[0]*.82,v[1]-.022,v[2]*.82];
    const v=folds[9][i],w=folds[9][h];
    b.quad(v,w,inside(w),inside(v),i%2?0xff88a5:0xff567e);
    b.tri(inside(v),inside(w),[0,.455,0],i%2?0x66113f:0x961248);
  }
  b.finish(0x581548,1.025);
  const trim=batch(T,root);
  // Twisted golden drawstring.
  for(let row=0;row<2;row++){
    const ring=circle(12,(a)=>point(a,.375,.463+.089*row+.034*sin(a+row*.5),.319));
    rope(T,trim,[ring[11],...ring,ring[0],ring[1]],.063);
  }
  rope(T,trim,[[.22,.535,.245],[.54,.665,.274],[.742,.594,.263],[.674,.462,.302],[.323,.494,.323]],.047);
  rope(T,trim,[[.241,.521,.262],[.354,.796,.343],[.51,.822,.285],[.522,.691,.296],[.32,.526,.304]],.046);
  rope(T,trim,[[.343,.494,.327],[.612,.39,.325],[.751,.203,.317],[.888,.106,.218]],.052);
  rope(T,trim,[[.318,.506,.316],[.467,.293,.477],[.54,.121,.546],[.584,-.07,.627]],.045);
  for(const [x,y,z,r] of [[.32,.515,.327,.113],[.889,.096,.218,.081],[.584,-.084,.627,.082]]){
    const rows=[[-1,.45],[-.69,.93],[.57,.97],[1,.48]].map(([dy,d])=>circle(9,a=>[x+sin(a)*r*d,y+r*dy,z+cos(a)*r*d]));
    for(let j=1;j<4;j++)for(let i=0;i<9;i++){
      const h=(i+1)%9;
      trim.quad(rows[j-1][i],rows[j-1][h],rows[j][h],rows[j][i],gilt[Math.min(5,Math.max(0,Math.round(j+cos(tau*i/9+.9)*2)))]);
    }
    for(let i=0;i<9;i++)trim.tri([x,y+r,z],rows[3][i],rows[3][(i+1)%9],0xffee74);
  }
  // Gold star clasp with a deep berry leather welt and separately cut bevel.
  const star=(radius,z,dy=0)=>circle(10,(a,i)=>{
    const r=radius*(i%2?.538:1);
    const x=r*sin(a), y=r*cos(a);
    return [x-.033,y-.225+dy,z-.385*(x*x+y*y)];
  });
  const layers=[star(.603,.765,-.03),star(.553,.805),star(.46,.847)];
  for(let i=0;i<10;i++) {
    const h=(i+1)%10;
    trim.tri(layers[0][i],layers[0][h],[0,-.225,.764],0x871a42);
    trim.quad(layers[0][i],layers[0][h],layers[1][h],layers[1][i],0x9d2645);
    trim.quad(layers[1][i],layers[1][h],layers[2][h],layers[2][i],[0xfff89b,0xf28a10,0xffea64,0xd85814,0xff9803,0xf56d12,0xffbb22,0xfffee2,0xffe46b,0xffffcf][i]);
    trim.tri(layers[2][i],layers[2][h],[-.033,-.225,.923],i%2?0xffef41:0xffc31c);
  }
  flash(trim,-.21,-.045,.902,.1);
  flash(trim,-.24,.54,.413,.081);
  trim.finish();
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
  const t=new T.CanvasTexture(c);
  t.colorSpace=T.SRGBColorSpace;
  t.magFilter=T.LinearFilter;
  t.anisotropy=2;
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
