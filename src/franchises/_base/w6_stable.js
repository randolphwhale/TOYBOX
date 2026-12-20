// W6-07 Stable and bonding parts (runtime in systems/stable.js; HUD in ui/hud/stable.js).
//   stable_stall           wooden stall: remembers up to 3 mounts (bond 0-3, hearts on the sign); ride in to stable + rest; stand in front for the roster
//   gear_stable_whistle    tool: attack = respawn your top-bond mount beside you (20 s cooldown)
//   stable_apple, stable_carrot, stable_sugar_cube   mount treats (throw near a tamed mount: +bond)
//   stable_saddle_<royal|meadow|starlit|ember|candy> saddle pickups;  stable_tint_<snow|midnight|sunset|mint|berry|gold|natural> coat dyes
//   race set: stable_race_gate (start/finish, props laps), stable_race_post (props index, radius), stable_hay_hurdle, stable_rail_fence, stable_hay_bale
// Export stableShowcase: a paddock with two mounts, the stall, treats, gear pickups and a mount race loop.
import * as THREE from 'three';
import { defineWeapon, defineProp } from '../../systems/api.js';
import { Collectible, burst, sound } from '../../gfx/partkit.js';
import { Mech, num, toLocal } from '../../parts/mech_util.js';
import { box, sensorCyl } from '../../collision/shapes.js';
import { ensureStable, buildSaddle, SADDLES, TINTS, bondLevel } from '../../systems/stable.js';

const WOOD = 0x9a6234, WOOD_D = 0x6b4122, WOOD_L = 0xc48a52, ROOF = 0xc0463a, HAY = 0xe8c35a, HAY_D = 0xc79a36;
const sys = (ctx) => { try { return ensureStable(ctx); } catch (e) { console.error('[stable]', e); return null; } };

