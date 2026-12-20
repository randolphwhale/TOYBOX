// W3-fun (W3-10 Crumble blocks). Breakable block family for every franchise.
// breakableDef(franchise, size) -> part def `fun_crumble_<franchise>_<chunk|block|wall>` (category land, franchise-stamped).
// Breakable entity: hp, breakBy preset (any | heavy | sharp | fire | explosive | pound), crack stages, pooled debris
// (particles 'debris' + 'dust', non-colliding), drops (coin/coins/gem/heart/random or any part id), optional respawn,
// optional signal on break, and STRUCTURAL collapse: when a block breaks, structural blocks resting on it with no other
// support (another block or solid ground) fall (moving collider, carries riders, crushes actors / hurts the player),
// land, and take a knock (cascades). Material gimmicks: gulch powder kegs explode (chain reactions!), gloom crypt blocks
// release a wisp, champ foam is soft (no fall damage).
// Projectiles reach breakables through projectileKit's static-hit hook (onProjectileHit: the shot's ray hits the block's
// collider). Melee arcs, explosions, pounds and head bonks reach onHit directly.
import * as THREE from 'three';
import {sceneHeight} from '../play/actorFrame.js';
import { Entity } from '../play/Entity.js';
import { box } from '../collision/shapes.js';
import { liveSet, hurtPlayer, spawnPart, num, bool, str } from '../parts/mech_util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export const BREAK_MATS = {
  meadow: { label: 'Crumble Crate', style: 'crate', color: 0xd99a55, dark: 0x8a5a2e, debris: 0xc98a4b, by: 'any', sfx: 'break', pitch: 1.1 },
  star: { label: 'Hull Glass', style: 'glass', color: 0x9fe8ff, dark: 0xe6ebf3, debris: 0x9fe8ff, by: 'sharp', sfx: 'crack', pitch: 1.5 },
  realm: { label: 'Rubble Stone', style: 'stone', color: 0xbfb49a, dark: 0x6b5a48, debris: 0xa89a80, by: 'heavy', sfx: 'crumble', pitch: 0.9 },
  tide: { label: 'Sandcastle Block', style: 'sand', color: 0xf2d98d, dark: 0xd9b96a, debris: 0xf2d98d, by: 'any', sfx: 'crumble', pitch: 1.3 },
  gulch: { label: 'Powder Keg Crate', style: 'powder', color: 0xb5482a, dark: 0x5a2a18, debris: 0xb5482a, by: 'any', sfx: 'break', pitch: 0.9, explode: 2.8 },
  gloom: { label: 'Crypt Block', style: 'crypt', color: 0x5d4a80, dark: 0x241638, debris: 0x6a5a8a, by: 'heavy', sfx: 'crumble', pitch: 0.75, wisp: true },
  fern: { label: 'Amber Block', style: 'amber', color: 0xffb02e, dark: 0xd9692b, debris: 0xffc04e, by: 'sharp', sfx: 'crack', pitch: 1.2 },
  volt: { label: 'Neon Glass', style: 'neon', color: 0x2a2a46, dark: 0xff2fa8, debris: 0x2ff3ff, by: 'sharp', sfx: 'crack', pitch: 1.7 },
  champ: { label: 'Foam Block', style: 'foam', color: 0x4d8dff, dark: 0xffc61a, debris: 0x7aaaff, by: 'any', sfx: 'pop', pitch: 0.8, soft: true },
};
export const BREAK_SIZES = { chunk: { size: [1, 1, 1], hp: 1, label: 'Chunk' }, block: { size: [2, 2, 2], hp: 3, label: 'Block' }, wall: { size: [4, 2, 1], hp: 4, label: 'Wall' } };
const HEAVY = ['pound', 'crush', 'explosion', 'shell', 'star', 'blunt', 'ball'];
export const BREAK_BY = {
  any: null,
  heavy: new Set(HEAVY),
  sharp: new Set([...HEAVY, 'slash', 'pierce', 'shot', 'magic', 'ice', 'shock', 'fire']),
  fire: new Set(['fire', 'explosion', 'crush', 'star']),
  explosive: new Set(['explosion', 'crush', 'star']),
  pound: new Set(['pound', 'crush', 'explosion', 'star']),
};
const DROPS = ['none', 'coin', 'coins', 'gem', 'heart', 'random'];

