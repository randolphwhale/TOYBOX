// S1 Combat owns. Weapon records + their pickup parts (`gear_<id>`).
// normalizeWeapon(spec) fills defaults; GearPickup (Collectible) calls ctx.equipment.give(id) when touched.
//
// defineWeapon spec (all optional except id):
//   kind 'melee'|'ranged'|'tool'   slot 'hand'|'back'   label, icon, color (trail / glow colour), franchise, tier, tags
//   buildMesh(kit, part) -> Object3D. HELD CONVENTION: grip at the origin; melee blades / handles extend along +Y,
//     ranged barrels point along +Z (muzzle = rec.muzzle [x,y,z] in item space, default: tip of the bounding box).
//   combo: [{time, active:[t0,t1], range, arcDeg, damage, hit, lunge, knock, anim:'slashR'|'slashL'|'chop'|'thrust'|'spin'}]
//   heavy: {...combo step, charge: s}   hold attack >= charge then release = heavy attack (0.25 s control lock)
//   reflect: true                       melee active frames flip enemy projectiles back
//   projectile, fireRate, spread(deg), pellets, ammo (reserve, Infinity), clip (0 = no clip), reload (s),
//   charge (s, hold to charge: speed/damage x0.5..1.5, fires on release), recoil (m/s back), auto, speedMul,
//   maxActive (e.g. 1 for a boomerang: can't throw again until it is back), aimAssist (deg, default 35)
//   tool: 'lasso'|'grapple'|'jetpack'|'glider'|'pickaxe'|'shield'  (+ range, fuel, thrust, glideFall)
//   block: {arcDeg, parry}              implies tool 'shield': hold aim (or hold attack) to block; parry s = reflect window
//   charge: s | {time, projectile, damageMul}   charged release fires `projectile` when full
//   sfx: {swing, hit, fire, empty, reload}   (names in SFX_NAMES)
//   tuning(t, player)  (mutate the per-step player tuning while equipped & active; back items always)
//   onUse(player, ctx, aim) -> replaces the default attack;  onHold(player, ctx, dt, aim) while attack is held
//   passive(player, ctx, dt) every step while owned (active hand item or back item)
import * as THREE from 'three';
import { Collectible, toWorld, burst, sound } from '../gfx/partkit.js';
import { getFranchise } from '../core/constants.js';

const pick = (v, list, d) => (list.includes(v) ? v : d);
const n = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const ANIMS = ['slashR', 'slashL', 'chop', 'thrust', 'spin', 'bash'];
const DEF_ANIM = ['slashR', 'slashL', 'chop'];

function step(c, i, kind) {
  return {
    time: n(c.time, 0.36), active: Array.isArray(c.active) ? c.active : [0.06, 0.18], range: n(c.range, 1.7), arcDeg: n(c.arcDeg, 110),
    damage: n(c.damage, 1), hit: c.hit || (kind === 'tool' ? 'blunt' : 'slash'), lunge: n(c.lunge, 2), knock: n(c.knock, 5), height: n(c.height, 1.8),
    anim: pick(c.anim, ANIMS, DEF_ANIM[i % 3]), charge: n(c.charge, 0.4), lock: n(c.lock, 0),
  };
}

export function normalizeWeapon(s) {
  const blockSpec = s.block && typeof s.block === 'object' ? s.block : null;
  const tool = pick(s.tool, ['lasso', 'grapple', 'jetpack', 'glider', 'pickaxe', 'shield'], blockSpec ? 'shield' : null);
  // charge may be a number (seconds) or {time, projectile, damageMul}: the charged shot can use its own projectile
  const chargeSpec = s.charge && typeof s.charge === 'object' ? s.charge : null;
  const kind = pick(s.kind, ['melee', 'ranged', 'tool'], tool ? 'tool' : s.projectile ? 'ranged' : 'melee');
  const meleeLike = kind === 'melee' || tool === 'pickaxe' || tool === 'shield';
  const combo = Array.isArray(s.combo) && s.combo.length ? s.combo : meleeLike ? [{ time: 0.34, damage: 1 }, { time: 0.34, damage: 1 }, { time: 0.5, damage: 2, anim: 'chop', knock: 9 }] : [];
  const slot = pick(s.slot, ['hand', 'back'], tool === 'jetpack' || tool === 'glider' ? 'back' : 'hand');
  return {
    ...s, slot, kind, tool,
    combo: combo.map((c, i) => step(c || {}, i, kind)),
    heavy: s.heavy ? step(s.heavy, 2, kind) : null,
    fireRate: n(s.fireRate, 4), spread: n(s.spread, 0), pellets: Math.max(1, n(s.pellets, 1) | 0), ammo: n(s.ammo, Infinity), clip: Math.max(0, n(s.clip, 0) | 0), reload: n(s.reload, 1),
    charge: chargeSpec ? n(chargeSpec.time, 0.8) : n(s.charge, 0), chargeProjectile: chargeSpec?.projectile || s.chargeProjectile || null, chargeDamageMul: n(chargeSpec?.damageMul, 2),
    block: { arcDeg: n(blockSpec?.arcDeg, 120), parry: n(blockSpec?.parry, 0) },
    recoil: n(s.recoil, 0), auto: !!s.auto, speedMul: n(s.speedMul, 1), maxActive: n(s.maxActive, 0) | 0, aimAssist: n(s.aimAssist, 35),
    range: n(s.range, 22), fuel: n(s.fuel, 1.8), thrust: n(s.thrust, 52), glideFall: n(s.glideFall, 1.6),
    sfx: { swing: 'swing', hit: 'slash', fire: 'shoot', empty: 'empty', reload: 'reload', ...(typeof s.sfx === 'string' ? { fire: s.sfx, swing: s.sfx } : s.sfx || {}) },
    color: s.color ?? getFranchise(s.franchise)?.accent ?? 0xffd23f,
  };
}

// Build the in-hand model for a weapon (fresh Object3D; geometries are owned by the caller and disposed on unequip).
// Returns {obj, tip (local Vector3 in obj space), base (local Vector3)}.
export function heldMesh(rec, kit, look = null) { // look: the colours its maker gave the pickup
  let item = null;
  if (typeof rec.buildMesh === 'function') { try { item = rec.buildMesh(kit, look ? { props: { $look: look } } : null); } catch (e) { console.error('[weapon buildMesh ' + rec.id + ']', e); } }
  if (!item) item = kit.group(kit.at(kit.cyl(0.04, 0.04, 0.8, 'metal', 8), 0, 0, 0), kit.at(kit.box(0.26, 0.07, 0.09, 'woodDark'), 0, 0.12, 0));
  item.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  const box = new THREE.Box3().setFromObject(item);
  const tip = new THREE.Vector3(), base = new THREE.Vector3();
  if (rec.kind === 'ranged') {
    tip.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2 + 0.02, box.max.z);
    if (Array.isArray(rec.muzzle)) tip.set(rec.muzzle[0], rec.muzzle[1], rec.muzzle[2]);
    base.set(tip.x, tip.y, box.min.z);
  } else {
    tip.set(0, box.max.y, 0); base.set(0, Math.max(0.1, box.max.y * 0.35), 0);
  }
  return { obj: item, tip, base, size: box.getSize(new THREE.Vector3()) };
}

// pickup visual: the weapon model (rec.buildMesh(kit)) floating over a franchise-coloured halo disc
export function gearPickupMesh(rec, kit, part) {
  let item = null, spin = null;
  if (rec.buildMesh?.field) { try { spin = rec.buildMesh.field(part); } catch (e) { console.error('[weapon buildMesh ' + rec.id + ']', e); } } // a remade weapon has its own pose in the field
  if (!spin) {
  if (typeof rec.buildMesh === 'function') { try { item = rec.buildMesh(kit, part); } catch (e) { console.error('[weapon buildMesh ' + rec.id + ']', e); } }
  if (!item) { item = kit.group(kit.at(kit.cyl(0.05, 0.05, 0.7, 'metal', 8), 0, 0, 0), kit.at(kit.box(0.3, 0.08, 0.1, 'woodDark'), 0, 0.1, 0)); }
  // centre the item over the disc
  const box = new THREE.Box3().setFromObject(item); const c = box.getCenter(new THREE.Vector3());
  const holder = kit.group(item); item.position.sub(c);
  if (rec.kind === 'ranged' && rec.tool !== 'grapple') holder.rotation.y = Math.PI / 2; else if (rec.slot !== 'back') holder.rotation.z = 0.5;
  const sz = box.getSize(new THREE.Vector3()); const big = Math.max(sz.x, sz.y, sz.z);
  if (big > 1.1) holder.scale.setScalar(1.1 / big);
  spin = kit.group(holder); spin.name = 'spin'; spin.position.y = 0.65;
  }
  const col = getFranchise(rec.franchise)?.color ?? 0xffffff;
  const halo = kit.sparkleRing(0.45, rec.color); halo.name = 'halo'; halo.position.y = 0.06;
  const disc = new THREE.Mesh(discGeo(), kit.glow(col, { opacity: 0.35 })); disc.position.y = 0.04;
  return kit.group(spin, halo, disc);
}
let _disc = null;
function discGeo() { if (!_disc) { _disc = new THREE.CircleGeometry(0.45, 24).rotateX(-Math.PI / 2); _disc.userData.shared = true; } return _disc; }

