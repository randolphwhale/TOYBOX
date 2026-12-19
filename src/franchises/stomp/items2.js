// stomp Wave 4 items (franchises_B.md 6.5): portable scale-shift and city-side pickups.
//   Shrink Soda (Tiny for 20 s), Grow Gum (Big for 20 s), Titan Tonic (Titan for 12 s), Hard Hat (absorbs one hit: rubble, squish),
//   Lost Citizen (a tiny toy townsperson: rescue it to fill Evacuation Meters, rule counter 'rescued'), City Seal (allegiance key:
//   sets game flag stomp.side = city, counts as a key item).
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { registerPowerup } from '../../play/powerups.js';
import { C, ball, cylC, coneC } from './models.js';
import { setHeroSize } from './scale.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
const N = (label, d, min, max, step = 1) => ({ type: 'number', label, default: d, min, max, step });

registerPowerup({ id: 'stomp_hard_hat', label: 'Hard Hat', color: C.hazard, duration: 0, absorbsHit: true, franchise: 'stomp', description: 'Takes one hit for you (falling rubble, a squish, a bump)', tuning() {},
  onGain(p, ctx) { toast(ctx, 'Hard Hat on: the next hit just dents it'); }, onLose(p, ctx) { burst(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 1.6), { count: 10, color: C.hazard }); sound(ctx, 'clang', { pos: p.pos, pitch: 1.3 }); } });

class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, franchise: 'stomp', tags: ['stomp', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: extra.spin ?? 3, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});
const secsOf = (it, d) => { const v = +it.part?.props?.duration; return Number.isFinite(v) && v >= 0 ? v : d; };
function can(kit, body, label, cap = C.steel) {
  const g = kit.group(); const c = cylC(kit, 0.2, 0.2, 0.5, body, 16); g.add(c); const band = cylC(kit, 0.205, 0.205, 0.18, label, 16); band.position.y = 0.02; g.add(band);
  const top = cylC(kit, 0.17, 0.2, 0.05, cap, 16); top.position.y = 0.27; g.add(top); const tab = kit.torus(0.05, 0.015, cap); tab.rotation.x = Math.PI / 2; tab.position.set(0.05, 0.3, 0); g.add(tab); return g;
}

export const shrinkSoda = item('stomp_shrink_soda', 'Shrink Soda', 'Fizzy pink soda: you go Tiny for a while (fit through vents and dollhouse doors). Lasts its Duration (0 = until hit)', [0.7, 1, 0.7],
  (part, kit) => { const c = can(kit, C.pink, C.white); const b = kit.blob(0.08, C.white, undefined, 1, 1, 1); b.position.set(-0.06, 0.38, 0.05); return kit.group(spinG(kit, 0.5, c, b)); },
  (ctx, it) => { setHeroSize(ctx, 'tiny', secsOf(it, 20)); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'pop', { pos: p, pitch: 1.6 }); burst(ctx, 'bubble', p, { count: 10 }); report(ctx, 'shrink_soda'); },
  { tags: ['shrink', 'soda', 'size', 'tiny', 'powerup'], props: { duration: N('Duration (s)', 20, 0, 120) } });
export const growGum = item('stomp_grow_gum', 'Grow Gum', 'A wad of bubble-gum that inflates YOU: Big for a while (barge through Brittle Facades, press heavy plates)', [0.7, 1, 0.7],
  (part, kit) => { const w = kit.roundedBox(0.5, 0.22, 0.3, 0.08, C.green); const st = kit.box(0.52, 0.06, 0.31, C.cream); const bub = ball(kit, 0.2, kit.mat(C.pink, { transparent: true, opacity: 0.8 })); bub.position.set(0, 0.25, 0.12); return kit.group(spinG(kit, 0.5, w, st, bub)); },
  (ctx, it) => { setHeroSize(ctx, 'big', secsOf(it, 20)); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'powerup', { pos: p, pitch: 0.8 }); burst(ctx, 'sparkle', p, { count: 12, color: C.green }); report(ctx, 'grow_gum'); },
  { tags: ['grow', 'gum', 'size', 'big', 'powerup'], props: { duration: N('Duration (s)', 20, 0, 120) } });
