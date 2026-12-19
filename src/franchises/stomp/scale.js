// stomp Wave 4 SCALE-SHIFT (docs/design/franchises_B.md 6.3): the hero changes size class ON FOOT, and the city answers to it.
//   Size classes   tiny 0.4x (fits vents, dollhouse doors and mini tunnels; jumps relatively high; squishable)
//                  toy  1x   (normal)
//                  big  1.8x (bumping a toy building cracks it; heavy plates press; a hit shrinks you back)
//                  titan 2.8x (walking flattens toy buildings and small foes; breaks Weight Plates; lifts Dollhouse roofs)
//   Implemented as three registered powerups (stomp_size_tiny / big / titan; one at a time), so a hit, a mutator or a rule can take
//   them away like any powerup. Timers run on ctx.time (deterministic). heroSize(p) reads the class (the quest kit's Pocket Charm
//   counts as tiny). setHeroSize(ctx, cls, secs) / shiftHeroSize(ctx, +-1, secs) are the one entry point (items, arches, foes).
// Signature mechanisms (6): Size-Ray Arch, Scale Zone, Weight Plate, Dollhouse Building, Storm Vent (tiny-only tube ride),
// Brittle Facade (crumbles under a big body, shrugs off weapons).
import * as THREE from 'three';
import { registerPowerup } from '../../play/powerups.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { box, surface, sensor } from '../../collision/shapes.js';
import { C, ball, cylC, coneC, hazardStripes, windows, door, awning, pitchedRoof, at } from './models.js';
import { gainRampage } from './rampage.js';

export const SIZE_ORDER = ['tiny', 'toy', 'big', 'titan'];
export const SIZE_SCALE = { tiny: 0.4, toy: 1, big: 1.8, titan: 2.8 };
const RUN = { tiny: 0.8, toy: 1, big: 1.15, titan: 1.35 }, JUMP = { tiny: 0.85, toy: 1, big: 1.25, titan: 1.55 };
const SIZE_COLOR = { tiny: 0xff7ab8, toy: 0xffd23f, big: 0x5fd35a, titan: 0x8a52e0 };
const SIZE_LABEL = { tiny: 'Tiny', toy: 'Toy-size', big: 'Big', titan: 'Titan' };
export const sizePid = (cls) => 'stomp_size_' + cls;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play?.(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst?.(k, pos, o); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const sig = (ctx, ch) => !!(ch && ctx.signals?.get?.(ch));
const tnow = (ctx) => ctx?.time ?? 0;

// ------------------------------------------------------------------ hero size API
export function heroSize(p) {
  if (!p) return 'toy';
  for (const c of ['tiny', 'big', 'titan']) if (p.hasPowerup?.(sizePid(c))) return c;
  const s = p.scale ?? 1; return s < 0.6 ? 'tiny' : s > 2.3 ? 'titan' : s > 1.4 ? 'big' : 'toy';
}
export const sizeRank = (cls) => Math.max(0, SIZE_ORDER.indexOf(cls));
export function setHeroSize(ctx, cls, secs = 0) {
  const p = ctx?.player; if (!p || p.dead || !SIZE_SCALE[cls]) return false;
  for (const c of ['tiny', 'big', 'titan']) if (c !== cls && p.hasPowerup?.(sizePid(c))) p.removePowerup(sizePid(c));
  p._stompSizeUntil = secs > 0 ? tnow(ctx) + secs : 0;
  if (cls !== 'toy' && !p.hasPowerup?.(sizePid(cls))) p.givePowerup?.(sizePid(cls));
  try { ctx.events?.emit?.('stompSize', { size: cls }); } catch (e) {}
  return true;
}
export function shiftHeroSize(ctx, dir, secs = 0) {
  const p = ctx?.player; if (!p) return false;
  const i = Math.max(0, Math.min(3, sizeRank(heroSize(p)) + Math.sign(dir || 0)));
  return setHeroSize(ctx, SIZE_ORDER[i], secs);
}

// titan / big bodies: walking into toy buildings and small foes (once per 0.25 s, from the powerup step)
function bodyCrush(p, ctx, cls) {
  const w = ctx.world; if (!w?.entitiesInRadius) return;
  const r = (p.radius || 0.4) + 3;
  let list = []; try { list = w.entitiesInRadius(p.pos, r, (e) => e && e !== p && e.alive !== false && !e.dead && (e.isToyBuilding || e.isEnemy || e.isBrittleFacade)) || []; } catch (e) { return; }
  for (const e of list) {
    if (e.isToyBuilding) {
      if (e.broken) continue; const [bw, bh, bd] = e.dims || [2, 2, 2]; const sx = e.scale?.x ?? 1, sz = e.scale?.z ?? 1;
      const dx = Math.abs(p.pos.x - e.pos.x), dz = Math.abs(p.pos.z - e.pos.z), m = (p.radius || 0.4) + 0.25;
      if (dx > (bw * sx) / 2 + m || dz > (bd * sz) / 2 + m || p.pos.y > e.pos.y + bh * (e.scale?.y ?? 1) + 0.3) continue;
      try { e.onHit({ kind: cls === 'titan' ? 'crush' : 'pound', damage: cls === 'titan' ? 99 : 1, from: p, pos: p.pos.clone(), dir: _a.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize().clone() }, ctx); } catch (er) {}
    } else if (e.isBrittleFacade) e.crumble?.(p);
    else if (cls === 'titan' && e.isEnemy && !e.isBoss && !e.isClockwork && e.pos && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < (p.radius || 1) + (e.radius || 0.5) + 0.2 && Math.abs(e.pos.y - p.pos.y) < 2.5) {
      try { e.onHit({ kind: 'crush', damage: 99, from: p, pos: p.pos.clone() }, ctx); } catch (er) {}
    }
  }
}
for (const cls of ['tiny', 'big', 'titan']) {
  const s = SIZE_SCALE[cls];
  registerPowerup({
    id: sizePid(cls), label: SIZE_LABEL[cls], color: SIZE_COLOR[cls], duration: 0, absorbsHit: cls !== 'tiny', franchise: 'stomp',
    description: cls === 'tiny' ? 'Tiny: slip through vents, dollhouse doors and mini tunnels; mind the traffic' : cls === 'big' ? 'Big: barge through toy walls; a hit shrinks you back' : 'Titan: flatten toy buildings and small foes just by walking; a hit shrinks you back',
    tuning(t) { t.scale = (t.scale || 1) * s; t.runSpeed *= RUN[cls]; t.jumpVel *= JUMP[cls]; },
    onGain(p, ctx) { fx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 20, color: SIZE_COLOR[cls] }); sfx(ctx, cls === 'tiny' ? 'pop' : 'powerup', p.pos, { pitch: cls === 'tiny' ? 1.7 : 0.7 }); p.model?.squash?.(cls === 'tiny' ? 0.6 : 1.4); },
    onLose(p, ctx) { fx(ctx, 'poof', p.pos.clone(), { count: 14 }); sfx(ctx, 'pop', p.pos, { pitch: 1.1 }); p._stompSizeUntil = 0; try { ctx.events?.emit?.('stompSize', { size: heroSize(p) }); } catch (e) {} },
    step(p, dt, ctx) {
      const u = p._stompSizeUntil || 0; if (u > 0 && tnow(ctx) >= u) { p.removePowerup(sizePid(cls)); return; }
      if (cls === 'tiny') { if (p._stompPocket && !p.hasPowerup?.('suit_stomp_pocket')) { p._stompPocket = false; p.removePowerup(sizePid(cls)); } return; } // Pocket Suit lost: grow back
      p._stompCrushT = (p._stompCrushT || 0) - dt; if (p._stompCrushT > 0) return; p._stompCrushT = 0.25;
      if (!p.mounted) bodyCrush(p, ctx, cls);
      if (cls === 'titan' && p.grounded && Math.hypot(p.vel.x, p.vel.z) > 3) { try { ctx.camera?.shake?.(0.08, 90); } catch (e) {} }
    },
  });
}

