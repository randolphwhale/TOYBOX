// Volley Court: a beach court to unroll anywhere. Warm raked sand in a rope frame with shells at the corners, painted lines, and a sagging net
// between two inflatable palms. opts as in the game: { sport, length, width, floor }. All line positions and net heights are the rules' own numbers.
import { Model, V3, TAU, THREE, M, rbox, lathe, tube, extrude, rectPts, ball, roundPath, spread, mix, clamp, tint } from '../worldkit.js';
import { P, enamel, timber, sandTex, matTex, netTex, palm, shell, starfish, puffRing } from './_beachsports.js';

// copied from systems/volley.js (SPORT_DEFS): half sizes, net height above the playing surface, band = depth of a hanging net (0 = to the ground)
const DEF = {
  tennis: { L: 9, W: 4.5, net: 1.05, band: 0, table: 0, mat: 0x35b2ee, line: 0xfffaf0, tape: P.coral, trunk: [P.honey, P.cream] },
  volleyball: { L: 7, W: 4.5, net: 2.45, band: 1, table: 0, mat: 0, line: P.lagoonDeep, tape: P.coral, trunk: [P.honey, P.cream] },
  badminton: { L: 6.5, W: 3.2, net: 1.55, band: 0.7, table: 0, mat: 0x4fd6a4, line: 0xfffaf0, tape: 0x8c5be0, trunk: [P.honey, P.cream] },
  tabletennis: { L: 3, W: 1.8, net: 0.32, band: 0, table: 1, mat: 0, line: 0xfffaf0, tape: P.coral, trunk: [P.honey, P.cream] },
  dodgeball: { L: 8, W: 5, net: 0, band: 0, table: 0, mat: 0xe8a964, wet: true, line: 0xfffaf0, tape: P.coral, trunk: [P.honey, P.cream] },
};
function dims(o = {}) {
  const sport = DEF[o.sport] ? o.sport : 'tennis', D = DEF[sport], L = +o.length > 0 ? clamp(+o.length / 2, 2, 30) : D.L, W = +o.width > 0 ? clamp(+o.width / 2, 1.2, 20) : D.W, floor = o.floor === false ? 0 : 0.15, M0 = sport === 'tabletennis' ? 2.6 : 1.6;
  return { ...D, sport, L, W, floor, surf: floor + D.table, top: floor + D.table + D.net, OW: W + M0, OL: L + M0, nw: W * 2 + (D.table ? 0.3 : 0.6), bandH: D.band || D.net };
}
const sand = (c) => M(c, { tex: sandTex() });
const flatShape = (pts, r, steps = 4) => { const g = new THREE.ShapeGeometry(new THREE.Shape(roundPath(pts.map(([x, y]) => [x, y, r]), r, steps).map((p) => new THREE.Vector2(...p)))); g.rotateX(-Math.PI / 2); return g; };

function lines(m, D) {
  const { L, W, sport } = D, t = sport === 'tabletennis' ? 0.05 : 0.09, y = D.surf + (D.table ? 0.006 : 0.016), col = D.floor ? D.line : 0xfffaf0, mat = M(0xffffff, { tex: 'paint', offset: 2 });
  const ln = (w, d, x, z, c = col) => m.add(flatShape(rectPts(w, d), Math.min(w, d) * 0.49, 3), mat, { p: [x, y, z], tone: c, ao: false, shadow: false });
  // outer frame in one piece with rounded corners: its outer edge is exactly the edge of the court
  const o = new THREE.Shape(roundPath(rectPts(W * 2, L * 2), 0.14, 4).map((p) => new THREE.Vector2(...p))); o.holes.push(new THREE.Path(roundPath(rectPts(W * 2 - 2 * t, L * 2 - 2 * t), 0.08, 4).map((p) => new THREE.Vector2(...p)))); const g = new THREE.ShapeGeometry(o); g.rotateX(-Math.PI / 2); m.add(g, mat, { p: [0, y, 0], tone: col, ao: false, shadow: false });
  if (sport === 'tennis') { for (const s of [-1, 1]) { ln(W * 1.6, t, 0, s * L * 0.55); ln(t, L * 2 - t, s * W * 0.8, 0); } ln(t, L * 1.1, 0, 0); }
  else if (sport === 'badminton') for (const s of [-1, 1]) { ln(W * 2 - t, t, 0, s * L * 0.3); ln(W * 2 - t, t, 0, s * (L - 0.6)); ln(t, L * 0.7, 0, s * L * 0.65); }
  else if (sport === 'volleyball') for (const s of [-1, 1]) ln(W * 2 - t, t, 0, s * L * 0.43);
  else if (sport === 'tabletennis') ln(0.03, L * 2 - t, 0, 0);
  else { ln(W * 2 + 1, 0.22, 0, 0, 0xd8322f); const r = new THREE.RingGeometry(1.34, 1.46, 40); r.rotateX(-Math.PI / 2); m.add(r, mat, { p: [0, y + 0.002, 0], tone: 0xd8322f, ao: false, shadow: false }); for (const s of [-1, 1]) ln(W * 2 - t, 0.12, 0, s * L * 0.75, P.lagoonDeep); }
}

