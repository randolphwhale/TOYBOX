// Tripwire: two wooden guard dogs, nose to nose, with a beam of light between their glowing noses. `length` is the distance
// between the posts in metres (1 to 30), centred on the origin. Moving nodes: dogA / dogB, earsA / earsB, tailA / tailB,
// beam (scale y and z to pulse), pulse (light beads sliding along it), sparks (only when tripped).
import { Model, THREE, M, C, TAU, V3, lathe, tube, ring, ball, extrude, starPts, mix, sstep, clamp } from '../worldkit.js';
import { turned, enamel } from './_logicturned.js';

const BEAM_Y = 1.0, NOSE = 0.3, LEN = 6;
const lenOf = (o = {}) => clamp(o.length ?? LEN, 1, 30), tripped = (o = {}) => o.state === 'tripped';
const beads = (L) => { const run = L - NOSE * 2, n = Math.max(1, Math.round(run / 1.1)); return { run, n, p: run / n }; };

function pose(group, t, opts = {}) {
  const N = (n) => group.getObjectByName(n), hit = tripped(opts), L = lenOf(opts);
  for (const [k, ph] of [['A', 0], ['B', 0.35]]) {
    const dog = N('dog' + k), ears = N('ears' + k), tail = N('tail' + k), c = ((t + ph * 0.5) % 0.9) / 0.9, bark = hit ? Math.sin(clamp(c / 0.35) * Math.PI) : 0, br = Math.sin((t + ph) * TAU / 3);
    dog.position.y = bark * 0.06; dog.scale.set(1, hit ? 1 + bark * 0.04 : 1 + br * 0.008, 1);
    dog.rotation.z = hit ? bark * 0.1 : 0; // its own front is +X, so this rears the head up
    ears.rotation.z = hit ? -2.35 + bark * 0.35 : -0.05 + br * 0.05; tail.rotation.x = Math.sin((t + ph) * TAU / (hit ? 0.3 : 1)) * (hit ? 0.2 : 0.42);
  }
  const beam = N('beam'); if (beam) { const s = 1 + 0.12 * Math.sin(t * TAU * 1.5); beam.scale.set(1, s, s); N('pulse').position.x = ((t * 0.9) % 1.0) * beads(L).p; }
  const sp = N('sparks'); if (sp) { const c = (t % 0.9) / 0.9; sp.scale.setScalar(0.82 + 0.3 * Math.sin(clamp(c / 0.5) * Math.PI)); sp.rotation.x = 0.12 * Math.sin(t * TAU / 0.9); }
}

