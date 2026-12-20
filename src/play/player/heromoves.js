// W3-10 Hero signature moves (docs/design/mech_world.md section 3). Installed on PlayerController.prototype as HeroMovesMixin.
// systems/heroes.js sets player.heroMove = hero id (null for Pip: the classic hero's movement is exactly unchanged and
// dev/A/movement.test pins it). Each move uses inputs the hero already has (no new binding is required; an optional `special`
// action is read when the Bindings layer provides one, see docs/HOOKS3.md W3-10):
//   clover  Puddle Skip     land on water at speed and skip off it (3 skips, each 85% as high)
//   nova    Thruster Hover  hold Jump while falling: hover for 0.9 s (refills on landing)
//   tamsin  Brightshield    a hit from the front is blocked every 6 s (hold Tiptoe, or Special, to keep the shield up)
//   marlo   Cannonball      ground pound into water: deep plunge, and the next breach leaps 1.75x as high
//   dusty   Prospect        ground pound on soft ground digs up a coin (once per spot) and unearths buried parts
//   wisp    Blink Step      Action in the air: blink 3.5 m forward through foes (once per jump)
//   kipa    Vine Whip       Action: whip to a hook / ceiling ahead and fly to it; with no anchor, whip foes in front
//   zip     Wall Run        jump along a wall at running speed: run across it for up to 0.9 s, kick off any time
//   rally   Rebound         every stomp in a row without landing bounces 15% higher (up to 3)
//   muffin  Dough Roll      rolls last 60% longer and flatten small foes
//   pinna   Frost Skate     running fast over water freezes it under your feet
//   origa   Paper Glide     hold Jump while falling to glide
//   sefi    Sun Read        hold Tiptoe still for 0.6 s: reveal hidden things within 10 m for 5 s
//   bruno   Big Stomp       a ground pound landing shakes the ground: foes within 4 m are knocked flat
//   tilly   Tumble          safe during the first 0.35 s of every flip; flips refill the air spin
//   skye    Updraft Call    Action standing still: call a 3 s updraft column (6 s cooldown)
// Events: 'heroMove' {hero, move}; playerMove {name: 'hero_<move>'}.
import * as THREE from 'three';
import { clamp, approach } from '../../core/math.js';
import { MASK } from '../../core/constants.js';
import { CLIMB_STATES, SUIT_STATES } from './states.js';
import { freezeUnder, findLatch } from './suitdefs.js';
import { hasTag } from './suits.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const FLIPS = new Set(['backflip', 'sideflip']);
const BUSY = new Set(['hurt', 'dead', 'mounted', 'held', 'ledge', 'climb', 'swim', 'pound', 'poundLand', 'bonk']);

export const HERO_MOVES = {
  clover: { id: 'puddleSkip', name: 'Puddle Skip', text: 'Land on water at a run to skip off it (3 skips)' },
  nova: { id: 'thrusterHover', name: 'Thruster Hover', text: 'Hold {jump} while falling to hover for a moment' },
  tamsin: { id: 'brightshield', name: 'Brightshield', text: 'Blocks a hit from the front every 6 s; hold {tiptoe} to keep the shield up' },
  marlo: { id: 'cannonball', name: 'Cannonball', text: 'Ground pound into water, then breach far higher' },
  dusty: { id: 'prospect', name: 'Prospect', text: 'Ground pound soft ground to dig up coins and buried things' },
  wisp: { id: 'blinkStep', name: 'Blink Step', text: '{action} in the air: blink forward 3.5 m' },
  kipa: { id: 'vineWhip', name: 'Vine Whip', text: '{action}: whip to a hook or ceiling ahead, or whip foes' },
  zip: { id: 'wallRun', name: 'Wall Run', text: 'Jump along a wall at full speed to run across it' },
  rally: { id: 'rebound', name: 'Rebound', text: 'Stomps in a row bounce higher and higher' },
  muffin: { id: 'doughRoll', name: 'Dough Roll', text: 'Longer rolls that flatten small foes' },
  pinna: { id: 'frostSkate', name: 'Frost Skate', text: 'Run over water: it freezes under your feet' },
  origa: { id: 'paperGlide', name: 'Paper Glide', text: 'Hold {jump} while falling to glide' },
  sefi: { id: 'sunRead', name: 'Sun Read', text: 'Hold {tiptoe} standing still to reveal hidden things' },
  bruno: { id: 'bigStomp', name: 'Big Stomp', text: 'Ground pound landings knock nearby foes flat' },
  tilly: { id: 'tumble', name: 'Tumble', text: 'Flips are safe from hits for a moment and refill the air spin' },
  skye: { id: 'updraft', name: 'Updraft Call', text: '{action} standing still: call an updraft to ride up' },
};

