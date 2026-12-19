// w4_dune_shots: screenshots of the dune Wave 4 showcases in the real build (1280x720), hero teleported to the set pieces.
// Usage: node dev/qa/w4_dune_shots.mjs [--dist /tmp/w4_dune/dist] [--out /tmp/w4_dune/shots] [filter]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, log, FILTER, PAGE_LOAD_SHOWCASE } from './lib.mjs';

const dist = opt('dist', '/tmp/w4_dune/dist'); const out = opt('out', '/tmp/w4_dune/shots'); fs.mkdirSync(out, { recursive: true });
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
pg.on('console', (m) => { if (m.type() === 'error') log('  [console] ' + m.text().slice(0, 300)); });
pg.on('pageerror', (e) => log('  [pageerror] ' + (e.stack || e.message).split('\n').slice(0, 6).join(' | ')));
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
// [showcase key, [[label, x, y, z, yawDeg, secs, extra?]...]]
const PLAN = [
  ['dune:Gauntlet_of_the_Nine_Slabs', [['start', 0, 0.1, 0, 0, 1.2], ['crushers', 0, 0.1, 8, 0, 1.5], ['convoy', 0, 0.1, 29, 0, 1.5], ['censers', 0, 0.1, 50, 0, 1.2], ['fin', 0, 0.1, 71, 0, 1.2], ['wrap', 0, 0.1, 88, 0, 2.2], ['guardian', 0, 0.1, 100, 0, 1.2], ['beetle', 2, 3.3, 112, 0, 1.5], ['devil', 0, 3.3, 126, 0, 1.2], ['shadow', 0, 3.3, 142, 0, 1.5]]],
  ['dune:The_Thousand-Step_Oasis', [['town', 0, 0.1, 18, 180, 1.5], ['wheel', 4, 0.1, 3, 200, 1.2], ['well', 4, 0.1, 14, 150, 1.2], ['court', 30, 0.1, -10, 90, 1.5, 'wheel'], ['tomb', 0, 0.1, -22, 180, 1.2], ['inside', 0, 0.1, -34, 0, 2], ['sundial', -26, 0.1, -10, -90, 1.5], ['dusk', 6, 0.1, 6, 200, 1.2, 'dusk']]],
  ['dune:Sunscript_Dunes:_Solstice_Sprint', [['grid', null, null, null, null, 2.5], ['race', null, null, null, null, 12]]],
];
for (const [key, shots] of PLAN) {
  if (FILTER && !key.toLowerCase().includes(FILTER.toLowerCase())) continue;
  log(key);
  const ok = await ev(PAGE_LOAD_SHOWCASE(key)); if (!ok) { log('  not found'); continue; }
  await sleep(200); await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 45000 }).catch(() => log('  play never started'));
  await sleep(1200);
  for (const [label, x, y, z, yaw, secs, extra] of shots) {
    try {
      await ev((x, y, z, yaw, extra) => {
        const w = app.world, p = w.ctx.player;
        if (x != null) { p.teleport?.([x, y, z]); if (yaw != null) { p.yaw = (yaw * Math.PI) / 180; if (w.camera) w.camera.yaw = p.yaw; if (w.cam) w.cam.yaw = p.yaw; } }
        if (extra === 'wheel' || extra === 'dusk') { const wh = w.entities.find((e) => e.part?.type === 'dune_sun_wheel'); if (wh) { wh.turn(); if (extra === 'dusk') { wh.cd = 0; wh.turn(); wh.cd = 0; } } }
      }, x, y, z, yaw, extra);
      if (label === 'race') { await pg.keyboard.down('ArrowUp'); await sleep(secs * 1000); await pg.keyboard.up('ArrowUp'); } else await sleep(secs * 1000);
      const st = await ev(() => { const p = app.world.ctx.player; return { pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), hp: p.hp ?? p.health, h: app.world.ctx.clock?.hours }; });
      log(`  ${label}: ${JSON.stringify(st)}`);
      await pg.screenshot({ path: path.join(out, `${key.split(':')[1].slice(0, 12)}_${label}.png`) });
    } catch (e) { log(`  ${label}: harness ${e.message}`); }
  }
  await ev(() => app.editor.stop?.() ?? app.editor.edit?.()).catch(() => {}); await sleep(300);
}
log('errors: ' + A.errors.length); for (const e of A.errors.slice(0, 8)) log('  ' + e);
await A.close();
