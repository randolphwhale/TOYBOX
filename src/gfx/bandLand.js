// Path Land (vw_path_land): the terrain block, bent along a 2D Path. The part keeps a copy of the path's line and where on it the
// middle of the block stands ($band = { pts, closed, curve, radius, s }), so it needs nothing else to draw or to be solid, and stays
// as it is if the path is taken away. Without $band it is a straight block.
// Frame: +X runs along the path, +Z points at the camera, y = 0 is the underside at the low end.
import { keepModel } from './keepModels.js';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { keptBand } from '../motion/Band.js';
import { sweptStrip } from '../collision/sweptSection.js';
import { terrainBlockMesh } from './terrainBlock.js';
import { bendModel } from './planetMesh.js';
import { keptShape, outlineShape } from '../play/outlineShape.js';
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

// its pull as a planet (play/outlineShape.js): the line it follows, as wide as it is, with its climb. planet: as in planetShapes.js
export function pathPlanet(part, planet) {
  const s = scaleOf(part), pr = part?.props || {}, own = pr.$band, bent = Array.isArray(own?.pts), rise = +pr.rise || 0, wide = LAND[2] * s[2] / 2, h = LAND[1] * s[1];
  return keptShape(bent ? own.pts : LAND, [...s, rise, own?.s, own?.closed, own?.curve, own?.radius, planet].join('|'), () => {
    const { len, warp } = warpOf(part), v = new Vector3(), at = (x, z) => { warp({ x, y: 0, z }, v); return [v.x, v.z, v.y]; }, fine = Math.max(2, Math.ceil(len / 0.4));
    let most = 0, was = null; for (let i = 0; bent && i < fine; i++) { const a = at(-len / 2 + len * i / fine, 0), b = at(-len / 2 + len * (i + 1) / fine, 0), turn = Math.atan2(b[1] - a[1], b[0] - a[0]); if (was !== null) most = Math.max(most, Math.abs(Math.atan2(Math.sin(turn - was), Math.cos(turn - was))) / (len / fine)); was = turn; } // its tightest bend, in radians a metre
    const n = bent ? Math.ceil(len / Math.max(0.4, Math.min(2, 0.17 / (most || 1e-3)))) : 1, m = Math.max(n, 12 * Math.ceil(Math.min(5, 1.5 * Math.abs(rise) / len) || 1)), xs = Array.from({ length: n + 1 }, (_, i) => -len / 2 + len * i / n), edge = (z) => xs.map((x) => at(x, z).slice(0, 2));
    return outlineShape([...edge(-wide), ...edge(wide).reverse()], h, { spine: rise ? Array.from({ length: m + 1 }, (_, i) => at(-len / 2 + len * i / m, 0)) : null, planet });
  });
}

// for the land it touches (terrain/landShapes.js)
export const pathShape = (part) => { const k = scaleOf(part), own = part?.props?.$band; return { kind: 'path', long: LAND[0] * k[0], wide: LAND[2] * k[2], rise: +part?.props?.rise || 0, band: Array.isArray(own?.pts) ? { pts: own.pts, closed: !!own.closed, curve: own.curve, radius: own.radius, s: +own.s || 0 } : null }; };

// how high its top is, s metres along its path (null past its ends)
export function landTopAt(part, s) {
  const own = part?.props?.$band; if (!Array.isArray(own?.pts)) return null;
  const k = scaleOf(part), len = LAND[0] * k[0], x = keptBand({ pts: own.pts, closed: !!own.closed, curve: own.curve, radius: own.radius }).delta(+own.s || 0, s);
  return Math.abs(x) > len / 2 + 0.4 ? null : part.pos[1] + LAND[1] * k[1] + warpOf(part).warp({ x, y: 0, z: 0 }).y;
}

