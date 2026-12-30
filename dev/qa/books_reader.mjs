// The in-play book reader (src/ui/books/): pagination, page fit, input flows, clean-up. Runs in headless Chromium (playwright) over
// the plain source files, no build needed.
// Usage: node dev/qa/books_reader.mjs [--json] [filter]      exit code 1 when a check fails
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { bookBlocks } from '../../src/systems/books.js';
import { openReader, bookPreview } from '../../src/ui/books/reader.js';
import { createPaginator, bookGeometry, safeCut, splitInitial } from '../../src/ui/books/layout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), args = process.argv.slice(2), only = args.find((a) => !a.startsWith('--')) || '';
const fails = [], metrics = {}; let count = 0;
const ok = (name, pass, info = '') => { count++; if (!pass) fails.push(name + (info ? ': ' + info : '')); console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${info ? '  (' + info + ')' : ''}`); };
const group = async (name, fn) => { if (only && !name.includes(only)) return; console.log('\n' + name); try { await fn(); } catch (e) { ok(name + ' ran', false, String(e.stack || e).slice(0, 700)); } };

// ------------------------------------------------------------------ texts that are hard to lay out
const P = ['Once upon a winter evening, when the lamps of Bramblewick Hall had all been lit, old Mister Fennel put down his spoon and listened.', '"There is no clock in the blue room," said the cook.', 'On the third step he found a feather; on the ninth, a silver key no longer than his thumb. The key was warm, as if somebody had been holding it only a moment before.'];
const many = (n, make) => { let s = ''; for (let i = 0; s.length < n; i++) s += make(i); return s.slice(0, n); };
const prose = (n) => many(n, (i) => (i % 9 === 0 ? `# Chapter ${i / 9 + 1}\n\n` : '') + P[i % 3] + ` (${i})\n\n`);
const TEXTS = {
  prose: prose(9000),
  mixed: ['   “Indented and quoted.', 'x'.repeat(3000), '# ' + 'A heading that is much longer than a page '.repeat(30), '1984 began.', '---', '# One', '# Two', '# Three', 'a\n  b\n    c   d', '---', '---', 'e\u0301'.repeat(900), '<b>bold</b> &amp; <img src=x onerror="window.__pwned=1">', '... and so on', '# <i>Last</i>', '¿Qué? ' + P.join(' ').repeat(3)].join('\n\n'),
  cjk: '吾輩は猫である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。'.repeat(90) + '\n\n# 第二章\n\n' + '「庭の秘密」と彼は言った。'.repeat(60) + '\n\n' + '한국어 문장도 있습니다. '.repeat(60),
  emoji: '👨‍👩‍👧‍👦🏴‍☠️👍🏽🇫🇷❤️'.repeat(250) + '\n\n' + '🐉 dragon '.repeat(120),
  rtl: 'في ليلة من ليالي الشتاء، عندما أضيئت جميع مصابيح القصر، وضع الرجل ملعقته وأصغى. '.repeat(30) + '\n\n# الفصل الثاني\n\n' + 'שלום לכל הקוראים. '.repeat(80),
  lines: many(3000, (i) => `line ${i}\n`),
  tiny: 'Look under the third stair.', empty: '', spaces: '   \n\n\n  \n---\n---\n',
};
const LONG_TITLE = 'The Remarkable and Entirely True Account of the Clock in the Wall '.repeat(4).trim();
const TITLES = { prose: 'The Clock in the Wall', mixed: '<script>window.__pwned=1</script><b>Bold</b>', cjk: '庭の秘密', emoji: '🐉'.repeat(40), rtl: 'كتاب الليل', lines: LONG_TITLE, tiny: '', empty: 'Only a title', spaces: 'Supercalifragilisticexpialidocious'.repeat(5) };
const flat = (t) => bookBlocks(t).map((b) => b.text || '').join('');
const book = (k, page, extra = {}) => ({ id: k, title: TITLES[k] ?? '', author: k === 'tiny' ? '' : 'Mister Fennel', text: TEXTS[k] ?? '', spine: 'medium', color: '#2f66b3', page, ...extra });

// ------------------------------------------------------------------ without a browser
await group('node', async () => {
  ok('openReader is null without a DOM', openReader({ books: [book('tiny', 'old')], mode: 'book' }) === null);
  const pv = bookPreview(null, book('tiny', 'old')); pv.update({}); pv.dispose(); ok('bookPreview is harmless without a DOM', pv.pages === 0);
  globalThis.document = { __qaStub: true, createElement() { throw new Error('touched the stub'); } };
  ok('openReader is null with document.__qaStub', openReader({ books: [book('tiny', 'old')], mode: 'book' }) === null); delete globalThis.document;
  ok('safeCut keeps joined emoji whole', safeCut('a👨‍👩‍👧‍👦b', 4) === 1 && safeCut('abc', 2) === 2);
  const s = splitInitial('“Who?”'), d = splitInitial('1984 began'), e = splitInitial('👍🏽 yes'); ok('initials', s.quote === '“' && s.letter === 'W' && d.letter === '1' && e.letter === '👍🏽' && e.space === ' ' && e.rest === 'yes');
  // a pretend printer: 20 characters a line, 10 lines a page
  const measure = { title: () => 30, page(ch) { let l = 0; for (let i = 0; i < ch.length; i++) { const n = Math.max(1, Math.ceil(ch[i].text.length / 20)); if (l + n > 10) return { i, o: (10 - l) * 20 }; l += n; } return { i: ch.length, o: 0 }; } };
  for (const k in TEXTS) { const p = createPaginator({ book: book(k, 'old'), measure, lines: 10 }); let n = 0; while (!p.done && n++ < 1e5) p.next(); const got = p.pages.map((x) => x.chunks.map((c) => c.text).join('')).join(''); ok(`${k}: nothing lost`, got === flat(TEXTS[k]) && p.pages.length > 0, p.pages.length + ' pages'); }
  const lone = createPaginator({ book: { title: '', text: 'x '.repeat(97) + '\n\n# Head\n\nbody' }, measure, lines: 10 }); lone.ensure(9); ok('a heading is not left at the foot of a page', lone.pages.every((p) => p.chunks[p.chunks.length - 1].type !== 'heading'));
  for (const [w, h, two] of [[640, 360, true], [560, 320, true], [440, 288, false], [440, 800, false]]) ok(`geometry of ${w}x${h} units`, bookGeometry(w, h).two === two);
  ok('body text is at its full size at 1280x720', bookGeometry(640, 360).k === 1, bookGeometry(640, 360).k + ' times 14 picture pixels');
});

// ------------------------------------------------------------------ in the browser
const need = createRequire(import.meta.url); let chromium;
for (const at of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { ({ chromium } = need(at)); break; } catch (e) {} }
if (!chromium) { console.log('playwright is not installed: browser checks cannot run'); process.exit(1); }
const TYPES = { '.js': 'text/javascript', '.css': 'text/css' };
const { build } = createRequire(need.resolve('vite'))('esbuild'), staged = (await build({ entryPoints: [path.join(ROOT, 'src/ui/books/stage.js')], bundle: true, format: 'esm', write: false })).outputFiles[0].text; // the real shelf and book, three.js and all
const FLAT = args.includes('--flat'); // --flat: as in a browser that cannot show 3D
const server = http.createServer((q, a) => {
  const u = q.url.split('?')[0]; if (u === '/') { a.setHeader('content-type', 'text/html; charset=utf-8'); a.end('<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="/src/ui/ui.css"><body style="margin:0;background:#8cc"><div id="ui"></div>'); return; }
  if (u === '/stage.js') { a.setHeader('content-type', 'text/javascript'); a.end(staged); return; }
  const f = path.join(ROOT, path.normalize(u)); if (!f.startsWith(path.join(ROOT, 'src')) || !fs.existsSync(f)) { a.statusCode = 404; a.end(); return; } a.setHeader('content-type', TYPES[path.extname(f)] || 'text/plain'); a.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const URL0 = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(); const errors = [], outside = [];
async function newPage(w = 1280, h = 720, { flat = FLAT, ...o } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, ...o }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e.stack || e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); p.on('request', (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(URL0)) outside.push(r.url()); });
  await p.addInitScript(() => { // count what stays behind on window
    window.__ls = 0; const A = window.addEventListener, R = window.removeEventListener; window.addEventListener = function (...a) { if (this === window || this == null) window.__ls++; return A.apply(window, a); }; window.removeEventListener = function (...a) { if (this === window || this == null) window.__ls--; return R.apply(window, a); };
  });
  await p.goto(URL0);
  await p.evaluate(async (flat) => {
    window.STAGE = flat ? null : (await import('/stage.js')).bookStage;    window.M = await import('/src/ui/books/reader.js'); window.Y = await import('/src/ui/books/layout.js'); window.D = await import('/src/ui/books/draw.js'); window.T = await import('/src/ui/handheld/letters.js'); window.grid = (await import('/src/ui/handheld/pane.js')).grid; window.G = await import('/src/input/keyGuard.js'); window.U = await import('/src/input/uiStack.js'); window.log = [];
    window.openR = (o) => { window.log = []; window.R = M.openReader({ stage: STAGE, style: { wood: '#a4693a' }, ctx: { audio: { play: (n) => log.push('snd:' + n) } }, onOpenBook: (b, i) => log.push('book:' + i), onClose: () => log.push('close'), ...o }); return !!R; };
    // every page of the open book: its text, and any letter outside its text box, as the page is drawn (books/layout.js layPage, layTitle)
    window.readAll = (view) => {
      const out = { text: '', titles: [], bad: [], pages: 0 }, style = view.book.page, box = Y.BOX[style], tall = box.lines * box.pitch;
      for (let i = 0, p; (p = view.cut.ensure(i)); i++) {
        out.pages++; const L = p.kind === 'title' ? Y.layTitle(p.title, p.author, p.size, style) : Y.layPage(p.chunks, style); if (p.kind === 'title') out.titles.push([p.title, p.author]); else out.text += p.chunks.map((c) => c.text).join('');
        for (const it of L.items) { const w = it.type ? T.typeWidth(it.t) * it.size : T.textWidth(it.t, { size: it.size }), y = it.y; if (it.x < -1 || (it.role !== 'mark' && it.x + w > box.width + 1.5) || y < -1 || y + 14 * it.size > tall + (p.kind === 'title' ? 12 : 4)) out.bad.push(`page ${i} "${it.t.slice(0, 24)}" ${[it.x, it.x + w - box.width, y, y + 14 * it.size - tall].map((v) => v.toFixed(1))}`); }
        for (const t of L.tiles || []) if (t.x < 0 || t.x + t.n > box.width || t.y + t.n > tall + 2) out.bad.push(`page ${i} the big ${t.letter}`);
      }
      return out;
    };
  }, flat);
  return p;
}
const until = async (p, fn, ms = 6000) => { try { await p.waitForFunction(fn, null, { timeout: ms, polling: 30 }); return true; } catch (e) { return false; } };
const opened = (p) => until(p, () => R.__qa.open === 1 && !R.__qa.view.turning);
const STYLES = ['old', 'fancy', 'modern'];

