// Camera stream. Line of sight, whiskers, standoff (camera.md section 10; F1 redesign of occlusion handling).
//
// F1 rule: things BETWEEN the lens and the hero never pull the lens in -- they are dithered (gfx/occluderFade.js, shader
// level, works on batches / instances) and the hero's silhouette shows through (gfx/silhouette.js). The lens moves in only
// when its own spot would be INSIDE solid geometry, or when a genuine enclosing wall (indoors: ceiling + walls around,
// a big wall-like face) stands between, and never closer than minDist() unless the only alternative is a lens in a solid.
//
// new CameraCollision(rig)
//   .los(fc, dir, dist, quick) -> lens distance along dir. One swept sphere (r 0.3) finds the first solid; clear -> dist.
//      Hit: lens spot inside a solid -> (with out) a rise of <= 2.7 m that clears it (out.lift; the rig raises the lens
//      instead of zooming), else the farthest free spot in front of it (marching in, bisected); if that would crowd
//      the hero (< minDist) a free spot up to 3 m beyond is preferred (the solid is then looked through, dithered).
//      Lens spot free -> dist (dithered occluder), except indoors behind a big wall face / ceiling with >= MIN_IN of room ->
//      in front of it (the squeeze then prefers lowering / raising the view to more zoom). quick: no beyond search (cheap probes for the squeeze / recentre / cramp scan).
//   .whiskers(fc, yaw, pitch, dist) -> { yaw, pitch } pressures (rays at ±15° / ±30°, two per frame, alternating;
//      hills (normal.y > 0.5) add pitch instead of yaw; thin / small / camIgnore ignored; corridor -> 0)
//   .standoff(pos, fc, clipDist, dt) keeps the lens >= 0.24 m off faces, rises over the hero when pinned, never into a ceiling
//   .solidPoint(p) / .solidAt(p) : point (9 cm) / lens-sized (25 cm) inside a solid (narrow posts excepted: lensBlock)
//   .postNear(p) -> a narrow post within 0.9 m of the lens and nothing else (near-lens dissolve on)
//   .blockers(cam, pts, out) -> number of lens -> hero rays blocked by a solid; out = owners hit (occluder dither gate)
//   .clampFree(from, to, pad) pulls a probe point back out of the solid it would end in (p1_camera)
//   .enclosure(fc, scale) -> true when the hero is indoors (ceiling overhead and walls on >= 2 sides); cached 4 frames
//   .isThin(collider) -> 'narrow' | 'thin' | 'small' | false ; .rays = rays cast this frame (budget metric)
// F5 (maker camera control, secrets):
//   .isSecret(collider)  "camera can't see through" solids (part $camSolid, def / entity camSolid): never dithered, never
//      looked through -- los() keeps the lens on the hero's side of them whatever the crowding (secretHit)
//   .boxes = [{min, max, lens, view}]  camera blocker volumes (cam_blocker, set by the rig each frame): lens: the lens can't
//      enter or pass them (unless the hero is inside); view: nothing inside is dithered / ghosted (the rig's safe boxes)
//   .secretHit(fc, d, max) -> distance to the first secret solid / lens-blocking box along the ray (or null)
//   .inBlocker(pt) -> a lens-blocking box holds pt (and not the hero) ; .blockers(..., info) fills info.nearest (m from the
//      lens to the nearest dither-able hit), info.mask (bit per blocked point), info.secret (a secret solid stopped a ray)
import * as THREE from 'three';
import { MASK } from '../../core/constants.js';
import { clamp, smoothDamp, DEG } from './springs.js';

export const SECRET_R = 0.2;
export const CAST_R = 0.3, MIN_CLIP = 0.35, STAND = 0.24, MIN_DIST = 2.2, MIN_IN = 3.0, LIFT_MAX = 2.7;
const PROBES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]].map((a) => new THREE.Vector3(...a));
const _up = new THREE.Vector3(0, 1, 0);
const _o = new THREE.Vector3(), _o2 = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3();

