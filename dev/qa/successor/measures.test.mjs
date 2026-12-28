// Size arrows (key 3) and the Placement section on pieces whose size is a setting in metres (src/parts/measures.js), in the real editor:
// the Climbing Net with the mouse and the keyboard, then every such piece of the toysets, each side in turn.
//   node dev/qa/successor/measures.test.mjs [--dist <folder>] [--only=net,ladder] [--shots=<folder>]
import fs from 'fs';
import { openApp, onlyTokens, opt, finish, log, sleep } from '../lib.mjs';
const { pg, errors, close } = await openApp(process.env.QA_DIST, { width: 1280, height: 720 });
const shots = opt('shots', ''), toks = onlyTokens(); let bad = 0, n = 0;
const ok = (what, pass, more = '') => { n++; if (!pass) bad++; log(`${pass ? 'ok  ' : 'FAIL'} ${what}${more ? ': ' + more : ''}`); };
const shot = async (name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await sleep(400); await pg.screenshot({ path: `${shots}/${name}.png` }); } };
const place = (type, props = {}, more = {}) => pg.evaluate(async ([type, props, more]) => {
  const ed = app.editor; await ed.registry.ensureAll?.(); ed.setTool('select');
  ed.replaceLevel({ version: 1, name: 'sizes', settings: { sky: 'day', killY: -40 }, parts: [{ id: 'g', type: 'terrain_block', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [5, 1, 5], props: {} }, { id: 'it', type, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props, ...more }] }, 'test');
  ed.setSelection(['it']); ed.history.undoStack.length = 0;
}, [type, props, more]);
const now = () => pg.evaluate(() => { const ed = app.editor, p = ed.store.get('it'), m = ed.scene3d.entries.get('it').model; m.updateMatrixWorld(true);
  const box = ed.scene3d.boxOf(['it']); return { pos: p.pos, props: { ...p.props }, outline: ed.scene3d.sizeOf(p), model: [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z], undo: ed.history.undoStack.length }; });
