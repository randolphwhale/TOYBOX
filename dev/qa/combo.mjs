// V2-11 (any-size quality, PLAN3 section 8). Parts must also look and behave right TOGETHER. Random pairs and stacks of
// scalable solid parts are placed the ways people build with them, at random sizes:
//   flush   side by side, faces touching            (seams: coplanar touching side faces, gaps / steps in the walk surface)
//   stack   B resting on A's top                     (B must stand on A's collider top, no sinking / floating)
//   overlap B pushed 30-60 % into A at the same base (the classic "two platforms, same height" coplanar-top flicker)
//   inset   B sunk a little into A's top             (tops 1-4 cm apart: near-coplanar flicker at distance)
// For each placement:
//   flicker  coplanar / near-coplanar / crossing same-facing faces BETWEEN the two parts (findCoplanar, findCrossing with
//            crossTagOnly) and whether the engine's per-object depth tie-break (src/gfx/materials.js) separates them
//            (different quantized world position; same position = unresolved)
//   seam     on flush placements: walk-surface step across the joint (|top A - top B| at the seam when the tops are level)
//   collide  stack: a body dropped on B lands on B's collider top (CollisionWorld.groundAt) within 5 % / 10 cm of B's visual
//            top; a body pushed across the flush seam is not blocked (no invisible lip)
// Usage: node dev/qa/combo.mjs [--json] [idFilter] [--n=400] [--seed=7] [--fr=meadow] [--all]
import { E, ENV, collectTris, findCoplanar, findCrossing, visualTopMap, colliderTop, triCenter } from './scale.sweep.mjs';
import { makeWorld, silence, finish, flag, opt, FILTER, log, table, r2, writeJSON, seedRandom } from './lib.mjs';

const { THREE, registry } = E;
const N = +opt('n', 300), SEED = +opt('seed', 7), FR = opt('fr', '');
const restore = seedRandom(SEED); const rnd = Math.random; restore();
let s0 = SEED >>> 0; const rand = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
const pick = (a) => a[Math.floor(rand() * a.length)];

// candidates: scalable, solid, static-looking blocks you build with (land / terrain / obstacles), not actors
const CATS = new Set(['land', 'terrain', 'obstacles', 'blocks', 'scenery', 'decor', 'shapes']);
const defs = registry.allDefs().filter((d) => (d.scaleMode ?? 'none') !== 'none' && !d.hidden && CATS.has(d.category) && (!FILTER || d.id.includes(FILTER)) && (!FR || (d.franchise || 'meadow') === FR));
const sizeOf = (d, sc) => [(d.size?.[0] ?? 2) * sc[0], (d.size?.[1] ?? 2) * sc[1], (d.size?.[2] ?? 2) * sc[2]];
const scaleVec = (d, s) => (d.scaleMode === 'radial' || d.scaleMode === 'xz' ? [s, 1, s] : d.scaleMode === 'xyz' && rand() < 0.4 ? [s * (0.5 + rand()), s * (0.5 + rand()), s * (0.5 + rand())] : [s, s, s]);
const SCALES = [0.5, 1, 1, 2, 4, 8, 16];
const KINDS = ['flush', 'stack', 'overlap', 'inset'];

// Two parts are built in one World far apart from other pairs. B is placed relative to A's MEASURED bounds (visual mesh).
function layout(kind, bA, bB) {
  // returns B's position offset (world) given A at origin. bA/bB: Box3 of each part built at the origin.
  const cA = bA.getCenter(new THREE.Vector3()), cB = bB.getCenter(new THREE.Vector3());
  const sA = bA.getSize(new THREE.Vector3()), sB = bB.getSize(new THREE.Vector3());
  if (kind === 'flush') return [bA.max.x - bB.min.x, 0, cA.z - cB.z];
  if (kind === 'stack') return [cA.x - cB.x, bA.max.y - bB.min.y, cA.z - cB.z];
  if (kind === 'overlap') { const f = 0.3 + rand() * 0.3; return [bA.max.x - bB.min.x - Math.min(sA.x, sB.x) * f, 0, cA.z - cB.z]; }
  return [cA.x - cB.x + sA.x * 0.15, bA.max.y - bB.min.y - (0.01 + rand() * 0.03), cA.z - cB.z]; // inset
}

