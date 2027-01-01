// The Fence: white or bare pickets, a black garden fence, red bricks or chain link, drawn along any line. As a carpet it lies on the land: over a hill, right
// round a planetoid. The legacy one, a stretch of 2 m, is `fence` in land.js. The model is successor/models/pieces/garden_fence.js; its line is
// worked out in terrain/laid.js, and editor/tools/fence.js draws it.
import model, { buildFence, DESIGN, fenceBodies, LOOKS } from '../successor/models/pieces/garden_fence.js';
import { box } from '../collision/shapes.js';
import { pickedColour, shadeOf } from '../gfx/paletteShades.js';
import { homeOf } from '../terrain/roads.js';
import { laidAlone, lineProps, slabBetween, solidOf } from '../terrain/laid.js';

const PLAIN = [[-1, 0, 0], [1, 0, 0]], scaleOf = (part) => [0, 1, 2].map((k) => Math.abs(part?.scale?.[k]) || 1);
const lookOf = (part) => (LOOKS.includes(part?.props?.look) ? part.props.look : 'picket'), withLine = (part) => (part?.props?.pts?.length > 1 ? part : { ...part, props: { ...part?.props, pts: PLAIN } });
export const heightOf = (part) => Math.min(60, Math.max(0.5, (+part?.props?.height || 1) * scaleOf(part)[1]));
const optionsOf = (part) => { const picked = part?.props?.$look?.palette || {}, colors = {}; for (const { key } of model.palette) if (picked[key]) colors[key] = pickedColour(picked[key]); if (picked.paint) colors.stone = shadeOf(DESIGN.stone, DESIGN.paint, picked.paint); return { look: lookOf(part), wood: part?.props?.wood === 'bare' ? 'bare' : 'painted', height: heightOf(part), colors }; };

// Upright and level along an axis: a plain box, which is quicker and exact. Everything else is a body of its own shape
function solid([a, b, o], home) {
  const pts = [a, b].flatMap((q) => [-1, 1].map((k) => home(q.p.map((v, i) => v + q.l[i] * k * o.thick / 2), q.u))), ps = pts.map((q) => q[0]), ys = ps.map((p) => p[1]);
  if (pts.every(([, n]) => n[1] > 0.99999) && Math.max(...ys) - Math.min(...ys) < 1e-3) { const lo = [0, 2].map((k) => Math.min(...ps.map((p) => p[k]))), hi = [0, 2].map((k) => Math.max(...ps.map((p) => p[k]))), corner = ps.every((p) => [0, 2].every((k, i) => Math.min(Math.abs(p[k] - lo[i]), Math.abs(p[k] - hi[i])) < 1e-3));
    if (corner) { const y = (k) => home(a.p.map((v, i) => v + a.u[i] * k), a.u)[0][1]; return box(hi[0] - lo[0], y(o.high) - y(o.low), hi[1] - lo[1], [(lo[0] + hi[0]) / 2, y(o.low), (lo[1] + hi[1]) / 2]); } }
  return solidOf(slabBetween(a, b, o), home);
}
const solids = (part, laid, home) => fenceBodies(laid, { look: lookOf(part), height: heightOf(part) }).map((b) => solid(b, home));
const ownHome = (part) => homeOf([0, 0, 0], 0, scaleOf(part)), alone = (part) => laidAlone(withLine(part));
// the outline follows the line itself, so that it grows evenly; posts and caps stand out from it by a hand
function bounds(part) {
  const l = alone(part), h = heightOf(part) + 0.12, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const q of l.fine) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], q.p[k]); b[k] = Math.max(b[k], q.p[k] + (k === 1 ? h : 0)); }
  const thin = [0, 2].filter((k) => b[k] - a[k] < 0.3); for (const k of thin) { const m = (a[k] + b[k]) / 2; a[k] = m - 0.15; b[k] = m + 0.15; } return [a, b, scaleOf(part), thin];
}

export const gardenFence = {
  id: 'garden_fence', category: 'land', inside: { when: ['hit'] }, label: 'Fence', scaleMode: 'xz', hideWash: true, size: [2, 1.12, 0.3],
  description: 'White pickets, a black garden fence, red bricks or chain link, along any line. It can lie on the land: over a hill, or right round a planetoid. Draw it with the Fence tool.',
  tags: ['fence', 'picket', 'wall', 'garden', 'iron', 'brick', 'barrier', 'border', 'railing', 'chain link', 'wire', 'mesh'],
  props: {
    ...lineProps(PLAIN, 'free'), look: { type: 'select', hidden: true, options: [...LOOKS], default: 'picket' }, wood: { type: 'select', hidden: true, options: ['painted', 'bare'], default: 'painted' },
    height: { type: 'number', label: 'Fence height', default: 1, min: 0.5, max: 4, hard: [0.5, 60], step: 0.1, unit: 'm', tip: 'How high it stands over the ground' },
  },
  measures: (part) => { const thin = bounds(part)[3]; return { y: 'height', x: thin.includes(0) ? false : null, z: thin.includes(2) ? false : null }; },
  appearanceOptions: [{ key: 'look', label: 'Kind', options: [['picket', 'Pickets'], ['iron', 'Garden'], ['brick', 'Bricks'], ['link', 'Chain link']] }, { key: 'wood', label: 'Pickets', options: [['painted', 'Painted'], ['bare', 'Bare wood']], tip: 'Only on pickets' }],
  palette: model.palette,
  sizeFor: (part) => { const [a, b, s] = bounds(part); return [0, 1, 2].map((k) => +((b[k] - a[k]) / s[k]).toFixed(3)); },
  baseFor: (part) => { const [a, b, s] = bounds(part); return [(a[0] + b[0]) / 2 / s[0], a[1] / s[1], (a[2] + b[2]) / 2 / s[2]]; },
  buildMesh: (part) => buildFence(alone(part), { ...optionsOf(part), home: ownHome(part) }),
  colliders: (part) => (part?.props?.lay === 'carpet' ? [] : solids(part, alone(part), ownHome(part))),
  drawn: { mesh: (part, laid, { home }) => buildFence(laid, { ...optionsOf(part), home }), solids: (part, laid, { home }) => solids(part, laid, home) },
};
export default [gardenFence];