function buildDog(m, k, x, yaw, hit, paintM, lit) {
  const E = enamel; const root = m.node('post' + k, [x, 0, 0], null, [0, yaw, 0]), dog = m.node('dog' + k, [0, 0, 0], root);
  const BLUE = 0x3f8cf5, TAN = 0xffbe70, CREAM = 0xfff1d6, EAR = 0xc26a35, RED = 0xff5548, o = (x) => ({ in: dog, ...x });
  // turned post: wooden foot, blue enamel coat, cream bib
  m.add(lathe([[0.2, 0], [0.262, 0], [0.275, 0.05], [0.25, 0.12], [0.2, 0.14]], { seg: 16, fillet: 0.025, steps: 1 }), paintM, { in: root, tone: TAN, shade: 1.05 });
  m.add(E(lathe([[0.19, 0.03], [0.2, 0.12], [0.235, 0.24, 0.08], [0.205, 0.48, 0.12], [0.145, 0.74, 0.08], [0.13, 0.84]], { seg: 16, steps: 2 })), paintM, o({ tone: BLUE, shade: 1.12 }));
  m.add(E(ball(1, 10, 7, 0.07, 0.17, 0.125)), paintM, o({ p: [0.165, 0.38, 0], r: [0, 0, 0.16], tone: CREAM, ao: false }));
  m.add(E(ring(0.755, 0.15, 0.15, 0.055, 0.05, { seg: 6, rings: 14 })), paintM, o({ tone: RED, shade: 1.1 }));
  m.add(ball(1, 10, 8, 0.04, 0.07, 0.07), hit ? lit : paintM, o({ p: [0.215, 0.69, 0], tone: hit ? null : 0xe8b04a, ao: false }));
  // head: round skull, long soft muzzle, glowing nose exactly on the beam
  m.add(ball(1, 16, 11, 0.265, 0.245, 0.245), paintM, o({ p: [-0.08, 1.045, 0], tone: TAN, shade: 1.12, ao: false }));
  m.add(E(tube([[-0.02, 0.965, 0], [0.12, 0.955, 0], [0.25, 0.955, 0]], (v) => mix(0.18, 0.115, v * v), (v) => mix(0.145, 0.1, v * v), { seg: 12, rings: 5 })), paintM, o({ tone: CREAM, shade: 1.06, ao: false }));
  m.add(E(ball(1, 12, 8, 0.05, 0.1, 0.115)), paintM, o({ p: [0.25, 0.955, 0], tone: CREAM, shade: 1.06, ao: false }));
  m.add(ball(1, 10, 8, 0.088, 0.08, 0.1), lit, o({ p: [NOSE, BEAM_Y, 0], ao: false }));
  if (hit) { // barking mouth
    m.add(ball(1, 12, 8, 0.1, 0.075, 0.088), paintM, o({ p: [0.175, 0.865, 0], r: [0, 0, -0.35], tone: 0x8a2038, ao: false }));
    m.add(ball(1, 10, 6, 0.075, 0.03, 0.055), paintM, o({ p: [0.2, 0.842, 0], r: [0, 0, -0.4], tone: 0xff7f8a, ao: false }));
    m.add(tube([[0.05, 0.86, 0], [0.13, 0.8, 0], [0.235, 0.795, 0]], (v) => mix(0.1, 0.07, v), 0.035, { seg: 10, rings: 5 }), paintM, o({ tone: CREAM, ao: false }));
  } else for (const s of [-1, 1]) m.add(tube([[0.283, 0.905, s * 0.06], [0.215, 0.882, s * 0.113], [0.125, 0.9, s * 0.158]], 0.014, 0.013, { seg: 5, rings: 5 }), paintM, o({ tone: C.ink, ao: false }));
  // eyes, a patch over one of them, brows
  const on = (yy, zz, r = 1) => { const a = [0.265, 0.245, 0.245], dy = (yy - 1.045) / a[1], dz = zz / a[2]; return [-0.08 + Math.sqrt(Math.max(0, 1 - dy * dy - dz * dz)) * a[0] * r, yy, zz]; }, ps = k === 'A' ? 1 : -1;
  m.add(ball(1, 12, 7, 0.024, 0.115, 0.105), paintM, o({ p: on(1.115, ps * 0.157, 0.985), r: [0, -ps * 0.72, 0.26], tone: EAR, shade: 1.15, ao: false }));
  for (const s of [-1, 1]) {
    const big = hit ? 1.25 : 1, p = on(1.11, s * 0.15, 1.01);
    if (hit) m.add(ball(1, 12, 9, 0.022, 0.082, 0.07), paintM, o({ p, r: [0, -s * 0.72, 0.24], tone: 0xffffff, shade: 1.1, ao: false }));
    const q = [p[0] + (hit ? 0.014 : 0), p[1], p[2] + (hit ? s * 0.008 : 0)];
    m.add(ball(1, 10, 7, 0.024, 0.072 / big, 0.055 / big), paintM, o({ p: q, r: [0, -s * 0.72, 0.24], tone: C.ink, ao: false }));
    m.add(E(ball(1, 7, 5, 0.012, 0.024, 0.021)), paintM, o({ p: [q[0] + 0.016, q[1] + 0.026, q[2] + s * 0.012], r: [0, -s * 0.72, 0.24], tone: 0xffffff, shade: 1.3, ao: false }));
  }
  // ears hang from the crown and fly up when it barks; tail is a turned peg
  const ears = m.node('ears' + k, [-0.13, 1.2, 0], dog);
  for (const s of [-1, 1]) m.add(tube([[0, 0.02, s * 0.12], [-0.01, -0.01, s * 0.215], [-0.03, -0.15, s * 0.262], [-0.05, -0.3, s * 0.262]], (v) => (0.05 + 0.062 * Math.sin(Math.pow(v, 0.8) * Math.PI * 0.8)) * Math.sqrt(1.02 - v ** 7), (v) => 0.036 * Math.sqrt(1.02 - v ** 7), { seg: 7, rings: 6, up: V3(0, 1, 0) }), paintM, { in: ears, tone: EAR, shade: 1.15, ao: false });
  const tail = m.node('tail' + k, [-0.19, 0.3, 0], dog);
  m.add(tube([[0, 0, 0], [-0.1, 0.04, 0], [-0.15, 0.15, 0], [-0.13, 0.27, 0]], (v) => (0.03 + 0.034 * Math.sin(v * Math.PI * 0.8)) * Math.sqrt(1.02 - v ** 6), undefined, { seg: 7, rings: 8, up: V3(0, 0, 1) }), paintM, { in: tail, tone: TAN, shade: 1.1, ao: false });
}

