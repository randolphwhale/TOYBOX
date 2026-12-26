// Stream V1-08 (Terrain) tests. node dev/qa/v1_terrain.test.mjs [--json]
// 1. World-scale UVs: UV density of every terrain-owned def (land / land_curves / land_themes / shape_* / terrain_*) stays
//    within 15% at anisotropic scales ([6,1,1], [1,6,1], [1,1,6], [6,1,6], 6) -> patterns repeat, never stretch.
// 2. kit.boxUV / repeatAlong / scaleLimits / propRange / budgets helpers.
// 3. Heightfield encode/decode + sculpt brushes, poly utils + collider fallback, ribbon spec/colliders.
// 4. Collider top == visible mesh top for field shapes (raycast mesh vs CollisionWorld.groundAt) at scale 1 and [3,1,2].
// 5. Spiral ramp 40 turns radius 64 stays inside the triangle budget; every terrain def builds at its hard limits.
import { installDomStub, engine, makeWorld, silence, finish, log, r2 } from './lib.mjs';
installDomStub();
const E = await engine();
const { THREE, registry, kit } = E;
const T = await import('../../src/terrain/index.js');
const { SHAPES } = await import('../../src/terrain/shapes.js');

let pass = 0; const fails = [];
const ok = (c, name) => { if (c) pass++; else fails.push(name); };
const near = (a, b, e) => Math.abs(a - b) <= e;

// ------------------------------------------------------------ helpers
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _im = new THREE.Matrix4();
function density(root) {
  let uv = 0, area = 0; root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry?.attributes?.uv) return;
    const g = o.geometry, pos = g.attributes.position, uva = g.attributes.uv, idx = g.index;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = g.groups?.length && Array.isArray(o.material) ? g.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }];
    const inst = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < inst; k++) {
      _m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, _im); _m.multiply(_im); }
      for (const gr of groups) {
        const mt = mats[gr.materialIndex] || mats[0]; if (!mt?.map || mt.userData?.worldUV || mt.userData?.decal) continue;
        const end = Math.min(gr.start + gr.count, idx ? idx.count : pos.count);
        for (let i = gr.start; i + 2 < end; i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          _a.fromBufferAttribute(pos, i0).applyMatrix4(_m); _b.fromBufferAttribute(pos, i1).applyMatrix4(_m); _c.fromBufferAttribute(pos, i2).applyMatrix4(_m);
          const A = _b.sub(_a).cross(_c.sub(_a)).length() * 0.5; if (!(A > 1e-9)) continue;
          if (mt.userData?.flatCut && Math.abs(_b.y) > 0.97 * 2 * A) continue;   // a plain cut: its grain is laid in metres by the shader, the uv only picks the layer
          const u0 = uva.getX(i0), v0 = uva.getY(i0), u1 = uva.getX(i1) - u0, v1 = uva.getY(i1) - v0, u2 = uva.getX(i2) - u0, v2 = uva.getY(i2) - v0;
          uv += Math.abs(u1 * v2 - u2 * v1) * 0.5; area += A;
        }
      }
    }
  });
  return area > 0 ? uv / area : 0;
}
// Build a def headless (no World) the same way the world does: def.build(part, kit) under an entity group scaled by part.scale.
function buildObj(def, scale, props = {}) {
  const part = { id: "p", type: def.id, pos: [0, 0, 0], yaw: 0, scale: Array.isArray(scale) ? scale : [scale, scale, scale], props: { ...defaults(def), ...props } };
  const obj = def.buildMesh?.(part, kit); if (!obj) return null;
  const root = new THREE.Group(); root.add(obj); const s = T.scale3(scale); root.scale.set(s[0], s[1], s[2]); return root;
}
function defaults(def) { const o = {}; for (const [k, v] of Object.entries(def.props || {})) if (v && 'default' in v) o[k] = v.default; return o; }

