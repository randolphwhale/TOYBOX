import { Model, M, THREE, ball, extrude, lathe, picture, css, tint } from '../worldkit.js';
import { crisp } from './_craft.js';
import { iron } from './_scenery_craft.js';
// Two pillars of cut stone, a deep stone beam across them, and an iron portcullis in three tiers. Opening, the lowest tier lifts and takes the
// others along, up into the beam, so nothing sticks out at the top. The shield says what the gate asks for; the lamps light when it is open.
// Nodes: `tier0` (lowest), `tier1`, `tier2`; `lamps`, in it `dark` and `lit`.
export const NEEDS = { level: '#ffc23a', stat: '#9b6bff', quest: '#4fbf5a', item: '#4d9dff', goal: '#ff8a3d' };
const STONE = 0xc3c1ba, IRON = 0x4a5268, OPEN = 3.2, BEAM = 1.3, TIER = 1.07, HALF = 1.5, X = 1.95;
const hex = (c, d) => new THREE.Color(c ?? d).getHex(), tier = (i) => i * TIER;
export const lift = (g, k) => { const up = k * (OPEN + 0.06); for (let i = 0; i < 3; i++) { const n = g.getObjectByName('tier' + i); if (n) n.position.y = Math.max(tier(i), up); } };
export const lamps = (g, on) => { const a = g.getObjectByName('lit'), b = g.getObjectByName('dark'); if (a) a.visible = on; if (b) b.visible = !on; };
const PALE = '#fffdf2', DARK = '#2b2d3c', inkOn = (c) => { const k = new THREE.Color(c); return 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b > 0.72 ? DARK : PALE; }; // a sign on a pale shield is dark
// numbers are plain sans serif, and a 1 is one straight bar
function number(g, text, S) {
  const h = S * 0.44, two = text.length > 1, w = two ? S * 0.25 : S * 0.32, gap = S * 0.04, wide = (c) => (c === '1' ? h * 0.2 : w), all = [...text].reduce((a, c) => a + wide(c) + gap, -gap); let x = S / 2 - all / 2; const y = S * 0.47;
  g.font = `900 ${Math.round(h * 1.36)}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (const c of text) { if (c === '1') g.fillRect(x, y - h / 2, h * 0.2, h); else { g.save(); g.translate(x + w / 2, y + h / 2); const k = Math.min(1, w / g.measureText(c).width); g.scale(k, 1); g.fillText(c, 0, 0); g.restore(); } x += wide(c) + gap; }
}
const signs = {
  quest(g, S) { g.fillRect(S * 0.44, S * 0.24, S * 0.12, S * 0.3); g.fillRect(S * 0.44, S * 0.6, S * 0.12, S * 0.12); },
  item(g, S) { g.lineWidth = S * 0.085; g.beginPath(); g.arc(S * 0.5, S * 0.33, S * 0.105, 0, 7); g.stroke(); g.fillRect(S * 0.457, S * 0.42, S * 0.086, S * 0.32); g.fillRect(S * 0.5, S * 0.55, S * 0.15, S * 0.07); g.fillRect(S * 0.5, S * 0.67, S * 0.15, S * 0.07); },
  goal(g, S) { g.fillRect(S * 0.36, S * 0.24, S * 0.075, S * 0.5); g.beginPath(); g.moveTo(S * 0.42, S * 0.24); g.lineTo(S * 0.72, S * 0.36); g.lineTo(S * 0.42, S * 0.48); g.fill(); },
};
const face = (need, value, c) => picture(`gate_${need}_${value}_${c}`, 128, 128, (g, S) => { g.fillStyle = css(c); g.fillRect(0, 0, S, S); g.fillStyle = g.strokeStyle = inkOn(c); if (signs[need]) signs[need](g, S); else number(g, String(value), S); });
const shieldPts = (w, h) => [[-w, h * 0.5], [w, h * 0.5], [w, -h * 0.08], [w * 0.62, -h * 0.34], [0, -h * 0.56], [-w * 0.62, -h * 0.34], [-w, -h * 0.08]];
// a cut stone, or a flat iron bar: a square drawn up through a few heights, with a narrow cut edge above and below
const sheer = (w, h, d, b = 0) => { const g = lathe([[0, 0], [1 - b / w * 2, 0], ...(b ? [[1, b], [1, h - b]] : []), [1 - b / w * 2, h], [0, h]], { seg: 4, fillet: 0, cos: 0.9 }).rotateY(Math.PI / 4), k = Math.SQRT1_2; return flat(g.scale(w * k, 1, d * k)); };
const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
const block = (w, h, d) => sheer(w, h, d, 0.045), bar = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
export default {
  id: 'level_gate', old: 'rpg_level_gate', label: 'Level Gate', family: 'Checkpoints, gates and portals', size: [4.9, 5, 1.15],
  palette: [{ key: 'shield', label: 'Shield', design: '#ffc23a' }, { key: 'stone', label: 'Stone', design: '#c3c1ba' }, { key: 'iron', label: 'Bars', design: '#4a5268' }],
  build({ need = 'level', value = 5, open = 0, colors = {} } = {}) {
    const m = new Model(), sc = hex(colors.stone, STONE), st = (k) => M(tint(sc, k), { tex: 'stone', rim: 0.1, glow: 0.05 }), stones = [st(0), st(-0.035), st(0.03)], metal = iron(hex(colors.iron, IRON)), c = hex(colors.shield, NEEDS[need] || NEEDS.level);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = i % 2 ? 0.8 : 0.9; m.add(block(w, 0.8, i % 2 ? 0.86 : 0.96), stones[(i + (s > 0 ? 1 : 0)) % 3], { p: [s * (HALF + w / 2), i * 0.8, 0] }); }
    for (const [i, x, w] of [[0, -1.66, 1.48], [1, 0, 1.84], [2, 1.66, 1.48]]) m.add(block(w, BEAM, 1), stones[i], { p: [x, OPEN, 0] });
    m.add(block(4.9, 0.16, 1.14), stones[0], { p: [0, OPEN + BEAM, 0] });
    m.add(bar(2.98, 0.012, 0.5), M(0x23232d), { p: [0, OPEN - 0.01, 0], ao: false });
    for (let i = 0; i < 3; i++) {
      const n = m.node('tier' + i, [0, tier(i), 0]), z = (1 - i) * 0.12, o = { in: n, ao: false };
      for (let k = 0; k < 5; k++) { const x = -1.2 + k * 0.6, low = i ? 0 : 0.2; m.add(bar(0.12, TIER + 0.05 - low, 0.11), metal, { ...o, p: [x, low, z] }); if (!i) m.add((lathe4(0.1, 0.24)), metal, { ...o, p: [x, 0.02, z] }); }
      m.add(bar(2.98, 0.13, 0.15), metal, { ...o, p: [0, i ? 0.02 : 0.4, z] }); if (i === 2) m.add(bar(2.98, 0.13, 0.15), metal, { ...o, p: [0, TIER - 0.15, z] });
    }
    const flat = extrude(shieldPts(0.5, 1.12), 0.1, { bevel: 0.02, round: 0, steps: 1, bseg: 1 }), rim = extrude(shieldPts(0.6, 1.32), 0.12, { bevel: 0.03, round: 0, steps: 1, bseg: 1 }), art = M(0xffffff, { tex: face(need, value, c), glow: 0.16, rim: 0.1 }), P = flat.attributes.position, U = flat.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 1.24 + 0.5, P.getY(i) / 1.24 + 0.53);
    for (const s of [1, -1]) { const o = { p: [0, OPEN + BEAM / 2 + 0.04, s * 0.53], r: [0, s > 0 ? 0 : Math.PI, 0], ao: false }; m.add(crisp(rim), metal, o); m.add(crisp(flat), art, { ...o, p: [0, o.p[1], s * 0.59] }); }
    const L = m.node('lamps', [0, 0, 0]), lit = m.node('lit', [0, 0, 0], L), dark = m.node('dark', [0, 0, 0], L);
    for (const x of [-X, X]) { const p = [x, OPEN + BEAM + 0.34, 0]; m.add(ball(0.222, 8, 5), M(c, { kind: 'glow' }), { p, in: lit, ao: false, shadow: false }); m.add(ball(0.21, 8, 5), M(0x46566e, { kind: 'gloss', reflect: 0.12 }), { p, in: dark, ao: false }); }
    const g = m.done({ ao: 0.4 }); lift(g, open); lamps(g, open > 0.5); return g;
  },
  animate(g, t, { cycle } = {}) { if (!cycle) return; const u = t % 5, k = u < 1 ? 0 : Math.min(1, (u - 1) / 1.6); lift(g, k * k * (3 - 2 * k)); lamps(g, u >= 1); },
  variants: [
    { label: 'Level 5', opts: {} }, { label: 'Opens', opts: { cycle: true } }, { label: 'Open', opts: { open: 1 } }, { label: 'A stat, 12', opts: { need: 'stat', value: 12 } },
    { label: 'A quest', opts: { need: 'quest' } }, { label: 'Something in the bag', opts: { need: 'item' } }, { label: 'A goal', opts: { need: 'goal' } },
  ],
  hitbox: [
    ...[-X, X].map((x) => ({ type: 'box', size: [0.88, OPEN, 0.94], pos: [x, 0, 0], note: 'pillar' })), { type: 'box', size: [4.84, BEAM + 0.16, 1.02], pos: [0, OPEN, 0], note: 'beam' },
    { type: 'box', size: [3, OPEN, 0.3], pos: [0, 0, 0], note: 'bars, gone once it is open' }, ...[-X, X].map((x) => ({ type: 'cylinder', size: [0.2, 0.36], pos: [x, OPEN + BEAM + 0.16, 0], note: 'lamp' })),
  ],
  blurb: 'A stone gate with an iron portcullis. The shield shows what it asks for: a level, a stat, a quest, something in the bag or a goal.',
  notes: 'Keeps the old one\'s pillars, beam, plaque on both sides, coloured lamps and bars with points. The bars now slide up into the beam in three tiers, where the old ones came out through the top. The plaque is a shield with a number or a sign in place of words.',
};
function lathe4(r, h) { const g = new THREE.ConeGeometry(r, h, 4, 1).toNonIndexed(); g.rotateY(Math.PI / 4).rotateX(Math.PI).translate(0, h / 2, 0); g.computeVertexNormals(); return g; }
