// Wooden Sword, design C: a bold platform hero's sword. A broad golden plank blade that widens to a strong point, with one wide
// bevel, set in a solid walnut guard, grip and round pommel. One mesh, one 128 px painted wood texture.
// Bare weapon: origin in the middle of the fist, blade along +Y, broad face toward +Z.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE } = K;

export const TIP = [0, 0.98, 0], BASE = [0, 0.33, 0];

// ---------- the painted wood: golden plank on the left 84 px, walnut on the right 44 px. The same pixels per metre on every part
const SIZE = 128, PPM = 152, BX = 42, Y0 = 0.19, WX = 106;                    // blade middle, blade bottom, walnut middle
const bladeUV = (x, y) => [(BX + x * PPM) / SIZE, (y - Y0) * PPM / SIZE];
const walnutUV = (across, along) => [(WX + across * PPM) / SIZE, 0.5 + along * PPM / SIZE]; // metres from the strip's middle

// right half of the blade's outline, guard to tip. It is drawn narrower at the guard and widest two thirds up
const EDGE = [[0.148, 0.2], [0.166, 0.4], [0.19, 0.58], [0.203, 0.68], [0.199, 0.745], [0.177, 0.8], [0.128, 0.866], [0, 0.98]];
// that outline moved inward by d, each corner mitred
function inset(d) {
  const n = EDGE.length; return EDGE.map(([x, y], i) => {
    const nrm = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    const p = i ? nrm(EDGE[i - 1], EDGE[i]) : nrm(EDGE[0], EDGE[1]), q = i < n - 1 ? nrm(EDGE[i], EDGE[i + 1]) : [-p[0], p[1]];
    const k = d / (1 + p[0] * q[0] + p[1] * q[1]); return i ? [i === n - 1 ? 0 : x - (p[0] + q[0]) * k, y - (p[1] + q[1]) * k] : [x - p[0] * d, y];
  });
}
const outNormal = EDGE.map((_, i) => { const a = EDGE[Math.max(0, i - 1)], b = EDGE[Math.min(EDGE.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return i === EDGE.length - 1 ? [0, 1] : [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; });

// a long soft brush stroke that thins out at both ends, laid down in three passes so its sides are soft
function stroke(g, x, y0, y1, w, bend, color, a) {
  for (const s of [1.5, 1, 0.55]) { g.fillStyle = K.hex(color, a / 3); g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + bend - w * s, (y0 + y1) / 2, x, y1); g.quadraticCurveTo(x + bend + w * s, (y0 + y1) / 2, x, y0); g.fill(); }
}
let woodTex = null;
const wood = () => woodTex ??= K.paint(SIZE, SIZE, (g, w, h) => {
  // golden plank: the rim is a touch lighter than the flat face; the whole darkens gently toward the guard
  g.save(); g.beginPath(); g.rect(0, 0, 84, h); g.clip();
  g.fillStyle = '#efbb68'; g.fillRect(0, 0, 84, h);
  const px = ([x, y]) => [BX + x * PPM, h - (y - Y0) * PPM], face = inset(0.062), loop = [...face, ...face.map(([x, y]) => [-x, y]).reverse()].map(px);
  loop[0][1] = loop[loop.length - 1][1] = h + 4;
  K.poly(g, loop, '#e3a850');
  stroke(g, 28, 34, 122, 2.6, -2, '#b9742e', 0.5); stroke(g, 53, 22, 104, 2.4, 3, '#b9742e', 0.45); stroke(g, 43, 60, 140, 2.2, 2, '#b9742e', 0.42);
  stroke(g, 37, 14, 86, 2.4, -2, '#f6cc84', 0.55); stroke(g, 60, 48, 120, 1.8, 1, '#f6cc84', 0.45);
  stroke(g, 17, 30, 96, 1.6, -1, '#c98a40', 0.4); stroke(g, 68, 44, 118, 1.6, 1, '#c98a40', 0.4);
  g.lineJoin = 'round'; for (const [lw, a] of [[3, 0.22], [1.3, 0.4]]) { K.poly(g, loop); g.strokeStyle = K.hex('#ffe0a0', a); g.lineWidth = lw; g.stroke(); }
  K.vgrad(g, 84, h, [[0, K.hex('#ffe2a4', 0.2)], [0.35, K.hex('#ffe2a4', 0)], [0.45, K.hex('#8a4a1c', 0)], [0.82, K.hex('#8a4a1c', 0.36)], [1, K.hex('#6a3412', 0.6)]]);
  g.restore();
  // walnut
  g.save(); g.beginPath(); g.rect(84, 0, 44, h); g.clip(); g.fillStyle = '#70452b'; g.fillRect(84, 0, 44, h);
  stroke(g, 93, -10, 84, 2.2, 2, '#4a2a19', 0.55); stroke(g, 104, 34, 140, 2.4, -2, '#4a2a19', 0.5); stroke(g, 118, -6, 96, 2.4, 2, '#4a2a19', 0.5);
  stroke(g, 99, 40, 136, 2, 1, '#93603b', 0.55); stroke(g, 111, -8, 78, 2.2, -2, '#93603b', 0.5); stroke(g, 123, 50, 134, 1.8, 1, '#93603b', 0.4);
  g.restore();
});

// ---------- shapes
function geo(pos, nor, uv, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
// the plank: flat face, a rolled edge, one wide bevel, a rolled edge, a flat rim; the same on the back
function bladeGeo() {
  const pos = [], nor = [], uv = [], idx = [], n = EDGE.length, F = 0.072, R = 0.034, S = 0.55; // face and rim half depth; how far the bevel's light tips outward
  const L = [[0.066, F, 0], [0.052, F - 0.005, S], [0.01, R, S], [0, R - 0.012, 1]], rings = [...L.map((r) => [...r, 1]), ...L.slice().reverse().map((r) => [...r, -1])];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    rings.forEach(([d, z, s, f]) => inset(d).forEach(([x, y], i) => {
      const [nx, ny] = outNormal[i], c = Math.sqrt(1 - s * s), roll = s === 1 && f < 0 ? 2 * z : 0; // the rim's own strip of paint lies just outside the outline
      pos.push(side * x, y, f * z); nor.push(side * nx * s, ny * s, f * c); uv.push(...bladeUV(side * (x + nx * roll), y + ny * roll));
    }));
    const tri = (a, b, c) => side > 0 ? idx.push(a, b, c) : idx.push(a, c, b);
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n - 1; i++) { const a = base + r * n + i, b = a + n; tri(a, b, a + 1); tri(b, b + 1, a + 1); }
  }
  // faces: a ladder of flat strips between the two halves
  const H = rings.length * n; for (const [o, front] of [[0, true], [(rings.length - 1) * n, false]]) for (let i = 0; i < n - 1; i++) { const a = o + i, b = a + 1, c = H + a, d = H + b, t = i < n - 2 ? [[a, b, c], [b, d, c]] : [[a, b, c]]; for (const [p, q, s] of t) front ? idx.push(p, q, s) : idx.push(p, s, q); }
  return geo(pos, nor, uv, idx);
}
// the guard: a solid block with broad flat sides, rolled edges and rounded ends, a touch fuller at the ends than in the middle
function guardGeo() {
  const pos = [], nor = [], uv = [], idx = [], C = 0.034, n = 8, half = [[0, 0.079, 0.108, 0], [0.222, 0.09, 0.112, 0.1], [0.262, 0.078, 0.1, 0.65], [0.282, 0.048, 0.07, 0.94]];
  const S = [...half.slice(1).reverse().map(([x, ...r]) => [-x, ...r.slice(0, 2), -r[2]]), ...half];
  for (const [x, hy, hz, s] of S) {
    const c = Math.sqrt(1 - s * s), k = Math.min(C, hy * 0.45);
    [[hy - k, hz, 0, 1], [hy, hz - k, 1, 0], [hy, k - hz, 1, 0], [hy - k, -hz, 0, -1], [k - hy, -hz, 0, -1], [-hy, k - hz, -1, 0], [-hy, hz - k, -1, 0], [k - hy, hz, 0, 1]].forEach(([y, z, ny, nz], i) => {
      pos.push(x, y + 0.25, z); nor.push(s, ny * c, nz * c); const m = [1, 2, 4, 5, 5, 4, 2, 1][i], up = i < 4 ? 1 : -1; uv.push(...walnutUV(up * (m < 2 ? hy - k : m < 3 ? hy : m < 5 ? hy - 0.05 : hy - k), x)); // top and bottom reuse the middle of the strip
    });
  }
  for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  const e = (S.length - 1) * n; for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, e, e + i + 1, e + i);
  return geo(pos, nor, uv, idx);
}
// turned walnut: rings [y, radius, how far the light tips up or down], painted from front and back so no seam shows
function turned(S, seg, capTop) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [y, r, up] of S) for (let i = 0; i < seg; i++) { const q = (i + 0.5) / seg, a = q * TAU, c = Math.cos(a), s = Math.sin(a), k = Math.sqrt(1 - up * up), fold = Math.abs(((q + 0.75) % 1) * 2 - 1) - 0.5; pos.push(c * r, y, s * r); nor.push(c * k, up, s * k); uv.push(...walnutUV(fold * Math.PI * Math.min(r, 0.08), y)); }
  for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  const t = (S.length - 1) * seg; for (let i = 1; i < seg - 1; i++) { idx.push(0, i, i + 1); if (capTop) idx.push(t, t + i + 1, t + i); }
  return geo(pos, nor, uv, idx);
}
const gripGeo = () => turned([[-0.18, 0.056, 0], [0.2, 0.064, 0]], 8, false);
const pommelGeo = () => { const R = 0.104, Y = -0.243; return turned([-0.92, -0.55, 0, 0.55, 0.86].map((s) => [Y + s * R * 0.94, R * Math.sqrt(1 - s * s), s]), 12, true); };

