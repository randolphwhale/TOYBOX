// Stream D owns (items_* prefix). Extra collectibles: gems, blue coin trails, star shards + shard goal, 1-up balloon,
// time-bonus clock. (The cycling mystery box lives in items.js next to the item box it extends.)
import * as THREE from 'three';
import { sensorCyl } from '../collision/shapes.js';
import { Entity } from '../play/Entity.js';
import { Collectible, toWorld, burst, sound, P } from '../gfx/partkit.js';

const spinWrap = (kit, obj, y = 0) => { const s = kit.group(obj); s.name = 'spin'; s.position.y = y; return kit.group(s); };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };

const GEMS = { ruby: 0xff3b5c, emerald: 0x2ee08a, sapphire: 0x3d7bff, amethyst: 0xb26bff, topaz: 0xffb020 };
function gemMesh(kit, c) {
  const g = new THREE.OctahedronGeometry(0.34, 0); g.scale(0.85, 1.15, 0.85); g.translate(0, 0.39, 0);
  const flat = g.index ? g.toNonIndexed() : g; flat.computeVertexNormals();
  const m = kit.mesh(flat, kit.mat(c, { emissive: new THREE.Color(c).multiplyScalar(0.3).getHex() }));
  const hl = kit.mesh(new THREE.OctahedronGeometry(0.08, 0), kit.glow(0xffffff, { opacity: 0.85 })); hl.position.set(-0.1, 0.55, 0.12);
  return kit.group(m, hl);
}
function blueCoinMesh(kit, r = 0.4) {
  const c = kit.coinMesh(r, 0x3d8bff);
  c.traverse((o) => { if (o.isMesh) o.material = kit.mat(o.material.color.getHex() === 0xffe27a ? 0x9cc8ff : 0x2f6fe0, { emissive: 0x0a2050 }); });
  return c;
}
function shardMesh(kit, c = 0xffd23f) {
  const s = new THREE.Shape(); s.moveTo(0, 0.55); s.lineTo(0.2, 0.05); s.lineTo(0.08, 0.1); s.lineTo(0.12, -0.35); s.lineTo(-0.18, 0.12); s.lineTo(-0.05, 0.08); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }); g.translate(0, 0.4, -0.06);
  const m = kit.mesh(g, kit.mat(c, { emissive: 0x5a4200 }));
  const hl = kit.sparkleRing(0.35, 0xfff2a8); hl.position.y = 0.45; hl.rotation.x = Math.PI / 2;
  return kit.group(m, hl);
}
function balloonMesh(kit, c = 0x52d06a) {
  const g = kit.group();
  const prof = []; for (let i = 0; i <= 16; i++) { const t = i / 16; const a = -Math.PI / 2 + t * Math.PI; prof.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * 0.42 * (1 + 0.12 * Math.sin(a))), Math.sin(a) * 0.5 + 0.5)); }
  const body = kit.mesh(new THREE.LatheGeometry(prof, 22), kit.mat(c, { emissive: new THREE.Color(c).multiplyScalar(0.18).getHex() })); body.position.y = 0.55; g.add(body);
  g.add(kit.at(kit.cone(0.07, 0.08, c, 8), 0, 0.5, 0));
  const hl = kit.blob(0.09, kit.glow(0xffffff, { opacity: 0.7 }), undefined, 0.8, 1.4, 0.5); hl.position.set(-0.17, 0.85, 0.3); g.add(hl);
  const ht = kit.heart(0.16, 0xffffff, { emissive: 0x666666 }); ht.position.set(0, 0.9, 0.38); ht.rotation.x = -0.15; g.add(ht);
  const pts = []; for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.9) * 0.04, 0.5 - i * 0.05, 0));
  g.add(kit.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.012, 4), 0xffffff));
  return g;
}
function clockMesh(kit) {
  const g = kit.group();
  const face = kit.mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 24).rotateX(Math.PI / 2).translate(0, 0.42, 0), 0xffffff);
  const rim = kit.mesh(new THREE.TorusGeometry(0.37, 0.06, 8, 26).translate(0, 0.42, 0), 0x4d8dff, { emissive: 0x0a2050 });
  g.add(face, rim);
  for (const sx of [-1, 1]) { const bell = kit.sphere(0.11, 0xffd23f); bell.position.set(sx * 0.24, 0.74, 0); bell.scale.y = 0.7; g.add(bell); }
  g.add(kit.at(kit.box(0.05, 0.22, 0.04, 0x222233), 0, 0.42, 0.07)); g.add(kit.at(kit.box(0.16, 0.05, 0.04, 0x222233), 0.07, 0.42, 0.075));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const d = kit.mesh(new THREE.BoxGeometry(0.03, 0.06, 0.02), 0x8d96a3); d.position.set(Math.sin(a) * 0.29, 0.42 + Math.cos(a) * 0.29, 0.065); d.rotation.z = -a; g.add(d); }
  for (const sx of [-1, 1]) g.add(kit.at(kit.cyl(0.03, 0.03, 0.12, 0x4d8dff, 6), sx * 0.2, 0.0, 0, 0, 0, sx * 0.3));
  return g;
}

