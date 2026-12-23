// Weather Zone. One idea: a room with its own sky. Plump clouds sit round the top instead of corner hints, and the weather that the
// zone brings happens inside: sunbeams and petals, rain that splats, tumbling snow stars, wind ribbons, creeping fog or a thunderstorm.
//
// kind: 'clear' | 'rain' | 'snow' | 'wind' | 'fog' | 'storm' (the old choices, snow is the default). intensity 0.1 .. 1 = how much of it.
import { Model, THREE, TAU, M, C, rng, clamp, mix, sstep, ball, extrude, circlePts } from '../worldkit.js';
import { zone, zoneAnimate, zoneHitbox, cookie, relief, ZDONE, ZONE, MOTIF } from './_zones.js';
import { cloud } from './_skytoys.js';
import { gusts, windPath, lanes, breeze, swarm, runFx, where, hold, frac, crowd, leaf, wash, raindrop, snowstar, LEAF } from './_zonefx.js';

const SIZE = [8, 5, 8], SUN = 0xffcf2e, RAY = 0xffa01f, RAIN = 0x3b9bff, BOLT = 0xffdc2a;
const KINDS = ['clear', 'rain', 'snow', 'wind', 'fog', 'storm'], kindOf = (o) => (KINDS.includes(o.kind) ? o.kind : 'snow');
// sky colours of the clouds: [top, belly]; frame colour
const SKY = { clear: [0xffffff, 0xffcf9a], rain: [0xc9d8ff, 0x5f82ea], snow: [0xffffff, 0x9dbbff], wind: [0xffffff, 0x8adcf7], fog: [0xf8f2ff, 0xc3b6ea], storm: [0x9c94dc, 0x5a4fb0] };

// ------------------------------------------------------------------ emblem and floor stencil of each kind
const boltPts = (s = 1) => [[0.1, 0.52], [-0.3, -0.06], [-0.05, -0.06], [-0.16, -0.52], [0.32, 0.12], [0.06, 0.12], [0.3, 0.52]].map(([x, y]) => [x * s, y * s]);
const dropPts = (r, y0 = 0) => { const o = []; for (let i = 0; i <= 14; i++) { const a = -Math.PI * 1.2 + i / 14 * Math.PI * 1.4; o.push([Math.cos(a) * r, y0 + Math.sin(a) * r, 0]); } return [...o, [0, y0 + r * 2.35, r * 0.3]]; };
const cloudPts = (s = 1, y0 = 0) => { const B = [[-0.32, -0.06, 0.18], [-0.08, 0.11, 0.26], [0.2, 0.0, 0.21], [0.37, -0.09, 0.13]]; // outline = upper hull of four discs over a flat belly
  const P = []; for (let i = 0; i <= 24; i++) { const x = mix(0.5, -0.5, i / 24); let y = -0.22; for (const [cx, cy, r] of B) { const d = r * r - (x - cx) ** 2; if (d > 0) y = Math.max(y, cy + Math.sqrt(d)); } P.push([x * s, y0 + y * s, 0.02]); } return [[-0.42 * s, y0 - 0.24 * s, 0.06], [0.42 * s, y0 - 0.24 * s, 0.06], ...P.filter((p) => p[1] > y0 - 0.1 * s)]; };
