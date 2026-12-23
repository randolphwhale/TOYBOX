// W6-01 Party Pack. A 'party_host' part runs a Party Cup: N rounds (default 5) drawn from 8 micro-games, each a 45 s rule
// function over existing things (kit coin meshes, bowling pins + ball, beach balls, a crumbling tile floor, pop-up targets,
// rings, treats). You play against two AI rivals that reuse the Match Day TeamPlayer actor (systems/match.js).
//   ctx.party = PartyCup (built by the host on its first update; a restart builds a fresh one).
//   Flow: idle (walk up to the host + Action, or props.autoStart) -> intro (Director orbit + title card)
//     -> per round: banner (3.5 s: rule card, 3-2-1, props laid out) -> play (roundTime) -> result (3.5 s: scores, cup stars)
//     -> podium (Director cutscene on a champ_podium, confetti) -> done (player 1st => objectives 'party' + game.win()).
//   Cup stars per round: 1st 3, 2nd 2, 3rd 1 (ties share the higher place). Final order: stars, then total round score.
//   Game rule object: {id, label, color, rule, setup(G), update(G, dt), ai(G, rival, dt), finish?(G), onRivalHit?(G, rival, hit),
//     start?(G) (spot layout)}; G is the PartyCup (helpers: spot, gy, vis, unvis, spawnE, add, setScore, touch, pos, bump, rand).
//   Rival AI per game writes rival.goal / rival.goalSpeed / rival.wantJump; PartyRival.think moves with TeamPlayer._move.
//   Events: ctx.events 'party' {type:'start'|'round'|'score'|'roundEnd'|'cup', ...}. HUD: ui/hud/party.js (self-mounting).
import { strikeBtn } from '../input/strike.js';
import { consumePress } from '../play/Input.js';
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { TeamPlayer, teamPlayerMesh } from './match.js';
import { kickProp } from './sports.js';
import { director } from './director.js';
import { partyHud } from '../ui/hud/party.js';
import { actionGlyph } from '../ui/hud/menunav.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p.clone ? p.clone() : p, o || {}); } catch (e) {} };
const toast = (ctx, t) => { try { ctx?.game?.toast?.(t); } catch (e) {} };
const hasDef = (ctx, id) => !!ctx.registry?.getDef?.(id);
const firstDef = (ctx, ids) => ids.find((id) => hasDef(ctx, id)) || null;
const hex = (s) => (typeof s === 'number' ? s : parseInt(String(s).replace('#', ''), 16) || 0xffffff);

export const ROUND_STARS = [3, 2, 1];
export const COMPETITORS = [
  { name: 'You', color: '#ffd23f' },
  { name: 'Pip Rally', color: '#4d8dff', team: 'blue', role: 'striker', num: 3 },
  { name: 'Marmalade Max', color: '#ff9a3c', team: 'red', role: 'keeper', num: 8 },
];

// ------------------------------------------------------------------ shared visuals (templates cloned per use)
const TPL = new Map();
function tpl(kit, key, build) {
  let t = TPL.get(key);
  if (!t) { t = build(kit); t.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.userData.shared = true; }); TPL.set(key, t); }
  const c = t.clone(true); c.userData = {}; return c;
}
const TREAT_COLORS = [0xff6fb5, 0x5fe0b0, 0xffd84a];
export const TREAT_NAMES = ['PINK', 'MINT', 'LEMON'];
const BUILD = {
  coin: (kit) => { const g = kit.group(); const c = kit.coinMesh(0.42); c.position.y = -0.42; const s = kit.group(c); s.name = 'spin'; s.position.y = 0.55; g.add(s); return g; },
  bigcoin: (kit) => { const g = kit.group(); const c = kit.coinMesh(0.7, 0xffb81a); c.position.y = -0.7; const gem = kit.mesh(new THREE.OctahedronGeometry(0.22, 0), 0x52e0ff, { emissive: 0x0a3a50 }); gem.position.set(0, 0, 0.2); gem.scale.z = 0.5; const s = kit.group(c, gem); s.name = 'spin'; s.position.y = 0.9; g.add(s); return g; },
  bomb: (kit) => {
    const g = kit.group(); const b = kit.sphere(0.42, 0x23262f, { emissive: 0x000000 }); b.position.y = -0.42; g.add(b);
    const cap = kit.cyl(0.14, 0.16, 0.16, 0x8a8f99, 10); cap.position.y = 0.36; g.add(cap);
    const fuse = kit.cyl(0.035, 0.035, 0.28, 0xc9a26b, 6); fuse.position.set(0.05, 0.5, 0); fuse.rotation.z = -0.4; g.add(fuse);
    const spark = kit.sphere(0.09, 0xffd23f, { emissive: 0xff8a00, emissiveIntensity: 1 }); spark.name = 'spark'; spark.position.set(0.14, 0.7, 0); g.add(spark);
    const shine = kit.sphere(0.1, 0xffffff); shine.position.set(-0.17, 0.12, 0.25); shine.scale.set(1, 0.6, 0.4); g.add(shine);
    const eyes = kit.eyes(0.08, 0.14); eyes.position.set(0, 0.05, 0.38); g.add(eyes);
    return g;
  },
  target: (kit) => {
    const g = kit.group(); const post = kit.cyl(0.07, 0.09, 1.1, 0x8a5a2b, 8); g.add(post);
    const face = kit.group(); face.name = 'face'; face.position.y = 1.4; g.add(face);
    const rings = [[0.62, 0xffffff], [0.5, 0xff4d4d], [0.36, 0xffffff], [0.22, 0xff4d4d], [0.1, 0xffd23f]];
    rings.forEach(([r, c], i) => { const d = kit.cyl(r, r, 0.08 + i * 0.02, c, 24); d.rotation.x = Math.PI / 2; d.position.z = -0.04 - i * 0.01; face.add(d); const d2 = d.clone(); d2.rotation.x = -Math.PI / 2; d2.position.z = 0.04 + i * 0.01; face.add(d2); });
    return g;
  },
  goldtarget: (kit) => {
    const g = kit.group(); const face = kit.group(); face.name = 'face'; g.add(face);
    const rings = [[0.55, 0xffd23f], [0.4, 0xffffff], [0.24, 0xffb81a], [0.1, 0xff4d4d]];
    rings.forEach(([r, c], i) => { const d = kit.cyl(r, r, 0.1 + i * 0.02, c, 24, { emissive: 0x332200 }); d.rotation.x = Math.PI / 2; d.position.z = -0.05; face.add(d); });
    const halo = kit.sparkleRing(0.75, 0xfff27a); halo.rotation.x = Math.PI / 2; face.add(halo);
    return g;
  },
  ring: (kit) => { const g = kit.group(); const t = kit.mesh(new THREE.TorusGeometry(0.95, 0.12, 10, 32), 0x39c6ff, { emissive: 0x0a4a66 }); t.name = 'hoop'; g.add(t); const t2 = kit.mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 32), 0xffffff, { emissive: 0x666666 }); t2.position.z = 0.1; g.add(t2); return g; },
  goldring: (kit) => { const g = kit.group(); const t = kit.mesh(new THREE.TorusGeometry(0.85, 0.14, 10, 32), 0xffd23f, { emissive: 0x664400 }); t.name = 'hoop'; g.add(t); for (let i = 0; i < 6; i++) { const s = kit.star(0.14, 0.06, 0xffffff); const a = (i / 6) * Math.PI * 2; s.position.set(Math.cos(a) * 0.85, Math.sin(a) * 0.85 - 0.14, 0); g.add(s); } return g; },
  critter: (kit) => {
    const g = kit.group(); const body = kit.group(); body.name = 'body'; g.add(body);
    const b = kit.blob(1.5, 0x9b6bff, undefined, 1, 0.85, 1); body.add(b);
    const belly = kit.blob(1.0, 0xd8c4ff, undefined, 1, 0.8, 0.6); belly.position.set(0, 0.25, 0.75); body.add(belly);
    const mouth = kit.blob(0.55, 0x3a1a4a, undefined, 1.3, 0.7, 0.5); mouth.name = 'mouth'; mouth.position.set(0, 1.05, 1.25); body.add(mouth);
    const tongue = kit.blob(0.3, 0xff6fb5, undefined, 1.2, 0.5, 0.6); tongue.position.set(0, 0.9, 1.4); body.add(tongue);
    const eyes = kit.eyes(0.3, 0.42); eyes.position.set(0, 1.95, 1.05); body.add(eyes);
    for (const s of [-1, 1]) { const ear = kit.cone(0.3, 0.7, 0x9b6bff, 10); ear.position.set(s * 0.8, 2.25, 0); ear.rotation.z = -s * 0.35; body.add(ear); const ft = kit.blob(0.45, 0x7a4fe0, undefined, 1.2, 0.6, 1.4); ft.position.set(s * 0.85, -0.1, 0.5); body.add(ft); }
    const bub = kit.group(); bub.name = 'bubble'; bub.position.set(1.6, 3.4, 0); g.add(bub);
    const cl = kit.cloud(0.9, 0xffffff); bub.add(cl);
    for (const [x, y, r] of [[-0.6, -0.7, 0.18], [-0.95, -1.05, 0.11]]) { const d = kit.sphere(r, 0xffffff); d.position.set(x, y, 0); bub.add(d); }
    return g;
  },
  pen: (kit) => { const g = kit.group(); const d = kit.cyl(2.6, 2.6, 0.05, 0xffffff, 32); g.add(d); return g; },
  marker: (kit) => { const g = kit.group(); const r = kit.mesh(new THREE.TorusGeometry(0.75, 0.07, 6, 28), 0xffffff, { emissive: 0x444444 }); r.rotation.x = Math.PI / 2; r.position.y = 0.06; g.add(r); return g; },
};
for (let i = 0; i < 3; i++) {
  BUILD['treat' + i] = (kit) => { const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.35; g.add(s); const c = kit.sphere(0.22, TREAT_COLORS[i], { emissive: TREAT_COLORS[i], emissiveIntensity: 0.15 }); c.position.y = -0.22; s.add(c); for (const x of [-1, 1]) { const w = kit.cone(0.13, 0.2, 0xffffff, 8); w.rotation.z = x * Math.PI / 2; w.position.set(x * 0.3, 0, 0); s.add(w); } return g; };
  BUILD['pen' + i] = (kit) => {
    const col = hex(COMPETITORS[i].color), g = kit.group();
    const d = kit.cyl(2.6, 2.6, 0.06, col, 32, { emissive: col, emissiveIntensity: 0.18 }); g.add(d);
    const inner = kit.cyl(2.1, 2.1, 0.08, 0xffffff, 32); g.add(inner);
    const dot = kit.cyl(1.9, 1.9, 0.09, col, 32); g.add(dot);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const p = kit.cyl(0.1, 0.12, 0.6, col, 8); p.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6); g.add(p); }
    const pole = kit.cyl(0.06, 0.06, 2.6, 0xffffff, 8); pole.position.set(0, 0, 2.6); g.add(pole);
    const flag = kit.box(0.9, 0.55, 0.05, col); flag.position.set(0.45, 2.0, 2.6); g.add(flag);
    return g;
  };
}

