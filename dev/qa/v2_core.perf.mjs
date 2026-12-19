// V2-01 (Editor core). Big-level editor performance in the built app (headless Chrome, SwiftShader).
// Builds a synthetic level of N parts (ground slabs, blocks, coins, enemies, movers with $motion, enemies with $ai) and times the
// editor-side work (CPU ms, not GPU): idle editor.update, hover (pointer move -> raycast + highlight), marquee select-all,
// a live drag of 300 selected parts (store patch -> scene sync -> selection frames), select-all + group, and (when the build
// has it) the Preview clock with every mover animating.
// Usage: node dev/qa/v2_core.perf.mjs [--json] [--dist /tmp/v2-01/dist] [--parts 4000] [--build]
import { ensureDist, openApp, sleep, finish, opt, log, table, pct, r2 } from './lib.mjs';

const N = +opt('parts', 4000);
const dist = ensureDist();
const A = await openApp(dist, { width: 1280, height: 720 });
const { pg } = A;
const res = { name: 'v2_core.perf', status: 'INFO', summary: '', metrics: {}, offenders: [], notes: [] };
try {
  await pg.evaluate((N) => {
    const parts = []; let id = 1; const P = (type, pos, props = {}, scale = [1, 1, 1]) => parts.push({ id: 'p' + id++, type, pos, rot: 0, yaw: 0, scale, props });
    const side = Math.ceil(Math.sqrt(N / 4));
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
      const x = (i - side / 2) * 8, z = (j - side / 2) * 8;
      P('ground_slab', [x, 0, z]);
      P('block', [x + 2, 1, z + 2], {}, [1, 1 + ((i + j) % 3), 1]);
      const k = (i * side + j) % 10;
      if (k < 6) P('coin', [x - 2, 1.5, z - 2], k === 0 ? { $motion: { kind: 'bob', period: 2, phase: (i % 7) / 7 } } : {});
      else if (k < 8) P('enemy_walker', [x - 2, 1, z + 2], k === 6 ? { $ai: { mode: 'pace', range: 2 } } : {});
      else P('block', [x - 2, 2, z - 2], { $motion: k === 8 ? { kind: 'line', pts: [[0, 0, 0], [0, 0, 3]], speed: 2 } : { kind: 'orbit', radius: 1.5, period: 5 } });
    }
    P('start', [0, 1, 0]);
    app.editor.replaceLevel({ version: 1, name: 'Perf ' + parts.length, settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts }, 'Perf level');
    app.editor.frameLevel(true);
    window.__nParts = parts.length;
  }, N);
  await sleep(4000); // merges settle (budgeted per frame)
  const r = await pg.evaluate(async () => {
    const ed = app.editor, cv = ed.canvas, R = cv.getBoundingClientRect();
    const raf = () => new Promise((f) => requestAnimationFrame(f));
    const out = { parts: ed.store.parts.length };
    // idle editor.update (CPU) over 90 frames
    const upd = ed.update.bind(ed); const t = [];
    ed.update = (dt) => { const a = performance.now(); upd(dt); t.push(performance.now() - a); };
    const frames = []; let last = performance.now();
    for (let i = 0; i < 60; i++) { await raf(); const n = performance.now(); frames.push(n - last); last = n; }
    out.updateMs = t.slice(); out.frameMs = frames;
    // hover: 60 pointer moves across the view
    const hv = [];
    for (let i = 0; i < 60; i++) {
      const x = R.left + R.width * (0.2 + 0.6 * (i / 59)), y = R.top + R.height * (0.35 + 0.3 * Math.sin(i));
      const e = new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }); Object.defineProperty(e, 'target', { value: cv });
      const a = performance.now(); ed.onMove(e); hv.push(performance.now() - a);
    }
    out.hoverMs = hv;
    // marquee select-all (whole view)
    ed.setTool('select'); ed.clearSelection();
    ed.ptr = { kind: 'marquee', x: R.left + 2, y: R.top + 2, additive: false, started: true };
    let a = performance.now(); ed.onUp({ clientX: R.right - 2, clientY: R.bottom - 2, button: 0, shiftKey: false, target: cv }); out.marqueeMs = performance.now() - a; out.marqueeN = ed.selection.size;
    await raf();
    // live drag of 300 parts
    const ids = ed.store.parts.filter((p) => p.type === 'block').slice(0, 300).map((p) => p.id);
    ed.setSelection(ids); await raf();
    const base = ed.selectedParts().map((p) => structuredClone(p)); ed.beginEdit(); const dr = [];
    for (let i = 1; i <= 30; i++) { a = performance.now(); ed.liveApply(base, (b) => ({ pos: [b.pos[0] + i * 0.1, b.pos[1], b.pos[2]] })); ed.update(1 / 60); dr.push(performance.now() - a); }
    ed.commitEdit('Move'); out.dragMs = dr;
    // select all
    a = performance.now(); ed.selectAll(); out.selectAllMs = performance.now() - a; await raf();
    ed.clearSelection(); await raf();
    ed.update = upd;
    return out;
  });
  // preview clock (if this build has it), in its own call: SwiftShader frames are slow and one call has a 180 s protocol limit
  const pvr = await pg.evaluate(async () => {
    const ed = app.editor; const raf = () => new Promise((f) => requestAnimationFrame(f));
    if (!ed.preview || typeof ed.setPreview !== 'function') return null;
    ed.setPreview(true); await raf(); await raf();
    const pv = []; for (let i = 0; i < 40; i++) { const s = performance.now(); ed.update(1 / 60); pv.push(performance.now() - s); await raf(); }
    const n = ed.scene3d.previewCount?.() ?? null; ed.setPreview(false); return { pv, n };
  });
  if (pvr) { r.previewMs = pvr.pv; r.previewMovers = pvr.n; }
  const m = {
    parts: r.parts,
    updateP50: r2(pct(r.updateMs, 50)), updateP95: r2(pct(r.updateMs, 95)), frameP50: r2(pct(r.frameMs, 50)),
    hoverP50: r2(pct(r.hoverMs, 50)), hoverP95: r2(pct(r.hoverMs, 95)),
    marqueeMs: r2(r.marqueeMs), marqueeN: r.marqueeN,
    dragP50: r2(pct(r.dragMs, 50)), dragP95: r2(pct(r.dragMs, 95)), selectAllMs: r2(r.selectAllMs),
  };
  if (r.previewMs) { m.previewP50 = r2(pct(r.previewMs, 50)); m.previewP95 = r2(pct(r.previewMs, 95)); m.previewMovers = r.previewMovers; }
  res.metrics = m;
  log(table(Object.entries(m).map(([k, v]) => ({ metric: k, value: v })), ['metric', 'value']));
  res.summary = `${m.parts} parts: update p95 ${m.updateP95} ms, hover p95 ${m.hoverP95} ms, drag(300) p95 ${m.dragP95} ms, marquee ${m.marqueeMs} ms` + (m.previewP95 != null ? `, preview p95 ${m.previewP95} ms (${m.previewMovers} animated)` : '');
  if (A.errors.length) { res.offenders.push(...A.errors.slice(0, 10)); res.status = 'WARN'; }
} catch (e) { res.status = 'FAIL'; res.summary = String(e?.stack || e).slice(0, 400); }
await A.close();
finish(res);
