// No display that Lad needs is ever hidden completely (w, 2026-12-23), for every record of the Systems & displays list and every piece.
// A new display fails here until its record says what needs it (`need`) or why nothing can (`free`), and when it matters.  Headless.
//   node dev/qa/successor/displays.test.mjs
import assert from 'node:assert/strict';
import { registry } from '../../../src/registry.js';
import { META_JSON } from '../../../src/franchises/manifest.meta.gen.js';
import { DISPLAYS, SYSTEMS } from '../../../src/game/systemsList.js';
import { look, neededIn, systemsIn } from '../../../src/game/systems.js';
import { rowsOf } from '../../../src/game/systemsRecord.js';
import { giveGame, settle } from '../../../src/game/forPlay.js';
import { newRoom, switchRoom } from '../../../src/game/Areas.js';
import { createDisplays } from '../../../src/play/displays.js';
import { createSpells } from '../../../src/systems/spells.js';

let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const part = (type, props = {}) => ({ id: 'q_' + type, type, pos: [0, 0, 0], rot: 0, scale: [1, 1, 1], props });
const level = (types = [], settings = {}, ext = {}) => ({ name: 'T', settings: { furniture: 2, ...settings }, ext: structuredClone(ext), parts: types.map((t) => (typeof t === 'string' ? part(t) : t)) });
const row = (id, r) => ({ systems: { [id]: r } });
const plain = () => ({ game: { hearts: 3, maxHearts: 3, coins: 0, keys: 0, stars: 0, time: 0 } });
const open = (l, ctx = {}, game = null) => { const c = { ...plain(), ...ctx, level: settle(structuredClone(l)) }; c.settings = c.level.settings; if (game) c.gameInfo = { runner: { game } }; return [createDisplays(c), c]; };
const need = (l, game) => neededIn(settle(structuredClone(l)), game);
const go = (D, s, words) => { for (let t = 0; t < s; t += 0.05) D.tick(0.05, words); };

// one level for each record in which Lad needs its display
const NEEDS = {
  hearts: level(['enemy_walker']), coins: level([], {}, { rules: [{ when: { on: 'start' }, if: [{ stat: 'coins', op: '>=', value: 5 }], do: [] }] }), keys: level(['key']), clock: level([], { timeLimit: 60 }),
  levels: level(['rpg_level_gate']), goals: level([], { objectives: [{ type: 'collect', count: 3 }] }), countdowns: level([], {}, { rules: [{ when: { on: 'start' }, do: [{ do: 'timerShow', name: 'a' }] }] }), lives: level(),
  wardrobe: level(['clothes_item']), weapon: level(['gear_bow']), spells: level(['spell_scroll_fireball']), score: level([], { objectives: [{ type: 'score', count: 3 }] }), time: level([], { time: { v: 1, mode: 'run', count: 'down', total: 3, start: 8 } }),
  rpg: level([], row('rpg', { on: true })), kart: level(['kart_race_controller']), quest: level(['mv_gate']), mode: level([], {}, { mode: { win: 'score', target: 5 } }), puzzle: level(['pz_room']), challenge: level(['ch_start_gate']),
  crafting: level(['satchel_bench']), style: level(['style_gate']), circuit: level(['circuit_start_gate']), match: level(['match_controller']), volley: level(['volley_controller']), athletics: level(['ath_long_jump']),
  party: level(['party_host']), dogfight: level(['dogfight_raider']), fusion: level(['fusion_tome']), garage: level(['garage_nitro_tank']),
};
const GAME = { lives: { options: { lives: 3 } } };