// ------------------------------------------------------------------ shared bits
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const BO = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const CH = (label = 'Channel (blank = none)', d = '') => ({ type: 'text', label, default: d, tip: 'A-H or any name' });
const SIZE_SEL = (label, d, extra = []) => SEL(label, [...extra, ...SIZE_ORDER], d);
const glowM = (kit, c, i = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: i });
const mech = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 1, franchise: 'stomp', ...o, tags: ['stomp', 'scale', 'size', 'signature', ...(o.tags || [])], create: (part, ctx) => new o.Cls(part, ctx) });
function sizeBadge(kit, cls, r = 0.32) { // round sign: a small and a big figure, the target one lit
  const g = kit.group(); const disc = kit.cyl(r, r, 0.06, C.white, 20); disc.rotation.x = Math.PI / 2; g.add(disc);
  const ring = kit.torus(r, 0.04, SIZE_COLOR[cls] ?? C.hazard); g.add(ring);
  const k = { tiny: 0.35, toy: 0.6, big: 0.85, titan: 1.05 }[cls] ?? 0.6; const fig = kit.group();
  const b = kit.capsule(0.07 * k, 0.16 * k, SIZE_COLOR[cls] ?? C.ink); b.position.y = -0.04; fig.add(b); fig.add(at(ball(kit, 0.07 * k, SIZE_COLOR[cls] ?? C.ink), 0, 0.12 * k, 0));
  fig.position.z = 0.05; fig.scale.setScalar(r / 0.32); g.add(fig); return g;
}

