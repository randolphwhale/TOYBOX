// Bouncer: a weapon mod that makes shots bounce. A bold dark hexagon with an emerald enamel shell, open along the top between its two pale rims; three turns of a
// steel spring stand in its window and hold up a bright rubber ball. A steel claw under it bites onto the weapon. Metres, life size as a pickup.
//
// THE HOUSING IS SHARED. modHousing({ color, open, mount }) is the empty module every weapon mod can use: give it the mod's colour and stand
// another working part in the window (a frost crystal, a wick and flame, a spark gap). Space inside: see WINDOW. `open: false` closes the top side.
// Origin of a module: the middle of the hexagon. +Y is up through the ball, the faces look along +Z and -Z and are the same.
import * as K from '../kit.js';
import blasterPiece, { shot, MUZZLE } from './_spells_blaster.js';
import swordPiece from './_spells_sword.js';
const { V3, THREE, TAU, mix, sstep, clamp } = K;
export const COLOR = '#6af274';                                              // the Bouncer's green (6be36b in the game)
const GUN = '#2b3150', STEEL = '#a9b4c6', RUBBER = '#8dfa4c';

// ---------- the housing's painted texture. Every strip runs along one side of the hexagon; the rows are listed here
const S = 128, PX = 128 / 0.44, ROW = { face: [0, 26], wall: [26, 44], lip: [44, 48], drop: [48, 52], rim: [52, 64], edge: [64, 68], band: [68, 88], jaw: [88, 104], pad: [104, 112], steel: [112, 116], gun: [116, 128] };
const paintHousing = (color) => K.paint(S, S, (g) => {
  // close shades of the mod's colour: light turns a little to yellow, shade a little to blue, the short way round the colour wheel
  const hsl = new THREE.Color(color).getHSL({}), shade = (to, turn, l) => { const d = ((to - hsl.h + 1.5) % 1) - 0.5, q = new THREE.Color().setHSL((hsl.h + clamp(d, -turn, turn) + 1) % 1, Math.min(1, hsl.s + 0.03), clamp(hsl.l + l, 0, 0.93)); return `#${q.getHexString()}`; };
  const cool = hsl.h > 0.17 ? 0.64 : 0, main = shade(cool, 0.075, -0.33), soft = shade(cool, 0.06, -0.26), mid = shade(cool, 0.095, -0.41), deep = shade(cool, 0.12, -0.48), lit = shade(cool, 0.03, -0.12), pale = shade(0.16, 0.03, 0.15), mint = shade(cool, 0.02, 0.09);
  const rows = ([y0, y1], stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [t, k] of stops) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, y0, S, y1 - y0); };
  const across = ([y0, y1], stops) => { const q = g.createLinearGradient(0, 0, S, 0); for (const [t, k] of stops) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, y0, S, y1 - y0); };
  // face plate: dark by the window, a little lighter outside, one broad brushed sheen lying across it
  rows(ROW.face, [[0, '#191d36'], [0.2, '#232843'], [0.75, GUN], [1, '#39426a']]);
  across(ROW.face, [[0, K.hex('#14172e', 0.35)], [0.16, K.hex('#14172e', 0)], [0.44, K.hex('#8ea3d6', 0)], [0.6, K.hex('#8ea3d6', 0.26)], [0.72, K.hex('#8ea3d6', 0)], [0.86, K.hex('#14172e', 0)], [1, K.hex('#14172e', 0.35)]]);
  rows(ROW.wall, [[0, '#262c49'], [0.2, '#191d35'], [0.5, '#14172c'], [0.8, '#191d35'], [1, '#262c49']]);
  rows(ROW.lip, [[0, '#5a688f'], [1, '#5a688f']]); rows(ROW.drop, [[0, '#11142a'], [1, '#11142a']]);
  // enamel: the plate's shadow on it, a rich middle, light gathering at the outer edge, and a soft gloss across each side
  rows(ROW.rim, [[0, mid], [0.12, lit], [0.2, mint], [1, pale]]); rows(ROW.edge, [[0, pale], [1, pale]]);
  rows(ROW.band, [[0, lit], [0.1, soft], [0.3, main], [0.42, mid], [0.44, deep], [0.54, deep], [0.56, lit], [0.6, soft], [0.72, main], [0.9, soft], [1, lit]]);
  for (const k of ['band']) across(ROW[k], [[0, K.hex(deep, 0.35)], [0.14, K.hex(deep, 0)], [0.3, K.hex(lit, 0)], [0.42, K.hex(lit, 0.5)], [0.56, K.hex(lit, 0.5)], [0.6, K.hex(lit, 0)], [0.84, K.hex(deep, 0)], [1, K.hex(deep, 0.35)]]);
  rows(ROW.jaw, [[0, '#5d6984'], [0.35, STEEL], [0.75, '#c9d3e0'], [1, '#8793aa']]); rows(ROW.pad, [[0, '#59637f'], [1, '#59637f']]); rows(ROW.steel, [[0, '#e4ebf3'], [1, '#e4ebf3']]); rows(ROW.gun, [[0, '#39426a'], [1, GUN]]);
});
const row = (k, t) => 1 - mix(ROW[k][0] + 0.6, ROW[k][1] - 0.6, t) / S;

