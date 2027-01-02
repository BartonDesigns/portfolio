import * as T from './vendor/three.module.min.js';

// The buildings are drawn in their own 32-unit construction grid, with a
// separate hand-painted color atlas for each house. All elevations are 3D.
const prototypes=new Map();
const dark='302442',shade='5a4251',plum='835055',bark='9e5941',oak='d5824b',
 honey='fcb859',cream='fff0c5',white='ffffec',ivory='ffe9c1',shell='ebbb90',
 clay='ce9179',night='274062',glass='4279a8',aqua='5ac1d1',foam='abf6ea',
 pine='165453',leaf='238359',sprout='76bc48',mint='c4e963',rose='ee4956',
 blush='ff99a0',gold='ffce4b';
const tiles={
 clinic:['652642','9c3244','bc3847','e04748','f75f50','ff8365','ffbd85'],
 mart:  ['22255b','334684','385fac','327ac6','369ce4','68c8f2','b7ebf2'],
 home:  ['392a51','503e67','655076','886095','af76a2','d497b3','ffcab7'],
 inn:   ['203853','235669','1b6a73','23877f','30aa89','78cf99','cbefac']
};
export function house(kind='home'){
  if(!tiles[kind])kind='home';
  if(!prototypes.has(kind))prototypes.set(kind,build(kind));
  return prototypes.get(kind).clone()
}

