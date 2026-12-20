// W3-10 The 24 power suits (docs/design/mech_combat.md B8.2). Each one adds a traversal verb, not a stat. Engine and shared
// states: ./suits.js. Looks: ./suitlook.js. Pickups / wardrobe / stripper / surface parts: src/parts/kit_suits.js.
// Names, creatures and items are original.
import {iceSurface} from '../../gfx/ice.js';
import * as THREE from 'three';
import { defineSuit, hasTag, isWet, suitSettings, closestOnWire, wireAt, suitPoint, lash, SUITS, SUIT_IDS } from './suits.js';
import { SUIT_STATES, CLIMB_STATES, GLIDE_FROM } from './states.js';
import { MASK } from '../../core/constants.js';
import { clamp, approach, angleApproach } from '../../core/math.js';
import { materialRotation } from '../movingPose.js';
import { remember, returnTo } from '../rewind.js';

// W4-INT: ids defined before this module (franchise suits loaded early) are not built-ins.
const _PRE_IDS = new Set(SUIT_IDS);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const isAir = (p) => !p.grounded || p._isAir(p.state);
const BUSY = new Set(['swim', 'ledge', 'climb', 'pound', 'poundLand', 'hurt', 'bonk', 'held', 'mounted', 'dead']);
const plainAir = (p) => isAir(p) && !SUIT_STATES.has(p.state) && !BUSY.has(p.state) && !CLIMB_STATES.has(p.state);
const plainGround = (p) => p.grounded && !p._isAir(p.state) && !SUIT_STATES.has(p.state) && !BUSY.has(p.state) && !CLIMB_STATES.has(p.state);
const intoWall = (p, w, k = -0.4) => p.wallT < 0.06 && w.mag > 0.2 && (w.x * p.wallN.x + w.z * p.wallN.z) < k;
const wallCol = (p) => p.body?.wallCollider || null;
const ray = (p, o, dir, max) => { try { return p.ctx.world?.raycast?.(o, dir, max, MASK.SOLID, { skipOneWay: true }) || null; } catch (e) { return null; } };
const ground = (p, x, z, from, drop) => { try { return p.ctx.world?.groundAt?.(x, z, from, drop) || null; } catch (e) { return null; } };
const free = (p, x, y, z, r, h) => { try { return p.ctx.world?.canStand ? p.ctx.world.canStand(_d.set(x, y + 0.02, z), r, h) : true; } catch (e) { return true; } };
const mat = (p, c, o) => (p.ctx.kit?.mat ? p.ctx.kit.mat(c, o) : new THREE.MeshLambertMaterial({ color: c, ...(o || {}) }));
const glowMat = (p, c, op = 1) => (p.ctx.kit?.glow ? p.ctx.kit.glow(c, { opacity: op }) : new THREE.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op }));
const chest = (p, out = _c) => out.set(p.pos.x, p.pos.y + 0.8 * p.scale, p.pos.z);
const camYaw = (p) => { const c = p.ctx.camera; return Number.isFinite(c?.yaw) ? c.yaw : p.yaw; };
const heading = (p, w) => (w.mag > 0.25 ? _b.set(w.x, 0, w.z) : _b.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)));
const resetAir = (p, t) => { p.airJumpsLeft = t.airJumps; p.diveUsed = false; p.airSpinUsed = false; };
const leap = (p, state, vy, t) => { p.vel.y = vy; p.grounded = false; p.body.grounded = false; p.coyoteT = 1; p.jumpCutDone = true; p.bufferT = 0; p.setState(state); };

// ======================================================================= 1 Springtail
const coilTier = (s) => (s >= 1.3 ? 3 : s >= 0.8 ? 2 : s >= 0.35 ? 1 : 0);
const COIL_MUL = [1, 1.5, 2.2, 3];
function springJump(p, tier, t, dir) {
  const d = p.suit.data, vy = t.jumpVel * Math.sqrt(COIL_MUL[tier]);
  if (dir) { p.vel.x = dir.x * 5; p.vel.z = dir.z * 5; }
  leap(p, tier >= 2 ? 'jump3' : 'jump2', vy, t); resetAir(p, t);
  d.small = d.nextHop = false; d.lastTier = tier; d.coilT = 0; d.tier = 0;
  p._audio('jump2', { pitch: 0.8 + tier * 0.15 }); p._audio('bounce', { pitch: 1 + tier * 0.12, volume: 0.6 });
  p._burst('ring', p.pos, { count: 1, size: 0.8 + tier * 0.4, color: 0x9be86a }); p._dust(4 + tier * 3, 2);
  p.model?.squash?.(1.45); p._move_(tier ? 'springJump' + tier : 'jump');
}
defineSuit({
  id: 'springtail', label: 'Springtail', color: 0x7ad94a, accent: 0xffe14d, P: 1,
  verb: 'Always bouncing. Hold Jump for high hops, tap at touchdown for extra height. Hold Crouch through low skips to charge, release to launch.',
  actionHint: 'Coil-hop: an instant spring hop in your chosen direction, also off walls', limit: 'Keeps hopping even at rest. No long jump.',
  course: 'Tall shafts with timed ledges', noMoves: ['longJump'],
  tune(t) { t.runSpeed *= 0.92; t.stompBounce *= 1.22; t.stompBounceHeld *= 1.22; },
  gauge: p => p.suit.data.coilT > 0 ? Math.min(1,p.suit.data.coilT / 1.3) : null,
  step(p, dt, input, w, t) {
    const d = p.suit.data;
    if (p.grounded || p.wallT < 0.05) d.hopUsed = false;
    const ordinary = p.grounded && ['idle','land','run','crouch','crouchslide','skid','pivot'].includes(p.state);
    if (ordinary && !p._forcedLow && p.controlLock <= 0 && !p.stunT) p.setState('coil');
    const skipping = d.small && !p.grounded && (p.state === 'bounce' || p.state === 'fall');
    // On a low hop Crouch compresses the spring. On a full leap it remains a ground pound.
    if (skipping && input.crouch?.pressed) input.crouch.pressed = false;
    if (input.crouch?.held && (skipping || p.state === 'coil')) {
      d.coilT = Math.min(1.31, (d.coilT || 0) + dt);
      const tier = coilTier(d.coilT);
      if (tier > (d.tier || 0)) {
        d.tier = tier; p._audio('ui', { pitch: 0.9 + tier * 0.3, volume: 0.5 });
        p._burst('sparkle', chest(p), { count: 4 + tier * 3, color: 0xffe14d, speed: 1.5 });
      }
    }
    // Save a tap anywhere in a low skip. Only a tap near impact earns the timing bonus.
    if (skipping && input.jump?.pressed && p.wallT >= t.wallGrace) d.nextHop = true;
    if (BUSY.has(p.state) || CLIMB_STATES.has(p.state)) {
      d.small = d.nextHop = false; d.coilT = d.tier = 0;
    }
    return false;
  },
  states: {
    coil(p, dt, input, w, t) {
      const d = p.suit.data;
      if (!p.grounded) { p.setState('fall'); return; }
      const low = input.crouch?.held, timed = p.bufferT > 0;
      p._accelH(dt, w, low ? t.runSpeed * .52 : t.runSpeed, 48, 38, 46);
      if (w.mag > 0) p._faceToward(w.x, w.z, t.turnRate * dt);
      // Brief compression leaves a usable window on tiny platforms. Keep
      // resolving the real floor so moving decks and low tunnels stay safe.
      const dwell = timed ? .025 : low ? .112 : .073;
      if (p.stateTime >= dwell && !p._ceilingLow()) {
        const charged = d.tier || 0;
        if (timed || input.jump?.held || d.nextHop || (!low && charged)) {
          springJump(p, Math.max(charged, timed ? 2 : 1), t, null);
        } else {
          d.small = true;
          d.lastTier = 0;
          if (!low) d.coilT = 0;
          leap(p, 'bounce', t.jumpVel * (low ? .31 : .54), t);
          p._bounceUp = false;
          p.model?.squash?.(low ? 1.06 : 1.13);
          p._audio('bounce', { pitch: low ? .90 : 1.15, volume: low ? .055 : .09 });
        }
        return;
      }
      p.vel.y = Math.min(p.vel.y, 0) - t.gravityDown * dt;
      p._suitMove(dt, input, t);
      if (!p.grounded && p.state === 'coil') p.setState('fall');
    },
  },
  action(p, input, t) {
    const d = p.suit.data, w = p._w;
    if (isAir(p) && p.wallT < 0.2) { // off a wall: spring away from it
      const n = p.wallN; p.vel.set(n.x * 7, 0, n.z * 7); p.yaw = Math.atan2(n.x, n.z); springJump(p, 1, t, null); p.vel.x = n.x * 7; p.vel.z = n.z * 7; p.controlLock = 0.12; return true;
    }
    if (isAir(p) && d.hopUsed) return false;
    if (isAir(p)) d.hopUsed = true;
    springJump(p, 1, t, w.mag > 0.25 ? heading(p, w) : null); return true;
  },
  land(p, impact, prev, t) {
    const d = p.suit.data, tier = d.lastTier || 0; d.lastTier = 0; d.hopUsed = false;
    if (tier === 3) {
      p.suitHitAround(2.6, 'pound', { big: true, dy: 2 }); p._burst('ring', p.pos, { count: 1, size: 2.6, color: 0x9be86a }); p._shake(0.3, 200); p._audio('pound', { pitch: 1.2 });
      if (p._lastInput?.jump?.held) { springJump(p, 3, t, null); return true; } // pogo: holding jump re-coils for free
    }
    return false;
  },
});

// ======================================================================= 2 Gecko
const reachableItem = (p,e) => typeof e.collect === 'function' && !e.collected && (!e.canCollect || e.canCollect(p.ctx));
function grabItem(p,e) {
  const gravity = p.ctx.worldRef?.gravity;
  if (gravity) gravity.collectPickup(e); else e.collect(p.ctx);
}
const geckoGrip = (p) => (c) => !!c && !hasTag(c, 'ice') && !c.flags?.slick && !c.flags?.hazard && !c.flags?.oneWay && !(p.ctx.weather?.wet) && !c.owner?.isActor;
defineSuit({
  id: 'gecko', label: 'Gecko', color: 0x3ccf8e, accent: 0xff9a3c, P: 1, tags: ['cling'],
  verb: 'Run up any wall and under cling ceilings; 4 s of grip, refilled on the ground',
  actionHint: 'Tongue-snap: grab a pickup or a small foe up to 5 m away', limit: 'Wet or icy walls give no grip',
  course: 'Wall-run galleries over pits',
  gauge: (p) => p.suit.gauge,
  step(p, dt, input, w, t) {
    const S = p.suit, d = S.data;
    if (d.snapT > 0) {
      d.snapT -= dt;
      const e = d.snapTarget;
      if (e && d.snapT <= 0.19) {
        d.snapTarget = null;
        if (e.alive !== false && !e.inactive && !e.dead && !e.collected && suitPoint(p,e,0,_a).distanceTo(p.pos) < 6) {
          if (typeof e.collect === 'function') grabItem(p,e);
          else p._hitConfirm(e, { kind:'tongue', damage:1, from:p, dir:_b.copy(p.forward).negate(), pos:p.pos.clone(), knock:-6, source:{suit:'gecko'} }, t);
        }
      }
    }
    if (p.grounded && !SUIT_STATES.has(p.state)) S.gauge = Math.min(1, S.gauge + dt / 0.8);
    if (S.gauge < 0.12) return false;
    const enter = (plainAir(p) && intoWall(p, w, -0.35)) || (plainGround(p) && intoWall(p, w, -0.75) && p.hSpeed < 4);
    if (enter && geckoGrip(p)(wallCol(p))) {
      d.wn.copy(p.wallN); d.crawl = { speed: 5.5, ok: geckoGrip(p), drain: 4 };
      p.setState('wallcrawl'); p.vel.set(0, 0, 0); p.grounded = false; p.pos.y += p.grounded ? 0.05 : 0;
      p._audio('kick', { pitch: 1.8, volume: 0.35 }); p.model?.squash?.(1.1); return true;
    }
    // cling ceilings: jumping up into one (jump held) sticks
    if (plainAir(p) && p.vel.y > 0 && input.jump?.held) {
      const h = ray(p, _a.set(p.pos.x, p.pos.y + p.height - 0.05, p.pos.z), UP, 0.45);
      if (h && h.normal.y < -0.5 && hasTag(h.collider, 'cling')) { p.pos.y = h.point.y - p.height - 0.01; p.vel.set(0, 0, 0); p.setState('ceilwalk'); d.ceilSpeed = 5; p._audio('kick', { pitch: 1.8, volume: 0.35 }); return true; }
    }
    return false;
  },
  after(p, dt) { if (p.state === 'ceilwalk') { const S = p.suit; S.gauge = Math.max(0, S.gauge - dt / 4); if (S.gauge <= 0) { p.vel.y = -1; p.setState('fall'); } } },
  ceilingOk: (p, c) => hasTag(c, 'cling'),
  action(p, input, t) {
    const d = p.suit.data;
    if (d.snapT > 0) return true;
    const e = p.suitPick(5, 0.7, (e) => reachableItem(p,e) || (e.isEnemy && !e.isBoss && (e.body?.height ?? 1) < 1.8));
    const start = _b.copy(p.pos).addScaledVector(UP, 1.32 * p.scale);
    const tip = e ? suitPoint(p,e,e.centerY ?? .5,_a) : _a.copy(start).addScaledVector(p.forward, 5);
    const dir = _c.subVectors(tip, start), len = dir.length();
    const wall = len > 0.05 && ray(p, start, dir.normalize(), len - 0.05);
    d.snapTarget = wall ? null : e;
    d.snapT = 0.29;
    lash(p, wall?.point || tip, 0xff6f91, d.snapT);
    p._audio('whoosh', { pitch: 2.2, volume: 0.5 });
    return true;
  },
});

