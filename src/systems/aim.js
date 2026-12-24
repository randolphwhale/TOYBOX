// F3 (Aiming) owns. ONE aim service for every aimed thing: loadout weapons, franchise gear (through combat.fire), spells,
// thrown props, craft guns and the HUD crosshair. Root design (the user's report: "aimed shots are off-centre"):
//   1. the aim TARGET is found by a ray from the camera through the exact crosshair screen point (= the canvas centre: the
//      camera looks straight down its own axis, no view offset) against world SOLID colliders and live actors (finite
//      capsules, caps included), up to AIM_MAX m; the ray starts at the hero's depth so walls behind the hero never block it;
//   2. shots leave the muzzle / hand and fly to that point (parallax correction: the muzzle sits right of / below the camera
//      ray in the over-the-shoulder view), with an exact ballistic solution for arcing projectiles (matches the
//      semi-implicit Euler integration ProjectileEntity uses, so the simulated arc passes through the point);
//   3. optional, subtle aim assist (Two Hands scheme default, off for keys + mouse; controls option `aimAssist`);
//   4. crosshair feedback: hot (enemy under it / assisted), blocked marker (the muzzle line is obstructed before the target),
//      hit marker (ProjectileEntity -> markHit; a kill shows none), all positioned by reticle().
//
// getAim(ctx) -> the service (one per ctx; also merged into ctx.aim, keeping ctx.aim.active / yaw used by the camera):
//   aiming()                               true while the hero aims (loadout aim / ctx.aim.active / camera aim mode)
//   trace({max}) -> {origin, dir, point, entity, dist, normal, collider, camOrigin, camDir, camDist, assisted, hit}
//                                          cached per substep (ctx.tick) and camera pose; origin = hero chest, dir = chest -> point
//                                          (the shape combat.aimRay() always had; returned objects are fresh copies)
//   muzzle(out)                            the held item's tip (or the hand / chest when nothing is held)
//   shotDir(from, target, speed, gravity, out) -> {dir, speed, reachable, t}   unit dir from -> target (ballistic when g > 0)
//   aimFrom(from, speed, gravity, out)     shotDir toward the current trace point
//   correctShot(from, dir, rec, speed) -> bool   combat.fire calls this for player shots fired WITHOUT {aimed:true} while
//                                          aiming: a dir within 20 deg (40 deg for arcing shots) of the aim line is re-aimed
//                                          from the real spawn point to the target, keeping the caller's spread / fan offset
//   craftConverge(craft, dir?, out)        craft guns: point where every gun mount converges (nose ray hit, else 45 m ahead)
//   reticle() -> {x, y (css px in the HUD root), ndcX, ndcY, mode:'aim'|'flight'|null, hot, blocked:{x,y}|null}
//   markHit({kind:'hit'|'kill', pos})      hit feedback (emits 'aimHit'); hitT / hitKind read by the HUD
//   setRayProvider(id, fn(o, d) -> bool, priority?) / setReticleProvider(id, fn(out, S), priority?) -> unset()   (W4K hooks:
//                                          a provider that returns true owns the crosshair ray; reticle providers patch the result)
// Pure helpers (exported for tests): solveBallistic, simulateBallistic, crosshairCss, rotateLike, rayCapsule.
import * as THREE from 'three';
import { bodyPoint, fromBody, intoBody, modelPoint, sceneToActive } from '../play/actorFrame.js';
import { MASK } from '../core/constants.js';

export const AIM_MAX = 120;          // m, crosshair ray reach
export const CRAFT_CONVERGE = 45;    // m, craft gun convergence when the nose ray hits nothing (dogfight HUD uses the same)
const SUB = 1 / 120;                 // nominal substep (World: dt / ceil(dt / 0.01)) for the Euler drop correction
const DEG = Math.PI / 180;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _n = new THREE.Vector3();

