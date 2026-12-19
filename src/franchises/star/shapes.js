// Starhopper Squadron: the universal terrain shapes pack (src/terrain/shapes.js, ~60 shapes) in two franchise soils.
//   star_hull      white riveted hull plating (top) over navy panelling (sides): the Station half
//   star_regolith  pale cratered moon dust (top) over layered grey rock: the Void half
// Every shape also offers every other style (select prop). Soils register lazily on first build (kit.registerSoil is global).
import { makeShapeDefs, ALL_STYLES } from '../../terrain/shapes.js';

const SOILS = {
  star_hull: { label: 'Starhopper hull', top: ['metal', 0xe6ebf3], side: ['tiles', 0x3a4a86], sideTile: 1, topTile: 1 },
  star_regolith: { label: 'Moon regolith', top: ['stone', 0xe2deea], side: ['strata', 0x9a96a8], topTile: 2, sideTile: 2, vTile: 2 },
};
let registered = false;
export function ensureStarSoils(kit) { if (registered || !kit?.registerSoil) return; for (const [k, v] of Object.entries(SOILS)) kit.registerSoil(k, v); registered = true; }

const styles = ['star_hull', 'star_regolith', ...ALL_STYLES];
const wrap = (defs, tag) => defs.map((d) => {
  const b = d.buildMesh; d.buildMesh = (part, kit) => { ensureStarSoils(kit); return b(part, kit); };
  d.tags = [...d.tags, 'star', 'space', tag]; return d;
});
// one def per shape (hull by default); the Style prop switches any of them to moon regolith or any other soil, so no duplicate shelf
export const SHAPES = wrap(makeShapeDefs({ prefix: 'star_shape_', style: 'star_hull', styles, franchise: 'star' }), 'station');
