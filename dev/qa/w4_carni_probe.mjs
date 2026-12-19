// w4_carni_probe: times loading + starting play of one carni showcase in the real build (debug helper for w4_carni_shots).
// Usage: node dev/qa/w4_carni_probe.mjs [--dist /tmp/w4_carni/dist] key
import { openApp, sleep, opt, log, FILTER, PAGE_LOAD_SHOWCASE } from './lib.mjs';
const A = await openApp(opt('dist', '/tmp/w4_carni/dist'), { width: 640, height: 360 }); const { pg } = A;
pg.on('console', (m) => log('  [' + m.type() + '] ' + m.text().slice(0, 200)));
const t0 = Date.now(); log('loaded app', A.bootMs);
log('load', await pg.evaluate(PAGE_LOAD_SHOWCASE(FILTER)), Date.now() - t0);
await pg.evaluate(() => { window.__t = performance.now(); app.editor.play(); return 1; }); log('play() returned', Date.now() - t0);
for (let i = 0; i < 20; i++) { await sleep(3000); const s = await pg.evaluate(() => ({ mode: app.mode, pl: !!app.world?.ctx?.player, n: app.world?.entities?.length, t: app.world?.ctx?.time })).catch((e) => e.message); log(i, JSON.stringify(s), Date.now() - t0); if (s?.pl && s.t > 2) break; }
await A.close();