await group('text', async () => {
  for (const [w, h] of [[1280, 720], [1920, 1080], [420, 800]]) {
    const p = await newPage(w, h);
    for (const page of STYLES) for (const k in TEXTS) {
      if (w === 1920 && !['prose', 'mixed', 'lines'].includes(k)) continue;
      await p.evaluate((b) => openR({ books: [b], mode: 'book' }), book(k, page)); await opened(p); const r = await p.evaluate(() => { const x = readAll(R.__qa.view); R.close(); return x; });
      const want = flat(TEXTS[k]), title = TITLES[k].trim(), titled = !title || (r.titles.length === 1 && r.titles[0][0] === title) || r.text.startsWith(title), got = r.titles.length || !title ? r.text : r.text.slice(title.length + 'Mister Fennel'.length);
      ok(`${w}x${h} ${page} ${k}`, got === want && titled && !r.bad.length, `${r.pages} pages` + (got === want ? '' : `, text differs ${got.length}/${want.length}`) + (titled ? '' : ', title wrong') + (r.bad.length ? `, ${r.bad.length} outside: ${r.bad.slice(0, 2).join(' | ')}` : ''));
    }
    ok(`${w}x${h} markup stays text`, await p.evaluate(() => !window.__pwned)); await p.context().close();
  }
  const p = await newPage(); await p.evaluate((b) => { openR({ books: [b], mode: 'book' }); }, book('prose', 'old', { title: LONG_TITLE.repeat(12) })); await opened(p);
  const r = await p.evaluate(() => { const x = readAll(R.__qa.view); R.close(); return x; }); ok('a title longer than a page runs on', r.text === LONG_TITLE.repeat(12) + 'Mister Fennel' + flat(TEXTS.prose) && !r.bad.length, r.bad.slice(0, 2).join(' | ')); await p.context().close();
});

