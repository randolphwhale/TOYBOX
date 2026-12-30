// w4_retro: real-build screenshots (puppeteer, 1280x720) of the Wave 4B retrofit: every rebuilt franchise kart track (race start,
// mid-race behind the kart, an aerial over a franchise track piece) and one showcase per franchise (an RPG town: a townsfolk quest
// giver with its marker; crumb: the Recipe Cellar camera).
//   node dev/qa/w4_retro_shots.mjs [--dist /tmp/w4_retro/dist] [--build] [--out /tmp/w4_retro/shots] [--only carni,fold]
import fs from 'fs';
import { puppeteer, serve, ensureDist, sleep, finish, log, opt } from './lib.mjs';

const OUT = opt('out', '/tmp/w4_retro/shots'); fs.mkdirSync(OUT, { recursive: true });
const ONLY = String(opt('only', '') || '').split(',').filter(Boolean);
const dist = ensureDist();
const res = { name: 'w4_retro_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
const TRACKS = { carni: 'Cogwork Carnival: Calliope Loop', cloud: 'Cloudcastle Cadets: Jetstream Jubilee', dune: 'Sunscript Dunes: Solstice Sprint', fern: 'Thunderfern Valley: Stampede Run',
  frost: 'Frostfiddle Peaks: Yodelhorn Descent', star: 'Starhopper: Ringside Run', crumb: 'Crumb: Sunday Roast Raceway', fold: 'Paperfold Kingdom: Origami Overpass' };
const TOWNS = { carni: 'The Midway at Dusk', cloud: 'The Archipelago Above', dune: 'The Thousand-Step Oasis', fern: "Moa's Camp: The Long Migration",
  frost: 'Frostfiddle Village: Festival of First Light', star: 'Starhopper: Dead Reckoning', crumb: 'Crumb: The Great Pantry', fold: 'Paperfold Kingdom: The Scriptorium Isles' };

async function openSlow(dist) {
  const pp = await puppeteer(); const { srv, url } = serve(dist);
  const b = await pp.launch({ headless: 'shell', protocolTimeout: 600000, timeout: 240000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 }); pg.setDefaultTimeout(240000); pg.setDefaultNavigationTimeout(240000);
  const errors = [];
  pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200)));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app, { timeout: 240000, polling: 1000 }); await sleep(1500);
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  return { b, pg, errors, async close() { try { await b.close(); } catch (e) {} srv.close(); } };
}
const app = await openSlow(dist);
const { pg } = app;
const shot = async (n) => { await sleep(300); await pg.screenshot({ path: `${OUT}/${n}.png` }); log('  shot ' + n); };
const key = async (k, ms) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); };
const cam = (pos, look) => pg.evaluate((pos, look) => { const w = app.world; if (!w) return false; if (!w.__camFrozen) { w.__camFrozen = true; w.__camUpd = w.camera.update; w.camera.update = () => {}; } app.camera.position.set(...pos); app.camera.lookAt(...look); return true; }, pos, look);
// fast-forward the world (the shared machine renders at a fraction of real time): sim steps only, the next frame draws them
const ff = (secs) => pg.evaluate((n) => { const w = app.world; if (!w) return 0; for (let i = 0; i < n; i++) { try { w.input?.poll?.(); } catch (e) {} w.update(1 / 60); } return w.ctx.time; }, Math.round(secs * 60));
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
const e0 = app.errors.length;
try {
  for (const fr of Object.keys(TRACKS)) {
    if (ONLY.length && !ONLY.includes(fr)) continue;
    log('== ' + fr);
    if (await play(TRACKS[fr])) {
      await ff(1.5); await shot(`${fr}_0_intro`); await ff(8); await sleep(800); await shot(`${fr}_1_grid`);
      await pg.keyboard.down('w'); await ff(6); await sleep(800); await shot(`${fr}_2_race`); await ff(6); await sleep(800); await shot(`${fr}_3_race`); await pg.keyboard.up('w');
      const info = await pg.evaluate((fr) => { const w = app.world; const R = w?.ctx?.kits?.kart?.race; const pcs = w.entities.filter((e) => e.def?.kartPiece && e.def?.franchise === fr);
        const p = pcs[Math.floor(pcs.length / 2)] || pcs[0]; return { state: R?.state, mounted: !!w?.ctx?.player?.mounted, n: pcs.length, at: p ? [p.pos.x, p.pos.y, p.pos.z, p.yaw, p.part.type] : null }; }, fr);
      log('  race ' + JSON.stringify(info));
      if (!info.mounted || !['intro', 'countdown', 'racing', 'finished', 'results'].includes(info.state)) bad(`${fr}: race not running with the hero in a kart (${info.state}, ${info.mounted})`);
      if (info.at) { const [x, y, z, yaw] = info.at; const fx = Math.sin(yaw), fz = Math.cos(yaw); await cam([x - fx * 10 + fz * 14, y + 13, z - fz * 10 - fx * 14], [x + fx * 10, y, z + fz * 10]); await sleep(900); await shot(`${fr}_4_piece_${info.at[4]}`); await unfreeze(); }
    }
    if (await play(TOWNS[fr])) {
      await sleep(1500);
      const g = await pg.evaluate(() => { const w = app.world; const e = w.entities.find((x) => x.def?.questGiver && x.rpgMarkerKind) || w.entities.find((x) => x.def?.questGiver); if (!e) return null; const p = w.player; p.pos.set(e.pos.x + Math.sin(e.yaw) * 4, e.pos.y + 0.5, e.pos.z + Math.cos(e.yaw) * 4); p.vel.set(0, 0, 0); return { name: e.displayName, q: e.rpgQuestId, m: e.rpgMarkerKind ?? null, pos: [e.pos.x, e.pos.y, e.pos.z], yaw: e.yaw, id: e.part?.id }; });
      log('  giver ' + JSON.stringify(g)); if (!g) bad(`${fr}: no townsfolk quest giver in ${TOWNS[fr]}`);
      await sleep(1500);
      if (g) { const mk = await pg.evaluate((id) => { const e = app.world.entities.find((x) => x.part?.id === id); if (!e) return null; const v = e.marker?.getWorldPosition?.(e.pos.clone()); return { kind: e.rpgMarkerKind ?? null, mesh: !!e.marker, vis: !!e.marker?.visible, mpos: v ? [v.x, v.y, v.z] : null, pos: [e.pos.x, e.pos.y, e.pos.z], yaw: e.yaw }; }, g.id); log('  marker ' + JSON.stringify(mk));
        const [x, y, z] = mk?.pos || g.pos; const yw = mk?.yaw ?? g.yaw; const sx = Math.sin(yw + 0.5), sz = Math.cos(yw + 0.5); await cam([x + sx * 6, y + 3.2, z + sz * 6], [x, y + 1.9, z]); await sleep(700); await shot(`${fr}_5_giver`); await unfreeze(); }
      if (fr === 'crumb') { await pg.evaluate(() => { const p = app.world.player; p.pos.set(0, -4.5, -37); p.vel.set(0, 0, 0); }); await sleep(2500); await shot('crumb_6_cellar_camera'); }
    }
  }
} catch (e) { bad('threw ' + e.message); }
const errs = app.errors.slice(e0); if (errs.length) bad(`${errs.length} page errors: ${errs[0]}`);
await app.close();
res.summary = res.offenders.length ? `${res.offenders.length} problems` : `kart tracks raced and towns visited; shots in ${OUT}`;
finish(res);
