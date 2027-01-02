import {swirl} from './swirl.js';
import * as T from './vendor/three.module.min.js';

// Original inventory illustrations. All coordinates below are individual
// texels, measured from the upper left of a sprite. No screen-space pass.
const ink=0x162044,night=0x33214c,ivory=0xfff7c1,ice=0xedffff;
const gold=[0x803141,0xbf5228,0xf0872e,0xffbd32,0xffdd55,0xfff79c,0xfffdeb];
const water=[0x192563,0x2143ac,0x226de9,0x15a4fd,0x19daff,0x76fffa,0xc7ffff,0xffffff];
const metal=[0x384376,0x6f78af,0x9dafdf,0xd7dffb,0xf9ffff,0x93f1ff,0xe4aafa];
function tile(w,h){
  const pixels=new Int32Array(w*h).fill(-1), foil=new Int16Array(w*h).fill(-1);
  const dot=(x,y,c,a=-1)=>{
    x=Math.round(x);y=Math.round(y);
    if(x>=0&&x<w&&y>=0&&y<h){pixels[x+y*w]=c;foil[x+y*w]=a}
  };
  const bar=(x,y,r,b,c)=>{
    for(let row=y;row<=b;row++)for(let col=x;col<=r;col++)dot(col,row,c);
  };
  const frame=(x,y,r,b,n,c)=>{
    for(let row=y;row<=b;row++){
      let cut=Math.max(0,y+n-row,row-b+n);
      bar(x+cut,row,r-cut,row,c)
    }
  };
  const line=(x,y,a,b,c)=>{
    let len=Math.max(1,Math.abs(a-x),Math.abs(b-y));
    for(let i=0;i<=len;i++)dot(x+(a-x)*i/len,y+(b-y)*i/len,c);
  };
  const poly=(c,...vs)=>{
    let y0=h,y1=-1;
    for(let i=1;i<vs.length;i+=2){y0=Math.min(y0,vs[i]);y1=Math.max(y1,vs[i])}
    for(let y=y0;y<=y1;y++){
      let edges=[];
      for(let i=0;i<vs.length;i+=2){
        let j=(i+2)%vs.length;
        const a=vs[i+1],b=vs[j+1];
        if(y>=Math.min(a,b)&&y<Math.max(a,b))
          edges.push(Math.round(vs[i]+(vs[j]-vs[i])*(y-a)/(b-a)));
      }
      edges.sort((a,b)=>a-b);
      for(let i=1;i<edges.length;i+=2)bar(edges[i-1],y,edges[i],y,c)
    }
    for(let i=0;i<vs.length;i+=2)line(vs[i],vs[i+1],vs[(i+2)%vs.length],vs[(i+3)%vs.length],c)
  };
  const glint=(x,y,r,c=ice,rim=null)=>{
    for(let v=-r;v<=r;v++){
      const n=Math.abs(v),wid=n===0?r-1:n===1&&r>3?2:n<r*.55?1:0;
      if(rim)bar(x-wid-1,y+v,x+wid+1,y+v,rim);
      bar(x-wid,y+v,x+wid,y+v,c)
    }
    if(r>5){dot(x+3,y-3,c);dot(x-3,y+3,c)}
  };
  return {w,h,pixels,foil,dot,bar,line,poly,frame,glint}
}
function gem(){
  const a=tile(90,76),{poly,bar,line,dot,glint}=a,b=water;
  poly(ink,0,24,18,4,28,0,61,0,71,4,89,24,89,30,46,75,43,75,0,30);
  poly(b[1],2,25,19,6,29,2,60,2,70,6,87,25,87,29,45,73,44,73,2,29);
  // Table and crown
  poly(b[6],3,25,20,6,30,3,59,3,69,6,86,25);
  poly(b[5],6,23,20,7,26,7);
  poly(b[4],4,25,28,7,25,25);
  poly(b[3],8,24,28,7,17,24);
  poly(b[2],17,24,29,7,25,24);
  poly(b[7],20,6,30,3,40,3,29,6);
  poly(b[4],31,6,42,3,59,3,61,6);
  poly(b[7],42,5,49,3,60,3,55,5);
  poly(b[5],26,25,30,7,43,7);
  poly(b[7],26,24,30,7,33,7,29,21);
  poly(b[3],27,24,44,7,44,24);
  poly(b[4],28,24,44,7,39,24);
  poly(b[7],45,7,59,7,64,24);
  poly(b[5],49,7,59,7,61,20);
  poly(b[2],46,8,62,24,46,24);
  poly(b[4],47,10,56,24,46,24);
  poly(b[4],61,6,69,7,85,24);
  poly(b[2],62,8,84,24,65,24);
  poly(b[3],64,12,75,24,65,24);
  poly(b[7],61,6,67,6,77,17);
  line(44,7,44,23,b[7]);line(27,24,44,7,b[6]);
  bar(3,25,86,26,b[6]);bar(6,25,30,26,b[7]);
  bar(18,27,70,28,b[3]);bar(28,27,53,27,b[5]);bar(69,27,86,27,b[4]);
  // Pavilion. Split planes and narrow reflected shafts are drawn by hand.
  poly(b[2],4,28,23,28,42,68);
  poly(b[3],5,28,12,28,26,50);
  poly(b[5],5,28,20,28,21,31,12,32);
  poly(b[1],15,33,24,29,34,53);
  poly(b[3],16,34,24,30,29,43);
  poly(b[5],24,28,44,28,44,71);
  poly(b[4],26,29,43,29,39,45);
  poly(b[3],26,32,39,46,44,69);
  poly(b[2],32,44,42,57,43,65);
  poly(b[6],25,28,41,28,35,36);
  poly(b[7],27,28,37,28,34,32);
  poly(b[3],45,29,65,28,45,71);
  poly(b[4],46,28,64,28,45,47);
  poly(b[2],46,47,62,35,46,68);
  poly(b[1],45,58,56,47,45,71);
  poly(b[5],49,28,63,28,57,33);
  poly(b[2],66,28,85,28,49,67);
  poly(b[1],67,29,81,29,56,51);
  poly(b[3],67,29,84,28,64,36);
  poly(b[5],67,28,84,28,74,30);
  line(84,29,49,67,b[4]);line(79,35,58,57,b[3]);
  line(4,29,43,70,b[5]);line(44,30,44,65,b[4]);
  line(44,34,44,51,b[5]);line(65,29,46,69,b[0]);
  line(64,30,49,61,b[3]);line(40,61,44,70,b[4]);
  line(24,29,38,59,b[2]);line(20,9,14,16,b[7]);
  glint(25,17,8,b[7],b[5]);glint(60,36,5,ice);
  glint(71,18,3);glint(36,48,3);dot(19,12,ice);
  glint(14,21,2,b[6]);glint(54,13,2);
  return a
}
function fivePoint(a,x,y,r){
  const {poly,line}=a;
  for(let i=0;i<3;i++){
    let rad=r-i*1.25,v=[];
    for(let j=0;j<10;j++){
      let t=j*Math.PI/5,s=rad*(j%2?.49:1);
      v.push(Math.round(x+Math.sin(t)*s),Math.round(y-Math.cos(t)*s));
    }
    poly([night,gold[1],gold[4]][i],...v);
    if(i===2){
      for(let j=0;j<10;j++)poly([gold[6],gold[4],gold[2],gold[4],gold[2],gold[4],gold[2],gold[6],gold[4],gold[5]][j],x,y,v[2*j],v[2*j+1],v[(2*j+2)%20],v[(2*j+3)%20]);
      line(x,y-r+4,x,y-1,gold[6])
    }
  }
}
const foilRamp=[0x4a469d,0x7566e2,0xcd93ff,0xffabe6,0xffd5c3,0xfff8b1,0xbeffd8,0x82f8ff,0x57b9ee,0x7482e8,0xebdeff,0xffffff,0xffffff,0xbbf6ff,0x83a5ed,0x8273c6,0x5966a6,0x76b4f5,0xafedff,0xb4fff4,0xe2ffec,0xfff0ff,0xffc7ec,0xd698fb];
function pouch(){
  const a=tile(62,78),{bar,frame,line,poly,dot,glint}=a;
  frame(0,0,61,77,3,ink);frame(2,2,59,75,2,metal[1]);
  for(let y=2;y<75;y++)for(let x=2;x<=59;x++){
    if(x<4&&y<4||x>57&&y<4)continue;
    const crinkle=(x<7||x>54?x%2*5:0)+(y<5||y>70?y%2*4:0);
    const band=Math.floor((x+.57*y)*.54+Math.max(0,9-y)*.68+crinkle);
    dot(x,y,foilRamp[band%24],band)
  }
  for(let x of [3,57]){bar(x,6,x,70,metal[1]);bar(x+1,6,x+1,70,metal[4])}
  bar(5,2,55,2,metal[4]);bar(5,74,56,74,metal[1]);
  // Heat seal and cut-out handle
  frame(21,4,40,9,2,metal[4]);frame(22,5,39,8,1,ink);bar(23,5,38,5,metal[1]);
  bar(1,11,60,15,ink);bar(2,12,59,14,metal[1]);bar(3,12,58,12,metal[4]);
  for(let x=3;x<=57;x+=3)bar(x,13,x+1,14,metal[3]);
  frame(40,10,49,17,1,ink);frame(41,11,48,16,1,gold[1]);bar(42,11,47,13,gold[4]);
  bar(43,11,46,11,gold[6]);
  // Deep window with iridescent inset border
  frame(6,19,55,65,4,metal[4]);frame(7,20,54,64,4,ink);
  frame(8,21,53,63,3,0x716fbd);frame(9,22,52,62,3,0x433878);
  for(let i=0;i<4;i++)line(10+i*2,47,29+i*2,23,0x5550a6);
  // Left and right cards behind the one in the middle.
  poly(ink,8,32,27,25,36,52,18,59);
  poly(gold[4],10,33,26,27,34,51,19,57);
  poly(0x169dc6,12,34,25,29,32,50,20,55);
  poly(0x62ffce,13,35,24,31,26,43,16,46);
  poly(0x2876b7,17,38,27,34,28,42,18,45);
  line(14,35,24,31,ice);
  poly(ink,53,32,34,25,25,52,43,59);
  poly(gold[4],51,33,35,27,27,51,42,57);
  poly(0xe44862,49,34,36,29,29,50,41,55);
  poly(0xff8663,48,35,38,31,35,43,45,46);
  poly(0xb7315b,45,38,35,34,34,42,44,45);
  line(47,35,37,31,ivory);
  frame(17,24,44,61,2,ink);frame(18,25,43,59,1,gold[3]);
  bar(19,26,42,57,gold[5]);bar(20,27,41,56,0x8b41b4);
  bar(21,28,40,55,0x482475);bar(22,32,39,49,0x603bb1);
  bar(22,29,32,29,gold[6]);bar(37,29,39,29,gold[3]);bar(22,52,30,52,metal[6]);
  bar(22,54,27,54,metal[6]);for(let x=34;x<=39;x+=2)bar(x,52,x,54,gold[4]);
  fivePoint(a,31,41,11);glint(24,35,2,ivory);
  // Reflected bevels and contrasting zipper pull
  line(9,26,9,39,0xa8caf7);line(10,31,16,24,0xa8caf7);
  line(47,61,52,55,metal[5]);line(49,61,52,58,metal[4]);
  frame(42,13,48,22,1,ink);bar(43,14,47,21,gold[3]);bar(43,14,43,20,gold[5]);
  bar(45,17,46,20,gold[0]);bar(44,14,47,14,gold[4]);
  for(let x of [23,30,37]){bar(x-2,68,x+2,68,metal[0]);bar(x,66,x,70,metal[0]);dot(x,68,ice)}
  glint(8,18,5);glint(53,64,5);glint(13,63,3);
  return a
}
function thirty(){
  const a=tile(54,78),{bar,frame,poly,line,glint,dot}=a;
  frame(0,0,53,77,4,ink);frame(2,2,51,75,3,gold[0]);
  frame(2,2,51,73,3,gold[4]);frame(3,3,50,72,2,gold[6]);
  frame(4,4,49,71,2,gold[1]);frame(6,6,47,69,1,gold[3]);frame(7,7,46,68,1,gold[2]);
  for(let j=0;j<16;j++){
    const p=q=>[27+Math.round(18*Math.sin(q*.393)),38+Math.round(30*Math.cos(q*.393))];
    poly(j%2?gold[3]:gold[1],27,38,...p(j),...p(j+.55))
  }
  for(let x of [8,45])for(let y of [8,67]){
    glint(x,y,4,gold[6]);dot(x,y,0xff5d36)
  }
  // Offset gold lightning emblem reaching from top border to lower point.
  poly(0x8c2733,30,4,49,4,31,29,48,29,9,73,21,43,7,43);
  poly(gold[1],30,4,46,4,28,28,46,28,10,70,22,41,9,41);
  poly(0xffffae,31,5,44,5,25,30,42,30,13,66,24,39,12,39);
  poly(0xffea1a,32,7,41,7,22,32,38,32,16,60,26,37,15,37);
  line(30,6,14,34,0xffffff);line(27,30,41,30,0xffffff);
  const digits=[
    ['1111110','1111111','0000011','0000011','0011110','0011111','0000011','0000011','1111111','1111110'],
    ['0111110','1111111','1100011','1100011','1100011','1100011','1100011','1100011','1111111','0111110']
  ];
  // Layered shadow, enamel outline, ivory cap, gold face.
  for(const [edge,offset,tone] of [[3,2,0x9f3428],[3,0,gold[6]],[2,1,night],[2,0,ink],[0,0,0]]){
    digits.forEach((rows,d)=>rows.forEach((row,v)=>{
      for(let u=0;u<7;u++)if(row[u]==='1'){
        const x=4+d*25+3*u,y=23+3*v+offset;
        bar(x-edge,y-edge,x+2+edge,y+2+edge,tone||[ice,ice,ivory,ivory,gold[5],gold[4],gold[4],gold[3],gold[4],gold[5]][v])
      }
    }))
  }
  bar(4,23,21,23,ice);bar(32,23,46,23,ice);
  glint(44,21,5);glint(9,50,3,ice);glint(29,60,3,ivory);
  return a
}
function seal(a,palette){
  const {bar,dot}=a;
  for(let flip of [0,1]){
    const y=i=>flip?77-i:i;
    for(let i=0;i<9;i++){
      for(let x=2;x<52;x++){
        let l=[0,3,3,2,1,2,0,3,1][i]+[0,1,2,1,-1,-1,0,1][(x>>2)%8]+(x%3===0?-1:0);
        if(i===0&&x%3===1)dot(x,y(i),ink);
        else dot(x,y(i),palette[Math.max(0,Math.min(l,palette.length-1))]);
      }
    }
    bar(3,y(7),49,y(7),palette[4])
  }
}
function jumbo(){
  const a=tile(76,78),{poly,bar,frame,line,dot,glint}=a;
  const violet=[0x311956,0x4d2494,0x7231c8,0x994cff,0xc18aff,0xf1c5ff];
  frame(0,0,75,77,2,ink);frame(2,2,73,75,2,violet[0]);
  bar(4,9,71,68,violet[2]);
  // Folded wrapper with a violet sunburst and gilded seams.
  for(let y=28;y<=68;y++)for(let x=4;x<=71;x++){
    const u=x-37.5,v=y-49;
    const ray=Math.floor(Math.atan2(v,u)*10/Math.PI);
    dot(x,y,violet[(ray&1)+(u*u+v*v<570?2:1)])
  }
  for(let side of [false,true]){
    const x=n=>side?75-n:n;
    for(let i=0;i<3;i++)line(x(i+2),9,x(i+2),68,[gold[1],gold[4],violet[5]][i]);
    poly(violet[4],x(5),31,x(14),31,x(5),41);
    poly(violet[1],x(5),59,x(15),68,x(5),68);
    line(x(5),32,x(9),32,ice);line(x(6),66,x(13),66,violet[4]);
    // Three cut feathers on each side of the embossed star.
    for(let j=2;j>=0;j--){
      const l=7+4*j,y=39+j*7;
      poly(ink,x(l),y,x(31),y+4,x(31),y+11,x(l+6),y+8);
      poly(water[2],x(l+2),y+1,x(31),y+5,x(31),y+9,x(l+7),y+7);
      poly(water[5],x(l+3),y+2,x(30),y+5,x(30),y+7,x(l+6),y+5);
      line(x(l+3),y+2,x(l+9),y+3,ice)
    }
    // Broad crimped foil seals with narrow reflective ribs.
    const y=n=>side?77-n:n;
    for(let i=2;i<74;i++){
      const b=[0,1,2,0,-1,-1,1,1,0][Math.floor((i+3)/9)];
      for(let j=1;j<=8;j++){
        const fold=j===1||j>6?0:[-1,0,1,0][i%4];
        const tone=[0,2,4,3,2,2,1,4,1][j]+fold+b;
        dot(i,y(j),gold[Math.max(0,Math.min(6,tone))])
      }
      if(i%4===0)dot(i,y(1),ink);
    }
    line(3,y(9),72,y(9),gold[5]);line(15,y(7),24,y(7),ice)
  }
  // Hand-lettered seven-row capitals on a beveled enamel nameplate.
  frame(2,10,73,31,3,ink);frame(3,11,72,29,2,violet[0]);
  bar(7,11,68,11,violet[3]);bar(7,29,68,29,violet[1]);
  const word=[
    ['11111','00011','00011','00011','11011','11011','01110'],
    ['11011','11011','11011','11011','11011','11011','01110'],
    ['1100011','1110111','1111111','1101011','1100011','1100011','1100011'],
    ['11110','11001','11001','11110','11001','11001','11110'],
    ['01110','11011','11011','11011','11011','11011','01110']
  ];
  for(let j of [1,0]){
    let x=5;
    for(const glyph of word){
      glyph.forEach((row,i)=>{
        for(let k=0;k<row.length;k++)if(row[k]==='1'){
          const l=x+k*2,t=13+i*2;
          bar(l,t+j,l+1,t+1+j,j?gold[1]:[ice,ice,ice,ivory,gold[4],gold[3],gold[4]][i])
        }
      });
      x+=glyph[0].length*2+3
    }
  }
  fivePoint(a,38,50,21);
  glint(38,47,5,ice);glint(14,36,4,ice);glint(61,34,3,ivory);
  glint(63,59,5,ice);glint(12,61,3,ivory);glint(25,38,2,ivory);glint(50,36,2,ice);
  return a
}

