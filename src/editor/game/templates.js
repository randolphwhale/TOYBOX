// V2-08 Game editor. Starter games (editor_ux.md 15.3) and the level / hub generators behind them. Everything is built from parts
// that already exist (meadow core + _base), so a starter is complete and playable before the maker changes anything.
//
//   GAME_STARTERS: [{ id, label, blurb, icon, color, kits[], build({ title?, author?, seed? }) -> GameProject (validated) }]
//     blank      Title, 1 world, 1 small level (pad, Start, Goal)
//     hub        Hub adventure: 3 save slots, 2 worlds each with a generated hub and 3 courses, world 2 gated by 60 % of world 1's stars
//     challenge  Course pack: map-screen level select, 8 short courses in order of difficulty, Challenge kit on
//     grandprix  Grand prix: Kart kit on, one cup of 4 race tracks (laps, rivals, rings, finish line), list select in order
//     creature   Creature quest: Battle + RPG kits on, a town hub with townsfolk and a Pal Den, 2 routes and a rival's ring
//     cosy       Cosy village: Home kit on, a single village hub with townsfolk, dig spots and gardens, no win state (free roam)
//     mixed      Mixed bag: one hub with a door to a miniature of each of the above
//   gameStarters() / levelStarters(): the lists above + templates registered through ./templateRegistry.js (registerGameTemplate)
//   LEVEL_STARTERS: [{ id, label, blurb, icon, build({ name, seed, sky, difficulty }) -> level JSON }]   (Game Board "+ Level ▸ Template")
//   buildHub(game, worldId, { seed }) -> level JSON   a plaza in the world's colour: Start, one Level Door per level (each with an
//     Entrance in front named 'from-<levelId>' so coming back puts the hero at its door), signposts, lamps, trees, a bonus star.
//   makeCourse / makeRace / makeRoute / makeArena / makeTown / makeVillage / makePad (o) -> level JSON (seeded, deterministic)
import { makeGame, validateGame, WORLD_COLORS, levelStats, putLevel } from '../../game/GameProject.js';
import { LevelStore } from '../../core/LevelStore.js';
import { registeredGameTemplates, registeredLevelTemplates } from './templateRegistry.js';
import { LevelBuilder as BaseBuilder } from '../../games/_shared/build.js';
import { freshSkybox, stampSkybox } from '../../skybox/spec.js';

// ------------------------------------------------------------------ tiny deterministic helpers
function rng(seed = 1) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r2 = (v) => Math.round(v * 100) / 100;
const hashStr = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// LevelBuilder lives in the built-in game builder library (W5a-INFRA, V3_WAVE5 1.3): same output as the class that was here.
// Successor: every level made from a starter begins in the grass world (settings.skybox). Built-in games use the base class and keep theirs.
class LevelBuilder extends BaseBuilder { constructor(name, settings) { super(name, { skybox: freshSkybox(), ...settings }); } }

const THEMES = [
  { sky: 'day', block: 'grass_block', deco: ['tree', 'flowers', 'bush'] },
  { sky: 'sunset', block: 'sand_block', deco: ['rock', 'bush', 'flowers'] },
  { sky: 'night', block: 'block', deco: ['lamp_post', 'rock', 'bush'] },
  { sky: 'day', block: 'snow_block', deco: ['tree', 'rock'] },
  { sky: 'neon', block: 'candy_block', deco: ['flowers', 'lamp_post'] },
  { sky: 'space', block: 'block', deco: ['rock'] },
];
const themeFor = (i) => THEMES[((i % THEMES.length) + THEMES.length) % THEMES.length];

// ------------------------------------------------------------------ level generators
// Blank pad: a 20 m pad with a Start and a Goal (editor_ux 15.1 "Blank + ground").
export function makePad(o = {}) {
  const L = new LevelBuilder(o.name || 'New Level', { sky: o.sky || 'day' });
  L.add('ground_slab', [0, 0, 0], { scale: [2.5, 1, 2.5] });
  L.add('start', [0, 1, -7]);
  L.add('goal_star', [0, 1, 7]);
  L.add('signpost', [3, 1, -6], { yaw: 180, props: { text: 'Build your level here!' } });
  return L.level();
}

