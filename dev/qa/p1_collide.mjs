// Polish stream p1_collide (docs/V3_POLISH.md). Does every part's COLLISION match what the player SEES and expects?
// Every registered def (core, kits, packs, every franchise) is spawned in a real World (batches; default props) at scale 1 and,
// for scalable defs, at its min / max uniform scale (stretchable defs also [1,3,1] / [3,1,3]) and a 37 degree yaw, then:
//   top grid   a grid of rays straight down over the entity's visual bounds: first VISUAL hit (the entity's own meshes) vs first
//              SOLID collider hit (CollisionWorld.raycast, the entity's own colliders). Per column:
//                missing  a visible upper surface (>= 0.35 m above the base, facing up) with no collider top within tolerance
//                         (tunnel / shell / arch / bridge / canopy roofs, curved tops followed by a box far below)
//                phantom  a collider top well above anything visible (box floating over a curve, invisible blockers)
//   side rays  horizontal rays at body heights (0.5 / 1.2 m above the base) from 8 directions: a visible wall the body walks
//              through (missing) or an invisible wall stopping it far in front of the mesh (phantom)
// A def fails when a class covers a meaningful AREA: missing top >= max(0.75 m2, 12% of the visible top), phantom top likewise,
// side classes >= 30% of the rays that see the mesh. Intent (passable on purpose) is NOT guessed by the checker from the def's
// look alone: meshes that are passable by design carry userData.passable (meshkit helpers mark foliage / grass / flowers / beams /
// decals / water / curtains; see src/collision/passable.js), and defs whose whole body is non-solid by design (pickups, zones,
// fx, actors, vehicles, water, decals) are classified by intent() below and only reported in --all.
// Usage: node dev/qa/p1_collide.mjs [filter] [--only <franchise|id prefix>[,...]] [--json] [--all] [--verbose] [--no-scale] [--update-baseline]
//        [--ids a,b,c]   (takes a heavy-test slot, lib.mjs)
import path from 'path';
import { engine, makeWorld, silence, finish, flag, opt, FILTER, log, ROOT, heavySlot, onlyTokens, defMatches, writeJSON, readJSON } from './lib.mjs';
heavySlot('p1_collide');

const E = await engine();
const { THREE, registry } = E;
const { scaleLimitsOf } = await import(path.join(ROOT, 'src/terrain/index.js'));
const { intentOf, isPassableObject } = await import(path.join(ROOT, 'src/collision/passable.js'));
const { MASK } = await import(path.join(ROOT, 'src/core/constants.js'));
const ONLY = onlyTokens();
// --selftest: the pre-fix colliders of the user-reported pieces, registered as copies, must be caught (proves the checker
// fails on what the user saw): tunnel shell walls without the vault, crusher tunnel without its roof, ribbon discs with a flat
// lid over a slope (a ramp whose collider top is the ramp's highest point)
const SELF = flag('selftest');
if (SELF) {
  const { box } = await import(path.join(ROOT, 'src/collision/shapes.js'));
  const cp = (id, colliders) => { const d = registry.getDef(id); return d && { ...d, id: 'p1self_' + id, hidden: false, colliders }; };
  const P = (part, k, d) => (Number.isFinite(+part?.props?.[k]) ? +part.props[k] : d);
  registry.addDefs([
    cp('kt_tunnel_shell', (part) => [-1, 1].map((sx) => box(0.7, P(part, 'width', 13) * 0.45, P(part, 'length', 12), [sx * (P(part, 'width', 13) / 2 + 0.35), 0, 0]))),
    cp('dune_kt_crusher_tunnel', (part) => { const n = 3, gap = 6, W = 10, L = (n - 1) * gap + 4; return [box(1, 5, L, [-(W / 2 + 0.5), 0, (n - 1) * gap / 2]), box(1, 5, L, [W / 2 + 0.5, 0, (n - 1) * gap / 2])]; }),
    cp('ramp', () => [box(2, 1, 2)]),
  ].filter(Boolean));
}
const IDS = (opt('ids', '') || '').split(',').filter(Boolean);
const ALL = flag('all'), VERBOSE = flag('verbose'), NO_SCALE = flag('no-scale');
const defs = registry.allDefs().filter((d) => !d.stub && (SELF ? d.id.startsWith('p1self_') : IDS.length ? IDS.includes(d.id) : (!FILTER || d.id.includes(FILTER) || d.franchise === FILTER) && defMatches(d, ONLY)));
if (!defs.length) throw Error("Collision filter matched no parts. Check filter and option arguments.");
const props0 = (d) => { const p = {}; if (d.props) for (const k in d.props) if (d.props[k]?.default !== undefined) p[k] = structuredClone(d.props[k].default); return p; };

