// W7-04 Starport modes: dogfight AI, lock-on, asteroid slalom and docking. Runtime system attached by the first dogfight
// part that spawns (ensureDogfight(ctx)); parts live in franchises/_base/w7_dogfight.js, HUD in ui/hud/dogfight.js.
//
// Fighters (class Fighter, parts dogfight_raider = enemy wing, dogfight_wingman = friendly wing; dogfight_squadron spawns them):
//   AI states: 'patrol' (orbit home) / 'escort' (wingmen fly a formation slot off the player's craft) / 'pursue' (chase the
//   lead point of the target, firing when it sits in the gun cone) / 'break' (peel away hard, boosting: after a close pass,
//   every 5-9 s of pursuit, when hit, or to dodge walls) / 'extend' (fly straight out before turning back in).
//   Targets come from the teams system: ctx.teams.hostile(a, b) (enemy wings of different teams fight each other when the
//   level's hostility is on); the player counts when flying a craft, or on foot within 40 m. Wingmen hunt enemy fighters and
//   other enemies near the player. props: team, skill ('rookie' | 'veteran' | 'ace'), look (model), callsign.
//   Skill sets turn rate, speed, hull, fire rate, aim spread and how much they lead their shots.
// Bolts: the system's own pooled laser bolts (shared geometry, cached glow materials). Enemy bolts hurt the player (through the
//   ridden craft: Craft.onHit, which costs hull, not hearts) and wingmen; wingman bolts hit enemies.
// Lock-on (player flying a craft): the enemy nearest the nose inside 28 degrees (kept up to 50) locks over 0.6 s;
//   craft.lockTarget = it (flight.js leads shots at a locked target). HUD: reticle, target bracket + hull, distance, off-screen
//   arrows (enemies red, wingmen blue, objectives gold), "on your six" warning when a bandit chases you from behind.
// Slalom (dogfight_slalom_gate, props index / course / radius / tag): fly through the ring gates in order; the clock starts at
//   gate 1 and stops at the last; best times per level + course in localStorage 'toybox.dogfight.v1' (try/catch). Finishing
//   reports objectives 'collect' {tag} (default 'slalom') and switches props.channel on the last gate.
// Docking (dogfight_docking_bay, props maxSpeed / align / tag / channel): fly a craft into the bay slowly, nose pointing in,
//   and hold it for 1.2 s: docks (refuels + repairs), reports 'collect' {tag} (default 'docking'), switches props.channel.
import * as THREE from 'three';
import { Actor } from '../play/Actor.js';
import { MASK } from '../core/constants.js';
import { clamp, damp, wrapAngle } from '../core/math.js';
import { getCraft } from './api.js';
import { craftMesh, craftModel } from './flight.js';
import { teamColor } from './teams.js';
import { dogfightUI } from '../ui/hud/dogfight.js';
import { gameStore } from '../game/gameStore.js';

export const STORE_KEY = 'toybox.dogfight.v1';
export const SKILLS = {
  rookie: { label: 'Rookie', turn: 1.25, cruise: 15, boost: 23, hull: 3, rate: 2.2, spread: 0.09, lead: 0.4, cone: 0.965, breakEvery: [7, 10], aggro: 70 },
  veteran: { label: 'Veteran', turn: 1.6, cruise: 17, boost: 26, hull: 5, rate: 3.2, spread: 0.055, lead: 0.75, cone: 0.975, breakEvery: [5.5, 8], aggro: 90 },
  ace: { label: 'Ace', turn: 2.05, cruise: 19, boost: 30, hull: 7, rate: 4.2, spread: 0.03, lead: 1, cone: 0.982, breakEvery: [4.5, 7], aggro: 120 },
};
export const skillOf = (s) => SKILLS[s] || (s === 1 || s === '1' ? SKILLS.rookie : s === 3 || s === '3' ? SKILLS.ace : SKILLS.veteran);
export const LOOKS = ['auto', 'raider', 'wasp', 'star_dart_fighter', 'star_nova_lancer'];
const CALLSIGNS_E = ['Jagged', 'Rust', 'Viper', 'Cinder', 'Hex', 'Scrap', 'Fang', 'Gloam', 'Razz', 'Grit'];
const CALLSIGNS_F = ['Sparrow', 'Lark', 'Comet', 'Biscuit', 'Pip', 'Juno', 'Moxie', 'Tango', 'Wren', 'Echo'];
const BOLT_SPEED = 58, BOLT_LIFE = 1.5, MAX_BOLTS = 90;

// ------------------------------------------------------------------ persistence
const blank = () => ({ v: 1, bests: {}, kills: 0, docks: 0 });
export function loadDogfight() { try { return tidy(JSON.parse(globalThis.localStorage?.getItem(STORE_KEY) || 'null')); } catch (e) { return blank(); } }
function tidy(d) {
  try {
    const out = blank(); if (!d || typeof d !== 'object') return out;
    if (d.bests && typeof d.bests === 'object') for (const k in d.bests) if (Number.isFinite(+d.bests[k]) && +d.bests[k] > 0) out.bests[k] = +d.bests[k];
    out.kills = Math.max(0, d.kills | 0); out.docks = Math.max(0, d.docks | 0);
    return out;
  } catch (e) { return blank(); }
}
export function saveDogfight(data) { try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {} }

// ------------------------------------------------------------------ helpers
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _ax = new THREE.Vector3(), _m = new THREE.Vector3(), _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3(), _s3 = new THREE.Vector3();
const ZF = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const live = (e) => !!e && e.alive !== false && !e.dead && !e.dying;
export const fmtTime = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(2); };
// forward unit vector of a craft-like entity (yaw + pitch, pitch > 0 = nose down)
export function forwardOf(e, out) {
  if (e?.heading) return out.copy(e.heading);
  const y = e?.yaw ?? 0, p = e?.pitch ?? 0, cp = Math.cos(p);
  return out.set(Math.sin(y) * cp, -Math.sin(p), Math.cos(y) * cp);
}
const centerOf = (e, out) => out.set(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.5, e.pos.z);

