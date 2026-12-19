// Franchise "carni" ("Cogwork Carnival", clockwork circus at dusk). Aggregates every carni content file.
// Signature mechanic: Wind-Up (windup.js): rides, platforms, friendly automata and some foes run only while their brass key is
// wound (E / hold E at the key, hit it, belts from spinning rides); three winds OVERWIND them (double speed, then SPROING).
// The Key Keeper's Booth can limit winds per level. See mechs.js for the wind-up mechanisms.
import { ENEMIES, ENEMY_PROJECTILES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { PROJECTILES, WEAPONS } from './gear.js';
import { ITEMS, PROPS } from './items.js';
import { LAND } from './land.js';
import { MECHS } from './mechs.js';
import { SPELLS, fxPart } from './spells.js';
import { MOUNTS, COSTUMES, NPCS } from './mounts.js';
import { buildShowcase } from './showcase.js';
import { CLOCKWORK } from './clockwork.js';
import { MINIBOSSES } from './maestro.js';
import { SHAPES, LAND2 } from './land2.js';
import { MECHS2 } from './mechs2.js';
import { RIDES, KART_PIECES, calliopeLoop } from './kart.js';
import { threeRingRhythm, midwayAtDusk } from './showcases2.js';
import { TOWNSFOLK } from './townsfolk.js';
import { SUIT_PICKUPS } from './suits.js';
import { EXPLORE } from './explore.js';
import { LOOT_TABLES as W4I_LOOT } from './townsfolk.js';
import { defineLootTable } from '../../systems/kitdata.js';
import { applyRetro } from './retro_data.js';
// W4-INT: the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(W4I_LOOT || {})) defineLootTable('carni', name, table);

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// carni_token / carni_token_capsule come from _base/magic.js; never redefine them here
const SHARED = new Set(['carni_token', 'carni_token_capsule']);
const ALL = [...new Set([...flat(ENEMIES), ...flat(ENEMY_PROJECTILES), ...flat(BOSSES), ...flat(PROJECTILES), ...flat(WEAPONS), ...flat(ITEMS), ...flat(PROPS), ...flat(LAND), ...flat(MECHS), fxPart, ...flat(SPELLS), ...flat(MOUNTS), ...flat(NPCS), ...CLOCKWORK, ...MINIBOSSES, ...SHAPES, ...LAND2, ...MECHS2, ...RIDES, ...KART_PIECES, ...TOWNSFOLK, ...SUIT_PICKUPS, ...EXPLORE])].filter((d) => !SHARED.has(d.id));
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)

let _sc = null;
// the original showcase stays first (stable snapshot key); Wave 4 adds the tight course, the open midway and the kart track
export const showcase = () => (_sc ||= [buildShowcase(), threeRingRhythm(), midwayAtDusk(), calliopeLoop()]); // lazy: no work at import time
export default { id: 'carni', defs: ALL, weapons: [], spells: [], costumes: flat(COSTUMES), showcase };
