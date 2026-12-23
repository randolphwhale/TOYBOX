// Brick: three courses of four fat bricks laid as a pinwheel round a small middle stone, turning the other way on each course, so the
// corners really interlock and all four sides look alike. The mortar is the exact 1 m cube; the bricks stand 1 to 2 cm proud of it, less than
// their rounded edge, so touching cubes meet in one soft crease: no daylight, no flicker.
import { Model, M, paint, softBlobs, V3, TAU, THREE, rng, rbox, warp, clamp, sstep, extrude, heartPts, lump } from '../worldkit.js';

const LONG = 0.635, GAP = 0.009, OUT = 0.022, R0 = 0.055, CH = 1 / 3;           // a face shows one long side and one end per course
const ROSE = [0xff8d86, 0xff7680, 0xffa68e, 0xf4667a], MORTAR = 0xfff0d2, INNER = new THREE.Color(0xffd9bd);
// fired clay: soft warm clouds and a few fat pale flecks. 1.5 m a tile
const clay = () => M(0xffffff, { tex: paint('rosebrick', 256, 256, 1.5, (g, w, h) => { g.fillStyle = '#fffaf6'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 51, 30, 20, 56, ['#f0a890', '#ffffff'], 0.24); softBlobs(g, w, h, 23, 46, 4, 9, ['#d88a78', '#ffffff'], 0.34); }) });

