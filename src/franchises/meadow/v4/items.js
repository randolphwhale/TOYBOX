// meadow Wave 4B items, power suits and rides (franchises_A.md 1.6 to 1.8). One verb each:
//   Items: Watering Can (waters what is near it), Magic Bean (throw: a 5 m beanstalk sprouts where it lands), Honey Jar (feed a
//     Beehive Gate), Golden Seed (plant it in a seed-trigger Beanstalk Seed), Lantern Beetle Jar (reveals hidden burrows), Acorn
//     (bouncy throwable), Four-Leaf Clover (+1 heart container), Milk Bottle (heals 2), Wind-Up Key (freezes nearby clockwork
//     for 4 s), Turnip (pull it: a fixed surprise), Meadow Medal (challenge medal, counts for Collect goals), Petal (100 = a heart)
//   Suits (defineSuit, src/play/player/suits.js): Bumble Suit (hover on stamina, stick to honey, buzz dash), Sproutling Suit
//     (plant your own leaf step in mid-air). Pickups from kit_suits.js suitPickupDef (an app-chunk file, not a pack).
//   Rides (defineVehicle): Clover Kart (the reference kart), Old Chug (tractor buggy), Bumblecopter (heli), Lily Punt (boat),
//     Dandelion Glider (glider), Snailback (class-unique walker that nothing can bump).
import * as THREE from 'three';
import { defineProp } from '../../../systems/api.js';
import { defineVehicle } from '../../../systems/vehicles/index.js';
import { defineSuit, hasTag } from '../../../play/player/suits.js';
import { SUIT_STATES } from '../../../play/player/states.js';
import { suitPickupDef } from '../../../parts/kit_suits.js';
import { Collectible, toWorld, burst, sound } from '../../../gfx/partkit.js';
import { liveSet, Mech, num } from '../../../parts/mech_util.js';
import { sensorCyl, climbVolume, oneWay } from '../../../collision/shapes.js';
import { MW, TAU, clamp, n0, CN, at, flower, leafPad, eyes, TAGS } from './common.js';
import { rewindTable } from '../../../play/rewindOrder.js';

const v1 = new THREE.Vector3();
const spinMesh = (kit, y, build) => { const s = kit.group(); s.name = 'spin'; s.position.y = y; build(s); return kit.group(s); };
// carry / throw props (systems/api.js defineProp) with an optional per-entity hook (registers in a liveSet, watches its own pos)
function carry(spec, hook) { const d = defineProp({ franchise: 'meadow', category: 'items', ...spec, tags: TAGS(...(spec.tags || [])) }); if (!d) return null; if (hook) { const mk = d.create; d.create = (part, ctx) => { const e = mk(part, ctx); try { hook(e, ctx); } catch (er) { console.error(er); } return e; }; } return d; }
const register = (e, ctx, set, extra = {}) => { const rec = { get alive() { return e.alive !== false && !e._removed; }, get pos() { return e.pos; }, ...extra }; liveSet(ctx, set).add(rec); };

const wateringCan = carry({ id: 'meadow_watering_can', label: 'Watering Can', description: 'A green watering can that never runs dry: carry it (or set it down) next to a Sprout Block or Beanstalk Seed and it waters it.', radius: 0.32, height: 0.6, mass: 0.8, bounce: 0.15, shape: 'box', carry: 'hand', throwSpeed: 9, tags: ['water', 'can', 'grow', 'carry', 'tool'],
  buildMesh: (kit) => spinMesh(kit, 0.3, (s) => { s.add(at(kit.cyl(0.25, 0.28, 0.45, 0x4caf50, 12), 0, -0.3, 0)); const sp = kit.cyl(0.035, 0.05, 0.5, 0x4caf50, 6); sp.position.set(0, -0.15, 0.25); sp.rotation.x = 1.0; s.add(sp); s.add(at(kit.cyl(0.08, 0.06, 0.06, 0x3a8a3a, 8), 0, 0.08, 0.58, 1.0)); s.add(at(kit.torus(0.16, 0.03, 0x3a8a3a), 0, 0.12, -0.15, 0, Math.PI / 2)); }) },
  (e, ctx) => register(e, ctx, 'meadow_water', { waters: (pos) => e.pos.distanceTo(pos) < 2.6 }));
