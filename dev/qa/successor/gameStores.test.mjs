// What a player earns in one game stays in that game: mounts, hatched pals, athletics, flying records and fusions (src/game/gameStore.js).
// Run: node dev/qa/successor/gameStores.test.mjs
const disk = new Map(); globalThis.localStorage = { getItem: (k) => (disk.has(k) ? disk.get(k) : null), setItem: (k, v) => disk.set(k, String(v)), removeItem: (k) => disk.delete(k) };
const { engine, makeWorld } = await import('../lib.mjs'); await engine();
const { createSaveApi, emptySave, readSave, writeSave, migrateSave } = await import('../../../src/game/GameSave.js');
const { gameStore } = await import('../../../src/game/gameStore.js');
const { createStable } = await import('../../../src/systems/stable.js'), { createDogfight } = await import('../../../src/systems/dogfight.js'), { createHatchery } = await import('../../../src/systems/hatchery.js');
const { athHub, BnbGame, Decathlon } = await import('../../../src/systems/athletics.js'), { acquireFusion } = await import('../../../src/systems/fusion.js');
let pass = 0, fail = 0; const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL', m, d); } };
const NAMES = ['stable', 'pals', 'athletics', 'dogfight', 'fusions'], KEYS = ['toybox.stable.v1', 'toybox.pals.v1', 'toybox.athletics.v1', 'toybox.dogfight.v1', 'toybox.fusion.v1'];
const clean = (o) => ({ n: 0, ...o }), old = () => ({ n: 9 }), never = () => { throw new Error('a game wrote to the shared store'); };
const start = (gameId) => { const s = createSaveApi({ gameId }); if (!s.data.created) { s.data.created = 1; s.commit(); } return s; };

// ---- the helper: apart by game and by file, at once, and nothing else of the save goes along
{
  const save = start('a'), S = gameStore({ save }, 'x', clean, old, never); ok(S.data.n === 0, 'a new game starts with nothing of another game', S.data.n);
  S.data.n = 4; save.data.vars.later = 1; S.save(); ok(readSave('a', 0).x.n === 4 && !readSave('a', 0).vars.later, 'written at once, and only this'); save.commit();
  ok(gameStore({ save: createSaveApi({ gameId: 'a' }) }, 'x', clean, old, never).data.n === 4, 'there again after a reload');
  ok(gameStore({ save: start('b') }, 'x', clean, old, never).data.n === 0, 'another game does not have it');
  ok(gameStore({ save: createSaveApi({ gameId: 'a', slot: 1 }) }, 'x', clean, old, never).data.n === 0, 'another file does not have it');
  const loose = { save: createSaveApi({ data: emptySave() }), gameInfo: {} }; const L = gameStore(loose, 'x', clean, old, never); L.data.n = 2; L.save(); ok(L.data.n === 2 && gameStore(loose, 'x', clean, old, never).data.n === 2, 'a game without files keeps it while it runs');
  let wrote = 0; const alone = gameStore({ save: createSaveApi() }, 'x', clean, old, () => wrote++); alone.save(); ok(alone.data.n === 9 && wrote === 1, 'a level on its own uses what the browser keeps');
}
{ // a save from before
  const was = emptySave(); delete was.shares; was.created = 1; writeSave('old', 0, was); const save = createSaveApi({ gameId: 'old' });
  ok(gameStore({ save }, 'x', clean, old, never).data.n === 9, 'a save from before keeps what the player had'); ok(migrateSave(migrateSave(was)).shares === true && migrateSave(emptySave()).shares === false, 'which is known from the save');
}
// ---- the systems themselves
const level = { version: 1, name: 'Stores', settings: {}, ext: {}, parts: [{ id: 's', type: 'start', pos: [0, 0, 0], scale: [1, 1, 1], props: {} }, { id: 'f', type: 'block', pos: [0, -1, 0], scale: [20, 1, 20], props: {} }] };
const world = (save) => makeWorld(structuredClone(level), save ? { deps: { save, gameInfo: { levelId: 'l' } } } : {});
for (const [i, k] of KEYS.entries()) disk.set(k, JSON.stringify([{ mounts: [{ id: 'm', label: 'Old' }], held: {}, bests: {} }, { roster: [], active: [], eggs: [{ id: 'e', fr: 'meadow', k: 0.2 }] }, { v: 1, bests: { dash: 3 } }, { bests: { x: 5 }, kills: 7 }, { v: 1, found: { steam_blast: 2 } }][i]));
const before = KEYS.map((k) => disk.get(k)).join();
const save = start('g1'), w = await world(save); ok(w.ctx.save?.data === save.data, 'the world has the game\'s save');
createStable(w.ctx); createDogfight(w.ctx); createHatchery(w.ctx, w.ctx.pals || { list: [], active: [] }); const hub = athHub(w.ctx), fusion = acquireFusion(w.ctx), d = save.data;
ok(NAMES.every((n) => d[n]), 'each has its place in the save', NAMES.filter((n) => !d[n]).join()); ok(!d.stable?.mounts.length && !d.dogfight?.kills && !d.pals?.eggs.length && !d.athletics?.bests.dash && !Object.keys(fusion.found).length, 'none of them brings another game\'s things in');
hub.store.bests.dash = 1; hub.kept.save(); fusion.trigger('steam_blast'); ok(readSave('g1', 0).athletics.bests.dash === 1, 'a record is in the save'); ok(KEYS.map((k) => disk.get(k)).join() === before, 'the shared stores are left alone');
for (const C of [BnbGame, Decathlon]) if (C) ok(!/this\.kept/.test(C.toString()), C.name + ' saves with the hub');
{ // dying does not undo a record, not even the first one ever, set since the checkpoint
  const save = start('g2'), w = await world(save); for (let i = 0; i < 20; i++) w.update(1 / 60); w.game.setCheckpoint(w.player.pos.clone(), 0); for (let i = 0; i < 20; i++) w.update(1 / 60);
  athHub(w.ctx).store.bests.jump = 6; w.player.kill('fall'); for (let i = 0; i < 200; i++) w.update(1 / 60); ok(!w.player.dead && save.data.athletics?.bests.jump === 6, 'a record outlives him', JSON.stringify(save.data.athletics?.bests)); }
