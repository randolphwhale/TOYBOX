// What shape a piece of land is, for whoever draws it (gfx/landBuilder.js) or stands beside it. A shape is told in its own metres, from
// the middle of its foot, and says only:
//   outline  its corners seen from above, one after the other: [[x, z], ...]
//   height   (x, z) -> how high its top is there
//   brim     how high its top is all along the outline, for a round one: its sides are straight, and would cut across a steep fall
//   bends    0 for a flat or evenly sloping top, else how many rings of points its curve takes
//   hole     the corners of a hole in it, [[x, z], ...], for a ring of land. around: (x, z) -> 0..1, how far round the ring that is.
//            across: (turn 0..1, share 0 at the hole .. 1 at the outline) -> [x, z]
//   lift     (x, z) -> metres: the whole piece, its underside as well, lies that much higher there (Path Land that climbs)
//   along    (nx, nz, x, z) -> [u, v]: that direction seen from the line that Path Land follows: on along it, and across it
//   inner    (x, z) -> [x, z]: the place nearest to it that lies RIM inside its outline, for round ground. Right on the rim there is no telling how steep
//            it is, as nothing goes on beyond it: corners there would look another way than the ones between them, and the light would pleat all along its foot
//   spread   0..1 -> 0..1: how those rings lie from the middle to the outline, for a top that falls steeply at its rim
import { domeOut, fallOf, ringBand, ringShare, ringUp, riseOf } from '../play/groundShapes.js';
import { placePipe } from './pipeLand.js';
import { hollowOf } from './hollow.js';
import { cleanPoly, roundCorners } from './poly.js';
import { warpOf } from '../gfx/bandLand.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;
const RIM = 0.05, rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const oval = (w, d) => { const n = clamp(Math.ceil(Math.PI * Math.sqrt(Math.max(w, d) / 0.12)), 24, 120); return Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * w / 2, Math.sin(i / n * TAU) * d / 2]); };

export const blockLand = ([w, h, d]) => ({ outline: rect(w, d), height: () => h, bends: 0, even: true });
// Rises toward the back (-z). rise: 0..1 along it -> 0..1 up. Leave it out for an even slope
export const slopeLand = ([w, h, d], rise = null) => ({ outline: rect(w, d), height: (x, z) => { const t = clamp(0.5 - z / d, 0, 1); return h * (rise ? rise(t) : t); }, inner: (x, z) => [x, clamp(z, RIM - d / 2, d / 2 - RIM)], bends: rise ? 14 : 0, steep: h / d > 0.6 });
// Round ground. fall: 0 in the middle .. 1 at the rim -> 1..0 of its height
export const hillLand = ([w, h, d], fall = (t) => 0.5 + 0.5 * Math.cos(Math.PI * t), spread = null) => ({ spread, brim: h * fall(1), outline: oval(w, d), height: (x, z) => h * fall(Math.min(1, Math.hypot(x / w * 2, z / d * 2))), inner: (x, z) => { const k = Math.max(0.8, 1 - RIM * 2 / Math.min(w, d)) / Math.hypot(x / w * 2, z / d * 2); return k < 1 ? [x * k, z * k] : [x, z]; }, bends: clamp(Math.ceil(Math.hypot(w, h) / 1.2), 8, 28) });

// A ring of land round a hole. band: how wide the land is, in metres. round: 0 a flat top with straight sides .. 1 round like a donut
export function ringLand([w, h, d], band, round = 0) {
  const b = ringBand(w, d, band), A = w / 2 - b, B = d / 2 - b, outline = oval(w, d), across = (t, share) => [Math.cos(t * TAU) * (A + b * share), Math.sin(t * TAU) * (B + b * share)];
  const around = (x, z) => { const k = ringShare(w, d, b, x, z), a = Math.atan2(z / (B + b * k), x / (A + b * k)) / TAU; return a < 0 ? a + 1 : a; };
  return { outline, hole: outline.map((_, i) => across(i / outline.length, 0)), around, across, height: (x, z) => h * ringUp(round, clamp(ringShare(w, d, b, x, z), 0, 1)), brim: h * (1 - round), inner: (x, z) => { const e = Math.min(0.2, RIM / b), k = ringShare(w, d, b, x, z); return k < e || k > 1 - e ? across(around(x, z), clamp(k, e, 1 - e)) : [x, z]; }, bends: round ? clamp(Math.ceil(b / 0.6), 12, 28) : 2, spread: round ? (s) => 0.5 - 0.5 * Math.cos(Math.PI * s) : (s) => s };
}

