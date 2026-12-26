import {pickupFields} from '../systems/tuning.js';
// Stream D owns. Powerup pickups: bobbing, glowing collectibles that call ctx.player.givePowerup(id).
import * as THREE from 'three';
import { sensorCyl } from '../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../gfx/partkit.js';
import { spinProxy, bindInstance } from '../gfx/instancing.js';
import { pickedColour } from '../gfx/paletteShades.js';
import { bootsMesh, capeMesh, blowCapes, BOOTS_PALETTE, CAPE_PALETTE } from '../gfx/powerModels.js';

const EM = (c) => ({ emissive: new THREE.Color(c).multiplyScalar(0.25).getHex() });

const designs = {
  wings(kit) {
    const g = kit.group(kit.at(kit.sphere(0.22, 0x5ec8ff, EM(0x5ec8ff)), 0, 0.33, 0));
    for (const sx of [-1, 1]) {
      const wing = kit.group(); wing.position.set(sx * 0.16, 0.6, -0.02);
      for (let i = 0; i < 3; i++) { const f = kit.capsule(0.07, 0.32 - i * 0.07, 0xffffff); f.rotation.z = sx * (-1.0 - i * 0.35); f.position.set(sx * 0.05 * i, -i * 0.05, 0); wing.add(f); }
      g.add(wing);
    }
    return g;
  },
  boots(kit) {
    const g = kit.group(); g.rotation.y = -0.4;
    g.add(kit.at(kit.roundedBox(0.34, 0.12, 0.62, 0.05, 0xffffff), 0, 0.1, 0.06));
    g.add(kit.at(kit.roundedBox(0.32, 0.5, 0.32, 0.1, 0xff4d4d, EM(0xff4d4d)), 0, 0.2, -0.08));
    g.add(kit.at(kit.roundedBox(0.32, 0.2, 0.36, 0.09, 0xff4d4d, EM(0xff4d4d)), 0, 0.2, 0.17));
    g.add(kit.at(kit.roundedBox(0.36, 0.08, 0.36, 0.03, 0xffd23f), 0, 0.66, -0.08));
    const s = new THREE.Shape(); s.moveTo(0, 0.2); s.lineTo(0.08, 0.02); s.lineTo(0.02, 0.02); s.lineTo(0.06, -0.18); s.lineTo(-0.06, 0.04); s.lineTo(0, 0.04); s.closePath();
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.ShapeGeometry(s), kit.glow(0xffd23f, { side: THREE.DoubleSide })); b.position.set(sx * 0.165, 0.42, -0.08); b.rotation.y = sx * Math.PI / 2; g.add(b); }
    return g;
  },
  grow(kit) {
    const g = kit.group();
    const bean = kit.capsule(0.24, 0.22, 0x5cd65c, EM(0x5cd65c)); bean.position.y = 0.12; bean.scale.set(1, 1, 0.85); g.add(bean);
    for (const [x, z] of [[-0.06, 0.2], [0.08, 0.215]]) { const d = kit.sphere(0.035, 0xc8ffc8); d.position.set(x, 0.42, z); g.add(d); }
    g.add(kit.at(kit.cyl(0.03, 0.03, 0.14, 0x3a8f3a, 6), 0, 0.82, 0));
    for (const sx of [-1, 1]) { const leaf = kit.blob(0.11, 0x8ae25a, undefined, 1.6, 0.35, 0.9); leaf.position.set(sx * 0.13, 0.9, 0); leaf.rotation.z = sx * -0.5; g.add(leaf); }
    const arrow = new THREE.Shape(); arrow.moveTo(0, 0.13); arrow.lineTo(0.11, 0); arrow.lineTo(0.04, 0); arrow.lineTo(0.04, -0.11); arrow.lineTo(-0.04, -0.11); arrow.lineTo(-0.04, 0); arrow.lineTo(-0.11, 0); arrow.closePath();
    const a = new THREE.Mesh(new THREE.ShapeGeometry(arrow), kit.glow(0xffffff)); a.position.set(0, 0.38, 0.215); g.add(a);
    return g;
  },
  blaster(kit) {
    const g = kit.group();
    g.add(kit.at(kit.sphere(0.24, 0xff7a1f, EM(0xff7a1f)), 0, 0.22, 0));
    g.add(kit.at(kit.sphere(0.13, 0xffe066, { emissive: 0x806000 }), 0, 0.31, 0.12));
    const ring = kit.mesh(new THREE.TorusGeometry(0.33, 0.045, 8, 24), 0x5d6673); ring.position.y = 0.46; g.add(ring);
    const ring2 = ring.clone(); ring2.rotation.y = Math.PI / 2; g.add(ring2);
    for (const [x, s] of [[0, 1], [-0.1, 0.6], [0.11, 0.7]]) { const f = kit.cone(0.09 * s, 0.32 * s, 0xffb020, 8, { emissive: 0x803000 }); f.position.set(x, 0.62, 0); g.add(f); }
    return g;
  },
  starshine(kit) {
    const g = kit.group();
    const st = kit.star(0.38, 0.18, 0xffffff, { emissive: 0x404040 }); st.name = 'rainbow'; st.position.y = 0.06; g.add(st);
    const cols = [0xff4d4d, 0xff9a2e, 0xffd23f, 0x52d06a, 0x4d8dff, 0x9b6bff];
    cols.forEach((c, i) => { const a = (i / cols.length) * Math.PI * 2; const b = kit.mesh(new THREE.OctahedronGeometry(0.07), kit.glow(c)); b.position.set(Math.cos(a) * 0.5, 0.42 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.5); g.add(b); });
    return g;
  },
  cape(kit) {
    const g = kit.group();
    const geo = new THREE.CylinderGeometry(0.16, 0.42, 0.7, 16, 4, true, -Math.PI * 0.55, Math.PI * 1.1);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * 0.7 - 0.05 * Math.sin((y + 0.35) * 6)); }
    geo.computeVertexNormals(); geo.translate(0, 0.42, 0); geo.rotateY(Math.PI);
    g.add(kit.mesh(geo, kit.mat(0x9b6bff, { ...EM(0x9b6bff), side: THREE.DoubleSide })));
    g.add(kit.at(kit.torus(0.17, 0.04, 0xffd23f), 0, 0.68, 0, 0, Math.PI / 2));
    g.add(kit.at(kit.sphere(0.06, 0xff4d6d), 0, 0.73, 0.16));
    return g;
  },
};