export class GearPickup extends Collectible {
  constructor(part, ctx, rec) {
    super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.6, centerY: 0.65 }); this.rec = rec;
    this.noPickT = +(part.props?.noPickT ?? 0) || 0;
    this.halo = this.object3D.getObjectByName('halo');
  }
  update(dt, ctx) {
    if (this.noPickT > 0) { this.noPickT -= dt; this.t += dt; const body = this.spinNode?.parent; if (body) body.visible = this.noPickT <= 0 || Math.floor(this.t * 14) % 2 === 1; /* it blinks like Lad after a hit until he can pick it up */ if (this.spinNode) this.spinNode.rotation.y += dt * 2; return; }
    if (this.halo) this.halo.scale.setScalar(1 + 0.08 * Math.sin(this.t * 4));
    super.update(dt, ctx);
  }
  onPlayerContact(player, contact, ctx) { if (this.noPickT > 0) return; super.onPlayerContact(player, contact, ctx); }
  canCollect(ctx) {
    if (!super.canCollect(ctx)) return false; if (!ctx.equipment?.refuses?.(this.rec.id)) return true;
    this.noPickT = 2; try { ctx.game?.toast?.(`No room for the ${this.rec.label}`); } catch (e) {} return false; // it stays where it is
  }
  onCollect(ctx) {
    let ok = false;
    const eq = ctx.equipment, q = this.part.props || {}, at = this.part.pos || [], from = q.$from || (at.length === 3 ? { at: `${this.rec.id}@${at.join()}`, piece: this.part.id, pos: [...at], yaw: this.part.yaw || 0 } : null), had = eq?.bag?.length;
    try { ok = !!eq?.give?.(this.rec.id, q.$look, { found: true, left: q.$left ?? null, dies: q.$dies || null, from }); if (ok) eq.picked?.(from); } catch (e) { console.error(e); }
    const p = toWorld(this, 0, 0.6, 0);
    sound(ctx, 'equip', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: this.rec.color }); burst(ctx, 'ring', p, { color: this.rec.color, size: 1.2 });
    try { ctx.game?.toast?.(ok ? eq.bag?.length > had ? `The ${this.rec.label} is in the Weapons menu` : `Got the ${this.rec.label}!` : `${this.rec.label} (can't carry more)`); } catch (e) {}
  }
}

// =====================================================================================================================
// W3-12 Combat depth (docs/design/mech_combat.md B1 / B2). "The family decides what your hands do; the weapon decides how
// that verb is bent." Every weapon record resolves to { family, archetype, traits[], element } through weaponInfo(rec):
//   1. rec.family / rec.archetype / rec.traits declared on the record (franchise defs may adopt them in Wave 4),
//   2. else the REHOME table below (id -> 'archetype:trait,trait'; generated once by dev/qa/w3_combat.mjs --rehome from
//      classify() + a collision pass, so no two combat weapons share (archetype, traits, element)),
//   3. else classify(rec) at runtime (new weapons) with traits picked from the record's own words.
// Families 'rig' (back gear: one movement modifier) and 'gadget' (non-combat toys) are outside the 16 combat families.
// The verbs themselves run in systems/loadout.js (FamilyVerbs); tiers / ranks / fabled rules are per-player state there.
// =====================================================================================================================
const fam = (id, label, color, pitch, verbs, resource, platform, imbue) => ({ id, label, color, pitch, verbs, resource, platform, imbue });
export const FAMILIES = Object.fromEntries([
  fam('blades', 'Blades', 0xdfe8f2, 1.0, { tap: '3-5 step string; pause a beat after step 2 for the alt finisher', hold: 'Rising cut: launches the target 7 m/s', special: 'Deflect: 0.18 s window that reflects shots', air: '3-hit hover string (each hit holds your height)', dash: 'Run-through slash' }, 'Edge: hit on the glint (end of each step) and the next step is x1.5', 'Hover string crosses small gaps over foes', 'finisher sends the spell along the ground'),
  fam('greats', 'Greats', 0xb08a5a, 0.7, { tap: 'Slow cleave with super armour while it lands', hold: '3 charge tiers; tier 3 slams a 3 m shock ring', special: 'Shoulder check: short armoured dash, breaks guard 2', air: 'Plunging slam', dash: 'Dragging uppercut' }, 'none; you move at 85%', 'Breaks cracked blocks; jump on the shock frame for +30% height', 'slam ring carries the spell'),
  fam('twins', 'Twins', 0xff5fa2, 1.35, { tap: '4-6 fast hits', hold: 'Dash-through 4 m; from behind it backstabs x2', special: 'Sidestep: 0.25 s dodge, the next hit crits', air: 'Dive-kick that bounces off the foe (chain it)', dash: 'Slide cut' }, 'Flurry: each hit within 1 s adds 6% speed (max 10)', 'Dive-kick bounces chain over pits', 'every 3rd hit releases the spell'),
  fam('polearms', 'Polearms', 0x9fd8ff, 0.9, { tap: 'Long thrust (3.2 m line)', hold: 'Sweep ring that keeps a 2.5 m bubble', special: 'Brace: charging foes impale and are stunned', air: 'Pogo thrust: bounces on foes and spikes', dash: 'Pole vault (x1.6 jump from a run)' }, 'none', 'Pole vault and spike pogo', 'thrust tip leaves the spell'),
  fam('flails', 'Flails', 0xc9a46a, 0.8, { tap: 'Whirl overhead; grows each turn', hold: 'Throw the head 6 m; it stays there', special: 'Tether: latch a foe or crate, swing it, release to throw', air: 'Latch the nearest anchor and swing', dash: 'Clothesline' }, 'Momentum: spin speed is damage', 'Swing from anchors, drag crates', 'whirl spreads the spell in a ring'),
  fam('bats', 'Bats', 0xffd23f, 1.1, { tap: 'Swing that bats shots, balls, small foes and bombs', hold: 'Charged launch: low drive to high lob by hold time', special: 'Bunt: a soft tap that sets a thing up for a follow-up', air: 'Spike downward', dash: 'Sliding swing' }, 'Sweet spot: release on full charge = CRACK (x2 speed)', 'Launch balls at far switches', 'batted things carry the spell'),
  fam('shields', 'Shields', 0x7fd8ff, 0.85, { tap: 'Bash (breaks guard 1)', hold: 'Guard; the first 0.15 s parries', special: 'Shield surf on slopes and after a dash', air: 'Drop guard: bounce off foes and spikes', dash: 'Ram' }, 'Guard meter 3 pips; a broken guard stuns you', 'Surf slopes, cross spikes, block jets', 'a parry releases the spell'),
  fam('bows', 'Bows', 0x8be36b, 1.2, { tap: 'Quick shot', hold: 'Draw 3 tiers; tier 3 pierces and pins', special: 'Cycle arrows: plain / rope / peg', air: 'Slow-fall while drawn (0.6 s)', dash: 'Slide shot' }, 'Quiver 12, refills over time and from stuck arrows', 'Rope and peg arrows build routes', 'arrows leave the spell where they land'),
  fam('returners', 'Returners', 0x39e6c8, 1.25, { tap: 'Throw; catch it for style and a fast re-throw', hold: 'Paint up to 4 targets; the throw visits them in order', special: 'Recall: yank it straight back, hitting on the way', air: 'Disc hop: stand on your disc for a hop', dash: 'Skim throw along the ground' }, '1-2 discs out', 'Hits switches round corners, fetches pickups', 'drops the spell at each painted point'),
  fam('blasters', 'Blasters', 0xff7a2a, 1.15, { tap: 'Shot', hold: 'Overcharge: dumps the clip into one shot', special: 'Active reload: press in the marked window for +25%', air: 'Recoil hop from an overcharge', dash: 'Slide and fan' }, 'Clip + heat', 'Recoil hop; precise switch shots', 'next clip carries the spell'),
  fam('streams', 'Streams', 0x4fc3ff, 1.0, { tap: 'Continuous stream that pushes, soaks, paints or lights', hold: 'Pressure burst after 2 s', special: 'Nozzle swap: cone / jet', air: 'Aim down to hover (tank-limited)', dash: 'Trail behind you' }, 'Tank 4 s; refills in water or after 1.5 s rest', 'Hover-jet, fill basins, freeze paths', '5 s of stream carry the spell'),
  fam('lobbers', 'Lobbers', 0xff4d4d, 0.75, { tap: 'Lob on a preview arc', hold: 'Cook the fuse: bigger blast, shorter arc', special: 'Detonate your stickies (up to 3)', air: 'Drop straight down', dash: 'Roll a bomb along the ground' }, '6 shells', 'Blast-jump, remote switches, area puddles', 'blasts leave the spell as a zone'),
  fam('trappers', 'Trappers', 0xb58cff, 0.95, { tap: 'Throw / place a device', hold: 'Aimed long throw', special: 'Trigger every placed device', air: 'Mid-air snare that holds a foe 2 s', dash: 'Lay a line of 3' }, '3 devices out', 'Glue footholds, nets turn foes into platforms', 'devices release the spell when sprung'),
  fam('staves', 'Staves', 0xc58cff, 1.05, { tap: 'Element bolt (no mana)', hold: 'Channel a beam / zone (12 mana/s)', special: 'Attune: the next spell is free but takes the staff element', air: 'Hover while channelling', dash: 'Blink-step 2 m' }, 'Mana', 'Channel zones light, freeze, lift', 'the weapon half of Imbue'),
  fam('fists', 'Fists', 0xff8a3d, 1.1, { tap: 'Jab string that steps in', hold: 'Uppercut: launches you and the target (a second jump)', special: 'Grab a staggered or small foe; throw it', air: 'Grab-slam', dash: 'Rocket punch that carries you 5 m' }, 'Combo heat: every 3rd finisher bursts', 'Uppercut height, foes as ammo', 'finishers burst with the spell'),
  fam('instruments', 'Instruments', 0xff6ad5, 1.3, { tap: 'Note on the beat (on-beat = full effect)', hold: 'Sustain an aura for you and pals', special: 'Answer: parry an on-beat attack by rhythm', air: 'Note pulse that stalls your fall', dash: 'Marching step' }, 'Groove 0-4, rises on-beat, drops off-beat', 'Wakes beat blocks and mechanisms', 'on-beat notes carry the spell'),
].map((f) => [f.id, f]));
export const FAMILY_IDS = Object.keys(FAMILIES);
export const NON_COMBAT = { rig: { id: 'rig', label: 'Rig', desc: 'Back / foot gear: one movement modifier' }, gadget: { id: 'gadget', label: 'Gadget', desc: 'Tools and toys: a gadget slot, not a weapon' } };

