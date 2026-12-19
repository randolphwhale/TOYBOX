// Starhopper collectibles (star-chip, energy cell, data core key, token, O2 canister, repair kit) + physics props.
import * as THREE from 'three';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { sensorCyl } from '../../collision/shapes.js';
import { defineProp } from '../../systems/api.js';
import { SF, chipMesh, glowMat, glassMat, at, rockLump, ringFlat, CYAN, ORANGE, RED, LIME, VIOLET } from './models.js';
import { refillO2 } from './mechs.js';

const _p = new THREE.Vector3();
const spinWrap = (kit, obj, y = 0.2) => { const s = kit.group(obj); s.name = 'spin'; s.position.y = y; return kit.group(s); };
class Item extends Collectible {
  constructor(part, ctx, fx) { super(part, ctx, { spinRate: fx.spin ?? 2.6, bobAmp: 0.12, radius: fx.radius ?? 0.5, centerY: fx.cy ?? 0.5 }); this.fx = fx; }
  onCollect(ctx) {
    const p = toWorld(this, 0, this.centerY, 0, _p);
    try { this.fx.give(ctx, this); } catch (e) { console.error(e); }
    sound(ctx, this.fx.sfx || 'coin', { pos: p }); burst(ctx, 'sparkle', p, { count: this.fx.count ?? 8, color: this.fx.color ?? CYAN });
    if (this.fx.ring) burst(ctx, 'ring', p, { color: this.fx.color, size: 1.2 });
  }
}
const I = (id, label, description, size, buildMesh, fx, o = {}) => ({
  id: 'star_' + id, category: 'items', label, description, size, scaleMode: 'none', tier: o.tier ?? 0, tags: ['star', 'space', 'pickup', ...(o.tags || [])], props: o.props || {},
  buildMesh, colliders: () => [sensorCyl(fx.radius ?? 0.5, (fx.cy ?? 0.5) * 2 + 0.3)], create: (part, ctx) => new Item(part, ctx, fx),
});
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };

