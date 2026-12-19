// volt items: chip coin, battery (ammo), keycard, token, energy drink, data shard; all Collectibles.
import { OctahedronGeometry as Octa } from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { getWeapon } from '../../systems/api.js';
import { VF, C, glowM, neonRing, neonEdges } from './models.js';
import { addFlow } from './flow.js';

const I = (o) => ({ category: 'items', scaleMode: 'none', tier: 0, tags: ['item', 'pickup'], props: {}, colliders: () => [sensorCyl(0.5, 1.2)], ...o });
const spinWrap = (kit, inner, y = 0.6) => { const s = kit.group(inner); s.name = 'spin'; s.position.y = y; return kit.group(s); };

// ---------------------------------------------------------------- chip coin
class ChipCoin extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 3.5, radius: 0.5, centerY: 0.6 }); }
  onCollect(ctx) { const p = toWorld(this, 0, 0.6, 0); try { ctx.game?.addCoins?.(1); } catch (e) {} sound(ctx, 'coin', { pos: p, pitch: 1.25 }); burst(ctx, 'sparkle', p, { count: 8, color: C.cyan }); }
}
function chipMesh(kit) {
  const F = VF(kit); const g = kit.group();
  const b = kit.roundedBox(0.55, 0.55, 0.12, 0.06, F.m('acid', { emissive: C.acid, emissiveIntensity: 0.35 })); b.position.y = -0.27; g.add(b);
  const core = kit.box(0.26, 0.26, 0.14, glowM(kit, 'cyan')); core.position.y = -0.13; g.add(core);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const pin = kit.box(0.06, 0.12, 0.04, 'metal'); pin.position.set(-0.15 + i * 0.15, s > 0 ? 0.26 : -0.38, 0); g.add(pin); }
  return g;
}
export const chipCoin = I({ id: 'volt_chip_coin', label: 'Chip Coin', description: 'Voltage City currency: a glowing microchip worth 1 coin', size: [0.8, 1.2, 0.8],
  buildMesh: (part, kit) => spinWrap(kit, chipMesh(kit)), create: (part, ctx) => new ChipCoin(part, ctx) });

// ---------------------------------------------------------------- battery (ammo)
class Battery extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2, radius: 0.55, centerY: 0.6 }); }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.6, 0); const eq = ctx.equipment; let n = 0;
    try { for (const id of [...(eq?.list || []), eq?.back].filter(Boolean)) { const r = getWeapon(id); if (r && Number.isFinite(r.ammo)) { eq.addAmmo(id, Math.max(4, Math.round(r.ammo * 0.5))); n++; } } } catch (e) {}
    try { ctx.spells && (ctx.spells.mana = Math.min(ctx.spells.maxMana ?? 100, (ctx.spells.mana ?? 0) + 25)); ctx.events?.emit?.('mana', { mana: ctx.spells?.mana, maxMana: ctx.spells?.maxMana }); } catch (e) {}
    sound(ctx, 'reload', { pos: p }); burst(ctx, 'shock', p, { count: 10, color: C.acid });
    try { ctx.game?.toast?.(n ? 'Battery: ammo + mana recharged' : 'Battery: +25 mana'); } catch (e) {}
  }
}
export const battery = I({ id: 'volt_battery', label: 'Battery Cell', description: 'Recharges ammo for every held weapon and +25 mana', size: [0.8, 1.2, 0.8], tags: ['item', 'ammo', 'mana'],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group();
    const body = kit.cyl(0.22, 0.22, 0.6, F.m('dark'), 14); body.position.y = -0.3; g.add(body);
    const band = kit.cyl(0.225, 0.225, 0.35, glowM(kit, 'acid'), 14); band.position.y = -0.18; g.add(band);
    const cap = kit.cyl(0.09, 0.09, 0.1, 'metal', 10); cap.position.y = 0.3; g.add(cap);
    const bolt = kit.box(0.08, 0.22, 0.02, glowM(kit, 'magenta')); bolt.position.set(0, -0.12, 0.23); bolt.rotation.z = 0.4; g.add(bolt);
    return spinWrap(kit, g, 0.65);
  }, create: (part, ctx) => new Battery(part, ctx) });

// ---------------------------------------------------------------- keycard
class Keycard extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2.4, radius: 0.55, centerY: 0.6 }); }
  onCollect(ctx) { const p = toWorld(this, 0, 0.6, 0); try { ctx.game?.addKey?.(); ctx.game?.toast?.('Keycard! Opens a locked door'); } catch (e) {} sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: C.magenta }); }
}
export const keycardMesh = (kit) => {
  const F = VF(kit); const g = kit.group();
  const c = kit.roundedBox(0.7, 0.45, 0.05, 0.05, F.m('light')); c.position.y = -0.22; g.add(c);
  const s = kit.box(0.7, 0.1, 0.06, glowM(kit, 'magenta')); s.position.y = 0.02; g.add(s);
  const chip = kit.box(0.14, 0.12, 0.07, F.m('acid')); chip.position.set(-0.18, -0.12, 0); g.add(chip);
  return g;
};
export const keycard = I({ id: 'volt_keycard', label: 'Keycard', description: 'Counts as a key: opens locked doors and security doors', size: [0.8, 1.2, 0.8], tags: ['item', 'key'],
  buildMesh: (part, kit) => spinWrap(kit, keycardMesh(kit), 0.7), create: (part, ctx) => new Keycard(part, ctx) });