await group('speed', async () => { // how long it takes to cut the pages: drawn flat, a machine without a graphics card says nothing about the model
  const p = await newPage(1280, 720, { flat: true }), sets = { 'prose, 200k': prose(2e5), 'one paragraph, 200k': many(2e5, (i) => P[i % 3] + ' '), 'one word, 200k': 'x'.repeat(2e5), 'CJK, 200k': many(2e5, () => TEXTS.cjk.slice(0, 1200)) };
  for (const page of STYLES) for (const k in sets) {
    if (page !== 'fancy' && k !== 'prose, 200k') continue;
    const r = await p.evaluate((b) => { const t = performance.now(); openR({ books: [b], mode: 'book' }); R.el.getBoundingClientRect(); const first = performance.now() - t, v = R.__qa.view, t1 = performance.now(); while (!v.cut.done) v.cut.next(); return { first, all: performance.now() - t1, pages: v.cut.pages.length, n: v.cut.pages.reduce((a, q) => a + q.chunks.reduce((c, x) => c + x.text.length, 0), 0) }; }, { id: 'l', title: 'Long', text: sets[k], page });
    await p.evaluate(() => R.close()); metrics[page + ' ' + k] = `${Math.round(r.first)} ms, all ${r.pages} pages ${Math.round(r.all)} ms`; ok(`${page} ${k}`, r.first < 700 && r.all < 12000 && r.n === flat(sets[k]).length, metrics[page + ' ' + k]);
  }
  await p.evaluate((b) => openR({ books: [b], mode: 'book' }), { id: 'l', text: sets['prose, 200k'], page: 'old' });
  ok('the rest is cut in the background', await until(p, () => R.__qa.view.cut.done, 30000)); await p.evaluate(() => R.close()); await p.context().close();
});

