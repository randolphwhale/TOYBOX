// Lad's stats and skills in the settings of a level and a game, and the journal the player spends points in, in the real editor and game. The rules: stats.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/statsBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 900 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const level = (settings, parts = []) => ({ version: 1, name: 'Stats', settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.setSelection([app.store.getLevel().parts.find((p) => p.type === 'start').id]); }, level(...a)); await sleep(500); };
const set = (sel, v) => ev(([s, x]) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.closest('details')?.setAttribute('open', ''); e.scrollIntoView({ block: 'center' }); if (x === null) e.click(); else { e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); } }, [sel, v === null ? null : String(v)]).then(() => sleep(400));
const stored = (k) => ev((x) => app.store.getLevel().settings[x], k), count = (s) => ev((x) => document.querySelectorAll(x).length, s), key = async (k) => { await pg.keyboard.press(k); await sleep(350); }, play = async () => { await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.ctx.player); await sleep(1200); };
const page = () => ev(() => ({ on: document.querySelector('.jr-tabs .on')?.textContent, tabs: [...document.querySelectorAll('.jr-tabs button')].map((b) => b.dataset.page), text: document.querySelector('.jr-page')?.textContent, paused: app.world.ctx.paused }));

try {
  await test('the settings: none until asked for, the usual ones, and changing them', async () => {
    await load({}); assert.equal(await count('.st-one'), 0); await set('[data-stats=stats]', 'on'); assert.equal(await count('.st-one'), 6); assert.deepEqual(await stored('stats'), { on: true });
    await set('[data-one=might] input[type=text]', 'Charm'); await set('[data-one=might] [data-fx=stomps] button', null); let s = await stored('stats'); assert.equal(s.list[0].label, 'Charm'); assert(!s.list[0].gives.some((g) => g.id === 'stomps')); assert(await ev(() => document.querySelector('[data-one=might]').open), 'it stays open');
    await ev(() => document.querySelector('[data-one=might]').scrollIntoView({ block: 'start' })); await shot('stats'); await set('[data-stats=add-stat]', null); assert.equal((await stored('stats')).list.length, 7); await set('[data-stats=usual-stats]', null); assert.deepEqual(await stored('stats'), { on: true });
    await set('[data-stats=skills]', 'on'); assert.equal(await count('.st-one'), 18); await set('[data-one=scrappy] [aria-label="Paid with"]', 'coins'); s = await stored('skills'); assert.deepEqual(s.list.find((x) => x.id === 'scrappy').price, { of: 'coins', n: 20 }); await set('[data-one=scrappy] [aria-label="Add what it does"]', 'move:wallKick'); assert((await stored('skills')).list.find((x) => x.id === 'scrappy').gives.some((g) => g.id === 'move:wallKick'));
    await ev(() => document.querySelector('[data-one=scrappy]').scrollIntoView({ block: 'center' })); await shot('skills'); await set('[data-stats=skills]', 'off'); await set('[data-stats=stats]', ''); assert.equal(await stored('stats'), undefined); assert.equal(await count('.st-one'), 0);
  });
  await test('in play: the journal opens by its key, a point is spent, a skill learned', async () => {
    await load({ stats: { on: true }, skills: { on: true }, levels: { on: true } }); await play(); await ev(() => { const G = app.world.ctx.growth; G.giveXp(130); app.world.game.earnCoins(5); }); await sleep(900); await shot('play');
    await key('KeyG'); await until(() => !!document.querySelector('.jr-page .jr-st')); await sleep(1500); let p = await page(); assert.deepEqual([p.on.slice(0, 5), p.tabs, p.paused], ['Stats', ['stats', 'skills'], true]); await shot('journal1');
    const had = await ev(() => app.world.ctx.growth.points('stat')); assert(had > 0); await key('Enter'); assert.deepEqual(await ev(() => [app.world.ctx.growth.points('stat'), app.world.ctx.growth.own('might')]), [had - 1, 1]); await key('KeyS'); await key('Enter'); assert.equal(await ev(() => app.world.ctx.growth.own('aim')), 1, 'down one row'); await shot('journal2');
    await key('KeyR'); p = await page(); assert.match(p.on, /^Skills/); await sleep(300); await shot('journal3'); await ev(() => document.querySelector('.jr-sk button:not(.far)').click()); await sleep(400); assert.equal(await count('.jr-sk button.on'), 1); await shot('journal4'); await key('Escape'); assert.equal(await count('.jr'), 0); assert.equal(await ev(() => app.world.ctx.paused), false);
  });
  await test('from the pause menu, and only the pages in use', async () => {
    await load({ skills: { on: true } }); await play(); await key('Escape'); await sleep(500); await shot('pause'); await ev(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Journal' && b.getBoundingClientRect().width).click()); await until(() => !!document.querySelector('.jr-sk')); assert.deepEqual((await page()).tabs, ['skills']); assert.equal(await ev(() => document.querySelector('.hud-count.level').classList.contains('tb-hidden')), true); await key('Escape'); assert.equal(await count('.jr'), 0, 'Esc closes it');
    await load({}); await play(); await key('KeyG'); await sleep(400); assert.deepEqual(await ev(() => [document.querySelectorAll('.jr').length, !!app.world.ctx.growth, app.world.ctx.journal.any]), [0, false, false]);
  });
  await test('a rule offers the stats and skills', async () => {
    await load({ stats: { on: true, list: [{ id: 'charm', label: 'Charm', gives: [] }] } }); await ev(() => app.store.setExt ? app.store.setExt('rules', [{ id: 'r', when: { on: 'levelStart' }, if: [{ stat: 'stat:charm', op: 'gte', value: 1 }], then: [{ do: 'raiseStat', stat: 'stat:charm', value: 2 }] }]) : null); await play(); await sleep(500); assert.deepEqual(await ev(() => app.world.ctx.growth?.stats.map((s) => s.label)), ['Charm']);
  });
  await test('the whole game', async () => {
    await ev(() => { app.exitPlay(); const B = window.__tbGameBoard; B.newGame({ title: 'Stats' }); B.openGameBoard(app.editor); B.openSheet('settings'); }); await sleep(900); await ev(() => { for (const e of document.querySelectorAll('.tb-xsec [data-stats]')) e.removeAttribute('data-stats'); });
    await set('[data-stats=stats]', 'on'); assert.deepEqual(await ev(() => window.__tbGameBoard.currentGame().options.stats), { on: true }); await shot('game');
  });
} finally { await close(); }
finish({ name: 'statsBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