// ======================================================================= 3 Drillmole
function burrowIn(p) { const d = p.suit.data; d.air = 6; p.setState('burrow'); p.vel.set(0, 0, 0); p.unseen = true; p._audio('land', { pitch: 0.5, volume: 0.8 }); p._dust(14, 3); p.model?.squash?.(0.6); p._move_('burrow'); }
function burrowOut(p, t, burst) {
  if (!free(p, p.pos.x, p.pos.y, p.pos.z, p.radius * 0.9, p.height - 0.1)) { p._shake(0.12, 120); p._audio('stomp', { pitch: 0.6, volume: 0.4 }); return false; }
  p.unseen = false; p.suit.data.air = 6;
  if (burst) {
    leap(p, 'jump3', Math.sqrt(2 * t.gravityUp * 4), t); resetAir(p, t); p.pos.y += 0.05;
    p.suitHitAround(1.7, 'pound', { up: 1.4, dy: 2.5 }); p._burst('debris', p.pos, { count: 14, color: 0xb07a45 }); p._audio('pound', { pitch: 0.8 }); p._shake(0.2, 160); p._move_('burstUp');
  } else { leap(p, 'jump', 7, t); resetAir(p, t); p.pos.y += 0.05; }
  p._dust(12, 3); return true;
}
defineSuit({
  id: 'drillmole', label: 'Drillmole', color: 0xb07a45, accent: 0xffd23f, P: 1,
  verb: 'Crouch on soft ground (sand, soil, snow) to dive under it: tunnel at run speed, under walls and fences',
  actionHint: 'Drill dash: bore forward through cracked blocks (also in the air)', limit: 'Stone and metal stop you; 6 s of air underground',
  course: 'Sand mazes with hidden veins of coins',
  gauge: (p) => (p.state === 'burrow' ? (p.suit.data.air ?? 6) / 6 : null),
  step(p, dt, input, w, t) {
    const d = p.suit.data;
    if (p.grounded && !p._isAir(p.state)) d.drillUsed = false;
    if (input.crouch?.pressed && plainGround(p) && hasTag(p.groundCollider, 'soft')) { burrowIn(p); return true; }
    return false;
  },
  burrowTick(p, dt, input, t) {
    const d = p.suit.data;
    if (d.air <= 0) { if (!burrowOut(p, t, false)) d.air = 0.3; return; }
    if (p.bufferT > 0) { p.bufferT = 0; burrowOut(p, t, true); return; }
    if (input.crouch?.pressed && p.stateTime > 0.25) burrowOut(p, t, false);
  },
  land(p, impact, prev) { if (prev === 'pound' && hasTag(p.body.groundCollider, 'soft')) { burrowIn(p); return true; } return false; },
  hurt: (p) => (p.state === 'burrow' ? 'immune' : undefined),
  exitState(p) { p.unseen = false; },
  action(p, input, t) {
    const d = p.suit.data;
    if (p.state === 'burrow') return true;
    if (isAir(p) && d.drillUsed) return false;
    if (isAir(p)) d.drillUsed = true;
    const f = heading(p, p._w); p.yaw = Math.atan2(f.x, f.z);
    p.setState('drill'); d.hits = new Set(); d.drillDir = new THREE.Vector3(f.x, 0, f.z);
    p._audio('whoosh', { pitch: 0.7 }); p._audio('zap', { pitch: 0.5, volume: 0.4 }); p._move_('drillDash');
    return true;
  },
  states: {
    drill(p, dt, input, w, t) {
      const d = p.suit.data, f = d.drillDir;
      p.vel.set(f.x * 16, isAir(p) ? Math.max(-2, p.vel.y - 6 * dt) : 0, f.z * 16);
      // bore: breakables and cracked blocks ahead shatter, actors are hit
      const front = _a.set(p.pos.x + f.x * 0.9, p.pos.y + 0.6, p.pos.z + f.z * 0.9);
      p.suitHitAround(1.15, 'crush', { at: front, big: true, any: true, skip: d.hits, up: 0.2 });
      p._dustTick(dt, 0.03, 2);
      p._suitMove(dt, input, t);
      if (p.state !== 'drill') return;
      if (p.wallT === 0) { const o = wallCol(p)?.owner; if (o && typeof o.onHit === 'function' && !d.hits.has(o)) { d.hits.add(o); try { o.onHit({ kind: 'crush', big: true, from: p, dir: f.clone(), pos: p.pos.clone() }, p.ctx); } catch (e) {} } else { p._bonk(); return; } }
      if (p.stateTime > 0.36) p.setState(p.grounded ? 'run' : 'fall');
    },
  },
});

// ======================================================================= 4 Kite
defineSuit({
  id: 'kite', label: 'Kite', color: 0xff5a5f, accent: 0x4dd2ff, P: 1,
  verb: 'Hold Jump while falling to fly with real lift: dive (hold forward) for speed, pull up (hold back) to turn speed into height; updrafts lift you',
  actionHint: 'Unfurl: one big upward gust per air time', limit: 'Rain halves your lift',
  course: 'Cloud canyon with thermals and wind lanes',
  gauge: (p) => (p.state === 'kite' ? clamp((p.suit.data.v - 4) / 20, 0, 1) : null),
  step(p, dt, input, w, t) {
    const d = p.suit.data;
    if (p.grounded && !p._isAir(p.state)) d.gustUsed = false;
    if (plainAir(p) && input.jump?.held && p.vel.y < 0 && (GLIDE_FROM.has(p.state) || p.state === 'longjump') && p.controlLock <= 0) {
      d.v = Math.max(8, p.hSpeed); d.pitch = 0.15; p.setState('kite'); p._audio('whoosh', { pitch: 0.9, volume: 0.6 }); return true;
    }
    return false;
  },
  states: {
    kite(p, dt, input, w, t) {
      const d = p.suit.data, mz = input.move?.z || 0, mx = input.move?.x || 0;
      const tgt = mz > 0.3 ? 0.85 : mz < -0.3 ? -0.45 : 0.12;
      d.pitch = approach(d.pitch, tgt, 2.6 * dt);
      p.yaw += -mx * 2.1 * dt;
      const lift = p.ctx.weather?.wet ? 0.5 : 1;
      d.v = clamp(d.v + (t.gravityDown * 0.55 * Math.sin(d.pitch) - 0.006 * d.v * d.v) * dt, 4, 25);
      let vy = -d.v * Math.sin(d.pitch) * 0.9 - 1.6 / lift;
      if (d.pitch < 0) vy = -d.v * Math.sin(d.pitch) * 1.1 * lift - 1.2;
      if (p.ext.y > 0) { vy = Math.max(vy, p.ext.y * 0.9); d.v = Math.max(d.v, 8); }
      const f = p.forward; p.vel.set(f.x * d.v * Math.cos(d.pitch), vy, f.z * d.v * Math.cos(d.pitch));
      const wv = p.ctx.weather?.windVec; if (wv) { p.vel.x += wv.x * 0.6; p.vel.z += wv.z * 0.6; }
      if (d.pitch > 0.5 && d.v > 14) p._diveHitCheck('dive');
      if (!input.jump?.held) { p.setState('fall'); return; }
      p._suitMove(dt, input, t);
      if (p.state === 'kite' && p.wallT === 0) { p.vel.x = p.wallN.x * 2; p.vel.z = p.wallN.z * 2; p.setState('fall'); }
    },
  },
  action(p, input, t) {
    const d = p.suit.data; if (!isAir(p) || d.gustUsed) return false;
    d.gustUsed = true; p.vel.y = Math.max(p.vel.y, 0) + 13; if (p.state === 'kite') p.setState('jump'); p.jumpCutDone = true;
    p._audio('whoosh', { pitch: 0.6 }); p._burst('ring', p.pos, { count: 1, size: 1.6, color: 0xbfe9ff }); p._burst('sparkle', p.pos, { count: 12, color: 0xffffff });
    p.model?.squash?.(1.3); return true;
  },
});

// ======================================================================= 5 Anchor
defineSuit({
  id: 'anchor', label: 'Anchor', color: 0x3a5a8c, accent: 0xd9a53a, P: 1, noSwim: true, noMoves: ['wallKick'],
  verb: 'Heavy: walk sea floors at full speed; currents, wind and conveyors cannot move you',
  actionHint: 'Slam: from any height, a shock ring that presses heavy switches and breaks cracked floors. Hold to plant yourself', limit: 'Cannot swim up or wall jump; breaks fragile platforms',
  course: 'Seabed walks under current lanes; wind tunnels',
  tune(t, p) {
    for (const k of ['jumpVel', 'jump2Vel', 'jump3Vel', 'backflipVy', 'sideflipVy', 'poundJumpVel', 'jumpCut']) t[k] *= 0.84;
    t.noExt = true; t.knockH *= 0.25; t.knockV *= 0.5; t.poundRadius *= 1.6; t.poundVel *= 1.3;
    if (p.suit?.data.slam) t.poundHang = 0.06;
  },
  hold(p, dt, input) {
    const d = p.suit.data;
    if (d.pressT != null) {
      if (input.action?.held) { d.pressT += dt; if (d.pressT > 0.22 && p.grounded && p.state !== 'shield') { p.setState('shield'); p._audio('stomp', { pitch: 0.5 }); p._dust(6, 1); } }
      else { if (d.pressT <= 0.22 && p.grounded && p.state !== 'shield') { p._startPound(); d.slam = true; p.poundPhase = 1; p.vel.y = -10; } if (p.state === 'shield') p.setState('idle'); d.pressT = null; }
    }
    if (p.water && (p._bubT = (p._bubT || 0) - dt) <= 0) { p._bubT = 0.4; p._burst('bubble', chest(p), { count: 2, speed: 0.6 }); }
  },
  states: { shield(p, dt, input, w, t) { p.vel.set(0, Math.min(0, p.vel.y), 0); p._suitMove(dt, input, t); if (!input.action?.held) p.setState('idle'); } },
  hurt: (p) => (p.state === 'shield' ? 'immune' : undefined),
  action(p, input, t) {
    const d = p.suit.data;
    if (isAir(p) && p.state !== 'pound') { d.slam = true; p._startPound(); p._audio('whoosh', { pitch: 0.5 }); return true; }
    if (p.grounded) { d.pressT = 0; return true; }
    return false;
  },
  land(p, impact, prev, t) {
    const d = p.suit.data, g = p.body.groundCollider?.owner;
    if (g && typeof g.onHit === 'function' && (g.fragile || /crumble|fragile|cracked|thin|glass|brittle/.test(g.part?.type || ''))) { try { g.onHit({ kind: 'crush', big: true, from: p, dir: DOWN.clone(), pos: p.pos.clone() }, p.ctx); } catch (e) {} }
    if (prev === 'pound' && d.slam) {
      d.slam = false;
      p.suitHitAround(3.6, 'pound', { big: true, dy: 2.5 }); p._burst('ring', p.pos, { count: 1, size: 3.6, color: 0x7fb2ff }); p._shake(0.5, 300);
      if (g && typeof g.onHit === 'function') { try { g.onHit({ kind: 'pound', big: true, heavy: true, from: p, dir: DOWN.clone(), pos: p.pos.clone() }, p.ctx); } catch (e) {} }
      try { p.ctx.stealth?.noise?.(p.pos, 14); } catch (e) {}
    }
    return false;
  },
});

// ======================================================================= 6 Bubble
defineSuit({
  id: 'bubble', label: 'Bubble', color: 0x7fe0ff, accent: 0xff8ad8, P: 1,
  verb: 'Hold Jump in the air to sit in a bubble: drift, fall slowly, bounce off spikes unharmed',
  actionHint: 'Pop: burst-jump toward where you hold; re-blow after 1 s', limit: 'Any shot pops the bubble; wind pushes you twice as hard',
  course: 'Spike corridors and bubble drifts across hazards',
  tune(t) { t.swimRise *= 1.8; },
  gauge: (p) => (p.suit.data.reblowT > 0 ? 1 - p.suit.data.reblowT : null),
  step(p, dt, input, w, t) {
    const d = p.suit.data; if (d.reblowT > 0) d.reblowT -= dt;
    if (plainAir(p) && input.jump?.held && p.vel.y < 1 && !(d.reblowT > 0) && p.stateTime > 0.12) { p.setState('bubble'); p._audio('bounce', { pitch: 1.6, volume: 0.5 }); p.model?.squash?.(1.2); return true; }
    return false;
  },
  states: {
    bubble(p, dt, input, w, t) {
      p.vel.y = approach(p.vel.y, -1.1, 22 * dt);
      p._accelH(dt, w, 4.6, 10, 3, 10); if (w.mag > 0) p._faceToward(w.x, w.z, 4 * dt);
      const wv = p.ctx.weather?.windVec; if (wv) { p.vel.x += wv.x * 1.2 * dt * 3; p.vel.z += wv.z * 1.2 * dt * 3; }
      p.ext.x *= 2; p.ext.z *= 2;
      if (!input.jump?.held) { p.setState('fall'); return; }
      p._suitMove(dt, input, t);
    },
  },
  hurt(p, o) {
    if (p.state !== 'bubble') return undefined;
    const r = o.reason;
    if (!r || r === 'spike' || r === 'hazard' || r === 'thorn') { p.vel.y = 9; p._audio('bounce', { pitch: 1.4 }); p._burst('sparkle', p.pos, { count: 6, color: 0xbff4ff }); p.iframes = 0.25; return 'immune'; }
    popBubble(p, null); return 'immune';
  },
  action(p, input, t) { if (p.state !== 'bubble') return false; popBubble(p, p._w.mag > 0.2 ? heading(p, p._w) : null, t); return true; },
});
function popBubble(p, dir, t) {
  const d = p.suit.data; d.reblowT = 1;
  if (dir) { p.vel.set(dir.x * 11, 10, dir.z * 11); p.yaw = Math.atan2(dir.x, dir.z); } else p.vel.y = Math.max(p.vel.y, 3);
  p.setState(dir ? 'jump3' : 'fall'); p.jumpCutDone = true;
  p.suitHitAround(2, 'push', { up: 0.4, damage: 0 });
  p._audio('pop', { pitch: 1.2 }); p._audio('bounce', { pitch: 1.8, volume: 0.5 }); p._burst('splash', chest(p), { count: 12, speed: 3 }); p._burst('ring', chest(p), { count: 1, size: 1.4, color: 0xbff4ff });
  p._move_('bubblePop');
}