function buddyPack(){
  const a=tile(54,78),{bar,dot,frame,line,glint}=a;
  frame(0,0,53,77,1,ink);frame(2,3,51,74,1,0x701942);
  bar(3,9,50,68,gold[3]);bar(4,10,49,67,0xd6274f);
  for(let y=11;y<67;y++)for(let x=5;x<49;x++){
    const u=x-26.5,v=y-40;
    const ray=Math.floor(Math.atan2(v,u)*9/Math.PI);
    const band=u*u+v*v<484?2:0;
    dot(x,y,[0xed3a4c,0xff6a50,0xffbc56,0xffe788][band+(ray&1)])
  }
  line(5,10,48,10,ivory);line(5,67,48,67,ivory);
  // A cream sticker cut to the mascot's outline, with a little drop shadow.
  const art=swirl(), at=(x,y)=>art[Math.floor(y*33/39)*36+Math.floor(x*36/42)];
  for(let y=0;y<39;y++)for(let x=0;x<42;x++){
    if(!at(x,y))continue;
    bar(5+x,24+y,7+x,26+y,0x8e2650)
  }
  for(let y=0;y<39;y++)for(let x=0;x<42;x++){
    if(at(x,y))bar(5+x,22+y,7+x,24+y,ivory)
  }
  for(let y=0;y<39;y++)for(let x=0;x<42;x++){
    const c=at(x,y);if(c)dot(6+x,23+y,c)
  }
  const heart=['.11.11.','1221221','1322221','1222221','.12221.','..121..','...1...'];
  for(let i=0;i<heart.length;i++)for(let j=0;j<7;j++){
    const t=heart[i][j];if(t!=='.')dot(23+j,14+i,[0,0x941443,0xfa3860,ice][t])
  }
  glint(11,22,4,ice);glint(40,27,4);glint(44,16,2,ivory);
  glint(9,60,3);glint(42,62,3);glint(14,32,2,ivory);
  seal(a,gold);
  return a
}
// A matched pair of foil wrappers. The crystal tips sit above the shared
// quantity seal, clear of the overlap when the packs fan out.
function festivalPack(pink){
  const a=tile(46,80),{bar,frame,line,dot,poly,glint}=a;
  const jade=[0x0c536f,0x0798bb,0x09e5ce,0x94ffdd,0xeafff3];
  const rose=[0x692568,0xcd2876,0xff66ac,0xffc9df,0xfff3fe];
  const c=pink?rose:jade,other=pink?jade:rose;
  frame(0,0,45,79,1,ink);
  // Foil catches light along the folded side seams and crimped ends.
  for(let y=2;y<78;y++)for(let x=2;x<44;x++){
    const fold=(y<10||y>69)?[0,4,12,3][x%4]:0;
    const band=Math.floor(x*.44+y*.28)+fold+(pink?7:0);
    dot(x,y,foilRamp[band%24],band)
  }
  for(const y of [8,70]){
    bar(2,y,43,y+1,ink);bar(3,y,42,y,c[0]);bar(7,y,36,y,c[2])
  }
  bar(5,10,40,69,c[0]);bar(6,10,39,69,c[3]);bar(7,10,38,69,c[1]);
  const x=pink?24:21;
  for(let i=0;i<12;i++){
    const t=i*Math.PI/6,n=t+.25;
    poly(c[2],x,35,Math.round(x+13*Math.sin(t)),Math.round(35+26*Math.cos(t)),
      Math.round(x+13*Math.sin(n)),Math.round(35+26*Math.cos(n)))
  }
  // Gilded halo and two-tone star flares.
  const halo=(w,h,col)=>poly(col,x,34-h,x+w-4,25,x+w,34,x+w-4,43,x,34+h,
    x-w+4,43,x-w,34,x-w+4,25);
  halo(17,22,night);halo(16,20,gold[4]);halo(14,18,0x39245c);
  for(const dir of [-1,1]){
    const z=x+dir*12;
    poly(other[1],x,40,z,24,z-dir*2,34,z+dir,37,x,47);
    poly(other[3],x,40,z,24,z-dir*5,38);
    poly(other[2],x,43,z+dir,37,z-dir*3,42)
  }
  // Tall pointed jewel, with mirrored highlights on the upper facets.
  poly(ink,x,13,x+10,31,x,50,x-10,31);
  poly(c[4],x,16,x+8,31,x,47,x-8,31);
  poly(c[3],x,18,x-3,30,x-7,31);
  poly(c[1],x,18,x+7,31,x+3,30);
  poly(c[2],x,18,x+3,30,x-3,30);
  poly(c[0],x-7,32,x,46,x+7,32);
  poly(c[1],x-7,32,x-3,32,x,46);
  poly(c[2],x+3,32,x,46,x-3,32);
  poly(c[3],x-3,30,x+3,30,x,37);
  line(x-7,31,x+7,31,ice);
  line(x,17,x-3,30,c[4]);
  glint(x-5,28,5);glint(x+11,19,3,ivory);glint(x-11,48,3);
  glint(x-12,13,3,ice);glint(x+9,42,3,gold[5]);
  return a
}
function doubleSeal(){
  const a=tile(42,23),{frame,bar}=a;
  frame(0,0,41,22,5,ink);frame(2,2,39,20,4,gold[2]);
  frame(2,2,39,18,4,ivory);frame(4,4,37,17,3,night);
  const digits=[
    '111110001100011',
    '000011000110110',
    '000111000011100',
    '011110000011100',
    '110000000110110',
    '111111001100011'
  ];
  digits.forEach((row,y)=>{
    for(let x=0;x<row.length;x++)if(row[x]==='1')
      bar(6+x*2,5+y*2,7+x*2,6+y*2,[ice,ice,ivory,gold[5],gold[4],gold[3]][y])
  });
  return a
}

