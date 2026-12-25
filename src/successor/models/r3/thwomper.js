import { THREE, Model, M, V3, TAU, extrude, clamp, mix, sstep } from '../worldkit.js';
import { hull, cut, block, plane, trim } from './_hazards_thwomper.js';
// Crusher Block: a plain cube of lavender stone with cut corners, held by two flat iron bands, and a grumpy face.
// The face is the one rich thing: brows, lids, pupils and mouth move.
const HOVER = 1.7, CYCLE = 6, STONE = 0xbfaee4, IRON = 0x4a4f66, INK = 0x231d33, WHITE = 0xfffaf0;
const EYE = [0.37, 1.35, 1.06], ER = [0.27, 0.32, 0.1]; // eye centre (x mirrored) and half sizes
const BROW = [0.74, 1.74, 1.12];                         // where each brow turns, at its outer end
const S = 1.1, B = 1.2;                                 // half widths of the stone and of the bands

function build({ state } = {}) {
  const m = new Model(), body = m.node('body'), skin = m.node('skin', [0, 0, 0], body), stone = M(STONE, { rim: 0.1 }), X = M(0xffffff, { kind: 'gloss', rim: 0, reflect: 0.03 });
  const flat = (k, x, y, z) => [x, y], solid = (faces, mat, o = {}) => m.add(hull(faces, flat, o.light, o.skip), mat, { in: body, ao: false, ...o });
  // the stone: one tone, a little deeper towards the foot, its cut edges a little paler
  solid(cut(block(0.2, 2.4, [S, S]), 0.07, { rough: 0.8, chip: 0.08, seed: 9 }), stone, { in: skin, light: (k, x, y) => (k === 'edge' ? 1.14 : 1) * mix(0.86, 1.04, y / 2.4), skip: ['bottom'] });
  // two flat iron bands with cut corners and one bolt on each corner; the lower one is a solid plate with four studs under it
  const metal = (k) => (k === 'edge' ? 1.35 : 1), CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const bolt = trim(new THREE.CylinderGeometry(0.055, 0.08, 0.05, 6, 1).rotateX(Math.PI / 2), (x, y, z) => z < -0.9);
  for (const [y0, y1] of [[0.12, 0.42], [1.94, 2.2]]) {
    solid([...cut(block(y0, y1, [B, B]), 0.03), ...CORNERS.map(([x, z]) => plane([x, 0, z], [x * (B - 0.1), 0, z * (B - 0.1)], 'corner'))], X, { tone: IRON, light: metal });
    for (const [x, z] of CORNERS) m.add(bolt, X, { in: body, ao: false, p: [x * (B - 0.085), (y0 + y1) / 2, z * (B - 0.085)], r: [0, Math.atan2(x, z), 0], tone: 0x9298b4 });
  }
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) solid(block(0, 0.13, [0.14, 0.14], [0.27, 0.27]), X, { p: [x, 0, z], tone: 0x9298b4, light: () => 1.7, skip: ['top'] });

  // mouth: a dark frown with five plain teeth. It hangs from its top edge, so stretching it bares the teeth
  const jaw = m.node('jaw', [0, 0.96, S], body), arc = (x) => -0.13 * (x / 0.6) ** 2, slab = (x0, x1, y0, y1, z, d, n, tone, shadow = false) => { const xs = Array.from({ length: n + 1 }, (_, i) => mix(x0, x1, i / n)); m.add(trim(extrude([...xs.map((x) => [x, arc(x) + y0]), ...xs.reverse().map((x) => [x, arc(x) + y1])].map(([x, y]) => [x, y, 0]), d, { bevel: 0, round: 0 }), (x, y, z) => z < -0.9), X, { in: jaw, ao: false, shadow, p: [0, 0, z], tone, shade: 1.2 }); };
  slab(-0.585, 0.585, -0.38, 0, 0, 0.06, 6, INK);
  for (let i = 0; i < 5; i++) slab(-0.55 + i * 0.22 + 0.01, -0.55 + (i + 1) * 0.22 - 0.01, -0.335, -0.045, 0.02, 0.08, 1, WHITE);

  // eyes: flattened balls. The rig is squashed front to back, so lids and pupils simply roll round the ball
  const rig = m.node('eyes', [0, EYE[1], EYE[2]], body); rig.scale.set(1, 1, ER[2] / ER[1]);
  const pupils = m.node('pupils', [0, 0, 0], rig), lids = m.node('lids', [0, 0, 0], rig), sx = ER[0] / ER[1];
  for (const s of [-1, 1]) {
    m.add(new THREE.SphereGeometry(ER[1], 16, 3, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), X, { in: body, ao: false, p: [s * EYE[0], EYE[1], EYE[2]], s: [sx, 1, ER[2] / ER[1]], tone: WHITE, shade: 1.2 });
    const disc = (r, w, h, ox, oy, tone) => { const g = new THREE.CircleGeometry(1, w > 0.1 ? 16 : 9), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i) * w + ox, p.getY(i) * h + oy, 0); v.z = Math.sqrt(Math.max(0, ER[1] ** 2 - v.x ** 2 - v.y ** 2)); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); } m.add(g, X, { in: pupils, ao: false, shadow: false, p: [s * EYE[0], 0, 0], s: [sx, 1, 1], tone, shade: 1.3 }); };
    disc(ER[1] + 0.025, 0.135, 0.175, -s * 0.05, 0, INK); disc(ER[1] + 0.035, 0.045, 0.055, -s * 0.05 - 0.04, 0.065, 0xffffff);
    m.add(new THREE.SphereGeometry(ER[1] + 0.06, 20, 5, 0, TAU, 0, Math.PI / 2), stone, { in: lids, ao: false, shadow: false, p: [s * EYE[0], 0, 0], s: [sx, 1, 1], shade: (x, y) => (y < 0.02 ? 0.8 : 1) });
    const brow = m.node(s < 0 ? 'browL' : 'browR', [s * BROW[0], BROW[1], BROW[2]], body);
    solid(cut(block(-0.08, 0.1, [0.32, 0.075]), 0.025), X, { in: brow, p: [-s * 0.27, 0, 0], tone: INK, light: (k) => (k === 'edge' ? 2 : 1), skip: ['back'] });
  }
  const g = m.done({ ao: 0 }); setMood(g, state === 'angry' ? 'fury' : 'sulk'); return g;
}

