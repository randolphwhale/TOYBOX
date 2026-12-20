// W3-10 Power suits engine (docs/design/mech_combat.md B8). Installed on PlayerController.prototype as SuitMixin.
//
// A suit is a powerup record (registerPowerup, id 'suit_<id>', `suit: true`) so every existing path works unchanged: pickups and
// rules call player.givePowerup('suit_<id>'), rule items 'power:suit_<id>' give / take it, the 'powerup' event drives the rules
// trigger powerChanged and the HUD. On top of that the engine adds:
//   - one suit at a time: a new suit swaps the old one out; the old one pops out as a pickup for 6 s (level.ext.suits.popOut),
//     or goes to the reserve slot (level.ext.suits.reserveSlot; Swap gear with empty hands swaps them back)
//   - persistence rules: lost on a hit (hitsToLose 1-3, or 0 = never: hits then cost hearts), optional duration (s), kept
//     through a checkpoint respawn (keepOnCheckpoint)  — level.ext.suits {hitsToLose, duration, keepOnCheckpoint, reserveSlot,
//     popOut, soilAnywhere, freeToggle}; a pickup part may override hits / duration per suit
//   - the Action press (after Interact) belongs to the suit (def.action), plus hold / release (def.hold) and per-substep logic
//     (def.step), landing / jump / hurt hooks (def.land, def.jump, def.hurt -> 'immune' | 'kept' | undefined)
//   - suit-owned states (player/states.js SUIT_STATES) stepped here; shared movement states live in SHARED below:
//       wallcrawl (cling to and crawl over a wall), ceilwalk (walk under a ceiling), ofall (inverted gravity flight),
//       swing (pendulum on a latch point), spark (ride a wire), burrow (move under soft ground)
//   - temporary world props (cloud puffs, ice discs, vine pillars...) with colliders: this.suitProp(spec) (removed on restart)
//   - surface tags: hasTag(collider, tag) for 'soft' 'soil' 'metal' 'wire' 'plant' 'glass' 'shade' 'cling' 'ice' 'hook' 'thinGap'
//     (collider flags[tag], flags.tags [..], owner.suitTags [..], or a part-type word match as a fallback)
// Events: 'suitGained' {id, label}, 'suitLost' {id, reason}, 'suitAction' {id, kind}; playerMove {name: 'suit_<id>'} on action.
// Public: player.suit ({id, def, hits, t, gauge, data} | null), giveSuit(id), takeSuit(reason), suitReserve, hasSuit(id).
import { dressMode } from './suitModes.js';
import * as THREE from 'three';
import { POWERUPS, registerPowerup } from '../powerups.js';
import { MASK } from '../../core/constants.js';
import { clamp, approach } from '../../core/math.js';
import { SUIT_STATES } from './states.js';

export const SUITS = {};
export const SUIT_IDS = [];
export const suitPid = (id) => 'suit_' + id;
export const isSuitPid = (pid) => typeof pid === 'string' && pid.startsWith('suit_') && !!POWERUPS[pid]?.suit;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _dn = new THREE.Vector3(0, -1, 0);

// ---------------------------------------------------------------- definitions
// def = { id, label, color, accent, tags[], verb (one line), action (text), limit (text), course (text),
//         tune(t, p), gain(p), lose(p, reason), step(p, dt, input, w, t) -> true when it took the substep,
//         action(p, input, t) -> true when it used the press, hold(p, dt, input, t), land(p, impact, prev, t) -> true keeps state,
//         jump(p, kind, t), hurt(p, opts) -> 'immune' | 'kept' | undefined, states: { name(p, dt, input, w, t) },
//         gauge(p) -> 0..1 | null, noMoves: [move names], noSwim, aspects }
export function defineSuit(def) {
  if (!def?.id) return null;
  const d = { tags: [], noMoves: [], states: {}, ...def };
  dressMode(d,hasTag);
  SUITS[d.id] = d; if (!SUIT_IDS.includes(d.id)) SUIT_IDS.push(d.id);
  registerPowerup({
    id: suitPid(d.id), suit: true, label: d.label, color: d.color, duration: 0, description: d.verb,
    tuning() {}, // the controller calls def.tune(t, player) itself (needs the player)
    onGain(p) { p._suitGain?.(d.id); },
    onLose(p) { p._suitLose?.(d.id); },
  });
  return d;
}

