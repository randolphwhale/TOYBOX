// Shared by the long sports lanes (bowling lane, sprint lane): cross-sections pushed along Z, cloth sheets, floor decals and one
// white paint that takes its colour from the vertices, so a whole candy-coloured machine is a single draw call.
import { THREE, M, V3, C, metreUV, smooth, roundPath, paint, softBlobs, rng } from '../worldkit.js';

// Every painted part uses this one material; give the colour with `tone`.
export const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 });
const col = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
export function soup(pos, colors = null, cos = 0.55) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g);
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); return smooth(g, cos);
}
// Closed counter-clockwise outline [[x, y], ...] (seen from +Z) swept along Z. rings: numbers or [z, k] (k shrinks the outline
// about `c`, for rounded ends). tone(x, y, z, i) -> hex, asked at the middle of every cell, so painted bands have clean edges.
export function sweep(outline, rings, { tone = null, c = [0, 0], cos = 0.55, caps = true, open = false, cut = null } = {}) {
  const pos = [], cc = [], R = rings.map((r) => (Array.isArray(r) ? r : [r, 1])), n = outline.length;
  const at = (i, [z, k]) => { const p = outline[i % n]; return [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, z]; };
  const put = (hex, ...v) => { const k = col(hex); for (const p of v) { pos.push(...p); cc.push(...k); } };
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < (open ? n - 1 : n); i++) {
    const a = at(i, R[j]), b = at(i + 1, R[j]), d = at(i, R[j + 1]), e = at(i + 1, R[j + 1]);
    const h = tone ? tone((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + d[2]) / 2, i) : 0xffffff; put(h, a, b, e, a, e, d);
  }
  if (caps && !open) for (const [j, s] of [[0, -1], [R.length - 1, 1]]) {
    const P = outline.map((_, i) => at(i, R[j])), tri = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const t of tri) { const [a, b, d] = t.map((q) => P[q]); const h = tone ? tone(c[0], c[1], a[2], -1) : 0xffffff; if (s > 0) put(h, a, b, d); else put(h, a, d, b); }
  }
  return soup(pos, cc, cos);
}
// Cloth or ribbon: pt(u, v) -> [x, y, z] of the middle, given a thickness along `n`. tone(i, j) -> hex. Both faces and the rim.
export function sheet(nu, nv, pt, { t = 0.03, n = [0, 0, 1], tone = null, cos = 0.2 } = {}) {
  const pos = [], cc = [], P = (i, j, s) => { const p = pt(i / nu, j / nv); return [p[0] + n[0] * t / 2 * s, p[1] + n[1] * t / 2 * s, p[2] + n[2] * t / 2 * s]; };
  const quad = (hex, a, b, c, d) => { const k = col(hex); pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let q = 0; q < 6; q++) cc.push(...k); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const h = tone ? tone(i, j) : 0xffffff; quad(h, P(i, j, 1), P(i + 1, j, 1), P(i + 1, j + 1, 1), P(i, j + 1, 1)); quad(h, P(i + 1, j, -1), P(i, j, -1), P(i, j + 1, -1), P(i + 1, j + 1, -1));
    if (j === 0) quad(h, P(i, 0, -1), P(i + 1, 0, -1), P(i + 1, 0, 1), P(i, 0, 1)); if (j === nv - 1) quad(h, P(i, nv, 1), P(i + 1, nv, 1), P(i + 1, nv, -1), P(i, nv, -1));
    if (i === 0) quad(h, P(0, j, -1), P(0, j, 1), P(0, j + 1, 1), P(0, j + 1, -1)); if (i === nu - 1) quad(h, P(nu, j, 1), P(nu, j, -1), P(nu, j + 1, -1), P(nu, j + 1, 1));
  }
  return soup(pos, cc, cos);
}
// Flat inlay lying on the floor, face up. Outline [[x, z, cornerRadius?], ...]: the picture as drawn on the lane, +Z ahead.
export function inlay(outline, { round = 0, steps = 2, holes = [] } = {}) {
  const f = (o) => roundPath(o, round, steps).map(([x, z]) => new THREE.Vector2(x, z)), A = f(outline), H = holes.map(f), all = [A, ...H].flat(), pos = [];
  if (THREE.ShapeUtils.isClockWise(A)) A.reverse(); for (const h of H) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
  const pts = [A, ...H].flat(); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(A, H)) for (const q of [a, c, b]) pos.push(pts[q].x, 0, pts[q].y);
  return all.length ? soup(pos) : null;
}
// These lanes are seen from the -Z end, which is the side the sun never reaches: brighten the faces that look that way.
export function liftShade(root, k = 0.4) {
  root.updateMatrixWorld(true); const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  root.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.color) return; nm.getNormalMatrix(o.matrixWorld); const N = o.geometry.attributes.normal, c = o.geometry.attributes.color.array;
    for (let i = 0; i < N.count; i++) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); const q = 1 + 0.1 * (1 - Math.abs(v.y)) + k * Math.max(0, -v.z * 0.95 + Math.abs(v.x) * 0.25) * (1 - Math.max(0, v.y)); c[i * 3] *= q; c[i * 3 + 1] *= q; c[i * 3 + 2] *= q; } });
  return root;
}
// Half ball sitting on a face, looking along +Z (bulbs, studs).
export const stud = (r, seg = 8, rings = 3, flat = 1) => new THREE.SphereGeometry(r, seg, rings, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, flat);
export const range = (a, b, step) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
export const cuts = (...l) => [...new Set(l.flat().map((z) => +z.toFixed(4)))].sort((a, b) => a - b);