// ======================================================================= 7 Ember
const TORCH_RX = /torch|brazier|lantern|campfire|candle|beacon|bonfire/;
function lightNear(p) {
  const d = p.suit.data; let list = [];
  try { list = p.ctx.world?.entitiesInRadius?.(p.pos, 1.6, (e) => e && e.alive !== false && TORCH_RX.test(e.part?.type || '') && !e._emberLit) || []; } catch (e) { list = []; }
  for (const e of list) {
    e._emberLit = true; d.flareUsed = false;
    try { if (typeof e.onEmber === 'function') e.onEmber(p); else if (typeof e.onRuleAction === 'function') e.onRuleAction('on', {}, p.ctx); else e.onHit?.({ kind: 'fire', element: 'fire', damage: 0, from: p, pos: p.pos.clone() }, p.ctx); } catch (err) {}
    p._burst('fire', _a.copy(e.pos).setY(e.pos.y + 1.2), { count: 10 }); p._audio('fire', { pos: e.pos });
  }
}
defineSuit({
  id: 'ember', label: 'Ember', color: 0xff6a2a, accent: 0xffd23f, P: 2, aspects: ['fire'],
  verb: 'Sprint 1.5 s to ignite: a fire trail that crosses lava for 2.5 s, melts ice and lights torches you pass',
  actionHint: 'Flare dash: a 5 m fire dash, also in the air; each torch you light gives it back', limit: 'Water and rain douse you for 4 s',
  course: 'Torch relay doors, lava skips',
  tune(t, p) { if (p.suit?.data.lit) { t.runSpeed *= 1.15; t.groundAccel *= 1.2; } },
  gauge: (p) => { const d = p.suit.data; return d.doused > 0 ? 0 : d.lit ? (d.lavaT ?? 2.5) / 2.5 : Math.min(1, (d.runT || 0) / 1.5) * 0.6; },
  step(p, dt, input, w, t) {
    const d = p.suit.data; d.lavaT = d.lavaT ?? 2.5;
    if (d.doused > 0) d.doused -= dt;
    if (isWet(p)) { if (d.lit || !(d.doused > 0)) { p._burst('smoke', chest(p), { count: 8 }); p._audio('fire', { pitch: 0.5, volume: 0.4 }); } d.lit = false; d.runT = 0; d.doused = 4; }
    if (p.grounded && !p._isAir(p.state)) d.flareUsed = false;
    const fast = p.grounded && p.hSpeed > t.runSpeed * (d.lit ? 0.55 : 0.85);
    if (!(d.doused > 0) && fast) { d.runT = (d.runT || 0) + dt; if (!d.lit && d.runT > 1.5) { d.lit = true; p._audio('fire', { pitch: 1.2 }); p._burst('fire', chest(p), { count: 16 }); p.model?.squash?.(1.15); p._move_('ignite'); } }
    else if (p.grounded) { d.runT = Math.max(0, (d.runT || 0) - dt * 2); if (d.lit && p.hSpeed < t.runSpeed * 0.4) { d.coolT = (d.coolT || 0) + dt; if (d.coolT > 0.5) { d.lit = false; d.coolT = 0; } } else d.coolT = 0; }
    if (d.lit) {
      if (!d.onLava) d.lavaT = Math.min(2.5, d.lavaT + dt * 0.8); d.onLava = false;
      if ((d.trailT = (d.trailT || 0) - dt) <= 0) { d.trailT = 0.05; p._burst('fire', _a.copy(p.pos).setY(p.pos.y + 0.2), { count: 2, size: 0.5, speed: 0.6 }); }
      lightNear(p);
      // melt ice: touched ice-tagged things
      const wc = wallCol(p), gc = p.groundCollider;
      for (const c of [wc, gc]) { const o = c?.owner; if (o && !o._melting && hasTag(c, 'ice') && (o.meltable || o.part?.type?.startsWith('suit_'))) { o._melting = true; try { o.onEmber ? o.onEmber(p) : o.setActive?.(false, { fx: true }); } catch (e) {} } }
    }
    return false;
  },
  hurt(p, o) {
    const d = p.suit.data;
    if (o.reason === 'fire') return d.lit || !(d.doused > 0) ? 'immune' : undefined;
    if (o.reason === 'lava' && d.lit && d.lavaT > 0) { d.lavaT -= 0.3; d.onLava = true; p._skipLaunch = true; p._burst('fire', p.pos, { count: 6 }); return 'immune'; }
    return undefined;
  },
  action(p, input, t) {
    const d = p.suit.data;
    if (d.doused > 0) { p._burst('smoke', chest(p), { count: 5 }); p._audio('fire', { pitch: 0.4, volume: 0.3 }); return true; }
    if (isAir(p) && d.flareUsed) return false;
    if (isAir(p)) d.flareUsed = true;
    const f = heading(p, p._w); p.yaw = Math.atan2(f.x, f.z); d.dir = new THREE.Vector3(f.x, 0, f.z); d.hits = new Set();
    p.setState('flare'); p._audio('fire', { pitch: 1.4 }); p._audio('whoosh', { pitch: 1.2 }); p._move_('flareDash');
    return true;
  },
  states: {
    flare(p, dt, input, w, t) {
      const d = p.suit.data; p.vel.set(d.dir.x * 20, 0, d.dir.z * 20);
      p.suitHitAround(1.3, 'fire', { element: 'fire', skip: d.hits, up: 0.3 });
      p._burst('fire', chest(p), { count: 3, speed: 1 }); lightNear(p);
      p._suitMove(dt, input, t);
      if (p.state !== 'flare') return;
      if (p.wallT === 0 || p.stateTime > 0.25) { p.vel.multiplyScalar(0.45); p.setState(p.grounded ? 'run' : 'fall'); }
    },
  },
});

// ======================================================================= 8 Rime
export function freezeUnder(p) {
  const water = p.ctx.world?.waterAt?.(_a.set(p.pos.x, p.pos.y - 0.2, p.pos.z), 0.8); if (!water || water.mode === 'blob') return false;
  const sy = water.surfaceY ?? water.y ?? water.top ?? water.maxY; if (!Number.isFinite(sy)) return false;
  if (p.pos.y - sy > 0.7 || p.pos.y - sy < -0.35) return false;
  for (const q of p.suitPropsOf('rime_disc')) {
    const foot = _b.copy(q.pos), frame = p.ctx.worldRef?.gravity?.inFrame;
    if (frame) foot.applyQuaternion(frame.inv);
    if (Math.hypot(foot.x - p.pos.x, foot.z - p.pos.z) < 0.9 && Math.abs(foot.y - sy) < 0.3) return false;
  }
  const geo = new THREE.CylinderGeometry(1.15, 1.0, 0.22, 20); geo.translate(0, -0.11, 0);
  const g = new THREE.Group(); const m = new THREE.Mesh(geo, mat(p, 0xcff4ff, iceSurface(0.88))); m.receiveShadow = true; g.add(m);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.06, 6, 20), glowMat(p, 0xffffff, 0.8)); rim.rotation.x = Math.PI / 2; rim.position.y = -0.02; g.add(rim);
  p.suitProp({ type: 'rime_disc', tags: ['ice'], pos: _b.set(p.pos.x, sy, p.pos.z), life: 5, mesh: g, colliders: [{ shape: 'cyl', radius: 1.1, h: 0.25, offset: [0, -0.25, 0], flags: { solid: true, ice: true } }] });
  p._audio('freeze', { pitch: 1.3, volume: 0.4 }); p._burst('ice', _b, { count: 5 });
  return true;
}
defineSuit({
  id: 'rime', label: 'Rime', color: 0x8fd8ff, accent: 0xffffff, P: 1, aspects: ['ice'],
  verb: 'Water freezes under your feet (5 s discs): run across lakes. Slopes turn into fast, steerable slides; skating keeps your speed round corners',
  actionHint: 'Freeze breath: turn a foe into an ice block (a platform) or a waterfall into an ice ladder for 6 s', limit: 'Poor traction when stopping',
  course: 'Lake crossings with patrols; frozen waterfalls as ladders',
  tune(t) { t.runSpeed *= 1.08; t.groundDecel *= 0.3; t.skidAccel *= 0.5; },
  step(p, dt, input, w, t) {
    if (p.state !== 'swim' && p.vel.y <= 0.5) freezeUnder(p);
    if (plainGround(p) && p.state !== 'skid') {
      const n = p.groundNormal, sp = p.hSpeed;
      if (n.y < 0.985 && n.y > 0.3) { const hn = Math.hypot(n.x, n.z) || 1; p.vel.x += (n.x / hn) * 14 * (1 - n.y) * 6 * dt; p.vel.z += (n.z / hn) * 14 * (1 - n.y) * 6 * dt; }
      if (w.mag > 0.3 && sp > t.runSpeed * 0.6) { // skate: carve toward the held direction, keep speed (cap 13)
        const cur = Math.atan2(p.vel.x, p.vel.z), na = angleApproach(cur, Math.atan2(w.x, w.z), 5 * dt), s2 = Math.min(13, sp);
        p.vel.x = Math.sin(na) * s2; p.vel.z = Math.cos(na) * s2;
        if ((p._skT = (p._skT || 0) - dt) <= 0) { p._skT = 0.09; p._burst('ice', _a.copy(p.pos).setY(p.pos.y + 0.05), { count: 1, size: 0.3, speed: 0.5 }); }
      }
    }
    return false;
  },
  action(p, input, t) {
    p._audio('freeze', { pitch: 0.9 }); p.model?.castAnim?.();
    const f = p.forward;
    for (let i = 1; i <= 4; i++) p._burst('ice', _a.set(p.pos.x + f.x * i, p.pos.y + 0.9, p.pos.z + f.z * i), { count: 3, speed: 0.8 });
    const e = p.suitPick(4.5, 0.6, (e) => (e.isActor && !e.isBoss) || /waterfall|water_stream|falls|cascade/.test(e.part?.type || ''));
    if (!e) return true;
    if (e.isActor) { try { e.onHit({ kind: 'ice', element: 'ice', damage: 0, freeze: 6, from: p, dir: f.clone(), pos: p.pos.clone(), source: { suit: 'rime' } }, p.ctx); } catch (err) {} p._move_('freezeFoe'); return true; }
    // waterfall: an ice pillar you can climb (6 s)
    const top = Math.max(e.pos.y + 3, (e.colliders?.[0]?.maxY) || e.pos.y + 6), h = Math.min(14, top - e.pos.y);
    const geo = new THREE.CylinderGeometry(0.7, 0.85, h, 10); geo.translate(0, h / 2, 0);
    const m = new THREE.Mesh(geo, mat(p, 0xbfeeff, iceSurface(0.85)));
    p.suitProp({ type: 'rime_pillar', tags: ['ice'], pos: suitPoint(p,e,0,_b), life: 6, mesh: m, colliders: [{ shape: 'cyl', radius: 0.8, h, flags: { solid: true, climb: 'pole', ice: true } }] });
    p._move_('freezeFalls'); return true;
  },
});

// ======================================================================= 9 Sparkplug
// The authored cable may span 60 m, with its origin halfway between
// posts. Narrow to the nearest chord before accepting a touch or arc.
function wiresNear(p, r) { try { return p.ctx.world?.entitiesInRadius?.(p.pos, r + 36, (e) => e?.wire && !e.wire.dead && e.alive !== false && !e.inactive) || []; } catch (e) { return []; } }
function grabWire(p, e, s, dirSign) {
  const d = p.suit.data; d.wire = e.wire; d.ws = s; d.wd = dirSign; d.wireEnt = e;
  p.setState('spark'); p._audio('zap', { pitch: 1.6 }); p._burst('sparkle', chest(p), { count: 12, color: 0x9ff3ff }); p.model?.squash?.(0.7); p._move_('sparkRide');
  try { e.onSpark?.(p, true); } catch (err) {}
}
defineSuit({
  id: 'sparkplug', label: 'Sparkplug', color: 0xffe14d, accent: 0x3a8cff, P: 2, aspects: ['shock'],
  verb: 'Touch a wire or metal cable to become a spark and ride it at 14 m/s; jump off any time with the speed',
  actionHint: 'Arc hop: jump to another wire within 5 m, or zap a foe', limit: 'Wires end at breaks; water shorts you out',
  course: 'Circuit-board levels: power machines by arriving',
  step(p, dt, input, w, t) {
    const d = p.suit.data; if (d.wireCd > 0) d.wireCd -= dt;
    if (p.state === 'swim') { p.takeSuit('shorted'); return false; }
    if (p.state === 'spark' || d.wireCd > 0 || isWet(p) || BUSY.has(p.state) || CLIMB_STATES.has(p.state)) return false;
    const c = chest(p, _a), H = p.height || 1.6;
    for (const e of wiresNear(p, 10)) {
      // the wire may touch anywhere along the body: test feet, chest and head
      let r = closestOnWire(e.wire, c, _b);
      for (const hy of [0.25, H - 0.2]) { if (r.d <= 0.6) break; const q = closestOnWire(e.wire, _d.set(p.pos.x, p.pos.y + hy, p.pos.z), _b); if (q.d < r.d) r = q; }
      if (r.d > 0.95) continue;
      wireAt(e.wire, r.s, _c, _d); const v = p.vel.x * _d.x + p.vel.y * _d.y + p.vel.z * _d.z;
      grabWire(p, e, r.s, Math.abs(v) > 0.5 ? Math.sign(v) : (Math.sin(p.yaw) * _d.x + Math.cos(p.yaw) * _d.z >= 0 ? 1 : -1)); return true;
    }
    return false;
  },
  wireTick(p, dt) {
    const d = p.suit.data; if (isWet(p)) { p.takeSuit('shorted'); return; }
    d.hits = d.hits || new Set(); p.suitHitAround(1.1, 'shock', { element: 'shock', skip: d.hits, up: 0.3, at: chest(p) });
    if ((d.zT = (d.zT || 0) - dt) <= 0) { d.zT = 0.04; p._burst('sparkle', chest(p), { count: 2, color: 0x9ff3ff, speed: 1.5 }); }
    if (d.ws <= 0.05 || d.ws >= d.wire.len - 0.05) { try { d.wireEnt?.onSparkEnd?.(p, d.ws <= 0.05 ? 0 : 1); } catch (e) {} }
  },
  exitState(p) { const d = p.suit?.data; if (d) { d.hits = null; try { d.wireEnt?.onSpark?.(p, false); } catch (e) {} } },
  action(p, input, t) {
    const d = p.suit.data, c = chest(p, _a);
    let best = null, bs = 0, bd = 5.2;
    for (const e of wiresNear(p, 12)) { if (e === d.wireEnt && p.state === 'spark') continue; const r = closestOnWire(e.wire, c, _b); if (r.d < bd && r.d > 0.3) { bd = r.d; best = e; bs = r.s; } }
    if (best) {
      lash(p, wireAt(best.wire, bs, _c, _d), 0x9ff3ff, 0.18);
      const v = p.vel.dot(_d);
      grabWire(p, best, bs, Math.abs(v) > 0.5 ? Math.sign(v) : (d.wd || 1)); p._move_('arcHop'); return true;
    }
    const foe = p.suitPick(5, 0.6, (e) => e.isActor);
    if (foe) { lash(p, suitPoint(p,foe,.6,_c), 0xfff27a, 0.18); p._hitConfirm(foe, { kind: 'shock', element: 'shock', damage: 1, from: p, dir: p.forward.clone(), pos: p.pos.clone(), status: { id: 'stun', t: 2 } }, t); return true; }
    if (p.state === 'spark') return true;
    p._burst('sparkle', chest(p), { count: 6, color: 0x9ff3ff }); p._audio('zap', { pitch: 2, volume: 0.3 });
    return true;
  },
});

