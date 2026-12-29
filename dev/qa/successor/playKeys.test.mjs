// The play keys pressed for real in the browser (w, 28 Dec 2026): Q interacts and goes on with a talk, E is only the dive, a tap of C changes gear
// and holding it opens the wardrobe. In menus Q chooses as well, with E and R for tabs and pages (29 Dec 2026).
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/playKeys.test.mjs [--dist DIR] [--shots DIR]
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 720 });
const offenders = []; let n = 0; const ev = (f, a) => pg.evaluate(f, a), shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` });
const ok = (c, what, got = '') => { n++; log(c ? '  PASS' : '  FAIL', what, c ? '' : String(got)); if (!c) offenders.push(what); };
const until = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(60)) if (await ev(f)) return true; return false; };
const hold = async (k, ms) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); await sleep(250); };
const talking = () => ev(() => app.world.ctx._npcHub.panel?.kind || ''), gear = () => ev(() => app.world.ctx.equipment.active?.id ?? app.world.ctx.equipment.active);
try {
  await ev(() => { app.store.load({ version: 1, name: 'Keys', settings: { sky: 'day', wardrobe: { when: 'always', from: 'all' } }, parts: [['start', [0, 1.1, 0]], ['terrain_block', [0, 0, 0], [8, 1, 8]], ['npc_meadow_baker', [-1.2, 1, 1.4], [1, 1, 1], { wander: 0, lines: 'Good morning!|Fresh buns today.' }]].map(([type, pos, scale = [1, 1, 1], props = {}], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) }); app.enterPlay(); });
  ok(await until(() => app.mode === 'play' && !!app.world?.ctx._npcHub?.near), 'the baker is in reach'); await sleep(1500); await shot('play');
  await hold('KeyE', 120); ok(!(await talking()), 'E starts no talk', await talking()); await sleep(900);
  await until(() => !!app.world.ctx._npcHub.near); await hold('KeyQ', 120); ok(await talking() === 'dialogue', 'Q does', await talking()); await sleep(700); await shot('talk');
  const text = () => ev(() => document.querySelector('.hn-text')?.textContent || ''), first = await text(); for (let i = 0; i < 4 && await talking() && await text() === first; i++) await hold('KeyQ', 90);
  ok(await text() !== first, 'and goes on to the next page', first); for (let i = 0; i < 6 && await talking(); i++) await hold('KeyQ', 90); ok(!(await talking()), 'and to the end');
  await ev(async () => { for (const id of ['base_steel_sword', 'base_slingshot']) await app.world.ctx.equipment.give(id); }); await sleep(600); const had = await gear();
  await hold('KeyC', 120); const got = await gear(); ok(got && got !== had, 'a tap of C changes the gear', `${had} ${got}`); await sleep(400); await shot('gear');
  await pg.keyboard.down('KeyC'); const open = await until(() => !!document.querySelector('.wd[role=dialog]'), 5000); await sleep(1200); await shot('wardrobe'); await pg.keyboard.up('KeyC'); await sleep(200);
  ok(open, 'holding C opens the wardrobe'); ok(await gear() === got, 'and leaves the gear as it was', await gear());
  // the bookshelf, and menus like it (w, 29 Dec 2026): Q chooses there as well, E and R turn the pages
  await hold('Escape', 90); await ev(() => { app.exitPlay?.(); app.store.load({ version: 1, name: 'Shelf', settings: { sky: 'day' }, parts: [['start', [0, 1.1, 0]], ['terrain_block', [0, 0, 0], [8, 1, 8]], ['home_f_base_bookcase', [0, 1, 1.5], [1, 1, 1], { readable: true, $books: ['One', 'Two'].map((title, i) => ({ id: 'b' + i, title, author: '', text: 'A line of words for the page to hold. '.repeat(150), spine: 'medium', color: '#7a4a2a', page: 'plain' })) }]].map(([type, pos, scale = [1, 1, 1], props = {}], i) => ({ id: 's' + i, type, pos, rot: 0, yaw: 0, scale, props })) }); app.enterPlay(); });
  ok(await until(() => app.mode === 'play' && !!app.world?.ctx.entities.some((e) => e.part?.type === 'home_f_base_bookcase')), 'the bookshelf is there'); await sleep(1200);
  const keys = () => ev(() => [...document.querySelectorAll('.bk-key')].map((b) => b.textContent).join()), page = () => ev(() => document.querySelector('.bk-page')?.dataset.page ?? '');
  await hold('KeyQ', 700); ok(await until(() => !!document.querySelector('.bk-key')), 'Q opens the bookshelf'); await sleep(500); ok(await keys() === 'Read,Leave', 'and, still held, opens no book', await keys()); await shot('shelf');
  await hold('KeyE', 90); await sleep(700); ok(!(await page()), 'E opens no book', await page());
  const shows = async (f) => { await until(f, 6000); return page(); }; // each key waits for the page the last one turned to
  await hold('KeyQ', 90); await shows(() => document.querySelector('.bk-page')?.dataset.page === '0'); await sleep(1500); const p0 = await page(); ok(p0 === '0', 'Q opens the book', p0); await hold('KeyR', 90); const p1 = await shows(() => +document.querySelector('.bk-page')?.dataset.page > 0); ok(+p1 > 0, 'R turns on', p1); await shot('book'); await hold('KeyE', 90); const p2 = await shows(() => document.querySelector('.bk-page')?.dataset.page === '0'); ok(p2 === '0', 'E turns back', p2);
  ok(!errors.length, 'no errors', errors.slice(0, 3).join(' | '));
} catch (e) { offenders.push(String(e.message)); log('  FAIL', e.stack); }
await close();
finish({ name: 'playKeys', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, offenders });
