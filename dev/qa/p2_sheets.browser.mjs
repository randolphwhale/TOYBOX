// p2_coherence (v3 polish round 2, docs/V3_POLISH.md): labelled contact sheets of EVERY visible part def, each part framed on
// its own (camera fitted to its visible bounds, 3/4 view from the front-right, shadows following it, on a small floor plate),
// grouped by franchise (core / kits / packs first), so a person can judge "does it read as its name?" for all ~6000 defs.
// Each sheet is COLS x ROWS cells with the def label + id under each thumbnail. Also writes sheets/index.json (sheet -> ids) and
// bounds.json (per def: visible bounding box size, mesh count, lowest visible y) for dev/qa/p2_coherence.mjs.
// Usage: node dev/qa/p2_sheets.browser.mjs [--dist /tmp/p2_coherence/dist] [--out /tmp/p2_coherence/sheets] [filter]
//   (filter: franchise id or id substring). Takes a heavy-test slot (openApp).
import fs from 'fs';
import path from 'path';
import { openApp, opt, finish, log, FILTER, ensureDist, ARGS } from './lib.mjs';

const dist = ensureDist(); const out = opt('out', '/tmp/p2_coherence/sheets'); fs.mkdirSync(out, { recursive: true });
const IDS = opt('ids', '') ? new Set(opt('ids', '').split(',')) : null; // --ids a,b,c: just these (close-up sheets: --cell 380 --cols 4 --rows 3)
const COLS = +opt('cols', 10), ROWS = +opt('rows', 8), CELL = +opt('cell', 156), PER = COLS * ROWS, BATCH = Math.min(40, PER);
const A = await openApp(dist, { width: CELL * 2, height: CELL * 2 }); const { pg } = A;
const defs = await pg.evaluate(async (filter, ids) => {
  const reg = app.editor.registry; await reg.ensureAll?.();
  const g = (d) => d.franchise || (d.kit ? 'kit:' + d.kit : d.pack ? 'pack:' + d.pack : 'core');
  return reg.allDefs().filter((d) => !d.hidden && (ids ? ids.includes(d.id) : !filter || d.id.includes(filter) || d.franchise === filter || g(d) === filter)).map((d) => ({ id: d.id, label: d.label || d.id, group: g(d), cat: d.category || '' }));
}, FILTER, IDS ? [...IDS] : null);
if (ARGS.includes('--mixed')) defs.forEach((d) => { d.group = 'mixed'; }); // close-up sheets: one run of sheets, any franchise
const groups = [...new Set(defs.map((d) => d.group))].sort((a, b) => (a === 'core' ? -1 : b === 'core' ? 1 : a.localeCompare(b)));
defs.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.cat.localeCompare(b.cat) || a.id.localeCompare(b.id));
log(`p2_sheets: ${defs.length} defs in ${groups.length} groups`);
// in-page renderer: take over the app loop, build BATCH parts at a time (spaced far apart), frame + render each into a cell
await pg.evaluate((CELL, COLS, ROWS) => {
  app.renderer.setAnimationLoop(null); app.renderer.setPixelRatio(1); app.renderer.setSize(CELL * 2, CELL * 2);
  const sheet = document.createElement('canvas'); sheet.width = COLS * CELL; sheet.height = ROWS * CELL; window.__sheet = sheet;
  window.__ctx = sheet.getContext('2d');
}, CELL, COLS, ROWS);
const bounds = {}; const index = []; const offenders = [];
let sheetNo = 0, cellNo = 0, lastGroup = null;
const flush = async () => {
  if (!cellNo) return;
  const data = await pg.evaluate(() => { const u = window.__sheet.toDataURL('image/png'); window.__ctx.fillStyle = '#222'; window.__ctx.fillRect(0, 0, window.__sheet.width, window.__sheet.height); return u; });
  const file = path.join(out, String(sheetNo).padStart(3, '0') + '_' + index[index.length - 1].group.replace(/[^a-z0-9]+/gi, '_') + '.png');
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); sheetNo++; cellNo = 0;
};
await pg.evaluate(() => { window.__ctx.fillStyle = '#222'; window.__ctx.fillRect(0, 0, window.__sheet.width, window.__sheet.height); });
for (let i = 0; i < defs.length; i += BATCH) {
  let chunk = defs.slice(i, i + BATCH);
  // a sheet never mixes groups: cut the chunk at a group change
  const g0 = chunk[0].group; const cut = chunk.findIndex((d) => d.group !== g0); if (cut > 0) { chunk = chunk.slice(0, cut); i -= BATCH - cut; }
  if (lastGroup !== null && g0 !== lastGroup) await flush(); lastGroup = g0;
  if (cellNo === 0) index.push({ sheet: sheetNo, group: g0, ids: [] });
  const e0 = A.errors.length;
  const res = await pg.evaluate(async (chunk, CELL, COLS, startCell) => {
    const SP = 300; const parts = [{ id: 'st', type: 'start', pos: [0, -300, -3000], props: {} }];
    chunk.forEach((d, j) => { parts.push({ id: 'g' + j, type: d.id, pos: [j * SP, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }); parts.push({ id: 'f' + j, type: 'shape_plate', pos: [j * SP, -0.13, 0], rot: 0, yaw: 0, scale: [8, 0.1, 8], props: { color: '#5d6670' } }); });
    const level = { version: 1, name: 'p2sheet', settings: { sky: 'day', killY: -1e5, noBatch: true }, parts };
    app.showBackdrop(level);
    const t0 = performance.now(); while (!app.front?.world && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 30));
    const w = app.front?.world; if (!w) return { err: 'no world' };
    const cam = app.camera;
    const V = cam.position.constructor; const out = [];
    const ctx = window.__ctx; const r = app.renderer;
    for (let j = 0; j < chunk.length; j++) {
      const ents = w.entities.filter((e) => e.part?.id === 'g' + j && e.object3D);
      const min = new V(1e9, 1e9, 1e9), max = new V(-1e9, -1e9, -1e9); let meshes = 0; const tmp = new V();
      for (const e of ents) {
        e.object3D.updateMatrixWorld(true);
        e.object3D.traverseVisible((o) => {
          if (!(o.isMesh || o.isSprite || o.isPoints || o.isLine) || !o.geometry?.attributes?.position) return;
          if (o.material && (Array.isArray(o.material) ? o.material.every((m) => m.visible === false || m.opacity === 0) : o.material.visible === false || o.material.opacity === 0)) return;
          meshes++;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; if (!bb || !isFinite(bb.min.x)) return;
          const n = o.isInstancedMesh ? o.count : 1; const m = o.matrixWorld.clone(); const im = m.clone();
          for (let k = 0; k < n; k++) {
            if (o.isInstancedMesh) { o.getMatrixAt(k, im); im.premultiply(m); } else im.copy(m);
            for (let c = 0; c < 8; c++) { tmp.set(c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z).applyMatrix4(im); min.min(tmp); max.max(tmp); }
          }
        });
      }
      const ok = meshes > 0 && max.x > min.x - 1e-6;
      const cx = ok ? (min.x + max.x) / 2 : j * SP, cy = ok ? (min.y + max.y) / 2 : 0.5, cz = ok ? (min.z + max.z) / 2 : 0;
      const ex = ok ? [max.x - min.x, max.y - min.y, max.z - min.z] : [1, 1, 1];
      const rad = Math.max(0.4, Math.hypot(...ex) / 2);
      const dir = new V(0.62, 0.5, 1).normalize(); const dist = rad / Math.sin((cam.fov * Math.PI) / 360) * 1.05;
      cam.aspect = 1; cam.near = Math.max(0.02, dist / 200); cam.far = dist * 6; cam.updateProjectionMatrix();
      cam.position.set(cx + dir.x * dist, cy + dir.y * dist, cz + dir.z * dist); cam.lookAt(cx, cy, cz);
      try { app.env.update(0, new V(j * SP, 0, 0)); } catch (e) {}
      r.render(app.scene, cam);
      const cell = startCell + j; const x = (cell % COLS) * CELL, y = Math.floor(cell / COLS) * CELL;
      ctx.drawImage(r.domElement, 0, 0, r.domElement.width, r.domElement.height, x, y, CELL, CELL);
      ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(x, y + CELL - 26, CELL, 26);
      ctx.fillStyle = ok ? '#fff' : '#f66'; ctx.font = `bold ${CELL > 200 ? 15 : 11}px sans-serif`; ctx.fillText(String(chunk[j].label).slice(0, 26), x + 3, y + CELL - 14);
      ctx.fillStyle = '#bbb'; ctx.font = '9px sans-serif'; ctx.fillText(chunk[j].id.slice(0, 30), x + 3, y + CELL - 3);
      ctx.strokeStyle = '#000'; ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
      out.push({ id: chunk[j].id, ents: ents.length, meshes, size: ex.map((v) => +v.toFixed(3)), minY: ok ? +min.y.toFixed(3) : null, maxY: ok ? +max.y.toFixed(3) : null, off: ok ? [+(cx - j * SP).toFixed(2), +cz.toFixed(2)] : null });
    }
    return { out };
  }, chunk.slice(0, PER - cellNo), CELL, COLS, cellNo);
  // (chunk never exceeds the remaining cells: BATCH divides PER)
  if (res.err) { offenders.push(`${chunk[0].id}..: ${res.err}`); continue; }
  for (const o of res.out) { bounds[o.id] = o; index[index.length - 1].ids.push(o.id); }
  const errs = A.errors.slice(e0); if (errs.length) offenders.push(`${chunk.map((d) => d.id).slice(0, 3).join(',')}..: ${errs[0]}`);
  cellNo += res.out.length;
  if (cellNo >= PER) { await flush(); if (i + BATCH < defs.length && defs[i + chunk.length]?.group === g0) index.push({ sheet: sheetNo, group: g0, ids: [] }); }
  if ((i / BATCH) % 10 === 0) log(`  ${i}/${defs.length}`);
}
await flush();
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index.filter((x) => x.ids.length), null, 1));
fs.writeFileSync(path.join(out, 'bounds.json'), JSON.stringify(bounds));
await A.close();
const invisible = Object.values(bounds).filter((b) => !b.meshes).map((b) => b.id);
finish({ name: 'p2_sheets', status: offenders.length ? 'WARN' : 'PASS', summary: `${defs.length} defs on ${sheetNo} sheets; ${invisible.length} with nothing visible; ${offenders.length} batches with errors`, metrics: { defs: defs.length, sheets: sheetNo, invisible: invisible.length }, offenders: [...offenders, ...invisible.map((x) => 'invisible: ' + x)] });