// A linear platforming course along +Z. difficulty 0..1 widens gaps (2.4 m .. 4.2 m, inside the 4.5 m safe jump) and adds hazards.
export function makeCourse(o = {}) {
  const R = rng(o.seed ?? 1); const th = o.theme || themeFor(o.themeIndex ?? 0);
  const diff = Math.max(0, Math.min(1, o.difficulty ?? 0.3)); const steps = Math.max(5, Math.round(o.steps ?? 9 + diff * 5));
  const L = new LevelBuilder(o.name || 'Course', { sky: o.sky || th.sky });
  const pid = (k) => `${o.pidPrefix || 'c'}${k}`;
  // start pad
  L.add('ground_slab', [0, 0, 0], { scale: [1.25, 1, 1.25] });
  L.add('start', [0, 1, -3]);
  L.add('signpost', [-3.2, 1, -2], { yaw: 0, props: { text: o.sign || 'Reach the star!' } });
  L.add(th.deco[0], [3.4, 1, -3.4]); L.add(th.deco[1 % th.deco.length], [-3.6, 1, 3.4]);
  let x = 0, z = 5, top = 1, half = 5; let coinN = 0, starPlaced = false;
  const mid = Math.floor(steps / 2);
  for (let i = 0; i < steps; i++) {
    const gap = 2.4 + diff * 1.8 * (0.55 + R() * 0.45);
    const rise = i === mid ? 0 : (R() < 0.55 ? 1 : -1) * (0.4 + R() * (diff > 0.5 ? 1.3 : 0.9));
    const nTop = Math.max(1, Math.min(14, top + rise));
    const w = i === mid ? 8 : diff > 0.6 && R() < 0.4 ? 3 : 4;
    const nx = Math.max(-6, Math.min(6, x + (R() - 0.5) * 5));
    const nz = z + half + gap + w / 2;
    // the coin arc across the gap (some persistent so a game remembers them)
    L.coinArc(x, z + half - 0.5, top, nx, nz - w / 2 + 0.5, nTop, 3, coinN < 3 ? pid(`coin${coinN}_`) : null); coinN++;
    const kind = i === mid ? 'pad' : R() < 0.22 + diff * 0.2 ? 'disc' : R() < 0.18 ? 'mover' : 'block';
    if (kind === 'pad') {
      L.block(th.block, nx, nz, nTop, w, w);
      L.add('checkpoint', [nx + 2.6, nTop, nz]);
      if (diff > 0.15) L.add(diff > 0.55 ? 'cw_trundle' : 'enemy_walker', [nx - 2, nTop, nz + 1.5], diff > 0.55 ? {} : { props: { patrol: 2.5, speed: 1.6, chase: false } });
      L.add(th.deco[i % th.deco.length], [nx - 3.2, nTop, nz - 3]);
    } else if (kind === 'disc') {
      L.add('disc_platform', [nx, nTop - 0.5, nz], { scale: [w / 3, 1, w / 3] });
    } else if (kind === 'mover') {
      // a moving platform bridging the gap sideways, with a solid landing block after it
      L.add('moving_platform', [nx - 3, nTop - 0.5, nz], { props: { offset: [6, 0, 0], speed: 2.4, pause: 0.8 } });
    } else {
      L.block(th.block, nx, nz, nTop, w, w);
      if (diff > 0.35 && R() < 0.35 && w >= 4) L.add('enemy_spiky', [nx + (R() - 0.5) * 1.5, nTop, nz]);
    }
    // a bonus star on a side perch reached by a spring, once per course
    if (!starPlaced && i >= 2 && i < steps - 2 && kind === 'block' && R() < 0.5) {
      starPlaced = true; const sx = nx + (nx > 0 ? -6.5 : 6.5);
      L.add('spring', [nx + (nx > 0 ? -1.2 : 1.2), nTop, nz]);
      L.block(th.block, sx, nz, nTop + 3.2, 3, 3);
      L.add('bonus_star', [sx, nTop + 3.2, nz], { props: { $pid: pid('star1'), label: o.starName || 'Perch Star' } });
    }
    x = nx; z = nz; top = nTop; half = kind === 'mover' ? 1.5 : w / 2;
    if (kind === 'mover') { const lz = z + 1.5 + 2.4 + 2; L.block(th.block, x + 3, lz, top, 4, 4); x += 3; z = lz; half = 2; }
  }
  if (!starPlaced) { L.add('bonus_star', [x + 2.5, top + 2.6, z], { props: { $pid: pid('star1'), label: o.starName || 'Sky Star' } }); }
  // goal pad
  const gz = z + half + 3 + 4;
  L.block(th.block, x, gz, top, 8, 8);
  L.add('goal_star', [x, top, gz + 1.5]);
  L.add(th.deco[0], [x + 3, top, gz - 3]); L.add('flowers', [x - 2.5, top, gz - 2]);
  if (o.timeLimit) L.settings.timeLimit = o.timeLimit;
  return L.level();
}

