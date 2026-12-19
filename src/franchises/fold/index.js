// Franchise "fold" ("Paperfold Kingdom", origami & craft-table world). Aggregates every fold content file. See CONTRACTS2.md.
// Signature mechanic FOLD & UNFOLD lives in paper.js (PaperMech / FoldPart); hero status (glued, Fold Flat) in status.js.
// Wave 4: clockwork.js (11 clockwork foes), tactical.js (tactical foes, Bookworm miniboss, Empress Kirigami), shapes.js (60 styled
// shapes + 17 desk-scale land pieces), crease.js (10 mechanisms, 6 signature), items2.js, rides.js (3 vehicles, 2 suits), kart.js
// (8 track pieces + Origami Overpass), town.js (4 townsfolk, dialogue trees, quest chain), quest.js (quest-kit gates), showcase2.js.
import { ENEMIES } from './enemies.js';
import { BOSSES } from './bosses.js';
import { PROJECTILES, WEAPONS } from './gear.js';
import { ITEMS, PROPS } from './items.js';
import { LAND } from './land.js';
import { FOLDS } from './paper.js';
import { MECHS } from './mechs.js';
import { SPELLS, fxPart } from './spells.js';
import { MOUNTS, COSTUMES } from './mounts.js';
import { NPCS } from './npcs.js';
import { statusDef } from './status.js';
import { buildShowcase } from './showcase.js';
import { CLOCKWORK } from './clockwork.js';
import { SHAPES, LAND2 } from './shapes.js';
import { MECHS2 } from './crease.js';
import { TACTICAL, BOSSES2 } from './tactical.js';
import { ITEMS2 } from './items2.js';
import { RIDES } from './rides.js';
import { KART_PIECES } from './kart.js';
import { TOWNSFOLK } from './town.js';
import { QUEST_DEFS } from './quest.js';
import { showcasesW4 } from './showcase2.js';
import { rpgData as w4iRpg } from './town.js';
import { defineLootTable } from '../../systems/kitdata.js';
import { applyRetro } from './retro_data.js';
// W4-INT: the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(w4iRpg().loot || {})) defineLootTable('fold', name, table);

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// fold_token / fold_token_capsule come from _base/magic.js for every franchise: never redefine them
const SHARED = new Set(['fold_token', 'fold_token_capsule']);
const ALL = [...new Set([...flat(LAND), ...flat(LAND2), ...flat(SHAPES), ...flat(FOLDS), ...flat(MECHS), ...flat(MECHS2), ...flat(ENEMIES), ...flat(CLOCKWORK), ...flat(TACTICAL), ...flat(BOSSES), ...flat(BOSSES2), ...flat(ITEMS), ...flat(ITEMS2), ...flat(PROPS), ...flat(NPCS), ...flat(TOWNSFOLK), ...flat(RIDES), ...flat(KART_PIECES), ...flat(QUEST_DEFS),
  ...flat(PROJECTILES), ...flat(WEAPONS), ...flat(SPELLS), fxPart, statusDef, ...flat(MOUNTS)])].filter((d) => !SHARED.has(d.id));
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)

let _sc = null;
export const showcase = () => (_sc ||= buildShowcase());
export const showcases = showcasesW4;
export default { id: 'fold', defs: ALL, weapons: [], spells: [], costumes: flat(COSTUMES), showcase, showcases };
