// The one order every setting follows: game, then level, then area, then zone, then rule or event. The later one wins.
// This file does the first three steps, once, on the copy of the level that is about to be played, so code that runs in play reads
// plain ctx.level.settings / ctx.level.ext and never has to ask where a value came from. Zones and rules act later, while playing.
//
//   giveGame(level, game)  pours what the whole game sets into the level (GameRunner for a game, App for the editor's Play)
//   settle(level)          area on top of level on top of game; changes `level` and returns it. Once: level.ext.settled marks a play copy
//   belowOf(level, game)   the settings a level or area sits on: what it would use if it set nothing itself (editor labels, "back to")
//   settingsOf(level, game) what is in force right now, without touching the level (editor panels, the sky behind the editor)
//
// "The level" of a level with areas is its main area (the same reading as play/player/moveset.js). An area made from now on carries
// settings.inherit = 'level': a setting it does not have is the level's. An area may also turn off something the level has; that is
// stored as null. Areas from older levels have no `inherit` and keep standing alone.
import { balance } from './Balance.js';
import { room, rooms, currentRoom } from './Areas.js';
import { mergeSystems } from './systemsRecord.js';
import { mergeSpecies, speciesIn } from '../parts/speciesRules.js';
import { gameDying, mergeDying, ownDying } from './dying.js';
import { mergeWardrobe, waysIn } from './wardrobeRecord.js';
import { mergeWeapons, cleanWeapons } from './weaponsRecord.js';
import { cleanComeBack, mergeComeBack } from '../play/deathRule.js';

const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// what one game can set for all its levels, and stays a plain level setting in each of them ('' = not set)
export const GAME_SETTINGS = ['look', 'hero', 'costume', 'time', 'onDeath', 'coinBonus', 'health', 'levels', 'stats', 'skills', 'map', 'enemyLevel'];
// These belong to the place they are set in. An area never picks up a second copy of the level's goals, and the level's Death Zone is
// drawn around the level's own ground: in a cave below it, it would be deadly.
export const PLACE = new Set(['objectives', 'objectiveMode', 'deathZones', 'killY']);
const OWN = new Set(['inherit', 'systems', 'wardrobe', 'weapons', 'species', 'goals', 'quests', 'dying', 'comeBack', 'furniture', 'pieces', ...PLACE]); // furniture, pieces: version stamps (systems/furniture.js, systems/pieceEra.js), not settings
const INHERIT_EXT = ['view', 'rpg', 'quest', 'puzzle'];
const unset = (v) => v === undefined || v === '';
// the three ways a level can already say what time it is (settings.time is the new one)
const HAS_TIME = (s) => !!(s?.time || s?.clock || s?.calendar);

const stored = (x) => (x?.min ? { parts: (x.min.t || []).map((type) => ({ type })), ext: x.min.x } : x?.level || x); // enough of a stored level to see its pieces and rules
const everyArea = (l) => [l, ...rooms(l).map((r) => r.level).filter(Boolean)];
// hub: lives that each level hands out again are not lost in a hub (its own setting still counts)
export function giveGame(level, game, hub = false) {
  const o = game?.options; if (!o) return level;
  const ext = (level.ext ??= {});
  const own = {}; for (const k of GAME_SETTINGS) if (!unset(o[k])) own[k] = clone(o[k]);
  if (isObj(o.systems) && Object.keys(o.systems).length) own.systems = clone(o.systems);
  if (isObj(o.wardrobe) && Object.keys(o.wardrobe).length) own.wardrobe = clone(o.wardrobe);
  const weapons = cleanWeapons(o.weapons); if (weapons) own.weapons = weapons;
  for (const k of ['species', 'goals', 'quests']) if (isObj(o[k]) && Object.keys(o[k]).length) own[k] = clone(o[k]);
  const back = cleanComeBack(o.comeBack); if (back) own.comeBack = back;
  const dying = gameDying(o); if (hub && dying?.per !== 'game') delete dying?.lives; if (dying) own.dying = dying;
  if (Object.keys(own).length) ext.gameSettings = own; else delete ext.gameSettings;
  ext.gameRules = { playerChanges: o.playerChanges === true };
  const ways = waysIn(...Object.values(game.levels || {}).flatMap((x) => everyArea(stored(x)))); if (ways.rooms || ways.events) ext.gameWays = ways;
  if (o.player) ext.gamePlayer = clone(o.player);
  if (o.obstruction) ext.gameObstruction = o.obstruction;
  if (o.achievements?.length) ext.gameAchievements = clone(o.achievements); // game/achievements.js
  if (o.balance) ext.balance = balance(o.balance);
  if (o.evolutions) (ext.battle ??= {}).evolutions = clone(o.evolutions);
  if (o.learnsets) (ext.battle ??= {}).learnsets = clone(o.learnsets);
  return level;
}

