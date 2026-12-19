// Polish p2_tabpick (Task B). User: "I can't select a placed piece of encounter grass in the editor" (bt_zone).
// Every placeable def, placed in the real editor (real build, puppeteer) on a ground slab, at a small / normal / big scale (by its
// scaleMode), must be pickable with the Select tool: some point of it on screen, from a 3/4 view or from above, picks THAT part
// (Editor.hitPart, the one picker behind click-select, hover, drag-move, erase and the double-click). Then, for a representative
// subset (every def of the Volumes layer, one per category x layer, passable-by-design defs, the 12 smallest and 12 largest), the
// whole gesture chain with real mouse / key events: hover shows it, click selects it, drag moves it, Delete removes it, Shift+drag
// box-selects it. Parts inside a volume still win over the volume (editor_ux 7.3), checked with a coin inside a trigger zone.
// Root cause found: the Volumes layer (bt_zone, trigger_zone, cam_volume, vw_*_zone, wind / water currents ... VOLUME_RE) was put in
// the editor `pass` state (drawn, never picked / hovered / box-selected) outside the Volume / Wire / Water tools, so such a part
// could not be selected at all with the Select tool.
// Usage: node dev/qa/p2_pick.mjs [--json] [--dist /tmp/p2_tabpick/dist] [--only <franchise|prefix,...>] [--no-mouse] [--sample N] [--shots]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, flag, opt, log, onlyTokens } from './lib.mjs';

const DIST = ensureDist(); const ONLY = onlyTokens(); const SHOTS = flag('shots'); const OUT = opt('out', '/tmp/p2_tabpick/pick'); if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
const SAMPLE = +opt('sample', 0);
const A = await openApp(DIST, { width: 1280, height: 720 }); const { pg } = A;
await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 }); await sleep(800);
const ev = (f, ...a) => pg.evaluate(f, ...a);
const fails = []; let checks = 0;
const ok = (c, what, extra = '') => { checks++; if (!c) { fails.push(what + (extra ? ' (' + String(extra).slice(0, 200) + ')' : '')); } return !!c; };

