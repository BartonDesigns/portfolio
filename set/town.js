// Small seaside buildings, modeled in metres. Front is +Z and ground is Y = 0.
const milk = 0xfff7d5, cream = 0xffe7b7, sand = 0xe2b487, wood = 0x97502e,
  cocoa = 0x60353a, ink = 0x213453, glass = 0x365c9c, sky = 0x84e4ed,
  blue = 0x207da0, gold = 0xffbd31, red = 0xe8432b, ruby = 0xa92627;

function kit(T, name) {
  const root = new T.Group(), colors = new Map(), shapes = new Map();
  root.name = name;
  const cube = new T.BoxGeometry(1,1,1);
  function group(parent,x=0,y=0,z=0) {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x,y,z);
    return g;
  }
  function mesh(parent,geometry,color,x,y,z) {
    if (!colors.has(color)) colors.set(color,new T.MeshLambertMaterial({color,flatShading:true}));
    const m = new T.Mesh(geometry, colors.get(color));
    m.position.set(x,y,z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function box(p,c,x,y,z,w,h,d,rz=0) {
    const b=mesh(p,cube,c,x,y,z);
    b.scale.set(w,h,d);
    b.rotation.z=rz;
    return b;
  }
  function cyl(p,c,x,y,z,rt,rb,h,n=12) {
    const k=rt+'/'+rb+'/'+n;
    if(!shapes.has(k)) shapes.set(k,new T.CylinderGeometry(rt,rb,1,n,1,false,Math.PI/n));
    const m=mesh(p,shapes.get(k),c,x,y,z);
    m.scale.y=h;
    return m;
  }
  function disc(p,c,x,y,z,r,h,n=12) {
    const m=cyl(p,c,x,y,z,r,r,h,n);
    m.rotation.x=Math.PI/2;
    return m;
  }
  function pane(p,x,y,w,h,trim=milk) {
    box(p,cocoa,x,y,.025,w+.15,h+.15,.09);
    box(p,trim,x,y,.078,w+.105,h+.105,.06);
    box(p,glass,x,y,.115,w,h,.04);
    box(p,sky,x-.25*w,y+.23*h,.14,w*.39,h*.37,.014);
    const unit=w*.079;
    for(let i=0;i<3;i++)box(p,0x6cb8de,x+(.14+.079*i)*w,y-(.32-.095*i)*h,.14,unit,h*.095,.014);
    box(p,0xfff8da,x-.328*w,y+.325*h,.154,w*.116,h*.064,.012);
    box(p,trim,x,y,.155,.055,h,.06);
    box(p,trim,x,y,.155,w,.058,.06);
    box(p,sand,x,y-h*.5-.09,.086,w+.24,.09,.26);
  }
  function door(p,paint) {
    box(p,cocoa,0,1.065,0,1.11,1.91,.16);
    box(p,paint,0,1.065,.093,.91,1.75,.065);
    box(p,ink,0,1.53,.142,.56,.48,.05);
    box(p,sky,0,1.53,.18,.43,.35,.032);
    box(p,cream,0,1.53,.205,.06,.36,.032);
    for (const s of [-1,1]) box(p,cocoa,.2*s,.74,.137,.29,.66,.045);
    for (const s of [-1,1]) box(p,paint,.2*s,.74,.164,.21,.56,.03);
    disc(p,gold,.34,1.064,.209,.082,.124,8);
    box(p,sand,0,.098,.22,1.36,.196,.6);
    box(p,cream,0,.032,.55,1.58,.064,.31);
  }
  return {root,group,mesh,box,cyl,disc,pane,door};
}

export function makeHouse(T,variant=0) {
  const {root,group,mesh,box,cyl,disc,pane,door} = kit(T,'Harbor cottage');
  const [tile,ridge,lip,dark,paint,shutter] = [
    [0xec4826,0xff7540,0xc83022,0x902030,0x16799a,0x309c9a],
    [0x159994,0x36c9b2,0x126f80,0x15546c,0xd9462e,0xee8036],
    [0x3557a3,0x588bc8,0x243f7b,0x222c56,0xc43a2b,0x169ba3]
  ][variant] || [red,0xff7540,ruby,cocoa,blue,blue];
  const w=4.48, d=3.56, half=2.62, rise=1.64, apex=4.18,
    base=apex-rise*w*.5/half, slope=Math.atan2(rise,half), len=Math.hypot(rise,half);
  box(root,milk,0,base/2,0,w,base,d);
  // Solid triangular loft with hard face normals.
  const points=[[-w/2,base,d/2],[w/2,base,d/2],[0,apex,d/2],
    [-w/2,base,-d/2],[w/2,base,-d/2],[0,apex,-d/2]];
  const xyz=[],idx=[];
  for(const face of [[0,1,2],[5,4,3],[0,2,5,3],[2,1,4,5],[1,0,3,4]]) {
    const i=xyz.length/3;
    face.forEach(k=>xyz.push(...points[k]));
    idx.push(i,i+1,i+2);
    if(face.length===4)idx.push(i,i+2,i+3);
  }
  const attic = new T.BufferGeometry();
  attic.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  attic.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(xyz.length/3*2),2));
  attic.setIndex(idx);
  attic.computeVertexNormals();
  mesh(root,attic,milk,0,0,0);
  box(root,0x8c807b,0,.135,0,w+.08,.27,d+.08);
  box(root,sand,0,.307,0,w+.12,.106,d+.12);
  box(root,sand,0,2.59,0,w+.05,.11,d+.06);
  for(const s of [-1,1]) {
    for(const t of [-1,1]) box(root,sand,s*2.18,1.42,t*1.73,.17,2.36,.18);
    const roof=group(root,s*half/2,apex-rise/2,0);
    roof.rotation.z=-s*slope;
    box(roof,cocoa,0,-.06,0,len+.11,.19,4.18);
    box(roof,dark,0,.039,0,len+.12,.14,4.26);
    // Stepped overlapping courses and alternating tile joints.
    for(let j=0;j<5;j++) {
      const course=s*len*(.4-j/5);
      const ty=.13+j*.014;
      box(roof,tile,course,ty,0,len/5+.039,.14,4.29);
      box(roof,lip,course+s*len*.095,ty+.046,0,.058,.063,4.32);
      for(let q=0;q<6;q++) {
        const tz=(q-2.5+(j%2)*.44)*.68;
        box(roof,(q+j)%4===0?ridge:lip,course,ty+.066,tz,len/5-.033,.034,.046);
        if(q<5&&(q+j)%3!==0){
          box(roof,ridge,course-.16*s,ty+.074,tz+.23,.07,.016,.24);
          if(j%2===0)box(roof,ridge,course-.09*s,ty+.074,tz+.083,.07,.016,.068);
        }
      }
    }
    for(const end of [-1,1]) {
      box(roof,cream,0,.018,2.15*end,len+.126,.183,.105);
      box(roof,ridge,0,.193,2.148*end,len+.155,.176,.152);
    }
    box(roof,ridge,s*len*.5,.095,0,.135,.2,4.39);
    const side=group(root,s*w/2,0,0);
    side.rotation.y=s*Math.PI/2;
    for(const a of [-.83,.83]) pane(side,a,1.52,.82,1.03);
  }
  const cap=cyl(root,ridge,0,apex+.237,0,.173,.173,4.51,8);
  cap.rotation.x=Math.PI/2;
  const face=group(root,0,0,d/2);
  for(const s of [-1,1]){
    const x=1.37*s;
    pane(face,x,1.51,.78,.94);
    for (const a of [-1,1]){
      box(face,shutter,x+.576*a,1.515,.078,.214,1.058,.104);
      for(const slot of [1.29,1.51,1.73]) box(face,paint,x+.576*a,slot,.135,.194,.046,.027);
    }
    box(face,wood,x,.867,.205,1.08,.25,.33);
    box(face,0xd97536,x,.952,.205,1.15,.1,.381);
    box(face,0x38813c,x,1.026,.24,1.06,.176,.286);
    for(let k=0;k<5;k++) {
      const h=1.12+.053*(k%2);
      box(face,[0xff5676,gold,0xfffbec][(variant+k)%3],x+.198*(k-2),h,.314,.143,.143,.145,.41*k);
    }
  }
  door(face,paint);
  for (const s of [-1,1]) box(face,wood,s*.521,2.07,.146,.094,.36,.29);
  const awning=group(face,0,2.255,.266);
  awning.rotation.x=.267;
  box(awning,dark,0,0,0,1.47,.13,.715);
  for(let j=-3;j<=3;j++) {
    const c=(Math.abs(j)===1 || Math.abs(j)===3) && variant===1?milk:tile;
    box(awning,c,j*.206,.065,.013,.205,.086,.727);
    box(awning,c,j*.206,-.02,.36,.203,.181,.087);
  }
  disc(face,wood,0,3.172,.048,.378,.136);
  disc(face,cream,0,3.172,.125,.318,.072);
  disc(face,glass,0,3.172,.178,.255,.042);
  box(face,milk,0,3.172,.21,.062,.50,.035);
  box(face,milk,0,3.172,.21,.50,.062,.035);
  const chimney=group(root,variant===1?1.2:-1.2,0,-.88);
  box(chimney,cream,0,3.84,0,.52,1.32,.56);
  box(chimney,ruby,0,4.428,0,.65,.18,.69);
  box(chimney,0xdf673f,0,4.541,0,.704,.113,.737);
  box(chimney,cocoa,0,4.606,0,.423,.025,.47);
  for(let i=0;i<3;i++) box(chimney,0xcb815f,(i%2-.5)*.21,3.736+i*.21,.28,.197,.109,.025);
  return root;
}

