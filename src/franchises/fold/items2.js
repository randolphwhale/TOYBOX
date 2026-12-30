// fold Wave 4 items: each one is a verb of the Crease / Flat / Ink family (not another coin).
//   Ink Refill    +3 Ink Brush charges (any easel)          Bone Folder   refolds every fold part within 12 m at once
//   Flat Charm    20 s of Fold Flat at will                  Matchbook     3 flames: E lights a Fuse Wall; touches light lanterns
//   Blotting Sheet dries you and all soggy paper near you    Eraser Nub    erases the nearest ink step, ink blot or blotter
//   Pop-Up Card   a staircase pops up in front of you        Royal Seal    a key item: opens every Wax-Seal Door of the game
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { liveSet, spawnPart } from '../../parts/mech_util.js';
import { C, sheet, tri, facet, pyramid, brush, pencil, at } from './models.js';
import { foldFlat } from './status.js';

const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const report = (ctx, tag) => { try { ctx.objectives?.report?.('collect', { tag, n: 1 }); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
const _v = new THREE.Vector3();
class Item extends Collectible { constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; } onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } } }
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 1, tags: ['paper', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(0.55, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: 2.4, bobAmp: 0.12, radius: 0.55, centerY: size[1] / 2 }, fn),
});
const near = (ctx, pos, r, test) => (ctx.world?.entities || []).filter((e) => e && !e._removed && !e.dead && e.alive !== false && e.pos && test(e) && e.pos.distanceTo(pos) < r);
const fx = (ctx, it, kind, color, n = 12) => { const p = toWorld(it, 0, 0.6, 0); burst(ctx, kind, p, { count: n, color }); return p; };

export const inkRefill = item('fold_ink_refill', 'Ink Refill', 'A bottle of brush ink: +3 charges for every Ink Brush Easel', [0.8, 1.1, 0.8],
  (part, kit) => { const b = kit.cyl(0.25, 0.3, 0.5, C.inkBlue, 12); const n = kit.cyl(0.14, 0.18, 0.15, C.ink, 10); n.position.y = 0.5; const l = kit.box(0.4, 0.18, 0.02, C.cream); l.position.set(0, 0.18, 0.28); return kit.group(spinG(kit, 0.25, b, n, l)); },
  (ctx, it) => { ctx._foldInk = (ctx._foldInk || 0) + 3; sound(ctx, 'powerup', { pos: fx(ctx, it, 'splash', C.inkBlue), pitch: 1.3 }); toast(ctx, '+3 ink for the brush easels'); report(ctx, 'ink_refill'); }, { tags: ['ink', 'refill', 'brush'] });
export const boneFolder = item('fold_bone_folder', 'Bone Folder', 'A craftsman\'s folding tool: picking it up REFOLDS every fold part within 12 m at once (bridges, panels, screens, spreads)', [0.6, 1.2, 0.6],
  (part, kit) => { const b = kit.roundedBox(0.16, 0.9, 0.05, 0.05, kit.mat(0xf2ead8)); b.position.y = -0.2; return kit.group(spinG(kit, 0.4, b), at(kit.sparkleRing(0.45, C.gold), 0, 0.05, 0)); },
  (ctx, it) => { const p = toWorld(it, 0, 0, 0); let n = 0; for (const e of liveSet(ctx, 'fold_folds')) { if (e?.pos && e.pos.distanceTo(p) < 12 && e.flip?.(true)) n++; } for (const e of near(ctx, p, 12, (q) => q.part?.type === 'fold_popup_spread')) { e.turn?.(); n++; } sound(ctx, 'whoosh', { pos: p, pitch: 0.8 }); burst(ctx, 'ring', p.setY(p.y + 0.3), { size: 12, color: C.paper }); toast(ctx, n ? `Refolded ${n} part${n > 1 ? 's' : ''}!` : 'Nothing to refold here.'); report(ctx, 'bone_folder'); }, { tags: ['tool', 'fold', 'crease', 'puzzle'] });
export const flatCharm = item('fold_flat_charm', 'Flat Charm', 'A paper charm: 20 seconds of Fold Flat (slip through slits, drift down like a sheet)', [0.8, 1.2, 0.3],
  (part, kit) => { const s = sheet(kit, 0.6, 0.8, 0.03, 'sakura'); s.position.y = -0.3; const k = kit.cyl(0.04, 0.04, 0.3, C.red, 6); k.position.y = 0.5; return kit.group(spinG(kit, 0.5, s, k)); },
  (ctx, it) => { foldFlat(ctx, 20); sound(ctx, 'powerup', { pos: fx(ctx, it, 'sparkle', C.paper), pitch: 1.5 }); toast(ctx, 'FLAT for 20 s: slip through slits!'); report(ctx, 'flat_charm'); }, { tags: ['charm', 'flat', 'power'] });
export const matchbook = item('fold_matchbook', 'Matchbook', 'Three matches: press Action at a Fuse Wall to light it (they also light the next lantern you touch)', [0.7, 1, 0.4],
  (part, kit) => { const b = kit.box(0.5, 0.35, 0.12, C.red); b.position.y = -0.2; const m = kit.cyl(0.02, 0.02, 0.3, C.wood, 5); m.position.set(0.1, 0.15, 0); const h = kit.sphere(0.04, C.red); h.position.set(0.1, 0.43, 0); return kit.group(spinG(kit, 0.4, b, m, h)); },
  (ctx, it) => { ctx._foldMatches = (ctx._foldMatches || 0) + 3; sound(ctx, 'coin', { pos: fx(ctx, it, 'fire', C.flame, 6), pitch: 0.9 }); toast(ctx, '3 matches: light a Fuse Wall with {action}'); report(ctx, 'matchbook'); }, { tags: ['fire', 'match', 'fuse'] });