await ev(() => {
  const app = window.app, ed = app.editor; const Q = (window.__pk = {});
  Q.idle = () => { try { ed.ui.modal?.close?.(); for (const p of window.__tbShell?.listPanels?.() || []) ed.ui.closePanel(p.id); ed.setTool('select'); ed.clearSelection(); ed.showAll?.(true); } catch (e) {} };
  Q.level = (parts = []) => { Q.idle(); ed.replaceLevel({ version: 1, name: 'P2 pick', settings: { sky: 'day', killY: -60, timeLimit: 0 }, parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [60, 1, 60], props: {} }, { id: 'st', type: 'start', pos: [-200, 1, -200], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ...parts] }, 'P2 pick'); ed.scene3d.finishAnims(); ed.refreshEditorState(true); const S = ed.scene3d; Q.top = S.entries.get('g') ? S.boxFor(S.entries.get('g')).max.y - 0.02 : 0; };
  // stand it ON the ground like the editor's placement / End (drop to ground) does: parts whose mesh hangs below their origin
  // (Beat Tiles) are not buried in the slab
  Q.seat = (pid) => { const S = ed.scene3d; const e = S.entries.get(pid); if (!e) return; e.boxDirty = true; const b = S.boxFor(e); const lift = Q.top - (b.min.y + 0.02); if (lift > 0.01) { const p = ed.store.get(pid); ed.store.patchParts([{ id: pid, patch: { pos: [p.pos[0], p.pos[1] + lift, p.pos[2]] } }]); S.finishAnims(); const e2 = S.entries.get(pid); if (e2) e2.boxDirty = true; } };
  Q.scales = (d) => { const m = d.scaleMode || 'none'; if (m === 'none') return [[1, 1, 1]]; const r = (s) => (m === 'radial' || m === 'xz' ? [s, 1, s] : m === 'y' ? [1, s, 1] : [s, s, s]); return [r(0.3), [1, 1, 1], r(4)]; };
  Q.scr = (x, y, z) => { const v = new ed.camera.position.constructor(x, y, z).project(ed.camera); const r = ed.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height, v.z]; };
  Q.frame = (box, pitch, yaw = 0.7) => {
    const c = box.getCenter(new ed.camera.position.constructor()); const s = box.getSize(new ed.camera.position.constructor()); const diag = Math.max(0.5, s.length());
    ed.cam.goalTarget.copy(c); ed.cam.goalDist = Math.max(2.5, diag * 1.35); ed.cam.goalYaw = yaw; ed.cam.goalPitch = pitch; ed.cam.snap(); ed.camera.updateMatrixWorld(); ed.camera.updateProjectionMatrix?.();
  };
  // points of the part's box on screen (lattice), first hit that picks `id`
  Q.pickable = (id) => {
    const S = ed.scene3d; const e = S.entries.get(id); if (!e) return { ok: false, why: 'no entry' };
    const box = S.boxFor(e).clone(); const r = ed.canvas.getBoundingClientRect(); const fr = [0.5, 0.2, 0.8, 0.05, 0.95, 0.35, 0.65];
    for (const [pitch, yaw] of [[0.6, 0.7], [1.45, 0.3], [0.25, 2.2]]) {
      Q.frame(box, pitch, yaw); S.partsGroup.updateMatrixWorld(true);
      for (const fx of fr) for (const fy of fr) for (const fz of fr) {
        const p = [box.min.x + (box.max.x - box.min.x) * fx, box.min.y + (box.max.y - box.min.y) * fy, box.min.z + (box.max.z - box.min.z) * fz];
        const [x, y, z] = Q.scr(...p); if (z > 1 || x < r.left + 2 || y < r.top + 2 || x > r.right - 2 || y > r.bottom - 2) continue;
        ed.setMouse({ clientX: x, clientY: y }); const hp = ed.hitPart();
        if (hp?.id === id) return { ok: true, at: [x, y], pitch, yaw };
      }
    }
    // last: around its origin (a part whose box is mostly a huge sheet, e.g. the Sea, is picked by its buoy / marker there)
    { const o = e.holder.position; const ob = new box.constructor(o.clone().addScalar(-1), o.clone().addScalar(1)); ob.max.y += 1.5;
      for (const [pitch, yaw] of [[0.6, 0.7], [1.45, 0.3]]) { Q.frame(ob, pitch, yaw); S.partsGroup.updateMatrixWorld(true);
        for (const fx of fr) for (const fy of fr) for (const fz of fr) { const [x, y, z] = Q.scr(ob.min.x + 2 * fx, ob.min.y + 3.5 * fy, ob.min.z + 2 * fz); if (z > 1 || x < r.left + 2 || y < r.top + 2 || x > r.right - 2 || y > r.bottom - 2) continue; ed.setMouse({ clientX: x, clientY: y }); if (ed.hitPart()?.id === id) return { ok: true, at: [x, y], pitch, yaw, origin: true }; } } }
    const hp = ed.hitPart();
    return { ok: false, why: 'never picked (last hit: ' + (hp ? ed.store.get(hp.id)?.type : 'nothing') + ')', pass: !!e.pass, layer: ed.layerOf(ed.store.get(id)) };
  };
  Q.sweep = (ids) => {
    const reg = ed.registry; const out = [];
    for (const id of ids) {
      const d = reg.getDef(id); if (!d) continue;
      for (const sc of Q.scales(d)) {
        const pid = 'pk_' + out.length;
        try {
          ed.store.addParts([{ id: pid, type: id, pos: [0, Q.top, 0], rot: 0, yaw: 0, scale: sc, props: ed.defaultProps ? ed.defaultProps(d) : {} }]);
          const S = ed.scene3d; S.finishAnims(); ed.refreshEditorState(true);
          Q.seat(pid);
          const e = S.entries.get(pid); if (e) { e.builtAt = -1e9; S.flushMerges(1e9); e.boxDirty = true; } // the merged state (what the editor shows 0.25 s later)
          const r = Q.pickable(pid);
          out.push({ id, sc: sc.join('x'), ok: r.ok, why: r.why || '', layer: r.layer || '' });
        } catch (err) { out.push({ id, sc: sc.join('x'), ok: false, why: 'error ' + (err?.message || err) }); }
        try { ed.store.removeParts([pid]); ed.scene3d.finishAnims(); } catch (e) {}
      }
    }
    return out;
  };
});

const all = await ev(async () => { const reg = window.app.editor.registry; await reg.ensureAll?.(); return reg.allDefs().filter((d) => !d.hidden).map((d) => ({ id: d.id, franchise: d.franchise || '', category: d.category || '', size: d.size || [1, 1, 1], passable: !!d.passable })); });
let defs = all.filter((d) => !ONLY.length || ONLY.some((t) => d.franchise === t || d.id.startsWith(t)));
if (SAMPLE) defs = defs.filter((_, i) => i % Math.max(1, Math.floor(defs.length / SAMPLE)) === 0);
log(`p2_pick: ${defs.length} defs (of ${all.length})`);
await ev(() => window.__pk.level());
const res = []; const CH = 60; const t0 = Date.now();
for (let i = 0; i < defs.length; i += CH) {
  const r = await ev((ids) => window.__pk.sweep(ids), defs.slice(i, i + CH).map((d) => d.id));
  res.push(...r);
  if ((i / CH) % 10 === 0) log(`  ${Math.min(defs.length, i + CH)}/${defs.length}  ${((Date.now() - t0) / 1000).toFixed(0)} s  unpickable so far: ${res.filter((x) => !x.ok).length}`);
}
const bad = res.filter((x) => !x.ok);
try { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(OUT + '/unpickable.json', JSON.stringify(bad, null, 1)); } catch (e) {}
for (const b of bad) ok(false, `pick ${b.id} @${b.sc}`, b.why + (b.layer ? ' layer=' + b.layer : ''));
checks += res.length - bad.length;
const byWhy = {}; for (const b of bad) { const k = (b.layer || '?') + ' | ' + b.why.replace(/\(last hit: .*\)/, ''); byWhy[k] = (byWhy[k] || 0) + 1; }
log('unpickable by cause: ' + JSON.stringify(byWhy));