function emblemOf(kind) {
  return (m, node, P) => {
    const add = (g, tone, o = {}) => m.add(g, P.toy, { in: node, tone, shade: 1.14, ...o });
    if (kind === 'clear') { const sun = m.node('sun', [0, 0, 0], node), lamp = M(0xffffff, { kind: 'gloss', glow: 0.3, emissive: 0xff9a20, reflect: 0.02 }), add = (g, tone, o = {}) => m.add(g, lamp, { in: node, tone, shade: 1.14, ao: false, ...o }), ray = extrude([[-0.17, 0.3, 0.02], [0.17, 0.3, 0.02], [0.1, 0.55, 0.08], [0, 0.72, 0.08], [-0.1, 0.55, 0.08]], 0.2, { bevel: 0.05, bseg: 1, steps: 2 }); for (let i = 0; i < 9; i++) add(ray, RAY, { in: sun, r: [0, 0, i / 9 * TAU], s: [0.92, i % 2 ? 0.92 : 1, 1] }); for (const f of [1, -1]) add(ball(0.42, 18, 8, 1, 1, 0.52), SUN, { p: [0, 0, f * 0.02] });
      for (const f of [1, -1]) { for (const s of [-1, 1]) { add(ball(0.05, 8, 5, 0.85, 1.25, 0.5), 0x7a3b1c, { p: [s * 0.13, 0.06, f * 0.2] }); add(ball(0.055, 8, 4, 1.2, 0.8, 0.4), 0xff8f6a, { p: [s * 0.23, -0.06, f * 0.17] }); } add(extrude([[-0.09, 0, 0.02], [0, -0.05, 0.05], [0.09, 0, 0.02], [0, -0.1, 0.08]], 0.05, { bevel: 0.015, bseg: 1, steps: 2 }), 0x7a3b1c, { p: [0, -0.04, f * 0.205] }); } return; }
    if (kind === 'rain') { const o = dropPts(0.3, -0.16); add(cookie(o, { grow: 0.07, depth: 0.18 }), P.accent); add(relief(o, 0.3), RAIN); for (const f of [1, -1]) add(ball(0.07, 8, 5, 0.8, 1.4, 0.4), 0xeaf6ff, { p: [f * -0.12, -0.08, f * 0.14], r: [0, 0, f * 0.3] }); return; }
    if (kind === 'snow') { add(cookie(circlePts(0.52, 24), { grow: 0.07, depth: 0.16, round: 0 }), P.accent); add(extrude(circlePts(0.52, 24), 0.23, { round: 0, bseg: 1 }), 0x4f97ff); // a coin with a thick white snow star
      const bar = (a, b, w = 0.055) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w; return extrude([[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]].map((p) => [...p, 0.045]), 0.33, { bevel: 0.03, bseg: 1, steps: 1 }); };
      for (let i = 0; i < 3; i++) add(bar([0, -0.42], [0, 0.42]), 0xffffff, { r: [0, 0, i * TAU / 6] }); for (let i = 0; i < 6; i++) for (const q of [-1, 1]) add(bar([0, 0.2], [q * 0.13, 0.34], 0.045), 0xffffff, { r: [0, 0, i * TAU / 6] }); return; }
    if (kind === 'storm') { add(cookie(boltPts(1.05), { grow: 0.075, depth: 0.17 }), P.accent); add(relief(boltPts(1.05), 0.3), BOLT); return; }
    const c = cloudPts(1.0, kind === 'fog' ? 0.14 : 0.1); add(cookie(c, { grow: 0.07, depth: 0.16 }), kind === 'fog' ? 0x8a78d8 : P.accent); add(relief(c, 0.26), kind === 'fog' ? 0xfff6ff : 0x43c3ee);
    if (kind === 'fog') for (const [x, y, w] of [[-0.05, -0.24, 0.8], [0.08, -0.42, 0.62]]) { const r = [[x - w / 2, y - 0.055], [x + w / 2, y - 0.055], [x + w / 2, y + 0.055], [x - w / 2, y + 0.055]]; add(cookie(r, { grow: 0.045, depth: 0.14, round: 0.05 }), 0x8a78d8); add(relief(r, 0.22, { round: 0.05 }), 0xfff6ff); }
    if (kind === 'fog') for (const f of [1, -1]) for (const s of [-1, 1]) add(extrude([[-0.08, 0.02, 0.02], [0, -0.03, 0.05], [0.08, 0.02, 0.02], [0, -0.09, 0.08]], 0.05, { bevel: 0.015, bseg: 1, steps: 2 }), 0x5b479f, { p: [f * -0.06 + s * 0.15, 0.17, f * 0.135] }); // fast asleep
    else for (const f of [1, -1]) { for (const s of [-1, 1]) add(ball(0.045, 7, 5, 1, 1.2, 0.5), C.ink, { p: [f * (s * 0.12 + 0.1), 0.14, f * 0.14] }); add(ball(0.07, 9, 6, 1, 1, 0.7), 0xff6f61, { p: [f * 0.1, -0.02, f * 0.14] }); } // a cloud with puffed out lips, blowing
  };
}
const line = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const STENCIL = {
  clear: (g) => { g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill(); g.lineWidth = 9; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; line(g, [Math.cos(a) * 25, Math.sin(a) * 25], [Math.cos(a) * 33, Math.sin(a) * 33]); } },
  rain: MOTIF.drop, wind: MOTIF.gust,
  snow: (g) => { g.lineWidth = 8; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i / 6 * TAU); line(g, [0, 0], [0, -32]); line(g, [-9, -28], [0, -19], [9, -28]); g.restore(); } },
  fog: (g) => { g.lineWidth = 10; for (const [y, x] of [[-18, -4], [0, 6], [18, -4]]) { g.beginPath(); g.moveTo(x - 26, y); g.bezierCurveTo(x - 12, y - 12, x - 8, y + 12, x + 4, y); g.bezierCurveTo(x + 12, y - 9, x + 18, y + 8, x + 26, y); g.stroke(); } },
  storm: (g) => { g.beginPath(); boltPts(66).forEach(([x, y], i) => (i ? g.lineTo(x, -y) : g.moveTo(x, -y))); g.closePath(); g.lineWidth = 6; g.stroke(); g.fill(); },
};

