// fold collectibles: paper coin, crane gem, seal stamp (opens Wax-Seal Doors), heart envelope, tape-roll ammo, origami star
// (+ the generic fold_token from _base/magic.js) and the throwable props (defineProp).
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { defineProp } from '../../systems/api.js';
import { C, FK, sheet, tri, facet, gem, pyramid, crane, lantern, at, M } from './models.js';
import { foldState } from './paper.js';
import { slowPlayer } from './status.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
class Item extends Collectible { constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; } onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } } }
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, tags: ['paper', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: extra.spin ?? 3, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});

export const paperCoin = item('fold_paper_coin', 'Paper Coin', 'A gold-foil folded coin (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => { const c = kit.cyl(0.32, 0.32, 0.08, kit.mat(C.gold, { emissive: 0x553300 }), 8); c.rotation.x = Math.PI / 2; c.position.y = 0; const st = facet(kit, 0.14, C.red, 1, 1, 0.3); st.position.set(0, -0.14, 0.05); return kit.group(spinG(kit, 0.5, c, st)); },
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.1 }); burst(ctx, 'sparkle', p, { count: 6, color: C.gold }); report(ctx, 'paper_coin'); },
  { r: 0.45, spin: 4, tags: ['coin', 'gold', 'money'] });

export const craneGem = item('fold_paper_crane_gem', 'Golden Crane', 'A tiny gold-leaf origami crane (+5 coins)', [1, 1.1, 1],
  (part, kit) => { const c = crane(kit, C.gold, 0.6, C.yellow); c.position.y = -0.2; return kit.group(spinG(kit, 0.45, c), at(kit.sparkleRing(0.45, 0xffffff), 0, 0.05, 0)); },
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.5 }); burst(ctx, 'confetti', p, { count: 12 }); report(ctx, 'crane_gem'); },
  { r: 0.5, spin: 1.8, tags: ['coin', 'gem', 'treasure', 'crane'] });

export const sealStamp = item('fold_seal_stamp', 'Seal Stamp', 'A red wax-seal stamp: opens one Wax-Seal Door (counts as a key)', [0.8, 1.1, 0.8],
  (part, kit) => { const g = kit.group(); const h = kit.cyl(0.08, 0.1, 0.4, C.wood, 8); h.position.y = 0.1; g.add(h); const k = kit.sphere(0.12, C.wood); k.position.y = 0.45; g.add(k); const b = kit.cyl(0.22, 0.22, 0.12, kit.mat(C.red, { emissive: 0x400000 }), 12); b.position.y = -0.04; g.add(b); return kit.group(spinG(kit, 0.4, g)); },
  (ctx, it) => { const s = foldState(ctx); s.seals = (s.seals || 0) + 1; ctx.game?.addKey?.(); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: C.red }); toast(ctx, 'Seal Stamp! It opens a Wax-Seal Door'); report(ctx, 'seal_stamp'); },
  { r: 0.45, spin: 2, tags: ['key', 'stamp', 'seal', 'unlock'] });

export const heartEnvelope = item('fold_heart_envelope', 'Heart Envelope', 'A love-letter envelope sealed with a heart: restores 1 heart', [0.9, 1, 0.4],
  (part, kit) => { const g = kit.group(); const env = sheet(kit, 0.7, 0.45, 0.05, C.pink); env.position.y = -0.22; g.add(env); const flap = tri(kit, 0.7, 0.3, 0xffb0c8); flap.rotation.z = Math.PI; flap.position.set(0, 0.23, 0.03); g.add(flap); const h = kit.heart(0.12, kit.mat(C.red, { emissive: 0x400010 })); h.position.set(0, -0.05, 0.05); g.add(h); return kit.group(spinG(kit, 0.5, g)); },
  (ctx, it) => { ctx.game?.heal?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: C.pink }); report(ctx, 'heart'); },
  { r: 0.45, spin: 2, tags: ['heart', 'health', 'heal'] });

export const tapeAmmo = item('fold_tape_roll_ammo', 'Tape Refill', 'A roll of tape: refills ammo for your paper weapons', [0.8, 0.8, 0.8],
  (part, kit) => { const r = kit.torus(0.22, 0.08, M(kit, 'stripes')); r.rotation.x = Math.PI / 2; r.position.y = -0.1; return kit.group(spinG(kit, 0.45, r)); },
  (ctx, it) => { const eq = ctx.equipment; for (const id of ['fold_tape_launcher', 'fold_glue_gun']) { try { if (eq?.has?.(id)) eq.addAmmo?.(id, 10); } catch (e) {} } const p = toWorld(it, 0, 0.4, 0); sound(ctx, 'reload', { pos: p }); burst(ctx, 'sparkle', p, { count: 6, color: C.blue }); report(ctx, 'tape'); },
  { r: 0.45, spin: 3, tags: ['ammo', 'tape', 'refill'] });

export const origamiStar = item('fold_origami_star', 'Origami Star', 'A lucky folded paper star (+10 coins and a sparkle shower)', [1, 1.2, 1],
  (part, kit) => { const s = kit.star(0.45, 0.2, kit.mat(C.yellow, { emissive: 0x664400 })); return kit.group(spinG(kit, 0.6, s)); },
  (ctx, it) => { ctx.game?.addCoins?.(10); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'star', { pos: p }); burst(ctx, 'confetti', p, { count: 20 }); report(ctx, 'origami_star'); },
  { r: 0.55, spin: 2.5, tags: ['star', 'lucky', 'treasure'] });

export const ITEMS = [paperCoin, craneGem, sealStamp, heartEnvelope, tapeAmmo, origamiStar];

