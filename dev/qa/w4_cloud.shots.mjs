// Wave 4 stream w4_cloud: visual check of the three new cloud showcases in the real build at 1280x720. Each level is loaded
// from the Worlds list, played (keys held), and shot at a few points of interest. Reports page errors.
// Usage: node dev/qa/w4_cloud.shots.mjs [--dist /tmp/w4_cloud/dist] [--out /tmp/w4_cloud/shots]
import fs from 'fs';
import path from 'path';
import { puppeteer, serve, sleep, opt, log, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const ONLY = (opt('only', '') || '').split(',').filter(Boolean); const want = (k) => !ONLY.length || ONLY.includes(k);
const dist = opt('dist', '/tmp/w4_cloud/dist'); const out = opt('out', '/tmp/w4_cloud/shots'); fs.mkdirSync(out, { recursive: true });
async function boot() {
  const pp = await puppeteer(); const { srv, url } = serve(dist);
  const b = await pp.launch({ headless: 'shell', protocolTimeout: 600000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 }); pg.setDefaultTimeout(300000); pg.setDefaultNavigationTimeout(300000);
  const errors = []; pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200))); pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  await pg.goto(url, { waitUntil: 'domcontentloaded' });
  try { await pg.waitForFunction(() => !!window.app?.editor, { timeout: 1200000, polling: 2000 }); } catch (e) { log('boot failed; page errors:\n  ' + errors.join('\n  ')); throw e; }
  await sleep(800); await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  return { pg, errors, async close() { try { await b.close(); } catch (e) {} srv.close(); } };
}
log('booting'); const A = await boot(); const { pg } = A; log('booted');
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = async (name) => { const f = path.join(out, name + '.png'); await pg.screenshot({ path: f }); log('shot ' + f); return f; };
const hold = async (k, ms) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); };
async function play(key) {
  log('load ' + key);
  if (await ev(() => app.mode === 'play')) { await ev(() => app.exitPlay()); await sleep(1500); }
  const ok = await ev(PAGE_LOAD_SHOWCASE(key)); if (!ok) { log('missing showcase ' + key); return false; }
  log('loaded ' + ok); await sleep(1500); await ev(() => app.editor.play()); log('play pressed');
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 240000, polling: 1000 });
  await sleep(2000); return true;
}
const tp = (x, y, z, yaw = 0) => ev((a) => { const p = app.world.ctx.player; p.pos.set(a[0], a[1], a[2]); p.vel.set(0, 0, 0); p.yaw = a[3]; try { app.world.ctx.camera?.snap?.(); } catch (e) {} }, [x, y, z, yaw]);
const state = () => ev(() => { const p = app.world.ctx.player; return { pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), hp: p.hp, suit: p.suit?.id || null }; });

// 1. Cadet Trial: Crosswind
if (want('crosswind') && await play('cloud:Cadet_Trial:_Crosswind')) {
  await shot('crosswind_00_start');
  await hold('KeyW', 2500); await shot('crosswind_01_running');
  await tp(0, 0.3, 27.5); await sleep(1500); await shot('crosswind_02_swabber_skippers');
  await tp(0, 0.3, 50); await sleep(2500); await shot('crosswind_03_thunderhead_semaphore');
  await tp(0, 4.3, 73); await sleep(2000); await shot('crosswind_04_rats_propeller');
  await tp(0, 4.3, 93); await sleep(2500); await shot('crosswind_05_anvil_squall');
  await tp(0, 4.3, 105); await sleep(2500); await shot('crosswind_06_battery_weathercock');
  log('crosswind', JSON.stringify(await state()));
}
// 2. The Archipelago Above
if (want('archipelago') && await play('cloud:The_Archipelago_Above')) {
  await shot('archipelago_00_academy');
  await hold('KeyW', 1500); await shot('archipelago_01_walk');
  await ev(() => { const q = app.world.ctx.kits?.quest; q?.grant?.('cloud_galecape'); });
  await tp(-16, 0.3, 0, -Math.PI / 2); await sleep(1500); await shot('archipelago_02_gale_door_open');
  await tp(38, 0.3, -6, 0); await sleep(1500); await shot('archipelago_03_garden_clouds');
  await tp(18, 0.3, -30, Math.PI); await sleep(4000); await shot('archipelago_04_petrel_convoy');
  await tp(52, 0.3, 22, 0); await sleep(12000); await shot('archipelago_05_exam_trial1');
  await tp(0, -11.7, -40, Math.PI); await sleep(2000); await shot('archipelago_06_undercloud_wreck');
  log('archipelago', JSON.stringify(await state()), JSON.stringify(await ev(() => ({ rpg: !!app.world.ctx.kits?.rpg, quest: !!app.world.ctx.kits?.quest, owned: app.world.ctx.kits?.quest?.owned?.() }))));
}
// 3. Jetstream Jubilee (kart)
if (want('jubilee') && await play('cloud:Cloudcastle_Cadets:_Jetstream_Jubilee')) {
  await shot('jubilee_00_start');
  await ev(() => { const R = app.world.ctx.kits?.kart?.race; if (R) { R.opts.intro = false; R.start(); } });
  await sleep(4000); await pg.keyboard.down('KeyW'); await sleep(6000); await shot('jubilee_01_racing'); await sleep(6000); await shot('jubilee_02_racing'); await pg.keyboard.up('KeyW');
  log('jubilee', JSON.stringify(await ev(() => { const R = app.world.ctx.kits?.kart?.race; return { racers: R?.racers?.length, state: R?.state, lap: R?.racers?.find((r) => r.isPlayer)?.lap }; })));
}
const errs = A.errors.filter((e) => !/favicon|404/.test(e));
log(`w4_cloud.shots: ${fs.readdirSync(out).length} shots in ${out}; page errors ${errs.length}`); for (const e of errs.slice(0, 12)) log('  ' + e);
await A.close();
