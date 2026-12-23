// Gravity Field. One idea: the pull is a slow, friendly drift you can watch. Pink arrows and star motes sink through the whole box
// towards the side you will fall to, and on that side lies the landing plate: porcelain and violet, with the way in marked by a star.
//
// direction: 'down' | 'up' | 'left' | 'right' | 'front' | 'back' (world axes, front = +Z; the field itself is always a box).
// strength 0.25 .. 3 = how fast and how many. The pink arrow always points the way you will fall, as on the dial and the compass.
import { frameLines } from './_zonebox.js';
import { Model, THREE, TAU, M, rng, clamp, mix, tube, ball, lathe, css } from '../worldkit.js';
import { zone, zoneHitbox, ZDONE, ZONE, MOTIF } from './_zones.js';
import { T, GOLD, enamel, pink, arrow, star, hoop, NAMES, DIRS } from './_gravitytoys.js';
import { swarm, runFx, where, hold, frac, crowd, wash, mote, spun } from './_zonefx.js';

const SIZE = [12, 10, 12], VEC = { down: [0, -1, 0], up: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0], front: [0, 0, 1], back: [0, 0, -1] };
const wayOf = (o) => (VEC[o.direction] ? o.direction : 'down');
const TURN = { back: 0, left: 1, front: 2, right: 3 }; // quarter turns of the floor arrow
// ribbon: violet enamel with a porcelain lip and fat stars and dots
function band(g, w, h) { g.fillStyle = css(T.violet); g.fillRect(0, 0, w, h); g.fillStyle = '#7d3fe0'; g.fillRect(0, 11, w, h - 22); g.fillStyle = '#fffaf2'; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9);
  for (let i = 0; i < 2; i++) { const x = i * w / 2 + w / 8; g.fillStyle = '#ffe040'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k / 10 * TAU, r = k % 2 ? 8 : 16; g.lineTo(x + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } g.fill(); g.fillStyle = '#d9c6ff'; g.beginPath(); g.arc(x + w / 4, h / 2, 6, 0, TAU); g.fill(); } }

function sign(dir) { // a fat pink arrow swinging inside a violet hoop with a small moon on it
  return (m, node) => { const en = enamel(), o = { in: node, ao: false };
    m.add(tube(hoop(0.56, 14), 0.06, 0.085, { closed: true, seg: 7, rings: 28, square: 2.6, up: new THREE.Vector3(0, 0, 1) }), en, { ...o, tone: T.violet });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; for (const f of [0, 1]) m.add(star(0.12, 0.05), en, { ...o, p: [Math.cos(a) * 0.56, Math.sin(a) * 0.56, f ? -0.08 : 0.08], r: [0, f * Math.PI, 0], ...GOLD }); }
    const n = m.node('needle', [0, 0, 0], node, DIRS[dir]); m.add(arrow(-0.42, 0.5, { head: 0.37, shaft: 0.15, at: -0.02 }), pink(), { in: n, ao: false }); m.add(star(0.13, 0.05), en, { in: n, p: [0, -0.415, 0], r: [Math.PI / 2, 0, 0], ...GOLD, ao: false }); };
}
// the landing plate, lying on the side you fall to: +Y of the node looks back into the box
function landing(m, node, R, both) {
  const en = enamel(), o = { in: node, shadow: false }, q = Math.min(1, R);
  m.add(lathe([[0, 0], [R, 0, 0.03], [R, 0.07, 0.04], [R - 0.16 * q, 0.12, 0.03], [R - 0.22 * q, 0.09, 0], [0.001, 0.09]], { seg: 28, fillet: 0.02, steps: 1 }), en, { ...o, tone: T.violet });
  m.add(lathe([[R - 0.22 * q, 0.09], [R - 0.25 * q, 0.13, 0.02], [R * 0.52, 0.15, 0.02], [R * 0.48, 0.09]], { seg: 28, fillet: 0.02, steps: 1 }), en, { ...o, tone: T.porcelain });
  m.add(star(R * 0.42, 0.13, 0.58), en, { ...o, p: [0, 0.09, 0], r: [-Math.PI / 2, 0, 0], order: 'XYZ', ...GOLD });
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, r = (R - 0.23 * q + R * 0.5) / 2 + 0.01; m.add(ball(0.1 * Math.min(1, R), 8, 5, 1, 0.55, 1), en, { ...o, p: [Math.sin(a) * r, 0.15, Math.cos(a) * r], tone: i % 2 ? T.lilac : T.pink }); }
  if (both) { m.add(lathe([[R - 0.18 * q, 0], [R - 0.2 * q, 0.05, 0.02], [R * 0.52, 0.06, 0.02], [R * 0.48, 0]], { seg: 24, fillet: 0.02, steps: 1 }), en, { ...o, r: [Math.PI, 0, 0], tone: T.porcelain }); m.add(star(R * 0.42, 0.08, 0.58), en, { ...o, r: [Math.PI / 2, 0, 0], ...GOLD }); } // on a wall or a ceiling the back shows too
}
// low-cost cousin of the family arrow: 32 triangles
const littleArrow = () => spun([[0, -0.5], [0.14, -0.5], [0.14, 0], [0.34, 0], [0.31, 0.1], [0, 0.5]], 4, 0.6, Math.PI / 4);

