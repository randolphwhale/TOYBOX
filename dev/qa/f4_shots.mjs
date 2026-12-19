// F4: real-build screenshots (puppeteer, 1280x720) for the physics fix round.
//   node dev/qa/f4_shots.mjs [--dist /tmp/f4/dist] [--build] [--out /tmp/f4/shots] [--json]
// 1. Wall Ledge: the hero runs (and long-jumps) into the wall behind the shelf from the front and from the shelf itself; the
//    shots show it stopped flush against the face, and the run asserts it never ends up inside or behind the wall.
// 2. Water tubes: arch / spiral / loop / S-curve / zigzag at Turns 1 vs 3+ side by side, to show what Turns does.
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt } from './lib.mjs';

const OUT = opt('out', '/tmp/f4/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'f4_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
const P = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ type, pos, rot: 0, yaw, scale, props });
const level = (name, parts) => ({ version: 1, name, settings: { sky: 'day' }, parts: parts.map((p, i) => ({ id: 'f' + i, ...p })) });

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shot = async (n) => { await sleep(300); await pg.screenshot({ path: `${OUT}/${n}.png` }); log('  shot ' + n); };
const cam = (pos, look) => pg.evaluate((pos, look) => {
  const w = app.world; if (!w) return false;
  if (!w.__camFrozen) { w.__camFrozen = true; w.__camUpd = w.camera.update; w.camera.update = () => {}; }
  app.camera.position.set(...pos); app.camera.lookAt(...look); app.camera.updateMatrixWorld(); return true;
}, pos, look);
const unfreeze = () => pg.evaluate(() => { const w = app.world; if (w?.__camFrozen) { w.camera.update = w.__camUpd; w.__camFrozen = false; } });
const key = async (k, ms) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); };
try {
  // ---------------------------------------------------------------- 1. Wall Ledge
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), level('F4 ledge', [
    P('start', [0, 0, 9], [1, 1, 1], {}, 180), P('ground_slab', [0, -1, 0], [3, 1, 3]),
    P('shape_ledge', [0, 0, 0], [2, 1, 1.5], {}), P('shape_ledge', [8, 0, 0], [1, 1, 1], { style: 'brick' }, 25),
  ]));
  await sleep(1500); await pg.keyboard.press('Enter'); await sleep(300);
  const pose = () => pg.evaluate(() => { const p = app.world.player; return { x: p.pos.x, y: p.pos.y, z: p.pos.z, s: p.state }; });
  const place = (x, y, z, yaw) => pg.evaluate((x, y, z, yaw) => { const p = app.world.player; p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.yaw = yaw; p.body.grounded = false; }, x, y, z, yaw);
  // (a) run straight at the wall from the front, under the shelf
  await place(0, 0.05, 6, Math.PI); await sleep(300);
  await key('w', 3500);
  let p = await pose(); log('  after run at the wall', JSON.stringify(p));
  if (p.z < -0.3 + 0.4 - 0.05) bad(`hero went into / through the wall (z ${p.z.toFixed(2)}; face at -0.30)`);
  await cam([4.5, 2.2, 4.2], [0, 1.2, -0.3]); await shot('01_ledge_run_into_wall');
  // (b) slanted run + jumps into it
  await pg.evaluate(() => { const w = app.world; w.__camFrozen = false; });
  await place(2.4, 0.05, 6, Math.PI + 0.5); await sleep(200);
  await pg.keyboard.down('w'); await pg.keyboard.down('a');
  for (let k = 0; k < 6; k++) { await key(' ', 220); await sleep(450); }
  await pg.keyboard.up('w'); await pg.keyboard.up('a'); await sleep(400);
  p = await pose(); log('  after slanted jumps', JSON.stringify(p));
  if (p.z < -0.3 + 0.4 - 0.05 && p.y < 3.9 && Math.abs(p.x) < 3) bad(`slanted jumps ended inside / behind the wall (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
  await cam([-5, 3.5, 5], [0, 1.6, -0.3]); await shot('02_ledge_slanted_jumps');
  // (c) on the shelf, running into the wall
  await unfreeze();
  await place(0.5, 2.25, 1.2, Math.PI); await sleep(300);
  await key('w', 2500);
  p = await pose(); log('  on the shelf into the wall', JSON.stringify(p));
  if (p.z < -0.3 + 0.4 - 0.05 && p.y < 3.9) bad(`ran through the wall from the shelf (z ${p.z.toFixed(2)}, y ${p.y.toFixed(2)})`);
  await cam([4.5, 4.4, 4.5], [0, 2.6, -0.3]); await shot('03_ledge_on_shelf');
  // (d) from behind
  await unfreeze();
  await place(0, 0.05, -5, 0); await sleep(300); await key('s', 3500); // camera still looks toward -Z: back toward the wall
  p = await pose(); log('  from behind', JSON.stringify(p));
  if (p.z > -1.5 - 0.4 + 0.05) bad(`went through from behind (z ${p.z.toFixed(2)})`);
  await cam([4, 2.2, -6], [0, 1.4, -1.6]); await shot('04_ledge_from_behind');

  // ---------------------------------------------------------------- 2. water tube turns
  await pg.evaluate(() => app.exitPlay()); await sleep(800);
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), level('F4 tubes', [
    P('start', [0, 0, 40]), P('ground_slab', [0, -1, 0], [12, 1, 12]),
    P('water_tube', [-30, 0, 0], [1, 1, 1], { preset: 'spiral', turns: 1, span: 10, rise: 4, radius: 1.2 }),
    P('water_tube', [-14, 0, 0], [1, 1, 1], { preset: 'spiral', turns: 4, span: 10, rise: 4, radius: 1.2 }),
    P('water_tube', [4, 0, 0], [1, 1, 1], { preset: 'arch', turns: 1, span: 14, rise: 5, radius: 1.2 }),
    P('water_tube', [14, 0, 0], [1, 1, 1], { preset: 'arch', turns: 3, span: 14, rise: 5, radius: 1.2 }),
    P('water_tube', [30, 0, 0], [1, 1, 1], { preset: 'loop', turns: 3, span: 14, rise: 6, radius: 1.2 }),
    P('water_tube', [-22, 0, -26], [1, 1, 1], { preset: 'scurve', turns: 1, span: 16, rise: 0, radius: 1.2 }),
    P('water_tube', [-8, 0, -26], [1, 1, 1], { preset: 'scurve', turns: 3, span: 16, rise: 0, radius: 1.2 }),
    P('water_tube', [10, 0, -26], [1, 1, 1], { preset: 'zigzag', turns: 2, span: 16, rise: 2, radius: 1.2 }),
    P('water_tube', [24, 0, -26], [1, 1, 1], { preset: 'zigzag', turns: 6, span: 16, rise: 2, radius: 1.2 }),
  ]));
  await sleep(1800); await pg.keyboard.press('Enter'); await sleep(300);
  await cam([-22, 10, 26], [-22, 6, 0]); await shot('05_tube_spiral_turns_1_vs_4');
  await cam([9, 9, 24], [9, 3, 0]); await shot('06_tube_arch_turns_1_vs_3');
  await cam([44, 10, 16], [30, 4, 0]); await shot('07_tube_loop_turns_3');
  await cam([0, 30, 0], [0, 0, -26]); await shot('08_tube_scurve_zigzag_top');
  const n = await pg.evaluate(() => { let k = 0; for (const c of app.world?.col?.all || []) if (c.flags.water) k++; return k; });
  log('  water swim spheres', n); if (n < 200) bad('water tubes not all built: ' + n + ' swim spheres');
} catch (e) { bad('exception ' + e.message); }
if (app.errors.length) { bad('page errors: ' + app.errors.slice(0, 3).join(' | ')); }
res.summary = `${res.offenders.length} problems; shots in ${OUT}`;
await app.close();
finish(res);
