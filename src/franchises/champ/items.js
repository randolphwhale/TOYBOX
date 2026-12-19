// champ items: medal coin, trophy, referee whistle (freeze enemies), champ token (+ capsule), sports drink, foam heart.
import * as THREE from 'three';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { sensorCyl } from '../../collision/shapes.js';
import { C, medal, trophyCup } from './models.js';
import { hype, hypeTick, hypeOf } from './hype.js';

const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const I = (o) => ({ franchise: 'champ', category: 'items', scaleMode: 'none', tier: 0, props: {}, ...o, tags: ['pickup', 'sports', ...(o.tags || [])], colliders: o.colliders || (() => [sensorCyl(0.55, 1.2)]) });
const spinWrap = (kit, obj, y = 0.3) => { const s = kit.group(obj); s.name = 'spin'; s.position.y = y; return kit.group(s); };

class ChampItem extends Collectible {
  constructor(part, ctx, fn, o) { super(part, ctx, { spinRate: 2.2, bobAmp: 0.12, radius: 0.55, centerY: 0.6, ...o }); this.fn = fn; }
  update(dt, ctx) { hypeTick(ctx, dt); super.update(dt, ctx); }
  onCollect(ctx) { const p = toWorld(this, 0, 0.6, 0); try { this.fn(ctx, p, this); } catch (e) { console.error('[champ item]', e); } }
}

export const medalCoin = I({ id: 'champ_medal_coin', label: 'Medal Coin', description: 'Gold medal worth 1 coin (+ a pinch of Hype).', size: [0.8, 1.2, 0.4], tags: ['coin', 'medal', 'gold'],
  buildMesh: (part, kit) => spinWrap(kit, medal(kit, 0.28, C.gold), 0.25),
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => { safe(() => ctx.game.addCoins(1)); sound(ctx, 'coin', { pos: p }); burst(ctx, 'sparkle', p, { count: 8, color: C.gold }); hype(ctx, 1, null); }) });
export const silverMedal = I({ id: 'champ_silver_medal', label: 'Silver Medal', description: 'Worth 5 coins.', size: [0.9, 1.3, 0.4], tags: ['coin', 'medal', 'silver'],
  buildMesh: (part, kit) => spinWrap(kit, medal(kit, 0.36, C.silver), 0.25),
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => { safe(() => ctx.game.addCoins(5)); sound(ctx, 'coin', { pos: p, pitch: 1.2 }); burst(ctx, 'sparkle', p, { count: 14, color: C.silver }); hype(ctx, 3, 'Silver'); }) });
export const trophy = I({ id: 'champ_trophy', label: 'Champion Trophy', description: 'The big prize: counts as a star (wins the level when stars/goal are used) and fills Hype.', size: [1, 1.6, 1], tags: ['trophy', 'star', 'goal', 'win'],
  buildMesh: (part, kit) => { const g = spinWrap(kit, trophyCup(kit, 1.3), 0.25); const halo = kit.sparkleRing(0.6, C.gold); halo.position.y = 0.06; g.add(halo); return g; },
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => {
    sound(ctx, 'star', { pos: p }); sound(ctx, 'cheer', { pos: p }); burst(ctx, 'confetti', p, { count: 60, speed: 8 }); burst(ctx, 'ring', p, { size: 3, color: C.gold });
    hype(ctx, 30, 'CHAMPION'); safe(() => ctx.objectives?.report?.('collect', { tag: 'trophy' }));
    if (part.props?.win !== false) { if (typeof ctx.game?.addStar === 'function') safe(() => ctx.game.addStar()); else safe(() => ctx.game?.win?.()); }
  }, { spinRate: 1.4, radius: 0.7 }) });
// referee whistle: freezes every enemy within 14 m for 4 s
export const whistle = I({ id: 'champ_whistle', label: 'Ref Whistle', description: 'TWEEET! Freezes every nearby enemy for 4 seconds.', size: [0.8, 1.1, 0.8], tags: ['freeze', 'whistle', 'powerup'],
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.cyl(0.18, 0.18, 0.26, C.silver, 14); b.rotation.z = Math.PI / 2; b.position.set(0.13, 0.0, 0); g.add(b); const m = kit.box(0.3, 0.12, 0.14, C.silver); m.position.set(-0.18, 0.1, 0); g.add(m); const cord = kit.torus(0.25, 0.025, C.track); cord.position.set(0.1, 0.18, 0); g.add(cord); return spinWrap(kit, g, 0.35); },
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => {
    sound(ctx, 'whistle', { pos: p }); burst(ctx, 'ring', p, { size: 8, color: C.yellow }); burst(ctx, 'ice', p, { count: 20 });
    const list = ctx.world?.entitiesInRadius?.(p, 14, (e) => e.isEnemy && !e.dead) || [];
    for (const e of list) freezeEnemy(e, 4);
    safe(() => ctx.game.toast(list.length ? `Time out! ${list.length} frozen` : 'TWEEET!')); hype(ctx, 4 + list.length, 'Foul Called');
  }) });