// ---------- the housing's shape
// Section through one side of the frame: [distance from the centre, z]. Two gunmetal plates set into a deeper coloured rim
const IN = 0.212, OUT = 0.46, HALF = 0.16, RIM = 0.195, CUT = 0.17, C30 = Math.cos(Math.PI / 6), T30 = Math.tan(Math.PI / 6), BAR = 0.163;
const HALF_SECTION = [[IN, 0.146], [0.226, HALF], [0.345, HALF], [0.352, RIM], [0.44, RIM], [OUT, RIM - 0.02]];
const SECTION = [[IN, -0.146], ...HALF_SECTION, ...HALF_SECTION.slice(1).reverse().map(([a, z]) => [a, -z])];
const SKIN = [['wall', 0, 1], ['lip', 0, 1], ['face', 0, 1], ['drop', 0, 1], ['rim', 0, 1], ['edge', 0, 1], ['band', 0, 1], ['edge', 1, 0], ['rim', 1, 0], ['drop', 1, 0], ['face', 1, 0], ['lip', 1, 0]];
export const WINDOW = { floor: -IN, inner: IN, depth: HALF * 2, gap: CUT, outer: OUT, foot: -0.505 }, JAW = 0.495; // for the part that goes inside
class Faces { // flat facets with their own normals, so the bevels stay crisp
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; }
  poly(q, n, uv) { // q: corners in order; n: one normal or one per corner; turned to face the normal by itself
    const N = Array.isArray(n) ? n : q.map(() => n), a = V3(), b = V3(), f = V3(); for (let i = 1; i < q.length - 1; i++) f.add(a.copy(q[i]).sub(q[0]).cross(b.copy(q[i + 1]).sub(q[0]))); const ok = f.dot(N[0]) >= 0;
    for (let i = 1; i < q.length - 1; i++) { if (a.copy(q[i]).sub(q[0]).cross(b.copy(q[i + 1]).sub(q[0])).lengthSq() < 1e-14) continue; for (const k of ok ? [0, i, i + 1] : [0, i + 1, i]) { this.p.push(q[k].x, q[k].y, q[k].z); this.n.push(N[k].x, N[k].y, N[k].z); this.t.push(...uv[k]); const h = sstep(-0.5, 0.3, q[k].y); this.c.push(mix(0.6, 1, h), mix(0.72, 1, h), mix(0.86, 1, h)); } }
  }
  geo() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.t, 2)); g.setAttribute('color', new F(this.c, 3)); return K.weld(g); }
}
function frame(f, open) {
  const dir = (d) => { const a = d * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; }, sides = [90, 30, -30, -90, -150, -210, -270], k = 2 / Math.sqrt(3);
  const path = SECTION.map(([a]) => { // corners of the hexagon at this distance, sharp on the dark plates, cut by a narrow chamfer on the enamel
    const l = [], c = a > 0.4 ? 0.024 : 0; for (let i = 0; i < 6; i++) { const [x, y] = dir(60 - i * 60), [x0, y0] = dir(sides[i]), [x1, y1] = dir(sides[i + 1]); l.push([x * a * k - y0 * c, y * a * k + x0 * c], [x * a * k + y1 * c, y * a * k - x1 * c]); }
    if (!open) return [...l, l[0]];
    const y = (a - CUT * C30) / 0.5, onTop = a * T30 > CUT; // where the cut meets the slanting side; nearer the window the top side is gone altogether
    for (const [s, m] of [[1, l.slice(0, 2)], [-1, l.slice(10)]]) for (const q of m) if (q[0] * s < CUT) { q[0] = CUT * s; q[1] = y; }
    return [[CUT, onTop ? a : y], ...l, [-CUT, onTop ? a : y]];
  });
  const n = SECTION.length, segs = path[0].length - 1, off = open ? 0 : 1;
  for (let j = 0; j < n; j++) {
    const j1 = (j + 1) % n, [a0, z0] = SECTION[j], [a1, z1] = SECTION[j1], L = Math.hypot(a1 - a0, z1 - z0), na = (z1 - z0) / L, nz = (a1 - a0) / L, [name, r0, r1] = SKIN[j]; // the section runs clockwise seen along the side
    for (let i = 0; i < segs; i++) {
      if (open && (i === 0 || i === segs - 1) && (name === 'rim' || name === 'edge')) continue; // drawn below, whole, right across the top
      const e = i + off, cham = e % 2 === 1, d = cham ? (sides[(e - 1) / 2] + sides[(e + 1) / 2]) / 2 : sides[(e / 2) % 6], [x, y] = dir(d), nn = V3(-na * x, -na * y, nz);
      const q = [[path[j][i], z0, r0], [path[j][i + 1], z0, r0], [path[j1][i + 1], z1, r1], [path[j1][i], z1, r1]];
      const u = ([px, py]) => (cham ? 0.01 : clamp(0.5 + (-px * y + py * x) * PX / S, 0.01, 0.99));
      f.poly(q.map(([p, z]) => V3(p[0], p[1], z)), nn, q.map(([p, , r]) => [u(p), row(name, r)]));
    }
  }
  for (const s of [-1, 1]) for (const z of [-1, 1]) { // the bolt that holds the plates together at each side corner
    const c = V3(s * 0.322, 0, z * HALF), O = (r, i, d) => c.clone().add(V3(Math.cos(i / 6 * TAU) * r, Math.sin(i / 6 * TAU) * r, z * d)), uv = (k, t = 0.5) => Array(6).fill([0.5, row(k, t)]);
    for (let i = 0; i < 6; i++) f.poly([O(0.042, i, 0), O(0.042, i + 1, 0), O(0.032, i + 1, 0.016), O(0.032, i, 0.016)], O(1, i + 0.5, 1).sub(c).normalize(), uv('jaw', 0.2).slice(2));
    f.poly(Array.from({ length: 6 }, (_, i) => O(0.032, i, 0.016)), V3(0, 0, z), uv('jaw', 0.3));
  }
  // a dark web each side of the spring closes the window, so the steel and the ball always stand against dark metal
  for (const s of [-1, 1]) {
    const q = [[0.136, -0.2], [0.236, -0.03], [0.246, 0], [0.206, 0.075], [0.136, -0.005]], at = (i, z) => V3(s * q[i][0], q[i][1], z), T = 0.03;
    for (const z of [-1, 1]) f.poly(q.map((_, i) => at(i, z * T)), V3(0, 0, z), q.map(([, y]) => [0.5, row('wall', mix(0.5, 0.95, sstep(-0.2, 0.08, y)))]));
    f.poly([at(3, -T), at(3, T), at(4, T), at(4, -T)], V3(-s * 0.75, 0.66, 0), Array(4).fill([0.5, row('lip', 0.5)])); f.poly([at(4, -T), at(4, T), at(0, T), at(0, -T)], V3(-s, 0, 0), Array(4).fill([0.5, row('wall', 0.3)]));
  }
  if (open) for (const [s, e] of [[1, 0], [-1, segs]]) for (const [ids, name, r] of [[[0, 1, 2, 3, 10, 11], 'wall', 0.3], [[3, 6, 7, 10], 'band', 0.35]]) f.poly(ids.map((j) => V3(s * CUT, path[j][e][1], clamp(SECTION[j][1], -BAR, BAR))), V3(-s, 0, 0), ids.map(() => [0.5, row(name, r)]));
  // the rim runs on over the gap, front and back, so the hexagon is whole; the ball springs up between the two bars
  if (open) for (const z of [-1, 1]) {
    const B = [[0.352, BAR], [0.352, RIM], [0.44, RIM], [OUT, RIM - 0.02], [OUT, BAR]], K5 = [['drop', 0, 1, 0, -1], ['rim', 0, 1, 1, 0], ['edge', 0, 1, 0.7, 0.7], ['band', 0.02, 0.12, 0, 1], ['band', 0.35, 0.35, -1, 0]];
    const J5 = [0, z > 0 ? 4 : 9, z > 0 ? 5 : 8, z > 0 ? 6 : 7], whole = (i) => i === 1 || i === 2;
    K5.forEach(([name, r0, r1, nz, ny], i) => { const [y0, z0] = B[i], [y1, z1] = B[(i + 1) % 5], at = (s, y, d, k) => V3(whole(i) ? path[J5[k]][s > 0 ? 1 : segs - 1][0] : s * CUT, y, d * z), u = (s) => 0.5 + s * CUT * PX / S; f.poly([at(-1, y0, z0, i), at(1, y0, z0, i), at(1, y1, z1, i + 1), at(-1, y1, z1, i + 1)], V3(0, ny, nz * z).normalize(), [[u(-1), row(name, r0)], [u(1), row(name, r0)], [u(1), row(name, r1)], [u(-1), row(name, r1)]]); });
  }
}
// a bar with a oblong section, bevelled on its outside, led along a list of [centre, sideways direction, half thickness]; `w` = half width along `ax`
function bar(f, list, ax, w, bev) {
  const ring = list.map(([c, o, h]) => [[-h, -w], [-h, w], [h - bev, w], [h, w - bev], [h, bev - w], [h - bev, -w]].map(([a, b]) => c.clone().addScaledVector(o, a).addScaledVector(ax, b)));
  const N = [[-1, 0], [0, 1], [0.7, 0.7], [1, 0], [0.7, -0.7], [0, -1]], K6 = ['pad', 'jaw', 'steel', 'jaw', 'steel', 'jaw'];
  const m = list.length; for (let i = 0; i < m - 1; i++) { const i1 = i + 1; for (let k = 0; k < 6; k++) { const k1 = (k + 1) % 6, nn = (q) => list[q][1].clone().multiplyScalar(N[k][0]).addScaledVector(ax, N[k][1]).normalize(); const u = [i / m, (i + 1) / m]; f.poly([ring[i][k], ring[i][k1], ring[i1][k1], ring[i1][k]], [nn(i), nn(i), nn(i1), nn(i1)], [[u[0], row(K6[k], 0)], [u[0], row(K6[k], 1)], [u[1], row(K6[k], 1)], [u[1], row(K6[k], 0)]]); } }
  for (const [i, j] of [[0, 1], [m - 1, m - 2]]) f.poly(ring[i], list[i][0].clone().sub(list[j][0]).normalize(), ring[i].map(() => [0.5, row('jaw', 0.5)]));
}
// block with bevelled edges for the foot: [half width, y] of its outline from the top, half depth d
function foot(f, d, y0, y1, w0, w1) {
  const b = 0.012, g = K.extrude([[-w0, y0], [-w1, y1], [w1, y1], [w0, y0]], d * 2, { bevel: b, bevelSeg: 1 }), n = g.index.count, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < n; i += 3) { const q = [0, 1, 2].map((k) => V3().fromBufferAttribute(P, g.index.getX(i + k))), fn = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(), edge = Math.max(Math.abs(fn.x), Math.abs(fn.y), Math.abs(fn.z)) < 0.93; if (fn.y > 0.5) continue; f.poly(q, fn, q.map(() => [0.5, edge ? row('lip', 0.5) : row('gun', 0.5)])); }
}
// mounts, all in module units. claw: two steel jaws round a barrel of radius `grip`, under the hexagon. hooks: two steel hooks from the
// back plate round a flat blade, `blade` = [half width, half thickness, distance behind the hexagon's middle]. none: bare
const MOUNT = {
  claw(f, { grip = 0.08, cuts = 4 }) {
    foot(f, 0.1, -0.445, -0.505, 0.165, 0.12); const cy = -JAW - grip, N = cuts;
    for (const s of [-1, 1]) { const L = []; for (let i = 0; i <= N; i++) { const t = i / N, a = mix(0.05, 2.4, t), o = V3(s * Math.sin(a), Math.cos(a), 0), h = mix(0.042, 0.03, t); L.push([V3(0, cy, 0).addScaledVector(o, grip + h), o, h]); } bar(f, L, V3(0, 0, 1), 0.09, 0.014); }
  },
  hooks(f, { blade: [w, h, z] }) { // z: how far behind the hexagon the middle of the blade lies
    for (const s of [-1, 1]) {
      const p = [[0.33, 0.145], [0.33, z - h * 0.05], [w * 0.98, z + h * 0.55], [w * 0.72, z + h * 0.86], [w * 0.3, z + h * 1.14]].map(([x, d], i) => V3(s * (x + (i === 2 ? 0.03 : 0)), 0, -d)), o = [[1, 0], [1, 0], [0.8, -0.6], [0.45, -0.9], [0.4, -0.92]].map(([x, d]) => V3(s * x, 0, d).normalize());
      bar(f, p.map((c, i) => [c, o[i], i > 3 ? 0.022 : 0.028]), V3(0, 1, 0), 0.085, 0.01);
    }
  },
  none() {},
};
const HMAT = new Map(), HGEO = new Map();
export function housingMaterial(color = COLOR) { if (!HMAT.has(color)) HMAT.set(color, K.mat('#ffffff', { finish: 'metal', map: paintHousing(color), vertexColors: true, env: 0.2, spec: 0.5, sharp: 34, rim: 0.04, emissive: '#ffffff', glow: 0.16 })); return HMAT.get(color); }
// the empty module as one mesh. color: the mod's own; open: a slot along the top between the front and back rims; mount: 'claw' | 'strap' | 'none'; seat: the round cup on the window floor
export function modHousing({ color = COLOR, open = true, mount = 'claw', seat = true, ...o } = {}) {
  const key = JSON.stringify([open, mount, seat, o]);
  if (!HGEO.has(key)) {
    const f = new Faces(); frame(f, open); MOUNT[mount](f, o);
    if (seat) { // the round cup: a wall, and a lit bevel that closes on the spring's flat end turn. It stays inside the frame's lips
      const n = 16, dir = (i) => V3(Math.sin(i / n * TAU), 0, Math.cos(i / n * TAU)), P = [[0.144, -IN], [0.144, SEAT + 0.028], [0.122, SEAT + 0.04]], N = [[1, 0], [0.5, 0.86]], R = ['gun', 'lip'];
      for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const at = (m, q) => dir(m).multiplyScalar(P[q][0]).setY(P[q][1]), nn = (m) => dir(m).multiplyScalar(N[k][0]).setY(N[k][1]); f.poly([at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], [nn(i), nn(i + 1), nn(i + 1), nn(i)], Array(4).fill([0.5, row(R[k], 0.3)])); }
    }
    HGEO.set(key, f.geo());
  }
  const m = new THREE.Mesh(HGEO.get(key), housingMaterial(color)); m.name = 'modHousing'; m.castShadow = m.receiveShadow = true; return m;
}

