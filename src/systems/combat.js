// S1 Combat owns. ctx.combat = createCombat(ctx) (World builds it).
//   meleeArc(origin, yaw, {range, arcDeg, height, hit, owner, knock, reflect, statics, staticKind, exclude:Set, juice}) -> Entity[]
//       player-owned hits get hitstop + shake + hit sound + slash burst automatically unless juice:false
//       calls e.onHit(hit) on actors in the arc (not the owner), adds knockback (hit.knock m/s) to survivors, optionally
//       reflects enemy projectiles (reflect) and hits non-actor entities with onHit (statics: bricks, switches, crates).
//   strikeSolids(origin, yaw, {reach, half | side, height, kind, hit, owner, exclude}) -> Entity[]   what a swing of the player's does to
//       solid pieces that say `hitSurface` (Bricks): they are hit where the swing meets their surface, not by their middle, so a
//       large or turned one counts from end to end, one behind another is safe until the next swing, and so is the floor.
//   fire(projId, {from, dir, owner, speedMul, damageMul, hit}) -> Entity|null      spawns a defineProjectile part
//   explode(pos, r, hit)   onHit on actors + props in r (+ hurts the player unless hit.owner is the player)
//   aimRay() -> {origin, dir, point, entity, dist, normal, collider, camOrigin, camDir, assisted}  F3: the ONE aim service
//       (systems/aim.js getAim(ctx).trace()): camera ray through the exact crosshair point vs solids + actors; origin = chest
//   fire(..., {aimed}) F3: player shots fired while aiming are re-aimed from their real spawn point onto the crosshair target
//       (parallax + ballistic correction, aim.correctShot) unless the caller already aimed them ({aimed: true}); no `from`
//       while aiming = the held item's muzzle
//   autoAim(origin, yaw, {deg=35, range=25}) -> Entity|null  nearest enemy inside the cone with line of sight
//   hitstop(s=0.04)        tiny freeze on impact (world.timeScale + player loadout), restores any time-slow afterwards
//   reflect(proj, owner)   flip a projectile back toward where it came from, now owned by `owner`
// Wave 3 companion systems ctx.elements / ctx.teams / ctx.pals / ctx.stealth are built and ticked by World (W4 registered
//   systems, phase 'post'); they hook in through official engine hooks: ctx.hitHooks (elements + stealth around every actor's
//   onHit), ctx.targetProvider (teams) and ctx.events 'entitySpawned'. explode() feeds elemental areas + noise; fire()/meleeArc()
//   by the player make noise. Pals (friendly) are never hit by player melee and never picked by aimRay/autoAim.
// W3-12 Combat depth (docs/design/mech_combat.md B0, B9.2): the combat core every source shares.
//   sweep(shape, o) -> Entity[]   hit shapes 'arc' (cone, = meleeArc) | 'line' (thrust capsule) | 'ring' (360) | 'slam' (disc at a
//       ground point) | 'rise' (vertical capsule that launches) | 'cleave' (wide flat box) | 'trail' (capsule between two tip points).
//       o = meleeArc options + {width (line/trail radius, cleave half-width), point (slam centre), radius (slam / ring), tip, prevTip}
//   makeHit(o) -> the ONE hit vocabulary: {damage, kind, element, knock, launch (m/s up), pull (m/s toward the attacker), stagger
//       (poise damage), guardBreak 0-3, pierceArmor, weakMul, precise, mark, status:{id,t}, traits[], source:{type, id}}
//   Enemy defence vocabulary (hit hook 'defence', B0.4): guard (front 120 deg arc, level 1-3), armor (plates), weak ['back'|'top'|
//       'head'|'front'], poise (0-10; at 0 the foe is stunned 1.5 s and takes x1.5), airborne (launched foes cannot attack), shell
//       (stomp-unsafe). Read from entity.cbDef / part.props (guard, armor, poise, weak, role) / def.combat; defaults 0 = unchanged.
//       defenceOf(e), setDefence(e, spec), ROLES (12 role presets, B9.1), roleOf(e).
//   telegraph(e, {windup, counter:'parry'|'dodge'|'stomp', recover, onCommit, onRecover}) -> timeline: wind-up (white flash +
//       rising chirp, >= 0.35 s x pace), commit (rim colour: yellow parry / red dodge / blue stomp), recover (poise damage x2).
//       pace() -> 1.4 gentle | 1 normal | 0.75 sharp (level setting combatPace) scales every wind-up.
//   softTarget() -> Entity|null   nearest foe within 9 m near the stick / camera direction (ground ring tint); lunges curve to it.
//   addDamageMod(fn(hit, target, ctx) -> hit|void) -> remove   damage modifier stage (RPG kit: ctx.kits.rpg.modifyDamage too).
//   emit(name, payload)            ctx.events: weaponSwing, weaponShot, weaponHit, parry, weaponSwap, chargeFull, guarded,
//       weakHit, poiseBreak, combatKill {entity, hit, source}, telegraph {entity, counter, windup}.  squad (director.js squadDirector): commit tokens (B9.2).
import { hitview, seeHit } from './hitview.js';
import * as THREE from 'three';
import { bodyPoint } from '../play/actorFrame.js';
import { MASK } from '../core/constants.js';
import { getProjectile } from './api.js';
import { getAim } from './aim.js';
import { squadDirector } from './director.js';
import { installAlarm } from './alarm.js';
import { acquireFusion, releaseFusion } from './fusion.js';
import { styleFromSettings, releaseStyle } from './style.js';
const BESIDE = (100 * Math.PI) / 180; // how far round to his sides a foe touching him is struck

const _f = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _o = new THREE.Vector3();

