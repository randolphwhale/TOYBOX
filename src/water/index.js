// Wave 1 Water stream (V1-07; PLAN3 3.4, CONTRACTS3.md section 5). Non-solid water volumes of any shape and size, moving
// bodies (any water part accepts $motion), currents / whirlpools / bubble streams, rising and draining water, and the swim
// query everything else uses. Collision shapes are the Collision stream's (box, cyl, poly, sphere, capsule); body.water is
// filled by CollisionWorld.moveBody (_waterInfo) and enriched here with zone currents (current / whirl / bubble_stream parts).
//
// Collider flags (ColliderDesc.flags) for water:
//   { solid:false, water:true, waterMode:'pool'|'blob', current?:[vx,vy,vz] (m/s, local to the part's yaw), shape3, liquid?, drag? }
//   'pool' = flat surface on top (surface swim, dive); 'blob' = closed body (free 3D swim, no gravity).
// body.water (filled by Collision, enriched here) = { surfaceY, depth, bottomY, collider, mode, inside, frac, exitNormal{x,y,z},
//   vel{x,y,z} (the volume's own velocity), current{x,y,z} (world m/s: flags.current + zones), air (in a bubble stream),
//   liquid, drag (0 = water .. 0.6 = goo), body (the WaterBody entity or null) }
//
// waterCollider(spec) -> ColliderDesc | ColliderDesc[]
//   spec = { shape:'box'|'cylinder'|'sphere'|'capsule'|'poly'|'tube', size:[w,h,d], radius?, radii?, length?, axis?, poly?,
//            pts? (tube: [[x,y,z],...] axis points, local unscaled), closed?, flowAlong? (tube current m/s along the path),
//            mode?:'pool'|'blob', current?, offset?, liquid? ('lava' makes a non-swimmable lava hazard volume) }
//   Tubes become a chain of overlapping spheres along a smooth curve (exact enough: < 4 % radius ripple at the seams).
// sampleWater(ctx, pos, out?, {above=0, below=0}?) -> { inWater, mode, surfaceY, depth, bottomY, inside, dist, exitNormal, vel,
//   current, air, liquid, drag, collider, body } | null      Point query (swimming, floaters, splash fx, underwater view). Never throws.
// createWater(ctx) -> ctx.water = {
//   sample(pos, out?, opts?), bodies: WaterBody[] (live water entities), zones: Zone[] (current / whirl / bubble parts),
//   add(body) / remove(body), addZone(z) -> remove(), find(name|null) -> bodies (name = props.name, a $group, '#type'; null = all),
//   setLevel(name|null, y, seconds?)  surface to WORLD height y (null = every pool + the tide); returns bodies affected
//   drain(name|null, seconds?), fill(name|null, seconds?), mark(name|null, markName, seconds?)
//   action(args)  rule action waterLevel: {group|target|name, value: relative metres | mark | 'drain' | 'fill' | '+2' | 'next',
//                 y?: absolute world height, seconds|time?}; also {do:'drain'}. Returns bodies affected.
//   tint (0..1 camera submersion, eased), update(dt), frameUpdate(dt), dispose() }
//   edges: where the water ends for a swimmer, whatever its shape and whichever way is up (edge.js)
// underwaterTint(ctx, cameraPos) -> 0..1 (how submerged the camera is)
// Player hand-off (Feel stream, src/play/player/swim.js): swim.js reads body.water and applies current + vel itself and sets
// player.handlesWaterFlow = true (a player with a swimSub field, i.e. swim.js installed, counts too); otherwise this system carries a swimming player with the water's velocity and currents
// (addExternalVelocity, horizontal + upward) so moving blobs and currents already work with the legacy swim.
import * as THREE from 'three';
import { WATER_MODES, WATER_SHAPES } from '../core/constants.js';
import { createWaterFx } from './fx.js';
import { createUnderwater } from './underwater.js';
import { createDive } from './dive.js';
import { LOOK, dip } from './look.js';
import { liquidOf } from './render.js';
import { createEdges } from './edge.js';

const fin = (v, d) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d);
const V3 = () => ({ x: 0, y: 0, z: 0 });
const _l = [0, 0], _q = [0, 0];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), turnTo = new THREE.Quaternion();
const _cs = { dist: 0, n: { x: 0, y: 1, z: 0 } };
export const LIQUID_DRAG = { water: 0, goo: 0.6, fizz: 0, ink: 0.15, soup: 0.3, lava: 0 };