// ------------------------------------------------------------------ real mouse gestures on a representative subset
if (!flag('no-mouse')) {
  const layers = await ev((ids) => { const ed = window.app.editor; return ids.map((id) => ed.layerOf({ type: id, props: {} })); }, defs.map((d) => d.id));
  const pick = new Map();
  defs.forEach((d, i) => { const L = layers[i]; if (L === 'volumes') pick.set(d.id, d); if (!pick.has('c:' + d.category + L)) pick.set('c:' + d.category + L, d); if (d.passable && ![...pick.values()].some((x) => x.passable && x.category === d.category)) pick.set('p:' + d.id, d); });
  const dim = (d) => Math.max(...d.size.map((x) => +x || 1));
  const bySize = [...defs].sort((a, b) => dim(a) - dim(b)); for (const d of [...bySize.slice(0, 12), ...bySize.slice(-12)]) pick.set('s:' + d.id, d);
  const subset = [...new Set(pick.values())];
  log(`-- mouse gestures on ${subset.length} defs`);
  const gfail = {};
  const gok = (c, id, what, extra = '') => { if (!ok(c, `${id}: ${what}`, extra)) { gfail[what] = (gfail[what] || 0) + 1; log(`  FAIL ${id}: ${what} ${extra}`); } return c; };
  let n = 0;
  const mdown = async () => { try { await pg.mouse.down(); } catch (e) { try { await pg.mouse.up(); } catch (e2) {} await pg.mouse.down(); } };
  for (const d of subset) {
    const where = await ev((id) => {
      const Q = window.__pk, ed = window.app.editor; ed.snap = false; Q.level([]); Q.level([{ id: 'T', type: id, pos: [0, Q.top, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: ed.defaultProps ? ed.defaultProps(ed.registry.getDef(id)) : {} }]);
      const S = ed.scene3d; const e = S.entries.get('T'); if (e) { e.builtAt = -1e9; S.flushMerges(1e9); e.boxDirty = true; }
      Q.seat('T'); const r = Q.pickable('T'); if (!r.ok) return null; const b = S.boxFor(S.entries.get('T'));
      return { at: r.at, box: [Q.scr(b.min.x, b.min.y, b.min.z), Q.scr(b.max.x, b.max.y, b.max.z), Q.scr(b.min.x, b.max.y, b.max.z), Q.scr(b.max.x, b.min.y, b.min.z), Q.scr(b.min.x, b.max.y, b.min.z), Q.scr(b.max.x, b.max.y, b.min.z), Q.scr(b.min.x, b.min.y, b.max.z), Q.scr(b.max.x, b.min.y, b.max.z)], pos0: ed.store.get('T').pos.slice() };
    }, d.id);
    if (!where) { gok(false, d.id, 'pickable for gestures'); continue; }
    const [x, y] = where.at;
    await pg.mouse.move(x - 20, y - 20); await pg.mouse.move(x, y, { steps: 3 }); await sleep(60);
    const hov = await ev(() => window.app.editor.hoverId); gok(hov === 'T', d.id, 'hover', hov);
    await pg.mouse.click(x, y); await sleep(80);
    const sel = await ev(() => [...window.app.editor.selection]); gok(sel.length === 1 && sel[0] === 'T', d.id, 'click selects', sel.join(','));
    if (SHOTS && n < 40) await pg.screenshot({ path: `${OUT}/sel-${String(n).padStart(2, '0')}-${d.id}.png` });
    await pg.mouse.move(x, y); await mdown(); for (let k = 1; k <= 8; k++) { await pg.mouse.move(x + k * 18, y - k * 8); await sleep(16); } await pg.mouse.up(); await sleep(120); // up-right: a grab on the Move gizmo's Y arrow (small parts) raises it
    const pos1 = await ev(() => window.app.editor.store.get('T')?.pos.slice()); gok(!!pos1 && Math.hypot(pos1[0] - where.pos0[0], pos1[1] - where.pos0[1], pos1[2] - where.pos0[2]) > 0.05, d.id, 'drag moves', JSON.stringify(pos1));
    // box select: back to the original pose, then Shift+drag a rectangle around its screen box
    await ev(() => { const ed = window.app.editor; ed.clearSelection(); });
    const bx = where.box.filter((p) => p[2] <= 1); const xs = bx.map((p) => p[0]), ys = bx.map((p) => p[1]);
    const mov = await ev(() => { // zoom out until the part's screen box sits in the middle of the view (clear of the side panels / top bar)
      const ed = window.app.editor; const b = ed.scene3d.boxFor(ed.scene3d.entries.get('T')); const Q = window.__pk; let pts = []; b.getCenter(ed.cam.goalTarget); ed.cam.snap(); ed.camera.updateMatrixWorld(); // it moved (the drag)
      for (let it = 0; it < 8; it++) {
        pts = []; for (let k = 0; k < 8; k++) pts.push(Q.scr(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z));
        if (pts.every((q) => q[2] <= 1 && q[0] > 340 && q[0] < 900 && q[1] > 120 && q[1] < 600)) break;
        ed.cam.goalDist *= 1.5; ed.cam.snap(); ed.camera.updateMatrixWorld();
      }
      return pts.filter((q) => q[2] <= 1); });
    const mx = mov.map((p) => p[0]), my = mov.map((p) => p[1]);
    const x0 = Math.max(4, Math.min(...mx) - 12), y0 = Math.max(60, Math.min(...my) - 12), x1 = Math.min(1276, Math.max(...mx) + 12), y1 = Math.min(716, Math.max(...my) + 12);
    void xs; void ys;
    await pg.keyboard.down('Shift'); await pg.mouse.move(x0, y0); await mdown(); for (let k = 1; k <= 8; k++) { await pg.mouse.move(x0 + (x1 - x0) * k / 8, y0 + (y1 - y0) * k / 8); await sleep(16); } await pg.mouse.up(); await pg.keyboard.up('Shift'); await sleep(150);
    const bsel = await ev(() => [...window.app.editor.selection]); if (!gok(bsel.includes('T'), d.id, 'box-select', `${bsel.join(',')} rect ${[x0, y0, x1, y1].map(Math.round)}`) && SHOTS) await pg.screenshot({ path: `${OUT}/boxfail-${d.id}.png` });
    await ev(() => { const ed = window.app.editor; ed.setSelection(['T']); });
    await ev(() => document.activeElement?.blur?.()); await pg.keyboard.press('Delete'); await sleep(120);
    const gone = await ev(() => !window.app.editor.store.get('T')); gok(gone, d.id, 'Delete removes');
    n++;
  }
  log('gesture failures: ' + JSON.stringify(gfail));
  // parts inside a volume still win over it; the ground under a volume does not
  const inside = await ev(() => {
    const Q = window.__pk, ed = window.app.editor;
    Q.level([]); const y = Q.top; Q.level([{ id: 'Z', type: 'trigger_zone', pos: [0, y, 0], rot: 0, yaw: 0, scale: [6, 3, 6], props: {} }, { id: 'C', type: 'coin', pos: [0, y + 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }]);
    if (!ed.store.get('Z')) return { skip: true };
    const S = ed.scene3d; Q.frame(S.boxFor(S.entries.get('Z')).clone(), 0.6, 0.7); S.partsGroup.updateMatrixWorld(true);
    const cc = S.boxFor(S.entries.get('C')).getCenter(ed.camera.position.clone()); const c = Q.scr(cc.x, cc.y, cc.z); ed.setMouse({ clientX: c[0], clientY: c[1] }); const onCoin = ed.hitPart()?.id;
    const zb = S.boxFor(S.entries.get('Z')); const g = Q.scr(zb.max.x - 0.3, zb.max.y - 0.05, zb.max.z - 0.3); ed.setMouse({ clientX: g[0], clientY: g[1] }); const onZone = ed.hitPart()?.id;
    return { onCoin, onZone };
  });
  if (!inside.skip) { ok(inside.onCoin === 'C', 'a coin inside a trigger zone is picked, not the zone', JSON.stringify(inside)); ok(inside.onZone === 'Z', 'the trigger zone itself (away from parts inside) is picked, not the ground', JSON.stringify(inside)); }
}
const errs = A.errors.filter((e) => !/favicon|404/.test(e));
await A.close();
finish({ name: 'p2_pick', status: fails.length ? 'FAIL' : 'PASS', summary: `${res.length} placements of ${defs.length} defs: ${bad.length} unpickable (${JSON.stringify(byWhy)}); ${fails.length - bad.length} other failures; ${errs.length} page errors`, metrics: { defs: defs.length, placements: res.length, unpickable: bad.length, fails: fails.length }, offenders: [...fails, ...errs.slice(0, 5).map((e) => 'page: ' + e)] });