// Magic Bean: lands, settles, sprouts a mini stalk (hidden part) and is used up
class MiniStalk extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = Math.max(1, num(part, 'life', 12)); this.g = 0; this.st = this.object3D.getObjectByName('st'); this.setCollidersEnabled(false); }
  step(dt) { this.g = Math.min(1, this.g + dt / 0.6); if (this.st) this.st.scale.y = Math.max(0.01, this.g); if (this.g >= 1 && !this._on) { this._on = true; this.setCollidersEnabled(true); } if (this.t > this.life) { this.sfx('pop', { pitch: 0.7 }); this.destroy(); } else if (this.life - this.t < 1) this.object3D.visible = Math.floor(this.t * 10) % 2 === 0; }
}
const miniStalk = { id: 'meadow_mini_stalk', category: 'contraptions', hidden: true, franchise: 'meadow', label: 'Bean Sprout', description: 'A 5 m beanstalk grown from a Magic Bean: climb it, stand on its top leaf. Wilts after its time.', size: [1.6, 5.3, 1.6], scaleMode: 'none', tags: TAGS('beanstalk', 'climb'),
  props: { life: CN('Lasts (s)', 12, 1, 120, 1, 'Seconds before it wilts') }, colliders: () => [climbVolume('pole', 0.6, 5, 0.6), oneWay(1.6, 0.25, 1.6, [0, 5, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); const st = kit.group(); st.name = 'st'; st.add(kit.cyl(0.2, 0.26, 5, MW.stem, 8)); for (let y = 0.8; y < 5; y += 1.1) { const l = leafPad(kit, 0.35); l.position.set((y % 2.2 > 1 ? 1 : -1) * 0.35, y, 0); st.add(l); } const top = leafPad(kit, 0.85); top.position.y = 5.0; st.add(top); g.add(st); return g; },
  create: (part, ctx) => new MiniStalk(part, ctx) };
const magicBean = carry({ id: 'meadow_magic_bean', label: 'Magic Bean', description: 'A speckled magic bean. Throw it or set it down: once it settles on the ground a 5 m beanstalk shoots up right there (climb it, stand on the top leaf), wilting after a while.', radius: 0.18, height: 0.3, mass: 0.4, bounce: 0.2, shape: 'oval', carry: 'hand', throwSpeed: 13, tags: ['bean', 'beanstalk', 'grow', 'throw', 'climb'],
  buildMesh: (kit) => spinMesh(kit, 0.16, (s) => { s.add(at(kit.blob(0.16, 0x9a5ad8, undefined, 1.4, 1, 1), 0, -0.16, 0)); for (let i = 0; i < 4; i++) s.add(at(kit.sphere(0.03, MW.sun), -0.12 + i * 0.08, 0.02 - (i % 2) * 0.05, 0.12)); }) },
  (e, ctx) => { const up = e.update.bind(e); let still = 0; e.update = (dt, c) => { up(dt, c); if (e._sprouted || e.carriedBy) { still = 0; return; } const v = e.body?.vel; still = v && e.body.grounded && Math.hypot(v.x, v.y, v.z) < 0.4 ? still + dt : 0; if (still > 0.6) { e._sprouted = true; try { ctx.spawn?.('meadow_mini_stalk', { pos: [e.pos.x, e.pos.y, e.pos.z], rot: 0, yaw: 0, props: {} }); } catch (er) {} burst(ctx, 'leaf', e.pos, { count: 12, speed: 4 }); sound(ctx, 'grow', { pos: e.pos }); try { ctx.despawn?.(e); } catch (er) {} } }; });
const honeyJar = carry({ id: 'meadow_honey_jar', label: 'Honey Jar', description: 'A jar of golden meadow honey. Carry it (or throw it) into a Beehive Gate to fill one of its lamps.', radius: 0.26, height: 0.5, mass: 0.7, bounce: 0.1, shape: 'box', carry: 'hand', throwSpeed: 10, tags: ['honey', 'jar', 'deliver', 'quest', 'carry'],
  buildMesh: (kit) => spinMesh(kit, 0.25, (s) => { s.add(at(kit.cyl(0.22, 0.24, 0.38, MW.honey, 12, { transparent: true, opacity: 0.92 }), 0, -0.25, 0)); s.add(at(kit.cyl(0.25, 0.25, 0.08, MW.red, 12), 0, 0.12, 0)); s.add(at(kit.box(0.3, 0.14, 0.02, MW.cream), 0, -0.12, 0.235)); }) });
const goldenSeed = carry({ id: 'meadow_golden_seed', label: 'Golden Seed', description: 'The seed of the Great Beanstalk: heavy and warm. Carry it to a Beanstalk Seed set to grow with "seed" and it is planted (key item of the Sky Garden quest).', radius: 0.3, height: 0.5, mass: 1.2, bounce: 0.1, shape: 'oval', carry: 'overhead', throwSpeed: 8, tags: ['seed', 'golden', 'key item', 'quest', 'beanstalk'],
  buildMesh: (kit) => spinMesh(kit, 0.3, (s) => { s.add(at(kit.blob(0.26, MW.sun, { emissive: 0x806010 }, 1, 1.3, 1), 0, -0.3, 0)); s.add(at(leafPad(kit, 0.12), 0.08, 0.38, 0)); }) },
  (e, ctx) => register(e, ctx, 'meadow_seed', { plant: () => { try { if (e.carriedBy) e.carriedBy.release?.(); } catch (er) {} try { ctx.despawn?.(e); } catch (er) {} } }));
const lanternJar = carry({ id: 'meadow_lantern_jar', label: 'Lantern Beetle Jar', description: 'A jar with a sleepy glowing beetle in it. Carry it underground: hidden Burrow Holes within 5 m of it show themselves.', radius: 0.24, height: 0.5, mass: 0.6, bounce: 0.1, shape: 'box', carry: 'hand', throwSpeed: 8, tags: ['lantern', 'light', 'beetle', 'reveal', 'secret', 'burrow'],
  buildMesh: (kit) => spinMesh(kit, 0.25, (s) => { s.add(at(kit.cyl(0.2, 0.2, 0.36, 0xdff4ff, 12, { transparent: true, opacity: 0.5 }), 0, -0.25, 0)); s.add(at(kit.blob(0.1, 0xffd860, { emissive: 0xc09010 }, 1, 0.8, 1.2), 0, -0.12, 0)); s.add(at(kit.cyl(0.21, 0.21, 0.06, MW.bark, 12), 0, 0.1, 0)); s.add(at(kit.torus(0.1, 0.02, MW.bark), 0, 0.16, 0, 0, Math.PI / 2)); }) },
  (e, ctx) => register(e, ctx, 'meadow_lantern'));
const acorn = carry({ id: 'meadow_acorn', label: 'Acorn', description: 'A glossy acorn that bounces like a rubber ball: throw it to ricochet off walls and bonk things.', radius: 0.2, height: 0.36, mass: 0.4, bounce: 0.85, shape: 'ball', carry: 'hand', throwSpeed: 16, hit: { kind: 'blunt', damage: 1 }, tags: ['acorn', 'throw', 'bounce', 'nut'],
  buildMesh: (kit) => spinMesh(kit, 0.2, (s) => { s.add(at(kit.blob(0.18, MW.wood, undefined, 1, 1.1, 1), 0, -0.2, 0)); s.add(at(kit.blob(0.19, MW.bark, undefined, 1, 0.5, 1), 0, 0.08, 0)); }) });

// collectibles
class Pick extends Collectible {
  constructor(part, ctx, fn, o = {}) { super(part, ctx, { spinRate: 2, bobAmp: 0.1, radius: 0.55, centerY: 0.5, ...o }); this.fn = fn; }
  onCollect(ctx) { const p = toWorld(this, 0, 0.5, 0); try { this.fn(ctx, this, p); } catch (e) { console.error(e); } }
}
const P = (id, label, description, size, build, fn, o = {}) => ({ id, category: 'items', franchise: 'meadow', label, description, size, scaleMode: 'none', tier: o.tier ?? 0, tags: TAGS('pickup', ...(o.tags || [])), props: o.props || {},
  buildMesh: (part, kit) => spinMesh(kit, o.y ?? 0.45, (s) => build(kit, s)), colliders: () => [sensorCyl(0.5, 1)], create: (part, ctx) => (o.Cls ? new o.Cls(part, ctx) : new Pick(part, ctx, fn)) });
const report = (ctx, tag) => { try { ctx.objectives?.report?.('collect', { tag, tags: [tag] }); } catch (e) {} };
const petals = rewindTable(new WeakMap());
class WindKey extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 3, radius: 0.55, centerY: 0.5 }); this.R = n0(part.props?.radius, 12); this.dur = n0(part.props?.time, 4); this.frozen = []; this.ft = 0; }
  onCollect(ctx) { const c = toWorld(this, 0, 0.5, 0); for (const e of ctx.world?.entities || []) if ((e.isClockwork || e.members) && e.pos && e.pos.distanceTo(c) < this.R && e.onRuleAction) { try { if (e.onRuleAction('motionStop', {})) this.frozen.push(e); } catch (er) {} } sound(ctx, 'clock', { pos: c }); burst(ctx, 'sparkle', c, { count: 16, color: MW.sun }); this.object3D.visible = false; }
  afterCollect(dt) { this.ft += dt; if (this.ft >= this.dur) { for (const e of this.frozen) { try { e.onRuleAction('motionStart', {}); } catch (er) {} } this.frozen.length = 0; this.gone(); } }
}
export const ITEM_DEFS = [wateringCan, magicBean, miniStalk, honeyJar, goldenSeed, lanternJar, acorn,
  P('meadow_four_leaf_clover', 'Four-Leaf Clover', 'A lucky four-leaf clover: one more heart container for the rest of the level (up to 6), and it fills it.', [0.9, 1, 0.9],
    (kit, s) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; s.add(at(kit.blob(0.17, 0x3cc04a, undefined, 1, 0.25, 1.2), Math.sin(a) * 0.15, -0.1, Math.cos(a) * 0.15, 0, a)); } s.add(at(kit.cyl(0.02, 0.02, 0.3, MW.stem, 4), 0, -0.4, 0)); },
    (ctx, me, p) => { const g = ctx.game; if (g) { g.maxHearts = Math.min(6, (g.maxHearts ?? 3) + 1); g.heal?.(1); } sound(ctx, 'oneup', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: 0x3cc04a }); }, { tags: ['clover', 'heart', 'luck', 'upgrade'], tier: 1 }),
  P('meadow_milk_bottle', 'Milk Bottle', 'A cold bottle of farm milk: heals two hearts.', [0.8, 1, 0.8],
    (kit, s) => { s.add(at(kit.cyl(0.14, 0.16, 0.4, 0xffffff, 10), 0, -0.3, 0)); s.add(at(kit.cyl(0.08, 0.12, 0.12, 0xffffff, 10), 0, 0.1, 0)); s.add(at(kit.cyl(0.09, 0.09, 0.05, MW.blue, 10), 0, 0.22, 0)); },
    (ctx, me, p) => { ctx.game?.heal?.(2); sound(ctx, 'oneup', { pos: p, pitch: 1.2 }); burst(ctx, 'sparkle', p, { count: 10, color: 0xffffff }); }, { tags: ['milk', 'heal', 'health', 'food'] }),
  { ...P('meadow_windup_key', 'Wind-Up Key', 'A big brass wind-up key: grab it and every clockwork critter and machine within its radius stops dead for a few seconds.', [0.9, 1, 0.9],
    (kit, s) => { s.add(at(kit.cyl(0.05, 0.05, 0.5, 0xd8b04a, 8), 0, -0.4, 0)); for (const sx of [-1, 1]) s.add(at(kit.torus(0.16, 0.05, 0xd8b04a), sx * 0.17, -0.06, 0, 0, Math.PI / 2)); }, null, { tags: ['key', 'clockwork', 'freeze', 'time', 'stop'], tier: 1, Cls: WindKey, props: { radius: CN('Radius (m)', 12, 2, 40, 1, 'Clockwork within this distance stops'), time: CN('Stops for (s)', 4, 1, 20, 0.5, 'How long they stay stopped') } }) },
  P('meadow_turnip', 'Turnip', 'A turnip with its leaves sticking out of the soil: pull it up for a surprise (its Surprise prop picks which, so a level is the same every time).', [0.9, 0.8, 0.9],
    (kit, s) => { s.add(at(kit.blob(0.2, 0xf4e8f0, undefined, 1, 0.7, 1), 0, -0.35, 0)); s.add(at(kit.blob(0.2, 0xb060b0, undefined, 1, 0.3, 1), 0, -0.2, 0)); for (let i = 0; i < 3; i++) s.add(at(kit.blob(0.12, MW.leaf, undefined, 0.5, 2, 0.4), (i - 1) * 0.08, -0.05, 0, 0, 0, (i - 1) * 0.4)); },
    (ctx, me, p) => { const k = me.part.props?.surprise || 'coins'; const t = { coins: 'coin_line', heart: 'heart', acorn: 'meadow_acorn', bean: 'meadow_magic_bean' }[k] || 'coin'; try { ctx.spawn?.(t, { pos: [p.x, p.y + 0.4, p.z], rot: 0, yaw: 0, props: t === 'coin_line' ? { count: 5, spacing: 0.8, arc: 1 } : {} }); } catch (e) {} sound(ctx, 'pop', { pos: p }); burst(ctx, 'dust', p, { count: 8 }); },
    { tags: ['turnip', 'vegetable', 'pull', 'surprise'], y: 0.4, props: { surprise: { type: 'select', label: 'Surprise', options: ['coins', 'heart', 'acorn', 'bean'], default: 'coins', tip: 'What pops out' } } }),
  P('meadow_medal', 'Meadow Medal', 'A gold rosette medal for clearing a tricky bit of course: counts for Collect goals with the tag "medal".', [0.9, 1.2, 0.9],
    (kit, s) => { s.add(at(kit.cyl(0.25, 0.25, 0.06, MW.sun, 16, { emissive: 0x806010 }), 0, -0.1, 0, Math.PI / 2)); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; s.add(at(kit.blob(0.08, MW.blue, undefined, 1, 1, 0.3), Math.sin(a) * 0.32, Math.cos(a) * 0.32 + 0.15, -0.02)); } for (const sx of [-1, 1]) s.add(at(kit.box(0.1, 0.35, 0.02, MW.blue), sx * 0.08, -0.5, 0, 0, 0, sx * 0.25)); },
    (ctx, me, p) => { report(ctx, 'medal'); sound(ctx, 'star', { pos: p }); burst(ctx, 'star', p, { count: 10 }); }, { tags: ['medal', 'challenge', 'collect', 'reward'], tier: 1 }),
  P('meadow_petal', 'Petal', 'A drifting flower petal. Collect Goal tag "petal"; every 100 in a level give you a heart (or one more heart container when full).', [0.6, 0.6, 0.6],
    (kit, s) => { s.add(at(kit.blob(0.16, MW.pink, undefined, 1, 0.2, 1.6), 0, -0.05, 0, 0.6)); },
    (ctx, me, p) => { const n = (petals.get(ctx) || 0) + 1; petals.set(ctx, n); report(ctx, 'petal'); sound(ctx, 'coin', { pos: p, pitch: 1.5, volume: 0.5 }); if (n % 100 === 0) { const g = ctx.game; if (g) { if ((g.hearts ?? 0) >= (g.maxHearts ?? 3)) g.maxHearts = Math.min(6, (g.maxHearts ?? 3) + 1); g.heal?.(1); } sound(ctx, 'oneup', { pos: p }); } }, { tags: ['petal', 'collect', 'counter', 'flower'], y: 0.3 }),
].filter(Boolean);