function ground(m, D) {
  const { OW, OL, L, W, floor } = D, E = enamel();
  if (floor > 0) {
    m.add(rbox(OW * 2 - 0.04, floor, OL * 2 - 0.04, 0.05, { seg: 1 }), sand(D.mat ? P.sand : tint(P.sand, -0.03, 0.02)), { ao: false });
    // rope frame: four straight runs, four bends, a coral whipping at every join
    const rope = M(0xffe2ac, { tex: 'rope' }), r = 0.105, c = 0.55, y = 0.105, X = OW - 0.05, Zz = OL - 0.05, run = (a, b) => m.add(tube([a, b], r, r, { seg: 7, rings: 1, caps: false }), rope, { ao: false });
    for (const s of [-1, 1]) { run([s * X, y, -Zz + c], [s * X, y, Zz - c]); run([-X + c, y, s * Zz], [X - c, y, s * Zz]); for (const q of [-1, 1]) {
      m.add(tube(Array.from({ length: 6 }, (_, i) => { const a = i / 5 * Math.PI / 2; return [s * (X - c + Math.sin(a) * c), y, q * (Zz - c + Math.cos(a) * c)]; }), r, r, { seg: 7, rings: 6, caps: false }), rope, { ao: false });
      const band = (x, z, ry) => m.add(puffRing(0.14, 0.24, 9).translate(0, -0.12, 0).rotateX(Math.PI / 2), E, { p: [x, y, z], r: [0, ry, 0], tone: P.coral, ao: false }); band(s * X, q * (Zz - c), 0); band(s * (X - c), q * Zz, Math.PI / 2);
      // a big scallop shell sits in each corner
      const a = Math.atan2(s, q); m.add(shell(0.42), E, { p: [s * (X - 0.46), floor - 0.01, q * (Zz - 0.46)], r: [0, a, 0], tone: s * q > 0 ? 0xffa48e : 0xfff0dc, ao: false }); } }
    // little shells and starfish strung along the rope, never in the way of the ball
    for (const s of [-1, 1]) for (const { i, x } of spread(OL * 2 - 2.4, 3.1)) { const odd = (i + (s > 0 ? 1 : 0)) % 2; odd ? m.add(starfish(0.24), E, { p: [s * (X - 0.33), floor + 0.03, x], r: [0, i * 1.3, 0], tone: P.coral, ao: false }) : m.add(shell(0.18, 14), E, { p: [s * (X - 0.32), floor - 0.005, x], r: [0, s * 1.2 + i, 0], tone: 0xffe2c4, ao: false }); }
  }
  if (D.mat && floor > 0) m.add(flatShape(rectPts(W * 2 + 0.36, L * 2 + 0.36), 0.32, 5), M(D.mat, { tex: D.wet ? sandTex() : matTex(), offset: 1 }), { p: [0, floor + 0.01, 0], ao: false, shadow: false });
}

