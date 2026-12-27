// Wave 4 tide stream: the five new tide showcases in the REAL browser build at 1280x720. For each: load from the Showcases
// list, Play, wait for the lazy chunks, then teleport the hero to a few spots (the follow camera frames each area) and take a
// screenshot at each. Fails on page errors, a missing player, unknown / stub part types. Look at the pictures.
// Usage: node dev/qa/w4_tide_shots.mjs [--dist /tmp/w4_tide/dist] [--out /tmp/w4_tide/shots]
import fs from 'fs';
import path from 'path';
import { puppeteer, serve, sleep, opt, finish, log, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE, ensureDist } from './lib.mjs';
// openApp with patient timeouts (the shared machine is often loaded: lib's 30 s navigation timeout trips)
async function openApp(dist, { width, height }) {
  const pp = await puppeteer(); const { srv, url } = serve(dist);
  const b = await pp.launch({ headless: 'shell', timeout: 180000, protocolTimeout: 600000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pg = await b.newPage(); pg.setDefaultTimeout(240000); pg.setDefaultNavigationTimeout(240000); await pg.setViewport({ width, height });
  const errors = []; pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200))); pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app, { timeout: 240000 }); await sleep(600);
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  return { b, pg, url, errors, async close() { try { await b.close(); } catch (e) {} srv.close(); } };
}

const dist = opt('dist', '') || ensureDist({}); const out = opt('out', '/tmp/w4_tide/shots'); fs.mkdirSync(out, { recursive: true });
// [x, y, z, yawDeg] spots per showcase (the hero is placed there; yaw turns the follow camera)
const SPOTS = {
  'Rigging_Race': [[0, 1.6, 2, 0], [0, 1.6, 18, 0], [0, 1.6, 50, 0], [0, 1.6, 74, 0], [0, 1.6, 108, 0], [0, 1.6, 136, 0], [0, 1.6, 168, 0]],
  'Brinebeard_Lagoon': [[0, 1.7, 8, 180], [0, 1.7, 14, 0], [0, 1.7, -62, 180], [62, 1.7, 0, 90], [78, -6, -4, 90], [-62, 1.7, 0, -90], [0, 1.7, 78, 0], [0, 1.7, 104, 0]],
  'Brinebeard_Regatta': [null, null, null, null],
  'Low_Tide_Lap': [null, null],
  'The_Moon_Pearl': [[0, 1.2, 14, 180], [34, 1.7, 6, 180], [0, 3.2, -34, 180], [0, 2.2, -62, 180]],
};
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const ONLY = opt('only', '');
const keys = (await ev(PAGE_SHOWCASES)).filter((k) => k.startsWith('tide:') && Object.keys(SPOTS).some((s) => k.includes(s)) && (!ONLY || k.includes(ONLY)));
log('w4_tide_shots: ' + keys.join(', '));
const offenders = []; const shots = [];
for (const key of keys) {
  const e0 = A.errors.length; const spots = SPOTS[Object.keys(SPOTS).find((s) => key.includes(s))];
  try {
    if (!(await ev(PAGE_LOAD_SHOWCASE(key)))) { offenders.push(key + ': not found'); continue; }
    await sleep(200); await ev(() => app.editor.play());
    await pg.waitForFunction(() => app.mode === 'play' && !!app.world && !!app.world.ctx?.player, { timeout: 240000 });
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
finish({ name: 'w4_tide_shots', status: offenders.length || !keys.length ? 'FAIL' : 'PASS', summary: `${keys.length} showcases, ${shots.length} screenshots in ${out}`, offenders });
