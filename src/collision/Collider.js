// Stream A (v3: Collision stream V1-04). Runtime collider handle: a ColliderDesc (local space) placed in the world from its
// owner's pos/yaw/scale. Every shape is a Y-rotated "prism": a 2D footprint (rectangle, circle, polygon, ellipse or stadium),
// a base y0 and height h, with a top and bottom height over the footprint (flat, a function, or analytic for sphere/capsule).
// That keeps one code path for the character mover; truly 3D shapes (sphere, capsule) also get an exact signed distance.
//
// Shapes (desc.shape):
//   'box'      half:[hx,hz], h                              flat top/bottom (scale x/z/y stretch)
//   'cyl'      radius, h            (alias 'cylinder')      radius x max(sx,sz)
//   'surface'  half, h, top(u,v), bottom?(u,v)              height-field top (u across x, v across z, both in [-1,1]; fraction of h)
//   'poly'     poly:[[x,z],...], h                          extruded polygon (any winding, concave ok, flat top), SOLID by default
//   'sphere'   radius | radii:[rx,ry,rz]                    ellipsoid sitting on the base (centre y0 + ry); scale stretches it
//   'capsule'  radius, length (tip to tip), axis:'y'|'x'|'z' vertical pill or a horizontal tube along local x / z
// Public fields: desc, owner, enabled, flags (a copy of desc.flags, safe to mutate at runtime), vel (Vector3, linear velocity of
// the owner pivot this substep), angVel (rad/s about Y around pivot), pivot, shape, curvedTop / curvedBot (top/bottom not flat),
// worldTop(x,z), worldBottom(x,z), normalAt(x,z,out), contains(x,z), containsPoint(x,y,z), sdf(x,y,z), outwardNormal(x,y,z,out),
// velocityAt(x,z,out), conveyorWorld ([vx,vz] or null), mask (MASK bits), solid (bool), minX..maxY (world AABB).
import * as THREE from 'three';
import { MASK } from '../core/constants.js';

let _ids = 1;
// How high the solid of a height field reaches, and how low, in each of 32 x 32 cells: enough to tell that a point is well clear of it
// without asking for the exact height there, which is slow for some pieces. Shared by every collider made from the same shape.
const GRID = 32, grids = new WeakMap();
function reachOf(desc, u, v) {
  let g = grids.get(desc); if (!g) grids.set(desc, g = new Float64Array(GRID * GRID * 2).fill(NaN));
  const i = Math.min(GRID - 1, Math.max(0, Math.floor((u + 1) / 2 * GRID))), j = Math.min(GRID - 1, Math.max(0, Math.floor((v + 1) / 2 * GRID))), k = (i * GRID + j) * 2;
  if (g[k] !== g[k]) {
    let hi = -Infinity, lo = Infinity, top0 = Infinity, bot1 = -Infinity;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const p = (i + a / 3) / GRID * 2 - 1, q = (j + b / 3) / GRID * 2 - 1; let t = 1, l = 0;
      try { if (desc.top) t = clamp01(fin(desc.top(p, q), 1)); if (desc.bottom) l = clamp01(fin(desc.bottom(p, q), 0)); } catch (e) { t = 1; l = 0; }
      if (t > hi) hi = t; if (t < top0) top0 = t; if (l < lo) lo = l; if (l > bot1) bot1 = l;
    }
    g[k] = hi + (hi - top0) * 0.5 + 0.005; g[k + 1] = lo - (bot1 - lo) * 0.5 - 0.005; // with room for what lies between the points looked at
  }
  _reach[0] = g[k]; _reach[1] = g[k + 1]; return _reach;
}
const _reach = [0, 0];
const _along = []; // (the stretches found by _alongCol)
const LAYER_SPAN = 4, LAYER_STEP = 0.2; // metres above and below him that a hollow on its side is looked at, see setLayer
const ZERO3 = [0, 0, 0];
const clamp1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const SHAPES = { box: 'box', cyl: 'cyl', cylinder: 'cyl', surface: 'surface', poly: 'poly', sphere: 'sphere', capsule: 'capsule' };

// clean a polygon: numbers only, drop repeated / closing points and collinear spikes; null if degenerate
export function cleanPoly(poly) {
  if (!Array.isArray(poly)) return null;
  const pts = [];
  for (const p of poly) {
    const x = Array.isArray(p) ? +p[0] : +p?.x, z = Array.isArray(p) ? +p[1] : +(p?.z ?? p?.y);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const q = pts[pts.length - 1];
    if (q && Math.abs(q[0] - x) < 1e-6 && Math.abs(q[1] - z) < 1e-6) continue;
    pts.push([x, z]);
  }
  while (pts.length > 1 && Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 1e-6 && Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-6) pts.pop();
  // drop exactly collinear middle points (keeps edge count low; spikes that fold back are kept, they are legal even-odd)
  for (let i = 0; pts.length > 3 && i < pts.length; ) {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const dot = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
    if (Math.abs(cr) < 1e-9 && dot > 0) pts.splice(i, 1); else i++;
  }
  if (pts.length < 3) return null;
  let a2 = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a2 += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  if (Math.abs(a2) < 1e-6) return null;
  return pts;
}