// ================================================================== power suits
const isAir = (p) => !p.grounded || p._isAir?.(p.state);
const BUSY = new Set(['swim', 'ledge', 'climb', 'pound', 'poundLand', 'hurt', 'bonk', 'held', 'mounted', 'dead']);
const plainAir = (p) => isAir(p) && !SUIT_STATES.has(p.state) && !BUSY.has(p.state);
defineSuit({
  id: 'meadow_bumble', label: 'Bumble', color: 0xf5b52e, accent: 0x2b2b3a, P: 1, franchise: 'meadow', aspects: ['air', 'nature'], tags: ['meadow', 'bee', 'hover'],
  verb: 'Hold Jump in the air to buzz and hover for a moment (stamina refills on the ground); you stick to Honey Walls instead of sliding',
  actionHint: 'Buzz dash: a quick straight dart through the air (once per jump)', limit: 'Hover stamina is short: plan your landing',
  course: 'Gaps a little too wide, honey shafts, bee hives',
  gauge: (p) => { const d = p.suit?.data; return d && d.st != null && d.st < 1.6 ? clamp(d.st / 1.6, 0, 1) : null; },
  step(p, dt, input) {
    const d = p.suit.data; if (d.st == null) d.st = 1.6; if (p.grounded) { d.st = Math.min(1.6, d.st + dt * 3); d.dashed = false; }
    if (plainAir(p) && input.jump?.held && p.vel.y < 0.5 && d.st > 0 && p.controlLock <= 0) { d.st -= dt; p.vel.y += (1.2 - p.vel.y) * Math.min(1, dt * 10); if ((d.fx = (d.fx || 0) - dt) <= 0) { d.fx = 0.1; p._burst?.('sparkle', p.pos, { count: 1, color: 0xf5b52e, speed: 0.5 }); } }
    if (isAir(p) && p.wallT < 0.08 && hasTag(p.body?.wallCollider, 'honey') && p.vel.y < 0) p.vel.y = 0;
    return false;
  },
  action(p) {
    const d = p.suit.data; if (d.dashed || BUSY.has(p.state)) return false; d.dashed = !p.grounded;
    const f = p.forward; p.vel.x = f.x * 15; p.vel.z = f.z * 15; p.vel.y = Math.max(p.vel.y, 2); p.grounded = false; if (p.body) p.body.grounded = false;
    p._audio?.('whoosh', { pitch: 1.8, volume: 0.5 }); p._burst?.('sparkle', p.pos, { count: 6, color: 0xf5b52e }); p.model?.squash?.(1.2); p._move_?.('buzzDash'); return true;
  },
});
defineSuit({
  id: 'meadow_sproutling', label: 'Sproutling', color: 0x5ac84a, accent: 0xff8ab8, P: 1, franchise: 'meadow', aspects: ['nature'], tags: ['meadow', 'plant', 'leaf', 'grow'],
  verb: 'Grow your own steps: plant a leaf platform right under your feet, even in mid-air',
  actionHint: 'Plant a leaf step under you (one per jump, three at a time; each wilts after 4 s)', limit: 'Leaves wilt quickly and you only get one per jump',
  course: 'Bottomless gaps, tall shafts, missing steps',
  step(p) { if (p.grounded) p.suit.data.used = false; return false; },
  action(p) {
    const d = p.suit.data; if (d.used || BUSY.has(p.state) || p.mounted) return false; d.used = !p.grounded;
    const old = p.suitPropsOf('meadow_leaf_step'); if (old.length >= 3) old[0].remove();
    const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8).scale(1, 0.12, 1.3), new THREE.MeshStandardMaterial({ color: 0x5ac84a, roughness: 0.8 })); m.castShadow = true; m.receiveShadow = true; g.add(m);
    const pink = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff8ab8 })); pink.position.set(0.5, 0.1, 0.5); g.add(pink);
    const y = p.pos.y - 0.12; p.suitProp({ type: 'meadow_leaf_step', tags: ['plant'], pos: v1.set(p.pos.x, y, p.pos.z), life: 4, mesh: g, colliders: [{ shape: 'box', half: [0.95, 1.2], h: 0.24, offset: [0, -0.12, 0], flags: { solid: true, oneWay: true } }] });
    if (!p.grounded && p.vel.y < 0) p.vel.y = 0; p._audio?.('grow', { pitch: 1.4, volume: 0.5 }); p._burst?.('leaf', p.pos, { count: 8, speed: 2 }); p._move_?.('leafStep'); return true;
  },
});
export const SUIT_DEFS = [suitPickupDef('meadow_bumble', { franchise: 'meadow', tags: TAGS('suit', 'bee', 'hover', 'power suit') }), suitPickupDef('meadow_sproutling', { franchise: 'meadow', tags: TAGS('suit', 'plant', 'leaf', 'power suit') })].filter(Boolean);

