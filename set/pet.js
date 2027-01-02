// Pipkin, the little citrus fledgling. The root stays free for the world's transform.
export function makePet(T) {
  const root = new T.Group();
  root.name = 'Pipkin';
  const {sin, cos, PI, pow, max, abs} = Math;
  const tau = 2 * PI;
  const tint = hex => new T.Color(hex);
  const lerp = (a, b, t) => a.clone().lerp(b, t);
  const shell = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide});
  const eyes = new T.MeshBasicMaterial({vertexColors:true});
  const group = (parent, x=0, y=0, z=0) => {
    const g = new T.Group();
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  };
  const body = group(root, 0, .095);
  // All rigid shapes on a moving part share one batch. Use a little of each
  // face normal so the curved surfaces read as carved solids in bright sun.
  function batch(parent, name, mat=shell) {
    const xyz=[], rgb=[], nrm=[];
    function grid(cols,rows,point,paint,flat=.53) {
      const pts=[], pigment=[], idx=[], smooth=[];
      for(let j=0; j<=rows; ++j) for(let i=0; i<=cols; ++i){
        const u=i/cols,v=j/rows;
        const p=point(u,v);
        pts.push(new T.Vector3(...p));
        pigment.push(paint(u,v));
        smooth.push(new T.Vector3());
      }
      const tri = (a,b,c) => {
        const normal=new T.Vector3().subVectors(pts[b],pts[a])
          .cross(new T.Vector3().subVectors(pts[c],pts[a]));
        if(normal.lengthSq()<1e-18) return;
        for(const k of [a,b,c]) smooth[k].add(normal);
        idx.push([a,b,c,normal.normalize()]);
      };
      for(let j=0; j<rows; ++j)for(let i=0; i<cols; ++i){
        const a=j*(cols+1)+i,b=a+cols+1;
        tri(a,a+1,b); tri(a+1,b+1,b);
      }
      for(let j=0; j<=rows; ++j) {
        const a=j*(cols+1), b=a+cols;
        if(pts[a].distanceToSquared(pts[b])<1e-10) smooth[b].copy(smooth[a].add(smooth[b]));
      }
      smooth.forEach(n=>n.normalize());
      for(const [a,b,c,normal] of idx) for(const k of [a,b,c]){
        const p=pts[k], color=pigment[k], n=smooth[k].clone().lerp(normal,flat).normalize();
        xyz.push(p.x,p.y,p.z);
        rgb.push(color.r,color.g,color.b);
        nrm.push(n.x,n.y,n.z);
      }
    }
    function egg(pos, radii, base, top=base, angles=[0,0,0], cols=10, rows=6, taper=0){
      const rot = new T.Euler(...angles);
      const lo=tint(base), hi=tint(top);
      grid(cols,rows,(u,v)=>{
        const a=u*tau, y=sin((v-.5)*PI), r=cos((v-.5)*PI)*(1+taper*y);
        const p = new T.Vector3(r*sin(a)*radii[0], y*radii[1], r*cos(a)*radii[2]).applyEuler(rot);
        return [pos[0]+p.x,pos[1]+p.y,pos[2]+p.z];
      }, (_,v)=>lerp(lo,hi,v));
    }
    function finish(){
      const geo = new T.BufferGeometry();
      for(const [key,data] of [['position',xyz],['color',rgb],['normal',nrm]])
        geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
      const mesh=new T.Mesh(geo,mat);
      mesh.name=name;
      parent.add(mesh);
      return mesh;
    }
    return {egg,grid,finish};
  }
  const feet=batch(root,'Golden toes');
  const plumage=batch(body,'Citrus down');
  const wingJoints=[], lids=[];
  const coat=tint(0xff7125), crown=tint(0xffb62f);
  const vanilla=tint(0xffdb95), cream=tint(0xfff6dc);
  function surface(a,t,d=0) {
    const h=sin(t), r=pow(max(0,cos(t)),.9)*(1-.11*h);
    return [(.535*r+d)*sin(a),.54+.54*h,(.486*r+d)*cos(a)];
  }
  // The bib and the orange coat meet at a shared scalloped seam.
  function bib(a) {
    const c=max(0,cos(a*1.2));
    return -PI/2+(1.649-.075*Math.exp(-a*a*36))*pow(c,.68);
  }
  for(const isBib of [true,false]){
    plumage.grid(36,isBib?8:14,(u,v)=>{
      const a=tau*(u-.5), seam=bib(a);
      return surface(a, isBib ? -PI/2*(1-v)+seam*v : seam*(1-v)+PI/2*v);
    },(u,v)=>{
      if(isBib) return lerp(vanilla,cream,v**.6);
      const seam=bib(tau*(u-.5));
      const f=.5+.5*sin(seam*(1-v)+PI/2*v);
      return lerp(coat,crown,f**1.6);
    },.32);
  }
  for(const side of [-1,1]){
    const x=.185*side;
    feet.egg([x,.089,.087],[.13,.085,.144],0xf68f18,0xffc42c);
    for(let k=-1;k<=1;k++) feet.egg([x+.071*k,.061,.206-.025*abs(k)],[.062,.057,.104],0xff9720,0xffde41,[0,.25*k+.11*side,0],8,5);
    const pivot=group(body,...surface(side*.396,.276,.006));
    pivot.rotation.order='YXZ';
    pivot.rotation.set(-.264,.41*side,-.053*side);
    const eye=group(pivot);
    lids.push(eye);
    const glossy=batch(eye,'Shining eye',eyes);
    glossy.egg([0,0,0],[.103,.124,.052],0x54344d,0x18172d,[0,0,0],16,10);
    glossy.egg([-.026,.043,.048],[.032,.034,.010],0xfffbe7,0xffffff);
    glossy.egg([.034,-.033,.049],[.013,.014,.006],0xeafaff);
    glossy.finish();
    const cheek=surface(side*.681,-.013,.003);
    plumage.egg(cheek,[.081,.044,.021],0xff7160,0xff9a6c,[-.09,side*.72,.06*side],14,6);
    plumage.egg([cheek[0]+.008*side,cheek[1]+.012,cheek[2]+.023],[.025,.011,.006],0xffc294,0xffd693,[0,side*.73,.06*side],8,4);
    // A pair of light feathers points into the middle of the forehead.
    plumage.egg(surface(side*.18,.811,.002),[.03,.07,.015],0xffdf67,0xffcd46,[-.866,side*.161,-.44*side],10,5,-.21);
    const joint=group(body,side*.452,.621,.018);
    wingJoints.push(joint);
    const wing=batch(joint,'Folded wing');
    wing.egg([side*.065,-.114,0],[.115,.216,.179],0xf56a21,0xffaf28,[.38,0,side*.17],14,8,.18);
    for(let i=0;i<3;i++){
      wing.egg([side*(.127+.007*i),-.159-i*.024,.1-i*.082],[.042,.116,.069],0xf27524,0xffb330,[.4,0,side*.16],8,5,.16);
    }
    wing.finish();
    plumage.egg([side*.085,.388,-.503],[.109,.233,.083],0xff7c28,0xffbd37,[-.97,0,-side*.55],10,6,.2);
  }
  feet.finish();
  plumage.egg([0,.442,-.558],[.103,.254,.102],0xf97325,0xff9324,[-.87,0,0],10,6,.24);
  // The bill is made of two tapered halves with a slim dark smile.
  plumage.egg([0,.537,.523],[.103,.025,.089],0x883825,0xc76120);
  plumage.egg([0,.521,.526],[.089,.036,.081],0xff9820,0xffbf2c,[.11,0,0]);
  plumage.egg([0,.557,.523],[.116,.049,.107],0xffbe17,0xffea69,[.18,0,0],14,7);
  plumage.finish();
  const sprout=group(body,0,1.048,-.022);
  const leaves=batch(sprout,'New leaves');
  leaves.egg([0,.074,0],[.035,.109,.034],0x367a32,0x82ca3a,[0,0,.1],8,5);
  for(const side of [-1,1]){
    const l=side===1?.363:.287;
    const base=tint(0x249746), tip=tint(0xc4f942), rib=tint(0xe5fb70);
    leaves.grid(6,8,(u,v)=>{
      const w=(2*u-1)*side, r=pow(max(0,sin(PI*v)),.78);
      return [-.008+side*l*(v-w*r*.189),.113+l*(.465*v+.31*r+.251*w*r),l*((.142-.21*abs(w))*r+.213*v*side)];
    },(u,v)=>{
      let c=lerp(base,tip,.1+.53*v+(u-.5)*.44*side);
      if(u===.5)c=lerp(c,rib,.47);
      return c;
    },.8);
  }
  leaves.finish();
  root.userData.animate = time => {
    const breath=sin(time*3.1), look=sin(time*1.37), tilt=sin(time*2.2+.8);
    const chirp=max(0,cos(time*1.11))**14;
    body.scale.set(1-.012*breath,1+.019*breath+.013*chirp,1-.008*breath);
    body.rotation.set(.018*breath-.04*chirp,.09*look,.024*tilt-.036*chirp);
    const phase=((time+1.7)%7.5+7.5)%7.5;
    const d=Math.min(abs(phase-1.2),abs(phase-4.6),abs(phase-4.91));
    const open=.066+.934*Math.min(1,(d/.091)**1.6);
    for(let k=0;k<2;k++) {
      lids[k].scale.y=open;
      wingJoints[k].rotation.z=(2*k-1)*(.068+.04*tilt+chirp*(.3+.22*sin(21*time)));
    }
    sprout.rotation.set(.095*sin(3.1*time-.7),.12*tilt,.09*sin(2.2*time-.4)+.035*chirp);
  };
  root.userData.animate(0);
  return root;
}
