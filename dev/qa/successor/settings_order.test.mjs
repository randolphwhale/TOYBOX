// The order of settings (game, level, area, zone, rule), the Systems & displays rows and what they do. Headless.
//   node dev/qa/successor/settings_order.test.mjs
import assert from 'node:assert/strict';
import { PIECES_VERSION } from '../../../src/systems/pieceEra.js';
import '../../../src/registry.js';
import { giveGame, settle, settingsOf, belowOf, gameSettings } from '../../../src/game/forPlay.js';
import { cleanRows, dropLegacy, legacyRows, rowsOf } from '../../../src/game/systemsRecord.js';
import { systemsIn, sceneryType } from '../../../src/game/systems.js';
import { createDisplays } from '../../../src/play/displays.js';
import { newRoom, switchRoom, memoryPolicy } from '../../../src/game/Areas.js';
import { LevelStore, minifyLevel, unminifyLevel } from '../../../src/core/LevelStore.js';
import { validateGame, makeGame, getLevel } from '../../../src/game/GameProject.js';
import { kitsFor, installKits } from '../../../src/kits/load.js';
import { normMode, packMode } from '../../../src/packs/heads/mode.js';
import { toughen } from '../../../src/systems/toughness.js';
import { describeAction } from '../../../src/logic/vocab.js';

let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const part = (type, props = {}, i = 0) => ({ id: 'q' + type + i, type, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props });
const level = (o = {}) => LevelStore.validate({ name: 'T', settings: { sky: 'sunset', ...o.settings }, ext: o.ext || {}, parts: [part('start'), ...(o.parts || [])] }).level;
const game = (o) => ({ options: o });

