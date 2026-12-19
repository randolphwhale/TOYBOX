// crumb Wave 4: power suits, new items and the ability-gated exploration pieces (quest kit API, src/parts/kit_quest.js).
// Suits (defineSuit, W3-10 engine):
//   Jelly Suit      ground-pound landings spring you 3x as high; Action = wobble slam (knocks back everything round you);
//                   hits that would stagger you just jiggle (first hit kept); melts off in strong heat
//   Hot Sauce Suit  running leaves a 3 s trail of heat that melts chocolate, rises/bakes dough, bakes batter, softens jelly guards;
//                   Action = flame breath (fire hits in a cone, lights candles); immune to fire floors and lit hobs; water douses it
// Items: Chili Charm (you become a walking heat source for 15 s), Mint Leaf (a walking chill source: sets jelly, firms
//   chocolate), Golden Whisk (quest key item). Suit pickups crumb_suit_jelly / crumb_suit_hot_sauce.
// Exploration (quest kit): abilities crumb_jelly_bounce / crumb_hot_sauce (each gives its suit), key items Golden Whisk and Oven
//   Mitt, the 'crumb' gate style (iced cake door), gates mv_crumb_caramel_door (needs Hot Sauce), mv_crumb_lid_hatch (needs the
//   Golden Whisk), mv_crumb_jelly_grate (needs Jelly), shrines for both abilities, a biscuit secret wall (pound).
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { defineSuit, hasTag } from '../../play/player/suits.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { K, C, ball, emis, cylC, coneC, whiskMesh, mitt } from './models.js';
import { heatAtLocal, addHeat, removeHeat, heatPuff } from './heat.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const FIREY = new Set(['fire', 'burn', 'lava', 'heat', 'flame']);

// ================================================================== suits
export const JELLY = defineSuit({
  id: 'crumb_jelly', label: 'Jelly', color: C.jelly, accent: C.lime, franchise: 'crumb',
  verb: 'Ground-pound landings spring you three times as high; stagger hits just jiggle you',
  actionHint: 'Wobble slam: a squishy shockwave that knocks everything around you away', limit: 'Strong heat melts the suit off', course: 'Tall shafts and bounce chains',
  tune(t) { t.stompBounce *= 1.3; t.stompBounceHeld *= 1.3; },
  step(p, dt) { const d = p.suit.data; if ((d.ht = (d.ht ?? 0) - dt) <= 0) { d.ht = 0.3; if (heatAtLocal(p.ctx, p.pos) > 0.9) { p._burst?.('smoke', p.pos, { count: 10, color: C.jelly }); toast(p.ctx, 'The heat melted your Jelly Suit!'); p.takeSuit?.('melted'); return true; } } return false; },
  land(p, impact, prev, t) {
    if (prev !== 'pound' && prev !== 'poundLand' && p.state !== 'poundLand') return false;
    p.vel.y = Math.sqrt(2 * (t.gravityUp || 40) * 7.5); p.grounded = false; p.body && (p.body.grounded = false); p.setState?.('jump3');
    p.model?.squash?.(0.5); p._audio?.('spring', { pitch: 0.7 }); p._burst?.('ring', p.pos, { count: 1, size: 2, color: C.jelly }); return true;
  },
  hurt(p, o) { const d = p.suit.data; if (!d.jiggled && (o?.reason === 'bump' || o?.knockback)) { d.jiggled = true; p.model?.squash?.(0.7); p._audio?.('spring', { pitch: 1.6 }); p.iframes = 0.6; return 'kept'; } return undefined; },
  action(p) { p.suitHitAround?.(2.6, 'pound', { up: 1.2, dy: 2 }); p.model?.squash?.(0.6); p._burst?.('ring', p.pos, { count: 1, size: 2.6, color: C.jelly }); p._audio?.('spring', { pitch: 0.5 }); p._shake?.(0.15, 120); return true; },
});
export const HOT_SAUCE = defineSuit({
  id: 'crumb_hot_sauce', label: 'Hot Sauce', color: C.tomato, accent: C.butter, franchise: 'crumb',
  verb: 'Running leaves a trail of heat (melts chocolate, rises and bakes dough, bakes batter, softens jelly); walk on hobs and fire',
  actionHint: 'Flame breath: a short cone of fire in front of you (lights candles, burns foes)', limit: 'Water or snow douses it', course: 'Heat puzzles: bake your own bridges',
  step(p, dt) {
    const d = p.suit.data; if (p.water || p.state === 'swim') { toast(p.ctx, 'Splash! The water put out your Hot Sauce Suit'); p.takeSuit?.('doused'); return true; }
    if ((d.tr = (d.tr ?? 0) - dt) <= 0 && (p.hSpeed ?? 0) > 3) { d.tr = 0.22; heatPuff(p.ctx, p.pos.clone(), 1.3, 2.4, 3); p._burst?.('fire', _v.set(p.pos.x, p.pos.y + 0.1, p.pos.z), { count: 2 }); }
    return false;
  },
  hurt(p, o) { const r = o?.reason || o?.kind || o?.element; return FIREY.has(r) ? 'immune' : undefined; },
  action(p) {
    const f = p.forward || _w.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); const c = _v.set(p.pos.x + f.x * 1.8, p.pos.y + 0.8, p.pos.z + f.z * 1.8);
    heatPuff(p.ctx, c.clone(), 2.2, 2.5, 1.5); p._burst?.('fire', c, { count: 14, speed: 4 }); p._audio?.('fire', { pitch: 1.2 });
    let list = []; try { list = p.ctx.world?.entitiesInRadius?.(c, 2.2, (e) => e && e !== p && e.alive !== false && typeof e.onHit === 'function') || []; } catch (e) {}
    for (const e of list) { try { e.onHit({ kind: 'fire', element: 'fire', damage: 1, from: p, dir: f.clone(), pos: c.clone(), source: { suit: 'crumb_hot_sauce' } }, p.ctx); } catch (err) {} }
    return true;
  },
});

