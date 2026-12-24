// The Inside section of the piece panel in the real editor (src/editor/insideSection.js): picking, dragging from the palette, a piece's own
// settings, pieces inside pieces, several pieces at once, old settings, undo, the badge. Starts its own Vite server. Play: inside.test.mjs.
// Run: node dev/qa/successor/insideEditor.test.mjs [--shots DIR]
import { createServer } from 'vite';
import { createRequire } from 'module';
import path from 'path';
import { ROOT, opt } from '../lib.mjs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch (e) { pw = require(path.join(process.env.PLAYWRIGHT_DIR || '/opt/node22/lib/node_modules', 'playwright')); }
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/?notitle`, shots = opt('shots', null);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fail = 0, pass = 0; const ok = (c, m) => { console.log(c ? '  PASS' : '  FAIL', m); if (c) pass++; else fail++; }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a)));
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); p.setDefaultTimeout(30000);
p.on('pageerror', (e) => ok(false, 'page error: ' + e.message.slice(0, 300))); p.on('console', (m) => { if (/PropsPanel.*failed/.test(m.text())) ok(false, m.text()); });
const shot = async (name) => { if (!shots) return; await p.evaluate(() => { const l = app._loop; l?.(performance.now()); }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(shots, name + '.png') }); };
try {
  await p.goto(url); await p.waitForFunction(() => window.app?.editor, null, { timeout: 60000 }); await p.keyboard.press('Escape');
  await p.evaluate(async () => {
    const ed = app.editor, P = (id, type, pos, x = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...x });
    await ed.registry.ensurePacks?.(['meadow']).catch?.(() => {});
    app.store.load({ version: 1, name: 'Inside', parts: [P('g', 'terrain_block', [0, -1, 0], { scale: [8, 1, 8] }), P('s', 'start', [0, 0, 6]), P('t', 'land_tree', [-4, 0, 0], { scale: [1.5, 1.5, 1.5] }), P('c', 'wooden_crate', [-1, 0, 0]), P('d', 'wooden_crate', [1, 0, 0]), P('b', 'item_box', [3, 2, 0]), P('m', 'mystery_box', [5, 2, 0]), P('w', 'enemy_walker', [0, 0, 3]), P('r', 'rock', [5, 0, 4])], settings: {}, ext: {} });
    ed.setSelection(['t']); ed.frameLevel();
  });
  const pick = async (...ids) => { await p.evaluate((ids) => { app.editor.setTool('select'); app.editor.setSelection(ids); app.editor.ui.renderPanel(); }, ids); }, inside = (id) => p.evaluate((id) => app.store.get(id).props?.$inside ?? null, id);
  const add = async (within, text) => { await p.click(`${within} [data-slot=add]`); await p.waitForSelector('.tb-in-pick'); await p.fill('.tb-in-find', text); await p.keyboard.press('Enter'); await p.waitForSelector('.tb-in-pick', { state: 'detached' }); await p.waitForTimeout(120); };
  const TOP = '[data-inside-path=""]';
  await pick('t'); ok(await p.locator('[data-sec=inside]').count() === 1, 'a tree has an Inside section'); await shot('1-empty');
  await p.click(TOP + ' [data-slot=add]'); await p.waitForSelector('.tb-in-pick'); const ids = await p.$$eval('.tb-in-grid button', (l) => l.map((x) => x.dataset.piece)); ok(ids.length > 20 && ids.includes('coin') && ids.includes('enemy_walker') && !ids.includes('terrain_block') && !ids.includes('land_tree'), `the list holds what fits (${ids.length})`); await p.waitForTimeout(shots ? 5000 : 0); await shot('2-picker'); await p.keyboard.press('Escape'); await p.waitForSelector('.tb-in-pick', { state: 'detached' }); eq(await inside('t'), null, 'closing the list changes nothing');
  await add(TOP, 'heart'); eq(await inside('t'), { items: [{ piece: 'heart' }] }, 'a heart in the tree');
  await p.click('[data-item="0"] [aria-label="Take it out"]'); eq(await inside('t'), null, 'taken out again, nothing is left of the setting');
  await add(TOP, 'wooden crate'); await add('[data-inside-path="0"]', 'coin'); eq(await inside('t'), { items: [{ piece: 'wooden_crate', props: { $inside: { items: [{ piece: 'coin' }] } } }] }, 'a coin in a crate in the tree');
  ok(await p.locator('[data-item="0.0"]').count() === 1, 'the coin\'s own settings are open'); await shot('3-nested');
  await p.evaluate(() => app.editor.undo()); await p.waitForTimeout(150); eq(await inside('t'), { items: [{ piece: 'wooden_crate' }] }, 'undo takes the coin out');
  const n = p.locator('[data-item="0"] input').first(); await n.fill('3'); await n.press('Enter'); await p.waitForTimeout(150); eq((await inside('t')).items[0].count, 3, 'three of them');
  // dragging a palette piece over the 3D view into the slot
  await pick('c'); const tile = await p.locator('.tb-tile:not(.locked)').first(), id = await tile.getAttribute('data-id');
  const drag = async (sel) => { await p.locator(TOP + ' [data-slot=add]').scrollIntoViewIfNeeded(); const a = await p.locator(sel).first().boundingBox(), z = await p.locator(TOP + ' [data-slot=add]').boundingBox(), v = { x: 360, y: 80, width: 780, height: 700 }; await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(v.x + v.width / 2, v.y + v.height / 2, { steps: 5 }); await p.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 5 }); const over = await p.locator(TOP + ' .over').count(); await shot('4-drag'); await p.mouse.up(); await p.waitForTimeout(200); return over; };
  const parts = await p.evaluate(() => app.store.parts.length);
  await drag(`.tb-tile[data-id="${id}"]`); eq([await inside('c'), await p.evaluate(() => app.store.parts.length)], [null, parts], `${id} does not fit, and nothing is placed`); eq(await p.evaluate(() => [...app.editor.selection]), ['c'], 'the crate is still selected');
  await p.evaluate(() => { const u = app.editor.ui; u.setCat ? u.setCat('items') : (u.cat = 'items', u.refreshPalette()); }); await p.waitForSelector('.tb-tile[data-id=heart], .tb-tile[data-id=coin]');
  const it = await p.locator('.tb-tile[data-id=coin]').count() ? 'coin' : 'heart'; ok(await drag(`.tb-tile[data-id=${it}]`) === 1, 'the slot shows it is under the pointer'); eq(await inside('c'), { items: [{ piece: it }] }, 'dragged into the crate'); eq(await p.evaluate(() => [app.store.parts.length, app.editor.tool]), [parts, 'select'], 'and not placed in the level');
  // several at once
  await pick('c', 'd'); ok(await p.locator('[data-sec=inside]').innerText().then((t) => /different things/i.test(t)), 'two crates with different things'); await add(TOP, 'key'); eq([(await inside('c')).items.length, (await inside('d')).items.length], [2, 1], 'the key goes into both');
  await pick('d'); await p.click('[data-sec=inside] select >> nth=-1'); await p.selectOption('[data-sec=inside] .tb-row select >> nth=0', { label: 'A signal turns on' }); await p.waitForTimeout(150); eq(await inside('d'), { items: [{ piece: 'key' }], when: 'signal', channel: 'A' }, 'waits for a signal'); await shot('5-signal');
  // old settings show, and stay as they were until changed
  await pick('b'); eq(await inside('b'), null, 'the Surprise Box is untouched'); ok(await p.locator(TOP + ' b').innerText() === '×5', 'and shows its five coins'); await p.click(TOP + ' [data-slot="0"]'); await p.click('[data-item="0"] [aria-label="Take it out"]'); eq(await inside('b'), { items: [] }, 'emptied, it stays empty');
  await add(TOP, 'clothes'); await p.waitForTimeout(300); await p.locator('[data-item="0"] .we-tile').nth(1).click(); await p.waitForTimeout(200); const cl = (await inside('b')).items[0]; ok(cl.piece === 'clothes_item' && /^\w+:\w+/.test(cl.props?.gives), 'clothes inside, chosen from the pictures: ' + cl.props?.gives); await shot('6-clothes');
  await pick('m'); await shot('7-mystery'); await pick('w'); await add(TOP, 'key'); await shot('8-enemy'); eq((await inside('w')).items, [{ piece: 'key' }], 'an enemy with a key');
  await pick('g'); ok(await p.locator('[data-sec=inside]').count() === 0, 'terrain has no such section');
  await pick('r'); ok(await p.locator('[data-sec=inside]').count() === 1, 'a rock has one');
  // a loot table: grown out of the slots, chances, nothing, a name to share it, undo in one step, and back
  const does = (d) => p.click(`[data-sec=inside] [data-does=${d}]`).then(() => p.waitForTimeout(200)), T = async (id) => (await inside(id)).table, ext = () => p.evaluate(() => app.store.level.ext?.tables ?? null), slotAdd = async (l, text) => { await p.click(`[data-slot=add-${l}]`); await p.waitForSelector('.tb-in-pick'); await p.fill('.tb-in-find', text); await p.keyboard.press('Enter'); await p.waitForSelector('.tb-in-pick', { state: 'detached' }); await p.waitForTimeout(150); };
  await add(TOP, 'heart'); await does('table'); eq((await T('r')).entries, [{ piece: 'heart', n: [1, 1], w: 100 }], 'one heart is a table with one sure slot');
  await p.click('[data-slot=e0]'); const ch = p.locator('[data-item=e0] input:not([type=range])').first(); await ch.fill('30'); await ch.press('Enter'); await p.waitForTimeout(200); eq((await T('r')).entries.map((e) => [e.piece || e.give, e.w]), [['heart', 30], ['nothing', 70]], 'thirty percent leaves nothing seventy');
  await slotAdd('e', 'key'); eq((await T('r')).entries.map((e) => e.w), [30, 60, 10], 'a new one takes its chance from nothing'); await slotAdd('g', 'coin'); await p.click('[data-slot=g0]'); const to = p.locator('[data-item=g0] [aria-label="How many to"]'); await to.fill('4'); await to.press('Enter'); await p.waitForTimeout(200); eq((await T('r')).guaranteed, [{ piece: 'coin', n: [1, 4], w: 1 }], 'always one to four coins'); await shot('10-table');
  await does('roll'); ok(/Coin \d{3}/.test(await p.locator('.tb-in-got').innerText()), 'Roll 100 says what came');
  const own = await T('r'), nm = p.locator('[placeholder="Name it to share it"]'); await nm.fill('Rock stuff'); await nm.press('Enter'); await p.waitForTimeout(300); eq([await T('r'), (await ext()).rock_stuff.label], ['rock_stuff', 'Rock stuff'], 'a name puts it with the shared ones');
  await p.evaluate(() => app.editor.undo()); await p.waitForTimeout(200); eq([await T('r'), (await ext())?.rock_stuff ?? null], [own, null], 'one undo takes that back'); await p.evaluate(() => app.editor.redo()); await p.waitForTimeout(200); eq(await T('r'), 'rock_stuff', 'and redo');
  await does('copy'); ok(typeof await T('r') === 'object', 'its own copy'); await does('plain'); eq((await inside('r')).items.map((i) => i.piece), ['coin', 'heart', 'key'], 'back to plain slots'); await p.evaluate(() => { app.store.patchParts([{ id: 'r', patch: { props: { $inside: undefined } } }]); delete app.store.get('r').props.$inside; });
  await p.evaluate(() => { const s = app.store.get('s'); app.store.patchParts([{ id: 's', patch: { props: { ...s.props, who: 'lass' } } }]); }); await pick('t'); ok(await p.locator('[data-sec=inside]').innerText().then((t) => /Lass gets into the leaves/.test(t) && !/\bLad\b/.test(t)), 'with Lass chosen, it says Lass');
  eq(await p.evaluate(() => { let n = 0; app.editor.scene3d.partsGroup.traverse((o) => { if (o.name === 'inside-badge') n++; }); return n; }), 5, 'a badge over each piece that holds something');
  await p.evaluate(() => { app.editor.clearSelection(); app.editor.frameLevel(); }); await p.waitForTimeout(shots ? 2500 : 0); await shot('9-badges');
  await p.evaluate(() => { app.editor.play(); }); await p.waitForFunction(() => app.world?.ctx?.inside?.list?.length === 5, null, { timeout: 60000 }); ok(await p.evaluate(() => { let n = 0; (app.world.root || app.scene).traverse((o) => { if (o.name === 'inside-badge' && o.visible) { let v = true; for (let q = o; q; q = q.parent) v &&= q.visible; n += v; } }); return n; }) === 0, 'no badges while playing');
} catch (e) { ok(false, e.message.slice(0, 600)); if (shots) await p.screenshot({ path: path.join(shots, 'fail.png') }); }
await b.close(); await server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