test('game value fills a level that says nothing', () => {
  const l = settle(giveGame(level(), game({ look: 'console', hero: 'nova', costume: 'cape' })));
  assert.equal(l.settings.look, 'console'); assert.equal(l.settings.hero, 'nova'); assert.equal(l.settings.costume, 'cape'); assert.equal(l.settings.sky, 'sunset');
});
test('a level wins over the game, and null turns the game value off', () => {
  const l = settle(giveGame(level({ settings: { look: 'handheld', hero: null } }), game({ look: 'console', hero: 'nova' })));
  assert.equal(l.settings.look, 'handheld'); assert.equal('hero' in l.settings, false);
  assert.equal('hero' in settle(l).settings, false); // a second pass changes nothing
});
test('game time only where the level has none', () => {
  assert.deepEqual(settle(giveGame(level(), game({ time: { a: 1 } }))).settings.time, { a: 1 });
  assert.equal(settle(giveGame(level({ settings: { clock: { start: 3 } } }), game({ time: { a: 1 } }))).settings.time, undefined);
});
const withArea = (o) => { const l = level(o), id = newRoom(l, 'Cave'); switchRoom(l, id, true); return l; };
test('a new area is the same as its level, goals excepted', () => {
  let l = withArea({ settings: { gravity: 0.6, weather: { kind: 'rain' }, objectives: [{ type: 'collect' }] }, ext: { view: { mode: 'side' } } });
  assert.deepEqual(l.settings, { inherit: 'level', furniture: 2 });
  l = LevelStore.validate(unminifyLevel(JSON.parse(JSON.stringify(minifyLevel(l))))).level; // survives saving
  assert.deepEqual(l.settings, { inherit: 'level', furniture: 2, pieces: { v: PIECES_VERSION, from: 'successor' } });
  const p = settle(structuredClone(l));
  assert.equal(p.settings.sky, 'sunset'); assert.equal(p.settings.gravity, 0.6); assert.equal(p.settings.weather.kind, 'rain');
  assert.equal(p.settings.objectives, undefined); assert.equal(p.settings.killY, undefined); assert.equal(p.settings.inherit, undefined); assert.equal(p.ext.view?.mode, 'side');
});
test('an area wins over its level, over the game; null turns off what the level has', () => {
  const l = withArea({ settings: { weather: { kind: 'rain' }, look: 'handheld' } }); l.settings.sky = 'night'; l.settings.weather = null;
  const p = settle(giveGame(l, game({ look: 'console' })));
  assert.equal(p.settings.sky, 'night'); assert.equal(p.settings.weather, undefined); assert.equal(p.settings.look, 'handheld');
});
test('areas from older levels keep standing alone', () => {
  const l = level({ settings: { gravity: 0.5 } }), id = newRoom(l, 'Old'); l.ext.atlas.rooms.find((r) => r.id === id).level.settings = { sky: 'day', music: true };
  switchRoom(l, id, true); const s = settle(l).settings; assert.equal(s.sky, 'day'); assert.equal(s.gravity, undefined);
});
test('settingsOf and belowOf leave the level alone', () => {
  const l = withArea({ settings: { gravity: 0.6 } }), before = JSON.stringify(l);
  assert.equal(settingsOf(l, gameSettings(game({ look: 'console' }))).look, 'console'); assert.equal(belowOf(l).gravity, 0.6); assert.equal(JSON.stringify(l), before);
});
test('rows merge game, level, area key by key', () => {
  const l = level({ settings: { systems: { rpg: { show: 'hide' } } } });
  assert.deepEqual(settle(giveGame(l, game({ systems: { rpg: { on: true, first: 'rule' }, coins: { show: 'hide' } } }))).settings.systems, { rpg: { on: true, first: 'rule', show: 'hide' }, coins: { show: 'hide' } });
});
test('old switches read as rows, and move out once', () => {
  const l = level({ settings: { hud: { hearts: false, timer: 'off' } }, ext: { mode: { win: 'score', autoHud: false }, puzzle: { hud: false } }, parts: [part('style_judge', { hud: false })] });
  assert.deepEqual(Object.keys(legacyRows(l)).sort(), ['clock', 'hearts', 'mode', 'puzzle', 'style']);
  const d = dropLegacy(l); assert.deepEqual(d.ext, { mode: { win: 'score' }, puzzle: undefined }); assert.equal(d.parts.length, 1); assert.ok('hud' in d.settings);
  l.settings.systems = { hearts: { show: 'show' } }; assert.equal(rowsOf(l).hearts.show, 'stay');
});
test('cleanRows drops what is not a row', () => assert.deepEqual(cleanRows({ rpg: { on: true, x: 1, show: 'maybe' }, '<b>': { on: true }, hearts: 3, coins: {} }), { rpg: { on: true } }));
test('a simple level lists three rows', () => assert.deepEqual([...systemsIn(level()).keys()].sort(), ['clock', 'coins', 'hearts']));
test('a piece brings its row, and off makes it scenery', () => {
  const l = level({ parts: [part('mv_ability_shrine')] }); assert.ok(systemsIn(l).has('quest')); assert.deepEqual(kitsFor(l, true), ['quest']);
  l.settings.systems = { quest: { on: false } }; assert.ok(systemsIn(l).has('quest')); assert.equal(sceneryType('mv_ability_shrine', l.settings), true); assert.equal(sceneryType('coin', l.settings), false);
  assert.equal(installKits({}, {}, l).quest, undefined);
});
test('plain furniture is no part of the home system, on or off', () => {
  const l = level({ settings: { furniture: 2 } }); l.parts.push(part('home_f_chair')); assert.equal(systemsIn(l).has('home'), false);
  l.settings.systems = { home: { on: false } }; assert.equal(sceneryType('home_f_chair', l.settings, {}), false); assert.equal(sceneryType('home_f_chair', l.settings, { homeUse: true }), true); assert.equal(sceneryType('home_plot', l.settings, {}), true);
  delete l.settings.systems; l.parts.at(-1).props = { homeUse: true }; assert.ok(systemsIn(l).has('home'));
});
test('on runs a system no piece asks for', () => assert.ok(kitsFor(level({ settings: { systems: { rpg: { on: true } } } }), true).includes('rpg')));
test('an enemy level is RPG unless the maker said no; then it only has more health', () => {
  const l = level({ parts: [part('enemy_walker', { $lvl: 5 })] }); assert.ok(kitsFor(l, true).includes('rpg'));
  l.settings.systems = { rpg: { enemies: false } }; assert.equal(kitsFor(l, true).includes('rpg'), false);
  const e = { isEnemy: true, hp: 1, part: l.parts[1] }, ctx = { kits: {}, hitHooks: [] }; toughen(e, ctx); assert.ok(e.hp > 1);
  const hit = ctx.hitHooks[0].pre(e, { kind: 'stomp', damage: 1 }); assert.equal(hit.hit.kind, 'blunt');
  const plain = { isEnemy: true, hp: 1, part: part('enemy_walker') }; toughen(plain, ctx); assert.equal(plain.hp, 1);
});
test('displays: first appearance, rule, back', () => {
  const ctx = { level: level({ settings: { systems: { coins: { first: 'rule' }, hearts: { show: 'hide' }, keys: { first: 'start' } } } }), game: { coins: 5, hearts: 3, maxHearts: 3 } }, D = createDisplays(ctx);
  assert.equal(D.visible('coins'), false); D.set('coins', true); assert.equal(D.visible('coins'), true); D.set('coins', null); assert.equal(D.visible('coins'), false);
  assert.equal(D.visible('hearts'), false); D.set('hearts', true); assert.equal(D.visible('hearts'), true); assert.equal(D.early('keys'), true); assert.equal(D.set('nope', true), false);
  const N = createDisplays({ level: level(), game: { coins: 0 } }); assert.equal(N.visible('coins'), false); N.set('coins', true); assert.equal(N.visible('coins'), true);
});
test('the older words: Show was there at once, Auto waits', () => {
  const D = (r) => createDisplays({ level: level({ settings: { systems: { coins: r } } }), game: { coins: 0 } });
  assert.equal(D({ show: 'show' }).visible('coins'), true); assert.equal(D({ show: 'auto' }).visible('coins'), false); assert.equal(D({ show: 'show', first: 'needed' }).visible('coins'), false);
});
test('a game keeps its values when saved, and nothing else', () => {
  const g = validateGame({ ...makeGame({ title: 'G', levels: { a: level() } }), options: { look: 'console', hero: 'nova', playerChanges: true, systems: { rpg: { on: false, junk: 1 } } } }).game;
  assert.equal(g.options.look, 'console'); assert.equal(g.options.hero, 'nova'); assert.equal(g.options.playerChanges, true); assert.deepEqual(g.options.systems, { rpg: { on: false } });
  const plain = validateGame(makeGame({ title: 'P', levels: { a: level() } })).game.options; for (const k of ['look', 'hero', 'systems', 'playerChanges', 'time']) assert.equal(k in plain, false);
  assert.notEqual(getLevel(g, 'a'), getLevel(g, 'a'));
});
test('adding an area does not cut a level off from the story', () => {
  const m = memoryPolicy(withArea({}), {}); for (const k of ['rpg', 'pets', 'home', 'flags']) assert.equal(m[k], 'game'); assert.equal(m.purse, 'level');
});
test('Classic has no clock left over; a versus target is kept', () => {
  assert.equal(normMode({ win: 'classic', time: 120 }).time, 0); const m = normMode({ win: 'versus', time: 60, target: 20 }); assert.equal(packMode(m).target, 20); assert.equal(normMode(packMode(m)).hasTarget, true);
});
test('the rule reads as a sentence', () => assert.equal(describeAction({ do: 'display', display: 'coins', value: 'hide' }), 'set the display Coins to hidden'));
console.log(n + ' passed');
