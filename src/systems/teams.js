// W3-24 Allegiance matrix (stream W3-creatures). ctx.teams = createTeams(ctx) (built + ticked by World: registered system, phase 'post').
//
// team: entity.team ?? part.props.team ?? def.franchise ?? 'wild'; the player and pals are 'player'.
// settings.hostility: 'default' (enemies only hate the player; legacy behaviour) | 'teams' (different teams fight) |
//   'ffa' (every enemy for itself) | { mode?, pairs: [['realm','gloom'], ...], matrix: { red: { blue: true } } }.
//   Parts may switch it at runtime: ctx.teams.setMode('teams') (team flags with war=true, the arena spectator booth).
// Targeting: installs ctx.targetProvider = resolve (play/Actor.js getTarget(), used by EnemyBase.plr() and Actor
//   dirToPlayer / distToPlayer / facePlayer; subclasses that override those keep their own logic):
//     pal treat lure -> stealth gate -> nearest hostile actor (retargeted every 0.25 s: pals always, other teams when
//     hostility is on) -> the player (unless spectating). Enemies join the roster on ctx.events 'entitySpawned'. Targets get
//     a hurt(n, opts) shim so enemy AI that "hurts the player" damages whoever it is chasing. Contact damage between hostile
//     actors is simulated here, and enemy shots hit hostile enemies (projectileKit skips enemies; we route those hits ourselves).
// Team rings (floor decals in team colours) show under every enemy while hostility is on. Announces the winning team.
import * as THREE from 'three';
import { FRANCHISES } from '../core/constants.js';

export const TEAM_COLORS = { red: 0xff4d4d, blue: 0x4d8dff, green: 0x52d06a, gold: 0xffc61a, purple: 0x9b6bff, orange: 0xff9a2e, teal: 0x2ec4b6, pink: 0xff7ab8, player: 0xff7ab8, wild: 0xb9c2cf };
for (const f of FRANCHISES) if (TEAM_COLORS[f.id] == null) TEAM_COLORS[f.id] = f.id === 'star' ? 0x39e6ff : f.color;
export const teamColor = (t) => TEAM_COLORS[t] ?? (((Math.abs(hashStr(String(t))) % 0xffffff) | 0x404040) >>> 0);
function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
const label = (t) => (typeof t === 'string' ? t.charAt(0).toUpperCase() + t.slice(1) : String(t));

let RING_G = null; const RING_M = new Map();
function ringGeo() { if (!RING_G) { RING_G = new THREE.RingGeometry(0.62, 0.86, 28); RING_G.rotateX(-Math.PI / 2); RING_G.userData.shared = true; } return RING_G; }
function ringMat(c) { let m = RING_M.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); RING_M.set(c, m); } return m; }

function parseHostility(h) {
  if (h == null || h === '' || h === false) return { mode: 'default', M: null };
  if (typeof h === 'string') { const s = h.toLowerCase(); return { mode: s === 'teams' || s === 'war' || s === 'on' ? 'teams' : s === 'ffa' || s === 'all' || s === 'chaos' ? 'ffa' : 'default', M: null }; }
  if (h === true) return { mode: 'teams', M: null };
  if (typeof h === 'object') {
    const M = {};
    const add = (a, b) => { (M[a] ||= {})[b] = true; (M[b] ||= {})[a] = true; };
    if (Array.isArray(h.pairs)) for (const p of h.pairs) if (Array.isArray(p) && p.length >= 2) add(String(p[0]), String(p[1]));
    if (h.matrix && typeof h.matrix === 'object') for (const a in h.matrix) for (const b in h.matrix[a] || {}) if (h.matrix[a][b]) add(a, b);
    const base = typeof h.mode === 'string' ? parseHostility(h.mode).mode : 'default';
    return { mode: Object.keys(M).length ? 'matrix' : base, M, base };
  }
  return { mode: 'default', M: null };
}

const _v = new THREE.Vector3();
let UID = 0;