// ---------------------------------------------------------------- colliders
export function waterCollider(spec = {}) {
  const [w, h, d] = Array.isArray(spec.size) ? spec.size.map((v) => +v || 1) : [4, 1, 4];
  const shape = spec.shape === 'tube' ? 'tube' : WATER_SHAPES.includes(spec.shape) ? spec.shape : 'box';
  const mode = WATER_MODES.includes(spec.mode) ? spec.mode : shape === 'sphere' || shape === 'capsule' || shape === 'tube' ? 'blob' : 'pool';
  const liquid = typeof spec.liquid === 'string' ? spec.liquid : 'water';
  const flags = liquid === 'lava'
    ? { solid: false, hazard: 'lava', shape3: shape, liquid }
    : { solid: false, water: true, waterMode: mode, shape3: shape, liquid, drag: LIQUID_DRAG[liquid] ?? 0 };
  if (Array.isArray(spec.current)) flags.current = spec.current.map((v) => +v || 0);
  if (liquid === 'fizz') flags.current = [(flags.current?.[0] || 0), (flags.current?.[1] || 0) + 2.2, (flags.current?.[2] || 0)];
  const offset = Array.isArray(spec.offset) ? spec.offset.map((v) => +v || 0) : [0, 0, 0];
  switch (shape) {
    case 'cylinder': return { shape: 'cyl', offset, radius: +spec.radius || w / 2, h, flags };
    case 'sphere': return Array.isArray(spec.radii) ? { shape: 'sphere', offset, radii: spec.radii.map((v) => +v || 1), flags } : { shape: 'sphere', offset, radius: +spec.radius || w / 2, flags };
    case 'capsule': return { shape: 'capsule', offset, radius: +spec.radius || Math.min(w, h) / 2, length: +spec.length || Math.max(w, d, h), axis: spec.axis || 'x', flags };
    case 'poly': return { shape: 'poly', offset, poly: Array.isArray(spec.poly) ? spec.poly : [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], h, flags };
    case 'tube': return tubeColliders(spec, flags);
    default: return { shape: 'box', offset, half: [w / 2, d / 2], h, flags };
  }
}
// sphere chain along a centripetal Catmull-Rom curve through spec.pts (local, unscaled)
export function tubeCurve(pts, closed = false) {
  const v = (pts || []).map((p) => new THREE.Vector3(fin(p[0], 0), fin(p[1], 0), fin(p[2], 0)));
  if (v.length < 2) v.push(new THREE.Vector3(0, 0, 1));
  if (v.length === 2) { const m = v[0].clone().lerp(v[1], 0.5); v.splice(1, 0, m); }
  return new THREE.CatmullRomCurve3(v, closed, 'centripetal');
}
function tubeColliders(spec, flags) {
  const r = Math.max(0.2, +spec.radius || 1.5);
  const curve = spec.curve || tubeCurve(spec.pts, !!spec.closed);
  const L = curve.getLength();
  let step = r * 0.5; const maxN = 260;
  if (L / step > maxN) step = Math.min(r * 0.9, L / maxN);
  const n = Math.max(2, Math.ceil(L / step) + (spec.closed ? 0 : 1));
  const flow = fin(spec.flowAlong, 0);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = spec.closed ? i / n : i / (n - 1);
    const p = curve.getPointAt(t);
    const f = { ...flags };
    if (flow) { const tan = curve.getTangentAt(t); f.current = [tan.x * flow + (flags.current?.[0] || 0), tan.y * flow + (flags.current?.[1] || 0), tan.z * flow + (flags.current?.[2] || 0)]; }
    out.push({ shape: 'sphere', offset: [p.x, p.y - r, p.z], radius: r, flags: f });
  }
  return out;
}

