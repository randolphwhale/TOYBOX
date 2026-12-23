import { THREE, V3, TAU, rng, paint, picture } from '../worldkit.js';
import { blend } from './_gates_craft.js';
// Painted sheets of the Level Link Door: timber for the frame, gloss paint for the leaf, clouds for the way through.
const hx = (c) => '#' + new THREE.Color(c).getHexString(), rgba = (c, a) => { const n = new THREE.Color(c).getHex(); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
// a darker, hue-shifted and a lighter version of any main colour: shade leans to plum, light leans to warm cream
export const deep = (c, k) => { const q = new THREE.Color(c), h = {}; q.getHSL(h); return blend(q.clone().setHSL(h.h, Math.min(1, h.s * 1.02), h.l * (1 - 0.62 * k)).getHex(), 0x4a1c4e, k * 0.4); };
export const lift = (c, k) => { const q = new THREE.Color(c), h = {}; q.getHSL(h); const d = (h.h * 360 - 52 + 540) % 360 - 180; return q.setHSL((h.h - Math.sign(d) * Math.min(Math.abs(d), (h.h < 0.12 || h.h > 0.9 ? 15 : 26) * k) / 360 + 1) % 1, Math.min(1, h.s * (1 + 0.15 * k)), h.l + (1 - h.l) * k * 0.62).getHex(); };
const line = (g, pts, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const clip = (g, path, fn) => { g.save(); path(); g.clip(); fn(); g.restore(); };

// ------------------------------------------------------------------ fitting a picture on a part
// Every face of a part takes a whole region of the sheet, chosen by the way it looks. `turn` lays an upright region along the part.
export function fit(g, S, map) {
  if (g.index) g = g.toNonIndexed(); g.computeBoundingBox(); const b = g.boundingBox, s = b.getSize(V3()), p = g.attributes.position, uv = new Float32Array(p.count * 2), A = V3(), B = V3(), C = V3();
  for (let i = 0; i < p.count; i += 3) {
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); const f = B.clone().sub(A).cross(C.clone().sub(A)), ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    const k = az >= ax * 0.98 && az >= ay * 0.98 ? 'z' : ax >= ay ? 'x' : 'y', [r, turn] = map[k + (f[k] > 0 ? '+' : '-')] || map[k];
    [A, B, C].forEach((q, j) => { let u = k === 'x' ? (q.z - b.min.z) / s.z : (q.x - b.min.x) / s.x, v = k === 'y' ? (q.z - b.min.z) / s.z : (b.max.y - q.y) / s.y; if (turn) [u, v] = [v, u];
      uv[(i + j) * 2] = (r[0] + 1 + u * (r[2] - 2)) / S; uv[(i + j) * 2 + 1] = 1 - (r[1] + 1 + v * (r[3] - 2)) / S; });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// ------------------------------------------------------------------ timber
export const T = { S: 512, lintel: [0, 0, 512, 116], post: [0, 120, 72, 392], side: [76, 120, 90, 392], step: [170, 120, 342, 166], foot: [170, 290, 120, 110], plain: [456, 290, 54, 110], corbel: [294, 290, 90, 110], end: [388, 290, 60, 60], rail: [170, 404, 342, 50], jamb: [170, 458, 342, 54] };
const W = { hi: 0xffd690, lt: 0xf0ab58, mid: 0xdf9240, lo: 0xb5642a, dk: 0x82401f, ink: 0x5a271c };
// one piece of timber: lit edge, body, broad grain running its length, darker toward the ends
function timber(g, [x, y, w, h], seed, { tone = 0, edge = 3, ends = 0.3, n = 9 } = {}) {
  const c = (k) => (tone < 0 ? deep(W[k], -tone) : tone > 0 ? lift(W[k], tone) : W[k]), up = h > w, L = up ? h : w, D = up ? w : h, R = rng(seed);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); if (!up) { g.transform(0, 1, 1, 0, 0, 0); } // now: x across, y along
  const q = g.createLinearGradient(0, 0, D, 0); for (const [t, k] of [[0, 'lt'], [0.16, 'lt'], [0.5, 'mid'], [0.86, 'mid'], [1, 'lo']]) q.addColorStop(t, hx(c(k))); g.fillStyle = q; g.fillRect(0, 0, D, L); g.lineCap = 'round';
  for (let i = 0; i < n; i++) { // long tapering brush strokes
    const X = D * (0.1 + 0.8 * ((i + R() * 0.7) / n)), Y = R() * L * 0.8, l = L * (0.25 + R() * 0.45), k = D * (0.025 + R() * 0.05), b = (R() - 0.5) * D * 0.12, dark = i % 3 !== 1;
    g.fillStyle = rgba(c(dark ? 'lo' : 'hi'), dark ? 0.42 : 0.38); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + b + k, Y + l / 2, X, Y + l); g.quadraticCurveTo(X + b - k, Y + l / 2, X, Y); g.fill();
  }
  for (const s of [0, 1]) { const e = g.createLinearGradient(0, s ? L : 0, 0, s ? L - D * 1.1 : D * 1.1); e.addColorStop(0, rgba(c('dk'), ends)); e.addColorStop(1, rgba(c('dk'), 0)); g.fillStyle = e; g.fillRect(0, 0, D, L); }
  g.fillStyle = rgba(c('hi'), 0.95); g.fillRect(0, 0, edge, L); g.fillStyle = rgba(c('hi'), 0.6); g.fillRect(D - edge, 0, edge, L);
  g.restore();
}
export const frameTex = () => paint('link_door:frame', T.S, T.S, 0, (g) => {
  g.fillStyle = hx(W.mid); g.fillRect(0, 0, T.S, T.S);
  timber(g, T.lintel, 3, { n: 12, ends: 0.35 }); timber(g, T.post, 11, { n: 8 }); timber(g, T.side, 21, { n: 9, tone: -0.1 }); 
  { const [x, y, w] = T.lintel, q = g.createLinearGradient(0, y, 0, y + 50); q.addColorStop(0, rgba(W.dk, 0.75)); q.addColorStop(1, rgba(W.dk, 0)); g.fillStyle = q; g.fillRect(x, y, w, 50); } // under the cornice
  // one long sunk channel on the face of the casing, a broader one on its side
  for (const [[x, y, w, h], m, t, b, r] of [[T.post, 23, 34, 34, 11], [T.side, 22, 84, 66, 9]]) {
    const a = [x + m, y + t, w - 2 * m, h - t - b]; g.fillStyle = rgba(W.lo, 0.75); rr(g, ...a, r); g.fill();
    clip(g, () => rr(g, ...a, r), () => { g.lineWidth = 7; g.strokeStyle = rgba(W.ink, 0.5); rr(g, a[0] - 2, a[1] - 1, a[2] + 8, a[3] + 9, r + 1); g.stroke(); });
    g.lineWidth = 2; g.strokeStyle = rgba(W.hi, 0.85); g.beginPath(); g.moveTo(a[0] + r, a[1] + a[3] + 1.5); g.lineTo(a[0] + a[2] - r, a[1] + a[3] + 1.5); g.quadraticCurveTo(a[0] + a[2] + 1.5, a[1] + a[3] + 1.5, a[0] + a[2] + 1.5, a[1] + a[3] - r); g.lineTo(a[0] + a[2] + 1.5, a[1] + 12); g.stroke();
  }
  const [sx, sy, sw, sh] = T.step; for (let i = 0; i < 4; i++) timber(g, [sx, sy + i * sh / 4, sw, sh / 4], 51 + i * 7, { tone: i % 2 ? -0.32 : -0.24, edge: 2, n: 5, ends: 0.15 }); for (let i = 1; i < 4; i++) { g.fillStyle = rgba(W.ink, 0.8); g.fillRect(sx, sy + i * sh / 4 - 2, sw, 3); }
  { const [x, y, w, h] = T.jamb, R = rng(41); g.fillStyle = hx(deep(W.lo, 0.12)); g.fillRect(x, y - 2, w, h + 4); for (let i = 0; i < 6; i++) { const X = x + R() * w * 0.6, Y = y + (i + 0.5) / 6 * h, l = w * (0.25 + R() * 0.2); g.fillStyle = rgba(i % 2 ? W.mid : W.dk, 0.22); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + l / 2, Y + 4, X + l, Y); g.quadraticCurveTo(X + l / 2, Y - 3, X, Y); g.fill(); } } // the reveal: plain and darker, so the casing beside it reads alone
  timber(g, T.rail, 71, { tone: -0.35, n: 6, edge: 4 });
  { const [x, y, w, h] = T.foot; timber(g, [x, y, w, h * 0.98], 81, { tone: -0.3, n: 7, edge: 3 }); g.fillStyle = rgba(W.hi, 0.6); g.fillRect(x, y, w, 4); const q = g.createLinearGradient(0, y + h, 0, y + h * 0.4); q.addColorStop(0, rgba(W.ink, 0.6)); q.addColorStop(1, rgba(W.ink, 0)); g.fillStyle = q; g.fillRect(x, y, w, h); }
  timber(g, T.plain, 97, { tone: -0.12, n: 5, edge: 2 }); timber(g, T.corbel, 91, { tone: -0.12, n: 5 });
  { const [x, y, w, h] = T.end; g.fillStyle = hx(deep(W.mid, 0.3)); g.fillRect(x, y, w, h); g.lineWidth = 3; for (const r of [8, 17, 26]) { g.strokeStyle = rgba(W.dk, 0.55); g.beginPath(); g.arc(x + w / 2, y + h / 2, r, 0, TAU); g.stroke(); } }
}, { repeat: false });

