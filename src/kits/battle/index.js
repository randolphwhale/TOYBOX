// Wave 3 kit 'battle' entry (chunk assets/kit-battle.js). Contract: CONTRACTS3.md section 17.
// install(ctx, world) runs once per World build (and again after a restart) when the level uses this kit; it returns the battle
// world service (world/service.js), stored at ctx.kits.battle and also at ctx.battle (rules' startBattle action and the camera's
// battle mode read ctx.battle). Parts in src/parts/kit_battle.js reach everything through ctx.kits.battle only:
//   B.start(spec) · B.givePet · B.healParty · B.pickStarter · B.openParty · B.openStorage · B.register(kind, entity)
//   B.zoneController(entity) / B.trainerController(entity) (world/overworld.js) · B.buildPet(species, opts) (procedural model)
//   B.engine (the full rules engine API, engine/index.js)
import { createBattleWorld } from './world/service.js';
import { attachOverworld } from './world/overworld.js';
import { buildPet, animatePet, disposePet } from './world/petModel.js';
export const id = 'battle';
export function install(ctx, world) {
  let B = null;
  try { B = createBattleWorld(ctx, world); } catch (e) { console.error('[battle] install', e); return { id }; }
  try { attachOverworld(ctx, B); } catch (e) { console.error('[battle] overworld', e); }
  B.buildPet = (species, o = {}) => { const sp = B.speciesFor(species); return sp && ctx.kit ? buildPet(ctx.kit, sp, o) : null; };
  B.animatePet = animatePet; B.disposePet = disposePet;
  ctx.battle = B;
  try { ctx.registerSystem?.({ name: 'battle', update: (dt) => B.update(dt), frameUpdate: (dt) => B.frameUpdate(dt), dispose: () => B.dispose() }, { phase: 'post', name: 'battle', builtin: true }); } catch (e) { console.error('[battle] system', e); }
  return B;
}
export default { id, install };

import * as engine from './engine/index.js';
import { resolveEncounters } from './world/overworld.js';
export function previewEncounters(props, clock, weather, flags) {
  const speciesFor = id => engine.SPECIES_LIST.find(s => [s.id, s.name].some(v => String(v).toLowerCase() === String(id).toLowerCase()));
  const result = resolveEncounters({ engine, speciesFor }, props, clock, weather, flags);
  const weights = new Map();
  let sum = 0;
  for (const row of result.table) {
    sum += row.weight; weights.set(row.species, (weights.get(row.species) || 0) + row.weight);
  }
  result.odds = Array.from(weights, ([species, weight]) => speciesFor(species).name + ' ' + +(100 * weight / sum).toFixed(1) + '%');
  return result;
}