// ============================================================ props (carry / kick / throw)
const pw = (kit, r, m) => { const s = kit.group(m); s.name = 'spin'; s.position.y = r; m.position.y -= r; return kit.group(s); };
const area = (ctx, el, pos, r) => { try { ctx.elements?.area?.(pos, r, el, { from: ctx.player }); } catch (e) {} };
export const PROPS = [
  defineProp({ id: 'fold_crumple_ball_prop', franchise: 'fold', label: 'Paper Ball', category: 'sports', radius: 0.35, mass: 0.3, bounce: 0.55, shape: 'ball', kickable: true, carry: 'overhead', tags: ['ball', 'paper', 'kick'],
    description: 'A scrunched-up paper ball: kick it, throw it, shoot it into a bin', buildMesh: (kit) => pw(kit, 0.35, gem(kit, 0.35, C.paper, 1)) }),
  defineProp({ id: 'fold_card_crate', franchise: 'fold', label: 'Card Crate', radius: 0.45, mass: 1.5, bounce: 0.15, shape: 'box', roll: false, kickable: true, carry: 'overhead', tags: ['crate', 'box', 'stack'],
    description: 'A light cardboard crate: stack it, stand on it, throw it',
    buildMesh: (kit) => { const g = kit.group(sheet(kit, 0.9, 0.9, 0.9, 'card')); const t = kit.box(0.2, 0.92, 0.92, kit.mat(0xd8c08a, { transparent: true, opacity: 0.85 })); g.add(t); return pw(kit, 0.45, g); } }),
  defineProp({ id: 'fold_ink_bottle', franchise: 'fold', label: 'Ink Bottle', radius: 0.25, mass: 0.6, bounce: 0.2, shape: 'oval', carry: 'hand', throwSpeed: 15, hit: { kind: 'water', damage: 1 }, tags: ['ink', 'water', 'throw', 'splash'],
    description: 'Throw it: SPLOSH! Soaks paper foes, douses fires',
    onImpact: (prop, info, ctx) => { if ((info?.speed ?? 0) < 5) return; area(ctx, 'water', prop.pos, 2.4); try { ctx.particles?.burst('splash', prop.pos.clone().setY(prop.pos.y + 0.3), { count: 16, color: C.inkBlue }); ctx.audio?.play('splash', { pos: prop.pos }); } catch (e) {} },
    buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.2, 0.22, 0.32, kit.mat(0x2a3a6a, { transparent: true, opacity: 0.9 }), 8)); const n = kit.cyl(0.1, 0.12, 0.1, C.ink, 8); n.position.y = 0.32; g.add(n); const l = kit.box(0.2, 0.12, 0.02, C.paper); l.position.set(0, 0.12, 0.21); g.add(l); return pw(kit, 0.22, g); } }),
  defineProp({ id: 'fold_paper_lantern_prop', franchise: 'fold', label: 'Paper Lantern', radius: 0.3, mass: 0.3, bounce: 0.2, shape: 'oval', carry: 'hand', throwSpeed: 12, hit: { kind: 'fire', damage: 1 }, tags: ['lantern', 'fire', 'light', 'throw'],
    description: 'A lit paper lantern. Carry it for light... or throw it to set paper alight',
    onImpact: (prop, info, ctx) => { if ((info?.speed ?? 0) < 6) return; area(ctx, 'fire', prop.pos, 2); try { ctx.particles?.burst('fire', prop.pos.clone().setY(prop.pos.y + 0.3), { count: 10 }); } catch (e) {} },
    buildMesh: (kit) => pw(kit, 0.28, lantern(kit, 0.26, 0.45, C.red, true)) }),
  defineProp({ id: 'fold_glue_pot', franchise: 'fold', label: 'Glue Pot', radius: 0.3, mass: 0.8, bounce: 0.1, shape: 'oval', carry: 'hand', throwSpeed: 13, tags: ['glue', 'sticky', 'throw'],
    description: 'Throw it at foes to glue them in place',
    onImpact: (prop, info, ctx) => { if ((info?.speed ?? 0) < 5) return; for (const e of ctx.world?.entitiesInRadius?.(prop.pos, 2.2, (e) => e.isEnemy && !e.dead && !e.isBoss) || []) e.stopT = Math.max(e.stopT || 0, 3); try { ctx.particles?.burst('splash', prop.pos.clone().setY(prop.pos.y + 0.2), { count: 12, color: C.glue }); } catch (e) {} },
    buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.25, 0.28, 0.4, C.paper, 10)); const lid = kit.cyl(0.27, 0.27, 0.06, C.orange, 10); lid.position.y = 0.4; g.add(lid); const brush2 = kit.cyl(0.03, 0.03, 0.4, C.wood, 5); brush2.position.set(0.1, 0.4, 0); brush2.rotation.z = -0.3; g.add(brush2); return pw(kit, 0.25, g); } }),
  defineProp({ id: 'fold_water_balloon', franchise: 'fold', label: 'Paper Water Bomb', radius: 0.3, mass: 0.5, bounce: 0.1, shape: 'ball', kickable: true, carry: 'overhead', throwSpeed: 14, hit: { kind: 'water', damage: 1 }, tags: ['water', 'balloon', 'origami', 'splash'],
    description: 'A folded paper water bomb: bursts on impact, soaking paper and dousing fires',
    onImpact: (prop, info, ctx) => { if ((info?.speed ?? 0) < 6) return; area(ctx, 'water', prop.pos, 2.6); try { ctx.particles?.burst('splash', prop.pos.clone().setY(prop.pos.y + 0.3), { count: 18 }); ctx.audio?.play('splash', { pos: prop.pos, pitch: 1.3 }); } catch (e) {} },
    buildMesh: (kit) => pw(kit, 0.3, facet(kit, 0.3, C.blue, 1, 1, 1)) }),
];
