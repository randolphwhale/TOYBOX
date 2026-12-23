// Which face of a piece the pointer is on, and where a new or dragged piece goes on a wall.
//   faceAt(hp, ray)        a raycast hit -> { kind: 'top' | 'under' | 'side', point, out (radians, side only), box }
//                          A plain solid block counts as its box, so stepped or bumpy sides are one flat wall.
//   wallPlacement(face)    the piece's back flush on the wall, its height following the pointer (0.5 m steps; it lines up with the
//                          wall's top or bottom and with the ground), turned with a wall that stands at an odd angle
//   def.goesOn             what a piece is made to go on: ['wall'] or ['floor', 'wall'] (default ['floor']). With 'wall' it turns
//                          to face out from a wall while it is placed or dragged there. Its front is local +Z, its back -Z.
import * as THREE from 'three';
import { HEIGHT_STEP } from '../core/constants.js';
import { partYaw } from '../core/math.js';
import { defSize, partBase } from './EditorScene.js';

const DEG = Math.PI / 180, r2 = (v) => Math.round(v * 1000) / 1000;
export const totalYawDeg = (p) => (p.rot || 0) * 90 + (p.yaw || 0);
export function splitYaw(deg) { deg = ((deg % 360) + 360) % 360; const rot = Math.round(deg / 90) % 4; let yaw = deg - Math.round(deg / 90) * 90; if (Math.abs(yaw) < 1e-6) yaw = 0; return { rot, yaw: r2(yaw) }; }
export const goesOnWall = (def) => Array.isArray(def?.goesOn) && def.goesOn.includes('wall');
const TOUCH = 0.06;  // boxes this close only touch
const ALIGN = 0.3;   // heights this close to an edge line up with it
const HOLD = 1;      // a tall piece is held this far above its base; a shorter one by its middle

// the box of a part that is one plain solid block (its solid shape matches its size), else null. pos = base centre
export function solidBox(def, part) {
  if (!def?.colliders || !part) return null;
  let list; try { list = def.colliders(part); } catch { return null; }
  if (!Array.isArray(list) || list.length !== 1) return null;
  const c = list[0], size = defSize(def, part), s = part.scale || [1, 1, 1];
  if (c?.shape !== 'box' || c.flags?.solid === false || c.offset?.some((v) => Math.abs(v) > 0.05)) return null;
  if (Math.abs(c.half[0] * 2 - size[0]) > 0.15 || Math.abs(c.half[1] * 2 - size[2]) > 0.15 || Math.abs(c.h - size[1]) > 0.15) return null;
  return { pos: partBase(def, part), hw: c.half[0] * s[0], hd: c.half[1] * s[2], h: c.h * s[1], yaw: partYaw(part) };
}

const toLocal = (b, x, z) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [x * c - z * s, x * s + z * c]; };
// where a ray enters a box: { t, axis: 'x' | 'y' | 'z', sign } or null (missed, or started inside)
export function rayBox(ray, b) {
  const [ox, oz] = toLocal(b, ray.origin.x - b.pos[0], ray.origin.z - b.pos[2]), [dx, dz] = toLocal(b, ray.direction.x, ray.direction.z);
  let t0 = -Infinity, t1 = Infinity, axis = null, sign = 0;
  for (const [k, o, d, lo, hi] of [['x', ox, dx, -b.hw, b.hw], ['y', ray.origin.y - b.pos[1], ray.direction.y, 0, b.h], ['z', oz, dz, -b.hd, b.hd]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
    const near = ((d > 0 ? lo : hi) - o) / d, far = ((d > 0 ? hi : lo) - o) / d;
    if (near > t0) { t0 = near; axis = k; sign = d > 0 ? -1 : 1; }
    t1 = Math.min(t1, far);
  }
  return t0 > 0 && t0 <= t1 ? { t: t0, axis, sign } : null;
}
// do two upright boxes overlap (more than touching)?
export function boxesOverlap(a, b) {
  if (a.pos[1] + a.h <= b.pos[1] + TOUCH || b.pos[1] + b.h <= a.pos[1] + TOUCH) return false;
  const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2];
  for (const yaw of [a.yaw, b.yaw]) for (const [x, z] of [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]]) {
    const reach = (q) => Math.abs(Math.cos(q.yaw) * x - Math.sin(q.yaw) * z) * q.hw + Math.abs(Math.sin(q.yaw) * x + Math.cos(q.yaw) * z) * q.hd;
    if (Math.abs(dx * x + dz * z) >= reach(a) + reach(b) - TOUCH) return false;
  }
  return true;
}

