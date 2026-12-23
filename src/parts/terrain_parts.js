// V1-08 Terrain stream part list (PLAN3 3.5, editor_ux section 5). Imported by src/franchises/meadow/index.js.
//  - the universal shapes pack: shape_<name> (~68 shapes x every style, src/terrain/shapes.js)
//  - terrain_patch  : sculptable heightfield (props.h base64 Int8, n x n samples; brushes in src/terrain/heightfield.js)
//  - terrain_poly   : any outline pulled up into land (props.poly [[x,z],...]; solid poly-prism collider)
//  - terrain_ribbon : road / bridge / wall / fence / half-pipe / tube / slide / trench / kart track swept along a path with
//                     per-node width, bank and roll (props.pts [[x,y,z],...], props.nodes [{w, bank, roll}]); basis of kart tracks.
// Data props (h, hn, paint, poly, pts, nodes) are stored in part.props but are not in def.props: the Wave 2 terrain tools edit
// them (Sculpt / Draw land / Ribbon); until then the presets in def.props give every part a useful shape from the props panel.
import * as THREE from 'three';
import { surface } from '../collision/shapes.js';
import { P, scaleOf } from '../gfx/partkit.js';
import { sweepProfileGeo, pathPoints } from '../gfx/curvekit.js';
import { makeShapeDefs, ALL_STYLES } from '../terrain/shapes.js';
import {
  numProp, patchSpec, metresOf, sampleHeight, starterHeights, resample, PATCH_MIN_TOP,
  cleanPoly, roundCorners, insetPoly, triangulatePoly, polyColliders, polyBounds, regularPoly,
  ribbonSpec, ribbonColliders, ribbonSize, profileLoops, RIBBON_PROFILES,
} from '../terrain/index.js';

const styleProp = (def, tip = 'Look of the land: any style') => ({ type: 'select', label: 'Style', options: ALL_STYLES, default: def, tip });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// push a triangle facing roughly `want` (flips it otherwise)
function triOut(pos, a, b, c, want) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-14) return;
  if (nx * want[0] + ny * want[1] + nz * want[2] < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
}
const cache = (fn, max = 48) => { const m = new Map(); return (key, ...a) => { if (m.has(key)) { const v = m.get(key); m.delete(key); m.set(key, v); return v; } const v = fn(...a); m.set(key, v); if (m.size > max) m.delete(m.keys().next().value); return v; }; };

