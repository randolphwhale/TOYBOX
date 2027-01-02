// V2-06 Water brush (tool U, editor_ux section 6). Unlimited, shaped, floating, moving water.
//   1 Pool       click an outline, Enter, drag the depth arrow                -> water_poly (surface at the outline, 3 m deep)
//   2 Fill       click inside any basin (pit, bowl, trench, sculpted valley)   -> water_poly fitted to the rim, 0.25 m below the
//                lowest point where it would spill; the selected lake shows a level handle: drag it to refill at another height
//   3 Box        drag a footprint, drag up                                     -> water box, no size cap
//   4 Blob       click (and drag outward for the radius) above the ground      -> water_blob floating 1 m above what you clicked;
//                new blobs can get a motion right away (Bob / Drift / Orbit / Rise and fall) and selected ones in one click
//   5 Tube       click path points, Enter                                      -> water_tube along the path (free swim)
//   6 Sea        one click                                                     -> water_sea at that height (moves the existing sea)
//   7 Current    drag an arrow inside water                                    -> current, as wide as a third of its length
//   8 Waterfall  drag from a top edge downward                                 -> waterfall down to the ground below
//   9 Extras     click                                                         -> whirlpool / bubble stream
// Level marks: with any water selected the panel lists its named marks ("low=-2, high=3", metres from where it was placed);
// the marks are drawn as dashed planes in the view and their arrows drag them up and down. Rules use them by name
// (waterLevel 'high'); the water's Name is what rules address. Writes props.pts / poly / marks per docs/HOOKS3.md (V1-07 row).
import * as THREE from 'three';
import { cleanPoly, centrePoly, polyBounds, isSimple, insetPoly } from '../../terrain/index.js';
import { parseMarks } from '../../water/body.js';
import { PatchParts, xform } from '../History.js';
import {
  surfaceAt, snapPt, worldPx, nearestScreen, rayAxisT, groundBelow, uniqueName, toWorldPt, toLocalPt, partYawR,
  ovGroup, ovClear, ovDispose, ovRing, ovLine, ovArrow, ovLabel, ovLabelSize, ovFill, ovDot, ovColors, pointDrawer,
  uiSec, uiTip, uiSlider, uiChips, uiCards, uiButton,
} from '../Brushes.js';
import { createOutlineFlow } from './drawLand.js';
import { pathWidgetFor } from './ribbon.js';
import { idFor, oldestId } from '../../systems/pieceEra.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// the tool knows each water by its first id; what it places is the piece of the level's own time (systems/pieceEra.js)
const kindOf = (p) => oldestId(p.type), pieceOf = (ed, kind) => idFor(kind, ed.store.getLevel());
const WATER_TYPES = new Set(['water', 'water_round', 'water_poly', 'water_blob', 'water_tube', 'water_sea']);
const POOLISH = { water: 1, water_round: 1, water_poly: 2 }; // unscaled surface height of pool-style bodies
const SVG = (d) => `<svg viewBox="0 0 32 22" width="30" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const WATER_MODES = [
  { id: 'pool', label: 'Pool', key: '1', tip: 'Click an outline, Enter, drag the depth: a lake of any shape', glyph: SVG('<path d="M4 11 C4 4 14 3 18 6 S29 6 28 12 S18 20 12 18 S4 16 4 11Z"/><path d="M9 11 q2 -2 4 0 t4 0" stroke-width="1.6"/>') },
  { id: 'fill', label: 'Fill', key: '2', tip: 'Click inside a pit, bowl, trench or valley: water fills it to just below the rim', glyph: SVG('<path d="M2 4 L8 18 H24 L30 4"/><path d="M6 12 H26" stroke-width="1.6"/><path d="M16 2 V8 M13.5 6 L16 8.5 18.5 6" stroke-width="1.6"/>') },
  { id: 'box', label: 'Box', key: '3', tip: 'Drag a footprint, then drag up: a block of water of any size', glyph: SVG('<path d="M5 8 L16 4 L27 8 V16 L16 20 L5 16Z M5 8 L16 12 L27 8 M16 12 V20"/>') },
  { id: 'blob', label: 'Blob', key: '4', tip: 'Click and drag outward: a floating ball of water you swim through freely', glyph: SVG('<circle cx="16" cy="10" r="7"/><path d="M12 8 q2 -3 5 -2" stroke-width="1.6"/><path d="M10 20 h12" stroke-dasharray="2 2" stroke-width="1.4"/>') },
  { id: 'tube', label: 'Tube', key: '5', tip: 'Click points through the air, Enter: a water slide you can swim along', glyph: SVG('<path d="M3 18 C8 2 24 2 29 18" stroke-width="5" stroke-opacity="0.35"/><path d="M3 18 C8 2 24 2 29 18"/>') },
  { id: 'sea', label: 'Sea', key: '6', tip: 'One click: a sea covering the whole level at that height', glyph: SVG('<path d="M2 9 q3.5 -3 7 0 t7 0 t7 0 t7 0"/><path d="M2 15 q3.5 -3 7 0 t7 0 t7 0 t7 0"/>') },
  { id: 'current', label: 'Current', key: '7', tip: 'Drag an arrow inside water: pushes swimmers along it', glyph: SVG('<path d="M3 11 H26 M20 5 L27 11 L20 17"/>') },
  { id: 'fall', label: 'Waterfall', key: '8', tip: 'Drag down from a top edge: a falling sheet with foam and mist', glyph: SVG('<path d="M4 4 H14 M14 4 C14 10 15 14 15 18 M19 4 C19 10 20 14 20 18 M14 4 H28"/><path d="M11 19 q4 -3 12 0" stroke-width="1.6"/>') },
  { id: 'extra', label: 'Extras', key: '9', tip: 'Whirlpool or bubble stream: click to place', glyph: SVG('<path d="M16 11 m-2 0 a2 2 0 1 1 4 0 a4 4 0 1 1 -8 0 a6 6 0 1 1 12 0 a8 8 0 1 1 -16 0"/>') },
];
const BLOB_MOTIONS = [
  { id: 'none', label: 'Still', tip: 'Floats in place' },
  { id: 'bob', label: 'Bob', tip: 'Gently bobs up and down' },
  { id: 'drift', label: 'Drift', tip: 'Drifts 8 m sideways and back' },
  { id: 'orbit', label: 'Orbit', tip: 'Circles a point 6 m away' },
  { id: 'rise', label: 'Rise & fall', tip: 'Rises 6 m and sinks back' },
];
export function blobMotion(kind) {
  switch (kind) {
    case 'bob': return { kind: 'bob', amp: 0.8, period: 3.2, ease: 'smooth' };
    case 'drift': return { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], speed: 1.6, mode: 'pingpong', pause: 0.6, ease: 'smooth' };
    case 'orbit': return { kind: 'orbit', radius: 6, period: 12 };
    case 'rise': return { kind: 'line', pts: [[0, 0, 0], [0, 6, 0]], speed: 1.2, mode: 'pingpong', pause: 1, ease: 'smooth' };
    default: return null;
  }
}
const EXTRAS = [{ id: 'whirl', label: 'Whirlpool' }, { id: 'bubble_stream', label: 'Bubble stream' }];

const W = { mode: null, flow: null, drawer: null, g: null, drag: null, widget: null, widgetFor: null, before: null, markDrag: null, hotMark: -1 };
function prefs(ed) { return { mode: 'pool', blobMotion: 'none', tubeR: 2, extra: 'whirl', ...(ed.prefs.water || {}) }; }
function savePref(ed, k, v) { ed.prefs.water = { ...prefs(ed), [k]: v }; ed.savePrefs(); }
const selWater = (ed) => { const s = ed.selectedParts(); return s.length === 1 && WATER_TYPES.has(kindOf(s[0])) ? s[0] : null; };
function place(ed, part, label, toastMsg) {
  const added = ed.addParts([part], label);
  if (added?.length) { ed.setSelection([added[0].id]); ed.sound?.('place'); if (toastMsg) ed.ui.toast(toastMsg, 'good', 2000); }
  return added?.[0] || null;
}
const defaults = (ed, type) => ed.defaultProps(ed.def(type));

// ------------------------------------------------------------------ makers
function makeLake(ed, poly2, surfaceY, depth, extra = {}) {
  const c = cleanPoly(poly2, { max: 256 }); if (!c) { ed.ui.toast('That outline is too thin', 'bad'); return null; }
  const { poly, offset } = centrePoly(c); const b = polyBounds(poly);
  const part = { type: pieceOf(ed, 'water_poly'), pos: [r3(offset[0]), r3(surfaceY - depth), r3(offset[1])], rot: 0, yaw: 0, scale: [1, r3(depth / 2), 1], props: { ...defaults(ed, pieceOf(ed, 'water_poly')), preset: 'custom', poly: poly.map(([x, z]) => [r3(x), r3(z)]), ...extra } };
  return place(ed, part, extra.fillSeed ? 'Fill with water' : 'Draw lake', `${extra.fillSeed ? 'Filled' : 'Lake'}: ${b.w.toFixed(1)} × ${b.d.toFixed(1)} m, ${depth.toFixed(1)} m deep`);
}
function makeBox(ed, poly2, y0, h) {
  const b = polyBounds(poly2);
  const part = { type: pieceOf(ed, 'water'), pos: [r3((b.minX + b.maxX) / 2), r3(y0), r3((b.minZ + b.maxZ) / 2)], rot: 0, yaw: 0, scale: [r3(b.w / 4), r3(h), r3(b.d / 4)], props: defaults(ed, pieceOf(ed, 'water')) };
  return place(ed, part, 'Water box', `Water ${b.w.toFixed(1)} × ${b.d.toFixed(1)} × ${h.toFixed(1)} m`);
}
function makeBlob(ed, c, R) {
  const m = blobMotion(prefs(ed).blobMotion); const props = defaults(ed, pieceOf(ed, 'water_blob')); if (m) props.$motion = m;
  return place(ed, { type: pieceOf(ed, 'water_blob'), pos: [r3(c[0]), r3(c[1] - R), r3(c[2])], rot: 0, yaw: 0, scale: [r3(R / 2), r3(R / 2), r3(R / 2)], props }, 'Water blob', m ? `Floating blob (${BLOB_MOTIONS.find((x) => x.id === prefs(ed).blobMotion).label.toLowerCase()})` : 'Floating water blob: give it motion in the panel or with the Motion tool');
}
function makeTube(ed, pts, closed) {
  const R = prefs(ed).tubeR; let minY = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { minY = Math.min(minY, p[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const pos = [r3((x0 + x1) / 2), r3(minY - R), r3((z0 + z1) / 2)];
  const loc = pts.map((p) => [r3(p[0] - pos[0]), r3(p[1] - pos[1]), r3(p[2] - pos[2])]);
  return place(ed, { type: pieceOf(ed, 'water_tube'), pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...defaults(ed, pieceOf(ed, 'water_tube')), preset: 'custom', pts: loc, closed: !!closed, radius: R } }, 'Water tube', 'Water tube: drag its points to reshape, add a flow in the panel');
}
function makeSea(ed, y) {
  const sea = ed.store.parts.find((p) => kindOf(p) === 'water_sea');
  if (sea) { ed.setSelection([sea.id]); ed.editSelected(() => ({ pos: [sea.pos[0], r3(y), sea.pos[2]] }), 'Move sea'); ed.ui.toast(`Sea level moved to ${y.toFixed(1)} m`, 'good', 1500); return sea; }
  return place(ed, { type: pieceOf(ed, 'water_sea'), pos: [r3(ed.cam.target.x), r3(y), r3(ed.cam.target.z)], rot: 0, yaw: 0, scale: [1, 1, 1], props: defaults(ed, pieceOf(ed, 'water_sea')) }, 'Sea', `Sea at ${y.toFixed(1)} m: everything below is underwater`);
}
function yawParts(deg) { deg = ((deg % 360) + 360) % 360; const rot = Math.round(deg / 90) % 4; let yaw = deg - Math.round(deg / 90) * 90; if (Math.abs(yaw) < 1e-6) yaw = 0; return { rot, yaw: r3(yaw) }; }

// ------------------------------------------------------------------ Fill: priority flood to the spill height
// seed [x,y,z] on the basin floor -> {poly (world [[x,z]]), level, bottom, spill, cell} | {error}
export function fillBasin(ed, seed, { level = null, maxCells = 24000, radius = 90 } = {}) {
  const ex = new Set(ed.store.parts.filter((p) => WATER_TYPES.has(kindOf(p)) || ed.def(p.type)?.category === 'water').map((p) => p.id));
  let objs = ed.surfacePickables(ex);
  ed.scene3d.partsGroup.updateMatrixWorld();
  objs = ed.scene3d.cullForColumn(objs, seed[0] - radius, seed[0] + radius, seed[2] - radius, seed[2] + radius, seed[1] + 60);
  const rc = new THREE.Raycaster(); rc.camera = ed.camera; const down = new THREE.Vector3(0, -1, 0); const o = new THREE.Vector3(); const nrm = new THREE.Vector3();
  const top = seed[1] + 40;
  const heightAt = (x, z) => {
    o.set(x, top, z); rc.set(o, down); rc.far = 600;
    for (const h of rc.intersectObjects(objs, true)) { if (h.face) { nrm.copy(h.face.normal).transformDirection(h.object.matrixWorld); if (nrm.y < 0.15) continue; } return h.point.y; }
    return null;
  };
  for (const cell of [0.5, 1, 2]) {
    const R = Math.min(radius, cell * 180); const H = new Map(); const key = (i, j) => i * 100003 + j;
    const hAt = (i, j) => { const k = key(i, j); if (H.has(k)) return H.get(k); const v = heightAt(seed[0] + i * cell, seed[2] + j * cell); H.set(k, v); return v; };
    const h0 = hAt(0, 0); if (h0 === null) return { error: 'There is no floor here for water to sit on' };
    // min-heap of [h, i, j]
    const heap = [[h0, 0, 0]]; const seen = new Set([key(0, 0)]); let lvl = -Infinity; let spill = null; let n = 0; let overflow = false;
    const push = (e) => { heap.push(e); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return t; };
    while (heap.length) {
      const [h, i, j] = pop(); if (h > lvl) lvl = h;
      if (level !== null && lvl >= level) break; // a set level: never look past cells at or above it
      if (h === -Infinity || Math.hypot(i, j) * cell > R) { spill = lvl; break; }
      if (++n > maxCells) { overflow = true; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj, k = key(ii, jj); if (seen.has(k)) continue; seen.add(k); const v = hAt(ii, jj); push([v === null ? -Infinity : v, ii, jj]); }
    }
    if (overflow) continue; // a big basin: try a coarser grid
    if (level === null && spill === null) spill = lvl;
    let L = level !== null ? level : spill - 0.25;
    if (level !== null && spill !== null && level > spill - 0.05) L = spill - 0.05;
    if (!(L > h0 + 0.05)) return { error: level !== null ? 'The water line must be above the floor' : 'Not a basin: the water would run off here. Click inside a pit, bowl, trench or valley', spill };
    // region: cells below L connected to the seed
    const region = new Set(); const q = [[0, 0]]; region.add(key(0, 0)); let bottom = h0; let x0 = 0, x1 = 0, z0 = 0, z1 = 0;
    while (q.length) {
      const [i, j] = q.pop();
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj, k = key(ii, jj); if (region.has(k)) continue; const v = hAt(ii, jj); if (v === null || v >= L || Math.hypot(ii, jj) * cell > R) continue; region.add(k); q.push([ii, jj]); bottom = Math.min(bottom, v); x0 = Math.min(x0, ii); x1 = Math.max(x1, ii); z0 = Math.min(z0, jj); z1 = Math.max(z1, jj); if (region.size > maxCells * 2) return { error: 'That basin is too big to fill in one go: try a smaller area or draw a Pool' }; }
    }
    const loop = traceRegion(region, key, x0, x1, z0, z1);
    if (!loop) return { error: 'Could not find the edge of that basin' };
    let poly = loop.map(([i, j]) => [seed[0] + (i - 0.5) * cell, seed[2] + (j - 0.5) * cell]);
    poly = simplifyDP(poly, cell * 0.45); let sm = roundCorners(roundCorners(poly, cell * 0.7), cell * 0.35);
    // push the edge half a cell outwards (under the banks / into the walls) so no dry strip or corner shows
    sm = cleanPoly(sm, { max: 256 }) || poly; sm = insetPoly(sm, (signedArea(sm) > 0 ? -1 : 1) * cell * 0.5);
    const c = cleanPoly(sm, { max: 256 }); const final = c && isSimple(c) ? c : cleanPoly(poly, { max: 256 });
    if (!final) return { error: 'Could not find the edge of that basin' };
    return { poly: final, level: L, bottom: bottom - 0.3, spill, cell, cells: region.size };
  }
  return { error: 'That basin is too big to fill in one go: try a smaller area or draw a Pool' };
}
// outer boundary of a set of grid cells, as a list of cell-corner points (cell (i,j) spans corners (i,j)..(i+1,j+1))
function traceRegion(region, key, x0, x1, z0, z1) {
  const inR = (i, j) => region.has(key(i, j)); const out = new Map(); // corner -> list of next corners
  const add = (a, b) => { const k = a[0] + ',' + a[1]; if (!out.has(k)) out.set(k, []); out.get(k).push(b); };
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    if (!inR(i, j)) continue;
    if (!inR(i, j - 1)) add([i, j], [i + 1, j]);
    if (!inR(i + 1, j)) add([i + 1, j], [i + 1, j + 1]);
    if (!inR(i, j + 1)) add([i + 1, j + 1], [i, j + 1]);
    if (!inR(i - 1, j)) add([i, j + 1], [i, j]);
  }
  const loops = []; const used = new Set();
  for (const [k0, list] of out) for (let e = 0; e < list.length; e++) {
    const id0 = k0 + '>' + list[e].join(','); if (used.has(id0)) continue;
    const loop = []; let cur = k0.split(',').map(Number); let nxt = list[e]; used.add(id0); let guard = 0;
    while (guard++ < 200000) {
      loop.push(cur); const pk = nxt.join(','); const cands = out.get(pk) || [];
      if (nxt[0] === loop[0][0] && nxt[1] === loop[0][1]) break;
      let pick = null; const dx = nxt[0] - cur[0], dz = nxt[1] - cur[1];
      if (cands.length === 1) pick = cands[0];
      else { // diagonal pinch: turn left first (keeps the region on the left)
        const left = [nxt[0] - dz, nxt[1] + dx]; pick = cands.find((c) => c[0] === left[0] && c[1] === left[1] && !used.has(pk + '>' + c.join(','))) || cands.find((c) => !used.has(pk + '>' + c.join(',')));
      }
      if (!pick) break; used.add(pk + '>' + pick.join(',')); cur = nxt; nxt = pick;
    }
    if (loop.length >= 4) loops.push(loop);
  }
  let best = null, ba = 0;
  for (const l of loops) { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } if (Math.abs(a) > ba) { ba = Math.abs(a); best = l; } }
  return best;
}
function simplifyDP(pts, eps) {
  if (pts.length < 8) return pts;
  const rec = (a, b, out) => { let md = 0, mi = -1; const [ax, az] = pts[a], [bx, bz] = pts[b]; const L = Math.hypot(bx - ax, bz - az) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (az - pts[i][1]) - (ax - pts[i][0]) * (bz - az)) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps && mi > 0) { rec(a, mi, out); rec(mi, b, out); } else out.push(pts[a]); };
  const half = Math.floor(pts.length / 2); const out = []; rec(0, half, out); rec(half, pts.length - 1, out); out.push(pts[pts.length - 1]);
  return out.length >= 3 ? out : pts;
}
function signedArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; }
// cut each corner by at most `cut` metres along both edges (keeps long straight banks straight, unlike plain Chaikin)
function roundCorners(p, cut) {
  const n = p.length; if (n < 3) return p; const o = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const ta = Math.min(cut, la * 0.3) / la, tc = Math.min(cut, lc * 0.3) / lc;
    o.push([b[0] + (a[0] - b[0]) * ta, b[1] + (a[1] - b[1]) * ta], [b[0] + (c[0] - b[0]) * tc, b[1] + (c[1] - b[1]) * tc]);
  }
  return o;
}
function chaikin(p, it) { let a = p; for (let k = 0; k < it; k++) { const o = []; for (let i = 0; i < a.length; i++) { const q = a[i], r = a[(i + 1) % a.length]; o.push([q[0] * 0.75 + r[0] * 0.25, q[1] * 0.75 + r[1] * 0.25], [q[0] * 0.25 + r[0] * 0.75, q[1] * 0.25 + r[1] * 0.75]); } a = o; } return a; }

function doFill(ed, seed, level = null, refit = null) {
  const t0 = performance.now(); const r = fillBasin(ed, seed, { level });
  if (r.error) { ed.ui.toast(r.error, 'info', 2400); return null; }
  const depth = r.level - r.bottom; const extra = { fillSeed: seed.map(r3) };
  if (refit) { // re-fit an existing filled lake at a new level (one undo step)
    const c = cleanPoly(r.poly, { max: 256 }); const { poly, offset } = centrePoly(c);
    const before = { id: refit.id, patch: xform(refit) };
    ed.store.patchParts([{ id: refit.id, patch: { pos: [r3(offset[0]), r3(r.bottom), r3(offset[1])], scale: [1, r3(depth / 2), 1], rot: 0, yaw: 0, props: { preset: 'custom', poly: poly.map(([x, z]) => [r3(x), r3(z)]), ...extra } } }]);
    ed.history.push(new PatchParts([before], [{ id: refit.id, patch: xform(ed.store.get(refit.id)) }], 'Water level'), false);
    if (level !== null && r.level < level - 0.01) ed.ui.toast('Any higher and it would spill over: stopped at the rim', 'info', 1800);
    return ed.store.get(refit.id);
  }
  const p = makeLake(ed, r.poly, r.level, depth, extra);
  if (p && performance.now() - t0 > 600) console.info('[water] fill took', Math.round(performance.now() - t0), 'ms for', r.cells, 'cells');
  return p;
}
// world surface height of a pool-style body (null for blobs / tubes)
function surfaceY(p) { if (kindOf(p) === 'water_sea') return p.pos[1]; const f = POOLISH[kindOf(p)]; return f ? p.pos[1] + f * (p.scale?.[1] || 1) : null; }
function footprint(ed, p) {
  if (kindOf(p) === 'water_sea') { const c = [ed.cam.target.x, ed.cam.target.z]; const r = 14; return [[c[0] - r, c[1] - r], [c[0] + r, c[1] - r], [c[0] + r, c[1] + r], [c[0] - r, c[1] + r]]; }
  if (kindOf(p) === 'water_poly' && p.props?.preset === 'custom' && Array.isArray(p.props.poly)) return p.props.poly.map(([x, z]) => { const w = toWorldPt(p, [x, 0, z]); return [w[0], w[2]]; });
  const sz = ed.scene3d.sizeOf(p); const a = partYawR(p), c = Math.cos(a), s = Math.sin(a); const hx = sz[0] / 2, hz = sz[2] / 2;
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => [p.pos[0] + x * c + z * s, p.pos[2] - x * s + z * c]);
}
function marksOf(p) { return Object.entries(parseMarks(p.props?.marks)).map(([name, v]) => ({ name, v })).sort((a, b) => a.v - b.v); }
const fmtMarks = (list) => list.map((m) => `${m.name}=${+m.v.toFixed(2)}`).join(', ');
function writeMarks(ed, p, list, label = 'Level marks') {
  const patch = { marks: fmtMarks(list) }; if (!p.props?.name && list.length) patch.name = uniqueName(ed, kindOf(p) === 'water_sea' ? 'Sea' : kindOf(p) === 'water_blob' ? 'Blob' : 'Pool');
  ed.editSelected((q) => ({ props: { ...q.props, ...patch } }), label);
}

// ------------------------------------------------------------------ overlay
function draw(ed) {
  const g = W.g; if (!g) return; ovClear(g); const C = ovColors(); const d = W.drag;
  if (d?.kind === 'blob') { const c = d.c, R = d.R; g.add(ovRing(c, R, C.water), ovLine(Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, c[2]]; }), C.water, { opacity: 0.7 }), ovLine([[d.base[0], d.base[1], d.base[2]], [c[0], c[1] - R, c[2]]], 0xffffff, { dashed: true, opacity: 0.6 })); const s = ovLabel(`⌀ ${(R * 2).toFixed(1)} m`, [c[0], c[1] + R + 0.8, c[2]]); ovLabelSize(ed, s, 20); g.add(s); }
  if (d?.kind === 'current' && d.b) { const a = d.a, b = d.b; const L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L > 0.3) { g.add(ovArrow([a[0], a[1] + 0.2, a[2]], [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L], L, C.water, { head: Math.min(0.4, 1.4 / L), thick: 0.02 })); const s = ovLabel(`${L.toFixed(1)} m`, [(a[0] + b[0]) / 2, a[1] + 1, (a[2] + b[2]) / 2]); ovLabelSize(ed, s, 18); g.add(s); } }
  if (d?.kind === 'fall') { const a = d.a, y1 = d.bottom; const r = d.right; const w = 1.5; const q = [[a[0] - r[0] * w, a[1], a[2] - r[2] * w], [a[0] + r[0] * w, a[1], a[2] + r[2] * w], [a[0] + r[0] * w, y1, a[2] + r[2] * w], [a[0] - r[0] * w, y1, a[2] - r[2] * w]]; g.add(ovLine(q, C.water, { closed: true })); const s = ovLabel(`${(a[1] - y1).toFixed(1)} m drop`, [a[0], (a[1] + y1) / 2, a[2]]); ovLabelSize(ed, s, 18); g.add(s); }
  if (d?.kind === 'fillLevel' || (W.mode === 'fill' && !d)) drawFillHandle(ed, g);
  if (W.hover && !d) { const m = W.mode; const p = W.hover; if (m === 'sea' || m === 'fill' || m === 'extra' || m === 'blob' || m === 'current' || m === 'fall') g.add(ovDot([p[0], p[1] + 0.05, p[2]], worldPx(ed, p, 5), C.water)); if (m === 'sea') { const s = ovLabel(`Sea at ${p[1].toFixed(1)} m`, [p[0], p[1] + 1, p[2]]); ovLabelSize(ed, s, 18); g.add(s); } }
  drawMarks(ed, g);
}
function filledLake(ed) { const p = selWater(ed); return p && kindOf(p) === 'water_poly' && Array.isArray(p.props?.fillSeed) ? p : null; }
function fillHandle(ed, p) { const fp = footprint(ed, p); const b = polyBounds(fp); return [(b.minX + b.maxX) / 2, surfaceY(p), (b.minZ + b.maxZ) / 2]; }
function drawFillHandle(ed, g) {
  const p = filledLake(ed); if (!p) return; const C = ovColors(); const d = W.drag;
  const base = fillHandle(ed, p); const y = d?.kind === 'fillLevel' ? d.level : base[1]; const L = worldPx(ed, base, 56);
  const fp = footprint(ed, p); g.add(ovLine(fp.map(([x, z]) => [x, y + 0.03, z]), d ? C.hot : C.water, { closed: true }));
  if (d) g.add(ovFill(fp, y + 0.02, C.water, 0.25));
  const hot = d?.kind === 'fillLevel' || nearestScreen(ed, [[base[0], y + L * 0.5, base[2]]], 24) >= 0;
  g.add(ovArrow([base[0], y + 0.05, base[2]], [0, 1, 0], L, hot ? 0xfff2a8 : C.water), ovArrow([base[0], y - 0.05, base[2]], [0, -1, 0], L * 0.7, hot ? 0xfff2a8 : C.water));
  const s = ovLabel(d ? `water line ${y.toFixed(2)} m` : 'drag: water line', [base[0], y + L * 1.3, base[2]]); ovLabelSize(ed, s, 18); g.add(s);
}
function markHandles(ed, p) { const sy = surfaceY(p); if (sy === null) return []; const fp = footprint(ed, p); const b = polyBounds(fp); return marksOf(p).map((m) => ({ ...m, y: sy + m.v, at: [b.maxX + worldPx(ed, [b.maxX, sy + m.v, b.maxZ], 26), sy + m.v, (b.minZ + b.maxZ) / 2] })); }
function drawMarks(ed, g) {
  const p = selWater(ed); if (!p || W.drag?.kind === 'fillLevel') return; const sy = surfaceY(p); if (sy === null) return;
  const fp = footprint(ed, p); const C = ovColors(); const md = W.markDrag;
  markHandles(ed, p).forEach((m, i) => {
    const y = md && md.i === i ? md.y : m.y; const hot = i === W.hotMark || (md && md.i === i);
    g.add(ovLine(fp.map(([x, z]) => [x, y, z]), hot ? C.hot : 0xbfe8ff, { closed: true, dashed: true, opacity: 0.85 }));
    const L = worldPx(ed, m.at, 34); g.add(ovArrow([m.at[0], y, m.at[2]], [0, 1, 0], L, hot ? 0xfff2a8 : 0x8fd8ff), ovArrow([m.at[0], y, m.at[2]], [0, -1, 0], L, hot ? 0xfff2a8 : 0x8fd8ff));
    const s = ovLabel(`${m.name} ${md && md.i === i ? (md.y - sy >= 0 ? '+' : '') + (md.y - sy).toFixed(2) : (m.v >= 0 ? '+' : '') + m.v} m`, [m.at[0], y + L * 1.2, m.at[2]], { bg: 'rgba(20,90,150,0.85)' }); ovLabelSize(ed, s, 18); g.add(s);
  });
}

// ------------------------------------------------------------------ per-mode gestures
function pointerPoint(ed, e, water = false) { const s = surfaceAt(ed, { water }); return s ? { ...s, point: snapPt(ed, s.point, e) } : null; }
function ensureMode(ed, id) {
  if (W.mode === id && (W.flow || W.drawer || !['pool', 'box', 'tube'].includes(id))) return;
  W.flow?.dispose(); W.flow = null; W.drawer?.dispose(); W.drawer = null; W.drag = null;
  W.mode = id;
  if (id === 'pool') W.flow = createOutlineFlow(ed, { color: ovColors().water, defaultH: 3, down: true, minH: 0.25, maxH: 400, label: (h) => `${h.toFixed(2).replace(/\.?0+$/, '')} m deep`, onCommit: (poly, y0, h) => makeLake(ed, poly, y0 + 0.03, h) });
  if (id === 'box') W.flow = createOutlineFlow(ed, { color: ovColors().water, defaultH: 2, minH: 0.25, maxH: 400, label: (h) => `${h.toFixed(2).replace(/\.?0+$/, '')} m deep water`, onCommit: (poly, y0, h) => { const b = polyBounds(poly); const rect = poly.length === 4 && poly.every(([x, z]) => (Math.abs(x - b.minX) < 1e-3 || Math.abs(x - b.maxX) < 1e-3) && (Math.abs(z - b.minZ) < 1e-3 || Math.abs(z - b.maxZ) < 1e-3)); if (rect) makeBox(ed, poly, y0, h); else makeLake(ed, poly, y0 + h, h); } });
  if (id === 'tube') W.drawer = pointDrawer(ed, { closed: false, allowClose: true, minPts: 2, color: ovColors().water, pointAt: (e) => { const s = surfaceAt(ed); return s ? snapPt(ed, [s.point[0], +(s.point[1] + prefs(ed).tubeR + 0.2).toFixed(3), s.point[2]], e) : null; } });
  ed.ui.refreshStatus(); W.panelDirty = true;
}
// tube editing through the shared path widget (selected custom water_tube)
function selTube(ed) { const p = selWater(ed); return p && kindOf(p) === 'water_tube' && p.props?.preset === 'custom' && Array.isArray(p.props.pts) ? p : null; }
function tubeWorld(p) { const r = +p.props.radius || 1.6; let minY = Infinity; for (const q of p.props.pts) minY = Math.min(minY, q[1]); return p.props.pts.map((q) => toWorldPt(p, [q[0], q[1] - minY + r, q[2]])); }
function syncTube(ed) {
  const p = W.mode === 'tube' && !W.drawer?.count ? selTube(ed) : null;
  if (!p) { if (W.widget) { W.widget.dispose(); W.widget = null; W.widgetFor = null; } return; }
  const key = JSON.stringify([p.id, p.pos, p.rot, p.yaw, p.scale, p.props.pts, p.props.closed, p.props.radius]);
  if (W.widget && (W.widgetFor === key || W.widget.dragging)) return;
  const pts = tubeWorld(p);
  if (W.widget) W.widget.set(pts, !!p.props.closed);
  else W.widget = pathWidgetFor(ed, { kind: 'path', pts, closed: !!p.props.closed, color: ovColors().water, minPts: 2, label: 'Water tube', onChange: (w, c) => writeTube(ed, w, c, false), onCommit: (w, c, label) => writeTube(ed, w, c, true, label) });
  W.widgetFor = key;
}
function writeTube(ed, wpts, closed, commit, label = 'Edit water tube') {
  const p = selTube(ed); if (!p) return; if (!W.before) W.before = { id: p.id, patch: xform(p) };
  const r = +p.props.radius || 1.6; const sy = p.scale?.[1] || 1; let minY = Infinity; for (const w of wpts) minY = Math.min(minY, w[1]);
  const pos = [p.pos[0], r3(minY - r * sy), p.pos[2]]; const tmp = { ...p, pos };
  const loc = wpts.map((w) => toLocalPt(tmp, w).map(r3));
  ed.store.patchParts([{ id: p.id, patch: { pos, props: { pts: loc, closed: !!closed } } }]);
  if (commit) { ed.history.push(new PatchParts([W.before], [{ id: p.id, patch: xform(ed.store.get(p.id)) }], label), false); W.before = null; }
}

export const waterTool = {
  id: 'water', label: 'Water', icon: 'water', key: 'U', color: '#1fa2f0', order: 61,
  tip: 'Water brush: lakes of any shape, fill a basin, floating blobs, tubes, seas, currents, waterfalls',
  hint(ed) {
    const k = (s) => `<kbd>${s}</kbd>`, S = '<span class="sep">•</span>'; const m = W.mode;
    if (W.flow?.busy()) return W.flow.hint();
    if (W.drawer?.count) return `Click more points ${S} ${k('Enter')} or double-click to finish ${S} click the first point for a ring ${S} ${k('Backspace')} undo point`;
    if (W.markDrag) return 'Drag the mark up or down';
    const base = {
      pool: 'Click points for the lake outline (or drag a rectangle)', fill: filledLake(ed) ? 'Drag the arrow to change the water line, or click inside another basin' : 'Click inside a pit, bowl, trench or valley to fill it',
      box: 'Drag a footprint, then drag the arrow up', blob: 'Click above the ground for a floating blob; drag outward for its size', tube: selTube(ed) ? 'Drag the points to reshape the tube, click empty ground to start a new one' : 'Click points through the air (raise the build layer with [ ] to go higher), Enter to finish',
      sea: 'Click at the height the sea surface should be', current: 'Drag an arrow inside water', fall: 'Press on a top edge and drag down', extra: 'Click to place a ' + (EXTRAS.find((x) => x.id === prefs(ed).extra)?.label.toLowerCase() || 'whirlpool'),
    }[m] || '';
    return `<b>${WATER_MODES.find((x) => x.id === m)?.label}</b>: ${base} ${S} ${k('1')}–${k('9')} mode`;
  },
  activate(ed) { W.g = ovGroup(ed, 'tb-water'); ensureMode(ed, prefs(ed).mode); },
  deactivate(ed) { W.flow?.dispose(); W.flow = null; W.drawer?.dispose(); W.drawer = null; W.widget?.dispose(); W.widget = null; W.widgetFor = null; ovDispose(W.g); W.g = null; W.drag = null; W.markDrag = null; W.mode = null; ed.canvas.style.cursor = ''; },
  onHover(ed) {
    syncTube(ed);
    const p = selWater(ed); W.hotMark = p ? nearestScreen(ed, markHandles(ed, p).map((m) => m.at), 16) : -1;
    if (W.hotMark >= 0) { ed.canvas.style.cursor = 'ns-resize'; draw(ed); return; }
    if (W.widget && W.widget.hover()) { draw(ed); return; }
    if (W.flow) W.flow.hover(); else if (W.drawer) W.drawer.hover(); else { const s = pointerPoint(ed, null, W.mode === 'current' || W.mode === 'extra'); W.hover = s?.point || null; ed.cursorWorld = W.hover?.map(r3) || null; }
    ed.canvas.style.cursor = 'crosshair'; draw(ed);
  },
  onPointerDown(e, ed) {
    const p = selWater(ed);
    if (p) { const i = nearestScreen(ed, markHandles(ed, p).map((m) => m.at), 16); if (i >= 0) { const m = markHandles(ed, p)[i]; W.markDrag = { i, name: m.name, y: m.y, y0: m.y, t0: rayAxisT(ed.raycaster.ray, m.at, [0, 1, 0]), at: m.at, sy: surfaceY(p) }; return; } }
    const lake = W.mode === 'fill' && filledLake(ed);
    if (lake) { const base = fillHandle(ed, lake); const L = worldPx(ed, base, 56); if (nearestScreen(ed, [[base[0], base[1] + L * 0.5, base[2]], [base[0], base[1] - L * 0.35, base[2]]], 26) >= 0) { W.drag = { kind: 'fillLevel', level: base[1], l0: base[1], t0: rayAxisT(ed.raycaster.ray, base, [0, 1, 0]), base, id: lake.id }; draw(ed); return; } }
    syncTube(ed); if (W.widget && W.widget.down(e)) { W.inW = true; return; }
    if (W.flow) { W.flow.down(e); return; }
    if (W.drawer) return; // tube points are added on release
    const s = pointerPoint(ed, e, W.mode === 'current' || W.mode === 'extra'); if (!s) return;
    switch (W.mode) {
      case 'blob': { const R = 3; W.drag = { kind: 'blob', base: s.point, c: [s.point[0], Math.max(s.point[1], ed.layerY) + 1 + R, s.point[2]], R, x: ed.mouse.x, y: ed.mouse.y }; break; }
      case 'current': W.drag = { kind: 'current', a: s.point, b: null, inWater: ed.def(ed.store.get(s.id)?.type)?.category === 'water' }; break;
      case 'fall': { const cam = ed.camera.position; let rx = cam.x - s.point[0], rz = cam.z - s.point[2]; const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l; const auto = groundBelow(ed, s.point[0] + rx * 0.8, s.point[2] + rz * 0.8, s.point[1] - 0.2); W.drag = { kind: 'fall', a: s.point, toward: [rx, 0, rz], right: [rz, 0, -rx], bottom: auto ?? s.point[1] - 4, auto: auto ?? s.point[1] - 4, t0: rayAxisT(ed.raycaster.ray, s.point, [0, 1, 0]), moved: false }; break; }
      default: W.drag = { kind: 'click', s };
    }
    draw(ed);
  },
  onPointerMove(e, ed) {
    if (W.markDrag) { const md = W.markDrag; let y = md.y0 + rayAxisT(ed.raycaster.ray, md.at, [0, 1, 0]) - md.t0; if (ed.snap && !e.shiftKey) y = md.sy + Math.round((y - md.sy) * 4) / 4; md.y = y; draw(ed); return; }
    if (W.inW) { W.widget?.move(e); return; }
    if (W.flow) { W.flow.move(e); return; }
    const d = W.drag; if (!d) return;
    if (d.kind === 'blob') { const px = Math.hypot(ed.mouse.x - d.x, ed.mouse.y - d.y); if (px > 6) { let R = Math.max(0.5, px * worldPx(ed, d.c, 1)); if (ed.snap && !e.shiftKey) R = Math.max(0.5, Math.round(R * 2) / 2); d.R = R; d.c = [d.c[0], Math.max(d.base[1], ed.layerY) + 1 + R, d.c[2]]; } }
    if (d.kind === 'current') { const p = ed.planeHit(d.a[1]); if (p) d.b = snapPt(ed, [p.x, d.a[1], p.z], e); }
    if (d.kind === 'fall') { const t = rayAxisT(ed.raycaster.ray, d.a, [0, 1, 0]); if (Math.abs(t - d.t0) > 0.3 || d.moved) { d.moved = true; let y = d.a[1] + (t - d.t0); if (ed.snap && !e.shiftKey) y = Math.round(y * 4) / 4; d.bottom = Math.min(d.a[1] - 0.5, y); } }
    if (d.kind === 'fillLevel') { let y = d.l0 + rayAxisT(ed.raycaster.ray, d.base, [0, 1, 0]) - d.t0; if (ed.snap && !e.shiftKey) y = Math.round(y * 4) / 4; d.level = y; }
    draw(ed);
  },
  onPointerUp(e, ed) {
    if (W.markDrag) { const md = W.markDrag; W.markDrag = null; const p = selWater(ed); if (p) { const list = marksOf(p).map((m) => (m.name === md.name ? { ...m, v: +(md.y - md.sy).toFixed(2) } : m)); writeMarks(ed, p, list, 'Move level mark'); } draw(ed); return; }
    if (W.inW) { W.inW = false; W.widget?.up(e); return; }
    if (W.flow) { W.flow.up(e); return; }
    if (W.drawer) {
      if (selTube(ed) && !W.drawer.count) ed.clearSelection();
      const r = W.drawer.click(e); if (r === 'finished' || r === 'closed') { const pts = W.drawer.pts.map((p) => [...p]); W.drawer.reset(); makeTube(ed, pts, r === 'closed'); }
      ed.ui.refreshStatus(); return;
    }
    const d = W.drag; W.drag = null; if (!d) return;
    if (d.kind === 'blob') makeBlob(ed, d.c, d.R);
    else if (d.kind === 'current') { const a = d.a, b = d.b || [a[0], a[1], a[2] + 8]; const L = Math.max(2, Math.hypot(b[0] - a[0], b[2] - a[2])); const deg = (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI; const wdt = Math.max(2, L / 3); const y = d.inWater ? a[1] - 3 : a[1]; place(ed, { type: 'current', pos: [r3((a[0] + b[0]) / 2), r3(y), r3((a[2] + b[2]) / 2)], ...yawParts(deg), scale: [r3(wdt / 4), 1, r3(L / 8)], props: defaults(ed, 'current') }, 'Current', `Current ${L.toFixed(1)} m long pushing at 4 m/s`); }
    else if (d.kind === 'fall') { const a = d.a; const bottom = d.moved ? d.bottom : d.auto; const hgt = Math.max(1, a[1] - bottom); const deg = (Math.atan2(d.toward[0], d.toward[2]) * 180) / Math.PI; place(ed, { type: 'waterfall', pos: [r3(a[0] + d.toward[0] * 0.35), r3(a[1] - hgt), r3(a[2] + d.toward[2] * 0.35)], ...yawParts(deg), scale: [1.5, r3(hgt / 4), 1], props: defaults(ed, 'waterfall') }, 'Waterfall', `Waterfall dropping ${hgt.toFixed(1)} m`); }
    else if (d.kind === 'fillLevel') { const lake = ed.store.get(d.id); if (lake && Math.abs(d.level - d.l0) > 0.02) doFill(ed, lake.props.fillSeed, d.level, lake); }
    else if (d.kind === 'click') {
      const s = d.s; const pt = s.point;
      if (W.mode === 'fill') doFill(ed, pt);
      else if (W.mode === 'sea') makeSea(ed, pt[1]);
      else if (W.mode === 'extra') { const type = prefs(ed).extra; const inW = ed.def(ed.store.get(s.id)?.type)?.category === 'water'; const h = type === 'whirl' ? 3 : 0; place(ed, { type, pos: [r3(pt[0]), r3(inW ? pt[1] - h : pt[1]), r3(pt[2])], rot: 0, yaw: 0, scale: [1, 1, 1], props: defaults(ed, type) }, EXTRAS.find((x) => x.id === type)?.label || 'Water extra'); }
    }
    draw(ed);
  },
  onKey(e, ed) {
    const c = e.code;
    if (W.flow && W.flow.key(e)) return true;
    if (W.drawer?.count) {
      if (c === 'Enter' || c === 'NumpadEnter') { if (W.drawer.canFinish()) { const pts = W.drawer.pts.map((p) => [...p]); W.drawer.reset(); makeTube(ed, pts, false); } else ed.ui.toast('Click at least 2 points', 'info', 1200); return true; }
      if (c === 'Backspace' || c === 'Delete') { W.drawer.undo(); return true; }
      if (c === 'Escape') { W.drawer.reset(); return true; }
    }
    if (c === 'Escape' && (W.drag || W.markDrag)) { W.drag = null; W.markDrag = null; draw(ed); return true; }
    const dg = /^Digit([1-9])$/.exec(c); if (dg && !e.repeat) { const m = WATER_MODES[+dg[1] - 1]; savePref(ed, 'mode', m.id); ensureMode(ed, m.id); ed.ui.toast?.(m.label, '', 700); draw(ed); return true; }
    if (W.widget && W.widget.key(e)) return true;
    return false;
  },
  update(dt, ed) { if (W.mode && !W.widget?.dragging) syncTube(ed); W.widget?.tick?.(); },
  // ---------------- panel
  get panelDirty() { const d = W.panelDirty; W.panelDirty = false; return d; },
  panel(ed, rerender) {
    const pr = prefs(ed); const kids = [];
    kids.push(uiSec('Water brush', uiCards(WATER_MODES, W.mode || pr.mode, (id) => { savePref(ed, 'mode', id); ensureMode(ed, id); rerender(); }, 'tbt-wmodes')));
    if ((W.mode || pr.mode) === 'blob') kids.push(uiSec('New blobs', uiChips(BLOB_MOTIONS, pr.blobMotion, (id) => { savePref(ed, 'blobMotion', id); rerender(); }, { label: 'Motion' })));
    if ((W.mode || pr.mode) === 'tube') kids.push(uiSec('New tubes', uiSlider('Thickness', pr.tubeR, { soft: [0.5, 6], hard: [0.3, 20], step: 0.1, unit: 'm', tip: 'Radius of new water tubes', onCommit: (v) => { savePref(ed, 'tubeR', v); } })));
    if ((W.mode || pr.mode) === 'extra') kids.push(uiSec('Place', uiChips(EXTRAS, pr.extra, (id) => { savePref(ed, 'extra', id); rerender(); })));
    const p = selWater(ed);
    if (p) {
      const props = p.props || {}; const edit = (patch, label) => ed.editSelected((q) => ({ props: { ...q.props, ...patch } }), label);
      const d = ed.def(p.type); const rows = [];
      if (kindOf(p) === 'water_blob') rows.push(uiChips(BLOB_MOTIONS, motionKindOf(props.$motion), (id) => { const m = blobMotion(id); ed.editSelected((q) => { const np = { ...q.props }; if (m) np.$motion = m; else np.$motion = undefined; return { props: np }; }, m ? 'Blob motion' : 'Stop blob'); rerender(); }, { label: 'Moves' }));
      if (kindOf(p) === 'water_tube') rows.push(uiSlider('Flow along', +props.flowAlong || 0, { soft: [-12, 12], hard: [-20, 20], step: 0.5, unit: 'm/s', tip: 'Carries swimmers along the tube (W6: a water slide)', onCommit: (v) => edit({ flowAlong: v }, 'Tube flow') }), uiSlider('Thickness', +props.radius || 1.6, { soft: [0.4, 8], hard: [0.3, 20], step: 0.1, unit: 'm', onCommit: (v) => edit({ radius: v }, 'Tube thickness') }));
      rows.push(uiChips([{ id: 'auto', label: 'Auto' }, { id: 'pool', label: 'Pool', tip: 'Surface swimming with gravity' }, { id: 'free', label: 'Free', tip: 'Swim any way, no gravity (blob style)' }], props.swim ?? 'auto', (id) => edit({ swim: id }, 'Swim style'), { label: 'Swim' }));
      const marks = marksOf(p); const named = props.name || '';
      const nameIn = document.createElement('input'); nameIn.className = 'tb-text tbt-name'; nameIn.value = named; nameIn.placeholder = 'e.g. Moat';
      nameIn.addEventListener('change', () => edit({ name: nameIn.value.trim().slice(0, 40) }, 'Name water'));
      const markRows = marks.map((m) => {
        const row = document.createElement('div'); row.className = 'tbt-mark';
        const nm = document.createElement('input'); nm.className = 'tb-text'; nm.value = m.name; nm.addEventListener('change', () => { const v = nm.value.trim().toLowerCase().replace(/[=,;:]/g, '') || m.name; writeMarks(ed, p, marks.map((x) => (x === m ? { ...x, name: v } : x)), 'Rename mark'); });
        const vv = document.createElement('input'); vv.className = 'tb-num'; vv.type = 'number'; vv.step = '0.25'; vv.value = String(m.v); vv.addEventListener('change', () => { const v = +vv.value; if (Number.isFinite(v)) writeMarks(ed, p, marks.map((x) => (x === m ? { ...x, v } : x)), 'Level mark'); });
        const x = document.createElement('button'); x.className = 'tb-mini'; x.textContent = '×'; x.dataset.tip = 'Remove this mark'; x.onclick = () => writeMarks(ed, p, marks.filter((q) => q !== m), 'Remove mark');
        row.append(nm, vv, document.createTextNode('m'), x); return row;
      });
      const addMark = uiButton('Add mark', () => { const names = ['high', 'low', 'flood', 'mid', 'top', 'drain']; const used = new Set(marks.map((m) => m.name)); const n = names.find((x) => !used.has(x)) || 'mark' + (marks.length + 1); const v = n === 'low' || n === 'drain' ? -2 : n === 'mid' ? 1 : 2 + marks.filter((m) => m.v > 0).length; writeMarks(ed, p, [...marks, { name: n, v }], 'Add level mark'); }, { iconName: 'plus', tip: 'A named height rules can send the water to (waterLevel)' });
      const nameRow = document.createElement('div'); nameRow.className = 'tb-row'; const lb = document.createElement('label'); lb.textContent = 'Name'; lb.dataset.tip = 'Name'; lb.dataset.sub = 'Rules raise or drain water by this name'; const ctl = document.createElement('div'); ctl.className = 'tb-ctl'; ctl.append(nameIn); nameRow.append(lb, ctl);
      kids.push(uiSec(d?.label || 'Water', ...rows));
      if (surfaceY(p) !== null || kindOf(p) === 'water_blob' || kindOf(p) === 'water_tube') kids.push(uiSec('Level marks', nameRow, ...markRows, addMark, markRows.length ? hint('Rules: "set water ' + (named || 'this') + ' to ' + marks[marks.length - 1].name + '". Drag the blue arrows in the view to move a mark.') : hint('Marks are named heights (metres from where it was placed) that rules can send the water to.')));
    }
    kids.push(uiTip({
      pool: 'Click the outline of a lake, press <kbd>Enter</kbd>, drag the arrow down for depth. Drag for a rectangle.', fill: 'Dig a pit with Sculpt or build walls around a floor, then click inside: the water fills to just below the lowest rim.',
      box: 'Drag a footprint, then drag the arrow up. Any size: there is no cap.', blob: 'Blobs float where you click. Pick a motion first to make them drift, or use the Motion tool (<kbd>M</kbd>) for any route.',
      tube: 'Raise the slice (<kbd>]</kbd>) to click points high in the air. <kbd>Shift</kbd>-drag a point afterwards to lift it.', sea: 'One sea per level: clicking again moves it. Turn on the air meter in Level settings for a full underwater level.',
      current: 'Start the drag inside the water: the current fills the depth below the surface.', fall: 'Press on the top edge of a cliff and drag down to where it lands (or just click: it finds the ground).', extra: 'Whirlpools go at the surface, bubble streams on the floor.',
    }[W.mode || pr.mode] || ''));
    return kids;
  },
};
function hint(text) { const p = document.createElement('p'); p.className = 'tb-row-note'; p.textContent = text; return p; }
function motionKindOf(m) { if (!m) return 'none'; if (m.kind === 'bob') return 'bob'; if (m.kind === 'orbit') return 'orbit'; if (m.kind === 'line') { const e = m.pts?.[1]; if (e && Math.abs(e[1]) > Math.abs(e[0])) return 'rise'; return 'drift'; } return 'none'; }
void ovFill; void insetPoly; void chaikin;