// ------------------------------------------------------------------ stall
function hayBale(kit, w = 1.1, h = 0.6, d = 0.7) {
  const g = kit.group();
  const b = kit.roundedBox(w, h, d, 0.08, HAY); g.add(b);
  for (const x of [-w * 0.28, w * 0.28]) { const s = kit.box(0.06, h + 0.02, d + 0.02, HAY_D); s.position.x = x; s.position.y = -0.01; g.add(s); }
  for (let i = 0; i < 5; i++) { const st = kit.box(0.03, 0.14, 0.03, HAY); st.position.set((i - 2) * w * 0.18, h, (i % 2 ? 0.1 : -0.12) * d); st.rotation.z = (i - 2) * 0.3; g.add(st); }
  return g;
}
class Stall extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.sys = sys(ctx); this._in = false; this._lt = 0; this.sys?.addStall(this);
    this.lamps = [0, 1, 2].map((i) => this.object3D.getObjectByName('stallHeart' + i));
    this.wins = this.object3D.getObjectByName('stallSign');
  }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) { this.sys = sys(ctx); this.sys?.addStall(this); }
    const S = this.sys; if (!S) return;
    const l = this.playerLocal(); if (!l) return;
    const inside = Math.abs(l.x) < 2.1 && l.z > -1.6 && l.z < 3.6 && l.y > -1 && l.y < 3;
    const p = this.player;
    if (inside) {
      if (p?.mounted?.isMount) { if (!this._in) S.stallVisit(p.mounted); }
      else S.stallNear(this);
    }
    this._in = inside && !!p?.mounted;
    if ((this._lt -= dt) <= 0) {
      this._lt = 0.3;
      const list = S.data.mounts;
      this.lamps.forEach((h, i) => {
        if (!h) return; const r = list[i];
        h.visible = true;
        const lvl = r ? bondLevel(r.bond) : -1;
        h.material = this.ctx.kit.glow(lvl < 0 ? 0x5a4a3a : [0xffc0d0, 0xff8ab0, 0xff4d8a, 0xff1a5a][lvl]);
        h.scale.setScalar(r ? 1 + lvl * 0.12 : 0.8);
      });
    }
    for (let i = 0; i < 3; i++) { const h = this.lamps[i]; if (h && S.data.mounts[i]) h.rotation.y = Math.sin(this.t * 2 + i) * 0.4; }
  }
  dispose() { this.sys?.removeStall?.(this); super.dispose?.(); }
}
const stall = {
  id: 'stable_stall', category: 'mounts', label: 'Stable Stall', tier: 0, tags: ['stable', 'stall', 'bond', 'mount', 'horse', 'barn'],
  description: 'Remembers up to 3 mounts (bond hearts on the sign). Ride a mount in to stable it and refill its stamina; stand in front to see your stable',
  size: [4.4, 3.6, 3.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const floor = kit.box(4.4, 0.12, 3.4, 0xb08a5a); g.add(floor);
    const back = kit.box(4.4, 2.6, 0.2, WOOD); back.position.set(0, 0.12, -1.6); g.add(back);
    for (let i = 0; i < 5; i++) { const pl = kit.box(0.04, 2.58, 0.22, WOOD_D); pl.position.set(-1.76 + i * 0.88, 0.12, -1.58); g.add(pl); }
    for (const sx of [-1, 1]) {
      const side = kit.box(0.2, 1.4, 3.2, WOOD); side.position.set(sx * 2.1, 0.12, 0); g.add(side);
      const cross = kit.box(0.08, 0.14, 3.4, WOOD_L); cross.position.set(sx * 2.21, 0.7, 0); cross.rotation.x = 0.35; g.add(cross);
      const post = kit.box(0.26, 3.2, 0.26, WOOD_D); post.position.set(sx * 2.1, 0, 1.6); g.add(post);
      const bpost = kit.box(0.26, 3.2, 0.26, WOOD_D); bpost.position.set(sx * 2.1, 0, -1.6); g.add(bpost);
    }
    // gabled roof
    for (const sx of [-1, 1]) { const r = kit.box(2.55, 0.16, 3.9, ROOF); r.position.set(sx * 1.1, 3.35, 0); r.rotation.z = -sx * 0.42; g.add(r); }
    const ridge = kit.box(0.24, 0.24, 4, 0xf3e3c0); ridge.position.set(0, 3.8, 0); g.add(ridge);
    const gable = kit.box(3.9, 0.9, 0.12, WOOD_L); gable.position.set(0, 3.0, -1.6); g.add(gable);
    // sign board with three bond hearts
    const sign = kit.roundedBox(2.2, 0.62, 0.12, 0.05, 0xf3e3c0); sign.position.set(0, 2.55, 1.72); sign.name = 'stallSign'; g.add(sign);
    const rim = kit.roundedBox(2.34, 0.74, 0.08, 0.05, WOOD_D); rim.position.set(0, 2.49, 1.66); g.add(rim);
    for (let i = 0; i < 3; i++) { const h = kit.heart(0.2, kit.glow(0x5a4a3a)); h.position.set((i - 1) * 0.62, 2.62, 1.8); h.name = 'stallHeart' + i; h.castShadow = false; g.add(h); }
    const shoe = kit.torus(0.17, 0.05, 0xb8c0cc); shoe.position.set(0, 2.95, 1.72); g.add(shoe);
    // trough + hay
    const tr = kit.box(1.6, 0.5, 0.5, WOOD_D); tr.position.set(-0.9, 0.12, -1.2); g.add(tr);
    const water = kit.box(1.45, 0.06, 0.36, kit.glow(0x6fd8ff)); water.position.set(-0.9, 0.565, -1.2); g.add(water);
    const hb = hayBale(kit); hb.position.set(1.2, 0.12, -1.05); g.add(hb);
    const hb2 = hayBale(kit, 0.9, 0.5, 0.6); hb2.position.set(1.25, 0.72, -1.1); hb2.rotation.y = 0.3; g.add(hb2);
    for (let i = 0; i < 9; i++) { const s = kit.box(0.4, 0.03, 0.08, HAY); s.position.set(-1.6 + (i * 0.37) % 3.2, 0.13, 0.2 + ((i * 0.77) % 1.3)); s.rotation.y = i * 1.3; g.add(s); }
    return g;
  },
  colliders: () => [box(4.4, 0.12, 3.4), box(4.4, 2.6, 0.2, [0, 0.12, -1.6]), box(0.2, 1.4, 3.2, [-2.1, 0.12, 0]), box(0.2, 1.4, 3.2, [2.1, 0.12, 0]), box(4.4, 0.4, 3.9, [0, 3.2, 0])],
  create: (part, ctx) => new Stall(part, ctx),
};

