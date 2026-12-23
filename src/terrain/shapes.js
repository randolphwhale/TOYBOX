// V1-08 Terrain. Universal shapes pack (PLAN3 3.5, editor_ux 5.1): ~60 terrain shapes, each available in EVERY soil style.
// One table drives mesh AND collider: most shapes are "fields" (top(u,v) / bottom(u,v) height fractions over a rectangle or
// circle footprint, u,v in [-1,1]) so you stand exactly on what you see; the rest are custom (lathes, sweeps, ribbons).
// UVs are world metres at any scale (meshkit.terrain / boxUV with the part scale), detail repeats instead of stretching.
//
// SHAPES: [{id, label, group, desc, size:[w,h,d], scaleMode, field?|build?, colliders?, props?}]   (pure data + functions)
// SHAPE_GROUPS: shelf order ['Blocks','Slopes','Corners','Rounds','Passages','Walls','Climbs','Tiles']
// fieldGeo(field, w, h, d, res=1) -> BufferGeometry (closed solid; top grid uses the diagonal that follows creases)
// shapeMesh(kit, shape, part, style) -> Object3D       shapeColliders(shape, part) -> ColliderDesc[]
// makeShapeDefs({prefix='shape_', style='grass', styles, franchise, category='land', tier=0, only}) -> part defs
//   Franchise streams: `makeShapeDefs({ prefix: 'frost_shape_', style: 'ice' })` gives all ~60 shapes defaulting to their style
//   (register a custom look first with kit.registerSoil('frost_glacier', {...}) and pass its name). Every def has a `style`
//   select prop (any style), `shape` / `shapeGroup` fields for the Shapes shelf, tags ['shape', group].
import * as THREE from 'three';
import { box, cyl, surface } from '../collision/shapes.js';
import { sweepGeo, cylChain, quarterDiscBoxes, sweepProfileGeo } from '../gfx/curvekit.js';
import { PillarField } from './PillarField.js';
import { TRI_BUDGET } from '../core/constants.js';
import { sectionBudget } from './sectionDetail.js';
import { partScale, numProp, segmentsFor } from './index.js';
import { sweptSection } from '../collision/sweptSection.js';
import { samplePath, ribbonFrames, profileLoops } from './ribbon.js';
import { polyStrips } from './poly.js';
import { registeredSoils } from '../gfx/soilRegistry.js';

export const SHAPE_GROUPS = ['Blocks', 'Slopes', 'Corners', 'Rounds', 'Passages', 'Walls', 'Climbs', 'Tiles'];
export const ALL_STYLES = ['tb_meadow', 'tb_dirt', 'tb_sand', 'tb_snow', 'tb_stone', 'grass', 'stone', 'checker', 'sand', 'snow', 'sandstone', 'candy', 'ice', 'dirt', 'castle', 'moss', 'jungle', 'autumn', 'mud', 'rock', 'brick', 'wood', 'metal', 'tiles', 'paper', 'cloud', 'crystal', 'lava', 'neon', 'asphalt'];
const SQ = (x) => Math.sqrt(Math.max(0, x));
const t01 = (v) => (v + 1) / 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);
const lin = (n) => Array.from({ length: n + 1 }, (_, i) => -1 + (2 * i) / n);
const P = (part) => part?.props || {};
const D = Math.PI / 180;

// ------------------------------------------------------------------ field solids
function pushTri(pos, a, b, c, want) {
  // want: [nx,ny,nz] rough outward direction (flip the triangle to face it); null = keep
  if (want) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l2 = nx * nx + ny * ny + nz * nz; if (l2 < 1e-14) return;
    if (nx * want[0] + ny * want[1] + nz * want[2] < 0) { const t = b; b = c; c = t; }
  }
  pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}
