// W7-05 Satchel, crafting bench, Trap Kit and Wand of Making (runtime in systems/satchel.js + systems/making.js; HUD in
// ui/hud/satchel.js). Any of these parts switches the satchel on for the level (materials drop from crumble blocks and foes).
//   satchel_<material> x10        material pickups (props.count); dropped ones pop out and fly to you
//   satchel_node_<material> x10   gather nodes: press action next to it, pound it, bonk it, swing or shoot at it -> materials;
//                                 props.hits per harvest, props.regrow seconds (0 = never)
//   satchel_bench                 crafting bench: action opens the recipe panel (bricks, ammo, treats, traps, potions, gadgets)
//   satchel_brick_stack           pickup: props.count bricks
//   gear_making_wand              Wand of Making: 8 build pieces that spend bricks (ghost preview, 0.5 m grid)
//   gear_making_trap_kit          Trap Kit: places crafted gadgets (spring, snare, decoy, spike mat, bubble wall, boom berry)
//   make_<piece> x8, make_trap_<gadget> x6   the placeable pieces themselves (also usable in the editor)
// Export satchelShowcase: "Tinker's Workshop", a level that teaches gather -> craft -> build to reach the goal.
import { consumePress } from '../../play/Input.js';
import * as THREE from 'three';
import { defineWeapon } from '../../systems/api.js';
import { Collectible, burst, sound } from '../../gfx/partkit.js';
import { Mech, num } from '../../parts/mech_util.js';
import { box, sensorCyl } from '../../collision/shapes.js';
import { ensureSatchel, MATERIALS, MAT_IDS } from '../../systems/satchel.js';
import { pieceDefs, gadgetDefs } from '../../systems/making.js';
import { lockInput } from '../../systems/npc.js';

const sys = (ctx) => { try { return ensureSatchel(ctx); } catch (e) { console.error('[satchel]', e); return null; } };
const WOOD = 0x9a6234, WOOD_D = 0x6b4122, WOOD_L = 0xc48a52;
const _v = new THREE.Vector3();

// ------------------------------------------------------------------ material meshes (local, bottom at 0)
let octa = null;
const octaGeo = () => { if (!octa) { octa = new THREE.OctahedronGeometry(0.2, 0); octa.translate(0, 0.2, 0); octa.userData.shared = true; } return octa; };
export function matMesh(kit, id, s = 1) {
  const g = kit.group();
  switch (id) {
    case 'wood': { const l = kit.cyl(0.13, 0.13, 0.46, WOOD_L, 12); l.rotation.z = Math.PI / 2; l.position.set(0.23, 0.13, 0); g.add(l); for (const sx of [-1, 1]) { const c = kit.cyl(0.11, 0.11, 0.02, 0xf0c88a, 12); c.rotation.z = Math.PI / 2; c.position.set(sx * 0.235 + 0.01, 0.15, 0); g.add(c); } const tw = kit.cyl(0.02, 0.03, 0.14, 0x6a8a3a, 5); tw.position.set(0.05, 0.22, 0); tw.rotation.z = -0.6; g.add(tw); break; }
    case 'stone': { g.add(kit.blob(0.2, 0xa8b0bc, undefined, 1.2, 0.75, 1)); const p = kit.blob(0.09, 0x8d96a3, undefined, 1.2, 0.8, 1); p.position.set(0.2, 0, 0.08); g.add(p); break; }
    case 'metal': { const n = kit.cyl(0.2, 0.2, 0.12, 0x8fa6c4, 6); g.add(n); const h = kit.cyl(0.08, 0.08, 0.13, 0x3a4258, 10); h.position.y = 0; g.add(h); const bolt = kit.cyl(0.05, 0.05, 0.3, 0xb8c0cc, 8); bolt.position.set(0, 0.02, 0); g.add(bolt); break; }
    case 'cloth': { const a = kit.roundedBox(0.42, 0.08, 0.34, 0.03, 0xe8577a); g.add(a); const b = kit.roundedBox(0.36, 0.08, 0.3, 0.03, 0xff8ab0); b.position.set(0.02, 0.08, 0.01); b.rotation.y = 0.25; g.add(b); const st = kit.box(0.3, 0.012, 0.02, 0xffffff); st.position.set(0.02, 0.165, 0.1); st.rotation.y = 0.25; g.add(st); break; }
    case 'goo': { g.add(kit.blob(0.2, kit.mat(0x7ee05a, { emissive: 0x2a6a1a, emissiveIntensity: 0.4 }), undefined, 1, 0.85, 1)); const sh = kit.sphere(0.05, 0xd8ffc8); sh.position.set(-0.07, 0.2, 0.12); g.add(sh); break; }
    case 'spark': { const st = kit.star(0.22, 0.08, kit.glow(0xffd23f)); st.position.y = 0.04; g.add(st); const c = kit.sphere(0.07, kit.glow(0xfff6c0)); c.position.y = 0.17; g.add(c); break; }
    case 'feather': { const f = kit.blob(0.1, 0x9fd8ff, undefined, 1, 0.35, 3); f.rotation.x = -0.5; f.position.y = 0.12; g.add(f); const sp = kit.cyl(0.015, 0.015, 0.6, 0x3a6a9a, 5); sp.rotation.x = Math.PI / 2 - 0.5; sp.position.set(0, 0.16, 0); g.add(sp); break; }
    case 'shell': { const sh = kit.blob(0.22, 0xffa58a, undefined, 1, 0.45, 0.8); g.add(sh); for (let i = -2; i <= 2; i++) { const r = kit.box(0.025, 0.12, 0.3, 0xd8705a); r.position.set(i * 0.075, 0.08, 0.02); r.rotation.y = i * 0.25; g.add(r); } break; }
    case 'bone': { const b = kit.cyl(0.05, 0.05, 0.42, 0xefe6cf, 8); b.rotation.z = Math.PI / 2; b.position.set(0.21, 0.08, 0); g.add(b); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const k = kit.sphere(0.07, 0xefe6cf); k.position.set(sx * 0.22, 0.02, sz * 0.05); g.add(k); } break; }
    case 'gem': default: { const m = kit.mesh(octaGeo(), kit.mat(0x39e6ff, { emissive: 0x1a7a9a, emissiveIntensity: 0.6 })); m.scale.set(1, 1.35, 1); g.add(m); const sp = kit.sphere(0.035, kit.glow(0xffffff)); sp.position.set(0.08, 0.38, 0.06); g.add(sp); }
  }
  if (s !== 1) g.scale.setScalar(s);
  return g;
}

