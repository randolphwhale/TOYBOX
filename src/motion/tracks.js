// Wave 1 Motion stream (V1-05). Named shared paths (path_track parts) -> world-space Path. Pure (no THREE).
// A path_track part keeps its geometry in props.$path = { pts:[[x,y,z],...] (local to the part, rotated with its yaw),
// nodes?:[{wait, speedMul, signal, name}], sharp?:[i] }. Without $path.pts the def props shape / length / width / rise build
// a preset (circle, oval, square, line, figure8, zigzag, wave, helix) so a freshly placed track already works.
// props.closed / props.curve / props.radius override $path.closed/curve/radius (the props panel edits those).
import { makePath, transformPts } from './Path.js';

export const TRACK_TYPE = 'path_track';
export const TRACK_SHAPES = ['circle', 'oval', 'square', 'line', 'figure8', 'zigzag', 'wave', 'helix', 'custom'];
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
const degYaw = (part) => (((Number(part?.rot) || 0) * 90 + (Number(part?.yaw) || 0)) * Math.PI) / 180;

// Preset local points for a shape (+Z forward, origin = the part's placed point which is the first node).
export function presetPts(shape, length = 8, width = 6, rise = 0, turns = 2) {
  const L = Math.max(0.5, num(length, 8)), W = Math.max(0.5, num(width, 6)), H = num(rise, 0);
  const pts = []; const ring = (n, rx, rz, cz, y0 = 0, y1 = 0, a0 = -Math.PI / 2, closedLoop = true) => {
    for (let i = 0; i < n; i++) { const t = i / n, a = a0 + t * Math.PI * 2; pts.push([Math.cos(a) * rx, y0 + (y1 - y0) * t, cz + Math.sin(a) * rz]); }
    return closedLoop;
  };
  switch (shape) {
    case 'line': pts.push([0, 0, 0], [0, H, L]); return { pts, closed: false, curve: 'line' };
    case 'square': { const h = W / 2; pts.push([0, 0, 0], [h, 0, 0], [h, H, L], [-h, H, L], [-h, 0, 0]); return { pts, closed: true, curve: 'round' }; }
    case 'oval': { // stadium: two straights joined by half circles, starting at the near middle
      const r = W / 2, st = Math.max(0, L - W);
      pts.push([0, 0, 0], [r, 0, r * 0.25], [r, H * 0.5, r + st * 0.5], [r, H, r + st], [0, H, W + st], [-r, H, r + st], [-r, H * 0.5, r + st * 0.5], [-r, 0, r * 0.25]);
      return { pts, closed: true, curve: 'smooth' };
    }
    case 'figure8': {
      // lemniscate of Gerono: x = W/2 sin(a), z = L/2 sin(a)cos(a)*2 -> crosses at origin
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push([(Math.sin(2 * a) / 2) * W, H * 0.5 * (1 - Math.cos(a)), Math.sin(a) * L * 0.5]); }
      return { pts, closed: true, curve: 'smooth' };
    }
    case 'zigzag': { const n = Math.max(2, Math.round(L / 3)); for (let i = 0; i <= n; i++) pts.push([i % 2 ? W / 2 : i === 0 ? 0 : -W / 2, (H * i) / n, (L * i) / n]); return { pts, closed: false, curve: 'line' }; }
    case 'wave': { const n = 16; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([Math.sin(t * Math.PI * 2 * Math.max(1, num(turns, 2))) * W * 0.5, H * t, L * t]); } return { pts, closed: false, curve: 'smooth' }; }
    case 'helix': { const tn = Math.max(0.25, Math.min(40, num(turns, 2))), n = Math.max(8, Math.ceil(tn * 12)), r = W / 2; for (let i = 0; i <= n; i++) { const t = i / n, a = -Math.PI / 2 + t * tn * Math.PI * 2; pts.push([Math.cos(a) * r, (H || 2 * tn) * t, r + Math.sin(a) * r]); } return { pts, closed: false, curve: 'smooth' }; }
    case 'circle': default: { const r = L / 2; ring(16, r, r, r, 0, 0); if (H) pts.forEach((p, i) => { p[1] = H * 0.5 * (1 - Math.cos((i / 16) * Math.PI * 2)); }); return { pts, closed: true, curve: 'smooth' }; }
  }
}

// Local geometry spec of a path_track part (before the part transform).
export function trackLocalSpec(part) {
  const pr = (part && part.props) || {}; const ext = pr.$path && typeof pr.$path === 'object' ? pr.$path : {};
  const custom = pr.shape === 'custom' || ((pr.shape === undefined || pr.shape === '') && Array.isArray(ext.pts) && ext.pts.length >= 2);
  const base = custom && Array.isArray(ext.pts) && ext.pts.length >= 1 ? { pts: ext.pts, closed: !!ext.closed, curve: ext.curve } : presetPts(custom ? 'line' : pr.shape || 'circle', pr.length, pr.width, pr.rise, pr.turns);
  const closed = custom && typeof pr.closed === 'boolean' ? pr.closed : base.closed;
  const curve = ['line', 'smooth', 'round'].includes(pr.curve) ? pr.curve : ['line', 'smooth', 'round'].includes(base.curve) ? base.curve : 'smooth';
  return { pts: base.pts, closed: !!closed, curve, radius: num(pr.radius ?? ext.radius, 1.5), nodes: Array.isArray(ext.nodes) ? ext.nodes : undefined, sharp: ext.sharp };
}

// World-space Path of a path_track part (pos + rot/yaw applied; scale ignored: tracks are drawn in metres).
export function trackPathOf(part) {
  const sp = trackLocalSpec(part);
  return makePath({ ...sp, pts: transformPts(sp.pts, Array.isArray(part?.pos) ? part.pos : [0, 0, 0], degYaw(part)) });
}
export const trackName = (part) => { const n = part?.props?.name; return typeof n === 'string' && n.trim() ? n.trim() : ''; };