export function fieldGeo(f, w, h, d, res = 1) {
  const pos = []; const top = f.top, bot = f.bottom || null; const EPS = 1e-5;
  const X = (u) => (u * w) / 2, Z = (v) => (v * d) / 2;
  const T = (u, v) => clamp(top(u, v), 0, 1) * h, B = (u, v) => (bot ? clamp(bot(u, v), 0, 1) * h : 0);
  const k = (n) => Math.max(1, n * Math.max(1, Math.round(res))); // integer multiple keeps crease nodes (apex, ridge, rim)
  if ((f.foot || 'rect') === 'rect') {
    const U = Array.isArray(f.us) ? f.us : lin(k(f.us ?? 16)), V = Array.isArray(f.vs) ? f.vs : lin(k(f.vs ?? 16));
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const u0 = U[i], u1 = U[i + 1], v0 = V[j], v1 = V[j + 1];
      const q = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]];
      const t = q.map(([u, v]) => T(u, v)), b = q.map(([u, v]) => B(u, v));
      const fc = T((u0 + u1) / 2, (v0 + v1) / 2); const diagAE = Math.abs((t[0] + t[3]) / 2 - fc) <= Math.abs((t[1] + t[2]) / 2 - fc);
      const tris = diagAE ? [[0, 2, 3], [0, 3, 1]] : [[0, 2, 1], [1, 2, 3]];
      for (const tr of tris) {
        if (bot && tr.every((m) => t[m] - b[m] < EPS)) continue;
        const pt = tr.map((m) => [X(q[m][0]), t[m], Z(q[m][1])]), pb = tr.map((m) => [X(q[m][0]), b[m], Z(q[m][1])]);
        pushTri(pos, pt[0], pt[1], pt[2], [0, 1, 0]);
        if (bot) pushTri(pos, pb[0], pb[1], pb[2], [0, -1, 0]);
      }
    }
    if (!bot) { const a = [X(-1), 0, Z(-1)], b2 = [X(1), 0, Z(-1)], c = [X(-1), 0, Z(1)], e = [X(1), 0, Z(1)]; pushTri(pos, a, b2, c, [0, -1, 0]); pushTri(pos, b2, e, c, [0, -1, 0]); }
    // side walls
    const wall = (pts, out) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ua, va] = pts[i], [ub, vb] = pts[i + 1];
        const ta = T(ua, va), tb = T(ub, vb), ba = B(ua, va), bb = B(ub, vb);
        if (ta - ba < EPS && tb - bb < EPS) continue;
        const A = [X(ua), ta, Z(va)], Bp = [X(ub), tb, Z(vb)], C = [X(ua), ba, Z(va)], E = [X(ub), bb, Z(vb)];
        if (ta - ba >= EPS) pushTri(pos, C, E, A, out); if (tb - bb >= EPS) pushTri(pos, A, E, Bp, out);
      }
    };
    wall(U.map((u) => [u, -1]), [0, 0, -1]); wall(U.map((u) => [u, 1]), [0, 0, 1]); wall(V.map((v) => [-1, v]), [-1, 0, 0]); wall(V.map((v) => [1, v]), [1, 0, 0]);
  } else {
    const R = Array.isArray(f.rs) ? f.rs : Array.from({ length: k(f.rings ?? 8) + 1 }, (_, i) => i / k(f.rings ?? 8));
    const S = Math.max(6, Math.round((f.segs ?? 28) * Math.min(2.5, Math.sqrt(res))));
    const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    for (let ri = 0; ri < R.length - 1; ri++) for (let s = 0; s < S; s++) {
      const a0 = (s / S) * Math.PI * 2, a1 = ((s + 1) / S) * Math.PI * 2;
      const q = [at(R[ri], a0), at(R[ri], a1), at(R[ri + 1], a0), at(R[ri + 1], a1)];
      const t = q.map(([u, v]) => T(u, v)), b = q.map(([u, v]) => B(u, v));
      const tris = R[ri] === 0 ? [[0, 2, 3]] : [[0, 2, 3], [0, 3, 1]];
      for (const tr of tris) {
        if (bot && tr.every((m) => t[m] - b[m] < EPS)) continue;
        pushTri(pos, ...tr.map((m) => [X(q[m][0]), t[m], Z(q[m][1])]), [0, 1, 0]);
        pushTri(pos, ...tr.map((m) => [X(q[m][0]), b[m], Z(q[m][1])]), [0, -1, 0]);
      }
    }
    for (let s = 0; s < S; s++) {
      const a0 = (s / S) * Math.PI * 2, a1 = ((s + 1) / S) * Math.PI * 2; const [ua, va] = at(1, a0), [ub, vb] = at(1, a1);
      const ta = T(ua, va), tb = T(ub, vb), ba = B(ua, va), bb = B(ub, vb); const out = [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)];
      const A = [X(ua), ta, Z(va)], Bp = [X(ub), tb, Z(vb)], C = [X(ua), ba, Z(va)], E = [X(ub), bb, Z(vb)];
      if (ta - ba >= EPS) pushTri(pos, C, E, A, out); if (tb - bb >= EPS) pushTri(pos, A, E, Bp, out);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
const fieldCollider = (f, w, h, d, flags = {}, sc = null) => {
  const top = (u, v) => clamp(f.top(u, v), 0, 1), bottom = f.bottom ? (u, v) => clamp(f.bottom(u, v), 0, 1) : null;
  if ((f.foot || 'rect') === 'circle') {
    // A cyl collider stays round (radius x max(sx, sz)), so a round shape stretched into an ellipse uses a height-field over
    // its box instead: the same top inside the unit circle, zero thickness at the base outside it (flush with the ground).
    if (sc && Math.abs(sc[0] - sc[2]) > 0.01 * Math.max(sc[0], sc[2])) {
      const inC = (u, v) => u * u + v * v <= 1;
      return surface(w, h, d, (u, v) => (inC(u, v) ? (f.flat ? 1 : top(u, v)) : 0), [0, 0, 0], flags, (u, v) => (inC(u, v) && bottom ? bottom(u, v) : 0));
    }
    const c = cyl(w / 2, h, [0, 0, 0], flags); if (!f.flat) c.top = top; if (bottom) c.bottom = bottom; return c;
  }
  if (f.flat && !bottom) return box(w, h, d, [0, 0, 0], flags);
  return surface(w, h, d, top, [0, 0, 0], flags, bottom);
};

// ------------------------------------------------------------------ shape table
const F = (foot, top, o = {}) => ({ foot, top, ...o });
const slope = (deg, d = 2) => ({ size: [2, +(d * Math.tan(deg * D)).toFixed(3), d], field: F('rect', (u, v) => t01(v), { us: 1, vs: 1 }) });
// round pipe along Z as two solids (floor and ceiling) whose top/bottom follow the outer and inner circles; ri = bore / outer
const pipeFields = (ri) => [
  F('rect', (u) => (Math.abs(u) < ri ? 0.5 - 0.5 * SQ(ri * ri - u * u) : 0.5), { bottom: (u) => 0.5 - 0.5 * SQ(1 - u * u), us: 28, vs: 1 }),
  F('rect', (u) => 0.5 + 0.5 * SQ(1 - u * u), { bottom: (u) => (Math.abs(u) < ri ? 0.5 + 0.5 * SQ(ri * ri - u * u) : 0.5), us: 28, vs: 1 }),
];

export const SHAPES = [
  // ---------------- Blocks
  { id: 'block', label: 'Block', group: 'Blocks', desc: 'Solid 2 x 1 x 2 block: the basic building brick', size: [2, 1, 2], rounded: 0.1 },
  { id: 'slab', label: 'Slab', group: 'Blocks', desc: 'Half-height block for low steps and floors', size: [2, 0.5, 2], rounded: 0.08 },
  { id: 'plate', label: 'Plate', group: 'Blocks', desc: 'Thin 25 cm plate for platforms and walkways', size: [2, 0.25, 2], rounded: 0.06 },
  { id: 'cube', label: 'Cube', group: 'Blocks', desc: 'Tall 2 m cube', size: [2, 2, 2], rounded: 0.12 },
  { id: 'ground', label: 'Big Ground', group: 'Blocks', desc: 'Large 8 x 8 ground slab for laying out a level fast', size: [8, 1, 8], rounded: 0.15 },
  { id: 'beam', label: 'Beam', group: 'Blocks', desc: 'Long 4 m beam for balance walks and bridges', size: [1, 1, 4], rounded: 0.08 },
  { id: 'column', label: 'Square Column', group: 'Blocks', desc: 'Tall square pillar', size: [1, 4, 1], rounded: 0.08 },
  { id: 'cylinder', label: 'Cylinder', group: 'Rounds', desc: 'Round column you can stand on', size: [2, 2, 2], scaleMode: 'xyz', field: F('circle', () => 1, { rings: 1, segs: 32, flat: true }) },
  { id: 'disc', label: 'Round Platform', group: 'Rounds', desc: 'Thin round platform', size: [3, 0.5, 3], field: F('circle', () => 1, { rings: 1, segs: 36, flat: true }) },
  { id: 'hex', label: 'Hex Column', group: 'Tiles', desc: 'Six-sided column: tiles into honeycomb floors', size: [2, 2, 1.732], lathe: { segs: 6 } },
  { id: 'octagon', label: 'Octagon', group: 'Tiles', desc: 'Eight-sided platform', size: [3, 1, 3], lathe: { segs: 8 } },
  { id: 'round_corner', label: 'Round Corner', group: 'Corners', desc: 'Quarter-round block for smooth outside corners', size: [2, 1, 2], special: 'quarterRound' },
  { id: 'cove', label: 'Curved Notch', group: 'Corners', desc: 'Block with a quarter-circle bite out of one corner: smooth inside corners', size: [2, 1, 2], special: 'cove' },
  // ---------------- Slopes
  { id: 'slope15', label: 'Slope 15°', group: 'Slopes', desc: 'Gentle 15 degree ramp rising toward the front', ...slope(15, 4) },
  { id: 'slope30', label: 'Slope 30°', group: 'Slopes', desc: '30 degree ramp rising toward the front: easy to run up', ...slope(30) },
  { id: 'slope45', label: 'Slope 45°', group: 'Slopes', desc: '45 degree ramp: the steepest you can walk up', ...slope(45) },
  { id: 'slope60', label: 'Slope 60°', group: 'Slopes', desc: '60 degree slope: too steep to climb, you slide down', ...slope(60) },
  { id: 'ridge', label: 'Roof Ridge', group: 'Slopes', desc: 'Double slope meeting at a ridge, like a roof', size: [2, 1, 2], field: F('rect', (u, v) => 1 - Math.abs(v), { us: 1, vs: 2 }) },
  { id: 'valley', label: 'V Trough', group: 'Slopes', desc: 'Two slopes meeting in a V along the middle', size: [4, 1, 2], field: F('rect', (u) => 0.15 + 0.85 * Math.abs(u), { us: 2, vs: 1 }) },
  { id: 'quarter_pipe', label: 'Quarter Pipe', group: 'Slopes', desc: 'Concave curved ramp that launches you upward', size: [2, 2, 2], field: F('rect', (u, v) => { const t = t01(v); return 1 - SQ(1 - t * t); }, { us: 1, vs: 20 }) },
  { id: 'bullnose', label: 'Rounded Ramp', group: 'Slopes', desc: 'Convex quarter-round ramp: rolls over at the top', size: [2, 1, 2], field: F('rect', (u, v) => SQ(1 - (1 - t01(v)) ** 2), { us: 1, vs: 20 }) },
  { id: 's_slope', label: 'S Ramp', group: 'Slopes', desc: 'Smooth S-shaped ramp: flat at both ends', size: [2, 1, 4], field: F('rect', (u, v) => smooth(t01(v)), { us: 1, vs: 20 }) },
  { id: 'half_pipe', label: 'Half Pipe', group: 'Slopes', desc: 'U-shaped trough with curved walls along Z', size: [8, 3, 4], field: F('rect', (u) => { const a = Math.abs(u); if (a <= 0.25) return 0.08; const t = Math.min(1, (a - 0.25) / 0.75); return 0.08 + 0.92 * (1 - SQ(1 - t * t)); }, { us: 40, vs: 1 }) },
  // ---------------- Corners
  { id: 'corner_out30', label: 'Outer Corner 30°', group: 'Corners', desc: 'Outside corner where two 30 degree slopes meet', size: [2, 1.155, 2], field: F('rect', (u, v) => Math.min(t01(u), t01(v)), { us: 1, vs: 1 }) },
  { id: 'corner_in30', label: 'Inner Corner 30°', group: 'Corners', desc: 'Inside corner where two 30 degree slopes meet', size: [2, 1.155, 2], field: F('rect', (u, v) => Math.max(t01(u), t01(v)), { us: 1, vs: 1 }) },
  { id: 'corner_out45', label: 'Outer Corner 45°', group: 'Corners', desc: 'Outside corner where two 45 degree slopes meet', size: [2, 2, 2], field: F('rect', (u, v) => Math.min(t01(u), t01(v)), { us: 1, vs: 1 }) },
  { id: 'corner_in45', label: 'Inner Corner 45°', group: 'Corners', desc: 'Inside corner where two 45 degree slopes meet', size: [2, 2, 2], field: F('rect', (u, v) => Math.max(t01(u), t01(v)), { us: 1, vs: 1 }) },
  { id: 'corner_round', label: 'Round Ramp Corner', group: 'Corners', desc: 'Curved slope corner: ramps that wrap round an outside corner', size: [2, 1, 2], field: F('circle', (u, v) => 0, { rings: 1 }), special: 'rampCorner' },
  { id: 'pyramid', label: 'Pyramid', group: 'Corners', desc: 'Four-sided pyramid', size: [4, 2, 4], field: F('rect', (u, v) => 1 - Math.max(Math.abs(u), Math.abs(v)), { us: 2, vs: 2 }) },
  { id: 'step_pyramid', label: 'Step Pyramid', group: 'Climbs', desc: 'Four stacked tiers you can hop up', size: [6, 2, 6], special: 'stepPyramid' },
  // ---------------- Rounds
  { id: 'cone', label: 'Cone', group: 'Rounds', desc: 'A round cone rising to a point: hilltops, volcano peaks, towers and spires', size: [3, 3, 3], field: F('circle', (u, v) => 1 - Math.hypot(u, v), { rings: 1, segs: 32 }) },
  { id: 'mesa', label: 'Mesa', group: 'Rounds', desc: 'Round hill with a flat top', size: [5, 2, 5], field: F('circle', (u, v) => { const r = Math.hypot(u, v); return r < 0.55 ? 1 : smooth(1 - (r - 0.55) / 0.45); }, { rs: [0, 0.55, 0.65, 0.75, 0.85, 0.93, 1], segs: 32 }) },
  { id: 'dome', label: 'Dome', group: 'Rounds', desc: 'A smooth half sphere: rolling mounds, igloos, planet caps and bubble roofs', size: [4, 2, 4], field: F('circle', (u, v) => SQ(1 - (u * u + v * v)), { rings: 10, segs: 32 }) },
  { id: 'sphere', label: 'Ball', group: 'Rounds', desc: 'Big ball: stand on top, walk under its sides', size: [3, 3, 3], field: F('circle', (u, v) => 0.5 + 0.5 * SQ(1 - (u * u + v * v)), { rings: 10, segs: 32, bottom: (u, v) => 0.5 - 0.5 * SQ(1 - (u * u + v * v)) }) },
  { id: 'bowl', label: 'Bowl', group: 'Rounds', desc: 'Round dish: roll down to the middle', size: [6, 2, 6], field: F('circle', (u, v) => 0.15 + 0.85 * (u * u + v * v), { rings: 10, segs: 36 }) },
  { id: 'crater', label: 'Crater', group: 'Rounds', desc: 'Ring-shaped rim around a sunken middle', size: [8, 1.5, 8], field: F('circle', (u, v) => { const r = Math.hypot(u, v); return r < 0.7 ? 0.25 + 0.75 * smooth(r / 0.7) : smooth(1 - (r - 0.7) / 0.3); }, { rings: 14, segs: 36 }) },
  { id: 'hill', label: 'Hill', group: 'Rounds', desc: 'Smooth rolling hill', size: [6, 2, 6], field: F('rect', (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return 0.5 + 0.5 * Math.cos(Math.PI * r); }, { us: 24, vs: 24 }) },
  { id: 'mound', label: 'Long Mound', group: 'Rounds', desc: 'Long rounded ridge along Z', size: [4, 1.5, 8], field: F('rect', (u, v) => (0.5 + 0.5 * Math.cos(Math.PI * Math.abs(u))) * smooth(Math.min(1, (1 - Math.abs(v)) * 4)), { us: 16, vs: 16 }) },
  { id: 'log', label: 'Log Roll', group: 'Rounds', desc: 'Lying cylinder along Z: balance on top', size: [2, 2, 6], field: F('rect', (u) => 0.5 + 0.5 * SQ(1 - u * u), { us: 24, vs: 1, bottom: (u) => 0.5 - 0.5 * SQ(1 - u * u) }) },
  { id: 'half_round', label: 'Half Round', group: 'Rounds', desc: 'Half cylinder lying along Z: a rounded hump', size: [2, 1, 4], field: F('rect', (u) => SQ(1 - u * u), { us: 24, vs: 1 }) },
  { id: 'torus', label: 'Ring', group: 'Rounds', desc: 'Doughnut ring you can run around on', size: [6, 1, 6], special: 'torus' },
  { id: 'ring_floor', label: 'Ring Platform', group: 'Rounds', desc: 'Flat round walkway with a hole in the middle', size: [6, 0.5, 6], special: 'ringFloor' },
  // ---------------- Passages
  { id: 'arch', label: 'Arch', group: 'Passages', desc: 'Wall with an arched opening to walk through', size: [4, 4, 1], field: F('rect', () => 1, { us: 32, vs: 1, bottom: (u) => (Math.abs(u) < 0.5 ? 0.5 + 0.25 * SQ(1 - (u / 0.5) ** 2) : 0) }) },
  { id: 'arch_bridge', label: 'Arch Bridge', group: 'Passages', desc: 'Thin curved bridge along Z: walk over, pass under', size: [2, 2, 8], field: F('rect', (u, v) => Math.cos((v * Math.PI) / 2), { us: 1, vs: 28, bottom: (u, v) => Math.max(0, Math.cos((v * Math.PI) / 2) - 0.2) }) },
  { id: 'tunnel', label: 'Tunnel', group: 'Passages', desc: 'Block with a round tunnel through it along Z', size: [4, 3, 4], field: F('rect', () => 1, { us: 32, vs: 1, bottom: (u) => (Math.abs(u) < 0.55 ? 0.45 + 0.35 * SQ(1 - (u / 0.55) ** 2) : 0) }) },
  { id: 'pipe', label: 'Walk-in Pipe', group: 'Passages', desc: 'Round pipe along Z you can walk inside', size: [3, 3, 6], fields: pipeFields(0.82) },
  { id: 'gutter', label: 'Gutter', group: 'Passages', desc: 'Bottom half of a pipe: a rounded channel along Z', size: [3, 1.5, 6], fields: [F('rect', (u) => (Math.abs(u) < 0.82 ? 1 - SQ(0.82 * 0.82 - u * u) : 1), { us: 28, vs: 1, bottom: (u) => 1 - SQ(1 - u * u) })] },
  { id: 'loop', label: 'Loop', group: 'Passages', desc: 'Loop-de-loop track: karts drive all the way round; on foot you run the bottom', size: [6, 8, 9], scaleMode: 'uniform', special: 'loop' },
  { id: 'window_wall', label: 'Window Wall', group: 'Passages', desc: 'Wall with a square window to jump through', size: [4, 3, 0.5], special: 'windowWall' },
  // ---------------- Walls
  { id: 'wall', label: 'Wall', group: 'Walls', desc: 'Thin straight wall with a walkable top', size: [4, 3, 0.5], rounded: 0.05 },
  { id: 'wall_l', label: 'Corner Wall', group: 'Walls', desc: 'L-shaped wall for square corners', size: [3, 3, 3], special: 'wallL' },
  { id: 'curved_wall', label: 'Curved Wall', group: 'Walls', desc: 'Quarter-circle wall', size: [4.5, 3, 4.5], special: 'curvedWall' },
  { id: 'ring_wall', label: 'Round Wall', group: 'Walls', desc: 'Circular wall: an arena, a well or a tower shell', size: [8, 3, 8], special: 'ringWall' },
  { id: 'cliff', label: 'Cliff', group: 'Walls', desc: 'Tall rocky cliff face with a craggy front', size: [6, 6, 3], special: 'cliff' },
  { id: 'cliff_corner', label: 'Cliff Corner', group: 'Walls', desc: 'Rounded rocky outside corner for cliffs', size: [4, 6, 4], special: 'cliffCorner' },
  { id: 'overhang', label: 'Overhang', group: 'Walls', desc: 'Ledge sticking out over a recess: duck under, climb over', size: [3, 3, 4], field: F('rect', () => 1, { us: 1, vs: [-1, 0.099, 0.101, 1], bottom: (u, v) => (v > 0.1 ? 0.62 : 0) }) },
  { id: 'ledge', label: 'Wall Ledge', group: 'Walls', desc: 'Tall wall with a thin shelf to land on halfway up', size: [3, 4, 2], field: F('rect', (u, v) => (v < -0.2 ? 1 : 0.55), { us: 1, vs: [-1, -0.201, -0.199, 1], bottom: (u, v) => (v < -0.2 ? 0 : 0.47) }) },
  // ---------------- Climbs
  { id: 'stairs', label: 'Stairs', group: 'Climbs', desc: 'Straight stairs; stretch taller and it adds steps', size: [2, 2, 2], special: 'stairs' },
  { id: 'stairs_wide', label: 'Grand Stairs', group: 'Climbs', desc: 'Wide shallow steps for big entrances', size: [6, 1.5, 4], special: 'stairs', stepH: 0.15 },
  { id: 'spiral_stair', label: 'Spiral Stair', group: 'Climbs', desc: 'Steps winding round a pole (set turns, up to 40)', size: [6, 4.25, 6], scaleMode: 'uniform', special: 'spiral', steps: true },
  { id: 'spiral_ramp', label: 'Spiral Ramp', group: 'Climbs', desc: 'Smooth ramp winding round a tower (set turns, up to 40)', size: [9, 4.5, 9], scaleMode: 'uniform', special: 'spiral', steps: false },
  { id: 'stepping_stones', label: 'Stepping Pillars', group: 'Climbs', desc: 'Row of round pillars rising toward the front', size: [2, 2, 8], special: 'steppers' },
  // ---------------- Tiles / platforms
  { id: 'cross', label: 'Cross Platform', group: 'Tiles', desc: 'Plus-shaped platform for junctions', size: [6, 1, 6], special: 'cross' },
  { id: 'tee', label: 'T Platform', group: 'Tiles', desc: 'T-shaped platform', size: [6, 1, 4], special: 'tee' },
  { id: 'ell', label: 'L Platform', group: 'Tiles', desc: 'L-shaped platform', size: [4, 1, 4], special: 'ell' },
  { id: 'island', label: 'Sky Island', group: 'Tiles', desc: 'Floating island: flat top, rocky underside', size: [6, 3, 6], special: 'island' },
  { id: 'spire', label: 'Rock Spire', group: 'Walls', desc: 'Tall jagged rock needle', size: [2.5, 6, 2.5], field: F('circle', (u, v) => { const r = Math.hypot(u, v); return Math.max(0, 1 - r) ** 0.6; }, { rings: 10, segs: 16 }), jag: 0.026 },
  { id: 'boulder', label: 'Boulder', group: 'Rounds', desc: 'Chunky round rock', size: [2.4, 1.6, 2.4], field: F('circle', (u, v) => 0.5 + 0.5 * SQ(1 - (u * u + v * v)), { rings: 4, segs: 9, bottom: (u, v) => Math.max(0, 0.45 - 0.45 * SQ(1 - (u * u + v * v)) * 1.2) }), jag: 0.08 },
];

// ------------------------------------------------------------------ shape helpers
function roundedBoxGeo(kit, w, h, d, r, sc) { const g = kit.geo.rounded(w, h, d, Math.min(r, (w * sc[0]) / 2.2, (h * sc[1]) / 2.2, (d * sc[2]) / 2.2), sc); return g.index ? g : g.clone(); } // world-round corners at any scale (S3)
function latheGeo(segs, w, h, d) { const g = new THREE.CylinderGeometry(1, 1, h, segs, 1); g.rotateY(Math.PI / segs); g.scale(w / 2, 1, d / 2); g.translate(0, h / 2, 0); return g; }
// vertical prism from a footprint polygon given in (x, z) (+ optional holes), base y = 0, top y = h
function prismXZ(pts, h, holes = []) {
  const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const hp of holes) sh.holes.push(new THREE.Path(hp.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g;
}
const circlePts = (r, n, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
function covePts(w, d) { const pts = [[-w / 2, -d / 2], [w / 2, -d / 2]]; const r = 0.6; for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 - (i / 14) * (Math.PI / 2); pts.push([w / 2 + Math.cos(a) * r * w, d / 2 + Math.sin(a) * r * d]); } pts.push([-w / 2, d / 2]); return pts; }
function quarterPts(w, d) { const pts = [[-w / 2, -d / 2]]; for (let i = 0; i <= 20; i++) { const a = (i / 20) * (Math.PI / 2); pts.push([-w / 2 + Math.cos(a) * w, -d / 2 + Math.sin(a) * d]); } return pts; }
function extrudeXY(shape, depth, curveSegs = 16) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: curveSegs }); g.translate(0, 0, -depth / 2); return g; }
function jagged(geo, amt, seed = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo; const p = g.attributes.position; const key = (x, y, z) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; const off = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = key(x, y, z);
    if (!off.has(k)) { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453; const f = s - Math.floor(s); off.set(k, (f - 0.5) * 2 * amt); }
    if (y < 1e-3) continue; const o = off.get(k); const r = Math.hypot(x, z) || 1; p.setXYZ(i, x + (x / r) * o, y + o * 0.3, z + (z / r) * o);
  }
  g.computeVertexNormals(); return g;
}
// V2-11 any-size: sc = part scale. Steps stay ~25 cm high in WORLD metres however big the stair is scaled (a 16x stair gets
// 16x the steps, like the straight stairs), and the first step / ramp lip stays a 25 cm step-up, so a giant spiral is still
// walkable (capped at 2000 steps; past that the steps grow). Small scales keep the 1x step count (a miniature).
function spiralSpec(pr, steps, sc = [1, 1, 1]) {
  const sy = Math.max(1e-3, sc[1] || 1), up = Math.max(1, sy);
  const R = clamp(pr.radius ?? (steps ? 2.4 : 3.5), 1.5, 64), w = clamp(pr.width ?? (steps ? 1.6 : 2), 0.8, Math.min(16, 2 * R - 0.6));
  const turns = clamp(pr.turns ?? 1, 0.25, 40), climb = clamp(pr.climb ?? 4, 2.6, 64), th = steps ? 0.25 : 0.5;
  const total = Math.PI * 2 * turns; const nSteps = steps ? Math.max(4, Math.min(2000, Math.round((climb * turns * up) / 0.25))) : 0;
  const lip = 0.25 / up;
  const hRaw = (a) => lip + (climb * a) / (Math.PI * 2);
  const hAt = steps ? (a) => lip + Math.min(nSteps - 1, Math.floor((a / total) * nSteps)) * ((climb * turns) / nSteps) : hRaw;
  const f = (t, s) => { const a = total * t, rho = R + (s * w) / 2; const y = hAt(a); return [Math.cos(a) * rho, y, Math.sin(a) * rho, Math.max(0, y - (steps ? 0.25 : th))]; };
  return { R, w, turns, climb, th, total, hAt, f, core: Math.max(0.25, R - w / 2), steps, nSteps, lip };
}
function loopSpec(sz) {
  const [W, H, Dd] = sz; const R = H / 2 - 0.3; const lead = Dd / 2; const shift = W / 2 - 1.2; const pts = [];
  pts.push([-shift, 0.3, -lead]); pts.push([-shift, 0.3, -lead / 2]);
  const k = 24; for (let i = 0; i <= k; i++) { const a = (i / k) * Math.PI * 2; pts.push([-shift + (2 * shift * i) / k, 0.3 + R - R * Math.cos(a), R * Math.sin(a)]); }
  pts.push([shift, 0.3, lead / 2]); pts.push([shift, 0.3, lead]);
  const path = samplePath(pts, { smooth: true, spacing: 0.35, maxSamples: 600 });
  const frames = ribbonFrames(path, { width: 2.4 });
  return { path, frames, profile: 'track', width: 2.4, thick: 0.3, height: 0.5, closed: false, supports: 'none' };
}
const ringChain = (R, r, h, topFn, n) => { const out = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([Math.cos(a) * R, Math.sin(a) * R]); } return cylChain(out, r, { y0: 0, h, top: topFn }); };
function pillarSpecs(part,s,sc){
 const [,h,d]=s.size,pr=P(part);
 const n=clamp(Math.round(+pr.pillarCount||Math.max(2,d*sc[2]/2)),1,512);
 const r=Math.min(stepperR(s,sc),d*sc[2]*.47/n);
 return Array.from({length:n},(_,i)=>({
  x:(i%2?1:-1)*clamp(+pr.stagger||0,0,12)/sc[0],
  y:h*((pr.reverseClimb?n-i:i+1)/n),z:-d/2+d*(i+.5)/n,r
 }));
}
const stepperR = (s, sc) => Math.min(0.85, (s.size[0] * sc[0]) / 2 * 0.9);
// Each path through the editor, runtime and collision builder uses the same
// profile. Explicit tier counts are useful for intentional giant jump puzzles.
function pyramidTiers(part,h,sc){
 const v=Number(P(part).tiers);
 return v>0?clamp(Math.round(v),1,512):Math.max(4,Math.min(512,Math.ceil(h*sc[1]/(sc[1]>2?.31:.5))));
}
function terrainField(s,part,sc){
 if(s.id==='valley'){
   const floor=clamp(Number(P(part).lip??.15),0,1)/Math.max(1,sc[1]);
   return {...s.field,top:u=>floor+(1-floor)*Math.abs(u)};
 }
 if(s.id==='bullnose'){
   const blend=clamp((P(part).easing==null||P(part).easing==='auto'?Number(sc[1]>2):Number(P(part).easing)),0,1);
   if(blend)return {...s.field,top:(u,v)=>s.field.top(u,v)*(1-blend)+blend*Math.sin(t01(v)*Math.PI*.5)};
 }
 return s.field;
}
function shapeSettings(s){
 if(s.special==='steppers')return {
   pillarCount:{type:'number',label:'Pillars',min:0,max:512,step:1,default:0,tip:'Zero fits the count to the length.'},
   stagger:{type:'number',label:'Side step (m)',min:0,max:12,step:.1,default:0},
   reverseClimb:{type:'bool',label:'Descend instead',default:false}
 };
 if(s.special==='stepPyramid')return {tiers:{type:'number',label:'Tiers',min:0,max:512,step:1,default:0,tip:'Zero adds tiers as the pyramid grows. A fixed count creates larger jumps.'}};
 if(s.special==='stairs')return {riser:{type:'number',label:'Step height',min:.1,max:2,step:.05,default:s.stepH||.25,tip:'Approximate rise per step in metres. Taller steps can require jumping.'}};
 if(s.id==='valley')return {lip:{type:'number',label:'Centre lip',min:0,max:1,step:.05,default:.15,tip:'Height of the lowest edge in metres at normal size and larger.'}};
 if(s.id==='bullnose')return {easing:{type:'select',label:'Entrance',default:'auto',options:[{label:'Adapt to size',value:'auto'},{label:'Gentle',value:'1'},{label:'Quarter circle',value:'0'}]}};
 return {};
}
const stairCount = (sc, h, stepH = 0.25) => Math.max(2, Math.min(512, Math.round((h * sc[1]) / stepH)));

