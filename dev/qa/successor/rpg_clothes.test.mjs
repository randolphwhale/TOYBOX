// RPG gear is clothes: hats, outfits and boots from the RPG kit show on Lad, sit in his wardrobe and count through the one list of effects
// (kits/rpg/engine.js, systems/wardrobe.js), and a loot chest can hold ordinary clothes. Run: node dev/qa/successor/rpg_clothes.test.mjs
import { engine, silence, log } from '../lib.mjs';
const s0 = silence(); await engine();
const { mkWorld, P, flat, registry } = await import('../../A/movement.lib.mjs');
const { ensureKits } = await import('../../../src/kits/load.js');
const ST = await import('../../../src/kits/rpg/data/stats.js'), LO = await import('../../../src/kits/rpg/data/loot.js');
const { garmentOf, cleanWear } = await import('../../../src/play/player/ladwear.js');
const { clothesFor } = await import('../../../src/game/wardrobeRecord.js');
const { WARDROBE } = await import('../../../src/successor/models/wardrobe/index.js');
s0.restore();
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? '  (' + extra + ')' : ''}`); };
const errs = [], real = console.error; console.error = (...a) => { errs.push(a.map((x) => x?.stack || String(x)).join(' ')); };
const chest = (props = {}, at = [6, 0, 0]) => P('rpg_loot_chest', at, { props });
await ensureKits(['rpg']);
const world = (wardrobe, parts = [chest()], ext = {}) => { const s = mkWorld([...flat(), ...parts], [0, 0.05, 0], 0, { settings: { wardrobe, systems: { rpg: { on: true } } }, ext }); s.settle(5); const c = s.w.ctx; return { s, w: s.w, c, W: c.wardrobe, r: c.kits.rpg, heard: (() => { const l = []; c.events.on('clothes', (e) => l.push(e.how + ' ' + e.key)); return l; })() }; };
let u = 0; const give = (a, base, rarity = 'plain', affixes = [], lvl) => { const w = ST.wearableFor(base); const g = { uid: 't' + ++u, base, rarity, affixes, lvl: lvl || w.lvl, plus: 0 }; a.r.giveGear(g, true); return g.uid; };
const model = (a) => JSON.stringify(a.c.player.model._layers?.wear?.wear || null);

{ const all = [...ST.WEARABLES.filter((w) => w.slot !== 'charm'), ...ST.allCostumeWearables()];
  const off = all.filter((w) => !w.wear || !garmentOf(w.wear[0], w.wear[1]) || !cleanWear({ [w.wear[0]]: w.wear.slice(1) })?.[w.wear[0]]?.[1]);
  ok('every hat, outfit and pair of boots has a garment and colours', all.length > 18 && !off.length, off.map((w) => w.id).join() || all.length); ok('charms are not drawn', ST.WEARABLES.filter((w) => w.slot === 'charm').every((w) => !w.wear)); }

{ const a = world(); ok('the RPG kit runs here', !!a.r); if (!a.r) process.exit(1);
  const bare = { ...a.r.stats() }, d0 = a.r.derived();
  const pot = give(a, 'hat_iron_pot', 'rare', ['mighty', 'guarded']); ok('in the bag: not on him, but there is something to wear', model(a) === 'null' && a.W.something() && a.W.mayChange());
  ok('put on', a.r.equip(pot) === '' && a.W.wearing('hat:helmet') && /helmet/.test(model(a)), model(a)); ok('everyone hears it', a.heard.join() === 'off hat:bobble,on hat:helmet', a.heard.join());
  const b = ST.gearBlock(a.r.state.gear[0]), now = a.r.stats(); ok('its numbers count once', Object.keys(bare).every((k) => now[k] === bare[k] + (b.stats[k] || 0)), JSON.stringify(now)); ok('they are effects with a giver', a.c.effects.get('gear:hat')?.length >= 2 && a.c.effects.total('stat:grit') === b.stats.grit);
  ok('a bonus that is no number still works', a.r.fx().some((f) => f.fx === 'guard')); ok('and defence', a.r.derived().defence > d0.defence);
  const boots = give(a, 'boots_feather_steps'), o = give(a, 'costume:' + (ST.allCostumeWearables()[0]?.costume || 'x')) , charm = give(a, 'charm_acorn'); a.r.equip(boots); a.r.equip(charm); ok('boots and a charm too', a.W.worn.shoes?.[1] === '#eaf4ff' && !!a.r.state.equip.charm1 && a.c.effects.total('stat:zip') === 5);
  ok('the wardrobe offers them', a.W.gear('hat').length === 1 && a.W.gear('hat')[0].on && a.W.gear('hat')[0].does.length >= 2 && a.W.gear('shoes').length === 1, a.W.gear('hat')[0]?.does.join(' | '));
  a.r.unequip('hat'); ok('off: exactly what it gave goes, his own hat is back', a.W.worn.hat === undefined && !a.c.effects.get('gear:hat') && a.r.stats().might === bare.might);
  a.W.give('hat:cap', { wear: true }); a.r.equip(pot); ok('gear shows over his cap', a.W.wearing('hat:helmet')); a.r.unequip('hat'); ok('and the cap is there again', a.W.wearing('hat:cap'));
  a.r.equip(pot); a.W.putOn('hat:cap'); ok('choosing the cap takes the gear off, numbers too', a.W.wearing('hat:cap') && !a.r.state.equip.hat && !a.c.effects.get('gear:hat')); ok('it is still in his bag', a.r.state.gear.some((g) => g.uid === pot));
  a.r.equip(pot); a.W.takeOff('hat:helmet'); ok('a rule that takes the helmet off', !a.r.state.equip.hat && a.W.worn.hat === undefined, JSON.stringify(a.W.worn));
  a.r.equip(pot); a.W.wearOutfit(null, { plain: true }); ok('"my own clothes": everything off but the charm', !Object.keys(a.W.worn).length && !a.r.state.equip.hat && !a.r.state.equip.boots && !!a.r.state.equip.charm1, JSON.stringify(a.W.worn));
  a.r.equip(pot); const again = structuredClone(a.c.save?.data || {}); a.w.restart?.(); a.s.settle(5); const c = a.w.ctx; ok('after a restart gear and look belong together', !!c.kits.rpg.state.equip.hat === c.wardrobe.wearing('hat:helmet') && !!c.effects.get('gear:hat') === !!c.kits.rpg.state.equip.hat, JSON.stringify(c.kits.rpg.state.equip) + !!again); }

{ const a = world({ when: 'never' }), id = give(a, 'hat_iron_pot'); a.r.equip(id); ok('a look the maker fixed stays, the gear counts', model(a) === 'null' && a.c.effects.total('stat:grit') === 5 && !a.W.mayChange());
  const K = { knight: { name: 'Knight', wear: { hat: ['cap'], top: ['longcoat'] } } }, b = world({ outfits: K, from: 'all' }), h = give(b, 'hat_iron_pot'), f = give(b, 'boots_sandals'); b.r.equip(h); b.r.equip(f); b.W.wearOutfit('knight');
  ok('an outfit takes the places it names, the boots stay', b.W.wearing('hat:cap') && b.W.wearing('top:longcoat') && !b.r.state.equip.hat && !!b.r.state.equip.boots && b.W.outfit === 'knight');
  b.r.equip(h); ok('gear over an outfit leaves the outfit', b.W.outfit === 'knight' && b.W.wearing('hat:helmet')); b.r.unequip('hat'); ok('and it is whole again', b.W.wearing('hat:cap'));
  const e = world({ effects: true, clothes: { 'hat:helmet': [{ id: 'hearts', value: 1 }] } }), x = give(e, 'hat_iron_pot'); e.r.equip(x); ok('what the maker gave that garment counts too', e.c.effects.total('hearts') === 1); }

{ WARDROBE.back.testcape = Object.assign(() => {}, { label: 'Test cape', colours: ['#ff0000'] }); const a = world(); a.W.give('back:testcape', { wear: true }); ok('a cape', /testcape/.test(model(a)));
  const pack = (await import('../../../src/systems/api.js')).allWeapons().find((w) => w.slot === 'back'); a.c.equipment.give(pack.id); ok('something on his back covers it', !/testcape/.test(model(a)) && a.W.wearing('back:testcape'), pack.id); a.c.equipment.remove(pack.id); ok('and uncovers it', /testcape/.test(model(a))); delete WARDROBE.back.testcape; }

{ const a = world(undefined, [chest({ contents: 'clothes_item', gives: 'hat:cap', colours: '#3f8cff', once: false })]), e = a.w.entities.find((x) => x.isChest); a.c.player.teleport([6, 0.05, 1.6]); a.s.settle(5); e.interact(); a.s.run(240);
  ok('a chest with clothes: his and on, in their colour', a.W.owns('hat:cap') && a.W.wearing('hat:cap') && a.W.worn.hat[1] === '#3f8cff', JSON.stringify(a.W.S.own)); ok('it counts as clothes to find', !!clothesFor({ parts: [chest({ contents: 'clothes_item' })] }) && !clothesFor({ parts: [chest()] }));
  const t = { rolls: 1, entries: [{ give: 'clothes:top:longcoat', w: 1 }] }, ext = { rpg: { loot: { coats: t } } }; const d = LO.rollLoot('coats', { ext: ext.rpg, rng: () => 0.5 }); ok('and in a loot table', d[0]?.kind === 'clothes' && d[0].key === 'top:longcoat' && clothesFor({ parts: [], ext }));
  a.r.pickup(d[0]); ok('picked up', a.W.wearing('top:longcoat')); const m = registry.getDef('rpg_drop').buildMesh({ type: 'rpg_drop', props: { drop: d[0] } }, (await import('../../../src/gfx/meshkit.js')).kit); let k = 0; m.traverse((o) => { if (o.isMesh) k++; }); ok('the drop shows the clothes', k > 0); }
console.error = real; ok('no errors', !errs.length, errs[0]?.slice(0, 300) || ''); log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
