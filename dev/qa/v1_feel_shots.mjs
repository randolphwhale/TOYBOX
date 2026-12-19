// V1-03 Feel and moves: real-build visual check (puppeteer, 1280x720). Builds a climb gym (ladder, net, vines, climbing wall,
// pole, monkey bars, ceiling grate, rope, wall-kick shaft, pool, water blob), enters play, attaches the hero to each climbable
// through the real attach path and photographs the pose; also spin / roll / side flip / swim poses. Checks for page errors.
//   node dev/qa/v1_feel_shots.mjs [--dist /tmp/V1-03/dist] [--build] [--out /tmp/V1-03/shots] [--json]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt } from './lib.mjs';

const OUT = opt('out', '/tmp/V1-03/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'v1_feel_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };

const P = (type, pos, props = {}, yaw = 0, scale = [1, 1, 1]) => ({ type, pos, rot: 0, yaw, scale, props });
export const CLIMB_GYM = () => {
  const parts = [
    P('start', [3, 0, 20]),
    P('ground_slab', [0, -1, 0], {}, 0, [8, 1, 8]),
    P('block', [-14, 0, -6], {}, 0, [2, 5, 1]), P('ladder', [-14, 0, -4.6], { length: 5, style: 'wood' }),
    P('climb_net', [-7, 0, -6], { width: 3, height: 4.5 }),
    P('block', [0, 0, -7], {}, 0, [2, 5, 0.5]), P('climb_vines', [0, 0, -6.45], { width: 3, height: 5 }),
    P('climb_wall', [7, 0, -6.5], { width: 3, height: 5 }),
    P('climb_pole', [14, 0, -6], { height: 6, style: 'metal' }),
    P('monkey_bars', [-12, 0, 4], { length: 6 }, 90),
    P('ceiling_grate', [-2, 4, 4], { width: 4, length: 4 }),
    P('climb_rope', [7, 0, 4], { length: 5, anchor: 7 }),
    P('wallkick_shaft', [15, 0, 4], { gap: 2, height: 9 }),
    P('water', [-6, 0, 12], {}, 0, [2.5, 2.4, 2.5]),
    P('block', [-6, 0, 6.5], {}, 0, [6, 2.4, 0.5]), P('block', [-6, 0, 17.5], {}, 0, [6, 2.4, 0.5]),
    P('block', [-11.5, 0, 12], {}, 0, [0.5, 2.4, 5]), P('block', [-0.5, 0, 12], {}, 0, [0.5, 2.4, 5]),
    P('water_blob', [9, 3, 13], {}, 0, [1.4, 1.4, 1.4]),
  ];
  return { version: 1, name: 'Climb gym', settings: { sky: 'day' }, parts: parts.map((p, i) => ({ id: 'c' + i, ...p })) };
};

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shot = async (n) => { await sleep(120); await pg.screenshot({ path: `${OUT}/${n}.png` }); log('  shot ' + n); };
const cam = (pos, look) => pg.evaluate((pos, look) => {
  const w = app.world; if (!w) return false;
  if (!w.__camFrozen) { w.__camFrozen = true; w.camera.update = () => {}; }
  app.camera.position.set(...pos); app.camera.lookAt(...look); app.camera.updateMatrixWorld(); w.player.setCameraFade?.(1); return true;
}, pos, look);
// attach the hero to the climbable of part `id` via the real _tryAttach (air catch) at height y
const attach = (id, y, off) => pg.evaluate((id, y, off) => {
  const w = app.world, p = w.player, col = w.ctx.world;
  const all = [...(w.col?.all || col.all || col.colliders || [])];
  const c = all.find((c) => c.owner?.part?.id === id && (c.desc?.climb || c.flags?.climb));
  if (!c) return 'no climb collider for ' + id;
  const kind = c.desc?.climb || c.flags?.climb;
  if (kind === 'bars') y = c.maxY - (c.desc?.grip ?? 0.3) - p._t.barsHang * p.scale - 0.05;
  p._leaveClimb?.(); p.teleport?.([c.cx + off[0], y, c.cz + off[1]]); p.pos.set(c.cx + off[0], y, c.cz + off[1]); p.vel.set(0, 0, 0);
  p.grounded = false; p.setState('fall');
  const inp = { move: { x: 0, z: 0 }, jump: { held: kind === 'bars', pressed: false }, crouch: {}, action: {} };
  const ok = p._tryAttach(c, kind, true, inp, { x: 0, z: 0, mag: 0 }, p._t);
  return ok ? kind : 'attach refused for ' + id + ' (' + kind + ')';
}, id, y, off);
const hold = (ms) => pg.evaluate((ms) => new Promise((r) => { const w = app.world; const u = w.update; const t0 = w.ctx.time || 0; w.update = function (...a) { const out = u.apply(this, a); if ((w.ctx.time || 0) - t0 >= ms / 1000) { w.__u = u; w.update = function () {}; r(true); } return out; }; }), ms);
const resume = () => pg.evaluate(() => { const w = app.world; if (w.__u) { w.update = w.__u; w.__u = null; } });
// the swiftshader page can run far below real time: wait for SIM time, not wall time
const simWait = async (sec, cond = null) => { const t0 = await pg.evaluate(() => app.world.ctx.time || 0); const end = Date.now() + 30000;
  while (Date.now() < end) { const r = await pg.evaluate((t0, sec, cond) => { const w = app.world, p = w.player; const t = w.ctx.time || 0; return (cond ? new Function('p', 'return ' + cond)(p) : false) || t - t0 >= sec; }, t0, sec, cond); if (r) return true; await sleep(60); } return false; };