// ------------------------------------------------------------------ meshes
function crackSet(kit, w, h, d, n, seed, m) {
  const g = kit.group();
  for (let i = 0; i < n; i++) {
    const r = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453, f = r - Math.floor(r);
    const len = Math.min(w, h) * (0.35 + f * 0.3), face = i % 3;
    const c = kit.box(len, 0.05, 0.03, m); c.castShadow = false;
    const y = h * (0.25 + ((f * 7) % 1) * 0.5), x = (((f * 13) % 1) - 0.5) * w * 0.5;
    // 12 mm out: crack front sits 2.7 cm proud, clear of the 2 cm decals (labels, glow strips) and 1 cm trim bands
    if (face === 0) c.position.set(x, y, d / 2 + 0.012); else if (face === 1) c.position.set(x, y, -d / 2 - 0.012);
    else { c.position.set(w / 2 + 0.012, y, x * (d / w)); c.rotation.y = Math.PI / 2; }
    c.rotation.z = (f - 0.5) * 2.2;
    g.add(c);
  }
  return g;
}
export function breakableMesh(kit, fr, w, h, d) {
  const M = BREAK_MATS[fr] || BREAK_MATS.meadow;
  const root = kit.group(), body = kit.group(); body.name = 'body'; root.add(body);
  const B = (bw, bh, bd, m, x = 0, y = 0, z = 0) => { const b = kit.box(bw, bh, bd, m); b.position.set(x, y, z); body.add(b); return b; };
  const R = (bw, bh, bd, r, m, x = 0, y = 0, z = 0) => { const b = kit.roundedBox(bw, bh, bd, r, m); b.position.set(x, y, z); body.add(b); return b; };
  const t = Math.min(w, h, d);
  switch (M.style) {
    case 'crate': {
      body.add(kit.mesh(kit.geo.rounded(w, h, d, 0.04), kit.texMat('planks', M.color)));
      const fm = kit.mat(M.dark), e = t * 0.12;
      for (const sz of [-1, 1]) { B(w - 0.01, e, e, fm, 0, 0, sz * (d / 2 - e / 2) + sz * 0.01); B(w - 0.01, e, e, fm, 0, h - e + 0.012, sz * (d / 2 - e / 2) + sz * 0.01); const dg = B(Math.hypot(w, h) * 0.86, e, e * 0.6, fm, 0, h / 2 - e / 2, sz * (d / 2 + 0.01)); dg.rotation.z = Math.atan2(h, w) * sz; }
      // posts sit a hair proud of the faces, edge bars and top so no two surfaces are coplanar (z-fighting)
      for (const sx of [-1, 1]) B(e + 0.03, h + 0.03, d + 0.06, fm, sx * (w / 2 - e / 2 + 0.015), -0.005, 0);
      break;
    }
    case 'glass': {
      R(w, h, d, 0.05, kit.mat(M.color, { transparent: true, opacity: 0.5 }));
      const fm = kit.mat(M.dark), e = t * 0.1;
      for (const sy of [0, h - e]) for (const sz of [-1, 1]) B(w + 0.02, e, e, fm, 0, sy, sz * (d / 2 - e / 2));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(e, h, e, fm, sx * (w / 2 - e / 2), 0, sz * (d / 2 - e / 2));
      const s = kit.box(w * 0.7, e * 0.35, 0.02, kit.mat(0x39e6ff, { emissive: 0x39e6ff })); s.position.set(0, h * 0.5, d / 2 + 0.01); s.castShadow = false; body.add(s);
      break;
    }
    case 'stone': body.add(kit.mesh(kit.geo.rounded(w, h, d, 0.08), kit.texMat('stone', M.color))); { const m = kit.mat(M.dark); B(w * 1.01, 0.05, d * 1.01, m, 0, h * 0.5 - 0.025); } break;
    case 'sand': {
      body.add(kit.mesh(kit.geo.rounded(w, h * 0.85, d, 0.06), kit.texMat('dots', M.color)));
      const m = kit.mat(M.color), n = Math.max(2, Math.round(w / 0.5));
      for (let i = 0; i < n; i++) if (i % 2 === 0) B(w / n, h * 0.15, d, m, -w / 2 + (i + 0.5) * (w / n), h * 0.85);
      const sh = kit.sphere(t * 0.09, 0xff9a8a); sh.scale.set(1, 0.5, 1); sh.position.set(w * 0.2, h * 0.4, d / 2); sh.rotation.x = Math.PI / 2; body.add(sh);
      break;
    }
    case 'powder': {
      body.add(kit.mesh(kit.geo.rounded(w, h, d, 0.04), kit.texMat('planks', M.color)));
      const bm = kit.mat(0xd9a53a); for (const y of [0.15, 0.8]) B(w + 0.03, h * 0.08, d + 0.03, bm, 0, h * y);
      const lab = kit.box(w * 0.5, h * 0.3, 0.02, kit.mat(0xf5ead8)); lab.position.set(0, h * 0.35, d / 2 + 0.01); body.add(lab);
      const x = kit.box(w * 0.22, h * 0.06, 0.02, kit.mat(0x2a1a10)); x.position.set(0, h * 0.47, d / 2 + 0.025); x.rotation.z = 0.7; body.add(x);
      const x2 = x.clone(); x2.rotation.z = -0.7; body.add(x2);
      break;
    }
    case 'crypt': {
      body.add(kit.mesh(kit.geo.rounded(w, h, d, 0.06), kit.texMat('brick', M.color)));
      const gm = kit.mat(0x8cff6a, { emissive: 0x8cff6a }); const s = kit.box(0.06, h * 0.6, 0.02, gm); s.position.set(-w * 0.15, h * 0.2, d / 2 + 0.01); s.rotation.z = 0.3; s.castShadow = false; body.add(s);
      const sk = kit.sphere(t * 0.12, 0xe8e0d0); sk.scale.set(1, 1, 0.4); sk.position.set(w * 0.22, h * 0.55, d / 2 - t * 0.02); body.add(sk);
      break;
    }
    case 'amber': {
      R(w, h, d, 0.12, kit.mat(M.color, { transparent: true, opacity: 0.78, emissive: 0x7a3000, emissiveIntensity: 0.4 }));
      const bug = kit.blob(t * 0.14, 0x4a2a10, undefined, 1, 0.7, 1.4); bug.position.set(0, h * 0.42, 0); body.add(bug);
      for (const sx of [-1, 1]) { const wg = kit.box(t * 0.18, 0.02, t * 0.1, kit.mat(0xffffff, { transparent: true, opacity: 0.6 })); wg.position.set(sx * t * 0.14, h * 0.5, 0); wg.rotation.z = sx * 0.4; body.add(wg); }
      break;
    }
    case 'neon': {
      R(w, h, d, 0.06, kit.mat(M.color, { transparent: true, opacity: 0.85 }));
      const gm = kit.mat(0xff2fa8, { emissive: 0xff2fa8 }), cm = kit.mat(0x2ff3ff, { emissive: 0x2ff3ff }), e = 0.06;
      for (const sy of [0, h - e]) for (const sz of [-1, 1]) { const b = B(w + 0.02, e, e, sy ? gm : cm, 0, sy, sz * (d / 2)); b.castShadow = false; }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const b = B(e + 0.012, h, e + 0.012, gm, sx * (w / 2), 0, sz * (d / 2)); b.castShadow = false; } // posts 6 mm proud of the edge bars
      break;
    }
    case 'foam': default: {
      R(w, h, d, Math.min(0.25, t * 0.25), kit.mat(M.color));
      const sm = kit.mat(M.dark); R(w * 1.01, h * 0.18, d * 1.01, 0.06, sm, 0, h * 0.41);
      const dm = kit.mat(0xffffff); for (const sx of [-1, 1]) { const s = kit.sphere(t * 0.06, dm); s.position.set(sx * w * 0.25, h * 0.7, d / 2 - t * 0.03); body.add(s); }
    }
  }
  const cm = kit.mat(M.style === 'neon' || M.style === 'glass' ? 0xffffff : M.style === 'foam' ? 0x23408a : 0x1a1210); // foam dents read navy, not near-black
  const c1 = crackSet(kit, w, h, d, 3, w * 3 + h, cm); c1.name = 'crack1'; c1.visible = false; body.add(c1);
  const c2 = crackSet(kit, w, h, d, 4, w * 7 + d, cm); c2.name = 'crack2'; c2.visible = false; body.add(c2);
  return root;
}

