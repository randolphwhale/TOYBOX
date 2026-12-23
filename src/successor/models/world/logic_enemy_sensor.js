// Enemy sensor: a one-eyed wooden periscope that looks round for trouble. Horned counting beads on its rail light up, one for
// each enemy it sees. Moving nodes: turret (turns on Y), eye (glances), lidTop / lidLow (blink), lamp (scales when the signal is on).
import { Model, THREE, M, C, TAU, V3, lathe, tube, ring, ball, mix, sstep, clamp } from '../worldkit.js';
import { turned } from './_logicturned.js';

const BEADS = 5, HEAD = [0, 0.575, 0.04], TILT = -0.16, OPEN = -0.98; // head pivot above the turret pivot; lid angle when wide open
const LOOK = { idle: { top: -0.12, low: 0.95 }, watch: { top: -0.86, low: 1.1 }, clear: { top: 1.02, low: 1.3 } };
const stateOf = (o) => (o.state === 'idle' || o.state === 'clear' ? o.state : 'watch');

function pose(group, t, opts = {}) {
  const st = stateOf(opts), N = (n) => group.getObjectByName(n), turret = N('turret'), eye = N('eye'), L = LOOK[st];
  // look left, hold, look right, hold (8 s); all clear: a proud little sway; asleep: a slow nod
  const p = (t % 8) / 8, scan = sstep(0.05, 0.2, p) - 2 * sstep(0.45, 0.62, p) + sstep(0.88, 1, p), glance = Math.sin(t * TAU / 4 + 0.6) * 0.16;
  const breath = Math.sin(t * TAU / 4);
  turret.rotation.set(0, st === 'watch' ? scan * 0.95 : st === 'clear' ? Math.sin(t * TAU / 2) * 0.16 : 0.12 * breath, st === 'clear' ? Math.sin(t * TAU / 2 + 1) * 0.045 : 0);
  turret.scale.set(1, 1 + 0.012 * breath + (st === 'clear' ? 0.02 * Math.sin(t * TAU) : 0), 1);
  eye.rotation.set(st === 'watch' ? 0.05 * Math.sin(t * TAU / 2) : 0, st === 'watch' ? glance : 0, 0);
  const q = (t % 4) - 3.6, shut = st === 'watch' && q > 0 ? clamp(1 - Math.abs(q - 0.13) / 0.13) : 0;
  N('lidTop').rotation.x = mix(L.top + (st === 'idle' ? 0.07 * breath : 0), 0.2, shut); N('lidLow').rotation.x = mix(L.low, 0.2, shut);
  N('shine').visible = N('lidTop').rotation.x < -0.35; N('smile').visible = st === 'clear'; const lamp = N('lamp'); if (lamp) lamp.scale.setScalar(st === 'clear' ? 1 + 0.07 * Math.sin(t * TAU) : 1);
}