// ======================================================================= 10 Lodestone
const isMetal = (c) => !!c && hasTag(c, 'metal') && !c.owner?.isActor;
defineSuit({
  id: 'lodestone', label: 'Lodestone', color: 0xd8423c, accent: 0x3c6ad8, P: 2,
  verb: 'Stick to metal walls and ceilings and walk on them',
  actionHint: 'Flip polarity: red pulls you to metal within 8 m (or metal crates to you); blue pushes you off metal in a big jump and shoves metal foes', limit: 'Only metal',
  course: 'Ceiling walks over acid, magnet-launch chains',
  gauge: (p) => (p.suit.data.pol === 'blue' ? 0 : 1),
  gain(p) { p.suit.data.pol = 'red'; },
  step(p, dt, input, w, t) {
    const d = p.suit.data; if (d.zipT > 0) d.zipT -= dt;
    const air = plainAir(p) || p.state === 'launched';
    if (((air && (intoWall(p, w, -0.3) || (d.zipT > 0 && p.wallT < 0.05))) || (plainGround(p) && intoWall(p, w, -0.8))) && isMetal(wallCol(p))) {
      d.wn.copy(p.wallN); d.crawl = { speed: 4.5, ok: isMetal, drain: 0 }; p.setState('wallcrawl'); p.vel.set(0, 0, 0); d.zipT = 0;
      p._audio('clang', { pitch: 1.4, volume: 0.5 }); p._burst('sparkle', chest(p), { count: 5, color: 0xff6a6a }); return true;
    }
    if (air && p.vel.y > -1) {
      const h = ray(p, _a.set(p.pos.x, p.pos.y + p.height - 0.05, p.pos.z), UP, 0.5 + (d.zipT > 0 ? 0.6 : 0));
      if (h && h.normal.y < -0.5 && isMetal(h.collider)) { p.pos.y = h.point.y - p.height - 0.01; p.vel.set(0, 0, 0); d.ceilSpeed = 5.5; d.zipT = 0; p.setState('ceilwalk'); p._audio('clang', { pitch: 1.2, volume: 0.5 }); return true; }
    }
    return false;
  },
  ceilingOk: (p, c) => isMetal(c), wallOk: (p, c) => isMetal(c),
  action(p, input, t) {
    const d = p.suit.data;
    const flip = () => { d.pol = d.pol === 'red' ? 'blue' : 'red'; p._audio('zap', { pitch: d.pol === 'red' ? 0.8 : 1.3, volume: 0.5 }); };
    if (d.pol === 'red') {
      // attract: metal crates to us, else us to the nearest metal surface in view
      const crate = p.suitPick(8, 0.6, (e) => (e.isProp || e.carryable) && (hasTag({ owner: e, flags: {} }, 'metal') || e.metal));
      if (crate) { const point = suitPoint(p,crate,0,_b), v = _a.copy(chest(p)).sub(point); const L = v.length(); if (crate.body?.vel) crate.body.vel.copy(v.multiplyScalar(Math.min(14, L * 2.2) / (L || 1))).setY(4); lash(p, point, 0xff5a5a, 0.2); flip(); return true; }
      const cy = camYaw(p), dirs = [[Math.sin(cy), 0.35, Math.cos(cy)], [Math.sin(p.yaw), 0.2, Math.cos(p.yaw)], [0, 1, 0], [Math.sin(cy), 0, Math.cos(cy)]];
      for (const dv of dirs) {
        const dir = _b.set(dv[0], dv[1], dv[2]).normalize(), h = ray(p, chest(p, _a), dir, 8);
        if (h && isMetal(h.collider)) {
          const v = _c.copy(h.point).sub(chest(p, _a)); const L = v.length() || 1;
          p.launch(v.multiplyScalar(Math.min(20, 8 + L * 2) / L), { lockMs: 220 }); d.zipT = 0.9;
          lash(p, h.point, 0xff5a5a, 0.25); flip(); p._move_('magnetPull'); return true;
        }
      }
      p._burst('sparkle', chest(p), { count: 6, color: 0xff6a6a }); flip(); return true;
    }
    // repel: push off nearby metal (big jump away) and shove metal foes
    let push = null;
    if (p.state === 'wallcrawl') push = _a.copy(d.wn);
    else if (p.state === 'ceilwalk') push = _a.set(0, -1, 0);
    else { const g = p.grounded && isMetal(p.groundCollider); if (g) push = _a.set(0, 1, 0); else if (p.wallT < 0.3 && isMetal(wallCol(p))) push = _a.copy(p.wallN); else { const h = ray(p, _b.copy(p.pos).setY(p.pos.y + 0.2), DOWN, 3); if (h && isMetal(h.collider)) push = _a.set(0, 1, 0); } }
    const foes = p.suitHitAround(3.2, 'push', { up: 0.6, damage: 0 }); void foes;
    if (push) {
      const v = _c.set(push.x * 12, push.y > 0.5 ? 19 : 12, push.z * 12); if (push.y < -0.5) v.set(p.vel.x, -12, p.vel.z);
      p.setState('fall'); p.launch(v, { lockMs: 120 }); p._burst('ring', p.pos, { count: 1, size: 1.6, color: 0x5a8cff }); p._move_('magnetPush');
    } else p._burst('sparkle', chest(p), { count: 6, color: 0x6a8cff });
    flip(); return true;
  },
});

// ======================================================================= 11 Umbra
const SUN = new THREE.Vector3(0.35, 1, 0.25).normalize();
export function inShade(p, x, y, z) {
  const ctx = p.ctx;
  let list = []; try { list = ctx.world?.entitiesInRadius?.(_d.set(x, y, z), 30, (e) => e && (e.shadeZone || e.lightZone) && e.alive !== false && !e.inactive) || []; } catch (e) { list = []; }
  for (const e of list) if (e.lightZone && e.lightZone(x, y, z)) return false;
  for (const e of list) if (e.shadeZone && e.shadeZone(x, y, z)) return true;
  if (ctx.clock?.isNight) return true;
  const h = ray(p, _d.set(x, y + 0.3, z), SUN, 40);
  return !!h;
}
function shadeOk(p) { const d = p.suit.data; d.shT = (d.shT || 0) + 1; if (d.shT % 3 && d.shV != null) return d.shV; d.shV = inShade(p, p.pos.x, p.pos.y, p.pos.z); return d.shV; }
defineSuit({
  id: 'umbra', label: 'Umbra', color: 0x3b2a5c, accent: 0xb48cff, P: 2,
  verb: 'In any shadow, press Action to melt into it: slide along floors and up shaded walls, under gates and through grates; sentries cannot see you',
  actionHint: 'Melt into shade / step out. Jump in shade: shade-dive to another shadow within 6 m', limit: 'Light throws you out',
  course: 'Light-and-dark puzzle halls, moving shadow platforms',
  gauge: (p) => (shadeOk(p) ? 1 : 0),
  tune(t, p) { if (p.state === 'shade') t.lowHeight = 0.32; },
  step(p, dt, input, w, t) {
    if (p.state === 'shade' && intoWall(p, w, -0.6) && inShade(p, p.pos.x - p.wallN.x * 0.5, p.pos.y + 1, p.pos.z - p.wallN.z * 0.5)) {
      const d = p.suit.data; d.wn.copy(p.wallN); d.crawl = { speed: 6, ok: () => inShade(p, p.pos.x, p.pos.y + 0.8, p.pos.z), drain: 0 }; p.setState('wallcrawl'); return true;
    }
    return false;
  },
  states: {
    shade(p, dt, input, w, t) {
      p._accelH(dt, w, 9, 70, 50, 80); if (w.mag > 0) p._faceToward(w.x, w.z, 16 * dt);
      p.vel.y = Math.min(0, p.vel.y) - t.gravityDown * dt; p.unseen = true;
      if (p.bufferT > 0) { p.bufferT = 0; shadeDive(p, t); return; }
      p._suitMove(dt, input, t);
      if (p.state !== 'shade') return;
      if (!shadeOk(p) && p.stateTime > 0.1) { ejectShade(p, t, true); return; }
      if (!p.grounded && p.vel.y < -3) { p.unseen = false; p.setState('fall'); }
    },
  },
  after(p) { if (p.state === 'wallcrawl' && !shadeOk(p)) { p.unseen = false; p._suitLeaveWall('lit'); } },
  action(p, input, t) {
    if (p.state === 'shade') { ejectShade(p, t, false); return true; }
    if (p.state === 'wallcrawl') { p.unseen = false; p._suitLeaveWall('drop'); return true; }
    if (p.grounded && shadeOk(p)) { p.setState('shade'); p.unseen = true; p._audio('whoosh', { pitch: 0.5, volume: 0.6 }); p._burst('smoke', p.pos, { count: 10, color: 0x2a1a44 }); p.model?.squash?.(0.4); p._move_('shadeMelt'); return true; }
    p._burst('sparkle', chest(p), { count: 4, color: 0xb48cff }); p._audio('ui', { pitch: 0.6, volume: 0.3 });
    return true;
  },
  land(p, impact, prev, t) { const d = p.suit.data; if (d.diving) { d.diving = false; if (shadeOk(p)) { p.setState('shade'); p.unseen = true; p._burst('smoke', p.pos, { count: 8, color: 0x2a1a44 }); return true; } } return false; },
  exitState(p) { p.unseen = false; },
});
function ejectShade(p, t, lit) {
  if (!free(p, p.pos.x, p.pos.y, p.pos.z, p.radius * 0.9, p.height - 0.1)) { if (!lit) return; }
  p.unseen = false; leap(p, 'jump', lit ? 8 : 6, t); resetAir(p, t);
  p._burst('smoke', p.pos, { count: 10, color: 0x2a1a44 }); p._audio(lit ? 'hurt' : 'whoosh', { pitch: 1.6, volume: 0.4 }); p.model?.squash?.(1.3);
}
function shadeDive(p, t) {
  const f = p.forward;
  for (const dd of [6, 5, 4, 3, 2.2]) {
    const x = p.pos.x + f.x * dd, z = p.pos.z + f.z * dd, g = ground(p, x, z, p.pos.y + 2.5, 5);
    if (g && inShade(p, x, g.y, z)) {
      const T = 0.55, dy = g.y - p.pos.y;
      p.unseen = true; p.suit.data.diving = true;
      p.vel.set(f.x * dd / T, dy / T + 0.5 * t.gravityDown * T, f.z * dd / T); p.grounded = false; p.coyoteT = 1; p.jumpCutDone = true; p.setState('jump2');
      p._burst('smoke', p.pos, { count: 8, color: 0x2a1a44 }); p._audio('whoosh', { pitch: 0.7 }); p._move_('shadeDive'); return;
    }
  }
  ejectShade(p, t, false);
}

// ======================================================================= 12 Foldling
defineSuit({
  id: 'foldling', label: 'Foldling', color: 0xf6eedd, accent: 0x2b6cff, P: 2,
  verb: 'Paper-thin: slip through thin-gap slots, ride wind at full speed, fall slowly',
  actionHint: 'Fold: in the air a fast paper plane; against a wall a flat poster that hazards pass; on the ground a paper-cut dash', limit: 'Fire burns the suit away; water makes you heavy for 5 s',
  course: 'Letterbox mazes, fan gauntlets', tags: ['thinGap'],
  tune(t, p) { const d = p.suit?.data; if (d?.soggy > 0) { t.gravityDown *= 1.15; t.jumpVel *= 0.9; return; } t.gravityDown *= 0.55; t.terminal = Math.min(t.terminal, 7.5); },
  step(p, dt, input, w, t) {
    const d = p.suit.data; if (d.soggy > 0) d.soggy -= dt;
    if (isWet(p) && !(d.soggy > 4.9)) { d.soggy = 5; if (p.state === 'plane' || p.state === 'poster') p.setState('fall'); }
    p.ext.x *= 2; p.ext.z *= 2; if (p.ext.y > 0) p.ext.y *= 1.6;
    if (p.grounded && !p._isAir(p.state)) d.planeUsed = false;
    return false;
  },
  states: {
    plane(p, dt, input, w, t) {
      const mx = input.move?.x || 0, mz = input.move?.z || 0;
      p.yaw += -mx * 2.6 * dt; const sp = 12 + mz * 3, f = p.forward;
      p.vel.set(f.x * sp, approach(p.vel.y, mz > 0.3 ? -4 : -1.3, 8 * dt), f.z * sp);
      if (p.ext.y > 0) p.vel.y = Math.max(p.vel.y, p.ext.y);
      p._suitMove(dt, input, t);
      if (p.state === 'plane' && p.wallT === 0) { p.vel.set(p.wallN.x * 2, 0, p.wallN.z * 2); p.setState('fall'); p._audio('land', { pitch: 1.8, volume: 0.4 }); }
    },
    poster(p, dt, input, w, t) {
      p.vel.set(0, 0, 0); p.unseen = true; p.yaw = Math.atan2(p.wallN.x, p.wallN.z);
      if (p.bufferT > 0) { p.unseen = false; p.wallT = 0; p._wallJump(t); return; }
      if (input.crouch?.pressed || p.stateTime > 6) { p.unseen = false; p.vel.set(p.wallN.x * 2, 0, p.wallN.z * 2); p.setState('fall'); }
    },
  },
  hurt(p, o) {
    if (o.reason === 'fire' || o.reason === 'lava') { p.takeSuit('burnt'); p.iframes = p._t.iframes; return 'immune'; }
    if (p.state === 'poster') return 'immune';
    return undefined;
  },
  action(p, input, t) {
    const d = p.suit.data;
    if (p.state === 'plane') { p.setState('fall'); p._audio('whoosh', { pitch: 1.6, volume: 0.4 }); return true; }
    if (p.state === 'poster') { p.unseen = false; p.vel.set(p.wallN.x * 2, 0, p.wallN.z * 2); p.setState('fall'); return true; }
    if (d.soggy > 0) { p._burst('splash', chest(p), { count: 4 }); return true; }
    if (p.wallT < 0.08 && wallCol(p) && !wallCol(p).owner?.isActor) {
      const n = p.wallN; p.pos.x += -n.x * 0.05; p.pos.z += -n.z * 0.05; p.setState('poster'); p._audio('land', { pitch: 2, volume: 0.4 }); p.model?.squash?.(0.6); p._move_('poster'); return true;
    }
    if (isAir(p)) { if (d.planeUsed) return false; d.planeUsed = true; p.setState('plane'); p._audio('whoosh', { pitch: 1.3 }); p._move_('paperPlane'); return true; }
    const f = heading(p, p._w); p.vel.x = f.x * 15; p.vel.z = f.z * 15; p.yaw = Math.atan2(f.x, f.z); d.hits = new Set();
    p.suitHitAround(1.6, 'slash', { at: _a.set(p.pos.x + f.x, p.pos.y + 0.6, p.pos.z + f.z), skip: d.hits, damage: 1 });
    p._audio('whoosh', { pitch: 1.9 }); p._burst('sparkle', chest(p), { count: 6, color: 0xffffff }); return true;
  },
});