// A closed race track of ground tiles (rectangle with optional dog-leg) with numbered rings, a finish line, a kart at the grid.
export function makeRace(o = {}) {
  const R = rng(o.seed ?? 3); const L = new LevelBuilder(o.name || 'Race Track', { sky: o.sky || 'day', race: { laps: o.laps ?? 3, rivals: o.rivals ?? 3 }, objectives: [{ type: 'race', time: 0 }] });
  const W = Math.max(5, Math.round(o.w ?? 6 + R() * 3)), H = Math.max(4, Math.round(o.h ?? 4 + R() * 2)); const T = 8; // tiles of 8 m
  const cells = [];
  for (let i = 0; i < W; i++) cells.push([i, 0]);
  for (let j = 1; j < H; j++) cells.push([W - 1, j]);
  for (let i = W - 2; i >= 0; i--) cells.push([i, H - 1]);
  for (let j = H - 2; j >= 1; j--) cells.push([0, j]);
  const ox = -((W - 1) * T) / 2, oz = -((H - 1) * T) / 2;
  const pos = ([i, j]) => [ox + i * T, oz + j * T];
  for (const c of cells) { const [x, z] = pos(c); L.add('ground_slab', [x, 0, z]); }
  // infield decoration and a grandstand of blocks
  for (let k = 0; k < 6; k++) { const [x, z] = pos([1 + Math.floor(R() * Math.max(1, W - 2)), 1 + Math.floor(R() * Math.max(1, H - 2))]); L.add(R() < 0.5 ? 'tree' : 'bush', [x + (R() - 0.5) * 4, 0, z + (R() - 0.5) * 4]); }
  // rings every few tiles, in driving order (start at cell 1, finish line on cell 0)
  const ringEvery = Math.max(2, Math.floor(cells.length / 6)); let idx = 1;
  for (let k = ringEvery; k < cells.length; k += ringEvery) {
    const c = cells[k]; const n = cells[(k + 1) % cells.length]; const [x, z] = pos(c);
    const yaw = Math.round((Math.atan2(n[0] - c[0], n[1] - c[1]) * 180) / Math.PI);
    L.add('race_ring', [x, 1, z], { yaw, props: { index: idx++ } });
  }
  const [fx, fz] = pos(cells[0]);
  L.add('finish_line', [fx + 2, 1, fz], { yaw: 90 });
  L.add('start', [fx - 2, 1, fz - 2], { yaw: 90 });
  L.add('kart', [fx - 2, 1, fz + 1.5], { yaw: 90 });
  L.add('signpost', [fx - 3, 1, fz - 3.6], { yaw: 0, props: { text: 'Hop in the kart and race!' } });
  L.add('lamp_post', [fx + 3.6, 1, fz - 3.6]); L.add('lamp_post', [fx + 3.6, 1, fz + 3.6]);
  return L.level();
}

// A wandering route through meadows with Pals and townsfolk hints, coins and a goal at the far end (creature quest).
export function makeRoute(o = {}) {
  const R = rng(o.seed ?? 5); const th = o.theme || themeFor(o.themeIndex ?? 0);
  const L = new LevelBuilder(o.name || 'Route', { sky: o.sky || th.sky });
  const n = Math.max(4, o.length ?? 6); let x = 0, z = 0;
  for (let i = 0; i < n; i++) {
    L.add('ground_slab', [x, 0, z], { scale: [1.4, 1, 1.4] });
    for (let k = 0; k < 3; k++) L.add(k === 0 ? 'bush' : th.deco[(i + k) % th.deco.length], [x + (R() - 0.5) * 9, 1, z + (R() - 0.5) * 9]);
    if (i > 0) { L.add('pal_critter', [x + (R() - 0.5) * 5, 1, z + (R() - 0.5) * 5]); if (R() < 0.5) L.add('coin', [x + (R() - 0.5) * 6, 2, z + (R() - 0.5) * 6], { props: { $pid: `${o.pidPrefix || 'r'}coin${i}` } }); }
    if (i === Math.floor(n / 2)) L.add('pal_dig_spot', [x + 3, 1, z - 3]);
    if (i < n - 1) { const turn = R() < 0.35 ? (R() < 0.5 ? -1 : 1) : 0; if (turn) x += turn * 11.2; else z += 11.2; }
  }
  L.add('start', [0, 1, -3]);
  L.add('npc_meadow_kid', [2.5, 1, 1], { props: { name: o.guide || 'Scout Pip', lines: o.guideLine || 'Pals love the tall grass! Walk gently and they will come to say hello.', wander: 1 } });
  L.add('goal_star', [x, 1, z + 3]);
  L.add('bonus_star', [x + 4, 3.4, z - 3], { props: { $pid: `${o.pidPrefix || 'r'}star1`, label: 'Meadow Star' } });
  L.block('grass_block', x + 4, z - 3, 3.4, 2, 2, 2.4);
  L.add('spring', [x + 1.6, 1, z - 3]);
  return L.level();
}

