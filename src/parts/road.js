// The Road: tarmac, an unpaved path or a rainbow road along any path. Freely through the air, or as a carpet over the land.
// Its shape is worked out in terrain/road.js, drawn by gfx/roadMesh.js and gfx/roadLook.js; terrain/roads.js lays all roads of a level together
// (junctions, carpets), and editor/tools/road.js draws them.
//   pts [[x, y, z]] the points, in metres of the piece: the road's top runs through them. closed: it comes round to where it began
//   nodes [{ w, change: 'taper' | 'abrupt', taper, bank }] beside pts. w: how wide the stretch is that begins there (none: `width`)
import { LEAST, MOST, START, layRoads, lineOf } from '../terrain/road.js';
import { roadMesh, solidsOf } from '../gfx/roadMesh.js';
import { homeOf, looksOf } from '../terrain/roads.js';
import { DESIGN } from '../gfx/roadLook.js';

const scaleOf = (part) => [0, 1, 2].map((k) => Math.abs(part?.scale?.[k]) || 1), num = (label, d, soft, hard, step, unit, tip) => ({ type: 'number', label, default: d, min: soft[0], max: soft[1], hard, step, unit, tip });
const kept = new Map(); // the last few, by what they are made from: the editor asks for the model, the hitbox and the size of one road in turn
export function roadAlone(part) {
  const p = part?.props || {}, scale = scaleOf(part), id = JSON.stringify([p.pts, p.closed, p.width, p.nodes, p.autoBank, p.thick, p.look, p.ends, scale]); let l = kept.get(id); if (!l) { l = lineOf({ ...p, lay: 'free' }, { scale }); layRoads([l]); kept.set(id, l); if (kept.size > 24) kept.delete(kept.keys().next().value); } return l;
}
// its outline alone needs no junctions: quick enough to be asked for all through a drag
const sizes = new Map(), plain = (part) => { const p = part?.props || {}, scale = scaleOf(part), id = JSON.stringify([p.pts, p.closed, p.width, p.nodes, p.autoBank, p.thick, p.ends, scale]); let l = sizes.get(id); if (!l) { l = lineOf({ ...p, lay: 'free' }, { scale }); sizes.set(id, l); if (sizes.size > 64) sizes.delete(sizes.keys().next().value); } return l; };
export const road = {
  id: 'land_road', category: 'land', label: 'Road', description: 'Tarmac, an unpaved path or a rainbow road along any path. Lay it over the land, or let it run freely through the air. Draw it with the Road tool.',
  size: [15, 0.5, 32], scaleMode: 'xz', fitScale: true, kartTrack: true, hideWash: true, tags: ['road', 'track', 'path', 'race', 'rainbow', 'tarmac', 'street', 'kart', 'terrain'],
  props: {
    pts: { type: 'points', hidden: true, default: START }, nodes: { type: 'nodes', hidden: true, default: [] }, closed: { type: 'bool', hidden: true, default: false },
    look: { type: 'select', hidden: true, options: ['tarmac', 'path', 'rainbow'], default: 'tarmac' },
    lay: { type: 'select', label: 'Lies', options: [{ value: 'free', label: 'Free in the air' }, { value: 'carpet', label: 'On the land' }], default: 'free', tip: 'On the land: it follows the land under it, up and down, and fits itself again when the land changes. Free: it runs through its points, wherever they are.' },
    width: num('Width', 10, [2, 24], [LEAST, MOST], 0.5, 'm', 'How wide it is. Single stretches can have a width of their own (Road tool).'),
    thick: num('Thickness', 0.5, [0.2, 3], [0.2, 16], 0.1, 'm', 'How thick a road in the air is'),
    autoBank: num('Lean into bends', 0, [0, 100], [0, 100], 5, '%', 'Bends of a road in the air lean inwards by themselves, like a race track'),
    kerbs: { type: 'select', hidden: true, options: ['bends', 'all', 'none'], default: 'bends' },
    ends: { type: 'select', label: 'Ends', options: [{ value: 'flat', label: 'Straight' }, { value: 'round', label: 'Rounded' }], default: 'flat', tip: 'How the road stops where nothing follows: straight across, or in a rounded tip. An end that runs into another road joins it either way' },
    rails: { type: 'bool', label: 'Barriers', default: false, tip: 'Along both sides of a road in the air. They leave junctions open' },
  },
  measures: { also: ['width', 'thick'] },
  appearanceOptions: [{ key: 'look', label: 'Look', options: [['tarmac', 'Tarmac'], ['path', 'Unpaved path'], ['rainbow', 'Rainbow road']] }, { key: 'kerbs', label: 'Kerbs', options: [['bends', 'In bends'], ['all', 'Everywhere'], ['none', 'None']], tip: 'Only on tarmac' }],
  palette: [{ key: 'road', label: 'Surface', design: (p) => DESIGN[p?.props?.look === 'path' ? 'path' : 'tarmac'] }, { key: 'lines', label: 'Lines and rim', design: () => DESIGN.lines }, { key: 'kerb', label: 'Kerbs', design: () => DESIGN.kerb }],
  sizeFor: (part) => { const [a, b] = bounds(part), s = scaleOf(part); return [0, 1, 2].map((k) => Math.max(0.1, +((b[k] - a[k]) / s[k]).toFixed(3))); },
  baseFor: (part) => { const [a, b] = bounds(part), s = scaleOf(part); return [(a[0] + b[0]) / 2 / s[0], a[1] / s[1], (a[2] + b[2]) / 2 / s[2]]; },
  buildMesh: (part, kit) => { const g = kit.group(), m = roadMesh(roadAlone(part), { ...looksOf(part), home: homeOf([0, 0, 0], 0, scaleOf(part)) }); if (m) g.add(m); return g; },
  colliders: (part) => { if (part?.props?.lay === 'carpet') return []; const s = scaleOf(part); return solidsOf(roadAlone(part), { rails: part?.props?.rails === true, home: homeOf([0, 0, 0], 0, s) }); },
};
function bounds(part) { const l = plain(part); return l.bounds ||= l.at.reduce(([a, b], q) => { for (const u of [-q.h, q.h]) for (const y of [0, -l.thick]) for (let k = 0; k < 3; k++) { const v = q.p[k] + q.l[k] * u + q.u[k] * y; a[k] = Math.min(a[k], v); b[k] = Math.max(b[k], v); } return [a, b]; }, [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]); }
export default [road];
