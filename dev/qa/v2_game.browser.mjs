// V2-08 Game editor in the real build (1280x720): Library -> new starter game from a click, Game Board cards, drag an
// arrow to make an unlock, drag a card to another world, title designer, Game Doctor badge reacting to an injected
// problem + its fix button, edit a level from its card and Esc back, Level Settings V2-08 sections (hero moves,
// level goal, HUD, kits), play from a level, test save kept between runs, share code -> import, close game restores
// the user's own level. Screenshots go to --out (look at them).
// Usage: node dev/qa/v2_game.browser.mjs [--dist /tmp/V2-08/dist] [--out /tmp/V2-08/shots] [--json]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, finish, log, flag } from './lib.mjs';

const dist = opt('dist', '/tmp/V2-08/dist'); const out = opt('out', '/tmp/V2-08/shots'); fs.mkdirSync(out, { recursive: true });
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
let pass = 0, fail = 0; const offenders = [];
const ok = (c, m) => { if (c) { pass++; if (!flag('json')) log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
const shot = (n) => pg.screenshot({ path: path.join(out, 'v2g_' + n + '.png') });
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const box = (sel, fy = 0.5, scroll = true) => ev((s, fy, scroll) => { const e = document.querySelector(s); if (!e) return null; if (scroll) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * fy }; }, sel, fy, scroll);
const clickText = (sel, re) => ev((s, src) => { const e = [...document.querySelectorAll(s)].find((x) => new RegExp(src).test(x.textContent)); if (e) e.click(); return !!e; }, sel, re.source);
await sleep(1200);
const own = await ev(() => app.store.getLevel().name);

// ---- Library + new game from a starter card
await ev(() => window.__tbGameBoard.openGameBoard());
await sleep(500);
ok(await ev(() => !!document.querySelector('.gb-root .gb-lib') || !!document.querySelector('.gb-root')), 'Game Board opens (Library when no game)');
if (await ev(() => !document.querySelector('.gb-lib'))) await clickText('.gb-top button', /Library/);
await sleep(300); await shot('01_library');
ok(await clickText('.gb-starter', /hub/i), 'click the "Platformer with a hub" starter');
await sleep(900); await shot('02_board');
const g0 = await ev(() => { const g = window.__tbGameBoard.currentGame(); return g && { worlds: g.worlds.length, levels: Object.keys(g.levels).length, cards: document.querySelectorAll('[data-level]').length }; });
ok(g0 && g0.worlds === 2 && g0.cards >= g0.levels - 2, `board shows the new game: ${JSON.stringify(g0)}`);
ok(await ev(() => document.querySelector('.gb-docbtn')?.classList.contains('ok')), 'Doctor badge: all clear on a fresh starter');

// ---- arrow drag -> unlock
let c = await box('[data-level="w1l1"]'); await pg.mouse.move(c.x, c.y); await sleep(250);
const t = await box('[data-level="w2l2"]', 0.4); c = await box('[data-level="w1l1"]', 0.5, false); await pg.mouse.move(c.x, c.y); await sleep(200);
const hd = await box('[data-level="w1l1"] .gb-handle', 0.5, false);
await pg.mouse.move(hd.x, hd.y); await sleep(150); await pg.mouse.down(); await pg.mouse.move((hd.x + t.x) / 2, t.y - 40, { steps: 8 }); await pg.mouse.move(t.x, t.y, { steps: 8 }); await sleep(150);
await shot('03_dragging_arrow'); await pg.mouse.up(); await sleep(500);
const un = await ev(() => window.__tbGameBoard.currentGame().unlocks.find((u) => u.target === 'w2l2'));
ok(un && [].concat(un.needs.cleared || []).includes('w1l1'), `arrow drop made unlock ${JSON.stringify(un)}`);
ok(await ev(() => document.querySelectorAll('.gb-pill').length > 0), 'arrow pills drawn');
await shot('04_arrow_made');
await ev(() => window.__tbGameBoard.undo()); await sleep(300);
ok(await ev(() => !window.__tbGameBoard.currentGame().unlocks.some((u) => u.target === 'w2l2')), 'Undo removes the unlock');

// ---- card drag to another world
c = await box('[data-level="w1l2"]', 0.3); const t2 = await box('[data-level="w2l2"]');
await pg.mouse.move(c.x, c.y); await pg.mouse.down(); await pg.mouse.move(c.x + 40, c.y, { steps: 5 }); await pg.mouse.move(t2.x, t2.y - 30, { steps: 10 }); await sleep(150);
await shot('05_card_drag'); await pg.mouse.up(); await sleep(600);
const moved = await ev(() => window.__tbGameBoard.currentGame().worlds.map((w) => w.levels));
ok(moved[1].includes('w1l2') && !moved[0].includes('w1l2'), `card moved to world 2: ${JSON.stringify(moved)}`);
await sleep(400);
ok(await ev(() => document.querySelector('.gb-docbtn')?.classList.contains('ok')), 'hub door moved with it (Doctor still clear)');

// ---- title designer
await ev(() => window.__tbGameBoard.openSheet('title')); await sleep(700); await shot('06_title_designer');
ok(await ev(() => !!document.querySelector('.gb-td-stage')), 'title designer live stage shown');
await ev(() => { const i = document.querySelector('.gb-sheet input[type=text], .gb-sheet input:not([type])'); if (i) { i.value = 'Pebble Quest'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } });
await sleep(400);
const live = await ev(() => document.querySelector('.gb-td-stage')?.textContent || '');
ok(/Pebble Quest/.test(live) || (await ev(() => /Pebble Quest/.test(JSON.stringify(window.__tbGameBoard.currentGame().titleScreen)))), 'typing the logo updates the preview');
await ev(() => window.__tbGameBoard.openSheet('saves')); await sleep(400); await shot('07_saves');
await pg.keyboard.press('Escape'); await sleep(300);

// ---- Doctor: inject a problem, badge turns, fix button clears it
await ev(() => { const g = window.__tbGameBoard.currentGame(); g.unlocks.push({ target: 'w1l3', needs: { stars: 999 } }); window.__tbGameBoard.render(); });
await ev(() => window.__tbGameBoard.openSheet('doctor')); await sleep(600);
ok(await ev(() => /999|stars/.test(document.querySelector('.gb-sheet')?.textContent || '')), 'Doctor lists the impossible star unlock');
ok(await ev(() => document.querySelector('.gb-docbtn')?.classList.contains('error')), 'Doctor badge turns red');
await shot('08_doctor');
ok(await clickText('.gb-sheet button', /Lower/), 'click "Lower to max"');
await sleep(600);
ok(await ev(() => (window.__tbGameBoard.currentGame().unlocks.find((u) => u.target === 'w1l3')?.needs.stars || 0) < 999), 'fix lowered the unlock');
await sleep(400); ok(await ev(() => document.querySelector('.gb-docbtn')?.classList.contains('ok')), 'badge back to all clear after the fix');
await pg.keyboard.press('Escape'); await sleep(300);

// ---- edit a level from its card, Level Settings sections, Esc back
c = await box('[data-level="w1l3"]', 0.33); await pg.mouse.click(c.x, c.y, { count: 2, clickCount: 2 }); await sleep(1400);
const ed = await ev(() => [app.store.getLevel().name, window.__tbGameBoard.editingLevel(), window.__tbGameBoard.boardOpen()]);
ok(ed[1] === 'w1l3' && !ed[2], `double-click edits the level in the editor (${ed[0]})`);
await shot('09_editing');
ok(await ev(() => !!document.querySelector('.gb-chip') && !/null/.test(document.querySelector('.gb-chip').textContent)), 'game chip shown over the editor');
const secs = await ev(() => [...document.querySelectorAll('.tb-sec-title')].map((e) => e.textContent.trim()));
ok(['Lad’s moves', 'Systems & displays'].every((s) => secs.some((x) => x.includes(s))), `Level Settings sections: ${secs.join(', ')}`);
await ev(() => [...document.querySelectorAll('.tb-sec-title')].find((e) => /Hero moves/.test(e.textContent))?.scrollIntoView({ block: 'start' })); await sleep(300); await shot('10_hero_moves');
await ev(() => [...document.querySelectorAll('.tb-moves .tb-mut')].find((b) => /Ground pound/.test(b.textContent))?.click()); await sleep(300);
ok(await ev(() => app.store.getLevel().ext?.player?.moves?.groundPound === false), 'move toggle writes ext.player.moves');
await ev(() => app.editor.history.undo?.()); await sleep(200);
ok(await ev(() => app.store.getLevel().ext?.player?.moves?.groundPound !== false), 'Undo restores the move');
ok(await ev(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => /collect|race|defeat/i.test(o.textContent))); return s ? s.options.length >= 8 : false; }), 'level goal dropdown lists the objective types');
await ev(() => [...document.querySelectorAll('.tb-sec-title')].find((e) => /Systems/.test(e.textContent))?.scrollIntoView({ block: 'start' })); await sleep(300); await shot('11_hud_kits');
await ev(() => { const s = document.querySelector('select[data-row=clock][data-key=show]'); s.value = 'show'; s.dispatchEvent(new Event('change')); }); await sleep(300);
ok(await ev(() => app.store.getLevel().settings?.systems?.clock?.show === 'show'), 'level clock -> Show writes settings.systems');
await sleep(1000);
ok(await ev(() => { const g = window.__tbGameBoard.currentGame(); return JSON.stringify(g.levels.w1l3.min).includes('"clock":{"show":"show"}'); }), 'editor change synced back into the game');
await ev(() => { app.editor.selection?.clear?.(); document.activeElement?.blur?.(); }); await sleep(150);
await pg.keyboard.press('Escape'); await sleep(600);
ok(await ev(() => window.__tbGameBoard.boardOpen()), 'Esc returns to the board');