const heroAt = () => pg.evaluate(() => app.world.player.pos.toArray().map((v) => +v.toFixed(2)));
try {
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), CLIMB_GYM()); await sleep(1800);
  await pg.keyboard.press('Enter'); await sleep(300);
  await cam([0, 9, 22], [0, 2, -2]); await shot('00_gym_overview');
  await cam([0, 6, 6], [0, 2.5, -6]); await shot('01_climb_walls_row');
  const climbs = [
    ['c3', 'ladder', 2.0, [0, 0.4], [-11.2, 3.4, -1.2], 0],
    ['c4', 'net', 1.6, [0, 0.4], [-4.5, 3, 0], 0],
    ['c6', 'vines', 1.8, [0, 0.4], [2.5, 3.2, 0], 0],
    ['c7', 'wall', 1.6, [0, 0.4], [9.5, 3, 0], 0],
    ['c8', 'pole', 1.5, [0, 0.45], [16.5, 3, -1], 0],
    ['c9', 'bars', 2.4, [-1.5, 0], [-12, 2.2, 10], 0],
    ['c10', 'grate', 2.3, [0, 0], [1.5, 2.6, 10], 0],
    ['c11', 'rope', 1.2, [0, 0], [11, 3, 10], 0],
  ];
  for (const [id, name, y, off, cpos] of climbs) {
    const r = await attach(id, y, off);
    if (typeof r !== 'string' || /refused|no climb/.test(r)) { bad(name + ': ' + r); continue; }
    await simWait(0.5);
    const st = await pg.evaluate(() => ({ state: app.world.player.state, climb: app.world.player.climb?.kind || null }));
    if (!st.climb) bad(`${name}: not climbing after attach (state ${st.state})`);
    const hp = await heroAt(); log(`    ${name}: state ${st.state}, hero ${hp.join(',')}`);
    await cam(cpos, [hp[0], hp[1] + 1, hp[2]]); await shot('10_' + name + '_' + st.state);
  }
  // pole perch: attach high and climb to the top with real keys
  await attach('c8', 4.3, [0, 0.45]); await pg.keyboard.down('KeyW'); await simWait(1.5, "p.state === 'polePerch'"); await pg.keyboard.up('KeyW'); await simWait(0.4);
  { const st = await pg.evaluate(() => app.world.player.state); const hp = await heroAt(); await cam([17.5, 8, 0], [hp[0], hp[1] + 0.8, hp[2]]); await shot('11_pole_' + st); }
  // ground moves on the slab: spin, roll, side flip mid-air, crawl
  const place = (x, z) => pg.evaluate((x, z) => { const p = app.world.player; p._leaveClimb?.(); p.pos.set(x, 0.05, z); p.vel.set(0, 0, 0); p.yaw = Math.PI / 2; p.setState('idle'); }, x, z);
  await place(3, 1); await simWait(0.4);
  await pg.evaluate(() => app.world.player._startSpin()); await hold(110); await cam([3.5, 2.2, 5.5], [3, 0.9, 1]); await shot('20_spin'); await resume();
  await place(0, 1); await simWait(0.4);
  await pg.evaluate(() => { const p = app.world.player; p.vel.set(9, 0, 0); p._startRoll(p._t, false); }); await hold(140); { const hp = await heroAt(); await cam([hp[0] + 1, 1.4, hp[2] + 3.5], [hp[0], 0.5, hp[2]]); } await shot('21_roll'); await resume();
  await place(4, 1); await simWait(0.4);
  await pg.evaluate(() => { const p = app.world.player; p.grounded = false; p.vel.set(-2, 13.5, 0); p.setState('sideflip'); }); await hold(260); { const hp = await heroAt(); await cam([hp[0], hp[1] + 0.5, hp[2] + 4.5], [hp[0], hp[1] + 0.8, hp[2]]); } await shot('22_sideflip'); await resume();
  await place(6, 1); await simWait(0.4);
  await pg.evaluate(() => { const p = app.world.player; p.grounded = false; p.vel.set(0, 12, 0); p.setState('backflip'); }); await hold(300); { const hp = await heroAt(); await cam([hp[0] + 4, hp[1] + 0.6, hp[2] + 2], [hp[0], hp[1] + 0.8, hp[2]]); } await shot('23_backflip'); await resume();
  // pool: drop the hero in, then dive under
  await pg.evaluate(() => { const p = app.world.player; p.pos.set(-6, 3, 12); p.vel.set(0, -2, 0); p.setState('fall'); p.grounded = false; }); await simWait(3, "p.state === 'swim' && p.stateTime > 1");
  { const st = await pg.evaluate(() => ({ s: app.world.player.state, sub: app.world.player.swimSub, w: app.world.player.water?.mode || null })); res.notes.push('pool ' + JSON.stringify(st)); if (st.s !== 'swim') bad('pool: not swimming ' + JSON.stringify(st)); }
  await cam([-3, 4.2, 15.5], [-6, 2, 12]); await shot('30_swim_surface');
  // blob: drop the hero into the sphere
  await pg.evaluate(() => { const p = app.world.player; p.pos.set(9, 3.2, 13); p.vel.set(0, 0, 0); p.setState('fall'); p.grounded = false; }); await simWait(3, "p.water?.mode === 'blob' && p.stateTime > 0.5");
  { const st = await pg.evaluate(() => ({ s: app.world.player.state, w: app.world.player.water?.mode || null })); res.notes.push('blob ' + JSON.stringify(st)); if (st.w !== 'blob') bad('blob: not in blob mode ' + JSON.stringify(st)); }
  await cam([13, 4.5, 18], [9, 3, 13]); await shot('31_swim_blob');
  // wall-kick shaft view
  await cam([15, 5, 13], [15, 4, 4]); await shot('40_wallkick_shaft');
  await sleep(300);
  const errs = app.errors.filter((e) => !/favicon|404/.test(e));
  res.metrics.pageErrors = errs.length; errs.slice(0, 5).forEach((e) => bad(e));
} catch (e) { bad('THROW ' + String(e.stack || e).split('\n').slice(0, 3).join(' | ')); }
await app.close();
res.summary = `${res.offenders.length} problems, shots in ${OUT}`;
finish(res);
