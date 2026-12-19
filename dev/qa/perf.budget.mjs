// Stream 0D. Per-showcase performance budget (PLAN3 6) in the built app (headless Chrome, SwiftShader: draw calls and
// triangles are exact; frame times are CPU-bound software GL, so only the sim time is budgeted, not fps).
//   draw calls / frame  <= 350  (p95 over a 2 s sample after 2 s warm-up; renderer.info summed over every render in a frame)
//   triangles / frame   <= 600k (p95)
//   sim ms / update     <= 4    (p95 of World.update wall time)
//   heap growth         <= 5 MB over 10 play/exit cycles (forced GC before/after; first --heap N showcases, default 3)
// Builds to /tmp/qa/dist when missing (--build forces). Usage: node dev/qa/perf.budget.mjs [--json] [filter] [--heap 3] [--build]
import { ensureDist, openApp, sleep, finish, flag, opt, FILTER, log, table, pct, r2, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE } from './lib.mjs';
const LIM = { calls: 350, tris: 600000, simMs: 4, heapMB: 5 };
const HEAP_N = +opt('heap', 3), CYCLES = 10;

const dist = ensureDist();
const A = await openApp(dist, { width: 640, height: 360 });
const { pg } = A;
const cdp = await pg.createCDPSession(); await cdp.send('HeapProfiler.enable');
await pg.evaluate(() => {
  const r = app.renderer; r.info.autoReset = false; const Q = (window.__qa = { calls: [], tris: [], sim: [], on: false });
  const loop = () => { if (Q.on) { Q.calls.push(r.info.render.calls); Q.tris.push(r.info.render.triangles); } r.info.reset(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const hookWorld = () => { const w = app.world; if (!w || w.__qaHook) return; w.__qaHook = true; const u = w.update.bind(w); w.update = (dt) => { const t = performance.now(); u(dt); if (Q.on) Q.sim.push(performance.now() - t); }; };
  setInterval(hookWorld, 50);
});
const keys = (await pg.evaluate(PAGE_SHOWCASES)).filter((k) => !FILTER || k.toLowerCase().includes(FILTER.toLowerCase()));
const play = async (key) => { await pg.evaluate(PAGE_LOAD_SHOWCASE(key)); await pg.evaluate(() => app.editor.play()); await sleep(250); await pg.evaluate(() => { try { app.pause.hide(); } catch (e) {} }); };
const exit = () => pg.evaluate(() => { try { app.exitPlay(); } catch (e) {} });
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const u = await cdp.send('Runtime.getHeapUsage'); return u.usedSize / 1048576; };

const rows = [], offenders = []; let bad = 0;
for (const [i, key] of keys.entries()) {
  const errs0 = A.errors.length;
  let r = { calls: 0, tris: 0, simMs: 0, heapMB: null };
  try {
    await play(key);
    for (let k = 0; k < 8; k++) { await sleep(250); await pg.evaluate(() => { try { if (app.pause.visible) app.pause.hide(); } catch (e) {} }); }
    await pg.evaluate(() => { const Q = window.__qa; Q.calls = []; Q.tris = []; Q.sim = []; Q.on = true; });
    for (let k = 0; k < 8; k++) { await sleep(250); await pg.evaluate(() => { try { if (app.pause.visible) app.pause.hide(); } catch (e) {} }); }
    const s = await pg.evaluate(() => { const Q = window.__qa; Q.on = false; return { calls: Q.calls, tris: Q.tris, sim: Q.sim, ents: app.world?.entities?.length || 0 }; });
    r = { calls: pct(s.calls, 95), tris: pct(s.tris, 95), simMs: r2(pct(s.sim, 95), 2), frames: s.calls.length, ents: s.ents, heapMB: null };
    await exit(); await sleep(150);
    if (i < HEAP_N) {
      await play(key); await sleep(600); await exit(); await sleep(200);
      const h0 = await heap();
      for (let c = 0; c < CYCLES; c++) { await play(key); await sleep(500); await exit(); await sleep(150); }
      r.heapMB = r2((await heap()) - h0, 2);
    }
  } catch (e) { r.err = String(e.message || e).slice(0, 80); try { await exit(); } catch (er) {} }
  const over = [];
  if (r.err) over.push('error ' + r.err);
  if (r.calls > LIM.calls) over.push(`draw calls ${r.calls}`);
  if (r.tris > LIM.tris) over.push(`tris ${(r.tris / 1000) | 0}k`);
  if (r.simMs > LIM.simMs) over.push(`sim ${r.simMs} ms`);
  if (r.heapMB != null && r.heapMB > LIM.heapMB) over.push(`heap +${r.heapMB} MB`);
  if (over.length) { bad++; offenders.push({ s: `${key}: ${over.join(', ')}`, w: r.calls / LIM.calls + r.tris / LIM.tris + r.simMs / LIM.simMs }); }
  rows.push({ showcase: key.slice(0, 44), frames: r.frames ?? '-', ents: r.ents ?? '-', calls: r.calls, ktris: Math.round(r.tris / 1000), simMs: r.simMs, heapMB: r.heapMB ?? '', pageErrs: A.errors.length - errs0, ok: over.length ? 'FAIL' : 'ok' });
  if (!flag('json')) log(`${key.padEnd(48)} calls ${r.calls} tris ${(r.tris / 1000) | 0}k sim ${r.simMs} ms${r.heapMB != null ? ` heap +${r.heapMB} MB` : ''} ${over.length ? 'FAIL' : ''}`);
}
await A.close();
log(table(rows));
const mx = (k) => Math.max(0, ...rows.map((r) => +r[k] || 0));
finish({
  name: 'perf.budget', status: bad ? 'FAIL' : 'PASS',
  summary: `${keys.length - bad}/${keys.length} showcases within budget (calls<=${LIM.calls}, tris<=600k, sim<=${LIM.simMs} ms, heap<=${LIM.heapMB} MB/10 cycles on first ${HEAP_N}); max calls ${mx('calls')}, max ${mx('ktris')}k tris, max sim ${mx('simMs')} ms`,
  metrics: { showcases: keys.length, over: bad, maxCalls: mx('calls'), maxKTris: mx('ktris'), maxSimMs: mx('simMs'), maxHeapMB: mx('heapMB') },
  offenders: offenders.sort((a, b) => b.w - a.w).map((o) => o.s), notes: ['SwiftShader headless: sim ms is CPU wall time on this container, not a mid-range laptop'],
});
