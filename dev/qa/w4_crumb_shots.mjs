// Wave 4 crumb stream: the three new crumb showcases in the REAL browser build at 1280x720. For each: load from the Showcases
// list, Play, wait for the lazy chunks, then teleport the hero to a few spots (the follow camera frames each area) and take a
// screenshot at each. Fails on page errors, a missing player, unknown / stub part types. Look at the pictures.
// Usage: node dev/qa/w4_crumb_shots.mjs [--dist /tmp/w4_crumb/dist] [--out /tmp/w4_crumb/shots]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, finish, log, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE, ensureDist } from './lib.mjs';

const dist = opt('dist', '') || ensureDist({}); const out = opt('out', '/tmp/w4_crumb/shots'); fs.mkdirSync(out, { recursive: true });
// [x, y, z, yawDeg] spots per showcase (the hero is placed there; yaw turns the follow camera)
const SPOTS = {
  'Five-Minute_Fry-Up': [[0, 1.2, 1, 0], [0, 1.2, 20, 0], [2, 6.2, 41, 0], [0, 1.2, 59, 0]],
  'The_Great_Pantry': [[0, 1.2, 20, 180], [14, 1.2, 10, 90], [30, 1.2, -7, 90], [0, 1.2, -28, 180], [-3, -4.8, -34, 180], [-28, 1.2, -37, -90], [0, 1.2, 31, 0]],
  'Sunday_Roast_Raceway': [null, [0, 1.2, 60, 0], [40, 1.2, 80, 90]],
};
// the shared box is often busy: retry the boot a few times
let A = null; for (let t = 0; t < 4 && !A; t++) { try { A = await openApp(dist, { width: 1280, height: 720 }); } catch (e) { log('boot retry ' + (t + 1) + ': ' + String(e.message).slice(0, 80)); await sleep(20000); } }
if (!A) { finish({ name: 'w4_crumb_shots', status: 'FAIL', summary: 'the app never booted', offenders: ['boot'] }); process.exit(1); }
const { pg } = A;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const keys = (await ev(PAGE_SHOWCASES)).filter((k) => k.startsWith('crumb:') && Object.keys(SPOTS).some((s) => k.includes(s)));
log('w4_crumb_shots: ' + keys.join(', '));
const offenders = []; const shots = [];
for (const key of keys) {
  const e0 = A.errors.length; const spots = SPOTS[Object.keys(SPOTS).find((s) => key.includes(s))];
  try {
    if (!(await ev(PAGE_LOAD_SHOWCASE(key)))) { offenders.push(key + ': not found'); continue; }
    await sleep(200); await ev(() => app.editor.play());
    await pg.waitForFunction(() => app.mode === 'play' && !!app.world && !!app.world.ctx?.player, { timeout: 60000 });
    await sleep(2500);
    const st = await ev(() => { const w = app.world; const g = (t) => w.deps.registry.getDef(t); return { name: w.level.name, unknown: [...new Set(w.level.parts.filter((p) => !g(p.type) || g(p.type).stub).map((p) => p.type))], ents: w.entities.length }; });
    if (!key.replace(/_/g, ' ').includes(st.name)) offenders.push(key + ': playing the wrong level (' + st.name + ')');
    if (st.unknown.length) offenders.push(key + ': unknown / stub types ' + st.unknown.join(','));
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (s) await ev((s) => { const p = app.world.ctx.player; p.pos.set(s[0], s[1], s[2]); p.vel?.set?.(0, 0, 0); if ('yaw' in p) p.yaw = (s[3] * Math.PI) / 180; try { app.world.ctx.cameraRig?.snapBehind?.(); app.world.ctx.camera?.snap?.(); } catch (e) {} }, s);
      await sleep(s ? 1600 : 3000);
      const f = path.join(out, key.replace(/[^\w.-]+/g, '_').slice(0, 50) + '_' + i + '.png'); await pg.screenshot({ path: f }); shots.push(f);
    }
    const pos = await ev(() => { const p = app.world.ctx.player; return [p.pos.x, p.pos.y, p.pos.z]; });
    if (!pos.every(Number.isFinite)) offenders.push(key + ': NaN player');
  } catch (e) { offenders.push(key + ': ' + String(e.message || e).slice(0, 160)); }
  try { await ev(() => { try { app.exitPlay(); } catch (e) {} }); await sleep(400); } catch (e) {}
  const errs = A.errors.slice(e0); if (errs.length) offenders.push(key + ': ' + errs.length + ' console errors: ' + errs.slice(0, 3).join(' || '));
}
await A.close();
log(shots.join('\n'));
finish({ name: 'w4_crumb_shots', status: offenders.length || !keys.length ? 'FAIL' : 'PASS', summary: `${keys.length} showcases, ${shots.length} screenshots in ${out}`, offenders });
