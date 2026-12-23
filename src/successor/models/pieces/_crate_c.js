// Wooden crate, design C: a cosy furniture-maker's box. One soft beech cube with two broad belts of slightly deeper wood.
// One closed mesh made of rings, one 128 px painted texture, plus an unseen box that throws the shadow.
import * as K from '../kit.js';
const { V3, clamp } = K;
const R = 0.45, BODY = 0.433, CR = 0.115, PUFF = 0.007; // half size at the belts, half size of the boards, upright corner radius, swell of each face
const PX = 104, DENS = PX / 0.9; // boards fill 104 x 104 px = 0.9 m; the belts use the 24 px strip below at the same scale
const WOOD = '#ecc895', BELT = '#cd9a64', DARK = '#8f5f38', PALE = '#fff2d6';

function paintWood() {
  return K.paint(128, 128, (g) => {
    const r = K.rng(12), soft = (x, y, w, h, len, c, a) => { // one long brush stroke, faded at both ends. len: 'v' or 'h'
      const q = len === 'v' ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0);
      q.addColorStop(0, K.hex(c, 0)); q.addColorStop(0.25, K.hex(c, a)); q.addColorStop(0.75, K.hex(c, a)); q.addColorStop(1, K.hex(c, 0)); g.fillStyle = q;
      const bow = (r() - 0.5) * 7; g.beginPath();
      if (len === 'v') { g.moveTo(x, y); g.quadraticCurveTo(x - w / 2 + bow, y + h / 2, x, y + h); g.quadraticCurveTo(x + w / 2 + bow, y + h / 2, x, y); }
      else { g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - h / 2 + bow * 0.4, x + w, y); g.quadraticCurveTo(x + w / 2, y + h / 2 + bow * 0.4, x, y); } g.fill();
    };
    g.fillStyle = WOOD; g.fillRect(0, 0, 128, 104);
    const b = PX / 3; for (let i = 0; i < 3; i++) {
      if (i === 1) { g.fillStyle = K.hex(PALE, 0.16); g.fillRect(b, 0, b, 104); }
      for (let k = 0; k < 4; k++) soft((i + 0.2 + k * 0.2 + (r() - 0.5) * 0.06) * b, -20 + r() * 44, 7 + r() * 5, 70 + r() * 40, 'v', (k + i) % 2 ? PALE : BELT, (k + i) % 2 ? 0.34 : 0.32);
    }
    for (const x of [b, 2 * b]) { // where two boards meet: a soft hollow, a darker line, a thin light edge
      const q = g.createLinearGradient(x - 5, 0, x + 5, 0); q.addColorStop(0, K.hex(BELT, 0)); q.addColorStop(0.5, K.hex(BELT, 0.75)); q.addColorStop(1, K.hex(BELT, 0)); g.fillStyle = q; g.fillRect(x - 5, 0, 10, 104);
      g.fillStyle = K.hex(DARK, 0.6); g.fillRect(x - 1, 0, 2, 104); g.fillStyle = K.hex(PALE, 0.5); g.fillRect(x + 1.2, 0, 1.4, 104);
    }
    g.fillStyle = BELT; g.fillRect(0, 104, 128, 24);
    for (let k = 0; k < 4; k++) soft(16 + r() * 10, 109.5 + k * 4.2, 74 + r() * 14, 3 + r() * 1.5, 'h', k % 2 ? WOOD : DARK, k % 2 ? 0.5 : 0.24);
    g.fillStyle = K.hex(PALE, 0.32); g.fillRect(0, 106.5, 128, 1.6);
    for (const [y0, y1] of [[106, 104], [125, 128]]) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, K.hex(DARK, 0)); q.addColorStop(1, K.hex(DARK, 0.6)); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), 128, Math.abs(y1 - y0)); }
  });
}

