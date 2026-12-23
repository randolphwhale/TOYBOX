// The Bonus Star: the goal star's little cousin, a lost charm. A stubby enamel star set in a gold rim, with a loop to hang it by.
import * as K from '../kit.js';
import { puffStar, starLine } from './goal_star.js';
const { THREE } = K;
export const MID = 0.88;
const C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const lerp3 = (a, b, t) => a.map((x, i) => K.mix(x, b[i], t));
const LOOK = {
  found: { deep: '#5a1fc4', main: '#8b45f2', light: '#d3a2ff', gold: '#ffc42e', glow: 0.2, spec: 0.5 },
  ghost: { deep: '#8a6be0', main: '#b79dff', light: '#ffffff', gold: '#fff0c0', glow: 0.1, spec: 0.5 },
};
// gold band round the edge of the star: only the outside is made, the inside is buried in the enamel
function rim(line, w, h) {
  const { soft } = starLine(line), n = soft.length, sec = [[-2.2, 0.55], [-0.5, 1], [0.85, 0.55], [0.85, -0.55], [-0.5, -1], [-2.2, -0.55]], pos = [], idx = [];
  soft.forEach((p, i) => { const a = soft[(i + n - 1) % n], b = soft[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; for (const [o, z] of sec) pos.push(p[0] + nx * o * w, p[1] + ny * o * w, z * h); });
  for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const a = i * 6 + j, b = ((i + 1) % n) * 6 + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 12), 2)); g.setIndex(idx); return K.smooth(g);
}
const loop = () => K.place(K.ring(0, 0.115, 0.115, 0.042, 0.042, { seg: 6, rings: 14 }), { r: [Math.PI / 2, 0, 0] });
function build({ ghost = false } = {}) {
  const M = new K.Model('bonus_star'), L = ghost ? LOOK.ghost : LOOK.found, see = (a) => (ghost ? { opacity: a } : {});
  M.joint('spin', null, [0, MID, 0]); M.joint('tilt', 'spin');
  const deep = C(L.deep), main = C(L.main), light = C(L.light);
  const line = { n: 5, R: 0.6, inner: 0.555, tip: 0.44, val: 0.26, per: 5 };
  const star = puffStar({ ...line, R: 0.595, D: 0.29, full: 1.9, rings: 5, crisp: 0.8, col: (r, s) => lerp3(lerp3(light, main, K.sstep(0, 0.6, s)), lerp3(deep, main, r * 0.6), K.sstep(0.45, 1, s)) });
  M.add(star, K.mat('#ffffff', { finish: 'gloss', emissive: '#5a20d0', glow: L.glow, spec: L.spec, sharp: 34, env: 0.12, rim: 0.25, ...see(0.58) }), 'tilt', { name: 'star' });
  M.add(K.merge([rim(line, 0.05, 0.1), K.place(loop(), { p: [0, 0.73, 0] })]), K.mat(L.gold, { finish: 'gloss', emissive: '#c87800', glow: 0.18, ...see(0.62) }), 'tilt', { name: 'rim' });
  return M.bake();
}
function animate(g, t) {
  const J = g.userData.model.rest();
  J.spin.position.y = MID + Math.sin(t * 2.6) * 0.09; J.spin.rotation.y = t * 1.8; J.tilt.rotation.z = Math.sin(t * 2.6 + 0.8) * 0.08;
}
export default {
  id: 'bonus_star', label: 'Bonus Star', family: 'Items', blurb: 'A violet enamel star in a gold rim with a hanging loop, like a lost charm. The gold rim gives it a thick, finished edge from the side.', build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.75, 1.9], sensor: true, note: 'touch to collect' }],
  variants: [{ label: 'To find', opts: {} }, { label: 'Already collected', opts: { ghost: true } }],
  notes: 'Node "spin" is what Collectible turns and bobs (origin at the middle of the star, y 0.88). For a star already in the save, build with opts.ghost instead of running ghostify() on it. The old flat floor ring is dropped. The burst colours in BonusStar are still light blue (0x7ad7ff, 0xbff0ff): change them to violet and gold, for example 0xb07aff and 0xffd873.',
};
