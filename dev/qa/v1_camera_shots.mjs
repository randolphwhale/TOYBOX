// V1-01 Camera: real-build visual check (puppeteer, 1280x720). The camera is NOT frozen: the hero is driven with real key
// presses (W / Space, arrow-key orbit) and every frame is the rig's own. Builds a camera gym (pole forest + fence for the
// thin-occluder fade, a wall to back into, a low beam to walk under, a side2d / topdown / fixed / hintYaw cam_volume each),
// photographs each situation, an editor view of the cam_volume gizmos, and two showcases. Fails on page errors.
//   node dev/qa/v1_camera_shots.mjs [--dist /tmp/V1-01/dist] [--build] [--out /tmp/V1-01/shots] [--json]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const OUT = opt('out', '/tmp/V1-01/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'v1_camera_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };

const P = (type, pos, props = {}, yaw = 0, scale = [1, 1, 1]) => ({ type, pos, rot: 0, yaw, scale, props });
export const CAMERA_GYM = () => {
  const parts = [P('start', [0, 0, 0]), P('ground_slab', [0, -1, 20], {}, 0, [14, 1, 14])];
  // pole forest + a fence line (thin occluders: dither fade, no pumping)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) parts.push(P('lamp_post', [-18 + j * 3.5, 0, 6 + i * 4]));
  for (let i = 0; i < 6; i++) parts.push(P('tree', [-30 + (i % 2) * 4, 0, 4 + i * 5]));
  parts.push(P('fence', [-12, 0, 24], {}, 0, [4, 1, 1]));
  // a tall wall to back into (pull-in + standoff) and a low beam to run under (occlusion tilt / sight clamp)
  parts.push(P('block', [14, 0, 12], {}, 0, [6, 4, 0.5]));
  parts.push(P('block', [4, 2.6, 22], {}, 0, [3, 0.3, 0.6]), P('block', [1.4, 0, 22], {}, 0, [0.3, 1.3, 0.3]), P('block', [6.6, 0, 22], {}, 0, [0.3, 1.3, 0.3]));
  // authored shots
  parts.push(P('cam_volume', [0, 0, 44], { name: 'side', mode: 'side2d', yaw: 90, blend: 0.6 }, 0, [1.5, 1, 1.5]));
  parts.push(P('cam_volume', [22, 0, 44], { name: 'lid', mode: 'topdown', blend: 0.8 }, 0, [1.5, 1, 1.5]));
  for (const [x, z] of [[16, 40], [19, 44], [25, 40], [28, 44], [17, 48], [27, 48]]) parts.push(P('block', [x, 0, z], {}, 0, [0.3, 0.8, 1.6]));
  parts.push(P('cam_volume', [-22, 0, 44], { name: 'stage', mode: 'fixed', camX: 8, camY: 7, camZ: -9, blend: 0.8 }, 0, [1.5, 1, 1.5]));
  parts.push(P('cam_volume', [0, 0, 64], { name: 'guide', mode: 'hintYaw', yaw: -60, strength: 0.9 }, 0, [1.5, 1, 1.5]));
  parts.push(P('tower', [-30, 0, 70]), P('coin_ring', [0, 1, 60], { count: 10 }));
  return { version: 1, name: 'Camera gym', settings: { sky: 'day' }, parts: parts.map((p, i) => ({ id: 'k' + i, ...p })) };
};

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shots = [];
const shot = async (n, note = '') => { await sleep(150); const f = `${OUT}/${n}.png`; await pg.screenshot({ path: f }); shots.push(f); log('  shot ' + n + (note ? '  ' + note : '')); };
// the swiftshader page runs below real time: wait for SIM time
const simWait = async (sec) => { const t0 = await pg.evaluate(() => app.world.ctx.time || 0); const end = Date.now() + 40000;
  while (Date.now() < end) { const t = await pg.evaluate(() => app.world.ctx.time || 0); if (t - t0 >= sec) return true; await sleep(50); } return false; };
const place = (pos, yawDeg) => pg.evaluate((pos, yawDeg) => {
  const w = app.world, p = w.player, y = (yawDeg * Math.PI) / 180;
  p.teleport ? p.teleport(pos, y) : p.pos.set(...pos); p.vel.set(0, 0, 0); p.yaw = y;
  w.camera.rig.yaw = y; w.camera.snapBehind(); return true;
}, pos, yawDeg);
const state = () => pg.evaluate(() => { const r = app.world.camera.rig, p = app.world.player, c = app.world.camera.camera.position;
  return { hero: p.pos.toArray().map((v) => +v.toFixed(2)), cam: c.toArray().map((v) => +v.toFixed(2)), yaw: +(r.yaw * 57.3).toFixed(1), pitch: +(r.pitchEff * 57.3).toFixed(1), clip: +r.clipDist.toFixed(2),
    faded: r.fade.count ?? 0, ndc: (() => { const v = p.pos.clone(); v.y += 1; v.project(app.world.camera.camera); return [+v.x.toFixed(2), +v.y.toFixed(2)]; })(), costume: p.costume?.id || p.costumeId || null, top: r.topHint()?.mode || null, rays: r.stats.rays, ms: +r.stats.ms.toFixed(3), occ: +(r.occPitch * 57.3).toFixed(1) }; });
const hold = async (keys, sec) => { for (const k of keys) await pg.keyboard.down(k); await simWait(sec); for (const k of keys) await pg.keyboard.up(k); };

