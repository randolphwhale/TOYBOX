// Wave 4 champ stream: the new champ showcases in the REAL browser build at 1280x720. For each: load from the Showcases list, Play,
// wait for the lazy chunks, teleport the hero to a few spots and screenshot. In "The Champions' Cup" it also opens each league sport
// (Air Puck, Spot Kick, Stone Slide) at its station, plays a few seconds with real key presses and screenshots the match.
// Fails on page errors, a missing player, unknown / stub part types, or a sport that does not open.
// Usage: node dev/qa/w4_champ_shots.mjs [--dist /tmp/w4_champ/dist] [--out /tmp/w4_champ/shots] [--only Cup]
import fs from 'fs';
import path from 'path';
import { puppeteer, serve, sleep, opt, finish, log, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE, ensureDist, heavySlot } from './lib.mjs';
heavySlot('w4_champ_shots');
async function openApp(dist, { width, height }) {
  const pp = await puppeteer(); const { srv, url } = serve(dist);
  const b = await pp.launch({ headless: 'shell', timeout: 180000, protocolTimeout: 600000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pg = await b.newPage(); pg.setDefaultTimeout(240000); pg.setDefaultNavigationTimeout(240000); await pg.setViewport({ width, height });
  const errors = []; pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200))); pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app, { timeout: 240000 }); await sleep(600);
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  return { b, pg, url, errors, async close() { try { await b.close(); } catch (e) {} srv.close(); } };
}
const dist = opt('dist', '/tmp/w4_champ/dist'); if (!fs.existsSync(path.join(dist, 'index.html'))) ensureDist({});
const out = opt('out', '/tmp/w4_champ/shots'); fs.mkdirSync(out, { recursive: true });
// [x, y, z, yawDeg] hero spots per showcase (null: just wait and shoot)
const SPOTS = {
  'Qualifier_Heat_7': [[-2, 1.2, -2, 0], [0, 1.2, 26, 0], [0, 1.2, 30, 0], [0, 1.2, 52, 0], [0, 1.2, 82, 0], [0, 5.8, 106, 0], [0, 5.8, 138, 0], [0, 5.8, 162, 0], [0, 5.8, 190, 0]],
  'Olympiad_Village': [[0, 1.2, -16, 0], [0, 1.2, 14, 0], [34, 1.2, -4, 90], [-34, 1.2, -4, -90], [-56, 1.2, 0, -90], [0, 1.2, 40, 0]],
  "The_Champions'_Cup": [[0, 1.2, -16, 0], [-38, 1.2, -9, 0], [0, 1.2, 10, 0], [0, 1.2, -28, 180]],
  "Champions'_Circuit": [null, null],
};
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const ONLY = opt('only', '');
const keys = (await ev(PAGE_SHOWCASES)).filter((k) => k.startsWith('champ:') && Object.keys(SPOTS).some((s) => k.includes(s)) && (!ONLY || k.includes(ONLY)));
log('w4_champ_shots: ' + keys.join(', '));
const offenders = []; const shots = [];
const shot = async (name) => { const f = path.join(out, name.replace(/[^\w.-]+/g, '_').slice(-60) + '.png'); await pg.screenshot({ path: f }); shots.push(f); };
const hold = async (key, ms) => { await pg.keyboard.down(key); await sleep(ms); await pg.keyboard.up(key); };
for (const key of keys) {
  const e0 = A.errors.length; const spots = SPOTS[Object.keys(SPOTS).find((s) => key.includes(s))];
  try {
    if (!(await ev(PAGE_LOAD_SHOWCASE(key)))) { offenders.push(key + ': not found'); continue; }
    await sleep(200); await ev(() => app.editor.play());
    await pg.waitForFunction(() => app.mode === 'play' && !!app.world && !!app.world.ctx?.player, { timeout: 240000 });
    await sleep(3000);
    const st = await ev(() => { const w = app.world; const g = (t) => w.deps.registry.getDef(t); return { name: w.level.name, unknown: [...new Set(w.level.parts.filter((p) => !g(p.type) || g(p.type).stub).map((p) => p.type))], ents: w.entities.length }; });
    if (st.unknown.length) offenders.push(key + ': unknown / stub types ' + st.unknown.join(','));
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (s) await ev((s) => { const p = app.world.ctx.player; p.pos.set(s[0], s[1], s[2]); p.vel?.set?.(0, 0, 0); if ('yaw' in p) p.yaw = (s[3] * Math.PI) / 180; try { app.world.ctx.cameraRig?.snapBehind?.(); app.world.ctx.camera?.snap?.(); } catch (e) {} }, s);
      await sleep(s ? 1800 : 3000); await shot(key + '_' + i);
    }
    if (key.includes('Cup')) { // play each league sport for a few seconds
      for (const sport of ['champ_arena_airpuck', 'champ_arena_spotkick', 'champ_arena_curling']) {
        const ok = await ev((t) => { const e = app.world.entities.find((x) => x.part?.type === t); if (!e) return false; e.open(); return true; }, sport);
        if (!ok) { offenders.push(key + ': no ' + sport); continue; }
        await sleep(2500); await shot(key + '_' + sport + '_intro');
        // intro card: pick the rival level (Enter / Space confirms), then play with real keys
        await pg.keyboard.press('Enter'); await sleep(1200); await pg.keyboard.press('Space'); await sleep(1500);
        const open = await ev((t) => { const e = app.world.entities.find((x) => x.part?.type === t); return !!e?.mini; }, sport);
        if (!open) offenders.push(key + ': ' + sport + ' did not open');
        if (sport === 'champ_arena_airpuck') { await hold('ArrowUp', 400); await hold('ArrowLeft', 500); await hold('ArrowRight', 700); await hold('ArrowUp', 300); }
        else if (sport === 'champ_arena_spotkick') { await hold('ArrowLeft', 400); await pg.keyboard.press('Space'); await sleep(700); await pg.keyboard.press('Space'); await sleep(1500); }
        else { await hold('ArrowRight', 200); await pg.keyboard.press('Space'); await sleep(900); await pg.keyboard.press('Space'); await sleep(1200); await hold('Space', 1200); }
        await sleep(600); await shot(key + '_' + sport + '_play');
        const st2 = await ev((t) => { const e = app.world.entities.find((x) => x.part?.type === t); const m = e?.mini; return m ? { phase: m.phase || m.state || '', score: JSON.stringify(m.game?.score || null) } : null; }, sport);
        log(sport + ' ' + JSON.stringify(st2));
        await ev((t) => { const e = app.world.entities.find((x) => x.part?.type === t); try { e?.mini?.exit?.('qa'); } catch (er) {} }, sport); await sleep(800);
      }
    }
    const pos = await ev(() => { const p = app.world.ctx.player; return [p.pos.x, p.pos.y, p.pos.z]; });
    if (!pos.every(Number.isFinite)) offenders.push(key + ': NaN player');
  } catch (e) { offenders.push(key + ': ' + String(e.message || e).slice(0, 160)); }
  try { await ev(() => { try { app.exitPlay(); } catch (e) {} }); await sleep(400); } catch (e) {}
  const errs = A.errors.slice(e0); if (errs.length) offenders.push(key + ': ' + errs.length + ' console errors: ' + errs.slice(0, 3).join(' || '));
}
await A.close();
log(shots.join('\n'));
finish({ name: 'w4_champ_shots', status: offenders.length || !keys.length ? 'FAIL' : 'PASS', summary: `${keys.length} showcases, ${shots.length} screenshots in ${out}`, offenders });
