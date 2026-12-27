// What shape a piece of land is, for whoever draws it (gfx/landBuilder.js) or stands beside it. A shape is told in its own metres, from
// the middle of its foot, and says only:
//   outline  its corners seen from above, one after the other: [[x, z], ...]
//   height   (x, z) -> how high its top is there
//   brim     how high its top is all along the outline, for a round one: its sides are straight, and would cut across a steep fall
//   bends    0 for a flat or evenly sloping top, else how many rings of points its curve takes
//   hole     the corners of a hole in it, [[x, z], ...], for a ring of land. around: (x, z) -> 0..1, how far round the ring that is.
//            across: (turn 0..1, share 0 at the hole .. 1 at the outline) -> [x, z]
//   spread   0..1 -> 0..1: how those rings lie from the middle to the outline, for a top that falls steeply at its rim
import { domeOut, fallOf, riseOf } from '../play/groundShapes.js';
import { placePipe } from './pipeLand.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;
const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const oval = (w, d) => { const n = clamp(Math.ceil(Math.PI * Math.sqrt(Math.max(w, d) / 0.12)), 24, 120); return Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * w / 2, Math.sin(i / n * TAU) * d / 2]); };

export const blockLand = ([w, h, d]) => ({ outline: rect(w, d), height: () => h, bends: 0 });
// Rises toward the back (-z). rise: 0..1 along it -> 0..1 up. Leave it out for an even slope
export const slopeLand = ([w, h, d], rise = null) => ({ outline: rect(w, d), height: (x, z) => { const t = clamp(0.5 - z / d, 0, 1); return h * (rise ? rise(t) : t); }, bends: rise ? 14 : 0, steep: h / d > 0.6 });
// Round ground. fall: 0 in the middle .. 1 at the rim -> 1..0 of its height
export const hillLand = ([w, h, d], fall = (t) => 0.5 + 0.5 * Math.cos(Math.PI * t), spread = null) => ({ spread, brim: h * fall(1), outline: oval(w, d), height: (x, z) => h * fall(Math.min(1, Math.hypot(x / w * 2, z / d * 2))), bends: clamp(Math.ceil(Math.hypot(w, h) / 1.2), 8, 28) });

// A ring of land round a hole. band: how wide the land is, in metres. round: 0 a flat top with straight sides .. 1 round like a donut
export const bandOf = ([w, , d], band) => clamp(band, 0.5, Math.max(0.5, Math.min(w, d) / 2 - 0.4));
export function ringLand([w, h, d], band, round = 0) {
  const b = bandOf([w, h, d], band), iw = w - 2 * b, id = d - 2 * b, at = (x, z) => { const l = Math.hypot(x, z) || 1e-9, c = x / l, s = z / l, out = 1 / Math.hypot(c / w * 2, s / d * 2), hole = 1 / Math.hypot(c / iw * 2, s / id * 2); return clamp((l - hole) / (out - hole) * 2 - 1, -1, 1); };
  const outline = oval(w, d), around = (x, z) => { const a = Math.atan2(z / d, x / w) / TAU; return a < 0 ? a + 1 : a; };
  const across = (t, share) => { const a = t * TAU, x = Math.cos(a) * w / 2, z = Math.sin(a) * d / 2, l = Math.hypot(x, z), hole = 1 / Math.hypot(x / l / iw * 2, z / l / id * 2), k = (hole + (l - hole) * share) / l; return [x * k, z * k]; };
  return { outline, hole: outline.map((_, i) => across(i / outline.length, 0)), around, across, height: (x, z) => h * (1 - round + round * Math.sqrt(1 - at(x, z) ** 2)), brim: h * (1 - round), bends: round ? clamp(Math.ceil(b / 0.6), 12, 28) : 2, spread: round ? (s) => 0.5 - 0.5 * Math.cos(Math.PI * s) : (s) => s };
}

// The shape of a piece as terrain/joins.js tells of it
export const landOf = ({ size, shape }) => (shape?.kind === 'slope' ? slopeLand(size, shape.curve ? riseOf(shape.curve) : null) : shape?.kind === 'ring' ? ringLand(size, shape.band, shape.round) : shape?.kind === 'hill' ? hillLand(size, fallOf(shape.dome), shape.dome ? (s) => domeOut(shape.dome, s) : null) : blockLand(size));

// A shape that has been put somewhere, in the frame it shares with the land round it. turn: radians
export function placeLand(shape, [px, py, pz], turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), here = (x, z) => [(x - px) * c - (z - pz) * s, (x - px) * s + (z - pz) * c], there = (x, z) => ({ x: px + x * c + z * s, z: pz - x * s + z * c });
  let outline = shape.outline.map(([x, z]) => there(x, z)), area = 0; outline.forEach((a, i) => { const b = outline[(i + 1) % outline.length]; area += (a.x * b.z - b.x * a.z) / 2; }); if (area < 0) outline = outline.reverse();
  const hole = shape.hole && shape.hole.map(([x, z]) => there(x, z)); if (hole) { let a = 0; hole.forEach((p, i) => { const q = hole[(i + 1) % hole.length]; a += (p.x * q.z - q.x * p.z) / 2; }); area = Math.abs(area) - Math.abs(a); if (a > 0) hole.reverse(); } // (the other way round: its way out is into the hole)
  // how far a place is outside the outline, seen from above. Negative inside
  const planOf = (outline) => (x, z) => { let best = Infinity, odd = false; for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const a = outline[i], b = outline[j], ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1); best = Math.min(best, (x - a.x - ex * t) ** 2 + (z - a.z - ez * t) ** 2);
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) odd = !odd; } return Math.sqrt(best) * (odd ? -1 : 1); }, whole = planOf(outline), gone = hole && planOf(hole), plan = hole ? (x, z) => Math.max(whole(x, z), -gone(x, z)) : whole;
  const top = (x, z) => py + shape.height(...here(x, z)), far = Math.max(...outline.map((p) => Math.hypot(p.x - px, p.z - pz)));
  return { shape, x: px, z: pz, base: py, outline, hole, around: hole && ((x, z) => shape.around(...here(x, z))), across: hole && ((t, k) => there(...shape.across(t, k))), area: Math.abs(area), far, bends: shape.bends, steep: shape.steep, plan, top, brim: (x, z) => (shape.brim === undefined ? top(x, z) : py + shape.brim),
    normal(x, z) { const h = 0.02, a = (top(x - h, z) - top(x + h, z)) / (2 * h), b = (top(x, z - h) - top(x, z + h)) / (2 * h), l = Math.hypot(a, 1, b); return [a / l, 1 / l, b / l]; },
    inside: (x, y, z) => Math.hypot(x - px, z - pz) <= far + 0.02 && y > py - 0.02 && y < top(x, z) + 0.005 && plan(x, z) < 0.01 };
}

// Every piece of a joined shape where it stands: list as in gfx/landBuilder.js, landGroup
export const placeOne = (b) => (b.shape?.kind === 'pipe' ? placePipe(b) : placeLand(landOf(b), b.pos, b.turn));
export function placeAll(list) { const all = list.map(placeOne); for (const p of all) if (p.pipe) p.meet(all.filter((o) => o !== p)); return all; }