function net(m, D) {
  const { nw, top, bandH } = D, E = enamel(), small = !!D.table, px = nw / 2 + (small ? 0.02 : 0.06), n = Math.max(8, Math.round(nw / 0.8)), rise = small ? 0.02 : 0.07, y = (x) => top + rise * Math.pow(Math.abs(x) / (nw / 2), 2) * 1; // the tape is exactly at net height in the middle and climbs a touch to the posts
  const h = small ? 0.045 : 0.1, th = small ? 0.022 : 0.055, N = m.node('net', [0, top, 0]), low = top - bandH, belly = small ? 0.02 : 0.12;
  // tape: a long soft roll with coloured ends
  const T = tube(Array.from({ length: n + 1 }, (_, i) => { const x = mix(-px, px, i / n); return [x, y(x) - h, 0]; }), th, h, { seg: 8, rings: n, square: 3.4 });
  m.add(T, E, { tone: 0xfffaf0, ao: false });
  for (const { i, x, n: k } of spread(nw, small ? 0.52 : 1.2)) if (k) { const X = x; if (!small || i % 2 === 0) m.add(rbox(small ? 0.09 : 0.2, h * 2 + 0.02, th * 2 + 0.02, small ? 0.008 : 0.03, { seg: 1 }), E, { p: [X, y(X) - 2 * h - 0.01, 0], tone: D.tape, ao: false }); }
  // the cord: hangs from the tape with a soft belly
  const nx = n * 2, ny = 5, g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, uv = g.attributes.uv, pt = (u, v) => { const x = mix(-px, px, u), hi = y(x) - h * 1.6, lo = low + (D.band ? 0.1 * Math.pow(2 * u - 1, 2) + 0.03 : 0.02); return V3(x, mix(lo, hi, v) - top, belly * Math.sin(Math.PI * u) ** 0.6 * Math.sin(Math.PI * (1 - v) * (D.band ? 0.62 : 1))); };
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, q = pt(u, v); p.setXYZ(i, q.x, q.y, q.z); const k = small ? 3 : 1; uv.setXY(i, q.x * k, q.y * k); } g.computeVertexNormals();
  m.add(g, M(0xffffff, { tex: netTex(), opacity: 0.99, glow: 0.3, side: THREE.DoubleSide }), { in: N, ao: false, shadow: false });
  const hem = Array.from({ length: n + 1 }, (_, i) => pt(i / n, 0)); m.add(tube(hem, small ? 0.012 : 0.032, small ? 0.012 : 0.032, { seg: 6, rings: n }), E, { in: N, tone: D.tape, ao: false });
  // tassels swing from the tape (and from the hem of a high net)
  if (!small) for (const { i, x } of spread(nw - 0.6, 1.2)) { const lowT = D.band && i % 2, q = lowT ? pt((x + px) / (2 * px), 0) : V3(x, y(x) - 2 * h - top, 0.065), k = lowT ? 1 : 0.85;
    m.add(ball(0.055, 6, 4), E, { in: N, p: [q.x, q.y - 0.03, q.z], tone: P.sun, ao: false }); m.add(lathe([[0.03, 0], [0.085, -0.24], [0, -0.2]], { seg: 6, fillet: 0 }), E, { in: N, p: [q.x, q.y - 0.05, q.z], s: k, tone: i % 2 ? D.tape : P.sun, ao: false }); }
  // posts
  for (const s of [-1, 1]) {
    if (small) { m.add(lathe([[0, -0.16], [0.06, -0.16], [0.06, 0.02], [0.035, 0.06], [0.035, D.net + 0.03], [0, D.net + 0.03]], { seg: 10, fillet: 0.015, steps: 1 }), E, { p: [s * px, D.surf, 0], tone: D.tape }); m.add(ball(0.07, 10, 7), E, { p: [s * px, D.top + 0.07, 0], tone: P.sun }); continue; }
    palm(m, s * (px + 0.14), 0, D.floor, top + 0.26, { r: 0.24, cols: D.trunk, face: s > 0 ? 0.2 : 0.65, seed: s + 4, leaf: 0.88, node: m.node('palm' + (s > 0 ? 1 : 0), [0, 0, 0]) });
    m.add(puffRing(0.265, 0.2, 12), E, { p: [s * (px + 0.14), top - 0.17, 0], tone: D.tape });
  }
}