// ------------------------------------------------------------------ pure helpers
// Ballistic aim from -> to at muzzle speed `speed` under gravity g (m/s^2, down). Low arc. Unreachable: the max-reach lob
// toward the target (45 deg on the flat). maxBoost > 1 lets the speed rise (up to speed * maxBoost) to reach (thrown props).
// Compensates the semi-implicit Euler drop (g * t * dt / 2) of a projectile integrated with substep `dt`.
export function solveBallistic(from, to, speed, g, out, o = {}) {
  const dt = o.dt ?? SUB, maxBoost = o.maxBoost ?? 1;
  const dx = to.x - from.x, dz = to.z - from.z, Dh = Math.hypot(dx, dz);
  let dy = to.y - from.y;
  if (!(g > 0) || !(speed > 0)) { out.set(dx, dy, dz); if (out.lengthSq() < 1e-12) out.set(0, 0, 1); out.normalize(); return { dir: out, speed, reachable: true, t: Math.hypot(dx, dy, dz) / Math.max(1e-3, speed) }; }
  if (Dh < 1e-3) { out.set(0, Math.sign(dy) || 1, 0); return { dir: out, speed, reachable: dy <= (speed * speed) / (2 * g), t: 0 }; }
  const hx = dx / Dh, hz = dz / Dh;
  let v = speed, th = Math.PI / 4, reachable = true, t = 0;
  for (let it = 0; it < 3; it++) {
    const dyE = dy + (it ? g * t * dt * 0.5 : 0);
    let v2 = v * v, disc = v2 * v2 - g * (g * Dh * Dh + 2 * dyE * v2);
    if (disc < 0 && maxBoost > 1) { // raise the speed just enough (cheapest arc), capped
      const vmin = Math.sqrt(g * (dyE + Math.hypot(dyE, Dh))) * 1.02;
      v = Math.min(Math.max(v, vmin), speed * maxBoost); v2 = v * v; disc = v2 * v2 - g * (g * Dh * Dh + 2 * dyE * v2);
    }
    if (disc >= 0) { th = Math.atan((v2 - Math.sqrt(disc)) / (g * Dh)); reachable = true; }
    else { th = Math.PI / 4 + 0.5 * Math.atan2(dyE, Dh); reachable = false; }
    t = Dh / Math.max(1e-3, v * Math.cos(th));
  }
  out.set(hx * Math.cos(th), Math.sin(th), hz * Math.cos(th));
  return { dir: out, speed: v, reachable, t };
}
// integrate like ProjectileEntity (v.y -= g dt; p += v dt) and return the closest approach to `to` (tests)
export function simulateBallistic(from, dir, speed, g, to, dt = SUB, maxT = 12) {
  const p = from.clone(), v = dir.clone().normalize().multiplyScalar(speed); let best = p.distanceTo(to);
  for (let t = 0; t < maxT; t += dt) {
    v.y -= g * dt; const a = p.clone(); p.addScaledVector(v, dt);
    const ab = p.clone().sub(a), l2 = ab.lengthSq(); const k = l2 > 0 ? Math.max(0, Math.min(1, to.clone().sub(a).dot(ab) / l2)) : 0;
    best = Math.min(best, a.addScaledVector(ab, k).distanceTo(to));
    if (p.y < to.y - 50) break;
  }
  return best;
}
// the crosshair's CSS position inside the HUD root: the canvas centre. Always CSS px from getBoundingClientRect (never the
// canvas' device-pixel width), so devicePixelRatio and letterboxing cannot shift it.
export function crosshairCss(canvasRect, hudRect, dpr = 1) { // eslint-disable-line no-unused-vars
  return { x: canvasRect.left - (hudRect?.left || 0) + canvasRect.width / 2, y: canvasRect.top - (hudRect?.top || 0) + canvasRect.height / 2 };
}
// rotate v by the rotation that takes unit `base` to unit `target` (keeps a pellet's offset from the aim line)
export function rotateLike(v, base, target) { _q.setFromUnitVectors(_a.copy(base).normalize(), _b.copy(target).normalize()); return v.applyQuaternion(_q); }
// ray (o, unit d) vs vertical capsule-ish cylinder: base y0, height h, radius r (side + top / bottom caps). -> t or -1
export function rayCapsule(o, d, cx, y0, cz, r, h) {
  let best = Infinity;
  const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z;
  if (a > 1e-10) {
    const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, disc = b * b - a * c;
    if (disc >= 0) { const s = Math.sqrt(disc); for (const t of [(-b - s) / a, (-b + s) / a]) { if (t < 0) continue; const y = o.y + d.y * t; if (y >= y0 && y <= y0 + h) { best = Math.min(best, t); break; } } }
  }
  if (Math.abs(d.y) > 1e-8) for (const yy of [y0, y0 + h]) { const t = (yy - o.y) / d.y; if (t < 0 || t >= best) continue; const x = o.x + d.x * t - cx, z = o.z + d.z * t - cz; if (x * x + z * z <= r * r) best = t; }
  return best === Infinity ? -1 : best;
}