// Any outline, drawn by hand. poly: its corners in metres, round: how round they are, in metres
export function drawnLand([, h], poly, round = 0) {
  const c = cleanPoly(poly), outline = round > 0.05 ? roundCorners(c, round) : c; return { outline, height: () => h, bends: 0, even: true };
}
// A line that runs beside a bend tighter than it is far away crosses itself there, in a small loop: that goes, and it turns in one corner
function unlooped(line) {
  const out = [...line]; for (let i = 0; i + 3 < out.length; i++) for (let j = Math.min(out.length - 2, i + 60); j > i + 1; j--) { const [a, b, c, d] = [out[i], out[i + 1], out[j], out[j + 1]], ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - c[0], vz = d[1] - c[1], k = ux * vz - uz * vx; if (Math.abs(k) < 1e-12) continue;
    const s = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / k, t = ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / k; if (s < 0 || s > 1 || t < 0 || t > 1) continue; out.splice(i + 1, j - i, [a[0] + ux * s, a[1] + uz * s, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * s]); break; }
  return out;
}
// Land along a 2D Path: `long` metres of it, on the line that $band tells of (gfx/bandLand.js), rise: how much higher its far end is
export function pathLand([, h], { long, wide, rise = 0, band = null }) {
  const w = warpOf({ scale: [long / 8, 1, 1], props: { rise, ...(band ? { $band: band } : {}) } }), bent = !!band, n = bent || rise ? Math.max(1, Math.ceil(long / 0.4)) : 1, q = {}, at = (x, z) => { w.warp({ x, y: 0, z }, q.v ||= { set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } }); return [q.v.x, q.v.z, q.v.y]; };
  const xs = Array.from({ length: n + 1 }, (_, i) => -long / 2 + long * i / n), line = xs.map((x) => at(x, 0)), side = bent ? xs : [xs[0], xs.at(-1)], outline = [...unlooped(side.map((x) => at(x, -wide / 2))), ...unlooped(side.map((x) => at(x, wide / 2))).reverse()].map(([x, z]) => [x, z]);
  const lift = !rise ? null : (x, z) => { let best = Infinity, y = 0; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez), 0, 1), d = (x - a[0] - ex * t) ** 2 + (z - a[1] - ez * t) ** 2; if (d < best) { best = d; y = a[2] + (b[2] - a[2]) * t; } } return y; };
  // which way (nx, nz) at a place looks, seen from along the line there: [on along it, across it]
  const along = (nx, nz, x, z) => { let best = Infinity, r; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez), t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (l * l), 0, 1), d = (x - a[0] - ex * t) ** 2 + (z - a[1] - ez * t) ** 2; if (d < best) { best = d; r = [bent && i > 1 && i < line.length - 1 ? 0 : (nx * ex + nz * ez) / l, Math.abs(nz * ex - nx * ez) / l * ((z - a[1]) * ex - (x - a[0]) * ez < 0 ? -1 : 1)]; } } return r; }; // (only its two ends look along it, not the inside of a tight bend. Which side a wall is on is told by where it stands: in the corner of a tight bend it may look any way)
  return { outline, height: () => h, bends: 0, lift, along };
}
// Where the box round a piece like that lies: { size, at: [x, z] of its middle }, from where the piece itself stands. (Only for a shape whose outline is not told from its size)
const kept = new WeakMap();
export function boxOf(shape, size) {
  if (shape?.kind !== 'path' && shape?.kind !== 'drawn') return null; let box = kept.get(shape); if (box) return box;
  const { outline } = landOf({ size: [1, 1, 1], shape: { ...shape, at: null } }), [x0, x1, z0, z1] = [0, 1].flatMap((k) => [Math.min(...outline.map((p) => p[k])), Math.max(...outline.map((p) => p[k]))]);
  kept.set(shape, box = { size: [x1 - x0, (shape.high ?? size[1]) + Math.abs(+shape.rise || 0), z1 - z0], at: [(x0 + x1) / 2, (z0 + z1) / 2] }); return box;
}
const shifted = (s, at) => (at ? { ...s, outline: s.outline.map(([x, z]) => [x - at[0], z - at[1]]), lift: s.lift && ((x, z) => s.lift(x + at[0], z + at[1])), along: s.along && ((nx, nz, x, z) => s.along(nx, nz, x + at[0], z + at[1])) } : s);