// The 12 bricks of a cube: centre, size, tone. `sink` pushes the outside back a little: some proud, some sunken.
function layout(seed = 0) {
  const R = rng(seed * 31 + 7), out = [], S = 1 - LONG;
  for (let c = 0; c < 3; c++) for (let q = 0; q < 4; q++) {
    const flip = c % 2 ? -1 : 1, sink = (q + c + seed) % 2 ? 0 : 0.009 + R() * 0.007, end = R() * 0.012, y0 = c ? c * CH + GAP : 0, y1 = c === 2 ? 1.012 - [0, 0.012, 0.004, 0.014][(q + seed) % 4] : (c + 1) * CH - GAP;
    // laid along the front (+Z), touching the left corner; then turned q quarter turns
    const w = LONG - GAP + OUT - end, d = S - GAP + OUT - sink, h = y1 - y0, x = flip * (-0.5 - OUT + end + w / 2), z = 0.5 + OUT - sink - d / 2;
    out.push({ c, q, w, h, d, x, z, y: y0, a: q * TAU / 4, tone: ROSE[(q * 3 + c * 2 + seed + (R() < 0.3 ? 1 : 0)) % 4], seed: c * 4 + q });
  }
  return out;
}
const place = (b) => { const s = Math.sin(b.a), c = Math.cos(b.a); return [b.x * c + b.z * s, b.y, -b.x * s + b.z * c]; };
// a plump brick; `snap` = metres broken off the +x end, leaving fat jagged teeth of pale clay
function brickGeo(b, snap = 0) {
  if (!snap) return rbox(b.w, b.h, b.d, R0, { seg: 1 });
  const x0 = -b.w / 2, x1 = b.w / 2 - snap, z = b.d / 2, s = b.seed % 2 ? 1 : -1;
  const g = extrude([[x0, -z, 0.05], [x1 - 0.04 * s, -z, 0.02], [x1 + 0.09, -z * 0.45, 0.03], [x1 - 0.05, -z * 0.02, 0.02], [x1 + 0.06, z * 0.5, 0.03], [x1 - 0.03 + 0.04 * s, z, 0.02], [x0, z, 0.05]], b.h, { bevel: 0.045, steps: 1, bseg: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, b.h / 2, 0); warp(g, (v) => { if (v.x > x1 - 0.1) v.x += (v.y / b.h - 0.5) * 0.14 * s; }, 0.55);
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), t = new THREE.Color(b.tone), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) { const pale = p.getX(i) > x1 - 0.12 && p.getX(i + 1) > x1 - 0.12 && p.getX(i + 2) > x1 - 0.12 && n.getX(i) + n.getX(i + 1) + n.getX(i + 2) > 0.9; for (let j = 0; j < 3; j++) c.copy(pale ? INNER : t).toArray(col, (i + j) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const middle = 2 * LONG - 1; // side of the hole in the pinwheel
const heart = () => extrude(heartPts(0.19, 14), 0.03, { bevel: 0.01, round: 0, bseg: 1 });

function cube(m, o = [0, 0, 0], seed = 0) {
  const mat = clay(), at = (x, y, z) => [o[0] + x, o[1] + y, o[2] + z];
  m.add(rbox(1, 0.98, 1, 0.05, { seg: 1 }), mat, { p: at(0, 0.005, 0), tone: MORTAR });
  for (const b of layout(seed)) m.add(brickGeo(b), mat, { p: at(...place(b)), r: [0, b.a, 0], tone: b.tone });
  // the middle stone with a little heart: only the top brick of a stack shows it
  m.add(rbox(middle - 0.03, 0.2, middle - 0.03, 0.035, { seg: 1 }), mat, { p: at(0, 0.805, 0), tone: 0xffffff });
  m.add(heart(), mat, { p: at(0, 1.005, 0), r: [-Math.PI / 2, 0, 0], tone: ROSE[1] });
}

const FLY = 1.15, LOOP = 2.6; // seconds in the air, seconds per loop
function pose(g, u) { // u = seconds since the hit
  for (let i = 0, n; (n = g.getObjectByName('piece' + i)); i++) {
    const { from, vel, spin, turn } = n.userData, f = clamp(u, 0, FLY), s = 1 - sstep(FLY - 0.3, FLY, u);
    n.position.set(from[0] + vel[0] * f, Math.max(from[1] + vel[1] * f - 4.6 * f * f, 0.12), from[2] + vel[2] * f);
    n.rotation.set(spin[0] * f, turn + spin[1] * f, spin[2] * f); n.scale.setScalar(Math.max(0.001, s)); n.visible = s > 0.002;
  }
}
function broken(m) {
  const mat = clay(), R = rng(5); let i = 0;
  const piece = (from, turn, vy) => { const n = m.node('piece' + i++, from, m.root, [0, turn, 0]), l = Math.hypot(from[0], from[2]) || 1, sp = 1.15 + R() * 0.6; n.userData.from = from; n.userData.turn = turn; n.userData.vel = [from[0] / l * sp, vy, from[2] / l * sp]; n.userData.spin = [(R() - 0.5) * 5, (R() - 0.5) * 4, (R() - 0.5) * 5]; return n; };
  for (const b of layout(0)) {
    if ((b.c === 0 && b.q % 2) || (b.c === 1 && b.q === 2)) continue; // those went to bits (the rubble below)
    const snap = [1, 3, 6, 9].includes(b.seed) || b.seed % 3 === 1 ? 0.25 : 0, p = place(b); p[1] += b.h / 2; const n = piece(p, b.a, 1.2 + b.c * 1.25 + R() * 0.7);
    m.add(brickGeo(b, snap), mat, { in: n, p: [0, -b.h / 2, 0], tone: snap ? 0xffffff : b.tone });
    if (b.seed % 4 === 0) m.add(rbox(b.w * 0.6, 0.05, b.d * 0.7, 0.024, { seg: 1 }), mat, { in: n, p: [-0.05, -b.h / 2 - 0.03, 0], tone: MORTAR }); // mortar still stuck on
  }
  const st = piece([0, 0.9, 0], 0, 5.2); m.add(rbox(middle - 0.03, 0.2, middle - 0.03, 0.035), mat, { in: st, p: [0, -0.1, 0], tone: 0xfff2dc }); m.add(heart(), mat, { in: st, p: [0, 0.095, 0], r: [-Math.PI / 2, 0, 0], tone: ROSE[1] });
  for (let k = 0; k < 2; k++) { const n = piece([k ? 0.3 : -0.3, 0.35, k ? -0.2 : 0.25], 0, 2.6 + k); n.userData.spin = [0, k ? 2 : -2, 0]; for (let j = 0; j < 7; j++) { const s = 0.05 + R() * 0.06; m.add(lump(s, { seed: j + k * 9, detail: 1, amp: 0.25 }), mat, { in: n, p: [(R() - 0.5) * 1.8, R() * 0.8, (R() - 0.5) * 1.8], tone: j % 3 ? ROSE[j % 4] : MORTAR, ao: false }); } }
}

export default {
  id: 'brick', label: 'Brick', family: 'Contraptions', size: [1, 1, 1],
  build(opts = {}) {
    const m = new Model();
    if (opts.state === 'broken') { broken(m); const g = m.done({ ao: 0.35, ground: false }); pose(g, 0.42); return g; }
    if (opts.wall) { const [nx, ny] = opts.wall; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) cube(m, [i - (nx - 1) / 2, j, 0], (i + j * 2) % 4); } else cube(m, [0, 0, 0], opts.seed || 0);
    return m.done({ ao: 0.4 });
  },
  animate(g, t, opts = {}) { if (opts.state === 'broken') pose(g, ((t % LOOP) + LOOP) % LOOP - 0.15); },
  variants: [{ label: 'Whole', opts: {} }, { label: 'Broken', opts: { state: 'broken' } }, { label: 'Wall, 3 x 2', opts: { wall: [3, 2] } }],
  hitbox: (opts = {}) => (opts.state === 'broken' ? [] : [{ type: 'box', size: opts.wall ? [opts.wall[0], opts.wall[1], 1] : [1, 1, 1], note: 'solid until it breaks' }]),
  notes: 'A cube of plump rose bricks in cream mortar, laid like a pinwheel round a middle stone with a small heart, so the corners truly interlock and every side looks right. It is solid; when it breaks, whole bricks, snapped halves and rubble fly apart. Rows and walls meet in one soft crease, and the tones shift a little from cube to cube.',
};