const held = (b) => !!b?.held;
const guard = (input) => held(input?.special) || held(input?.tiptoe); // Tamsin: hold Tiptoe (or Special) to keep the shield raised
const air = (p) => !p.grounded || p._isAir(p.state);

export const HeroMovesMixin = {
  _heroDid(move) { this._emit('heroMove', { hero: this.heroMove, move }); this._move_('hero_' + move); },
  _heroTune(t) {
    switch (this.heroMove) {
      case 'origa': t.glide = true; t.glideFall = Math.min(t.glideFall, 2.2); t.glideSpeed = Math.max(t.glideSpeed, 8.5); break;
      case 'muffin': t.rollTime *= 1.6; t.rollFloor *= 1.05; t.rollRelease = t.rollTime; break;
      case 'tilly': t.sideflipControl = Math.max(t.sideflipControl, 1); t.backflipControl = Math.max(t.backflipControl, 0.8); break;
      default: break;
    }
  },
  // per substep after the suit. Returns true when the move took the whole substep.
  _heroStep(dt, input, t) {
    const h = this._hm || (this._hm = {}), id = this.heroMove, st = this.state;
    if (h.cd > 0) h.cd -= dt;
    if (!air(this) && !BUSY.has(st)) { h.hover = 0.9; h.blink = 1; h.skips = 0; h.wrUsed = false; }
    switch (id) {
      case 'clover': return this._hmClover(dt, input, t, h);
      case 'nova': {
        if (st === 'jump' || st === 'jump2' || st === 'jump3' || st === 'fall' || st === 'airjump' || st === 'walljump' || st === 'sideflip' || st === 'backflip' || st === 'bounce') {
          if (held(input.jump) && this.vel.y < 0 && h.hover > 0 && this.controlLock <= 0) {
            if (!h.hovering) { h.hovering = true; this._heroDid('thrusterHover'); this._audio('whoosh', { pitch: 1.6, volume: 0.4 }); }
            h.hover -= dt; this.vel.y = approach(this.vel.y, 0.6, 60 * dt); this._hovFx(dt, 0xff8a1f);
          } else h.hovering = false;
        } else h.hovering = false;
        return false;
      }
      case 'marlo': {
        if (st === 'swim' && this._plunge && this.stateTime < 0.02 && !(h.cannon > 0)) { h.cannon = 4; h.boosted = false; this.vel.y -= 4; this._burst('splash', this.pos, { count: 30, speed: 8 }); this._audio('splash', { pitch: 0.6, volume: 1 }); this._shake(0.2, 150); }
        if (h.cannon > 0) {
          h.cannon -= dt;
          if (st !== 'swim' && this.prevState === 'swim' && this.vel.y > 0 && this.stateTime < 0.03 && !h.boosted) {
            h.boosted = true; this.vel.y *= 1.75; h.cannon = 0; this._heroDid('cannonball');
            this._burst('splash', this.pos, { count: 24, speed: 6 }); this._shake(0.25, 200); this._audio('splash', { pitch: 0.8 });
          }
        }
        return false;
      }
      case 'zip': return this._hmZip(dt, input, t, h);
      case 'pinna': if (st !== 'swim' && this.hSpeed > 5.5 && this.vel.y <= 0.5 && this.waterSurface != null) { if (freezeUnder(this) && !h.skated) { h.skated = true; this._heroDid('frostSkate'); } } else if (this.hSpeed < 2) h.skated = false; return false;
      case 'sefi': return this._hmSefi(dt, input, t, h);
      case 'muffin': if (st === 'roll' && this.hSpeed > 6) { h.rollHit ||= new Set(); if (this.stateTime < dt * 1.5) h.rollHit.clear(); if (this.suitHitAround(1.1 * this.scale, 'roll', { skip: h.rollHit, dy: 1.2, up: 0.2 })) this._heroDid('doughRoll'); } return false;
      case 'tilly': if (FLIPS.has(st) && this.stateTime < dt * 1.5) { this.airSpinUsed = false; this._burst('sparkle', this.pos, { count: 6, color: 0xffd23a }); } return false;
      case 'tamsin': if (guard(input) && !air(this)) this._burst('sparkle', _a.set(this.pos.x + this.forward.x * 0.6, this.pos.y + 0.9, this.pos.z + this.forward.z * 0.6), { count: 1, color: 0xffc61a, speed: 0.2 }); return false;
      default: return false;
    }
  },
  _hovFx(dt, color) {
    const h = this._hm; if ((h.fxT = (h.fxT || 0) - dt) > 0) return; h.fxT = 0.05;
    this._burst('sparkle', _a.set(this.pos.x - this.forward.x * 0.3, this.pos.y + 0.5, this.pos.z - this.forward.z * 0.3), { count: 2, color, speed: 2, size: 0.25 });
  },
  _heroAction(input, t) {
    const st = this.state, h = this._hm || (this._hm = {});
    if (CLIMB_STATES.has(st) || SUIT_STATES.has(st)) return false;
    switch (this.heroMove) {
      case 'wisp': {
        if (!air(this) || h.blink <= 0 || st === 'pound' || st === 'hurt') return false;
        const f = this.forward, D = 3.5 * this.scale, c = _a.set(this.pos.x, this.pos.y + 0.6 * this.scale, this.pos.z);
        let d = D; try { const hit = this.ctx.world?.raycast?.(c, _b.set(f.x, 0, f.z), D + this.radius, MASK.SOLID, { skipOneWay: true, filter: (cc) => !cc.owner?.isActor }); if (hit) d = Math.max(0, hit.distance - this.radius - 0.05); } catch (e) {}
        const W = this.ctx.world;
        for (; d > 0.3; d -= 0.4) { let ok = true; try { ok = W?.canStand ? W.canStand(_b.set(this.pos.x + f.x * d, this.pos.y + 0.05, this.pos.z + f.z * d), this.radius, this.height) : true; } catch (e) {} if (ok) break; }
        if (d <= 0.3) return false;
        this._burst('poof', c, { count: 10, color: 0xb98cff });
        this.pos.x += f.x * d; this.pos.z += f.z * d; this._apiMoved = true;
        this.vel.y = Math.max(this.vel.y, 2); this.vel.x = f.x * Math.max(this.hSpeed, 7); this.vel.z = f.z * Math.max(this.hSpeed, 7);
        this.iframes = Math.max(this.iframes, 0.15); h.blink = 0; this.diveUsed = true;
        this.setState('fall'); this._burst('sparkle', _a.set(this.pos.x, this.pos.y + 0.6, this.pos.z), { count: 12, color: 0xff8c1a }); this._audio('teleport', { pitch: 1.3, volume: 0.6 });
        this._heroDid('blinkStep'); return true;
      }
      case 'kipa': {
        if (h.cd > 0) return false;
        if (air(this)) {
          const pt = findLatch(this); if (!pt) return false;
          const c = _a.set(this.pos.x, this.pos.y + 0.8, this.pos.z), dx = pt.x - c.x, dy = pt.y - c.y, dz = pt.z - c.z, L = Math.hypot(dx, dy, dz) || 1;
          this.model?.lash?.(pt, 0x5ec85a, 0.3);
          const sp = clamp(L * 2.4, 10, 18); this.vel.set(dx / L * sp, Math.max(dy / L * sp, 0) + 5, dz / L * sp); this.yaw = Math.atan2(dx, dz);
          this.jumpCutDone = true; this.controlLock = 0.12; this.diveUsed = false; this.airSpinUsed = false; this.setState('jump3'); h.cd = 0.5;
          this._audio('whoosh', { pitch: 1.2 }); this._heroDid('vineWhip'); return true;
        }
        if (this.hSpeed > 4 || held(input.crouch)) return false; // running: dive / roll as usual
        const e = this.suitPick(4, 0.6, (e) => e.isActor && !e.isBoss && typeof e.onHit === 'function');
        if (!e) return false;
        this.model?.lash?.(_b.set(e.pos.x, e.pos.y + 0.6, e.pos.z).clone(), 0x5ec85a, 0.22);
        try { e.onHit({ kind: 'spin', damage: 1, from: this, dir: _b.set(e.pos.x - this.pos.x, 0.4, e.pos.z - this.pos.z).normalize().clone(), pos: this.pos.clone(), source: { hero: 'kipa' } }, this.ctx); } catch (err) {}
        h.cd = 0.45; this._audio('whoosh', { pitch: 1.5 }); this._heroDid('vineWhip'); return true;
      }
      case 'skye': {
        if (air(this) || this.hSpeed > 1.5 || held(input.crouch) || h.cd > 0 || st === 'swim') return false;
        this._hmUpdraft(); h.cd = 6; this._heroDid('updraft'); return true;
      }
      default: return false;
    }
  },
  _heroHurt(n, opts = {}) {
    const h = this._hm || (this._hm = {});
    if (this.heroMove === 'tilly' && FLIPS.has(this.state) && this.stateTime < 0.35) { this._burst('sparkle', this.pos, { count: 6, color: 0xff4d9a }); return true; }
    if (this.heroMove === 'tamsin' && opts.from && !opts.fall && opts.reason !== 'lava' && opts.reason !== 'pit') {
      const up = guard(this._lastInput) && !air(this);
      if (!up && (h.shieldT || 0) > this.time) return false;
      const f = this.forward, fr = opts.from.isVector3 ? opts.from : (opts.from.pos || null); if (!fr) return false;
      const dx = fr.x - this.pos.x, dz = fr.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
      if ((dx * f.x + dz * f.z) / d < 0.35) return false;
      h.shieldT = this.time + 6; this.iframes = Math.max(this.iframes, 0.5);
      this.vel.x = -dx / d * 4; this.vel.z = -dz / d * 4;
      this._burst('sparkle', _a.set(this.pos.x + f.x * 0.6, this.pos.y + 0.9, this.pos.z + f.z * 0.6), { count: 16, color: 0xffc61a, speed: 3 });
      this._audio('clang', { pitch: 1.2 }); this._shake(0.15, 120); this.model?.squash?.(0.9);
      this._emit('playerBlock', { from: opts.from, hero: 'tamsin' }); this._heroDid('brightshield');
      return true;
    }
    return false;
  },
  _heroJump(kind, t) {
    if (this.heroMove === 'tilly' && FLIPS.has(kind === 'backflip' ? 'backflip' : kind)) this._heroDid('tumble');
  },
  _heroBounce() {
    if (this.heroMove !== 'rally') return;
    const n = Math.min(3, Math.max(0, (this._stompN || 1) - 1));
    if (n > 0) { this.vel.y *= 1 + 0.15 * n; this._burst('ring', this.pos, { count: 1, size: 0.6 + n * 0.3, color: 0xffc61a }); this._audio('jump2', { pitch: 1 + n * 0.12, volume: 0.5 }); this._heroDid('rebound'); }
  },
  _heroLand(preVy, t, s) {
    const id = this.heroMove;
    if (s !== 'pound') return false;
    if (id === 'bruno') {
      const n = this.suitHitAround(4 * this.scale, 'pound', { big: true, dy: 1.6, up: 0.8, damage: 1, status: { id: 'stun', t: 1.5 } });
      this._burst('ring', _a.set(this.pos.x, this.pos.y + 0.1, this.pos.z), { count: 1, size: 4, color: 0x7a4bd8 }); this._shake(0.5, 260); this._audio('thud', { pitch: 0.6, volume: 1 });
      this._heroDid('bigStomp'); void n;
    } else if (id === 'dusty') this._hmDig();
    return false; // the usual pound landing still runs
  },
  _hmDig() {
    const h = this._hm, gc = this.body.groundCollider;
    const soft = hasTag(gc, 'soft') || hasTag(gc, 'soil') || /sand|dirt|soil|grass|ground|terrain|island|hill/.test(gc?.owner?.part?.type || '');
    let found = 0;
    try {
      for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, 2.5, (e) => e && (e.buried || typeof e.onDig === 'function')) || []) { try { e.onDig?.(this); if (e.buried) e.buried = false; found++; } catch (err) {} }
    } catch (e) {}
    if (soft) {
      const key = Math.round(this.pos.x / 4) + ',' + Math.round(this.pos.z / 4); const dug = h.dug || (h.dug = new Set());
      if (!dug.has(key)) {
        dug.add(key);
        try { const c = this.ctx.spawn?.('coin', { pos: [this.pos.x + this.forward.x * 0.8, this.pos.y + 0.6, this.pos.z + this.forward.z * 0.8] }); c?.vel?.set?.(0, 6, 0); found++; } catch (e) {}
      }
    }
    this._dust(14, 4); this._burst('sparkle', _a.set(this.pos.x, this.pos.y + 0.3, this.pos.z), { count: found ? 14 : 4, color: 0xd9a53a });
    if (found) { this._audio('coin', { pitch: 0.8 }); this._heroDid('prospect'); }
  },
  _hmClover(dt, input, t, h) {
    if (this.state !== 'swim' || this.stateTime > 0.03 || this.water?.mode !== 'pool' || (h.skips || 0) >= 3) return false;
    if (this.hSpeed < 5.5 || this.prevState === 'pound' || this.prevState === 'dive' && this.hSpeed < 7) return false;
    if (this.water.depth > 2.6) { /* still skips on deep water */ }
    h.skips = (h.skips || 0) + 1;
    const k = Math.pow(0.85, h.skips - 1), sy = this.waterSurface ?? this.pos.y;
    this.pos.y = sy + 0.05; this._apiMoved = true;
    const sp = Math.max(this.hSpeed, 7); const a = Math.atan2(this.vel.x, this.vel.z);
    this.vel.set(Math.sin(a) * sp, 11 * k, Math.cos(a) * sp);
    this.grounded = false; this.body.grounded = false; this.jumpCutDone = true; this.coyoteT = 1; this.airSpinUsed = false;
    this.setState('jump2');
    this._burst('splash', this.pos, { count: 14, speed: 4 }); this._burst('ring', this.pos, { count: 1, size: 1.2, color: 0xbfeaff }); this._audio('splash', { pitch: 1.3 + h.skips * 0.1, volume: 0.7 });
    this._heroDid('puddleSkip');
    return false;
  },
  _hmZip(dt, input, t, h) {
    const st = this.state, w = this._wish(input), n = this.wallN;
    if (st !== 'wallrun') {
      h.wrT = 0;
      if (!air(this) || this.stateTime < 0.06 || st === 'pound' || st === 'dive' || st === 'hurt' || st === 'swim' || this.wallT > 0.03 || h.wrUsed) return false;
      const tx = -n.z, tz = n.x, along = this.vel.x * tx + this.vel.z * tz;
      if (Math.abs(along) < 6 || Math.abs(n.y || 0) > 0.3) return false;
      h.wrDir = Math.sign(along); h.wrSp = Math.max(Math.abs(along), 8); h.wrUsed = true;
      h.wrVy = clamp(this.vel.y, 2.5, 6); this.setState('wallrun'); this._heroDid('wallRun'); this._audio('jump2', { pitch: 1.4, volume: 0.4 });
    }
    if (!h.wrUsed) return false;
    h.wrT += dt;
    const tx = -n.z * h.wrDir, tz = n.x * h.wrDir;
    this.vel.x = tx * h.wrSp - n.x * 1.5; this.vel.z = tz * h.wrSp - n.z * 1.5;
    this.vel.y = h.wrVy - h.wrT * 10; this.yaw = Math.atan2(tx, tz); // a shallow arc along the wall
    this._dustTick(dt, 0.06, 1, _b.copy(this.pos).addScaledVector(n, -this.radius).setY(this.pos.y + 0.2));
    if (this.bufferT > 0) { this._wallJump(t); this.vel.x += tx * 4; this.vel.z += tz * 4; h.wrUsed = false; return false; }
    this._move(dt, input, t);
    if (this.state !== 'wallrun') { return true; } // landed
    if (h.wrT > 0.9 || this.wallT > 0.06 || input.crouch?.pressed) { this.setState('fall'); this.vel.x += n.x * 1.5; this.vel.z += n.z * 1.5; }
    return true;
  },
  _hmSefi(dt, input, t, h) {
    if (h.rev?.length) {
      for (let i = h.rev.length - 1; i >= 0; i--) { const r = h.rev[i]; r.t -= dt; if (r.t <= 0) { try { this.ctx.worldRef?.setEntityActive?.(r.e, false, { fx: true }); } catch (e) {} h.rev.splice(i, 1); } }
    }
    if (h.sunCd > 0) { h.sunCd -= dt; return false; }
    const still = held(input.tiptoe || input.special) && !air(this) && this.hSpeed < 0.5 && !BUSY.has(this.state);
    h.sun = still ? (h.sun || 0) + dt : 0;
    if (still && (h.fxT2 = (h.fxT2 || 0) - dt) <= 0) { h.fxT2 = 0.1; this._burst('sparkle', _a.set(this.pos.x, this.pos.y + 2.1, this.pos.z), { count: 2, color: 0xffd23f, speed: 0.4 }); }
    if (h.sun < 0.6) return false;
    h.sun = 0; h.sunCd = 5;
    const R = 10; let n = 0;
    try {
      for (const e of this.ctx.entities || []) {
        if (!e?.pos || e.pos.distanceTo(this.pos) > R) continue;
        if (e.inactive && e.part?.props?.$hidden && e.sunReveal !== false) { try { this.ctx.worldRef?.setEntityActive?.(e, true, { fx: true }); (h.rev ||= []).push({ e, t: 5 }); n++; } catch (err) {} }
        else if (typeof e.onSunRead === 'function') { try { e.onSunRead(this); n++; } catch (err) {} }
        else if (e.secret || e.part?.props?.secret) { this._burst('sparkle', _a.set(e.pos.x, e.pos.y + 0.6, e.pos.z), { count: 10, color: 0xffd23f }); n++; }
      }
    } catch (e) {}
    this._burst('ring', _a.set(this.pos.x, this.pos.y + 0.1, this.pos.z), { count: 1, size: R, color: 0xffd23f }); this._audio('chime', { pitch: 1.1 });
    this._emit('heroReveal', { hero: 'sefi', count: n }); this._heroDid('sunRead');
    return false;
  },
  _hmUpdraft() {
    const self = this, f = this.forward, x = this.pos.x + f.x * 0.2, y = this.pos.y, z = this.pos.z + f.z * 0.2, H = 9;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    const rings = [];
    for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.1 - i * 0.08, 0.05, 6, 24), mat); r.rotation.x = Math.PI / 2; r.position.y = i * 1.8; g.add(r); rings.push(r); }
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, H, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
    col.position.y = H / 2; g.add(col);
    this.suitProp({
      type: 'hero_updraft', pos: _a.set(x, y, z), life: 3, mesh: g, colliders: [],
      onTick(q, dt) {
        for (const r of rings) { r.position.y = (r.position.y + dt * 5) % H; r.scale.setScalar(1 + r.position.y / H * 0.4); }
        const p = self; if (p.dead || p.mounted || CLIMB_STATES.has(p.state)) return;
        const d = _a.subVectors(p.pos, q.pos), dy = d.dot(q.up);
        if (d.lengthSq() - dy * dy > 1.3 * 1.3 || dy < -0.3 || dy > H) return;
        if (p.grounded && !p._isAir(p.state)) { p.grounded = false; p.body.grounded = false; p.coyoteT = 1; p.setState('fall'); }
        if (p.state === 'pound') return;
        // This hook runs before air gravity. Counter its component along
        // the column, so a strong field cannot pin Skye to the launch pad.
        const up = _b.set(0, 1, 0);
        if (p.gravityFrame) up.applyQuaternion(p.gravityFrame.q);
        const speed = p.vel.dot(q.up), target = dy > H - 2 ? Math.min(4, 4 * (H - dy)) : 11;
        const thrust = approach(speed, target, (speed > target ? 40 : speed < 0 ? 28 : 14) * dt) - speed;
        const opposed = Math.max(0, up.dot(q.up));
        // Choose the weaker rising compensation only when that impulse
        // itself clears zero. Otherwise a descent can stall near the apex.
        const rising = p.vel.dot(up) + thrust * opposed + p._t.gravityUp * dt * opposed ** 2 > 0;
        p.vel.addScaledVector(q.up, thrust + opposed * (rising ? p._t.gravityUp : p._t.gravityDown) * dt);
        p.airSpinUsed = false;
      },
    });
    this._audio('whoosh', { pitch: 0.8, volume: 0.8 }); this._burst('dust', this.pos, { count: 10, speed: 3 });
  },
};