// ------------------------------------------------------------------ fighter meshes (front +Z, bottom-centre origin, 'vis' child)
export function fighterMesh(kit, look, o = {}) {
  const team = o.color ?? 0xff4d4d, friendly = !!o.friendly;
  let lk = LOOKS.includes(look) ? look : 'auto';
  if (lk === 'auto') lk = friendly ? 'star_dart_fighter' : 'raider';
  if (lk.startsWith('star_')) {
    const rec = getCraft(lk);
    if (rec) { try { const m = craftMesh(rec, kit, {}); if (m) { if (!m.getObjectByName('vis')) { const vis = kit.group(...m.children); vis.name = 'vis'; m.add(vis); } addTeamStripe(kit, m, team); return m; } } catch (e) {} }
    const m = craftModel(kit, 'fighter', { color: 0xe8ecf4, accent: team }); return m;
  }
  const vis = kit.group(); vis.name = 'vis';
  const glow = (c) => (kit.glow ? kit.glow(c) : c);
  if (lk === 'wasp') {
    // Wasp: round cockpit pod with a hoop wing and a stinger nose
    const pod = kit.sphere(0.55, 0x2b2f3a); pod.scale.set(1, 0.85, 1.25); pod.position.y = 0.2; vis.add(pod);
    const eye = kit.sphere(0.3, glow(0xffe14d)); eye.scale.set(1.2, 0.6, 0.6); eye.position.set(0, 0.5, 0.45); vis.add(eye);
    const hoop = kit.torus(1.05, 0.1, team); hoop.position.y = -0.45; vis.add(hoop);
    const sting = kit.cone(0.16, 0.9, 0x1a1d24, 8); sting.rotation.x = Math.PI / 2; sting.position.set(0, 0.62, 0.6); vis.add(sting);
    for (const s of [-1, 1]) { const st = kit.box(0.9, 0.08, 0.2, 0x1a1d24); st.position.set(s * 0.55, 0.6, 0); vis.add(st); }
    const th = kit.cyl(0.22, 0.16, 0.25, glow(0xff9a2e), 10); th.rotation.x = -Math.PI / 2; th.position.set(0, 0.62, -0.62); th.name = 'thrust'; vis.add(th);
  } else {
    // Raider: dark delta with twin tail booms, team-coloured fins and a glowing visor slit
    const hull = kit.roundedBox(0.8, 0.45, 2.3, 0.18, 0x30333d); hull.position.set(0, 0.3, -0.1); vis.add(hull);
    const nose = kit.cone(0.32, 0.8, 0x30333d, 6); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.52, 1.0); vis.add(nose);
    const visor = kit.box(0.6, 0.1, 0.2, glow(0xff3b3b)); visor.position.set(0, 0.68, 0.55); vis.add(visor);
    for (const s of [-1, 1]) {
      const w = kit.wedge(1.3, 0.1, 1.3, team); w.rotation.y = Math.PI; w.position.set(s * 0.95, 0.38, -0.3); vis.add(w);
      const boom = kit.cyl(0.13, 0.13, 1.5, 0x22252d, 8); boom.rotation.x = Math.PI / 2; boom.position.set(s * 0.95, 0.42, -1.1); vis.add(boom);
      const fin = kit.box(0.08, 0.55, 0.5, team); fin.position.set(s * 0.95, 0.5, -1.0); fin.rotation.z = s * 0.25; vis.add(fin);
      const tip = kit.sphere(0.07, glow(team)); tip.position.set(s * 1.6, 0.4, -0.4); vis.add(tip);
      const gun = kit.cyl(0.05, 0.05, 0.6, 0x111318, 6); gun.rotation.x = Math.PI / 2; gun.position.set(s * 0.55, 0.32, 0.6); vis.add(gun);
    }
    const th = kit.cyl(0.26, 0.2, 0.3, glow(0xff7a2a), 10); th.rotation.x = -Math.PI / 2; th.position.set(0, 0.52, -1.3); th.name = 'thrust'; vis.add(th);
  }
  return kit.group(vis);
}
function addTeamStripe(kit, m, color) {
  const vis = m.getObjectByName('vis'); if (!vis) return;
  const s = kit.box(0.18, 0.05, 1.0, kit.glow ? kit.glow(color) : color); s.position.set(0, 1.0, -0.6); s.castShadow = false; vis.add(s);
}