// ------------------------------------------------------------------ the rival (Match Day TeamPlayer reused)
export function rivalMesh(kit, slot = 1) {
  const C = COMPETITORS[slot === 2 ? 2 : 1];
  const root = teamPlayerMesh(kit, { team: C.team, role: C.role, sport: 'soccer', num: C.num });
  const head = root.getObjectByName('head');
  if (head) {
    const hat = kit.group(); hat.position.y = C.role === 'keeper' ? 0.52 : 0.4;
    const cone = kit.cone(0.17, 0.42, hex(C.color), 14); hat.add(cone);
    const band = kit.cyl(0.13, 0.15, 0.07, 0xffffff, 14); band.position.y = 0.1; hat.add(band);
    const pom = kit.sphere(0.07, 0xffffff); pom.position.y = 0.4; hat.add(pom);
    hat.rotation.z = 0.18; head.add(hat);
  }
  return root;
}
export class PartyRival extends TeamPlayer {
  constructor(part, ctx) {
    super(part, ctx);
    this.isPartyRival = true; this.pslot = +part.props?.slot === 2 ? 2 : 1;
    this.skill = clamp(+part.props?.skill || 3, 1, 5);
    this.partyName = String(part.props?.name || COMPETITORS[this.pslot].name).slice(0, 18);
    this.goal = new THREE.Vector3().copy(this.pos); this.look = null; this.goalSpeed = 0; this.wantJump = false;
    this.thinkT = 0; this.bumpCd = 2; this.aiT = null; this.aiData = null; this.hop = 0;
  }
  get cup() { const c = this.ctx.party; return c && c.host?.alive !== false ? c : null; }
  think(dt, ctx) {
    if (this.kickCd > 0) this.kickCd -= dt; if (this.kickAnim > 0) this.kickAnim -= dt; if (this.bumpCd > 0) this.bumpCd -= dt;
    if (this.stunT > 0) { this.stunT -= dt; this._move(dt, this.pos, 0); return; }
    const cup = this.cup; this.look = null; this.wantJump = false;
    let driven = false;
    if (cup) { try { driven = cup.driveRival(this, dt); } catch (e) { if (!this._err) { this._err = true; console.error('[party rival]', e); } } }
    if (!driven) { this.goal.copy(this.pos); this.goalSpeed = 0; }
    if (this.celebT > 0) { this.celebT -= dt; if (this.body.grounded && Math.random() < dt * 3) { this.body.vel.y = 7; this.body.grounded = false; } }
    this._move(dt, this.goal, this.goalSpeed, this.look);
    if (this.wantJump && this.body.grounded) {
      const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.3) { const sp = Math.max(this.goalSpeed, 4); this.vx = (dx / d) * sp; this.vz = (dz / d) * sp; this.body.vel.x = this.vx; this.body.vel.z = this.vz; }
      this.body.vel.y = 11.5; this.body.grounded = false; sound(ctx, 'jump', { pos: this.pos, pitch: 1.2, volume: 0.35 }); }
  }
  onHit(hit) { const r = super.onHit(hit); if (r) { try { this.cup?.onRivalHit(this, hit); } catch (e) { console.error(e); } } return r; }
  onPlayerContact(player, contact) {
    if (contact?.kind === 'stomp') { player.bounce?.(10); this.onHit({ kind: 'stomp', from: player }); return; }
    try { this.cup?.onContact(this, player); } catch (e) { console.error(e); }
  }
}

// ------------------------------------------------------------------ crumbling floor tile (Tumble Tiles)
export class PartyTile extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    this.state = 'solid'; this.t = 0; this.vy = 0; this.base = this.pos.y; this.noSeparate = true;
    this.inner = this.object3D.getObjectByName('tile') || this.object3D;
    this.mat0 = this.inner.material || null; this.matW = ctx.kit?.mat?.(0xff5a4d, { emissive: 0x551100 }) || null;
  }
  get solid() { return this.state === 'solid'; }
  step(delay = 0.6) { if (this.state !== 'solid') return false; this.state = 'wobble'; this.t = 0; this.dur = delay; sound(this.ctx, 'crack', { pos: this.pos, volume: 0.35, pitch: 0.9 + Math.random() * 0.3 }); return true; }
  update(dt) {
    if (this.state === 'wobble') {
      this.t += dt; const k = this.t / this.dur;
      this.inner.position.x = Math.sin(this.t * 55) * 0.06 * (0.4 + k); this.inner.position.z = Math.cos(this.t * 47) * 0.05 * (0.4 + k);
      if (this.matW && this.mat0) this.inner.material = Math.sin(this.t * (12 + k * 30)) > 0 ? this.matW : this.mat0;
      if (this.t >= this.dur) { this.state = 'fall'; this.vy = 0; this.setCollidersEnabled(false); if (this.mat0) this.inner.material = this.mat0; sound(this.ctx, 'crumble', { pos: this.pos, volume: 0.3 }); }
    } else if (this.state === 'fall') {
      this.vy -= 30 * dt; this.pos.y += this.vy * dt; this.inner.rotation.x += dt * 1.7; this.inner.rotation.z += dt * 1.1;
      if (this.pos.y < this.base - 12) { this.state = 'gone'; this.object3D.visible = false; try { this.ctx.despawn(this); } catch (e) {} }
    }
  }
}

// ------------------------------------------------------------------ helpers for the games
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function nearestComp(G, pos, maxD = Infinity, skip = -1) {
  let best = -1, bd = maxD;
  for (let i = 0; i < 3; i++) { if (i === skip || !G.active(i)) continue; const p = G.pos(i); if (!p) continue; const d = dist2(p, pos); if (d < bd) { bd = d; best = i; } }
  return best;
}
// wander target inside the arena (keeps idle rivals lively)
function wander(G, r, speed = 0.5) {
  const now = G.ctx.time || 0;
  if (!(r._wT > now) || dist2(r.goal, r.pos) < 0.6) { G.spot(G.R * 0.7, r.goal); r._wT = now + rnd(1, 2.2); }
  r.goalSpeed = G.rivalSpeed(r) * speed;
}
function stepThink(r, dt, G) { r.thinkT -= dt; if (r.thinkT > 0) return false; r.thinkT = G.reaction(r); return true; }
// spill n collectibles around a position, flying outward
function flingOut(o, from, G) { const a = Math.random() * Math.PI * 2, sp = rnd(3, 6); o.userData.vx = Math.cos(a) * sp; o.userData.vz = Math.sin(a) * sp; o.userData.vy = rnd(5, 8); o.position.set(from.x, from.y + 1.2, from.z); o.userData.fly = true; }
function flyStep(o, dt, G) {
  const u = o.userData; if (!u.fly) return;
  u.vy -= 25 * dt; o.position.x += u.vx * dt; o.position.y += u.vy * dt; o.position.z += u.vz * dt;
  // keep inside the arena
  const dx = o.position.x - G.c.x, dz = o.position.z - G.c.z, d = Math.hypot(dx, dz);
  if (d > G.R - 0.8) { o.position.x = G.c.x + (dx / d) * (G.R - 0.8); o.position.z = G.c.z + (dz / d) * (G.R - 0.8); u.vx *= -0.4; u.vz *= -0.4; }
  const gy = u.gy ?? G.c.y; if (o.position.y <= gy && u.vy < 0) { o.position.y = gy; if (u.vy < -4) u.vy *= -0.35; else { u.fly = false; u.vy = 0; } u.vx *= 0.6; u.vz *= 0.6; }
}

// ------------------------------------------------------------------ the 8 micro-games
const GAME_LIST = [];
const game = (g) => { GAME_LIST.push(g); return g; };

// 1. Coin Scramble ----------------------------------------------------------------
game({
  id: 'coins', label: 'Coin Scramble', color: '#ffd23f',
  rule: 'Grab the most coins! Big coins are worth 5. Stomp a rival and they spill their coins.',
  setup(G) { const s = G.s; s.coins = []; s.spawnT = 0; s.bigT = 7; for (let i = 0; i < 14; i++) this.addCoin(G, false, null, i * 0.04); },
  addCoin(G, big, from, delay = 0) {
    const s = G.s; const o = G.vis(big ? 'bigcoin' : 'coin', from || G.spot(G.R - 1.2, _a, 1.5));
    o.userData.v = big ? 5 : 1; o.userData.gy = G.gy(o.position.x, o.position.z);
    if (from) flingOut(o, from, G); else { o.position.y = o.userData.gy + 7 + delay * 20; o.userData.fly = true; o.userData.vx = 0; o.userData.vz = 0; o.userData.vy = 0; }
    s.coins.push(o); return o;
  },
  update(G, dt) {
    const s = G.s;
    for (let k = s.coins.length - 1; k >= 0; k--) {
      const o = s.coins[k]; flyStep(o, dt, G); const sp = o.getObjectByName('spin'); if (sp) sp.rotation.y += dt * (o.userData.v > 1 ? 2 : 4);
      if (o.userData.fly && o.userData.vy > 0) continue;
      for (let i = 0; i < 3; i++) {
        if (!G.touch(i, o.position, o.userData.v > 1 ? 1.0 : 0.75, 1.2)) continue;
        G.add(i, o.userData.v, o.position, '+' + o.userData.v); sound(G.ctx, 'coin', { pos: o.position, pitch: o.userData.v > 1 ? 0.8 : 1 + Math.random() * 0.1 });
        burst(G.ctx, 'sparkle', o.position, { count: o.userData.v > 1 ? 18 : 5, color: 0xffd23f });
        G.unvis(o); s.coins.splice(k, 1); break;
      }
    }
    if (s.coins.length < 11 && (s.spawnT -= dt) <= 0) { s.spawnT = 0.45; this.addCoin(G, false); }
    if ((s.bigT -= dt) <= 0) { s.bigT = rnd(7, 10); const o = this.addCoin(G, true); burst(G.ctx, 'sparkle', o.position, { count: 20, color: 0xffb81a }); G.banner('BIG COIN!', 'Worth 5', '#ffb81a', 1.2); sound(G.ctx, 'star', { volume: 0.4 }); }
  },
  spill(G, i, n, from) { const have = G.score[i]; const k = Math.min(n, have); if (k <= 0) return; G.add(i, -k, from, '-' + k); for (let j = 0; j < k; j++) this.addCoin(G, false, from); sound(G.ctx, 'coin', { pos: from, pitch: 0.6 }); },
  onRivalHit(G, r, hit) { if (hit?.kind === 'stomp' || hit?.from === G.ctx.player) this.spill(G, r.pslot, 3, r.pos); },
  ai(G, r, dt) {
    const s = G.s, me = r.pslot, P = G.ctx.player;
    // shove the player when they're carrying a lot
    if (r.bumpCd <= 0 && G.score[0] >= 3 && P && dist2(P.pos, r.pos) < 1.2 && Math.abs(P.pos.y - r.pos.y) < 1 && Math.random() < 0.02 * r.skill) { r.bumpCd = 5 - r.skill * 0.5; G.bump(0, r.pos, 0.7); this.spill(G, 0, 2, P.pos); G.popup(r.pos, 'SHOVE!', COMPETITORS[me].color); }
    if (stepThink(r, dt, G) || !r.aiT || !s.coins.includes(r.aiT)) {
      let best = null, bs = -Infinity;
      for (const o of s.coins) {
        if (o.userData.fly && o.position.y > (o.userData.gy ?? G.c.y) + 2) continue;
        const d = dist2(o.position, r.pos); let sc = o.userData.v * 2.2 / (d + 2);
        for (let i = 0; i < 3; i++) if (i !== me && G.active(i) && dist2(G.pos(i), o.position) < d - 1) sc *= 0.45;
        sc *= 1 + (Math.random() - 0.5) * (1.2 - r.skill * 0.2);
        if (sc > bs) { bs = sc; best = o; }
      }
      r.aiT = best;
    }
    if (r.aiT) r.goal.copy(r.aiT.position); else wander(G, r);
    r.goalSpeed = G.rivalSpeed(r);
  },
});