// a pole / post / thin trunk: the lens may graze through it (see lensBlock)
export const isPole = (c) => !!c && c.maxX - c.minX < 0.6 && c.maxZ - c.minZ < 0.6;
const flagOf = (c, k) => !!(c?.flags?.[k] || c?.desc?.flags?.[k] || c?.owner?.def?.[k] || c?.owner?.[k]);
export const isSecretCollider = (c) => !!c && (flagOf(c, 'camSolid') || !!c.owner?.part?.props?.$camSolid);
const _bi = new THREE.Vector3();
// entry distance of the ray o + d * t (d unit) into box b within [0, max]; null when it misses or o is inside
export function rayBox(o, d, max, b) {
  let a = 0, z = max;
  for (const k of ['x', 'y', 'z']) {
    const dk = d[k], ok = o[k], lo = b.min[k], hi = b.max[k];
    if (Math.abs(dk) < 1e-9) { if (ok < lo || ok > hi) return null; continue; }
    let t0 = (lo - ok) / dk, t1 = (hi - ok) / dk; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
    if (t0 > a) a = t0; if (t1 < z) z = t1; if (a > z) return null;
  }
  return a > 0 ? a : null;
}
export const boxHas = (b, p, pad = 0) => p.x >= b.min.x - pad && p.y >= b.min.y - pad && p.z >= b.min.z - pad && p.x <= b.max.x + pad && p.y <= b.max.y + pad && p.z <= b.max.z + pad;