// ---- play from a level with a test save; save kept for the next test run
await ev(() => window.__tbGameBoard.playFrom('w1l1', 'test')); await sleep(3500);
const pl = await ev(() => [app.mode, app.runner?.phase, app.runner?.cur?.levelId]);
ok(pl[0] === 'play' && pl[2] === 'w1l1', `play from here: ${JSON.stringify(pl)}`);
await shot('12_playing');
await ev(() => { app.runner.save.data.cleared.w1l1 = 1; app.runner.save.data.flags = { ...(app.runner.save.data.flags || {}), qaMark: true }; app.runner.exit(); }); await sleep(1500);
ok(await ev(() => app.mode === 'edit' && window.__tbGameBoard.boardOpen()), 'leaving play returns to the board');
const gid = await ev(() => window.__tbGameBoard.currentGame().id);
ok(await ev((id) => { try { return /qaMark/.test(localStorage.getItem('toybox.testsave.' + id) || ''); } catch (e) { return false; } }, gid), 'test save written');
await ev(() => window.__tbGameBoard.playFrom('w1l2', 'test')); await sleep(3000);
ok(await ev(() => !!app.runner?.save?.data?.cleared?.w1l1), 'next test run starts from the kept test save');
await ev(() => app.runner.exit()); await sleep(1500);