// ======================================================================= 13 Thimble
defineSuit({
  id: 'thimble', label: 'Thimble', color: 0xff8ab4, accent: 0xffe066, P: 1,
  verb: 'Quarter size: fit mouse-holes and pipes; foes do not notice you. Jumps keep their full height in metres (huge for your size)',
  actionHint: 'Grow / shrink at a grow dot (or anywhere if the level allows it)', limit: 'One hit from anything; breezes become gales',
  course: 'Dollhouse rooms inside normal levels',
  gain(p) { p.suit.hits = 1; p.suit.maxHits = 1; p.suit.data.small = true; },
  tune(t, p) { if (p.suit?.data.small) { t.scale = 0.3; t.runSpeed *= 0.82; t.lowHeight = Math.min(t.lowHeight, 0.9); } },
  step(p, dt, input, w, t) { const d = p.suit.data; p.unseen = !!d.small; if (d.small) { p.ext.x *= 3; p.ext.z *= 3; } if (d.dotCd > 0) d.dotCd -= dt; return false; },
  action(p, input, t) {
    const d = p.suit.data;
    if (!suitSettings(p.ctx).freeToggle && !d.atDot) return false;
    if (!d.small || free(p, p.pos.x, p.pos.y, p.pos.z, 0.38, 1.6)) { d.small = !d.small; p._audio(d.small ? 'powerdown' : 'powerup', { pitch: d.small ? 1.6 : 1 }); p._burst('sparkle', chest(p), { count: 14, color: 0xff8ab4 }); p.model?.squash?.(1.3); }
    else { p._audio('stomp', { pitch: 0.6, volume: 0.4 }); p._shake(0.1, 100); }
    return true;
  },
  lose(p) { p.unseen = false; },
});

// ======================================================================= 14 Stomper
defineSuit({
  id: 'stomper', label: 'Stomper', color: 0x8c5ad8, accent: 0xffd23f, P: 2,
  verb: 'Double size: step over 3 m gaps, wade 2 m water, walk through brick walls and small foes; landings shake loose blocks',
  actionHint: 'Stamp: a quake ring that flips foes and collapses crumbly ground', limit: 'Doors under 4 m stop you; fragile floors break under you; slow turns',
  course: 'City-scale stomps with collapsing routes',
  tune(t) { t.scale = 2; t.runSpeed *= 0.95; t.turnRate *= 0.45; t.knockH *= 0.3; },
  step(p, dt, input, w, t) {
    const d = p.suit.data;
    if ((d.tT = (d.tT || 0) - dt) <= 0) {
      d.tT = 0.08;
      let list = []; try { list = p.ctx.world?.entitiesInRadius?.(p.pos, p.radius + 1.2, (e) => e && e.isActor && e.alive !== false && !e.dead && !e.isBoss && (e.body?.height ?? 1) < 2) || []; } catch (e) { list = []; }
      for (const e of list) { try { e.onHit({ kind: 'crush', big: true, damage: 99, from: p, dir: _a.set(e.pos.x - p.pos.x, 0.4, e.pos.z - p.pos.z).normalize().clone(), pos: p.pos.clone() }, p.ctx); } catch (err) {} }
    }
    if (p.wallT === 0) { const o = wallCol(p)?.owner; if (o && typeof o.onHit === 'function' && (o.breakable || /brick|crate|crumble|fence|cracked|block_break/.test(o.part?.type || '')) && !o._stomped) { o._stomped = true; try { o.onHit({ kind: 'crush', big: true, from: p, dir: p.forward.clone(), pos: p.pos.clone() }, p.ctx); } catch (e) {} p._shake(0.15, 120); } }
    return false;
  },
  land(p, impact, prev) {
    const g = p.body.groundCollider?.owner;
    if (g && typeof g.onHit === 'function' && (g.fragile || /crumble|fragile|cracked|thin|glass|brittle/.test(g.part?.type || ''))) { try { g.onHit({ kind: 'crush', big: true, from: p, dir: DOWN.clone(), pos: p.pos.clone() }, p.ctx); } catch (e) {} }
    if (impact > 9) { p._shake(0.25, 180); p.suitHitAround(3, 'pound', { big: true, dy: 1.5, damage: 0 }); p._dust(12, 3); }
    return false;
  },
  action(p, input, t) {
    if (!p.grounded) { p._startPound(); return true; }
    p.suitHitAround(5.5, 'pound', { big: true, up: 1.2, dy: 3 });
    let list = []; try { list = p.ctx.world?.entitiesInRadius?.(p.pos, 5.5, (e) => e && typeof e.onHit === 'function' && /crumble|fragile|cracked|brittle/.test(e.part?.type || '')) || []; } catch (e) { list = []; }
    for (const e of list) { try { e.onHit({ kind: 'crush', big: true, from: p, dir: UP.clone(), pos: p.pos.clone() }, p.ctx); } catch (err) {} }
    p._burst('ring', p.pos, { count: 1, size: 5.5, color: 0xc8a0ff }); p._dust(20, 5); p._shake(0.6, 350); p._audio('pound', { pitch: 0.6 });
    p.model?.squash?.(0.7); p.controlLock = 0.25; p.vel.x *= 0.2; p.vel.z *= 0.2; p._move_('stamp');
    try { p.ctx.stealth?.noise?.(p.pos, 18); } catch (e) {}
    return true;
  },
});

// ======================================================================= 15 Lasher
export function findLatch(p, holder = null) {
  const c = chest(p, _a), f = p.forward, R = 9;
  // hook points (parts flagged hook) first, best ahead and above
  // Search posts wide enough to admit the 2.6 m offset of a tilted ring.
  // The actual latch point still has to pass the full 9 m reach check.
  let list = []; try { list = p.ctx.world?.entitiesInRadius?.(c, R+2.6, (e) => e && (e.hookPoint || e.suitTags?.includes?.('hook')) && e.alive !== false && !e.inactive) || []; } catch (e) { list = []; }
  let best = null, bs = -Infinity;
  const frame = p.ctx.worldRef?.gravity?.inFrame;
  if (holder) holder.hook = null;
  for (const e of list) {
    const live = typeof e.hookPoint === 'function';
    const hp = live ? _b.copy(e.hookPoint(_b)) : e.hookPoint?.isVector3 ? _b.copy(e.hookPoint) : _b.set(e.pos.x, e.pos.y + 2, e.pos.z);
    if (frame) hp.applyQuaternion(frame.inv);
    const dx = hp.x - c.x, dy = hp.y - c.y, dz = hp.z - c.z, L = Math.hypot(dx, dy, dz); if (L > R || dy < 0.5) continue;
    const sc = (dx * f.x + dz * f.z) / (L || 1) + dy / R - L / R * 0.5;
    if (sc > bs) { bs = sc; best = hp.clone(); if (holder) holder.hook = live ? e : null; }
  }
  if (best) return best;
  // any ceiling, bough or beam ahead and above
  for (const [fa, up] of [[0.55, 0.85], [0.3, 0.95], [0.8, 0.6], [0, 1]]) {
    const dir = _b.set(f.x * fa, up, f.z * fa).normalize(), h = ray(p, c, dir, R);
    if (h && h.normal.y < 0.2 && !h.collider?.owner?.isActor) return h.point.clone();
  }
  return null;
}
defineSuit({
  id: 'lasher', label: 'Lasher', color: 0x4caf50, accent: 0x8a5a2e, P: 1, aspects: ['nature'],
  verb: 'Vine arm: latch any ceiling, bough or hook point within 9 m and swing with real pendulum physics; hold Action to reel in, Crouch to reel out',
  actionHint: 'Lash: latch (in the air it picks the best point ahead); on the ground it yanks a foe or pickup to you', limit: 'Needs something overhead; the vine burns in flame',
  course: 'Canopy swing-lines with no floor',
  action(p, input, t) {
    const d = p.suit.data;
    if (p.state === 'swing') { d.anchor = null; p.vel.y = Math.max(p.vel.y, 0) + 5; p.jumpCutDone = true; p.setState('jump3'); return true; }
    if (!isAir(p)) {
      const e = p.suitPick(9, 0.75, (e) => (e.isActor && !e.isBoss) || reachableItem(p,e));
      if (e) {
        const tip=suitPoint(p,e,.6,_b), start=chest(p,_a), dir=_c.subVectors(tip,start);
        const hit=ray(p,start,dir,dir.length()-.05);
        const owner=hit&&(hit.collider.original||hit.collider).owner;
        // Match Gecko's solid obstruction rule. Jump-through platforms
        // stay permeable, and a target's own collision hull is a valid hit.
        if(hit&&owner!==e){
          lash(p, hit.point, 0x5ec85a, 0.25);
          p._audio('whoosh', { pitch: 1.4 });return true;
        }
        lash(p, tip, 0x5ec85a, 0.25);
        if (typeof e.collect === 'function') grabItem(p,e);
        else p._hitConfirm(e, { kind: 'yank', damage: 0.5, from: p, dir: p.forward.clone().negate(), knock: -9, pos: p.pos.clone() }, t);
        p._audio('whoosh', { pitch: 1.4 }); return true;
      }
    }
    const A = findLatch(p, d);
    if (!A) { lash(p, _b.copy(chest(p)).addScaledVector(p.forward, 4).setY(p.pos.y + 4), 0x5ec85a, 0.2); p._audio('whoosh', { pitch: 1.1, volume: 0.4 }); return true; }
    d.len = clamp(A.distanceTo(chest(p, _a)), 2, 9); d.maxLen = 10;
    const frame = p.ctx.worldRef?.gravity?.inFrame;
    d.anchor = frame ? A.applyQuaternion(frame.q) : A;
    if (!isAir(p)) { p.vel.y = 7; p.grounded = false; p.body.grounded = false; p.pos.y += 0.05; }
    p.setState('swing'); resetAir(p, t); p._audio('whoosh', { pitch: 0.9 }); p._audio('kick', { pitch: 1.4, volume: 0.4 }); p._move_('lash');
    return true;
  },
  hurt(p, o) { if (p.state === 'swing' && (o.reason === 'fire' || o.reason === 'lava')) { p.suit.data.anchor = null; p.setState('fall'); } return undefined; },
});

// ======================================================================= 16 Fizzrocket
defineSuit({
  id: 'fizzrocket', label: 'Fizzrocket', color: 0xff3a6a, accent: 0x7fe0ff, P: 1,
  verb: 'Hold Action to shake up (1 s), release to rocket up to 12 m: hold a direction to aim, Jump held = steep, Crouch held = flat; bounce off walls and keep going',
  actionHint: 'Launch (ground or air, one per air time; a stomp or landing refills it)', limit: 'You cannot stop mid-flight except against a wall',
  course: 'Cannon-less cannon courses, wall-bounce shafts',
  gain(p) { p.suit.data.ready = true; },
  gauge: (p) => { const d = p.suit.data; return p.state === 'shake' ? Math.min(1, d.shake || 0) : d.ready ? 1 : 0; },
  bounce(p) { p.suit.data.ready = true; },
  step(p, dt, input, w, t) { if (p.grounded && !p._isAir(p.state) && p.state !== 'rocket') p.suit.data.ready = true; return false; },
  action(p, input, t) { const d = p.suit.data; if (!d.ready || p.state === 'rocket') return p.state === 'rocket'; d.shake = 0; p.setState('shake'); p._audio('bubble', { pitch: 1.4, volume: 0.5 }); return true; },
  states: {
    shake(p, dt, input, w, t) {
      const d = p.suit.data; d.shake = Math.min(1.2, d.shake + dt);
      if ((d.fzT = (d.fzT || 0) - dt) <= 0) { d.fzT = 0.05; p._burst('bubble', chest(p), { count: 2, speed: 1.5 + d.shake * 2 }); }
      if (w.mag > 0.2) p._faceToward(w.x, w.z, 10 * dt);
      p.vel.x *= Math.exp(-8 * dt); p.vel.z *= Math.exp(-8 * dt);
      p.vel.y = isAir(p) ? Math.max(p.vel.y - t.gravityDown * 0.35 * dt, -3) : Math.min(0, p.vel.y);
      if (!input.action?.held) {
        if (d.shake < 0.3) { p.setState(p.grounded ? 'idle' : 'fall'); return; }
        const el = input.jump?.held ? 1.05 : input.crouch?.held ? 0.08 : 0.42, f = p.forward;
        d.rdir = new THREE.Vector3(f.x * Math.cos(el), Math.sin(el), f.z * Math.cos(el)); d.base = Math.atan2(f.x, f.z);
        d.rleft = 12 * Math.min(1, d.shake); d.hits = new Set(); d.ready = false;
        p.grounded = false; p.body.grounded = false; p.pos.y += 0.05; p.setState('rocket');
        p._audio('pop', { pitch: 0.8 }); p._audio('whoosh', { pitch: 0.7 }); p._burst('ring', p.pos, { count: 1, size: 1.4, color: 0xff9ab8 }); p._shake(0.15, 120); p._move_('fizzLaunch');
        return;
      }
      p._suitMove(dt, input, t);
    },
    rocket(p, dt, input, w, t) {
      const d = p.suit.data, R = d.rdir;
      // steer up to 15 degrees off the launch heading
      const mx = input.move?.x || 0; if (Math.abs(mx) > 0.2) { const a = Math.atan2(R.x, R.z) - mx * 1.6 * dt; const off = clamp(a - d.base, -0.26, 0.26), na = d.base + off, hl = Math.hypot(R.x, R.z); R.x = Math.sin(na) * hl; R.z = Math.cos(na) * hl; }
      p.vel.copy(R).multiplyScalar(24); p.yaw = Math.atan2(R.x, R.z);
      p.suitHitAround(1.3, 'dash', { skip: d.hits, at: chest(p), up: 0.3 });
      if ((d.fzT = (d.fzT || 0) - dt) <= 0) { d.fzT = 0.025; p._burst('bubble', p.pos, { count: 2, speed: 1 }); }
      p._suitMove(dt, input, t);
      if (p.state !== 'rocket') return;
      d.rleft -= 24 * dt;
      if (p.wallT === 0) { // bounce: reflect the horizontal heading off the wall, crack what breaks
        const o = wallCol(p)?.owner; if (o && typeof o.onHit === 'function' && !d.hits.has(o)) { d.hits.add(o); try { o.onHit({ kind: 'crush', big: true, from: p, dir: R.clone(), pos: p.pos.clone() }, p.ctx); } catch (e) {} }
        const n = p.wallN, dn = R.x * n.x + R.z * n.z; if (dn < 0) { R.x -= 2 * dn * n.x; R.z -= 2 * dn * n.z; d.base = Math.atan2(R.x, R.z); }
        p._audio('bounce', { pitch: 1.2 }); p._burst('star', chest(p), { count: 4 }); d.rleft = Math.max(d.rleft, 3);
      }
      if (p.body.hitCeiling && R.y > 0) R.y = -R.y * 0.5;
      if (d.rleft <= 0) { p.vel.multiplyScalar(0.55); p.jumpCutDone = true; p.setState('fall'); }
    },
  },
  land(p, impact, prev) { if (prev === 'rocket') { p.suit.data.ready = true; p._dust(8, 2.5); } return false; },
});

