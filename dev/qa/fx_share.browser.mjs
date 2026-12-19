// fx_share. Browser test of the sharing UI in the real build (puppeteer, 1280x720). Screenshots in /tmp/fx_share/shots.
//   export dialog (level, game with parts), import preview + conflicts, error cards (cut off / damaged / newer / not a code),
//   drop a file on the window, a #lvl= link, copy with the clipboard blocked (selectable fallback), download (anchor) + Copy file
//   text, Library (cards, rename, duplicate, delete + Undo, sort, search), Play now from an imported code, localStorage blocked,
//   Game Board: Share opens the export dialog, + Level ▸ From a code adds a level into the game, Esc closes the top dialog only.
// Usage: node dev/qa/fx_share.browser.mjs [--build] [--dist /tmp/fx_share/dist]
import fs from 'fs';
import { execSync } from 'child_process';
import { openApp, sleep, finish, log, opt, ROOT } from './lib.mjs';

const dist = opt('dist', '/tmp/fx_share/dist');
if (process.argv.includes('--build') || !fs.existsSync(dist + '/index.html')) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
const SHOTS = opt('out','/tmp/fx_share/shots'); fs.mkdirSync(SHOTS, { recursive: true });
const { pg, errors, close } = await openApp(dist, { width: 1280, height: 720 });
if (process.argv.includes('--static-scene')) await pg.evaluate(()=>{app.renderer.render=()=>{};});
const fails = []; const ok = (c, msg) => { if (!c) fails.push(msg); return c; };
const shot = (n) => pg.screenshot({ path: `${SHOTS}/${n}.png` });
const $$ = (sel) => pg.$$(sel);
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const click = async (sel) => { const el = await pg.$(sel); if (!el) { fails.push('missing ' + sel); return false; } await el.click(); return true; };
const dialogs = () => ev(() => [...document.querySelectorAll('.tbs-dialog')].map((d) => d.dataset.share || d.getAttribute('aria-label')));
const closeAll = async () => { for (let i = 0; i < 5 && (await $$('.tbs-back')).length; i++) { await pg.keyboard.press('Escape'); await sleep(220); } if (await ev(() => !!window.__tbLibrary?.isOpen())) { await pg.keyboard.press('Escape'); await sleep(220); } };
const waitFor = (fn, ms = 6000, ...a) => pg.waitForFunction(fn, { timeout: ms }, ...a).then(() => true, () => false);