await group('contrast', async () => {
  const p = await newPage();
  if (!FLAT) for (const page of STYLES) { // and as the lamp shows it, with the bend at the back and the shade of the edges: an empty page of the real book
    const c = await p.evaluate((page) => {
      const u = 2, { W, H, EDGE } = Y.PAGE, b = Y.BOX[page], pic = (side) => { const c = document.createElement('canvas'); c.width = W * 3; c.height = H * 3; const g = c.getContext('2d'); g.scale(3, 3); D.drawPage(g, null, 0, page, side, 0, true); return c; }, c = document.createElement('canvas'); c.width = (W + 80) * 2 * u; c.height = (H + 160) * u;
      const g = c.getContext('2d'), st = STAGE(), m = st.open(), hex = (v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)), L = (a) => { const [r, q, z] = a.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * q + 0.0722 * z; }; g.scale(u, u); g.translate(W + 80, 80);
      m.copy(g, u, { book: { id: 'x', title: '', author: '', text: '', spine: 'thin', color: '#2f66b3', page }, two: true, left: 4, right: 4, L: pic('l'), R: pic('r'), curl: { l: 0, r: 0 }, open: 1, cover: null }); st.dispose(); let lo = 1;
      for (const x of [b.inner, b.outer - W]) { const d = g.getImageData((W + 80 + x) * u, (80 + b.top) * u, b.width * u, b.lines * b.pitch * u).data; for (let i = 0; i < d.length; i += 4) lo = Math.min(lo, L([d[i], d[i + 1], d[i + 2]])); } return (lo + 0.05) / (L(hex(D.LOOK[page].ink)) + 0.05);
    }, page);
    metrics['contrast by lamplight ' + page] = c.toFixed(1); ok(`${page}: by lamplight`, c >= 7, c.toFixed(1) + ':1');
  }
  for (const page of STYLES) { // the darkest speck of paper under the text against the ink
    const c = await p.evaluate((page) => {
      const c = document.createElement('canvas'), b = Y.BOX[page], hex = (v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)), L = (a) => { const [r, q, z] = a.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * q + 0.0722 * z; }; c.width = Y.PAGE.W; c.height = Y.PAGE.H; const g = c.getContext('2d'); D.drawPage(g, null, 0, page, 'r', 0);
      const d = g.getImageData(b.inner, b.top, b.width, b.lines * b.pitch).data; let lo = 1; for (let i = 0; i < d.length; i += 4) lo = Math.min(lo, L([d[i], d[i + 1], d[i + 2]])); return (lo + 0.05) / (L(hex(D.LOOK[page].ink)) + 0.05);
    }, page);
    metrics['contrast ' + page] = c.toFixed(1); ok(`${page}: ink on its darkest paper`, c >= 7, c.toFixed(1) + ':1');
  }
  await p.context().close();
});

