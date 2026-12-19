// Wave 1 Camera stream. Align-behind while moving + pitch assists (camera.md section 7).
//
// alignRate(rig, p, follow, M, dt) -> target yaw rate (rad/s) from auto-align (before the shared yaw-rate spring)
//   Δ = wrap(travelYaw − camYaw); speedK = clamp(speed / runSpeed, 0, 1.3) (0 below 1.5 m/s)
//   shape: |Δ| < 8° -> 0; 8°..90° -> sin|Δ|; 90°..150° -> fades to 0; ≥ 150° -> 0 (running toward the lens never swings)
//   rate = K(setting) × speedK × shape × gate; gates: move ramp (0.4 s in / 0.2 s out), manual (0 for 2.5 s after look
//   input then 1 s blend), sticky intent (M3), no-align states, airborne × 0.5, mounted × 1.5 (cap 2.2 rad/s)
// pitchAssist(rig, p, follow, dt) -> pitch offset (rad) added on top of rig.pitch: fall lead, slope assist, ledge peek
//   (only without recent manual pitch), plus rest-pitch easing of rig.pitch itself.
import * as THREE from 'three';
import { MASK } from '../../core/constants.js';
import { clamp, wrap, smoothDamp, smoothSpring, settle, DEG } from './springs.js';
import { ALIGN_K } from './options.js';

export const MANUAL_HOLD = 2.5; // s: assists contribute zero after any look input (PLAN3 rule 1)
export const MANUAL_BLEND = 1.0; // s: assists fade back in afterwards
const RUN_SPEED = 8.5;
const NO_ALIGN = new Set(['wallslide', 'walljump', 'wallrun', 'ledge', 'climb', 'hurt', 'bonk', 'dead', 'pound', 'spin', 'stunned', 'held', 'getup', 'ladder', 'net', 'pole', 'bars', 'rope']);
const _o = new THREE.Vector3(), _dn = new THREE.Vector3(0, -1, 0);

// 0..1 gate after manual look
export function manualGate(manualT) { return manualT < MANUAL_HOLD ? 0 : clamp((manualT - MANUAL_HOLD) / MANUAL_BLEND, 0, 1); }

