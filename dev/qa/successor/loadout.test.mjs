// What Lad carries (systems/hands.js, createEquipment): three weapons at most, two if one takes both hands, whatever the maker sets. And what
// a maker can set (game/weaponsRecord.js): owning more, weapons that wear out, what carrying one does, what dying does to them.
//   node dev/qa/successor/loadout.test.mjs
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { snapshotCarry, restoreCarry } = await import('../../../src/systems/hub.js');
const applyLevelStart = (ctx) => { const g = ctx.level.settings.startGear; if (g?.length) ctx.equipment.start(g); }; // as ui/Hud.js does, which needs a browser
const { handsOf, fitsHim } = await import('../../../src/systems/hands.js'), { getWeapon } = await import('../../../src/systems/api.js');
const { cleanWeapons, mergeWeapons } = await import('../../../src/game/weaponsRecord.js'), { giveGame, settle } = await import('../../../src/game/forPlay.js'), { neededIn } = await import('../../../src/game/systems.js');
const { validateGame } = await import('../../../src/game/GameProject.js');
let fail = 0; const ok = (n, c, d = '') => { if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}${d !== '' ? '  (' + d + ')' : ''}`); };
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const level = (settings = {}, parts = [], ext = {}) => ({ version: 1, name: 'loadout', settings: { killY: -20, ...settings }, ext, parts: [P('block', 'floor', [0, -1, 0], {}, [120, 1, 60]), P('start', 's', [0, 0, 0]), ...parts] });
async function open(l) {
  const w = await makeWorld(settle(l)), inp = stubInput(); setInput(w, inp); applyLevelStart(w.ctx);
  const T = { w, inp, ctx: w.ctx, p: w.player, eq: w.ctx.equipment, id: (i) => w.byId.get(i), step: (k = 1) => { for (let i = 0; i < k; i++) { w.update(1 / 60); inp.clearEdges?.(); } },
    at: (x, z = 0) => { w.player.teleport({ x, y: 0.05, z }); T.step(15); }, die: () => { w.player.kill('test'); T.step(110); },
    press: (k) => { inp[k].pressed = inp[k].held = true; T.step(1); inp[k].pressed = inp[k].held = false; inp[k].released = true; T.step(1); inp[k].released = false; },
    lying: (id) => w.entities.filter((e) => e.part?.type === 'gear_' + id && !e.collected && e.alive !== false) };
  T.step(3); return T;
}
const S = 'wooden_sword', M = 'squeaky_mallet', H = 'grappling_hook', B = 'toy_blaster', D = 'discus', BOW = 'bow', SLING = 'slingshot', GUN = 'boardwalk_shotgun';
const now = (eq) => `${eq.active}/${eq.left}/${eq.stowed}/${eq.back} [${eq.bag.map((x) => x.id)}]`, is = (eq, a, l = null, b = null, bag = []) => now(eq) === `${a}/${l}/${b}/${eq.back} [${bag}]`;

console.log('hands');
ok('sword, mallet, hook, blaster and discus take one hand', [S, M, H, B, D].every((id) => handsOf(getWeapon(id)) === 1)); ok('bow, slingshot and shotgun take two', [BOW, SLING, GUN].every((id) => handsOf(getWeapon(id)) === 2));
{ const { SLICE } = await import('../../../src/successor/curation.js'), known = new Set([S, M, H, B, D, BOW, SLING, GUN]), fresh = [...SLICE.weapon].filter((id) => !known.has(id)); ok('a new weapon in the slice is added to one of the two lines above, so that its hands are a choice and not a guess', !fresh.length, fresh.join()); }
ok('three of one hand fit, with a two-handed one only two', fitsHim([S, M, H].map(getWeapon)) && !fitsHim([S, M, H, B].map(getWeapon)) && fitsHim([BOW, S].map(getWeapon)) && fitsHim([BOW, GUN].map(getWeapon)) && !fitsHim([BOW, S, M].map(getWeapon)));

console.log('picking up, without a menu');
{
  const t = await open(level({}, [P('gear_' + S, 'a', [3, 0, 0]), P('gear_' + M, 'b', [6, 0, 0]), P('gear_' + H, 'c', [9, 0, 0]), P('gear_' + B, 'd', [12, 0, 0]), P('gear_' + BOW, 'e', [20, 0, 0])])), { eq } = t;
  t.at(3); ok('the first is in his right hand', is(eq, S), now(eq)); t.at(6); ok('the second in his right, the first in his left', is(eq, M, S), now(eq)); t.at(9); ok('the third makes three: one goes on his back', is(eq, H, M, S), now(eq));
  t.press('swap'); ok('C: the next comes to his right hand', is(eq, M, S, H), now(eq)); t.press('swap'); t.press('swap'); ok('three times C is once round', is(eq, H, M, S), now(eq));
  t.at(12); ok('a fourth takes the place of the one in his right hand', is(eq, B, M, S), now(eq)); ok('which lies on the ground', t.lying(H).length === 1 && !eq.has(H));
  t.at(20); ok('a bow takes both hands: only the one on his back stays', is(eq, BOW, null, S), now(eq)); ok('and both others lie there', t.lying(B).length === 1 && t.lying(M).length === 1);
  t.press('swap'); ok('the sword in hand, the bow is on his back, not in his left', is(eq, S, null, BOW), now(eq)); t.w.dispose();
}
{
  const t = await open(level({}, [P('gear_' + B, 'd', [3, 0, 0])])), { eq } = t; for (const id of [S, M, H]) { eq.give(id); eq.lock(id); } t.at(3);
  ok('all he has is locked: the weapon stays where it lies', !eq.has(B) && t.lying(B).length === 1 && eq.list.length === 3, now(eq) + ' ' + t.lying(B).length); t.w.dispose();
}
{
  const back = getWeapon('base_jetpack') ? 'base_jetpack' : null, t = await open(level()), { eq } = t;
  if (back) { for (const id of [S, M, H]) eq.give(id); eq.give(back, null, { found: true }); ok('a jetpack is the one on his back: what was there drops', eq.back === back && eq.list.length === 2 && eq.stowed === null, now(eq)); eq.give(BOW, null, { found: true }); ok('and with a bow the jetpack is the second', eq.back === back && eq.list.join() === BOW, now(eq)); }
  t.w.dispose();
}
console.log('owning more');
{
  const t = await open(level({ weapons: { own: true } }, [P('gear_' + B, 'd', [3, 0, 0]), P('gear_' + BOW, 'e', [6, 0, 0])])), { eq } = t; for (const id of [S, M, H]) eq.give(id);
  t.at(3); ok('no room: it goes to the menu', is(eq, H, M, S, [B]) && eq.has(B) && !eq.carries(B), now(eq)); t.at(6); ok('nothing drops', !t.lying(H).length && eq.bag.length === 2);
  eq.take(0); ok('chosen in the menu, it changes with the one in his right hand', eq.active === B && eq.left === M && eq.stowed === S && eq.bag.some((x) => x.id === H), now(eq));
  eq.take(eq.bag.findIndex((x) => x.id === BOW)); ok('never more than two with a bow, also from the menu', eq.active === BOW && eq.carried.length === 2 && eq.bag.length === 3, now(eq));
  eq.stow(BOW); ok('put away', eq.carried.length === 1 && eq.bag.length === 4); const snap = JSON.parse(JSON.stringify(snapshotCarry(t.ctx))); t.w.dispose();
  const u = await open(level({ weapons: { own: true } })); restoreCarry(u.ctx, snap); ok('the next level: carried and owned as before', u.eq.carried.length === 1 && u.eq.bag.length === 4 && [S, M, H, B, BOW].every((id) => u.eq.has(id)), now(u.eq)); u.w.dispose();
}
console.log('what he starts with');
{
  const t = await open(level({ startGear: [S, M, H, B, D] })); ok('five from an old level: three with him, two wait in the menu', is(t.eq, S, M, H, [B, D]), now(t.eq)); t.w.dispose();
  const u = await open(level({ startGear: [S, BOW, M] })); ok('with a bow among them: two', is(u.eq, S, null, BOW, [M]), now(u.eq)); u.w.dispose();
}
{
  const a = await open(level()); for (const id of [S, M, H]) a.eq.give(id); const snap = JSON.parse(JSON.stringify(snapshotCarry(a.ctx))); a.w.dispose();
  const w = await open(level()); restoreCarry(w.ctx, snap); w.eq.start([BOW]); ok('a level\u2019s own starting weapon is in his hand, what does not fit waits', w.eq.active === BOW && w.eq.carried.length === 2 && w.eq.bag.length === 2, now(w.eq)); w.w.dispose();
}
console.log('lent weapons');
{
  const t = await open(level({ wardrobe: { from: 'all', outfits: { archer: { name: 'Archer', wear: {}, gear: [BOW] }, four: { name: 'Four', wear: {}, gear: [S, M, H, B] } } } })), { eq, ctx } = t; for (const id of [S, M, H]) eq.give(id); const was = eq.list.slice().sort().join();
  ctx.wardrobe.wearOutfit('archer'); ok('an outfit\u2019s bow comes into his hands', eq.active === BOW && eq.carried.length === 2 && eq.bag.length === 2, now(eq)); ctx.wardrobe.wearOutfit(null); ok('with the outfit off his own are back', !eq.has(BOW) && eq.list.slice().sort().join() === was && !eq.bag.length, now(eq));
  eq.reset(); ctx.wardrobe.wearOutfit('four'); ok('an outfit with four weapons: three with him, one in the menu', eq.carried.length === 3 && eq.bag.length === 1 && [S, M, H, B].every((id) => eq.has(id)), now(eq)); t.w.dispose();
}
{
  const t = await open(level({ weapons: { own: true }, wardrobe: { from: 'all', outfits: { archer: { name: 'Archer', wear: {}, gear: [BOW] } } } })), { eq, ctx } = t; eq.give(BOW); eq.stow(BOW); eq.give(S);
  ctx.wardrobe.wearOutfit('archer'); ok('his own bow waits in the menu: the outfit takes it out', eq.active === BOW, now(eq)); t.w.dispose();
}
console.log('what counts as a use: only a hit on an enemy or on something that breaks');
{
  const all = [S, M, B, BOW, SLING, GUN, D], bare = (type, pos, scale) => [P(type, 'x', pos, {}, scale)], far = (id) => [B, BOW, SLING, GUN, D].includes(id);
  const cost = async (id, parts, ready = null) => { // one attack of his, straight ahead
    const t = await open(level({ weapons: { kinds: { [id]: { uses: 50 } } } }, parts(far(id) ? 3 : 1.3))), { eq, p } = t; eq.give(id); t.step(5); for (const k of 'xy') { const e = t.id(k); if (e?.isEnemy) { e.hp = e.maxHp = 99; e.behavior = null; } } ready?.(t); p.yaw = 0; const had = !!t.id('x'); t.press('attack'); t.step(150);
    const e = t.id('x'), r = { used: 50 - eq.usesLeft(id), hurt: !!e?.isEnemy && e.hp < 99, gone: had && (!e || e.alive === false || e.broken) }; t.w.dispose(); return r;
  };
  for (const id of all) {
    const miss = await cost(id, () => []), wall = await cost(id, (z) => bare('block', [0, 0, z + 0.7], [3, 3, 1])), foe = await cost(id, (z) => bare('enemy_walker', [0, 0, z])), two = await cost(id, (z) => [P('enemy_walker', 'x', [-0.3, 0, z]), P('enemy_walker', 'y', [0.3, 0, z])]), brick = await cost(id, (z) => bare('brick_block', [0, 0, far(id) ? z : 1.4], [2, 2, 1])), bag = await cost(id, (z) => bare('punching_bag', [0, 0, z]));
    ok(`${id}: a miss and a wall cost nothing, an enemy one use, two at once also one`, !miss.used && !wall.used && foe.hurt && foe.used === 1 && two.used === 1, JSON.stringify([miss, wall, foe, two])); ok(`${id}: bricks cost one use if it breaks them, else none`, brick.used === (brick.gone ? 1 : 0) && (brick.gone || ![S, M, D].includes(id)), JSON.stringify(brick)); ok(`${id}: a punching bag costs nothing`, bag.used === 0, JSON.stringify(bag));
  }
  const hook = await cost(H, () => bare('enemy_walker', [0, 0, 4])), pull = await cost(H, () => bare('block', [0, 0, 6], [4, 6, 1])); ok('the hook: an enemy it catches is one use, pulling himself along a wall none', hook.used === 1 && pull.used === 0, JSON.stringify([hook, pull]));
  const soft = await cost(S, (z) => bare('fun_crumble_meadow_block', [0, 0, z + 0.7])), hard = await cost(BOW, (z) => [P('fun_crumble_meadow_block', 'x', [0, 0, z + 0.7], { breakBy: 'fire' })]); ok('a crate the sword breaks costs one use, one that only fire breaks costs an arrow nothing', soft.used === 1 && hard.used === 0, JSON.stringify([soft, hard]));
}
console.log('wearing out');
{
  const t = await open(level({ weapons: { kinds: { [S]: { uses: 2 } } } }, [P('enemy_walker', 'e', [0, 0, 1.3])])), { eq, p } = t; let broke = 0; t.ctx.events.on('weaponBroke', () => broke++); eq.give(S); t.step(2); p.yaw = 0;
  const swing = (hit) => { const e = t.id('e'); if (e) { e.pos.set(p.pos.x, p.pos.y, p.pos.z + (hit ? 1.2 : 20)); e.hp = e.maxHp = 99; } p.yaw = 0; t.press('attack'); for (let i = 0; i < 45; i++) { t.step(1); } };
  swing(false); ok('a swing at nothing costs nothing', eq.usesLeft(S) === 2, eq.usesLeft(S)); swing(true); ok('one that hits costs one use', eq.usesLeft(S) === 1, eq.usesLeft(S)); swing(true); ok('used up, it breaks and is gone', !eq.has(S) && broke === 1 && eq.active === null, now(eq)); t.w.dispose();
}
{
  const t = await open(level({ weapons: { own: true, kinds: { [B]: { uses: 3 } } } }, [P('gear_' + B, 'a', [3, 0, 0]), P('gear_' + B, 'b', [6, 0, 0])])), { eq } = t; t.at(3); t.at(6); ok('two of a kind that wears out: one in hand, one in the menu', eq.active === B && eq.bag.length === 1, now(eq));
  t.at(0); for (let i = 0; i < 3; i++) { const e = t.w.spawn('enemy_walker', { pos: [0, 0, 3] }); e.hp = e.maxHp = 99; t.p.yaw = 0; t.press('attack'); t.step(40); e.destroy(); } ok('three shots that hit: the second takes the place of the first, whole', eq.active === B && !eq.bag.length && eq.usesLeft(B) === 3, eq.usesLeft(B)); t.w.dispose();
}
{
  const t = await open(level({ weapons: { kinds: { [D]: { uses: 1 }, [BOW]: { uses: 5 } } } }, [P('enemy_walker', 'e', [0, 0, 3])])), { eq } = t; eq.give(D); t.step(3); t.id('e').hp = 99; t.p.yaw = 0; t.press('attack'); for (let i = 0; i < 60 && eq.usesLeft(D); i++) t.step(1); ok('a discus that hits breaks only once it is back', eq.has(D) && eq.usesLeft(D) === 0 && t.p.loadout._discus?.out); t.id('e').destroy(); t.step(200); ok('then it does', !eq.has(D));
  eq.give(BOW); eq.wear(BOW, 2); eq.dropActive(); t.step(3); const e = t.lying(BOW)[0]; ok('dropped, it is as worn as before', e?.part.props.$left === 3, e?.part.props.$left); t.at(e.pos.x, e.pos.z); t.step(120); ok('and picked up again too', eq.usesLeft(BOW) === 3, eq.usesLeft(BOW));
  const snap = JSON.parse(JSON.stringify(snapshotCarry(t.ctx))), u = await open(level({ weapons: { kinds: { [BOW]: { uses: 5 } } } })); restoreCarry(u.ctx, snap); ok('and in the next level', u.eq.usesLeft(BOW) === 3); u.w.dispose(); t.w.dispose();
}
console.log('what carrying does');
{
  const t = await open(level({ weapons: { own: true, kinds: { [M]: { effects: [{ id: 'speed', value: -20 }] }, [S]: { effects: [{ id: 'hearts', value: 1 }] } } } })), { eq, ctx } = t, most = ctx.game.maxHearts; eq.give(M); t.step(2); ok('a heavy mallet slows him', Math.abs(ctx.effects.total('speed') - 0.8) < 1e-9);
  eq.give(H); eq.give(B); t.step(2); ok('also on his back', eq.stowed === M && Math.abs(ctx.effects.total('speed') - 0.8) < 1e-9, now(eq)); eq.stow(M); t.step(2); ok('in the menu it does nothing', ctx.effects.total('speed') === 1);
  eq.give(S); t.step(2); ok('another gives him a heart', ctx.game.maxHearts === most + 1); eq.dropActive(); t.step(2); ok('until he drops it', ctx.game.maxHearts === most); t.w.dispose();
}
console.log('dying');
const course = [P('gear_' + S, 'a', [3, 0, 0]), P('checkpoint', 'cp', [9, 0, 0]), P('gear_' + M, 'b', [15, 0, 0])];
{
  const t = await open(level({}, course)), { eq } = t; t.at(3); t.at(9); t.at(15); ok('one before the checkpoint, one after', eq.has(S) && eq.has(M)); t.die(); ok('unset: weapons go back with the rest of the level', eq.has(S) && !eq.has(M) && t.lying(M).length === 1, now(eq)); t.w.dispose();
}
{
  const t = await open(level({ onDeath: 'keep' }, course)), { eq } = t; t.at(3); t.at(9); t.at(15); t.die(); ok('"Keep progress": he has both', eq.has(S) && eq.has(M) && !t.lying(M).length, now(eq)); t.w.dispose();
}
{
  const t = await open(level({ dying: { gear: 'keep' } }, course)), { eq } = t; t.at(3); t.at(9); t.at(15); const held = now(eq); for (const k of [1, 2]) { t.die(); ok(`kept, death ${k}: he has both, in the same hands, and none lies there again`, now(eq) === held && !t.lying(M).length && !t.lying(S).length, now(eq)); } t.w.dispose();
}
{
  const t = await open(level({ dying: { gear: 'lose' }, startGear: [H] }, course)), { eq } = t; t.at(3); t.at(9); t.at(15); t.die(); ok('lost: only what he started with', now(eq) === `${H}/null/null/null []`, now(eq)); ok('and both lie where he found them', t.lying(S).length === 1 && t.lying(M).length === 1 && Math.abs(t.lying(S)[0].pos.x - 3) < 0.1);
  t.die(); ok('still there after another death', t.lying(S).length === 1 && t.lying(M).length === 1, [t.lying(S).length, t.lying(M).length]); t.at(3); ok('he can fetch them', eq.has(S)); t.die(); ok('and lose them again', !eq.has(S) && t.lying(S).length === 1); t.w.dispose();
}
{
  const t = await open(level({ dying: { gear: 'lose' }, weapons: { kinds: { [M]: { dies: 'keep' } } } }, [P('gear_' + S, 'a', [3, 0, 0]), P('gear_' + M, 'b', [6, 0, 0]), P('gear_' + H, 'c', [9, 0, 0], { $dies: 'keep' }), P('checkpoint', 'cp', [12, 0, 0])])), { eq } = t; for (const x of [3, 6, 9, 12]) t.at(x); t.die();
  ok('a kind of weapon, and one placed weapon, can be kept where all others are lost', !eq.has(S) && eq.has(M) && eq.has(H), now(eq)); t.w.dispose();
}
{
  const t = await open(level({}, course)), { eq } = t; t.at(3); t.at(9); t.at(15); t.w.restart(); applyLevelStart(t.ctx); t.step(3); ok('starting the level again takes all of them back', !t.ctx.equipment.carried.length && !t.ctx.equipment.bag.length); t.w.dispose();
}
console.log('settings');
{
  const rec = cleanWeapons({ own: true, junk: 1, kinds: { [S]: { uses: 5000, effects: [{ id: 'speed', value: '-10' }, { nope: 1 }], dies: 'lose' }, '<b>': { uses: 1 }, [M]: { dies: 'what' } } });
  ok('only what is understood is stored', JSON.stringify(rec) === JSON.stringify({ own: true, kinds: { [S]: { uses: 999, effects: [{ id: 'speed', value: -10 }], dies: 'lose' } } }), JSON.stringify(rec));
  const g = validateGame({ format: 'toybox-game', title: 'g', levels: { a: { level: level() } }, options: { weapons: { own: true, kinds: { [S]: { uses: 10, effects: [{ id: 'speed', value: -10 }] } } }, dying: { gear: 'lose' } } }).game;
  const l = settle(giveGame(level({ weapons: { kinds: { [S]: { uses: 0 } } } }), g)); ok('the game says it, the level changes one thing', l.settings.weapons.own === true && l.settings.weapons.kinds[S].uses === 0 && l.settings.weapons.kinds[S].effects.length === 1 && l.settings.dying.gear === 'lose', JSON.stringify(l.settings.weapons));
  ok('an area joins in the same way', mergeWeapons(l.settings.weapons, { own: false }).own === false);
  const has = (w) => neededIn(settle(level({ weapons: w }, [P('gear_' + S, 'a', [3, 0, 0])]))).get('weapon'); ok('a weapon that wears out needs its display', !has({}) && has({ kinds: { [S]: { uses: 5 } } }) === 'wears out' || /wears out/.test(has({ kinds: { [S]: { uses: 5 } } }) || ''), has({ kinds: { [S]: { uses: 5 } } }));
}
console.log(fail ? `${fail} failed` : 'all ok'); process.exit(fail ? 1 : 0);