// ------------------------------------------------------------ moods. lid: 0 open .. 1 shut; brow: turn of the inner end (minus = down); lift: brow height; jaw: 0 shut .. 1 teeth bared; look: [side, up]
export const MOODS = {
  sulk: { lid: 0.2, brow: -0.36, lift: -0.02, jaw: 0.4, look: [0, -0.14] }, alarm: { lid: -0.2, brow: 0.3, lift: 0.07, jaw: 0.45, look: [0, 0.02] }, fury: { lid: -0.2, brow: -0.4, lift: 0.0, jaw: 1, look: [0, -0.22] },
  hit: { lid: 1, brow: -0.3, lift: -0.07, jaw: 0, look: [0, -0.1] }, dazed: { lid: 0.57, brow: 0.1, lift: 0.0, jaw: 0.3, look: [0, -0.22] }, grumble: { lid: 0.5, brow: -0.16, lift: -0.02, jaw: 0.35, look: [0.05, 0.05] },
};
const blend = (a, b, k) => ({ lid: mix(a.lid, b.lid, k), brow: mix(a.brow, b.brow, k), lift: mix(a.lift, b.lift, k), jaw: mix(a.jaw, b.jaw, k), look: [mix(a.look[0], b.look[0], k), mix(a.look[1], b.look[1], k)] });
export function setMood(g, mood) {
  const q = typeof mood === 'string' ? MOODS[mood] : mood, n = (k) => g.getObjectByName(k);
  n('lids').rotation.x = mix(-1.05, 1.05, q.lid); n('pupils').rotation.x = -q.look[1] * 1.6; n('pupils').position.x = q.look[0] * 0.35 /* more would push a pupil out through its lid */; n('jaw').scale.y = mix(0.4, 1, q.jaw);
  for (const [k, s] of [['browL', -1], ['browR', 1]]) { const b = n(k); b.rotation.z = -s * q.brow; b.position.y = BROW[1] + q.lift; }
}
export function setWarning(g, on) { setMood(g, on ? 'fury' : 'sulk'); }

