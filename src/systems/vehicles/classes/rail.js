// W3-01 class 12: Rail Cart. Locked to a rail: its own (props.rail, local points; drawn by the part) or a named path_track
// (props.track). Gravity along the rail plus pump (throttle) / brake (back or Special) / boost; lean (steer) into curves or it
// derails above the curve's safe speed; at a rail end it takes the branch whose start lies within 2.5 m (steer picks left / right);
// jump hops (clears gaps and ducks nothing: a hop is 0.6 s) and, steered, swaps onto a parallel rail within 3.5 m.
// Traits: ram (minecart: sparks on brakes, rams enemies), pump (handcar: rhythm pumping, every on-beat jump press adds speed),
// rocket (countdown launch, flings the rider at the rail end), coaster (loops and corkscrews; hands-up bonus), hang (hangs under
// the rail: swing kicks), loco (heavy locomotive).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, wrapAngle } from '../common.js';
import { makePath } from '../../../motion/Path.js';

const _t = new THREE.Vector3(), _p = new THREE.Vector3();
export function railLocalPts(part, rec) {
  const r = part?.props?.rail;
  if (Array.isArray(r) && r.length >= 2 && r.every((p) => Array.isArray(p) && p.length >= 3 && p.every((k) => Number.isFinite(+k)))) return r.map((p) => [+p[0], +p[1], +p[2]]);
  const shape = part?.props?.railShape || rec?.railShape;
  if (shape && RAIL_SHAPES[shape]) return RAIL_SHAPES[shape](clamp(+part?.props?.railLength || 24, 8, 200));
  return (rec?.rail || [[0, 0, 0], [0, 0, 24]]).map((p) => p.slice());
}
// editor presets (props.railShape + props.railLength): local points, x left, y up, z forward
export const RAIL_SHAPES = {
  straight: (L) => [[0, 0, 0], [0, 0, L]],
  downhill: (L) => [[0, L * 0.2, 0], [0, L * 0.2, L * 0.12], [0, L * 0.09, L * 0.45], [0, 0, L * 0.8], [0, 0, L]],
  hill: (L) => [[0, 0, 0], [0, 0, L * 0.12], [0, L * 0.12, L * 0.4], [0, L * 0.12, L * 0.6], [0, 0, L * 0.88], [0, 0, L]],
  bend: (L) => [[0, 0, 0], [0, 0, L * 0.35], [-L * 0.1, 0, L * 0.62], [-L * 0.35, 0, L * 0.85], [-L * 0.62, 0, L * 0.92]],
  wiggle: (L) => [[0, 0, 0], [0, 0, L * 0.15], [-L * 0.12, 0, L * 0.35], [L * 0.12, 0, L * 0.6], [0, 0, L * 0.85], [0, 0, L]],
  loop: (L) => { const R = L / 6.4, pts = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push([-R * (1 - Math.cos(a)), 0, R * 1.6 * Math.sin(a)]); } return pts; },
};
export function railWorldPath(part, rec, origin, yaw) {
  const pts = railLocalPts(part, rec), c = Math.cos(yaw), s = Math.sin(yaw);
  return makePath({ pts: pts.map(([x, y, z]) => [origin.x + x * c + z * s, origin.y + y, origin.z - x * s + z * c]), curve: pts.length > 2 ? 'smooth' : 'line', closed: !!part?.props?.closed || !!rec?.railClosed || (part?.props?.railShape || rec?.railShape) === 'loop' });
}

