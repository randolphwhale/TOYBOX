// Signal Platform: it listens. Scooped corners with lamps, marquee lights round the waist, a broadcast sign in the deck, and a petal dish underneath.
import { Model, THREE, mats, M, TAU, lathe, ball, spread, extrude, tube, heartPts, smooth, metreUV, mix } from '../worldkit.js';
import { TOP, PANEL, FLOOR, BELLY, dims, CORNER, sweep, onSides, tile, seams, machines, inlay, emblem, each, enamel, lift, bellyBand, signSize } from './_platforms.js';

const PURPLE = 0xa065f5, LILAC = 0xf0e4ff, DEEP = 0x7d49d8, CREAM = 0xfff3d8, corner = CORNER.scoop(0.29, 0.07, 2, 4), CHANNEL = 0xff4d6d;
const lampMat = (opts, on) => { const c = opts.color ?? CHANNEL; return on ? M(new THREE.Color(c).multiplyScalar(0.3).getHex(), { kind: 'gloss', emissive: c, glow: 0.95, reflect: 0.05, rim: 0.5 }) : M(new THREE.Color(c).lerp(new THREE.Color(0x8d80b0), 0.55).getHex(), { kind: 'gloss', reflect: 0.16 }); };
const waveOn = (opts) => { const c = new THREE.Color(opts.color ?? CHANNEL).lerp(new THREE.Color(0xffffff), 0.3); return M(c.clone().multiplyScalar(0.35).getHex(), { kind: 'gloss', emissive: c.getHex(), glow: 0.9, reflect: 0.03 }); };
const waveOff = M(0x9c78e6, { kind: 'gloss', reflect: 0.03 });
// One sound wave of the broadcast sign: a fat arc with round ends, opening to +X. Outline as seen from above.
const wavePts = (r, t, a, n = 7) => { const o = []; for (let i = 0; i <= n; i++) { const q = mix(-a, a, i / n); o.push([Math.cos(q) * (r + t), Math.sin(q) * (r + t), 0]); } for (const e of [0.6, -0.6]) o.push([Math.cos(a) * (r + t * e) - Math.sin(a) * t * 0.8, Math.sin(a) * (r + t * e) + Math.cos(a) * t * 0.8, 0]); for (let i = n; i >= 0; i--) { const q = mix(-a, a, i / n); o.push([Math.cos(q) * (r - t), Math.sin(q) * (r - t), 0]); } for (const e of [-0.6, 0.6]) o.push([Math.cos(a) * (r + t * e) - Math.sin(a) * t * 0.8, -Math.sin(a) * (r + t * e) - Math.cos(a) * t * 0.8, 0]); return o; };
// Dish: eight petals, hollow, open to the ground. y = 0 is where it hangs.
function dish(s) {
  const seg = 32, P = [[0.2, 0.02], [0.52, -0.05], [0.76, -0.2], [0.88, -0.4], [0.84, -0.42], [0.7, -0.24], [0.46, -0.12], [0.02, -0.09]], pos = [], col = [], out = new THREE.Color(PURPLE), inn = new THREE.Color(CREAM);
  const at = (i, j) => { const a = i / seg * TAU, [r, y] = P[j], u = Math.max(0, (r - 0.4) / 0.48), c = Math.abs(Math.cos(a * 4)), k = r * (1 - 0.13 * u * (1 - Math.sqrt(c)) * 1.4) * s; return [Math.sin(a) * k, (y + 0.05 * u * (1 - c)) * s, Math.cos(a) * k]; };
  for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < seg; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); pos.push(...a, ...c, ...b, ...a, ...d, ...c); for (let q = 0; q < 6; q++) col.push(...(j < 3 ? out : inn).toArray()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return smooth(g, 0.3);
}