// ------------------------------------------------------------------ service
const SERVICES = new WeakMap();
const CANDS = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
export function getAim(ctx) {
  if (!ctx) return null;
  let s = SERVICES.get(ctx);
  if (!s) { s = createAim(ctx); SERVICES.set(ctx, s); }
  // merge into ctx.aim (World builds a plain {active, yaw, ray}); keep the camera's fields
  const ca = ctx.aim;
  if (ca && ca !== s && ca.trace !== s.trace) for (const k of SERVICE_KEYS) ca[k] = s[k];
  else if (!ca) ctx.aim = Object.assign({ active: false, yaw: 0, ray: () => s.trace() }, pick(s));
  return s;
}
const SERVICE_KEYS = ['aiming', 'setRayProvider', 'setReticleProvider', 'trace', 'muzzle', 'shotDir', 'aimFrom', 'correctShot', 'craftConverge', 'reticle', 'markHit', 'assistDeg', 'service'];
const setProv = (list, id, fn, priority) => {
  const i = list.findIndex((x) => x.id === id); if (i >= 0) list.splice(i, 1);
  if (typeof fn === 'function') { list.push({ id, fn, priority: +priority || 0 }); list.sort((a, b) => b.priority - a.priority); }
  return () => { const k = list.findIndex((x) => x.id === id && x.fn === fn); if (k >= 0) list.splice(k, 1); };
};
const pick = (s) => Object.fromEntries(SERVICE_KEYS.map((k) => [k, s[k]]));