// The rim follows the opaque pixel contour, so the silhouettes keep real
// thickness when turned, including the stepped edges and the diamond point.
function rim(art,depth,scale,tint){
  const {w,h,pixels}=art,vertices=[],colors=[],z=depth/2;
  function side(x,y,x1,y1,color){
    let a=(x-w/2)*scale,b=(h/2-y)*scale,c=(x1-w/2)*scale,d=(h/2-y1)*scale;
    vertices.push(a,b,z,c,d,z,a,b,-z,c,d,z,c,d,-z,a,b,-z);
    for(let i=0;i<6;i++)colors.push(color.r,color.g,color.b)
  }
  const tones=[0,.25,.5,.9].map(t=>new T.Color(ink).lerp(new T.Color(tint),t));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const index=x+y*w;if(pixels[index]===-1)continue;
    if(!y||pixels[index-w]<0)side(x,y,x+1,y,tones[3]);
    if(y===h-1||pixels[index+w]<0)side(x,y+1,x+1,y+1,tones[0]);
    if(!x||pixels[index-1]<0)side(x,y,x,y+1,tones[2]);
    if(x===w-1||pixels[index+1]<0)side(x+1,y,x+1,y+1,tones[1]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}))
}
function illustrated(art,height,depth,tint,animations){
  const {pixels,foil,w,h}=art;
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d'),data=ctx.createImageData(w,h),rgba=data.data;
  const animated=[];
  function paint(i,c){
    rgba[i*4]=c>>16;rgba[i*4+1]=c>>8&255;rgba[i*4+2]=c&255;rgba[i*4+3]=255
  }
  for(let i=0;i<pixels.length;i++){
    if(pixels[i]>=0)paint(i,pixels[i]);
    if(foil[i]>=0)animated.push(i);
  }
  ctx.putImageData(data,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.magFilter=T.NearestFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  if(animated.length){
    let prev=0;
    animations.push(t=>{
      let shift=Math.round(7*Math.sin(t*1.69));
      if(shift===prev)return;
      for(const i of animated)paint(i,foilRamp[(foil[i]+shift+24)%24]);
      ctx.putImageData(data,0,0);texture.needsUpdate=true;prev=shift
    })
  }
  const group=new T.Group(),scale=height/h;
  const geo=new T.PlaneGeometry(w*scale,height);
  const mat=new T.MeshBasicMaterial({map:texture,alphaTest:.5});
  const front=new T.Mesh(geo,mat),back=new T.Mesh(geo,mat);
  front.position.z=depth/2;back.position.z=-depth/2;back.rotation.y=Math.PI;
  group.add(front,back,rim(art,depth,scale,tint));
  return group
}
export function treasure(k){
  const root=new T.Group(),animations=[];
  if(k===5){
    for(const i of [-1,1]){
      const pack=illustrated(festivalPack(i>0),1.83,.074,metal[5],animations);
      pack.rotation.z=-i*.162;
      pack.position.set(i*.345,0,i*.055);
      root.add(pack)
    }
    const badge=illustrated(doubleSeal(),.57,.065,gold[3],animations);
    badge.position.set(0,-.5,.15);
    root.add(badge)
  }else if(k===3){
    for(const i of [-1,1,0]){
      const piece=illustrated(thirty(),i?1.72:1.96,.038,gold[3],animations);
      piece.rotation.z=-i*.28;
      piece.position.set(i*.35,i?-.01:.02,i?(i<0?-.12:-.02):.083);
      root.add(piece)
    }
  }else{
    const art=[gem,pouch,jumbo,null,buddyPack][k]();
    const piece=illustrated(art,2,[.35,.15,.13,0,.10][k],[water[3],metal[3],gold[3],0,gold[2]][k],animations);
    root.add(piece)
  }
  root.userData.update=t=>{for(const update of animations)update(t)};
  return root
}