// ================================================================== pickups (suits + items)
class Pick extends Collectible { constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; } onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } } }
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
const pick = (o) => ({ category: o.category || 'items', scaleMode: 'none', tier: 1, franchise: 'crumb', w4: true, props: {}, ...o, tags: ['kitchen', ...(o.tags || [])], colliders: () => [sensorCyl(0.55, o.size[1])],
  create: (part, ctx) => new Pick(part, ctx, { spinRate: 2.5, bobAmp: 0.12, radius: 0.55, centerY: o.size[1] / 2 }, o.fn) });
function suitJar(kit, c, inner) { const g = kit.group(); const jar = kit.cyl(0.38, 0.38, 0.8, kit.mat(0xe8f6ff, { transparent: true, opacity: 0.4 }), 16); g.add(jar); const lid = kit.cyl(0.4, 0.4, 0.14, c, 16); lid.position.y = 0.8; g.add(lid); inner.position.y = 0.3; g.add(inner); return g; }
const giveSuit = (ctx, id) => { const p = ctx.player; try { if (p?.giveSuit) p.giveSuit(id); else p?.givePowerup?.('suit_' + id); } catch (e) {} };
const suitJelly = pick({ id: 'crumb_suit_jelly', category: 'powerups', label: 'Jelly Suit', size: [1, 1.4, 1], tags: ['suit', 'power suit', 'jelly', 'bounce'],
  description: 'Power suit: Jelly. Ground-pound landings spring you three times as high; Action = wobble slam. Strong heat melts it off.',
  buildMesh: (part, kit) => kit.group(spinG(kit, 0.2, suitJar(kit, C.jelly, kit.blob(0.28, kit.mat(C.jelly, { transparent: true, opacity: 0.8 }), undefined, 1, 0.8, 1)))),
  fn: (ctx, it) => { giveSuit(ctx, 'crumb_jelly'); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'powerup', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: C.jelly }); } });
const suitHot = pick({ id: 'crumb_suit_hot_sauce', category: 'powerups', label: 'Hot Sauce Suit', size: [1, 1.4, 1], tags: ['suit', 'power suit', 'fire', 'heat'],
  description: 'Power suit: Hot Sauce. Running leaves a trail of heat; Action = flame breath; walk on fire and hobs. Water douses it.',
  buildMesh: (part, kit) => kit.group(spinG(kit, 0.2, suitJar(kit, C.tomato, kit.blob(0.26, emis(kit, C.tomato, 0.5), undefined, 1, 1.3, 1)))),
  fn: (ctx, it) => { giveSuit(ctx, 'crumb_hot_sauce'); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'powerup', { pos: p }); burst(ctx, 'fire', p, { count: 14 }); } });