// ================================================================== terrain_patch
const PAINT_TINTS = [0xffffff, 0xffe2a0, 0xb9bcc6, 0x8fb86a];
function patchData(part) {
  const pr = P(part); const sp = patchSpec({ ...pr, size: [pr.w ?? 16, pr.d ?? 16] });
  let q = sp.q;
  if (!pr.h) q = starterHeights(sp.n, sp.step, (pr.seed ?? 7) | 0, pr.hills ?? 1.2);
  else if (pr.hn && (pr.hn | 0) !== sp.n && (pr.hn | 0) >= 2 && (pr.hn | 0) <= 64) q = resample(patchSpec({ ...pr, n: pr.hn }).q, pr.hn | 0, sp.n);
  const hm = metresOf(q, sp.step); for (let i = 0; i < hm.length; i++) hm[i] = Math.max(PATCH_MIN_TOP - sp.base, hm[i]);
  let mx = -Infinity; for (const v of hm) mx = Math.max(mx, v);
  return { ...sp, hm, H: Math.max(PATCH_MIN_TOP, sp.base + mx) };
}
const patchKey = (part) => { const p = P(part); return [p.n, p.w, p.d, p.step, p.base, p.h, p.hn, p.seed, p.hills].join('|'); };
const patchOf = cache((part) => patchData(part));
function patchMesh(part, kit) {
  const pd = patchOf(patchKey(part), part); const { n, w, d, hm, base } = pd; const sc = scaleOf(part);
  const pos = []; const X = (i) => -w / 2 + (w * i) / (n - 1), Z = (j) => -d / 2 + (d * j) / (n - 1), Y = (i, j) => base + hm[j * n + i];
  const v = (i, j) => [X(i), Y(i, j), Z(j)];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), e = v(i + 1, j + 1); pos.push(...a, ...c, ...e, ...a, ...e, ...b); }
  // skirt walls down to the base, and the bottom
  const quad = (A, B, C, E, want) => { triOut(pos, A, B, E, want); triOut(pos, A, E, C, want); }; // A,B bottom pair; C,E their tops
  for (let i = 0; i < n - 1; i++) {
    quad([X(i), 0, Z(0)], [X(i + 1), 0, Z(0)], v(i, 0), v(i + 1, 0), [0, 0, -1]);
    quad([X(i), 0, Z(n - 1)], [X(i + 1), 0, Z(n - 1)], v(i, n - 1), v(i + 1, n - 1), [0, 0, 1]);
  }
  for (let j = 0; j < n - 1; j++) {
    quad([X(0), 0, Z(j)], [X(0), 0, Z(j + 1)], v(0, j), v(0, j + 1), [-1, 0, 0]);
    quad([X(n - 1), 0, Z(j)], [X(n - 1), 0, Z(j + 1)], v(n - 1, j), v(n - 1, j + 1), [1, 0, 0]);
  }
  triOut(pos, [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, d / 2], [0, -1, 0]); triOut(pos, [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2], [0, -1, 0]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  // smooth normals on the top grid (the flat-shaded triangle normals would show the 25 cm height steps)
  const painted = !!pd.paint;
  const m = kit.soilInfo(P(part).style ?? 'tb_meadow', painted ? { vertexColors: true } : {});
  const mesh = kit.terrain(geo, { top: (x, z) => base + sampleHeight(hm, n, w, d, x, z), scale: sc, topMat: m.top, sideMat: m.side, topTile: m.topTile, sideTile: m.sideTile, vTile: m.vTile, topThreshold: 0.62 });
  smoothTop(mesh.geometry, pd);
  if (painted) paintColors(mesh.geometry, pd);
  return kit.group(mesh);
}
function smoothTop(g, pd) {
  const { n, w, d, hm } = pd; const cw = w / (n - 1), cd = d / (n - 1); const p = g.attributes.position, nr = g.attributes.normal;
  const H = (i, j) => hm[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)];
  for (let k = 0; k < p.count; k++) {
    if (nr.getY(k) < 0.05) continue; const x = p.getX(k), z = p.getZ(k);
    const fi = (x + w / 2) / cw, fj = (z + d / 2) / cd; const i = Math.round(fi), j = Math.round(fj);
    if (Math.abs(fi - i) > 1e-3 || Math.abs(fj - j) > 1e-3) continue;
    const gx = (H(i + 1, j) - H(i - 1, j)) / ((Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * cw || 1), gz = (H(i, j + 1) - H(i, j - 1)) / ((Math.min(n - 1, j + 1) - Math.max(0, j - 1)) * cd || 1);
    const l = Math.hypot(gx, 1, gz); nr.setXYZ(k, -gx / l, 1 / l, -gz / l);
  }
  nr.needsUpdate = true;
}
function paintColors(g, pd) {
  const { n, w, d, paint } = pd; const p = g.attributes.position, nr = g.attributes.normal; const col = new Float32Array(p.count * 3); const c = new THREE.Color();
  for (let k = 0; k < p.count; k++) {
    let L = 0; if (nr.getY(k) > 0.3) { const i = clamp(Math.round(((p.getX(k) + w / 2) / w) * (n - 1)), 0, n - 1), j = clamp(Math.round(((p.getZ(k) + d / 2) / d) * (n - 1)), 0, n - 1); L = paint[j * n + i] || 0; }
    c.setHex(PAINT_TINTS[L] ?? 0xffffff); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
function patchColliders(part) {
  const pd = patchOf(patchKey(part), part); const { n, w, d, hm, base, H } = pd;
  return [surface(w, H, d, (u, v) => (base + sampleHeight(hm, n, w, d, (u * w) / 2, (v * d) / 2)) / H)];
}

// ================================================================== terrain_poly
const POLY_PRESETS = ['island', 'circle', 'hexagon', 'square', 'L', 'star', 'blob', 'custom'];
function presetPoly(name, size) {
  const r = size / 2;
  switch (name) {
    case 'circle': return regularPoly(32, r);
    case 'hexagon': return regularPoly(6, r);
    case 'square': return [[-r, -r], [r, -r], [r, r], [-r, r]];
    case 'L': return [[-r, -r], [r, -r], [r, -r / 3], [-r / 3, -r / 3], [-r / 3, r], [-r, r]];
    case 'star': return Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? 0.45 : 1; return [Math.cos(a) * r * k, Math.sin(a) * r * k]; });
    case 'blob': return Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const k = 0.78 + 0.22 * Math.sin(a * 3 + 1) * Math.cos(a * 2); return [Math.cos(a) * r * k, Math.sin(a) * r * k * 0.8]; });
    case 'island': default: return Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; const k = [1, 0.86, 0.95, 0.8, 1, 0.9, 0.83, 0.97, 0.88][i]; return [Math.cos(a) * r * k, Math.sin(a) * r * k * 0.85]; });
  }
}
function polySpec(part) {
  const pr = P(part); const size = clamp(+pr.size || 10, 1, 256);
  let outline = (pr.preset ?? 'island') === 'custom' || (pr.poly && pr.preset == null) ? cleanPoly(pr.poly) : null;
  if (!outline) outline = cleanPoly(presetPoly(pr.preset ?? 'island', size));
  const corners = pr.corners ?? (pr.preset === 'island' || pr.preset == null ? 'round' : 'sharp');
  if (corners === 'round') outline = cleanPoly(roundCorners(outline, clamp(+pr.cornerR || 1.5, 0.1, 32), 5), { max: 1024 }) || outline;
  const h = clamp(+pr.height || 2, 0.1, 256); const edge = pr.edge ?? 'bevel';
  const bev = edge === 'flat' ? 0 : clamp(+pr.bevel || 0.35, 0.05, Math.min(h * 0.45, 8));
  return { outline, h, edge, bev };
}
const polyKey = (part) => { const p = P(part); return JSON.stringify([p.poly, p.preset, p.size, p.corners, p.cornerR, p.height, p.edge, p.bevel]); };
const polyOf = cache((part) => polySpec(part));
function polyMesh(part, kit) {
  const { outline, h, edge, bev } = polyOf(polyKey(part), part); const sc = scaleOf(part);
  // rings from bottom to top: [pts, y]
  const rings = [[outline, 0]];
  if (edge === 'flat') rings.push([outline, h]);
  else if (edge === 'bevel') { rings.push([outline, h - bev], [insetPoly(outline, bev), h]); }
  else if (edge === 'round') { rings.push([outline, h - bev]); for (let k = 1; k <= 4; k++) { const a = (k / 4) * (Math.PI / 2); rings.push([insetPoly(outline, bev * (1 - Math.cos(a))), h - bev + bev * Math.sin(a)]); } }
  else if (edge === 'lip') { const out = insetPoly(outline, -bev); rings.push([outline, h - bev * 1.4], [out, h - bev * 0.9], [out, h - bev * 0.25], [insetPoly(outline, -bev * 0.6), h]); }
  const pos = []; const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let r = 0; r < rings.length - 1; r++) {
    const [A, ya] = rings[r], [B, yb] = rings[r + 1]; const n = A.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; const a0 = [A[i][0], ya, A[i][1]], a1 = [A[j][0], ya, A[j][1]], b0 = [B[i][0], yb, B[i][1]], b1 = [B[j][0], yb, B[j][1]]; tri(a0, b1, a1); tri(a0, b0, b1); }
  }
  const [T, yt] = rings[rings.length - 1]; for (const [a, b, c] of triangulatePoly(T)) triOut(pos, [T[a][0], yt, T[a][1]], [T[b][0], yt, T[b][1]], [T[c][0], yt, T[c][1]], [0, 1, 0]);
  for (const [a, b, c] of triangulatePoly(outline)) triOut(pos, [outline[a][0], 0, outline[a][1]], [outline[b][0], 0, outline[b][1]], [outline[c][0], 0, outline[c][1]], [0, -1, 0]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const m = kit.soilInfo(P(part).style ?? 'tb_meadow');
  return kit.group(kit.terrain(geo, { top: h, scale: sc, topMat: m.top, sideMat: m.side, topTile: m.topTile, sideTile: m.sideTile, vTile: m.vTile }));
}
function polyColl(part) { const { outline, h, edge, bev } = polyOf(polyKey(part), part); return polyColliders(edge === 'lip' ? insetPoly(outline, -bev) : outline, h); }
function polySize(part) { const { outline, h, edge, bev } = polyOf(polyKey(part), part); const b = polyBounds(edge === 'lip' ? insetPoly(outline, -bev) : outline); return [2 * Math.max(Math.abs(b.minX), Math.abs(b.maxX)), h, 2 * Math.max(Math.abs(b.minZ), Math.abs(b.maxZ))]; }