// ------------------------------------------------------------------ entity
const scans = new WeakMap();
const bset = (ctx) => liveSet(ctx, 'fun_breakables');
export class Breakable extends Entity {
  constructor(part, ctx, fr, sizeKey) {
    super(part, ctx);
    const M = (this.M = BREAK_MATS[fr] || BREAK_MATS.meadow); const S = BREAK_SIZES[sizeKey] || BREAK_SIZES.block;
    this.dims = S.size; this.breakable = true; this.isBreakable = true;
    this.maxHp = Math.max(1, num(part, 'hp', S.hp)); this.hp = this.maxHp;
    const by = str(part, 'breakBy', 'default'); this.by = by === 'default' ? BREAK_BY[M.by] : BREAK_BY[by] ?? null;
    this.drop = str(part, 'drops', 'none'); this.dropType = str(part, 'dropType', '');
    this.structural = bool(part, 'structural', true); this.respawnT = Math.max(0, num(part, 'respawn', 0)); this.channel = str(part, 'channel', '').trim();
    this.bodyN = this.object3D.getObjectByName('body') || this.object3D; this.c1 = this.object3D.getObjectByName('crack1'); this.c2 = this.object3D.getObjectByName('crack2');
    this.broken = false; this.falling = false; this.vy = 0; this.shakeT = 0; this.home = this.pos.clone(); this.unsettledT = 0; this._chk = 0; this.fallFrom = 0; this.downT = 0;
    this._ign = new Set([this]);
    bset(ctx).add(this);
  }
  dispose() { bset(this.ctx).delete(this); }
  // world-space half extents (yaw + scale aware), centre
  hx() { const [w, , d] = this.dims, c = Math.abs(Math.cos(this.yaw)), s = Math.abs(Math.sin(this.yaw)); return (w * this.scale.x * c + d * this.scale.z * s) / 2; }
  hz() { const [w, , d] = this.dims, c = Math.abs(Math.cos(this.yaw)), s = Math.abs(Math.sin(this.yaw)); return (w * this.scale.x * s + d * this.scale.z * c) / 2; }
  top() { return this.pos.y + this.dims[1] * this.scale.y; }
  center(out = _a) { return out.set(this.pos.x, this.pos.y + this.dims[1] * this.scale.y / 2, this.pos.z); }
  solid() { return !this.broken && this.alive !== false; }
  overlapsXZ(o, m = 0.05) { return Math.abs(this.pos.x - o.pos.x) < this.hx() + o.hx() - m && Math.abs(this.pos.z - o.pos.z) < this.hz() + o.hz() - m; }