// ---------- the spring: a flat closed turn at each end with the climbing turns growing out of it, and a dark guide rod down its middle.
// The wire's inner side lies against the rod and is left out. Pressing it is one morph: every turn sinks, the rod shortens with it
const SEAT = -IN + 0.002, COIL = 0.096, WIRE = 0.031, BALL = 0.158, REST = 0.126, ACT = 2, TIGHT = WIRE * 2 * (ACT + 1); // REST: ball's centre above the top of the spring
function springGeo({ len, per, strips }) {
  const rings = (ACT + 2) * per, ARC = 1.95, P = [], N = [], C = [], D = [], I = [], hi = new THREE.Color('#dfe7f0'), md = new THREE.Color('#9aa8c0'), lo = new THREE.Color('#3f4a6e'), dark = new THREE.Color('#1b1f38');
  // height of the wire's middle: flat for the first turn, an even climb (a touch thinner, so it never flickers against the flat ones) with a soft start and stop, flat for the last
  const y = (turn, L) => { const x = clamp((turn - 1) / ACT, 0, 1), e = 0.04, m = 1 / (1 - e), q = x < e ? x * x / (2 * e) : x > 1 - e ? 1 / m - (1 - x) ** 2 / (2 * e) : x - e / 2; return WIRE + (L - WIRE * 2) * q * m; };
  for (let i = 0; i <= rings; i++) for (let s = 0; s <= strips; s++) {
    const t = i / per, a = t * TAU + 2.2, w = t > 1.01 && t < ACT + 0.99 ? WIRE * 0.95 : WIRE, b = mix(-ARC, ARC, s / strips), ox = Math.sin(a), oz = Math.cos(a), cx = Math.cos(b), cy = Math.sin(b), r = COIL + cx * w, h = y(t, len);
    P.push(ox * r, h + cy * w, oz * r); D.push(0, y(t, TIGHT) - h, 0); N.push(ox * cx, cy, oz * cx); const k = cy * 0.75 + cx * 0.4, c = k > 0 ? md.clone().lerp(hi, sstep(0, 0.6, k)) : md.clone().lerp(lo, sstep(0, -0.75, k)); C.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < rings; i++) for (let s = 0; s < strips; s++) { if ((i < per && s === 0) || (i >= rings - per && s === strips - 1 && strips > 3)) continue; const a = i * (strips + 1) + s, b = a + strips + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const n = 10, base = P.length / 3; for (let i = 0; i <= n; i++) for (const top of [0, 1]) { const a = i / n * TAU, x = Math.sin(a), z = Math.cos(a), r = COIL - WIRE * 0.5; P.push(x * r, top ? len + 0.03 : 0, z * r); D.push(0, top ? TIGHT - len : 0, 0); N.push(x, 0, z); C.push(dark.r, dark.g, dark.b); }
  for (let i = 0; i < n; i++) { const a = base + i * 2; I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('color', new F(C, 3)); g.setIndex(I); g.morphAttributes.position = [new F(D, 3)]; g.morphTargetsRelative = true; g.userData = { len, stroke: len - TIGHT };
  return g;
}
// the ball: matte rubber from a mould, with a raised pale band where the halves meet
let BMAP; const ballMap = () => (BMAP ??= K.paint(32, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, '#b4ff62'], [0.3, RUBBER], [0.6, '#6fe94a'], [0.82, '#35c152'], [1, '#17935a']]);
  for (const [y0, y1, c] of [[56, 58, '#4cc848'], [58, 60, '#f4ffc4'], [60, 67, '#d2ff8c'], [67, 69, '#aef06c'], [69, 72, '#2fa84a']]) { g.fillStyle = c; g.fillRect(0, y0, w, y1 - y0); }
}));
function ballGeo(seg, rows) { const g = new THREE.SphereGeometry(BALL, seg, rows); g.setIndex([...g.index.array].slice(0, -seg * 3)); g.rotateX(0.1); g.rotateZ(-0.3); return g; } // the last ring of faces is inside the spring
const wire = () => K.mat('#ffffff', { finish: 'metal', vertexColors: true, env: 0.22, spec: 0.6, sharp: 26, rim: 0.03 });
let RUB; const rubber = () => (RUB ??= K.mat('#ffffff', { finish: 'rubber', map: ballMap(), spec: 0.42, sharp: 42, rim: 0.05, env: 0, emissive: '#ffffff', glow: 0.42 }));

