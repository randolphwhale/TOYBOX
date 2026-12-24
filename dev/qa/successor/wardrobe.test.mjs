// Lad's wardrobe (src/systems/wardrobe.js, game/wardrobeRecord.js) on the real World: owning, wearing, outfits with weapons and spells,
// what clothes do, when he may change, and keeping it all through a rewind, a restart, another area and another level.
// Run: node dev/qa/successor/wardrobe.test.mjs
import { engine, silence, log } from '../lib.mjs';
const s0 = silence();
await engine();
const { mkWorld, P, flat } = await import('../../A/movement.lib.mjs');
const { mergeWardrobe, cleanWardrobe, clothesHere } = await import('../../../src/game/wardrobeRecord.js');
const { settle, giveGame, settingsOf } = await import('../../../src/game/forPlay.js');
const { snapshotCarry, restoreCarry } = await import('../../../src/systems/hub.js');
const { createWardrobe } = await import('../../../src/systems/wardrobe.js');
s0.restore();
let bad = 0, n = 0;
const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? '  (' + extra + ')' : ''}`); };
const errs = [], real = console.error; console.error = (...a) => { errs.push(a.map((x) => x?.message || String(x)).join(' ')); };
const KNIGHT = { name: 'Knight', wear: { hat: ['cap'], top: ['longcoat'] }, gear: ['base_club'], spells: ['fireball'], effects: [{ id: 'hearts', value: 2 }] }, ARCHER = { name: 'Archer', wear: { hat: ['floppystraw'] }, gear: ['base_bow'] };
const world = (wardrobe, parts = [], o = {}) => { const s = mkWorld([...flat(), ...parts], [0, 0.05, 0], 0, { settings: { wardrobe, ...o.settings }, ...o }); s.settle(10); const c = s.w.ctx; return { s, w: s.w, c, W: c.wardrobe, eq: c.equipment, g: s.w.game, p: s.p }; };
const wearing = (x) => x.p.model._layers.wear?.wear || null;

{ const a = world(undefined), { W } = a;
  ok('without a wardrobe nothing changes', W && !W.something() && !W.mayChange() && !wearing(a) && !a.c.effects.sources().some((s) => /^wear/.test(s)));
  ok('he owns his own clothes only', W.owns('hat:bobble') && !W.owns('hat:cap') && W.wearing('hat:bobble'));
  let told = []; a.c.events.on('clothes', (e) => told.push(e.how + ' ' + e.key)); W.give('hat:cap', { colours: '#ffcf33' });
  ok('a found cap is his, in its colour, and now he may change', W.owns('hat:cap') && W.mayChange() && JSON.stringify(W.choices('hat')) === '[["bobble"],["cap","#ffcf33"]]' && !wearing(a));
  W.wear('hat', ['cap', '#ffcf33']); ok('he puts it on', W.wearing('hat:cap') && wearing(a).hat[0] === 'cap' && !W.wearing('hat:bobble'));
  W.wear('shoes', null); ok('and takes his boots off', wearing(a).shoes === null); W.wear('shoes', undefined);
  ok('unknown clothes are refused', !W.give('hat:nope') && !W.wear('hat', ['nope']) && !W.wear('tail', ['cap']) && !W.wearOutfit('nope'));
  W.take('hat:cap'); ok('lost clothes come off', !W.owns('hat:cap') && !wearing(a) && !W.mayChange()); ok('others hear about it', told.join() === 'own hat:cap,off hat:bobble,on hat:cap,off shoes:boots,on shoes:boots,off hat:cap,on hat:bobble,lost hat:cap', told.join()); }

{ const rec = { effects: true, clothes: { 'hat:cap': [{ id: 'hearts', value: 1 }] }, owns: ['hat:cap'] }, a = world(rec); a.W.wear('hat', ['cap']);
  ok('clothes do something when the maker says so', a.g.maxHearts === 4 && a.g.hearts === 4); a.W.wear('hat', undefined); ok('and only while worn', a.g.maxHearts === 3 && a.g.hearts === 3);
  const b = world({ ...rec, effects: undefined }); b.W.wear('hat', ['cap']); ok('off unless he does', b.g.maxHearts === 3); }

{ const a = world({ from: 'outfits', effects: true, outfits: { knight: KNIGHT, archer: ARCHER } }), { W, eq, c, g } = a; eq.give('base_boomerang'); const own = [...eq.list];
  W.wearOutfit('knight'); ok('an outfit brings its weapon, spell, clothes and effects', eq.has('base_club') && eq.active === 'base_club' && c.spells.deck.some((d) => d.id === 'fireball') && wearing(a).top[0] === 'longcoat' && g.maxHearts === 5, eq.list.join());
  eq.dropActive(); ok('its weapon can\'t be thrown away', eq.has('base_club'));
  W.wearOutfit('archer'); ok('another outfit swaps them', !eq.has('base_club') && eq.active === 'base_bow' && !c.spells.deck.some((d) => d.id === 'fireball') && !('top' in wearing(a)) && g.maxHearts === 3);
  ok('what he found himself stays', own.length > 0 && own.every((x) => eq.has(x)), own.join());
  W.wear('hat', undefined); ok('his own mix ends the outfit and its weapon', W.outfit === null && !eq.has('base_bow'));
  eq.give('base_club'); W.wearOutfit('knight'); W.wearOutfit(null); ok('a club he had already is never taken', eq.has('base_club')); }

{ const a = world({ from: 'outfits', outfits: { knight: { ...KNIGHT, once: true }, archer: { ...ARCHER, lock: true } } }), { W, eq } = a;
  W.wearOutfit('knight'); W.wearOutfit('archer'); ok('"give once and keep" stays his', eq.has('base_club') && eq.has('base_bow')); ok('a locked weapon stays in his hands', eq.isLocked('base_bow') && (eq.cycle(1), eq.active === 'base_bow'));
  W.wearOutfit('knight'); ok('and lets go with the outfit', !eq.has('base_bow') && !eq.isLocked('base_bow')); }

{ // rewind, restart
  const a = world({ from: 'found', outfits: { knight: KNIGHT }, effects: true, owns: ['hat:cap'] }), { w, W, c, eq } = a, die = () => { a.p.dead = false; w._respawnPlayer(); a.s.settle(3); };
  a.s.settle(10); W.wear('hat', ['cap']); W.give('top:longcoat'); die();
  ok('dying: the coat found since then lies there again, the cap he chose stays on', c.wardrobe === W && !W.owns('top:longcoat') && W.wearing('hat:cap') && wearing(a)?.hat[0] === 'cap');
  W.give('top:longcoat', { wear: true }); die(); ok('and a found coat he wore comes off', !W.wearing('top:longcoat') && !wearing(a)?.top); W.give('hat:cap'); W.give('top:longcoat');
  W.wearOutfit('knight'); die(); ok('hearts and weapon follow', w.game.maxHearts === (W.outfit ? 5 : 3) && w.game.hearts === w.game.maxHearts && eq.has('base_club') === !!W.outfit, `${W.outfit} ${eq.list.join()}`);
  W.give('top:longcoat', { wear: true }); W.give('outfit:knight', { wear: true }); w.restart(); const N = w.ctx.wardrobe; a.s.settle(5);
  ok('a restart forgets clothes found in that run', N !== W && !N.owns('top:longcoat') && N.owns('hat:cap')); ok('and hearts and weapons are right', w.game.hearts === w.game.maxHearts && w.ctx.equipment.has('base_club') === (N.outfit === 'knight') && w.game.maxHearts === (N.outfit === 'knight' ? 5 : 3), `${N.outfit} ${w.game.hearts}/${w.game.maxHearts}`);
  w.restart(); ok('twice as well', w.game.maxHearts === (w.ctx.wardrobe.outfit === 'knight' ? 5 : 3)); }

{ // from level to level: the save goes along
  const a = world({ outfits: { knight: KNIGHT } }); a.W.give('outfit:knight'); a.W.give('hat:cap'); a.W.wearOutfit('knight'); const save = a.c.save, snap = snapshotCarry(a.c);
  ok('an outfit\'s weapon is not packed as his own', !snap.gear.list.includes('base_club') && !snap.deck.cards.some((d) => d.id === 'fireball'));
  const b = world({ outfits: { knight: KNIGHT } }, [], { deps: { save } }); if (b.c.save !== save) { b.c.save = save; b.c.wardrobe = b.W = createWardrobe(b.c); b.W.rearm(); }
  ok('the next level: same clothes, same weapon', b.W.outfit === 'knight' && wearing(b).hat[0] === 'cap' && b.eq.has('base_club')); restoreCarry(b.c, snap); ok('also after his things arrive', b.eq.has('base_club') && b.c.spells.deck.filter((d) => d.id === 'fireball').length === 1);
  const c = world({}); c.c.save = save; const W = createWardrobe(c.c); W.rearm(); ok('a level without that outfit: he keeps the clothes, not the weapon', !W.outfit && W.wearing('hat:cap') && !c.eq.has('base_club')); }

{ // the look of the Lad piece
  const a = world({ from: 'outfits', outfits: { knight: KNIGHT } }), part = a.c.level.parts.find((p) => p.type === 'start'), again = () => { const W = createWardrobe(a.c); W.rearm(); return W; };
  a.W.wear('hat', ['cap']); a.c.save.data.wardrobe.at = 'level before'; ok('he comes in as he left', again().wearing('hat:cap'));
  part.props.wear = { top: ['longcoat'] }; a.c.save.data.wardrobe.at = 'level before'; let W = again(); ok('unless the Lad piece says what he wears here', W.wearing('top:longcoat') && !W.wearing('hat:cap'));
  W.wear('hat', ['cap']); ok('coming back from another area he is not dressed again', again().wearing('hat:cap'));
  part.props.outfit = 'knight'; a.c.save.data.wardrobe.at = 'level before'; W = again(); ok('it may be a whole outfit, with its weapon', W.outfit === 'knight' && a.eq.has('base_club')); }

{ // when
  const own = { owns: ['hat:cap'] }; ok('Auto: once he owns something', world(own).W.mayChange()); ok('Never', !world({ ...own, when: 'never' }).W.mayChange()); ok('Only at events', !world({ ...own, when: 'events' }).W.mayChange());
  const r = world({ ...own, when: 'rooms' }); const no = !r.W.mayChange(); r.W.atRoom(); ok('Only in changing rooms', no && r.W.mayChange());
  const l = { parts: [{ type: 'clothes_item', props: { gives: 'hat:cap', then: 'own' } }] }; ok('clothes to find always come with a way to wear them', !!clothesHere(l) && !clothesHere({ parts: [] }));
  const a = world({ when: 'never', from: 'all' }); a.c.level.parts.push(l.parts[0]); ok('so Never gives way to Auto there', a.W.when === 'auto' && a.W.mayChange()); a.p.dead = true; ok('not while he is down', !a.W.mayChange()); a.p.dead = false;
  ok('"everything" offers every hat', world({ from: 'all' }).W.choices('hat').length > 8); }

{ // records: game, level, area
  const lv = settle(giveGame({ version: 1, settings: { wardrobe: { when: 'rooms', outfits: { archer: ARCHER } } }, parts: [] }, { options: { wardrobe: { when: 'any', effects: true, outfits: { knight: KNIGHT } } } }));
  ok('the level wins over the game, outfits join', lv.settings.wardrobe.when === 'rooms' && lv.settings.wardrobe.effects === true && Object.keys(lv.settings.wardrobe.outfits).sort().join() === 'archer,knight');
  ok('a level can drop one of the game\'s outfits', !mergeWardrobe({ outfits: { a: ARCHER } }, { outfits: { a: null } }).outfits.a); ok('no wardrobe, no record', !('wardrobe' in settingsOf({ settings: {}, parts: [] })));
  ok('a damaged record is tidied', JSON.stringify(cleanWardrobe({ when: 'x', from: 'all', owns: 'hat', clothes: { bad: 1, 'hat:cap': [{ id: 'jump', value: '20' }] }, outfits: { 'a b': {}, k: { wear: 3, gear: ['s', 's', 4] } }, junk: 1 })) === '{"from":"all","clothes":{"hat:cap":[{"id":"jump","value":20}]},"outfits":{"k":{"name":"Outfit","wear":{},"gear":["s"]}}}' && cleanWardrobe({}) === null); }

ok('no errors', !errs.length, errs.slice(0, 3).join(' | ')); console.error = real;
log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`); process.exit(bad ? 1 : 0);
