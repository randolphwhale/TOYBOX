// V2-06 Terrain tools: Sculpt (terrain sub-mode 2, editor_ux 5.4). Brushes for terrain_patch heightfields.
// Raise / Lower push height by Strength per second; Smooth averages; Flatten holds the height first clicked; Ramp drags a
// straight walkable slope from A to B; Terrace quantises to steps; Paint colours the top; Noise adds seeded bumps.
// Size [ ] (or Alt+wheel), Strength - =, keys 1-8 pick the brush. Falloff, steepness guard (never steeper than the hero can
// walk), mirror X / Z. While Sculpt is on, every patch is drawn from a live working copy (steep slopes tinted red) so strokes
// are instant; a stroke is ONE undo step (PatchParts of the patches it touched). Brushing across neighbouring patches edits
// all of them with the same world brush, so seams stay matched. No patch under the cursor: drag a rectangle to lay one.
// Data: createSculpt(props).apply(brush).toProps() -> {h, paint} (src/terrain/heightfield.js, CONTRACTS3 section 6).
import * as THREE from 'three';
import { createSculpt, starterHeights, resample, patchSpec, encodeHeights, PATCH_MIN_TOP, PAINT_LAYERS } from '../../terrain/index.js';
import { AddParts, RemoveParts, PatchParts, xform } from '../History.js';
import {
  toLocalPt, toWorldPt, partYawR, surfaceAt, snapPt, worldPx, ovGroup, ovClear, ovDispose, ovRing, ovLine, ovDot, ovFill, ovLabel, ovLabelSize, ovColors,
  cmdBatch, uiSec, uiTip, uiSlider, uiChips, uiCards, uiToggle, uiButton,
} from '../Brushes.js';

