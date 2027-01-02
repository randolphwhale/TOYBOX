import {balance} from './Balance.js';
import { coinBonus } from '../core/coinBonus.js';
import { cleanHealth } from '../core/health.js';
import { cleanMap } from '../core/map.js';
import { cleanSkills, cleanStats } from '../core/stats.js';
import { cleanLevels } from '../core/levels.js';
import { wholeLevel } from '../systems/enemyLevels.js';
import { heroIdNow } from '../core/heroIds.js';
import {areaParts} from './Areas.js';
import {cleanMoveset} from '../play/player/moveset.js';
// Wave 1 Game-core stream (V1-09). A Game = several levels + front end + progression, playable as a whole (CONTRACTS3.md section 7).
// Stored one key per game, 'toybox.game.<id>', with an index under STORAGE_KEYS.games ('toybox.games.v1') = { [gameId]: { title, author,
// savedAt, levels, bytes } } (W5a-INFRA I2; the older single-key layout migrates on first read) and an in-memory fallback when
// localStorage throws. Levels inside `game` are already minified (LevelStore.minifyLevel), so no extra deflate step
// is needed for local storage; share codes (exportGameCode) are deflated.
//
// GameProject JSON (every field optional on input; validateGame fills defaults and drops malformed entries):
// { format:'toybox-game', v:1, id, title, author, cover?: <data url>,
//   titleScreen: { bg: levelId|null, logo: text, sub: text, style: LOGO_STYLES, color, color2, music: '', particles: 'none'|'leaves'|
//                  'snow'|'stars'|'confetti'|'bubbles', pressStart: true, prompt: 'Press Enter' },
//   worlds: [{ id, name, hub: levelId|null, levels: [levelId], select: 'hub'|'map'|'list'|'order', color, chain?: bool,
//              map?: { nodes: {[levelId]: [x 0..1, y 0..1]}, style: 'dot'|'flag'|'island'|'planet', bg } }],
//   levels: { [levelId]: { name, min: <minifyLevel(level)> } },
//   start: levelId | 'game:<levelId>#<entrance>' | null   (null = first world's hub, else its first level)
//   unlocks: [{ target: levelId|worldId, needs: { stars?, flag?: name|[names], cleared?: levelId|[ids], world?: worldId (all cleared),
//               got?: n (persistent collectibles), worldStars?: {world, n}, have?: {kind, n} (W5a I3 typed collectibles) } }]   (AND)
//   levels[id] also: blurb?: text, medals?: { gold, silver, bronze } (seconds)   (W5a I5: door card, LevelClear, challenge kit)
//   rev?: integer (W5a: bumped when a release changes $pids; built-in games)   options.assist?: { extraHearts, slowClock, skipAfter } (I6)
//   systems: { rpg?, battle?, cards?, home?, kart?, challenge? }   opt-in kits (truthy = enabled; an object holds that kit's settings)
//   story: { dialogues: {}, cutscenes: {}, intro: [{ text, who? }], outro: [{ text, who? }] }  game-wide; levels may carry their own
//   credits: { sections: [{ title, names: [] }], after: levelId|null }  (after = the finale; default: last level of the last world)
//   options: { dying?: what a death costs, lives included (dying.js), onFinish: 'credits'|'roam', savesWhen: 'clear+hub'|'clear'|'always' }
//     + look, hero, costume, time, systems (rows of systemsRecord.js), wardrobe (wardrobeRecord.js): the same settings a level has, for every level that sets none
//     + playerChanges: true = players may change mutators and hero (absent = off)
//   collectibles: [{ id, label, icon, color, perLevel }]   (labels for the HUD / cards; 'stars' always exists)
//   saveSlots: 1..3 (0 = arcade, no saving) }
//
// Level ids are short strings ([A-Za-z0-9_-]); a world's hub level is not listed in its `levels`.
// Stars: clearing a level earns its clear star; each `bonus_star` part (with a $pid) earns one more (levelStats().starsMax).
//
// API (CONTRACTS3 signatures kept; additions marked +):
// emptyGame(title?) -> GameProject
// validateGame(json|string) -> { ok, errors[], game }   never throws
// getLevel(game, levelId) -> level JSON | null (unminified, validated);  putLevel(game, levelId, level) -> game
// listGames(), loadGame(id), saveGame(game), deleteGame(id), exportGameCode(game), importGameCode(text)   (fx_share: v2 codes, see src/core/share)
// + I2: gameBytes(game), storageLeft() -> {used, quota, free, reachable}, canStore(game) -> {ok, need, free, reachable}, GAME_KEY_PREFIX
//   saveGame refuses a built-in game (game.builtin: read-only, edit a copy)
// + newGameId(), duplicateGame(game, {title}) -> copy with a fresh id;  addLevelToGame(game, level, {worldId, name, asHub, id}) -> levelId
// + makeGame({ title, author, levels: {[id]: level}, worlds, ... }) -> validated GameProject (levels given as plain JSON)
// + levelIds(game), allLevelIds(game) (incl. hubs), worldOf(game, levelId), findWorld(game, worldId), isHub(game, levelId)
// + levelStats(game, levelId) -> { name, pids[], stars: [pids of bonus stars], starsMax, entrances[], hasGoal }   (cached per game.levels entry)
// + gameTotals(game) -> { levels, starsMax, pidsMax }
// + needsMet(game, save, needs) -> bool;  describeNeeds(game, needs, save?) -> 'Needs 3 ★' style text (empty when none)
// + isUnlocked(game, save, id) -> bool (levelId or worldId);  lockReason(game, save, id) -> text|''
// + startTarget(game) -> 'game:<id>#<entrance>' resolved default start;  nextLevel(game, levelId) -> levelId|null
// + finaleLevel(game) -> levelId|null;  completion(game, save) -> 0..1
// + gameDoctor(game) -> [{ level?, msg, severity:'error'|'warn' }]   (quick structural checks; the editor's Doctor builds on it)
// + W5a I3: kindOf(part) ($kind or def.collectible), setDefLookup(getDef), gotByKind(save, levelId?) -> {kind: n}, collectibleOf(game, kind)
//   levelStats(...) also gives starList [{pid, label, hidden}], kinds {kind: [pids]}, blurb, medals
import { STORAGE_KEYS } from '../core/constants.js';
import { cleanRows } from './systemsRecord.js';
import { gameDying } from './dying.js';
import { cleanWeapons } from './weaponsRecord.js';
import { cleanAchievements, joinAchievements, levelAchievements, withoutAchievements } from './achievements.js';
import { DEATH_RULES, cleanComeBack } from '../play/deathRule.js';
import { eachInside } from '../parts/insideRules.js';
import { cleanGoals, cleanQuests } from '../core/goals.js';
import { cleanSpecies, mergeSpecies, asSpecies } from '../parts/speciesRules.js';
import { cleanWardrobe } from './wardrobeRecord.js';
import { LevelStore, minifyLevel, unminifyLevel } from '../core/LevelStore.js';
import { readShare, exportGame as shareExportGame, ShareError } from '../core/share/index.js';

