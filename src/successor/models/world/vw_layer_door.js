// Layer Door: Pip steps to the row behind or in front. One idea: a pop-up book you walk into. Three card arches stand one behind another,
// and between them three pairs of painted scenery wings run in wooden slots. Shut, the wings make one landscape with real depth; open, they part.
//
// opts.to: 'next' (default) | '1' | '2' | '3' (1 = front row); opts.arrow: 'back' | 'front' (which way it leads from here; the game knows the row);
// opts.state: 'closed' | 'open' | 'cycle' (gallery); opts.locked. In the game the frame stands 0.95 m behind the walking line, as before.
// Nodes: wingA0/1, wingB0/1, wingC0/1 (position.x, 0 = left), arrow (position.y), cord (rotation.z), lock.
import { THREE, Model, M, C, TAU, clamp, sstep, rbox, tube, ball, lathe } from '../worldkit.js';
import { cutCard, paper, gouache, wood, board, lit, pin, pinLegs, string, arcPts, lobes, WHITE, BRASS, WOOD } from './_sidekit.js';

const HALF = Math.PI / 2, IN = 0.8, TOP = 2.52, F = 0.1; // half doorway, its height, floor of the slots
const WINGS = [['A', 0.5, 0.25, 0.32], ['B', 0.24, 0.14, 0.57], ['C', 0, -0.1, 0.8]]; // name, inner edge, z, travel
const BLUE = 0x2b78ff, SKY = 0x8cc6ff, BLUSH = 0xff9d94, CORAL = 0xff5548;

const SP = 2.62; // where the round tops start
const scallop = (w, top, n, amp) => { const o = []; for (let i = 0; i < n * 4; i++) { const u = (i + 0.5) / (n * 4), a = u * Math.PI, f = 1 + amp * Math.sin(u * n * Math.PI - Math.floor(u * n) * Math.PI); o.push([Math.cos(a) * w * f, SP + Math.sin(a) * (top - SP) * f, 0]); } return o; };
const archPts = (w, crown, foot = 0.05) => [[-w - foot, 0, 0.03], [-IN, 0, 0.02], [-IN, TOP, 0.12], [IN, TOP, 0.12], [IN, 0, 0.02], [w + foot, 0, 0.03], [w + foot * 0.7, 0.35, 0.2], [w - 0.02, 0.8, 0.3], [w, SP - 0.1, 0.05], ...crown, [-w, SP - 0.1, 0.05], [-w + 0.02, 0.8, 0.3], [-w - foot * 0.7, 0.35, 0.2]];
const NUM = { 1: [[-0.14, 0.17], [0.02, 0.27], [0.1, 0.27], [0.1, -0.27], [-0.05, -0.27], [-0.05, 0.09], [-0.14, 0.03]], 2: [[-0.18, 0.13], [-0.1, 0.26, 0.1], [0.12, 0.27, 0.1], [0.2, 0.1, 0.1], [0.03, -0.13], [0.2, -0.13], [0.2, -0.27], [-0.2, -0.27], [-0.2, -0.15], [0.03, 0.08, 0.05], [0.02, 0.14, 0.03], [-0.05, 0.13, 0.03], [-0.07, 0.07]], 3: [[-0.18, 0.27], [0.18, 0.27], [0.18, 0.15], [0.07, 0.05, 0.02], [0.2, -0.05, 0.08], [0.17, -0.26, 0.12], [-0.12, -0.28, 0.1], [-0.2, -0.14], [-0.08, -0.1], [-0.04, -0.15, 0.03], [0.04, -0.13, 0.03], [0.04, -0.06, 0.03], [-0.08, -0.02], [-0.08, 0.08], [0.0, 0.14], [-0.18, 0.14]] };