export function makeLighthouse(T) {
  const {root,group,cyl,box,door,disc}=kit(T,'Signal light');
  const n=16;
  cyl(root,0x626985,0,.159,0,1.783,1.84,.318,n);
  cyl(root,cream,0,.42,0,1.59,1.743,.284,n);
  const levels=[.545,2.23,3.8,5.37,6.94,7.76],r=y=>1.591-y*.069;
  for(let i=0;i<levels.length-1;i++){
    const a=levels[i],b=levels[i+1];
    cyl(root,i%2?red:milk,0,(a+b)/2,0,r(b),r(a),b-a,n);
  }
  const porch=group(root,0,0,1.51);
  door(porch,blue);
  box(porch,cocoa,0,2.017,-.01,1.27,.153,.50);
  box(porch,red,0,2.13,-.01,1.45,.09,.57);
  for(let i=0;i<4;i++){
    const side=group(root);
    side.rotation.y=i*Math.PI/2;
    for(const h of [2.997,6.157]) {
      const z=r(h)*.98;
      box(side,cream,0,h,z,.407,.844,.107);
      box(side,ink,0,h,z+.065,.254,.691,.06);
      box(side,sky,0,h+.08,z+.10,.151,.391,.026);
    }
    const rr=r(4.58)*.981;
    disc(side,ink,0,4.58,rr,.331,.137);
    disc(side,sky,0,4.58,rr+.073,.228,.048);
  }
  cyl(root,cream,0,7.77,0,1.521,1.024,.51,n);
  cyl(root,ink,0,8.057,0,1.64,1.64,.176,n);
  cyl(root,blue,0,8.159,0,1.617,1.617,.057,n);
  cyl(root,ruby,0,8.365,0,.958,1.053,.358,n);
  cyl(root,ink,0,8.56,0,1.003,1.003,.144,n);
  // Open lantern cage with a warm, solid fresnel lens.
  cyl(root,gold,0,9.184,0,.779,.779,1.174,12);
  cyl(root,0xffee88,0,9.223,0,.791,.791,.784,12);
  cyl(root,0xfffbd5,0,9.262,0,.798,.798,.375,12);
  for(let i=0;i<n;i++) {
    const a=(i+.5)*2*Math.PI/n;
    const p=group(root);
    p.rotation.y=a;
    box(p,ink,0,8.477,1.543,.059,.692,.059);
    const rail=group(p);
    rail.rotation.y=Math.PI/n;
    for(const y of [8.475,8.825]) box(rail,ink,0,y,1.514,.625,.055,.068);
    if(i%2===0) box(p,ink,0,9.215,.89,.123,1.31,.126);
  }
  cyl(root,ink,0,9.812,0,1.159,1.159,.191,n);
  cyl(root,ruby,0,9.935,0,1.292,1.292,.12,n);
  cyl(root,red,0,10.337,0,.117,1.311,.749,n);
  cyl(root,ink,0,10.79,0,.066,.119,.296,8);
  cyl(root,gold,0,10.963,0,.121,.121,.134,8);
  return root;
}

