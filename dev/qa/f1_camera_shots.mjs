// Fix stream F1 (Camera): real-build visual check of the occlusion redesign (puppeteer, 1280x720). The hero is driven
// with real key presses; every frame is the rig's own. An "occlusion gym" (all statically batched, like real levels):
// pillar, giant wall behind the hero, bridge, tree / fence / lamp posts, roofed corridor, interior room, thick cliff.
// Each shot logs the rig state (lens distance, dither gate, occluded, indoor). Fails on page errors, on a lens pulled in
// front of a between-occluder, or on a lens closer than 2 m outside a room.
//   node dev/qa/f1_camera_shots.mjs [--dist /tmp/f1/dist] [--build] [--out /tmp/f1/shots] [--json]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const OUT = opt('out', '/tmp/f1/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'f1_camera_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };

// ('block' is 2 x 1 x 2 m at scale 1, bottom-centre origin)
const P = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ type, pos, rot: 0, yaw, scale, props });
export const OCCLUSION_GYM = () => {
  const parts = [P('start', [0, 0, 0]), P('grass_block', [0, -1, 40], [60, 1, 60])];
  parts.push(P('pillar', [0, 0, 8], [2, 2, 2]), P('block', [6, 0, 9], [0.8, 7, 0.8]));                          // A: pillars at z 8
  parts.push(P('block', [-20, 0, 6], [12, 12, 0.3]));                                                             // B: giant wall
  parts.push(P('block', [20, 3.2, 10], [4, 0.5, 8]), P('block', [16, 0, 6], [0.4, 3.2, 0.4]), P('block', [24, 0, 6], [0.4, 3.2, 0.4]), P('block', [16, 0, 14], [0.4, 3.2, 0.4]), P('block', [24, 0, 14], [0.4, 3.2, 0.4])); // C: bridge
  for (let i = 0; i < 4; i++) parts.push(P('tree', [-6 + i * 3.2, 0, 26 + (i % 2) * 1.5]));                       // D: trees, fence, lamps
  parts.push(P('fence', [-1, 0, 30], [3, 1, 1]), P('lamp_post', [3, 0, 29]), P('lamp_post', [-4, 0, 29.5]));
  parts.push(P('block', [21.3, 0, 40], [0.3, 4, 10]), P('block', [18.7, 0, 40], [0.3, 4, 10]), P('block', [20, 4, 40], [1.6, 0.4, 10])); // E: corridor
  // F: room 12 x 5 x 12 with a door on the south side, at (-20, 0, 40)
  parts.push(P('block', [-20, 0, 46], [6.3, 5, 0.3]), P('block', [-24, 0, 34], [2.3, 5, 0.3]), P('block', [-16, 0, 34], [2.3, 5, 0.3]), P('block', [-14, 0, 40], [0.3, 5, 6]), P('block', [-26, 0, 40], [0.3, 5, 6]), P('block', [-20, 5, 40], [6.3, 0.5, 6.3]));
  parts.push(P('block', [0, 0, 62], [12, 14, 6]));                                                                // G: cliff (z 56..68)
  return { version: 1, name: 'Occlusion gym', settings: { sky: 'day' }, parts: parts.map((p, i) => ({ id: 'o' + i, ...p })) };
};

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shots = [];
const shot = async (n, note = '') => { await sleep(150); const f = `${OUT}/${n}.png`; await pg.screenshot({ path: f }); shots.push(f); log('  shot ' + n + (note ? '  ' + note : '')); };
const simWait = async (sec) => { const t0 = await pg.evaluate(() => app.world.ctx.time || 0); const end = Date.now() + 40000;
  while (Date.now() < end) { const t = await pg.evaluate(() => app.world.ctx.time || 0); if (t - t0 >= sec) return true; await sleep(50); } return false; };