// ================================================================== terrain_ribbon
const PATH_PRESETS = ['s_bend', 'straight', 'arc', 'hill', 'circuit', 'figure8', 'helix', 'custom'];
function presetPts(name, L) {
  const y = 0.6;
  switch (name) {
    case 'straight': return { pts: [[0, y, -L / 2], [0, y, L / 2]] };
    case 'arc': { const R = L / 2; return { pts: Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [-R / 2 + R - R * Math.cos(a), y, -R / 2 + R * Math.sin(a)]; }) }; }
    case 'hill': return { pts: [[0, y, -L / 2], [0, y, -L / 4], [0, y + L * 0.14, 0], [0, y, L / 4], [0, y, L / 2]] };
    case 'circuit': return { pts: Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * L * 0.5, y, Math.sin(a) * L * 0.32]; }), closed: true };
    case 'figure8': return { pts: Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return [Math.sin(t) * L * 0.5, y + 2.75 * (1 - Math.cos(t)), Math.sin(t) * Math.cos(t) * L * 0.55]; }), closed: true };
    case 'helix': { const R = L / 4; return { pts: Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 4; return [Math.cos(a) * R, y + (i / 16) * L * 0.3, Math.sin(a) * R]; }) }; }
    case 's_bend': default: return { pts: [[0, y, -L / 2], [-L / 7, y, -L / 6], [L / 7, y + L * 0.035, L / 6], [0, y + L * 0.07, L / 2]] };
  }
}
const RIBBON_BUDGET = 36000;
function ribbonOf(part) {
  const pr = P(part); const L = clamp(+pr.length || 32, 4, 1024);
  const preset = pr.preset ?? (Array.isArray(pr.pts) ? 'custom' : 's_bend');
  const pp = preset === 'custom' && Array.isArray(pr.pts) ? { pts: pr.pts, closed: !!pr.closed } : presetPts(preset, L);
  const profile = RIBBON_PROFILES.includes(pr.profile) ? pr.profile : 'road';
  const segs = profileLoops(profile, 4, 0.5, 1).reduce((a, l) => a + l.pts.length, 0) + 4;
  const spec = ribbonSpec({ ...pr, profile, pts: pp.pts, closed: pp.closed }, { maxSamples: clamp(Math.floor(RIBBON_BUDGET / (2 * segs)), 64, 1600) });
  return spec;
}
const ribbonKey = (part) => { const p = P(part); return JSON.stringify([p.preset, p.length, p.pts, p.closed, p.nodes, p.profile, p.width, p.thick, p.height, p.autoBank, p.supports, p.smooth]); };
const ribbonCached = cache((part) => ribbonOf(part), 24);
const loopsAt = (spec) => (i) => {
  const loops = profileLoops(spec.profile, spec.frames.W[i], spec.thick || 0.5, spec.height);
  if (spec.supports !== 'fill') return loops;
  const P0 = spec.path.P[i], U0 = spec.frames.U[i]; const drop = -P0[1] / Math.max(0.3, U0[1]);
  return loops.map((lp) => ({ ...lp, pts: lp.pts.map(([l, y]) => [l, y < -1e-6 ? Math.min(y, drop) : y]) }));
};
function ribbonMesh(part, kit) {
  const spec = ribbonCached(ribbonKey(part), part); const { P: Pp, S } = spec.path; const { R, U } = spec.frames; const sc = scaleOf(part);
  const pr = P(part); const roadish = ['road', 'track', 'bridge'].includes(spec.profile);
  const auto = !pr.style || pr.style === 'auto';
  const m = kit.soilInfo(auto ? (roadish ? 'asphalt' : { slide: 'ice', wall: 'castle', fence: 'wood', halfpipe: 'checker', trench: 'grass' }[spec.profile] ?? 'stone') : pr.style);
  const side = auto && roadish ? kit.soilInfo('stone') : m;
  const geo = sweepProfileGeo(Pp, R, U, loopsAt(spec), { scale: sc, topTile: m.topTile, sideTile: side.sideTile, vTile: side.vTile, closedPath: spec.closed });
  const g = kit.group(); const mesh = new THREE.Mesh(geo, [m.top, side.side]); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  const inst = (geom, mat, pts, yawOff = 0) => { if (!pts.length) return; const im = new THREE.InstancedMesh(geom, mat, pts.length); const o = new THREE.Object3D(); pts.forEach((q, k) => { o.position.set(...q.pos); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...q.right), new THREE.Vector3(...q.up), new THREE.Vector3().crossVectors(new THREE.Vector3(...q.right), new THREE.Vector3(...q.up)))); o.rotateY(yawOff); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); };
  const w0 = spec.width / 2;
  if (spec.profile === 'road') inst(new THREE.BoxGeometry(0.18, 0.02, 1.6).translate(0, 0.012, 0), kit.mat(0xfff4c8), pathPoints(Pp, R, U, S, 4, 0, 0));
  if (spec.profile === 'track') {
    for (const side2 of [-1, 1]) { const pts = pathPoints(Pp, R, U, S, 1.2, side2 * (w0 + 0.3), 0.045); inst(new THREE.BoxGeometry(0.6, 0.03, 1.2).translate(0, 0.015, 0), kit.mat(0xff4d4d), pts.filter((_, k) => k % 2 === 0)); inst(new THREE.BoxGeometry(0.6, 0.03, 1.2).translate(0, 0.015, 0), kit.mat(0xffffff), pts.filter((_, k) => k % 2 === 1)); }
    // chequered start line across the track at the first metre
    const st = pathPoints(Pp, R, U, S, S[S.length - 1], 0, 0.02, { start: 0 })[0]; if (st) { const cells = Math.max(4, Math.round(spec.width / 0.5)); const tiles = []; for (let k = 0; k < cells; k++) for (let r = 0; r < 2; r++) if ((k + r) % 2 === 0) tiles.push(k); const im = new THREE.InstancedMesh(new THREE.BoxGeometry(spec.width / cells, 0.02, 0.5), kit.mat(0x222222), tiles.length * 2); const base = kit.box(spec.width, 0.015, 1, 0xffffff); const holder = new THREE.Group(); holder.position.set(...st.pos); holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...st.right), new THREE.Vector3(...st.up), new THREE.Vector3().crossVectors(new THREE.Vector3(...st.right), new THREE.Vector3(...st.up)))); holder.add(base); let c = 0; const o = new THREE.Object3D(); for (let k = 0; k < cells; k++) for (let r = 0; r < 2; r++) if ((k + r) % 2 === 0) { o.position.set(-spec.width / 2 + (spec.width * (k + 0.5)) / cells, 0.02, -0.25 + r * 0.5); o.updateMatrix(); im.setMatrixAt(c++, o.matrix); } im.count = c; holder.add(im); g.add(holder); }
  }
  if (spec.profile === 'fence') { inst(new THREE.CylinderGeometry(0.07, 0.08, spec.height, 8).translate(0, spec.height / 2, 0), kit.mat(0x8a5a32), pathPoints(Pp, R, U, S, 2, 0, 0, { start: 0 })); inst(new THREE.BoxGeometry(0.1, 0.1, 2.05).translate(0, spec.height * 0.45, 0), kit.mat(0xa8713f), pathPoints(Pp, R, U, S, 2, 0, 0)); }
  if (spec.profile === 'tube') inst(new THREE.TorusGeometry(w0 + (spec.thick || 0.5) + 0.05, 0.12, 6, 24).translate(0, w0, 0), kit.mat(0xffc94a), pathPoints(Pp, R, U, S, 4, 0, 0));
  if (spec.supports === 'pillars') {
    const pts = pathPoints(Pp, R, U, S, 8, 0, -(spec.thick || 0.5)).filter((q) => q.pos[1] > 0.6 && q.up[1] > 0.6);
    if (pts.length) { const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.6, 1, 10).translate(0, 0.5, 0), side.side, pts.length); const o = new THREE.Object3D(); pts.forEach((q, k) => { o.position.set(q.pos[0], 0, q.pos[2]); o.rotation.set(0, 0, 0); o.scale.set(Math.max(1, spec.width / 8), q.pos[1], Math.max(1, spec.width / 8)); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); }
  }
  return g;
}
function ribbonColl(part) {
  const spec = ribbonCached(ribbonKey(part), part); const flags = spec.profile === 'slide' ? { ice: true } : {};
  const out = ribbonColliders(spec, { flags });
  if (spec.supports === 'pillars') for (const q of pathPoints(spec.path.P, spec.frames.R, spec.frames.U, spec.path.S, 8, 0, -(spec.thick || 0.5))) if (q.pos[1] > 0.6 && q.up[1] > 0.6) { const r = 0.5 * Math.max(1, spec.width / 8); out.push({ shape: 'cyl', offset: [q.pos[0], 0, q.pos[2]], radius: r, h: Math.max(0.1, q.pos[1] - 0.05), flags: { solid: true } }); }
  return out;
}