// ---------- the mod
// full: the pickup. small: on a weapon, lighter, with a slightly longer spring so the bounce shows
const KIND = { full: { len: 0.29, per: 16, strips: 3, seg: 18, rows: 9 }, small: { len: 0.33, per: 12, strips: 3, seg: 14, rows: 8 } }, GEO = {};
export function bouncer(kind = 'full', opts = {}) {
  const k = KIND[kind], G = GEO[kind] ??= { spring: springGeo(k), ball: ballGeo(k.seg, k.rows) }, M = new K.Model('mod_bouncer');
  M.root.add(modHousing(opts)); M.spring = M.add(G.spring, wire(), null, { p: [0, SEAT, 0], name: 'spring' }); Object.assign(M, G.spring.userData);
  M.add(G.ball, rubber(), M.joint('ball', null, [0, SEAT + M.len + REST, 0]), { name: 'rubberBall' }); return M.root;
}
// k: 0 at rest, 1 pressed right down, below 0 thrown up (to -2)
export function setBouncer(g, k) {
  const M = g.userData.model, q = clamp(k, -2, 1); M.spring.morphTargetInfluences[0] = q; M.J.ball.position.y = SEAT + M.len + REST - q * M.stroke; K.squash(M.J.ball, Math.max(q, -0.8) * 0.12);
}
// pressed down fast, thrown back past its rest height once, then still. s: seconds after the push
export const boing = (s) => (s < 0 ? 0 : s < 0.07 ? K.ease(s / 0.07) : s < 0.6 ? Math.exp(-(s - 0.07) * 10) * Math.cos((s - 0.07) * 25) * (1 - sstep(0.42, 0.6, s)) : 0);
// the same with more life, as the previews use it: the ball is thrown right up out of the hexagon
export const boingBig = (s) => { const k = boing(s); return k < 0 ? k * 6.5 : k; };