  accepts(kind) { return !this.by || this.by.has(kind); }
  // projectileKit hook: accepted shots damage the block and end there (piercing shots fly on once it breaks); others bounce off
  onProjectileHit(pr, info, ctx = this.ctx) {
    if (this.broken) return 'pass';
    const hit = info?.hit || { kind: 'shot', damage: 1, from: pr.owner };
    if (!(this.accepts(hit.kind) || (hit.element && this.accepts(hit.element)))) return false;
    this.onHit(hit, ctx);
    if (pr.rec?.pierce) return this.broken ? 'pass' : false;
    return true;
  }
  onHit(hit, ctx = this.ctx) {
    if (this.broken || !hit) return false;
    const k = hit.kind || 'blunt';
    if (k === 'head' && !(hit.big) && !this.accepts('head')) { this.bump(0.6); return false; }
    if (!this.accepts(k) && !(hit.element && this.accepts(hit.element))) { this.bump(0.4); try { ctx.audio?.play('clang', { pos: this.center(_b).clone(), pitch: 1.4, volume: 0.4 }); } catch (e) {} return false; }
    let dmg = +hit.damage; if (!Number.isFinite(dmg)) dmg = 1;
    if (k === 'pound') dmg = Math.max(dmg, 2); else if (k === 'explosion') dmg = Math.max(dmg, 3); else if (k === 'crush' || k === 'star') dmg = 99; else if (k === 'head') dmg = hit.big ? 99 : 1;
    this.damage(Math.max(0.5, dmg), hit);
    return true;
  }
  damage(n, hit) {
    if (this.broken) return;
    this.hp -= n;
    if (this.hp <= 0) { this.breakApart(hit); return; }
    const f = this.hp / this.maxHp;
    if (this.c1) this.c1.visible = f <= 0.67; if (this.c2) this.c2.visible = f <= 0.34;
    this.bump(1);
    const c = this.center(_b).clone();
    try { this.ctx.particles?.burst('debris', c, { count: 3, color: this.M.debris, size: 0.6, speed: 0.6 }); this.ctx.audio?.play('crack', { pos: c, pitch: this.M.pitch }); } catch (e) {}
  }
  bump(a) { this.shakeT = Math.max(this.shakeT, 0.25 * a); }
  breakApart(hit) {
    if (this.broken) return; this.broken = true; this.falling = false;
    const ctx = this.ctx, c = this.center(new THREE.Vector3()), big = Math.max(this.dims[0] * this.scale.x, this.dims[1] * this.scale.y, this.dims[2] * this.scale.z);
    const sz = Math.min(2, 0.6 + big * 0.35);
    try {
      ctx.particles?.burst('debris', c, { count: Math.round(6 + big * 4), color: this.M.debris, size: sz, speed: 0.8 + big * 0.15 });
      ctx.particles?.burst('dust', c, { count: Math.round(4 + big * 2), size: sz });
      if (this.M.style === 'glass' || this.M.style === 'neon' || this.M.style === 'amber') ctx.particles?.burst('sparkle', c, { count: 10, color: this.M.debris, size: sz });
      if (this.M.style === 'foam') ctx.particles?.burst('confetti', c, { count: 12, size: 0.8 });
      ctx.audio?.play(this.M.sfx, { pos: c, pitch: this.M.pitch * (1.15 - Math.min(0.4, big * 0.1)) });
      ctx.camera?.shake?.(Math.min(0.3, 0.08 + big * 0.05), 140);
    } catch (e) {}
    this.setCollidersEnabled(false); this.object3D.visible = false;
    if (this.M.wisp) { try { ctx.particles?.burst('magic', c.clone().setY(c.y + 0.5), { count: 10, color: 0x8cff6a, speed: 1.2 }); ctx.audio?.play('whoosh', { pos: c, pitch: 1.6, volume: 0.5 }); } catch (e) {} }
    if (this.M.explode) {
      const byPlayer = hit?.from === ctx.player || hit?.owner === ctx.player || hit?.from?.isPlayer;
      const owner = byPlayer ? ctx.player : this;
      this.boom = { t: 0.09, c, r: this.M.explode * Math.min(1.6, 0.8 + big * 0.2), owner };
    }
    this._drops(c);
    if (this.channel) { try { ctx.signals?.set(this.channel, true); } catch (e) {} }
    try { ctx.objectives?.report?.('break', { tag: this.part?.props?.tag || this.part?.type, n: 1 }); } catch (e) {}
    this.collapseAbove();
    this.downT = this.respawnT;
  }
  _drops(c) {
    const ctx = this.ctx; let d = this.drop;
    try { if (ctx.satchel && !ctx.satchel.disposed) ctx.satchel.onBreak(this, c); } catch (e) { console.error('[satchel drops]', e); } // W7-05: material drops
    if (this.dropType) { spawnPart(ctx, this.dropType, c, 0, { pop: true }); return; }
    if (d === 'random') { const r = Math.random(); d = r < 0.45 ? 'coin' : r < 0.6 ? 'coins' : r < 0.7 ? 'gem' : r < 0.78 ? 'heart' : 'none'; }
    if (d === 'none' || !DROPS.includes(d)) return;
    if (d === 'coins') { for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.random(); spawnPart(ctx, 'coin', c, 0, {}, { x: Math.cos(a) * 2.5, y: 7, z: Math.sin(a) * 2.5 }); } return; }
    spawnPart(ctx, d, c, 0, { pop: true });
  }
  // structural: blocks resting on me lose (maybe all) their support
  collapseAbove() {
    const t = this.top();
    for (const o of bset(this.ctx)) {
      if (o === this || !o.solid() || o.falling || !o.structural) continue;
      if (Math.abs(o.pos.y - t) > 0.2 || !this.overlapsXZ(o)) continue;
      o.unsettledT = 0.05;
    }
  }
  supported() {
    const b = this.pos.y;
    for (const o of bset(this.ctx)) {
      if (o === this || !o.solid() || o.falling) continue;
      if (Math.abs(o.top() - b) < 0.2 && this.overlapsXZ(o)) return true;
    }
    const w = this.ctx.world; if (!w?.groundAt) return true;
    const ign = this._ign; ign.clear(); ign.add(this); for (const o of bset(this.ctx)) if (!o.solid() || o.falling) ign.add(o);
    const hx = this.hx() * 0.7, hz = this.hz() * 0.7;
    for (const [dx, dz] of [[0, 0], [hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz]]) {
      const g = w.groundAt(this.pos.x + dx, this.pos.z + dz, b + 0.05, 0.3, { ignore: ign });
      if (g && g.collider?.enabled !== false && !g.collider?.owner?.isBreakable) return true;
    }
    return false;
  }
  startFall() {
    if (this.falling || this.broken) return;
    this.falling = true; this.vy = 0; this.fallFrom = this.pos.y; this.bump(0.8);
    try { this.ctx.audio?.play('crumble', { pos: this.center(_b).clone(), pitch: 1.3, volume: 0.5 }); } catch (e) {}
    this.collapseAbove();
    for (const o of bset(this.ctx)) if (o !== this && o.solid() && !o.falling && o.structural && o.pos.y > this.pos.y + 0.1 && this.overlapsXZ(o)) o.unsettledT = Math.max(o.unsettledT, 0.05);
  }
  _fallStep(dt, ctx) {
    this.vy = Math.max(-30, this.vy - 30 * (ctx.gravityScale || 1) * dt);
    const dy = this.vy * dt;
    // landing probe
    const ign = this._ign; ign.clear(); ign.add(this); for (const o of bset(ctx)) if (!o.solid()) ign.add(o);
    let land = -Infinity; const hx = this.hx() * 0.8, hz = this.hz() * 0.8;
    for (const [ox, oz] of [[0, 0], [hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz]]) {
      const g = ctx.world?.groundAt?.(this.pos.x + ox, this.pos.z + oz, this.pos.y + 0.02, -dy + 0.1, { ignore: ign });
      if (g && g.y > land) land = g.y;
    }
    // crush things below
    const c = this.center(_b);
    for (const e of ctx.world?.entitiesInRadius?.(c, Math.max(this.hx(), this.hz()) + 0.6, (e) => e.isActor && !e.isProp && !e.dead && e !== this) || []) {
      if (Math.abs(e.pos.x - this.pos.x) < this.hx() && Math.abs(e.pos.z - this.pos.z) < this.hz() && e.pos.y < this.pos.y && e.pos.y + (e.body?.height ?? 1) > this.pos.y + dy - 0.05) { try { e.onHit?.({ kind: 'crush', damage: 3, from: this, dir: new THREE.Vector3(0, -1, 0), pos: c.clone() }, ctx); } catch (err) {} }
    }
    const p = ctx.player;
    if (p && !p.dead && Math.abs(p.pos.x - this.pos.x) < this.hx() + 0.2 && Math.abs(p.pos.z - this.pos.z) < this.hz() + 0.2 && p.pos.y < this.pos.y && p.pos.y + (p.height ?? 1.6) > this.pos.y + dy - 0.05 && this.vy < -4) hurtPlayer(ctx, this.center(_b).clone().setY(this.pos.y + 1), { n: 1, knockback: true });
    if (land > -Infinity && this.pos.y + dy <= land) {
      const drop = this.fallFrom - land; this.falling = false; this.vy = 0; _a.copy(this.pos).setY(land); this.setPose(_a);
      try { ctx.particles?.burst('dust', this.pos.clone(), { count: 8, size: 1 + this.dims[0] * 0.3 }); ctx.audio?.play('land', { pos: this.pos.clone(), pitch: 0.6, volume: 0.8 }); ctx.camera?.shake?.(0.12, 120); } catch (e) {}
      this.unsettledT = 0.3;
      if (drop > 1.2 && !this.M.soft) this.damage(drop > 4 ? 99 : 1, { kind: 'crush', from: this });
      return;
    }
    _a.copy(this.pos); _a.y += dy; this.setPose(_a);
    if (sceneHeight(ctx,this.pos) < (ctx.worldRef?.killY ?? -60) - 5) { this.broken = true; this.setCollidersEnabled(false); this.object3D.visible = false; this.falling = false; }
  }
  update(dt, ctx) {
    if (this.broken) {
      if (this.boom && (this.boom.t -= dt) <= 0) { const b = this.boom; this.boom = null; try { ctx.combat?.explode?.(b.c, b.r, { kind: 'explosion', damage: 2, owner: b.owner, from: b.owner }); } catch (e) { console.error(e); } }
      if (this.respawnT > 0 && (this.downT -= dt) <= 0) this._respawn(ctx);
      return;
    }
    if (this.shakeT > 0) { this.shakeT = Math.max(0, this.shakeT - dt); const k = this.shakeT * 0.25; this.bodyN.position.set(Math.sin(this.shakeT * 90) * k, 0, Math.cos(this.shakeT * 77) * k); }
    else if (this.bodyN.position.x !== 0) this.bodyN.position.set(0, 0, 0);
    if (this.falling) { this._fallStep(dt, ctx); return; }
    if (this.unsettledT > 0 && this.structural) {
      this.unsettledT -= dt; this._chk -= dt;
      if (this._chk <= 0) { this._chk = 0.05; if (!this.supported()) this.startFall(); }
    }
  }
  _respawn(ctx) {
    const p = ctx.player;
    if (p && Math.abs(p.pos.x - this.home.x) < this.hx() + 0.6 && Math.abs(p.pos.z - this.home.z) < this.hz() + 0.6 && p.pos.y < this.home.y + this.dims[1] * this.scale.y + 0.2 && p.pos.y + 1.6 > this.home.y) { this.downT = 0.5; return; }
    this.broken = false; this.hp = this.maxHp; this.setPose(this.home); this.setCollidersEnabled(true); this.object3D.visible = true;
    if (this.c1) this.c1.visible = false; if (this.c2) this.c2.visible = false;
    this.bodyN.scale.setScalar(1);
    try { ctx.particles?.burst('sparkle', this.center(_b).clone(), { count: 8, color: this.M.debris }); } catch (e) {}
  }
}