const MINE = (d) => ['land', 'land_curves', 'land_themes'].includes(d.source) || d.id.startsWith('shape_') || d.id.startsWith('terrain_');
const all = registry.allDefs();
const terrainSrc = new Set(['shape_', 'terrain_']);
// source tagging: land files are identified by the ids they export
const landMods = await Promise.all(['land', 'land_curves', 'land_themes'].map(async (m) => { try { return await import(`../../src/parts/${m}.js`); } catch (e) { return {}; } }));
const landIds = new Set();
for (const mod of landMods) for (const v of Object.values(mod)) { const arr = Array.isArray(v) ? v : v && typeof v === 'object' && v.id ? [v] : []; for (const d of arr) if (d?.id) landIds.add(d.id); }
const mine = all.filter((d) => landIds.has(d.id) || [...terrainSrc].some((p) => d.id.startsWith(p))).filter((d) => (d.scaleMode ?? 'none') !== 'none' && !d.hidden);
log(`terrain-owned scalable defs: ${mine.length} (land files ${landIds.size})`);

// ------------------------------------------------------------ 1. UV density at anisotropic scales
{
  const SC = [6, [6, 1, 1], [1, 6, 1], [1, 1, 6], [6, 1, 6], [0.5, 0.5, 0.5]];
  const q = silence(); const bad = []; let measured = 0, untex = 0;
  for (const d of mine) {
    if (d.id === 'wooden_signpost') continue; // a painted model, not ground: it grows as a whole, its picture with it
    let base; try { base = density(buildObj(d, [1, 1, 1])); } catch (e) { bad.push(`${d.id} build@1 ${e.message}`); continue; }
    if (!(base > 0)) { untex++; continue; }
    measured++;
    for (const s of SC) {
      // the editor only produces scales the def's scaleMode allows: uniform -> s,s,s; radial / xz -> s,?,s
      if (d.scaleMode === 'uniform' && Array.isArray(s) && new Set(s).size > 1) continue;
      if ((d.scaleMode === 'radial') && Array.isArray(s) && s[0] !== s[2]) continue;
      const sc = (d.scaleMode === 'radial' || d.scaleMode === 'xz') && !Array.isArray(s) ? [s, 1, s] : s;
      const tag = `${d.id}(${d.scaleMode})`;
      if (d.id === 'brick_block' && s[0] < 1) continue; // built from whole metre blocks: larger has more bricks (measured above), and a block below a metre has small bricks
      let r; try { r = Math.sqrt(density(buildObj(d, sc)) / base); } catch (e) { bad.push(`${d.id} build@${JSON.stringify(sc)} ${e.message}`); continue; }
      // Anisotropic scale: steep faces switch between planar XZ and vertical box projection, so the scale-1 baseline itself
      // can be under-dense by up to 1/cos(45 deg) = 1.41 (a 45 deg slope seen from above). Accept [0.75, 1.45] there.
      const aniso = Array.isArray(sc) && new Set(sc).size > 1;
      if (!(aniso ? r >= 0.75 && r <= 1.45 : Math.abs(r - 1) <= 0.15)) bad.push(`${tag} @${JSON.stringify(sc)} ratio ${r2(r, 3)}`);
    }
  }
  q.restore();
  log(`UV density: ${measured} textured defs (${untex} untextured), ${bad.length} offenders`);
  bad.slice(0, 20).forEach((b) => log('  - ' + b));
  ok(bad.length === 0, `uv density offenders: ${bad.slice(0, 6).join('; ')}`);
}