export function createTeams(ctx) {
  const parsed = parseHostility(ctx.settings?.hostility);
  const patched = [];
  let retT = 0, contT = 0, winT = 1, lastTeams = 0, ringsOn = false;
  function shimHurt(n, o) {
    const t = this; if (!t || t.dead || t.dying || t.alive === false) return false;
    if ((t._w3hurtCd ?? -1) > ctx.time) return false;
    t._w3hurtCd = ctx.time + 0.45;
    const from = o?.from?.isVector3 ? o.from : null;
    const dir = from ? new THREE.Vector3(t.pos.x - from.x, 0, t.pos.z - from.z) : null; if (dir && dir.lengthSq() > 1e-6) dir.normalize();
    try { t.onHit?.({ kind: 'blunt', damage: Number.isFinite(n) ? n : 1, knock: 6, from, dir, teamHit: true }, ctx); } catch (e) { console.error(e); }
    return true;
  }
  const T = {
    mode: parsed.mode, M: parsed.M, patched,
    get enabled() { return T.mode !== 'default'; },
    setMode(m) {
      const p = typeof m === 'object' ? parseHostility(m) : parseHostility(String(m));
      if (p.mode === T.mode && !p.M) return;
      T.mode = p.mode; if (p.M) T.M = p.M; retT = 0; winT = 1.5; lastTeams = 0;
    },
    teamOf(e) {
      if (!e) return null;
      if (e === ctx.player || e.isPlayer || e === 'player' || e.isPal || e.friendly) return 'player';
      if (T.mode === 'ffa' && e.isActor) return 'solo' + (e._w3uid ??= ++UID);
      return e.team ?? e.part?.props?.team ?? e.def?.franchise ?? 'wild';
    },
    hostile(a, b) {
      if (!a || !b || a === b) return false;
      const ta = T.teamOf(a), tb = T.teamOf(b);
      if (ta === tb || ta === 'neutral' || tb === 'neutral') return false;
      if (ta === 'player' || tb === 'player') return true;
      if (T.mode === 'default') return false;
      if (T.mode === 'matrix') return !!T.M?.[ta]?.[tb] || (parsed.base === 'teams' || parsed.base === 'ffa');
      return true;
    },
    // ---------------------------------------------------------------- roster (enemies that hunt: isEnemy actors, not pals)
    patch(e) {
      if (!e || e._w3team || !e.isActor || !e.isEnemy || e.isPal || e.isProjectile) return;
      e._w3team = true; patched.push(e);
    },
    resolve(e) {
      const lure = ctx.pals?.lure?.(e); if (lure) return lure;
      const g = ctx.stealth?.gate?.(e); if (g !== undefined) return g;
      const t = e._w3t; if (t && !t.dead && !t.dying && t.alive !== false) return t;
      const p = ctx.player; if (!p || p.dead || !p.pos) return null;
      if (p.mounted?.isSpectatorBooth) return null;
      return p;
    },
    damage(target, n, o) { if (!target) return false; if (typeof target.hurt === 'function') return target.hurt(n, o); return shimHurt.call(target, n, o); },
    // ---------------------------------------------------------------- tick
    update(dt) {
      const p = ctx.player;
      const spectating = !!p?.mounted?.isSpectatorBooth;
      const palsN = ctx.pals?.count ?? 0;
      const need = palsN > 0 || T.enabled;
      if ((retT -= dt) <= 0) {
        retT = 0.25;
        let k = 0;
        for (let i = 0; i < patched.length; i++) { const e = patched[i]; if (e.alive === false || (e.dead && !e.dying)) continue; patched[k++] = e; }
        patched.length = k;
        for (const e of patched) {
          if (e.dead || e.dying || e._act === 2) { e._w3t = null; continue; }
          if (!need) { e._w3t = null; continue; }
          let best = null, bd = 14 * 14;
          const list = ctx.world?.entitiesInRadius?.(e.pos, 14, (x) => x !== e && x.isActor && !x.dead && !x.dying && !x.isProp && !x.isProjectile && (x.isEnemy || x.isPal) && !(x.ko > 0)) || [];
          for (const x of list) { if (!T.hostile(e, x)) continue; const d = x.pos.distanceToSquared(e.pos); if (d < bd) { bd = d; best = x; } }
          if (best && !spectating && p && !p.dead && p.pos && p.pos.distanceToSquared(e.pos) < bd) best = null; // the player is closer
          if (best) { if (typeof best.hurt !== 'function') best.hurt = shimHurt; if (!('vel' in best) && best.body?.vel) best.vel = best.body.vel; }
          e._w3t = best;
        }
        if (T.enabled) T._rings();
      }
      // contact damage between hostile actors (chasers bump each other like they bump the player)
      if (need && (contT -= dt) <= 0) {
        contT = 0.05;
        for (const e of patched) {
          const t = e._w3t; if (!t || e.dead || e.dying || !(e.contactDamage > 0) || e.frozenT > 0 || e.noContact) continue;
          if (t.dead || t.dying || t.alive === false) continue;
          const rr = (e.body?.radius ?? 0.5) + (t.body?.radius ?? 0.5) + 0.15;
          const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z; if (dx * dx + dz * dz > rr * rr) continue;
          if (t.pos.y > e.pos.y + (e.body?.height ?? 1) || e.pos.y > t.pos.y + (t.body?.height ?? 1)) continue;
          if ((e._w3cd ?? -1) > ctx.time) continue; e._w3cd = ctx.time + 0.8;
          T.damage(t, e.contactDamage, { from: e.pos.clone() });
          try { e.poke?.(0.3); } catch (err) {}
        }
      }
      // enemy shots hit hostile enemies while hostility is on
      if (T.enabled) {
        const pl = ctx.projectiles || [];
        for (const pr of pl) {
          if (!pr || pr.alive === false || pr.fromPlayer || !pr.owner?.isActor || !pr.owner.isEnemy || typeof pr.makeHit !== 'function') continue;
          const r = (pr.rec?.radius ?? 0.2) + 0.3;
          const c = pr.center ? pr.center(_v) : _v.copy(pr.pos);
          const list = ctx.world?.entitiesInRadius?.(c, r, (x) => x.isEnemy && x !== pr.owner && x.isActor && !x.dead && !x.dying && !x.isProjectile) || [];
          for (const x of list) {
            if (pr.hitSet?.has(x) || !T.hostile(pr.owner, x)) continue;
            pr.hitSet?.add(x);
            try { x.onHit?.(pr.makeHit(x), ctx); } catch (err) { console.error(err); }
            if (!pr.rec?.returns && (pr.pierceLeft-- <= 0)) { try { pr.impact?.(x, c.clone(), null); } catch (err) {} break; }
          }
        }
      }
      // team ring decals + winner announcement
      if (T.enabled !== ringsOn) T._rings();
      if (T.enabled && (winT -= dt) <= 0) {
        winT = 1;
        const alive = new Map();
        for (const e of patched) if (!e.dead && !e.dying && e.alive !== false) { const t = T.teamOf(e); alive.set(t, (alive.get(t) || 0) + 1); }
        const n = alive.size;
        if (lastTeams >= 2 && n === 1 && T.mode !== 'ffa') { const [t] = alive.keys(); T._announce(`Team ${label(t)} wins the brawl!`, t); }
        else if (lastTeams >= 2 && n <= 1 && T.mode === 'ffa') T._announce(n ? 'Last critter standing!' : 'Nobody survived the brawl!', null);
        lastTeams = n;
      }
    },
    _announce(text, team) {
      try { ctx.game?.toast?.(text); ctx.audio?.play('cheer', {}); ctx.events?.emit?.('teamWin', { team }); } catch (e) {}
      const p = ctx.player; if (p?.pos) { try { ctx.particles?.burst('confetti', p.pos.clone().setY(p.pos.y + 2), { count: 30, speed: 6 }); } catch (e) {} }
    },
    _rings() {
      ringsOn = T.enabled;
      for (const e of patched) {
        if (!e.object3D) continue;
        if (!ringsOn || e.dead || e.dying) { if (e._w3ring) e._w3ring.visible = false; continue; }
        const c = teamColor(T.mode === 'ffa' ? 'wild' : T.teamOf(e));
        if (!e._w3ring) { const m = new THREE.Mesh(ringGeo(), ringMat(c)); m.renderOrder = 2; m.castShadow = false; m.userData.noClone = true; m.raycast = () => {}; e.object3D.add(m); e._w3ring = m; e._w3ringC = c; }
        if (e._w3ringC !== c) { e._w3ring.material = ringMat(c); e._w3ringC = c; }
        const s = e.scale || { x: 1, y: 1, z: 1 }, r = (e.body?.radius ?? 0.5) / 0.62;
        e._w3ring.visible = true; e._w3ring.position.set(0, 0.05 / (s.y || 1), 0); e._w3ring.scale.set(r / (s.x || 1), 1, r / (s.z || 1));
      }
    },
    dispose() { off?.(); if (ctx.targetProvider === provider) ctx.targetProvider = null; for (const e of patched) { if (e._w3ring) { e._w3ring.parent?.remove(e._w3ring); e._w3ring = null; } } },
  };
  const provider = (e) => T.resolve(e);
  ctx.targetProvider = provider;
  let off = null;
  try { off = ctx.events?.on?.('entitySpawned', (e) => T.patch(e)); } catch (e) {}
  ctx.rewind?.add({ name: 'teams', roots: [patched], get: () => [retT, contT, winT, lastTeams, ringsOn], set: (v) => { [retT, contT, winT, lastTeams, ringsOn] = v; } }); // checkpoint rewind (play/rewind.js)
  return T;
}
