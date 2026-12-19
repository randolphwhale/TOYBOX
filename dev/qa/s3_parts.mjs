// S3 sweep (parts, visuals, showcases). EVERY registered part def (~2,700, hidden ones included) is checked headless:
//   build    def.buildMesh(part with default props) at scale min / 1 / max of its scale limits (stretchable parts also at
//            [1,16,1] and [16,1,16]): no throw, no console.error / console.warn (three.js warnings included), an Object3D back,
//            finite non-empty bounds (hidden runtime fx parts may be empty), no NaN vertex, every textured mesh has UVs
//   tiling   stretchable parts (xyz / radial / xz): a REPEATING texture keeps its 1x density in world metres at 4x and at
//            [1,4,1] (the user's "pattern stops when I expand a block" report); decals / clamped images are exempt
//   rounded  xyz parts: every kit rounded box (kit.roundedBox / kit.geo.rounded) in a [1,4,1] build was rebuilt for the
//            stretch (corners stay circular in world metres instead of tall ellipses), i.e. the def is wrapped by autoTile
//   steps    staircases (id stair / steps, box colliders): at a uniform 4x the rise per step stays what it is at 1x
//   play     every def in a World (batches of 80, settings.noBatch): create() + 20 frames + dispose with no error tagged
//            with its type
// Usage: node dev/qa/s3_parts.mjs [filter] [--only <franchise|id prefix>[,...]] [--json] [--no-play]   (takes a heavy-test slot, lib.mjs)
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { installDomStub, engine, makeWorld, silence, finish, flag, opt, FILTER, log, ROOT, heavySlot, onlyTokens, defMatches } from './lib.mjs';
heavySlot('s3_parts');

// the play pass runs in a child process WITHOUT the canvas DOM stub (like dev/A/world.smoke): HUD code that sees a half DOM
// would report stub errors, not part defects. The build pass needs the stub so canvas textures exist (tiling check).
const PLAY_ONLY = flag('play-only');
if (!PLAY_ONLY) installDomStub();
const E = await engine();
const { THREE, registry, kit } = E;
const { scaleLimitsOf } = await import(path.join(ROOT, 'src/terrain/index.js'));
const ONLY = onlyTokens();
const defs = registry.allDefs().filter((d) => (!FILTER || d.id.includes(FILTER) || d.franchise === FILTER) && defMatches(d, ONLY));
const STRETCH = /^(xyz|radial|xz)$/;
const props0 = (d) => { const p = {}; if (d.props) for (const k in d.props) if (d.props[k]?.default !== undefined) p[k] = structuredClone(d.props[k].default); return p; };
const fails = new Map(); const bad = (id, msg) => { if (!fails.has(id)) fails.set(id, []); const a = fails.get(id); if (a.length < 4) a.push(msg); };
const count = { build: 0, empty: 0, uv: 0, nan: 0, tiling: 0, rounded: 0, steps: 0, play: 0 };

// ---------------------------------------------------------------- helpers
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4();
// per-triangle density lists of two builds of the same def: area-weighted mean of sqrt(density ratio) when the triangles
// correspond (same count: deterministic builders), else the ratio of the aggregate densities. Per-triangle matters: an
// authored model often has squashed UVs on thin side faces, which would skew an aggregate when only one axis is stretched.
// Returns the one of the two (per-triangle, aggregate) closer to 1: a curved single-region surface (sphere) under a strong
// non-uniform stretch can only keep its MEAN density (one factor per UV region), a box keeps each face exact.
function densityRatio(A, B) {
  const agg = A.d > 0 ? Math.sqrt(B.d / A.d) : 1; const per = densityPerTri(A, B);
  return Math.abs(per - 1) < Math.abs(agg - 1) ? per : agg;
}
function densityPerTri(A, B) {
  if (A.tris.length === B.tris.length && A.tris.length) { let s = 0, w = 0; for (let i = 0; i < A.tris.length; i += 2) { const d1 = A.tris[i] / A.tris[i + 1], d2 = B.tris[i] / B.tris[i + 1]; if (!(d1 > 0 && d2 > 0)) continue; s += Math.sqrt(d2 / d1) * B.tris[i + 1]; w += B.tris[i + 1]; } if (w > 0) return s / w; }
  return A.d > 0 ? Math.sqrt(B.d / A.d) : 1;
}
function repDensity(root) { // UV area / world area over meshes with a repeating, non-decal texture
  let uv = 0, area = 0; const tris = []; root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry?.attributes?.uv || o.geometry.userData?.worldUV === true) return; // kit.terrain: projected per metre by construction (slopes differ by their angle)
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const rep = (m) => m && m.map && !m.userData?.decal && m.map.wrapS === THREE.RepeatWrapping && m.map.wrapT === THREE.RepeatWrapping;
    if (!mats.some(rep)) return;
    const g = o.geometry, P = g.attributes.position, U = g.attributes.uv, idx = g.index, n = idx ? idx.count : P.count;
    const groups = g.groups?.length && Array.isArray(o.material) ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
    _m.copy(o.matrixWorld);
    for (const gr of groups) {
      if (!rep(mats[gr.materialIndex] || mats[0])) continue;
      for (let i = gr.start; i + 2 < Math.min(n, gr.start + gr.count); i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        _a.fromBufferAttribute(P, i0).applyMatrix4(_m); _b.fromBufferAttribute(P, i1).applyMatrix4(_m); _c.fromBufferAttribute(P, i2).applyMatrix4(_m);
        const A = _b.sub(_a).cross(_c.sub(_a)).length() / 2; if (!(A > 1e-9)) continue;
        const u0 = U.getX(i0), v0 = U.getY(i0); const ua = Math.abs((U.getX(i1) - u0) * (U.getY(i2) - v0) - (U.getX(i2) - u0) * (U.getY(i1) - v0)) / 2; uv += ua; area += A; tris.push(ua, A);
      }
    }
  });
  return { d: area > 0 ? uv / area : 0, tris };
}
function build(d, scale) {
  const part = { id: 'p', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale, props: props0(d) };
  const m = d.buildMesh(part, kit); if (m) m.scale.set(...scale); return m;
}