// ------------------------------------------------------------------ whistle tool
const whistle = defineWeapon({
  id: 'stable_whistle', label: 'Stable Whistle', kind: 'tool', fireRate: 2, color: 0xffd23f, tier: 0, tags: ['whistle', 'stable', 'mount', 'call', 'tool'],
  description: 'Attack: whistle up your top-bond stable mount beside you (20 s cooldown)', aimAssist: 0,
  onUse: (player, ctx) => { const S = sys(ctx); if (S) S.whistle(player); else sound(ctx, 'whistle', { pos: player.pos }); },
  buildMesh: (kit) => {
    const g = kit.group();
    const body = kit.cyl(0.07, 0.07, 0.3, 0xffd23f, 12); body.rotation.x = Math.PI / 2; body.position.set(0, 0.07, -0.15); g.add(body);
    const bell = kit.sphere(0.1, 0xffd23f); bell.position.set(0, -0.03, -0.12); g.add(bell);
    const hole = kit.box(0.08, 0.03, 0.06, 0x3a2a1a); hole.position.set(0, 0.123, 0.02); g.add(hole);
    const ring = kit.torus(0.05, 0.015, 0xff5f8f); ring.position.set(0, .005, -.253); ring.rotation.y = Math.PI / 2; g.add(ring);
    return g;
  },
});

// ------------------------------------------------------------------ treats
const treatSpec = (id, label, bondGain, mesh, desc) => defineProp({
  id, label, category: 'mounts', tier: 0, tags: ['treat', 'mount', 'stable', 'bond', 'food'], mountTreat: true, bondGain,
  description: desc, shape: 'ball', radius: 0.2, mass: 0.3, bounce: 0.25, roll: false, carry: 'hand', kickable: true, throwSpeed: 12, hit: { kind: 'ball', damage: 0 },
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.2; const m = mesh(kit); m.position.y = -0.2; spin.add(m); return kit.group(spin); },
});
const apple = treatSpec('stable_apple', 'Mount Apple', 0.5, (kit) => {
  const g = kit.group(); g.add(kit.sphere(0.2, 0xe63a3a));
  const st = kit.cyl(0.02, 0.025, 0.12, 0x6b4122, 6); st.position.y = 0.36; g.add(st);
  const lf = kit.blob(0.06, 0x5ac84a, undefined, 1.6, 0.35, 0.8); lf.position.set(0.07, 0.4, 0); lf.rotation.z = -0.5; g.add(lf); return g;
}, 'Throw it near a tamed mount: it eats it and bonds with you (+half a heart)');
const carrot = treatSpec('stable_carrot', 'Crunchy Carrot', 0.4, (kit) => {
  const g = kit.group(); const c = kit.cone(0.11, 0.42, 0xff8a2a, 10); c.rotation.x = Math.PI; c.position.y = 0.42; g.add(c);
  for (const a of [-0.4, 0, 0.4]) { const l = kit.cone(0.035, 0.16, 0x4fbf4a, 6); l.position.set(Math.sin(a) * 0.04, 0.4, 0); l.rotation.z = a; g.add(l); } return g;
}, 'Throw it near a tamed mount for bond');
const sugar = treatSpec('stable_sugar_cube', 'Sugar Cube', 0.75, (kit) => {
  const g = kit.group(); const c = kit.roundedBox(0.26, 0.26, 0.26, 0.04, 0xfffaf0); c.position.y = 0.06; g.add(c);
  const sp = kit.sphere(0.035, kit.glow(0xffffff)); sp.position.set(0.1, 0.3, 0.1); g.add(sp); return g;
}, 'A rare sweet: a big bond boost when a tamed mount eats it');