// walking heat / chill source that follows the hero for a while
function aura(ctx, power, secs, color) {
  const t0 = ctx.time ?? 0; const src = { heatR: 3.5, alive: true, heatPos() { return ctx.player?.pos || _w; }, heatPower() { const k = ((ctx.time ?? 0) - t0) / secs; if (k >= 1 || !ctx.player || ctx.player.dead) { this.alive = false; return 0; } return power; } };
  addHeat(ctx, src); toast(ctx, power > 0 ? 'Chili Charm! You are a walking heat source' : 'Mint Leaf! You are a walking chill source');
  try { ctx.player?.flashTint?.(color, secs); } catch (e) {}
  return src;
}
const chili = pick({ id: 'crumb_chili_charm', label: 'Chili Charm', size: [0.7, 1.1, 0.7], tags: ['heat', 'charm', 'powerup', 'fire'],
  description: 'For 15 s you are a walking heat source (3.5 m): melt chocolate, rise and bake dough, bake batter, soften jelly guards, make the Souffle Sultan rise.',
  buildMesh: (part, kit) => { // a curved red pepper, tip down, with a green cap and stem
    const pts = [new THREE.Vector2(0.001, 0)]; for (let i = 1; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.17 * Math.sin(t * Math.PI / 2) ** 0.75, t * 0.72)); } pts.push(new THREE.Vector2(0.001, 0.74));
    const c = kit.mesh(new THREE.LatheGeometry(pts, 14), emis(kit, C.tomato, 0.35)); c.position.y = -0.36; const cap = kit.cyl(0.15, 0.17, 0.06, C.lime, 10); cap.position.y = 0.34; const st = kit.cyl(0.03, 0.04, 0.2, C.lime, 6); st.position.set(0.04, 0.4, 0); st.rotation.z = -0.5;
    const pep = kit.group(c, cap, st); pep.rotation.z = 0.35; return kit.group(spinG(kit, 0.55, pep)); },
  fn: (ctx, it) => { aura(ctx, 1.4, 15, C.tomato); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'powerup', { pos: p, pitch: 1.3 }); burst(ctx, 'fire', p, { count: 10 }); } });
const mint = pick({ id: 'crumb_mint_leaf', label: 'Mint Leaf', size: [0.8, 1, 0.8], tags: ['chill', 'cold', 'charm', 'powerup', 'ice'],
  description: 'For 15 s you are a walking chill source (3.5 m): jelly sets into trampolines, chocolate firms up, dough stops rising.',
  buildMesh: (part, kit) => { // an upright pointed leaf with a centre vein and a short stalk
    const sh = new THREE.Shape(); sh.moveTo(0, -0.38); sh.quadraticCurveTo(0.34, -0.12, 0, 0.42); sh.quadraticCurveTo(-0.34, -0.12, 0, -0.38);
    const l = kit.mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -0.02), kit.mat(C.mint, { emissive: C.mintDark, emissiveIntensity: 0.3 }));
    const v = kit.box(0.03, 0.66, 0.08, C.mintDark); v.position.y = -0.33; const stalk = kit.cyl(0.025, 0.03, 0.16, C.mintDark, 6); stalk.position.y = -0.52; const leaf = kit.group(l, v, stalk); leaf.rotation.z = 0.25;
    return kit.group(spinG(kit, 0.55, leaf)); },
  fn: (ctx, it) => { aura(ctx, -1.4, 15, C.mint); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'powerup', { pos: p, pitch: 1.6 }); burst(ctx, 'ice', p, { count: 10 }); } });

// ================================================================== exploration (quest kit)
export const KEY_WHISK = defineKeyItem({ id: 'crumb_golden_whisk', label: 'Golden Whisk', color: 0xffc94a, icon: 'key', franchise: 'crumb', blurb: 'The Head Baker\'s whisk: it unlocks lid hatches all over the kitchen' });
export const KEY_MITT = defineKeyItem({ id: 'crumb_oven_mitt', label: 'Oven Mitt', color: C.jam, icon: 'key', franchise: 'crumb', blurb: 'Lets you open the hot oven door' });
export const AB_JELLY = defineAbility({ id: 'crumb_jelly_bounce', label: 'Jelly Bounce', color: C.jelly, icon: 'move', kind: 'suit', suit: 'crumb_jelly', franchise: 'crumb', verb: 'Pound-bounce three times as high', blurb: 'Gives the Jelly Suit: ground-pound landings spring you up high shafts; squeezes through jelly grates', gateWord: 'jelly' });
export const AB_HOT = defineAbility({ id: 'crumb_hot_sauce', label: 'Hot Sauce', color: C.tomato, icon: 'move', kind: 'suit', suit: 'crumb_hot_sauce', franchise: 'crumb', verb: 'Leave heat as you run, breathe fire', blurb: 'Gives the Hot Sauce Suit: melt caramel doors, bake batter bridges, light candles', gateWord: 'heat' });
registerGateStyle('crumb', { label: 'Iced cake door', frame: 0xf2cf8a, trim: 0xff9ec4, glow: 0xffd23f, stone: 'wood', shape: 'arch', breakFx: 'rubble', sound: 'pop',
  build(kit, spec) { const w = spec?.w ?? 3, h = spec?.h ?? 3.5; const g = kit.group(); const F = K(kit); for (const s of [-1, 1]) { const post = F.panel(0.6, h, 0.9, 0xf2cf8a, 0.15); post.position.x = s * (w / 2 + 0.3); g.add(post); } const top = F.panel(w + 1.2, 0.6, 0.9, 0xf2cf8a, 0.15); top.position.y = h; g.add(top); const ice = F.panel(w + 1.3, 0.18, 1.0, 0xff9ec4, 0.08); ice.position.y = h + 0.55; g.add(ice); for (let i = 0; i < 7; i++) { const d = kit.blob(0.12, 0xff9ec4, undefined, 1, 2, 0.7); d.position.set(-w / 2 - 0.5 + (i * (w + 1)) / 6, h + 0.45, 0.48); g.add(d); } return g; } });