// ------------------------------------------------------------------ the leaf: joinery is painted on the same plan the geometry is cut from
// plan (metres, x from the hinge, y from the leaf's foot): two raised panels under a half-round window
export const LEAF = { w: 1.82, h: 2.74, t: 0.15, stile: 0.27, mull: 0.2, foot: 0.32, lock: [1.36, 1.68], fan: { x: 0.91, y: 1.68, r: 0.64 } };
export const HOLES = (() => { const { w, stile, mull, foot, lock } = LEAF, a = (w - 2 * stile - mull) / 2; return [[stile, foot, a, lock[0] - foot], [stile + a + mull, foot, a, lock[0] - foot]]; })();
export const D = { S: 512, face: [0, 0, 340, 512], edge: [346, 0, 40, 512], plain: [392, 0, 120, 120] };
export const doorUV = (x, y) => [x / LEAF.w * D.face[2] / D.S, y / LEAF.h];
export const leafTex = (c) => paint('link_door:leaf' + hx(c), D.S, D.S, 0, (g) => {
  const K = D.face[2] / LEAF.w, X = (x) => x * K, Y = (y) => 512 - y * 512 / LEAF.h, dk = deep(c, 0.55), dd = deep(c, 0.95), hi = lift(c, 0.62), lt = lift(c, 0.28), R = rng(8), { w, h, stile, lock, foot, fan, mull } = LEAF;
  g.fillStyle = hx(c); g.fillRect(0, 0, 512, 512); g.lineCap = 'round';
  const brush = (x, y, l, up, col, k) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y); if (up) { g.quadraticCurveTo(x + k, y + l / 2, x + 1, y + l); g.quadraticCurveTo(x - k, y + l / 2, x, y); } else { g.quadraticCurveTo(x + l / 2, y + k, x + l, y + 1); g.quadraticCurveTo(x + l / 2, y - k, x, y); } g.fill(); };
  // brush strokes follow each board: upright on stiles, level on rails
  const board = (x0, y0, x1, y1, n, up) => clip(g, () => { g.beginPath(); g.rect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)); }, () => {
    const x = X(x0), y = Y(y1), ww = X(x1) - x, hh = Y(y0) - y, q = up ? g.createLinearGradient(x, 0, x + ww, 0) : g.createLinearGradient(0, y, 0, y + hh); q.addColorStop(0, rgba(lt, 0.9)); q.addColorStop(0.55, rgba(c, 1)); q.addColorStop(1, rgba(deep(c, 0.18), 1)); g.fillStyle = q; g.fillRect(x, y, ww, hh);
    for (let i = 0; i < n; i++) { const a = (i + 0.3 + R() * 0.4) / n, b = R() * 0.6, l = 0.25 + R() * 0.4; brush(x + (up ? a : b * 0.7) * ww, y + (up ? b * 0.7 : a) * hh, (up ? hh : ww) * (l + 0.25), up, i % 2 ? rgba(lt, 0.5) : rgba(deep(c, 0.28), 0.34), 2.5 + R() * 3); } });
  const mid = w / 2; board(0, 0, w, foot, 5, false); board(0, lock[0], w, h, 11, false); board(mid - mull / 2, foot, mid + mull / 2, lock[0], 4, true); board(0, 0, stile, h, 6, true); board(w - stile, 0, w, h, 6, true);
  for (const s of [stile, w - stile]) for (const [a, b] of [[0, foot], [lock[0], lock[1] + 0.03], [2.36, h]]) { line(g, [[X(s), Y(a)], [X(s), Y(b)]], rgba(dd, 0.6), 2.5); line(g, [[X(s) + 2.5, Y(a)], [X(s) + 2.5, Y(b)]], rgba(hi, 0.5), 1.5); } // tenon joints
  for (const y of [foot, lock[0]]) line(g, [[X(mid - mull / 2), Y(y)], [X(mid + mull / 2), Y(y)]], rgba(dd, 0.6), 2.5);
  for (const [x, y, a, b] of HOLES) { // sunk ground, then the raised field in the middle of it
    const r = [X(x), Y(y + b), X(x + a) - X(x), Y(y) - Y(y + b)]; g.fillStyle = hx(dk); g.fillRect(...r); const q = g.createLinearGradient(0, r[1], 0, r[1] + 40); q.addColorStop(0, rgba(dd, 0.9)); q.addColorStop(1, rgba(dd, 0)); g.fillStyle = q; g.fillRect(...r);
    const m = 17, f = [r[0] + m, r[1] + m, r[2] - 2 * m, r[3] - 2 * m], v = g.createLinearGradient(0, f[1], 0, f[1] + f[3]); v.addColorStop(0, hx(lift(c, 0.36))); v.addColorStop(0.5, hx(lift(c, 0.1))); v.addColorStop(1, hx(deep(c, 0.12))); g.fillStyle = v; g.fillRect(...f);
    for (let i = 0; i < 6; i++) brush(f[0] + (i + 0.5) / 6 * f[2], f[1] + 6 + R() * f[3] * 0.35, f[3] * (0.35 + R() * 0.25), true, i % 2 ? rgba(deep(c, 0.3), 0.3) : rgba(hi, 0.4), 2.5 + R() * 2.5);
    g.fillStyle = rgba(hi, 0.95); g.fillRect(f[0], f[1], f[2], 3); g.fillStyle = rgba(hi, 0.45); g.fillRect(f[0], f[1], 2, f[3]); g.fillRect(f[0] + f[2] - 2, f[1], 2, f[3]); g.fillStyle = rgba(dk, 0.7); g.fillRect(f[0], f[1] + f[3] - 3, f[2], 3); line(g, [[r[0], r[1] + r[3]], [r[0] + r[2], r[1] + r[3]]], rgba(hi, 0.9), 3);
  }
  { // half-round window: a sunrise in the glass
    const cx = X(fan.x), cy = Y(fan.y), r = X(fan.r), q = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r); for (const [t, k] of [[0, '#fff6c8'], [0.35, '#ffe08a'], [0.68, '#ffb765'], [0.9, '#f2906a'], [1, '#b25a72']]) q.addColorStop(t, k);
    clip(g, () => { g.beginPath(); g.arc(cx, cy + 1, r + 1, Math.PI, 0); g.closePath(); }, () => { g.fillStyle = q; g.fillRect(cx - r - 2, cy - r - 2, r * 2 + 4, r + 4); g.fillStyle = 'rgba(255,255,255,0.42)'; for (const [a, b] of [[-0.62, 0.2], [-0.32, 0.07]]) { g.beginPath(); g.moveTo(cx + a * r, cy); g.lineTo(cx + (a + b) * r, cy); g.lineTo(cx + (a + b + 0.62) * r, cy - r); g.lineTo(cx + (a + 0.62) * r, cy - r); g.fill(); } });
    g.lineWidth = 3; g.strokeStyle = rgba(hi, 0.9); g.beginPath(); g.arc(cx, cy, r + 3.5, Math.PI, 0); g.stroke();
  }
  { const [x, y, ww, hh] = D.edge, q = g.createLinearGradient(x, 0, x + ww, 0); q.addColorStop(0, hx(lt)); q.addColorStop(0.3, hx(deep(c, 0.2))); q.addColorStop(1, hx(deep(c, 0.4))); g.fillStyle = q; g.fillRect(x, y, ww, hh); }
  { const [x, y, ww, hh] = D.plain, q = g.createLinearGradient(0, y, 0, y + hh); q.addColorStop(0, hx(lift(c, 0.45))); q.addColorStop(1, hx(c)); g.fillStyle = q; g.fillRect(x, y, ww, hh); }
}, { repeat: false });

