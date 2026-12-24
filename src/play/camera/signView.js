// One composition per Read panel. The camera springs, input bearing, player zoom
// and authored hints stay in their normal frame. Only the visible boom, focus
// and lens get an offset, which fades away on release.
import { Vector3, Matrix3 } from 'three';
import { sceneToActive } from '../actorFrame.js';
import { clamp, DEG, wrap } from './springs.js';
import { MANUAL_HOLD } from './autoAlign.js';

const MAX_TURN = 32 * DEG;
const up = new Vector3(0, 1, 0);
const path = new Vector3();

// Sample the actual text surfaces. A signpost carries two opposite planes,
// course boards only one, and a projector with no lettering has no shot.
// Group co-facing letters on the same board, including the fridge magnets.
function surfaces(rig, entity) {
  const root = entity?.object3D, faces = [];
  if (!root || !root.visible) return faces;
  root.updateWorldMatrix(true, true);
  root.traverse(node => {
    const g = node.geometry;
    // Static batching hides the source draw and keeps its transforms.
    if ((!node.visible && !entity._batched) || g?.type !== 'PlaneGeometry') return;
    const m = node.matrixWorld, n = new Vector3(0, 0, 1).applyNormalMatrix(new Matrix3().getNormalMatrix(m));
    const p = new Vector3().setFromMatrixPosition(m);
    sceneToActive(rig.ctx, p);
    sceneToActive(rig.ctx, n);
    const w = g.parameters.width * new Vector3().setFromMatrixColumn(m, 0).length();
    const h = g.parameters.height * new Vector3().setFromMatrixColumn(m, 1).length();
    if (!(w > .02 && h > .02 && Math.abs(n.y) < .8)) return;
    const f = faces.find(a => a.n.dot(n) > .99);
    if (f) {
      f.p.lerp(p, 1 / ++f.count);
      f.w += w;
      f.h = Math.max(h, f.h);
    } else faces.push({ p, n, w, h, count: 1 });
  });
  return faces;
}

function blocked(rig, entity, a, b) {
  path.subVectors(b, a);
  const length = path.length();
  const hit = rig.collision._ray(a, path.normalize(), length - .03, { ignore: entity, skipOneWay: true });
  return hit && !rig.collision.ignoredCollider(hit.collider);
}

// The hat sits above the 1.6 m collision body. Sample the writing, including
// its bottom line, against Lad's approximate silhouette. The open-panel plan
// visits a few alternatives once, so this stays out of the ordinary frame.
const hull = [[.4,.38],[.88,.46],[1.43,.49],[1.92,.205]];
function coverage(p, face, eye) {
  const { p: center, n, w, h } = face;
  const scale = p.scale || 1, x = p.pos.x - eye.x, z = p.pos.z - eye.z;
  let count = 0;
  for (let i = -4; i <= 4; i++) {
    const dx = center.x + n.z * w * i * .1 - eye.x;
    const dz = center.z - n.x * w * i * .1 - eye.z;
    for (let j = -2; j <= 2; j++) {
      const dy = center.y + h * j * .22 - eye.y;
      const length2 = dx * dx + dy * dy + dz * dz;
      for (const [rise, radius] of hull) {
        const y = p.pos.y + rise * scale - eye.y;
        const t = (x * dx + y * dy + z * dz) / length2;
        if (t <= 0 || t >= 1) continue;
        const a = dx * t - x, b = dy * t - y, c = dz * t - z;
        if (a * a + b * b + c * c < (radius * scale) ** 2) { count++; break; }
      }
    }
  }
  return count;
}

// Project the centre and upper edge on a unit focal plane. A very tall
// board may still be above the frame after moving the focus. Ease the boom
// down only as far as needed, without changing the player's pitch setting.
function fitHeight(rig, y, z, height) {
  const reach = rig.clipDist, pitch = rig.pitch, half = Math.tan(rig.camera.fov * .5 * DEG);
  const rise = (a, top) => {
    const c = Math.cos(a), s = Math.sin(a), h = top ? y + height * .5 : y;
    return (h * c + z * s) / Math.max(.1, reach + z * c - h * s);
  };
  const high = a => rise(a, true) > half * .79 || rise(a, false) > half * .5;
  let a = pitch;
  if (y > 0 && high(a)) {
    a = Math.min(pitch, Math.max(rig.level.pitchMin, -3 * DEG, pitch - 24 * DEG));
    let end = pitch;
    for (let i = 0; i < 7; i++) {
      const m = (a + end) * .5;
      if (high(m)) end = m;
      else a = m;
    }
  }
  const extent = Math.max(rise(a, false) / .48, rise(a, true) / .79);
  return { tilt: a - pitch, topFov: 2 * Math.atan(extent) / DEG };
}

