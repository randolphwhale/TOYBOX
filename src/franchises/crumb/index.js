// Franchise "crumb" ("Crumb Kingdom": tiny you in a giant kitchen; butter yellow, jam red, mint, porcelain white).
// Signature mechanic HEAT & CHILL (heat.js): hobs lit by channels heat things up, freezer vents chill them; butter melts
// into slides, jelly sets into trampolines, ice cubes float on the sink sea and melt near heat. See CONTRACTS2.md.
import { ENEMIES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { PROJECTILES } from './projectiles.js';
import { WEAPONS } from './gear.js';
import { ITEMS } from './items.js';
import { LAND } from './land.js';
import { MECHS } from './mechs.js';
import { SPELLS, fxPart, jellyPad } from './spells.js';
import { MOUNTS, PROPS, NPCS, COSTUMES } from './rides.js';
import { buildShowcase } from './showcase.js';
import { CLOCKWORK, cwSlab } from './clockwork.js';
import { MINIBOSSES } from './minibosses.js';
import { MECHS2 } from './mechs2.js';
import { LAND2, SHAPES } from './land2.js';
import { POWERS, QUEST_DEFS } from './powers.js';
import { VEHICLES, KART_HAZARDS } from './kart.js';
import { TOWNSFOLK } from './town.js';
import { fryUpLevel, pantryLevel, racewayLevel } from './showcases.js';
import { rpgData as w4iRpg } from './town.js';
import { defineLootTable } from '../../systems/kitdata.js';
import { applyRetro } from './retro_data.js';
// W4-INT: the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(w4iRpg().loot || {})) defineLootTable('crumb', name, table);

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// <fr>_token / <fr>_token_capsule come from _base/magic.js for every franchise: never redefine them
const SHARED = new Set(['crumb_token', 'crumb_token_capsule']);
const ALL = [...new Set([...flat(ENEMIES), ...flat(BOSSES), ...flat(PROJECTILES), ...flat(WEAPONS), ...flat(ITEMS), ...flat(LAND), ...flat(MECHS), ...flat(PROPS), fxPart, jellyPad, ...flat(SPELLS), ...flat(MOUNTS), ...flat(NPCS), ...CLOCKWORK, cwSlab, ...MINIBOSSES, ...MECHS2, ...LAND2, ...flat(SHAPES), ...POWERS, ...QUEST_DEFS, ...VEHICLES, ...KART_HAZARDS, ...TOWNSFOLK])].filter((d) => !SHARED.has(d.id));
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)

let level = null;
export const showcase = () => (level ||= buildShowcase()); // cached so default + named export resolve to one level
// Wave 4 showcases (after Crumb Kingdom, which stays first): Five-Minute Fry-Up, The Great Pantry, Sunday Roast Raceway
let w4 = null;
export const showcases = () => (w4 ||= [fryUpLevel(), pantryLevel(), racewayLevel()]);
export default { id: 'crumb', defs: ALL, weapons: [], spells: [], costumes: flat(COSTUMES), showcase };