const SVG = (d, extra = '') => `<svg viewBox="0 0 32 22" width="30" height="21" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
export const BRUSHES = [
  { id: 'raise', label: 'Raise', key: '1', tip: 'Push the ground up (hold to keep raising). Hills, mounds', glyph: SVG('<path d="M2 19 C9 19 11 5 16 5 S23 19 30 19"/><path d="M16 14 V9 M13.5 11 L16 8.5 18.5 11"/>') },
  { id: 'lower', label: 'Lower', key: '2', tip: 'Dig the ground down. Pits, valleys, river beds', glyph: SVG('<path d="M2 5 C9 5 11 18 16 18 S23 5 30 5"/><path d="M16 7 V12 M13.5 10 L16 12.5 18.5 10"/>') },
  { id: 'smooth', label: 'Smooth', key: '3', tip: 'Round off bumps and sharp edges', glyph: SVG('<path d="M2 15 C8 15 10 9 16 9 S24 15 30 15"/><path d="M4 9 l2 -3 2 3 2 -3" stroke-width="1.6"/>') },
  { id: 'flatten', label: 'Flatten', key: '4', tip: 'Level everything under the brush to the height you first clicked. Plateaus, landing spots', glyph: SVG('<path d="M2 19 L8 11 H24 L30 19"/><path d="M8 7 H24" stroke-dasharray="2 3"/>') },
  { id: 'ramp', label: 'Ramp', key: '5', tip: 'Drag from A to B: a straight slope between their heights, brush-wide. Always walkable when the guard is on', glyph: SVG('<path d="M3 19 L29 5"/><circle cx="4" cy="18" r="2"/><circle cx="28" cy="6" r="2"/>') },
  { id: 'terrace', label: 'Terrace', key: '6', tip: 'Snap heights into steps. Stair-step cliffs, chunky style', glyph: SVG('<path d="M2 19 H9 V14 H16 V9 H23 V4 H30"/>') },
  { id: 'paint', label: 'Paint', key: '7', tip: 'Paint the top surface: sand, stone or moss over the base style', glyph: SVG('<path d="M6 17 C6 13 10 13 10 17 S6 21 6 17Z"/><path d="M10 15 L24 4 L27 7 L13 18"/>') },
  { id: 'noise', label: 'Noise', key: '8', tip: 'Seeded gentle bumps for natural-looking ground', glyph: SVG('<path d="M2 15 L6 11 L9 14 L13 8 L17 13 L21 9 L25 14 L30 10"/>') },
];
const FALLOFFS = [{ id: 'sharp', label: 'Sharp', tip: 'Full strength right to the edge of the ring' }, { id: 'round', label: 'Round', tip: 'Smooth dome-shaped falloff (default)' }, { id: 'soft', label: 'Soft', tip: 'Gentle: strongest in the middle only' }];
const MIRRORS = [{ id: 'off', label: 'Off' }, { id: 'x', label: 'X', tip: 'Mirror across the patch centre, left to right' }, { id: 'z', label: 'Z', tip: 'Mirror across the patch centre, front to back' }, { id: 'both', label: 'Both', tip: 'Four-way mirror' }];
export const PAINTS = [{ id: 0, label: 'Base', color: '#e9f2d8', tip: 'The patch style itself (erases paint)' }, { id: 1, label: 'Sand', color: '#ffe2a0' }, { id: 2, label: 'Stone', color: '#b9bcc6' }, { id: 3, label: 'Moss', color: '#8fb86a' }];
const PAINT_RGB = [[1, 1, 1], [1, 0.886, 0.627], [0.725, 0.737, 0.776], [0.561, 0.722, 0.416]];
const GUARD_DEG = 46; // walkable slope (feel.md: the hero walks up to ~46 degrees)
const STEEP = [1, 0.33, 0.3];
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const S = { brush: null, views: new Map(), stroke: null, hover: null, g: null, lay: null, altWheel: null, armedHint: 0 };
function brushOf(ed) {
  if (!S.brush) S.brush = { mode: 'raise', size: 3, strength: 1.2, falloff: 'round', guard: true, mirror: 'off', layer: 1, terrace: 0.5, ...(ed.prefs.sculpt || {}) };
  return S.brush;
}
function saveBrush(ed) { ed.prefs.sculpt = { ...S.brush }; ed.savePrefs(); ed.ui.schedulePanel?.(); S.dirtyPanel = true; }

// --------------------------------------------------------------- working copies (one per patch)
function heightsOf(pr) {
  const sp = patchSpec({ ...pr, size: [pr.w ?? 16, pr.d ?? 16] });
  if (!pr.h) return starterHeights(sp.n, sp.step, (pr.seed ?? 7) | 0, pr.hills ?? 1.2);
  if (pr.hn && (pr.hn | 0) !== sp.n && (pr.hn | 0) >= 2 && (pr.hn | 0) <= 64) return resample(patchSpec({ ...pr, n: pr.hn }).q, pr.hn | 0, sp.n);
  return sp.q;
}
export function sculptFor(part) { const pr = part.props || {}; const q = heightsOf(pr); return createSculpt({ ...pr, size: [pr.w ?? 16, pr.d ?? 16], h: encodeHeights(q) }); }
const viewKey = (p) => JSON.stringify([p.pos, p.rot, p.yaw, p.scale, p.props?.h, p.props?.paint, p.props?.n, p.props?.w, p.props?.d, p.props?.step, p.props?.base, p.props?.style, p.props?.hn, p.props?.hills, p.props?.seed]);

function buildView(ed, part) {
  const sc = sculptFor(part); const { n, w, d } = sc;
  const geo = new THREE.BufferGeometry();
  const N = n * n; const pos = new Float32Array((N + 4 * n * 2) * 3); const col = new Float32Array((N + 4 * n * 2) * 3).fill(1);
  const idx = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, e = c + 1; idx.push(a, c, e, a, e, b); }
  // skirts: for each edge ring vertex a top copy + a bottom copy (after the grid)
  const ring = []; for (let i = 0; i < n; i++) ring.push(i); for (let j = 1; j < n; j++) ring.push(j * n + n - 1); for (let i = n - 2; i >= 0; i--) ring.push((n - 1) * n + i); for (let j = n - 2; j > 0; j--) ring.push(j * n);
  const R = ring.length; const sk0 = N;
  for (let k = 0; k < R; k++) { const a = sk0 + k * 2, b = a + 1, a2 = sk0 + ((k + 1) % R) * 2, b2 = a2 + 1; idx.push(a, a2, b2, a, b2, b); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, (N + R * 2) * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, (N + R * 2) * 3), 3));
  geo.setIndex(idx);
  const style = part.props?.style ?? 'grass';
  let mats; try { const m = ed.kit.soilInfo(style, { vertexColors: true }); mats = m.top; } catch (e) { mats = new THREE.MeshLambertMaterial({ color: 0x8fd06a, vertexColors: true }); }
  const uv = new Float32Array((N + R * 2) * 2); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, mats); mesh.castShadow = false; mesh.receiveShadow = true; mesh.raycast = () => {};
  const holder = new THREE.Group(); holder.add(mesh); holder.name = 'tb-sculpt-view';
  const v = { id: part.id, part, sc, mesh, holder, ring, key: viewKey(part), start: null, before: null, touched: false };
  ed.scene3d.overlay.add(holder); placeView(v); refreshGeo(v);
  return v;
}
function placeView(v) { const p = v.part; v.holder.position.set(...p.pos); v.holder.rotation.set(0, partYawR(p), 0); v.holder.scale.set(...(p.scale || [1, 1, 1])); v.holder.updateMatrixWorld(true); }
function refreshGeo(v) {
  const { n, w, d, hm, base, paint } = v.sc; const g = v.mesh.geometry; const P = g.attributes.position.array, C = g.attributes.color.array, U = g.attributes.uv.array;
  const sx = v.part.scale?.[0] || 1, sy = v.part.scale?.[1] || 1, sz = v.part.scale?.[2] || 1; const cw = w / (n - 1), cd = d / (n - 1);
  const minH = PATCH_MIN_TOP - base; const step = v.sc.step || 0.25; const lim = Math.tan((GUARD_DEG * Math.PI) / 180);
  // shown exactly as it will be stored (Int8 x step), so releasing the mouse never makes the ground jump
  const H = (i, j) => Math.max(minH, Math.round(hm[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)] / step) * step);
  const tile = 2; // metres per texture repeat on the top (world)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; const x = -w / 2 + i * cw, z = -d / 2 + j * cd, y = base + H(i, j);
    P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; U[k * 2] = (x * sx) / tile; U[k * 2 + 1] = (-z * sz) / tile;
    const gx = ((H(i + 1, j) - H(i - 1, j)) * sy) / (2 * cw * sx), gz = ((H(i, j + 1) - H(i, j - 1)) * sy) / (2 * cd * sz);
    const steep = Math.hypot(gx, gz) > lim; const L = paint ? PAINT_RGB[paint[k]] || PAINT_RGB[0] : PAINT_RGB[0];
    const t = steep ? 0.62 : 0; for (let c = 0; c < 3; c++) C[k * 3 + c] = L[c] * (1 - t) + STEEP[c] * t;
  }
  const N = n * n;
  v.ring.forEach((src, r) => {
    const a = N + r * 2; for (let c = 0; c < 3; c++) { P[a * 3 + c] = P[src * 3 + c]; P[(a + 1) * 3 + c] = P[src * 3 + c]; C[a * 3 + c] = 0.78; C[(a + 1) * 3 + c] = 0.62; }
    P[(a + 1) * 3 + 1] = 0; const x = P[src * 3], z = P[src * 3 + 2]; const along = (Math.abs(Math.abs(x) - w / 2) < 1e-4 ? z * sz : x * sx) / tile;
    U[a * 2] = along; U[a * 2 + 1] = (P[src * 3 + 1] * sy) / tile; U[(a + 1) * 2] = along; U[(a + 1) * 2 + 1] = 0;
  });
  g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.uv.needsUpdate = true;
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
}
function hideModel(ed, id, hide) { const e = ed.scene3d.entries.get(id); if (e?.model) e.model.visible = !hide; }
function syncViews(ed) {
  const seen = new Set();
  for (const p of ed.store.parts) {
    if (p.type !== 'terrain_patch') continue; seen.add(p.id);
    let v = S.views.get(p.id);
    if (v && v.key !== viewKey(p) && !(S.stroke && v.touched)) { disposeView(ed, v); v = null; }
    if (!v) { v = buildView(ed, p); S.views.set(p.id, v); }
    v.part = p; hideModel(ed, p.id, true);
  }
  for (const [id, v] of S.views) if (!seen.has(id)) { disposeView(ed, v); S.views.delete(id); }
}
function disposeView(ed, v) { v.holder.parent?.remove(v.holder); v.mesh.geometry.dispose(); hideModel(ed, v.id, false); }
function dropViews(ed) { for (const v of S.views.values()) disposeView(ed, v); S.views.clear(); }

// --------------------------------------------------------------- picking: ray march the live heightfields
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
function marchView(v, ray) {
  const p = v.part; const sc = v.sc; const { n, w, d, base } = sc; const s = p.scale || [1, 1, 1];
  const o = toLocalPt(p, [ray.origin.x, ray.origin.y, ray.origin.z]);
  const a = partYawR(p), c = Math.cos(a), sn = Math.sin(a); const D = ray.direction;
  const dir = [(D.x * c - D.z * sn) / s[0], D.y / s[1], (D.x * sn + D.z * c) / s[2]];
  // clip to the box [-w/2,w/2] x [-1e9, top] x [-d/2,d/2]
  let t0 = 0, t1 = 1e5; let top = -Infinity; for (const hv of sc.hm) top = Math.max(top, hv); top = base + Math.max(PATCH_MIN_TOP - base, top) + 0.01;
  const slab = (oo, dd, lo, hi) => { if (Math.abs(dd) < 1e-9) return oo >= lo && oo <= hi; let ta = (lo - oo) / dd, tb = (hi - oo) / dd; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); return t0 <= t1; };
  if (!slab(o[0], dir[0], -w / 2, w / 2) || !slab(o[2], dir[2], -d / 2, d / 2) || !slab(o[1], dir[1], -1e6, top)) return null;
  const cell = Math.min(w, d) / (n - 1); const lenXZ = Math.hypot(dir[0], dir[2]) * (t1 - t0); const lenY = Math.abs(dir[1]) * (t1 - t0);
  const steps = clamp(Math.ceil(Math.max(lenXZ / (cell * 0.4), lenY / 0.15)), 2, 3000);
  const f = (t) => { const x = o[0] + dir[0] * t, z = o[2] + dir[2] * t; return o[1] + dir[1] * t - (sc.heightAt(x, z)); };
  let prevT = t0, prev = f(t0); if (prev < 0) return null; // starts below the surface (inside): ignore
  for (let k = 1; k <= steps; k++) {
    const t = t0 + ((t1 - t0) * k) / steps; const cur = f(t);
    if (cur <= 0) { let lo = prevT, hi = t; for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } const tt = (lo + hi) / 2; const lx = o[0] + dir[0] * tt, lz = o[2] + dir[2] * tt; const ly = sc.heightAt(lx, lz); const wp = toWorldPt(p, [lx, ly, lz]); return { v, local: [lx, ly, lz], world: wp, dist: _o.set(...wp).distanceTo(ray.origin) }; }
    prevT = t; prev = cur;
  }
  return null;
}
function pickPatch(ed) {
  let best = null; const ray = ed.raycaster.ray;
  for (const v of S.views.values()) { const hit = marchView(v, ray); if (hit && (!best || hit.dist < best.dist)) best = hit; }
  return best;
}
// world height of the live surface at (x, z), or null when no patch covers it
function liveHeight(x, z) {
  let best = null;
  for (const v of S.views.values()) { const l = toLocalPt(v.part, [x, 0, z]); const { w, d } = v.sc; if (Math.abs(l[0]) > w / 2 || Math.abs(l[2]) > d / 2) continue; const y = v.part.pos[1] + v.sc.heightAt(l[0], l[2]) * (v.part.scale?.[1] || 1); if (best === null || y > best) best = y; }
  return best;
}

// --------------------------------------------------------------- strokes
function brushFor(v, b, wx, wz, dt, extra = {}) {
  const p = v.part; const s = p.scale || [1, 1, 1]; const l = toLocalPt(p, [wx, 0, wz]); const sxz = (Math.abs(s[0]) + Math.abs(s[2])) / 2 || 1; const sy = s[1] || 1;
  const k = (rate) => 1 - Math.exp(-rate * dt);
  const out = { mode: b.mode, x: l[0], z: l[2], radius: b.size / sxz, falloff: b.falloff, mirror: b.mirror === 'off' ? null : b.mirror, guardDeg: b.guard ? GUARD_DEG : 0, layer: b.layer, terrace: b.terrace / sy, seed: 7 };
  switch (b.mode) {
    case 'raise': case 'lower': out.strength = (b.strength * dt) / sy; break;
    case 'noise': out.strength = (b.strength * dt * 0.6) / sy; break;
    case 'smooth': out.strength = k(b.strength * 2.2); break;
    case 'flatten': out.strength = k(b.strength * 3); out.target = (extra.targetY - p.pos[1]) / sy - v.sc.base; break;
    case 'terrace': out.strength = k(b.strength * 2.5); break;
    default: out.strength = 1;
  }
  return out;
}
function touchesView(v, wx, wz, R) {
  const p = v.part; const s = p.scale || [1, 1, 1]; const l = toLocalPt(p, [wx, 0, wz]); const { w, d } = v.sc; const r = R / Math.min(Math.abs(s[0]) || 1, Math.abs(s[2]) || 1);
  let m = 0; const b = S.brush; if (b.mirror && b.mirror !== 'off') return Math.abs(l[0]) <= w / 2 + r || Math.abs(l[2]) <= d / 2 + r; // mirrored centres may land anywhere
  return Math.abs(l[0]) <= w / 2 + r + m && Math.abs(l[2]) <= d / 2 + r + m;
}
function beginStroke(ed, hit) {
  const b = brushOf(ed);
  S.stroke = { mode: b.mode, targetY: hit.world[1], a: hit.world, b: hit.world, last: hit.world, t: 0, moved: false };
  for (const v of S.views.values()) { v.touched = false; v.before = null; v.start = b.mode === 'ramp' ? { hm: v.sc.hm.slice() } : null; }
  ed.sound?.('point');
}
function touch(ed, v) { if (!v.touched) { v.touched = true; v.before = { id: v.part.id, patch: xform(v.part) }; } }
function strokeTick(ed, dt) {
  const st = S.stroke; if (!st) return;
  const b = S.brush; const hit = pickPatch(ed); if (hit) st.last = hit.world;
  const [wx, , wz] = st.last;
  if (b.mode === 'ramp') return; // ramp applies on move (from the stroke-start copy)
  let any = false;
  for (const v of S.views.values()) {
    if (!touchesView(v, wx, wz, b.size)) continue;
    touch(ed, v);
    const n = v.sc.apply(brushFor(v, b, wx, wz, Math.min(dt, 0.05), { targetY: st.targetY }));
    if (n) { refreshGeo(v); any = true; }
  }
  if (any) st.moved = true;
}
function rampUpdate(ed) {
  const st = S.stroke; if (!st || S.brush.mode !== 'ramp') return;
  const hit = pickPatch(ed); if (hit) st.b = hit.world;
  const A = st.a, B = st.b; const b = S.brush;
  for (const v of S.views.values()) {
    if (!v.start) continue;
    v.sc.hm.set(v.start.hm);
    const p = v.part; const s = p.scale || [1, 1, 1]; const sy = s[1] || 1;
    const la = toLocalPt(p, A), lb = toLocalPt(p, B);
    const ha = (A[1] - p.pos[1]) / sy - v.sc.base, hb = (B[1] - p.pos[1]) / sy - v.sc.base;
    const { w, d } = v.sc; const r = b.size / Math.min(Math.abs(s[0]) || 1, Math.abs(s[2]) || 1);
    const minx = Math.min(la[0], lb[0]) - r, maxx = Math.max(la[0], lb[0]) + r, minz = Math.min(la[2], lb[2]) - r, maxz = Math.max(la[2], lb[2]) + r;
    if (maxx < -w / 2 || minx > w / 2 || maxz < -d / 2 || minz > d / 2) { refreshGeo(v); continue; }
    touch(ed, v);
    v.sc.apply({ mode: 'ramp', from: [la[0], la[2], ha], to: [lb[0], lb[2], hb], radius: b.size / ((Math.abs(s[0]) + Math.abs(s[2])) / 2 || 1), strength: 1, falloff: b.falloff });
    refreshGeo(v);
  }
  st.moved = Math.hypot(A[0] - B[0], A[2] - B[2]) > 0.3;
}
function endStroke(ed) {
  const st = S.stroke; S.stroke = null; if (!st) return;
  const before = [], after = [];
  for (const v of S.views.values()) {
    if (!v.touched) continue; v.touched = false; v.start = null;
    const props = v.sc.toProps();
    before.push(v.before); after.push({ id: v.part.id, patch: { ...xform(v.part), props: { ...v.part.props, ...props } } });
  }
  if (!after.length) return;
  for (const a of after) delete a.patch.props.hn;
  const label = BRUSHES.find((x) => x.id === st.mode)?.label ?? 'Sculpt';
  const cmd = new PatchParts(before, after, (st.mode === 'paint' ? 'Paint ground' : 'Sculpt: ' + label) + (after.length > 1 ? ` (${after.length} patches)` : ''));
  ed.history.push(cmd, true); // applies the patch: the parts rebuild their meshes + colliders, the views follow (same heights)
  for (const v of S.views.values()) v.key = viewKey(ed.store.get(v.id) || v.part);
}

// --------------------------------------------------------------- laying a new patch (drag a rectangle where there is none)
function layPatch(ed, a, b, e) {
  let w = Math.abs(b[0] - a[0]), d = Math.abs(b[2] - a[2]); let cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2;
  if (w < 2 && d < 2) {
    if (S.views.size) { ed.ui.toast('Drag a rectangle to lay another sculpt patch (or brush an existing one)', 'info', 1800); return; }
    w = 16; d = 16; cx = a[0]; cz = a[2];
  }
  w = Math.max(4, Math.round(w)); d = Math.max(4, Math.round(d));
  const n = clamp(Math.ceil(Math.max(w, d) / 0.6) + 1, 17, 64); const base = 2;
  const style = ed.prefs.terrainStyle || 'grass';
  const part = { type: 'terrain_patch', pos: [r3(cx), r3(a[1] - base), r3(cz)], rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def('terrain_patch')), style, w, d, n, base, step: 0.25, hills: 0, h: encodeHeights(new Int8Array(n * n)) } };
  const added = ed.addParts([part], 'Lay sculpt patch');
  if (added?.length) { ed.setSelection([added[0].id]); ed.ui.toast(`Sculpt patch ${w} × ${d} m laid flush with the ground: drag to sculpt`, 'good', 2000); }
  void e;
}
// replace a selected block / slab / ground with a flat patch of the same footprint, top flush (one undo step)
export function makeSculptable(ed, part) {
  const def = ed.def(part.type); if (!def || part.type === 'terrain_patch') return null;
  const sz = ed.scene3d.sizeOf(part); const turned = (part.rot || 0) % 2 === 1;
  const w = Math.max(2, +(turned ? sz[2] : sz[0]).toFixed(2)), d = Math.max(2, +(turned ? sz[0] : sz[2]).toFixed(2)), hgt = Math.max(0.25, +sz[1].toFixed(2));
  const soils = ed.def('terrain_patch')?.props?.style?.options || [];
  const style = soils.includes(part.props?.style) ? part.props.style : ed.prefs.terrainStyle || 'grass';
  const n = clamp(Math.ceil(Math.max(w, d) / 0.6) + 1, 17, 64);
  const np = { type: 'terrain_patch', pos: [...part.pos], rot: 0, yaw: part.yaw || 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def('terrain_patch')), style, w: turned ? d : w, d: turned ? w : d, n, base: hgt, step: 0.25, hills: 0, h: encodeHeights(new Int8Array(n * n)) } };
  if (turned) np.rot = 0; // footprint already swapped
  const add = new AddParts([np], 'Make sculptable'); const rem = new RemoveParts([part], 'Make sculptable');
  const added = ed.history.push(cmdBatch('Make sculptable', [rem, add]));
  if (added?.length) ed.setSelection([added[0].id]);
  return added?.[0] || null;
}

// --------------------------------------------------------------- overlay (brush ring)
function drawCursor(ed) {
  const g = S.g; if (!g) return; ovClear(g);
  const b = brushOf(ed); const C = ovColors();
  if (S.lay) { const { a, b: bb } = S.lay; const y = a[1] + 0.06; const poly = [[a[0], a[2]], [bb[0], a[2]], [bb[0], bb[2]], [a[0], bb[2]]]; g.add(ovFill(poly, y, C.land, 0.22), ovLine(poly.map(([x, z]) => [x, y, z]), C.land, { closed: true })); const w = Math.abs(bb[0] - a[0]), d = Math.abs(bb[2] - a[2]); if (w > 0.5 || d > 0.5) { const s = ovLabel(`${Math.max(4, Math.round(w))} × ${Math.max(4, Math.round(d))} m`, [(a[0] + bb[0]) / 2, y + 0.6, (a[2] + bb[2]) / 2]); ovLabelSize(ed, s, 20); g.add(s); } return; }
  const hp = S.hover; if (!hp) return;
  const [x, y, z] = hp.world; const hAt = (px, pz) => { const ly = liveHeight(px, pz); return (ly ?? y) + 0.07; };
  const col = b.mode === 'lower' ? 0xff9a5a : b.mode === 'paint' ? 0xffffff : b.mode === 'flatten' ? 0xffd23f : 0x6fe0ff;
  g.add(ovRing([x, y, z], b.size, col, { heightAt: hAt }), ovRing([x, y, z], b.size * (b.falloff === 'sharp' ? 0.98 : b.falloff === 'soft' ? 0.35 : 0.55), col, { heightAt: hAt, opacity: 0.4, segs: 40 }));
  g.add(ovDot([x, y + 0.08, z], worldPx(ed, [x, y, z], 3), col));
  if (b.mirror && b.mirror !== 'off') {
    const v = hp.v; const l = toLocalPt(v.part, [x, y, z]); const ms = [];
    if (b.mirror === 'x' || b.mirror === 'both') ms.push([-l[0], l[2]]); if (b.mirror === 'z' || b.mirror === 'both') ms.push([l[0], -l[2]]); if (b.mirror === 'both') ms.push([-l[0], -l[2]]);
    for (const [mx, mz] of ms) { const wp = toWorldPt(v.part, [mx, 0, mz]); g.add(ovRing([wp[0], 0, wp[2]], b.size, col, { heightAt: hAt, opacity: 0.45, segs: 48 })); }
  }
  if (S.stroke && b.mode === 'ramp') { const A = S.stroke.a, B = S.stroke.b; g.add(ovLine([[A[0], A[1] + 0.15, A[2]], [B[0], B[1] + 0.15, B[2]]], 0xffd23f), ovDot([A[0], A[1] + 0.15, A[2]], worldPx(ed, A, 6), 0xffd23f), ovDot([B[0], B[1] + 0.15, B[2]], worldPx(ed, B, 6), 0xffd23f)); const deg = (Math.atan2(Math.abs(B[1] - A[1]), Math.hypot(B[0] - A[0], B[2] - A[2])) * 180) / Math.PI; const s = ovLabel(`${deg.toFixed(0)}°${deg > GUARD_DEG ? ' too steep to walk' : ''}`, [(A[0] + B[0]) / 2, Math.max(A[1], B[1]) + 1, (A[2] + B[2]) / 2], { bg: deg > GUARD_DEG ? 'rgba(200,50,50,0.85)' : undefined }); ovLabelSize(ed, s, 20); g.add(s); }
}

// --------------------------------------------------------------- the sub-mode
export const sculptMode = {
  id: 'sculpt', label: 'Sculpt', key: '2', icon: 'land',
  tip: 'Brush hills, valleys, ramps and paint on sculpt patches',
  hint(ed) {
    const b = brushOf(ed); const k = (s) => `<kbd>${s}</kbd>`; const lbl = BRUSHES.find((x) => x.id === b.mode)?.label;
    if (!S.views.size) return `Drag a rectangle to lay a sculpt patch <span class="sep">•</span> or select a block and press <b>Make sculptable</b>`;
    if (S.lay) return 'Release to lay the patch';
    return `<b>${lbl}</b>: ${b.mode === 'ramp' ? 'drag from bottom to top' : 'drag on a patch'} <span class="sep">•</span> ${k('1')}–${k('8')} brush <span class="sep">•</span> ${k('[')}${k(']')} size ${b.size.toFixed(1)} m <span class="sep">•</span> ${k('-')}${k('=')} strength`;
  },
  activate(ed) {
    brushOf(ed); S.g = ovGroup(ed, 'tb-sculpt'); syncViews(ed);
    // Alt+wheel = brush size (before the editor's zoom)
    S.altWheel = (e) => { if (!e.altKey || ed.tool !== 'terrain') return; e.preventDefault(); e.stopImmediatePropagation(); const b = brushOf(ed); b.size = clamp(+(b.size * (e.deltaY > 0 ? 1 / 1.12 : 1.12)).toFixed(2), 0.5, 64); saveBrush(ed); drawCursor(ed); ed.ui.refreshStatus(); };
    ed.canvas.addEventListener('wheel', S.altWheel, { capture: true, passive: false });
  },
  deactivate(ed) { if (S.stroke) endStroke(ed); S.lay = null; dropViews(ed); ovDispose(S.g); S.g = null; S.hover = null; if (S.altWheel) ed.canvas.removeEventListener('wheel', S.altWheel, { capture: true }); S.altWheel = null; },
  hover(ed) { if (S.stroke || S.lay) return; S.hover = pickPatch(ed); ed.cursorWorld = S.hover?.world?.map(r3) || null; ed.canvas.style.cursor = S.hover ? 'crosshair' : 'cell'; drawCursor(ed); },
  down(e, ed) {
    syncViews(ed); const hit = pickPatch(ed);
    if (hit) { S.hover = hit; beginStroke(ed, hit); drawCursor(ed); return; }
    const s = surfaceAt(ed); if (!s) return; const a = snapPt(ed, s.point, e); S.lay = { a, b: a }; drawCursor(ed);
  },
  move(e, ed) {
    if (S.lay) { const p = ed.planeHit(S.lay.a[1]); if (p) S.lay.b = snapPt(ed, [p.x, S.lay.a[1], p.z], e); drawCursor(ed); return; }
    if (S.stroke) { const hit = pickPatch(ed); if (hit) S.hover = hit; if (S.brush.mode === 'ramp') rampUpdate(ed); drawCursor(ed); }
  },
  up(e, ed) {
    if (S.lay) { const { a, b } = S.lay; S.lay = null; layPatch(ed, a, b, e); syncViews(ed); drawCursor(ed); return; }
    if (S.stroke) { if (S.brush.mode === 'ramp') rampUpdate(ed); endStroke(ed); drawCursor(ed); }
  },
  update(dt, ed) {
    if (!S.stroke) syncViews(ed); else for (const v of S.views.values()) hideModel(ed, v.id, true);
    if (S.stroke) { strokeTick(ed, dt); drawCursor(ed); }
    for (const v of S.views.values()) if (!v.touched) placeView(v);
  },
  key(e, ed) {
    const b = brushOf(ed); const c = e.code;
    const dg = /^Digit([1-8])$/.exec(c); if (dg && !e.repeat) { b.mode = BRUSHES[+dg[1] - 1].id; saveBrush(ed); drawCursor(ed); ed.ui.refreshStatus(); ed.ui.toast?.(BRUSHES[+dg[1] - 1].label + ' brush', '', 700); return true; }
    if (c === 'BracketLeft' || c === 'BracketRight') { b.size = clamp(+(b.size * (c === 'BracketRight' ? 1.15 : 1 / 1.15)).toFixed(2), 0.5, 64); saveBrush(ed); drawCursor(ed); ed.ui.refreshStatus(); return true; }
    if (c === 'Minus' || c === 'Equal') { b.strength = clamp(+(b.strength * (c === 'Equal' ? 1.2 : 1 / 1.2)).toFixed(2), 0.05, 12); saveBrush(ed); ed.ui.toast?.(`Strength ${b.strength.toFixed(2)}`, '', 600); return true; }
    if (c === 'Escape' && (S.stroke || S.lay)) { if (S.stroke) { for (const v of S.views.values()) if (v.touched) { disposeView(ed, v); S.views.delete(v.id); } S.stroke = null; syncViews(ed); } S.lay = null; drawCursor(ed); return true; }
    return false;
  },
  panel(ed, rerender) {
    const b = brushOf(ed); const set = (k, v) => { b[k] = v; saveBrush(ed); rerender(); drawCursor(ed); };
    const kids = [];
    kids.push(uiSec('Brush', uiCards(BRUSHES, b.mode, (id) => set('mode', id), 'tbt-brushes')));
    kids.push(uiSec('',
      uiSlider('Size', b.size, { soft: [0.5, 20], hard: [0.5, 64], step: 0.25, unit: 'm', tip: 'Brush radius. Keys [ ] or Alt + wheel', onInput: (v) => { b.size = v; drawCursor(ed); }, onCommit: (v) => { b.size = v; saveBrush(ed); } }),
      b.mode === 'paint' ? null : uiSlider('Strength', b.strength, { soft: [0.1, 4], hard: [0.05, 12], step: 0.05, unit: b.mode === 'raise' || b.mode === 'lower' ? 'm/s' : '', tip: 'How fast the brush works. Keys - =', onInput: (v) => { b.strength = v; }, onCommit: (v) => { b.strength = v; saveBrush(ed); } }),
      b.mode === 'terrace' ? uiSlider('Step height', b.terrace, { soft: [0.25, 2], hard: [0.05, 8], step: 0.05, unit: 'm', tip: 'Height of each terrace step', onCommit: (v) => set('terrace', v) }) : null,
      b.mode === 'paint' ? uiChips(PAINTS.map((p) => ({ ...p, id: p.id, icon: `<i style="background:${p.color}"></i>` })), b.layer, (id) => set('layer', id), { label: 'Paint', cls: 'tbt-paints' }) : null,
      uiChips(FALLOFFS, b.falloff, (id) => set('falloff', id), { label: 'Falloff' }),
      uiChips(MIRRORS, b.mirror, (id) => set('mirror', id), { label: 'Mirror' }),
      uiToggle('Steepness guard', b.guard, (on) => set('guard', on), `Never sculpt slopes steeper than the hero can walk (${GUARD_DEG}°). Red areas are too steep`)));
    const sel = ed.selectedParts();
    const patch = sel.length === 1 && sel[0].type === 'terrain_patch' ? sel[0] : null;
    const block = sel.length === 1 && !patch && ed.def(sel[0].type)?.category === 'land' && (ed.def(sel[0].type)?.scaleMode ?? 'none') !== 'none' ? sel[0] : null;
    if (patch) {
      const v = S.views.get(patch.id);
      kids.push(uiSec('This patch', h2(`${patch.props?.w ?? 16} × ${patch.props?.d ?? 16} m, ${patch.props?.n ?? 33} × ${patch.props?.n ?? 33} samples`),
        h3([uiButton('Flatten all', () => resetPatch(ed, patch, 'flat'), { iconName: 'minus', tip: 'Make the whole patch flat at its base height (undo with Ctrl Z)' }), uiButton('Smooth all', () => resetPatch(ed, patch, 'smooth'), { iconName: 'sparkle', tip: 'Soften every bump on the patch' }), uiButton('Clear paint', () => resetPatch(ed, patch, 'paint'), { iconName: 'erase', tip: 'Remove all painted areas' })]),
        v ? null : null));
    } else if (block) {
      kids.push(uiSec('Selected', uiButton('Make sculptable', () => makeSculptable(ed, block), { iconName: 'land', primary: true, tip: 'Replace it with a flat sculpt patch of the same size and style (top stays at the same height)' })));
    }
    kids.push(uiTip(S.views.size ? 'Hold the mouse to keep sculpting. Each stroke is one undo step. Brush across neighbouring patches to blend them.' : 'Drag a rectangle on the ground to lay a sculpt patch, then brush it into hills, valleys and ramps.'));
    return kids;
  },
};
function h2(text) { const d = document.createElement('p'); d.className = 'tb-row-note'; d.textContent = text; return d; }
function h3(kids) { const d = document.createElement('div'); d.className = 'tbt-btnrow'; d.append(...kids); return d; }
function resetPatch(ed, part, what) {
  const sc = sculptFor(part); const { n } = sc;
  if (what === 'flat') sc.hm.fill(0);
  else if (what === 'smooth') for (let k = 0; k < 6; k++) sc.apply({ mode: 'smooth', x: 0, z: 0, radius: Math.max(sc.w, sc.d) * 2, strength: 1, falloff: 'sharp' });
  else if (what === 'paint') sc.paint.fill(0);
  const props = { ...part.props, ...sc.toProps() }; delete props.hn; if (what === 'paint') delete props.paint;
  const before = [{ id: part.id, patch: xform(part) }]; const after = [{ id: part.id, patch: { ...xform(part), props } }];
  ed.history.push(new PatchParts(before, after, what === 'flat' ? 'Flatten patch' : what === 'smooth' ? 'Smooth patch' : 'Clear paint'));
  void n; void PAINT_LAYERS;
}
