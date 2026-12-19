// stomp collectibles (bolt coin, grow candy, corps keycard, battery heart, city medal, energy cell) and physics props
// (toy car, toy bus, taxi, fizz keg, traffic cone, toy brick). The stomp_token comes from _base/magic.js.
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { defineProp } from '../../systems/api.js';
import { C, S, FR, ball, cylC, coneC, hazardStripes } from './models.js';
import { activeMonster, cityState } from './rampage.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };

class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, tags: extra.tags || [], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: extra.spin ?? 3, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});

function boltCoin(kit, r = 0.32) {
  const g = kit.group(); const geo = new THREE.CylinderGeometry(r, r, r * 0.25, 6); geo.rotateX(Math.PI / 2);
  g.add(kit.mesh(geo, C.gold, { emissive: 0x553300 }));
  const hole = cylC(kit, r * 0.4, r * 0.4, r * 0.3, C.steelDark, 12); hole.rotation.x = Math.PI / 2; g.add(hole);
  return g;
}
export const boltCoinDef = item('stomp_bolt_coin', 'Bolt Coin', 'Golden hex-nut coin from Big Stomp Boulevard (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => kit.group(spinG(kit, 0.5, boltCoin(kit))),
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.1 }); burst(ctx, 'sparkle', p, { count: 6, color: C.gold }); report(ctx, 'bolt_coin'); },
  { r: 0.45, spin: 4, tags: ['coin', 'money', 'nut'] });
export const growCandy = item('stomp_grow_candy', 'Grow Candy', 'Fizzy monster candy: +40 Rampage Meter while in a monster suit (otherwise a heart)', [0.8, 1, 0.8],
  (part, kit) => { const c = kit.blob(0.26, C.beam, { emissive: 0x2a5a00 }, 1.2, 1, 1); c.position.y = -0.26; const w1 = coneC(kit, 0.14, 0.25, C.purple, 6); w1.rotation.z = Math.PI / 2; w1.position.set(-0.38, 0, 0); const w2 = coneC(kit, 0.14, 0.25, C.purple, 6); w2.rotation.z = -Math.PI / 2; w2.position.set(0.38, 0, 0); return kit.group(spinG(kit, 0.5, c, w1, w2), kit.at(kit.sparkleRing(0.42, C.beam), 0, 0.05, 0)); },
  (ctx, it) => { const p = toWorld(it, 0, 0.5, 0); const m = activeMonster(ctx); if (m) { m.feed(40, p); toast(ctx, 'Grow Candy! +40 Rampage'); } else { ctx.game?.heal?.(1); } sound(ctx, 'powerup', { pos: p }); burst(ctx, 'magic', p, { count: 14, color: C.beam }); report(ctx, 'grow_candy'); },
  { r: 0.5, spin: 2.5, tags: ['candy', 'powerup', 'rampage', 'grow'] });
export const keycard = item('stomp_corps_keycard', 'Corps Keycard', 'Defence Corps keycard: opens locked doors (counts as a key)', [0.7, 1.1, 0.3],
  (part, kit) => { const card = S(kit).panel(0.5, 0.34, 0.04, C.corps, 0.03); card.position.y = -0.17; const st = kit.box(0.5, 0.06, 0.05, C.hazard); st.position.y = 0.02; const chip = kit.box(0.12, 0.1, 0.05, C.gold); chip.position.set(-0.12, -0.1, 0.01); return kit.group(spinG(kit, 0.6, card, st, chip)); },
  (ctx, it) => { ctx.game?.addKey?.(); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: C.corps }); report(ctx, 'keycard'); },
  { r: 0.45, spin: 2.5, tags: ['key', 'card', 'unlock'] });
export const batteryHeart = item('stomp_battery_heart', 'Battery Heart', 'Heart-shaped toy battery: restores a heart (and repairs a monster suit)', [0.8, 1, 0.8],
  (part, kit) => { const h = kit.heart(0.28, C.red); h.position.y = -0.25; h.scale.z = 0.7; const band = kit.box(0.46, 0.07, 0.24, C.steel); band.position.y = -0.1; const cap = kit.box(0.1, 0.09, 0.08, C.steel); cap.position.set(-0.1, 0.04, 0); const plus = kit.group(kit.box(0.12, 0.035, 0.03, 0xffffff), kit.box(0.035, 0.12, 0.03, 0xffffff)); plus.position.set(0.0, -0.21, 0.13); return kit.group(spinG(kit, 0.55, h, band, cap, plus)); }, // p2: a battery (steel band, + terminal, + mark), not just a heart
  (ctx, it) => { const m = activeMonster(ctx); if (m) m.hullV = Math.min(m.maxHull, m.hullV + 2); else ctx.game?.heal?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: C.red }); },
  { r: 0.5, spin: 2, tags: ['heart', 'health', 'battery'] });