export const LOGO_STYLES = ['chunky', 'rounded', 'neon', 'carved', 'paper', 'stencil', 'storybook', 'pixel'];
export const TITLE_PARTICLES = ['none', 'leaves', 'snow', 'stars', 'confetti', 'bubbles'];
export const WORLD_SELECT = ['hub', 'map', 'list', 'order'];
export const MAP_STYLES = ['dot', 'flag', 'island', 'planet'];
export const KITS = ['rpg', 'battle', 'cards', 'home', 'kart', 'challenge', 'quest', 'view', 'mode', 'puzzle']; // W5a I1: + quest
export const STAR_TYPES = ['bonus_star'];          // parts that add a persistent star to their level
export const ENTRY_TYPE = 'entry_point';
export const WORLD_COLORS = [0x4fb4ff, 0x52c76a, 0xff9a2e, 0x9b6bff, 0xff5a7a, 0x2ec4b6, 0xffc61a, 0x7a8cff];

// W5a-INFRA I2: one localStorage key per game ('toybox.game.<id>' = the GameProject JSON) and a small index in 'toybox.games.v1'
// ({ [id]: { title, author, savedAt, levels, bytes } }), so a big game (a 60-level copy) cannot take the whole list down with it.
// The pre-I2 layout ({ [id]: { game, title, ... } } in the index) migrates on first read (each game moves to its own key; an entry
// whose move fails keeps its game inline). The session copies (mem) win once they exist (S4 sweep rule: after a refused write the disk
// holds the OLDER copy).
export const GAME_KEY_PREFIX = 'toybox.game.';
const mem = { index: null, games: new Map(), dirty: new Set() };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => { try { return structuredClone(v); } catch (e) { return JSON.parse(JSON.stringify(v)); } };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) {} };
function readIndex() {
  if (mem.index) return mem.index;
  let o = {}; try { const p = JSON.parse(lsGet(STORAGE_KEYS.games) || '{}'); if (isObj(p)) o = p; } catch (e) { o = {}; }
  let moved = false;
  for (const [id, v] of Object.entries(o)) {
    if (!isObj(v)) { delete o[id]; moved = true; continue; }
    if (isObj(v.game)) { // pre-I2 entry: move the game to its own key
      mem.games.set(id, v.game);
      if (lsSet(GAME_KEY_PREFIX + id, JSON.stringify(v.game))) { const { game, ...rest } = v; o[id] = rest; moved = true; }
    }
  }
  mem.index = o; if (moved) lsSet(STORAGE_KEYS.games, JSON.stringify(o));
  return o;
}
const writeIndex = () => lsSet(STORAGE_KEYS.games, JSON.stringify(mem.index));
function readGameJSON(id) {
  if (mem.games.has(id)) return mem.games.get(id);
  const idx = readIndex(); if (mem.games.has(id)) return mem.games.get(id);
  let g = null; try { g = JSON.parse(lsGet(GAME_KEY_PREFIX + id) || 'null'); } catch (e) { g = null; }
  if (!isObj(g) && isObj(idx[id]?.game)) g = idx[id].game;
  if (isObj(g)) mem.games.set(id, g); return isObj(g) ? g : null;
}
// bytes a game takes in localStorage (UTF-16: 2 bytes a character) and the rough room left (Library storage meter, I2)
export const STORAGE_QUOTA_BYTES = 5 * 1024 * 1024;
export function gameBytes(game) { try { return (JSON.stringify(game).length + GAME_KEY_PREFIX.length + String(game?.id || '').length) * 2; } catch (e) { return 0; } }
export function storageLeft() {
  let used = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) used += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch (e) { return { used: 0, quota: STORAGE_QUOTA_BYTES, free: 0, reachable: false }; }
  return { used, quota: STORAGE_QUOTA_BYTES, free: Math.max(0, STORAGE_QUOTA_BYTES - used), reachable: true };
}
// will `game` fit? (a game already stored only needs the growth) -> { ok, need, free, reachable }
export function canStore(game) {
  const s = storageLeft(); const old = game?.id ? (lsGet(GAME_KEY_PREFIX + game.id) || '').length * 2 : 0;
  const need = Math.max(0, gameBytes(game) - old); return { ok: s.reachable && need <= s.free, need, free: s.free, reachable: s.reachable };
}
const newId = (p = 'g') => p + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); // determinism-ok: save metadata
const str = (v, d = '') => (typeof v === 'string' ? v : d);
const cleanId = (v) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() ? String(v).trim().replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 48) : null;
const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);

