// Bouncer: a weapon mod that makes shots bounce. A hexagonal gunmetal module with a green rim, open at the top; a steel spring stands
// in its window and holds up a rubber ball. A steel claw under it bites onto the weapon. Metres, life size as a pickup.
//
// THE HOUSING IS SHARED. modHousing({ color, open, mount }) is the empty module every weapon mod can use: give it the mod's colour and stand
// another working part in the window (a frost crystal, a wick and flame, a spark gap). Space inside: see WINDOW. `open: false` closes the top side.
// Origin of a module: the middle of the hexagon. +Y is up through the ball, the faces look along +Z and -Z and are the same.
import * as K from '../kit.js';
import blasterPiece, { shot, MUZZLE } from './_spells_blaster.js';
import swordPiece from './_spells_sword.js';
const { V3, THREE, TAU, mix, sstep, clamp } = K;
export const COLOR = '#6af274';                                              // the Bouncer's green (6be36b in the game)
const GUN = '#363d5a', STEEL = '#a9b4c6', RUBBER = '#72ee62', RUBBER_LO = '#16a35c';

// ---------- the housing's painted texture. Every strip runs along one side of the hexagon; the rows are listed here
const S = 128, PX = 128 / 0.44, ROW = { face: [0, 26], wall: [26, 44], lip: [44, 48], drop: [48, 52], rim: [52, 64], edge: [64, 68], band: [68, 88], jaw: [88, 104], pad: [104, 112], steel: [112, 116], gun: [116, 128] };
const paintHousing = (color) => K.paint(S, S, (g) => {
  // close shades of the mod's colour: light turns a little to yellow, shade a little to blue, the short way round the colour wheel
  const hsl = new THREE.Color(color).getHSL({}), shade = (to, turn, l) => { const d = ((to - hsl.h + 1.5) % 1) - 0.5, q = new THREE.Color().setHSL((hsl.h + clamp(d, -turn, turn) + 1) % 1, Math.min(1, hsl.s + 0.03), clamp(hsl.l + l, 0, 0.93)); return `#${q.getHexString()}`; };
  const cool = hsl.h > 0.17 ? 0.64 : 0, mid = shade(cool, 0.02, -0.09), deep = shade(cool, 0.045, -0.2), glint = shade(0.16, 0.015, 0.05), pale = shade(0.16, 0.035, 0.17);
  const rows = ([y0, y1], stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [t, k] of stops) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, y0, S, y1 - y0); };
  const across = ([y0, y1], stops) => { const q = g.createLinearGradient(0, 0, S, 0); for (const [t, k] of stops) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, y0, S, y1 - y0); };
  // face plate: shade by the window, a worn light edge outside, and one broad brushed sheen lying across it
  rows(ROW.face, [[0, '#272d4a'], [0.22, GUN], [0.85, '#3d4565'], [1, '#48527a']]);
  across(ROW.face, [[0, K.hex('#1b1f3c', 0.2)], [0.12, K.hex('#1b1f3c', 0)], [0.46, K.hex('#a9bade', 0)], [0.62, K.hex('#a9bade', 0.3)], [0.74, K.hex('#a9bade', 0)], [0.88, K.hex('#1b1f3c', 0)], [1, K.hex('#1b1f3c', 0.2)]]);
  rows(ROW.wall, [[0, '#3a4263'], [0.12, '#292f4c'], [0.5, '#20253f'], [0.88, '#292f4c'], [1, '#3a4263']]);
  rows(ROW.lip, [[0, '#6b79a2'], [1, '#6b79a2']]); rows(ROW.drop, [[0, '#1c2039'], [1, '#1c2039']]);
  rows(ROW.rim, [[0, deep], [0.25, color], [0.6, color], [1, glint]]); rows(ROW.edge, [[0, pale], [1, pale]]);
  rows(ROW.band, [[0, color], [0.34, color], [0.42, mid], [0.58, mid], [0.66, color], [1, color]]);
  rows(ROW.jaw, [[0, '#5d6984'], [0.35, STEEL], [0.75, '#c9d3e0'], [1, '#8793aa']]); rows(ROW.pad, [[0, '#59637f'], [1, '#59637f']]); rows(ROW.steel, [[0, '#e4ebf3'], [1, '#e4ebf3']]); rows(ROW.gun, [[0, GUN], [1, GUN]]);
});
const row = (k, t) => 1 - mix(ROW[k][0] + 0.6, ROW[k][1] - 0.6, t) / S;