// ---------------------------------------------------------------- surface tags
const TAG_RX = {
  soft: /(^|_)(sand|dirt|soil|snow|mud|dune|loam|hay|compost|ash)(_|$|s)/,
  soil: /(^|_)(soil|dirt|garden|mud|loam|compost|planter|farm|flowerbed)(_|$|s)/,
  metal: /(^|_)(metal|steel|iron|girder|pipe|brass|copper|cog|gear|tin|vent|grate|anvil|magnet|riveted|plate)(_|$|s)/,
  wire: /(^|_)(wire|cable|powerline|zipline|grind_?rail)(_|$|s)/,
  plant: /(^|_)(vine|hedge|bramble|bush|ivy|tree|plant|leaf|thorn|cactus|beanstalk|trellis|moss)(_|$|s)/,
  glass: /(^|_)(glass|crystal|window|pane)(_|$|s)/,
  ice: /(^|_)(ice|frost|frozen|glacier)(_|$|s)/,
  shade: /(^|_)shade(_|$)/,
};
export function hasTag(c, tag) {
  if (!c) return false;
  const f = c.flags || c.desc?.flags || {};
  if (f[tag]) return true;
  if (Array.isArray(f.tags) && f.tags.includes(tag)) return true;
  const o = c.owner;
  if (o && Array.isArray(o.suitTags) && o.suitTags.includes(tag)) return true;
  if (tag === 'ice' && f.ice) return true;
  const rx = TAG_RX[tag], ty = o?.part?.type || '';
  if (rx && ty && rx.test(ty)) return true;
  const pr = o?.part?.props;
  for (const k of ['material', 'surface', 'style', 'soil', 'pattern']) { const v = pr?.[k]; if (typeof v === 'string' && (v === tag || STYLE_TAGS[v]?.includes(tag))) return true; }
  return false;
}
// terrain / climbable `style` values -> tags (meshkit soils, climb.js looks)
const STYLE_TAGS = { sand: ['soft'], snow: ['soft'], dirt: ['soft', 'soil'], mud: ['soft', 'soil'], jungle: ['soil'], grass: [], metal: ['metal'], ice: ['ice'], crystal: ['glass'], vine: ['plant'], bamboo: ['plant'] };
export const isWet = (p) => !!(p.water || p.ctx?.weather?.wet || p.state === 'swim');

// level / game settings (level.ext.suits)
export function suitSettings(ctx) {
  const s = ctx?.level?.ext?.suits || ctx?.level?.settings?.suits || {};
  const n = (v, a, b, d) => (Number.isFinite(+v) ? clamp(+v, a, b) : d);
  return {
    hitsToLose: n(s.hitsToLose, 0, 3, 1), duration: n(s.duration, 0, 600, 0), keepOnCheckpoint: !!s.keepOnCheckpoint,
    reserveSlot: !!s.reserveSlot, popOut: s.popOut !== false, soilAnywhere: !!s.soilAnywhere, freeToggle: !!s.freeToggle,
  };
}

// Suit queries run in player coordinates. Mechanisms and stationary
// pickups remain in the scene while combat actors can be local already.
export function suitPoint(p,e,height,out) {
  const g = p.ctx.worldRef?.gravity;
  if (e._pickupPose) {
    out.copy(e.pos).addScaledVector(e._pickupPose.up, height * (e.scale?.y || 1));
    if (g?.inFrame) out.applyQuaternion(g.inFrame.inv);
    return out;
  }
  return g ? g.aimPoint(e,height,out) : out.copy(e.pos).addScaledVector(_up,height);
}
export function lash(p,point,color,seconds) {
  const frame = p.ctx.worldRef?.gravity?.inFrame;
  p.model?.lash?.(frame ? point.clone().applyQuaternion(frame.q) : point, color, seconds);
}

