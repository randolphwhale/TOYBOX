// W6-04 Tinker Bench: weapon mods (stream W6-mods). Runtime only; mod records + parts live in franchises/_base/w6_mods.js.
//
// defineMod({id, label, color, glyph?, desc?, trail?, apply?(hit, shot), after?(entity, hit, shot, result),
//            onShot?(proj, shot), tick?(proj, dt, shot), onImpact?(proj, point, shot), onSwing?(swing, shot)}) -> record
//   apply   runs in the 'mods' hit hook PRE (before elements / stealth): mutate the copied hit (damage, element, knock, kind).
//   after   runs in the hook POST on the struck entity (chains, pops, pulls, heals).
//   onShot  once per player projectile fired by a modded weapon (bounce / pierce / speed / scale tweaks on the instance).
//   tick    every substep while that projectile flies.  onImpact: when it impacts (wall or actor; not on expiry / catch).
//   onSwing once per melee swing of a modded weapon (swing = {range, arcDeg, anim, heavy, yaw, pos}).
//   shot = {ctx, state, player, melee, projectile, target, weaponId, mod}; helpers on shot.state: enemiesNear(pos, r, skip),
//   fxHit(entity, hit) (secondary hit: flagged modFx so mods never recurse), arc(...), bolt(a, b, color), float(e, t),
//   later(sec, fn), fireShard(projId, from, dir, o).
//
// Per play: ensureMods(ctx) (called by every mod part's create) builds state keyed on ctx.equipment (fresh each restart),
// registers a 'post' system (builtin so World disposes it on restart / dispose) and the 'mods' entry at the FRONT of
// ctx.hitHooks, listens to ctx.events 'entitySpawned' / 'entityRemoved' (projectiles) and mounts the HUD chip strip.
// Map: weapon id -> up to 2 mod ids. attachMod(ctx, modId, weaponId?) -> {ok, reason?, ejected?}; detachMods(ctx, weaponId?)
// -> ids; modsOf(ctx, weaponId?) -> ids. Events: 'mods' {weapon, mods, added?, removed?}; 'modHit' {entity, mods, crit}.
// No edits to loadout.js / weapons.js / combat.js: projectiles are recognised on spawn (owner = player and the active
// weapon's projectile id, or an attack press within 0.3 s that was not a spell cast); swings come from player.loadout.swing
// identity changes (combo weapons) or a loadout cooldown restart (onUse melee weapons).
import * as THREE from 'three';
import { getWeapon } from './api.js';
import { modsHud } from '../ui/hud/mods.js';

export const MAX_MODS = 2; // legacy (W6): core + payload; W3-12 adds a trigger slot on Fabled / bench-unlocked weapons
// W3-12 (B5): three slot kinds. A new mod replaces the one in its slot. settings.modSlots caps the total (1-3).
export const SLOT_KINDS = ['core', 'payload', 'trigger'];
export const SLOT_INFO = { core: { label: 'Core', desc: 'how the weapon delivers: shape, count, flight' }, payload: { label: 'Payload', desc: 'what a hit carries' }, trigger: { label: 'Trigger', desc: 'adds a conditional event (Fabled tier or unlocked at a Tinker Bench)' } };
export const SLOT_OF = { splitter: 'core', bouncer: 'core', featherweight: 'core', heavy_head: 'core', seeker: 'core', needle: 'core', echo: 'core', frostcoil: 'payload', emberwick: 'payload', zapline: 'payload', popcorn: 'payload', gale: 'payload', leech: 'payload', lucky_spark: 'payload' };
const MODS = new Map();
export function defineMod(spec) {
  if (!spec?.id) { console.warn('[mods] defineMod needs an id'); return null; }
  const rec = { label: spec.id, color: 0xffffff, glyph: '✦', desc: '', ...spec };
  if (!SLOT_KINDS.includes(rec.slot)) rec.slot = SLOT_OF[rec.id] || 'payload';
  MODS.set(rec.id, rec);
  return rec;
}
export const getMod = (id) => MODS.get(id) || null;
export const allMods = () => [...MODS.values()];

const STATE = new WeakMap(); // ctx.equipment -> state
const WIRED = new WeakSet(); // ctx -> events wired (ctx.events survives restarts)
const STOMPISH = new Set(['stomp', 'pound', 'dive', 'head', 'star', 'shell', 'crush']);
const isPlayer = (ctx, o) => !!o && (o === ctx.player || o.isPlayer || o === 'player');
const cur = (ctx) => (ctx?.equipment ? STATE.get(ctx.equipment) || null : null);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3();

// ------------------------------------------------------------------ shared fx assets (lazy, never disposed)
let G = null;
function assets() {
  if (G) return G;
  const shell = new THREE.SphereGeometry(1, 14, 10); shell.userData.shared = true;
  const ring = new THREE.TorusGeometry(1, 0.13, 6, 20); ring.userData.shared = true;
  const arc = new THREE.RingGeometry(0.42, 1, 22, 1, Math.PI / 2 - (70 * Math.PI) / 180, (140 * Math.PI) / 180); arc.rotateX(Math.PI / 2); arc.userData.shared = true;
  const seg = new THREE.BoxGeometry(1, 1, 1); seg.translate(0, 0, 0.5); seg.userData.shared = true;
  G = { shell, ring, arc, seg, mats: new Map() };
  return G;
}
function glowMat(color, opacity = 0.55) {
  const A = assets(), k = color + ':' + opacity;
  let m = A.mats.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }); A.mats.set(k, m); }
  return m;
}

// ------------------------------------------------------------------ public helpers
export function modsOf(ctx, weaponId) {
  const s = cur(ctx); if (!s) return [];
  return [...(s.map.get(weaponId ?? ctx.equipment?.active) || [])];
}
export function attachMod(ctx, modId, weaponId) {
  const s = ensureMods(ctx); if (!s) return { ok: false, reason: 'nosys' };
  const wid = weaponId ?? ctx.equipment?.active;
  const mod = getMod(modId);
  if (!mod) return { ok: false, reason: 'unknown' };
  if (!wid) return { ok: false, reason: 'noweapon' };
  const rec = getWeapon(wid);
  if (rec && rec.kind === 'tool' && rec.tool !== 'pickaxe' && rec.tool !== 'shield') return { ok: false, reason: 'tool' };
  const list = s.map.get(wid) || [];
  if (list.includes(modId)) return { ok: false, reason: 'dupe' };
  let ejected = null;
  if (mod.slot === 'trigger' && !triggerOpen(ctx, wid)) return { ok: false, reason: 'trigger' };
  const same = list.findIndex((id) => (getMod(id)?.slot || 'payload') === mod.slot);
  if (same >= 0) ejected = list.splice(same, 1)[0];
  const cap = Math.max(1, Math.min(3, +ctx.settings?.modSlots || 3));
  if (list.length >= cap) ejected = list.shift();
  list.push(modId); s.map.set(wid, list);
  emit(ctx, 'mods', { weapon: wid, mods: [...list], added: modId, removed: ejected });
  return { ok: true, ejected };
}
export function detachMods(ctx, weaponId) {
  const s = cur(ctx); if (!s) return [];
  const wid = weaponId ?? ctx.equipment?.active;
  const list = s.map.get(wid) || [];
  s.map.delete(wid);
  if (list.length) emit(ctx, 'mods', { weapon: wid, mods: [], removed: list[0], cleared: [...list] });
  return list;
}
const emit = (ctx, n, p) => { try { ctx.events?.emit(n, p); } catch (e) {} };
// the trigger slot opens on Fabled weapons or after unlockTrigger(ctx, weaponId) (Tinker Bench upgrade)
export function triggerOpen(ctx, wid) { const eq = ctx?.equipment; if (!eq || !wid) return false; if (eq.tierOf?.(wid) === 'fabled') return true; return !!eq._trigOpen?.has?.(wid); }
export function unlockTrigger(ctx, wid) { const eq = ctx?.equipment; if (!eq || !wid) return false; (eq._trigOpen ||= new Set()).add(wid); emit(ctx, 'mods', { weapon: wid, mods: modsOf(ctx, wid), trigger: true }); return true; }
export function slotsOf(ctx, wid) { const out = { core: null, payload: null, trigger: null }; for (const id of modsOf(ctx, wid)) { const m = getMod(id); if (m) out[m.slot] = id; } return out; }
export function fitMod(ctx, modId, wid) { return attachMod(ctx, modId, wid); }

