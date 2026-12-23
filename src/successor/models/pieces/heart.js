// Heart pickup: a plump toy cushion, corded round the seam and tufted in the middle with the same yellow button Pip wears.
// One mesh, one painted texture, one draw call, so hearts can stay GPU instances.
import * as K from '../kit.js';
const { V3, THREE, sstep, mix } = K;

const LIFT = 0.15;                       // the game's `spin` node height
const W = 0.36, H = 0.67, D = 0.225;     // cushion half width, height and half depth before the cord is added
const SEG = 36, CORD = 0.021, BTN = [0, 0.352], BR = 0.068;

// Right half of the outline from the cleft to the point, then mirrored. Even steps, with a vertex exactly on the cleft and the point.
function outline() {
  const B = [
    [[0, 0.505], [0.012, 0.615], [0.085, H], [0.178, H]],
    [[0.178, H], [0.285, H], [W, 0.592], [W, 0.475]],
    [[W, 0.475], [W, 0.300], [0.165, 0.165], [0.042, 0.022]],
    [[0.042, 0.022], [0.026, 0.004], [0.012, 0], [0, 0]],
  ];
  const c = new THREE.CurvePath();
  for (const q of B) c.add(new THREE.CubicBezierCurve(...q.map((a) => new THREE.Vector2(...a))));
  const n = SEG / 2, half = []; for (let i = 0; i <= n; i++) half.push(c.getPointAt(i / n));
  return [...half, ...half.slice(1, -1).reverse().map((p) => new THREE.Vector2(-p.x, p.y))];
}
const g2 = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));
// how full the cushion is at a point of the face: fat lobes, a valley running down from the cleft, a tuck under the button
function fullness(x, y) {
  const ax = Math.abs(x);
  let k = 0.8 + 0.25 * g2(ax, y, 0.13, 0.42, 0.24, 0.36);
  k *= 1 - 0.4 * Math.exp(-((x / 0.075) ** 2)) * sstep(0.38, 0.56, y);
  return k;
}
const tuck = (x, y) => 0.03 * Math.exp(-(Math.hypot((x - BTN[0]) / 0.115, (y - BTN[1]) / (y < BTN[1] ? 0.2 : 0.13)) ** 2.4)); // long below, so no ridge catches the light there
const zAt = (x, y, s) => D * Math.pow(Math.max(0, 1 - s * s), mix(0.72, 0.54, sstep(0.02, 0.36, y))) * fullness(x, y) - tuck(x, y) * (1 - s ** 4);

// one side of the cushion (sd = 1 front, -1 back). The rings start round under the button and grow into the heart.
function face(O, sd) {
  const GROW = [-2, -1, 0.31, 0.62, 0.87, 1], pos = [], idx = [], n = O.length;
  for (const q of GROW) for (const p of O) {
    const dx = p.x - BTN[0], dy = p.y - BTN[1], L = Math.hypot(dx, dy), r1 = Math.min(0.112, L * 0.62), d = q === -2 ? 0.056 : q === -1 ? r1 : mix(r1, L, q);
    const s = d / L, x = BTN[0] + dx * s, y = BTN[1] + dy * s; pos.push(x, y, sd * zAt(x, y, s));
  }
  for (let r = 0; r < GROW.length - 1; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = r * n + i, b = r * n + j; idx.push(a, b, b + n, a, b + n, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  if (sd < 0) K.flip(g); g.computeVertexNormals();
  const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(0.5 + sd * pos[i], pos[i + 1] / 0.72 + 0.03);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
const swatch = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); return g; };

// the cord: only its outer half is built, the rest would be buried in the cushion
function cord(O) {
  const n = O.length, A = [-1.9, -0.63, 0.63, 1.9], pos = [], idx = [], nor = [], uv = [];
  for (let i = 0; i < n; i++) {
    const a = O[(i + n - 1) % n], b = O[(i + 1) % n], t = b.clone().sub(a).normalize(), N = new THREE.Vector2(-t.y, t.x), p = O[i];
    for (const q of A) { const c = Math.cos(q), s = Math.sin(q); pos.push(p.x + N.x * c * CORD, p.y + N.y * c * CORD, s * CORD); nor.push(N.x * c, N.y * c, s); uv.push(0, 0); }
  }
  const w = A.length; for (let i = 0; i < n; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k, b = ((i + 1) % n) * w + k; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

let TEX = null;
const CORDS = '#fff0e0';
const texture = () => (TEX ??= K.paint(128, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, '#ff6f86'], [0.3, '#fb3c58'], [0.62, '#ea1f41'], [1, '#c8123c']]);
  g.save(); g.translate(w / 2, h); g.scale(w, -h); g.lineCap = 'round'; // x right, y up, 0..1
  // soft shade in the tuck and down the cleft
  K.blob(g, 0, 0.55, 0.15, '#8e0a30', 0.55);
  // painted highlight on the upper left lobe: a bean and a dot
  g.strokeStyle = '#ffe3e2'; g.lineWidth = 0.058; g.beginPath(); g.moveTo(-0.262, 0.70); g.quadraticCurveTo(-0.245, 0.80, -0.165, 0.832); g.stroke();
  g.restore();
  // swatches in the two bottom corners the heart never reaches
  g.fillStyle = '#ffd23a'; g.fillRect(0, h - 29, 29, 29); // the button, with a dished middle and four thread holes
  K.oval(g, 14, h - 14, 8.2, 8.2, '#f2ae1c'); for (const a of [-2.7, 2.7]) for (const b of [-2.7, 2.7]) K.oval(g, 14 + a, h - 14 + b, 1.5, 1.5, '#9a4a12');
  g.fillStyle = CORDS; g.fillRect(w - 20, h - 20, 20, 20);
}));