// A walled arena: lock-in, a rival (a champion enemy) and a reward star.
export function makeArena(o = {}) {
  const L = new LevelBuilder(o.name || 'Arena', { sky: o.sky || 'sunset', objectives: [{ type: 'defeat', tag: '', count: 0 }] });
  L.add('ground_slab', [0, 0, 0], { scale: [3, 1, 3] });
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; L.add('fence', [Math.sin(a) * 11, 1, Math.cos(a) * 11], { yaw: Math.round((a * 180) / Math.PI) + 90 }); }
  L.add('start', [0, 1, -8]);
  L.add('npc_meadow_farmer', [-3, 1, -7], { props: { name: o.rivalName || 'Rival Rowan', lines: o.rivalLine || 'So you made it this far! My team has never lost. Let us see what you have got!', wander: 0 } });
  L.add(o.boss || 'enemy_knight', [0, 1, 4]);
  L.add('enemy_walker', [-4, 1, 3], { props: { patrol: 3, speed: 2, chase: true } }); L.add('enemy_walker', [4, 1, 3], { props: { patrol: 3, speed: 2, chase: true } });
  L.add('checkpoint', [6, 1, -6]);
  L.add('goal_star', [0, 1, 9]);
  L.add('lamp_post', [-8, 1, -8]); L.add('lamp_post', [8, 1, -8]);
  return L.level();
}

// A town square hub: townsfolk, a Pal Den and a Pal House (creature quest).
export function makeTown(o = {}) {
  const L = new LevelBuilder(o.name || 'Town', { sky: o.sky || 'day' });
  L.add('ground_slab', [0, 0, 0], { scale: [3.5, 1, 3.5] });
  L.add('start', [0, 1, -10]);
  L.add('hatch_pal_den', [-8, 1, 6], { yaw: 90 });
  L.add('pal_house', [8, 1, 6], { yaw: -90 });
  L.add('npc_meadow_baker', [-4, 1, -4], { props: { name: 'Baker Bun', lines: 'Off to find Pals? Take a bun for the road!|The routes are through the doors over there.', wander: 2 } });
  L.add('npc_meadow_farmer', [5, 1, -3], { props: { name: 'Farmer Tilly', lines: 'A good Pal is a friend for life. Treat them kindly!', wander: 2 } });
  L.add('satchel_bench', [0, 1, -5]);
  for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) L.add('tree', [x, 1, z]);
  for (const [x, z] of [[-6, -9], [6, -9], [-10, 0], [10, 0]]) L.add('flowers', [x, 1, z]);
  return L.level();
}

// A cosy village: houses, gardens, dig spots, townsfolk; no goal (free roam).
export function makeVillage(o = {}) {
  const R = rng(o.seed ?? 9); const L = new LevelBuilder(o.name || 'Village', { sky: o.sky || 'day', clock: { start: 9, speed: 1 } });
  L.add('ground_slab', [0, 0, 0], { scale: [4.5, 1, 4.5] });
  L.add('start', [0, 1, -14]);
  L.add('signpost', [2.5, 1, -13], { yaw: 180, props: { text: 'Welcome home! Dig, plant and say hello.' } });
  const homes = [[-10, -4], [10, -4], [-10, 9], [10, 9]];
  for (const [x, z] of homes) { L.add('pal_house', [x, 1, z], { yaw: x < 0 ? 90 : -90 }); L.add('fence', [x + (x < 0 ? 3.5 : -3.5), 1, z + 3]); L.add('flowers', [x + (x < 0 ? 3 : -3), 1, z - 3]); }
  const folk = [['npc_meadow_baker', 'Baker Bun', 'Fresh bread every morning, and a fresh bun for you!'], ['npc_meadow_farmer', 'Farmer Tilly', 'The soil here is soft: try digging near the old tree.'], ['npc_meadow_kid', 'Pip the Kid', 'I planted a sunflower yesterday! Is it big yet?']];
  folk.forEach(([type, name, line], i) => L.add(type, [-4 + i * 4, 1, 2 + (i % 2) * 3], { props: { name, lines: line, wander: 3 } }));
  for (let k = 0; k < 4; k++) L.add('pal_dig_spot', [(R() - 0.5) * 26, 1, (R() - 0.5) * 26], { props: { reward: 'coins', amount: 3 } });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; L.add(k % 2 ? 'tree' : 'bush', [Math.sin(a) * 16, 1, Math.cos(a) * 16]); }
  for (const [x, z] of [[-5, -8], [5, -8], [0, 14]]) L.add('lamp_post', [x, 1, z]);
  L.add('satchel_bench', [0, 1, 8]);
  L.add('bonus_star', [14, 1, 14], { props: { $pid: 'vstar1', label: 'Hidden Garden Star' } });
  return L.level();
}

