import * as T from './vendor/three.module.min.js';

// A sheet is drawn once, in integer texels. Each direction has a standing
// pose, two strides and a blink. Scenery and HUD keep their own resolution.
const ink=0x231f3b, cream=0xfff6d6, paper=0xffffef;
const fur=[0x27203f,0x3d2f51,0x583f58,0x805760,0xbc897b];
const aqua=[0x183d62,0x14658b,0x079ca6,0x25cbb6,0x7af1cb,0xddffd9];
const flame=[0x722541,0xb33445,0xe3433d,0xff7151,0xffb36a];
const sun=[0x864335,0xd47229,0xffaf2c,0xffd544,0xffed85];
const sky=[0x2c3561,0x425481,0x6886ae,0xa5c3d5,0xd2e7eb];
const plum=[0x483061,0x764271,0xab5797,0xe18bbe,0xffc4dc];
const face=[0x9d4f42,0xde7d53,0xffae70,0xffd590,0xffefbd];
const people={
  player:{hair:fur,coat:sun,scarf:aqua,boot:flame,hat:aqua},
  girl:{hair:[0x552243,0x972f46,0xd14952,0xf67961,0xffb678],coat:plum,scarf:sun,boot:plum},
  boy:{hair:fur,coat:[0x1b5057,0x19825e,0x4eba60,0x8ce469,0xdcff90],scarf:flame,boot:aqua,hat:[0x332757,0x54388a,0x8055b2,0xa478d6,0xd2adfc,0xefe0ff]},
  elder:{hair:[0x484670,0x777597,0x9fa5b7,0xd6d8d5,0xfffbde],coat:sky,scarf:plum,boot:fur}
};
function sheet(width,height){
  const cells=new Uint32Array(width*height);
  let oy=0;
  const pen=(x,y,c)=>{y+=oy;if(x>=0&&x<width&&y>=0&&y<height)cells[y*width+x]=c};
  function rect(x,y,w,h,c){for(let i=y;i<y+h;i++)for(let j=x;j<x+w;j++)pen(j,i,c)}
  function bands(y,c,...xs){for(let n=0;n<xs.length;n+=2)rect(xs[n],y+n/2,xs[n+1]-xs[n]+1,1,c)}
  function oval(x,y,w,h,c){
    for(let j=0;j<h;j++){
      const skip=Math.round(w*.5*(1-Math.sqrt(1-((2*j+1-h)/h)**2)));
      rect(x+skip,y+j,w-skip*2,1,c)
    }
  }
  function stamp(x,y,pattern,colors,flip=false){
    pattern.forEach((line,j)=>{
      for(let i=0;i<line.length;i++){
        const key=line[flip?line.length-i-1:i];if(key!=='.')pen(x+i,y+j,colors[parseInt(key,16)])
      }
    })
  }
  function end(flip){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d'),im=ctx.createImageData(width,height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=y*width+x;
      const color=cells[i]||((x&&cells[i-1])||(x<width-1&&cells[i+1])||cells[i-width]||cells[i+width]?ink:0);
      if(!color)continue;
      const j=(y*width+(flip?width-1-x:x))*4;
      im.data[j]=color>>16;im.data[j+1]=(color>>8)&255;im.data[j+2]=color&255;im.data[j+3]=255
    }
    ctx.putImageData(im,0,0);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    map.magFilter=T.NearestFilter;map.minFilter=T.LinearMipmapLinearFilter;
    return map
  }
  return {rect,oval,bands,stamp,pen,end,shift(v){oy=v}}
}
const heels=['..000000..','.0666550..','.03333400.','0234443420','0331113330','0222222220','0556666650','.00000000.'];
const toes=['..000000..','.0655660..','.0322230..','034555340.','0334543330','0233333320','0566666650','.00000000.'];
const profile=['.000000.....','.066550.....','02333350....','0344235000..','02323344430.','022333333330','056666666650','.0000000000.'];
function person(kind,dir,phase,blink){
 const {hair:h,coat:j,scarf:f,boot:s,hat}=people[kind];
 const cape=kind==='player',kid=kind==='boy',girl=kind==='girl',old=kind==='elder';
 const back=dir==='up',side=dir==='right'||dir==='left';
 const {rect:R,bands:B,oval:O,stamp:S,pen:P,shift,end}=sheet(40,49);
 const step=phase!==0;
 const leather=[ink,s[0],s[1],s[2],s[3],sky[3],cream];
 // Feet separate on the contact poses; the heel rises on the passing pose.
 for(let n=0;n<2;n++){
   const lift=n===0?phase:-phase;
   const x=side?12+n*3+lift*5:10+n*10;
   const y=40-(lift===1?3:0);
   R(x+1,34,8,y-32,ink);R(x+2,35,6,y-34,sky[0]);R(x+2,37,4,y-36,sky[1]);
   S(x,y,side?profile:back?heels:toes,leather,!side&&n===1)
 }
 shift(step?-1:0);
 // The coat is drawn behind the collar, bag and cuffs.
 function sleeve(x,y,flip){
   S(x,y,['..0000..','.044430.','04333320','04333220','04332220','04332210','03222110','03221110','.011110.','.066650.','.078870.','..0770..','...00...'],[ink,j[0],j[1],j[2],j[4],f[0],f[2],face[2],face[3]],flip)
 }
 if(side)sleeve(19+phase*3,25,false);
 else{
   sleeve(6,25+phase,false);sleeve(26,25-phase,true)
 }
 const left=side?13:11,w=side?14:18;
 R(left,24,w,15,ink);
 R(left+1,25,w-2,13,j[1]);R(left+1,26,w-6,11,j[2]);R(left+3,27,w-8,9,j[3]);
 R(left+1,36,w-2,1,j[4]);
 if(!side&&!back){
   R(19,26,2,12,j[0]);R(20,27,1,10,j[4]);
   for(let z=0;z<3;z++)P(19,30+z*3,cream);
   for(const x of [13,24]){R(x,33,3,1,j[1]);R(x,34,3,1,j[4])}
   if(cape||kid){
     for(const x of [12,25]){R(x,25,3,8,fur[0]);R(x,26,2,5,flame[1]);R(x,30,3,2,cream);R(x+1,30,1,1,fur[1])}
   }
 }
 if(girl){R(left-1,36,w+2,3,plum[1]);R(left,36,w,1,plum[2]);R(left,38,w,1,cream)}
 if(old){
   const cane=side?25-phase*4:6;R(cane,34,2,13,ink);R(cane,34,1,11,sun[1]);R(cane-1,33,4,2,sun[0]);R(cane,33,2,1,sun[3]);if(side)R(cane-4,33,4,2,sun[1])
 }
 O(10,21,20,8,ink);O(11,22,18,6,f[0]);O(12,22,16,5,f[2]);R(14,26,11,1,f[3]);
 if(side){
   if(cape||kid){
     S(7,24,['.000000.','03333320','03444320','03222220','01111110','04552210','03222210','03222110','03222110','03222110','03443210','03222110','01111110','.000000.'],[ink,flame[0],flame[2],flame[3],flame[4],cream]);
     R(16,26,2,9,ink);R(17,27,2,7,flame[1])
   }
   sleeve(17-phase*4,25+Math.abs(phase),false)
 }else if(back&&(cape||kid)){
    // Lobster-red canvas rucksack with cross straps, gold compass and bottle.
    S(11,23,[
     '......000000......',
     '...000366663000...',
     '..03440000004430..',
     '.0345555555444430.',
     '.0454433333332430.',
     '.0443223883222330.',
     '.0432238998322230.',
     '.0332223883222220.',
     '.0122222332222110.',
     '.0211111111111120.',
     '004466444444664400',
     '0a326644334466220b',
     '0b321122222211220a',
     '0c321111111111220c',
     '000222222222222000',
     '...000000000000...'
    ],[ink,flame[0],flame[1],flame[2],flame[3],flame[4],cream,sky[1],sun[3],paper,aqua[3],aqua[4],aqua[1]])
   S(16,26,['...1...','..121..','.12221.','1223221','.12221.','..121..','...1...'],[ink,flame[1],sun[3],paper]);
   S(27,31,['.00.','.23.','0331','0431','0321','0221','0110'],[ink,aqua[0],aqua[1],aqua[3],paper]);
 }
 // Tufts, hairline and the ear on the near side.
 O(6,6,28,19,ink);O(7,6,26,18,h[0]);
 B(15,h[0],6,33,6,33,5,34,6,33,5,34,7,32,8,31);
 if(girl){
   for(const x of side?[2]:[3,28]){
     O(x,13,9,14,ink);O(x+1,13,7,13,h[1]);O(x+1,15,5,9,h[2]);R(x+2,17,3,2,h[3]);
     R(x+2,14,5,2,sun[3]);R(x+3,25,3,2,h[0])
   }
 }
 if(back){
   B(14,h[1],7,32,7,32,6,33,8,31,6,33,9,30,8,31,10,29,14,27,16,24);
   for(const [x,y] of [[7,17],[10,20],[15,21],[18,22],[23,21],[26,20],[29,18]]){
     B(y,h[0],x+2,x+3,x+1,x+3,x,x+2,x,x+1);P(x+1,y+4,ink);
     R(x+1,y-1,2,1,h[2]);P(x,y,h[2])
   }
   // Broken indigo highlights separate the clumps of hair from the cap.
   if(cape||kid){
     B(16,h[2],10,14,9,12,8,10);
     B(17,h[2],16,18,15,16,14,14);R(26,16,3,1,h[2]);
     R(18,18,2,1,h[2]);P(22,18,h[2]);P(11,16,h[3]);P(17,17,h[3]);
     P(31,17,h[2]);R(23,17,2,1,h[2])
   }
   R(6,18,2,3,face[2]);R(32,18,2,3,face[2])
 }else{
   O(side?13:9,11,21,15,ink);
   O(side?14:10,12,19,13,face[1]);O(side?15:11,13,17,11,face[3]);
   if(side){
     B(16,h[1],7,19,6,19,6,17,7,17,6,15,8,15,9,16,10,13);
     R(12,17,3,1,h[2]);R(9,19,3,1,h[2]);
     O(15,17,5,6,ink);O(16,18,3,4,face[2]);P(17,20,face[1]);R(31,18,2,3,face[3]);
     B(13,h[0],16,28,16,25,17,23,18,22,19,22,20,21,20,20);
     B(13,h[1],17,25,18,24,18,22,19,21,20,20);
   }else{
     for(const x of [8,29]){O(x,17,3,5,face[2]);P(x+1,20,face[1])}
     B(12,h[0],10,29,10,29,10,29,10,16,10,13,10,12,10,11,10,10);
     B(14,h[0],25,29,26,29,27,29,28,29,28,29,29,29);
     B(13,h[0],17,22,16,21,16,19,16,17,16,16)
   }
   if(!old&&!side){R(14,15,2,1,h[2]);R(22,14,2,1,face[2]);P(23,15,face[2])}
   for(const x of side?[26]:[13,23]){
     if(blink){R(x,19,3,1,ink)}
     else{R(x,17,3,4,ink);P(x,17,paper);R(x+1,20,2,1,old?sky[1]:h[2]);P(x+1,16,ink)}
     R(x-1,21,3,1,0xf68769);
     if(old){
       R(x-2,16,7,1,ink);R(x-2,17,1,4,ink);R(x+4,17,1,4,ink);R(x-1,21,5,1,ink);
       P(x+3,17,cream);R(x+4,18,side?1:x===23?2:4,1,ink)
     }
   }
   const m=side?28:18;
   R(m+1,22,2,1,face[0]);P(m+3,21,face[0]);
   if(old){O(m-4,21,7,3,h[4]);O(m+2,21,side?3:6,3,h[4]);R(m,24,4,1,h[2])}
 }
 if(hat)cap({R,B,O,P,S},hat,side,back);
 else hair({R,B,O,P,S},h,side,back,girl);
 return end(dir==='left')
}
function cap({R,B,O,P,S},c,side,back){
  // Teal field cap, sewn panels and a contrasting rim band.
  B(2,ink,15,23,12,26,10,28,9,29,8,30,7,31,6,32,6,32,6,32,5,33,5,33,5,33,6,32);
  B(3,c[1],15,23,12,26,10,28,9,29,8,30,7,31,7,31,7,31,6,32,6,32,6,32,7,31);
  B(3,c[2],15,22,12,25,10,26,9,28,8,28,7,29,7,29,7,29,6,29,6,28);
  B(3,c[3],15,22,12,23,10,24,9,23,8,22,8,21,8,19,8,16,7,12);
  B(4,c[4],12,18,10,15,9,12,9,11,8,10,8,9);
  R(11,5,3,1,c[5]);R(9,6,2,1,c[5]);P(10,7,c[5]);
  R(16,2,7,1,c[0]);R(17,1,5,1,c[2]);R(17,1,3,1,c[4]);
  // Curving center seam and pixel glints.
  if(side){
    B(3,c[1],21,22,23,24,24,25,25,25,26,26,26,26,27,27,27,27);
    R(14,5,2,1,c[2]);R(13,6,1,2,c[2]);P(12,8,c[2]);P(11,9,c[2]);
    R(17,8,2,1,c[0]);R(20,8,2,1,c[0]);P(17,9,c[4]);P(20,9,c[4])
  }else{
    R(20,3,1,3,c[2]);R(21,6,1,6,c[1]);R(19,4,1,3,c[4]);
    R(11,9,2,1,c[1]);R(26,9,2,1,c[0]);P(11,10,c[5]);P(26,10,c[3])
  }
  B(11,c[0],6,8,6,13,6,31,7,31);
  R(8,12,16,1,c[3]);R(7,11,5,1,c[4]);R(25,12,6,1,c[2]);
  R(6,13,5,1,c[1]);R(8,14,20,1,c[2]);R(26,14,5,1,c[1]);
  if(back){
    B(10,c[0],17,22,16,23,15,24,15,24,15,24);
    R(17,11,5,3,ink);R(16,12,7,2,fur[1]);R(16,13,3,1,fur[2]);
    R(14,14,11,2,ink);R(15,14,8,1,c[3]);R(21,13,3,2,sun[3]);P(21,13,cream);
    R(8,14,4,1,c[4]);R(28,12,3,2,cream);R(30,12,1,2,sun[2])
  }else if(side){
    B(10,ink,28,33,23,35,20,37,19,38,21,37,29,35);
    B(11,c[1],28,33,24,35,21,37,27,36);
    R(25,12,8,1,c[3]);R(28,11,4,1,c[4]);R(33,13,4,1,c[2]);R(33,14,3,1,c[4]);
    S(11,9,['.000.','01210','02120','01210','.000.'],[c[0],sun[3],cream])
  }else{
    B(10,ink,10,28,8,30,7,31,8,30,11,27);
    B(10,c[1],13,25,10,28,8,30,10,28);
    B(10,c[3],13,24,10,23,9,19);
    R(10,11,7,1,c[5]);R(9,12,3,1,c[4]);R(18,13,10,1,c[2]);
    S(16,5,['..000..','.01110.','0123210','0133310','0123210','.01110.','..000..'],[c[0],sun[2],cream,paper])
  }
}
function hair({R,B,O,P,S},h,side,back,girl){
  O(6,3,27,13,h[0]);O(7,3,25,12,h[1]);O(7,4,23,10,h[2]);
  O(10,4,16,7,h[3]);
  B(2,h[1],17,20,14,22,12,23);B(3,h[3],17,19,14,22,12,25);
  B(6,h[4],14,18,12,13,11,12);R(20,6,3,1,h[4]);P(18,7,h[4]);
  if(girl){
    B(10,h[1],20,26,19,26,18,24,18,22,17,20,17,18);
    B(9,h[2],20,26,19,24,19,23,18,22,18,20);
    if(!side){R(11,10,2,4,h[3]);R(13,8,2,3,h[3])}
    S(side?10:24,7,['..000..','.02320.','0023200','2134412','0024200','.02320.','..000..'],[h[0],0xff9e74,paper,cream,sun[2]])
  }else{
    O(6,7,9,10,h[1]);O(7,6,8,10,h[3]);O(8,6,7,6,h[4]);
    O(10,4,10,9,h[2]);O(11,4,9,8,h[3]);O(12,4,7,6,h[4]);
    O(17,4,10,8,h[3]);O(18,5,8,5,h[4]);
    R(25,7,3,3,h[3]);P(29,10,h[4]);
    if(side||back){B(11,h[2],9,19,10,18,11,17,12,16);R(11,13,3,1,h[3])}
  }
}
function sprout(dir,phase,blink){
 const {rect:R,bands:B,oval:O,stamp:S,shift,end}=sheet(36,33);
 const side=dir==='right'||dir==='left',back=dir==='up';
 const peach=[0x7d3743,0xc24646,0xf86a3c,0xff9737,0xffc651,0xffe78b];
 const ears=[ink,...peach,0xf45961,0xff8d78,cream];
 // Paws and stepping toes.
 for(let i=0;i<2;i++){
   const x=side?10+i*7+phase*(i?-3:3):9+i*11,y=28-(phase===(i?-1:1)?2:0);
   O(x,y-2,7,6,ink);R(x+1,y,5,3,peach[1]);R(x+1,y,4,2,peach[4]);R(x+1,y,2,1,cream)
 }
 shift(phase?-1:0);
 if(side){
   S(1,14,['..55.....','..954....','.45543...','.548742..','25427442.','25422244.','124333332','.1222221.','..11111..'],ears)
 }
 // Large heart-shaped ears with ruby inner folds.
 const ear=['.111......','.14411....','.354441...','.3577441..','.35778441.','.257778441','.247777441','..23477441','..12344441','...1233331','....12221.'];
 S(side?6:2,5,ear,ears);
 S(side?22:24,5,ear,ears,true);
 O(6,17,23,13,ink);O(7,17,21,12,peach[1]);O(8,17,18,11,peach[3]);
 if(!back){O(side?15:11,19,13,10,peach[4]);O(side?16:12,20,11,8,cream)}
 O(side?7:5,9,26,16,peach[1]);O(side?7:5,9,25,15,peach[3]);O(side?8:6,9,22,11,peach[4]);
 B(8,peach[4],14,21,11,23,9,25);
 B(9,peach[5],14,17,11,15,10,12);
 S(12,2,['...........11','..22.....1221','.24422..12331','..2333412331.','...12331221..','.....1221....','......11.....'],[ink,0x185452,0x289454,0x7ace49,0xc4ef5c]);
 if(back){
   S(11,12,['33....44...33','23...4444..22','12...3443..12','.1...3443..1.','......33.....'],[ink,peach[2],peach[3],peach[4],peach[5]]);
   R(10,19,2,2,peach[2]);R(23,19,2,2,peach[2]);
   S(12,19,['.....11.....','.....141....','....14541...','...1456441..','..13599441..','.1345665441.','.1455444341.','12433333331.','12332222321.','.122111221..','..1111111...'],ears)
 }else{
   const mx=side?24:17;
   O(mx-7,18,9,6,peach[5]);O(mx-5,19,12,6,cream);O(mx-3,17,7,6,cream);
   for(const x of side?[18,28]:[10,22]){
     R(x-2,19,4,2,0xff7451);
     if(blink){R(x,17,3,1,ink);continue}
     O(x,14,4,6,ink);R(x,15,2,2,paper);R(x+1,18,2,1,0x944144);R(x+1,19,2,1,0xc85b42)
   }
   S(mx-3,18,['..000..','...0...','0..0..0','.00.00.'],[0x60233a]);
   if(!side){R(7,17,1,1,cream);R(27,17,1,1,cream)}
   for(const x of side?[11]:[7,23]){
     O(x,23,6,5,peach[1]);O(x,23,5,4,peach[4]);R(x+1,25,3,2,peach[5])
   }
 }
 return end(dir==='left')
}