// archetypes: differences of KIND inside a family. p = verb parameters read by loadout.js FamilyVerbs.
const ar = (id, family, label, desc, prime, p = {}) => ({ id, family, label, desc, prime, p });
export const ARCHETYPES = Object.fromEntries([
  ar('quickblade', 'blades', 'Quickblade', '5-step string, wider Edge window', 'Riposte: a hit right after a Deflect is a sure Edge', { steps: 5, edge: 0.12, speed: 1.2, dmg: 0.8, shapes: ['arc', 'arc', 'line', 'arc', 'line'] }),
  ar('longblade', 'blades', 'Longblade', '3-step string; each step a different shape: arc, line, rise', 'Third step launches into an air string', { steps: 3, edge: 0.08, speed: 0.9, dmg: 1.15, shapes: ['arc', 'line', 'rise'], reach: 1.15 }),
  ar('curveblade', 'blades', 'Curveblade', 'Strings curve round guards: counts as a hit from the side', 'Finisher hooks the foe toward you', { steps: 4, edge: 0.08, flank: true, shapes: ['arc', 'cleave', 'arc', 'cleave'] }),
  ar('echoblade', 'blades', 'Echo Blade', 'Finisher sends a ground wave 6 m', 'The wave splits in three', { steps: 3, edge: 0.08, wave: 6, shapes: ['arc', 'arc', 'line'] }),
  ar('maul', 'greats', 'Maul', 'Charged slams throw a shock ring', 'Tier 3 ring flips shells and hops you', { ring: 3, dmg: 1.4, speed: 0.75, shapes: ['slam', 'slam'] }),
  ar('cleaver', 'greats', 'Cleaver', 'Cuts ropes, vines and cloth; tier 3 is a spinning hold', 'Spinning hold pulls foes in', { cut: true, spin: true, dmg: 1.3, speed: 0.8, shapes: ['cleave', 'cleave'] }),
  ar('pillar', 'greats', 'Pillar', 'Plant it: a 2 m post you can stand on; Special recalls it', 'Planted pillar sends a ring when you land on it', { plant: true, dmg: 1.5, speed: 0.7, shapes: ['slam', 'line'] }),
  ar('fangs', 'twins', 'Fangs', 'Bleed marks; the 5th mark pops for big damage', 'Marks spread to a second foe', { marks: 5, steps: 6, speed: 1.4, dmg: 0.55, shapes: ['arc'] }),
  ar('hooks', 'twins', 'Hooks', 'Dash-through drags the target along', 'Dash-through ends in a throw', { drag: true, steps: 4, speed: 1.3, dmg: 0.65, shapes: ['arc', 'line'] }),
  ar('fans', 'twins', 'Fans', 'Sidestep throws 3 blades', 'Thrown blades return', { fan: 3, steps: 4, speed: 1.3, dmg: 0.6, shapes: ['cleave', 'arc'] }),
  ar('pike', 'polearms', 'Pike', 'Longest reach; the brace specialist', 'Brace reflects shots', { reach: 1.35, brace: 1.5, shapes: ['line', 'line', 'line'] }),
  ar('glaive', 'polearms', 'Glaive', 'Sweep hits twice', 'Sweep pulls foes in', { sweepHits: 2, shapes: ['line', 'cleave', 'ring'] }),
  ar('vaulter', 'polearms', 'Vaulter', 'Vault x2, pogo x1.3; weak hits', 'Vault leaves a shock at take-off', { vault: 2, pogo: 1.3, dmg: 0.7, shapes: ['line', 'arc'] }),
  ar('trident', 'polearms', 'Trident', 'Throwable, pins; thrusts swim you forward underwater', 'Thrown trident calls lightning on the pinned foe', { throwIt: true, swim: true, shapes: ['line', 'line', 'rise'] }),
  ar('ballchain', 'flails', 'Ball-and-Chain', 'Wrecking ball: tethered things smash what they hit', 'Wrecking hits send shock rings', { wreck: true, shapes: ['trail', 'trail'] }),
  ar('anchor', 'flails', 'Anchor', 'The thrown head is a climbable chain for 6 s', 'Chain pulls you up like a winch', { chain: 6, shapes: ['trail', 'slam'] }),
  ar('lash', 'flails', 'Lash', 'Long whip; the tip cracks for x2 and grabs pickups', 'Crack stuns', { tip: 2, reach: 1.6, shapes: ['line', 'line'] }),
  ar('slugger', 'bats', 'Slugger', 'Distance: batted things fly far and hard', 'Crack hits pierce', { launch: 1.4, shapes: ['cleave', 'cleave'] }),
  ar('racket', 'bats', 'Racket', 'Precise returns: reflections fly where you look', 'Returns home in', { aimReturn: true, launch: 1, shapes: ['arc', 'arc'] }),
  ar('mallet', 'bats', 'Mallet', 'Bunt squashes foes flat into platforms for 4 s', 'Squashed foes bounce you', { squash: 4, shapes: ['slam', 'arc'] }),
  ar('stick', 'bats', 'Stick', 'Dribble a ball or puck while running', 'Dribbled ball curves round guards', { dribble: true, shapes: ['arc', 'line'] }),
  ar('buckler', 'shields', 'Buckler', 'Parry window 0.22 s, small arc', 'Parry fires a shock cone', { parry: 0.22, arc: 100, shapes: ['arc'] }),
  ar('tower', 'shields', 'Tower', 'Plant it as a wall; no surf', 'Planted wall reflects', { plant: true, parry: 0.12, arc: 160, shapes: ['cleave'] }),
  ar('mirror', 'shields', 'Mirror', 'Reflects beams; solves light puzzles', 'Reflections double in size', { mirror: true, parry: 0.15, arc: 130, shapes: ['arc'] }),
  ar('discshield', 'shields', 'Disc Shield', 'Throwable: ricochets 3 times', 'Throw curves to a second target', { throwIt: true, parry: 0.15, arc: 120, shapes: ['arc'] }),
  ar('longbow', 'bows', 'Longbow', 'Tier-3 snipe; weak points x4', 'Tier 3 splits behind the target', { draw: 1.0, snipe: 4 }),
  ar('shortbow', 'bows', 'Shortbow', 'Move at full speed; 2-arrow fan', 'Fan of 3', { draw: 0.6, fan: 2, free: true }),
  ar('crossbow', 'bows', 'Crossbow', 'Pre-loaded; shoots pegs and rope by default', 'Bolts pin foes as platforms', { draw: 0.4, preload: true }),
  ar('boomerang', 'returners', 'Boomerang', 'Wide curving flight', 'Curves round a corner to a painted target', { curve: 1 }),
  ar('chakram', 'returners', 'Chakram', 'Bounces off surfaces 5 times', 'Every bounce splits a spark', { ricochet: 5 }),
  ar('yodisc', 'returners', 'Yo-disc', 'Stays out on a string: orbit it while Special is held', 'Orbit grows', { orbit: true }),
  ar('popper', 'blasters', 'Popper', 'Semi-auto: every press a shot', 'Perfect reload clip ricochets', { semi: true }),
  ar('scatter', 'blasters', 'Scatter', 'Pellets; strong recoil hop', 'Hop doubles in the air', { hop: 1.6 }),
  ar('coilgun', 'blasters', 'Coilgun', 'Pierces a line; long charge', 'Charge chains to a second line', { pierce: 3, charge: 1.2 }),
  ar('repeater', 'blasters', 'Repeater', 'Automatic; builds heat', 'Vented heat burns', { heat: true }),
  ar('hose', 'streams', 'Hose', 'Pushes and soaks', 'Burst knocks down', { el: 'water', push: 1.4 }),
  ar('torch', 'streams', 'Torch', 'Ignites and melts', 'Leaves a flame patch', { el: 'fire', surface: 'flame' }),
  ar('froster', 'streams', 'Froster', 'Freezes surfaces and water', 'Frozen foes are carriable', { el: 'ice', surface: 'ice' }),
  ar('painter', 'streams', 'Painter', 'Paints slick, sticky or bouncy surfaces', 'Paint lasts twice as long', { surface: 'paint' }),
  ar('mortar', 'lobbers', 'Mortar', 'High arc, big drop', 'Shells split at the apex', { arc: 1.6 }),
  ar('keg', 'lobbers', 'Keg', 'Rolls, big blast', 'Rolling keg bounces once', { roll: true, blast: 1.4 }),
  ar('cluster', 'lobbers', 'Cluster', 'Splits into 3 at the apex', 'Cluster of 5', { split: 3 }),
  ar('seedpod', 'lobbers', 'Seed Pod', 'Grows a thing where it lands (bounce flower, vine pillar)', 'Grows two', { grow: true }),
  ar('net', 'trappers', 'Net', 'Holds a foe as a platform', 'Nets hold two', { hold: 3 }),
  ar('bola', 'trappers', 'Bola', 'Links two targets', 'Linked foes collide', { link: true }),
  ar('glue', 'trappers', 'Glue', 'Sticky surface: footholds on walls', 'Glue traps flyers', { surface: 'sticky' }),
  ar('deployable', 'trappers', 'Deployable', 'Mini turret, decoy or spring', 'Turrets re-arm', { turret: true }),
  ar('rod', 'staves', 'Rod', 'Channel is a beam', 'Beam forks', { beam: true }),
  ar('wand', 'staves', 'Wand', 'Rapid bolts; Attune cooldown halved', 'Bolts seek', { rapid: true }),
  ar('censer', 'staves', 'Censer', 'Channel is a moving cloud zone', 'Cloud lingers', { cloud: true }),
  ar('boxers', 'fists', 'Boxers', 'Weave: Special is a duck-counter', 'Counter launches', { weave: true, shapes: ['line', 'line', 'rise'] }),
  ar('grapplers', 'fists', 'Grapplers', 'Grab range 3 m, spin-throw', 'Pile-driver ring', { grab: 3, shapes: ['arc', 'arc', 'slam'] }),
  ar('pistons', 'fists', 'Pistons', 'Rocket punch charge, blast-jump', 'Rocket punch steers', { rocket: 1.4, shapes: ['line', 'line'] }),
  ar('drum', 'instruments', 'Drum', 'Ring pulses', 'Pulses lift', { ring: 3.5 }),
  ar('horn', 'instruments', 'Horn', 'Cone push; wakes and scares', 'Push carries pals', { cone: 6 }),
  ar('strings', 'instruments', 'Strings', 'Targets one creature: charm or stun', 'Charm lasts twice as long', { charm: 4 }),
  ar('bell', 'instruments', 'Bell', 'Parry-by-rhythm specialist', 'Answers stun', { answer: 0.18 }),
].map((a) => [a.id, a]));
export const ARCHETYPE_IDS = Object.keys(ARCHETYPES);

