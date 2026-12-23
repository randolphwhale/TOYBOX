// Furniture as ordinary pieces, seats, beds, readable books and the lectern, and old levels staying as they were.
//   node dev/qa/successor/furniture.test.mjs [--only=text]
import assert from 'node:assert/strict';
import { registry, THREE, P, flat, mkWorld } from '../../A/movement.lib.mjs';
const { LevelStore, minifyLevel, unminifyLevel, setRegistryForValidation } = await import('../../../src/core/LevelStore.js');
const { FURNITURE_VERSION, needsHome } = await import('../../../src/systems/furniture.js');
const { kitsFor } = await import('../../../src/kits/load.js');
const { trialFor } = await import('../../../src/editor/tryPart.js');
const { pickTrack } = await import('../../../src/audio/director.js');
const { resetMemoryHome } = await import('../../../src/kits/home/state.js');
const { FURNITURE } = await import('../../../src/parts/kit_home.js');
setRegistryForValidation(registry);
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
let bad = 0, n = 0;
const test = (name, fn) => { if (only && !name.includes(only)) return; n++; try { resetMemoryHome(); fn(); console.log('PASS ' + name); } catch (e) { bad++; console.log('FAIL ' + name + ': ' + String(e.message || e).split('\n').slice(0, 3).join(' | ')); if (only) console.log(e.stack); } };
const NEW = { furniture: FURNITURE_VERSION };
const play = (parts, o = {}) => { const s = mkWorld([...flat(60), ...parts], o.start || [0, 0.05, 2], o.yaw ?? Math.PI, { settings: { ...(o.old ? {} : NEW), ...o.settings }, ext: o.ext }); s.settle(20); return s; };
const ent = (s, p) => s.w.entities.find((e) => e.part?.id === p.id || e.part === p);
const near = (s) => s.w.ctx._npcHub?.near || null;
const act = (s) => { s.inp.press('action'); s.run(1); s.inp.release('action'); s.run(1); };
const book = (o = {}) => ({ id: 'b1', title: 'The Clue', text: 'Look under the stairs.', ...o });
const inside = (s, e) => { const c = s.w.ctx.world.overlapCylinder({ x: s.p.pos.x, y: s.p.pos.y + 0.1, z: s.p.pos.z }, 0.25, 1); return c.some((x) => x.owner === e); };
const okRun = (s) => assert.equal(s.errs.length, 0, s.errs[0]);