function plan(rig, p, entity) {
  const faces = surfaces(rig, entity);
  if (!faces.length) return null;
  const cur = sceneToActive(rig.ctx, rig.camera.position.clone());
  const base = p.gravityFrame ? p.pos.clone().addScaledVector(up, (p.height || 1.6) * .55) : rig.follow.focus;
  const candidates = [], reach = rig.clipDist, pitch = rig.pitch;
  for (const face of faces) {
    const { p: center, n, w, h } = face;
    const wanted = wrap(Math.atan2(-n.x, -n.z) - rig.yaw);
    // Don't cross the board or sweep around a one-sided board to find text.
    if (Math.abs(wanted) > 99 * DEG || cur.clone().sub(center).dot(n) < -.4) continue;
    const turn = clamp(wanted, -MAX_TURN, MAX_TURN);
    const angles = new Set([turn, 0, turn * .6, MAX_TURN, -MAX_TURN]);
    for (const side of [-1, 1]) {
      angles.add(side * 23 * DEG);
      angles.add(clamp(wanted + side * 23 * DEG, -MAX_TURN, MAX_TURN));
    }
    for (const a of angles) {
      const yaw = rig.yaw + a;
      const shift = center.clone().sub(base);
      const depth = shift.x * Math.sin(yaw) + shift.z * Math.cos(yaw);
      // Leave the dialogue its own space below the board. Keep Lad in view
      // even at the foot of a tall sign or at the far end of a wide one.
      const y = clamp(shift.y + .4 * depth * Math.tan(pitch) - reach * .075, -.72, Math.min(2.6, reach * .28));
      shift.y = 0;
      shift.multiplyScalar(.6).clampLength(0, 1.45).y = y;
      const z = depth - shift.x * Math.sin(yaw) - shift.z * Math.cos(yaw);
      const fitHeightResult = fitHeight(rig, center.y - base.y - y, z, h);
      // A modest rise can see over a hat without yawing off a straight
      // approach. At close range a near shoulder may instead be clearer.
      const lift = Math.max(0, Math.min(18 * DEG, 44 * DEG - pitch, rig.level.pitchMax - pitch));
      for (let i = 0; i <= 6; i++) {
        const tilt = i ? lift * i / 6 : fitHeightResult.tilt;
        const eye = rig._dirFor(yaw, pitch + tilt, new Vector3()).multiplyScalar(reach).add(base).add(shift);
        const dist = eye.distanceTo(center), dot = n.dot(path.subVectors(eye, center).normalize());
        if (!(dot > .25 && dist > 1)) break;
        const hidden = coverage(p, face, eye);
        // A tiny overlap near one edge shouldn't turn a wide board almost
        // edge-on. Favour broad projected letters and the approach bearing.
        const score = dot - Math.max(0, .82 - dot) * 2 - Math.abs(a) * .15
          - Math.abs(tilt) * .05 - (hidden ? .35 + hidden / 17 : 0);
        const fit = 2 * Math.atan(Math.max(w / rig.camera.aspect, h) / (dist * 1.25)) / DEG;
        candidates.push({ eye, center, score, turn: a, tilt, shift,
          fov: Math.max(fit, fitHeightResult.topFov, rig.camera.fov * .79, 44) });
        if (!hidden || !lift || fitHeightResult.tilt < 0) break;
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates) {
    if (rig.collision.inBlocker(c.eye) || rig.collision.solidPoint(c.eye, .13) ||
        blocked(rig, entity, c.eye, c.center) || blocked(rig, entity, c.eye, base)) continue;
    // The boom follows an arc, so check the middle of the sweep as well.
    const mid = rig._dirFor(rig.yaw + c.turn * .5, pitch + c.tilt * .5, new Vector3())
      .multiplyScalar(reach).add(base).addScaledVector(c.shift, .5);
    if (rig.collision.inBlocker(mid) || rig.collision.solidPoint(mid, .13) ||
        blocked(rig, entity, cur, mid) || blocked(rig, entity, mid, c.eye)) continue;
    return { k: 0, t: 0, shift: c.shift, turn: c.turn, tilt: c.tilt, fov: c.fov,
      duration: .4 + Math.hypot(c.turn, c.tilt) * .4 };
  }
  return null;
}

export function updateSignView(rig, dt, p, V, look, zoom) {
  const panel = rig.ctx._npcHub?.panel;
  const sign = panel?.kind === 'dialogue' && panel.owner?.isSign ? panel : null;
  if (!sign && !rig._readPanel && !rig.readView) return;
  const view = rig.ctx.kits?.view;
  const disabled = rig.activeMode !== 'follow' || rig.level.style !== 'free' ||
    rig.level.manual !== 'full' || rig.level.yawRange != null ||
    (view?.kind && view.kind !== 'free') || view?.key === 'first' ||
    V.top || V.pose || V.poseFrom || rig.bossT || rig.recentreTw || rig._cutBlend || rig._steady ||
    rig.ctx.firstPerson?.active || p.dead;
  if (disabled) rig.readView = null;
  if (sign !== rig._readPanel) {
    rig._readPanel = sign;
    if (sign && !disabled && !rig.readView && rig.manualT >= MANUAL_HOLD && rig.clipDist >= 3.6)
      rig.readView = plan(rig, p, sign.owner.entity);
  }
  const shot = rig.readView;
  if (!shot) return;
  if (look.dyaw && !shot.cancelled) {
    // The first deliberate hand adjustment starts where the eye already is.
    rig.yaw = wrap(rig.yaw + shot.turn * shot.k);
    shot.turn = 0;
  }
  if (look.dpitch && !shot.cancelled) {
    rig.pitch = clamp(rig.pitch + shot.tilt * shot.k, rig.level.pitchMin, rig.level.pitchMax);
    shot.tilt = 0;
  }
  if (!sign || look.active || zoom || rig.manualT < MANUAL_HOLD || sign.owner.inactive) shot.cancelled = true;
  shot.t = clamp(shot.t + (shot.cancelled ? -dt : dt) / shot.duration, 0, 1);
  shot.k = shot.t * shot.t * (3 - 2 * shot.t);
  if (shot.cancelled && shot.t <= 0) rig.readView = null;
}