// Polished strip-wood floor: 16 boards of 12.5 cm across 2 m, joints staggered over 5 m. White-based: tone it.
export const boards = () => paint('lane_boards', 512, 1024, [2, 5], (g, w, h) => {
  const R = rng(41), n = 16, bw = w / n; g.fillStyle = '#f7ead6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    let y = R() * h * 0.5; const y0 = y; while (y < y0 + h - 1) { let l = h * (0.3 + R() * 0.16); if (y + l > y0 + h - h * 0.2) l = y0 + h - y; const t = R(), c = t < 0.36 ? '255,250,238' : t < 0.72 ? '243,222,190' : '230,200,158';
      for (const o of [0, -h]) { g.fillStyle = `rgb(${c})`; g.fillRect(i * bw, y + o, bw, l); g.save(); g.beginPath(); g.rect(i * bw, y + o, bw, l); g.clip(); const S = rng(i * 91 + Math.round(y)); g.lineCap = 'round';
        for (let k = 0; k < 4; k++) { const x = (i + 0.15 + S() * 0.7) * bw, a = S() * 6, m = 2 + S() * 4; g.strokeStyle = S() < 0.6 ? 'rgba(178,112,52,0.2)' : 'rgba(255,255,255,0.5)'; g.lineWidth = 2 + S() * 5; g.beginPath(); for (let q = 0; q <= 10; q++) g.lineTo(x + Math.sin(q * 0.5 + a) * m, y + o + l * q / 10); g.stroke(); } g.restore();
        g.fillStyle = 'rgba(140,78,30,0.5)'; g.fillRect(i * bw, y + o - 1, bw, 2.5); }
      y += l; }
    g.fillStyle = 'rgba(140,78,30,0.42)'; g.fillRect(i * bw - 1, 0, 2.5, h); if (!i) g.fillRect(w - 1.5, 0, 1.5, h);
  }
});
// Springy rubber: soft clouds and a few big crumbs, white-based. 2 m, meant to be varied along the lane by vertex shade.
export const crumb = () => paint('lane_crumb', 256, 256, 2, (g, w, h) => {
  g.fillStyle = '#f6f1ee'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 6, 26, 14, 40, ['#c89a94', '#ffffff'], 0.16); const R = rng(77);
  for (let i = 0; i < 420; i++) { g.fillStyle = R() < 0.5 ? 'rgba(110,50,70,0.075)' : 'rgba(255,255,255,0.5)'; const r = 1.4 + R() * 2, x = 4 + R() * (w - 8), y = 4 + R() * (h - 8); g.beginPath(); g.ellipse(x, y, r * 1.3, r, R() * 3, 0, 7); g.fill(); }
});
export const HUE = { sky: 0x4fa8f5, skyDark: 0x2f78d6, cream: 0xfff5dc, berry: 0xee3f78, berryDark: 0xc42a63, grape: 0x8a62e8, grapeDark: 0x6440bd, blush: 0xff9db5, ink: C.ink };
export { V3 };
