// crumb signature mechanic "Heat & Chill": a tiny per-play temperature field. Heat sources (hobs, oven lamps, chili imps,
// Heat Wave spell...) and chill sources (freezer vents, ice cubes, Fridge Yeti, Frost spells...) register themselves in a
// live set; heat-reactive parts (butter slabs melt into slides, jelly moulds set into trampolines, ice cubes shrink,
// kettles whistle, thermometers emit channels) sample heatAt(ctx, pos). Positive = hot, negative = cold, ~1 = a lit hob.
// Sources: any object with heatPos() (Vector3) or pos, heatR (m), heatPower() (signed) and alive !== false.
import { liveSet } from '../../parts/mech_util.js';

const KEY = 'crumb_heat';
export const heatSet = (ctx) => liveSet(ctx, KEY);
export function addHeat(ctx, src) { heatSet(ctx).add(src); return src; }
export function removeHeat(ctx, src) { heatSet(ctx).delete(src); }
export function heatAt(ctx, pos) {
  let h = 0; const s = heatSet(ctx);
  for (const src of s) {
    if (src.alive === false || src._removed) { s.delete(src); continue; }
    const pw = typeof src.heatPower === 'function' ? src.heatPower() : 0; if (!pw) continue;
    const p = typeof src.heatPos === 'function' ? src.heatPos() : src.pos; if (!p) continue;
    const r = src.heatR || 4; const dx = pos.x - p.x, dy = (pos.y - p.y) * 0.7, dz = pos.z - p.z; const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r) continue; h += pw * (1 - Math.sqrt(d2) / r);
  }
  return h;
}
// temporary heat/chill puff (spells, projectiles): lives `dur` seconds at pos
export function heatPuff(ctx, pos, power, r = 4, dur = 3) {
  const t0 = ctx.time ?? 0; const src = { pos: pos.clone(), heatR: r, alive: true, heatPower() { const k = ((ctx.time ?? 0) - t0) / dur; if (k >= 1 || k < 0) { this.alive = false; return 0; } return power * (1 - k * 0.5); } };
  return addHeat(ctx, src);
}
export const HEAT_COL = (h) => (h > 0.3 ? 0xff7a3a : h < -0.3 ? 0x8fe3ff : 0xf7f4ee);