// ---------------------------------------------------------------- visual mesh set of one entity
const _ray = new THREE.Raycaster(); _ray.firstHitOnly = false;
const stats = { animated: 0 };
function solidMeshes(root) {
  const out = [];
  root.updateMatrixWorld(true);
  // animated sub-parts (userData.refs: mallets, crusher blocks, gate arms, spinning wheels) move away from any static collider:
  // they act through their hazard / kartHit logic and are left out of the static comparison (counted in metrics.animated)
  const anim = new Set(); root.traverse((o) => { for (const v of Object.values(o.userData?.refs || {})) if (v?.isObject3D && v !== root && v !== o) anim.add(v); });
  const walk = (o, passable) => {
    if (!o || o.visible === false) return;
    if (anim.has(o)) stats.animated++;
    const pass = passable || anim.has(o) || isPassableObject(o); // animated: never "missing", but it still covers its collider
    if ((o.isMesh || o.isInstancedMesh) && !o.isSprite && o.geometry?.attributes?.position) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      const seen = ms.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && (m.opacity ?? 1) < 0.3) && !m.wireframe);
      if (seen) {
        // Cull rays outside a rigid mesh's world bounds before triangle tests.
        // Animated/skinned and instanced meshes still use their own raycasters.
        let bounds = null;
        if (!o.isSkinnedMesh && !o.isInstancedMesh && !o.morphTargetInfluences && o.raycast === THREE.Mesh.prototype.raycast) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          bounds = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).expandByScalar(1e-5);
        }
        out.push({o, pass, bounds});
      }
    }
    for (const c of o.children) walk(c, pass);
  };
  walk(root, false);
  return out;
}
function visHit(meshes, o, d, far, passOk = false) {
  _ray.set(o, d); _ray.far = far; let best = null;
  for (const m of meshes) {
    if (m.pass && !passOk) continue;
    if (m.bounds && !_ray.ray.intersectsBox(m.bounds)) continue;
    let hits; try { hits = _ray.intersectObject(m.o, false); } catch (e) { continue; }
    for (const h of hits) { if (!best || h.distance < best.distance) { best = h; best.mesh = m; } break; }
  }
  return best;
}