export class Collider {
  constructor(desc, owner = null) {
    this.id = _ids++;
    this.desc = desc || {};
    this.owner = owner;
    // Keep the live shape for reveal sampling. Motion and visibility events
    // must never re-enable collision on a false placement.
    if(owner?.part?.props?.$look?.passage)Object.defineProperty(this,'enabled',{get:()=>false,set:()=>{},configurable:true});
    else this.enabled = true;
    this.removed = false;
    this.flags = { solid: true, ...(this.desc.flags || {}) };
    this.shape = SHAPES[this.desc.shape] || 'box';
    this.topFn = typeof this.desc.top === 'function' ? this.desc.top : null;
    this.bottomFn = typeof this.desc.bottom === 'function' ? this.desc.bottom : null;
    if (this.shape === 'poly') {
      this._poly = cleanPoly(this.desc.poly);
      if (!this._poly) { // degenerate polygon: fall back to a box over its bounds (never throws, never vanishes)
        this.shape = 'box';
        const xs = (Array.isArray(this.desc.poly) ? this.desc.poly : []).map((p) => +(p?.[0] ?? p?.x)).filter(Number.isFinite);
        const zs = (Array.isArray(this.desc.poly) ? this.desc.poly : []).map((p) => +(p?.[1] ?? p?.z)).filter(Number.isFinite);
        this._fallbackHalf = xs.length && zs.length ? [Math.max(0.05, (Math.max(...xs) - Math.min(...xs)) / 2), Math.max(0.05, (Math.max(...zs) - Math.min(...zs)) / 2)] : [0.5, 0.5];
      }
    }
    if (this.shape === 'poly' || this.shape === 'box' || this.shape === 'cyl') { this.topFn = this.shape === 'poly' ? null : this.topFn; }
    this.curvedTop = !!this.topFn || this.shape === 'sphere' || this.shape === 'capsule';
    this.curvedBot = !!this.bottomFn || this.shape === 'sphere' || this.shape === 'capsule';
    this.axis = this.desc.axis === 'x' || this.desc.axis === 'z' ? this.desc.axis : 'y';
    // numeric kind for the hot paths: 0 box / surface, 1 circle footprint (cyl, vertical capsule), 2 poly, 3 sphere, 4 horizontal capsule
    this.k = this.shape === 'cyl' || (this.shape === 'capsule' && this.axis === 'y') ? 1 : this.shape === 'poly' ? 2 : this.shape === 'sphere' ? 3 : this.shape === 'capsule' ? 4 : 0;
    this.vel = new THREE.Vector3();
    this.angVel = 0;
    this.pivot = new THREE.Vector3();
    this.cx = 0; this.cz = 0; this.y0 = 0; this.h = 1; this.yaw = 0; this.cos = 1; this.sin = 0;
    this.hx = 0.5; this.hz = 0.5; this.r = 0.5;
    this.rx = 0.5; this.ry = 0.5; this.rz = 0.5; this.cy = 0.5; this.hl = 0; // sphere radii / capsule half segment
    this.px = null; this.pz = null; this.pn = 0; this._psx = NaN; this._psz = NaN; this._pccw = 1; this._edge = -1;
    this.minX = 0; this.maxX = 0; this.minZ = 0; this.maxZ = 0; this.minY = 0; this.maxY = 0;
    this.conveyorWorld = null;
    this._stamp = 0; this._cells = null; this._big = false; this._lvl = 0;
    this._tb = null; this._tN = 0; this._prev = null;
    this.updateTransform();
  }
  // solid = blocks bodies (oneWay colliders are solid but only from above)
  get solid() { const f = this.flags; return f.solid !== false && !f.sensor && !f.water; }
  get mask() {
    const f = this.flags; let m = 0;
    if (this.solid) m |= MASK.SOLID;
    if (f.sensor || f.trigger || f.territory || f.cam || f.climb && f.solid === false) m |= MASK.SENSOR;
    if (f.water) m |= MASK.WATER;
    if (f.hazard) m |= MASK.HAZARD;
    if (this.owner && this.owner.isActor) m |= MASK.ACTOR;
    return m;
  }
  // true when the shape is a closed 3D body (sphere/capsule) rather than a prism
  get round() { return this.shape === 'sphere' || this.shape === 'capsule'; }
  // Recompute world placement from owner pos/yaw/scale. scale x/z stretch the footprint, y stretches h; cyl radius uses max(sx,sz).
  updateTransform() {
    // p2_moving: an owner tilted by a $motion (hinge / pendulum / spin about a level axis / bank: owner._colTilt = [x,y,z,w] in
    // its yaw frame, about its origin) turns every collider into a height-field proxy of the tilted shape (_placeTilted)
    const tq = this.owner?._colTilt;
    if (tq && (Math.abs(tq[0]) > 1e-6 || Math.abs(tq[1]) > 1e-6 || Math.abs(tq[2]) > 1e-6) && !this.desc.noTilt) { this._placeTilted(tq); return; }
    if (this._tb) this._untilt();
    const d = this.desc, o = this.owner;
    let px = 0, py = 0, pz = 0, yaw = 0, sx = 1, sy = 1, sz = 1;
    if (o && o.pos) {
      px = fin(o.pos.x, 0); py = fin(o.pos.y, 0); pz = fin(o.pos.z, 0); yaw = fin(o.yaw, 0);
      if (o.scale) { sx = Math.abs(fin(o.scale.x, 1)) || 1; sy = Math.abs(fin(o.scale.y, 1)) || 1; sz = Math.abs(fin(o.scale.z, 1)) || 1; }
    }
    const off = Array.isArray(d.offset) ? d.offset : ZERO3;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const lx = fin(off[0], 0) * sx, lz = fin(off[2], 0) * sz;
    this.cx = px + lx * c + lz * s; this.cz = pz - lx * s + lz * c;
    this.y0 = py + fin(off[1], 0) * sy;
    this.h = Math.max(0, fin(d.h, 1) * sy);
    this.yaw = yaw; this.cos = c; this.sin = s;
    const sh = this.shape;
    if (sh === 'cyl') { this.r = Math.max(0.001, fin(d.radius, 0.5) * Math.max(sx, sz)); this.hx = this.hz = this.r; }
    else if (sh === 'sphere') {
      const R = fin(d.radius, 0.5), rr = Array.isArray(d.radii) ? d.radii : null;
      this.rx = Math.max(0.001, fin(rr?.[0], R) * sx); this.ry = Math.max(0.001, fin(rr?.[1], R) * sy); this.rz = Math.max(0.001, fin(rr?.[2], R) * sz);
      this.hx = this.rx; this.hz = this.rz; this.h = 2 * this.ry; this.cy = this.y0 + this.ry; this.r = Math.max(this.rx, this.rz);
    } else if (sh === 'capsule') {
      const R = Math.max(0.001, fin(d.radius, 0.5));
      if (this.axis === 'y') {
        this.r = R * Math.max(sx, sz); const len = Math.max(2 * this.r, fin(d.length, fin(d.h, 2 * R)) * sy);
        this.h = len; this.hl = len / 2 - this.r; this.hx = this.hz = this.r; this.cy = this.y0 + len / 2;
      } else {
        const along = this.axis === 'x' ? sx : sz, across = this.axis === 'x' ? Math.max(sy, sz) : Math.max(sx, sy);
        this.r = R * across; const len = Math.max(2 * this.r, fin(d.length, 4 * R) * along);
        this.hl = len / 2 - this.r; this.h = 2 * this.r; this.cy = this.y0 + this.r;
        if (this.axis === 'x') { this.hx = len / 2; this.hz = this.r; } else { this.hx = this.r; this.hz = len / 2; }
      }
    } else if (sh === 'poly') this._placePoly(sx, sz);
    else { const half = this._fallbackHalf || (Array.isArray(d.half) ? d.half : [0.5, 0.5]); this.hx = Math.max(0.001, fin(half[0], 0.5) * sx); this.hz = Math.max(0.001, fin(half[1], 0.5) * sz); }
    if (sh === 'poly') {
      // exact AABB from the rotated vertices
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < this.pn; i++) {
        const vx = this.px[i], vz = this.pz[i];
        const wx = this.cx + vx * c + vz * s, wz = this.cz - vx * s + vz * c;
        if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
      }
      this.minX = x0; this.maxX = x1; this.minZ = z0; this.maxZ = z1;
    } else {
      const ac = Math.abs(c), as = Math.abs(s);
      const ex = sh === 'cyl' ? this.r : ac * this.hx + as * this.hz;
      const ez = sh === 'cyl' ? this.r : as * this.hx + ac * this.hz;
      this.minX = this.cx - ex; this.maxX = this.cx + ex; this.minZ = this.cz - ez; this.maxZ = this.cz + ez;
    }
    this.minY = this.y0; this.maxY = this.y0 + this.h;
    const cv = this.flags.conveyor;
    if (Array.isArray(cv)) { const vx = fin(cv[0], 0), vz = fin(cv.length > 2 ? cv[2] : cv[1], 0); const w = this.conveyorWorld || (this.conveyorWorld = [0, 0]); w[0] = vx * c + vz * s; w[1] = -vx * s + vz * c; }
    else this.conveyorWorld = null;
    this.pivot.set(px, py, pz);
  }
  // p2_moving: tilted owner. The untilted shape lives in a private base collider placed at the owner's origin with yaw 0 (the
  // owner's yaw frame); this collider becomes a 'surface' over the rotated shape's footprint whose top / bottom at a column are
  // where that vertical line enters / leaves the tilted shape (two rays through the base: exact for every shape the base can
  // raycast). Columns the shape misses are empty (top -1e9, bottom 1e9: every mover / query reads them as no solid).
  _placeTilted(q) {
    const o = this.owner;
    if (!this._tb) this._tb = { shape: this.shape, k: this.k, topFn: this.topFn, bottomFn: this.bottomFn, curvedTop: this.curvedTop, curvedBot: this.curvedBot };
    const B = this._tbase || (this._tbase = new Collider(this.desc, { pos: { x: 0, y: 0, z: 0 }, yaw: 0, scale: null }));
    B.tiltBase = true; B.owner.scale = o.scale || null; B.flags = this.flags; B.updateTransform();
    const px = fin(o.pos.x, 0), py = fin(o.pos.y, 0), pz = fin(o.pos.z, 0), yaw = fin(o.yaw, 0);
    const qx = q[0], qy = q[1], qz = q[2], qw = q[3], ql = Math.hypot(qx, qy, qz, qw) || 1;
    const Q = this._tq || (this._tq = [0, 0, 0, 1]); Q[0] = qx / ql; Q[1] = qy / ql; Q[2] = qz / ql; Q[3] = qw / ql;
    // rotated bounds of the base box (yaw frame, relative to the owner origin)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; const v = _tv;
    for (let i = 0; i < 8; i++) {
      qrot(Q, i & 1 ? B.maxX : B.minX, i & 2 ? B.maxY : B.minY, i & 4 ? B.maxZ : B.minZ, v);
      if (v[0] < x0) x0 = v[0]; if (v[0] > x1) x1 = v[0]; if (v[1] < y0) y0 = v[1]; if (v[1] > y1) y1 = v[1]; if (v[2] < z0) z0 = v[2]; if (v[2] > z1) z1 = v[2];
    }
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, c = Math.cos(yaw), s = Math.sin(yaw);
    this.shape = 'surface'; this.k = 0; this.curvedTop = this.curvedBot = true;
    this.topFn = this.bottomFn = TILT_FN; this.topLocal = this._tTop; this.bottomLocal = this._tBot;
    this.cx = px + mx * c + mz * s; this.cz = pz - mx * s + mz * c; this.y0 = py + y0; this.h = Math.max(1e-3, y1 - y0);
    this.yaw = yaw; this.cos = c; this.sin = s; this.hx = Math.max(0.001, (x1 - x0) / 2 + 1e-4); this.hz = Math.max(0.001, (z1 - z0) / 2 + 1e-4);
    this._tmx = mx; this._tmz = mz; this._tpy = py; this._tY0 = y0 - 0.5; this._tY1 = y1 + 0.5; this._tN++;
    const ac = Math.abs(c), as = Math.abs(s), ex = ac * this.hx + as * this.hz, ez = as * this.hx + ac * this.hz;
    this.minX = this.cx - ex; this.maxX = this.cx + ex; this.minZ = this.cz - ez; this.maxZ = this.cz + ez; this.minY = this.y0; this.maxY = this.y0 + this.h;
    this.conveyorWorld = null; this.pivot.set(px, py, pz);
  }
  _untilt() {
    const b = this._tb; this._tb = null; delete this.topLocal; delete this.bottomLocal;
    this.shape = b.shape; this.k = b.k; this.topFn = b.topFn; this.bottomFn = b.bottomFn; this.curvedTop = b.curvedTop; this.curvedBot = b.curvedBot;
  }
  // [bottom, top] (world y) of the tilted shape on the column at local footprint (lx, lz); cached for the last column asked
  _tCol(lx, lz) {
    const C = this._tc || (this._tc = [NaN, NaN, -1, 0, 0, 0]);
    if (C[0] === lx && C[1] === lz && C[2] === this._tN) return C;
    C[0] = lx; C[1] = lz; C[2] = this._tN; C[5] = 0;
    if (this._tbase.desc.along && this._alongCol(C, this._tmx + lx, this._tmz + lz)) return C;
    if (this.layer) return this._layerCol(C, this._tmx + lx, this._tmz + lz);
    const Q = this._tq, B = this._tbase, X = this._tmx + lx, Z = this._tmz + lz, Y0 = this._tY0, Y1 = this._tY1, L = Y1 - Y0;
    const iq = _tiq; iq[0] = -Q[0]; iq[1] = -Q[1]; iq[2] = -Q[2]; iq[3] = Q[3];
    const d = qrot(iq, 0, 1, 0, _td), a = qrot(iq, X, Y0, Z, _ta);
    const t0 = B.raycast(a[0], a[1], a[2], d[0], d[1], d[2], L, _tn);
    if (t0 < 0) { C[3] = 1e9; C[4] = -1e9; return C; }
    const b = qrot(iq, X, Y1, Z, _ta);
    const t1 = B.raycast(b[0], b[1], b[2], -d[0], -d[1], -d[2], L, _tn);
    if (t1 < 0) { C[3] = 1e9; C[4] = -1e9; return C; }
    C[3] = this._tpy + Y0 + t0; C[4] = this._tpy + Y1 - t1;
    if (C[4] < C[3]) { C[3] = 1e9; C[4] = -1e9; }
    return C;
  }
  // A hollow lying on its side has several solid stretches over one spot. layer -1: only the one at or under height y (world);
  // layer 1: only the next one above that.
  setLayer(layer, y) { if (this.layer === layer && this._ly === y) return; this.layer = layer; this._ly = y; this._tN++; }
  // the same for a swept strip, which knows where a line meets it (sweptSection.js). null when it cannot tell for once
  _alongCol(C, X, Z) {
    const Q = this._tq, B = this._tbase, iq = _tiq; iq[0] = -Q[0]; iq[1] = -Q[1]; iq[2] = -Q[2]; iq[3] = Q[3];
    const at = this.layer ? this._ly - this._tpy : 0, a = qrot(iq, X, at, Z, _ta), e = qrot(iq, 0, 1, 0, _td);
    const ox = (a[0] - B.cx) / B.hx, oy = (a[1] - B.y0) / B.h, oz = (a[2] - B.cz) / B.hz, dx = e[0] / B.hx, dy = e[1] / B.h, dz = e[2] / B.hz, exact = B.desc.exact;
    const n = B.desc.along(ox, oy, oz, dx, dy, dz, _along);
    if (n < 0) return null; C[3] = 1e9; C[4] = -1e9; if (!n) return C;
    let i = 0, j = n - 1;
    if (this.layer) { // stretches come lowest first: `under` = the last one that starts at or below the height asked about
      let under = n - 1; while (under >= 0 && _along[under * 2] > 0) under--;
      i = j = this.layer < 0 ? under : under + 1; if (i < 0 || i >= n) return C;
    }
    C[3] = this._tpy + at + _along[i * 2]; C[4] = this._tpy + at + _along[j * 2 + 1];
    if (exact) { // each end is moved onto the curve once somebody asks for it (_tTop, _tBot)
      const E = this._ends || (this._ends = []); E[0] = ox; E[1] = oy; E[2] = oz; E[3] = dx; E[4] = dy; E[5] = dz; E[6] = this._tpy + at; C[5] = 3;
    }
    return C;
  }
  _layerCol(C, X, Z) {
    // Down the column is a straight line through the untilted shape, which is a height field there: sample how far each point lies in it
    const Q = this._tq, B = this._tbase, iq = _tiq; iq[0] = -Q[0]; iq[1] = -Q[1]; iq[2] = -Q[2]; iq[3] = Q[3];
    const at = this._ly - this._tpy, a = qrot(iq, X, at, Z, _ta), ax = a[0] - B.cx, ay = a[1], az = a[2] - B.cz, e = qrot(iq, 0, 1, 0, _td), ex = e[0], ey = e[1], ez = e[2];
    // where the column is within the bounds of the shape, and near enough to matter
    let t0 = -LAYER_SPAN, t1 = LAYER_SPAN;
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? ax : k === 1 ? ay - B.y0 - B.h / 2 : az, v = k === 0 ? ex : k === 1 ? ey : ez, h = k === 0 ? B.hx : k === 1 ? B.h / 2 : B.hz;
      if (Math.abs(v) < 1e-9) { if (Math.abs(o) > h) t1 = -1e9; continue; }
      const p = (-h - o) / v, q = (h - o) / v; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    C[3] = 1e9; C[4] = -1e9; if (t1 <= t0) return C;
    const inn = (t) => { const x = ax + ex * t, z = az + ez * t, y = ay + ey * t; if (B._clear(x, z, y)) return -1; const T = B.topLocal(x, z), L = B.bottomLocal(x, z); return T > L ? Math.min(T - y, y - L) : -1e-6; }; // above 0: solid
    // the next change from t toward `end`, by even steps and then closing in on it
    const next = (t, end, was) => { const n = Math.ceil(Math.abs(end - t) / LAYER_STEP), d = (end - t) / n; let f = inn(t);
      for (let i = 1; i <= n; i++) { const m = i === n ? end : t + d * i, g = inn(m);
        if (g > 0 !== was) { let a = m - d, b = m, fa = f, fb = g; for (let j = 0; j < 24 && Math.abs(b - a) > 2e-5; j++) { let c = j & 1 ? (a + b) / 2 : a - fa * (b - a) / (fb - fa || 1e-9); if (!((c - a) * (c - b) < 0)) c = (a + b) / 2; const h = inn(c); if (h > 0 === was) { a = c; fa = h; } else { b = c; fb = h; } } return b; }
        f = g; } return null; };
    let lo, hi;
    if (this.layer < 0) {
      if (t0 > 0) return C; const from = Math.min(0, t1), here = inn(from) > 0;
      hi = here ? (t1 > 0 ? next(from, t1, true) ?? t1 : t1) : next(from, t0, false); if (hi === null) return C;
      lo = next(here ? from : hi, t0, true) ?? t0;
    } else {
      if (t1 < 0) return C; let from = Math.max(0, t0); if (t0 <= 0 && inn(0) > 0) { from = next(0, t1, true); if (from === null) return C; }
      lo = inn(from) > 0 ? from : next(from, t1, false); if (lo === null) return C;
      hi = next(lo, t1, true) ?? t1;
    }
    if (hi - lo > 1e-6) { C[3] = this._tpy + at + lo; C[4] = this._tpy + at + hi; }
    return C;
  }
  // a tilted piece's own shape: is height y on this spot well clear of its solid?
  _clear(lx, lz, y) {
    if (!this.tiltBase || !this.topFn && !this.bottomFn) return false;
    const r = reachOf(this.desc, lx / this.hx, lz / this.hz), f = (y - this.y0) / this.h; return f > r[0] || f < r[1];
  }
  _tTop(lx, lz) { const C = this._tCol(lx, lz); return C[5] & 1 ? this._tEnd(C, 4, 1) : C[4]; }
  _tBot(lx, lz) { const C = this._tCol(lx, lz); return C[5] & 2 ? this._tEnd(C, 3, 2) : C[3]; }
  _tEnd(C, i, bit) { const E = this._ends; C[5] &= ~bit; return C[i] = E[6] + this._tbase.desc.exact(E[0], E[1], E[2], E[3], E[4], E[5], C[i] - E[6]); }
  // p2_moving: is the collider's material moving this substep (World._syncColliders: linear / yaw velocity, or a tilt change)
  get moving() { return this.vel.lengthSq() > 0.01 || this.angVel !== 0 || !!this._prev; }
  // displacement of the collider's material at world point (x,y,z) over the last substep (World._syncColliders records the
  // previous owner pose in _prev = [x, y, z, yaw, q|null] when it moved; without one: vel / angVel times dt)
  pointDelta(x, y, z, dt, out) {
    const P = this._prev, o = this.owner;
    if (!P || !o?.pos) { const a = this.angVel * dt, c = Math.cos(a), s = Math.sin(a); const ox = this.pivot.x - this.vel.x * dt, oz = this.pivot.z - this.vel.z * dt, rx = x - ox, rz = z - oz; out[0] = this.pivot.x + rx * c + rz * s - x; out[1] = this.vel.y * dt; out[2] = this.pivot.z - rx * s + rz * c - z; return out; }
    // into the previous pose's frame (undo translate, yaw, tilt), then out through the current pose
    let rx = x - P[0], ry = y - P[1], rz = z - P[2]; const c0 = Math.cos(P[3]), s0 = Math.sin(P[3]);
    let lx = rx * c0 - rz * s0, lz = rx * s0 + rz * c0, ly = ry;
    const q0 = P[4]; if (q0) { _tiq[0] = -q0[0]; _tiq[1] = -q0[1]; _tiq[2] = -q0[2]; _tiq[3] = q0[3]; qrot(_tiq, lx, ly, lz, _ta); lx = _ta[0]; ly = _ta[1]; lz = _ta[2]; }
    const q1 = o._colTilt; if (q1 && this._tb) { qrot(q1, lx, ly, lz, _ta); lx = _ta[0]; ly = _ta[1]; lz = _ta[2]; }
    const yaw = fin(o.yaw, 0), c1 = Math.cos(yaw), s1 = Math.sin(yaw);
    out[0] = o.pos.x + lx * c1 + lz * s1 - x; out[1] = o.pos.y + ly - y; out[2] = o.pos.z - lx * s1 + lz * c1 - z;
    return out;
  }
  _placePoly(sx, sz) {
    if (sx === this._psx && sz === this._psz && this.px) return;
    const P = this._poly, n = P.length;
    const X = this.px && this.px.length === n ? this.px : new Float64Array(n), Z = this.pz && this.pz.length === n ? this.pz : new Float64Array(n);
    let ax = 0, az = 0, a2 = 0;
    for (let i = 0; i < n; i++) { X[i] = P[i][0] * sx; Z[i] = P[i][1] * sz; ax = Math.max(ax, Math.abs(X[i])); az = Math.max(az, Math.abs(Z[i])); }
    for (let i = 0, j = n - 1; i < n; j = i++) a2 += X[j] * Z[i] - X[i] * Z[j];
    // per-edge vectors (edge i runs from vertex i-1 to vertex i)
    const EX = this._ex && this._ex.length === n ? this._ex : new Float64Array(n), EZ = this._ez && this._ez.length === n ? this._ez : new Float64Array(n), IL = this._il && this._il.length === n ? this._il : new Float64Array(n);
    for (let i = 0, j = n - 1; i < n; j = i++) { EX[i] = X[i] - X[j]; EZ[i] = Z[i] - Z[j]; const l2 = EX[i] * EX[i] + EZ[i] * EZ[i]; IL[i] = l2 > 1e-18 ? 1 / l2 : 0; }
    this.px = X; this.pz = Z; this.pn = n; this._ex = EX; this._ez = EZ; this._il = IL; this._pccw = a2 >= 0 ? 1 : -1;
    this.hx = Math.max(0.001, ax); this.hz = Math.max(0.001, az); this.r = Math.hypot(ax, az);
    this._psx = sx; this._psz = sz;
  }
  // world (x,z) -> local footprint coords (writes into out[0], out[1])
  toLocal(x, z, out) { const dx = x - this.cx, dz = z - this.cz; out[0] = dx * this.cos - dz * this.sin; out[1] = dx * this.sin + dz * this.cos; return out; }
  // local direction -> world direction
  dirToWorld(lx, lz, out) { out[0] = lx * this.cos + lz * this.sin; out[1] = -lx * this.sin + lz * this.cos; return out; }
  // polygon: even-odd inside test + nearest edge point in one pass. Writes the nearest boundary point to out, sets this._edge,
  // returns the boundary distance (always >= 0) and stores insideness in this._pin.
  _polyNearest(lx, lz, out) {
    const X = this.px, Z = this.pz, EX = this._ex, EZ = this._ez, IL = this._il, n = this.pn;
    let inside = false, best = Infinity, bi = 0, qx = 0, qz = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = X[j], az = Z[j], bz = Z[i];
      if ((az > lz) !== (bz > lz) && lx < ax + (EX[i] * (lz - az)) / EZ[i]) inside = !inside;
      let t = ((lx - ax) * EX[i] + (lz - az) * EZ[i]) * IL[i]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + EX[i] * t - lx, ez = az + EZ[i] * t - lz, d2 = ex * ex + ez * ez;
      if (d2 < best) { best = d2; bi = i; qx = ex + lx; qz = ez + lz; }
    }
    out[0] = qx; out[1] = qz; this._edge = bi; this._pin = inside;
    return Math.sqrt(best);
  }
  // outward unit normal (local) of polygon edge i
  polyEdgeNormal(i, out) {
    const ex = this._ex[i], ez = this._ez[i], l = Math.hypot(ex, ez) || 1, k = this._pccw / l;
    out[0] = ez * k; out[1] = -ex * k; return out;
  }
  // closest point of footprint to local (lx,lz): writes out[0..1], returns distance (0 when inside)
  closestLocal(lx, lz, out) {
    const k = this.k;
    if (k === 0) {
      const qx = lx < -this.hx ? -this.hx : lx > this.hx ? this.hx : lx;
      const qz = lz < -this.hz ? -this.hz : lz > this.hz ? this.hz : lz;
      out[0] = qx; out[1] = qz;
      const ex = lx - qx, ez = lz - qz;
      return ex === 0 && ez === 0 ? 0 : Math.sqrt(ex * ex + ez * ez);
    }
    const sh = this.shape;
    if (k === 1) {
      const l = Math.hypot(lx, lz);
      if (l <= this.r) { out[0] = lx; out[1] = lz; return 0; }
      const k = this.r / l; out[0] = lx * k; out[1] = lz * k; return l - this.r;
    }
    if (sh === 'poly') {
      const d = this._polyNearest(lx, lz, out);
      if (this._pin) { out[0] = lx; out[1] = lz; return 0; }
      return d;
    }
    if (sh === 'sphere') { // ellipse footprint (radial projection: exact for circles, close for ellipses)
      const u = lx / this.rx, w = lz / this.rz, k = Math.hypot(u, w);
      if (k <= 1) { out[0] = lx; out[1] = lz; return 0; }
      out[0] = lx / k; out[1] = lz / k; return Math.hypot(lx - out[0], lz - out[1]);
    }
    if (sh === 'capsule') { // stadium around a horizontal segment
      const along = this.axis === 'x' ? lx : lz, across = this.axis === 'x' ? lz : lx;
      const sa = along < -this.hl ? -this.hl : along > this.hl ? this.hl : along;
      const da = along - sa, l = Math.hypot(da, across);
      let qa = along, qc = across, dist = 0;
      if (l > this.r) { const k = this.r / l; qa = sa + da * k; qc = across * k; dist = l - this.r; }
      if (this.axis === 'x') { out[0] = qa; out[1] = qc; } else { out[0] = qc; out[1] = qa; }
      return dist;
    }
    const qx = lx < -this.hx ? -this.hx : lx > this.hx ? this.hx : lx;
    const qz = lz < -this.hz ? -this.hz : lz > this.hz ? this.hz : lz;
    out[0] = qx; out[1] = qz;
    return Math.hypot(lx - qx, lz - qz);
  }
  // signed footprint distance (negative inside); out = nearest footprint boundary point (local)
  footprintSD(lx, lz, out) {
    const sh = this.shape;
    if (sh === 'cyl' || (sh === 'capsule' && this.axis === 'y')) {
      const l = Math.hypot(lx, lz);
      if (l > 1e-9) { const k = this.r / l; out[0] = lx * k; out[1] = lz * k; } else { out[0] = this.r; out[1] = 0; }
      return l - this.r;
    }
    if (sh === 'poly') { const d = this._polyNearest(lx, lz, out); return this._pin ? -d : d; }
    if (sh === 'sphere') {
      const u = lx / this.rx, w = lz / this.rz, k = Math.hypot(u, w);
      if (k > 1e-9) { out[0] = lx / k; out[1] = lz / k; } else { out[0] = this.rx; out[1] = 0; }
      return (k - 1) * Math.min(this.rx, this.rz);
    }
    if (sh === 'capsule') {
      const along = this.axis === 'x' ? lx : lz, across = this.axis === 'x' ? lz : lx;
      const sa = along < -this.hl ? -this.hl : along > this.hl ? this.hl : along;
      const da = along - sa, l = Math.hypot(da, across);
      let qa, qc; if (l > 1e-9) { const k = this.r / l; qa = sa + da * k; qc = across * k; } else { qa = sa; qc = this.r; }
      if (this.axis === 'x') { out[0] = qa; out[1] = qc; } else { out[0] = qc; out[1] = qa; }
      return l - this.r;
    }
    const ox = Math.abs(lx) - this.hx, oz = Math.abs(lz) - this.hz;
    if (ox > 0 || oz > 0) {
      out[0] = lx < -this.hx ? -this.hx : lx > this.hx ? this.hx : lx; out[1] = lz < -this.hz ? -this.hz : lz > this.hz ? this.hz : lz;
      return Math.hypot(Math.max(ox, 0), Math.max(oz, 0));
    }
    if (ox > oz) { out[0] = lx >= 0 ? this.hx : -this.hx; out[1] = lz; return ox; }
    out[0] = lx; out[1] = lz >= 0 ? this.hz : -this.hz; return oz;
  }
  _uv(lx, lz) { return [clamp1(lx / this.hx), clamp1(lz / this.hz)]; }
  topLocal(lx, lz) {
    if (!this.curvedTop) return this.y0 + this.h;
    const sh = this.shape;
    if (sh === 'sphere') { const q = (lx / this.rx) ** 2 + (lz / this.rz) ** 2; return q >= 1 ? this.cy : this.cy + this.ry * Math.sqrt(1 - q); }
    if (sh === 'capsule') {
      if (this.axis === 'y') { const s = this.r * this.r - lx * lx - lz * lz; return this.y0 + this.h - this.r + Math.sqrt(s > 0 ? s : 0); }
      const along = this.axis === 'x' ? lx : lz, across = this.axis === 'x' ? lz : lx;
      const da = Math.max(0, Math.abs(along) - this.hl), s = this.r * this.r - da * da - across * across;
      return this.cy + Math.sqrt(s > 0 ? s : 0);
    }
    if (!this.topFn) return this.y0 + this.h;
    let f; try { f = this.topFn(clamp1(lx / this.hx), clamp1(lz / this.hz)); } catch (e) { f = 1; }
    return this.y0 + this.h * clamp01(fin(f, 1));
  }
  bottomLocal(lx, lz) {
    if (!this.curvedBot) return this.y0;
    const sh = this.shape;
    if (sh === 'sphere') { const q = (lx / this.rx) ** 2 + (lz / this.rz) ** 2; return q >= 1 ? this.cy : this.cy - this.ry * Math.sqrt(1 - q); }
    if (sh === 'capsule') {
      if (this.axis === 'y') { const s = this.r * this.r - lx * lx - lz * lz; return this.y0 + this.r - Math.sqrt(s > 0 ? s : 0); }
      const along = this.axis === 'x' ? lx : lz, across = this.axis === 'x' ? lz : lx;
      const da = Math.max(0, Math.abs(along) - this.hl), s = this.r * this.r - da * da - across * across;
      return this.cy - Math.sqrt(s > 0 ? s : 0);
    }
    if (!this.bottomFn) return this.y0;
    let f; try { f = this.bottomFn(clamp1(lx / this.hx), clamp1(lz / this.hz)); } catch (e) { f = 0; }
    return this.y0 + this.h * clamp01(fin(f, 0));
  }
  // Height-field prism (box / surface / cylinder footprint with a top or bottom function). Its solid can change height
  // abruptly INSIDE the footprint (wall + shelf, arch, tunnel, overhang): a body overlapping it must be tested over its whole
  // disc, not just at the nearest footprint point / its centre (F4: that let bodies walk through "Wall Ledge").
  get isField() { return (this.k === 0 || this.k === 1) && !this.round && (!!this.topFn || !!this.bottomFn); }
  // local point inside the (box / circle) footprint
  inFoot(lx, lz) { return this.k === 1 ? lx * lx + lz * lz <= this.r * this.r : lx >= -this.hx && lx <= this.hx && lz >= -this.hz && lz <= this.hz; }
  // does any point of the disc (local centre lx,lz, radius r) inside the footprint hold solid between heights lo and hi?
  // Centre + 8 points at r/2 + 16 points at 0.97 r (features narrower than ~r/4 can slip between samples; the mover's
  // exact profile scan in CollisionWorld._fieldDisc covers the body itself).
  fieldDiscHit(lx, lz, r, lo, hi, sweep = false) {
    for (let ring = 0; ring < 3; ring++) {
      const rr = ring === 0 ? 0 : ring === 1 ? r * 0.5 : sweep ? r : r * 0.97, n = ring === 0 ? 1 : ring === 1 ? 8 : 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (sweep && ring === 2 ? 0 : ring * 0.2), sx = lx + Math.cos(a) * rr, sz = lz + Math.sin(a) * rr;
        if (!this.inFoot(sx, sz)) continue;
        const top = this.topLocal(sx, sz), bot = this.bottomLocal(sx, sz);
        if (top > lo && bot < hi && top > bot) return true;
      }
    }
    return false;
  }
  // vertical cylinder (world x,z, radius r, heights lo..hi) overlaps the solid: nearest-point test for prisms, plus the disc
  // samples for height fields. Round shapes (sphere / capsule) use the exact distance from the cylinder axis.
  cylOverlap(x, z, r, lo, hi) {
    if (x + r < this.minX || x - r > this.maxX || z + r < this.minZ || z - r > this.maxZ || this.maxY <= lo || this.minY >= hi) return false;
    const l = this.toLocal(x, z, _l3); const lx = l[0], lz = l[1];
    if (this._tb && hi > lo && this._clearOf(lx, lz, (lo + hi) / 2, Math.hypot(r, (hi - lo) / 2))) return false;
    const d = this.closestLocal(lx, lz, _q3);
    // Radius zero is a vertical segment query (body axis), with no disc samples.
    if (r === 0) return d <= 1e-9 && Math.min(hi, this.topLocal(lx, lz)) > Math.max(lo, this.bottomLocal(lx, lz));
    if (d >= r) return false;
    if (this.round) { const yc = Math.max(lo, Math.min(hi, this.cy)); return this.sdf(x, yc, z) < r; }
    const top = this.topLocal(_q3[0], _q3[1]), bot = this.bottomLocal(_q3[0], _q3[1]);
    if (bot < hi && top > lo && top > bot) return true;
    return this.isField && this.fieldDiscHit(lx, lz, r, lo, hi);
  }
  // Tilted, and well clear of it: a piece made from a curve can tell at once how far off it is (desc.gap, metres), without a look at
  // every column. The camera asks this about dozens of places in every picture.
  _clearOf(lx, lz, y, r) {
    const gap = this._tbase.desc.gap; if (!gap) return false;
    const Q = this._tq, iq = _tiq; iq[0] = -Q[0]; iq[1] = -Q[1]; iq[2] = -Q[2]; iq[3] = Q[3];
    const a = qrot(iq, this._tmx + lx, y - this._tpy, this._tmz + lz, _ta); return gap(a[0], a[1], a[2]) > r;
  }
  contains(x, z) { const l = this.toLocal(x, z, _l); return this.closestLocal(l[0], l[1], _q) <= 1e-9; }
  // 3D point inside the shape (footprint, between bottom and top)
  containsPoint(x, y, z) {
    if (y < this.minY || y > this.maxY || x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return false;
    const l = this.toLocal(x, z, _l); if (this.closestLocal(l[0], l[1], _q) > 1e-9) return false;
    return y >= this.bottomLocal(l[0], l[1]) && y <= this.topLocal(l[0], l[1]);
  }
  worldTop(x, z) { const l = this.toLocal(x, z, _l); this.closestLocal(l[0], l[1], _q); return this.topLocal(_q[0], _q[1]); }
  worldBottom(x, z) { const l = this.toLocal(x, z, _l); this.closestLocal(l[0], l[1], _q); return this.bottomLocal(_q[0], _q[1]); }
  // is there solid in the column at world (x,z)?
  _filled(x, z) { const l = this.toLocal(x, z, _l); return this.closestLocal(l[0], l[1], _q) <= 1e-6 && this.topLocal(l[0], l[1]) - this.bottomLocal(l[0], l[1]) > 1e-6; }
  // surface normal of the top at world (x,z) by finite differences. Beside an edge only the side that has a surface is measured:
  // across the edge a steep face would come out half as steep, and Lad could stand on every joint of a curved piece
  normalAt(x, z, out = new THREE.Vector3()) {
    if (!this.curvedTop) return out.set(0, 1, 0);
    const e = 0.04, l = this.toLocal(x, z, _l);
    if (this.round) { // a ball has no joints, and its rim holds him as it always did
      const gx = (this.worldTop(x + e, z) - this.worldTop(x - e, z)) / (2 * e), gz = (this.worldTop(x, z + e) - this.worldTop(x, z - e)) / (2 * e); return out.set(-gx, 1, -gz).normalize();
    }
    if (this.closestLocal(l[0], l[1], _q) > 0) { this.dirToWorld(_q[0] - l[0], _q[1] - l[1], _nw); x += _nw[0]; z += _nw[1]; }
    const here = this.worldTop(x, z), slope = (dx, dz) => {
      const a = this.worldTop(x + dx, z + dz), b = this.worldTop(x - dx, z - dz), fa = this._filled(x + dx, z + dz), fb = this._filled(x - dx, z - dz);
      return fa === fb ? (a - b) / (2 * e) : fa ? (a - here) / e : (here - b) / e;
    };
    const gx = slope(e, 0), gz = slope(0, e);
    return out.set(-gx, 1, -gz).normalize();
  }
  // gradient (dh/dx, dh/dz) of top or bottom in world space
  gradient(x, z, which, out) {
    const e = 0.02;
    if (which === 'bottom') { out[0] = (this.worldBottom(x + e, z) - this.worldBottom(x - e, z)) / (2 * e); out[1] = (this.worldBottom(x, z + e) - this.worldBottom(x, z - e)) / (2 * e); }
    else { out[0] = (this.worldTop(x + e, z) - this.worldTop(x - e, z)) / (2 * e); out[1] = (this.worldTop(x, z + e) - this.worldTop(x, z - e)) / (2 * e); }
    return out;
  }
  // Signed distance from a world point to the shape (negative inside). Exact for box / cyl / poly / sphere (circular) / capsule;
  // a conservative estimate for ellipsoids and height-field tops (distance to the tangent plane). Used by sweeps and blobs.
  sdf(x, y, z) {
    const l = this.toLocal(x, z, _l2), sh = this.shape;
    if (sh === 'sphere') {
      const u = l[0] / this.rx, v = (y - this.cy) / this.ry, w = l[1] / this.rz;
      return (Math.sqrt(u * u + v * v + w * w) - 1) * Math.min(this.rx, this.ry, this.rz);
    }
    if (sh === 'capsule') {
      let a = l[0], b = y - this.cy, c = l[1];
      if (this.axis === 'y') { b = Math.max(0, Math.abs(b) - this.hl); }
      else if (this.axis === 'x') { a = Math.max(0, Math.abs(a) - this.hl); }
      else { c = Math.max(0, Math.abs(c) - this.hl); }
      return Math.sqrt(a * a + b * b + c * c) - this.r;
    }
    const sd = this.footprintSD(l[0], l[1], _q2);
    if (sd > 0) {
      const top = this.topLocal(_q2[0], _q2[1]), bot = this.bottomLocal(_q2[0], _q2[1]);
      const dv = y > top ? y - top : y < bot ? bot - y : 0;
      return dv > 0 ? Math.hypot(sd, dv) : sd;
    }
    const top = this.topLocal(l[0], l[1]), bot = this.bottomLocal(l[0], l[1]);
    const dt = y - top, db = bot - y;
    if (dt > 0) { if (!this.topFn) return dt; const e = 0.04; const gx = (this.topLocal(l[0] + e, l[1]) - this.topLocal(l[0] - e, l[1])) / (2 * e), gz = (this.topLocal(l[0], l[1] + e) - this.topLocal(l[0], l[1] - e)) / (2 * e); return dt / Math.sqrt(1 + gx * gx + gz * gz); }
    if (db > 0) return db;
    return Math.max(sd, dt, db);
  }
  // outward unit normal of the nearest surface at a world point (gradient of sdf); writes {x,y,z} into out
  outwardNormal(x, y, z, out = new THREE.Vector3()) {
    const sh = this.shape;
    if (sh === 'sphere') { // analytic ellipsoid gradient
      const l = this.toLocal(x, z, _l2);
      const u = l[0] / (this.rx * this.rx), v = (y - this.cy) / (this.ry * this.ry), w = l[1] / (this.rz * this.rz);
      const len = Math.hypot(u, v, w);
      if (len > 1e-9) { this.dirToWorld(u / len, w / len, _q2); out.x = _q2[0]; out.y = v / len; out.z = _q2[1]; return out; }
      out.x = 0; out.y = 1; out.z = 0; return out;
    }
    const e = 0.01;
    let gx = this.sdf(x + e, y, z) - this.sdf(x - e, y, z), gy = this.sdf(x, y + e, z) - this.sdf(x, y - e, z), gz = this.sdf(x, y, z + e) - this.sdf(x, y, z - e);
    const len = Math.hypot(gx, gy, gz);
    if (len < 1e-9) { gx = 0; gy = 1; gz = 0; } else { gx /= len; gy /= len; gz /= len; }
    out.x = gx; out.y = gy; out.z = gz; return out;
  }
  // velocity of the collider's material at world (x,z): mover linear + spin about the pivot, plus flags.vel (local, m/s)
  velocityAt(x, z, out = new THREE.Vector3()) {
    const w = this.angVel;
    out.x = this.vel.x + w * (z - this.pivot.z); out.y = this.vel.y; out.z = this.vel.z - w * (x - this.pivot.x);
    const fv = this.flags.vel;
    if (Array.isArray(fv)) { const vx = fin(fv[0], 0), vz = fin(fv[2], 0); out.x += vx * this.cos + vz * this.sin; out.y += fin(fv[1], 0); out.z += -vx * this.sin + vz * this.cos; }
    return out;
  }
  // flags.current (local [vx,vy,vz] m/s) in world space
  currentWorld(out = new THREE.Vector3()) {
    const cv = this.flags.current;
    if (!Array.isArray(cv)) { out.x = 0; out.y = 0; out.z = 0; return out; }
    const vx = fin(cv[0], 0), vz = fin(cv[2], 0);
    out.x = vx * this.cos + vz * this.sin; out.y = fin(cv[1], 0); out.z = -vx * this.sin + vz * this.cos; return out;
  }
  // Ray test (world), returns t >= 0 or -1; writes the world normal into nOut. Rays starting inside the solid are ignored.
  raycast(ox, oy, oz, dx, dy, dz, max, nOut) {
    if (this.shape === 'poly') return this._raycastPoly(ox, oy, oz, dx, dy, dz, max, nOut);
    if (this.shape === 'sphere') return this._raycastSphere(ox, oy, oz, dx, dy, dz, max, nOut);
    const c = this.cos, s = this.sin;
    const rx = ox - this.cx, rz = oz - this.cz;
    const lox = rx * c - rz * s, loz = rx * s + rz * c;
    const ldx = dx * c - dz * s, ldz = dx * s + dz * c;
    let t0 = -Infinity, t1 = Infinity, ax = -1, sgn = 0; // ax: 0=x,1=y,2=z,3=cyl side
    // y slab
    const yA = this.y0, yB = this.y0 + this.h;
    if (Math.abs(dy) < 1e-12) { if (oy < yA || oy > yB) return -1; }
    else { let a = (yA - oy) / dy, b = (yB - oy) / dy; if (a > b) { const tmp = a; a = b; b = tmp; } if (a > t0) { t0 = a; ax = 1; sgn = dy > 0 ? -1 : 1; } if (b < t1) t1 = b; }
    if (this.shape === 'cyl') {
      const A = ldx * ldx + ldz * ldz, B = 2 * (lox * ldx + loz * ldz), C = lox * lox + loz * loz - this.r * this.r;
      if (A < 1e-12) { if (C > 0) return -1; }
      else { const disc = B * B - 4 * A * C; if (disc < 0) return -1; const sq = Math.sqrt(disc); const a = (-B - sq) / (2 * A), b = (-B + sq) / (2 * A); if (a > t0) { t0 = a; ax = 3; } if (b < t1) t1 = b; }
    } else {
      for (let k = 0; k < 2; k++) {
        const o = k === 0 ? lox : loz, d = k === 0 ? ldx : ldz, hh = k === 0 ? this.hx : this.hz;
        if (Math.abs(d) < 1e-12) { if (o < -hh || o > hh) return -1; continue; }
        let a = (-hh - o) / d, b = (hh - o) / d; if (a > b) { const tmp = a; a = b; b = tmp; }
        if (a > t0) { t0 = a; ax = k === 0 ? 0 : 2; sgn = d > 0 ? -1 : 1; }
        if (b < t1) t1 = b;
      }
    }
    if (t0 > t1 || t1 < 0 || t0 > max) return -1;
    const setLocalN = (nx, ny, nz) => { nOut.set(nx * c + nz * s, ny, -nx * s + nz * c); };
    const faceNormal = () => {
      if (ax === 0) setLocalN(sgn, 0, 0); else if (ax === 2) setLocalN(0, 0, sgn); else if (ax === 1) setLocalN(0, sgn, 0);
      else { const px = lox + ldx * t0, pz = loz + ldz * t0; const l = Math.hypot(px, pz) || 1; setLocalN(px / l, 0, pz / l); }
    };
    if (!this.curvedTop && !this.curvedBot) {
      if (t0 < 0) return -1; // origin inside
      faceNormal(); return t0;
    }
    // curved (height-field surface, capsule): march inside the bounding prism
    const round = this.shape === 'capsule';
    const inside = (t) => {
      const lx = lox + ldx * t, lz = loz + ldz * t, y = oy + dy * t;
      if (this._clear(lx, lz, y)) return false;
      if (round && this.closestLocal(lx, lz, _q2) > 1e-9) return false;
      const tp = this.topLocal(lx, lz), bt = this.bottomLocal(lx, lz);
      return (tp > bt || (tp === bt && !this.bottomFn)) && y <= tp + 1e-6 && y >= bt - 1e-6; // p1_collide: a column a bottom() closes (top = bottom) holds no solid
    };
    if (t0 < 0 && inside(0)) return -1; // origin inside (t0 < 0: the origin is within the bounding prism; p1_camera: a ray starting
    // beside a curved-top cylinder / box at a height under its top used to count as "inside" and miss it: ribbon walls)
    const ts = Math.max(0, t0), te = Math.min(t1, max);
    if (te < ts) return -1;
    if (!round && Math.abs(ldx) + Math.abs(ldz) < 1e-9) { // p1_collide: a vertical ray meets one column exactly (the march below
      // steps 15 cm and stepped over thin shells: the crown of a small pipe, a thin arch)
      const tp = this.topLocal(lox, loz), bt = this.bottomLocal(lox, loz);
      if (!(tp > bt || (tp === bt && !this.bottomFn)) || !this.inFoot(lox, loz)) return -1;
      const t = dy < 0 ? (oy - tp) / -dy : (bt - oy) / dy;
      if (t < ts - 1e-6 || t > te + 1e-6) return -1;
      if (dy < 0) this.normalAt(ox, oz, nOut); else nOut.set(0, -1, 0);
      return Math.max(0, t);
    }
    if (inside(ts)) { if (round) { this.outwardNormal(ox + dx * ts, oy + dy * ts, oz + dz * ts, nOut); return ts; } faceNormal(); return ts; }
    const n = Math.min(480, Math.max(8, Math.ceil((te - ts) / 0.15)));
    let prev = ts;
    for (let i = 1; i <= n; i++) {
      const t = ts + ((te - ts) * i) / n;
      if (inside(t)) {
        let lo = prev, hi = t;
        for (let j = 0; j < 12; j++) { const m = (lo + hi) / 2; if (inside(m)) hi = m; else lo = m; }
        if (round) { this.outwardNormal(ox + dx * hi, oy + dy * hi, oz + dz * hi, nOut); return hi; }
        const lx = lox + ldx * hi, lz = loz + ldz * hi, y = oy + dy * hi;
        const top = this.topLocal(lx, lz), bot = this.bottomLocal(lx, lz);
        if (Math.abs(y - top) <= Math.abs(y - bot) || !this.bottomFn) this.normalAt(ox + dx * hi, oz + dz * hi, nOut);
        else nOut.set(0, -1, 0);
        return hi;
      }
      prev = t;
    }
    return -1;
  }
  _raycastPoly(ox, oy, oz, dx, dy, dz, max, nOut) {
    const c = this.cos, s = this.sin;
    const rx = ox - this.cx, rz = oz - this.cz;
    const lox = rx * c - rz * s, loz = rx * s + rz * c;
    const ldx = dx * c - dz * s, ldz = dx * s + dz * c;
    const yA = this.y0, yB = this.y0 + this.h;
    if (oy >= yA && oy <= yB) { this._polyNearest(lox, loz, _q2); if (this._pin) return -1; }
    let best = Infinity, nx = 0, ny = 0, nz = 0;
    if (Math.abs(dy) > 1e-12) { // cap facing the ray
      const yy = dy < 0 ? yB : yA, t = (yy - oy) / dy;
      if (t >= 0 && t <= max) { this._polyNearest(lox + ldx * t, loz + ldz * t, _q2); if (this._pin) { best = t; nx = 0; ny = dy < 0 ? 1 : -1; nz = 0; } }
    }
    const X = this.px, Z = this.pz, EX = this._ex, EZ = this._ez;
    for (let i = 0, j = this.pn - 1; i < this.pn; j = i++) {
      const ex = EX[i], ez = EZ[i], D = ldx * ez - ldz * ex;
      if (Math.abs(D) < 1e-12) continue;
      const Rx = X[j] - lox, Rz = Z[j] - loz;
      const t = (Rx * ez - Rz * ex) / D; if (t < 0 || t >= best || t > max) continue;
      const u = (Rx * ldz - Rz * ldx) / D; if (u < 0 || u > 1) continue;
      const y = oy + dy * t; if (y < yA || y > yB) continue;
      const l = Math.hypot(ex, ez) || 1; let ax = ez / l, az = -ex / l;
      if (ax * ldx + az * ldz > 0) { ax = -ax; az = -az; }
      best = t; nx = ax; ny = 0; nz = az;
    }
    if (best === Infinity) return -1;
    nOut.set(nx * c + nz * s, ny, -nx * s + nz * c);
    return best;
  }
  _raycastSphere(ox, oy, oz, dx, dy, dz, max, nOut) {
    const c = this.cos, s = this.sin;
    const rx = ox - this.cx, rz = oz - this.cz;
    const ux = (rx * c - rz * s) / this.rx, uy = (oy - this.cy) / this.ry, uz = (rx * s + rz * c) / this.rz;
    const vx = (dx * c - dz * s) / this.rx, vy = dy / this.ry, vz = (dx * s + dz * c) / this.rz;
    const C = ux * ux + uy * uy + uz * uz - 1; if (C <= 0) return -1;
    const A = vx * vx + vy * vy + vz * vz, B = 2 * (ux * vx + uy * vy + uz * vz);
    const disc = B * B - 4 * A * C; if (disc < 0 || A < 1e-18) return -1;
    const t = (-B - Math.sqrt(disc)) / (2 * A); if (t < 0 || t > max) return -1;
    this.outwardNormal(ox + dx * t, oy + dy * t, oz + dz * t, nOut);
    return t;
  }
}
const _nw = [0, 0], _l = [0, 0], _q = [0, 0], _l2 = [0, 0], _q2 = [0, 0], _l3 = [0, 0], _q3 = [0, 0];
// p2_moving tilt helpers: rotate (x,y,z) by unit quaternion q into out
const _tv = [0, 0, 0], _tiq = [0, 0, 0, 1], _td = [0, 0, 0], _ta = [0, 0, 0], _tn = new THREE.Vector3();
const TILT_FN = () => 0.5;
function qrot(q, x, y, z, out) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  out[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy; out[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz; out[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx; return out;
}
