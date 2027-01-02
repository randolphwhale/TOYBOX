// Half-pipes for the new kart (w, 27 December 2026: "half-pipes"; how they should feel is in the Kart racing plan). The kart climbs the wall by its ordinary
// driving; at the lip it flies straight up beside the wall, nose first, tips over and comes down onto the same wall, always: the
// flight is worked out beside the lip and can't miss it. It keeps going along the pipe meanwhile. Landing pays a boost, a trick a
// longer one. Reaching the lip too slowly to fly, it rides along the top, with a small push for as long as it stays there.
// State: pipeSide (1 left wall, -1 right), pipeH (metres over the lip), pipeV (up), pipeVt (along), pipeFly (speed it left with),
// along (the way it goes along the pipe) and piped (0..1, eased: how much of a half-pipe the camera sees). seg and s stay the track's.
import * as THREE from 'three';
import { clamp } from '../../../core/math.js';
import { FEEL } from '../../../play/kartFeel.js';

const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _i = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3();
const set = (out, a) => out.set(a[0], a[1], a[2]), list = (v) => [v.x, v.y, v.z];
export const isLip = (xp, side) => xp?.kind === 'halfpipe' && (!xp.side || xp.side === side);

export const pipe = (Base) => class extends Base {
  constructor(owner, ctx, o) { super(owner, ctx, o); this.pipeSide = 0; this.pipeH = this.pipeV = this.pipeVt = this.pipeFly = 0; this.piped = 0; this.along = new THREE.Vector3(0, 0, 1); this.coping = false; this.settleT = 0; }
  _flowOff() { if (this.mode === 'pipe') { this.mode = 'free'; this.seg = -1; } this.pipeSide = 0; this.coping = false; super._flowOff(); }
  turnFrame(by) { this.along.applyAxisAngle(new THREE.Vector3(0, 1, 0), by); super.turnFrame(by); }
  _recoverStep(dt, ctl, thr) { if (this.mode !== 'pipe') super._recoverStep(dt, ctl, thr); }
  _flow(dt, ctl, steer, out) {
    const T = this.track, seg = this.mode === 'track' || this.mode === 'pipe' ? T?.segs[this.seg] : null, inside = seg?.prof?.kind === 'halfpipe'; this.coping = false;
    this.piped += ((inside ? 1 : 0) - this.piped) * (1 - Math.exp(-dt * (inside ? 6 : 3)));
    if (inside) { const f = T.frame(seg, this.s, this._f || {}); set(_t, f.T); const v = this.mode === 'pipe' ? this.pipeVt : this.fwd.dot(_t); if (Math.abs(v) > 0.12) this.along.copy(_t).multiplyScalar(Math.sign(v)); }
    if (this.mode === 'pipe') { this._pipeFly(dt, ctl, steer, out); return true; }
    this.wallTurn = 1; if (inside) { // steering at a wall turns up it quickly; coming down off one he is turned on along the road, so that the boost carries him ahead
      const xp = T.xp(seg, 0, this.s), side = -Math.sign(steer); if (Math.abs(steer) > 0.15 && isLip(xp, side) && this.u * side > xp.f - 2.5) this.wallTurn = FEEL.pipeTurn;
      if (this.settleT > 0) { this.settleT -= dt; if (Math.abs(steer) < 0.45) { const n = this.fwd.dot(this.along); if (n > -0.2) { this.fwd.lerp(this.along, 1 - Math.exp(-dt * 3.2)); this._projFwd(this.up); } } }
    } else this.settleT = 0;
    if (inside && seg.prof.settle) this._pipeSettle(dt, steer, seg);
    return super._flow(dt, ctl, steer, out);
  }
  // where a wall runs out into flat road it hands the kart on along the road, unless the driver steers off it (steer: minus is left)
  _pipeSettle(dt, steer, seg) {
    const xp = this.track.xp(seg, 0, this.s), side = Math.sign(this.u) || 1; if (xp.phi > 1.5 || !isLip(xp, side) || Math.abs(this.u) < xp.f - 2 || -steer * side > 0.3) return;
    const f = this._f, dir = this.fwd.dot(set(_t, f.T)), out = this.fwd.dot(set(_i, f.L)) * side; if (out > 0 && dir > 0.6 && this.s > seg.len / 2) { this.fwd.addScaledVector(_i, -side * out * (1 - Math.exp(-10 * dt))); this._projFwd(this.up); }
  }
  // at the lip, on its way out. true: it flies
  _pipeLip(seg, sp, side, v) {
    const T = set(_t, sp.f.T), out = v.x * sp.eU[0] * side + v.y * sp.eU[1] * side + v.z * sp.eU[2] * side, steep = Math.abs(sp.dy), up = out * steep, vt = v.dot(T);
    const asked = this.trickPress > 0 && this.t - this.trickPress < 0.35 && up > 0.3; // a trick asked for makes even a slow climb a flight
    if ((up < FEEL.pipeLeast && !asked) || steep < 0.94 || this.frozen) { // along the top
      this._take(v.addScaledVector(set(_i, sp.eU), -out * side)); if (steep > 0.6 && Math.abs(vt) > 8) { this.coping = true; this.boost(0.16, 0.25, 'strip'); } return false;
    }
    const n = this.tier; this._dropDrift(); if (n) { this.boost(FEEL['boost' + n] * this.n.kick, FEEL['time' + n] * this.n.turbo, 'mt'); this.onMiniTurbo?.(n); }
    this.pipeFly = v.length(); this.mode = 'pipe'; this.airborne = true; this.airT = 0; this.groundT = 0; this.pipeSide = side; this.pipeH = 0.02;
    this.pipeV = clamp((FEEL.pipeUp + up * FEEL.pipeLift) * this.n.loft, 8, 24); const way = vt || this.along.dot(T) || 1; this.pipeVt = Math.sign(way) * Math.max(4, Math.abs(vt)); // it always gets on a little
    this.body.grounded = false; this.tricked = false; this.trickT = this.flipVis = 0; this.fly = this.pipeFly; this.launchSpeed = this.pipeFly;
    if (this.t - this.trickPress < 0.35 && this.trickPress > 0) this._pipeTrick(this.st); // pressed just before the lip
    this.ctx?.audio?.play?.('whoosh', { pos: this.pos, pitch: 1.1, volume: 0.6 }); this.onPipe?.(true); return true;
  }
  // the flight over the lip: a hard pull while it moves fast and a light one near the top. Height and speed after dt
  _pipeAt(h, v, dt) { for (let left = dt; left > 1e-6;) { const d = Math.min(left, 1 / 240), g = FEEL.pipeFall * (0.42 + 0.58 * Math.min(1, Math.abs(v) / 9)); h += (v - (g * d) / 2) * d; v -= g * d; left -= d; } return [h, v]; }
  _pipeLeft() { let h = this.pipeH, v = this.pipeV, t = 0; while ((h > 0 || v > 0) && t < 4) { [h, v] = this._pipeAt(h, v, 1 / 60); t += 1 / 60; } return t; } // seconds until it is back at the lip
  _pipeTrick(steer) { this._startTrick(steer); this._trickFits(this._pipeLeft()); }
  _pipeFly(dt, ctl, steer, out) {
    const T = this.track; let seg = T?.segs[this.seg]; this._pressed(ctl); const press = this.trickNow; if (press) this.trickPress = this.t;
    if (!seg || T.version !== this.tv) return this._pipeOff();
    if (press && !out && !this.tricked && this._pipeLeft() > 0.14) this._pipeTrick(steer);
    this.airT += dt; const v0 = this.pipeV; { const at = this._pipeAt(this.pipeH, v0, dt); this.pipeH = at[0]; this.pipeV = at[1]; }
    let sp = T.surfacePoint(seg, this.s, this._lipU(T.xp(seg, 0, this.s)), 0, this._sp); const lip = set(_p, sp.pos).dot(set(_u, sp.f.U)); this.s += (this.pipeVt * dt) / Math.max(0.3, 1 - sp.f.kg * sp.l);
    for (let k = 0; k < 3 && (this.s > seg.len || this.s < 0); k++) { // on along the next half-pipe, or out at the end into plain flight
      const end = this.s > seg.len, over = end ? this.s - seg.len : this.s, tr = T.transition(seg.id, end ? 'end' : 'start', list(this.pos), this.owner), next = tr && T.segs[tr.seg];
      if (!next || !isLip(T.xp(next, 0, tr.s), this.pipeSide) || T.xp(next, 0, tr.s).phi < 1.2) return this._pipeOff();
      seg = next; this.seg = seg.id; this.s = tr.s + over;
    }
    const xp = T.xp(seg, 0, this.s), u = this._lipU(xp); sp = T.surfacePoint(seg, this.s, u, 0, this._sp); const f = sp.f; set(_t, f.T); set(_u, f.U); set(_i, f.L).multiplyScalar(-this.pipeSide); // along, up, in over the pipe
    this.pipeH += lip - set(_p, sp.pos).dot(_u); // where the wall sinks away under it, it does not sink with it
    if (this.pipeH <= 0 && this.pipeV < 0) return this._pipeLand(seg, sp, xp);
    this.v3.copy(_t).multiplyScalar(this.pipeVt).addScaledVector(_u, this.pipeV); this.body.vel.copy(this.v3); this.body.grounded = false; this.vy = this.v3.y; this.speed = this.v3.length(); this.lat = 0;
    set(this.pos, sp.pos).addScaledVector(_u, this.pipeH).addScaledVector(_i, Math.min(0.7, this.pipeH * 0.22)); this.fwd.copy(this.v3).normalize();
    const lean = 0.8 * (1 - Math.exp(-this.pipeH * 0.5)); this.up.copy(_i).addScaledVector(_u, lean); this.up.addScaledVector(this.fwd, -this.up.dot(this.fwd)).normalize(); // its wheels keep to the wall's side, and it leans towards upright
  }
  _lipU(xp) { return this.pipeSide > 0 ? xp.left : -xp.right; }
  _pipeLand(seg, sp, xp) {
    const paid = this.tricked, vt = this.pipeVt, down = Math.max(4, -this.pipeV), v = _v.copy(_t).multiplyScalar(vt).addScaledVector(set(_p, sp.eU), -this.pipeSide * down);
    this.mode = 'track'; this.airborne = false; this.body.grounded = true; this.u = this._lipU(xp) - this.pipeSide * 0.06; set(this.pos, sp.pos); set(this.up, sp.n); this.pipeH = 0;
    this.fwd.copy(v).normalize(); this._projFwd(this.up); this.speed = Math.max(v.length(), this.pipeFly); this.lat = 0; this.tricked = false; this.trickT = 0; this._land(this.up); this.vy = 0; this.airT = this.groundT = 0; this.looseT = 0;
    this.boost(paid ? FEEL.pipeTrick : 0.24, paid ? FEEL.pipeTrickT : 0.6, 'pipe'); this.squash = 0.18; this.settleT = 0.9; this.ctx?.audio?.play?.('land', { pos: this.pos, volume: 0.5 }); if (this.wasDrift) this.pend = 0.2; this.onPipe?.(false, paid);
  }
  // past the end of the pipe: a plain flight, a little inwards, so that it comes down on the road
  _pipeOff() { const v = _v.copy(this.v3).addScaledVector(_i, 4).clone(); this.pipeSide = 0; this.pipeH = 0; this.seg = -1; this._letGo(v); this.fly = Math.max(this.fly, this.pipeFly); this.airT = 0.2; this.onPipe?.(false); }
};
