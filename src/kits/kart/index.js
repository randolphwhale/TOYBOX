// Wave 3 kit 'kart' entry (chunk assets/kit-kart.js). Contract: CONTRACTS3.md section 17; race layer: W3-03, track + physics: W3-02.
// install(ctx, world) runs once per World build when the level uses this kit and returns ctx.kits.kart:
//   { id, race (KartRace service, also ctx.race), track (W3-02 track service or null), physics (W3-02 physics or null),
//     make(kind, part, ctx) (entity factory used by src/parts/kit_kart_race.js: 'rival'), boxes [item box entities],
//     data (items, personalities, classes, cups), giveItem(id), ruleAction(verb, args), lapOf(kart), onLap(fn) -> off }
// The race layer registers one 'post' system (after the player, so it can hold karts on the grid, tow them and apply hits)
// with a frameUpdate for the HUD. Kart rule vocabulary (triggers kartLap / kartFinish / ... and actions kartGiveItem / ...) is
// registered by src/parts/kit_kart_race.js at module load, so the editor's rule cards know it without loading this chunk.
import { KartRace } from './race/race.js';
import { RivalKart } from './race/rival.js';
import * as DATA from './race/data.js';
import { trackFromPoints, RaceTrack } from './race/track.js';
import { handleFor } from './race/kartHandle.js';
import { bandFor, bandWeights } from './race/items.js';
import { resetGp, allSessions } from './race/gp.js';
// W3-02 modules (track pieces + kart physics). Each may export install(ctx, world, kit) -> service.
import * as TRACKMOD from './track/index.js';
import * as PHYSMOD from './physics/index.js';
const PHYSICS = PHYSMOD;
const TRACK = TRACKMOD;
function trackService(ctx, world, kit) {
  if (typeof TRACK.install === 'function') return TRACK.install(ctx, world, kit);
  const get = () => { try { return TRACK.trackFor(ctx)?.ensure() || null; } catch (e) { console.warn('[kart] track bake', e); return null; } };
  return { module: TRACK, getTrack: get, trackFor: () => TRACK.trackFor(ctx) };
}

export const id = 'kart';
export { DATA, trackFromPoints, RaceTrack, handleFor, bandFor, bandWeights, resetGp, allSessions, KartRace };

export function install(ctx, world) {
  const kit = { id, data: DATA, boxes: [], track: null, physics: null, race: null };
  try { kit.track = trackService(ctx, world, kit); } catch (e) { console.error('[kart] track install', e); }
  try { kit.physics = PHYSICS?.install?.(ctx, world, kit) ?? (PHYSICS && Object.keys(PHYSICS).length ? PHYSICS : null); } catch (e) { console.error('[kart] physics install', e); }
  const race = new KartRace(ctx, kit); kit.race = race;
  if (!ctx.race) ctx.race = race; // startRace rule action + camera kart framing read ctx.race
  kit.make = (kind, part, c) => { if (kind === 'rival') return new RivalKart(part, c || ctx); return null; };
  kit.giveItem = (itemId) => race.giveItem(race.playerRec, itemId);
  kit.ruleAction = (verb, a) => race.ruleAction(verb, a || {});
  // Wave 4 lap hook (docs/HOOKS3.md w4_fold / w4_dune / w4_carni): lapOf(kart) -> current lap (0 = not racing); onLap(fn({kart, racer,
  // lap, laps, lapTime, player})) -> unsubscribe. Also ctx.events 'kartLap' with the same payload (franchise pieces refold per lap).
  kit.lapOf = (k) => race.lapOf(k);
  kit.onLap = (fn) => { try { return ctx.events?.on?.('kartLap', fn) || (() => {}); } catch (e) { return () => {}; } };
  const sys = { name: 'kartRace', update: (dt) => race.update(dt), frameUpdate: (dt) => race.frameUpdate(dt), dispose: () => { race.dispose(); if (ctx.race === race) ctx.race = null; } };
  try { ctx.registerSystem?.(sys, { phase: 'post', name: 'kartRace', pausable: true, builtin: true }); } catch (e) { console.error('[kart] register system', e); }
  return kit;
}
export default { id, install };