// V1-11: pickups render as GPU instances shared per (world, power): item, halo ring and glow disc each follow a proxy node
// (gfx/instancing.js). The Prism Star keeps its own meshes (its rainbow material cycles per pickup).
function pickupProxy(part, ctx, power, color) {
  if(part.props?.$look)return null;
  if (power === 'starshine') return null;
  const v = spinProxy(ctx, 'pu:' + power, () => designsMesh(power, ctx.kit, color)); if (!v) return null;
  const halo = new THREE.Group(); halo.name = 'halo'; halo.position.y = 0.06; v.object3D.add(halo);
  const disc = new THREE.Group(); disc.position.y = 0.04; v.object3D.add(disc);
  const hs = [bindInstance(ctx.root, 'pu:halo:' + color, () => ctx.kit.sparkleRing(0.42, color), halo, { castShadow: false, ownsTemplate: true }),
    bindInstance(ctx.root, 'pu:disc:' + color, () => glowDisc(ctx.kit, color), disc, { castShadow: false, ownsTemplate: true })];
  const d = v.dispose; v.handles = hs;
  v.dispose = () => { d(); for (const h of hs) h?.dispose(); };
  return v;
}
const glowDisc = (kit, color) => new THREE.Mesh(new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2), kit.glow(color, { opacity: 0.35 }));
const designsMesh = (power, kit, color) => { const item = designs[power](kit); const spin = kit.group(item); spin.name = 'spin'; spin.position.y = 0.2; return kit.group(spin); };
class PickupEntity extends Collectible {
  get worn() { return false; } // how it looks on Lad: false = as in Build 42
  constructor(part, ctx, power, color, own = null) { const v = own ? null : pickupProxy(part, ctx, power, color); super(part, ctx, { spinRate: 1.8, bobAmp: 0.13, ...own, radius: 0.55, centerY: 0.6, ...(v ? { object3D: v.object3D } : {}) }); this._iv = v; this.power = power; this.color = color; this.rainbow = this.object3D.getObjectByName('rainbow'); if (this.rainbow) this.rainbow.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); }); this.sp = 0; }
  update(dt, ctx) {
    super.update(dt, ctx);
    if (this.rainbow) this.rainbow.traverse((o) => { if (o.isMesh) { o.material.color.setHSL((this.t * 0.6) % 1, 0.9, 0.6); o.material.emissive.setHSL((this.t * 0.6) % 1, 0.9, 0.25); } });
    const ring = this.halo || (this.halo = this.object3D.getObjectByName('halo')); if (ring) { ring.rotation.y += dt; ring.scale.setScalar(1 + Math.sin(this.t * 4) * 0.06); }
    this.sp += dt; if (!this.collected && this.sp > 0.6) { this.sp = 0; burst(ctx, 'sparkle', toWorld(this, 0, 0.6, 0), { count: 1, color: this.color, speed: 0.4 }); }
  }
  onCollect(ctx) {
    try { ctx.player?.givePowerup?.(this.power, { worn: this.worn }); } catch (e) { console.error(e); }
    const p = toWorld(this, 0, 0.6, 0);
    sound(ctx, 'powerup', { pos: p }); burst(ctx, 'sparkle', p, { count: 16, color: this.color }); burst(ctx, 'ring', p, { color: this.color, size: 1.2 });
  }
  dispose() { this._iv?.dispose(); if (this.rainbow) this.rainbow.traverse((o) => { if (o.isMesh) o.material.dispose(); }); }
}