const shelfBooks = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, title: [`Book ${i + 1}`, LONG_TITLE, '庭の秘密と長い長い題名の本'.repeat(3), 'Supercalifragilisticexpialidocious'.repeat(3), ''][i % 5], author: i % 2 ? 'Lad' : '', text: TEXTS.prose, spine: ['thin', 'medium', 'thick'][i % 3], color: '#7a4a2a', page: STYLES[i % 3] }));
await group('keyboard', async () => {
  const p = await newPage(), press = async (k) => { await p.keyboard.down(k); await p.waitForTimeout(60); await p.keyboard.up(k); await p.waitForTimeout(50); }, st = () => p.evaluate(() => ({ state: R.__qa.state, sel: R.__qa.sel, at: R.__qa.view?.at ?? -1, open: R.isOpen, log: log.join(' '), pause: U.pausesSim(), blocks: U.blocksInput() }));
  await p.evaluate(() => { window.leak = []; window.addEventListener('keydown', (e) => leak.push(e.code)); }); await p.evaluate((b) => openR({ books: b, index: 1 }), shelfBooks(40)); await p.waitForTimeout(250); let s = await st();
  ok('opens on the shelf, world paused', s.state === 'shelf' && s.sel === 1 && s.pause && s.blocks); await press('ArrowRight'); await press('KeyD'); await press('ArrowLeft'); s = await st(); ok('left / right choose', s.sel === 2, 'at ' + s.sel);
  await press('ArrowDown'); s = await st(); const down = s.sel; await press('KeyW'); s = await st(); ok('up / down change shelf', down > 8 && s.sel < 8, `${down} then ${s.sel}`);
  await press('KeyQ'); await opened(p); s = await st(); ok('confirm opens the book', s.state === 'book' && s.at === 0 && s.log.includes('book:' + s.sel));
  await press('ArrowRight'); await opened(p); s = await st(); const a = s.at; await press('KeyR'); await opened(p); const b = (await st()).at; await press('KeyQ'); await opened(p); const c = (await st()).at; await press('KeyE'); await opened(p); const d = (await st()).at; await press('KeyA'); await opened(p); const e = (await st()).at; ok('right, R, Q forward; E, left back', [a, b, c, d, e].join() === '2,4,6,4,2', [a, b, c, d, e].join());
  for (let i = 0; i < 4; i++) await press('KeyA'); await opened(p); ok('stops at the first page', (await st()).at === 0); for (let i = 0; i < 5; i++) { await p.keyboard.press('ArrowRight'); await p.evaluate(() => new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q)))); /* one press to a picture or two: menus read the keys once a picture */ } await opened(p); ok('quick presses are not lost', (await st()).at === 10, 'at ' + (await st()).at);
  await p.keyboard.down('ArrowRight'); await until(p, () => R.__qa.view.at >= 16, 9000); await p.keyboard.up('ArrowRight'); await opened(p); s = await st(); ok('holding leafs through', s.at >= 16, 'at ' + s.at);
  await press('Escape'); ok('back returns to the shelf', await until(p, () => R.__qa.state === 'shelf') && (await st()).open); ok('the keys at the foot say what they do', await p.evaluate(() => [...R.el.querySelectorAll('.bk-key')].map((b) => b.textContent).join() === 'Read,Leave'));
  await p.keyboard.down('Backspace'); await until(p, () => !R.isOpen); ok('back closes, and the key is dead for the game', await p.evaluate(() => !R.isOpen && G.isSwallowed('Backspace') && !U.anyOpen())); await p.keyboard.up('Backspace');
  ok('onClose once, no key reached the game', (await st()).log.split('close').length === 2 && (await p.evaluate(() => leak.length)) === 0, await p.evaluate(() => leak.join()));
  await p.keyboard.down('KeyQ'); await p.evaluate((b) => openR({ books: b, mode: 'book', index: 2 }), shelfBooks(4)); await p.waitForTimeout(900); s = await st(); ok('lectern: opens its book at once; the held key does nothing', s.state === 'book' && s.at === 0 && s.log.includes('book:2')); await p.keyboard.up('KeyQ'); await press('Escape'); ok('lectern: back closes', await until(p, () => !R.isOpen)); await p.context().close();
});