// ------------------------------------------------------------------ hub generator (Game Board ▸ Hub slot ▸ Build one for me)
export function buildHub(game, worldId, o = {}) {
  const w = (game?.worlds || []).find((x) => x.id === worldId) || { id: worldId, name: 'World', levels: [], color: WORLD_COLORS[0] };
  const ids = (w.levels || []).filter((id) => game.levels?.[id]);
  const R = rng(o.seed ?? hashStr(w.id + (game?.id || '')));
  const n = Math.max(1, ids.length);
  const radius = Math.max(9, Math.min(26, 5 + n * 2.2));
  const slab = Math.ceil((radius * 2 + 10) / 8);
  const L = new LevelBuilder(o.name || `${w.name} Plaza`, { sky: o.sky || (game?.levels?.[ids[0]] ? (levelSky(game, ids[0]) || 'day') : 'day') });
  L.add('ground_slab', [0, 0, 0], { scale: [slab, 1, slab] });
  L.add('start', [0, 1, -radius + 2], { yaw: 0 });
  L.add('signpost', [2.6, 1, -radius + 2.5], { yaw: 180, props: { text: `Welcome to ${w.name}!` } });
  // doors on an arc facing the centre (in front of the Start)
  const span = Math.min(Math.PI * 1.5, 0.75 + n * 0.5);
  ids.forEach((id, i) => {
    const a = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1);
    const x = Math.sin(a) * radius, z = Math.cos(a) * radius * 0.8 + 2;
    const yaw = Math.round((a * 180) / Math.PI) + 180;
    L.add('progress_door', [x, 1, z], { yaw, props: { target: id, color: w.color ?? 0x9b6bff } });
    const back = 3.2; L.add('entry_point', [x - Math.sin(a) * back, 1, z - Math.cos(a) * back], { yaw, props: { name: 'from-' + id } });
    L.add('lamp_post', [x + Math.cos(a) * 3, 1, z - Math.sin(a) * 3]);
  });
  // dressing: trees and flowers around the edge, a perch with a bonus star
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + R() * 0.3; const rr = radius + 3.5; L.add(k % 3 === 0 ? 'bush' : 'tree', [Math.sin(a) * rr, 1, Math.cos(a) * rr - 1]); }
  for (let k = 0; k < 5; k++) L.add('flowers', [(R() - 0.5) * radius, 1, (R() - 0.5) * radius * 0.6 - 2]);
  const sx = radius * 0.7 * (R() < 0.5 ? -1 : 1);
  L.block('grass_block', sx, -radius + 4, 3, 2, 2, 2); L.add('spring', [sx + (sx < 0 ? 2.2 : -2.2), 1, -radius + 4]);
  L.add('bonus_star', [sx, 3, -radius + 4], { props: { $pid: 'hubstar-' + w.id, label: `${w.name} Plaza Star` } });
  return L.level();
}
function levelSky(game, id) { try { const m = game.levels[id].min; return m?.s?.sky || null; } catch (e) { return null; } }

// ------------------------------------------------------------------ starters
const meta = (o) => ({ author: o.author || '' });
const put = (g, id, level) => putLevel(g, id, LevelStore.validate(level).level);
function finishGame(g, o, defTitle) {
  const v = validateGame({ ...g, title: o.title || g.title || defTitle, author: o.author || g.author || '' });
  v.game.titleScreen.logo = v.game.title;
  return v.game;
}
// stars a world can give (levels: clear star + bonus stars; hub: its bonus stars)
export function worldStarsMax(game, w) { return [w.hub, ...w.levels].filter(Boolean).reduce((a, id) => a + Math.max(0, (levelStats(game, id)?.starsMax || 0) - (id === w.hub ? 1 : 0)), 0); }
// give a world a generated hub (its levels leave the loose list automatically: validateGame drops the hub from levels[])
function addHub(g, worldId, o = {}) { const id = o.id || 'hub_' + worldId; put(g, id, buildHub(g, worldId, o)); const w = g.worlds.find((x) => x.id === worldId); w.levels = w.levels.filter((x) => x !== id); w.hub = id; return id; }