const near = (a, b, e = 0.05) => Math.abs(a - b) <= e;
try {
  if (!toks?.length || toks.includes('net')) {
    await place('climb_net', { width: 3, height: 4, frame: true, style: 'rope' });
    const look = () => pg.evaluate(() => { document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }); const c = app.editor.cam; c.goalTarget.set(0, 3, 0); c.goalDist = 17; c.goalYaw = 0.35; c.goalPitch = 0.3; c.snap(); }); await look(); await sleep(400);
    await pg.keyboard.press('Digit3'); await sleep(300);
    const arrows = await pg.evaluate(() => (app.editor.scene3d.handles || []).map((h) => h.children.find((m) => m.userData.handle)?.userData.handle).filter((h) => h?.type === 'face').map((h) => h.axis + (h.sign > 0 ? '+' : '-')).sort());
    ok('the net has arrows for its width and height, and none for a depth', arrows.join() === 'x+,x-,y+,y-', arrows.join(' '));
    const at = (axis, sign, out = 0) => pg.evaluate(([axis, sign, out]) => {
      const ed = app.editor; ed.scene3d._fitHandles(); const h = ed.scene3d.handles.find((q) => q.children.some((m) => m.userData.handle?.axis === axis && m.userData.handle?.sign === sign)), v = h.position.clone().set(0, 0.26, 0).applyMatrix4(h.matrixWorld);
      v[axis] += sign * out; v.project(ed.camera); const r = ed.canvas.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    }, [axis, sign, out]);
    const pull = async (axis, sign, by, back = false) => { const a = await at(axis, sign), b = await at(axis, sign, by); await pg.mouse.move(...a); await sleep(60); await pg.mouse.down(); await pg.mouse.move(...b, { steps: 6 }); if (back) await pg.mouse.move(...a, { steps: 6 }); await pg.mouse.up(); await sleep(200); };
    await shot('net-before'); const a = await now(); await pull('y', 1, 2); const b = await now(); await shot('net-taller');
    ok('pulling the top arrow makes it taller', b.props.height > 5 && near(b.pos[1], a.pos[1]), `${a.props.height} to ${b.props.height} m`);
    await pull('x', 1, 2); const c = await now(); await shot('net-wider');
    ok('pulling a side arrow makes it wider, and the other side stays', c.props.width > 4 && near(c.pos[0] - c.props.width / 2, a.pos[0] - a.props.width / 2), `${a.props.width} to ${c.props.width} m`);
    ok('the outline is as large as the net', near(c.outline[0], c.props.width) && near(c.outline[1], c.props.height) && near(c.model[0], c.outline[0], 0.6) && near(c.model[1], c.outline[1], 0.6), `outline ${c.outline.map((v) => v.toFixed(1))}, net ${c.model.map((v) => v.toFixed(1))}`);
    await pull('y', 1, 2, true); const d = await now(); ok('an arrow pulled out and back again changes nothing', d.props.height === c.props.height, `${d.props.height} m`);
    await pg.evaluate(() => { app.editor.undo(); app.editor.undo(); }); const e = await now(); ok('undo gives the first size back', e.props.width === 3 && e.props.height === 4 && near(e.pos[0], 0));
    const where = await pg.evaluate(() => Object.fromEntries(['width', 'height', 'frame'].map((k) => { const r = document.querySelector(`[data-tb="prop:${k}"]`), s = r?.parentElement?.closest('.tb-sec, .tb-section, section, details') || r?.parentElement?.parentElement; return [k, s?.textContent.slice(0, 9) || 'missing']; })));
    ok('width and height stand under Placement, the frame under Settings', /^Placement/.test(where.width) && /^Placement/.test(where.height) && /^Settings/.test(where.frame), JSON.stringify(where));
    await pg.evaluate(() => app.editor.pickType('climb_net')); await sleep(300);
    const before = await pg.evaluate(() => Object.fromEntries(['width', 'height'].map((k) => { const r = document.querySelector(`[data-tb="prop:${k}"]`), s = r?.parentElement?.closest('.tb-sec, .tb-section, section, details') || r?.parentElement?.parentElement; return [k, s?.textContent.slice(0, 9) || 'missing']; })));
    ok('also before it is placed', /^Placement/.test(before.width) && /^Placement/.test(before.height), JSON.stringify(before)); await pg.keyboard.press('Escape');
  }
  // every piece: each arrow in turn, on a piece that is turned a little, so that the side across from it stays where it is
  const out = await pg.evaluate(async (toks) => {
    const ed = app.editor, R = ed.registry, res = []; await R.ensureAll?.(); ed.setTool('select');
    for (const def of R.allDefs()) {
      if (!def.measures || def.hidden || !R.toypackOf(def.id) || (toks?.length && !toks.some((t) => def.id.includes(t)))) continue;
      const fail = [];
      try {
        ed.replaceLevel({ version: 1, name: 'sizes', settings: { sky: 'day' }, parts: [{ id: 'it', type: def.id, pos: [2, 1, 3], rot: 1, yaw: 15, scale: [1, 1, 1], props: ed.defaultProps(def) }] }, 'test'); ed.setSelection(['it']);
        const start = JSON.stringify(ed.store.get('it')), f0 = ed.scaleFrame(); if (!f0) { res.push([def.id, 0, []]); continue; }
        let sides = 0; const end = (f, ax, s) => { const [w, h, d] = f.size; return ed.frameToWorld(f, ax === 'x' ? (s * w) / 2 : 0, ax === 'y' ? (s > 0 ? h : 0) : 0, ax === 'z' ? (s * d) / 2 : 0); };
        for (const [i, ax] of ['x', 'y', 'z'].entries()) for (const sign of [1, -1]) {
          if (!f0.axes[ax]) continue; sides++; const f = ed.scaleFrame(), hd = { type: 'face', axis: ax, sign }, [w, h, d] = f.size, A = { x: 0, y: 0, z: 0 };
          if (ax === 'y') A.y = sign > 0 ? 0 : h; else A[ax] = (-sign * (ax === 'x' ? w : d)) / 2;
          const across = end(f, ax, -sign), g = { kind: 'scale', handle: hd, frame: f, base: ed.selectedParts().map((p) => structuredClone(p)), started: true }, F = { x: 1, y: 1, z: 1 }; F[ax] = 1.5;
          ed.beginEdit(); ed.applyScaleFactors(g, F, 1.5, A, false); ed.commitEdit('Resize');
          const f1 = ed.scaleFrame(), grew = f1.size[i] / f.size[i], off = across.distanceTo(end(f1, ax, -sign)), line = ax === 'y' ? Math.abs(across.y - end(f1, ax, -sign).y) : Math.abs(across.clone().sub(end(f1, ax, -sign)).dot(ed.frameDir(f, ax)));
          if (grew < 1.2) fail.push(`${ax}${sign > 0 ? '+' : '-'} grew only ×${grew.toFixed(2)}`); if (line > 0.03) fail.push(`${ax}${sign > 0 ? '+' : '-'}: the side across from the arrow moved ${line.toFixed(2)} m (${off.toFixed(2)} in all)`);
          ed.undo(); if (JSON.stringify(ed.store.get('it')) !== start) fail.push(`${ax}: undo does not give it back`); ed.setSelection(['it']);
        }
        res.push([def.id, sides, fail]);
      } catch (e) { res.push([def.id, 0, ['threw ' + (e.stack || e).toString().split('\n').slice(0, 2).join(' ')]]); }
    }
    return res;
  }, toks);
  for (const [id, sides, fail] of out) ok(`${id}, ${sides} arrows`, !fail.length, fail.join('; '));
  ok('no errors on the page', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await close(); }
finish({ name: 'measures', status: bad || !n ? 'FAIL' : 'PASS', summary: `${n} checks, ${bad} failed` });
process.exit(process.exitCode || 0);
