// Ability Shrine: two big stone mittens rise from a moon-white dais and hold up a new ability, exactly the emblem its gate shows.
// Once it is taken the hands clap for Pip over a little coral star.
// Nodes: float (bobs, position.y) > spin (rotation.y); beam (light column); handL, handR (pivot at the wrist, rotation.z); prize (taken).
import { Model, M, C, V3, THREE, TAU, mix, sstep, lathe, extrude, tube, ball, ring, loft, starPts, paint as canvas, tint } from '../worldkit.js';
import { MOON, moonstone, copper, enamel, coralGlow, emblem, emblemColor, EMBLEMS, stud } from './_moonstone.js';

const FLOAT = 1.8, TOP = 0.78;
const fade = () => canvas('shrine-beam', 8, 128, 0, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }, { repeat: false });

function hand(m, node, s, stone, metal) { // drawn as the hand on +x, palm towards the middle; s mirrors it
  const put = (g, mat, o = {}) => m.add(g, mat, { in: node, ...o, p: [(o.p?.[0] ?? 0) * s, o.p?.[1] ?? 0, o.p?.[2] ?? 0], s: [s, 1, 1] }), W = { tone: MOON.white };
  put(loft([[0, 0.17, 0.2], [0.12, 0.155, 0.19], [0.26, 0.16, 0.22]], { seg: 12, rings: 3 }), stone, { p: [0, -0.06, 0], tone: MOON.blue });
  put(ring(0, 0.18, 0.225, 0.06, 0.065, { n: 10, seg: 6, rings: 14 }), metal, { p: [0.01, 0.17, 0] });
  const tip = (r) => (v) => r * Math.sqrt(Math.max(0.03, 1 - Math.max(0, (v - 0.62) / 0.38) ** 2 * 0.97));
  put(tube([[-0.01, 0.16, 0], [0.09, 0.32, 0], [0.25, 0.48, 0], [0.37, 0.66, 0]], (v) => mix(0.19, 0.38, sstep(0, 0.6, v)), (v) => mix(0.14, 0.2, sstep(0, 0.5, v)), { seg: 12, rings: 6, square: 2.4, up: V3(1, 0, 0) }), stone, W);
  for (const [i, z] of [-0.25, 0, 0.25].entries()) { const l = i === 1 ? 0.07 : 0; put(tube([[0.27, 0.5, z], [0.42, 0.7, z * 1.04], [0.47, 0.86 + l, z * 1.08], [0.42, 1.0 + l, z * 1.08]], tip(0.152), undefined, { seg: 8, rings: 7, up: V3(1, 0, 0) }), stone, W); }
  put(tube([[0.14, 0.36, 0.2], [0.13, 0.48, 0.38], [0.08, 0.62, 0.43], [0.04, 0.72, 0.4]], tip(0.145), undefined, { seg: 8, rings: 7 }), stone, W);
}
function build(opts = {}) {
  const id = opts.ability || 'double_jump', c = emblemColor(id), taken = opts.state === 'taken', m = new Model(), stone = moonstone(), metal = copper(), paint = enamel(), glow = coralGlow();
  // dais: a scalloped flower step, a round step, and a drum with a glowing bowl
  const scal = Array.from({ length: 48 }, (_, i) => { const a = i / 48 * TAU, r = 1.08 + 0.1 * Math.abs(Math.sin(a * 4)) ** 0.7; return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
  m.add(extrude(scal, 0.24, { bevel: 0.06, round: 0, bseg: 2 }), stone, { p: [0, 0.12, 0], r: [-Math.PI / 2, 0, 0], tone: MOON.deep });
  m.add(lathe([[0, 0.2], [0.98, 0.2], [0.98, 0.42], [0.8, 0.44], [0.74, 0.5], [0.74, 0.7], [0, 0.7]], { seg: 28, fillet: 0.06, steps: 2 }), stone, { tone: MOON.white });
  m.add(ring(0.71, 0.72, 0.72, 0.09, 0.07, { n: 14, seg: 6, rings: 28 }), metal);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; m.add(stud(0.12, 0.06), i % 2 ? stone : stone, { p: [Math.sin(a) * 0.975, 0.315, Math.cos(a) * 0.975], r: [0, a, 0], tone: i % 2 ? MOON.deep : MOON.coralLight }); }
  m.add(lathe([[0, 0.7], [0.62, 0.7], [0.62, 0.745], [0, 0.745]], { seg: 24, fillet: 0.03, steps: 1 }), stone, { tone: MOON.deep });
  m.add(extrude(starPts(0.4, 0.22, 8).map((q) => [...q, 0.04]), 0.05, { bevel: 0.015, steps: 1, bseg: 1 }), glow, { p: [0, 0.75, 0], r: [-Math.PI / 2, 0, 0], tone: MOON.coral, ao: false, shadow: false });
  for (const [n, s] of [['handL', -1], ['handR', 1]]) hand(m, m.node(n, [s * 0.46, TOP, 0], undefined, [0, s * 0.3, 0]), s, stone, metal);
  const f = m.node('float', [0, FLOAT, 0]), sp = m.node('spin', [0, 0, 0], f); emblem(m, id, { at: sp, R: 0.52 });
  const bm = m.node('beam'); m.add(lathe([[0.42, 0.78], [0.66, 2.75]], { seg: 24 }), M(tint(c, 0.12), { tex: fade(), kind: 'glow', opacity: 0.75, side: THREE.BackSide }), { in: bm, ao: false, shadow: false });
  const uv = m.items[m.items.length - 1].g.attributes; for (let i = 0; i < uv.uv.count; i++) uv.uv.setXY(i, 0.5, (uv.position.getY(i) - 0.78) / 1.97);
  const pr = m.node('prize', [0, 2.0, 0]);
  m.add(extrude(starPts(0.26, 0.15).map((q) => [...q, 0.035]), 0.2, { bevel: 0.08, steps: 2, bseg: 2 }), glow, { in: pr, tone: MOON.coral, ao: false });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, h = i % 2 ? -0.05 : 0.22; m.add(extrude(starPts(0.09, 0.05), 0.06, { bevel: 0.02, round: 0, bseg: 1 }), glow, { in: pr, p: [Math.cos(a) * 0.72, h, Math.sin(a) * 0.72], tone: i % 2 ? c : 0xfff0b0, ao: false }); }
  const g = m.done({ ao: 0.45 }); pose(g, taken ? 1 : 0); return g;
}
// k: 0 full .. 1 taken; clap 0 (hands apart) .. 1 (palms together)
export function pose(group, k, clap = 0.55) {
  const n = (s) => group.getObjectByName(s); n('float').visible = n('beam').visible = k < 0.5; n('prize').visible = k >= 0.5;
  const a = k * mix(0.12, 0.74, clap); n('handL').rotation.z = -a; n('handR').rotation.z = a;
}
export default {
  id: 'mv_ability_shrine', label: 'Ability Shrine', family: 'Pets, quests and exploration', size: [2.4, 2.4, 2.4], build, pose,
  animate(group, t, opts = {}) {
    const n = (s) => group.getObjectByName(s);
    if (opts.state === 'taken') { const u = t % 3.2, c = u < 1.5 ? 0.5 - 0.5 * Math.cos(u / 1.5 * TAU * 3) : 0; pose(group, 1, c); const p = n('prize'); p.rotation.y = t * 0.8; p.position.y = 2.0 + Math.sin(t * 2.2) * 0.05; return; }
    pose(group, 0); n('float').position.y = FLOAT + Math.sin(t * 2.2) * 0.06; n('spin').rotation.y = Math.sin(t * 0.9) * 0.5; n('beam').scale.set(1 + Math.sin(t * 2.2) * 0.04, 1, 1 + Math.sin(t * 2.2) * 0.04);
    for (const [k, s] of [['handL', -1], ['handR', 1]]) n(k).rotation.z = s * Math.sin(t * 2.2 - 0.5) * 0.025;
  },
  variants: [...['double_jump', 'spring', 'dash', 'wall_kick', 'ground_pound', 'swim', 'glide', 'grapple', 'phase', 'shrink', 'reveal'].map((ability) => ({ label: EMBLEMS[ability][0], opts: { ability } })), { label: 'Taken: the hands clap', opts: { state: 'taken' } }],
  hitbox: (opts = {}) => [
    { type: 'cylinder', size: [1.13, 0.24], pos: [0, 0, 0], note: 'step' }, { type: 'cylinder', size: [0.98, 0.2], pos: [0, 0.24, 0], note: 'step' }, { type: 'cylinder', size: [0.8, 0.34], pos: [0, 0.44, 0], note: 'dais' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.36, 1.05, 0.72], pos: [s * 0.55, TOP, 0], rot: [0, 0, -s * (opts.state === 'taken' ? 0.26 : 0.36)], note: 'hand' })),
    ...(opts.state === 'taken' ? [] : [{ type: 'sphere', size: [0.6], pos: [0, FLOAT, 0], sensor: true, note: 'touch to learn the ability' }]),
  ],
  notes: 'Two stone hands hold up a new ability for Pip in a column of light. The floating emblem is exactly the picture shown on every gate that wants this ability. Touch it to learn it. Afterwards the hands clap for Pip around a small coral star. The steps and hands are solid.',
};
