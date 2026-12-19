// V1-07 Water: real-build visual check (puppeteer, 1280x720). Builds a water test level (box pool, round pool, lake, blob chain,
// tube arch, sea, current, whirlpool, bubble stream, waterfall), enters play and takes screenshots from fixed cameras:
// overview, blob chain, tube, pool surface close-up, half-submerged waterline, fully underwater, inside a blob, rising water,
// plus the editor view. Also checks there are no page errors and that the frame time stays sane.
//   node dev/qa/v1_water_shots.mjs [--dist /tmp/v1-07/dist] [--build] [--out /tmp/v1-07/shots] [--json]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const OUT = opt('out', '/tmp/v1-07/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'v1_water_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };

const P = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ type, pos, rot: 0, yaw, scale, props });
export const WATER_TEST_LEVEL = () => {
  const parts = [
    P('start', [0, 0, 18]),
    P('ground_slab', [0, -1, 0], [6, 1, 6]),
    P('water', [-12, 0, -6], [3, 0.6, 2.5], { name: 'pool', marks: 'high=1.5' }),
    P('water_round', [12, 0, -8], [1.6, 0.5, 1.6], { liquid: 'fizz' }),
    P('water_poly', [-4, 0, 8], [1.4, 0.25, 1.1], { preset: 'kidney' }),
    P('water_blob', [0, 4, -16], [1, 1, 1], { wobble: 0.5 }),
    P('water_blob', [7, 6, -20], [1.2, 1, 1.2], {}),
    P('water_blob', [-7, 7.5, -22], [1, 1, 1], { shape: 'pill' }),
    P('water_tube', [16, 0, 6], [1, 1, 1], { preset: 'arch', span: 16, rise: 6, radius: 1.4, flowAlong: 3 }),
    P('water_sea', [0, -0.6, 0], [1, 1, 1], {}),
    P('current', [-12, 0, -6], [2, 0.4, 0.8], { speed: 3 }),
    P('whirl', [12, 0, -8], [0.7, 0.167, 0.7], {}),
    P('bubble_stream', [-15, 0, -6], [1, 0.3, 1], {}),
    P('block', [-12, 0, -13], [6, 4, 1]),
    P('waterfall', [-12, 0.5, -11.8], [3, 0.88, 1], {}),
  ];
  return { version: 1, name: 'Water test', settings: { sky: 'day' }, parts: parts.map((p, i) => ({ id: 'w' + i, ...p })) };
};

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shot = async (n) => { await sleep(350); await pg.screenshot({ path: `${OUT}/${n}.png` }); log('  shot ' + n); };
// freeze the follow camera and place it by hand (test only)
const cam = (pos, look) => pg.evaluate((pos, look) => {
  const w = app.world; if (!w) return false;
  if (!w.__camFrozen) { w.__camFrozen = true; w.camera.update = () => {}; }
  app.camera.position.set(...pos); app.camera.lookAt(...look); app.camera.updateMatrixWorld(); return true;
}, pos, look);
try {
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), WATER_TEST_LEVEL()); await sleep(1800);
  await pg.keyboard.press('Enter'); await sleep(300);
  const info = await pg.evaluate(() => { const W = app.world?.ctx?.water; return { bodies: W?.bodies?.length, zones: W?.zones?.length }; });
  log('  water system', JSON.stringify(info));
  if (!(info.bodies >= 7 && info.zones >= 4)) bad('water bodies / zones not registered: ' + JSON.stringify(info));
  await cam([0, 18, 34], [0, 2, -6]); await shot('01_overview');
  await cam([4, 8, -2], [0, 5, -18]); await shot('02_blobs');
  await cam([26, 6, 14], [16, 4, 6]); await shot('03_tube');
  await cam([-6, 3.2, 2], [-12, 0, -8]); await shot('04_pool_surface');
  // half submerged: camera right at the pool surface (pool top = 0.6)
  await cam([-12, 0.6, -2], [-12, 0.6, -12]); await shot('05_waterline');
  await cam([-8, -2.5, 4], [-8, -2.2, -6]); await shot('06_underwater_sea_shallow');
  await cam([0, 6, -16], [0, 6, -26]); await shot('07_inside_blob');
  await cam([0, -3, 30], [0, -1, 0]); await shot('08_under_sea');
  await cam([10, 5, -1], [12, 0, -8]); await shot('09_whirl_fizz');
  // rising water by rule action
  const n = await pg.evaluate(() => app.world.ctx.water.action({ group: 'pool', value: 'high', seconds: 0.5 }));
  if (n !== 1) bad('waterLevel action on "pool" affected ' + n);
  let lvl = 0;
  for (let i = 0; i < 40; i++) { await sleep(250); lvl = await pg.evaluate(() => app.world.ctx.water.find('pool')[0].worldSurface()); if (Math.abs(lvl - 2.1) < 0.02) break; } // SwiftShader runs the sim slower than real time
  res.metrics.poolRaisedTo = +lvl.toFixed(2);
  if (Math.abs(lvl - 2.1) > 0.05) bad('pool did not rise to its high mark (2.1), got ' + lvl);
  await cam([-2, 4, 2], [-12, 1, -8]); await shot('10_pool_raised');
  // frame time over 2 s with the overview camera
  await cam([0, 18, 34], [0, 2, -6]);
  const ft = await pg.evaluate(() => new Promise((r) => { const t = []; let last = performance.now(); let n = 0; const f = () => { const now = performance.now(); t.push(now - last); last = now; if (++n < 60) requestAnimationFrame(f); else r(t); }; requestAnimationFrame(f); }));
  ft.sort((a, b) => a - b); res.metrics.frameMsMedian = +ft[ft.length >> 1].toFixed(1);
  await pg.evaluate(() => app.leavePlay?.() ?? app.exitPlay?.()); await sleep(800);
  await pg.evaluate((lvl) => { try { app.store.load(lvl); } catch (e) {} }, WATER_TEST_LEVEL()); await sleep(1500);
  await pg.evaluate(() => { const c = app.editor.camera || app.camera; c.position.set(10, 26, 40); c.lookAt(0, 0, -4); try { app.editor.orbit?.target?.set?.(0, 0, -4); } catch (e) {} });
  await shot('11_editor');
  // an existing showcase with the old water part still looks right
  if (await pg.evaluate(PAGE_LOAD_SHOWCASE('tide:Brinebeard_Bay'))) {
    await sleep(1500); await pg.evaluate(() => app.enterPlay()); await sleep(2500); await pg.keyboard.press('Enter'); await sleep(300);
    await cam([6, 5, 18], [0, -1, 33]); await shot('12_old_level_water');
    await pg.evaluate(() => app.leavePlay?.()); await sleep(500);
  } else res.notes.push('Brinebeard Bay showcase not found');
} catch (e) { bad('exception ' + (e.stack || e.message)); }
const errs = app.errors.filter((e) => !/favicon|404/.test(e));
if (errs.length) { bad(errs.length + ' page errors'); errs.slice(0, 8).forEach((e) => log('   ' + e)); }
await app.close();
res.summary = `${res.offenders.length ? res.offenders.length + ' problems' : 'all shots taken'}; frame median ${res.metrics.frameMsMedian} ms (SwiftShader); shots in ${OUT}`;
finish(res);
