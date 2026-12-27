// w4_star: real-build screenshots (puppeteer, 1280x720) of the Starhopper Wave 4 showcases, played with keys.
//   node dev/qa/w4_star_shots.mjs [--dist /tmp/w4_star/dist] [--build] [--out /tmp/w4_star/shots] [--json]
import fs from 'fs';
import { puppeteer, serve, ensureDist, sleep, finish, log, opt } from './lib.mjs';

const OUT = opt('out', '/tmp/w4_star/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'w4_star_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
// like lib openApp, with long timeouts (the machine is shared by many streams)
async function openSlow(dist) {
  const pp = await puppeteer(); const { srv, url } = serve(dist);
  const b = await pp.launch({ headless: 'shell', protocolTimeout: 600000, timeout: 240000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 }); pg.setDefaultTimeout(240000); pg.setDefaultNavigationTimeout(240000);
  const errors = [];
  pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200)));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  await pg.goto(url, { waitUntil: 'load' }); try { await pg.waitForFunction(() => !!window.app, { timeout: 240000, polling: 1000 }); } catch (e) { log('boot failed; page errors:\n' + errors.join('\n')); throw e; } await sleep(800);
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  return { b, pg, errors, async close() { try { await b.close(); } catch (e) {} srv.close(); } };
}
const app = await openSlow(dist);
const { pg } = app;
const shot = async (n) => { await sleep(350); await pg.screenshot({ path: `${OUT}/${n}.png` }); log('  shot ' + n); };
const key = async (k, ms) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); };
const pose = () => pg.evaluate(() => { const p = app.world?.player; return p ? { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), s: p.state } : null; });
const place = (x, y, z, yaw = 0) => pg.evaluate((x, y, z, yaw) => { const p = app.world.player; p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.yaw = yaw; if (p.body) p.body.grounded = false; }, x, y, z, yaw);
const cam = (pos, look) => pg.evaluate((pos, look) => { const w = app.world; if (!w) return false; if (!w.__camFrozen) { w.__camFrozen = true; w.__camUpd = w.camera.update; w.camera.update = () => {}; } app.camera.position.set(...pos); app.camera.lookAt(...look); app.camera.updateMatrixWorld(); return true; }, pos, look);
const unfreeze = () => pg.evaluate(() => { const w = app.world; if (w?.__camFrozen) { w.camera.update = w.__camUpd; w.__camFrozen = false; } });
async function play(name) {
  try { await pg.evaluate(() => app.exitPlay?.()); } catch (e) { /* not playing */ }
  await sleep(500);
  const ok = await pg.evaluate(async (name) => {
    const ui = app.editor.ui; const s = ui.showcases().find((x) => { const l = typeof x.level === 'function' ? x.level() : x.level; return l?.name === name; });
    if (!s) return false; const lvl = typeof s.level === 'function' ? s.level() : s.level; try { app.env.setSky(lvl.settings?.sky); } catch (e) {} await app.enterPlay({ level: structuredClone(lvl) }); return true;
  }, name);
  if (!ok) { bad('showcase not found: ' + name); return false; }
  await sleep(2500); await pg.keyboard.press('Enter'); await sleep(400);
  return true;
}
const errs0 = () => app.errors.length;
try {
  // ---------------------------------------------------------------- 1. Hull Breach Dash
  if (await play('Starhopper: Hull Breach Dash')) {
    await shot('01_hull_start');
    await key('w', 2200); await shot('02_hull_sweep_deck_run');
    log('  after run', JSON.stringify(await pose()));
    await place(0, 2.1, 20.5, 0); await sleep(500); await shot('03_hull_laser_corridor');
    await place(0, 2.1, 29.5, 0); await sleep(400); await cam([7, 7, 28], [0, 2, 36]); await shot('04_hull_hologrid'); await unfreeze();
    await place(0, 2.1, 40, 0); await sleep(400); await cam([8, 6.5, 40], [0, 2.5, 50]); await shot('05_hull_orbitkin_hopper_swarm'); await unfreeze();
    await place(0, 2.1, 57.5, 0); await sleep(400); await cam([6, 6, 55], [0, 2, 65]); await shot('06_hull_blast_doors'); await unfreeze();
    await place(0, 2.1, 74, 0); await sleep(600); await shot('07_hull_press_hall');
    await place(0, 2.1, 85.5, 0); await sleep(300); await cam([10, 8, 86], [0, 2, 96]); await shot('08_hull_comet_train'); await unfreeze();
    await place(0, 2.1, 105, 0); await sleep(500); await key('w', 900); await shot('09_hull_final_bridge');
    const p = await pose(); if (!p || p.y < -5) bad('Hull Breach: hero fell out at the final bridge ' + JSON.stringify(p));
  }
  // ---------------------------------------------------------------- 2. The Pebble Belt
  if (await play('Starhopper: The Pebble Belt')) {
    await shot('10_pebble_hub');
    await cam([0, 30, -30], [0, 0, 10]); await shot('11_pebble_overview'); await unfreeze();
    // locked airlock: walk north into it without the keycard
    await place(0, 2.1, 22, 0); await sleep(300); await key('w', 2500);
    const p1 = await pose(); log('  at the airlock without the key', JSON.stringify(p1));
    if (p1 && p1.z > 30.6) bad('walked through the Airlock Seal without the Ion Keycard');
    await shot('12_pebble_airlock_locked');
    // fetch the keycard on the moon (east) and come back
    await place(42, 2.1, 0, -Math.PI / 2); await sleep(400); await cam([36, 8, -8], [44, 4, 0]); await shot('13_pebble_tether_reach_key_moon'); await unfreeze();
    await place(44, 6.6, 0); await sleep(1200);
    const has = await pg.evaluate(() => JSON.stringify(app.world?.ctx?.kits?.quest?.state?.() || app.world?.ctx?.save?.data?.quest || null));
    log('  quest state after the key', has.slice(0, 200));
    await place(0, 2.1, 25, 0); await sleep(300); await key('w', 3000);
    const p2 = await pose(); log('  through the airlock with the key', JSON.stringify(p2));
    if (p2 && p2.z < 30.5) res.notes.push('airlock did not open with the keycard picked up (z ' + p2.z + ')');
    await shot('14_pebble_airlock_open');
    await place(0, 2.1, 40, 0); await sleep(300); await key(' ', 1800); await shot('15_pebble_zero_g_shaft');
    await place(-20, 2.1, 0, -Math.PI / 2); await sleep(300); await key('w', 1500); await shot('16_pebble_gravity_lock');
    await cam([-30, 14, 16], [-48, 4, 0]); await shot('17_pebble_terraces'); await unfreeze();
    await place(0, 2.1, -16, Math.PI); await sleep(300); await shot('18_pebble_reactor_seal');
  }
  // ---------------------------------------------------------------- 3. Dead Reckoning (RPG)
  if (await play('Starhopper: Dead Reckoning')) {
    await shot('20_dr_concourse');
    await place(-6, 2.1, 4, -Math.PI / 2); await sleep(400); await pg.keyboard.press('Enter'); await sleep(1200); await shot('21_dr_talk_quartermaster');
    for (let i = 0; i < 6; i++) { await pg.keyboard.press('Enter'); await sleep(350); }
    await place(10.5, 2.1, 5, Math.PI / 2); await sleep(400); await pg.keyboard.press('Enter'); await sleep(1200); await shot('22_dr_talk_wrenna_tree');
    for (let i = 0; i < 6; i++) { await pg.keyboard.press('Enter'); await sleep(350); }
    await place(28, 2.1, 0, Math.PI / 2); await sleep(800); await shot('23_dr_cargo_bay_mites');
    await place(0, 2.1, -50, Math.PI); await sleep(500); await cam([14, 12, -44], [0, 3, -62]); await shot('24_dr_hollow_moon'); await unfreeze();
  }
  // ---------------------------------------------------------------- 4. Ringside Run (kart)
  if (await play('Starhopper: Ringside Run')) {
    await shot('30_ring_grid');
    await key('w', 2500); await shot('31_ring_driving');
  }
  res.metrics.errors = app.errors.slice(0, 12);
  if (app.errors.length) bad(`${app.errors.length} page errors: ${app.errors[0]}`);
} catch (e) { bad('script: ' + String(e?.stack || e).slice(0, 300)); }
finally { await app.close(); }
res.summary = `${fs.readdirSync(OUT).length} shots in ${OUT}; notes: ${res.notes.join(' | ') || '-'}`;
void errs0;
finish(res);
