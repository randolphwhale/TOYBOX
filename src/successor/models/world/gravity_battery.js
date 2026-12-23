// Comet Battery: a chubby comet caught in a toy capsule. It sucks in its cheeks while the three stars on the strap light up,
// then spits its shot out of the round mouth of the capsule (+Z) and dozes off until it has charged again.
//
// The centre of the capsule (where shots start) is at y = CY. Nodes: `capsule` (bob, recoil) > `halo` = the mouth ring (swells before a
// shot), `lamp1..3` = charge stars, `comet` > `tongue` (the tail, flicks), `dozing` = the small empty comet.
import { Model, V3, TAU, THREE, tube, lathe, ring, ball, sstep, mix, clamp, mats } from '../worldkit.js';
import { INK, enamel, bright, puffStar } from './_orbittoys.js';

export const CY = 1;
const SR = 0.8, DROOP = 0.3, BACK = -0.1;                   // capsule radius; how far the glass reaches below the middle (radians)
const TH0 = Math.asin(0.48 / SR), TH1 = Math.PI - Math.asin(0.36 / SR); // front mouth and back hole, as angles from +Z
const at = (th, ph, r = SR) => V3(r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), r * Math.cos(th));

// Part of a ball between two meridians, from the mouth to the back hole. `inside` turns it to face the middle.
function shell(ph0, ph1, r, seg, rings, inside = false, th0 = TH0, th1 = TH1) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const p = at(mix(th0, th1, j / rings), mix(ph0, ph1, i / seg), r); pos.push(p.x, p.y, p.z); uv.push(i / seg, j / rings); }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; inside ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(), n = pos.map((x) => (inside ? -x : x) / r);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const meridian = (ph, r, w, h, a = TH0, b = TH1, rings = 8) => tube(Array.from({ length: 9 }, (_, i) => at(mix(a, b, i / 8), ph, r)), w, h, { seg: 7, rings, square: 3, up: at((a + b) / 2, ph, 1).normalize(), caps: false });
// colour painted over a shape: k(x, y, z) 0..1 between two colours
function blend(g, a, b, k) { const A = new THREE.Color(a), B = new THREE.Color(b), q = new THREE.Color(), P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) c.push(...q.copy(A).lerp(B, clamp(k(P.getX(i), P.getY(i), P.getZ(i)))).toArray()); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; }

function capsule(m, paint, sun, on) {
  const o = { in: on };
  m.add(shell(Math.PI + DROOP, TAU - DROOP, SR, 12, 8), paint, { ...o, tone: INK.violet });
  m.add(shell(Math.PI + DROOP, TAU - DROOP, SR - 0.05, 10, 7, true), paint, { ...o, tone: 0x8f68e6 });
  for (const s of [0, 1]) m.add(meridian(s ? -DROOP : Math.PI + DROOP, SR + 0.01, 0.075, 0.07), paint, { ...o, tone: INK.white });
  m.add(meridian(-Math.PI / 2, SR + 0.01, 0.17, 0.045), paint, { ...o, tone: INK.white });
  m.add(meridian(Math.PI / 2, SR + 0.025, 0.16, 0.05), paint, { ...o, tone: INK.violet });
  // back collar the tail comes out of
  m.add(lathe([[0.3, 0], [0.43, 0], [0.45, 0.13], [0.33, 0.16], [0.28, 0.08], [0.3, 0]], { seg: 18, fillet: 0.04, steps: 1, cos: 0 }), paint, { ...o, p: [0, 0, -0.69], r: [-Math.PI / 2, 0, 0], tone: INK.white });
  // side latches with stars
  for (const s of [-1, 1]) { const ph = s > 0 ? -DROOP : Math.PI + DROOP, p = at(Math.PI / 2, ph, SR + 0.03), r = [0, s * Math.PI / 2, 0];
    m.add(lathe([[0, 0], [0.25, 0], [0.25, 0.09], [0, 0.11]], { seg: 14, fillet: 0.05, steps: 1 }), paint, { ...o, p: [p.x - s * 0.03, p.y, 0], r: [0, 0, -s * Math.PI / 2], tone: INK.violet });
    m.add(puffStar(0.18, 0.08, { steps: 1, lean: true }), sun, { ...o, p: [p.x + s * 0.06, p.y, 0], r, tone: INK.yellow }); }
  // hover foot, seen from below: a little bell with a glowing sole
  m.add(lathe([[0.2, 0.24], [0.21, 0.12], [0.34, 0.06], [0.34, 0], [0.24, 0], [0.2, 0.06]].reverse(), { seg: 14, fillet: 0.04, steps: 1, cos: 0.2 }), paint, { ...o, p: [0, -1, 0], tone: INK.white });
  m.add(ball(0.235, 12, 5, 1, 0.45, 1), sun, { ...o, p: [0, -0.94, 0], tone: INK.yellow, ao: false });
}