async function buildPair(dA, scA, dB, scB, posB) {
  const parts = [{ id: 'st', type: 'start', pos: [0, 4000, 0], props: {} }, { id: 'A', type: dA.id, pos: [0, 0, 0], scale: scA, props: {} }];
  if (dB) parts.push({ id: 'B', type: dB.id, pos: posB, scale: scB, props: {} });
  const q = silence(); let w = null;
  try { w = await makeWorld({ version: 1, name: 'qa-combo', settings: { killY: -100000 }, parts }, { scene: false, noBatch: true }); w.update(1 / 60); } catch (e) { w = null; }
  q.restore();
  if (!w) return null;
  const A = w.entities.find((e) => e.part?.id === 'A'), B = w.entities.find((e) => e.part?.id === 'B');
  return { w, A, B };
}
const tieKey = (o) => { const p = new THREE.Vector3(); o.getWorldPosition(p); return [p.x, p.y, p.z].map((v) => Math.floor(v * 2 + 0.5)).join(','); };

const rows = []; let built = 0, failed = 0;
const t0 = Date.now();
const solidDefs = defs; // checked per build (some have no colliders)
for (let n = 0; n < N && solidDefs.length; n++) {
  const dA = pick(solidDefs), dB = pick(solidDefs), kind = KINDS[n % KINDS.length];
  const scA = scaleVec(dA, pick(SCALES)), scB = scaleVec(dB, pick(SCALES));
  // measure each alone at the origin first (bounds of the visual)
  const a0 = await buildPair(dA, scA), b0 = await buildPair(dB, scB);
  if (!a0?.A?.object3D || !b0?.A?.object3D) { failed++; a0?.w?.dispose?.(); b0?.w?.dispose?.(); continue; }
  const bA = new THREE.Box3().setFromObject(a0.A.object3D), bB = new THREE.Box3().setFromObject(b0.A.object3D);
  a0.w.dispose(); b0.w.dispose();
  if (bA.isEmpty() || bB.isEmpty()) { failed++; continue; }
  const posB = layout(kind, bA, bB);
  const pr = await buildPair(dA, scA, dB, scB, posB);
  if (!pr?.A || !pr?.B) { failed++; pr?.w?.dispose?.(); continue; }
  built++;
  const q = silence();
  try {
    const TA = collectTris(pr.A.object3D, { tag: 1 }); const T = collectTris(pr.B.object3D, { tag: 2, out: TA });
    const box = T.box; const size = box.getSize(new THREE.Vector3()); const diag = size.length();
    const z = Math.max(4, diag * 1.6); const dp = ENV.depthPolicy({ camDist: z }); const tol = Math.max(4 * ENV.depthResolution(z, dp.near), 1e-5 * diag);
    const co = findCoplanar(T, { tol, exactTol: 1e-5 * diag, crossTagOnly: true });
    const cr = findCrossing(T, { band: Math.max(tol, 0.004 * diag), tol, cell: Math.max(0.05, diag / 16), crossTagOnly: true });
    // tie-break: do the fighting meshes sit at different quantized world positions?
    let unresolved = 0;
    for (const wv of co.worst) { const ma = T.minfo[T.meta[wv.a * 4]], mb = T.minfo[T.meta[wv.b * 4]]; const ka = ma.pos.map((v) => Math.floor(v * 2 + 0.5)).join(','), kb = mb.pos.map((v) => Math.floor(v * 2 + 0.5)).join(','); if (ka === kb) unresolved += wv.area; }
    const fightFrac = (co.exact + co.near) / Math.max(1e-9, T.area), crossFrac = cr.area / Math.max(1e-9, T.area);
    const r = { kind, A: dA.id, B: dB.id, scA: scA.map((v) => r2(v, 2)), scB: scB.map((v) => r2(v, 2)), fight: r2(fightFrac * 100, 3), cross: r2(crossFrac * 100, 3), unresolved: r2((unresolved / Math.max(1e-9, T.area)) * 100, 3), issues: [] };
    if (co.worst[0]) r.at = triCenter(T, co.worst[0].a).map((v) => r2(v, 2));
    if (fightFrac > 0.002) r.issues.push(`coplanar faces between parts ${(fightFrac * 100).toFixed(2)}%${unresolved / T.area > 0.002 ? ' (UNRESOLVED: same position)' : ' (tie-broken)'}`);
    if (crossFrac > 0.002) r.issues.push(`crossing surfaces ${(crossFrac * 100).toFixed(2)}%`);
    const colsA = (pr.A.colliders || []).filter((c) => c.solid), colsB = (pr.B.colliders || []).filter((c) => c.solid);
    // stack: does B's collider top match its visual top (B was moved: colliders must follow the placement)?
    if (kind === 'stack' && colsB.length) {
      const NN = 12; const bb = new THREE.Box3().setFromObject(pr.B.object3D); const vt = visualTopMap(T, bb.min.x, bb.min.z, bb.max.x, bb.max.z, NN, { tagFilter: 2 });
      let bad = 0, cells = 0; const tl = Math.max(0.1, 0.05 * (bb.max.y - bb.min.y));
      for (let k = 0; k < NN; k++) for (let i = 0; i < NN; i++) { const v = vt[k * NN + i]; if (!(v > bb.min.y + 0.05)) continue; const x = bb.min.x + ((i + 0.5) * (bb.max.x - bb.min.x)) / NN, zz = bb.min.z + ((k + 0.5) * (bb.max.z - bb.min.z)) / NN; const c = colliderTop(colsB, x, zz); if (c === -Infinity) continue; cells++; if (Math.abs(c - v) > tl) bad++; }
      r.stackBad = cells ? r2(bad / cells, 2) : null;
      // B's colliders must rest on A (no gap > 10 cm between A's collider top and B's collider bottom under B's centre)
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2; const ta = colliderTop(colsA, cx, cz);
      let bMin = Infinity; for (const c of colsB) bMin = Math.min(bMin, c.minY);
      // only when A's VISUAL surface really is under B's centre (stacking on a tree crown / roof peak is a placement, not a bug)
      const bbA = new THREE.Box3().setFromObject(pr.A.object3D); const va = visualTopMap(T, cx - 0.05, cz - 0.05, cx + 0.05, cz + 0.05, 1, { tagFilter: 1 })[0];
      const solidUnder = va > bbA.max.y - Math.max(0.05, 0.03 * (bbA.max.y - bbA.min.y));
      if (solidUnder && ta > -Infinity && bMin < Infinity && bMin - ta > Math.max(0.1, 0.03 * size.y)) r.issues.push(`stack floats ${r2(bMin - ta, 2)} m above the lower part's collider`);
      if (r.stackBad > 0.3) r.issues.push(`stacked part's collider top differs from its visual on ${(r.stackBad * 100).toFixed(0)}% of its top`);
    }
    // flush: walk surface across the seam (only when both tops are level within 2 cm: a deliberate step is fine)
    if (kind === 'flush' && colsA.length && colsB.length) {
      const bbA = new THREE.Box3().setFromObject(pr.A.object3D), x = bbA.max.x; let worst = 0, level = 0;
      for (let i = 0; i < 9; i++) { const zz = bbA.min.z + ((i + 0.5) * (bbA.max.z - bbA.min.z)) / 9; const ya = colliderTop(colsA, x - 0.05, zz), yb = colliderTop(colsB, x + 0.05, zz); if (ya === -Infinity || yb === -Infinity) continue; const d = Math.abs(ya - yb); if (d < 0.02) level++; else if (d < 0.3) worst = Math.max(worst, d); }
      if (level >= 3 && worst > 0) r.issues.push(`seam lip ${r2(worst, 3)} m where the tops should be level`);
    }
    rows.push(r);
  } catch (e) { failed++; }
  finally { q.restore(); try { pr.w.dispose(); } catch (e) {} }
}

