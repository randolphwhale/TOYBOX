// Franchise module "champ" ("Champions' Playground", sports champions). Aggregates every champ content file. See CONTRACTS2.md.
import { PROJECTILES as gear_PROJECTILES, GEAR_DEFS as gear_GEAR_DEFS } from './gear.js';
import { GOALS } from './goals.js';
import { ITEMS } from './items.js';
import { LAND } from './land.js';
import { MECHS } from './mechs.js';
import { PROPS } from './props.js';
import { ENEMIES } from './enemies.js';
import { RIDE_DEFS, COSTUMES } from './rides.js';
import { buildShowcase } from './showcase.js';
// Wave 4B layer
import { CLOCKWORK } from './clockwork.js';
import { LEAGUE } from './league.js';
import { BOSSES2 } from './bosses2.js';
import { KART_PIECES, RIDES2, championsCircuit } from './kart.js';
import { SUIT_DEFS } from './suits.js';
import { TOWNSFOLK, CHAMP_RPG } from './town.js';
import { ITEMS2 } from './items2.js';
import { MECHS2 } from './mechs2.js';
import { LAND2 } from './land2.js';
import { EXPLORE } from './explore.js';
import { qualifierHeat, olympiadVillage, championsLeague } from './showcases2.js';
import { defineLootTable } from '../../systems/kitdata.js';
// W4: the champ loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(CHAMP_RPG.loot || {})) defineLootTable('champ', name, table);

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
const DUP = new Set(['champ_token', 'champ_token_capsule']); // shared tokens already registered by _base/magic.js
const ALL = [...new Set([...flat(ENEMIES), ...flat(RIDE_DEFS), ...flat(gear_PROJECTILES), ...flat(gear_GEAR_DEFS), ...flat(GOALS), ...flat(ITEMS), ...flat(LAND), ...flat(MECHS), ...flat(PROPS),
  ...CLOCKWORK, ...LEAGUE, ...BOSSES2, ...flat(KART_PIECES), ...flat(RIDES2), ...flat(SUIT_DEFS), ...flat(TOWNSFOLK), ...ITEMS2, ...MECHS2, ...LAND2, ...EXPLORE])].filter((d) => !DUP.has(d.id));

let _sc = null;
// cached: Champions' Playground first (unchanged), then the Wave 4 showcases: tight course, ability-gated exploration village,
// the league (signature genre: brackets of real sports minigames) and the stadium kart track
export const showcase = () => (_sc ||= [buildShowcase(), qualifierHeat(), olympiadVillage(), championsLeague(), championsCircuit()]);
export default { id: 'champ', defs: ALL, weapons: [], spells: [], costumes: COSTUMES, showcase };