export function emptyGame(title = 'My Game') {
  return { format: 'toybox-game', v: 1, id: newId(), title, author: '', cover: null,
    titleScreen: { bg: null, logo: title, sub: '', style: 'chunky', color: 0xffc61a, color2: 0xff5a7a, music: '', particles: 'stars', pressStart: true, prompt: 'Press Enter' },
    worlds: [], levels: {}, start: null, unlocks: [], systems: {}, story: { dialogues: {}, cutscenes: {}, intro: [], outro: [] },
    credits: { sections: [], after: null }, options: { onFinish: 'credits', savesWhen: 'clear+hub' }, collectibles: [], saveSlots: 3 };
}

function normPages(v) { return arr(v).map((p) => (typeof p === 'string' ? { text: p } : isObj(p) && typeof p.text === 'string' ? { text: p.text, who: str(p.who) || undefined } : null)).filter(Boolean); }
function normNeeds(n, errors, where) {
  if (!isObj(n)) return {};
  const o = {};
  if (Number.isFinite(+n.stars) && +n.stars > 0) o.stars = Math.round(+n.stars);
  if (Number.isFinite(+n.got) && +n.got > 0) o.got = Math.round(+n.got);
  const fl = arr(n.flag).map((f) => str(f).trim()).filter(Boolean); if (fl.length) o.flag = fl.length === 1 ? fl[0] : fl;
  const cl = arr(n.cleared).map(cleanId).filter(Boolean); if (cl.length) o.cleared = cl.length === 1 ? cl[0] : cl;
  if (cleanId(n.world)) o.world = cleanId(n.world);
  if (isObj(n.have) && cleanId(n.have.kind) && +n.have.n > 0) o.have = { kind: cleanId(n.have.kind), n: Math.round(+n.have.n) }; // W5a I3
  if (isObj(n.worldStars) && cleanId(n.worldStars.world) && +n.worldStars.n > 0) o.worldStars = { world: cleanId(n.worldStars.world), n: Math.round(+n.worldStars.n) };
  if (!Object.keys(o).length && Object.keys(n).length) errors.push(`${where}: no usable requirement`);
  return o;
}