// ------------------------------------------------------------------ state + system
export function ensureMods(ctx) {
  if (!ctx?.equipment) return null;
  let s = STATE.get(ctx.equipment);
  if (s) return s;
  s = createState(ctx);
  STATE.set(ctx.equipment, s);
  if (Array.isArray(ctx.hitHooks) && !ctx.hitHooks.some((h) => h?.name === 'mods')) ctx.hitHooks.unshift(s.hook);
  if (typeof ctx.registerSystem === 'function') { try { ctx.registerSystem(s.sys, { phase: 'post', name: 'mods', pausable: true, builtin: true }); } catch (e) { console.error('[mods] register', e); } }
  if (!WIRED.has(ctx) && ctx.events?.on) {
    WIRED.add(ctx);
    ctx.events.on('entitySpawned', (e) => { const st = cur(ctx); if (st && e?.isProjectile) { try { st.onSpawn(e); } catch (err) { console.error('[mods] spawn', err); } } });
    ctx.events.on('entityRemoved', (e) => { const st = cur(ctx); if (st && e?._mods) { try { st.onRemoved(e); } catch (err) { console.error('[mods] impact', err); } } });
    ctx.events.on('spell', () => { const st = cur(ctx); if (st) st.castT = ctx.time || 0; });
    // W3-12: loadout events drive mods directly (swings, shots, parries, perfects, kills, swaps, catches) instead of heuristics
    for (const ev of ['weaponSwing', 'weaponShot', 'parry', 'perfect', 'combatKill', 'weaponSwap', 'catch', 'chargeFull']) ctx.events.on(ev, (p) => { const st = cur(ctx); if (st) { try { st.onEvent(ev, p || {}); } catch (err) { console.error('[mods] ' + ev, err); } } });
  }
  try { s.hud = modsHud(ctx); } catch (e) { s.hud = null; }
  return s;
}