export default {
  id: 'gravity_field', label: 'Gravity Field', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE, dir = wayOf(opts), v = VEC[dir], [w, h, d] = size, power = clamp(opts.strength ?? 1, 0.25, 3), flat = v[1] === 0;
    const Z = zone(m, { size, color: ZONE.gravity, accent: T.star, edge: band, motif: flat ? MOTIF.arrow : MOTIF.star, turn: flat ? TURN[dir] : 0, emblem: sign(dir) }); frameLines(m, { size, color: 0xc9b4f6 });
    if (dir === 'up') { const e = Z.emblem, k = e.scale.x; e.position.y = e.userData.y = Z.h > h ? h + 0.12 + 0.68 * k : h - 0.42 - 0.68 * k; } // room for the plate on the ceiling
    // plate: centred on the side the pull leads to
    const across = flat ? [v[0] ? d : w, h] : [w, d], R = clamp(Math.min(...across) * 0.2, 0.42, 1.5), half = [w / 2, h / 2, d / 2], c = [v[0] * half[0], h / 2 + v[1] * half[1], v[2] * half[2]];
    const plate = m.node('plate', c); plate.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-v[0], -v[1], -v[2])); if (flat) c[1] = plate.position.y = Math.max(R + 0.25, Math.min(h / 2, 2.6)); landing(m, plate, R, dir !== 'down');
    const g = m.done(ZDONE), L = Math.abs(v[0] * w + v[1] * h + v[2] * d), V = w * h * d, s0 = clamp(Math.min(w, h, d) / 5, 0.55, 1);
    const A = v[0] ? [0, 0, 1] : [1, 0, 0], B = v[1] ? [0, 0, 1] : [0, 1, 0], wa = v[0] ? d : w, wb = v[1] ? d : h, base = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...v)), R0 = new THREE.Euler();
    const place = (o, u, a, b) => { const l = (u - 0.5) * L; for (const [k, i] of [['x', 0], ['y', 1], ['z', 2]]) o.p[k] = (i === 1 ? h / 2 : 0) + v[i] * l + A[i] * a + B[i] * b; };
    const N = crowd(V * mix(0.6, 1.2, clamp(power / 2)), 14, 5, 56), rnd = rng(9), P = Array.from({ length: N }, (_, i) => [...where(i, 0.29), (0.52 + rnd() * 0.24) * s0, rnd() * TAU]), spd = 0.85 * power;
    const spin = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    swarm(g, wash(littleArrow(), (x, y) => (y > 0.02 ? 0xff5aa0 : 0xff8fc0)), M(0xffffff, { glow: 0.35, emissive: 0xff3f92 }), N, size, (i, t, o) => { const [a, b, c2, s, r] = P[i], u = frac(c2 + t * spd * (0.85 + 0.3 * a) / L), q = t * 0.8 + r; place(o, mix(0.03, 0.96, u), (a - 0.5) * (wa - 0.9) + 0.12 * Math.sin(q), (b - 0.5) * (wb - 0.9) + 0.12 * Math.cos(q * 0.8));
      R0.setFromQuaternion(spin.setFromAxisAngle(Y, q).premultiply(base), 'YXZ'); o.r.copy(R0); o.s.setScalar(s * hold(u, 0.08, 0.08)); }, { name: 'arrows' });
    const S = crowd(V, 11, 6, 80), Q = Array.from({ length: S }, (_, i) => [...where(i, 0.81), (0.7 + rnd() * 0.7) * mix(0.75, 1, s0), rnd() * TAU]);
    swarm(g, wash(mote(0.15, 0.06)), M(0xffffff, { glow: 0.45, emissive: 0xffd76a }), S, size, (i, t, o) => { const [a, b, c2, s, r] = Q[i], u = frac(c2 + t * spd * 0.55 * (0.8 + 0.4 * b) / L), q = t * 0.9 + r; place(o, mix(0.02, 0.97, u), (a - 0.5) * (wa - 0.7) + 0.2 * Math.sin(q), (b - 0.5) * (wb - 0.7) + 0.2 * Math.cos(q * 0.7)); o.r.set(0.5 * Math.sin(q), r + t * 0.7, q * 0.5); o.s.setScalar(s * hold(u, 0.06, 0.06) * (1 + 0.12 * Math.sin(q * 3))); }, { tones: (i) => [0xffe04a, 0xfffaf2, 0xffe04a, 0xcdb2ff][i % 4], name: 'motes' });
    return g;
  },
  animate(group, t, opts = {}) {
    const e = group.getObjectByName('emblem'), y = e.userData.y ?? (e.userData.y = e.position.y); e.position.y = y + 0.05 * Math.sin(t * TAU / 4); e.rotation.y = (VEC[wayOf(opts)][1] ? 0.3 : 0.1) * Math.sin(t * TAU / 8);
    const n = e.getObjectByName('needle'), v = VEC[wayOf(opts)], b = 0.06 * (0.5 - 0.5 * Math.cos(t * TAU / 1.6)); n.position.set(v[0] * b, v[1] * b, v[2] * b); runFx(group, t); // the arrow keeps nudging the way it points
  },
  variants: [{ label: 'Pull down, 12 x 10 x 12 m', opts: {} }, ...NAMES.slice(1).map(([direction, n]) => ({ label: `Pull ${n.toLowerCase()}, 6 x 5 x 6 m`, opts: { direction, size: [6, 5, 6] } })), { label: 'Strong pull (x 3)', opts: { strength: 3, size: [6, 5, 6] } },
    { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Long hall, pull up, 16 x 5 x 5 m', opts: { direction: 'up', size: [16, 5, 5] } }, { label: 'Big, 24 x 12 x 18 m', opts: { size: [24, 12, 18] } }],
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: inside, you fall ' + ({ front: 'to the front', back: 'to the back' }[wayOf(opts)] || wayOf(opts))),
  notes: 'A box in which you fall the way the pink arrows drift. Little arrows and stars sink slowly through the whole space, and the round porcelain and violet plate lies on the side you will land on: the floor, the ceiling or a wall. The big arrow in the hoop at the top points the same way. A stronger pull makes them drift faster. Nothing is solid.',
};
