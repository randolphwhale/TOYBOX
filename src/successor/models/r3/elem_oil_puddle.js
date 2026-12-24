import { Model, spread, THREE, TAU, clamp, mix, paint } from '../worldkit.js';
import { addFire, burn } from './_hazards_fire.js';
// Oil Puddle: a thin near-black pool with a few soft splash lobes, and a wet lip whose shine moves with the camera.
// Everything is in metres: a bigger pool gets more lobes, not only bigger ones.
const COLOURS = { oil: 0x120e1a }, CHAR = 0x46332a;
const unit = (w, d) => clamp(Math.min(w, d) / 2, 0.2, 1.3);

// ---- outline: a round box, pushed outward into lobes of uneven reach. It only ever moves out from a convex shape, so it never crosses itself.
const REACH = [1, 0.5, 0.85, 0.4, 0.7];
function outline(w, d) {
  const k = unit(w, d), amp = 0.33 * k, hw = w / 2 - amp, hd = d / 2 - amp, r = Math.min(hw, hd, 1.4), a = hw - r, b = hd - r, q = r * TAU / 4, seg = [2 * a, q, 2 * b, q, 2 * a, q, 2 * b, q], L = 4 * (a + b + q);
  const n = Math.max(5, Math.round(L / (1.2 * k))), N = n * 11;
  const shore = (u, out) => { // u in lobes; out = metres from the round box, or none for the lobed edge itself
    let x = (((u / n) % 1) + 1) % 1 * L, s = 0; while (s < 7 && x > seg[s]) x -= seg[s++];
    const e = s >> 1, f = seg[s] ? x / seg[s] : 0, g = ((s & 1 ? f : 0) + e) * TAU / 4, t = s & 1 ? 1 : f * 2 - 1, nx = Math.sin(g), nz = Math.cos(g), i = Math.floor(u + 1e-6), v = out ?? amp * REACH[((i % n) + n) % n % 5] * Math.sin(Math.PI * (u - i)) ** 1.2;
    return [[a * t, a, -a * t, -a][e] + nx * (r + v), [b, -b * t, -b, b * t][e] + nz * (r + v)]; };
  const pool = Array.from({ length: N }, (_, i) => { const u = i / 11; return shore(u + 0.24 * Math.sin(u / n * TAU * 2 + 1)); }), loops = [pool];
  // loose drops lie off the notches between lobes, where there is room for them inside the footprint
  for (let i = 0, last = -9; i < n; i++) { if (i - last < 3) continue; const R = [0.13, 0.09][loops.length % 2] * k;
    for (let o = 0.6; o > 0.2; o -= 0.04) { const [x, z] = shore(i, o * k); if (Math.abs(x) + R > w / 2 || Math.abs(z) + R > d / 2) continue;
      if (Math.min(...pool.map((p) => Math.hypot(p[0] - x, p[1] - z))) > R + 0.06 * k) { loops.push(Array.from({ length: 14 }, (_, j) => [x + Math.sin(j / 14 * TAU) * R, z + Math.cos(j / 14 * TAU) * R])); last = i; } break; } }
  return loops;
}
// rows from the shore inward: [distance in, height, lean of the normal (1 = straight out)]; the last row is closed by one flat cap. uv.x runs 0 to 1 over the rows
function sheet(loops, rows, k, under) { // under: close it from below too
  const pos = [], nor = [], uv = [], idx = [], last = rows.length - 1;
  loops.forEach((L, l) => {
    const n = L.length, base = pos.length / 3, c = l ? 0.75 : 1, at = (j, i) => base + j * n + i % n;
    rows.forEach(([q, y, lean], j) => L.forEach(([x, z], i) => { const p = L[(i + n - 1) % n], o = L[(i + 1) % n], tx = o[0] - p[0], tz = o[1] - p[1], h = Math.hypot(tx, tz), nx = -tz / h, nz = tx / h, D = q * k * c;
      pos.push(x - nx * D, y * k * c, z - nz * D); nor.push(nx * lean, Math.sqrt(1 - lean * lean), nz * lean); uv.push(j / last, 0); }));
    for (let j = 0; j < last; j++) for (let i = 0; i < n; i++) idx.push(at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j, i), at(j + 1, i + 1), at(j + 1, i));
    const cap = L.map((_, i) => new THREE.Vector2(pos[at(last, i) * 3], -pos[at(last, i) * 3 + 2]));
    const tris = THREE.ShapeUtils.triangulateShape(cap, []); for (const t of tris) idx.push(...t.map((i) => at(last, i)));
    if (under) for (const [a, b, c] of tris) idx.push(at(0, a), at(0, c), at(0, b));
  });
  const g = new THREE.BufferGeometry(); for (const [name, v, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(v, s)); g.setIndex(idx); return g;
}
const LIP = [[0, 0, 0.95], [0.015, 0.032, 0.75], [0.055, 0.052, 0.3], [0.11, 0.057, 0]];

// near-black paint that shines on the lip alone; the flat middle stays dark from every side
const WET = new Map(), wet = (colour) => { const key = new THREE.Color(colour).getHex(); if (!WET.has(key)) WET.set(key, new THREE.MeshPhongMaterial({ color: key, vertexColors: true, shininess: 70, specular: 0x6a7684,
  specularMap: paint('oilWet', 64, 4, 0, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 4); g.fillStyle = '#fff'; g.fillRect(0, 0, 50, 4); }, { repeat: false }) })); return WET.get(key); };
