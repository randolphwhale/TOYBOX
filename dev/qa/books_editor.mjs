// The book editor (src/editor/books/): drives the real editor in Chromium against a running dev server.
//   TOYBOX_SKIP_MANIFEST=1 npx vite --port 5191 --strictPort      (in another terminal)
//   node dev/qa/books_editor.mjs [--url http://localhost:5191] [--shots /tmp/books/editor]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const URL0 = arg('url', 'http://localhost:5191'), SHOTS = arg('shots', '');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox', '--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
// no live reload: somebody saving a file elsewhere in the project must not restart the page halfway
await page.addInitScript(() => { window.WebSocket = class { addEventListener() {} removeEventListener() {} send() {} close() {} }; });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || /^\[(books|PropsPanel|Editor)/.test(m.text())) errors.push(m.text().slice(0, 400)); });
let passed = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + String(e.message).split('\n').slice(0, 12).join('\n       ')); if (SHOTS) await page.screenshot({ path: `${SHOTS}/fail-${failed}.png` }).catch(() => {}); } };
const T = 'home_f_base_bookcase', BURST = 1150;
// Queue behind the editor’s own 900 ms timer. On a busy renderer, a wait in the driver can end before the page runs that timer.
const waitForBurst = () => page.evaluate((ms) => new Promise((done) => setTimeout(done, ms)), BURST);
const wait = (ms) => page.waitForTimeout(ms), key = (k) => page.keyboard.press(k);

const boot = () => page.waitForFunction(() => !!window.app?.editor, null, { timeout: 120000 }).then(() => page.evaluate(async (T) => {
  app.renderer.setAnimationLoop(null); await app.editor.registry.ensureFor({ parts: [{ type: T }] });
  const ed = app.editor;
  window.Q = {
    ed, def: ed.def(T), level: (parts) => ed.store.load({ version: 1, name: 'Books', settings: { sky: 'day' }, parts: parts.map((p) => ({ type: T, pos: [0, 0, 0], ...p })) }),
    books: (id = 'a') => structuredClone(ed.store.get(id)?.props.$books), n: () => ed.history.undoStack.length, open: () => !!document.querySelector('.bke'),
  }; Q.def.books = 'shelf';
}, T));
const books = (id) => page.evaluate((id) => Q.books(id), id), titles = async () => ((await books()) || []).map((b) => b.title);
const steps = () => page.evaluate(() => Q.n()), isOpen = () => page.evaluate(() => Q.open());
const B = (id, title, more = {}) => ({ id, title, author: '', text: title ? 'Words about ' + title : '', spine: 'medium', color: '#2f66b3', page: 'old', signal: '', ...more });
// a fresh level with these books, the piece selected and its settings showing
const start = async (list, { kind = 'shelf', open = true, props = {} } = {}) => {
  await page.evaluate(({ list, kind, props }) => { Q.ed.ui.modal.close(); Q.def.books = kind; Q.level([{ id: 'a', props: { readable: true, ...(list ? { $books: list } : {}), ...props } }, { id: 'z', pos: [5, 0, 0], props: { readable: true } }]); Q.ed.history.clear(); Q.ed.setSelection(['a']); }, { list, kind, props });
  await wait(120); if (open) { await page.click('.tb-xsec[data-sec=books] .tb-act.primary'); await page.waitForSelector('.bke'); }
};
const ABC = [B('b1', 'Alpha'), B('b2', 'Beta'), B('b3', 'Gamma')];
const spine = (id) => page.locator(`.bke-spine[data-id="${id}"]`);
// one step was added, undo gives exactly the old books back and redo the new ones
const undoable = async (before, was, count = 1) => {
  const now = await books(); assert.equal(await steps(), before + count, 'undo steps');
  for (let i = 0; i < count; i++) await key('Control+z'); assert.deepEqual(await books(), was, 'undo'); assert.equal(await steps(), before);
  for (let i = 0; i < count; i++) await key('Control+y'); assert.deepEqual(await books(), now, 'redo'); return now;
};

await page.goto(URL0 + '/?notitle'); await boot();
console.log('book editor');

