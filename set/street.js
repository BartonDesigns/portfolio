// Small village fixtures. All coordinates are in world units, +Y up and +Z front.
function parts(T) {
  const group=new T.Group(), paints=new Map();
  const yAxis=new T.Vector3(0,1,0);
  function add(geometry,paint,x,y,z) {
    if (!paints.has(paint)) paints.set(paint,new T.MeshLambertMaterial({color:paint}));
    const m=new T.Mesh(geometry,paints.get(paint));
    m.position.set(x,y,z); group.add(m);
    return m;
  }
  function box(c,x,y,z,w,h,d,tilt=0) {
    const o=add(new T.BoxGeometry(w,h,d),c,x,y,z); o.rotation.z=tilt; return o;
  }
  function lathe(c,x,y,z,top,base,h,n=12) {
    const o=add(new T.CylinderGeometry(top,base,h,n),c,x,y,z);
    o.rotation.y=Math.PI/n;
    return o;
  }
  function tube(c,a,b,r,n=6) {
    const v=new T.Vector3(...a),u=new T.Vector3(...b),d=u.clone().sub(v);
    const mid=u.lerp(v,.5),o=lathe(c,mid.x,mid.y,mid.z,r,r,d.length(),n);
    o.quaternion.setFromUnitVectors(yAxis,d.normalize());
    return o;
  }
  function hoop(c,x,y,z,r,thickness,n=18) {
    return add(new T.TorusGeometry(r,thickness,5,n),c,x,y,z);
  }
  return {group,box,lathe,tube,hoop};
}

export function makeSign(T) {
  const {group,box,lathe}=parts(T);
  const timber=0x87502c, shade=0x613622, warm=0xb9703b, knot=0x7f4025;
  box(timber,0,.93,0,.209,1.86,.185);
  box(shade,0,.091,0,.252,.182,.222);
  box(warm,-.062,.47,.096,.021,.42,.011,-.017);
  box(shade,.044,.607,.095,.022,.247,.009,.021);
  for(const dir of [-1,1]) {
    box(timber,dir*.242,.669,0,.087,.501,.143,-dir*.775);
    box(shade,dir*.242,.604,0,.068,.447,.115,-dir*.775);
  }
  box(timber,0,1.393,0,1.637,1.049,.21);
  box(warm,0,.898,0,1.739,.13,.264);
  box(shade,0,.826,0,1.645,.044,.219);
  box(shade,0,1.901,0,1.761,.136,.299);
  box(warm,0,1.974,0,1.819,.067,.338);
  box(0xcd8b4a,0,2.012,0,1.674,.023,.273);
  for(const d of [-1,1]){
    box(0xa65b30,.761*d,1.398,0,.113,.902,.256);
    // A wooden picture board with the same painted scenery on the reverse.
    box(0xffe5ac,0,1.393,d*.11,1.421,.89,.022);
    const colors={
      b:0xecaf3b,s:0xffbb26,l:0xffcf2b,g:0x27734f,h:0x409954,
      d:0x155c50,f:0x63b54f,t:0x915732,p:0x9bc955
    };
    const pixels=[
      '.....................',
      '......g.........ll...',
      '.....hgg.......llls..',
      '....fhggd......lsss..',
      '.....hgg....g...ss...',
      '....fhggd..hgg.......',
      '...ffhggddfhggd......',
      '....fhggd..hgg.......',
      '...ffhggddfhggd......',
      '..fffhggdfhhggdd.....',
      '.....ttt...tt........',
      '.ppffhhhffhhhhfppppp.'
    ];
    const pitch=.065;
    pixels.forEach((row,j)=>{
      for(let i=0;i<row.length;){
        let stop=i+1;while(stop<row.length&&row[stop]===row[i]) stop++;
        if(row[i]!=='.')box(colors[row[i]],d*((i+stop)*.5-10.5)*pitch,1.39+(5.5-j)*pitch,d*.125,(stop-i)*pitch,pitch,.012);
        i=stop;
      }
    });
    for(const x of [-.758,.758]){
      for(const y of [1.023,1.787]){
        const bolt=lathe(0x4b4341,x,y,.131*d,.026,.026,.013,6);
        bolt.rotation.x=Math.PI/2;
      }
    }
    box(knot,-.347,.897,.133*d,.377,.017,.007,.035);
    box(0xda9753,.381,.923,.133*d,.417,.013,.008,-.015);
    box(0xc77d43,-.758,1.35,.129*d,.025,.377,.006,-.018);
    box(0x74432b,.772,1.492,.129*d,.023,.351,.006,.018);
  }
  return group;
}

