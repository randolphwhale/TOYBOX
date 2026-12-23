// Crumble Block: a giant crimped butter biscuit with a jam layer, snapped into fat puzzle pieces. Every piece is a node ('chunk0'...),
// pivot in its own middle, so the game can shake it, drop it and pop it back. 'crumbs' is the little shower that falls while it shakes.
import { Model, M, V2, V3, TAU, THREE, rng, clamp, mix, sstep, smooth, metreUV, paint, softBlobs, roundPath, lump } from '../worldkit.js';

const H = 0.5, LOBE = 0.36, EAR = 0.24;
const CRUST = new THREE.Color(0xffdc8c), TOAST = new THREE.Color(0xec9a3c), CRUMB = new THREE.Color(0xffe59c), DEEP = new THREE.Color(0xff9d48), JAM = new THREE.Color(0xf0406a), HOLE = new THREE.Color(0xb8692a);
// baked dough: warm soft clouds and a few big pale and toasted flecks. 1.6 m a tile
const dough = () => M(0xffffff, { tex: paint('biscuit', 256, 256, 1.6, (g, w, h) => { g.fillStyle = '#fdf7ec'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 31, 26, 24, 60, ['#e8b878', '#ffffff'], 0.26); softBlobs(g, w, h, 17, 70, 4, 9, ['#c98a48', '#ffffff', '#ffffff'], 0.42); }) });

// [inset from the outline, height, layer]: lower biscuit, jam squeezed out between, upper biscuit
const SIDE = [[0.07, 0, 0], [0.005, 0.045, 0], [0.005, 0.15, 0], [0.055, 0.19, 0], [0.025, 0.225, 1], [0.025, 0.28, 1], [0.055, 0.305, 1], [0, 0.345, 0], [0, 0.43, 0], [0.03, 0.482, 0], [0.09, H, 0]];

const sizeOf = (o = {}) => { const s = o.size || [2, H, 2]; return [Math.max(0.8, s[0]), Math.max(0.8, s[2])]; };
// crimped edge: how far the outline steps in at x along a side of length L (corner "ears", then even lobes)
const lobes = (L) => { const n = Math.max(1, Math.round((L - 2 * EAR) / LOBE)); return { n, p: (L - 2 * EAR) / n }; };
const crimp = (x, L) => { const { p } = lobes(L), q = x + L / 2 - EAR; let e; if (q < 0) e = 1 + q / EAR; else if (q > L - 2 * EAR) e = 1 - (q - (L - 2 * EAR)) / EAR; else e = Math.abs(Math.cos(Math.PI * q / p)); return 0.075 * e * Math.sqrt(e); };
const crimpStops = (L, few) => { const { n, p } = lobes(L), o = []; for (let i = 0; i <= n; i++) { o.push(-L / 2 + EAR + i * p); if (i < n) for (const q of few ? [0.3, 0.7] : [0.25, 0.5, 0.75]) o.push(-L / 2 + EAR + (i + q) * p); } return o; };