const frames=new Map();
let shade;
function shadow(pet){
 if(!shade){
   const c=document.createElement('canvas');c.width=64;c.height=64;
   const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,5,32,32,32);
   g.addColorStop(0,'#21204096');g.addColorStop(.56,'#21204065');g.addColorStop(1,'#21204000');
   ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
   shade=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
 }
 const w=pet?1.18:1.57;
 const disk=new T.Mesh(new T.PlaneGeometry(w,w*.65),shade);
 disk.rotation.x=-Math.PI/2;disk.position.y=.025;
 return disk
}
export function actor(kind){
 const pet=kind==='pet',height=pet?1.05:1.9;
 const root=new T.Group(),mat=new T.SpriteMaterial({alphaTest:.39,transparent:true,depthWrite:true});
 const sprite=new T.Sprite(mat);
 sprite.center.set(.5,0);sprite.scale.set(height*(pet?36/33:40/49),height,1);
 root.add(shadow(pet),sprite);
 let previous='';
 const offset={player:0,pet:1.3,elder:2.7,girl:2,boy:.9}[kind]||0;
 root.userData.update=(time,dir='down',walk=false)=>{
   const t=time+offset;
   const phase=walk?[0,1,0,-1][Math.floor(t*9)%4]:0;
   const blink=dir!=='up'&&!walk&&t%4.11>3.95;
   const key=kind+dir+phase+(blink?'b':'');
   sprite.position.y=walk?0:(Math.sin(t*3.2)+1)*(pet?.014:.006);
   if(previous===key)return;
   previous=key;
   if(!frames.has(key))frames.set(key,pet?sprout(dir,phase,blink):person(kind,dir,phase,blink));
   mat.map=frames.get(key)
 };
 root.userData.update(0,kind==='player'?'up':'down',false);
 return root
}