await group('slow', async () => { // a computer that needs 0.3 seconds for every picture: the pages still turn in about the time they should, and no key is lost
  const p = await newPage(1280, 720, { flat: true }), at = () => p.evaluate(() => +document.querySelector('.bk-page')?.dataset.page); await p.evaluate(() => { const f = () => { const t = performance.now(); while (performance.now() - t < 300); window.__slow = requestAnimationFrame(f); }; f(); });
  await p.evaluate((b) => { openR({ books: [b], mode: 'book' }); }, book('prose', 'old')); await p.waitForTimeout(350); await p.keyboard.press('KeyR'); ok('a page turned while the cover still opens', await until(p, () => R.__qa.view.at === 2, 4000) && await until(p, () => R.__qa.open === 1), 'at ' + (await at()));
  for (const [k, to] of [['KeyR', 4], ['KeyE', 2], ['KeyR', 4], ['KeyE', 2]]) { const ms = await p.evaluate(([k, to]) => new Promise((done) => { const t = performance.now(), send = (type) => document.body.dispatchEvent(new KeyboardEvent(type, { code: k, key: k, bubbles: true, cancelable: true })); send('keydown'); send('keyup'); const f = () => (+document.querySelector('.bk-page')?.dataset.page === to || performance.now() - t > 5000 ? done(performance.now() - t) : setTimeout(f, 5)); f(); }), [k, to]); ok(`${k} shows page ${to}`, (await at()) === to && ms < 1400, Math.round(ms) + ' ms'); }
  await p.evaluate(() => { cancelAnimationFrame(window.__slow); R.close(); }); await p.context().close();
});

await group('mouse', async () => {
  const p = await newPage(), at = () => p.evaluate(() => R.__qa.view?.at ?? -1); await p.evaluate((b) => openR({ books: b }), shelfBooks(8)); await p.waitForTimeout(350);
  await p.locator('.bk-spine').nth(4).click(); await opened(p); ok('a click on a spine opens it', await p.evaluate(() => log.includes('book:4'))); await p.mouse.click(900, 350); await opened(p); const a = await at(); await p.locator('.bk-side.r').click(); await opened(p); const b = await at(); await p.mouse.click(350, 350); await opened(p); const c = await at(); await p.locator('.bk-side.l').click(); await opened(p); ok('the pages turn by a click', [a, b, c, await at()].join() === '2,4,2,0', [a, b, c, await at()].join());
  await p.mouse.wheel(0, 120); await p.waitForTimeout(100); await opened(p); ok('the wheel turns', (await at()) === 2); await p.mouse.click(20, 20); ok('a click beside the book returns to the shelf', await until(p, () => R.__qa.state === 'shelf')); await p.mouse.click(10, 400); ok('a click beside the shelf closes', await until(p, () => !R.isOpen));
  await p.evaluate((b) => openR({ books: b, mode: 'book' }), shelfBooks(1)); await opened(p); await p.locator('.bk-foot [data-act=back]').click(); ok('the hint plate can be clicked', await until(p, () => !R.isOpen)); await p.context().close();
});

await group('shelf', async () => {
  for (const [w, h] of [[1280, 720], [420, 800]]) {
    const p = await newPage(w, h, { reducedMotion: 'reduce' }); await p.evaluate((b) => openR({ books: b }), shelfBooks(60)); await p.waitForTimeout(250); const bad = [];
    for (let i = 0; i < 60; i++) { const r = await p.evaluate(() => { const s = R.el.querySelector('.bk-spine.bk-on').getBoundingClientRect(), g = { bottom: 58 * grid().u }, f = R.el.querySelector('.bk-key').getBoundingClientRect(); return { i: R.__qa.sel, in: s.top > g.bottom - 2 && s.bottom < f.top + 12 * grid().u && s.left >= 0 && s.right <= innerWidth, t: [s.top - g.bottom, f.top - s.bottom].map(Math.round) }; }); if (r.i !== i || !r.in) bad.push(`${i}: ${JSON.stringify(r)}`); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(25); await p.keyboard.up('ArrowRight'); await p.waitForTimeout(25); }
    ok(`${w}x${h}: 60 books reached and in view`, !bad.length, bad.slice(0, 3).join(' | '));
    const over = await p.evaluate((books) => { // a spine drawn alone: nothing of it beside the book, whose top shows 4 units above its back
      const out = [], c = document.createElement('canvas'); c.width = 100; c.height = 200; const g = c.getContext('2d', { willReadFrequently: true }); R.__qa.shelf.at.forEach((a, i) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 100, 200); g.translate(15, 15); D.drawSpine(g, { ...books[i], title: books[i].title }, a.w, a.h, false); const d = g.getImageData(0, 0, 100, 200).data; for (let y = 0; y < 200; y++) for (let x = 0; x < 100; x++) if (d[(y * 100 + x) * 4 + 3] > 40 && (x < 14 || y < 10 || x > 15 + a.w || y > 15 + a.h)) { out.push(i + ' at ' + [x - 15, y - 15]); return; } }); return out;
    }, shelfBooks(60));
    ok(`${w}x${h}: titles fit their spines`, !over.length, over.slice(0, 5).join(' | ')); await p.evaluate(() => R.close()); ok(`${w}x${h}: an empty shelf is fine`, await p.evaluate(() => { openR({ books: [] }); const x = R.isOpen; R.close(); return x; })); await p.context().close();
  }
});

