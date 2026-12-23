// Shared workshop for the time-trial family (ch_start_gate, ch_split_gate, ch_goal_gate, ch_record_board): cream, raspberry and
// navy enamel, brass, clock hands, springs, knurled winders, and big hand-drawn numerals.
import { THREE, M, V3, TAU, rbox, lathe, loft, tube, extrude, skinGrid, smooth, paint, mix, clamp } from '../worldkit.js';

export const RASP = 0xf5205f, RASPD = 0xc0144a, CREAM = new THREE.Color(0xfff0c8).multiplyScalar(1.2), NAVY = 0x3b4ea6, NAVYD = 0x2b3a86, GREEN = 0x3fd860, RED = 0xff3a4a, OFF = 0x8d9ad8;
// one white enamel for every painted colour (the colour goes in `tone`), so a whole gate is two or three draws
const dup = (src, fn) => { const m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; fn(m); return m; };
let EN; export const enamel = () => (EN ||= dup(M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03, rim: 0.15 }), (m) => { m.color.setScalar(1.16); m.emissive.set(0x261a14); m.emissiveIntensity = 1; }));
export const brass = () => M(0xffbe3c, { kind: 'metal', reflect: 0.45, glow: 0.12, emissive: 0xffa020 });
export const own = (color) => dup(M(color, { kind: 'gloss', reflect: 0.04, emissive: color, glow: 0.1 }), () => {}); // a lamp the game may recolour
export const lampSet = (node, color, glow) => node?.traverse((o) => { if (o.isMesh) { o.material.color.set(color); o.material.emissive.set(color); o.material.emissiveIntensity = glow; } });

export const soup = (pos, cos = 0.5, uv = null) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, cos); };
// Rounded cross-section for a sweep: [out, z] loop, half thickness a, half depth b, bevel r.
export const sec = (a, b, r = 0.07) => { const o = [], k = r * 0.3; for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const p = [[x * a, y * (b - r)], [x * (a - k), y * (b - k)], [x * (a - r), y * b]]; o.push(...(x * y > 0 ? p : p.reverse())); } return o; };
// Sweep a cross-section along a flat path [[x, y], ...] (left to right over the arch), mitred at every point. The `out` side is up / outside.
export function sweep(path, S, { caps = true, cos = 0.6 } = {}) {
  const n = path.length, F = [], pos = [], uv = []; let L = 0;
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], p = path[i], b = path[Math.min(n - 1, i + 1)], u = (q, w) => { const d = Math.hypot(w[0] - q[0], w[1] - q[1]) || 1; return [(w[0] - q[0]) / d, (w[1] - q[1]) / d]; };
    const t0 = i ? u(a, p) : u(p, b), t1 = i < n - 1 ? u(p, b) : t0, d = Math.hypot(t0[0] + t1[0], t0[1] + t1[1]) || 1, t = [(t0[0] + t1[0]) / d, (t0[1] + t1[1]) / d], k = 1 / Math.max(0.5, t[0] * t0[0] + t[1] * t0[1]);
    if (i) L += Math.hypot(p[0] - a[0], p[1] - a[1]); F.push([p, [-t[1] * k, t[0] * k], L]);
  }
  const P = (i, j) => { const [p, m] = F[i], s = S[j % S.length]; return [p[0] + m[0] * s[0], p[1] + m[1] * s[0], s[1]]; }, W = [0]; S.forEach((s, j) => { const q = S[(j + 1) % S.length]; W.push(W[j] + Math.hypot(q[0] - s[0], q[1] - s[1])); });
  const quad = (a, b, c, d, ua, ub, uc, ud) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < S.length; j++) quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), [W[j], F[i][2]], [W[j + 1], F[i][2]], [W[j + 1], F[i + 1][2]], [W[j], F[i + 1][2]]);
  if (caps) for (const e of [0, n - 1]) for (let j = 1; j < S.length - 1; j++) { const t = [P(e, 0), P(e, j), P(e, j + 1)]; if (!e) t.reverse(); pos.push(...t.flat()); uv.push(0, 0, 0, 0, 0, 0); }
  // face outwards whatever way the loop runs
  let v = 0; const A = V3(), B = V3(), D = V3(); for (let i = 0; i < pos.length; i += 9) { A.fromArray(pos, i); B.fromArray(pos, i + 3); D.fromArray(pos, i + 6); v += A.dot(B.cross(D)); }
  if (v < 0) for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
  return soup(pos, cos, uv);
}
// Walk along a flat path: at(s) -> [x, y, angle] with `length`.
export function walk(path) { const L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); const length = L[L.length - 1];
  return { length, at: (s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1]), a = path[i - 1], b = path[i]; return [mix(a[0], b[0], t), mix(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]; } }; }