// shared freeze: prefer an engine status (e.freeze / e.frozen), else wrap think() for the duration
export function freezeEnemy(e, secs) {
  if (!e || e.dead) return;
  if (typeof e.freeze === 'function') { safe(() => e.freeze(secs)); return; }
  e._champFrozen = Math.max(e._champFrozen || 0, secs);
  if (!e._champThink) {
    e._champThink = e.think;
    e.think = function (dt, ctx) {
      if (this._champFrozen > 0) { this._champFrozen -= dt; if (this.body) { this.body.vel.x = 0; this.body.vel.z = 0; } this.glow = 0.6; this.glowColor?.setHex?.(0x88ddff); if (this._champFrozen <= 0) this.glow = 0; return; }
      return this._champThink.call(this, dt, ctx);
    };
  }
}
// collection token (and a 5-token capsule)
function addTokens(ctx, n) {
  const c = ctx.collection;
  if (c?.addToken) return safe(() => c.addToken('champ', n));
  if (c?.addTokens) return safe(() => c.addTokens('champ', n));
  try { const k = 'toybox.collection.v1'; const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tokens = d.tokens || {}; d.tokens.champ = (d.tokens.champ | 0) + n; localStorage.setItem(k, JSON.stringify(d)); } catch (e) {}
}
const tokenMesh = (kit, big) => {
  const g = kit.group(); const r = big ? 0.42 : 0.3;
  const d = kit.cyl(r, r, 0.12, C.gold, 24, { emissive: 0x664400 }); d.geometry.translate(0, -0.06, 0); d.rotation.x = Math.PI / 2; d.position.y = r; g.add(d);
  const inner = kit.cyl(r * 0.75, r * 0.75, 0.14, C.turf, 24); inner.geometry.translate(0, -0.07, 0); inner.rotation.x = Math.PI / 2; inner.position.y = r; g.add(inner);
  const s = kit.star(r * 0.55, 0.08, C.chalk); s.position.set(0, r * 0.45, 0.06); g.add(s); const s2 = s.clone(); s2.rotation.y = Math.PI; s2.position.z = -0.06; g.add(s2);
  if (big) { const cap = kit.sphere(0.62, 0xbfe8ff, { transparent: true, opacity: 0.35 }); cap.position.y = -0.2; cap.castShadow = false; g.add(cap); }
  return spinWrap(kit, g, 0.3);
};
export const token = I({ id: 'champ_token', label: "Champions' Token", description: "Collect to unlock more Champions' Playground toys.", size: [0.8, 1.2, 0.4], tags: ['token', 'unlock', 'collect'],
  buildMesh: (part, kit) => tokenMesh(kit, false),
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => { addTokens(ctx, 1); sound(ctx, 'unlock', { pos: p }); burst(ctx, 'sparkle', p, { count: 16, color: C.gold }); burst(ctx, 'ring', p, { color: C.turf }); safe(() => ctx.objectives?.report?.('collect', { tag: 'token' })); safe(() => ctx.game.toast("Champions' Token!")); }) });
export const tokenCapsule = I({ id: 'champ_token_capsule', label: 'Token Capsule', description: "Worth 5 Champions' Tokens.", size: [1.3, 1.6, 1.3], tier: 1, tags: ['token', 'unlock', 'collect'],
  buildMesh: (part, kit) => tokenMesh(kit, true),
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => { addTokens(ctx, 5); sound(ctx, 'unlock', { pos: p }); burst(ctx, 'confetti', p, { count: 30 }); safe(() => ctx.objectives?.report?.('collect', { tag: 'token', n: 5 })); safe(() => ctx.game.toast('+5 Champions\' Tokens!')); }, { radius: 0.75 }) });
// sports drink: refills hearts by 1 and grants a short speed buzz
export const drink = I({ id: 'champ_sports_drink', label: 'Sports Drink', description: 'Restores a heart and a burst of Hype.', size: [0.7, 1.1, 0.7], tags: ['heal', 'heart', 'drink'],
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.cyl(0.16, 0.16, 0.45, C.lime, 14, { transparent: true, opacity: 0.85 }); g.add(b); const l = kit.cyl(0.165, 0.165, 0.18, C.foam, 14); l.position.y = 0.12; g.add(l); const cap = kit.cyl(0.08, 0.1, 0.12, C.track, 10); cap.position.y = 0.45; g.add(cap); return spinWrap(kit, g, 0.2); },
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => { safe(() => (ctx.game.heal ? ctx.game.heal(1) : ctx.game.addHearts?.(1))); sound(ctx, 'heal', { pos: p }); burst(ctx, 'bubble', p, { count: 12, color: C.lime }); hype(ctx, 6, 'Hydrated'); }) });
// hype horn: instant +40 Hype
export const horn = I({ id: 'champ_hype_horn', label: 'Air Horn', description: 'HOOONK! +2 Hype stars instantly.', size: [0.8, 1.1, 0.8], tier: 1, tags: ['hype', 'horn', 'powerup'],
  buildMesh: (part, kit) => { const g = kit.group(); const c = kit.cyl(0.12, 0.3, 0.5, C.track, 14); c.rotation.z = Math.PI / 2; c.position.set(0.1, 0, 0); c.geometry.translate(0, -0.25, 0); g.add(c); const can = kit.cyl(0.12, 0.12, 0.4, C.chalk, 12); can.position.set(-0.25, -0.15, 0); g.add(can); return spinWrap(kit, g, 0.35); },
  create: (part, ctx) => new ChampItem(part, ctx, (ctx, p) => { sound(ctx, 'cheer', { pos: p }); burst(ctx, 'ring', p, { size: 4, color: C.track }); hype(ctx, 40, 'HOOONK'); }) });

export const ITEMS = [medalCoin, silverMedal, trophy, whistle, token, tokenCapsule, drink, horn];
