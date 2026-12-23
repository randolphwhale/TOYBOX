// Orbit Sling: a fat star-shaped slingshot frame hanging in the air. Five rubber bands run from its points to a pouch that is
// already pulled back and loaded with an arrow, so the shape says: get in, and you are shot that way (+Z).
//
// The centre of the star (what the game measures its trigger radius from) is at y = CY. Nodes: `sling` (bob, lean) > `frame`,
// `web` (all bands; its z scale is the pull), `pouch` (slides on z), in it `core` (the glow) and `arrow`.
import { Model, rbox, V3, TAU, starPts, roundPath, tube, lathe, ball, sstep, mix, clamp } from '../worldkit.js';
import { INK, enamel, bright, puffStar, soup } from './_orbittoys.js';

export const CY = 1.2;
const PULL = 0.78;                             // how far behind the frame the pouch rests
const R = 1.29, NOTCH = 0.8, HOLE = 0.63;      // points and notches of the star, radius of the opening
const LINE = roundPath(starPts(R, NOTCH).map((p, i) => [...p, i % 2 ? 0.2 : 0.26]), 0, 3), N = LINE.length;
const HOOP = LINE.map(([x, y]) => { const a = Math.atan2(y, x); return [Math.cos(a) * HOLE, Math.sin(a) * HOLE]; });
const tipDir = (i) => { const a = Math.PI / 2 + i / 5 * TAU; return [Math.cos(a), Math.sin(a), a]; };
// Skin round a closed cross-section: each entry is [q, z], q = 0 at the opening .. 1 at the star's outline.
function starRing(sec, cos = 0.35) {
  const pos = [], at = ([q, z], i) => { i %= N; return [mix(HOOP[i][0], LINE[i][0], q), mix(HOOP[i][1], LINE[i][1], q), z]; };
  for (let k = 0; k < sec.length; k++) for (let i = 0; i < N; i++) { const S = sec[(k + 1) % sec.length], a = at(sec[k], i), b = at(sec[k], i + 1), c = at(S, i), d = at(S, i + 1); pos.push(...a, ...c, ...d, ...a, ...d, ...b); }
  return soup(pos, cos);
}

function frame(m, paint, sun, node) {
  const o = { in: node }, half = [[0.02, 0.1], [0.1, 0.19], [0.3, 0.235], [0.62, 0.225], [0.86, 0.17], [0.97, 0.09]];
  m.add(starRing([...half, ...half.slice().reverse().map(([q, z]) => [q, -z])], 0), paint, { ...o, tone: INK.white });
  m.add(starRing([[0.9, 0.105], [1.02, 0.1], [1.09, 0.05], [1.09, -0.05], [1.02, -0.1], [0.9, -0.105]], 0), paint, { ...o, tone: INK.violet }); // rubber bumper
  m.add(tube(Array.from({ length: 16 }, (_, i) => V3(Math.cos(i / 16 * TAU) * (HOLE + 0.02), Math.sin(i / 16 * TAU) * (HOLE + 0.02), 0)), 0.075, 0.24, { closed: true, seg: 6, rings: 28, square: 3, up: V3(0, 0, 1) }), paint, { ...o, tone: INK.violet });
  for (let i = 0; i < 5; i++) { const [cx, cy, a] = tipDir(i); for (const s of [1, -1]) m.add(puffStar(0.2, 0.1, { steps: 1, lean: true }), sun, { ...o, p: [cx * 0.95, cy * 0.95, s * 0.19], r: [0, s > 0 ? 0 : Math.PI, s * (a - Math.PI / 2)], tone: INK.yellow }); }
}

export function pose(group, { pull = 1, bob = 0, lean = 0, squash = 0, load = 1, fly = 0, breathe = 0 } = {}) {
  const n = (k) => group.getObjectByName(k), s = n('sling'); if (!s) return;
  s.position.y = CY + bob; s.rotation.x = lean; n('frame').scale.set(1 + squash, 1 - squash, 1);
  const p = Math.abs(pull) < 0.03 ? 0.03 : pull; n('web').scale.set(1 + squash, 1 - squash, p); n('pouch').position.z = -PULL * p;
  n('core').scale.set(1 + breathe, 1 + breathe, 1);
  const a = n('arrow'); a.visible = load > 0.02; a.scale.setScalar(Math.max(0.02, load)); a.position.z = fly;
}

