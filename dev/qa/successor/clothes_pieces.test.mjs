// The clothes to find, the changing room (src/parts/wardrobe.js) and the rules about clothes, on the real World.
// Run: node dev/qa/successor/clothes_pieces.test.mjs
import { engine, silence, log } from '../lib.mjs';
const s0 = silence(); await engine();
const { mkWorld, P, flat, registry } = await import('../../A/movement.lib.mjs');
const { whenHere, clothesHere, clothesFor, waysIn } = await import('../../../src/game/wardrobeRecord.js');
const { giveGame, settle } = await import('../../../src/game/forPlay.js');
const { minifyLevel } = await import('../../../src/core/LevelStore.js');
const V = await import('../../../src/logic/vocab.js');
const { kit } = await import('../../../src/gfx/meshkit.js');
s0.restore();
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? '  (' + extra + ')' : ''}`); };
const errs = [], real = console.error; console.error = (...a) => { errs.push(a.map((x) => x?.message || String(x)).join(' ')); };
const KNIGHT = { name: 'Knight', wear: { hat: ['cap'], top: ['longcoat'] }, gear: ['base_club'] }, FARMER = { name: 'Farmer', wear: { hat: ['floppystraw'] } }, OUT = { knight: KNIGHT, farmer: FARMER };
const world = (wardrobe, parts = [], rules = [], at = [0, 0.05, 0]) => { const s = mkWorld([...flat(), ...parts], at, 0, { settings: { wardrobe }, ext: { rules } }); s.settle(5); const c = s.w.ctx; return { s, w: s.w, c, W: c.wardrobe, p: s.p, go(x, z) { s.p.teleport([x, 0.05, z]); s.settle(5); } }; };
const item = (gives, props = {}) => P('clothes_item', [6, 0, 0], { props: { gives, ...props } });
// the wardrobe itself is a page of the browser: here it only counts how often it was opened
const menu = (a) => { const m = { n: 0, o: null, shut() { a.c.paused = false; const f = m.o?.onClose; m.o = null; a.W.menu = null; f?.(); } }; a.W.open = (o = {}) => { if (a.W.menu) return a.W.menu; m.n++; m.o = o; a.W.menu = m; return m; }; return m; };

{ const a = world(undefined, [item('hat:cap')]); ok('nothing before', !a.W.something() && !a.W.owns('hat:cap')); a.go(6, 0);
  ok('clothes to find: his, and on', a.W.owns('hat:cap') && a.W.wearing('hat:cap')); ok('and now he may change', a.W.mayChange());
  const b = world(undefined, [item('hat:cap', { then: 'own', colours: '#3f8cff' })]); b.go(6, 0); ok('only into the wardrobe, in its colour', b.W.owns('hat:cap') && !b.W.wearing('hat:cap') && b.W.choices('hat')[1][1] === '#3f8cff');
  const c = world(undefined, [item('hat:cap', { then: 'wear', colours: '#3f8cff' })]); c.go(6, 0); ok('only put on', !c.W.owns('hat:cap') && c.W.wearing('hat:cap') && c.W.worn.hat[1] === '#3f8cff' && !c.W.something());
  const d = world({ outfits: OUT }, [item('outfit:knight')]); d.go(6, 0); ok('a whole outfit, with its weapon', d.W.outfit === 'knight' && d.W.owns('outfit:knight') && d.c.equipment.has('base_club'));
  const e = world(undefined, [item('hat:cap')]); e.s.settle(5); e.go(6, 0); e.go(0, 0); e.p.dead = false; e.w._respawnPlayer(); e.s.settle(5); ok('after a rewind it lies there again', !e.W.owns('hat:cap') && !e.W.wearing('hat:cap')); e.go(6, 0); ok('and can be found again', e.W.wearing('hat:cap'));
  const f = world(undefined, [item('hat:cap', { takeWhen: 'spin' })]); f.go(6, 0); ok('"collect by" works as on every pickup', !f.W.owns('hat:cap')); }

{ const boxes = registry.getDef('clothes_item'); for (const g of ['hat:cap', 'top:longcoat', 'shoes:boots', 'outfit:x']) { const m = boxes.buildMesh({ type: 'clothes_item', props: { gives: g, dress: KNIGHT.wear } }, kit); let k = 0; m.traverse((o) => { if (o.isMesh) k++; }); ok('it has a look: ' + g, k > 0 && !!m.getObjectByName('spin')); } }

{ const a = world({ outfits: OUT }, [P('item_box', [6, 2.2, 0], { props: { contents: 'clothes_item', gives: 'top:longcoat' } })]), b = a.w.entities.find((x) => x.part?.type === 'item_box'); b.open(a.c); a.s.settle(40); const g = a.w.entities.find((x) => x.part?.type === 'clothes_item');
  ok('clothes in a box', g?.gives === 'top:longcoat'); a.go(6, 0); a.p.teleport([6, g?.pos.y || 0, 0]); a.s.settle(5); ok('and he can take them', a.W.wearing('top:longcoat'));
  const { resolveStock, grant } = await import('../../../src/systems/shop.js'), st = resolveStock(a.c, 'clothes:hat:cap:20, clothes:outfit:knight:50x1, clothes:hat:nope:3, heart:5'); ok('clothes in a shop', st.length === 3 && st[0].price === 20 && st[1].label === 'Knight' && st[1].qty === 1);
  ok('bought, his and on; never sold twice', grant(a.c, null, st[0]) === '' && a.W.wearing('hat:cap') && !!grant(a.c, null, st[0])); ok('a shop that sells clothes counts as clothes to find', clothesFor({ parts: [{ type: 'x', props: { stock: 'heart, clothes:hat:cap:3' } }] }) && !clothesFor({ parts: [{ type: 'x', props: { stock: 'heart' } }] })); }

{ const room = P('changing_room', [6, 0, 0]), a = world({ owns: ['hat:cap'], when: 'rooms' }, [room]), m = menu(a), e = a.w.entities.find((x) => x.part?.type === 'changing_room');
  ok('outside it he can\'t change', !a.W.mayChange()); a.go(6, 0); a.s.run(90); ok('he steps in: curtain, then the wardrobe', m.n === 1 && e.k === 1 && a.W.mayChange(), `${m.n} ${e.k}`);
  ok('he stands in the middle, facing out', Math.hypot(a.p.pos.x - 6, a.p.pos.z + 0.12) < 0.05 && Math.abs(Math.sin(a.p.yaw)) < 0.05, a.p.pos.toArray().map((v) => v.toFixed(2)).join() + ' ' + a.p.yaw.toFixed(2));
  m.shut(); a.s.run(60); ok('done: the curtain opens and stays open', e.k === 0 && m.n === 1); a.s.run(90); ok('it does not start again while he stands there', m.n === 1);
  let z = 0; a.s.run(70, (f, p, i) => { i.move.z = 1; z = Math.max(z, p.pos.z); }); ok('he walks out', z > 1.5, z.toFixed(2)); a.s.inp.move.z = 0; a.go(0, 0); a.go(6, 0); a.s.run(90); ok('and may come back', m.n === 2); m.shut();
  const b = world({ owns: ['hat:cap'], when: 'never' }, [room]), k = menu(b); b.go(6, 0); b.s.run(90); ok('"never": only for looks', k.n === 0);
  const c = world(undefined, [room]), q = menu(c); c.go(6, 0); c.s.run(90); ok('nothing to change into: the curtain stays open', q.n === 0 && c.w.entities.find((x) => x.part?.type === 'changing_room').k === 0);
  const big = world({ owns: ['hat:cap'] }, [P('changing_room', [6, 0, 0], { scale: [2, 2, 2], yaw: 90 })]), l = menu(big); big.go(6, 0); big.s.run(120); ok('twice as big and turned', l.n === 1 && Math.abs(Math.sin(big.p.yaw) - 1) < 0.05, big.p.yaw.toFixed(2)); l.shut();
  let hi = 9; const w = world(undefined, [room]); w.go(3, 0); w.s.run(120, (f, p, i) => { i.move.x = -1; hi = p.pos.x; }); ok('its walls are solid', hi > 3.5 && hi < 5, hi.toFixed(2)); }

{ const on = (then, when = { on: 'levelStart' }, more = {}) => [{ id: 'r1', enabled: true, when, if: [], then: [].concat(then), ...more }];
  let a = world(undefined, [], on({ do: 'wear', value: 'hat:cap' })); a.s.settle(3); ok('rule: put on', a.W.wearing('hat:cap') && !a.W.owns('hat:cap'));
  a = world(undefined, [], on([{ do: 'wear', value: 'hat:cap' }, { do: 'takeOff', value: 'hat:cap' }, { do: 'takeOff', value: 'shoes:boots' }])); a.s.settle(3); ok('rule: take off', a.W.wearing('hat:bobble') && a.W.worn.shoes === null);
  a = world(undefined, [], on([{ do: 'ownClothes', value: 'hat:cap' }, { do: 'ownClothes', value: 'top:longcoat', wear: true }])); a.s.settle(3); ok('rule: into the wardrobe', a.W.owns('hat:cap') && !a.W.wearing('hat:cap') && a.W.wearing('top:longcoat'));
  a = world({ owns: ['hat:cap'] }, [], on({ do: 'loseClothes', value: 'hat:cap' })); a.s.settle(3); ok('rule: out of it', !a.W.owns('hat:cap'));
  a = world({ outfits: OUT, when: 'events' }); let m = menu(a); a.c.rules.runAction?.({ do: 'openWardrobe', outfits: ['knight'] }); if (!m.n) { a = world({ outfits: OUT, when: 'events' }, [], on({ do: 'openWardrobe', outfits: ['knight', 'farmer'] }, { on: 'channelOn', channel: 'A' })); m = menu(a); a.c.signals.set('A', true); a.s.settle(3); }
  ok('rule: open the wardrobe for one choice', m.n === 1 && m.o.pick.length >= 1 && m.o.must === true);
  a = world(undefined, [], on({ do: 'openWardrobe' }, { on: 'channelOn', channel: 'A' })); m = menu(a); a.c.signals.set('A', true); a.s.settle(3); ok('or freely', m.n === 1 && !m.o.must && !m.o.pick.length);
  const iff = (c, wear) => { const q = world({ outfits: OUT, owns: ['hat:cap'] }, [], [{ id: 'r', enabled: true, when: { on: 'channelOn', channel: 'A' }, if: [c], then: [{ do: 'setChannel', channel: 'B', value: 'on' }] }]); wear?.(q.W); q.c.signals.set('A', true); q.s.settle(3); return !!q.c.signals.get('B'); };
  ok('condition: is he wearing this?', iff({ wearing: 'hat:cap' }, (W) => W.wear('hat', ['cap'])) && !iff({ wearing: 'hat:cap' }) && iff({ wearing: 'hat:cap', is: false }) && iff({ wearing: 'outfit:knight' }, (W) => W.wearOutfit('knight')) && !iff({ wearing: 'outfit:knight' }));
  ok('condition: does he own this?', iff({ owns: 'hat:cap' }) && !iff({ owns: 'top:longcoat' }) && iff({ owns: 'top:longcoat', is: false }) && !iff({ owns: 'outfit:knight' }) && iff({ owns: 'outfit:knight' }, (W) => W.give('outfit:knight')));
  const hears = (when, f) => { const q = world({ outfits: OUT }, [], [{ id: 'r', enabled: true, when: { on: 'clothes', ...when }, if: [], then: [{ do: 'addVar', var: 'n', value: 1 }] }]); f(q.W); q.s.settle(3); return q.c.rules.vars.get('n') || 0; };
  ok('trigger: when he puts on, takes off, gets, loses', hears({ how: 'on', value: 'hat:cap' }, (W) => W.wear('hat', ['cap'])) === 1 && hears({ value: 'hat:cap' }, (W) => W.wearOutfit('knight')) === 1 && hears({ value: 'outfit:knight' }, (W) => W.wearOutfit('knight')) === 1 && hears({ how: 'off', value: 'hat:cap' }, (W) => { W.wear('hat', ['cap']); W.wear('hat', undefined); }) === 1 && hears({ how: 'own' }, (W) => W.give('hat:cap')) === 1 && hears({ how: 'lost' }, (W) => { W.give('hat:cap'); W.take('hat:cap'); }) === 1 && hears({ value: 'hat:cap' }, (W) => W.wear('top', ['longcoat'])) === 0);
  // a class chosen at an event survives dying
  a = world({ outfits: OUT, when: 'events' }); a.W.wearOutfit('knight'); a.W.S.picked = 'knight'; a.w._respawnPlayer(); a.s.settle(3); ok('a class he chose stays his after dying', a.W.outfit === 'knight' && a.c.equipment.has('base_club'));
  for (const x of ['wear', 'takeOff', 'ownClothes', 'loseClothes', 'openWardrobe']) ok('it reads as a sentence: ' + x, V.ALL_ACTIONS.includes(x) && /cap|wardrobe/.test(V.describeAction({ do: x, value: 'hat:cap' })), V.describeAction({ do: x, value: 'hat:cap', outfits: ['knight'] }));
  log('       ' + V.describeRule({ when: { on: 'clothes', how: 'off', value: 'outfit:knight' }, if: [{ wearing: 'hat:cap', is: false }, { owns: 'top:longcoat' }], then: [{ do: 'wear', value: 'shoes:boots' }] })); }

{ const lie = { parts: [item('hat:cap', { then: 'own' })] }, room = { type: 'changing_room' }, open = { rules: [{ when: { on: 'levelStart' }, then: [{ do: 'openWardrobe' }] }] };
  ok('clothes to find and no way to wear them: Auto', ['never', 'rooms', 'events'].every((when) => whenHere({ when }, lie) === 'auto') && whenHere({ when: 'any' }, lie) === 'any');
  ok('a changing room or a rule that opens the wardrobe is a way', whenHere({ when: 'rooms' }, { parts: [...lie.parts, room] }) === 'rooms' && whenHere({ when: 'never' }, { parts: [...lie.parts, room] }) === 'rooms' && whenHere({ when: 'events' }, { ...lie, ext: open }) === 'events');
  ok('so are clothes he puts on at once', ['both', 'wear', undefined].every((then) => !clothesHere({ parts: [item('hat:cap', { then })] })));
  ok('without clothes to find nothing gives way', whenHere({ when: 'never' }, { parts: [] }) === 'never');
  const other = { version: 1, name: 'b', settings: {}, parts: [{ id: 'p1', type: 'changing_room', pos: [0, 0, 0] }] }, lv = settle(giveGame({ settings: { wardrobe: { when: 'rooms' } }, parts: lie.parts }, { options: {}, levels: { a: { min: minifyLevel(other) } } }));
  ok('a changing room in another level of the game counts', whenHere(lv.settings.wardrobe, lv) === 'rooms' && waysIn(other).rooms); }

console.error = real; ok('no errors', !errs.length, errs.slice(0, 3).join(' | ')); log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