// ------------------------------------------------------------------ material pickups
class MatPickup extends Collectible {
  constructor(part, ctx, id) {
    super(part, ctx, { spinRate: 2.2, bobAmp: 0.08, radius: 0.65, centerY: 0.35 });
    this.mat = id; this.n = Math.max(1, Math.min(99, num(part, 'count', 1) | 0)); this.age = 0; this.sys = sys(ctx);
    this.magR = part.spawned ? 3.4 : 2.2;
  }
  update(dt, ctx) {
    this.age += dt;
    const p = ctx.player;
    if (!this.collected && p && !p.dead && this.age > 0.55 && !this.vel) {
      _v.set(p.pos.x - this.pos.x, p.pos.y + 0.7 - this.pos.y, p.pos.z - this.pos.z);
      const d = _v.length();
      if (d < this.magR && d > 0.05) { const sp = Math.min(d / dt, 6 + (this.magR - d) * 5); this.pos.addScaledVector(_v, (sp * dt) / d); this.setPose(this.pos, this.yaw); }
    }
    super.update(dt, ctx);
  }
  onCollect(ctx) {
    const S = sys(ctx); const c = this.pos.clone().setY(this.pos.y + 0.4);
    if (S) { S.add(this.mat, this.n, c); S.pickupFx(this.mat, c); } else sound(ctx, 'pickup', { pos: c });
  }
}
const matDefs = MAT_IDS.map((id) => ({
  id: 'satchel_' + id, category: 'items', label: MATERIALS[id].label, tier: id === 'gem' ? 1 : 0, tags: ['satchel', 'material', 'craft', 'resource', id],
  description: `Crafting material: ${MATERIALS[id].label}. Goes into your Satchel; spend it at a Satchel Bench to craft`,
  size: [0.8, 0.9, 0.8], scaleMode: 'none', props: { count: { type: 'number', label: 'How many', default: 1, min: 1, max: 99, step: 1 } },
  buildMesh: (part, kit) => {
    const root = kit.group(); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.18; spin.add(matMesh(kit, id, 1.15));
    const ring = kit.sparkleRing(0.36, MATERIALS[id].color); ring.position.y = 0.04; root.add(ring); root.add(spin); return root;
  },
  colliders: () => [sensorCyl(0.55, 0.9)],
  create: (part, ctx) => new MatPickup(part, ctx, id),
}));

