// tide physics props (defineProp): powder keg (lit by fire / thrown hard -> boom), treasure chest (heavy carry),
// cannonball (carry into deck cannons), coconut, cargo barrel, crab pot, glass float.
import * as THREE from 'three';
import { defineProp } from '../../systems/api.js';
import { liveSet } from '../../parts/mech_util.js';
import { T, C, keg, chestMesh, barrel, ball } from './models.js';

const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const P = (spec) => defineProp({ franchise: 'tide', ...spec });
const spinWrap = (kit, obj, r) => { const spin = kit.group(obj); spin.name = 'spin'; spin.position.y = r; return kit.group(spin); }; // obj is centred

// powder keg: explodes when hit by fire/explosion, when thrown into something hard, or when its fuse (props.lit) runs out
function boom(prop, ctx) {
  if (prop._boomed) return; prop._boomed = true;
  const pos = prop.pos.clone().setY(prop.pos.y + 0.4);
  const byPlayer = prop.lastTouch === 'player' || prop.lastTouch === ctx.player;
  try { ctx.combat?.explode?.(pos, 2.8, { kind: 'explosion', damage: 3, owner: byPlayer ? ctx.player : null, from: byPlayer ? ctx.player : prop }); } catch (e) { console.error(e); }
  // chain to other kegs
  for (const e of ctx.world?.entitiesInRadius?.(pos, 3.2, (e) => e !== prop && e.rec?.id === 'tide_powder_keg' && !e._boomed) || []) { e.fuse = Math.min(e.fuse ?? 9, 0.25); e.lit = true; }
  for (const c of liveSet(ctx, 'tide_kegchain')) if (c.pos.distanceTo(pos) < 4) c.ignite?.(byPlayer ? ctx.player : null);
  try { prop.carriedBy?.loadout?.carry?.drop?.(); } catch (e) {}
  try { prop.destroy(); } catch (e) {}
}
const kegSpec = P({ id: 'tide_powder_keg', label: 'Powder Keg', description: 'Throw it, shoot it, light it: BOOM (chains to nearby kegs)', radius: 0.38, height: 0.8, mass: 1.6, bounce: 0.25, shape: 'box', carry: 'overhead', throwSpeed: 13, hit: { kind: 'explosion', damage: 3 },
  tier: 0, tags: ['bomb', 'barrel', 'explosive', 'tnt'], onImpact: (prop, info, ctx) => { if (info.speed > 9 && prop.lastTouch === 'player') boom(prop, ctx); },
  buildMesh: (kit) => keg(kit, 0.36, false) });
if (kegSpec) {
  kegSpec.props = { lit: { type: 'bool', label: 'Fuse lit', default: false }, fuse: { type: 'number', label: 'Fuse (s)', default: 3, min: 0.5, max: 10, step: 0.5 } };
  const base = kegSpec.create;
  kegSpec.create = (part, ctx) => {
    const e = base(part, ctx); if (!e) return e;
    e.lit = !!part.props?.lit; e.fuse = Number.isFinite(+part.props?.fuse) ? +part.props.fuse : 3; e.spark = e.object3D.getObjectByName('spark');
    const onHit = e.onHit.bind(e), update = e.update.bind(e);
    e.onHit = (hit, c = ctx) => { if (hit && (hit.kind === 'fire' || hit.kind === 'explosion' || hit.element === 'fire')) { e.lit = true; e.fuse = Math.min(e.fuse, 0.3); } return onHit(hit, c); };
    e.update = (dt, c = ctx) => {
      update(dt, c);
      if (!e.lit || e._boomed) return;
      e.fuse -= dt; if (e.spark) { e.spark.visible = true; e.spark.scale.setScalar(0.7 + (0.5 + 0.5 * Math.sin(e.fuse * 53)) * 0.8); }
      if (e.fuse < 1 && e.object3D) e.object3D.scale.setScalar(1 + Math.sin(e.fuse * 40) * 0.05);
      if (e.fuse <= 0) boom(e, c);
    };
    return e;
  };
}
export const powderKeg = kegSpec;