// ---------- on a weapon, in the weapon's own space, one line each.
// barrel: the claw bites a round barrel. p = a point on the barrel's middle line, r = its radius there, lean = how far the module is tipped to the outside, s = scale
// blade: the hooks hold a flat blade. p = the middle of the blade there, half = its half width and thickness, s = scale
export const FIT = {
  blaster: { barrel: true, p: [0, MUZZLE[1], 0.154], r: 0.097, lean: 1.5, s: 0.33 },
  sword: { blade: true, p: [0, 0.445, 0], half: [0.085, 0.048], s: 0.245 },
};
export function fitMod(weapon, where) {
  const F = FIT[where], s = F.s, grip = F.r / s, back = F.blade && F.half[1] / s + RIM + 0.012, m = bouncer('small', F.barrel ? { mount: 'claw', grip, cuts: 3 } : { mount: 'hooks', blade: [F.half[0] / s, F.half[1] / s, back] });
  if (F.barrel) { m.rotation.z = -F.lean; m.position.set(0, (JAW + grip) * s, 0).applyEuler(m.rotation); } else { m.rotation.y = Math.PI; m.position.z = -back * s; }
  m.position.add(V3(...F.p)); m.scale.setScalar(s); weapon.add(m); return m;
}

// ---------- 0: in the field
function field() {
  const M = new K.Model('mod_bouncer_pickup'), spin = M.joint('spin', null, [0, 0.84, 0]); M.mod = bouncer(); M.mod.rotation.z = -0.1; spin.add(M.mod); return M.root;
}
function animateField(g, t) {
  const M = g.userData.model, J = M.rest(); J.spin.rotation.y = t * 1.1; J.spin.position.y += 0.035 * Math.sin(t * 2.2); setBouncer(M.mod, boingBig((t + 1.5) % 1.9));
}