// 2. Hot Bomb ---------------------------------------------------------------------
game({
  id: 'bomb', label: 'Hot Bomb', color: '#ff4d4d',
  rule: 'Do not be holding the bomb when it blows! Run into someone to pass it. Every blast you survive = +2.',
  setup(G) { const s = G.s; s.bomb = G.vis('bomb', G.c); s.bomb.visible = false; s.mk = G.vis('marker', G.c); s.holder = -1; s.gap = 0.2; s.fuse = 0; s.backT = 0; s.last = -1; s.beep = 0; s.spark = 0; s.max = 9; },
  give(G, i) { const s = G.s; s.holder = i; s.fuse = s.max = rnd(6.5, 10.5); s.last = -1; s.backT = 0; s.bomb.visible = true; G.popup(G.pos(i), i === 0 ? 'YOU HAVE THE BOMB!' : 'HOT!', '#ff4d4d'); sound(G.ctx, 'fire', { pitch: 1.4 }); },
  update(G, dt) {
    const s = G.s;
    if (s.holder < 0) {
      s.bomb.visible = false; s.mk.visible = false;
      if ((s.gap -= dt) <= 0) { // hand it to the leader (catch-up!) or someone random
        const lead = G.score.indexOf(Math.max(...G.score)); const pick = Math.random() < 0.55 && G.score[lead] > 0 ? lead : Math.floor(Math.random() * 3);
        this.give(G, pick);
      }
      return;
    }
    const hp = G.pos(s.holder), k = clamp(s.fuse / s.max, 0, 1);
    s.bomb.position.set(hp.x, hp.y + 2.35 + Math.sin(G.t * 14) * 0.06, hp.z); s.bomb.rotation.y += dt * 3;
    const sc = 1 + (1 - k) * 0.35 + Math.max(0, Math.sin(G.t * (6 + (1 - k) * 26))) * 0.12; s.bomb.scale.setScalar(sc);
    s.mk.visible = true; s.mk.position.set(hp.x, hp.y, hp.z); s.mk.scale.setScalar(1 + Math.sin(G.t * 10) * 0.1);
    s.fuse -= dt; s.backT -= dt;
    if ((s.beep -= dt) <= 0) { s.beep = 0.08 + k * 0.5; sound(G.ctx, 'blip', { pos: s.bomb.position, pitch: 1.6 - k * 0.7, volume: 0.5 }); }
    if ((s.spark -= dt) <= 0) { s.spark = 0.12; const sp = s.bomb.getObjectByName('spark'); if (sp) { sp.getWorldPosition(_a); burst(G.ctx, 'fire', _a, { count: 2, size: 0.5, speed: 0.6 }); } }
    // pass on touch
    for (let j = 0; j < 3; j++) {
      if (j === s.holder || !G.active(j) || (j === s.last && s.backT > 0)) continue;
      const pj = G.pos(j); if (dist2(pj, hp) > 1.25 || Math.abs(pj.y - hp.y) > 1.6) continue;
      s.last = s.holder; s.backT = 1.1; s.holder = j;
      sound(G.ctx, 'pop', { pos: pj, pitch: 1.2 }); burst(G.ctx, 'star', _a.copy(pj).setY(pj.y + 2.2), { count: 6 });
      G.popup(pj, j === 0 ? 'TAG, YOU HAVE IT!' : 'PASSED!', '#ff4d4d'); G.ctx.hitstop?.(0.04);
      break;
    }
    if (s.fuse <= 0) this.boom(G);
  },
  boom(G, buzzer = false) {
    const s = G.s, v = s.holder; if (v < 0) return;
    const p = G.pos(v); _a.copy(p).setY(p.y + 1.6);
    burst(G.ctx, 'fire', _a, { count: 24, speed: 2 }); burst(G.ctx, 'smoke', _a, { count: 14 }); burst(G.ctx, 'debris', _a, { count: 10 });
    sound(G.ctx, 'explode', { pos: _a }); try { G.ctx.camera?.shake?.(v === 0 ? 0.6 : 0.3, 400); } catch (e) {} G.ctx.hitstop?.(0.08);
    G.bump(v, _b.set(p.x + rnd(-0.3, 0.3), p.y, p.z + rnd(-0.3, 0.3)), 1.4, 12);
    G.popup(p, 'BOOM!', '#ff4d4d');
    for (let i = 0; i < 3; i++) if (i !== v && G.active(i)) G.add(i, 2, G.pos(i), '+2 survived');
    s.holder = -1; s.gap = buzzer ? 99 : 1.4; s.bomb.visible = false;
  },
  finish(G) { if (G.s.holder >= 0) { G.banner('BUZZER BOOM!', '', '#ff4d4d', 1.5); this.boom(G, true); } },
  ai(G, r, dt) {
    const s = G.s, me = r.pslot;
    if (s.holder === me) { // chase someone (prefers the player), lead the target a little
      if (stepThink(r, dt, G) || r.aiT == null || r.aiT === s.last && s.backT > 0) {
        let best = -1, bd = Infinity; for (let j = 0; j < 3; j++) { if (j === me || !G.active(j) || (j === s.last && s.backT > 0)) continue; const d = dist2(G.pos(j), r.pos) * (j === 0 ? 0.75 : 1); if (d < bd) { bd = d; best = j; } }
        r.aiT = best;
      }
      if (r.aiT != null && r.aiT >= 0) { const t = G.ent(r.aiT); const v = t.vel || t.body?.vel; r.goal.copy(t.pos); if (v) { r.goal.x += v.x * 0.3; r.goal.z += v.z * 0.3; } }
      r.goalSpeed = G.rivalSpeed(r) * 1.14; return;
    }
    r.aiT = null;
    if (s.holder < 0) { wander(G, r, 0.4); return; }
    const hp = G.pos(s.holder), d = dist2(hp, r.pos);
    if (d > 8.5) { wander(G, r, 0.35); return; }
    // flee: away from the holder, bend along the wall when near the edge
    _a.set(r.pos.x - hp.x, 0, r.pos.z - hp.z).normalize();
    const ex = r.pos.x - G.c.x, ez = r.pos.z - G.c.z, ed = Math.hypot(ex, ez);
    if (ed > G.R * 0.65) { const tx = -ez / ed, tz = ex / ed, sgn = (_a.x * tx + _a.z * tz) >= 0 ? 1 : -1; _a.x = _a.x * 0.3 + tx * sgn - (ex / ed) * 0.5; _a.z = _a.z * 0.3 + tz * sgn - (ez / ed) * 0.5; _a.normalize(); }
    r.goal.set(r.pos.x + _a.x * 4, r.pos.y, r.pos.z + _a.z * 4); G.clampIn(r.goal, 1);
    r.goalSpeed = G.rivalSpeed(r) * (0.8 + r.skill * 0.05);
    if (d < 2.2 && r.skill >= 3 && Math.random() < dt * 1.5) r.wantJump = true; // hop over a lunge
  },
});

// 3. Pin Panic --------------------------------------------------------------------
const RACK = [[0, 0], [-0.24, 0.42], [0.24, 0.42], [-0.48, 0.84], [0, 0.84], [0.48, 0.84]];
game({
  id: 'pins', label: 'Pin Panic', color: '#9b6bff',
  rule: 'Knock over bowling pins! Run through them or kick the bowling ball. Clear a whole rack yourself for a STRIKE (+3).',
  setup(G) {
    const s = G.s; s.racks = []; s.pinType = firstDef(G.ctx, ['fun_bowling_pin', 'champ_bowling_pin']); s.respawn = [];
    const bt = firstDef(G.ctx, ['fun_bowling_ball', 'base_beach_ball', 'champ_soccer_ball']);
    s.ball = bt ? G.spawnE(bt, _a.set(G.c.x, G.c.y + 0.6, G.c.z)) : null;
    if (s.ball) { s.ball.alwaysActive = true; s.ballHome = s.ball.pos.clone(); }
    for (let i = 0; i < 4; i++) this.rack(G);
  },
  rack(G) {
    const s = G.s; if (!s.pinType) return;
    // a spot away from the other racks
    let best = null, bs = -1; for (let t = 0; t < 12; t++) { const p = G.spot(G.R - 2, new THREE.Vector3(), 2.5); let m = 99; for (const r of s.racks) m = Math.min(m, dist2(r.c, p)); if (m > bs) { bs = m; best = p; } }
    const yaw = Math.atan2(G.c.x - best.x, G.c.z - best.z) + Math.PI, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const rk = { c: best, pins: [], who: new Set(), left: RACK.length };
    for (const [x, z] of RACK) {
      const px = best.x + x * cs + z * sn, pz = best.z - x * sn + z * cs, py = G.gy(px, pz) + 0.05;
      const e = G.spawnE(s.pinType, _a.set(px, py, pz)); if (!e) continue;
      e._home = e.pos.clone(); e._rk = rk; e._down = false; e.alwaysActive = true; rk.pins.push(e);
    }
    burst(G.ctx, 'sparkle', _a.copy(best).setY(best.y + 0.6), { count: 12, color: 0xc58cff }); sound(G.ctx, 'switch', { pos: best, pitch: 0.8 });
    s.racks.push(rk);
  },
  credit(G, pin) {
    const s = G.s, lt = pin.lastTouch;
    if (lt === 'player') return 0; if (lt?.isPartyRival) return lt.pslot;
    const b = s.ball; if (b && (lt === b || (dist2(b.pos, pin.pos) < 1.8 && Math.hypot(b.body.vel.x, b.body.vel.z) > 2))) { const bl = b.lastTouch; if (bl === 'player') return 0; if (bl?.isPartyRival) return bl.pslot; }
    return nearestComp(G, pin.pos, 2.6);
  },
  update(G, dt) {
    const s = G.s;
    for (let k = s.racks.length - 1; k >= 0; k--) {
      const rk = s.racks[k];
      for (const p of rk.pins) {
        if (p._down) { if (p._downT > 0 && (p._downT -= dt) <= 0) { burst(G.ctx, 'poof', p.pos, { count: 5 }); G.despawnE(p); } continue; }
        const gone = p.alive === false, moved = gone || p.carriedBy || dist2(p.pos, p._home) > 0.4 || p.pos.y < p._home.y - 0.8;
        if (!moved) continue;
        p._down = true; p._downT = 1.3; rk.left--;
        const who = gone ? -1 : this.credit(G, p);
        if (who >= 0) { G.add(who, 1, p.pos, '+1'); rk.who.add(who); } else rk.who.add(-1);
        sound(G.ctx, 'domino', { pos: p.pos, pitch: 0.7 + Math.random() * 0.4 });
        if (p.spinNode) p.spinNode.rotation.z = (Math.random() < 0.5 ? -1 : 1) * 1.45;
      }
      if (rk.left <= 0 && !rk.done) {
        rk.done = true;
        if (rk.who.size === 1) { const w = [...rk.who][0]; if (w >= 0) { G.add(w, 3, rk.c, 'STRIKE! +3'); burst(G.ctx, 'confetti', _a.copy(rk.c).setY(rk.c.y + 1), { count: 30 }); sound(G.ctx, 'cheer'); } }
        s.respawn.push(1.6); s.racks.splice(k, 1);
        // S2 sweep: the pins knocked last are still counting down their poof; keep ticking them (they used to stay forever)
        for (const p of rk.pins) if (p._down && p._downT > 0) (s.fading ||= []).push(p);
      }
    }
    if (s.fading?.length) for (let k = s.fading.length - 1; k >= 0; k--) { const p = s.fading[k]; if ((p._downT -= dt) <= 0) { s.fading.splice(k, 1); burst(G.ctx, 'poof', p.pos, { count: 5 }); G.despawnE(p); } }
    for (let k = s.respawn.length - 1; k >= 0; k--) if ((s.respawn[k] -= dt) <= 0) { s.respawn.splice(k, 1); this.rack(G); }
    const b = s.ball; if (b && b.alive !== false && !b.carriedBy && (dist2(b.pos, G.c) > G.R + 5 || b.pos.y < G.c.y - 6)) { b.setPose(s.ballHome); b.body.vel.set(0, 0, 0); b.wake?.(); burst(G.ctx, 'sparkle', b.pos, { count: 10 }); }
  },
  ai(G, r, dt) {
    const s = G.s;
    if (stepThink(r, dt, G) || !r.aiT || r.aiT._down || r.aiT.alive === false) {
      let best = null, bs = -Infinity;
      for (const rk of s.racks) for (const p of rk.pins) { if (p._down || p.alive === false) continue; const d = dist2(p.pos, r.pos); let sc = -d + rk.left * 0.6 + (Math.random() - 0.5) * (6 - r.skill); for (let i = 0; i < 3; i++) if (i !== r.pslot && G.active(i) && dist2(G.pos(i), p.pos) < 2) sc -= 3; if (sc > bs) { bs = sc; best = p; } }
      r.aiT = best;
      // sometimes boot the bowling ball at a rack
      const b = s.ball; if (b && best && r.kickCd <= 0 && dist2(b.pos, r.pos) < 1.3 && Math.random() < 0.25 * r.skill) { _a.set(best.pos.x - b.pos.x, 0, best.pos.z - b.pos.z); if (kickProp(G.ctx, b, _a, 11 + r.skill, 0.6, r)) { r.kickCd = 0.8; r.kickAnim = 0.25; } }
    }
    const t = r.aiT; if (!t) { wander(G, r, 0.5); return; }
    r.goal.copy(t.pos); r.goalSpeed = G.rivalSpeed(r);
    if (dist2(t.pos, r.pos) < 0.95 && r.kickCd <= 0) { _a.set(t.pos.x - r.pos.x, 0, t.pos.z - r.pos.z); if (kickProp(G.ctx, t, _a, 6 + r.skill, 2.5, r)) { r.kickCd = 1.1 - r.skill * 0.08; r.kickAnim = 0.25; } }
  },
});

