// The Slope and the Hill: ground that rises, in the Terrain Block's looks. One Slope for every ramp, and one Hill for every mound and dome.
// Model, hitbox and pull come from one shape (play/groundShapes.js). Touching land joins them (terrain/joins.js), at any angle.
import { surface } from '../collision/shapes.js';
import { planetColliders } from './planetOptions.js';
import { planetShape } from '../play/planetShapes.js';
import { planetOf, planetSize } from '../play/surfaceMoon.js';
import { GROUND_SETTINGS, fallOf, groundSet, riseOf } from '../play/groundShapes.js';
import { landGroup } from '../gfx/landBuilder.js';
import { groundSkin } from '../gfx/groundSkin.js';
import { grassSkin, scaleOf } from '../gfx/planetMesh.js';
import { GRASS_DESIGN, EARTH_DESIGN } from '../gfx/terrainBlock.js';

const JOIN = { key: 'join', label: 'Touching terrain', options: [['on', 'Join'], ['off', 'Separate']], tip: 'Join: land that touches and looks the same is drawn as one shape, at any angle. Separate: this piece keeps its own edges. Only the look changes. Land that can move or vanish by itself always stays separate.' };
const GRASS = { key: 'grass', label: 'Grass', design: () => GRASS_DESIGN }, EARTH = { key: 'earth', label: 'Earth', design: (part) => EARTH_DESIGN[part?.props?.sides === 'v1' ? 'v1' : 'v2'] };
function ground(id, kind, label, description, size, heights, more) {
  const def = { id, category: 'land', label, description, size, scaleMode: 'xyz', planetKind: kind, joins: true, joinsAs: 'terrain_block', hideWash: true, ...more };
  // what gfx/landBuilder.js draws: a shape by name, with its own settings
  def.landShape = (part) => ({ kind, ...groundSet(part?.props) });
  def.buildMesh = (part, kit, joined) => {
    const scale = scaleOf(part), pr = part.props || {}, sides = pr.sides === 'v1' ? 'v1' : 'v2', palette = pr.$look?.palette, planet = planetOf(def, part), real = planetSize(def, part);
    if (planet || pr.sides === 'covered') return grassSkin(groundSkin(planet || planetShape(kind, real, { planet: false, props: pr }), !!planet), part, scale);
    return landGroup(joined?.[0]?.land ? joined.map((b) => b.land) : [{ size: real, pos: [0, 0, 0], turn: 0, seed: part.id, shape: def.landShape(part) }], { sides, scale, palette, peak: joined?.like?.peak });
  };
  const kept = new WeakMap();
  def.colliders = (part) => {
    const planet = part && planetOf(def, part), key = planet ? [planet.size, planet.curve, planet.dome].join() : ''; if (!planet) { const h = [].concat(heights(groundSet(part?.props))); return [surface(...size, h[0], [0, 0, 0], {}, h[1])]; }
    let made = kept.get(part); if (made?.key !== key) kept.set(part, made = { key, list: planetColliders(planet, planetSize({ size: [1, 1, 1] }, part)) }); return made.list.map((c) => ({ ...c, flags: { ...c.flags } }));
  };
  return def;
}
export default [
  ground('land_slope', 'slope', 'Slope', 'Ground that rises toward the back: gentle, steep, straight or curved. Stretch it to any length and height. As a planet, Lad can walk all the way round it.', [8, 3, 8],
    ({ curve }) => { const f = riseOf(curve); return (u, v) => f((1 - v) / 2); },
    { tags: ['ramp', 'incline', 'gentle', 'steep', 'terrain', 'planet'], props: { ...GROUND_SETTINGS.slope, sides: { type: 'select', hidden: true, options: ['v2', 'v1', 'covered'], default: 'v2' }, join: { type: 'select', hidden: true, options: ['on', 'off'], default: 'on' } },
      appearanceOptions: [{ key: 'sides', label: 'Sides', options: [['v2', 'Stepped'], ['v1', 'Strata'], ['covered', 'Covered']], tip: 'Stepped: chunky stepped layers. Strata: soft painted bands. Covered: grass all over, and it stays separate from touching land.' }, JOIN], palette: [GRASS, EARTH] }),
  ground('land_hill', 'hill', 'Hill', 'Round, grassy ground: a soft mound or a dome. Stretch it wide, long or tall. As a planet, Lad can walk all the way round it.', [12, 3, 12],
    ({ dome }) => { const f = fallOf(dome), at = (inside, none) => (u, v) => { const q = Math.hypot(u, v); return q < 1 ? inside(q) : none; }; return [at(f, -1e6), at(() => 0, 1e6)]; }, // (nothing at all beside its round foot)
    { tags: ['mound', 'dome', 'bump', 'round', 'terrain', 'planet'], joinsAnySides: true, props: { ...GROUND_SETTINGS.hill, join: { type: 'select', hidden: true, options: ['on', 'off'], default: 'on' } }, appearanceOptions: [JOIN], palette: [GRASS] }),
];
