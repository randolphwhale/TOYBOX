// Crate design A, "a sturdy storybook crate": honey boards held between four chunky corner posts. One mesh, one painted 128 px texture.
import * as K from '../kit.js';
const { V3, TAU } = K;
const H = 0.45, S = 0.425, TOP = 0.885, FOOT = 0.025; // half size over the posts, half size of the board box, its top and underside
const PX = 110; // texture pixels per metre, the same on every surface
const BOARD = (TOP - FOOT) / 4, IN = BOARD * 1.5, DIP = 0.028; // four boards up a side; the lid shows three of the same width, set DIP below its rim
const POST = 0.2, CUT = 0.045; // post width, rounding of its ends

// ---------- paint: boards at the left, a strip of post wood at the right, a strip of rim wood along the bottom
const BW = 2 * S * PX, BH = 4 * BOARD * PX, PX0 = 98, RY0 = 100;
function grain(g, r, x0, x1, y, w, color, a) { // one long soft stroke, thick in the middle, fading out at both ends
  const b1 = (r() - 0.5) * 3, b2 = (r() - 0.5) * 3, n = 14;
  for (let k = 0; k < 2; k++) {
    const up = [], dn = [], ww = w * (k ? 0.5 : 1);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, c = y + b1 * Math.sin(t * Math.PI) + b2 * Math.sin(t * TAU) * 0.4, h = ww * Math.sin(t * Math.PI) ** 0.7; up.push([x, c - h]); dn.unshift([x, c + h]); }
    K.poly(g, [...up, ...dn], K.hex(color, a * 0.55));
  }
}
function shade(g, x, y, w, h, dx, dy, a, color = '#7a3d12') { const q = g.createLinearGradient(x, y, x + dx, y + dy); q.addColorStop(0, K.hex(color, a)); q.addColorStop(1, K.hex(color, 0)); g.fillStyle = q; g.fillRect(x, y, w, h); }
const DARK = '#b8752f', LIGHT = '#ffdd9a';
let TEX = null;
const texture = () => TEX ??= K.paint(128, 128, (g) => {
  const r = K.rng(11), b = BOARD * PX;
  g.fillStyle = '#e3a657'; g.fillRect(0, 0, 128, 128);
  ['#e9ae5f', '#e2a354', '#ecb367', '#e4a759'].forEach((c, i) => {
    const y = i * b; g.fillStyle = c; g.fillRect(0, y, PX0, b);
    g.save(); g.beginPath(); g.rect(0, y, PX0 - 2, b); g.clip();
    for (let k = 0; k < 3; k++) { const x = -12 + r() * 45, l = 50 + r() * 40; grain(g, r, x, x + l, y + b * (0.27 + 0.21 * k) + (r() - 0.5) * 2.5, 1.1 + r() * 0.8, (k + i) % 2 ? LIGHT : DARK, 0.42); }
    g.restore();
    shade(g, 0, y + b, PX0, -5, 0, -5, 0.3); // each board rolls away at its lower edge
    g.fillStyle = K.hex('#8a4c1c', 0.75); g.fillRect(0, y + b - 1.3, PX0, 1.5);
    g.fillStyle = K.hex('#ffe3a8', 0.6); g.fillRect(0, y + 0.4, PX0, 1.5);
  });
  // soft shade where the boards run in behind the posts
  const e = (S + POST - H) * PX; shade(g, e - 6, 0, 14, BH, 14, 0, 0.42); shade(g, BW - e + 6, 0, -14, BH, -14, 0, 0.42);
  // post wood, grain running up
  g.fillStyle = '#b5712f'; g.fillRect(PX0, 0, 30, 128);
  g.save(); g.beginPath(); g.rect(PX0, 0, 30, 128); g.clip(); g.translate(PX0, 0); g.rotate(Math.PI / 2);
  for (let k = 0; k < 5; k++) { const x = -15 + r() * 45; grain(g, r, x, x + 55 + r() * 40, -(4 + k * 4.4), 1 + r() * 0.8, k % 2 ? '#d3934a' : '#8a4e1c', 0.4); }
  g.restore();
  // rim wood
  g.fillStyle = '#cf8d43'; g.fillRect(0, RY0 - 3, PX0 - 1, 31);
  for (let k = 0; k < 2; k++) { const x = -5 + r() * 30; grain(g, r, x, x + 60 + r() * 20, RY0 + 3.5 + k * 4, 1.1, k % 2 ? LIGHT : '#a8672a', 0.42); }
});

