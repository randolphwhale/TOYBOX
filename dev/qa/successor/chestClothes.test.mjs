// Clothes in a loot chest and in a loot table, and a cape under what he carries on his back (play/loot.js, systems/wardrobe.js). Run: node dev/qa/successor/chestClothes.test.mjs
import { engine, silence, log } from '../lib.mjs';
const s0 = silence(); await engine();
const { mkWorld, P, flat, registry } = await import('../../A/movement.lib.mjs');
const { rollRewards } = await import('../../../src/systems/items/tables.js');
const { clothesFor } = await import('../../../src/game/wardrobeRecord.js');
const { WARDROBE } = await import('../../../src/successor/models/wardrobe/index.js');
s0.restore();
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? '  (' + extra + ')' : ''}`); };
const errs = [], real = console.error; console.error = (...a) => { errs.push(a.map((x) => x?.stack || String(x)).join(' ')); };
const chest = (props = {}, at = [6, 0, 0]) => P('rpg_loot_chest', at, { props });
const world = (wardrobe, parts = [chest()], ext = {}) => { const s = mkWorld([...flat(), ...parts], [0, 0.05, 0], 0, { settings: { wardrobe }, ext }); s.settle(5); const c = s.w.ctx; return { s, w: s.w, c, W: c.wardrobe }; };
const model = (a) => JSON.stringify(a.c.player.model._layers?.wear?.wear || null);

{ WARDROBE.back.testcape = Object.assign(() => {}, { label: 'Test cape', colours: ['#ff0000'] }); const a = world(); a.W.give('back:testcape', { wear: true }); ok('a cape', /testcape/.test(model(a)));
  const pack = (await import('../../../src/systems/api.js')).allWeapons().find((w) => w.slot === 'back'); a.c.equipment.give(pack.id); ok('something on his back covers it', !/testcape/.test(model(a)) && a.W.wearing('back:testcape'), pack.id); a.c.equipment.remove(pack.id); ok('and uncovers it', /testcape/.test(model(a))); delete WARDROBE.back.testcape; }

{ const a = world(undefined, [chest({ contents: 'clothes_item', gives: 'hat:cap', colours: '#3f8cff', once: false })]), e = a.w.entities.find((x) => x.isChest); a.c.player.teleport([6, 0.05, 1.6]); a.s.settle(5); e.interact(); a.s.run(240);
  ok('a chest with clothes: his and on, in their colour', a.W.owns('hat:cap') && a.W.wearing('hat:cap') && a.W.worn.hat[1] === '#3f8cff', JSON.stringify(a.W.S.own)); ok('it counts as clothes to find', !!clothesFor({ parts: [chest({ contents: 'clothes_item' })] }) && !clothesFor({ parts: [chest()] }));
  const t = { rolls: 1, entries: [{ give: 'clothes:top:longcoat', w: 1 }] }, ext = { rpg: { loot: { coats: t } } }; const d = rollRewards('coats', { ext: ext.rpg, rng: () => 0.5 }); ok('and in a loot table', d[0]?.kind === 'clothes' && d[0].key === 'top:longcoat' && clothesFor({ parts: [], ext }));
  a.c.loot.take(d[0]); ok('picked up', a.W.wearing('top:longcoat')); const m = registry.getDef('rpg_drop').buildMesh({ type: 'rpg_drop', props: { drop: d[0] } }, (await import('../../../src/gfx/meshkit.js')).kit); let k = 0; m.traverse((o) => { if (o.isMesh) k++; }); ok('the drop shows the clothes', k > 0); }
console.error = real; ok('no errors', !errs.length, errs[0]?.slice(0, 300) || ''); log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
