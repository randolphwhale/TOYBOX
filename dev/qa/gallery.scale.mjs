// Stream 0D. Scale correctness (PLAN3 3.5 / 6): every scalable part def (scaleMode != 'none') is built at scale 1 and 6
// (uniform / xyz -> [6,6,6]; radial / xz -> [6,1,6]) in a headless World (settings.noBatch so meshes stay on the entity).
// For every textured mesh (material.map, any material of a multi-material) we sum UV area and world-space area
// (matrixWorld incl. entity scale, InstancedMesh instances) -> UV density (uv^2 per m^2). The linear ratio
//   ratio = sqrt(density@6 / density@1)
// is 1.0 for world-scale UVs (kit.boxUV, the PLAN3 target) and 1/6 = 0.17 for fixed UVs (pattern stretches: "stops tiling").
// Offender: |ratio - 1| > 15%. Also reports triangle counts at scale 6 (budget warn > 20k / part) and parts with NO textured
// mesh (pattern-free: flagged separately, not offenders). Materials with userData.worldUV (world-space shader UVs) are skipped.
// Canvas textures need a DOM: a minimal document stub is installed (lib.installDomStub) so materials.tex() returns textures.
// Usage: node dev/qa/gallery.scale.mjs [--json] [idFilter] [--all (list every offender)]
import { installDomStub, engine, makeWorld, silence, finish, flag, FILTER, log, table, r2 } from './lib.mjs';
installDomStub();
const E = await engine();
const { THREE, registry } = E;
const TOL = 0.15, SCALE = 6, TRI_WARN = 20000, BATCH = 120;

const defs = registry.allDefs().filter((d) => (d.scaleMode ?? 'none') !== 'none' && d.scaleMode !== 'uniform' /* S3: uniform = models, patterns scale with them */ && !d.hidden && (!FILTER || d.id.includes(FILTER)));
const scaleFor = (d, s) => (d.scaleMode === 'radial' || d.scaleMode === 'xz' ? [s, 1, s] : [s, s, s]);

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _im = new THREE.Matrix4();
function measureObject(root) {
  let uv = 0, area = 0, tris = 0, textured = 0, meshes = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    meshes++;
    const g = o.geometry, pos = g.attributes.position, uva = g.attributes.uv, idx = g.index;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const nTri = (idx ? idx.count : pos.count) / 3; const inst = o.isInstancedMesh ? o.count : 1; tris += nTri * inst;
    if (!uva || !o.visible) return;
    const texMat = (mi) => { const m = mats[mi] || mats[0]; return !!(m && m.map && !m.userData?.worldUV && !m.userData?.decal); };
    const groups = g.groups?.length && Array.isArray(o.material) ? g.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }];
    for (let k = 0; k < inst; k++) {
      _m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, _im); _m.multiply(_im); }
      for (const gr of groups) {
        if (!texMat(gr.materialIndex)) continue; textured = 1;
        const end = Math.min(gr.start + gr.count, idx ? idx.count : pos.count);
        for (let i = gr.start; i + 2 < end; i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          _a.fromBufferAttribute(pos, i0).applyMatrix4(_m); _b.fromBufferAttribute(pos, i1).applyMatrix4(_m); _c.fromBufferAttribute(pos, i2).applyMatrix4(_m);
          const A = _b.sub(_a).cross(_c.sub(_a)).length() * 0.5; if (!(A > 1e-9)) continue;
          const u0 = uva.getX(i0), v0 = uva.getY(i0), u1 = uva.getX(i1) - u0, v1 = uva.getY(i1) - v0, u2 = uva.getX(i2) - u0, v2 = uva.getY(i2) - v0;
          uv += Math.abs(u1 * v2 - u2 * v1) * 0.5; area += A;
        }
      }
    }
  });
  return { uv, area, tris, textured: !!textured, meshes, density: area > 0 ? uv / area : 0 };
}