// ------------------------------------------------------------------ gather nodes
const NODE = {
  wood: { label: 'Chopping Stump', verb: 'Chop', yields: [['wood', 2]], bonus: ['feather', 0.15] },
  stone: { label: 'Pebble Boulder', verb: 'Mine', yields: [['stone', 2]], bonus: ['gem', 0.08] },
  metal: { label: 'Scrap Heap', verb: 'Dig', yields: [['metal', 1]], bonus: ['spark', 0.25] },
  cloth: { label: 'Washing Line', verb: 'Pick', yields: [['cloth', 1]], bonus: ['feather', 0.2] },
  goo: { label: 'Goo Puddle', verb: 'Scoop', yields: [['goo', 1]], bonus: ['spark', 0.1] },
  spark: { label: 'Spark Crystal', verb: 'Tap', yields: [['spark', 1]], bonus: ['gem', 0.12] },
  feather: { label: 'Twig Nest', verb: 'Pick', yields: [['feather', 1]], bonus: ['wood', 0.4] },
  shell: { label: 'Clam Bed', verb: 'Dig', yields: [['shell', 1]], bonus: ['gem', 0.1] },
  bone: { label: 'Old Bone Pile', verb: 'Dig', yields: [['bone', 1]], bonus: ['stone', 0.3] },
  gem: { label: 'Geode', verb: 'Crack', yields: [['gem', 1]], bonus: ['stone', 0.6] },
};
function nodeMesh(kit, id) {
  const g = kit.group(); const body = kit.group(); body.name = 'nodeBody'; g.add(body);
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); body.add(m); return m; };
  switch (id) {
    case 'wood': { add(kit.cyl(0.55, 0.65, 0.7, WOOD, 14)); add(kit.cyl(0.5, 0.5, 0.04, 0xf0c88a, 14), 0, 0.7, 0); const r = add(kit.torus(0.3, 0.025, WOOD_L), 0, 0.71, 0); r.rotation.x = Math.PI / 2; for (const a of [0.4, 2.6, 4.4]) { const root = add(kit.blob(0.16, WOOD_D, undefined, 2, 0.6, 0.9), Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6); root.rotation.y = -a; } const ax = kit.group(); ax.name = 'nodeTool'; ax.position.set(0.1, 0.72, 0.05); ax.rotation.z = -0.5; const h = kit.cyl(0.035, 0.035, 0.7, WOOD_L, 6); ax.add(h); const bl = kit.box(0.3, 0.18, 0.05, 0xb8c0cc); bl.position.set(0.12, 0.52, 0); ax.add(bl); body.add(ax); break; }
    case 'stone': { add(kit.blob(0.75, 0xa8b0bc, undefined, 1.2, 0.8, 1)); add(kit.blob(0.35, 0x8d96a3, undefined, 1, 0.8, 1), 0.7, 0, 0.4); add(kit.blob(0.25, 0xc4cbd6, undefined, 1, 0.8, 1), -0.6, 0, 0.5); add(kit.box(0.4, 0.05, 0.05, 0x5a6270), 0.1, 0.9, 0.62).rotation.z = 0.5; break; }
    case 'metal': { for (let i = 0; i < 7; i++) { const a = i * 2.3; const m = add(kit.box(0.35 + (i % 3) * 0.12, 0.12, 0.3, [0x8fa6c4, 0x6b7a90, 0xb8c0cc][i % 3]), Math.cos(a) * 0.35, (i % 4) * 0.13, Math.sin(a) * 0.3); m.rotation.set(i * 0.3, a, i * 0.2); } add(kit.cyl(0.22, 0.22, 0.1, 0x8fa6c4, 6), 0, 0.5, 0).rotation.x = 1.2; const gr = add(kit.torus(0.16, 0.05, 0x6b7a90), 0.3, 0.2, -0.2); gr.rotation.x = 0.6; break; }
    case 'cloth': { for (const sx of [-1, 1]) { add(kit.cyl(0.05, 0.06, 1.7, WOOD_D, 8), sx * 1, 0, 0); } const rope = add(kit.cyl(0.015, 0.015, 2, 0xe8d6a8, 4), 0, 1.6, 0); rope.rotation.z = Math.PI / 2; for (const [x, c] of [[-0.55, 0xe8577a], [0, 0x4d8dff], [0.5, 0xffd23f]]) { const s = add(kit.box(0.34, 0.42, 0.03, c), x, 1.16, 0); s.name = 'nodeFlap'; } break; }
    case 'goo': { add(kit.blob(0.7, kit.mat(0x7ee05a, { emissive: 0x2a6a1a, emissiveIntensity: 0.35 }), undefined, 1, 0.18, 1)); for (const [x, z, r] of [[0.2, 0.1, 0.12], [-0.25, -0.15, 0.09], [0.05, -0.3, 0.07]]) { const b = add(kit.sphere(r, kit.mat(0xb8ff9a, { transparent: true, opacity: 0.8 })), x, 0.18, z); b.name = 'nodeBubble'; } break; }
    case 'spark': { add(kit.blob(0.45, 0x5a4a8a, undefined, 1.2, 0.5, 1)); for (const [x, z, h, a] of [[0, 0, 1.1, 0], [0.25, 0.1, 0.7, 0.4], [-0.22, 0.12, 0.8, -0.35], [0.05, -0.25, 0.6, 0.25]]) { const c = add(kit.cone(0.16, h, kit.glow(0xffd23f), 6), x, 0.15, z); c.rotation.z = a; } break; }
    case 'feather': { add(kit.torus(0.42, 0.16, WOOD_L)).rotation.x = Math.PI / 2; for (let i = 0; i < 8; i++) { const t = add(kit.cyl(0.02, 0.02, 0.6, WOOD_D, 4), Math.cos(i) * 0.45, 0.18, Math.sin(i) * 0.45); t.rotation.set(1.3, i * 0.8, 0.4); } for (const [x, c] of [[-0.12, 0xffffff], [0.12, 0x9fd8ff]]) add(kit.blob(0.1, c, undefined, 1, 1.25, 1), x, 0.12, 0); const f = add(kit.blob(0.07, 0x9fd8ff, undefined, 1, 0.3, 3), 0.3, 0.42, 0); f.rotation.x = -0.6; break; }
    case 'shell': { add(kit.blob(0.8, 0xf2d98d, undefined, 1, 0.15, 1)); for (const [x, z, a] of [[0.2, 0.1, 0.3], [-0.3, 0.2, -0.6], [0.05, -0.35, 1.4]]) { const s = add(kit.blob(0.2, 0xffa58a, undefined, 1, 0.45, 0.8), x, 0.1, z); s.rotation.y = a; } break; }
    case 'bone': { add(kit.blob(0.6, 0xd9c79a, undefined, 1, 0.25, 1)); for (let i = 0; i < 5; i++) { const b = add(kit.cyl(0.05, 0.05, 0.6, 0xefe6cf, 6), Math.cos(i * 1.3) * 0.25, 0.18 + i * 0.05, Math.sin(i * 1.3) * 0.2); b.rotation.set(Math.PI / 2, i * 1.1, 0.2); } const sk = add(kit.sphere(0.2, 0xefe6cf), -0.3, 0.1, 0.25); sk.scale.set(1, 0.85, 1.1); break; }
    case 'gem': default: { add(kit.blob(0.55, 0x8d7a6a, undefined, 1, 0.8, 1)); const cut = add(kit.blob(0.38, 0x2a1a3a, undefined, 1, 0.8, 0.3), 0, 0.12, 0.4); cut.scale.z = 0.25; for (const [x, y, s] of [[0, 0.5, 1], [0.15, 0.3, 0.7], [-0.15, 0.35, 0.8]]) { const c = add(kit.mesh(octaGeo(), kit.mat(0x39e6ff, { emissive: 0x1a7a9a, emissiveIntensity: 0.7 })), x, y, 0.42); c.scale.setScalar(s * 0.8); } }
  }
  return g;
}
class GatherNode extends Mech {
  constructor(part, ctx, id) {
    super(part, ctx);
    this.mat = id; this.N = NODE[id]; this.sys = sys(ctx); this.poundable = true; this.breakable = false;
    this.maxHits = Math.max(1, num(part, 'hits', 3) | 0); this.hits = this.maxHits; this.regrow = Math.max(0, num(part, 'regrow', 25));
    this.body3 = this.object3D.getObjectByName('nodeBody') || this.object3D; this.tool = this.object3D.getObjectByName('nodeTool');
    this.bubbles = []; this.object3D.traverse((o) => { if (o.name === 'nodeBubble' || o.name === 'nodeFlap') this.bubbles.push(o); });
    this.wob = 0; this.cd = 0; this.down = 0; this._sw = null; this._hint = -9;
  }
  center() { return this.pos.clone().setY(this.pos.y + 0.7); }
  gather(byPlayer = true) {
    if (this.down > 0 || this.cd > 0) return false;
    const S = this.sys = sys(this.ctx); if (!S) return false;
    this.cd = 0.15; this.wob = 1; this.hits--;
    const c = this.center();
    const list = this.N.yields.map(([m, n]) => [m, n]);
    if (Math.random() < this.N.bonus[1]) list.push([this.N.bonus[0], 1]);
    S.dropAt(c, list, 1.8);
    burst(this.ctx, 'debris', c, { count: 6, color: MATERIALS[this.mat].color, size: 0.6 }); burst(this.ctx, 'dust', this.pos.clone(), { count: 4 });
    sound(this.ctx, this.mat === 'wood' ? 'kick' : this.mat === 'goo' ? 'splash' : this.mat === 'cloth' || this.mat === 'feather' ? 'whoosh' : 'clang', { pos: c, pitch: 1.1 + Math.random() * 0.3, volume: 0.7 });
    if (this.hits <= 0) {
      this.down = this.regrow > 0 ? this.regrow : Infinity; this.hits = this.maxHits;
      burst(this.ctx, 'poof', c, { count: 10 }); sound(this.ctx, 'crumble', { pos: c, pitch: 1.2 });
    }
    return true;
  }
  onHit(hit) { if (!hit) return false; return this.gather(true); }
  onProjectileHit(pr, info) { if (this.down > 0) return 'pass'; this.gather(true); return true; }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) this.sys = sys(ctx);
    if (this.cd > 0) this.cd -= dt;
    if (this.down > 0) {
      this.down -= dt;
      const k = this.down === Infinity ? 0.35 : Math.max(0.35, 1 - this.down / Math.max(0.01, this.regrow));
      this.body3.scale.setScalar(k);
      if (this.down <= 0) { this.body3.scale.setScalar(1); burst(ctx, 'sparkle', this.center(), { count: 10, color: MATERIALS[this.mat].color }); sound(ctx, 'pickup', { pos: this.pos, pitch: 1.6, volume: 0.4 }); }
      return;
    }
    if (this.wob > 0) { this.wob = Math.max(0, this.wob - dt * 3); const s = this.wob; this.body3.scale.set(1 + s * 0.12, 1 - s * 0.15, 1 + s * 0.12); this.body3.rotation.z = Math.sin(s * 20) * s * 0.08; if (this.tool) this.tool.rotation.z = -0.5 - Math.sin(s * Math.PI) * 0.9; }
    for (let i = 0; i < this.bubbles.length; i++) { const b = this.bubbles[i]; if (b.name === 'nodeBubble') b.scale.setScalar(0.8 + Math.abs(Math.sin(this.t * 1.7 + i * 2)) * 0.4); else b.rotation.y = Math.sin(this.t * 2 + i) * 0.3; }
    const p = ctx.player; if (!p || p.dead || p.mounted) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d2 = dx * dx + dz * dz, R = 1.9 * Math.max(1, this.scale.x);
    if (d2 > (R + 1) * (R + 1) || Math.abs(p.pos.y - this.pos.y) > 2) return;
    // melee swings of any weapon chop / mine it
    const sw = p.loadout?.swing;
    if (sw && sw !== this._sw && d2 < R * R) { const f = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)); if (f < 0.3) { this._sw = sw; this.gather(true); } }
    if (!sw) this._sw = null;
    if (d2 < R * R) {
      const S = this.sys; if (S && !S.bench.open) S.prompt(`${this.N.verb} the ${this.N.label}`);
      const a = ctx.input?.action;
      if (a?.pressed && !p.loadout?.carry?.item) { consumePress(ctx.input); this.gather(true); }
    }
  }
}
const nodeDefs = MAT_IDS.map((id) => ({
  id: 'satchel_node_' + id, category: 'items', label: NODE[id].label, tier: id === 'gem' ? 1 : 0, tags: ['satchel', 'gather', 'node', 'resource', 'material', id],
  description: `${NODE[id].verb} it for ${MATERIALS[id].label}: press action next to it, pound it, swing or shoot at it. It regrows after a while`,
  size: [1.6, 1.2, 1.6], scaleMode: 'uniform',
  props: { hits: { type: 'number', label: 'Hits per harvest', default: 3, min: 1, max: 20, step: 1 }, regrow: { type: 'number', label: 'Regrow after (s, 0 = never)', default: 25, min: 0, max: 300, step: 5 } },
  buildMesh: (part, kit) => nodeMesh(kit, id),
  colliders: () => [box(1.1, id === 'goo' || id === 'shell' || id === 'bone' ? 0.25 : id === 'cloth' ? 0.3 : 0.9, 1.1)],
  create: (part, ctx) => new GatherNode(part, ctx, id),
}));