// ------------------------------------------------------------------ cosmetic pickups
class CosmeticPickup extends Collectible {
  constructor(part, ctx, kind, key) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.1, radius: 0.75, centerY: 0.7 }); this.kind = kind; this.key = key; }
  onCollect(ctx) {
    const S = sys(ctx); S?.equipCosmetic(this.kind, this.key);
    burst(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.8), { count: 18, color: this.kind === 'tint' ? (TINTS[this.key]?.color ?? 0xffffff) : 0xffd23f });
    sound(ctx, 'equip', { pos: this.pos }); sound(ctx, 'pickup', { pos: this.pos, pitch: 1.2 });
  }
}
function pedestal(kit, c) {
  const g = kit.group();
  const base = kit.cyl(0.55, 0.62, 0.18, WOOD_D, 20); g.add(base);
  const top = kit.cyl(0.5, 0.5, 0.05, c, 20); top.position.y = 0.18; g.add(top);
  return g;
}
const saddles = Object.keys(SADDLES).map((key) => ({
  id: 'stable_saddle_' + key, category: 'mounts', label: SADDLES[key].label, tier: key === 'royal' || key === 'starlit' ? 1 : 0, tags: ['saddle', 'cosmetic', 'mount', 'stable', key],
  description: `${SADDLES[key].label}: fits the mount you ride (stowed until you ride one); saved on stabled mounts`, size: [1.2, 1.4, 1.2], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = pedestal(kit, SADDLES[key].trim);
    const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.95;
    const s = buildSaddle(kit, key, 0.75); s.rotation.y = 0.6; spin.add(s);
    g.add(spin); return g;
  },
  colliders: () => [sensorCyl(0.7, 1.4)],
  create: (part, ctx) => new CosmeticPickup(part, ctx, 'saddle', key),
}));
const tints = Object.keys(TINTS).map((key) => ({
  id: 'stable_tint_' + key, category: 'mounts', label: TINTS[key].label + (key === 'natural' ? '' : ' Coat Dye'), tier: key === 'gold' ? 2 : 0, tags: ['tint', 'dye', 'paint', 'colour', 'cosmetic', 'mount', 'stable', key],
  description: key === 'natural' ? 'Washes dye off the mount you ride' : `Dyes the coat of the mount you ride ${TINTS[key].label.toLowerCase()} (saved on stabled mounts)`, size: [1.2, 1.4, 1.2], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const c = TINTS[key].color ?? 0x8fd0ff;
    const g = pedestal(kit, 0xf3e3c0);
    const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.4;
    const pot = kit.cyl(0.26, 0.22, 0.42, 0xb8c0cc, 16); spin.add(pot);
    const paint = kit.cyl(0.24, 0.24, 0.05, key === 'natural' ? kit.glow(0xbfeeff) : c, 16); paint.position.y = 0.4; spin.add(paint);
    const drip = kit.blob(0.07, c, undefined, 1, 1.6, 1); drip.position.set(0.24, 0.22, 0); spin.add(drip);
    const band = kit.cyl(0.265, 0.265, 0.08, c, 16); band.position.y = 0.16; spin.add(band);
    const handle = kit.torus(0.2, 0.02, 0x6b7280); handle.position.y = 0.3; handle.rotation.y = Math.PI / 2; spin.add(handle);
    if (key === 'natural') for (let i = 0; i < 3; i++) { const b = kit.sphere(0.06, kit.glow(0xffffff, { opacity: 0.7 })); b.position.set((i - 1) * 0.12, 0.5 + i * 0.08, 0); spin.add(b); }
    g.add(spin); return g;
  },
  colliders: () => [sensorCyl(0.7, 1.4)],
  create: (part, ctx) => new CosmeticPickup(part, ctx, 'tint', key),
}));

