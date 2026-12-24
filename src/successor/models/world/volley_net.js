// Second round, plain: a flat bright court, white lines, and a net of fat cords between two stout posts.
// opts as in the game: { sport, length, width, floor }. All line positions and net heights are the rules' own numbers.
import { Model, TAU, THREE, rbox, lathe, extrude, rectPts, roundPath, spread, clamp, cyl } from '../worldkit.js';
import { shine, plain, WHITE, YELLOW, RED, BLUE, GRAPE } from './_plain.js';
import { cord, cordMat } from './_p_sports.js';
// copied from systems/volley.js (SPORT_DEFS): half sizes, net height above the playing surface, band = depth of a hanging net (0 = to the ground)
const DEF = {
  tennis: { L: 9, W: 4.5, net: 1.05, band: 0, table: 0, court: 0x3f8cf0, out: 0xff9660, line: WHITE, post: YELLOW },
  volleyball: { L: 7, W: 4.5, net: 2.45, band: 1, table: 0, court: 0xffe09a, out: 0xf7b95e, line: BLUE, post: BLUE },
  badminton: { L: 6.5, W: 3.2, net: 1.55, band: 0.7, table: 0, court: 0x2fc48d, out: GRAPE, line: WHITE, post: YELLOW },
  tabletennis: { L: 3, W: 1.8, net: 0.32, band: 0, table: 1, court: 0x3f7ff0, out: 0xb7a0f5, line: WHITE, post: YELLOW },
  dodgeball: { L: 8, W: 5, net: 0, band: 0, table: 0, court: 0xffa94d, out: 0xf0665a, line: WHITE, post: YELLOW },
};
function dims(o = {}) {
  const sport = DEF[o.sport] ? o.sport : 'tennis', D = DEF[sport], L = +o.length > 0 ? clamp(+o.length / 2, 2, 30) : D.L, W = +o.width > 0 ? clamp(+o.width / 2, 1.2, 20) : D.W, floor = o.floor === false ? 0 : 0.15, edge = D.table ? 2.6 : 1.6;
  return { ...D, sport, L, W, floor, surf: floor + D.table, top: floor + D.table + D.net, OW: W + edge, OL: L + edge, nw: W * 2 + (D.table ? 0.3 : 0.6), bandH: D.band || D.net };
}
const path = (w, l, r) => roundPath(rectPts(w, l), r, 2).map((p) => new THREE.Vector2(...p));
const flat = (w, l, r, hole) => { const s = new THREE.Shape(path(w, l, r)); if (hole) s.holes.push(new THREE.Path(path(w - 2 * hole, l - 2 * hole, r * 0.5))); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); };
function lines(m, D) {
  const { L, W, sport } = D, t = D.table ? 0.07 : 0.15, y = D.surf + 0.016, mat = plain(D.floor ? D.line : WHITE, { offset: 2 }), o = { ao: false, shadow: false };
  const ln = (w, d, x, z, k = mat, up = 0) => m.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), k, { ...o, p: [x, y + up, z] });
  m.add(flat(W * 2, L * 2, 0.14, t), mat, { ...o, p: [0, y, 0] }); // the outer edge of the line is exactly the edge of the court
  if (sport === 'tennis') { for (const s of [-1, 1]) { ln(W * 1.6, t, 0, s * L * 0.55); ln(t, L * 2 - t, s * W * 0.8, 0); } ln(t, L * 1.1, 0, 0); }
  else if (sport === 'badminton') for (const s of [-1, 1]) { ln(W * 2 - t, t, 0, s * L * 0.3); ln(W * 2 - t, t, 0, s * (L - 0.6)); ln(t, L * 0.7, 0, s * L * 0.65); }
  else if (sport === 'volleyball') for (const s of [-1, 1]) ln(W * 2 - t, t, 0, s * L * 0.43);
  else if (sport === 'tabletennis') ln(0.05, L * 2 - t, 0, 0);
  else { const red = plain(RED, { offset: 3 }); ln(W * 2 + 1, 0.22, 0, 0, red, 0.003); m.add(new THREE.RingGeometry(1.3, 1.48, 24).rotateX(-Math.PI / 2), red, { ...o, p: [0, y + 0.003, 0] }); for (const s of [-1, 1]) ln(W * 2 - t, 0.12, 0, s * L * 0.75); }
}
function net(m, D) {
  const { nw, top, bandH } = D, small = !!D.table, half = nw / 2, h = small ? 0.04 : 0.08, r = small ? 0.025 : 0.05, low = -bandH + r + 0.01, N = m.node('net', [0, top, 0]), W = cordMat(), post = shine(D.post), o = { in: N, ao: false };
  m.add(rbox(nw + 0.1, h * 2, small ? 0.06 : 0.13, small ? 0.02 : 0.045, { seg: 1 }), post, { p: [0, top - h * 2, 0], ao: false }); // its upper edge is the net height
  for (const { i, n, p } of spread(nw, small ? 0.42 : 0.8)) if (i) { const x = -half + i * p; m.add(cord([[x, -h, 0], [x, low, 0]], r), W, o); if (i === n - 1) break; }
  for (const y of bandH > 0.9 ? [low, (low - h) / 2] : [low]) m.add(cord([[-half, y, 0], [half, y, 0]], r), W, o);
  for (const s of [-1, 1]) m.add(small ? cyl(0.06, 0.06, D.net + 0.14, { seg: 8, bevel: 0.03 }) : lathe([[0.34, 0], [0.32, 0.1], [0.17, 0.28, 0.1], [0.14, top - D.floor + 0.1], [0, top - D.floor + 0.16]], { seg: 10, fillet: 0.05, steps: 1, cos: 0.2 }), post, { p: [s * (half + (small ? 0.03 : 0.08)), small ? D.surf - 0.08 : D.floor, 0] });
}
export default {
  id: 'volley_net', label: 'Volley Court', family: 'Sports and party', size: [12.2, 1.36, 21.2],
  build(opts = {}) {
    const D = dims(opts), { L, W, floor, surf } = D, m = new Model(), post = shine(D.post);
    if (floor) m.add(extrude(rectPts(D.OW * 2, D.OL * 2), floor, { bevel: 0.05, round: 0.6, steps: 3, bseg: 1 }), plain(D.out), { p: [0, floor / 2, 0], r: [-Math.PI / 2, 0, 0], ao: false });
    if (D.table) { // the court colour is the table top
      m.add(extrude(rectPts(W * 2, L * 2), 0.14, { bevel: 0.04, round: 0.16, steps: 2, bseg: 1 }), shine(D.court), { p: [0, surf - 0.07, 0], r: [-Math.PI / 2, 0, 0], ao: false });
      for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(lathe([[0.11, 0], [0.18, 0.9]], { seg: 8, fillet: 0 }), post, { p: [x * (W - 0.34), floor, z * (L - 0.44)] });
    } else if (floor) m.add(flat(W * 2, L * 2, 0.14), plain(D.court, { offset: 1 }), { p: [0, floor + 0.008, 0], ao: false, shadow: false });
    lines(m, D);
    if (D.net) net(m, D); else for (const s of [-1, 1]) m.add(lathe([[0.4, 0], [0.38, 0.1], [0.24, 0.16, 0.05], [0.09, 0.72], [0, 0.76]], { seg: 10, fillet: 0.04, steps: 1, cos: 0.2 }), post, { p: [s * (W + 0.75), floor, 0] });
    return m.done({ ao: 0.3 });
  },
  animate(group, t) { const N = group.getObjectByName('net'); if (N) N.rotation.x = 0.05 * Math.sin(t * TAU / 4); },
  variants: [{ label: 'Volleyball', opts: { sport: 'volleyball' } }, { label: 'Badminton', opts: { sport: 'badminton' } }, { label: 'Table tennis', opts: { sport: 'tabletennis' } }, { label: 'Dodgeball', opts: { sport: 'dodgeball' } }, { label: 'Small tennis court, 6 x 12 m', opts: { width: 6, length: 12 } }],
  hitbox: (opts = {}) => {
    const D = dims(opts), out = []; if (D.floor) out.push({ type: 'box', size: [D.OW * 2, D.floor, D.OL * 2], pos: [0, 0, 0], note: 'court floor' });
    if (D.table) out.push({ type: 'box', size: [D.W * 2, 0.14, D.L * 2], pos: [0, D.surf - 0.14, 0], note: 'table top' }, ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ({ type: 'cylinder', size: [0.16, 0.88], pos: [x * (D.W - 0.34), D.floor, z * (D.L - 0.44)], note: 'leg' }))));
    if (D.net) { out.push({ type: 'box', size: [D.nw, D.bandH, 0.13], pos: [0, D.top - D.bandH, 0], bouncy: true, note: 'net: stops Lad and springs him back' }); if (!D.table) for (const s of [-1, 1]) out.push({ type: 'cylinder', size: [0.17, D.top + 0.16 - D.floor], pos: [s * (D.nw / 2 + 0.08), D.floor, 0], note: 'post' }); }
    else for (const s of [-1, 1]) out.push({ type: 'cylinder', size: [0.32, 0.74], pos: [s * (D.W + 0.75), D.floor, 0], note: 'cone' });
    return out;
  },
  notes: 'A flat bright court with clean lines and a net of a few thick cords between two stout posts. The line positions and net heights are exactly the old ones. Each sport has its own colours: tennis, volleyball, badminton, a big table for table tennis, and two cones in place of the net for dodgeball. The net sways a little, stops Lad and springs him back.',
};