// ================================================================== defs
const terrainParts = [
  ...makeShapeDefs({ prefix: 'shape_', style: 'tb_meadow' }),
  {
    id: 'terrain_patch', category: 'land', label: 'Sculpt Patch', description: 'Rolling ground you sculpt into hills, valleys and ramps (Sculpt tool); starts as gentle hills', size: [16, 3, 16], scaleMode: 'xyz', tags: ['terrain', 'sculpt'],
    props: {
      style: styleProp('tb_meadow'),
      w: numProp('Width', 16, [4, 64], [2, 256], 1, 'Patch width along X (m)'), d: numProp('Depth', 16, [4, 64], [2, 256], 1, 'Patch depth along Z (m)'),
      n: numProp('Detail', 33, [9, 64], [2, 64], 1, 'Height samples per side (more = finer sculpting, up to 64)'),
      base: numProp('Base', 2, [0.5, 8], [0.2, 64], 0.25, 'Ground thickness under the lowest point (m); dig down this far'),
      step: numProp('Height step', 0.25, [0.05, 0.5], [0.01, 2], 0.05, 'Height resolution: hills reach 127 steps (0.25 m step = 31 m high)'),
      hills: numProp('Starting hills', 1.2, [0, 4], [0, 16], 0.1, 'Height of the gentle hills a fresh patch starts with (m); 0 = flat'),
      seed: numProp('Hill seed', 7, [1, 99], [1, 9999], 1, 'Changes the starting hills of an unsculpted patch'),
    },
    sizeFor: (part) => { const pd = patchOf(patchKey(part), part); return [pd.w, +pd.H.toFixed(2), pd.d]; },
    buildMesh: (part, kit) => patchMesh(part, kit),
    colliders: (part) => patchColliders(part),
  },
  {
    id: 'terrain_poly', category: 'land', label: 'Land Shape', description: 'Any outline pulled up into a platform, island or cliff (Draw land tool); pick a starting outline here', size: [10, 2, 8.5], scaleMode: 'xyz', tags: ['terrain', 'poly'],
    props: {
      style: styleProp('tb_meadow'),
      preset: { type: 'select', label: 'Outline', options: POLY_PRESETS, default: 'island', tip: 'Starting outline; "custom" uses the points drawn with the Draw land tool' },
      size: numProp('Size', 10, [2, 40], [1, 256], 0.5, 'Width of the starting outline (m)'),
      height: numProp('Height', 2, [0.25, 12], [0.1, 256], 0.25, 'How tall the land is (m)'),
      edge: { type: 'select', label: 'Top edge', options: ['flat', 'bevel', 'round', 'lip'], default: 'bevel', tip: 'Shape of the top rim: flat, chamfered, rounded or an overhanging lip' },
      bevel: numProp('Edge size', 0.35, [0.05, 1.5], [0.05, 8], 0.05, 'Size of the bevel, rounding or lip (m)'),
      corners: { type: 'select', label: 'Corners', options: ['sharp', 'round'], default: 'round', tip: 'Round off the outline corners' },
      cornerR: numProp('Corner radius', 1.5, [0.1, 6], [0.1, 32], 0.1, 'Radius of rounded corners (m)'),
    },
    sizeFor: (part) => polySize(part),
    buildMesh: (part, kit) => polyMesh(part, kit),
    colliders: (part) => polyColl(part),
  },
  {
    id: 'terrain_ribbon', category: 'land', label: 'Ribbon', description: 'Road, bridge, wall, fence, half-pipe, tube, slide, trench or kart track along a path, with banking (Ribbon tool)', size: [12, 4, 32], scaleMode: 'uniform', tags: ['terrain', 'ribbon', 'track'],
    props: {
      profile: { type: 'select', label: 'Profile', options: RIBBON_PROFILES, default: 'road', tip: 'Cross-section swept along the path' },
      preset: { type: 'select', label: 'Path', options: PATH_PRESETS, default: 's_bend', tip: 'Starting path; "custom" uses the points placed with the Ribbon tool' },
      length: numProp('Length', 32, [8, 160], [4, 1024], 1, 'Overall size of the starting path (m)'),
      width: numProp('Width', 6, [1, 24], [0.2, 128], 0.5, 'Width of the road / wall thickness / pipe diameter (m)'),
      thick: numProp('Thickness', 0.5, [0.1, 3], [0, 32], 0.1, 'Deck or shell thickness (m)'),
      height: numProp('Height', 1, [0.2, 8], [0.2, 128], 0.1, 'Wall, railing or half-pipe height (m)'),
      autoBank: numProp('Auto bank', 0, [0, 100], [0, 100], 5, 'Tilt into turns automatically (%), like a race track'),
      supports: { type: 'select', label: 'Supports', options: ['none', 'pillars', 'fill'], default: 'none', tip: 'Pillars down to the ground, or fill solid underneath' },
      style: { type: 'select', label: 'Style', options: ['auto', ...ALL_STYLES], default: 'auto', tip: 'Surface look; auto picks one for the profile (asphalt roads, stone walls, icy slides...)' },
    },
    sizeFor: (part) => ribbonSize(ribbonCached(ribbonKey(part), part)).map((v) => +v.toFixed(2)),
    buildMesh: (part, kit) => ribbonMesh(part, kit),
    colliders: (part) => ribbonColl(part),
  },
];

export default terrainParts;
