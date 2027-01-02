// Low, curved coastal storefronts. Coordinates in metres, +Z toward the street.
const white=0xfffae6, light=0xffedbe, cream=0xffe4a7, peach=0xdeaa71,
  wallShade=0xb88766, indigo=0x1c3559, denim=0x335783, blueGlass=0x2886a3,
  mintGlass=0x48c7d3, paleGlass=0xa2f2ea, orange=0xf05327, cherry=0xc52629,
  sunset=0xff8044, yellow=0xffc535, roofBlue=0x1a7ddc, azure=0x29baff,
  cobalt=0x174e9b, oak=0x995333, chestnut=0x5b3738, leaf=0x338541;

function townKit(T, name){
  const root=new T.Group(), paints=new Map();
  root.name=name;
  const unit=new T.BoxGeometry(1,1,1), bud=new T.IcosahedronGeometry(1,0);
  if(!bud.index) bud.setIndex(Array.from({length:bud.attributes.position.count},(_,i)=>i));
  function attach(p,c,geo,x,y,z){
    if(!paints.has(c)) paints.set(c,new T.MeshLambertMaterial({color:c}));
    const m=new T.Mesh(geo,paints.get(c));
    m.castShadow=m.receiveShadow=true;
    m.position.set(x,y,z);
    p.add(m);
    return m;
  }
  function group(p,x,y,z,turn=0){
    const o=new T.Group(); o.position.set(x,y,z);o.rotation.y=turn;p.add(o);return o;
  }
  function box(p,c,x,y,z,w,h,d,angle=0){
    const m=attach(p,c,unit,x,y,z);
    m.scale.set(w,h,d);m.rotation.z=angle;return m;
  }
  function drum(p,c,x,y,z,top,bottom,h,n=12){
    return attach(p,c,new T.CylinderGeometry(top,bottom,h,n),x,y,z);
  }
  function disc(p,c,x,y,z,r,d,n=20){
    const m=drum(p,c,x,y,z,r,r,d,n);m.rotation.x=Math.PI/2;return m;
  }
  function pop(p,c,x,y,z,w,h=w,d=w){
    const m=attach(p,c,bud,x,y,z);m.scale.set(w,h,d);return m;
  }
  // Loft rounded rectangles, preserving the crease between every pitched roof course.
  function loft(p,c,x,z,sections){
    const verts=[],faces=[];
    function ring([y,w,d,r]){
      const ids=[];
      for(let k=0;k<4;k++){
        const cx=(k===0||k===3?1:-1)*(w/2-r),cz=(k<=1?1:-1)*(d/2-r);
        for(let j=0;j<4;j++){
          const t=(k+j/3)*Math.PI/2;
          ids.push(verts.length/3);
          verts.push(cx+r*Math.cos(t),y,cz+r*Math.sin(t));
        }
      }
      return ids;
    }
    for(let h=1;h<sections.length;h++){
      const a=ring(sections[h-1]),b=ring(sections[h]);
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length;
        faces.push(a[i],b[i],a[j],a[j],b[i],b[j]);
      }
    }
    const bottom=ring(sections[0]), top=ring(sections[sections.length-1]);
    for(let i=1;i<bottom.length-1;i++){
      faces.push(bottom[0],bottom[i],bottom[i+1],top[0],top[i+1],top[i]);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(verts.length/3*2),2));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    return attach(p,c,geo,x,0,z);
  }
  function slab(p,c,x,z,y,w,d,h,r=.28){
    return loft(p,c,x,z,[[y,w,d,r],[y+h,w,d,r]]);
  }
  function panes(p,x,y,w,h,n,trim=white){
    box(p,indigo,x,y,.042,w+.145,h+.17,.134);
    box(p,blueGlass,x,y,.117,w-.041,h-.038,.058);
    box(p,mintGlass,x,y+.143*h,.149,w-.047,h*.617,.025);
    box(p,paleGlass,x,y+.333*h,.165,w-.052,.066,.018);
    box(p,trim,x,y-h*.5-.069,.129,w+.25,.13,.209);
    box(p,trim,x,y+h*.5+.058,.125,w+.187,.112,.188);
    for(let j=0;j<=n;j++)box(p,trim,x+w*(j/n-.5),y,.18,.068,h+.02,.084);
    const a=x-w/2+w/n*.39;
    const unit=Math.min(w/n*.123,h*.05);
    for(let i=0;i<4;i++){
      box(p,paleGlass,a+(i-1)*unit,y+(i-1)*unit*2,.175,unit*1.4,unit*2,.018);
      if(i>0)box(p,paleGlass,a+(i+1.5)*unit,y+(i-1)*unit*2,.175,unit*.77,unit*2,.018);
    }
  }
  // Short stepped enamel highlights and offset joints on the sloped courses.
  function shingles(y,z,slope,dy,length,shade,shine){
    const step=.49;
    for(const sign of [-1,1]){
      const pitch=group(root,0,y,sign*z,sign<0?Math.PI:0);
      pitch.rotation.x=-Math.atan(slope);
      const line=dy*Math.hypot(1,slope);
      for(let i=0;i<3;i++){
        for(let j=-6;j<=6;j++){
          const x=step*(j+(i%2)*.5);
          if(Math.abs(x)+.23>length-i*.15)continue;
          box(pitch,shade,x-.215,(i+.37)*line,.012,.053,line*.82,.021);
          if((i+j)%3!==1)box(pitch,shine,x-.071,(i+.69)*line,.014,.2,.045,.021);
          if((i-j)%4===0)box(pitch,shine,x+.058,(i+.69)*line-.045,.014,.059,.045,.021);
        }
      }
    }
  }
  function planter(p,x,z,w,flower){
    box(p,oak,x,.267,z,w,.421,.53);
    box(p,0xd87c42,x,.44,z,w+.075,.134,.622);
    box(p,leaf,x,.556,z,w*.974,.174,.501);
    const count=Math.ceil(w/.32);
    for(let i=0;i<count;i++){
      const a=x+((i+.5)/count-.5)*w;
      pop(p,i%2?0x5ab538:0x7dc647,a,.611,z-.038,.256,.167,.265);
      pop(p,[flower,yellow,white][i%3],a,.725+(i%2)*.064,z+.097,.148,.136,.136);
    }
  }
  function steps(p,w,d){
    box(p,peach,0,.104,d+.122,w,.208,.555);
    box(p,cream,0,.202,d+.141,w+.063,.07,.61);
    box(p,light,0,.057,d+.518,w+.28,.114,.236);
  }
  function vent(p,x,z,y,w,d){
    box(p,denim,x,y+.147,z,w,.314,d);
    box(p,white,x,y+.336,z,w+.094,.091,d+.077);
    for(let j=-1;j<=1;j++)box(p,0x8299ab,x,y+.163+j*.075,z+d/2,w*.846,.037,.053);
  }
  return {root,attach,group,box,drum,disc,pop,loft,slab,panes,shingles,planter,steps,vent};
}

