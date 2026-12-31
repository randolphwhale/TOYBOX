import { Model, M, THREE, TAU, lathe, picture } from '../worldkit.js';
// A stone foot, one sturdy post with two bare pointed boards that show two ways, and a big lantern on top. The lantern is the one idea:
// dark until Lad has found the place, lit from then on. The boards have no writing, because the name is on the map.
// Nodes: `lantern` (stands on the post), in it `dark` and `lit`: exactly one of the two is shown.
import { wood, iron } from './_scenery_craft.js';
import { sawn, timber } from './wooden_signpost.js';
const PAINT = 0xc98542, TIMBER = 0x7a4a2c, STONE = 0xa9a69c, LIGHT = 0xffc93c, DARK = 0x46566e, TOP = 1.96, THICK = 0.13;
const hex = (c, d) => new THREE.Color(c ?? d).getHex();
const FINGERS = [[1.58, 0.3, 1], [1.13, 0.34, -1]]; // height of the middle, how far it turns towards the viewer, right or left
const finger = (s) => { const h = 0.165, P = [[-0.3, -h], [0.66, -h], [0.88, 0], [0.66, h], [-0.27, h]]; return s > 0 ? P : P.map(([x, y]) => [-x, y]).reverse(); };
const halo = () => picture('waypost_halo', 64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [t, a] of [[0, 0.55], [0.4, 0.24], [0.75, 0.05], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = q; g.fillRect(0, 0, w, w); });
const GLASS = [[0, 0.07], [0.165, 0.07], [0.235, 0.43], [0, 0.43]], six = { seg: 6, fillet: 0, cos: 0.9 };
export default {
  id: 'waypost', old: 'rpg_signpost', label: 'Waypost', family: 'Signs and shops', size: [1.65, 2.75, 0.85],
  palette: [{ key: 'light', label: 'Light', design: '#ffc93c' }, { key: 'paint', label: 'Boards', design: '#c98542' }, { key: 'timber', label: 'Post', design: '#7a4a2c' }, { key: 'stone', label: 'Stone', design: '#a9a69c' }],
  build({ state = 'dark', colors = {} } = {}) {
    const m = new Model(), light = hex(colors.light, LIGHT), metal = iron(0x3d4660), boards = wood(hex(colors.paint, PAINT), { grain: 0.3, edge: 0.6 });
    m.add(lathe([[0, 0], [0.4, 0], [0.37, 0.17], [0.27, 0.27], [0, 0.27]], { seg: 8, fillet: 0, cos: 0.9 }), M(hex(colors.stone, STONE), { rim: 0.1 }), { r: [0, TAU / 16, 0] });
    m.add(timber([[0.24, 0.13, 0.13, 0.025], [0.8, 0.105, 0.105, 0.02], [TOP, 0.095, 0.095, 0.02]]), wood(hex(colors.timber, TIMBER), { grain: 0.38, edge: 0.6 }), {});
    FINGERS.forEach(([y, turn, s], i) => { const a = -turn * s; m.add(sawn(finger(s), THICK, { col: [0, 2][i], off: i * 0.37, span: 0.9 }), boards, { p: [Math.sin(a) * 0.15, y, Math.cos(a) * 0.15], r: [0, a, 0] }); });
    const L = m.node('lantern', [0, TOP, 0]), on = m.node('lit', [0, 0, 0], L), off = m.node('dark', [0, 0, 0], L), o = { in: L, ao: false };
    m.add(lathe([[0, -0.03], [0.13, -0.03], [0.21, 0.05], [0.21, 0.1], [0, 0.1]], six), metal, o);
    m.add(lathe(GLASS, six), M(DARK, { kind: 'gloss', reflect: 0.2, glow: 0.05 }), { ...o, in: off });
    m.add(lathe(GLASS.map(([r, y]) => [r && r + 0.012, y < 0.2 ? y - 0.015 : y + 0.015]), six), M(light, { kind: 'glow' }), { ...o, in: on, shadow: false, shade: (x, y) => 1.25 - Math.abs(y - 0.2) * 1.1 });
    m.add(lathe([[0, 0.41], [0.31, 0.41], [0.31, 0.47], [0.09, 0.66], [0.09, 0.74], [0, 0.78]], six), metal, o);
    const g = m.done({ ao: 0.45 }), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: light, transparent: true, depthWrite: false, opacity: 0.6 }));
    h.name = 'halo'; h.position.set(0, 0.26, 0); h.scale.setScalar(1.7); g.getObjectByName('lit').add(h);
    g.getObjectByName('lit').visible = state === 'lit'; g.getObjectByName('dark').visible = state !== 'lit'; return g;
  },
  // found: seconds since it was found. The lantern hops once and settles
  animate(g, t, { found = 9 } = {}) {
    const L = g.getObjectByName('lantern'), h = g.getObjectByName('halo'), k = Math.exp(-4 * found) * Math.sin(Math.min(found, 2) * 14);
    if (L) { L.scale.set(1 - k * 0.18, 1 + k * 0.3, 1 - k * 0.18); } if (h) h.scale.setScalar(1.7 + Math.sin(t * 1.6) * 0.08 + Math.exp(-3 * found) * 1.4);
  },
  variants: [{ label: 'Found', opts: { state: 'lit' } }, { label: 'Not found yet', opts: { state: 'dark' } }],
  hitbox: [
    { type: 'cylinder', size: [0.38, 0.25], pos: [0, 0, 0], note: 'stone foot' }, { type: 'cylinder', size: [0.13, 1.8], pos: [0, 0.2, 0], note: 'post' },
    { type: 'cylinder', size: [0.24, 0.6], pos: [0, 1.95, 0], note: 'lantern' },
    ...FINGERS.flatMap(([y, turn, s]) => [-0.1, 0.28, 0.65].map((u) => ({ type: 'box', size: [0.4, 0.33, 0.22], pos: [s * (Math.cos(turn) * u - Math.sin(turn) * 0.15), y - 0.165, Math.cos(turn) * 0.15 + Math.sin(turn) * u], note: 'board, stand on it' }))),
  ],
  blurb: 'A post on a stone foot with two pointed boards and a big lantern on top. The lantern lights up when Lad finds it.',
  notes: 'Keeps everything the old one had: the stone foot, the wooden post, two boards that point different ways and a lantern that lights once Lad has been there. Its light is warm instead of pale blue, because a blue lantern vanishes against the sky; the maker can pick any colour. The lantern moved from a hook on the side to the top of the post and grew, because it says whether he can travel here. No writing: the name shows on the map.',
};
