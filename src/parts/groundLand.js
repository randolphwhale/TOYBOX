// The Slope, the Hill and the Ring: ground in the Terrain Block's looks. One Slope for every ramp, one Hill for every mound and dome, and one
// Ring for land round a hole.
// Model, hitbox and pull come from one shape (play/groundShapes.js). Touching land joins them (terrain/joins.js), at any angle.
import { JOIN } from './joinOption.js';
import { surface } from '../collision/shapes.js';
import { cleanPoly, polyBounds, polyColliders } from '../terrain/poly.js';
import { drawnLand } from '../terrain/landShapes.js';
import { planetColliders } from './planetOptions.js';
import { planetShape } from '../play/planetShapes.js';
import { planetOf, planetSize } from '../play/surfaceMoon.js';
import { GROUND_SETTINGS, fallOf, groundSet, ringBand, ringShare, ringUp, riseOf } from '../play/groundShapes.js';
import { ISLAND, fitted } from '../play/outlineShape.js';
import { landGroup } from '../gfx/landBuilder.js';
import { groundSkin } from '../gfx/groundSkin.js';
import { grassSkin, wholeSkin, scaleOf } from '../gfx/planetMesh.js';
import { GRASS_DESIGN, EARTH_DESIGN, landFacesOf } from '../gfx/terrainBlock.js';

const GRASS = { key: 'grass', label: 'Grass', design: () => GRASS_DESIGN }, EARTH = { key: 'earth', label: 'Earth', design: (part) => EARTH_DESIGN[part?.props?.sides === 'v1' ? 'v1' : 'v2'] };
const SIDES = { type: 'select', hidden: true, options: ['v2', 'v1', 'covered'], default: 'v2' }, JOINS = { type: 'select', hidden: true, options: ['on', 'off'], default: 'on' },
  LOOKS = { key: 'sides', label: 'Sides', options: [['v2', 'Stepped'], ['v1', 'Strata']], tip: 'Stepped: chunky stepped layers. Strata: soft painted bands.' };