export default {
  id: 'logic_enemy_sensor', label: 'Enemy Sensor', family: 'Logic', size: [1, 1.4, 1],
  build(opts = {}) {
    const st = stateOf(opts), n = opts.count ?? (st === 'watch' ? 3 : 0), on = st === 'clear';
    const m = new Model(), wood = M(0xffbe6a, { tex: turned() }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 }), lit = M(C.yellow, { kind: 'gloss', emissive: 0xffb01c, glow: 0.62, reflect: 0.05 });
    const PURPLE = 0x9a5cf0, DEEP = 0x7440cc, CREAM = 0xfff0d2;
    // turned drum with a shelf for the beads
    m.add(lathe([[0.3, 0], [0.47, 0], [0.5, 0.05], [0.49, 0.17], [0.45, 0.2], [0.31, 0.2], [0.28, 0.25], [0.255, 0.36], [0, 0.36]], { seg: 20, fillet: 0.03, steps: 1 }), wood, { shade: 1.15 });
    m.add(ring(0.085, 0.49, 0.49, 0.03, 0.036, { seg: 6, rings: 20, n: 20 }), toy, { tone: PURPLE, shade: 1.15 });
    // counting rail: a brass wire across the front of the shelf, held by two posts
    const R = 0.405, y = 0.285, at = (a, h = y) => [Math.sin(a) * R, h, Math.cos(a) * R], end = 1.52;
    m.add(tube(Array.from({ length: 13 }, (_, i) => at(mix(-end, end, i / 12))), 0.018, 0.018, { seg: 5, rings: 14 }), toy, { tone: CREAM });
    for (const s of [-1, 1]) m.add(lathe([[0.05, 0], [0.035, 0.05], [0.055, 0.1], [0.045, 0.14], [0, 0.15]], { seg: 8, fillet: 0.02, steps: 1 }), toy, { p: at(s * end, 0.19), tone: PURPLE, shade: 1.1 });
    for (let i = 0; i < BEADS; i++) {
      const a = (i - 2) * 0.475, g = i < n, mat = g ? lit : toy, tone = g ? null : 0xc7a6ee, o = { p: at(a), r: [0, a, 0], tone, ao: !g };
      m.add(ball(0.086, 8, 6, 1, 0.94, 0.95), mat, o);
      for (const s of [-1, 1]) m.add(tube([[s * 0.032, 0.05, 0], [s * 0.07, 0.085, 0], [s * 0.074, 0.13, 0]], (v) => 0.033 * (1 - v * 0.6), undefined, { seg: 5, rings: 2 }), mat, { ...o });
    }
    // turret: collar, swan neck, two folding grips
    const tur = m.node('turret', [0, 0.36, 0]);
    m.add(ring(0.02, 0.2, 0.2, 0.055, 0.045, { seg: 6, rings: 16 }), toy, { in: tur, tone: CREAM, shade: 1.2 });
    m.add(tube([[0, 0.0, 0], [0, 0.2, 0.0], [0, 0.42, -0.04], [0, 0.6, -0.12]], (v) => mix(0.185, 0.15, v), undefined, { seg: 14, rings: 5, up: V3(0, 0, 1) }), toy, { in: tur, tone: PURPLE, shade: 1.1 });
    for (const s of [-1, 1]) {
      m.add(tube([[s * 0.13, 0.13, 0.0], [s * 0.25, 0.115, 0.02], [s * 0.3, 0.15, 0.04]], 0.036, 0.036, { seg: 6, rings: 5 }), toy, { in: tur, tone: CREAM, shade: 1.15 });
      m.add(ball(0.074, 10, 7, 1, 1.05, 1), toy, { in: tur, tone: 0xffb350, shade: 1.1, p: [s * 0.312, 0.2, 0.045], r: [0, 0, -s * 0.2] });
    }
    // trumpet hood, open at the front, with a fat cream lip
    const head = m.node('head', HEAD, tur, [TILT, 0, 0]);
    m.add(lathe([[0, -0.35], [0.2, -0.335, 0.16], [0.31, -0.2, 0.12], [0.345, -0.02, 0.08], [0.39, 0.12], [0.365, 0.15], [0.33, 0.1], [0.325, 0.0]], { seg: 20, fillet: 0.03, steps: 2 }), toy, { in: head, r: [Math.PI / 2, 0, 0], tone: 0xa468ff, shade: 1.2, ao: false });
    m.add(ring(0, 0.366, 0.366, 0.045, 0.048, { seg: 6, rings: 24 }), on ? lit : toy, { in: head, p: [0, 0, 0.135], r: [Math.PI / 2, 0, 0], tone: on ? null : CREAM, shade: 1.15, ao: false });
    m.add(ring(0, 0.325, 0.325, 0.028, 0.036, { seg: 6, rings: 20 }), toy, { in: head, p: [0, 0, -0.12], r: [Math.PI / 2, 0, 0], tone: CREAM, shade: 1.15, ao: false });
    // signal lamp on top, in a cream cup
    m.add(lathe([[0.1, 0], [0.105, 0.05], [0.085, 0.065], [0, 0.065]], { seg: 12, fillet: 0.02, steps: 1 }), toy, { in: head, p: [0, 0.325, -0.05], r: [-0.14, 0, 0], tone: CREAM });
    const lamp = m.node('lamp', [0, 0.368, -0.058], head); m.add(ball(0.08, 12, 8, 1, 1.05, 1), on ? lit : toy, { in: lamp, tone: on ? null : 0xc7a6ee, p: [0, 0.015, 0], ao: false });
    // the eye
    const eye = m.node('eye', [0, 0, 0.06], head), er = 0.292;
    const pale = (x, yy) => 1.12 - 0.16 * sstep(0.02, 0.26, yy);
    m.add(ball(er, 18, 10), toy, { in: eye, ao: false, shade: pale });
    const disc = (r, tone, out, shade, mat = toy) => { const g = new THREE.SphereGeometry(er + out, 20, 3, 0, TAU, 0, Math.asin(r / er)); g.rotateX(Math.PI / 2); m.add(g, mat, { in: eye, tone, ao: false, shade }); }, flat = M(0xffffff, { kind: 'glow' });
    disc(0.19, 0x4fdc50, 0.005, (x, yy) => 1.12 - yy * 1.8); disc(0.128, 0x24213c, 0.01, 1, flat);
    const shine = m.node('shine', [0, 0, 0], eye); m.add(ball(0.05, 10, 6, 1, 1, 0.25), flat, { in: shine, p: [0.075, 0.088, er - 0.012], r: [-0.3, 0.26, 0], ao: false });
    // eyelids: two half shells hinged on the eye's sideways axis
    const lid = (name, up) => { const nd = m.node(name, [0, 0, 0.06], head), g = new THREE.SphereGeometry(er + 0.022, 18, 5, 0, TAU, 0, Math.PI / 2); if (!up) g.rotateX(Math.PI);
      m.add(g, toy, { in: nd, tone: DEEP, shade: 1.25, ao: false }); m.add(ring(0, er + 0.018, er + 0.018, 0.014, 0.018, { seg: 4, rings: 20 }), toy, { in: nd, tone: PURPLE, shade: 1.2, ao: false }); };
    lid('lidTop', true); lid('lidLow', false);
    // the happy eye: a fat cream arch painted on the closed lid
    const sm = m.node('smile', [0, 0, 0.06], head), sr = er + 0.026;
    m.add(tube(Array.from({ length: 9 }, (_, i) => { const a = mix(-0.66, 0.66, i / 8), b = 0.44 - 0.74 * (a / 0.66) ** 2; return [Math.sin(a) * Math.cos(b) * sr, Math.sin(b) * sr, Math.cos(a) * Math.cos(b) * sr]; }), (v) => 0.04 * Math.sqrt(1.03 - (2 * v - 1) ** 8), 0.015, { seg: 7, rings: 16, up: V3(0, 0, 1) }), toy, { in: sm, tone: CREAM, shade: 1.25, ao: false });
    const g = m.done(); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Watching (3 enemies near)', opts: { state: 'watch', count: 3 } }, { label: 'All clear (signal on)', opts: { state: 'clear' } }, { label: 'Waiting (no enemies yet)', opts: { state: 'idle' } }],
  hitbox: [
    { type: 'cylinder', size: [0.5, 0.36], pos: [0, 0, 0], note: 'solid drum and beads' },
    { type: 'cylinder', size: [0.26, 0.4], pos: [0, 0.36, 0], note: 'solid neck' },
    { type: 'sphere', size: [0.4], pos: [0, 0.97, 0.04], note: 'solid head' },
  ],
  notes: 'A toy periscope with one huge eye that turns to look for enemies. Each little horned bead on the rail lights up for an enemy nearby. When the enemies are gone the eye shuts in a happy smile and its ring and top lamp light up to show that the signal is on. The whole toy is solid.',
};