// ------------------------------------------------------------------ crafting bench
class Bench extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.sys = sys(ctx); this.hamT = 0; this.shkT = 0;
    this.ham = this.object3D.getObjectByName('benchHammer'); this.body3 = this.object3D.getObjectByName('benchBody') || this.object3D;
    this.lamp = this.object3D.getObjectByName('benchLamp');
  }
  hammer() { this.hamT = 0.5; }
  shake() { this.shkT = 0.3; }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) this.sys = sys(ctx);
    const S = this.sys; if (!S) return;
    if (this.hamT > 0) { this.hamT -= dt; const k = Math.max(0, this.hamT) / 0.5; if (this.ham) this.ham.rotation.z = -0.3 - Math.sin(k * Math.PI * 3) * 0.9 * k; }
    if (this.shkT > 0) { this.shkT -= dt; this.body3.position.x = Math.sin(this.shkT * 70) * this.shkT * 0.15; } else if (this.body3.position.x) this.body3.position.x = 0;
    if (this.lamp) this.lamp.scale.setScalar(1 + Math.sin(this.t * 3) * 0.08);
    const l = this.playerLocal(); const p = this.player; if (!l || !p || p.dead) return;
    const near = Math.abs(l.x) < 2.2 && l.z > -0.4 && l.z < 2.8 && Math.abs(l.y) < 1.6;
    if (!near || S.bench.open) return;
    S.benchNear(this);
    if (ctx.input?.action?.pressed && !p.loadout?.carry?.item && !p.mounted) { if (S.openBench(this)) lockInput(ctx.input); }
  }
}
const bench = {
  id: 'satchel_bench', category: 'items', label: 'Satchel Bench', tier: 0, tags: ['satchel', 'craft', 'crafting', 'bench', 'workshop', 'recipe', 'bricks', 'traps', 'potion'],
  description: 'Crafting bench: press action in front of it to turn Satchel materials into bricks, ammo, treats, traps, potions and gadgets. Switches the Satchel on for this level',
  size: [2.6, 2.6, 1.4], scaleMode: 'none', props: { title: { type: 'text', label: 'Name on the sign', default: 'Satchel Bench' } },
  palette: [
    { key: 'wood', label: 'Wood', design: '#c48a52', shades: ['#6b4122', '#8a5a2e', '#9a6234', '#b8743a', '#d29a5e', '#d2a066', '#f0c88a', '#d9663a'] },
    { key: 'metal', label: 'Metal', design: '#a8b0bc', shades: ['#6b7a90', '#8fa6c4', '#d8dee8'] },
    { key: 'paper', label: 'Sign', design: '#f3e3c0', shades: ['#ffffff'] },
    { key: 'handles', label: 'Handles', design: '#e8577a', shades: [] },
    { key: 'gem', label: 'Gem', design: '#39e6ff', shades: [] },
  ],
  paletteKeeps: ['#fff6c0', '#ffe27a', '#ffd23f'], // the lamp and the brass
  buildMesh: (part, kit) => {
    const g = kit.group(); const b = kit.group(); b.name = 'benchBody'; g.add(b);
    const A = (m, x, y, z) => { m.position.set(x, y, z); b.add(m); return m; };
    A(kit.roundedBox(2.5, 0.16, 1.2, 0.04, WOOD_L), 0, 0.9, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) A(kit.box(0.16, 0.9, 0.16, WOOD_D), sx * 1.1, 0, sz * 0.45);
    A(kit.box(2.3, 0.08, 1, WOOD), 0, 0.28, 0);
    for (let i = 0; i < 3; i++) A(kit.roundedBox(0.5, 0.3, 0.4, 0.05, [0xd9663a, 0xa8b0bc, 0xc48a52][i]), -0.75 + i * 0.6, 0.36, 0);
    // pegboard + tools
    A(kit.box(2.5, 1.3, 0.08, 0xd2a066), 0, 1.06, -0.58);
    for (let i = 0; i < 12; i++) { const h = A(kit.cyl(0.025, 0.025, 0.02, 0x6b4122, 6), -1.05 + (i % 6) * 0.42, 1.3 + Math.floor(i / 6) * 0.6, -0.53); h.rotation.x = Math.PI / 2; }
    const saw = A(kit.box(0.6, 0.2, 0.02, 0xd8dee8), -0.7, 1.6, -0.52); saw.rotation.z = 0.15; A(kit.box(0.16, 0.22, 0.05, 0xe8577a), -1.05, 1.58, -0.52);
    const wr = A(kit.box(0.08, 0.5, 0.03, 0x8fa6c4), 0.2, 1.4, -0.52); wr.rotation.z = -0.3;
    const sc = A(kit.cyl(0.03, 0.03, 0.4, 0xffd23f, 6), 0.6, 1.4, -0.52); sc.rotation.z = 0.4;
    // sign
    A(kit.roundedBox(1.5, 0.45, 0.1, 0.05, 0xf3e3c0), 0, 2.2, -0.56);
    const bag = A(kit.blob(0.16, 0xb8743a, undefined, 1.1, 1, 0.8), -0.45, 2.24, -0.48);
    for (const [x, c] of [[0.05, 0xd9663a], [0.35, 0x39e6ff]]) { const s = A(kit.sphere(0.1, c), x, 2.27, -0.5); s.scale.z = 0.5; }
    const lamp = A(kit.sphere(0.12, kit.glow(0xffe27a)), 0.95, 2.05, -0.4); lamp.name = 'benchLamp';
    // vice + hammer + output tray (front)
    A(kit.box(0.3, 0.25, 0.3, 0x6b7a90), 1, 1.06, 0.3); A(kit.box(0.34, 0.06, 0.1, 0x8fa6c4), 1, 1.31, 0.3);
    const ham = kit.group(); ham.name = 'benchHammer'; ham.position.set(0.35, 1.08, 0.2); ham.rotation.z = -0.3;
    const hh = kit.cyl(0.035, 0.035, 0.5, WOOD_L, 6); hh.rotation.z = Math.PI / 2; hh.position.x = 0.25; ham.add(hh);
    const hd = kit.box(0.12, 0.2, 0.12, 0x6b7a90); hd.position.set(0.5, -0.02, 0); ham.add(hd); b.add(ham);
    A(kit.roundedBox(0.8, 0.08, 0.45, 0.03, 0x8a5a2e), -0.35, 1.06, 0.32);
    A(kit.box(0.84, 0.06, 0.05, WOOD_D), -0.35, 1.12, 0.55);
    for (const [x, id] of [[-0.6, 'wood'], [-0.35, 'gem'], [-0.12, 'spark']]) { const m = matMesh(kit, id, 0.55); m.position.set(x, 1.13, 0.3); b.add(m); }
    // satchel hanging on the side
    const sat = A(kit.roundedBox(0.4, 0.42, 0.22, 0.08, 0xb8743a), 1.34, 0.42, 0.1); sat.rotation.y = Math.PI / 2;
    A(kit.roundedBox(0.42, 0.14, 0.24, 0.05, 0xd29a5e), 1.34, 0.76, 0.1).rotation.y = Math.PI / 2;
    A(kit.sphere(0.05, 0xffd23f), 1.46, 0.7, 0.1);
    return g;
  },
  colliders: () => [box(2.5, 1.06, 1.2), box(2.5, 1.4, 0.12, [0, 1.06, -0.58])],
  create: (part, ctx) => new Bench(part, ctx),
};