// Which of its faces are grass (editor/terrainFaces.js). null: just the top. 'all': grass all over, one round skin (also what sides: 'covered' says)
const RING_FACES = ['top', 'sides', 'bottom'], SLOPE_FACES = ['top', 'bottom', 'back', 'left', 'right'], FACES = { type: 'faces', hidden: true, default: ['top'] };
function facesOf(part, list, narrow) {
  const pr = part?.props || {}; if (!pr.grass || pr.sides === 'covered') return pr.sides === 'covered' ? 'all' : null; const on = landFacesOf(pr.grass, list); if (on.length === list.length) return 'all'; if (on.join() === 'top') return null;
  const has = (f) => on.includes(f), wall = has('sides') ? () => true : (nx, nz) => has(Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 'right' : 'left') : nz < 0 ? 'back' : 'front');
  return { top: has('top'), bottom: has('bottom'), side: wall, thick: Math.min(0.42, narrow * 0.4) };
}
function ground(id, kind, label, description, size, heights, more) { // (more.grassFaces: the faces it has)
  const def = { id, category: 'land', label, description, size, scaleMode: 'xyz', planetKind: kind, joins: true, joinsAs: 'terrain_block', hideWash: true, ...more };
  // what gfx/landBuilder.js draws: a shape by name, with its own settings
  def.landShape = (part) => ({ kind, ...groundSet(part?.props) });
  def.buildMesh = (part, kit, joined) => {
    const scale = scaleOf(part), pr = part.props || {}, sides = pr.sides === 'v1' ? 'v1' : 'v2', palette = pr.$look?.palette, planet = planetOf(def, part), real = planetSize(def, part);
    const faces = def.grassFaces ? facesOf(part, def.grassFaces, kind === 'ring' ? ringBand(real[0], real[2], groundSet(pr).band) : Math.min(real[0], real[2])) : null;
    if (planet || faces === 'all') return (planet ? wholeSkin : grassSkin)(groundSkin(planet || planetShape(kind, real, { planet: false, props: pr }), !!planet), part, scale);
    return landGroup(joined?.[0]?.land ? joined.map((b) => b.land) : [{ size: real, pos: [0, 0, 0], turn: 0, seed: part.id, shape: def.landShape(part) }], { sides, scale, palette, peak: joined?.like?.peak, faces });
  };
  const kept = new WeakMap();
  def.colliders = (part) => {
    const planet = part && planetOf(def, part), key = planet ? [planet.size, planet.curve, planet.dome, planet.round, planet.band].join() : ''; if (!planet) { const h = [].concat(heights(groundSet(part?.props), planetSize({ size }, part))); return [surface(...size, h[0], [0, 0, 0], {}, h[1])]; }
    let made = kept.get(part); if (made?.key !== key) kept.set(part, made = { key, list: planetColliders(planet, planetSize({ size: [1, 1, 1] }, part)) }); return made.list.map((c) => ({ ...c, flags: { ...c.flags } }));
  };
  return def;
}
// Drawn Land: any outline, drawn in the editor (editor/tools/drawLand.js), pulled up to a height. The outline lies round its own middle,
// its corners are kept in metres, and its size stretches it
const drawnOf = (part) => { const own = cleanPoly(part?.props?.poly) || ISLAND, b = polyBounds(own), s = part ? scaleOf(part) : [1, 1, 1]; return fitted(own, [b.w * s[0], 2, b.d * s[2]]).poly; }, cornerOf = (part) => part?.props?.cornerR ?? 1;
const drawn = {
  id: 'land_drawn', category: 'land', label: 'Drawn Land', description: 'Ground with any outline you like. Draw it with the Draw land tool, or drag its corners. As a planet, Lad can walk all the way round it.', size: [10, 2, 8.4], scaleMode: 'xyz', planetKind: 'drawn', joins: true, joinsAs: 'terrain_block', hideWash: true,
  tags: ['terrain', 'polygon', 'outline', 'island', 'cliff', 'draw', 'platform', 'planet'],
  props: { poly: { type: 'poly', hidden: true, default: ISLAND }, cornerR: GROUND_SETTINGS.drawn.cornerR, sides: SIDES, grass: FACES, join: JOINS },
  appearanceOptions: [LOOKS, JOIN], palette: [GRASS, EARTH], grassFaces: RING_FACES, wholePlanet: true,
  sizeFor: (part) => { const b = polyBounds(cleanPoly(part?.props?.poly) || ISLAND); return [b.w, 2, b.d]; },
  landShape: (part) => ({ kind: 'drawn', poly: drawnOf(part), round: cornerOf(part) }),
  buildMesh: (part, kit, joined) => {
    const scale = scaleOf(part), pr = part.props || {}, palette = pr.$look?.palette, planet = planetOf(drawn, part), size = planetSize(drawn, part), faces = facesOf(part, RING_FACES, Math.min(size[0], size[2]) / 2);
    if (planet || faces === 'all') return (planet ? wholeSkin : grassSkin)(groundSkin(planet || planetShape('drawn', planetSize(drawn, part), { planet: false, props: pr })), part, scale);
    return landGroup(joined?.[0]?.land ? joined.map((b) => b.land) : [{ size: [1, 2 * scale[1], 1], pos: [0, 0, 0], turn: 0, seed: part.id, shape: drawn.landShape(part) }], { sides: pr.sides === 'v1' ? 'v1' : 'v2', scale, palette, peak: joined?.like?.peak, faces }); },
  colliders: (part) => { const s = part ? scaleOf(part) : [1, 1, 1], planet = part && planetOf(drawn, part); if (planet) return planetColliders(planet, s);
    const { outline } = drawnLand([1, 2, 1], drawnOf(part), cornerOf(part)); return polyColliders(outline.map(([x, z]) => [x / s[0], z / s[2]]), 2); },
};
export default [
  drawn,
  ground('land_slope', 'slope', 'Slope', 'Ground that rises toward the back: gentle, steep, straight or curved. Stretch it to any length and height. As a planet, Lad can walk all the way round it.', [8, 3, 8],
    ({ curve }) => { const f = riseOf(curve); return (u, v) => f((1 - v) / 2); },
    { tags: ['ramp', 'incline', 'gentle', 'steep', 'terrain', 'planet'], props: { ...GROUND_SETTINGS.slope, sides: SIDES, grass: FACES, join: JOINS },
      appearanceOptions: [LOOKS, JOIN], palette: [GRASS, EARTH], grassFaces: SLOPE_FACES, wholePlanet: true }),
  ground('land_hill', 'hill', 'Hill', 'Round, grassy ground: a soft mound or a dome. Stretch it wide, long or tall. As a planet, Lad can walk all the way round it.', [12, 3, 12],
    ({ dome }) => { const f = fallOf(dome), at = (inside, none) => (u, v) => { const q = Math.hypot(u, v); return q < 1 ? inside(q) : none; }; return [at(f, -1e6), at(() => 0, 1e6)]; }, // (nothing at all beside its round foot)
    { tags: ['mound', 'dome', 'bump', 'round', 'terrain', 'planet'], joinsAnySides: true, props: { ...GROUND_SETTINGS.hill, join: JOINS }, appearanceOptions: [JOIN], palette: [GRASS] }),
  ground('land_ring', 'ring', 'Ring', 'Land round a hole, shaped like a donut: flat on top, or as round as one. Stretch it wide, long or tall. As a planet, Lad can walk all the way round it and through the hole.', [16, 2, 16],
    ({ band, round }, [w, , d]) => { const b = ringBand(w, d, band), at = (inside, none) => (u, v) => { const k = ringShare(w, d, b, u * w / 2, v * d / 2); return k > 0 && k < 1 ? inside(k) : none; }; return [at((k) => ringUp(round, k), -1e6), at(() => 0, 1e6)]; },
    { tags: ['donut', 'ring', 'torus', 'hole', 'island', 'round', 'terrain', 'planet'], measures: { also: ['band'] }, props: { ...GROUND_SETTINGS.ring, sides: SIDES, grass: FACES, join: JOINS }, appearanceOptions: [LOOKS, JOIN], palette: [GRASS, EARTH], grassFaces: RING_FACES, wholePlanet: true }),
];
