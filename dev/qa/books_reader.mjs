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
  for (const [w, h, two] of [[1280, 720, true], [1920, 1080, true], [420, 800, false], [690, 500, false]]) ok(`geometry ${w}x${h}`, bookGeometry(w, h).two === two);
  ok('body text is 18 px or more at 1280x720', bookGeometry(1280, 720).font >= 18, bookGeometry(1280, 720).font + ' px');
});

// ------------------------------------------------------------------ in the browser
const need = createRequire(import.meta.url); let chromium;
for (const at of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { ({ chromium } = need(at)); break; } catch (e) {} }
if (!chromium) { console.log('playwright is not installed: browser checks cannot run'); process.exit(1); }
const TYPES = { '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, a) => {
  const u = q.url.split('?')[0]; if (u === '/') { a.setHeader('content-type', 'text/html; charset=utf-8'); a.end('<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="/src/ui/ui.css"><body style="margin:0;background:#8cc"><div id="ui"></div>'); return; }
  const f = path.join(ROOT, path.normalize(u)); if (!f.startsWith(path.join(ROOT, 'src')) || !fs.existsSync(f)) { a.statusCode = 404; a.end(); return; } a.setHeader('content-type', TYPES[path.extname(f)] || 'text/plain'); a.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const URL0 = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(); const errors = [], outside = [];
async function newPage(w = 1280, h = 720, o = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, ...o }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e.stack || e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); p.on('request', (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(URL0)) outside.push(r.url()); });
  await p.addInitScript(() => { // count what stays behind on window
    window.__ls = 0; const A = window.addEventListener, R = window.removeEventListener; window.addEventListener = function (...a) { if (this === window || this == null) window.__ls++; return A.apply(window, a); }; window.removeEventListener = function (...a) { if (this === window || this == null) window.__ls--; return R.apply(window, a); };
  });
  await p.goto(URL0);
  await p.evaluate(async () => {
    window.M = await import('/src/ui/books/reader.js'); window.G = await import('/src/input/keyGuard.js'); window.U = await import('/src/input/uiStack.js'); window.log = [];
    window.openR = (o) => { window.log = []; window.R = M.openReader({ style: { wood: '#a4693a' }, ctx: { audio: { play: (n) => log.push('snd:' + n) } }, onOpenBook: (b, i) => log.push('book:' + i), onClose: () => log.push('close'), ...o }); return !!R; };
    // every page of the open book: its text, and any letter outside its text box or its page
    window.readAll = (view) => {
      const out = { text: '', titles: [], bad: [], pages: 0, minFont: 1e9 }, { per } = view.geo;
      for (let i = 0; view.cut.ensure(i); i += per) {
        view.show(i);
        for (const pg of view.el.querySelectorAll('.bk-slot .bk-page[data-page]')) {
          out.pages++; const pr = pg.getBoundingClientRect(), z = pr.width / pg.offsetWidth, body = pg.querySelector('.bk-body'), tp = pg.querySelector('.bk-tpage');
          if (tp) out.titles.push([tp.querySelector('.bk-tt').textContent, tp.querySelector('.bk-ta')?.textContent || '']);
          if (body) { out.text += [...body.children].map((e) => e.textContent).join(''); out.minFont = Math.min(out.minFont, parseFloat(getComputedStyle(body).fontSize)); }
          for (const box of [body, tp, pg.querySelector('.bk-num')]) { if (!box) continue; const b = box.getBoundingClientRect(), r = document.createRange(), w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), t = 2 * z;
            while (w.nextNode()) { if (!w.currentNode.data.trim() || getComputedStyle(w.currentNode.parentNode).fontSize === '0px') continue; const n = w.currentNode, inTile = n.parentNode.closest('.bk-ini'), num = box.className === 'bk-num', rects = [];
              if (inTile) rects.push(inTile.getBoundingClientRect()); else for (const m of n.data.matchAll(/\S+/g)) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); rects.push(...r.getClientRects()); } // words only: a space may hang past the end of a line
              for (const q of rects) if (q.width > 0.01 && (!num && (q.left < b.left - t || q.right > b.right + t || q.top < b.top - t - (box === tp ? 12 * z : 0) || q.bottom > b.bottom + t + (box === tp ? 12 * z : 0)) || q.left < pr.left || q.right > pr.right || q.bottom > pr.bottom)) out.bad.push(`page ${pg.dataset.page} "${w.currentNode.data.slice(0, 24)}" ${[q.left - b.left, q.right - b.right, q.top - b.top, q.bottom - b.bottom].map((v) => v.toFixed(1))}`); } }
        }
      }
      return out;
    };
  });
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