// ---------------------------------------------------------------- shared states
const SHARED = {
  // cling to a wall and crawl over it (Gecko / Lodestone / Thornvine / Kipa / Umbra). data.crawl = {speed, ok(col) -> bool, drain}
  wallcrawl(p, dt, input, w, t) {
    const S = p.suit, C = S?.data.crawl; if (!C) { p.setState('fall'); return; }
    const n = S.data.wn, r = p.radius, h = p.height, world = p.ctx.world;
    if (C.drain) { S.gauge = Math.max(0, S.gauge - dt / C.drain); if (S.gauge <= 0) { p._suitLeaveWall('tired'); return; } }
    // input: toward the wall = up, away = down, sideways along the wall
    const sx = -n.z, sz = n.x; // wall tangent (right when facing the wall)
    let up = 0, side = 0;
    if (w.mag > 0.1) { up = -(w.x * n.x + w.z * n.z) * w.mag; side = (w.x * sx + w.z * sz) * w.mag; }
    if (input.move && Math.abs(input.move.z) > 0.2 && Math.abs(up) < 0.25) up = input.move.z; // camera looking along the wall
    const sp = C.speed || 4.5;
    p.vel.set(sx * side * sp, up * sp, sz * side * sp);
    // blocked sideways?
    if (Math.abs(side) > 0.05) {
      const dir = _a.set(sx * Math.sign(side), 0, sz * Math.sign(side));
      const hit = ray(world, _b.set(p.pos.x, p.pos.y + h * 0.5, p.pos.z), dir, r + Math.abs(side * sp * dt) + 0.05);
      if (hit) { p.vel.x = 0; p.vel.z = 0; }
    }
    // ceiling above while climbing
    if (up > 0) {
      const hit = ray(world, _b.set(p.pos.x, p.pos.y + h - 0.05, p.pos.z), _up, up * sp * dt + 0.12);
      if (hit) {
        if (S.def.ceilingOk?.(p, hit.collider)) { p.pos.y = hit.point.y - h - 0.01; S.data.ceil = hit.collider; p.setState('ceilwalk'); p._audio('kick', { pitch: 1.6, volume: 0.3 }); return; }
        p.vel.y = 0;
      }
    }
    p.pos.addScaledVector(p.vel, dt); p._apiMoved = true;
    // re-stick to the wall (follows curves and corners); off the top edge = mantle, off a side = fall
    const hit = ray(world, _b.set(p.pos.x, p.pos.y + h * 0.5, p.pos.z), _a.set(-n.x, 0, -n.z), r + 0.7);
    if (!hit || Math.abs(hit.normal.y) > 0.6 || !C.ok(hit.collider)) {
      // top edge: stand on it
      if (up > 0.1) {
        const fx = p.pos.x - n.x * (r + 0.35), fz = p.pos.z - n.z * (r + 0.35);
        let g = null; try { g = world.groundAt(fx, fz, p.pos.y + h + 0.6, h + 0.6); } catch (e) { g = null; }
        if (g && g.y > p.pos.y - 0.3 && (g.normal?.y ?? 1) > 0.7 && canStand(world, fx, g.y, fz, r, h)) {
          p.pos.set(fx, g.y + 0.01, fz); p.vel.set(-n.x * 3, 0, -n.z * 3); p.setState('fall'); p.grounded = false;
          p._audio('jump', { pitch: 1.3, volume: 0.4 }); p.model?.squash?.(1.15); return;
        }
      }
      p._suitLeaveWall('edge'); return;
    }
    const hl = Math.hypot(hit.normal.x, hit.normal.z) || 1;
    n.set(hit.normal.x / hl, 0, hit.normal.z / hl); S.data.wallCol = hit.collider;
    p.pos.x = hit.point.x + n.x * (r + 0.02); p.pos.z = hit.point.z + n.z * (r + 0.02);
    p.wallN.copy(n); p.wallT = 0; p.yaw = Math.atan2(-n.x, -n.z);
    // reached the floor
    if (up < -0.1) {
      let g = null; try { g = world.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.3, 0.35); } catch (e) { g = null; }
      if (g && g.y >= p.pos.y - 0.05) { p.pos.y = g.y; p.grounded = true; p.vel.set(0, 0, 0); p.setState('idle'); return; }
    }
    p.climbPhase = (p.climbPhase || 0) + Math.hypot(up, side) * sp * dt;
    if (p.bufferT > 0) { p.bufferT = 0; p._suitWallJump(n, t); return; }
    if (input.crouch?.pressed) { p._suitLeaveWall('drop'); return; }
  },
  // walk under a ceiling (Gecko cling, Lodestone metal, Orbit any). pos = feet hanging below the ceiling.
  ceilwalk(p, dt, input, w, t) {
    const S = p.suit, world = p.ctx.world, r = p.radius, h = p.height;
    const sp = S.data.ceilSpeed || 6;
    p._accelH(dt, w, sp, 40, 40, 60);
    if (w.mag > 0) p._faceToward(w.x, w.z, 12 * dt);
    // walls
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (hs > 0.01) {
      const hit = ray(world, _b.set(p.pos.x, p.pos.y + h * 0.5, p.pos.z), _a.set(p.vel.x / hs, 0, p.vel.z / hs), r + hs * dt + 0.04);
      if (hit && Math.abs(hit.normal.y) < 0.6) {
        if (S.def.wallOk?.(p, hit.collider)) { const hl = Math.hypot(hit.normal.x, hit.normal.z) || 1; S.data.wn.set(hit.normal.x / hl, 0, hit.normal.z / hl); p.setState('wallcrawl'); return; }
        p.vel.x = 0; p.vel.z = 0;
      }
    }
    p.vel.y = 0;
    const nx = p.pos.x + p.vel.x * dt, nz = p.pos.z + p.vel.z * dt;
    const c = ray(world, _b.set(nx, p.pos.y + h * 0.5, nz), _up, h * 0.5 + 0.45);
    const ok = c && c.normal.y < -0.5 && (S.def.ceilingOk?.(p, c.collider) ?? true);
    if (!ok) { // walked off the ceiling's edge
      if (S.def.ceilEdge?.(p, t)) return;
      p.vel.y = -1; p.setState('fall'); p._audio('whoosh', { pitch: 1.4, volume: 0.3 }); return;
    }
    p.pos.set(nx, c.point.y - h - 0.01, nz); p._apiMoved = true; S.data.ceil = c.collider;
    p.grounded = false; p.coyoteT = 1;
    if (c.collider.vel) p.pos.addScaledVector(c.collider.vel, dt);
    p.climbPhase = (p.climbPhase || 0) + hs * dt;
    if (p.bufferT > 0) { p.bufferT = 0; if (!S.def.ceilJump?.(p, t)) { p.vel.y = -4; p.setState('fall'); p._suitStompArm = true; } return; }
    if (input.crouch?.pressed && !S.def.ceilJump) { p.vel.y = -2; p.setState('fall'); p._suitStompArm = true; }
  },
  // inverted-gravity flight (Orbit): falls up, lands on ceilings; back to normal after data.ofallMax metres
  ofall(p, dt, input, w, t) {
    const S = p.suit, world = p.ctx.world, r = p.radius, h = p.height;
    p.vel.y = Math.min(p.vel.y + t.gravityDown * dt, t.terminal);
    p._accelH(dt, w, t.runSpeed, t.airAccel, t.airDecel, t.airAccel);
    if (w.mag > 0) p._faceToward(w.x, w.z, 8 * dt);
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (hs > 0.01) { const hit = ray(world, _b.set(p.pos.x, p.pos.y + h * 0.5, p.pos.z), _a.set(p.vel.x / hs, 0, p.vel.z / hs), r + hs * dt + 0.04); if (hit && Math.abs(hit.normal.y) < 0.6) { p.vel.x = 0; p.vel.z = 0; } }
    if (p.vel.y > 0) {
      const c = ray(world, _b.set(p.pos.x, p.pos.y + h - 0.1, p.pos.z), _up, p.vel.y * dt + 0.12);
      if (c && c.normal.y < -0.5) { p.pos.y = c.point.y - h - 0.01; p.vel.y = 0; p.setState('ceilwalk'); p._suitLandFx(c.point); return; }
    } else {
      const g = ray(world, _b.set(p.pos.x, p.pos.y + 0.1, p.pos.z), _dn, -p.vel.y * dt + 0.12);
      if (g && g.normal.y > 0.5) { p.pos.y = g.point.y; p.vel.y = 0; p.setState('fall'); return; }
    }
    p.pos.addScaledVector(p.vel, dt); p._apiMoved = true; p.grounded = false; p.coyoteT = 1;
    if (p.pos.y - (S.data.flipY ?? p.pos.y) > (S.data.ofallMax || 12)) { p.setState('fall'); p.vel.y = Math.min(p.vel.y, 2); p._audio('whoosh', { pitch: 0.8 }); S.data.flipUsed = false; }
  },
  // pendulum on a latch point (Lasher / Kipa). data.anchor (Vector3), data.len
  swing(p, dt, input, w, t) {
    const S = p.suit, {anchor, hook} = S.data;
    if (!anchor || hook?.inactive || hook?.alive === false) {
      S.data.anchor=S.data.hook=null;
      p.setState('fall');return;
    }
    if (hook) anchor.copy(hook.hookPoint(anchor));
    const A = _d.copy(anchor), frame = p.ctx.worldRef?.gravity?.inFrame;
    if (frame) A.applyQuaternion(frame.inv);
    const cy = p.height * 0.55;
    const c = _a.set(p.pos.x, p.pos.y + cy, p.pos.z);
    p.vel.y -= t.gravityDown * 0.8 * dt;
    // pump along the held direction (tangential)
    if (w.mag > 0.1) { p.vel.x += w.x * 9 * dt * w.mag; p.vel.z += w.z * 9 * dt * w.mag; }
    // reel: action held = in, crouch held = out
    if (input.action?.held) S.data.len = Math.max(2, S.data.len - 5 * dt);
    else if (input.crouch?.held) S.data.len = Math.min(S.data.maxLen || 10, S.data.len + 5 * dt);
    const nx = c.x + p.vel.x * dt, ny = c.y + p.vel.y * dt, nz = c.z + p.vel.z * dt;
    const d = _b.set(nx - A.x, ny - A.y, nz - A.z), L = d.length();
    if (L > S.data.len) {
      d.multiplyScalar(1 / L);
      const vr = p.vel.dot(d); if (vr > 0) p.vel.addScaledVector(d, -vr);
      _c.copy(A).addScaledVector(d, S.data.len);
      p.vel.set((_c.x - c.x) / dt, (_c.y - c.y) / dt, (_c.z - c.z) / dt);
    }
    const sp = p.vel.length(); if (sp > 22) p.vel.multiplyScalar(22 / sp);
    const hs = Math.hypot(p.vel.x, p.vel.z); if (hs > 1) p.yaw = Math.atan2(p.vel.x, p.vel.z);
    S.data.swingA = Math.atan2(Math.hypot(c.x - A.x, c.z - A.z) * Math.sign((c.x - A.x) * Math.sin(p.yaw) + (c.z - A.z) * Math.cos(p.yaw)), A.y - c.y);
    if (p.bufferT > 0 || input.jump?.pressed) { p.bufferT = 0; S.data.anchor = null; p.vel.y = Math.max(p.vel.y, 0) + 6; p.jumpCutDone = true; p.diveUsed = false; p.setState('jump3'); p._audio('jump2', { pitch: 1.2 }); p._move_('suitRelease'); return; }
    p._suitMove(dt, input, t);
    if (p.grounded) { S.data.anchor = null; p.setState('idle'); }
  },
  // ride a wire as a spark (Sparkplug). data.wire = {pts, len, cum}, data.ws (metres along), data.wd (+1 / -1)
  spark(p, dt, input, w, t) {
    const S = p.suit, W = S.data.wire; if (!W || W.dead || W.ent?.alive === false || W.ent?.inactive) { p._suitLeaveWire(false); return; }
    const sp = S.data.wireSpeed || 14;
    // steer: held direction picks the way along the wire
    if (w.mag > 0.4) { const tg = wireAt(W, S.data.ws, _a, _b); const dd = w.x * _b.x + w.z * _b.z; if (Math.abs(dd) > 0.35) S.data.wd = dd > 0 ? 1 : -1; void tg; }
    S.data.ws += S.data.wd * sp * dt;
    if (S.data.ws < 0 || S.data.ws > W.len) { S.data.ws = clamp(S.data.ws, 0, W.len); p._suitLeaveWire(true); return; }
    wireAt(W, S.data.ws, _a, _b, _c);
    p.pos.set(_a.x, _a.y - p.height * 0.45, _a.z); p._apiMoved = true;
    p.vel.copy(_b).multiplyScalar(sp * S.data.wd).add(_c);
    if (Math.hypot(_b.x, _b.z) > 0.1) p.yaw = Math.atan2(_b.x * S.data.wd, _b.z * S.data.wd);
    p.grounded = false; p.coyoteT = 1; p.airSpinUsed = false; p.diveUsed = false;
    S.def.wireTick?.(p, dt);
    if (p.bufferT > 0) { p.bufferT = 0; p._suitLeaveWire(true, 9); return; }
  },
  // under soft ground (Drillmole). pos = surface point (model shows a moving mound)
  burrow(p, dt, input, w, t) {
    const S = p.suit, world = p.ctx.world;
    S.data.air = Math.max(0, (S.data.air ?? 6) - dt);
    p._accelH(dt, w, t.runSpeed * 1.05, 45, 40, 70);
    if (w.mag > 0) p._faceToward(w.x, w.z, 14 * dt);
    const nx = p.pos.x + p.vel.x * dt, nz = p.pos.z + p.vel.z * dt;
    let g = null; try { g = world.groundAt(nx, nz, p.pos.y + 0.8, 1.6); } catch (e) { g = null; }
    if (g && hasTag(g.collider, 'soft') && Math.abs(g.y - p.pos.y) < 1.2) { p.pos.set(nx, g.y, nz); S.data.ground = g.collider; }
    else { p.vel.x = 0; p.vel.z = 0; if (S.data.bumpT == null || S.data.bumpT <= 0) { S.data.bumpT = 0.3; p._burst('dust', _a.copy(p.pos).setY(p.pos.y + 0.2), { count: 3, size: 0.4 }); } }
    if (S.data.bumpT > 0) S.data.bumpT -= dt;
    if (S.data.ground?.vel) p.pos.addScaledVector(S.data.ground.vel, dt);
    p._apiMoved = true; p.grounded = true; p.coyoteT = 0; p.vel.y = 0;
    p._dustTick(dt, 0.05, 2);
    if ((S.data.rumbleT = (S.data.rumbleT || 0) - dt) <= 0) { S.data.rumbleT = 0.22; p._audio('land', { pitch: 0.55 + p._rand() * 0.1, volume: 0.12 }); }
    S.def.burrowTick?.(p, dt, input, t);
  },
};
const ray = (world, o, dir, max) => { try { return world?.raycast?.(o, dir, max, MASK.SOLID, { skipOneWay: true }) || null; } catch (e) { return null; } };
const canStand = (world, x, y, z, r, h) => { try { return world?.canStand ? world.canStand(_d.set(x, y + 0.02, z), r * 0.9, h - 0.05) : true; } catch (e) { return true; } };
export function wireAt(W, s, outP, outT, outV) {
  const pts = W.pts, cum = W.cum; let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i], seg = Math.max(1e-6, cum[i] - cum[i - 1]), k = clamp((s - cum[i - 1]) / seg, 0, 1);
  outP.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
  outT.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
  if (outV) {
    if (W.moving) outV.lerpVectors(W.velocity[i-1], W.velocity[i], k);
    else outV.set(0,0,0);
  }
  const frame=W.ent?.ctx?.worldRef?.gravity?.inFrame;
  if (frame) {
    outP.applyQuaternion(frame.inv); outT.applyQuaternion(frame.inv);
    outV?.applyQuaternion(frame.inv);
  }
  return outP;
}
export function makeWire(pts, ent) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { pts, cum, len: cum[cum.length - 1], ent };
}
const wireQuery = new THREE.Vector3();
export function closestOnWire(W, p, out) {
  const frame=W.ent?.ctx?.worldRef?.gravity?.inFrame;
  if (frame) p=wireQuery.copy(p).applyQuaternion(frame.q);
  let best = Infinity, bs = 0;
  for (let i = 1; i < W.pts.length; i++) {
    const a = W.pts[i - 1], b = W.pts[i]; _c.subVectors(b, a); const L2 = _c.lengthSq() || 1e-6;
    const k = clamp(_d.subVectors(p, a).dot(_c) / L2, 0, 1); _d.copy(a).addScaledVector(_c, k);
    const dd = _d.distanceToSquared(p); if (dd < best) { best = dd; bs = W.cum[i - 1] + Math.sqrt(L2) * k; out?.copy(_d); }
  }
  if (frame && out) out.applyQuaternion(frame.inv);
  return { d: Math.sqrt(best), s: bs };
}