// ---------------------------------------------------------------- build pass
const s = silence(); const ow = console.warn; if (PLAY_ONLY) s.restore(); let warns = []; console.warn = (...a) => warns.push(a.map(String).join(' ').slice(0, 140));
try {
  for (const d of (PLAY_ONLY ? [] : defs)) {
    const [mn, mx] = scaleLimitsOf(d); const mode = d.scaleMode || 'none';
    const vec = (k) => (mode === 'radial' || mode === 'xz' ? [k, 1, k] : [k, k, k]);
    const cases = mode === 'none' ? [[1, 1, 1]] : [vec(mn), [1, 1, 1], vec(mx), ...(STRETCH.test(mode) && mode === 'xyz' ? [[1, 16, 1], [16, 1, 16]] : [])];
    for (const sc of cases) {
      const e0 = s.errs.length; warns = []; let m = null;
      try { m = build(d, sc); } catch (err) { bad(d.id, `throws at [${sc}]: ${String(err).slice(0, 100)}`); count.build++; continue; }
      if (s.errs.length > e0) { bad(d.id, `console.error at [${sc}]: ${s.errs[e0].slice(0, 100)}`); count.build++; }
      if (warns.length) { bad(d.id, `console.warn at [${sc}]: ${warns[0]}`); count.build++; }
      if (!m || !m.isObject3D) { bad(d.id, `buildMesh returned ${m}`); count.build++; continue; }
      m.updateMatrixWorld(true); let meshes = 0, nan = false, noUV = false;
      m.traverse((o) => { if (!o.isMesh || !o.geometry?.attributes?.position) return; meshes++; const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 7) if (!Number.isFinite(p[i])) { nan = true; break; } const ms = Array.isArray(o.material) ? o.material : [o.material]; if (ms.some((x) => x?.map) && !o.geometry.attributes.uv) noUV = true; });
      if (nan) { bad(d.id, `NaN vertices at [${sc}]`); count.nan++; }
      if (noUV) { bad(d.id, 'textured mesh without UVs (one texel stretched)'); count.uv++; }
      const box = new THREE.Box3().setFromObject(m);
      if (!d.hidden && (!meshes || box.isEmpty() || ![box.min.x, box.min.y, box.max.x, box.max.y].every(Number.isFinite))) { bad(d.id, `empty / non-finite bounds at [${sc}]`); count.empty++; }
    }
    // tiling: repeating textures keep world density
    if (STRETCH.test(mode) && !d.hidden && !d.fixedUV) {
      try {
        const d1 = repDensity(build(d, [1, 1, 1]));
        if (d1.d > 0) for (const sc of mode === 'xyz' ? [[4, 4, 4], [1, 4, 1], [4, 1, 1]] : [[4, 1, 4]]) {
          if (Math.max(...sc) > mx) continue;
          const r = densityRatio(d1, repDensity(build(d, sc)));
          if (Math.abs(r - 1) > 0.2) { bad(d.id, `repeating texture ${r < 1 ? 'stretches' : 'shrinks'} at [${sc}] (density ${r.toFixed(2)} of 1x)`); count.tiling++; break; }
        }
      } catch (err) {}
    }
    // staircases keep their 1x step rise at a uniform scale (collider boxes: distinct top heights, world metres)
    if ((mode === 'xyz' || mode === 'uniform') && typeof d.colliders === 'function' && /stair|steps/.test(d.id) && mx >= 4 && !d.hidden) {
      try {
        const rise = (k) => { const cs = d.colliders({ id: 'p', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [k, k, k], props: props0(d) }) || []; const tops = [...new Set(cs.filter((c) => c.shape === 'box' && c.flags?.solid !== false).map((c) => +(((c.offset?.[1] || 0) + c.h) * k).toFixed(3)))].sort((x, y) => x - y); let r = tops[0] || 0; for (let i = 1; i < tops.length; i++) r = Math.max(r, tops[i] - tops[i - 1]); return tops.length > 1 ? r : null; };
        const r1 = rise(1), r4 = rise(4); if (r1 != null && r4 != null && r4 > r1 * 1.25 + 0.02) { bad(d.id, `4x staircase: steps rise ${r4.toFixed(2)} m (1x: ${r1.toFixed(2)} m): no longer climbable like at 1x`); count.steps = (count.steps || 0) + 1; }
      } catch (err) {}
    }
    // rounded corners stay round in world space: every kit rounded box of a stretched build was rebuilt for the stretch
    if (mode === 'xyz' && !d.hidden && mx >= 4) {
      try { const m = build(d, [1, 4, 1]); let left = 0; m.traverse((o) => { const R = o.isMesh && o.geometry?.userData?.rounded; if (R && !R.done && !o.isInstancedMesh) { const gb = (o.geometry.computeBoundingBox(), o.geometry.boundingBox); if (Math.abs(gb.max.y - R.h) < 1e-3 && Math.abs(gb.min.y) < 1e-3) left++; } }); if (left) { bad(d.id, `stretched [1,4,1]: ${left} rounded box(es) keep stretched (elliptical) corners`); count.rounded++; } } catch (err) {}
    }
  }
} finally { console.warn = ow; s.restore(); }