export function createCombat(ctx) {
  const nearFoes = (pos,range,fn) => ctx.worldRef?._combatQuery
    ? ctx.worldRef._combatQuery(pos,range,fn)
    : ctx.world?.entitiesInRadius?.(pos,range,fn);
  // Defence state belongs to actors. A scripted telegraph or launch can
  // also target an ordinary entity. Only then use the full terrain query.
  let genericTimers=false;
  const timed=(pos,r,fn)=>genericTimers ? ctx.world?.entitiesInRadius?.(pos,r,fn) : nearFoes(pos,r,fn);
  const isPlayer = (o) => !!o && (o === ctx.player || o.isPlayer || o === 'player');
  const actorFilter = (owner) => (e) => e.isActor && !e.dead && !e.dying && e !== owner && !e.isProjectile && !e.carriedBy && !e.mountable && !e.friendly;
  let stopT = 0, stopPrev = 1, stopVal = null;
  const logged = new Set();
  const logOnce = (k, err) => { if (logged.has(k)) return; logged.add(k); console.error('[combat] ' + k, err); };
  const noise = (pos, r, o) => { try { ctx.stealth?.noise(pos, r, o); } catch (err) {} };
  // ---------------------------------------------------------------- W3-12: hit vocabulary, defence, telegraphs, soft target
  const settings = ctx.settings || {};
  const PACE = { gentle: 1.4, normal: 1, sharp: 0.75 };
  const pace = () => PACE[settings.combatPace] ?? 1;
  const damageMods = [];
  const emit = (n, p) => { try { ctx.events?.emit(n, p); } catch (e) {} };
  const fxb = (k, p, o) => { try { ctx.particles?.burst(k, p, o); } catch (e) {} };
  const sfx = (n, o) => { try { ctx.audio?.play(n, o); } catch (e) {} };
  const top = (e) => e.pos.y + (e.body?.height ?? e.height ?? 1);
  const isAirborne = (e) => !!e.body && e.body.grounded === false && (e._cbAirT > 0 || (e.body.vel?.y ?? 0) > 2) && !e.flying && !e.isFlyer;
  // defence traits: explicit entity field > part props > def.combat > role preset
  const defenceOf = (e) => {
    if (!e || !e.isActor || e.isProjectile || e === ctx.player) return null;
    if (e._cbDef !== undefined) return e._cbDef;
    const pp = e.part?.props || {}, dc = e.def?.combat || {}, src = { ...(dc || {}), ...(pp.$combat && typeof pp.$combat === 'object' ? pp.$combat : {}), ...(e.cbDef || {}) };
    for (const k of ['guard', 'armor', 'poise', 'weak', 'role', 'shell']) if (pp[k] != null && src[k] == null) src[k] = pp[k];
    const role = ROLES[src.role] || null;
    const num = (v, d) => (Number.isFinite(+v) ? +v : d);
    const guard = Math.max(0, Math.min(3, num(src.guard, role?.guard ?? 0) | 0)), armor = Math.max(0, num(src.armor, role?.armor ?? 0) | 0), poise = Math.max(0, Math.min(10, num(src.poise, role?.poise ?? 0)));
    let weak = src.weak ?? role?.weak ?? []; if (typeof weak === 'string') weak = weak.split(/[ ,]+/).filter(Boolean);
    const d = guard || armor || poise || weak.length || src.shell || role ? { guard, armor, armorMax: armor, poise, poiseMax: poise, weak, shell: !!(src.shell ?? role?.shell), role: role?.id ?? null, stunT: 0 } : null;
    e._cbDef = d; return d;
  };
  const setDefence = (e, spec) => { if (!e) return null; e.cbDef = { ...(e.cbDef || {}), ...spec }; e._cbDef = undefined; return defenceOf(e); };
  const frontal = (e, hit) => {
    // hit.dir = travel direction attacker -> target; frontal when it opposes the foe's facing (120 deg guard arc)
    const incoming=ctx.worldRef?.gravity?.hitDirection?.(e,hit)??hit.dir; let dx = incoming?.x ?? 0, dz = incoming?.z ?? 0;
    if (!(dx || dz) && !e.gravityFrame && !ctx.worldRef?.gravity?.inFrame && hit.from?.pos) { dx = e.pos.x - hit.from.pos.x; dz = e.pos.z - hit.from.pos.z; }
    const l = Math.hypot(dx, dz); if (l < 1e-5) return true;
    const fy = e.yaw ?? 0; return -(dx * Math.sin(fy) + dz * Math.cos(fy)) / l > 0.5;
  };
  const fromBehind = (e, hit) => { const incoming=ctx.worldRef?.gravity?.hitDirection?.(e,hit)??hit.dir; let dx = incoming?.x ?? 0, dz = incoming?.z ?? 0; const l = Math.hypot(dx, dz); if (l < 1e-5) return false; const fy = e.yaw ?? 0; return (dx * Math.sin(fy) + dz * Math.cos(fy)) / l > 0.5; };
  const STOMPS = new Set(['stomp', 'pound', 'dive', 'head']), BLASTS = new Set(['explosion', 'crush', 'star']);
  const defaultStagger = (h) => (h.stagger != null ? +h.stagger : STOMPS.has(h.kind) ? 4 : BLASTS.has(h.kind) ? 5 : h.kind === 'blunt' ? 2.5 : (h.damage ?? 1) * 1.6);
  const playerSourced = (h) => isPlayer(h?.from) || isPlayer(h?.owner) || isPlayer(h?.projectile?.owner);
  const ringAt = (pos, color, size = 1) => fxb('ring', pos.clone ? pos.clone() : new THREE.Vector3(pos.x, pos.y, pos.z), { color, size });
  const pop = (e, text, color) => { try { ctx.events?.emit('modDamage', { pos: new THREE.Vector3(e.pos.x, top(e) + 0.3, e.pos.z), amount: text, color, text }); } catch (err) {} };
  const defenceHook = {
    name: 'defence',
    pre(e, hit) {
      if (!hit || e.dead || e.dying) return undefined;
      const d = defenceOf(e), ps = playerSourced(hit);
      let h = hit, changed = false; const data = { wasDead: !!e.dead, ps };
      const edit = () => { if (!changed) { h = { ...hit }; changed = true; } return h; };
      const dmg0 = Number.isFinite(hit.damage) ? hit.damage : 1;
      // statuses / marks (any source)
      const es = e._es;
      if (e._cbMarked && ps) { edit().damage = (h.damage ?? 1) * 2; e._cbMarked = false; data.marked = true; }
      if (es?.hexed > 0 && !hit._hexDone) { edit().damage = (h.damage ?? 1) * 2; es.hexed = 0; data.hexed = true; }
      if (es?.brittle > 0 && (hit.kind === 'blunt' || BLASTS.has(hit.kind) || STOMPS.has(hit.kind))) { edit().damage = (h.damage ?? 1) * 2; es.brittle = 0; data.shatter = true; }
      // trait rules that depend on the target
      const tr = hit.traits;
      if (tr?.length) {
        if (tr.includes('tallorder') && isAirborne(e)) { edit().damage = (h.damage ?? 1) * 2; }
        if (tr.includes('giantkiller') && d && (d.armor > 0 || d.poiseMax > 0)) { edit().damage = (h.damage ?? 1) * 2; }
        if (tr.includes('lumber') && (e.material === 'wood' || e._mat === 'wood')) { edit().damage = (h.damage ?? 1) * 1.5; }
        if (tr.includes('lantern') && (e._mat === 'ghost' || e.material === 'ghost')) { edit().damage = (h.damage ?? 1) * 2; }
        if (tr.includes('conductor') && (e.material === 'metal' || e._mat === 'metal') && !hit.status) { edit().status = { id: 'stunned', t: 1.2 }; }
      }
      // back-stab (twins) and fabled target conditions
      if (hit.backstab && fromBehind(e, hit)) { edit().damage = (h.damage ?? 1) * (+hit.backstab > 1 ? +hit.backstab : 2); data.backstab = true; }
      if (hit.fabled?.when) {
        const w = hit.fabled.when, d0 = defenceOf(e);
        const ok = ((w === 'behind' || w === 'unseen') && fromBehind(e, hit)) || (w === 'airborne' && isAirborne(e)) || (w === 'armored' && d0 && (d0.armor > 0 || d0.guard > 0)) ||
          (w === 'burning' && es?.burn > 0) || (w === 'chilled' && (es?.chill > 0 || e.frozenT > 0)) || (w === 'wet' && es?.wet > 0) || (w === 'stunned' && (d0?.stunT > 0 || e.stopT > 0)) || (w === 'marked' && data.marked);
        if (ok) { edit().damage = (h.damage ?? 1) * (hit.fabled.mul ?? 2); data.fabled = true; }
      }
      if (d && ps) {
        const stunned = d.stunT > 0, air = isAirborne(e);
        // guard: front arc clang unless broken / from behind / blasts / launched from below / stunned
        if (d.guard > 0 && !stunned && !air && !data.hexed && !BLASTS.has(hit.kind) && !STOMPS.has(hit.kind) && !((hit.launch ?? 0) > 0 && (hit.guardBreak ?? 0) >= 1) && (hit.guardBreak ?? 0) < d.guard && (frontal(e, hit) && !hit.flank)) {
          if (d.poiseMax > 0) d.poise = Math.max(0.5, d.poise - defaultStagger(hit) * 0.5);
          const p = new THREE.Vector3(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.6, e.pos.z);
          sfx('clang', { pos: p, pitch: 1.1 + d.guard * 0.1 }); fxb('sparkle', p, { count: 10, color: 0xffffff, speed: 4 }); ringAt(p, 0xfff6a0, 0.7);
          try { e.poke?.(0.2); } catch (err) {}
          emit('guarded', { entity: e, hit, level: d.guard }); combat.lastGuard = { e, t: ctx.time };
          return { cancel: true };
        }
        // armour plates
        if (es?.brittle > 0 && d.armor > 0) d.armor = 0;
        if (d.armor > 0 && !hit.pierceArmor && !(hit.traits?.includes('piercer'))) {
          const n = hit.kind === 'blunt' || BLASTS.has(hit.kind) || hit.heavy || hit.charge ? 2 : 1;
          d.armor = Math.max(0, d.armor - n);
          const p = new THREE.Vector3(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.6, e.pos.z);
          sfx('clang', { pos: p, pitch: 0.8 }); fxb('debris', p, { count: 6 * n, speed: 5 }); pop(e, d.armor ? `ARMOUR ${d.armor}` : 'ARMOUR BROKEN', 0xc0c8d8);
          emit('armorPop', { entity: e, left: d.armor });
          if (d.poiseMax > 0) d.poise = Math.max(0, d.poise - defaultStagger(hit) * 0.5);
          return { cancel: true };
        }
        // weak points
        if (d.weak.length) {
          const hy = hit.pos ? (ctx.worldRef?.gravity?.hitHeight?.(e,hit.pos) ?? hit.pos.y-e.pos.y) : 0, hh = e.body?.height ?? e.height ?? 1;
          const ok = d.weak.some((w) => (w === 'back' && fromBehind(e, hit)) || (w === 'front' && frontal(e, hit)) || (w === 'top' && (STOMPS.has(hit.kind) || hy > hh - 0.35)) || (w === 'head' && (hit.precise || hit.projectile) && hy > hh * 0.6) || w === 'any');
          if (ok) { edit().damage = (h.damage ?? 1) * (hit.weakMul ?? 3); data.weak = true; if (d.armor > 0) d.armor = 0; }
        }
        // poise
        if (d.poiseMax > 0) {
          const st = defaultStagger(hit) * ((e._cbRecoverT > 0) ? 2 : 1) * (hit.traits?.includes('heavyhand') ? 2 : 1);
          if (stunned) { edit().damage = (h.damage ?? 1) * 1.5; }
          else { d.poise -= st; if (d.poise <= 0) { d.poise = 0; d.stunT = 1.5; data.poiseBreak = true; edit().damage = (h.damage ?? 1) * 1.5; } }
        }
      }
      // damage modifier stage (RPG kit + registered mods)
      if (damageMods.length || ctx.kits?.rpg?.modifyDamage) {
        let x = edit();
        for (const fn of damageMods) { try { const r = fn(x, e, ctx); if (r && typeof r === 'object') x = r; } catch (err) { logOnce('damageMod', err); } }
        try { const r = ctx.kits?.rpg?.modifyDamage?.(x, e, ctx); if (r && typeof r === 'object') x = r; } catch (err) { logOnce('rpg.modifyDamage', err); }
        h = x;
      }
      if (hit.mark && ps) data.mark = true;
      if (!changed && !data.mark && !hit.launch && !hit.pull && !hit.status && !ps) return undefined;
      data.dmg0 = dmg0;
      return { hit: h, data };
    },
    post(e, hit, data) {
      if (!data) return;
      const d = e._cbDef;
      if (data.mark && !e.dead) { e._cbMarked = true; fxb('sparkle', new THREE.Vector3(e.pos.x, top(e) + 0.2, e.pos.z), { count: 5, color: 0xff4dc4 }); }
      if (hit.status?.id && !e.dead) { try { ctx.elements?.setStatus?.(e, hit.status.id, hit.status.t ?? 3); } catch (err) {} }
      if (!e.dead && e.body?.vel && !e.heavy && !e.isBoss) {
        if (hit.launch > 0) { e.body.vel.y = Math.max(e.body.vel.y, hit.launch); e.body.grounded = false; e._cbAirT = 1.2; if(!e.isActor && !e.isEnemy)genericTimers=true; if ('knockT' in e) e.knockT = Math.max(e.knockT || 0, 0.9); else if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 0.9); } // knockT: helpless but flying; stopT would hold him still on the ground first
        if (hit.pull > 0 && hit.from?.pos) { const dx = hit.from.pos.x - e.pos.x, dz = hit.from.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1; e.body.vel.x = (dx / l) * hit.pull; e.body.vel.z = (dz / l) * hit.pull; }
      }
      const p = new THREE.Vector3(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.6, e.pos.z);
      if (data.weak) { fxb('star', p, { count: 10, speed: 5 }); sfx('coin', { pos: p, pitch: 1.8, volume: 0.6 }); pop(e, 'WEAK!', 0xffd23f); emit('weakHit', { entity: e, hit }); }
      if (data.poiseBreak && d) {
        if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 1.5);
        try { e.hurtFlash?.(0.6, 0xfff06a); } catch (err) {}
        ringAt(p, 0xfff06a, 1.4); sfx('clang', { pos: p, pitch: 0.6 }); pop(e, 'STAGGER!', 0xfff06a); emit('poiseBreak', { entity: e, hit });
      }
      if (data.shatter) { fxb('ice', p, { count: 14, speed: 6 }); sfx('break', { pos: p, pitch: 1.4 }); }
      if (data.ps) {
        const st = defaultStagger(hit);
        if (hit.juiceScaled !== false && (hit.stagger != null || data.weak || data.poiseBreak)) combat.hitstop(Math.min(0.09, 0.03 + st * 0.012 + (data.weak ? 0.02 : 0)));
        emit('weaponHit', { entity: e, hit, weapon: hit.source?.id ?? null, weak: !!data.weak, stagger: st });
        if (!data.wasDead && e.dead) emit('combatKill', { entity: e, hit, source: hit.source ?? null, finisher: !!hit.finisher });
      }
    },
  };
  // ---- telegraphs (B0.5): pooled rim rings at the attacker's feet
  const COUNTER = { parry: 0xffd23f, dodge: 0xff3b3b, stomp: 0x4d8dff };
  const rims = [], tl = new Set();
  const rimGeo = () => (combat._rimGeo ||= (() => { const g = new THREE.TorusGeometry(1, 0.07, 6, 28).rotateX(Math.PI / 2); g.userData.shared = true; return g; })());
  const getRim = () => {
    let r = rims.find((x) => !x.on);
    if (!r && rims.length < 24 && (ctx.root || ctx.scene)) { const m = new THREE.Mesh(rimGeo(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 6; (ctx.root || ctx.scene).add(m); r = { m, on: false }; rims.push(r); }
    if (r) { r.on = true; r.m.visible = true; } return r;
  };
  // ---- soft target ring
  let softT = 0, soft = null, softRing = null, histT = 0, fusionChecked = false, fusionOwned = false, styleOwned = false;
  // one hit application for every melee shape: hooks run inside e.onHit; knock / launch / pull push the survivor
  function applyHit(e, dir, owner, o, extra) {
    const h = { kind: 'slash', damage: 1, ...(extra || {}), ...(o.hit || {}), from: owner, dir, pos: e.pos.clone() };
    const wasDead = !!e.dead;
    try { e.onHit?.(h, ctx); } catch (err) { console.error(err); }
    const knock = o.knock ?? h.knock ?? 0;
    if (!wasDead && !e.dead && !e.isProp && e.body?.vel && knock > 0 && !e.heavy) {
      const k = knock / Math.max(1, e.mass ?? 1);
      e.body.vel.x += dir.x * k; e.body.vel.z += dir.z * k; e.body.vel.y = Math.max(e.body.vel.y, Math.min(7, 2 + k * 0.4)); e.body.grounded = false;
    }
    return h;
  }
  function juiceFor(out, o) {
    let a = null; for (const e of out) if (e.isActor && !e.isProp && !e.isProjectile) { a = e; break; }
        if (a) {
          const k = o.hit?.kind || 'slash', big = (o.hit?.damage ?? 1) >= 2 || (o.hit?.knock ?? 0) >= 9;
          combat.hitstop(big ? 0.06 : 0.04);
          _w.set(a.pos.x, a.pos.y + (a.body?.height ?? 1) * 0.55, a.pos.z);
          try {
            ctx.camera?.shake?.(big ? 0.22 : 0.12, big ? 170 : 110);
            ctx.audio?.play(k === 'blunt' || k === 'ball' ? 'kick' : k === 'shock' ? 'zap' : k === 'ice' ? 'freeze' : 'slash', { pos: _w, pitch: 0.9 + Math.random() * 0.2 });
            ctx.particles?.burst('slashArc', _w.clone(), { size: 0.9, color: o.hit?.color ?? 0xffffff });
            ctx.particles?.burst(k === 'blunt' || k === 'ball' ? 'star' : 'sparkle', _w.clone(), { count: big ? 10 : 6, speed: 4 });
          } catch (e) {}
        }
  }
  // Pieces struck on their surface. The swing is felt out with level rays, at most half a metre apart, over its real reach.
  const SHIELD = 0.3, shields = new WeakMap(); // what a swing just broke still covers what stood behind it (s)
  const bySurface = (e, kind) => e.hitSurface && kind !== 'crush'; // a crushing blow keeps its own, wider rule
  const strikeSolids = (origin, yaw, o) => {
    const out = [], world = ctx.world, owner = o.owner ?? ctx.player, reach = o.reach, hgt = o.height ?? 1.5;
    if (!isPlayer(owner) || !world?.overlapSphere || !world.raycast) return out;
    const wants = (c) => c.owner?.hitSurface && c.owner.alive !== false && !o.exclude?.has(c.owner);
    if (!world.overlapSphere({ x: origin.x, y: origin.y + hgt / 2, z: origin.z }, Math.hypot(reach + (o.side ?? 0), hgt / 2), MASK.SOLID).some(wants)) return out;
    const old = ((o.exclude && shields.get(o.exclude)) || []).filter((c) => ctx.time - c.t < SHIELD), found = new Map(), from = new THREE.Vector3(), dir = new THREE.Vector3(), n = new THREE.Vector3();
    const opts = { ignore: owner, skipOneWay: true, filter: (c) => !c.owner?.isActor }, rays = [], fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (o.side != null) { const k = Math.max(1, Math.ceil(o.side / 0.25)); for (let i = -k; i <= k; i++) rays.push([yaw, (i / k) * o.side]); }
    else { const k = Math.max(1, Math.ceil(o.half / 0.18)); for (let i = -k; i <= k; i++) rays.push([yaw + (i / k) * o.half, 0]); }
    const top = Math.max(0.3, hgt - 0.15), levels = [top]; for (let y = 0.3; y < top - 0.05; y += 0.5) levels.push(y);
    for (const y of levels) for (const [a, side] of rays) {
      from.set(origin.x + fz * side, origin.y + y, origin.z - fx * side); dir.set(Math.sin(a), 0, Math.cos(a));
      const h = world.raycast(from, dir, reach, MASK.SOLID, opts); if (!h || !wants(h.collider) || found.has(h.collider.owner)) continue;
      if (old.some(({ c }) => { const t = c.raycast(from.x, from.y, from.z, dir.x, dir.y, dir.z, h.dist, n); return t >= 0 && t < h.dist; })) continue;
      found.set(h.collider.owner, h.point.clone());
    }
    for (const [e, pos] of found) {
      const cols = e.colliders || [];
      try { e.onHit({ ...(o.hit || {}), kind: o.kind || o.hit?.kind || 'blunt', from: owner, dir: new THREE.Vector3(fx, 0, fz), pos, melee: true }, ctx); } catch (err) { console.error(err); }
      if (e.alive === false) for (const c of cols) old.push({ c, t: ctx.time });
      o.exclude?.add(e); out.push(e);
    }
    if (o.exclude) shields.set(o.exclude, old);
    return out;
  };
  const combat = {
    watch: null, // (entity, hit): told of everything the player's own meleeArc, sweep and shots hit while it is set (loadout.js, weapons with their own onUse)
    strikeSolids,
    meleeArc(origin, yaw, o = {}) {
      const range = o.range ?? 1.6, arc = ((o.arcDeg ?? 100) * Math.PI) / 360, hgt = o.height ?? 1.8, out = [];
      if (!origin || !ctx.world?.entitiesInRadius) return out;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const owner = o.owner ?? ctx.player;
      if (hitview.on) seeHit(owner, 'arc', { fan: Math.min(Math.PI, arc), x: origin.x, y: origin.y, z: origin.z, yaw, r: range, lo: -(o.below ?? 0.6), hi: hgt });
      // A foe pressed right up against him cannot be missed in front or beside him. Behind his back only by the moves that go all the way round (o.round).
      const near = o.round || !isPlayer(owner) ? Math.PI : BESIDE;
      if (hitview.on && arc < near - 0.01) seeHit(owner, 'near', { fan: near, x: origin.x, y: origin.y, z: origin.z, yaw, r: 0.5, lo: -(o.below ?? 0.6), hi: hgt });
      const inArc = (e, extra = 0) => {
        const dx = e.pos.x - origin.x, dz = e.pos.z - origin.z, d = Math.hypot(dx, dz);
        const r = e.body?.radius ?? e.radius ?? 0.4;
        if (d - r * 0.7 > range + extra) return false;
        if (e.pos.y > origin.y + hgt || e.pos.y + (e.body?.height ?? 1) < origin.y - (o.below ?? 0.6)) return false;
        const a = d > 0.2 ? Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))) : 0;
        if (a > arc + Math.atan2(r, d) && (d > 0.5 + r || a > near)) return false;
        return true;
      };
      const list = ctx.world.entitiesInRadius(origin, range + 1.5, actorFilter(owner)) || [];
      for (const e of list) {
        if (o.exclude?.has(e) || !inArc(e)) continue;
        const dir = new THREE.Vector3(e.pos.x - origin.x, 0, e.pos.z - origin.z);
        if (dir.lengthSq() < 1e-4) dir.set(fx, 0, fz); dir.normalize().lerp(_v.set(fx, 0, fz), 0.4).normalize();
        applyHit(e, dir, owner, o, null);
        out.push(e);
        o.exclude?.add(e);
      }
      if (o.reflect) {
        const ps = ctx.world.entitiesInRadius(origin, range + 1.2, (e) => e.isProjectile && e.alive !== false && !e.fromPlayer) || [];
        for (const p of ps) if (inArc(p, 1)) { combat.reflect(p, owner); out.push(p); }
      }
      if (o.statics) {
        const far = ctx.inside?.reached(origin, yaw, range).filter((e) => !out.includes(e) && !o.exclude?.has(e)) || []; // wide pieces with something inside
        const st = ctx.world.entitiesInRadius(origin, range + 1, (e) => !e.isActor && e !== owner && typeof e.onHit === 'function' && e.alive !== false && !o.exclude?.has(e) && !far.includes(e) && !bySurface(e, o.staticKind || o.hit?.kind)) || [];
        for (const e of [...far, ...st]) {
          if (!far.includes(e) && !inArc(e, 0.6)) continue;
          try { e.onHit({ ...(o.hit || {}), kind: o.staticKind || o.hit?.kind || 'blunt', from: owner, dir: new THREE.Vector3(fx, 0, fz), pos: e.pos.clone(), melee: true }, ctx); } catch (err) { console.error(err); }
          o.exclude?.add(e); out.push(e);
        }
        // his own fists and boots open a gap as wide as he is; what goes round him, and a weapon, takes all it sweeps over
        const fist = o.hit?.brawl && arc < 1.3 && (owner.radius ?? 0.4);
        if ((o.staticKind || o.hit?.kind) !== 'crush') out.push(...strikeSolids(origin, yaw, { reach: range, ...(fist ? { side: fist } : { half: Math.min(Math.PI, arc) }), height: hgt, kind: o.staticKind, hit: o.hit, owner, exclude: o.exclude }));
      }
      if (isPlayer(owner) && out.length) { noise(origin, 5, { ring: false }); if (combat.watch) for (const e of out) combat.watch(e, { ...o.hit, kind: o.staticKind || o.hit?.kind }); }
      // juice for player hits from franchise onUse code (the Loadout passes juice:false and does its own)
      if (o.juice !== false && isPlayer(owner) && out.length) juiceFor(out, o);
      return out;
    },
    reflect(p, owner = ctx.player) {
      if (!p?.body?.vel) return;
      const v = p.body.vel; const sp = Math.max(8, v.length()) * 1.2;
      const src = p.owner?.pos ?? p.spawner?.pos;
      if (src) {
        const g=ctx.worldRef?.gravity;
        if(g){
          g.aimPoint(p.owner?.pos?p.owner:p.spawner,.6,_v).sub(p.pos);
          const frame=p.gravityFrame;
          if(frame?.orbit){
            const lift=Math.min(1.5,_v.length()/sp);
            const up=p.pos.clone().set(0,1,0).applyQuaternion(frame.q);
            if(g.inFrame)up.applyQuaternion(g.inFrame.inv);
            _v.addScaledVector(up,.5*g.shotGravity(p)*lift*lift*(ctx.gravityScale??1));
          }
        }else _v.set(src.x - p.pos.x, src.y + 0.6 - p.pos.y, src.z - p.pos.z);
        v.copy(_v.normalize().multiplyScalar(sp));
      }
      else v.multiplyScalar(-1.2);
      p.owner = owner; p.spawner = null; p.fromPlayerShot = true; p.hitSet?.clear?.(); p.life = Math.max(p.life ?? 1, 1.5);
      try { ctx.audio?.play('clang', { pos: p.pos, pitch: 1.3 }); ctx.particles?.burst('sparkle', p.pos.clone(), { count: 8, color: 0xffffff }); } catch (e) {}
    },
    fire(projId, o = {}) {
      const rec = getProjectile(projId);
      if (!rec) { console.warn('[combat.fire] unknown projectile', projId); return null; }
      const pl = isPlayer(o.owner) && !o.aimed ? getAim(ctx) : null, aiming = !!pl?.aiming();
      const from = o.from || (aiming ? pl.muzzle(_o) : ctx.player ? _o.set(ctx.player.pos.x, ctx.player.pos.y + 1, ctx.player.pos.z) : _o.set(0, 0, 0));
      const dir = (o.dir ? _f.copy(o.dir) : _f.set(Math.sin(ctx.player?.yaw ?? 0), 0, Math.cos(ctx.player?.yaw ?? 0)));
      if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1); dir.normalize();
      const sp = rec.speed * (o.speedMul ?? 1);
      if (aiming) { try { pl.correctShot(from, dir, rec, sp); dir.normalize(); } catch (err) { logOnce('aim.correctShot', err); } }
      if (isPlayer(o.owner)) { const a = getAim(ctx); if (a?.aiming()) a.lastShot = { from: from.clone(), t: ctx.time ?? 0 }; } // reticle shot pulse
      const e = ctx.spawn?.(projId, { pos: [from.x, from.y - rec.radius, from.z], yawRad: Math.atan2(dir.x, dir.z), vel: [dir.x * sp, dir.y * sp, dir.z * sp] });
      if (e) {
        e.owner = o.owner ?? null; if (isPlayer(o.owner)) e.fromPlayerShot = true;
        if (o.damageMul && e.rec) e.damageMul = o.damageMul;
        if (o.hit) e.hitOverride = o.hit; if (combat.watch && isPlayer(o.owner)) e.struck = combat.watch;
        if (e.body?.vel) e.body.vel.set(dir.x * sp, dir.y * sp, dir.z * sp);
        e.yaw = Math.atan2(dir.x, dir.z);
        if (e.fromPlayerShot) noise(from, 7, { ring: false });
      }
      return e;
    },
    explode(pos, r = 3, hit = {}) {
      if (!pos) return;
      const p = pos.isVector3 ? pos.clone() : new THREE.Vector3(pos[0] ?? pos.x, pos[1] ?? pos.y, pos[2] ?? pos.z);
      try {
        ctx.particles?.burst('fire', p, { count: 22, speed: 6, size: 1.2 }); ctx.particles?.burst('ring', p, { size: r }); ctx.particles?.burst('smoke', p, { count: 10 });
        ctx.audio?.play(hit.sfx || 'explode', { pos: p });
        const pl = ctx.player; const d = pl?.pos ? pl.pos.distanceTo(p) : 99; ctx.camera?.shake?.(Math.max(0.12, 0.5 - d * 0.02), 320);
      } catch (e) {}
      if (hitview.on) seeHit(hit.owner ?? hit.from ?? combat, 'blast', { ball: r, x: p.x, y: p.y, z: p.z });
      const list = ctx.world?.entitiesInRadius?.(p, r, (e) => e.isActor && !e.dead && !e.dying && !e.isProjectile && e !== hit.owner && !e.carriedBy) || [];
      for (const e of list) {
        const dir = new THREE.Vector3(e.pos.x - p.x, 0, e.pos.z - p.z); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
        try { e.onHit?.({ kind: 'explosion', damage: 2, ...hit, dir, pos: p.clone() }, ctx); } catch (err) { console.error(err); } hit.struck?.(e, { kind: 'explosion', ...hit });
      }
      const st = ctx.world?.entitiesInRadius?.(p, r, (e) => !e.isActor && typeof e.onHit === 'function' && typeof e.onElement !== 'function' && e.alive !== false && e !== ctx.player) || [];
      for (const e of st) { try { e.onHit({ kind: 'explosion', damage: 2, ...hit, dir: new THREE.Vector3(0, 1, 0), pos: p.clone() }, ctx); } catch (err) { console.error(err); } hit.struck?.(e, { kind: 'explosion', ...hit }); }
      // W3: elemental areas (fire blasts light oil / crates, water douses, shock electrifies plates...) + a loud noise
      try { const el = hit.element ?? ({ fire: 'fire', ice: 'ice', shock: 'shock', water: 'water' })[hit.kind] ?? (hit.kind === 'explosion' || !hit.kind ? 'fire' : null); if (el) ctx.elements?.area(p, r, el, { from: hit.owner ?? hit.from, damage: hit.damage ?? 2 }); } catch (err) { logOnce('elements.area', err); }
      noise(p, Math.max(8, r * 4), { fromPlayer: isPlayer(hit.owner) });
      const pl = ctx.player;
      if (pl && !pl.dead && !isPlayer(hit.owner) && !pl.invincible && pl.pos.distanceTo(p) < r + 0.3) { try { pl.hurt?.(1, { from: p.clone(), knockback: true, reason: 'explosion' }); } catch (e) {} }
      else if (pl && !pl.dead && isPlayer(hit.owner) && pl.pos.distanceTo(p) < r * 0.8 && hit.selfPush !== false) {
        // rocket-jump style shove for the player's own blasts (no damage)
        _v.set(pl.pos.x - p.x, 0, pl.pos.z - p.z); const l = _v.length() || 1; _v.multiplyScalar(5 / l); _v.y = 6;
        try { if (pl.vel) { pl.vel.x += _v.x; pl.vel.z += _v.z; pl.vel.y = Math.max(pl.vel.y, _v.y); } } catch (e) {}
      }
    },
    // ---- aiming
    aimRay() {
      const a = getAim(ctx); if (!a) return null;
      return a.trace();
    },
    autoAim(origin, yaw, o = {}) {
      const deg = ((o.deg ?? 35) * Math.PI) / 180, range = o.range ?? 25;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      let best = null, bs = Infinity;
      for (const e of ctx.world?.entitiesInRadius?.(origin, range, (e) => (e.isEnemy || o.things && e.punchable) && !e.dead && !e.dying && !e.friendly && !e.carriedBy && e !== o.except) || []) {
        const center=bodyPoint(ctx,e,(e.body?.height??1)*.5,_w);
        const dx=center.x-origin.x, dz=center.z-origin.z, dy=center.y-origin.y, d=Math.hypot(dx,dz);
        if (d < 0.3) continue;
        const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
        if (ang > deg || Math.abs(dy) > d * 0.9 + 2) continue;
        const score = d * (1 + ang * 2);
        if (score >= bs) continue;
        _w.set(dx, dy, dz); const l = _w.length(); _w.divideScalar(l);
        let blocked = null; try { blocked = ctx.world.raycast(origin, _w, l - (e.body?.radius ?? 0.4), MASK.SOLID); } catch (err) { blocked = null; }
        if (blocked && blocked.collider?.owner !== e) continue;
        bs = score; best = e;
      }
      return best;
    },
    // ---- W3-12 combat core
    pace, ROLES, defenceOf, setDefence, isAirborne, emit,
    makeHit(o = {}) {
      return { damage: 1, kind: 'slash', knock: 0, launch: 0, pull: 0, stagger: null, guardBreak: 0, pierceArmor: false, weakMul: 3, mark: false, status: null, traits: null, source: null, ...o };
    },
    addDamageMod(fn) { if (typeof fn !== 'function') return () => {}; damageMods.push(fn); return () => { const i = damageMods.indexOf(fn); if (i >= 0) damageMods.splice(i, 1); }; },
    sweep(shape, o = {}) {
      if (shape === 'arc' || !shape) return combat.meleeArc(o.origin, o.yaw ?? 0, o);
      const origin = o.origin; if (!origin || !ctx.world?.entitiesInRadius) return [];
      const yaw = o.yaw ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw), range = o.range ?? 2, hgt = o.height ?? 1.8;
      const owner = o.owner ?? ctx.player, out = [];
      let cx = origin.x, cz = origin.z, test;
      const radius = (e) => e.body?.radius ?? e.radius ?? 0.4;
      const yOk = (e, lo = -0.6, hi = hgt) => !(e.pos.y > origin.y + hi || e.pos.y + (e.body?.height ?? 1) < origin.y + lo);
      if (shape === 'line') { const w = o.width ?? 0.65; test = (e) => { const dx = e.pos.x - origin.x, dz = e.pos.z - origin.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); return along > -0.3 && along < range + radius(e) && side < w + radius(e) && yOk(e); }; cx += fx * range * 0.5; cz += fz * range * 0.5; }
      else if (shape === 'ring') { test = (e) => Math.hypot(e.pos.x - origin.x, e.pos.z - origin.z) - radius(e) < range && yOk(e); }
      else if (shape === 'slam') { const p = o.point || { x: origin.x + fx * range * 0.6, y: origin.y, z: origin.z + fz * range * 0.6 }; cx = p.x; cz = p.z; const r = o.radius ?? 2.2; test = (e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) - radius(e) < r && Math.abs(e.pos.y - p.y) < 1.4; }
      else if (shape === 'rise') { const px = origin.x + fx * range * 0.6, pz = origin.z + fz * range * 0.6; cx = px; cz = pz; test = (e) => Math.hypot(e.pos.x - px, e.pos.z - pz) - radius(e) < (o.width ?? 1.2) && yOk(e, -0.6, 3.6); }
      else if (shape === 'cleave') { const hw = o.width ?? 1.4; test = (e) => { const dx = e.pos.x - origin.x, dz = e.pos.z - origin.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); return along > -0.2 && along < range + radius(e) && side < hw + radius(e) && yOk(e); }; cx += fx * range * 0.5; cz += fz * range * 0.5; }
      else if (shape === 'trail') { const a = o.prevTip || origin, b = o.tip || { x: origin.x + fx * range, y: origin.y + 1, z: origin.z + fz * range }; const w = o.width ?? 0.7; cx = (a.x + b.x) / 2; cz = (a.z + b.z) / 2;
        test = (e) => { const abx = b.x - a.x, abz = b.z - a.z, L2 = abx * abx + abz * abz || 1e-6; const t = Math.max(0, Math.min(1, ((e.pos.x - a.x) * abx + (e.pos.z - a.z) * abz) / L2)); return Math.hypot(e.pos.x - (a.x + abx * t), e.pos.z - (a.z + abz * t)) - radius(e) < w && yOk(e); }; }
      else return combat.meleeArc(origin, yaw, o);
      if (hitview.on) {
        const at = { x: origin.x, y: origin.y, z: origin.z, yaw, r: range, lo: -0.6, hi: hgt };
        if (shape === 'line' || shape === 'cleave') Object.assign(at, { box: o.width ?? (shape === 'line' ? 0.65 : 1.4), back: shape === 'line' ? 0.3 : 0.2 });
        else if (shape === 'trail') { const a = o.prevTip || origin, b = o.tip || { x: origin.x + fx * range, z: origin.z + fz * range }, w = o.width ?? 0.7; Object.assign(at, { box: w, back: w, x: a.x, z: a.z, r: Math.hypot(b.x - a.x, b.z - a.z) + w, yaw: Math.atan2(b.x - a.x, b.z - a.z) }); }
        else { at.fan = Math.PI; if (shape === 'slam') Object.assign(at, { x: cx, z: cz, y: o.point?.y ?? origin.y, r: o.radius ?? 2.2, lo: -1.4, hi: 1.4 }); else if (shape === 'rise') Object.assign(at, { x: cx, z: cz, r: o.width ?? 1.2, hi: 3.6 }); }
        seeHit(owner, 'sweep', at);
      }
      const reach = shape === 'slam' ? (o.radius ?? 2.2) + 1.5 : range + 2;
      const c = _w.set(cx, origin.y, cz);
      for (const e of ctx.world.entitiesInRadius(c, reach + (shape === 'trail' ? range : 0), actorFilter(owner)) || []) {
        if (o.exclude?.has(e) || !test(e)) continue;
        const dir = new THREE.Vector3(e.pos.x - (shape === 'slam' || shape === 'ring' ? cx : origin.x), 0, e.pos.z - (shape === 'slam' || shape === 'ring' ? cz : origin.z));
        if (dir.lengthSq() < 1e-4) dir.set(fx, 0, fz); dir.normalize();
        if (shape === 'line' || shape === 'cleave' || shape === 'rise') dir.lerp(_v.set(fx, 0, fz), 0.6).normalize();
        applyHit(e, dir, owner, o, shape === 'rise' ? { launch: 7 } : null);
        out.push(e); o.exclude?.add(e);
      }
      if (o.reflect) for (const p of ctx.world.entitiesInRadius(c, reach, (e) => e.isProjectile && e.alive !== false && !e.fromPlayer) || []) if (test(p)) { combat.reflect(p, owner); out.push(p); }
      const far = o.statics && ctx.inside?.reached(origin, yaw, range).filter((e) => !out.includes(e) && !o.exclude?.has(e)) || []; // wide pieces with something inside
      if (o.statics) for (const e of [...far, ...(ctx.world.entitiesInRadius(c, reach, (x) => !x.isActor && x !== owner && typeof x.onHit === 'function' && x.alive !== false && !o.exclude?.has(x) && !far.includes(x) && !bySurface(x, o.staticKind || o.hit?.kind)) || [])]) {
        if (!far.includes(e) && !test(e)) continue;
        try { e.onHit({ ...(o.hit || {}), kind: o.staticKind || o.hit?.kind || 'blunt', from: owner, dir: new THREE.Vector3(fx, 0, fz), pos: e.pos.clone(), melee: true }, ctx); } catch (err) { console.error(err); }
        o.exclude?.add(e); out.push(e);
      }
      if (o.statics && (o.staticKind || o.hit?.kind) !== 'crush') {
        const to = shape === 'slam' ? Math.hypot(cx - origin.x, cz - origin.z) + (o.radius ?? 2.2) : shape === 'rise' ? range * 0.6 + (o.width ?? 1.2) : range;
        out.push(...strikeSolids(origin, yaw, { reach: to, ...(shape === 'line' || shape === 'cleave' ? { side: o.width ?? (shape === 'line' ? 0.65 : 1.4) } : { half: shape === 'ring' ? Math.PI : Math.PI / 4 }), height: Math.min(hgt, 1.8), kind: o.staticKind, hit: o.hit, owner, exclude: o.exclude }));
      }
      if (isPlayer(owner) && out.length) { noise(origin, 5, { ring: false }); if (combat.watch) for (const e of out) combat.watch(e, { ...o.hit, kind: o.staticKind || o.hit?.kind }); if (o.juice !== false) juiceFor(out, o); }
      return out;
    },
    // telegraph(e, spec) -> timeline {phase:'windup'|'commit'|'recover'|'done', t, cancel()}
    telegraph(e, s = {}) {
      if (!e) return null;
      const k = pace(), wind = Math.max(0.35, (s.windup ?? 0.5)) * k, commit = Math.max(0.05, s.commit ?? 0.25), rec = Math.max(0.4, s.recover ?? 0.5);
      for (const x of tl) if (x.e === e && x.phase !== 'done') x.cancel();
      const rim = getRim(), col = COUNTER[s.counter] ?? COUNTER.dodge;
      const T = { e, s, phase: 'windup', t: 0, wind, commit, rec, rim, col, cancel() { T.phase = 'done'; if (T.rim) { T.rim.on = false; T.rim.m.visible = false; T.rim = null; } e._cbRecoverT = 0; } };
      try { e.hurtFlash?.(Math.min(0.6, wind), 0xffffff); } catch (err) {}
      sfx('ui', { pos: e.pos, pitch: 0.8, volume: 0.45 });
      e._cbTele = T; tl.add(T); emit('telegraph', { entity: e, counter: s.counter || 'dodge', windup: wind, id: s.id || null }); return T;
    },
    softTarget() { return soft && !soft.dead && !soft.dying ? soft : null; },
    hitstop(s = 0.04, long = false) {
      const lo0 = ctx.player?.loadout; if (lo0) lo0.hitstopT = Math.max(lo0.hitstopT || 0, s);
      if (typeof ctx.hitstop === 'function') { try { ctx.hitstop(s, long); } catch (e) {} return; } // World freezes actors (not projectiles)
      const w = ctx.worldRef; if (!w) return;
      if (stopT <= 0) { stopPrev = Number.isFinite(w.timeScale) ? w.timeScale : 1; stopVal = stopPrev * 0.04; w.timeScale = stopVal; }
      stopT = Math.max(stopT, s);
      const lo = ctx.player?.loadout; if (lo) lo.hitstopT = Math.max(lo.hitstopT || 0, s);
    },
    update(dt) {
      const a = getAim(ctx); if (a && a.hitT > 0) a.hitT = Math.max(0, a.hitT - dt);
      try { combat._coreUpdate(dt); } catch (err) { logOnce('core.update', err); }
      if (stopT > 0) {
        stopT -= dt;
        if (stopT <= 0) { const w = ctx.worldRef; if (w && w.timeScale === stopVal) w.timeScale = stopPrev; stopVal = null; }
      }
    },
    _coreUpdate(dt) {
      // foe position history (Deja Vu fusion) and always-on fusion (level setting fusion: 'on' | 'discovered-only' | 'off')
      if ((histT -= dt) <= 0 && ctx.player?.pos) { histT = 0.25; const H = (ctx.__cbFoeHist ||= new WeakMap()); for (const f of nearFoes(ctx.player.pos, 30, (x) => x.isEnemy && !x.dead) || []) { let h = H.get(f); if (!h) H.set(f, (h = [])); h.push(f.pos.clone()); if (h.length > 12) h.shift(); } }
      if (!fusionChecked) { fusionChecked = true; { const m = ctx.settings?.fusion; if (m === 'on' || m === 'discovered-only') { try { const sys = acquireFusion(ctx); if (sys) { sys.only = m === 'discovered-only' ? 'discovered' : null; fusionOwned = true; } } catch (err) { logOnce('fusion', err); } } else if (m === 'off') ctx.fusionOff = true; }
        try { if (styleFromSettings(ctx)) styleOwned = true; } catch (err) { logOnce('style', err); } }
      // telegraph timelines
      for (const T of tl) {
        if (T.phase === 'done') { tl.delete(T); continue; }
        const e = T.e; if (!e || e.dead || e.alive === false || e.stopT > 0.2 && T.phase === 'windup') { if (e?.stopT > 0.2 && T.phase === 'windup') emit('telegraphInterrupted', { entity: e }); T.cancel(); tl.delete(T); continue; }
        T.t += dt;
        if (T.rim) {
          const r = (e.body?.radius ?? 0.5) * 1.6 + 0.2, m = T.rim.m; m.position.set(0,.06,0);
          if(e.gravityFrame){m.quaternion.copy(e.gravityFrame.q);m.position.applyQuaternion(e.gravityFrame.q)}else m.quaternion.identity();
          m.position.add(e.pos);
          if (T.phase === 'windup') { const k = Math.min(1, T.t / T.wind); m.scale.setScalar(r * (1.6 - 0.6 * k)); m.material.color.setHex(0xffffff); m.material.opacity = 0.35 + 0.5 * k; if (((T.t * 8) | 0) !== (((T.t - dt) * 8) | 0)) sfx('ui', { pos: e.pos, pitch: 0.8 + k * 0.9, volume: 0.25 }); }
          else if (T.phase === 'commit') { m.scale.setScalar(r); m.material.color.setHex(T.col); m.material.opacity = 0.95; }
          else { m.scale.setScalar(r * (1 + (T.t / T.rec) * 0.4)); m.material.opacity = 0.5 * (1 - T.t / T.rec); }
        }
        if (T.phase === 'windup' && T.t >= T.wind) { T.phase = 'commit'; T.t = 0; try { if(e.gravityFrame)ctx.worldRef.gravity.run(e,()=>T.s.onCommit?.(T),true);else T.s.onCommit?.(T); } catch (err) { logOnce('telegraph.commit', err); } }
        else if (T.phase === 'commit' && T.t >= T.commit) { T.phase = 'recover'; T.t = 0; e._cbRecoverT = T.rec; if(!e.isActor && !e.isEnemy)genericTimers=true; try { if(e.gravityFrame)ctx.worldRef.gravity.run(e,()=>T.s.onRecover?.(T),true);else T.s.onRecover?.(T); } catch (err) { logOnce('telegraph.recover', err); } }
        else if (T.phase === 'recover' && T.t >= T.rec) { T.cancel(); tl.delete(T); try { T.s.onDone?.(T); } catch (err) {} }
      }
      // defence timers (stun recover, airborne)
      for (const e of timed(ctx.player?.pos ?? _w.set(0, 0, 0), 60, (x) => x._cbDef || x._cbAirT > 0 || x._cbRecoverT > 0) || []) {
        if (e._cbAirT > 0) { e._cbAirT -= dt; if (e.body?.grounded && e._cbAirT < 1.0) e._cbAirT = 0; }
        if (e._cbRecoverT > 0) e._cbRecoverT -= dt;
        const d = e._cbDef; if (!d) continue;
        if (d.stunT > 0) { d.stunT -= dt; if (Math.random() < dt * 10) fxb('star', new THREE.Vector3(e.pos.x, top(e) + 0.2, e.pos.z), { count: 1, speed: 1 }); if (d.stunT <= 0) d.poise = d.poiseMax; }
        else if (d.poiseMax > 0 && d.poise < d.poiseMax) d.poise = Math.min(d.poiseMax, d.poise + dt * 0.6);
      }
      // soft target (B0.6): every 0.1 s, nearest foe in 9 m within 70 deg of the stick (or camera) direction
      if ((softT -= dt) <= 0) {
        softT = 0.1; const p = ctx.player; let best = null;
        if (p?.pos && !p.dead) {
          let yaw = ctx.camera?.yaw ?? p.yaw; const w = p._wish?.(ctx.input || {}); if (w && w.mag > 0.3) yaw = Math.atan2(w.x, w.z);
          const fx = Math.sin(yaw), fz = Math.cos(yaw); let bs = Infinity;
          for (const e of nearFoes(p.pos, 9, (x) => x.isEnemy && !x.dead && !x.dying && !x.friendly && !x.isPal && !x.isProjectile && !x.inactive) || []) {
            const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1e-3, c = (dx * fx + dz * fz) / d;
            if (c < 0.34 && d > 2.2) continue;
            const sc = d * (1.6 - c); if (sc < bs) { bs = sc; best = e; }
          }
        }
        soft = best;
      }
      if (soft && (ctx.root || ctx.scene) && ctx.player?.loadout?.activeRec) {
        if (!softRing) { softRing = new THREE.Mesh(rimGeo(), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.55, depthWrite: false })); softRing.frustumCulled = false; (ctx.root || ctx.scene).add(softRing); }
        softRing.visible = true; softRing.position.set(soft.pos.x, soft.pos.y + 0.04, soft.pos.z); softRing.scale.setScalar((soft.body?.radius ?? 0.5) * 1.3 + 0.15);
        const d = soft._cbDef; softRing.material.color.setHex(d?.stunT > 0 ? 0xfff06a : d?.guard ? 0x9fd8ff : 0xff8a3d);
      } else if (softRing) softRing.visible = false;
    },
    dispose() {
      for (const r of rims) { r.m.parent?.remove(r.m); r.m.material.dispose(); } rims.length = 0; tl.clear();
      if (softRing) { softRing.parent?.remove(softRing); softRing.material.dispose(); softRing = null; }
      try { combat.squad?.dispose?.(); combat.alarm?.dispose?.(); } catch (e) {}
      if (fusionOwned) { fusionOwned = false; try { releaseFusion(ctx); } catch (e) {} }
      if (styleOwned) { styleOwned = false; try { releaseStyle(ctx, 'settings'); } catch (e) {} }
      const hk = ctx.hitHooks, i = hk ? hk.indexOf(defenceHook) : -1; if (i >= 0) hk.splice(i, 1);
    },
  };
  if (Array.isArray(ctx.hitHooks)) ctx.hitHooks.push(defenceHook);
  try { combat.squad = squadDirector(ctx, combat); } catch (e) { combat.squad = null; }
  combat.alarm = installAlarm(ctx); // foes near one that is hit look up
  ctx.rewind?.add({ name: 'combat', roots: [damageMods], get: () => [stopT, stopPrev, stopVal, softT, soft, histT, fusionChecked, fusionOwned, styleOwned], set: (v) => { [stopT, stopPrev, stopVal, softT, soft, histT, fusionChecked, fusionOwned, styleOwned] = v; } }); // checkpoint rewind (play/rewind.js)
  return combat;
}