// ---------- 1: on the Toy Blaster. The held blaster fires every 1.2 s; its shot is swapped for one that bounces
const FIRE = 0.3, LOOP = 1.2, DOWN = 0.3, FAST = 3.2, R = 0.1;
const HB = blasterPiece.views[1], HS = swordPiece.views[1];
function onBlaster() { const g = HB.build({}), s = shot(); g.add(s); Object.assign(g.userData, { mod: fitMod(g.userData.w, 'blaster'), hop: s }); return g; }
function animateBlaster(g, t, o) {
  HB.animate(g, t, o); const { mod, hop, s, w } = g.userData, age = ((t % LOOP) + LOOP) % LOOP - FIRE; s.visible = false; setBouncer(mod, boingBig(age));
  const at = g.worldToLocal(w.localToWorld(V3(...MUZZLE)));
  hop.visible = age >= 0 && age < 0.85; if (!hop.visible) return;
  const y0 = at.y, b = age - DOWN, near = Math.max(0, 1 - Math.abs(b) / 0.06); // it drops to the ground, then hops once
  hop.position.set(at.x, b < 0 ? mix(y0, R, (age / DOWN) ** 2) : R + 3.6 * b - 0.5 * 9 * b * b, at.z + 0.08 + age * FAST);
  hop.rotation.x = Math.atan2(b < 0 ? 2 * (y0 - R) * age / DOWN ** 2 : 9 * b - 3.6, FAST); hop.scale.setScalar((1 - sstep(0.7, 0.85, age)) * sstep(-0.03, 0.04, age) + 0.01); if (near) { hop.rotation.x *= 1 - near; hop.scale.y *= 1 - 0.35 * near; }
}

