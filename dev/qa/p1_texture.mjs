// v3 polish stream p1_texture. Texture mapping of EVERY part def (core, kits, packs, franchises) at every scale case
// (1x, uniform min / 4x / max, non-uniform [4,1,1] [1,4,1] [1,1,4] [1,16,1] [16,1,16]) and at the ends of every number
// prop (shape parameters), measured from the geometry: for each triangle drawn with a TILING texture (repeat-wrapped, or the
// clamped soil side texture; decals / fixed images exempt) the UV Jacobian against WORLD metres gives
//   streak    one UV direction (almost) constant across the face: sigma_min / sigma_max < 0.12 (texels smeared into lines)
//   aniso     texels stretched more than 2.2 : 1 along one direction (after the texture's own design aspect, from 1x)
//   stretch   texel density below 0.45 of the piece's own median for that texture (a face whose pattern is blown up)
//   clamp     clamp-wrapped soil texture sampled past its painted 4 m (v < 0, or v > 1): the last texel row smears into lines
//             (fine when the material wraps the soil body in its shader: material.defines.TB_SOILWRAP)
// A (def, case) fails when flagged faces cover > 2 % of its textured area and > 0.02 m2. User report this catches: a resized
// shape_corner_in45 (Inner Corner) whose side face showed a few rows of texture and then stretched streak lines.
// Usage: node dev/qa/p1_texture.mjs [filter] [--only <franchise|prefix>,...] [--json] [--list] [--soft] [--strict] [--refresh-known]   (heavy slot)
import fs from 'fs';
import path from 'path';
import { installDomStub, engine, silence, finish, flag, opt, FILTER, log, ROOT, heavySlot, onlyTokens, defMatches, r2 } from './lib.mjs';
heavySlot('p1_texture');
installDomStub();
const E = await engine();
const { THREE, registry, kit } = E;
{ const q = silence(); try { await registry.ensureAll?.(); } finally { q.restore(); } }
const { scaleLimitsOf } = await import(path.join(ROOT, 'src/terrain/index.js'));
const ONLY = onlyTokens();
const defs = registry.allDefs().filter((d) => typeof d.buildMesh === 'function' && (!FILTER || d.id.includes(FILTER) || d.franchise === FILTER) && defMatches(d, ONLY));
const STRETCH = /^(xyz|radial|xz)$/;
const props0 = (d) => { const p = {}; if (d.props) for (const k in d.props) if (d.props[k]?.default !== undefined) p[k] = structuredClone(d.props[k].default); return p; };
const LIM = { streak: 0.12, aniso: 2.2, stretch: 0.45, frac: 0.02, minArea: 0.02 };