export function makeLamp(T) {
  const {group,lathe,tube}=parts(T);
  const iron=0x293746,shadow=0x17263a,lead=0x435362,brass=0xc18742;
  // Fluted cast-iron standard with stepped stone footing, brass bands and finial.
  const tiers=[
    [.00,.11,.218,.237,0x858381,8],[.11,.165,.18,.209,0xbeb19c,8],
    [.165,.23,.15,.154,shadow],[.23,.282,.117,.158,lead],
    [.282,.552,.099,.117,iron],[.552,.607,.121,.115,lead],
    [.607,.637,.104,.12,brass],[.637,.724,.065,.105,iron],
    [.724,2.098,.049,.069,iron],[2.098,2.132,.081,.082,lead],
    [2.132,2.166,.073,.076,brass],[2.166,2.225,.075,.053,iron],
    [2.225,2.262,.112,.076,shadow],[2.262,2.37,.248,.105,iron,6],
    [2.37,2.406,.249,.251,lead,6],[2.406,2.431,.214,.201,brass,6],
    [2.431,2.886,.257,.193,0xffedaa,6],
    [2.886,2.916,.292,.287,iron,6],[2.916,2.944,.339,.335,shadow,6],
    [2.944,3.082,.105,.338,lead,6],[3.082,3.118,.072,.11,iron,6],
    [3.118,3.148,.053,.061,brass,8],[3.148,3.205,.064,.035,iron,8],
    [3.205,3.26,.001,.064,lead,8]
  ];
  for(const [bottom,top,r1,r2,c,n=10] of tiers)lathe(c,0,(top+bottom)/2,0,r1,r2,top-bottom,n);
  for(let i=0;i<6;i++){
    const a=(i+.5)*Math.PI/3, x=Math.sin(a),z=Math.cos(a);
    const at=(r,y)=>[r*x,y,r*z];
    tube(iron,at(.202,2.421),at(.27,2.9),.019);
    tube(lead,at(.335,2.949),at(.084,3.092),.011,5);
    tube(0x6c522f,at(.214,2.526),at(.26,2.759),.007,4);
    tube(lead,at(.119,.276),at(.101,.554),.012,5);
  }
  return group;
}

export function makePost(T) {
  const {group,lathe,box}=parts(T);
  const red=0xe53525, cherry=0xb11e23, lit=0xff5432,dark=0x642333;
  const partsList=[
    [0,.064,.221,.252,0x827e79],[.064,.111,.176,.195,0x394352],
    [.111,.406,.092,.111,0x263447],[.406,.468,.245,.115,dark],
    [.468,.522,.268,.264,cherry],[.522,.976,.246,.246,red],
    [.976,1.15,.26,.246,red],[1.15,1.172,.281,.263,dark],
    [1.172,1.226,.299,.302,cherry],[1.226,1.253,.261,.298,lit],
    [1.253,1.306,.143,.261,red],[1.306,1.321,.072,.143,lit],
    [1.321,1.349,.043,.06,cherry]
  ];
  for(const [lo,hi,r1,r2,c] of partsList)lathe(c,0,(hi+lo)/2,0,r1,r2,hi-lo,14);
  box(cherry,0,1.069,.239,.399,.167,.111);
  box(dark,0,1.069,.298,.33,.105,.013);
  box(0x242332,0,1.065,.307,.307,.067,.009);
  box(lit,0,1.166,.271,.421,.042,.174);
  box(cherry,0,.747,.215,.305,.412,.065);
  box(red,0,.75,.247,.272,.38,.013);
  box(0xfff8d7,0,.837,.258,.215,.135,.01);
  for(const s of [-1,1]){
    box(cherry,.051*s,.865,.265,.135,.017,.01,s*.58);
    box(cherry,.065*s,.796,.264,.091,.011,.008,-s*.56);
  }
  box(dark,0,.672,.262,.187,.074,.012);
  box(0xffddb1,0,.672,.269,.171,.054,.008);
  box(0x593345,-.022,.676,.275,.091,.013,.004);
  box(0xb29677,.105,.599,.257,.032,.03,.018);
  for(const y of [.626,.887])lathe(dark,-.152,y,.241,.016,.016,.06,6);
  return group;
}

