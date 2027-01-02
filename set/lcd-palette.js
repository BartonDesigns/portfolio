// Twelve neutral inks. The thresholds separate the tile, foliage and foil
// shades while reserving solid black for outlines and white for highlights.
// Each material picks its ink after fog, before alpha compositing.
const palette = `
if (lcdEnabled) {
  float tone = dot(gl_FragColor.rgb, vec3(0.36, 0.52, 0.12)) * 255.0;
  vec4 ink = step(vec4(47., 61., 80., 97.), vec4(tone));
  ink += step(vec4(121., 145., 165., 189.), vec4(tone));
  ink.xyz += step(vec3(210., 228., 241.), vec3(tone));
  gl_FragColor.rgb = vec3(dot(ink, vec4(1.0 / 11.0)));
}`;

export function createLCDPalette(scene) {
  const enabled = {value: false};
  const sky = scene.background.clone();
  function bind(shader) {
    shader.uniforms.lcdEnabled = enabled;
    shader.fragmentShader = 'uniform bool lcdEnabled;\n' +
      shader.fragmentShader.replace('#include <fog_fragment>', '$&\n' + palette);
  }
  // Bind once when a group is built. Changing the uniform also updates
  // cached materials and animated texture frames across both renderers.
  function attach(root) {
    root.traverse(({material}) => {
      if (material) material.onBeforeCompile = bind;
    });
    return root;
  }
  function setLCD(on) {
    enabled.value = Boolean(on);
    if (enabled.value) scene.background.setHex(0x5d5d5d); // Upper sky ink, 4/11.
    else scene.background.copy(sky);
  }
  return {attach, setLCD};
}