// Arch path: up the left post from y0, round corners of radius r, over at height top (plus a gentle rise), and down again.
export function archPath(half, y0, top, r, n = 8, rise = 0) {
  r = Math.min(r, half - 0.02); const o = [[-half, y0]]; for (let i = 0; i <= n; i++) { const a = Math.PI - i / n * Math.PI / 2; o.push([-half + r + Math.cos(a) * r, top - r + Math.sin(a) * r]); }
  const R = o.slice().reverse().map(([x, y]) => [-x, y]); return rise ? [...o, [0, top + rise], ...R] : [...o, ...R];
}
// Tiny raised tile with sloped edges and no hidden back (10 triangles), on a +Z face at z = 0.
export function tile(w, h, d = 0.03, b = 0.02) { const x = w / 2, y = h / 2, o = [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]], t = [[-x + b, -y + b, d], [x - b, -y + b, d], [x - b, y - b, d], [-x + b, y - b, d]], p = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; p.push(...o[i], ...o[j], ...t[j], ...o[i], ...t[j], ...t[i]); } p.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[3]); return soup(p, 0.95); }
// Put fn(sign, faceRotation) on both faces.
export const both = (fn) => { for (const f of [1, -1]) fn(f, f > 0 ? 0 : Math.PI); };

// Knurled winder (the button of a stopwatch), standing on y = 0.
export const winder = (R, h, n = 18) => { const S = [[0, 0.8], [0.06, 0.96], [0.14, 1], [0.8, 1], [0.92, 0.95], [1, 0.8]]; return smooth(skinGrid(n * 2, S.length - 1, (u, v) => { const [y, q] = S[Math.round(v * (S.length - 1))], i = Math.round(u * n * 2), a = u * TAU, r = R * q * (i % 2 ? 1 : 0.9); return V3(-Math.sin(a) * r, y * h, -Math.cos(a) * r); }, { capA: true, capB: true }), 0.75); };
export const spring = (r, h, turns = 3, w = 0.05) => { const N = turns * 8; return tube(Array.from({ length: N + 1 }, (_, i) => { const a = i / 8 * TAU; return V3(Math.cos(a) * r, w + (h - 2 * w) * i / N, Math.sin(a) * r); }), w, w, { seg: 5, rings: turns * 9 }); };
// Clock hand pointing up from the origin: round eye, slim waist, leaf blade.
export const hand = (len, w, d = 0.06) => extrude([[-w * 0.3, -len * 0.22, w * 0.25], [w * 0.3, -len * 0.22, w * 0.25], [w * 0.34, len * 0.3], [w * 0.62, len * 0.56, w * 0.3], [0, len, 0.01], [-w * 0.62, len * 0.56, w * 0.3], [-w * 0.34, len * 0.3]], d, { bevel: Math.min(0.02, d * 0.4), bseg: 1, steps: 2 });
// Ring segment, a0..a1 clockwise from 12 o'clock.
export const arcPts = (r0, r1, a0, a1, n = 9) => { const o = []; for (let i = 0; i <= n; i++) { const a = mix(a0, a1, i / n); o.push([Math.sin(a) * r1, Math.cos(a) * r1, i % n ? 0 : 0.04]); } for (let i = n; i >= 0; i--) { const a = mix(a0, a1, i / n); o.push([Math.sin(a) * r0, Math.cos(a) * r0, i % n ? 0 : 0.04]); } return o.reverse(); };
export const disc = (r, z0, z1, seg = 28, bevel = 0.03) => lathe([[r, z0], [r, z1, bevel], [0, z1]], { seg, fillet: bevel, steps: 2 }).rotateX(Math.PI / 2); // round plate facing +Z

