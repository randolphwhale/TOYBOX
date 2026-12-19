// Fix stream F5 (Camera see-through refinement + maker camera control): real-build visual check (puppeteer, 1280x720).
// Shots: a corner barely clipping the hero far from the lens (must NOT dither, silhouette only), a pillar right at the
// lens (dithers), hero close-ups (head never see-through), a secret wall (never dithers, no silhouette), camera blocker,
// photo-mode clamp, plus showcases. Each shot logs the rig state.
//   node dev/qa/f5_camera_shots.mjs [--dist /tmp/f5/dist] [--build] [--out /tmp/f5/shots] [--only name,...]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const OUT = opt('out', '/tmp/f5/shots'); fs.mkdirSync(OUT, { recursive: true });
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const want = (n) => !ONLY.length || ONLY.some((o) => n.includes(o));
const dist = ensureDist();
const res = { name: 'f5_camera_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
const P = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ type, pos, rot: 0, yaw, scale, props });
const OCCLUSION_GYM = () => {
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
const GYM = () => {
  const L = OCCLUSION_GYM();
  const add = (p) => L.parts.push({ id: 'f5_' + L.parts.length, ...p });
  // H: secret wall (never see-through) with a room behind, at x = 40
  add(P('block', [40, 0, 10], [4, 4, 0.3], { $camSolid: true }));
  add(P('block', [34, 0, 10], [2, 4, 0.3]));                       // an ordinary wall next to it, for comparison
  add(P('coin', [40, 1, 13]));
  // I: camera blocker box around a room at x = 60 (the lens can't enter it unless the hero is inside)
  add(P('cam_blocker', [60, 0, 14], [2, 1.2, 1.5]));
  add(P('block', [60, 0, 10.9], [4, 3, 0.3]));
  // J: curtains over passages at x = 80
  add(P('cam_curtain', [36, 0, -10], [1, 1, 1], { look: 'drape' }));
  add(P('cam_curtain', [41, 0, -10], [1, 1, 1], { look: 'vines' }));
  add(P('cam_curtain', [46, 0, -10], [1, 1, 1], { look: 'hedge' }));
  add(P('coin', [41, 1, -7])); add(P('coin', [36, 1, -7])); add(P('coin', [46, 1, -7]));
  return L;
};

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shots = [];
const shot = async (n, note = '', clip) => { await sleep(150); const f = `${OUT}/${n}.png`; await pg.screenshot({ path: f, ...(clip ? { clip } : {}) }); shots.push(f); log('  shot ' + n + (note ? '  ' + note : '')); };
const simWait = async (sec) => { const t0 = await pg.evaluate(() => app.world.ctx.time || 0); const end = Date.now() + 40000;
  while (Date.now() < end) { const t = await pg.evaluate(() => app.world.ctx.time || 0); if (t - t0 >= sec) return true; await sleep(50); } return false; };
const place = (pos, yawDeg, camYawDeg = yawDeg, o = {}) => pg.evaluate((pos, yawDeg, camYawDeg, o) => {
  const w = app.world, p = w.player, y = (yawDeg * Math.PI) / 180, r = w.camera.rig;
  p.teleport ? p.teleport(pos, y) : p.pos.set(...pos); p.vel.set(0, 0, 0); p.yaw = y;
  r.yaw = (camYawDeg * Math.PI) / 180; if (o.pitch != null) r.pitch = o.pitch * Math.PI / 180; if (o.zoom != null) { r.zoomDist = o.zoom; r.zoomTarget = null; }
  w.camera.snapBehind(); r.yaw = (camYawDeg * Math.PI) / 180; if (o.pitch != null) r.pitch = o.pitch * Math.PI / 180; r.manualT = 0; return true;
}, pos, yawDeg, camYawDeg, o);
const state = () => pg.evaluate(() => { const r = app.world.camera.rig, p = app.world.player, c = app.world.camera.camera.position;
  const chest = p.pos.clone(); chest.y += 1;
  return { hero: p.pos.toArray().map((v) => +v.toFixed(1)), cam: c.toArray().map((v) => +v.toFixed(1)), yaw: +(r.yaw * 57.3).toFixed(0), pitch: +(r.pitchEff * 57.3).toFixed(0), clip: +r.clipDist.toFixed(2),
    lens: +c.distanceTo(chest).toFixed(2), gate: +r.fade.k.toFixed(2), occ: r.occlusion ? { rays: r.occlusion.rays, near: r.occlusion.near, most: r.occlusion.most, nearest: +(+r.occlusion.nearest).toFixed(1) } : null, reach: +(r._reach || 0).toFixed(1), heroFade: +(r.heroFade ?? 1).toFixed(2), occluded: r.occluded, heroA: +(p.model?.camFade ?? p.model?.opacity ?? 1).toFixed(2), sil: p.model?.silhouette?.enabled }; });
const hold = async (keys, sec) => { for (const k of keys) await pg.keyboard.down(k); await simWait(sec); for (const k of keys) await pg.keyboard.up(k); };
// screen rect around the hero (for close-up crops)
const heroClip = () => pg.evaluate(() => { const p = app.world.player, cam = app.world.camera.camera; const v = p.pos.clone(); v.y += 1; v.project(cam);
  const x = (v.x * 0.5 + 0.5) * 1280, y = (-v.y * 0.5 + 0.5) * 720; return { x: Math.max(0, Math.min(1280 - 360, x - 180)), y: Math.max(0, Math.min(720 - 300, y - 150)), width: 360, height: 300 }; });

try {
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), GYM()); await sleep(2000);
  await pg.keyboard.press('Enter'); await sleep(300);
  if (want('corner')) {
    // pillar (2x2 at z 8) far from the lens, its corner just clipping the hero's side: no dither
    await place([1.15, 0, 10.2], 0, 0); await simWait(0.6);
    const s = await state(); await shot('01_corner_far', JSON.stringify(s));
    if (s.gate > 0.05) bad('corner far from the lens dithers (gate ' + s.gate + ')');
  }
  if (want('near')) {
    // a post right in front of the lens, fully across the hero: dithers
    await place([6, 0, 14.5], 0, 0); await simWait(0.6);
    const s = await state(); await shot('02_post_near_lens', JSON.stringify(s));
  }
  if (want('head')) {
    // hero close-ups in the open, behind an occluder, close zoom, looking from above / side
    for (const [n, pos, yaw, cy, o] of [['03_head_open', [-8, 0, 0], 0, 0, { zoom: 4, pitch: 10 }], ['04_head_occluded', [0, 0, 11.5], 0, 0, {}], ['05_head_side', [-8, 0, 0], 0, 90, { zoom: 3, pitch: 5 }], ['06_head_close', [-8, 0, 0], 0, 200, { zoom: 2, pitch: 25 }]]) {
      await place(pos, yaw, cy, o); await simWait(0.5);
      const s = await state(); await shot(n, JSON.stringify(s), await heroClip());
    }
  }
  if (want('secret')) {
    await place([40, 0, 12], 0, 0); await simWait(0.6);
    const s = await state(); await shot('07_secret_wall', JSON.stringify(s));
    if (s.gate > 0.05) bad('secret wall dithers');
  }
  if (want('secret')) {
    await place([34, 0, 12], 0, 0); await simWait(0.6);
    let s2 = await state(); await shot('08_plain_wall_hides', JSON.stringify(s2));
  }
  if (want('curtain')) {
    await place([41, 0, -14], 0, 0, { zoom: 9 }); await simWait(0.6); await shot('09_curtains', JSON.stringify(await state()));
    await place([41, 0, -11], 0, 0); await hold(['KeyW'], 0.35); await shot('10_curtain_walkthrough', JSON.stringify(await state()));
    await simWait(0.6); const s = await state(); await shot('11_behind_curtain', JSON.stringify(s));
    if (s.gate > 0.05) bad('curtain dithers');
  }
  if (want('limits')) {
    // a limits volume (turn ±20° around +Z, no higher than 15°, max 6 m, never see-through) over the pillar area: the
    // player turns the camera hard: it stays inside
    await pg.evaluate(() => { const r = app.world.camera.rig; r._f5Lim = r.pushHint({ mode: 'limits', yaw: 0, yawRange: 20, pitchMax: 15, distMax: 6, seeThrough: 'never', priority: 1 }); });
    await place([0, 0, 11.5], 0, 0); await hold(['ArrowLeft'], 1.0);
    const s = await state(); await shot('12_limits_turn', JSON.stringify(s));
    if (Math.abs(s.yaw) > 21) bad('limits: yaw escaped ' + s.yaw);
    if (s.gate > 0.05) bad('limits: never see-through still dithers');
    await pg.evaluate(() => { const r = app.world.camera.rig; r.popHint(r._f5Lim); });
  }
  if (want('photo')) {
    // photo mode next to the secret wall: fly backwards into it for 3 s: the photo camera stops in front of it
    await place([40, 0, 6], 180, 180); await simWait(0.5);
    const opened = await pg.evaluate(() => app.pause.photo.open(app, { onClose() {} }));
    await pg.keyboard.down('KeyS'); await sleep(3000); await pg.keyboard.up('KeyS');
    const c = await pg.evaluate(() => { const ph = app.pause.photo; return { z: +ph.pos.z.toFixed(2), mode: ph.limits?.mode }; });
    await shot('14_photo_at_secret_wall', JSON.stringify(c));
    if (!opened || c.z > 9.6) bad('photo camera flew into the secret wall: ' + JSON.stringify(c));
    await pg.evaluate(() => app.pause.photo.close(true)); await sleep(300);
  }
  if (want('showcase')) {
    for (const [key, name, sec] of [['realm:Emberhold:_The_Ember_Crown', '11_emberhold', 2.2], ['hubShowcase:The_Attic', '12_attic', 1.6], ['gloom:Gloomwick_Hollow:_Lanterns_&_the_Veil', '13_gloom', 2.5]]) {
      const okLoad = await pg.evaluate(PAGE_LOAD_SHOWCASE(key)); if (!okLoad) { res.notes.push('showcase not found ' + key); continue; }
      await sleep(1500); await pg.evaluate(() => app.enterPlay?.()); await sleep(2500); await pg.keyboard.press('Enter');
      await pg.keyboard.down('KeyW'); await simWait(sec); await pg.keyboard.up('KeyW'); await simWait(0.3);
      await shot(name, JSON.stringify(await state()));
      await pg.evaluate(() => app.exitPlay?.()); await sleep(800);
    }
  }
} catch (e) { bad('script: ' + (e.stack || e.message)); }
const errs = app.errors.filter((e) => !/favicon|Failed to load resource/.test(e));
if (errs.length) bad('page errors: ' + errs.slice(0, 5).join(' | '));
res.metrics = { shots: shots.length, errors: errs.length };
res.summary = `${shots.length} shots in ${OUT}, ${errs.length} page errors`;
await app.close();
finish(res);