await test('settings section: summary, spines, message for several pieces, hidden when not readable', async () => {
  await start(ABC, { open: false });
  assert.match(await page.locator('.tb-xsec[data-sec=books]').innerText(), /3 books[\s\S]*Choose the books/); assert.equal(await page.locator('.bks-row .bke-spine').count(), 3);
  await page.evaluate(() => Q.ed.setSelection(['a', 'z'])); await wait(100);
  assert.match(await page.locator('.tb-xsec[data-sec=books]').innerText(), /2 pieces each keep their own books/); assert.equal(await page.locator('.tb-xsec[data-sec=books] .tb-act').count(), 0);
  await page.evaluate(() => { Q.ed.setSelection(['a']); Q.ed.editSelected(() => ({ props: { readable: false } }), 'x'); }); await wait(100);
  assert.equal(await page.locator('.tb-xsec[data-sec=books]').count(), 0);
});
await test('empty shelf: friendly start, add makes one step, undo returns to no books at all', async () => {
  await start(null); assert.match(await page.locator('.bke-empty').innerText(), /first book/); if (SHOTS) await page.screenshot({ path: SHOTS + '/t-empty.png' });
  await page.click('.bke-empty button'); assert.equal((await books()).length, 1); assert.equal(await page.evaluate(() => document.activeElement.className.includes('bke-in-title')), true);
  await key('Control+z'); assert.equal(await books(), undefined); assert.equal(await page.evaluate(() => '$books' in Q.ed.store.get('a').props), false); await key('Control+y'); assert.equal((await books()).length, 1);
});
await test('typing is one step per burst, never one per letter; undo and redo', async () => {
  await start(ABC); const was = await books(), n = await steps();
  await page.fill('.bke-in-title', ''); await page.locator('.bke-in-title').pressSequentially('The Red Key', { delay: 15 }); assert.equal(await steps(), n); await waitForBurst();
  const now = await undoable(n, was); assert.equal(now[0].title, 'The Red Key'); assert.equal(await page.inputValue('.bke-in-title'), 'The Red Key');
  await page.locator('.bke-text').focus(); await key('Control+End'); await page.keyboard.type(' one'); await page.locator('.bke-in-author').focus(); await page.keyboard.type('Me'); await waitForBurst(); assert.equal(await steps(), n + 3);
});
await test('nothing changed, no step (same choice, typed and taken back, just looking around)', async () => {
  await start(ABC); const n = await steps(); await page.click('.bke-th[data-v=medium]'); await page.click('.bke-pp[data-v=old]'); await spine('b2').click(); await page.locator('.bke-text').focus(); await page.keyboard.type('x'); await key('Backspace'); await waitForBurst(); await key('Escape'); assert.equal(await isOpen(), false); assert.equal(await steps(), n);
});
await test('thickness, colour, pages and channel: a step each', async () => {
  await start(ABC); const was = await books(), n = await steps();
  await page.click('.bke-th[data-v=thick]'); await page.click('.bke-dot[data-v="#b8342f"]'); await page.click('.bke-pp[data-v=fancy]'); await page.click('.bke-sigs button >> nth=3');
  const now = await undoable(n, was, 4); assert.deepEqual([now[0].spine, now[0].color, now[0].page, now[0].signal], ['thick', '#b8342f', 'fancy', 'D']);
  await page.click('.bke-sigs button >> nth=3'); assert.equal((await books())[0].signal, '', 'click again to clear');
});
await test('own colour: dragging in the colour window is one step', async () => {
  await start(ABC); const was = await books(), n = await steps();
  await page.evaluate(() => { const i = document.querySelector('.bke-any input'); for (const c of ['#111111', '#222222', '#123456']) { i.value = c; i.dispatchEvent(new Event('input', { bubbles: true })); } i.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.equal((await undoable(n, was))[0].color, '#123456');
});
await test('add goes after the chosen book', async () => { await start(ABC); await spine('b1').click(); const was = await books(), n = await steps(); await page.click('.bke-left .bke-btn.pri'); const now = await undoable(n, was); assert.deepEqual(now.map((b) => b.id), ['b1', 'b4', 'b2', 'b3']); });
await test('duplicate, by button and by key', async () => {
  await start(ABC); const was = await books(), n = await steps(); await page.click('.bke-tools [aria-label=Duplicate]'); const now = await undoable(n, was);
  assert.deepEqual(now.map((b) => b.title), ['Alpha', 'Alpha', 'Beta', 'Gamma']); assert.equal(new Set(now.map((b) => b.id)).size, 4); await key('Control+d'); assert.equal((await books()).length, 5);
});
await test('delete, by button and by key, with Undo in the message', async () => {
  await start(ABC); await spine('b2').click(); const was = await books(), n = await steps(); await page.click('.bke-tools [aria-label=Delete]'); await undoable(n, was); assert.deepEqual(await titles(), ['Alpha', 'Gamma']);
  await spine('b1').click(); await key('Delete'); assert.deepEqual(await titles(), ['Gamma']); await page.click('.bke-snack button'); assert.deepEqual(await titles(), ['Alpha', 'Gamma']);
  await spine('b1').click(); await key('Delete'); await key('Delete'); assert.deepEqual(await titles(), []); assert.equal(await page.locator('.bke-empty').isVisible(), true);
});
await test('drag to reorder is one step; Escape puts it back', async () => {
  await start(ABC); const was = await books(), n = await steps(); const a = await spine('b1').boundingBox(), c = await spine('b3').boundingBox(); const y = a.y + 90;
  const drag = async () => { await page.mouse.move(a.x + 10, y); await page.mouse.down(); await page.mouse.move(a.x + 40, y, { steps: 4 }); await page.mouse.move(c.x + c.width + 12, y, { steps: 6 }); };
  await drag(); if (SHOTS) { await wait(220); await page.screenshot({ path: SHOTS + '/t-drag.png' }); } await key('Escape'); await page.mouse.up(); assert.equal(await isOpen(), true); assert.deepEqual(await books(), was); assert.equal(await steps(), n); await wait(200);
  await drag(); await page.mouse.up(); await undoable(n, was); assert.deepEqual(await titles(), ['Beta', 'Gamma', 'Alpha']);
});
await test('a full shelf: rows stand on their boards, dragging to another row works, no 61st book', async () => {
  await start(Array.from({ length: 60 }, (_, i) => B('b' + (i + 1), 'Book ' + (i + 1)))); await wait(400); const rows = await page.evaluate(() => [...new Set([...document.querySelectorAll('.bke-row .bke-spine')].map((e) => e.offsetTop + e.offsetHeight - e.offsetParent.querySelector('.bke-row').offsetTop))]);
  rows.forEach((y, i) => assert.equal(y, 166 + 180 * i, 'row ' + i)); const n = await steps(); const a = await spine('b1').boundingBox(), t = await spine('b12').boundingBox(); assert.ok(t.y > a.y + 100);
  await page.mouse.move(a.x + 10, a.y + 80); await page.mouse.down(); await page.mouse.move(a.x + 60, a.y + 120, { steps: 3 }); await page.mouse.move(t.x + t.width - 4, t.y + 80, { steps: 6 }); await page.mouse.up(); await wait(250); const d = await spine('b1').boundingBox(), x = t.x + t.width - 4; assert.ok(Math.abs(d.x + d.width / 2 - x) <= d.width && Math.abs(d.y - t.y) < 4, 'lands where it was let go: ' + JSON.stringify({ d, t, x })); assert.deepEqual((await books()).map((b) => b.id).filter((id) => id !== 'b1'), Array.from({ length: 59 }, (_, i) => 'b' + (i + 2))); assert.equal(await steps(), n + 1);
  await key('Insert'); await key('Control+d'); assert.equal((await books()).length, 60); assert.match(await page.locator('.bke-snack').innerText(), /full/);
});
await test('reorder and walk the shelf by keyboard', async () => {
  await start(ABC); const was = await books(), n = await steps(); await spine('b1').click(); await key('Alt+ArrowRight'); await undoable(n, was); assert.deepEqual(await titles(), ['Beta', 'Alpha', 'Gamma']);
  await spine('b1').click(); await wait(60); assert.equal(await page.evaluate(() => document.activeElement.dataset.id), 'b1', 'a clicked book keeps the keyboard'); await key('End'); assert.equal(await page.inputValue('.bke-in-title'), 'Gamma'); await key('ArrowLeft'); await key('ArrowLeft'); assert.equal(await page.inputValue('.bke-in-title'), 'Beta'); assert.equal(await steps(), n + 1);
});
await test('chapter and new page buttons write at the cursor', async () => {
  await start([B('b1', 'A', { text: 'One. Two.' })]); const was = await books(), n = await steps(); await page.evaluate(() => { const t = document.querySelector('.bke-text'); t.focus(); t.setSelectionRange(4, 4); });
  await page.click('.bke-bar button >> nth=0'); assert.equal((await books())[0].text, 'One.\n\n# Chapter 1\n\nTwo.'); await undoable(n, was);
  await page.evaluate(() => { const t = document.querySelector('.bke-text'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }); await page.click('.bke-bar button >> nth=1'); assert.equal((await books())[0].text, 'One.\n\n# Chapter 1\n\nTwo.\n\n---\n\n');
  await page.keyboard.type('Three'); await waitForBurst(); assert.match((await books())[0].text, /---\n\nThree$/);
});
await test('editor shortcuts stay quiet, also with nothing focused; Escape closes', async () => {
  await start(ABC); const n = await steps(), before = await page.evaluate(() => JSON.stringify(Q.ed.store.toJSON().parts.map((p) => [p.id, p.pos]))), tool = await page.evaluate(() => Q.ed.tool);
  for (const f of ['.bke-text', '.bke-th.on', null]) {
    await page.evaluate((f) => { if (f) document.querySelector(f).focus(); else document.activeElement.blur(); }, f);
    for (const k of ['b', 'x', 'r', 'Delete', '/', '?', 'Control+k', 'Control+a', 'Control+g', 'Space', 'Escape'].slice(0, -1)) await key(k);
    await page.evaluate(() => document.activeElement.blur()); await wait(50);
  }
  assert.equal(await isOpen(), true); assert.equal(await page.evaluate(() => Q.ed.tool), tool); assert.equal(await page.evaluate(() => JSON.stringify(Q.ed.store.toJSON().parts.map((p) => [p.id, p.pos]))), before); assert.equal(await page.evaluate(() => !!document.querySelector('.tb-cmdk:not(.tb-hidden)')), false);
  assert.ok((await steps()) - n <= 2, 'only typed text made steps'); await key('Escape'); assert.equal(await isOpen(), false); assert.deepEqual(await page.evaluate(() => __tbUi.list()), []);
});
await test('undo in here stops at the first step that is about something else', async () => {
  await start(ABC, { open: false }); await page.evaluate(() => { Q.ed.editSelected(() => ({ pos: [3, 0, 0] }), 'Move'); }); await wait(80); await page.click('.tb-xsec[data-sec=books] .tb-act.primary'); await page.click('.bke-th[data-v=thin]');
  for (let i = 0; i < 4; i++) await key('Control+z'); assert.deepEqual(await page.evaluate(() => Q.ed.store.get('a').pos), [3, 0, 0]); assert.equal((await books())[0].spine, 'medium');
});
await test('typing right up to Done is kept; undo and redo after closing', async () => {
  await start(ABC); const was = await books(), n = await steps(); await page.locator('.bke-in-title').fill('Quick'); await key('Escape'); assert.deepEqual(await titles(), ['Quick', 'Beta', 'Gamma']); assert.equal(await steps(), n + 1);
  await page.evaluate(() => document.activeElement.blur()); await key('Control+z'); assert.deepEqual(await books(), was); await key('Control+y'); assert.deepEqual(await titles(), ['Quick', 'Beta', 'Gamma']); assert.deepEqual(await page.evaluate(() => [...Q.ed.selection]), ['a']);
});
await test('a lectern holds one book: no shelf, nothing stored until something is written', async () => {
  await start(null, { kind: 'single' }); const n = await steps(); assert.equal(await page.locator('.bke-shelf').count(), 0); assert.equal(await books(), undefined); if (SHOTS) { await wait(500); await page.screenshot({ path: SHOTS + '/t-single.png' }); }
  await key('Control+d'); await key('Insert'); assert.equal(await books(), undefined); await page.locator('.bke-in-title').fill('Only one'); await waitForBurst(); assert.deepEqual(await titles(), ['Only one']); await undoable(n, undefined);
  await key('Escape'); await wait(80); assert.match(await page.locator('.tb-xsec[data-sec=books]').innerText(), /Only one[\s\S]*Write the book/);
});
await test('titles and text with HTML in them are shown as plain letters', async () => {
  const evil = '<img src=x onerror="window.pwned=1"><b>Hi</b>'; await start([B('b1', evil, { author: evil, text: evil + '\n\n# ' + evil })]); await wait(700);
  assert.equal(await page.locator('.bke-spine-t').first().textContent(), evil); await spine('b1').hover(); await wait(500); assert.ok((await page.locator('.tb-tip').textContent()).includes('<b>Hi</b>'));
  await page.click('.bke-tools [aria-label=Delete]'); await key('Control+z'); await key('Escape'); await wait(100); assert.equal(await page.evaluate(() => window.pwned), undefined); assert.equal(await page.locator('.bke img, .bks-row img, .tb-tip img').count(), 0);
});
await test('deleting the piece, replacing the level or going to play closes it cleanly', async () => {
  for (const how of ['delete', 'load', 'other', 'leave']) {
    await start(ABC); await page.locator('.bke-in-title').focus(); await key('End'); await page.keyboard.type('zz');
    await page.evaluate((how) => { if (how === 'delete') Q.ed.deleteSelection(); else if (how === 'load') Q.level([{ id: 'a', props: { readable: true } }]); else if (how === 'other') Q.ed.ui.modal.show({ title: 'Other', body: 'x' }); else Q.ed.events.emit('leave', {}); }, how);
    assert.equal(await isOpen(), false, how); assert.deepEqual(await page.evaluate(() => __tbUi.list()), []); await waitForBurst();
    if (how === 'delete') { assert.equal(await page.evaluate(() => Q.ed.history.top.label), 'Delete'); await page.evaluate(() => Q.ed.undo()); assert.deepEqual(await titles(), ['Alpha', 'Beta', 'Gamma']); }
    if (how === 'load') assert.equal(await books(), undefined); if (how === 'other' || how === 'leave') assert.deepEqual(await titles(), ['Alphazz', 'Beta', 'Gamma']);
  }
});
await test('changed from outside while open: the window follows', async () => {
  await start(ABC); await page.evaluate(() => Q.ed.store.patchParts([{ id: 'a', patch: { props: { $books: [{ id: 'q', title: 'From outside', text: 'x' }] } } }])); assert.equal(await page.inputValue('.bke-in-title'), 'From outside'); assert.equal(await page.locator('.bke .bke-spine').count(), 1);
});
await test('save and load, short form and back: the books come through unchanged', async () => {
  await start(ABC); await page.locator('.bke-text').fill('# One\n\n"Quotes" & <tags> é 漢字 🗝️\n\n---\n\nEnd'); await page.click('.bke-pp[data-v=modern]'); await key('Escape'); const now = await books();
  const r = await page.evaluate(async () => { const m = await import('/src/core/LevelStore.js'); const j = JSON.parse(JSON.stringify(Q.ed.store.toJSON())), f = (l) => l.parts.find((p) => p.props.$books).props.$books; const v = m.LevelStore.validate(j);
    const code = await m.encodeShareCode(j); return { ok: v.ok, a: f(v.level), b: f(m.unminifyLevel(JSON.parse(JSON.stringify(m.minifyLevel(j))))), c: f((await m.decodeShareCode(code)).level) }; });
  assert.equal(r.ok, true); assert.deepEqual(r.a, now); assert.deepEqual(r.b, now); assert.deepEqual(r.c, now);
});
await test('reload the page: the autosaved level still has them', async () => {
  await start(ABC); await page.click('.bke-th[data-v=thick]'); await key('Escape'); const now = await books(); await page.evaluate(() => Q.ed.autosave.flush()); await page.reload(); await boot(); assert.deepEqual(await books(), now);
});
await test('a 200,000 letter paste and typing after it stay quick', async () => {
  await start(ABC); const r = await page.evaluate(async () => {
    const t = document.querySelector('.bke-text'), para = 'The lamp went out, and in the dark somebody laughed softly behind the curtain. '; let s = ''; while (s.length < 200000) s += para.repeat(5) + '\n\n'; s = s.slice(0, 200000).trimEnd();
    const gaps = []; let last = performance.now(), on = true; const tick = () => { const n = performance.now(); gaps.push(n - last); last = n; if (on) setTimeout(tick, 0); }; tick();
    t.focus(); t.select(); const t0 = performance.now(); document.execCommand('insertText', false, s); const paste = performance.now() - t0; await new Promise((r) => setTimeout(r, 3500)); const afterPaste = Math.max(...gaps); gaps.length = 0; last = performance.now();
    const keys = []; for (let i = 0; i < 12; i++) { const a = performance.now(); document.execCommand('insertText', false, 'a'); void t.scrollHeight; keys.push(performance.now() - a); await new Promise((r) => setTimeout(r, 60)); }
    await new Promise((r) => setTimeout(r, 3500)); on = false; return { paste: Math.round(paste), afterPaste: Math.round(afterPaste), key: Math.round(keys.sort((a, b) => a - b)[6]), worstLater: Math.round(Math.max(...gaps)), n: Q.books()[0].text.length, count: document.querySelector('.bke-count').textContent };
  }); console.log('       ' + JSON.stringify(r)); assert.ok(r.n >= 199900); assert.ok(r.key < 120, 'one letter takes ' + r.key + ' ms'); assert.ok(r.afterPaste < 2500 && r.worstLater < 2000, 'longest freeze');
});
await test('the preview is the real reader: it follows the writing, turns pages and survives a change of book', async () => {
  await start([B('b1', 'Alpha', { text: 'One.\n\n---\n\nTwo.\n\n---\n\nThree.' }), B('b2', 'Beta', { page: 'fancy' })]); await page.waitForSelector('.bke-book .bk-view'); const label = () => page.locator('.bke-pages').innerText();
  assert.equal(await label(), 'Title page and page 1 of 3'); await page.click('[aria-label="Page on"]'); assert.equal(await label(), 'Pages 2 and 3 of 3'); assert.match(await page.locator('.bke-book .bk-view').getAttribute('aria-label'), /Two[\s\S]*Three/); if (SHOTS) await page.screenshot({ path: SHOTS + '/t-preview.png' });
  await page.click('[aria-label="Page back"]'); await page.locator('.bke-text').focus(); await key('Control+End'); await page.keyboard.type(' Zebra'); await page.waitForFunction(() => /Zebra/.test(document.querySelector('.bke-book .bk-view')?.getAttribute('aria-label')), null, { timeout: 8000 }).catch(() => {}); assert.match(await page.locator('.bke-book .bk-view').getAttribute('aria-label'), /Zebra/, 'follows writing at the end');
  await spine('b2').click(); await wait(300); assert.match(await label(), /^Title page/); assert.equal(await page.locator('.bke-book .bk-view').count(), 1); await key('Escape'); assert.equal(await page.locator('.bk-view').count(), 0);
});
await test('fits from 1440 down to 800 wide', async () => {
  await start(ABC); for (const [w, h] of [[1440, 900], [1100, 650], [800, 700]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(250);
    const r = await page.evaluate(() => { const c = document.querySelector('.bke-card').getBoundingClientRect(), t = document.querySelector('.bke-text').getBoundingClientRect(), f = document.querySelector('.bke-form'); return { in: c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight, text: Math.round(t.height), over: f.scrollWidth - f.clientWidth }; });
    assert.ok(r.in, w + ' card on screen'); assert.ok(r.text >= 145, `${w}: text area ${r.text}px`); assert.ok(r.over <= 0, w + ' sideways overflow');
  }
  await page.click('.bke-seg button >> nth=1'); assert.equal(await page.locator('.bke-pv').isVisible(), true); assert.equal(await page.locator('.bke-form').isVisible(), false);
});
await test('no errors on the page', async () => assert.deepEqual(errors, []));
await browser.close();
console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