export const surfaceMethods = {
  faceAt(hp, ray = this.raycaster.ray) {
    const h = hp.hit, part = this.store.get(hp.id), box = solidBox(this.def(part.type), part);
    const r = box && rayBox(ray, box);
    if (r && Math.abs(r.t - h.distance) < 0.8) { // the box face in front of the bump that was hit
      const point = ray.at(r.t, new THREE.Vector3());
      if (r.axis === 'y') return { kind: r.sign > 0 ? 'top' : 'under', point: r.sign > 0 ? h.point.clone() : point, part, box };
      return { kind: 'side', point, out: box.yaw + (r.axis === 'x' ? (r.sign * Math.PI) / 2 : r.sign > 0 ? 0 : Math.PI), part, box };
    }
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    if (n.y > 0.35) return { kind: 'top', point: h.point.clone(), part, box: null };
    if (n.y < -0.6) return { kind: 'under', point: h.point.clone(), part, box: null };
    return { kind: 'side', point: h.point.clone(), out: Math.atan2(n.x, n.z), part, box: null };
  },
  // does this piece turn to face out from walls right now? (not in the side-on 2D view, where walls face the camera)
  facesOut(def) { return goesOnWall(def) && this.prefs.faceOut !== false && !this._placePlane; },
  // brush: the piece ({type, rot, yaw, scale, props}); opts: { free (no snapping), hold (pointer height above the piece's base),
  // turn (degrees away from facing out), objs (surfaces that count as ground), ignore (ids that are not neighbours) }
  wallPlacement(face, brush, opts = {}) {
    const def = this.def(brush.type), size = defSize(def, brush), sc = brush.scale || [1, 1, 1], { free } = opts, box = face.box, out = face.out;
    const w = size[0] * sc[0], h = size[1] * sc[1], d = size[2] * sc[2], outDeg = out / DEG;
    const facing = this.facesOut(def), odd = box ? outDeg - Math.round(outDeg / 90) * 90 : 0;
    const turned = splitYaw(facing ? outDeg + (opts.turn || 0) : totalYawDeg(brush) + (opts.keepTurn ? 0 : odd));
    const a = partYaw(turned) - out, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
    const deep = (ca * d + sa * w) / 2, wide = ca * w + sa * d; // reach out from the wall, width along it
    const n = [Math.sin(out), Math.cos(out)], t = [Math.cos(out), -Math.sin(out)], P = face.point;
    // along the wall: on the world's grid, or counted from the wall's own edge when it stands at an odd angle
    let along = 0; const straight = Math.max(Math.abs(n[0]), Math.abs(n[1])) > 0.9999;
    if (!free && straight) { const ax = Math.abs(t[0]) > 0.5 ? 'x' : 'z', v = ax === 'x' ? P.x : P.z; along = (this.snapCell(v, wide, ax) - v) * Math.sign(ax === 'x' ? t[0] : t[1]); }
    else if (!free && box && this.snap) {
      const half = Math.abs(Math.cos(out - box.yaw)) > 0.5 ? box.hw : box.hd, s = (P.x - box.pos[0]) * t[0] + (P.z - box.pos[2]) * t[1] + half;
      along = this.snapCell(s, wide, 'x') - s;
    }
    const cx = P.x + t[0] * along + n[0] * deep, cz = P.z + t[1] * along + n[1] * deep;
    // height
    const lim = P.y + 0.05, raw = P.y - (opts.hold ?? Math.min(h / 2, HOLD));
    // what may count as the ground here: not the wall, nor a block beside it that reaches higher than the pointer (its steps are no floor)
    const objs = (opts.objs || this.surfacePickables(null)).filter((m) => {
      const e = this.scene3d.entries.get(m.userData.partId); if (!e) return true; if (e.part.id === face.part.id) return false;
      const b = this.scene3d.boxFor(e); if (b.max.y <= lim || b.min.x > cx + wide || b.max.x < cx - wide || b.min.z > cz + wide || b.max.z < cz - wide) return true;
      const o = solidBox(this.def(e.part.type), e.part); return !o || o.pos[1] + o.h <= lim;
    });
    const off = Math.max(deep, 0.4), thin = Math.min(deep * 2, 0.4);
    let low = this.restHeight(P.x + t[0] * along + n[0] * off, P.z + t[1] * along + n[1] * off, Math.abs(t[0]) * wide + Math.abs(n[0]) * thin, Math.abs(t[1]) * wide + Math.abs(n[1]) * thin, lim, null, objs);
    if (box && box.pos[1] <= lim && (low === null || box.pos[1] > low)) low = box.pos[1];
    let y = raw;
    if (!free && this.snapOn('y')) {
      const topLine = box ? box.pos[1] + box.h - h : null;
      if (low !== null && raw < low + ALIGN) y = low;
      else if (topLine !== null && Math.abs(raw - topLine) < ALIGN) y = topLine;
      else y = Math.round(raw / HEIGHT_STEP) * HEIGHT_STEP;
    }
    if (low !== null && y < low) y = low;
    const base = [r2(cx), r2(y), r2(cz)], shift = partBase(def, { ...brush, ...turned, pos: [0, 0, 0] });
    const mine = { pos: base, hw: w / 2, hd: d / 2, h, yaw: partYaw(turned) };
    return { pos: base.map((v, i) => r2(v - shift[i])), ...turned, base, fx: wide, fz: deep * 2, onPart: face.part, surface: false,
      wall: { n, t, point: P.clone(), wide, h, facing }, overlap: this.overlapWith(mine, opts.ignore) };
  },
  // the first plain solid block that a box runs into
  overlapWith(box, ignore = null) {
    const R = Math.hypot(box.hw, box.hd), v = new THREE.Vector3();
    for (const [id, e] of this.scene3d.entries) {
      if (e.hidden || ignore?.has(id)) continue;
      const b = this.scene3d.boxFor(e); v.set(box.pos[0], b.min.y, box.pos[2]);
      if (b.min.y >= box.pos[1] + box.h || b.max.y <= box.pos[1] || b.distanceToPoint(v) > R) continue;
      const other = solidBox(this.def(e.part.type), e.part); if (other && boxesOverlap(box, other)) return e.part;
    }
    return null;
  },
  // a drag across a wall: copies along it or up it (area = both ways), measured on the wall's own plane
  wallCells(start, area) {
    const W = start.wall, plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(W.n[0], 0, W.n[1]), W.point);
    const hit = this.raycaster.ray.intersectPlane(plane, new THREE.Vector3()); if (!hit) return [start];
    const stepW = Math.max(0.25, W.wide), stepH = Math.max(HEIGHT_STEP, Math.ceil(W.h / HEIGHT_STEP - 0.01) * HEIGHT_STEP);
    let i = Math.round(((hit.x - W.point.x) * W.t[0] + (hit.z - W.point.z) * W.t[1]) / stepW), j = Math.round((hit.y - W.point.y) / stepH);
    if (!area) { if (Math.abs(i) * stepW >= Math.abs(j) * stepH) j = 0; else i = 0; }
    const k = Math.min(1, Math.sqrt(2000 / ((Math.abs(i) + 1) * (Math.abs(j) + 1)))); if (k < 1) { i = Math.trunc(i * k); j = Math.trunc(j * k); }
    const cells = [];
    for (let u = 0; u <= Math.abs(i); u++) for (let v = 0; v <= Math.abs(j); v++) {
      const s = Math.sign(i) * u * stepW;
      cells.push({ pos: [r2(start.pos[0] + W.t[0] * s), r2(start.pos[1] + Math.sign(j) * v * stepH), r2(start.pos[2] + W.t[1] * s)], rot: start.rot, yaw: start.yaw });
    }
    return cells;
  },
};
