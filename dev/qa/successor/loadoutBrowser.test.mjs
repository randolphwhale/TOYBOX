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
  await test('the gear sign: a ring around a weapon that wears out, and it empties', async () => {
    const at = async (left) => { await ev((n) => app.world.ctx.equipment.uses.set('wooden_sword', n), left); await sleep(400); await shot('ring_' + left); return ev(() => { const c = document.querySelector('.hx-weapon canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let green = 0, red = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; if (d[i + 1] > d[i] + 40 && d[i + 1] > d[i + 2] + 40) green++; if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] < 110) red++; } return { green, red, said: document.querySelector('.hx-weapon').textContent }; }); };
    const full = await at(12), half = await at(6), low = await at(2); await at(7); assert.ok(full.green > half.green * 1.5 && half.green > 50, JSON.stringify([full, half, low])); assert.ok(low.green < 20 && low.red > half.red, JSON.stringify([full, half, low])); assert.match(low.said, /2 uses left/);
  });
  await test('C: the next weapon comes to his right hand', async () => { await key('KeyC'); await sleep(300); assert.equal((await eq()).active, 'squeaky_mallet'); await key('KeyC'); await key('KeyC'); await sleep(300); assert.equal((await eq()).active, 'wooden_sword'); });
  await test('the pause menu has Weapons, which opens the menu', async () => {
    await ev(() => app.pauseGame()); await sleep(700); assert.ok(await ev(() => { const b = document.querySelector('.pause-weapons'); return !!b && !b.classList.contains('tb-hidden'); })); await shot('pause');
    await ev(() => document.querySelector('.pause-weapons').click()); await until(() => !!document.querySelector('.wp-it')); await sleep(1500); assert.equal(await ev(() => app.world.ctx.paused), true); await shot('menu');
    assert.deepEqual(await ev(() => [...document.querySelectorAll('.wp-with .wp-it')].map((b) => b.dataset.weapon)), ['wooden_sword', 'squeaky_mallet', 'toy_blaster']);
    assert.deepEqual(await ev(() => [...document.querySelectorAll('.wp-with .wp-it')].map((b) => b.dataset.left ? +(+b.dataset.left).toFixed(2) : null)), [0.58, null, null]); assert.match(await ev(() => document.querySelector('.wp-with [data-weapon=wooden_sword]').getAttribute('aria-label')), /7 of 12 uses left/);
  });
  await test('by keys: down to the bow and take it: both hands, and only one more', async () => {
    await key('KeyS'); await key('KeyQ'); await sleep(900); const now = await eq(); assert.equal(now.active, 'bow'); assert.equal(now.left, null); assert.equal(now.bag.length, 3); assert.match(await ev(() => document.querySelector('.wp-with').textContent), /Both hands/); await shot('menu_bow');
    await ev(() => document.querySelector('.wp-with [data-weapon=bow]').click()); await sleep(300); assert.ok((await eq()).bag.includes('bow')); await key('Escape'); await sleep(300); assert.equal(await ev(() => !!document.querySelector('.wp') || app.world.ctx.paused), false);
  });
  await test('real swings: in the air and at a wall cost nothing, bricks and an enemy one use each', async () => {
    await load([['block', [-2, 0, 1.4], {}, [2, 3, 1]], ['brick_block', [2, 0, 1.4], {}, [2, 2, 1]], ['enemy_walker', [6, 0, 1.3]]], { weapons: { kinds: { wooden_sword: { uses: 12 } } }, startGear: ['wooden_sword'] }); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.player && !app._playWait); await sleep(500);
    const swing = async (x) => { await ev((X) => { const w = app.world, e = w.byId.get('p4'); if (e) { e.pos.set(6, 0, X === 6 ? 1.3 : 7); e.hp = e.maxHp = 99; } w.player.teleport({ x: X, y: 0.05, z: 0 }, 0); }, x); await sleep(120); await key('Slash'); await sleep(900); return ev(() => app.world.ctx.equipment.usesLeft('wooden_sword')); };
    await ev(() => { globalThis.__swings = 0; app.world.ctx.events.on('weaponSwing', () => globalThis.__swings++); });
    assert.deepEqual([await swing(-6), await swing(-2), await swing(2), await swing(6)], [12, 12, 11, 10]); assert.equal(await ev(() => !!app.world.byId.get('p3') && app.world.byId.get('p3').alive !== false), false); assert.equal(await ev(() => globalThis.__swings), 4);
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
offenders.push(...errors.map((e) => 'page: ' + e)); finish({ name: 'loadoutBrowser', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
