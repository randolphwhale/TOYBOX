// cloud collectibles (Feather Coin, Sky Pearl, Compass Key, Ration Tin, Static Jar, Cadet Wings Medal) + physics props (Cargo
// Crate (light: rides wind lanes), Ballast Sack (heavy: smashes weak decks), Sky Buoy balloon (floats up), Cannonball).
// cloud_token comes from _base/magic.js.
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { defineProp } from '../../systems/api.js';
import { liveSet } from '../../parts/mech_util.js';
import { CK, C, balloon, puff, ball, cylC, coneC, torusC } from './models.js';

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
function featherCoinMesh(kit, r = 0.34) {
  const F = CK(kit); const g = kit.group(); const body = cylC(kit, r, r, r * 0.22, kit.mat(0xf2c14e, { emissive: 0x553300 }), 20); body.rotation.x = Math.PI / 2; g.add(body);
  const rim = torusC(kit, r * 0.95, r * 0.07, F.m('copper'), undefined, 20); g.add(rim);
  for (const z of [1, -1]) { const f = kit.box(r * 0.18, r * 1.1, r * 0.06, F.m('canvas')); f.position.z = z * r * 0.13; f.rotation.z = 0.5; g.add(f); for (let i = 0; i < 3; i++) { const b = kit.box(r * 0.5, r * 0.08, r * 0.05, F.m('canvas')); b.position.set(-0.04, -r * 0.3 + i * r * 0.28, z * r * 0.13); b.rotation.z = 0.5 + 0.6; g.add(b); } }
  return g;
}
export const featherCoin = item('cloud_feather_coin', 'Feather Coin', 'Gold academy coin stamped with a feather (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => kit.group(spinG(kit, 0.5, featherCoinMesh(kit))),
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.1 }); burst(ctx, 'sparkle', p, { count: 6, color: 0xf2c14e }); report(ctx, 'feather_coin'); },
  { r: 0.45, spin: 4, tags: ['coin', 'gold', 'money'] });
export const skyPearl = item('cloud_sky_pearl', 'Sky Pearl', 'A pearl grown inside a thundercloud, faintly glowing blue (+5 coins)', [0.8, 1, 0.8],
  (part, kit) => { const F = CK(kit); const p = ball(kit, 0.26, kit.mat(0xeaf8ff, { emissive: 0x4fa8d8, emissiveIntensity: 0.5 })); const sh = cylC(kit, 0.32, 0.36, 0.06, F.m('copper'), 12); sh.position.y = -0.27; return kit.group(spinG(kit, 0.5, p, sh), kit.at(kit.sparkleRing(0.42, 0x9fe8ff), 0, 0.05, 0)); },
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.5 }); burst(ctx, 'sparkle', p, { count: 14, color: 0x9fe8ff }); report(ctx, 'sky_pearl'); },
  { r: 0.5, spin: 2, tags: ['gem', 'treasure', 'pearl'] });
export const compassKey = item('cloud_compass_key', 'Compass Key', 'A brass compass that doubles as a key: opens locked doors and Corsair lockers', [0.7, 1.1, 0.7],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const d = cylC(kit, 0.22, 0.22, 0.06, F.m('copper'), 18); d.rotation.x = Math.PI / 2; g.add(d); const face = cylC(kit, 0.18, 0.18, 0.07, F.m('canvas'), 18); face.rotation.x = Math.PI / 2; g.add(face); const n = coneC(kit, 0.04, 0.3, F.m('cadet'), 4); n.rotation.x = Math.PI / 2; n.rotation.z = 0; n.position.z = 0.05; n.rotation.set(0, 0, 0.6); g.add(n);
    const bit = kit.box(0.06, 0.32, 0.04, F.m('gold')); bit.position.y = -0.36; g.add(bit); const tooth = kit.box(0.12, 0.06, 0.04, F.m('gold')); tooth.position.set(0.06, -0.48, 0); g.add(tooth); return kit.group(spinG(kit, 0.55, g), kit.at(kit.sparkleRing(0.38, 0xf2c14e), 0, 0.05, 0)); },
  (ctx, it) => { try { ctx.game?.addKey?.(); } catch (e) {} const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xf2c14e }); toast(ctx, 'Compass Key!'); report(ctx, 'compass_key'); },
  { r: 0.45, spin: 2.5, tags: ['key', 'unlock', 'compass'] });