export function createAim(ctx) {
  let cache = null, cacheKey = '', cacheFrame=null;
  const feet=new THREE.Vector3(), rayO=new THREE.Vector3(), rayD=new THREE.Vector3();
  const out = {}; // reticle result (reused)
  const S = {
    hitT: 0, hitKind: null, hitAt: 0, lastShot: null, stats: { traces: 0 },
    service: null,
    aiming() {
      const p = ctx.player; if (!p || p.dead || p.mounted) return false;
      return !!(p.loadout?.aiming || ctx.aim?.active || ctx.camera?.activeMode === 'aim');
    },
    assistDeg() {
      const inp = ctx.input; const o = inp?.bindings?.opts?.aimAssist ?? inp?.opts?.aimAssist;
      const fam = inp?.family || inp?.bindings?.scheme || '';
      const on = o == null ? /^(th|keys|keysIJKL)$/.test(String(fam)) : !!o;
      return on ? 5 : 0;
    },
    // W4K hooks: providers replace the crosshair ray / adjust the reticle (view kit: shots along the aim cursor in side / top views)
    //   setRayProvider(id, fn(o, d) -> true when it set the ray, priority = 0)  (null fn removes); highest priority first
    //   setReticleProvider(id, fn(out, S) -> void, priority = 0)  patches the reticle result after the built-in pass
    _rayP: [], _retP: [],
    setRayProvider(id, fn, priority = 0) { return setProv(S._rayP, id, fn, priority); },
    setReticleProvider(id, fn, priority = 0) { return setProv(S._retP, id, fn, priority); },
    camRay(o, d) {
      for (const pr of S._rayP) { try { if (pr.fn(o, d) === true) return true; } catch (e) { /* a provider failed: fall through */ } }
      const cam = ctx.camera?.camera;
      if (cam?.isCamera) { cam.updateMatrixWorld?.(); cam.getWorldPosition(o); cam.getWorldDirection(d); sceneToActive(ctx,o); sceneToActive(ctx,d); return true; }
      const p = ctx.player, yaw = ctx.camera?.yaw ?? p?.yaw ?? 0, pitch = (ctx.camera?.pitch ?? 0.38) - 0.3;
      if (p?.pos) fromBody(ctx,p,o.set(-Math.sin(yaw)*4,2,-Math.cos(yaw)*4)).add(p.pos); else o.set(0, 2, 0);
      fromBody(ctx,p,d.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)));
      return false;
    },
    // ---------------------------------------------------------------- the crosshair ray
    trace(opts = {}) {
      const max = opts.max ?? AIM_MAX;
      const camO = new THREE.Vector3(), camD = new THREE.Vector3(0, 0, 1);
      S.camRay(camO, camD);
      const key = (ctx.tick ?? 0) + '|' + max + '|' + camO.x.toFixed(4) + ',' + camO.y.toFixed(4) + ',' + camO.z.toFixed(4) + '|' + camD.x.toFixed(5) + ',' + camD.y.toFixed(5) + ',' + camD.z.toFixed(5);
      const frame=ctx.worldRef?.gravity?.inFrame || null;
      if (cache && frame===cacheFrame && key === cacheKey) return copy(cache);
      S.stats.traces++;
      const p = ctx.player, sc = p?.scale || 1;
      const origin = p?.pos ? bodyPoint(ctx,p,1.2*sc,new THREE.Vector3()) : camO.clone();
      // start at the hero's depth (walls / posts between lens and hero are faded, never aimed at)
      const skip = p?.pos ? Math.max(0, _a.copy(origin).sub(camO).dot(camD) - 0.3 * sc) : 0;
      let best = max, normal = null, collider = null, entity = null, hit = false;
      const rc = ctx.world?.raycast;
      if (rc) {
        let h = null; try { h = rc.call(ctx.world, _b.copy(camO).addScaledVector(camD, skip), camD, max - skip, MASK.SOLID, { ignore: p?.mounted || null }); } catch (e) { h = null; }
        if (h && !h.collider?.flags?.oneWay) { best = skip + h.dist; normal = h.normal ? new THREE.Vector3().copy(h.normal) : null; collider = h.collider || null; hit = true; }
      }
      // live actors under the crosshair (finite cylinders, caps included, 0.12 m grace)
      const ents = ctx.entities || [];
      for (const e of ents) {
        if (!e || !e.isActor || e === p || e === p?.mounted || e.alive === false || e.dead || e.dying || e.isProjectile || e._act === 2 || !e.body || e.carriedBy) continue;
        if (e.friendly || e.isPal || e.inactive) continue;
        // Physics already includes actor scale. Cast in the receiver's
        // upright axes, regardless of which actors the simulation rotated.
        const r = (e.body.radius ?? 0.5) + 0.12, hh = e.body.height ?? 1;
        bodyPoint(ctx,e,0,feet);
        intoBody(ctx,e,rayO.subVectors(camO,feet));
        intoBody(ctx,e,rayD.copy(camD));
        const t = rayCapsule(rayO,rayD,0,0,0,r,hh);
        if (t < 0 || t < skip - r || t > best) continue;
        best = t; hit = true; normal = null; collider = null; entity = e.isProp ? null : e; // props stop the ray, never 'hot'
      }
      let assisted = false;
      const point = camO.clone().addScaledVector(camD, best);
      // subtle aim assist: an enemy within assistDeg of the crosshair (line of sight) pulls the target onto its centre
      const ad = S.assistDeg();
      if (!entity && ad > 0) {
        let bestA = ad * DEG, cand = null;
        for (const e of ents) {
          if (!e?.isEnemy || e.dead || e.dying || e.alive === false || e.friendly || e.isPal || e.inactive || e.carriedBy || e===p?.mounted || e._act === 2 || !e.body) continue;
          const c = bodyPoint(ctx,e,(e.body.height ?? 1)*.5,_a);
          const v = _b.copy(c).sub(camO); const t = v.dot(camD); if (t < skip || t > Math.min(best + 2, 60)) continue;
          const ang = Math.acos(Math.min(1, t / v.length())); if (ang >= bestA) continue;
          let blocked = null; try { const L = c.distanceTo(origin); blocked = rc ? rc.call(ctx.world, origin, _c.copy(c).sub(origin).normalize(), Math.max(0, L - (e.body.radius ?? 0.4)), MASK.SOLID) : null; } catch (er) { blocked = null; }
          if (blocked && blocked.collider?.owner !== e) continue;
          bestA = ang; cand = e;
        }
        if (cand) { entity = cand; assisted = true; hit = true; bodyPoint(ctx,cand,(cand.body.height ?? 1)*.5,point); best = point.distanceTo(camO); normal = null; collider = null; }
      }
      const dir = point.clone().sub(origin); const dist = dir.length();
      if (dist > 1e-4) dir.divideScalar(dist); else dir.copy(camD);
      cache = { origin, dir, point, entity, dist, normal, collider, camOrigin: camO, camDir: camD, camDist: best, assisted, hit, max };
      cacheKey = key; cacheFrame=frame;
      return copy(cache);
    },
    // ---------------------------------------------------------------- muzzle / directions
    muzzle(outV = new THREE.Vector3()) {
      const p = ctx.player; if (!p?.pos) return outV.set(0, 1, 0);
      try { if (p.loadout?._muzzle) return p.loadout._muzzle(outV); } catch (e) {}
      if (p.model?.heldTipWorld?.(outV)) return modelPoint(ctx,p,outV);
      return fromBody(ctx,p,outV.set(Math.sin(p.yaw)*.5+Math.cos(p.yaw)*.25,1.1*(p.scale||1),Math.cos(p.yaw)*.5-Math.sin(p.yaw)*.25)).add(p.pos);
    },
    shotDir(from, target, speed, gravity, outV = new THREE.Vector3(), o = {}) {
      const g = (gravity || 0) * (o.raw ? 1 : (ctx.gravityScale ?? 1));
      const p=ctx.player, frame=p?.gravityFrame;
      if (g>0 && frame && !ctx.worldRef?.gravity?.inFrame) {
        const solution=solveBallistic(from.clone().applyQuaternion(frame.inv),target.clone().applyQuaternion(frame.inv),speed,
          g*(o.raw?1:(frame.strength??1)),outV,o);
        solution.dir.applyQuaternion(frame.q);
        return solution;
      }
      return solveBallistic(from, target, speed, g, outV, o);
    },
    // ProjectileEntity collides by a ray along its CENTRE line (plus its radius of reach) and impacts where that line meets
    // the surface, so the centre is aimed exactly at the point (no radius offset)
    aimFrom(from, speed, gravity, outV = new THREE.Vector3(), o = {}) { const tr = S.trace(); return S.shotDir(from, tr.point, speed, gravity, outV, o); },
    // ---------------------------------------------------------------- central correction (combat.fire)
    correctShot(from, dir, rec, speed) {
      if (!S.aiming() || !from || !dir) return false;
      if (dir.lengthSq() < 1e-10) return false;
      const tr = S.trace(), p = ctx.player;
      if (from.distanceTo(tr.point) < 0.05) return false;
      const g = (rec?.gravity || 0);
      // which aim line did the caller mean? franchise code aims along aim.dir (chest -> target), the camera's forward, the
      // hero's facing (= camera yaw while aiming), or a flattened version of those. The nearest one is the caller's base;
      // its offset from that base (a fan / spread pattern) is kept, the base itself is replaced by muzzle -> target.
      const d0 = _a.copy(dir).normalize();
      const fy = p ? p.yaw : Math.atan2(tr.camDir.x, tr.camDir.z);
      const cands = CANDS;
      cands[0].copy(tr.dir); cands[1].copy(tr.camDir); cands[2].set(Math.sin(fy), 0, Math.cos(fy));
      cands[3].set(tr.dir.x, 0, tr.dir.z); cands[4].set(tr.camDir.x, 0, tr.camDir.z);
      let base = null, ang = Infinity;
      // (arcing shots: their pitch is the caller's own lob guess and gets replaced, so only the yaw picks the base)
      const yaw0 = Math.atan2(d0.x, d0.z);
      for (const c of cands) { if (c.lengthSq() < 1e-8) continue; c.normalize(); const a = g > 0 ? Math.abs(wrapA(yaw0 - Math.atan2(c.x, c.z))) : d0.angleTo(c); if (a < ang) { ang = a; base = c; } }
      if (!base || ang > (g > 0 ? 40 : 20) * DEG) return false; // fired somewhere else on purpose (rings, backward shots)
      const sol = S.shotDir(from, tr.point, speed || rec?.speed || 20, g, _c);
      const corr = sol.dir;
      // keep the caller's offset: yaw always (fans), pitch only when spread-sized (< 3 deg) and the shot flies straight
      const yawOff = wrapA(Math.atan2(d0.x, d0.z) - Math.atan2(base.x, base.z));
      let pitOff = Math.asin(clamp(d0.y, -1, 1)) - Math.asin(clamp(base.y, -1, 1));
      if (g > 0 || Math.abs(pitOff) > 3 * DEG) pitOff = 0;
      const yaw = Math.atan2(corr.x, corr.z) + yawOff, pit = clamp(Math.asin(clamp(corr.y, -1, 1)) + pitOff, -1.55, 1.55);
      const len = dir.length();
      dir.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)).multiplyScalar(len);
      S.lastShot = { from: from.clone(), target: tr.point.clone(), t: ctx.time ?? 0 };
      return true;
    },
    // ---------------------------------------------------------------- craft guns
    craftConverge(craft, dir = null, outV = new THREE.Vector3()) {
      const c = _a.set(craft.pos.x, craft.pos.y + (craft.body?.height ?? craft.rec?.height ?? 1) * 0.5, craft.pos.z);
      const f = dir ? _b.copy(dir).normalize() : _b.set(Math.sin(craft.yaw || 0) * Math.cos(craft.pitch || 0), -Math.sin(craft.pitch || 0), Math.cos(craft.yaw || 0) * Math.cos(craft.pitch || 0));
      let d = CRAFT_CONVERGE;
      const r0 = (craft.body?.radius ?? 1) + 0.5;
      try {
        const h = ctx.world?.raycast?.(_c.copy(c).addScaledVector(f, r0), f, 90, MASK.SOLID, { ignore: craft });
        if (h && h.collider?.owner !== craft && !h.collider?.flags?.oneWay) d = h.dist + r0; // converge on what the nose points at
      } catch (e) {}
      for (const e of ctx.entities || []) {
        if (!e?.isActor || e === craft || e === ctx.player || e.dead || e.dying || e.isProjectile || e.friendly || !e.body || e._act === 2) continue;
        const t = rayCapsule(c, f, e.pos.x, e.pos.y, e.pos.z, (e.body.radius ?? 0.5) + 0.2, e.body.height ?? 1);
        if (t > r0 && t < d) d = t;
      }
      return outV.copy(c).addScaledVector(f, Math.max(4, d));
    },
    // ---------------------------------------------------------------- HUD
    reticle() {
      const cam = ctx.camera?.camera, p = ctx.player;
      out.mode = null; out.hot = false; out.blocked = null; out.ndcX = 0; out.ndcY = 0;
      if (!cam?.isCamera || !p || p.dead) return out;
      const m = p.mounted;
      if (m && (m.isCraft || m.rec?.model) && m.rec?.weapons?.length) {
        const cv = S.craftConverge(m, null, _n);
        cam.updateMatrixWorld?.();
        const v = _a.copy(cv).project(cam);
        out.mode = 'flight'; out.ndcX = clamp(v.x, -0.95, 0.95); out.ndcY = clamp(v.y, -0.92, 0.92);
        if (v.z > 1) { out.ndcX = 0; out.ndcY = 0; }
        return out;
      }
      if(ctx.firstPerson?.active){out.mode='aim';out.assisted=false;return out}
      if (!S.aiming() && ctx.camera?.activeMode !== 'aim') return out;
      out.mode = 'aim';
      const tr = S.trace();
      out.hot = !!(tr.entity && !tr.entity.dead);
      out.assisted = !!tr.assisted;
      // blocked: the muzzle line meets a solid well before the target (classic over-the-shoulder corner case)
      try {
        const mz = S.muzzle(_b), L = mz.distanceTo(tr.point);
        if (L > 1.2) {
          const d = _c.copy(tr.point).sub(mz).divideScalar(L);
          const h = ctx.world?.raycast?.(mz, d, L - 0.35, MASK.SOLID);
          if (h && h.dist < L - 0.6 && !h.collider?.flags?.oneWay && h.collider?.owner !== tr.entity) {
            cam.updateMatrixWorld?.(); const v = _a.copy(mz).addScaledVector(d, h.dist).project(cam);
            if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) out.blocked = { ndcX: v.x, ndcY: v.y };
          }
        }
      } catch (e) {}
      for (const pr of S._retP) { try { pr.fn(out, S); } catch (e) { /* provider failed: keep the built-in reticle */ } }
      return out;
    },
    markHit(o = {}) {
      S.hitKind = o.kind === 'kill' ? 'kill' : 'hit'; S.hitT = S.hitKind === 'kill' ? 0.38 : 0.22; S.hitAt = ctx.time ?? 0;
      try { ctx.events?.emit('aimHit', { kind: S.hitKind, pos: o.pos || null }); } catch (e) {}
    },
  };
  S.service = S;
  return S;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const copy = (c) => ({ ...c, origin: c.origin.clone(), dir: c.dir.clone(), point: c.point.clone(), normal: c.normal ? c.normal.clone() : null, camOrigin: c.camOrigin.clone(), camDir: c.camDir.clone() });