// 4. Tumble Tiles (last on the platform) -------------------------------------------
const TN = 7, TS = 1.9;
game({
  id: 'tiles', label: 'Tumble Tiles', color: '#2ec4b6',
  rule: 'Last one on the platform wins! Tiles crumble a moment after you step on them, so keep moving and jump the gaps.',
  setup(G) {
    const s = G.s; s.y = G.c.y + 5; s.tiles = []; s.in = [true, true, true]; s.order = []; s.tick = 2; s.shrinkT = 16; s.ring = 0; s.endT = -1;
    const h = (TN - 1) / 2;
    for (let iz = 0; iz < TN; iz++) for (let ix = 0; ix < TN; ix++) {
      const e = G.spawnE('party_tile', _a.set(G.c.x + (ix - h) * TS, s.y - 0.5, G.c.z + (iz - h) * TS), { props: { tint: (ix + iz) % 2 } });
      s.tiles.push(e || null);
    }
  },
  start(G, i, out) { const s = G.s, a = (i / 3) * Math.PI * 2 + 0.5; return out.set(G.c.x + Math.round(Math.sin(a) * 1.4) * TS, s.y + 0.05, G.c.z + Math.round(Math.cos(a) * 1.4) * TS); },
  tileAt(G, x, z) { const h = (TN - 1) / 2, ix = Math.round((x - G.c.x) / TS + h), iz = Math.round((z - G.c.z) / TS + h); if (ix < 0 || iz < 0 || ix >= TN || iz >= TN) return null; const t = G.s.tiles[iz * TN + ix]; return t && t.alive !== false ? t : null; },
  active(G, i) { return G.s.in[i]; },
  // longest run of missing floor (m) along the straight line a -> b
  gap(G, a, b) {
    const d = dist2(a, b), n = Math.max(1, Math.ceil(d / 0.4)); let run = 0, best = 0;
    for (let k = 1; k <= n; k++) { const f = k / n, t = this.tileAt(G, a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f); if (t && (t.state === 'solid' || t.state === 'wobble')) run = 0; else { run += d / n; if (run > best) best = run; } }
    return best;
  },
  update(G, dt) {
    const s = G.s;
    for (let i = 0; i < 3; i++) {
      if (!s.in[i]) continue; const p = G.pos(i);
      if (p.y < s.y - 2.2) { s.in[i] = false; s.order.push(i); G.popup(p, 'OUT!', COMPETITORS[i].color); sound(G.ctx, 'hurt', { pitch: 1.2 }); if (i === 0) G.banner('You fell!', 'Watch the others battle it out', '#2ec4b6', 1.6); continue; }
      if (Math.abs(p.y - s.y) < 0.45) { const t = this.tileAt(G, p.x, p.z); if (t?.solid) t.step(0.85 + (i === 0 ? 0.1 : 0)); }
    }
    const alive = s.in.filter(Boolean).length;
    if ((s.tick -= dt) <= 0) { s.tick = 2; for (let i = 0; i < 3; i++) if (s.in[i]) G.add(i, 1, G.pos(i), alive > 1 ? '+1' : null); }
    if ((s.shrinkT -= dt) <= 0 && s.ring < 3) { // the edge falls away
      s.shrinkT = 7; const k = s.ring++; let n = 0;
      for (let iz = 0; iz < TN; iz++) for (let ix = 0; ix < TN; ix++) if (Math.min(ix, iz, TN - 1 - ix, TN - 1 - iz) === k) { const t = s.tiles[iz * TN + ix]; if (t?.alive !== false && t?.step?.(0.9 + Math.random() * 0.6)) n++; }
      if (n) G.banner('THE FLOOR IS SHRINKING!', '', '#2ec4b6', 1.4);
    }
    if (s.endT < 0 && alive <= 1) {
      s.endT = 1.6; const w = s.in.indexOf(true);
      if (w >= 0) { G.add(w, 5, G.pos(w), 'LAST ONE STANDING +5'); sound(G.ctx, 'cheer'); }
    }
    if (s.endT > 0 && (s.endT -= dt) <= 0) G.endRound();
  },
  ai(G, r, dt) {
    const s = G.s, me = r.pslot;
    if (!s.in[me]) { r.goal.copy(r.pos); r.goalSpeed = 0; r.look = G.c; return; }
    const here = this.tileAt(G, r.pos.x, r.pos.z), standing = here && Math.abs(r.pos.y - s.y) < 0.3 && r.body.grounded;
    const reached = r.aiT && dist2(r.aiT.pos, r.pos) < 0.45;
    // conserve the floor: wait on the current tile until it is about to drop
    if (standing && (reached || r.aiT === here || !r.aiT) && here.state !== 'fall' && (here.state === 'solid' || here.t < here.dur - (r.leaveT ??= 0.28 + (5 - r.skill) * 0.06 + Math.random() * 0.15))) {
      r.aiT = here; r.goal.copy(here.pos); r.goalSpeed = 2; r.look = G.c; return;
    }
    r.leaveT = undefined;
    if (!r.aiT || r.aiT === here || !r.aiT.solid || reached || ((r.thinkT -= dt) <= 0 && here && !here.solid && Math.random() < 0.3)) {
      r.thinkT = G.reaction(r) * 2;
      let best = null, bs = -Infinity; const h = (TN - 1) / 2;
      for (let iz = 0; iz < TN; iz++) for (let ix = 0; ix < TN; ix++) {
        const t = s.tiles[iz * TN + ix]; if (!t || t.alive === false || !t.solid || t === here) continue;
        let nb = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = s.tiles[(iz + dz) * TN + ix + dx]; if (ix + dx >= 0 && ix + dx < TN && iz + dz >= 0 && iz + dz < TN && q?.solid) nb++; }
        const d = dist2(t.pos, r.pos); if (d > 9 || this.gap(G, r.pos, t.pos) > 2.5) continue;
        let sc = nb * 1.1 - Math.abs(d - 1.9) * 1.1 - Math.hypot(ix - h, iz - h) * 0.3 + (Math.random() - 0.5) * (5 - r.skill) * 0.7;
        for (let i = 0; i < 3; i++) if (i !== me && s.in[i] && dist2(G.pos(i), t.pos) < 1.5) sc -= 1.5;
        if (sc > bs) { bs = sc; best = t; }
      }
      r.aiT = best || r.aiT;
    }
    if (!r.aiT) { r.goal.copy(r.pos); r.goalSpeed = 0; return; }
    r.goal.copy(r.aiT.pos); r.goalSpeed = G.rivalSpeed(r) * 0.8;
    // jump over a real gap ahead (wobbling tiles still hold you)
    const dx = r.goal.x - r.pos.x, dz = r.goal.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
    const ax = r.pos.x + (dx / d) * 0.8, az = r.pos.z + (dz / d) * 0.8, ahead = this.tileAt(G, ax, az);
    const walk = ahead && (ahead.state === 'solid' || ahead.state === 'wobble');
    if (!walk && d > 0.9 && Math.abs(r.pos.y - s.y) < 0.3 && Math.random() < 0.6 + r.skill * 0.08) r.wantJump = true;
  },
});