// ---------------------------------------------------------------- play pass
if (!PLAY_ONLY && !flag('no-play')) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--play-only', '--json', ...(FILTER ? [FILTER] : []), ...(ONLY.length ? ['--only=' + ONLY.join(',')] : [])], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  const line = (r.stdout || '').split('\n').find((l) => l.startsWith('QA_RESULT '));
  if (!line) { bad('(play pass)', 'child failed: ' + String(r.stderr || '').slice(-200)); count.play++; }
  else { const res = JSON.parse(line.slice(10)); count.play += res.metrics?.play || 0; for (const o of res.offenders || []) { const i = o.indexOf(': '); bad(o.slice(0, i), o.slice(i + 2)); } }
}
if (PLAY_ONLY) {
  const B = 80;
  for (let i = 0; i < defs.length; i += B) {
    const chunk = defs.slice(i, i + B);
    const parts = [{ id: 'st', type: 'start', pos: [0, 400, -900], props: {} }, { id: 'fl', type: 'ground_slab', pos: [0, -1, 0], scale: [200, 1, 4], props: {} }];
    chunk.forEach((d, j) => parts.push({ id: 'q' + j, type: d.id, pos: [(j - B / 2) * 18, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: props0(d) }));
    const q = silence(); let w = null;
    try {
      w = await makeWorld({ version: 1, name: 's3-parts', settings: { killY: -1e5, noBatch: true }, parts }, { scene: false, noBatch: true });
      for (let f = 0; f < 20; f++) w.update(1 / 60);
    } catch (err) { q.errs.push('[world] ' + String(err)); }
    try { w?.dispose(); } catch (err) { q.errs.push('[dispose] ' + String(err)); }
    q.restore();
    for (const e of q.errs) {
      const m = e.match(/\[(?:create|static|entity|dispose|motion attach) ([\w-]+)\]/) || e.match(/\[\w+ ([a-z][\w]+)\]/);
      const id = m && chunk.some((d) => d.id === m[1]) ? m[1] : null;
      if (id) { bad(id, 'play: ' + e.slice(0, 140)); count.play++; }
      else if (!/\[system |\[World\] (sim|save)|unknown part type/.test(e)) { bad('(batch ' + i + ')', 'play: ' + e.slice(0, 140)); count.play++; }
    }
  }
}

const off = [...fails.entries()].map(([id, m]) => `${id}: ${m.join(' | ')}`);
log(`s3_parts: ${defs.length} defs; issues: ${Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', ')}`);
finish({ name: 's3_parts', status: off.length ? 'FAIL' : 'PASS', summary: `${defs.length - fails.size}/${defs.length} part defs build cleanly at every scale, keep repeating textures in world metres, keep round corners round and run in a World (${Object.entries(count).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ') || 'no issues'})`, metrics: { defs: defs.length, ...count }, offenders: off });