function wing(m, node, s, name, x, w) { // drawn for the right-hand side (s = 1), then mirrored. x = inner edge, w = width
  const card = gouache(), y0 = F - 0.03, y1 = TOP + 0.08, side = (pts, o) => pts.map(([a, b, r]) => [a * s, b, r]), put = (g, p) => m.add(g, card, { in: node, p, shade: lit(1.3, 1.75) });
  const pine = []; for (let i = 0; i < 5; i++) { const y = y0 + 0.02 + i * 0.5; pine.push([x + 0.2, y, 0.015], [x + (i % 2 ? 0.03 : 0), y - 0.01 + 0.1, 0.04]); } pine.push([x + 0.2, y1, 0]);
  const edge = name === 'C' ? [[x, y1, 0], [x, y0, 0]] : name === 'B' ? [[x + 0.2, y0, 0], ...pine.slice(1)].reverse() : [...lobes(x + 0.14, y0, y1, 4, -0.15, 3, 5), [x + 0.14, y1, 0]].reverse();
  const tone = { A: 0x36b84a, B: 0x9be35c, C: 0xaee8ff }[name], outline = [...edge, [x + w, y0, 0], [x + w, y1, 0]];
  put(cutCard(side(outline), { T: 0.07, rim: name === 'C' ? 0.022 : 0.036, tone, backTone: { A: 0x36b84a, B: 0x9be35c, C: 0xaee8ff }[name], round: 0 }), [0, 0, 0]);
  if (name === 'C') put(cutCard(side([[0.012, y0, 0], [0.42, y0, 0], [0.42, 0.98, 0], [0.2, 1.12, 0], [0.012, 1.18, 0]]), { T: 0.03, rim: 0, tone: 0x4cc05a, backTone: 0x4cc05a, round: 0 }), [0, 0, -0.05]);
  if (name === 'A') { for (const [a, b, r] of [[0.68, 2.2, 0.09], [0.76, 1.55, 0.08], [0.7, 0.95, 0.09], [0.76, 0.42, 0.07]]) put(paper(side(arcPts(a, b, r, r * 0.85, 0, TAU * 0.9, 7)), 0x55c65a), [0, 0, 0.045]); }
  if (name === 'B') for (const [a, b] of [[0.44, 2.05], [0.43, 1.3], [0.45, 0.6]]) put(paper(side([[a - 0.08, b], [a, b - 0.09], [a + 0.08, b], [a, b + 0.09]].map((p) => [...p, 0.04])), 0xa8e876), [0, 0, 0.045]);
  if (name === 'C') { // half a sun over a hill with half a path running away
    put(cutCard(side([[0.012, 1.45, 0], ...arcPts(0, 1.72, 0.27, 0.27, -HALF + 0.05, HALF - 0.05, 8)]), { T: 0.05, rim: 0.02, tone: 0xffd23c, round: 0 }), [0, 0, 0.045]);
    put(cutCard(side([[0.012, y0 + 0.01, 0], [x + w - 0.01, y0 + 0.01, 0], [x + w - 0.01, 0.92, 0], [0.24, 1.09, 0], [0.12, 1.16, 0], [0.012, 1.18, 0]]), { T: 0.05, rim: 0.024, tone: 0x4cc05a, round: 0 }), [0, 0, 0.045]);
    put(paper(side([[0.012, y0 + 0.03, 0], [0.31, y0 + 0.03, 0], [0.2, 0.48, 0.1], [0.05, 1.08, 0], [0.012, 1.1, 0]]), 0xffe9b4), [0, 0, 0.082]);
    pin(m, node, M(BRASS, { kind: 'metal' }), 0.11 * s, 1.33, 0.035, 0.07, 0.5 * s);
  }
}
function build(opts = {}) {
  const m = new Model(), card = gouache(), brass = M(BRASS, { kind: 'metal' }), to = String(opts.to ?? 'next'), way = opts.arrow || (to === '1' ? 'front' : 'back'), num = NUM[to] ? to : null, locked = !!opts.locked;
  // three arches, each a little bigger than the one in front, so every white edge shows
  const lune = [[-0.72, 2.7, 0.06], [0.72, 2.7, 0.06], ...arcPts(0, 2.72, 0.72, 0.4, 0.08, Math.PI - 0.08, 12)], Y = F * 0.5;
  m.add(cutCard(archPts(1.08, arcPts(0, SP, 1.12, 0.62, 0, Math.PI, 16)), { T: 0.1, rim: 0.034, tone: BLUE, holes: [lune] }), card, { p: [0, Y, 0.34] });
  m.add(cutCard(archPts(1.12, scallop(1.15, 3.34, 9, 0.06)), { T: 0.08, rim: 0.034, tone: SKY }), card, { shade: 1.2, p: [0, Y, 0.02] });
  m.add(cutCard(archPts(1.17, scallop(1.18, 3.42, 7, 0.13)), { T: 0.08, rim: 0.034, tone: BLUSH, backTone: BLUSH }), card, { shade: lit(1.2, 1.75), p: [0, Y, -0.32] });
  // wooden sill with a slot for every pair of wings, and spacer blocks that hold the arches apart
  m.add(board(2.5, F, 0.86, 0.035), wood());
  for (const [, , z] of WINGS) m.add(new THREE.BoxGeometry(2.3, 0.012, 0.085).translate(0, 0.006, 0), card, { p: [0, F - 0.006, z], tone: 0x9a5f34, ao: false });
  for (const s of [-1, 1]) for (const y of [2.62, 0.02]) m.add(rbox(0.24, 0.16, 0.58, 0.03, { seg: 1 }), wood(), { tone: 0xffdcc0, p: [s * 1.0, F * 0.5 + y, 0.0] });
  // fan light: the ground running away in strips, and one fat arrow on it, wide at the near end
  m.add(paper([[-0.85, 2.6, 0], [0.85, 2.6, 0], ...arcPts(0, 2.7, 0.83, 0.47, 0, Math.PI, 10)], 0xfff1c4, { back: 0xe9c48c }), card, { shade: 1.25, p: [0, F * 0.5, 0.265] });
  const ar = m.node('arrow', [num ? -0.27 : 0, 2.94 + F * 0.5, 0.435]), k = num ? 1.0 : 1.2, A = way === 'back' ? [[-0.2, -0.27], [0.2, -0.27], [0.135, 0.0], [0.33, 0.0], [0, 0.29], [-0.33, 0.0], [-0.135, 0.0]] : [[-0.1, 0.27], [0.1, 0.27], [0.18, 0.01], [0.42, 0.01], [0, -0.31], [-0.42, 0.01], [-0.18, 0.01]].reverse();
  m.add(cutCard(A.map(([x, y]) => [x * k, y * k, 0.03]), { T: 0.09, rim: 0.032, tone: locked ? 0xb9b3c6 : CORAL }), card, { in: ar });
  if (num) m.add(cutCard(NUM[num].map(([x, y, r]) => [x * 1.02, y * 1.02, r ?? 0.02]), { T: 0.08, rim: 0.0, edge: BLUE, tone: BLUE }), card, { p: [0.36, 2.9 + F * 0.5, 0.42] });
  // wings
  for (const [n, x, z, go] of WINGS) for (const s of [-1, 1]) { const node = m.node('wing' + n + (s < 0 ? 0 : 1), [0, 0, z]); wing(m, node, s, n, x, n === 'C' ? 0.46 : 0.43); }
  // split pins through all three arches; their legs are bent open on the back
  for (const s of [-1, 1]) for (const [y, a] of [[2.62, 0.7], [1.55, -0.4], [0.5, 0.5]]) { pin(m, null, brass, s * 0.94, y + 0.05, 0.39, 0.085, a * s); pinLegs(m, null, brass, s * 0.98, y + 0.05, -0.36, 0.15, a * s); }
  // the stage hand's cord
  const cord = m.node('cord', [1.0, 2.5, 0.42]); string(m, cord, [0, 0.0, 0], [0, -0.75, 0], 0.017); m.add(ball(0.06, 8, 6, 1, 1.15, 1), card, { tone: 0xe0964e, in: cord, p: [0, -0.8, 0] }); m.add(lathe([[0.02, 0], [0.065, -0.03], [0.05, -0.17], [0, -0.17]].reverse(), { seg: 8, fillet: 0.015, steps: 1 }), card, { in: cord, p: [0, -0.84, 0], tone: CORAL });
  if (locked) { const L = m.node('lock', [0, 1.33, 0.44]);
    for (const [x, y] of [[-0.98, 0.85], [0.98, 0.85], [-0.98, -0.85], [0.98, -0.85]]) string(m, L, [x, y, 0], [0, 0, -0.01], 0.024, CORAL);
    for (const [x, y] of [[-0.98, 0.85], [0.98, 0.85], [-0.98, -0.85], [0.98, -0.85]]) pin(m, L, brass, x, y, -0.05, 0.075, x * y);
    m.add(tube([[-0.17, 0.1, 0], [-0.17, 0.3, 0], [0, 0.45, 0], [0.17, 0.3, 0], [0.17, 0.1, 0]], 0.05, 0.05, { seg: 7, rings: 10 }), brass, { in: L, p: [0, 0, 0.03] });
    m.add(cutCard([[-0.3, -0.35, 0.12], [0.3, -0.35, 0.12], [0.33, 0.17, 0.12], [-0.33, 0.17, 0.12]], { T: 0.13, rim: 0.04, tone: CORAL }), card, { in: L, p: [0, 0, 0.04] });
    m.add(paper([[-0.08, -0.22, 0.02], [0.08, -0.22, 0.02], [0.045, -0.06, 0], ...arcPts(0, 0.0, 0.085, 0.085, -0.7, Math.PI + 0.7, 8), [-0.045, -0.06, 0]], C.navy), card, { in: L, p: [0, -0.02, 0.115] }); }
  return m.done({ ao: 0.4 });
}
const box = (size, pos, note) => ({ type: 'box', size, pos, ...(note ? { note } : {}) });
export default {
  id: 'vw_layer_door', label: 'Layer Door', family: 'Side view kit', size: [2.4, 3.4, 0.8], recess: 0.95,
  build,
  animate(group, t, opts = {}) {
    const g = (n) => group.getObjectByName(n), q = t % 5, open = opts.state === 'open' ? 1 : opts.state === 'cycle' ? sstep(0.6, 1.5, q) - sstep(3.1, 4, q) : 0; // cycle
    const ar = g('arrow'); if (!ar) return; ar.userData.y ??= ar.position.y; if (!opts.locked) ar.position.y = ar.userData.y + 0.025 * Math.sin(t * TAU / 1.25);
    const peek = open || opts.locked ? 0 : 0.03 * (0.5 - 0.5 * Math.cos(t * TAU / 2.5)); // shut, the picture breathes: there is something behind it
    WINGS.forEach(([n, , , go], i) => { const e = opts.state === 'cycle' ? clamp(open * 1.5 - (2 - i) * 0.25) : open, k = e * e * (3 - 2 * e); for (const s of [0, 1]) g('wing' + n + s).position.x = (s ? 1 : -1) * (go * k + peek * (i / 2)); });
    g('cord').rotation.z = 0.05 * Math.sin(t * TAU / 2.5 + 1) * (opts.state === 'cycle' ? 2 : 1);
  },
  variants: [
    { label: 'Shut, leads to the row behind', opts: {} },
    { label: 'Leads to the row in front', opts: { arrow: 'front' } },
    { label: 'Opening and closing', opts: { state: 'cycle' } },
    { label: 'Open', opts: { state: 'open' } },
    { label: 'Always leads to row 2', opts: { to: '2' } },
    { label: 'Always leads to row 1, the front', opts: { to: '1' } },
    { label: 'Always leads to row 3', opts: { to: '3' } },
    { label: 'Locked by a rule', opts: { locked: true } },
  ],
  hitbox: (opts = {}) => { const shut = opts.state !== 'open' && opts.state !== 'cycle'; return [box([0.42, 3.4, 0.8], [-1.0, 0, 0], 'post'), box([0.42, 3.4, 0.8], [1.0, 0, 0], 'post'), box([1.6, 0.86, 0.8], [0, 2.56, 0], 'fan light'), box([2.4, 0.1, 0.84], [0, 0, 0], 'sill'), ...(shut ? [box([1.6, 2.46, 0.4], [0, 0.1, 0.05], 'the wings, while shut')] : [])]; },
  notes: 'A pop-up book you walk into. Three card arches stand one behind another, and three pairs of painted wings between them make one little landscape. When Pip uses the door the wings slide apart in their wooden slots, the back pair first. The red arrow in the fan light points up for the row behind and down for the row in front, and a number appears when the door always leads to one row. Locked, it is tied up with string and a card padlock. The frame is solid, and the wings are solid only while shut.',
};
