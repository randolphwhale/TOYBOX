// p2_moving screenshots (real build, /tmp/p2_moving/dist): a castle wall on the editor's Hinge motion folding onto Pip (it must push
// Pip ahead of it, never pass through), the same wall folding Pip into a pillar (pinned: crushed + respawned), and a Pendulum Saw
// with Pip standing on the side the blade has swung away from (no hurt there; hurt only when the blade really reaches Pip).
// Usage: node dev/qa/p2_moving_shots.mjs [--build]   -> /tmp/p2_moving/shots/*.png (takes a heavy-test slot via openApp)
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { openApp, sleep, log, finish, flag, ROOT } from './lib.mjs';

const out = '/tmp/p2_moving/shots'; fs.mkdirSync(out, { recursive: true });
const dist = '/tmp/p2_moving/dist';
if (flag('build') || !fs.existsSync(path.join(dist, 'index.html'))) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
const A = await openApp(dist, { width: 1100, height: 640 }); const { pg } = A;
const res = [], bad = [];
const shot = async (name) => { const f = path.join(out, name + '.png'); await pg.screenshot({ path: f }); return f; };
async function level(parts, name) {
  await pg.evaluate((parts, name) => {
    const all = [{ id: 'g', type: 'ground_slab', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [12, 1, 12], props: {} }, { id: 's', type: 'start', pos: [0, 0.2, 14], rot: 0, yaw: 180, scale: [1, 1, 1], props: {} }, ...parts];
    app.editor.replaceLevel({ version: 1, name, settings: { sky: 'day' }, parts: all }, 'p2_moving');
  }, parts, name);
  await pg.evaluate(() => app.editor.play()); await sleep(500);
  await pg.evaluate(() => { const p = app.world.ctx.player; p._p2 = { hurt: 0, respawn: 0 }; const h = p.hurt.bind(p); p.hurt = (...a) => { p._p2.hurt++; return h(...a); }; const r = p.respawn.bind(p); p.respawn = (...a) => { p._p2.respawn++; return r(...a); }; });
}
const place = (x, y, z, yaw) => pg.evaluate((x, y, z, yaw) => { const w = app.world, p = w.ctx.player; p.pos.set(x, y, z); p.vel?.set(0, 0, 0); if (p.body?.vel) p.body.vel.set(0, 0, 0); const cam = w.camera || w.ctx.camera; try { if (yaw != null) cam.yaw = yaw; } catch (e) {} }, x, y, z, yaw);
const state = () => pg.evaluate(() => { const p = app.world.ctx.player; return { pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(2)), ...p._p2 }; });
const hingeWall = (extra = []) => [{ id: 'w', type: 'castle_wall', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { $motion: { kind: 'pivot', angle: 90, axis: 'x', pivot: [0, 0, -0.5], time: 1.2, pause: 1 } } }, ...extra];
try {
  await pg.evaluate(() => app.editor.registry.ensureAll());
  // 1: hinge wall folds forward onto Pip standing in front of it on open floor -> pushed ahead, never inside the wall
  await level(hingeWall(), 'p2 hinge wall'); await place(0, 0.05, 1.2, 0.9);
  const files = [];
  for (const [i, t] of [0.35, 0.8, 1.6].entries()) { await sleep(i ? (t - [0.35, 0.8, 1.6][i - 1]) * 1000 : t * 1000); files.push(await shot(`hinge_${i}`)); }
  const s1 = await state();
  const ok1 = s1.pos[2] > 1.5 && s1.respawn === 0;
  res.push(`hinge wall on open floor: Pip ends at z ${s1.pos[2]} (pushed from 1.2), hurts ${s1.hurt}, respawns ${s1.respawn} ${ok1 ? 'ok' : 'BAD'}`); if (!ok1) bad.push(res.at(-1));
  await pg.evaluate(() => app.leavePlay?.()); await sleep(300);
  // 2: the same wall folds Pip into a pillar 1.6 m ahead -> pinned: crushed (hurt) and respawned
  await level(hingeWall([{ id: 'pin', type: 'pillar', pos: [0, 0, 2.4], rot: 0, yaw: 0, scale: [3, 1, 1], props: {} }]), 'p2 hinge pin'); await place(0, 0.05, 1.2, 0.9);
  await sleep(450); await shot('pin_0'); await sleep(1300); await shot('pin_1');
  const s2 = await state(); const ok2 = s2.hurt >= 1 && s2.respawn >= 1;
  res.push(`hinge wall pinning Pip against a pillar: hurts ${s2.hurt}, respawns ${s2.respawn}, Pip at ${s2.pos.join(',')} ${ok2 ? 'ok' : 'BAD'}`); if (!ok2) bad.push(res.at(-1));
  await pg.evaluate(() => app.leavePlay?.()); await sleep(300);
  // 3: Pendulum Saw (swings along z, 60 deg, arm 4 m): Pip stands at the +z swing end; shots when the blade is at -z (away) and at +z
  await level([{ id: 'saw', type: 'ch_saw_pendulum', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }], 'p2 pendulum saw');
  const sawPose = () => pg.evaluate(() => { const e = app.world.byId?.get?.('saw') || app.world.entities.find((x) => x.part?.type === 'ch_saw_pendulum'); const a = e?.refs?.piv?.rotation.x ?? 0; return +a.toFixed(2); });
  await place(3.6, 0.05, 1.5, 1.6); // beside the swing plane: the blade never reaches here
  let away = 0, hurtAway = 0;
  for (let i = 0; i < 30; i++) { await sleep(100); const a = await sawPose(); const s = await state(); if (a > 0.6 && !away) { away = 1; await shot('saw_side'); } hurtAway = s.hurt; }
  const ok3 = hurtAway === 0;
  res.push(`Pendulum Saw, Pip 3.6 m beside the swing plane for 3 s: hurts ${hurtAway} ${ok3 ? 'ok' : 'BAD'}`); if (!ok3) bad.push(res.at(-1));
  await pg.evaluate(() => app.leavePlay?.()); await sleep(300);
  await level([{ id: 'saw', type: 'ch_saw_pendulum', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }], 'p2 pendulum saw 2');
  await place(0, 0.05, 2.0, 1.6); // in the swing plane at z = +2: the blade (z = -L sin a) reaches Pip's head near a = -30 deg only
  let hurtFar = 0, hurtNear = 0, shotFar = false;
  for (let i = 0; i < 40; i++) { await sleep(75); const a = await sawPose(); const s = await state(); if (a > 0.3) { if (s.hurt > hurtFar + hurtNear) hurtFar = s.hurt - hurtNear; if (!shotFar) { shotFar = true; await shot('saw_away'); } } else if (a < -0.3) { if (s.hurt > hurtFar + hurtNear) hurtNear = s.hurt - hurtFar; } }
  const s4 = await state(); await shot('saw_end');
  const ok4 = hurtFar === 0;
  res.push(`Pendulum Saw, Pip in the swing plane at z = +2: hurts while the blade is swung away ${hurtFar}, while it is at Pip's end ${hurtNear} (total ${s4.hurt}) ${ok4 ? 'ok' : 'BAD'}`); if (!ok4) bad.push(res.at(-1));
} finally { await A.close?.(); }
res.forEach((r) => log('  ' + r));
finish({ name: 'p2_moving_shots', status: bad.length ? 'FAIL' : 'PASS', summary: `${res.length - bad.length}/${res.length} moving-solid scenes behave; shots in ${out}`, offenders: bad });