export const cityMedal = item('stomp_city_medal', 'Key to the City', 'Mayor\'s golden key-medal (+5 coins)', [0.9, 1.1, 0.3],
  (part, kit) => { const d = boltCoin(kit, 0.4); const rib = kit.box(0.2, 0.35, 0.03, C.pink); rib.position.set(0, 0.45, -0.03); return kit.group(spinG(kit, 0.6, d, rib)); },
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'coin', { pos: p, pitch: 1.5 }); burst(ctx, 'confetti', p, { count: 14 }); report(ctx, 'medal'); },
  { r: 0.5, spin: 2, tags: ['coin', 'medal', 'treasure'] });
export const energyCell = item('stomp_energy_cell', 'Corps Energy Cell', 'Refills ammo for your active blaster / bazooka / hose', [0.6, 1, 0.6],
  (part, kit) => { const c = kit.cyl(0.16, 0.16, 0.45, C.corps, 10); c.position.y = -0.22; const g = kit.cyl(0.12, 0.12, 0.3, 0x7fe8ff, 10, { emissive: 0x7fe8ff }); g.position.y = -0.15; const t = kit.cyl(0.06, 0.06, 0.08, C.hazard, 8); t.position.y = 0.23; return kit.group(spinG(kit, 0.5, c, g, t)); },
  (ctx, it) => { const eq = ctx.equipment; const id = eq?.active; const ok = id && Number.isFinite(eq.ammo?.(id)); if (ok) eq.addAmmo(id, 15); sound(ctx, 'reload', { pos: toWorld(it, 0, 0.5, 0) }); toast(ctx, ok ? '+15 ammo' : 'Energy cell (nothing to recharge)'); },
  { r: 0.45, spin: 2, tags: ['ammo', 'battery', 'refill'] });
export const cityReport = item('stomp_damage_report', 'Damage Report', 'Clipboard tally: shows how much of the city you have flattened', [0.7, 1, 0.3],
  (part, kit) => { const b = S(kit).panel(0.45, 0.6, 0.05, C.trunk, 0.03); b.position.y = -0.3; const pa = kit.box(0.38, 0.45, 0.02, C.white); pa.position.set(0, -0.25, 0.03); const cl = kit.box(0.2, 0.06, 0.06, C.steel); cl.position.y = 0.28; return kit.group(spinG(kit, 0.55, b, pa, cl)); },
  (ctx) => { const st = cityState(ctx); toast(ctx, `Damage report: ${st.broken} things wrecked, rampage score ${Math.round(st.score)}`); sound(ctx, 'ui', {}); },
  { r: 0.45, spin: 1.5, tags: ['info', 'score', 'clipboard'] });
export const ITEMS = [boltCoinDef, growCandy, keycard, batteryHeart, cityMedal, energyCell, cityReport];

// ============================================================ props
const carMesh = (kit, w, h, len, c, roof = C.cream) => {
  const g = kit.group(); const body = kit.roundedBox(w, h * 0.5, len, h * 0.15, c); body.position.y = h * 0.15; g.add(body);
  const cab = kit.roundedBox(w * 0.8, h * 0.4, len * 0.55, h * 0.12, roof); cab.position.set(0, h * 0.6, -len * 0.05); g.add(cab);
  const ws = kit.box(w * 0.7, h * 0.28, 0.03, C.glass); ws.position.set(0, h * 0.66, len * 0.23); g.add(ws);
  for (const sx of [-1, 1]) for (const z of [-0.32, 0.32]) { const wh = cylC(kit, h * 0.2, h * 0.2, w * 0.15, C.ink, 10); wh.rotation.z = Math.PI / 2; wh.position.set(sx * w * 0.45, h * 0.2, z * len); g.add(wh); }
  for (const sx of [-1, 1]) { const hl = ball(kit, h * 0.07, C.lemon, { emissive: C.lemon }); hl.position.set(sx * w * 0.3, h * 0.35, len / 2); g.add(hl); }
  return g;
};
const PR = (spec) => defineProp({ franchise: FR, category: 'items', ...spec });
export const toyCar = PR({ id: 'stomp_toy_car', label: 'Toy Car', description: 'Pastel toy car: carry it, throw it at Corps tanks (blunt 2)', shape: 'box', radius: 0.55, height: 0.7, mass: 2, bounce: 0.3, carry: 'overhead', kickable: true, throwSpeed: 14, hit: { kind: 'blunt', damage: 2 }, tags: ['car', 'vehicle', 'throwable', 'toy'],
  buildMesh: (kit) => carMesh(kit, 0.75, 0.7, 1.1, C.pink) });