export const ITEMS = [
  I('chip', 'Star-Chip', 'Starhopper currency chip (counts as a coin)', [0.9, 1, 0.9], (part, kit) => spinWrap(kit, chipMesh(kit, 0.32)), { give: (ctx) => ctx.game?.addCoins?.(1), color: CYAN }, { tags: ['coin', 'money'] }),
  I('mega_chip', 'Mega Star-Chip', 'Big glowing chip worth 10', [1.4, 1.6, 1.4], (part, kit) => spinWrap(kit, chipMesh(kit, 0.55, ORANGE), 0.3), { give: (ctx) => ctx.game?.addCoins?.(10), color: ORANGE, radius: 0.7, cy: 0.8, ring: true, count: 16 }, { tags: ['coin', 'big'] }),
  I('energy_cell', 'Energy Cell', 'Recharges your active blaster (+ammo) and mana', [0.8, 1.2, 0.8], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(0.4, 0.1, 0.4, 'navy', 0.04)); const c = kit.cyl(0.16, 0.16, 0.5, kit.mat(LIME, { emissive: LIME, emissiveIntensity: 0.7, transparent: true, opacity: 0.85 }), 12); at(c, 0, 0.1, 0); g.add(c); g.add(at(F.panel(0.4, 0.1, 0.4, 'navy', 0.04), 0, 0.6, 0)); g.add(at(kit.cyl(0.06, 0.06, 0.08, F.m('metal'), 8), 0, 0.7, 0));
    return spinWrap(kit, g, 0.15);
  }, { give: (ctx) => { const eq = ctx.equipment; const a = eq?.active; if (a && Number.isFinite(eq.ammo?.(a))) eq.addAmmo?.(a, 15); const s = ctx.spells; if (s) { s.mana = Math.min(s.maxMana ?? 100, (s.mana ?? 0) + 40); try { ctx.events?.emit('mana', { mana: s.mana, maxMana: s.maxMana }); } catch (e) {} } toast(ctx, 'Energy cell: ammo & mana up!'); }, color: LIME, sfx: 'powerup' }, { tags: ['ammo', 'mana', 'battery'] }),
  I('data_core', 'Data Core', 'Encrypted data core: works as a key for locks and doors', [0.9, 1.3, 0.9], (part, kit) => {
    const F = SF(kit); const g = kit.group(); const c = kit.box(0.42, 0.42, 0.42, kit.mat(VIOLET, { emissive: VIOLET, emissiveIntensity: 0.6 })); c.rotation.set(0.6, 0.6, 0); at(c, 0, 0.12, 0); g.add(c);
    const r = ringFlat(kit, 0.42, 0.04, F.m('accent')); at(r, 0, 0.4, 0); r.rotation.x = 0.5; g.add(r); return spinWrap(kit, g, 0.15);
  }, { give: (ctx) => { ctx.game?.addKey?.(); toast(ctx, 'Got a Data Core (key)!'); }, color: VIOLET, sfx: 'key', ring: true }, { tags: ['key', 'core'] }),
  I('token', 'Starhopper Token', 'Collectible franchise token: unlocks more Starhopper toys', [1, 1.4, 1], (part, kit) => {
    const F = SF(kit); const g = kit.group(); const d = kit.cyl(0.42, 0.42, 0.12, F.m('navy'), 24); d.geometry.rotateX(Math.PI / 2); at(d, 0, 0.42, 0); g.add(d);
    const rim = kit.torus(0.42, 0.05, F.m('accent')); at(rim, 0, -0.05, 0); g.add(rim);
    for (const z of [0.07, -0.07]) { const s = kit.star(0.24, 0.05, glowMat(kit, CYAN, 0.9)); at(s, 0, 0.2, z, 0, z > 0 ? 0 : Math.PI); g.add(s); }
    return spinWrap(kit, g, 0.2);
  }, { give: (ctx) => { const c = ctx.collection; let n = null; if (c?.addToken) n = c.addToken('star'); else if (c?.addTokens) n = c.addTokens('star', 1); toast(ctx, `Starhopper token!${n != null ? ' (' + n + ')' : ''}`); }, color: ORANGE, sfx: 'star', ring: true, count: 18, radius: 0.6, cy: 0.6 }, { tags: ['token', 'unlock', 'collectible'] }),
  I('o2_canister', 'O2 Canister', 'Refills your oxygen meter', [0.8, 1.2, 0.8], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(kit.capsule(0.2, 0.35, F.m('light'))); g.add(at(ringFlat(kit, 0.21, 0.04, F.m('glow')), 0, 0.3, 0)); g.add(at(kit.cyl(0.07, 0.07, 0.12, F.m('accent'), 8), 0, 0.72, 0)); return spinWrap(kit, g, 0.1);
  }, { give: (ctx) => refillO2(ctx, 1), color: 0xbff6ff, sfx: 'powerup' }, { tags: ['oxygen', 'o2', 'air'] }),
  I('repair_kit', 'Repair Kit', 'Heals a heart (and patches up your ship)', [0.9, 1.1, 0.9], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(0.6, 0.4, 0.3, 'light', 0.08)); g.add(at(kit.box(0.3, 0.08, 0.32, kit.mat(RED)), 0, 0.16, 0)); g.add(at(kit.box(0.08, 0.3, 0.32, kit.mat(RED)), 0, 0.05, 0)); g.add(at(F.trim(0.4, 0.06, 0.06, 'navy'), 0, 0.42, 0)); return spinWrap(kit, g, 0.15);
  }, { give: (ctx) => { ctx.game?.heal?.(1); const m = ctx.player?.mounted; if (m?.isCraft) m.hp = m.maxHull; toast(ctx, 'Repaired!'); }, color: RED, sfx: 'heal' }, { tags: ['heart', 'health', 'heal'] }),
].filter((d) => d.id !== 'star_token'); // star_token comes from _base/magic.js (shared token system registers first)

