// tide collectibles: doubloon, pearl, map piece, brass key, clam heart, powder pouch (ammo), tide token.
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { T, C, ball } from './models.js';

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

function doubloonMesh(kit, r = 0.34) {
  const F = T(kit); const g = kit.group();
  const body = new THREE.CylinderGeometry(r, r, r * 0.22, 20); body.rotateX(Math.PI / 2);
  g.add(kit.mesh(body, C.gold, { emissive: 0x553300 }));
  const rim = kit.torus(r * 0.95, r * 0.07, F.m('brass')); rim.geometry.translate(0, -r * 1.02, 0); g.add(rim);
  // anchor emblem
  const st = kit.box(r * 0.12, r * 0.9, r * 0.32, 0xd99a20, { emissive: 0x442200 }); st.position.y = -r * 0.45; g.add(st);
  const bar = kit.box(r * 0.6, r * 0.12, r * 0.32, 0xd99a20, { emissive: 0x442200 }); bar.position.y = r * 0.22; g.add(bar);
  return g;
}

export const doubloon = item('tide_doubloon', 'Doubloon', 'Brinebeard gold coin (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => kit.group(spinG(kit, 0.5, doubloonMesh(kit))),
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 0.9 }); burst(ctx, 'sparkle', p, { count: 6, color: C.gold }); report(ctx, 'doubloon'); },
  { r: 0.45, spin: 4, tags: ['coin', 'gold', 'money'] });

export const pearl = item('tide_pearl', 'Sea Pearl', 'Lustrous pearl in an open clam (+5 coins)', [0.9, 1, 0.9],
  (part, kit) => { const F = T(kit); const clam = kit.blob(0.38, C.shell, undefined, 1, 0.3, 1); const top = kit.blob(0.38, 0xffe0cc, undefined, 1, 0.3, 1); top.position.set(0, 0.12, -0.25); top.rotation.x = -0.9; const pr = ball(kit, 0.18, C.pearl, { emissive: 0x6a6088 }); pr.position.y = 0.3; return kit.group(clam, top, spinG(kit, 0.3, pr), kit.at(kit.sparkleRing(0.42, 0xffffff), 0, 0.05, 0)); },
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.4 }); burst(ctx, 'sparkle', p, { count: 14, color: C.pearl }); report(ctx, 'pearl'); },
  { r: 0.5, spin: 1.5, tags: ['coin', 'gem', 'treasure'] });

export const mapPiece = item('tide_map_piece', 'Map Piece', 'A torn treasure-map corner; find them all to complete the map', [0.9, 1.1, 0.3],
  (part, kit) => { const F = T(kit); const paper = F.panel(0.6, 0.6, 0.04, 0xf0deb0, 0.02); paper.position.y = -0.3; const x1 = kit.box(0.3, 0.06, 0.05, C.sash); x1.rotation.z = 0.8; const x2 = kit.box(0.3, 0.06, 0.05, C.sash); x2.rotation.z = -0.8; const dash = kit.box(0.25, 0.03, 0.05, 0x8a6a48); dash.position.set(-0.12, -0.18, 0); return kit.group(spinG(kit, 0.6, paper, x1, x2, dash)); },
  (ctx, it) => {
    const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'confetti', p, { count: 14 }); report(ctx, 'map');
    const w = ctx.world; const k = '_tideMap'; w[k] = (w[k] || 0) + 1;
    const total = (ctx.level?.parts || []).filter((q) => q.type === 'tide_map_piece').length || 4;
    if (w[k] >= total) { toast(ctx, 'Treasure map complete! X marks the spot...'); try { ctx.events?.emit('tideMapComplete', {}); } catch (e) {} for (const d of ctx.world?.entitiesInRadius?.(ctx.player.pos, 400, (e) => e.isDigSpot) || []) d.reveal?.(); }
    else toast(ctx, `Map piece ${w[k]} / ${total}`);
  }, { r: 0.5, spin: 2, tags: ['map', 'quest', 'paper'] });

