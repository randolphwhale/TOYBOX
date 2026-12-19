// fern "Thunderfern Valley" (prehistoric + jungle temple). Signature mechanic: Pecking Order (pecking.js).
// Owned by the fern stream. Aggregates every def file; `showcase` is the franchise demo level.
import { enemyDefs } from './enemies.js';
import { itemDefs } from './items.js';
import { landDefs } from './land.js';
import { mechDefs } from './mechs.js';
import { GEAR_DEFS } from './gear.js';
import { SPELL_DEFS } from './spells.js';
import { MOUNTS, COSTUMES } from './mounts.js';
import { COURSE_DEFS } from './course.js';
import { CANOPY_DEFS } from './canopy.js';
import { VEHICLE_DEFS, SUIT_DEFS, ITEM2_DEFS } from './rides.js';
import { BOSS_DEFS } from './bosses.js';
import { KART_PIECES } from './kart.js';
import { EXPLORE_DEFS } from './explore.js';
import { SHAPES, LAND2 } from './land2.js';
import { showcase as grumblejawShowcase } from './showcase.js';
import { canopyDash, thunderfernBasin } from './showcases.js';
import { longMigration, NPCS } from './npcs.js';
import { stampedeRun } from './kart.js';
import { FERN_RPG as W4I_RPG } from './npcs.js';
import { defineLootTable } from '../../systems/kitdata.js';
import { applyRetro } from './retro_data.js';
// W4-INT: the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(W4I_RPG.loot || {})) defineLootTable('fern', name, table);
// showcases: the original Grumblejaw level first (stable compat key), then Canopy Dash (tight course), Thunderfern Basin (open,
// ability-gated: quest kit), The Long Migration (RPG kit) and Stampede Run (kart kit). Built lazily, once.
let _sc = null;
export const showcase = () => (_sc ||= [grumblejawShowcase, canopyDash(), thunderfernBasin(), longMigration(), stampedeRun()]);

// fern_token is provided by _base/magic.js (shared token pickups for every franchise); skip our duplicate id
const SHARED = new Set(['fern_token']);
const ALL = [...enemyDefs, ...itemDefs, ...landDefs, ...mechDefs, ...GEAR_DEFS, ...SPELL_DEFS, ...MOUNTS, ...COURSE_DEFS, ...CANOPY_DEFS, ...VEHICLE_DEFS, ...SUIT_DEFS, ...ITEM2_DEFS, ...BOSS_DEFS, ...KART_PIECES, ...EXPLORE_DEFS, ...NPCS, ...SHAPES, ...LAND2].filter((d) => d && !SHARED.has(d.id));
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)
export default { id: 'fern', defs: ALL, weapons: [], spells: [], costumes: COSTUMES, showcase };