// 36 signature traits (each weapon picks 1, 2 at Prime+). Effects live in loadout.js applyTraits() / combat.js defence hook.
const tr = (id, group, label, desc) => ({ id, group, label, desc });
export const TRAITS = Object.fromEntries([
  tr('marking', 'hit', 'Marking', 'Marked foes take the next hit from any source x2'), tr('chilling', 'hit', 'Chilling', 'Hits carry ice'),
  tr('kindling', 'hit', 'Kindling', 'Hits carry fire'), tr('soaking', 'hit', 'Soaking', 'Hits carry water'), tr('jolting', 'hit', 'Jolting', 'Hits carry shock'),
  tr('gust', 'hit', 'Gust', 'Hits launch +3 m/s'), tr('gilded', 'hit', 'Gilded', 'Finisher kills drop +2 coins'), tr('sapping', 'hit', 'Sapping', 'Hits return 4 mana'),
  tr('chain', 'kill', 'Chain-reaction', 'Defeated foes pop for 1.5 m'), tr('momentum', 'kill', 'Momentum', 'A defeat refreshes your air and dash verbs'),
  tr('harvest', 'kill', 'Harvest', 'Every 8 defeats drops a heart'), tr('featherstep', 'move', 'Featherstep', 'Air verb works twice per jump'),
  tr('skater', 'move', 'Skater', 'No slow-down while charging'), tr('springheel', 'move', 'Springheel', 'Jump cancels any step'),
  tr('anchored', 'move', 'Anchored', 'No knockback while attacking'), tr('wide', 'shape', 'Wide', '+35 deg swing arc'), tr('reach', 'shape', 'Reach', '+25% reach'),
  tr('twin', 'shape', 'Twin', 'Hits twice at 60%'), tr('returning', 'shape', 'Returning', 'Thrown heads and shots come back'), tr('splitting', 'shape', 'Splitting', 'Shots split in 3 on impact'),
  tr('ricochet', 'shape', 'Ricochet', '+2 bounces'), tr('burrowing', 'shape', 'Burrowing', 'Shots tunnel through the first 1.2 m of wall'),
  tr('glass', 'rule', 'Glass', 'x2 damage, but a hit on you dulls it for 3 s'), tr('patient', 'rule', 'Patient', 'First hit after 2 s idle x3'),
  tr('rhythm', 'rule', 'Rhythm', 'On-beat hits x1.5'), tr('tallorder', 'rule', 'Tall Order', 'x2 vs airborne foes'), tr('giantkiller', 'rule', 'Giant-killer', 'x2 vs armour and poise'),
  tr('crowdpleaser', 'rule', 'Crowd-pleaser', 'Style gains x1.5'), tr('lumber', 'world', 'Lumber', 'Cuts vines, ropes and wood (x1.5 vs wood)'), tr('miner', 'world', 'Miner', 'Breaks cracked stone'),
  tr('key', 'world', 'Key', 'Opens weapon locks'), tr('conductor', 'world', 'Conductor', 'Carries current: shocks metal it touches'), tr('wetwork', 'world', 'Wet-work', 'Full speed and damage underwater'),
  tr('lantern', 'world', 'Lantern', 'Light: dazzles foes, x2 vs ghosts'), tr('heavyhand', 'hit', 'Heavy Hand', 'x2 poise damage'), tr('piercer', 'hit', 'Armour-piercer', 'Ignores armour plates'),
].map((t) => [t.id, t]));
export const TRAIT_IDS = Object.keys(TRAITS);

// B2.1 tiers: a tier adds options (traits, mod slots, a verb variant, a fabled rule); damage across tiers capped at +25%
export const TIERS = [
  { id: 'stock', label: 'Stock', color: '#ffffff', hex: 0xffffff, traits: 1, slots: 1, dmg: 1, ranks: 1 },
  { id: 'tuned', label: 'Tuned', color: '#6be36b', hex: 0x6be36b, traits: 1, slots: 2, dmg: 1.08, ranks: 2 },
  { id: 'prime', label: 'Prime', color: '#4d8dff', hex: 0x4d8dff, traits: 2, slots: 2, dmg: 1.16, ranks: 3, prime: true },
  { id: 'fabled', label: 'Fabled', color: '#ffd23f', hex: 0xffd23f, traits: 2, slots: 3, dmg: 1.25, ranks: 3, prime: true, fabled: true },
];
export const tierOf = (t) => TIERS.find((x) => x.id === t) || TIERS[Math.max(0, Math.min(3, +t | 0))] || TIERS[0];

// B2.2 rank perks: 3 ranks x a choice of 2 per family (96). fx keys are read by FamilyVerbs (numbers multiply / add).
const pk = (label, desc, fx) => ({ label, desc, fx });
export const RANK_PERKS = {
  blades: [[pk('+1 Step', 'One more string step', { steps: 1 }), pk('Wide Edge', 'Edge window +0.05 s', { edge: 0.05 })], [pk('Launcher', 'Finisher launches', { finLaunch: 7 }), pk('Ground Wave', 'Finisher sends a wave', { wave: 6 })], [pk('Homing Deflect', 'Deflected shots seek', { deflectHome: 1 }), pk('Long Hover', 'Air string +1 hit', { airHits: 1 })]],
  greats: [[pk('Quick Tier', 'Tier 1 charges 30% faster', { chargeMul: 0.7 }), pk('Big Ring', 'Shock ring +1 m', { ring: 1 })], [pk('Shell Flipper', 'Ring flips shells', { flip: 1 }), pk('Slam-jump', 'Slam-jump +50%', { slamJump: 0.5 })], [pk('Cracked Ground', 'Tier 3 leaves a cracked zone', { crack: 1 }), pk('Breaker', 'Shoulder check breaks guard 3', { checkBreak: 1 })]],
  twins: [[pk('Flurry 14', 'Flurry cap 14', { flurryCap: 4 }), pk('Long Flurry', 'Flurry decays slower', { flurryHold: 0.6 })], [pk('Chain Dash', 'Dash-through chains to a second foe', { dashChain: 1 }), pk('Decoy Step', 'Sidestep leaves a decoy', { decoy: 1 })], [pk('Big Bounce', 'Dive-kick bounce +25%', { bounce: 0.25 }), pk('Assassin', 'Backstab x3', { backstab: 1 })]],
  polearms: [[pk('Reach', 'Reach +20%', { reach: 0.2 }), pk('Mirror Brace', 'Brace reflects', { braceReflect: 1 })], [pk('Carry Vault', 'Vault keeps momentum', { vaultCarry: 1 }), pk('Armour Pogo', 'Pogo pops armour', { pogoArmor: 1 })], [pk('Pulling Sweep', 'Sweep pulls in', { sweepPull: 1 }), pk('Skewer', 'Thrust pierces all', { pierceAll: 1 })]],
  flails: [[pk('Long Chain', 'Chain +2 m', { chain: 2 }), pk('Spin-up', 'Faster spin-up', { spinUp: 0.5 })], [pk('Double Tether', 'Tether two targets', { tether2: 1 }), pk('Boom Recall', 'Thrown head explodes on recall', { recallBoom: 1 })], [pk('Fling', 'Swing release +40%', { fling: 0.4 }), pk('Wrecking Ring', 'Wrecking hits shock-ring', { wreckRing: 1 })]],
  bats: [[pk('Big Sweet Spot', 'Sweet spot +0.06 s', { sweet: 0.06 }), pk('Freeze Bunt', 'Bunt holds the target in the air 1 s', { buntHold: 1 })], [pk('Piercing Drive', 'Batted things pierce', { batPierce: 1 }), pk('Triple Drive', 'Batted things split in 3', { batSplit: 1 })], [pk('Ricochet Crack', 'Cracks ricochet', { crackBounce: 1 }), pk('Boom Ball', 'Batted foes explode', { batBoom: 1 })]],
  shields: [[pk('Wide Parry', 'Parry window +0.05 s', { parry: 0.05 }), pk('Guard +1', 'Guard meter +1', { guard: 1 })], [pk('Fast Surf', 'Surf speed +20%', { surf: 0.2 }), pk('Spin Surf', 'Surf spins hit', { surfHit: 1 })], [pk('Shock Parry', 'Parry fires a shock cone', { parryCone: 1 }), pk('Bounce Plant', 'Planted shield is a bounce pad', { plantBounce: 1 })]],
  bows: [[pk('Quick Draw', 'Draw 30% faster', { drawMul: 0.7 }), pk('Deep Quiver', '+6 quiver', { quiver: 6 })], [pk('Long Rope', 'Rope arrows 9 m', { rope: 3 }), pk('Lasting Pegs', 'Pegs last 16 s', { peg: 8 })], [pk('Splitter', 'Tier 3 splits behind the target', { split3: 1 }), pk('Pin Platform', 'Pinned foes are platforms', { pinPlat: 1 })]],
  returners: [[pk('+1 Paint', 'Paint one more target', { paint: 1 }), pk('Fast Flight', 'Flight +25%', { flight: 0.25 })], [pk('Drag Recall', 'Recall drags foes', { recallDrag: 1 }), pk('Catch Dash', 'Catching gives a free dash', { catchDash: 1 })], [pk('Second Disc', 'Two discs out', { discs: 1 }), pk('Double Hop', 'Disc-hop twice', { hops: 1 })]],
  blasters: [[pk('Big Clip', 'Clip +50%', { clipMul: 0.5 }), pk('Easy Reload', 'Reload window x2', { reloadWin: 1 })], [pk('Piercing Dump', 'Overcharge pierces', { overPierce: 1 }), pk('Big Hop', 'Recoil hop +2 m', { hop: 2 })], [pk('Element Clip', 'Perfect reload loads an element', { perfectEl: 1 }), pk('Vent Ring', 'Heat vents as a ring', { vent: 1 })]],
  streams: [[pk('Big Tank', 'Tank +2 s', { tank: 2 }), pk('Quick Refill', 'Refill x2', { refill: 1 })], [pk('Cheap Hover', 'Hover costs half', { hoverCost: 0.5 }), pk('Knockdown', 'Burst knocks down', { burstKnock: 1 })], [pk('Wet Chain', 'Stream chains between wet foes', { wetChain: 1 }), pk('Lasting Surface', 'Surfaces last x2', { surfaceMul: 1 })]],
  lobbers: [[pk('+3 Shells', 'Six becomes nine', { shells: 3 }), pk('Fast Cook', 'Cook 40% faster', { cookMul: 0.6 })], [pk('4 Stickies', 'One more sticky', { stickies: 1 }), pk('Blast-jump', 'Blast-jump +30%', { blastJump: 0.3 })], [pk('Cluster 5', 'Clusters split in 5', { cluster: 2 }), pk('Big Puddle', 'Puddles x2', { puddle: 1 })]],
  trappers: [[pk('4 Devices', 'One more device', { devices: 1 }), pk('Fast Arm', 'Devices arm instantly', { arm: 1 })], [pk('Re-arm', 'Devices re-arm once', { rearm: 1 }), pk('Linked', 'Linked traps trigger together', { linked: 1 })], [pk('Carry Catch', 'Trapped foes are carriable', { carryTrap: 1 }), pk('Long Hold', 'Holds last x2', { holdMul: 1 })]],
  staves: [[pk('Cheap Channel', 'Channel -25%', { chanCost: -0.25 }), pk('Fast Bolt', 'Bolt speed +30%', { boltSpeed: 0.3 })], [pk('Double Attune', 'Attune holds 2 casts', { attune: 1 }), pk('Walking Channel', 'Channel at full speed', { chanMove: 1 })], [pk('Lingering Zone', 'Zone lingers 3 s', { linger: 3 }), pk('Fork Bolt', 'Bolts fork', { fork: 1 })]],
  fists: [[pk('Long Step', 'Step-in range +1 m', { stepIn: 1 }), pk('Hard Throw', 'Throw speed +40%', { throwMul: 0.4 })], [pk('High Uppercut', 'Uppercut +25%', { upper: 0.25 }), pk('Iron Grip', 'Grab armoured foes', { grabArmor: 1 })], [pk('Pile-driver', 'Slams send a ring', { pile: 1 }), pk('Steer Rocket', 'Rocket punch steers', { steer: 1 })]],
  instruments: [[pk('Wide Beat', 'On-beat window +0.06 s', { beatWin: 0.06 }), pk('Groove 5', 'Groove cap 5', { groove: 1 })], [pk('Big Aura', 'Aura reaches 12 m', { aura: 6 }), pk('Stunning Answer', 'Answers stun', { answerStun: 1 })], [pk('Free Spell', 'Full Groove casts a free spell', { grooveSpell: 1 }), pk('Ricochet Notes', 'Notes bounce', { noteBounce: 1 })]],
};

