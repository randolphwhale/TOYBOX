// Sky Controller. One idea: a clockwork toy sky. The sun and the moon sit on two curved brass arms and wheel over a tiny world,
// so the sun at the top is noon and the moon at the top is midnight. The drum below is half day, half night.
//
// Nodes: `orbit` (rotation.z = -((hour - 6) / 24) * 2 PI: the sun comes up on the left at 6, stands on top at 12), `moon` (kept upright),
// `sun` (its rays turn), `clouds` (slide over the globe), `key` (the wind-up key at the back).
import { Model, M, V3, THREE, TAU, lathe, loft, tube, ball, extrude, starPts, mats, sstep, turnUV } from '../worldkit.js';
import { PAINT, BRASS, FLUFF, dye, cloud, drum, sunRays, crescent } from './_skytoys.js';

const CY = 1.26, R = 0.64, OZ = 0.26, GR = 0.31, GZ = 0.04;   // orbit centre height, orbit radius, plane of the sun and moon, globe radius and its z
const HUB = -0.42, TOP = 0.33, RD = 0.7;           // plane of the arms' hub, top and radius of the drum
const DAY = 0x7fd0ff, NIGHT = 0x5a55c8, GOLD = 0xffd23c;

// a shallow round cap lying on the globe: centre direction d, outline radius `w`, rising h above the sea
function island(d, w, h) {
  const c = (GR * GR - (GR + h) ** 2) / (2 * (GR * Math.cos(w / GR) - (GR + h))), rho = GR + h - c, th = Math.min(2.6, Math.acos((GR * Math.cos(w / GR) - c) / rho) + 0.12);
  const g = new THREE.SphereGeometry(rho, 14, 2, 0, TAU, 0, th); g.translate(0, c, 0); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d));
}
const dir = (lon, lat) => V3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)); // lon 0 = front

function base(m, paint, wood, brass) {
  m.add(turnUV(lathe([[0.4, 0], [0.8, 0, 0.05], [0.82, 0.14, 0.05], [0.72, 0.19], [0.62, 0.19]], { seg: 30, fillet: 0.03, steps: 2 })), wood);
  const g = lathe([[RD - 0.03, 0.15], [RD, 0.19], [RD, TOP - 0.05, 0.03], [RD - 0.05, TOP, 0.04], [RD - 0.1, TOP, 0], [0.001, TOP]], { seg: 30, fillet: 0.02, steps: 1 });
  m.add(dye(g, (v) => { const rim = Math.hypot(v.x, v.z) > RD - 0.098 && v.y > TOP - 0.068; return v.x < 0 ? (rim ? 0xfff0c8 : DAY) : rim ? 0x8f8cf0 : NIGHT; }), paint);
  // brass seam between day and night
  m.add(tube([[0, 0.17, RD], [0, TOP - 0.03, RD + 0.005], [0, TOP, RD - 0.05], [0, TOP + 0.005, 0], [0, TOP, 0.05 - RD], [0, TOP - 0.03, -RD - 0.005], [0, 0.17, -RD]], 0.022, 0.022, { seg: 6, rings: 14, up: V3(1, 0, 0), caps: false }), brass);
  // pictures standing proud of the drum's side and lying on its top
  const side = (geo, a, y, tone, o = {}) => m.add(geo, paint, { p: [Math.sin(a) * (RD + 0.005), y, Math.cos(a) * (RD + 0.005)], r: [0, a, 0], tone, ...o });
  const top = (geo, x, z, tone, o = {}) => m.add(geo, paint, { p: [x, TOP + 0.01, z], r: [-TAU / 4, 0, 0], tone, ...o });
  const star = (r) => extrude(starPts(r * 1.1, r * 0.6).map((p) => [...p, 0]), 0.05, { bevel: 0.015, bseg: 1 });
  for (const [a, s] of [[-0.42, 0.3], [-1.15, 0.25], [-2.3, 0.3]]) side(cloud(s, 2), a, 0.25, 0xffffff, { s: [1, 0.8, 0.45] });
  for (const [a, r, y] of [[0.33, 0.07, 0.25], [0.75, 0.05, 0.26], [1.2, 0.07, 0.245], [2.4, 0.07, 0.25]]) side(star(r), a, y, GOLD);
  top(sunRays(0.13, 8, 0.05), -0.34, 0.36, 0xffa51c); m.add(ball(0.08, 10, 5, 1, 0.45, 1), paint, { p: [-0.34, TOP + 0.03, 0.36], tone: GOLD });
  m.add(cloud(0.34, 2), paint, { p: [-0.42, TOP + 0.03, -0.02], s: [1, 0.5, 0.8], tone: 0xffffff });
  top(crescent(0.09, 0.055, { seg: 6, rings: 8, depth: 0.6 }), 0.33, 0.36, 0xfff0b0, { r: [-TAU / 4, 0, 0.6] });
  for (const [x, z, r] of [[0.5, 0.1, 0.07], [0.22, 0.08, 0.05], [0.42, -0.2, 0.055]]) top(star(r), x, z, GOLD);
}