// Flat line on the ground between the posts: a navy slat with a cream top; put(x, y, n) lays the inlay on it, one per `pitch` metres.
export function floorLine(m, w, d, pitch, put) {
  m.add(rbox(w, 0.045, d, 0.02, { seg: 1 }), enamel(), { tone: NAVY }); m.add(tile(w - 0.1, d - 0.1, 0.012, 0.01), enamel(), { p: [0, 0.044, 0], r: [-Math.PI / 2, 0, 0], tone: CREAM });
  const n = Math.max(1, Math.round((w - 0.1) / pitch)), p = (w - 0.1) / n; for (let i = 0; i < n; i++) put(-(w - 0.1) / 2 + (i + 0.5) * p, 0.055, p, i);
}
export const flat = (pts, d = 0.012) => { const p = []; for (let i = 1; i < pts.length - 1; i++) p.push(pts[0][0], pts[0][1], d, pts[i][0], pts[i][1], d, pts[i + 1][0], pts[i + 1][1], d); return soup(p, 0.9); };
// Solid shapes of an arch: feet, posts, sloping corners, top.
export function archBoxes(H, top, r, th, d, foot = [0.76, 0.46, 0.86]) {
  r = Math.min(r, H - 0.02); const o = [], q = r * Math.SQRT1_2, a = r * 0.414, k = Math.SQRT1_2 * th / 2;
  for (const s of [-1, 1]) o.push({ type: 'box', size: foot, pos: [s * H, 0, 0], note: 'foot' }, { type: 'box', size: [th, top - r + a * 0.6, d], pos: [s * H, 0, 0], note: 'post' }, { type: 'box', size: [r * 0.95, th, d], pos: [s * (H - r + q * 0.97 - k), top - r + q * 0.97 - k, 0], rot: [0, 0, -s * Math.PI / 4], note: 'corner' });
  o.push({ type: 'box', size: [Math.max(0.2, 2 * (H - r) + a * 1.2), th, d], pos: [0, top - th / 2, 0], note: 'arch' }); return o;
}