// ------------------------------------------------------------------ brick stack pickup
class BrickStack extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.08, radius: 0.7, centerY: 0.4 }); this.n = Math.max(1, Math.min(99, num(part, 'count', 5) | 0)); sys(ctx); }
  onCollect(ctx) { const S = sys(ctx); const c = this.pos.clone().setY(this.pos.y + 0.5); S?.add('brick', this.n, c); S?.flash(`+${this.n} bricks`); burst(ctx, 'sparkle', c, { count: 14, color: 0xd9663a }); sound(ctx, 'coin', { pos: c, pitch: 0.9 }); }
}
const brickStack = {
  id: 'satchel_brick_stack', category: 'items', label: 'Brick Stack', tier: 0, tags: ['satchel', 'brick', 'bricks', 'build', 'wand', 'making'],
  description: 'Pickup: adds bricks to your Satchel (the Wand of Making spends them)', size: [0.9, 0.9, 0.9], scaleMode: 'none',
  props: { count: { type: 'number', label: 'Bricks', default: 5, min: 1, max: 99, step: 1 } },
  buildMesh: (part, kit) => {
    const root = kit.group(); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.12;
    for (const [x, y, z, r] of [[-0.14, 0, 0, 0], [0.14, 0, 0, 0], [0, 0.18, 0, Math.PI / 2], [0, 0.36, 0, 0.3]]) { const b = kit.roundedBox(0.26, 0.16, 0.5, 0.03, 0xd9663a); b.position.set(x, y, z); b.rotation.y = r; spin.add(b); }
    root.add(spin); const ring = kit.sparkleRing(0.42, 0xd9663a); ring.position.y = 0.04; root.add(ring); return root;
  },
  colliders: () => [sensorCyl(0.55, 0.9)],
  create: (part, ctx) => new BrickStack(part, ctx),
};