export const titanTonic = item('stomp_titan_tonic', 'Titan Tonic', 'A bubbling purple flask: you become a TITAN (walk through toy buildings, flatten small foes, lift dollhouse roofs) for a short while', [0.8, 1.2, 0.8],
  (part, kit) => { const f = kit.blob(0.28, kit.mat(C.purple, { emissive: C.purple, emissiveIntensity: 0.4 }), undefined, 1, 1, 1); const nk = cylC(kit, 0.08, 0.1, 0.25, C.glass, 10); nk.position.y = 0.32; const ck = cylC(kit, 0.09, 0.09, 0.08, C.hazard, 10); ck.position.y = 0.47; return kit.group(spinG(kit, 0.55, f, nk, ck)); },
  (ctx, it) => { setHeroSize(ctx, 'titan', secsOf(it, 12)); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'powerup', { pos: p, pitch: 0.55 }); burst(ctx, 'magic', p, { count: 20, color: C.purple }); try { ctx.camera?.shake?.(0.2, 220); } catch (e) {} report(ctx, 'titan_tonic'); },
  { tier: 1, r: 0.55, tags: ['grow', 'titan', 'size', 'potion', 'powerup'], props: { duration: N('Duration (s)', 12, 0, 120) } });
export const hardHat = item('stomp_hard_hat', 'Hard Hat', 'Construction hard hat: takes one hit for you (falling rubble, a steam-roller squish, a bump)', [0.8, 0.8, 0.8],
  (part, kit) => { const h = kit.blob(0.3, C.hazard, undefined, 1, 0.75, 1.1); const br = cylC(kit, 0.38, 0.4, 0.05, C.hazard, 16); br.position.y = -0.05; const ridge = kit.box(0.06, 0.08, 0.5, C.orange); ridge.position.y = 0.2; return kit.group(spinG(kit, 0.4, h, br, ridge)); },
  (ctx) => { ctx.player?.givePowerup?.('stomp_hard_hat'); report(ctx, 'hard_hat'); }, { tags: ['hat', 'helmet', 'armour', 'powerup'] });
export const lostCitizen = item('stomp_citizen', 'Lost Citizen', 'A tiny toy townsperson waving for help: touch to rescue them (rule counter "rescued" +1; Evacuation Meters fill)', [0.6, 0.9, 0.6],
  (part, kit) => { const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.05; g.add(s); const body = kit.capsule(0.12, 0.25, [C.sky, C.pink, C.mint, C.lemon][Math.abs(Math.round((part?.pos?.[0] || 0) * 3)) % 4]); body.position.y = 0.3; s.add(body);
    const head = ball(kit, 0.12, 0xffd6a8); head.position.y = 0.62; s.add(head); const arm = kit.capsule(0.03, 0.2, 0xffd6a8); arm.position.set(0.16, 0.55, 0); arm.rotation.z = -0.5; s.add(arm); const hat = cylC(kit, 0.1, 0.1, 0.06, C.ink, 10); hat.position.y = 0.74; s.add(hat); return g; },
  (ctx, it) => { try { ctx.rules?.vars?.add?.('rescued', 1); } catch (e) {} try { ctx.events?.emit?.('stompRescue', { n: 1 }); } catch (e) {} const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'cheer', { pos: p, pitch: 1.3 }); burst(ctx, 'confetti', p, { count: 10 }); report(ctx, 'citizen'); },
  { spin: 0.6, r: 0.45, tags: ['citizen', 'rescue', 'person', 'evacuate', 'escort'] });
export const citySeal = item('stomp_city_seal', 'City Seal', 'The Mayor\'s brass seal: proves you stand with the city (game flag stomp.side = city) and opens City Seal doors (counts as a key)', [0.8, 1, 0.3],
  (part, kit) => { const d = cylC(kit, 0.34, 0.34, 0.08, C.gold, 20); d.rotation.x = Math.PI / 2; const r = kit.torus(0.3, 0.03, C.corps); r.position.set(0, -0.33, 0.045); const tw = kit.group(); for (const [x, h] of [[-0.12, 0.25], [0, 0.35], [0.12, 0.2]]) { const t = kit.box(0.08, h, 0.03, C.corps); t.position.set(x, h / 2 - 0.15, 0.05); tw.add(t); } return kit.group(spinG(kit, 0.5, d, r, tw)); },
  (ctx, it) => { ctx.game?.addKey?.(); try { ctx.save?.setFlag?.('stomp.side', 'city'); ctx.rules?.vars?.set?.('stomp_side_city', 1); } catch (e) {} const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: C.gold }); toast(ctx, 'The City Seal: you stand with Big Stomp Boulevard'); report(ctx, 'city_seal'); report(ctx, 'key'); },
  { tier: 1, tags: ['key', 'seal', 'quest', 'allegiance'] });

export const ITEMS2 = [shrinkSoda, growGum, titanTonic, hardHat, lostCitizen, citySeal];