const GATES = [
  mvGate({ id: 'mv_crumb_caramel_door', label: 'Caramel Glass Door', franchise: 'crumb', kind: 'door', need: 'ability:crumb_hot_sauce', size: [3, 3.5, 0.6], tags: ['kitchen', 'caramel', 'heat'],
    description: 'A pane of amber caramel glass in an iced cake doorway: only the Hot Sauce Suit\'s heat melts it open (gate: ability Hot Sauce).' }),
  mvGate({ id: 'mv_crumb_lid_hatch', label: 'Saucepan Lid Hatch', franchise: 'crumb', kind: 'seal', need: 'item:crumb_golden_whisk', size: [3.5, 3.5, 0.6], tags: ['kitchen', 'hatch', 'key', 'lid'],
    description: 'A giant saucepan lid bolted upright across a cupboard doorway: the Golden Whisk prises it open (gate: key item Golden Whisk).' }),
  mvGate({ id: 'mv_crumb_jelly_grate', label: 'Jelly Grate', franchise: 'crumb', kind: 'barrier', need: 'ability:crumb_jelly_bounce', size: [3.5, 3.5, 0.6], tags: ['kitchen', 'grate', 'squeeze'],
    description: 'A sink grate too tight for a hero: in the Jelly Suit you squish right through (gate: ability Jelly Bounce).' }),
  mvGate({ id: 'mv_crumb_oven_door', label: 'Hot Oven Door', franchise: 'crumb', kind: 'door', need: 'item:crumb_oven_mitt', size: [3.5, 3.5, 0.6], tags: ['kitchen', 'oven', 'door'],
    description: 'The oven door, too hot to touch bare-handed: carry the Oven Mitt to open it (gate: key item Oven Mitt).' }),
];
const SHRINES = [
  mvPickup({ id: 'mv_crumb_jelly_shrine', base: 'cake_stand', label: 'Jelly Mould Shrine', franchise: 'crumb', grant: 'ability:crumb_jelly_bounce', look: 'shrine', color: C.jelly, description: 'A wobbling jelly on a cake stand: grants Jelly Bounce (the Jelly Suit) for good in this quest.' }),
  mvPickup({ id: 'mv_crumb_sauce_shrine', base: 'doily', label: 'Hot Sauce Shrine', franchise: 'crumb', grant: 'ability:crumb_hot_sauce', look: 'shrine', color: C.tomato, description: 'A bottle of legendary hot sauce on a doily: grants Hot Sauce (the Hot Sauce Suit) for good in this quest.' }),
  mvPickup({ id: 'mv_crumb_golden_whisk', look: 'whisk', label: 'Golden Whisk', franchise: 'crumb', grant: 'item:crumb_golden_whisk', color: 0xffc94a, description: 'Key item: opens Saucepan Lid Hatches.' }),
  mvPickup({ id: 'mv_crumb_oven_mitt', look: 'mitt', label: 'Oven Mitt', franchise: 'crumb', grant: 'item:crumb_oven_mitt', color: C.jam, description: 'Key item: opens the Hot Oven Door.' }),
];
const SECRET = mvBreakable({ id: 'mv_crumb_biscuit_wall', label: 'Biscuit Secret Wall', franchise: 'crumb', by: 'pound', size: [3, 3, 1], look: 'sand', face: 'biscuit', description: 'A wall of stacked shortbread with a hairline crack: ground-pound next to it (or on top) to crumble it and find what is behind.' });
export const QUEST_DEFS = [...GATES, ...SHRINES, SECRET].filter(Boolean);
for (const d of QUEST_DEFS) { d.franchise = 'crumb'; d.questPiece = true; d.w4 = true; }

export const POWERS = [suitJelly, suitHot, chili, mint];
suitJelly.suitId = 'crumb_jelly'; suitHot.suitId = 'crumb_hot_sauce';
export const GOLDEN_WHISK_FLAG = 'crumb_golden_whisk';
void hasTag; void removeHeat; void ball; void cylC; void coneC; void whiskMesh; void mitt;
