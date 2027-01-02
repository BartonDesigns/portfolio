import * as T from './vendor/three.module.min.js';
import {house} from './houses.js';
import {actor} from './heroes.js?v=5';

// Pixel stamps. Each surface has its own drawing resolution and shade ramps.
// The 3D scene is rendered directly to the display, without a screen effect.
const PI=Math.PI, tau=2*PI, {sin,cos,round,floor,abs,sqrt}=Math;
function generator(n){return ()=>((n=Math.imul(n,1664525)+1013904223|0)>>>0)/4294967296}
export function paint(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const g=c.getContext('2d');g.imageSmoothingEnabled=false;
 function r(x,y,a,b,col){g.fillStyle=col;g.fillRect(round(x),round(y),round(a),round(b))}
 function oval(x,y,a,b,col){
   x=round(x);y=round(y);a=round(a);b=round(b);
   for(let i=-b;i<=b;i++){
     let f=round(a*sqrt(1-(i/(b+.22))**2));r(x-f,y+i,1+2*f,1,col)
   }
 }
 function line(x,y,x2,y2,col,w=1){
  let l=Math.max(1,abs(x-x2),abs(y-y2));for(let i=0;i<=l;i++)r(x+(x2-x)*i/l,y+(y2-y)*i/l,w,w,col)
 }
 function stamp(x,y,rows,ink){
   for(let i=0;i<rows.length;i++)for(let j=0;j<rows[i].length;j++){
     const col=ink[rows[i][j]];if(col)r(x+j,y+i,1,1,col)
   }
 }
 draw(r,oval,line,stamp,g);
 let map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 map.magFilter=T.NearestFilter;map.minFilter=T.LinearMipmapLinearFilter;map.anisotropy=4;
 return map
}
const tileGeo=new T.PlaneGeometry(1,1),blockGeo=new T.BoxGeometry(),mats=new Map();
function material(map){
 if(!mats.has(map))mats.set(map,new T.MeshBasicMaterial(typeof map==='string'?{color:map}:{map,alphaTest:.46,side:T.DoubleSide}));
 return mats.get(map)
}
function block(g,x,y,z,w,h,d,col){
 const a=new T.Mesh(blockGeo,material(col));a.scale.set(w,h,d);a.position.set(x,y,z);g.add(a);return a
}
function sheet(g,x,y,z,w,h,map,flat=false){
 const a=new T.Mesh(tileGeo,material(map));a.position.set(x,y,z);a.scale.set(w,h,1);
 if(flat)a.rotation.x=-PI/2;
 g.add(a);return a
}
const spriteMats=new Map();
function sprite(g,x,y,z,w,h,map){
 if(!spriteMats.has(map))spriteMats.set(map,new T.SpriteMaterial({map,alphaTest:.45,transparent:false}));
 const s=new T.Sprite(spriteMats.get(map));s.scale.set(w,h,1);s.center.set(.5,0);s.position.set(x,y,z);g.add(s);return s
}
let umbra;
export function shadow(g,x,z,w,d,y=.022){
 if(!umbra){
  const m=paint(68,36,(_,o)=>{o(34,18,33,17,'#2c244442');o(34,18,28,14,'#29173c21')});
  umbra=new T.MeshBasicMaterial({map:m,transparent:true,depthWrite:false})
 }
 const q=new T.Mesh(tileGeo,umbra);q.rotation.x=-PI/2;q.scale.set(w,d,1);q.position.set(x,y,z);g.add(q);return q
}
const greens=['#1d4051','#21545a','#206c59','#269453','#5eb84a','#9bda56','#d7f579'];
const lime=['#264550','#206259','#298156','#55a640','#89c646','#c3e355','#fcf688'];
const sea=['#1c3950','#155263','#13766b','#20a378','#46c578','#7ade82','#bcf598'];
const pink=['#63395c','#9d476c','#ce577b','#eb7495','#ff9fa9','#ffced0','#fff0cf'];
const ink='#202340';
function leaves(c,seed,small=false){
 const rng=generator(seed),rand=n=>floor(n*rng());
 return paint(96,small?49:112,(r,o,l,stamp)=>{
  if(!small){
    // Bark, split limbs, roots.
    for(let side of [-1,1]){
     l(43,89,44+side*24,68,'#3b344a',9);l(45,89,45+side*24,71,'#876050',5);
     l(44,97,44+side*15,102,'#493244',7);l(45,96,46+side*15,103,'#a5674a',4)
    }
    r(37,58,21,49,'#3d3149');r(40,65,15,40,'#774652');r(41,77,5,28,'#b57050');
    r(43,92,2,9,'#e39e61');r(51,85,2,15,'#432f47');r(46,103,7,5,'#432f47');
    for(let i=0;i<8;i++)l(32+i*5,108,30+i*5,105-rand(6),i%2?c[2]:c[3],2)
  }
  let parts=small?[[19,30,16],[73,30,18],[47,26,20],[25,21,15],[61,24,19],[42,18,16]]:
   [[48,70,19],[21,62,16],[76,58,16],[31,71,14],[62,69,14],[24,47,20],[75,43,17],[50,56,24],[26,35,16],[64,27,18],[44,33,21],[45,20,17]];
  parts=parts.map(([x,y,v])=>[x+rand(4)-2,y+rand(4)-2,v]);
  for(let [x,y,v] of parts)o(x,y,v+2,v*.88+2,c[0]);
  for(let [x,y,v] of parts){
   const shadowed=y>(small?26:57),tone=shadowed?1:2;
   o(x,y,v,v*.88,c[tone]);
   o(x-1,y-3,v-1,v*.74,c[tone+1]);
   o(x-3,y-5,v*.8,v*.54,c[tone+2]);
   // Tufts and broken, sunward tips. Offsets kept on the texture grid.
   for(let j=0;j<42;j++){
    let u=rand(v*2)-v,t=rand(v*1.6)-.8*v;
    if(u*u+t*t*1.2>v*v*.99)continue;
    let light=Math.min(6,Math.max(tone,tone+Math.round(1.26-t/v*2.28-u/v*.7+rng()-.5)));
    let px=x+u,py=y+t;
    r(px-2,py,5,2,c[light]);r(px,py-1,2,2,c[light]);
    if(j%4===0){r(px-3,py-2,2,2,c[light]);r(px+2,py+2,2,1,c[Math.max(1,light-1)])}
   }
   for(let j=0;j<6;j++){
     let px=x+rand(v*1.25)-v*.8,py=y+rand(v*.62)-v*.77;
     r(px,py,4,2,c[tone+3]);r(px+2,py-2,3,2,c[tone+3]);r(px+4,py-2,2,1,c[tone+4])
   }
   if(c===pink)for(let j=0;j<3;j++){
    let px=x+rand(18)-9,py=y+rand(16)-7;
    stamp(px,py,['.A.A.','AAAAA','.ABA.','AA.AA'],{A:c[5],B:'#fffaba'})
   }
  }
 })
}
function flower(seed,colors){
 const rng=generator(seed),pick=n=>floor(n*rng());
 return paint(48,25,(r,o,l,stamp)=>{
   for(let i=0;i<34;i++){
    const x=pick(43),y=21+pick(4);
    l(x,y,x-3+pick(7),y-pick(11)-2,['#338955','#17615c','#76c74a'][i%3],2)
   }
   for(let i=0;i<9;i++){
    const x=2+i*4+pick(4),y=pick(13)+1;
    const [a,b,d]=colors[pick(colors.length)];
    l(x+2,y+4,x+2,21,'#1e7355',1);
    stamp(x,y,['..aa...','abbbba.','bbwwbba','abwaaba','dbbbbd.','.ddbd..'],{a,b,d,w:'#fff291'})
   }
 })
}
function makeFence(){
 return paint(128,32,(r,o,l)=>{
   const dark='#70424b',deep='#af6d4d',sand='#edac6a',gold='#ffd694',white='#fff2c3';
   for(let j of [10,21]){
    r(0,j,128,7,dark);r(0,j+1,128,5,deep);r(0,j+1,128,3,sand);r(0,j+1,128,1,gold)
   }
   for(let x=4;x<128;x+=16){
     r(x,5,10,26,dark);r(x+2,3,6,3,dark);
     r(x+1,6,8,23,deep);r(x+2,4,6,23,sand);r(x+1,6,6,18,gold);r(x+3,4,4,3,white);r(x+1,6,2,17,white);
     r(x+4,11,2,2,deep);r(x+4,22,2,2,deep)
   }
 })
}
function lamp(){
 return paint(26,68,(r,o,l)=>{
  const a='#162340',b='#33415d',c='#647896',d='#ffd061';
  r(9,16,8,49,a);r(10,18,5,45,b);r(10,22,2,40,c);
  r(6,60,14,7,a);r(7,61,12,4,b);r(7,61,4,3,c);
  r(7,55,12,5,a);r(8,56,10,2,c);
  r(5,8,16,19,a);r(7,11,12,13,'#ffaa42');r(8,12,10,10,'#ffe587');r(10,13,6,8,'#fffecb');
  r(3,23,20,3,a);r(5,23,16,1,d);r(3,8,20,3,a);r(1,10,24,2,a);
  for(let i=0;i<7;i++)r(10-i,2+i,6+2*i,1,i===6?c:b);
  r(11,0,4,4,a);r(12,0,2,3,d);r(9,28,8,3,d);r(6,8,4,1,'#b6d6d7')
 })
}
function sign(){
 return paint(44,40,(r,o,l,stamp)=>{
   r(18,16,9,24,'#54354a');r(20,20,4,18,'#ca8056');
   r(3,3,37,23,'#553446');r(4,4,35,19,'#c2734c');r(6,6,32,15,'#ffd585');r(8,7,28,12,'#ffedbc');
   r(0,1,43,5,'#65374b');r(2,1,39,3,'#f67e4d');
   stamp(15,8,['.....OOO.....','....OOOOO....','...OOOOOOO...','..OOOOOOOOO..','.OO..OOO..OO.','.....OOO.....','.....OOO.....','.....OOO.....','.....OOO.....'],{O:'#a14a40'})
 })
}
function bench(){
 return paint(62,30,(r,o,l)=>{
   for(let x of [5,49]){r(x,0,7,30,'#2a3450');r(x+1,0,3,28,'#506788')}
   for(let y of [1,8,17]){
    r(1,y,60,7,'#62384a');r(2,y+1,58,4,'#c16c43');r(2,y+1,58,2,'#f5ae64');
    r(7,y+2,2,2,'#733847');r(51,y+2,2,2,'#733847')
   }
 })
}