test('plain furniture brings no home system', () => {
  for (const f of FURNITURE.filter((f) => f.set === 'base' || f.signature)) assert.equal(needsHome(f.part, {}, { settings: NEW }), false, f.id);
  const s = play([P('home_f_base_pine_bed', [0, 0, 0]), P('home_f_base_chest', [4, 0, 0]), P('home_f_base_wall_clock', [-4, 1, 0]), P('home_build_wall', [8, 0, 0])]);
  s.run(60); okRun(s); assert.ok(!s.w.ctx.kits?.home, 'home installed'); assert.equal(near(s), null, 'a bed that cannot be slept in has no prompt');
});
test('every piece builds and runs as plain furniture', () => {
  for (let i = 0; i < FURNITURE.length; i += 60) {
    const s = play(FURNITURE.slice(i, i + 60).map((f, k) => P(f.part, [(k % 10) * 5 - 22, 0, Math.floor(k / 10) * 5 + 6], { props: { canUse: true, sleepable: true, readable: true, $books: [book()] } })));
    s.run(20); okRun(s); assert.ok(!s.w.ctx.kits?.home);
  }
});
test('furniture made part of the home system brings it, and so does a plot', () => {
  assert.ok(play([P('home_f_base_pine_bed', [0, 0, 0], { props: { homeUse: true } })]).w.ctx.kits.home);
  assert.ok(play([P('home_plot', [0, 0, 0])]).w.ctx.kits.home);
});
test('an old level keeps its home system, played raw and after opening in the editor', () => {
  const bed = P('home_f_base_pine_bed', [0, 0, 0]);
  const s = play([bed], { old: true }); assert.ok(s.w.ctx.kits.home); assert.equal(s.w.ctx.kits.home.list('furniture').length, 1); assert.equal(ent(s, bed).homeManaged, true);
  const v = LevelStore.validate({ name: 'x', settings: { sky: 'day' }, parts: [bed] }).level;
  assert.equal(v.parts[0].props.homeUse, true); assert.equal(v.settings.furniture, FURNITURE_VERSION); assert.ok(kitsFor(v, true, true).includes('home'));
  const again = LevelStore.validate(unminifyLevel(minifyLevel(v))).level; assert.deepEqual(again.parts[0].props, v.parts[0].props, 'share codes keep it');
  v.parts.push(P('home_f_base_cot', [3, 0, 0])); const v2 = LevelStore.validate(v).level; assert.equal(v2.parts[1].props.homeUse, undefined, 'a piece added later is plain');
  const walls = LevelStore.validate({ settings: {}, parts: [P('home_build_wall', [0, 0, 0])] }).level; assert.ok(kitsFor(walls, true, true).includes('home'));
  assert.ok(!kitsFor(LevelStore.validate({ settings: NEW, parts: [P('home_build_wall', [0, 0, 0])] }).level, true, true).includes('home'));
});
test('trying a piece and the level music treat it as plain', () => {
  const t = trialFor(registry.getDef('home_f_base_pine_bed')); assert.ok(!kitsFor(t.level, true, true).includes('home'));
  const L = (settings) => ({ settings, parts: [P('home_f_base_pine_bed', [0, 0, 0])] });
  assert.notEqual(pickTrack(L(NEW)).why, 'kit:home'); assert.equal(pickTrack(L({})).why, 'kit:home');
});
test('sitting: every seat, turned and resized; getting up leaves Pip clear of it', () => {
  const seats = FURNITURE.filter((f) => f.verb === 'sit' && (f.set === 'base' || /_(sofa|chair)$/.test(f.id) || f.builder === 'collection'));
  assert.ok(seats.length > 40);
  for (const f of seats) for (const [yaw, k] of [[0, 1], [70, 2]]) {
    const q = P(f.part, [0, 0, 0], { yaw, scale: [k, k, k] }), a = (yaw * Math.PI) / 180, d = (f.size[2] / 2) * k + 0.8;
    const s = play([q], { start: [Math.sin(a) * d, 0.05, Math.cos(a) * d], yaw: a + Math.PI }), e = ent(s, q);
    assert.equal(near(s)?.prompt, 'Sit', f.id + ' has no prompt at ' + yaw); act(s);
    assert.ok(s.p.mounted?.isSeat, f.id + ' did not seat'); s.run(20);
    const l = e.object3D.worldToLocal(s.p.pos.clone()); assert.ok(Math.abs(l.x) <= f.size[0] / 2 && Math.abs(l.z) <= f.size[2] / 2, f.id + ' sits off the seat');
    assert.ok(Math.cos(s.p.yaw - a) > 0.99, f.id + ' faces the wrong way');
    s.inp.move.z = 1; s.run(20); s.inp.move.z = 0; s.run(40);
    assert.ok(!s.p.mounted, f.id + ' did not get up'); assert.ok(s.p.grounded, f.id + ' is not standing'); assert.ok(!inside(s, e), f.id + ' left Pip inside it'); okRun(s);
  }
});
test('jumping off a seat, and a seat that cannot be sat on', () => {
  const q = P('home_f_base_armchair', [0, 0, 0]); let s = play([q], { start: [0, 0.05, 1.2] }); act(s); s.run(25);
  s.inp.press('jump'); s.run(2); assert.ok(!s.p.mounted); assert.ok(s.p.vel.y > 6, 'jump ' + s.p.vel.y);
  s = play([P('home_f_base_armchair', [0, 0, 0], { props: { canSit: false } })], { start: [0, 0.05, 1.2] }); assert.equal(near(s), null);
});
test('a park bench that is not furniture can be a seat', () => {
  registry.addDefs([{ id: 'qa_park_bench', category: 'decor', label: 'Park bench', size: [2.4, 0.9, 0.7], seat: { n: 3 }, props: {}, buildMesh: (p, k) => k.box(2.4, 0.5, 0.7, 0x8a5a32), colliders: () => [] }]);
  const s = play([P('qa_park_bench', [0, 0, 0])], { start: [0.8, 0.05, 1.1] }); act(s); s.run(5);
  assert.ok(s.p.mounted?.isSeat); assert.ok(s.p.pos.x > 0.4, 'took the seat nearest to where Pip stood'); assert.ok(!s.w.ctx.kits?.home);
});
test('a seat that moves carries Pip', () => {
  const q = P('home_f_base_plain_sofa', [0, 0, 0]); const s = play([q], { start: [0, 0.05, 1.2] }); act(s); s.run(5); const e = ent(s, q), x = s.p.pos.x;
  for (let i = 0; i < 40; i++) { e.setPose(new THREE.Vector3(0.05 * (i + 1), 0, 0), i * 0.02); s.run(1); }
  assert.ok(s.p.pos.x - x > 1.6, 'left behind ' + (s.p.pos.x - x)); okRun(s);
});
test('dying or losing the seat lets go', () => {
  const q = P('home_f_base_plain_sofa', [0, 0, 0]); let s = play([q], { start: [0, 0.05, 1.2] }); act(s); s.run(5); s.p.kill?.('test'); s.run(150); assert.ok(!s.p.mounted && !s.p.dead); okRun(s);
  s = play([q], { start: [0, 0.05, 1.2] }); act(s); s.run(5); s.w.despawn(ent(s, q)); s.run(5); assert.ok(!s.p.mounted); okRun(s);
});
test('beds: off by default; on, Pip lies down, sleeps and wakes', () => {
  const q = P('home_f_base_pine_bed', [0, 0, 0], { props: { sleepable: true } }), s = play([q], { start: [1.3, 0.05, 0], yaw: -Math.PI / 2 });
  let slept = 0, asked = null; const g = s.w.ctx.game; g.hearts = 1; s.w.ctx.sky = { ...(s.w.ctx.sky || {}), sleep: (o) => { asked = o; return true; } };
  s.w.ctx.events.on('slept', (e) => { slept++; assert.equal(e.passed, true); });
  assert.equal(near(s)?.prompt, 'Sleep'); act(s); assert.equal(s.p.mounted?.riderPose, 'sleep');
  s.run(30); s.inp.press('action'); s.run(2); s.inp.release('action'); assert.ok(s.p.mounted, 'woken by a stray press'); assert.equal(s.p.model.hat.visible, false, 'hat on in bed: it goes through the headboard');
  s.run(120); assert.equal(slept, 1); assert.equal(asked.part.id, q.id); assert.equal(asked.hours, 0); assert.equal(g.hearts, g.maxHearts);
  s.inp.move.x = 1; s.run(30); s.inp.move.x = 0; s.run(30); assert.ok(!s.p.mounted && s.p.grounded); assert.equal(s.p.model.hat.visible, true, 'hat back on'); assert.ok(!inside(s, ent(s, q))); okRun(s);
  const no = play([P('home_f_base_pine_bed', [0, 0, 0], { props: { sleepable: true, restHeals: false } })], { start: [1.3, 0.05, 0] }); no.w.ctx.game.hearts = 1; act(no); no.run(150); assert.equal(no.w.ctx.game.hearts, 1);
});
test('lamps, trampolines and radios as plain pieces', () => {
  let q = P('home_f_base_floor_lamp', [0, 0, 0], { props: { lightOutput: 'Z' } }), s = play([q], { start: [0, 0.05, 1] }); const glow = (s, q) => { let v = null; ent(s, q).object3D.traverse((m) => { if (/^glow/.test(m.name)) v = m.visible; }); return v; };
  assert.equal(near(s)?.prompt, 'Switch off'); act(s); assert.equal(glow(s, q), false); act(s); assert.equal(s.w.ctx.signals.get('Z'), true);
  q = P('home_f_base_floor_lamp', [0, 0, 0], { props: { lightMode: 'channel', lightChannel: 'Q' } }); s = play([q], { start: [0, 0.05, 1] }); assert.equal(near(s), null); assert.equal(glow(s, q), false); s.w.ctx.signals.set('Q', true); s.run(3); assert.equal(glow(s, q), true);
  s = play([P('home_f_base_trampoline', [0, 0, 0])], { start: [0, 0.05, 1.2] }); act(s); assert.ok(s.p.vel.y > 10);
  s = play([P('home_f_clover_music', [0, 0, 0])], { start: [0, 0.05, 1] }); assert.equal(near(s), null, 'a radio is silent unless asked');
  s = play([P('home_f_clover_music', [0, 0, 0], { props: { canUse: true } })], { start: [0, 0.05, 1] }); act(s); s.run(60); assert.ok(s.w.ctx._musicBox); okRun(s); s.w.despawn(s.w.entities.find((e) => /music/.test(e.part?.type))); s.run(3); assert.equal(s.w.ctx._musicBox, null);
});
test('bookcase and lectern: readable only when asked and written, the clue signal fires once', () => {
  for (const type of ['home_f_base_bookcase', 'home_f_base_lectern']) {
    assert.equal(near(play([P(type, [0, 0, 0])], { start: [0, 0.05, 1] })), null, type);
    assert.equal(near(play([P(type, [0, 0, 0], { props: { readable: true, $books: [] } })], { start: [0, 0.05, 1] })), null);
    assert.equal(near(play([P(type, [0, 0, 0], { props: { readable: false, $books: [book()] } })], { start: [0, 0.05, 1] })), null);
    const s = play([P(type, [0, 0, 0], { props: { readable: true, $books: [book({ signal: 'K' })] } })], { start: [0, 0.05, 1] });
    assert.equal(near(s)?.prompt, 'Read “The Clue”'); act(s); okRun(s); if (type.includes('lectern')) assert.equal(s.w.ctx.signals.get('K'), true);
  }
});
test('the maker’s books stand on the shelf in their colours', () => {
  const d = registry.getDef('home_f_base_bookcase'), kit = play([]).w.ctx.kit;
  const cols = (props) => { const set = new Set(); d.buildMesh({ type: d.id, props }, kit).traverse((m) => { if (m.isMesh) set.add('#' + m.material.color.getHexString()); }); return set; };
  const mine = { readable: true, $books: [book({ color: '#12ab34' }), book({ id: 'b2', title: 'Two', color: '#ff00aa' })] };
  assert.ok(cols(mine).has('#12ab34') && cols(mine).has('#ff00aa')); assert.ok(!cols({ ...mine, readable: false }).has('#12ab34'));
  for (const f of FURNITURE.filter((f) => registry.getDef(f.part)?.books)) for (const k of [1, 60]) { const g = registry.getDef(f.part).buildMesh({ type: f.part, props: { readable: true, $books: Array.from({ length: k }, (_, i) => book({ id: 'b' + i, spine: 'thick', color: '#12ab34' })) } }, kit); const b = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); assert.ok(b.x <= f.size[0] + 0.12 && b.y <= f.size[1] + 0.2, f.id + ' ' + k + ' books: ' + b.toArray().map((v) => v.toFixed(2))); }
});
test('a plot takes in plain furniture, with its settings and books', () => {
  const shelf = P('home_f_base_bookcase', [1, 0.02, -2], { props: { readable: true, $books: [book()] } }), out = P('home_f_base_armchair', [20, 0, 0]);
  const s = play([P('home_plot', [0, 0, 0], { props: { layout: 'none' } }), shelf, out], { start: [1, 0.05, -1.2] }); s.run(30); okRun(s);
  const H = s.w.ctx.kits.home, z = H.decor.zones()[0]; assert.equal(z.data().items.length, 1); assert.equal(z.live.length, 1);
  assert.equal(z.live[0].ent.homeManaged, true); assert.deepEqual(z.live[0].ent.part.props.$books, shelf.props.$books);
  assert.ok(/Clue/.test(H.near?.interact.label()), 'home shelf offers the book: ' + H.near?.interact.label()); assert.equal(ent(s, out).homeManaged, undefined, 'outside stays plain');
  H.decor.open(z); H.decor.pickUp(z.data().items[0]); H.decor.cursor.x = 2; H.decor.place(); assert.deepEqual(z.live[0].ent.part.props.$books, shelf.props.$books, 'moving it keeps its books');
});
test('home furniture still sits, sleeps and gives its daily heart', () => {
  const q = P('home_f_base_armchair', [0, 0, 0], { props: { homeUse: true } }), s = play([q], { start: [0, 0.05, 1.2] }); s.w.ctx.game.hearts = 1; act(s); assert.ok(s.p.mounted?.isSeat); assert.equal(s.w.ctx.game.hearts, 2);
  const b = play([P('home_f_base_pine_bed', [0, 0, 0], { props: { homeUse: true } })], { start: [1.3, 0.05, 0] }); const H = b.w.ctx.kits.home; let calls = 0; H.sleep = () => { calls++; }; act(b); b.run(120); assert.equal(calls, 1); assert.equal(near(b), null);
  b.inp.move.x = 1; b.run(30); assert.ok(!b.p.mounted); okRun(b);
});
test('restart keeps lamps and the rest of the furniture working', () => {
  const q = P('home_f_base_floor_lamp', [0, 0, 0], { props: { lightMode: 'channel', lightChannel: 'Q' } }), s = play([q]); const lit = () => { let v = null; ent(s, q).object3D.traverse((m) => { if (/^glow/.test(m.name)) v = m.visible; }); return v; };
  s.w.restart(); s.run(10); assert.equal(lit(), false); s.w.ctx.signals.set('Q', true); s.run(3); assert.equal(lit(), true); okRun(s);
});
test('gravity turning over throws Pip off the seat and into the room', () => {
  const box = [P('block', [0, 6, 0], { scale: [20, 1, 20] }), P('gravity_field', [0, 0, 0], { scale: [3, 3, 3], props: { mode: 'down', signal: 'A', override: 'up' } })];
  for (const type of ['home_f_base_armchair', 'home_f_base_pine_bed']) {
    const s = play([...box, P(type, [0, 0, 0], { props: { sleepable: true } })], { start: type.includes('bed') ? [1.3, 0.05, 0] : [0, 0.05, 1.2] }); act(s); assert.ok(s.p.mounted, type); s.run(130);
    s.w.ctx.signals.set('A', true); s.run(150); assert.ok(!s.p.mounted, type + ' still seated'); assert.ok(!s.p.dead && s.p.pos.y > 3 && s.p.pos.y < 6.2, type + ' ended at ' + s.p.pos.y); assert.equal(near(s), null); okRun(s);
  }
});
test('a rule can teleport Pip off a seat', () => {
  const s = play([P('home_f_base_armchair', [0, 0, 0])], { start: [0, 0.05, 1.2] }); act(s); s.run(5); s.p.teleport([9, 0.1, 9]); s.run(20); assert.ok(!s.p.mounted && s.p.pos.x > 8.5, 'x ' + s.p.pos.x);
});
test('no sitting or reading through a wall', () => {
  const s = play([P('home_f_base_armchair', [0, 0, -0.75]), P('block', [0, 0, 0], { scale: [4, 3, 0.2] })], { start: [0, 0.05, 0.7] }); assert.equal(near(s), null);
  const t = play([P('home_f_base_plain_sofa', [0, 0, 0]), P('home_f_base_stool', [0, 0, 2.6])], { start: [0, 0.05, 1.4] }); assert.ok(near(t), 'low furniture does not block');
});
test('old levels keep home furniture that only appears in play', () => {
  const rule = (a) => ({ rules: [{ id: 'r', when: { on: 'start' }, then: [a] }] });
  const raw = { settings: {}, ext: rule({ do: 'spawn', part: 'home_f_base_chest' }), parts: [] }; const v = LevelStore.validate(raw).level;
  assert.ok(kitsFor(v, true, true).includes('home')); assert.equal(v.ext.rules[0].then[0].props.homeUse, true);
  assert.ok(kitsFor(LevelStore.validate({ settings: {}, parts: [P('vendor_stall', [0, 0, 0], { props: { stock: 'home_f_base_chest:5' } })] }).level, true, true).includes('home'));
  const s = play([P('home_f_base_pine_bed', [9, 0, 9])], { old: true }), e = s.w.ctx.spawn('home_f_base_chest', { pos: [0, 0, 0] }); s.run(5); assert.equal(e.homeManaged, true);
  const n = play([P('home_plot', [20, 0, 20])]), e2 = n.w.ctx.spawn('home_f_base_chest', { pos: [0, 0, 0] }); assert.ok(!e2.homeManaged);
});
test('stored, undone and grouped pieces keep what the maker set', () => {
  const shelf = P('home_f_base_bookcase', [1, 0.02, -2], { scale: [1.5, 1.5, 1.5], props: { readable: true, $books: [book()], $group: ['throne'] } });
  const s = play([P('home_plot', [0, 0, 0], { props: { layout: 'none', storage: 'empty' } }), shelf]); s.run(30); const H = s.w.ctx.kits.home, D = H.decor, z = D.zones()[0], live = () => z.live[0]?.ent.part;
  assert.deepEqual(live().props.$group, ['throne']); assert.equal(live().scale[0], 1.5);
  D.open(z); D.pickUp(z.data().items[0]); D.store(); assert.equal(z.live.length, 0); D.pick(0); D.cursor.x = 2; D.cursor.z = 1; assert.ok(D.place()); assert.deepEqual(live().props.$books, shelf.props.$books, 'back from storage'); assert.deepEqual(H.home.kept, {});
  D.pickUp(z.data().items[0]); D.cursor.x = -2; assert.ok(D.place()); D.doUndo(); D.close(); assert.equal(z.data().items.length + H.bag.count('f:base_bookcase'), 1, 'undo then close keeps the piece'); okRun(s);
});
test('the nearer of a home piece and a plain one has the prompt', () => {
  const s = play([P('home_f_base_chest', [0, 0, 0], { props: { homeUse: true } }), P('home_f_base_floor_lamp', [0.9, 0, 0])], { start: [0, 0.05, 0.9] }); s.run(5); assert.equal(near(s), null); assert.ok(/Chest/.test(s.w.ctx.kits.home.near?.interact.label()));
  s.p.teleport([1.1, 0.05, 0.7]); s.run(20); assert.ok(near(s)); assert.equal(s.w.ctx.kits.home.near, null);
});
test('sleeping moves a running clock on', () => {
  const s = play([P('home_f_base_pine_bed', [0, 0, 0], { props: { sleepable: true } })], { start: [1.3, 0.05, 0], settings: { clock: { start: 20 } } }); act(s); s.run(130); assert.ok(Math.abs(s.w.ctx.clock.hours - 7) < 0.5, 'hour ' + s.w.ctx.clock.hours);
});
console.log(`${bad ? 'FAIL' : 'PASS'} furniture: ${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
