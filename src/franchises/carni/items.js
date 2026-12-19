// carni collectibles (ticket, golden ticket, cotton candy, spare spring, brass key, prize plush, music roll) and physics
// props (juggling ball, prize crate, circus drum, bowling pin, firework crate). carni_token comes from _base/magic.js.
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { defineProp } from '../../systems/api.js';
import { K, C, FR, ball, cylC, coneC, torusC, windKey, jugglePin, circusDrum, stripeCone, bulb } from './models.js';
import { addWinds, windables, toast, windState } from './windup.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, tags: ['carnival', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: extra.spin ?? 3, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});
function ticketMesh(kit, gold = false) {
  const F = K(kit); const g = kit.group(); const c = gold ? 'gold' : 'crimson';
  const t = F.panel(0.62, 0.34, 0.04, c, 0.03); t.position.y = -0.17; g.add(t); const inner = kit.box(0.48, 0.22, 0.05, F.m(gold ? 'bulb' : 'cream')); inner.position.y = -0.11; g.add(inner);
  for (const sx of [-1, 1]) { const notch = cylC(kit, 0.06, 0.06, 0.06, F.m(gold ? 'brassDark' : 'crimsonDark'), 10); notch.rotation.x = Math.PI / 2; notch.position.set(sx * 0.31, 0, 0); g.add(notch); }
  const st = kit.star(0.07, 0.02, F.m(gold ? 'crimson' : 'gold')); st.position.set(0, -0.08, 0.03); g.add(st);
  if (gold) { const s = kit.sparkleRing(0.45, C.bulb); s.rotation.x = Math.PI / 2; g.add(s); }
  return g;
}
export const ticket = item('carni_ticket', 'Ride Ticket', 'Striped carnival ticket (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => kit.group(spinG(kit, 0.5, ticketMesh(kit))),
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.2 }); burst(ctx, 'sparkle', p, { count: 6, color: C.crimson }); report(ctx, 'ticket'); },
  { r: 0.45, spin: 4, tags: ['coin', 'money', 'ticket'] });
export const goldenTicket = item('carni_golden_ticket', 'Golden Ticket', 'Rare golden ride ticket (+5 coins)', [0.9, 1.1, 0.3],
  (part, kit) => kit.group(spinG(kit, 0.55, ticketMesh(kit, true))),
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.55, 0); sound(ctx, 'coin', { pos: p, pitch: 1.6 }); burst(ctx, 'confetti', p, { count: 16 }); report(ctx, 'golden_ticket'); },
  { r: 0.5, spin: 3, tier: 1, tags: ['coin', 'money', 'ticket', 'treasure'] });
export const cottonCandy = item('carni_cotton_candy', 'Cotton Candy', 'Fluffy pink cotton candy on a cone: restores a heart', [0.8, 1.2, 0.8],
  (part, kit) => { const F = K(kit); const c = coneC(kit, 0.08, 0.4, F.m('cream'), 8); c.rotation.x = Math.PI; c.position.y = -0.2; const fl = kit.blob(0.26, F.m('pink'), undefined, 1, 1.1, 1); fl.position.y = -0.02; const fl2 = ball(kit, 0.14, F.m('pink')); fl2.position.set(0.15, 0.32, 0.05); return kit.group(spinG(kit, 0.45, c, fl, fl2)); },
  (ctx, it) => { ctx.game?.heal?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: C.pink }); report(ctx, 'cotton_candy'); },
  { r: 0.45, spin: 2, tags: ['heart', 'health', 'food', 'candy'] });
export const spareSpring = item('carni_spare_spring', 'Spare Spring', 'Coiled brass mainspring: +2 winds to the Key Keeper\'s allowance (or, with no allowance, instantly winds the nearest key)', [0.8, 1, 0.8],
  (part, kit) => { const F = K(kit); const g = kit.group(); for (let i = 0; i < 4; i++) { const t = torusC(kit, 0.22 - i * 0.03, 0.03, F.m('brass'), undefined, 16); t.rotation.x = Math.PI / 2; t.position.y = -0.2 + i * 0.1; g.add(t); } const k = windKey(kit, 0.45, 'gold'); k.rotation.x = -Math.PI / 2; k.position.y = 0.15; g.add(k); return kit.group(spinG(kit, 0.45, g)); },
  (ctx, it) => {
    const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'unlock', { pos: p, pitch: 1.3 }); burst(ctx, 'sparkle', p, { count: 12, color: C.brass }); report(ctx, 'spring');
    if (addWinds(ctx, 2)) { toast(ctx, '+2 winds!'); return; }
    let best = null, bd = 10; for (const w of windables(ctx)) { if (w.disabled || w.ent.alive === false) continue; const d = w.keyPos().distanceTo(p); if (d < bd) { bd = d; best = w; } }
    if (best && best.wind('item', true)) toast(ctx, 'The spring winds the nearest key!'); else toast(ctx, 'Spare Spring (nothing nearby to wind)');
  }, { r: 0.45, spin: 2.5, tags: ['windup', 'spring', 'wind', 'powerup'] });
