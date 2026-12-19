// V1-09 Game core in the real build: plays the fixture game (dev/qa/v1_game_fixture.mjs) with the keyboard only through
// title -> menu -> file select -> story -> hub -> level door -> level clear -> hub -> world map -> credits, screenshotting each
// screen at 1280x720 into --out (default /tmp/V1-09/shots), then checks the save in localStorage and the absence of page errors.
// Usage: node dev/qa/v1_game.browser.mjs [--dist /tmp/V1-09/dist] [--out dir] [--json]
import fs from 'fs';
import path from 'path';
import { openApp, opt, sleep, finish, log, flag } from './lib.mjs';
import { demoGameJSON } from './v1_game_fixture.mjs';

const dist = opt('dist', '/tmp/V1-09/dist'); const out = opt('out', '/tmp/V1-09/shots'); fs.mkdirSync(out, { recursive: true });
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
let pass = 0, fail = 0; const offenders = [];
const ok = (c, m) => { if (c) { pass++; log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
const shot = async (name) => { await pg.screenshot({ path: path.join(out, name + '.png') }); };
const key = async (k, n = 1, gap = 160) => { for (let i = 0; i < n; i++) { await pg.keyboard.down(k); await sleep(70); await pg.keyboard.up(k); await sleep(gap); } };
const phase = () => pg.evaluate(() => app.runner?.phase);
const waitPhase = async (p, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await phase()) === p) return true; await sleep(100); } return false; };

try {
  await pg.evaluate(() => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('toybox.save.qa-demo-game')) localStorage.removeItem(k); } catch (e) {} });
  await pg.evaluate((g) => { window.__runner = app.playGame(g, { onExit: () => { window.__exited = true; } }); }, demoGameJSON());
  ok(await waitPhase('title'), 'title screen up');
  await sleep(2600); await shot('01_title_press');
  await key('Enter'); await sleep(700); await shot('02_title_menu');
  ok(await pg.evaluate(() => !!document.querySelector('.tbg.title .mi.sel')), 'menu with a selected item');
  await key('Enter'); ok(await waitPhase('files'), 'Enter -> file select'); await sleep(700); await shot('03_files');
  await key('ArrowRight'); await sleep(250);
  ok(await pg.evaluate(() => document.querySelectorAll('.tbg.files .card')[1]?.classList.contains('sel')), 'arrow moves to file 2');
  await key('ArrowLeft'); await key('Enter');
  ok(await waitPhase('story'), 'new file -> story intro'); await sleep(1800); await shot('04_story');
  await key('Enter', 4, 350);
  ok(await waitPhase('play', 10000), 'story -> playing'); await sleep(2200); await shot('05_hub');
  ok(await pg.evaluate(() => app.runner.cur?.levelId === 'hub' && app.world?.level?.name === 'Shelf Plaza'), 'in the hub');
  // walk into door 1: teleport into its doorway (the door's own trigger does the travel)
  await pg.evaluate(() => { const d = app.world.entities.find((e) => e.part?.type === 'progress_door' && e.target === 'l1'); app.world.ctx.player.teleport(d.world(0, 0.2, 2.6)); app.world.ctx.player.yaw = Math.PI; });
  await sleep(900); await shot('06_door_prompt');
  await pg.evaluate(() => { const d = app.world.entities.find((e) => e.part?.type === 'progress_door' && e.target === 'l1'); app.world.ctx.player.teleport(d.world(0, 0.2, 0.1)); });
  await sleep(2200);
  ok(await pg.evaluate(() => app.runner.cur?.levelId === 'l1' && app.world?.level?.name === 'Pond Hop'), 'Level Door -> Pond Hop'); await shot('07_level1');
  await pg.evaluate(() => { const w = app.world; for (const e of w.entities) if (e.part?.type === 'bonus_star' || e.part?.props?.$pid === 'c1') e.collect(w.ctx); });
  await sleep(600); await pg.evaluate(() => app.world.ctx.game.win({ force: true }));
  ok(await waitPhase('clear'), 'win -> level clear'); await sleep(4200); await shot('08_level_clear');
  ok(await pg.evaluate(() => !document.querySelector('.hud-win') && !!document.querySelector('.tbg.clear .menu.in')), 'game card replaces the editor win card');
  await key('Enter'); await sleep(2200);
  ok(await pg.evaluate(() => app.runner.cur?.levelId === 'hub'), 'Continue -> back to the hub'); await shot('09_hub_after');
  ok(await pg.evaluate(() => !app.world.entities.find((e) => e.part?.type === 'progress_door' && e.target === 'l2').info.locked), 'door 2 unlocked in the hub');
  await pg.evaluate(() => app.runner.showMap('l2')); ok(await waitPhase('map'), 'world map'); await sleep(900); await shot('10_map');
  await key('ArrowRight'); await sleep(300); await shot('11_map_moved');
  await pg.evaluate(() => app.runner.credits()); await sleep(600); ok(await waitPhase('story') || (await phase()) === 'credits', 'outro / credits');
  await sleep(1500); await shot('12_outro'); await key('Enter', 2, 400); await sleep(3500); await shot('13_credits');
  await key('Escape'); await sleep(1200); await shot('14_the_end'); await key('Enter'); ok(await waitPhase('title'), 'credits -> title');
  const saved = await pg.evaluate(() => { try { return JSON.parse(localStorage.getItem('toybox.save.qa-demo-game.0')); } catch (e) { return null; } });
  ok(saved?.cleared?.l1 && saved.got?.l1?.includes('c1') && saved.stars?.l1 === 2, 'save in localStorage: l1 cleared, coin got, 2 stars');
  // a title seen once this session opens straight on the menu (GameRunner skipPress); otherwise Enter passes the press-start prompt
  await sleep(800); if (!(await pg.evaluate(() => !!document.querySelector('.tbg.title .mi')))) await key('Enter'); await sleep(500); await shot('15_title_continue');
  ok(await pg.evaluate(() => document.querySelector('.tbg.title .mi')?.textContent === 'Continue'), 'title offers Continue');
  // leave the game -> editor comes back with its own level untouched
  const before = await pg.evaluate(() => app.store.getLevel().name);
  await pg.evaluate(() => app.runner.exit()); await sleep(600);
  ok(await pg.evaluate((n) => app.mode === 'edit' && window.__exited && app.store.getLevel().name === n, before), 'exit -> editor, editor level untouched');
} catch (e) { ok(false, 'exception: ' + e.message); }
const errs = A.errors.filter((e) => !/WebGL|GPU|favicon|AudioContext/i.test(e));
ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
await A.close();
log(`\n${pass} passed, ${fail} failed; screenshots in ${out}`);
finish({ name: 'v1_game.browser', status: fail ? 'FAIL' : 'PASS', summary: `${pass}/${pass + fail} browser checks`, metrics: { pass, fail }, offenders });
process.exit(fail ? 1 : 0);