// ------------------------------------------------------------------ Fighter actor
let CS_N = 0;
export class Fighter extends Actor {
  constructor(part, ctx, friendly = false) {
    const pr = part.props || {}, sk = skillOf(pr.skill);
    super(part, ctx, { radius: 1.25, height: 1.0, gravity: 0, hp: Math.max(1, +pr.hull || sk.hull), stompable: false, contactDamage: 0 });
    this.isFighter = true; this.friendly = friendly; this.isEnemy = !friendly; this.noSeparate = true; this.pausable = true; this.ignoreGravityScale = true;
    this.team = friendly ? 'player' : (typeof pr.team === 'string' && pr.team ? pr.team : 'red');
    this.sk = sk; this.maxHp = this.hp; this.callsign = (typeof pr.callsign === 'string' && pr.callsign) || (friendly ? CALLSIGNS_F : CALLSIGNS_E)[CS_N++ % 10];
    this.heading = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.speed = sk.cruise * 0.8; this.state = friendly ? 'escort' : 'patrol'; this.stateT = 0; this.target = null; this.retT = Math.random() * 0.4;
    this.home = this.pos.clone(); this.orbitDir = Math.random() < 0.5 ? 1 : -1; this.slot = pr.slot | 0;
    this.fireCd = 0.5 + Math.random(); this.burst = 0; this.muzzle = 0; this.yawRate = 0; this.bank = 0; this.pitch = 0; this._py = this.yaw;
    this.breakDir = new THREE.Vector3(); this.pursueT = 0; this.nextBreak = sk.breakEvery[0] + Math.random() * (sk.breakEvery[1] - sk.breakEvery[0]);
    this.avoidT = 0; this.boosting = false; this.t = Math.random() * 10; this.squad = null; this.kills = 0;
    const o = this.object3D; this.vis = o.getObjectByName('vis'); this.thrustFx = o.getObjectByName('thrust');
    this.sys = ensureDogfight(ctx); this.sys?.addFighter(this);
  }
  get alwaysActive() { return !this.dead; }
  get boltColor() { return this.friendly ? 0x6fd8ff : teamColor(this.team) === 0xff4d4d ? 0xff5040 : teamColor(this.team); }
  update(dt, ctx = this.ctx) {
    if (this.dying) { this._dieStep(dt, ctx); this._flashStep(dt); return; }
    if (this.invuln > 0) this.invuln -= dt;
    this._flashStep(dt); this.t += dt;
    if (this.fireCd > 0) this.fireCd -= dt;
    try { this.think(dt, ctx); } catch (e) { if (!this._errd) { this._errd = true; console.error('[dogfight fighter]', e); } }
    const b = this.body;
    b.vel.copy(this.heading).multiplyScalar(this.speed);
    ctx.world.moveBody(b, dt);
    const wn = b.wallNormal;
    if ((wn || b.grounded || b.hitCeiling) && this.avoidT <= 0) {
      // scraped something: bounce off it and peel away
      if (wn) this.breakDir.set(wn.x, 0.5, wn.z).normalize(); else this.breakDir.set(this.heading.x, b.grounded ? 0.9 : -0.6, this.heading.z).normalize();
      this.heading.lerp(this.breakDir, 0.5).normalize(); this._setState('break', 1); this.avoidT = 0.5;
      fx(ctx, 'debris', centerOf(this, _a).clone(), { count: 3 });
    }
    if (this.avoidT > 0) this.avoidT -= dt;
    this._visual(dt);
  }
  _setState(s, t = 0) { this.state = s; this.stateT = t; }
  _hostile(x) {
    const T = this.ctx.teams;
    if (T?.hostile) return T.hostile(this, x);
    return this.friendly ? !!x.isEnemy : (x === this.ctx.player || x.friendly);
  }
  // target pick: the player (flying, or on foot nearby), hostile fighters, and for wingmen enemies near the player
  _pick(ctx) {
    const p = ctx.player, S = this.sys; let best = null, bd = Infinity;
    const range = this.sk.aggro;
    if (!this.friendly && p && !p.dead && p.pos && this._hostile(p)) {
      const flying = !!p.mounted?.isCraft, d = p.pos.distanceTo(this.pos);
      if ((flying && d < range) || d < 40) { best = flying ? p.mounted : p; bd = d * 0.85; }
    }
    if (S) for (const f of S.fighters) {
      if (f === this || !live(f) || !this._hostile(f)) continue;
      const d = f.pos.distanceTo(this.pos); if (d < range && d < bd) { bd = d; best = f; }
    }
    if (this.friendly && p?.pos && !best) {
      for (const e of ctx.world?.entitiesInRadius?.(p.pos, 60, (x) => x.isEnemy && x.isActor && !x.isFighter && live(x) && !x.isProjectile && !x.isProp) || []) {
        const d = e.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = e; }
      }
    }
    return best;
  }
  steer(dir, dt, mul = 1) {
    const h = this.heading, maxA = this.sk.turn * mul * dt;
    const dot = clamp(h.dot(dir), -1, 1), ang = Math.acos(dot);
    if (ang < 1e-5) return;
    if (ang <= maxA) h.copy(dir);
    else { _ax.crossVectors(h, dir); if (_ax.lengthSq() < 1e-8) _ax.copy(UP); _ax.normalize(); h.applyAxisAngle(_ax, maxA); }
    if (Math.abs(h.y) > 0.9) { const hl = Math.hypot(h.x, h.z) || 1e-3, k = Math.sqrt(1 - 0.81) / hl; h.x *= k; h.z *= k; h.y = Math.sign(h.y) * 0.9; }
    h.normalize();
  }
  think(dt, ctx) {
    const sk = this.sk, p = ctx.player;
    if (this.stateT > 0) this.stateT -= dt;
    // retarget
    if ((this.retT -= dt) <= 0) {
      this.retT = 0.5 + Math.random() * 0.3;
      const t = this._pick(ctx);
      if (t !== this.target) { this.target = t; if (t && !this.friendly && (t === p || t === p?.mounted) && this.state === 'patrol') this.sys?.callout(this, 'engage'); }
    }
    let tg = this.target;
    if (tg && (!live(tg) || (tg.isCraft && !tg.ridden && tg !== p?.mounted))) { tg = this.target = null; }
    let want = _a, speedT = sk.cruise;
    const myC = centerOf(this, _m);
    if (this.state === 'break' || this.state === 'extend') {
      want.copy(this.breakDir); speedT = sk.boost; this.boosting = true;
      if (this.stateT <= 0) { if (this.state === 'break') { this._setState('extend', 0.6 + Math.random() * 0.8); this.breakDir.copy(this.heading); } else this._setState(tg ? 'pursue' : this.friendly ? 'escort' : 'patrol'); }
    } else if (tg) {
      if (this.state !== 'pursue') { this._setState('pursue'); this.pursueT = 0; }
      this.pursueT += dt; this.boosting = false;
      const tc = centerOf(tg, _b), tv = tg.body?.vel;
      const dist = tc.distanceTo(myC);
      const lead = Math.min(1.6, dist / (BOLT_SPEED + this.speed)) * sk.lead;
      if (tv) tc.addScaledVector(tv, lead);
      want.copy(tc).sub(myC); const dl = want.length(); if (dl > 1e-4) want.divideScalar(dl);
      const facing = this.heading.dot(want);
      speedT = dist > 45 ? sk.boost : clamp((tv ? tv.length() : 0) + 2, sk.cruise * 0.7, sk.boost);
      this.boosting = speedT > sk.cruise + 1;
      // fire when the target sits in the gun cone
      if (facing > sk.cone && dist < 75 && this.fireCd <= 0) this._shoot(ctx, want);
      // break off after a close pass or after pursuing for a while
      if (dist < 11 || this.pursueT > this.nextBreak) {
        this.pursueT = 0; this.nextBreak = sk.breakEvery[0] + Math.random() * (sk.breakEvery[1] - sk.breakEvery[0]);
        const side = Math.random() < 0.5 ? -1 : 1;
        _c.crossVectors(this.heading, UP); if (_c.lengthSq() < 1e-4) _c.set(1, 0, 0); _c.normalize();
        this.breakDir.copy(this.heading).multiplyScalar(0.3).addScaledVector(_c, side).add(_ax.set(0, Math.random() * 0.8 - 0.1, 0)).normalize();
        this._setState('break', 0.9 + Math.random() * 0.8);
      }
    } else if (this.friendly && p?.mounted?.isCraft) {
      // escort: formation slot off the player's wing
      this.state = 'escort'; this.boosting = false;
      const cr = p.mounted, f = forwardOf(cr, _b); _c.crossVectors(f, UP); if (_c.lengthSq() < 1e-4) _c.set(1, 0, 0); _c.normalize();
      const i = this.slot, side = i % 2 ? -1 : 1, rank = 1 + (i >> 1);
      const slot = _ax.copy(cr.pos).addScaledVector(_c, side * 5 * rank).addScaledVector(f, -5 * rank).add(UP);
      slot.addScaledVector(f, 14); // aim a little ahead of the slot so the turn-in is smooth
      want.copy(slot).sub(this.pos); const dl = want.length(); if (dl > 1e-4) want.divideScalar(dl);
      const along = _ax.copy(cr.pos).addScaledVector(f, -5 * rank).sub(this.pos).dot(f);
      speedT = clamp(Math.abs(cr.speed ?? cr.body?.vel?.length() ?? sk.cruise) + along * 0.8, 4, sk.boost);
      this.boosting = speedT > sk.cruise + 2;
    } else {
      // patrol: lazy orbit round home (wingmen orbit above the pilot on foot)
      if (this.state !== 'patrol') this._setState('patrol');
      this.boosting = false; speedT = sk.cruise * 0.75;
      const c = this.friendly && p?.pos ? _b.copy(p.pos).setY(p.pos.y + 14) : this.home;
      _c.set(this.pos.x - c.x, 0, this.pos.z - c.z); const r = _c.length() || 1; _c.divideScalar(r);
      want.set(-_c.z * this.orbitDir, 0, _c.x * this.orbitDir).addScaledVector(_c, clamp((26 - r) / 20, -1, 1)).setY(clamp((c.y - this.pos.y) / 12, -0.4, 0.4)).normalize();
    }
    // terrain / wall avoidance: look ahead along the heading every so often
    if ((this._lookT = (this._lookT || 0) - dt) <= 0) {
      this._lookT = 0.15;
      let h = null; try { h = ctx.world.raycast(myC, this.heading, this.speed * 1.3 + 5, MASK.SOLID); } catch (e) {}
      if (h) { this.breakDir.copy(h.normal || UP).multiplyScalar(1.4).add(this.heading).add(_c.set(0, 0.6, 0)).normalize(); this._setState('break', 0.7); }
      const zones = ctx.worldRef?.deathZones, ky = ctx.settings?.deathZones ? zones?.floor ?? -60 : Number.isFinite(+ctx.settings?.killY) ? +ctx.settings.killY : -60;
      if (this.pos.y < ky + 14) { this.breakDir.set(this.heading.x * 0.5, 1, this.heading.z * 0.5).normalize(); this._setState('break', 0.8); }
      const back = zones?.inward(this.pos, 14);
      if (back) { this.breakDir.copy(this.heading).multiplyScalar(0.5).add(back).normalize(); this._setState('break', 0.8); }
    }
    this.steer(want, dt, this.state === 'break' ? 1.35 : 1);
    this.speed = damp(this.speed, speedT, 0.45, dt);
  }
  _shoot(ctx, aimDir) {
    const sk = this.sk;
    this.fireCd = 1 / sk.rate; this.burst++;
    if (this.burst >= 4) { this.burst = 0; this.fireCd += 0.5 + Math.random() * 0.5; }
    const side = (this.muzzle++ % 2) ? -1 : 1;
    _s3.crossVectors(this.heading, UP); if (_s3.lengthSq() < 1e-4) _s3.set(1, 0, 0); _s3.normalize();
    const from = centerOf(this, _s1).addScaledVector(_s3, side * 0.7).addScaledVector(this.heading, 1.4);
    const dir = _s2.copy(this.heading).lerp(aimDir, 0.6);
    dir.x += (Math.random() - 0.5) * sk.spread * 2; dir.y += (Math.random() - 0.5) * sk.spread * 2; dir.z += (Math.random() - 0.5) * sk.spread * 2; dir.normalize();
    this.sys?.fireBolt(this, from, dir, this.speed);
  }
  _visual(dt) {
    const ny = Math.atan2(this.heading.x, this.heading.z), yr = dt > 0 ? wrapAngle(ny - this.yaw) / dt : 0;
    this.yaw = ny; this.yawRate = damp(this.yawRate, yr, 0.12, dt);
    this.pitch = -Math.asin(clamp(this.heading.y, -1, 1));
    const barrel = this.state === 'break' ? Math.sin(this.t * 7) * 0.25 : 0;
    this.bank = damp(this.bank, clamp(this.yawRate * 0.55, -1.15, 1.15) + barrel, 0.12, dt);
    if (this.vis) { this.vis.rotation.x = this.pitch; this.vis.rotation.z = this.bank; }
    if (this.thrustFx) { const k = this.boosting ? 1.6 : 1; this.thrustFx.scale.set(k, k, k * (this.boosting ? 1.8 : 1)); }
    if (this.boosting && Math.random() < dt * 14) fx(this.ctx, 'trail', _c.copy(this.pos).addScaledVector(this.heading, -1.6).setY(this.pos.y + 0.5).clone(), { count: 1, color: this.friendly ? 0x8ff6ff : 0xffa060 });
  }
  onHit(hit, ctx = this.ctx) {
    if (!hit || this.dead || this.dying || this.invuln > 0) return false;
    const p = ctx.player, from = hit.from?.owner ?? hit.from;
    if (this.friendly && (from === p || hit.from?.isPlayer || hit.owner === p || from === p?.mounted || from?.friendly)) return false;
    if (!this.friendly && from?.isFighter && !from.friendly && !this._hostile(from)) return false;
    const n = Number.isFinite(hit.damage) ? hit.damage : 1;
    this.hp -= hit.kind === 'star' || hit.kind === 'crush' ? Infinity : n;
    this.invuln = 0.08; this.hitFlash(0.3);
    fx(ctx, 'debris', centerOf(this, _a).clone(), { count: 3 }); sfx(ctx, 'clang', this.pos, { volume: 0.5, pitch: 1.2 });
    if (this.hp <= 0) { this._explode(hit); return true; }
    if (this.state === 'pursue' && Math.random() < 0.45) { // jink
      _c.crossVectors(this.heading, UP).normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1);
      this.breakDir.copy(_c).add(_b.set(0, Math.random() - 0.3, 0)).normalize(); this._setState('break', 0.7);
    }
    if (from === p || from === p?.mounted || hit.from?.isPlayer) this.sys?.onPlayerHit(this);
    return true;
  }
  _explode(hit) {
    const ctx = this.ctx, c = centerOf(this, _a).clone();
    fx(ctx, 'fire', c, { count: 22, speed: 6, size: 1.2 }); fx(ctx, 'smoke', c, { count: 10 }); fx(ctx, 'debris', c, { count: 10 }); fx(ctx, 'ring', c, { size: 3.5 });
    sfx(ctx, 'explode', this.pos);
    const p = ctx.player; if (p?.pos && p.pos.distanceTo(this.pos) < 40) { try { ctx.camera?.shake?.(0.25, 220); } catch (e) {} }
    this.dead = true; this.stompable = false;
    this.dying = { style: 'launch', t: 0, vel: this.heading.clone().multiplyScalar(this.speed * 0.6).setY(4), spin: (Math.random() < 0.5 ? -1 : 1) * 9 };
    this.setCollidersEnabled(false);
    if (!this.friendly) { try { ctx.events?.emit('enemyDied', { entity: this, type: this.part?.type, pos: this.pos.clone(), style: 'launch' }); } catch (e) {} }
    this.sys?.onFighterDown(this, hit);
  }
  _dieStep(dt) {
    const d = this.dying; d.t += dt;
    d.vel.y -= 16 * dt; this.pos.addScaledVector(d.vel, dt);
    if (this.vis) { this.vis.rotation.z += d.spin * dt; this.vis.rotation.x += 1.5 * dt; }
    if (Math.random() < dt * 25) fx(this.ctx, 'smoke', this.pos.clone().setY(this.pos.y + 0.5), { count: 1 });
    if (d.t > 1.6) { fx(this.ctx, 'fire', this.pos.clone(), { count: 10 }); this.destroy(); }
  }
  onPlayerContact() {}
  dispose() { this.sys?.removeFighter?.(this); }
}