await group('speed', async () => {
  const p = await newPage(), sets = { 'prose, 200k': prose(2e5), 'one paragraph, 200k': many(2e5, (i) => P[i % 3] + ' '), 'one word, 200k': 'x'.repeat(2e5), 'CJK, 200k': many(2e5, () => TEXTS.cjk.slice(0, 1200)) };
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
  for (const page of STYLES) { // the darkest paper under the text box against the ink
    await p.evaluate((b) => openR({ books: [b], mode: 'book' }), book('prose', page)); await opened(p); const info = await p.evaluate(() => { const b = R.el.querySelector('.bk-slot.r .bk-body'), r = b.getBoundingClientRect(), ink = getComputedStyle(b).color; for (const x of b.children) x.style.visibility = 'hidden'; return { clip: { x: r.x, y: r.y, width: r.width, height: r.height }, ink }; });
    const shot = (await p.screenshot({ clip: info.clip })).toString('base64');
    const c = await p.evaluate(async ({ shot, ink }) => { const im = new Image(); im.src = 'data:image/png;base64,' + shot; await im.decode(); const k = document.createElement('canvas'); k.width = im.width >> 2; k.height = im.height >> 2; const g = k.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, k.width, k.height); const d = g.getImageData(0, 0, k.width, k.height).data, L = (a) => { const [r, q, b] = a.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * q + 0.0722 * b; }; let lo = 1; for (let i = 0; i < d.length; i += 4) lo = Math.min(lo, L([d[i], d[i + 1], d[i + 2]])); return (lo + 0.05) / (L(ink.match(/\d+/g).slice(0, 3).map(Number)) + 0.05); }, { shot, ink: info.ink });
    metrics['contrast ' + page] = c.toFixed(1); ok(`${page}: ink on its darkest paper`, c >= 7, c.toFixed(1) + ':1'); await p.evaluate(() => R.close());
  }
  await p.context().close();
});

const shelfBooks = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, title: [`Book ${i + 1}`, LONG_TITLE, '庭の秘密と長い長い題名の本'.repeat(3), 'Supercalifragilisticexpialidocious'.repeat(3), ''][i % 5], author: i % 2 ? 'Lad' : '', text: TEXTS.prose, spine: ['thin', 'medium', 'thick'][i % 3], color: '#7a4a2a', page: STYLES[i % 3] }));
await group('keyboard', async () => {
  const p = await newPage(), press = async (k) => { await p.keyboard.down(k); await p.waitForTimeout(60); await p.keyboard.up(k); await p.waitForTimeout(50); }, st = () => p.evaluate(() => ({ state: R.__qa.state, sel: R.__qa.sel, at: R.__qa.view?.at ?? -1, open: R.isOpen, log: log.join(' '), pause: U.pausesSim(), blocks: U.blocksInput() }));
  await p.evaluate(() => { window.leak = []; window.addEventListener('keydown', (e) => leak.push(e.code)); }); await p.evaluate((b) => openR({ books: b, index: 1 }), shelfBooks(40)); await p.waitForTimeout(250); let s = await st();
  ok('opens on the shelf, world paused', s.state === 'shelf' && s.sel === 1 && s.pause && s.blocks); await press('ArrowRight'); await press('KeyD'); await press('ArrowLeft'); s = await st(); ok('left / right choose', s.sel === 2, 'at ' + s.sel);
  await press('ArrowDown'); s = await st(); const down = s.sel; await press('KeyW'); s = await st(); ok('up / down change shelf', down > 8 && s.sel < 8, `${down} then ${s.sel}`);
  await press('KeyE'); await opened(p); s = await st(); ok('confirm opens the book', s.state === 'book' && s.at === 0 && s.log.includes('book:' + s.sel));
  await press('ArrowRight'); await opened(p); s = await st(); const a = s.at; await press('KeyR'); await opened(p); const b = (await st()).at; await press('KeyE'); await opened(p); const c = (await st()).at; await press('KeyQ'); await opened(p); const d = (await st()).at; await press('KeyA'); await opened(p); const e = (await st()).at; ok('right, R, E forward; Q, left back', [a, b, c, d, e].join() === '2,4,6,4,2', [a, b, c, d, e].join());
  for (let i = 0; i < 4; i++) await press('KeyA'); await opened(p); ok('stops at the first page', (await st()).at === 0); for (let i = 0; i < 5; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(40); } await opened(p); ok('quick presses are not lost', (await st()).at === 10, 'at ' + (await st()).at);
  await p.keyboard.down('ArrowRight'); await p.waitForTimeout(1100); await p.keyboard.up('ArrowRight'); await opened(p); s = await st(); ok('holding leafs through', s.at >= 16, 'at ' + s.at);
  await press('Escape'); ok('back returns to the shelf', await until(p, () => R.__qa.state === 'shelf') && (await st()).open); ok('hints use the key glyphs', await p.evaluate(() => R.el.querySelectorAll('.bk-foot kbd').length >= 4));
  await p.keyboard.down('Backspace'); await until(p, () => !R.isOpen); ok('back closes, and the key is dead for the game', await p.evaluate(() => !R.isOpen && G.isSwallowed('Backspace') && !U.anyOpen())); await p.keyboard.up('Backspace');
  ok('onClose once, no key reached the game', (await st()).log.split('close').length === 2 && (await p.evaluate(() => leak.length)) === 0, await p.evaluate(() => leak.join()));
  await p.keyboard.down('KeyE'); await p.evaluate((b) => openR({ books: b, mode: 'book', index: 2 }), shelfBooks(4)); await p.waitForTimeout(900); s = await st(); ok('lectern: opens its book at once; the held key does nothing', s.state === 'book' && s.at === 0 && s.log.includes('book:2')); await p.keyboard.up('KeyE'); await press('Escape'); ok('lectern: back closes', await until(p, () => !R.isOpen)); await p.context().close();
});