// ---------------------------------------------------------------- point query
function colMethods(c) { return typeof c.topLocal === 'function' && typeof c.closestLocal === 'function'; }
export function sampleWater(ctx, pos, out, opts) {
  try { return sampleImpl(ctx, pos, out, opts); } catch (e) { return null; }
}
function sampleImpl(ctx, pos, out, opts, col = ctx?.world?.collision) {
  if (!pos) return null;
  const above = opts?.above ?? 0, below = opts?.below ?? 0;
  let best = null, bestSurf = -Infinity, bestBot = 0, deep = null, deepSd = Infinity;
  if (col?.query) {
    const list = col.query(pos.x - 0.01, pos.z - 0.01, pos.x + 0.01, pos.z + 0.01);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.enabled || !c.flags.water || !colMethods(c)) continue;
      const l = c.toLocal(pos.x, pos.z, _l); if (c.closestLocal(l[0], l[1], _q) > 1e-6) continue;
      const surf = c.topLocal(l[0], l[1]), bot = c.bottomLocal(l[0], l[1]);
      if (pos.y > surf + above || pos.y < bot - below || surf <= bot) continue;
      if (surf > bestSurf) { best = c; bestSurf = surf; bestBot = bot; }
      if (c.flags.waterMode === 'blob' && typeof c.sdf === 'function') { const sd = c.sdf(pos.x, pos.y, pos.z); if (sd < deepSd) { deepSd = sd; deep = c; } }
    }
  } else {
    const w = ctx?.world?.waterAt?.(pos, above); if (!w) return null;
    best = w.collider; bestSurf = w.surfaceY; bestBot = -Infinity;
  }
  if (!best) return null;
  if(best.flags.waterMode==='blob' && deep){
    best=deep;const l=best.toLocal(pos.x,pos.z,_l);
    bestSurf=best.topLocal(l[0],l[1]);bestBot=best.bottomLocal(l[0],l[1]);
  }
  const f = best.flags || {};
  const o = out || {};
  o.inWater = true; o.mode = f.waterMode === 'blob' ? 'blob' : 'pool';
  o.surfaceY = bestSurf; o.depth = bestSurf - pos.y; o.bottomY = bestBot; o.inside = pos.y <= bestSurf && pos.y >= bestBot;
  o.collider = best; o.body = best.owner?.isWater ? best.owner : null;
  o.liquid = f.liquid || 'water'; o.drag = fin(f.drag, 0);
  o.exitNormal = o.exitNormal || V3(); o.vel = o.vel || V3(); o.current = o.current || V3();
  const nc = o.mode === 'blob' && deep ? deep : best;
  const chainOwner = nc.owner?.cfg?.chain ? nc.owner : null;
  if (o.mode === 'blob' && chainOwner && chainOwner.chainSample(pos.x, pos.y, pos.z, _cs)) {
    o.dist = _cs.dist; o.exitNormal.x = _cs.n.x; o.exitNormal.y = _cs.n.y; o.exitNormal.z = _cs.n.z;
  } else if (o.mode === 'blob' && typeof nc.outwardNormal === 'function') {
    nc.outwardNormal(pos.x, pos.y, pos.z, _n); o.exitNormal.x = _n.x; o.exitNormal.y = _n.y; o.exitNormal.z = _n.z;
    o.dist = typeof nc.sdf === 'function' ? Math.max(0, -nc.sdf(pos.x, pos.y, pos.z)) : Math.max(0, o.depth);
  } else { o.exitNormal.x = 0; o.exitNormal.y = 1; o.exitNormal.z = 0; o.dist = Math.max(0, o.depth); }
  if (typeof best.velocityAt === 'function') best.velocityAt(pos.x, pos.z, _v); else _v.copy(best.vel || _v.set(0, 0, 0));
  const bw = o.body?.velW; if (bw && bw.lengthSq() > 1e-8) { if (best.vel) _v.sub(best.vel); _v.add(bw); } // measured over whole frames: the collider's own is doubled in one substep and 0 in the next
  o.vel.x = _v.x; o.vel.y = _v.y; o.vel.z = _v.z;
  const cc = o.mode === 'blob' && deep ? deep : best;
  if (typeof cc.currentWorld === 'function') cc.currentWorld(_v); else _v.set(0, 0, 0);
  o.current.x = _v.x; o.current.y = _v.y; o.current.z = _v.z;
  o.air = false;
  const W = ctx?.water;
  if (W?.zones?.length) addZones(W.zones, pos.x, pos.y, pos.z, o);
  return o;
}
function addZones(zones, x, y, z, o) {
  for (let i = 0; i < zones.length; i++) {
    const zn = zones[i];
    if (!zn || zn.off || (zn.owner && (zn.owner.inactive || zn.owner.alive === false))) continue;
    try { if (zn.contains(x, y, z)) { zn.flow(x, y, z, _p.set(0, 0, 0)); o.current.x += _p.x; o.current.y += _p.y; o.current.z += _p.z; if (zn.air) o.air = true; } } catch (e) { /* */ }
  }
}