await group('parts', async () => { // while a book comes out only its own part of the shelf is drawn anew: in the end that must be the very same picture as a whole new one
  if (FLAT) return; const p = await newPage(1280, 720); await p.evaluate((b) => openR({ books: b }), shelfBooks(14)); await p.waitForTimeout(600);
  for (const keys of [['ArrowRight', 'ArrowRight', 'ArrowRight'], ['ArrowLeft'], ['ArrowUp'], ['Enter', 'Escape']]) {
    for (const k of keys) { await p.keyboard.press(k); await p.waitForTimeout(k === 'Enter' ? 1500 : 150); } await p.waitForTimeout(1500);
    const d = await p.evaluate(() => { const el = R.__qa.stage.el, take = () => { const c = document.createElement('canvas'); c.width = el.width; c.height = el.height; const g = c.getContext('2d'); g.drawImage(el, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }, a = take(); R.__qa.again(); const b = take(); let n = 0, seen = 0; for (let i = 0; i < a.length; i++) { if (Math.abs(a[i] - b[i]) > 6) n++; if (a[i] > 40 && i % 4 < 3) seen++; } return { n, seen, all: a.length }; });
    ok(`${keys.join(', ')}: the parts add up`, d.n < d.all * 0.0002 && d.seen > d.all * 0.2, JSON.stringify(d));
  }
  await p.context().close();
});

await group('resize', async () => {
  const p = await newPage(); await p.evaluate((b) => openR({ books: [b], mode: 'book' }), book('prose', 'fancy')); await opened(p); for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); } await opened(p);
  const mark = () => p.evaluate(() => { const v = R.__qa.view, q = v.cut.pages[v.at].pos, e = v.cut.pages[v.at + v.geo.per]?.pos; return { q, e, two: v.geo.two, at: v.at }; }), inside = (m, q) => (m.q.b < q.b || (m.q.b === q.b && m.q.o <= q.o)) && (!m.e || q.b < m.e.b || (q.b === m.e.b && q.o < m.e.o)), a = await mark();
  await p.setViewportSize({ width: 420, height: 800 }); await until(p, () => !R.__qa.view.geo.two); const b = await mark(); await p.setViewportSize({ width: 1000, height: 640 }); await until(p, () => R.__qa.view?.geo.w === grid().W && Math.abs(grid().W * grid().u - 1000) < 9); const c = await mark(); await p.setViewportSize({ width: 1280, height: 720 }); await until(p, () => R.__qa.view?.geo.w === grid().W && Math.abs(grid().W * grid().u - 1280) < 9); const d = await mark();
  ok('one page in a narrow window, the place is kept', !b.two && inside(b, a.q) && inside(c, a.q) && d.at === a.at, JSON.stringify([a.at, b.at, c.at, d.at])); await p.context().close();
});

await group('cleanup', async () => {
  const p = await newPage(); await until(p, () => true); // playwright's own helpers listen on window too: count after they are in
  await p.evaluate((b) => { openR({ books: b }); R.close(); openR({ books: b, mode: 'book' }); R.close(); }, shelfBooks(3)); await p.waitForTimeout(50); const snap = () => p.evaluate(() => ({ dom: document.body.querySelectorAll('*').length, bk: document.querySelectorAll('[class*="bk-"]').length, ls: __ls, loops: __tbMenuNav.live, css: document.querySelectorAll('#bk-css').length, modal: U.anyOpen() })), a = await snap();
  await p.evaluate((b) => openR({ books: b }), shelfBooks(12)); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.evaluate(() => { R.close(); R.close(); }); const b = await snap(); ok('closing half way through the opening leaves nothing', JSON.stringify(a) === JSON.stringify(b) && !b.bk && !b.loops && b.css === 1 && !b.modal, JSON.stringify([a, b])); ok('onClose once', (await p.evaluate(() => log.filter((x) => x === 'close').length)) === 1);
  await p.evaluate((b) => { openR({ books: b, mode: 'book' }); }, shelfBooks(2)); await opened(p); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(120); await p.evaluate(() => R.close()); ok('closing in the middle of a turn leaves nothing', JSON.stringify(await snap()) === JSON.stringify(a), JSON.stringify(await snap()));
  await p.evaluate((b) => { openR({ books: b, mode: 'book' }); U.closeAll(); }, shelfBooks(2)); ok('closes when the game closes all panels', await until(p, () => !R.isOpen) && JSON.stringify(await snap()) === JSON.stringify(a)); await p.context().close();
});