// ---------------------------------------------------------------- temporary props (clouds, ice discs, vines)
// Effects are built during a controller step and tick later in the scene.
// A recorded position with an explicit basis is already in scene space.
// The mesh and colliders keep their authored local coordinates.
class SuitProp {
  constructor(p, spec) {
    this.p = p; this.ctx = p.ctx; this.spec = spec; this.life = spec.life ?? 4; this.t = 0; this.alive = true;
    this.pos = new THREE.Vector3().copy(spec.pos || p.pos); this.yaw = spec.yaw || 0; this.scale = { x: 1, y: 1, z: 1 };
    this.suitTags = spec.tags || []; this.part = { type: spec.type || 'suit_prop', props: {} }; this.isSuitProp = true;
    const frame = p.ctx.worldRef?.gravity?.inFrame;
    if (!spec.basis && frame) this.pos.applyQuaternion(frame.q);
    this.mesh = spec.mesh || null;
    if (this.mesh) { this.mesh.position.copy(this.pos); (this.ctx.root || this.ctx.scene)?.add(this.mesh); }
    this.up = _up.clone();
    this.setBasis(spec.basis || frame?.q || new THREE.Quaternion());
    this.colliders = [];
    for (const d of spec.colliders || []) { try { const c = this.ctx.world?.addCollider?.(d, this); if (c && !this.colliders.includes(c)) this.colliders.push(c); } catch (e) { console.error('[suit prop]', e); } }
  }
  setBasis(q) {
    // A mesh yaws about its own up. Collision owners apply yaw first.
    if (this.basis?.equals(q) && this.basisYaw === this.yaw) return;
    (this.basis ||= new THREE.Quaternion()).copy(q); this.basisYaw = this.yaw;
    this.up.copy(_up).applyQuaternion(q);
    const yaw = new THREE.Quaternion().setFromAxisAngle(_up, this.yaw);
    this.mesh?.quaternion.copy(q).multiply(yaw);
    this._colTilt = Math.abs(q.w) > 1 - 1e-12 ? null : yaw.clone().invert().multiply(q).multiply(yaw).toArray();
  }
  update(dt) {
    this.t += dt;
    try { this.spec.onTick?.(this, dt); } catch (e) { console.error(e); }
    const left = this.life - this.t;
    if (this.mesh && left < 0.8) { this.mesh.visible = left > 0.5 ? true : Math.floor(this.t * 14) % 2 === 0; }
    if (left <= 0) this.remove();
  }
  remove() {
    if (!this.alive) return; this.alive = false;
    try { this.spec.onEnd?.(this); } catch (e) {}
    for (const c of [...this.colliders]) { try { this.ctx.world?.removeCollider?.(c); } catch (e) {} }
    this.colliders.length = 0;
    if (this.mesh) { this.mesh.parent?.remove(this.mesh); this.mesh.traverse?.((o) => { if (o.isMesh && !o.geometry?.userData?.shared) o.geometry?.dispose?.(); }); }
  }
}

