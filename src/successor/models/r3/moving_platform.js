import { THREE, Model, M, TAU, gearPts, lathe, smooth, clamp, mix, sstep } from '../worldkit.js';
// Moving Platform: a toy machine that glides through the air. A teal slab on a yellow skirt, a lamp on each corner, and one big steel cog
// lying flat underneath, whose teeth show below the skirt from every side.
const TEAL = 0x25cfbf, FLOOR = 0x12bcab, YELLOW = 0xffcf1f, STEEL = 0xdbe4f7, LAMP = 0xffa01c, LAMP_OFF = 0xe87a1c, WHITE = 0xffffff;
const TOP = 0.5, SKIRT = 0.2;

// ---------------------------------------------------------------- straight facets, so every bevel is a clean line of light
const tint = new THREE.Color();
class Soup { // loose triangles, each with its own colour
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { this.p.push(...a, ...b, ...c); tint.set(col); for (let i = 0; i < 3; i++) this.c.push(tint.r, tint.g, tint.b); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  geo(cos = 0.95) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return smooth(g, cos); }
}
// A plate with cut corners: rings [half width, half depth, corner cut, y, colour of the face up to the next ring] from the bottom up; the last colour paints the top.
function plate(rings, { bottom, x = 0, z = 0 } = {}) {
  const S = new Soup(), R = rings.map(([X, Z, c, y]) => [[X - c, -Z], [-X + c, -Z], [-X, -Z + c], [-X, Z - c], [-X + c, Z], [X - c, Z], [X, Z - c], [X, -Z + c]].map((p) => [p[0] + x, y, p[1] + z])), n = 8;
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; S.quad(R[j][i], R[j][k], R[j + 1][k], R[j + 1][i], rings[j][4]); }
  const last = R[R.length - 1]; for (let i = 1; i < n - 1; i++) { S.tri(last[0], last[i], last[i + 1], rings[R.length - 1][4]); if (bottom != null) S.tri(R[0][0], R[0][i + 1], R[0][i], bottom); }
  return S.geo();
}
// The cog: lies flat, axis Y, centred, crisp chamfers. A tooth points exactly along +X, so neighbours can mesh.
function cog(R, T, N, dep) {
  const S = new Soup(), h = T / 2, b = 0.03, k = (R - b) / R, turn = -0.3 / N * TAU, C = Math.cos(turn), Q = Math.sin(turn), P = gearPts(R, N, dep).map(([x, z]) => [x * C - z * Q, x * Q + z * C]), v = (q, y, s = 1) => [q[0] * s, y, q[1] * s];
  P.forEach((a, i) => { const c = P[(i + 1) % P.length];
    S.tri([0, h, 0], v(c, h, k), v(a, h, k), WHITE); S.tri([0, -h, 0], v(a, -h, k), v(c, -h, k), WHITE);
    S.quad(v(c, h, k), v(c, h - b), v(a, h - b), v(a, h, k), WHITE); S.quad(v(a, -h, k), v(a, b - h), v(c, b - h), v(c, -h, k), WHITE);
    S.quad(v(a, h - b), v(c, h - b), v(c, b - h), v(a, b - h), i % 4 === 1 ? WHITE : 0xa3aed4); }); // tooth tips light, gaps in shade
  return S.geo(0.9);
}

// ---------------------------------------------------------------- layout, shared by build, animate and the game
const sized = (o = {}) => { const s = Array.isArray(o.size) ? o.size : [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2] ?? s[0])]; };
export function layout(opts = {}) {
  const [w, d] = sized(opts), along = opts.along || (w > d * 1.3 ? 'x' : 'z'), W = along === 'x' ? d : w, D = along === 'x' ? w : d, short = Math.min(W, D), k = clamp(short / 2.6, 0.4, 1);
  // one cog, or two meshing where one side is far longer than the other. The teeth stop 5 to 7 cm inside the edge, so nothing leaves the footprint
  const dep = short * 0.062, two = Math.max(W, D) > short * 1.9, R = short / 2 - mix(0.05, 0.07, k), gap = 2 * R - dep + 0.03, at = two ? [-gap / 2, gap / 2] : [0];
  return { along, W, D, k, R, dep, T: 0.26 * mix(0.6, 1, k), teeth: 4 * Math.max(2, Math.round(2.55 * Math.sqrt(R))), cogs: at.map((q, i) => ({ x: W > D ? q : 0, z: W > D ? 0 : q, dir: i ? -1 : 1 })) };
}
const lit = () => M(LAMP, { kind: 'glow' }), dim = () => M(LAMP_OFF, { kind: 'gloss', reflect: 0.02, glow: 0.22 });