// ------------------------------------------------------------------ physics props
const fuelBoom = (prop, info, ctx) => { if (info.speed > 9 && !prop._boom) { prop._boom = true; try { ctx.combat?.explode?.(prop.pos.clone().setY(prop.pos.y + 0.4), 2.6, { kind: 'explosion', damage: 2, owner: prop.lastTouch === 'player' ? ctx.player : null }); } catch (e) {} prop.destroy?.(); } };
export const PROPS = [
  defineProp({ id: 'star_cargo_crate', franchise: 'star', label: 'Cargo Crate', description: 'Light cargo crate: carry it, throw it, stack it', category: 'items', shape: 'box', radius: 0.45, mass: 1.2, bounce: 0.2, carry: 'overhead', kickable: true, hit: { kind: 'blunt', damage: 1 }, tags: ['crate', 'box', 'throw'],
    buildMesh: (kit) => { const F = SF(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.45; const b = F.panel(0.9, 0.9, 0.9, 'accent', 0.1); b.position.y = -0.45; s.add(b); s.add(at(F.trim(0.94, 0.12, 0.94, 'navy'), 0, -0.1, 0)); s.add(at(F.glowStrip(0.5, 'glow', 0.05), 0, 0.15, 0.46)); return kit.group(s); } }),
  defineProp({ id: 'star_moon_rock', franchise: 'star', label: 'Moon Rock', description: 'Heavy rolling moon rock', category: 'items', shape: 'ball', radius: 0.45, mass: 3, bounce: 0.25, carry: 'overhead', hit: { kind: 'blunt', damage: 2 }, tags: ['rock', 'ball', 'heavy'],
    buildMesh: (kit) => { const s = kit.group(); s.name = 'spin'; s.position.y = 0.45; const r = rockLump(kit, 0.4, 'rock', 7); r.position.y = -0.42; s.add(r); return kit.group(s); } }),
  defineProp({ id: 'star_fuel_canister', franchise: 'star', label: 'Fuel Canister', description: 'Volatile canister: throw it hard and it explodes', category: 'items', shape: 'oval', radius: 0.35, mass: 1, bounce: 0.3, carry: 'overhead', hit: { kind: 'explosion', damage: 2 }, onImpact: fuelBoom, tags: ['bomb', 'explosive', 'throw'],
    buildMesh: (kit) => { const F = SF(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.35; const c = kit.capsule(0.28, 0.3, kit.mat(RED)); c.rotation.x = Math.PI / 2; c.position.set(0, -0.07, -0.43); s.add(c); s.add(at(ringFlat(kit, 0.29, 0.04, F.m('light')), 0, -0.07, 0, Math.PI / 2)); s.add(at(kit.box(0.2, 0.08, 0.04, glowMat(kit, 0xffd23f)), 0, 0.17, 0.1)); return kit.group(s); } }),
  defineProp({ id: 'star_astro_ball', franchise: 'star', label: 'Astro Ball', description: 'Super-bouncy zero-g play ball', shape: 'ball', radius: 0.4, mass: 0.4, bounce: 0.85, carry: 'overhead', kickable: true, gravityScale: 0.6, tags: ['ball', 'bouncy', 'sports'],
    buildMesh: (kit) => { const F = SF(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.4; const b = kit.sphere(0.4, F.m('hull')); b.position.y = -0.4; s.add(b); for (const r of [0, Math.PI / 2]) { const t = ringFlat(kit, 0.405, 0.035, glowMat(kit, CYAN)); t.rotation.set(Math.PI / 2, r, 0); s.add(t); } const e = ringFlat(kit, 0.405, 0.04, F.m('accent')); s.add(e); return kit.group(s); } }),
  defineProp({ id: 'star_drone_core', franchise: 'star', label: 'Drone Core', description: 'Glowing drone core: deliver it somewhere important', category: 'items', shape: 'oval', radius: 0.32, mass: 0.8, bounce: 0.35, carry: 'overhead', tags: ['core', 'deliver', 'battery'],
    buildMesh: (kit) => { const F = SF(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.32; const b = kit.blob(0.32, kit.mat(CYAN, { emissive: CYAN, emissiveIntensity: 0.6 }), undefined, 0.8, 0.8, 1.1); b.position.y = -0.26; s.add(b); for (const z of [-0.25, 0.25]) s.add(at(F.panel(0.42, 0.42, 0.08, 'navy', 0.04), 0, -0.21, z)); return kit.group(s); } }),
  defineProp({ id: 'star_ice_comet', franchise: 'star', label: 'Ice Comet Chunk', description: 'Slippery chunk of comet ice', category: 'items', shape: 'box', radius: 0.4, mass: 1.5, bounce: 0.15, roll: false, carry: 'overhead', hit: { kind: 'ice', damage: 1 }, tags: ['ice', 'block', 'throw'],
    buildMesh: (kit) => { const s = kit.group(); s.name = 'spin'; s.position.y = 0.4; const b = kit.roundedBox(0.8, 0.8, 0.8, 0.12, glassMat(kit, 0xbfefff, 0.75)); b.position.y = -0.4; s.add(b); const c = kit.box(0.4, 0.4, 0.4, kit.mat(0xffffff, { emissive: 0x9feaff, emissiveIntensity: 0.4 })); c.position.y = -0.2; s.add(c); return kit.group(s); } }),
].filter(Boolean);