// mesh for a shape: returns {geo, top(x,z) local, radial} or an Object3D (custom)
function pillarField(part,s,offsets,kit,style){
  const sc=partScale(part),profile=pillarSpecs(part,s,sc);
  // A textured 20-sided pillar can need 160 triangles, including the
  // split between the soil lip and the body of the wall.
  if(profile.length*offsets.length*160<=TRI_BUDGET.max)return null;
  const parts=offsets.flatMap(([dx,base,dz])=>profile.map(({x,y,z,r})=>({x:dx+x,base,y,z:dz+z,r})));
  return new PillarField(parts,sc,kit.soilInfo(style));
}
function shapeGeometry(kit, s, part, sc) {
  const [w, h, d] = s.size; const res = Math.min(3, Math.max(1, Math.sqrt(Math.max(sc[0], sc[2]))));
  if (s.rounded != null) return { geo: roundedBoxGeo(kit, w, h, d, s.rounded, sc), top: h };
  if (s.lathe) return { geo: latheGeo(s.lathe.segs, w, h, d), top: h, radial: true };
  if (s.fields) {
    const geos = s.fields.map((f) => fieldGeo(f, w, h, d, res)); const pos = []; for (const g of geos) pos.push(...g.attributes.position.array);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return { geo: g, top: (x, z) => Math.max(...s.fields.map((f) => f.top(clamp((2 * x) / w, -1, 1), clamp((2 * z) / d, -1, 1)) * h)) };
  }
  if (s.field && !s.special) {
    const field=terrainField(s,part,sc);
    const fine=s.id==='boulder'&&Math.max(...sc)>2;
    let geo = fieldGeo(field, w, h, d, s.jag&&!fine ? 1 : res);
    if (s.jag) geo = jagged(geo, s.jag * Math.min(w, d) * (fine?.21:1));
    return { geo, top: (x, z) => clamp(field.top(clamp((2 * x) / w, -1, 1), clamp((2 * z) / d, -1, 1)), 0, 1) * h, radial: s.field.foot === 'circle' };
  }
  switch (s.special) {
    case 'quarterRound': return { geo: prismXZ(quarterPts(w, d), h), top: h };
    case 'cove': return { geo: prismXZ(covePts(w, d), h), top: h };
    case 'rampCorner': { // quarter cone rising away from the +X+Z corner... a curved slope that wraps an outside corner
      // A cone is linear from its apex to each point on the rim. A
      // fan keeps that profile, avoids a staircase along the curved lip
      // and preserves the flat remainder of the rectangular footprint.
      const n=2*Math.max(16,Math.min(128,Math.ceil(16*res)));
      const pos=[],x=-w/2,z=-d/2,peak=[x,h,z],base=[x,0,z],far=[-x,0,-z];
      let a=[-x,0,z];
      for(let i=1;i<=n;i++){
        const angle=i/n*Math.PI/2,b=[x+w*Math.cos(angle),0,z+d*Math.sin(angle)];
        pushTri(pos,peak,a,b,[0,1,0]);
        pushTri(pos,far,a,b,[0,1,0]);
        a=b;
      }
      pushTri(pos,base,[-x,0,z],peak,[0,0,-1]);
      pushTri(pos,base,[x,0,-z],peak,[-1,0,0]);
      pushTri(pos,base,[-x,0,z],far,[0,-1,0]);
      pushTri(pos,base,far,[x,0,-z],[0,-1,0]);
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.computeVertexNormals();
      return {geo,top:(x,z)=>clamp(1-Math.hypot(t01(2*x/w),t01(2*z/d)),0,1)*h};
    }
    case 'stepPyramid': { const n=pyramidTiers(part,h,sc);const pos = []; for (let k = 0; k < n; k++) { const fw = w * (1 - k * (.88/n)), fd = d * (1 - k * (.88/n)); const g = new THREE.BoxGeometry(fw, h / n, fd).toNonIndexed(); g.translate(0, (h / n) * (k + 0.5), 0); pos.push(...g.attributes.position.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return { geo: g, top: (x, z) => { let t = 0; for (let k = 0; k < n; k++) if (Math.abs(x) <= (w * (1 - k * (.88/n))) / 2 + 1e-3 && Math.abs(z) <= (d * (1 - k * (.88/n))) / 2 + 1e-3) t = (h / n) * (k + 1); return t; } }; }
    case 'torus': { const g = new THREE.TorusGeometry(1, 0.22, 12, 48); g.rotateX(Math.PI / 2); g.scale(w / 2.44, h / 0.44, d / 2.44); g.translate(0, h / 2, 0); return { geo: g, top: h, radial: true }; }
    case 'ringFloor': { const n = Math.round(48 * Math.min(2, res)); return { geo: prismXZ(circlePts(w / 2, n), h, [circlePts(0.55 * (w / 2), n).reverse()]), top: h, radial: true }; }
    case 'ringWall': { const n = Math.round(56 * Math.min(2, res)); return { geo: prismXZ(circlePts(w / 2, n), h, [circlePts(w / 2 - 0.6, n).reverse()]), top: h, radial: true }; }
    case 'windowWall': { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.closePath(); const hole = new THREE.Path(); hole.moveTo(-0.7, 1); hole.lineTo(-0.7, 2.2); hole.lineTo(0.7, 2.2); hole.lineTo(0.7, 1); hole.closePath(); sh.holes.push(hole); return { geo: extrudeXY(sh, d), top: h }; }
    case 'wallL': { const t = 0.5; return { geo: prismXZ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, -d / 2 + t], [-w / 2 + t, -d / 2 + t], [-w / 2 + t, d / 2], [-w / 2, d / 2]], h), top: h }; }
    case 'curvedWall': { const R = w - 0.25, t = 0.5; const n = segmentsFor((Math.PI / 2) * R * sc[0], 0.4, 12, Math.min(4000,sectionBudget(part)-12), 12); const geo = sweepGeo((tt, ss) => { const a = (Math.PI / 2) * tt, rho = R + (ss * t) / 2; return [-w / 2 + rho * Math.cos(a), h, -d / 2 + rho * Math.sin(a), 0]; }, n, 1, { scale: sc }); return { geo, top: h }; }
    case 'cliff': case 'cliffCorner': {
      const g = s.special === 'cliff' ? new THREE.BoxGeometry(w, h, d, Math.max(3, Math.min(64, Math.round(w * sc[0]))), Math.max(3, Math.min(64, Math.round(h * sc[1] / 1.2))), 2) : new THREE.CylinderGeometry(w / 2, w / 2, h, 14, Math.max(3, Math.min(96, Math.round(h * sc[1] / 1.2))), false, 0, Math.PI * 2); // crags ~1 m apart, capped (S3: 400k tris at max before)
      g.translate(0, h / 2, 0); const ni = g.toNonIndexed(); const p = ni.attributes.position; const key = (x, y, z) => `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`; const off = new Map();
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < 0.01 || y > h - 0.01) continue; const k = key(x, y, z); if (!off.has(k)) { const r = Math.sin(x * 3.1 + y * 5.7 + z * 2.3) * 43758.5; off.set(k, ((r - Math.floor(r)) - 0.5) * 0.35); } const o = off.get(k)/Math.max(1,sc[0],sc[2]); if (s.special === 'cliff') { if (z > d / 2 - 0.01) p.setZ(i, z + o * 1.4); else if (Math.abs(x) > w / 2 - 0.01) p.setX(i, x + Math.sign(x) * o); } else { const r = Math.hypot(x, z) || 1; p.setX(i, x + (x / r) * o); p.setZ(i, z + (z / r) * o); } }
      ni.computeVertexNormals(); return { geo: ni, top: h, radial: s.special !== 'cliff' };
    }
    case 'cross': case 'tee': case 'ell': {
      const rects = platformRects(s); const pos = [];
      for (const [cx, cz, rw, rd] of rects) { const g0 = roundedBoxGeo(kit, rw, h, rd, 0.08, sc); const g = g0.index ? g0.toNonIndexed() : g0; g.translate(cx, 0, cz); pos.push(...g.attributes.position.array); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.userData.worldBevel = true; // both arms came from roundedBoxGeo
      g.computeVertexNormals(); return { geo: g, top: h };
    }
    default: return null;
  }
}
function platformRects(s) {
  const [w, , d] = s.size; const a = 2; // arm width
  if (s.special === 'cross') return [[0, 0, w, a], [0, 0, a, d]];
  if (s.special === 'tee') return [[0, -d / 2 + a / 2, w, a], [0, a / 2, a, d - a]];
  return [[-w / 2 + a / 2, 0, a, d], [a / 2, d / 2 - a / 2, w - a, a]];
}

