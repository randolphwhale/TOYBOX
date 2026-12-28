// W3-25 Hide & Sneak (stream W3-creatures). ctx.stealth = createStealth(ctx) (built + ticked by World: registered system, phase 'post').
//
// Viewers: any entity with `vision` ({range, fov} or true) on itself, its def or part.props.vision. When stealth is enabled
// (settings.stealth, or any stealth part such as a hiding barrel / alarm bell / sentry tower calls ctx.stealth.enable()),
// every enemy without one gets a default cone (10 m, 100 deg). Opt out per enemy with `vision: false` / props.vision = false.
// States: calm -> curious ('?', walks to the noise / last glimpse) -> alert ('!', full chase). Suspicion fills faster when
// close, slower when the player crouches or stands in a bush. Vision cones render as floor decals tinted by state.
// Viewers register on ctx.events 'entitySpawned' (and a rescan when enable() turns stealth on). Targeting: teams.js's
// ctx.targetProvider asks stealth.gate(e) first:
//   undefined = no opinion (normal targeting), null = no target (calm / player hidden), object = decoy at a point.
// Noise: stealth.noise(pos, radius) (player running / hard landings / ground pounds, thrown props landing, gunfire and
//   explosions through combat.js). Hiding spots: player.mounted.isHideSpot (barrel: mountable, hides the player) or a bush
//   (stealth.inBush(entity) each substep while overlapping). Hidden players are invisible unless an alert viewer saw them hide.
// Events: ctx.events 'stealth' {entity, state, prev}. Helpers for parts: alertsNear(pos, r), alertAll(pos, r, point).
// Sneak attacks: player hits on viewers that are not alert do x2.5 damage ("SNEAK!") via the ctx.hitHooks entry 'stealth'.
// Also exports makeIcons(): pooled head-icons ('?', '!', hearts 'h0'..'h3', 'heart', 'zz', '$', 't:any text').
import { isOff, isOn } from '../game/systemsRecord.js';
import { fillFit } from '../gfx/signText.js';
import * as THREE from 'three';
import { MASK } from '../core/constants.js';