export default {
  id: 'gravity_sling', label: 'Orbit Sling', family: 'World effects and gravity', size: [2.4, 2.4, 2.4], centre: CY,
  build(opts = {}) {
    const m = new Model(), paint = enamel(), off = opts.state === 'off', glow = off ? INK.dull : opts.color === 'pink' ? INK.pink : INK.mint;
    const s = m.node('sling', [0, CY, 0]), f = m.node('frame', [0, 0, 0], s), web = m.node('web', [0, 0, 0], s), pouch = m.node('pouch', [0, 0, -PULL], s), core = m.node('core', [0, 0, 0], pouch), arrow = m.node('arrow', [0, 0, 0], pouch);
    const sun = bright(off ? 0.05 : 0.36, 0xffd034); frame(m, paint, sun, f);
    const rubber = bright(off ? 0 : 0.38, glow);
    for (let i = 0; i < 5; i++) { const [x, y] = tipDir(i), at = (r, z) => V3(x * r, y * r, z);
      m.add(tube([at(0.6, 0), at(0.52, -PULL * 0.25), at(0.36, -PULL * 0.7), at(0.24, -PULL)], (v) => mix(0.085, 0.15, Math.abs(v * 2 - 1) ** 2), 0.04, { seg: 6, rings: 5, up: V3(0, 0, 1) }), rubber, { in: web, tone: glow, ao: false }); }
    m.add(lathe([[0.2, -0.05, 0], [0.24, -0.14], [0.36, -0.13], [0.43, 0.03], [0.4, 0.13], [0.3, 0.13], [0.24, 0, 0]], { seg: 20, fillet: 0.05, steps: 1, cos: 0.2 }), paint, { in: pouch, r: [Math.PI / 2, 0, 0], tone: INK.violet });
    m.add(ball(0.27, 16, 6, 1, 1, 0.6), rubber, { in: core, p: [0, 0, -0.04], tone: glow, ao: false }); // shows on both sides of the pouch
    // the loaded arrow: a fat rounded head that already pokes out through the star
    m.add(lathe([[0.1, 0, 0], [0.095, 1.0], [0.31, 0.93], [0.31, 1.08], [0.1, 1.5], [0, 1.56]], { seg: 16, fillet: 0.07, steps: 1, cos: 0.2 }), sun, { in: arrow, r: [Math.PI / 2, 0, 0], tone: off ? INK.dull : INK.yellow, ao: false });
    // clasps that hold the bands to the ring
    for (let i = 0; i < 5; i++) { const [x, y, a] = tipDir(i); m.add(rbox(0.15, 0.36, 0.15, 0.05, { seg: 1 }), paint, { in: f, p: [x * 0.575, y * 0.575, -0.13], r: [0, 0, a], order: 'XYZ', tone: INK.violet }); }
    // pull ring on the back, like a pull-string toy
    m.add(tube(Array.from({ length: 12 }, (_, i) => V3(Math.cos(i / 12 * TAU) * 0.17, 0, Math.sin(i / 12 * TAU) * 0.17)), 0.05, 0.05, { closed: true, seg: 6, rings: 14 }), sun, { in: pouch, p: [0, 0, -0.42], tone: INK.yellow });
    m.add(ball(0.1, 7, 4), paint, { in: pouch, p: [0, 0, -0.22], tone: INK.white });
    const g = m.done({ ground: false }); this.animate(g, 0, opts); return g;
  },
  animate(group, t, opts = {}) {
    const bob = Math.sin(t * TAU / 3.2) * 0.04;
    if (opts.state === 'off') return pose(group, { pull: 0.3, load: 0 });
    if (opts.state === 'launch') { // draw back, let go, ring like a rubber band, reload
      const u = ((t % 3.6) + 3.6) % 3.6, k = sstep(0.4, 1.2, u), f = u - 1.2;
      if (f < 0) return pose(group, { pull: 1 + k * 0.75, bob, lean: k * 0.1, squash: k * 0.035 });
      const e = Math.exp(-f * 3), w = Math.cos(f * 19); const back = sstep(1.5, 2.2, f);
      return pose(group, { pull: mix(1.75 * e * w, 1, back), bob, lean: -0.16 * e * Math.cos(f * 12), squash: -0.09 * e * w, load: f < 0.4 ? 1 - sstep(0.2, 0.4, f) : back * (1 + 0.25 * Math.sin(clamp((f - 1.5) / 0.7) * Math.PI)), fly: f < 0.45 ? f * 7 : 0 });
    }
    pose(group, { pull: 1 + 0.1 * Math.sin(t * TAU / 1.6), bob, lean: 0.03 * Math.sin(t * TAU / 3.2 + 1), breathe: 0.05 * Math.sin(t * TAU / 1.6) });
  },
  variants: [{ label: 'Ready', opts: {} }, { label: 'Launching', opts: { state: 'launch' } }, { label: 'Flies to another area', opts: { color: 'pink' } }, { label: 'Switched off', opts: { state: 'off' } }],
  hitbox: [{ type: 'sphere', size: [1.15], pos: [0, CY, 0], sensor: true, note: 'touch it to be launched' }],
  notes: 'A star-shaped slingshot floating in the air. Five rubber bands hold a pouch that is already pulled back with a fat yellow arrow in it, so you can see which way you will fly. Touch it and the bands stretch, snap and wobble while you shoot off. Pink bands mean it flies to another area; grey, slack bands with no arrow mean it is switched off. Nothing in it is solid, so it can never block your own launch.',
};