try {
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), CAMERA_GYM()); await sleep(2000);
  await pg.keyboard.press('Enter'); await sleep(300);
  // 1. default framing, standing
  await place([0, 0, 2], 0); await simWait(0.8); await shot('01_follow_idle', JSON.stringify(await state()));
  // 2. run forward + jump: ground line holds, look-ahead
  await pg.keyboard.down('KeyW'); await simWait(0.5); await pg.keyboard.press('Space'); await simWait(0.3);
  await shot('02_run_jump', JSON.stringify(await state())); await simWait(0.6); await pg.keyboard.up('KeyW');
  // 3. pole forest: camera behind lamp posts, they dither instead of pulling the lens in
  await place([-14.5, 0, 12], 0); await simWait(0.4); await hold(['KeyW'], 0.9);
  const s3 = await state(); await shot('03_pole_forest_fade', JSON.stringify(s3));
  if (s3.clip < 4) res.notes.push('pole forest: lens pulled in to ' + s3.clip + ' m');
  // 4. back against the wall, orbit toward it with the look-left key: pull-in + standoff, never through
  await place([14, 0, 10.6], 0); await simWait(0.3); await hold(['ArrowLeft'], 0.8); await simWait(0.3);
  const s4 = await state(); await shot('04_wall_pull_in', JSON.stringify(s4));
  if (s4.cam[2] > 11.9 && s4.cam[2] < 12.5 && Math.abs(s4.cam[0] - 14) < 6) bad('camera inside the wall: ' + JSON.stringify(s4.cam));
  await simWait(1.2); const s4b = await state(); await shot('04b_wall_settled', JSON.stringify(s4b));
  if (s4b.cam[2] > 11.4 && s4b.cam[2] < 12.6 && Math.abs(s4b.cam[0] - 14) < 6.1) bad('camera inside the wall: ' + JSON.stringify(s4b.cam));
  // 5. run under the low beam (sight clamp / tilt keep the hero in view)
  await place([4, 0, 16], 0); await simWait(0.3); await pg.keyboard.down('KeyW'); await simWait(0.55); await shot('05_low_beam', JSON.stringify(await state())); await simWait(0.4); await pg.keyboard.up('KeyW');
  // 6. side2d volume: side-on shot
  await place([0, 0, 36], 0); await simWait(0.3); await hold(['KeyW'], 1.1); await simWait(0.6);
  const s6 = await state(); await shot('06_side2d_volume', JSON.stringify(s6)); if (s6.top !== 'side2d') bad('side2d volume not active: ' + s6.top);
  // 7. topdown volume over a maze of posts
  await place([22, 0, 36], 0); await simWait(0.3); await hold(['KeyW'], 1.0); await simWait(0.8);
  const s7 = await state(); await shot('07_topdown_volume', JSON.stringify(s7)); if (s7.top !== 'topdown') bad('topdown volume not active: ' + s7.top);
  // 8. fixed stage camera
  await place([-22, 0, 36], 0); await simWait(0.3); await hold(['KeyW'], 1.0); await simWait(0.8);
  const s8 = await state(); await shot('08_fixed_volume', JSON.stringify(s8)); if (s8.top !== 'fixed') bad('fixed volume not active: ' + s8.top);
  // 9. hintYaw guide: the view turns along the arrow while running
  await place([0, 0, 56], 0); await simWait(0.3); await hold(['KeyW'], 2.2);
  const s9 = await state(); await shot('09_hintyaw_guide', JSON.stringify(s9));
  // 10. key orbit: hold look-right 0.6 s
  await place([0, 0, 2], 0); await simWait(0.5); await hold(['ArrowRight'], 0.6); await simWait(0.2); await shot('10_key_orbit', JSON.stringify(await state()));
  // 11. editor: the cam_volume gizmos
  await pg.evaluate((lvl) => { app.exitPlay?.(); app.store.load(lvl); }, CAMERA_GYM()); await sleep(2500);
  await pg.evaluate(() => { const c = app.editor?.cam; if (!c) return; const t = [0, 0, 50]; c.goalTarget.set(...t); c.target.set(...t); c.goalYaw = c.yaw = 0.5; c.goalPitch = c.pitch = 0.6; c.goalDist = c.dist = 48; app.editor.select?.([]); });
  await sleep(1800); await shot('11_editor_cam_volumes');
  // 12-13. showcases with the real rig
  for (const [key, name] of [['volleyShowcase:Net_Sports_Park', '12_volley'], ['realm:Emberhold:_The_Ember_Crown', '13_emberhold']]) {
    const okLoad = await pg.evaluate(PAGE_LOAD_SHOWCASE(key)); if (!okLoad) { res.notes.push('showcase not found ' + key); continue; }
    await sleep(1500); await pg.evaluate(() => app.enterPlay?.()); await sleep(2500); await pg.keyboard.press('Enter');
    await pg.keyboard.down('KeyW'); await simWait(1.6); await pg.keyboard.press('Space'); await simWait(0.5); await pg.keyboard.up('KeyW'); await simWait(0.3);
    await shot(name, JSON.stringify(await state()));
    await pg.evaluate(() => app.exitPlay?.()); await sleep(800);
  }
} catch (e) { bad('script: ' + (e.stack || e.message)); }
const errs = app.errors.filter((e) => !/favicon|Failed to load resource/.test(e));
if (errs.length) bad('page errors: ' + errs.slice(0, 5).join(' | '));
res.metrics = { shots: shots.length, errors: errs.length };
res.summary = `${shots.length} shots in ${OUT}, ${errs.length} page errors`;
await app.close();
finish(res);
