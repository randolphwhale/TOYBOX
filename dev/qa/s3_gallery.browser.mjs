// S3 sweep: contact sheets of EVERY visible part def in the real build (game lighting, shadows, sky), so a person can look
// at all ~2,400 parts for unfinished / glitched visuals (missing textures, magenta, floating or sunken pieces, inside-out
// faces, stretched patterns, shadow acne). Parts are sorted by size and laid out 5 x 3 per frame on a plain floor, each frame
// framed to its largest part. Optional --scale=<s> builds every part at that uniform scale (xyz / uniform parts; radial ones
// get [s,1,s]) to look at small / huge versions. Reports per-frame console errors and parts that build empty.
// Usage: node dev/qa/s3_gallery.browser.mjs [--dist /tmp/s3/dist] [--out /tmp/s3/gallery] [--scale 1] [--stretch=1,4,1] [filter] [--json]
//   then: montage the frames (they are numbered) and look at them.
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, finish, log, FILTER, ensureDist } from './lib.mjs';

const dist = ensureDist(); const out = opt('out', '/tmp/s3/gallery'); fs.mkdirSync(out, { recursive: true });
const S = +opt('scale', 1); const PER = 15, COLS = 5;
const ST = opt('stretch', '') ? opt('stretch', '').split(',').map(Number) : null; // --stretch=1,4,1: xyz parts at that non-uniform scale (others at 1)
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
const defs = await pg.evaluate(async (filter) => {
  const reg = app.editor.registry; await reg.ensureAll?.();
  return reg.allDefs().filter((d) => !d.hidden && (!filter || d.id.includes(filter) || d.franchise === filter)).map((d) => ({ id: d.id, size: d.size || [1, 1, 1], mode: d.scaleMode || 'none' }));
}, FILTER);
const dim = (d) => Math.max(...d.size.map((x) => +x || 1));
defs.sort((a, b) => dim(a) - dim(b));
log(`s3_gallery: ${defs.length} defs, ${Math.ceil(defs.length / PER)} frames, scale ${S}`);
const offenders = []; const index = [];
for (let f = 0; f * PER < defs.length; f++) {
  const chunk = defs.slice(f * PER, f * PER + PER); const e0 = A.errors.length;
  const sc = (d) => (ST ? (d.mode === 'xyz' ? ST : [1, 1, 1]) : d.mode === 'none' ? [1, 1, 1] : d.mode === 'radial' || d.mode === 'xz' ? [S, 1, S] : [S, S, S]);
  const cell = Math.max(2.5, ...chunk.map((d) => dim(d) * Math.max(...sc(d)))) * 1.25;
  const parts = [{ id: 'st', type: 'start', pos: [0, -200, -400], props: {} }];
  const rows = Math.ceil(chunk.length / COLS);
  chunk.forEach((d, i) => parts.push({ id: 'g' + i, type: d.id, pos: [((i % COLS) - (COLS - 1) / 2) * cell, 0, (Math.floor(i / COLS) - (rows - 1) / 2) * cell], rot: 0, yaw: 0, scale: sc(d), props: {} }));
  const W = COLS * cell + cell, D = rows * cell + cell;
  parts.push({ id: 'floor', type: 'shape_plate', pos: [0, -0.06, 0], rot: 0, yaw: 0, scale: [W / 2, 0.24, D / 2], props: {} });
  const level = { version: 1, name: 'gallery', settings: { sky: 'day', killY: -1e5 }, parts };
  const res = await pg.evaluate(async (level, cell, W, D) => {
    app.showBackdrop(level);
    const t0 = performance.now(); while (!app.front?.world && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 50));
    const w = app.front?.world; if (!w) return { err: 'no world' };
    const R = Math.max(W, D);
    try { app.editor.focus?.set?.(0, 0, 0); } catch (e) {} // backdrop shadows follow the editor focus (see HOOKS3 S3 request)
    app._frontFrame = function () { this.camera.position.set(0, R * 0.3, R * 0.5); this.camera.lookAt(0, cell * 0.1, -cell * 0.05); };
    const got = new Set(w.entities.map((e) => e.part?.id)); const empty = level.parts.filter((p) => p.id.startsWith('g') && !got.has(p.id)).map((p) => p.type); // no entity at all (instanced pickups have no own mesh, so meshes are not counted)
    return { empty };
  }, level, cell, W, D);
  await sleep(900);
  const file = path.join(out, String(f).padStart(3, '0') + '.png');
  await pg.screenshot({ path: file });
  const errs = A.errors.slice(e0);
  index.push({ frame: f, ids: chunk.map((d) => d.id), empty: res.empty, errs });
  if (res.err) offenders.push(`frame ${f}: ${res.err}`);
  if (errs.length) offenders.push(`frame ${f} (${chunk.map((d) => d.id).join(',')}): ${errs[0]}`);
  if (f % 20 === 0) log(`  frame ${f}`);
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
await A.close();
const empties = index.flatMap((x) => x.empty || []);
finish({ name: 's3_gallery', status: offenders.length ? 'FAIL' : 'PASS', summary: `${defs.length} defs in ${index.length} frames at scale ${S}; ${offenders.length} frames with errors; ${empties.length} parts spawn no entity (${empties.slice(0, 6).join(', ')})`, metrics: { defs: defs.length, frames: index.length, errorFrames: offenders.length, empty: empties.length }, offenders });
