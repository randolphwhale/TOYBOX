// What Lad carries, in the real game and editor, with real keys: he runs over weapons, chooses in the Weapons menu from the pause menu, sees how
// worn his weapon is; and the maker's window, starting gear and a placed weapon's own setting. The rules themselves: loadout.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/loadoutBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 720 });
if (opt('scale', 0)) await pg.setViewport({ width: 1280, height: 720, deviceScaleFactor: +opt('scale') }); // sharper pictures to show
const offenders = []; let n = 0; const ev = (f, a) => pg.evaluate(f, a), shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` });
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 300)}`); log('  FAIL', name, e.message); await shot('fail_' + n); } };
const key = async (k, ms = 70) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); await sleep(160); };
const load = (parts, settings = {}) => ev(([list, s]) => { if (app.mode === 'play') app.exitPlay(); app.store.load({ version: 1, name: 'Weapons', settings: { sky: 'day', ...s }, parts: list.map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) }); }, [[['start', [0, 0, 0]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts], settings]);
const eq = () => ev(() => { const e = app.world.ctx.equipment; return { active: e.active, left: e.left, stowed: e.stowed, bag: e.bag.map((x) => x.id) }; });
try {
  const own = { weapons: { own: true, kinds: { wooden_sword: { uses: 12 }, squeaky_mallet: { effects: [{ id: 'speed', value: -20 }] }, bow: { uses: 40 } } }, startGear: ['wooden_sword', 'squeaky_mallet', 'toy_blaster'] };
  await test('running over a fourth weapon: it goes to the menu', async () => {
    await load([['gear_bow', [0, 0, 4]], ['gear_grappling_hook', [0, 0, 7]]], own); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.player && !app._playWait); await sleep(900);
    assert.deepEqual(await eq(), { active: 'wooden_sword', left: 'squeaky_mallet', stowed: 'toy_blaster', bag: [] });
    await pg.keyboard.down('KeyW'); await until(() => app.world.ctx.equipment.bag.length === 2, null, 25000); await pg.keyboard.up('KeyW'); assert.deepEqual((await eq()).bag, ['bow', 'grappling_hook']); await ev(() => app.world.ctx.equipment.wear('wooden_sword', 5)); await sleep(500); await shot('play');
  });
  await test('C: the next weapon comes to his right hand', async () => { await key('KeyC'); await sleep(300); assert.equal((await eq()).active, 'squeaky_mallet'); await key('KeyC'); await key('KeyC'); await sleep(300); assert.equal((await eq()).active, 'wooden_sword'); });
  await test('the pause menu has Weapons, which opens the menu', async () => {
    await ev(() => app.pauseGame()); await sleep(700); assert.ok(await ev(() => { const b = document.querySelector('.pause-weapons'); return !!b && !b.classList.contains('tb-hidden'); })); await shot('pause');
    await ev(() => document.querySelector('.pause-weapons').click()); await until(() => !!document.querySelector('.wp-it')); await sleep(1500); assert.equal(await ev(() => app.world.ctx.paused), true); await shot('menu');
    assert.deepEqual(await ev(() => [...document.querySelectorAll('.wp-with .wp-it')].map((b) => b.dataset.weapon)), ['wooden_sword', 'squeaky_mallet', 'toy_blaster']);
  });
  await test('by keys: down to the bow and take it: both hands, and only one more', async () => {
    await key('KeyS'); await key('KeyQ'); await sleep(900); const now = await eq(); assert.equal(now.active, 'bow'); assert.equal(now.left, null); assert.equal(now.bag.length, 3); assert.match(await ev(() => document.querySelector('.wp-with').textContent), /Both hands/); await shot('menu_bow');
    await ev(() => document.querySelector('.wp-with [data-weapon=bow]').click()); await sleep(300); assert.ok((await eq()).bag.includes('bow')); await key('Escape'); await sleep(300); assert.equal(await ev(() => !!document.querySelector('.wp') || app.world.ctx.paused), false);
  });
  await test('without more to own there is no such menu', async () => {
    await load([], { startGear: ['wooden_sword'] }); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.player && !app._playWait); await sleep(500); await ev(() => app.pauseGame()); await sleep(400); assert.ok(await ev(() => document.querySelector('.pause-weapons').classList.contains('tb-hidden'))); await ev(() => app.exitPlay());
  });
  await test('Level settings: starting gear stops at what he can carry, and opens the window', async () => {
    await load([['gear_bow', [0, 0, 4]]], { startGear: ['wooden_sword', 'squeaky_mallet'] }); await ev(() => { app.editor.clearSelection(); app.editor.ui.showLevelSettings(); }); await sleep(700);
    const adds = () => ev(() => [...document.querySelectorAll('select')].find((s) => /Add a weapon/.test(s.textContent))?.textContent || ''); assert.match(await adds(), /Discus/); assert.doesNotMatch(await adds(), /Slingshot/); // a slingshot takes both hands
    await ev(() => document.querySelector('[data-open=weapons]').scrollIntoView({ block: 'center' })); await sleep(200); await shot('settings'); await ev(() => document.querySelector('[data-open=weapons]').click()); await until(() => !!document.querySelector('.wm-side [data-weapon=wooden_sword]')); await sleep(1500);
  });
  await test('the window: owning more, wearing out, an effect, dying; undo', async () => {
    const tick = (l) => ev((q) => document.querySelector(`.wm-root input[aria-label="${q}"]`).click(), l), rec = () => ev(() => app.store.getLevel().settings.weapons ?? null); await ev(() => document.querySelector('.wm-side [data-weapon=wooden_sword]').click());
    await tick('He can own more than he carries'); await tick('It wears out'); assert.deepEqual(await rec(), { own: true, kinds: { wooden_sword: { uses: 20 } } });
    await ev(() => { const s = document.querySelector('.wm-root select[aria-label="Add an effect"]'); s.value = 'speed'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await ev(() => document.querySelector('.wm-root [data-dies=keep]').click());
    assert.deepEqual((await rec()).kinds.wooden_sword, { uses: 20, effects: [{ id: 'speed', value: 15 }], dies: 'keep' }); await sleep(300); await shot('window'); await ev(() => { const p = document.querySelector('.wm-root .we-page'); p.scrollTop = p.scrollHeight; }); await sleep(200); await shot('window2');
    await ev(() => [...document.querySelectorAll('.we-foot button')].find((b) => /Undo/.test(b.textContent)).click()); assert.equal((await rec()).kinds.wooden_sword.dies, undefined); await ev(() => app.editor.ui.modal.close()); await sleep(300);
  });
  await test('a placed weapon says for itself what happens to it', async () => {
    await ev(() => app.editor.setSelection(['p2'])); await sleep(900); await ev(() => { if (!document.querySelector('select[data-dies]')) [...document.querySelectorAll('.tb-xsec')].find((e) => /As a weapon/.test(e.textContent)).querySelector('button,[role=button]').click(); }); await sleep(400);
    await ev(() => { const s = document.querySelector('select[data-dies]'); s.scrollIntoView({ block: 'center' }); s.value = 'lose'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300); assert.equal(await ev(() => app.store.getLevel().parts.find((p) => p.id === 'p2').props.$dies), 'lose'); await shot('piece');
  });
} finally { await close(); }
finish({ name: 'loadoutBrowser', items: n, offenders: [...offenders, ...errors.map((e) => 'page: ' + e)] });
