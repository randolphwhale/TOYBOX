// W3-08 RPG layer: kit 'rpg' entry (chunk assets/kit-rpg.js). Contract: CONTRACTS3.md section 17.
// install(ctx, world) runs once per World build when the level uses this kit (any rpg_* part, a non-empty level.ext.rpg, or a game
// with systems.rpg): it creates the runtime (engine.js) and its HUD (src/ui/rpg/hud.js) and returns the API stored at ctx.kits.rpg.
// Editor side (lazy, through getKit('rpg') from src/parts/kit_rpg.js): buildEditor(el, ed) = the RPG window (Quests, Loot tables,
// Settings), renderEnemySection(el, pctx) = the "RPG" prop section for enemies ($lvl, $rank, $loot).
// Data modules are re-exported for tests and the editor.
import { createRpg, rpgConfig, freshState, computeBounds, itemLabel } from './engine.js';
import { createRpgHud } from '../../ui/rpg/hud.js';
import * as stats from './data/stats.js';
import * as items from './data/items.js';
import * as loot from './data/loot.js';
import * as quests from './data/quests.js';
import * as skills from './data/skills.js';
import * as companions from './data/companions.js';
import * as gives from '../../ui/rpg/gives.js';
import { buildEditor, renderEnemySection, enemySummary } from '../../ui/rpg/editor.js';

export const id = 'rpg';
export function install(ctx, world) {
  const rpg = createRpg(ctx, world);
  try { rpg.ui = createRpgHud(ctx, rpg); } catch (e) { console.error('[rpg] hud', e); rpg.ui = null; }
  return rpg;
}
export { createRpg, rpgConfig, freshState, computeBounds, itemLabel, stats, items, loot, quests, skills, companions, gives, buildEditor, renderEnemySection, enemySummary };
export default { id, install };
