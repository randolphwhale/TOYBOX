// p1_collide screenshots (real build, /tmp/p1_collide/dist): the hero STANDING on tops that used to have no collision
// (kt_tunnel_shell vault, dune Crusher Tunnel roof, Lecture Dome, Giant Mushroom cap, Igloo dome) and inside the passages.
// Each shot places the hero above the piece, lets the real World drop it for 1.5 s and reports where it came to rest.
// Usage: node dev/qa/p1_collide_shots.mjs [--build]   -> /tmp/p1_collide/shots/*.png (takes a heavy-test slot via openApp)
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { openApp, sleep, log, finish, flag, ROOT } from './lib.mjs';

const out = '/tmp/p1_collide/shots'; fs.mkdirSync(out, { recursive: true });
const dist = '/tmp/p1_collide/dist';
if (flag('build') || !fs.existsSync(path.join(dist, 'index.html'))) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
const CASES = [
  { type: 'kt_tunnel_shell', drop: [0, 9, 0], cam: [10, 7, 10], expect: 6.5 },
  { type: 'dune_kt_crusher_tunnel', drop: [0, 9, 6], cam: [12, 9, 16], expect: 5.8 },
  { type: 'cloud_lecture_dome', drop: [0, 10, 0], cam: [8, 8, 9], expect: 7.0 },
  { type: 'meadow_giant_mushroom', drop: [0, 10, 0], cam: [7, 8, 7], expect: 7.4 },
  { type: 'frost_igloo', drop: [0, 6, -0.5], cam: [5, 4, 6], expect: 2.6 },
  { type: 'kt_tunnel_shell', drop: [0, 1.2, -4], cam: [0, 2.5, -14], expect: 0, inside: true },
];
const A = await openApp(dist, { width: 1100, height: 640 }); const { pg } = A;
const res = [], bad = [];
try {
  await pg.evaluate(() => app.editor.registry.ensureAll());
  for (const [i, c] of CASES.entries()) {
    await pg.evaluate((c) => {
      const parts = [{ id: 'g', type: 'ground_slab', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [12, 1, 12], props: {} }, { id: 's', type: 'start', pos: [0, 0.2, 20], rot: 0, yaw: 180, scale: [1, 1, 1], props: {} }, { id: 'p', type: c.type, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }];
      app.editor.replaceLevel({ version: 1, name: 'p1_collide ' + c.type, settings: { sky: 'day' }, parts }, 'p1_collide');
    }, c);
    await pg.evaluate(() => app.editor.play()); await sleep(700);
    await pg.evaluate((c) => { const w = app.world, p = w.ctx.player; p.pos.set(...c.drop); if (p.body?.vel) p.body.vel.set(0, 0, 0); if (p.vel) p.vel.set(0, 0, 0); const cam = w.camera || w.ctx.camera; try { cam.yaw = Math.atan2(c.cam[0] - c.drop[0], c.cam[2] - c.drop[2]); } catch (e) {} }, c);
    await sleep(1500);
    const y = await pg.evaluate(() => { const p = app.world.ctx.player; return [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(2)); });
    const file = path.join(out, `${i}_${c.type}${c.inside ? '_inside' : ''}.png`); await pg.screenshot({ path: file });
    const ok = c.inside ? y[1] < 1 : Math.abs(y[1] - c.expect) < 0.6;
    res.push(`${c.type}${c.inside ? ' (inside)' : ''}: hero rests at y ${y[1]} (expected ~${c.expect}) ${ok ? 'ok' : 'BAD'} -> ${file}`); if (!ok) bad.push(res[res.length - 1]);
    await pg.evaluate(() => app.leavePlay?.()); await sleep(300);
  }
} finally { await A.close?.(); }
res.forEach((r) => log('  ' + r));
finish({ name: 'p1_collide_shots', status: bad.length ? 'FAIL' : 'PASS', summary: `${CASES.length - bad.length}/${CASES.length} tops / passages behave as drawn; shots in ${out}`, offenders: bad });