// ---------------------------------------------------------------- system
export function createWater(ctx) {
  const col = ctx?.world?.collision || null;
  const deps = ctx?.worldRef?.deps || {};
  const fx = createWaterFx(ctx);
  let uw = null; let dive = null; // the view under the successor's water // created lazily on the first render frame (needs the real camera + scene)
  const S = { k: 0, surf: null, tint: new THREE.Color(), deep: new THREE.Color(), glow: 0 };
  const track = new Map(); // body -> {in, t}
  const tmp={},point=new THREE.Vector3(),dir=new THREE.Vector3(),chest=new THREE.Vector3();
  // Blobs and tube chains are authored in world space. Project only the
  // returned vectors, never approximate a stretched volume by a rotated box.
  function sample(pos,out,opts){
    const f=ctx.worldRef?.gravity?.inFrame;
    if(!f)return sampleWater(ctx,pos,out,opts);
    const raw=sampleImpl(ctx,point.copy(pos).applyQuaternion(f.q),out,opts,col);
    if(!raw)return null;
    if(raw?.mode==='blob'){
      for(const v of [raw.vel,raw.current,raw.exitNormal]){
        dir.copy(v).applyQuaternion(f.inv);v.x=dir.x;v.y=dir.y;v.z=dir.z;
      }
      raw.surfaceY=pos.y+raw.dist;raw.depth=raw.dist;
      return raw;
    }
    const pool=sampleWater(ctx,pos,out,opts);
    return pool?.mode==='blob'?null:pool;
  }

  // enrich body.water after the collision move: zone currents, air, liquid info (Collision fills the rest)
  // (CollisionWorld.onWater runs after each moveBody that reported body.water, before onMoveBody)
  const hook = (b) => { try { enrich(b); } catch (e) { /* never break movement */ } };
  if (col) col.onWater = hook;
  function enrich(b) {
    const w = b?.water; if (!w) return;
    const c = w.collider, f = c?.flags || {};
    if (!w.exitNormal) w.exitNormal = { x: 0, y: 1, z: 0 };
    if (!w.vel) w.vel = V3(); if (!w.current) w.current = V3();
    if (w.mode === undefined) w.mode = f.waterMode === 'blob' ? 'blob' : 'pool';
    w.liquid = f.liquid || 'water'; w.drag = fin(f.drag, 0); w.body = c?.owner?.isWater ? c.owner : null; w.air = false;
    const bw = w.body?.velW;
    if (bw && Math.abs(w.vel.x) + Math.abs(w.vel.y) + Math.abs(w.vel.z) < 1e-6 && bw.lengthSq() > 1e-8) { w.vel.x = bw.x; w.vel.y = bw.y; w.vel.z = bw.z; }
    if (w.mode === 'blob' && w.body?.cfg?.chain && b.pos && w.body.chainSample(b.pos.x, b.pos.y + (b.height || 1.6) * 0.5, b.pos.z, _cs)) {
      w.exitNormal.x = _cs.n.x; w.exitNormal.y = _cs.n.y; w.exitNormal.z = _cs.n.z; w.dist = _cs.dist;
    }
    if (W.zones.length && b.pos) addZones(W.zones, b.pos.x, b.pos.y + (b.height || 1.6) * 0.5, b.pos.z, w);
  }

  // Water too thin to swim in: he runs through it as on land, and it splashes. A crown of drops and a ring where he steps or lands in it, drops and a ring at
  // every stride, and now and then a faint ring while he stands in it
  const foot = new THREE.Vector3(), low = {}, spot = new THREE.Vector3();
  function wade(p, tr, up, dt) {
    const k = p.scale || 1, s = p.mounted || p.riding ? null : sampleWater(ctx, foot.copy(p.pos).addScaledVector(up, 0.04 * k), low), was = tr.feet; if (!s || s.liquid === 'lava') { if (was && p.vel) { const out = point.copy(p.vel).dot(up); if (out > 2) { wet(was.at, was.normal, was.fresh, 0.34, 6, 1.2, k); p._audio?.('water_step', { pitch: 1.1, volume: 0.8 }); } } tr.feet = null; return; }
    const at = surfacePoint(s, foot, was?.at || new THREE.Vector3()), fresh = !!s.body?.cfg?.fresh, normal = (was?.normal || new THREE.Vector3()).copy(s.exitNormal), v = point.copy(p.vel || _v.set(0, 0, 0)).sub(s.vel), down = -v.dot(normal), run = v.projectOnPlane(normal).length();
    if (!was && !p.grounded && s.mode === 'pool' && s.surfaceY - s.bottomY > 1.05 * k) { tr.drop = Math.max(tr.drop || 0, down); return; } // on his way into deep water (swim.js has the sound of that), or down to a floor that stands high in it
    if (!was) { const hit = Math.min(1, Math.max(0, down, tr.drop || 0) / 14); tr.drop = 0; wet(at, normal, fresh, 0.34 + 0.5 * hit, 5 + Math.round(hit * 12), 1.4 + 2.4 * hit, k); p._audio?.(...(hit > 0.3 ? ['splash', { pitch: 1.5 - 0.3 * hit, volume: 0.25 + 0.45 * hit }] : ['water_step', { volume: 0.8 }])); tr.feet = { at, normal, fresh, gone: 0, still: 0, side: 1 }; return; }
    was.fresh = fresh; if (run > 0.6) { was.still = 0; was.gone += run * dt; } else was.still += dt;
    const stride = (0.75 + 0.05 * run) * k; // longer steps when he runs
    if (was.gone > stride) { was.gone = 0; was.side = -was.side; const q = Math.min(1, run / 9); spot.crossVectors(normal, v).normalize().multiplyScalar(0.13 * k * was.side).add(at); wet(spot, normal, fresh, 0.22 + 0.14 * q, 2 + Math.round(5 * q), 0.9 + 1.5 * q, k); p._audio?.('water_step', { pitch: 1 + 0.03 * was.side, volume: 0.45 + 0.45 * q }); }
    else if (was.still > 1.3) { was.still = 0; if (fresh) dip(at, 0.2); else fx.ring(at, normal, 0.28 * k, 0.3); }
  }
  function wet(at, normal, fresh, ring, count, speed, k) {
    if (fresh) dip(at, ring * k); else fx.ring(at, normal, ring * k, 0.5);
    ctx.particles?.burst?.('splash', at, { count, speed, size: Math.min(1.3, Math.max(0.35, 0.62 * k)), noRing: true, frame: turnTo.setFromUnitVectors(UP, _n.copy(normal).normalize()).clone() });
  }
  const W = {
    name: 'water', bodies: [], zones: [], fx, tint: 0,
    sample, edges: createEdges(col, () => ctx.worldRef?.gravity?.inFrame || null),
    add(b) { if (b && !W.bodies.includes(b)) W.bodies.push(b); ctx.audio?.fetchFor?.('splash'); return b; },
    remove(b) { const i = W.bodies.indexOf(b); if (i >= 0) W.bodies.splice(i, 1); track.delete(b); },
    addZone(z) { if (z && !W.zones.includes(z)) W.zones.push(z); return () => { const i = W.zones.indexOf(z); if (i >= 0) W.zones.splice(i, 1); }; },
    find(name) {
      const alive = W.bodies.filter((b) => b.alive !== false);
      if (name == null || name === '' || name === '*') return alive;
      const n = String(name).trim(), nl = n.toLowerCase();
      if (nl === 'tide') return [];
      return alive.filter((b) => (b.water?.name && b.water.name.toLowerCase() === nl) || (b.water?.groups || []).includes(n) || '#' + b.part?.type === n || b.part?.type === n || b.id === n);
    },
    setLevel(name, y, seconds) {
      let n = 0; for (const b of W.find(name)) if (b.setLevelWorld(y, seconds)) n++;
      if ((name == null || String(name).toLowerCase() === 'tide') && ctx.tide?.active && ctx.tide.hold) { ctx.tide.hold(y, seconds); n++; }
      return n;
    },
    drain(name, seconds) {
      let n = 0; for (const b of W.find(name)) if (b.drain(seconds)) n++;
      if ((name == null || String(name).toLowerCase() === 'tide') && ctx.tide?.active && ctx.tide.hold) { ctx.tide.hold(ctx.tide.low, seconds); n++; }
      return n;
    },
    fill(name, seconds) {
      let n = 0; for (const b of W.find(name)) if (b.fill(seconds)) n++;
      if ((name == null || String(name).toLowerCase() === 'tide') && ctx.tide?.active && ctx.tide.hold) { ctx.tide.hold(null); n++; }
      return n;
    },
    mark(name, mark, seconds) { let n = 0; for (const b of W.find(name)) if (b.setLevelMark(mark, seconds)) n++; return n; },
    action(a = {}) {
      const name = a.group ?? a.target ?? a.name ?? null;
      const verb = a.do === 'drain' ? 'drain' : 'waterLevel';
      let n = 0; for (const b of W.find(name)) if (b.onRuleAction(verb, a, ctx)) n++;
      if ((name == null || String(name).toLowerCase() === 'tide') && ctx.tide?.active && ctx.tide.hold) {
        const v = a.value, sec = a.seconds ?? a.time;
        if (verb === 'drain' || v === 'drain' || v === 'low') ctx.tide.hold(ctx.tide.low, sec);
        else if (v === 'fill' || v === 'reset' || v === 'release') ctx.tide.hold(null);
        else if (v === 'high') ctx.tide.hold(ctx.tide.high, sec);
        else if (a.y != null) ctx.tide.hold(+a.y, sec);
        n++;
      }
      return n;
    },
    update(dt) {
      const p = ctx.player; if (!p?.pos || p.dead){track.delete(p);return}
      const H=p.height??1.6;
      const up=dir.set(0,1,0);
      if(p.gravityFrame)up.applyQuaternion(p.gravityFrame.q);
      chest.copy(p.pos).addScaledVector(up,.9*(p.scale||1));
      const s=sampleWater(ctx,chest,tmp);
      let tr=track.get(p);
      if(!tr){
        tr={in:!!s,wake:0,at:new THREE.Vector3(),normal:new THREE.Vector3(),vel:new THREE.Vector3()};
        track.set(p,tr);
      }
      // Cache the last wet point for exits. Reconstructing it from post-leap
      // velocity can miss a thin tube or put the ring beyond the far wall.
      if(s){
        surfacePoint(s,chest,tr.at);tr.normal.copy(s.exitNormal);tr.vel.copy(s.vel);tr.liquid=s.liquid;
        const frame=p.gravityFrame;
        if(s.mode==='pool' && frame){
          const local=point.copy(chest).applyQuaternion(frame.inv);
          const surface=frame.space.col.waterAt(local);
          if(surface && Number.isFinite(surface.surfaceY)){
            s.depth=surface.surfaceY-local.y;
            tr.normal.copy(up);tr.at.copy(chest).addScaledVector(up,s.depth);
          }
        }
      }
      if(!!s!==tr.in){
        const speed=p.vel?Math.abs(point.copy(p.vel).sub(tr.vel).dot(tr.normal)):4;
        if(s)tr.fresh=!!s.body?.cfg?.fresh; fx.own=!!tr.fresh; if(tr.fresh)dip(tr.at,.45+speed*.035); // a ring of flecks on the water itself
        fx.splash(tr.at,tr.normal,speed,tr.liquid,p.scale||1);
        tr.in=!!s;
      }
      if (s && p.vel) { // wake rings while swimming at the surface
        const hs = point.copy(p.vel).sub(tr.vel).projectOnPlane(tr.normal).length();
        if (s.mode === 'pool' && s.depth < H * 0.9 && hs > 1.5 && (tr.wake -= dt) <= 0) { tr.wake = s.body?.cfg?.fresh ? 0.26 : 0.32; if (s.body?.cfg?.fresh) dip(tr.at, .3); else fx.ring(tr.at,tr.normal,.32,.45); }
      }
      if (!s) wade(p, tr, up, dt); else { tr.feet = null; tr.drop = 0; }
      // carry a swimming hero with moving water and currents until swim.js takes over (player.handlesWaterFlow)
      if (s && !p.handlesWaterFlow && !('swimSub' in p) && !p.mounted && (p.state === 'swim' || p.isSwimming)) {
        const vx = s.vel.x + s.current.x, vz = s.vel.z + s.current.z, vy = s.vel.y + s.current.y;
        if (Math.abs(vx) + Math.abs(vz) + Math.max(0, vy) > 1e-3) { try { p.addExternalVelocity?.(_v.set(vx * (1 - s.drag * 0.5), Math.max(0, vy), vz * (1 - s.drag * 0.5))); } catch (e) { /* */ } }
      }
    },
    frameUpdate(dt) {
      fx.frameUpdate(dt);
    },
    // once the camera stands where the picture is taken from (World.js): under another gravity it is only turned and moved there after the other systems
    afterCamera(dt) {
      const cam = deps.camera;
      for (const b of W.bodies) { try { b.frameUpdate?.(dt, cam); } catch (e) { /* */ } }
      if (!cam || !deps.scene) return;
      if (!uw) uw = createUnderwater({ scene: deps.scene, camera: cam, env: deps.env });
      cam.updateMatrixWorld?.();
      _p.setFromMatrixPosition(cam.matrixWorld);
      // camera in water? straddling a flat surface (within 0.6 m) shows the waterline cut
      let s = sampleWater(ctx, _p, tmp, { above: 0.6 }), want = 0, surf = null, murk = true;
      if (s) {
        if (s.mode === 'blob') { want = s.inside ? 1 : 0; surf = null; murk = !(s.body && (s.body.water?.kind === 'blob' || s.body.water?.kind === 'tube')); }
        else { want = 1; surf = s.depth > 0.6 ? null : s.surfaceY; }
        const L = liquidOf(s.liquid), tintC = s.body?.tintColor;
        S.tint.set(tintC ?? L.tint); S.deep.set(s.body?.deepColor ?? L.deep); S.glow = L.glow;
        if (s.collider?.flags?.tag === 'tide' && ctx.tide?.tint) S.tint.set(ctx.tide.tint);
      }
      // ease (fast in, a touch slower out), snap when crossing with the cut line visible
      const rate = want > S.k ? 10 : 6;
      S.k += (want - S.k) * Math.min(1, dt * rate);
      if (surf != null) S.k = want;
      S.surf = surf; W.tint = S.k;
      const fresh = !!s?.body?.cfg?.fresh, hero = ctx.player;
      // the insides of water are only drawn for an eye inside: of that one hanging body, or of every pool, for they can lie side by side
      for (const b of W.bodies) { const q = b.object3D?.userData?.water; if (!q?.fresh) continue; if (!dive) dive = createDive({ scene: deps.scene, camera: cam }); if (q.inner) q.inner.visible = fresh && want > 0 && (b === s.body || (s.mode !== 'blob' && b.water?.mode !== 'blob')); }
      if (hero?.pos) { LOOK.hero.value.set(hero.pos.x, hero.pos.y, hero.pos.z, hero.scale || 1); LOOK.heroUp.value.set(0, 1, 0); if (hero.gravityFrame?.q) LOOK.heroUp.value.applyQuaternion(hero.gravityFrame.q); } // he keeps his own colours under water
      if (fresh && !dive) dive = createDive({ scene: deps.scene, camera: cam });
      LOOK.lens.value.z = fresh && want > 0 ? 1 : 0; if (dive) { dive.update(fresh ? { on: want > 0, surfaceY: s.mode === 'blob' ? null : s.surfaceY } : { on: false }); if (fresh) S.k = 0; }
      uw.update(dt, { k: S.k, surfaceY: surf, tint: S.tint, deep: S.deep, glow: S.glow, camY: _p.y, murk });
    },
    dispose() {
      if (col && col.onWater === hook) col.onWater = null;
      for (const off of W._offs || []) { try { off?.(); } catch (e) { /* */ } }
      fx.dispose(); uw?.dispose(); uw = null; dive?.dispose(); dive = null;
      W.bodies.length = 0; W.zones.length = 0; track.clear();
    },
  };
  // keep the body list in step with spawns / despawns
  const offs = [];
  try {
    offs.push(ctx.events?.on?.('entitySpawned', (e) => { if (e?.isWater) W.add(e); }));
    offs.push(ctx.events?.on?.('entityRemoved', (e) => { if (e?.isWater) W.remove(e); }));
  } catch (e) { /* */ }
  W._offs = offs;
  ctx.rewind?.add({ name: 'water', roots: [S, track] }); // checkpoint rewind (play/rewind.js)
  return W;
}
// nearest surface point to p for a sample (pool: straight up/down to the surface; blob: along the boundary normal)
function surfacePoint(s, p, out = new THREE.Vector3()) {
  if (s.mode === 'pool') return out.set(p.x, s.surfaceY, p.z);
  const d = s.dist ?? 0; return out.set(p.x + s.exitNormal.x * d, p.y + s.exitNormal.y * d, p.z + s.exitNormal.z * d);
}

export function underwaterTint(ctx, cameraPos) {
  const s = sampleWater(ctx, cameraPos); if (!s) return 0;
  if (s.mode === 'blob') return Math.max(0, Math.min(1, (s.dist ?? 0) / 0.15 + 0.3));
  return Math.max(0, Math.min(1, (s.surfaceY - cameraPos.y) / 0.15 + 0.5));
}
