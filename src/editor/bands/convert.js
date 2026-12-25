// Turns the older ways to make 2D into 2D Paths: a level with the Side-scroller view, and View Zones that switch to it.
//   canConvert(level, registry) -> { level: bool, zones: number }
//   convertTo2dPaths(level) -> { level, paths, attached, kept: [reason] }      a new level; the one given is left alone
//   bendable(part) -> bool, asPathLand(part, path, rec) -> part                straight ground on a path -> ground that bends with it
// The path runs exactly where the lane ran, so the level plays as it did. Each depth layer becomes a path of its own, and its Layer Doors
// lead from one to the other. Everything built near a path is put on it, so it goes along once the path is bent.
import { registry } from '../../registry.js';
import { viewConfig } from '../../packs/heads/view.js';
import { BAND_TYPE, bandName, bandOf } from '../../motion/Band.js';
import { LAND_TYPE, poseOn } from './keep.js';
import { splitYaw, totalYawDeg } from '../surfaces.js';

const DEG = Math.PI / 180, r3 = (v) => Math.round(v * 1000) / 1000, r2 = (v) => Math.round(v * 100) / 100, norm = (d) => ((d % 360) + 540) % 360 - 180;
const ZONE = [16, 10, 16], REACH = 9, MARGIN = 8; // m beside a lane that still belong to it; m of path past the last piece
const sideZone = (p) => p?.type === 'vw_view_zone' && (p.props?.view ?? 'side') === 'side' && !p.props?.$motion;
const wide = (p) => { const s = registry.getDef?.(p.type)?.size || [1, 1, 1], k = p.scale || [1, 1, 1]; return Math.hypot(s[0] * (k[0] || 1), s[2] * (k[2] || 1)) / 2; };

export function canConvert(level) {
  const cfg = viewConfig(level?.ext?.view), parts = level?.parts || [];
  return { level: cfg.preset === 'side' && !parts.some((p) => p.type === BAND_TYPE), zones: cfg.preset === 'side' ? 0 : parts.filter(sideZone).length };
}