export function makeBike(T) {
  const {group,lathe,box,tube,hoop}=parts(T);
  const tire=0x273043,rim=0xffe9b3,steel=0xa0b5ba,spoke=0xb0c7c5,
        seat=0x823f28, dark=0x323546, frame=0x13ad99, fleck=0x006b68;
  // Two wheels, tan sidewalls, fine steel spokes and shiny hubs.
  const rear=-.522,front=.522;
  for(const x of [rear,front]){
    hoop(tire,x,.33,0,.303,.027,24);
    hoop(rim,x,.33,0,.281,.014,24);
    hoop(steel,x,.33,0,.266,.008,24);
    tube(steel,[x,.33,-.073],[x,.33,.073],.033,8);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      tube(spoke,[x,.33,i%2?.023:-.023],[x+.267*Math.sin(a),.33+.267*Math.cos(a),0],.0038,4);
    }
    for(const s of [-1,1])tube(dark,[x,.33,.07*s],[x,.33,.08*s],.021,6);
  }
  const bottom=[-.047,.299,0], saddle=[-.181,.737,0], top=[.332,.773,0], head=[.374,.656,0];
  tube(frame,bottom,saddle,.029);
  tube(frame,head,bottom,.033);
  tube(frame,top,saddle,.025);
  tube(frame,head,top,.035);
  tube(fleck,top,[.321,.804,0],.038);
  tube(0xfdf4c9,[.236,.764,.001],[.179,.76,.001],.026);
  tube(0xfdf4c9,[.12,.441,0],[.218,.524,0],.035);
  for(const s of [-1,1]){
    tube(frame,[rear,.33,.056*s],bottom,.016);
    tube(frame,[rear,.33,.056*s],saddle,.016);
    tube(fleck,[front,.33,.057*s],[.408,.547,.057*s],.019);
    tube(frame,[.408,.547,.057*s],[.374,.667,.03*s],.021);
  }
  // Crank, pedals, chain and sprockets.
  hoop(dark,bottom[0],bottom[1],.083,.087,.011,14);
  hoop(dark,rear,.33,.083,.048,.009,10);
  for(const s of [-1,1]){
    tube(dark,[rear,.33+.048*s,.083],[bottom[0],bottom[1]+.087*s,.083],.008,4);
    tube(steel,[bottom[0],bottom[1],.103*s],[bottom[0]+.111*s,bottom[1]-.096*s,.103*s],.013);
    box(dark,bottom[0]+.111*s,bottom[1]-.096*s,.139*s,.083,.024,.101);
    box(0xffb044,bottom[0]+.111*s,bottom[1]-.095*s,.191*s,.052,.011,.005);
  }
  tube(steel,[bottom[0],bottom[1],-.11],[bottom[0],bottom[1],.11],.032);
  tube(steel,saddle,[-.226,.888,0],.019);
  tube(dark,[-.199,.778,0],[-.182,.737,0],.031);
  box(dark,-.208,.883,0,.222,.037,.092);
  box(seat,-.257,.909,0,.143,.053,.153);
  box(seat,-.135,.9,0,.116,.038,.072,-.04);
  box(0xe43820,-.334,.889,0,.022,.048,.089);
  // Upright city handlebars and bell.
  tube(steel,top,[.25,1.009,0],.019);
  tube(steel,[.25,1.009,0],[.309,1.048,0],.017);
  tube(steel,[.309,1.048,-.139],[.309,1.048,.139],.016);
  for(const s of [-1,1]){
    tube(steel,[.309,1.048,s*.139],[.251,1.121,.197*s],.015);
    tube(seat,[.254,1.121,s*.197],[.117,1.125,.207*s],.023);
    tube(dark,[.22,1.087,s*.199],[.134,1.074,s*.201],.008);
  }
  lathe(0xffbb34,.306,1.085,.118,.027,.042,.033,8);
  // Warm willow shopping basket above the front tire.
  for(const s of [-1,1]){
    tube(steel,[front,.33,s*.059],[.561,.752,s*.115],.009,5);
    tube(steel,[.386,.688,s*.033],[.492,.757,s*.122],.009,5);
  }
  box(0x955f37,.561,.765,0,.302,.035,.262);
  for(let i=0;i<5;i++){
    const w=.285+i*.021,d=.249+i*.015, y=.787+.049*i;
    box(i%2?0xd6914a:0xe8ad57,.561,y,0,w,.052,d);
  }
  for(const s of [-1,1]){
    for(let i=-2;i<=2;i++)tube(0xbd7634,[.561+.066*i,.771,s*.127],[.561+.085*i,1.005,s*.158],.01,4);
    for(let i=-1;i<=1;i++)tube(0xba753b,[.561+s*.144,.771,.103*i],[.561+s*.188,1.005,.13*i],.01,4);
    box(0x995d27,.561,1.004,s*.157,.404,.033,.03);
    box(0x995d27,.561+s*.187,1.004,0,.031,.033,.308);
  }
  box(0x774421,.561,.995,0,.352,.008,.28);
  // Kickstand and foot.
  tube(dark,[-.197,.315,.024],[-.349,.018,.184],.015);
  box(dark,-.353,.014,.191,.063,.028,.045);
  return group;
}