function stand(m, wood, brass) { // a carved swan-neck behind the globe
  const S = [[0, TOP - 0.03, -0.4], [0, 0.5, -0.52], [0, 0.75, -0.6], [0, 1.0, -0.59], [0, CY, -0.54]];
  m.add(tube(S, (v) => 0.15 - 0.06 * sstep(0, 0.5, v) + 0.03 * sstep(0.7, 1, v), (v) => 0.12 - 0.04 * sstep(0, 0.5, v), { seg: 10, rings: 9, up: V3(0, 0, 1), square: 2.6 }), wood);
  m.add(lathe([[0.17, 0], [0.22, 0.01], [0.21, 0.07], [0.15, 0.09]], { seg: 16, fillet: 0.03, steps: 1 }), brass, { p: [0, TOP - 0.01, -0.4], r: [-0.2, 0, 0] });
  for (const s of [-1, 1]) m.add(tube([[s * 0.06, 0.62, -0.56], [s * 0.2, 0.68, -0.56], [s * 0.27, 0.56, -0.56], [s * 0.2, 0.48, -0.56], [s * 0.16, 0.54, -0.56]], (v) => 0.055 - 0.02 * v, undefined, { seg: 6, rings: 9, up: V3(0, 0, 1) }), wood); // scrolls
  m.add(drum(0.17, 0.17, 0.16, 18, 0.04).rotateX(TAU / 4), wood, { p: [0, CY, -0.64] });
  m.add(tube([[0, CY, -0.7], [0, CY, -0.2]], 0.05, 0.05, { seg: 8, rings: 1 }), brass);
}

function globe(m, paint) {
  const at = (d, h) => { const v = d.clone().multiplyScalar(GR + h); return [v.x, CY + v.y, GZ + v.z]; }, q = (d) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d), 'YXZ'); return [e.x, e.y, e.z]; };
  m.add(ball(GR, 20, 13), paint, { p: [0, CY, GZ], tone: 0x2f9df5 });
  const land = [[0, 1.4, 0.24], [-0.7, 0.92, 0.17], [0.62, -0.02, 0.15], [0.98, -0.3, 0.12], [-0.6, -0.42, 0.13], [-1.9, 0.0, 0.18], [2.2, 0.1, 0.2]];
  for (const [a, b, w] of land) { const d = dir(a, b), p = [0, CY, GZ]; m.add(island(d, w + 0.03, 0.02), paint, { p, tone: 0xffe39a }); m.add(island(d, w, 0.04), paint, { p, tone: 0x6fdc3c }); }
  const crown = loft([[0, 0.03, 0.03], [0.03, 0.062, 0.062], [0.075, 0.055, 0.055], [0.115, 0.02, 0.02]], { seg: 7, rings: 5 });
  for (const [a, b, s] of [[-1.5, 1.1, 1.15], [-0.75, 0.86, 0.95], [2.1, 1.02, 1.1], [0.66, 0.04, 0.85], [-1.9, 0.05, 1.1], [2.2, 0.15, 1.1]]) { const d = dir(a, b), r = q(d); m.add(tube([[0, 0, 0], [0, 0.05, 0]], 0.018, 0.018, { seg: 6, rings: 1, caps: false, up: V3(0, 0, 1) }), paint, { p: at(d, 0.03), r, s, tone: 0xb0703a }); m.add(crown, paint, { p: at(d, 0.03 + 0.03 * s), r, s, tone: b > 1 ? 0x3fd257 : 0x5fd94a }); }
  // one tiny house with its lamp on
  const d = dir(0.3, 1.2), r = q(d), h = { p: at(d, 0.03), r };
  m.add(extrude([[-0.05, 0], [0.05, 0], [0.05, 0.07], [0, 0.115], [-0.05, 0.07]], 0.1, { bevel: 0.008, round: 0.005, steps: 1, bseg: 1 }), paint, { ...h, tone: 0xfff2d6 });
  m.add(extrude([[-0.075, 0.055], [-0.05, 0.05], [0, 0.1], [0.05, 0.05], [0.075, 0.055], [0, 0.135]], 0.13, { bevel: 0.01, round: 0.005, steps: 1, bseg: 1 }), paint, { ...h, tone: 0xff6a52 });
  m.add(extrude([[-0.02, 0], [0.02, 0], [0.02, 0.045], [-0.02, 0.045]], 0.108, { bevel: 0, round: 0.012, steps: 1 }), paint, { ...h, tone: 0xffb52e });
}