export function shapeMesh(kit, s, part, style = 'grass') {
  const sc = partScale(part); const m = kit.soilInfo(style);
  const [w, h, d] = s.size;
  const terr = (geo, top, extra = {}) => kit.terrain(geo, { top, scale: sc, topMat: m.top, sideMat: m.side, topTile: m.topTile, sideTile: m.sideTile, vTile: m.vTile, ...extra });
  if (s.special === 'spiral') {
    const sp = spiralSpec(P(part), s.steps, sc);
    // Reserve the core, wall and end faces before choosing the
    // tessellation of a run. Preserve at least four samples per step.
    const detail=sectionBudget(part),slices=s.steps ? 1 : 2;
    const n=segmentsFor(sp.total*(sp.R+sp.w/2)*sc[0],s.steps?.12:.4,12,
      Math.min(16000,Math.floor((detail-208)*12/(8+4*slices))),16);
    // V2-11: the walkway's inner edge sinks into the core pillar (by twice the pillar's facet sagitta), so the two curved
    // surfaces never coincide (they used to cross each other and shimmer, worst when scaled up and seen from afar)
    const coreSeg = Math.max(12, Math.min(48, Math.round(sp.core * 8)));
    const sink = Math.min(sp.w * 0.3, 2 * sp.core * (1 - Math.cos(Math.PI / coreSeg)) + 0.03 / Math.max(sc[0], sc[2]));
    const fIn = (t, ss) => { const r = sp.f(t, ss); if (ss > -1 + 1e-6) return r; const k = (sp.core - sink) / sp.core; return [r[0] * k, r[1], r[2] * k, r[3]]; };
    const geo = sweepGeo(fIn, s.steps ? Math.min(8000, Math.max(n, sp.nSteps * 4)) : n, s.steps?1:2, { vTile: m.vTile, sideTile: m.sideTile, topTile: m.topTile, scale: sc });
    const g = kit.group(new THREE.Mesh(geo, [m.top, m.side])); g.children[0].castShadow = g.children[0].receiveShadow = true;
    const coreH = sp.hAt(sp.total) + (s.steps ? 1.2 : 0.04 / Math.max(1e-3, sc[1])); // ramp: pillar top 4 cm proud of the last ramp top (no coplanar caps)
    const core = new THREE.CylinderGeometry(sp.core, sp.core, coreH, coreSeg).translate(0, coreH / 2, 0);
    const cm = kit.soilInfo(['grass', 'sand', 'snow', 'jungle', 'autumn', 'mud', 'dirt', 'candy'].includes(style) ? 'stone' : style);
    g.add(kit.terrain(core, { top: coreH, scale: sc, topMat: cm.top, sideMat: cm.side, topTile: cm.topTile, sideTile: cm.sideTile, vTile: cm.vTile, radialU: true }));
    return g;
  }
  if (s.special === 'loop') {
    const L = loopSpec(s.size); const { P: Pp } = L.path, { R, U, W } = L.frames;
    const geo = sweepProfileGeo(Pp, R, U, (i) => profileLoops('track', W[i], 0.3, 0.5), { scale: sc, topTile: m.topTile, sideTile: m.sideTile, vTile: m.vTile });
    const mesh = new THREE.Mesh(geo, [m.top, m.side]); mesh.castShadow = mesh.receiveShadow = true;
    return kit.group(mesh);
  }
  if (s.special === 'steppers') {
    const field=pillarField(part,s,[[0,0,0]],kit,style);
    if(field)return field;
    const g=kit.group();
    for(const {x,y,z,r} of pillarSpecs(part,s,sc)){
      const geo=new THREE.CylinderGeometry(1,1.05,y,20).translate(0,y/2,0);geo.scale(r/sc[0],1,r/sc[2]);
      g.add(kit.at(terr(geo,y,{radialU:'world'}),x,0,z));
    }
    return g;
  }
  if (s.special === 'stairs') {
    const n = stairCount(sc,h,clamp(+P(part).riser||s.stepH||.25,.1,2)); const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0);
    for (let i = 0; i < n; i++) { sh.lineTo(-d / 2 + (d * i) / n, (h * (i + 1)) / n); sh.lineTo(-d / 2 + (d * (i + 1)) / n, (h * (i + 1)) / n); }
    sh.lineTo(d / 2, 0); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); geo.rotateY(-Math.PI / 2); geo.translate(w / 2, 0, 0);
    return kit.group(terr(geo, (x, z) => (h * Math.min(n, Math.floor(((z + d / 2) / d) * n + 1e-6) + 1)) / n));
  }
  if (s.special === 'island') {
    const g = kit.group(); const top = lift(new THREE.CylinderGeometry(w / 2, w / 2 - 0.25, 0.7, 32), 0.7); top.translate(0, h - 0.7, 0);
    g.add(terr(top, h, { radialU: true }));
    const rock = new THREE.ConeGeometry(w / 2 - 0.25, h - 0.6, 10, 3); rock.rotateX(Math.PI); rock.translate(0, (h - 0.6) / 2, 0);
    let rk = kit.soilInfo(['grass', 'jungle', 'autumn', 'moss', 'sand', 'snow', 'mud', 'dirt'].includes(style) ? 'rock' : style);
    if (rk.side?.map?.userData?.soil) rk = kit.soilInfo('rock'); // a lip soil (franchise grass) is not a rock face: its 4 m texture would clamp
    g.add(kit.tiled(jagged(rock, 0.25, 3), rk.side, { scale: sc, tile: rk.sideTile ?? 1 }));
    return g;
  }
  const r = shapeGeometry(kit, s, part, sc); if (!r) return kit.group();
  return kit.group(terr(r.geo, stepTop(r.top, Math.max(w, d) * 0.004), r.radial ? { radialU: true } : {}));
}
// Side texture depth is measured from the field top above each vertex. On a sharp step (ledge, mesa rim) the lower
// vertices of the riser sit just past the crease where the top is already low, so the riser would read as lip/grass.
// Taking the highest top in a tiny neighbourhood makes risers start their soil band at the upper edge.
function stepTop(top, e) {
  if (typeof top !== 'function') return top;
  return (x, z) => Math.max(top(x, z), top(x + e, z), top(x - e, z), top(x, z + e), top(x, z - e));
}
const lift = (geo, h) => { geo.translate(0, h / 2, 0); return geo; };

