// Franchise "cloud" ("Cloudcastle Cadets": sky academy and airship pirates). Aggregates every cloud content file.
// Signature mechanic: WIND LANES (lanes.js: ribbon currents that carry you, gliders, craft, airships and light props; bent by
// Wind Vanes, blocked by Storm Sails, reversed by Spark Coils, riding the weather system's level wind) + mechs.js (galleon
// airship with walkable deck and helm, bounce / fading / drifting clouds, rigging nets, weak decks, cannons, balloon lifts).
import { ENEMIES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { PROJECTILES, WEAPONS } from './gear.js';
import { ITEMS, PROPS } from './items.js';
import { LAND } from './land.js';
import { LANES } from './lanes.js';
import { MECHS } from './mechs.js';
import { SPELLS, fxPart, stepPuff, wingmate } from './spells.js';
import { MOUNTS, COSTUMES, NPCS } from './mounts.js';
import { buildShowcase } from './showcase.js';
import { CLOCKWORK, CLOCKWORK_MEMBERS } from './clockwork.js';
import { SKYWAY } from './skyway.js';
import { SHAPES, LAND2 } from './land2.js';
import { GEAR2 } from './gear2.js';
import { RIDES, KART_PIECES } from './kart.js';
import { BOSSES2 } from './bosses2.js';
import { EXPLORE } from './explore.js';
import { TOWNSFOLK } from './townsfolk.js';
import { jetstreamJubilee } from './kart.js';
import { crosswindTrial, archipelago } from './showcases2.js';
import { LOOT_TABLES as W4I_LOOT } from './townsfolk.js';
import { defineLootTable } from '../../systems/kitdata.js';
import { applyRetro } from './retro_data.js';
// W4-INT: the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(W4I_LOOT || {})) defineLootTable('cloud', name, table);

// cloud_token / cloud_token_capsule come from _base/magic.js; never redefine them here
const SHARED = new Set(['cloud_token', 'cloud_token_capsule']);
const ALL = [...new Set([...ENEMIES, ...BOSSES, ...PROJECTILES, ...WEAPONS, ...ITEMS, ...PROPS, ...LAND, ...LANES, ...MECHS, fxPart, stepPuff, wingmate, ...SPELLS, ...MOUNTS, ...NPCS, ...CLOCKWORK, ...CLOCKWORK_MEMBERS, ...SKYWAY, ...SHAPES, ...LAND2, ...GEAR2, ...RIDES, ...KART_PIECES, ...BOSSES2, ...EXPLORE, ...TOWNSFOLK].filter(Boolean))].filter((d) => !SHARED.has(d.id));
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)

// the original showcase stays first (stable snapshot key); Wave 4 adds the tight course, the open archipelago and the kart track
let _sc = null;
export const showcase = () => (_sc ||= [buildShowcase(), crosswindTrial(), archipelago(), jetstreamJubilee()]);
export default { id: 'cloud', defs: ALL, weapons: [], spells: [], costumes: COSTUMES.filter(Boolean), showcase };