function blankGame(o = {}) {
  return makeGame({ ...meta(o), title: o.title || 'My Game', levels: { l1: makePad({ name: 'First Level' }) }, worlds: [{ id: 'w1', name: 'World 1', levels: ['l1'], select: 'list', chain: true }],
    titleScreen: { bg: 'l1', logo: o.title || 'My Game', style: 'chunky', particles: 'stars' }, credits: { sections: [{ title: 'Made by', names: [o.author || 'You'] }] } });
}
function hubAdventure(o = {}) {
  const names = [['Pebble Path', 'Mossy Steps', 'Breezy Ridge'], ['Dusk Dunes', 'Lantern Rise', 'Starfall Peak']];
  const levels = {}; const worlds = [];
  names.forEach((row, wi) => {
    const ids = row.map((nm, li) => { const id = `w${wi + 1}l${li + 1}`; levels[id] = makeCourse({ name: nm, seed: 11 + wi * 7 + li * 3, themeIndex: wi === 0 ? 0 : 1, difficulty: 0.15 + wi * 0.3 + li * 0.1, pidPrefix: id + '-' }); return id; });
    worlds.push({ id: 'w' + (wi + 1), name: wi === 0 ? 'Sunny Shelf' : 'Twilight Sands', levels: ids, select: 'hub', chain: true, color: WORLD_COLORS[wi] });
  });
  const g = makeGame({ ...meta(o), title: o.title || 'Shelf Adventure', levels, worlds, saveSlots: 3, options: { lives: 0, onFinish: 'credits', savesWhen: 'clear+hub' },
    story: { dialogues: {}, cutscenes: {}, intro: [{ text: 'The toys woke up to find the stars scattered across the shelves...' }, { text: 'Bring them home, one world at a time!' }], outro: [{ text: 'Every star shines again. The shelf is home once more!' }] },
    credits: { sections: [{ title: 'Made by', names: [o.author || 'You'] }, { title: 'Starring', names: ['The hero', 'Every toy on the shelf'] }], after: null } });
  addHub(g, 'w1', { name: 'Sunny Plaza', seed: 3 }); addHub(g, 'w2', { name: 'Twilight Bazaar', seed: 4, sky: 'sunset' });
  const need = Math.max(1, Math.ceil(worldStarsMax(g, g.worlds[0]) * 0.6));
  g.unlocks = [{ target: 'w2', needs: { worldStars: { world: 'w1', n: need } } }];
  g.titleScreen = { ...g.titleScreen, bg: 'hub_w1', style: 'chunky', particles: 'stars', color: 0xffc61a, color2: 0xff5a7a };
  return finishGame(g, o, 'Shelf Adventure');
}
function coursePack(o = {}) {
  const nm = ['Warm-Up Hop', 'Gap Garden', 'Step Stack', 'Mover Mile', 'Spring Loaded', 'Tight Squeeze', 'High Wire', 'The Gauntlet'];
  const levels = {}; const ids = [];
  nm.forEach((n, i) => { const id = 'c' + (i + 1); ids.push(id); levels[id] = makeCourse({ name: n, seed: 101 + i * 13, themeIndex: i % 5, difficulty: i / 7, steps: 7 + Math.round(i * 0.8), timeLimit: 0, pidPrefix: id + '-' }); });
  const nodes = {}; ids.forEach((id, i) => { nodes[id] = [0.1 + (i % 4) * 0.27, i < 4 ? 0.3 + (i % 2) * 0.12 : 0.7 - (i % 2) * 0.12]; });
  const g = makeGame({ ...meta(o), title: o.title || 'Challenge Pack', levels, worlds: [{ id: 'w1', name: 'Course Pack', levels: ids, select: 'map', chain: true, color: WORLD_COLORS[2], map: { nodes, style: 'flag', bg: '' } }],
    systems: { challenge: { medals: true, instantRetry: true } }, saveSlots: 3, options: { lives: 0, onFinish: 'credits', savesWhen: 'clear' },
    titleScreen: { bg: 'c8', logo: o.title || 'Challenge Pack', style: 'stencil', color: 0xff9a2e, color2: 0x2b1636, particles: 'confetti' },
    credits: { sections: [{ title: 'Courses by', names: [o.author || 'You'] }] } });
  return finishGame(g, o, 'Challenge Pack');
}
function grandPrix(o = {}) {
  const t = [['Meadow Loop', 'day', 6, 4], ['Sunset Sprint', 'sunset', 8, 4], ['Moonlit Mile', 'night', 7, 6], ['Starlight Circuit', 'space', 9, 5]];
  const levels = {}; const ids = [];
  t.forEach(([n, sky, w, h2], i) => { const id = 't' + (i + 1); ids.push(id); levels[id] = makeRace({ name: n, sky, w, h: h2, seed: 7 + i, laps: 3, rivals: 3 + Math.min(4, i) }); });
  const g = makeGame({ ...meta(o), title: o.title || 'Acorn Cup', levels, worlds: [{ id: 'cup1', name: 'Acorn Cup', levels: ids, select: 'list', chain: true, color: WORLD_COLORS[4] }],
    systems: { kart: { cc: 100, mirror: false, cups: [{ id: 'cup1', name: 'Acorn Cup', tracks: ids, podium: true }] } }, saveSlots: 1,
    titleScreen: { bg: 't1', logo: o.title || 'Acorn Cup', style: 'neon', color: 0xff5a7a, color2: 0x4fb4ff, particles: 'confetti', prompt: 'Press Enter to race' },
    credits: { sections: [{ title: 'Tracks by', names: [o.author || 'You'] }] } });
  return finishGame(g, o, 'Acorn Cup');
}
function creatureQuest(o = {}) {
  const levels = { town: makeTown({ name: 'Acorn Town' }), r1: makeRoute({ name: 'Route 1: Clover Lane', seed: 21, pidPrefix: 'r1-' }), r2: makeRoute({ name: 'Route 2: Mossy Hollow', seed: 37, themeIndex: 1, length: 7, pidPrefix: 'r2-', guide: 'Ranger Fern', guideLine: 'The hollow Pals are shy. Keep going and you will find the rival at the end!' }), ring: makeArena({ name: "Rowan's Ring" }) };
  const g = makeGame({ ...meta(o), title: o.title || 'Pal Quest', levels, worlds: [{ id: 'w1', name: 'Acorn Region', hub: null, levels: ['r1', 'r2', 'ring'], select: 'hub', chain: true, color: WORLD_COLORS[1] }],
    systems: { battle: { partySize: 6 }, rpg: { levels: true } }, saveSlots: 3,
    story: { dialogues: {}, cutscenes: {}, intro: [{ text: 'Today you get your very first Pal!' }, { text: 'Explore the routes, make friends, and beat Rival Rowan at the ring.' }], outro: [{ text: 'Champion of Acorn Region! Your Pals cheer as one.' }] },
    titleScreen: { bg: 'r1', logo: o.title || 'Pal Quest', style: 'rounded', color: 0x52c76a, color2: 0xffc61a, particles: 'leaves' },
    credits: { sections: [{ title: 'Made by', names: [o.author || 'You'] }] } });
  // the town is the hub: a generated plaza with doors to the routes, plus the town's townsfolk, Pal Den and Pal House
  g.worlds[0].levels = g.worlds[0].levels.filter((x) => x !== 'town');
  const hub = buildHub(g, 'w1', { name: 'Acorn Town', seed: 5 });
  let n = hub.parts.length;
  for (const p of levels.town.parts) if (/^npc_|pal_house|hatch_pal_den|satchel_bench/.test(p.type)) hub.parts.push({ ...p, id: 'p' + ++n, pos: [p.pos[0] * 0.6, p.pos[1], p.pos[2] * 0.45 - 3] });
  put(g, 'town', hub); g.worlds[0].levels = g.worlds[0].levels.filter((x) => x !== 'town'); g.worlds[0].hub = 'town';
  return finishGame(g, o, 'Pal Quest');
}
function cosyVillage(o = {}) {
  const g = makeGame({ ...meta(o), title: o.title || 'Willow Hollow', levels: { village: makeVillage({ name: 'Willow Hollow' }) }, worlds: [{ id: 'w1', name: 'Willow Hollow', hub: 'village', levels: [], select: 'hub', chain: false, color: WORLD_COLORS[5] }],
    systems: { home: { shop: true, decorate: true } }, saveSlots: 3, options: { lives: 0, onFinish: 'roam', savesWhen: 'always' },
    titleScreen: { bg: 'village', logo: o.title || 'Willow Hollow', style: 'storybook', color: 0xffd9a0, color2: 0x8a5a3c, particles: 'leaves', prompt: 'Press Enter' },
    credits: { sections: [{ title: 'Made by', names: [o.author || 'You'] }] } });
  return finishGame(g, o, 'Willow Hollow');
}
function mixedBag(o = {}) {
  const levels = {
    course: makeCourse({ name: 'Hop Course', seed: 4, difficulty: 0.25, pidPrefix: 'mc-' }),
    race: makeRace({ name: 'Mini Circuit', w: 5, h: 4, seed: 2, laps: 2, rivals: 2 }),
    route: makeRoute({ name: 'Pal Path', seed: 8, length: 4, pidPrefix: 'mr-' }),
    arena: makeArena({ name: 'Tiny Arena' }),
    challenge: makeCourse({ name: 'Expert Run', seed: 77, difficulty: 0.85, steps: 8, themeIndex: 4, pidPrefix: 'mx-' }),
  };
  const g = makeGame({ ...meta(o), title: o.title || 'Toy Box of Everything', levels, worlds: [{ id: 'w1', name: 'Everything', levels: Object.keys(levels), select: 'hub', chain: false, color: WORLD_COLORS[3] }],
    systems: { kart: true, battle: true, rpg: true, home: true, challenge: true }, saveSlots: 3,
    titleScreen: { logo: o.title || 'Toy Box of Everything', style: 'paper', color: 0x9b6bff, color2: 0xffc61a, particles: 'confetti' },
    credits: { sections: [{ title: 'Made by', names: [o.author || 'You'] }] } });
  addHub(g, 'w1', { name: 'Everything Plaza', seed: 9 }); g.titleScreen.bg = 'hub_w1';
  return finishGame(g, o, 'Toy Box of Everything');
}