// The slab cut into rows, each row cut into pieces; neighbours share the same wavy cracks. -> [{ pts: [[x, z, outer]...], c: [x, z] }]
function cut(w, d, seed = 4) {
  const R = rng(seed), pitch = Math.max(1, Math.sqrt(w * d / 11)), nz = Math.max(1, Math.round(d / pitch)), nx = Math.max(nz === 1 ? 2 : 1, Math.round(w / pitch));
  const wave = (a, l) => { const p = R() * TAU, q = R() * TAU; return (t) => a * Math.sin(t * TAU / l + p) + a * 0.42 * Math.sin(t * TAU / (l * 0.41) + q); };
  const rows = []; for (let k = 0; k <= nz; k++) { const z0 = -d / 2 + d * k / nz, f = wave(0.085, 1.25); rows.push(k === 0 ? { out: 1, f: (x) => -d / 2 + crimp(x, w) } : k === nz ? { out: 1, f: (x) => d / 2 - crimp(x, w) } : { f: (x) => z0 + f(x) }); }
  const step = pitch > 1.2 ? 0.24 : 0.15, pieces = [];
  const stops = (a, b, out, L) => { const l = [a]; if (out) { for (const s of crimpStops(L, pitch > 1.2)) if (s > a + 0.03 && s < b - 0.03) l.push(s); } else { const n = Math.max(2, Math.round((b - a) / step)); for (let i = 1; i < n; i++) l.push(mix(a, b, i / n)); } l.push(b); return l; };
  for (let k = 0; k < nz; k++) {
    const A = rows[k], B = rows[k + 1], n = nx + (nz > 1 && (k + nz) % 2 ? 1 : 0), cuts = [];
    for (let i = 0; i <= n; i++) { const x0 = -w / 2 + w * i / n + (R() - 0.5) * 0.22 * w / n, f = wave(0.07, 1.05); cuts.push(i === 0 ? { out: 1, f: (z) => -w / 2 + crimp(z, d), x: -w / 2 } : i === n ? { out: 1, f: (z) => w / 2 - crimp(z, d), x: w / 2 } : { f: (z) => x0 + f(z), x: x0 }); }
    // where a cut meets a row crack; true corners stay square and get rounded below
    const meet = (c, r) => { if (c.out && r.out) return [c.x * (1 - 0.06 / w), (r === rows[0] ? -d / 2 : d / 2) * (1 - 0.06 / d)]; let x = c.x, z = 0; for (let i = 0; i < 6; i++) { z = r.f(x); x = c.f(z); } return [x, z]; };
    for (let i = 0; i < n; i++) {
      const L = cuts[i], Q = cuts[i + 1], p = [meet(L, B), meet(Q, B), meet(Q, A), meet(L, A)], o = [];
      const run = (a, b, along, out, len, f) => { const t = stops(Math.min(a[along], b[along]), Math.max(a[along], b[along]), out, len); if (a[along] > b[along]) t.reverse(); t.slice(0, -1).forEach((s, j) => { const q = j ? (along ? [f(s), s] : [s, f(s)]) : a; o.push([q[0], -q[1], j ? 0 : 1, out ? 1 : 0]); }); };
      run(p[0], p[1], 0, B.out, w, B.f); run(p[1], p[2], 1, Q.out, d, Q.f); run(p[2], p[3], 0, A.out, w, A.f); run(p[3], p[0], 1, L.out, d, L.f);
      // round the four corners; big soft ears outside, small ones at the breaks
      const m = o.length, pts = []; o.forEach((q, j) => { const prev = o[(j - 1 + m) % m]; if (!q[2]) return pts.push([q[0], q[1], q[3]]); const ear = q[3] && prev[3], c = roundPath([prev, [q[0], q[1], ear ? 0.2 : 0.06], o[(j + 1) % m]].map((e, h) => (h === 1 ? e : [e[0], e[1], 0])), 0, ear ? 4 : 2, false).slice(1, -1); for (const e of c) pts.push([e[0], e[1], q[3] || prev[3]]); });
      pieces.push(pts);
    }
  }
  // the nibble: somebody could not wait. A toothy bite out of the front right corner.
  const bx = w / 2, by = -d / 2, br = Math.min(0.44, 0.66 * Math.min(d / nz, w / (nx + (nz > 1 ? 1 : 0))));
  const teeth = (a) => br - br * 0.18 * (1 - Math.abs(Math.cos((a - Math.PI * 0.75) * 3.6))), far = (q) => Math.hypot(q[0] - bx, q[1] - by) - teeth(Math.atan2(q[1] - by, q[0] - bx));
  pieces.forEach((pts, i) => {
    const n = pts.length, k = pts.findIndex((q, j) => far(q) < 0 && far(pts[(j - 1 + n) % n]) >= 0); if (k < 0) return;
    const L = pts.map((_, j) => pts[(k + j) % n]), e = L.findIndex((q) => far(q) >= 0), rest = L.slice(e), ang = (q) => (Math.atan2(q[1] - by, q[0] - bx) + TAU) % TAU, a0 = ang(rest[rest.length - 1]), a1 = ang(rest[0]), arc = [];
    for (let j = 1; j < 16; j++) { const a = mix(a0, a1, j / 16), r = teeth(a); arc.push([bx + Math.cos(a) * r, by + Math.sin(a) * r, -1]); }
    pieces[i] = [...rest, ...arc];
  });
  return pieces;
}
const inset = (P, k) => P.map((q, i) => { const n = P.length, a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; let ax = q[0] - a[0], ay = q[1] - a[1], bx = b[0] - q[0], by = b[1] - q[1]; const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb; let nx = -(ay + by), ny = ax + bx; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const m = k / Math.max(0.6, nx * -ay + ny * ax); return [q[0] + nx * m, q[1] + ny * m, q[2]]; });