// ------------------------------------------------------------------ head icons (canvas sprites, cached per key)
const SMAT = new Map();
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function heartPath(g, cx, cy, s) {
  g.beginPath(); g.moveTo(cx, cy + s * 0.9);
  g.bezierCurveTo(cx - s * 1.25, cy + s * 0.05, cx - s * 0.95, cy - s * 0.95, cx, cy - s * 0.35);
  g.bezierCurveTo(cx + s * 0.95, cy - s * 0.95, cx + s * 1.25, cy + s * 0.05, cx, cy + s * 0.9); g.closePath();
}
function makeTex(key) {
  if (typeof document === 'undefined') return null;
  let c; try { c = document.createElement('canvas'); } catch (e) { return null; }
  const g = c.getContext?.('2d'); if (!g) return null;
  let aspect = 1;
  const badge = (fill, glyph, ink, fs = 92) => {
    c.width = c.height = 128;
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.arc(66, 68, 54, 0, 7); g.fill();
    g.fillStyle = fill; g.strokeStyle = '#222233'; g.lineWidth = 8; g.beginPath(); g.arc(64, 62, 52, 0, 7); g.fill(); g.stroke();
    g.fillStyle = ink; g.font = `900 ${fs}px Arial Black, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, 64, 66);
  };
  if (key === '?') badge('#ffd23f', '?', '#3a2600');
  else if (key === '!') badge('#ff3b3b', '!', '#ffffff');
  else if (key === '$') badge('#ffc61a', '$', '#5a3a00', 80);
  else if (key === 'zz') badge('#8a7cff', 'zz', '#ffffff', 58);
  else if (key === 'heart') {
    c.width = c.height = 128;
    heartPath(g, 64, 66, 50); g.fillStyle = '#ff5fa2'; g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(46, 48, 10, 0, 7); g.fill();
  } else if (/^h[0-3]$/.test(key)) {
    const n = +key[1]; c.width = 256; c.height = 96; aspect = 256 / 96;
    g.fillStyle = 'rgba(30,20,40,0.55)'; rr(g, 6, 8, 244, 80, 36); g.fill();
    for (let i = 0; i < 3; i++) {
      heartPath(g, 52 + i * 76, 50, 27);
      g.fillStyle = i < n ? '#ff5fa2' : 'rgba(255,255,255,0.18)'; g.fill();
      g.lineWidth = 6; g.strokeStyle = i < n ? '#ffffff' : 'rgba(255,190,220,0.9)'; g.stroke();
    }
  } else if (key.startsWith('t:') || key.startsWith('n:')) {
    const text = key.slice(2), name = key[0] === 'n';
    c.width = 512; c.height = 96; aspect = 512 / 96;
    g.font = `900 ${name ? 46 : 54}px Arial Black, Arial, sans-serif`;
    const w = Math.min(500, g.measureText(text).width + 48);
    g.fillStyle = name ? 'rgba(40,20,50,0.62)' : '#ffe14d'; rr(g, 256 - w / 2, 10, w, 76, 34); g.fill();
    if (!name) { g.lineWidth = 7; g.strokeStyle = '#222233'; g.stroke(); }
    g.fillStyle = name ? '#ffffff' : '#2a1a00'; g.textAlign = 'center'; g.textBaseline = 'middle'; fillFit(g, text, 256, 51, 480, { size: name ? 46 : 54, min: 22, weight: 900, family: 'Arial Black, Arial, sans-serif' }); // fx_signs: shrink then "…" (was squashed by maxWidth)
  } else return null;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.aspect = aspect;
  return tex;
}
export function iconMat(key) {
  if (SMAT.has(key)) return SMAT.get(key);
  const tex = makeTex(key);
  const m = tex ? new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }) : null;
  if (m) m.userData.aspect = tex.userData.aspect || 1;
  if (SMAT.size > 200) SMAT.clear(); // text icons are dynamic: keep the cache bounded
  SMAT.set(key, m); return m;
}
// One sprite per entity, parented to entity.object3D (removed with it). show(e, key, dur = Infinity|seconds, size)
export function makeIcons() {
  const live = new Map();
  const api = {
    show(e, key, dur = 1.5, size = 0.7) {
      if (!e?.object3D || e.alive === false) return;
      const m = iconMat(key); if (!m) return;
      let r = live.get(e);
      if (!r) { const sp = new THREE.Sprite(m); sp.renderOrder = 999; sp.userData.noClone = true; e.object3D.add(sp); r = { sp, key: null, t: 0, life: 0, size }; live.set(e, r); }
      if (r.key !== key) { r.sp.material = m; r.t = 0; }
      r.key = key; r.life = dur; r.size = size; r.sp.visible = true;
    },
    hide(e) { const r = live.get(e); if (r) { r.sp.visible = false; r.key = null; } },
    keyOf(e) { return live.get(e)?.key ?? null; },
    update(dt) {
      for (const [e, r] of live) {
        if (e.alive === false || e.dead || !e.object3D || r.sp.parent !== e.object3D) { r.sp.parent?.remove(r.sp); live.delete(e); continue; }
        if (!r.key) continue;
        if (r.life !== Infinity) { r.life -= dt; if (r.life <= 0) { r.sp.visible = false; r.key = null; continue; } }
        r.t += dt;
        const pop = r.t < 0.3 ? 0.35 + (r.t / 0.3) * 0.65 + Math.sin(r.t * 30) * 0.18 * (1 - r.t / 0.3) : 1 + Math.sin(r.t * 5) * 0.03;
        const fade = r.life !== Infinity && r.life < 0.2 ? r.life / 0.2 : 1;
        const s = e.scale || { x: 1, y: 1 }, h = (e.iconH ?? e.body?.height ?? 1.2) + 0.5 + r.size * 0.3;
        const asp = r.sp.material.userData.aspect || 1, k = r.size * pop * fade;
        r.sp.position.set(0, h / (s.y || 1) + Math.sin(r.t * 3) * 0.04, 0);
        r.sp.scale.set((k * asp) / (s.x || 1), k / (s.y || 1), 1);
      }
    },
    dispose() { for (const [, r] of live) r.sp.parent?.remove(r.sp); live.clear(); },
  };
  return api;
}

// ------------------------------------------------------------------ vision cone decals (shared geometry / materials)
const CONE_G = new Map(), RIM_G = new Map(); let CONE_M = null;
function coneGeo(fovDeg, rim) {
  const k = Math.round(fovDeg); const map = rim ? RIM_G : CONE_G; let g = map.get(k);
  if (!g) {
    const f = (k * Math.PI) / 180, start = -Math.PI / 2 - f / 2;
    g = rim ? new THREE.RingGeometry(0.93, 1, 28, 1, start, f) : new THREE.CircleGeometry(1, 28, start, f);
    g.rotateX(-Math.PI / 2); g.userData.shared = true; map.set(k, g);
  }
  return g;
}
const STATE_COL = { calm: 0xffe066, curious: 0xff9a1f, alert: 0xff3030 };
function coneMats() {
  if (CONE_M) return CONE_M;
  CONE_M = {};
  for (const s in STATE_COL) {
    const base = { color: STATE_COL[s], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide };
    CONE_M[s] = new THREE.MeshBasicMaterial({ ...base, opacity: s === 'calm' ? 0.2 : s === 'curious' ? 0.24 : 0.14 });
    CONE_M[s + 'Rim'] = new THREE.MeshBasicMaterial({ ...base, opacity: 0.7 });
  }
  return CONE_M;
}

const DEFAULT_VISION = { range: 10, fov: 100 };
const _v = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
const ZERO = new THREE.Vector3();

export function createStealth(ctx) {
  const stopped = isOff(ctx.settings, 'stealth'); // Systems & displays: hideouts, bells and guards stay, but nobody has to be sneaked past
  const viewers = [], shadows = new Set();
  // Actor callbacks can run in a temporary gravity frame. Suspicion and
  // last-seen positions outlive that frame and must stay in world space.
  const world = pos => {
    const gravity = ctx.worldRef?.gravity;
    return gravity?.inFrame && gravity.localVectors.has(pos) ? pos.clone().applyQuaternion(gravity.inFrame.q) : pos;
  };
  const suspended = e => e._borrowed || e._borrowGrace > ctx.time;
  const icons = makeIcons();
  let checkRR = 0, wasGrounded = true, lastVy = 0, runT = 0, propT = 0, hiddenPrev = false, bushT = -1, bushE = null;
  const S = {
    enabled: !stopped && (!!ctx.settings?.stealth || isOn(ctx.settings, 'stealth')),
    viewers, icons,
    enable() { if (!S.enabled && !stopped) { S.enabled = true; S._rescan = true; } },
    // ---------------------------------------------------------------- registration
    consider(e) {
      if (!e || e._w3st || e.isPal || e.isProjectile || e.isProp) return;
      let v = e.vision ?? e.part?.props?.vision ?? e.def?.vision;
      if (v === false || v === 'none') return;
      if (v == null || v === '') { if (!(S.enabled && e.isEnemy && e.isActor && !e.isBoss && !e.def?.boss)) return; v = DEFAULT_VISION; }
      if (v === true) v = DEFAULT_VISION;
      const range = Math.max(2, +v.range || DEFAULT_VISION.range), fov = Math.max(10, Math.min(360, +v.fov || DEFAULT_VISION.fov));
      e.vision = { range, fov };
      e._w3st = { state: 'calm', sus: 0, point: new THREE.Vector3().copy(e.pos), lostT: 0, curT: 0, checkT: Math.random() * 0.1, vis: false, lastVisT: -9, sawHide: false, cone: null, rim: null, decoy: null };
      viewers.push(e);
    },
    // ---------------------------------------------------------------- hiding
    inBush(bush) { bushT = ctx.time; bushE = bush; },
    hideSpot() { const p = ctx.player; return p && !p.dead && p.mounted?.isHideSpot ? p.mounted : null; },
    inBushNow() { const p = ctx.player; return !!p && !p.dead && ctx.time - bushT < 0.08 && (p.hSpeed ?? 0) < 4.5 && !p.mounted; },
    setShadow(source, inside) { if (inside) shadows.add(source); else shadows.delete(source); },
    obscured() { return shadows.size > 0 || !!ctx.player?.unseen; },
    playerHidden() { return !!S.hideSpot() || S.inBushNow() || S.obscured(); },
    // ---------------------------------------------------------------- queries for AI (teams.js composes these onto plr())
    gate(e) {
      const st = e._w3st;
      const p = ctx.player;
      if (!p || p.dead) return undefined;
      const hidden = S.playerHidden();
      if (!st) return hidden ? null : undefined;
      if (st.state === 'alert') {
        if (hidden && !st.sawHide) return S._decoy(st);
        return undefined;
      }
      if (st.state === 'curious') return S._decoy(st);
      return null;
    },
    _decoy(st) {
      if (!st.decoy) st.decoy = { pos: st.point, dead: false, alive: true, yaw: 0, vel: ZERO, height: 1.6, radius: 0.4, isDecoy: true, hurt() { return false; }, bounce() {} };
      const frame = ctx.worldRef?.gravity?.inFrame;
      const d = st.decoy;
      if (frame) {
        d.local ??= new THREE.Vector3();
        d.pos = d.local.copy(st.point).applyQuaternion(frame.inv);
      } else d.pos = st.point;
      return d;
    },
    stateOf(e) { return e?._w3st?.state ?? null; },
    aware(e) { return !e?._w3st || e._w3st.state === 'alert'; },
    alertsNear(pos, r) {
      const origin = world(pos); let n = 0;
      for (const e of viewers) if (!suspended(e) && e._w3st.state === 'alert' && e.alive !== false && !e.dead && !e.inactive && world(e.pos).distanceToSquared(origin) < r * r) n++;
      return n;
    },
    alertAll(pos, r, point) {
      const origin = world(pos), target = point && world(point);
      for (const e of viewers) if (!suspended(e) && e.alive !== false && !e.dead && !e.inactive && world(e.pos).distanceToSquared(origin) < r * r) {
        const st = e._w3st; if (target) st.point.copy(target); st.lostT = 0;
        if (st.state !== 'alert') S._set(e, 'alert');
      }
    },
    alert(e, point) { const st = e?._w3st; if (!st || suspended(e)) return; if (point) st.point.copy(world(point)); st.lostT = 0; st.sus = 1; if (st.state !== 'alert') S._set(e, 'alert'); },
    // ---------------------------------------------------------------- noise
    noise(pos, r = 8, o = {}) {
      if (!pos || !viewers.length) return;
      const p = pos.isVector3 ? pos : _o.set(pos[0] ?? pos.x, pos[1] ?? pos.y, pos[2] ?? pos.z);
      const origin = world(p); let heard = false;
      for (const e of viewers) {
        if (e.alive === false || e.dead || e.dying || e.inactive || suspended(e)) continue;
        const st = e._w3st; const d2 = world(e.pos).distanceToSquared(origin); if (d2 > r * r) continue;
        heard = true;
        if (st.state === 'alert') { if (o.fromPlayer !== false && !S.playerHidden()) { st.point.copy(origin); st.lostT = Math.max(0, st.lostT - 1); } continue; }
        st.point.copy(origin); st.curT = 0; st.sus = Math.min(0.95, Math.max(st.sus, 0.45) + 0.2);
        if (st.state !== 'curious') S._set(e, 'curious');
      }
      if (heard && o.ring !== false) { try { ctx.particles?.burst('ring', p.clone ? p.clone() : p, { size: Math.min(3, r * 0.22), color: 0xfff2a8, life: 0.5 }); } catch (e) {} }
    },
    // ---------------------------------------------------------------- hits (ctx.hitHooks entry 'stealth', registered below)
    preHit(e, hit) {
      const st = e._w3st; if (!st || !hit) return hit;
      const pl = ctx.player, fromP = hit.from === pl || hit.from?.isPlayer || hit.owner === pl;
      if (fromP && st.state !== 'alert' && Number.isFinite(hit.damage ?? 1) && !e.isBoss) {
        icons.show(e, 't:SNEAK x2.5', 0.9, 0.55);
        try { ctx.particles?.burst('star', e.pos.clone().setY(e.pos.y + (e.body?.height ?? 1)), { count: 8, color: 0xffe14d }); ctx.audio?.play('star', { pos: e.pos, pitch: 1.5, volume: 0.5 }); } catch (err) {}
        return { ...hit, damage: (hit.damage ?? 1) * 2.5, sneak: true };
      }
      return hit;
    },
    postHit(e, hit) {
      const st = e._w3st; if (!st || e.dead || e.dying) return;
      const pl = ctx.player;
      const src = hit?.from?.pos?.isVector3 ? hit.from.pos : pl?.pos;
      if (src) S.alert(e, src);
      if (!hit?.quiet) S.noise(e.pos, 6, { ring: false });
    },
    // ---------------------------------------------------------------- state machine
    _set(e, s) {
      const st = e._w3st, prev = st.state; if (prev === s) return;
      st.state = s; st.curT = 0;
      if (s === 'alert') {
        st.sus = 1; st.lostT = 0; icons.show(e, '!', Infinity, 0.75);
        try {
          e.showAlert?.(0.7); e.poke?.(0.35);
          if (e.body?.grounded && e.body.vel && !(e.frozenT > 0)) {
            const vel = e.body.vel, gravity = ctx.worldRef?.gravity;
            const axis = _v.set(0, 1, 0);
            if (e.gravityFrame) axis.applyQuaternion(e.gravityFrame.q);
            if (gravity?.inFrame && gravity.localVectors.has(vel)) axis.applyQuaternion(gravity.inFrame.inv);
            vel.addScaledVector(axis, Math.max(0, 5 - vel.dot(axis))); e.body.grounded = false;
          }
          ctx.audio?.play('whistle', { pos: world(e.pos), pitch: 1.3, volume: 0.6 });
        } catch (err) {}
      } else if (s === 'curious') { icons.show(e, '?', Infinity, 0.65); try { ctx.audio?.play('ui', { pos: e.pos, pitch: 0.7, volume: 0.4 }); } catch (err) {} }
      else { st.sawHide = false; icons.hide(e); }
      try { ctx.events?.emit?.('stealth', { entity: e, state: s, prev }); } catch (err) {}
    },
    _canSee(e, st) {
      const p = ctx.player; if (!p || p.dead || !p.pos) return false;
      if (p.mounted?.isSpectatorBooth || S.obscured() || e.visionDisabled || e.inactive) return false;
      const spot = S.hideSpot();
      const v = e.vision; let range = v.range;
      const crouch = p.state === 'crouch' || p.state === 'crouchIdle' || p.state === 'crawl' || p.state === 'tiptoe' || (ctx.input?.crouch?.held && p.grounded);
      if (crouch) range *= 0.65;
      // Trace the ray in the collision world's frame. Measure the cone in
      // the sentry's frame, where forward and local height are defined.
      const eyeH = e.eyeH ?? (e.body?.height ?? 1) * 0.85;
      _o.set(0, eyeH, 0); if (e.gravityFrame) _o.applyQuaternion(e.gravityFrame.q);
      _d.set(0, .9, 0); if (p.gravityFrame) _d.applyQuaternion(p.gravityFrame.q);
      _o.add(e.pos); _d.add(p.pos).sub(_o);
      _v.copy(_d); if (e.gravityFrame) _v.applyQuaternion(e.gravityFrame.inv);
      const dx = _v.x, dz = _v.z, d = Math.hypot(dx, dz);
      if (d > range || Math.abs(_v.y - .1) > 4 + eyeH * 0.5) return false;
      if (spot && !(st.state === 'alert' && st.sawHide)) return false;
      if (S.inBushNow() && !(d < 2.2 && st.state === 'alert')) return false;
      if (d > 0.8 && v.fov < 359) {
        const yaw = e.visionYaw ?? e.yaw ?? 0; const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const c = (dx * fx + dz * fz) / d; if (c < Math.cos((v.fov * Math.PI) / 360)) return false;
      }
      const L = _d.length(); if (L < 0.01) return true; _d.divideScalar(L);
      let hit = null; try { hit = ctx.world?.raycast?.(_o, _d, L, MASK.SOLID); } catch (err) { hit = null; }
      if (hit && hit.dist < L - 0.4) { const ow = hit.collider?.owner; if (ow !== e && ow !== p.mounted && ow !== p) return false; }
      st._d = d / range;
      return true;
    },
    update(dt) {
      const p = ctx.player;
      if (S._rescan) { S._rescan = false; for (const e of ctx.entities || []) if (e.alive !== false) S.consider(e); }
      // ---- player noise
      if (p && !p.dead && p.pos && !p.mounted) {
        const g = !!p.grounded, sp = p.hSpeed ?? 0;
        if (g && !wasGrounded && lastVy < -11) S.noise(p.pos, Math.min(13, 6 + (-lastVy - 11) * 0.45));
        if (g && p.state === 'poundLand' && p.stateTime < dt * 1.5) S.noise(p.pos, 12);
        if (g && sp > 7.3) { runT -= dt; if (runT <= 0) { runT = 0.45; S.noise(p.pos, 5.5 + (sp - 7.3) * 0.4, { ring: false }); } } else runT = 0;
        wasGrounded = g; lastVy = p.vel?.y ?? 0;
      }
      // ---- thrown props landing (throwables make noise)
      if (viewers.length && (propT -= dt) <= 0) {
        propT = 0.08;
        for (const e of ctx.entities) {
          if (!e.isProp || e.alive === false) continue;
          if (e.thrownT > 0 && e.body?.grounded && !e._nz) { e._nz = true; S.noise(e.pos, 9, { fromPlayer: false }); }
          else if (!(e.thrownT > 0)) e._nz = false;
        }
      }
      // ---- hide transitions: alert viewers that saw you a moment ago know where you went
      const hidden = S.playerHidden();
      if (hidden && !hiddenPrev) {
        for (const e of viewers) { const st = e._w3st; if (st.state === 'alert' && ctx.time - st.lastVisT < 0.9 && S.hideSpot()) st.sawHide = true; }
      }
      hiddenPrev = hidden;
      // ---- viewers
      let k = 0;
      for (let i = 0; i < viewers.length; i++) {
        const e = viewers[i];
        if (e.alive === false || e.dead || e.dying || e.inactive) {
          const st = e._w3st;
          if (st.cone) st.cone.visible = st.rim.visible = false;
          // Timed respawns retain their record and cone, without carrying
          // the previous life's target or alarm into the next appearance.
          if (e.alive !== false && (e.inactive || e.respawnMode === 'seconds')) {
            viewers[k++] = e;
            st.vis = false; st.sus = 0; st.checkT = 0; st.lastVisT = -9;
            if (st.state !== 'calm') S._set(e, 'calm');
          }
          continue;
        }
        viewers[k++] = e;
        const st = e._w3st;
        // The awareness system runs separately from an enemy's own AI.
        // Freeze its memory and remove the cone while steering that body.
        if(suspended(e)){
          st.suspended=true;st.vis=false;st.checkT=0;
          icons.hide(e);S._cone(e,st,true);
          continue;
        }
        if(st.suspended){
          st.suspended=false;
          if(st.state==='alert')icons.show(e,'!',Infinity,.75);
          if(st.state==='curious')icons.show(e,'?',Infinity,.65);
        }
        const far = !p?.pos || e._act === 2 || e.pos.distanceToSquared(p.pos) > 45 * 45;
        if (!far) {
          st.checkT -= dt;
          if (st.checkT <= 0) {
            st.checkT = 0.1;
            st.vis = e.frozenT > 0 ? false : S._canSee(e, st);
            if (st.vis) { st.lastVisT = ctx.time; st.point.copy(p.pos); }
            const crouch = ctx.input?.crouch?.held;
            const rate = (1.1 + 3.2 * (1 - Math.min(1, st._d ?? 1))) * (crouch ? 0.55 : 1) * ((p?.hSpeed ?? 0) > 7 ? 1.35 : 1);
            if (st.state === 'calm') {
              if (st.vis) { st.sus += 0.1 * rate; if (st.sus >= 1) S._set(e, 'alert'); else if (st.sus > 0.3) S._set(e, 'curious'); }
              else st.sus = Math.max(0, st.sus - 0.03);
            } else if (st.state === 'curious') {
              if (st.vis) { st.sus += 0.1 * rate * 1.3; st.curT = 0; if (st.sus >= 1) S._set(e, 'alert'); }
              else st.sus = Math.max(0.2, st.sus - 0.012);
            } else if (st.state === 'alert') {
              if (st.vis) st.lostT = 0;
              // found the hider: an alert viewer that saw you hide pops you out of the barrel
              if (st.sawHide) { const spot = S.hideSpot(); if (spot && e.pos.distanceTo(spot.pos) < (e.body?.radius ?? 0.5) + 1.4) { st.sawHide = false; try { spot.discover?.(e); } catch (err) {} } }
            }
          }
          if (st.state === 'curious') { st.curT += dt; if (st.curT > 6.5) { st.sus = 0.15; S._set(e, 'calm'); } }
          else if (st.state === 'alert' && !st.vis) { st.lostT += dt; if (st.lostT > 3.5) { st.sus = 0.6; S._set(e, 'curious'); } }
          // suspicion meter: '?' grows while you are being spotted
          if (st.state === 'calm' && st.sus > 0.05) icons.show(e, '?', 0.25, 0.25 + st.sus * 0.5);
        }
        S._cone(e, st, far);
      }
      viewers.length = k;
      icons.update(dt);
    },
    _cone(e, st, far) {
      if (!e.object3D) return;
      if (!st.cone) {
        if (far) return;
        const M = coneMats();
        st.cone = new THREE.Mesh(coneGeo(e.vision.fov, false), M.calm); st.rim = new THREE.Mesh(coneGeo(e.vision.fov, true), M.calmRim);
        for (const m of [st.cone, st.rim]) { m.renderOrder = 2; m.castShadow = false; m.receiveShadow = false; m.userData.noClone = true; m.raycast = () => {}; e.object3D.add(m); }
        st.coneKey = 'calm';
      }
      const show = !far && !e.inactive && !e.visionDisabled && !(e.frozenT > 0);
      st.cone.visible = st.rim.visible = show;
      if (!show) return;
      if (st.coneKey !== st.state) { const M = coneMats(); st.cone.material = M[st.state]; st.rim.material = M[st.state + 'Rim']; st.coneKey = st.state; }
      const s = e.scale || { x: 1, y: 1, z: 1 }, r = e.vision.range;
      const ry = (e.visionYaw ?? e.yaw) - e.yaw;
      for (const m of [st.cone, st.rim]) { m.position.set(0, (e.coneY ?? 0.07) / (s.y || 1), 0); m.rotation.y = ry; m.scale.set(r / (s.x || 1), 1, r / (s.z || 1)); }
    },
    dispose() { shadows.clear(); off?.(); const hk = ctx.hitHooks, i = hk ? hk.indexOf(hook) : -1; if (i >= 0) hk.splice(i, 1); icons.dispose(); for (const e of viewers) { const st = e._w3st; if (st?.cone) { st.cone.parent?.remove(st.cone); st.rim.parent?.remove(st.rim); st.cone = st.rim = null; } } },
  };
  const hook = { name: 'stealth', pre: (e, hit) => { const h = S.preHit(e, hit); return h && h !== hit ? { hit: h } : undefined; }, post: (e, hit) => { if (!hit.teamHit || e._w3st) S.postHit(e, hit); } };
  if (Array.isArray(ctx.hitHooks)) ctx.hitHooks.push(hook);
  let off = null;
  try { off = ctx.events?.on?.('entitySpawned', (e) => { if (e !== ctx.player && !e.isProjectile && e.alive !== false) S.consider(e); }); } catch (e) {}
  ctx.rewind?.add({ name: 'stealth', roots: [viewers, shadows], get: () => [checkRR, wasGrounded, lastVy, runT, propT, hiddenPrev, bushT, bushE], set: (v) => { [checkRR, wasGrounded, lastVy, runT, propT, hiddenPrev, bushT, bushE] = v; } }); // checkpoint rewind (play/rewind.js)
  return S;
}
