// Franchise "stomp" ("Big Stomp Boulevard", toy-city kaiju). Aggregates every stomp content file. See CONTRACTS2.md.
// Signature mechanic: the Rampage Meter (rampage.js): zip into a Monster Suit, wreck toy buildings / Defence Corps units,
// grow from bus-size to skyscraper-size and unlock tail sweep, beam breath and building throw.
import { ENEMIES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { BUILDINGS } from './rampage.js';
import { PROJECTILES, WEAPONS } from './gear.js';
import { ITEMS, PROPS } from './items.js';
import { LAND } from './land.js';
import { MECHS } from './mechs.js';
import { SPELLS, fxPart } from './spells.js';
import { MOUNTS, COSTUMES, NPCS } from './rides.js';
import { buildShowcase } from './showcase.js';
import { SCALE_MECHS } from './scale.js';
import { ITEMS2 } from './items2.js';
import { MECHS2 } from './mechs2.js';
import { CLOCKWORK } from './clockwork.js';
import { FOES } from './foes.js';
import { BOSSES2 } from './bosses2.js';
import { LAND2 } from './land2.js';
import { RIDES2, KART_PIECES, rushHourRampage } from './kart.js';
import { SUIT_DEFS } from './suits.js';
import { EXPLORE } from './explore.js';
import { NPCS2 } from './npcs.js';
import { asGiver } from './retro.js';
import { LEGENDS, FURNITURE, CRITTERS, LOOT } from './home.js';
import { rooftopRushHour, downtownSandbox, rampageArena } from './showcases2.js';
import { defineLootTable } from '../../systems/kitdata.js';

// W4: the stomp loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins); the three rides.js
// townsfolk become RPG quest givers (the "Two Sides of the Boulevard" chain); legends / critters register on import (home.js)
for (const [name, table] of Object.entries(LOOT)) defineLootTable('stomp', name, table);
for (const d of NPCS) asGiver(d);
void LEGENDS; void CRITTERS;

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// <fr>_token / <fr>_token_capsule come from _base/magic.js for every franchise; never redefine them here
const SHARED = new Set(['stomp_token', 'stomp_token_capsule']);
const ALL = [...new Set([...flat(ENEMIES), ...flat(BOSSES), ...flat(BUILDINGS), ...flat(PROJECTILES), ...flat(WEAPONS), ...flat(ITEMS), ...flat(PROPS), ...flat(LAND), ...flat(MECHS), fxPart, ...flat(SPELLS), ...flat(MOUNTS), ...flat(NPCS),
  ...SCALE_MECHS, ...ITEMS2, ...MECHS2, ...CLOCKWORK, ...FOES, ...BOSSES2, ...LAND2, ...RIDES2, ...KART_PIECES, ...SUIT_DEFS, ...EXPLORE, ...NPCS2, ...FURNITURE])].filter((d) => !SHARED.has(d.id));

let _sc = null;
// lazy + cached: Big Stomp Boulevard first (unchanged), then the Wave 4 showcases: tight course, open exploration (quest + RPG kits),
// the score-attack Rampage Arena (mode kit) and the monster-truck race Rush Hour Rampage (kart kit)
export const showcase = () => (_sc ||= [buildShowcase(), rooftopRushHour(), downtownSandbox(), rampageArena(), rushHourRampage()]);
export default { id: 'stomp', defs: ALL, weapons: [], spells: [], costumes: flat(COSTUMES), showcase };