const _nm = new THREE.Matrix3(), _nv = new THREE.Vector3();
const nrmY = (h) => { if (!h.face) return 1; _nm.getNormalMatrix(h.object.matrixWorld); return _nv.copy(h.face.normal).applyMatrix3(_nm).normalize().y; };
// ---------------------------------------------------------------- one entity
const DOWN = new THREE.Vector3(0, -1, 0), _o2 = new THREE.Vector3();
function probe(w, e, d) {
  const res = { top: 0, missing: 0, phantom: 0, sideN: 0, sideMiss: 0, sidePh: 0, cols: 0, area: 0, notes: [] };
  const meshes = solidMeshes(e.object3D);
  const solid = meshes.filter((m) => !m.pass);
  const box = new THREE.Box3(); for (const m of solid) box.expandByObject(m.o);
  const mine = (e.colliders || []).filter((c) => c.enabled !== false && !c.removed && c.solid);
  // a visible surface at / inside one of the part's own water volumes is water (swim in it), not a floor
  const waters = (e.colliders || []).filter((c) => c.enabled !== false && !c.removed && (c.flags?.water || c.flags?.hazard && !c.solid)); // water / lava / tar pools
  const wet = (x, y, z) => waters.some((c) => c.containsPoint(x, Math.min(y, c.maxY - 1e-3), z) && y <= c.maxY + 0.3);
  const cbox = new THREE.Box3(); for (const c of mine) cbox.union(new THREE.Box3(new THREE.Vector3(c.minX, c.minY, c.minZ), new THREE.Vector3(c.maxX, c.maxY, c.maxZ)));
  if (box.isEmpty() && cbox.isEmpty()) return res;
  const all = box.clone(); if (!cbox.isEmpty()) all.union(cbox);
  const base = e.pos.y;
  const sx = all.max.x - all.min.x, sz = all.max.z - all.min.z, sy = all.max.y - base;
  if (!(sx < 2000 && sz < 2000)) return res;
  const N = Math.max(6, Math.min(28, Math.ceil(Math.max(sx, sz) / 0.25)));
  const dx = sx / N, dz = sz / N; res.area = dx * dz;
  const filter = (c) => c.owner === e && c.enabled !== false;
  const top = all.max.y + 1, far = top - base + 2;
  const tol = (y) => 0.3 + 0.08 * Math.max(0, y - base);
  const o = new THREE.Vector3();
  // silhouette tolerance: a column only counts when no point within 0.3 m (or one grid step) agrees; facets, crags and rims
  // a few cm off are not what a player notices, whole regions are
  const NR = Math.max(0.3, Math.min(dx, dz) * 0.75);
  const near = (fn) => { for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (fn(o.x + ax * NR, o.z + az * NR)) return true; return false; };
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
    o.set(all.min.x + (i + 0.5) * dx, top, all.min.z + (k + 0.5) * dz);
    const v = visHit(solid, o, DOWN, far);
    const c = w.col.raycast(o, DOWN, far, MASK.SOLID, { filter });
    const yv = v ? v.point.y : -Infinity, yc = c ? c.point.y : -Infinity;
    const vUp = v && Math.abs(nrmY(v)) >= 0.5; // a standable visible surface (rims / silhouettes of steep faces are not)
    if (v && yv > base + 0.5 && vUp) {
      res.top++;
      const t = tol(yv);
      if (yc < yv - t && !wet(v.point.x, yv, v.point.z) && !near((qx, qz) => { const h = w.col.raycast(_o2.set(qx, top, qz), DOWN, far, MASK.SOLID, { filter }); return h && h.point.y >= yv - t; })) { res.missing++; if (res.notes.length < 3) res.notes.push(`miss@(${(o.x - e.pos.x).toFixed(1)},${(o.z - e.pos.z).toFixed(1)}) vis ${(yv - base).toFixed(2)} col ${Number.isFinite(yc) ? (yc - base).toFixed(2) : '-'}`); }
    }
    if (c && yc > base + 0.5 && c.normal.y >= 0.5 && yc > yv + tol(Math.max(yv, base))) {
      // a collider top above anything visible: phantom, unless a passable-by-design mesh is there (a tree trunk collider inside foliage)
      const vp = visHit(meshes, o, DOWN, far, true); const ypp = vp ? vp.point.y : -Infinity;
      if (!(ypp >= yc - tol(yc)) && !near((qx, qz) => { const h = visHit(meshes, _o2.set(qx, top, qz), DOWN, far, true); return h && h.point.y >= yc - tol(yc); })) { res.phantom++; if (res.notes.length < 6) res.notes.push(`phantom@(${(o.x - e.pos.x).toFixed(1)},${(o.z - e.pos.z).toFixed(1)}) col ${(yc - base).toFixed(2)} vis ${Number.isFinite(yv) ? (yv - base).toFixed(2) : '-'}`); }
    }
  }
  // side rays toward the centre at body heights
  const cx = (all.min.x + all.max.x) / 2, cz = (all.min.z + all.max.z) / 2, R = Math.hypot(sx, sz) / 2 + 1;
  const dir = new THREE.Vector3();
  for (const hgt of [0.5, 1.2]) {
    if (hgt > sy - 0.25) continue;
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2; dir.set(-Math.cos(ang), 0, -Math.sin(ang));
      for (const off of [-0.3, 0, 0.3]) {
        o.set(cx + Math.cos(ang) * R - dir.z * off * Math.min(sx, sz), base + hgt, cz + Math.sin(ang) * R + dir.x * off * Math.min(sx, sz));
        const v = visHit(solid, o, dir, 2 * R); const c = w.col.raycast(o, dir, 2 * R, MASK.SOLID, { filter });
        if (!v && !c) continue;
        res.sideN++;
        const dv = v ? v.distance : Infinity, dc = c ? c.distance : Infinity;
        if (dc > dv + 0.6 && !(v && wet(v.point.x, v.point.y, v.point.z))) { res.sideMiss++; if (process.env.P1_DBG) console.error("sidemiss", e.part.type, o.toArray().map((x) => +x.toFixed(2)), dir.toArray().map((x) => +x.toFixed(2)), dv, dc, v?.object?.type); }
        else if (dc < dv - 0.6) { const vp = visHit(meshes, o, dir, 2 * R, true); if (!(vp && vp.distance < dc + 0.6)) res.sidePh++; }
      }
    }
  }
  return res;
}