// ---------------------------------------------------------------- mixin
export const SuitMixin = {
  hasSuit(id) { return this.suit?.id === id; },
  giveSuit(id, opts = {}) { if (!SUITS[id]) return false; this._suitOpts = opts; const ok = this.givePowerup(suitPid(id)); this._suitOpts = null; return ok; },
  takeSuit(reason = 'taken') { if (!this.suit) return false; this._suitLoseReason = reason; this._removePowerup(suitPid(this.suit.id)); this._suitLoseReason = null; return true; },
  // called by givePowerup before a suit powerup is added: one suit at a time (pop-out / reserve)
  _suitBeforeGive(pid) {
    const cur = this.suit; if (!cur || suitPid(cur.id) === pid) return;
    const set = suitSettings(this.ctx), old = cur.id;
    this._suitLoseReason = 'swap'; this._removePowerup(suitPid(old)); this._suitLoseReason = null;
    if (set.reserveSlot) { this.suitReserve = old; this._emit('suitReserve', { id: old }); }
    else if (set.popOut) this._suitPopOut(old);
  },
  _suitPopOut(id) {
    try {
      const f = this.forward;
      const pickup = this.ctx.registry?.getDef?.(suitPid(id)) ? suitPid(id) : 'dropped_costume';
      this.ctx.spawn?.(pickup, { pos: [this.pos.x - f.x * 1.2, this.pos.y + 0.6, this.pos.z - f.z * 1.2], props: { suitId: id, temp: 6, respawn: 0 }, vel: [-f.x * 3, 6, -f.z * 3] });
    } catch (e) { console.error('[suit popout]', e); }
  },
  _suitGain(id) {
    const def = SUITS[id]; if (!def) return;
    const set = suitSettings(this.ctx), o = this._suitOpts || {};
    const hits = Number.isFinite(+o.hits) ? clamp(+o.hits, 0, 3) : set.hitsToLose;
    const dur = Number.isFinite(+o.duration) && +o.duration > 0 ? +o.duration : set.duration;
    this.suit = { id, def, hits, maxHits: hits, t: dur > 0 ? dur : Infinity, dur, gauge: 1, data: { wn: new THREE.Vector3() }, born: this.time };
    try { def.gain?.(this); } catch (e) { console.error('[suit gain ' + id + ']', e); }
    this._suitLook();
    this._emit('suitGained', { id, label: def.label });
    try { this.ctx.rules?.fire?.('suitGained', { id, power: suitPid(id) }); } catch (e) {}
    this._burst('ring', _a.copy(this.pos).setY(this.pos.y + 0.1), { count: 1, size: 1.6, color: def.color });
    this._burst('confetti', _a.copy(this.pos).setY(this.pos.y + 1), { count: 18 });
    this._audio('equip', { pitch: 1.1 });
    this._suitHudToast?.(def);
  },
  _suitLose(id) {
    const S = this.suit; if (!S || S.id !== id) return;
    const reason = this._suitLoseReason || (this.dead ? 'died' : 'hit');
    if (SUIT_STATES.has(this.state)) { try { S.def.exitState?.(this, this.state); } catch (e) {} this._suitExitState(); }
    try { S.def.lose?.(this, reason); } catch (e) { console.error('[suit lose ' + id + ']', e); }
    this.suit = null; this.unseen = false;
    if (reason === 'died' && suitSettings(this.ctx).keepOnCheckpoint) this._suitKeep = id;
    this._suitLook();
    this._emit('suitLost', { id, reason });
    try { this.ctx.rules?.fire?.('suitLost', { id, power: suitPid(id), reason }); } catch (e) {}
    if (reason === 'hit' || reason === 'burnt' || reason === 'shorted') { this._burst('poof', _a.copy(this.pos).setY(this.pos.y + 0.8), { count: 14, color: S.def.color }); this._audio('hurt', { pitch: 1.4, volume: 0.5 }); }
  },
  _suitLook() { try { this.model?.setSuit?.(this.suit ? this.suit.id : null); } catch (e) { console.error('[suit look]', e); } },
  // leave a suit state cleanly (capsule, visibility, flags)
  _suitExitState() {
    this.unseen = false; if (this.model) { this.model.suitState = null; }
    if (SUIT_STATES.has(this.state)) this.setState(this.grounded ? 'idle' : 'fall');
  },
  _suitTune(t) { const S = this.suit; if (S?.def.tune) { try { S.def.tune(t, this); } catch (e) { if (!this._stErr) { this._stErr = true; console.error('[suit tune]', e); } } } },
  // per substep, after the water update. Returns true when the suit took the whole substep (including the collision move).
  _suitStep(dt, input, t) {
    const S = this.suit;
    // sentries ignore an `unseen` hero (Umbra, Thimble, burrowing): src/systems/stealth.js playerHidden reads player.unseen
    if (!S) { if (this.suitReserve && input.swap?.pressed && this._unarmed()) this._suitSwapReserve(); return false; }
    if (S.t !== Infinity) { S.t -= dt; if (S.t <= 0) { this.takeSuit('time'); return false; } }
    if (this.suitReserve && input.swap?.pressed && this._unarmed()) { this._suitSwapReserve(); return false; }
    const w = this._wish(input);
    // hold / release of the Action button (after Interact had its chance: _handleAction runs first and sets _suitActUsed)
    if (S.def.hold && !this.mounted) { try { S.def.hold(this, dt, input, t); } catch (e) { this._suitErr(e); } }
    if (S.def.step) { let took = false; try { took = S.def.step(this, dt, input, w, t); } catch (e) { this._suitErr(e); } if (took) return true; }
    const st = this.state;
    if (SUIT_STATES.has(st)) {
      const fn = S.def.states[st] || SHARED[st];
      if (fn) { try { fn(this, dt, input, w, t); } catch (e) { this._suitErr(e); this.setState('fall'); } if (S.def.after) { try { S.def.after(this, dt, input, w, t); } catch (e) { this._suitErr(e); } } return true; }
    }
    return false;
  },
  _suitErr(e) { if (!this._suitE) { this._suitE = true; console.error('[suit ' + this.suit?.id + ']', e); } },
  _suitAction(input, t) {
    const S = this.suit; if (!S?.def.action) return false;
    let used = false; try { used = !!S.def.action(this, input, t); } catch (e) { this._suitErr(e); }
    if (used) { this._emit('suitAction', { id: S.id }); this._move_('suit_' + S.id); try { this.ctx.rules?.fire?.('suitAction', { id: S.id }); } catch (e) {} }
    return used;
  },
  _suitHurt(n, opts) { const S = this.suit; if (!S) return null; let r; try { r = S.def.hurt?.(this, opts || {}); } catch (e) { this._suitErr(e); } if (r) return r; if (S.maxHits === 0) return 'never'; if (S.hits > 1) { S.hits--; return 'kept'; } return null; },
  _suitLand(preVy, t, prev) { const S = this.suit; if (!S?.def.land) return false; try { return !!S.def.land(this, Math.max(0, -preVy), prev, t); } catch (e) { this._suitErr(e); return false; } },
  _suitJump(kind, t) { const S = this.suit; if (S?.def.jump) { try { S.def.jump(this, kind, t); } catch (e) { this._suitErr(e); } } },
  _suitSwapReserve() {
    const r = this.suitReserve, cur = this.suit?.id || null; this.suitReserve = null;
    if (cur) { this._suitLoseReason = 'swap'; this._removePowerup(suitPid(cur)); this._suitLoseReason = null; this.suitReserve = cur; }
    if (r) this.giveSuit(r);
  },
  _suitRespawn() { const k = this._suitKeep; this._suitKeep = null; if (k && SUITS[k]) this.giveSuit(k); },
  // collision move with the current velocity (custom air states)
  _suitMove(dt, input, t) { this._move(dt, input, t); },
  _suitWallJump(n, t) {
    const cam = this.ctx.camera, cy = Number.isFinite(cam?.yaw) ? cam.yaw : this.yaw;
    let fx = Math.sin(cy), fz = Math.cos(cy);
    if (fx * n.x + fz * n.z < 0.2) { fx = n.x; fz = n.z; } // camera faces the wall: straight off it
    this.vel.set(fx * 7 + n.x * 3, t.wallJumpVy, fz * 7 + n.z * 3); this.yaw = Math.atan2(this.vel.x, this.vel.z);
    this.controlLock = 0.12; this.jumpCutDone = true; this.wallT = 1; this.diveUsed = false; this.airSpinUsed = !!this._airSpun && !this._wallRefresh; // P2: same once-per-air-time rule as the plain wall kick
    this.setState('walljump'); this._move_('wallKick');
    this._audio('jump2', { pitch: 1.1 }); this.model?.squash?.(1.2);
  },
  _suitLeaveWall(why) {
    const n = this.suit?.data.wn || this.wallN;
    this.vel.set(n.x * 2, Math.min(0, this.vel.y), n.z * 2); this.wallT = 1; this.setState('fall'); this.grounded = false;
    if (why === 'tired') { this._audio('land', { pitch: 1.7, volume: 0.3 }); this._burst('sparkle', this.pos, { count: 4, color: 0xffffff }); }
  },
  _suitLeaveWire(fly, vy = 3) {
    const S = this.suit; if (S) S.data.wire = null;
    this.vel.y = Math.max(this.vel.y, 0) + (fly ? vy : 0); this.jumpCutDone = true; this.diveUsed = false; this.airSpinUsed = false;
    if (S) S.data.wireCd = 0.35;
    this.setState(fly ? 'jump3' : 'fall'); this._audio('zap', { pitch: 1.3, volume: 0.5 }); this._audio('jump2', { pitch: 1.3, volume: 0.5 });
    this._burst('sparkle', _a.copy(this.pos).setY(this.pos.y + 0.8), { count: 10, color: 0x9ff3ff });
  },
  _suitLandFx(pt) { this._dust(5, 1.5, pt || this.pos); this._audio('land', { pitch: 1.2, volume: 0.4 }); this.model?.squash?.(0.85); },
  // hits / AoE helpers for suit actions
  suitHitAround(r, kind = 'pound', o = {}) {
    let list = []; const c = o.at || this.pos;
    try { list = this.ctx.world?.entitiesInRadius?.(c, r, (e) => e && e !== this && e.alive !== false && !e.dead && typeof e.onHit === 'function' && (e.isActor || e.breakable || e.poundable || e.spinnable || (o.any && !e.isPlayer))) || []; } catch (e) { list = []; }
    let n = 0;
    for (const e of list) {
      if (o.skip?.has(e)) continue; o.skip?.add(e);
      if (o.dy != null && Math.abs((e.pos?.y ?? c.y) - c.y) > o.dy) continue;
      const d = _b.set((e.pos?.x ?? 0) - c.x, 0, (e.pos?.z ?? 0) - c.z); if (d.lengthSq() > 1e-6) d.normalize(); d.y = o.up ?? 0.5;
      try { e.onHit({ kind, damage: o.damage ?? 1, from: this, dir: d.clone(), pos: c.clone(), big: !!o.big, element: o.element, status: o.status, source: { suit: this.suit?.id } }, this.ctx); n++; } catch (err) { console.error(err); }
    }
    return n;
  },
  // entities in a cone in front (tongue, freeze breath, lash)
  suitPick(range, cos = 0.8, filter = null) {
    let list = []; const f = this.forward, c = _c.set(this.pos.x, this.pos.y + 0.8 * this.scale, this.pos.z);
    try { list = this.ctx.world?.entitiesInRadius?.(c, range, (e) => e && e !== this && e.alive !== false && !e.inactive && !e.dead && e.pos && (!filter || filter(e))) || []; } catch (e) { list = []; }
    let best = null, bd = Infinity;
    for (const e of list) {
      const pos = suitPoint(this,e,0,_b), dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz) || 1e-6;
      if ((dx * f.x + dz * f.z) / d < cos || d > range || Math.abs(pos.y + 0.5 - c.y) > range * 0.6) continue;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  },
  suitProp(spec) {
    const list = this._suitProps || (this._suitProps = []);
    const pr = new SuitProp(this, spec); list.push(pr);
    if (!this._suitPropSys && this.ctx.registerSystem) {
      const self = this;
      const sys = { name: 'suitProps', update(dt) { const L = self._suitProps; if (!L) return; for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if (q.alive) q.update(dt); if (!q.alive) L.splice(i, 1); } }, dispose() { for (const q of self._suitProps || []) q.remove(); if (self._suitProps) self._suitProps.length = 0; self._suitPropSys = null; } };
      try { this._suitPropSys = this.ctx.registerSystem(sys, { phase: 'pre', name: 'suitProps', pausable: true, builtin: true }) || true; } catch (e) { this._suitPropSys = null; }
    }
    if (!this.ctx.registerSystem) pr.update(0);
    return pr;
  },
  suitPropsOf(type) { return (this._suitProps || []).filter((q) => q.alive && q.spec.type === type); },
  _suitClearProps() { for (const q of this._suitProps || []) q.remove(); if (this._suitProps) this._suitProps.length = 0; },
  _suitFrame(dt) { const S = this.suit; if (S?.def.frame) { try { S.def.frame(this, dt); } catch (e) { this._suitErr(e); } } this._suitHud?.(dt); },
};
export { SHARED as SUIT_SHARED_STATES };