export function heart() {
  const O = outline(), parts = [face(O, 1), face(O, -1), swatch(cord(O), 0.94, 0.06)];
  const z = zAt(BTN[0], BTN[1], 0) + 0.007;
  const btn = K.lathe([[BR * 0.9, -0.05], [BR * 0.95, 0.016], [BR * 0.72, 0.028], [0, 0.023]], { seg: 16, smoothing: 1 });
  K.smooth(btn); { const P = btn.attributes.position, T = btn.attributes.uv; for (let i = 0; i < P.count; i++) T.setXY(i, 14 / 128 + P.getX(i) / BR * 0.1, 14 / 128 + P.getZ(i) / BR * 0.1); }
  for (const s of [1, -1]) parts.push(K.place(btn.clone(), { r: [s * Math.PI / 2, 0, 0], p: [BTN[0], BTN[1], s * z] }));
  return K.merge(parts);
}

const PERIOD = Math.PI; // one turn at the game's 2 rad/s; everything loops on it
const swell = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));

export default {
  id: 'heart', label: 'Heart', family: 'Items',
  blurb: 'A plump toy cushion with a corded seam, tufted with the same yellow button Pip wears on his jumper. It is fat from every side now, and it gives a soft double heartbeat as it turns.',
  build() {
    const M = new K.Model('heart');
    M.joint('spin', null, [0, LIFT, 0]); M.joint('beat', 'spin', [0, 0.36, 0]);
    M.add(heart(), K.mat('#ffffff', { finish: 'satin', spec: 0.04, glow: 0.12, map: texture() }), 'beat', { p: [0, -0.36 + CORD, 0], name: 'cushion' });
    return M.bake();
  },
  anims: ['idle'],
  animate(group, t) {
    const J = group.userData.model.rest();
    J.spin.rotation.y = t * 2; J.spin.position.y = LIFT + 0.06 + 0.06 * Math.sin((t / PERIOD) * K.TAU);
    const u = (t / (PERIOD / 3)) % 1, b = swell(u, 0.2, 0.085) + 0.65 * swell(u, 0.46, 0.1);
    J.beat.scale.set(1 + 0.08 * b, 1 + 0.06 * b, 1 + 0.17 * b);
  },
  hitbox: [{ type: 'cylinder', size: [0.5, 1], sensor: true, note: 'pick-up area, same as the old heart' }],
  notes: 'Swap for the kit.heart mesh in the heart def. Node `spin` (y 0.15) is the spin/bob node the Collectible looks up, as before. Node `beat` inside it carries the heartbeat (scale about the middle of the cushion). One mesh, one material. Hearts are GPU instances that follow only `spin`, so in the game put the same heartbeat scale on the proxy spin node.',
};
