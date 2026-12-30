// Lad's health as hearts, a number or a bar, without any RPG, and the damage numbers beside it. Headless.
//   node dev/qa/successor/health.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { healthOf, cleanHealth, HEALTH_SHOWN } = await import('../../../src/core/health.js'), { giveGame, settle } = await import('../../../src/game/forPlay.js'), { validateGame, makeGame } = await import('../../../src/game/GameProject.js');
const { prepareJourney } = await import('../../../src/game/Journey.js'), { createDisplays } = await import('../../../src/play/displays.js'), { systemsIn, neededIn } = await import('../../../src/game/systems.js'), { ACTIONS } = await import('../../../src/logic/actions.js');
const { effectText } = await import('../../../src/play/effects.js'), { SYSTEM } = await import('../../../src/game/systemsList.js'), { cleanRows } = await import('../../../src/game/systemsRecord.js'), { storable } = await import('../../../src/editor/scope.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const play = (health, parts = [], more = {}) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings: { ...(health ? { health } : {}), ...more } }); s.settle(5); s.g = s.w.game; s.told = []; s.toasts = []; s.w.ctx.events.on('health', (p) => s.told.push(p.change)); s.w.ctx.events.on('toast', (t) => s.toasts.push(t)); return s; };
const hit = (s, k = 1, by) => { s.p.iframes = 0; s.p.hurt(k, { attacker: by, knockback: false }); return s.g.health; };
const strong = (power) => ({ isEnemy: true, part: { props: { $power: power } } });
const POINTS = { show: 'number' };

{ // ---- nothing set: as it always was
  const s = play(); assert.deepEqual([s.g.hearts, s.g.maxHearts, s.g.health, s.g.maxHealth], [3, 3, 3, 3]); assert.equal(hit(s), 2); assert.equal(hit(s, 1, strong(1.3)), 1, 'hearts stay whole'); assert.equal(hit(s, 1, strong(0.2)), 0, 'one heart is the least'); assert(s.p.dead);
  s.run(120); assert.deepEqual([s.g.health, s.p.dead], [3, false]); assert.deepEqual(s.told, [-1, -1, -1], 'coming back is no healing'); assert.deepEqual(s.errs, []);
} ok('three hearts when nothing is set');

{ // ---- hearts of another number
  const s = play({ show: 'hearts', max: 5, hit: 2 }); assert.equal(s.g.maxHearts, 5); assert.equal(hit(s), 3); s.g.heal(1); assert.equal(s.g.health, 4, 'a heart is a heart'); for (let i = 0; i < 9; i++) s.g.addHeart(); assert.equal(s.g.maxHearts, 8, 'three more than he starts with');
  const t = play({ show: 'hearts', max: 9 }); for (let i = 0; i < 9; i++) t.g.addHeart(); assert.equal(t.g.maxHearts, 10, 'never more than ten');
} ok('how many hearts, and how many a hit takes');

for (const show of ['number', 'bar']) { // ---- points
  const s = play({ show }); assert.deepEqual([s.g.health, s.g.maxHealth, s.g.healthKind.show], [100, 100, show]); assert.equal(hit(s), 90); assert.equal(hit(s, 1, strong(1.2)), 78, 'to the point'); assert.equal(hit(s, 2), 58); assert.equal(hit(s, 1, strong(0.01)), 57, 'a point at least');
  s.g.heal(1); assert.equal(s.g.health, 67); s.g.heal(99); assert.equal(s.g.health, 100); assert.equal(s.g.hearts, s.g.maxHearts); assert.deepEqual(s.told, [-10, -12, -20, -1, 10, 33]);
  let hits = 0; while (!s.p.dead && hits < 50) { hit(s); hits++; } assert.deepEqual([hits, s.g.health], [10, 0]); s.run(120); assert.equal(s.g.health, 100); assert.equal(s.w.ctx.kits?.rpg, undefined, 'no RPG in sight'); assert.deepEqual(s.errs, []);
} ok('points as a number or a bar, no RPG needed');

{ // ---- odd amounts never leave a crumb behind
  for (const [max, one] of [[100, 30], [7, 3], [101, 9], [1, 1], [9999, 7]]) { const s = play({ show: 'bar', max, hit: one }); s.g.heartsMoved(0); for (let i = 0, left = max; left > 0 && i < 40; i++) { left = Math.max(0, left - one); s.g.damage(1); assert.equal(s.g.health, left, `${max}/${one}`); assert.equal(s.g.hearts === 0, left === 0); }
    s.g.fillHearts(); s.g.addHeart(); s.g.heal(1); assert.equal(s.g.hearts, s.g.maxHearts); assert.equal(s.g.health, max + one); s.w.ctx.effects.set('hat', [{ id: 'hearts', value: 2 }]); assert.equal(s.g.health, max + 3 * one); assert.equal(s.g.hearts, s.g.maxHearts); s.w.ctx.effects.clear('hat'); assert.equal(s.g.health, max + one); }
} ok('whole points, whatever the amounts');

{ // ---- what gives and takes hearts elsewhere
  const s = play(POINTS), { g } = s; g.damage(3); g.addCoins(100); assert.equal(g.health, 80); assert.match(s.toasts.at(-1), /\+10 health/); g.fillHearts(); g.addCoins(100); assert.equal(g.maxHealth, 110);
  const R = s.w.ctx.rules, rule = (a) => R.run(a); g.fillHearts(); rule({ do: 'take', value: 'hearts', n: 25 }); assert.equal(g.health, 85, 'a rule counts in what is on screen'); rule({ do: 'give', value: 'heart', n: 5 }); assert.equal(g.health, 90);
  s.w.ctx.effects.set('limit', [{ id: 'heartLimit', value: 1 }]); assert.equal(g.health, 10, 'One Hit is one ordinary hit'); assert.equal(effectText([{ id: 'hearts', value: 2 }], g.healthKind), '+20 health'); assert.equal(effectText([{ id: 'hearts', value: 2 }]), '+2 hearts'); assert.deepEqual(s.errs, []);
} ok('coins, rules and clothes');

{ // ---- a real enemy and a real pickup
  const s = play(POINTS, [P('heart', [0, 0.8, 6])]); s.g.damage(5); const it = s.w.entities.find((e) => e.part?.type === 'heart'); assert(it, 'heart'); s.p.pos.copy(it.pos); s.run(10); assert.equal(s.g.health, 60);
  const e = play(POINTS, [P('enemy_walker', [0, 0, 2], { props: { $power: 1.5 } })]); for (let i = 0; i < 900 && e.g.health === 100; i++) e.run(1); assert.equal(e.g.health, 85); assert.deepEqual([...s.errs, ...e.errs], []);
} ok('a walker with 1.5 times the power takes 15');

{ // ---- game, level, area
  const game = validateGame({ ...makeGame({ title: 'G', levels: { a: { version: 1, name: 'a', settings: {}, parts: [] } } }), options: { health: { show: 'bar', max: 50, hit: 5, junk: 1 } } }).game; assert.deepEqual(game.options.health, { show: 'bar', max: 50, hit: 5 });
  const at = (settings, ext = {}) => { const { show, max, hit: one } = healthOf(settle(giveGame({ settings, ext, parts: [] }, game)).settings); return [show, max, one]; }; assert.deepEqual(at({}), ['bar', 50, 5]); assert.deepEqual(at({ health: { show: 'number', max: 200, hit: 25 } }), ['number', 200, 25]); assert.deepEqual(at({ health: null }), ['hearts', 3, 1], 'back to hearts here');
  const area = { settings: { inherit: 'level' }, ext: { atlas: { current: 'b', rooms: [{ id: 'main', level: { settings: { health: { show: 'number', max: 80, hit: 8 } } } }, { id: 'b' }] } } }; assert.equal(healthOf(settle(structuredClone(area)).settings).max, 80); assert.equal(storable(area, { health: undefined }).health, null);
  assert.equal(cleanHealth({ show: 'hearts', max: 3, hit: 1 }), undefined); for (const h of [null, 7, { show: 'x' }, { show: 'bar', max: -4, hit: 'a' }, { max: 1e9 }]) { const k = healthOf({ health: h }); assert(k.max >= 1 && k.hit >= 1 && k.hit <= k.max && HEALTH_SHOWN.some(([id]) => id === k.show), JSON.stringify(k)); }
} ok('the whole game, a level, an area');

{ // ---- from one way of counting to another: he is as well as he was, and keeps what he found
  const data = {}, src = { data, _journey: { level: 'x', policy: { health: 'game' } }, commit() {} }, go = (health, before) => { const s = play(health); prepareJourney(s.w.ctx, src); if (before) s.w.ctx.journey.restore(); return s; };
  const a = go(undefined); a.g.addHeart(); a.g.hearts = 2; a.w.ctx.journey.capture(); const b = go(POINTS, true); assert.deepEqual([b.g.health, b.g.maxHealth], [55, 110]); b.w.ctx.journey.capture(); const c = go(undefined, true); assert.deepEqual([c.g.health, c.g.maxHealth], [2, 4]);
  c.g.fillHearts(); c.w.ctx.journey.capture(); const d = go({ show: 'bar', max: 100, hit: 30 }, true); assert.deepEqual([d.g.health, d.g.maxHealth], [130, 130]); d.g.hearts = 1 / 30; d.w.ctx.journey.capture(); assert.equal(go(undefined, true).g.health, 1, 'never carried to nothing');
} ok('travelling between hearts and points');

{ // ---- damage numbers: a display of their own, off until asked for, not listed until then
  const D = (systems, ext = {}) => createDisplays({ level: { settings: { systems }, ext, parts: [] }, game: { hearts: 3, maxHearts: 3 } }); assert.equal(D({}).visible('damage'), false); assert.equal(D({ damage: { on: true } }).visible('damage'), true); assert.equal(D({ damage: { on: false } }).visible('damage'), false);
  const r = D({}); r.set('damage', true); assert.equal(r.visible('damage'), true); r.set('damage', false); assert.equal(r.visible('damage'), false); const q = D({ damage: { on: true } }); q.set('damage', false); assert.equal(q.visible('damage'), false);
  const L = (systems) => ({ settings: { systems }, ext: {}, parts: [] }); assert(!systemsIn(L({})).has('damage')); assert(systemsIn(L({ damage: { on: true } })).has('damage')); assert(!neededIn(L({ damage: { on: true } })).has('damage')); assert.deepEqual(cleanRows({ damage: { on: true } }), { damage: { on: true } }); assert(SYSTEM.damage.optional);
  const s = play(undefined, [], { systems: { damage: { on: true } } }); assert.equal(s.w.ctx.kits?.rpg, undefined, 'numbers bring no RPG');
} ok('damage numbers stand on their own');

{ // ---- RPG on: its own HP, as before
  const s = play({ show: 'bar', max: 500, hit: 50 }, [], { systems: { rpg: { on: true } } }), { ensureKits } = await import('../../../src/kits/load.js').then((m) => ({ ensureKits: m.ensureKits || m.loadKits })).catch(() => ({}));
  if (s.w.ctx.kits?.rpg) { s.run(3); assert.deepEqual([s.g.maxHearts, s.g.healthKind.show], [3, 'hearts']); } else console.log('   (the RPG kit is not loaded headless here:', !!ensureKits, ')');
} ok('RPG keeps its own health');
console.log(`\n${n} checks passed`);