// =====================================================================================================================
// 1. Size-Ray Arch: walk through to change size class
// =====================================================================================================================
class RayArch extends Mech {
  constructor(part, ctx) { super(part, ctx); this.side = null; this.curtain = this.object3D.getObjectByName('curtain'); this.cd = 0; }
  step(dt, ctx) {
    const p = this.player; const W = num(this.part, 'width', 3); this.cd -= dt;
    if (this.curtain) { this.curtain.material.opacity = 0.25 + 0.12 * Math.sin(this.t * 5); this.curtain.position.y = 1.5 + 0.03 * Math.sin(this.t * 9); }
    if (!p || p.mounted) { this.side = null; return; }
    const l = this.playerLocal(); if (!l) return;
    const inside = Math.abs(l.x) < W / 2 && l.y > -0.5 && l.y < 3.4 && Math.abs(l.z) < 1.2;
    if (!inside) { this.side = null; return; }
    const s = l.z >= 0 ? 1 : -1;
    if (this.side != null && s !== this.side && this.cd <= 0) this.zap(p, ctx, s);
    this.side = s;
  }
  zap(p, ctx, s) {
    this.cd = 0.6; const to = str(this.part, 'to', 'tiny'); const secs = num(this.part, 'duration', 0);
    const both = bool(this.part, 'twoWay', true);
    let ok;
    if (to === 'up' || to === 'down') ok = shiftHeroSize(ctx, (to === 'up' ? 1 : -1) * (both && s < 0 ? -1 : 1), secs);
    else ok = setHeroSize(ctx, both && s < 0 ? 'toy' : to, secs);
    if (ok) { this.sfx('zap', { pitch: to === 'tiny' || to === 'down' ? 1.6 : 0.7 }); this.burst('magic', this.world(0, 1.5, 0), { count: 18, color: SIZE_COLOR[to] ?? C.hazard }); }
  }
}
function archMesh(part, kit) {
  const W = num(part, 'width', 3), to = str(part, 'to', 'tiny'); const g = kit.group(); const col = SIZE_COLOR[to] ?? (to === 'up' ? C.green : C.pink);
  for (const sx of [-1, 1]) {
    const post = kit.roundedBox(0.5, 3.2, 0.7, 0.12, C.white); post.position.x = sx * (W / 2 + 0.25); g.add(post);
    const st = hazardStripes(kit, 0.52, 0.3, 0.72, 2); st.position.set(sx * (W / 2 + 0.25), 0.2, 0); g.add(st);
    const coil = kit.group(); for (let i = 0; i < 4; i++) { const t = kit.torus(0.3, 0.05, C.steel); t.rotation.x = Math.PI / 2; t.position.y = 1 + i * 0.45; coil.add(t); } coil.position.x = sx * (W / 2 + 0.25); g.add(coil);
  }
  const top = kit.roundedBox(W + 1.1, 0.5, 0.8, 0.15, C.lilac); top.position.y = 3.2; g.add(top);
  const dish = coneC(kit, 0.45, 0.4, C.steel, 14); dish.rotation.x = Math.PI; dish.position.y = 3.05; g.add(dish);
  const em = ball(kit, 0.16, glowM(kit, col, 1)); em.position.y = 2.75; em.castShadow = false; g.add(em);
  const cur = kit.mesh(new THREE.PlaneGeometry(W, 3), kit.mat(col, { transparent: true, opacity: 0.3, emissive: col, emissiveIntensity: 0.6, side: THREE.DoubleSide, depthWrite: false })); cur.name = 'curtain'; cur.userData.passable = 'size ray trigger'; cur.position.y = 1.5; cur.castShadow = false; g.add(cur);
  for (const sz of [-1, 1]) { const b = sizeBadge(kit, to === 'up' ? 'big' : to === 'down' ? 'tiny' : to, 0.32); b.position.set(0, 3.2, sz * 0.42); if (sz < 0) b.rotation.y = Math.PI; g.add(b); }
  return g;
}
export const rayArch = mech({ id: 'stomp_size_ray_arch', label: 'Size-Ray Arch', size: [4, 3.5, 0.8], Cls: RayArch,
  description: 'SIGNATURE: a mad-science arch with a shimmering ray curtain. Walk through it to become Tiny, Big or Titan (or one size up / down). Two-way: walking back through restores toy size. Optional timer',
  props: { to: SEL('Changes you to', ['tiny', 'big', 'titan', 'up', 'down'], 'tiny'), duration: N('Lasts (s, 0 = until hit / next arch)', 0, 0, 120, 1), twoWay: BO('Back through = toy size', true), width: N('Width (m)', 3, 1.5, 12, 0.5) },
  sizeFor: (p) => [num(p, 'width', 3) + 1, 3.5, 0.8], tags: ['arch', 'ray', 'shrink', 'grow', 'gate'], buildMesh: archMesh,
  colliders: (part) => { const W = num(part, 'width', 3); return [box(0.5, 3.2, 0.7, [-(W / 2 + 0.25), 0, 0]), box(0.5, 3.2, 0.7, [W / 2 + 0.25, 0, 0]), box(W + 1.1, 0.5, 0.8, [0, 3.2, 0])]; } });