// B2.1 Fabled rules (32): each is a named twist built from the trait vocabulary: every Nth attack (or the condition) gains
// the listed traits and a damage multiplier. One engine, 32 distinct named rules.
const fb = (id, label, desc, when, traits, mul = 1, extra = {}) => ({ id, label, desc, when, traits, mul, ...extra });
export const FABLED = [
  fb('last_word', 'Last Word', 'Every 6th shot ricochets and marks', { every: 6 }, ['ricochet', 'marking'], 1.5),
  fb('third_time', 'Third Time Lucky', 'Every 3rd hit is a crit that launches', { every: 3 }, ['gust'], 2),
  fb('ember_heart', 'Ember Heart', 'At 1 heart every hit burns', { lowHeart: true }, ['kindling'], 1.5),
  fb('cold_open', 'Cold Open', 'The first hit of a fight freezes', { first: true }, ['chilling', 'heavyhand'], 2),
  fb('thunder_answer', 'Thunder Answer', 'Hits after a parry jolt and chain', { afterParry: 2 }, ['jolting', 'chain'], 1.5),
  fb('high_tide', 'High Tide', 'In or near water every hit soaks and pushes', { wet: true }, ['soaking', 'gust'], 1.3),
  fb('long_shadow', 'Long Shadow', 'Hits from behind mark and pierce', { behind: true }, ['marking', 'piercer'], 1.5),
  fb('sky_splitter', 'Sky Splitter', 'Hits on airborne foes split and launch', { airborne: true }, ['splitting', 'gust'], 1.5),
  fb('golden_hour', 'Golden Hour', 'Every 5th defeat rains coins', { everyKill: 5 }, ['gilded'], 1, { coins: 6 }),
  fb('patient_wolf', 'Patient Wolf', 'After 3 s idle the next hit is x4', { idle: 3 }, ['patient'], 1.4),
  fb('crowd_roar', 'Crowd Roar', 'At style A or better every hit crowd-pleases and twins', { style: 4 }, ['crowdpleaser', 'twin'], 1.2),
  fb('giants_bane', "Giant's Bane", 'Armoured foes take x2 and lose a plate', { armored: true }, ['giantkiller', 'piercer'], 1.3),
  fb('quiet_step', 'Quiet Step', 'Unnoticed foes take x3', { unseen: true }, ['marking'], 3),
  fb('storm_eye', 'Storm Eye', 'Every 4th attack jolts in a ring', { every: 4 }, ['jolting', 'wide'], 1.4),
  fb('rootbound', 'Rootbound', 'Every 5th hit roots the target', { every: 5 }, ['heavyhand'], 1.2, { status: 'rooted' }),
  fb('dawn_edge', 'Dawn Edge', 'Every 4th hit dazzles and lights', { every: 4 }, ['lantern'], 1.3, { status: 'dazzled' }),
  fb('dusk_edge', 'Dusk Edge', 'Every 4th hit hexes', { every: 4 }, ['marking'], 1.2, { status: 'hexed' }),
  fb('second_wind', 'Second Wind', 'A defeat refreshes air verbs and heals 1 every 10', { everyKill: 10 }, ['momentum', 'harvest'], 1, { heal: 1 }),
  fb('echo_chamber', 'Echo Chamber', 'Every 3rd attack repeats', { every: 3 }, ['twin'], 1),
  fb('meteor_fall', 'Meteor Fall', 'Air attacks hit x2 and splash', { inAir: true }, ['chain'], 2),
  fb('river_run', 'River Run', 'Running hits (speed > 8) launch and soak', { running: true }, ['gust', 'soaking'], 1.3),
  fb('iron_will', 'Iron Will', 'While attacking you cannot be knocked back; hits stagger x2', { always: true }, ['anchored', 'heavyhand'], 1),
  fb('glass_cannon', 'Glass Cannon', 'x2.5 damage; a hit on you dulls it', { always: true }, ['glass'], 1.25),
  fb('lucky_seven', 'Lucky Seven', 'Every 7th hit drops a coin and crits', { every: 7 }, ['gilded'], 3),
  fb('ricochet_rain', 'Ricochet Rain', 'Shots bounce 4 more times', { always: true }, ['ricochet'], 1, { bounce: 2 }),
  fb('splinter', 'Splinter', 'Every 2nd shot splits', { every: 2 }, ['splitting'], 1),
  fb('lodestone', 'Lodestone', 'Hits pull the target toward you', { always: true }, ['heavyhand'], 1, { pull: 6 }),
  fb('fanfare', 'Fanfare', 'On-beat hits x2 and ring out', { onBeat: true }, ['rhythm', 'wide'], 1.4),
  fb('wildfire', 'Wildfire', 'Burning foes chain fire on defeat', { burning: true }, ['kindling', 'chain'], 1.3),
  fb('frostbite', 'Frostbite', 'Chilled foes become brittle', { chilled: true }, ['chilling', 'heavyhand'], 1.3, { status: 'brittle' }),
  fb('warden', 'Warden', 'Hits on foes attacking a pal x2 and mark', { always: true }, ['marking'], 1.15),
  fb('finale', 'Finale', 'Finishers (last string step) x2 and pop', { finisher: true }, ['chain'], 2),
];
export const FABLED_IDS = FABLED.map((f) => f.id);

// B1.5 gear-case / pickup props (HOOKS3: defineWeapon in api.js could spread this into every gear_<id> def.props)
export const GEAR_PROPS = {
  tier: { type: 'select', label: 'Tier', default: 'stock', options: TIERS.map((t) => ({ value: t.id, label: t.label })), tip: 'Stock 1 trait / 1 mod slot; Tuned 2 slots; Prime 2 traits + verb variant; Fabled adds a named rule' },
  traits: { type: 'text', label: 'Traits', default: '', tip: 'Override the signature traits (comma list, max 2), e.g. "wide, kindling"' },
  mods: { type: 'text', label: 'Mods', default: '', tip: 'Pre-fitted mod ids (comma list)' },
  locked: { type: 'bool', label: 'Locked', default: false, tip: 'The player cannot drop or swap this weapon (tutorial / puzzle levels)' },
  respawn: { type: 'number', label: 'Respawn (s)', default: 0, min: 0, max: 120, step: 1, tip: 'Seconds before the pickup comes back after it is taken; 0 = once' },
};