function chunkGeo(P, gap, holes, simple) {
  const pos = [], col = [], c = new THREE.Color(), S = simple ? SIDE.filter((_, i) => i !== 1 && i !== 8) : SIDE, rings = S.map(([o, y]) => inset(P, o + gap).map((q) => [q[0], y, -q[1], q[2]])), n = P.length;
  const put = (v, k) => { pos.push(v[0], v[1], v[2]); col.push(k.r, k.g, k.b); };
  const paintOf = (v, jam) => { if (jam) return c.copy(JAM); const y = v[1]; if (v[3] > 0) return c.copy(CRUST).lerp(TOAST, y < 0.32 ? 0.65 : 0.8 * (1 - sstep(0.47, 0.5, y))); if (v[3] < 0) return c.copy(CRUMB); return c.copy(CRUMB).lerp(DEEP, 1 - sstep(0.25, 0.5, y)); };
  for (let j = 0; j < S.length - 1; j++) { const jam = S[j][2] || (S[j + 1][2] && S[j][1] > 0.18); for (let i = 0; i < n; i++) { const h = (i + 1) % n, a = rings[j][i], b = rings[j][h], d = rings[j + 1][i], e = rings[j + 1][h]; for (const v of [a, b, e, a, e, d]) put(v, paintOf(v, jam && !(S[j + 1][2] === 0 && v[1] > 0.32))); } }
  const top = rings[S.length - 1], T = top.map((q) => V2(q[0], -q[2]));
  const ok = holes.filter(([x, z]) => { let inn = false, dm = 9; for (let i = 0, j = n - 1; i < n; j = i++) { const A = T[i], B = T[j], y = -z; if ((A.y > y) !== (B.y > y) && x < (B.x - A.x) * (y - A.y) / (B.y - A.y) + A.x) inn = !inn; const vx = B.x - A.x, vy = B.y - A.y, t = clamp(((x - A.x) * vx + (y - A.y) * vy) / (vx * vx + vy * vy || 1)); dm = Math.min(dm, Math.hypot(A.x + vx * t - x, A.y + vy * t - y)); } return inn && dm > 0.085; });
  const HR = 0.058, rim = ok.map(([x, z]) => Array.from({ length: 6 }, (_, i) => V2(x + Math.cos(i / 6 * TAU) * HR, -z + Math.sin(i / 6 * TAU) * HR))), all = [T, ...rim].flat();
  for (const f of THREE.ShapeUtils.triangulateShape(T, rim)) for (const i of f) put([all[i].x, H, -all[i].y], CRUST);
  for (const r of rim) { const cx = (r[0].x + r[3].x) / 2, cy = (r[0].y + r[3].y) / 2, low = r.map((q) => [mix(cx, q.x, 0.72), H - 0.045, -mix(cy, q.y, 0.72)]); r.forEach((q, i) => { const h = (i + 1) % 6, a = [q.x, H, -q.y], b = [r[h].x, H, -r[h].y]; put(a, TOAST); put(b, TOAST); put(low[h], HOLE); put(a, TOAST); put(low[h], HOLE); put(low[i], HOLE); put(low[i], HOLE); put(low[h], HOLE); put([cx, H - 0.05, -cy], HOLE); }); }
  const bot = rings[0], BT = bot.map((q) => V2(q[0], -q[2])); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(BT, [])) for (const i of [a, d, b]) put(bot[i], TOAST);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); smooth(g, 0.45); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