function createState(ctx) {
  const s = {
    ctx, eq: ctx.equipment, map: new Map(), live: [], timers: [], floaters: new Map(), fx: [], bolts: [],
    attackT: -9, castT: -9, meleeT: -9, meleeMods: null, meleeWid: null, lastSwing: null, prevCd: 0, hits: 0, hud: null,
  };
  const time = () => ctx.time || 0;
  const player = () => ctx.player;
  const modList = (wid, skip) => { const ids = s.map.get(wid); if (!ids?.length) return null; const out = []; for (const id of ids) { if (id === skip) continue; const m = MODS.get(id); if (m) out.push(m); } return out.length ? out : null; };
  const shotOf = (o) => ({ ctx, state: s, player: player(), melee: false, projectile: null, target: null, weaponId: ctx.equipment?.active ?? null, mod: null, ...o });
  const each = (mods, fn) => { for (const m of mods) { try { fn(m); } catch (e) { if (!m._errd) { m._errd = true; console.error('[mod ' + m.id + ']', e); } } } };

  // ---- helpers exposed to mod records
  s.enemiesNear = (pos, r, skip) => {
    let list = []; try { list = ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isActor && !e.dead && !e.dying && !e.isProjectile && !e.friendly && !e.isPal && !e.mountable && !e.isProp && e !== ctx.player && typeof e.onHit === 'function') || []; } catch (e) { list = []; }
    return skip ? list.filter((e) => !(skip.has ? skip.has(e) : e === skip)) : list;
  };
  s.fxHit = (e, hit) => { if (!e || e.dead || e.dying) return; try { e.onHit?.({ damage: 1, dir: new THREE.Vector3(0, 0, 1), ...hit, from: ctx.player, modFx: true, pos: e.pos.clone() }, ctx); } catch (err) { console.error(err); } };
  s.later = (sec, fn) => { s.timers.push({ t: sec, fn }); };
  s.float = (e, t = 1.6) => {
    if (!e || e.heavy || e.isBoss || !Number.isFinite(e.gravity)) return;
    const f = s.floaters.get(e);
    if (f) { f.t = Math.max(f.t, t); return; }
    s.floaters.set(e, { t, g: e.gravity }); e.gravity *= 0.22;
  };
  s.fireShard = (projId, from, dir, o = {}) => {
    const e = ctx.combat?.fire?.(projId, { from, dir, owner: ctx.player, ...o });
    if (e) { e._modSkip = true; if (o.skip) e.hitSet?.add?.(o.skip); if (o.tint != null) decorate(e, [{ color: o.tint }]); }
    return e;
  };
  // swing arc ribbon: flat crescent in front of the player, fading + growing
  s.arc = (pos, yaw, range, arcDeg, color, tilt = 0, delay = 0, grow = 1) => {
    const root = ctx.root || ctx.scene; if (!root) return;
    let slot = s.fx.find((f) => !f.on);
    if (!slot) {
      if (s.fx.length >= 10) slot = s.fx[0];
      else {
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(assets().arc, mat); mesh.frustumCulled = false; mesh.renderOrder = 5;
        const g = new THREE.Group(); g.rotation.order = 'YZX'; g.add(mesh); root.add(g);
        slot = { g, mesh, mat, on: false, t: 0 }; s.fx.push(slot);
      }
    }
    slot.on = true; slot.t = -delay; slot.max = 0.3; slot.grow = grow; slot.range = Math.max(1, range);
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0;
    slot.g.position.set(pos.x, pos.y + 0.9, pos.z); slot.g.rotation.set(0, yaw, tilt);
    const sx = Math.max(0.3, Math.min(2.6, arcDeg / 140));
    slot.sx = sx; slot.mesh.scale.set(slot.range * sx, 1, slot.range); slot.g.visible = delay <= 0;
  };
  // jagged lightning: two stretched boxes via a jittered midpoint
  s.bolt = (a, b, color = 0xfff06a) => {
    const root = ctx.root || ctx.scene; if (!root) return;
    _q.set((a.x + b.x) / 2 + (Math.random() - 0.5) * 0.9, (a.y + b.y) / 2 + (Math.random() - 0.2) * 0.9, (a.z + b.z) / 2 + (Math.random() - 0.5) * 0.9);
    seg(a, _q, color); seg(_q, b, color);
    try { ctx.particles?.burst('shock', b.clone ? b.clone() : new THREE.Vector3(b.x, b.y, b.z), { count: 4, color }); } catch (e) {}
  };
  const seg = (a, b, color) => {
    let slot = s.bolts.find((f) => !f.on);
    if (!slot) {
      if (s.bolts.length >= 16) slot = s.bolts[0];
      else {
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
        const mesh = new THREE.Mesh(assets().seg, mat); mesh.frustumCulled = false; (ctx.root || ctx.scene).add(mesh);
        slot = { mesh, mat, on: false, t: 0 }; s.bolts.push(slot);
      }
    }
    slot.on = true; slot.t = 0; slot.mat.color.setHex(color); slot.mat.opacity = 1; slot.mesh.visible = true;
    const len = Math.max(0.05, _w.copy(b).sub(a).length());
    slot.mesh.position.copy(a); slot.mesh.lookAt(b.x, b.y, b.z); slot.mesh.scale.set(0.09, 0.09, len);
  };

  // ---- projectile decoration: glow shell (mod 1) + spinning ring (mod 2)
  function decorate(e, mods) {
    const r = e.rec?.radius ?? 0.2, o = e.object3D; if (!o) return;
    const A = assets();
    const sh = new THREE.Mesh(A.shell, glowMat(mods[0].color, 0.5)); sh.scale.setScalar(Math.max(0.18, r * 1.9)); sh.position.y = r; sh.renderOrder = 4; sh.castShadow = false;
    o.add(sh); e._modVis = [sh];
    if (mods[1]) { const rg = new THREE.Mesh(A.ring, glowMat(mods[1].color, 0.85)); rg.scale.setScalar(Math.max(0.24, r * 2.3)); rg.position.y = r; rg.castShadow = false; o.add(rg); e._modVis.push(rg); }
  }
  s.decorate = decorate;

  s.onSpawn = (e) => {
    if (e._modSkip || e._mods || !e.fromPlayer) return;
    const wid = s.eq.active; if (!wid) return;
    const rec = getWeapon(wid); const pid = e.rec?.id;
    const own = !!rec && (pid === rec.projectile || pid === rec.chargeProjectile || e._modEcho);
    if (!own && !(time() - s.attackT < 0.3 && time() - s.castT > 0.25)) return;
    const mods = modList(wid, e._modEcho ? 'echo' : null); if (!mods) return;
    e._mods = mods; e._modShot = shotOf({ projectile: e, weaponId: wid }); e._modT = 0;
    each(mods, (m) => { e._modShot.mod = m; m.onShot?.(e, e._modShot); });
    decorate(e, mods);
    s.live.push(e);
  };
  s.onRemoved = (e) => {
    if (!e._done || e.caught || e.rec?.returns || (Number.isFinite(e.life) && e.life <= 0) || e._modImpacted) return;
    e._modImpacted = true;
    const pt = e.center ? e.center(new THREE.Vector3()) : e.pos.clone();
    each(e._mods, (m) => { e._modShot.mod = m; m.onImpact?.(e, pt, e._modShot); });
  };
  const startSwing = (st, heavy, mods, wid) => {
    const p = player(); if (!p) return;
    s.meleeT = time(); s.meleeMods = mods; s.meleeWid = wid;
    const sw = { range: st?.range ?? 1.8, arcDeg: st?.anim === 'spin' ? 360 : st?.arcDeg ?? 120, anim: st?.anim ?? 'slashR', heavy: !!heavy, yaw: p.yaw, pos: p.pos.clone() };
    const tilt = sw.anim === 'slashL' ? -0.35 : sw.anim === 'chop' ? 1.15 : sw.anim === 'thrust' ? 0 : 0.35;
    mods.forEach((m, i) => s.arc(p.pos, p.yaw, sw.range + 0.4 + i * 0.35, sw.arcDeg, m.color, tilt * (i ? -1 : 1), i * 0.05, heavy ? 1.6 : 1));
    for (let i = 0; i < mods.length; i++) for (const da of [-0.6, 0, 0.6]) { const r = sw.range + 0.3, y = p.yaw + da; try { ctx.particles?.burst('sparkle', new THREE.Vector3(p.pos.x + Math.sin(y) * r, p.pos.y + 1, p.pos.z + Math.cos(y) * r), { count: 2, color: mods[i].color, speed: 2 }); } catch (e) {} }
    const shot = shotOf({ melee: true, weaponId: wid });
    each(mods, (m) => { shot.mod = m; m.onSwing?.(sw, shot); });
  };
  s.startSwing = startSwing;

  // ---- hit hook (front of ctx.hitHooks)
  s.hook = {
    name: 'mods',
    pre(ent, hit) {
      if (!hit || hit.modFx) return undefined;
      let mods, shot;
      const pr = hit.projectile;
      if (pr) { if (!pr._mods) return undefined; mods = pr._mods; shot = { ...pr._modShot, target: ent }; }
      else {
        if (!isPlayer(ctx, hit.from) || STOMPISH.has(hit.kind) || hit.kind === 'explosion') return undefined;
        if (time() - s.meleeT > 0.75 || !s.meleeMods) {
          // onUse melee weapons hit inside onUse, before the system sees the cooldown restart: open the swing now
          const wid = s.eq.active, rec = wid && getWeapon(wid), ms = wid && modList(wid);
          const inp = ctx.input;
          if (!ms || !rec || typeof rec.onUse !== 'function' || !(rec.kind === 'melee' || rec.tool === 'pickaxe' || rec.tool === 'shield') || !(inp?.attack?.pressed || inp?.attack?.held)) return undefined;
          startSwing(rec.combo?.[0] || null, false, ms, wid);
        }
        mods = hit.modEcho ? s.meleeMods.filter((m) => m.id !== 'echo') : s.meleeMods;
        if (!mods.length) return undefined;
        shot = shotOf({ melee: true, target: ent, weaponId: s.meleeWid });
      }
      const h = { ...hit };
      each(mods, (m) => { shot.mod = m; m.apply?.(h, shot); });
      if (h.modColor == null) h.modColor = mods[0].color;
      return { hit: h, data: { mods, shot } };
    },
    post(ent, hit, data, res) {
      if (!data) return;
      s.hits++;
      each(data.mods, (m) => { data.shot.mod = m; m.after?.(ent, hit, data.shot, res); });
      for (const set of activeSets(data.mods)) { try { set.after?.(ent, hit, data.shot, s); } catch (e) { console.error('[mod set ' + set.id + ']', e); } }
      emit(ctx, 'modHit', { entity: ent, mods: data.mods.map((m) => m.id), crit: !!hit.modCrit, melee: !!data.shot.melee });
    },
  };

  // ---- the system
  s.sys = {
    name: 'mods',
    frameUpdate(dt) { try { s.hud?.frame?.(dt); } catch (e) {} },
    update(dt) {
      const t = time(), inp = ctx.input, p = player();
      if (inp?.attack?.pressed || inp?.attack?.held) s.attackT = t;
      if (inp?.cast?.pressed) s.castT = t;
      // melee swings
      const lo = p?.loadout, wid = s.eq.active;
      const mods = wid ? modList(wid) : null;
      if (lo?.swing) { if (lo.swing !== s.lastSwing) { s.lastSwing = lo.swing; if (mods) startSwing(lo.swing.st, lo.swing.heavy, mods, wid); } }
      else s.lastSwing = null;
      const cd = lo?.cd ?? 0;
      if (mods && cd > s.prevCd + 0.02 && t - s.meleeT > 0.05) { const rec = getWeapon(wid); if (rec && typeof rec.onUse === 'function' && (rec.kind === 'melee' || rec.tool === 'pickaxe' || rec.tool === 'shield')) startSwing(rec.combo?.[0] || null, false, mods, wid); }
      s.prevCd = cd;
      // live projectiles
      for (let i = s.live.length - 1; i >= 0; i--) {
        const e = s.live[i];
        if (!e.alive || e._done || e._removed) { s.live.splice(i, 1); continue; }
        e._modT += dt;
        const vis = e._modVis;
        if (vis) { const k = 1 + Math.sin(e._modT * 30) * 0.12; vis[0].scale.setScalar(Math.max(0.18, (e.rec?.radius ?? 0.2) * 1.9) * k); if (vis[1]) { vis[1].rotation.x += dt * 9; vis[1].rotation.y += dt * 6; } }
        const shot = e._modShot;
        for (const m of e._mods) {
          if (m.tick) { shot.mod = m; try { m.tick(e, dt, shot); } catch (err) { if (!m._errd) { m._errd = true; console.error('[mod ' + m.id + ']', err); } } }
          if (m.trail && ((e._modTrail = (e._modTrail ?? 0) - dt) <= 0)) { e._modTrail = 0.045; try { ctx.particles?.burst(m.trail, e.center(new THREE.Vector3()), { count: 1, size: 0.55, speed: 0.4, color: m.color }); } catch (err) {} }
        }
      }
      // timers
      for (let i = s.timers.length - 1; i >= 0; i--) { const tm = s.timers[i]; if ((tm.t -= dt) <= 0) { s.timers.splice(i, 1); try { tm.fn(); } catch (err) { console.error('[mods] timer', err); } } }
      // floaty enemies
      for (const [e, f] of s.floaters) {
        f.t -= dt;
        if (f.t <= 0 || e.dead || !e.alive) { if (Number.isFinite(f.g)) e.gravity = f.g; s.floaters.delete(e); }
        else if ((f.p = (f.p ?? 0) - dt) <= 0) { f.p = 0.18; try { ctx.particles?.burst('sparkle', e.center ? e.center() : e.pos.clone(), { count: 1, color: 0xf4f0ff, size: 0.5 }); } catch (err) {} }
      }
      // fx
      for (const f of s.fx) {
        if (!f.on) continue;
        f.t += dt;
        if (f.t < 0) continue;
        f.g.visible = true;
        const k = f.t / f.max;
        if (k >= 1) { f.on = false; f.g.visible = false; continue; }
        f.mat.opacity = (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8) * 0.8;
        const sc = 1 + k * 0.35 * f.grow; f.mesh.scale.set(f.range * f.sx * sc, 1, f.range * sc);
      }
      for (const b of s.bolts) { if (!b.on) continue; b.t += dt; if (b.t > 0.2) { b.on = false; b.mesh.visible = false; } else b.mat.opacity = 1 - b.t / 0.2; }
    },
    dispose() {
      for (const [e, f] of s.floaters) if (Number.isFinite(f.g)) e.gravity = f.g;
      s.floaters.clear(); s.timers.length = 0; s.live.length = 0;
      for (const f of s.fx) { f.g.parent?.remove(f.g); f.mat.dispose(); }
      for (const b of s.bolts) { b.mesh.parent?.remove(b.mesh); b.mat.dispose(); }
      s.fx.length = 0; s.bolts.length = 0;
      try { s.hud?.dispose?.(); } catch (e) {}
      if (STATE.get(s.eq) === s) STATE.delete(s.eq);
    },
  };
  installW3Mods(s, ctx, { modList, shotOf, each, time, player, startSwing });
  return s;
}