// =====================================================================================================================
// 2. Scale Zone: forces a size class while you are inside (interiors force tiny, plazas allow titan)
// =====================================================================================================================
class ScaleZone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.inside = false; }
  step(dt, ctx) {
    const p = this.player; const l = p ? this.playerLocal() : null; const [W, H, D] = zoneDims(this.part);
    const inside = !!(l && !p.mounted && Math.abs(l.x) < W / 2 && Math.abs(l.z) < D / 2 && l.y > -0.3 && l.y < H);
    if (inside && !this.inside) { this.prev = heroSize(p); setHeroSize(ctx, str(this.part, 'size', 'tiny'), 0); if (bool(this.part, 'announce', true)) toast(ctx, SIZE_LABEL[str(this.part, 'size', 'tiny')] + ' zone'); }
    else if (!inside && this.inside && bool(this.part, 'restore', true) && p) setHeroSize(ctx, this.prev && this.prev !== str(this.part, 'size', 'tiny') ? this.prev : 'toy', 0);
    this.inside = inside;
  }
}
const zoneDims = (part) => [num(part, 'w', 8), num(part, 'h', 4), num(part, 'd', 8)];
export const scaleZone = mech({ id: 'stomp_scale_zone', label: 'Scale Zone', size: [8, 4, 8], Cls: ScaleZone,
  description: 'SIGNATURE: a painted zone that holds you at one size while you stand in it (a tiny-only interior, a titan plaza). Leaving it puts you back to the size you came in with',
  props: { size: SIZE_SEL('Size inside', 'tiny'), w: N('Width (m)', 8, 1, 80, 0.5), h: N('Height (m)', 4, 1, 40, 0.5), d: N('Depth (m)', 8, 1, 80, 0.5), restore: BO('Restore size on exit', true), announce: BO('Say it on entry', true) },
  sizeFor: (p) => zoneDims(p), tags: ['zone', 'volume', 'area'],
  buildMesh: (part, kit) => { const [W, H, D] = zoneDims(part); const cls = str(part, 'size', 'tiny'); const g = kit.group(); const col = SIZE_COLOR[cls];
    const m = kit.mat(col, { transparent: true, opacity: 0.22, depthWrite: false }); const fl = kit.mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), m); fl.position.y = 0.03; fl.castShadow = false; fl.renderOrder = 2; g.add(fl);
    const dm = kit.mat(col); const n = Math.max(2, Math.round((W + D) / 1.2));
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; const per = 2 * (W + D); let d = u * per, x, z, ry = 0; if (d < W) { x = -W / 2 + d; z = -D / 2; } else if ((d -= W) < D) { x = W / 2; z = -D / 2 + d; ry = Math.PI / 2; } else if ((d -= D) < W) { x = W / 2 - d; z = D / 2; } else { d -= W; x = -W / 2; z = D / 2 - d; ry = Math.PI / 2; } const dash = kit.box(0.5, 0.04, 0.14, dm); dash.position.set(x, 0.05, z); dash.rotation.y = ry; dash.castShadow = false; g.add(dash); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const post = kit.cyl(0.07, 0.07, 1.3, C.steel, 8); post.position.set(sx * W / 2, 0.65, sz * D / 2); g.add(post); const b = sizeBadge(kit, cls, 0.24); b.position.set(sx * W / 2, 1.4, sz * D / 2); b.rotation.y = Math.atan2(sx, sz); g.add(b); }
    return g; },
  colliders: () => [] });