export class CameraCollision {
  constructor(rig) {
    this.rig = rig; this.rays = 0; this._ov = { out: [] }; this._wf = 0; this._wh = [null, null, null, null]; this.liftY = 0; this._lift = { v: 0 };
    this._encF = 0; this._enc = false; this.curClip = Infinity; this.pin = null; this._pinNext = null;
    this.boxes = [];
  }
  isSecret(c) { return isSecretCollider(c); }
  _heroIn(b) { const p = this.player?.pos; if (!p) return false; return boxHas(b, _bi.set(p.x, p.y + 0.9 * (this.player.scale || 1), p.z), 0.3); }
  inBlocker(pt) { for (const b of this.boxes) if (b.lens && boxHas(b, pt, 0.05) && !this._heroIn(b)) return true; return false; }
  // first secret solid / lens-blocking box along fc + d * [0, max] (d unit), or null
  secretHit(fc, d, max) {
    let best = null;
    // (boxes padded and solids swept with a 0.2 m sphere: a sight line grazing a secret wall's edge counts as crossing it)
    const pb = this._padB || (this._padB = { min: new THREE.Vector3(), max: new THREE.Vector3() });
    for (const b of this.boxes) {
      if (!b.lens || this._heroIn(b) || boxHas(b, fc)) continue;
      pb.min.copy(b.min).subScalar(SECRET_R); pb.max.copy(b.max).addScalar(SECRET_R);
      const t = rayBox(fc, d, max, pb); if (t != null && (best == null || t < best)) best = t;
    }
    const w = this.world;
    if (w && this._anySecret !== false) {
      this.rays++;
      const o = this._secOpts || (this._secOpts = { skipOneWay: true, filter: (c) => isSecretCollider(c) });
      const sw = typeof w.sweepSphere === 'function' ? w : typeof w.collision?.sweepSphere === 'function' ? w.collision : null;
      let h = null;
      try { h = sw ? sw.sweepSphere(fc, d, best ?? max, SECRET_R, MASK.SOLID, o) : w.raycast?.(fc, d, best ?? max, MASK.SOLID, o); } catch (e) { h = null; }
      if (h && (best == null || h.dist < best)) best = h.dist;
    }
    return best;
  }
  get world() { return this.rig.ctx.world; }
  get player() { return this.rig.ctx.player; }
  _ray(o, d, max, opts) { const w = this.world; if (!w?.raycast || !(max > 0)) return null; this.rays++; try { return w.raycast(o, d, max, MASK.SOLID, opts || { skipOneWay: true }); } catch (e) { return null; } }
  ignoredCollider(c) {
    if (!c) return true;
    if (c.flags?.oneWay || c.desc?.flags?.oneWay) return true;
    if (c.flags?.water || flagOf(c, 'camIgnore')) return true;
    const m = this.player?.mounted; if (m && c.owner && c.owner === m) return true;
    if (c.owner && c.owner === this.player) return true;
    return false;
  }
  // classify an occluder: narrow (both footprint extents < 1.2 m: pole / trunk / post), thin (def.camThin), small (all
  // extents < 2.3 m), or false (a real wall / block)
  isThin(c) {
    if (!c) return false;
    const ex = c.maxX - c.minX, ez = c.maxZ - c.minZ, ey = c.maxY - c.minY;
    if (ex < 1.2 && ez < 1.2) return 'narrow';
    if (flagOf(c, 'camThin')) return 'thin';
    if (ex < 2.3 && ez < 2.3 && ey < 2.3) return 'small';
    return false;
  }
  // colliders the lens has to stay out of. Poles / posts / thin trunks (both footprint extents < 0.6 m) are not among
  // them: the lens may graze through one (its faces are back-facing from inside, and the rig dissolves posts right at the
  // lens), which beats stepping a lens diameter around every pole it passes.
  lensBlock(c) { return !this.ignoredCollider(c) && !isPole(c); }
  // a narrow post within r of pt, and no other solid within r (the near-lens dissolve is then safe to switch on)
  postNear(pt, r = 0.9) {
    const w = this.world; if (!w?.overlapCylinder) return false;
    let l = null; try { l = w.overlapCylinder(_o2.set(pt.x, pt.y - r, pt.z), r, 2 * r, MASK.SOLID, this._ov); } catch (e) { return false; }
    let post = false;
    for (const c of l) { if (this.ignoredCollider(c)) continue; if (isPole(c)) post = true; else return false; }
    return post;
  }
  // a big wall-like collider (an enclosing wall can pull the lens in; props, posts and slabs never do)
  isWall(c) { if (!c || this.isThin(c)) return false; return c.maxY - c.minY >= 2.0 && Math.max(c.maxX - c.minX, c.maxZ - c.minZ) >= 2.3; }
  // a room boundary seen from inside: a big wall face, or a ceiling underside (normal pointing down) of real size
  isEnclosing(c, n) {
    const ny = n?.y ?? 0;
    if (Math.abs(ny) < 0.5) return this.isWall(c);
    return ny < -0.5 && !!c && Math.max(c.maxX - c.minX, c.maxZ - c.minZ) >= 3 && Math.min(c.maxX - c.minX, c.maxZ - c.minZ) >= 1.2;
  }
  // once per frame before the lens query: the eased lens distance (-Infinity on a snap) and the face the lens was held
  // in front of last frame
  beginFrame(curClip) { this.curClip = curClip; this.pin = curClip === -Infinity ? null : this._pinNext; this._pinNext = null; }
  minDist() { return MIN_DIST * Math.min(2, Math.max(0.6, this.player?.scale || 1)); }
  // indoors: something solid overhead (<= 9 m) and walls within 12 m on at least 3 of 4 sides (a bridge deck over a canyon
  // or a tree canopy is not a room). Recomputed every 4th frame.
  enclosure(fc, sc = 1, force = false) {
    if ((this._encF++ & 3) !== 0 && !force) return this._enc;
    const w = this.world; if (!w?.raycast) return (this._enc = false);
    const up = this._ray(fc, _up, 9 * sc, {});
    if (!up || this.ignoredCollider(up.collider) || up.collider?.flags?.oneWay) return (this._enc = false);
    let n = 0;
    for (let i = 0; i < 4 && n < 3; i++) { _w.set(i === 0 ? 1 : i === 1 ? -1 : 0, 0, i === 2 ? 1 : i === 3 ? -1 : 0); const h = this._ray(fc, _w, 12 * sc, {}); if (h && !this.ignoredCollider(h.collider) && Math.abs(h.normal?.y ?? 0) < 0.5) n++; }
    return (this._enc = n >= 3);
  }
  // first solid along fc + d * [0, max] for a lens-sized sphere (world.sweepSphere, else rays), or null
  _sweep(fc, d, max) {
    const w = this.world;
    const sw = typeof w.sweepSphere === 'function' ? w : typeof w.collision?.sweepSphere === 'function' ? w.collision : null;
    if (sw) {
      const o = this._sweepOpts || (this._sweepOpts = { skipOneWay: true, camera: true, ignore: null, filter: (c) => this.lensBlock(c) });
      o.ignore = this.player?.mounted || null; this.rays++;
      try { return sw.sweepSphere(fc, d, max, CAST_R, MASK.SOLID, o); } catch (e) { /* fall through to rays */ }
    }
    return this.sightHit(fc, _o2.copy(fc).addScaledVector(d, max + 0.25));
  }
  // farthest lens-free distance in [lo, hi] marching in from hi (hi itself is solid); lo when nothing is free
  _exitInward(fc, d, lo, hi) {
    const n = Math.min(16, Math.max(2, Math.ceil((hi - lo) / 0.35))), step = (hi - lo) / n;
    for (let i = 1; i <= n; i++) {
      const t = hi - i * step;
      if (!this.solidAt(_q.copy(fc).addScaledVector(d, t))) {
        let a = t, b = t + step; // a free, b solid
        for (let k = 0; k < 3; k++) { const m = (a + b) / 2; if (this.solidAt(_q.copy(fc).addScaledVector(d, m))) b = m; else a = m; }
        return a;
      }
    }
    return lo;
  }
  _freeBeyond(fc, d, a, b, step = 0.5) {
    for (let t = a + step; t <= b + 1e-6; t += step) if (!this.solidAt(_q.copy(fc).addScaledVector(d, t))) return t;
    return null;
  }
  // pt is below the wide, level floor h (a hit from above) that the hero is standing on or above. A platform the lens can
  // see past the edge of is not one: looking up at that from below is a fair view.
  underFloor(h, pt) {
    const c = h?.collider, p = this.player?.pos;
    if (!c || !p || !((h.normal?.y ?? 0) > 0.5) || this.ignoredCollider(c) || this.isThin(c)) return false;
    return p.y >= c.maxY - 0.3 && pt.y < c.maxY + 0.25 && pt.x > c.minX && pt.x < c.maxX && pt.z > c.minZ && pt.z < c.maxZ;
  }
  // lens distance along d from fc (see header)
  // out (optional): out.lift = metres the lens must rise to clear a solid instead of coming in (0 when not needed)
  los(fc, d, dist, quick = false, out = null) {
    const r = this._los(fc, d, dist, quick, out);
    if (!(r > 0) || (!this.boxes.length && this._anySecret === false)) return r;
    // F5: never past a secret solid or into a camera blocker (the lens stays on the hero's side, crowding or not)
    const s = this.secretHit(fc, d, r + CAST_R + 0.05);
    if (s == null) return r;
    if (out) out.lift = 0;
    return Math.max(MIN_CLIP, Math.min(r, s - CAST_R - 0.05));
  }
  _los(fc, d, dist, quick = false, out = null) {
    if (out) out.lift = 0;
    const w = this.world; if (!w || !(dist > 0)) return dist;
    const h = this._sweep(fc, d, dist + CAST_R);
    if (!h) return dist;
    const hd = Math.max(MIN_CLIP, (h.dist ?? 0) - 0.05);
    const minD = this.minDist();
    // a fast look down can carry the lens clean through a thin floor in one frame: under the floor he stands on is as bad
    // as inside it (seen from below there is nothing but the underside of the ground)
    const under = this.underFloor(h, _q.copy(fc).addScaledVector(d, dist));
    if (under || this.solidAt(_q)) {
      // raise before zoom: a ledge the hero dropped past, a crest, a low wall top -- a small rise clears the lens spot
      if (out && !this._enc) { // (indoors the lens stays in the room: in front of the wall, never up over it)
        const y0 = _q.y;
        for (let k = 0.3; k <= LIFT_MAX + 1e-6; k += 0.3) { _q.y = y0 + k; if (!this.solidAt(_q) && !(under && this.underFloor(h, _q))) { out.lift = k + 0.1; return dist; } }
        _q.y = y0;
      }
      if (under) return hd;
      // the lens spot itself is inside geometry: come out of it, as little as possible
      const dIn = this._exitInward(fc, d, Math.min(hd, dist), dist);
      if (quick) return dIn;
      if (this._enc && dIn >= MIN_IN) return dIn; // indoors: stay in the room, in front of the wall
      // a spawn / teleport frames in front of a wall with real room (nothing to stay continuous with)
      if (this.curClip === -Infinity && dIn >= MIN_IN) return dIn;
      // a post / thin slab the lens grazes: stepping just past it moves the lens less than coming in front of it.
      // "Less" is measured from where the lens IS (curClip), not from the wanted spot: a lens already resting in front of
      // the wall stays there instead of being sent through it to the far side.
      const ref = Number.isFinite(this.curClip) ? Math.min(this.curClip, dist) : dist;
      // (p3_motion_cam: up to 1 m past it when coming in front would pop the lens in by more than 0.6 m in one frame -- the
      // rig's solid check holds the lens just behind a thin board by the same rule; los must agree or the two alternate)
      const near = this._freeBeyond(fc, d, dist, dist + Math.min(ref - dIn > 0.6 ? 1.0 : 0.45, dist - dIn), 0.15);
      if (near != null && Math.abs(near - ref) < Math.abs(ref - dIn)) return near;
      if (dIn >= minD) return dIn;
      // that would crowd the hero: a free spot a little farther out looks through the solid instead (dithered)
      const dOut = this._freeBeyond(fc, d, dist, dist + 3);
      return dOut != null ? dOut : dIn;
    }
    // the lens is free and something stands between: dithered. Indoors, a big wall face pulls the lens in front of it
    // (the classic interior framing) as long as that leaves real room; closer than that it is looked through as well.
    // (only while the lens is on the hero's side of it: once the lens is out there, pulling it back would drag it through
    // the wall -- it stays out, looking through, until a clear line brings it in)
    // (S4 sweep: not only in detected rooms. A lens on the hero's side of a big wall / ceiling never eases out through it
    // -- the eased spot would enter the wall and step out on the far side, then pop back in once the hero walks away and
    // the wall sweeps over it. A spawn / teleport (curClip -Infinity) frames in front of such a wall the same way.)
    // "On the hero's side" = the lens rested in front of this same face last frame (pinned), or the face lies behind the
    // lens's current spot; a face that slides in between near the lens is looked through as before (F1). Outside a
    // detected room only walls count: a roof / deck / corridor ceiling overhead runs along the way the lens travels, so
    // looking through it from above stays stable.
    if (hd >= MIN_IN && hd < dist - 0.3 && this.isEnclosing(h.collider, h.normal) &&
        (this._enc ? hd >= this.curClip - 0.6 : Math.abs(h.normal?.y ?? 0) < 0.5 && (h.collider === this.pin || hd >= this.curClip - 0.1))) {
      if (out) this._pinNext = h.collider;
      return hd;
    }
    return dist;
  }
  // whiskers: returns yaw pressure (positive = rotate yaw +) and pitch pressure (0..1, look more from above)
  whiskers(fc, yaw, pitch, dist) {
    const w = this.world; if (!w?.raycast) return { yaw: 0, pitch: 0 };
    const pair = this._wf++ & 1; // frame A: ±15°, frame B: ±30°
    const ang = pair ? 30 * DEG : 15 * DEG, cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (let s = 0; s < 2; s++) {
      const y = yaw + (s ? -ang : ang);
      _w.set(-Math.sin(y) * cp, sp, -Math.cos(y) * cp);
      const h = this._ray(fc, _w, dist);
      let v = null;
      if (h && !this.ignoredCollider(h.collider)) {
        const th = this.isThin(h.collider, null, null);
        if (th !== 'narrow' && th !== 'small') v = { k: 1 - h.dist / dist, hill: (h.normal?.y ?? 0) > 0.5 };
      }
      this._wh[pair * 2 + s] = v;
    }
    // index: 0 = +15 (camera swung to +yaw side), 1 = -15, 2 = +30, 3 = -30
    let pPlus = 0, pMinus = 0, hill = 0;
    const W = [1, 1, 0.5, 0.5];
    for (let i = 0; i < 4; i++) { const v = this._wh[i]; if (!v) continue; if (v.hill) hill = Math.max(hill, v.k); else if (i % 2 === 0) pPlus += W[i] * v.k; else pMinus += W[i] * v.k; }
    let diff = pPlus - pMinus;
    if (pPlus > 0.05 && pMinus > 0.05 && Math.abs(diff) < 0.15) diff = 0; // corridor: let distance shorten instead
    // the whisker at +ang sits on the camera's +yaw side: blocked there -> rotate toward -yaw
    return { yaw: -diff, pitch: hill };
  }
  // (p2_reds) out of a solid toward the focus by the SMALLEST free step (0.12 m marches, then halving): it used to jump 30 % of
  // the way to the hero per try (a 2-3 m pull-in pop in one frame for a lens grazing a roof edge or a slope)
  _outToward(pos, fc, radius = 0.08, kart = null) {
    if (!this.solidPoint(pos, radius, kart)) return;
    const L = pos.distanceTo(fc); if (!(L > 1e-3)) return;
    _w.copy(fc).sub(pos).divideScalar(L); const p0 = _o.copy(pos);
    for (let t = 0.12; t < L; t += 0.12) {
      pos.copy(p0).addScaledVector(_w, t);
      if (!this.solidPoint(pos, radius, kart)) { let a = t - 0.12, b = t; for (let k = 0; k < 3; k++) { const m = (a + b) / 2; pos.copy(p0).addScaledVector(_w, m); if (this.solidPoint(pos, radius, kart)) a = m; else b = m; } pos.copy(p0).addScaledVector(_w, b); return; }
    }
    pos.copy(fc);
  }
  standoff(pos, fc, clipDist, dt) {
    const w = this.world; if (!w?.raycast) return;
    this._outToward(pos, fc);
    const close = clamp((1.3 - clipDist) / (1.3 - MIN_CLIP), 0, 1);
    let lift = 0;
    if (close > 0) {
      lift = close * 1.1;
      const h = this._ray(pos, _up, lift + STAND, {});
      if (h && !h.collider?.flags?.oneWay) lift = Math.max(0, h.dist - STAND);
    }
    if (close > 0) this.liftY = Math.min(smoothDamp(this.liftY, lift, this._lift, 0.12, dt), lift); // ease up, never into a ceiling
    else this.liftY = smoothDamp(this.liftY, 0, this._lift, 0.15, dt);
    if (this.liftY > 0.005) { pos.y += this.liftY; if (this.solidPoint(pos)) { pos.y -= this.liftY; this.liftY = 0; this._lift.v = 0; } }
    // near-plane guard: only probe when something solid is near the lens
    if (this._near(pos)) {
      for (let k = 0; k < PROBES.length; k++) {
        const pd = PROBES[k]; const h = this._ray(pos, pd, STAND, {});
        if (h && this.lensBlock(h.collider)) pos.addScaledVector(pd, h.dist - STAND);
      }
      this._outToward(pos, fc);
    }
  }
  _near(pt) {
    const w = this.world; if (!w?.overlapCylinder) return false;
    let l = null; try { l = w.overlapCylinder(_o2.set(pt.x, pt.y - STAND - 0.02, pt.z), STAND + 0.02, 2 * STAND + 0.04, MASK.SOLID, this._ov); } catch (e) { return false; }
    for (const c of l) if (this.lensBlock(c)) return true;
    return false;
  }
  solidPoint(pt, r = 0.08, kart = null) {
    if (this.boxes.length && this.inBlocker(pt)) return true;
    const w = this.world; if (!w?.overlapCylinder) return false;
    let l = null; try { l = w.overlapCylinder(_o2.set(pt.x, pt.y - r, pt.z), r, 2 * r, MASK.SOLID, this._ov); } catch (e) { return false; }
    for (const c of l) {
      if (!this.lensBlock(c)) continue;
      // Upright collision cylinders overestimate tilted decks. Inside the
      // current lane verify against the same swept surface the kart drives.
      // Rails, ceilings, other pieces and secret solids still block.
      const seg = kart?.mode === 'track' && kart.track?.segs[kart.seg];
      if (seg && c.flags.kartDeck && seg.owner === c.owner && !this.isSecret(c)) {
        const hit = kart.track.locate(pt.toArray(), { minH: -2, maxH: 5, slack: 0 });
        if (hit?.seg === kart.seg && hit.h > r + 0.25) continue;
      }
      return true;
    }
    return false;
  }
  solidAt(pt) {
    if (this.boxes.length && this.inBlocker(pt)) return true;
    const w = this.world; if (!w?.overlapCylinder) return false;
    let l = null; try { l = w.overlapCylinder(_o2.set(pt.x, pt.y - 0.25, pt.z), 0.25, 0.5, MASK.SOLID, this._ov); } catch (e) { return false; }
    for (const c of l) if (this.lensBlock(c)) return true;
    return false;
  }
  // first blocking hit on the segment a -> b (stops 0.25 m short of b), or null; h.dist measured from a
  sightHit(a, b) {
    _w.copy(b).sub(a); const L = _w.length(); if (L < 0.4) return null;
    let from = 0;
    for (let k = 0; k < 3; k++) {
      const h = this._ray(from ? _o.copy(a).addScaledVector(_w, from / L) : a, _w, L - from - 0.25);
      if (!h) return null;
      if (!this.ignoredCollider(h.collider)) { h.dist += from; return h; }
      from += h.dist + 0.05;
    }
    return null;
  }
  // (p1_camera) rise that takes a lens spot out of the solid it is in (0 when it is free; -1 when no rise <= LIFT_MAX
  // clears it), the same search los() makes for out.lift
  liftAt(pt) {
    if (!this.solidAt(pt)) return 0;
    _q.copy(pt);
    for (let k = 0.3; k <= LIFT_MAX + 1e-6; k += 0.3) {
      _q.y = pt.y + k; if (this.solidAt(_q)) continue;
      let a = k - 0.3, b = k; for (let i = 0; i < 4; i++) { const m = (a + b) / 2; _q.y = pt.y + m; if (this.solidAt(_q)) a = m; else b = m; }
      return b + 0.1;
    }
    return -1;
  }
  // (p1_camera) the lens can rise straight up from pt by h without passing through a solid (0.25 m steps)
  riseFree(pt, h) {
    const n = Math.max(1, Math.ceil(h / 0.25));
    for (let i = 1; i <= n; i++) { _o.set(pt.x, pt.y + (h * i) / n, pt.z); if (this.solidAt(_o)) return false; }
    return true;
  }
  // (p1_camera) pull `to` back toward `from` so it stays in free space: the first solid on from -> to stops it `pad` short.
  // Probe points around / ahead of the hero (side rays, predicted chest / feet / head) must never end inside the wall he
  // presses into: a lens -> point ray would then be "blocked" by that wall, the dither gate opened (mostly hidden!) and the
  // peephole stippled the very wall beside him. Returns true when it was clamped.
  clampFree(from, to, pad = 0.1) {
    _w.copy(to).sub(from); const L = _w.length(); if (L < 1e-4) return false;
    _w.divideScalar(L);
    const h = this._ray(from, _w, L + pad);
    if (!h || this.ignoredCollider(h.collider)) return false;
    to.copy(from).addScaledVector(_w, Math.max(0, Math.min(L, h.dist - pad)));
    return true;
  }
  // nothing solid (one-way / camIgnore / mount excluded) on the segment a -> b (stops 0.25 m short of b)
  sightClear(a, b) {
    _w.copy(b).sub(a); const L = _w.length(); if (L < 0.4) return true;
    let from = 0;
    for (let k = 0; k < 3; k++) {
      const h = this._ray(from ? _o.copy(a).addScaledVector(_w, from / L) : a, _w, L - from - 0.25);
      if (!h) return true;
      if (!this.ignoredCollider(h.collider)) return false;
      from += h.dist + 0.05;
    }
    return true;
  }
  // lens -> hero rays blocked by a solid; owners hit go to out (null owner -> the collider). info (optional):
  // { nearest: m from the lens to the nearest blocking (dither-able) hit, mask: bit i = pts[i] blocked, secret: a secret
  // solid stopped a ray }. Secret solids stop the ray but never count as blocking (they are never dithered).
  blockers(cam, pts, out = new Set(), ground = null, feetY = -Infinity, info = null) {
    out.clear(); if (info) { info.nearest = Infinity; info.mask = 0; info.secret = false; }
    const w = this.world; if (!w?.raycast) return 0;
    let n = 0;
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      _w.copy(pt).sub(cam); const L = _w.length(); if (L < 0.3) continue;
      let from = 0, blocked = false;
      for (let k = 0; k < 4; k++) {
        const h = this._ray(from ? _o.copy(cam).addScaledVector(_w, from / L) : cam, _w, L - from - 0.25);
        if (!h) break;
        const c = h.collider, e = c?.owner;
        // the floor the hero stands on only counts above the feet (its own top face is never 'between')
        const floorHit = ground && c === ground && cam.y + (_w.y * (from + h.dist)) / L < feetY + 0.3;
        if (!this.ignoredCollider(c) && !floorHit) {
          if (isSecretCollider(c)) { if (info) info.secret = true; break; }
          blocked = true; out.add(e || c);
          if (info && from + h.dist < info.nearest) info.nearest = from + h.dist;
        }
        from += h.dist + 0.05;
      }
      if (blocked) { n++; if (info) info.mask |= 1 << i; }
    }
    return n;
  }
}