// what is left on the ground: one dark patch with a soft edge
let CHARRED; const charred = () => (CHARRED ||= new THREE.MeshLambertMaterial({ color: CHAR, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2,
  map: paint('oilChar', 64, 4, 0, (g) => { const q = g.createLinearGradient(0, 0, 64, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,0.92)'); g.fillStyle = q; g.fillRect(0, 0, 64, 4); }, { repeat: false }) }));
// the pool shared out in roughly square cells, each a little off its place so they never line up: [x, z, mirrored?]
const cells = (w, d, pitch) => { const k = unit(w, d), at = (len) => spread(len, pitch).map((c) => ({ ...c, x: c.x * (1 - 0.5 * k / len) })), off = (n, a) => (n > 1 ? 0.24 * k * Math.sin(a) : 0);
  return at(w).flatMap((a) => at(d).map((b) => [a.x + off(b.n, a.i * 2.4 + b.i * 1.9), b.x + off(a.n, a.i * 2.9 + b.i * 4.1 + 1), (a.i + b.i) % 2 > 0])); };
const FLAMES = [[0, -0.28, 1], [0.44, 0.1, 0.72], [-0.42, 0.24, 0.58]];
function fires(w, d) {
  const k = unit(w, d), c = cells(w, d, Math.max(1.9 * Math.min(1, k), Math.sqrt(w * d / 6))), each = c.length < 2 ? 3 : c.length < 5 ? 2 : 1;
  return c.flatMap(([x, z, flip], i) => FLAMES.slice(0, each).map(([a, b, s]) => (each < 2 ? [x, z, [1.25, 0.9][i % 2]] : [x + (flip ? -a : a) * k, z + (flip ? -b : b) * k, s])));
}
export default {
  id: 'elem_oil_puddle', label: 'Oil Puddle', family: 'Hazards', size: [2, 0.1, 2],
  build(opts = {}) {
    const [w, , d] = Array.isArray(opts.size) ? opts.size : [2, 0.1, 2], st = opts.state || 'oil', pal = { ...COLOURS, ...opts.$look?.palette, ...opts.palette }, m = new Model(), k = unit(w, d), low = Math.min(1, k), tall = Math.min(1.4, k ** (k > 1 ? 0.5 : 1)), loops = outline(w, d), flat = { ao: false, shadow: false };
    const ground = m.node('stain');
    if (st !== 'oil') m.add(sheet(loops.slice(0, 1), [[0, 0.006, 0], [0.07, 0.006, 0]], low), charred(), { ...flat, in: ground });
    if (st === 'burnt') return m.done({ ao: 0 });
    const oil = m.node('oil'), lit = st === 'burning';
    m.add(sheet(lit ? loops.slice(0, 1) : loops, LIP, low, true), wet(pal.oil), { ...flat, in: oil }); // the loose drops burn away first
    if (lit) addFire(m, { style: 'lantern', p: [0, 0.03, 0], r: 0.36 * tall, h: 1.1 * tall, at: fires(w, d), glow: { r: w * 0.62 + 0.25, z: d * 0.62 + 0.25, y: 0.02 }, parent: oil }); // in the oil node, so they shrink with it
    return m.done({ ao: 0 });
  },
  // as the burning pool shrinks its flames shrink more slowly, so the last of it is one small fire and not a few specks
  animate(group, t) { const n = group.getObjectByName('flame'); if (!n) return; const big = clamp(n.parent.scale.x, 0.15) ** -0.4; burn(n, t, big, big); },
  variants: [{ label: 'Normal, 2 x 2', opts: {} }, { label: 'Burning', opts: { state: 'burning' } }, { label: 'Long, 6 x 1.6', opts: { size: [6, 0.1, 1.6] } }, { label: 'Big, 5 x 4', opts: { size: [5, 0.1, 4] } }, { label: 'Long, burning', opts: { size: [6, 0.1, 1.6], state: 'burning' } }, { label: 'Burnt off, until it refills', opts: { state: 'burnt' } }],
  hitbox: (o = {}) => {
    const [w, , d] = Array.isArray(o.size) ? o.size : [2, 0.1, 2], round = Math.max(w, d) < 2.7 && Math.max(w, d) < Math.min(w, d) * 1.3, r = Math.min(w, d) * 0.44, out = [], st = o.state || 'oil';
    const area = (h, more) => (round ? { type: 'cylinder', size: [r, h], pos: [0, 0, 0], sensor: true, ...more } : { type: 'box', size: [w - 0.2, h, d - 0.2], pos: [0, 0, 0], sensor: true, ...more });
    if (st !== 'burnt') out.push(area(0.12, { note: 'touch only: you walk through it and slip' }));
    if (st === 'burning') out.push(area(0.9, { hurts: true, note: 'fire, only while it burns' }));
    return out;
  },
  palette: [{ key: 'oil', label: 'Oil', design: '#120e1a' }],
  blurb: 'A thin black splash of oil with a wet edge. Its shine moves as you look around it.',
  notes: 'A near-black splash with soft lobes and a loose drop or two. A bigger pool gets more lobes. You walk through it and slip. Any flame sets it alight; it shrinks as it burns and leaves a dark patch until it refills.',
};