// ======================================================================= 17 Tick-Tock
const TT_N = 200, TT_DT = 0.02; // 4 s at 50 Hz
defineSuit({
  id: 'ticktock', label: 'Tick-Tock', color: 0xd9b84a, accent: 0x4ad9c8, P: 2, aspects: ['time'],
  verb: 'A ghost trail shows where you were 4 s ago',
  actionHint: 'Rewind: snap back to the ghost with the speed you had. Hold Action first to drop an echo that replays your last 4 s once (it presses plates and can be stood on)', limit: '6 s cooldown; no rewind across a checkpoint',
  course: 'One-player two-person puzzles; escape, then return',
  gain(p) { const d = p.suit.data; d.buf = []; d.acc = 0; d.cd = 0; d.cp = p.ctx.game?.checkpoint || null; },
  gauge: (p) => { const d = p.suit.data; return d.cd > 0 ? 1 - d.cd / 6 : Math.min(1, (d.buf?.length || 0) / TT_N); },
  step(p, dt, input, w, t) {
    const d = p.suit.data; if (d.cd > 0) d.cd -= dt;
    // Never run a collision step in the departure frame after a rewind.
    if (d.recalled) { d.recalled = false; return true; }
    if ((p.ctx.game?.checkpoint || null) !== d.cp) { d.cp = p.ctx.game?.checkpoint || null; d.buf.length = 0; }
    d.acc += dt;
    while (d.acc >= TT_DT) { d.acc -= TT_DT; d.buf.push(remember(p, true)); if (d.buf.length > TT_N) d.buf.shift(); }
    return false;
  },
  hold(p, dt, input, t) {
    const d = p.suit.data; if (d.pressT == null) return;
    if ((p.ctx.game?.checkpoint || null) !== d.cp) { d.pressT = null; d.echoed = false; return; }
    if (input.action?.held) { d.pressT += dt; if (d.pressT > 0.4 && !d.echoed) { d.echoed = true; dropEcho(p); } return; }
    if (!d.echoed) rewind(p, t);
    d.pressT = null; d.echoed = false;
  },
  action(p) { const d = p.suit.data; if (d.cd > 0) { p._audio('ui', { pitch: 0.5, volume: 0.3 }); return true; } d.pressT = 0; d.echoed = false; return true; },
  lose(p) { for (const q of p.suitPropsOf('tt_echo')) q.remove(); },
});
function rewind(p, t) {
  const d = p.suit.data; if (d.buf.length < 25) return;
  if (!returnTo(p, d.buf[0], {leaving: () => p._burst('sparkle', chest(p), { count: 16, color: 0x4ad9c8 })})) {
    p._audio('stomp', { pitch: .6, volume: .4 }); return;
  }
  d.buf.length = 0; d.cd = 6; d.recalled = true;
  p._audio('warp', { pitch: 0.8 }); p._audio('ui', { pitch: 0.5 }); p._burst('ring', chest(p), { count: 1, size: 1.6, color: 0x4ad9c8 }); p.model?.squash?.(1.3); p._move_('rewind');
}
function dropEcho(p) {
  const d = p.suit.data; if (d.buf.length < 25) return;
  const path = d.buf.slice(); d.cd = 6;
  for (const q of p.suitPropsOf('tt_echo')) q.remove();
  const g = new THREE.Group(), m = glowMat(p, 0x7ff2e2, 0.45);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.8, 4, 10), m); body.position.y = 0.8; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 9), m); head.position.y = 1.55; g.add(head);
  const pr = p.suitProp({ type: 'tt_echo', pos: path[0].pos, basis: path[0].q, yaw: path[0].yaw, life: path.length * TT_DT + 0.6, mesh: g, presses: true,
    colliders: [{ shape: 'box', half: [0.4, 0.4], h: 1.5, flags: { solid: true, echo: true } }],
    onTick(q, dt) {
      const i = Math.min(path.length - 1, Math.floor(q.t / TT_DT)), s = path[i];
      const delta = _a.subVectors(s.pos, q.pos);
      // A replay can contain a warp. Never launch riders across that gap.
      if (delta.lengthSq() > 25) delta.set(0, 0, 0);
      for (const c of q.colliders) c.vel?.copy(delta).divideScalar(Math.max(1e-3, dt));
      if (q.sample === s) return;
      q.sample = s; q.pos.copy(s.pos); q.mesh.position.copy(q.pos);
      q.yaw = s.yaw; q.setBasis(s.q);
      p.ctx.world?._refreshOwner?.(q);
    } });
  pr.presses = true;
  _a.copy(pr.pos);
  const frame = p.ctx.worldRef?.gravity?.inFrame;
  if (frame) _a.applyQuaternion(frame.inv);
  p._audio('warp', { pitch: 1.3 }); p._burst('sparkle', _a, { count: 14, color: 0x7ff2e2 }); p._move_('echo');
}

// ======================================================================= 18 Twinling
defineSuit({
  id: 'twinling', label: 'Twinling', color: 0xc0c8ff, accent: 0xff7ad9, P: 3,
  verb: 'A mirror twin copies your moves across a mirror line (placed by the maker, or dropped by you); the twin presses plates and its spins hit',
  actionHint: 'Swap places with your twin. Hold Action to drop the mirror line here', limit: 'If either twin is hit you lose the suit; walls stop the twin (it waits until it can follow)',
  course: 'Symmetric rooms with asymmetric hazards',
  gain(p) { const d = p.suit.data; d.mirror = nearestMirror(p) || makeMirror(p); twinMake(p); },
  lose(p) { for (const q of p.suitPropsOf('twin')) q.remove(); for (const q of p.suitPropsOf('twin_line')) q.remove(); },
  hold(p, dt, input) {
    const d = p.suit.data; if (d.pressT == null) return;
    if (input.action?.held) { d.pressT += dt; if (d.pressT > 0.4 && !d.dropped) { d.dropped = true; d.mirror = makeMirror(p); twinMake(p); p._audio('warp', { pitch: 1.4 }); } return; }
    if (!d.dropped) twinSwap(p);
    d.pressT = null; d.dropped = false;
  },
  action(p) { p.suit.data.pressT = 0; p.suit.data.dropped = false; return true; },
  step(p, dt) {
    const d = p.suit.data, tw = d.twin; if (!tw?.alive) { twinMake(p); return false; }
    const M = localMirror(p);
    if (!M) { tw.synced = false; return false; }
    const k = (p.pos.x - M.x) * M.nx + (p.pos.z - M.z) * M.nz;
    const tx = p.pos.x - 2 * k * M.nx, tz = p.pos.z - 2 * k * M.nz, ty = p.pos.y;
    tw.synced = free(p, tx, ty, tz, .35, 1.5);
    if (!tw.synced) return false;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), fk = fx * M.nx + fz * M.nz;
    tw.yaw = Math.atan2(fx - 2 * fk * M.nx, fz - 2 * fk * M.nz);
    const basis = p.ctx.worldRef?.gravity?.inFrame?.q || TWIN_ID;
    tw.pos.set(tx, ty, tz).applyQuaternion(basis);
    tw.mesh.position.copy(tw.pos); tw.setBasis(basis);
    p.ctx.world?._refreshOwner?.(tw);
    // the twin's spins / pounds hit
    if (p.isSpinning || p.state === 'poundLand') { tw.hits = tw.hits || new Set(); p.suitHitAround(1.4, p.isSpinning ? 'spin' : 'pound', { at: _a.set(tx, ty + 0.5, tz), skip: tw.hits }); } else tw.hits = null;
    // the twin is hit: hazards or foes touching it
    let hit = false;
    try { const L = p.ctx.world?.overlapCylinder?.(_a.set(tx, ty + 0.1, tz), 0.4, 1.4, MASK.ALL, { out: [] }) || []; for (const c of L) if (c.flags?.hazard && c.owner !== tw) { hit = true; break; } } catch (e) {}
    if (!hit) { let foes = []; try { foes = p.ctx.world?.entitiesInRadius?.(_a.set(tx, ty, tz), 0.9, (e) => e && e.isActor && e.alive !== false && !e.dead && !(e.frozenT > 0)) || []; } catch (e) {} if (foes.length && !p.isSpinning) hit = true; }
    if (hit && p.iframes <= 0) { p._burst('poof', _a.set(tx, ty + 0.8, tz), { count: 12 }); p.takeSuit('hit'); p.iframes = p._t.iframes; }
    return false;
  },
});
const TWIN_ID = new THREE.Quaternion();
function localMirror(p) {
  const M = p.suit.data.mirror, frame = p.ctx.worldRef?.gravity?.inFrame;
  if (M.owner) {
    if (M.owner.inactive || M.owner.alive === false) return null;
    const line = M.owner.mirrorLine();
    M.point.set(line.x, M.owner.pos.y, line.z);
    if (M.owner._motionTilt || M.owner._colTilt)
      M.normal.set(0, 0, 1).applyQuaternion(materialRotation(M.owner, M.rotation));
    else M.normal.set(line.nx, 0, line.nz);
  }
  const point = _a.copy(M.point), normal = _b.copy(M.normal);
  if (frame) { point.applyQuaternion(frame.inv); normal.applyQuaternion(frame.inv); }
  const length = Math.hypot(normal.x, normal.z);
  // If a turn has made the mirror horizontal, a reflection at the
  // player's own height has no solution. Wait for a new line or turn.
  if (length < 1e-5) return null;
  M.x = point.x; M.z = point.z; M.nx = normal.x / length; M.nz = normal.z / length;
  return M;
}
function nearestMirror(p) {
  let list = []; try { list = p.ctx.world?.entitiesInRadius?.(p.pos, 60, (e) => e && e.mirrorLine && e.alive !== false && !e.inactive) || []; } catch (e) {}
  if (!list.length) return null;
  const {pos} = remember(p);
  let owner = null, bd = Infinity;
  for (const e of list) { const dd = e.pos.distanceToSquared(pos); if (dd < bd) { bd = dd; owner = e; } }
  return owner && { owner, point: new THREE.Vector3(), normal: new THREE.Vector3(), rotation: new THREE.Quaternion() };
}
function makeMirror(p) {
  const {pos, q, yaw} = remember(p);
  const normal = p.forward.clone().applyQuaternion(q), point = pos.addScaledVector(normal, 1.2);
  for (const q of p.suitPropsOf('twin_line')) q.remove();
  const g = new THREE.Group(), m = glowMat(p, 0xd8c8ff, 0.35);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), m); plane.position.y = 1.5; g.add(plane);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(6, 0.06, 0.06), glowMat(p, 0xffffff, 0.9)); bar.position.y = 0.03; g.add(bar);
  p.suitProp({ type: 'twin_line', pos: point, yaw, basis: q, life: 1e9, mesh: g });
  return {point, normal};
}
function twinMake(p) {
  const d = p.suit.data; for (const q of p.suitPropsOf('twin')) q.remove();
  const g = new THREE.Group(); let model = null;
  try { const PM = p.model?.constructor; if (PM) { model = new PM(p.ctx.kit, {}); model.setHeroLook?.(p.model?.look?.hero || null); model.setSuit?.('twinling'); model.setOpacity?.(0.75); g.add(model.root); } } catch (e) { model = null; }
  const tw = p.suitProp({ type: 'twin', pos: p.pos, life: 1e9, mesh: g, presses: true, colliders: [{ shape: 'box', half: [0.35, 0.35], h: 1.5, flags: { solid: false, sensor: true, twin: true } }],
    onTick(q, dt) { q.mesh.position.copy(q.pos); if (model) { const fp = q._fp || (q._fp = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null, climbPhase: 0 }); fp.pos.copy(q.pos); fp.vel.copy(p.vel); if (p.gravityFrame) fp.vel.applyQuaternion(p.gravityFrame.inv); fp.yaw = q.yaw; fp.state = p.state; fp.stateTime = p.stateTime; fp.grounded = p.grounded; fp.poundPhase = p.poundPhase; model.update(dt, fp); model.root.position.set(0, 0, 0); model.root.rotation.y = 0; model.setOpacity?.(q.synced === false ? 0.35 : 0.75); } },
    onEnd() { try { model?.dispose?.(); } catch (e) {} } });
  tw.presses = true; d.twin = tw; return tw;
}
function twinSwap(p) {
  const tw = p.suit.data.twin; if (!tw?.alive) return;
  const M = localMirror(p), frame = p.ctx.worldRef?.gravity?.inFrame;
  const target = _b.copy(tw.pos); if (frame) target.applyQuaternion(frame.inv);
  if (!M || !tw.synced || !free(p, target.x, target.y, target.z, p.radius * 0.9, p.height - 0.1)) { p._audio('stomp', { pitch: 0.6, volume: 0.4 }); return; }
  const vk = p.vel.x * M.nx + p.vel.z * M.nz;
  p._burst('sparkle', chest(p), { count: 10, color: 0xd8c8ff });
  p.pos.copy(target); p.vel.x -= 2 * vk * M.nx; p.vel.z -= 2 * vk * M.nz; p.yaw = tw.yaw; p._apiMoved = true; p._dropContacts();
  p._burst('sparkle', chest(p), { count: 10, color: 0xff7ad9 }); p._audio('warp', { pitch: 1.2 }); p.model?.squash?.(1.2); p._move_('twinSwap');
}