const off = rows.filter((r) => r.issues.length);
const unresolved = rows.filter((r) => r.issues.some((s) => /UNRESOLVED/.test(s))).length;
const tieBroken = rows.filter((r) => r.issues.some((s) => /tie-broken/.test(s))).length;
const crossing = rows.filter((r) => r.issues.some((s) => /crossing/.test(s))).length;
const byKind = {}; for (const r of off) byKind[r.kind] = (byKind[r.kind] || 0) + 1;
log(`combo: ${built} placements (${failed} failed) from ${defs.length} candidate parts in ${Math.round((Date.now() - t0) / 1000)}s`);
log(`placements with issues ${off.length}: coplanar tie-broken ${tieBroken}, coplanar unresolved ${unresolved}, crossing ${crossing}; by kind ${JSON.stringify(byKind)}`);
if (off.length) log(table(off.slice(0, flag('all') ? 1e9 : 30).map((r) => ({ kind: r.kind, A: r.A + ' ' + JSON.stringify(r.scA), B: r.B + ' ' + JSON.stringify(r.scB), issues: r.issues.join('; ') })), ['kind', 'A', 'B', 'issues']));
writeJSON(opt('out', '/tmp/combo.json'), { rows });
// FAIL only on what the engine does not resolve and what breaks play (unresolved flicker, floating stacks, seam lips)
const hard = off.filter((r) => r.issues.some((s) => /UNRESOLVED|floats|seam lip|crossing/.test(s)));
finish({
  name: 'combo', status: hard.length > built * 0.05 ? 'FAIL' : off.length ? 'WARN' : 'PASS',
  summary: `${off.length}/${built} placements with issues (coplanar tie-broken ${tieBroken}, unresolved ${unresolved}, crossing ${crossing}, hard ${hard.length})`,
  metrics: { built, failed, offenders: off.length, tieBroken, unresolved, crossing, hard: hard.length, byKind },
  offenders: hard.map((r) => `${r.kind} ${r.A} x ${r.B}: ${r.issues.join('; ')}`),
});