function crateGeo() {
  const P = [], N = [], T = [], I = [], Q = Math.PI / 2, E = 0.1;
  // the plan, side by side. Corners have three facets, so each side owns two of the facets on its left and one on its right
  const plan = [], NP = 6; for (let f = 0; f < 4; f++) for (const [s, a] of [[-1, -Q * 2 / 3], [-1, -Q / 3], [-1, 0], [0, 0], [1, 0], [1, Q / 3]]) plan.push({ f, s, a });
  const side = (h, cr) => 2 * (h - cr) + cr * Q; // length of one side of the plan
  const at = (q, h, inset, y) => { // a point of the plan and its sideways normal
    const cr = Math.max(0.02, CR - inset), c = h - inset - cr, A = q.f * Q, sw = q.s ? 0 : PUFF;
    const lx = q.s * c + (q.s ? Math.sin(q.a) * cr : 0), lz = (q.s ? c + Math.cos(q.a) * cr : h - inset) + sw, t = q.s ? q.a + (q.a ? 0 : q.s * E) : 0;
    return { p: V3(lx * Math.cos(A) + lz * Math.sin(A), y, -lx * Math.sin(A) + lz * Math.cos(A)), n: V3(Math.sin(A + t), 0, Math.cos(A + t)), k: q.s ? q.s * ((h - CR) + CR * Math.abs(q.a)) / (side(h, CR) / 2) : 0 };
  };
  const push = (p, n, u, v) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); T.push(u / 128, 1 - v / 128); return P.length / 3 - 1; };
  // band between two rings [half size, inset, y, upward tilt of the normal, texture row]
  const band = (a, b, belt) => {
    const row = ([h, inset, y, tilt, v]) => plan.map((q) => { const o = at(q, h, inset, y), n = o.n.multiplyScalar(Math.cos(tilt)); n.y = Math.sin(tilt); return push(o.p, n, belt ? 64 + o.k * 46 : PX / 2 + o.k * (PX / 2 - 0.5), v); });
    const A = row(a), B = row(b);
    for (let i = 0; i < plan.length; i++) if (i % NP !== NP - 1) I.push(A[i], A[i + 1], B[i + 1], A[i], B[i + 1], B[i]);
  };
  const r = 0.075, m = r * (1 - Math.SQRT1_2), F = r, W = 0.17, L = 0.016, arc = r * Q * DENS, bv = (y) => 104 - (y - F) * DENS - arc; // rounding, its middle, belt foot, belt width, belt lip
  const low = [[BODY, r, 0.006, -1.2, 103.5], [BODY, m, 0.006 + m, -0.785, 103.5 - arc / 2], [BODY, 0, F, -0.1, bv(F)]];
  const belt = [[BODY, 0, F, -0.7, 127.5], [R - PUFF, 0, F + L, -0.28, 125], [R - PUFF, 0, F + W - L, 0.28, 106.5], [BODY, 0, F + W, 0.7, 104.6]];
  const up = ([h, i, y, t, v]) => [h, i, 0.9 - y, -t, v];
  for (let i = 0; i < 3; i++) band(belt[i], belt[i + 1], true);
  band([BODY, 0, F + W, -0.12, bv(F + W)], [BODY, 0, 0.9 - F - W, 0.12, bv(0.9 - F - W)]);
  const top = belt.map(([h, i, y, t], k) => [h, i, 0.9 - y, -t, belt[3 - k][4]]).reverse(); for (let i = 0; i < 3; i++) band(top[i], top[i + 1], true);
  for (const s of [1, -1]) { // lid and underside: three boards running front to back, bent softly down to the belt
    const uv = (p, n, more) => [PX / 2 + (p.x + n.x * more) * DENS, clamp(PX / 2 + (p.z + n.z * more) * DENS, 0.5, 103.5)], c = push(V3(0, 0.45 + s * 0.45, 0), V3(0, s, 0), PX / 2, PX / 2);
    const [E1, E2, E3] = low.map(([h, inset, y, tilt], k) => plan.map((q) => {
      const o = at(q, h, inset, s > 0 ? 0.9 - y : y), t = uv(o.p, o.n, k * r * Q / 2 - (r - inset)), n = o.n.clone().multiplyScalar(Math.cos(tilt)); n.y = -s * Math.sin(tilt); return push(o.p, n, ...t);
    }));
    const tri = (a, b, d) => (s > 0 ? I.push(a, b, d) : I.push(a, d, b));
    plan.forEach((_, i) => { if (i % NP === NP - 1) return; tri(c, E1[i], E1[i + 1]); for (const [a, b] of [[E1, E2], [E2, E3]]) { tri(b[i], b[i + 1], a[i + 1]); tri(b[i], a[i + 1], a[i]); } });
  }
  const g = new K.THREE.BufferGeometry(), A = K.THREE.Float32BufferAttribute; g.setAttribute('position', new A(P, 3)); g.setAttribute('normal', new A(N, 3)); g.setAttribute('uv', new A(T, 2)); g.setIndex(I); return g;
}

let GEO = null, MAT = null, CORE = null, UNSEEN = null;
export function crate() {
  const M = new K.Model('_crate_c'); M.joint('sway');
  M.add(GEO ??= crateGeo(), MAT ??= K.mat('#ffffff', { finish: 'matte', map: paintWood(), rim: 0.05 }), 'sway', { name: 'crate', shadow: false });
  // a plain unseen box just inside throws the shadow: the belts would streak the shaded sides if they threw their own
  CORE ??= new K.THREE.BoxGeometry(0.75, 0.85, 0.75).translate(0, 0.435, 0);
  UNSEEN ??= Object.assign(new K.THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), { shadowSide: K.THREE.FrontSide });
  M.add(CORE, UNSEEN, 'sway', { name: 'crate_shadow', receive: false }); return M;
}
function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}
const build = () => crate().bake(), hitbox = [{ type: 'box', size: [0.9, 0.9, 0.9], pos: [0, 0, 0], note: 'solid: stand on it, stack it' }];
export default {
  id: '_crate_c', label: 'Wooden Crate C', family: 'Props', old: 'base_crate',
  blurb: "A cosy furniture-maker's box: soft pale wood with two broad bands.",
  build, animate: idle, anims: ['idle'], hitbox,
  views: [{ label: 'On the ground', build, animate: idle, anims: ['idle'], hitbox }],
  notes: '0.9 m cube, origin at the bottom centre. Joint `sway` is free for a landing squash. `crate_shadow` is the unseen shadow box: keep it with `crate`.',
};