// ------------------------------------------------------------------ race set
class RaceGate extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.width = Math.max(3, Math.min(16, num(part, 'width', 7)));
    this._l = new THREE.Vector3(); this._side = 0;
    this.sys = sys(ctx); this.sys?.addGate(this);
    this.flags = [];
    this.object3D.traverse((o) => { if (o.name === 'gateFlag') this.flags.push(o); });
  }
  localOf(p) { return toLocal(this, p, this._l); }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) { this.sys = sys(ctx); this.sys?.addGate(this); }
    for (let i = 0; i < this.flags.length; i++) this.flags[i].rotation.y = Math.sin(this.t * 4 + i) * 0.35;
  }
  dispose() { this.sys?.removeGate?.(this); super.dispose?.(); }
}
const raceGate = {
  id: 'stable_race_gate', category: 'mounts', label: 'Mount Race Gate', tier: 1, tags: ['race', 'gate', 'start', 'finish', 'mount', 'stable', 'time trial'],
  description: 'Mount race start / finish: ride through it (front side) on a mount to start the clock; pass every Flag Post in order and come back',
  size: [7.6, 4.4, 1], scaleMode: 'none', props: { laps: { type: 'number', label: 'Laps', default: 2, min: 1, max: 9, step: 1 }, width: { type: 'number', label: 'Gate width (m)', default: 7, min: 3, max: 16, step: 0.5 } },
  buildMesh: (part, kit) => {
    const w = Math.max(3, Math.min(16, num(part, 'width', 7))), g = kit.group();
    for (const sx of [-1, 1]) {
      const p = kit.cyl(0.22, 0.26, 4, 0xffffff, 12); p.position.x = sx * (w / 2 + 0.2); g.add(p);
      for (let i = 0; i < 4; i++) { const r = kit.cyl(0.235, 0.235, 0.28, 0xe63a3a, 12); r.position.set(sx * (w / 2 + 0.2), 0.5 + i, 0); g.add(r); }
      const fl = kit.group(); fl.name = 'gateFlag'; fl.position.set(sx * (w / 2 + 0.2), 4.4, 0);
      const pole = kit.cyl(0.03, 0.03, 0.8, 0x6b7280, 6); fl.add(pole); const cloth = kit.box(0.04, 0.4, 0.6, 0xffd23f); cloth.position.set(0, 0.38, 0.3); fl.add(cloth); g.add(fl);
    }
    const ban = kit.roundedBox(w + 0.8, 0.8, 0.16, 0.06, 0x1c2033); ban.position.y = 3.6; g.add(ban);
    const n = Math.round(w * 2);
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const c = kit.box((w + 0.4) / n, 0.3, 0.04, (i + j) % 2 ? 0xffffff : 0x1c2033); c.position.set(-(w + 0.4) / 2 + (i + 0.5) * (w + 0.4) / n, 3.7 + j * 0.3, 0.1); g.add(c); }
    // start line on the ground
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const c = kit.box(w / n, 0.03, 0.3, (i + j) % 2 ? 0xffffff : 0x1c2033); c.position.set(-w / 2 + (i + 0.5) * w / n, 0.01, -0.15 + j * 0.3); c.castShadow = false; g.add(c); }
    const shoe = kit.torus(0.3, 0.07, 0xffd23f); shoe.position.set(0, 4.05, 0.12); g.add(shoe);
    return g;
  },
  colliders: (part) => { const w = Math.max(3, Math.min(16, num(part, 'width', 7))); return [box(0.5, 4, 0.5, [-(w / 2 + 0.2), 0, 0]), box(0.5, 4, 0.5, [w / 2 + 0.2, 0, 0]), box(w + 0.8, 0.8, 0.2, [0, 3.6, 0])]; },
  create: (part, ctx) => new RaceGate(part, ctx),
};
class RacePost extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.index = num(part, 'index', 1); this.radius = Math.max(1.5, num(part, 'radius', 3.5)); this.lit = false; this.pulse = 0;
    this.flag = this.object3D.getObjectByName('postFlag'); this.cloth = this.object3D.getObjectByName('postCloth'); this.ring = this.object3D.getObjectByName('postRing');
    this.sys = sys(ctx); this.sys?.addPost(this); this._wasLit = null;
  }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) { this.sys = sys(ctx); this.sys?.addPost(this); }
    if (this.flag) this.flag.rotation.y = Math.sin(this.t * (this.lit ? 7 : 3) + this.index) * (this.lit ? 0.5 : 0.25);
    if (this.lit !== this._wasLit) {
      this._wasLit = this.lit;
      if (this.cloth) this.cloth.material = this.lit ? this.ctx.kit.glow(0xffd23f) : this.ctx.kit.mat(0x4d8dff);
      if (this.ring) this.ring.visible = this.lit;
    }
    if (this.ring && this.lit) { const s = 1 + Math.sin(this.t * 5) * 0.08; this.ring.scale.set(s, 1, s); }
    if (this.pulse > 0) { this.pulse = Math.max(0, this.pulse - dt * 2); if (this.flag) this.flag.scale.setScalar(1 + this.pulse * 0.4); }
  }
  dispose() { this.sys?.removePost?.(this); super.dispose?.(); }
}
const racePost = {
  id: 'stable_race_post', category: 'mounts', label: 'Race Flag Post', tier: 1, tags: ['race', 'checkpoint', 'flag', 'mount', 'stable'],
  description: 'Mount race checkpoint: ride past the posts in their numbered order; the next one glows', size: [1, 3, 1], scaleMode: 'none', props: { index: { type: 'number', label: 'Order (1st, 2nd, ...)', default: 1, min: 1, max: 9, step: 1 }, radius: { type: 'number', label: 'Pass radius (m)', default: 3.5, min: 1.5, max: 10, step: 0.5 } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    const base = kit.cyl(0.4, 0.5, 0.25, WOOD_D, 12); g.add(base);
    const pole = kit.cyl(0.08, 0.08, 2.8, 0xffffff, 8); pole.position.y = 0.2; g.add(pole);
    const fl = kit.group(); fl.name = 'postFlag'; fl.position.y = 2.2;
    const cloth = kit.box(0.05, 0.6, 0.9, 0x4d8dff); cloth.name = 'postCloth'; cloth.position.set(0, 0.05, 0.47); fl.add(cloth);
    const nIdx = Math.max(1, Math.min(9, num(part, 'index', 1) | 0));
    for (let i = 0; i < nIdx; i++) { const d = kit.sphere(0.05, 0xffffff); d.position.set(0.04, 0.3, 0.2 + i * 0.1 - Math.floor(i / 7) * 0.7); d.castShadow = false; fl.add(d); }
    g.add(fl);
    const top = kit.sphere(0.13, 0xffd23f); top.position.y = 2.95; g.add(top);
    const r = Math.max(1.5, num(part, 'radius', 3.5));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 6, 40), kit.glow(0xffd23f, { opacity: 0.55 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; ring.name = 'postRing'; ring.visible = false; g.add(ring);
    return g;
  },
  colliders: () => [box(0.3, 3, 0.3)],
  create: (part, ctx) => new RacePost(part, ctx),
};
const hurdle = {
  id: 'stable_hay_hurdle', category: 'mounts', label: 'Hay Hurdle', tier: 0, tags: ['hurdle', 'jump', 'hay', 'race', 'obstacle', 'stable'],
  description: 'Low hay-and-rail jump for mount races', size: [4, 1, 0.8], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (const x of [-1.3, 0, 1.3]) { const b = hayBale(kit, 1.25, 0.55, 0.7); b.position.x = x; g.add(b); }
    for (const sx of [-1, 1]) { const p = kit.box(0.14, 1.0, 0.14, 0xffffff); p.position.set(sx * 1.95, 0, 0); g.add(p); }
    const rail = kit.box(4, 0.1, 0.1, 0xe63a3a); rail.position.y = 0.82; g.add(rail);
    for (let i = 0; i < 4; i++) { const s = kit.box(0.5, 0.11, 0.11, 0xffffff); s.position.set(-1.5 + i, 0.82, 0); g.add(s); }
    return g;
  },
  colliders: () => [box(4, 0.9, 0.7)],
};
const fence = {
  id: 'stable_rail_fence', category: 'mounts', label: 'Paddock Rail Fence', tier: 0, tags: ['fence', 'rail', 'paddock', 'race', 'track', 'stable'],
  description: 'White paddock fence (4 m); line a mount race track with it', size: [4, 1.3, 0.3], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (const x of [-1.9, 0, 1.9]) { const p = kit.box(0.18, 1.3, 0.18, 0xf6f3ea); p.position.x = x; g.add(p); const cap = kit.box(0.24, 0.08, 0.24, 0xd8d2c4); cap.position.set(x, 1.3, 0); g.add(cap); }
    for (const y of [0.45, 0.95]) { const r = kit.box(4, 0.14, 0.08, 0xf6f3ea); r.position.set(0, y, 0.08); g.add(r); }
    return g;
  },
  colliders: () => [box(4, 1.3, 0.25)],
};
const bale = {
  id: 'stable_hay_bale', category: 'mounts', label: 'Hay Bale', tier: 0, tags: ['hay', 'bale', 'farm', 'stable', 'decor'],
  description: 'Stackable hay bale', size: [1.2, 0.65, 0.75], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => hayBale(kit, 1.2, 0.65, 0.75),
  colliders: () => [box(1.2, 0.65, 0.75)],
};