export default {
  id: 'logic_tripwire', label: 'Tripwire', family: 'Logic', size: [6, 1.3, 0.5],
  build(opts = {}) {
    const L = lenOf(opts), hit = tripped(opts), m = new Model(), paintM = M(0xffffff, { tex: turned(), kind: 'gloss', reflect: 0.04 });
    const lit = M(C.yellow, { kind: 'gloss', emissive: 0xffa81c, glow: 0.62, reflect: 0.05 }), core = M(0xffffff, { kind: 'glow' });
    buildDog(m, 'A', -L / 2, 0, hit, paintM, lit); buildDog(m, 'B', L / 2, Math.PI, hit, paintM, lit);
    const { run, n, p } = beads(L), bar = (len, r, seg = 8) => { const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true); g.rotateZ(Math.PI / 2); return g; };
    if (!hit) {
      const beam = m.node('beam', [0, BEAM_Y, 0]), pulse = m.node('pulse', [0, 0, 0], beam), glow = { in: beam, ao: false, shadow: false };
      m.add(bar(run, 0.034), core, { ...glow, tone: 0xfff3a8 });
      m.add(bar(run, 0.085, 12), M(0xffb21e, { kind: 'glow', opacity: 0.42 }), glow);
      for (let i = 0; i < n; i++) m.add(ball(1, 10, 7, Math.min(0.13, p * 0.3), 0.066, 0.066), core, { in: pulse, p: [-run / 2 + i * p, 0, 0], tone: 0xffe04a, ao: false, shadow: false });
    } else {
      const stub = Math.min(0.95, run * 0.28), sp = m.node('sparks', [0, BEAM_Y, 0]), o = { ao: false, shadow: false };
      for (const k of ['A', 'B']) { const dog = m.root.getObjectByName('dog' + k), put = (g, x, y, z) => m.add(g, core, { ...o, in: dog, p: [NOSE + x, BEAM_Y + y, z], tone: 0xffd83c }); // each half fizzles out into drops of light
        for (const [x, y, z, r] of [[0.1, 0.0, 0, 0.062], [0.32, 0.03, 0.03, 0.052], [0.52, -0.03, -0.03, 0.044], [0.74, 0.05, 0.02, 0.036], [0.96, 0.0, -0.02, 0.028]]) put(ball(r, 7, 5), stub * x + 0.07, y, z); }
      const k = clamp(run / 2.4, 0.28, 1), star = (R, d) => extrude(starPts(R, R * 0.46), d, { bevel: d * 0.3, round: R > 0.12 ? R * 0.12 : 0, steps: 1, bseg: 1 });
      m.add(star(0.3 * k, 0.12), core, { ...o, in: sp, tone: 0xffcf21 }); m.add(star(0.16 * k, 0.15), core, { ...o, in: sp, tone: 0xfff8d0 });
      for (const [a, d, r] of [[0.5, 0.48, 0.1], [1.75, 0.42, 0.075], [2.75, 0.5, 0.1], [3.75, 0.42, 0.07], [5.5, 0.44, 0.085]]) m.add(star(r * k, 0.05), core, { ...o, in: sp, tone: 0xffdc3c, p: [Math.cos(a) * d * k, Math.sin(a) * d * k, 0], r: [0, 0, a] });
    }
    const g = m.done(); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Armed, 6 m', opts: {} }, { label: 'Tripped', opts: { state: 'tripped' } }, { label: 'Shortest, 1 m', opts: { length: 1 } }, { label: 'Long, 12 m', opts: { length: 12 } }],
  hitbox: (opts = {}) => { const L = lenOf(opts), o = []; for (const s of [-1, 1]) o.push({ type: 'cylinder', size: [0.25, 0.8], pos: [s * L / 2, 0, 0], note: 'solid post' }, { type: 'cylinder', size: [0.25, 0.5], pos: [s * (L / 2 - 0.02), 0.8, 0], note: 'solid head' });
    o.push({ type: 'box', size: [L - 0.5, 0.18, 0.18], pos: [0, BEAM_Y - 0.09, 0], sensor: true, note: 'the beam: touching it trips the wire' }); return o; },
  notes: 'Two wooden guard dogs stand nose to nose with a beam of warm light between their glowing noses. Touch the light and it snaps: their ears fly up, they bark and the tags on their collars light. The posts are solid, the beam is only felt. The length can be anything from 1 to 30 metres.',
};