export const brassKey = item('carni_brass_key', 'Carnival Brass Key', 'Ornate brass key (counts as a key for locked doors)', [0.7, 1.1, 0.3],
  (part, kit) => { const F = K(kit); const g = kit.group(); const sh = kit.box(0.06, 0.45, 0.05, F.m('brass')); sh.position.y = -0.35; g.add(sh); const bow = torusC(kit, 0.14, 0.04, F.m('brass'), undefined, 14); bow.position.y = 0.15; g.add(bow); for (const y of [-0.3, -0.2]) { const t = kit.box(0.12, 0.05, 0.05, F.m('brass')); t.position.set(0.08, y, 0); g.add(t); } const gem = ball(kit, 0.05, F.m('crimson')); gem.position.y = 0.15; g.add(gem); return kit.group(spinG(kit, 0.6, g)); },
  (ctx, it) => { ctx.game?.addKey?.(); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: C.brass }); report(ctx, 'brass_key'); },
  { r: 0.45, spin: 2.5, tags: ['key', 'unlock'] });
export const prizePlush = item('carni_prize_plush', 'Prize Plush', 'Giant fairground prize bear with a bow (+3 coins, counts as a prize)', [1, 1.3, 1],
  (part, kit) => { const F = K(kit); const g = kit.group(); const b = kit.blob(0.25, F.m('pink'), undefined, 1, 1.1, 0.9); b.position.y = -0.45; g.add(b); const h = ball(kit, 0.2, F.m('pink')); h.position.y = 0.05; g.add(h); for (const sx of [-1, 1]) { const e = ball(kit, 0.08, F.m('pink')); e.position.set(sx * 0.15, 0.22, 0); g.add(e); } const m = ball(kit, 0.07, F.m('cream')); m.position.set(0, 0.0, 0.17); g.add(m); const bow = kit.blob(0.07, F.m('teal'), undefined, 2.2, 1, 0.6); bow.position.set(0, -0.13, 0.17); g.add(bow); const e2 = F.eyes('button'); e2.scale.setScalar(0.35); e2.position.set(0, 0.1, 0.17); g.add(e2); return kit.group(spinG(kit, 0.55, g)); },
  (ctx, it) => { ctx.game?.addCoins?.(3); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'cheer', { pos: p, pitch: 1.3 }); burst(ctx, 'confetti', p, { count: 20 }); report(ctx, 'prize'); toast(ctx, 'You won a Prize Plush!'); },
  { r: 0.5, spin: 1.5, tier: 1, tags: ['prize', 'coin', 'plush', 'treasure'] });
export const musicRoll = item('carni_music_roll', 'Calliope Music Roll', 'Punched paper roll for the steam organ: refills 50 mana', [0.8, 1, 0.8],
  (part, kit) => { const F = K(kit); const g = kit.group(); const r = cylC(kit, 0.14, 0.14, 0.6, F.m('canvas'), 12); r.rotation.z = Math.PI / 2; g.add(r); for (const sx of [-1, 1]) { const c = cylC(kit, 0.17, 0.17, 0.05, F.m('brass'), 12); c.rotation.z = Math.PI / 2; c.position.x = sx * 0.3; g.add(c); } for (let i = 0; i < 5; i++) { const h = kit.box(0.04, 0.02, 0.04, F.m('teal')); h.position.set(-0.2 + i * 0.1, 0.13, (i % 2) * 0.06 - 0.03); g.add(h); } return kit.group(spinG(kit, 0.5, g)); },
  (ctx, it) => { ctx.spells?.addMana?.(50); const p = toWorld(it, 0, 0.5, 0); for (const pitch of [1, 1.26, 1.5]) sound(ctx, 'ui', { pos: p, pitch }); burst(ctx, 'magic', p, { count: 14, color: C.teal }); report(ctx, 'music_roll'); },
  { r: 0.45, spin: 2, tags: ['mana', 'music', 'refill'] });
