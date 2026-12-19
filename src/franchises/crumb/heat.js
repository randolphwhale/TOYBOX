// crumb signature mechanic "Heat & Chill": a tiny per-play temperature field. Heat sources (hobs, oven lamps, chili imps,
// Heat Wave spell...) and chill sources (freezer vents, ice cubes, Fridge Yeti, Frost spells...) register themselves in a
// live set; heat-reactive parts (butter slabs melt into slides, jelly moulds set into trampolines, ice cubes shrink,
// kettles whistle, thermometers emit channels) sample heatAt(ctx, pos). Positive = hot, negative = cold, ~1 = a lit hob.
// Sources: any object with heatPos() (Vector3) or pos, heatR (m), heatPower() (signed) and alive !== false.
import { Vector3 } from 'three';
import { liveSet } from '../../parts/mech_util.js';

const KEY = 'crumb_heat', delta = new Vector3();
export const heatSet = (ctx) => liveSet(ctx, KEY);
export function addHeat(ctx, src) { heatSet(ctx).add(src); return src; }
export function removeHeat(ctx, src) { heatSet(ctx).delete(src); }
// Sources live across many updates. Keep the field in scene coordinates
// even when a player, projectile or enemy samples it from a local step.
function worldPoint(ctx, pos) {
  const frame = ctx.worldRef?.gravity?.inFrame;
  return frame ? pos.clone().applyQuaternion(frame.q) : pos;
}
export function heatAtLocal(ctx, pos) { return heatAt(ctx, worldPoint(ctx, pos)); }
export function heatAt(ctx, pos) {
  let h = 0; const s = heatSet(ctx);
  for (const src of s) {
    if (src.alive === false || src._removed) { s.delete(src); continue; }
    if (src.inactive) continue;
    const pw = typeof src.heatPower === 'function' ? src.heatPower() : 0; if (!pw) continue;
    let p = typeof src.heatPos === 'function' ? src.heatPos() : src.pos; if (!p) continue;
    if (ctx.worldRef?.gravity?.localVectors?.has(p)) p = worldPoint(ctx, p);
    const r = src.heatR || 4;
    // Heat reaches further along a burner's own vertical.
    delta.subVectors(pos, p);
    if (src.gravityFrame?.inv) delta.applyQuaternion(src.gravityFrame.inv);
    delta.y *= 0.7;
    const d2 = delta.lengthSq();
    if (d2 >= r * r) continue; h += pw * (1 - Math.sqrt(d2) / r);
  }
  return h;
}
// temporary heat/chill puff (spells, projectiles): lives `dur` seconds at pos
export function heatPuff(ctx, pos, power, r = 4, dur = 3) {
  const t0 = ctx.time ?? 0; const src = { pos: pos.clone(), heatR: r, alive: true, heatPower() { const k = ((ctx.time ?? 0) - t0) / dur; if (k >= 1 || k < 0) { this.alive = false; return 0; } return power * (1 - k * 0.5); } };
  const frame = ctx.worldRef?.gravity?.inFrame;
  if (frame) {
    src.pos.applyQuaternion(frame.q);
    src.gravityFrame = {inv: frame.inv.clone()};
  }
  return addHeat(ctx, src);
}
export const HEAT_COL = (h) => (h > 0.3 ? 0xff7a3a : h < -0.3 ? 0x8fe3ff : 0xf7f4ee);