// ======================================================================= 19 Lilyhop
defineSuit({
  id: 'lilyhop', label: 'Lilyhop', color: 0x5ad86a, accent: 0xffd23f, P: 1, aspects: ['water'],
  verb: 'Swim 1.6x faster with dolphin leaps out of the water; skip across water 3 times (hold Jump for high, steerable bounds); hops are 30% higher for 3 s after leaving water',
  actionHint: 'Hold on land to charge a leap. Release toward a pond to skim it, or press in the air to splash down', limit: 'Runs a little slower when dry',
  course: 'Pond-to-pond arcs; floating water blobs',
  tune(t, p) {
    t.swimSpeed *= 1.6; t.swimAccel *= 1.5; t.swimDash *= 1.25; t.breachVy *= 1.35; t.breachSpeed *= 0.8; t.blobExitSpeed *= 1.2;
    if (!(p.suit?.data.wetT > 0) && p.state !== 'swim') t.runSpeed *= 0.9;
  },
  gauge: (p) => { const d = p.suit.data; return p.state === 'coil' ? Math.min(1, (d.charge || 0) / 0.8) : d.wetT > 0 ? d.wetT / 3 : null; },
  step(p, dt, input, w, t) {
    const d = p.suit.data;
    if (p.state === 'swim') { d.wetT = 3; d.skips = 0; if (d.splash) { d.splash = false; splashWave(p); } }
    else if (d.wetT > 0) d.wetT -= dt;
    if (p.grounded && !p._isAir(p.state) && !p.water) { d.skips = 0; d.splash = false; }
    // skip across water when running fast onto its surface
    if (!d.splash && plainAir(p) && p.vel.y < 0 && p.hSpeed > 6.5 && (d.skips || 0) < 3) {
      const W = p.ctx.world?.waterAt?.(_a.set(p.pos.x, p.pos.y - 0.3, p.pos.z), 0.5), sy = W && W.mode !== 'blob' ? W.surfaceY : NaN;
      if (Number.isFinite(sy) && p.pos.y - sy < 0.25 && p.pos.y - sy > -0.4) {
        d.skips = (d.skips || 0) + 1;
        const bound = input.jump?.held;
        if (bound && w.mag > 0.1) {
          const speed = Math.min(14, p.hSpeed + 1.5);
          const dir = _b.set(p.vel.x, 0, p.vel.z).normalize().lerp(_c.set(w.x, 0, w.z), 0.32).normalize();
          p.vel.x = dir.x * speed; p.vel.z = dir.z * speed;
        }
        p.pos.y = sy + 0.02; p.vel.y = (bound ? 10.5 : 7.5) - d.skips; d.wetT = 3; p.setState('jump'); p.jumpCutDone = true;
        p._burst('splash', _b.set(p.pos.x, sy, p.pos.z), { count: 10, speed: 2.5 }); p._burst('ring', _b, { count: 1, size: 1 }); p._audio('splash', { pitch: 1.4 + d.skips * 0.1, volume: 0.6 }); p._move_('waterSkip');
      }
    }
    return false;
  },
  jump(p, kind) { if (p.suit.data.wetT > 0 && kind !== 'sideflip') p.vel.y *= 1.14; },
  states: {
    coil(p, dt, input, w, t) {
      const d = p.suit.data; d.charge = Math.min(0.8, (d.charge || 0) + dt);
      const tier = Math.floor(d.charge * 2.5);
      if (tier > (d.tier || 0)) {
        p._audio('pop', {pitch:1 + 0.25 * tier, volume:0.4});
        p._burst('ring', p.pos, {count:1, size:0.6 + 0.3 * tier, color:0x92ec66});
      }
      d.tier = tier;
      p._accelH(dt, w, 1, 20, 30, 40); if (w.mag > 0) p._faceToward(w.x, w.z, 8 * dt);
      p.vel.y = Math.min(0, p.vel.y) - t.gravityDown * dt;
      if (!input.action?.held) {
        const k = 0.45 + 0.55 * (d.charge / 0.8), f = p.forward; d.charge = 0; d.tier = 0;
        p.vel.set(f.x * 13 * k, 0, f.z * 13 * k); leap(p, 'longjump', 9 + 6 * k, t); resetAir(p, t);
        p._audio('jump2', { pitch: 0.9 }); p._dust(8, 2); p.model?.squash?.(1.4); p._move_('lilyLeap'); return;
      }
      p._suitMove(dt, input, t);
    },
  },
  action(p, input, t) {
    const d = p.suit.data;
    if (isAir(p) && p.state !== 'pound') { const W = ray(p, _a.copy(p.pos), DOWN, 12); const wat = p.ctx.world?.waterAt?.(_b.set(p.pos.x, p.pos.y - (W ? W.dist : 8), p.pos.z), 12); if (wat || !W) { d.splash = true; p._startPound(); return true; } return false; }
    if (plainGround(p)) { d.charge = 0; p.setState('coil'); return true; }
    return false;
  },
});
function splashWave(p) {
  p._burst('splash', chest(p), { count: 30, speed: 6 }); p._burst('ring', _a.copy(p.pos).setY(p.waterSurface ?? p.pos.y), { count: 1, size: 4, color: 0xbff4ff }); p._audio('splash', { pitch: 0.7 }); p._shake(0.2, 150);
  let list = []; try { list = p.ctx.world?.entitiesInRadius?.(p.pos, 5, (e) => e && e !== p && e.alive !== false) || []; } catch (e) {}
  for (const e of list) {
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, L = Math.hypot(dx, dz) || 1;
    const v = e.body?.vel || e.vel; if (v?.isVector3 && !e.isActor) { v.x += dx / L * 6; v.z += dz / L * 6; v.y += 3; }
    if (e.isActor && typeof e.onHit === 'function') { try { e.onHit({ kind: 'water', element: 'water', damage: 0, from: p, dir: _b.set(dx / L, 0.4, dz / L).clone(), pos: p.pos.clone(), status: { id: 'stun', t: 1.5 } }, p.ctx); } catch (err) {} }
  }
  p._move_('splashPound');
}

// ======================================================================= 20 Nimbus
defineSuit({
  id: 'nimbus', label: 'Nimbus', color: 0xeaf4ff, accent: 0x7fb2ff, P: 1, aspects: ['air'],
  verb: 'Fall slowly; puff up to 3 cloud platforms in mid-air, refilled on real ground',
  actionHint: 'Puff: a cloud under your feet for 4 s (3 at most)', limit: 'Wind blows your clouds along; no puffing under low ceilings',
  course: 'Open-sky gaps where the player builds the route',
  gain(p) { p.suit.data.puffs = 3; },
  tune(t) { t.gravityDown *= 0.62; t.terminal = Math.min(t.terminal, 10); },
  gauge: (p) => (p.suit.data.puffs ?? 3) / 3,
  step(p, dt, input, w, t) { const d = p.suit.data; if (d.puffs==null || (p.grounded && !p._isAir(p.state) && !p.groundCollider?.owner?.isSuitProp)) d.puffs = 3; return false; },
  action(p, input, t) {
    const d = p.suit.data;
    if (!isAir(p)) return false;
    if (!(d.puffs > 0)) { p._burst('smoke', p.pos, { count: 4, color: 0xffffff }); p._audio('ui', { pitch: 0.5, volume: 0.3 }); return true; }
    const up = ray(p, _a.set(p.pos.x, p.pos.y + p.height * 0.5, p.pos.z), UP, 2 - p.height * 0.5 + p.height * 0.5);
    if (up && up.dist < 0.6) { p._audio('stomp', { pitch: 0.6, volume: 0.3 }); return true; }
    d.puffs--;
    const alive = p.suitPropsOf('cloud'); if (alive.length >= 3) alive[0].remove();
    const g = new THREE.Group(), mw = mat(p, 0xffffff), mb = mat(p, 0xe2ecff);
    for (const [x, y, z, r] of [[0, 0, 0, 0.62], [0.6, -0.05, 0.1, 0.48], [-0.6, -0.05, -0.1, 0.5], [0.15, 0.05, 0.55, 0.42], [-0.2, 0, -0.55, 0.45], [0.45, 0.02, -0.4, 0.38], [-0.45, 0.02, 0.42, 0.38]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), y < 0 ? mb : mw); s.position.set(x, y - 0.18, z); s.scale.y = 0.62; g.add(s); }
    const wv = p.ctx.weather?.windVec;
    p.suitProp({ type: 'cloud', tags: ['cloud'], pos: _b.set(p.pos.x, p.pos.y - 0.04, p.pos.z), life: 4, mesh: g, colliders: [{ shape: 'cyl', radius: 0.95, h: 0.35, offset: [0, -0.35, 0], flags: { solid: true, oneWay: true } }],
      onTick(q, dt) {
        q.mesh.scale.setScalar(Math.min(1, q.t * 6));
        if (!wv) return;
        const wind = _a.set(wv.x, 0, wv.z).projectOnPlane(q.up).multiplyScalar(.4);
        for (const c of q.colliders) c.vel?.copy(wind);
        if (!wind.lengthSq()) return;
        q.pos.addScaledVector(wind, dt); q.mesh.position.copy(q.pos);
        p.ctx.world?._refreshOwner?.(q);
      } });
    p.vel.y = Math.max(p.vel.y, 0); p._audio('whoosh', { pitch: 1.6, volume: 0.5 }); p._burst('smoke', p.pos, { count: 8, color: 0xffffff }); p._move_('cloudPuff');
    return true;
  },
});

// ======================================================================= 21 Pillbug
defineSuit({
  id: 'pillbug', label: 'Pillbug', color: 0x6f7f96, accent: 0xffb84d, P: 1,
  verb: 'Curl into a rolling ball with real momentum: slopes speed you up, walls bounce you, bumpers fling you',
  actionHint: 'Curl / uncurl. In the air, hold to rev a drop-dash that bursts on landing', limit: 'Slow to get going on flat ground; no weapons while curled',
  course: 'Pinball tables, half-pipes, roll tracks',
  gauge: (p) => (p.state === 'curl' ? clamp(p.hSpeed / 22, 0, 1) : null),
  tune(t, p) { if (p.state === 'curl') t.lowHeight = 0.9; },
  hold(p, dt, input) { const d = p.suit.data; if (p.state === 'curl' && isAir(p) && input.action?.held && d.revOk) { d.rev = Math.min(0.6, (d.rev || 0) + dt); if ((d.rvT = (d.rvT || 0) - dt) <= 0) { d.rvT = 0.06; p._burst('dust', p.pos, { count: 1 }); p._audio('ui', { pitch: 1 + d.rev, volume: 0.15 }); } } },
  action(p, input, t) {
    const d = p.suit.data;
    if (p.state === 'curl') {
      if (isAir(p)) { d.revOk = true; d.rev = 0; return true; }
      p.setState(p.hSpeed > 0.5 ? 'run' : 'idle'); p._audio('kick', { pitch: 1.2, volume: 0.5 }); p.model?.squash?.(1.2); return true;
    }
    if (BUSY.has(p.state) && p.state !== 'hurt') return false;
    p.setState('curl'); d.hits = new Set(); d.rev = 0; d.revOk = false; p._audio('kick', { pitch: 0.8, volume: 0.6 }); p.model?.squash?.(0.7); p._move_('curl');
    return true;
  },
  states: {
    curl(p, dt, input, w, t) {
      const d = p.suit.data, n = p.groundNormal, air = !p.grounded;
      if (!air) {
        const ice = !!(p.groundCollider?.flags?.ice);
        // gravity along the slope + input push (slow on flats) + rolling friction
        const hn = Math.hypot(n.x, n.z); if (hn > 0.02) { const k = t.gravityDown * 0.9 * hn; p.vel.x += n.x / hn * k * dt; p.vel.z += n.z / hn * k * dt; }
        if (w.mag > 0) { p.vel.x += w.x * 7 * w.mag * dt; p.vel.z += w.z * 7 * w.mag * dt; }
        const sp = p.hSpeed, fr = ice ? 0.2 : 1.6; if (sp > 1e-3) { const ns = Math.max(0, sp - fr * dt); p.vel.x *= ns / sp; p.vel.z *= ns / sp; }
        const s2 = p.hSpeed; if (s2 > 24) { p.vel.x *= 24 / s2; p.vel.z *= 24 / s2; }
        p.vel.y = Math.min(p.vel.y, 0);
        if (p.bufferT > 0) { p.bufferT = 0; leap(p, 'curl', 13, t); p.setState('curl'); p.grounded = false; p._audio('jump', { pitch: 0.8 }); }
        if (d.rev > 0.15 && d.landed) { const f = heading(p, w), b = 10 + d.rev * 14; p.vel.x = f.x * b; p.vel.z = f.z * b; d.rev = 0; p._dust(14, 4); p._audio('whoosh', { pitch: 0.6 }); p._shake(0.15, 120); p._move_('dropDash'); }
        d.landed = false; d.revOk = false;
      } else {
        p.vel.y = Math.max(p.vel.y - t.gravityDown * dt, -t.terminal);
        if (w.mag > 0) { p.vel.x += w.x * 5 * dt; p.vel.z += w.z * 5 * dt; }
      }
      if (p.hSpeed > 0.5) p.yaw = angleApproach(p.yaw, Math.atan2(p.vel.x, p.vel.z), 10 * dt);
      if (p.hSpeed > 8) { p.suitHitAround(1.0, 'roll', { skip: d.hits, up: 0.5 }); } else d.hits.clear();
      const pre = _a.copy(p.vel);
      p._suitMove(dt, input, t);
      if (p.state !== 'curl') return;
      if (p.wallT === 0) { const into = pre.x * p.wallN.x + pre.z * p.wallN.z; if (into < -2) { p.vel.x = pre.x - 1.7 * into * p.wallN.x; p.vel.z = pre.z - 1.7 * into * p.wallN.z; p._audio('bounce', { pitch: 1.1, volume: 0.4 }); } }
      if (p.grounded) p._dustTick(dt, 0.08, 1);
      if ((p._rollSndT = (p._rollSndT || 0) - dt) <= 0 && p.grounded) { p._rollSndT = 0.15; p._audio('land', { pitch: 1 + p.hSpeed * 0.04, volume: 0.06 }); }
    },
  },
  land(p, impact, prev) { if (prev === 'curl') { const d = p.suit.data; d.landed = true; p.setState('curl'); p.grounded = true; p._dust(4, 2); return true; } return false; },
  bounce(p) { if (p.state !== 'curl') return; },
  hurt(p, o) { if (p.state === 'curl' && o.from && p.hSpeed > 8) { const f = o.from.isVector3 ? o.from : null; if (f && f.y > p.pos.y + 0.9) return 'immune'; } return undefined; },
});