// Legacy shared projectile scan for other fun parts (note blocks, piñata box... in franchises/_base/fun.js): they join with
// registerTarget(ctx, e) (e needs pos, hx(), hz(), top(), solid(), accepts(kind), onHit(hit, ctx)) and call tickHitScan(ctx, dt)
// from their update. New parts should define onProjectileHit (systems/projectileKit.js) instead.
export const registerTarget = (ctx, e) => liveSet(ctx, 'fun_targets').add(e);
export const unregisterTarget = (ctx, e) => liveSet(ctx, 'fun_targets').delete(e);
export const tickHitScan = (ctx, dt) => scanProjectiles(ctx, dt);
function scanProjectiles(ctx, dt) {
  let st = scans.get(ctx); if (!st) { st = { t: -1 }; scans.set(ctx, st); }
  if (st.t === ctx.time) return; st.t = ctx.time;
  const ents = ctx.projectiles || ctx.entities; if (!ents) return;
  const s2 = liveSet(ctx, 'fun_targets'); if (!s2.size) return;
  for (let i = 0; i < ents.length; i++) {
    const pr = ents[i];
    if (!pr.isProjectile || pr.alive === false || pr._done || !pr.body) continue;
    const r = pr.rec?.radius ?? 0.2, v = pr.body.vel, py = pr.pos.y + r;
    const fx = pr.pos.x + v.x * dt * 2.5, fy = py + v.y * dt * 2.5, fz = pr.pos.z + v.z * dt * 2.5;
    for (const b of s2) {
      if (!b.solid()) continue;
      const hx = b.hx() + r, hz = b.hz() + r, y0 = b.pos.y - r, y1 = b.top() + r;
      const inNow = Math.abs(pr.pos.x - b.pos.x) < hx && Math.abs(pr.pos.z - b.pos.z) < hz && py > y0 && py < y1;
      const inNext = Math.abs(fx - b.pos.x) < hx && Math.abs(fz - b.pos.z) < hz && fy > y0 && fy < y1;
      if (!inNow && !inNext) continue;
      const hit = pr.makeHit ? pr.makeHit(b) : { kind: 'shot', damage: 1, from: pr.owner };
      if (b.accepts(hit.kind) || (hit.element && b.accepts(hit.element))) {
        b.onHit(hit, ctx);
        if (!pr.rec?.pierce) { try { pr.impact?.(null, _b.set(fx, fy, fz).clone(), null); } catch (e) {} }
      }
      break;
    }
  }
}