// ---------- the housing's shape
// Section through one side of the frame: [distance from the centre, z]. Two gunmetal plates with the coloured rim clamped between them
const IN = 0.212, OUT = 0.42, HALF = 0.14, CUT = 0.17, C30 = Math.cos(Math.PI / 6), T30 = Math.tan(Math.PI / 6);
const SECTION = [[IN, -0.126], [IN, 0.126], [0.226, HALF], [0.331, HALF], [0.345, 0.126], [0.345, 0.085], [0.405, 0.085], [OUT, 0.07], [OUT, -0.07], [0.405, -0.085], [0.345, -0.085], [0.345, -0.126], [0.331, -HALF], [0.226, -HALF]];
const SKIN = [['wall', 0, 1], ['lip', 0, 1], ['face', 0, 1], ['lip', 0, 1], ['drop', 0, 1], ['rim', 0, 1], ['edge', 0, 1], ['band', 0, 1], ['edge', 1, 0], ['rim', 1, 0], ['drop', 1, 0], ['lip', 1, 0], ['face', 1, 0], ['lip', 1, 0]];
export const WINDOW = { floor: -IN, inner: IN, depth: HALF * 2, gap: CUT, outer: OUT, foot: -0.475 }, JAW = 0.465; // for the part that goes inside
class Faces { // flat facets with their own normals, so the bevels stay crisp
  constructor() { this.p = []; this.n = []; this.t = []; }
  poly(q, n, uv) { // q: corners in order; n: one normal or one per corner; turned to face the normal by itself
    const N = Array.isArray(n) ? n : q.map(() => n), a = V3(), b = V3(), f = V3(); for (let i = 1; i < q.length - 1; i++) f.add(a.copy(q[i]).sub(q[0]).cross(b.copy(q[i + 1]).sub(q[0]))); const ok = f.dot(N[0]) >= 0;
    for (let i = 1; i < q.length - 1; i++) { if (a.copy(q[i]).sub(q[0]).cross(b.copy(q[i + 1]).sub(q[0])).lengthSq() < 1e-14) continue; for (const k of ok ? [0, i, i + 1] : [0, i + 1, i]) { this.p.push(q[k].x, q[k].y, q[k].z); this.n.push(N[k].x, N[k].y, N[k].z); this.t.push(...uv[k]); } }
  }
  geo() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.t, 2)); return K.weld(g); }
}
function frame(f, open) {
  const dir = (d) => { const a = d * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; }, sides = [90, 30, -30, -90, -150, -210, -270], k = 2 / Math.sqrt(3);
  const path = SECTION.map(([a]) => { // corners of the hexagon at this distance, each cut by a narrow chamfer
    const l = [], c = 0.01 + (a - IN) * 0.075; for (let i = 0; i < 6; i++) { const [x, y] = dir(60 - i * 60), [x0, y0] = dir(sides[i]), [x1, y1] = dir(sides[i + 1]); l.push([x * a * k - y0 * c, y * a * k + x0 * c], [x * a * k + y1 * c, y * a * k - x1 * c]); }
    if (!open) return [...l, l[0]];
    const y = (a - CUT * C30) / 0.5, onTop = a * T30 > CUT; // where the cut meets the slanting side; nearer the window the top side is gone altogether
    for (const [s, m] of [[1, l.slice(0, 2)], [-1, l.slice(10)]]) for (const q of m) if (q[0] * s < CUT) { q[0] = CUT * s; q[1] = y; }
    return [[CUT, onTop ? a : y], ...l, [-CUT, onTop ? a : y]];
  });
  const n = SECTION.length, segs = path[0].length - 1, off = open ? 0 : 1;
  for (let j = 0; j < n; j++) {
    const j1 = (j + 1) % n, [a0, z0] = SECTION[j], [a1, z1] = SECTION[j1], L = Math.hypot(a1 - a0, z1 - z0), na = (z1 - z0) / L, nz = (a1 - a0) / L, [name, r0, r1] = SKIN[j]; // the section runs clockwise seen along the side
    for (let i = 0; i < segs; i++) {
      const e = i + off, cham = e % 2 === 1, d = cham ? (sides[(e - 1) / 2] + sides[(e + 1) / 2]) / 2 : sides[(e / 2) % 6], [x, y] = dir(d), nn = V3(-na * x, -na * y, nz);
      const q = [[path[j][i], z0, r0], [path[j][i + 1], z0, r0], [path[j1][i + 1], z1, r1], [path[j1][i], z1, r1]];
      const u = ([px, py]) => (cham ? 0.01 : clamp(0.5 + (-px * y + py * x) * PX / S, 0.01, 0.99));
      f.poly(q.map(([p, z]) => V3(p[0], p[1], z)), nn, q.map(([p, , r]) => [u(p), row(name, r)]));
    }
  }
  for (const s of [-1, 1]) for (const z of [-1, 1]) { // the bolt that holds the plates together at each side corner
    const c = V3(s * 0.32, 0, z * HALF), O = (r, i, d) => c.clone().add(V3(Math.cos(i / 6 * TAU) * r, Math.sin(i / 6 * TAU) * r, z * d)), uv = (k, t = 0.5) => Array(6).fill([0.5, row(k, t)]);
    for (let i = 0; i < 6; i++) f.poly([O(0.034, i, 0), O(0.034, i + 1, 0), O(0.026, i + 1, 0.014), O(0.026, i, 0.014)], O(1, i + 0.5, 1).sub(c).normalize(), uv('jaw', 0.2).slice(2));
    f.poly(Array.from({ length: 6 }, (_, i) => O(0.026, i, 0.014)), V3(0, 0, z), uv('jaw', 0.7));
  }
  if (open) for (const [s, e] of [[1, 0], [-1, segs]]) for (const [ids, name, r] of [[[0, 1, 2, 3, 4, 11, 12, 13], 'wall', 0.3], [[5, 6, 7, 8, 9, 10], 'rim', 0.5]]) f.poly(ids.map((j) => V3(s * CUT, path[j][e][1], SECTION[j][1])), V3(-s, 0, 0), ids.map(() => [0.5, row(name, r)]));
}
// a bar with a bevelled oblong section, led along a list of [centre, sideways direction, half thickness]; `w` = half width along `ax`
function bar(f, list, ax, w, bev) {
  const ring = list.map(([c, o, h]) => [[-h, -w + bev], [-h, w - bev], [-h + bev, w], [h - bev, w], [h, w - bev], [h, bev - w], [h - bev, -w], [bev - h, -w]].map(([a, b]) => c.clone().addScaledVector(o, a).addScaledVector(ax, b)));
  const N = [[-1, 0], [-0.7, 0.7], [0, 1], [0.7, 0.7], [1, 0], [0.7, -0.7], [0, -1], [-0.7, -0.7]], K8 = ['pad', 'steel', 'jaw', 'steel', 'jaw', 'steel', 'jaw', 'steel'];
  const m = list.length; for (let i = 0; i < m - 1; i++) { const i1 = i + 1; for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8, nn = (q) => list[q][1].clone().multiplyScalar(N[k][0]).addScaledVector(ax, N[k][1]).normalize(); const u = [i / m, (i + 1) / m]; f.poly([ring[i][k], ring[i][k1], ring[i1][k1], ring[i1][k]], [nn(i), nn(i), nn(i1), nn(i1)], [[u[0], row(K8[k], 0)], [u[0], row(K8[k], 1)], [u[1], row(K8[k], 1)], [u[1], row(K8[k], 0)]]); } }
  for (const [i, j] of [[0, 1], [m - 1, m - 2]]) f.poly(ring[i], list[i][0].clone().sub(list[j][0]).normalize(), ring[i].map(() => [0.5, row('jaw', 0.5)]));
}
// block with bevelled edges for the foot: [half width, y] of its outline from the top, half depth d
function foot(f, d, y0, y1, w0, w1) {
  const b = 0.012, g = K.extrude([[-w0, y0], [-w1, y1], [w1, y1], [w0, y0]], d * 2, { bevel: b, bevelSeg: 1 }), n = g.index.count, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < n; i += 3) { const q = [0, 1, 2].map((k) => V3().fromBufferAttribute(P, g.index.getX(i + k))), fn = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(), edge = Math.max(Math.abs(fn.x), Math.abs(fn.y), Math.abs(fn.z)) < 0.93; f.poly(q, fn, q.map(() => [0.5, edge ? row('lip', 0.5) : row('gun', 0.5)])); }
}
// mounts, all in module units. claw: two steel jaws round a barrel of radius `grip`, under the hexagon. hooks: two steel hooks from the
// back plate round a flat blade, `blade` = [half width, half thickness, distance behind the hexagon's middle]. none: bare
const MOUNT = {
  claw(f, { grip = 0.115 }) {
    foot(f, 0.1, -0.405, -0.475, 0.165, 0.12); const cy = -JAW - grip, N = 5;
    for (const s of [-1, 1]) { const L = []; for (let i = 0; i <= N; i++) { const t = i / N, a = mix(0.05, 2.4, t), o = V3(s * Math.sin(a), Math.cos(a), 0), h = mix(0.034, 0.024, t); L.push([V3(0, cy, 0).addScaledVector(o, grip + h), o, h]); } bar(f, L, V3(0, 0, 1), 0.085, 0.01); }
  },
  hooks(f, { blade: [w, h, z] }) { // z: how far behind the hexagon the middle of the blade lies
    for (const s of [-1, 1]) {
      const p = [[0.33, 0.125], [0.33, z - h * 0.05], [w * 0.98, z + h * 0.55], [w * 0.72, z + h * 0.86], [w * 0.3, z + h * 1.14]].map(([x, d], i) => V3(s * (x + (i === 2 ? 0.03 : 0)), 0, -d)), o = [[1, 0], [1, 0], [0.8, -0.6], [0.45, -0.9], [0.4, -0.92]].map(([x, d]) => V3(s * x, 0, d).normalize());
      bar(f, p.map((c, i) => [c, o[i], i > 3 ? 0.022 : 0.028]), V3(0, 1, 0), 0.085, 0.01);
    }
  },
  none() {},
};
const HMAT = new Map(), HGEO = new Map();
export function housingMaterial(color = COLOR) { if (!HMAT.has(color)) HMAT.set(color, K.mat('#ffffff', { finish: 'metal', map: paintHousing(color), env: 0.34, spec: 0.5, sharp: 34, rim: 0.05, emissive: '#ffffff', glow: 0.27 })); return HMAT.get(color); }
// the empty module as one mesh. color: the mod's own; open: gap in the top side; mount: 'claw' | 'strap' | 'none'; seat: the round cup on the window floor
export function modHousing({ color = COLOR, open = true, mount = 'claw', seat = true, ...o } = {}) {
  const key = JSON.stringify([open, mount, seat, o]);
  if (!HGEO.has(key)) {
    const f = new Faces(); frame(f, open); MOUNT[mount](f, o);
    if (seat) { const n = 14, at = (r, y, i) => V3(Math.sin(i / n * TAU) * r, y, Math.cos(i / n * TAU) * r), R = [[0.131, -IN - 0.004], [0.131, SEAT - 0.01], [0.122, SEAT]], U = V3(0, 1, 0); for (let i = 0; i < n; i++) { const o0 = at(1, 0, i), o1 = at(1, 0, i + 1); f.poly([at(R[0][0], R[0][1], i), at(R[0][0], R[0][1], i + 1), at(R[1][0], R[1][1], i + 1), at(R[1][0], R[1][1], i)], [o0, o1, o1, o0], Array(4).fill([0.5, row('gun', 0.5)])); const m0 = o0.clone().add(U).normalize(), m1 = o1.clone().add(U).normalize(); f.poly([at(R[1][0], R[1][1], i), at(R[1][0], R[1][1], i + 1), at(R[2][0], R[2][1], i + 1), at(R[2][0], R[2][1], i)], [m0, m1, m1, m0], Array(4).fill([0.5, row('lip', 0.5)])); } f.poly(Array.from({ length: n }, (_, i) => at(R[2][0], SEAT, i)), U, Array(n).fill([0.5, row('wall', 0.5)])); }
    HGEO.set(key, f.geo());
  }
  const m = new THREE.Mesh(HGEO.get(key), housingMaterial(color)); m.name = 'modHousing'; m.castShadow = m.receiveShadow = true; return m;
}

