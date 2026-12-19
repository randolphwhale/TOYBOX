// V1-05 Motion: real-build visual check. Builds to /tmp/V1-05/dist (never dist/), plays a motion demo level at 1280x720 and
// saves screenshots (play at 3 instants + the editor view) to /tmp/V1-05/shots. Run: node dev/qa/v1_motion.shots.mjs [--build]
import fs from 'fs';
import { execSync } from 'child_process';
import { openApp, sleep, flag, log, ROOT } from './lib.mjs';
const OUT = '/tmp/V1-05/shots'; fs.mkdirSync(OUT, { recursive: true });
const dist = '/tmp/V1-05/dist';
if (flag('build') || !fs.existsSync(dist + '/index.html')) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
const P = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props });
export const DEMO = {
  version: 1, name: 'Motion Demo', settings: { killY: -30, sky: 'day' },
  parts: [
    P('s', 'start', [0, 0.2, -6]),
    P('g1', 'ground_slab', [0, -1, 4], {}, { scale: [5, 1, 4] }),
    // a platform going back and forth, a track of coins, a walker on a square route, a saw circling, a bobbing water blob
    P('plat', 'block', [-7, 2.5, 4], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 8]], speed: 3 } }, { scale: [1.5, 0.5, 1.5] }),
    P('tr', 'path_track', [0, 1.2, 6], { name: 'Coins', shape: 'circle', length: 6, rider: 'coin', riders: 8, speed: 2.5, show: 'dots' }),
    P('en', 'enemy_walker', [4, 0, 2], { $motion: { kind: 'path', pts: [[0, 0, 0], [4, 0, 0], [4, 0, 4], [0, 0, 4]], closed: true, curve: 'round', radius: 1, speed: 2 } }),
    P('saw', 'saw', [-3, 0.3, 12], { offset: [0, 0, 0.01], $motion: { kind: 'orbit', radius: 2.5, period: 3, orient: 'follow' } }),
    P('wat', 'water', [8, 2.5, 12], { $motion: { kind: 'bob', amp: 1.2, period: 3 } }),
    P('wheel', 'rider_ring', [0, 0.5, 18], { rider: 'block', count: 6, radius: 4, period: 10, layout: 'upright' }),
    P('anc', 'motion_anchor', [-9, 1, 16], { kind: 'spin', period: 6, $group: 'spinner' }),
    P('arm1', 'block', [-6, 1, 16], { $group: 'spinner' }), P('arm2', 'block', [-12, 1, 16], { $group: 'spinner' }), P('arm3', 'coin', [-9, 2.2, 19], { $group: 'spinner' }),
    P('rail', 'path_track', [9, 0.4, -2], { name: 'Rail', shape: 'oval', length: 10, width: 5, show: 'rail', rider: 'block', riders: 2, speed: 3, orient: 'follow' }),
  ],
};
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg, errors } = app;
try {
  // editor view first (path overlays, ghost riders)
  await pg.evaluate((lvl) => { app.store.load(structuredClone(lvl)); }, DEMO);
  await sleep(1200);
  await pg.screenshot({ path: OUT + '/editor.png' });
  await pg.evaluate((lvl) => app.enterPlay({ level: structuredClone(lvl) }), DEMO);
  await sleep(1500);
  await pg.evaluate(() => { const w = app.world; const p = w?.player; if (p) { p.pos.set(0, 0.2, -6); } w?.camera?.snapBehind?.(); });
  for (const [i, t] of [[1, 1500], [2, 2500], [3, 2500]]) { await sleep(t); await pg.screenshot({ path: `${OUT}/play${i}.png` }); }
  await pg.evaluate(() => { const p = app.world?.player; if (p) p.pos.set(4, 0.2, -1.5); app.world?.camera?.snapBehind?.(); });
  await sleep(2500); await pg.screenshot({ path: `${OUT}/close.png` });
  const info = await pg.evaluate(() => { const w = app.world; const m = w?.ctx?.motion; return { movers: m?.movers?.length, time: w?.ctx?.time?.toFixed(2), riders: w?.entities?.filter((e) => e.spawned && e.mover).length }; });
  log('motion', JSON.stringify(info));
} finally {
  log('errors', errors.length ? errors.slice(0, 8).join('\n') : 'none');
  await app.close();
}
log('shots in', OUT);