export const ITEMS = [ticket, goldenTicket, cottonCandy, spareSpring, brassKey, prizePlush, musicRoll];

// ============================================================ props
const PR = (spec) => defineProp({ franchise: FR, category: 'items', ...spec });
export const juggleBall = PR({ id: 'carni_juggling_ball', label: 'Juggling Ball', description: 'Bouncy striped juggling ball: kick it, carry it, throw it', shape: 'ball', radius: 0.3, mass: 0.5, bounce: 0.75, carry: 'hand', kickable: true, category: 'items', tags: ['ball', 'kick', 'bouncy'],
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.3; g.add(s); const b = ball(kit, 0.3, F.m('crimson')); s.add(b); const band = torusC(kit, 0.3, 0.05, F.m('bulb')); s.add(band); const band2 = torusC(kit, 0.3, 0.05, F.m('teal')); band2.rotation.y = Math.PI / 2; s.add(band2); return g; } });
export const prizeCrate = PR({ id: 'carni_prize_crate', label: 'Prize Crate', description: 'Stencilled wooden prize crate: stack it, carry it, throw it', shape: 'box', radius: 0.45, height: 0.9, mass: 1.6, bounce: 0.15, carry: 'overhead', hit: { kind: 'blunt', damage: 1 }, tags: ['crate', 'box', 'throwable'],
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); g.add(F.panel(0.9, 0.9, 0.9, 'wood', 0.04)); for (const z of [-0.46, 0.46]) { const s = kit.star(0.2, 0.02, F.m('bulb')); s.position.set(0, 0.25, z); g.add(s); } const band = kit.box(0.92, 0.1, 0.92, F.m('crimson')); band.position.y = 0.7; g.add(band); return g; } });
export const drumProp = PR({ id: 'carni_drum_prop', label: 'Toy Circus Drum', description: 'Small circus drum: carry it, stand on it, throw it (BOOM)', shape: 'box', radius: 0.4, height: 0.6, mass: 1.2, bounce: 0.4, carry: 'overhead', hit: { kind: 'blunt', damage: 1 }, tags: ['drum', 'throwable', 'step'],
  buildMesh: (kit) => circusDrum(kit, 0.38, 0.55, 'crimson', 'bulb') });
export const bowlingPin = PR({ id: 'carni_bowling_pin', label: 'Juggling Pin', description: 'Oversized juggling pin: kick it over or throw it', shape: 'box', radius: 0.22, height: 0.9, mass: 0.6, bounce: 0.35, carry: 'hand', kickable: true, hit: { kind: 'blunt', damage: 1 }, tags: ['pin', 'kick', 'throwable'],
  buildMesh: (kit) => jugglePin(kit, 0.9, 'white', 'crimson') });
export const fireworkCrate = PR({ id: 'carni_firework_crate', label: 'Firework Crate', description: 'Crate of big-top fireworks: lights when grabbed or hit, then BANGS in confetti (throw it!)', shape: 'box', radius: 0.4, height: 0.8, mass: 1.4, bounce: 0.25, carry: 'overhead', fuse: 3, blast: 3, respawn: true, hit: { kind: 'explosion', damage: 3 }, tags: ['bomb', 'firework', 'explosive'],
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); g.add(F.panel(0.8, 0.55, 0.8, 'teal', 0.04)); for (let i = 0; i < 5; i++) { const r = kit.cyl(0.07, 0.07, 0.45, F.m(['crimson', 'bulb', 'cream'][i % 3]), 8); r.position.set(-0.25 + (i % 3) * 0.25, 0.5, i < 3 ? -0.15 : 0.15); g.add(r); const tip = coneC(kit, 0.08, 0.14, F.m('brass'), 6); tip.position.set(-0.25 + (i % 3) * 0.25, 1.02, i < 3 ? -0.15 : 0.15); g.add(tip); } const st = kit.star(0.15, 0.02, F.m('bulb')); st.position.set(0, 0.2, 0.41); g.add(st); return g; } });
export const PROPS = [juggleBall, prizeCrate, drumProp, bowlingPin, fireworkCrate];
