// Death Zones mode in the real editor: opened from Level settings, walls dragged with the mouse, set from the keyboard and the
// panel, undo, Esc, warnings, then played from the editor. The rules themselves: dev/qa/successor/deathZones.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/deathZonesBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1440, height: 860 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` });
const state = () => pg.evaluate(() => { const s = app.editor.store.getLevel().settings, f = s.deathZones?.faces || {}; return { killY: s.killY, saved: s.deathZones, faces: f, fall: s.deathZones?.fall, tool: app.editor.tool }; });
const chips = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.dz-chip')].map((e, i) => { const r = e.getBoundingClientRect(); return [['bottom', 'top', 'left', 'right', 'back', 'front'][i], { text: e.textContent, on: !e.classList.contains('off'), x: r.x + r.width / 2, y: r.y + r.height / 2 }]; })));
const drag = async (id, dx, dy, { shift, esc, name } = {}) => {
  const c = (await chips())[id]; await pg.mouse.move(c.x, c.y); await sleep(120); if (shift) await pg.keyboard.down('Shift');
  await pg.mouse.down(); await pg.mouse.move(c.x + dx, c.y + dy, { steps: 5 }); await sleep(120); if (name) await shot(name); if (esc) await pg.keyboard.press('Escape');
  await pg.mouse.up(); if (shift) await pg.keyboard.up('Shift'); await sleep(150);
};
const chord = async (mod, key) => { await pg.keyboard.down(mod); await pg.keyboard.press(key); await pg.keyboard.up(mod); await sleep(150); };
const click = (sel, text) => pg.evaluate((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => !t || x.textContent.includes(t)); if (!e) throw new Error('no ' + s + ' ' + (t || '')); e.click(); }, sel, text).then(() => sleep(200));
const press = async (...keys) => { for (const k of keys) { await pg.keyboard.press(k); await sleep(60); } await sleep(120); };
const type = async (face, v) => { const h = await pg.$(`.dz-face[data-face=${face}] input:not([type=range])`); await h.click(); await h.evaluate((e) => e.select()); await h.type(String(v)); await pg.keyboard.press('Enter'); await pg.evaluate(() => document.activeElement?.blur()); await sleep(200); };

