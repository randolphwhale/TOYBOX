// gulch collectibles: brass nugget (coin), cog (collect objective), sheriff badge (key), gulch token (collection), gold bar.
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { C, at, cog, badge, ballC } from './models.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const spinWrap = (kit, child, y = 0.5) => { const s = kit.group(child); s.name = 'spin'; s.position.y = y; return kit.group(s); };

class NuggetEnt extends Collectible {
  constructor(part, ctx, n) { super(part, ctx, { spinRate: 3.5, bobAmp: 0.07, radius: 0.45, centerY: 0.45 }); this.n = n; }
  onCollect(ctx) { try { ctx.game?.addCoins?.(this.n); } catch (e) {} const p = toWorld(this, 0, 0.45, 0); sound(ctx, 'coin', { pos: p, pitch: this.n > 1 ? 0.8 : 1.15 }); burst(ctx, 'sparkle', p, { count: 8, color: C.brass }); if (this.n > 1) report(ctx, this.part.type); }
}
export const nugget = {
  id: 'gulch_nugget', category: 'items', label: 'Brass Nugget', description: 'Lumpy brass nugget worth a coin', size: [0.7, 0.9, 0.7], scaleMode: 'none', tier: 0, tags: ['coin', 'collect'], props: {},
  buildMesh(part, kit) { const g = kit.group(); for (const [x, y, z, r] of [[0, 0, 0, 0.22], [0.13, 0.1, 0.05, 0.15], [-0.12, 0.08, -0.04, 0.14]]) { const b = kit.blob(r, C.brass, { emissive: C.brass, emissiveIntensity: 0.3 }, 1.1, 0.9, 1); b.position.set(x, y - 0.2, z); g.add(b); } return spinWrap(kit, g, 0.45); },
  colliders: () => [sensorCyl(0.4, 0.9)],
  create: (part, ctx) => new NuggetEnt(part, ctx, 1),
};
export const goldBar = {
  id: 'gulch_gold_bar', category: 'items', label: 'Gold Bar', description: 'Shiny bank-vault bar worth 10 coins', size: [1, 1, 1], scaleMode: 'none', tier: 1, tags: ['coin', 'collect', 'treasure'], props: {},
  buildMesh(part, kit) { const g = kit.group(); const b = kit.roundedBox(0.7, 0.3, 0.4, 0.06, C.gold, { emissive: C.gold, emissiveIntensity: 0.35 }); b.position.y = -0.15; g.add(b); g.add(at(kit.box(0.3, 0.02, 0.1, C.brassDark), 0, 0.15)); return spinWrap(kit, g, 0.55); },
  colliders: () => [sensorCyl(0.5, 1)],
  create: (part, ctx) => new NuggetEnt(part, ctx, 10),
};

class CogItemEnt extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2.5, bobAmp: 0.12, radius: 0.55, centerY: 0.6 }); }
  update(dt, ctx) { super.update(dt, ctx); const c = this.spinNode.children[0]; if (c && !this.collected) c.rotation.z += dt * 3; }
  onCollect(ctx) { try { ctx.game?.addCoins?.(2); } catch (e) {} report(ctx, 'gulch_cog'); const p = toWorld(this, 0, 0.6, 0); sound(ctx, 'coin', { pos: p, pitch: 0.7 }); sound(ctx, 'clang', { pos: p, volume: 0.3, pitch: 1.6 }); burst(ctx, 'sparkle', p, { count: 12, color: C.brass }); burst(ctx, 'ring', p, { color: C.brass, size: 0.9 }); }
}
export const cogItem = {
  id: 'gulch_cog', category: 'items', label: 'Lucky Cog', description: 'Spinning brass cog (2 coins). Great for "collect N cogs" objectives', size: [1, 1.2, 0.4], scaleMode: 'none', tier: 0, tags: ['collect', 'cog'], props: {},
  buildMesh(part, kit) { return spinWrap(kit, cog(kit, 0.38, 0.12, C.brass, 9), 0.6); },
  colliders: () => [sensorCyl(0.5, 1.2)],
  create: (part, ctx) => new CogItemEnt(part, ctx),
};

