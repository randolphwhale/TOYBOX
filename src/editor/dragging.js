// Dragging pieces in the Select tool: a dragged piece goes onto whatever is under the pointer, like a new one.
//   - The pointer holds the spot the piece stands on (or hangs from), so nothing jumps when a drag starts, and a piece that hovered
//     keeps its distance from the ground. Several pieces move together; the one that was grabbed leads.
//   - Pieces that were already in the way of that spot when the drag began don't count until the pointer has left them once.
//   - Alt keeps the piece at its height. Shift ignores the grid.
//   - In a nearly level view the ground is seen edge-on, so the piece moves up, down and sideways instead.
//   - The side-on 2D view keeps its own rule (pieces stay on the lane, at their height).
import * as THREE from 'three';
import { HEIGHT_STEP } from '../core/constants.js';
import { partYaw } from '../core/math.js';
import { defSize, footprint, partBase } from './EditorScene.js';
import { rotateRoutes } from './Editor.js';
import { goesOnWall, splitYaw, totalYawDeg } from './surfaces.js';

const r2 = (v) => Math.round(v * 1000) / 1000, DEG = Math.PI / 180;
const LEVEL_VIEW = 0.2;   // camera pitch (radians) below which the ground is too edge-on to drag along
const SUNK = 0.35;        // a piece may stand this deep in the ground and still count as standing on it
const _ndc = new THREE.Vector2(), _v = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);