// ================================================================== rides
const wheel = (kit, g, x, y, z, r, c = MW.dark, hub = MW.sun) => { const w = kit.mesh(new THREE.CylinderGeometry(r, r, 0.3, 14).rotateZ(Math.PI / 2), c); w.position.set(x, y, z); g.add(w); const h = kit.mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.34, 8).rotateZ(Math.PI / 2), hub); h.position.set(x, y, z); g.add(h); };
const V = (o, build) => defineVehicle({ franchise: 'meadow', ...o, tags: TAGS('ride', ...(o.tags || [])), description: o.description + ' Press Interact next to it to get in', buildMesh: (kit) => build(kit) });
export const VEHICLE_DEFS = [
  V({ id: 'meadow_vh_clover_kart', label: 'Clover Kart', class: 'kart', stats: { top: 20, acc: 3.0, turn: 2.4, mass: 4, hull: 4 }, traits: ['balanced'], tier: 1, tags: ['kart', 'clover', 'race'],
    description: 'The reference kart of Wobble Meadows: green tub, clover badge, every stat middling. Drift-hop with Jump.' },
  (kit) => { const g = kit.group(); g.add(at(kit.roundedBox(1.4, 0.45, 2.2, 0.18, 0x3cc04a), 0, 0.35, 0)); g.add(at(kit.roundedBox(0.9, 0.4, 0.7, 0.12, MW.cream), 0, 0.7, -0.35)); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.add(at(kit.blob(0.14, 0x2a9a3a, undefined, 1, 0.25, 1.2), Math.sin(a) * 0.12, 0.81, 0.9 + Math.cos(a) * 0.12, 0, a)); } for (const [x, z] of [[-0.75, 0.75], [0.75, 0.75], [-0.75, -0.75], [0.75, -0.75]]) wheel(kit, g, x, 0.32, z, 0.32); g.add(at(kit.cyl(0.03, 0.03, 0.5, MW.dark, 6), 0, 0.75, 0.3)); g.userData.seat = [0, 0.9, -0.3]; return g; }),
  V({ id: 'meadow_vh_old_chug', label: 'Old Chug', class: 'buggy', stats: { top: 12, acc: 1.6, turn: 1.4, mass: 9, hull: 9 }, traits: ['heavy', 'tow'], tier: 1, tags: ['tractor', 'farm', 'heavy'],
    description: 'A rattly red farm tractor with huge back wheels and a puffing chimney: slow, unstoppable, climbs anything, never knocked aside.' },
  (kit) => { const g = kit.group(); g.add(at(kit.roundedBox(1.1, 0.8, 2.0, 0.12, MW.red), 0, 0.6, 0.3)); g.add(at(kit.roundedBox(1.2, 0.2, 0.9, 0.06, MW.dark), 0, 1.1, -0.6)); g.add(at(kit.cyl(0.09, 0.1, 0.8, MW.dark, 8), 0.3, 1.3, 0.9)); wheel(kit, g, -0.85, 0.75, -0.6, 0.75, MW.dark, MW.sun); wheel(kit, g, 0.85, 0.75, -0.6, 0.75, MW.dark, MW.sun); wheel(kit, g, -0.6, 0.38, 1.0, 0.38); wheel(kit, g, 0.6, 0.38, 1.0, 0.38); g.add(at(kit.box(0.8, 0.1, 0.5, MW.hay), 0, 1.3, -0.6)); g.userData.seat = [0, 1.35, -0.6]; return g; }),
  V({ id: 'meadow_vh_bumblecopter', label: 'Bumblecopter', class: 'heli', stats: { top: 10, acc: 2.0, turn: 1.8, mass: 3, hull: 4 }, traits: ['hover'], tier: 2, tags: ['bee', 'fly', 'helicopter', 'hover'],
    description: 'A tame young Bumblebarge with a saddle: buzzes up, hovers, drifts gently. Slow but steady in the air.' },
  (kit) => { const g = kit.group(); g.add(at(kit.blob(0.75, MW.honey, undefined, 1, 0.75, 1.4), 0, 0.3, 0)); for (const z of [-0.35, 0.25]) g.add(at(kit.torus(0.62, 0.07, MW.dark), 0, 0.85 - 0.69, z)); g.add(at(kit.sphere(0.35, MW.dark), 0, 0.55, 1.0)); const e = eyes(kit, 0.09, 0.14); e.position.set(0, 0.95, 1.28); g.add(e); for (const sx of [-1, 1]) g.add(at(kit.blob(0.55, 0xdff4ff, { transparent: true, opacity: 0.55 }, 1.4, 0.08, 0.7), sx * 0.7, 1.25, -0.1)); g.add(at(kit.roundedBox(0.7, 0.12, 0.7, 0.05, MW.wood), 0, 1.25, -0.1)); g.userData.seat = [0, 1.45, -0.1]; return g; }),
  V({ id: 'meadow_vh_lily_punt', label: 'Lily Punt', class: 'boat', water: 'float', stats: { top: 8, acc: 2.0, turn: 1.6, mass: 3, hull: 5 }, traits: ['pole'], tier: 0, tags: ['boat', 'punt', 'pond', 'brook'],
    description: 'A flat lily-pad punt with a pole: drifts down brooks and across mill ponds.' },
  (kit) => { const g = kit.group(); g.add(at(kit.cyl(1.1, 1.1, 0.25, MW.leaf, 20), 0, 0.05, 0)); g.add(at(kit.box(0.05, 0.03, 1.0, MW.deep), 0, 0.3, 0.55)); g.add(at(flower(kit, 0.25, MW.pink, MW.sun, 7), 0.6, 0.3, -0.5)); const pole = kit.cyl(0.04, 0.04, 2.6, MW.bark, 6); pole.position.set(-0.6, 0.3, -0.2); pole.rotation.z = 0.3; g.add(pole); g.userData.seat = [0, 0.55, 0]; return g; }),
  V({ id: 'meadow_vh_dandelion_glider', label: 'Dandelion Glider', class: 'glider', stats: { top: 14, acc: 1.2, turn: 1.8, mass: 1, hull: 2 }, traits: ['float'], tier: 1, tags: ['glider', 'dandelion', 'float', 'wind'],
    description: 'Hang under a giant dandelion clock and glide: drifts far, sinks slowly, rides every updraft.' },
  (kit) => { const g = kit.group(); g.add(at(kit.blob(1.6, 0xf6faff, { transparent: true, opacity: 0.85 }, 1, 0.45, 1), 0, 2.0, 0)); for (let i = 0; i < 14; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 14) * 1.5; g.add(at(kit.sphere(0.12, 0xffffff), Math.sin(a) * r, 2.5, Math.cos(a) * r)); } g.add(at(kit.cyl(0.05, 0.05, 1.6, MW.stem, 6), 0, 0.5, 0)); g.add(at(kit.box(0.8, 0.06, 0.06, MW.stem), 0, 0.5, 0)); g.userData.seat = [0, 0.0, 0]; return g; }),
  V({ id: 'meadow_vh_snailback', label: 'Snailback', class: 'mech', stats: { top: 4, acc: 1.0, turn: 1.2, mass: 12, hull: 12 }, traits: ['steady'], tier: 2, tags: ['snail', 'mount', 'walker', 'slow', 'steady'],
    description: 'Ride a giant garden snail in a saddle on its shell: walking pace, but nothing can knock it over or push it aside, and its slime foot grips any slope.',
    hooks: { hitReact: () => true } },
  (kit) => { const g = kit.group(); g.add(at(kit.blob(0.7, 0x9ad0a0, undefined, 1, 0.5, 2.4), 0, 0, 0)); g.add(at(kit.blob(1.05, MW.orange, undefined, 0.85, 1, 1), 0, 0.45, -0.3)); for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) g.add(at(kit.torus(0.75 - i * 0.22, 0.07, 0xffc070), sx * 0.88, 1.5 - (0.75 - i * 0.22) - 0.07 + 0.0, -0.3, 0, Math.PI / 2)); g.add(at(kit.sphere(0.35, 0x9ad0a0), 0, 0.5, 1.35)); for (const sx of [-1, 1]) { g.add(at(kit.cyl(0.04, 0.04, 0.5, 0x9ad0a0, 5), sx * 0.15, 1.1, 1.45)); g.add(at(kit.sphere(0.07, MW.dark), sx * 0.15, 1.55, 1.45)); } g.add(at(kit.roundedBox(0.7, 0.14, 0.8, 0.05, MW.red), 0, 2.4, -0.3)); g.userData.seat = [0, 2.6, -0.3]; return g; }),
].filter(Boolean);
