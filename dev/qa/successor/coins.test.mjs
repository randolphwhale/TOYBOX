// Coins are the only money, and the maker sets the coin bonus (w, 25 December 2026). Headless.
//   node dev/qa/successor/coins.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { prepareJourney } = await import('../../../src/game/Journey.js'), { createDisplays } = await import('../../../src/play/displays.js'), { describeAction } = await import('../../../src/logic/vocab.js');
const { balance } = await import('../../../src/game/Balance.js'), { resolveStock } = await import('../../../src/systems/shop.js'), { neededIn } = await import('../../../src/game/systems.js'), { storable } = await import('../../../src/editor/scope.js');
const { validateGame, makeGame } = await import('../../../src/game/GameProject.js'), { giveGame, settle } = await import('../../../src/game/forPlay.js'), { coinBonus } = await import('../../../src/core/coinBonus.js');
const ROOT = path.resolve(import.meta.dirname, '../../..');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const play = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); s.g = s.w.game; s.toasts = []; s.w.ctx.events.on('toast', (t) => s.toasts.push(t)); return s; };
const one = (s, type) => s.w.entities.find((e) => e.part?.type === type);

{ // ---- one purse
  const s = play([P('vendor_stall', [6, 0, 0], { props: { stock: 'key:30x1, heart:5' } })], { objectives: [{ type: 'collect', tag: 'coin', count: 60 }] }), { g } = s, seen = []; s.w.ctx.events.on('purse', (p) => seen.push(p));
  assert.equal('sparks' in g, false); g.addCoins(40); assert.deepEqual([g.coins, g.found], [40, 40]); assert.equal(s.w.ctx.objectives.list[0].n, 40);
  const stall = one(s, 'vendor_stall'); stall.openShop(); assert(stall.buy(0)); assert.deepEqual([g.coins, g.found, g.keys], [10, 40, 1]); assert.equal(s.w.ctx.objectives.list[0].n, 40, 'a collect goal keeps what was found');
  g.earnCoins(25, 'quest'); assert.deepEqual([g.coins, g.found], [35, 40]); assert.equal(s.w.ctx.objectives.list[0].n, 40, 'pay is not picked up');
  assert.equal(g.spendCoins(36), false); assert.equal(g.coins, 35); assert(g.canAfford(35)); assert.deepEqual(seen.map((p) => [p.added, p.why]), [[40, 'coin'], [-30, 'spend'], [25, 'quest']]); assert.deepEqual(s.errs, []);
} ok('shops, pay and goals share one purse');

{ // ---- the bonus goes by coins found
  const s = play(), { g } = s; g.hearts = 2; g.addCoins(99); assert.equal(g.hearts, 2); g.spendCoins(90); g.addCoins(1); assert.deepEqual([g.coins, g.hearts, g.maxHearts], [10, 3, 3], 'heals');
  g.spendCoins(10); g.addCoins(100); assert.deepEqual([g.hearts, g.maxHearts], [4, 4], 'one more when full'); g.earnCoins(500); assert.equal(g.maxHearts, 4, 'pay earns no hearts'); g.addCoins(1000); assert.equal(g.maxHearts, 6, 'up to six'); assert(s.toasts.includes('100 coins! +1 heart'));
} ok('a heart every 100 found, whatever was spent');

{ // ---- what the maker can set
  const b = (coinBonus) => { const s = play([], { coinBonus }); s.g.hearts = 1; return s; }; let s = b({ every: 10, give: 'heart' }); s.g.addCoins(25); assert.equal(s.g.hearts, 3); s = b({ every: 10, give: 'none' }); s.g.addCoins(500); assert.deepEqual([s.g.hearts, s.g.maxHearts, s.toasts.length], [1, 3, 0]);
  s = b({ every: 50, give: 'key' }); s.g.addCoins(100); assert.deepEqual([s.g.keys, s.g.hearts], [2, 1]); s = b({ every: 5, give: 'power:wings' }); s.g.addCoins(5); assert(s.p.hasPowerup('wings')); assert.deepEqual(s.errs, []);
  s = b({ every: 5, give: 'channel', channel: 'C' }); let on = 0; const set = s.w.ctx.signals.pulse; s.w.ctx.signals.pulse = function (c, ...a) { if (c === 'C') on++; return set.call(this, c, ...a); }; const at = s.w.ctx.signals.set; s.w.ctx.signals.set = function (c, v, ...a) { if (c === 'C' && v) on++; return at.call(this, c, v, ...a); }; s.g.addCoins(5); assert(on > 0, 'the channel'); assert.deepEqual(s.errs, []);
  s = b({ every: 0 }); s.g.addCoins(100); assert.equal(s.g.hearts, 2, 'nonsense falls back to 100');
  const l = { settings: { inherit: 'level' }, ext: { atlas: { current: 'b', rooms: [{ id: 'main', level: { settings: { coinBonus: { every: 5, give: 'key' } } } }, { id: 'b' }] } } }; assert.equal(storable(l, { coinBonus: undefined }).coinBonus, null, 'an area can go back to the usual');
  const game = validateGame({ ...makeGame({ title: 'G', levels: { a: { version: 1, name: 'a', settings: {}, parts: [] } } }), options: { coinBonus: { every: 20, give: 'key', x: 1 } } }).game; assert.deepEqual(game.options.coinBonus, { every: 20, give: 'key' });
  const under = (settings) => coinBonus(settle(giveGame({ settings, ext: {}, parts: [] }, game)).settings); assert.deepEqual([under({}).give, under({ coinBonus: { every: 7, give: 'none' } }).give], ['key', 'none'], 'the level wins over the game'); assert.deepEqual([under({ coinBonus: null }).give, under({ coinBonus: null }).every], ['heart', 100], 'and can go back to the usual');
} ok('how many coins, and what they give');