function build(kind){
 const clinic=kind==='clinic', mart=kind==='mart', civic=clinic||mart, inn=kind==='inn';
 const roof=tiles[kind],wall=civic?cream:inn?'f8c984':'ffdcac';
 const atlas=document.createElement('canvas');
 atlas.width=atlas.height=512;
 const g=atlas.getContext('2d');
 let ox=2,oy=2,row=0,W,H;
 const verts=[],uv=[];
 function rect(x,y,w,h,c){
   const x0=Math.max(0,x),y0=Math.max(0,y),dx=Math.min(W,x+w)-x0,dy=Math.min(H,y+h)-y0;
   if(dx>0&&dy>0){g.fillStyle='#'+c;g.fillRect(ox+x0,oy+y0,dx,dy)}
 }
 function frame(x,y,w,h,border,fill,n=1){rect(x,y,w,h,border);rect(x+n,y+n,w-2*n,h-2*n,fill)}
 function trim(x,y,w,h,n,c){rect(x+n,y,w-2*n,h,c);rect(x,y+n,w,h-2*n,c)}
 function pixels(x,y,art,colors,s=1){
   art.forEach((line,j)=>{for(let i=0;i<line.length;i++)if(colors[line[i]])rect(x+s*i,y+s*j,s,s,colors[line[i]])})
 }
 function paint(w,h,fn){
   if(ox+w+2>512){ox=2;oy+=row+4;row=0}
   if(oy+h+2>512)throw new Error('House atlas is full');
   W=w;H=h;fn(w,h);let tex=[ox,oy,ox+w,oy+h];ox+=w+4;row=Math.max(row,h);return tex
 }
 function panel(tex,a,b,c,d){
   const [l,t,r,f]=tex;
   for(const [point,u,v] of [[a,l,t],[d,l,f],[b,r,t],[b,r,t],[d,l,f],[c,r,f]]){
     verts.push(...point);uv.push(u/512,1-v/512)
   }
 }
 const solid=new Map();
 function tone(c){
   if(!solid.has(c)){const [x,y]=paint(6,6,()=>rect(0,0,6,6,c));solid.set(c,[x+2,y+2,x+4,y+4])}
   return solid.get(c)
 }
 function face(tex,l,b,r,t,z){panel(tex,[l,t,z],[r,t,z],[r,b,z],[l,b,z])}
 function side(tex,x,b,t,z0,z1){panel(tex,[x,t,z0],[x,t,z1],[x,b,z1],[x,b,z0])}
 function top(tex,l,r,y,z0,z1){panel(tex,[l,y,z0],[r,y,z0],[r,y,z1],[l,y,z1])}
 function box(l,b,z0,r,t,z1,front,cap,edge,base){
   const f=typeof front==='string'?tone(front):front;
   face(f,l,b,r,t,z1);face(tone(edge),r,b,l,t,z0);
   side(tone(edge),l,b,t,z0,z1);side(tone(edge),r,b,t,z1,z0);
   top(typeof cap==='string'?tone(cap):cap,l,r,t,z0,z1);
   if(base)top(tone(base),l,r,b,z1,z0)
 }
 // Warm window interiors, blue panes, trim, and paired sky reflections.
 function windowPane(x,y,w,h,shop=false){
   const trimTone=civic?roof[2]:bark;
   rect(x-1,y-1,w+3,h+4,clay);
   frame(x-1,y-1,w+2,h+2,dark,trimTone,2);frame(x+1,y+1,w-2,h-2,civic?white:honey,dark,2);
   const t=x+4,u=y+4,a=w-8,b=h-8;
   rect(t,u,a,b,night);rect(t,u+2,a,b-2,glass);rect(t,u+6,a,b-6,civic?aqua:'efad63');
   rect(t,u+10,a,b-10,civic?'96e2d9':'ffe57d');
   for(let j=0;j<Math.min(10,b-3);j++){
     rect(t+11-j,u+1+j,3,1,civic?foam:cream);rect(t+16-j,u+1+j,1,1,civic?foam:white);
   }
   if(shop){
     const colors=[rose,gold,leaf,'8564b0',aqua];
     for(let j=0;j<2;j++){
       const yy=u+b-j*9;
       for(let i=0;i<5;i++){
         let k=(i+2*j+(x>80?1:0))%5,X=t+1+i*6,h0=4+(k%3);
         rect(X,yy-h0,5,h0,night);rect(X+1,yy-h0,3,h0-1,colors[k]);
         rect(X+1,yy-h0-1,3,1,cream);rect(X+1,yy-h0+1,2,1,white)
       }
       rect(t,yy-1,a,2,shade);rect(t,yy-2,a,1,honey)
     }
   } else if(!civic) {
      for(let j=1;j<4;j++)rect(t+j*Math.floor(a/4),u,1,b,bark);
      for(let i=4;i<b;i+=6)rect(t,u+i,a,1,oak);
   } else {
      rect(t,u+b-7,a,7,'4b96b8');rect(t,u+b-6,a,1,'7dd7dd');
      for(let i=0;i<3;i++){rect(t+2+i*5,u+b-5,3,4,night);rect(t+2+i*5,u+b-6,3,2,[white,mint,blush][i])}
   }
   rect(t+Math.floor(a/2)-1,u,3,b,night);rect(t+Math.floor(a/2)-1,u,1,b,civic?white:honey);
   rect(t,u+7,a,2,night);rect(t,u+7,a,1,civic?foam:honey);
   rect(x-3,y+h,w+6,4,dark);rect(x-2,y+h,w+4,2,civic?white:honey);rect(x-2,y+h+2,w+4,1,civic?roof[3]:bark);
 }
 function plank(x,y,w,h){rect(x,y,w,h,dark);rect(x+1,y,w-2,h,bark);rect(x+1,y,1,h,oak);for(let i=6;i<h;i+=12)rect(x+2,y+i,1,6,plum)}
 function facade(w,h,front){
   frame(0,0,w,h,dark,wall,2);
   const center=w/2;
   // Shaded courses of cut stone along the bottom and the row of lintels.
   rect(2,2,w-4,10,shell);rect(2,0,w-4,7,clay);
   for(let i=2;i<w-2;i+=8){rect(i,9,5,4,shade);rect(i,9,3,3,civic?roof[3]:oak)}
   rect(1,13,w-2,2,civic?roof[1]:shade);rect(1,15,w-2,1,civic?roof[5]:honey);
   for(let i=0;i<2;i++){
     let Y=h-14+i*6;
     rect(1,Y,w-2,6,plum);
     for(let j=2-i*6;j<w-2;j+=12) {
       rect(j,Y,11,5,civic?'baa4a0':clay);rect(j+1,Y,9,1,civic?'ddc9b4':shell);
       rect(j+1,Y+1,1,3,civic?'d5bfb6':shell)
     }
   }
   rect(0,h-2,w,2,dark);rect(1,h-17,w-2,3,civic?roof[2]:shade);rect(1,h-17,w-2,1,civic?roof[5]:oak);
   if(!civic)for(let x=10;x<w-5;x+=14)rect(x,16,1,h-33,shell);
   for(const x of [2,w-9]){
     if(civic){rect(x,13,7,h-16,clay);rect(x+1,16,4,h-21,white);rect(x+1,16,1,h-20,shell)}
     else plank(x,6,6,h-8)
   }
   if(!front){windowPane(14,24,30,28);windowPane(w-44,24,30,28);return}
   // Projecting beams on either side of the entrance.
   for(const x of [14,w-56])windowPane(x,21,42,32,mart);
   for(const x of [61,w-67]){
     if(civic){
       rect(x-3,14,11,50,shell);rect(x,16,6,50,clay);rect(x,16,4,50,white);
       for(let y=21;y<57;y+=9)rect(x,y,5,1,shell)
     } else plank(x,8,6,h-10)
   }
   // Recessed, double sliding entrance with a brass kick plate.
   const door=center-18;
   rect(door-4,15,44,h-15,shell);frame(door-3,18,42,h-18,dark,civic?roof[1]:bark,2);
   rect(door,19,36,h-19,dark);
   for(let x of [door+1,center+1]){
     frame(x,24,16,45,civic?roof[3]:oak,civic?foam:honey,2);
     frame(x+2,27,12,29,dark,civic?glass:'faad55');
     rect(x+3,28,10,5,night);rect(x+3,37,10,17,civic?aqua:'ffd56b');
     for(let i=0;i<8;i++){
       rect(x+10-i,32+i,3,1,civic?foam:white);rect(x+10-i,38+i,1,1,civic?foam:white)
     }
     if(!civic)for(let j=0;j<4;j++)rect(x+5+j*2,27,1,37,bark);
     rect(x+2,50,12,2,civic?white:shade);rect(x+2,57,12,9,civic?roof[2]:bark);
     rect(x+4,58,8,1,civic?roof[4]:oak)
   }
   for(const x of [center-6,center+2]){frame(x,46,4,9,dark,honey);rect(x+1,47,1,5,white)}
   rect(center-19,69,38,2,honey);
   if(!mart)for(let x of [12,w-28]){
     rect(x,15,16,2,civic?white:honey);rect(x+10,60,7,2,shell);rect(x,59,6,2,shell)
   }
 }
 const front=paint(176,74,(w,h)=>facade(w,h,true));
 const end=paint(104,74,(w,h)=>facade(w,h,false));
 face(front,-88,0,88,74,52);face(front,88,0,-88,74,-52);
 for(const x of [-88,88])side(end,x,0,74,-52,52);
 // Two shallow stone steps with pale outlines.
 box(-26,0,52,26,3,69,shade,shell,plum);
 box(-26,2,54,26,3.05,69.1,cream,cream,clay);
 box(-23,3,52,23,6,62,clay,white,plum);
 box(-23,3.1,52,23,4,62.1,shade,shade,shade);
 if(mart||clinic)top(tone(roof[3]),-15,15,6.12,52.1,59);


 // Seven staggered rows of glazed clay tiles with alternating bevels.
 const shingles=paint(196,84,(w,h)=>{
   const p=roof;
   rect(0,0,w,h,p[1]);
   for(let row=0;row<7;row++){
     const y=row*12;
     for(let i=-1;i<14;i++){
       const x=i*16+(row%2)*8+2;
       let sparkle=((i*13+row*3)%5===0),base=row<2?4:row<5?3:2;
       rect(x,y,15,10,p[base]);rect(x+1,y,13,9,p[base+1]);rect(x+1,y,3,9,p[base+2]);
       rect(x+3,y+1,9,1,p[base+2]);
       rect(x+1,y+9,12,2,p[base]);rect(x+3,y+11,9,1,p[1]);rect(x+4,y+10,7,1,p[base+1]);
       if(sparkle){rect(x+2,y+3,5,1,p[6]);rect(x+3,y+4,2,1,p[5])}
     }
   }
   for(const x of [0,w-6]){
     rect(x,0,6,h,dark);rect(x+1,0,4,h,p[2]);rect(x+1,0,2,h,p[5]);
     for(let y=0;y<h;y+=12)rect(x+1,y,4,1,p[1])
   }
   rect(0,0,w,2,p[2]);rect(0,h-2,w,2,p[0])
 });
 const trimBoard=paint(196,8,(w,h)=>{
   rect(0,0,w,h,dark);rect(2,0,w-4,6,roof[2]);rect(2,0,w-4,2,roof[4]);
   rect(5,4,w-10,2,civic?cream:honey);
   for(let x=7;x<w-6;x+=16){rect(x,0,3,4,roof[1]);rect(x,0,1,3,roof[4])}
 });
 box(-98,70,-66,98,78,66,trimBoard,roof[0],roof[0],shade);
 face(trimBoard,98,70,-98,78,-66.1);
 for(let i of [-1,1]){
   panel(shingles,[-98*i,128,0],[98*i,128,0],[98*i,78,66*i],[-98*i,78,66*i]);
 }
 const gable=paint(132,52,(w,h)=>{
   for(let j=0;j<51;j++){
     let extent=Math.floor((j+1)*66/51);
     rect(66-extent,j,2*extent,1,dark);rect(68-extent,j,2*extent-4,1,roof[3]);
     rect(71-extent,j,2*extent-10,1,roof[1]);rect(74-extent,j,2*extent-16,1,shell);
   }
   plank(63,9,6,42);
   rect(27,37,78,5,shade);rect(29,37,74,2,oak);
   frame(55,22,22,15,dark,night,2);
   for(let y=24;y<35;y+=3)rect(57,y,18,1,oak)
 });
 for(const x of [-97.9,97.9])side(gable,x,78,129,-66,66);
 const ridge=paint(198,10,(w,h)=>{
   rect(0,0,w,h,roof[0]);rect(1,1,w-2,8,roof[3]);rect(2,2,w-4,4,roof[5]);rect(3,2,w-6,1,roof[6]);
   for(let x=4;x<w;x+=16){rect(x,1,2,8,roof[1]);rect(x+2,1,1,6,roof[4])}
 });
 box(-99,125,-5,99,132,5,ridge,ridge,roof[0]);
 // The mural crest sits proud of the eaves and casts a raised bottom edge.
 if(clinic){
   const crest=paint(78,48,(w,h)=>{
     for(const x of [0,49]){
       trim(x,17,29,14,3,dark);trim(x+2,19,25,10,2,honey);
       rect(x+3,19,22,3,white);rect(x+4,26,20,2,oak);
       rect(x===0?0:74,21,4,3,white)
     }
     for(const [r,col,yy] of [[24,dark,24],[22,oak,24],[21,honey,23],[20,white,22],[18,cream,23]]){
       for(let y=-r;y<r;y++){
         let half=Math.round(Math.sqrt(r*r-(y+.5)*(y+.5)));rect(39-half,y+yy,half*2,1,col)
       }
     }
     pixels(25,11,[
       '..####..####..','.##rr####rr##.','.#whhrr#rrrr#.','##wwhrrrrrrr##',
       '#rhhrrrrrrrrb#','#rrrrrrrrrrrb#','#rrrrrrrrrrbb#','.#rrrrrrrrbb#.',
       '..#rrrrrrbb#..','...#rrrrbb#...','....#rrbb#....','.....#bb#.....','......##......'
     ],{'#':'912541',r:rose,h:blush,w:white,b:'ce2d45'},2)
   });
   box(-14,65,41,14,104,63,roof[0],roof[2],roof[1]);
   face(crest,-39,69,39,117,67.2)
 }else if(mart){
   const board=paint(88,32,(w,h)=>{
     trim(0,0,w,h,4,dark);trim(2,2,w-4,h-4,3,honey);
     trim(2,2,w-4,h-7,3,'ffea91');trim(4,4,w-8,h-8,2,night);trim(5,5,w-10,h-10,2,roof[2]);
     rect(6,6,w-12,8,roof[3]);
     const letters=[
       ['01111','10000','10000','01110','00001','00001','11110'],
       ['10001','10001','10001','11111','10001','10001','10001'],
       ['01110','10001','10001','10001','10001','10001','01110'],
       ['11110','10001','10001','11110','10000','10000','10000']
     ];
     letters.forEach((art,i)=>{pixels(10+i*18,8,art,{1:night},3);pixels(9+i*18,6,art,{1:white},3)});
     for(let x of [3,82])rect(x,15,3,3,bark)
   });
   const hood=paint(82,31,(w,h)=>{
     rect(0,0,w,h,roof[0]);rect(2,1,w-4,h-3,roof[2]);
     for(let x=3;x<80;x+=10){
       rect(x,1,9,h-3,roof[3]);rect(x+1,3,3,h-5,roof[5]);rect(x,5,1,h-9,roof[4])
     }
     rect(0,h-4,w,2,roof[5])
   });
   box(-41,73,34,41,101,66.9,roof[0],hood,roof[1]);
   face(board,-44,72,44,104,67)
 }else{
   // Masonry chimney and a little vent on the back slope.
   const chimney=paint(18,32,(w,h)=>{
     rect(0,0,w,h,shade);
     for(let y=0;y<8;y++)for(let i=0;i<3;i++)rect(i*8-(y%2)*4,y*4,7,3,y%3?oak:shell)
   });
   box(53,94,-22,71,127,-6,chimney,bark,plum);box(51,126,-24,73,132,-4,shade,oak,dark);
   top(tone(dark),54,70,132.25,-21,-7)
   // Small gabled lofts, with cedar braces and amber panes.
   const loft=paint(42,34,(w,h)=>{
     for(let y=0;y<h;y++){
       const q=Math.min(21,1+Math.floor(y*1.6));
       rect(21-q,y,2*q,1,dark);
       rect(23-q,y,2*q-4,1,y<15?honey:oak);
       rect(25-q,y,2*q-8,1,cream);
     }
     rect(0,13,w,3,bark);rect(1,13,w-2,1,honey);
     frame(6,14,30,17,dark,bark,2);rect(9,17,24,10,'ffbd67');rect(9,20,24,7,'fff19a');
     for(let x=13;x<33;x+=5)rect(x,16,2,12,shade);
     rect(7,22,28,1,oak);rect(4,30,34,2,bark);rect(4,30,34,1,honey);
     rect(12,10,18,2,shade);rect(15,7,12,1,shade)
   });
   const cap=paint(28,46,(w,h)=>{
     rect(0,0,w,h,roof[0]);rect(1,0,w-2,h-2,roof[2]);
     for(let y=1;y<45;y+=9){
       rect(2,y,24,7,roof[4]);rect(2,y,24,2,roof[5]);rect(2,y,2,6,roof[6])
     }
     rect(0,0,2,h,roof[5])
   });
   for(const cx of inn?[-50,50]:[0]){
     const z=inn?56:63,t=inn?123:119,b=t-34;
     face(loft,cx-21,b,cx+21,t,z);
     for(const i of [-1,1]){
       side(tone(bark),cx+i*21,b,t-13,z-45,z-.1);
       panel(cap,[cx,t+2,z-45],[cx+24*i,t-13,z-45],[cx+24*i,t-13,z+2],[cx,t+2,z+2]);
     }
     box(cx-2,t-.5,z-45,cx+2,t+3,z+2,roof[1],roof[5],roof[2])
   }
   if(inn){
     for(const i of [-1,1]){
       box(i*94-4,123,-8,i*94+4,132.25,9,roof[2],roof[5],roof[1]);
       face(tone(honey),i*94-2,126,i*94+2,130,9.1)
     }
   }
 }

 // Striped linen shade above the mart stalls, shorter awnings at the clinic.
 const canopyWidth=mart?168:clinic?66:54;
 const cloth=paint(canopyWidth,20,(w,h)=>{
   rect(0,0,w,h,dark);
   const bands=mart?13:7;
   for(let i=0;i<bands;i++){
     const x=1+Math.floor(i*(w-2)/bands),dx=1+Math.floor((i+1)*(w-2)/bands)-x;
     let bright=i%2&&!clinic;
     rect(x,1,dx,18,bright?cream:roof[4]);rect(x+1,3,dx-2,7,bright?white:roof[5]);
     rect(x,2,1,16,bright?shell:roof[2]);rect(x,13,dx,4,bright?'f5d6ae':roof[3]);rect(x,18,dx,1,bright?white:roof[6]);
   }
 });
 const fringe=paint(canopyWidth,9,(w,h)=>{
   const bands=mart?13:7;
   for(let i=0;i<bands;i++){
     const x=Math.floor(i*w/bands),dx=Math.floor((i+1)*w/bands)-x;
     let bright=i%2&&!clinic;
     trim(x,-3,dx,12,2,dark);trim(x+1,-3,dx-2,10,2,bright?shell:roof[2]);
     rect(x+1,0,dx-2,4,bright?white:roof[4]);rect(x+2,5,dx-4,1,bright?cream:roof[5]);
   }
 });
 const a=canopyWidth/2;
 panel(cloth,[-a,70,52],[a,70,52],[a,62,70],[-a,62,70]);
 face(fringe,-a,53,a,62,70);
 if(!mart)for(let x of [-a+2,a-5])box(x,2,56,x+3,60,60,clinic?white:oak,honey,shade);
 // Potted flowers in cedar boxes, lanterns and house numbers.
 const flowers=paint(38,18,()=>{
   for(let i=0;i<35;i++){
     const x=2+(i*7)%31,y=2+(i*3)%7;
     trim(x,y,6,6,1,pine);rect(x+1,y,4,4,leaf);rect(x+1,y,2,2,i%2?sprout:mint)
   }
   for(let i=0;i<5;i++){
     let x=3+7*i,y=1+(i*7)%4;
     pixels(x,y,['.r.r.','rrwrr','.w*w.','rrwrr','.r.r.'],{r:i%2?white:rose,w:i%2?cream:blush,'*':gold})
   }
   frame(1,11,36,7,dark,bark);rect(2,12,34,2,oak);rect(3,12,32,1,honey);
   for(let i=6;i<36;i+=6)rect(i,14,1,3,shade)
 });
 for(let x of [-53,53]){
   box(x-17,0,52,x+17,6,59,bark,pine,shade);
   face(flowers,x-19,0,x+19,18,59.2);
   top(tone(leaf),x-16,x+16,8,52.1,58)
 }
 const lamp=paint(12,22,()=>{
   rect(4,0,4,22,dark);trim(1,4,10,15,2,dark);trim(2,5,8,12,2,inn?rose:honey);
   rect(3,6,5,9,inn?blush:gold);rect(3,7,2,6,white);rect(0,3,12,3,dark);
   rect(2,2,8,2,oak);rect(2,17,8,1,shade);rect(4,19,4,1,honey)
 });
 for(let x of [-25,25])face(lamp,x-6,33,x+6,55,58.5);
 if(inn){
   const banner=paint(28,17,()=>{
     rect(0,0,28,17,night);rect(0,1,28,1,foam);rect(0,14,28,1,aqua);rect(13,7,2,10,dark);
     for(let x of [4,19])pixels(x,4,['..11..','..11..','111111','111111','..11..','..11..'],{1:cream})
   });
   face(banner,-14,37,14,54,61)
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts.map(v=>v/32),3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const tex=new T.CanvasTexture(atlas);
 tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 const mat=new T.MeshBasicMaterial({map:tex,alphaTest:.45,side:T.DoubleSide});
 const group=new T.Group();group.name='Village '+kind;group.add(new T.Mesh(geo,mat));return group
}