export const brassKey = item('tide_brass_key', 'Brass Key', 'Opens locked doors (counts as a key)', [0.6, 1.1, 0.3],
  (part, kit) => { const F = T(kit); const ring = kit.torus(0.16, 0.05, F.m('brass')); ring.position.y = 0.05; const sh = kit.box(0.07, 0.45, 0.07, F.m('brass')); sh.position.y = -0.4; const bit = kit.box(0.16, 0.08, 0.07, F.m('brass')); bit.position.set(0.08, -0.38, 0); const gem = ball(kit, 0.06, 0x7ff5e8, { emissive: 0x1fa6a8 }); gem.position.y = 0.21; return kit.group(spinG(kit, 0.6, ring, sh, bit, gem)); },
  (ctx, it) => { ctx.game?.addKey?.(); sound(ctx, 'key', { pos: toWorld(it, 0, 0.6, 0) }); burst(ctx, 'sparkle', toWorld(it, 0, 0.6, 0), { count: 12, color: 0xc9a43a }); },
  { r: 0.45, spin: 2.5, tags: ['key', 'unlock'] });

export const clamHeart = item('tide_clam_heart', 'Clam Heart', 'A rosy clam that restores a heart', [0.8, 1, 0.8],
  (part, kit) => { // an open clam: bowl-shaped lower shell, upper shell hinged at the back and tipped open, a rosy heart-pearl inside
    const h = kit.heart(0.22, C.coral || 0xff7f6e); h.position.y = -0.3; const low = kit.blob(0.34, C.shell, undefined, 1, 0.3, 0.9); low.rotation.x = Math.PI; low.position.y = 0.2;
    const up = kit.blob(0.34, C.shell, undefined, 1, 0.3, 0.9); up.position.z = 0.3; const hinge = kit.group(up); hinge.position.set(0, 0.2, -0.3); hinge.rotation.x = -0.9;
    const g = kit.group(low, hinge); return kit.group(spinG(kit, 0.55, h), g); },
  (ctx, it) => { ctx.game?.heal?.(1); sound(ctx, 'heal', { pos: toWorld(it, 0, 0.5, 0) }); burst(ctx, 'sparkle', toWorld(it, 0, 0.5, 0), { count: 10, color: 0xff7f6e }); },
  { r: 0.5, spin: 2, tags: ['heart', 'health', 'heal'] });

export const powderPouch = item('tide_powder_pouch', 'Powder Pouch', 'Refills ammo for your active pistol, blunderbuss or launcher', [0.7, 0.9, 0.7],
  (part, kit) => { const b = kit.blob(0.25, 0x8a6a48, undefined, 1, 1.2, 1); b.position.y = -0.3; const tie = kit.cyl(0.08, 0.1, 0.12, C.rope, 8); tie.position.y = 0.0; const tag = kit.box(0.14, 0.1, 0.02, C.sash); tag.position.set(0, -0.1, 0.22); return kit.group(spinG(kit, 0.45, b, tie, tag)); },
  (ctx, it) => { const eq = ctx.equipment; const id = eq?.active; const n = id && Number.isFinite(eq.ammo?.(id)) ? 10 : 0; if (n) eq.addAmmo(id, n); sound(ctx, 'reload', { pos: toWorld(it, 0, 0.5, 0) }); toast(ctx, n ? '+10 ammo' : 'Powder pouch (nothing to refill)'); },
  { r: 0.45, spin: 2, tags: ['ammo', 'refill'] });

export const tideToken = item('tide_token', 'Brinebeard Token', 'Collect tokens to unlock more Brinebeard Bay toys', [0.9, 1.2, 0.3],
  (part, kit) => { const F = T(kit); const d = doubloonMesh(kit, 0.4); const ring = kit.torus(0.48, 0.05, F.m('glow')); ring.geometry.translate(0, -0.53, 0); const wave = kit.box(0.4, 0.1, 0.12, F.m('sea')); wave.position.y = -0.05; wave.position.z = 0.05; return kit.group(spinG(kit, 0.6, d, ring, wave), kit.at(kit.sparkleRing(0.5, 0x7ff5e8), 0, 0.05, 0)); },
  (ctx, it) => {
    const c = ctx.collection; let n = 0;
    try { n = typeof c?.addToken === 'function' ? c.addToken('tide') : typeof c?.addTokens === 'function' ? c.addTokens('tide', 1) : 0; } catch (e) {}
    const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'unlock', { pos: p }); burst(ctx, 'confetti', p, { count: 20 }); burst(ctx, 'ring', p, { color: 0x7ff5e8, size: 1.4 });
    report(ctx, 'token'); toast(ctx, `Brinebeard token${n ? ` (${n})` : ''}!`);
  }, { r: 0.55, spin: 2.2, tier: 0, tags: ['token', 'unlock', 'collectible'] });

export const ITEMS = [doubloon, pearl, mapPiece, brassKey, clamHeart, powderPouch, tideToken];
