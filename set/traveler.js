// Sunny, a little coast-path explorer. Each joint carries one colored mesh.
export function makeTraveler(T,variant=0) {
  const {sin,cos,PI,max,min,acos,atan2,hypot,sqrt} = Math;
  const root=new T.Group();
  root.name='Sunny';
  const lit=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const gleam=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const joint=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  };
  function batch(parent,name,mat=lit) {
    const points=[],norm=[],colors=[];
    const tmp=new T.Vector3();
    function put(geo,color,pos,scale=[1,1,1],rotation=[0,0,0],faceting=.36){
      const q=rotation.isQuaternion ? rotation : new T.Quaternion().setFromEuler(new T.Euler(...rotation));
      const m=new T.Matrix4().compose(new T.Vector3(...pos),q,new T.Vector3(...scale));
      geo.applyMatrix4(m);
      const c=new T.Color(color);
      const p=geo.attributes.position,n=geo.attributes.normal,I=geo.index?.array;
      const A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
      for(let j=0;j<(I?I.length:p.count);j+=3){
        const a=I?I[j]:j,b=I?I[j+1]:j+1,d=I?I[j+2]:j+2;
        A.fromBufferAttribute(p,a);B.fromBufferAttribute(p,b);C.fromBufferAttribute(p,d);
        B.sub(A).cross(C.sub(A)).normalize();
        for(const k of [a,b,d]){
          tmp.fromBufferAttribute(p,k);points.push(tmp.x,tmp.y,tmp.z);
          tmp.fromBufferAttribute(n,k).lerp(B,faceting).normalize();
          norm.push(tmp.x,tmp.y,tmp.z);
          colors.push(c.r,c.g,c.b);
        }
      }
      geo.dispose();
    }
    function ball(c,pos,r,rot=[0,0,0],seg=10,h=6) {
      put(new T.SphereGeometry(1,seg,h),c,pos,r,rot);
    }
    function box(c,pos,s,rot=[0,0,0]){
      put(new T.BoxGeometry(...s),c,pos,[1,1,1],rot);
    }
    function drum(c,pos,top,bot,height,depth=1,rot=[0,0,0],seg=12){
      put(new T.CylinderGeometry(top,bot,height,seg),c,pos,[1,1,depth],rot);
    }
    function line(c,p,q,r=.009,end=r,count=7) {
      const a=new T.Vector3(...p),b=new T.Vector3(...q);
      const v=b.clone().sub(a);
      put(new T.CylinderGeometry(end,r,v.length(),count),c,a.lerp(b,.5).toArray(),[1,1,1],
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    }
    // A straight-sided pouch with clipped corners, rolled seams and a flat badge area.
    function pouch(c,pos,w,h,d,r=.04,edge=.012){
      const sh=new T.Shape();
      const a=w/2-edge,b=h/2-edge;
      sh.moveTo(-a+r,-b);sh.lineTo(a-r,-b);sh.lineTo(a,-b+r);sh.lineTo(a,b-r);
      sh.lineTo(a-r,b);sh.lineTo(-a+r,b);sh.lineTo(-a,b-r);sh.lineTo(-a,-b+r);sh.closePath();
      const geo=new T.ExtrudeGeometry(sh,{depth:d-2*edge,bevelSegments:1,bevelSize:edge,bevelThickness:edge});
      put(geo,c,[pos[0],pos[1],pos[2]-d*.5+edge]);
    }
    function finish() {
      const g=new T.BufferGeometry();
      for(const [k,a] of [['position',points],['normal',norm],['color',colors]])
        g.setAttribute(k,new T.Float32BufferAttribute(a,3));
      const mesh=new T.Mesh(g,mat);mesh.name=name;parent.add(mesh);return mesh;
    }
    return {put,ball,box,line,pouch,drum,finish};
  }
  const navy=0x213458,blue=0x344c75,ink=0x211e31, cream=0xfff6da,
    teal=[0x12b4aa,0xcb4759,0x485ebf,0xdb832f][variant],shaded=[0x08707a,0x86273f,0x2f398f,0xaf4b19][variant],mint=[0x69e3cc,0xff8d8d,0xb9cafa,0xffdd77][variant], gold=[0xffce28,0xfff4ed,0xa4ed8e,0x93d8fa][variant],amber=[0xf69c0e,0xff9799,0x72b76c,0x547bc7][variant],
    cherry=0xf6422a,red=0xc22527,burgundy=0x8f2333,straps=0x6c3940,leather=0xb55a31,
    hair=[0x492332,0x702935,0x3b302e,0x141d42][variant],lock=0x602f32,skin=[0xfbb779,0xeeac72,0x9e604e,0xffbe7b][variant],peach=0xffc78a;
  const pelvis=joint(root,0,.615,0), chest=joint(pelvis,0,.03,0);
  const neck=joint(chest,0,.441,0);
  const trousers=batch(pelvis,'Shorts');
  trousers.ball(navy,[0,.035,0],[.223,.127,.153]);
  trousers.finish();
  const jacket=batch(chest,'Sunshine windbreaker');
  jacket.drum(amber,[0,.021,0],.233,.216,.061,.739);
  jacket.drum(gold,[0,.205,0],.202,.247,.337,.749);
  jacket.ball(gold,[0,.342,0],[.228,.09,.156]);
  jacket.drum(skin,[0,.429,0],.097,.081,.107,.85);
  jacket.drum(amber,[0,.388,0],.168,.148,.076,.91);
  jacket.drum(gold,[0,.415,0],.17,.17,.032,.91);
  jacket.line(amber,[0,.01,.181],[0,.379,.149],.016);
  jacket.line(cream,[0,.018,.19],[0,.395,.157],.009);
  jacket.box(navy,[0,.364,.17],[.034,.043,.019]);
  for (const s of [-1,1]) {
    jacket.line(amber,[s*.077,.067,.174],[s*.149,.149,.132],.013);
    jacket.ball(cherry,[s*.160,.352,-.008],[.066,.071,.188],[0,0,s*.15]);
    jacket.line(straps,[s*.197,.062,.088],[s*.146,.363,.124],.03,.034);
    jacket.line(cherry,[s*.191,.144,.104],[s*.145,.371,.143],.029,.031);
    jacket.box(navy,[s*.174,.206,.15],[.072,.051,.033],[0,s*.48,s*.15]);
    jacket.box(cream,[s*.176,.208,.168],[.046,.013,.007],[0,s*.48,s*.15]);
  }
  // Soft folded collar sits above the backpack.
  jacket.ball(amber,[0,.391,-.117],[.22,.077,.141]);
  jacket.finish();
  const pack=joint(chest,0,.373,-.163), kit=batch(pack,'Vermilion trail pack');
  kit.pouch(burgundy,[0,-.175,-.073],.424,.422,.184,.059,.022);
  kit.pouch(cherry,[0,-.157,-.106],.437,.396,.198,.058,.022);
  kit.pouch(0xe33323,[0,-.227,-.206],.338,.206,.067,.034,.009);
  kit.pouch(red,[0,-.051,-.196],.445,.187,.075,.035,.012);
  kit.pouch(0xff5936,[0,-.038,-.202],.441,.178,.079,.036,.013);
  kit.pouch(0xff8c4e,[0,-.034,-.244],.385,.136,.012,.018,.003);
  kit.pouch(cherry,[0,-.029,-.251],.371,.129,.01,.017,.002);
  kit.line(straps,[-.073,.036,-.093],[-.06,.094,-.089],.016);
  kit.line(straps,[.073,.036,-.093],[.06,.094,-.089],.016);
  kit.line(leather,[-.061,.094,-.089],[.061,.094,-.089],.016);
  kit.pouch(straps,[0,-.111,-.259],.076,.191,.023,.01,.004);
  kit.pouch(leather,[0,-.112,-.269],.052,.17,.016,.007,.003);
  kit.pouch(gold,[0,-.124,-.279],.099,.079,.024,.009,.005);
  kit.box(0x8d4526,[0,-.124,-.293],[.064,.041,.006]);
  kit.box(cream,[0,-.119,-.297],[.018,.028,.005]);
  kit.pouch(0xff6742,[0,-.264,-.239],.295,.106,.03,.015,.004);
  kit.box(cream,[0,-.262,-.259],[.118,.039,.009]);
  kit.box(mint,[0,-.262,-.265],[.091,.014,.006]);
  for(const s of [-1,1]) {
    kit.pouch(red,[s*.22,-.234,-.091],.09,.16,.123,.017,.009);
    kit.box(cherry,[s*.218,-.188,-.092],[.098,.038,.138]);
    kit.box(amber,[s*.176,-.169,-.194],[.024,.041,.025]);
    for(let n=0;n<4;n++) kit.box(0xffb263,[s*(.061+n*.031),-.079,-.258],[.017,.006,.004]);
  }
  kit.finish();
  const face=batch(neck,'Face and hair');
  face.ball(hair,[0,.33,-.057],[.345,.326,.316],[],20,12);
  face.ball(peach,[0,.299,.032],[.327,.294,.292],[],20,14);
  for(const s of [-1,1]){
    face.ball(skin,[s*.318,.259,.035],[.055,.07,.049]);
    face.ball(0xf38858,[s*.341,.257,.064],[.024,.039,.019]);
    face.ball(lock,[s*.291,.353,.11],[.048,.141,.077],[.063,s*.54,-.077*s]);
    face.ball(0xff9568,[s*.219,.222,.244],[.053,.028,.013],[.2,s*.721,0]);
    face.line(hair,[s*.082,.402,.307],[s*.174,.408,.264],.014,.009);
    for(let i=0;i<3;i++) {
      const a=(.32+i*.422)*s;
      face.line(i%2?lock:hair,[.27*sin(a),.303,-.058-.264*cos(a)],
        [.354*sin(a),.061+.016*i,-.042-.282*cos(a)],.1,.009,8);
    }
    face.line(hair,[s*.294,.263,-.061],[s*.41,.165,-.078],.078,.006);
  }
  for(let j=-2;j<=2;j++){
    const a=j*.344;
    face.line(j%2?lock:hair,[.295*sin(a),.505,.017+.244*cos(a)],
      [.335*sin(a)-.034,.396+(j%2?.024:.053),.052+.271*cos(a)],.078,.005);
  }
  face.ball(0xffb47a,[0,.242,.318],[.021,.014,.013]);
  face.line(0x803a36,[-.048,.191,.304],[0,.176,.304],.008,.008);
  face.line(0x803a36,[0,.176,.304],[.048,.191,.304],.008,.008);
  face.finish();
  const eyes=[];
  for(const s of [-1,1]) {
    const socket=joint(neck,s*.134,.303,.299);socket.rotation.y=s*.39;
    const lid=joint(socket);eyes.push(lid);
    const eye=batch(lid,'Hazel eye',gleam);
    eye.ball(ink,[0,0,0],[.049,.073,.018],[],12,8);
    eye.ball(0xa05029,[0,-.04,.012],[.034,.024,.006]);
    eye.ball(0xffffff,[-.014,.033,.018],[.016,.018,.003]);
    eye.ball(cream,[.014,-.024,.019],[.008,.009,.003]);
    eye.finish();
  }
  // Oversized split-panel trail cap. Twin wings are hand cut from cream felt.
  const hat=joint(neck,0,.471,-.009);hat.rotation.x=-.056;
  const cap=batch(hat,'Mint wing cap');
  cap.drum(shaded,[0,-.009,0],.37,.366,.062,.981,[],24);
  cap.put(new T.SphereGeometry(1,24,8,0,PI*2,0,PI/2),teal,[0,.012,0],[.375,.254,.367]);
  cap.ball(shaded,[0,.268,0],[.052,.02,.052]);
  cap.ball(mint,[0,.277,0],[.043,.014,.043]);
  cap.ball(shaded,[0,-.028,.298],[.343,.032,.24],[.09,0,0],20,6);
  cap.ball(teal,[0,-.014,.299],[.34,.029,.241],[.09,0,0],20,6);
  cap.pouch(shaded,[0,-.004,-.356],.216,.084,.028,.015,.006);
  cap.box(gold,[0,-.005,-.376],[.067,.047,.017]);
  for(const s of [-1,1]){
    let prev;
    for(let k=0;k<=9;k++){
      const a=k/9*PI*.5;
      const p=[s*.244*sin(a),.012+.255*cos(a),-.282*sin(a)];
      if(prev)cap.line(mint,prev,p,.007);
      prev=p;
    }
    cap.ball(cream,[s*.362,.069,.011],[.014,.029,.029]);
    cap.ball(shaded,[s*.373,.069,.011],[.008,.016,.016]);
    cap.line(cream,[s*.223,.005,-.291],[s*.129,.006,-.346],.012);
  }
  const badge=joint(hat,0,.093,.348);badge.rotation.x=-.468;
  const emblem=batch(badge,'Wind crest');
  for(const s of [-1,1]){
    const shape=new T.Shape();
    const outline=[[.004,-.041],[.058,-.037],[.099,-.009],[.062,-.005],[.116,.015],[.14,.053],[.046,.042],[.012,.012]];
    outline.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](x*s,y));shape.closePath();
    emblem.put(new T.ExtrudeGeometry(shape,{depth:.009,bevelEnabled:false}),cream,[0,0,.008]);
  }
  emblem.box(gold,[0,-.01,.021],[.049,.049,.012],[0,0,PI/4]);
  emblem.finish();cap.finish();
  const limbs=[];
  for(const s of [-1,1]){
    const shoulder=joint(chest,s*.221,.33,0),elbow=joint(shoulder,0,-.157,0);
    const sleeve=batch(shoulder,'Jacket sleeve');
    sleeve.ball(gold,[0,0,0],[.085,.086,.094]);
    sleeve.drum(gold,[0,-.078,0],.085,.072,.159,1.04);
    sleeve.drum(cream,[0,-.076,0],.082,.08,.029,1.04);
    sleeve.drum(amber,[0,-.101,0],.079,.078,.016,1.04);
    sleeve.finish();
    const fore=batch(elbow,'Cuff and hand');
    fore.ball(gold,[0,0,0],[.073,.077,.079]);
    fore.drum(gold,[0,-.058,0],.076,.064,.124);
    fore.drum(amber,[0,-.123,0],.067,.064,.039);
    fore.drum(teal,[0,-.146,0],.064,.064,.017);
    fore.ball(peach,[0,-.199,.005],[.066,.079,.068]);
    fore.ball(skin,[-s*.043,-.186,.051],[.034,.037,.038]);
    fore.finish();
    const hip=joint(pelvis,.116*s,0,0), knee=joint(hip,0,-.25,0), ankle=joint(knee,0,-.25,0);
    const thigh=batch(hip,'Hiking shorts');
    thigh.drum(skin,[0,-.185,0],.075,.064,.132);
    thigh.drum(navy,[0,-.069,0],.109,.116,.194,1.18);
    thigh.drum(blue,[0,-.154,0],.119,.12,.034,1.18);
    thigh.box(teal,[s*.11,-.083,0],[.01,.105,.032]);
    thigh.ball(skin,[0,-.248,0],[.066,.065,.066]);thigh.finish();
    const calf=batch(knee,'Striped socks');
    calf.drum(skin,[0,-.074,0],.067,.06,.154);
    calf.drum(cream,[0,-.171,0],.068,.059,.17);
    calf.drum(cream,[0,-.088,0],.075,.073,.034);
    calf.drum(cherry,[0,-.117,0],.071,.071,.019);
    calf.drum(teal,[0,-.146,0],.067,.067,.013);calf.finish();
    const shoe=batch(ankle,'Trail runners');
    shoe.drum(navy,[0,-.112,.04],.101,.098,.032,1.69);
    shoe.drum(cream,[0,-.085,.04],.104,.104,.036,1.69);
    shoe.ball(cherry,[0,-.046,.042],[.105,.076,.169]);
    shoe.drum(red,[0,-.014,-.023],.091,.095,.072,1.074);
    shoe.drum(navy,[0,.02,-.022],.088,.094,.029,1.064);
    shoe.box(gold,[0,.008,-.122],[.063,.063,.015]);
    shoe.ball(cream,[0,-.048,.157],[.084,.041,.063]);
    for(let i=0;i<2;i++) shoe.line(cream,[-.061,.021-i*.014,.071+i*.038],[.061,.021-i*.014,.071+i*.038],.011);
    shoe.finish();
    limbs.push({s,hip,knee,ankle,shoulder,elbow});
  }
  let prev=0, phase=0;
  root.userData.animate=(timeSeconds,strength=0)=>{
    const t=timeSeconds, v=max(0,min(1,strength));
    const dt=max(0,t-prev);prev=t;
    phase=(phase+dt*(6.95+4.25*v))%(2*PI);
    const step=sin(phase), sweep=cos(phase), breathe=sin(3.21*t)*(1-v);
    const bob=sweep*sweep*v;
    pelvis.position.y=.617+.006*breathe+(.042*bob-.037*v);
    pelvis.position.x=.024*sweep*v;
    chest.rotation.set(.035+.126*v+.012*breathe,.183*v*step,.036*v*sweep+.013*breathe);
    neck.rotation.set(-.035-.111*v+.018*sin(2.9*t),-.133*step*v+.117*(1-v)*sin(.98*t),-.035*v*sweep+.028*(1-v)*sin(1.6*t));
    pack.rotation.x=.035+.092*step*step*v+.009*breathe;
    const blink=t%5.7;
    const open=.067+.933*min(1,(min(Math.abs(blink-1.66),Math.abs(blink-4.98))/.086)**2);
    for(const eye of eyes)eye.scale.y=open;
    for(const {s,hip,knee,ankle,shoulder,elbow} of limbs) {
      const gait=s*step, lift=max(0,-s*sweep)**1.42;
      const forward=-.188*gait*v;
      const rise=.162*lift*v;
      const drop=pelvis.position.y-.128-rise;
      const bend=acos(min(.999,hypot(drop,forward)*2));
      hip.rotation.x=-atan2(forward,drop)-bend;
      knee.rotation.x=bend*2;
      ankle.rotation.x=-hip.rotation.x-knee.rotation.x+lift*v*(.414*gait+.13);
      ankle.rotation.y=s*.066*(1-v);
      shoulder.rotation.set(-.619*gait*v+.101*v+.018*breathe,0,s*(.208+.077*v+.018*breathe));
      elbow.rotation.x=-.115-.498*v-.067*s*sweep*v;
    }
  };
  root.userData.animate(0);
  return root;
}