// ---------- 2: on the Wooden Sword
function onSword() { const g = HS.build({}); g.userData.model.mod = fitMod(g.userData.model.sword, 'sword'); return g; }
function animateSword(g, t, o) { HS.animate(g, t, { ...o, anim: 'hold' }); setBouncer(g.userData.model.mod, boingBig(((t % 1.6) + 1.6) % 1.6 - 0.3)); }

export default {
  id: 'mod_bouncer', label: 'Bouncer', family: 'Weapon mods', old: 'mod_bouncer',
  blurb: 'A dark hexagonal clip-on module in a green enamel shell, with a steel spring and a bright rubber ball inside, which makes a weapon\'s shots bounce.',
  build: field, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.4], sensor: true, note: 'touch it to fit it, same as now' }],
  views: [
    { label: 'In the field' },
    { label: 'On the Toy Blaster', build: onBlaster, animate: animateBlaster, anims: ['shoot'], hitbox: HB.hitbox },
    { label: 'On the Wooden Sword', build: onSword, animate: animateSword, anims: ['boing'], hitbox: [] },
  ],
  notes: "Joint 'spin' is the game's spin node. bouncer() is the bare mod with its origin in the middle of the hexagon; setBouncer(mod, 0 to 1) presses the ball down and boing(seconds) is its timing (boingBig on a weapon). "
    + 'fitMod(weapon, "blaster" or "sword") clips on a lighter version; if a weapon changes shape, change its one line in FIT, and give each new weapon its own line. The game does not draw fitted mods yet. '
    + 'Other mods: modHousing({ color, open }) is the same housing without the spring and ball; put their own part in the window (sizes in WINDOW). '
    + 'Main colours: the mod\'s green, gunmetal, steel and the ball; the other shades are worked out or painted from them.',
};
