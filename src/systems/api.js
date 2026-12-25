// A reusable equipment stand, per area visit. Spawned drops default to one use.
function stockFields(){
  return {...pickupFields(),
    supplyCount:{type:'number',label:'Uses per visit',default:1,min:0,max:50,step:1,tip:'One works like a normal pickup. Zero gives unlimited refills. Reusable stands reset on area entry.'},
    refillTime:{type:'number',label:'Restock (s)',default:10,min:.5,max:300,step:.5,showIf:p=>p.props?.supplyCount!==1,tip:'Delay before the next copy appears. Leave the collection area to claim it again.'}
  };
}
import {number,pickupFields,propFields,ridingFields} from '../systems/tuning.js';
// Phase S0 (integrator). Data-driven content factories (PLAN2 section 3). Franchise streams call these at module level
// and put the RETURNED part defs into their franchise `defs` array (see CONTRACTS2.md).
//   defineWeapon(spec)     -> pickup part `gear_<id>` (category 'gear')            + weapon record  (getWeapon(id))
//   defineProjectile(spec) -> hidden part `<id>` (spawned by ctx.combat.fire(id))   + projectile record
//   defineSpell(spec)      -> pickup part `spell_<id>` (category 'spells')          + spell record   (getSpell(id))
//   defineSpellScroll(id)  -> pickup part `spell_scroll_<id>`: the successor's parchment scroll, for a spell that defineSpell() has made
//   defineProp(spec)       -> part `<id>` (category spec.category | 'sports' for balls/champ | 'items'), PhysProp entity
//   defineMount(spec)      -> part `<id>` (category 'mounts'), rideable Mount entity
//   defineCraft(spec)      -> part `<id>` (category 'vehicles', tags flying), rideable Craft entity
//   defineCostume(spec)    -> costume record (no part)
// Record buildMesh signature for all define* specs: buildMesh(kit, part) -> Object3D (local space, bottom-centre, front +Z).
// Bad specs never throw: they log an error and return null (the registry skips nulls) so one stream can't break the app.
// Entity internals live in the systems modules (props.js, mounts.js, flight.js, projectileKit.js, weapons.js, spells.js);
// their owners improve them in place without changing this file's signatures.
import { FRANCHISE_IDS } from '../core/constants.js';
import { sensorCyl } from '../collision/shapes.js';
import { PhysProp, propMesh } from './props.js';
import { Mount, mountMesh } from './mounts.js';
import { Craft, craftMesh } from './flight.js';
import { ProjectileEntity, projectileMesh } from './projectileKit.js';
import { GearPickup, gearPickupMesh, normalizeWeapon } from './weapons.js';
import { SpellPickup, SpellScroll, spellPickupMesh, spellMeta } from './spells.js';
import { scrollMesh, scrollPalette, scrollPicture } from '../gfx/scrollModels.js';

const R = { weapon: new Map(), projectile: new Map(), spell: new Map(), prop: new Map(), mount: new Map(), craft: new Map(), costume: new Map() };
const ID_RE = /^[a-z0-9_]+$/;

function check(kind, spec) {
  if (!spec || typeof spec !== 'object') { console.error(`[define${kind}] spec must be an object`); return false; }
  if (typeof spec.id !== 'string' || !ID_RE.test(spec.id)) { console.error(`[define${kind}] bad id ${JSON.stringify(spec.id)} (use lower_snake_case, e.g. star_pip_blaster)`); return false; }
  if (spec.franchise != null && !FRANCHISE_IDS.includes(spec.franchise)) console.warn(`[define${kind}] ${spec.id}: unknown franchise "${spec.franchise}"`);
  if (spec.buildMesh != null && typeof spec.buildMesh !== 'function') { console.error(`[define${kind}] ${spec.id}: buildMesh must be a function(kit, part)`); return false; }
  return true;
}
function store(map, kind, rec) {
  if (map.has(rec.id)) console.warn(`[define${kind}] duplicate id ${rec.id} (overwritten)`);
  map.set(rec.id, rec); return rec;
}
const n = (v, d, lo = -Infinity, hi = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);
const labelOf = (s) => (typeof s.label === 'string' && s.label ? s.label : s.id);
const meta = (s) => ({ franchise: s.franchise, tier: n(s.tier, 0, 0, 3), tags: Array.isArray(s.tags) ? s.tags : [],
  ...(s.palette && { palette: s.palette }), ...(s.paletteKeeps && { paletteKeeps: s.paletteKeeps }), ...(s.hideWash && { hideWash: true }), ...('inside' in s && { inside: s.inside }) }); // its main colours (gfx/paletteShades.js); its colours are in Appearance, so no colour wash

