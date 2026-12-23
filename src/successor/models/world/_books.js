// Plump toy books and the honey pine they stand on. Shared by the bookcase and the lectern; any piece that needs a book may import it.
import { THREE, M, V3, TAU, paint, rng, extrude, mergeGeos, smooth, metreUV } from '../worldkit.js';

export const PINE = 0xffcd82, CREAM = 0xfff1d2, GILT = 0xffcf4a, PAGE = 0xfff3d4;
// honeyed pine: a few broad soft grain lines along V, and one gentle knot. 1 m
const grain = () => paint('honey_pine', 256, 256, 1, (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); const q = rng(11); g.lineCap = 'round'; const K = [150, 96];
  for (let i = 0; i < 15; i++) { const x0 = (i + q() * 0.5) * w / 15, d = x0 - K[0]; g.strokeStyle = i % 3 ? `rgba(206,122,52,${0.13 + q() * 0.13})` : 'rgba(255,255,255,0.8)'; g.lineWidth = 3 + q() * 6; g.beginPath(); for (let y = 0; y <= h; y += 6) { const n = Math.exp(-(((y - K[1]) / 34) ** 2)); g.lineTo(x0 + Math.sin(y / h * TAU + i * 0.7) * 3 + Math.sign(d) * n * 15 * Math.exp(-Math.abs(d) / 26), y); } g.stroke(); }
  g.fillStyle = 'rgba(206,122,52,0.42)'; g.beginPath(); g.ellipse(K[0], K[1], 6, 12, 0, 0, TAU); g.fill(); g.filter = 'blur(1.2px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none'; });
export const pine = () => M(PINE, { tex: grain(), kind: 'gloss', reflect: 0.02, glow: 0.18, emissive: 0xc87a34 });
export const cloth = () => M(0xffffff, { tex: 'paint', glow: 0.12, emissive: 0xffd9a8 }); // white: every book colour is a vertex tone, so a whole shelf is one draw
export const BOOK = { cherry: 0xf0525a, coral: 0xff8a66, honey: 0xffc638, leaf: 0x6cc452, mint: 0x7fdcbc, sky: 0x5cb8f2, berry: 0x5b76e6, plum: 0xa270dc, rose: 0xff8db4, cream: 0xffe9bd };

const paintGeo = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const upright = (g, h) => g.rotateX(Math.PI / 2).translate(0, h / 2, 0); // outline (x, front) pushed along the height

// A strip lying round the spine between two heights: gilt bands, title patches. `half` = how far round the spine it reaches (0..1)
function wrap(sp, y0, y1, out, half = 1, n = 4) {
  const pos = [], P = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n * 2 - 1) * half, x = Math.sin(a * Math.PI / 2), z = Math.cos(a * Math.PI / 2); return [x * (sp.w / 2 + out), -sp.b + z * (sp.b + out)]; }), e = out * 0.7, I = P.map(([x, z]) => [x * 0.96, z - out * 1.6]);
  const q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) { const [a, b, c, d] = [P[i], P[i + 1], I[i], I[i + 1]];
    q([a[0], y0 + e, a[1]], [b[0], y0 + e, b[1]], [b[0], y1 - e, b[1]], [a[0], y1 - e, a[1]]);
    q([a[0], y1 - e, a[1]], [b[0], y1 - e, b[1]], [d[0], y1, d[1]], [c[0], y1, c[1]]); q([c[0], y0, c[1]], [d[0], y0, d[1]], [b[0], y0 + e, b[1]], [a[0], y0 + e, a[1]]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, 0.4);
}
// Closed book standing up, spine to the front (+Z, spine tip at z = 0), centred on x, on y = 0.
// look: 0 two gilt bands, 1 a title patch, 2 broad band low, 3 three thin bands
export function closedBook({ w = 0.08, h = 0.32, d = 0.24, color = BOOK.cherry, trim = GILT, look = 0 } = {}) {
  const t = Math.min(0.02, w * 0.24), b = Math.min(0.034, w * 0.36), arc = []; for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI; arc.push([Math.cos(a) * w / 2, -b + Math.sin(a) * b, 0]); }
  const U = [[-w / 2, -d, 0], [-w / 2 + t, -d, 0], [-w / 2 + t, -b - 0.004, 0], [w / 2 - t, -b - 0.004, 0], [w / 2 - t, -d, 0], [w / 2, -d, 0], ...arc];
  const list = [paintGeo(upright(extrude(U, h, { bevel: 0.0085, bseg: 1, round: 0, steps: 0 }), h), color)];
  const pages = new THREE.BoxGeometry(w - 2 * t + 0.002, h - 0.04, d - b - 0.012).translate(0, h / 2, -b - (d - b - 0.012) / 2); list.push(paintGeo(metreUV(pages), PAGE));
  const sp = { w, b }, B = (y0, y1, half, c = trim) => list.push(paintGeo(wrap(sp, y0 * h, y1 * h, 0.005, half), c));
  if (look === 0) { B(0.14, 0.21); B(0.79, 0.86); } else if (look === 1) { B(0.52, 0.82, 0.78); } else if (look === 2) { B(0.12, 0.32); } else { B(0.12, 0.17); B(0.72, 0.77); B(0.83, 0.88); }
  return mergeGeos(list);
}
// Lay a row of books along a shelf. x runs from `x0` in direction `dir`; items: { w, h, d?, color, look, lean? (radians, towards the books before it), push? }.
// Leaning books really touch: foot on the board, head on the neighbour. Returns [{ geo, p, r }] for Model.add.
export function row(items, { x0, dir = 1, y, z, hp = 1 }) {
  let x = 0; const out = [];
  for (const it of items) { const a = it.lean || 0, w = it.w, h = it.h, s = Math.sin(a), c = Math.cos(a);
    const foot = a ? x + (h * c <= hp ? h * s : hp * Math.tan(a)) : x, cx = foot + w / 2 * c, cy = w / 2 * s; // near bottom corner sits at `foot`
    out.push({ geo: closedBook(it), p: [x0 + dir * cx, y + cy, z + (it.push || 0)], r: [0, 0, dir * a] }); x = foot + w * c + 0.004; hp = h * c; }
  return out;
}
// A pile of books lying flat, spines to the front. items bottom to top, each may twist (yaw) and slide.
export function pile(items, { x, y, z }) {
  return items.map((it) => { const yaw = it.yaw || 0, k = it.h / 2, q = V3(k, 0, 0).applyAxisAngle(V3(0, 1, 0), yaw); y += it.w; return { geo: closedBook(it), p: [x + (it.dx || 0) + q.x, y - it.w / 2, z + q.z + (it.push || 0)], r: [0, yaw, Math.PI / 2] }; });
}