// ---------- the spring: one round wire, a closed turn at each end, ground flat where it sits
const SEAT = -0.182, COIL = 0.089, WIRE = 0.031, LEN = 0.41, BALL = 0.156, REST = 0.124; // REST: ball's centre above the top of the spring
function springGeo({ turns, per, sides }) {
  const rings = Math.round(turns * per), W2 = WIRE * 2, act = turns - 2, G = 1.45; // G: how far the tip is ground down, in wire radii; more than 1 leaves a thin tapered end
  const high = (len) => (v) => { const x = v * turns, y0 = WIRE * (1 - G), pitch = (len - 2 * y0 - 2 * W2) / act, lift = (q) => W2 * q; return x < 1 ? y0 + lift(x) : x > turns - 1 ? len - y0 - lift(turns - x) : y0 + W2 + (x - 1) * pitch; };
  const TIGHT = 2 * WIRE * (1 - G) + 2 * W2 + act * W2 * 1.02, A = high(LEN), B = high(TIGHT), P = [], N = [], C = [], D = [], I = [], hi = new THREE.Color('#d3dbe6'), lo = new THREE.Color('#465172');
  const vert = (v, b, r) => { const a = v * turns * TAU + 0.5, ox = Math.sin(a), oz = Math.cos(a), cx = Math.cos(b), cy = Math.sin(b), rr = COIL + cx * r, y = clamp(A(v) + cy * r, 0, LEN), y2 = clamp(B(v) + cy * r, 0, TIGHT); P.push(ox * rr, y, oz * rr); D.push(0, y2 - y, 0); N.push(ox * cx, cy, oz * cx); const k = sstep(-1, 0.35, cx + cy * 0.35); C.push(mix(lo.r, hi.r, k), mix(lo.g, hi.g, k), mix(lo.b, hi.b, k)); };
  for (let i = 0; i <= rings; i++) for (let s = 0; s < sides; s++) vert(i / rings, s / sides * TAU + Math.PI / sides, WIRE);
  for (let i = 0; i < rings; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; I.push(a, b, a + sides, b, b + sides, a + sides); }
  for (const [i, s0] of [[0, 1], [rings, -1]]) { const base = P.length / 3, a = i / rings * turns * TAU + 0.5; for (let s = 0; s < sides; s++) { vert(i / rings, s / sides * TAU + Math.PI / sides, WIRE); N.splice(-3, 3, -Math.cos(a) * s0, 0, Math.sin(a) * s0); } for (let s = 1; s < sides - 1; s++) I.push(...(s0 > 0 ? [base, base + s + 1, base + s] : [base, base + s, base + s + 1])); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('color', new F(C, 3)); g.setIndex(I); g.morphAttributes.position = [new F(D, 3)]; g.morphTargetsRelative = true; g.userData.stroke = LEN - TIGHT;
  const t = [0, 1, 2].map((k) => V3().fromArray(P, I[k] * 3)); if (t[1].sub(t[0]).cross(t[2].sub(t[0])).dot(V3().fromArray(N, I[0] * 3)) < 0) K.flip(g); return g;
}
function ballGeo(seg) {
  const g = K.ball(BALL, BALL, BALL, seg), lo = new THREE.Color(RUBBER_LO), hi = new THREE.Color(RUBBER); return K.tint(g, (x, y) => { const k = sstep(-0.95, 0.35, y / BALL); return [mix(lo.r, hi.r, k), mix(lo.g, hi.g, k), mix(lo.b, hi.b, k)]; });
}
const wire = () => K.mat('#ffffff', { finish: 'metal', vertexColors: true, env: 0.5, spec: 0.7, sharp: 30 }), rubber = () => K.mat('#ffffff', { finish: 'rubber', vertexColors: true, spec: 0.14, sharp: 9, rim: 0.16, env: 0, emissive: '#0c7a3a', glow: 0.14 });

// ---------- the mod
const KIND = { full: { turns: 4, per: 13, sides: 6, seg: 17 }, small: { turns: 4, per: 9, sides: 5, seg: 14 } }, GEO = {};
export function bouncer(kind = 'full', opts = {}) {
  const k = KIND[kind], G = GEO[kind] ??= { spring: springGeo(k), ball: ballGeo(k.seg) }, M = new K.Model('mod_bouncer');
  M.root.add(modHousing(opts)); M.spring = M.add(G.spring, wire(), null, { p: [0, SEAT, 0], name: 'spring' }); M.stroke = G.spring.userData.stroke;
  M.add(G.ball, rubber(), M.joint('ball', null, [0, SEAT + LEN + REST, 0]), { name: 'rubberBall' }); return M.root;
}
// k: 0 at rest, 1 pressed right down, below 0 stretched
export function setBouncer(g, k) {
  const M = g.userData.model, q = clamp(k, -0.6, 1); M.spring.morphTargetInfluences[0] = q; M.J.ball.position.y = SEAT + LEN + REST - q * M.stroke; K.squash(M.J.ball, q * 0.12);
}
// pressed down fast, thrown back past its rest height once, then still. s: seconds after the push
export const boing = (s) => (s < 0 ? 0 : s < 0.07 ? K.ease(s / 0.07) : s < 0.6 ? Math.exp(-(s - 0.07) * 10) * Math.cos((s - 0.07) * 25) * (1 - sstep(0.42, 0.6, s)) : 0);

// ---------- on a weapon, in the weapon's own space, one line each.
// barrel: the claw bites a round barrel. p = a point on the barrel's middle line, r = its radius there, lean = how far the module is tipped to the outside, s = scale
// blade: the hooks hold a flat blade. p = the middle of the blade there, half = its half width and thickness, s = scale
export const FIT = {
  blaster: { barrel: true, p: [0, MUZZLE[1], 0.168], r: 0.097, lean: 1.12, s: 0.36 },
  sword: { blade: true, p: [0, 0.432, 0], half: [0.085, 0.048], s: 0.32 },
};
export function fitMod(weapon, where) {
  const F = FIT[where], s = F.s, grip = F.r / s, back = F.blade && F.half[1] / s + HALF + 0.018, m = bouncer('small', F.barrel ? { mount: 'claw', grip } : { mount: 'hooks', blade: [F.half[0] / s, F.half[1] / s, back] });
  if (F.barrel) { m.rotation.z = -F.lean; m.position.set(0, (JAW + grip) * s, 0).applyEuler(m.rotation); } else { m.rotation.y = Math.PI; m.position.z = -back * s; }
  m.position.add(V3(...F.p)); m.scale.setScalar(s); weapon.add(m); return m;
}

// ---------- 0: in the field
function field() {
  const M = new K.Model('mod_bouncer_pickup'), spin = M.joint('spin', null, [0, 0.8, 0]); M.mod = bouncer(); M.mod.rotation.z = -0.1; spin.add(M.mod); return M.root;
}
function animateField(g, t) {
  const M = g.userData.model, J = M.rest(); J.spin.rotation.y = t * 1.1; J.spin.position.y += 0.035 * Math.sin(t * 2.2); setBouncer(M.mod, boing((t + 1.5) % 1.9));
}

// ---------- 1: on the Toy Blaster. The held blaster fires every 1.2 s; its shot is swapped for one that bounces
const FIRE = 0.3, LOOP = 1.2, DOWN = 0.3, FAST = 3.2, R = 0.1;
const HB = blasterPiece.views[1], HS = swordPiece.views[1];
function onBlaster() { const g = HB.build({}), s = shot(); g.add(s); Object.assign(g.userData, { mod: fitMod(g.userData.w, 'blaster'), hop: s }); return g; }
function animateBlaster(g, t, o) {
  HB.animate(g, t, o); const { mod, hop, s, w } = g.userData, age = ((t % LOOP) + LOOP) % LOOP - FIRE; s.visible = false; setBouncer(mod, boing(age));
  const at = g.worldToLocal(w.localToWorld(V3(...MUZZLE)));
  hop.visible = age >= 0 && age < 0.85; if (!hop.visible) return;
  const y0 = at.y, b = age - DOWN, near = Math.max(0, 1 - Math.abs(b) / 0.06); // it drops to the ground, then hops once
  hop.position.set(at.x, b < 0 ? mix(y0, R, (age / DOWN) ** 2) : R + 3.6 * b - 0.5 * 9 * b * b, at.z + 0.08 + age * FAST);
  hop.rotation.x = Math.atan2(b < 0 ? 2 * (y0 - R) * age / DOWN ** 2 : 9 * b - 3.6, FAST); hop.scale.setScalar((1 - sstep(0.7, 0.85, age)) * sstep(-0.03, 0.04, age) + 0.01); if (near) { hop.rotation.x *= 1 - near; hop.scale.y *= 1 - 0.35 * near; }
}

// ---------- 2: on the Wooden Sword
function onSword() { const g = HS.build({}); g.userData.model.mod = fitMod(g.userData.model.sword, 'sword'); return g; }
function animateSword(g, t, o) { HS.animate(g, t, { ...o, anim: 'hold' }); setBouncer(g.userData.model.mod, boing(((t % 1.6) + 1.6) % 1.6 - 0.3)); }

export default {
  id: 'mod_bouncer', label: 'Bouncer', family: 'Weapon mods', old: 'mod_bouncer',
  blurb: 'A hexagonal clip-on module with a steel spring and a rubber ball inside, which makes a weapon\'s shots bounce.',
  build: field, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.4], sensor: true, note: 'touch it to fit it, same as now' }],
  views: [
    { label: 'In the field' },
    { label: 'On the Toy Blaster', build: onBlaster, animate: animateBlaster, anims: ['shoot'], hitbox: HB.hitbox },
    { label: 'On the Wooden Sword', build: onSword, animate: animateSword, anims: ['boing'], hitbox: [] },
  ],
  notes: "Joint 'spin' is the game's spin node. bouncer() is the bare mod with its origin in the middle of the hexagon; setBouncer(mod, 0 to 1) presses the ball down and boing(seconds) is its timing. "
    + 'fitMod(weapon, "blaster" or "sword") clips on a lighter version; if a weapon changes shape, change its one line in FIT, and give each new weapon its own line. The game does not draw fitted mods yet. '
    + 'Other mods: modHousing({ color, open }) is the same housing without the spring and ball; put their own part in the window (sizes in WINDOW). '
    + 'Main colours: the mod\'s green, gunmetal, steel and the ball; the other shades are worked out or painted from them.',
};
