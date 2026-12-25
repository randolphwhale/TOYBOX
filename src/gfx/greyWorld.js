// The world without its colours while it is slowed (World.pace, the Zoom Boots); the hero, what he holds and his red tail keep theirs.
// The finished picture is turned grey where it stands, then only he is drawn again into the same depth, so whatever hides him still does.
//   const g = new GreyWorld(renderer); g.draw(scene, camera, amount 0..1, [objects that keep their colours], linear)
//     right after the scene was drawn, with the same target still set. linear: that target holds linear light (the Handheld picture)
//   greyFor(world) -> 0..1      ownColours(world) -> what of him keeps its colours
// It costs nothing at full speed: no texture is made before the first slow moment.
import * as THREE from 'three';

const LAYER = 29, LIGHTS_EVERY = 30; // a layer nothing else uses; frames between two looks for new lights
export const FULL_AT = 0.2; // the pace at which all colour is gone
export const greyFor = (world) => { const k = Math.min(1, Math.max(0, (1 - (world?.pace ?? 1)) / (1 - FULL_AT))); return k * k * (3 - 2 * k); };
export function ownColours(world) {
  const p = world?.player, m = p?.model, eyes = world?.ctx?.firstPerson, boots = m?.powerWear?.boots;
  return [m?.root, boots?.tail?.mesh, ...(boots?.kicks || []), eyes?.active ? eyes.gun : null].filter((o) => o?.parent);
}
const _size = new THREE.Vector2();
export class GreyWorld {
  constructor(renderer) { this.r = renderer; this.tex = null; this.lights = []; this.n = 0; }
  _make(w, h, linear) {
    this.tex?.dispose(); this.tex = new THREE.FramebufferTexture(w, h); this.tex.type = linear ? THREE.HalfFloatType : THREE.UnsignedByteType; this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.linear = linear;
    if (this.quad) { this.quad.material.uniforms.t.value = this.tex; return; }
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      name: 'greyWorld', uniforms: { t: { value: this.tex }, k: { value: 0 }, g: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float k, g; void main(){ vec3 c = max(texture2D(t, v).rgb, 0.); float y = pow(dot(pow(c, vec3(g)), vec3(.2126, .7152, .0722)), 1. / g); gl_FragColor = vec4(mix(c, vec3(y), k), 1.); }', // brightness as the eye weighs it
    }));
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  draw(scene, camera, amount, keep, linear = false) {
    if (!(amount > 0.004)) { this.n = 0; return; }
    const r = this.r, target = r.getRenderTarget(); if (target) _size.set(target.width, target.height); else r.getDrawingBufferSize(_size);
    if (!this.tex || this.tex.image.width !== _size.x || this.tex.image.height !== _size.y || this.linear !== linear) this._make(_size.x, _size.y, linear);
    if (this.n++ % LIGHTS_EVERY === 0) { this.lights.length = 0; scene.traverse((o) => { if (o.isLight) this.lights.push(o); }); }
    r.copyFramebufferToTexture(this.tex);
    const u = this.quad.material.uniforms; u.k.value = amount; u.g.value = linear ? 1 : 2.2;
    const was = { clear: r.autoClear, shadows: r.shadowMap.autoUpdate, need: r.shadowMap.needsUpdate, bg: scene.background, over: scene.matrixWorldAutoUpdate, mask: camera.layers.mask }, on = [];
    try {
      r.autoClear = false; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.render(this.scene, this.cam);
      const add = (o) => { on.push(o, o.layers.mask); o.layers.enable(LAYER); };
      for (const l of this.lights) add(l); for (const o of keep) o.traverseVisible((m) => { if (m.layers.mask && (m.isMesh || m.isLine || m.isPoints || m.isSprite)) add(m); }); // his lights are the world's lights
      scene.background = null; scene.matrixWorldAutoUpdate = false; camera.layers.set(LAYER); r.render(scene, camera);
    } finally {
      for (let i = 0; i < on.length; i += 2) on[i].layers.mask = on[i + 1];
      camera.layers.mask = was.mask; scene.background = was.bg; scene.matrixWorldAutoUpdate = was.over; r.autoClear = was.clear; r.shadowMap.autoUpdate = was.shadows; r.shadowMap.needsUpdate = was.need;
    }
  }
  dispose() { this.tex?.dispose(); this.quad?.geometry.dispose(); this.quad?.material.dispose(); this.tex = this.quad = null; }
}