class BadgeEnt extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2, bobAmp: 0.12, radius: 0.55, centerY: 0.7 }); }
  onCollect(ctx) { try { ctx.game?.addKey?.(); } catch (e) {} const p = toWorld(this, 0, 0.7, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: C.gold }); burst(ctx, 'star', p, { count: 5 }); try { ctx.game?.toast?.('Sheriff Badge! Opens a locked door.'); } catch (e) {} }
}
export const sheriffBadge = {
  id: 'gulch_sheriff_badge', category: 'items', label: 'Sheriff Badge', description: 'Counts as a key: opens locked doors and gates', size: [1, 1.4, 0.4], scaleMode: 'none', tier: 0, tags: ['key', 'collect'], props: {},
  buildMesh(part, kit) { return spinWrap(kit, badge(kit, 0.36), 0.7); },
  colliders: () => [sensorCyl(0.5, 1.4)],
  create: (part, ctx) => new BadgeEnt(part, ctx),
};

class TokenEnt extends Collectible {
  constructor(part, ctx, n) { super(part, ctx, { spinRate: 2.2, bobAmp: 0.15, radius: 0.6, centerY: 0.8 }); this.n = n; }
  onCollect(ctx) {
    const col = ctx.collection; let total = null;
    try { if (typeof col?.addToken === 'function') { for (let i = 0; i < this.n; i++) total = col.addToken('gulch'); } else if (typeof col?.addTokens === 'function') total = col.addTokens('gulch', this.n); } catch (e) { console.error(e); }
    report(ctx, 'token', this.n); report(ctx, this.part.type);
    const p = toWorld(this, 0, 0.8, 0); sound(ctx, 'star', { pos: p, pitch: 1.2 }); burst(ctx, 'confetti', p, { count: 24 }); burst(ctx, 'ring', p, { color: C.rust, size: 1.4 }); burst(ctx, 'sparkle', p, { count: 16, color: C.brass });
    try { ctx.game?.toast?.(`Gulch token${this.n > 1 ? ' x' + this.n : ''}!` + (Number.isFinite(total) ? ` (${total} collected)` : '')); } catch (e) {}
  }
}
function tokenMesh(kit, big) {
  const s = big ? 1.4 : 1; const g = kit.group();
  const rim = kit.cyl(0.42 * s, 0.42 * s, 0.12, C.rust, 24); rim.geometry.translate(0, -0.06, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
  const face = kit.cyl(0.34 * s, 0.34 * s, 0.14, C.brass, 24, { emissive: C.brass, emissiveIntensity: 0.25 }); face.geometry.translate(0, -0.07, 0); face.rotation.x = Math.PI / 2; g.add(face);
  const c = cog(kit, 0.2 * s, 0.18, C.cream, 8); g.add(c);
  if (big) { const cap = kit.group(); for (const sx of [-1, 1]) { const b = ballC(kit, 0.18, C.steam, { transparent: true, opacity: 0.8 }); b.position.set(sx * 0.62, 0.3, 0); cap.add(b); } g.add(cap); }
  return spinWrap(kit, g, big ? 1.0 : 0.8);
}
export const token = {
  id: 'gulch_token', category: 'items', label: 'Gulch Token', description: 'Collection token: gather them to unlock more Brasswater Gulch toys', size: [1, 1.6, 0.4], scaleMode: 'none', tier: 0, tags: ['token', 'collect', 'unlock'], props: {},
  buildMesh: (part, kit) => tokenMesh(kit, false), colliders: () => [sensorCyl(0.55, 1.6)], create: (part, ctx) => new TokenEnt(part, ctx, 1),
};
export const tokenCapsule = {
  id: 'gulch_token_capsule', category: 'items', label: 'Gulch Token Capsule', description: 'Steam-sealed capsule worth 5 Gulch tokens', size: [1.4, 2, 0.6], scaleMode: 'none', tier: 1, tags: ['token', 'collect', 'unlock'], props: {},
  buildMesh: (part, kit) => tokenMesh(kit, true), colliders: () => [sensorCyl(0.7, 2)], create: (part, ctx) => new TokenEnt(part, ctx, 5),
};

export const itemDefs = [nugget, goldBar, cogItem, sheriffBadge, token, tokenCapsule];