// =====================================================================================================================
// W3-12 (mech_combat B5): 34 verb mods (12 Core, 12 Payload, 10 Trigger) + 8 sets. Records only: pickups `mod_<id>` and the
// trigger-slot bench live in src/parts/kit_combat.js. Trigger mods listen to loadout events (s.onEvent); sets give a named bonus
// when 2+ of their mods sit on the same weapon (activeSets(mods)).
// =====================================================================================================================
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pb = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos.clone ? pos.clone() : V(pos.x, pos.y, pos.z), o || {}); } catch (e) {} };
const ps = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const chestOf = (e) => V(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.55, e.pos.z);
const cnt = (e, k, n) => { const c = (e._w3m ||= {}); c[k] = (c[k] || 0) + 1; if (c[k] >= n) { c[k] = 0; return true; } return false; };
const status = (shot, e, id, t) => { try { shot.ctx.elements?.setStatus?.(e, id, t); } catch (err) {} };
const surface = (ctx, pos, r, kind, t, o) => { try { return ctx.elements?.surface?.(pos, r, kind, t, o); } catch (e) { return null; } };
const payloadOf = (ctx, wid) => { const st = cur(ctx); const ids = st?.map.get(wid ?? ctx.equipment?.active) || []; for (const id of ids) { const m = getMod(id); if (m?.slot === 'payload') return m; } return null; };
const coreOf = (ctx, wid) => { const st = cur(ctx); const ids = st?.map.get(wid ?? ctx.equipment?.active) || []; for (const id of ids) { const m = getMod(id); if (m?.slot === 'core') return m; } return null; };
const conePayload = (st, ctx, r = 3.5, deg = 70) => {
  const p = ctx.player; if (!p) return 0; const pay = payloadOf(ctx); const yaw = p.yaw || 0; let n = 0;
  for (const e of st.enemiesNear(p.pos, r)) { const a = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); let d = Math.abs(((a - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d > (deg * Math.PI) / 180) continue; const h = { kind: 'magic', damage: 1, knock: 6 }; if (pay?.apply) { try { pay.apply(h, { ctx, state: st, player: p, melee: true, target: e, mod: pay }); } catch (err) {} } st.fxHit(e, h); if (pay?.after) { try { pay.after(e, h, { ctx, state: st, player: p, melee: true, target: e, mod: pay }, {}); } catch (err) {} } n++; }
  pb(ctx, 'ring', V(p.pos.x + Math.sin(yaw) * 1.5, p.pos.y + 1, p.pos.z + Math.cos(yaw) * 1.5), { color: pay?.color ?? 0xffffff, size: 2 }); return n;
};
export const W3_MODS = [
  // ---------------- Core (12)
  defineMod({ id: 'tether_coil', slot: 'core', set: 'gravity_well', label: 'Tether Coil', color: 0xc8a0ff, glyph: '∞', desc: 'Hits leave a 4 m elastic line for 2 s: tap Special to yank (light foes come to you, heavy ones pull you)',
    after(e, hit, shot) { if (!e.dead) shot.state.tether = { e, t: 2 }; } }),
  defineMod({ id: 'orbit_ring', slot: 'core', label: 'Orbit Ring', color: 0x9ad8ff, glyph: '◌', desc: 'Shots circle you for 1 s before flying; swings leave an orbiting blade for 3 s',
    onShot(pr, shot) { if (!pr.body?.vel) return; pr._orbit = { t: 1, v: pr.body.vel.clone(), a: 0 }; },
    tick(pr, dt, shot) { const o = pr._orbit, p = shot.ctx.player; if (!o || !p) return; o.t -= dt; o.a += dt * 8; if (o.t > 0) { pr.pos.set(p.pos.x + Math.cos(o.a) * 2, p.pos.y + 1.1, p.pos.z + Math.sin(o.a) * 2); pr.body.vel.set(0, 0, 0); } else { const aim = shot.ctx.combat?.aimRay?.(); const sp = o.v.length(); pr.body.vel.copy(aim?.dir ? aim.dir.clone().multiplyScalar(sp) : o.v); pr._orbit = null; } },
    onSwing(sw, shot) { shot.state.orbitBlade = { t: 3, a: 0, hit: new Set() }; } }),
  defineMod({ id: 'mortar_sight', slot: 'core', label: 'Mortar Sight', color: 0xd8a060, glyph: '⌒', desc: 'Shots arc high with +50% splash; melee finishers lob a shock',
    onShot(pr) { if (pr.body?.vel) pr.body.vel.y += 6; pr._cbBlast = (pr._cbBlast || 1) * 1.5; },
    onImpact(pr, pt, shot) { try { shot.ctx.combat?.explode?.(pt.clone(), 1.6, { owner: shot.ctx.player, damage: 1, kind: 'blunt', selfPush: false }); } catch (e) {} },
    after(e, hit, shot) { if (shot.melee && (hit.finisher || hit.heavy)) { try { shot.ctx.elements?.area?.(e.pos, 2.2, 'shock', { from: shot.ctx.player, damage: 1 }); } catch (err) {} for (const x of shot.state.enemiesNear(e.pos, 2.2, e)) shot.state.fxHit(x, { kind: 'shock', element: 'shock', damage: 1 }); } } }),
  defineMod({ id: 'mirror_twin', slot: 'core', set: 'nightshade', label: 'Mirror Twin', color: 0xd8c8ff, glyph: '⧉', desc: 'A ghost copy of the weapon strikes from the other side of the target',
    after(e, hit, shot) { if (e.dead) return; const p = shot.ctx.player; shot.state.later(0.15, () => { if (e.dead) return; const back = V(e.pos.x * 2 - p.pos.x, e.pos.y + 1, e.pos.z * 2 - p.pos.z); shot.state.bolt?.(back, chestOf(e), 0xd8c8ff); shot.state.fxHit(e, { kind: hit.kind, damage: (hit.damage ?? 1) * 0.5, dir: V(p.pos.x - e.pos.x, 0, p.pos.z - e.pos.z).normalize(), knock: 2 }); }); } }),
  defineMod({ id: 'long_fuse', slot: 'core', set: 'hearthfire', label: 'Long Fuse', color: 0xff9a3a, glyph: '⏲', desc: 'Hits go off 1.5 s later at x1.6 (a ticking mark shows it)',
    apply(h) { h._fuse = (h.damage ?? 1) * 1.6; h.damage = 0.01; h.knock = 0; },
    after(e, hit, shot) { const d = hit._fuse ?? 1; const st = shot.state; let k = 0; const tick = () => { if (e.dead) return; pb(shot.ctx, 'sparkle', V(e.pos.x, e.pos.y + (e.body?.height ?? 1) + 0.3, e.pos.z), { count: 2, color: 0xff9a3a }); if (++k < 5) st.later(0.3, tick); else st.fxHit(e, { kind: 'explosion', damage: d, knock: 6 }); }; st.later(0.3, tick); } }),
  defineMod({ id: 'skipper', slot: 'core', set: 'frostbite', label: 'Skipper', color: 0x7fd0ff, glyph: '〰', desc: 'Shots skip off water and floors like stones (5 skips, +10% each)',
    onShot(pr) { pr.bouncesLeft = (pr.bouncesLeft || 0) + 5; pr._skip0 = pr.bouncesLeft; },
    apply(h, shot) { const pr = shot.projectile; if (pr) h.damage = (h.damage ?? 1) * (1 + 0.1 * Math.max(0, (pr._skip0 ?? 0) - (pr.bouncesLeft ?? 0))); } }),
  defineMod({ id: 'rail', slot: 'core', set: 'stormworks', label: 'Rail', color: 0xfff6a0, glyph: '━', desc: 'Shots become instant lines with a short pre-aim laser',
    onShot(pr, shot) { const ctx = shot.ctx, p = ctx.player; if (!pr.body?.vel || !p) return; const d = pr.body.vel.clone().normalize(); const from = pr.pos.clone(); const to = from.clone().addScaledVector(d, 40); let hit = null; try { hit = ctx.world?.raycast?.(from, d, 40, 1); } catch (e) {} if (hit?.dist) to.copy(from).addScaledVector(d, hit.dist);
      shot.state.bolt?.(from, to, 0xfff6a0); const h = { ...(pr.hitOverride || pr.rec?.hit || { kind: 'shot', damage: 1 }) }; const seen = new Set();
      for (let t = 0; t <= from.distanceTo(to); t += 0.6) { const q = from.clone().addScaledVector(d, t); for (const e of shot.state.enemiesNear(q, 0.8)) { if (seen.has(e)) continue; seen.add(e); shot.state.fxHit(e, { ...h, damage: (h.damage ?? 1) * (pr.damageMul ?? 1), dir: d.clone() }); } }
      pr._done = true; try { ctx.world?.despawn?.(pr); } catch (e) {} } }),
  defineMod({ id: 'drill', slot: 'core', label: 'Drill', color: 0xb0a090, glyph: '⚙', desc: 'Shots bore through 1 m of wall; thrusts and shots crack armour',
    onShot(pr) { pr._cbBurrow = Math.max(pr._cbBurrow || 0, 1); }, apply(h) { h.pierceArmor = true; h.drill = true; } }),
  defineMod({ id: 'sawtooth', slot: 'core', label: 'Sawtooth', color: 0xe06040, glyph: '⋀', desc: 'Every third attack hits as a heavy (Hold verb strength)',
    onSwing(sw, shot) { shot.state.saw = (shot.state.saw || 0) + 1; }, onShot(pr, shot) { shot.state.saw = (shot.state.saw || 0) + 1; pr._saw = shot.state.saw % 3 === 0; },
    apply(h, shot) { const on = shot.projectile ? shot.projectile._saw : (shot.state.saw || 0) % 3 === 0; if (on) { h.damage = (h.damage ?? 1) * 1.6; h.heavy = true; h.stagger = (h.stagger ?? 2) * 2; h.knock = (h.knock ?? 4) + 4; } } }),
  defineMod({ id: 'pinwheel', slot: 'core', label: 'Pinwheel', color: 0xff9ad8, glyph: '✣', desc: 'Thrown and returning things spin wide (+60% width, -20% speed)',
    onShot(pr) { if (pr.body?.vel) pr.body.vel.multiplyScalar(0.8); if (pr.object3D) pr.object3D.scale.multiplyScalar(1.6); pr._wideHit = new Set(); },
    tick(pr, dt, shot) { for (const e of shot.state.enemiesNear(pr.pos, 1.3)) { if (pr._wideHit.has(e)) continue; pr._wideHit.add(e); shot.state.fxHit(e, { ...(pr.rec?.hit || { kind: 'slash', damage: 1 }), damage: (pr.rec?.hit?.damage ?? 1) * 0.6 }); } } }),
  defineMod({ id: 'volley', slot: 'core', label: 'Volley', color: 0xa0e070, glyph: '⫶', desc: 'Charged (Hold) shots fire 3 at 50% in a fan',
    onShot(pr, shot) { const lo = shot.ctx.player?.loadout; if (!lo || pr._modEcho || !((lo.charge ?? 0) >= 0.45 || (lo.holdT ?? 0) > 0.45)) return; pr.damageMul = (pr.damageMul ?? 1) * 0.5; const v = pr.body?.vel; if (!v) return; for (const a of [-0.21, 0.21]) { const c = Math.cos(a), s2 = Math.sin(a); const d = V(v.x * c + v.z * s2, v.y, -v.x * s2 + v.z * c).normalize(); const e = shot.state.fireShard(pr.rec.id, pr.pos.clone(), d, { speed: v.length() }); if (e) e.damageMul = 0.5; } } }),
  defineMod({ id: 'rebound', slot: 'core', set: 'trickshot', label: 'Rebound', color: 0x80ffc0, glyph: '↺', desc: 'Missed shots come back once and seek a foe',
    onImpact(pr, pt, shot) { if (pr._modLastHit || pr._rebound) return; const t = shot.state.enemiesNear(pt, 12)[0]; const d = t ? V(t.pos.x - pt.x, t.pos.y + 0.8 - pt.y, t.pos.z - pt.z).normalize() : (pr.body?.vel ? pr.body.vel.clone().multiplyScalar(-1).normalize() : V(0, 0, 1)); const e = shot.state.fireShard(pr.rec.id, pt.clone().addScaledVector(d, 0.3), d, {}); if (e) e._rebound = true; } }),
  // ---------------- Payload (12)
  defineMod({ id: 'tar', slot: 'payload', set: 'hearthfire', label: 'Tar', color: 0x3a2a40, glyph: '◍', desc: 'Hits leave a slowing oil patch (fire turns it into a big flame)',
    after(e, hit, shot) { surface(shot.ctx, V(e.pos.x, e.pos.y, e.pos.z), 1.4, 'oil', 6); }, onImpact(pr, pt, shot) { surface(shot.ctx, pt, 1.4, 'oil', 6); } }),
  defineMod({ id: 'bubblewrap', slot: 'payload', set: 'frostbite', label: 'Bubblewrap', color: 0xd8f4ff, glyph: '○', desc: 'Every 3rd hit bubbles the foe: it floats up, helpless',
    after(e, hit, shot) { if (!e.dead && cnt(e, 'bub', 3)) { shot.state.float(e, 3); if (e.body?.vel) { e.body.vel.y = 6; e.body.grounded = false; } if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 3); pb(shot.ctx, 'bubble', chestOf(e), { count: 12 }); ps(shot.ctx, 'bubble', e.pos); } } }),
  defineMod({ id: 'magnetise', slot: 'payload', set: 'gravity_well', label: 'Magnetise', color: 0xc0c8d8, glyph: '⊂', desc: 'Struck foes pull nearby coins and metal props onto themselves',
    after(e, hit, shot) { const list = shot.ctx.world?.entitiesInRadius?.(e.pos, 6, (x) => x !== e && (x.part?.type === 'coin' || x.material === 'metal' || x._mat === 'metal') && x.alive !== false) || []; for (const x of list) { if (x.body?.vel) { const d = V(e.pos.x - x.pos.x, 0, e.pos.z - x.pos.z).normalize(); x.body.vel.x += d.x * 8; x.body.vel.z += d.z * 8; } else if (x.part?.type === 'coin') x.pos.lerp(e.pos, 0.5); } } }),
  defineMod({ id: 'shrink_ray', slot: 'payload', label: 'Shrink Ray', color: 0xff80ff, glyph: '⇲', desc: '4 hits shrink a normal foe for 6 s (stompable, kickable)',
    after(e, hit, shot) { if (e.dead || e.isBoss || e._shrunk || !cnt(e, 'shr', 4)) return; e._shrunk = true; const o = e.object3D; const k = 0.5; if (o) o.scale.multiplyScalar(k); const r0 = e.body?.radius, h0 = e.body?.height; if (e.body) { e.body.radius = (r0 ?? 0.5) * k; e.body.height = (h0 ?? 1) * k; } pb(shot.ctx, 'magic', chestOf(e), { count: 12, color: 0xff80ff }); ps(shot.ctx, 'squeak', e.pos, { pitch: 1.8 });
      shot.state.later(6, () => { if (o) o.scale.multiplyScalar(1 / k); if (e.body) { e.body.radius = r0; e.body.height = h0; } e._shrunk = false; }); } }),
  defineMod({ id: 'marker', slot: 'payload', label: 'Marker', color: 0xff4dc4, glyph: '⌖', desc: 'Paints the target for 6 s: everything hits it x1.3, pals and turrets focus it',
    after(e, hit, shot) { if (!e.dead) { e._cbPaint = (shot.ctx.time || 0) + 6; e.focusTarget = true; } } }),
  defineMod({ id: 'sugarcoat', slot: 'payload', set: 'greenthumb', label: 'Sugarcoat', color: 0xff9ac8, glyph: '❀', desc: 'Defeated foes drop a speed candy',
    after(e, hit, shot) { if (e.dead || e.dying) { try { shot.ctx.spawn?.('cb_candy', { pos: [e.pos.x, e.pos.y + 0.5, e.pos.z] }); } catch (err) {} } } }),
  defineMod({ id: 'root', slot: 'payload', set: 'greenthumb', label: 'Root', color: 0x7a9a3a, glyph: '⚘', desc: 'Hits grow vines: 3 stacks root the foe for 2 s',
    after(e, hit, shot) { if (!e.dead && cnt(e, 'root', 3)) status(shot, e, 'rooted', 2); else pb(shot.ctx, 'leaf', chestOf(e), { count: 3 }); } }),
  defineMod({ id: 'soaker', slot: 'payload', label: 'Soaker', color: 0x4fb4ff, glyph: '☂', desc: 'Hits soak foes (shock chains, ice freezes longer)', after(e, hit, shot) { if (!e.dead) status(shot, e, 'wet', 6); } }),
  defineMod({ id: 'dazzle', slot: 'payload', set: 'nightshade', label: 'Dazzle', color: 0xfff6c8, glyph: '☼', desc: 'Hits dazzle foes: their attacks go wide', after(e, hit, shot) { if (!e.dead) status(shot, e, 'dazzled', 2); } }),
  defineMod({ id: 'hex', slot: 'payload', set: 'nightshade', label: 'Hex', color: 0x9a6ad8, glyph: '☾', desc: 'Every 2nd hit hexes the foe: its next hit taken is doubled and its guard drops', after(e, hit, shot) { if (!e.dead && cnt(e, 'hex', 2)) status(shot, e, 'hexed', 5); } }),
  defineMod({ id: 'quake', slot: 'payload', label: 'Quake', color: 0xb08a4e, glyph: '≈', desc: 'Hits on grounded foes send out a 2 m ground ring',
    after(e, hit, shot) { if (e.body?.grounded === false) return; pb(shot.ctx, 'ring', V(e.pos.x, e.pos.y + 0.2, e.pos.z), { color: 0xb08a4e, size: 2 }); for (const x of shot.state.enemiesNear(e.pos, 2, e)) shot.state.fxHit(x, { kind: 'blunt', damage: 0.6, knock: 4 }); } }),
  defineMod({ id: 'tuning_fork', slot: 'payload', set: 'showtime', label: 'Tuning Fork', color: 0xff6ad5, glyph: '♪', desc: 'On-beat hits ring beat blocks and add Groove',
    after(e, hit, shot) { const lo = shot.ctx.player?.loadout; const on = lo?._onBeat ? lo._onBeat(0.1) : false; if (!on) return; const F = lo._famInit?.(); if (F) F.groove = Math.min(6, (F.groove || 0) + 1); try { shot.ctx.signals?.pulse?.('beat'); shot.ctx.events?.emit('beatRing', { pos: e.pos.clone() }); } catch (err) {} pb(shot.ctx, 'ring', chestOf(e), { color: 0xff6ad5, size: 1.6 }); } }),
  // ---------------- Trigger (10): events, Fabled tier or a bench-unlocked slot
  defineMod({ id: 'on_parry', slot: 'trigger', set: 'stormworks', label: 'On Parry', color: 0x7fd8ff, glyph: '⛉', desc: 'A parry releases your Payload as a cone', onEvent(ev, p, st, ctx) { if (ev === 'parry') conePayload(st, ctx); } }),
  defineMod({ id: 'on_perfect', slot: 'trigger', set: 'trickshot', label: 'On Perfect', color: 0xffd23f, glyph: '✧', desc: 'A perfect (sweet spot, Edge, active reload) makes the next attack free and x1.5',
    onEvent(ev, p, st, ctx) { if (ev === 'perfect') { st.perfectNext = true; const eq = ctx.equipment, id = eq?.active; try { if (id) eq.addAmmo?.(id, 1); } catch (e) {} } }, apply(h, shot) { if (shot.state.perfectNext) { shot.state.perfectNext = false; h.damage = (h.damage ?? 1) * 1.5; h.crit = true; } } }),
  defineMod({ id: 'on_kill', slot: 'trigger', label: 'On Kill', color: 0x80ff80, glyph: '➚', desc: 'Each defeat gives 2 s of +30% move speed (stacks to 3)', onEvent(ev, p, st, ctx) { if (ev === 'combatKill') { const pl = ctx.player; if (!pl) return; pl._cbSpeedN = Math.min(3, ((pl._cbSpeedT || 0) > (ctx.time || 0) ? pl._cbSpeedN || 0 : 0) + 1); pl._cbSpeedT = (ctx.time || 0) + 2; } } }),
  defineMod({ id: 'on_airborne', slot: 'trigger', label: 'On Airborne', color: 0xd8fff0, glyph: '⇡', desc: 'Hitting a foe in mid-air gives you a hop (once per foe per jump)', after(e, hit, shot) { const p = shot.ctx.player; if (!p || p.grounded) return; const tag = p._jumpId ?? Math.round((shot.ctx.time || 0) * 2); if (e._airHop === tag) return; e._airHop = tag; p.vel.y = Math.max(p.vel.y, 9); pb(shot.ctx, 'ring', p.pos, { color: 0xd8fff0, size: 1 }); } }),
  defineMod({ id: 'on_low_heart', slot: 'trigger', label: 'On Low Heart', color: 0xff3b6b, glyph: '♡', desc: 'At 1 heart, your Core mod works twice', apply(h, shot) { if ((shot.ctx.game?.hearts ?? 3) <= 1) { const c = coreOf(shot.ctx, shot.weaponId); if (c?.apply) c.apply(h, shot); } }, after(e, hit, shot, res) { if ((shot.ctx.game?.hearts ?? 3) <= 1) { const c = coreOf(shot.ctx, shot.weaponId); if (c?.after) c.after(e, hit, shot, res); } } }),
  defineMod({ id: 'on_swap', slot: 'trigger', label: 'On Swap', color: 0xa0a0ff, glyph: '⇄', desc: 'Your swap strike carries the previous weapon\'s Payload', onEvent(ev, p, st, ctx) { if (ev === 'weaponSwap' && p.from) { st.swapPayload = payloadOf(ctx, p.from); st.swapT = (ctx.time || 0) + 1; } }, after(e, hit, shot) { const st = shot.state; if (st.swapPayload && (shot.ctx.time || 0) < st.swapT) { try { st.swapPayload.after?.(e, hit, shot, {}); } catch (err) {} st.swapPayload = null; } } }),
  defineMod({ id: 'on_full_mana', slot: 'trigger', label: 'On Full Mana', color: 0x9a7cff, glyph: '◆', desc: 'At full mana, spends 30 to double the next hit', apply(h, shot) { const S = shot.ctx.spells; if (S && S.mana >= S.maxMana - 0.5) { S.addMana(-30); h.damage = (h.damage ?? 1) * 2; h.crit = true; } } }),
  defineMod({ id: 'on_combo10', slot: 'trigger', set: 'showtime', label: 'On Combo 10', color: 0xff8a3d, glyph: '⑩', desc: 'Every 10 hits in a row fires a free heavy shockwave',
    after(e, hit, shot) { const st = shot.state, t = shot.ctx.time || 0; st.combo = t - (st.comboT || -9) < 2.5 ? (st.combo || 0) + 1 : 1; st.comboT = t; if (st.combo >= 10) { st.combo = 0; const p = shot.ctx.player; try { shot.ctx.combat?.sweep?.('ring', { origin: p.pos.clone(), yaw: p.yaw, range: 3.5, owner: p, hit: { kind: 'blunt', damage: 3, knock: 12, heavy: true, from: p } }); } catch (err) {} pb(shot.ctx, 'ring', p.pos, { color: 0xff8a3d, size: 3.5 }); ps(shot.ctx, 'cheer', p.pos, { volume: 0.4 }); } } }),
  defineMod({ id: 'on_stomp', slot: 'trigger', label: 'On Stomp', color: 0xc9a46a, glyph: '⤓', desc: 'Stomping a foe reloads and refills your weapon', onStomp(e, hit, st, ctx) { const eq = ctx.equipment, id = eq?.active; if (!id) return; try { eq.reload?.(id); eq.addAmmo?.(id, 3); } catch (err) {} const F = ctx.player?.loadout?._fam; if (F) { F.heat = 0; F.tank = 4; F.quiver = Math.min(12, (F.quiver || 0) + 3); F.shells = 6; } pb(ctx, 'sparkle', ctx.player.pos, { count: 8, color: 0xc9a46a }); } }),
  defineMod({ id: 'on_catch', slot: 'trigger', label: 'On Catch', color: 0xfff06a, glyph: '⊛', desc: 'Catching a returner or a batted ball releases a shock ring', onEvent(ev, p, st, ctx) { if (ev !== 'catch') return; const pl = ctx.player; for (const e of st.enemiesNear(pl.pos, 3.5)) st.fxHit(e, { kind: 'shock', element: 'shock', damage: 1.2, knock: 6 }); pb(ctx, 'ring', pl.pos, { color: 0xfff06a, size: 3.5 }); } }),
];
// ---------------- Sets (8): 2+ mods of a set on one weapon
export const MOD_SETS = [
  { id: 'stormworks', label: 'Stormworks', mods: ['zapline', 'rail', 'on_parry'], desc: 'Parries call a lightning strike on the attacker', onEvent(ev, p, st, ctx) { if (ev !== 'parry') return; for (const e of st.enemiesNear(ctx.player.pos, 4)) { st.bolt?.(V(e.pos.x, e.pos.y + 10, e.pos.z), chestOf(e), 0xfff06a); st.fxHit(e, { kind: 'shock', element: 'shock', damage: 2, knock: 3 }); } } },
  { id: 'hearthfire', label: 'Hearthfire', mods: ['emberwick', 'tar', 'long_fuse'], desc: 'Burning foes burst into flame patches when defeated', after(e, hit, shot) { if ((e.dead || e.dying) && e._es?.burn > 0) surface(shot.ctx, V(e.pos.x, e.pos.y, e.pos.z), 2, 'flame', 4); } },
  { id: 'frostbite', label: 'Frostbite', mods: ['frostcoil', 'skipper', 'bubblewrap'], desc: 'Chilled or frozen foes take +30%', after(e, hit, shot) { if ((e._es?.chill > 0 || e.frozenT > 0) && !e.dead) shot.state.fxHit(e, { kind: 'ice', damage: (hit.damage ?? 1) * 0.3 }); } },
  { id: 'greenthumb', label: 'Green Thumb', mods: ['root', 'seeker', 'sugarcoat'], desc: 'Defeats grow a bounce flower', after(e, hit, shot) { if (e.dead || e.dying) { try { shot.ctx.spawn?.('cb_temp_shape', { pos: [e.pos.x, e.pos.y, e.pos.z], props: { shape: 'flower', w: 1.4, h: 0.5, d: 1.4, color: 0x9aff6a, life: 10 } }); } catch (err) {} } } },
  { id: 'showtime', label: 'Showtime', mods: ['lucky_spark', 'tuning_fork', 'on_combo10'], desc: 'Critical hits restore 5 mana and add style', after(e, hit, shot) { if (hit.modCrit || hit.crit) { shot.ctx.spells?.addMana?.(5); try { shot.ctx.events?.emit('styleBonus', { pts: 15, label: 'Showtime!' }); } catch (err) {} } } },
  { id: 'gravity_well', label: 'Gravity Well', mods: ['gale', 'tether_coil', 'magnetise'], desc: 'Hits pull nearby foes together', after(e, hit, shot) { for (const x of shot.state.enemiesNear(e.pos, 4, e)) if (x.body?.vel && !x.heavy) { const d = V(e.pos.x - x.pos.x, 0, e.pos.z - x.pos.z).normalize(); x.body.vel.x += d.x * 6; x.body.vel.z += d.z * 6; } } },
  { id: 'trickshot', label: 'Trickshot', mods: ['bouncer', 'rebound', 'on_perfect'], desc: 'Each ricochet adds +20% damage', after(e, hit, shot) { const pr = shot.projectile; if (pr && pr._bounced) shot.state.fxHit(e, { kind: 'shot', damage: (hit.damage ?? 1) * 0.2 * pr._bounced }); } },
  { id: 'nightshade', label: 'Nightshade', mods: ['hex', 'dazzle', 'mirror_twin'], desc: 'Hexed foes are dazzled too, and dazzled foes take +25%', after(e, hit, shot) { if (e.dead) return; if (e._es?.hexed > 0) status(shot, e, 'dazzled', 2); if (e._es?.dazzle > 0) shot.state.fxHit(e, { kind: 'magic', damage: (hit.damage ?? 1) * 0.25 }); } },
];
export const getModSet = (id) => MOD_SETS.find((x) => x.id === id) || null;
export function activeSets(mods) { if (!mods?.length) return []; const ids = mods.map((m) => (typeof m === 'string' ? m : m.id)); return MOD_SETS.filter((set) => set.mods.filter((x) => ids.includes(x)).length >= 2); }
for (const set of MOD_SETS) for (const id of set.mods) { const m = getMod(id); if (m && !m.set) m.set = set.id; }