// ------------------------------------------------------------------ defs
export function breakableDef(fr, sizeKey) {
  const M = BREAK_MATS[fr] || BREAK_MATS.meadow, S = BREAK_SIZES[sizeKey] || BREAK_SIZES.block, [w, h, d] = S.size;
  return {
    id: `fun_crumble_${fr}_${sizeKey}`, franchise: fr, category: 'land', label: `${M.label} ${S.label}`,
    description: `Breakable ${M.label.toLowerCase()} (${M.by === 'any' ? 'any hit' : M.by + ' hits'}). Stack them: unsupported structural blocks tumble down.${M.explode ? ' Explodes when broken!' : ''}`,
    size: [w, h, d], scaleMode: 'xyz', tier: sizeKey === 'chunk' ? 0 : 1, tags: ['breakable', 'crumble', 'crate', 'destructible', M.style],
    props: {
      hp: { type: 'number', label: 'Hit points', default: S.hp, min: 1, max: 20, step: 1 },
      breakBy: { type: 'select', label: 'Breaks from', options: ['default', 'any', 'heavy', 'sharp', 'fire', 'explosive', 'pound'], default: 'default' },
      drops: { type: 'select', label: 'Drops', options: DROPS, default: 'none' },
      dropType: { type: 'parttype', label: 'Drop part (overrides)', default: '' },
      structural: { type: 'bool', label: 'Falls without support', default: true },
      respawn: { type: 'number', label: 'Respawn after (s, 0 = never)', default: 0, min: 0, max: 60, step: 1 },
      channel: { type: 'text', label: 'Signal on break (A-H, blank = none)', default: '' },
    },
    buildMesh: (part, kit) => breakableMesh(kit, fr, w, h, d),
    colliders: () => {
      if(M.style!=='sand')return [box(w,h,d)];
      const n=Math.max(2,Math.round(w/.5));
      return [box(w,h*.85,d), ...Array.from({length:Math.ceil(n/2)},(_,i)=>
        box(w/n,h*.15,d,[-w/2+(2*i+.5)*w/n,h*.85,0]))];
    },
    create: (part, ctx) => new Breakable(part, ctx, fr, sizeKey),
  };
}