// The shape of a piece as terrain/joins.js tells of it. (at: the middle of its box, for land whose outline does not lie round where it stands. high: how tall it is, without its climb)
export const landOf = ({ size, shape }) => (shape?.kind === 'path' ? shifted(pathLand([0, shape.high ?? size[1]], shape), shape.at) : shape?.kind === 'drawn' ? shifted(drawnLand([0, shape.high ?? size[1]], shape.poly, shape.round), shape.at) : shape?.kind === 'slope' ? slopeLand(size, shape.curve ? riseOf(shape.curve) : null) : shape?.kind === 'ring' ? ringLand(size, shape.band, shape.round) : shape?.kind === 'hill' ? hillLand(size, fallOf(shape.dome), shape.dome ? (s) => domeOut(shape.dome, s) : null) : blockLand(size));

// A shape that has been put somewhere, in the frame it shares with the land round it. turn: radians
export function placeLand(shape, [px, py, pz], turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), here = (x, z) => [(x - px) * c - (z - pz) * s, (x - px) * s + (z - pz) * c], there = (x, z) => ({ x: px + x * c + z * s, z: pz - x * s + z * c });
  let outline = shape.outline.map(([x, z]) => there(x, z)), area = 0; outline.forEach((a, i) => { const b = outline[(i + 1) % outline.length]; area += (a.x * b.z - b.x * a.z) / 2; }); if (area < 0) outline = outline.reverse();
  const hole = shape.hole && shape.hole.map(([x, z]) => there(x, z)); if (hole) { let a = 0; hole.forEach((p, i) => { const q = hole[(i + 1) % hole.length]; a += (p.x * q.z - q.x * p.z) / 2; }); area = Math.abs(area) - Math.abs(a); if (a > 0) hole.reverse(); } // (the other way round: its way out is into the hole)
  // how far a place is outside the outline, seen from above. Negative inside
  const planOf = (outline) => (x, z) => { let best = Infinity, odd = false; for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const a = outline[i], b = outline[j], ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1); best = Math.min(best, (x - a.x - ex * t) ** 2 + (z - a.z - ez * t) ** 2);
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) odd = !odd; } return Math.sqrt(best) * (odd ? -1 : 1); }, whole = planOf(outline), gone = hole && planOf(hole), plan = hole ? (x, z) => Math.max(whole(x, z), -gone(x, z)) : whole;
  const lift = shape.lift && ((x, z) => shape.lift(...here(x, z))), low = lift ? (x, z) => py + lift(x, z) : () => py, top = (x, z) => low(x, z) + shape.height(...here(x, z)), far = Math.max(...outline.map((p) => Math.hypot(p.x - px, p.z - pz)));
  const piece = { shape, x: px, z: pz, turn, base: py, outline, hole, around: hole && ((x, z) => shape.around(...here(x, z))), across: hole && ((t, k) => there(...shape.across(t, k))), area: Math.abs(area), far, bends: shape.bends, steep: shape.steep, plan, lift, low, top, brim: (x, z) => (shape.brim === undefined ? top(x, z) : py + shape.brim),
    normal(x, z) { if (shape.inner) { const p = there(...shape.inner(...here(x, z))); x = p.x; z = p.z; } const h = 0.02, a = (top(x - h, z) - top(x + h, z)) / (2 * h), b = (top(x, z - h) - top(x, z + h)) / (2 * h), l = Math.hypot(a, 1, b); return [a / l, 1 / l, b / l]; },
    inside: (x, y, z) => Math.hypot(x - px, z - pz) <= far + 0.02 && y > py - 0.02 && y > low(x, z) - 0.02 && y < top(x, z) + 0.005 && plan(x, z) < 0.01 };
  if (lift) piece.level = placeLand({ ...shape, lift: null }, [px, py, pz], turn); // the same without its climb
  return piece;
}

// Every piece of a joined shape where it stands, and what Pipes take out of it (hollows, terrain/hollow.js): list as in gfx/landBuilder.js, landGroup
export const isBent = (shape) => shape?.kind === 'pipe' || shape?.kind === 'loop';
export const placeOne = (b) => (isBent(b.shape) ? placePipe(b) : placeLand(landOf(b), b.pos, b.turn));
export function placeAll(list) { const all = list.map(placeOne); for (const p of all) if (p.pipe) p.meet(all.filter((o) => o !== p)); else p.hollows = all.filter((o) => o.pipe && !o.loop).map((o) => hollowOf(o, p)).filter(Boolean); return all; }