export const blottingSheet = item('fold_blotting_sheet', 'Blotting Sheet', 'Dries you and every soggy paper part within 10 m instantly', [0.9, 1, 0.3],
  (part, kit) => { const s = sheet(kit, 0.7, 0.5, 0.04, 0xf0d8e8); s.position.y = -0.2; return kit.group(spinG(kit, 0.45, s)); },
  (ctx, it) => { const p = toWorld(it, 0, 0, 0); for (const e of liveSet(ctx, 'fold_paper')) { if (e?.pos && e.pos.distanceTo(p) < 10 && e.soggyT > 0) { e.soggyT = 0; e.setSoggyLook?.(false); } } try { const pl = ctx.player; if (pl?._es) pl._es.wet = 0; } catch (e) {} sound(ctx, 'whoosh', { pos: p, pitch: 1.4 }); burst(ctx, 'smoke', p.setY(p.y + 0.5), { count: 14, color: 0xffffff }); toast(ctx, 'All dry!'); report(ctx, 'blotting_sheet'); }, { tags: ['dry', 'water', 'paper'] });
export const eraserNub = item('fold_eraser_nub', 'Eraser Nub', 'Rubs out the nearest ink: an ink step, an Ink Blot or a Blotter within 8 m', [0.7, 0.9, 0.5],
  (part, kit) => { const e = kit.roundedBox(0.5, 0.3, 0.3, 0.08, kit.mat(C.eraser)); e.position.y = -0.1; return kit.group(spinG(kit, 0.35, e)); },
  (ctx, it) => { const p = toWorld(it, 0, 0, 0); const list = near(ctx, p, 8, (e) => ['fold_ink_step', 'fold_ink_blot', 'fold_blotter'].includes(e.part?.type)).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p)); const t = list[0]; if (t) { burst(ctx, 'poof', t.pos.clone(), { count: 12 }); if (t.isEnemy) t.die?.('poof'); else try { ctx.despawn?.(t); } catch (e) {} } sound(ctx, 'pop', { pos: p, pitch: 1.2 }); toast(ctx, t ? 'Erased!' : 'Nothing inky nearby.'); report(ctx, 'eraser_nub'); }, { tags: ['eraser', 'ink', 'remove'] });
export const popupCard = item('fold_popup_card', 'Pop-Up Card', 'A greeting card: on pickup a paper staircase pops up right in front of you (it stays)', [0.8, 1, 0.4],
  (part, kit) => { const a = sheet(kit, 0.5, 0.6, 0.03, C.cream); a.position.set(-0.2, -0.3, 0); a.rotation.y = 0.5; const b = sheet(kit, 0.5, 0.6, 0.03, 'dots'); b.position.set(0.2, -0.3, 0); b.rotation.y = -0.5; return kit.group(spinG(kit, 0.4, a, b)); },
  (ctx, it) => { const pl = ctx.player; const y = pl?.yaw ?? 0; const p = toWorld(it, 0, 0, 0); spawnPart(ctx, 'fold_paper_steps', _v.set(p.x + Math.sin(y) * 2, p.y, p.z + Math.cos(y) * 2), y, {}); burst(ctx, 'confetti', _v.clone().setY(p.y + 1), { count: 14 }); sound(ctx, 'spring', { pos: p }); report(ctx, 'popup_card'); }, { tags: ['pop-up', 'stairs', 'card'] });
export const royalSeal = item('fold_royal_seal', 'Royal Seal', 'The queen\'s seal (a key item): opens every Wax-Seal Door of the game, and counts as a Seal Stamp for rules', [0.9, 1.2, 0.9],
  (part, kit) => { const d = kit.cyl(0.35, 0.35, 0.1, kit.mat(C.red, { emissive: 0x401010 }), 18); d.rotation.x = Math.PI / 2; const c = pyramid(kit, 0.16, 0.2, C.gold, 5); c.position.set(0, 0.1, 0.06); c.rotation.x = Math.PI / 2; return kit.group(spinG(kit, 0.6, d, c), at(kit.sparkleRing(0.5, C.gold), 0, 0.05, 0)); },
  (ctx, it) => { try { ctx.rules?.inventory?.add?.('fold_seal_stamp', 99); } catch (e) {} try { ctx.inventory?.add?.('fold_seal_stamp', 99); } catch (e) {} try { ctx.kits?.quest?.giveItem?.('fold_royal_seal', 1); } catch (e) {} ctx._foldRoyalSeal = true; sound(ctx, 'star', { pos: fx(ctx, it, 'star', C.gold) }); toast(ctx, 'The ROYAL SEAL! Every Wax-Seal Door will open for you.'); report(ctx, 'royal_seal'); }, { tags: ['key', 'seal', 'quest', 'royal'], tier: 2 });

export const ITEMS2 = [inkRefill, boneFolder, flatCharm, matchbook, blottingSheet, eraserNub, popupCard, royalSeal];
