// Franchise "tide" ("Brinebeard Bay", pirates & undersea). Aggregates every tide content file. See CONTRACTS2.md.
import { ENEMIES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { PROJECTILES, WEAPONS } from './gear.js';
import { ITEMS } from './items.js';
import { LAND } from './land.js';
import { MECHS } from './mechs.js';
import { PROPS } from './props.js';
import { SPELLS, fxPart } from './spells.js';
import { MOUNTS, COSTUMES } from './vehicles.js';
import { buildShowcase } from './showcase.js';
import { CLOCKWORK } from './clockwork.js';
import { SEA } from './sea.js';
import { LAND2, SHAPES } from './land2.js';
import { SUIT_DEFS } from './suits.js';
import { EXPLORE } from './explore.js';
import { RIDES2, REGATTA } from './rides.js';
import { KART_PIECES, lowTideLap } from './kart.js';
import { TOWNSFOLK, TIDE_RPG } from './town.js';
import { BOSSES2 } from './bosses2.js';
import { riggingRace, brinebeardLagoon, brinebeardRegatta, moonPearlHarbour } from './showcases2.js';
import { defineLootTable } from '../../systems/kitdata.js';
// W4: the tide loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(TIDE_RPG.loot || {})) defineLootTable('tide', name, table);

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// <fr>_token / <fr>_token_capsule are provided for every franchise by _base/magic.js (registered first); skip ours
const SHARED = new Set(['tide_token', 'tide_token_capsule']);
const ALL = [...new Set([...flat(ENEMIES), ...flat(BOSSES), ...flat(PROJECTILES), ...flat(WEAPONS), ...flat(ITEMS), ...flat(LAND), ...flat(MECHS), ...flat(PROPS), fxPart, ...flat(SPELLS), ...flat(MOUNTS), ...CLOCKWORK, ...SEA, ...flat(LAND2), ...flat(SHAPES), ...flat(SUIT_DEFS), ...flat(EXPLORE), ...flat(RIDES2), ...REGATTA, ...flat(KART_PIECES), ...flat(TOWNSFOLK), ...flat(BOSSES2)])].filter((d) => d && !SHARED.has(d.id));

let _sc = null;
// cached: Brinebeard Bay first (unchanged), then the Wave 4 showcases: tight course, open sailing exploration, the boat race
// (signature genre), the kart track and the RPG harbour
export const showcase = () => (_sc ||= [buildShowcase(), riggingRace(), brinebeardLagoon(), brinebeardRegatta(), lowTideLap(), moonPearlHarbour()]);
export default { id: 'tide', defs: ALL, weapons: [], spells: [], costumes: flat(COSTUMES), showcase };