function terrain(narrow){
 const rng=generator(8719),rand=n=>floor(rng()*n),S=26,worldSize=72,N=worldSize*S;
 const map=paint(N,N,(r,o,l,stamp,g)=>{
   const grass=['#5ebb68','#72c95f','#86d363','#9bdb63','#ade269'];
   r(0,0,N,N,grass[2]);
   for(let i=0;i<5800;i++){
    const x=rand(N),y=rand(N),w=rand(15)+5;
    o(x,y,w*2,w,grass[1+rand(3)])
   }
   for(let i=0;i<48500;i++){
     let x=rand(N),y=rand(N),w=2+rand(5);
     r(x,y,w,1+rand(2),i%3?grass[1]:grass[4]);
     if(i%5===0){
       stamp(x,y,['a...a..','ab.ab.c','.baaba.','..aaa..'],{a:'#4bae64',b:'#73c552',c:'#c2eb67'})
     }
   }
   for(let i=0;i<4100;i++){
    let x=rand(N),y=rand(N);
    stamp(x,y,['..a..','aabaa','.baa.','..cc.'],{a:['#fff0ad','#faffd3','#f3ed84'][i%3],b:'#ffad53',c:'#48ac60'})
   }
   const px=x=>round((x+36)*S);
   function path(x,z,w,d,cut=0){
     const x0=px(x-w*.5),y0=px(z-d*.5),width=round(w*S),height=round(d*S),edge=round(cut*S);
     function inset(j){return Math.max(0,edge-Math.min(j,height-j))}
     const steps=['#4fa85c','#a2ce5b','#e8ae69','#ffda93'];
     for(let z=0;z<4;z++){
        let grow=6-2*z;
        for(let i=-grow;i<height+grow;i++){
          let offset=inset(Math.max(0,Math.min(i,height)));
          r(x0+offset-grow,y0+i,width-2*offset+grow*2,1,steps[z])
        }
     }
     for(let i=0;i<height*width/36;i++){
        const j=rand(height),x=rand(width),u=inset(j);
        if(x<u+2||x>width-u-8)continue;
        r(x0+x,y0+j,rand(6)+1,rand(2)+1,['#f6ca81','#ffdf99','#ffe4a8','#ffcf87'][rand(4)]);
        if(i%12===0){
          r(x0+x+1,y0+j+1,4,1,'#eab26e');r(x0+x,y0+j,4,1,'#fff3c8')
        }
     }
   }
   path(0,0,3.7,70);
   const hx=narrow?4.12:5.9,hz=narrow?-11.65:-8.32;
   for(const side of [-1,1])path(side*hx,hz+4,2.14,7.8);
   path(0,narrow?.4:1.15,63,narrow?3.5:4);
   path(0,narrow?.66:1,narrow?14:23.55,narrow?14.25:9.1,narrow?2.05:2.45);
   // Staggered warm limestone paving. Corners and chips are drawn a pixel at a time.
   const cx=narrow?8:14,cy=narrow?11:7;
   for(let j=-cy;j<=cy;j++)for(let i=-cx;i<=cx;i++){
    let x=i*.78+(j%2?.39:0),z=(narrow?.55:1)+j*.55;
    if(abs(x)+abs(z-1)>(narrow?11.2:12.7)||abs(x)>(narrow?6.3:10.7))continue;
    let u=px(x)-10,v=px(z)-7;
    if(rand(12)===0)continue;
    let stone=['#ffe7ad','#ffdf9b','#ffe3a1','#ffdb92','#ffe7a5'][rand(5)];
    r(u+1,v+2,17,12,'#eeb776');r(u,v+3,19,9,'#f6c67a');
    r(u+2,v,15,13,stone);r(u,v+2,19,9,stone);r(u+1,v+1,17,11,stone);
    r(u+2,v,11+rand(4),1,'#fff1bc');r(u+1,v+1,2,1,'#fff1bc');
    if(rand(3)===0)r(u+12,v+2+rand(8),rand(4)+1,1,'#ffd699')
   }
   for(let i=0;i<1100;i++){
    let x=rand(N),y=rand(N);
    r(x,y,3,2,'#ffad9d');r(x+1,y-1,2,2,'#ffdae0')
   }
   // Flower borders along the lane.
   for(let sg of [-1,1])for(let y=px(narrow?8.9:6.1);y<px(15);y+=5+rand(4)){
    const x=px(sg*(2.24+rng()*.55));
    stamp(x,y,['.aaa..','abaaba','.acaa.','..a..d','dded..','..d...'],{a:'#fff8d4',b:'#f99881',c:'#ffd145',d:'#289152',e:'#7cc94b'})
   }
   // Stitch the banks with grass, vertical rock chips, foam and wave clusters.
   const stream=hz-3.23;
   for(let i=0;i<N;i++){
     let bend=round(sin(i*.017)*10+sin(i*.043)*3);
     let y=px(stream)+bend,dy=round(S*4.25)+round(sin(i*.031)*5);
     r(i,y-dy-5,1,dy+11,'#3c9152');r(i,y-dy-1,1,dy+4,'#9ac948');
     r(i,y-dy,1,dy,'#307c89');r(i,y-dy+3,1,dy-5,'#3acbc0');r(i,y-dy+9,1,dy-20,'#289ec3');
     r(i,y-dy+13+rand(2),1,dy-28,'#328cce');
     r(i,y-dy,1,9+rand(3),['#726580','#8f747b','#ad8c7c'][floor(i/6)%3]);
     r(i,y-dy,1,3,'#d7b175');r(i,y-dy+10+rand(2),1,2,'#bdffda');r(i,y-4-rand(3),1,2,'#97f6e4')
   }
   for(let j=0;j<1770;j++){
     const x=rand(N),y=px(stream)-25-rand(56),w=rand(10)+3;
     r(x,y,w,1+rand(2),['#50d1d3','#3bb8d7','#257ac0'][rand(3)]);
     if(j%8===0)r(x+w,y-1,4,1,'#b3f7fe')
   }
 });
 return {map,worldSize}
}
function bridge(g,z){
 // Short timber footbridge with carved posts and gilt finials.
 const timbers=paint(92,165,(r,o,l)=>{
   r(0,0,92,165,'#6d3e4d');
   for(let i=0;i<15;i++){
    r(0,i*11+1,92,9,i%2?'#d6824d':'#ea9b5a');r(0,i*11+1,92,2,'#ffce7b');
    r(i*19%57,i*11+5,23,1,'#bb6546');
    for(let x of [5,84])r(x,i*11+4,3,3,'#714055')
   }
 });
 sheet(g,0,.082,z,3.44,6.8,timbers,true);
 for(let s of [-1,1]){
  block(g,1.62*s,.34,z,.13,.12,6.78,'#8c4a47');
  block(g,1.62*s,.64,z,.15,.17,6.8,'#b8533a');
  block(g,1.62*s,.73,z,.17,.045,6.8,'#ffac59');
  for(let i=-2;i<=2;i++){
   block(g,1.62*s,.48,z+1.65*i,.25,.93,.25,'#74374a');
   block(g,1.62*s,.55,z+1.65*i+.13,.18,.7,.012,'#ba5443');
   block(g,1.62*s,.97,z+1.65*i,.33,.19,.33,'#ffa535');
   block(g,1.62*s,1.08,z+1.65*i,.28,.065,.28,'#ffed8c')
  }
 }
}
function sky(scene){
 const horizon=paint(1152,224,(r,o,l)=>{
  let rng=generator(802);
  for(let y=0;y<224;y++){
   let n=Math.min(1,Math.max(0,floor((y-13)/4)/22));
   r(0,y,1152,1,'rgb('+round(51+148*n)+','+round(143+98*n)+','+round(225+22*n)+')')
  }
  for(let i=0;i<32;i++){
    const x=rng()*1152,y=45+rng()*46;
    r(x-30,y,65,3,'#fffbda');
    for(let j=0;j<8;j++){
     let w=5+rng()*11;
     o(x-25+j*7,y-w*.37,w,w*.67,'#faffef')
    }
  }
  for(let i=0;i<3;i++)for(let x=0;x<1152;x++){
    let a=tau*x/1152;
    let y=99+i*14-abs(sin(9*a+i*.52))*17-sin(19*a+2*i)*6+sin(53*a)*1.55;
    r(x,y,1,161,['#81b7db','#518db1','#317888'][i]);
    if(i===0&&y<81)r(x,y,1,2+round((81-y)*.47),'#e1fff2')
  }
 });
 const m=new T.MeshBasicMaterial({map:horizon,side:T.BackSide,fog:false,depthWrite:false});
 const dome=new T.Mesh(new T.CylinderGeometry(80,80,100,64,1,true),m);
 dome.renderOrder=-10;scene.add(dome);
 return dome
}