export default {
  id: 'signal_platform', label: 'Signal Platform', family: 'Contraptions', size: [3, 0.5, 3],
  build(opts = {}) {
    const [w, d] = dims(opts), m = new Model(), paint = enamel(), brass = mats.gold(), lampM = lampMat(opts, false);
    const E = (g, tone, o = {}) => m.add(g, paint, { tone, shade: lift, ...o }), L = m.node('lamps'), lamp = (g, o = {}) => m.add(g, lampM, { ...o, in: L, ao: false });
    // body: rounded shell pinched round the waist, with a row of little lamps
    E(sweep(w, d, corner, [[0.6, BELLY], [0.36, BELLY], [0.14, -0.035], [0.05, 0.005], [0.02, 0.055], [0.03, 0.105], [0.075, 0.135]], { cap: true }), DEEP);
    E(sweep(w, d, corner, [[0.075, 0.125], [0.075, 0.285]]), CREAM);
    E(sweep(w, d, corner, [[0.08, 0.275], [0.025, 0.285], [0.005, 0.315], [0, 0.415], [0.018, 0.465], [0.055, 0.493], [0.1, TOP], [0.235, TOP], [0.255, 0.485], [0.26, 0.44]]), PURPLE);
    E(bellyBand(w, d, corner, 0.42), LILAC, { ao: false });
    const bead = new THREE.SphereGeometry(0.074, 8, 2, 0, TAU, 0, Math.PI / 2); bead.rotateX(Math.PI / 2); onSides(w, d, { pitch: w + d > 9 ? 0.62 : 0.42, end: 0.42, out: -0.062, y: 0.205 }, (p, r) => lamp(bead, { p, r }));
    // corner lamps in brass cups
    const cup = lathe([[0, -0.02], [0.07, -0.01], [0.13, 0.055], [0.18, 0.18], [0.187, 0.24], [0.17, 0.262], [0.1, 0.26]], { seg: 12, fillet: 0, cos: 0.2 }), bulb = lathe([[0.13, 0.25], [0.163, 0.33], [0.158, 0.41], [0.125, 0.48], [0.07, 0.53], [0, 0.546]], { seg: 12, fillet: 0, cos: -1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (w / 2 - 0.125), z = sz * (d / 2 - 0.125); m.add(cup, brass, { p: [x, 0, z], ao: false }); lamp(bulb, { p: [x, 0, z] }); }
    // deck
    const iw = w - 0.5, id = d - 0.5; E(seams(w, d, 0.23), 0xa884e0, { p: [0, FLOOR, 0], ao: false });
    for (const a of spread(iw, 0.84)) for (const b of spread(id, 0.84)) E(tile(a.p - 0.028, b.p - 0.028, { b: 0.04 }), LILAC, { p: [a.x, PANEL, b.x], ao: false });
    // broadcast sign: a dot and three waves to each side; the waves light up one after the other
    const k = signSize(w, d, 0.5, 1.95);
    E(inlay(0, 0.92 * k, 0.008, 40), 0x6c3fd0, { p: [0, PANEL, 0], ao: false }); lamp(inlay(0, 0.17 * k, 0.02, 20), { p: [0, PANEL, 0] });
    [0.34, 0.54, 0.74].forEach((r, i) => { const g = emblem(wavePts(r * k, 0.058 * k, 0.82 - i * 0.04), 0.012, { round: 0, b: 0.01 }), n = m.node('wave' + i, [0, PANEL + 0.006, 0]); for (const a of [0, Math.PI]) { m.add(g, waveOff, { in: n, r: [0, a, 0], ao: false }); } });
    // the dish underneath, with its bulb on a stalk, three brass feelers and a heart
    const { at, k: q } = machines(w, d), s = Math.max(0.55, q), D = dish(s);
    for (const { x, z, i } of at) {
      m.add(lathe([[0.16, -0.12], [0.2, -0.06], [0.33, -0.04], [0.33, 0.02]].map(([r, y]) => [r * s, y]), { seg: 16, fillet: 0.025, steps: 1 }), brass, { p: [x, BELLY, z], ao: false });
      lamp(ball(0.25 * s, 14, 9, 1, 1.1, 1), { p: [x, BELLY - 0.08 - 0.42 * s, z] });
      const n = m.node('dish' + i, [x, BELLY - 0.07, z]); m.add(D, paint, { in: n, ao: false, shade: lift });
      m.add(lathe([[0.17, -0.27], [0.2, -0.2], [0.13, -0.14], [0.13, -0.06]].map(([r, y]) => [r * s, y * s]), { seg: 14, fillet: 0.02, steps: 1 }), brass, { in: n, ao: false });
      const tip = [0.0, -0.8 * s, 0]; m.add(tube([[0, -0.6 * s, 0], tip], 0.035, 0.035, { seg: 6, rings: 1, caps: false }), brass, { in: n, ao: false });
      m.add(extrude(heartPts(0.27 * Math.max(0.8, s), 16), 0.12, { bevel: 0.04, round: 0, bseg: 1 }), brass, { in: n, p: [0, -0.86 * s, 0], ao: false });
    }
    const g = m.done({ ground: false, ao: 0.45 }); pose(g, opts, 0); return g;
  },
  animate(g, t, opts = {}) { pose(g, opts, t); },
  variants: [{ label: 'Signal off', opts: {} }, { label: 'Signal on', opts: { on: true } }, { label: 'Another channel, on', opts: { on: true, color: 0x2fb4ff } }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5], on: true } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2], on: true } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6], on: true } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts), { at, k } = machines(w, d), s = Math.max(0.55, k); return [{ type: 'box', size: [w, TOP, d], note: 'solid, stand on it' }, ...at.map(({ x, z }) => ({ type: 'cylinder', size: [0.84 * s, 0.12 + 0.75 * s], pos: [x, -0.24 - 0.75 * s, z], note: 'dish and bulb' }))]; },
  notes: 'A platform that listens: lamps in its scooped corners, a row of little lights round its waist, a broadcast sign set flat in the deck, and a petal dish with a big bulb hanging underneath. When its signal arrives every lamp comes on in the colour of its channel, the waves in the deck light up one after the other and the dish turns. Deck and dish are solid; a bigger platform gets more lights and more dishes at the same size, and the antenna ends in a small heart.',
};
export function pose(g, opts, t) {
  const on = !!opts.on, mat = lampMat(opts, on), f = Math.floor((((t % 1.8) + 1.8) % 1.8) / 0.45);
  g.getObjectByName('lamps').children[0].material = mat; for (let i = 0; i < 3; i++) g.getObjectByName('wave' + i).children[0].material = on && f > i ? waveOn(opts) : waveOff;
  each(g, 'dish', (o) => { o.rotation.y = on ? t * 1.2 : Math.sin(t * 0.8) * 0.12; });
}