function comet(m, paint, on) {
  const c = m.node('comet', [0, 0, 0.17], on), P = { in: c, ao: false };
  m.add(blend(ball(0.54, 20, 13, 1.04, 0.97, 0.97), 0xfff3a6, INK.hot, (x, y, z) => sstep(0.22, 0.0, z)), paint, { ...P, shade: lit }); // glowing face, pink behind
  // a mane of flames, blown back
  for (let i = 0; i < 8; i++) { const a = Math.PI / 2 + (i + 0.5) / 8 * TAU, big = i % 2 ? 0.92 : 1.08, q = (r, z, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r, z];
    m.add(lick([q(0.44, 0.2, 0), q(0.56, 0.02, 0.06), q(0.62 * big, -0.2, 0.2), q(0.58 * big, -0.42 * big, 0.36)], 0.115, INK.hot, i % 2 ? 0xff9a86 : 0xffd070, 6, 5), paint, { ...P, shade: lit }); }
  m.add(lick([[-0.06, 0.4, 0.2], [-0.03, 0.44, 0.38], [0.05, 0.35, 0.5], [0.16, 0.25, 0.53]], 0.1, INK.hot, 0xffa060, 7, 7), paint, { ...P, shade: lit }); // forelock
  for (const s of [-1, 1]) {
    m.add(ball(0.1, 10, 7, 1, 1.08, 0.5), paint, { ...P, p: [s * 0.2, 0.06, 0.492], r: [-0.15, s * 0.36, 0], tone: 0x35184a });
    m.add(ball(0.036, 6, 4), paint, { ...P, p: [s * 0.2 + 0.035, 0.1, 0.535], tone: 0xffffff });
    m.add(lick([[s * 0.09, 0.15, 0.51], [s * 0.2, 0.2, 0.5], [s * 0.33, 0.29, 0.41]], 0.042, INK.hot, INK.hot, 5, 4), paint, P); // stubborn flame eyebrows
    m.add(ball(0.155, 9, 6, 1, 0.85, 0.7), paint, { ...P, p: [s * 0.29, -0.12, 0.41], r: [0, s * 0.6, 0], tone: 0xff7f9e, shade: lit }); // cheeks full of comet
  }
  m.add(ring(0, 0.058, 0.046, 0.026, 0.03, { n: 8, seg: 5, rings: 10 }), paint, { ...P, p: [0, -0.16, 0.505], r: [Math.PI / 2 + 0.3, 0, 0], tone: 0xff5a78 }); // lips squeezed shut round the shot
  m.add(ball(0.05, 8, 4, 1, 0.8, 0.4), paint, { ...P, p: [0, -0.16, 0.5], tone: 0x6a1a50 });
  return c;
}
// flame tongue from the back of the comet: pts, thickest near the root
// The comet is made of light: unlit, with its soft shading painted in, so it glows in the shade of the capsule and at night.
const lit = (x, y, z, nx, ny, nz) => 0.86 + 0.12 * ny + 0.05 * nz;
const lick = (pts, w, tint, tip, seg = 7, rings = 8) => { const g = tube(pts, (v) => w * (0.75 + 0.6 * v) * Math.max(0.03, 1 - v ** 2) ** 0.72, undefined, { seg, rings, up: V3(0, 1, 0) }), z0 = pts[0][2], z1 = pts[pts.length - 1][2]; return blend(g, tint, tip, (x, y, z) => sstep(0.2, 0.95, (z - z0) / (z1 - z0))); };