function installW3Mods(s, ctx, H) {
  const { modList, time, player } = H;
  s.bolt ||= (a, b, color) => { try { const n = 6; for (let i = 0; i <= n; i++) pb(ctx, 'sparkle', a.clone().lerp(b, i / n), { count: 1, size: 0.5, color, speed: 0.3 }); } catch (e) {} };
  // marker: x1.3 from all (combat damage modifier stage)
  try { if (!ctx.__cbMarkerMod) { ctx.__cbMarkerMod = true; ctx.combat?.addDamageMod?.((h, e) => { if (e?._cbPaint > (ctx.time || 0)) h.damage = (h.damage ?? 1) * 1.3; return h; }); } } catch (e) {}
  s.onEvent = (ev, p) => {
    const lo = player()?.loadout, wid = s.eq.active, mods = wid ? modList(wid) : null;
    if (ev === 'weaponSwing' && lo?.swing && lo.swing !== s.lastSwing && mods) { s.lastSwing = lo.swing; H.startSwing(lo.swing.st, lo.swing.heavy, mods, wid); }
    if (ev === 'weaponSwing' && !lo?.swing && mods && p.shape === 'use') H.startSwing(null, false, mods, wid);
    if (!mods) return;
    for (const m of mods) if (m.onEvent) { try { m.onEvent(ev, p, s, ctx); } catch (e) { console.error('[mod ' + m.id + ']', e); } }
    for (const set of activeSets(mods)) if (set.onEvent) { try { set.onEvent(ev, p, s, ctx); } catch (e) { console.error('[mod set ' + set.id + ']', e); } }
  };
  // stomp triggers: watch player stomp hits through a tiny post hook (mods' own hook ignores stomps)
  const stompHook = { name: 'mods_stomp', post(e, hit) { if (!hit || !STOMPISH.has(hit.kind) || !isPlayer(ctx, hit.from)) return; const wid = s.eq.active; const mods = wid ? modList(wid) : null; if (mods) for (const m of mods) if (m.onStomp) { try { m.onStomp(e, hit, s, ctx); } catch (err) { console.error(err); } } } };
  if (Array.isArray(ctx.hitHooks) && !ctx.hitHooks.some((h) => h?.name === 'mods_stomp')) ctx.hitHooks.push(stompHook);
  // per-substep extras: tether yank on Special (aim tap), orbiting blade
  const sys0 = s.sys.update;
  s.sys.update = (dt) => {
    sys0(dt);
    const p = player(); if (!p) return;
    const T = s.tether;
    if (T) { T.t -= dt; const e = T.e; if (T.t <= 0 || e.dead) s.tether = null; else { if ((T.fx = (T.fx || 0) - dt) <= 0) { T.fx = 0.1; s.bolt(V(p.pos.x, p.pos.y + 1, p.pos.z), chestOf(e), 0xc8a0ff); } if (ctx.input?.aim?.pressed) { const d = V(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); const L = d.length() || 1; d.divideScalar(L); if ((e.mass ?? 1) <= 1.5 && !e.heavy && !e.isBoss && e.body?.vel) { e.body.vel.x = -d.x * 14; e.body.vel.z = -d.z * 14; e.body.vel.y = 5; } else { p.vel.x = d.x * 16; p.vel.z = d.z * 16; p.vel.y = Math.max(p.vel.y, 6); } ps(ctx, 'whoosh', p.pos, { pitch: 1.3 }); s.tether = null; } } }
    const O = s.orbitBlade;
    if (O) { O.t -= dt; O.a += dt * 7; if (O.t <= 0) s.orbitBlade = null; else { const q = V(p.pos.x + Math.cos(O.a) * 2, p.pos.y + 1, p.pos.z + Math.sin(O.a) * 2); if ((O.fx = (O.fx || 0) - dt) <= 0) { O.fx = 0.05; pb(ctx, 'sparkle', q, { count: 1, color: 0x9ad8ff, size: 0.6 }); } for (const e of s.enemiesNear(q, 0.9)) { if (O.hit.has(e)) continue; O.hit.add(e); s.fxHit(e, { kind: 'slash', damage: 0.7, knock: 3 }); s.later(0.5, () => O.hit.delete(e)); } } }
  };
  const disp0 = s.sys.dispose; s.sys.dispose = () => { const i = ctx.hitHooks ? ctx.hitHooks.indexOf(stompHook) : -1; if (i >= 0) ctx.hitHooks.splice(i, 1); disp0(); };
}
