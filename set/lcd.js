import * as T from './vendor/three.module.min.js';

// Draw a small, discrete color buffer before the panel pass. The world,
// rotating foil, transparent effects and prize close-ups share the same cells.
export function makeDisplay(renderer){
 const target=new T.WebGLRenderTarget(1,1,{
   minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false,
   depthBuffer:true,samples:0
 });
 const uniforms={image:{value:target.texture},cells:{value:new T.Vector2()},screenSize:{value:new T.Vector2()}};
 const panel=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,
  vertexShader:`void main(){gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
    uniform sampler2D image;
    uniform vec2 cells,screenSize;
    float threshold(vec2 p) {
      vec2 bit=mod(p,2.);
      return 2.*bit.x+3.*bit.y-4.*bit.x*bit.y;
    }
    void main(){
      vec2 at=gl_FragCoord.xy*cells/screenSize;
      vec2 pixel=floor(at);
      vec4 sampleColor=texture2D(image,(pixel+.5)/cells);
      if(sampleColor.a<=0.){gl_FragColor=vec4(0.);return;}
      vec3 c=sRGBTransferOETF(vec4(sampleColor.rgb/max(.001,sampleColor.a),1.)).rgb;
      // Tinted darks and warm paper whites, with four-by-four ordered dithering.
      float l=dot(c,vec3(.24,.62,.14));
      c=mix(vec3(l),c,1.065);
      c=clamp((c-.5)*1.085+.5,0.,1.);
      c=mix(vec3(.075,.086,.18),vec3(1.,.985,.899),c);
      c.b+=.04*c.b*(1.-c.r); c.g+=.015;
      float noise=(threshold(pixel)*4.+threshold(floor(pixel*.5))+.5)/16.-.5;
      vec3 levels=vec3(14.,16.,13.);
      c=floor(c*levels+.5+noise*.78)/levels;
      // Thin gaps at actual panel boundaries. Keep single-pixel screens clear.
      vec2 ratio=screenSize/cells;
      vec2 line=(1.-smoothstep(vec2(.0),vec2(.92),fract(at)*ratio))*smoothstep(vec2(1.2),vec2(2.6),ratio);
      c*=1.027-.11*line.y-.076*line.x;
      gl_FragColor=vec4(clamp(c,0.,1.)*sampleColor.a,sampleColor.a);
    }`
 }));
 panel.frustumCulled=false;
 const screen=new T.Scene(),camera=new T.Camera();screen.add(panel);
 return {
  target,
  resize(w,h){
    // Use whole physical pixels per cell whenever possible, even on Retina.
    const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(1880000/(w*h)));
    const cell=Math.max(2,Math.round(Math.max(w/565,h/438,1.8)*dpr));
    const nx=Math.max(1,Math.round(w*dpr/cell)),ny=Math.max(1,Math.round(h*dpr/cell));
    target.setSize(nx,ny);
    renderer.setSize(nx*cell,ny*cell,false);
    uniforms.cells.value.set(nx,ny);uniforms.screenSize.value.set(nx*cell,ny*cell);
  },
  render(scene,camera3d){
    renderer.setRenderTarget(target);renderer.render(scene,camera3d);
    renderer.setRenderTarget(null);renderer.render(screen,camera);
  }
 }
}
