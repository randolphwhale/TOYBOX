// Inside: pieces that hold other pieces and give them up in play (parts/insideRules.js, systems/inside.js).
//   node dev/qa/successor/inside.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry, THREE } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { insideOf, whenFor, fitsInside, eachInside, WHEN, NOTHING, NOTHING_IN } = await import('../../../src/parts/insideRules.js');
const { kitsFor } = await import('../../../src/kits/load.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const holds = (...items) => ({ $inside: { items: items.map((i) => (typeof i === 'string' ? { piece: i } : i)) } });
const only = (s, type) => s.w.entities.filter((e) => e.part?.type === type && e.alive !== false);
const clean = (s) => assert.deepEqual(s.errs, []);
const until = (s, f, max = 400) => { for (let i = 0; i < max; i++) { if (f()) return i; s.run(1); } return -1; };
const climb = (s, frames = 400) => { s.settle(10); s.run(60, (f, p, i) => { i.move.z = p.climb ? 0 : 1; }); assert.equal(s.p.climb?.kind, 'pole'); return s; };

// ---- a tree gives up what it holds when Lad climbs into the leaves
for (const o of [{}, { props: { height: 9 } }, { scale: [2, 2, 2] }]) {
  const S = o.scale?.[0] || 1, s = climb(mkWorld([...flat(), P('land_tree', [0, 0, 0], { ...o, props: { ...o.props, ...holds('key', 'enemy_walker') } })], [0, 0.05, -4 - S], 0));
  assert.equal(only(s, 'key').length, 0, 'nothing is out while he is on the bare trunk'); s.inp.move.z = 1;
  assert(until(s, () => s.w.ctx.inside.flying.length) > 0, 'something pops out in the leaves'); assert.equal(only(s, 'key').length, 0, 'it cannot be taken on the way');
  { const f = s.w.ctx.inside.flying[0], c = only(s, 'land_tree')[0].colliders.filter((x) => x.flags.foliage), d = Math.min(...c.map((x) => x.sdf(f.from.x, f.from.y, f.from.z))); assert(d > -0.05 && d < 0.6 * S, 'it comes through the outside of the leaves: ' + d); }
  assert(until(s, () => only(s, 'key').length) > 0, 'it lands'); const k = only(s, 'key')[0]; assert(Math.abs(k.pos.y) < 0.05, 'on the ground: ' + k.pos.y); const d = Math.hypot(k.pos.x, k.pos.z); assert(d > S && d < 6 * S, 'beside the trunk: ' + d);
  assert(until(s, () => only(s, 'enemy_walker').length) >= 0); const e = only(s, 'enemy_walker')[0]; assert.equal(e.getTarget(), null, 'an enemy looks about first');
  s.run(400); assert.equal(only(s, 'key').length, 1, 'only once'); clean(s);
}
{ // dropping onto the very top counts too, once
  const s = mkWorld([...flat(), P('land_tree', [0, 0, 0], { scale: [2, 2, 2], props: holds('key') })], [0, 14, 0]); s.run(260); assert(s.p.pos.y > 5, 'he stands on top: ' + s.p.pos.y); assert.equal(only(s, 'key').length, 1, 'landing on top'); clean(s);
}
ok('a tree: from the leaves to the ground beside the trunk, once, at three sizes');

// ---- coins too: they plop out and wait for Lad, each in its own spot. Nothing is collected the moment it comes out (w, 24 December)
{
  const waits = (s, n, name) => { const was = s.w.game.coins; until(s, () => only(s, 'coin').length === n, 300); assert.equal(only(s, 'coin').length, n, name + ': they lie there'); assert.equal(s.w.game.coins, was, name + ': not taken by themselves'); const c = only(s, 'coin'); for (const a of c) for (const b of c) assert(a === b || a.pos.distanceTo(b.pos) > 0.6, name + ': not in a pile'); clean(s); return c; };
  const five = holds({ piece: 'coin', count: 5 });
  for (const S of [1, 2.6]) { const s = climb(mkWorld([...flat(), P('land_tree', [0, 0, 0], { scale: [S, S, S], props: five })], [0, 0.05, -4 - S], 0)); s.inp.move.z = 1; const c = waits(s, 5, 'tree'); for (const x of c) assert(Math.abs(x.pos.y) < 0.05, 'on the ground'); }
  { const s = mkWorld([...flat(), P('wooden_crate', [0, 0, 1.4], { props: five })]); s.settle(5); only(s, 'wooden_crate')[0].onHit({ kind: 'slash', from: s.p, damage: 1 }, s.w.ctx); const c = waits(s, 5, 'crate')[0], was = s.w.game.coins; s.p.pos.copy(c.pos); s.run(5); assert(s.w.game.coins > was, 'and he picks them up'); }
  { const s = mkWorld([...flat(), P('enemy_walker', [0, 0, 3], { props: five })]); s.settle(5); only(s, 'enemy_walker')[0].die('poof'); waits(s, 5, 'enemy'); }
}
ok('coins plop out and wait to be picked up');

// ---- a crate is as tough as ever without anything inside, and breaks when it holds something
{
  const hit = (s) => { s.settle(5); only(s, 'wooden_crate')[0].onHit({ kind: 'slash', from: s.p, damage: 1 }, s.w.ctx); s.run(120); };
  const a = mkWorld([...flat(), P('wooden_crate', [0, 0, 2])]); hit(a); assert.equal(only(a, 'wooden_crate').length, 1); clean(a);
  const b = mkWorld([...flat(), P('wooden_crate', [0, 0, 2], { props: holds({ piece: 'wooden_crate', props: holds('heart') }) })]); hit(b);
  assert.equal(only(b, 'wooden_crate').length, 1, 'the crate inside is out'); hit(b); assert.equal(only(b, 'wooden_crate').length, 0); assert.equal(only(b, 'heart').length, 1, 'and what it held'); clean(b);
  const c = mkWorld([...flat(), P('wooden_crate', [0, 0, 2], { props: holds('heart') })]); c.settle(5); const q = only(c, 'wooden_crate')[0]; q.onThrown(c.p); q.body.vel.set(0, 6, 9); q.body.grounded = false; c.run(150); assert.equal(only(c, 'heart').length, 1, 'a throw breaks it'); clean(c);
}
ok('a crate: hit or thrown, one inside another');

// ---- boxes, coins, one of several, again
{
  const box = (props, type = 'item_box') => { const s = mkWorld([...flat(), P(type, [0, 2.2, 3], { props })]); s.settle(5); return s; }, bonk = (s, type = 'item_box') => only(s, type)[0].onPlayerContact(s.p, { kind: 'head' }, s.w.ctx);
  let s = box(holds({ piece: 'coin', count: 5 })), was = s.w.game.coins; bonk(s); s.run(240); assert.equal(s.w.game.coins - was, 5, 'coins fly to Lad'); bonk(s); s.run(120); assert.equal(s.w.game.coins - was, 5, 'an empty box stays empty'); clean(s);
  s = box({ contents: 'heart' }); bonk(s); s.run(60); assert.equal(only(s, 'heart').length, 1, 'an old box gives what it always gave'); clean(s);
  s = box({ $inside: { items: [{ piece: 'key' }, { piece: 'gem' }, { piece: 'heart' }], pick: 'one' } }); bonk(s); s.run(200); assert.equal(['key', 'gem', 'heart'].reduce((k, t) => k + only(s, t).length, 0), 1, 'one of the three'); clean(s);
  s = box({ $inside: { items: [{ piece: 'key' }], again: 2 } }); bonk(s); s.run(90); bonk(s); s.run(90); assert.equal(only(s, 'key').length, 1, 'not ready yet'); bonk(s); s.run(120); assert.equal(only(s, 'key').length, 2, 'full again after two seconds'); clean(s);
  s = box({ $inside: { items: [{ piece: 'key' }, { piece: 'gem' }], pick: 'one' }, speed: 0.6 }, 'mystery_box'); const m = only(s, 'mystery_box')[0], shown = m.pool[m.idx]; bonk(s, 'mystery_box'); s.run(120); assert.equal(only(s, shown).length, 1, 'the Mystery Box gives what it was showing'); clean(s);
  s = box({ $inside: { items: [{ piece: 'key' }], when: 'signal', channel: 'C' } }); bonk(s); s.run(90); assert.equal(only(s, 'key').length, 0); s.w.ctx.signals.set('C', true); s.run(120); assert.equal(only(s, 'key').length, 1, 'a signal opens it'); clean(s);
}
ok('boxes: coins, old contents, one of several, again, signal');

// ---- every kind of enemy in the toysets gives it up when it is beaten; so does the golem from its old setting, once
{
  const ids = registry.allDefs().filter((d) => registry.toypackOf(d.id) && !d.hidden && d.category === 'enemies' && whenFor(d)?.[0] === 'defeated').map((d) => d.id); assert(ids.length > 5);
  for (const id of [...ids, 'enemy_golem']) {
    const s = mkWorld([...flat(60), P(id, [0, 0, 8], { props: holds('key') })]); s.settle(10); const e = only(s, id)[0]; const beat = { gravity_bot: () => { s.p.gravityFrame = { q: new THREE.Quaternion(1, 0, 0, 0) }; s.p.pos.copy(e.pos); s.p.vel.y = 1; e.hp = 1; s.w.gravity.robot(e, s.p); s.p.gravityFrame = null; s.p.pos.set(0, 0.05, 0); }, dogfight_raider: () => e._explode({}) }[id] || (e.die && (() => e.die('poof')));
    assert(beat, id + ' cannot be defeated: say inside: false on it');
    beat(); s.run(300); assert.equal(only(s, 'key').length, 1, `${id} gives up its key`); assert.equal(only(s, 'big_coin').length, 0, id);
  }
  console.log('   ' + ids.join(' '));
}
ok('every enemy of the toysets');

// ---- the other holders, each at its own moment
{
  const out = (s, id, n = 1) => { s.run(150); assert.equal(only(s, 'key').length, n, id); clean(s); };
  const at = (id, props = {}, pos = [0, 0, 2], o = {}) => { const s = mkWorld([...flat(60), P(id, pos, { ...o, props: { ...props, $inside: { items: [{ piece: 'key' }], ...props.$inside } } })]); s.settle(10); assert.equal(only(s, 'key').length, 0, id + ': inside at first'); return [s, only(s, id)[0]]; };
  const swing = (s) => s.w.ctx.combat.meleeArc(s.p.pos, s.p.yaw, { range: 1.8, arcDeg: 120, statics: true, hit: { kind: 'slash', damage: 1 } });
  // walking through leaves
  for (const id of ['bush', 'land_bush', 'bush_hideout']) for (const k of [1, 0.5]) { const [s] = at(id, {}, [0, 0, 3], { scale: [k, k, k] }); s.run(60, (f, p, i) => { i.move.z = 1; }); s.inp.move.z = 0; out(s, id + ' x' + k); }
  // breaking
  { const [s, e] = at('base_barrel'); e.onHit({ kind: 'slash', from: s.p, damage: 1 }, s.w.ctx); out(s, 'barrel'); }
  for (const id of ['brick', 'brick_block']) {
    let [s, e] = at(id); e.onHit({ kind: 'pound', from: s.p }, s.w.ctx); out(s, id); assert.equal(only(s, id).length, 0);
    [s, e] = at(id, { $inside: { when: 'bumped' } }, [0, 2.4, 0]); e.onHit({ kind: 'head', from: s.p }, s.w.ctx); out(s, id + ' bumped'); assert.equal(only(s, id).length, 1, 'it stays');
  }
  // a swing or a ground pound, whatever the size; one that holds nothing takes no notice
  for (const id of ['rock', 'fence', 'lamp_post', 'signpost', 'village_noticeboard', 'polygon_decor']) { const [s] = at(id, {}, [0, 0, 1.5]); swing(s); out(s, id); swing(s); out(s, id + ' once'); }
  { const [s] = at('rock', {}, [0, 0, 9.5], { scale: [8, 6, 8] }); s.run(90, (f, p, i) => { i.move.z = 1; }); s.inp.move.z = 0; swing(s); out(s, 'a cliff'); assert(only(s, 'key')[0].pos.distanceTo(s.p.pos) < 3, 'beside Lad'); }
  { const [s] = at('fence', {}, [5, 0, 1.2], { scale: [8, 1, 1] }); swing(s); out(s, 'the far end of a long fence'); }
  for (const id of ['rock', 'signpost', 'land_tree']) { const [s] = at(id, { $inside: { when: 'hit' } }, [0, 0, 1.4]); s.inp.press('attack'); s.run(2); s.inp.release('attack'); s.run(30); out(s, id + ': his spin'); }
  { const [s] = at('rock', {}, [0, 0, 0]); s.p.pos.set(0, 1.3, 0); s.settle(20); s.p._poundLand(); out(s, 'a pound on top'); }
  { const s = mkWorld([...flat(), P('land_tree', [0, 0, 0], { props: { $inside: { items: [{ piece: 'key' }], when: 'hit' } } })], [0, 0.05, -1]); s.settle(5); swing(s); out(s, 'a tree trunk'); }
  { const s = mkWorld([...flat(), P('rock', [0, 0, 1.5])]); s.settle(5); assert.equal(only(s, 'rock')[0].onHit, undefined); assert(only(s, 'rock')[0]._static); }
  // furniture: a prompt of its own, or what it does already
  for (const id of ['home_f_base_dining_table', 'home_f_base_stool', 'home_f_base_floor_lamp', 'home_f_base_bookcase']) { const [s] = at(id, {}, [0, 0, 1.4]); s.run(4); assert(s.w.ctx._npcHub?.near, id + ': a prompt'); s.inp.action.pressed = true; out(s, id); }
  // characters, shops
  for (const id of ['npc_meadow_baker', 'rpg_quest_giver', 'rpg_companion_recruit']) { const [s, e] = at(id); e._emitTalk(); out(s, id); }
  for (const id of ['bt_trainer', 'card_duelist']) { const [s, e] = at(id); s.w.ctx.inside.fire(e, 'won'); out(s, id); }
  { const [s, e] = at('vendor_stall', { stock: 'key:0' }); e.openShop(); assert(e.buy(0), 'bought'); s.w.ctx._npcHub.closePanel(); // the game waits while the shop is open
    out(s, 'vendor_stall'); }
  // a challenge. Its old reward still comes by itself, and is what the editor shows
  const spot = (props) => { const s = mkWorld([...flat(), P('coin', [0, 0, 6], { props: { $group: 'red' } }), P('reward_spot', [5, 0, 5], { props: { watch: 'red', showIt: false, ...props } })]); s.settle(10); s.p.pos.set(0, 0.05, 6); s.run(200); clean(s); return s; };
  { let s = spot(holds('gem')); assert.equal(only(s, 'gem').length, 1); assert.equal(only(s, 'goal_star').length, 0, 'not the old reward as well'); s = spot({ reward: 'heart' }); assert.equal(only(s, 'heart').length, 1); }
  const D = (id, p) => insideOf(registry.getDef(id), p); assert.deepEqual(D('reward_spot', {}).items, [{ piece: 'goal_star' }]); assert.deepEqual(D('reward_spot', { reward: 'coins' }).items, [{ piece: 'coin', count: 8 }]);
  assert.deepEqual([D('md_spawner', { reward: 'heart' }).when, D('md_spawner', { reward: 'heart' }).items], ['cleared', [{ piece: 'heart' }]]); assert.equal(D('md_spawner', {}).when, 'timer'); assert.equal(D('rpg_loot_chest', { contents: 'clothes_item' }).items[0].piece, 'clothes_item');
}
ok('leaves, breaking, hits, furniture, characters, shops, challenges');

// ---- it never gets lost
{
  const tower = [P('block', [0, -1, 0], { scale: [0.3, 1, 0.3] })]; // a post in the void: nowhere beside the box to land
  const s = mkWorld([...tower, P('block', [0, -1, 14], { scale: [6, 1, 6] }), P('item_box', [0, 2, 0], { props: holds('key') })], [0, 0.05, 14]); s.settle(5); only(s, 'item_box')[0].onPlayerContact(s.p, { kind: 'head' }, s.w.ctx); s.run(240);
  const k = only(s, 'key')[0]; assert(k && Math.abs(k.pos.z - 14) < 6 && Math.abs(k.pos.y) < 0.05, 'it comes to where Lad stands'); clean(s);
  const walls = [[2.2, 0], [-2.2, 0], [0, 2.2]].map(([x, z]) => P('block', [x, 0, z], { scale: [x ? 0.6 : 5, 4, x ? 5 : 0.6] })), b = mkWorld([...flat(), ...walls, P('wooden_crate', [0, 0, 0], { props: holds('key') })], [0, 0.05, -3]); b.settle(5);
  only(b, 'wooden_crate')[0].onHit({ kind: 'slash', from: b.p, damage: 1 }, b.w.ctx); b.run(200); const q = only(b, 'key')[0]; assert(q && Math.abs(q.pos.x) < 2 && q.pos.z < 2, 'not behind a wall'); clean(b);
}
ok('over a drop and between walls');

// ---- on a planet it falls towards the planet
{
  const s = mkWorld([P('gravity_planetoid', [0, 0, 0]), P('item_box', [9, 8, 0], { props: { $inside: { items: [{ piece: 'key' }], when: 'signal' } } })], [0, 16.1, 0]); s.settle(20); s.w.ctx.signals.set('A', true); s.run(200);
  const k = only(s, 'key')[0]; assert(k, 'it lands'); const r = k.pos.distanceTo(new THREE.Vector3(0, 8, 0)); assert(Math.abs(r - 8) < 0.3, 'on the surface: ' + r); assert(k.pos.x > 4, 'on the box\'s side: ' + k.pos.toArray()); clean(s);
}
ok('on a planet');

// ---- dying puts it back, and "all collected" waits for what is still inside
{
  const s = mkWorld([...flat(), P('key', [6, 0, 0], { props: { $group: 'loot' } }), P('item_box', [0, 2.2, 3], { props: holds({ piece: 'key', props: { $group: 'loot' } }) })]); s.settle(10);
  const G = s.w.ctx.rules.groups; assert.equal(G.count('loot'), 2, 'the one inside is counted'); const box = () => only(s, 'item_box')[0];
  box().onPlayerContact(s.p, { kind: 'head' }, s.w.ctx); s.run(12); s.p.kill?.('test'); s.run(260); assert.equal(only(s, 'key').length, 1, 'back inside'); assert.equal(G.count('loot'), 2); assert.equal(s.w.root.children.filter((o) => o.name === 'inside-flying').length, 0, 'nothing left in the air');
  box().onPlayerContact(s.p, { kind: 'head' }, s.w.ctx); s.run(200); assert.equal(only(s, 'key').length, 2, 'and it opens again'); assert.equal(G.count('loot'), 2); clean(s);
}
ok('dying, and groups');

// ---- what the setting says; pieces inside pieces bring their systems and packs along
{
  const box = registry.getDef('item_box'), tree = registry.getDef('land_tree'); assert.deepEqual(insideOf(box, {}).items, [{ piece: 'coin', count: 5 }]); assert.equal(insideOf(box, {}).own, false); assert.equal(insideOf(tree, {}).items.length, 0); assert.equal(insideOf(registry.getDef('terrain_block'), holds('key')), null);
  for (const id of ['terrain_block', 'water', 'gravity_field', 'trigger_zone', 'start', 'checkpoint', 'kt_straight', 'land_tree', 'md_spawner']) assert(!fitsInside(registry.getDef(id)), id + ' may not go inside');
  for (const id of ['coin', 'goal_star', 'pu_cape', 'gear_wooden_sword', 'spell_scroll_fireball', 'clothes_item', 'wooden_crate', 'enemy_walker', 'npc_meadow_baker', 'travel_bounder', 'spring_pad']) assert(fitsInside(registry.getDef(id)), id + ' may go inside');
  const deep = P('wooden_crate', [0, 0, 0], { props: holds({ piece: 'wooden_crate', props: holds({ piece: 'wooden_crate', props: holds('card_pack') }) }) }); let k = 0; eachInside(deep.props, () => k++); assert.equal(k, 3); assert(kitsFor({ parts: [deep], settings: {}, ext: {} }, true).includes('cards'));
  for (const d of registry.allDefs()) for (const w of whenFor(d) || []) assert(WHEN[w], `${d.id}: "${w}" is not in WHEN`);
}
ok('what may hold and be held');

// ---- the rule for new and remade pieces (docs/successor/PIECE-CHECKLIST.md): each says what sets it off, or that nothing goes inside
{
  const all = registry.allDefs().filter((d) => registry.toypackOf(d.id) && !d.hidden), silent = all.filter((d) => !whenFor(d) && d.inside !== false && !NOTHING_IN.has(d.category) && !NOTHING.has(d.id)).map((d) => d.id);
  assert.deepEqual(silent, [], 'say whether these can hold something: `inside: { when: [...] }` or `inside: false` on the piece, or NOTHING in src/parts/insideRules.js');
  for (const id of NOTHING) { const d = registry.getDef(id); assert(d, 'no such piece: ' + id); assert(!whenFor(d), id + ' holds something and is listed as holding nothing'); }
}
ok('every piece says whether it can hold something');
console.log(`\n${n} checks passed`);
