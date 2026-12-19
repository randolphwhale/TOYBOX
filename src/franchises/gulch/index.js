// Franchise "gulch" ("Brasswater Gulch", wild-west steampunk). Aggregates every gulch content file. See CONTRACTS2.md.
import { enemyDefs } from './enemies.js';
import { gearDefs } from './gear.js';
import { itemDefs } from './items.js';
import { landDefs } from './land.js';
import { mechDefs } from './mechs.js';
import { railDefs } from './rails.js';
import { vehicleDefs, COSTUMES } from './vehicles.js';
import { buildShowcase } from './showcase.js';
// Wave 4 (w4_gulch): clockwork roster, universal shapes + signature land, trains / tycoon, bosses, suits, quest gates, town, racing
import { CLOCKWORK } from './cw.js';
import { SHAPES, LAND2 } from './land2.js';
import { TRAIN_DEFS } from './trains.js';
import { BOSSES2, ITEMS2 } from './bosses2.js';
import { SUIT_DEFS } from './suits.js';
import { QUEST_PARTS } from './explore.js';
import { TOWNSFOLK, LOOT } from './town.js';
import { RIDES2, KART_PIECES, brasswaterCanyonRun } from './kart.js';
import { clockworkDash, brasswaterJunction, strongboxRun, freightCompany } from './showcases2.js';
import { defineLootTable } from '../../systems/kitdata.js';
// the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(LOOT || {})) defineLootTable('gulch', name, table);

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// <fr>_token / <fr>_token_capsule are provided for every franchise by _base/magic.js (registered first); skip ours
const SHARED = new Set(['gulch_token', 'gulch_token_capsule']);
const ALL = [...new Set([...flat(enemyDefs), ...flat(gearDefs), ...flat(itemDefs), ...flat(landDefs), ...flat(mechDefs), ...flat(railDefs), ...flat(vehicleDefs),
  ...flat(CLOCKWORK), ...flat(SHAPES), ...flat(LAND2), ...flat(TRAIN_DEFS), ...flat(BOSSES2), ...flat(ITEMS2), ...flat(SUIT_DEFS), ...flat(QUEST_PARTS), ...flat(TOWNSFOLK), ...flat(RIDES2), ...flat(KART_PIECES)])].filter((d) => d && !SHARED.has(d.id));

let _sc = null;
// cached: Brasswater Gulch first (unchanged), then the Wave 4 showcases: tight course, exploration + RPG town, train heist, tycoon, race
export const showcase = () => (_sc ||= [buildShowcase(), clockworkDash(), brasswaterJunction(), strongboxRun(), freightCompany(), brasswaterCanyonRun()]);
export default { id: 'gulch', defs: ALL, weapons: [], spells: [], costumes: flat(COSTUMES), showcase };