// hold: pin the view as if the player had just aimed it (manual look; auto-align waits 2.5 s) -- off for the cliff shot,
// where the rig must find a view by itself
const place = (pos, yawDeg, camYawDeg = yawDeg, hold = true) => pg.evaluate((pos, yawDeg, camYawDeg, hold) => {
  const w = app.world, p = w.player, y = (yawDeg * Math.PI) / 180, r = w.camera.rig;
  p.teleport ? p.teleport(pos, y) : p.pos.set(...pos); p.vel.set(0, 0, 0); p.yaw = y;
  r.yaw = (camYawDeg * Math.PI) / 180; w.camera.snapBehind(); r.yaw = (camYawDeg * Math.PI) / 180; if (hold) r.manualT = 0; else r.manualT = 99; return true;
}, pos, yawDeg, camYawDeg, hold);
const state = () => pg.evaluate(() => { const r = app.world.camera.rig, p = app.world.player, c = app.world.camera.camera.position;
  const chest = p.pos.clone(); chest.y += 1;
  return { hero: p.pos.toArray().map((v) => +v.toFixed(1)), cam: c.toArray().map((v) => +v.toFixed(1)), yaw: +(r.yaw * 57.3).toFixed(0), pitch: +(r.pitchEff * 57.3).toFixed(0), clip: +r.clipDist.toFixed(2), want: +(r._desiredDist || 0).toFixed(1),
    lens: +c.distanceTo(chest).toFixed(2), gate: +r.fade.k.toFixed(2), occluded: r.occluded, indoor: r.indoor, lift: +r.lensLift.toFixed(2), sil: p.model?.silhouette?.count || 0, rays: r.stats.rays, ms: +r.stats.ms.toFixed(2) }; });
const hold = async (keys, sec) => { for (const k of keys) await pg.keyboard.down(k); await simWait(sec); for (const k of keys) await pg.keyboard.up(k); };

try {
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), OCCLUSION_GYM()); await sleep(2000);
  await pg.keyboard.press('Enter'); await sleep(300);
  // A. pillar between lens and hero: the hero walks behind it; the lens keeps its distance, the pillar is stippled
  await place([0, 0, 11.5], 0, 0); await simWait(0.6);
  let s = await state(); await shot('01_pillar_dither', JSON.stringify(s));
  if (s.clip < 0.9 * s.want) bad('pillar: lens pulled in to ' + s.clip);
  await place([5, 0, 11], 180, 0); await hold(['KeyD'], 0.5); s = await state(); await shot('02_pillar_walk_past', JSON.stringify(s));
  // B. giant wall right behind the hero: lens beyond it, the wall dithered around the hero, silhouette
  await place([-20, 0, 7.2], 0, 0); await simWait(0.8);
  s = await state(); await shot('03_giant_wall_behind', JSON.stringify(s));
  if (s.lens < 2) bad('giant wall: lens crowds the hero ' + s.lens);
  // C. under the bridge
  await place([20, 0, 6], 0, 0); await hold(['KeyW'], 0.6); s = await state(); await shot('04_under_bridge', JSON.stringify(s));
  if (s.clip < 0.9 * s.want) bad('bridge: lens pulled in to ' + s.clip);
  // D. trees / fence / lamp posts between
  await place([-1, 0, 32], 0, 0); await simWait(0.6); s = await state(); await shot('05_trees_fence', JSON.stringify(s));
  // E. roofed corridor: orbit the camera into the walls with the look keys
  await place([20, 0, 36], 0, 0); await hold(['KeyW'], 0.5); s = await state(); await shot('06_corridor_inside', JSON.stringify(s));
  await hold(['ArrowLeft'], 0.6); await simWait(0.3); s = await state(); await shot('07_corridor_orbit_walls', JSON.stringify(s));
  if (s.lens < 1.5) bad('corridor: lens crowds the hero ' + s.lens);
  // F. interior room: lens in front of the far wall (inside), then hero backed against the south wall (look through)
  await place([-17, 0, 42], 0, 0); await simWait(0.8); s = await state(); await shot('08_room_inside', JSON.stringify(s));
  await place([-17, 0, 35], 0, 0); await simWait(0.8); s = await state(); await shot('09_room_back_to_wall', JSON.stringify(s));
  if (s.lens < 2) bad('room: lens crowds the hero ' + s.lens);
  // G. thick cliff behind: the rig turns / raises instead of zooming into the hero's back
  await place([0, 0, 54.5], 180, 180, false); await simWait(2); s = await state(); await shot('10_cliff_behind', JSON.stringify(s));
  if (s.lens < 2) bad('cliff: lens crowds the hero ' + s.lens);
  // showcases with real content
  for (const [key, name, sec] of [['realm:Emberhold:_The_Ember_Crown', '11_emberhold', 2.2], ['hubShowcase:The_Attic', '12_attic', 1.6], ['gloom:Gloomwick_Hollow:_Lanterns_&_the_Veil', '13_gloom', 2.5]]) {
    const okLoad = await pg.evaluate(PAGE_LOAD_SHOWCASE(key)); if (!okLoad) { res.notes.push('showcase not found ' + key); continue; }
    await sleep(1500); await pg.evaluate(() => app.enterPlay?.()); await sleep(2500); await pg.keyboard.press('Enter');
    await pg.keyboard.down('KeyW'); await simWait(sec); await pg.keyboard.up('KeyW'); await simWait(0.3);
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