// ------------------------------------------------------------------ showcase
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'stb' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  add('ground_slab', [0, 0, 0], { scale: [9, 1, 9] });
  add('start', [0, 1, -4], { yaw: 180 });
  // paddock: stall, mounts, treats, whistle, gear
  add('stable_stall', [0, 1, -14], { yaw: 0 });
  add('travel_trotter', [-5.5, 1, -9.5], { yaw: 30 });
  add('travel_zoomstrut', [5.5, 1, -9.5], { yaw: -30 });
  add('travel_wild_trotter', [-14, 1, -24], { yaw: 0 });
  add('gear_stable_whistle', [0, 1, -5.5]);
  add('travel_hitching_post', [-2.8, 1, -12.4]);
  // R3-A wayfinding: the start faces the stall; say what to do here and where the race is
  add('signpost', [2.6, 1, -8.4], { scale: [1.3, 1.3, 1.3], yaw: 180, props: { text: 'Feed a mount treats to bond ({action})' } });
  add('signpost', [-2.6, 1, -8.6], { scale: [1.3, 1.3, 1.3], yaw: 180, props: { text: 'Race gate is behind you: 2 laps!' } });

  for (const [i, t] of ['stable_apple', 'stable_apple', 'stable_carrot', 'stable_carrot', 'stable_sugar_cube'].entries()) add(t, [-3 + i * 1.5, 1.3, -7]);
  const sk = Object.keys(SADDLES), tk = Object.keys(TINTS);
  sk.forEach((k, i) => add('stable_saddle_' + k, [-11, 1, -10 + i * 2.4]));
  tk.forEach((k, i) => add('stable_tint_' + k, [11, 1, -12 + i * 2.2]));
  for (const [x, z, y] of [[-6.5, -16, 90], [6.5, -16, 90], [-8.5, -13.5, 0], [8.5, -13.5, 0]]) add('stable_rail_fence', [x, 1, z], { yaw: y });
  for (const [x, z] of [[3, -16], [3.6, -15], [-3.4, -16.2]]) add('stable_hay_bale', [x, 1, z], { yaw: x * 20 });
  // race loop around the field: gate at the south edge, posts round the outside
  add('stable_race_gate', [0, 1, 18], { yaw: 90, props: { laps: 2, width: 8 } });
  const posts = [[28, 22], [34, 0], [26, -30], [-26, -30], [-34, 0], [-28, 22]];
  posts.forEach(([x, z], i) => add('stable_race_post', [x, 1, z], { props: { index: i + 1, radius: 4 } }));
  add('stable_hay_hurdle', [16, 1, 18], { yaw: 90 }); add('stable_hay_hurdle', [34, 1, -14], { yaw: 0 }); add('stable_hay_hurdle', [0, 1, -32], { yaw: 90 }); add('stable_hay_hurdle', [-34, 1, -14], { yaw: 0 }); add('stable_hay_hurdle', [-16, 1, 18], { yaw: 90 });
  for (const x of [-8, -4, 4, 8]) { add('stable_rail_fence', [x, 1, 14], { yaw: 0 }); add('stable_rail_fence', [x, 1, 22.5], { yaw: 0 }); }
  for (const [x, z] of [[-33, -34], [33, -34], [-33, 31], [33, 31], [-20, 32], [22, 32], [12, -35]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-18, 8], [18, 8], [-20, -20], [20, -20]]) add('flowers', [x, 1, z]);
  return {
    version: 1, name: 'Sunny Paddock: Stable and Bonding',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [], objectiveMode: 'all' },
    parts: P,
  };
}
let _sc = null;
export const stableShowcase = () => (_sc ||= buildShowcase());

export default [stall, whistle, apple, carrot, sugar, ...saddles, ...tints, raceGate, racePost, hurdle, fence, bale].filter(Boolean);