// 5. Target Rush ------------------------------------------------------------------
game({
  id: 'targets', label: 'Target Rush', color: '#ff7a2a',
  rule: 'Targets pop up all over: smash into them (or attack) first! Floating gold targets are worth 3, jump for them.',
  setup(G) { const s = G.s; s.list = []; s.spawnT = 0.2; },
  spawnTarget(G) {
    const s = G.s, gold = Math.random() < 0.2, p = G.spot(G.R - 1.5, _a, 1);
    for (let t = 0; t < 6; t++) { let ok = true; for (const o of s.list) if (dist2(o.position, p) < 3) ok = false; if (ok) break; G.spot(G.R - 1.5, p, 1); }
    const o = G.vis(gold ? 'goldtarget' : 'target', p); const gy = G.gy(p.x, p.z);
    o.userData = { v: gold ? 3 : 1, gold, t: 0, life: gold ? 4.5 : 5.5, gy, hit: false, hy: gold ? 2.35 : 1.4 };
    o.position.y = gy - (gold ? 0 : 1.6); o.rotation.y = Math.atan2(G.c.x - p.x, G.c.z - p.z);
    if (gold) o.position.y = gy + o.userData.hy;
    o.scale.setScalar(gold ? 0.01 : 1);
    s.list.push(o); sound(G.ctx, 'switch', { pos: p, pitch: gold ? 1.5 : 1.1, volume: 0.5 });
  },
  center(o, out) { return out.set(o.position.x, o.userData.gy + o.userData.hy, o.position.z); },
  update(G, dt) {
    const s = G.s, frenzy = G.left < 12, want = frenzy ? 5 : 3;
    if (frenzy && !s.fr) { s.fr = true; G.banner('FRENZY!', 'Targets everywhere', '#ff7a2a', 1.4); }
    if (s.list.filter((o) => !o.userData.hit).length < want && (s.spawnT -= dt) <= 0) { s.spawnT = frenzy ? 0.3 : 0.7; this.spawnTarget(G); }
    const P = G.ctx.player, atk = strikeBtn(G.ctx.input)?.pressed || G.ctx.input?.action?.pressed;
    for (let k = s.list.length - 1; k >= 0; k--) {
      const o = s.list[k], u = o.userData; u.t += dt;
      if (u.hit) { u.ht += dt; const face = o.getObjectByName('face'); if (face) face.rotation.x = Math.min(Math.PI / 2, u.ht * 9); if (u.gold) o.scale.setScalar(Math.max(0.01, 1 - u.ht * 3)); if (u.ht > 0.5) { G.unvis(o); s.list.splice(k, 1); } continue; }
      // rise / bob / sink
      const up = Math.min(1, u.t / 0.25), down = Math.max(0, (u.t - u.life + 0.35) / 0.35);
      if (u.gold) { o.scale.setScalar(Math.max(0.01, up * (1 - down))); o.position.y = u.gy + u.hy - 0.3 + Math.sin(u.t * 3) * 0.12; o.rotation.y += dt * 1.5; }
      else o.position.y = u.gy - 1.6 * (1 - up) - 1.6 * down;
      if (u.t > u.life) { G.unvis(o); s.list.splice(k, 1); continue; }
      if (up < 1 || down > 0.4) continue;
      this.center(o, _b);
      let who = -1;
      for (let i = 0; i < 3 && who < 0; i++) if (G.touch(i, _b, 0.9, 0.5)) who = i;
      if (who < 0 && atk && P && dist2(P.pos, _b) < 2.3 && Math.abs(P.pos.y + 1 - _b.y) < 1.6) who = 0;
      if (who >= 0) { u.hit = true; u.ht = 0; G.add(who, u.v, _b, '+' + u.v); burst(G.ctx, u.gold ? 'confetti' : 'star', _b, { count: u.gold ? 26 : 8 }); sound(G.ctx, u.gold ? 'star' : 'pop', { pos: _b, pitch: 1 + Math.random() * 0.2, volume: u.gold ? 0.5 : 1 }); }
    }
  },
  ai(G, r, dt) {
    const s = G.s;
    if (stepThink(r, dt, G) || !r.aiT || r.aiT.userData.hit || !s.list.includes(r.aiT)) {
      let best = null, bs = -Infinity;
      for (const o of s.list) { const u = o.userData; if (u.hit || u.t > u.life - 0.6) continue; const d = dist2(o.position, r.pos); let sc = u.v * 3 / (d + 1.5) + (Math.random() - 0.5) * (1 - r.skill * 0.15); for (let i = 0; i < 3; i++) if (i !== r.pslot && G.active(i) && dist2(G.pos(i), o.position) < d * 0.6) sc *= 0.4; if (sc > bs) { bs = sc; best = o; } }
      r.aiT = best;
    }
    const t = r.aiT; if (!t) { wander(G, r, 0.5); return; }
    r.goal.copy(t.position); r.goalSpeed = G.rivalSpeed(r);
    if (t.userData.gold && dist2(t.position, r.pos) < 1.6) r.wantJump = true;
  },
});

// 6. Treat Feast ------------------------------------------------------------------
game({
  id: 'treats', label: 'Treat Feast', color: '#ff6fb5',
  rule: 'Grab treats (carry up to 5) and feed the hungry Chomper in the middle. Its favourite flavour counts double; a full stack of 5 is +3 bonus. Stomp rivals to make them drop theirs.',
  setup(G) {
    const s = G.s; s.list = []; s.carry = [[], [], []]; s.stack = [[], [], []]; s.spawnT = 0; s.chomp = 0;
    s.critter = G.vis('critter', G.c); s.critter.rotation.y = 0; s.crave = Math.floor(Math.random() * 3); s.craveT = 11; s.craveO = null; this.setCrave(G, s.crave, true);
    for (let i = 0; i < 13; i++) this.addTreat(G);
  },
  setCrave(G, c, quiet) {
    const s = G.s; s.crave = c; if (s.craveO) G.unvis(s.craveO);
    const b = s.critter.getObjectByName('bubble'); const o = G.vis('treat' + c, G.c); s.craveO = o;
    if (b) { G.ctx.root?.remove?.(o); b.add(o); o.position.set(0, 0.35, 0.45); o.scale.setScalar(1.6); }
    if (!quiet) { G.banner('CHOMPER CRAVES ' + TREAT_NAMES[c] + '!', 'Double points', '#' + TREAT_COLORS[c].toString(16).padStart(6, '0'), 1.4); sound(G.ctx, 'squeak', { pitch: 0.7 }); }
  },
  addTreat(G, from = null, col = null) {
    const s = G.s, c = col ?? Math.floor(Math.random() * 3);
    const p = from ? _a.copy(from) : G.spot(G.R - 1, _a, 4); const o = G.vis('treat' + c, p);
    o.userData.c = c; o.userData.gy = G.gy(p.x, p.z); if (from) flingOut(o, from, G); else o.position.y = o.userData.gy;
    s.list.push(o); return o;
  },
  restack(G, i) {
    const s = G.s; for (const o of s.stack[i]) G.unvis(o); s.stack[i].length = 0;
    s.carry[i].forEach((c) => { const o = G.vis('treat' + c, G.c); o.scale.setScalar(0.8); s.stack[i].push(o); });
  },
  spill(G, i, from) {
    const s = G.s; if (!s.carry[i].length) return;
    for (const c of s.carry[i]) this.addTreat(G, from, c);
    G.popup(from, 'DROPPED ' + s.carry[i].length + '!', COMPETITORS[i].color); s.carry[i].length = 0; this.restack(G, i); sound(G.ctx, 'pop', { pos: from, pitch: 0.6 });
  },
  onRivalHit(G, r) { this.spill(G, r.pslot, r.pos); },
  update(G, dt) {
    const s = G.s;
    if ((s.craveT -= dt) <= 0) { s.craveT = 11; let c = Math.floor(Math.random() * 2); if (c >= s.crave) c++; this.setCrave(G, c); }
    // critter: wobble, turn toward the nearest carrier, chomp
    const body = s.critter.getObjectByName('body'); if (body) { s.chomp = Math.max(0, s.chomp - dt); const k = s.chomp > 0 ? Math.sin(s.chomp * 25) * 0.12 : Math.sin(G.t * 2.5) * 0.03; body.scale.set(1 + k, 1 - k, 1 + k); }
    let nc = -1, nd = 99; for (let i = 0; i < 3; i++) if (s.carry[i].length) { const d = dist2(G.pos(i), G.c); if (d < nd) { nd = d; nc = i; } }
    if (nc >= 0) { const p = G.pos(nc); const want = Math.atan2(p.x - G.c.x, p.z - G.c.z); let dy = want - s.critter.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.critter.rotation.y += dy * Math.min(1, dt * 4); }
    for (let k = s.list.length - 1; k >= 0; k--) {
      const o = s.list[k]; flyStep(o, dt, G); const sp = o.getObjectByName('spin'); if (sp) { sp.rotation.y += dt * 3; sp.position.y = 0.35 + Math.sin(G.t * 4 + k) * 0.08; }
      if (o.userData.fly && o.userData.vy > 0) continue;
      for (let i = 0; i < 3; i++) {
        if (s.carry[i].length >= 5 || !G.touch(i, o.position, 0.8, 1.2)) continue;
        s.carry[i].push(o.userData.c); this.restack(G, i); G.unvis(o); s.list.splice(k, 1);
        sound(G.ctx, 'pop', { pos: o.position, pitch: 1 + s.carry[i].length * 0.12 }); if (s.carry[i].length === 5 && i === 0) G.popup(G.pos(0), 'FULL! Feed Chomper', '#ff6fb5');
        break;
      }
    }
    for (let i = 0; i < 3; i++) {
      const p = G.pos(i), st = s.stack[i];
      for (let j = 0; j < st.length; j++) { st[j].position.set(p.x + Math.sin(G.t * 5 + j) * 0.04 * j, p.y + 1.95 + j * 0.36, p.z); }
      if (s.carry[i].length && dist2(p, G.c) < 2.4 && Math.abs(p.y - G.c.y) < 2) {
        const n = s.carry[i].length; let pts = 0; for (const c of s.carry[i]) pts += c === s.crave ? 2 : 1; if (n >= 5) pts += 3;
        G.add(i, pts, _a.set(G.c.x, G.c.y + 3, G.c.z), (n >= 5 ? 'FEAST! ' : 'YUM! ') + '+' + pts);
        s.carry[i].length = 0; this.restack(G, i); s.chomp = 0.6; sound(G.ctx, 'squeak', { pitch: 0.6 + Math.random() * 0.2 }); sound(G.ctx, 'coin', { pitch: 0.7 });
        burst(G.ctx, 'confetti', _a.set(G.c.x, G.c.y + 2.5, G.c.z), { count: n * 5 });
      }
    }
    if (s.list.length < 12 && (s.spawnT -= dt) <= 0) { s.spawnT = 0.5; this.addTreat(G); }
  },
  ai(G, r, dt) {
    const s = G.s, me = r.pslot, n = s.carry[me].length, P = G.ctx.player;
    if (r.bumpCd <= 0 && s.carry[0].length >= 2 && P && dist2(P.pos, r.pos) < 1.2 && Math.abs(P.pos.y - r.pos.y) < 1 && Math.random() < 0.02 * r.skill) { r.bumpCd = 5 - r.skill * 0.5; G.bump(0, r.pos, 0.7); this.spill(G, 0, P.pos); G.popup(r.pos, 'SHOVE!', COMPETITORS[me].color); }
    if (!r.aiData) r.aiData = { goalN: 3 };
    if (stepThink(r, dt, G) || (r.aiT && r.aiT !== 'feed' && !s.list.includes(r.aiT))) {
      let best = null, bs = -Infinity;
      for (const o of s.list) { if (o.userData.fly && o.userData.vy > 0) continue; const d = dist2(o.position, r.pos); let sc = (o.userData.c === s.crave ? 2 : 1) * 3 / (d + 2) + (Math.random() - 0.5) * 0.3; if (sc > bs) { bs = sc; best = o; } }
      const feed = n >= 5 || (n >= r.aiData.goalN) || (n > 0 && (!best || dist2(best.position, r.pos) > 7));
      r.aiT = feed ? 'feed' : best;
    }
    if (r.aiT === 'feed') { r.goal.copy(G.c); if (n === 0) { r.aiData.goalN = 2 + Math.floor(Math.random() * (r.skill >= 4 ? 4 : 3)); r.thinkT = 0; } }
    else if (r.aiT) r.goal.copy(r.aiT.position); else wander(G, r, 0.5);
    r.goalSpeed = G.rivalSpeed(r);
  },
  cleanup(G) { const s = G.s; for (const st of s.stack) for (const o of st) G.unvis(o); },
});

