// w4_meadow_shots: screenshots of the meadow Wave 4 showcases in the real build (1280x720), hero teleported to the set pieces.
// Usage: node dev/qa/w4_meadow_shots.mjs [--dist /tmp/w4_meadow/dist] [--out /tmp/w4_meadow/shots] [filter]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, log, FILTER, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const dist = opt('dist', '/tmp/w4_meadow/dist'); const out = opt('out', '/tmp/w4_meadow/shots'); fs.mkdirSync(out, { recursive: true });
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
pg.on('console', (m) => { if (m.type() === 'error') log('  [console] ' + m.text().slice(0, 300)); });
pg.on('pageerror', (e) => log('  [pageerror] ' + (e.stack || e.message).split('\n').slice(0, 6).join(' | ')));
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
// [showcase key, [[label, x, y, z, yawDeg, secs, extra?]...]]  (yaw 0 = facing +z)
const PLAN = [
  ['meadow:Clockwork_Clover', [['start', 0, 1.1, 1, 0, 1.5], ['hedgerolls', 0, 1.1, 17, 0, 1.6], ['puffs', 0, 1.1, 38, 0, 1.2], ['yard', 0, 1.1, 54, 0, 1.5], ['blooms', 0, 1.1, 74, 0, 1.4],
    ['barge', 0, 1.1, 119, 0, 1.6], ['cliff', 0, 1.1, 166, 0, 1.2], ['beanstalk', -1, 5.1, 176.5, 0, 1, 'barrel'], ['grown', -2, 5.1, 176.5, 20, 4], ['summit', 7, 20.2, 181, 180, 1.5]]],
  ["meadow:Tilly's_Acres:_The_Sky_Garden", [['farm', 0, 1.1, 20, 180, 1.5], ['barn', 18, 1.1, 22, 160, 1.2], ['loft', 27, 5.5, 16, 180, 1.2], ['hive', -20, 1.1, -16, 180, 1.2],
    ['burrows', 64, -14.9, 2, 90, 1.5], ['shellguard', 80, -14.9, 2, 90, 1.2], ['deep', 76, -28.9, -4, 180, 1.2], ['mound', 0, 1.1, -8, 180, 1, 'grow'], ['sky', 4.5, 25.1, -14, 160, 6]]],
  ['meadow:Sproutling_Trail:_a_Starter_Pet_Route', [['starter', 0, 1.1, 14, 180, 1.5], ['route', 0, 1.1, -8, 180, 1.5], ['miller', 0, 1.1, -44, 180, 1.2], ['hall', 0, 1.1, -70, 180, 1.5]]],
  ['meadow:Wobble_Meadows:_Windmill_Whirl', [['grid', null, null, null, null, 2.5], ['race', null, null, null, null, 12]]],
];
for (const [key, shots] of PLAN) {
  if (FILTER && !key.toLowerCase().includes(FILTER.toLowerCase())) continue;
  log(key);
  const ok = await ev(PAGE_LOAD_SHOWCASE(key)); if (!ok) { log('  not found'); continue; }
  await sleep(200); await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 45000 }).catch(() => log('  play never started'));
  await sleep(1500);
  for (const [label, x, y, z, yaw, secs, extra] of shots) {
    try {
      await ev((x, y, z, yaw, extra) => {
        const w = app.world, p = w.ctx.player;
        if (x != null) { p.teleport?.([x, y, z]); if (yaw != null) { p.yaw = (yaw * Math.PI) / 180; if (w.camera) w.camera.yaw = p.yaw; if (w.cam) w.cam.yaw = p.yaw; } }
        if (extra === 'barrel') { const b = w.entities.find((e) => e.part?.type === 'meadow_rain_barrel'); try { b?.onHit?.({ kind: 'blunt', damage: 1, from: p.pos.clone() }, w.ctx); } catch (e) { /* */ } }
        if (extra === 'grow') { const b = w.entities.find((e) => e.part?.type === 'meadow_beanstalk_seed'); try { b?.onRuleAction?.('grow'); } catch (e) { /* */ } }
      }, x, y, z, yaw, extra);
      if (label === 'race') { await pg.keyboard.down('ArrowUp'); await sleep(secs * 1000); await pg.keyboard.up('ArrowUp'); } else await sleep(secs * 1000);
      const st = await ev(() => { const p = app.world.ctx.player; return { pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), hp: p.hp ?? p.health }; });
      log(`  ${label}: ${JSON.stringify(st)}`);
      await pg.screenshot({ path: path.join(out, `${key.split(':')[1].replace(/[^A-Za-z]/g, '').slice(0, 12)}_${label}.png`) });
    } catch (e) { log(`  ${label}: harness ${e.message}`); }
  }
  await ev(() => app.editor.stop?.() ?? app.editor.edit?.()).catch(() => {}); await sleep(300);
}
log('errors: ' + A.errors.length); for (const e of A.errors.slice(0, 8)) log('  ' + e);
await A.close();