export function convertTo2dPaths(source) {
  const level = structuredClone(source), parts = level.parts, cfg = viewConfig(level.ext?.view), can = canConvert(level), kept = [], made = [];
  const ids = new Set(parts.map((p) => p.id)), names = new Set(parts.filter((p) => p.type === BAND_TYPE).map(bandName));
  const idFor = () => { let n = 1; while (ids.has('path' + n)) n++; ids.add('path' + n); return 'path' + n; };
  const nameFor = (want) => { let s = want, n = 2; while (names.has(s)) s = `${want} ${n++}`; names.add(s); return s; };
  const S = cfg.side, look = (dist) => ({ dist: dist || S.dist, height: S.height, ahead: S.lookAhead, flip: S.flip });
  // a straight path from metre s0 to s1 along the direction a, through (x, z)
  const lay = (name, x, y, z, a, s0, s1, props) => {
    const at = (s) => [x + Math.sin(a) * s, z + Math.cos(a) * s], o = at(s0), n = Math.max(1, Math.round((s1 - s0) / 25)), pts = Array.from({ length: n + 1 }, (_, i) => { const q = at(s0 + ((s1 - s0) * i) / n); return [r3(q[0] - o[0]), 0, r3(q[1] - o[1])]; });
    const p = { id: idFor(), type: BAND_TYPE, pos: [r3(o[0]), r3(y), r3(o[1])], rot: 0, yaw: 0, scale: [1, 1, 1], props: { name: nameFor(name), ends: 'wall', ...props, $path: { pts } } }; made.push(p); return p;
  };
  if (can.level) {
    const start = parts.find((p) => p.type === 'start'), P = start?.pos || [0, 0, 0], a = S.axis * DEG, dx = Math.sin(a), dz = Math.cos(a), cx = -dz, cz = dx, depth = S.depth ?? 0;
    const x = P[0] + cx * depth, z = P[2] + cz * depth, along = (p) => (p.pos[0] - x) * dx + (p.pos[2] - z) * dz, side = (p) => (p.pos[0] - x) * cx + (p.pos[2] - z) * cz;
    let lo = 0, hi = 0; for (const p of parts) if (Array.isArray(p.pos) && p.type !== 'vw_backdrop' && Math.abs(side(p)) < REACH + S.layers * S.spacing) { const w = wide(p); lo = Math.min(lo, along(p) - w); hi = Math.max(hi, along(p) + w); }
    const rows = []; for (let i = 0; i < S.layers; i++) rows.push(lay(S.layers === 1 ? 'Path' : i === 0 ? 'Front path' : i === 1 ? 'Back path' : 'Far path', x - cx * S.spacing * i, P[1], z - cz * S.spacing * i, a, lo - MARGIN, hi + MARGIN, look()));
    for (const p of parts) if (p.type === 'vw_layer_door') {
      const from = Math.max(0, Math.min(rows.length - 1, Math.round(-side(p) / S.spacing))), to = +p.props?.to ? Math.min(rows.length, +p.props.to) - 1 : (from + 1) % rows.length;
      p.props = { ...p.props, path: rows[to === from ? (from + 1) % rows.length : to].props.name };
    }
    const nx = structuredClone(level.ext.view); delete nx.preset; level.ext.view = nx;
    const inside = parts.filter(sideZone).length; if (inside) kept.push(`${inside} View Zone${inside > 1 ? 's' : ''} inside it ${inside > 1 ? 'stay' : 'stays'} as ${inside > 1 ? 'they are' : 'it is'}`);
  } else {
    for (const z of parts.filter(sideZone)) {
      const k = z.scale || [1, 1, 1], hx = (ZONE[0] * Math.abs(k[0] || 1)) / 2, hz = (ZONE[2] * Math.abs(k[2] || 1)) / 2, dir = (Number.isFinite(+z.props?.direction) ? +z.props.direction : 90) * DEG;
      const ux = Math.abs(Math.sin(dir)), uz = Math.abs(Math.cos(dir)), half = Math.min(ux > 1e-6 ? hx / ux : Infinity, uz > 1e-6 ? hz / uz : Infinity), across = Math.min(uz > 1e-6 ? hx / uz : Infinity, ux > 1e-6 ? hz / ux : Infinity);
      const a = totalYawDeg(z) * DEG + dir, p = lay(z.props?.name || 'Path', z.pos[0], z.pos[1], z.pos[2], a, -half, half, { ...look(+z.props?.dist), ends: 'open', gate: r2(Math.min(40, across * 2)) });
      for (const key of ['$hidden', '$group', '$layer']) if (z.props?.[key] !== undefined) p.props[key] = structuredClone(z.props[key]);
      z.gone = true;
    }
    level.parts = parts.filter((p) => !p.gone);
  }
  let attached = 0; const bands = made.map((p) => ({ name: p.props.name, band: bandOf(p) }));
  for (const p of level.parts) {
    if (!Array.isArray(p.pos) || p.type === 'vw_backdrop' || p.type === BAND_TYPE || p.props?.$on?.path || p.props?.$band?.path) continue;
    let best = null; for (const b of bands) { const q = b.band.nearest(p.pos[0], p.pos[2]); if (q.s > -MARGIN && q.s < b.band.length + MARGIN && Math.abs(q.side) < (best?.d ?? REACH)) best = { d: Math.abs(q.side), q, ...b }; }
    if (!best) continue; attached++;
    p.props = { ...p.props, $on: { path: best.name, s: r3(best.q.s), side: r3(best.q.side), turn: r2(norm(totalYawDeg(p) - (best.band.heading(best.q.s) / DEG - 90))) } };
  }
  level.parts.push(...made); return { level, paths: made, attached, kept };
}

// ---- straight ground that stands along a path, as ground that bends with it
const BLOCKS = new Set(['terrain_block', 'vw_block', 'ground_slab', 'grass_block']);
export function bendable(part) {
  const on = part?.props?.$on; if (!on || !BLOCKS.has(part.type) || part.props.planet || part.props.$motion) return false;
  const t = Math.abs(norm(on.turn || 0)); return Math.abs(on.side || 0) < 1 && (t < 1 || t > 179);
}
export function asPathLand(part, path, land = registry.getDef(LAND_TYPE)) {
  const on = part.props.$on, d = registry.getDef(part.type).size, k = part.scale || [1, 1, 1], q = poseOn(path.band, { s: on.s, land: true }), size = land.size, m = [0, 1, 2].map((i) => d[i] * Math.abs(k[i] || 1));
  const keep = Object.fromEntries(Object.entries(part.props).filter(([key]) => key.startsWith('$') && key !== '$on'));
  return { id: part.id, type: LAND_TYPE, pos: [q.pos[0], part.pos[1], q.pos[1]], ...splitYaw(q.deg), scale: [r3(m[0] / size[0]), r3(m[1] / size[1]), r3(m[2] / size[2])], props: { rise: 0, ...keep, $band: { ...structuredClone(path.band.spec), s: on.s, path: path.name } } };
}