// ------------------------------------------------------------------ classification (data-driven re-homing)
const ELEMENT_WORDS = [['fire', /fire|flame|ember|burn|heat|lava|chili|candle|torch|flare|tinder|sun\b|solar|hot/], ['ice', /\bice|frost|snow|freeze|cold|icicle|chill/],
  ['shock', /shock|lightning|electric|storm|thunder|zap|stun|volt|plasma/], ['water', /water|squirt|hose|tide|wet|mist|spray|bubble/],
  ['wind', /wind|gust|fan\b|air|breeze/], ['earth', /earth|stone|rock|sand|mud|tar|obsidian|clay|dirt/], ['light', /light|moon|sun|lantern|mirror|glow|radiant|silver/],
  ['shadow', /shadow|ghost|spook|wisp|dark|gloom|night/]];
export const ELEMENT_IDS = ['fire', 'ice', 'shock', 'water', 'wind', 'earth', 'light', 'shadow'];
const ELEM_ALIAS = { frost: 'ice', storm: 'shock', lightning: 'shock', bloom: 'earth', nature: 'earth', magic: null };
export function weaponElement(rec) {
  if (!rec) return null;
  if (rec.element != null) return ELEM_ALIAS[rec.element] !== undefined ? ELEM_ALIAS[rec.element] : ELEMENT_IDS.includes(rec.element) ? rec.element : null;
  const tags = (rec.tags || []).join(' ').toLowerCase();
  for (const [el, re] of ELEMENT_WORDS) if (re.test(tags)) return el;
  return null;
}
const words = (rec) => `${rec.id} ${(rec.tags || []).join(' ')} ${rec.label || ''}`.toLowerCase();
// ordered rules: [test(w, rec), family, archetype | (w, rec) => archetype]
const RULES = [
  [(w, r) => r.slot === 'back' || r.tool === 'jetpack' || r.tool === 'glider' || /\b(boots|skates?|skis|skateboard|helmet|snowshoes|shoes|unicycle|cloak|cape|garland|pogo)\b/.test(w), 'rig', null],
  [(w) => /\b(camera|photo|whistle|putter|golf|spyglass|scope|making|cocoa|foam finger|hack|signal flags?|hourglass|jump rope|treasure|dig)\b/.test(w) || /bug net|sand_glass|making_wand/.test(w), 'gadget', null],
  [(w) => /instrument|ocarina|xylophone|drum|keytar|honker|plunk|alphorn|boom box|bell hammer|\bhorn|megaphone|music|marimba|yodel/.test(w), 'instruments', (w) => /drum|bonk|boom/.test(w) ? 'drum' : /\bhorn|honker|megaphone|alphorn|roar|howl/.test(w) ? 'horn' : /bell/.test(w) ? 'bell' : 'strings'],
  [(w, r) => r.tool === 'shield' || /\bshield\b|buckler/.test(w), 'shields', (w) => /mirror/.test(w) ? 'mirror' : /tower|bastion|billboard|heavy|kite|sled/.test(w) ? 'tower' : /parry|buckler|wagasa|umbrella|mitt/.test(w) ? 'buckler' : 'discshield'],
  [(w, r) => r.tool === 'grapple' || /grapple|lasso|vine whip|\bwhip\b|kunai rope|tether/.test(w), 'flails', (w) => /lasso|\bwhip\b|vine/.test(w) ? 'lash' : 'anchor'],
  [(w) => /flail|anchor|whisk|wrecking|chain|nunchuk/.test(w), 'flails', (w) => /anchor/.test(w) ? 'anchor' : /whisk|nunchuk|lash/.test(w) ? 'lash' : 'ballchain'],
  [(w, r) => r.kind !== 'tool' && /glove|gauntlet|fist|boxing|punch|tonfa/.test(w), 'fists', (w) => /rocket|steam|piston/.test(w) ? 'pistons' : /claw|grab|grapple/.test(w) ? 'grapplers' : 'boxers'],
  [(w) => /\bbow\b|crossbow|archery|longbow|grapnel bow/.test(w) || /_bow\b|_bow$/.test(w), 'bows', (w) => /crossbow|siege/.test(w) ? 'crossbow' : /long|ranger|dune|archery/.test(w) ? 'longbow' : 'shortbow'],
  [(w) => /boomerang|chakram|discus|\bdisc\b|returns|rocket fist|juggling|ring toss|hoops|parrot|moon sickle|bat-a-pult/.test(w), 'returners', (w) => /chakram|bounce|ring|discus/.test(w) ? 'chakram' : /yo|sickle|juggl/.test(w) ? 'yodisc' : 'boomerang'],
  [(w) => /\bnet\b|bola|glue|tape|snare|trap|smoke pellets/.test(w), 'trappers', (w) => /bola|tape/.test(w) ? 'bola' : /glue|jam|sticky/.test(w) ? 'glue' : /net/.test(w) ? 'net' : 'deployable'],
  [(w) => /wand|staff|censer|candle staff|sun staff|lantern/.test(w), 'staves', (w) => /censer|lantern|candle/.test(w) ? 'censer' : /wand/.test(w) ? 'wand' : 'rod'],
  [(w, r) => !(r.pellets > 1) && /hose|squirt|spray|mister|water cannon|cream|paint|chili|foam|mining laser|gust gun|vac|vacuum|jam jar|frost-pop|pepper|tinder/.test(w), 'streams', (w) => /paint|cream|jam/.test(w) ? 'painter' : /chili|fire|flame|laser|tinder/.test(w) ? 'torch' : /foam|frost|ice|freeze/.test(w) ? 'froster' : 'hose'],
  [(w, r) => r.kind !== 'melee' && /bomb|mortar|keg|grenade|dynamite|explosive|egg|fizz|storm bottle|sugar|rocket pod/.test(w), 'lobbers', (w) => /mortar|avalanche|sugar/.test(w) ? 'mortar' : /keg|dynamite|rocket/.test(w) ? 'keg' : /egg|seed|pod/.test(w) ? 'seedpod' : 'cluster'],
  [(w, r) => (r.kind === 'melee' || /javelin|trident|spear/.test(w)) && /javelin|trident|spear|pike|lance|halberd|polearm|glaive|scythe|\bpoles?\b|reach/.test(w), 'polearms', (w) => /trident|javelin|throw/.test(w) ? 'trident' : /halberd|scythe|glaive|whirl/.test(w) ? 'glaive' : /\bpoles?\b|vault|balance|\bski\b/.test(w) ? 'vaulter' : 'pike'],
  [(w, r) => (r.kind === 'melee' || /shuriken/.test(w)) && /dagger|claws|twin|dual|scissor|picks|shuriken/.test(w), 'twins', (w) => /shuriken|fan|scissor/.test(w) ? 'fans' : /pick|hook|sickle/.test(w) ? 'hooks' : 'fangs'],
  [(w) => /\bbat\b|baseball|cricket|racket|hockey|stick|mallet|broom|spatula|pan\b|\boar\b|spoon|club|curling|lacrosse|lamp-post|toy_mallet|squeaky|shovel|paper fan/.test(w), 'bats', (w) => /racket|pan\b|spatula|lacrosse|reflect|fan/.test(w) ? 'racket' : /mallet|spoon|squeaky|winding/.test(w) ? 'mallet' : /hockey|broom|curling|stick/.test(w) ? 'stick' : 'slugger'],
  [(w, r) => r.kind !== 'ranged' && /hammer|maul|great|claymore|axe|heavy|dumbbell|mace|morning star|pickaxe|cleaver|wrench/.test(w), 'greats', (w) => /\baxe|battle axe|hatchet|claymore|great|cleaver|boarding/.test(w) ? 'cleaver' : /dumbbell|lamp|pillar|tower/.test(w) ? 'pillar' : 'maul'],
  [(w, r) => r.kind === 'melee', 'blades', (w) => /rapier|katana|fast|fencing|toothpick|practice|starter|wooden/.test(w) ? 'quickblade' : /curve|scimitar|crescent|cutlass|sabre|khopesh|scythe/.test(w) ? 'curveblade' : /magic|rune|brush|element|moon|echo|storm|ember|frost|thorn|gale|whirl|dash/.test(w) ? 'echoblade' : 'longblade'],
  [(w, r) => r.kind === 'ranged', 'blasters', (w, r) => r.pellets > 1 || /shotgun|scatter|spread|blunderbuss|confetti|sprinkle/.test(w) ? 'scatter' : r.auto || /auto|smg|gatling|rapid|carbine|repeat|spitter|twin_poppers/.test(w) ? 'repeater' : /rifle|sniper|rail|pierce|coil|rivet gun|lever|bazooka|beam/.test(w) ? 'coilgun' : 'popper'],
  [() => true, 'gadget', null],
];
export function classify(rec) {
  if (!rec) return { family: 'gadget', archetype: null };
  if (rec.family && (FAMILIES[rec.family] || NON_COMBAT[rec.family])) return { family: rec.family, archetype: ARCHETYPES[rec.archetype]?.family === rec.family ? rec.archetype : firstArch(rec.family) };
  const w = words(rec);
  for (const [test, family, arch] of RULES) {
    if (!test(w, rec)) continue;
    return { family, archetype: typeof arch === 'function' ? arch(w, rec) : arch };
  }
  return { family: 'gadget', archetype: null };
}
const firstArch = (f) => ARCHETYPE_IDS.find((a) => ARCHETYPES[a].family === f) || null;
// traits a weapon's own words suggest (in order of preference); the rest of TRAIT_IDS fills in deterministically
const TRAIT_WORDS = [['kindling', /fire|flame|ember|burn|chili|torch|flare|hot|candle/], ['chilling', /ice|frost|snow|freeze|cold/], ['jolting', /shock|lightning|storm|zap|stun|electric|volt|thunder/],
  ['soaking', /water|squirt|hose|tide|mist|spray/], ['gust', /wind|gust|fan|air/], ['lantern', /light|lantern|moon|sun|silver|mirror/], ['lumber', /axe|hatchet|woodcut|cleaver|machete|scythe/],
  ['miner', /pick|mining|drill|miner/], ['reach', /long|reach|pike|lance|spear|whip|lash/], ['wide', /sweep|wide|broom|scythe|whirl|spin|crescent|curved/], ['twin', /twin|dual|pair|double/],
  ['returning', /boomerang|returns|yo|disc|rocket fist/], ['ricochet', /bounce|ricochet|scarab|chakram|cork/], ['splitting', /spread|shotgun|scatter|sprinkle|confetti|cluster/], ['piercer', /pierce|rapier|rail|needle|fork|javelin|bolt/],
  ['marking', /mark|paint|scout|hunter|sniper/], ['gilded', /gold|treasure|prospector|coin|brass|lucky/], ['wetwork', /pirate|tide|swim|harpoon|diving|anchor/], ['rhythm', /music|drum|beat|rhythm|horn|note|bell/],
  ['crowdpleaser', /party|confetti|toy|circus|carni|fan\b|juggl|champ/], ['giantkiller', /heavy|great|maul|crush|demolition|wrecking/], ['heavyhand', /hammer|club|mace|blunt|dumbbell/], ['featherstep', /feather|leaf|kite|origami/],
  ['patient', /duelist|fencing|sniper|patient/], ['springheel', /spring|jump|pogo/], ['skater', /skate|ice|curling|slide/], ['conductor', /metal|wrench|rivet|steam|iron/], ['sapping', /magic|rune|wand|arcane|wisp/],
  ['tallorder', /anti-air|flak|sky|cloud|gust/], ['chain', /bomb|explosive|keg|dynamite|fizz/], ['glass', /glass|crystal|toothpick/], ['anchored', /anchor|tower|bastion|heavy/], ['harvest', /harvest|scythe|sickle|garden/],
  ['momentum', /dash|rush|galeheart|katana/], ['burrowing', /drill|burrow|mole|spade/], ['key', /key|rune|glyph/]];