// ---- numerals: fat rounded strokes on a 6 x 10 grid, so they look the same on every machine
const GL = { 0: 'E3,5,2.6,4.6', 1: 'M1,2.4 L3.5,.4 L3.5,9.6', 2: 'M.6,3 C.6,-.5 5.6,-.5 5.4,3 C5.3,5 1.5,7 .5,9.6 L5.6,9.6', 3: 'M.7,1.3 C2,-.3 5.3,0 5.2,2.6 C5.1,4.4 3.5,4.7 2.4,4.7 C4,4.7 5.6,5.4 5.6,7.2 C5.6,10.2 1.8,10.3 .4,8.4', 4: 'M4.3,9.6 L4.3,.4 L.3,6.8 L5.9,6.8', 5: 'M5.2,.4 L1.2,.4 L.8,4.5 C2.5,3.4 5.6,3.8 5.6,6.7 C5.6,10.3 1.5,10.2 .4,8.5', 6: 'M4.8,.5 C2,1.4 .4,4 .4,6.7 C.4,10.6 5.6,10.5 5.6,6.9 C5.6,3.5 1.4,3.4 .5,6.2', 7: 'M.4,.4 L5.6,.4 C4,3 2.5,6 2.2,9.6', 8: 'E3,2.6,2.1,2.2 E3,7.2,2.6,2.4', 9: 'M1.2,9.5 C4,8.6 5.6,6 5.6,3.3 C5.6,-.6 .4,-.5 .4,3.1 C.4,6.5 4.6,6.6 5.5,3.8', '-': 'M.8,5 L5.2,5', '+': 'M.6,5 L5.4,5 M3,2.6 L3,7.4', ':': 'M1,3 L1,3.01 M1,7.6 L1,7.61', '.': 'M1,9.3 L1,9.31' };
const wide = (c) => (c === ':' || c === '.' ? 2 : 6);
export function drawTime(g, text, cx, cy, h, color, { maxW = Infinity, bold = 1.7, card = null } = {}) {
  text = String(text); const gap = card ? 3.4 : 2.5, W = [...text].reduce((s, c) => s + wide(c) + gap, -gap); let k = h / 10; if (W * k > maxW) k = maxW / W; let x = cx - W * k / 2; g.save(); g.lineCap = g.lineJoin = 'round';
  for (const c of text) {
    const w = wide(c); if (card && w > 2) { g.fillStyle = card; g.beginPath(); g.roundRect(x - 1.35 * k, cy - 7.1 * k, (w + 2.7) * k, 14.2 * k, 1.4 * k); g.fill(); g.fillStyle = 'rgba(80,40,90,0.13)'; g.beginPath(); g.roundRect(x - 1.35 * k, cy, (w + 2.7) * k, 7.1 * k, 1.4 * k); g.fill(); }
    g.strokeStyle = card && w === 2 ? card : color; g.lineWidth = bold * k * (w === 2 ? 1.35 : 1); g.beginPath(); const X = (v) => x + v * k, Y = (v) => cy + (v - 5) * k;
    for (const s of (GL[c] || '').split(' ').join(',').replace(/,([MLE])/g, ' $1').split(' ')) {
      let q = s.slice(1).replace(/C/g, '').split(',').map(Number); const parts = s.split('C');
      if (s[0] === 'E') { g.moveTo(X(q[0] + q[2]), Y(q[1])); g.ellipse(X(q[0]), Y(q[1]), q[2] * k, q[3] * k, 0, 0, TAU); continue; }
      q = parts[0].slice(1).split(',').filter(Boolean).map(Number); s[0] === 'M' ? g.moveTo(X(q[0]), Y(q[1])) : g.lineTo(X(q[0]), Y(q[1]));
      for (const c3 of parts.slice(1)) { const b = c3.split(',').filter(Boolean).map(Number); g.bezierCurveTo(X(b[0]), Y(b[1]), X(b[2]), Y(b[3]), X(b[4]), Y(b[5])); }
    }
    g.stroke(); if (card && w > 2) { g.fillStyle = 'rgba(43,58,134,0.55)'; g.fillRect(x - 1.35 * k, cy - 0.22 * k, (w + 2.7) * k, 0.44 * k); } x += (w + gap) * k;
  }
  g.restore();
}
// 83.46 -> 1:23.4, one decimal: few, big numerals. No time: dashes.
export const fmt = (t) => { if (t == null || !Number.isFinite(+t)) return '-:--.-'; const d = Math.floor(+t * 10 + 1e-6), m = Math.floor(d / 600), s = d % 600; return `${m}:${String(Math.floor(s / 10)).padStart(2, '0')}.${s % 10}`; };
export const fmtDelta = (t) => { const a = Math.abs(t); return (t > 0 ? '+' : '-') + (a < 60 ? (Math.round(a * 10) / 10).toFixed(1) : fmt(a)); };
export { clamp, mix, loft };

// A picture the game can redraw (a time): one canvas per model. draw(g, w, h) paints it; call screen.redraw(fn) to change it.
export function screen(px, py, draw, glow = 0.35) {
  if (typeof document === 'undefined') return { mat: M(NAVYD), redraw() {} };
  const c = document.createElement('canvas'); c.width = px; c.height = py; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ map: t, vertexColors: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow }), redraw = (fn) => { const g = c.getContext('2d'); g.clearRect(0, 0, px, py); fn(g, px, py); t.needsUpdate = true; }; redraw(draw); return { mat, redraw };
}
