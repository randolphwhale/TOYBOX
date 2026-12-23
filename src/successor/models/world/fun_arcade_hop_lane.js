import { Model, smooth, THREE, TAU, M, extrude, rbox, lathe, ball, tube, picture } from '../worldkit.js';
// Second round, plain: a plump arcade machine, purple sides round a yellow body, a zebra crossing on the lit sign.
// Names the game looks up: screen (a mesh), marquee, stick, btns > btn0, btn1, arcade-panel (the two sides, one mesh; prize paint goes there).
import { toy } from './_p_games.js';
import { shine, GRAPE, RED, YELLOW } from './_plain.js';
const GREEN = 0x3fd07a, TILT = -0.22, DECK = 0.3, SW = 0.96, SH = 0.82;
// side view [z, y]
const SIDE = [[-0.53, 0, 0.12], [0.42, 0, 0.12], [0.42, 0.72, 0.2], [0.55, 0.86, 0.1], [0.53, 1.02, 0.1], [0.2, 1.16, 0.25], [0.12, 1.75, 0.2], [0.34, 1.98, 0.12], [0.3, 2.3, 0.2], [-0.4, 2.3, 0.3]];
const BODY = [[-0.47, 0.05, 0.08], [0.34, 0.05, 0.08], [0.34, 0.76, 0.1], [0.46, 0.86, 0.06], [0.45, 0.93, 0.05], [0.06, 1.05, 0.1], [-0.13, 1.92, 0.05], [-0.13, 2.16, 0.1], [-0.42, 2.16, 0.24]];
const prof = (p) => p.map(([z, y, r]) => [-z, y, r]).reverse(); // turned so that +Z is the front
const demo = () => picture('hoplane2', 192, 164, (g, w, h) => { // grass, a road with two cars, a river with a log, and the hopper
  const R = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); }, H = h / 5; ['#7ade5e', '#46b8f2', '#7ade5e', '#6a74a8', '#7ade5e'].forEach((c, i) => R(c, 0, i * H, w, H + 1));
  R('#ff4f5e', 22, 3 * H + 6, 42, 21); R('#ffd23f', 126, 3 * H + 6, 42, 21); R('#e0984a', 60, H + 7, 80, 19); R('#ffffff', 84, 2 * H + 5, 24, 23); R('#ff8a1c', 92, 2 * H + 1, 8, 9);
});
export default {
  id: 'fun_arcade_hop_lane', label: 'Arcade: Hop Lane', family: 'Cards, arcade, stealth and crafting', size: [1.3, 2.3, 1.1],
  build(opts = {}) {
    const m = new Model(), body = shine(YELLOW, { glow: 0.3 }), sides = m.node('sides'), Q = Math.PI / 2;
    for (const s of [-1, 1]) m.add(smooth(extrude(prof(SIDE), 0.17, { bevel: 0.055, steps: 2, bseg: 1 }), 0.8), shine(GRAPE), { in: sides, p: [s * 0.565, 0, 0], r: [0, Q, 0] });
    m.add(extrude(prof(BODY), 1.02, { bevel: 0, steps: 1 }), body, { r: [0, Q, 0] });
    const mq = m.node('marquee', [0, 1.96, -0.02]);
    m.add(rbox(1.0, 0.3, 0.34, 0.06, { seg: 1 }), shine(GREEN, { glow: 0.35 }), { in: mq, p: [0, 0, 0.12], ao: false });
    for (let i = -2; i <= 2; i++) m.add(new THREE.PlaneGeometry(0.1, 0.22), M(0xffffff, { kind: 'glow' }), { in: mq, p: [i * 0.18, 0.15, 0.295], ao: false });
    const D = [0, 0.985, 0.25], stick = m.node('stick', [-0.26, D[1], D[2]], null, [DECK, 0, 0]);
    m.add(lathe([[0.04, -0.03], [0.04, 0.17]], { seg: 6, fillet: 0 }), toy(), { in: stick, ao: false }); m.add(ball(0.1, 10, 7), toy(), { tone: RED, in: stick, p: [0, 0.22, 0], ao: false });
    const btns = m.node('btns', D, null, [DECK, 0, 0]); [0.1, 0.32].forEach((x, i) => m.add(lathe([[0.085, -0.03], [0.085, 0.04], [0, 0.06]], { seg: 10, fillet: 0.03, steps: 1 }), shine(RED), { in: m.node('btn' + i, [x, 0, 0], btns), ao: false }));
    const g = m.done({ ao: 0.4 });
    const pn = g.getObjectByName('sides'), pm = pn.children.find((c) => c.isMesh); pm.name = 'arcade-panel'; g.add(pm); g.remove(pn);
    const pl = new THREE.PlaneGeometry(SW, SH); pl.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
    const scr = new THREE.Mesh(pl, M(0xffffff, { kind: 'glow', tex: demo() })); scr.name = 'screen'; scr.position.set(0, 1.47, -0.01); scr.rotation.x = TILT; g.add(scr);
    return g;
  },
  animate(g, t, { playing } = {}) {
    const N = (n) => g.getObjectByName(n), a = playing ? 1 : 0; N('stick').rotation.set(DECK + a * Math.sin(t * TAU) * 0.3, 0, a * Math.sin(t * Math.PI + 1) * 0.35);
    N('marquee').scale.setScalar(1 + (playing ? 0.03 : 0.012) * Math.sin(t * TAU * (playing ? 2 : 0.5)));
    N('btn0').position.y = a && (t * 2) % 1 < 0.3 ? -0.03 : 0; N('btn1').position.y = a && (t * 1.5 + 0.5) % 1 < 0.25 ? -0.03 : 0;
  },
  variants: [{ label: 'Waiting for a player', opts: {} }, { label: 'Being played', opts: { playing: true } }],
  hitbox: [{ type: 'box', size: [1.3, 0.8, 0.95], pos: [0, 0, -0.055], note: 'base' }, { type: 'box', size: [1.3, 0.28, 1.08], pos: [0, 0.8, 0.01], note: 'controls' }, { type: 'box', size: [1.3, 1.22, 0.75], pos: [0, 1.08, -0.15], note: 'screen and sign' }],
  notes: 'A plump arcade machine with bowed purple sides, a yellow body and one big screen. The lit sign carries a zebra crossing, because the game is about crossing the road. While somebody plays, the stick and the two buttons move.',
};