export function shapeColliders(s, part) {
  const [w, h, d] = s.size; const sc = partScale(part);
  if (s.rounded != null) return [box(w, h, d)];
  if (s.lathe) return [cyl(Math.min(w, d) / 2 * (s.lathe.segs === 6 ? 0.93 : 0.97), h)];
  if (s.fields) return s.fields.map((f) => fieldCollider(f, w, h, d, {}, sc));
  if (s.field && !s.special) return [fieldCollider(terrainField(s,part,sc), w, h, d, s.id === 'quarter_pipe' ? { quarterPipe: true } : {}, sc)];
  switch (s.special) {
    case 'quarterRound': return quarterDiscBoxes(w, h, 10);
    case 'cove': return polyStrips(covePts(w, d), h, { strip: 0.2 });
    case 'rampCorner': return [surface(w, h, d, (u, v) => clamp(1 - Math.hypot(t01(u), t01(v)), 0, 1))];
    case 'stepPyramid': {
      const n=pyramidTiers(part,h,sc);
      if(n<=8)return Array.from({length:n},(_,k)=>box(w*(1-k*.88/n),h/n,d*(1-k*.88/n),[0,k*h/n,0]));
      // The surface is a stack of concentric rectangles. Query its top in
      // constant time even when hundreds of tiers overlap the same grid cell.
      return [surface(w,h,d,(u,v)=>Math.min(1,(1+Math.floor((1-Math.max(Math.abs(u),Math.abs(v)))*n/.88+1e-7))/n))];
    }
    case 'torus': { const R = w / 2 / 1.22, rr = (0.22 / 1.22) * (w / 2); return ringChain(R, rr, h, (x, z) => { const q = Math.hypot(x, z) - R; return h / 2 + (h / 2) * SQ(1 - (q / rr) ** 2); }, Math.max(16, Math.round((Math.PI * 2 * R) / (rr * 0.66)))); }
    case 'ringFloor': { const Ro = w / 2, Ri = 0.55 * Ro, R = (Ro + Ri) / 2, rr = (Ro - Ri) / 2; return ringChain(R, rr, h, null, Math.max(16, Math.round((Math.PI * 2 * R) / (rr * 0.66)))); }
    case 'ringWall': { const R = w / 2 - 0.3, rr = 0.3; return ringChain(R, rr, h, null, Math.max(24, Math.round((Math.PI * 2 * R) / (rr * 0.66)))); }
    case 'windowWall': return [box(w, 1, d), box(w, h - 2.2, d, [0, 2.2, 0]), box(w / 2 - 0.7, 1.2, d, [-(w / 4 + 0.35), 1, 0]), box(w / 2 - 0.7, 1.2, d, [w / 4 + 0.35, 1, 0])];
    case 'wallL': return [box(0.5, h, d, [-w / 2 + 0.25, 0, 0]), box(w - 0.5, h, 0.5, [0.25, 0, -d / 2 + 0.25])];
    case 'curvedWall': { const R = w - 0.25; const pts = []; const n = Math.max(6, Math.ceil(((Math.PI / 2) * R) / 0.2)); for (let i = 0; i <= n; i++) { const a = ((Math.PI / 2) * i) / n; pts.push([-w / 2 + R * Math.cos(a), -d / 2 + R * Math.sin(a)]); } return cylChain(pts, 0.25, { h }); }
    case 'cliff': return [box(w, h, d)];
    case 'cliffCorner': return [cyl(w / 2, h)];
    case 'cross': case 'tee': case 'ell': return platformRects(s).map(([cx, cz, rw, rd]) => box(rw, h, rd, [cx, 0, cz]));
    case 'island': return [cyl(w / 2, 0.7, [0, h - 0.7, 0]), cyl(w / 3, (h - 0.7) * 0.6, [0, (h - 0.7) * 0.4, 0]), cyl(w / 6, (h - 0.7) * 0.4, [0, 0, 0])];
    case 'stairs': { const n = stairCount(sc,h,clamp(+P(part).riser||s.stepH||.25,.1,2)); return Array.from({ length: n }, (_, i) => box(w, (h * (i + 1)) / n, d / n, [0, 0, -d / 2 + (d * (i + 0.5)) / n])); }
    case 'steppers': return pillarSpecs(part,s,sc).map(({x,y,z,r})=>cyl(r/Math.max(sc[0],sc[2]),y,[x,0,z]));
    case 'loop': {
      const {path:{P},frames:{R,U,W},profile,thick,height}=loopSpec(s.size);
      const out=[];
      let previous;
      for(let i=0;i<P.length;i++) {
        const pts=profileLoops(profile,W[i],thick,height)[0].pts;
        // Start the cap fan at a lower corner so it stays below both raised lips.
        const section=[pts.at(-1),...pts.slice(0,-1)].map(([l,y])=>P[i].map((v,j)=>v+R[i][j]*l+U[i][j]*y));
        if(previous) sweptSection(out,previous,section,{});
        previous=section;
      }
      return out;
    }
    case 'spiral': {
      const sp = spiralSpec(P(part), s.steps, sc); const r = sp.w / 2;
      const out = [{ shape: 'cyl', offset: [0, 0, 0], radius: sp.core, h: sp.hAt(sp.total) + (s.steps ? 1.2 : 0), flags: { solid: true } }];
      const len = sp.total * sp.R; const k = Math.max(2, Math.min(Math.ceil(len / (sp.w / 3)), Math.max(6000, Math.ceil(len / (sp.w * 0.9)))));
      const dA = ((r / Math.max(0.5, sp.core)) * sp.climb) / (Math.PI * 2) * 1.25 + 0.3;
      for (let i = 0; i <= k; i++) {
        const ac = (sp.total * i) / k; const x = Math.cos(ac) * sp.R, z = Math.sin(ac) * sp.R;
        const yc = sp.hAt(ac); const y0 = Math.max(0, yc - sp.th - dA), hh = yc + dA - y0;
        const aOf = (px, pz) => { let a = Math.atan2(pz, px); a = ac + Math.atan2(Math.sin(a - ac), Math.cos(a - ac)); return Math.min(sp.total, Math.max(0, a)); };
        out.push(...cylChain([[x, z]], r, { y0, h: hh, top: (px, pz) => sp.hAt(aOf(px, pz)), bottom: (px, pz) => Math.max(y0, sp.hAt(aOf(px, pz)) - sp.th) }));
      }
      return out;
    }
    default: return [box(w, h, d)];
  }
}
function shapeSize(s, part) {
  if (s.special === 'spiral') { const sp = spiralSpec(P(part), s.steps, partScale(part)); const dd = 2 * (sp.R + sp.w / 2); return [+dd.toFixed(2), +(sp.hAt(sp.total) + (s.steps ? 1.2 : 0.75)).toFixed(2), +dd.toFixed(2)]; }
  return s.size;
}
const spiralProps = (steps) => ({
  radius: numProp('Radius', steps ? 2.4 : 3.5, [1.5, 16], [1.5, 64], 0.5, 'Distance from the centre to the middle of the walkway (m)'),
  width: numProp('Width', steps ? 1.6 : 2, [0.8, 6], [0.8, 16], 0.5, 'Walkway width (m)'),
  turns: numProp('Turns', 1, [0.25, 10], [0.25, 40], 0.25, 'How many times it winds round (up to 40)'),
  climb: numProp('Climb per turn', 4, [2.6, 12], [2.6, 64], 0.5, 'Height gained by each full turn (m)'),
});