// =====================================================================================================================
// 3. Weight Plate: needs a heavy enough hero; a titan can break it (latches)
// =====================================================================================================================
class WeightPlate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.pad = this.object3D.getObjectByName('pad'); this.on = false; this.broken = false; this.lamp = this.object3D.getObjectByName('lamp'); }
  step(dt, ctx) {
    if (this.broken) return;
    const p = this.player; const l = p ? this.playerLocal() : null; const W = num(this.part, 'size', 2);
    const onTop = !!(l && Math.abs(l.x) < W / 2 + (p.radius || 0.4) * 0.5 && Math.abs(l.z) < W / 2 + (p.radius || 0.4) * 0.5 && l.y > -0.2 && l.y < 0.8 && p.grounded);
    const cls = p ? heroSize(p) : 'toy'; const heavy = onTop && sizeRank(cls) >= sizeRank(str(this.part, 'min', 'toy'));
    if (onTop && !heavy && !this._told) { this._told = true; toast(ctx, 'Too light! This plate needs a ' + SIZE_LABEL[str(this.part, 'min', 'toy')] + ' hero'); this.sfx('empty', { volume: 0.4 }); }
    if (!onTop) this._told = false;
    if (heavy && cls === 'titan' && bool(this.part, 'titanBreaks', true)) { this.smash(ctx); return; }
    if (heavy !== this.on) { this.on = heavy; this.sfx(heavy ? 'click' : 'click', { pitch: heavy ? 0.8 : 1.2 }); if (!bool(this.part, 'latch', false) || heavy) setSig(ctx, str(this.part, 'channel', 'A'), heavy); }
    if (this.pad) this.pad.position.y += ((this.on ? 0.06 : 0.22) - this.pad.position.y) * Math.min(1, dt * 12);
    if (this.lamp) this.lamp.material.emissiveIntensity = this.on ? 1.4 : 0.15;
  }
  smash(ctx) {
    this.broken = true; this.on = true; setSig(ctx, str(this.part, 'channel', 'A'), true);
    if (this.pad) { this.pad.position.y = 0.02; this.pad.rotation.z = 0.12; } if (this.lamp) this.lamp.material.emissiveIntensity = 1.4;
    this.burst('debris', this.world(0, 0.3, 0), { count: 14, color: C.concrete }); this.sfx('crumble', { pitch: 0.7 }); try { ctx.camera?.shake?.(0.2, 200); } catch (e) {}
    gainRampage(ctx, 10, this.pos.clone());
  }
}
export const weightPlate = mech({ id: 'stomp_weight_plate', label: 'Weight Plate', size: [2, 0.4, 2], Cls: WeightPlate,
  description: 'SIGNATURE: a city scale-plate that only a heavy enough hero presses (Tiny can\'t, Big can). It powers its channel while held; a Titan stamps it flat and locks it ON for good',
  props: { min: SIZE_SEL('Needs at least', 'big'), titanBreaks: BO('Titan breaks it (stays on)', true), latch: BO('Stays on once pressed', false), channel: CH('Channel', 'A'), size: N('Size (m)', 2, 1, 8, 0.5) },
  sizeFor: (p) => [num(p, 'size', 2), 0.4, num(p, 'size', 2)], tags: ['plate', 'button', 'switch', 'weight', 'pressure'],
  buildMesh: (part, kit) => { const W = num(part, 'size', 2); const g = kit.group(); const base = kit.roundedBox(W + 0.3, 0.2, W + 0.3, 0.06, C.steelDark); g.add(base);
    const pad = kit.group(); pad.name = 'pad'; pad.position.y = 0.22; const top = kit.roundedBox(W, 0.14, W, 0.05, C.concrete); pad.add(top); const st = hazardStripes(kit, W, 0.02, 0.22); st.position.set(0, 0.14, W / 2 - 0.15); pad.add(st);
    const dial = kit.cyl(W * 0.22, W * 0.22, 0.03, C.white, 20); dial.position.y = 0.15; pad.add(dial); const needle = kit.box(0.04, 0.03, W * 0.18, C.red); needle.position.set(0, 0.17, W * 0.08); needle.rotation.y = 0.6; pad.add(needle); g.add(pad);
    const min = str(part, 'min', 'big'); const b = sizeBadge(kit, min, 0.18); b.rotation.x = -Math.PI / 2; b.position.set(W * 0.3, 0.38, -W * 0.3); g.add(b);
    const lamp = ball(kit, 0.1, glowM(kit, C.hazard, 0.15)); lamp.name = 'lamp'; lamp.position.set(-(W / 2 + 0.05), 0.25, -(W / 2 + 0.05)); g.add(lamp); return g; },
  colliders: (part) => { const W = num(part, 'size', 2); return [box(W + 0.3, 0.26, W + 0.3)]; }, emits: ['activated'] });