export function pose(group, { charge = 1, swell = 0, kick = 0, bob = 0, t = 0 } = {}) {
  const n = (k) => group.getObjectByName(k), c = n('capsule'); if (!c) return;
  c.position.set(0, CY + bob, BACK - kick * 0.16); c.rotation.x = -kick * 0.16; n('halo').scale.set(1 + swell * 0.12, 1 + swell * 0.12, 1 + swell * 0.25 - kick * 0.2);
  for (let i = 1; i < 4; i++) { const k = sstep(i * 0.3 - 0.12, i * 0.3, charge), l = n('lamp' + i); l.visible = k > 0.01; l.scale.setScalar(Math.max(0.01, k * (1 + 0.5 * Math.sin(k * Math.PI)) + swell * 0.15)); }
  const wake = sstep(0.14, 0.3, charge), big = wake * mix(0.62, 1, sstep(0.2, 1, charge)), a = n('comet'), d = n('dozing');
  a.visible = wake > 0.01; a.scale.set(big * (1 + swell * 0.05), big * (1 - swell * 0.05), big); a.position.set(Math.sin(t * 31) * 0.012 * swell, -(1 - big) * 0.35, 0.17 - swell * 0.05);
  d.visible = wake < 0.99; d.scale.set(1 - wake + 0.001, (1 - wake) * (1 + 0.05 * Math.sin(t * 2.6)) + 0.001, 1 - wake + 0.001);
  n('tongue').rotation.set(Math.sin(t * 5 - 0.8) * 0.12, Math.sin(t * 4 - 0.9) * 0.3, 0);
}

