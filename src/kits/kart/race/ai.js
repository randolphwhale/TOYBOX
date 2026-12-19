// W3-03 Kart race: AI driver brains (kart.md 5). One AIDriver per rival racer; it produces the same controls a player gives
// ({steer, throttle, brake, drift, hop}) and decides when to use items. 12 personalities x difficulty 1..10.
//   new AIDriver(rec, personality, difficulty, rng) ; think(dt, race) -> ctl ; wantsItem(race) -> null | {back}
// Steering: pure pursuit on the track's racing line (track.lineU) with lane offsets for overtaking, blocking, slipstreaming
// (Leech), avoiding traps within 25 m (Awareness ~ Line + Steady) and personality quirks. Speed: track.speedFrac profile scaled
// by Line skill; mistakes from low Steady. Drift: on any bend that lasts > 0.9 s at target speed, hop in and hold to the tier
// the Drift skill allows. Rubber band is applied by the race (race.rubberFor(rec)), never here.
import { clamp, wrapAngle } from '../../../core/math.js';
import { ITEM_BY_ID } from './data.js';
import * as THREE from 'three';

const _kf = {};
const _p = new THREE.Vector3();
export const effective = (score, diff) => clamp(score + (diff - 5) * 0.6, 1, 10);

export class AIDriver {
  constructor(rec, pers, diff = 5, rng = Math.random) {
    this.rec = rec; this.p = pers; this.diff = clamp(diff, 1, 10); this.rng = rng;
    const e = (k) => effective(pers[k] ?? 5, this.diff);
    this.line = e('line'); this.drift = e('drift'); this.aggro = e('aggro'); this.iq = e('itemIQ'); this.risk = e('risk'); this.steady = e('steady');
    this.maxTier = this.drift >= 8.5 ? 3 : this.drift >= 5 ? 2 : this.drift >= 2.5 ? 1 : 0;
    this.lane = (rng() - 0.5) * 0.6; this.laneT = 0; this.wob = rng() * 10; this.mistakeT = 0; this.mistake = 0;
    this.itemWait = 0.6 + rng() * 2.5; this.driftHold = false; this.ctl = { steer: 0, throttle: 0, brake: 0, drift: false, hop: false };
    this.trickCd = 0; this.honkT = 2 + rng() * 4;
  }
  // personality speed factor on top of the class top speed (Rabbit fades, Closer builds, Drifter is soft on straights)
  paceMul(race) {
    const p = this.p, lap = Math.max(1, this.rec.lap || 1), laps = Math.max(1, race.laps || 3);
    let m = 0.94 + this.line * 0.008 + (this.diff - 5) * 0.012; // diff 5 line 6 -> 0.988
    if (p.fade) m *= 1.03 - p.fade * ((lap - 1) / Math.max(1, laps - 1));
    if (p.closer) m *= 0.95 + 0.02 * (lap - 1) + (lap >= laps ? 0.02 : 0);
    return m;
  }
  think(dt, race) {
    const rec = this.rec, T = race.track, ctl = this.ctl, h = rec.handle; ctl.hop = false;
    if (!T || !h || rec.s == null) { ctl.throttle = 0; ctl.steer = 0; ctl.drift = false; return ctl; }
    const sp = Math.max(0, h.speed), top = race.topFor(rec);
    // ---------------- lane choice
    this.wob += dt * (0.3 + (10 - this.steady) * 0.05);
    let want = this.lane * 0.25 + Math.sin(this.wob) * (10 - this.steady) * 0.06;
    const hw = T.halfWidth(rec.s);
    let aheadRec = null, aheadD = 1e9, behindRec = null, behindD = 1e9;
    for (const o of race.racers) {
      if (o === rec || o.s == null || o.out) continue;
      const ds = T.delta(rec.s, o.s);
      if (ds > 0 && ds < aheadD) { aheadD = ds; aheadRec = o; }
      if (ds < 0 && -ds < behindD) { behindD = -ds; behindRec = o; }
    }
    // overtake: someone right in front in my lane -> pick the wider side
    if (aheadRec && aheadD < 9) {
      const du = (aheadRec.u ?? 0) - (rec.u ?? 0);
      if (Math.abs(du) < 2.2) {
        if (this.p.drafts && aheadD > 3 && !(race.finalStretch?.(rec))) want = aheadRec.u - (rec.u ?? 0) * 0; // Leech: tuck in behind
        else want += (du > 0 ? -1 : 1) * 2.6;
      }
    }
    // Leech sits in the slipstream when within 20 m
    if (this.p.drafts && aheadRec && aheadD < 20 && aheadD > 4 && !(race.finalStretch?.(rec))) want = (aheadRec.u ?? 0) - T.lineU(rec.s);
    // Blocker mirrors the lane of the racer close behind
    if (this.p.blocks && behindRec && behindD < 12) want = (behindRec.u ?? 0) - T.lineU(rec.s);
    // Bully swerves into neighbours
    if (this.aggro >= 8 && aheadRec && aheadD < 4 && this.rng() < dt * 2) want = (aheadRec.u ?? 0) - T.lineU(rec.s);
    // empty item slot: aim for a ready box on the road ahead (cached track coords per box)
    if (!rec.item && !rec.roulette && !rec.trail && !(rec.orbit > 0) && race.kit?.boxes?.length) {
      let best = null, bestD = 1e9;
      for (const b of race.kit.boxes) {
        if (!b.ready || b.alive === false || !b.pos) continue;
        if (!b._tc || b._tcV !== T) { const q = T.project(b.pos, null, {}); b._tc = { s: q.s, u: q.u, d: q.d }; b._tcV = T; }
        if (b._tc.d > T.halfWidth(b._tc.s) + 1) continue;
        const ds = T.delta(rec.s, b._tc.s); if (ds < 4 || ds > 38) continue;
        const du = Math.abs(b._tc.u - (T.lineU(b._tc.s) + want)); const cost = ds * 0.2 + du; if (du < 6 && cost < bestD) { bestD = cost; best = b; }
      }
      if (best) want = best._tc.u - T.lineU(best._tc.s);
    }
    // avoid traps and gum on the racing line ahead (awareness)
    const aware = (this.line + this.steady) / 20;
    for (const o of race.items.objs) {
      if (o.dead || !(o.type === 'trap' || o.type === 'keg') || !o.track) continue;
      const ds = T.delta(rec.s, o.s); if (ds < 2 || ds > 25 * aware + 4) continue;
      const myU = T.lineU(o.s) + want; if (Math.abs(myU - o.u) < 2.2) want += (o.u > myU ? -1 : 1) * (2.6 - Math.abs(myU - o.u));
    }
    for (const z of race.items.zones) if (z.type === 'gum' && z.pos) { T.project(z.pos, rec.s, _zp); const ds = T.delta(rec.s, _zp.s); if (ds > 2 && ds < 22 * aware + 4) { const myU = T.lineU(_zp.s) + want; if (Math.abs(myU - _zp.u) < 3.2) want += (_zp.u > myU ? -1 : 1) * 3; } }
    this.laneT += clamp(want - this.laneT, -3 * dt, 3 * dt);
    // ---------------- pursuit target
    const look = 3.5 + sp * 0.42;
    const sa = rec.s + look; const lim = Math.max(0.5, T.halfWidth(sa) - 1.2);
    // Line up before the lip. Chasing an item or the apex beyond the landing
    // while airborne can send a kart off the side before it can steer again.
    const jump = T.jumps?.some(j => T.delta(j.lip, rec.s) >= -18 && T.delta(rec.s, j.land) >= 0);
    const u = clamp((T.lineU(sa) + this.laneT) * (jump ? 0.25 : 1), -lim, lim);
    T.world(sa, u, _p);
    const wantYaw = Math.atan2(_p.x - h.pos.x, _p.z - h.pos.z);
    let err = wrapAngle(wantYaw - h.yaw); // + = target to the left (yaw grows to the left)
    // mistakes (low Steady): brief over-steer / late lift
    if (this.mistakeT > 0) { this.mistakeT -= dt; err += this.mistake; }
    else if (this.rng() < dt * (10 - this.steady) * 0.012) { this.mistakeT = 0.35 + this.rng() * 0.4; this.mistake = (this.rng() - 0.5) * 0.5; }
    let steer = clamp(-err / 0.42, -1, 1);
    // loops, corkscrews, walls: plan-view headings mean nothing there; hold the lane by lateral offset and keep the pace up
    const steep = T.ny && (T.ny[T.idx(rec.s)] < 0.8 || T.ny[T.idx(rec.s + 6)] < 0.8);
    if (steep) {
      const uWant = clamp(T.lineU(rec.s + 4) + this.laneT * 0.3, -lim, lim); steer = clamp(((rec.u ?? 0) - uWant) * -0.25, -0.45, 0.45); this.steepT = 0.6;
      // on a stuck-on stretch a W3-02 body knows the road's own frame: if the nose has swung off the road's heading (a scrape on a
      // corkscrew rail, a bump), steer it back along the road first, or it sits pinned against the rail at no speed
      const kb = h.ent?.sim; const sg = kb?.isKartBody && kb.mode === 'track' ? kb.track?.segs?.[kb.seg] : null;
      if (sg) { const f = kb.track.frame(sg, kb.s, _kf); const al = kb.fwd.x * f.T[0] + kb.fwd.y * f.T[1] + kb.fwd.z * f.T[2]; const side = kb.fwd.x * f.L[0] + kb.fwd.y * f.L[1] + kb.fwd.z * f.L[2]; if (al < 0.94) steer = clamp(side * 3 + steer * 0.3, -1, 1); }
    }
    else if (this.steepT > 0) { this.steepT -= dt; steer = clamp(steer, -0.5, 0.5); }
    // ---------------- speed target from the profile ahead
    const lineK = 0.86 + this.line * 0.016 + (race.cls?.ai ?? 1) * 0.02 - 0.02;
    let vf = 1; for (let d = 2; d < 10 + sp * 1.1; d += 4) vf = Math.min(vf, T.speedFrac(rec.s + d));
    let target = top * Math.min(1, vf * lineK + (this.driftHold ? 0.08 : 0));
    if (rec.fx.fog > 0) target *= 0.92;
    if (this.p.straightMul && T.bend(rec.s, 25) < 0.15) target *= this.p.straightMul;
    ctl.throttle = sp < target + 0.6 || steep || jump ? 1 : 0.2;
    ctl.brake = sp > target + 3.5 && !steep && !jump ? clamp((sp - target) / 6, 0.2, 1) : 0;
    // ---------------- drift plan
    // A slide turns at (1.35 +- 0.75) x handling rad/s (simkart.js), so only bends that need about 0.8-1.9 rad/s at this speed
    // are drifted; while sliding, the steer picks the turn rate pure pursuit asks for, and the slide is let go when it needs less.
    const hand = 1 + ((h.ent?.sim?.handling ?? 5) - 5) * 0.04;
    const win = Math.max(10, sp * 1.0), bendAhead = T.bend(rec.s + 4, win);
    const sign = Math.sign(T.curvature(rec.s + 8) || 0); // + = right turn
    const wNeed = (bendAhead / win) * sp; // rad/s the bend asks for
    if (!this.driftHold && !steep && !jump && this.maxTier > 0 && sp > 11 && bendAhead > 0.7 && wNeed > 0.8 * hand && wNeed < 1.9 * hand && this.rng() < dt * (1 + this.drift * 0.6)) { this.driftHold = true; this.driftDir = sign || Math.sign(steer) || 1; this.driftT = 0; ctl.hop = true; }
    if (jump) this.driftHold = false;
    if (this.driftHold) {
      const tier = h.driftTier || 0;
      const bendEnded = T.bend(rec.s, Math.max(6, sp * 0.5)) < 0.18;
      // pure pursuit turn rate (+ = right) and the steer that gives it inside the slide
      const wRight = (-2 * Math.sin(err) / look) * sp;
      const into = (wRight * this.driftDir) / hand; // rad/s in the drift direction
      const lim2 = T.halfWidth(rec.s) - 1.0; const outside = (rec.u ?? 0) * this.driftDir < -lim2; // drifted to the inner edge
      const bodyDir = h.ent?.sim ? h.ent.sim.driftDir : (h.ent?.driftDir ?? this.driftDir);
      if (!bodyDir && this.driftT < 0.3) { steer = this.driftDir * 0.8; this.driftT += dt; } // entering: steer into the bend so the slide starts that way
      else if (bodyDir !== this.driftDir || (tier >= this.maxTier && bendEnded) || (bendEnded && tier >= 1) || sp < 8 || rec.hitKind || into < 0.45 || outside) this.driftHold = false;
      else steer = this.driftDir * clamp((into - 1.35) / 0.75, -1, 1);
    }
    ctl.drift = this.driftHold;
    ctl.steer = steer;
    // tricks off lips (Showboat always, others by Risk)
    if (this.trickCd > 0) this.trickCd -= dt;
    if (h.airborne && this.trickCd <= 0 && (this.p.tricks || this.rng() < this.risk * 0.05)) { ctl.hop = true; this.trickCd = 1.5; }
    // Clown honks
    if (this.p.honks && (this.honkT -= dt) <= 0) { this.honkT = 3 + this.rng() * 5; race.honk?.(rec); }
    return ctl;
  }
  // item decision: null (keep) or {back, hold}
  wantsItem(dt, race) {
    const rec = this.rec; if (rec.roulette) { if (this.p.instantItems) return { press: true }; return null; }
    const id = rec.item?.id || (rec.orbit > 0 ? 'bonk_trio' : null) || rec.trail; if (!id) return null;
    const it = ITEM_BY_ID[id]; if (!it) return null;
    this.itemWait -= dt; const T = race.track;
    if (race.isBattle) return this._battleItem(dt, race, rec, id, it);
    if (this.p.instantItems) return rec.trail ? { release: true, back: this.rng() < 0.5 } : { press: true, back: this.rng() < 0.3 };
    // shield holders (Hoarder, high IQ) trail holdable items until someone is close behind
    const behind = race.racerBehind(rec), ahead = race.racerAhead(rec);
    const dBehind = behind && T ? -T.delta(rec.s, behind.s) : 99, dAhead = ahead && T ? T.delta(rec.s, ahead.s) : 99;
    if (it.hold && !rec.trail && (this.p.trails || this.iq >= 7) && this.itemWait < 0) return { hold: true };
    if (rec.trail) {
      if (it.kind === 'trap' || id === 'pop_keg') { if (dBehind < 9 || this.itemWait < -12) return { release: true, back: true }; return null; }
      if (dAhead < 22 && Math.abs((ahead?.u ?? 0) - (rec.u ?? 0)) < 2.5) return { release: true, back: false };
      if (dBehind < 6 && this.rng() < dt) return { release: true, back: true };
      return null;
    }
    if (this.itemWait > 0) return null;
    const straight = T ? T.bend(rec.s, 30) < 0.25 : true;
    switch (it.kind) {
      case 'boost': case 'catchup': return straight || this.iq < 4 ? { press: true } : null;
      case 'projectile': case 'homing':
        if (id === 'seeker_wasp') return ahead ? { press: true } : null;
        if (this.iq >= 8) { if (ahead && dAhead < 28 && Math.abs((ahead.u ?? 0) - (rec.u ?? 0)) < 1.6 && straight) return { press: true }; if (behind && dBehind < 10 && this.rng() < dt * 0.5) return { press: true, back: true }; return this.itemWait < -15 ? { press: true } : null; }
        return ahead && dAhead < 35 ? { press: true } : behind && dBehind < 12 ? { press: true, back: true } : this.itemWait < -6 ? { press: true } : null;
      case 'trap': case 'area': case 'bomb':
        if (this.p.blocks || (behind && dBehind < 14)) return { press: true, back: true };
        return ahead && dAhead < 18 ? { press: true } : this.itemWait < -8 ? { press: true, back: true } : null;
      case 'defence':
        if (id === 'honk_blast') { const threat = race.items.objs.some((o) => !o.dead && o.owner !== rec && (o.type === 'proj' || o.type === 'trap') && o.pos && o.pos.distanceTo(rec.handle.pos) < 7) || (race.items.tax && race.items.tax.state === 'hover' && race.order[0] === rec); return threat || (this.iq < 6 && this.itemWait < -4) ? { press: true } : (behind && dBehind < 6 ? { press: true } : null); }
        return { press: true };
      case 'hunter': case 'global': case 'vision': return { press: true };
      case 'skill': return ahead && dAhead < 28 && dAhead > 4 ? { press: true } : null;
      case 'theft': return ahead && dAhead < 55 ? { press: true } : null;
      case 'economy': return { press: true };
      case 'mobility': return (race.items.tax && race.order[0] === rec && race.items.tax.state === 'hover' && race.items.tax.hover < 0.6) || this.itemWait < -10 ? { press: true } : null;
      case 'terrain': return behind && dBehind < 25 ? { press: true } : this.itemWait < -8 ? { press: true } : null;
      case 'power': return this.aggro >= 8 ? (ahead && dAhead < 15 ? { press: true } : this.itemWait < -6 ? { press: true } : null) : { press: true };
      default: return { press: true };
    }
  }
  // arena (no track): aim at the nearest opponent by angle and range
  _battleItem(dt, race, rec, id, it) {
    const h = rec.handle; let near = null, nd = 1e9, na = 0;
    for (const o of race.racers) {
      if (o === rec || !o.handle || o.out) continue; const dx = o.handle.pos.x - h.pos.x, dz = o.handle.pos.z - h.pos.z; const d = Math.hypot(dx, dz);
      if (d < nd) { nd = d; near = o; na = wrapAngle(Math.atan2(dx, dz) - h.yaw); }
    }
    const front = near && Math.abs(na) < 0.22, rear = near && Math.abs(na) > Math.PI - 0.5;
    if (rec.trail) return rear && nd < 9 ? { release: true, back: true } : front && nd < 22 ? { release: true, back: false } : this.itemWait < -10 ? { release: true, back: true } : null;
    if (this.itemWait > 0) return null;
    switch (it.kind) {
      case 'projectile': case 'homing': case 'skill': case 'theft':
        if (id === 'seeker_wasp' || it.kind === 'homing') return near && nd < 40 ? { press: true } : null;
        return front && nd < 26 ? { press: true } : rear && nd < 10 ? { press: true, back: true } : this.itemWait < -9 ? { press: true } : null;
      case 'trap': case 'area': case 'bomb': case 'terrain':
        return rear && nd < 12 ? { press: true, back: true } : front && nd < 14 ? { press: true } : this.itemWait < -8 ? { press: true, back: true } : null;
      case 'power': return near && nd < 14 ? { press: true } : this.itemWait < -5 ? { press: true } : null;
      default: return { press: true };
    }
  }
  resetItemWait() { this.itemWait = this.p.instantItems ? 0 : clamp(4 - this.iq * 0.3, 0.3, 3.5) + this.rng() * 1.5; }
}
const _zp = {};
