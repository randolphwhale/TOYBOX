// Updraft Fan: a wide flower-shaped bowl with four fat propeller blades under a swirling guard. A little wind face sits on the
// middle of the guard and puffs. Nodes: `blades` (spin on y), `face` (static hub cap), `eyes`, `mouth`, `wind` (all curls in one
// mesh: hide the node to switch them off). The curls draw themselves along their own path, see `blow`.
import { Model, THREE, M, C, V3, TAU, clamp, mix, sstep, roundPath, skinGrid, lathe, tube, ring, ball } from '../worldkit.js';

const PETALS = 8, BLADES = 4, RIBS = 5;
const LOOK = {
  on: { petal: 0x3fb4ff, tipc: 0xe4f8ff, wall: 0x62b4ff, foot: 0x5a55e8, blade: 0xff4b4b, tip: 0xfff0d6, guard: 0xfff6e2, face: 0xffffff, cheek: 0xff8088, floor: 0x4a86f0 },
  off: { petal: 0x74aaf2, tipc: 0xe3edf8, wall: 0x7fa8ee, foot: 0x8583cf, blade: 0xd08684, tip: 0xead8d2, guard: 0xe9e6e2, face: 0xf1f2f7, cheek: 0xe0a9b2, floor: 0x6c8cd0 },
};

