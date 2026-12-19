// w4_carni_shots: screenshots of the carni Wave 4 showcases in the real build (1280x720), hero teleported to the set pieces.
// Usage: node dev/qa/w4_carni_shots.mjs [--dist /tmp/w4_carni/dist] [--out /tmp/w4_carni/shots] [filter]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, log, FILTER, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const dist = opt('dist', '/tmp/w4_carni/dist'); const out = opt('out', '/tmp/w4_carni/shots'); fs.mkdirSync(out, { recursive: true });
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
pg.on('console', (m) => { if (m.type() === 'error') log('  [console] ' + m.text().slice(0, 300)); });
pg.on('pageerror', (e) => log('  [pageerror] ' + (e.stack || e.message).split('\n').slice(0, 6).join(' | ')));
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
// [showcase key, [[label, x, y, z, yawDeg, secs, extra?]...]]
const PLAN = [
  ['carni:Three-Ring_Rhythm', [['start', 0, 0.6, -3, 0, 4], ['blocks', 0, 0.6, 13, 0, 4], ['jugglers', 0, 0.6, 41, 0, 4], ['teeter', 0, 0.6, 58, 0, 4], ['carousel', 0, 0.6, 98, 0, 4], ['maestro', 0, 0.6, 160, 0, 6]]],
  ['carni:The_Midway_at_Dusk', [['hub', 0, 0.6, -12, 0, 4], ['midway', 18, 0.6, 0, 90, 4], ['ferris', 0, 0.6, 22, 0, 4], ['bandstand', -18, 0.6, 2, -90, 4], ['bigtop', -24, 0.6, 14, 0, 4], ['auguri', 20, 0.6, 26, 45, 6]]],
  ['carni:Cogwork_Carnival:_Calliope_Loop', [['grid', null, null, null, null, 15], ['race', null, null, null, null, 30]]],
];
for (const [key, shots] of PLAN) {
  if (FILTER && !key.toLowerCase().includes(FILTER.toLowerCase())) continue;
  log(key);
  const ok = await ev(PAGE_LOAD_SHOWCASE(key)); if (!ok) { log('  not found'); continue; }
  await sleep(200); await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 150000 }).catch(() => log('  play never started'));
  await sleep(1500);
  for (const [label, x, y, z, yaw, secs] of shots) {
    try {
      await ev((x, y, z, yaw) => {
        const w = app.world, p = w.ctx.player;
        if (x != null) { p.teleport?.([x, y, z]); if (yaw != null) { p.yaw = (yaw * Math.PI) / 180; if (w.camera) w.camera.yaw = p.yaw; if (w.cam) w.cam.yaw = p.yaw; } }
      }, x, y, z, yaw);
      if (label === 'race') { await pg.keyboard.down('ArrowUp'); await sleep(secs * 1000); await pg.keyboard.up('ArrowUp'); } else await sleep(secs * 1000);
      const st = await ev(() => { const p = app.world.ctx.player; return { pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), hp: p.hp ?? p.health, bpm: app.world.ctx.beat?.bpm }; });
      log(`  ${label}: ${JSON.stringify(st)}`);
      await pg.screenshot({ path: path.join(out, `${key.split(':')[1].slice(0, 10)}_${label}.png`) });
    } catch (e) { log(`  ${label}: harness ${e.message}`); }
  }
  await ev(() => app.editor.stop?.() ?? app.editor.edit?.()).catch(() => {}); await sleep(300);
}
log('errors: ' + A.errors.length); for (const e of A.errors.slice(0, 8)) log('  ' + e);
await A.close();