export const treasureChest = P({ id: 'tide_treasure_chest', label: 'Treasure Chest', description: 'Heavy loot chest: carry it overhead (deliver it, or set it on a pressure plate)', radius: 0.5, height: 0.75, mass: 3, bounce: 0.1, shape: 'box', carry: 'overhead', kickable: false, throwSpeed: 8,
  tier: 0, tags: ['treasure', 'loot', 'deliver', 'box'], buildMesh: (kit) => chestMesh(kit, 1.0) });
export const cannonballProp = P({ id: 'tide_cannonball_prop', label: 'Cannonball', description: 'Heavy iron ball: carry it into a Deck Cannon to load a big shot', radius: 0.3, mass: 2.4, bounce: 0.2, shape: 'ball', carry: 'hand', throwSpeed: 10, hit: { kind: 'blunt', damage: 2 },
  category: 'items', tier: 0, tags: ['ammo', 'ball', 'iron'], buildMesh: (kit) => spinWrap(kit, ball(kit, 0.3, C.iron), 0.3) });
export const coconut = P({ id: 'tide_coconut', label: 'Coconut', description: 'Light and bouncy: kick it or bonk a crab with it', radius: 0.22, mass: 0.5, bounce: 0.55, shape: 'ball', carry: 'hand', throwSpeed: 16, hit: { kind: 'ball', damage: 1 },
  category: 'items', tier: 0, tags: ['ball', 'fruit', 'palm'], buildMesh: (kit) => { const s = kit.group(ball(kit, 0.22, 0x7a5232)); for (let i = 0; i < 3; i++) { const d = ball(kit, 0.04, 0x3a2418); d.position.set(Math.cos(i * 2.1) * 0.08, 0.19, Math.sin(i * 2.1) * 0.08); s.add(d); } return spinWrap(kit, s, 0.22); } });
export const cargoBarrel = P({ id: 'tide_cargo_barrel', label: 'Cargo Barrel', description: 'A rolling bleached barrel', radius: 0.42, height: 0.95, mass: 1.4, bounce: 0.3, shape: 'oval', carry: 'overhead', throwSpeed: 11, hit: { kind: 'blunt', damage: 1 },
  category: 'items', tier: 0, tags: ['barrel', 'crate', 'cargo'], buildMesh: (kit) => barrel(kit, 0.4, 0.95, C.plank2) });
export const crabPot = P({ id: 'tide_crab_pot', label: 'Crab Pot', description: 'A slatted lobster-and-crab trap; stack it, throw it', radius: 0.4, mass: 1, bounce: 0.2, shape: 'box', carry: 'overhead', hit: { kind: 'blunt', damage: 1 },
  category: 'items', tier: 1, tags: ['crate', 'cage', 'box'], buildMesh: (kit) => { const F = T(kit); const g = kit.group(); for (const y of [0, 0.7]) { const b = F.panel(0.8, 0.1, 0.8, 'wood', 0.03); b.position.y = y; g.add(b); } for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) { const s = kit.box(0.06, 0.7, 0.06, C.darkwood); s.position.set(x * 0.36, 0.05, z * 0.36); g.add(s); } const buoy = kit.sphere(0.12, F.m('coral')); buoy.position.y = 0.8; g.add(buoy); return g; } });
export const glassFloat = P({ id: 'tide_glass_float', label: 'Glass Float', description: 'A netted glass fishing float: bobs on water, bounces on land', radius: 0.3, mass: 0.3, bounce: 0.7, shape: 'ball', carry: 'hand', gravityScale: 0.8,
  category: 'items', tier: 1, tags: ['ball', 'float', 'buoy'], buildMesh: (kit) => { const s = kit.group(ball(kit, 0.3, 0x7ff5e8, { transparent: true, opacity: 0.75, emissive: 0x0d5f73 })); for (let i = 0; i < 3; i++) { const r = kit.torus(0.3, 0.015, C.rope); r.geometry.translate(0, -0.315, 0); r.rotation.set(Math.PI / 2, 0, (i * Math.PI) / 3); r.rotation.y = (i * Math.PI) / 3; s.add(r); } return spinWrap(kit, s, 0.3); } });

export const PROPS = [powderKeg, treasureChest, cannonballProp, coconut, cargoBarrel, crabPot, glassFloat];