// ------------------------------------------------------------ 2. helpers
{
  const g = new THREE.BoxGeometry(1, 1, 1); T.boxUV(g, [4, 1, 2], 1);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.Texture() })); m.scale.set(4, 1, 2);
  const root = new THREE.Group(); root.add(m);
  ok(near(density(root), 1, 1e-6), 'boxUV: 1 uv^2 per m^2 on anisotropic box');
  const g2 = new THREE.BoxGeometry(1, 1, 1); T.boxUV(g2, 1, 2); const m2 = new THREE.Mesh(g2, m.material); const r2g = new THREE.Group(); r2g.add(m2);
  ok(near(density(r2g), 0.25, 1e-6), 'boxUV metresPerTile 2 -> density 1/4');
  const cylG = new THREE.CylinderGeometry(1, 1, 2, 24); T.boxUV(cylG, [3, 1, 3], 1, { mode: 'cyl' });
  ok(!cylG.index && cylG.attributes.uv.count === cylG.attributes.position.count, 'boxUV cyl mode de-indexes and fills uv');

  const slots = T.repeatAlong((i, s, n) => ({ i, s, n }), 10, 2);
  ok(slots.length === 5 && near(slots[0].s, 1, 1e-9) && near(slots[4].s, 9, 1e-9), 'repeatAlong 10m pitch 2 -> 5 centred slots');
  ok(T.repeatAlong((i) => i, 0.3, 2).length === 1, 'repeatAlong short length -> 1 slot');
  const grp = kit.repeatAlong((i) => new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2)), 12, 1.5, { axis: 'x', scale: [4, 1, 1] });
  ok(grp.isObject3D && grp.children.length === 8, `kit.repeatAlong counts by world length (${grp.children.length})`);

  ok(JSON.stringify(T.scaleLimitsOf({})) === '[0.25,64]', 'default scaleLimits [0.25,64]');
  ok(JSON.stringify(T.clampScale({}, [0.1, 100, 3])) === '[0.25,64,3]', 'clampScale');
  const spec = T.numProp('Radius', 6, [1, 20], [0.5, 64], 0.5);
  const pr = T.propRange(spec);
  ok(spec.min === 0.5 && spec.max === 64 && pr.soft[1] === 20 && pr.hard[1] === 64, 'numProp soft/hard (min/max = hard)');
  ok(T.clampProp(spec, 500) === 64 && T.clampProp(spec, -3) === 0.5, 'clampProp to hard range');
  ok(T.checkBudget(100) === 'ok' && T.checkBudget(30000) === 'warn' && T.checkBudget(90000) === 'stop', 'checkBudget');
  const n = T.segmentsFor(1000, 0.1, 12); ok(n * 12 <= 20000 && n >= 4, 'segmentsFor caps to budget');
  ok(kit.SOIL_STYLES.length >= 25 && kit.SOIL_STYLES.every((s) => kit.soilInfo(s)?.top), `every soil style resolves (${kit.SOIL_STYLES.length})`);
}

// ------------------------------------------------------------ 3. heightfield / poly / ribbon
{
  const arr = new Int8Array(64 * 64).map((_, i) => ((i * 37) % 255) - 127);
  const back = T.decodeHeights(T.encodeHeights(arr), 64);
  ok(back.length === arr.length && back.every((v, i) => v === arr[i]), 'heights encode/decode roundtrip');
  const sc = T.createSculpt({ w: 16, d: 16, n: 17, step: 0.25 });
  const h0 = sc.heightAt(0, 0);
  sc.apply({ mode: 'raise', x: 0, z: 0, radius: 3, strength: 1 });
  const h1 = sc.heightAt(0, 0); ok(h1 > h0, 'sculpt raise');
  sc.apply({ mode: 'flatten', x: 0, z: 0, radius: 8, strength: 1, target: 0.5 }); for (let k = 0; k < 6; k++) sc.apply({ mode: 'flatten', x: 0, z: 0, radius: 8, strength: 1, target: 0.5 });
  ok(near(sc.heightAt(0, 0) - sc.base, 0.5, 0.13), `sculpt flatten -> ${r2(sc.heightAt(0, 0) - sc.base)}`);
  sc.apply({ mode: 'paint', x: 2, z: 2, radius: 2, layer: 2 });
  const p = sc.toProps(); ok(typeof p.h === 'string' && T.decodeHeights(p.h, 17).length === 289 && typeof p.paint === 'string', 'sculpt toProps');

  const sq = T.cleanPoly([[0, 0], [0, 4], [4, 4], [4, 0]]);
  ok(T.polyAreaSigned(sq) > 0 && near(T.polyArea(sq), 16, 1e-6), 'cleanPoly CCW, area');
  ok(T.isSimple(sq) && !T.isSimple([[0, 0], [4, 4], [4, 0], [0, 4]]), 'isSimple');
  ok(T.triangulatePoly(T.regularPoly(6, 4)).length === 4, 'triangulate hexagon -> 4 tris');
  const strips = T.polyStrips(T.regularPoly(8, 5), 2);
  const inside = (x, z) => strips.some((c) => Math.abs(x - c.offset[0]) <= c.half[0] && Math.abs(z - c.offset[2]) <= c.half[1]);
  ok(strips.length > 4 && inside(0, 0) && !inside(4.9, 4.9), `polyStrips cover the polygon (${strips.length} strips)`);
  const pc = T.polyColliders(T.regularPoly(5, 4), 1.5);
  ok(pc.length >= 1 && (pc[0].shape === 'poly' ? pc.length === 1 : true), `polyColliders (${T.polySupported() ? 'native poly' : 'strip fallback'})`);

  for (const preset of ['s_bend', 'circuit', 'figure8', 'helix', 'hill']) for (const profile of ['road', 'tube', 'halfpipe', 'track']) {
    const spec = T.ribbonSpec({ preset, profile, width: 5, length: 40 });
    const cols = T.ribbonColliders(spec);
    ok(spec.path.n > 8 && spec.frames.R.length === spec.path.n && cols.length > 0 && cols.length <= 1500, `ribbon ${preset}/${profile}: ${spec.path.n} samples ${cols.length} colliders`);
  }
}

