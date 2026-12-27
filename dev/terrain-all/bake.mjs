// Works out the slowest ground shapes of a level ahead of time, so that a page doesn't have to:
//   bash bake.sh LEVEL.json OUT.bin [MB]      run it again after every change to the level or to the terrain code
// OUT.bin (gzip): [length of the list, 4 bytes][list, JSON][numbers]. MB = about how big it may be; the shapes that save most time per MB go in.
import fs from 'fs'; import zlib from 'zlib';
import { castLog, terrainBlockMesh } from '/home/user/toybox/src/gfx/terrainBlock.js'; import { joinClusters } from '/home/user/toybox/src/terrain/joins.js'; import { bladeSeed } from '/home/user/toybox/src/gfx/grassBlades.js';
const [level, out, mb = 8] = process.argv.slice(2), L = JSON.parse(fs.readFileSync(level)), parts = L.parts.filter((p) => p.type === 'terrain_block');
// as in parts/land.js
const def = { joins: true, size: [8, 1, 8], props: { sides: { default: 'v2' }, join: { default: 'on' } }, buildMesh: (part, joined) => { const s = part.scale || [1, 1, 1], pr = part.props || {}; return terrainBlockMesh(8 * s[0], 1 * s[1], 8 * s[2], { style: pr.style, sides: pr.sides || 'v2', scale: s, palette: pr.$look?.palette, grass: pr.grass, crisp: false, tufts: 700, seed: bladeSeed(part.id) % 8, joined }); } };
const shuffle = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), n = u.length / 4, s = new Uint8Array(u.length); for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) s[q * n + i] = u[i * 4 + q]; return s; }; // like bytes together: packs better
const made = [];
castLog((key, i, g, ms) => { const bufs = [], A = g.attributes, rec = { at: [], n: A.position.count };
  for (const k of ['position', 'normal', 'uv', 'color']) { let a = A[k].array, size = A[k].itemSize; if (k === 'color') { const c = new Float32Array(A[k].count); let grey = true; for (let v = 0; v < c.length; v++) { c[v] = a[v * 3]; if (a[v * 3 + 1] !== c[v] || a[v * 3 + 2] !== c[v]) grey = false; } if (grey) { a = c; size = 1; } } rec.at.push([k, size]); bufs.push(shuffle(a)); }
  if (A.tbL) rec.own = 1; const known = new Set(['position', 'normal', 'uv', 'color', 'tbL', 'tbN']); for (const k in A) if (!known.has(k)) throw new Error('new attribute ' + k); if (Object.keys(g.userData).length || g.groups.length) throw new Error('more to keep');
  const I = g.index.array, d = new Int32Array(I.length); let l = 0; for (let v = 0; v < I.length; v++) { d[v] = I[v] - l; l = I[v]; } rec.i = I.length; bufs.push(shuffle(d)); const data = Buffer.concat(bufs); made.push({ key, i, rec, ms, data, mb: zlib.gzipSync(data).length / 1e6 }); });
for (const c of joinClusters(parts, () => def)) def.buildMesh(c.lead, c.blocks);
made.sort((a, b) => b.ms / b.mb - a.ms / a.mb); let size = 0, saved = 0, all = 0; const list = {}, data = []; for (const m of made) { all += m.ms; if (size + m.mb > +mb) continue; size += m.mb; saved += m.ms; (list[m.key] ||= [])[m.i] = m.rec; data.push(m); }
// the numbers in the order of the list
const order = Object.entries(list).map(([key, recs]) => [key, Array.from(recs, (r) => r || null)]), nums = order.flatMap(([key, recs]) => recs.flatMap((r, i) => (r ? [data.find((m) => m.key === key && m.i === i).data] : [])));
const head = Buffer.from(JSON.stringify(order)), pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length); const z = zlib.gzipSync(Buffer.concat([len, head, pad, ...nums]), { level: 9 }); fs.writeFileSync(out, z);
console.log(`${data.length} of ${made.length} shapes, ${(z.length / 1e6).toFixed(1)} MB, saving ${(saved / 1000).toFixed(1)} of ${(all / 1000).toFixed(1)} s`); process.exit();
