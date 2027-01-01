// "When the hero dies", kind by kind and piece by piece (play/deathRule.js, play/stays.js): what goes back to the checkpoint and what stays.
// Levels saved while there were six other kinds (coins, items, doors, things, goals) must go on as they did: most tests here still say it in
// those words. The five kinds of today are tried in 'the five kinds'. Headless, some seconds.   node dev/qa/successor/comeBack.test.mjs [--verbose] [--only=text]        the editor: comeBackBrowser.test.mjs
import { engine, makeWorld, stubInput, setInput, silence, finish, flag, opt, log } from '../lib.mjs';
import { KIND_IDS, GROUP_IDS, groupOf, kindOf, kindsOf, canChange, comeBack, cleanComeBack, presetOf, withKind } from '../../../src/play/deathRule.js';
import { settle, giveGame, settingsOf } from '../../../src/game/forPlay.js';
import { validateGame } from '../../../src/game/GameProject.js';
const fails = []; let n = 0; const only = opt('only', '');
const ok = (c, what, extra = '') => { n++; if (!c) fails.push(what + (extra !== '' ? ` (${extra})` : '')); if (flag('verbose')) log((c ? '  ok   ' : '  FAIL ') + what + (extra !== '' ? ` (${extra})` : '')); };
const E = await engine(); const S = silence();
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const LV = (parts, settings = {}, ext = {}) => ({ version: 1, name: 'comeBack', settings: { killY: -20, ...settings }, ext, parts: [P('block', 'floor', [0, -1, 0], {}, [120, 1, 60]), P('start', 's', [0, 0, 0]), P('checkpoint', 'cp', [4, 0, 0]), ...parts] });
async function open(level) {
  const w = await makeWorld(settle(level)), inp = stubInput(); setInput(w, inp);
  const T = { w, inp, g: w.game, ctx: w.ctx, p: w.player, id: (i) => w.byId.get(i), of: (t) => w.entities.filter((e) => e.part.type === t && e.alive !== false),
    step: (k = 1) => { for (let i = 0; i < k; i++) { w.update(1 / 60); inp.clearEdges?.(); } },
    at: (x, z = 0) => { w.player.teleport({ x, y: 0.05, z }); T.step(15); },
    beat: (i) => { T.id(i).die('poof'); T.step(60); }, die: () => { w.player.kill('test'); T.step(100); } };
  T.step(3); T.at(4); return T;
}
const test = async (name, fn) => { if (only && !name.includes(only)) return; try { await fn(); } catch (e) { fails.push(`${name} crashed: ${(e.stack || e).toString().split('\n').slice(0, 4).join(' | ')}`); } };
const things = () => [P('coin', 'c1', [9, 0, 0]), P('coin', 'c2', [12, 0, 0]), P('key', 'k', [15, 0, 0]), P('enemy_walker', 'e', [9, 0, 20]), P('enemy_walker', 'e2', [15, 0, 20]), P('wooden_crate', 'w', [20, 0, 10]), P('switch', 'sw', [30, 0, 0], { channel: 'A' }), P('door', 'd', [34, 0, 8], { channel: 'A' })];
const play = async (s) => { const t = await open(LV(things(), s)); t.at(9); t.at(15); t.beat('e'); t.w.signals.set('A', true); t.step(30); t.die(); return t; };
const seen = (t) => [t.g.coins, t.g.keys, !!t.id('e'), !!t.id('c1') && !t.id('c1').collected, t.w.signals.get('A')].join();

await test('wobbler after death', async () => {
  for (const rule of ['back', 'stay']) {
    const t = await open(LV([P('wobbler', 'w', [9, 0, 20])], { comeBack: { enemies: rule } }));
    try {
      t.beat('w');
      t.die();
      const e = t.id('w');
      ok(rule === 'stay' ? !e : e?.part.type === 'wobbler' && !e.dead && e.object3D.visible, 'Wobbler follows the enemy rule after death: ' + rule);
    } finally { t.w.dispose(); }
  }
});