// ---------- entities ----------
class GemEntity extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2.2, bobAmp: 0.1, radius: 0.45, centerY: 0.5 }); this.c = GEMS[P(part).gem] ?? GEMS.ruby; }
  onCollect(ctx) { try { ctx.game?.addCoins?.(Math.min(999,Math.max(1,Math.round(P(this.part).worth||5)))); } catch (e) {} const p = toWorld(this, 0, 0.5, 0); sound(ctx, 'coin', { pitch: 1.35, pos: p }); sound(ctx, 'key', { pitch: 1.6, volume: 0.5, pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: this.c }); burst(ctx, 'ring', p, { color: this.c, size: 0.9 }); }
}

class TrailCoinEntity extends Collectible {
  constructor(part, ctx) {
    super(part, ctx, { spinRate: 5, bobAmp: 0.05, radius: 0.45, centerY: 0.5 });
    const pr = P(part); this.life = pr.life ?? 8; this.delay = pr.delay ?? 0; this.group = pr.group || null; this.age = 0;
    this.spinNode.scale.setScalar(0.01);
  }
  update(dt, ctx) {
    this.age += dt;
    if (this.collected) return super.update(dt, ctx);
    if (this.age < this.delay) return;
    const k = Math.min(1, (this.age - this.delay) / 0.25); if (k < 1) { this.spinNode.scale.setScalar(Math.max(0.01, k)); this.spinNode.rotation.y += dt * 12; return; }
    const left = this.life - this.age;
    this.spinNode.visible = left > 2 ? true : Math.sin(this.age * (left < 1 ? 40 : 22)) > -0.2;
    if (left <= 0) { if (this.group) this.group.failed = true; this.collected = true; burst(ctx, 'poof', toWorld(this, 0, 0.5, 0), { count: 3, size: 0.6 }); this.gone(); return; }
    this.spinNode.scale.setScalar(1);
    super.update(dt, ctx);
  }
  onPlayerContact(player, contact, ctx) { if (this.age >= this.delay + 0.25) super.onPlayerContact(player, contact, ctx); }
  onCollect(ctx) {
    try { ctx.game?.addCoins?.(2); } catch (e) {}
    const p = toWorld(this, 0, 0.5, 0); const g = this.group;
    if (g) g.got = (g.got || 0) + 1;
    sound(ctx, 'coin', { pitch: 1.1 + Math.min(0.8, (g?.got || 0) * 0.07), pos: p }); burst(ctx, 'sparkle', p, { count: 6, color: 0x6fb2ff });
    if (g && !g.failed && g.got >= g.total) { try { ctx.game?.addCoins?.(g.bonus); } catch (e) {} toast(ctx, `Blue trail complete! +${g.bonus}`); sound(ctx, 'oneup', { pos: p }); burst(ctx, 'confetti', p, { count: 30 }); }
  }
}