function writer() {
  const P = [], N = [], T = [], I = [];
  return {
    // a polygon given in any order round its rim; turned to face `out`
    face(pts, nors, uvs, out) {
      const b = P.length / 3, w = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).dot(out) > 0;
      pts.forEach((p, i) => { P.push(p.x, p.y, p.z); const n = Array.isArray(nors) ? nors[i] : nors; N.push(n.x, n.y, n.z); T.push(uvs[i][0] / 128, 1 - uvs[i][1] / 128); });
      for (let i = 1; i < pts.length - 1; i++) I.push(b, b + (w ? i : i + 1), b + (w ? i + 1 : i));
    },
    geo() { const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setIndex(I); return K.weld(g); },
  };
}

function boxOfBoards(W) {
  const UP = V3(0, 1, 0), DN = V3(0, -1, 0), c = 0.035, mid = Math.SQRT1_2;
  for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2, n = V3(Math.sin(a), 0, Math.cos(a)), u = V3(Math.cos(a), 0, -Math.sin(a)), f = q % 2 ? -1 : 1;
    const p = (x, y, d) => V3(0, y, 0).addScaledVector(u, x).addScaledVector(n, d), nn = (k, y) => n.clone().multiplyScalar(k).setY(y).normalize();
    const bu = (x, y) => [(S + x * f) * PX, (TOP - y) * PX], ru = (x, s) => [(S + x * f) * PX, RY0 + s * PX];
    const strip = (x0, y0, d0, n0, t0, x1, y1, d1, n1, t1, out) => W.face([p(-x0, y0, d0), p(x0, y0, d0), p(x1, y1, d1), p(-x1, y1, d1)], [n0, n0, n1, n1], [t0(-x0), t0(x0), t1(x1), t1(-x1)], out);
    const yb = FOOT + c * 0.6, yt = TOP - c, B = (y) => (x) => bu(x, y), R = (s) => (x) => ru(x, s);
    strip(S, yb, S, n, B(yb), S, yt, S, n, B(yt), n); // the four boards
    strip(S - c, FOOT, S - c, DN, B(FOOT), S, yb, S, n, B(yb), nn(1, -1));
    const m = c * (1 - mid), nm = nn(1, 1); // rounded top edge, rim, and the step down to the lid
    strip(S, yt, S, n, B(yt), S - m, TOP - m, S - m, nm, B(TOP - m), nm);
    strip(S - m, TOP - m, S - m, nm, R(0), S - c, TOP, S - c, UP, R(0.03), UP);
    strip(S - c, TOP, S - c, UP, R(0.03), IN + 0.03, TOP, IN + 0.03, UP, R(0.09), UP);
    strip(IN + 0.03, TOP, IN + 0.03, UP, R(0.09), IN, TOP - DIP, IN, nn(-1, 0.5), R(0.14), nn(-1, 1));
  }
  const sq = (h, y) => [V3(-h, y, h), V3(h, y, h), V3(h, y, -h), V3(-h, y, -h)], uv = (h, y0) => sq(h, 0).map((v) => [(S + v.x) * PX, y0 + (v.z + h) * PX]);
  W.face(sq(IN, TOP - DIP), UP, uv(IN, 0), UP); W.face(sq(S - c, FOOT), DN, uv(S - c, 0), DN);
}