await test('kinds', async () => {
  ok(await play({}).then(seen) === '0,0,true,true,false', 'nothing chosen: everything goes back'); ok(await play({ onDeath: 'keep' }).then(seen) === '1,1,false,false,true', 'keep progress: nothing does');
  for (const s of [{ comeBack: { coins: 'stay' } }, { onDeath: 'keep', comeBack: { enemies: 'back', items: 'back', doors: 'back', things: 'back', goals: 'back' } }]) {
    const t = await play(s); ok(seen(t) === '1,0,true,false,false', 'enemies come back, coins stay collected', seen(t)); ok(!t.id('e').dead && t.id('e').object3D.visible && t.id('e').colliders.every((c) => c.enabled && !c.removed && t.w.col.all.has(c)), 'the enemy is really there', [t.id('e').dead, t.id('e').object3D.visible, t.id('e').colliders.length]);
    t.at(12); ok(t.g.coins === 2, 'and the next coin counts on', t.g.coins); t.beat('e'); t.die(); ok(t.g.coins === 2 && !!t.id('e') && !t.id('c1') && !t.id('c2'), 'the same after a second death', t.g.coins); t.w.dispose();
  }
  { const t = await play({ comeBack: { enemies: 'stay' } }); ok(seen(t) === '0,0,false,true,false', 'enemies stay beaten, the rest goes back', seen(t)); ok(!!t.id('e2') && !t.id('e2').dead, 'the other enemy is still there'); t.beat('e2'); t.die(); ok(!t.id('e') && !t.id('e2'), 'and beaten as well after a second death'); t.w.dispose(); }
  { const t = await play({ comeBack: { doors: 'stay' } }); ok(seen(t) === '0,1,true,true,true', 'the switch stays on and the key in his pocket', seen(t)); ok(!t.id('k'), 'the key is not lying there again'); t.w.dispose(); }
  { const t = await play({ onDeath: 'keep', comeBack: { enemies: 'back' } }); ok(seen(t) === '1,1,true,false,true', 'only the enemies come back', seen(t)); t.w.dispose(); }
  { const t = await play({ onDeath: 'keep', comeBack: { coins: 'back' } }); ok(seen(t) === '0,1,false,true,true', 'only the coins come back', seen(t)); t.at(9); ok(t.g.coins === 1, 'and can be collected', t.g.coins); t.w.dispose(); }
});
await test('one piece', async () => {
  const t = await open(LV([P('coin', 'c1', [9, 0, 0], { $dies: 'stay' }), P('coin', 'c2', [12, 0, 0]), P('enemy_walker', 'boss', [9, 0, 20], { $dies: 'stay' }), P('enemy_walker', 'e', [15, 0, 20])]));
  t.at(9); t.at(12); t.beat('boss'); t.beat('e'); t.die(); ok(t.g.coins === 1 && !t.id('c1') && !!t.id('c2'), 'one coin stays collected and is counted', t.g.coins); ok(!t.id('boss') && !!t.id('e'), 'one enemy stays beaten'); t.w.dispose();
  const u = await open(LV([P('enemy_walker', 'boss', [9, 0, 20], { $dies: 'back' }), P('enemy_walker', 'e', [15, 0, 20])], { onDeath: 'keep' })); u.beat('boss'); u.beat('e'); u.die(); ok(!!u.id('boss') && !u.id('e'), 'with progress kept, one enemy comes back'); u.w.dispose();
});
await test('no dead ends', async () => {
  { // what beating them opened stays open; the rule does not run twice
    const t = await open(LV([P('enemy_walker', 'e', [9, 0, 20], { $group: 'guards' }), P('door', 'd', [34, 0, 8], { channel: 'A' }), P('block', 'b', [40, 0, 8], { $group: 'bridge', $hidden: true })], { comeBack: { enemies: 'stay' }, objectives: [{ type: 'defeat', count: 1 }, { type: 'collect', tag: 'coin', count: 5 }] },
      { vars: { n: { value: 0 } }, rules: [{ id: 'r', when: { on: 'defeatedAll', group: 'guards' }, then: [{ do: 'setChannel', channel: 'A', value: true }, { do: 'appear', group: 'bridge' }, { do: 'addVar', name: 'n', value: 1 }, { do: 'give', value: 'coin', n: 3 }] }] }));
    t.beat('e'); t.step(30); const before = [t.w.signals.get('A'), !t.id('b').inactive, t.ctx.rules.vars.get('n'), t.g.coins].join(); ok(before === 'true,true,1,3', 'the rule ran', before);
    t.die(); t.step(60); const after = [t.w.signals.get('A'), !t.id('b').inactive, t.ctx.rules.vars.get('n'), t.g.coins].join(); ok(after === before, 'the door, the bridge, the counter and the reward are still there, once', after);
    ok(t.id('b').colliders.every((c) => c.enabled), 'the bridge can be stood on'); ok(t.ctx.objectives.list[0].n === 1 && t.ctx.rules.groups.defeated('guards') === 1, 'the goal counts it', t.ctx.objectives.list[0].n); t.w.dispose();
  }
  { // a key out of a beaten enemy: lying there, and picked up
    const t = await open(LV([P('enemy_walker', 'e', [9, 0, 12], { $inside: { items: [{ piece: 'key' }] } })], { comeBack: { enemies: 'stay' } }));
    t.beat('e'); t.step(120); ok(t.of('key').length === 1, 'the enemy drops its key', t.of('key').length); t.die(); ok(t.of('key').length === 1 && !t.id('e'), 'the key still lies there', t.of('key').length);
    const k = t.of('key')[0]; t.at(k.pos.x, k.pos.z); t.step(40); ok(t.g.keys === 1, 'he can pick it up', t.g.keys); t.die(); ok(t.g.keys === 1 && !t.of('key').length, 'and has it still after a death', t.g.keys); t.g.useKey(); t.die(); t.w.dispose();
  }
  { // a box that stays empty, a box that is full again while the coins stay
    const box = () => [P('wooden_crate', 'w', [12, 0, 6], { $inside: { items: [{ piece: 'coin', count: 2 }] } })];
    for (const [s, full] of [[{ comeBack: { things: 'stay' } }, false], [{ comeBack: { coins: 'stay' } }, true]]) { const t = await open(LV(box(), s)); const w = t.id('w'); w.onHit?.({ kind: 'pound', damage: 9, from: t.p }, t.ctx); t.step(120); const broke = !t.id('w'), lay = t.of('coin').length; t.die(); ok(broke && lay === 2 && !!t.id('w') === full && t.of('coin').length === 2, full ? 'the crate is whole and its coins lie there' : 'the crate stays broken and its coins lie there', [broke, lay, !!t.id('w'), t.of('coin').length]); t.w.dispose(); }
  }
});
await test('money', async () => {
  const t = await open(LV([P('coin', 'c1', [9, 0, 0]), P('coin', 'c2', [12, 0, 0])], { comeBack: { coins: 'stay' }, dying: { coins: 1 } })); t.at(9); t.at(12); t.die(); t.step(60); ok(t.g.coins === 1, 'what dying costs is taken once', t.g.coins); t.die(); t.step(60); ok(t.g.coins === 0, 'and again at the next death', t.g.coins); t.w.dispose();
  const u = await open(LV([P('coin', 'c1', [9, 0, 0]), P('coin', 'c2', [12, 0, 0])], { comeBack: { coins: 'stay' } })); u.at(9); u.at(12); u.g.spendCoins(2); u.die(); ok(u.g.coins === 2, 'what he bought goes back, so the price does too', u.g.coins); u.w.dispose();
  const v = await open(LV([P('coin', 'c0', [1.5, 0, 6])], { comeBack: { items: 'stay' } })); v.g.earnCoins(5); v.at(20); v.g.checkpoint = null; v.g.setCheckpoint(v.p.pos.clone(), 0); v.step(2); v.g.spendCoins(3); v.die(); ok(v.g.coins === 2, 'what he bought stays, so it stays paid', v.g.coins); v.w.dispose();
});
await test('items', async () => {
  const t = await open(LV([P('gear_wooden_sword', 'g', [9, 0, 0]), P('enemy_walker', 'e', [15, 0, 20])], { comeBack: { items: 'stay' } })); t.at(9); const had = t.ctx.equipment.has('wooden_sword'); t.beat('e'); t.die();
  ok(had && t.ctx.equipment.has('wooden_sword') && !t.id('g') && !!t.id('e'), 'he keeps the sword, the enemy is back'); ok(!t.p.dead && Math.abs(t.p.pos.x - 4) < 1.5 && t.g.hearts === t.g.maxHearts, 'he stands at the checkpoint'); t.at(9); t.at(20); ok(Math.abs(t.p.pos.x - 20) < 1.5, 'and can walk on'); t.w.dispose();
  const u = await open(LV([P('gear_wooden_sword', 'g', [9, 0, 0]), P('enemy_walker', 'e', [15, 0, 20])], { comeBack: { enemies: 'stay' } })); u.at(9); u.die(); ok(!u.ctx.equipment.has('wooden_sword') && !!u.id('g'), 'where items go back, so does the sword'); u.w.dispose();
});
await test('the order', async () => {
  const at = (game, lvl, area) => { const main = { version: 1, name: 'm', settings: { ...lvl }, ext: {}, parts: [] }; if (!area) return comeBack({ ...main, settings: settingsOf(main, game) });
    const l = { version: 1, name: 'a', settings: { inherit: 'level', ...area }, parts: [], ext: { atlas: { current: 'x', rooms: [{ id: 'main', level: main }, { id: 'x' }] } } }; return comeBack({ ...l, settings: settingsOf(l, game) }); };
  const list = (r) => KIND_IDS.filter((k) => kindsOf(r)[k] === 'stay').join();
  ok(list(at({ comeBack: { currency: 'stay' } }, {})) === 'currency', 'a game says it for its levels'); ok(list(at({ comeBack: { currency: 'stay' } }, { comeBack: { enemies: 'stay' } })) === 'enemies,currency', 'a level adds to it'); ok(list(at({ comeBack: { currency: 'stay' } }, { comeBack: { currency: 'back' } })) === '', 'or takes it back');
  ok(list(at({ comeBack: { currency: 'stay' } }, { onDeath: 'checkpoint' })) === '' && presetOf(at({ comeBack: { currency: 'back' } }, { onDeath: 'keep' })) === 'keep', 'a preset fills in every kind');
  ok(list(at(null, { comeBack: { currency: 'stay' } }, {})) === 'currency' && list(at(null, { comeBack: { currency: 'stay' } }, { comeBack: { quests: 'stay' } })) === 'currency,quests' && list(at(null, { onDeath: 'keep', comeBack: { currency: 'back' } }, { onDeath: 'checkpoint' })) === '', 'an area comes after its level');
  const g = validateGame({ format: 'toybox-game', v: 1, title: 'x', levels: { a: LV([]) }, options: { comeBack: { currency: 'stay', junk: 'stay', doors: 7 } } }).game; ok(JSON.stringify(g.options.comeBack) === '{"currency":"stay"}', 'a game keeps only what is understood', JSON.stringify(g.options.comeBack));
  const l = giveGame(LV([]), { options: { comeBack: { currency: 'stay' } }, levels: {} }); ok(list(comeBack(settle(l))) === 'currency', 'and hands it to the level that is played');
});
await test('the five kinds', async () => {
  ok(KIND_IDS.join() === 'enemies,currency,collectibles,world,quests', 'w\'s five', KIND_IDS.join());
  { const t = await play({ comeBack: { currency: 'stay' } }); ok(seen(t) === '1,0,true,false,false', 'currency stays, the rest goes back', seen(t)); t.w.dispose(); }
  { const t = await play({ comeBack: { world: 'stay' } }); ok(seen(t) === '0,1,true,true,true', 'the key and the switch stay, enemies and coins go back', seen(t)); t.w.dispose(); }
  { const t = await play({ onDeath: 'keep', comeBack: { world: 'back' } }); ok(seen(t) === '1,0,false,false,false', 'the other way round', seen(t)); t.w.dispose(); }
  for (const [s, hat, sword] of [[{ collectibles: 'stay' }, true, false], [{ world: 'stay' }, false, true], [{ collectibles: 'stay', currency: 'stay' }, true, false]]) {
    const t = await open(LV([P('clothes_item', 'h', [9, 0, 0], { gives: 'hat:cap' }), P('gear_wooden_sword', 'g', [12, 0, 0])], { comeBack: s })), W = t.ctx.wardrobe; t.at(9); t.step(60); t.at(12); t.step(20); ok(W.owns('hat:cap') && t.ctx.equipment.has('wooden_sword'), 'he found a cap and a sword');
    t.die(); const now = [W.owns('hat:cap'), !t.id('h'), t.ctx.equipment.has('wooden_sword'), !t.id('g')].join(); ok(now === [hat, hat, sword, sword].join(), `clothes ${hat ? 'stay' : 'go back'}, the sword ${sword ? 'stays' : 'goes back'}`, now); t.w.dispose();
  }
  { const t = await open(LV([], { comeBack: { collectibles: 'stay' } })); t.g.earnCoins(9); t.g.checkpoint = null; t.g.setCheckpoint(t.p.pos.clone(), 0); t.step(2); t.g.spendCoins(3, 'owned'); t.g.spendCoins(2); t.die(); ok(t.g.coins === 6, 'clothes he bought stay, and stay paid; the rest is given back', t.g.coins); t.w.dispose(); }
  // stored as kinds, read as they were meant
  const J = (o) => JSON.stringify(cleanComeBack(o)); ok(J({ coins: 'stay' }) === '{"currency":"stay","stars":"stay"}' && J({ doors: 'stay', things: 'stay', items: 'stay' }) === '{"owned":"stay","garage":"stay","world":"stay"}' && J({ goals: 'back', junk: 'stay', world: 3 }) === '{"home":"back","quests":"back"}', 'an older record', J({ doors: 'stay', things: 'stay', items: 'stay' }));
  ok(J(cleanComeBack({ coins: 'stay', items: 'back', doors: 'stay' })) === J({ coins: 'stay', items: 'back', doors: 'stay' }), 'and again: the same');
  const old = { ...LV([]), settings: { comeBack: { coins: 'stay' } } }; ok(kindsOf(comeBack(old)).currency === 'stay' && kindsOf(comeBack(old)).collectibles === 'part' && JSON.stringify(withKind(old.settings.comeBack, 'collectibles', 'back')) === '{"currency":"stay","collectibles":"back"}', 'choosing a kind settles it');
  ok(presetOf(comeBack({ settings: { onDeath: 'checkpoint', comeBack: Object.fromEntries(KIND_IDS.map((k) => [k, 'stay'])) } })) === 'keep' && presetOf(comeBack({ settings: { comeBack: { enemies: 'stay', coins: 'stay', items: 'stay', doors: 'stay', things: 'stay', goals: 'stay' } } })) === 'keep', 'all of them, today\'s or the older ones, is a preset');
});
await test('six groups saved and reopened', async () => {
  // Each old button could also be left unset. Saving a level must preserve that inheritance.
  const old = ['enemies', 'coins', 'items', 'doors', 'things', 'goals'];
  const from = { enemies: 'enemies', currency: 'coins', stars: 'coins', pickups: 'items', owned: 'items',
    doors: 'doors', props: 'things', garage: 'things', quests: 'goals', home: 'goals' };
  for (let i = 0; i < 3 ** old.length; i++) {
    const raw = {};
    old.forEach((name, j) => { const v = Math.floor(i / 3 ** j) % 3; if (v) raw[name] = v === 1 ? 'back' : 'stay'; });
    const saved = JSON.parse(JSON.stringify({ comeBack: cleanComeBack(raw) }));
    for (const onDeath of ['checkpoint', 'keep']) {
      const got = comeBack({ settings: { onDeath, ...saved } });
      const wrong = Object.keys(from).filter(g => got[g] !== (raw[from[g]] || (onDeath === 'keep' ? 'stay' : 'back')));
      ok(!wrong.length, 'old choices survive both presets', JSON.stringify({ raw, onDeath, wrong }));
    }
  }
});
// A star saves progress where he takes it. He comes back at the checkpoint all the same.
await test('stars', async () => {
  for (const s of [{}, { onDeath: 'keep' }, { comeBack: { enemies: 'stay' } }, { comeBack: { world: 'stay' } }]) {
    const said = JSON.stringify(s), t = await open(LV([...things(), P('bonus_star', 'st', [40, 0, 0], { $pid: 'x1' })], s)); t.at(9); t.beat('e'); t.at(40); t.step(60); ok(t.g.stars === 1, 'he has the star', said); t.at(12); t.beat('e2'); const all = t.w.rewind.rule === 'keep';
    for (const d of [1, 2]) { t.die(); ok(t.g.stars === 1 && !t.id('st'), `death ${d}: the star is his`, said + t.g.stars); ok(!t.id('e') && !t.id('c1') && t.g.coins === (all ? 2 : 1), 'and what came before it', said + t.g.coins); ok(all || !!t.id('c2'), 'what came after it is back', said); ok(Math.abs(t.p.pos.x - 4) < 1.5 && !t.p.dead, 'he stands at the checkpoint', t.p.pos.x); }
    t.w.dispose();
  }
  { const t = await open(LV([P('bonus_star', 'st', [40, 0, 0], { $dies: 'back' }), P('coin', 'c1', [9, 0, 0])])); t.at(9); t.at(40); t.step(60); t.die(); ok(!!t.id('st') && t.g.stars === 0 && !!t.id('c1'), 'a star that is told to come back saves nothing'); t.w.dispose(); }
  { const t = await open(LV([P('bonus_star', 'st', [40, 0, 0]), P('coin', 'c1', [9, 0, 0])])); t.at(9); t.at(40); t.p.kill('test'); t.step(130); ok(!t.p.dead && t.g.stars === 1 && t.g.coins === 1, 'dead the moment after', [t.g.stars, t.g.coins]); t.w.dispose(); }
  { const l = LV([P('bonus_star', 'st', [40, 0, 0]), P('coin', 'c1', [9, 0, 0])]); l.parts = l.parts.filter((p) => p.type !== 'checkpoint'); const t = await open(l); t.at(9); t.at(40); t.step(60); t.die(); ok(t.g.stars === 1 && t.g.coins === 1 && Math.abs(t.p.pos.x) < 1.5, 'without a checkpoint he comes back at the start', [t.g.stars, t.p.pos.x]); t.w.dispose(); }
  { // over a gap on a mount: it stands where it stood at the checkpoint, not out there without him
    const t = await open(LV([P('travel_bounder', 'm', [8, 0, 6]), P('bonus_star', 'st', [40, 0, 0])])); const m = t.id('m'), was = m.pos.clone(); t.p.mount ? t.p.mount(m) : m.mount?.(t.p); t.step(20); const on = t.p.mounted === m; m.pos.set(40, 0.05, 0); m.body?.pos?.copy?.(m.pos); t.step(60); ok(on && t.g.stars === 1, 'taken while riding', [on, t.g.stars]); t.die(); ok(m.alive !== false && m.pos.distanceTo(was) < 3, 'the mount is back where it was at the checkpoint', m.pos.toArray().map((v) => v.toFixed(1)).join()); t.w.dispose();
  }
  { const t = await open(LV([P('bonus_star', 'st', [40, 0, 0]), P('checkpoint', 'cp2', [50, 0, 0]), P('coin', 'c1', [60, 0, 0])])); t.at(40); t.step(60); t.at(50); t.step(5); t.at(60); t.die(); ok(t.g.stars === 1 && !!t.id('c1') && Math.abs(t.p.pos.x - 50) < 1.5, 'the next checkpoint works as ever', [t.g.stars, t.p.pos.x]); t.w.dispose(); }
});
// Which group each piece of the successor is in, and so which kind: enemies; currency; stars, owned and garage are Collectibles; pickups, doors
// and props (all the rest) are World pieces. A new piece must be looked at once: add it here, and give it `diesAs` if the guess is wrong
await test('every piece', async () => {
  const want = {
    props: 'ladmobile lassmobile',
    enemies: 'gravity_bot enemy_walker wobbler enemy_charger enemy_flyer enemy_shell enemy_turret logic_spawner boss_intro_trigger wave_director wave_spawn_point sneak_lantern_guard dogfight_raider territory formation cw_flipshell boss_core md_spawner',
    currency: 'coin big_coin gem',
    stars: 'goal_star bonus_star',
    owned: 'clothes_item sticker_book card_pack',
    garage: 'garage_paint_lime',
    pickups: 'heart mystery_box pu_zoom_boots pu_gilded_cape gear_wooden_sword gear_bow gear_slingshot gear_squeaky_mallet gear_toy_blaster gear_grappling_hook gear_boardwalk_shotgun gear_discus spell_scroll_fireball spell_scroll_shield_bubble mana_crystal pal_treat_meadow mod_bouncer fusion_tome fusion_primer satchel_wood satchel_stone card_binder rpg_loot_chest',
    doors: 'gravity_switch gravity_relay key padlock_door logic_and logic_or logic_xor logic_not logic_latch logic_toggle logic_delay logic_pulse logic_timer logic_counter logic_random logic_sequencer logic_relay logic_compare logic_enemy_sensor logic_pressure_plate logic_item_plate logic_tripwire logic_bulb logic_buzzer logic_display logic_lever hub_portal link_door progress_door star_gate gateway_enter gateway_stand gateway_edge gateway_signal mv_gate mv_room vw_layer_door vw_shutter pz_room pz_plate pz_emitter pz_receiver',
  }, known = new Map(Object.entries(want).flatMap(([k, l]) => l.split(' ').map((i) => [i, k])));
  for (const d of E.registry.allDefs()) if (!d.hidden && E.registry.toypackOf(d.id)) { const k = groupOf(d); if (['enemies', 'items', 'powerups', 'gear', 'spells', 'logic'].includes(d.category) || known.has(d.id)) ok(k === (known.get(d.id) || 'props'), `${d.id} is one of the ${known.get(d.id) || 'props'}`, k); }
  ok(kindOf(E.registry.getDef('coin')) === 'currency' && ['bonus_star', 'clothes_item', 'garage_paint_lime'].every((i) => kindOf(E.registry.getDef(i)) === 'collectibles') && ['heart', 'wooden_crate', 'mystery_box', 'padlock_door', 'key', 'switch', 'gear_bow'].every((i) => kindOf(E.registry.getDef(i)) === 'world') && GROUP_IDS.length === 10, 'the kinds as w sorted them');
  ok(['enemy_walker', 'coin', 'key', 'wooden_crate', 'padlock_door', 'crumble_block', 'rpg_loot_chest'].every((i) => canChange(E.registry.getDef(i))) && !['start', 'checkpoint', 'terrain_block', 'gear_bow', 'ladder', 'goal_star'].some((i) => canChange(E.registry.getDef(i))), 'the choice is offered where it does something');
});
S.restore?.();
finish({ name: 'comeBack', status: fails.length ? 'FAIL' : 'PASS', summary: `${n - fails.length} of ${n} checks`, metrics: { checks: n }, offenders: fails, notes: [] });