const alone = await world(null); ok(athHub(alone.ctx).store.bests.dash === 3 && acquireFusion(alone.ctx).found.steam_blast === 2, 'a level on its own has what the browser keeps');
{
  const { ensureHeroes, saveHeroData, STORE_KEY } = await import('../../../src/systems/heroes.js');
  saveHeroData({ hero: 'clover', outfit: { hat: 'leafcrown' } });
  const browser = disk.get(STORE_KEY);
  const open = async save => ensureHeroes((await world(save)).ctx);
  const a = await open(start('heroes-a'));
  ok(a.hero.id === 'lad' && !a.data.outfit.hat, 'a new game ignores standalone hero and outfit');
  a.data.outfit = { hat: 'space' }; a.swap('nova');
  const b = await open(start('heroes-b')), other = await open(createSaveApi({ gameId: 'heroes-a', slot: 1 }));
  ok([b, other].every(h => h.hero.id === 'lad' && !h.data.outfit.hat), 'neither game nor file shares a pick');
  const back = await open(start('heroes-a')); back.refreshOutfit();
  ok(back.hero.id === 'nova' && back.data.outfit.hat === 'space', 'a reload keeps both choices');
  const loose = createSaveApi({ data: emptySave() });
  (await open(loose)).swap('dusty');
  ok((await open(loose)).hero.id === 'dusty', 'a game without files remembers the choice');
  const own = await open(null);
  ok(own.hero.id === 'clover' && own.data.outfit.hat === 'leafcrown' && disk.get(STORE_KEY) === browser, 'standalone picks are intact');
}
// ---- no new store that every game shares. Settings of the player and tools of the maker may have one; what is earned or found may not: use gameStore()
{
  const { readFileSync, readdirSync } = await import('node:fs'), root = new URL('../../../src/', import.meta.url), found = new Map();
  for (const f of readdirSync(root, { recursive: true })) if (f.endsWith('.js')) for (const m of readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8').matchAll(/['"`](toybox\.[\w.]+)/g)) if (!found.has(m[1])) found.set(m[1], f);
  const settings = 'controls camera audio settings ui shell front school polygon coach coachseen clipboard gameeditor stamps motion editor.prefs buddy rules.view thumbs share library smallscreen.ok skipTitle forceTitle probe autosave levels games game. save. testsave.'.split(' ');
  const inSave = 'stable pals athletics dogfight fusion cards arcade scorecards challenge mode.best kart.ghosts hero'.split(' '); // for a level on its own only; in a game its save holds them
  const waiting = 'garage collection'.split(' '); // The old shared sticker record has been retired.
  const known = new Set([...settings, ...inSave, ...waiting]), strange = [...found].filter(([k]) => !known.has(k.slice(7).replace(/\.v\d+$/, ''))); ok(found.size > 20 && !strange.length, 'every store in the browser is known', strange.map((x) => x.join(' in ')).join(', '));
}
console.log(`gameStores: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