function table(m, D) { // a surfboard maker's idea of a ping-pong table: a thick foam top on four turned legs
  const { L, W, surf, floor } = D, E = enamel(), W0 = timber();
  m.add(extrude(rectPts(W * 2, L * 2).map((q) => [...q, 0.16]), 0.12, { bevel: 0.03, bseg: 1, steps: 4 }), E, { p: [0, surf - 0.06, 0], r: [-Math.PI / 2, 0, 0], tone: 0x2f8fe0, ao: false });
  m.add(extrude(rectPts(W * 2 + 0.1, L * 2 + 0.1).map((q) => [...q, 0.2]), 0.075, { bevel: 0.03, bseg: 1, steps: 4 }), E, { p: [0, surf - 0.075, 0], r: [-Math.PI / 2, 0, 0], tone: P.cream, ao: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.add(lathe([[0, 0], [0.13, 0], [0.13, 0.08], [0.085, 0.16], [0.1, 0.5], [0.15, 0.89], [0, 0.89]], { seg: 12, fillet: 0.04, steps: 1 }), W0, { p: [sx * (W - 0.32), floor, sz * (L - 0.42)] }); m.add(puffRing(0.115, 0.16, 12), E, { p: [sx * (W - 0.32), floor + 0.24, sz * (L - 0.42)], tone: P.coral }); }
  for (const s of [-1, 1]) m.add(rbox(0.1, 0.14, L * 2 - 0.9, 0.035, { seg: 1 }), W0, { p: [s * (W - 0.32), surf - 0.25, 0] });
}

function castles(m, D) { // dodgeball has no net: two sandcastle turrets mark the ends of the centre line
  for (const s of [-1, 1]) { const x = s * (D.W + 0.6), S = sand(P.sand), a = D.floor; m.add(lathe([[0.36, 0], [0.29, 0.34], [0.33, 0.36], [0.33, 0.44], [0, 0.44]], { seg: 16, fillet: 0.03, steps: 1 }), S, { p: [x, a, 0] }); m.add(lathe([[0.2, 0], [0.16, 0.2], [0.19, 0.22], [0.19, 0.27], [0, 0.27]], { seg: 14, fillet: 0.02, steps: 1 }), S, { p: [x, a + 0.43, 0] });
    for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; m.add(rbox(0.12, 0.09, 0.1, 0.025, { seg: 1 }), S, { p: [x + Math.sin(q) * 0.27, a + 0.43, Math.cos(q) * 0.27], r: [0, q, 0] }); }
    m.add(lathe([[0.016, 0], [0.016, 0.42], [0, 0.43]], { seg: 6, fillet: 0 }), enamel(), { p: [x, a + 0.69, 0], tone: P.cream }); const f = m.node('flag' + (s > 0 ? 1 : 0), [x, a + 1.0, 0]); m.add(extrude([[0, -0.12, 0.02], [0.32, 0, 0.04], [0, 0.12, 0.02]], 0.05, { bevel: 0.02, bseg: 1 }), enamel(), { in: f, tone: s > 0 ? P.coral : P.lagoon }); }
}

export default {
  id: 'volley_net', label: 'Volley Court', family: 'Sports and party', size: [12, 1.2, 21],
  build(opts = {}) { const D = dims(opts), m = new Model(); ground(m, D); if (D.table) table(m, D); lines(m, D); if (D.net) net(m, D); else castles(m, D); return m.done({ ao: 0.4 }); },
  animate(group, t) {
    const N = group.getObjectByName('net'); if (N) { N.scale.z = 0.75 + 0.45 * Math.sin(t * TAU / 4); N.rotation.x = 0.035 * Math.sin(t * TAU / 4 + 0.5); }
    for (const i of [0, 1]) { const f = group.getObjectByName('flag' + i); if (f) f.rotation.y = Math.sin(t * TAU / 2 + i * 2) * 0.35; }
  },
  variants: [{ label: 'Volleyball', opts: { sport: 'volleyball' } }, { label: 'Badminton', opts: { sport: 'badminton' } }, { label: 'Table tennis', opts: { sport: 'tabletennis' } }, { label: 'Dodgeball', opts: { sport: 'dodgeball' } }, { label: 'Small tennis court, 6 x 12 m', opts: { width: 6, length: 12 } }, { label: 'Volleyball on your own ground', opts: { sport: 'volleyball', floor: false } }],
  hitbox: (opts = {}) => { const D = dims(opts), out = []; if (D.floor) out.push({ type: 'box', size: [D.OW * 2, D.floor, D.OL * 2], pos: [0, 0, 0], note: 'court floor' });
    if (D.table) out.push({ type: 'box', size: [D.W * 2, 0.12, D.L * 2], pos: [0, D.surf - 0.12, 0], note: 'table top' }, ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ({ type: 'cylinder', size: [0.13, 0.9], pos: [x * (D.W - 0.32), D.floor, z * (D.L - 0.42)], note: 'leg' }))));
    if (D.net) { out.push({ type: 'box', size: [D.nw, D.bandH, 0.1], pos: [0, D.top - D.bandH, 0], bouncy: true, note: 'net: stops Pip and springs him back' }); if (!D.table) for (const s of [-1, 1]) out.push({ type: 'cylinder', size: [0.25, D.top + 0.26 - D.floor], pos: [s * (D.nw / 2 + 0.2), D.floor, 0], note: 'palm post' }); }
    else for (const s of [-1, 1]) out.push({ type: 'cylinder', size: [0.32, 0.7], pos: [s * (D.W + 0.6), D.floor, 0], note: 'sandcastle' });
    return out; },
  notes: 'A beach court in a rope frame with shells at the corners. The lines and the net height are exactly the old ones; only the look is new. The net hangs from a thick tape between two inflatable palms and sways; it stops Pip but springs him back. Each sport keeps its own court: tennis, volleyball, badminton, a table for table tennis, and sandcastles in place of the net for dodgeball. The rope and shells are low enough to walk over.',
};
