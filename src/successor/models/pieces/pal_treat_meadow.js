// Berry Tart, the meadow's pet treat: a chubby golden tart cup with two big berries in cream. One vertex-coloured mesh, one draw call.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU } = K, SIDES = 16;
const CRUST = '#e08f3a', BAKED = '#c06a2c', PALE = '#f0a94e', CREAM = '#ffefcb';

// a turned shape, [radius, height, colour] from bottom to top; smooth all over
function turned(L, sides) {
  const p = [], n = [], c = [], idx = [], col = new THREE.Color(), N = L.length;
  L.forEach(([r, y, hex], j) => {
    const a = L[Math.max(0, j - 1)], b = L[Math.min(N - 1, j + 1)]; let nr = b[1] - a[1], ny = a[0] - b[0]; if (!r) { nr = 0; ny = j ? 1 : -1; } const l = Math.hypot(nr, ny); col.set(hex);
    for (let i = 0; i < sides; i++) { const t = (i + 0.5) / sides * TAU, s = Math.sin(t), k = Math.cos(t); p.push(s * r, y, k * r); n.push(s * nr / l, ny / l, k * nr / l); c.push(col.r, col.g, col.b); }
  });
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides, d = a + sides, e = b + sides; if (L[j][0]) idx.push(a, b, e); if (L[j + 1][0]) idx.push(a, e, d); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx); return g;
}
const cup = () => turned([[0, 0, BAKED], [0.12, 0.001, BAKED], [0.15, 0.076, CRUST], [0.181, 0.108, PALE], [0.166, 0.143, PALE], [0.126, 0.122, CREAM], [0, 0.12, CREAM]], SIDES);
const berry = (r, lo, hi, p) => K.place(turned([[0.97, -0.25, lo], [0.91, 0.42, hi], [0.52, 0.86, hi], [0, 1, hi]].map(([a, b, c]) => [a * r, b * r, c]), 12), { p });
let GEO = null;
export function treat() {
  const M = new K.Model('berry_tart'); M.joint('spin', null, [0, 0.22, 0]);
  GEO ??= K.merge([cup(), berry(0.09, '#b51535', '#ea2f4e', [0.062, 0.138, 0.03]), berry(0.082, '#4a2a9a', '#7443cf', [-0.076, 0.136, -0.03])]).translate(0, -0.22, 0);
  M.add(GEO, K.mat('#ffffff', { finish: 'satin', spec: 0.3, sharp: 34, vertexColors: true, emissive: '#ff9040', glow: 0.06 }), 'spin', { name: 'tart' });
  return M.root;
}
function animate(g, t) { const b = K.wave(t, 0.4) * 0.01; g.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5); }

// ---------- held out on top of Pip's mitten
const qh = new THREE.Quaternion(), qg = new THREE.Quaternion(), at = V3();
function buildHeld() { const pip = makePip(), g = new THREE.Group(), item = treat(); pip.J.handR.add(item); g.add(pip.root); Object.assign(g.userData, { pip, item }); animateHeld(g, 0, { dt: 9 }); return g; }
function animateHeld(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { pip, item } = g.userData, u = t % 1.8, k = anim === 'offer' ? K.sstep(0.1, 0.5, u) * K.sstep(1.6, 1.1, u) : 0;
  pip.pose(t, 'hold', dt); pip.joints.armR.rotation.set(-0.85 - k * 0.45, 0, 0.34 - k * 0.1); pip.joints.foreR.rotation.set(-0.15 + k * 0.1, 0, 0); g.updateWorldMatrix(true, true);
  pip.J.handR.getWorldQuaternion(qh).invert(); g.getWorldQuaternion(qg); qh.multiply(qg);
  item.quaternion.copy(qh); item.position.copy(at.set(0, 0.125, 0.015).applyQuaternion(qh));
}

export default {
  id: 'pal_treat_meadow', label: 'Berry Tart', family: 'Food',
  blurb: 'A chubby golden tart with two big shiny berries, to make friends with a meadow creature.',
  build: treat, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.18, 0.22], pos: [0, 0, 0], note: 'the tossed prop. The game uses a ball of radius 0.22 today' }],
  views: [
    { label: 'On its own', build: treat, animate, anims: ['idle'] },
    { label: 'Offered by Pip', build: buildHeld, animate: animateHeld, anims: ['idle', 'offer'], hitbox: [] },
  ],
  notes: 'One vertex-coloured mesh, one draw call. Joint `spin` (y 0.22) is the node PhysProp looks up, as now.',
};