function post(W, sx, sz) {
  // outline round the post: [corner centre, radius, points]; the outer corner is the roundest
  const h = POST / 2, cx = H - h, L = [];
  for (const [kx, kz, r, n] of [[1, 1, 0.07, 4], [-1, 1, 0.05, 3], [-1, -1, 0.05, 2], [1, -1, 0.05, 3]]) {
    const a0 = Math.atan2(kz, kx) - Math.PI / 4;
    for (let i = 0; i < n; i++) { const a = a0 + (i / (n - 1)) * Math.PI / 2; L.push({ x: cx + kx * (h - r), z: cx + kz * (h - r), r, dx: Math.cos(a), dz: Math.sin(a) }); }
  }
  const at = (q, k, y) => V3(sx * (q.x + q.dx * (q.r - k)), y, sz * (q.z + q.dz * (q.r - k))), m = 1 - Math.SQRT1_2;
  const rows = [[0.03, 0, -1], [0, 0.03, 0], [0, 2 * H - CUT, 0], [CUT * m, 2 * H - CUT * m, 1], [CUT, 2 * H, 1e4]]; // inset, height, how far the normal tips
  const tex = (q, k, y) => { const X = q.x + q.dx * (q.r - k), Z = q.z + q.dz * (q.r - k); return [PX0 + 2 + (H - Math.min(X, Z)) * PX, 5 + (2 * H - y) * PX]; }; // measured from the outer corner, so the grain wraps it
  const nor = (q, t) => V3(sx * q.dx, t, sz * q.dz).normalize();
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < L.length; i++) {
    const a = L[i], b = L[(i + 1) % L.length], [k0, y0, t0] = rows[j], [k1, y1, t1] = rows[j + 1];
    if (j === 1 && i >= 6 && i <= 8) continue; // buried in the boards
    W.face([at(a, k0, y0), at(b, k0, y0), at(b, k1, y1), at(a, k1, y1)], [nor(a, t0), nor(b, t0), nor(b, t1), nor(a, t1)], [tex(a, k0, y0), tex(b, k0, y0), tex(b, k1, y1), tex(a, k1, y1)], V3(sx * (a.dx + b.dx), t0 + Math.min(t1, 1), sz * (a.dz + b.dz)));
  }
  for (const [k, y, s] of [[CUT, 2 * H, 1], [0.03, 0, -1]]) W.face(L.map((q) => at(q, k, y)), V3(0, s, 0), L.map((q) => { const v = at(q, k, y); return [PX0 + 2 + (H - Math.abs(v.x)) * PX, 40 + (H - Math.abs(v.z)) * PX]; }), V3(0, s, 0));
}

let GEO = null, MAT = null;
export function crate() {
  const M = new K.Model('_crate_a'); M.joint('sway');
  if (!GEO) { const W = writer(); boxOfBoards(W); for (const x of [-1, 1]) for (const z of [-1, 1]) post(W, x, z); GEO = W.geo(); }
  M.add(GEO, MAT ??= K.mat('#ffffff', { finish: 'matte', map: texture(), rim: 0.06 }), 'sway', { name: 'crate' }); return M;
}
// The shadow is cast by a slightly slimmer crate, so the posts do not throw a ragged shadow along the boards in low light
export const SLIM = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking });
SLIM.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz *= 0.8; transformed.y = min(transformed.y, 0.82);'); };
const build = () => { const g = crate().bake(); g.traverse((o) => { if (o.isMesh) o.customDepthMaterial = SLIM; }); return g; };

function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}
export default {
  id: '_crate_a', label: 'Wooden Crate, design A', family: 'Props', old: 'base_crate',
  blurb: 'A sturdy storybook crate: honey-coloured boards held between four chunky corner posts.',
  build, animate: idle, anims: ['idle'],
  hitbox: [{ type: 'box', size: [0.9, 0.9, 0.9], pos: [0, 0, 0], note: 'solid: stand on it, stack it' }],
  views: [{ label: 'On the ground', build, animate: idle, anims: ['idle'] }],
  notes: '0.9 m cube, origin at the bottom centre. The game looks up no node names. Joint `sway` is free for a landing squash. Set `customDepthMaterial` on the mesh as `build` does, so the posts do not stripe the boards with shadow.',
};