const LIST = [
  ['wings', 'Wing Charm', 'Grants an extra jump in the air', 0x5ec8ff],
  ['boots', 'Zoom Boots', 'Run 1.5x faster for 15 seconds', 0xff4d4d],
  ['grow', 'Sprout Bean', 'Grow big: extra hit and smash bricks', 0x5cd65c],
  ['blaster', 'Ember Orb', 'Attack unarmed to throw fireballs. Hold Jump and fire while falling for one recoil hop per landing.', 0xff7a1f],
  ['starshine', 'Prism Star', '10 seconds of rainbow invincibility', 0xffe066],
  ['cape', 'Glide Cape', 'Hold jump while falling to glide', 0x9b6bff],
];

// The remade ones have no halo or disc. Lad wears what he picked up, in its own colours (play/player/ladpowers.js)
class RemadeEntity extends PickupEntity {
  constructor(part, ctx, r) { super(part, ctx, r.power, pickedColour(part.props?.$look?.palette?.[r.palette[0].key]) || r.color, { bobAmp: r.bob, spinRate: r.spin }); this.blows = r.power === 'cape'; }
  get worn() { return { palette: this.part.props?.$look?.palette || null }; }
  update(dt, ctx) { super.update(dt, ctx); if (this.blows && !this.collected) blowCapes(ctx.time ?? this.t); }
}
const REMADE = [
  { id: 'pu_zoom_boots', power: 'boots', label: 'Zoom Boots', description: 'For 15 seconds the world slows to a crawl and Lad runs super fast, so fast that he is hard to steer', color: 0xff4d4d, mesh: bootsMesh, palette: BOOTS_PALETTE, bob: 0.05, spin: 1.8, tags: ['run', 'fast', 'speed', 'shoes', 'slow', 'time'] },
  { id: 'pu_gilded_cape', power: 'cape', label: 'Gilded Cape', description: 'Hold jump while falling to glide', color: 0x9b6bff, mesh: capeMesh, palette: CAPE_PALETTE, bob: 0.04, spin: 1.57, tags: ['glide', 'fly', 'cloak'] },
];

export default [...LIST.map(([power, label, description, color]) => ({
  id: 'pu_' + power, category: 'powerups', label, description, size: [1, 1.2, 1], scaleMode:'uniform',scaleLimits:[.25,12],props:pickupFields(),
  buildMesh: (part, kit) => {
    const g = designsMesh(power, kit, color);
    const halo = kit.sparkleRing(0.42, color); halo.name = 'halo'; halo.position.y = 0.06;
    const disc = glowDisc(kit, color); disc.position.y = 0.04;
    g.add(halo, disc);
    return g;
  },
  colliders: () => [sensorCyl(0.55, 1.2)],
  create: (part, ctx) => new PickupEntity(part, ctx, power, color),
})), ...REMADE.map((r) => ({
  id: r.id, category: 'powerups', label: r.label, description: r.description, tags: r.tags, size: [1, 1.2, 1], scaleMode: 'uniform', scaleLimits: [0.25, 12], props: pickupFields(), palette: r.palette,
  buildMesh: (part) => r.mesh(part),
  colliders: () => [sensorCyl(0.55, 1.2)],
  create: (part, ctx) => new RemadeEntity(part, ctx, r),
}))];
