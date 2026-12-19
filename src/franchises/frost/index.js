// Franchise "frost" ("Frostfiddle Peaks": alpine festival, yetis, auroras). Signature mechanic WARMTH & SNOW: blizzards drain
// ctx.weather.warmth, campfires / cocoa / hot springs refill it; snowballs grow as they roll into platforms, weapons and
// snow-golem bodies. Aggregates every frost content file. See CONTRACTS2.md.
import { ENEMIES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { PROJECTILES, WEAPONS } from './gear.js';
import { ITEMS } from './items.js';
import { LAND } from './land.js';
import { MECHS } from './mechs.js';
import { PROPS } from './props.js';
import { SPELLS, fxPart } from './spells.js';
import { MOUNTS, COSTUMES, NPCS } from './rides.js';
import { buildShowcase } from './showcase.js';
import { CLOCKWORK } from './clockwork.js';
import { LAND2, SHAPES } from './land2.js';
import { SNOWCRAFT } from './snowcraft.js';
import { SUIT_DEFS } from './suits.js';
import { EXPLORE } from './explore.js';
import { ITEMS2 } from './items2.js';
import { BOSSES2 } from './bosses2.js';
import { RIDES2, KART_PIECES, yodelhornDescent } from './kart.js';
import { NPCS2, rpgVillage } from './npcs.js';
import { icicleAlley, fiddlersValley } from './showcases2.js';
import { FROST_RPG as W4I_RPG } from './npcs.js';
import { defineLootTable } from '../../systems/kitdata.js';
import { applyRetro } from './retro_data.js';
// W4-INT: the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(W4I_RPG.loot || {})) defineLootTable('frost', name, table);

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// <fr>_token / <fr>_token_capsule are provided for every franchise by _base/magic.js (registered first); skip ours
const SHARED = new Set(['frost_token', 'frost_token_capsule']);
const ALL = [...new Set([...flat(ENEMIES), ...flat(BOSSES), ...flat(PROJECTILES), ...flat(WEAPONS), ...flat(ITEMS), ...flat(LAND), ...flat(MECHS), ...flat(PROPS), fxPart, ...flat(SPELLS), ...flat(MOUNTS), ...flat(NPCS), ...CLOCKWORK, ...flat(LAND2), ...flat(SHAPES), ...flat(SNOWCRAFT), ...flat(SUIT_DEFS), ...flat(EXPLORE), ...flat(ITEMS2), ...flat(BOSSES2), ...flat(RIDES2), ...flat(KART_PIECES), ...flat(NPCS2)])].filter((d) => d && !SHARED.has(d.id));
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)

let _sc = null;
// cached: Frostfiddle Peaks first (unchanged), then the Wave 4 showcases: tight course, open exploration, race, RPG village
export const showcase = () => (_sc ||= [buildShowcase(), icicleAlley(), fiddlersValley(), yodelhornDescent(), rpgVillage()]);
export default { id: 'frost', defs: ALL, weapons: [], spells: [], costumes: flat(COSTUMES), showcase };
