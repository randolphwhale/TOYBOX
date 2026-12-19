// Franchise "dune" ("Sunscript Dunes", desert tombs; light beams & flowing sand). Aggregates every dune content file.
// Signature mechanic: beams.js (sun altars, mirrors, prisms, lenses, glyph receivers...) + mechs.js (hourglass lifts, sand chutes,
// rotating hourglass chamber, quicksand, sand rivers...). See CONTRACTS2.md.
import { ENEMIES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { PROJECTILES, WEAPONS } from './gear.js';
import { ITEMS, PROPS } from './items.js';
import { LAND } from './land.js';
import { BEAMS } from './beams.js';
import { MECHS } from './mechs.js';
import { SPELLS, fxPart } from './spells.js';
import { MOUNTS, COSTUMES, NPCS } from './mounts.js';
import { buildShowcase } from './showcase.js';
import { W4_SHOWCASES } from './showcases2.js';
import { CLOCKWORK_ALL } from './clockwork.js';
import { MINIBOSSES } from './minibosses.js';
import { SUN_MECHS } from './sunmechs.js';
import { RELICS } from './relics.js';
import { RIDES, KART_PIECES } from './racing.js';
import { SHAPES, LAND2 } from './terrain.js';
import { TOWNSFOLK } from './townsfolk.js';
import { EXPLORE } from './explore.js';
import { DUNE_LOOT as W4I_LOOT } from './townsfolk.js';
import { defineLootTable } from '../../systems/kitdata.js';
import { applyRetro } from './retro_data.js';
// W4-INT: the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(W4I_LOOT || {})) defineLootTable('dune', name, table);

// dune_token / dune_token_capsule come from _base/magic.js; never redefine them here
const SHARED = new Set(['dune_token', 'dune_token_capsule']);
const ALL = [...new Set([...ENEMIES, ...BOSSES, ...PROJECTILES, ...WEAPONS, ...ITEMS, ...PROPS, ...LAND, ...BEAMS, ...MECHS, fxPart, ...SPELLS, ...MOUNTS, ...NPCS, ...CLOCKWORK_ALL, ...MINIBOSSES, ...SUN_MECHS, ...RELICS, ...RIDES, ...KART_PIECES, ...SHAPES, ...LAND2, ...TOWNSFOLK, ...EXPLORE].filter(Boolean))].filter((d) => !SHARED.has(d.id));
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)

let _sc = null;
export const showcase = () => (_sc ||= [buildShowcase(), ...W4_SHOWCASES()]);
export default { id: 'dune', defs: ALL, weapons: [], spells: [], costumes: COSTUMES.filter(Boolean), showcase };