// Where one piece of ground runs on into the next ($band.join = [at its start, at its end], kept up by the editor) neither is rounded off:
// each runs on a little way, just under the other's skin, so grass and earth go through without a notch.
const ON = 0.7;
function joinedWarp(part, w) {
  const [l, r] = part.props.$band.join, end = w.len / 2, sx = LAND[2] * scaleOf(part)[2] / 2;
  return { l: l ? ON : 0, r: r ? ON : 0, warp: (p, out) => { const over = Math.max(0, r ? p.x - end : 0, l ? -end - p.x : 0), k = Math.min(1, over * 12) * 0.025; return w.warp({ x: p.x, y: p.y + (p.y > 0.3 ? -k : k), z: p.z * (1 - k / sx) }, out); } };
}
// which ends meet another piece: [part, ...] -> Map(part -> [bool, bool])
export function landJoins(parts) {
  const ends = parts.filter((p) => Array.isArray(p.props?.$band?.pts)).map((p) => {
    const k = scaleOf(p), half = (LAND[0] * k[0]) / 2, s = +p.props.$band.s || 0, rise = +p.props.rise || 0, low = p.pos[1] + LAND[1] * k[1] + (rise < 0 ? -rise : 0);
    return { p, s0: s - half, s1: s + half, y0: low, y1: low + rise, deep: k[2], path: p.props.$band.path, L: keptBand({ pts: p.props.$band.pts, closed: !!p.props.$band.closed, curve: p.props.$band.curve, radius: p.props.$band.radius }) };
  });
  const meet = (a, sa, ya, b, sb, yb) => a !== b && a.path === b.path && Math.abs(a.L.delta(sa, sb)) < 0.15 && Math.abs(ya - yb) < 0.03 && Math.abs(a.deep - b.deep) < 0.01;
  return new Map(ends.map((a) => [a.p, [ends.some((b) => meet(a, a.s0, a.y0, b, b.s1, b.y1)), ends.some((b) => meet(a, a.s1, a.y1, b, b.s0, b.y0))]]));
}
// While a path is being bent, every piece of ground on it changes many times a second: a plain stand-in until it comes to rest
// (editor/bands/keep.js turns this on and builds the real ones afterwards, a few at a time).
export const draft = { on: false }; let plain = null;
function draftMesh(part) {
  plain ||= [new MeshLambertMaterial({ color: 0x45c234 }), new MeshLambertMaterial({ color: 0xb8793c })];
  const R = rings(part), g = new BufferGeometry(), pos = []; const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 1; i < R.length; i++) quad(R[i - 1][0], R[i - 1][1], R[i][1], R[i][0]);
  const top = pos.length / 3; for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i]; quad(a[1], a[2], b[2], b[1]); quad(a[3], a[0], b[0], b[3]); quad(a[2], a[3], b[3], b[2]); }
  const s = R[0], e = R[R.length - 1]; quad(s[0], s[3], s[2], s[1]); quad(e[1], e[2], e[3], e[0]);
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.addGroup(0, top, 0); g.addGroup(top, pos.length / 3 - top, 1);
  return new Group().add(new Mesh(g, plain));
}
export function bandLandMesh(part, opts = {}) {
  return draft.on ? draftMesh(part) : keepModel(JSON.stringify(['band', part.id, part.scale, part.props, opts]), () => makeBand(part, opts));
}
function makeBand(part, opts) {
  const s = scaleOf(part), w = warpOf(part), pr = part.props || {}, on = part.props?.$band?.join?.some(Boolean) ? joinedWarp(part, w) : w;
  const root = terrainBlockMesh(w.len, LAND[1] * s[1], LAND[2] * s[2], { sides: pr.sides || 'v2', scale: s, palette: pr.$look?.palette, grass: pr.grass, tufts: 500, seed: bladeSeed(part.id) % 8, ...opts,
    ...(part.props?.$band?.join?.some(Boolean) ? { joined: [{ lo: [-w.len / 2 - (on.l || 0), 0, -LAND[2] * s[2] / 2], hi: [w.len / 2 + (on.r || 0), LAND[1] * s[1], LAND[2] * s[2] / 2], faces: pr.grass || ['top'] }] } : {}) });
  return w.straight ? root : bendModel(root, { warp: on.warp }, s);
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