// ------------------------------------------------------------------ the clouds: one fat one on each corner, smaller ones between them, a few inside on big zones
function sky(g, size, kind) {
  const [w, h, d] = size, k = clamp(Math.min(w, d) / 6, 0.42, 1.12), L = [], R = rng(23), corner = 2.1 * k, inset = corner * 0.36, x1 = w / 2 - inset, z1 = d / 2 - inset;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push([sx * x1, 0, sz * z1, corner * (0.95 + R() * 0.15), R() * 0.5 - 0.25]);
  const side = (len, at, open) => { const free = len - corner * 0.75; let n = Math.floor(free / (2.35 * Math.max(k, 0.7)) - 0.25); if (open && n % 2) n++; // a gap in the middle of the front, so the symbol shows
    for (let i = 0; i < n; i++) { const u = open && n === 2 ? i * 0.76 - 0.38 : (i + 0.5) / n - 0.5, s = (open && n === 2 ? 1.25 : 1.55) * k * (0.82 + R() * 0.3); L.push([...at(u * free + (R() - 0.5) * 0.3, (R() - 0.3) * 0.35), s, R() * 0.8 - 0.4]); } };
  for (const s of [-1, 1]) { side(2 * x1, (u, q) => [u, 0.32 * k, s * (z1 + inset * 0.3 - Math.abs(q))], true); side(2 * z1, (u, q) => [s * (x1 + inset * 0.3 - Math.abs(q)), 0.32 * k, u]); }
  const [top, belly] = SKY[kind], A = new THREE.Color(top), B = new THREE.Color(belly), q = new THREE.Color(), n = L.length;
  const geo = wash(cloud(1, 3), (x, y, z, nx, ny) => q.copy(B).lerp(A, sstep(-0.16, 0.3, y + ny * 0.12)).getHex()), y0 = h - 0.27 * corner;
  swarm(g, geo, M(0xffffff, { glow: 0.3, emissive: belly }), n, size, (i, t, o) => { const [x, y, z, s, r] = L[i], a = t * TAU / 6 + i * 1.7; o.p.set(x + 0.05 * Math.sin(a * 0.5 + i), y0 + y + 0.05 * Math.sin(a), z); o.r.y = r + (i % 2 ? Math.PI : 0); const b = 1 + 0.025 * Math.sin(a + 1); o.s.set(s * b, s * (2 - b) * 0.98, s * b); }, { name: 'clouds' });
  return y0 - 0.1 * corner;
}
// ------------------------------------------------------------------ what falls
const pt = (w, d, a, b, m = 0.45) => [(a - 0.5) * (w - m * 2), (b - 0.5) * (d - m * 2)];
function rain(g, size, top, power, slant = 0, speed = 6.5) {
  const [w, h, d] = size, n = crowd(w * h * d * power, 5, 6, 100), R = rng(5), T = top / speed + 0.28, lean = slant * top, P = Array.from({ length: n }, (_, i) => { const [a, b, c] = where(i, 0.21); const [x, z] = pt(w - lean, d, a, b); return [x, z, c, 0.8 + R() * 0.45]; }); // the last quarter second is the splat
  const land = 1 - 0.28 / T;
  swarm(g, wash(raindrop(0.085, 4.8), (x, y) => (y > 0.12 ? 0x9ad2ff : 0x2f8dff)), M(0xffffff, { glow: 0.3, emissive: 0x4aa4ff }), n, size, (i, t, o) => { const [x, z, c, s] = P[i], u = frac(t / T + c); if (u < land) { const f = u / land; o.p.set(x - lean / 2 + lean * (1 - f), mix(top, 0.08, f), z); o.r.z = -Math.atan(slant); o.s.set(s, s * sstep(0, 0.12, f), s); } else { const f = (u - land) / (1 - land); o.p.set(x - lean / 2, 0.055, z); const e = s * mix(1.2, 2.9, Math.sqrt(f)); o.s.set(e, 0.3 * (1 - f) + 0.02, e); } }, { name: 'rain' });
}
function snow(g, size, top, power) {
  const [w, h, d] = size, n = crowd(w * h * d * power, 5.2, 6, 90), R = rng(8), P = Array.from({ length: n }, (_, i) => { const [a, b, c] = where(i, 0.63); return [...pt(w, d, a, b, 0.5), c, 0.75 + R() * 0.75, R() * TAU, R() < 0.5 ? 1 : -1]; });
  swarm(g, wash(snowstar(0.15, 0.062, 0.06), 0xffffff), M(0xffffff, { glow: 0.45, emissive: 0xd8e8ff }), n, size, (i, t, o) => { const [x, z, c, s, r, k] = P[i], T = top / (0.75 + 0.3 * (s - 0.75)), u = frac(t / T + c), a = t * 1.1 + r; o.p.set(x + 0.22 * Math.sin(a), mix(top, 0.1, Math.min(1, u * 1.06)), z + 0.16 * Math.cos(a * 0.8)); o.r.set(0.5 * Math.sin(a * 0.9), r + t * 0.8 * k, 0.5 * Math.cos(a * 0.7) + r); o.s.setScalar(s * hold(u, 0.08, 0.06)); }, { name: 'snow' });
}
function wind(g, size, top, power) {
  const [w, h, d] = size, flow = breeze({ mode: 'constant' }), R = rng(3), L = w - 0.3, H = top - 0.5, turn = new THREE.Matrix4().makeRotationY(TAU / 4), n = clamp(Math.round(d * H / 2.6 * power * Math.max(1, L / 9)), 3, 20), list = [];
  lanes(n, d - 0.9, H - 0.6).forEach(([z, y], i) => { const r = Math.min(0.4, L * 0.13) * (0.85 + R() * 0.3), k = i % 3, roll = (i % 2 ? 1 : -1) * R() * 0.5; list.push({ path: windPath(L, { loop: k === 1 ? 0 : r, at: 0.2 + R() * 0.6, roll, curl: k === 2 ? 0 : r * 0.7, sway: 0.13, ph: R() * 6 }), turn, c: [0, 0.35 + H / 2 + y - (k === 1 ? 0 : r * 0.7), z], len: 3.6 * (0.8 + R() * 0.5), w: 0.12, ph: frac(i * 0.618), speed: 3 * (0.85 + R() * 0.3), edge: 0x4fc3f5, core: 0xffffff }); });
  gusts(g, list, size, flow); const N = crowd(w * h * d * power, 11, 5, 40), P = Array.from({ length: N }, (_, i) => [...where(i, 0.37), 0.9 + R() * 0.5, R() * TAU]);
  swarm(g, wash(leaf(0.36)), M(0xffffff, { glow: 0.16, emissive: 0xffb060 }), N, size, (i, t, o) => { const [a, b, c, s, r] = P[i], u = frac(c + t * 2.2 * (0.8 + a * 0.4) / L), q = t * 3 + r; o.p.set((u - 0.5) * L, 0.35 + b * (H - 0.2) + 0.15 * Math.sin(q * 0.7), (a - 0.5) * (d - 0.9)); o.r.set(q, q * 0.6, Math.sin(q)); o.s.setScalar(s * hold(u)); }, { tones: (i) => LEAF[i % LEAF.length], name: 'leaves' });
}
function fog(g, size, power) { // fat banks creep over the floor, thin veils hang above them
  const [w, h, d] = size, n = crowd(w * d * power, 4, 4, 26), R = rng(4), P = Array.from({ length: n }, (_, i) => { const [a, b, c] = where(i, 0.42); return [a, b, c, 1.0 + R() * 0.55, R() * 0.6 - 0.3]; }), L = w - 0.6;
  const A = new THREE.Color(0xffffff), B = new THREE.Color(0xb9a8ea), q = new THREE.Color(), k = clamp(Math.min(w, d) / 4, 0.5, 1);
  const geo = wash(cloud(1, 2), (x, y, z, nx, ny) => q.copy(B).lerp(A, sstep(-0.2, 0.22, y + ny * 0.1)).getHex());
  swarm(g, geo, M(0xffffff, { glow: 0.25, emissive: 0xf0e8ff }), n, size, (i, t, o) => { const [a, b, c, s, r] = P[i], u = frac(a + t * 0.16 / L * (0.7 + c)), z = (b - 0.5) * (d - 1.1), e = s * k * hold(u, 0.14, 0.14); o.p.set((u - 0.5) * (L - 0.7), 0.13 * e + (i % 4 === 3 ? 0.55 + 0.5 * c : 0) * Math.min(1, h / 4), z); o.r.y = r; o.s.set(e * 1.25, e * (0.78 + 0.05 * Math.sin(t + i)), e * 0.95); }, { name: 'banks' });
  const H = Math.min(h * 0.62, 3.4), m = clamp(Math.round(d * power / 1.5), 2, 9), list = []; for (let i = 0; i < m; i++) { const [a, b, c] = where(i, 0.2); list.push({ path: windPath(w - 0.8, { loop: 0, sway: 0.2, ph: a * 6 }), turn: new THREE.Matrix4().makeRotationY(TAU / 4), c: [0, mix(0.9, H, b) * Math.min(1, h / 3), ((i + 0.5) / m - 0.5) * (d - 1)], len: (w - 0.8) * 0.6, w: 0.13, ph: c, speed: 0.35, edge: 0xc9bbf2, core: 0xffffff }); }
  gusts(g, list, size, breeze({ mode: 'constant' }), { name: 'veils' });
}
function sunshine(g, m, size, top, power) { // petals and warm motes sail down
  const [w, h, d] = size, n = crowd(w * h * d * power, 7.5, 5, 48), R = rng(12), P = Array.from({ length: n }, (_, i) => { const [a, b, c] = where(i, 0.7); return [...pt(w, d, a, b, 0.5), c, 0.7 + R() * 0.5, R() * TAU]; });
  swarm(g, wash(leaf(0.42)), M(0xffffff, { glow: 0.3, emissive: 0xffc890 }), n, size, (i, t, o) => { const [x, z, c, s, r] = P[i], u = frac(t * 0.42 / top + c), a = t * 1.2 + r; o.p.set(x + 0.35 * Math.sin(a), mix(top, 0.1, u), z + 0.2 * Math.cos(a)); o.r.set(0.7 * Math.sin(a + 1), r + t * 0.4, 0.8 * Math.cos(a)); o.s.setScalar(s * hold(u, 0.08, 0.05)); }, { tones: (i) => [0xffffff, 0xffb3d0, 0xffe27a][i % 3], name: 'petals' });
}
const beamGeo = (w, d, h, top, n) => { // sunbeams: slim shafts fanning out from the sun, brightest at the top
  const pos = [], col = [], uv = [], T = 0.16; for (let i = 0; i < n; i++) { const a = (i + 0.35) / n * TAU, c = Math.cos(a), s = Math.sin(a), R = 0.62, x = c * w * 0.5 * R, z = s * d * 0.5 * R, r = clamp(Math.min(w, d) * 0.11, 0.2, 0.75), K = 8; const A = [], B = []; for (let j = 0; j <= K; j++) { const q = j / K * TAU; A.push([c * 0.4 + Math.cos(q) * T, top, s * 0.4 + Math.sin(q) * T]); B.push([x + Math.cos(q) * r, 0.03, z + Math.sin(q) * r]); }
    for (let j = 0; j < K; j++) for (const [p, v] of [[A[j], 1], [B[j + 1], 0], [B[j], 0], [A[j], 1], [A[j + 1], 1], [B[j + 1], 0]]) { pos.push(...p); uv.push(0.5, v); col.push(1, 1, 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };

const STORM = 2.6; // seconds between two strikes of one bolt
function lightning(g, size, top, power) { // toy bolts drop out of the clouds, hold for a moment and shrink away: no flashing of the screen
  const [w, h, d] = size, n = clamp(Math.round(w * d * power / 14), 2, 7), R = rng(31), P = Array.from({ length: n }, (_, i) => { const [a, b] = where(i, 0.15); return [...pt(w, d, a, b, Math.min(1, w * 0.2)), i / n, R() * 0.8 - 0.4]; }), H = Math.min(top * 0.8, 3), s = H / 1.04;
  const Z = [[0.12, 0.52], [-0.17, 0.12], [0.02, 0.12], [-0.15, -0.18], [0.03, -0.18], [-0.06, -0.52], [0.2, -0.06], [0.05, -0.06], [0.22, 0.24], [0.05, 0.24], [0.29, 0.52]].map(([x, y]) => [x * Math.min(s, 1.6) * 0.75, y * s]);
  swarm(g, wash(extrude(Z, 0.16, { bevel: 0.04, round: 0.03, steps: 1, bseg: 1 }), 0xffffff), M(0xffe23a, { glow: 0.65, emissive: 0xffb400 }), n, size, (i, t, o) => { const [x, z, c, r] = P[i], u = frac(t / STORM + c + 0.1), a = sstep(0, 0.05, u) * (1 - sstep(0.42, 0.56, u)); o.p.set(x, top - H / 2 * a, z); o.r.set(0, r, 0.05 * Math.sin(t * 5 + i) * a); o.s.set(Math.max(0.001, 0.3 + 0.7 * a) * (a > 0 ? 1 : 0.001), Math.max(a, 0.001), a > 0 ? 1 : 0.001); }, { name: 'bolts' });
}

export default {
  id: 'weather_zone', label: 'Weather Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE, [w, h, d] = size, kind = kindOf(opts), power = clamp(opts.intensity ?? 1, 0.1, 1);
    const Z = zone(m, { size, color: ZONE.weather, accent: { clear: SUN, storm: BOLT }[kind], motif: STENCIL[kind], emblem: emblemOf(kind), top: false }); if (h > 3.4) Z.emblem.position.y = Z.emblem.userData.y = Z.h - 0.1 * h; // below the clouds, so it is never hidden behind them
    const peg = 0.13 + clamp(h * 0.2, 0.2, 0.6) + 0.11, at = [-1, 1].flatMap((x) => [-1, 1].map((z) => [x * (w / 2 - 0.14), z * (d / 2 - 0.14), x, z]));
    if (kind === 'snow') for (const [x, z, sx, sz] of at) { // snow has settled on the pegs and in the corners
      m.add(ball(0.17, 9, 5, 1, 0.62, 1), Z.P.toy, { p: [x, peg + 0.1, z], tone: 0xffffff, shade: 1.12 }); const k = clamp(Math.min(w, d) / 6, 0.45, 1);
      for (const [a, b, r] of [[0.42, 0.3, 0.36], [0.85, 0.24, 0.24], [0.26, 0.78, 0.26]]) m.add(new THREE.SphereGeometry(r * k, 10, 4, 0, TAU, 0, TAU / 4).scale(1, 0.62, 1), Z.P.toy, { p: [x - sx * a * k, 0.02, z - sz * b * k], tone: 0xf4f8ff, shade: 1.12 }); }
    if (kind === 'clear') m.add(beamGeo(w, d, h, Math.min(Z.emblem.position.y, h - 0.3), Math.min(w, d) < 3 ? 3 : 5), M(0xfff0a0, { kind: 'glow', opacity: 0.2, side: THREE.DoubleSide }), { ao: false, shadow: false });
    const g = m.done(ZDONE), top = sky(g, size, kind);
    if (kind === 'rain') rain(g, size, top, power); if (kind === 'snow') snow(g, size, top, power); if (kind === 'wind') wind(g, size, top, power); if (kind === 'fog') fog(g, size, power);
    if (kind === 'clear') sunshine(g, m, size, top, power); if (kind === 'storm') { rain(g, size, top, power * 0.8, 0.22, 8); lightning(g, size, top, power); }
    return g;
  },
  animate(group, t, opts = {}) { zoneAnimate(group, t, {}); runFx(group, t); const s = group.getObjectByName('sun'); if (s) s.rotation.z = t * TAU / 14; },
  variants: [{ label: 'Snow, 8 x 5 x 8 m', opts: {} }, { label: 'Clear and sunny', opts: { kind: 'clear' } }, { label: 'Rain', opts: { kind: 'rain' } }, { label: 'Wind', opts: { kind: 'wind' } }, { label: 'Fog', opts: { kind: 'fog' } }, { label: 'Storm', opts: { kind: 'storm' } },
    { label: 'Light rain (intensity 0.3)', opts: { kind: 'rain', intensity: 0.3 } }, { label: 'Small snow, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Long rain, 12 x 4 x 4 m', opts: { kind: 'rain', size: [12, 4, 4] } }, { label: 'Big storm, 16 x 7 x 12 m', opts: { kind: 'storm', size: [16, 7, 12] } }],
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: the weather changes while you are inside'),
  notes: 'A room with its own sky. Plump clouds sit around the top, and the weather you will get happens inside: petals and sunbeams, rain that splats on the floor, snow stars that settle on the corner pegs, wind ribbons with leaves, creeping fog, or a storm with chunky toy lightning. The symbol at the top and on the floor matches the weather. A lower intensity shows less of it. Nothing is solid.',
};
