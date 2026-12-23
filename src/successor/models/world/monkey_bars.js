import { Model } from '../worldkit.js';
// Second round, plain: two big blue hoops, one each side, joined by yellow rungs.
import { shine, YELLOW } from './_plain.js';
import { bar, archPath, rung, num } from './_p_climb.js';
const HALF = 0.55, R = 0.11, UP = 0.06; // the rails' middle runs 6 cm above the grip line
const dims = (o = {}) => ({ L: num(o.length ?? o.size?.[2], 6, 1, 64), Hb: num(o.barHeight, 3.2, 2, 16), posts: o.posts !== false });
export default {
  id: 'monkey_bars', label: 'Monkey Bars', family: 'Climbing', size: [1, 3.4, 6],
  build(opts = {}) {
    const { L, Hb, posts } = dims(opts), m = new Model(), E = L / 2 + 0.05;
    const g = bar(posts ? archPath(E, Hb + UP, 0.32, { splay: 0.09 }) : [[-E, Hb + UP], [E, Hb + UP]], R, undefined, { domes: [!posts, !posts] }).rotateY(Math.PI / 2);
    for (const s of [-1, 1]) m.add(g, shine(0x3f7df0), { p: [s * HALF, 0, 0] });
    const n = Math.max(2, Math.round(L / 0.4)), r = rung(HALF, 0.058); for (let i = 0; i <= n; i++) m.add(r, shine(YELLOW), { p: [0, Hb, -L / 2 + i * L / n] }); // the game's own places
    return m.done({ ao: L > 16 ? 0 : 0.3, ground: posts });
  },
  animate() {},
  variants: [{ label: 'Normal', opts: {} }, { label: 'Short', opts: { length: 2, barHeight: 2.6 } }, { label: 'Long and high', opts: { length: 12, barHeight: 4.5 } }, { label: 'No posts', opts: { posts: false } }],
  hitbox: (opts = {}) => { const { L, Hb, posts } = dims(opts); return [
    { type: 'box', size: [1.1, 2.55, L], pos: [0, Hb - 2.3, 0], sensor: true, climb: 'bars', grip: 0.25, note: 'grab the bars and swing along' },
    { type: 'box', size: [1.32, 0.22, L + 0.1], pos: [0, Hb + UP - R, 0], oneWay: true, note: 'walk along the top; one way, so you can still jump up from below' },
    ...(posts ? [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ type: 'box', size: [0.24, Hb, 0.26], pos: [x * HALF, 0, z * (L / 2 + 0.06)], note: 'post' }))) : [])]; },
  notes: 'Two big blue hoops joined by fat yellow rungs. The hand height and the places of the rungs are the old ones. Any length works: the hoops grow longer and more rungs appear. The posts are solid, and you can jump up through the bars and walk on top.',
};