export default {
  id: 'crumble_platform', label: 'Crumble Block', family: 'Contraptions', size: [2, H, 2],
  build(opts = {}) {
    const [w, d] = sizeOf(opts), m = new Model(), mat = dough(), crack = opts.state === 'cracking', R = rng(12), pieces = cut(w, d);
    const hp = w * d > 9 ? 0.58 : 0.43, nx = Math.max(2, Math.round((w - 0.3) / hp)), nz = Math.max(2, Math.round((d - 0.3) / hp)), holes = []; for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) holes.push([-w / 2 + 0.15 + (i + 0.5) * (w - 0.3) / nx, -d / 2 + 0.15 + (k + 0.5) * (d - 0.3) / nz]);
    pieces.forEach((P, i) => {
      let x = 0, z = 0; for (const q of P) { x += q[0] / P.length; z -= q[1] / P.length; }
      // breaking: the pieces slide apart, tip and sag, each its own way
      const out = crack ? 0.045 : 0, home = [x + Math.sign(x) * out * Math.min(1, Math.abs(x)), H / 2 - (crack ? 0.015 + R() * 0.075 : 0), z + Math.sign(z) * out * Math.min(1, Math.abs(z))], turn = crack ? [(R() - 0.5) * 0.15, (R() - 0.5) * 0.09, (R() - 0.5) * 0.15] : [0, 0, 0];
      const node = m.node('chunk' + i, home, m.root, turn); node.userData.home = home; node.userData.turn = turn;
      m.add(chunkGeo(P, crack ? 0.022 : 0.012, holes, w * d > 9), mat, { in: node, p: [-x, -H / 2, -z] });
      // loose crumbs lying along the break
      const inner = P.filter((q) => q[2] <= 0); for (let k = 0; k < (crack ? 3 : 1) && inner.length; k++) { const q = inner[(R() * inner.length) | 0], s = 0.035 + R() * 0.025, f = 0.72 + R() * 0.12; m.add(lump(s, { seed: i * 5 + k, detail: 0, amp: 0.2, sq: 0.8 }), mat, { in: node, p: [(q[0] - x) * f, H / 2 + s * 0.5, (-q[1] - z) * f], tone: k % 2 ? TOAST : CRUMB, ao: false }); }
    });
    if (crack) { const cr = m.node('crumbs', [0, 0, 0]); for (let i = 0; i < Math.min(14, 7 + w * d * 0.5); i++) { const s = 0.035 + R() * 0.035; m.add(lump(s, { seed: i + 40, detail: 0, amp: 0.25 }), mat, { in: cr, p: [(R() - 0.5) * w * 0.9, -0.08 - R() * 0.35, (R() - 0.5) * d * 0.9], tone: i % 3 ? CRUST : CRUMB, ao: false }); } }
    return m.done({ ground: false, ao: 0.3 });
  },
  // 0 to 1.6 rests, 1.6 to 2.3 shakes, then the pieces drop one after another, wait, and pop back
  animate(g, t, opts = {}) {
    const crack = opts.state === 'cracking', T = 6, u = ((t % T) + T) % T, shake = crack ? 1 : u < 1.6 || u > 2.6 ? 0 : sstep(1.6, 1.9, u), cr = g.getObjectByName('crumbs');
    for (let i = 0, n; (n = g.getObjectByName('chunk' + i)); i++) {
      const h = n.userData.home, r = n.userData.turn, a = t * 38 + i * 2.1, f = crack ? 0 : Math.max(0, u - 2.3 - (i * 7 % 5) * 0.07), back = 5 + (i * 3 % 5) * 0.05;
      let y = -0.5 * 16 * f * f, s = 1 - sstep(0.45, 0.65, f), spin = f * 1.2; if (!crack && u > back) { const k = clamp((u - back) / 0.45); y = 0; spin = 0; s = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; }
      n.position.set(h[0] + Math.sin(a) * 0.012 * shake, h[1] + y + Math.sin(a * 1.3) * 0.01 * shake, h[2] + Math.cos(a * 1.1) * 0.012 * shake);
      n.rotation.set(r[0] + Math.sin(a * 0.9) * 0.018 * shake + spin * (i % 2 ? 1 : -0.7), r[1], r[2] + Math.cos(a) * 0.018 * shake + spin * (i % 3 ? -0.6 : 0.8)); n.scale.setScalar(Math.max(0.001, s)); n.visible = s > 0.002;
    }
    if (cr) { const q = (t * 1.1) % 1; cr.position.y = 0.1 - 1.1 * q * q; cr.scale.y = 1; cr.visible = q < 0.9; }
  },
  variants: [
    { label: 'Whole', opts: {} }, { label: 'Cracking', opts: { state: 'cracking' } }, { label: 'Small', opts: { size: [1, H, 1] } }, { label: 'Long', opts: { size: [6, H, 1.6] } }, { label: 'Big', opts: { size: [5, H, 4] } },
  ],
  hitbox: (opts = {}) => { const [w, d] = sizeOf(opts); return [{ type: 'box', size: [w, H, d], note: 'solid until it drops, then gone until it returns' }]; },
  notes: 'A giant butter biscuit with a jam middle, already snapped into fat pieces, with a nibble out of one corner. When Pip stands on it the pieces shake and shed crumbs, drop one after another, and later pop back. It is solid until it drops; when you resize it, it gets more pieces and more crimps instead of stretching.',
};