try {
  // ---- record downloads and clipboard writes
  await ev(() => { window.__dl = []; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl.push(this.download); return; } return o.call(this); };
    window.__clip = []; try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__clip.push(t); }, readText: async () => window.__clipNext || '' } }); } catch (e) {} });

  // ---- 1. level export
  await ev(() => app.editor.ui.openShare('export'));
  ok(await waitFor(() => window.__tbShare.current()?.code), 'export: no code');
  await sleep(400); await shot('01_level_export');
  const code = await ev(() => window.__tbShare.current().code);
  ok(/^TB2\.Lz\./.test(code), 'export: code header ' + code?.slice(0, 12));
  await click('[data-act="copy-code"]'); await sleep(200);
  ok((await ev(() => window.__clip.at(-1))) === code, 'copy: clipboard did not get the code');
  await click('[data-act="download"]'); await sleep(400);
  ok(/\.level\.toybox$/.test(await ev(() => window.__dl.at(-1) || '')), 'download: no .toybox anchor');
  // clipboard blocked: the whole code ends up selected in a box
  await ev(() => { navigator.clipboard.writeText = async () => { throw new Error('denied'); }; document.execCommand = () => false; });
  await click('[data-act="copy-code"]'); await sleep(300);
  const sel = await ev(() => { const t = document.querySelector('.tbs-codefull'); return t && !t.classList.contains('tbs-hidden') ? t.selectionEnd - t.selectionStart : -1; });
  ok(sel === code.length, 'clipboard blocked: code not selected for Ctrl+C (' + sel + ')');
  await shot('02_copy_blocked');
  await ev(() => { navigator.clipboard.writeText = async (t) => { window.__clip.push(t); }; });
  await pg.keyboard.press('Escape'); await sleep(250);
  ok((await $$('.tbs-back')).length === 0, 'Esc did not close the export dialog');

  // ---- 2. import preview, then Save to My levels
  await ev((c) => window.__tbShare.openImport({ text: c }), code);
  ok(await waitFor(() => document.querySelector('.tbs-card[data-kind="level"]')), 'import: no preview card');
  await sleep(300); await shot('03_import_level');
  await click('[data-act="save"]'); await sleep(300);
  // the same code again: "already have it" + name conflict choice
  await ev((c) => window.__tbShare.openImport({ text: c }), code);
  await waitFor(() => document.querySelector('.tbs-card'));
  const conflict = await ev(() => ({ radios: document.querySelectorAll('input[name="lvlc"]').length, same: /exact level/.test(document.querySelector('.tbs-dialog')?.textContent || '') }));
  ok(conflict.radios === 2 && conflict.same, 'import: conflict choices missing ' + JSON.stringify(conflict));
  await shot('04_import_conflict');
  await click('[data-act="save"]'); await sleep(300);
  const names = await ev(() => Object.keys(JSON.parse(localStorage.getItem('toybox.levels.v1') || '{}')));
  ok(names.length === 2 && names.some((n) => /\(2\)$/.test(n)), 'import as copy: ' + names.join(', '));

  // ---- 3. errors
  const errCases = [['truncated', code.slice(0, Math.floor(code.length * 0.6))], ['checksum', code.slice(0, 80) + (code[80] === 'Q' ? 'R' : 'Q') + code.slice(81)], ['newer', code.replace('TB2.', 'TB5.')], ['notToybox', 'my cat walked on the keyboard']];
  for (const [want, text] of errCases) {
    await ev(() => { const d = window.__tbShare.current(); if (d?.paste) { d.paste.value = ''; } });
    await ev((t) => window.__tbShare.openImport({ text: t }), text);
    const got = await waitFor((w) => document.querySelector('.tbs-note.bad')?.dataset.err, 4000, want).then(() => ev(() => document.querySelector('.tbs-note.bad')?.dataset.err));
    ok(got === want || (want === 'checksum' && got === 'corrupt'), `error card: wanted ${want}, got ${got}`);
    if (want === 'truncated') await shot('05_error_truncated');
    if (want === 'newer') await shot('06_error_newer');
    await closeAll();
  }

  // ---- 4. drop a file on the window
  await ev((c) => { const dt = new DataTransfer(); dt.items.add(new File([c + '\n'], 'friend.level.toybox', { type: 'text/plain' }));
    window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true })); }, code);
  await sleep(150); ok(await ev(() => document.querySelector('.tbs-dropov')?.classList.contains('on')), 'drop: overlay not shown'); await shot('07_drag_over');
  await ev((c) => { const dt = new DataTransfer(); dt.items.add(new File([c + '\n'], 'friend.level.toybox', { type: 'text/plain' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, code);
  ok(await waitFor(() => /friend\.level\.toybox/.test(document.querySelector('.tbs-dialog')?.textContent || '')), 'drop: file not previewed');
  await closeAll();

  // ---- 5. a #lvl= link
  await ev((c) => { location.hash = 'lvl=' + c; }, code);
  ok(await waitFor(() => document.querySelector('.tbs-card[data-kind="level"]')), 'link: no preview');
  ok(await ev(() => !location.hash), 'link: hash not cleared');
  await closeAll();

  // ---- 6. games: make two via the Game Board, export one (long code in parts), import it back (same id -> copy / replace)
  await ev(() => { window.__tbGameBoard.newGame('hub', { title: 'Hub Quest' }); window.__tbGameBoard.closeGameBoard(); window.__tbGameBoard.newGame('creature', { title: 'Pal Trip' }); });
  await sleep(600);
  ok(await ev(() => window.__tbGameBoard.boardOpen()), 'board did not open');
  await ev(() => window.__tbGameBoard.openSheet('share'));
  ok(await waitFor(() => window.__tbShare.current()?.code && document.querySelector('.tbs-dialog[data-kind="game"]')), 'board share: no game export dialog');
  await sleep(300); await shot('08_game_export');
  const gcode = await ev(() => window.__tbShare.current().code);
  ok(/^TB2\.Gz\./.test(gcode), 'game code header');
  ok(await ev(() => /Doctor/.test(document.querySelector('.tbs-dialog').textContent)), 'board share: doctor note missing');
  await pg.keyboard.press('Escape'); await sleep(250);
  ok(await ev(() => window.__tbGameBoard.boardOpen()), 'Esc on the share dialog also closed the board');
  const nGames = await ev(() => Object.keys(JSON.parse(localStorage.getItem('toybox.games.v1') || '{}')).length);
  await ev((c) => window.__tbShare.openImport({ text: c }), gcode);
  ok(await waitFor(() => document.querySelector('.tbs-card[data-kind="game"]')), 'game import: no preview');
  ok(await ev(() => document.querySelectorAll('input[name="gmc"]').length === 2), 'game import: no copy/replace choice');
  await sleep(200); await shot('09_game_import_conflict');
  await click('[data-act="add-game"]'); await sleep(400);
  ok((await ev(() => Object.keys(JSON.parse(localStorage.getItem('toybox.games.v1') || '{}')).length)) === nGames + 1, 'game import as copy: count');
  // + Level ▸ From a code: into the open game
  const before = await ev(() => Object.keys(window.__tbGameBoard.currentGame().levels).length);
  await ev((c) => window.__tbShare.openImport({ text: c, mode: 'intoGame', target: { gameTitle: 'Pal Trip', worldName: 'World 1', onLevel: (l) => window.__tbGameBoard.addLevelTo(null, l) } }), code);
  ok(await waitFor(() => document.querySelector('[data-act="add-here"]')), 'into game: no add button');
  await shot('10_into_game'); await click('[data-act="add-here"]'); await sleep(300);
  ok((await ev(() => Object.keys(window.__tbGameBoard.currentGame().levels).length)) === before + 1, 'into game: level not added');
  await ev(() => window.__tbGameBoard.closeGameBoard()); await sleep(300);

  // ---- 7. long game code: Copy in parts
  await ev(async () => { const big = window.__tbGameBoard.currentGame(); for (let i = 0; i < 6; i++) window.__tbGameBoard.addLevelTo(null, JSON.parse(JSON.stringify(window.app.editor.store.toJSON()))); window.__tbShare.openGameExport(big); });
  ok(await waitFor(() => window.__tbShare.current()?.code), 'big game export');
  await click('[data-act="parts"]'); await sleep(250);
  const nParts = await ev(() => document.querySelectorAll('.tbs-part').length);
  ok(nParts >= 2, 'parts: ' + nParts);
  await shot('11_game_parts');
  await closeAll();

  // ---- 8. Library
  await ev(() => window.__tbShare.openLibrary('levels')); await sleep(600);
  ok((await $$('.tbl-card')).length === 2, 'library: level cards ' + (await $$('.tbl-card')).length);
  await shot('12_library_levels');
  // rename in place
  const nm = await pg.$('.tbl-card .tbl-name'); await nm.click(); await sleep(100);
  await pg.keyboard.down('Control'); await pg.keyboard.press('KeyA'); await pg.keyboard.up('Control');
  await pg.keyboard.type('Renamed Peak'); await pg.keyboard.press('Enter'); await sleep(300);
  ok(await ev(() => 'Renamed Peak' in JSON.parse(localStorage.getItem('toybox.levels.v1') || '{}')), 'library: rename');
  // the editor's selection must not have been touched by the keys (Ctrl+A in the rename box)
  ok(await ev(() => window.app.editor.selection.size === 0), 'library: keys leaked into the editor');
  // duplicate via the menu
  await click('.tbl-card [data-act="more"]'); await sleep(150); await shot('13_library_menu');
  await ev(() => [...document.querySelectorAll('.tbl-mi')].find((b) => /Duplicate/.test(b.textContent))?.click()); await sleep(300);
  ok((await $$('.tbl-card')).length === 3, 'library: duplicate');
  // delete + Undo
  await click('.tbl-card [data-act="more"]'); await sleep(150);
  await ev(() => [...document.querySelectorAll('.tbl-mi')].find((b) => /Delete/.test(b.textContent))?.click()); await sleep(300);
  ok((await $$('.tbl-card')).length === 2, 'library: delete');
  await shot('14_library_undo');
  await click('.tbs-tact'); await sleep(300);
  ok((await $$('.tbl-card')).length === 3, 'library: undo delete');
  // sort + search
  await pg.select('.tbl-select', 'name'); await sleep(150);
  const order = await ev(() => [...document.querySelectorAll('.tbl-card .tbl-name')].map((b) => b.textContent));
  ok(JSON.stringify(order) === JSON.stringify([...order].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))), 'library: sort by name ' + order.join(' | '));
  const wantHits = order.filter((n) => n.toLowerCase().includes('copy')).length;
  await pg.type('.tbl-search', 'copy'); await sleep(200);
  ok(wantHits >= 1 && (await $$('.tbl-card')).length === wantHits, 'library: search');
  await ev(() => { const s = document.querySelector('.tbl-search'); s.value = ''; s.dispatchEvent(new Event('input')); });
  await click('[data-tab="games"]'); await sleep(500);
  ok((await $$('.tbl-card.game')).length === nGames + 1, 'library: game cards');
  await shot('15_library_games');
  // Play straight from the library
  await ev(() => document.querySelector('.tbl-card.game [data-act="play"]').click());
  ok(await waitFor(() => window.app.mode === 'play' && !window.__tbLibrary.isOpen(), 8000), 'library: game Play did not start');
  await sleep(1200); await shot('16_game_playing');
  await ev(() => { try { window.app.runner?.exit?.(); } catch (e) {} if (window.app.mode === 'play') window.app.exitPlay(); }); await sleep(600);

  // ---- 9. Play now from an imported code
  await ev((c) => window.__tbShare.openImport({ text: c }), code);
  await waitFor(() => document.querySelector('[data-act="play"]'));
  await click('.tbs-dialog [data-act="play"]');
  ok(await waitFor(() => window.app.mode === 'play' && !!window.app.world, 8000), 'import: Play now did not start');
  await sleep(800); await shot('17_play_now');
  await ev(() => window.app.exitPlay()); await sleep(400);

  // ---- 10. localStorage blocked: saving still works for the session and says so
  await ev(() => { Storage.prototype.setItem = function () { throw new Error('QuotaExceeded'); }; });
  await ev((c) => window.__tbShare.openImport({ text: c }), code);
  await waitFor(() => document.querySelector('[data-act="save"]'));
  await click('[data-act="save"]'); await sleep(300);
  const toast = await ev(() => [...document.querySelectorAll('.tbs-toast')].map((t) => t.textContent).join(' | '));
  ok(/storage is full or blocked/.test(toast), 'storage blocked: no warning (' + toast + ')');
  await ev(() => window.__tbShare.openLibrary('levels')); await sleep(400);
  ok((await $$('.tbl-card')).length === 4, 'storage blocked: library lost the session save');
  await shot('18_storage_blocked');
  await closeAll();
} catch (e) { fails.push('threw: ' + (e.stack || e).toString().slice(0, 300)); }

const errs = errors.filter((e) => !/favicon|404/.test(e));
if (errs.length) fails.push(...errs.slice(0, 5).map((e) => 'console: ' + e));
await close();
log(fails.length ? 'FAIL\n  - ' + fails.join('\n  - ') : 'all UI flows OK');
finish({ name: 'fx_share.browser', status: fails.length ? 'FAIL' : 'PASS', summary: fails.length ? `${fails.length} problems` : 'export, import, errors, drop, link, games, parts, library, play, blocked storage', offenders: fails });