async function buildAll(list, s) {
  const out = new Map();
  for (let i = 0; i < list.length; i += BATCH) {
    const chunk = list.slice(i, i + BATCH);
    const parts = [{ id: 'st', type: 'start', pos: [0, 200, 0], props: {} }];
    chunk.forEach((d, j) => parts.push({ id: 'q' + j, type: d.id, pos: [(j % 12) * 60, 0, Math.floor(j / 12) * 60], rot: 0, yaw: 0, scale: scaleFor(d, s), props: {} }));
    const q = silence(); let w;
    try {
      w = await makeWorld({ version: 1, name: 'qa-gallery', settings: { killY: -1000 }, parts }, { scene: false, noBatch: true });
      for (let f = 0; f < 2; f++) w.update(1 / 60);
      for (const e of w.entities) { const id = e.part?.id; if (!id?.startsWith('q') || !e.object3D) continue; const d = chunk[+id.slice(1)]; if (d && !out.has(d.id)) out.set(d.id, measureObject(e.object3D)); }
    } catch (err) { /* whole batch failed: parts missing from out */ }
    finally { try { w?.dispose(); } catch (e) {} q.restore(); }
  }
  return out;
}

const m1 = await buildAll(defs, 1), m6 = await buildAll(defs, SCALE);
const rows = []; let untex = 0, missing = 0;
const byFr = {};
for (const d of defs) {
  const a = m1.get(d.id), b = m6.get(d.id);
  if (!a || !b) { missing++; continue; }
  if (b.tris > TRI_WARN) rows.push({ id: d.id, kind: 'tris', ratio: null, tris6: b.tris, fr: d.franchise });
  if (!a.textured || !(a.density > 0) || !(b.density > 0)) { untex++; continue; }
  const ratio = Math.sqrt(b.density / a.density);
  const r = { id: d.id, kind: 'uv', ratio: r2(ratio, 3), tris6: b.tris, fr: d.franchise, mode: d.scaleMode, cat: d.category };
  rows.push(r);
}
const uvRows = rows.filter((r) => r.kind === 'uv');
const off = uvRows.filter((r) => Math.abs(r.ratio - 1) > TOL).sort((x, y) => Math.abs(Math.log(x.ratio)) < Math.abs(Math.log(y.ratio)) ? 1 : -1);
for (const r of off) byFr[r.fr] = (byFr[r.fr] || 0) + 1;
const heavy = rows.filter((r) => r.kind === 'tris').sort((x, y) => y.tris6 - x.tris6);
log(`scalable defs ${defs.length}; textured ${uvRows.length}; untextured ${untex}; build failures ${missing}`);
log(`UV-density offenders (|ratio-1| > ${TOL * 100}%): ${off.length} / ${uvRows.length}`);
log('offenders by franchise: ' + Object.entries(byFr).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
log(table(off.slice(0, flag('all') ? 1e9 : 30), ['id', 'fr', 'cat', 'mode', 'ratio', 'tris6']));
if (heavy.length) { log(`\nparts over ${TRI_WARN} triangles at scale ${SCALE}: ${heavy.length}`); log(table(heavy.slice(0, 10), ['id', 'fr', 'tris6'])); }
finish({
  name: 'gallery.scale', status: off.length ? 'FAIL' : 'PASS',
  summary: `${off.length}/${uvRows.length} textured scalable parts lose UV density at scale ${SCALE} (>15%); ${untex} untextured, ${heavy.length} over ${TRI_WARN} tris, ${missing} failed to build`,
  metrics: { scalable: defs.length, textured: uvRows.length, offenders: off.length, untextured: untex, heavy: heavy.length, failed: missing, byFranchise: byFr },
  offenders: off.map((r) => `${r.id} (${r.fr}/${r.cat}, ${r.mode}) ratio ${r.ratio}`),
  notes: heavy.slice(0, 10).map((r) => `${r.id} ${r.tris6} tris @x${SCALE}`),
});