export default {
  id: 'gravity_battery', label: 'Comet Battery', family: 'World effects and gravity', size: [2, 2, 2], centre: CY,
  build(opts = {}) {
    const m = new Model(), paint = enamel(), sun = bright(0.36, 0xffd034), skin = mats.glow(0xffffff), cap = m.node('capsule', [0, CY, BACK]);
    capsule(m, paint, sun, cap);
    // mouth: a short horn with a fat rolled lip
    const halo = m.node('halo', [0, 0, 0.56], cap), H = { in: halo, r: [Math.PI / 2, 0, 0] };
    m.add(lathe([[0.53, 0.44, 0], [0.45, 0.2], [0.45, 0.02, 0]], { seg: 24, fillet: 0.1, steps: 2 }), paint, { ...H, tone: INK.lilac });
    m.add(lathe([[0.55, 0.04, 0], [0.55, 0.18], [0.61, 0.42, 0]], { seg: 24, fillet: 0.1, steps: 1 }), paint, { ...H, tone: INK.violet });
    m.add(ring(0.43, 0.59, 0.59, 0.1, 0.085, { seg: 7, rings: 28 }), paint, { ...H, tone: INK.white });
    m.add(ring(0.08, 0.53, 0.53, 0.06, 0.07, { seg: 6, rings: 24, square: 3 }), sun, { in: cap, p: [0, 0, 0.56], r: H.r, tone: INK.yellow });
    // three sockets on the strap, and the stars that light up in them
    [[2.12], [1.6], [1.08]].forEach(([th], i) => { const p = at(th, Math.PI / 2, SR + 0.07);
      m.add(puffStar(0.155, 0.03, { steps: 1, lean: true }), paint, { in: cap, p: [p.x, p.y, p.z], r: [-th, 0, 0], tone: INK.deep });
      m.add(puffStar(0.18, 0.1, { steps: 1, lean: true }), sun, { in: m.node('lamp' + (i + 1), [p.x, p.y, p.z], cap, [-th, 0, 0]), tone: INK.yellow, ao: false }); });
    const c = comet(m, skin, cap), tongue = m.node('tongue', [0, 0, -0.5], c), F = { in: tongue, ao: false, shade: lit };
    for (const s of [-1, 1]) m.add(lick([[s * 0.06, -0.04, 0.05], [s * 0.1, -0.06, -0.16], [s * 0.2, -0.03, -0.4], [s * 0.36, 0.1, -0.56]], 0.11, INK.hot, 0xff9ab0), skin, F);
    m.add(lick([[0, 0.02, 0.1], [0, 0.03, -0.18], [0.02, 0.1, -0.46], [0, 0.32, -0.66], [-0.05, 0.6, -0.68]], 0.17, 0xff86a0, 0xffe45a), skin, F);
    // asleep: small, pale, eyes shut, on the floor of the capsule
    const doze = m.node('dozing', [0, -0.6, 0.12], cap);
    m.add(blend(ball(0.32, 14, 9, 1.15, 0.8, 1), 0xf0e8ff, 0xb9a4ea, (x, y, z) => sstep(0.25, -0.3, z + y * 0.5)), paint, { in: doze, p: [0, 0.24, 0], ao: false });
    for (const s of [-1, 1]) m.add(tube([[-0.07, 0.02, 0], [0, -0.02, 0.012], [0.07, 0.02, 0]], 0.02, 0.02, { seg: 5, rings: 4 }), paint, { in: doze, p: [s * 0.13, 0.28, 0.3], r: [-0.1, s * 0.4, 0], tone: 0x4a2d78, ao: false });
    m.add(lick([[0, 0.24, -0.2], [0, 0.3, -0.4], [0.06, 0.42, -0.46], [0.02, 0.52, -0.4]], 0.1, 0xb9a4ea, 0xf0e8ff), paint, { in: doze, ao: false });
    m.add(shell(-DROOP, Math.PI + DROOP, SR - 0.01, 18, 8), mats.glass(0xd8f2ff, 0.2), { in: cap, ao: false });
    const g = m.done({ ground: false }); this.animate(g, 0, opts); return g;
  },
  animate(group, t, opts = {}) {
    const bob = Math.sin(t * TAU / 3) * 0.04;
    if (opts.state === 'empty') return pose(group, { charge: 0, bob, t });
    if (opts.state !== 'cycle') return pose(group, { charge: 1, bob, t, swell: 0.15 + 0.15 * Math.sin(t * TAU / 1.5) });
    const T = 3.4, u = ((t % T) + T) % T, f = u; // the shot leaves at u = 0, then it charges up again
    pose(group, { charge: f < 0.12 ? 1 - f / 0.12 : clamp((u - 1.1) / 1.7), kick: Math.exp(-f * 4) * Math.cos(f * 9), swell: sstep(T - 0.45, T - 0.03, u), bob, t });
  },
  variants: [{ label: 'Charged', opts: { state: 'full' } }, { label: 'Empty', opts: { state: 'empty' } }, { label: 'Charging and firing', opts: { state: 'cycle' } }],
  hitbox: [{ type: 'sphere', size: [0.82], pos: [0, CY, BACK], note: 'capsule' }, { type: 'cylinder', size: [0.68, 0.4], pos: [0, CY, 0.62], rot: [Math.PI / 2, 0, 0], note: 'mouth' }, { type: 'cylinder', size: [0.36, 0.25], pos: [0, 0, BACK], note: 'foot' }],
  notes: 'A chubby comet is stuck in a toy capsule, puffing its cheeks behind a short horn that points the way it shoots. Three stars on the strap light up as it charges, the horn swells, and out goes the shot. Then the comet shrinks, turns pale and dozes on the capsule floor until the stars light up again. The capsule, horn and foot are solid; the flicking tail is not.',
};