export class AutoAlign {
  constructor() { this.moveGate = 0; this.sticky = false; this.lastRate = 0; this.slope = 0; this._sl = { v: 0 }; this.peek = 0; this._pk = { v: 0 }; this.slopeT = 0; this.peekHold = 0; this.peekFwd = 0; }
  reset() { this.moveGate = 0; this.sticky = false; this.lastRate = 0; this.slope = 0; this.slopeS = 0; this.peek = 0; this._sl.v = this._pk.v = 0; if (this._sl2) this._sl2.v = 0; }
  alignRate(rig, p, follow, M, dt) {
    // Carry is applied as a separate displacement. Subtracting it from
    // the already relative velocity steers a held run against the deck.
    const vx = p.vel.x, vz = p.vel.z, sp = Math.hypot(vx, vz);
    const moving = sp > 1.5 && !p.dead;
    this.moveGate = clamp(this.moveGate + (moving ? dt / 0.4 : -dt / 0.2), 0, 1);
    const K0 = ALIGN_K[rig.settings.align] ?? ALIGN_K.normal;
    if (!M.align || K0 <= 0 || this.moveGate <= 0) return 0;
    const travel = Math.atan2(vx, vz), d = wrap(travel - rig.yaw), ad = Math.abs(d);
    // M3 sticky intent: after manual look, running toward the lens (> 100°) keeps align off until < 60°
    if (rig.manualT < MANUAL_HOLD && ad > 100 * DEG) this.sticky = true;
    if (this.sticky && (ad < 60 * DEG || !moving)) this.sticky = false;
    if (this.sticky) return 0;
    const gm = manualGate(rig.manualT); if (gm <= 0) return 0;
    const st = p.state;
    if (NO_ALIGN.has(st) || follow.cls === 'wall' || follow.cls === 'ledge' || follow.cls === 'climb' || follow.wallChain || follow.sinceWall < 0.6) return 0;
    if (p.aiming || rig.ctx.aim?.active) return 0;
    let shape = 0;
    if (ad < 8 * DEG) shape = 0;
    else if (ad <= Math.PI / 2) shape = Math.sin(ad);
    else if (ad < 150 * DEG) shape = (150 * DEG - ad) / (60 * DEG);
    if (shape <= 0) return 0;
    const speedK = clamp(sp / RUN_SPEED, 0, 1.3);
    let K = K0 * (M.alignK ?? 1);
    if (follow.cls === 'air') K *= 0.5;
    let rate = K * speedK * shape * this.moveGate * gm * Math.sign(d);
    if (p.mounted) rate = clamp(rate * 1.5, -2.2, 2.2);
    return rate;
  }
  // slope assist + ledge peek (P2); returns a pitch offset in radians (positive = look further down)
  pitchAssist(rig, p, follow, dt) {
    const world = rig.ctx.world, gm = manualGate(rig.manualPitchT);
    let slopeT = 0, peekT = 0, peekFwd = 0;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (gm > 0 && follow.cls === 'ground' && sp > 2.5) {
      // slope: angle of the ground along the travel direction
      const n = p.body?.groundNormal;
      if (n && n.y < 0.995 && n.y > 0.5) {
        const ux = p.vel.x / sp, uz = p.vel.z / sp; const along = -(n.x * ux + n.z * uz) / Math.max(0.3, n.y); // rise per metre
        this.slopeT = Math.abs(along) > 0.08 ? this.slopeT + dt : 0;
        if (this.slopeT > 0.3) slopeT = clamp(-0.5 * Math.atan(along), -12 * DEG, 12 * DEG);
      } else this.slopeT = 0;
      // ledge peek: a drop > 2.5 m within 1.5 m ahead, running AWAY from the lens (travel within 40 deg of the view) and seen
      // on two probes in a row (fx_camstep: side-stepping along a narrow sky course, on and off its raised blocks, hit the
      // course edge every other step and nodded the view 10 deg down and up again)
      const away = Math.abs(wrap(Math.atan2(p.vel.x, p.vel.z) - rig.yaw)) < 40 * DEG;
      if (!away) { this._edge = false; this._edgeN = 0; }
      else if (world?.raycast && (this._pT = (this._pT || 0) - dt) <= 0) {
        this._pT = 0.1; const ux = p.vel.x / sp, uz = p.vel.z / sp; let h = null;
        // (fx_camstep) any solid top from 2.6 m below the feet up (a raised step, a block, a wall) means no drop: a ray from
        // feet + 0.6 started INSIDE a raised step / stair / block the hero runs toward, missed it and peeked 10 deg down at
        // every step up
        const x = p.pos.x + ux * 1.5, z = p.pos.z + uz * 1.5;
        if (world.groundAt) { try { h = world.groundAt(x, z, p.pos.y + 40, 42.6, this._gOpts || (this._gOpts = { ignore: p })); } catch (e) { h = null; } }
        else { try { h = world.raycast(_o.set(x, p.pos.y + 0.6, z), _dn, 3.2, MASK.SOLID, {}); } catch (e) { h = null; } }
        this._edgeN = h ? 0 : (this._edgeN || 0) + 1;
        this._edge = this._edgeN >= 2;
      }
      if (this._edge) this.peekHold = 0.8; // (fx_camstep: held 0.8 s and eased 0.4 s, a narrow sky course's edges no longer nod the view)
    } else { this.slopeT = 0; this._edge = false; }
    if (this.peekHold > 0) { this.peekHold -= dt; if (gm > 0) { peekT = 10 * DEG; peekFwd = 0.6; } }
    // (p1_camera) two stages, like the ground line: the slope target steps (onto / off a face, across a pyramid ridge where
    // it flips sign) and a single spring that reached the new value with speed was stopped dead by smoothDamp's overshoot
    // clamp -- a 47 deg/s pitch-rate step, a 0.11 m/frame^2 lens jerk at the foot of every slope run across at an angle
    // (both stages without that clamp: smoothSpring)
    const st2 = this._sl2 || (this._sl2 = { v: 0 });
    this.slopeS = smoothSpring(this.slopeS || 0, slopeT * gm, st2, 0.12, dt);
    this.slope = smoothSpring(this.slope, this.slopeS, this._sl, 0.16, dt);
    this.peek = smoothDamp(this.peek, peekT * gm, this._pk, 0.4, dt);
    // (F1: eased like the peek pitch; it used to step 0 -> 0.6 in one frame, a 0.36 m lens jump the pull-in metric caught)
    this.peekFwd = smoothDamp(this.peekFwd, peekFwd * gm, this._pf || (this._pf = { v: 0 }), 0.2, dt);
    return this.slope + this.peek + follow.fallPitch;
  }
  // rest pitch: ease rig.pitch toward the preset rest pitch at 0.35 rad/s when the player has not touched pitch for 6 s and moves
  restPitch(rig, p, restPitch, dt) {
    if (rig.manualPitchT < 6 || restPitch == null) return;
    if (Math.hypot(p.vel.x, p.vel.z) < 1.5) return;
    const d = restPitch - rig.pitch, m = 0.35 * dt;
    rig.pitch += d > m ? m : d < -m ? -m : d;
  }
}
export { settle };
