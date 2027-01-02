// One original 36 × 33 sprite for both the village and the booster wrapper.
// Layer short pixel runs from the outside of each curl toward its highlight.
const ink=0x24182d,shade=0x652f3e,cocoa=0x954331,chestnut=0xba6035,
      toffee=0xe18b4f,honey=0xffbd72,glaze=0xffe8ae,white=0xfffff5;
export function swirl(dir='down',step=0,blink=false){
 const pixels=new Uint32Array(36*33),side=dir==='right'||dir==='left';
 const dot=(x,y,c)=>{pixels[y*36+x]=c};
 const rect=(x,y,w,h,c)=>{for(let j=y;j<y+h;j++)pixels.fill(c,j*36+x,j*36+x+w)};
 const rows=(y,c,...runs)=>{for(let i=0;i<runs.length;i+=2)rect(runs[i],y+i/2,runs[i+1]-runs[i]+1,1,c)};
 const stamp=(x,y,pattern,palette)=>pattern.forEach((row,j)=>[...row].forEach((v,i)=>{
   if(v!=='.')dot(x+i,y+j,palette[v])
 }));
 const heart=['.11.11.','1221221','1322221','.12221.','..121..','...1...'];
 // Two little truffle feet alternate as the body springs up.
 for(let i=0;i<2;i++){
   const x=side?9+i*11+step*(i?-2:2):8+i*13,y=28-(step===(i?-1:1)?1:0);
   rows(y,ink,x,x+6,x-1,x+7,x,x+6,x+1,x+5);
   rect(x,y+1,7,2,cocoa);rect(x+1,y+1,4,1,honey)
 }
 const lift=step?1:0,body=15-lift;
 rows(body,shade,9,26,6,29,4,31,3,32,2,33,2,33,1,34,1,34,1,34,2,33,2,33,3,32,4,31,6,29,9,26);
 rows(body,cocoa,9,26,6,29,4,31,3,32,2,33,2,33,1,33,1,33,2,33,2,32,3,31,4,30,6,28,10,24);
 rows(body,chestnut,9,26,6,29,4,30,3,31,2,31,2,31,2,31,2,31,3,30,4,29,6,28,10,25);
 rows(body,toffee,9,26,6,27,5,28,4,29,3,29,3,29,3,29,4,28,6,27,10,23);
 rows(body+1,honey,7,11,5,8,4,6,3,5,3,4);
 rect(5,body+2,3,1,glaze);rect(4,body+3,2,1,glaze);
 // Middle loop. The left end curls over the base and the tip hooks back.
 const loop=8-lift;
 rows(loop,shade,13,22,10,25,8,27,7,28,6,29,6,29,6,29,7,27,9,21);
 rows(loop,cocoa,13,22,10,25,8,27,7,28,6,28,6,28,7,26,9,19);
 rows(loop,chestnut,13,22,10,25,8,26,7,26,6,25,7,22,8,16);
 rows(loop+1,toffee,10,19,8,21,7,20,7,15,8,11);
 rows(loop+2,honey,9,14,8,12,8,10);
 rect(10,loop+2,3,1,glaze);rect(8,loop+3,2,1,glaze);
 const tip=2-lift;
 rows(tip,shade,15,17,15,19,15,21,14,22,12,23,11,24,11,24,11,23,13,20);
 rows(tip,cocoa,15,17,15,19,15,21,14,22,12,23,11,23,11,22,12,18);
 rows(tip,chestnut,15,16,15,19,15,20,14,21,12,21,11,19,12,16);
 rows(tip+1,toffee,15,16,15,18,14,18,12,17,12,14);
 rows(tip+3,honey,15,16,13,15,12,13);rect(14,tip+4,2,1,glaze);
 if(dir==='up'){
   stamp(14,body+5,heart,{1:shade,2:honey,3:white});
 }else{
   // Blush, bright catchlights, and an open smile with a pink tongue.
   const eyes=side?[12,27]:[7,23];
   for(let i=0;i<2;i++){
     const x=eyes[i],y=body+2;
     const blush=i?x+2:x-3;
     rect(blush,y+5,5,2,0xf77373);rect(blush+1,y+5,3,1,0xffb09a);
     if(blink){rows(y+2,ink,x+1,x+4,x,x+5);continue}
     stamp(x,y,['.1111.','122111','122111','111111','113341','.1331.'],
       {1:ink,2:white,3:0x7a4046,4:glaze})
   }
   stamp(side?19:14,body+6,['11....11','11111111','.111111.','.122321.','..1221..','...11...'],
     {1:ink,2:0xff7280,3:0xffb196})
 }
 // A pair of tiny mittens, tucked in just below the cheeks.
 for(const x of side?[6]:[5,25]){
   stamp(x,body+9,['.1111.','123321','122221','.1111.'],{1:shade,2:toffee,3:honey})
 }
 const out=pixels.slice();
 for(let p=0;p<out.length;p++){
   if(!pixels[p]&&((p%36&&pixels[p-1])||(p%36<35&&pixels[p+1])||pixels[p-36]||pixels[p+36]))out[p]=ink
 }
 if(dir==='left')for(let y=0;y<33;y++)out.subarray(36*y,36*y+36).reverse();
 return out
}