export function makeMill(T) {
  const {root,group,cyl,box,door,disc,pane}=kit(T,'Harbor mill');
  const n=12;
  cyl(root,0x6a6270,0,.223,0,1.904,1.972,.446,n);
  cyl(root,sand,0,.504,0,1.872,1.94,.178,n);
  cyl(root,milk,0,3.277,0,1.247,1.885,5.448,n);
  cyl(root,cream,0,2.76,0,1.672,1.701,.252,n);
  cyl(root,wood,0,2.811,0,1.707,1.707,.105,n);
  cyl(root,sand,0,5.708,0,1.347,1.369,.206,n);
  cyl(root,cocoa,0,5.972,0,1.563,1.385,.337,n);
  for(let j=0;j<3;j++) {
    const radius=1.658-j*.511;
    cyl(root,[ruby,0xd93524,0xec4f2c][j],0,6.357+.464*j,0,radius-.564,radius,.485,n);
  }
  cyl(root,gold,0,7.58,0,.083,.108,.275,8);
  const porch=group(root,0,0,1.764);
  door(porch,wood);
  box(porch,cream,0,2.086,0,1.29,.19,.48);
  box(porch,red,0,2.214,0,1.438,.128,.521);
  for(const s of [-1,1]){
    const side=group(root);
    side.rotation.y=s*Math.PI/2;
    pane(group(side,0,0,1.708),0,1.653,.629,.96);
    pane(group(side,0,0,1.476),0,3.777,.562,.805);
    const side2=group(root);
    side2.rotation.y=s*Math.PI/3;
    pane(group(side2,0,0,1.476),0,3.777,.485,.775);
  }
  disc(root,cocoa,0,5.18,1.489,.294,.894);
  const blades=group(root,0,5.18,1.889);
  blades.name='blades';
  blades.rotation.z=.6;
  for(let i=0;i<4;i++){
    const arm=group(blades);
    arm.rotation.z=i*Math.PI/2;
    box(arm,cocoa,0,1.594,0,.142,3.189,.154);
    box(arm,wood,-.422,2.043,0,.732,2.213,.089);
    box(arm,milk,-.414,2.043,0,.609,2.062,.097);
    for(let j=0;j<4;j++) box(arm,wood,-.402,1.407+j*.426,.025,.775,.05,.09);
    box(arm,red,-.398,3.112,.04,.806,.168,.097);
    box(arm,cream,-.003,3.181,0,.183,.128,.172);
  }
  disc(blades,wood,0,0,.114,.388,.324);
  disc(blades,gold,0,0,.295,.268,.098);
  disc(blades,cocoa,0,0,.361,.134,.069);
  return root;
}