// ---------------------------------------------------------------- token
class Token extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2.2, radius: 0.6, centerY: 0.7 }); }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.7, 0); const c = ctx.collection;
    try { if (c?.addToken) c.addToken('volt'); else if (c?.addTokens) c.addTokens('volt', 1); } catch (e) { console.error(e); }
    sound(ctx, 'unlock', { pos: p }); burst(ctx, 'sparkle', p, { count: 20, color: C.magenta }); burst(ctx, 'ring', p, { color: C.cyan, size: 1.4 });
    try { ctx.game?.toast?.('Voltage City token!'); } catch (e) {}
  }
}
export const token = I({ id: 'volt_token', label: 'Volt Token', description: 'Collect tokens to unlock more Voltage City toys', size: [1, 1.4, 1], tags: ['item', 'token', 'unlock'],
  buildMesh(part, kit) {
    const g = kit.group();
    const disc = kit.cyl(0.42, 0.42, 0.1, kit.mat(C.dark), 6); disc.rotation.x = Math.PI / 2; disc.position.set(0, 0, -0.05); g.add(disc);
    const rim = neonRing(kit, 0.42, 0.04, 'magenta', 6); rim.rotation.x = 0; rim.rotation.set(Math.PI / 2, 0, 0); g.add(rim);
    const bolt1 = kit.box(0.12, 0.38, 0.14, glowM(kit, 'acid')); bolt1.position.set(0.04, 0.0, 0); bolt1.rotation.z = 0.5; g.add(bolt1);
    const bolt2 = kit.box(0.12, 0.38, 0.14, glowM(kit, 'acid')); bolt2.position.set(-0.04, -0.3, 0); bolt2.rotation.z = 0.5; g.add(bolt2);
    const s = kit.group(g); s.name = 'spin'; s.position.y = 0.75; const halo = neonRing(kit, 0.5, 0.03, 'cyan'); halo.position.y = 0.06;
    return kit.group(s, halo);
  }, create: (part, ctx) => new Token(part, ctx) });

// ---------------------------------------------------------------- energy drink (heal + flow)
class Drink extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2.5, radius: 0.5, centerY: 0.6 }); }
  onCollect(ctx) { const p = toWorld(this, 0, 0.6, 0); try { ctx.game?.heal?.(1); } catch (e) {} addFlow(ctx, 20, 'drink'); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: C.acid }); }
}
export const drink = I({ id: 'volt_zap_cola', label: 'Zap Cola', description: 'Fizzy can: +1 heart and a burst of Flow', size: [0.8, 1.2, 0.8], tags: ['item', 'heal', 'flow'],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); const can = kit.cyl(0.18, 0.18, 0.5, F.m('magenta'), 14); can.position.y = -0.25; g.add(can);
    const band = kit.cyl(0.185, 0.185, 0.14, glowM(kit, 'cyan'), 14); band.position.y = -0.1; g.add(band);
    const top = kit.cyl(0.16, 0.18, 0.05, 'metal', 14); top.position.y = 0.25; g.add(top);
    return spinWrap(kit, g, 0.65);
  }, create: (part, ctx) => new Drink(part, ctx) });

// ---------------------------------------------------------------- data shard (collect objective)
class Shard extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2, radius: 0.55, centerY: 0.7 }); }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.7, 0); try { ctx.objectives?.report?.('collect', { tag: this.part.props?.tag || 'volt_data', n: 1 }); ctx.game?.addCoins?.(5); } catch (e) {}
    sound(ctx, 'pickup', { pos: p, pitch: 1.4 }); burst(ctx, 'magic', p, { count: 14, color: C.violet });
  }
}
export const shard = I({ id: 'volt_data_shard', label: 'Data Shard', description: 'Floating crystal of data: worth 5 coins, counts for "collect" objectives', size: [0.8, 1.4, 0.8], tags: ['item', 'objective'],
  props: { tag: { type: 'text', label: 'Objective tag', default: 'volt_data' } },
  buildMesh(part, kit) {
    const g = kit.group(); const o = kit.mesh(new Octa(0.3, 0), glowM(kit, 'violet', 0.8)); o.scale.y = 1.6; g.add(o);
    const r = neonRing(kit, 0.35, 0.025, 'cyan'); r.position.y = -0.2; g.add(r);
    return spinWrap(kit, g, 0.8);
  }, create: (part, ctx) => new Shard(part, ctx) });


// volt_token itself is provided by _base/magic.js (shared token system registers first); our own token def is kept for reference only.
export default [chipCoin, battery, keycard, drink, shard];
