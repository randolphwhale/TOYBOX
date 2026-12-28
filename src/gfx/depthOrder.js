// fx_overlap: engine-wide depth ordering for parts that overlap (any part types, any scale, play and editor).
//
// The problem: a maker can drop two parts on top of each other (a duplicate, a grass block on a block, a curve over a straight,
// a slab half inside another). Their faces are coplanar, so the depth test has no winner: the two surfaces trade pixels frame
// to frame (z-fight shimmer), worst at a distance and at grazing angles. A per-part random tie-break (the old V2-11 position
// hash) only helps when the hashes differ (7 of 8 pairs), never for two parts at the same spot, and a constant clip-space nudge
// ignores the depth slope, so grazing views still shimmer.
//
// The fix: overlapping parts get a deterministic DEPTH SINK, chosen from the actual overlaps, applied as a per-draw GL polygon
// offset (window-space: factor x depth slope + units x depth ulp, so it is stable at every distance, scale and view angle).
//   - Parts whose world boxes do not overlap another part's box keep sink 0 (no change at all: the common case).
//   - In a cluster of overlapping parts, the part with the HIGHER top (then: the one placed LATER) keeps the lower sink and wins,
//     every other part is pushed back by whole slots (1 slot = polygon offset factor +1, units +4, the same step as one layered()
//     decal). A part's own decal / trim layers (negative polygon offset on its materials) count, so a lower part's lane markings
//     never poke through the asphalt of the part above it.
//   - Strictly higher parts are always in front of lower overlapping ones (no inversion), equal tops get distinct slots.
// Surfaces are only ever pushed BACK: anything drawn on top of a sunk surface (hero, blob shadows, decals, rings, editor
// overlays) stays on top. Shadow-map passes are untouched.
//
// API
//   installDepthOrder(renderer)          once per renderer (App): per-draw polygon offset from the drawn object's sink
//   assignDepthOrder(items, opts)        items: [{ obj: Object3D, box?: Box3 (world), order: number, key? }]
//                                         -> Map(obj -> sink). Writes obj.userData.tbSink (0 removes it). opts.pad: the boxes are
//                                         padded by this much (editor pick boxes: 0.02) and are shrunk back.
//   orderWorldDepth(world)               play mode: every level part entity of a World (idempotent; staticBatch calls it before
//                                         merging so merged batches carry their parts' sinks)
//   sinkOf(object)                       effective sink of any object (own userData.tbSink or the nearest ancestor's)
//   SINK = { factor, units, max, cap, road }   the slot size, the most slots, and the farthest an offset may reach in depth (road: for a piece of kart road)
import * as THREE from 'three';

export const SINK = { factor: 1, units: 4, max: 12, cap: 4e-3, road: 4e-5 };
let GEN = 1;

// ------------------------------------------------------------------ per-draw offset
let cur = null;
export function installDepthOrder(renderer) {
  if (!renderer || renderer.__tbDepthOrder) return;
  renderer.__tbDepthOrder = true;
  // Seen almost edge-on, a face has an endless slope, so factor x slope sent single pixels of a far road through a near wall, and
  // left holes in the ground with the sky behind: cap it. Older levels lean on a big offset (grass a little above a kerb, a shadow on a
  // sunk floor), so the cap is wide, except for a piece of kart road: roads only ever meet in one plane, and pushed back further, the
  // end of the next piece showed as a line across the road (about 2 cm at 7 m).
  const gl = renderer.getContext?.(), cap = gl?.getExtension?.('EXT_polygon_offset_clamp');
  let far = SINK.cap, was = SINK.cap;
  if (cap) gl.polygonOffset = (factor, units) => { was = far; cap.polygonOffsetClampEXT(factor, units, factor < 0 || units < 0 ? -far : far); };
  const st = renderer.state, setMat = st.setMaterial, rbd = renderer.renderBufferDirect;
  // the drawn object is only known inside renderBufferDirect (main pass and shadow pass both go through it)
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    cur = object;
    try { return rbd.apply(this, arguments); } finally { cur = null; }
  };
  st.setMaterial = function (material, frontFaceCW) {
    setMat.call(this, material, frontFaceCW);
    const o = cur; if (!o || !material || material.isMeshDepthMaterial || material.isMeshDistanceMaterial || material.depthTest === false) return;
    const s = sinkOf(o); if (!s) return;
    const po = material.polygonOffset, factor = (po ? material.polygonOffsetFactor : 0) + s * SINK.factor, units = (po ? material.polygonOffsetUnits : 0) + s * SINK.units;
    far = o.__tbRoad ? SINK.road : SINK.cap;
    st.setPolygonOffset(true, factor, units);
    if (cap && far !== was) gl.polygonOffset(factor, units); // three only passes on a changed factor, not a changed cap
    far = SINK.cap;
  };
}

// of a piece of kart road? (call sinkOf first)
export const roadOf = (o) => !!o.__tbRoad;
const isRoad = (part) => !!part?.type?.startsWith?.('kt_');

// effective sink: own value or the nearest ancestor's, cached per object per assignment generation
export function sinkOf(o) {
  if (o.__tbG === GEN) return o.__tbS;
  let s = 0, road = false;
  for (let n = o; n; n = n.parent) { const v = n.userData?.tbSink; if (v !== undefined) { s = v; road = !!n.userData.tbRoad; break; } }
  o.__tbG = GEN; o.__tbS = s; o.__tbRoad = road;
  return s;
}