function casesFor(d) {
  const [mn, mx] = scaleLimitsOf(d); const mode = d.scaleMode || 'none';
  const vec = (k) => (mode === 'radial' || mode === 'xz' ? [k, 1, k] : [k, k, k]);
  const out = [{ key: '1x', sc: [1, 1, 1] }];
  if (mode === 'none') return out;
  for (const k of [mn, 4, mx]) if (k >= mn && k <= mx && k !== 1) out.push({ key: k === mn ? 'min' : k === mx ? 'max' : k + 'x', sc: vec(k) });
  if (mode === 'xyz') for (const [key, sc] of [['x4', [4, 1, 1]], ['y4', [1, 4, 1]], ['z4', [1, 1, 4]], ['tall16', [1, 16, 1]], ['flat16', [16, 1, 16]], ['y4x2', [2, 4, 1]]]) if (Math.max(...sc) <= mx) out.push({ key, sc });
  if (mode === 'radial' || mode === 'xz') if (4 <= mx) out.push({ key: 'x4', sc: [4, 1, 1] });
  return out;
}
function propCases(d) { // ends of every number prop (shape parameters), at 1x
  const out = []; if (!d.props) return out;
  for (const [k, p] of Object.entries(d.props)) if (p && p.type === 'number') { const soft = p.soft || [p.min, p.max]; for (const v of soft) if (Number.isFinite(v) && v !== p.default) out.push({ key: `${k}=${v}`, sc: [1, 1, 1], props: { [k]: v } }); }
  return out.slice(0, 8);
}
function build(d, sc, props) {
  const part = { id: 'p', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: sc, props: { ...props0(d), ...(props || {}) } };
  const m = d.buildMesh(part, kit); if (m && m.isObject3D) { m.scale.set(...sc); m.updateMatrixWorld(true); } return m;
}
const tiling = (m) => {
  if (!m || !m.map || m.userData?.decal || m.visible === false) return null;
  const t = m.map; if (t.wrapS === THREE.RepeatWrapping && t.wrapT === THREE.RepeatWrapping) return 'rep';
  if (t.userData?.soil) return 'soil';
  return null;
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3(), _n = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();
// per triangle: {key (texture uuid), A (world m2), lu, lv (|grad u|, |grad v| per metre), smax, smin, vmin, vmax, soilWrap}
function measure(root) {
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.uv || !o.geometry.attributes.position) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const g = o.geometry, P = g.attributes.position, U = g.attributes.uv, idx = g.index, n = idx ? idx.count : P.count;
    const groups = g.groups?.length && Array.isArray(o.material) ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
    const inst = o.isInstancedMesh ? Math.min(o.count, 4) : 1; const M = new THREE.Matrix4(), IM = new THREE.Matrix4();
    for (let q = 0; q < inst; q++) {
      M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(q, IM); M.multiply(IM); }
      for (const gr of groups) {
        const mt = mats[gr.materialIndex] ?? mats[0]; const kind = tiling(mt); if (!kind) continue;
        const tf = mt.map.matrixAutoUpdate ? null : mt.map.matrix; const rep = mt.map.repeat; const ru = rep?.x || 1, rv = rep?.y || 1;
        const wrap = kind === 'soil' && 'TB_SOILWRAP' in (mt.defines || {});
        for (let i = gr.start; i + 2 < Math.min(n, gr.start + gr.count); i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          _a.fromBufferAttribute(P, i0).applyMatrix4(M); _b.fromBufferAttribute(P, i1).applyMatrix4(M); _c.fromBufferAttribute(P, i2).applyMatrix4(M);
          _e1.subVectors(_b, _a); _e2.subVectors(_c, _a); _n.crossVectors(_e1, _e2); const A = _n.length() / 2; if (!(A > 1e-7)) continue;
          _x.copy(_e1).normalize(); _y.crossVectors(_n, _x).normalize();
          const x1 = _e1.dot(_x), y1 = _e1.dot(_y), x2 = _e2.dot(_x), y2 = _e2.dot(_y); const det = x1 * y2 - x2 * y1; if (!(Math.abs(det) > 1e-12)) continue;
          const u0 = U.getX(i0) * ru, v0 = U.getY(i0) * rv, du1 = U.getX(i1) * ru - u0, dv1 = U.getY(i1) * rv - v0, du2 = U.getX(i2) * ru - u0, dv2 = U.getY(i2) * rv - v0;
          const a = (du1 * y2 - du2 * y1) / det, b = (du2 * x1 - du1 * x2) / det, c = (dv1 * y2 - dv2 * y1) / det, e = (dv2 * x1 - dv1 * x2) / det;
          const vs = [U.getY(i0), U.getY(i1), U.getY(i2)];
          out.push({ key: mt.map.uuid, kind, wrap, A, lu: Math.hypot(a, b), lv: Math.hypot(c, e), J: [a, b, c, e], vmin: Math.min(...vs), vmax: Math.max(...vs), at: [(_a.x + _b.x + _c.x) / 3, (_a.y + _b.y + _c.y) / 3, (_a.z + _b.z + _c.z) / 3], tf });
        }
      }
    }
  });
  return out;
}
function svd([a, b, c, e], k) { // scale u by 1/k (design aspect) then singular values
  a /= k; b /= k; const s1 = a * a + b * b + c * c + e * e, dd = Math.abs(a * e - b * c); const t = Math.sqrt(Math.max(0, (s1 * s1) / 4 - dd * dd));
  return [Math.sqrt(s1 / 2 + t), Math.sqrt(Math.max(0, s1 / 2 - t))];
}
const wmedian = (arr) => { if (!arr.length) return 0; arr.sort((x, y) => x[0] - y[0]); const tot = arr.reduce((s, x) => s + x[1], 0); let acc = 0; for (const [v, w] of arr) { acc += w; if (acc >= tot / 2) return v; } return arr[arr.length - 1][0]; };
function aspectOf(tris) { const by = new Map(); for (const t of tris) { if (!(t.lu > 0 && t.lv > 0)) continue; let l = by.get(t.key); if (!l) by.set(t.key, (l = [])); l.push([t.lu / t.lv, t.A]); } const out = new Map(); for (const [k, l] of by) out.set(k, wmedian(l)); return out; }
function judge(tris, aspect) {
  const dens = new Map(); const sv = tris.map((t) => { const k = aspect.get(t.key) || 1; const s = svd(t.J, k); let l = dens.get(t.key); if (!l) dens.set(t.key, (l = [])); l.push([Math.sqrt(s[0] * s[1]), t.A]); return s; });
  const med = new Map(); for (const [k, l] of dens) med.set(k, wmedian(l));
  let area = 0; const bad = { streak: 0, aniso: 0, stretch: 0, clamp: 0 }; const where = {};
  tris.forEach((t, i) => {
    area += t.A; const [smax, smin] = sv[i]; let cls = null;
    if (t.kind === 'soil' && !t.wrap && (t.vmin < -0.02 || t.vmax > 1.02)) cls = 'clamp';
    else if (t.kind === 'soil' && t.wrap && t.vmax > 1.02) cls = 'clamp';
    else if (!(smax > 0) || smin / smax < LIM.streak) cls = 'streak';
    else if (smax / smin > LIM.aniso) cls = 'aniso';
    else if (Math.sqrt(smax * smin) < LIM.stretch * (med.get(t.key) || 0)) cls = 'stretch';
    if (cls) { bad[cls] += t.A; if (!where[cls] || t.A > where[cls].A) where[cls] = { A: t.A, at: t.at.map((v) => r2(v, 1)) }; }
  });
  const tot = bad.streak + bad.aniso + bad.stretch + bad.clamp;
  return { area, bad, tot, frac: area > 0 ? tot / area : 0, where };
}