await group('mouse', async () => {
  const p = await newPage(), at = () => p.evaluate(() => R.__qa.view?.at ?? -1); await p.evaluate((b) => openR({ books: b }), shelfBooks(8)); await p.waitForTimeout(350);
  await p.locator('.bk-spine').nth(4).click(); await opened(p); ok('a click on a spine opens it', await p.evaluate(() => log.includes('book:4'))); await p.mouse.click(900, 350); await opened(p); const a = await at(); await p.locator('.bk-arrow.r').click({ force: true }); await opened(p); const b = await at(); await p.mouse.click(350, 350); await opened(p); const c = await at(); await p.locator('.bk-arrow.l').click({ force: true }); await opened(p); ok('pages and arrows turn', [a, b, c, await at()].join() === '2,4,2,0', [a, b, c, await at()].join());
  await p.mouse.wheel(0, 120); await p.waitForTimeout(100); await opened(p); ok('the wheel turns', (await at()) === 2); await p.mouse.click(20, 20); ok('a click beside the book returns to the shelf', await until(p, () => R.__qa.state === 'shelf')); await p.mouse.click(10, 400); ok('a click beside the shelf closes', await until(p, () => !R.isOpen));
  await p.evaluate((b) => openR({ books: b, mode: 'book' }), shelfBooks(1)); await opened(p); await p.locator('.bk-foot [data-act=back]').click(); ok('the hint plate can be clicked', await until(p, () => !R.isOpen)); await p.context().close();
});

await group('shelf', async () => {
  for (const [w, h] of [[1280, 720], [420, 800]]) {
    const p = await newPage(w, h, { reducedMotion: 'reduce' }); await p.evaluate((b) => openR({ books: b }), shelfBooks(60)); await p.waitForTimeout(250); const bad = [];
    for (let i = 0; i < 60; i++) { const r = await p.evaluate(() => { const s = R.el.querySelector('.bk-spine.bk-on').getBoundingClientRect(), g = R.el.querySelector('.bk-label').getBoundingClientRect(), f = R.el.querySelector('.bk-foot').getBoundingClientRect(); return { i: R.__qa.sel, in: s.top > g.bottom - 2 && s.bottom < f.top + 12 && s.left >= 0 && s.right <= innerWidth, t: [s.top - g.bottom, f.top - s.bottom].map(Math.round) }; }); if (r.i !== i || !r.in) bad.push(`${i}: ${JSON.stringify(r)}`); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(25); await p.keyboard.up('ArrowRight'); await p.waitForTimeout(25); }
    ok(`${w}x${h}: 60 books reached and in view`, !bad.length, bad.slice(0, 3).join(' | '));
    const over = await p.evaluate(() => { const out = []; for (const s of R.el.querySelectorAll('.bk-spine:not(.bk-on)')) { const b = s.querySelector('.bk-st').getBoundingClientRect(), o = s.getBoundingClientRect(); for (const q of s.querySelectorAll('.bk-st span')) { const r = q.getBoundingClientRect(); if (r.top < b.top - 2 || r.bottom > b.bottom + 2 || r.left < o.left - 1 || r.right > o.right + 1) out.push(s.dataset.i + ':' + q.textContent.slice(0, 12) + [r.top - b.top, r.bottom - b.bottom, r.left - o.left, r.right - o.right].map(Math.round)); } } const g = R.el.querySelector('.bk-label'); if (g.scrollWidth > g.clientWidth + 1 || g.scrollHeight > g.clientHeight + 1) out.push('label'); return out; });
    ok(`${w}x${h}: titles fit their spines`, !over.length, over.slice(0, 5).join(' | ')); await p.evaluate(() => R.close()); ok(`${w}x${h}: an empty shelf is fine`, await p.evaluate(() => { openR({ books: [] }); const x = R.isOpen; R.close(); return x; })); await p.context().close();
  }
});