export function pose(group, t, opts = {}) {
  const N = (n) => group.getObjectByName(n), day = opts.hour != null, k = day ? (opts.hour - 6) / 24 : t / 16 + 0.13; // one toy day in 16 seconds
  const z = -k * TAU; N('orbit').rotation.z = z; N('moon').rotation.z = -z + 0.35 + Math.sin(t * TAU / 4) * 0.1;
  N('sun').rotation.z = -t * TAU / 16; N('clouds').rotation.y = Math.sin(t * TAU / 8) * 0.28; N('key').rotation.z = t * TAU / 4;
}

export default {
  id: 'sky_controller', label: 'Sky Controller', family: 'World effects', size: [1.6, 2, 1.6],
  build(opts = {}) {
    const m = new Model(), paint = PAINT(), brass = BRASS(), wood = mats.wood(0xe8a45c), fluff = FLUFF();
    base(m, paint, wood, brass); stand(m, wood, brass); globe(m, paint);
    const orbit = m.node('orbit', [0, CY, HUB]), O = { in: orbit }, Z = OZ - HUB;
    m.add(drum(0.12, 0.12, 0.09, 14).rotateX(TAU / 4), brass, { ...O, p: [0, 0, -0.045] });
    for (const s of [-1, 1]) {
      m.add(tube([[s * 0.08, 0, 0], [s * 0.36, s * 0.05, 0], [s * 0.58, s * 0.03, 0.08], [s * R, 0, 0.28], [s * R, 0, Z - 0.02]], (v) => 0.045 - 0.012 * v, undefined, { seg: 7, rings: 9, up: V3(0, 1, 0) }), brass, O);
      m.add(ball(0.06, 8, 5), brass, { ...O, p: [s * R, 0, Z - 0.1] });
    }
    const moony = M(0xfff0b8, { glow: 0.28, emissive: 0xffe9a0 }), sunny = M(0xffffff, { kind: 'gloss', glow: 0.22, emissive: 0xff9a10 }), sun = m.node('sun', [-R, 0, Z], orbit), moon = m.node('moon', [R, 0, Z], orbit);
    m.add(sunRays(0.235, 8, 0.1), sunny, { in: sun, tone: 0xffa21c, ao: false }); m.add(ball(0.15, 14, 8, 1, 1, 0.75), sunny, { in: sun, p: [0, 0, 0.02], tone: 0xffdf3a, ao: false });
    m.add(crescent(0.12, 0.09, { seg: 8, rings: 12, open: 0.85 }), moony, { in: moon, p: [0.03, 0, 0], tone: 0xffffff, ao: false });
    const clouds = m.node('clouds', [0, CY, GZ]);
    for (const [a, b, s] of [[-0.42, 0.16, 0.3], [0.4, 0.5, 0.24]]) { const d = dir(a, b).multiplyScalar(GR + 0.055); m.add(cloud(s, 2), fluff, { in: clouds, p: d.toArray(), r: [0, a, 0], s: [1, 1, 0.75], ao: false }); }
    const key = m.node('key', [0, CY, -0.72]);
    m.add(tube([[0, 0, 0.05], [0, 0, -0.1]], 0.035, 0.035, { seg: 8, rings: 1 }), brass, { in: key });
    for (const s of [-1, 1]) m.add(tube(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return [s * 0.085 + Math.cos(a) * 0.065, Math.sin(a) * 0.055, -0.1]; }), 0.028, 0.028, { closed: true, seg: 5, rings: 10, up: V3(0, 0, 1) }), brass, { in: key });
    const g = m.done(); pose(g, 0, opts); return g;
  },
  pose,
  animate: pose,
  variants: [{ label: 'Running', opts: {} }, { label: 'Noon', opts: { hour: 12 } }, { label: 'Midnight', opts: { hour: 0 } }],
  hitbox: [
    { type: 'cylinder', size: [0.8, 0.34], note: 'drum, you can stand on it' },
    { type: 'box', size: [1.7, 1.7, 0.62], pos: [0, CY - 0.85, 0.05], note: 'the wheel the sun and moon sweep through' },
    { type: 'sphere', size: [0.37], pos: [0, CY, GZ], note: 'globe' },
    { type: 'box', size: [0.4, 1.1, 0.42], pos: [0, 0.33, -0.55], note: 'stand and key' },
  ],
  notes: 'A clockwork toy sky. The sun and moon ride on curved brass arms around a tiny world with trees and one little house, so the sun on top means noon and the moon on top means midnight. The arms, the clouds and the wind-up key at the back all move. The drum, half day and half night, and everything on it are solid.',
};