export function suggestTraits(rec) {
  const w = words(rec), out = [];
  for (const [t, re] of TRAIT_WORDS) if (re.test(w) && !out.includes(t)) out.push(t);
  return out;
}
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export function defaultTraits(rec) {
  const pref = suggestTraits(rec);
  if (pref.length) return [pref[0]];
  return [TRAIT_IDS[hash(rec.id) % TRAIT_IDS.length]];
}

// REHOME: generated by `node dev/qa/w3_combat.mjs --rehome` (classify + suggestTraits + a collision pass over the full
// registry). id -> 'archetype:trait[,trait]' ('rig' / 'gadget' for non-combat gear). Keep it sorted; regenerate after adding weapons.
export const REHOME = {
  gallery_flint: 'popper:kindling,heavyhand',
  gallery_musket: 'popper:tallorder,heavyhand',
  gallery_blunder: 'scatter:heavyhand,lumber',
  gallery_six: 'popper:ricochet,crowdpleaser',
  gallery_pistol: 'popper:skater,key',
  gallery_smg: 'repeater:tallorder,skater',
  gallery_carbine: 'repeater:lumber,heavyhand',
  gallery_pump: 'scatter:heavyhand,giantkiller',
  gallery_scope: 'popper:giantkiller,tallorder',
  gallery_prism: 'repeater:lantern,conductor',
  gallery_comet: 'popper:kindling,giantkiller',
  gallery_wisp: 'popper:lantern,tallorder',
  gallery_rail: 'coilgun:conductor,lumber',
  base_boomerang: 'boomerang:returning',
  base_bow: 'shortbow:key',
  base_club: 'slugger:heavyhand',
  base_confetti_cannon: 'scatter:kindling',
  base_grappling_hook: 'anchor:kindling',
  base_jetpack: 'rig',
  base_pickaxe: 'maul:lumber',
  base_shield: 'discshield:patient',
  base_slingshot: 'popper:kindling',
  base_spear: 'pike:reach',
  base_steel_sword: 'longblade:twin',
  base_toy_blaster: 'popper:twin',
  base_toy_mallet: 'mallet:crowdpleaser',
  base_twin_dagger: 'fangs:twin',
  base_umbrella: 'rig',
  base_water_pistol: 'hose:soaking',
  base_wooden_sword: 'quickblade:twin',
  // the remade ones play like the legacy ones they are named after
  bow: 'shortbow:key', slingshot: 'popper:kindling', squeaky_mallet: 'mallet:crowdpleaser', toy_blaster: 'popper:twin', grappling_hook: 'anchor:kindling', boardwalk_shotgun: 'scatter:heavyhand,giantkiller',
  discus: 'chakram:crowdpleaser',
  carni_balance_pole: 'vaulter:reach',
  carni_big_top_parasol: 'rig',
  carni_confetti_cannon: 'scatter:splitting',
  carni_cork_popgun: 'popper:heavyhand',
  carni_juggling_clubs: 'yodisc:returning',
  carni_ring_toss: 'chakram:jolting',
  carni_ringmaster_cane: 'anchor:crowdpleaser',
  carni_squirt_daisy: 'hose:crowdpleaser',
  carni_strongman_dumbbell: 'pillar:rhythm',
  carni_unicycle: 'rig',
  carni_winding_mallet: 'mallet:gust',
  champ_archery_bow: 'longbow:crowdpleaser',
  champ_ball_launcher: 'popper:crowdpleaser',
  champ_baseball_bat: 'slugger:crowdpleaser',
  champ_boxing_gloves: 'boxers:crowdpleaser',
  champ_cricket_bat: 'slugger:giantkiller',
  champ_curling_broom: 'stick:chilling',
  champ_discus: 'chakram:returning',
  champ_foam_finger: 'gadget',
  champ_golf_club: 'gadget',
  champ_hockey_stick: 'stick:crowdpleaser',
  champ_javelin_thrower: 'trident:reach',
  champ_jump_rope: 'gadget',
  champ_lacrosse_stick: 'racket:crowdpleaser',
  champ_paintball_marker: 'painter:marking',
  champ_pogo_stick: 'rig',
  champ_puck_slinger: 'stick:crowdpleaser',
  champ_roller_skates: 'rig',
  champ_skateboard: 'rig',
  champ_tennis_racket: 'racket:key',
  cloud_anchor_flail: 'anchor:wetwork',
  cloud_boarding_pike: 'pike:tallorder',
  cloud_cadet_sabre: 'quickblade:tallorder',
  cloud_flare_pistol: 'popper:tallorder',
  cloud_grapnel_bow: 'anchor:tallorder',
  cloud_gust_gun: 'hose:gust',
  cloud_rivet_carbine: 'repeater:conductor',
  cloud_signal_flags: 'gadget',
  cloud_sky_shield: 'buckler:tallorder',
  cloud_storm_bottle: 'cluster:jolting',
  cloud_wing_pack: 'rig',
  crumb_bottlecap_pogo: 'rig',
  crumb_chili_squirter: 'torch:kindling',
  crumb_cream_cannon: 'painter:reach',
  crumb_fork_javelins: 'trident:piercer',
  crumb_frost_pop_blaster: 'froster:chilling',
  crumb_jam_splatter: 'painter:piercer',
  crumb_oven_mitt_shield: 'buckler:gilded',
  crumb_pepper_shaker: 'scatter:jolting',
  crumb_spatula: 'racket:heavyhand',
  crumb_sprinkle_shotgun: 'scatter:harvest',
  crumb_sugar_mortar: 'mortar:reach',
  crumb_tea_towel_glider: 'rig',
  crumb_toothpick_rapier: 'quickblade:miner',
  crumb_whisk_flail: 'lash:wide',
  crumb_wooden_spoon: 'mallet:heavyhand',
  dune_crescent_blade: 'curveblade:returning',
  dune_dune_bow: 'longbow:twin',
  dune_feather_fan: 'rig',
  dune_glyph_chakram: 'chakram:ricochet',
  dune_gust_censer: 'censer:gust',
  dune_lapis_spear: 'trident:chilling',
  dune_mirror_shield: 'mirror:lantern',
  dune_obsidian_maul: 'maul:giantkiller',
  dune_sand_glass: 'gadget',
  dune_scarab_sling: 'popper:ricochet',
  dune_sun_staff: 'rod:lantern',
  fern_blowpipe: 'popper:wetwork',
  fern_bola_vines: 'bola:reach',
  fern_bone_club: 'slugger:returning',
  fern_boomerang: 'boomerang:twin',
  fern_flint_axe: 'cleaver:lumber',
  fern_flint_tinder: 'torch:gust',
  fern_leaf_glider: 'rig',
  fern_roar_horn: 'horn:rhythm',
  fern_sabre_claws: 'fangs:reach',
  fern_shell_shield: 'discshield:conductor',
  fern_sling_egg: 'seedpod:heavyhand',
  fern_stone_spear: 'trident:featherstep',
  fern_tar_bombs: 'cluster:chain',
  fern_vine_whip: 'lash:reach',
  fold_brush_sword: 'echoblade:momentum',
  fold_candle_wand: 'censer:kindling',
  fold_crayon_blaster: 'repeater:returning',
  fold_glue_gun: 'glue:kindling',
  fold_mister: 'hose:gilded',
  fold_paper_fan: 'racket:gust',
  fold_paper_glider: 'rig',
  fold_pencil_spear: 'pike:gust',
  fold_rubber_band: 'popper:wide',
  fold_scissor_blades: 'fans:twin',
  fold_shuriken_toss: 'fans:featherstep',
  fold_stamp_hammer: 'maul:heavyhand',
  fold_tape_launcher: 'bola:piercer',
  fold_wagasa_shield: 'buckler:anchored',
  frost_alphorn: 'horn:chilling',
  frost_avalanche_mortar: 'mortar:chilling',
  frost_cocoa_flask: 'gadget',
  frost_curling_broom: 'stick:chilling',
  frost_ember_lantern: 'censer:chilling',
  frost_ice_picks: 'hooks:chilling',
  frost_icicle_javelins: 'trident:chilling',
  frost_racing_skis: 'rig',
  frost_ski_poles: 'vaulter:chilling',
  frost_sled_shield: 'tower:chilling',
  frost_snow_shovel: 'slugger:chilling',
  frost_snowball_sling: 'popper:chilling',
  frost_snowshoes: 'rig',
  fun_bonk_drum: 'drum:rhythm',
  fun_brass_honker: 'horn:gilded',
  fun_ocarina: 'strings:rhythm',
  fun_plunkulele: 'strings:returning',
  fun_xylophone: 'strings:crowdpleaser',
  fun_zap_keytar: 'strings:jolting',
  gloom_bat_a_pult: 'boomerang:kindling',
  gloom_bell_hammer: 'bell:jolting',
  gloom_candle_staff: 'censer:lantern',
  gloom_garlic_garland: 'rig',
  gloom_ghost_net: 'net:skater',
  gloom_howl_horn: 'horn:miner',
  gloom_lantern: 'censer:lantern',
  gloom_moon_sickle: 'yodisc:lantern',
  gloom_scythe: 'glaive:lantern',
  gloom_seed_spitter: 'repeater:splitting',
  gloom_shadow_cloak: 'rig',
  gloom_silver_rapier: 'quickblade:lantern',
  gloom_spook_vac: 'hose:patient',
  gloom_sweeping_broom: 'stick:wide',
  gloom_wisp_wand: 'wand:sapping',
  gulch_bola: 'bola:burrowing',
  gulch_dynamite_satchel: 'keg:chain',
  gulch_gatling_crank: 'repeater:giantkiller',
  gulch_hot_poker: 'pike:kindling,reach',
  gulch_lasso: 'lash:springheel',
  gulch_lever_rifle: 'coilgun:burrowing',
  gulch_pickaxe: 'maul:miner',
  gulch_prospector_pan: 'racket:gilded',
  gulch_rivet_gun: 'repeater:gilded',
  gulch_scattergun: 'scatter:chain',
  gulch_six_popper: 'popper:key',
  gulch_slingshot: 'popper:kindling',
  gulch_steam_gauntlet: 'pistons:conductor',
  home_can: 'gadget',
  home_net: 'gadget',
  home_rod: 'gadget',
  home_shovel: 'slugger:lumber',
  making_trap_kit: 'gadget',
  making_wand: 'gadget',
  pal_bug_net: 'gadget',
  realm_battle_axe: 'cleaver:wide',
  realm_bomb_sling: 'cluster:chain',
  realm_buckler: 'buckler:skater',
  realm_claymore: 'cleaver:giantkiller',
  realm_crossbow: 'crossbow:sapping',
  realm_dash_sword: 'echoblade:lantern',
  realm_ember_staff: 'rod:kindling',
  realm_emberbrand: 'echoblade:kindling',
  realm_falchion: 'longblade:giantkiller',
  realm_flail: 'ballchain:wide',
  realm_flame_bow: 'shortbow:kindling',
  realm_frost_staff: 'rod:chilling',
  realm_frostfang: 'curveblade:chilling',
  realm_greatsword: 'cleaver:anchored',
  realm_halberd: 'glaive:harvest',
  realm_hand_and_half: 'longblade:soaking',
  realm_hatchet: 'cleaver:lantern',
  realm_kite_shield: 'tower:featherstep',
  realm_lance: 'pike:skater',
  realm_longbow: 'longbow:reach',
  realm_longsword: 'longblade:reach',
  realm_mace: 'maul:featherstep',
  realm_mallet: 'maul:jolting',
  realm_morning_star: 'maul:kindling',
  realm_practice_sword: 'quickblade:chilling',
  realm_rapier: 'quickblade:patient',
  realm_runeblade: 'echoblade:kindling',
  realm_scimitar: 'curveblade:wide',
  realm_short_sword: 'longblade:tallorder',
  realm_spear: 'pike:heavyhand',
  realm_storm_staff: 'rod:jolting',
  realm_stormcaller: 'echoblade:jolting',
  realm_thorn_wand: 'wand:rhythm',
  realm_thornblade: 'echoblade:rhythm',
  realm_tower_shield: 'tower:giantkiller',
  realm_twin_daggers: 'fangs:miner',
  realm_wand_sparks: 'wand:skater',
  realm_war_hammer: 'maul:anchored',
  realm_whirl_blade: 'glaive:gust',
  sc_putter: 'gadget',
  snap_camera: 'gadget',
  stable_whistle: 'gadget',
  star_arc_baton: 'stick:jolting',
  star_bubble_helmet: 'rig',
  star_drone_buddy: 'rig',
  star_freeze_foam: 'froster:soaking',
  star_grav_boots: 'rig',
  star_jetpack: 'rig',
  star_mining_laser: 'torch:miner',
  star_pip_blaster: 'popper:jolting',
  star_plasma_wrench: 'maul:conductor',
  star_pulse_rifle: 'repeater:key',
  star_rocket_pod: 'keg:chain',
  star_scatter_beam: 'scatter:crowdpleaser',
  star_tether_gun: 'anchor:glass',
  star_thud_maul: 'maul:giantkiller',
  stomp_beam_bazooka: 'coilgun:piercer',
  stomp_billboard_shield: 'tower:tallorder',
  stomp_claw_gloves: 'grapplers:reach',
  stomp_corps_blaster: 'popper:chilling',
  stomp_corps_jetpack: 'rig',
  stomp_fizz_launcher: 'cluster:springheel',
  stomp_hydrant_hose: 'hose:glass',
  stomp_lamp_post_club: 'slugger:wide',
  stomp_megaphone: 'horn:reach',
  stomp_rocket_fist: 'pistons:returning',
  stomp_shrink_pistol: 'popper:sapping',
  stomp_train_nunchuk: 'lash:heavyhand',
  stomp_wrecking_flail: 'ballchain:giantkiller',
  tide_anchor_flail: 'anchor:soaking',
  tide_blunderbuss: 'scatter:soaking',
  tide_boarding_axe: 'cleaver:soaking',
  tide_cork_popper: 'popper:ricochet',
  tide_cutlass: 'curveblade:soaking',
  tide_diving_helm: 'rig',
  tide_harpoon_grapple: 'anchor:twin',
  tide_keg_launcher: 'keg:soaking',
  tide_net_thrower: 'net:soaking',
  tide_oar: 'slugger:soaking',
  tide_parrot_scout: 'boomerang:soaking',
  tide_rapier: 'quickblade:soaking',
  tide_shovel: 'gadget',
  tide_spyglass: 'gadget',
  tide_trident: 'trident:jolting',
  tide_twin_cutlasses: 'fangs:soaking',
  tide_twin_poppers: 'repeater:soaking',
  volt_boom_box: 'drum:jolting',
  volt_grapple_gun: 'anchor:jolting',
  volt_hack_glove: 'gadget',
  volt_hover_cape: 'rig',
  volt_katana: 'quickblade:jolting',
  volt_kunai_rope: 'anchor:skater',
  volt_paint_blaster: 'painter:jolting',
  volt_plasma_smg: 'repeater:jolting',
  volt_rail_lance: 'coilgun:jolting',
  volt_shuriken: 'fans:jolting',
  volt_smoke_pellets: 'deployable:jolting',
  volt_stun_tonfas: 'boxers:jolting',
  volt_water_cannon: 'hose:jolting',
};
const REHOME_OVERRIDES = {}; // hand placements that win over REHOME (the generator's own overrides are baked into REHOME) // hand placements that win over REHOME (design doc examples live in REHOME already)

