// Wave 4 stream w4_fold: browser screenshots of the real build at 1280x720 (node dev/qa/w4_fold.shots.mjs --dist /tmp/w4_fold/dist
// --out /tmp/w4_fold/shots). Loads the three new fold showcases from the Worlds list and plays them: walks / teleports the hero
// through the Dojo sections, tours the Scriptorium Isles (townsfolk talk, gates, valley, court) and drives the Origami Overpass.
// Prints page errors; exits 1 on any.
import fs from 'node:fs';
import path from 'node:path';
import { openApp, opt, sleep, log, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE } from './lib.mjs';
const dist = opt('dist', '/tmp/w4_fold/dist'); const out = opt('out', '/tmp/w4_fold/shots'); fs.mkdirSync(out, { recursive: true });
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg, errors } = app;
const shot = async (name) => { await pg.screenshot({ path: path.join(out, name + '.png') }); log('shot', name); };
const tp = (x, y, z, yawDeg = 0) => pg.evaluate((x, y, z, yd) => { const p = app.world.ctx.player; p.teleport([x, y, z], (yd * Math.PI) / 180); app.world.ctx.camera.recentre?.(); }, x, y, z, yawDeg);
const hold = async (key, ms) => { await pg.keyboard.down(key); await sleep(ms); await pg.keyboard.up(key); };
const info = (code) => pg.evaluate(`(() => { try { ${code} } catch (e) { return 'ERR ' + e.message; } })()`);
try {
  const keys = (await pg.evaluate(PAGE_SHOWCASES)).filter((k) => k.startsWith('fold:'));
  log('fold showcases in the Worlds list: ' + keys.join(' | '));
  const play = async (match) => { const k = keys.find((x) => x.includes(match)); if (!k) throw new Error('no showcase ' + match); await pg.evaluate(PAGE_LOAD_SHOWCASE(k)); await sleep(800); await sleep(700); await pg.evaluate(() => app.enterPlay?.()); await sleep(1500); await pg.keyboard.press('Enter'); await pg.waitForFunction(() => !!app.world?.ctx?.player, { timeout: 90000 }); await sleep(2500); };
  // ---- 1. Thousand-Fold Dojo
  await play('Thousand-Fold_Dojo');
  await shot('dojo_01_start');
  await hold('KeyW', 1600); await shot('dojo_02_flipbooks');
  await tp(0, 1.2, 22.5, 0); await sleep(1800); await shot('dojo_03_accordion');
  await tp(0, 1.2, 36.5, 0); await sleep(1500); await shot('dojo_04_punch');
  await tp(1, 1.2, 61, 0); await sleep(1500); await shot('dojo_05_notes');
  await tp(0, 6.7, 74, 0); await sleep(1800); await shot('dojo_06_stamps');
  await tp(0, 6.7, 100, 0); await sleep(1500); await shot('dojo_07_to_pinwheel');
  await tp(0, 1.2, 120.5, 0); await sleep(2500); await shot('dojo_08_shredder');
  await tp(0, 1.2, 144, 0); await sleep(1500); await shot('dojo_09_goal');
  log('dojo: ' + await info(`return JSON.stringify({ won: !!app.world?.ctx?.game?.won, hearts: app.world.ctx.player.hp })`));
  await pg.evaluate(() => app.exitPlay?.()); await sleep(1200);
  // ---- 2. Scriptorium Isles
  await play('Scriptorium_Isles');
  await shot('isles_01_hub');
  log('isles kits: ' + await info(`return JSON.stringify({ kits: Object.keys(app.world.ctx.kits || {}), quests: app.world.ctx.kits?.rpg?.quests?.size })`));
  await info(`const v = app.world.entities.find((e) => e.part?.type === 'fold_lady_vellum'); const p = app.world.ctx.player; p.teleport([v.pos.x, v.pos.y + 0.1, v.pos.z + 1.6], Math.PI); return 1`); await sleep(700);
  await pg.keyboard.press('Enter'); await sleep(1500); await shot('isles_02_talk_vellum');
  for (let i = 0; i < 6; i++) { await pg.keyboard.press('Enter'); await sleep(700); } await sleep(800); await shot('isles_03_quest');
  log('isles quest: ' + await info(`return app.world.ctx.kits.rpg.questState('fold_mp_torn_page')`));
  await tp(-10, 1.2, 0, -90); await sleep(2000); await shot('isles_04_wax_seal_door');
  await tp(30, 1.2, 0, 90); await sleep(2000); await shot('isles_05_east_isle');
  await tp(0, 1.2, 37, 0); await sleep(2000); await shot('isles_06_north_crane_screen');
  await tp(0, 1.2, -8, 180); await sleep(2000); await shot('isles_07_valley');
  await info(`app.world.ctx.signals.set('A', true); app.world.ctx.signals.set('B', true); app.world.ctx.signals.set('C', true); return 1`); await sleep(2500); await shot('isles_08_valley_folded');
  await tp(0, 1.2, -46, 180); await sleep(2000); await shot('isles_09_dojo_ring');
  await tp(-38, 1.2, 4, 180); await sleep(2000); await shot('isles_10_mural');
  await tp(0, 1.2, -70, 180); await sleep(2500); await shot('isles_11_court');
  await pg.evaluate(() => app.exitPlay?.()); await sleep(1200);
  // ---- 3. Origami Overpass
  await play('Origami_Overpass');
  await sleep(1500); await shot('kart_01_grid');
  await sleep(3000); await shot('kart_02_intro');
  const raceState = () => info(`return app.world.ctx.race?.state || app.world.ctx.kits?.kart?.race?.state || 'none'`);
  for (let i = 0; i < 60 && (await raceState()) === 'intro'; i++) await sleep(500);
  await sleep(600); await shot('kart_03_countdown'); log('kart race state after intro: ' + await raceState());
  for (let i = 0; i < 40 && (await raceState()) === 'countdown'; i++) await sleep(250);
  log('kart race state: ' + await raceState()); await hold('KeyW', 4000); await shot('kart_04_drive');
  await pg.keyboard.down('KeyW'); await sleep(2500); await pg.keyboard.down('KeyD'); await sleep(1200); await pg.keyboard.up('KeyD'); await sleep(2500); await pg.keyboard.up('KeyW'); await shot('kart_05_drive');
  log('kart: ' + await info(`const m = app.world.ctx.player.mounted; return JSON.stringify({ mounted: m?.part?.type || m?.constructor?.name || null, pos: app.world.ctx.player.pos.toArray().map((v) => +v.toFixed(1)) })`));
  await pg.evaluate(() => app.exitPlay?.()); await sleep(800);
} catch (e) { errors.push('[harness] ' + (e?.stack || e)); }
for (const e of errors) log(e);
await app.close();
process.exit(errors.length ? 1 : 0);