// 7. Ring Dash --------------------------------------------------------------------
game({
  id: 'rings', label: 'Ring Dash', color: '#39c6ff',
  rule: 'Dash and jump through drifting rings! Gold rings are worth 3. Chain rings within 2.5 s for combo bonuses.',
  setup(G) { const s = G.s; s.list = []; s.spawnT = 0; s.combo = [0, 0, 0]; s.lastT = [-9, -9, -9]; },
  spawnRing(G) {
    const s = G.s, gold = Math.random() < 0.17, a = Math.random() * Math.PI * 2, rr = rnd(2, G.R - 2);
    const o = G.vis(gold ? 'goldring' : 'ring', G.c);
    o.userData = { gold, v: gold ? 3 : 1, a, rr, w: (Math.random() < 0.5 ? -1 : 1) * rnd(0.12, 0.3), h: gold ? rnd(2.5, 2.9) : rnd(1.2, 2.2), t: 0, life: gold ? 6 : 8, hit: false };
    s.list.push(o); this.place(G, o);
  },
  place(G, o) { const u = o.userData; const x = G.c.x + Math.cos(u.a) * u.rr, z = G.c.z + Math.sin(u.a) * u.rr; o.position.set(x, G.c.y + u.h + Math.sin(u.t * 1.6) * 0.25, z); o.rotation.y = -u.a; },
  update(G, dt) {
    const s = G.s;
    if (s.list.filter((o) => !o.userData.hit).length < 4 && (s.spawnT -= dt) <= 0) { s.spawnT = 0.5; this.spawnRing(G); }
    for (let k = s.list.length - 1; k >= 0; k--) {
      const o = s.list[k], u = o.userData; u.t += dt;
      if (u.hit) { u.ht += dt; o.scale.setScalar(1 + u.ht * 3); if (u.ht > 0.25) { G.unvis(o); s.list.splice(k, 1); } continue; }
      u.a += u.w * dt; this.place(G, o);
      const life = clamp(Math.min(u.t / 0.3, (u.life - u.t) / 0.5), 0.01, 1); o.scale.setScalar(life);
      const hoop = o.getObjectByName('hoop'); if (hoop) hoop.rotation.z += dt * (u.gold ? 3 : 1);
      if (u.t > u.life) { G.unvis(o); s.list.splice(k, 1); continue; }
      if (life < 0.6) continue;
      for (let i = 0; i < 3; i++) {
        const p = G.pos(i); if (!p) continue; const ht = G.height(i);
        if (dist2(p, o.position) > (u.gold ? 0.85 : 0.95) || o.position.y < p.y + 0.2 || o.position.y > p.y + ht + 0.2) continue;
        u.hit = true; u.ht = 0;
        s.combo[i] = G.t - s.lastT[i] < 2.5 ? s.combo[i] + 1 : 1; s.lastT[i] = G.t;
        const bonus = s.combo[i] >= 3 ? 1 : 0; const pts = u.v + bonus;
        G.add(i, pts, o.position, s.combo[i] >= 2 ? `+${pts} x${s.combo[i]} COMBO` : '+' + pts);
        burst(G.ctx, 'ring', o.position, { count: 1, color: u.gold ? 0xffd23f : 0x39c6ff }); burst(G.ctx, 'sparkle', o.position, { count: u.gold ? 18 : 8, color: u.gold ? 0xffd23f : 0x9fe8ff });
        sound(G.ctx, 'checkpoint', { pos: o.position, pitch: 0.9 + Math.min(6, s.combo[i]) * 0.08, volume: 0.5 });
        break;
      }
    }
  },
  ai(G, r, dt) {
    const s = G.s;
    if (stepThink(r, dt, G) || !r.aiT || r.aiT.userData.hit || !s.list.includes(r.aiT)) {
      let best = null, bs = -Infinity;
      for (const o of s.list) { const u = o.userData; if (u.hit || u.t > u.life - 1) continue; const d = dist2(o.position, r.pos); let sc = u.v * 3 / (d + 1) + (Math.random() - 0.5) * (1 - r.skill * 0.15); for (let i = 0; i < 3; i++) if (i !== r.pslot && G.active(i) && dist2(G.pos(i), o.position) < d * 0.5) sc *= 0.4; if (sc > bs) { bs = sc; best = o; } }
      r.aiT = best;
    }
    const t = r.aiT; if (!t) { wander(G, r, 0.5); return; }
    const u = t.userData; // lead the drift
    const a = u.a + u.w * 0.5; r.goal.set(G.c.x + Math.cos(a) * u.rr, G.c.y, G.c.z + Math.sin(a) * u.rr); r.goalSpeed = G.rivalSpeed(r);
    const d = dist2(t.position, r.pos); if (d < 1.8 && t.position.y > r.pos.y + 1.55 && r.body.grounded) r.wantJump = true;
  },
});

// 8. Ball Hoard -------------------------------------------------------------------
game({
  id: 'balls', label: 'Ball Hoard', color: '#52d06a', margin: -1.1,
  rule: 'Kick beach balls into YOUR coloured pen. Whatever is in your pen at the buzzer is your score. Steal from the others!',
  setup(G) {
    const s = G.s; s.pens = []; s.balls = []; s.cnt = [0, 0, 0]; s.bt = firstDef(G.ctx, ['base_beach_ball', 'champ_soccer_ball', 'sport_ball', 'base_ball']);
    const base = Math.atan2(G.host.pos.x - G.c.x, G.host.pos.z - G.c.z) + Math.PI;
    for (let i = 0; i < 3; i++) {
      const a = base + (i / 3) * Math.PI * 2, p = new THREE.Vector3(G.c.x + Math.sin(a) * (G.R - 3.2), 0, G.c.z + Math.cos(a) * (G.R - 3.2)); p.y = G.gy(p.x, p.z);
      const o = G.vis('pen' + i, p); o.position.y += 0.01; o.rotation.y = a; s.pens.push(p);
    }
    if (s.bt) for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const e = G.spawnE(s.bt, _a.set(G.c.x + Math.cos(a) * 1.4, G.c.y + 1.5 + i * 0.3, G.c.z + Math.sin(a) * 1.4)); if (e) { e.alwaysActive = true; s.balls.push(e); } }
  },
  start(G, i, out) { const p = G.s.pens[i]; return out.set(p.x + (G.c.x - p.x) * 0.25, p.y + 0.1, p.z + (G.c.z - p.z) * 0.25); },
  penOf(G, b) { for (let i = 0; i < 3; i++) { const p = G.s.pens[i]; if (dist2(b.pos, p) < 2.5 && b.pos.y < p.y + 2.5) return i; } return -1; },
  update(G, dt) {
    const s = G.s, n = [0, 0, 0];
    for (const b of s.balls) {
      if (b.alive === false) continue;
      if (dist2(b.pos, G.c) > G.R + 6 || b.pos.y < G.c.y - 6) { b.setPose(_a.set(G.c.x + rnd(-1, 1), G.c.y + 2, G.c.z + rnd(-1, 1))); b.body.vel.set(0, 0, 0); b.wake?.(); burst(G.ctx, 'sparkle', b.pos, { count: 10 }); continue; }
      const k = b.carriedBy ? -1 : this.penOf(G, b); if (k >= 0) n[k]++;
    }
    for (let i = 0; i < 3; i++) if (n[i] !== s.cnt[i]) { const d = n[i] - s.cnt[i]; G.setScore(i, n[i]); G.popup(s.pens[i], d > 0 ? '+' + d : String(d), COMPETITORS[i].color); sound(G.ctx, d > 0 ? 'coin' : 'bounce', { pos: s.pens[i], pitch: d > 0 ? 1 : 0.6 }); if (d > 0) burst(G.ctx, 'confetti', _a.copy(s.pens[i]).setY(s.pens[i].y + 0.6), { count: 10, color: hex(COMPETITORS[i].color) }); s.cnt[i] = n[i]; }
  },
  ai(G, r, dt) {
    const s = G.s, me = r.pslot, pen = s.pens[me];
    if (stepThink(r, dt, G) || !r.aiT || r.aiT.alive === false || this.penOf(G, r.aiT) === me) {
      let best = null, bs = -Infinity;
      for (const b of s.balls) { if (b.alive === false || b.carriedBy) continue; const k = this.penOf(G, b); if (k === me) continue; const d = dist2(b.pos, r.pos); let sc = -d - dist2(b.pos, pen) * 0.35 - (k >= 0 ? 3 : 0) + (Math.random() - 0.5) * (6 - r.skill); if (sc > bs) { bs = sc; best = b; } }
      r.aiT = best;
    }
    const b = r.aiT; if (!b) { r.goal.copy(pen); r.goalSpeed = G.rivalSpeed(r) * 0.6; return; }
    const D = _a.set(pen.x - b.pos.x, 0, pen.z - b.pos.z), dp = D.length(); D.normalize();
    const reach = 0.42 + (b.rec?.radius ?? 0.4) + 0.4, dB = dist2(b.pos, r.pos);
    const behind = (r.pos.x - b.pos.x) * D.x + (r.pos.z - b.pos.z) * D.z;
    if (behind > -0.2 && dB < 3) { const px = -D.z, pz = D.x, sd = ((r.pos.x - b.pos.x) * px + (r.pos.z - b.pos.z) * pz) >= 0 ? 1 : -1; r.goal.set(b.pos.x - D.x * 1.4 + px * sd * 1.3, r.pos.y, b.pos.z - D.z * 1.4 + pz * sd * 1.3); }
    else r.goal.set(b.pos.x - D.x * (reach - 0.2) + b.body.vel.x * 0.15, r.pos.y, b.pos.z - D.z * (reach - 0.2) + b.body.vel.z * 0.15);
    r.goalSpeed = G.rivalSpeed(r);
    const edge = dist2(b.pos, G.c) > G.R - 2;
    if (edge) r.goal.set(b.pos.x, r.pos.y, b.pos.z); // jammed on the fence: walk up and poke it out
    if (Math.hypot(r.vx, r.vz) < 0.8) r.stuckT = (r.stuckT || 0) + dt; else r.stuckT = 0;
    if (r.stuckT > 1.5 && dB > reach + 0.4) { r.stuckT = 0; r.aiT = null; r.thinkT = 0.6; G.spot(4, r.goal); return; }
    if (dB < reach && r.kickCd <= 0 && (behind < 0.3 || edge || r.stuckT > 0.6)) {
      const err = (5 - r.skill) * 0.09; _b.set(D.x + rnd(-err, err), 0, D.z + rnd(-err, err));
      const sp = clamp(dp * 1.1, 4, 9 + r.skill * 0.6); if (kickProp(G.ctx, b, _b, sp, dp > 6 ? 3 : 1.5, r)) { r.kickCd = 0.5; r.kickAnim = 0.25; r.yaw = Math.atan2(_b.x, _b.z); }
    }
  },
});

export const GAMES = GAME_LIST;
export const GAME_IDS = GAME_LIST.map((g) => g.id);
export const gameById = (id) => GAME_LIST.find((g) => g.id === id) || null;