// ------------------------------------------------------------------ system
export function ensureDogfight(ctx) {
  if (!ctx) return null;
  if (ctx.dogfight && ctx.dogfight._gen === ctx.combat && !ctx.dogfight.disposed) return ctx.dogfight;
  try { ctx.dogfight?.dispose?.(); } catch (e) {}
  const S = createDogfight(ctx);
  ctx.dogfight = S;
  try { S._unreg = ctx.registerSystem?.(S, { phase: 'post', name: 'dogfight', pausable: true }); } catch (e) {}
  return S;
}

export function createDogfight(ctx) {
  const store = gameStore(ctx, 'dogfight', tidy, loadDogfight, saveDogfight), data = store.data;
  const ui = dogfightUI();
  const fighters = new Set(), gates = new Set(), bays = new Set(), squads = new Set();
  const bolts = [];
  let boltAcc = 0, flashT = 0, flashText = '', warnT = 0, warnBeep = 0, sessionKills = 0;
  const lock = { target: null, t: 0, locked: false, beepT: 0 };
  const sl = { course: null, on: false, t: 0, next: 1, total: 0, done: null, doneT: 0, best: null, msg: '', prev: new THREE.Vector3(), havePrev: false, gateFlash: 0 };
  const dock = { bay: null, t: 0, guide: null, doneT: 0 };
  const levelKey = String(ctx.level?.name || 'level').slice(0, 40);
  // ---- bolts (shared geometry, cached glow materials)
  const boltGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.7, 6); boltGeo.rotateX(Math.PI / 2); boltGeo.userData.shared = true;
  const boltMats = new Map();
  const boltMat = (c) => { let m = boltMats.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); boltMats.set(c, m); } return m; };
  const root = ctx.root || ctx.scene;
  const flash = (t, s = 1.8) => { flashText = t; flashT = s; };

  const S = {
    _gen: ctx.combat, disposed: false, data, fighters, gates, bays, squads, lock, slalom: sl, dock,
    addFighter(f) { fighters.add(f); },
    removeFighter(f) { fighters.delete(f); if (lock.target === f) S._clearLock(); },
    addGate(g) { gates.add(g); },
    removeGate(g) { gates.delete(g); },
    addBay(b) { bays.add(b); },
    removeBay(b) { bays.delete(b); },
    addSquad(q) { squads.add(q); },
    removeSquad(q) { squads.delete(q); },
    get playerCraft() { const m = ctx.player?.mounted; return m?.isCraft ? m : null; },
    callout(f, kind) {
      if ((S._calloutT || 0) > (ctx.time ?? 0)) return; S._calloutT = (ctx.time ?? 0) + 4;
      if (kind === 'engage') { toast(ctx, `${f.callsign} wing is engaging!`); sfx(ctx, 'whistle', f.pos, { pitch: 1.6, volume: 0.6 }); }
    },
    fireBolt(owner, from, dir, ownerSpeed = 0) {
      let b = S._spare.pop() || null;
      if (!b && bolts.length >= MAX_BOLTS) b = bolts.shift(); // recycle the oldest
      if (!b) b = { mesh: null, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, owner: null, color: 0 };
      const c = owner.boltColor ?? 0xff5040;
      if (!b.mesh) { b.mesh = new THREE.Mesh(boltGeo, boltMat(c)); b.mesh.castShadow = false; b.mesh.raycast = () => {}; b.mesh.userData.noClone = true; root?.add(b.mesh); }
      if (b.color !== c) { b.mesh.material = boltMat(c); b.color = c; }
      b.pos.copy(from); b.vel.copy(dir).multiplyScalar(BOLT_SPEED + Math.max(0, ownerSpeed)); b.life = BOLT_LIFE; b.owner = owner; b.mesh.visible = true;
      b.mesh.position.copy(b.pos); b.mesh.quaternion.setFromUnitVectors(ZF, dir);
      bolts.push(b);
      const p = ctx.player;
      if (p?.pos && p.pos.distanceToSquared(from) < 70 * 70) sfx(ctx, 'laser', from, { volume: owner.friendly ? 0.25 : 0.32, pitch: owner.friendly ? 1.25 : 0.85 });
      fx(ctx, 'muzzle', from.clone(), { count: 1, color: c });
    },
    _killBolt(i) { const b = bolts[i]; b.mesh.visible = false; b.life = 0; bolts.splice(i, 1); S._spare.push(b); },
    _spare: [],
    _stepBolts(dt) {
      const p = ctx.player, cr = S.playerCraft;
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i]; b.life -= dt;
        if (b.life <= 0) { S._killBolt(i); continue; }
        const len = b.vel.length() * dt;
        _a.copy(b.vel).divideScalar(Math.max(1e-4, b.vel.length()));
        let wall = null; try { wall = ctx.world.raycast(b.pos, _a, len, MASK.SOLID, cr ? { ignore: cr } : undefined); } catch (e) {}
        const end = _b.copy(b.pos).addScaledVector(b.vel, dt);
        // actors near the segment midpoint
        const mid = _c.copy(b.pos).add(end).multiplyScalar(0.5);
        const ow = b.owner; let hitE = null;
        const enemyShot = !ow?.friendly;
        if (enemyShot && p && !p.dead && p.pos) {
          const tgt = cr || p, tc = centerOf(tgt, _d), rr = (cr ? cr.body?.radius ?? 1.2 : 0.6) + 0.35;
          if (segDist2(b.pos, end, tc) < rr * rr) hitE = tgt;
        }
        if (!hitE) {
          const list = ctx.world?.entitiesInRadius?.(mid, len * 0.5 + 0.4, (e) => e !== ow && e.isActor && live(e) && !e.isProjectile && !e.isProp && e !== cr && e !== p) || [];
          for (const e of list) {
            if (enemyShot ? !(e.friendly || (e.isFighter && ow && S._hostileTo(ow, e))) : !e.isEnemy) continue;
            hitE = e; break;
          }
        }
        if (hitE) {
          const hp = end.clone();
          if (hitE === p) { if (!p.invincible) { try { p.hurt?.(1, { from: b.pos.clone(), knockback: true, reason: 'shot' }); } catch (e) {} } }
          else { try { hitE.onHit?.({ kind: 'shot', damage: 1, from: ow, owner: ow, dir: _a.clone(), pos: hp }, ctx); } catch (e) { console.error(e); } }
          if (hitE === cr) { try { ctx.camera?.shake?.(0.18, 140); } catch (e) {} S._hitT = 0.35; }
          fx(ctx, 'star', hp, { count: 3 });
          S._killBolt(i); continue;
        }
        if (wall) { fx(ctx, 'sparkle', wall.point.clone(), { count: 3 }); S._killBolt(i); continue; }
        b.pos.copy(end); b.mesh.position.copy(end);
      }
    },
    _hostileTo(a, b) { const T = ctx.teams; return T?.hostile ? T.hostile(a, b) : a.friendly !== b.friendly; },
    onPlayerHit(f) { S._hitMarkT = 0.18; },
    onFighterDown(f, hit) {
      const p = ctx.player, from = hit?.from?.owner ?? hit?.from;
      const byPlayer = from === p || from === p?.mounted || hit?.from?.isPlayer || hit?.owner === p;
      if (!f.friendly && byPlayer) {
        sessionKills++; data.kills++; store.save();
        const words = ['Splash one!', 'Bandit down!', 'Scratch one!', 'Nice shot!', 'Got him!'];
        flash(sessionKills >= 3 && sessionKills % 5 === 0 ? `${sessionKills} kills! Ace!` : words[sessionKills % words.length]);
        sfx(ctx, 'cheer', f.pos, { volume: 0.4 });
      } else if (!f.friendly && from?.friendly) { flash(`${from.callsign}: got one!`, 1.4); }
      else if (f.friendly) { toast(ctx, `${f.callsign} is hit! Ejecting!`); }
      if (lock.target === f) S._clearLock();
    },
    _clearLock() { const c = S.playerCraft; if (c && c.lockTarget) c.lockTarget = null; if (S._lockCraft && S._lockCraft !== c) S._lockCraft.lockTarget = null; lock.target = null; lock.t = 0; lock.locked = false; },
    _updateLock(dt) {
      const cr = S.playerCraft;
      if (!cr) { if (lock.target || S._lockCraft) S._clearLock(); S._lockCraft = null; return; }
      if (S._lockCraft !== cr) { S._clearLock(); S._acqT = 0; }
      S._lockCraft = cr;
      const f = forwardOf(cr, _a), c = centerOf(cr, _b);
      const score = (e) => { centerOf(e, _c).sub(c); const d = _c.length(); if (d < 2 || d > 160) return -1; const k = _c.dot(f) / d; return { d, k }; };
      let cur = lock.target;
      if (cur) { const s = live(cur) ? score(cur) : -1; if (s === -1 || s.k < 0.64) { cur = null; lock.target = null; lock.t = 0; lock.locked = false; } }
      if (!cur && (S._acqT = (S._acqT || 0) - dt) <= 0) {
        S._acqT = 0.1;
        let best = null, bs = -Infinity;
        const cand = [...fighters].filter((e) => !e.friendly && live(e));
        for (const e of ctx.world?.entitiesInRadius?.(c, 120, (x) => x.isEnemy && x.isActor && !x.isFighter && live(x) && !x.isProjectile && !x.isProp) || []) cand.push(e);
        for (const e of cand) { const s = score(e); if (s === -1 || s.k < 0.88) continue; const v = s.k * 3 - s.d / 80; if (v > bs) { bs = v; best = e; } }
        if (best !== lock.target) { lock.target = best; lock.t = 0; lock.locked = false; if (best) sfx(ctx, 'ui', null, { pitch: 1.6, volume: 0.35 }); }
      }
      if (lock.target) {
        lock.t = Math.min(1, lock.t + dt / 0.6);
        if (lock.t >= 1 && !lock.locked) { lock.locked = true; sfx(ctx, 'switch', null, { pitch: 1.8, volume: 0.6 }); }
        if (lock.locked && (lock.beepT -= dt) <= 0) { lock.beepT = 0.9; }
      }
      cr.lockTarget = lock.locked ? lock.target : null;
    },
    // ---- slalom: gate crossing by the player (or the craft they fly)
    _updateSlalom(dt) {
      const p = ctx.player; if (!p?.pos || !gates.size) return;
      const who = S.playerCraft || p, pos = centerOf(who, _a);
      if (sl.doneT > 0) { sl.doneT -= dt; if (sl.doneT <= 0) sl.done = null; }
      if (sl.on) { sl.t += dt; if (sl.t > 600) { sl.on = false; toast(ctx, 'Slalom timed out'); } }
      if (!sl.havePrev) { sl.prev.copy(pos); sl.havePrev = true; return; }
      for (const g of gates) {
        if (!g.alive && g.alive !== undefined) continue;
        const crossed = g.crossed(sl.prev, pos); if (!crossed) continue;
        const course = g.course;
        if (g.index === 1 && (!sl.on || sl.course === course)) { S._startSlalom(course); continue; }
        if (sl.on && sl.course === course && g.index === sl.next) {
          sl.next++; sl.gateFlash = 0.5; g.pulse(true);
          sfx(ctx, 'checkpoint', g.pos, { pitch: 1 + sl.next * 0.04 });
          if (sl.next > sl.total) S._finishSlalom(g);
        } else if (sl.on && sl.course === course && g.index > sl.next) { flash(`Missed gate ${sl.next}!`, 1.2); sfx(ctx, 'empty', g.pos); }
      }
      sl.prev.copy(pos);
    },
    _courseGates(course) { return [...gates].filter((g) => g.course === course); },
    _startSlalom(course) {
      const list = S._courseGates(course); const total = list.reduce((m, g) => Math.max(m, g.index), 1);
      sl.course = course; sl.on = true; sl.t = 0; sl.next = 2; sl.total = total; sl.done = null; sl.doneT = 0;
      sl.best = data.bests[levelKey + ':' + course] ?? null;
      for (const g of list) g.pulse(false);
      list.find((g) => g.index === 1)?.pulse(true);
      if (total <= 1) { S._finishSlalom(list[0]); return; }
      sfx(ctx, 'whistle'); flash('Slalom: GO!', 1.2);
    },
    _finishSlalom(g) {
      const t = sl.t, key = levelKey + ':' + sl.course, prev = data.bests[key];
      const rec = prev == null || t < prev;
      if (rec) { data.bests[key] = Math.round(t * 100) / 100; store.save(); }
      sl.on = false; sl.done = t; sl.doneT = 6; sl.best = data.bests[key];
      sl.msg = rec ? (prev == null ? 'First run!' : `New best! (-${fmtTime(prev - t)})`) : `Best ${fmtTime(prev)}`;
      sfx(ctx, rec ? 'win' : 'cheer'); flash(rec ? 'New best time!' : 'Slalom clear!', 2.2);
      fx(ctx, 'confetti', centerOf(S.playerCraft || ctx.player, _a).clone(), { count: 34, speed: 7 });
      try { ctx.objectives?.report?.('collect', { tag: g?.tag || 'slalom', tags: ['slalom'] }); } catch (e) {}
      if (g?.channel) { try { ctx.signals?.set?.(g.channel, true); } catch (e) {} }
      try { ctx.events?.emit('slalomFinish', { time: t, course: sl.course, record: rec }); } catch (e) {}
    },
    // ---- docking: the bay nearest the player craft
    _updateDock(dt) {
      dock.guide = null; if (dock.doneT > 0) dock.doneT -= dt;
      const cr = S.playerCraft; if (!cr || !bays.size) { dock.t = 0; return; }
      let best = null, bd = 60;
      for (const b of bays) { if (b.docked && b.once) continue; const d = b.pos.distanceTo(cr.pos); if (d < bd) { bd = d; best = b; } }
      if (!best) { dock.t = 0; return; }
      const st = best.dockState(cr);
      if (!st) { dock.t = 0; return; }
      dock.guide = { label: best.label, ...st, hold: dock.t / 1.2 };
      if (st.inside && st.slowOk && st.alignOk) {
        if (dock.t === 0) sfx(ctx, 'switch', best.pos, { pitch: 1.4 });
        dock.t += dt;
        if (dock.t >= 1.2) { dock.t = 0; S._docked(best, cr); }
      } else dock.t = Math.max(0, dock.t - dt * 2);
    },
    _docked(bay, cr) {
      bay.setDocked(cr);
      cr.speed = 0; cr.parked = true; cr.body.vel.set(0, 0, 0); cr.fuel = cr.maxFuel; cr.hp = cr.maxHull;
      try { cr.home?.copy(bay.pos).setY(bay.pos.y + 0.6); cr.homeYaw = cr.yaw; } catch (e) {}
      data.docks++; store.save();
      dock.doneT = 3.5; flash('Docked! Welcome aboard', 2.4);
      sfx(ctx, 'win'); fx(ctx, 'confetti', bay.pos.clone().setY(bay.pos.y + 3), { count: 40, speed: 7 });
      try { ctx.game?.setCheckpoint?.(bay.pos.clone().setY(bay.pos.y + 0.5), bay.yaw + Math.PI); } catch (e) {}
      try { ctx.objectives?.report?.('collect', { tag: bay.tag || 'docking', tags: ['docking'] }); } catch (e) {}
      if (bay.channel) { try { ctx.signals?.set?.(bay.channel, true); } catch (e) {} }
      try { ctx.events?.emit('docked', { bay, craft: cr }); } catch (e) {}
    },
    // ---- "on your six" warning
    _updateWarn(dt) {
      const cr = S.playerCraft; warnT = Math.max(0, warnT - dt);
      if (!cr) return;
      const f = forwardOf(cr, _a);
      for (const e of fighters) {
        if (e.friendly || !live(e) || e.target !== cr) continue;
        _b.copy(e.pos).sub(cr.pos); const d = _b.length(); if (d > 45 || d < 1) continue;
        if (_b.dot(f) / d < -0.35) { warnT = 0.4; break; }
      }
      if (warnT > 0 && (warnBeep -= dt) <= 0) { warnBeep = 0.55; sfx(ctx, 'ui', null, { pitch: 2.2, volume: 0.3 }); }
    },
    update(dt) {
      if (S.disposed) return;
      boltAcc += dt;
      while (boltAcc >= 1 / 60) { boltAcc -= 1 / 60; S._stepBolts(1 / 60); }
      S._updateLock(dt); S._updateSlalom(dt); S._updateDock(dt); S._updateWarn(dt);
      if (flashT > 0) flashT -= dt;
      if (S._hitT > 0) S._hitT -= dt;
      if (S._hitMarkT > 0) S._hitMarkT -= dt;
      if (sl.gateFlash > 0) sl.gateFlash -= dt;
    },
    // ---- HUD (once per render frame, after the camera)
    frameUpdate() {
      if (S.disposed) return;
      try { ui.update(S.hudState()); } catch (e) { if (!S._uiErr) { S._uiErr = true; console.error('[dogfight hud]', e); } }
    },
    hudState() {
      const cam = ctx.camera?.camera, p = ctx.player, cr = S.playerCraft;
      const st = { flying: !!cr, marks: [], reticle: null, target: null, warn: warnT > 0, flash: flashT > 0 ? flashText : null, hit: (S._hitT || 0) > 0, hitMark: (S._hitMarkT || 0) > 0, slalom: null, dock: null, counts: null, speed: 0, parked: false };
      if (!cam || !p?.pos) return st;
      cam.updateMatrixWorld?.();
      const camPos = cam.position, camDir = cam.getWorldDirection(_d);
      const proj = (w) => { // -> {x, y (ndc), on (inside the screen), behind}
        _c.copy(w).sub(camPos); const behind = _c.dot(camDir) < 0.1;
        _c.copy(w).project(cam); let x = _c.x, y = _c.y;
        if (behind) { x = -x; y = -y; if (Math.abs(x) < 1e-3 && Math.abs(y) < 1e-3) y = -1; }
        return { x, y, on: !behind && Math.abs(x) < 0.94 && Math.abs(y) < 0.9, behind };
      };
      if (cr) {
        st.speed = Math.round(cr.body?.vel?.length?.() ?? Math.abs(cr.speed)); st.parked = !!cr.parked;
        const f = forwardOf(cr, _a); const aim = centerOf(cr, _b).addScaledVector(f, 45);
        let rt = null; try { rt = ctx.aim?.reticle?.(); } catch (e) {}
        if (rt && rt.mode === 'flight' && Number.isFinite(rt.ndcX)) st.reticle = { x: rt.ndcX, y: rt.ndcY };
        else { const r = proj(aim); if (!r.behind) st.reticle = { x: r.x, y: r.y }; }
        const t = lock.target;
        if (t && live(t)) {
          const tc = centerOf(t, _b).clone(), r2 = proj(tc);
          st.target = { x: r2.x, y: r2.y, on: r2.on, lock: lock.t, locked: lock.locked, name: t.isFighter ? `${t.callsign} · ${t.sk?.label || ''}` : (t.def?.label || 'Target'), hp: t.isFighter ? Math.max(0, t.hp) / (t.maxHp || 1) : null, dist: Math.round(tc.distanceTo(cr.pos)) };
        }
      }
      // markers: fighters (enemy red / friendly blue), plus the next slalom gate and the docking bay
      const me = cr || p; let nE = 0, nF = 0;
      const list = [...fighters].filter(live).sort((a, b) => a.pos.distanceToSquared(me.pos) - b.pos.distanceToSquared(me.pos));
      for (const e of list) {
        if (e.friendly) nF++; else nE++;
        if (st.marks.length >= 10 || e === lock.target) continue;
        const d = e.pos.distanceTo(me.pos); if (d > 260) continue;
        const r = proj(centerOf(e, _b));
        st.marks.push({ x: r.x, y: r.y, on: r.on, kind: e.friendly ? 'wing' : 'foe', d: Math.round(d), label: e.friendly ? e.callsign : '' });
      }
      if (fighters.size) st.counts = { foes: nE, wings: nF };
      if (gates.size) {
        const g = sl.on ? [...gates].find((x) => x.course === sl.course && x.index === sl.next) : [...gates].filter((x) => x.index === 1).sort((a, b) => a.pos.distanceToSquared(me.pos) - b.pos.distanceToSquared(me.pos))[0];
        if (g) { const r = proj(g.center(_b)); st.marks.push({ x: r.x, y: r.y, on: r.on, kind: 'goal', d: Math.round(g.pos.distanceTo(me.pos)), label: sl.on ? `Gate ${g.index}` : 'Slalom start' }); }
      }
      if (sl.on || sl.done != null) st.slalom = { on: sl.on, t: sl.on ? sl.t : sl.done, next: Math.min(sl.next, sl.total), total: sl.total, best: sl.best, done: sl.done != null && !sl.on, msg: sl.msg, flash: sl.gateFlash > 0 };
      if (cr && bays.size && !dock.guide) {
        let best = null, bd = Infinity; for (const b of bays) { if (b.docked && b.once) continue; const d = b.pos.distanceTo(cr.pos); if (d < bd) { bd = d; best = b; } }
        if (best) { const r = proj(best.mouth(_b)); st.marks.push({ x: r.x, y: r.y, on: r.on, kind: 'dock', d: Math.round(bd), label: 'Dock' }); }
      }
      if (dock.guide) st.dock = dock.guide; else if (dock.doneT > 0) st.dock = { done: true };
      return st;
    },
    dispose() {
      if (S.disposed) return; S.disposed = true;
      for (const b of [...bolts, ...S._spare]) { b.mesh?.parent?.remove(b.mesh); }
      bolts.length = 0; S._spare.length = 0;
      for (const m of boltMats.values()) { try { m.dispose(); } catch (e) {} }
      boltGeo.dispose();
      try { ui.hide(); } catch (e) {}
      const c = S._lockCraft; if (c) c.lockTarget = null;
      try { S._unreg?.(); } catch (e) {}
      if (ctx.dogfight === S) ctx.dogfight = null;
    },
  };
  ctx.rewind?.add({ name: 'dogfight', roots: [fighters, gates, bays, squads, bolts, lock, sl, dock], get: () => [boltAcc, flashT, flashText, warnT, warnBeep, sessionKills], set: (v) => { [boltAcc, flashT, flashText, warnT, warnBeep, sessionKills] = v; } }); // checkpoint rewind (play/rewind.js)
  return S;
}
// squared distance from point c to segment a-b
function segDist2(a, b, c) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 1e-9 ? ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = a.x + abx * t - c.x, y = a.y + aby * t - c.y, z = a.z + abz * t - c.z;
  return x * x + y * y + z * z;
}