// ---------------------------------------------------------------- cases
function casesFor(d) {
  const out = [{ s: [1, 1, 1], yaw: 0 }];
  if (NO_SCALE) return out;
  const mode = d.scaleMode || 'none';
  if (mode === 'none') { out.push({ s: [1, 1, 1], yaw: 37 }); return out; }
  const [mn, mx] = scaleLimitsOf(d);
  const vec = (k) => (mode === 'radial' || mode === 'xz' ? [k, 1, k] : [k, k, k]);
  if (mn < 0.99) out.push({ s: vec(Math.max(mn, 0.5)), yaw: 0 });
  if (mx > 1.01) out.push({ s: vec(Math.min(mx, 4)), yaw: 37 });
  if (mode === 'xyz') out.push({ s: [1, Math.min(3, mx), 1], yaw: 0 }, { s: [Math.min(3, mx), 1, Math.min(3, mx)], yaw: 0 });
  return out;
}

// ---------------------------------------------------------------- run
const problems = [];
const results = new Map(); // id -> {intent, worst:{case, missing...}}
const B = 40; const SP = 400;
const jobs = []; for (const d of defs) for (const cs of casesFor(d)) jobs.push({ d, cs });
const t0 = Date.now();
for (let i = 0; i < jobs.length; i += B) {
  const chunk = jobs.slice(i, i + B);
  const parts = [{ id: 'st', type: 'start', pos: [0, 400, -9000], props: {} }];
  chunk.forEach((j, n) => parts.push({ id: 'q' + n, type: j.d.id, pos: [(n % 8) * SP, 0, Math.floor(n / 8) * SP], rot: 0, yaw: j.cs.yaw, scale: j.cs.s, props: props0(j.d) }));
  const q = silence(); let w = null; const transient = new Map();
  try { w = await makeWorld({ version: 1, name: 'p1-collide', settings: { killY: -1e5, noBatch: true }, parts }, { noBatch: true });
    // An unattached status effect removes itself immediately when the hero
    // has no curse. Inspect its actual spawn pose before that first tick.
    for (const e of w.entities) if (e.part?.type === 'realm_curse_fx') {
      if(e.colliders?.some(c=>c.solid)) throw Error('Unexpected solid status effect');
      transient.set(e.id,{e,r:probe(w,e,e.def)});
    }
    w.update(1 / 60); }
  catch (err) { q.errs.push('[world] ' + err); }
  q.restore();
  problems.push(...q.errs.map(msg=>String(msg).slice(0,200)));
  if (!w) { problems.push('Missing World at job '+i); continue; }
  const seen = new Set();
  for (const e of w.entities) {
    const n = /^q(\d+)$/.exec(e.id || '')?.[1]; if (n == null) continue;
    if(seen.has(n)) { problems.push('Duplicate entity '+e.id); continue; }
    seen.add(n);
    const j = chunk[+n]; let r;
    try { r = probe(w, e, j.d); } catch (err) { r = { err: String(err).slice(0, 120) }; }
    const prev = results.get(j.d.id) || { d: j.d, cases: [], intent: intentOf(j.d, e) }; prev.cases.push({ ...j.cs, ...r }); results.set(j.d.id, prev);
  }
  for (let n=0;n<chunk.length;n++) if (!seen.has(String(n))) {
    const j=chunk[n];
    const status=transient.get('q'+n);
    if (j.d.id==='realm_curse_fx' && status) {
      const prev=results.get(j.d.id) || {d:j.d,cases:[],intent:intentOf(j.d,status.e)};
      prev.cases.push({...j.cs,...status.r});results.set(j.d.id,prev);
      log('Measured self-expiring status at spawn, case '+(i+n));
      continue;
    }
    log('Missing after world tick: '+j.d.id+' case '+(i+n)+' '+JSON.stringify(j.cs));
  }
  const q2 = silence(); try { w.dispose(); } catch (err) {} q2.restore();
  if (VERBOSE && (i / B) % 10 === 0) log(`  ${i}/${jobs.length} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// ---------------------------------------------------------------- verdicts
const CLASS = { missTop: 0, phantomTop: 0, missSide: 0, phantomSide: 0 };
const offenders = [], report = [];
for (const [id, R] of results) {
  const d = R.d, intent = R.intent;
  const fails = new Set(); const why = [];
  for (const c of R.cases) {
    if (c.err) { problems.push(id+" "+c.err); why.push(`[${c.s}] error ${c.err}`); continue; }
    const a = c.area, topA = c.top * a;
    const k2 = Math.max(1, ...c.s) ** 2; // areas grow with the scale: a rim mismatch that is fine at 1x is not 16x worse at 4x
    const lim = (x) => x * a >= Math.max(0.75 * k2, 0.12 * topA) && x >= 3;
    const s = `[${c.s}${c.yaw ? ' y' + c.yaw : ''}]`;
    if (lim(c.missing) && !intent.soft) { fails.add('missTop'); why.push(`${s} visible top not solid ${(c.missing * a).toFixed(1)}/${topA.toFixed(1)} m2`); }
    if (lim(c.phantom)) { fails.add('phantomTop'); why.push(`${s} invisible collider top ${(c.phantom * a).toFixed(1)} m2`); }
    if (c.sideN >= 6 && c.sideMiss / c.sideN >= 0.3 && !intent.soft) { fails.add('missSide'); why.push(`${s} walk-through sides ${c.sideMiss}/${c.sideN}`); }
    if (c.sideN >= 6 && c.sidePh / c.sideN >= 0.3) { fails.add('phantomSide'); why.push(`${s} invisible side walls ${c.sidePh}/${c.sideN}`); }
    if (c.notes?.length) why.push(...c.notes.map((x) => s + ' ' + x));
  }
  if (!fails.size) continue;
  const expected = intent.passable; // the def as a whole is non-solid by design
  report.push({ id, franchise: d.franchise, intent: intent.kind, classes: [...fails], why: why.slice(0, 14) });
  if (expected && !ALL) continue;
  for (const f of fails) CLASS[f]++;
  offenders.push(`${id} (${intent.kind}): ${why.slice(0, 3).join(' | ')}`);
}
const counted=[...results.values()].reduce((n,r)=>n+r.cases.length,0);
if (counted!==jobs.length) problems.push('Only '+counted+' of '+jobs.length+' cases were probed');
if (problems.length) throw Error('Collision scan incomplete: '+problems.slice(0,8).join(' / '));
if (SELF) { const caught = defs.filter((d) => report.some((r) => r.id === d.id)).map((d) => d.id); const ok = caught.length === defs.length; log(`p1_collide --selftest: ${caught.length}/${defs.length} legacy (pre-fix) colliders caught: ${caught.join(', ')}`); finish({ name: 'p1_collide.selftest', status: ok ? 'PASS' : 'FAIL', summary: `${caught.length}/${defs.length} pre-fix variants caught`, metrics: { caught: caught.length }, offenders: defs.filter((d) => !caught.includes(d.id)).map((d) => d.id + ': not caught') }); process.exit(process.exitCode || 0); }
const reportFile = opt('report', path.join(ROOT, 'node_modules/.qa-reports/p1_collide.json'));
writeJSON(reportFile, report);
// baseline (dev/qa/snapshots/p1_collide.json): the known, not yet fixed long tail. A def / class NOT in it fails (a regression or a
// new part); the user-reported pieces in MUST never pass through the baseline. --update-baseline rewrites it (full runs only).
const BASE = path.join(ROOT, 'dev/qa/snapshots/p1_collide.json');
const MUST = ['kt_tunnel_shell', 'dune_kt_crusher_tunnel', 'kt_secret_tunnel', 'kt_banner_arch', 'kt_grandstand', 'kt_bowl_turn', 'kt_inverted', 'kt_ramp_up_steep', 'kt_bank_90', 'kt_barrel_tube', 'shape_pipe'];
const cur = {}; for (const r of report) if (r.intent === 'scenery' || String(r.intent).startsWith('soft')) cur[r.id] = r.classes;
const full = !FILTER && !ONLY.length && !IDS.length;
if (flag('update-baseline')) { if (!full) { log('--update-baseline needs a full run (no filter)'); process.exit(2); } writeJSON(BASE, { note: 'p1_collide known remaining mismatches (scenery / soft intents). Shrink it; never grow it by hand.', count: Object.keys(cur).length, offenders: Object.fromEntries(Object.entries(cur).sort()) }); log('baseline written: ' + Object.keys(cur).length + ' defs'); }
const base = readJSON(BASE)?.offenders || {};
const fresh = [], known = [];
for (const o of offenders) { const id = o.slice(0, o.indexOf(' ')); const cls = cur[id] || []; const b = base[id]; if (MUST.includes(id) || !b || cls.some((c) => !b.includes(c))) fresh.push(o); else known.push(o); }
const fixed = Object.keys(base).filter((id) => results.has(id) && !cur[id]);
log(`p1_collide: ${results.size} defs, ${jobs.length} cases in ${((Date.now() - t0) / 1000).toFixed(0)} s; ${offenders.length} mismatching (${Object.entries(CLASS).map(([k, v]) => `${k} ${v}`).join(', ')}): ${fresh.length} new / must-fix, ${known.length} known (baseline), ${fixed.length} baseline entries now pass${fixed.length ? ' (refresh with --update-baseline)' : ''}; full report ${reportFile}`);
finish({ name: 'p1_collide', status: fresh.length ? 'FAIL' : known.length ? 'WARN' : 'PASS', summary: `${results.size - offenders.length}/${results.size} defs: collision matches the visible shape at every tested scale / yaw (${Object.entries(CLASS).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ') || 'no mismatches'}); ${fresh.length} new, ${known.length} known in the baseline`, metrics: { defs: results.size, cases: jobs.length, ...CLASS, animatedParts: stats.animated, fresh: fresh.length, known: known.length, fixedSinceBaseline: fixed.length }, offenders: [...fresh, ...(flag('verbose') ? known : [])] });