class BlueCoinEntity extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 3, bobAmp: 0.1, radius: 0.5, centerY: 0.55 }); }
  onCollect(ctx) {
    const pr = P(this.part); const n = Math.max(2, Math.min(30, Math.round(pr.count ?? 10))); const sp = pr.spacing ?? 1.6; const life = pr.time ?? 8; const shape = pr.shape ?? 'line';
    const group = { total: n, got: 0, bonus: pr.bonus ?? 10 };
    const p0 = toWorld(this, 0, 0.55, 0);
    sound(ctx, 'switch', { pitch: 1.4, pos: p0 }); burst(ctx, 'ring', p0, { color: 0x3d8bff, size: 1.6 }); burst(ctx, 'sparkle', p0, { count: 14, color: 0x6fb2ff });
    toast(ctx, `Blue coins! Grab all ${n} in ${life} s`);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / n; let x = 0, y = 0, z = (i + 1) * sp;
      if (shape === 'arc') y = Math.sin(t * Math.PI) * Math.min(6, n * sp * 0.25);
      else if (shape === 'zigzag') x = ((i % 4) < 2 ? 1 : -1) * 1.2 * ((i % 2) ? 1 : 0.4);
      else if (shape === 'circle') { const a = t * Math.PI * 2; const R = Math.max(1.5, (n * sp) / (Math.PI * 2)); x = Math.sin(a) * R; z = R - Math.cos(a) * R; }
      toWorld(this, x, y, z, v);
      try { ctx.spawn?.('trail_coin', { pos: [v.x, v.y, v.z], yawRad: this.yaw, props: { life: life + i * 0.06, delay: i * 0.06, group } }); } catch (e) { console.warn(e); }
    }
  }
}

class ShardEntity extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2.4, bobAmp: 0.14, radius: 0.55, centerY: 0.6 }); this.sp = 0; }
  update(dt, ctx) { super.update(dt, ctx); this.sp += dt; if (!this.collected && this.sp > 0.5) { this.sp = 0; burst(ctx, 'sparkle', toWorld(this, 0, 0.6, 0), { count: 1, color: 0xffe066, speed: 0.4 }); } }
  onCollect(ctx) {
    const parts = ctx.level?.parts || [];
    const total = Math.max(1, parts.filter((q) => q?.type === 'star_shard' && q.props?.takeWhen!=='display only').length);
    const st = (ctx._shardState = ctx._shardState || { got: 0, spawned: false });
    st.got++;
    const p = toWorld(this, 0, 0.6, 0);
    sound(ctx, 'key', { pitch: 1.2 + st.got * 0.08, pos: p }); burst(ctx, 'star', p, { count: 5 }); burst(ctx, 'sparkle', p, { count: 12, color: 0xffe066 });
    try { ctx.events?.emit?.('shard', { got: st.got, total }); } catch (e) {}
    if (st.got >= total) {
      toast(ctx, total > 1 ? 'All star shards! The star appears!' : 'Star shard found! The star appears!');
      if (!parts.some((q) => q?.type === 'shard_goal') && !st.spawned) { st.spawned = true; try { ctx.spawn?.('goal_star', { pos: [this.pos.x, this.pos.y + 0.3, this.pos.z], props: { pop: true, popHeight: 0.6 } }); } catch (e) {} }
    } else toast(ctx, `Star shard ${st.got} / ${total}`);
  }
}

class ShardGoalEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.ghost = this.object3D.getObjectByName('ghost'); this.ring = this.object3D.getObjectByName('ring'); this.t = 0; this.done = false;
    this.total = (ctx.level?.parts || []).filter((q) => q?.type === 'star_shard' && q.props?.takeWhen!=='display only').length;
  }
  update(dt, ctx) {
    this.t += dt;
    if (this.ghost) { this.ghost.rotation.y += dt * 0.8; this.ghost.position.y = 0.6 + Math.sin(this.t * 2) * 0.08; }
    if (this.ring) this.ring.rotation.z += dt;
    const st = ctx._shardState; const got = st?.got ?? 0;
    if (this.ghost) this.ghost.scale.setScalar(0.35 + 0.65 * (this.total ? Math.min(1, got / this.total) : 0));
    if (!this.done && this.total > 0 && got >= this.total) {
      this.done = true; if (st) st.spawned = true;
      const p = toWorld(this, 0, 0.35, 0);
      try { ctx.spawn?.('goal_star', { pos: [p.x, p.y, p.z], props: { pop: true, popHeight: 0.9 } }); } catch (e) {}
      burst(ctx, 'ring', toWorld(this, 0, 1, 0), { color: 0xffd23f, size: 2.5 }); burst(ctx, 'confetti', toWorld(this, 0, 1.5, 0), { count: 30 }); sound(ctx, 'star', { pos: p });
      if (this.ghost) this.ghost.visible = false;
    }
  }
}

class BalloonEntity extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 0.6, bobAmp: 0.3, radius: 0.6, centerY: 1.2 }); }
  update(dt, ctx) { super.update(dt, ctx); if (!this.collected) this.spinNode.rotation.z = Math.sin(this.t * 1.3) * 0.12; }
  onCollect(ctx) {
    const g = ctx.game; const p = toWorld(this, 0, 0.9, 0);
    try { if (g) { if (g.hearts >= g.maxHearts) g.addHeart(); g.heal?.(1); } } catch (e) {}
    sound(ctx, 'oneup', { pos: p }); sound(ctx, 'kick', { pitch: 1.8, volume: 0.6, pos: p }); burst(ctx, 'confetti', p, { count: 24 }); burst(ctx, 'poof', p, { count: 6, color: 0x52d06a });
    toast(ctx, `1-Up! +${g?.healthText?.() || '1 heart'}`);
  }
  afterCollect(dt) { this.ct += dt; this.spinNode.scale.multiplyScalar(this.ct < 0.08 ? 1 + dt * 8 : 0); if (this.ct > 0.12) this.gone(); }
}

class ClockEntity extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 1.8, bobAmp: 0.12, radius: 0.5, centerY: 0.5 }); }
  onCollect(ctx) {
    const s = P(this.part).seconds ?? 30; const g = ctx.game; const p = toWorld(this, 0, 0.5, 0);
    try { if (g) g.time = s > 0 ? Math.max(0, (g.time || 0) - s) : 0; } catch (e) {}
    sound(ctx, 'checkpoint', { pitch: 1.5, pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0x7fb8ff }); burst(ctx, 'ring', p, { color: 0x4d8dff, size: 1 });
    toast(ctx, s > 0 ? `+${s} seconds!` : 'Timer reset!');
  }
}

const sens = (r = 0.5, h = 1) => () => [sensorCyl(r, h)];