// ======================================================================= 22 Thornvine
const isPlant = (c) => !!c && hasTag(c, 'plant') && !c.owner?.isActor;
function soilOk(p) { return suitSettings(p.ctx).soilAnywhere || hasTag(p.groundCollider, 'soil') || hasTag(p.groundCollider, 'soft'); }
defineSuit({
  id: 'thornvine', label: 'Thornvine', color: 0x2f8f3a, accent: 0xe0407a, P: 2, aspects: ['nature'],
  verb: 'Climb any plant or bramble freely; walk on bramble unharmed',
  actionHint: 'Sow: on soil, grow a climbable vine pillar (hold to grow it taller, up to 6 m); facing a wall, a vine ladder up it. 3 growths at a time', limit: 'Needs soil (or a level that allows it anywhere)',
  course: 'Gardens where the maker hides soil spots',
  gauge: (p) => 1 - p.suitPropsOf('vine').length / 3,
  step(p, dt, input, w, t) {
    const d = p.suit.data;
    d.soil=soilOk(p);
    if (((plainAir(p) && intoWall(p, w, -0.3)) || (plainGround(p) && intoWall(p, w, -0.8))) && isPlant(wallCol(p))) {
      d.wn.copy(p.wallN); d.crawl = { speed: 4.2, ok: isPlant, drain: 0 }; p.setState('wallcrawl'); p.vel.set(0, 0, 0); p._audio('kick', { pitch: 1.2, volume: 0.3 }); return true;
    }
    return false;
  },
  hurt: (p, o) => (o.reason === 'thorn' || o.reason === 'bramble' || (o.reason === 'spike' && isPlant(p.groundCollider)) ? 'immune' : undefined),
  hold(p, dt, input) { const d = p.suit.data; if (d.grow) { if (input.action?.held && d.grow.h < 6) d.grow.h = Math.min(6, d.grow.h + dt * 5); else if (!input.action?.held || d.grow.h >= 6) { const g = d.grow; d.grow = null; plantVine(p, g); } } },
  action(p, input, t) {
    const d = p.suit.data;
    if (!plainGround(p)) return false;
    if (!soilOk(p)) { p._burst('dust', p.pos, { count: 4 }); p._audio('ui', { pitch: 0.5, volume: 0.3 }); p.ctx.game?.toast?.('Needs soil'); return true; }
    const f = p.forward, h = ray(p, chest(p, _a), f, 1.6);
    if (h && Math.abs(h.normal.y) < 0.4) { plantVine(p, { ladder: true, pt: h.point.clone(), n: h.normal.clone(), h: 6 }); return true; }
    d.grow = { h: 3.5, pt: new THREE.Vector3(p.pos.x + f.x * 1.3, p.pos.y, p.pos.z + f.z * 1.3),
      basis: p.ctx.worldRef?.gravity?.inFrame?.q || new THREE.Quaternion() };
    p._audio('pop', { pitch: 0.7 }); p._dust(6, 1.5, d.grow.pt);
    return true;
  },
});
function plantVine(p, g) {
  const alive = p.suitPropsOf('vine'); if (alive.length >= 3) alive[0].remove();
  const green = mat(p, 0x2f8f3a), leaf = mat(p, 0x5ec85a), bloom = mat(p, 0xe0407a);
  const grp = new THREE.Group();
  if (g.ladder) {
    const n = g.n; const hl = Math.hypot(n.x, n.z) || 1, nx = n.x / hl, nz = n.z / hl, yaw = Math.atan2(nx, nz);
    const top = ground(p, g.pt.x - nx * 0.5, g.pt.z - nz * 0.5, p.pos.y + 12, 12); const H = top ? clamp(top.y - p.pos.y, 1.5, 12) : 6;
    for (const sx of [-0.35, 0.35]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, H, 6), green); s.position.set(sx, H / 2, 0); grp.add(s); }
    for (let y = 0.4; y < H; y += 0.45) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), green); r.rotation.z = Math.PI / 2; r.position.set(0, y, 0); grp.add(r); const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 4), (y * 7 | 0) % 5 ? leaf : bloom); l.scale.set(1, 0.5, 1.4); l.position.set(((y * 13) % 1) - 0.5, y + 0.1, 0.05); grp.add(l); }
    const pos = new THREE.Vector3(g.pt.x + nx * 0.06, p.pos.y, g.pt.z + nz * 0.06);
    p.suitProp({ type: 'vine', tags: ['plant'], pos, yaw, life: 90, mesh: grp, colliders: [{ shape: 'box', half: [0.45, 0.12], h: H, flags: { solid: false, climb: 'ladder' }, climb: 'ladder', standoff: 0.42 }],
      onTick(q) { q.mesh.scale.y = Math.min(1, q.t * 3); } });
  } else {
    const H = g.h;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, H, 8), green); stem.position.y = H / 2; grp.add(stem);
    for (let y = 0.5; y < H; y += 0.5) { const a = y * 2.4; const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), leaf); l.scale.set(1.5, 0.4, 0.8); l.position.set(Math.cos(a) * 0.32, y, Math.sin(a) * 0.32); l.rotation.y = -a; grp.add(l); }
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), bloom); top.position.y = H + 0.1; top.scale.y = 0.6; grp.add(top);
    // The seed belongs to its original patch of soil, even if gravity
    // turns while Action is held. Hit tests still use the current frame.
    const scene = g.pt.applyQuaternion(g.basis).clone(), frame = p.ctx.worldRef?.gravity?.inFrame;
    if (frame) g.pt.applyQuaternion(frame.inv);
    p.suitProp({ type: 'vine', tags: ['plant'], pos: scene, basis: g.basis, life: 90, mesh: grp, colliders: [{ shape: 'cyl', radius: 0.32, h: H, flags: { solid: true, climb: 'pole' }, climb: 'pole', standoff: 0.55 }, { shape: 'cyl', radius: 0.5, h: 0.2, offset: [0, H, 0], flags: { solid: true } }],
      onTick(q) { q.mesh.scale.y = Math.min(1, q.t * 2.5); } });
    p.suitHitAround(1.2, 'root', { at: g.pt, damage: 0, status: { id: 'rooted', t: 3 } });
  }
  p._audio('pop', { pitch: 0.9 }); p._audio('whoosh', { pitch: 0.8, volume: 0.4 }); p._dust(8, 2, g.pt); p._move_('sowVine');
}

// ======================================================================= 23 Echo Bell
defineSuit({
  id: 'echobell', label: 'Echo Bell', color: 0xc9a0ff, accent: 0xffd23f, P: 2, aspects: ['sound'],
  verb: 'A ping every 3 s outlines hidden blocks and foes, even through walls',
  actionHint: 'Ring: an 8 m pulse that makes hidden and phase blocks solid for 4 s, shatters glass and stuns foes', limit: 'Loud: every sentry within 20 m hears it',
  course: 'Invisible-path rooms, glass mazes',
  gauge: (p) => 1 - Math.max(0, p.suit.data.cd || 0) / 0.8,
  step(p, dt) {
    const d = p.suit.data; if (d.cd > 0) d.cd -= dt;
    if ((d.pingT = (d.pingT ?? 1) - dt) <= 0) { d.pingT = 3;d.resonance=.2; echo(p, 16, false); }
    if (d.rev?.length) for (let i = d.rev.length - 1; i >= 0; i--) { const r = d.rev[i]; r.t -= dt; if (r.t <= 0) { d.rev.splice(i, 1); try { p.ctx.worldRef?.setEntityActive?.(r.e, false, { fx: true }); } catch (e) {} } }
    return false;
  },
  lose(p) { const d = p.suit?.data; for (const r of d?.rev || []) { try { p.ctx.worldRef?.setEntityActive?.(r.e, false, { fx: true }); } catch (e) {} } },
  action(p) {
    const d = p.suit.data; if (d.cd > 0) return true;
    d.cd = 0.8; echo(p, 8, true); p._move_('bellRing');
    return true;
  },
});
function echo(p, R, ring) {
  p._burst('ring', chest(p), { count: 1, size: R * (ring ? 1 : 0.35), color: 0xd8b8ff });
  p._audio(ring ? 'bell' : 'ui', { pitch: ring ? 1 : 2.2, volume: ring ? 0.9 : 0.15 });
  let list = []; try { list = p.ctx.world?.entitiesInRadius?.(p.pos, R, (e) => e && e !== p && e.alive !== false) || []; } catch (e) {}
  // hidden ($hidden / inactive) parts are skipped by entitiesInRadius: scan the entity list for them
  const hidden = []; try { for (const e of p.ctx.entities || []) if (e?.inactive && e.pos && e.pos.distanceTo(p.pos) < R && (e.part?.props?.$hidden || e.echoReveal)) hidden.push(e); } catch (e) {}
  for (const e of list.concat(hidden)) {
    const at = _a.set(e.pos.x, e.pos.y + (e.centerY ?? 0.6), e.pos.z);
    if (!ring) { if (e.isActor || e.echoHidden || e.inactive) p._burst('sparkle', at, { count: 3, color: e.isActor ? 0xff8a8a : 0xd8b8ff, speed: 0.3 }); continue; }
    if (typeof e.onEchoRing === 'function') { try { e.onEchoRing(p); } catch (err) {} continue; }
    if (e.inactive && e.part?.props?.$hidden && e.echoReveal !== false) { try { p.ctx.worldRef?.setEntityActive?.(e, true, { fx: true }); (p.suit.data.rev ||= []).push({ e, t: 4 }); } catch (err) {} continue; }
    if (/glass|crystal_wall|pane/.test(e.part?.type || '') && typeof e.onHit === 'function') { try { e.onHit({ kind: 'crush', big: true, sonic: true, from: p, pos: p.pos.clone() }, p.ctx); } catch (err) {} continue; }
    if (e.isActor && typeof e.onHit === 'function') { try { e.onHit({ kind: 'stun', damage: 0, knock: 3, from: p, dir: _b.set(e.pos.x - p.pos.x, 0.3, e.pos.z - p.pos.z).normalize().clone(), pos: p.pos.clone(), status: { id: 'stun', t: 2 }, source: { suit: 'echobell' } }, p.ctx); } catch (err) {} }
  }
  if (ring) { try { p.ctx.stealth?.noise?.(p.pos, 20); } catch (e) {} }
}

// ======================================================================= 24 Orbit
defineSuit({
  id: 'orbit', label: 'Orbit', color: 0x2a2a6a, accent: 0x9ff3ff, P: 2, aspects: ['gravity'],
  verb: 'Personal gravity: flip between floor and ceiling. In open sky you fall up for 12 m, then flip back',
  actionHint: 'Flip gravity (once per landing)', limit: 'Pickups and foes keep normal gravity; open sky is deadly',
  course: 'Ceiling runs, alternating-spike corridors',
  gauge: (p) => (p.suit.data.flipUsed ? 0 : 1),
  ceilingOk: () => true,
  ceilJump(p, t) { p.vel.y = -t.jumpVel * 0.95; p.setState('ofall'); p.suit.data.flipY = p.pos.y; p._audio('jump', { pitch: 1.1 }); return true; },
  ceilEdge(p) { p.setState('ofall'); p.vel.y = 0; p.suit.data.flipY = p.pos.y; return true; },
  step(p, dt, input, w, t) { const d = p.suit.data; if (p.grounded && !p._isAir(p.state) && p.state !== 'ceilwalk') d.flipUsed = false; if (p.state === 'ceilwalk') d.flipUsed = false; return false; },
  action(p, input, t) {
    const d = p.suit.data;
    if (p.state === 'ceilwalk' || p.state === 'ofall') { d.flipUsed = true; p.vel.y = -3; p.setState('fall'); p._audio('warp', { pitch: 0.7 }); p._burst('ring', chest(p), { count: 1, size: 1.4, color: 0x9ff3ff }); p._move_('gravityFlip'); return true; }
    if (d.flipUsed || BUSY.has(p.state)) return d.flipUsed;
    d.flipUsed = true; d.flipY = p.pos.y; p.vel.y = 3; p.grounded = false; p.body.grounded = false; p.pos.y += 0.05;
    p.setState('ofall'); p._audio('warp', { pitch: 1.3 }); p._burst('ring', chest(p), { count: 1, size: 1.4, color: 0x9ff3ff }); p.model?.squash?.(1.2); p._move_('gravityFlip');
    return true;
  },
});

export { SUITS };
export const SUIT_LIST = () => Object.values(SUITS);
// W4-INT: the 24 built-in suits (defined in this file), whatever franchise suits register later or lack a `franchise` tag.
export const BUILTIN_SUIT_IDS = SUIT_IDS.filter((id) => !_PRE_IDS.has(id));