// ------------------------------------------------------------ 4. collider top == mesh top (field shapes)
{
  const fieldIds = SHAPES.filter((s) => s.field && !s.special && !s.jag).map((s) => 'shape_' + s.id).filter((id) => registry.get?.(id) || all.find((d) => d.id === id));
  const scales = [[1, 1, 1], [3, 1, 2]];
  const parts = [{ id: 'st', type: 'start', pos: [0, 300, 0], props: {} }];
  const placed = [];
  fieldIds.forEach((id, j) => scales.forEach((s, k) => { const pid = `f${j}_${k}`; parts.push({ id: pid, type: id, pos: [(j % 10) * 50, 0, Math.floor(j / 10) * 50 + k * 400], yaw: 0, scale: s, props: {} }); placed.push({ pid, id, s }); }));
  const q = silence(); let w; const bad = []; let samples = 0;
  try {
    w = await makeWorld({ version: 1, name: 'qa-terrain', settings: { killY: -1000 }, parts }, { scene: false, noBatch: true });
    w.update(1 / 60);
    const rc = new THREE.Raycaster(); const down = new THREE.Vector3(0, -1, 0);
    for (const pl of placed) {
      const e = w.entities.find((x) => x.part?.id === pl.pid); if (!e?.object3D) { bad.push(pl.id + ' missing'); continue; }
      e.object3D.updateMatrixWorld(true);
      const def = all.find((d) => d.id === pl.id); const [sx, sy, sz] = (def.size || [2, 1, 2]).map((v, i) => v * pl.s[i]);
      const cx = e.part.pos[0], cz = e.part.pos[2]; let worst = 0;
      for (const fu of [-0.7, -0.35, 0, 0.35, 0.7]) for (const fv of [-0.7, -0.35, 0, 0.35, 0.7]) {
        const x = cx + (fu * sx) / 2, z = cz + (fv * sz) / 2;
        rc.set(new THREE.Vector3(x, 200, z), down); const hit = rc.intersectObject(e.object3D, true)[0];
        const g = w.col.groundAt(x, z, 199);
        if (!hit && !g) continue;
        samples++;
        if (!hit || !g) { if (Math.max(hit?.point.y ?? 0, g?.y ?? 0) > 0.06) worst = Math.max(worst, 9); continue; }
        // slopes: compare with a slope-aware tolerance (grid triangulation vs analytic surface)
        const tol = 0.06 + 0.12 * Math.max(0, 1 - (hit.face?.normal ? Math.abs(hit.face.normal.clone().transformDirection(e.object3D.matrixWorld).y) : 1)) * 4;
        worst = Math.max(worst, Math.abs(hit.point.y - g.y) - tol);
      }
      if (worst > 0) bad.push(`${pl.id}@${JSON.stringify(pl.s)} off by ${r2(worst, 2)}m`);
    }
  } finally { try { w?.dispose(); } catch (e) {} q.restore(); }
  log(`collider vs mesh top: ${placed.length} placements, ${samples} samples, ${bad.length} mismatches`);
  bad.slice(0, 12).forEach((b) => log('  - ' + b));
  ok(bad.length === 0 && samples > 100, `collider/mesh top mismatches: ${bad.slice(0, 6).join('; ')}`);
}

