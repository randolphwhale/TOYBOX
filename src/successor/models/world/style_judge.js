// Second round, plain: a bowed judges' desk with three big round score paddles that shoot up.
// Nodes: `arm0..2` (slide up), `card0..2` inside them (one mesh each: swap its material with cardMat(label, colour) when the rank changes).
import { Model, TAU, lathe, rbox, extrude, picture, css, warp, sstep, clamp, mix } from '../worldkit.js';
import { shine, GRAPE, WHITE } from './_plain.js';
import { toy } from './_p_games.js';
const RANK = { D: 0x3f9bf0, C: 0x3fbf45, B: 0xffb51c, A: 0xff7a1c, S: 0xf0349f }, DISC = 0.4, LOW = 1.42, UP = 1.98, X = [-0.9, 0, 0.9], Z = [-0.08, 0.02, -0.08], IDLE = 0xff5c93;
// Paddle paint: the middle of the picture is the white card with its letter, digits or star; the edge is the paddle's own colour.
export function cardMat(label = '?', color = IDLE) {
  const s = String(label), tex = picture(`judge2_${s}_${color}`, 128, 128, (g) => {
    g.fillStyle = css(color); g.fillRect(0, 0, 128, 128); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 48, 0, TAU); g.fill(); g.fillStyle = g.strokeStyle = css(color); g.lineJoin = 'round'; g.lineWidth = 6;
    if (s === '*') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * TAU, r = i % 2 ? 17 : 34; g.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } g.closePath(); g.stroke(); g.fill(); return; }
    g.font = `900 ${s.length > 1 ? 58 : 76}px "Arial Rounded MT Bold", "Nunito", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const b = g.measureText(s), y = 64 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2; g.strokeText(s, 64, y); g.fillText(s, 64, y);
  });
  return shine(0xffffff, { tex, glow: 0.25 });
}
const uvs = (g, fn) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, ...fn(p.getX(i), p.getY(i), p.getZ(i))); return g; };
// Desk shape seen from above: straight at the back, bowed towards the player. Stands on y = 0.
function slab(w, h, back, side, front, bevel) {
  const arc = Array.from({ length: 9 }, (_, i) => { const x = 1 - i / 4; return [x * w / 2, side + (front - side) * (1 - x * x), 0]; });
  return extrude([[-w / 2, back, 0.08], [w / 2, back, 0.08], ...arc].map(([x, z, r]) => [x, -z, r]).reverse(), h, { bevel, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2).translate(0, h / 2, 0);
}
// The picture on both flat sides, the paddle's own colour everywhere else.
function dress(geo) {
  const g = geo.toNonIndexed(), p = g.attributes.position, u = g.attributes.uv, q = DISC * 2;
  for (let i = 0; i < p.count; i += 3) { const z = p.getZ(i), side = Math.abs(z) > 0.06 && Math.abs(z - p.getZ(i + 1)) + Math.abs(z - p.getZ(i + 2)) < 1e-4 ? Math.sign(z) : 0; for (let j = i; j < i + 3; j++) u.setXY(j, side ? 0.5 + side * p.getX(j) / q : 0.03, side ? 0.5 + p.getY(j) / q : 0.03); }
  return g;
}
function build(opts = {}) {
  const m = new Model(), paint = toy(), L = labels(opts);
  m.add(warp(slab(2.6, 0.97, -0.44, 0.2, 0.42, 0.07), (v) => { const k = 0.9 + 0.1 * v.y; v.x *= k; v.z *= k; }, 0.5), paint, { tone: GRAPE, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.7, y) });
  m.add(slab(2.8, 0.17, -0.55, 0.28, 0.55, 0.07), paint, { p: [0, 0.93, 0], tone: WHITE });
  for (let i = 0; i < 3; i++) {
    const a = m.node('arm' + i, [X[i], LOW, Z[i]], m.root, [0, X[i] * 0.2, 0]), c = m.node('card' + i, [0, 0, 0], a), mat = cardMat(...L[i]), o = { in: c, ao: false };
    m.add(dress(lathe([[0, -0.07], [DISC, -0.07], [DISC, 0.07], [0, 0.07]], { seg: 16, fillet: 0.04, steps: 1 }).rotateX(Math.PI / 2)), mat, o);
    m.add(dress(rbox(0.13, 0.95, 0.1, 0.03, { seg: 1 })), mat, { ...o, p: [0, -DISC - 0.9, 0] });
  }
  const g = m.done({ ao: 0.35 }); pose(g, 0, up(opts)); return g;
}
export function pose(g, t, k = 0) {
  for (let i = 0; i < 3; i++) { const a = g.getObjectByName('arm' + i); if (!a) continue; const u = clamp(k * 1.6 - i * 0.3), q = u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-5 * u) * Math.cos(u * 9) * (1 - u); a.position.y = mix(LOW, UP, q); a.rotation.z = Math.sin(t * 2 + i * 1.7) * 0.05 * q; }
}
// opts.rank 'D'..'S' shows that rank on all three; opts.scores ['7', '10', '*'] shows digits or stars. Nothing: paddles down.
const labels = (o) => (o.scores ? o.scores.map((s, i) => [s, [0x3f9bf0, 0xf0349f, 0xff7a1c][i]]) : [0, 1, 2].map(() => [o.rank || '?', RANK[o.rank] || IDLE]));
const up = (o) => (o.scores || o.rank ? 1 : 0);
export default {
  id: 'style_judge', label: 'Style Judge', family: 'Sports and party', size: [2.8, 2.4, 1.15], build, pose,
  animate(g, t, opts = {}) { if (opts.show === 'loop') { const u = t % 5; pose(g, t, u < 0.8 ? 0 : u < 1.8 ? u - 0.8 : u < 4 ? 1 : Math.max(0, 1 - (u - 4) * 2)); } else pose(g, t, up(opts)); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Scores going up', opts: { scores: ['7', '10', '8'], show: 'loop' } }, { label: 'Rank B', opts: { rank: 'B' } }, { label: 'Rank S', opts: { rank: 'S' } }, { label: 'Three stars', opts: { scores: ['*', '*', '*'] } }],
  hitbox: [{ type: 'box', size: [2.7, 1.1, 1], pos: [0, 0, -0.03], note: 'desk; the paddles are soft' }],
  notes: 'A bowed judges\' desk with three big round score paddles. While nothing happens they rest on the desk. When your style rank goes up they shoot up one after another and show the rank letter, a score or a star, and the paddles take the colour of the rank. The desk is solid and the paddles are not.',
};