// ---- share + import
await ev(() => window.__tbGameBoard.openSheet('share')); await sleep(1200); await shot('13_share');
const code = await ev(() => document.querySelector('.gb-sheet .gb-codebox')?.value || '');
ok(/^TG[01]\./.test(code), `share code ready (${code.length} chars)`);
await pg.keyboard.press('Escape'); await sleep(200);
await clickText('.gb-top button', /Library/); await sleep(400);
const before = await ev(() => document.querySelectorAll('.gb-libcard').length);
await ev((cd) => { const ta = document.querySelector('.gb-libbox textarea'); ta.value = cd; }, code);
await clickText('.gb-libbox button', /Add to my games/); await sleep(1200);
const cur = await ev(() => window.__tbGameBoard.currentGame()?.id);
await ev(() => { if (!document.querySelector('.gb-lib')) [...document.querySelectorAll('.gb-top button')].find((b) => /Library/.test(b.textContent))?.click(); }); await sleep(500);
const after = await ev(() => document.querySelectorAll('.gb-libcard').length);
ok(after === before + 1 && cur !== gid, `import adds the game as a new one (${before} -> ${after} cards)`);
await shot('14_library_after_import');

// ---- close game restores the user's own level
await ev(() => window.__tbGameBoard.closeGame()); await sleep(800);
const back = await ev(() => app.store.getLevel().name);
ok(back === own, `closing the game brings back "${own}" (${back})`);
await ev(() => window.__tbGameBoard.closeGameBoard?.()); await sleep(300); await shot('15_closed');

ok(A.errors.length === 0, `no page errors (${A.errors.slice(0, 3).join(' | ') || 'none'})`);
await A.close();
finish({ name: 'v2_game.browser', status: fail ? 'FAIL' : 'PASS', summary: `${pass}/${pass + fail} checks`, pass, fail, offenders });