export default [
  { id: 'gem', category: 'items', label: 'Treasure Gem', description: 'Sparkly gem with adjustable coin value', size: [0.8, 1, 0.8], scaleMode: 'none',
    props: { worth:{type:'number',label:'Coin value',default:5,min:1,max:999,step:1}, gem: { type: 'select', label: 'Gem', options: Object.keys(GEMS), default: 'ruby' } },
    buildMesh: (part, kit) => spinWrap(kit, gemMesh(kit, GEMS[P(part).gem] ?? GEMS.ruby), 0.08),
    colliders: sens(0.45, 1), create: (part, ctx) => new GemEntity(part, ctx) },
  { id: 'blue_coin', category: 'items', label: 'Blue Coin', description: 'Starts a timed trail of blue coins ahead of it (+2 each, bonus for all)', size: [1, 1.2, 1], scaleMode: 'none',
    props: {
      count: { type: 'number', label: 'Coins', default: 10, min: 3, max: 30, step: 1 }, spacing: { type: 'number', label: 'Spacing', default: 1.6, min: 0.8, max: 4, step: 0.1 },
      time: { type: 'number', label: 'Seconds', default: 8, min: 3, max: 30, step: 1 }, shape: { type: 'select', label: 'Trail', options: ['line', 'arc', 'zigzag', 'circle'], default: 'line' },
      bonus: { type: 'number', label: 'Bonus', default: 10, min: 0, max: 50, step: 1 },
    },
    buildMesh: (part, kit) => {
      const root = spinWrap(kit, blueCoinMesh(kit, 0.45), 0.12);
      const arrow = new THREE.Shape(); arrow.moveTo(-0.12, -0.3); arrow.lineTo(0.12, -0.3); arrow.lineTo(0.12, 0.05); arrow.lineTo(0.25, 0.05); arrow.lineTo(0, 0.32); arrow.lineTo(-0.25, 0.05); arrow.lineTo(-0.12, 0.05); arrow.closePath();
      const a = new THREE.Mesh(new THREE.ShapeGeometry(arrow), kit.glow(0x6fb2ff, { opacity: 0.8 })); a.rotation.x = -Math.PI / 2; a.position.set(0, 0.03, 0.75); root.add(a);
      return root;
    },
    colliders: sens(0.5, 1.2), create: (part, ctx) => new BlueCoinEntity(part, ctx) },
  { id: 'trail_coin', category: 'items', label: 'Blue Trail Coin', description: 'Spawned by a Blue Coin', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => spinWrap(kit, blueCoinMesh(kit, 0.35), 0.1),
    colliders: sens(0.45, 1), create: (part, ctx) => new TrailCoinEntity(part, ctx) },
  { id: 'star_shard', category: 'items', label: 'Star Shard', description: 'Collect every shard in the level to make a Goal Star appear (at the Shard Goal, or where the last shard was)', size: [0.8, 1.2, 0.8], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => spinWrap(kit, shardMesh(kit), 0.1),
    colliders: sens(0.55, 1.2), create: (part, ctx) => new ShardEntity(part, ctx) },
  { id: 'shard_goal', category: 'items', label: 'Shard Goal', description: 'Pedestal where the Goal Star appears once all star shards are collected', size: [1.6, 1.4, 1.6], scaleMode: 'none', max: 1, props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(kit.cyl(0.75, 0.85, 0.3, 0xc9ced8, 24));
      g.add(kit.at(kit.cyl(0.6, 0.6, 0.06, 0x9b6bff, 24, { emissive: 0x1a0a40 }), 0, 0.3, 0));
      const ring = kit.sparkleRing(0.7, 0xffe066); ring.name = 'ring'; ring.position.y = 0.38; g.add(ring);
      const ghost = kit.group(kit.star(0.55, 0.22, kit.mat(0xffe066, { transparent: true, opacity: 0.45, emissive: 0x4a3a00 }))); ghost.name = 'ghost'; ghost.position.y = 0.6; g.add(ghost);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(kit.at(kit.mesh(new THREE.OctahedronGeometry(0.07), kit.glow(0xffe066)), Math.cos(a) * 0.68, 0.36, Math.sin(a) * 0.68)); }
      return g;
    },
    colliders: () => [{ shape: 'cyl', offset: [0, 0, 0], radius: 0.8, h: 0.36, flags: { solid: true } }],
    create: (part, ctx) => new ShardGoalEntity(part, ctx) },
  { id: 'balloon_1up', category: 'items', label: '1-Up Balloon', description: 'Floating balloon: +1 heart (raises max hearts when full)', size: [1, 1.6, 1], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => spinWrap(kit, balloonMesh(kit), 0.3),
    colliders: sens(0.55, 1.8), create: (part, ctx) => new BalloonEntity(part, ctx) },
  { id: 'time_clock', category: 'items', label: 'Time Clock', description: 'Winds the level timer back (0 seconds = full reset)', size: [1, 1, 1], scaleMode: 'none',
    props: { seconds: { type: 'number', label: 'Seconds', default: 30, min: 0, max: 120, step: 5 } },
    buildMesh: (part, kit) => spinWrap(kit, clockMesh(kit), 0.1),
    colliders: sens(0.5, 1), create: (part, ctx) => new ClockEntity(part, ctx) },
];