const INFO = new WeakMap();
// weaponInfo(rec | id) -> { family, archetype, traits[], element, fam, arch, combat (bool) }
export function weaponInfo(recOrId, getRec) {
  const rec = typeof recOrId === 'string' ? getRec?.(recOrId) ?? null : recOrId;
  if (!rec) return null;
  let i = INFO.get(rec); if (i) return i;
  let family, archetype, traits;
  const row = REHOME_OVERRIDES[rec.id] ?? REHOME[rec.id];
  if (rec.family) { const c = classify(rec); family = c.family; archetype = c.archetype; }
  else if (typeof row === 'string') {
    const [a, t] = row.split(':');
    if (a === 'rig' || a === 'gadget') family = a, archetype = null; else if (ARCHETYPES[a]) { archetype = a; family = ARCHETYPES[a].family; }
    traits = t ? t.split(',').filter((x) => TRAITS[x]) : null;
  }
  if (!family) { const c = classify(rec); family = c.family; archetype = c.archetype; }
  if (Array.isArray(rec.traits)) traits = rec.traits.filter((x) => TRAITS[x]);
  const combat = !!FAMILIES[family];
  if (!traits) traits = combat ? defaultTraits(rec) : [];
  i = { family, archetype, traits: traits.slice(0, 2), element: weaponElement(rec), fam: FAMILIES[family] || NON_COMBAT[family] || null, arch: ARCHETYPES[archetype] || null, combat };
  INFO.set(rec, i);
  return i;
}
// distinctness key used by the lint (D.3): (archetype, sorted traits, element)
export const distinctKey = (i) => `${i.archetype}|${[...i.traits].sort().join('+')}|${i.element || '-'}`;