await group('preview', async () => {
  const p = await newPage(1200, 900), base = await p.evaluate(() => document.querySelectorAll('*').length);
  const r = await p.evaluate(async ({ b, c }) => {
    const d = document.createElement('div'); d.style.cssText = 'width:420px;height:260px'; document.body.append(d); const css0 = !!document.getElementById('bk-css'), v = M.bookPreview(d, b, { spread: 2 }), k = d.querySelector('.bk-view canvas').getBoundingClientRect(), o = d.getBoundingClientRect();
    const first = { pages: v.pages, spread: v.spread, fits: k.left >= o.left && k.right <= o.right && k.top >= o.top && k.bottom <= o.bottom && k.width > 340 }; v.update({ ...b, text: 'Short.' }); const back = v.spread; v.update(c); const t = performance.now(); v.update(c); const ms = performance.now() - t; v.goTo(3); const sp = v.spread; await new Promise((q) => setTimeout(q, 60)); d.style.width = '800px'; d.style.height = '520px'; await new Promise((q) => setTimeout(q, 80)); const wide = d.querySelector('.bk-view canvas').getBoundingClientRect().width; v.dispose(); v.dispose(); const left = d.children.length; d.remove(); return { first, back, ms, sp, wide, left, css0 };
  }, { b: book('prose', 'fancy'), c: { ...book('prose', 'fancy'), text: prose(2e5) } });
  ok('shows the asked spread, scaled to fit', r.first.spread === 2 && r.first.pages > 4 && r.first.fits, JSON.stringify(r.first)); ok('update keeps a valid spread', r.back === 0 && r.sp === 3); ok('updating a 200k book is quick', r.ms < 250, Math.round(r.ms) + ' ms'); ok('follows its element', r.wide > 640, Math.round(r.wide) + ' px'); ok('dispose leaves nothing', r.left === 0 && (await p.evaluate(() => document.querySelectorAll('*').length)) - base <= 1);
  // the same words on the same pages as in play, at every window size: pages are cut in units, not in pixels
  const cuts = {}, all = (b) => { openR({ books: [b], mode: 'book' }); const v = R.__qa.view; while (!v.cut.done) v.cut.next(); const t = v.cut.pages.map((q) => q.chunks.map((c) => c.text.length).join('+')).join('|'); R.close(); return t; };
  for (const [w, h] of [[1280, 720], [1920, 1080], [1366, 768], [420, 800]]) { await p.setViewportSize({ width: w, height: h }); cuts[w] = await p.evaluate(all, book('prose', 'fancy')); }
  ok('same page breaks at every window size', new Set(Object.values(cuts)).size === 1); ok('and in the preview', (await p.evaluate(async (b) => { const d = document.createElement('div'); d.style.cssText = 'width:300px;height:200px'; document.body.append(d); const v = M.bookPreview(d, b); while (!v.done) await new Promise((q) => setTimeout(q, 20)); const n = v.pages; v.dispose(); d.remove(); return n; }, book('prose', 'fancy'))) === cuts[1280].split('|').length); await p.context().close();
});

await browser.close(); server.close();
if (!only || only === 'errors') { console.log('\nerrors'); ok('no page errors', !errors.length, errors.slice(0, 3).join(' | ')); ok('nothing fetched from outside', !outside.length, outside.slice(0, 3).join(' ')); }
console.log(`\n${fails.length ? 'FAIL' : 'PASS'}  ${count - fails.length} / ${count} checks`); for (const f of fails) console.log('  - ' + f);
if (args.includes('--json')) console.log('QA_RESULT ' + JSON.stringify({ name: 'books_reader', status: fails.length ? 'FAIL' : 'PASS', summary: `${count - fails.length}/${count} checks`, metrics, offenders: fails, notes: [] }));
process.exit(fails.length ? 1 : 0);