// =====================================================================================================================
// 4. Dollhouse Building: a tiny-hero door into a real interior; a titan lifts the roof like a lid
// =====================================================================================================================
const DH = (part) => [num(part, 'w', 6), num(part, 'h', 5), num(part, 'd', 6)];
class Dollhouse extends Mech {
  constructor(part, ctx) { super(part, ctx); this.lid = this.object3D.getObjectByName('lid'); this.doorO = this.object3D.getObjectByName('door'); this.lift = 0; this.doorOpen = null; }
  step(dt, ctx) {
    const p = this.player; const cls = p ? heroSize(p) : 'toy'; const [W, H] = DH(this.part);
    const openDoor = cls === 'tiny' || !bool(this.part, 'tinyDoor', true);
    if (openDoor !== this.doorOpen) { this.doorOpen = openDoor; this.setColEnabled(4, !openDoor); if (this.doorO) this.doorO.rotation.y = openDoor ? -1.3 : 0; }
    const near = p && p.pos.distanceTo(this.pos) < Math.max(W, H) + 3;
    const wantLift = (cls === 'titan' && near) || sig(ctx, str(this.part, 'lidChannel', ''));
    this.lift += ((wantLift ? 1 : 0) - this.lift) * Math.min(1, dt * 2.5);
    if (this.lid) { this.lid.position.y = H + this.lift * 3; this.lid.rotation.z = this.lift * 0.35; }
    const liftOn = this.lift > 0.5; if (liftOn !== this._lo) { this._lo = liftOn; this.setColEnabled(5, !liftOn); if (liftOn) this.sfx('whoosh', { pitch: 0.6 }); }
  }
}
function dollMesh(part, kit) {
  const [W, H, D] = DH(part); const g = kit.group(); const wall = [C.peach, C.mint, C.sky, C.pink][Math.abs(Math.round(W * 3 + D)) % 4]; const t = 0.3;
  const floor = kit.box(W, 0.2, D, C.cream); g.add(floor);
  const rug = kit.cyl(Math.min(W, D) * 0.25, Math.min(W, D) * 0.25, 0.03, C.pink, 24); rug.position.y = 0.22; rug.castShadow = false; g.add(rug);
  const back = kit.box(W, H, t, wall); back.position.set(0, 0, -D / 2 + t / 2); g.add(back);
  for (const sx of [-1, 1]) { const s = kit.box(t, H, D, wall); s.position.set(sx * (W / 2 - t / 2), 0, 0); g.add(s); const wn = windows(kit, D * 0.8, H * 0.8, 0, 2, 2, C.glass, H * 0.3, 0.2); wn.rotation.y = sx * Math.PI / 2; wn.position.set(sx * (W / 2 + 0.01), 0, 0); g.add(wn); }
  // front wall with a tiny door gap (0.7 x 1 m) in the middle
  const gw = 0.9, gh = 1.1; const fw = (W - gw) / 2;
  for (const sx of [-1, 1]) { const f = kit.box(fw, H, t, wall); f.position.set(sx * (gw / 2 + fw / 2), 0, D / 2 - t / 2); g.add(f); }
  const lint = kit.box(gw, H - gh, t, wall); lint.position.set(0, gh, D / 2 - t / 2); g.add(lint);
  const dr = kit.group(); dr.name = 'door'; dr.position.set(-gw / 2, 0, D / 2 - 0.02); const dd = door(kit, gw, gh, C.red); dd.position.x = gw / 2; dr.add(dd); g.add(dr);
  const mat = kit.box(1.2, 0.03, 0.7, C.hazard); mat.position.set(0, 0.02, D / 2 + 0.45); mat.castShadow = false; g.add(mat);
  const fw2 = windows(kit, W, H * 0.9, D / 2 + 0.01, 2, 3, C.glass, H * 0.45, 0.2); g.add(fw2);
  // interior: a shelf platform and a toy-block step (tiny-scale furniture-platforms)
  const shelf = kit.box(W * 0.5, 0.15, 0.8, C.trunk); shelf.position.set(-W * 0.15, H * 0.45, -D / 2 + 0.7); g.add(shelf);
  const blk = kit.roundedBox(0.8, 0.8, 0.8, 0.08, C.lemon); blk.position.set(W * 0.25, 0.2, -D * 0.15); g.add(blk);
  const lid = kit.group(); lid.name = 'lid'; lid.position.y = H; const roof = pitchedRoof(kit, W + 0.4, D + 0.4, Math.min(2.4, W * 0.35), C.red); lid.add(roof); const slab = kit.box(W + 0.4, 0.2, D + 0.4, C.red); lid.add(slab); g.add(lid);
  const chim = kit.box(0.5, 1.2, 0.5, C.concrete); chim.position.set(W * 0.25, 0.4, -D * 0.2); lid.add(chim);
  return g;
}
export const dollhouse = mech({ id: 'stomp_dollhouse', label: 'Dollhouse Building', size: [6, 7, 6], Cls: Dollhouse, scaleMode: 'none',
  description: 'SIGNATURE: a toy-city house with a REAL interior. Its front door is mouse-sized: only a Tiny hero gets in (furniture inside becomes platforms). As a Titan the roof lifts off like a lid so you can reach inside (or lift it on a channel)',
  props: { w: N('Width (m)', 6, 3, 20, 0.5), h: N('Wall height (m)', 5, 2, 16, 0.5), d: N('Depth (m)', 6, 3, 20, 0.5), tinyDoor: BO('Door only for Tiny heroes', true), lidChannel: CH('Lift the roof on channel') },
  sizeFor: (p) => { const [W, H, D] = DH(p); return [W + 0.4, H + 2.4, D + 0.4]; }, tags: ['house', 'interior', 'building', 'door', 'tiny', 'enterable'],
  buildMesh: dollMesh,
  colliders: (part) => { const [W, H, D] = DH(part); const t = 0.3, gw = 0.9, gh = 1.1, fw = (W - gw) / 2;
    return [box(W, 0.2, D), box(W, H, t, [0, 0, -D / 2 + t / 2]), box(t, H, D, [-(W / 2 - t / 2), 0, 0]), box(t, H, D, [W / 2 - t / 2, 0, 0]),
      box(gw, gh, t, [0, 0, D / 2 - t / 2]), surface(W + 0.4, Math.min(2.4,W*.35), D + 0.4, u => Math.max(.2/Math.min(2.4,W*.35),1-Math.abs(u)),[0,H,0]),
      box(fw, H, t, [-(gw / 2 + fw / 2), 0, D / 2 - t / 2]), box(fw, H, t, [gw / 2 + fw / 2, 0, D / 2 - t / 2]), box(gw, H - gh, t, [0, gh, D / 2 - t / 2]),
      box(W * 0.5, 0.15, 0.8, [-W * 0.15, H * 0.45, -D / 2 + 0.7]), box(0.8, 0.8, 0.8, [W * 0.25, 0.2, -D * 0.15])]; } });