function build(opts = {}) {
  const { along, W, D, k, R, dep, T, teeth, cogs } = layout(opts), m = new Model(), X = W / 2, Z = D / 2, body = m.node('carriage', [0, 0, 0], m.root, [0, along === 'x' ? Math.PI / 2 : 0, 0]);
  const paint = M(WHITE, { kind: 'gloss', reflect: 0.02 }), steel = M(WHITE, { kind: 'metal', reflect: 0.5, glow: 0.07 }), under = (x, y, z, nx, ny) => (ny < -0.9 ? 2.2 : 1), put = (g, o = {}) => m.add(g, paint, { in: body, shade: under, ...o });
  // slab: a yellow skirt, a teal wall, one raised edge and a flat floor 5 cm lower
  const b = 0.028, c = 0.16 * k, i = 0.07 * k, edge = 0.27 * k + b, low = TOP - 0.05, r = (d, cut, y, col) => [X - d, Z - d, cut, y, col];
  put(plate([r(b, c, 0, YELLOW), r(0, c, b, YELLOW), r(0, c, SKIRT - b, YELLOW), r(b, c, SKIRT, YELLOW), r(i, c, SKIRT, TEAL), r(i, c, TOP - b, TEAL), r(i + b, c, TOP, TEAL), r(i + edge, 0.02, TOP, FLOOR), r(i + edge + 0.03, 0.02, low, FLOOR)], { bottom: YELLOW }));
  // two bars across the way of travel, one towards each end
  const ix = X - i - edge, iz = Z - i - edge, bw = Math.min(0.66 * Math.max(1, X / 2), ix * 0.7), bd = Math.min(0.165 * Math.max(1, X / 2), iz * 0.17, bw * 0.3), bz = D > W * 1.9 ? iz - Math.min(0.75, iz * 0.35) : iz * 0.45;
  for (const s of [1, -1]) put(plate([[bw, bd, 0.001, low - 0.01, YELLOW], [bw, bd, 0.001, TOP - 0.02, YELLOW], [bw - 0.022, bd - 0.022, 0.001, TOP + 0.002, YELLOW]], { z: s * bz }));
  // the cog on its short axle
  const cy = -0.05 - 0.04 * k - T / 2;
  cogs.forEach(({ x, z, dir }, n) => {
    put(lathe([[R * 0.5, -0.06 - 0.04 * k], [R * 0.5, 0.02]], { seg: 12, fillet: 0 }), { p: [x, 0, z], tone: YELLOW });
    const A = m.node('axle' + n, [x, cy, z], body); A.userData.dir = dir; A.userData.rest = dir > 0 ? 0 : Math.PI / teeth; A.rotation.y = A.userData.rest;
    const up = (x, y, z, nx, ny) => (ny < -0.95 ? 3 : ny < -0.3 ? 1.8 : ny > 0.9 ? 0.7 : 1.4), h = R * 0.24, d = 0.07 * mix(0.6, 1, k);
    m.add(cog(R, T, teeth, dep), steel, { in: A, tone: STEEL, shade: up });
    m.add(lathe([[0, -d], [h * 0.8, -d], [h, 0.01]], { seg: 12, fillet: 0, cos: 0.75 }), steel, { in: A, tone: YELLOW, p: [0, -T / 2, 0], shade: up });
  });
  // a lamp on each corner; opposite corners light together, so each pair is one node
  const lr = 0.105 * k, q = i + b + 0.162 * k; // the whole foot of a lamp stands on the raised edge
  [0, 1].forEach((n) => { const L = m.node('lamps' + n, [0, TOP - 0.004, 0], body), s = n ? 1 : -1;
    for (const e of [1, -1]) m.add(lathe([[lr, 0], [lr, 0.05 * k], [lr * 0.72, 0.14 * k], [0, 0.18 * k]], { seg: 10, fillet: 0.05 * k, steps: 1, cos: 0.2 }), lit(), { in: L, p: [e * s * (X - q), 0, -e * (Z - q)], shadow: false, shade: (x, y) => 0.85 + 0.6 * sstep(0.02 * k, 0.18 * k, y) }); });
  return m.done({ ground: false, ao: 0 });
}

// ---------------------------------------------------------------- what the game drives
// Turn the cog: `metres` is the distance travelled so far along the way it goes, in any direction (it may run backwards).
export function roll(g, metres, opts = {}) { const { R } = layout(opts); g.traverse((o) => { if (/^axle\d/.test(o.name)) o.rotation.y = o.userData.rest + o.userData.dir * metres / R; }); }
// Light the lamps: chase = null, all four steady (standing still); chase = a running number, the two diagonal pairs take turns.
export function light(g, chase = null) {
  for (let i = 0; i < 2; i++) { const L = g.getObjectByName('lamps' + i), on = chase == null || ((Math.floor(chase) % 2) + 2) % 2 === i; if (L) L.traverse((o) => { if (o.isMesh) o.material = on ? lit() : dim(); }); }
}
export default {
  id: 'moving_platform', label: 'Moving Platform', family: 'Contraptions', size: [3, 0.5, 3], build, roll, light, layout,
  animate(g, t, opts = {}) { // there and back again, 6 m each way, as in the game: ease off, glide, ease in, short rest
    const u = ((t % 6) + 6) % 6, go = sstep(0, 2.4, u), back = sstep(3, 5.4, u), v = u % 3, moving = v > 0.12 && v < 2.28; roll(g, 6 * (go - back), opts); light(g, moving ? v * 6 : null);
  },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  palette: [{ key: 'body', label: 'Deck', design: '#25cfbf', shades: ['#12bcab'] }, { key: 'trim', label: 'Skirt and bars', design: '#ffcf1f', shades: [] }, { key: 'lamp', label: 'Lamps', design: '#ffa01c', shades: ['#e87a1c'] }],
  paletteKeeps: ['#dbe4f7'],
  hitbox: (opts = {}) => { const [w, d] = sized(opts); return [{ type: 'box', size: [w, TOP, d], note: 'solid, stand on it. The cog that shows below it is harmless' }]; },
  blurb: 'A flat platform that carries Lad along its route. The wheels underneath roll with the distance travelled, and the lamps show which way it is going.',
  notes: 'A toy machine that glides through the air: a plain teal slab on a yellow skirt, with one big steel cog lying flat under it that turns with the distance travelled. The teal deck, yellow skirt, two yellow bars, four orange corner lamps and the gears underneath all come from Build 42. Long ones carry two cogs that mesh.',
};