{ // ---- levels and saves from when shops took sparks
  const s = play([], {}, { balance: balance({ sparks: 0 }) }), { g } = s, R = s.w.ctx.rules; g.addCoins(5); assert.equal(g.coins, 5, 'a coin is worth at least itself');
  R.run({ do: 'give', value: 'sparks', n: 7 }); assert.deepEqual([g.coins, g.found], [12, 5]); assert(s.toasts.includes('+ 7 x Coins')); R.run({ do: 'take', value: 'spark', n: 2 }); assert.equal(g.coins, 10);
  assert.equal(describeAction({ do: 'give', value: 'spark', n: 3 }).includes('spark'), false);
  const D = createDisplays({ level: { settings: { systems: { coins: { first: 'rule' } } }, parts: [] }, game: { coins: 0 } }); D.set('sparks', true); assert.equal(D.visible('coins'), true); assert(neededIn({ parts: [P('vendor_stall', [0, 0, 0])], settings: {} }).has('coins'), 'a shop needs the counter');
  const rec = { '["purse"]': { coins: 130, keys: 1, sparks: 45 } }, ctx = { ...s.w.ctx, level: { settings: {}, ext: { atlas: { memory: { purse: 'game' }, rooms: [] } }, parts: [] }, entities: [], game: g }; prepareJourney(ctx, { data: { journeys: rec }, _journey: { level: 'x' } });
  g.reset(); ctx.journey.restore(); assert.deepEqual([g.coins, g.found, g.keys], [45, 130, 1]); g.hearts = 1; g.addCoins(69); assert.equal(g.hearts, 1, 'no second bonus for 100'); g.addCoins(1); assert.equal(g.hearts, 2); ctx.journey.capture(); assert.deepEqual(rec['["purse"]'], { coins: 115, keys: 1, found: 200 });
  const w = play([], {}, { balance: { sparks: 3, price: 0.5 } }); w.g.addCoins(4); assert.deepEqual([w.g.coins, w.g.found], [12, 4]); assert.equal(resolveStock(w.w.ctx, 'heart:8')[0].price, 4);
} ok('older levels and saves keep their money');

{ // ---- a thief takes coins; picking them up again is no second bonus
  const s = play([P('realm_tax_collector', [4, 0, 4])]), { g } = s, e = one(s, 'realm_tax_collector'); g.addCoins(100); assert.equal(g.maxHearts, 4); e.steal(s.w.ctx); assert.deepEqual([g.coins, g.found, e.loot], [95, 95, 5]); g.addCoins(5); assert.deepEqual([g.found, g.maxHearts], [100, 4]);
} ok('stolen coins');

{ // ---- nothing brings a second currency back
  const bad = [], walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.js$/.test(f) && !/\.gen\.js$/.test(f)) readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/addSparks|spendSparks|\bgame\??\.sparks\b|hud-count\.spark|(\d|\}|[Ff]or|with|enough|[Ss]pend|[Cc]osts?|[Ww]orth) [Ss]parks\b/.test(l)) bad.push(path.relative(ROOT, p) + ':' + (i + 1)); }); } }; walk(path.join(ROOT, 'src')); assert.deepEqual(bad, [], 'money is coins: game.earnCoins / spendCoins, and the word coins');
} ok('no other money in the code');
console.log(n + ' passed');
