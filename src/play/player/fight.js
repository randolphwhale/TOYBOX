// Lad's fists and feet: the punches and everything a fight can end with. Installed on PlayerController.prototype next to MovesMixin.
//
//   Attack                 a punch                               this.punch   an overlay: he keeps running or jumping
//   ... in time            the combos (COMBO in tuning.js): each blow depends on the ones before it. Pressed too early it is only
//                          another plain punch, so hammering the button never gives an ending
//   Attack in the air      jump kick                             this.punch   (def KICKS), a kick that lands holds him up a moment, three times
//   a button kept down     after its blow he winds up (state 'windup', this._charge), and letting go is the big punch, with both buttons
//                          the tornado, with crouch the sky kick       this.strike  'bigpunch', 'tornado', 'skykick'
//   tiptoe + either button a slap that no other foe hears                this.punch   (def SLAP)
//   crouch + Attack        sweep kick (all round, low)           this.strike  state 'sweep'
//   crouch + Attack, fast  slide kick                            this.strike  state 'slidekick'
//   Attack while running   running punch                         this.strike  state 'runpunch'
//   Interact + Attack      flying kick, from the ground or in the air   this.strike  state 'flykick', until he lands
//   Attack in a backflip   backflip kick                         this.strike  state 'backkick'
//   spin + Attack          spin punch (hits hardest)             this.strike  state 'whirl'; in the air the air spin attack, 'airwhirl': all the way round
//
// A strike is a state of its own: it owns his legs until it ends, or until a jump cuts it short (as soon as it has landed, or its
// hits are over). Numbers live in STRIKES / KICKS (tuning.js). What a hit does to a foe is systems/brawl.js: every hit made here
// carries `brawl: '<move>'`.
import * as THREE from 'three';
import { angleApproach } from '../../core/math.js';
import { PUNCH_GROUND, PUNCH_AIR, PUNCH_KEEP, LOW_STATES } from './states.js';
import { PUNCHES, KICKS, STRIKES, BOOTS, COMBO, SLAP, CHARGE } from './tuning.js';
import { lastFoe } from '../../systems/brawl.js';

const _c = new THREE.Vector3(), _d = new THREE.Vector3();
const TOGETHER = 16; // steps (1/120 s) between the two buttons that still count as pressed together, the freeze of a hit included
const MEETS = new Set(['runpunch', 'standkick']); // strikes that a foe can run into (_meetsFist)
const RUN_OF_HITS = 1.3; // seconds without a hit before the rising notes start again