try {
  await pg.evaluate(() => app.editor.clearSelection()); await sleep(300);
  await test('Level settings opens the mode, and opening it changes nothing', async () => {
    const before = await pg.evaluate(() => JSON.stringify(app.editor.store.getLevel()));
    await click('.dz-row button'); await sleep(1600); assert.equal((await state()).tool, 'deathzones');
    assert.equal(await pg.evaluate(() => JSON.stringify(app.editor.store.getLevel())), before);
    const c = await chips(); assert.ok(c.bottom.on && c.bottom.text.includes('−30')); assert.ok(['top', 'left', 'right', 'back', 'front'].every((k) => !c[k].on)); await shot('open');
  });
  await test('dragging the bottom is one undo step, and still the plain old setting', async () => {
    await drag('bottom', 0, -50, { name: 'drag' }); const a = await state(); assert.ok(a.killY > -30 && Number.isInteger(a.killY), 'at ' + a.killY); assert.equal(a.saved, undefined);
    await chord('Control', 'z'); assert.equal((await state()).killY, -30); await chord('Control', 'y'); assert.equal((await state()).killY, a.killY); assert.equal((await state()).tool, 'deathzones');
  });
  await test('Esc drops a drag and keeps the mode open; Shift is finer', async () => {
    const a = await state(); await drag('bottom', 0, 33, { esc: true }); assert.deepEqual(await state(), a);
    await drag('bottom', 0, 33, { shift: true }); const b = await state(); assert.ok(b.killY < a.killY); assert.ok(Math.abs(b.killY * 10 - Math.round(b.killY * 10)) < 1e-6);
  });
  await test('keyboard only: pick, switch on, move', async () => {
    await press('2', 'Enter'); assert.equal((await state()).faces.top.on, true); await type('top', 50); assert.equal((await state()).faces.top.at, 50);
    await press('ArrowUp', 'ArrowUp', 'ArrowDown'); assert.equal((await state()).faces.top.at, 51); await chord('Shift', 'ArrowUp'); assert.equal((await state()).faces.top.at, 61);
    for (const k of ['3', '4', '5', '6']) await press(k, 'Enter'); const c = await chips(); assert.ok(Object.values(c).every((x) => x.on)); await sleep(500); await shot('six');
  });
  await test('every side drags along its own axis', async () => {
    const all = async () => JSON.stringify((await state()).faces); for (const id of ['left', 'right', 'back', 'front']) { const a = await all(); await drag(id, 35, 0); assert.notEqual(await all(), a, id); }
  });
  await test('a face that follows the pieces moves when one is built past it', async () => {
    await click('.dz-face[data-face=top] button', 'Follows pieces'); const a = await state(); assert.equal(a.faces.top.mode, 'auto'); assert.ok(a.faces.top.gap > 0); await sleep(500); const was = (await chips()).top.text;
    await pg.evaluate(() => app.editor.addParts([{ id: 'sky1', type: 'brick', pos: [0, 40, 0], yaw: 0, rot: 0, scale: [1, 1, 1], props: {} }], 'Brick')); await sleep(500);
    assert.notEqual((await chips()).top.text, was); assert.deepEqual((await state()).faces.top, a.faces.top); await chord('Control', 'z'); await sleep(400); assert.equal((await chips()).top.text, was);
  });
  await test('the panel warns when the Start is inside a zone', async () => {
    await type('bottom', 20); await sleep(400); assert.ok(await pg.evaluate(() => /Start is inside/.test(document.querySelector('.dz-warn')?.textContent || ''))); await shot('warn');
    await chord('Control', 'z'); await sleep(400); assert.ok(await pg.evaluate(() => ![...document.querySelectorAll('.dz-warn')].some((e) => /Start is inside/.test(e.textContent))));
  });
  await test('long falls switch', async () => { await pg.evaluate(() => [...document.querySelectorAll('.tb-row')].find((e) => /Falling kills/.test(e.textContent)).querySelector('.tb-toggle').click()); await sleep(200); assert.equal((await state()).fall.on, true); });
  await test('dragging works looking straight down the axis', async () => {
    await pg.evaluate(() => { const c = app.editor.cam; c.goalPitch = 1.5; }); let seen = ''; for (let i = 0; i < 30; i++) { await sleep(300); const now = JSON.stringify((await chips()).bottom); if (now === seen) break; seen = now; } const a = await state(); await drag('bottom', 0, -20); assert.notEqual((await state()).killY, a.killY); assert.ok(Math.abs((await state()).killY - a.killY) < 40);
  });
  await test('Esc leaves, puts the view back and clears the walls', async () => {
    await press('Escape'); await sleep(1200); assert.equal((await state()).tool, 'select'); assert.equal(await pg.evaluate(() => document.querySelectorAll('.dz-chip').length), 0);
    assert.equal(await pg.evaluate(() => { let c = 0; app.editor.scene3d.overlay.traverse((o) => { if (o.material?.uniforms?.uAxis) c++; }); return c; }), 0); await shot('left');
  });
  await test('played from the editor, a side wall kills and the hero comes back', async () => {
    await pg.evaluate(() => app.editor.setSettings({ deathZones: { faces: { right: { on: true, at: 30 } } }, killY: -30 }, 'x')); await pg.evaluate(() => app.editor.play());
    await pg.waitForFunction(() => app.world?.player && app.world.player.grounded, { timeout: 40000 });
    await pg.evaluate(() => { const p = app.world.player; p.pos.set(31, 8, 0); p.vel.set(0, 0, 0); p.grounded = false; });
    await pg.waitForFunction(() => app.world.player.dead && app.world.player.deadT > 0.3, { timeout: 15000 }); await shot('dying');
    const at = await pg.evaluate(() => ({ why: app.world.player.deathReason, face: app.world.player.fallCause })); assert.deepEqual(at, { why: 'fall', face: 'right' });
    await pg.waitForFunction(() => !app.world.player.dead && app.world.player.pos.x < 20, { timeout: 25000 });
  });
} catch (e) { offenders.push('STOPPED ' + String(e.message).slice(0, 200)); await shot('stopped'); }
if (errors.length) offenders.push(...errors);
await close();
finish({ name: 'death_zones_browser', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