export const rationTin = item('cloud_ration_tin', 'Ration Tin', 'Academy flight rations: biscuits and cloudberry jam (restores a heart)', [0.8, 0.9, 0.8],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const t = cylC(kit, 0.24, 0.24, 0.3, F.m('cadet'), 16); g.add(t); const lid = cylC(kit, 0.25, 0.25, 0.05, F.m('copper'), 16); lid.position.y = 0.17; g.add(lid); const lb = cylC(kit, 0.245, 0.245, 0.12, F.m('canvas'), 16); g.add(lb); const hrt = kit.heart ? kit.heart(0.16, 'red') : ball(kit, 0.08, F.m('cadet')); hrt.position.set(0, -0.06, 0.25); g.add(hrt); return kit.group(spinG(kit, 0.45, g)); },
  (ctx, it) => { ctx.game?.heal?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xff8080 }); },
  { r: 0.5, spin: 2, tags: ['heart', 'health', 'heal', 'food'] });
export const staticJar = item('cloud_static_jar', 'Static Jar', 'A jar of crackling static from a storm cloud: restores 40 mana', [0.6, 1, 0.6],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const j = cylC(kit, 0.16, 0.16, 0.36, kit.mat(0xdff4ff, { transparent: true, opacity: 0.5 }), 12); g.add(j); const c = ball(kit, 0.1, F.g('bolt', 1)); g.add(c); const lid = cylC(kit, 0.17, 0.17, 0.06, F.m('copper'), 12); lid.position.y = 0.2; g.add(lid); const rod = cylC(kit, 0.015, 0.015, 0.2, F.m('copper'), 5); rod.position.y = 0.3; g.add(rod); return kit.group(spinG(kit, 0.45, g)); },
  (ctx, it) => { try { ctx.spells?.addMana?.(40); } catch (e) {} const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'zap', { pos: p, pitch: 1.4 }); burst(ctx, 'shock', p, { count: 10, color: 0xfff36a }); report(ctx, 'static_jar'); },
  { r: 0.4, spin: 3, tags: ['mana', 'magic', 'lightning'] });
export const wingsMedal = item('cloud_wings_medal', 'Cadet Wings Medal', 'The academy\'s golden flight wings, awarded to cadets who pass the trials (+25 coins; a prize for quests)', [1, 1.3, 0.5],
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const f = kit.box(0.42 - i * 0.07, 0.07, 0.05, F.m('gold')); f.position.set(sx * (0.2 + (0.42 - i * 0.07) / 2 - 0.05), 0.1 - i * 0.08, 0); f.rotation.z = sx * (0.2 + i * 0.1); g.add(f); }
    const c = cylC(kit, 0.14, 0.14, 0.06, F.m('cadet'), 16); c.rotation.x = Math.PI / 2; g.add(c); const s = ball(kit, 0.06, F.m('gold')); s.position.z = 0.04; g.add(s); const rib = kit.box(0.16, 0.32, 0.02, F.m('navy')); rib.position.set(0, 0.3, -0.02); g.add(rib); return kit.group(spinG(kit, 0.6, g), kit.at(kit.sparkleRing(0.55, 0xf2c14e), 0, 0.05, 0)); },
  (ctx, it) => { ctx.game?.addCoins?.(25); const p = toWorld(it, 0, 0.7, 0); sound(ctx, 'unlock', { pos: p }); burst(ctx, 'confetti', p, { count: 20 }); toast(ctx, 'Cadet Wings earned! +25'); report(ctx, 'wings_medal'); },
  { r: 0.55, spin: 1.5, tier: 1, tags: ['treasure', 'medal', 'quest', 'prize'] });
export const ITEMS = [featherCoin, skyPearl, compassKey, rationTin, staticJar, wingsMedal];