export const dragMethods = {
  copyOf(id, added) { const q = this.store.get(id); return q && added.find((p) => p.type === q.type && p.pos.every((v, i) => Math.abs(v - q.pos[i]) < 1e-3)); },
  dragHits(d, ray) {
    d.ray.ray.copy(ray); d.ray.camera = this.camera; const seen = new Set(), hits = [];
    this.scene3d.partsGroup.updateMatrixWorld();
    for (const h of d.ray.intersectObjects(this.scene3d.cullForRay(ray, d.objs), true)) {
      let o = h.object; while (o && o.userData.partId === undefined) o = o.parent;
      const id = o?.userData.partId; if (!o || (o.visible === false && !o.userData.inJoin) || seen.has(id) || !this.store.get(id)) continue;
      seen.add(id); hits.push({ id, hit: h });
    }
    return hits;
  },
  screenOf(v) { this.camera.updateMatrixWorld(); const q = _v.copy(v).project(this.camera), r = this.canvas.getBoundingClientRect(); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; },
  // what the grabbed piece stands on or hangs from
  beginSurfaceDrag(p) {
    const lead = p.base.find((b) => b.id === p.clickId) || p.base[0], def = this.def(lead.type), size = defSize(def, lead).map((v, i) => v * (lead.scale?.[i] ?? 1));
    const ex = new Set(p.base.map((b) => b.id)), base = partBase(def, lead), [fx, fz] = footprint(def, lead, size[0], size[2]);
    const d = { lead, def, h: size[1], fx, fz, ex, base, objs: this.surfacePickables(ex), ray: new THREE.Raycaster(), ignore: new Set(), gap: 0, wall: null, keepY: 0, alt: false };
    const under = this.restHeight(base[0], base[2], fx, fz, base[1] + SUNK, null, d.objs), stands = under !== null && Math.abs(base[1] - under) < 0.1;
    if (goesOnWall(def) || !stands) { // hanging on a wall? its back first, then the other sides
      const a = partYaw(lead), from = new THREE.Vector3(base[0], base[1] + size[1] / 2, base[2]);
      for (const [turn, reach] of [[180, size[2] / 2], [0, size[2] / 2], [90, size[0] / 2], [-90, size[0] / 2]]) {
        const dir = new THREE.Vector3(Math.sin(a + turn * DEG), 0, Math.cos(a + turn * DEG)), ray = new THREE.Ray(from, dir);
        const hit = this.dragHits(d, ray)[0]; if (!hit || hit.hit.distance > reach + 0.2) continue;
        const face = this.faceAt(hit, ray); if (face.kind !== 'side') continue;
        d.wall = { turn: totalYawDeg(lead) - face.out / DEG }; d.A = from.clone().addScaledVector(dir, reach); break;
      }
    }
    if (!d.wall) { d.gap = under === null ? 0 : base[1] - under; d.A = new THREE.Vector3(base[0], under ?? base[1], base[2]); }
    const [ax, ay] = this.screenOf(d.A); d.off = [ax - p.x, ay - p.y];
    for (const h of this.dragHits(d, this.dragRay(d, p.x, p.y))) { if (h.hit.point.distanceTo(d.A) < 0.35) break; d.ignore.add(h.id); }
    return d;
  },
  dragRay(d, x, y) {
    const r = this.canvas.getBoundingClientRect(); _ndc.set(((x + d.off[0] - r.left) / r.width) * 2 - 1, -((y + d.off[1] - r.top) / r.height) * 2 + 1);
    this.camera.updateMatrixWorld(); d.ray.setFromCamera(_ndc, this.camera); return d.ray.ray.clone();
  },
  // Shift or Alt pressed or let go in the middle of a drag
  redrag() { const p = this.ptr; if (p?.kind !== 'move' || !p.started) return false; this.dragMove(p); return true; },
  dragMove(p) {
    if (this._placePlane) return this._placePlane.drag ? this._placePlane.drag(p) : this.dragOnLane(p);
    const d = (p.drag ||= this.beginSurfaceDrag(p)), free = this.shift || !this.snap;
    // Alt began this drag when it makes a copy: it means "stay at this height" only once it has been let go
    if (!this.alt) p.altFree = true; const flat = this.alt && !(p.dupCmd && !p.altFree);
    if (flat && !d.alt) d.keepY = p.off?.[1] ?? 0; d.alt = flat;
    const ray = this.dragRay(d, this.mouse.x, this.mouse.y), level = Math.abs(this.cam.pitch) < LEVEL_VIEW;
    const hits = this.dragHits(d, ray); for (const id of d.ignore) if (!hits.some((h) => h.id === id)) d.ignore.delete(id);
    const hit = flat ? null : hits.find((h) => !d.ignore.has(h.id)); let face = hit && this.faceAt(hit, ray);
    if (level && face && !(face.kind === 'side' && (d.wall || goesOnWall(d.def)))) face = null;
    const B = d.base; let to = null;
    if (face?.kind === 'side') {
      const one = p.base.length === 1, wp = this.wallPlacement(face, d.lead, { free, hold: d.wall ? d.h / 2 : -d.gap, turn: d.wall?.turn || 0, keepTurn: true, objs: d.objs, ignore: d.ex });
      to = { x: wp.base[0] - B[0], y: wp.base[1] - B[1], z: wp.base[2] - B[2], deg: one && wp.wall.facing ? totalYawDeg(wp) - totalYawDeg(d.lead) : 0, wp };
      this.scene3d.setGuides(null);
    } else if (face) {
      to = this.dragSnap(p, face.point.x - B[0], face.point.z - B[2], free, face.point.y - B[1]);
      if (face.kind === 'under') to.y = face.point.y - d.h - B[1];
      else {
        let y = this.restHeight(B[0] + to.x, B[2] + to.z, d.fx, d.fz, face.point.y + 1, null, d.objs); if (y === null || y < face.point.y - 0.01) y = face.point.y;
        const s = Math.round(y / HEIGHT_STEP) * HEIGHT_STEP; if (!free && this.snapOn('y') && Math.abs(s - y) < 0.07) y = s;
        to.y = y + (d.wall ? 0 : d.gap) - B[1];
      }
    } else {
      const normal = level ? new THREE.Vector3(Math.sin(this.cam.yaw), 0, Math.cos(this.cam.yaw)) : DOWN;
      const at = d.A.clone(); if (flat) at.y += d.keepY;
      const v = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, at), new THREE.Vector3()); if (!v) return;
      const mv = v.sub(d.A), far = Math.max(60, this.cam.dist * 2.5), len = Math.hypot(mv.x, mv.z); if (len > far) { mv.x *= far / len; mv.z *= far / len; } // near the horizon
      let dy = flat ? d.keepY : 0;
      if (level && !flat) {
        dy = free ? mv.y : this.snapV(mv.y, 'y');
        const g = this.restHeight(B[0] + mv.x, B[2] + mv.z, d.fx, d.fz, B[1] + dy + 0.3, null, d.objs); if (!free && g !== null && Math.abs(B[1] + dy - g - d.gap) < 0.3) dy = g + d.gap - B[1];
      }
      to = this.dragSnap(p, mv.x, mv.z, free, dy); to.y = dy;
    }
    this.dragApply(p, to);
    // what it is on, a warning when it runs into a neighbour, and how far it floats
    const base = [B[0] + to.x, B[1] + to.y, B[2] + to.z], wp = to.wp;
    const tag = face ? this.placedOn({ onPart: face.part, surface: face.kind === 'top', under: face.kind === 'under', wall: wp?.wall, overlap: wp?.overlap, pos: base }) : flat ? `staying at ${+base[1].toFixed(2)} m` : null;
    this.ui.hoverTag(tag, this.mouse.x, this.mouse.y, 'place');
    const lead = this.store.get(d.lead.id);
    this.scene3d.showGhostFrames(wp?.overlap && lead ? [{ pos: base, size: this.scene3d.sizeOf(lead), yaw: partYaw(lead) }] : null, true);
    this.showLandingLine(face && face.kind !== 'top' ? null : base, d.objs);
    this.ui.refreshStatus();
  },
  dragSnap(p, dx, dz, free, dy = 0) {
    if (free) { this.scene3d.setGuides(null); return { x: dx, z: dz }; }
    p.snapCtx ??= this.buildSnapCtx(p.base); const [x, z] = this.snapToThings(p.snapCtx, this.snapV(dx, 'x'), this.snapV(dz, 'z'), dy); return { x, z };
  },
  dragApply(p, to) {
    const turn = to.deg ? to.deg * DEG : 0;
    this.liveApply(p.base, (b) => {
      const out = { pos: [r2(b.pos[0] + to.x), r2(b.pos[1] + to.y), r2(b.pos[2] + to.z)] };
      if (turn || p.turned) { // facing out from a wall, or back as it was
        Object.assign(out, splitYaw(totalYawDeg(b) + (to.deg || 0))); const routes = turn && rotateRoutes(b.props, turn); out.props = routes ? { ...b.props, ...routes } : structuredClone(b.props);
        if (to.wp) out.pos = [...to.wp.pos];
      }
      return out;
    });
    if (turn) p.turned = true;
    p.off = [r2(to.x), r2(to.y), r2(to.z)];
  },
  dragOnLane(p) {
    const pt = this.planeHit(p.planeY); if (!pt) return;
    const to = this.dragSnap(p, pt.x - p.grab.x, pt.z - p.grab.z, this.shift); to.y = 0; this.dragApply(p, to);
  },
};
