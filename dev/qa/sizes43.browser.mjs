// Piece settings in the real editor: Existence, Camera and creature sizes. Needs a build and Playwright.
// npx vite build --outDir /tmp/qa/dist --emptyOutDir && node dev/qa/sizes43.browser.mjs [--out /tmp/shots]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, DIST, opt, log } from './lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = opt('out', ''), { srv, url } = serve(DIST);
const b = await chromium.launch({ args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: out ? 2 : 1 });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const show = (id) => pg.evaluate((x) => app.editor.ui.propsScroll.querySelector(`[data-sec="${x}"]`).scrollIntoView({ block: 'center' }), id);
const shot = async (n) => { if (out) { await pg.waitForTimeout(500); await pg.screenshot({ path: `${out}/${n}.png` }); } };
const P = (id, type, pos, k = 1, props = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [k, k, k], props });
try {
  await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app?.editor, null, { timeout: 90000 }); await pg.waitForTimeout(800);
  await pg.keyboard.press('Escape');
  await pg.evaluate((parts) => { const ed = app.editor; ed.store.load({ version: 1, name: 'Sizes', settings: { killY: -30 }, parts }); ed.ui.setTab?.('part'); }, [
    { ...P('g', 'ground_slab', [0, -1, 0]), scale: [6, 1, 6] }, P('st', 'start', [0, 0, 9]), P('w', 'enemy_walker', [-4, 0, 0]), P('odd', 'enemy_walker', [0, 0, 0], 1.37), P('f', 'enemy_charger', [4, 0, 0]),
    P('t', 'tree', [8, 0, -5]), P('sec', 'ground_slab', [-8, 0, -6], 0.5, { $camSolid: true })]);
  await pg.waitForTimeout(500);
  const sel = (...ids) => pg.evaluate((x) => { app.editor.setTool('select'); app.editor.setSelection(x); }, ids).then(() => pg.waitForTimeout(250));
  const get = (id) => pg.evaluate((x) => structuredClone(app.editor.store.get(x)), id);
  const head = () => pg.evaluate(() => app.editor.ui.propsScroll.querySelector('.tb-ph h3').textContent);
  const text = () => pg.evaluate(() => app.editor.ui.propsScroll.innerText);
  const press = (id) => pg.evaluate((x) => app.editor.ui.propsScroll.querySelector(`[data-size="${x}"]`).click(), id).then(() => pg.waitForTimeout(250));
  // open the two sections
  const open = (id) => pg.evaluate((x) => { const s = app.editor.ui.propsScroll.querySelector(`[data-sec="${x}"]`); if (!s.classList.contains('open')) s.querySelector('.tb-xsec-h').click(); }, id).then(() => pg.waitForTimeout(250));

  // one creature
  await sel('w'); assert.equal(await head(), 'Wobbler');
  for (const [s, name, k] of [['s', 'Tiny Wobbler', 0.6], ['l', 'Big Wobbler', 1.6], ['xl', 'Huge Wobbler', 2.4]]) { await press(s); assert.equal(await head(), name); const p = await get('w'); assert.equal(p.scale[0], k); assert.equal(p.props.$size, s); if (s === 'xl') await shot('size-huge'); }
  await pg.evaluate(() => app.editor.undo()); assert.equal((await get('w')).props.$size, 'l'); await pg.evaluate(() => { app.editor.undo(); app.editor.undo(); });
  assert.deepEqual([(await get('w')).scale[0], (await get('w')).props.$size], [1, undefined]); await pg.evaluate(() => { for (let i = 0; i < 3; i++) app.editor.redo(); }); assert.equal((await get('w')).props.$size, 'xl');
  // an odd size from an older level is shown, kept, and replaced only on request
  await sel('odd'); assert.equal(await head(), 'Wobbler'); assert.match(await text(), /Custom size ×1\.37/); await shot('size-custom'); assert.equal((await get('odd')).scale[0], 1.37);
  // several at once, and a mixed selection keeps the slider pieces' own control
  await sel('odd', 'f', 't'); assert.match(await text(), /Grow all/); await press('l');
  assert.deepEqual([(await get('odd')).props.$size, (await get('f')).props.$size, (await get('t')).scale[0], (await get('t')).props.$size], ['l', 'l', 1, undefined]);
  // the resize handles step between the sizes
  await sel('f'); await pg.evaluate(() => app.editor.scaleSelectionBy(1.5)); let f = await get('f'); assert.deepEqual([f.scale[0], f.props.$size], [2.4, 'xl']);
  await pg.evaluate(() => app.editor.scaleSelectionBy(0.4)); f = await get('f'); assert.deepEqual([f.scale[0], f.props.$size], [1, undefined]);
  await sel('f', 't'); await pg.evaluate(() => app.editor.scaleSelectionBy(1.7)); f = await get('f'); assert.equal(f.props.$size, 'l'); assert.equal((await get('t')).scale[0], 1.7);
  // copying keeps the size: duplicate and eyedropper
  await sel('w'); await pg.evaluate(() => app.editor.duplicate()); assert(await pg.evaluate(() => app.editor.selectedParts().every((p) => p.props.$size === 'xl' && p.scale[0] === 2.4)));
  // choosing the size before placing
  await pg.evaluate(() => app.editor.pickType('enemy_walker')); await pg.waitForTimeout(250); await press('l'); assert.equal(await head(), 'Big Wobbler'); await shot('size-placing');
  assert.deepEqual(await pg.evaluate(() => { const p = app.editor.placePart(); return [p.scale[0], p.props.$size]; }), [1.6, 'l']); await press('m'); assert.equal(await pg.evaluate(() => '$size' in app.editor.placePart().props), false);
  await pg.evaluate(() => app.editor.setTool('select'));
  // scenery keeps its slider
  await sel('t'); assert.equal(await pg.evaluate(() => !!app.editor.ui.propsScroll.querySelector('button[data-size]')), false);

  // Existence
  await open('existence'); let tx = await text(); assert.match(tx, /Existence/); assert.match(tx, /Starts hidden/); assert.doesNotMatch(tx, /Visibility/); await show('existence'); await shot('existence');
  // Camera: one control for both old settings
  await sel('sec'); await open('camsecret'); const pick = () => pg.locator('[data-sec="camsecret"] select');
  assert.equal(await pick().count(), 1); tx = await text(); assert.doesNotMatch(tx, /Camera obstruction|see through\b.*\n.*toggle/); assert.match(await pick().evaluate((s) => s.selectedOptions[0].textContent), /Secret/); await show('camsecret'); await shot('camera-secret');
  const choose = async (label) => { await pick().selectOption({ label }); await pg.waitForTimeout(250); return (await get('sec')).props; };
  let p = await choose('Dark shape only'); assert.deepEqual([p.$camSolid, p.$look], [undefined, { obstruction: 'outline' }]);
  p = await choose('Solid: Lad is out of sight'); assert.equal(p.$look.obstruction, 'opaque');
  p = await choose('Dark shape, and a hole close up'); assert.equal(p.$look.obstruction, 'auto');
  p = await choose('Secret: camera never sees past it'); assert.deepEqual([p.$camSolid, p.$look.obstruction], [true, 'opaque']);
  p = await choose('As the level'); assert.deepEqual([p.$camSolid, p.$look], [undefined, undefined]);
  await pg.evaluate(() => app.editor.undo()); assert.equal((await get('sec')).props.$camSolid, true);
  await open('appearance'); assert.equal(await pg.evaluate(() => /Camera obstruction/.test(app.editor.ui.propsScroll.innerText)), false); await show('appearance'); await shot('camera-and-appearance');
  // the four sizes side by side in play
  if (out) {
    await pg.evaluate((parts) => { app.editor.store.load({ version: 1, name: 'Four', settings: { killY: -30 }, parts }); }, [{ ...P('g', 'ground_slab', [0, -1, 0]), scale: [6, 1, 6] }, P('st', 'start', [0, 0, -7]),
      ...[['s', -4, 0.6], [undefined, -2, 1], ['l', 1, 1.6], ['xl', 5, 2.4]].map(([s, x, k]) => P('w' + x, 'enemy_walker', [x, 0, 0], k, { ...(s ? { $size: s } : {}), $ai: { mode: 'sentry', aggro: 'never', arc: 0, period: 3 } }))]);
    await pg.getByRole('button', { name: 'Play', exact: true }).first().click(); await pg.waitForTimeout(6000); await shot('sizes-in-play');
  }
  assert.deepEqual(errors, []); log('sizes43.browser: ok');
} finally { await b.close(); srv.close(); }