test('every display says what needs it or why nothing can, and when it matters', () => {
  for (const s of DISPLAYS) {
    assert.ok(!!s.need !== !!s.free, `${s.id}: give it either \`need\` or \`free\``); assert.ok(s.matters, `${s.id}: no \`matters\``);
    if (s.need) assert.ok(NEEDS[s.id], `${s.id}: add a level that needs it to NEEDS in this test`); else assert.ok(!NEEDS[s.id]);
  }
});
test('nothing is needed in an empty level', () => assert.deepEqual([...need(level()).keys()], []));
for (const [id, l] of Object.entries(NEEDS)) test(`${id}: needed, so Hidden gives way, a rule only rests it, and it pops up when it matters`, () => {
  const g = GAME[id] || null, why = need(l, g).get(id); assert.ok(typeof why === 'string' && why.length > 5, id + ' is not needed');
  const set = (r) => { const c = structuredClone(l); c.settings.systems = { ...c.settings.systems, [id]: { ...c.settings.systems?.[id], ...r } }; return c; };
  const s = DISPLAYS.find((x) => x.id === id);
  const [H] = open(set({ show: 'hide', first: 'start' }), {}, g); assert.equal(H.state(id), 'on');
  // the words on the display stand in for whatever this record watches
  const keep = [s.watch, s.hold]; s.watch = undefined; s.hold = undefined; let said = 'a';
  try {
    const [M] = open(set({ show: 'matters', first: 'start' }), {}, g); assert.equal(M.state(id), 'on'); go(M, 4, () => said); assert.equal(M.state(id), 'rest'); said = 'b'; go(M, 0.3, () => said); assert.equal(M.state(id), 'on'); go(M, 4, () => said); assert.equal(M.state(id), 'rest');
    const [R] = open(set({ show: 'hide', first: 'start' }), {}, g); R.state(id); go(R, 4, () => said); R.set(id, false); assert.equal(R.state(id), 'rest'); go(R, 0.2, () => said); said = 'c'; go(R, 0.3, () => said); assert.equal(R.state(id), 'on'); R.set(id, null); assert.equal(R.state(id), 'on');
  } finally { [s.watch, s.hold] = keep; }
  // a level from before the rule keeps playing as it was made
  const [N] = open(set({ show: 'never' }), {}, g); assert.equal(N.state(id), 'off');
});
test('waiting for a rule gives way when Lad can already use it', () => {
  const deck = [{ id: 'fireball', level: 1 }], l = level(['spell_scroll_fireball'], row('spells', { first: 'rule' })), [D, c] = open(l, { spells: { deck: [] } });
  assert.equal(D.state('spells'), 'off'); c.spells.deck = deck; go(D, 0.2); assert.equal(D.state('spells'), 'on'); c.spells.deck = []; assert.equal(D.state('spells'), 'on');
});
test('what Lad brings along counts too', () => {
  const [D, c] = open(level([], row('spells', { show: 'hide' })), { spells: { deck: [] } }); go(D, 0.3); assert.equal(D.state('spells'), 'off');
  c.spells.deck = [{ id: 'fireball', level: 1 }]; go(D, 0.3); assert.equal(D.state('spells'), 'on');
  const [H, h] = open(level([], row('hearts', { show: 'hide' }))); go(H, 0.3); assert.equal(H.state('hearts'), 'off'); h.game.hearts = 2; go(H, 0.3); assert.equal(H.state('hearts'), 'on');
});
test('a real watch: mana shows while it changes, hearts stay at one left', () => {
  const S = { deck: [{ id: 'fireball', level: 1 }], selected: 0, mana: 100 }, [D] = open(level(['spell_scroll_fireball'], row('spells', { show: 'matters' })), { spells: S });
  D.state('spells'); go(D, 4); assert.equal(D.state('spells'), 'rest'); S.mana = 70; go(D, 0.3); assert.equal(D.state('spells'), 'on'); go(D, 4); assert.equal(D.state('spells'), 'rest');
  const [H, c] = open(level(['enemy_walker'], row('hearts', { show: 'matters' }))); H.state('hearts'); go(H, 4); assert.equal(H.state('hearts'), 'rest'); c.game.hearts = 1; go(H, 9); assert.equal(H.state('hearts'), 'on');
});
test('the clock comes back for the end, even where an older level hides it', () => {
  for (const show of ['matters', 'never']) { const [D, c] = open(level([], { timeLimit: 60, ...row('clock', { show }) })); D.state('clock'); go(D, 4); assert.notEqual(D.state('clock'), 'on'); c.game.time = 55; go(D, 0.3); assert.equal(D.state('clock'), 'on'); }
});
test('locally: hidden in the game or level, on screen in the one area that needs it', () => {
  const l = level(); l.ext.gameSettings = undefined; const id = newRoom(l, 'Cave'); switchRoom(l, id, true); l.parts.push(part('spell_scroll_fireball'));
  const g = { options: { systems: { spells: { show: 'hide' } } } }, [D] = (() => { const c = { ...plain(), level: settle(giveGame(l, g)) }; c.settings = c.level.settings; return [createDisplays(c)]; })(); assert.equal(D.state('spells'), 'on');
  const m = level(); const [E] = (() => { const c = { ...plain(), level: settle(giveGame(m, g)) }; return [createDisplays(c)]; })(); assert.equal(E.state('spells'), 'off');
});
test('spells that cost nothing need no display, and cost nothing', () => {
  const l = level(['spell_scroll_fireball'], row('spells', { free: true, show: 'hide' })); assert.equal(need(l).has('spells'), false); assert.equal(open(l)[0].state('spells'), 'off');
  for (const free of [true, false]) { const S = createSpells({ settings: row('spells', { free }), level: {}, events: { emit() {} } }), id = registry.allSpells().find((x) => x.mana > 10).id; S.add(id); assert.equal(S.costOf(0) === 0, free); }
});
test('screen pieces of the maker\u2019s own free the mode bar', () => { const l = structuredClone(NEEDS.mode); l.parts.push(part('md_hud_counter')); assert.equal(need(l).has('mode'), false); });
test('older switches stay hidden for good; a system that is off shows nothing', () => {
  assert.equal(rowsOf({ settings: { hud: { hearts: false } } }).hearts.show, 'never'); assert.equal(open(level(['mv_gate'], row('quest', { on: false })))[0].state('quest'), 'off');
});
// every piece there is: if the list says its system has something Lad needs, Hidden gives way for it
test('every piece that can hurt Lad, and every piece that brings a display, keeps it on screen or may be hidden for a stated reason', () => {
  const ids = [...new Set([...Object.keys(JSON.parse(META_JSON)), ...registry.allDefs().map((d) => d.id)])]; assert.ok(ids.length > 5000); let hurt = 0, held = 0;
  const sys = Object.fromEntries(SYSTEMS.map((s) => [s.id, { show: 'hide', first: 'start' }]));
  for (const t of ids) {
    const l = level([t], { systems: sys }), needs = neededIn(l), [D] = open(l), rows = systemsIn(l);
    for (const id of needs.keys()) { held++; assert.notEqual(D.state(id), 'off', `${t}: ${id}`); assert.ok(rows.has(id), `${t}: ${id} is needed but has no row`); }
    if (['enemies', 'obstacles'].includes(look.cat(t))) { hurt++; assert.ok(needs.has('hearts') || needs.has('rpg'), t); }
  }
  console.log(`   ${ids.length} pieces, ${hurt} that hurt, ${held} needs`);
});
console.log(n + ' passed');
