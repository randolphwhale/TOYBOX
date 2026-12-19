// W5a-INFRA (V3_WAVE5 1.5): perf.budget over every level of a built-in game in the real build (headless Chrome, SwiftShader; same
// limits and sampling as dev/qa/perf.budget.mjs: draw calls <= 350, triangles <= 600k, sim <= 4 ms, p95 over 2 s after a 2 s warm-up).
// The game JSON is built in Node (src/games via lib_game.resolveGame) and played in the page through app.playGame + runner.travelTo.
// Usage: node dev/qa/g_perf.mjs --game <id> [--only <levelId,...>] [--dist DIR] [--build] [--json]
import { ensureDist, openApp, sleep, finish, flag, opt, log, table, pct, r2 } from './lib.mjs';
import { resolveGame } from './lib_game.mjs';
// Optional larger sample for slow software renderers. Preserve the 2 s
// minimum and the same limits. Empty timing buffers cannot count as passes.
const minUpdates = Math.max(1, Math.floor(Number(opt('min-updates', 1)) || 1));
const LIM = { calls: 350, tris: 600000, simMs: 4 };
const gameId = opt('game', 'tb-fixture'); const only = (opt('only', '') || '').split(',').filter(Boolean);
const game = await resolveGame(gameId);
const GP = await import('../../src/game/GameProject.js');
const levels = GP.allLevelIds(game).filter((id) => !only.length || only.includes(id));
const dist = ensureDist();
const A = await openApp(dist, { width: 640, height: 360 }); const { pg } = A;
await pg.evaluate(async (g) => {
  await app.loadPlay(); window.__runner = app.playGame(g, { skipTitle: true });
  const r = app.renderer; r.info.autoReset = false; const Q = (window.__qa = { calls: [], tris: [], sim: [], on: false });
  const loop = () => { if (Q.on) { Q.calls.push(r.info.render.calls); Q.tris.push(r.info.render.triangles); } r.info.reset(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  setInterval(() => { const w = app.world; if (!w || w.__qaHook) return; w.__qaHook = true; const u = w.update.bind(w); w.update = (dt) => { const t = performance.now(); u(dt); if (Q.on) Q.sim.push(performance.now() - t); }; }, 50);
}, JSON.parse(JSON.stringify(game)));
const rows = [], offenders = [];
for (const lid of levels) {
  const errs0 = A.errors.length; let r = {};
  try {
    let okT = false; for (let t = 0; t < 20 && !okT; t++) { okT = await pg.evaluate((id) => { const R = window.__runner || app.runner; return !!R && R.travelTo('game:' + id, { force: true }) !== false; }, lid); if (!okT) await sleep(250); }
    if (!okT) throw new Error('travel failed');
    await pg.waitForFunction(id=>app.world?.ctx?.gameInfo?.levelId===id && app.world.level.name===app.runner.levelFor(id).name,{timeout:30000,polling:50},lid);
    const unpause = () => pg.evaluate(() => { try { if (app.pause?.visible) app.pause.hide(); } catch (e) {} });
    for (let k = 0; k < 8; k++) { await sleep(250); await unpause(); }
    await pg.evaluate(() => { const Q = window.__qa; Q.calls = []; Q.tris = []; Q.sim = []; Q.on = true; });
    for (let k = 0; k < 8; k++) { await sleep(250); await unpause(); }
    if (minUpdates>1) {
      for(let k=0;k<240;k++){
        if(await pg.evaluate(()=>window.__qa.sim.length)>=minUpdates)break;
        await sleep(250);await unpause();
      }
    }
    const s = await pg.evaluate(() => { const Q = window.__qa; Q.on = false; return { calls: Q.calls, tris: Q.tris, sim: Q.sim, parts: app.world?.level?.parts?.length || 0 }; });
    if (!s.calls.length || !s.tris.length || s.sim.length<minUpdates) throw Error('Insufficient samples: '+s.sim.length+' updates');
    r = { calls: pct(s.calls, 95), tris: pct(s.tris, 95), simMs: r2(pct(s.sim, 95), 2), sim50: r2(pct(s.sim, 50), 2), n: s.sim.length, parts: s.parts };
  } catch (e) { r.err = String(e.message || e).slice(0, 80); }
  const over = [];
  if (r.err) over.push('error ' + r.err);
  if (r.calls > LIM.calls) over.push(`draw calls ${r.calls}`); if (r.tris > LIM.tris) over.push(`tris ${(r.tris / 1000) | 0}k`); if (r.simMs > LIM.simMs) over.push(`sim ${r.simMs} ms`);
  if (A.errors.length > errs0) over.push(`${A.errors.length - errs0} page error(s): ${A.errors[errs0]}`);
  if (over.length) offenders.push(`${gameId}/${lid}: ${over.join(', ')}`);
  rows.push({ level: lid, parts: r.parts ?? '-', calls: r.calls ?? '-', ktris: r.tris != null ? Math.round(r.tris / 1000) : '-', simMs: r.simMs ?? '-', sim50: r.sim50 ?? '-', updates: r.n ?? '-', ok: over.length ? 'FAIL' : 'ok' });
}
await A.close();
log(table(rows));
finish({ name: 'g_perf', status: offenders.length ? 'FAIL' : 'PASS', summary: `${gameId}: ${rows.filter((x) => x.ok === 'ok').length}/${rows.length} levels within draws ${LIM.calls}, tris ${LIM.tris / 1000}k, sim ${LIM.simMs} ms`, metrics: { levels: rows.length, maxCalls: Math.max(0, ...rows.map((x) => +x.calls || 0)), maxSimMs: Math.max(0, ...rows.map((x) => +x.simMs || 0)) }, offenders });