const fails = []; const classCount = { streak: 0, aniso: 0, stretch: 0, clamp: 0 }; let builds = 0, textured = 0; const t0 = Date.now();
const s = silence();
try {
  for (const d of defs) {
    let base = null; const issues = [];
    for (const cs of [...casesFor(d), ...propCases(d)]) {
      let m = null; try { m = build(d, cs.sc, cs.props); } catch (e) { continue; } if (!m || !m.isObject3D) continue; builds++;
      const tris = measure(m); if (!tris.length) continue;
      if (!base) base = aspectOf(cs.key === '1x' ? tris : measure(build(d, [1, 1, 1])));
      const r = judge(tris, base);
      if (r.frac > LIM.frac && r.tot > LIM.minArea) {
        const cls = Object.entries(r.bad).sort((x, y) => y[1] - x[1])[0][0];
        issues.push({ key: cs.key, cls, frac: r.frac, at: r.where[cls]?.at });
      }
    }
    if (base && base.size) textured++;
    if (issues.length) { const cl = [...new Set(issues.map((x) => x.cls))]; for (const c of cl) classCount[c]++; fails.push({ id: d.id, issues }); }
  }
} finally { s.restore(); }
// The strict full sweep now has no remaining exceptions. Keep the baseline
// empty so past offenders are caught even without --strict.
// --strict fails on every offender, --refresh-known rewrites the list from this run (say so when you do).
const KNOWN_FILE = path.join(ROOT, 'dev/qa/snapshots/p1_texture.known.json');
if (flag('refresh-known') && !FILTER && !ONLY.length) fs.writeFileSync(KNOWN_FILE, JSON.stringify(fails.map((f) => f.id).sort(), null, 1) + '\n');
const known = new Set(fs.existsSync(KNOWN_FILE) ? JSON.parse(fs.readFileSync(KNOWN_FILE, 'utf8')) : []);
const fresh = flag('strict') ? fails : fails.filter((f) => !known.has(f.id));
for (const f of fails.slice(0, flag('list') ? 100000 : 60)) log(`  ${f.id}: ${f.issues.slice(0, 4).map((x) => `${x.key} ${x.cls} ${(x.frac * 100).toFixed(1)}%${x.at ? ' @' + x.at.join(',') : ''}`).join(' | ')}`);
finish({
  name: 'p1_texture', status: fresh.length ? 'FAIL' : 'PASS',
  summary: `${defs.length} defs (${textured} textured), ${builds} builds in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${fails.length} defs with stretched / streaked texture (streak ${classCount.streak}, aniso ${classCount.aniso}, stretch ${classCount.stretch}, clamp ${classCount.clamp}); ${fresh.length} new (not in snapshots/p1_texture.known.json)${fresh.length ? ': ' + fresh.slice(0, 12).map((f) => f.id).join(', ') : ''}`,
  metrics: { defs: defs.length, textured, builds, fails: fails.length, fresh: fresh.length, ...classCount },
  offenders: fails.map((f) => `${f.id}: ${f.issues.slice(0, 3).map((x) => `${x.key} ${x.cls} ${(x.frac * 100).toFixed(1)}%`).join(' | ')}`),
});