// the Style select: the def's styles, then every soil registered at runtime (kit.registerSoil: franchise soils), labelled (W4K)
function styleOptions(opts) {
  const extra = registeredSoils().filter((x) => !opts.includes(x.name));
  return extra.length ? [...opts, ...extra.map((x) => ({ value: x.name, label: x.label.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) }))] : opts;
}
export function makeShapeDefs({ prefix = 'shape_', style = 'grass', styles = ALL_STYLES, franchise, category = 'land', tier = 0, only = null } = {}) {
  const opts = styles.includes(style) ? styles : [style, ...styles];
  return SHAPES.filter((s) => !only || only.includes(s.id)).map((s) => {
    const def = {
      id: prefix + s.id, category, label: s.label, description: s.desc, size: [...s.size], scaleMode: s.scaleMode || 'xyz', tier,
      shape: s.id, shapeGroup: s.group, tags: ['shape', s.group.toLowerCase()],
      props: { ...shapeSettings(s), style: { type: 'select', label: 'Style', get options() { return styleOptions(opts); }, default: style, tip: 'Look of the shape: any shape works in any style' }, ...(s.special === 'spiral' ? spiralProps(s.steps) : {}) },
      buildMesh: (part, kit) => shapeMesh(kit, s, part, P(part).style ?? style),
      colliders: (part) => shapeColliders(s, part),
    };
    if(s.special==='steppers')def.buildSections=(p,offsets,k)=>pillarField(p,s,offsets,k,P(p).style??style);
    if(s.special==='steppers')def.sizeFor=part=>[s.size[0]+2*clamp(+P(part).stagger||0,0,12)/(part.scale?.[0]||1),s.size[1],s.size[2]];
    if (s.special === 'spiral') def.sizeFor = (part) => shapeSize(s, part);
    if (franchise) def.franchise = franchise;
    return def;
  });
}