export const FightMixin = {
  // `waited`: not a new press, but one that was made too early and kept until now
  _tryPunch(input, t, waited = false) {
    if (this.controlLock > 0 || this.held) return false;
    if (this.state === 'swim') return this._swimDash?.(t) || false;
    if (this._powerupUse()) return true;
    if (!this.moveEnabled('punch')) return this._spinPressed(input, t);
    if (this.punch && !this.punch.kick && this.punch.landed && !this.grounded) this._endPunch(); // he jumped out of a punch that landed: straight on with a kick
    if (this._trySlap(t)) return true;
    if (!waited && this._combo && !this.punch?.kick) { if (this._beat >= this._open) { if (this._follow(input, t)) return true; } this._combo = ''; }
    if (this.punch || this.strike) { this._punchWait = t.punchBuffer; this._punchLow = !!input.crouch?.held; return false; }
    const air = !this.grounded || this._isAir(this.state);
    if (this.state === 'backflip' && !this.grounded && this.moveEnabled('backKick') && this._chainRule('flips', 'punch') !== false) { this._startStrike('backkick', t); return true; }
    if (!air && (this._tryLow(input, t) || this._trySkidKick(t))) return true;
    if (!air && this.sprinting && this.state === 'run' && this._punchGap >= t.punchChain && this.moveEnabled('runPunch')) { this._startStrike('runpunch', t); return true; }
    let ok = air ? this.moveEnabled('airPunch') && PUNCH_AIR.has(this.state) && !this._launchFlight : PUNCH_GROUND.has(this.state) && !this._forcedLow;
    if (air && this.moveEnabled('airPunch')) ok = this.canFollow('punch', ok); // on the ground a punch follows nothing
    if (!ok) return false;
    if (!air && !this.sprinting && this._windUp('bigpunch', 'punch')) return true;
    this._startPunch(t, air); return true;
  },
  // tiptoeing: whichever button he uses, a quiet slap. True = the press is used up
  _trySlap(t) {
    if (this.state !== 'tiptoe' || !this.grounded || !this.moveEnabled('slap') || !this._unarmed()) return false;
    if (this.punch || this.strike) { this._punchWait = t.punchBuffer; return true; }
    this._combo = ''; this._startPunch(t, false, 0); return true;
  },
  // Holding the button. A press is either a blow or a charge, never one after the other (w): with the button down he winds up from the first
  // step, and lets go of a plain blow (`tap`) unless he was charged by then (CHARGE.ready). What he had wound up by then counts as the blow's own wind-up, so it
  // lands as soon as ever. Blows that answer another one (combos), the running punch, the slides and everything in the air come on the press.
  // True = he is winding up, and the buttons do nothing else.
  _windUp(kind, tap, at = 0) {
    // A crouched tornado keeps the low hitbox through windup, whirl and release (SQUAT_STATES).
    const lowTornado = kind === 'tornado' && (this.state === 'crouch' || this.state === 'crouchslide');
    if (!this._heldA || this.suit || (this._forcedLow && !lowTornado) || !this.moveEnabled(STRIKES[kind].move)) return false;
    this._endPunch(); this._punchWait = this._spinWait = this._whirlWait = 0; this._spinQueued = this._punchLow = false;
    this.setState('windup'); this._charge = { kind, t: at, k: 0, tap }; this._combo = ''; return true;
  },
  _tap(tap, t, had) {
    if (tap === 'punch') { this.setState(this.hSpeed > 0.3 ? 'run' : 'idle'); this._hand = 1; this._punchGap = 0; this._startPunch(t, false); this.punch.t = Math.min(had, this.punch.active[0] * 0.75); this._beat = had; } // the beat of a combo counts from the press
    else { this._startStrike(tap, t); this.strike.t = Math.min(had, this.strike.active[0] * 0.75); }
    return true;
  },
  _chargeTick(dt, input, t) {
    const a = this._heldA, s = this._heldS, C = this._charge, st = this.state;
    if (st !== 'windup' || !C) { // pressed when he could not (hurt, rolling, talking) and still held: as soon as he can
      if (!this._unspent || input.attack?.pressed || this._recover > 0 || this._next || this.punch || this.strike || this._punchWait > 0 || !this.grounded || this.controlLock > 0 || this.held || !this._unarmed() || !this.moveEnabled('punch') || st === 'tiptoe') return false;
      const low = st === 'crouch' || st === 'crouchslide'; if (!low && !PUNCH_GROUND.has(st)) return false;
      return s && this.moveEnabled('spinPunch') && this._windUp('tornado', 'whirl') || (low ? this.moveEnabled('sweepKick') && this._windUp('skykick', 'sweep') : this._windUp('bigpunch', 'punch'));
    }
    if (input.spin?.pressed && C.kind !== 'tornado' && C.t < CHARGE.tap && !this.moveEnabled('tornado') && this.moveEnabled('spinPunch')) return this._tap('whirl', t, C.t);
    C.t += dt; if (s && a && C.kind !== 'tornado' && this.moveEnabled('tornado')) { if (this.moveEnabled('spinPunch')) C.tap = 'whirl'; C.kind = 'tornado'; } // what he has wound up already counts
    if (input.crouch?.held && C.kind === 'bigpunch' && this.moveEnabled('bigKick')) { C.kind = 'skykick'; if (C.tap === 'punch' && this.moveEnabled('sweepKick')) C.tap = this.hSpeed >= t.slideKickMin && this.moveEnabled('slideKick') ? 'slidekick' : 'sweep'; } // crouch a moment after attack, or later: the boot
    C.k = Math.min(1, C.t / CHARGE.ready); // at 1 the star lights up on it (chargelines.js), without a sound (w)
    if (C.t >= 0.16 && C.t - dt < 0.16) this._audio('whoosh', { pitch: 0.55, volume: 0.25 });
    if (a && (s || C.kind !== 'tornado')) return true;
    this._charge = null; this._recover = 0; this._next = null; if (C.kind === 'skykick' && this._ceilingLow()) return this._tap('sweep', t, C.t); // no room to go up
    if (C.k < 1 && !this._forcedLow) return this._tap(C.tap === 'slidekick' && this.hSpeed < 2.5 && C.t > CHARGE.tap ? C.kind === 'skykick' ? 'sweep' : 'punch' : C.tap, t, C.t); // stood still by now: no slide
    if (this._forcedLow) { this.setState(input.crouch?.held || this._forcedLow ? 'crouch' : this.hSpeed > 0.3 ? 'run' : 'idle'); return true; }
    this._startStrike(C.kind, t); if (C.kind === 'skykick') this.vel.y = CHARGE.rise;
    return true;
  },
  // the next blow of a combo, pressed in time
  _follow(input, t) {
    const low = !!input.crouch?.held, seq = this._combo + (low ? 'S' : 'R'), next = COMBO[seq], st = this.state;
    if (!next || !this.grounded || this._isAir(st) || !this.moveEnabled(next.move) || low && this._forcedLow) return false;
    if (!(this.strike || PUNCH_GROUND.has(st) || st === 'crouch' || st === 'crouchslide')) return false;
    if (this.strike) this._endStrike();
    if (next.strike) this._startStrike(next.strike, t, seq); else { if (st === 'crouch' || st === 'crouchslide' || !PUNCH_GROUND.has(st)) this.setState('idle'); this._startPunch(t, false, next.punch, seq); }
    // in time: a small bright note, a step higher each time, and a glint on the fist
    this._audio('beat_tick', { pitch: seq.length === 3 ? 1.5 : 1.1, volume: 0.9 });
    this._burst('sparkle', _c.set(this.pos.x + Math.sin(this.yaw) * 0.5 * this.scale, this.pos.y + 1.0 * this.scale, this.pos.z + Math.cos(this.yaw) * 0.5 * this.scale), { count: seq.length === 3 ? 7 : 4, speed: 2.4, size: 0.28, color: 0xfff3a0 });
    return true;
  },
  _comboAt(seq, open) { this._combo = seq.length < 3 ? seq : ''; this._beat = 0; this._open = open ?? 99; },
  // attack while he skids to a stop out of a run: the slide kick, as from a crouch slide
  _trySkidKick(t) {
    if (this.state !== 'brake' || !this.moveEnabled('slideKick')) return false;
    if (!this._windUp('bigpunch', 'slidekick')) this._startStrike('slidekick', t); return true;
  },
  // Dive and attack within a moment of each other: feet first. The dive or the punch the first press began turns into it.
  _tryFlyKick(input, t) {
    const a = !!input.attack?.pressed, e = this._diveDown; this._sinceDive = e ? 0 : (this._sinceDive ?? 99) + 1; const sinceA = a ? 0 : (this._sinceAttack ?? 99) + 1;
    if (!(a && this._sinceDive <= TOGETHER || e && sinceA <= TOGETHER) || !input.spin && !input.oldScheme) return false;
    if (!this.moveEnabled('flyKick') || !this.moveEnabled('punch') || !this._unarmed() || this.controlLock > 0 || this.held || this._forcedLow || this.suit || this._launchFlight) return false;
    if (e && !a && (!input.dive || input.dive.linked) && this.loadout?.carry?.findNearby?.()) return false; // he means the foe at his feet
    const st = this.state, air = !this.grounded || this._isAir(st), begun = st === 'dive' && this.stateTime < 0.16 || st === 'windup' && this._charge?.t < CHARGE.tap;
    if (this.strike && !(this.strike.t < 0.14 && !this.strike.landed && !this.strike.def.air)) return false;
    if (!begun && (air ? this.diveUsed || !PUNCH_AIR.has(st) : !(this.strike || PUNCH_GROUND.has(st) || st === 'crouch' || st === 'crouchslide'))) return false;
    this._startStrike('flykick', t); this._sinceDive = this._sinceAttack = 99; return true;
  },
  // crouch + attack: a slide when he comes in fast, else the sweep
  _tryLow(input, t) {
    const st = this.state, low = input.crouch?.held || this._forcedLow || this._punchLow && this._punchWait > 0;
    if (!low || !(PUNCH_GROUND.has(st) || st === 'crouch' || st === 'crouchslide')) return false;
    if (this.hSpeed >= t.slideKickMin && this._punchGap >= t.punchChain && this.moveEnabled('slideKick')) { if (!this._windUp('skykick', 'slidekick')) this._startStrike('slidekick', t); return true; }
    if (!this.moveEnabled('sweepKick')) return false;
    if (this._windUp('skykick', 'sweep')) return true;
    this._startStrike('sweep', t); return true;
  },
  // spin and attack at once, or attack at any time during a spin
  _trySpinPunch(input, t) {
    if (!this.moveEnabled('spinPunch') || !this._unarmed() || this.controlLock > 0 || this.held || this._forcedLow) return false;
    if (this._trySlap(t)) return true;
    const st = this.state, air = !this.grounded || this._isAir(st);
    if (air ? this._launchFlight || this._airWhirled || !(st === 'airspin' || PUNCH_AIR.has(st)) : !(st === 'spin' || PUNCH_GROUND.has(st))) return false;
    if (air && !this.moveEnabled('airPunch')) return false;
    if (!air && this._heldS && this._windUp('tornado', 'whirl', st === 'spin' ? 0.03 : 0)) return true;
    this._startStrike(air ? 'airwhirl' : 'whirl', t); return true;
  },
  // Both buttons within a moment of each other: the second press turns the first one's move into the spin punch. True = the presses are used up.
  _bothButtons(input, t) {
    if (this._whirlWait > 0 && !this.punch && !this.strike && (this.state === 'spin' || this.state === 'airspin')) { this._whirlWait = 0; return this._trySpinPunch(input, t); } // pressed while the spin's own hit froze him
    const a = !!input.attack?.pressed, s = !!input.spin?.pressed, near = this._attackAge(a) <= TOGETHER; if (!a && !s || !this.moveEnabled('punch') || !this.moveEnabled('spinPunch') || !this._unarmed()) return false;
    const P = this.punch, spinning = this.state === 'spin' || this.state === 'airspin';
    if (s && P && near && (P.kick ? P.n === 1 : P.seq.length === 1)) return this._trySpinPunch(input, t); // attack first, spin right behind it
    const yes = a && (s || this.state === 'spin' || spinning && this._chainRule('airSpin', 'punch') === undefined) || s && P && near;
    if (P && yes && P.t <= P.active[1]) { this._spinWait = this._whirlWait = 0.3; return true; } // after two punches: that punch lands first
    if (P && ((a && this._spinWait > 0) || (s && this._punchWait > 0) || yes)) { this._whirlWait = 0.3; this._punchWait = 0; return true; }
    if (yes && this.strike) { this._whirlWait = 0.25; return true; }
    return yes && this._trySpinPunch(input, t);
  },
  _attackAge(pressed) { return (this._sinceAttack = pressed ? 0 : (this._sinceAttack ?? 99) + 1); },

  // A press during the freeze of a hit is kept for the moment it ends (a jump is kept by its own buffer).
  _pressInStop(input, t) {
    const a = !!input.attack?.pressed, s = !!input.spin?.pressed, near = this._attackAge(a) <= TOGETHER, spinning = this.state === 'spin' || this.state === 'airspin' && this._chainRule('airSpin', 'punch') === undefined;
    if (!a && !s || !this.punch && !this.strike && !spinning || !this._unarmed()) return;
    if ((a && (s || spinning || this._spinWait > 0) || s && (near || this._punchWait > 0)) && this.moveEnabled('spinPunch') && this.moveEnabled('punch')) { this._whirlWait = 0.3; this._punchWait = this._spinWait = 0; return; }
    if (spinning) return;
    if (a) { this._combo = ''; this._punchWait = t.punchBuffer; this._punchLow = !!input.crouch?.held; } if (s) // too early for the combo
      this._spinWait = 0.3;
  },

  // who he means: the foe nearest to where the stick points, else to where he looks
  _pickFoe(range, deg = 70) {
    if (this.faceLock != null) return null;
    const at = _c.set(this.pos.x, this.pos.y + 0.8 * this.scale, this.pos.z), w = this._wish(this._lastInput || {}), aim = this.ctx.combat?.autoAim;
    if (!aim) return null;
    return (w.mag > 0.3 && aim(at, Math.atan2(w.x, w.z), { deg: deg * 0.8, range, things: true })) || aim(at, this.yaw, { deg, range, things: true }) || null;
  },
  _faceFoe(range, deg, turn = true) {
    const foe = this._pickFoe(range, deg), w = this._wish(this._lastInput || {});
    if (foe?.pos) this.yaw = Math.atan2(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z);
    else if (w.mag > 0.3 && turn) this.yaw = Math.atan2(w.x, w.z);
    return foe;
  },

  // ---------- punches and the jump kick ----------
  _startPunch(t, air, step = 1, seq = 'R') {
    let n, d;
    if (air) { n = Math.min(KICKS.length, (this._kicks || 0) + 1); d = KICKS[n - 1]; this._airPunched = true; }
    else if (!step) { n = 1; d = SLAP; seq = ''; this._hand = 1; }
    else { n = step; d = PUNCHES[n - 1]; this._comboAt(seq, d.open); this._hand = this._punchGap < 0.5 && this._hand === 1 ? 2 : 1; } // left and right take turns, in time or not
    this._punchWait = 0; this._punchLow = false; this._spinWait = 0; this._unspent = false;
    this.punch = { n, seq: air ? '' : seq, hand: air ? 0 : this._hand, kick: air, t: 0, dur: d.dur, active: d.active, def: d, hits: new Set(), landed: false, from: this.state };
    const foe = this._faceFoe((d.range + (air ? 1.4 : 1.2)) * this.scale, 70, !air);
    if (air) this._lift(foe, d, t);
    else { // lean in: at least this much speed along the punch, never past what the hero already had
      const w = this._w, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), along = this.vel.x * fx + this.vel.z * fz;
      const gap = foe?.pos ? Math.hypot(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z) - (foe.body?.radius ?? 0.4) * 0.7 - d.near * this.scale : 0;
      const v = foe?.body?.vel, comes = v ? -(v.x * fx + v.z * fz) : 0; // one that runs at him comes by itself: he stands his ground
      const step = comes > 1.5 ? 0 : gap > 0 ? Math.max(d.step, Math.min(6.5, Math.sqrt(2 * t.groundDecel * gap))) : d.step; // a foe just out of reach: step in
      // a step the punch gave him stops at a ledge the way tiptoe does (_edgeGuard); speed the player brought himself does not
      this._lunge = along < step || !!this._lunge && !w.mag && this.hSpeed > 0.3;
      if (along < step) { this.vel.x += fx * (step - along); this.vel.z += fz * (step - along); }
    }
    this.model?.punchAnim?.({ n, slap: !step && !air, hand: this._hand, kick: air, range: d.range, dur: d.dur, active: d.active, heavy: !!d.heavy });
    this._audio('whoosh', { pitch: d.pitch, volume: d.quiet ? 0.12 : d.heavy ? 0.6 : 0.42 });
    this._move_(!step && !air ? 'slap' : air ? 'airPunch' : n === 3 ? 'punchHook' : 'punch', !step && !air ? 'slap' : air ? 'airPunch' : n === 3 ? 'punchCombo' : 'punch');
  },
  // the second and third kick of a run follow the foe the last one carried off, and the first one a foe the upper hook threw up
  _lift(foe, d, t) {
    if (!(this._kickHang > 0 || foe?._brawl?.high && !foe.body.grounded) || !foe?.pos) return;
    const dx = foe.pos.x - this.pos.x, dz = foe.pos.z - this.pos.z, l = Math.hypot(dx, dz) || 1, gap = Math.max(0, l - (foe.body?.radius ?? 0.4) - 0.5 * this.scale), v = Math.min(6, gap / 0.09);
    this.vel.x = dx / l * v; this.vel.z = dz / l * v; this.vel.y = Math.max(this.vel.y, Math.min(4, (foe.pos.y - this.pos.y) * 5));
  },
  _endPunch() {
    if (!this.punch) return;
    this.punch = null; this._punchGap = 0;
  },
  _punchStep(dt, input, t) {
    this._beat = Math.min(9, (this._beat ?? 9) + dt); if (this._combo && this._beat > this._open + t.comboWindow) this._combo = '';
    if (this._hitRunT > 0 && (this._hitRunT -= dt) <= 0) this._hitRun = 0;
    if (this._whirlWait > 0) this._whirlWait -= dt;
    if (this.grounded) { this._kicks = 0; this._kickHang = 0; this._airWhirled = false; } else if (this._kickHang > 0) this._kickHang -= dt;
    if (this._skidKick) this._bootsOut(dt, t);
    if (this.strike) { if (this._punchWait > 0) this._punchWait -= dt; return; } // _strikeStep runs it
    if (!this.punch) { // a spin between two punches does not break the combo
      if (!this.isSpinning) this._punchGap = Math.min(9, this._punchGap + dt);
      if (this._punchWait > 0) { this._punchWait -= dt; if (this._tryPunch(input, t, true)) this._punchWait = 0; } // the punch it waited for was cut short (he crouched)
      return;
    }
    const P = this.punch; P.t += dt;
    if (this._punchWait > 0) this._punchWait -= dt;
    if (!PUNCH_KEEP.has(this.state) && this.state !== P.from) { this._endPunch(); return; }
    if (P.t >= P.active[0] && P.t <= P.active[1] + dt) this._blow(P, t);
    this._missBeat(P, dt, t);
    if (P.rest > 0) { P.rest -= dt; P.t -= dt; return; }
    if (this._whirlWait > 0 && (P.t > P.active[1] || P.kick && P.n === 1)) { this._whirlWait = this._spinWait = 0; this._endPunch(); this._trySpinPunch(input, t); return; }
    if (this._spinWait > 0 && P.t > P.active[1]) return;
    const next = P.kick ? (P.landed ? P.def.next : P.dur) : P.def.next; // a kick that lands can be followed at once
    if (this._punchWait > 0 && P.t >= next && P.n < 3) { this._endPunch(); this._tryPunch(input, t, true); return; }
    if (P.t >= P.dur) { const again = this._punchWait > 0; this._endPunch(); if (again) this._tryPunch(input, t, true); }
  },

  // ---------- strikes: the moves that own the whole body ----------
  _startStrike(name, t, seq = '') {
    const d = STRIKES[name], air = !!d.air, was = this.state; this._unspent = false;
    this._endPunch(); this._punchWait = this._spinWait = this._whirlWait = 0; this._punchLow = this._spinQueued = this._lunge = false;
    this._comboAt(name === 'runpunch' ? 'R' : seq, d.open); this._hand = name === 'runpunch' ? 1 : 0; // the running punch counts as the first punch of a combo
    if (name === 'flykick' || name === 'backkick') this._faceFoe((d.range + (name === 'flykick' ? 6 : 1)) * this.scale, 40, name === 'flykick');
    else if (name === 'burstkick') this._faceFoe(4 * this.scale, 60);
    else if (name !== 'sweep') this._faceFoe((d.range + (name === 'runpunch' ? 3 : 1.4)) * this.scale, name === 'runpunch' || name === 'slidekick' ? 35 : 80);
    else this._faceFoe((d.range + 0.5) * this.scale, 180);
    const run = this.sprinting; this.setState(d.state);
    this.strike = { name, t: 0, def: d, dur: d.dur, active: d.active, hits: new Set(), landed: false, from: was, speed: Math.max(d.speed || 0, name === 'slidekick' ? Math.min(this.hSpeed, d.speed + 2) : 0), run };
    if (name === 'flykick') { // it flies further than a dive (w); the slide it ends in is the price
      const sp = Math.max(t.flyKickFwd, Math.min(this.hSpeed + 2, t.flyKickMax)); this.vel.x = Math.sin(this.yaw) * sp; this.vel.z = Math.cos(this.yaw) * sp;
      this.vel.y = this.grounded || was === 'dive' ? t.flyKickVy : Math.max(this.vel.y * 0.3, 0) + t.flyKickVy * 0.35;
      this.grounded = false; this.coyoteT = 1; this.diveUsed = this._dove = this._airPunched = true; this.jumpCutDone = true;
    } else if (name === 'skykick') { this.vel.x = Math.sin(this.yaw) * 1.5; this.vel.z = Math.cos(this.yaw) * 1.5; this.vel.y = CHARGE.rise; this.grounded = false; this.coyoteT = 1; this.jumpCutDone = true; } // up after the foe
    else if (name === 'backkick') { this.vel.x *= 0.25; this.vel.z *= 0.25; this.vel.y = Math.min(Math.max(this.vel.y, 5), 9); this._airPunched = true; this.jumpCutDone = true; } // he turns on the spot, a little longer in the air
    else if (air) { this._airWhirled = true; this.airSpinUsed = this._airSpun = true; this._airPunched = true; this.jumpCutDone = true; }
    else if (d.speed) { this.vel.x = Math.sin(this.yaw) * this.strike.speed; this.vel.z = Math.cos(this.yaw) * this.strike.speed; }
    if (name === 'whirl' && was === 'spin') this.strike.t = d.active[0] * 0.4; // the spin was the wind-up
    this._audio('whoosh', { pitch: d.pitch, volume: 0.65 });
    if (d.speed || name === 'flykick') this._dust(name === 'burstkick' ? 9 : 6, name === 'burstkick' ? 3.5 : 2);
    this.model?.squash?.(name === 'runpunch' ? 0.9 : 0.94);
    this._move_(d.move, d.move);
  },
  _endStrike() { if (this.strike) { const d = this.strike.def; if (d.rest) { this._recover = d.rest; this._airRest = !!d.air; this._restPose = d.brawl; this._punchWait = this._spinWait = this._whirlWait = 0; } if (this.strike.def.ghost) this.iframes = Math.max(this.iframes, 0.15); this.strike = null; this._punchGap = 0; this._spinCd = 0; } },
  // A spin punch and its recovery take no attack or spin, but they remember the last one asked for (the two buttons together count as one)
  // and do it as soon as they are over. One, so hammering the buttons doesn't go on after he lets go.
  _recoverView(dt, input) {
    const a = input.attack, s = input.spin, pa = !!a?.pressed, ps = !!s?.pressed;
    let N = this._next; if (N) N.age++;
    if (pa || ps) N = this._next = { a: pa || !!N?.a && N.age <= TOGETHER, s: ps || !!N?.s && N.age <= TOGETHER, low: !!input.crouch?.held, age: 0 };
    if (!this.strike) this._recover -= dt;
    if (this.state === 'hurt' || this.dead) N = this._next = null; // what he meant to do no longer fits
    const wait = N && N.a && N.s && this._airWhirled && !this.grounded && this._recover > -0.35; // one spin punch each time he is in the air: the next starts as he lands
    const over = !this.strike && this._recover <= 0 && !wait, v = Object.create(input), k = (b, on) => ({ pressed: over && !!on, held: over && !!b?.held, released: over && !!b?.released });
    if (a) v.attack = k(a, N?.a); if (s) v.spin = k(s, N?.s);
    if (over) { if (N?.low && !(N.a && N.s) && input.crouch && !input.crouch.held) v.crouch = { ...input.crouch, held: true }; this._recover = 0; this._next = null; }
    return v;
  },
  // can what he is doing now be cut short? (its hits first; a spin punch never)
  _strikeHeld() { const S = this.strike; return !!S && (S.t <= S.active[1] || !!S.def.rest); },
  // Its clock and its hits, on the ground and in the air. Returns true while it goes on.
  _strikeTick(dt, input, t) {
    const S = this.strike, d = S.def; S.t += dt;
    if (d.every && S.t > (S.again ?? d.active[0] + d.every)) { S.again = S.t + d.every; S.hits.clear(); this._audio('whoosh', { pitch: 0.8 + S.t * 0.3, volume: 0.4 }); this._dust(3, 3); } // round and round
    if (S.t >= S.active[0] && S.t <= S.active[1] + dt) this._blow(S, t);
    this._missBeat(S, dt, t);
    if (S.t < S.dur && !(S.t >= (S.landed ? d.next : S.dur) && (this._punchWait > 0 || this._whirlWait > 0))) return true;
    const again = this._punchWait > 0 && !d.rest, whirl = this._whirlWait > 0 && !d.rest; this._endStrike();
    if (this.grounded) this.setState(input.crouch?.held || this._forcedLow ? 'crouch' : this.hSpeed > 0.3 ? 'run' : 'idle'); else this.setState('fall');
    if (whirl) { this._whirlWait = 0; this._trySpinPunch(input, t); } else if (again) this._tryPunch(input, t, true);
    return false;
  },
  _strikeStep(dt, input, w, t) {
    const S = this.strike, d = S.def, s = S.t;
    // a jump cuts it short: as soon as it lands, or once its hits are over
    if (this.bufferT > 0 && (S.landed || s > S.active[1]) && !d.rest && !this._ceilingLow()) {
      const st = this.state; this._endStrike(); this.setState(LOW_STATES.has(st) && input.crouch?.held ? 'crouch' : 'run'); if (this._tryJumpGround(input, t, w)) return;
      return;
    }
    if (d.speed) {
      let a = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)); if (w.mag > 0.2) a = angleApproach(a, Math.atan2(w.x, w.z), d.turn * dt);
      const k = s < d.push ? 1 : Math.max(0, 1 - (s - d.push) / Math.max(0.05, S.dur - d.push)), sp = d.end + (S.speed - d.end) * k * (S.landed && S.name === 'runpunch' ? 0.35 : 1);
      this.yaw = a; this.vel.x = Math.sin(a) * sp; this.vel.z = Math.cos(a) * sp; this._dustTick(dt, 0.05, 2);
      this._edgeGuard(dt, t, false);
    } else {
      const go = d.step && s >= S.active[0] - 0.08 && s <= S.active[1] && !(S.landed && S.name !== 'whirl') ? d.step : 0;
      if (go) { this.vel.x = Math.sin(this.yaw) * go; this.vel.z = Math.cos(this.yaw) * go; this._edgeGuard(dt, t, false); }
      else this._accelH(dt, w, d.drift ?? 1.2, 30, t.groundDecel, t.groundGrip, t.skidAccel);
    }
    this._strikeTick(dt, input, t);
  },

  // A blow that lands freezes him for a moment, and his combo's clock with it. One that misses takes the same moment off the clock, so the
  // rhythm is the same against the air as against a foe.
  _missBeat(P, dt, t) {
    if (P.landed || P.kick || P.missed || P.t <= P.active[1] + dt) return;
    P.missed = true; const stop = P.def.stop ?? (P.def.heavy ? 0.07 : t.punchHitstop); this._beat -= stop; if (P === this.punch) P.rest = stop;
  },

  // A flying kick has landed: the boots go on in front of him along the ground, and hit for as long as they have speed. Landed on his feet
  // (a kick out of a skid) that is the skid, and the first moment of it if he runs straight off.
  _landKick(K) { this._skidKick = { name: 'flykick', slides: true, def: BOOTS, t: 0, dur: 9, active: [0, 9], hits: K?.hits || new Set(), landed: !!K?.landed }; },
  _bootsOut(dt, t) {
    const K = this._skidKick, st = this.state, out = st === 'slide' && this._feetFirst || st === 'brake'; K.t += dt;
    if (!this.grounded || this.punch || this.strike || !(out && this.hSpeed > t.bootSpeed || K.t < 0.12 && (out || st === 'run' || st === 'land' || st === 'idle'))) { this._skidKick = null; return; }
    this._blow(K, t);
  },

  // ---------- the hit itself ----------
  _blow(P, t) {
    // the backflip on the spot: first the foes in front of him, over his head, then the ones behind
    if (P.def.back) { const y = this.yaw; if (P.t < P.def.back) this._hitAt(P, t, y, new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y))); else { if (!P.turned) { P.turned = true; P.landed = false; } this._hitAt(P, t, y + Math.PI); } return; }
    this._hitAt(P, t, this.yaw);
  },
  _hitAt(P, t, yaw, dir = null) {
    const d = P.def, s = this.scale, before = P.hits.size;
    const move = d.brawl || (P.kick ? 'kick' : 'punch');
    const list = this.ctx.combat?.meleeArc?.(this.pos, yaw, { range: d.range * s, arcDeg: d.arcDeg, height: (this._squat ? Math.min(1, d.height ?? 1.5) : d.height ?? 1.5) * s, below: (d.below ?? 0.6) * s, round: !!d.round, owner: this, exclude: P.hits, knock: 0, statics: true, staticKind: 'blunt', juice: false,
      hit: { ...(dir && { toward: dir }), kind: 'blunt', damage: d.damage, knock: d.knock * (P.power || 1), power: P.power || 1, launch: (d.launch || 0) * (P.power ? 0.4 + 0.6 * P.power : 1), stun: d.stun, trip: d.trip, shove: d.shove, pop: d.pop, down: d.down, noGrab: d.noGrab, quiet: !!d.quiet, brawl: move, last: P.kick && P.n === KICKS.length, punch: P.kick || P.name ? 0 : P.n, big: s > 1.2 } }) || [];
    if (P.hits.size === before || !list.length) return;
    const foe = list.find((e) => e.isActor && !e.isProp), hit = foe || list[0], first = !P.landed, heavy = !!d.heavy, end = foe && lastFoe(this.ctx, this, foe);
    P.landed = true;
    if (first || end) {
      const stop = end ? t.lastHitstop : d.stop ?? (heavy ? 0.07 : t.punchHitstop);
      if (this.ctx.combat?.hitstop) this.ctx.combat.hitstop(stop, end); else this._stopT = stop;
      if (!d.quiet) this._shake(heavy ? 0.24 : 0.09, heavy ? 180 : 80);
    }
    if (foe && P.kick) this._kickLands(P, foe, t);
    if (foe && P.name === 'flykick' && first && !P.slides) { this.vel.x *= 0.6; this.vel.z *= 0.6; this.vel.y = Math.max(this.vel.y, 4.5); } // it stops him a little and lifts him over them
    const y = foe ? foe.pos.y + (foe.body?.height ?? 1) * (move === 'sweep' || move === 'slide' ? 0.25 : 0.55) : this.pos.y + 0.85 * s;
    const at = _d.set((hit.pos.x + this.pos.x) / 2 + Math.sin(yaw) * 0.25, y, (hit.pos.z + this.pos.z) / 2 + Math.cos(yaw) * 0.25);
    this._burst('star', at, { count: heavy ? 9 : 4 }); if (heavy) this._burst('ring', at, { count: 1, size: 0.8 });
    // every hit in a row sounds a step higher; an ending lands with a deep thump under it
    if (foe) { this._hitRun = Math.min(9, (this._hitRun || 0) + 1); this._hitRunT = RUN_OF_HITS; }
    if (d.quiet) { this._audio('slap', { pitch: 1, volume: 0.4 }); return; }
    this._audio('kick', { pitch: (heavy ? 0.85 : 1.05) + 0.075 * (this._hitRun || 1), volume: heavy ? 0.9 : 0.65 });
    if (heavy) this._audio('thump', { pitch: end ? 0.85 : 1, volume: end ? 1 : 0.8 });
  },
  // A foe runs into him while he punches at it: the blow lands there and then, and if that stops the foe it does no harm. So pressing a
  // little late still works. What a punch does not stop (bosses, heavy foes) and what is thrown at him still hurts.
  _meetsFist(foe, t) {
    if (this.state === 'windup' && this._charge?.tap === 'punch' && this._charge.t < CHARGE.tap && foe?.isActor) this._tap('punch', t, this._charge.t); // still only a press
    const P = this.strike || this.punch; if (!P || !foe?.isActor || P.t > P.active[1] || !(P === this.punch && !P.kick || MEETS.has(P.name))) return false;
    if (!P.hits.has(foe)) this._blow(P, t);
    return P.hits.has(foe) && !!(foe.dead || foe.dying || foe.alive === false || foe._brawl);
  },
  // A kick that lands holds him up for a moment, so that he can kick again. After the third he drops.
  _kickLands(P, foe, t) {
    if ((this._kicks || 0) >= KICKS.length || !(foe.isEnemy || foe.punchable)) return;
    this._kicks = P.n; const last = P.n === KICKS.length;
    this._kickHang = last ? 0 : t.kickHang; this.vel.y = last ? Math.max(this.vel.y, 5) : t.kickLift; this.jumpCutDone = true;
    this.vel.x *= last ? -0.25 : 0.2; this.vel.z *= last ? -0.25 : 0.2;
  },
};