// ------------------------------------------------------------------ the sign's default picture: a guiding star
export const emblemTex = (c) => picture('link_door:emblem' + hx(c), 256, 116, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, hx(deep(c, 0.75))); q.addColorStop(0.35, hx(deep(c, 0.4))); q.addColorStop(1, hx(deep(c, 0.2))); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const star = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? r * 0.36 : r; g.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k); } g.closePath(); g.fill(); };
  star(w / 2, h / 2 + 4, 44, rgba(deep(c, 1), 0.6)); star(w / 2, h / 2, 44, '#fff3cf'); for (const s of [-1, 1]) star(w / 2 + s * 74, h / 2, 15, '#ffd766');
});

// ------------------------------------------------------------------ the way through: sunrise over a sea of clouds
export const P = { S: 256, view: [0, 0, 164, 256], spill: [170, 0, 84, 128], pad: [170, 134, 84, 50] };
export const viewTex = (c) => paint('link_door:view' + hx(c), P.S, P.S, 0, (g) => {
  const [, , w, h] = P.view, sy = h * SUN; g.save(); g.beginPath(); g.rect(0, 0, w + 2, h); g.clip();
  const q = g.createLinearGradient(0, 0, 0, h * 0.75); for (const [t, k] of [[0, deep(c, 0.5)], [0.35, c], [0.62, blend(lift(c, 0.55), 0xffa9a0, 0.45)], [0.85, 0xffc79a], [1, 0xfff0c0]]) q.addColorStop(t, hx(k)); g.fillStyle = q; g.fillRect(0, 0, w + 2, h);
  const a0 = g.createRadialGradient(w / 2, sy, 0, w / 2, sy, w * 0.62); a0.addColorStop(0, 'rgba(255,240,196,1)'); a0.addColorStop(0.35, 'rgba(255,214,164,0.75)'); a0.addColorStop(1, 'rgba(255,190,160,0)'); g.fillStyle = a0; g.fillRect(0, 0, w + 2, h);
  // four banks of cloud, near ones cooler and deeper, each with a lit upper rim. Higher at the sides, so they cradle the light
  const bank = (y, rise, r0, top, bot, seed, n) => { const R = rng(seed), L = Array.from({ length: n }, (_, i) => { const x = (i + 0.2 + R() * 0.6) / n * (w + 20) - 10, k = Math.abs(x / w - 0.5) * 2; return [x, y - rise * k * k + (R() - 0.5) * 7, r0 * (0.75 + R() * 0.55)]; });
    const go = (dy, d, st) => { g.fillStyle = st; g.beginPath(); for (const [x, yy, r] of L) { g.moveTo(x + r + d, yy + dy); g.arc(x, yy + dy, r + d, 0, TAU); g.rect(x - r, yy + dy, r * 2, h); } g.fill(); };
    const b = g.createLinearGradient(0, y - rise - r0, 0, y + r0 * 2.6); b.addColorStop(0, hx(top)); b.addColorStop(1, hx(bot)); go(0, 0, hx(blend(top, 0xfffbe8, 0.6))); go(2.5, -0.5, b); };
  bank(h * 0.69, 34, 15, 0xffe2c0, blend(lift(c, 0.6), 0xffb8a8, 0.45), 4, 9); bank(h * 0.78, 40, 19, 0xffeedd, blend(lift(c, 0.5), 0xffb4b8, 0.25), 11, 7); bank(h * 0.89, 32, 23, lift(c, 0.86), blend(c, lift(c, 0.5), 0.5), 23, 6);
  g.restore();
  const [x, y, a, b] = P.spill; g.clearRect(x - 4, y, a + 8, b); g.save(); g.translate(x + a / 2, y); g.scale(a / 2, b); const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, 'rgba(255,226,160,0.62)'); s.addColorStop(0.5, 'rgba(255,214,150,0.28)'); s.addColorStop(1, 'rgba(255,200,150,0)'); g.fillStyle = s; g.fillRect(-1, 0, 2, 1); g.restore();
  { const [x, y, a, b] = P.pad; g.clearRect(x - 4, y - 4, a + 8, b + 8); g.save(); g.translate(x + a / 2, y + b / 2); g.scale(a / 2, b / 2); const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, k] of [[0, 1], [0.62, 0.97], [0.8, 0.6], [1, 0]]) s.addColorStop(t, `rgba(255,${226 + 24 * (1 - t) | 0},${160 + 60 * (1 - t) | 0},${k})`); g.fillStyle = s; g.fillRect(-1, -1, 2, 2); g.restore(); }
}, { repeat: false });
export const SUN = 0.36; // how far down the picture the sun stands
// the sun with a broad, soft crown of light; and a loose ring of stars. Both round, because the game turns them
export const sunTex = () => picture('link_door:sun', 256, 256, (g, S) => {
  const H = S / 2, n = 12; g.translate(H, H);
  for (let i = 0; i < n; i++) { const L = H * (i % 2 ? 0.72 : 0.95), q = g.createRadialGradient(0, 0, 44, 0, 0, L); q.addColorStop(0, 'rgba(255,248,214,0.8)'); q.addColorStop(0.45, 'rgba(255,240,196,0.32)'); q.addColorStop(1, 'rgba(255,236,190,0)'); g.fillStyle = q; g.save(); g.rotate(i / n * TAU); g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.lineTo(L * 0.17, L); g.lineTo(-L * 0.17, L); g.fill(); g.restore(); }
  const c = g.createRadialGradient(0, 0, 40, 0, 0, 66); c.addColorStop(0, 'rgba(255,250,222,0.95)'); c.addColorStop(1, 'rgba(255,244,200,0)'); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 66, 0, TAU); g.fill(); g.fillStyle = '#fffdf0'; g.beginPath(); g.arc(0, 0, 42, 0, TAU); g.fill();
});
// a sawn board with a narrow chamfer: 44 triangles
export function chamf(w, h, d, b = 0.03) {
  const H = [w / 2, h / 2, d / 2], pos = [], at = (ax, v) => { const o = [0, 0, 0]; v.forEach((q, i) => { o[i] = q * (H[i] - (i === ax ? 0 : b)); }); return o; }, mid = V3(), A = V3(), B = V3(), N = V3();
  const poly = (l) => { mid.set(0, 0, 0); l.forEach((q) => mid.add(A.fromArray(q))); N.copy(A.fromArray(l[1]).sub(B.fromArray(l[0]))).cross(A.fromArray(l[2]).sub(B.fromArray(l[0]))); if (N.dot(mid) < 0) l.reverse(); for (let i = 1; i < l.length - 1; i++) pos.push(...l[0], ...l[i], ...l[i + 1]); };
  for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3, c = (x, y, z) => { const o = []; o[a] = x; o[u] = y; o[v] = z; return o; }; for (const s of [1, -1]) { poly([c(s, -1, -1), c(s, 1, -1), c(s, 1, 1), c(s, -1, 1)].map((q) => at(a, q)));
    for (const r of [1, -1]) poly([at(a, c(s, r, -1)), at(a, c(s, r, 1)), at(u, c(s, r, 1)), at(u, c(s, r, -1))]); } }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) poly([0, 1, 2].map((a) => at(a, [x, y, z])));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.translate(0, h / 2, 0); g.computeVertexNormals(); return g;
}
// ------------------------------------------------------------------ small builders
const soup = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
// drop the triangles nobody can see: test(face normal) -> true to remove
export function cull(g, test) {
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, A = V3(), B = V3(), C = V3(), keep = [];
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); if (!test(B.cross(C).normalize())) keep.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const n = a.itemSize, q = new Float32Array(keep.length * n); keep.forEach((i, j) => { for (let c = 0; c < n; c++) q[j * n + c] = a.array[i * n + c]; }); o.setAttribute(k, new THREE.BufferAttribute(q, n)); } return o;
}
const quad = (pos, a, b, c, d, n) => { const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), k = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; k > 0 ? pos.push(...a, ...b, ...c, ...a, ...c, ...d) : pos.push(...a, ...c, ...b, ...a, ...d, ...c); };
// an upright bar with the plan [[x, z], ...], open at both ends (they are buried)
export function prism(L, y0, y1) {
  const pos = [], area = L.reduce((s, [x, z], i) => { const [a, b] = L[(i + 1) % L.length]; return s + x * b - a * z; }, 0);
  L.forEach(([x, z], i) => { const [a, b] = L[(i + 1) % L.length], k = Math.sign(area); quad(pos, [x, y0, z], [a, y0, b], [a, y1, b], [x, y1, z], [(b - z) * k, 0, (x - a) * k]); }); return soup(pos);
}
// a raised field on a panel, seen from one side only
export function field(x, y, w, h, z0, z1, b, f) {
  const pos = [], O = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((p) => [...p, z0 * f]), I = [[x + b, y + b], [x + w - b, y + b], [x + w - b, y + h - b], [x + b, y + h - b]].map((p) => [...p, z1 * f]);
  quad(pos, ...I, [0, 0, f]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(pos, O[i], O[j], I[j], I[i], [0, 0, f]); } return soup(pos);
}
// ------------------------------------------------------------------ gold
export const G = { S: 256, soffit: [0, 0, 256, 6], lip: [0, 8, 256, 16], cove: [0, 26, 256, 30], under: [0, 58, 256, 6], fascia: [0, 66, 256, 44], edge: [0, 112, 256, 6], top: [0, 120, 256, 60], hinge: [0, 184, 60, 72], plate: [64, 184, 28, 72], rim: [96, 184, 70, 72], ball: [170, 184, 40, 72], pin: [214, 184, 42, 72] };
// The gilded cornice: one moulding run round the head and mitred at the corners. Lip, slope, tall fascia, thin top edge.
export function cornice(half, z0) {
  const run = [[0, 0, 'soffit'], [0.032, 0, 'lip'], [0.032, 0.035, 'cove'], [0.076, 0.078, 'under'], [0.1, 0.078, 'fascia'], [0.1, 0.152, 'edge'], [0.082, 0.17, 'top']], pos = [], uv = [];
  const line = (o, u) => { const R = half.map(([x, y], i) => [x + (i ? u * 0.445 : o), y + u]); return [...R.map(([x, y]) => [-x, y]), ...R.reverse()]; };
  const put = (a, b, c, d, n, r, ua, ub, va = 0, vb = 1) => { const k = pos.length; quad(pos, a, b, c, d, n); const U = (t) => (r[0] + 1 + t * (r[2] - 2)) / G.S, V = (t) => 1 - (r[1] + 1 + t * (r[3] - 2)) / G.S, m = [[a, ua, va], [b, ub, va], [c, ub, vb], [d, ua, vb]]; for (let i = k; i < pos.length; i += 3) { const h = m.find(([q]) => q[0] === pos[i] && q[1] === pos[i + 1] && q[2] === pos[i + 2]); uv.push(U(h[1]), V(h[2])); } };
  const X = (x) => x / 3.4 + 0.5;
  run.forEach(([o, u, name], i) => {
    const r = G[name], L = line(o, u), z = z0 + o;
    if (name === 'top') { for (let j = 0; j < L.length - 1; j++) put([...L[j], -z], [...L[j + 1], -z], [...L[j + 1], z], [...L[j], z], [0, 1, 0], r, X(L[j][0]), X(L[j + 1][0])); return; }
    const [o2, u2] = run[i + 1], H = line(o2, u2), w = z0 + o2, no = u2 - u, nu = o - o2;
    for (const f of [1, -1]) { for (let j = 0; j < L.length - 1; j++) put([...L[j], z * f], [...L[j + 1], z * f], [...H[j + 1], w * f], [...H[j], w * f], [0, nu, no * f], r, X(L[j][0]), X(L[j + 1][0]), 1, 0);
      const e = f > 0 ? L.length - 1 : 0; put([...L[e], z], [...L[e], -z], [...H[e], -w], [...H[e], w], [no * f, nu, 0], r, 0.34, 0.6, 1, 0); }
  });
  const g = soup(pos); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// Final colours: the light goes to cream, the shade to orange and brown, never to grey. Each strip is one face of the moulding.
const Au = { hi: '#ffea94', lt: '#ffd550', mid: '#ffc02e', lo: '#f09a26', dk: '#cb6f20', ink: '#8c4218' };
export const goldTex = () => paint('link_door:gold', G.S, G.S, 0, (g) => {
  g.fillStyle = Au.mid; g.fillRect(0, 0, G.S, G.S);
  const ramp = (q, st) => { st.forEach(([t, k]) => q.addColorStop(t, Au[k])); return q; }, down = ([x, y, w, h], ...st) => { g.fillStyle = ramp(g.createLinearGradient(0, y, 0, y + h), st); g.fillRect(x, y - 1, w, h + 2); };
  down(G.soffit, [0, 'ink'], [1, 'ink']); down(G.under, [0, 'ink'], [1, 'ink']); down(G.edge, [0, 'hi'], [1, 'hi']);
  down(G.lip, [0, 'lt'], [0.4, 'mid'], [1, 'lo']); down(G.cove, [0, 'ink'], [0.3, 'dk'], [1, 'lo']);
  down(G.fascia, [0, 'mid'], [0.2, 'mid'], [0.26, 'hi'], [0.42, 'hi'], [0.48, 'mid'], [0.8, 'lo'], [1, 'dk']); // the painted band of light
  { const [x, y, w, h] = G.top; down(G.top, [0, 'lt'], [0.06, 'lt'], [0.1, 'mid'], [0.9, 'mid'], [0.94, 'lt'], [1, 'lt']); g.fillStyle = 'rgba(255,236,150,0.5)'; for (const [a, k] of [[40, 14], [118, 22], [150, 7], [214, 12]]) { g.beginPath(); g.moveTo(x + a, y); g.lineTo(x + a + k, y); g.lineTo(x + a + k - 14, y + h); g.lineTo(x + a - 14, y + h); g.fill(); } }
  // hinge leaf and lock plate: a bright edge, a falling tone, a sunk line and two screws
  const plate = ([x, y, w, h], S) => { g.fillStyle = ramp(g.createLinearGradient(x, y, x + w * 0.5, y + h), [[0, 'lt'], [0.4, 'mid'], [1, 'lo']]); g.fillRect(x, y, w, h); g.lineWidth = 4; g.strokeStyle = Au.lt; g.strokeRect(x + 3, y + 3, w - 6, h - 6); g.lineWidth = 2; g.strokeStyle = Au.dk; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
    for (const [a, b, r] of S) { g.fillStyle = Au.ink; g.beginPath(); g.arc(x + a, y + b, r, 0, TAU); g.fill(); g.fillStyle = Au.lt; g.beginPath(); g.arc(x + a - 0.7, y + b - 0.9, r - 1.8, 0, TAU); g.fill(); line(g, [[x + a - r * 0.6, y + b + r * 0.4], [x + a + r * 0.5, y + b - r * 0.7]], Au.ink, 2); } };
  plate(G.hinge, [[40, 19, 7.5], [40, 53, 7.5]]); plate(G.plate, []);
  down(G.rim, [0, 'hi'], [0.1, 'hi'], [0.25, 'mid'], [0.7, 'lo'], [1, 'dk']); down(G.ball, [0, 'lt'], [0.45, 'mid'], [0.75, 'lo'], [1, 'dk']);
  { const [x, y, w, h] = G.pin; g.fillStyle = ramp(g.createLinearGradient(x, 0, x + w, 0), [[0, 'lo'], [0.25, 'mid'], [0.36, 'hi'], [0.5, 'hi'], [0.62, 'mid'], [1, 'dk']]); g.fillRect(x, y, w, h); }
}, { repeat: false });
