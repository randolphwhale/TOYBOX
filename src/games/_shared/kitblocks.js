// W5a-INFRA (V3_WAVE5 1.3): thin emitters for kit `ext` blocks, one per editor panel, writing the same fields the panel writes
// (undefined values dropped, as every panel's setExt does). Kit owners (V3_WAVE5 section 11) extend this file through INFRA requests;
// the fields of each block are documented in the kit's index.js header (CONTRACTS3 17 / 19 / 21).
//   kitExt(L, kit, fields) -> block      level.ext[kit] = { ...existing, ...fields } (generic; L = a LevelBuilder)
//   useKits(L, kits[])                    level.settings.kits = { <kit>: true } (kit shelves for a level played outside a game)
//   kartRace(L, { laps, rivals, ...kart }) -> settings.race { laps, rivals } (+ ext.kart for the other fields)   (Race settings panel)
//   battleRoute(L, fields) -> ext.battle          cardClub(L, fields) -> ext.cards          homeVillage(L, fields) -> ext.home
//   rpgQuest(L, quest) -> pushes ext.rpg.quests   rpgSettings(L, fields) -> ext.rpg         challengeCourse(L, fields) -> ext.challenge
//   questRooms(L, { start, abilities, energy, ... }) -> ext.quest   viewPreset(L, preset, fields?) -> ext.view { preset, ... }
//   modeCard(L, cfg) -> ext.mode = the stored form (only what differs from the defaults; = packMode of src/packs/heads/mode.js)
//   puzzleRoom(L, { hud, undo, hints }) -> ext.puzzle
//   gameSystems(gameJson, { kart, battle, ... }) -> game.systems (kits on for every level of a game)
const clean = (o) => { const out = {}; for (const [k, v] of Object.entries(o || {})) if (v !== undefined) out[k] = v; return out; };
export function kitExt(L, kit, fields) { const e = L.ext(); e[kit] = { ...(e[kit] && typeof e[kit] === 'object' ? e[kit] : {}), ...clean(fields) }; return e[kit]; }
export function useKits(L, kits) { L.settings.kits = { ...(L.settings.kits || {}) }; for (const k of kits) L.settings.kits[k] = true; return L.settings.kits; }
export function kartRace(L, o = {}) {
  const { laps, rivals, ...rest } = o; L.settings.race = { ...(L.settings.race || {}), ...clean({ laps, rivals }) };
  if (Object.keys(clean(rest)).length) kitExt(L, 'kart', rest); return L.settings.race;
}
export const battleRoute = (L, f) => kitExt(L, 'battle', f);
export const cardClub = (L, f) => kitExt(L, 'cards', f);
export const homeVillage = (L, f) => kitExt(L, 'home', f);
export const rpgSettings = (L, f) => kitExt(L, 'rpg', f);
export function rpgQuest(L, quest) { const r = kitExt(L, 'rpg', {}); r.quests = [...(Array.isArray(r.quests) ? r.quests : []), { ...quest }]; return r.quests[r.quests.length - 1]; }
export const challengeCourse = (L, f) => kitExt(L, 'challenge', f);
export const questRooms = (L, f) => kitExt(L, 'quest', f);
export function viewPreset(L, preset, f = {}) { return kitExt(L, 'view', { preset, ...f }); }
export const puzzleRoom = (L, f) => kitExt(L, 'puzzle', f);

// mode card: a copy of the defaults table of src/packs/heads/mode.js (that module registers editor panels, so it cannot be imported
// here); dev/qa/g_builder.mjs checks modeCard(cfg) === packMode(cfg) for the presets.
const MODE_DEFAULTS = { win: 'classic', target: 20, time: 0, what: 'coin', medals: [50, 100, 160], sudden: true, lives: 0, rounds: 1, protect: false, spotted: 'off',
  combo: { on: false, window: 2.5, max: 5 }, beat: { on: false, key: 'attack', perfect: 0.07, good: 0.15 }, scoreVar: 'Score', rivalVar: 'Rival', currency: 'Gold', countIn: true, results: true, autoHud: true, title: '' };
export function modeCard(L, cfg = {}) {
  const D = MODE_DEFAULTS, o = {};
  for (const [k, v] of Object.entries(cfg)) {
    if (v === undefined) continue;
    if (k === 'combo' || k === 'beat') { const d = {}; for (const [kk, vv] of Object.entries(v || {})) if (vv !== D[k][kk]) d[kk] = vv; if (Object.keys(d).length) o[k] = d; }
    else if (k === 'medals') { if (v.join() !== D.medals.join()) o.medals = [...v]; }
    else if (v !== D[k]) o[k] = v;
  }
  if ((o.win === 'survive' || o.win === 'best') && !o.time) o.time = 120;
  const e = L.ext(); if (Object.keys(o).length) e.mode = o; else delete e.mode;
  return e.mode || null;
}
export function gameSystems(game, sys) { game.systems = { ...(game.systems || {}), ...clean(sys) }; return game.systems; }