export const taxi = PR({ id: 'stomp_toy_taxi', label: 'Toy Taxi', description: 'Hazard-yellow toy taxi (throwable)', shape: 'box', radius: 0.55, height: 0.75, mass: 2, bounce: 0.3, carry: 'overhead', hit: { kind: 'blunt', damage: 2 }, tags: ['car', 'taxi', 'throwable'],
  buildMesh: (kit) => { const g = carMesh(kit, 0.75, 0.75, 1.1, C.hazard, C.hazard); const sign = kit.box(0.3, 0.1, 0.12, C.ink); sign.position.set(0, 0.82, 0); g.add(sign); return g; } });
export const toyBus = PR({ id: 'stomp_toy_bus', label: 'Toy Bus', description: 'Heavy double-decker toy bus: a monster-grade missile (blunt 3)', shape: 'box', radius: 0.7, height: 1.2, mass: 5, bounce: 0.2, carry: 'overhead', throwSpeed: 11, hit: { kind: 'blunt', damage: 3 }, tags: ['bus', 'vehicle', 'heavy', 'throwable'],
  buildMesh: (kit) => { const g = kit.group(); const b = kit.roundedBox(0.9, 1.1, 1.4, 0.12, C.red); b.position.y = 0.1; g.add(b); for (const y of [0.45, 0.85]) for (const sx of [-1, 1]) { const w = kit.box(0.02, 0.22, 1.1, C.glass); w.position.set(sx * 0.46, y, 0); g.add(w); } for (const sx of [-1, 1]) for (const z of [-0.45, 0.45]) { const wh = cylC(kit, 0.15, 0.15, 0.1, C.ink, 10); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.42, 0.15, z); g.add(wh); } return g; } });
export const fizzKeg = PR({ id: 'stomp_fizz_keg', label: 'Fizz Keg', description: 'Shaken soda keg: lights when grabbed or hit, then BOOMS (throw it at a tank!)', shape: 'box', radius: 0.35, height: 0.8, mass: 1.5, bounce: 0.3, carry: 'overhead', fuse: 3, blast: 3, respawn: true, hit: { kind: 'explosion', damage: 3 }, tags: ['bomb', 'soda', 'explosive'],
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.32, 0.32, 0.75, C.lemon, 14)); const st = hazardStripes(kit, 0.66, 0.12, 0.66, 6); st.position.y = 0.35; g.add(st); const cap = kit.cyl(0.12, 0.15, 0.12, C.red, 10); cap.position.y = 0.75; g.add(cap); return g; } });
export const coneProp = PR({ id: 'stomp_traffic_cone', label: 'City Traffic Cone', description: 'Kickable traffic cone', shape: 'box', radius: 0.3, height: 0.7, mass: 0.4, bounce: 0.5, carry: 'hand', kickable: true, tags: ['cone', 'kick', 'street'],
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.box(0.55, 0.06, 0.55, C.ink)); const c = kit.cone(0.27, 0.65, C.orange, 12); c.position.y = 0.06; g.add(c); const b = kit.cyl(0.16, 0.19, 0.1, C.white, 12); b.position.y = 0.3; g.add(b); return g; } });
export const toyBrick = PR({ id: 'stomp_toy_brick', label: 'Toy Brick', description: 'Chunky building brick: stack, carry, throw', shape: 'box', radius: 0.4, height: 0.5, mass: 1, bounce: 0.2, carry: 'overhead', hit: { kind: 'blunt', damage: 1 }, tags: ['brick', 'block', 'throwable'],
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.roundedBox(0.8, 0.45, 0.8, 0.05, C.sky)); for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) { const s = kit.cyl(0.1, 0.1, 0.08, C.sky, 10); s.position.set(x, 0.45, z); g.add(s); } return g; } });
export const PROPS = [toyCar, taxi, toyBus, fizzKeg, coneProp, toyBrick];