// the bare weapon
export function weapon() {
  const M = new K.Model('wooden_sword'), s = M.joint('sword');
  M.add(K.merge([bladeGeo(), guardGeo(), gripGeo(), pommelGeo()]), K.mat('#ffffff', { finish: 'matte', map: wood() }), s, { name: 'swordWood' });
  M.socket('tip', s, TIP); M.socket('base', s, BASE);
  return M.root;
}

// ---------- views
function field() {
  const M = new K.Model('_sword_c'), f = M.joint('float', null, [0, 0.82, 0]), w = weapon();
  w.rotation.z = -0.2; w.position.set(-0.07, -0.34, 0); f.add(w); return M.root;
}
function onPip() {
  const M = new K.Model('sword_on_pip'), pip = makePip(); M.root.add(pip.root); const w = weapon(); pip.J.handR.add(w); M.pip = pip; M.sword = w; return M;
}
// 'hold', with the elbow a little out so the blade stands beside his face, tilted forward and away
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
function holdPose(M, t, dt) {
  const { pip, sword } = M; pip.pose(t, 'hold', dt); pip.joints.armR.rotation.z += 0.42; pip.root.updateMatrixWorld(true);
  const w = 0.03 * Math.sin(t * 2.1), y = V3(0.46 + w, 0.84, 0.36).normalize(), z = V3(-0.3, 0, -1); z.addScaledVector(y, -z.dot(y)).normalize();
  sword.parent.getWorldQuaternion(_q).invert(); sword.quaternion.setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z)).premultiply(_q.multiply(pip.root.getWorldQuaternion(new THREE.Quaternion())));
}

export default {
  id: '_sword_c', label: 'Wooden Sword C', family: 'Weapons', old: 'gear_base_wooden_sword',
  blurb: "A bold platform hero's sword: a broad golden wood blade in a chunky walnut guard, grip and round pommel.",
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.5], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => onPip().root, anims: ['hold'], hitbox: [], animate(group, t, { dt }) { holdPose(group.userData.model, t, dt); } },
  ],
  notes: `Origin is the middle of the fist; the grip runs from y -0.16 to 0.17. Trail points, also empty nodes "tip" and "base": (${TIP.join(', ')}) and (${BASE.join(', ')}). The game finds nothing on this weapon by name.`,
};