export default {
  id: 'thwomper', label: 'Crusher Block', family: 'Hazards', size: [2.4, 2.4, 2.4], build, setWarning, setMood,
  // No state: the whole act (sulk, notice, wind up, slam, rest, grumble back up). With a state: that moment.
  animate(g, t, { state } = {}) {
    const b = g.getObjectByName('body'), c = t % CYCLE; b.position.set(0, 0, 0); b.scale.set(1, 1, 1); b.rotation.set(0, 0, 0);
    const squash = (k) => b.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6);
    const sulk = (u) => { const blink = sstep(0.0, 0.08, u % 3 - 2.2) * (1 - sstep(0.12, 0.24, u % 3 - 2.2)); setMood(g, { ...MOODS.sulk, lid: mix(0.2 + 0.04 * Math.sin(u * 1.3), 1, blink), look: [0.045 * Math.sin(u * 0.9), -0.14] }); };
    const land = (k) => { squash(k < 0.06 ? 0.13 : 0.13 * Math.exp(-(k - 0.06) * 9) * Math.cos((k - 0.06) * 21)); b.position.y = -0.05 * (1 - sstep(1.1, 1.4, k)); b.rotation.z = 0.018 * Math.exp(-k * 4) * Math.sin(k * 26);
      const m = k < 0.42 ? { ...MOODS.hit, lift: -0.07 - 0.05 * Math.exp(-k * 9) * Math.cos(k * 24) } : blend(MOODS.hit, MOODS.dazed, sstep(0.42, 0.7, k)); m.look = [0.05 * Math.sin((k - 0.6) * 5) * sstep(0.6, 0.8, k), -0.22]; setMood(g, m); };
    if (state === 'angry') { b.position.x = Math.sin(t * 50) * 0.03; b.rotation.z = Math.sin(t * 43) * 0.008; setMood(g, 'fury'); return; }
    if (state === 'idle') { b.position.y = Math.sin(t * 2) * 0.05 + 0.05; b.rotation.z = Math.sin(t * 1) * 0.012; sulk(t); return; }
    if (state === 'stunned') { land(t % 1.5); return; }
    if (c < 2.2) { b.position.y = HOVER + Math.sin(c / 2.2 * TAU) * 0.05; b.rotation.z = Math.sin(c / 2.2 * TAU) * 0.012; sulk(c); }
    else if (c < 2.38) { const k = (c - 2.2) / 0.18; b.position.y = HOVER + 0.1 * Math.sin(k * Math.PI / 2); squash(-0.05 * Math.sin(k * Math.PI)); setMood(g, blend(MOODS.sulk, MOODS.alarm, sstep(0, 0.5, k))); }
    else if (c < 2.75) { const k = (c - 2.38) / 0.37; b.position.set(Math.sin(c * 80) * 0.045 * sstep(0, 0.4, k), HOVER + 0.1 + 0.2 * sstep(0, 0.8, k), 0); squash(0.05 * sstep(0.2, 1, k)); setMood(g, blend(MOODS.alarm, MOODS.fury, sstep(0, 0.35, k))); }
    else if (c < 2.97) { const k = (c - 2.75) / 0.22; b.position.y = mix(HOVER + 0.3, -0.05, k * k); squash(-0.07 * k); setMood(g, 'fury'); }
    else if (c < 4.3) land(c - 2.97);
    else { // heaves itself loose, then climbs in four short pulls like a tired crane, and settles
      const k = (c - 4.3) / 1.7, h = clamp((k - 0.1) / 0.8), n = h * 4, i = Math.floor(n), f = n - i, pull = (i + sstep(0, 0.75, f)) / 4;
      b.position.y = k < 0.1 ? 0 : HOVER * pull; squash(k < 0.1 ? 0.05 * Math.sin(k / 0.1 * Math.PI) : -0.025 * Math.sin(Math.min(1, f / 0.75) * Math.PI) * (h < 1 ? 1 : 0)); b.rotation.z = h < 1 ? Math.sin(n * Math.PI) * 0.022 * (1 - h * 0.6) : 0;
      const grr = { ...MOODS.grumble, jaw: 0.3 + 0.22 * Math.sin(c * 17) }; setMood(g, k < 0.12 ? blend(MOODS.dazed, grr, k / 0.12) : k > 0.85 ? blend(grr, MOODS.sulk, sstep(0.85, 1, k)) : grr);
    }
  },
  variants: [{ label: 'Waiting', opts: { state: 'idle' } }, { label: 'About to drop', opts: { state: 'angry' } }, { label: 'Whole act', opts: {} }],
  palette: [{ key: 'stone', label: 'Stone', design: '#bfaee4', shades: [] }, { key: 'iron', label: 'Iron', design: '#4a4f66', shades: [] }],
  hitbox: [{ type: 'box', size: [2.4, 2.4, 2.4], note: 'whole block: solid, stand on the flat top; the studded sole crushes what is under it. The face stands no further out than the iron bands' }],
  blurb: 'A big grumpy block of stone with an iron band at top and bottom. It hangs in the air with a scowl, shakes when it notices you, and slams down.',
  notes: 'A plain lavender stone cube with cut corners and two flat iron bands. All the character is in the face: round eyes, thick black brows and a mouth of white teeth. It scowls while it waits, opens its eyes wide when it notices you, bares its teeth, slams down with its eyes clenched, then grumbles back up in short pulls. Underneath is a dark sole with four studs, so you can see it coming from below. The top is flat to stand on.',
};