// ============================================================ props
export const cargoCrate = defineProp({ id: 'cloud_cargo_crate', franchise: 'cloud', label: 'Sky Cargo Crate', radius: 0.45, height: 0.9, mass: 1, bounce: 0.15, shape: 'box', carry: 'overhead', kickable: true, roll: false, category: 'items', hit: { kind: 'blunt', damage: 1 }, tags: ['crate', 'box', 'carry', 'light', 'wind', 'deliver'],
  description: 'Light balsa trade crate with a little balloon tag: Wind Lanes and updrafts carry it (deliver cargo along the air rails!)',
  buildMesh: (kit) => { const F = CK(kit); const g = kit.group(F.panel(0.9, 0.9, 0.9, 'woodLight', 0.04)); for (const y of [0.05, 0.8]) { const b = kit.box(0.92, 0.08, 0.92, F.m('copper')); b.position.y = y; g.add(b); } const st = kit.box(0.5, 0.2, 0.02, F.m('cadet')); st.position.set(0, 0.45, 0.46); g.add(st); const t = ball(kit, 0.12, F.m('sky')); t.position.set(0.3, 1.15, 0.3); g.add(t); const s = kit.cyl(0.01, 0.01, 0.25, F.m('rope'), 4); s.position.set(0.3, 0.9, 0.3); g.add(s); return g; } });
export const ballastSack = defineProp({ id: 'cloud_ballast_sack', franchise: 'cloud', label: 'Ballast Sack', radius: 0.42, height: 0.8, mass: 5, bounce: 0.02, shape: 'box', carry: 'overhead', kickable: false, roll: false, category: 'items', hit: { kind: 'blunt', damage: 2 }, tags: ['weight', 'heavy', 'sand', 'puzzle', 'break'],
  description: 'Heavy sandbag: too heavy for the wind, weighs down plates, and THROWN onto a Weak Deck it crashes right through',
  onImpact: (prop, hit, ctx) => { if ((hit?.speed ?? 0) < 6) return; try { for (const d of liveSet(ctx, 'cloud_weak_deck')) if (d.alive !== false && Math.hypot(d.pos.x - prop.pos.x, d.pos.z - prop.pos.z) < 2.4 && Math.abs(d.pos.y - prop.pos.y) < 1.4) d.crack?.(true); } catch (e) {} },
  buildMesh: (kit) => { const F = CK(kit); const g = kit.group(); const b = kit.blob(0.42, F.m('canvasDark'), undefined, 1, 0.95, 1); g.add(b); const tie = kit.cyl(0.14, 0.18, 0.12, F.m('rope'), 8); tie.position.y = 0.72; g.add(tie); const top = kit.cone(0.16, 0.16, F.m('canvasDark'), 8); top.position.y = 0.82; g.add(top); const st = kit.box(0.3, 0.12, 0.02, F.m('stormDark')); st.position.set(0, 0.4, 0.41); g.add(st); return g; } });
export const skyBuoy = defineProp({ id: 'cloud_sky_buoy', franchise: 'cloud', label: 'Sky Buoy', radius: 0.4, height: 1.2, mass: 0.4, bounce: 0.5, shape: 'ball', carry: 'overhead', kickable: true, gravityScale: 0.15, category: 'items', hit: { kind: 'ball', damage: 1 }, tags: ['balloon', 'float', 'light', 'wind', 'ball'],
  description: 'A little striped balloon buoy that barely falls: drifts on the wind, rides lanes, and can be batted around in the air',
  buildMesh: (kit) => { const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.0; g.add(s); const b = balloon(kit, 0.36, 'cadet', 'canvas', 1.1); s.add(b); const F = CK(kit); const w = kit.cyl(0.01, 0.01, 0.3, F.m('rope'), 4); w.position.y = -0.3; s.add(w); const wt = ball(kit, 0.06, F.m('copper')); wt.position.y = -0.3; s.add(wt); return g; } });
export const cannonballProp = defineProp({ id: 'cloud_cannonball_prop', franchise: 'cloud', label: 'Airship Cannonball', radius: 0.3, mass: 3, bounce: 0.2, shape: 'ball', carry: 'overhead', kickable: true, category: 'items', hit: { kind: 'blunt', damage: 2 }, tags: ['ball', 'heavy', 'ammo', 'throw'],
  description: 'Iron cannonball: load a Deck Cannon by dropping it next to the cannon, or just throw it at corsairs',
  buildMesh: (kit) => { const F = CK(kit); const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.3; g.add(s); s.add(ball(kit, 0.3, F.m('iron'))); return g; } });
export const PROPS = [cargoCrate, ballastSack, skyBuoy, cannonballProp];