export function makeLab(T){
  const {root,group,box,drum,disc,pop,loft,slab,panes,shingles,planter,steps,vent}=townKit(T,'Harbor research center');
  // Wrapper around long, glazed wings with a raised entrance crown.
  slab(root,wallShade,0,0,0,7.68,4.31,.365,.63);
  slab(root,light,0,0,.297,7.71,4.34,.182,.66);
  slab(root,white,0,0,.46,7.56,4.19,2.61,.63);
  slab(root,peach,0,0,2.736,7.653,4.279,.232,.677);
  slab(root,cherry,0,0,2.872,7.95,4.538,.259,.726);
  loft(root,orange,0,0,[
    [3.021,8.014,4.63,.73],[3.159,8.104,4.725,.765],
    [3.35,7.955,4.578,.748],[3.894,6.923,3.49,.661],
    [4.101,6.31,2.76,.532],[4.149,6.018,2.434,.488]
  ]);
  slab(root,sunset,0,0,3.138,8.127,4.749,.105,.77);
  shingles(3.355,2.284,1,.166,3.17,0xcd3824,0xff8d45);
  // Raised tile lips define the sunny slopes even at a distant camera angle.
  for(let i=0;i<3;i++){
    const u=i*.166;
    loft(root,0xd83c23,0,0,[
      [3.414+u,7.897-1.896*u,4.518-2*u,.745-.167*u],
      [3.468+u,7.796-1.896*u,4.416-2*u,.736-.167*u]
    ]);
  }
  for(const s of [-1,1]){
    const wing=group(root,s*2.412,0,2.094);
    panes(wing,0,1.649,1.77,1.514,3);
    box(wing,orange,0,2.541,.158,1.951,.118,.364);
    planter(wing,0,.204,1.76,s===1?0xff5e77:0xf74f50);
    const side=group(root,s*3.776,0,0,s*Math.PI/2);
    panes(side,0,1.654,2.4,1.514,4);
    box(side,orange,0,2.544,.16,2.66,.118,.364);
    box(side,peach,0,.638,.07,2.57,.126,.099);
    const rain=group(root,s*3.461,0,-1.914);
    drum(rain,0xa8b0b8,0,1.592,0,.075,.075,2.81,8);
    for(const y of [.537,2.399])drum(rain,denim,0,y,0,.102,.102,.089,8);
  }
  // Wide portal, paired doors and glowing heart plaque.
  slab(root,white,0,1.774,.03,2.878,1.228,3.36,.255);
  slab(root,light,0,1.866,2.629,3.062,1.267,.219,.286);
  slab(root,cherry,0,1.666,2.841,3.302,1.838,.224,.322);
  loft(root,orange,0,1.254,[
    [3.006,3.448,2.838,.34],[3.231,3.431,2.796,.342],
    [4.18,2.533,2.37,.276],[4.524,1.793,2.174,.229],
    [4.598,1.39,1.96,.202]
  ]);
  const front=group(root,0,0,2.389);
  box(front,indigo,0,1.403,.027,2.09,2.419,.11);
  for(const s of [-1,1]){
    const x=.486*s;
    box(front,blueGlass,x,1.39,.095,.898,2.229,.086);
    box(front,mintGlass,x,1.616,.145,.861,1.661,.042);
    box(front,paleGlass,x,2.122,.177,.796,.127,.024);
    box(front,white,x,1.129,.179,.895,.097,.045);
    box(front,cream,s*.151,1.379,.198,.066,.466,.114);
    box(front,denim,s*1.204,1.64,.071,.17,.476,.075);
    box(front,0x9afecc,s*1.204,1.69,.119,.101,.274,.055);
  }
  box(front,white,0,1.385,.176,.066,2.246,.098);
  box(front,indigo,0,2.64,.115,.599,.139,.13);
  box(front,yellow,0,2.647,.187,.442,.069,.036);
  steps(root,2.368,2.365);
  disc(front,0x963130,0,3.739,.177,1.008,.426,32);
  disc(front,yellow,0,3.739,.398,.978,.127,32);
  disc(front,white,0,3.739,.473,.882,.114,32);
  const mark=group(front,0,3.721,.569);
  const pixel=.099;
  const crest=['.rrr....rrr.','rhrrrrrrrrrr','rhrrrwwrrrrr','rrrrrwwrrrrr','rrwwwwwwwwrr','rrwwwwwwwwrd','.rrrrwwrrrd.','..rrrwwrrd..','...rrrrrd...','....rrrd....','.....dd.....'];
  crest.forEach((row,i)=>{
    for(const run of row.matchAll(/r+|d+|w+|h+/g)){
      const n=run[0].length,c={r:0xe32b45,d:0xb41e3c,w:white,h:0xff9486}[run[0][0]];
      box(mark,c,(run.index+n/2-6)*pixel,(5-i)*pixel,0,pixel*n,pixel,.131);
    }
  });
  // Rooftop weather station and glazed collector panel.
  vent(root,2.108,-.519,4.11,1.019,.705);
  const sensor=group(root,-2.32,4.116,-.413);
  drum(sensor,denim,0,.117,0,.309,.369,.261);
  drum(sensor,cream,0,.276,0,.189,.276,.113);
  drum(sensor,indigo,0,.83,0,.036,.066,1.138,8);
  for(const s of [-1,1]){
    box(sensor,denim,.277*s,.908,0,.609,.065,.075,s*.273);
    pop(sensor,azure,.54*s,.983,0,.11);
  }
  pop(sensor,yellow,0,1.425,0,.146);
  const panel=group(root,0,4.177,-.625);
  panel.rotation.x=.107;
  box(panel,indigo,0,0,0,2.54,.129,1.046);
  for(let i=-2;i<=2;i++)box(panel,i%2?0x43b6cb:0x389ab9,i*.488,.076,0,.438,.045,.907);
  return root;
}