// ------------------------------------------------------------------ weapons
export function defineWeapon(spec) {
  if (!check('Weapon', spec)) return null;
  const rec = store(R.weapon, 'Weapon', normalizeWeapon({ ...spec, label: labelOf(spec) }));
  return {
    id: 'gear_' + rec.id, category: 'gear', label: rec.label, description: spec.description || `Pick up to equip the ${rec.label}`,
    size: [1, 1.3, 1], scaleMode: 'uniform', scaleLimits:[.25,12], props:stockFields(), ...meta(spec), weaponId: rec.id,
    buildMesh: (part, kit) => gearPickupMesh(rec, kit, part),
    colliders: () => [sensorCyl(0.55, 1.3)],
    create: (part, ctx) => new GearPickup(part, ctx, rec),
  };
}
// ------------------------------------------------------------------ projectiles
export function defineProjectile(spec) {
  if (!check('Projectile', spec)) return null;
  const hit = spec.hit && typeof spec.hit === 'object' ? spec.hit : {};
  const rec = store(R.projectile, 'Projectile', {
    ...spec, speed: n(spec.speed, 20, 0), gravity: n(spec.gravity, 0), radius: n(spec.radius, 0.2, 0.02, 3), life: n(spec.life, 2, 0.05, 30),
    hit: { kind: hit.kind || 'shot', damage: n(hit.damage, 1, 0), element: hit.element, knock: hit.knock },
    bounce: n(+spec.bounce, 0, 0, 20) | 0, pierce: n(+spec.pierce, 0, 0, 99) | 0, homing: n(+spec.homing, 0, 0, 30), splash: n(+spec.splash, 0, 0, 12),
  });
  return {
    id: rec.id, category: 'gear', label: labelOf(spec), hidden: true, size: [rec.radius * 2, rec.radius * 2, rec.radius * 2], scaleMode: 'uniform',scaleLimits:[.25,4],
    props:{flightSpeed:{type:'number',label:'Speed',default:rec.speed,min:0,max:150,step:.5},flightGravity:{type:'number',label:'Gravity',default:rec.gravity,min:0,max:120,step:.5},
      flightLife:{type:'number',label:'Lifetime (s)',default:rec.life,min:.05,max:30,step:.05},flightDamage:{type:'number',label:'Damage',default:rec.hit.damage,min:0,max:50,step:1}},...meta(spec),
    buildMesh: (part, kit) => projectileMesh(rec, kit, part),
    create: (part, ctx) => new ProjectileEntity(part, ctx, rec),
  };
}
// ------------------------------------------------------------------ spells
export function defineSpell(spec) {
  if (!check('Spell', spec)) return null;
  if (typeof spec.cast !== 'function') { console.error(`[defineSpell] ${spec.id}: cast(player, ctx, aim, level) is required`); return null; }
  const rec = store(R.spell, 'Spell', { ...spec, label: labelOf(spec), color: spec.color ?? 0xc58cff, glyph: spec.glyph || '*', mana: n(spec.mana, 20, 0, 100), cooldown: n(spec.cooldown, 1, 0, 120) });
  return {
    id: 'spell_' + rec.id, category: 'spells', label: rec.label, description: spec.description || `Spell card: adds ${rec.label} to your deck`,
    size: [1, 1.3, 1], scaleMode: 'uniform', scaleLimits:[.25,12], props:{...stockFields(),
      spellCount:number('Levels granted',1,1,3,1,'Give up to three levels of this spell in one pickup.'),
      manaGift:number('Bonus mana',0,0,300,5,'Restore mana when the spell is learned.'),
      revealCard:{type:'select',label:'Card face',default:'full',options:['full','school','mystery'],tip:'Conceal the spell until it is collected.'}
    }, ...meta(spec), spellId: rec.id,
    buildMesh: (part, kit) => spellPickupMesh(rec, kit, part),
    colliders: () => [sensorCyl(0.55, 1.3)],
    create: (part, ctx) => new SpellPickup(part, ctx, rec),
  };
}
// The remade pickup (systems/pieceEra.js). The spell itself is the same one; only what lies in the level is new
export function defineSpellScroll(id, more = {}) {
  const rec = R.spell.get(id); if (!rec) { console.error(`[defineSpellScroll] no spell "${id}"`); return null; }
  const { school } = spellMeta(rec), stock = stockFields();
  return {
    id: 'spell_scroll_' + id, category: 'spells', label: rec.label, description: `Spell scroll: adds ${rec.label} to your spells`,
    size: [1, 1.3, 1], scaleMode: 'uniform', scaleLimits: [.25, 12], props: { ...stock,
      spellCount: number('Levels granted', 1, 1, 3, 1, 'Give up to three levels of this spell in one pickup.'),
      manaGift: number('Bonus mana', 0, 0, 300, 5, 'Restore mana when the spell is learned.'),
      revealCard: { type: 'select', label: 'What it shows', default: 'full', options: [{ value: 'full', label: 'The spell' }, { value: 'school', label: 'Only its school' }, { value: 'mystery', label: 'A question mark' }], tip: 'A scroll can keep its spell a secret until it is picked up.' },
    }, ...meta({ ...rec, palette: scrollPalette(school), hideWash: true }), ...more, spellId: id,
    buildMesh: (part) => scrollMesh(rec, school, part),
    thumbnail: (_, part) => scrollPicture(rec, school, part),
    colliders: () => [sensorCyl(0.55, 1.3)],
    create: (part, ctx) => new SpellScroll(part, ctx, rec),
  };
}
// ------------------------------------------------------------------ props
export function defineProp(spec) {
  if (!check('Prop', spec)) return null;
  const shape = pick(spec.shape, ['ball', 'box', 'oval'], 'ball');
  const radius = n(spec.radius, 0.4, 0.08, 3);
  const rec = store(R.prop, 'Prop', {
    ...spec, label: labelOf(spec), shape, radius, height: n(spec.height, shape === 'ball' ? radius * 2 : radius * 2), mass: n(spec.mass, 1, 0.2, 8), bounce: n(spec.bounce, 0.4, 0, 0.9),
    roll: spec.roll ?? shape === 'ball', carry: spec.carry === 'overhead' ? 'front' : pick(spec.carry, ['front', 'hand', 'none'], 'front'), kickable: spec.kickable ?? true,
    throwSpeed: n(spec.throwSpeed, 14, 0, 60), hit: { kind: spec.hit?.kind || 'ball', damage: n(spec.hit?.damage, 1, 0) }, gravityScale: n(spec.gravityScale, 1, 0, 3),
  });
  const s = rec.radius * 2;
  return {
    id: rec.id, category: spec.category || (shape === 'ball' || spec.franchise === 'champ' ? 'sports' : 'items'), label: rec.label,
    description: spec.description || `${rec.label}: kick it, carry it, throw it`, size: [s, rec.height, s], scaleMode: 'uniform', scaleLimits:[.4,4], props:propFields(rec), ...meta(spec),
    buildMesh: (part, kit) => propMesh(rec, kit, part),
    create: (part, ctx) => new PhysProp(part, ctx, rec),
  };
}
// ------------------------------------------------------------------ mounts
export function defineMount(spec) {
  if (!check('Mount', spec)) return null;
  const g = spec.gait || {}, j = spec.jump || {};
  const rec = store(R.mount, 'Mount', {
    ...spec, label: labelOf(spec),
    gait: { walk: n(g.walk, 5, 0), run: n(g.run, 11, 0), accel: n(g.accel, 30, 1), turn: n(g.turn, 6, 0.1) },
    jump: { vel: n(j.vel, 13, 0), airJumps: n(j.airJumps, 0, 0, 5) | 0, glide: !!j.glide, flap: n(+j.flap, 0, 0, 10) | 0 },
    swim: pick(spec.swim, ['none', 'surface', 'dive'], 'none'), radius: n(spec.radius, 0.7, 0.2, 4), height: n(spec.height, 1.4, 0.3, 6),
    seat: Array.isArray(spec.seat) ? spec.seat : null, riderPose: spec.riderPose || 'ride',
  });
  return {
    id: rec.id, category: 'mounts', label: rec.label, description: spec.description || `${rec.label}: press action next to it to ride`,
    size: [rec.radius * 2, rec.height, rec.radius * 2.4], scaleMode:'uniform',scaleLimits:[.5,3],props:ridingFields(rec,false),...meta(spec),
    buildMesh: (part, kit) => mountMesh(rec, kit, part),
    create: (part, ctx) => new Mount(part, ctx, rec),
  };
}
// ------------------------------------------------------------------ craft (flying vehicles / spacecraft)
export function defineCraft(spec) {
  if (!check('Craft', spec)) return null;
  const sp = spec.speed || {}, tu = spec.turn || {};
  const rec = store(R.craft, 'Craft', {
    ...spec, label: labelOf(spec), model: pick(spec.model, ['fighter', 'hover', 'heli', 'plane', 'balloon', 'broom'], 'hover'),
    speed: { min: n(sp.min, 0, 0), cruise: n(sp.cruise, 14, 0), boost: n(sp.boost, 24, 0) }, turn: { yaw: n(tu.yaw, 1.8, 0.1), pitch: n(tu.pitch, 1.2, 0.1) },
    hull: n(spec.hull, 5, 1, 999), weapons: Array.isArray(spec.weapons) ? spec.weapons : [], vtol: spec.vtol ?? true,
    radius: n(spec.radius, 1, 0.3, 6), height: n(spec.height, 1, 0.3, 6), seat: Array.isArray(spec.seat) ? spec.seat : null,
  });
  return {
    id: rec.id, category: 'vehicles', label: rec.label, description: spec.description || `${rec.label}: hop in and fly (jump = up/boost, crouch = down/brake)`,
    size: [rec.radius * 2.4, rec.height, rec.radius * 2.4], scaleMode:'uniform',scaleLimits:[.5,3],props:ridingFields(rec,true),...meta(spec), tags: [...new Set([...(meta(spec).tags), 'flying'])],
    buildMesh: (part, kit) => craftMesh(rec, kit, part),
    create: (part, ctx) => new Craft(part, ctx, rec),
  };
}
// ------------------------------------------------------------------ costumes
export function defineCostume(spec) {
  if (!check('Costume', spec)) return null;
  const c = spec.colors || {};
  return store(R.costume, 'Costume', { ...spec, label: labelOf(spec), colors: { body: c.body ?? 0x4d8dff, accent: c.accent ?? 0xffd23f, skin: c.skin ?? 0xffd6a8 } });
}

// ------------------------------------------------------------------ getters
export const getWeapon = (id) => R.weapon.get(id) || null;
export const getProjectile = (id) => R.projectile.get(id) || null;
export const getSpell = (id) => R.spell.get(id) || null;
export const getProp = (id) => R.prop.get(id) || null;
export const getMount = (id) => R.mount.get(id) || null;
export const getCraft = (id) => R.craft.get(id) || null;
export const getCostume = (id) => R.costume.get(id) || null;
export const allWeapons = () => [...R.weapon.values()];
export const allProjectiles = () => [...R.projectile.values()];
export const allSpells = () => [...R.spell.values()];
export const allProps = () => [...R.prop.values()];
export const allMounts = () => [...R.mount.values()];
export const allCrafts = () => [...R.craft.values()];
export const allCostumes = () => [...R.costume.values()];
