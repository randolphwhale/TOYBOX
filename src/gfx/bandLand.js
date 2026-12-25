// Path Land (vw_path_land): the terrain block, bent along a 2D Path. The part keeps a copy of the path's line and where on it the
// middle of the block stands ($band = { pts, closed, curve, radius, s }), so it needs nothing else to draw or to be solid, and stays
// as it is if the path is taken away. Without $band it is a straight block.
// Frame: +X runs along the path, +Z points at the camera, y = 0 is the underside at the low end.
import { Vector3 } from 'three';
import { keptBand } from '../motion/Band.js';
import { sweptStrip } from '../collision/sweptSection.js';
import { terrainBlockMesh } from './terrainBlock.js';
import { bendModel } from './planetMesh.js';
import { bladeSeed } from './grassBlades.js';

export const LAND = [8, 2, 4];
const scaleOf = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]).map((v) => Math.abs(+v) || 1);

// local metres -> bent local metres
export function warpOf(part) {
  const pr = part?.props || {}, len = LAND[0] * scaleOf(part)[0], rise = +pr.rise || 0, own = pr.$band;
  const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }; // level at both ends, so it runs on from its neighbours without a kink
  const lift = (x) => rise * (ease(x / len + 0.5) - (rise < 0 ? 1 : 0));
  if (!Array.isArray(own?.pts)) return { len, rise, straight: !rise, warp: (p, out = new Vector3()) => out.set(p.x, p.y + lift(p.x), p.z) };
  const band = keptBand({ pts: own.pts, closed: !!own.closed, curve: own.curve, radius: own.radius }), s = +own.s || 0;
  const o = band.pos(s), a = band.heading(s), ax = Math.sin(a), az = Math.cos(a), q = {};
  return {
    len, rise, straight: false, warp(p, out = new Vector3()) {
      const { x, y, z } = p; band.pos(s + x, z, q); const dx = q.x - o.x, dz = q.z - o.z;
      return out.set(dx * ax + dz * az, y + lift(x), -dx * az + dz * ax);
    },
  };
}

// how high its top is, s metres along its path (null past its ends)
export function landTopAt(part, s) {
  const own = part?.props?.$band; if (!Array.isArray(own?.pts)) return null;
  const k = scaleOf(part), len = LAND[0] * k[0], x = keptBand({ pts: own.pts, closed: !!own.closed, curve: own.curve, radius: own.radius }).delta(+own.s || 0, s);
  return Math.abs(x) > len / 2 + 0.4 ? null : part.pos[1] + LAND[1] * k[1] + warpOf(part).warp({ x, y: 0, z: 0 }).y;
}

export function bandLandMesh(part, opts = {}) {
  const s = scaleOf(part), w = warpOf(part), pr = part.props || {};
  const root = terrainBlockMesh(w.len, LAND[1] * s[1], LAND[2] * s[2], { sides: pr.sides || 'v2', scale: s, palette: pr.$look?.palette, grass: pr.grass, tufts: 500, seed: bladeSeed(part.id) % 8, ...opts });
  return w.straight ? root : bendModel(root, { warp: w.warp }, s);
}

// one smooth solid through short rings: what you see is what you stand on
function rings(part) {
  const s = scaleOf(part), { len, warp } = warpOf(part), h = LAND[1] * s[1], d = (LAND[2] * s[2]) / 2, n = Math.max(1, Math.ceil(len / 0.8)), v = new Vector3();
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = -len / 2 + (len * i) / n;
    return [[h, -d], [h, d], [0, d], [0, -d]].map(([y, z]) => { warp(v.set(x, y, z), v); return [v.x / s[0], v.y / s[1], v.z / s[2]]; });
  });
}
export function bandLandColliders(part) {
  if (warpOf(part).straight) return [{ shape: 'box', offset: [0, 0, 0], half: [LAND[0] / 2, LAND[2] / 2], h: LAND[1], flags: { solid: true } }];
  const out = []; sweptStrip(out, rings(part), {}); return out;
}
// the box round it: [size, base], in the part's own units
export function bandLandBox(part) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const r of rings(part)) for (const p of r) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  return { size: hi.map((v, k) => v - lo[k]), base: [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2] };
}