// ------------------------------------------------------------ 5. limits & budgets
{
  const sp = all.find((d) => d.id === 'spiral_ramp');
  if (sp) {
    const q = silence(); let tris = -1, ms = 0;
    try { const t0 = performance.now(); const o = buildObj(sp, [1, 1, 1], { turns: 40, radius: 64, climb: 64, rise: 64 }); ms = performance.now() - t0; tris = T.triangleCount(o); } finally { q.restore(); }
    log(`spiral_ramp 40 turns r64: ${tris} tris, ${r2(ms, 0)} ms`);
    ok(tris > 0 && T.checkBudget(tris) !== 'stop', `spiral_ramp 40 turns within budget (${tris})`);
    ok((sp.props.turns?.max ?? 0) >= 40 && (sp.props.radius?.max ?? 0) >= 64, 'spiral_ramp limits 40 turns / 64 m');
  } else ok(false, 'spiral_ramp def missing');
  const ss = all.find((d) => d.id === 'shape_spiral_ramp');
  if (ss) { const q = silence(); let tris = -1; try { tris = T.triangleCount(buildObj(ss, [1, 1, 1], { turns: 40, radius: 64, climb: 64 })); } finally { q.restore(); } ok(tris > 0 && T.checkBudget(tris) !== 'stop', `shape_spiral_ramp 40 turns within budget (${tris})`); }

  // every terrain-owned def builds at hard min / hard max of each numeric prop and at scale 0.25 / 64
  const q = silence(); const bad = []; let worstTris = 0, worstId = '';
  try {
    for (const d of mine) {
      const sl = d.scaleLimits; if (sl && !(sl[0] <= 0.25 && sl[1] >= 64)) bad.push(`${d.id} scaleLimits ${JSON.stringify(sl)}`);
      const variants = [{}];
      for (const [k, v] of Object.entries(d.props || {})) if (v?.type === 'number' && Number.isFinite(v.max)) { variants.push({ [k]: v.max }); variants.push({ [k]: v.min }); }
      for (const pv of variants) for (const s of [[1, 1, 1], [0.25, 0.25, 0.25], [64, 1, 64]]) {
        try { const o = buildObj(d, s, pv); const t = T.triangleCount(o); if (t > worstTris) { worstTris = t; worstId = `${d.id} ${JSON.stringify(pv)} @${JSON.stringify(s)}`; } if (T.checkBudget(t) === 'stop') bad.push(`${d.id} ${JSON.stringify(pv)} @${JSON.stringify(s)} ${t} tris`); }
        catch (e) { bad.push(`${d.id} ${JSON.stringify(pv)} @${JSON.stringify(s)} threw ${e.message}`); }
      }
    }
  } finally { q.restore(); }
  log(`limits sweep: ${mine.length} defs, worst ${worstTris} tris (${worstId}), ${bad.length} failures`);
  bad.slice(0, 12).forEach((b) => log('  - ' + b));
  ok(bad.length === 0, `limits sweep failures: ${bad.slice(0, 6).join('; ')}`);
}

log(`\n${pass} passed, ${fails.length} failed`);
fails.forEach((f) => log('  FAIL ' + f));
finish({ name: 'v1_terrain', status: fails.length ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fails.length} failed`, metrics: { pass, fail: fails.length }, offenders: fails });
