// W3-07 Home: browser screenshots of the real build (node dev/qa/w3_home.shots.mjs --dist /tmp/w3_home/dist --out /tmp/w3_home/shots).
// Plays Thimble Green at 1280x720: overview, decorate mode (plot + room), fishing HUD, shop / museum / villager panels, the furniture
// gallery (every set) and the editor palette. Prints page errors; exits 1 on any.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openApp, opt, sleep, log } from './lib.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = opt('dist', '/tmp/w3_home/dist'); const out = opt('out', '/tmp/w3_home/shots'); fs.mkdirSync(out, { recursive: true });
await import(path.join(ROOT, 'src/registry.js')); // the registry first (kit part files sit inside the franchise import cycle)
const KH = await import(path.join(ROOT, 'src/parts/kit_home.js'));
const level = KH.homeShowcase();
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg, errors } = app;
const shot = async (name) => { await pg.screenshot({ path: path.join(out, name + '.png') }); log('shot', name); };
const H = (code) => pg.evaluate(`(() => { const H = app.world?.ctx?.kits?.home; if (!H) return 'no home'; ${code} })()`);
try {
  await pg.evaluate((lvl) => { try { localStorage.clear(); } catch (e) {} app.enterPlay({ level: lvl }); }, level);
  await pg.waitForFunction(() => app.world?.ctx?.kits?.home?.started, { timeout: 60000 });
  await sleep(2500); await shot('01_arrive');
  // the plot: stand inside, the Decorate prompt shows
  await H(`const z = H.decor.zones().find((q) => q.kind === 'plot'); const p = app.world.ctx.player; p.teleport([z.ent.pos.x + 1, z.ent.pos.y + 0.1, z.ent.pos.z + 5.5], Math.PI); return 1;`);
  await sleep(1500); await shot('02_plot');
  await H(`H.decor.open(H.decor.zones().find((q) => q.kind === 'plot')); H.decor.pick(1); H.decor.cursor.x = -1; H.decor.cursor.z = 2; return 1;`);
  await sleep(1500); await shot('03_decorate_plot');
  await H(`H.decor.close(); H.bag.add('w:wall_gingham', 1); H.bag.add('f:clover_clock', 1); H.decor.open(H.decor.zones().find((q) => q.kind === 'room')); H.decor.pick(H.decor.stripList().findIndex((x) => x.id === 'f:clover_clock')); H.decor.cursor.x = 2; H.decor.cursor.z = -3; return 1;`);
  await sleep(6000); await shot('04_decorate_room');
  await H(`const D = H.decor; D.place(); D.setTab('finishes'); D.pick(0); D.place(); D.setTab('storage'); return 1;`);
  await sleep(800); await shot('05_room_finished');
  await H(`H.decor.close(); const z = H.decor.zones().find((q) => q.kind === 'room'); const p = app.world.ctx.player; p.teleport([z.ent.pos.x, z.ent.pos.y + 0.3, z.ent.pos.z + 1], Math.PI); return 1;`);
  await sleep(1500); await shot('06_room_inside');
  // fishing at the pond: shadows + the reel meter + a catch card
  await H(`const c = H.list('pond')[0]; const p = app.world.ctx.player; p.teleport([c.ent.pos.x, c.ent.pos.y + 0.1, c.ent.pos.z - c.R - 1.2], 0); const eq = app.world.ctx.equipment; eq.select(eq.list.indexOf('home_rod')); return 1;`);
  await sleep(6000); await shot('07_pond');
  await H(`H.hud.fishing({ st: 'reel', prog: 0.62, ten: 0.55, f: { pat: 'dasher' }, t: 1 }); H.hud.fishingCue('run'); return 1;`);
  await sleep(300); await shot('08_reel_meter');
  await H(`H.hud.fishing(null); H.gotCatch(H.data.FISH.find((f) => f.rarity === 'rare').id, 41.5, 'fish'); return 1;`);
  await sleep(500); await shot('09_catch_card');
  await H(`H.panels.shop(H.list('shop')[0]); return 1;`); await sleep(700); await shot('10_shop');
  await H(`H.panels.closeAll(); H.panels.museum('fish'); return 1;`); await sleep(700); await shot('11_museum');
  await H(`H.panels.closeAll(); const v = H.list('villager')[0]; H.village.talk(v); return 1;`); await sleep(700); await shot('12_villager');
  await H(`H.panels.closeAll(); H.talking = null; return 1;`);
  // village at dusk with rain
  await H(`app.world.ctx.clock.set(18.2); app.world.ctx.weather?.set?.('rain', { intensity: 0.8 }); const p = app.world.ctx.player; p.teleport([3, 1.1, 10], Math.PI); return 1;`);
  await sleep(3000); await shot('13_dusk_rain');
  // furniture gallery: one row per set, in a sandbox plot
  const rows = [...KH.HOME_SETS.map((s) => s[0]), 'base'];
  const gparts = [{ id: 'g0', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [10, 1, 10], props: {} }, { id: 'st', type: 'start', pos: [0, 1, 40], rot: 0, yaw: 180, scale: [1, 1, 1], props: {} }];
  let n = 0;
  for (const [r, set] of rows.entries()) { const list = KH.FURNITURE.filter((f) => f.set === set && f.layer !== 'wall' && f.layer !== 'ceiling').slice(0, 14); let x = -24; for (const f of list) { gparts.push({ id: 'f' + n++, type: f.part, pos: [x + f.size[0] / 2, 1, -30 + r * 3.2], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }); x += Math.max(f.size[0], 0.8) + 0.6; } }
  gparts.push({ id: 'hp', type: 'home_plot', pos: [60, 1, 60], rot: 0, yaw: 0, scale: [1, 1, 1], props: { layout: 'none', dayMinutes: 0, startHour: 11 } });
  await pg.evaluate(() => app.exitPlay?.()); await sleep(800);
  await pg.evaluate((parts) => app.enterPlay({ level: { version: 1, name: 'Home gallery', settings: { sky: 'day' }, parts } }), gparts);
  await pg.waitForFunction(() => app.world?.ctx?.kits?.home?.started, { timeout: 60000 }); await sleep(1500);
  for (const [i, z] of [[0, -30], [1, -17], [2, -4], [3, 8]]) {
    await pg.evaluate((z) => { const p = app.world.ctx.player; p.teleport([-6, 1.1, z + 9], Math.PI); app.world.ctx.camera.recentre?.(); }, z); await sleep(1500); await shot('14_gallery_' + i);
  }
  await pg.evaluate((lvl) => { app.exitPlay?.(); app.editor.replaceLevel(lvl, 'qa'); }, level); await sleep(2500);
  await pg.evaluate(() => { const i = [...document.querySelectorAll('input')].find((x) => /search parts/i.test(x.placeholder || '')); if (i) { i.focus(); i.value = 'sofa'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
  await sleep(2500); await shot('15_editor');
} catch (e) { log('ERROR', e.stack || e); errors.push('[script] ' + e.message); }
log('page errors:', errors.length); for (const e of errors.slice(0, 20)) log('  ' + e);
await app.close();
process.exitCode = errors.length ? 1 : 0;