let library;
export function makeGarden(narrow){
 if(!library)library={
  trees:[greens,sea,lime,pink,pink,greens].map((c,i)=>leaves(c,165+i*243)),
  bush:[greens,lime,sea].map((c,i)=>leaves(c,293+i*423,true)),
  flowers:[0,1,2].map(i=>flower(123+i*77,[[['#ff8364','#ff5958','#c53e50'],['#ffffeb','#fff6ca','#dd9851']],[['#fff292','#ffc537','#ff742a'],['#ffbed6','#ff77a1','#c6426c']],[['#b8d5ff','#6a8eff','#7656b5'],['#ffffdd','#ffedc4','#ee9651']]][i])),
  fence:makeFence(),lamp:lamp(),bench:bench(),sign:sign()
 };
 const lib=library,g=new T.Group(),blocks=[],opaque=[],people=[],rng=generator(731);
 const {worldSize,map}=terrain(narrow);
 sheet(g,0,0,0,worldSize,worldSize,map,true);
 const hx=narrow?4.12:5.9,hz=narrow?-11.65:-8.32,river=hz-5.29;
 const building=(x,z,kind,scale=1,ry=0)=>{
  const b=house(kind);b.position.set(x,.01,z);b.scale.setScalar(scale);b.rotation.y=ry;g.add(b);
  shadow(g,x+.19,z+.06,7.95*scale,5.4*scale);
  opaque.push([b,x,z,3.05*scale]);
  const side=abs(sin(ry))>.5;
  blocks.push([x,z,(side?1.81:2.84)*scale,(side?2.84:1.85)*scale]);
 };
 function tree(x,z,h,id){
  let m=sprite(g,x,0,z,h*96/112,h,lib.trees[id%lib.trees.length]);
  shadow(g,x+.14,z,h*.79,h*.48);
  if(z>-26&&z<19&&abs(x)<19){blocks.push([x,z,h*.16,h*.15]);opaque.push([m,x,z,h*.31])}
 }
 const bush=(x,z,w,kind)=>{sprite(g,x,0,z,w,w*.51,lib.bush[kind%3]);shadow(g,x,z,w*.94,w*.49)};
 const blooms=(x,z,w,k)=>sprite(g,x,.01,z,w,w*.52,lib.flowers[k%3]);
 const light=(x,z)=>{sprite(g,x,0,z,.95,2.45,lib.lamp);shadow(g,x,z,.77,.53);blocks.push([x,z,.20,.20])};
 function fence(x,z,w){sheet(g,x,w*.125,z,w,w*.25,lib.fence);blocks.push([x,z,w*.5,.06])}
 const dome=sky(g); // A panoramic mountain backdrop for walking and looking up.
 bridge(g,river);
 for(let side of [-1,1]){
  building(side*hx,hz,side<0?'clinic':'mart',narrow?.96:1.03);
  building(side*13.75,hz+.84,side===1?'inn':'home',1.03);
  building(side*6.2,river-7,side>0?'home':'inn',1.1);
  building(side*16.65,7,side>0?'inn':'home',1.1,-side*PI/2);
  tree(side*(hx+4.24),hz+1.36,5.24,side<0?3:0);
  tree(side*(hx+5.39),hz-1.75,4.4,1);
  tree(side*2.2,river+2.82,3.2,side<0?0:3);
  for(let i=0;i<15;i++){
   const x=side*(2.8+i*2.6);
   tree(x,river-3.55-rng()*1.1,3.8+rng()*1.7,[0,2,1,3,5][i%5]);
   tree(x,river-10-rng()*4,4.8+rng()*3,[1,5,0,3,2][i%5]);
   tree(x,17.9+rng()*4,4.7+rng()*2.6,[2,5,1,3,0][i%5]);
   tree(side*(18.7+rng()*3),-28+i*3.15,4+rng()*4,[0,5,2,1][i%4])
  }
  for(let i=0;i<10;i++)tree(side*(23+rng()*6),-24+i*4.8,5+rng()*5,1);
  const zz=hz+3.21;
  const inner=narrow?1.96:3.62;
  light(side*inner,zz+.18);light(side*2.42,river-3.35);
  if(!narrow){
   bush(side*2.32,zz-.16,1.66,0);blooms(side*2.38,zz+.4,1.43,1);
  }
  bush(side*(hx+2.55),zz-.2,2.18,1);blooms(side*(hx+2.32),zz+.19,1.74,0);
  fence(side*(hx+3.86),zz+.58,4.24);
  for(let j=0;j<4;j++)blooms(side*(hx+2.31+j*1.1),zz+.76,1.22,(j+1)%3);
  if(!narrow){
   tree(side*13.35,-1.07,4.24,side===1?4:2);
   bush(side*11.35,-2.44,2.5,0);blooms(side*10.5,-1.98,1.35,1);
   fence(side*10.56,6.58,4.65);
   light(side*7.31,6.6);
   sprite(g,side*5.32,0,7.8,2.05,1.01,lib.bench);shadow(g,side*5.32,7.8,2.5,1);
   blocks.push([side*5.32,7.8,1,.33]);
  }
  let fz=narrow?10.4:7.8;
  for(let j=0;j<6;j++){
    let x=side*((narrow?3.5:6.98)+j*1.26),z=fz+rng()*1.1;
    bush(x,z,1.74+rng()*.8,j);
    blooms(x,z+.64,1.38,j+1);
    if(!narrow||j>1)blooms(x,z+1.3,1.54,j+2);
  }
  for(let j=0;j<6;j++){
    let x=side*(3+rng()*2.8),z=fz+1.52+j*.79;
    blooms(x,z,1.41,j);
    if(j%2===1)bush(side*6.22,z,1.73,2)
  }
  tree(side*(narrow?6.8:11.34),narrow?14.28:11.86,5.4,side<0?0:4);
  tree(side*(narrow?7.4:13.08),narrow?11.94:10.1,4.9,side<0?4:0);
  tree(side*(narrow?5.22:8.87),narrow?15.4:13.78,4.4,side<0?3:2);
  tree(side*6.23,16.55,4.8,1);
  for(let i=0;i<10;i++){
   bush(side*(12.5+rng()*1.7),-1.4+i*1.12,1.8+rng(),i);
   if(i%2===0)blooms(side*12.14,i*1.39,1.54,i)
  }
 }
 sprite(g,1.52,0,hz+2.39,1.15,1.09,lib.sign);
 for(const [kind,x,z,amp] of [['girl',0,hz+1.22,.83],['boy',narrow?-4.35:-6.04,hz+3.15,1.12],['elder',1,river-5.32,1.3]]){
   let a=actor(kind);g.add(a);a.scale.setScalar(.84);people.push({a,x,z,amp})
 }
 const petalMap=paint(8,8,(r,o,l)=>{r(1,2,5,4,'#ff8ca6');r(2,1,5,4,'#ffcee1');r(5,1,2,2,'#fff7ed')});
 const petals=[];
 for(let i=0;i<46;i++){
   const size=.067+rng()*.095;
   const s=sprite(g,0,0,0,size,size,petalMap);petals.push([s,rng()*34-17,rng()*23-12,rng()*10])
 }
 function update(t,camera,walk,px,pz,first){
  dome.position.copy(camera.position);
  for(let i=0;i<people.length;i++){
    const {a,x,z,amp}=people[i],step=t*.56+2*i,v=cos(step);
    a.position.set(x+amp*sin(step),.026,z+(i===0?cos(step):0)*.72);
    a.userData.update(t,abs(v)<.36?'down':v>0?'right':'left',abs(v)>.36)
  }
  const dx=camera.position.x-px,dz=camera.position.z-pz;
  for(const [obj,x,z,r] of opaque){
   const u=((x-px)*dx+(z-pz)*dz)/(dx*dx+dz*dz+.001);
   obj.visible=!walk||first||u<.015||u>1.11||Math.hypot(px+dx*u-x,pz+dz*u-z)>r+.28
  }
  for(const [s,x,z,offset] of petals){
    const f=(t*.56+offset)%6;
    s.position.set(x+sin(f*1.77+offset)*.61+f*.43,6.11-f,z+cos(f*1.46+offset)*.36);
    s.material.rotation=.2*sin(t*1.5)
  }
 }
 return {group:g,blocks,people,hx,hz,river,update}
}