// ------------------------------------------------------------------ tools
const wand = defineWeapon({
  id: 'making_wand', label: 'Wand of Making', kind: 'tool', fireRate: 5, color: 0x8ff2ff, tier: 1, aimAssist: 0,
  tags: ['wand', 'making', 'build', 'builder', 'tool', 'brick', 'satchel'],
  description: 'Build tool: Aim picks one of 8 pieces (block, ramp, plank bridge, stairs, bounce pad, step platform, wall, camp torch), Attack builds it where the ghost shows (spends bricks), Crouch + Attack takes your piece apart',
  onUse: (player, ctx) => { sys(ctx)?.making.use(player); },
  passive: (player, ctx) => { if (!ctx.satchel || ctx.satchel.disposed) sys(ctx); },
  buildMesh: (kit) => {
    const g = kit.group();
    const sh = kit.cyl(0.035, 0.045, 0.62, WOOD_L, 8); g.add(sh);
    const grip = kit.cyl(0.05, 0.05, 0.18, 0xe8577a, 8); grip.position.y = 0.04; g.add(grip);
    const cube = kit.roundedBox(0.16, 0.16, 0.16, 0.03, 0xd9663a); cube.position.y = 0.64; cube.rotation.set(0.6, 0.6, 0); g.add(cube);
    const ring = kit.torus(0.14, 0.018, kit.glow(0x8ff2ff)); ring.position.y = 0.58; ring.rotation.x = Math.PI / 2; g.add(ring);
    const st = kit.sphere(0.04, kit.glow(0xffffff)); st.position.set(0.1, 0.84, 0); g.add(st);
    return g;
  },
});
const trapKit = defineWeapon({
  id: 'making_trap_kit', label: 'Trap Kit', kind: 'tool', fireRate: 4, color: 0xff4fa0, tier: 1, aimAssist: 0,
  tags: ['trap', 'trap kit', 'gadget', 'tool', 'making', 'satchel'],
  description: 'Places your crafted gadgets (spring trap, rope snare, decoy toy, spike mat, bubble wall, boom berry): Aim picks, Attack places, Crouch + Attack picks up',
  onUse: (player, ctx) => { sys(ctx)?.making.use(player); },
  passive: (player, ctx) => { if (!ctx.satchel || ctx.satchel.disposed) sys(ctx); },
  buildMesh: (kit) => {
    const g = kit.group();
    const bx = kit.roundedBox(0.36, 0.22, 0.2, 0.04, 0xe8394a); bx.position.y = 0.06; g.add(bx);
    const lid = kit.box(0.38, 0.04, 0.22, 0xb82a3a); lid.position.y = 0.27; g.add(lid);
    const h = kit.torus(0.07, 0.018, 0x3a3f52); h.position.y = 0.3; g.add(h);
    const latch = kit.box(0.06, 0.06, 0.02, 0xffd23f); latch.position.set(0, 0.2, 0.11); g.add(latch);
    const spring = kit.torus(0.05, 0.012, 0xd8dee8); spring.position.set(0.12, 0.31, 0); spring.rotation.x = Math.PI / 2; g.add(spring);
    return g;
  },
});