// options that hold for every level until a level says otherwise (game/forPlay.js giveGame)
function wholeGame(op) {
  const o = {};
  if (op.look === 'console' || op.look === 'handheld') o.look = op.look;
  for (const k of ['hero', 'costume']) if (typeof op[k] === 'string' && op[k]) o[k] = k === 'hero' ? heroIdNow(op[k]).slice(0, 60) : op[k].slice(0, 60);
  if (isObj(op.time) && Object.keys(op.time).length) o.time = clone(op.time);
  if (isObj(op.coinBonus)) { const b = coinBonus(op); if (b.give !== 'channel') delete b.channel; o.coinBonus = b; }
  const health = isObj(op.health) && cleanHealth(op.health); if (health) o.health = health;
  const grow = cleanLevels(op.levels); if (grow) o.levels = grow; const st = cleanStats(op.stats), sk = cleanSkills(op.skills); if (st) o.stats = st; if (sk) o.skills = sk; const mp = cleanMap(op.map); if (mp) o.map = mp;
  const foes = wholeLevel(op.enemyLevel); if (foes) o.enemyLevel = foes;
  const rows = cleanRows(op.systems); if (Object.keys(rows).length) o.systems = rows;
  const wardrobe = cleanWardrobe(op.wardrobe); if (wardrobe) o.wardrobe = wardrobe;
  const weapons = cleanWeapons(op.weapons); if (weapons) o.weapons = weapons;
  const species = cleanSpecies(op.species); if (species) o.species = species; const goals = cleanGoals(op.goals), quests = cleanQuests(op.quests); if (goals) o.goals = goals; if (quests) o.quests = quests;
  if (DEATH_RULES.includes(op.onDeath)) o.onDeath = op.onDeath;
  const back = cleanComeBack(op.comeBack); if (back) o.comeBack = back;
  const dying = gameDying(op); if (dying) o.dying = dying; // options.lives of older games is read here too
  if (op.playerChanges === true) o.playerChanges = true;
  const achievements = cleanAchievements(op.achievements); if (achievements.length) o.achievements = achievements;
  return o;
}
export function validateGame(json) {
  let src = json; const errors = [];
  if (typeof src === 'string') { try { src = JSON.parse(src); } catch (e) { return { ok: false, errors: ['Not valid JSON'], game: emptyGame() }; } }
  if (!isObj(src) || src.format !== 'toybox-game') return { ok: false, errors: ['Not a Toybox game'], game: emptyGame() };
  const base = emptyGame(str(src.title, 'My Game').trim() || 'My Game');
  const g = { ...base, ...clone(src) };
  g.format = 'toybox-game'; g.v = 1; g.id = cleanId(g.id) || base.id; g.title = str(g.title, base.title).trim() || 'My Game'; g.author = str(g.author).slice(0, 80);
  // levels
  const levels = {};
  if (isObj(g.levels)) for (const [rawId, e] of Object.entries(g.levels)) {
    const id = cleanId(rawId); if (!id) { errors.push(`level "${rawId}": bad id`); continue; }
    if (!isObj(e) || !(isObj(e.min) || isObj(e.level))) { errors.push(`level ${id}: no level data`); continue; }
    levels[id] = e.min ? { name: str(e.name, str(e.min.n, id)), min: e.min } : { name: str(e.name, str(e.level.name, id)), min: minifyLevel(LevelStore.validate(e.level).level) };
    // W5a I5: mission framing (door card, LevelClear; the challenge kit reads medals)
    if (typeof e.blurb === 'string' && e.blurb.trim()) levels[id].blurb = e.blurb.trim().slice(0, 240);
    if (isObj(e.medals)) { const m = {}; for (const k of ['maker', 'gold', 'silver', 'bronze']) if (Number.isFinite(+e.medals[k]) && +e.medals[k] > 0) m[k] = Math.round(+e.medals[k] * 100) / 100; if (Object.keys(m).length) levels[id].medals = m; }
  }
  g.levels = levels;
  const has = (id) => !!id && id in levels;
  // worlds
  const worlds = []; const seenW = new Set(); const placed = new Set();
  for (const [i, w] of (Array.isArray(g.worlds) ? g.worlds : []).entries()) {
    if (!isObj(w)) { errors.push(`world ${i + 1}: not an object`); continue; }
    let id = cleanId(w.id) || 'w' + (i + 1); while (seenW.has(id)) id += '_'; seenW.add(id);
    const hub = has(cleanId(w.hub)) ? cleanId(w.hub) : null; if (w.hub && !hub) errors.push(`world ${id}: hub "${w.hub}" is not a level of this game`);
    const lv = []; for (const l of arr(w.levels)) { const lid = cleanId(l); if (!has(lid)) { errors.push(`world ${id}: level "${l}" missing`); continue; } if (lid === hub || lv.includes(lid)) continue; lv.push(lid); placed.add(lid); }
    if (hub) placed.add(hub);
    const select = WORLD_SELECT.includes(w.select) ? w.select : hub ? 'hub' : 'map';
    const map = isObj(w.map) ? { nodes: isObj(w.map.nodes) ? Object.fromEntries(Object.entries(w.map.nodes).filter(([k, v]) => Array.isArray(v) && v.length >= 2 && v.every(Number.isFinite)).map(([k, v]) => [k, [Math.min(1, Math.max(0, v[0])), Math.min(1, Math.max(0, v[1]))]])) : {}, style: MAP_STYLES.includes(w.map.style) ? w.map.style : 'dot', bg: str(w.map.bg) } : { nodes: {}, style: 'dot', bg: '' };
    worlds.push({ id, name: str(w.name, `World ${worlds.length + 1}`).trim() || `World ${worlds.length + 1}`, hub, levels: lv, select, color: Number.isFinite(+w.color) ? +w.color : WORLD_COLORS[worlds.length % WORLD_COLORS.length], chain: w.chain === undefined ? select !== 'hub' : !!w.chain, map });
  }
  // levels not in any world: a single implicit world keeps the game playable
  const loose = Object.keys(levels).filter((id) => !placed.has(id));
  if (loose.length) { if (worlds.length) worlds[worlds.length - 1].levels.push(...loose); else worlds.push({ id: 'w1', name: 'World 1', hub: null, levels: loose, select: 'map', color: WORLD_COLORS[0], chain: true, map: { nodes: {}, style: 'dot', bg: '' } }); }
  g.worlds = worlds;
  // start
  const st = str(g.start).trim(); const sm = /^game:([^#\s]+)/.exec(st);
  g.start = st && has(cleanId(sm ? sm[1] : st)) ? st : null; if (st && !g.start) errors.push(`start "${st}" is not a level of this game`);
  // unlocks
  const targets = new Set([...Object.keys(levels), ...worlds.map((w) => w.id)]);
  g.unlocks = (Array.isArray(g.unlocks) ? g.unlocks : []).map((u, i) => {
    if (!isObj(u) || !targets.has(cleanId(u.target))) { errors.push(`unlock ${i + 1}: unknown target`); return null; }
    return { target: cleanId(u.target), needs: normNeeds(u.needs, errors, `unlock ${i + 1}`) };
  }).filter((u) => u && Object.keys(u.needs).length);
  // title screen
  const ts = isObj(g.titleScreen) ? g.titleScreen : {}; const bt = base.titleScreen;
  g.titleScreen = { bg: has(cleanId(ts.bg)) ? cleanId(ts.bg) : null, logo: str(ts.logo, g.title).trim() || g.title, sub: str(ts.sub), style: LOGO_STYLES.includes(ts.style) ? ts.style : bt.style,
    color: Number.isFinite(+ts.color) ? +ts.color : bt.color, color2: Number.isFinite(+ts.color2) ? +ts.color2 : bt.color2, music: str(ts.music),
    particles: TITLE_PARTICLES.includes(ts.particles) ? ts.particles : bt.particles, pressStart: ts.pressStart !== false, prompt: str(ts.prompt, bt.prompt) || bt.prompt };
  // systems, story, credits, options
  const sys = {}; if (isObj(g.systems)) for (const [k, v] of Object.entries(g.systems)) if (v) sys[k] = isObj(v) ? v : true; g.systems = sys;
  const so = isObj(g.story) ? g.story : {};
  g.story = { ...so, dialogues: isObj(so.dialogues) ? so.dialogues : {}, cutscenes: isObj(so.cutscenes) ? so.cutscenes : {}, intro: normPages(so.intro), outro: normPages(so.outro) };
  const cr = isObj(g.credits) ? g.credits : {};
  g.credits = { sections: (Array.isArray(cr.sections) ? cr.sections : []).filter(isObj).map((s) => ({ title: str(s.title), names: arr(s.names).map((n) => str(n)).filter(Boolean) })), after: has(cleanId(cr.after)) ? cleanId(cr.after) : null };
  const op = isObj(g.options) ? g.options : {};
  g.options = { ...wholeGame(op), ...(['auto','outline','opaque'].includes(op.obstruction)?{obstruction:op.obstruction}:{}), ...(cleanMoveset(op.player)?{player:cleanMoveset(op.player)}:{}), ...(isObj(op.balance)?{balance:balance(op.balance)}:{}), ...(isObj(op.evolutions)?{evolutions:structuredClone(op.evolutions)}:{}), ...(Array.isArray(op.threads?.scenes)?{threads:structuredClone(op.threads)}:{}), ...(isObj(op.learnsets)?{learnsets:structuredClone(op.learnsets)}:{}), allowMakerPins: op.allowMakerPins === true, ...(op.memory&&typeof op.memory==="object"?{memory:structuredClone(op.memory)}:{}), onFinish: op.onFinish === 'roam' ? 'roam' : 'credits', savesWhen: ['clear+hub', 'clear', 'always'].includes(op.savesWhen) ? op.savesWhen : 'clear+hub' };
  // lists of single levels that came in here (an older file, levels given as stored data): the game keeps them
  for (const e of Object.values(levels)) {
    const l = { ext: e.min?.x }, own = levelAchievements(l); if (!own.length) continue;
    g.options.achievements = joinAchievements(g.options.achievements, own); e.min = { ...e.min, x: withoutAchievements(l).ext };
  }
  // W5a I6: what the game OFFERS (players switch it on per save in Settings; off by default): extra hearts, a slower level clock,
  // "Helping Hand: skip this level" after `skipAfter` failures in one level (0 = never)
  if (isObj(op.assist)) { const a = op.assist; const as = { extraHearts: Math.max(0, Math.min(5, Math.round(+a.extraHearts || 0))), slowClock: !!a.slowClock, skipAfter: Math.max(0, Math.min(20, Math.round(+a.skipAfter || 0))) }; if (as.extraHearts || as.slowClock || as.skipAfter) g.options.assist = as; }
  if (g.rev != null) { if (Number.isFinite(+g.rev) && +g.rev >= 0) g.rev = Math.round(+g.rev); else delete g.rev; } // W5a: bumped when a release changes $pids
  g.collectibles = (Array.isArray(g.collectibles) ? g.collectibles : []).filter((c) => isObj(c) && cleanId(c.id)).map((c) => ({ id: cleanId(c.id), label: str(c.label, c.id), icon: str(c.icon, '◆'), color: Number.isFinite(+c.color) ? +c.color : 0x4fd1ff, perLevel: c.perLevel !== false }));
  g.saveSlots = Number.isFinite(+g.saveSlots) ? Math.max(0, Math.min(3, Math.round(+g.saveSlots))) : 3;
  g.cover = typeof g.cover === 'string' && g.cover.startsWith('data:image/') ? g.cover : null;
  if (!Object.keys(levels).length) errors.push('The game has no levels');
  return { ok: errors.length === 0, errors, game: g };
}

// ------------------------------------------------------------------ typed collectibles (W5a I3)
// A part counts toward collectible type K when its prop $kind is K (Game Board picker) or, without one, when its def says
// `collectible: 'K'`. GameProject stays registry-free: the play / editor side installs the def lookup with setDefLookup(getDef).
let defLookup = null;
export function setDefLookup(fn) { defLookup = typeof fn === 'function' ? fn : null; }
export function kindOf(part) {
  const k = part?.props?.$kind; if (typeof k === 'string' && k.trim()) return k.trim();
  if (!part?.props?.$pid && part?.props?.$pid !== 0) return null;
  try { const d = defLookup?.(part.type); return typeof d?.collectible === 'string' && d.collectible ? d.collectible : null; } catch (e) { return null; }
}
// -> { [kind]: n } of a save (all levels, or one)
export function gotByKind(save, levelId = null) {
  const s = sdata(save); const out = {};
  for (const [k, byLevel] of Object.entries(s.kinds || {})) { let n = 0; for (const [l, a] of Object.entries(byLevel || {})) if (levelId == null || l === levelId) n += Array.isArray(a) ? a.length : 0; out[k] = n; }
  return out;
}
export const collectibleOf = (game, kind) => (game?.collectibles || []).find((c) => c.id === kind) || { id: kind, label: String(kind).replace(/[_-]+/g, ' '), icon: '\u25c6', color: 0x4fd1ff, perLevel: true };

// W5a: a save from an older release of the game (data.rev !== game.rev) keeps its stars, flags and clears but drops $pids that no level
// has any more (got and kinds lists). Mutates and returns `data`. $pids are authored names, so this only bites on real renames.
export function reconcileSave(game, data) {
  if (!data || (data.rev ?? null) === (game?.rev ?? null)) return data;
  for (const [lid, list] of Object.entries(data.got || {})) { const s = levelStats(game, lid); if (!s) { delete data.got[lid]; continue; } const ok = new Set(s.pids); data.got[lid] = list.filter((p) => ok.has(String(p)) || /^auto\d+$/.test(String(p))); }
  for (const byL of Object.values(data.kinds || {})) for (const [lid, list] of Object.entries(byL || {})) { const g = new Set(data.got?.[lid] || []); byL[lid] = (list || []).filter((p) => g.has(p)); }
  data.rev = game?.rev ?? null; return data;
}

// ------------------------------------------------------------------ levels
const statsCache = new WeakMap();
export function getLevel(game, levelId) {
  const e = game?.levels?.[levelId]; if (!e) return null;
  try { return LevelStore.validate(e.min ? unminifyLevel(e.min) : e.level).level; } catch (err) { return null; }
}
export function putLevel(game, levelId, level) {
  const id = cleanId(levelId) || newId('l'), own = levelAchievements(level);
  if (own.length) (game.options ??= {}).achievements = joinAchievements(game.options.achievements, own); // a level of a game has no list of its own: the game has one for all its levels
  game.levels[id] = { name: level?.name || id, min: minifyLevel(withoutAchievements(level)) };
  return game;
}
// minified rows: [typeIndex, x, y, z, rot, yaw, sx, sy, sz, props]
export function levelStats(game, levelId) {
  const e = game?.levels?.[levelId]; if (!e) return null;
  const hit = statsCache.get(e); if (hit) return hit;
  let level = null; try { level = e.min ? unminifyLevel(e.min) : e.level; } catch (err) { level = null; }
  const pids = [], stars = [], entrances = [], starList = [], kinds = {}; let hasGoal = false, hasStart = false;
  if(level?.ext?.atlas)level={...level,parts:areaParts(level)};
  const species = mergeSpecies(game.options?.species, level?.settings?.species);
  for (const [index,p] of (level?.parts || []).entries()) {
    const pid = p.props?.$pid != null && p.props.$pid !== '' ? String(p.props.$pid) :
      STAR_TYPES.includes(p.type) ? 'auto' + index : null;
    if (pid) {
      pids.push(pid); if (STAR_TYPES.includes(p.type)) { stars.push(pid); starList.push({ pid, label: str(p.props?.label).trim(), hidden: !!p.props?.$hidden }); }
      const k = kindOf(p); if (k) (kinds[k] || (kinds[k] = [])).push(pid);
    }
    eachInside(asSpecies(p, species).props, (i, depth, sure) => { if (sure && i.piece === 'goal_star') hasGoal = true; });
    if (p.type === ENTRY_TYPE) entrances.push({ name: str(p.props?.name, 'entrance').trim() || 'entrance', pos: [...p.pos], yaw: +p.yaw || 0 });
    if (p.type === 'goal_star' || p.type === 'goal_flag' || /goal|finish|^kart_(gp_gate|race_controller|time_trial_gate|battle_controller)$/.test(p.type)) hasGoal = true;
    if (p.type === 'start') { hasStart = true; if (+p.props?.exploreDistance > 0 && !isHub(game,levelId) && finaleLevel(game)!==levelId) hasGoal = true; }
  }
  hasGoal ||= !!(level?.settings?.objectives?.some?.(o => o?.type && !o.optional) ||
    level?.parts?.some(p => p.props?.winLevel === true) ||
    level?.ext?.rules?.some?.(r => r?.enabled !== false && [r?.then,r?.else].flat().some(a => a?.do === 'win')));
  const s = { name: e.name || level?.name || levelId, pids, stars, starList, kinds, starsMax: 1 + stars.length, entrances, hasGoal, hasStart, parts: level?.parts?.length || 0, blurb: e.blurb || '', medals: e.medals || null };
  statsCache.set(e, s); return s;
}
export function levelIds(game) { return (game?.worlds || []).flatMap((w) => w.levels); }
export function allLevelIds(game) { return (game?.worlds || []).flatMap((w) => (w.hub ? [w.hub, ...w.levels] : w.levels)); }
export function worldOf(game, levelId) { return (game?.worlds || []).find((w) => w.hub === levelId || w.levels.includes(levelId)) || null; }
export function findWorld(game, worldId) { return (game?.worlds || []).find((w) => w.id === worldId) || null; }
export function isHub(game, levelId) { return !!levelId && (game?.worlds || []).some((w) => w.hub === levelId); }
export function gameTotals(game) {
  let starsMax = 0, pidsMax = 0; const ids = allLevelIds(game);
  for (const id of ids) { const s = levelStats(game, id); if (!s) continue; starsMax += isHub(game, id) ? s.stars.length : s.starsMax; pidsMax += s.pids.length; }
  return { levels: levelIds(game).length, starsMax, pidsMax };
}

// ------------------------------------------------------------------ progression (save = GameSave data or ctx.save api)
const sdata = (save) => (save && save.data && save.flags === undefined ? save.data : save) || { flags: {}, stars: {}, got: {}, cleared: {} };
const totalStars = (s) => Object.values(s.stars || {}).reduce((a, n) => a + (+n || 0), 0);
const worldStars = (game, s, wid) => { const w = findWorld(game, wid); if (!w) return 0; return [w.hub, ...w.levels].filter(Boolean).reduce((a, id) => a + (+s.stars?.[id] || 0), 0); };
const gotCount = (s) => Object.values(s.got || {}).reduce((a, l) => a + (Array.isArray(l) ? l.length : 0), 0);
export function needsMet(game, save, needs) {
  if (!needs || !Object.keys(needs).length) return true;
  const s = sdata(save);
  if (needs.stars && totalStars(s) < needs.stars) return false;
  if (needs.got && gotCount(s) < needs.got) return false;
  for (const f of arr(needs.flag)) if (!s.flags?.[f]) return false;
  for (const c of arr(needs.cleared)) if (!s.cleared?.[c]) return false;
  if (needs.world) { const w = findWorld(game, needs.world); if (w && !w.levels.every((id) => s.cleared?.[id])) return false; }
  if (needs.worldStars && worldStars(game, s, needs.worldStars.world) < needs.worldStars.n) return false;
  if (needs.have && (gotByKind(s)[needs.have.kind] || 0) < needs.have.n) return false;
  return true;
}
export function describeNeeds(game, needs, save = null) {
  if (!needs) return '';
  const s = save ? sdata(save) : null; const bits = [];
  if (needs.stars) bits.push(s ? `${Math.min(totalStars(s), needs.stars)}/${needs.stars} ★` : `${needs.stars} ★`);
  if (needs.worldStars) { const w = findWorld(game, needs.worldStars.world); bits.push(`${needs.worldStars.n} ★ from ${w?.name || 'a world'}`); }
  if (needs.got) bits.push(`${needs.got} treasures`);
  if (needs.have) { const c = collectibleOf(game, needs.have.kind); const have = s ? gotByKind(s)[needs.have.kind] || 0 : null; bits.push(have != null ? `${Math.min(have, needs.have.n)}/${needs.have.n} ${c.label}` : `${needs.have.n} ${c.label}`); }
  for (const c of arr(needs.cleared)) bits.push(`clear ${levelStats(game, c)?.name || c}`);
  if (needs.world) bits.push(`finish ${findWorld(game, needs.world)?.name || 'a world'}`);
  for (const f of arr(needs.flag)) bits.push(String(f).replace(/[_-]+/g, ' '));
  return bits.length ? 'Needs ' + bits.join(' · ') : '';
}
// implicit chain: in a chained world, a level opens once the level before it is cleared (unless an explicit unlock targets it)
function chainPrev(game, id) {
  const w = worldOf(game, id); if (!w || !w.chain || w.hub === id) return null;
  const i = w.levels.indexOf(id); return i > 0 ? w.levels[i - 1] : null;
}
function rulesFor(game, id) { return (game?.unlocks || []).filter((u) => u.target === id); }
export function isUnlocked(game, save, id) {
  if (!game || !id) return false;
  const s = sdata(save);
  const w = findWorld(game, id);
  if (w) return rulesFor(game, id).every((u) => needsMet(game, s, u.needs));
  if (!(id in (game.levels || {}))) return false;
  if (s.cleared?.[id]) return true; // a cleared level never locks again
  const home = worldOf(game, id); if (home && !isUnlocked(game, s, home.id)) return false;
  const rules = rulesFor(game, id);
  if (rules.length) return rules.every((u) => needsMet(game, s, u.needs));
  const prev = chainPrev(game, id); return prev ? !!s.cleared?.[prev] : true;
}
export function lockReason(game, save, id) {
  if (isUnlocked(game, save, id)) return '';
  const w = findWorld(game, id);
  if (!w) { const home = worldOf(game, id); if (home && !isUnlocked(game, save, home.id)) return lockReason(game, save, home.id); }
  const rules = rulesFor(game, id).filter((u) => !needsMet(game, save, u.needs));
  if (rules.length) return describeNeeds(game, rules[0].needs, save);
  const prev = chainPrev(game, id); if (prev) return `Needs clear ${levelStats(game, prev)?.name || prev}`;
  return 'Locked';
}
export function startTarget(game) {
  if (game?.start) return /^game:/.test(game.start) ? game.start : 'game:' + game.start;
  const w = game?.worlds?.[0]; const id = w?.hub || w?.levels?.[0] || Object.keys(game?.levels || {})[0];
  return id ? 'game:' + id : null;
}
export function nextLevel(game, levelId) {
  const w = worldOf(game, levelId); if (!w) return null;
  const i = w.levels.indexOf(levelId); if (i >= 0 && i < w.levels.length - 1) return w.levels[i + 1];
  const wi = game.worlds.indexOf(w); const nw = game.worlds[wi + 1];
  return nw ? nw.hub || nw.levels[0] || null : null;
}
export function finaleLevel(game) {
  if (game?.credits?.after) return game.credits.after;
  const ws = game?.worlds || []; for (let i = ws.length - 1; i >= 0; i--) { const l = ws[i].levels; if (l.length) return l[l.length - 1]; }
  return null;
}
export function completion(game, save) {
  const s = sdata(save); const t = gameTotals(game); const ids = levelIds(game);
  const cleared = ids.filter((id) => s.cleared?.[id]).length;
  const max = ids.length + t.starsMax + t.pidsMax; if (!max) return 0;
  // Older challenge saves include medal ranks as extra stars. Never let
  // them or runtime-only markers fill in for missing rewards on other maps.
  let stars = 0, got = 0;
  for (const id of allLevelIds(game)) {
    const stats = levelStats(game, id);
    if (!stats) continue;
    stars += Math.min(isHub(game,id) ? stats.stars.length : stats.starsMax, Math.max(0, +s.stars?.[id] || 0));
    const collected = new Set(s.got?.[id] || []);
    for (const pid of stats.pids) if (collected.has(pid)) got++;
  }
  return Math.min(1, (cleared + stars + got) / max);
}

// ------------------------------------------------------------------ building games from plain levels (tests, starters, "make this a game")
export function makeGame(o = {}) {
  const g = { ...emptyGame(o.title || 'My Game'), ...o, format: 'toybox-game', v: 1, levels: {} };
  if (o.id) g.id = o.id;
  for (const [id, lvl] of Object.entries(o.levels || {})) {
    if (lvl && lvl.min) g.levels[id] = lvl; else putLevel(g, id, LevelStore.validate(lvl).level);
  }
  if (!Array.isArray(o.worlds) || !o.worlds.length) g.worlds = [{ id: 'w1', name: 'World 1', levels: Object.keys(g.levels) }];
  return validateGame(g).game;
}

// ------------------------------------------------------------------ storage
export function listGames() {
  return Object.entries(readIndex()).map(([id, v]) => ({ id, title: v?.title || id, author: v?.author || '', savedAt: v?.savedAt || 0, levels: v?.levels ?? 0, bytes: v?.bytes || 0 })).sort((a, b) => b.savedAt - a.savedAt);
}
export function loadGame(id) { const g = readGameJSON(id); if (!g) return null; return validateGame(clone(g)).game; }
// -> true when both the game and the index reached localStorage (false: kept for this session only; the editor warns)
export function saveGame(game) {
  if (!game?.id || game.builtin) return false; // built-in games are read-only: edit a copy (makeEditCopy)
  const idx = readIndex(); const g = clone(game); mem.games.set(game.id, g);
  let json = ''; try { json = JSON.stringify(g); } catch (e) { return false; }
  idx[game.id] = { title: game.title, author: game.author, savedAt: Date.now(), levels: Object.keys(game.levels || {}).length, bytes: json.length * 2 }; // determinism-ok: save metadata
  const okG = lsSet(GAME_KEY_PREFIX + game.id, json); const okI = writeIndex();
  if (okG) mem.dirty.delete(game.id); else mem.dirty.add(game.id);
  // a game whose earlier write was refused (full storage) gets its newer session copy written by the next successful save
  if (okG) for (const id of [...mem.dirty]) { try { if (mem.games.has(id) && lsSet(GAME_KEY_PREFIX + id, JSON.stringify(mem.games.get(id)))) mem.dirty.delete(id); } catch (e) {} }
  return okG && okI;
}
export function deleteGame(id) {
  const idx = readIndex(); if (!(id in idx) && !mem.games.has(id)) return false;
  delete idx[id]; mem.games.delete(id); mem.dirty.delete(id); lsDel(GAME_KEY_PREFIX + id); return writeIndex();
}

// ------------------------------------------------------------------ share codes (fx_share: src/core/share)
// exportGameCode(game) -> 'TB2.Gz...' (versioned, deflated, checksummed: see src/core/share/codec.js). importGameCode(text) reads
// v2 codes, legacy 'TG1.' / 'TG0.' codes, links, files and raw JSON; it throws a ShareError (with .code) for anything else,
// including a level code ('wrongKind': use readShare from src/core/share to take either).
export async function exportGameCode(game, opts = {}) { return (await shareExportGame(game, opts)).code; }
export async function importGameCode(text) {
  const it = await readShare(text);
  if (it.kind !== 'game') throw new ShareError('wrongKind', 'That is a level code, not a game code');
  return it.game;
}

// ------------------------------------------------------------------ fx_share helpers (library, import, "add a level into a game")
export const newGameId = () => newId();
// a full copy with a fresh id (save data of the original stays with the original)
export function duplicateGame(game, { title } = {}) {
  const g = validateGame(clone(game)).game; g.id = newId(); if (title) { g.title = title; if (g.titleScreen.logo === game.title) g.titleScreen.logo = title; }
  return g;
}
// add `level` (plain JSON) to a world (default: the last one) -> the new level id. o: { worldId, name, asHub, id }
export function addLevelToGame(game, level, o = {}) {
  let id = cleanId(o.id) || 'l' + (Object.keys(game.levels).length + 1); while (game.levels[id]) id = id.replace(/(\d*)$/, (m) => String((+m || 1) + 1));
  putLevel(game, id, LevelStore.validate(clone(level)).level);
  game.levels[id].name = str(o.name || level?.name, id).slice(0, 120) || id;
  let w = findWorld(game, o.worldId) || game.worlds[game.worlds.length - 1];
  if (!w) { w = { id: 'w1', name: 'World 1', hub: null, levels: [], select: 'map', color: WORLD_COLORS[0], chain: true, map: { nodes: {}, style: 'dot', bg: '' } }; game.worlds.push(w); }
  if (o.asHub && !w.hub) w.hub = id; else w.levels.push(id);
  return id;
}

// ------------------------------------------------------------------ doctor (structural checks)
export function gameDoctor(game) {
  const out = []; const add = (msg, severity = 'warn', level) => out.push({ msg, severity, level });
  if (!Object.keys(game?.levels || {}).length) { add('The game has no levels yet', 'error'); return out; }
  for (const id of allLevelIds(game)) {
    const s = levelStats(game, id); if (!s) { add(`Level ${id} cannot be read`, 'error', id); continue; }
    if (!s.parts) add(`${s.name} is empty`, 'error', id);
    else if (!s.hasStart) add(`${s.name} has no Lad: he appears at the middle`, 'warn', id);
    if (!isHub(game, id) && !s.hasGoal) add(`${s.name} has no goal marker. Check how players complete or leave it.`, 'warn', id);
  }
  // reachability: with every level cleared and every flag set, is each level reachable? (catches loops and impossible star counts)
  const t = gameTotals(game);
  for (const u of game.unlocks || []) if (u.needs.stars > t.starsMax) add(`${levelStats(game, u.target)?.name || findWorld(game, u.target)?.name || u.target} needs ${u.needs.stars} ★ but only ${t.starsMax} exist`, 'error', u.target);
  const fake = reachableSave(game);
  for (const id of allLevelIds(game)) if (!fake.cleared[id]) add(`${levelStats(game, id)?.name || id} can never be reached (check its unlock)`, 'error', id);
  return out;
}

// Count rewards from reachable levels only. Preloading every reward hides self-locks.
export function reachableSave(game) {
  const save = { flags: new Proxy({}, { get: () => true }), stars: {}, got: {}, kinds: Object.create(null), cleared: {} };
  const pending = new Set(allLevelIds(game));
  let before;
  do {
    before = pending.size;
    for (const id of pending) {
      if (!isUnlocked(game, save, id)) continue;
      const stats = levelStats(game, id);
      pending.delete(id);
      save.cleared[id] = true;
      save.stars[id] = stats ? (isHub(game, id) ? stats.stars.length : stats.starsMax) : 0;
      save.got[id] = stats?.pids || [];
      for (const [kind, ids] of Object.entries(stats?.kinds || {})) {
        (save.kinds[kind] ??= Object.create(null))[id] = ids;
      }
    }
  } while (pending.size < before);
  return save;
}