export const GAME_STARTERS = [
  { id: 'blank', label: 'Blank game', icon: 'newfile', color: '#8f97b8', kits: [], blurb: 'A title screen, one world and one small level. Build up from there.', build: blankGame },
  { id: 'hub', label: 'Hub adventure', icon: 'map', color: '#4fb4ff', kits: [], blurb: 'A platformer with two worlds, a plaza hub in each, six courses and a star gate between the worlds.', build: hubAdventure },
  { id: 'challenge', label: 'Challenge pack', icon: 'flag', color: '#ff9a2e', kits: ['challenge'], blurb: 'Eight short courses that get harder, picked from a map screen, one after another.', build: coursePack },
  { id: 'grandprix', label: 'Racing cup', icon: 'vehicles', color: '#ff5a7a', kits: ['kart'], blurb: 'One cup of four race tracks with laps, rivals and a finish line. Kart kit on.', build: grandPrix },
  { id: 'creature', label: 'Pet adventure', icon: 'characters', color: '#52c76a', kits: ['battle', 'rpg'], blurb: 'A town hub with a Pal Den, two routes full of Pals and a rival waiting at the ring.', build: creatureQuest },
  { id: 'cosy', label: 'Cosy village', icon: 'heart', color: '#2ec4b6', kits: ['home'], blurb: 'A village to live in: townsfolk, gardens and dig spots. No finish line, just a home.', build: cosyVillage },
  { id: 'mixed', label: 'Mixed bag', icon: 'toybox', color: '#9b6bff', kits: ['kart', 'battle', 'rpg', 'home', 'challenge'], blurb: 'One plaza with a door to a mini course, race, route, arena and expert run.', build: mixedBag },
];
// W4K: built-ins + templates registered by kits (./templateRegistry.js); a registered id never shadows a built-in
export { registerGameTemplate, registerLevelTemplate } from './templateRegistry.js';
export function gameStarters() { const ids = new Set(GAME_STARTERS.map((x) => x.id)); return [...GAME_STARTERS, ...registeredGameTemplates().filter((x) => !ids.has(x.id))]; }
export function levelStarters() { const ids = new Set(LEVEL_STARTERS.map((x) => x.id)); return [...LEVEL_STARTERS, ...registeredLevelTemplates().filter((x) => !ids.has(x.id)).map((x) => ({ ...x, build: (...a) => stampSkybox(x.build(...a)) }))]; }
export function starterById(id) { return gameStarters().find((s) => s.id === id) || GAME_STARTERS[0]; }
// W4K: build(o, helpers): registered templates get the GameProject helpers so a pack head need not import the editor chunk
export const TEMPLATE_HELPERS = Object.freeze({ makeGame, validateGame, WORLD_COLORS, levelStats, putLevel });
export function buildStarter(id, o = {}) { return starterById(id).build(o, TEMPLATE_HELPERS); }

export const LEVEL_STARTERS = [
  { id: 'pad', label: 'Blank pad', icon: 'land', blurb: 'A 20 m pad with a Start and a Goal', build: (o) => makePad(o) },
  { id: 'course', label: 'Short course', icon: 'flag', blurb: 'Jumps, coins, a checkpoint and a bonus star', build: (o) => makeCourse({ difficulty: 0.3, ...o }) },
  { id: 'hard', label: 'Tricky course', icon: 'enemies', blurb: 'Wider gaps, movers and clockwork enemies', build: (o) => makeCourse({ difficulty: 0.8, themeIndex: 2, ...o }) },
  { id: 'race', label: 'Race track', icon: 'vehicles', blurb: 'A closed loop with rings, a finish line and a kart', build: (o) => makeRace(o) },
  { id: 'route', label: 'Pal route', icon: 'characters', blurb: 'A meadow trail with Pals and a dig spot', build: (o) => makeRoute(o) },
  { id: 'arena', label: 'Arena', icon: 'target', blurb: 'A fenced ring: beat everyone to win', build: (o) => makeArena(o) },
  { id: 'village', label: 'Village', icon: 'heart', blurb: 'Houses, townsfolk and gardens (no goal)', build: (o) => makeVillage(o) },
];