// ------------------------------------------------------------------ showcase: Tinker's Workshop
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'sat' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const sign = (pos, text, yaw = 180) => add('signpost', pos, { yaw, props: { text } });
  // home island (top y = 1): start, gathering area, bench
  add('ground_slab', [0, 0, 0], { scale: [4, 1, 4] }); // 32 x 32, z -16..16
  add('start', [0, 1, 12], { yaw: 180 });
  sign([-3.5, 1, 10.5], '1. Gather! Press Action at nodes', 200);
  // gather nodes + crumble blocks (any hit breaks them)
  add('satchel_node_wood', [-10, 1, 9], { props: { hits: 3, regrow: 15 } });
  add('satchel_node_stone', [-11, 1, 3], { props: { hits: 3, regrow: 15 } });
  add('satchel_node_spark', [-9, 1, -3], { props: { hits: 2, regrow: 20 } });
  add('satchel_node_goo', [10, 1, 9], { props: { hits: 3, regrow: 20 } });
  add('satchel_node_cloth', [11, 1, 3], { props: { hits: 3, regrow: 20 } });
  add('satchel_node_metal', [9, 1, -3], { props: { hits: 3, regrow: 20 } });
  for (const [x, z] of [[-5, 4], [-6, 5], [5, 4]]) add('fun_crumble_meadow_chunk', [x, 1, z], { props: { breakBy: 'any', respawn: 20 } });
  add('fun_crumble_meadow_chunk', [-5.5, 2, 4.5], { props: { breakBy: 'any', respawn: 20 } });
  for (const [x, z] of [[6, 5], [5.5, 6.2]]) add('fun_crumble_realm_chunk', [x, 1, z], { props: { breakBy: 'any', respawn: 20 } });
  add('fun_crumble_tide_chunk', [-2, 1, 6], { props: { breakBy: 'any', respawn: 20 } });
  add('fun_crumble_fern_chunk', [2, 1, 6], { props: { breakBy: 'any', respawn: 25 } });
  // loose materials to show the pickups
  for (const [id, x, z] of [['wood', -1, 9], ['stone', 1, 9], ['gem', 0, 7.6], ['feather', -2.6, 8], ['shell', 2.6, 8]]) add('satchel_' + id, [x, 1, z]);
  // a few foes drop materials too
  add('enemy_walker', [-6, 1, -8], { props: { patrol: 3, speed: 1.5, chase: true } });
  add('enemy_walker', [6, 1, -8], { props: { patrol: 3, speed: 1.5, chase: true } });
  // workshop corner
  add('satchel_bench', [0, 1, -2], { yaw: 0 });
  sign([3.4, 1, -1], '2. Craft a wand + bricks', 200);
  add('satchel_brick_stack', [-2.6, 1, -0.4], { props: { count: 3 } });
  add('lamp_post', [-3.6, 1, -3]); add('lamp_post', [3.6, 1, -3]);
  // the far side: a chasm (no ground for 10 m), then a cliff with the goal star on top
  sign([-4, 1, -14], '3. Build a bridge!', 160);
  add('ground_slab', [0, 0, -36], { scale: [2, 1, 2] }); // 16 x 16, z -44..-28 (gap z -28..-16)
  add('block', [0, 1, -42], { scale: [8, 4, 2.5], props: { color: '#c9a77a', pattern: 'stone' } }); // cliff 16 x 4 x 5, top y = 5
  add('goal_star', [0, 5, -42]);
  add('satchel_node_bone', [-5, 1, -31], { props: { hits: 3, regrow: 30 } });
  add('satchel_node_feather', [5, 1, -31], { props: { hits: 3, regrow: 30 } });
  add('enemy_walker', [4, 1, -34], { props: { patrol: 4, speed: 1.5, chase: true } });
  add('gear_making_trap_kit', [-6, 1, -34]);
  sign([-6, 1, -31.5], 'Trap Kit: place traps', 180);
  for (const [x, z] of [[-13, 13], [13, 13], [-13, -12], [13, -12], [-7, -43], [7, -43]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-6, 12], [6, 12]]) add('flowers', [x, 1, z]);
  return {
    version: 1, name: "Tinker's Workshop: Gather, Craft, Build",
    settings: { sky: 'day', killY: -14, timeLimit: 0, gravity: 1,
      objectives: [{ type: 'reach_goal', label: 'Gather, craft a wand + bricks, build a bridge and reach the Goal Star' }], objectiveMode: 'all' },

    parts: P,
  };
}
let _sc = null;
export const satchelShowcase = () => (_sc ||= buildShowcase());

export default [...matDefs, ...nodeDefs, bench, brickStack, wand, trapKit, ...pieceDefs, ...gadgetDefs].filter(Boolean);
