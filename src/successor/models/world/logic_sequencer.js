// SEQUENCER box: a xylophone that plays itself. The mallet slides along its rail and strikes one key after another; the struck key
// and the nose in front of it stay lit until the next strike.
// Nodes: key0.. (sink when struck), mallet (slides in x, turns about X: 0 = touching the key, negative = raised). Sockets: in0 = step, in1 = reset.
// opts: steps (1 to 6 keys shown), step (index, -1 = not started, may be eased while the mallet travels), lift (0 touching to 1 raised), a, b, outColors.
import { Model, sstep, clamp, mix, lathe, tube, ball, rbox } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, paint, TRIM, TOP } from './_logic.js';
import { finish, lit, lamps } from './_logicmore.js';

const BOX = { lid: 0x1cc052, w: 1.8, d: 1.2, inputs: 2, arrow: false, stage: [1.62, 0.78], inColors: [undefined, 0xff5a4a], outColors: Array(6).fill(TRIM) };
const count = (o) => clamp(Math.round(o.steps ?? 4), 1, 6), RAIL = 0.33, BACK = -0.45, KEYZ = -0.02, UP = -0.45;
const lenOf = (i, n) => (n > 1 ? mix(0.68, 0.4, i / (n - 1)) : 0.6), wideOf = (n) => (n > 5 ? 0.215 : n > 4 ? 0.26 : n > 2 ? 0.32 : 0.42);
function state(t, o) {
  const n = count(o);
  if (o.step != null) return { on: Math.round(o.step), x: Math.max(0, o.step), lift: o.lift ?? (o.step < 0 ? 1 : 0.55), a: !!o.a, b: !!o.b, dip: o.step < 0 ? 0 : 1 };
  const beat = 0.9, q = Math.floor(t / beat), f = t - q * beat, i = ((q % n) + n) % n, p = (i + n - 1) % n, hit = 0.42;
  const lift = f < 0.3 ? mix(0.55, 1, sstep(0, 0.3, f)) : f < hit ? 1 - ((f - 0.3) / 0.12) ** 2 : 0.55 * Math.sin(clamp((f - hit) / 0.3) * Math.PI / 2);
  return { on: f < hit ? p : i, x: mix(p, i, sstep(0.05, 0.32, f)), lift, a: f > hit - 0.1 && f < hit + 0.25, b: false, dip: f < hit ? 1 : 1 + 0.9 * Math.exp(-(f - hit) * 12) };
}
export default {
  id: 'logic_sequencer', label: 'Sequencer', family: 'Logic', size: [1.8, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o, outputs: n }), X = B.outs.map((p) => p[0]), wide = wideOf(n);
    m.root.userData.keysX = X;
    // two felt topped runners the keys rest on, closing in towards the short keys
    const x0 = X[0] - wide / 2 - 0.03, x1 = X[n - 1] + wide / 2 + 0.03;
    for (const s of [-1, 1]) m.add(tube([[x0, B.top + 0.035, KEYZ + s * lenOf(0, n) * 0.31], [x1, B.top + 0.035, KEYZ + s * lenOf(n - 1, n) * 0.31]], 0.05, 0.05, { seg: 8, rings: 2, square: 3 }), P, { tone: 0xff5f6e });
    X.forEach((x, i) => {
      const L = lenOf(i, n), k = m.node('key' + i, [x, B.top + 0.08, KEYZ]);
      m.add(rbox(wide, 0.105, L, 0.04, { seg: 1 }), LAMP.off(), { in: k, ao: false });
      for (const s of [-1, 1]) m.add(ball(0.042, 7, 4, 1, 0.8, 1), P, { p: [x, B.top + 0.18, KEYZ + s * L * 0.33], tone: 0xffffff, ao: false });
      m.add(tube([[x, B.top + 0.012, KEYZ + L / 2 - 0.03], [x, B.top + 0.014, 0.3], [x, TOP + 0.006, 0.47], [x, TOP - 0.05, 0.6]], 0.055, 0.032, { seg: 6, rings: 6 }), LAMP.off(), { in: m.root.getObjectByName('out' + i) });
    });
    // the rail on two turned posts
    for (const s of [-1, 1]) m.add(lathe([[0.12, 0], [0.12, 0.04], [0.085, 0.07], [0.06, RAIL + 0.07], [0, RAIL + 0.07]], { seg: 10, fillet: 0.025, steps: 1 }), P, { p: [s * 0.76, TOP, BACK], tone: 0xfff3da, shade: 1.1 });
    for (const s of [-1, 1]) m.add(ball(0.085, 9, 6), P, { p: [s * 0.76, TOP + RAIL + 0.1, BACK], tone: 0xff5f6e });
    m.add(tube([[-0.76, TOP + RAIL, BACK], [0.76, TOP + RAIL, BACK]], 0.042, 0.042, { seg: 8, rings: 1 }), P, { tone: 0xff5f6e });
    const ml = m.node('mallet', [X[0], TOP + RAIL, BACK]), hy = B.top + 0.185 + 0.1 - TOP - RAIL, hz = KEYZ - BACK;
    m.add(rbox(0.18, 0.18, 0.18, 0.055), P, { in: ml, p: [0, -0.09, 0], tone: 0xffc02e, ao: false });
    m.add(tube([[0, 0, 0.05], [0, hy * 0.5 + 0.015, hz * 0.5], [0, hy, hz]], 0.034, 0.034, { seg: 7, rings: 4 }), P, { in: ml, tone: 0xe9a65a, ao: false });
    m.add(ball(0.12, 12, 8, 1, 0.9, 1), P, { in: ml, p: [0, hy, hz], tone: 0xff3d57, ao: false });
    return finish(m);
  },
  animate(g, t, o = {}) {
    const n = count(o), s = state(t, o), X = g.userData.keysX; lamps(g, [s.a, s.b], X.map((_, i) => i === s.on));
    X.forEach((_, i) => { lit(g, 'key' + i, i === s.on); g.getObjectByName('key' + i).position.y = 0.45 + 0.08 - (i === s.on ? 0.012 * s.dip : 0); });
    const i = clamp(Math.floor(s.x), 0, n - 1), j = Math.min(n - 1, i + 1), ml = g.getObjectByName('mallet'); ml.position.x = mix(X[i], X[j], s.x - i); ml.rotation.x = UP * s.lift;
  },
  variants: [
    { label: 'Not started', opts: { step: -1 } }, { label: 'First step, being struck', opts: { step: 0, lift: 0, a: true } }, { label: 'Second step', opts: { step: 1 } }, { label: 'Last step', opts: { step: 3 } },
    { label: 'Two steps', opts: { steps: 2, step: 1 } }, { label: 'Six steps, third on', opts: { steps: 6, step: 2 } },
  ],
  hitbox: (o = {}) => [...logicHitbox({ ...BOX, outputs: count(o), symbol: [1.5, 0.19, 0.72], cz: KEYZ }), { type: 'box', size: [1.72, 0.51, 0.2], pos: [0, TOP, BACK], note: 'mallet rail' }],
  notes: 'A xylophone that plays itself. Each pulse, or each tick of its timer, sends the mallet to the next key. The struck key and the nose in front of it stay lit until the next strike. One key for each step, up to six shown. The red socket is reset. The box, keys and rail are solid; the mallet is not.',
};