// =====================================================================================================================
// 5. Storm Vent: a pneumatic drain only a Tiny hero fits; it whisks you to its far end and pops you out
// =====================================================================================================================
class StormVent extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ride = null; this.fan = this.object3D.getObjectByName('fan'); }
  step(dt, ctx) {
    if (this.fan) this.fan.rotation.z += dt * 9;
    const p = this.player; const L = num(this.part, 'length', 10), rise = num(this.part, 'rise', 0);
    if (this.ride) {
      const r = this.ride; r.t += dt; const k = Math.min(1, r.t / r.dur);
      const pos = this.world(0, 0.35 + rise * k, -0.6 + (L + 1.2) * k); p?.hold?.('stomp_vent', { hide: true, pos });
      if ((this._puff = (this._puff || 0) - dt) <= 0) { this._puff = 0.12; this.burst('bubble', pos, { count: 1 }); }
      if (k >= 1) { this.ride = null; p?.release?.('stomp_vent'); const out = this.world(0, 0.6 + rise, L + 1.3); p?.teleport?.(out); if (p?.vel) { p.vel.y = num(this.part, 'pop', 12); } this.sfx('pop', { pitch: 1.5 }); this.burst('poof', out, { count: 12 }); }
      return;
    }
    if (!p || p.mounted || heroSize(p) !== 'tiny') return;
    const l = this.playerLocal(); if (l && Math.abs(l.x) < 0.6 && l.z > -1.1 && l.z < -0.2 && l.y > -0.3 && l.y < 1) { this.ride = { t: 0, dur: Math.max(0.4, (L + 1.2) / num(this.part, 'speed', 14)) }; this.sfx('whoosh', { pitch: 1.6 }); }
  }
  dispose() { if (this.ride) this.player?.release?.('stomp_vent'); }
}
export const stormVent = mech({ id: 'stomp_storm_vent', label: 'Storm Vent', size: [1.6, 1.4, 11], Cls: StormVent,
  description: 'SIGNATURE: a storm-drain grille with a pipe behind it. Only a Tiny hero fits through: the draught whisks you along the pipe (along +Z, optionally up) and pops you out of the grate at the far end',
  props: { length: N('Pipe length (m)', 10, 2, 80, 0.5), rise: N('Rise (m)', 0, -20, 30, 0.5), speed: N('Draught speed (m/s)', 14, 4, 40, 1), pop: N('Pop-out speed', 12, 0, 30, 1) },
  sizeFor: (p) => [1.6, 1.4 + Math.max(0, num(p, 'rise', 0)), num(p, 'length', 10) + 1.4], tags: ['vent', 'drain', 'pipe', 'tube', 'tiny', 'shortcut', 'travel'],
  buildMesh: (part, kit) => { const L = num(part, 'length', 10), rise = num(part, 'rise', 0); const g = kit.group();
    const mouth = kit.roundedBox(1.6, 1.3, 0.5, 0.12, C.concrete); mouth.position.z = -0.75; g.add(mouth);
    for (let i = 0; i < 5; i++) { const bar = kit.box(0.08, 0.9, 0.08, C.steelDark); bar.position.set(-0.4 + i * 0.2, 0.15, -0.48); g.add(bar); }
    const fan = kit.group(); fan.name = 'fan'; fan.position.set(0, 0.6, -0.62); for (let i = 0; i < 3; i++) { const b = kit.box(0.08, 0.38, 0.02, C.hazard); b.position.y = 0.17; const a = kit.group(); a.rotation.z = (i * Math.PI * 2) / 3; a.add(b); fan.add(a); } g.add(fan);
    const len = Math.hypot(L, rise); const pipe = cylC(kit, 0.45, 0.45, len, C.steel, 14); pipe.rotation.x = Math.PI / 2 - Math.atan2(rise, L); pipe.position.set(0, 0.55 + rise / 2, L / 2); g.add(pipe);
    for (let i = 1; i < Math.floor(L / 3); i++) { const band = kit.torus(0.47, 0.05, C.hazard); band.geometry.translate(0,-.52,0); band.rotation.x = -Math.atan2(rise,L); band.position.set(0, 0.55 + (rise * i * 3) / L, i * 3); g.add(band); }
    const exit = kit.roundedBox(1.4, 1.2, 0.4, 0.1, C.concrete); exit.position.set(0, rise, L + 0.6); g.add(exit); const grate = kit.box(1, 0.05, 0.8, C.steelDark); grate.position.set(0, rise + 1.2, L + 0.6); g.add(grate);
    const b = sizeBadge(kit, 'tiny', 0.2); b.position.set(0.55, 1.05, -0.49); g.add(b); return g; },
  colliders: (part) => { const L = num(part, 'length', 10), rise = num(part, 'rise', 0); return [box(0.4, 1.3, 0.5, [-0.6, 0, -0.75]), box(0.4, 1.3, 0.5, [0.6, 0, -0.75]), box(1.6, 0.3, 0.5, [0, 1.0, -0.75]), box(1.4, 1.2, 0.4, [0, rise, L + 0.6]),
      surface(.9, .9+Math.abs(rise), L,
        (u,v)=>(Math.max(0,-rise)+rise*(v+1)/2+.45+.45*Math.sqrt(Math.max(0,1-u*u)))/(.9+Math.abs(rise)),
        [0,.1+Math.min(0,rise),L/2],{},
        (u,v)=>(Math.max(0,-rise)+rise*(v+1)/2+.45-.45*Math.sqrt(Math.max(0,1-u*u)))/(.9+Math.abs(rise)))]; } });