// ------------------------------------------------------------------ assignment
// decal / trim layers a part draws above its own surfaces (negative polygon offsets), in slots
function layersOf(obj) {
  let L = 0;
  obj.traverse((m) => {
    if (!m.isMesh && !m.isLine) return;
    const ms = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of ms) {
      if (!mt?.polygonOffset) continue;
      const n = Math.max(-(mt.polygonOffsetFactor || 0) / SINK.factor, -(mt.polygonOffsetUnits || 0) / SINK.units);
      if (n > 0) L = Math.max(L, Math.min(4, Math.ceil(n - 1e-6)));
    }
  });
  return L;
}
// world box of the VISIBLE meshes of obj (invisible helpers, sensors and hidden pieces do not count as surfaces)
const _bb = new THREE.Box3();
export function visibleBox(obj, out = new THREE.Box3()) {
  out.makeEmpty();
  const walk = (o) => {
    if (!o.visible) return;
    if ((o.isMesh || o.isInstancedMesh) && o.geometry) {
      const g = o.geometry; if (!g.boundingBox) { try { g.computeBoundingBox(); } catch (e) {} }
      if (o.isInstancedMesh) { try { o.computeBoundingBox?.(); if (o.boundingBox) out.union(_bb.copy(o.boundingBox).applyMatrix4(o.matrixWorld)); } catch (e) {} }
      else if (g.boundingBox && !g.boundingBox.isEmpty()) out.union(_bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld));
    }
    for (const c of o.children) walk(c);
  };
  walk(obj);
  return out;
}
const EPS = 1e-3;
// boxes overlap with area (strictly in x and z) and in height (strictly, or touching when either is a thin sheet)
function overlaps(a, b) {
  if (Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x) <= EPS) return false;
  if (Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z) <= EPS) return false;
  const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  if (oy > EPS) return true;
  return oy >= -EPS && Math.min(a.max.y - a.min.y, b.max.y - b.min.y) <= 2 * EPS;
}
export function assignDepthOrder(items, opts = {}) {
  const pad = opts.pad || 0;
  const recs = [];
  for (const it of items) {
    const o = it.obj; if (!o) continue;
    if (it.road) o.userData.tbRoad = true;
    let b = it.box ? it.box.clone() : null;
    if (!b) { o.updateMatrixWorld?.(true); b = visibleBox(o); }
    if (b.isEmpty() || !Number.isFinite(b.min.x + b.max.x + b.min.y + b.max.y + b.min.z + b.max.z)) { recs.push({ o, b: null, order: it.order ?? 0 }); continue; }
    if (pad) b.expandByScalar(-pad);
    recs.push({ o, b, order: it.order ?? 0, top: b.max.y, L: -1, s: 0 });
  }
  // priority: higher top first, then the part placed later
  const live = recs.filter((r) => r.b);
  live.sort((a, b) => (b.top - a.top) || (b.order - a.order));
  // broad phase: uniform grid over x/z sized from the median box
  const sizes = live.map((r) => Math.max(r.b.max.x - r.b.min.x, r.b.max.z - r.b.min.z)).sort((a, b) => a - b);
  const cell = Math.max(1, sizes[Math.floor(sizes.length / 2)] || 4);
  const grid = new Map(), huge = [], key = (i, j) => i * 73856093 ^ j * 19349663;
  const tol = 1e-4;
  for (const r of live) {
    const i0 = Math.floor(r.b.min.x / cell), i1 = Math.floor(r.b.max.x / cell), j0 = Math.floor(r.b.min.z / cell), j1 = Math.floor(r.b.max.z / cell);
    const big = (i1 - i0 + 1) * (j1 - j0 + 1) > 4096;
    // overlapping parts assigned before this one (all of them have a higher or equal priority)
    const seen = new Set(), nb = [];
    const visit = (arr) => { if (!arr) return; for (const q of arr) { if (seen.has(q)) continue; seen.add(q); if (overlaps(r.b, q.b)) nb.push(q); } };
    if (big) { for (const q of live) { if (q === r) break; if (overlaps(r.b, q.b)) nb.push(q); } }
    else { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) visit(grid.get(key(i, j))); visit(huge); }
    if (nb.length) {
      r.L = layersOf(r.o);
      for (const q of nb) if (q.L < 0) q.L = layersOf(q.o);
      // slots [s - L, s] must not meet any neighbour's [s' - L', s']; a strictly higher neighbour must be entirely in front
      let lo = r.L;
      for (const q of nb) if (q.top > r.top + tol) lo = Math.max(lo, q.s + 1 + r.L);
      let s = lo;
      for (; s <= SINK.max; s++) {
        let ok = true;
        for (const q of nb) { if (s - r.L <= q.s && q.s - q.L <= s) { ok = false; break; } }
        if (ok) break;
      }
      r.s = Math.min(s, SINK.max);
    }
    if (!big) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(r); }
    else huge.push(r); // level-wide grounds: every later part checks them directly
  }
  const out = new Map();
  let changed = false;
  for (const r of recs) {
    const s = r.s || 0, prev = r.o.userData.tbSink;
    if (s) { if (prev !== s) { r.o.userData.tbSink = s; changed = true; } } else if (prev !== undefined) { delete r.o.userData.tbSink; changed = true; }
    out.set(r.o, s);
  }
  if (changed) GEN++;
  return out;
}

// play mode: all level-part entities of a World, in level order
export function orderWorldDepth(world) {
  if (!world || world.__tbDepth) return world?.__tbDepth || null;
  const items = []; let i = 0;
  const order = new Map((world.level?.parts || []).map((p, k) => [p.id, k]));
  for (const e of world.entities || []) {
    if (!e?.part || !e.object3D || e === world.player) continue;
    items.push({ obj: e.object3D, order: order.get(e.part.id) ?? i, road: isRoad(e.part) });
    i++;
  }
  try { world.root?.updateMatrixWorld?.(true); } catch (e) {}
  const m = assignDepthOrder(items);
  world.__tbDepth = m;
  return m;
}