export function makeShop(T){
  const {root,group,box,drum,disc,pop,loft,slab,panes,shingles,planter,steps,vent}=townKit(T,'Seaside supplies');
  slab(root,wallShade,0,0,0,5.46,3.984,.333,.284);
  slab(root,cream,0,0,.277,5.545,4.036,.139,.317);
  slab(root,white,0,0,.389,5.34,3.873,2.688,.248);
  slab(root,peach,0,0,2.814,5.47,4.013,.218,.297);
  slab(root,cobalt,0,0,2.943,5.805,4.329,.206,.336);
  loft(root,roofBlue,0,0,[
    [3.093,5.931,4.441,.363],[3.249,5.961,4.487,.381],
    [4.061,4.963,2.615,.304],[4.337,4.527,1.868,.244],
    [4.432,4.124,1.383,.212]
  ]);
  shingles(3.287,2.2,1.153,.225,2.52,0x1557a6,0x50caff);
  slab(root,azure,0,0,3.151,5.992,4.516,.108,.392);
  for(let j=0;j<3;j++){
    const step=.225*j;
    loft(root,0x1069bf,0,0,[
      [3.386+step,5.85-step*1.229,4.226-step*2.306,.359-step*.09],
      [3.452+step,5.77-step*1.229,4.076-step*2.306,.353-step*.09]
    ]);
  }
  vent(root,-1.318,-.306,4.346,.842,.603);
  const face=group(root,0,0,1.935);
  for(const s of [-1,1]){
    const side=group(root,s*2.667,0,0,s*Math.PI/2);
    panes(side,0,1.553,2.098,1.166,3);
    box(side,cobalt,0,2.267,.169,2.553,.161,.46);
    box(side,azure,0,2.317,.193,2.594,.104,.497);
    planter(side,0,.235,1.989,0xff415d);
    panes(face,s*1.583,1.544,1.403,1.468,2);
    box(face,roofBlue,s*2.398,1.506,.042,.145,2.225,.123);
    // Display baskets tucked just below the windows.
    const tray=group(face,s*1.469,0,.316);
    box(tray,oak,0,.46,0,1.312,.763,.57);
    box(tray,peach,0,.827,0,1.408,.171,.657);
    for(const y of [.238,.686])box(tray,chestnut,0,y,.29,1.32,.063,.072);
    for(let i=-1;i<=1;i++){
      const x=i*.389;
      if(s>0){
        const c=[0xe9474d,yellow,0x53b44d][i+1];
        pop(tray,c,x,.996,.01,.206,.194,.212);
        pop(tray,leaf,x+.046,1.174,.02,.109,.067,.055).rotation.z=.42;
      }else{
        const c=[0xae60d7,0x09b5ac,0xff7f4e][i+1];
        drum(tray,c,x,1.053,0,.119,.146,.314,8);
        drum(tray,white,x,1.052,0,.143,.151,.093,8);
        drum(tray,yellow,x,1.237,0,.094,.094,.092,8);
      }
    }
    const pot=group(face,s*2.38,0,.411);
    drum(pot,0xcb542d,0,.235,0,.257,.192,.464,9);
    drum(pot,0xff9346,0,.461,0,.306,.306,.123,9);
    pop(pot,leaf,0,.729,0,.376,.404,.367);
    pop(pot,0x7bc737,0,.995,0,.267,.285,.279);
    pop(pot,yellow,-.116,.859,.265,.116);
    pop(pot,0xff728a,.18,.755,.261,.104);
  }
  box(face,chestnut,0,1.355,.075,1.493,2.39,.149);
  box(face,oak,0,1.345,.161,1.256,2.237,.105);
  box(face,indigo,0,1.692,.221,1.016,1.276,.087);
  box(face,mintGlass,0,1.692,.275,.885,1.132,.058);
  box(face,paleGlass,-.151,1.854,.313,.112,.594,.041,-.418);
  box(face,cream,0,1.946,.319,.926,.066,.067);
  box(face,peach,0,.609,.222,.988,.418,.075);
  disc(face,yellow,.475,1.021,.353,.099,.158,10);
  steps(root,1.595,2.109);
  // Blue canvas canopy with scalloped, striped valance.
  const awning=group(face,0,2.714,.331);
  awning.rotation.x=.421;
  for(let j=-5;j<=5;j++){
    const c=j%2?0x168af0:white;
    box(awning,c,j*.467,0,0,.467,.143,.997);
    const flap=group(awning,j*.467,-.071,.448);
    flap.rotation.x=-.421;
    box(flap,c,0,-.052,0,.467,.189,.114);
    box(flap,c,0,-.163,0,.368,.086,.109);
    box(flap,j%2?cobalt:0xf1d7a1,0,-.154,.057,.386,.049,.032);
  }
  // Pixel sign built into the roof. Each contiguous stroke is one solid beam.
  const sign=group(root,0,3.813,2.116);
  for(const x of [-1.626,1.626])box(sign,denim,x,-.109,-.263,.176,1.287,.517);
  box(sign,indigo,0,0,0,4.441,1.526,.285);
  box(sign,yellow,0,0,.139,4.328,1.414,.163);
  box(sign,cobalt,0,0,.23,4.122,1.218,.101);
  const glyphs=[
    ['1111','1000','1111','0001','1111'],
    ['1001','1001','1111','1001','1001'],
    ['1111','1001','1001','1001','1111'],
    ['1110','1001','1110','1000','1000']
  ];
  const step=.193;
  glyphs.forEach((rows,n)=>rows.forEach((line,i)=>{
    for(const match of line.matchAll(/1+/g)){
      const len=match[0].length, x=(n*5+match.index+(len-1)/2-9)*step;
      box(sign,white,x,(2-i)*step,.314,step*len,step,.103);
    }
  }));
  for(const x of [-2.092,2.092]){
    for(const y of [-.624,.624])disc(sign,sunset,x,y,.236,.047,.051,8);
  }
  return root;
}