await group('resize', async () => {
  const p = await newPage(); await p.evaluate((b) => openR({ books: [b], mode: 'book' }), book('prose', 'fancy')); await opened(p); for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); } await opened(p);
  const mark = () => p.evaluate(() => { const v = R.__qa.view, q = v.cut.pages[v.at].pos, e = v.cut.pages[v.at + v.geo.per]?.pos; return { q, e, two: v.geo.two, at: v.at }; }), inside = (m, q) => (m.q.b < q.b || (m.q.b === q.b && m.q.o <= q.o)) && (!m.e || q.b < m.e.b || (q.b === m.e.b && q.o < m.e.o)), a = await mark();
  await p.setViewportSize({ width: 420, height: 800 }); await until(p, () => !R.__qa.view.geo.two); const b = await mark(); await p.setViewportSize({ width: 1000, height: 640 }); await until(p, () => R.__qa.view.geo.w === 1000); const c = await mark(); await p.setViewportSize({ width: 1280, height: 720 }); await until(p, () => R.__qa.view.geo.w === 1280); const d = await mark();
  ok('one page below 700 px, the place is kept', !b.two && inside(b, a.q) && inside(c, a.q) && d.at === a.at, JSON.stringify([a.at, b.at, c.at, d.at])); await p.context().close();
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
    const d = document.createElement('div'); d.style.cssText = 'width:420px;height:260px'; document.body.append(d); const css0 = !!document.getElementById('bk-css'), v = M.bookPreview(d, b, { spread: 2 }), k = d.querySelector('.bk-under').getBoundingClientRect(), o = d.getBoundingClientRect();
    const first = { pages: v.pages, spread: v.spread, fits: k.left >= o.left && k.right <= o.right && k.top >= o.top && k.bottom <= o.bottom && k.width > 380 }; v.update({ ...b, text: 'Short.' }); const back = v.spread; v.update(c); const t = performance.now(); v.update(c); const ms = performance.now() - t; v.goTo(3); const sp = v.spread; await new Promise((q) => setTimeout(q, 60)); d.style.width = '800px'; d.style.height = '520px'; await new Promise((q) => setTimeout(q, 80)); const wide = d.querySelector('.bk-under').getBoundingClientRect().width; v.dispose(); v.dispose(); const left = d.children.length; d.remove(); return { first, back, ms, sp, wide, left, css0 };
  }, { b: book('prose', 'fancy'), c: { ...book('prose', 'fancy'), text: prose(2e5) } });
  ok('shows the asked spread, scaled to fit', r.first.spread === 2 && r.first.pages > 4 && r.first.fits, JSON.stringify(r.first)); ok('update keeps a valid spread', r.back === 0 && r.sp === 3); ok('updating a 200k book is quick', r.ms < 250, Math.round(r.ms) + ' ms'); ok('follows its element', r.wide > 740, Math.round(r.wide) + ' px'); ok('dispose leaves nothing', r.left === 0 && (await p.evaluate(() => document.querySelectorAll('*').length)) - base <= 1);
  // the same words on the same pages as in play
  const same = await p.evaluate(async (b) => { const d = document.createElement('div'); d.style.cssText = 'width:300px;height:200px'; document.body.append(d); const v = M.bookPreview(d, b, { spread: 1 }), t = [...d.querySelectorAll('.bk-body')].map((e) => e.textContent).join('|'); v.dispose(); d.remove(); return t; }, book('prose', 'fancy')); const mine = {};
  for (const [w, h] of [[1280, 720], [1920, 1080], [1366, 768]]) { await p.setViewportSize({ width: w, height: h }); mine[w] = await p.evaluate((b) => { openR({ books: [b], mode: 'book' }); R.__qa.view.show(2); const t = [...R.el.querySelectorAll('.bk-slot .bk-body')].map((e) => e.textContent).join('|'); R.close(); return t; }, book('prose', 'fancy')); }
  ok('same page breaks as in play at 1280x720', mine[1280] === same); ok('same page breaks as in play at 1920x1080 and 1366x768', mine[1920] === same && mine[1366] === same); await p.context().close();
});

await browser.close(); server.close();
if (!only || only === 'errors') { console.log('\nerrors'); ok('no page errors', !errors.length, errors.slice(0, 3).join(' | ')); ok('nothing fetched from outside', !outside.length, outside.slice(0, 3).join(' ')); }
console.log(`\n${fails.length ? 'FAIL' : 'PASS'}  ${count - fails.length} / ${count} checks`); for (const f of fails) console.log('  - ' + f);
if (args.includes('--json')) console.log('QA_RESULT ' + JSON.stringify({ name: 'books_reader', status: fails.length ? 'FAIL' : 'PASS', summary: `${count - fails.length}/${count} checks`, metrics, offenders: fails, notes: [] }));
process.exit(fails.length ? 1 : 0);