// the level's main area while another area is open and asked to follow it
export function mainArea(level) {
  if (level?.settings?.inherit !== 'level') return null;
  const main = rooms(level).find((r) => r.id === 'main') || rooms(level)[0];
  return main && main.id !== currentRoom(level) ? main.level || null : null;
}
function under(settings, base) {
  const out = { ...settings };
  for (const [k, v] of Object.entries(base || {})) if (!OWN.has(k) && unset(out[k]) && v != null && !(k === 'time' && HAS_TIME(settings))) out[k] = v;
  return out;
}
// '' in an area or level means the same as nothing: "whatever is below"
export function belowOf(level, game = level?.ext?.gameSettings) {
  const main = mainArea(level), out = main?.ext?.settled ? { ...main.settings } : under(main?.settings || {}, game);
  out.systems = mergeSystems(game?.systems, main);
  out.wardrobe = main?.ext?.settled ? { ...main.settings.wardrobe } : mergeWardrobe(game?.wardrobe, main?.settings?.wardrobe); // outfits and clothes join
  out.weapons = mergeWeapons(game?.weapons, main?.settings?.weapons);
  for (const k of ['species', 'goals', 'quests']) out[k] = mergeSpecies(game?.[k], main?.settings?.[k]);
  const back = main?.ext?.settled ? main.settings.comeBack : mergeComeBack(game?.comeBack, main?.settings); if (back) out.comeBack = { ...back }; else delete out.comeBack;
  out.dying = main?.ext?.settled ? { ...main.settings.dying } : mergeDying(game?.dying, main && ownDying(main));
  return out;
}
export function settingsOf(level, game = level?.ext?.gameSettings) {
  const own = level?.settings || {}, below = belowOf(level, game), out = under(own, below);
  for (const k in out) if (out[k] === null) delete out[k];
  const systems = mergeSystems(below.systems, level);
  if (Object.keys(systems).length) out.systems = systems; else delete out.systems;
  const wardrobe = mergeWardrobe(below.wardrobe, own.wardrobe); if (Object.keys(wardrobe).length) out.wardrobe = wardrobe; else delete out.wardrobe;
  const weapons = mergeWeapons(below.weapons, own.weapons); if (Object.keys(weapons).length) out.weapons = weapons; else delete out.weapons;
  for (const k of ['species', 'goals', 'quests']) { const all = mergeSpecies(below[k], own[k]); if (Object.keys(all).length) out[k] = all; else delete out[k]; }
  const back = mergeComeBack(below.comeBack, own); if (back) out.comeBack = back; else delete out.comeBack; // choosing one of the two presets again fills in every kind (play/deathRule.js)
  const dying = mergeDying(below.dying, ownDying(level, mainArea(level) ? 'area' : 'level')); if (Object.keys(dying).length) out.dying = dying; else delete out.dying;
  delete out.inherit; return out;
}
export function settle(level) {
  if (level.ext?.settled) return level; // done: a second pass would bring back what a null just turned off
  const main = mainArea(level), ways = waysIn(...everyArea(level)); if (ways.rooms || ways.events) (level.ext ??= {}).gameWays = { rooms: ways.rooms || !!level.ext.gameWays?.rooms, events: ways.events || !!level.ext.gameWays?.events };
  level.settings = clone(settingsOf(level)); if (level.settings.species) level.settings.species = speciesIn(level.settings.species, level);
  const empty = (v) => v == null || (isObj(v) && !Object.keys(v).length);
  if (main?.ext) for (const k of INHERIT_EXT) if (empty(level.ext?.[k]) && !empty(main.ext[k])) (level.ext ??= {})[k] = clone(main.ext[k]);
  if (!empty(main?.ext?.tables)) (level.ext ??= {}).tables = { ...clone(main.ext.tables), ...level.ext.tables }; // loot tables with a name are shared with every room
  (level.ext ??= {}).settled = true; return level;
}
// the game's own values in the shape belowOf() takes, for the editor (which has the game, not a play copy)
export const gameSettings = (game) => (game ? giveGame({}, game).ext.gameSettings : undefined);
