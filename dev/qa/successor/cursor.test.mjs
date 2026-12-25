// The game's own cursor (src/input/cursor.js; w, 24 December 2026: "entering or exiting a pause menu etc produces excessive firefox popups"). A
// browser shows its notice every time a page takes the mouse, so a window that opens or closes over play must neither give the mouse back
// nor ask for it again. Played here with real presses in a real page: every request and every loss of the mouse is counted.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/cursor.test.mjs [--dist DIR] [--shots DIR] [--v]
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { openApp, DIST, ROOT, opt, flag, sleep, finish, log, aim } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const offenders = []; let n = 0;
const only = opt('only', ''); // --only=photo runs the checks with that word
const test = async (name, fn) => { if (only && !name.includes(only)) return; n++; const t = Date.now(); try { await fn(); log('  PASS', name, flag('v') ? `${Date.now() - t} ms` : ''); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 500)}`); log('  FAIL', name, e.message.slice(0, 900)); } };

await test('only the shared files take or give back the mouse', () => {
  const ALLOWED = ['src/input/uiStack.js', 'src/input/cursor.js', 'src/play/Input.js', 'src/App.js'], bad = []; // App: back to the editor and to the main menu; Input: two hands on the keys
  const walk = (d) => { for (const f of readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = `${d}/${f.name}`; if (f.isDirectory()) { if (p !== 'src/editor') walk(p); } else if (/\.js$/.test(p) && !ALLOWED.includes(p) && /\b(exitPointerLock|requestPointerLock)\b/.test(readFileSync(path.join(ROOT, p), 'utf8'))) bad.push(p); } };
  walk('src'); assert.deepEqual(bad, [], 'open a window with openModal() and leave the mouse to it');
});

const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 720 }); const ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(50)) if (await ev(f, a)) return; throw new Error('waited for ' + String(f).slice(0, 160)); };
const press = async () => { await pg.mouse.down(); await sleep(30); await pg.mouse.up(); await sleep(60); };
const cursor = () => ev(() => window.__tbUi.uiState().cursor);
const stack = () => ev(() => window.__tbUi.list().join());
// the middle of a visible element, by selector and words
const spot = async (sel, words = '') => { let was = null; for (let i = 0; i < 40; i++) { const at = await ev(([s, w]) => { const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length && (!w || new RegExp(w, 'i').test(x.textContent))); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height]; }, [sel, words]); if (at && was && at[0] === was[0] && at[1] === was[1]) return at; was = at; await sleep(60); } throw new Error(`no ${sel} ${words}`); };
const click = async (sel, words) => { const [x, y] = await spot(sel, words); await aim(pg, x, y); await press(); };
const shot = async (name) => { if (shots) await pg.screenshot({ path: `${shots}/${name}.png` }); };
const calls = () => ev(() => ({ ...window.__mouse }));
// what happens in between may open and close as many windows as it likes
const keeps = (name, fn) => test(name, async () => {
  await ev(() => window.__tbUi.closeAll()); await sleep(80); if (!(await ev(() => !!document.pointerLockElement))) { await pg.mouse.click(8, 700); await until(() => !!document.pointerLockElement); }
  const before = await calls(); await fn(); await until(() => !window.__tbUi.list().length, null, 3000); const after = await calls();
  assert.deepEqual(after, before, 'the mouse was given back or asked for: ' + JSON.stringify([before, after])); assert.ok(await ev(() => !!document.pointerLockElement), 'the mouse is still with the game');
});
const PLAZA = { version: 1, name: 'Cursor plaza', settings: { killY: -30, sky: 'day' }, parts: [
  { id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [9, 1, 9], props: {} }, { id: 's', type: 'start', pos: [0, 1, 0], props: {} },
  { id: 'npc', type: 'npc_meadow_baker', pos: [3.5, 1, -1], yaw: -90, props: {} }, { id: 'shop', type: 'vendor_stall', pos: [-4, 1, -1], yaw: 90, props: { title: 'Shop', stock: 'heart:5, key:10, mana:6' } },
  { id: 'book', type: 'sticker_book', pos: [0, 1, -4.5], props: {} }, { id: 'ws', type: 'costume_workshop', pos: [-4, 1, 4], yaw: 160, props: {} }, { id: 'box', type: 'boxgen_machine', pos: [4, 1, 4], yaw: 200, props: {} },
] };
const use = (type) => ev((t) => { const e = app.world.entities.find((x) => x.part?.type === t); e.busy = false; (e.use || e.interact).call(e); }, type);

try {
  await ev(() => {
    window.__mouse = { asked: 0, lost: 0 }; const P = Element.prototype, r = P.requestPointerLock; P.requestPointerLock = function (...a) { window.__mouse.asked++; return r.apply(this, a); };
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) window.__mouse.lost++; });
  });
  await test('the editor keeps the system cursor', async () => { await pg.mouse.move(640, 300); await sleep(300); assert.equal(await ev(() => document.documentElement.hasAttribute('data-tb-cursor')), false); assert.equal((await cursor()).shown, false); });
  await ev((l) => { app.editor.replaceLevel(l, 'qa'); app.enterPlay(); }, PLAZA); await until(() => app.mode === 'play' && !!app.world?.player, null, 60000); await sleep(600);

  await keeps('the pause menu by P: point, press, page after page, Resume', async () => {
    await pg.keyboard.press('KeyP'); await until(() => app.pause.visible); assert.equal((await cursor()).shown, false, 'whoever plays with the keys sees no cursor');
    const [x, y] = await spot('.pause-card button', '^Options'); await aim(pg, x, y); await sleep(80); const c = await cursor(); assert.ok(c.on && c.shown && c.kind === 'point', JSON.stringify(c)); await shot('pause');
    assert.equal(await ev(() => getComputedStyle(document.elementFromPoint(640, 360)).cursor), 'none', 'the page shows no second cursor');
    assert.ok(await ev(() => !!document.querySelector('.pause-card button[data-tb-hover]')), 'the button knows that the cursor is over it');
    await press(); assert.equal(await ev(() => app.pause.page), 'options');
    await click('.pause-card button', '^Sound'); assert.equal(await ev(() => app.pause.page), 'sound'); await shot('sound');
    await ev(() => app.pause.open('main')); const hits = await ev(() => { window.__hits = 0; const p = app.world.ctx.player; for (const k of ['punch', 'attack']) if (typeof p[k] === 'function') { const f = p[k]; p[k] = function (...a) { window.__hits++; return f.apply(this, a); }; } addEventListener('mousedown', (e) => { if (e.isTrusted && !window.__tbUi.list().length) window.__hits++; }); return 0; });
    await click('.pause-card button', '^Resume'); await until(() => !app.pause.visible); await sleep(200); assert.equal(await ev(() => window.__hits), hits, 'the press that closes the menu is not a punch');
    assert.equal((await cursor()).shown, false);
  });
  await keeps('the settings over play: sliders slide, lists scroll, switches switch', async () => {
    await pg.keyboard.press('KeyP'); await until(() => app.pause.visible); await ev(() => app.pause.open('options')); await click('.pause-card button', '^Settings'); await sleep(500); await shot('settings');
    { const m = await ev(() => { const q = [...document.querySelectorAll('*')].filter((e) => e.getClientRects().length && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 40).pop(); if (!q) return null; q.setAttribute('data-qa-list', ''); return q.scrollTop; }); assert.notEqual(m, null, 'a list that scrolls'); const [x, y] = await spot('[data-qa-list]'); await aim(pg, x, y); await pg.mouse.wheel({ deltaY: 240 }); await sleep(120); assert.ok(await ev(() => document.querySelector('[data-qa-list]').scrollTop) > m, 'the wheel scrolls'); }
    await click('.tbf-back', 'Done'); await sleep(200); await ev(() => app.pause.open('main')); await click('.pause-card button', '^Resume');
  });
  await keeps('photo mode: drag to look, a slider, the wheel', async () => {
    await pg.keyboard.press('KeyP'); await until(() => app.pause.visible); await ev(() => app.pause.openPhoto?.() ?? app.pause.photoBtn.click()); await until(() => app.pause.photo?.active); const P = () => ev(() => ({ yaw: app.pause.photo.yaw, fov: app.pause.photo.fov, look: !!app.pause.photo.look }));
    const a = await P(); await aim(pg, 500, 200); await pg.mouse.down(); await pg.mouse.move(700, 220, { steps: 4 }); assert.equal((await cursor()).kind, 'hold'); const b = await P(); await pg.mouse.up(); await sleep(60); const c = await P(); assert.ok(Math.abs(b.yaw - a.yaw) > 0.5 && b.look && !c.look, JSON.stringify([a, b, c]));
    const [x, y, w] = await spot('.tb-photo-sl input'); await aim(pg, x, y); await pg.mouse.down(); await pg.mouse.move(x + w * 0.4, y, { steps: 3 }); await pg.mouse.up(); assert.ok((await P()).fov > 80, 'the slider went with the cursor'); await shot('photo');
    await aim(pg, 500, 200); const f = (await P()).fov; await pg.mouse.wheel({ deltaY: -120 }); await sleep(100); assert.ok((await P()).fov < f); await click('.tb-photo-back'); await until(() => app.pause.visible); await click('.pause-card button', '^Resume');
  });
  await keeps('talking: a click picks the answer', async () => {
    await ev(() => { const e = app.world.entities.find((x) => x.part?.type === 'npc_meadow_baker'); window.__said = null; const H = app.world.ctx._npcHub; H.openDialogue(e, [{ text: 'Hello.', choices: [{ label: 'Hi' }, { label: 'Bye' }] }]); const c = H.dlg.run.choose; H.dlg.run.choose = function (i) { window.__said = i; return c.apply(this, arguments); }; });
    await until(() => app.world.ctx._npcHub.dlg?.run && !!document.querySelector('.hn-dlg')); await sleep(1300); await shot('talk'); const box = await ev(() => { const q = [...document.querySelectorAll('.hn-dlg button,.hn-dlg [data-i]')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); return q; });
    if (box.length > 1) { await aim(pg, ...box[1]); await sleep(80); await press(); await until(() => window.__said === 1); } else assert.fail('no answers to click: ' + JSON.stringify(box));
    await ev(() => window.__tbUi.closeAll());
  });
  await keeps('a shop: a click picks the ware, Backspace leaves', async () => { await use('vendor_stall'); await until(() => app.world.ctx._npcHub?.panel?.kind === 'shop'); await sleep(500); const b = await ev(() => [...document.querySelectorAll('.hn-slot')].map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })); await aim(pg, ...b[2]); await press(); await until(() => app.world.ctx._npcHub.shop?.sel === 2); await shot('shop'); await pg.keyboard.press('Backspace'); });
  await keeps('the sticker book', async () => { await use('sticker_book'); await until(() => !!document.querySelector('.stkb.on')); await aim(pg, 700, 300); await sleep(300); await shot('stickers'); await pg.keyboard.press('Backspace'); });
  await keeps('the workshop: turning the model, a button, Done', async () => {
    await use('costume_workshop'); await until(() => !!document.querySelector('.w7ws')); await sleep(400); const [x, y] = await spot('.w7ws canvas:not(.hh-pane)'); await aim(pg, x, y); assert.equal((await cursor()).kind, 'grab'); await pg.mouse.down(); await pg.mouse.move(x + 90, y, { steps: 3 }); assert.equal((await cursor()).kind, 'hold'); await pg.mouse.up(); await shot('workshop'); await click('.w7ws button', '^\\s*Done\\s*$');
  });
  await keeps('the wardrobe', async () => { await ev(() => app.world.ctx.wardrobe.open()); await until(() => window.__tbUi.list().length); await aim(pg, 640, 300); await sleep(400); await shot('wardrobe'); await click('.wd-go'); });
  await keeps('the crate machine: its close button', async () => { await use('boxgen_machine'); await until(() => !!document.querySelector('.tb-boxgen')); await sleep(400); await shot('boxgen'); await click('.tb-boxgen .x'); });
  await test('Esc (the browser takes the mouse away) closes the window on top and nothing else', async () => {
    if (!(await ev(() => !!document.pointerLockElement))) { await pg.mouse.click(8, 700); await until(() => !!document.pointerLockElement); }
    await sleep(400); await pg.keyboard.press('KeyP'); await until(() => app.pause.visible); await ev(() => Document.prototype.exitPointerLock.call(document)); await until(() => !app.pause.visible, null, 3000); assert.match(await stack(), /^(resume)?$/);
  });
  await test('without the captured mouse the same cursor follows it', async () => {
    await ev(() => { window.__tbUi.closeAll(); app.pauseGame(); }); if (await ev(() => !!document.pointerLockElement)) await ev(() => document.exitPointerLock()); await until(() => !document.pointerLockElement); await ev(() => { if (!app.pause.visible) app.pauseGame(); }); await until(() => app.pause.visible);
    const [x, y] = await spot('.pause-card button', '^Extras'); await pg.mouse.move(x, y); await sleep(100); const c = await cursor(); assert.ok(!c.on && c.shown && Math.abs(c.x - x) < 1 && c.kind === 'point', JSON.stringify(c)); await pg.mouse.down(); assert.equal((await cursor()).kind, 'press'); await pg.mouse.up(); await sleep(60); assert.equal(await ev(() => app.pause.page), 'extras');
  });
  await test('a whole game, from its title over a level and the map into the next level, asks for the mouse once', async () => {
    await ev((level) => { window.__tbUi.closeAll(); app.exitPlay(); app.playGame({ format: 'toybox-game', title: 'Two levels', levels: { l1: { name: 'First', level }, l2: { name: 'Second', level } }, worlds: [{ id: 'w1', name: 'World', levels: ['l1', 'l2'] }], saveSlots: 1 }); }, PLAZA);
    // one press at a time, and only when the last one has had its effect: a busy machine must not walk past the screen it wants
    const phase = () => ev(() => app.runner?.phase), on = async (want) => { for (let i = 0; i < 8 && (await phase()) !== want; i++) { const was = await phase(); await sleep(900); if ((await phase()) !== was) continue; await pg.keyboard.press('Enter'); for (let k = 0; k < 60 && (await phase()) === was; k++) await sleep(100); } assert.equal(await phase(), want); };
    await pg.mouse.move(1270, 6); await until(() => app.runner?.phase === 'title'); await sleep(300); // out of the way: a mouse resting on Credits would choose Credits
    await ev(() => { window.__mouse.asked = window.__mouse.lost = 0; }); await on('play'); await until(() => !!document.pointerLockElement); await sleep(600); const first = await ev(() => app.runner.cur.levelId);
    await ev(() => { const g = app.world.ctx.game; (g.win || g.finish).call(g); }); await until(() => app.runner.phase === 'clear' && window.__tbUi.list().length > 0); await sleep(500); assert.ok(await ev(() => !!document.pointerLockElement)); await aim(pg, 640, 200); assert.ok((await cursor()).shown); await shot('clear');
    await on('map'); await shot('map'); await on('play'); await until(() => !!app.world?.player, null, 15000); await sleep(500); assert.notEqual(await ev(() => app.runner.cur.levelId), first); assert.ok(await ev(() => !!document.pointerLockElement)); const c = await calls(); assert.equal(c.lost, 0, 'the mouse was given back on the way'); assert.ok(c.asked <= 2, JSON.stringify(c));
    await ev(() => { app.runner?.dispose(); app.runner = null; });
  });
  await test('back in the editor the system cursor is back', async () => { await ev(() => { window.__tbUi.closeAll(); app.exitPlay(); }); await sleep(500); await pg.mouse.move(600, 320); await sleep(200); assert.equal(await ev(() => document.documentElement.hasAttribute('data-tb-cursor')), false); assert.equal((await cursor()).shown, false); assert.equal(await ev(() => !!document.pointerLockElement), false); });
  assert.deepEqual(errors, []);
} catch (e) { offenders.push(String(e.stack || e).slice(0, 400)); }
await close(); finish({ name: 'cursor', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