// B9.1 enemy combat roles: defence presets + the behaviour the role foe (kit_combat.js cb_foe) runs. Any enemy can take a role
// through its `role` prop / cbDef; the preset only sets defaults (explicit guard / armor / poise / weak win).
export const ROLES = Object.fromEntries([
  ['fodder', 'Fodder', 'Keep moving: walks in, one telegraphed swipe', {}],
  ['guard', 'Guard', 'Get behind it, break its guard or parry: front shield, turns slowly', { guard: 1, poise: 4, weak: ['back'] }],
  ['lancer', 'Lancer', 'Sidestep: long wind-up straight charge, stuck in walls if it misses', { poise: 3, weak: ['back'] }],
  ['lobber', 'Lobber', 'Close the distance or bat its shots back: arcing bombs with ground markers', {}],
  ['sniper', 'Sniper', 'Use cover or reflect: a laser line, then a fast shot', { weak: ['head'] }],
  ['leaper', 'Leaper', 'Look up: jumps onto your spot with a shadow marker', { weak: ['top'] }],
  ['swarm', 'Swarm', 'Use area verbs: many weak units', {}],
  ['support', 'Support', 'Prioritise: shields and heals the others, flees', { poise: 2 }],
  ['summoner', 'Summoner', 'Interrupt: channels to add fodder; any stagger stops it', { poise: 3 }],
  ['tank', 'Tank', 'Manage poise and use heavy verbs: armour plates, slow area slam', { armor: 3, poise: 8 }],
  ['trickster', 'Trickster', 'Read tells: teleports and fakes out', {}],
  ['hazard', 'Hazard-maker', 'Control the ground: leaves oil, ice or fire surfaces', { poise: 2 }],
].map(([id, label, desc, d]) => [id, { id, label, desc, ...d }]));
export const roleOf = (e) => e?._cbDef?.role ?? e?.cbDef?.role ?? e?.part?.props?.role ?? null;