// ------------------------------------------------------------------ the cup
export class PartyCup {
  constructor(host, ctx) {
    this.host = host; this.ctx = ctx; const P = host.part?.props || {};
    this.rounds = clamp(Math.round(+P.rounds || 5), 1, 8); this.roundTime = clamp(+P.roundTime || 45, 15, 120);
    this.difficulty = clamp(+P.difficulty || 3, 1, 5); this.R = clamp(+P.radius || 11, 7, 20);
    this.gamesP = String(P.games || 'all'); this.autoStart = !!P.autoStart; this.winLevel = P.winLevel !== false;
    this.state = 'idle'; this.st = 0; this.t = 0; this.left = 0; this.round = 0; this.list = []; this.game = null; this.s = {};
    this.cup = [0, 0, 0]; this.score = [0, 0, 0]; this.totals = [0, 0, 0]; this.rivals = []; this.vises = []; this.ents = []; this.podium = null; this.finalOrder = null;
    this.c = new THREE.Vector3(); this.computeArena();
    this.hud = partyHud(ctx); this.lastCd = -1; this.autoT = 1.5; this._ended = false;
    ctx.party = this;
    this._sys = { name: 'party', update: (dt) => this.update(dt), frameUpdate: (dt) => this.frame(dt) };
    this._unreg = ctx.registerSystem?.(this._sys, { phase: 'post', name: 'party', pausable: true }) || null;
    // podium: hold the hero still without the Director's control lock (that one keeps i-frames up, so the winner blinks)
    this._pre = { name: 'partyLock', update: () => this.lockInput() };
    this._unreg2 = ctx.registerSystem?.(this._pre, { phase: 'pre', name: 'partyLock' }) || null;
  }
  computeArena() {
    const h = this.host; const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), off = this.R + 2.5;
    this.c.set(h.pos.x + fx * off, h.pos.y, h.pos.z + fz * off);
    const g = this.ctx.world?.groundAt?.(this.c.x, this.c.z, this.c.y + 6, 20); if (g && Number.isFinite(g.y)) this.c.y = g.y;
  }
  // ---- helpers used by the games
  rand(a, b) { return rnd(a, b); }
  ent(i) { return i === 0 ? this.ctx.player : this.rivals[i - 1] || null; }
  pos(i) { return this.ent(i)?.pos || this.c; }
  height(i) { const e = this.ent(i); return i === 0 ? (e?.height ?? 1.6) : (e?.body?.height ?? 1.65); }
  active(i) { const e = this.ent(i); if (!e || e.dead || e.alive === false) return false; return this.game?.active ? this.game.active(this, i) : true; }
  gy(x, z) { const g = this.ctx.world?.groundAt?.(x, z, this.c.y + 2.5, 8); return g && Number.isFinite(g.y) ? g.y : this.c.y; }
  spot(r, out = new THREE.Vector3(), minR = 0) { const a = Math.random() * Math.PI * 2, d = Math.sqrt(rnd((minR / r) ** 2, 1)) * r; out.set(this.c.x + Math.cos(a) * d, this.c.y, this.c.z + Math.sin(a) * d); out.y = this.gy(out.x, out.z); return out; }
  clampIn(p, m = 0.5) { const dx = p.x - this.c.x, dz = p.z - this.c.z, d = Math.hypot(dx, dz), R = this.R - m; if (d > R) { p.x = this.c.x + (dx / d) * R; p.z = this.c.z + (dz / d) * R; } return p; }
  vis(kind, pos) {
    const b = BUILD[kind]; const o = b ? tpl(this.ctx.kit, kind, b) : new THREE.Group();
    if (pos) o.position.copy(pos); (this.ctx.root || this.ctx.scene)?.add(o); this.vises.push(o); return o;
  }
  unvis(o) { if (!o) return; o.parent?.remove(o); const k = this.vises.indexOf(o); if (k >= 0) this.vises.splice(k, 1); }
  spawnE(type, pos, o = {}) { if (!hasDef(this.ctx, type)) return null; let e = null; try { e = this.ctx.spawn(type, { pos: [pos.x, pos.y, pos.z], ...o }); } catch (err) { console.error('[party spawn ' + type + ']', err); } if (e) this.ents.push(e); return e; }
  despawnE(e) { if (!e) return; const k = this.ents.indexOf(e); if (k >= 0) this.ents.splice(k, 1); if (e.alive !== false) { try { this.ctx.despawn(e); } catch (err) {} } }
  touch(i, p, r = 0.8, up = 1) { if (!this.active(i)) return false; const q = this.pos(i); if (dist2(q, p) > r) return false; return p.y > q.y - up && p.y < q.y + this.height(i) + 0.4; }
  add(i, n, pos, text) {
    if (!n) return; this.score[i] = Math.max(0, this.score[i] + n);
    if (text) this.popup(pos || this.pos(i), text, n < 0 ? '#ff6b6b' : COMPETITORS[i].color, i === 0);
    this.hud.scores(this.scoreRows(), i);
    try { this.ctx.events?.emit?.('party', { type: 'score', who: i, n, score: this.score[i] }); } catch (e) {}
  }
  setScore(i, n) { if (this.score[i] === n) return; this.score[i] = Math.max(0, n); this.hud.scores(this.scoreRows(), i); }
  popup(pos, text, color, big = false) { this.hud.popup(pos, text, color, big); }
  banner(text, sub, color, sec) { this.hud.banner(text, sub, color, sec); }
  reaction(r) { return clamp(0.75 - r.skill * 0.09 - this.difficulty * 0.04, 0.12, 0.8) * rnd(0.7, 1.3); }
  rivalSpeed(r) { return 5.2 + this.difficulty * 0.35 + r.skill * 0.25; }
  bump(i, from, stun = 0.7, force = 8) {
    const e = this.ent(i); if (!e) return; const dx = e.pos.x - from.x, dz = e.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    if (i === 0) { try { e.stun?.(stun); e.addExternalVelocity?.({ x: (dx / d) * force, y: force * 0.6, z: (dz / d) * force }); } catch (err) {} }
    else { e.stunT = Math.max(e.stunT || 0, stun); e.vx = (dx / d) * force * 0.6; e.vz = (dz / d) * force * 0.6; e.body.vel.y = force * 0.5; e.body.grounded = false; sound(this.ctx, 'bonk', { pos: e.pos }); }
  }
  scoreRows() { return [0, 1, 2].map((i) => ({ name: i === 0 ? 'You' : this.rivals[i - 1]?.partyName || COMPETITORS[i].name, color: COMPETITORS[i].color, score: this.score[i], cup: this.cup[i] })); }
  // ---- rivals
  ensureRivals() {
    const ents = this.ctx.entities || [];
    const have = ents.filter((e) => e.isPartyRival && e.alive !== false);
    const r = [null, null];
    for (const e of have) { const k = e.pslot - 1; if (!r[k]) r[k] = e; else if (!r[1 - k]) { e.pslot = 2 - k; r[1 - k] = e; } }
    for (let k = 0; k < 2; k++) if (!r[k]) { this.startSpot(k + 1, _a); r[k] = this.ctx.spawn?.('party_rival', { pos: [_a.x, _a.y, _a.z], props: { slot: k + 1, skill: this.difficulty } }) || null; }
    this.rivals = r.filter(Boolean);
    while (this.rivals.length < 2) this.rivals.push(null);
    for (const e of this.rivals) if (e) { e.alwaysActive = true; e.skill = clamp(e.skill || this.difficulty, 1, 5); }
  }
  startSpot(i, out) {
    if (this.game?.start) return this.game.start(this, i, out);
    const a = Math.atan2(this.host.pos.x - this.c.x, this.host.pos.z - this.c.z) + (i - 1) * 0.6;
    out.set(this.c.x + Math.sin(a) * 4, 0, this.c.z + Math.cos(a) * 4); out.y = this.gy(out.x, out.z) + 0.05; return out;
  }
  placeAll() {
    for (let i = 0; i < 3; i++) {
      const e = this.ent(i); if (!e) continue; this.startSpot(i, _a); const yaw = Math.atan2(this.c.x - _a.x, this.c.z - _a.z);
      if (i === 0) { try { if (e.mounted) e.dismount?.(); e.teleport ? e.teleport(_a.clone(), yaw) : e.pos.copy(_a); } catch (err) { console.error(err); } }
      else { e.setPose(_a, yaw); e.body.vel.set(0, 0, 0); e.vx = 0; e.vz = 0; e.stunT = 0; e.goal.copy(_a); e.aiT = null; e.aiData = null; e.thinkT = 0; }
    }
  }
  driveRival(r, dt) {
    const st = this.state;
    if (st === 'play' && this.game?.ai) { this.game.ai(this, r, dt); this.clampIn(r.goal, this.game.margin ?? 0.6); return true; }
    if (st === 'banner') { this.startSpot(r.pslot, r.goal); r.goalSpeed = 4; r.look = this.c; return true; }
    if (st === 'podium') { r.goal.copy(r.pos); r.goalSpeed = 0; r.look = this._podLook; return true; }
    if (st === 'intro') { r.goal.copy(r.pos); r.goalSpeed = 0; r.look = this.ctx.player?.pos || this.c; return true; }
    if (st === 'result') { r.goal.copy(r.pos); r.goalSpeed = 0; r.look = this.ctx.player?.pos; return true; }
    // idle: mill about near the host
    if (dist2(r.pos, r.goal) < 0.5 || (r.thinkT -= dt) <= 0) { r.thinkT = rnd(2, 4); this.spot(this.R * 0.5, r.goal); }
    r.goalSpeed = 2.2; return true;
  }
  onRivalHit(r, hit) { if (this.state === 'play') this.game?.onRivalHit?.(this, r, hit); }
  onContact(r, player) {}
  // ---- flow
  pickGames() {
    let pool = this.gamesP === 'all' || !this.gamesP.trim() ? GAME_IDS.slice() : this.gamesP.split(/[\s,]+/).filter((id) => GAME_IDS.includes(id));
    if (!pool.length) pool = GAME_IDS.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const out = []; while (out.length < this.rounds) out.push(...pool); return out.slice(0, this.rounds);
  }
  startCup() {
    if (this.podium) { this.despawnE(this.podium); this.podium = null; }
    this.cup = [0, 0, 0]; this.totals = [0, 0, 0]; this.score = [0, 0, 0]; this.round = 0; this.list = this.pickGames(); this.finalOrder = null;
    this.computeArena(); this.ensureRivals(); this.game = null; this.placeAll();
    this.hud.prompt(null); this.hud.show(true); this.hud.scores(this.scoreRows(), -1);
    try { this.ctx.events?.emit?.('party', { type: 'start', rounds: this.rounds, games: this.list.slice() }); } catch (e) {}
    const names = this.rivals.map((r) => r?.partyName).filter(Boolean).join(' and ');
    const c = this.c, R = this.R, a = Math.atan2(this.host.pos.x - c.x, this.host.pos.z - c.z);
    const dir = this.ctx.director || director(this.ctx);
    const ok = dir?.play?.([
      { pos: [c.x + Math.sin(a) * (R + 9), c.y + 10, c.z + Math.cos(a) * (R + 9)], look: [c.x, c.y, c.z], dur: 1.2, hold: 0.5, ease: 'inOut', fov: 55 },
      { orbit: { center: [c.x, c.y + 1, c.z], radius: 7, height: 2.2, from: a - 0.9, to: a + 0.5 }, look: [c.x, c.y + 1.2, c.z], dur: 0.6, hold: 2.4, ease: 'out', fov: 50, caption: `${this.rounds} rounds. ${names || 'Two rivals'}. One shiny cup.` },
    ], { title: 'PARTY CUP!', subtitle: `${this.rounds} micro-games, ${Math.round(this.roundTime)} seconds each`, color: 0xff7ab8, freeze: false, priority: 1, onEnd: () => { if (this.state === 'intro') this.nextRound(); } });
    this.setState('intro'); if (!ok) this.nextRound();
    sound(this.ctx, 'arcade');
  }
  setState(s) { this.state = s; this.st = 0; }
  nextRound() {
    this.cleanupGame();
    if (this.round >= this.list.length) { this.toPodium(); return; }
    this.hud.results(null);
    const g = gameById(this.list[this.round++]); this.game = g; this.s = {}; this.score = [0, 0, 0]; this.t = 0; this.left = this.roundTime; this._ended = false;
    try { g.setup(this); } catch (e) { console.error('[party setup ' + g.id + ']', e); }
    this.placeAll(); this.setState('banner'); this.lastCd = -1;
    this.hud.card({ round: this.round, total: this.list.length, title: g.label, rule: g.rule, color: g.color });
    this.hud.top({ round: this.round, total: this.list.length, label: g.label, color: g.color, time: this.roundTime });
    this.hud.scores(this.scoreRows(), -1);
    sound(this.ctx, 'whoosh', { pitch: 0.8 });
    try { this.ctx.events?.emit?.('party', { type: 'round', round: this.round, game: g.id }); } catch (e) {}
  }
  endRound() { if (this.state === 'play') this._ended = true; }
  rank(scores) { // stars by place, ties share the higher place
    const order = [0, 1, 2].sort((a, b) => scores[b] - scores[a]);
    const place = [0, 0, 0]; order.forEach((i, k) => { place[i] = k > 0 && scores[i] === scores[order[k - 1]] ? place[order[k - 1]] : k; });
    return place;
  }
  finishRound() {
    try { this.game?.finish?.(this); } catch (e) { console.error(e); }
    const place = this.rank(this.score), gain = place.map((p) => ROUND_STARS[p] ?? 0);
    for (let i = 0; i < 3; i++) { this.cup[i] += gain[i]; this.totals[i] += this.score[i]; }
    const rows = this.scoreRows().map((r, i) => ({ ...r, place: place[i], gain: gain[i] }));
    const win = place.indexOf(0), tie = place.filter((p) => p === 0).length > 1;
    this.hud.results({ title: tie ? "It's a tie!" : win === 0 ? 'You win the round!' : `${rows[win].name} wins the round`, color: this.game?.color, rows, last: this.round >= this.list.length });
    sound(this.ctx, place[0] === 0 ? 'cheer' : 'whistle', { pitch: place[0] === 0 ? 1 : 0.9 });
    for (let k = 0; k < 2; k++) { const r = this.rivals[k]; if (r && place[k + 1] === 0) r.celebT = 2.5; }
    this.setState('result');
    try { this.ctx.events?.emit?.('party', { type: 'roundEnd', round: this.round, game: this.game?.id, scores: this.score.slice(), place, cup: this.cup.slice() }); } catch (e) {}
  }
  cleanupGame() {
    if (this.game) { try { this.game.cleanup?.(this); } catch (e) { console.error(e); } }
    for (const o of this.vises.slice()) this.unvis(o);
    for (const e of this.ents.slice()) this.despawnE(e);
    this.vises = []; this.ents = []; this.s = {};
    for (const r of this.rivals) if (r) { r.aiT = null; r.aiData = null; }
  }
  toPodium() {
    this.game = null; this.hud.top(null); this.hud.results(null);
    const order = [0, 1, 2].sort((a, b) => this.cup[b] - this.cup[a] || this.totals[b] - this.totals[a]);
    this.finalOrder = order;
    const c = this.c, yaw = Math.atan2(this.host.pos.x - c.x, this.host.pos.z - c.z);
    this.podium = this.spawnE('champ_podium', c, { yawRad: yaw }); if (this.podium) { const k = this.ents.indexOf(this.podium); if (k >= 0) this.ents.splice(k, 1); }
    const steps = this.podium ? [[0, 1.5], [-1.45, 1.0], [1.45, 0.65]] : [[0, 0], [-1.6, 0], [1.6, 0]];
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    this._podLook = new THREE.Vector3(c.x + Math.sin(yaw) * 10, c.y, c.z + Math.cos(yaw) * 10);
    order.forEach((i, k) => {
      const [lx, ly] = steps[k], p = new THREE.Vector3(c.x + lx * cs, c.y + ly + 0.05, c.z - lx * sn), e = this.ent(i); if (!e) return;
      if (i === 0) { try { e.teleport ? e.teleport(p, yaw) : e.pos.copy(p); } catch (err) {} } else { e.setPose(p, yaw); e.body.vel.set(0, 0, 0); e.vx = 0; e.vz = 0; e.goal.copy(p); e.stunT = 0; e.celebT = k === 0 ? 9 : 0; }
    });
    const names = order.map((i) => (i === 0 ? 'You' : this.rivals[i - 1]?.partyName || COMPETITORS[i].name));
    const youWin = order[0] === 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const dir = this.ctx.director || director(this.ctx);
    const ok = dir?.play?.([
      { pos: [c.x + fx * 12, c.y + 6, c.z + fz * 12], look: [c.x, c.y + 1.5, c.z], dur: 0.01, hold: 0.4, ease: 'cut', fov: 50 },
      { pos: [c.x + fx * 6.5, c.y + 2.6, c.z + fz * 6.5], look: [c.x, c.y + 2, c.z], dur: 1.6, hold: 1.2, ease: 'inOut', fov: 45, caption: `1st ${names[0]} (${this.cup[order[0]]})   2nd ${names[1]} (${this.cup[order[1]]})   3rd ${names[2]} (${this.cup[order[2]]})` },
      { orbit: { center: [c.x, c.y + 1.8, c.z], radius: 5.5, height: 1.2, from: yaw - 0.7, to: yaw + 0.7 }, look: [c.x, c.y + 2.2, c.z], dur: 0.6, hold: 2.6, ease: 'out', fov: 45, caption: youWin ? 'The Party Cup is yours!' : 'So close! Talk to the host for a rematch.' },
    ], { title: youWin ? 'YOU WIN THE PARTY CUP!' : `${names[0].toUpperCase()} WINS!`, subtitle: `${this.cup[order[0]]} stars`, color: 0xffd23f, freeze: false, lockControls: false, priority: 2, onEnd: () => this.finishCup() });
    this.setState('podium'); sound(this.ctx, youWin ? 'win' : 'cheer');
    this.hud.show(false);
    if (!ok) this.finishCup();
    try { this.ctx.events?.emit?.('party', { type: 'cup', order: order.slice(), cup: this.cup.slice(), won: youWin }); } catch (e) {}
  }
  finishCup() {
    if (this.state !== 'podium') return;
    this.setState('idle'); this.autoT = Infinity;
    const won = this.finalOrder?.[0] === 0;
    if (won) { try { this.ctx.objectives?.report?.('party', { tag: 'cup', n: 1 }); } catch (e) {} if (this.winLevel) { try { this.ctx.game?.win?.(); } catch (e) {} } }
    else toast(this.ctx, 'Rematch? Walk up to the Party Host and press Action');
  }
  // ---- per substep
  update(dt) {
    const ctx = this.ctx, P = ctx.player; this.st += dt;
    if (this.host.alive === false) return;
    switch (this.state) {
      case 'idle': {
        const d = P && !P.dead ? P.pos.distanceTo(this.host.pos) : 99, near = d < 4.2;
        this.hud.prompt(near ? (this.finalOrder ? `Press ${actionGlyph('action')} for a Party Cup rematch` : `Press ${actionGlyph('action')} to start the Party Cup!`) : d < 14 && !this.autoStart ? 'Walk up to the Party Host to play the Party Cup' : null);
        this._near = near; // E is read in the 'pre' phase (lockInput), before the hero, so the press does not also dive
        if (this.autoStart && !this.finalOrder && (this.autoT -= dt) <= 0) this.startCup();
        break;
      }
      case 'intro': if (this.st > 12) this.nextRound(); break;
      case 'banner': {
        const left = 3.6 - this.st, n = Math.ceil(left);
        if (left < 3 && n !== this.lastCd && n > 0) { this.lastCd = n; this.hud.countdown(n); sound(ctx, 'blip', { pitch: 0.9 }); }
        if (left <= 0) { this.hud.card(null); this.hud.countdown('GO!'); sound(ctx, 'whistle', { pitch: 1.2 }); this.setState('play'); this.lastCd = -1; }
        break;
      }
      case 'play': {
        this.t += dt; this.left = Math.max(0, this.roundTime - this.t);
        try { this.game.update(this, dt); } catch (e) { if (!this._gerr) { this._gerr = true; console.error('[party ' + this.game?.id + ']', e); } }
        const n = Math.ceil(this.left); if (n <= 5 && n !== this.lastCd && n > 0) { this.lastCd = n; sound(ctx, 'blip', { pitch: 1.3, volume: 0.6 }); if (n <= 3) this.hud.countdown(n); }
        this.hud.time(this.left);
        if (this.left <= 0 || this._ended) { this.hud.countdown(null); this.hud.banner(this.left <= 0 ? 'TIME!' : 'FINISH!', '', this.game?.color, 1.2); this.finishRound(); }
        break;
      }
      case 'result': if (this.st > 4) { this.hud.results(null); this.nextRound(); } break;
      case 'podium': if (Math.random() < dt * 4) burst(ctx, 'confetti', _a.set(this.c.x + rnd(-3, 3), this.c.y + 5, this.c.z + rnd(-3, 3)), { count: 16 }); if (this.st > 15) this.finishCup(); break;
    }
  }
  lockInput() {
    if (this.state === 'idle') { if (this._near && !this.ctx.paused && this.host.alive !== false && !this.ctx.player?.dead && consumePress(this.ctx.input)) this.startCup(); return; }
    if (this.state !== 'podium') return;
    const inp = this.ctx.input, d = this.ctx.director; if (!inp) return;
    if (this.st > 0.8 && d?.active && (inp.jump?.pressed || inp.action?.pressed)) { d.stop(true); }
    if (inp.move) { inp.move.x = 0; inp.move.z = 0; } if (inp.moveTap) { inp.moveTap.x = 0; inp.moveTap.z = 0; }
    for (const k of ['jump', 'crouch', 'action', 'run', 'spin', 'attack', 'aim', 'cast', 'swap', 'drop']) { const b = inp[k]; if (b && typeof b === 'object') { b.pressed = false; b.held = false; } }
  }
  frame(dt) { this.hud.frame(this.ctx.camera?.camera || this.ctx.worldRef?.deps?.camera, dt); }
  dispose() {
    try { this._unreg?.(); this._unreg2?.(); } catch (e) {}
    try { this.hud.dispose(); } catch (e) {}
    for (const o of this.vises) o.parent?.remove(o);
    this.vises = []; this.ents = []; this.rivals = [];
    if (this.ctx.party === this) this.ctx.party = null;
  }
}