// =====================================================================================================================
// 6. Brittle Facade: a toy wall that only a big body breaks (weapons bounce off)
// =====================================================================================================================
class Facade extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isBrittleFacade = true; this.down = false; this.body0 = this.object3D.getObjectByName('wall'); this.back = 0; }
  // the Kaiju Heart ability (quest kit, explore.js) lets a toy-size hero barge through too
  heart() { try { return !!this.ctx.kits?.quest?.has?.('kaiju_heart'); } catch (e) { return false; } }
  crumble(p) {
    if (this.down) return; const need = str(this.part, 'needs', 'big'); if (sizeRank(heroSize(p)) < sizeRank(need) && !(this.heart() && heroSize(p) === 'toy')) return;
    const l = this.playerLocal(); const [W] = [num(this.part, 'w', 4)]; if (!l || Math.abs(l.x) > W / 2 + 1.5 || Math.abs(l.z) > 0.4 + (p.radius || 1) + 0.4) return;
    this.down = true; this.setColEnabled(0, false); this.setColEnabled(1, false); if (this.body0) this.body0.visible = false; this.back = num(this.part, 'respawn', 0);
    this.burst('debris', this.world(0, 1.5, 0), { count: 26, color: C.peach }); this.sfx('crumble', { pitch: 0.8 }); try { this.ctx.camera?.shake?.(0.15, 160); } catch (e) {}
    setSig(this.ctx, str(this.part, 'channel', ''), true); gainRampage(this.ctx, 15, this.pos.clone());
  }
  step(dt) {
    const p = this.player; if (!this.down && p && !p.mounted) { const l = this.playerLocal(); if (l && Math.abs(l.x) < num(this.part, 'w', 4) / 2 + 1 && Math.abs(l.z) < 1 + (p.radius || 0.4) && heroSize(p) !== 'tiny' && (heroSize(p) !== 'toy' || this.heart())) this.crumble(p); }
    if (p?.mounted?.isMonsterSuit && !this.down) { const l = this.playerLocal(); if (l && Math.abs(l.x) < num(this.part, 'w', 4) / 2 + 1 && Math.abs(l.z) < 2.2) { this.down = true; this.setColEnabled(0, false); this.setColEnabled(1, false); if (this.body0) this.body0.visible = false; this.burst('debris', this.world(0, 1.5, 0), { count: 26, color: C.peach }); this.sfx('crumble'); } }
    if (this.down && this.back > 0) { this.back -= dt; if (this.back <= 0) { this.down = false; this.setColEnabled(0, true); this.setColEnabled(1, true); if (this.body0) this.body0.visible = true; this.burst('poof', this.world(0, 1.5, 0), { count: 12 }); } }
  }
  onHit() { if (!this.down) { this.sfx('clang', { pitch: 1.4, volume: 0.4 }); this.burst('sparkle', this.world(0, 1.5, 0.3), { count: 4, color: 0xffffff }); } return false; }
}
export const brittleFacade = mech({ id: 'stomp_brittle_facade', label: 'Brittle Facade', size: [4, 3, 0.5], Cls: Facade,
  description: 'SIGNATURE: a plaster toy-shop front that shrugs off weapons and stomps but crumbles the moment a Big (or Titan) hero, or a monster suit, barges into it. Opens shortcuts for your bigger self',
  props: { w: N('Width (m)', 4, 1, 16, 0.5), h: N('Height (m)', 3, 1, 12, 0.5), needs: SEL('Breaks for', ['big', 'titan'], 'big'), respawn: N('Rebuilds after (s, 0 = never)', 0, 0, 60, 1), channel: CH('Channel on when broken') },
  sizeFor: (p) => [num(p, 'w', 4), num(p, 'h', 3), 0.5], tags: ['wall', 'breakable', 'facade', 'big', 'shortcut'], emits: ['activated'],
  buildMesh: (part, kit) => { const W = num(part, 'w', 4), H = num(part, 'h', 3); const g = kit.group(); const w = kit.group(); w.name = 'wall'; g.add(w);
    const slab = kit.roundedBox(W, H, 0.4, 0.06, C.peach); w.add(slab); const aw = awning(kit, W * 0.9, 0.5, C.mint, C.cream); aw.position.set(0, H * 0.62, 0.25); w.add(aw);
    const sh = kit.box(W * 0.7, H * 0.45, 0.05, C.glass); sh.position.set(0, H * 0.1, 0.21); w.add(sh);
    for (let i = 0; i < 4; i++) { const c = kit.box(Math.min(W, H) * 0.25, 0.04, 0.02, C.ink); c.position.set((i - 1.5) * W * 0.2, H * (0.75 + (i % 2) * 0.1), 0.215); c.rotation.z = (i % 2 ? 0.7 : -0.6); w.add(c); }
    const b = sizeBadge(kit, str(part, 'needs', 'big'), 0.22); b.position.set(W * 0.38, H * 0.85, 0.24); w.add(b); return g; },
  colliders: (part) => [box(num(part, 'w', 4), num(part, 'h', 3), 0.4), box(num(part, 'w', 4)*.9,.13,.5,[0,num(part, 'h', 3)*.62-.04,.5])] });

export const SCALE_MECHS = [rayArch, scaleZone, weightPlate, dollhouse, stormVent, brittleFacade];