export default {
  id: 'rail', label: 'Rail Cart', camera: { dist: 7, fov: 66 }, water: 'none', crashSpeed: 99, noBump: true,
  body: { radius: 0.9, height: 1.2, step: 0.3, slope: 30 }, riderPose: 'sit',
  defaults: { top: 22, acc: 3, turn: 1, mass: 5, hull: 6, safe: 34 },
  init(v) {
    v.kinematic = true; v.waterHandled = true; v.parked = true; v.s = 0; v.vs = 0; v.hopY = 0; v.hopV = 0; v.leanA = 0; v.over = 0; v.idle = 0; v.count = -1; v.beatT = 0; v.endT = 0;
    this._build(v);
    // legacy meshes (migrated ids) have no rail drawn: add the class rail model's rails group
    if (v.ownRail && !v.object3D.getObjectByName('rails') && this.buildRails && v.ctx.kit) { try { const R = this.buildRails(v.ctx.kit, v.part, v.rec); if (R) v.object3D.add(R); } catch (e) { /* */ } }
  },
  _build(v) {
    const name = v.part.props?.track;
    v.path = (name && v.ctx.motion?.track?.(name)) || null; v.ownRail = !v.path;
    if (!v.path) v.path = railWorldPath(v.part, v.rec, v.home, v.homeYaw);
    v.s = v.ownRail ? 0 : v.path.nearest(v.home).s;
  },
  reset(v) { v.parked = true; v.vs = 0; v.hopY = 0; v.hopV = 0; v.over = 0; v.count = -1; v.endT = 0; this._build(v); this._place(v, 1 / 60); },
  onMount(v) { v.parked = false; if (v.has('rocket')) { v.count = 3; v.sfx('ui', { pitch: 0.8 }); } },
  step(v, inp, env, dt, live) {
    if (!v.path) this._build(v);
    const S = v.S, P = v.path, x = mx(inp), z = mz(inp), g = env.g;
    const T = P.tangentAt(v.s, _t);
    // forces along the rail
    let a = -g * T.y * 0.95;
    if (v.count > 0 && live) { // rocket countdown
      const c0 = Math.ceil(v.count); v.count -= dt; if (Math.ceil(v.count) !== c0 && v.count > 0) v.sfx('ui', { pitch: 0.8 + (3 - v.count) * 0.15 });
      if (v.count <= 0) { v.count = 0; v.sfx('thrust', { pitch: 1.2 }); v.sfx('whoosh'); env.ctx.camera?.shake?.(0.3, 300); }
      a = 0; v.vs = 0;
    } else if (v.has('rocket') && v.count === 0 && live) { a += 30; v.throttle = 1; if (Math.random() < dt * 40) v.fx('fire', v.pt(0, 0.6, -1.6), { count: 2 }); }
    else if (live) {
      if (v.has('pump')) {
        v.beatT = Math.max(0, v.beatT - dt);
        if (pressed(inp, 'jump')) { v.vs += v.beatT > 0 ? 3.2 : 1; v.beatT = 0; v._beatNext = v.t + 0.55; v.sfx('clang', { pitch: 1.2, volume: 0.35 }); }
        if (v._beatNext && v.t >= v._beatNext) { v.beatT = 0.35; v._beatNext = 0; }
        if (z > 0.1) a += 1.2;
      } else if (z > 0.1) a += (S.top / Math.max(0.5, S.acc)) * z * 0.8;
      v.throttle = Math.max(0, z);
    }
    if (!live && v.parked) { a = 0; v.vs = 0; } // placed carts wait at their spot until someone rides them
    const brake = live && (z < -0.1 || held(inp, 'crouch'));
    if (brake) { const d = 16 * dt; v.vs = Math.abs(v.vs) < d ? 0 : v.vs - Math.sign(v.vs) * d; if (Math.abs(v.vs) > 3 && Math.random() < dt * 30) v.fx('spark', v.pt((Math.random() < 0.5 ? -1 : 1) * 0.6, 0.1, 0), { count: 2 }); if (Math.abs(v.vs) > 3 && (v._scrT = (v._scrT ?? 0) - dt) <= 0) { v._scrT = 0.3; v.sfx('kick', { pitch: 1.6, volume: 0.25 }); } }
    v.vs += a * dt; v.vs *= Math.exp(-0.04 * dt);
    const topV = S.top * (v.has('rocket') ? 1 : 1.15); v.vs = clamp(v.vs, -topV, topV);
    // lean and derail
    const k = P.curvatureAt ? P.curvatureAt(v.s) : 0, lat = v.vs * v.vs * k;
    v.leanA = damp(v.leanA, x, 0.15, dt);
    const turnSign = this._turnSign(v, P);
    const leanHelp = 1 + 0.8 * Math.max(0, v.leanA * turnSign);
    const safe = (S.safe ?? 34) * leanHelp;
    if (lat > safe && live && !v.has('coaster')) { v.over += dt; if (v.over > 0.12 && Math.random() < dt * 20) v.fx('spark', v.pt(-turnSign * 0.7, 0.1, 0), { count: 2 }); if (v.over > 0.6) { this._derail(v, env); return; } } else v.over = Math.max(0, v.over - dt * 2);
    // hop (swap rails when steering)
    if (live && pressed(inp, 'jump') && v.hopY <= 0.01 && !v.has('pump')) { v.hopV = 7; v.sfx('jump', { pitch: 0.8 }); if (Math.abs(x) > 0.5) this._swap(v, env, x); }
    if (v.hopY > 0 || v.hopV > 0) { v.hopV -= g * dt; v.hopY += v.hopV * dt; if (v.hopY <= 0) { v.hopY = 0; v.hopV = 0; v.sfx('land', { volume: 0.5 }); } }
    // advance; handle the ends
    v.s += v.vs * dt;
    if (P.closed) v.s = ((v.s % P.length) + P.length) % P.length;
    else if (v.s > P.length || v.s < 0) {
      const end = v.s > P.length ? 1 : -1;
      if (!this._branch(v, env, end, x)) {
        v.s = clamp(v.s, 0, P.length);
        if (v.has('rocket') && v.ridden && Math.abs(v.vs) > 6) { const p = env.ctx.player; const f = P.tangentAt(v.s, _t).clone(); try { p.dismount(true); p.vel.set(f.x * v.vs * 0.8, 12 + Math.max(0, f.y) * 10, f.z * v.vs * 0.8); } catch (e) {} v.sfx('spring'); v._stunt('fling', 10); }
        else if (Math.abs(v.vs) > 3) { v.sfx('clang', { pitch: 0.6 }); v.fx('star', v.pt(0, 0.6, end * 1.2), { count: 4 }); }
        v.vs = -v.vs * 0.2; if (Math.abs(v.vs) < 1.5) v.vs = 0;
        if (v.has('rocket')) v.count = -1;
      }
    }
    // left alone at rest away from home: roll back after a while
    if (!v.ridden && !v._ai) { v.idle = Math.abs(v.vs) < 0.05 ? v.idle + dt : 0; if (v.idle > 5 && (v.pos.distanceTo(v.home) > 1 || !v.ownRail)) { v.idle = 0; if (v.pos.distanceTo(v.home) > 1) v.resetHome(); } }
    // ram enemies on the rail
    if (Math.abs(v.vs) > 4) v._ram(env.ctx, Math.abs(v.vs));
    v.speed = v.vs; v.steer = x;
    this._place(v, dt);
    v.engine(dt, 0.6 + Math.abs(v.vs) / Math.max(1, S.top) * 0.6, 0.2);
  },
  _place(v, dt) {
    const P = v.path, at = P.at(v.s, _p), T = P.tangentAt(v.s, _t);
    v.body.vel.set(T.x * v.vs, T.y * v.vs, T.z * v.vs);
    v.pos.set(at.x, at.y + v.hopY + (v.rec.railLift ?? 0), at.z);
    const dir = v.vs < -0.1 ? -1 : 1;
    if (Math.abs(T.y) < 0.97) v.yaw = Math.atan2(T.x, T.z);
    v.pitch = damp(v.pitch, -Math.asin(clamp(T.y, -1, 1)), 0.05, dt);
    const k = P.curvatureAt ? P.curvatureAt(v.s) : 0; const ts = this._turnSign(v, P);
    v.roll = damp(v.roll, v.leanA * 0.25 + clamp(v.vs * v.vs * k * 0.008, 0, 0.4) * ts * (dir), 0.1, dt);
    v.body.grounded = v.hopY <= 0;
    // keep a drawn rail static in the world while the cart moves along it
    const R = v.object3D.getObjectByName('rails'); if (R) { const c = Math.cos(-v.yaw), s = Math.sin(-v.yaw), dx = v.home.x - v.pos.x, dy = v.home.y - v.pos.y, dz = v.home.z - v.pos.z; R.position.set(dx * c + dz * s, dy, -dx * s + dz * c); R.rotation.y = v.homeYaw - v.yaw; }
  },
  _turnSign(v, P) { const a = P.tangentAt(clamp(v.s - 1, 0, P.length), new THREE.Vector3()), b = P.tangentAt(clamp(v.s + 1, 0, P.length), new THREE.Vector3()); const cr = a.x * b.z - a.z * b.x; return cr > 0.0005 ? 1 : cr < -0.0005 ? -1 : 0; },
  _tracks(v, env) { const names = env.ctx.motion?.trackNames?.() || []; return names.map((n) => ({ n, p: env.ctx.motion.track(n) })).filter((t) => t.p && t.p !== v.path); },
  _branch(v, env, end, x) {
    const P = v.path, at = P.at(end > 0 ? P.length : 0, new THREE.Vector3()), T = P.tangentAt(end > 0 ? P.length : 0, new THREE.Vector3()).multiplyScalar(end);
    let best = null, score = -Infinity;
    for (const t of this._tracks(v, env)) {
      for (const sEnd of [0, t.p.length]) {
        const q = t.p.at(sEnd, new THREE.Vector3()); if (q.distanceTo(at) > 2.5) continue;
        const d = t.p.tangentAt(sEnd, new THREE.Vector3()).multiplyScalar(sEnd === 0 ? 1 : -1); if (d.dot(T) < 0.2) continue;
        const side = T.x * d.z - T.z * d.x; // + = branch bends left
        const sc = d.dot(T) + (x ? -Math.sign(x) * side * 3 : 0);
        if (sc > score) { score = sc; best = { p: t.p, s: sEnd, sign: sEnd === 0 ? 1 : -1 }; }
      }
    }
    if (!best) return false;
    const spd = Math.abs(v.vs); v.path = best.p; v.ownRail = false; v.s = best.s; v.vs = spd * best.sign; v.sfx('switch', { pitch: 0.9 }); return true;
  },
  _swap(v, env, x) {
    let best = null, bd = 3.5;
    for (const t of this._tracks(v, env)) { const n = t.p.nearest(v.pos); if (n.dist < bd && n.dist > 0.8) { const dx = n.point.x - v.pos.x, dz = n.point.z - v.pos.z; const side = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw); if (Math.sign(side) === -Math.sign(x)) { bd = n.dist; best = { p: t.p, s: n.s }; } } }
    if (best) { const T0 = v.path.tangentAt(v.s, new THREE.Vector3()), T1 = best.p.tangentAt(best.s, new THREE.Vector3()); v.path = best.p; v.ownRail = false; v.s = best.s; if (T0.dot(T1) < 0) v.vs = -v.vs; v.sfx('whoosh', { pitch: 1.3 }); v._stunt('railswap', 5); }
  },
  _derail(v, env) {
    const p = env.ctx.player; v.over = 0; env.ctx.game?.toast?.('Derailed! Lean into the curves');
    if (p && p.mounted === v) { try { p.dismount(true); p.vel.set(v.body.vel.x * 0.5, 9, v.body.vel.z * 0.5); } catch (e) {} }
    v.fx('debris', null, { count: 10 }); v.sfx('break'); v.vs = 0; v.resetHome();
  },
  verb(v, ctx) { if (v.has('coaster')) { v._stunt('handsup', 3); v.sfx('coin', { pitch: 1.6 }); return; } if (v.has('hang')) { try { ctx.combat?.meleeArc?.(v.pt(0, -0.4, 0.4), v.yaw, { range: 1.8, arcDeg: 120, height: 1.6, hit: { kind: 'blunt', damage: 1, knock: 10, from: ctx.player }, owner: v }); } catch (e) {} v.sfx('kick'); return; } v.horn(); },
  gauge(v) { if (v.count > 0) return { label: 'Launch in ' + Math.ceil(v.count), value: 1 - v.count / 3, color: 0xffb020 }; if (v.over > 0.05) return { label: 'Lean in!', value: Math.min(1, v.over / 0.6), color: 0xff4a3a, warn: true }; if (v.has('pump')) return { label: v.beatT > 0 ? 'Pump!' : 'Rhythm', value: v.beatT > 0 ? 1 : 0.3, color: v.beatT > 0 ? 0x52d06a : 0x8fb8ff }; return null; },
  hints(v) { return [['up', v.has('pump') ? 'Pump (or jump on the beat)' : 'Push'], ['down', 'Brake'], ['left', 'Lean / pick the branch'], ['jump', v.has('pump') ? 'Pump on the beat' : 'Hop (+ steer: swap rails)'], ['action', 'Get out']]; },
};
