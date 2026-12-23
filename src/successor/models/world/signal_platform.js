import { Model, THREE, M, lathe, mix } from '../worldkit.js';
// Second round, plain: it listens for a signal. Purple rim with scooped corners, a round lamp in each, a broadcast sign in the deck.
import { shine, GRAPE, WHITE } from './_plain.js';
import { dims, scoop, body, deck, emblem, signSize, small, under } from './_p_platforms.js';
const CHANNEL = 0xff4d6d;
const lampMat = ({ on, color = CHANNEL }) => (on ? M(color, { kind: 'gloss', emissive: color, glow: 0.7, reflect: 0.04 }) : shine(new THREE.Color(color).lerp(new THREE.Color(0x9a8fb8), 0.5).getHex()));
const wave = (r, t, a, n = 5) => { const o = [], p = (R, i) => { const q = mix(-a, a, i / n); o.push([Math.cos(q) * R, Math.sin(q) * R]); }; for (let i = 0; i <= n; i++) p(r + t, i); for (let i = n; i >= 0; i--) p(r - t, i); return o; };
export function pose(g, opts, t) { // on: the waves run outwards, one after the other
  const f = Math.floor((((t % 1.5) + 1.5) % 1.5) / 0.5); for (let i = 0; i < 2; i++) g.getObjectByName('wave' + i).visible = !opts.on || f > i;
  g.getObjectByName('lamps').children[0].material = g.userData.lamp;
}
export default {
  id: 'signal_platform', label: 'Signal Platform', family: 'Contraptions', size: [3, 0.5, 3],
  build(opts = {}) {
    const [w, d] = dims(opts), corner = scoop(0.44 * small(w, d), 3), m = new Model(), k = signSize(w, d), lamp = lampMat(opts), L = m.node('lamps');
    m.add(body(w, d, corner), shine(GRAPE), { shade: under }); m.add(deck(w, d, corner), shine(0xe6d8ff));
    const q = small(w, d), bulb = lathe([[0, 0.03], [0.17, 0.09], [0.26, 0.28], [0.2, 0.47], [0, 0.56]], { seg: 8, fillet: 0, cos: -1 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(bulb, lamp, { in: L, p: [x * (w / 2 - 0.26 * q), 0, z * (d / 2 - 0.26 * q)], s: [q, 1, q], ao: false });
    m.add(emblem(Array.from({ length: 12 }, (_, i) => [Math.cos(i / 6 * Math.PI) * 0.24 * k, Math.sin(i / 6 * Math.PI) * 0.24 * k])), lamp, { in: L, ao: false });
    [0.5, 0.86].forEach((r, i) => { const n = m.node('wave' + i), g = emblem(wave(r * k, 0.1 * k, 0.75)); for (const a of [0, Math.PI]) m.add(g, shine(GRAPE), { in: n, r: [0, a, 0], ao: false, shadow: false }); });
    const g = m.done({ ground: false, ao: 0.35 }); g.userData.lamp = lamp; pose(g, opts, 1.2); return g;
  },
  animate(g, t, opts = {}) { pose(g, opts, t); },
  variants: [{ label: 'Signal off', opts: {} }, { label: 'Signal on', opts: { on: true } }, { label: 'Another channel, on', opts: { on: true, color: 0x2fb4ff } }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5], on: true } }, { label: 'Big 6 x 4 m', opts: { size: [6, 0.5, 4], on: true } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, 0.5, d], note: 'solid, stand on it' }]; },
  notes: 'A purple platform that waits for a signal: one round lamp in each corner and a broadcast sign in the deck. When the signal comes, the lamps light up in the colour of its channel and the waves run outwards.',
};