// The bowl in one skin: waist, flared petals, rolled lip, inner wall. Petals grow out of the round waist, paler to their tips.
const cleft = (a) => Math.pow(1 - Math.abs(Math.sin(a * PETALS / 2)), 1.35);
const WALL = roundPath([[0.9, 0.05], [0.95, 0.2, 0], [1.32, 0.4, 0.1], [1.32, 0.52, 0.08], [1.03, 0.565, 0], [0.955, 0.5, 0], [0.92, 0.1]], 0.06, 2, false);
function bowl(L) {
  const n = WALL.length - 1, seg = PETALS * 8, A = new THREE.Color(L.petal), B = new THREE.Color(L.tipc), W = new THREE.Color(L.wall), k0 = new THREE.Color();
  const g = skinGrid(seg, n, (u, v) => { const [r, y] = WALL[Math.round(v * n)], a = u * TAU, k = sstep(0.98, 1.3, r), c = cleft(a) * k; return V3(Math.sin(a) * (r - c * 0.2), y - c * 0.07, Math.cos(a) * (r - c * 0.2)); });
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const row = Math.floor(i / (seg + 1)), r = Math.hypot(p.getX(i), p.getZ(i)), cl = cleft(Math.atan2(p.getX(i), p.getZ(i))); k0.copy(A).lerp(B, sstep(1.08, 1.26, r) * sstep(0.4, 0.51, p.getY(i)) * 0.9); if (row > n - 2) k0.copy(W); k0.multiplyScalar(1.12 + 0.95 * (1 - sstep(0.24, 0.46, p.getY(i))) * (row > n - 2 ? 0 : 1) - 0.2 * cl * sstep(1.0, 1.1, r)).toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
// One propeller blade: a fat cambered paddle that sweeps back and untwists towards a round tip.
function bladeGeo(L) {
  const R0 = 0.14, R1 = 0.89, n = 9;
  const g = skinGrid(8, n, (u, v) => {
    const q = 1 - Math.pow(1 - v, 1.5), r = mix(R0, R1, q), sweep = -0.62 * q * q, end = Math.sqrt(clamp(1 - Math.pow(Math.max(0, q - 0.72) / 0.28, 2.4), 0.012));
    const w = mix(0.14, 0.39, sstep(0, 0.62, q)) * end, h = mix(0.055, 0.036, q) * Math.sqrt(end), pitch = mix(0.75, 0.3, q), a = u * TAU, s = Math.cos(a) * w, t = Math.sin(a) * h - 0.05 * (s / 0.3) ** 2;
    const x = s * Math.cos(pitch) - t * Math.sin(pitch), y = s * Math.sin(pitch) + t * Math.cos(pitch), cs = Math.cos(sweep), sn = Math.sin(sweep);
    return V3(x * cs + r * sn, y, r * cs - x * sn);
  }, { capA: true, capB: true });
  const o = g.toNonIndexed(), c = new Float32Array(o.attributes.position.count * 3), body = 8 * n * 6, A = new THREE.Color(L.blade), B = new THREE.Color(L.tip);
  for (let i = 0; i < c.length / 3; i++) (i < body ? Math.floor(i / 48) >= 6 : i >= body + 24) ? B.toArray(c, i * 3) : A.toArray(c, i * 3); // whole rows, so the painted tip has a clean edge
  o.setAttribute('color', new THREE.BufferAttribute(c, 3)); return o;
}

// ---- wind curls: each is drawn flat (along, up), then wrapped round the column
const CURLS = [ // facing angle, distance from the middle, base height, rise, curl radius, handed, phase
  { a: 0.35, R: 0.6, y: 0.84, up: 0.8, c: 0.24, d: 1, ph: 0 }, { a: 2.5, R: 0.55, y: 0.9, up: 1.05, c: 0.21, d: 1, ph: 0.33 }, { a: 4.5, R: 0.6, y: 0.82, up: 0.55, c: 0.2, d: 1, ph: 0.66 },
];
function curlGeo(q, w, h) {
  const flat = []; for (let i = 0; i <= 6; i++) { const t = i / 6; flat.push([-0.42 + 0.42 * t * t + 0.07 * Math.sin(t * TAU), q.up * t]); }
  const [ex, ey] = flat[6], dir = Math.atan2(ey - flat[5][1], ex - flat[5][0]), n = 14, cx = ex + Math.sin(dir) * q.c, cy = ey - Math.cos(dir) * q.c; // then roll up
  for (let i = 1; i <= n; i++) { const t = i / n, a = dir + Math.PI / 2 - t * TAU * 1.2, r = q.c * mix(1, 0.3, t); flat.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const sn = Math.sin(q.a), cs = Math.cos(q.a), pts = flat.map(([s, y], i) => V3(sn * (q.R + i * 0.004) + cs * s * q.d, q.y + y, cs * (q.R + i * 0.004) - sn * s * q.d));
  return tube(pts, w, h, { seg: 4, rings: 32, up: V3(sn, 0, cs) });
}
const taper = (v) => sstep(0, 0.4, v) * sstep(0, 0.1, 1 - v) * 0.94 + 0.06;
// A stroke travels along each curl: thin where it starts, fat behind its head, gone when it has passed.
function blow(mesh, t) {
  const { full, core, along, phase } = mesh.geometry.userData.curl, p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const d = ((t * 0.45 + phase[i]) % 1) * 2.4 - along[i], j = i * 3; let k = d <= 0 ? 0 : Math.sqrt(sstep(0, 0.17, d)) * (1 - sstep(0.7, 1.35, d)); if (k < 0.12) k = 0; // no hairlines
    for (let q = 0; q < 3; q++) p.array[j + q] = mix(core[j + q], full[j + q], k);
  }
  p.needsUpdate = true;
}

export default {
  id: 'fan', label: 'Updraft Fan', family: 'Contraptions', size: [2.6, 0.7, 2.6],
  build(opts = {}) {
    const on = opts.state !== 'off', L = on ? LOOK.on : LOOK.off, m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.02 });
    // foot ring and bowl
    m.add(lathe([[1.06, 0], [1.07, 0.1], [0.92, 0.16]], { seg: 24, fillet: 0.05, steps: 2 }), toy, { tone: L.foot, shade: 1.5 });
    m.add(bowl(L), toy);
    m.add(lathe([[0.93, 0.11], [0.3, 0.11], [0.22, 0.2], [0, 0.2]], { seg: 18, fillet: 0.05, steps: 1 }), toy, { tone: L.floor, shade: 1.1 });
    // propeller
    const blades = m.node('blades', [0, 0.36, 0]), bg = bladeGeo(L);
    for (let i = 0; i < BLADES; i++) m.add(bg, toy, { in: blades, r: [0, i / BLADES * TAU + 0.3, 0], ao: false, shade: (x, y, z, nx, ny) => 0.95 + 0.17 * sstep(-0.2, 0.8, ny) });
    m.add(lathe([[0.17, -0.13], [0.19, 0.07], [0, 0.12]], { seg: 14, fillet: 0.03, steps: 1 }), toy, { in: blades, tone: L.tip, ao: false });
    // guard: five fat ribs swirling out of the hub into sockets on the lip
    for (let i = 0; i < RIBS; i++) {
      const a0 = i / RIBS * TAU + 0.63, pts = [0, 0.25, 0.5, 0.75, 1].map((t) => { const r = mix(0.3, 1.04, t), a = a0 + 0.55 * t; return V3(Math.sin(a) * r, 0.575 + 0.04 * Math.sin(Math.PI * (0.35 + 0.65 * t)), Math.cos(a) * r); });
      m.add(tube(pts, (v) => mix(0.056, 0.046, v), 0.036, { seg: 6, rings: 8 }), toy, { tone: L.guard });
      const e = pts[4]; m.add(ball(0.085, 8, 4, 1, 0.62, 1), toy, { tone: L.foot, shade: 1.2, p: [e.x * 1.03, 0.575, e.z * 1.03] });
    }
    // cream piping round the opening
    m.add(ring(0.55, 0.985, 0.985, 0.045, 0.035, { seg: 5, rings: 28 }), toy, { tone: L.guard });
    // wind face on the hub, tipped a little towards the front
    m.add(ring(0.575, 0.345, 0.345, 0.055, 0.055, { seg: 6, rings: 22 }), toy, { tone: L.foot, shade: 1.2 });
    const face = m.node('face', [0, 0.57, 0], undefined, [0.1, 0, 0]), f = { in: face, ao: false }, DR = 0.335, DH = 0.15, at = (x, z, o = 0) => [x, DH * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / DR ** 2)) + o, z];
    m.add(lathe(Array.from({ length: 6 }, (_, i) => { const a = i / 5 * Math.PI / 2; return [Math.cos(a) * DR, Math.sin(a) * DH, 0]; }), { seg: 24 }), toy, { ...f, tone: L.face, shade: 1.08 });
    for (const s of [-1, 1]) m.add(ball(1, 8, 5, 0.075, 0.045, 0.065), toy, { ...f, tone: L.cheek, p: at(s * 0.205, 0.07, -0.006), r: [0, 0, -s * 0.45] });
    const EZ = -0.075, eyes = m.node('eyes', [0, 0, EZ], face), mouth = m.node('mouth', at(0, 0.14), face);
    if (on) {
      for (const s of [-1, 1]) { const p = at(s * 0.105, EZ, -0.004); m.add(ball(1, 8, 5, 0.042, 0.02, 0.075), toy, { in: eyes, ao: false, tone: C.ink, p: [p[0], p[1], 0] }); }
      m.add(ball(1, 10, 5, 0.056, 0.022, 0.066), toy, { in: mouth, ao: false, tone: C.ink, r: [0.25, 0, 0] });
    } else {
      for (const s of [-1, 1]) m.add(tube([-1, -0.5, 0, 0.5, 1].map((k) => { const p = at(s * 0.115 + k * 0.06, EZ + 0.045 * (1 - k * k), 0.003); return [p[0], p[1], p[2] - EZ]; }), 0.02, 0.014, { seg: 6, rings: 6 }), toy, { in: eyes, ao: false, tone: C.ink });
      m.add(ball(1, 8, 5, 0.03, 0.014, 0.026), toy, { in: mouth, ao: false, tone: C.ink });
    }
    // wind curls
    if (on && opts.wind !== false) {
      const wind = m.node('wind'), white = M(0xffffff, { kind: 'glow' });
      for (const q of CURLS) m.add(curlGeo(q, (v) => 0.056 * taper(v), (v) => 0.045 * taper(v)), white, { in: wind, ao: false, shadow: false });
      const g = m.done(), mesh = wind.children[0], core = [], along = [], phase = [];
      for (const q of CURLS) { const c = curlGeo(q, 1e-5, 1e-5).toNonIndexed(), uv = c.attributes.uv, p = c.attributes.position, body = 32 * 24; let top = 0; for (let i = 0; i < body; i++) top = Math.max(top, uv.getY(i)); core.push(...p.array); for (let i = 0; i < p.count; i++) { along.push(i < body ? uv.getY(i) / top : i < body + 12 ? 0 : 1); phase.push(q.ph); } }
      mesh.geometry.userData.curl = { full: mesh.geometry.attributes.position.array.slice(), core, along, phase }; mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
      return g;
    }
    return m.done();
  },
  animate(g, t, opts = {}) {
    const N = (n) => g.getObjectByName(n), on = opts.state !== 'off', face = N('face');
    if (!on) { const b = Math.sin(t * TAU * 0.25); face.scale.set(1, 1 + 0.07 * b, 1); N('mouth').scale.setScalar(1 + 0.25 * b); return; }
    N('blades').rotation.y = -t * 9; // turns so the swept tips trail
    const puff = Math.sin(t * TAU * 1.1), q = t % 2.8 - 2.6; face.scale.set(1 + 0.02 * puff, 1 + 0.12 * puff, 1 + 0.02 * puff); N('mouth').scale.set(1 + 0.16 * puff, 1, 1 + 0.16 * puff); N('eyes').scale.z = q > 0 ? Math.max(0.15, Math.abs(1 - q * 10)) : 1;
    const wind = N('wind'); if (wind && wind.visible && wind.children[0]) blow(wind.children[0], t);
  },
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }],
  hitbox: [
    { type: 'cylinder', size: [1.02, 0.25], pos: [0, 0, 0], note: 'solid foot' },
    { type: 'cylinder', size: [1.25, 0.35], pos: [0, 0.25, 0], note: 'solid petals and guard: stand on top at 0.6 m' },
  ],
  notes: 'A wide sky blue flower bowl with four fat red propeller blades spinning under a swirling cream guard. A little wind face sits in the middle and puffs its cheeks; switched off, the colours fade, the blades stop and it falls asleep. White curls of wind draw themselves in the air above, and they are a separate part that can be hidden. The bowl and guard are solid, so Pip can stand on it.',
};
