// One builder for every piece of land that is ground with a top and walls: blocks at any turn, slopes, hills and drawn outlines.
//
// A piece only says what shape it is (terrain/landShapes.js): its outline seen from above, how high its top is at each place, and what is
// inside it. This draws it in the Terrain Block's looks, with every detail at its own size in metres, and it looks at the land round it:
// where the ground carries on beyond an edge there is no lip of grass and no rounding there, so that the two read as one.
//
//   landMesh(piece, others, { sides, palette, seed }) -> Group, in the frame that all the pieces are given in (metres)
//     faces: which of its faces are grass, when it is not just the top: { top, bottom, side(nx, nz, x, z), thick: of the grass on a side },
//       from facesOf(piece, grass). (Grass all over, on land that stands by itself, is one round skin: gfx/groundSkin.js)
//     piece, others: placeLand(shape, pos, yaw) from landShapes.js
//
// Each piece draws only itself. Taking one away, or making it false, leaves the rest as they are but for their edges beside it. Where two
// tops lie at the same height over one another, both draw the same grass at the same place, so it does not matter which one is seen.
import * as THREE from 'three';
import { TERRAIN_BLOCK, terrainGrass, terrainEarth } from './terrainBlock.js';
import { placeAll } from '../terrain/landShapes.js';
import { cutFaces, cutNet } from '../terrain/hollow.js';
import { bentLand } from './bentLand.js';
import { pipeFill } from './pipeFill.js';
import { LEVEL, STEP, meldOf } from './landMeld.js';
import { keepModel } from './keepModels.js';
import { thinNet } from './thinNet.js';
import { bladesFor, bladeSeed } from './grassBlades.js';

const { K } = TERRAIN_BLOCK, SHADE = 0.62, IN = 0.2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)); // IN: how far a corner's middle lies inside it
// How thick a lip of grass is on ground so high (all: that much of it): the block's, and where the ground runs out it thins in an even bend
const thickAt = (most, all, bent) => { const k = bent ? 0.25 : 0, q = k ? Math.max(0, k - Math.abs(most - all)) / k : 0; return Math.max(0, Math.min(most, all) - q * q * k / 4); };
const SHUT = 0.32, FOLLOW = 0.5; // how far a lip goes on along the land beside it while it sinks into that
const REACH = 0.25; // (LEVEL, from landMeld.js: ground this little lower beside an edge still counts as carrying on)
const PAST = 0.12; // (how far a wall of grass goes on into other land)
const FLAT = 0.85 * IN / REACH; // (up to where the round corner of a wall in line with it is all but flat)
class Net {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  put(x, y, z, n, u, v, c) { this.p.push(x, y, z); const l = Math.hypot(...n) || 1; this.n.push(n[0] / l, n[1] / l, n[2] / l); this.t.push(u, v); this.c.push(c, c, c); return this.p.length / 3 - 1; }
  tri(a, b, c) { // the side that its normals point to is the front
    const P = this.p, N = this.n, e = [b, c].map((q) => [0, 1, 2].map((k) => P[q * 3 + k] - P[a * 3 + k])), x = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]];
    const s = x.reduce((m, v, k) => m + v * (N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k]), 0); if (Math.hypot(...x) < 1e-9) return; if (s >= 0) this.i.push(a, b, c); else this.i.push(a, c, b); }
  rows(A, B) { for (let k = 1; k < A.length; k++) { this.tri(A[k - 1], A[k], B[k]); this.tri(A[k - 1], B[k], B[k - 1]); } }
  mesh(mat) { if (!this.i.length) return null; thinNet(this); const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.t, 2)); g.setAttribute('color', f(this.c, 3));
    g.setAttribute('tbL', f(this.p, 3)); g.setAttribute('tbN', f(this.n, 3)); g.setIndex(this.i); g.userData.worldUV = true; g.computeBoundingBox(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
}

// The outline as places { x, z, nx, nz: the way out, y: the top there, free: it hangs over there }, corners rounded where both sides are free
// cuts: heights that the layers of the walls begin and end at. A top that rises gets a place wherever it passes one, so that layers end cleanly
// twin: another piece, that comes before this one, has its wall in the very same place there
// faces: with grass on more than the top each place also tells side: its wall is grass and shows. Where that meets a wall of earth the corner
//   stays square. over, on: other land stands on that wall, or carries it on below. foot: its foot is in other land. under: grass on the underside hangs over there
export function rimOf(piece, others, cuts = [], faces = null) {
  const side = faces?.side || (() => false);
  const near = others.filter((o) => Math.hypot(o.x - piece.x, o.z - piece.z) < o.far + piece.far + 0.5), goesOn = (x, z, nx, nz) => { const y = piece.brim(x, z), thin = y - piece.base < 0.04; return near.some((o) => o.inside(x + nx * 0.05, thin ? piece.base - 0.04 : y - LEVEL, z + nz * 0.05) || !thin && o.lawn && runsOn(o, x, y, z, nx, nz)); };
  // a slope that was pushed a little too far in under this edge, or that is so steep that it has fallen away 5 cm on
  const runsOn = (o, x, y, z, nx, nz) => { const X = x + nx * 0.05, Z = z + nz * 0.05; if (o.pipe || !o.inside(X, o.top(X, Z) - 0.002, Z) || o.top(X, Z) > y) return false; const [a, u, b] = o.normal(X, Z); return y - o.top(X, Z) <= LEVEL + Math.hypot(a, b) / Math.max(0.05, u) * STEP; }; // (thin: the foot of a slope, on ground or not)
  const P = piece.outline, n = P.length, edges = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z); return { a, b, l, tx: (b.x - a.x) / l, tz: (b.z - a.z) / l, nx: (b.z - a.z) / l, nz: -(b.x - a.x) / l }; });
  const at = (e, s) => ({ x: e.a.x + e.tx * s, z: e.a.z + e.tz * s }), state = (e, s) => { const p = at(e, clamp(s, 0.02, e.l - 0.02)), free = +!goesOn(p.x, p.z, e.nx, e.nz); const y = piece.brim(p.x, p.z), low = piece.base, twin = near.some((o) => o.ord < piece.ord && !o.pipe && Math.abs(o.plan(p.x, p.z)) < 0.004 && [low + 0.08, y - LEVEL].every((h) => o.inside(p.x - e.nx * 0.05, h, p.z - e.nz * 0.05))) ? 64 : 0;
    if (!faces || !near.length) return free | 8 | twin;
    const out = [p.x + e.nx * 0.05, p.z + e.nz * 0.05], within = [p.x - e.nx * 0.05, p.z - e.nz * 0.05], has = ([x, z], ...ys) => near.some((o) => !o.pipe && ys.every((h) => o.inside(x, h, z)));
    return free | twin | (!free && (y - low < 0.15 || has(out, low + 0.08, y - LEVEL) || near.some((o) => o.lawn && !o.pipe && o.inside(out[0], low + 0.08, out[1]) && runsOn(o, p.x, y, p.z, e.nx, e.nz))) && 2) | (has(within, y + 0.05) && 4) | (!has(out, low + LEVEL) && !has(within, low - 0.05) && 8) | (has(within, low - 0.05) && 16) | (has(out, low + LEVEL) && 32); };
  const out = [], put = (x, z, nx, nz, s) => out.push({ x, z, nx, nz, y: piece.brim(x, z), free: !!(s & 1), side: !(s & 2) && side(nx, nz, x, z), over: !!(s & 4), under: !!(s & 8), on: !!(s & 16), foot: !!(s & 32), twin: !!(s & 64) });
  edges.forEach((e, i) => {
    const prev = edges[(i + n - 1) % n], next = edges[(i + 1) % n], back = (p) => edges[(edges.indexOf(p) + n - 1) % n], after = (p) => edges[(edges.indexOf(p) + 1) % n], sharp = (p, q) => p.nx * q.nx + p.nz * q.nz < 0.9, inward = (p, q) => p.nx * q.tx + p.nz * q.tz < 0;
    const roundAt = (p, q) => side(p.nx, p.nz, q.a.x, q.a.z) === side(q.nx, q.nz, q.a.x, q.a.z) && sharp(p, q) && inward(p, q) && state(p, p.l) & 1 && state(q, 0) & 1 && Math.min(p.l, q.l) > IN * (sharp(back(p), p) || sharp(q, after(q)) ? 3 : 1.5);
    const cutOf = (p, q) => IN * Math.tan(Math.acos(clamp(p.nx * q.nx + p.nz * q.nz, -1, 1)) / 2), r0 = roundAt(prev, e), r1 = roundAt(e, next), from = r0 ? cutOf(prev, e) : 0, to = e.l - (r1 ? cutOf(e, next) : 0);
    const smooth = (p, q) => { const x = p.nx + q.nx, z = p.nz + q.nz, l = Math.hypot(x, z); return [x / l, z / l]; }; // a round outline: its sides share their normals
    // places along the edge: its ends, where the land beside it begins or ends (found by halving), and in between where the top bends
    const rise = Math.abs(piece.brim(e.a.x, e.a.z) - piece.brim(e.b.x, e.b.z)) > 0.02, high = (s) => { const p = at(e, s); return piece.brim(p.x, p.z); }, steps = Math.max(rise && piece.bends ? 32 : 1, Math.ceil((to - from) / 0.3)), marks = [[from, state(e, from)]];
    for (let k = 1; k <= steps; k++) { const s = from + (to - from) * k / steps, f = state(e, s), s0 = from + (to - from) * (k - 1) / steps, f0 = state(e, s0);
      if (rise) { const h0 = high(s0), h1 = high(s), up = h1 > h0; for (const c of cuts.filter((c) => (h0 - c) * (h1 - c) < 0).sort((p, q) => (up ? p - q : q - p))) { let a = s0, b = s; for (let q = 0; q < 14; q++) { const m = (a + b) / 2; if ((high(m) > c) === up) b = m; else a = m; } marks.push([(a + b) / 2, state(e, (a + b) / 2)]); } }
      if (f !== f0) { let a = s0, b = s; for (let q = 0; q < 12; q++) { const m = (a + b) / 2; if (state(e, m) === f0) a = m; else b = m; } marks.push([a, f0], [b, f]); marks.sort((p, q) => p[0] - q[0]); }
      if (k === steps || (piece.bends || piece.climbs) && k % 2 === 0) marks.push([s, f]); }
    marks.forEach(([s, free], k) => { const p = at(e, s); let nx = e.nx, nz = e.nz; if (k === 0 && !r0 && !sharp(prev, e)) [nx, nz] = smooth(prev, e); if (k === marks.length - 1 && !r1 && !sharp(e, next)) [nx, nz] = smooth(e, next); put(p.x, p.z, nx, nz, free); });
    if (r1) { const a = Math.atan2(e.nz, e.nx); let b = Math.atan2(next.nz, next.nx); while (b - a > Math.PI) b -= 2 * Math.PI; while (b - a < -Math.PI) b += 2 * Math.PI; const p = at(e, to), cx = p.x - e.nx * IN, cz = p.z - e.nz * IN; for (let q = 1; q < 5; q++) { const w = a + (b - a) * q / 5; put(cx + Math.cos(w) * IN, cz + Math.sin(w) * IN, Math.cos(w), Math.sin(w), state(e, e.l)); } }
  });
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return p.free !== q.free || p.side !== q.side || p.under !== q.under || p.over !== q.over || p.on !== q.on || p.twin !== q.twin || Math.hypot(p.x - q.x, p.z - q.z) > 1e-4 || p.nx * q.nx + p.nz * q.nz < 0.999; });
}

// Land that touches at any angle, as one model: a group for each piece, in the order they are given in.
//   list: [{ size: [w, h, d], pos, turn, shape, grass }] (grass: the names of its faces that are grass, left out for just the top. shape: { kind: 'slope' | 'hill', curve, dome }, left out for a block), in one frame, in metres. scale: of the piece that the model will hang in
export const landGroup = (list, opts = {}) => keepModel(JSON.stringify([list, opts]), () => makeGroup(list, opts));
function makeGroup(list, { scale = [1, 1, 1], peak = null, ...look } = {}) {
  const all = placeAll(list).map((p, i) => Object.assign(p, { ord: i })), high = peak ?? Math.max(...all.flatMap((p) => (p.pipe || p.lift ? [p.y ?? p.base] : p.outline.map((o) => p.brim(o.x, o.z))))), g = new THREE.Group(), s = new THREE.Matrix4().makeScale(...scale.map((v) => 1 / v));
  all.forEach((p, i) => { p.lawn = !p.pipe && (list[i].grass?.includes('top') ?? true); }); const meld = meldOf(all);
  all.forEach((p, i) => { const seed = list[i].seed ?? i, m = p.pipe ? pipeMesh(p, { ...look, seed }) : landMesh(p, all.filter((o) => o !== p), { ...look, faces: facesOf(p, list[i]), peak: p.lift ? null : high, seed, meld }); m.traverse((o) => { if (o.geometry) o.geometry.applyMatrix4(s); }); g.add(m); });
  g.userData.measured = { peak: high }; return g;
}
// What the names of its grass faces mean on a piece where it stands. null: just the top
export function facesOf(piece, { grass, size, shape }) {
  if (!grass || grass.join() === 'top') return null;
  const has = (f) => grass.includes(f), round = has('sides'), c = Math.cos(piece.turn), s = Math.sin(piece.turn), wide = shape?.kind === 'ring' ? Math.min(shape.band, size[0] / 2, size[2] / 2) : shape?.kind === 'path' ? shape.wide : shape?.kind === 'drawn' ? 2 * Math.sqrt(piece.area) / 4 : Math.min(size[0], size[2]);
  const side = (nx, nz, x, z) => { if (round) return true; const a = nx * c - nz * s, b = nx * s + nz * c, dx = x - piece.x, dz = z - piece.z, [u, v] = piece.shape.along ? piece.shape.along(a, b, dx * c - dz * s, dx * s + dz * c) : [a, b]; return has(Math.abs(u) > Math.abs(v) + 1e-6 ? (u > 0 ? 'right' : 'left') : v < 0 ? 'back' : 'front'); };
  return { top: has('top'), bottom: has('bottom'), side, thick: Math.min(K.capT, wide * 0.4) };
}
// A Pipe keeps its own model, and gets what fills the groove at its rims besides
function pipeMesh(p, { sides, palette, seed }) {
  const look = sides === 'v1' ? 'strata' : 'stepped', g = new THREE.Group(), M = new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, p.y, p.z);
  g.add(bentLand(p.round, { id: seed, scale: [1, 1, 1], props: { sides: look, $look: { palette } } })); if (p.fills.length) g.add(pipeFill(p, { sides: look, palette }));
  g.traverse((o) => { if (o.geometry) { o.geometry.applyMatrix4(M); const { position, normal, tbL, tbN } = o.geometry.attributes; if (tbL) { tbL.copyArray(position.array); tbN.copyArray(normal.array); } } }); return g;
}
export function landMesh(piece, others = [], { sides = 'v2', palette, seed = 0, peak = null, faces = null, meld = null } = {}) {
  const lawn = !faces || faces.top, onSide = faces?.side;
  // Land that climbs is drawn level, among land that lies as much lower as it climbs there, and then every corner is lifted
  const whole = piece, lift = piece.lift; if (lift) { piece = { ...piece.level, hollows: whole.hollows, climbs: true }; others = others.map((o) => ({ ...o, inside: (x, y, z) => o.inside(x, y + lift(x, z), z) })); }
  const raise = (net) => { if (!lift || net.up) return net; net.up = true; const { p: P, n: N } = net, e = 0.05; for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2], a = (lift(x + e, z) - lift(x - e, z)) / (2 * e), b = (lift(x, z + e) - lift(x, z - e)) / (2 * e); P[i + 1] += lift(x, z); const v = [N[i] - N[i + 1] * a, N[i + 1], N[i + 2] - N[i + 1] * b], l = Math.hypot(...v) || 1; N[i] = v[0] / l; N[i + 1] = v[1] / l; N[i + 2] = v[2] / l; } return net; };
  const g = new THREE.Group(), turf = terrainGrass(palette), earth = terrainEarth(palette), strata = sides === 'v1',
    high = peak ?? Math.max(...piece.outline.map((p) => piece.brim(p.x, p.z))), foot = piece.base, y1 = high - (lawn || others.length ? K.tuck : 0), layers = strata ? [{ from: 0, to: y1 - foot, inset: 0, mat: earth.strata() }] : earth.stepped(y1 - foot),
    level = (y) => { const h = y - foot; if (!lawn) return y + K.bodyBevel; return y + Math.min(K.capT, h * 4) - Math.min(K.tuck, K.capT * 0.35); }, // how high the top is where the wall under it ends at y
    cuts = [0.12, 0.25, 0.38, K.capT / 0.8, 0.68, 0.84].map((h) => foot + h).concat(layers.slice(1).flatMap((l) => [-1, 0, 1].map((q) => level(y1 - l.from + q * K.bodyBevel)))), loops = [rimOf(piece, others, cuts, faces), ...(piece.hole ? [rimOf({ ...piece, outline: piece.hole }, others, cuts, faces)] : [])], bevel = lawn ? K.capBevel : K.bodyBevel, tex = K.texM;
  const hollows = piece.hollows || [], add = (net, mat, grass) => { raise(net); if (grass && meld) meld(net, whole); const m = (hollows.length ? cutNet(net, hollows) : net).mesh(mat); if (m) g.add(m); return m; }, normal = (x, z) => piece.normal(x, z);
  const slab = faces?.thick ?? 0, into = lawn ? Math.min(slab * 0.8, K.capBevel - 0.01) : slab / 2; // into: up to where that grass is level with the lip on top
  // Where a wall of grass runs into other land it goes on in there a little, with its round edge, and only then does the top come out to the outline
  if (onSide) for (const rim of loops) for (let i = 0; i < rim.length; i++) { const p = rim[i], N = rim.length; if (!p.side || !p.free) continue; for (const way of [1, -1]) { const q = rim[(i + N + way) % N], next = rim[(i + N + 2 * way) % N]; if (q.free || q.side || Math.hypot(q.x - p.x, q.z - p.z) > 1e-3 || p.nx * q.nx + p.nz * q.nz < 0.99) continue;
    const d = way * Math.min(PAST, Math.hypot(next.x - q.x, next.z - q.z) / 2), x = p.x - p.nz * d, z = p.z + p.nx * d, y = piece.brim(x, z); if (Math.abs(d) < 0.01) continue; Object.assign(q, { x, z, y }); rim.splice(way > 0 ? i + 1 : i, 0, { ...p, x, z, y }); i++; if (way < 0) break; } }
  // Where a wall of earth meets a side of grass, it ends inside that grass
  if (onSide) for (const rim of loops) rim.forEach((p, i) => { if (p.side) return; for (const [q, way] of [[rim[(i + 1) % rim.length], -1], [rim[(i + rim.length - 1) % rim.length], 1]]) if (q.side && Math.hypot(q.x - p.x, q.z - p.z) < 1e-3) { const x = p.x - p.nz * way * into, z = p.z + p.nx * way * into; if (p.free) { p.x = x; p.z = z; p.y = piece.brim(x, z); } else p.earth = { x, z }; } }); // (the grass on top goes on there: the wall alone)
  // ---- the top: grass, or bare earth with a small round edge. A lip is as thick as the block's, less where the ground is thin
  const top = new Net(), capOf = (p) => thickAt(lawn ? K.capT : 2 * bevel, (p.y - piece.base) * (faces?.bottom ? 0.45 : 0.8), lawn && !piece.shape.even), shade = (up) => { const t = clamp((up + 1) / 1.6, 0, 1); return SHADE + (1 - SHADE) * t * t * (3 - 2 * t); };
  const rises = (p, far) => [0.02, 0.05, far].every((d) => others.some((o) => !o.pipe && o.inside(p.x + p.nx * d, p.y - 0.1, p.z + p.nz * d) && o.inside(p.x + p.nx * d, p.y + 0.1, p.z + p.nz * d))); // (a wall goes up from there, and is drawn a little further back than its shape)
  const beside = (p, d) => [-0.5, -0.2, 0.2, 0.5].some((e) => !others.some((o) => !o.pipe && o.inside(p.x + p.nx * d - p.nz * e, p.y + 0.1, p.z + p.nz * d + p.nx * e))); // (a ring's edge that runs into a wall slantwise: further out it would show in front of that wall)
  const within = (p, d) => others.some((o) => !o.pipe && o.inside(p.x + p.nx * d, p.y - LEVEL, p.z + p.nz * d)); // (a corner that only just reaches into other land must not come out of it again)
  const edge = lawn ? K.overhang - bevel : -bevel, wide = (p) => clamp(capOf(p) / 0.25, 0, 1), flat = (p) => (p.side && p.free && !p.over ? (lawn ? -K.capBevel * wide(p) : -slab / 2) : p.free ? edge * wide(p) : piece.hole && beside(p, 0.17) ? 0 : rises(p, 0.2) ? 0.17 : rises(p, 0.12) ? 0.1 : within(p, 0.04) ? 0.03 : 0), toe = (p) => (!p.free && !p.side ? 0.06 * clamp(1 - (p.y - piece.base) / 0.04, 0, 1) : 0) /* (none is left where the lip begins, or the edge would tear there) */,  browOf = (ring) => ring.map((p) => { const o = flat(p), x = p.x + p.nx * o, z = p.z + p.nz * o; return top.put(x, p.side ? piece.top(x, z) : p.y - toe(p), z, normal(p.x, p.z), x / tex, z / tex, 1); });
  const brows = loops.map((rim) => browOf([...rim, rim[0]])), brow = brows[0], rim = loops[0], N = rim.length, ring = [...rim, rim[0]];
  if (piece.hole) { // a ring: closed rows from its hole to its outline, sewn to the two edges
    const k = piece.bends, M = piece.outline.length, rows = [], round = (ids) => { // (in the order of the edge: where a lip begins two places lie across from each other, and by how far round they are they could change places and leave a slit)
      const list = ids.slice(0, -1).map((id) => ({ id, f: piece.around(top.p[id * 3], top.p[id * 3 + 2]) })), n = list.length; let on = 0; for (let i = 0; i < n; i++) { const d = list[(i + 1) % n].f - list[i].f; on += Math.sign(d - Math.round(d)); } if (on < 0) list.reverse();
      let first = 0; for (let i = 0; i < n; i++) if (list[i].f - list[(i + n - 1) % n].f < -0.5) first = i; const out = [...list.slice(first), ...list.slice(0, first)]; for (let i = 1; i < n; i++) out[i].f = Math.max(out[i].f, out[i - 1].f);
      return [{ id: out.at(-1).id, f: out.at(-1).f - 1 }, ...out, { id: out[0].id, f: out[0].f + 1 }]; };
    const clear = (t) => !onSide || [0, 1].every((e) => { const a = piece.across(0, t), b = piece.across(0, e); return Math.hypot(a.x - b.x, a.z - b.z) > (lawn ? K.capBevel : slab / 2) + 0.05; }); // (none between the edge of the top and the outline)
    for (let j = 1; j < k; j++) if (clear(piece.shape.spread(j / k))) rows.push(Array.from({ length: M + 1 }, (_, i) => { const { x, z } = piece.across(i / M, piece.shape.spread(j / k)); return top.put(x, piece.top(x, z), z, normal(x, z), x / tex, z / tex, 1); }));
    for (let j = 1; j < rows.length; j++) top.rows(rows[j - 1], rows[j]);
    for (const [edge, row] of [[brows[1], rows[0]], [brow, rows.at(-1)]]) { const A = round(edge), B = row.map((id, i) => ({ id, f: i / M })); let i = 0, j = 0; while (i + 1 < A.length && A[i + 1].f <= 1e-9) i++;
      // side: on which side of a line from a to b a place c lies. Where a lip begins the edge steps to the side, and seen from a place too far back on the row that would fold over
      const side = (a, b, c) => { const P = top.p, x = P[a * 3], z = P[a * 3 + 2]; return (P[b * 3] - x) * (P[c * 3 + 2] - z) - (P[b * 3 + 2] - z) * (P[c * 3] - x); }; let turn = 0; for (let k = 0, q = 0; k < M; k++) { while (q + 1 < A.length && A[q + 1].f <= B[k].f) q++; turn += Math.sign(side(B[k].id, B[k + 1].id, A[q].id)); }
      const more = () => i + 1 < A.length && A[i + 1].f <= 1 + 1e-9, step = (k) => side(A[i].id, A[i + 1].id, B[k].id) * turn < 1e-7, close = 1.5 / M; // (turn: B's own way round, so what goes on along the edge from there lies on the other side)
      while (j < M || more()) { let on = j < M && !(i + 1 < A.length && A[i + 1].f <= B[j + 1].f); // on: the next one is a place of the row
        if (j < M && i + 1 < A.length) { const now = step(j), then = step(j + 1); if (!on && !now && then && B[j + 1].f < A[i + 1].f + close) on = true; else if (on && more() && now && !then && A[i + 1].f < B[j + 1].f + close) on = false; }
        if (on) { top.tri(B[j].id, B[j + 1].id, A[i].id); j++; } else { top.tri(A[i].id, A[i + 1].id, B[j].id); i++; } } }
  } else if (piece.bends) { // a top that bends: rings from the middle out
    const { x: cx, z: cz } = piece, k = piece.bends, rows = []; for (let j = 0; j < k; j++) { const t = piece.shape.spread ? piece.shape.spread(j / k) : j / k; rows.push(ring.map((p) => { const x = cx + (p.x - cx) * t, z = cz + (p.z - cz) * t; return top.put(x, piece.top(x, z), z, normal(x, z), x / tex, z / tex, 1); })); } rows.push(brow); for (let j = 1; j <= k; j++) top.rows(rows[j - 1], rows[j]);
  } else { const xy = brow.slice(0, N).map((i) => new THREE.Vector2(top.p[i * 3], top.p[i * 3 + 2])); for (const [a, b, c] of fillOf(xy, [], rim.map((p) => new THREE.Vector2(p.x, p.z)))) top.tri(brow[a], brow[b], brow[c]);
    if (lift) shorten(top, (x, y, z) => top.put(x, y, z, [0, 1, 0], x / tex, z / tex, 1)); }
  // the lip, one stretch for each run of free edge: round over, down, and round under
  const profile = []; for (let q = 1; q <= 4; q++) { const a = q / 4 * Math.PI / 2; profile.push({ o: edge + Math.sin(a) * bevel, d: bevel * (1 - Math.cos(a)), up: Math.cos(a), out: Math.sin(a), low: 0, e: bevel * a }); }
  for (let q = 0; q <= 3; q++) { const a = q / 3 * Math.PI / 2; profile.push({ o: edge + Math.cos(a) * bevel, d: bevel * Math.sin(a) - bevel, up: -Math.sin(a), out: Math.cos(a), low: 1, e: bevel * (Math.PI / 2 + a) + K.capT - 2 * bevel }); } profile.push({ o: -0.12, d: 0, up: -1, out: 0, low: 1, e: 0.9 }); // (e: how far it is from the brow along the grass, so that the painting is stretched nowhere)
  if (!lawn) profile.length = 4; // (the wall goes straight on down from it)
  const lip = (p, q) => { const t = capOf(p), k = Math.min(1, t / (2 * bevel)), y = p.y - (q.low ? t + q.d * k : q.d * k), nt = normal(p.x, p.z), n = [nt[0] * Math.max(0, q.up) + p.nx * q.out, nt[1] * Math.max(0, q.up) + Math.min(0, q.up), nt[2] * Math.max(0, q.up) + p.nz * q.out], w = wide(p), x = p.x + p.nx * q.o * w, z = p.z + p.nz * q.o * w; return top.put(x, y, z, n, (p.x + p.nx * (edge * w + q.e * k)) / tex, (p.z + p.nz * (edge * w + q.e * k)) / tex, lawn ? shade(q.up) : STY.top); };
  // Where a lip runs into other land it goes on until that has covered all of it. Where that land falls away beside it (a ramp up to the edge) it
  // never is covered: there it bends down, or up, with the ground that goes on, until it lies just under the grass (or right behind the lip) of that.
  // So two lips in one line become one, and one that comes from the side sinks into the grass. With nothing to follow it ends in a round nose.
  // q: where the lip ends, way: 1 on along the outline, -1 back, ids: its last row
  const buried = (p) => [[edge, 0.004], [edge + bevel * 0.7, bevel * 0.3], [edge + bevel, bevel], [edge + bevel * 0.7, capOf(p) - bevel * 0.3]].every(([o, d]) => { const x = p.x + p.nx * o * wide(p), z = p.z + p.nz * o * wide(p); return others.some((h) => h.inside(x, p.y - d, z)); });
  const ground = (x, z, y) => { let t = null; for (const o of others) if (!o.pipe && o.lawn && o.plan(x, z) < K.overhang + 0.02) { const h = o.top(x, z); if (h - o.low(x, z) > 0.02 && Math.abs(h - y) < 1.2 && (t === null || h > t)) t = h; }
    for (const o of others) if (o.pipe && !o.loop && Math.hypot(x - o.x, z - o.z) < o.far && o.inside(x, y - 0.3, z) && !o.inside(x, y + 0.3, z)) { let a = y - 0.3, b = y + 0.3; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (o.inside(x, m, z)) a = m; else b = m; } if (t === null || a > t) t = a; } // (a Pipe's outside is a lawn too)
    return t; };
  // Where the edge of a lawn lies a little over the grass of a Pipe (joins.js lets the lawn go on there), it is turned down onto that grass. Bare it showed as a thin dark line
  const pipes = lawn ? others.filter((o) => o.pipe && !o.loop) : [], over = (x, z, y) => { for (const o of pipes) if (Math.hypot(x - o.x, z - o.z) < o.far && o.inside(x, y - 0.3, z) && !o.inside(x, y + 0.06, z)) { let a = y - 0.3, b = y + 0.06; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (o.inside(x, m, z)) a = m; else b = m; } return Math.min(a, y - 0.004); } return null; };
  if (pipes.length) for (const loop of loops) loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length]; if (p.free && q.free || p.side || q.side) return; const n = Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / 0.25)); let last = null;
    for (let k = 0; k <= n; k++) { const t = k / n, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, nx = p.nx + (q.nx - p.nx) * t, nz = p.nz + (q.nz - p.nz) * t, y = piece.brim(x, z), low = over(x, z, y); if (low === null) { last = null; continue; }
      const N = normal(x, z), o = 0.05 + (y - low), X = x + nx * o, Z = z + nz * o, to = over(X, Z, y) ?? low - o, now = [top.put(x - nx * 0.02, y + 0.001, z - nz * 0.02, N, x / tex, z / tex, 1), top.put(X, to - 0.02, Z, N, X / tex, Z / tex, 1)]; if (last) top.rows(last, now); last = now; } });
  const endLip = (q, way, ids) => {
    const tx = -q.nz * way, tz = q.nx * way, to = (s) => { const x = q.x + tx * s, z = q.z + tz * s; return { ...q, x, z, y: piece.brim(x, z) }; }, row = (p) => { const o = edge * wide(p), x = p.x + p.nx * o, z = p.z + p.nz * o; return [top.put(x, p.y, z, normal(p.x, p.z), x / tex, z / tex, 1), ...profile.map((v) => lip(p, v))]; };
    // at the foot of a steep slope it goes straight on down into the ground
    { const falls = (to(-0.1).y - q.y) / 0.1, under = falls > 0.5 ? ground(q.x + tx * 0.05, q.z + tz * 0.05, q.y) : null; if (under !== null && q.y > under - 0.02 && q.y - under < 0.35) { const e = to((q.y - under + 0.03) / falls); top.rows(ids, row({ ...e, y: under - 0.03 })); return; } }
    if (capOf(q) < 0.1) return; // it has run out by itself, as at the foot of a gentle one
    let s = 0, p = to(0); while (s < 0.6 && !buried(p) && piece.plan(p.x - p.nx * 0.03, p.z - p.nz * 0.03) < 0) p = to(s += 0.04);
    if (buried(p)) { if (buried(to(s + 0.16))) s += 0.16; /* (the wall it goes into is drawn a little further back than its shape) */ if (s) for (let k = 1, n = Math.ceil(s / 0.16), was = ids; k <= n; k++) { const next = row(to(s * k / n)); top.rows(was, next); was = next; } return; }
    const back = (p, d) => { const x = p.x - p.nx * d, z = p.z - p.nz * d; return top.put(x, p.y, z, normal(p.x, p.z), x / tex, z / tex, 1); }; // (it begins a little way in over its own top, or one looks in under that)
    const near = ground(q.x + tx * 0.05, q.z + tz * 0.05, q.y); let long = 0; if (near !== null && Math.abs(near - q.y) < 0.3) while (long < FOLLOW && (p = to(long + 0.05), ground(p.x, p.z, q.y) !== null)) long += 0.05;
    if (long > 0.15) { const n = 6;
      for (let k = 1, was = [back(q, 0.08), ...ids]; k <= n; k++) { const a = k / n, m = a * a * (3 - 2 * a), p = { ...to(long * a), y: q.y }, next = [back(p, 0.08), ...row(p)];
      for (const [r, v] of next.entries()) { const P = top.p, x = P[v * 3], z = P[v * 3 + 2], g = ground(x, z, q.y) ?? ground(p.x, p.z, q.y); P[v * 3] -= p.nx * 0.02 * m; P[v * 3 + 2] -= p.nz * 0.02 * m; P[v * 3 + 1] += m * (g - q.y + (r > 1 && profile[r - 2].low ? 0.02 : -0.02)); } top.rows(was, next); was = next; } return; }
    // beside a taller wall in the same line it goes on past the round corner of that, and ends on the flat of it
    { const a = to(IN * 1.3), wall = others.some((o) => !o.pipe && [0.1, 0.3].every((d) => o.inside(a.x - q.nx * d, q.y + 0.1, a.z - q.nz * d))); if (wall) { const e = to(IN * 0.55), next = row({ ...e, y: q.y }); top.rows([back(q, IN), ...ids], [back({ ...e, y: q.y }, IN), ...next]); q = { ...e, y: q.y }; ids = next; } }
    const t = capOf(q), k = Math.min(1, t / (2 * bevel)), w = wide(q), LONG = 1, nt = normal(q.x, q.z), mid = top.put(q.x, q.y, q.z, nt, q.x / tex, q.z / tex, 1); let was = ids;
    for (let j = 1; j <= 6; j++) { const a = j / 6 * Math.PI / 2, c = Math.cos(a), d = Math.sin(a), l = Math.hypot(c, d / LONG), nx = (q.nx * c + tx * d / LONG) / l, nz = (q.nz * c + tz * d / LONG) / l, next = [{ o: edge, d: 0, up: 1, out: 0, low: 0, e: 0 }, ...profile].map((v) => { const o = Math.max(0, v.o) * w, into = 0.1 * d - Math.min(0, v.o) /* (its back stands in the wall, which is drawn a little further back than its shape) */, x = q.x + (q.nx * c + tx * d * LONG) * o - q.nx * into, z = q.z + (q.nz * c + tz * d * LONG) * o - q.nz * into, up = Math.max(0, v.up), e = (edge * w + v.e * k);
      return top.put(x, q.y - (v.low ? t + v.d * k : v.d * k), z, [nt[0] * up + nx * v.out, nt[1] * up + Math.min(0, v.up), nt[2] * up + nz * v.out], (q.x + (q.nx * c + tx * d * LONG) * e) / tex, (q.z + (q.nz * c + tz * d * LONG) * e) / tex, shade(v.up)); }); top.rows(was, next); top.tri(mid, was[0], next[0]); was = next; } };
  loops.forEach((rim, l) => { const ring = [...rim, rim[0]], brow = brows[l], N = rim.length; let was = null; ring.forEach((p, i) => { const run = p.free && !p.side ? [brow[i], ...profile.map((q) => lip(p, q))] : null; if (run && was) top.rows(was, run); // (an end of bare earth is closed, for where it does not run into other land)
    const beside = run ? rim[(i + N - 1) % N] : p; // (nor is it where it ends inside the grass of a side)
    if ((run && !was && !(i === 0 && rim[N - 1].free) || !run && was) && !(beside.side && beside.y - piece.base > 0.3)) { const e = run || was, q = run ? p : ring[i - 1], s = run ? -1 : 1; if (lawn) { endLip(q, s, e); was = run; return; } const n = [-q.nz * s, 0, q.nx * s], ids = e.map((v) => top.put(top.p[v * 3], top.p[v * 3 + 1], top.p[v * 3 + 2], n, top.t[v * 2], top.t[v * 2 + 1], 0.8)); for (let k = 2; k < ids.length; k++) top.tri(ids[0], ids[k - 1], ids[k]); }
    was = run; }); });
  if (lawn) add(top, piece.bends || piece.steep || lift || faces ? turf.wrapped() : turf.top, true);
  else { for (let i = 0; i < top.p.length / 3; i++) { top.t[i * 2] = (top.p[i * 3] + top.p[i * 3 + 2]) / tex; top.t[i * 2 + 1] = strata ? 0.37 : 0; top.c.fill(STY.top); } add(top, layers[0].mat); }
  if (onSide) add(sideGrass(piece, loops, slab, normal, lawn), turf.wrapped(), lawn);
  if (faces?.bottom) add(underGrass(piece, loops, shade, !!lift), turf.wrapped());
  // ---- earth: walls down from under the grass, but for the stretches that other land hides from top to bottom
  const hidden = (p) => !p.free && (p.y - piece.base < 0.15 || others.some((o) => !o.pipe && /* (its bare faces lie a little deeper than its shape) */ o.inside(p.x + p.nx * 0.05, piece.base + 0.08, p.z + p.nz * 0.05) && o.inside(p.x + p.nx * 0.05, p.y - LEVEL, p.z + p.nz * 0.05)));
  const thin = (p) => clamp((p.y - piece.base) / 0.25, 0, 1); // where the ground runs out to nothing, its layers do too
  const nets = new Map(); let last = null;
  for (const rim of loops) {
  const ring = [...rim, rim[0]], N = rim.length, wall = [], covered = [];
  // where a wall runs into other land it goes on inside it a little, because the layers there may lie further back. There it turns in and shuts
  // the slit between the two: where they only touch, both lie back a little, and one looked in between them and out at the sky
  // where the grass is rounded into other grass its edge bends between two places too, and the earth has to stay under it all the way
  const low = (p) => (p.sunk ??= meld.drop(whole, p.x, p.z)), close = !lawn || !meld ? ring : ring.flatMap((p, i) => { const q = ring[i + 1]; if (!q || p.free !== q.free || p.side !== q.side || Math.min(p.y, q.y) - piece.base > 1.2) return [p]; const l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.min(12, Math.ceil(l / 0.12)), more = [];
    for (let k = 1; k < n; k++) { const mix = (a) => p[a] + (q[a] - p[a]) * k / n; more.push({ ...p, x: mix('x'), z: mix('z'), nx: mix('nx'), nz: mix('nz'), y: mix('y'), sunk: undefined }); } return more.some((m) => low(m) > 0.004) ? [p, ...more] : [p]; });
  let shut = false; close.forEach((p, i) => {
    const h = p.side || hidden(p), cap = (k) => { const a = on(k), y = [piece.base + 0.08, p.y - LEVEL]; if (!others.some((o) => !o.pipe && [0.05, SHUT].every((d) => y.every((h) => o.inside(a.x + p.nx * d, h, a.z + p.nz * d))))) return []; const n = [p.nz * k, -p.nx * k], b = { ...a, cap: n, x: a.x + p.nx * SHUT, z: a.z + p.nz * SHUT }; return k > 0 ? [{ ...a, cap: n }, b] : [{ ...b, stop: true }, { ...a, cap: n }]; }, inner = (q) => !q.side && hidden(q), deep = p.y - piece.base > 0.2, on = (k, much = 1, level = false) => { const at = (h) => [p.x - p.nz * k * h + p.nx * 0.05, p.z + p.nx * k * h + p.nz * 0.05], [u, v] = at(REACH), flush = level || others.some((o) => !o.pipe && o.inside(u, p.y - LEVEL, v)) ? 0 : 0.03, x = p.x - p.nz * k * REACH * much, z = p.z + p.nx * k * REACH * much; return { ...p, earth: null, x: x - p.nx * flush, z: z - p.nz * flush }; } /* (flush: with a wall in the same plane it goes on behind that, or the two would flicker) */, // a taller wall in line with it that has its round corner right there: level with it up to where that is flat, so that the two are one wall
      corner = (k) => { const at = (h, o, up = -LEVEL) => [p.x - p.nz * k * h + p.nx * o, p.y + up, p.z + p.nx * k * h + p.nz * o]; return others.some((o) => !o.pipe && o.inside(...at(0.03, -0.03)) && o.inside(...at(REACH, -0.03)) && o.inside(...at(REACH, -0.03, 0.3)) && !o.inside(...at(REACH, 0.03)) && !o.inside(...at(-0.03, -0.03))); }, put = (q, c) => { wall.push(q.earth ? { ...q, ...q.earth } : q.twin ? { ...q, x: q.x - q.nx * 0.03, z: q.z - q.nz * 0.03 } : q); covered.push(c); };
    if (deep && !h && i && inner(close[i - 1])) { for (const c of cap(-1)) put(c, false); put(on(-1), true); if (corner(-1)) { put(on(-1, FLAT), false); put(on(-1, FLAT, true), false); } else put(on(-1, 0), false); } put(shut && h ? { ...p, stop: true } : p, h); shut = false; if (deep && !h && i < close.length - 1 && inner(close[i + 1])) { if (corner(1)) { put(on(1, FLAT, true), false); put(on(1, FLAT), false); } else put(on(1, 0), false); put(on(1), true); for (const c of cap(1)) { put(c, false); shut = true; } }
  });
  // A corner that stays square (where it is rounded its places lie apart): the layer that lies back has its corner where the two walls lie, or a sliver of
  // it stuck out of the wall there. Where other land carries one of the two on, that one goes on up to it, and the other begins behind it
  const meet = wall.map((p, i) => { if (p.cap || p.side || p.twin) return null; for (const k of [-1, 1]) { const q = wall[i + k] || wall[k < 0 ? wall.length - 2 : 1]; /* (the last place is the first one again) */ if (!q || q.cap || q.side || q.twin || Math.abs(q.x - p.x) + Math.abs(q.z - p.z) > 1e-4) continue; const t = p.nx * q.nx + p.nz * q.nz; if (Math.abs(t) < 0.9) return { q, t }; } return null; });
  const goes = (p, q, y) => others.some((o) => !o.pipe && (lift || y > o.base) && o.inside(p.x - p.nx * 0.05 + q.nx * 0.05, y, p.z - p.nz * 0.05 + q.nz * 0.05)), ends = meet.some(Boolean) ? [...new Set(others.filter((o) => wall.some((p, i) => meet[i] && goes(p, meet[i].q, o.base + 0.05) && o.base > piece.base + 0.05)).map((o) => o.base))] : [];
  const setIn = (p, i, d, y) => { const m = meet[i]; if (!m || !d) return [p.x - p.nx * d, p.z - p.nz * d]; if (goes(p, m.q, y)) return [p.x - p.nx * d, p.z - p.nz * d]; if (goes(m.q, p, y)) return [p.x - m.q.nx * d, p.z - m.q.nz * d]; const k = d / (1 + m.t); return [p.x - (p.nx + m.q.nx) * k, p.z - (p.nz + m.q.nz) * k]; };
  let along = 0; const run = wall.map((p, i) => { if (i) along += Math.hypot(p.x - wall[i - 1].x, p.z - wall[i - 1].z); return along; });
  layers.forEach((l, j) => {
    if (!nets.has(l.mat)) nets.set(l.mat, new Net()); const net = nets.get(l.mat), b = K.bodyBevel, hi = y1 - l.from, lo = y1 - l.to, rows = [], back = j && l.inset > last; // back: it lies further in than the layer above, whose underside shows there
    if (back) rows.push([hi + 0.03, last + 0.01, 0], [hi, last, -1], [hi, l.inset, -1], [hi, l.inset, 0]); else if (j) rows.push([hi, last, 1]); else rows.push([high + 9, l.inset, 0]);
    if (j && !back) for (const a of [0.15, 0.5, 1]) rows.push([hi - b * (1 - Math.cos(a * Math.PI / 2)), l.inset + b * (1 - Math.sin(a * Math.PI / 2)), Math.cos(a * Math.PI / 2)]);
    if (j < layers.length - 1) for (const a of [1, 0.5, 0.15]) rows.push([lo + b * (1 - Math.cos(a * Math.PI / 2)), l.inset + b * (1 - Math.sin(a * Math.PI / 2)), -Math.cos(a * Math.PI / 2)]); else rows.push([lo, l.inset, 0]); last = rows.at(-1)[1]; if (j < layers.length - 1) { rows.push([lo, last, -1]); if (layers[j + 1].inset <= last) rows.push([lo - 0.03, last + 0.01, 0]); } // (3 cm more behind the layer beside it, or the sky shows in the seam)
    // under a lip the wall is in its shade, half a metre down
    const drop = rows.flatMap((r, k) => { const s = rows[k + 1]; if (!s || r[0] - s[0] < 0.8) return [r]; const parts = Math.ceil(Math.min(r[0], high) - s[0]); return [r, ...Array.from({ length: Math.max(0, parts * 2 - 1) }, (_, q) => [Math.min(r[0], high) - (q + 1) / 2, r[1], 0]).filter((t) => t[0] > s[0] + 0.2 && t[0] < hi - 0.2)]; });
    for (const y of ends.flatMap((e) => [e + 0.001, e - 0.001])) { const k = drop.findIndex((r, q) => drop[q + 1] && r[0] > y && drop[q + 1][0] < y); if (k >= 0) { const [r, n] = [drop[k], drop[k + 1]], t = (r[0] - y) / (r[0] - n[0]); drop.splice(k + 1, 0, [y, r[1] + (n[1] - r[1]) * t, r[2] + (n[2] - r[2]) * t]); } } // (land beside it that ends there)
    const sunk = wall.map((p) => (lawn && meld ? low(p) : 0)), ids = drop.map(([y, inset, up]) => wall.map((p, i) => { const under = p.y - sunk[i] - (lawn ? capOf(p) : capOf(p) / 2 - 0.01), Y = Math.max(piece.base, Math.min(y, under + (lawn ? Math.min(K.tuck, capOf(p) * 0.35) : 0))), dark = p.free && lawn ? clamp((under - Y) / 0.5, 0, 1) : 1, low = STY.bottom + (STY.top - STY.bottom) * clamp((Y - piece.base) / Math.max(0.1, high - piece.base), 0, 1);
      const [X, Z] = setIn(p, i, inset * thin(p), Y); return net.put(X, Y, Z, [(p.cap || [p.nx])[0], up, p.cap ? p.cap[1] : p.nz], run[i] / tex, (Y - piece.base) / (strata ? K.bandM : tex), low * (0.62 + 0.38 * dark)); }));
    for (let r = 1; r < ids.length; r++) for (let i = 1; i < wall.length; i++) if (!(covered[i] && covered[i - 1]) && !wall[i].stop && !wall[i].side && !wall[i - 1].side) { net.tri(ids[r - 1][i - 1], ids[r - 1][i], ids[r][i]); net.tri(ids[r - 1][i - 1], ids[r][i], ids[r][i - 1]); }
  });
  }
  for (const [mat, net] of nets) add(net, mat);
  // (next to other land it runs on into that, further where that reaches deeper: its walls lie back a little, and from below one looked up between the two at the sky)
  // ---- and closed underneath, cut flat, where the walls end. Lying on other land it dips into that, or the two would flicker
  { const net = new Net(), y = piece.base, mat = layers.at(-1)?.mat || earth.stepped(1)[0].mat,
    beside = (p, h, along = 0) => others.some((o) => !o.pipe && o.inside(p.x + p.nx * 0.05 - p.nz * along, y + h, p.z + p.nz * 0.05 + p.nx * along)),
    // Where two bases are level, extend the underside only along a shared edge. A single corner
    // inside another piece can otherwise pull a whole strip of the floor out past a sloping wall.
    shared = (p) => beside(p, 0.08) && (beside(p, -0.05) || (beside(p, 0.08, -0.05) && beside(p, 0.08, 0.05))),
    within = (p) => !p.side && ((!!faces && hidden(p)) || (p.y - y > 0.2 && shared(p))),
    inside = (p) => (p.side ? into : within(p) ? (beside(p, -0.2) ? -0.2 : -0.03) : last * thin(p)), bare = (p) => !p.side && !within(p), lies = (p) => { const k = 0.05 / (Math.hypot(piece.x - p.x, piece.z - p.z) || 1); return others.some((o) => o.inside(p.x + (piece.x - p.x) * k, y - 0.05, p.z + (piece.z - p.z) * k)); } /* (not where it only touches that: a corner that dipped alone left a slit beside it) */, ends = (rim, i) => (!rim[i].side ? 0 : bare(rim[(i + 1) % rim.length]) ? -last : bare(rim[(i + rim.length - 1) % rim.length]) ? last : 0), // (where grass on a side ends, it stays in behind the wall of earth there)
    flat = loops.map((rim) => rim.map((p, i) => { const on = ends(rim, i); return { x: p.x - p.nx * inside(p) - p.nz * on, z: p.z - p.nz * inside(p) + p.nx * on, y: p.y, side: p.side }; })), [xy, ...holes] = flat.map((l) => l.map((p) => new THREE.Vector2(p.x, p.z))), ids = flat.flat().map((p) => net.put(p.x, p.side || faces?.bottom ? y + 0.03 * clamp(p.y - y, 0, 1) : lies(p) ? y - 0.04 : y, p.z, [0, -1, 0], 0.37, 0.37, STY.bottom)); for (const [a, b, c] of fillOf(xy, holes, loops[0].map((p) => new THREE.Vector2(p.x, p.z)))) net.tri(ids[a], ids[b], ids[c]); if (lift) shorten(net, (x, y, z) => net.put(x, y, z, [0, -1, 0], 0.37, 0.37, STY.bottom)); add(net, mat); }
  // ---- where a Pipe has hollowed it out and no wall of the Pipe hides the cut: bare earth
  const own = Math.max(...piece.outline.map((p) => piece.brim(p.x, p.z))), skin = { out: (y, top) => { const t = top - y, cap = thickAt(K.capT, (top - foot) * 0.8, lawn && !piece.shape.even), b = Math.min(bevel, cap / 2); if (t < cap && b > 0.01) { const r = Math.max(0, b - t, t - cap + b); return clamp(cap / 0.25, 0, 1) * (edge + Math.sqrt(Math.max(0, b * b - r * r)) * bevel / b); }
    const l = layers.find((q) => y > y1 - q.to) || layers.at(-1); return -(l ? l.inset : 0) * clamp((top - foot) / 0.25, 0, 1); }, at: [...layers.map((l) => y1 - l.from), ...[0.05, 0.15, 0.3, 0.5, 0.75, 1].flatMap((q) => [own - bevel * q, own - K.capT + bevel * q]), own - K.capT] };
  for (const h of hollows) { const net = new Net(), mat = strata ? layers[0].mat : earth.stepped(2)[0].mat; // (the Pipe's own earth)
    net.up = true; cutFaces(net, h, whole, (p, n, along) => { const flat = Math.abs(n[1]) > 0.5; return net.put(p.x, p.y, p.z, n, flat ? 0.37 : along / tex, flat ? 0.37 : (p.y - piece.base) / (strata ? K.bandM : tex), 0.95); }, skin); // (as light as the Pipe's own earth)

    const rest = hollows.filter((o) => o !== h), m = (rest.length ? cutNet(net, rest) : net).mesh(mat); if (m) g.add(m); }
  if (!lawn) return g;
  // ---- the odd blade of grass, not where other land lies over it
  const area = piece.area, blades = bladesFor([{ area, sample: (R) => { for (let i = 0; i < 400; i++) { const x = piece.x + (R() * 2 - 1) * piece.far, z = piece.z + (R() * 2 - 1) * piece.far; if (piece.plan(x, z) < -0.3) return { p: [x, whole.top(x, z), z], n: whole.normal(x, z) }; } return null; } }], { grass: turf, seed: bladeSeed(seed) % 8, keep: (p) => !others.some((o) => o.inside(p[0], p[1] + 0.05 - (lift ? lift(p[0], p[2]) : 0), p[2])) && !hollows.some((h) => { const r = h.reach(p[0], p[2]); return r && p[1] > r[0] && p[1] < r[1]; }) });
  if (blades) g.add(blades); return g;
}
// Grass on the walls that have it: a slab as thick as the lip on top, level with the wall. Over grass it goes on round the edge, and where a wall
// of earth begins it hangs over that a little, as the lip does.
function sideGrass(piece, loops, thick, normal, lawn) {
  const net = new Net(), b = K.capBevel, cut = [0, 0.25, 0.5, 0.75, 1].map((q) => q * Math.PI / 2);
  // straight through it: [out, up], from the inside of its top, over the front, to the inside of its foot. less: rounded off by so much at an end
  const column = (p, less, on, turn, tx, tz) => { const H = p.y - piece.base, k = clamp(H / (2 * b + 0.05), 0, 1), r = Math.max(0, b * k - less), sharp = !p.free || p.over, rt = sharp ? 0 : r, rf = p.on ? 0 : r, nt = normal(p.x, p.z), high = p.y + (lawn || sharp ? 0 : 0.04 * k), hi = high - less * k, lo = p.on ? piece.base - 0.02 : piece.base + less * k + (p.foot ? Math.min(0.04, H / 4) : 0) /* (standing on other land it goes straight down into it) */, deep = piece.top(p.x - p.nx * thick, p.z - p.nz * thick) + (lawn ? -0.15 : 0.04 * k) - less * k, rise = (o) => piece.top(p.x + p.nx * o, p.z + p.nz * o) - p.y, out = [1, 0.75, 0.5].filter((q) => q === 1 || (!lawn && thick * q > b)).map((q) => [-thick * q, Math.max(lo, q === 1 ? deep : hi + rise(-thick * q)), 0, 1]); // (beside bare earth it stands a little higher than that)
    for (const a of cut) { const o = -less - rt + Math.sin(a) * rt; out.push([o, hi - rt + Math.cos(a) * rt + rise(o), Math.sin(a), Math.cos(a)]); } for (const a of cut) out.push([-less - rf + Math.cos(a) * rf, lo + rf - Math.sin(a) * rf, Math.cos(a), -Math.sin(a)]); out.push([-thick, lo, 0, -1], [-thick, lo, -1, 0], [-thick, Math.max(lo, deep), -1, 0]);
    const c = Math.cos(turn), s = Math.sin(turn); return out.map(([o, y, no, nu]) => { const up = Math.max(0, nu), n = [(p.nx * no + nt[0] * up) * c + tx * s, (nu < 0 ? nu : nt[1] * nu) * c, (p.nz * no + nt[2] * up) * c + tz * s]; return net.put(p.x + p.nx * o + tx * on, y, p.z + p.nz * o + tz * on, n, 0, 0, nu < 0 ? 1 + nu * (1 - SHADE) : 1); }); };
  for (const rim of loops) { const N = rim.length, first = rim.findIndex((p, i) => p.side && !rim[(i + N - 1) % N].side), all = first < 0; if (all && !rim[0].side) continue; let run = null;
    const end = (p, way, q) => { if (p.y - piece.base < 0.1) return []; if (!q.free && Math.hypot(q.x - p.x, q.z - p.z) < 1e-3) return [column(p, 0, 0.12, 0, -p.nz * way, p.nx * way)]; /* (other land begins there: straight on into it) */ const tx = -p.nz * way, tz = p.nx * way, cols = [0, 0.3, 0.6, 0.85, 1].map((q) => { const a = q * Math.PI / 2; return column(p, b * (1 - Math.cos(a)) * 0.98, K.overhang - b + b * Math.sin(a), a, tx, tz); }), last = cols.at(-1).map((v) => net.put(net.p[v * 3], net.p[v * 3 + 1], net.p[v * 3 + 2], [tx, 0, tz], 0, 0, 1)); for (let k = 2; k < last.length; k++) net.tri(last[0], last[k - 1], last[k]); return cols; };
    const sew = (cols) => { for (const c of cols) { if (run) net.rows(run, c); run = c; } };
    for (let k = 0; k <= (all ? N : N - 1); k++) { const p = rim[(k + Math.max(0, first)) % N]; if (!p.side) { run = null; continue; } if (!all && !run) sew(end(p, -1, rim[(k + Math.max(0, first) + N - 1) % N]).reverse()); sew([column(p, 0, 0, 0, 0, 0)]); if (!all && !rim[(k + first + 1) % N].side) { sew(end(p, 1, rim[(k + first + 1) % N])); run = null; } } }
  return net;
}
// The triangles that fill an outline (xy, a list of Vector2, and holes in it). The usual way to find them can cut a corner right across the open where
// two places of the outline lie almost on one another, on one computer and not on the next. So it is measured, and tried again from other places
// round the outline (and on the outline that was meant: guide, the same places before they were moved in or out) until nothing sticks out.
const areaOf = (c) => { let s = 0; for (let i = 0, j = c.length - 1; i < c.length; j = i++) s += c[j].x * c[i].y - c[i].x * c[j].y; return Math.abs(s / 2); };
export function fillOf(xy, holes = [], guide = null) {
  const n = xy.length, all = [xy, ...holes].flat(), want = areaOf(xy) - holes.reduce((a, h) => a + areaOf(h), 0); let best = null, least = Infinity;
  for (const from of [xy, ...(guide ? [guide] : [])]) for (const turn of [0, 0.23, 0.41, 0.62, 0.83]) {
    const k = Math.floor(n * turn), at = (i) => (i < n ? (i + k) % n : i), list = THREE.ShapeUtils.triangulateShape(xy.map((_, i) => from[(i + k) % n].clone()), holes.map((h) => h.map((v) => v.clone()))).map((t) => t.map(at));
    const off = Math.abs(list.reduce((a, t) => a + areaOf(t.map((i) => all[i])), 0) - want); if (off < least - 1e-6) { least = off; best = list; } if (off < 0.002 + want * 1e-5) return best;
  }
  return best;
}
// Cuts a flat net up so that it can bend with a climb: no side of a triangle stays long. (Sides that two share are cut at the same place)
function shorten(net, put) {
  const P = net.p, cut = new Map(), long = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]), mid = (a, b, k) => (P[a * 3 + k] + P[b * 3 + k]) / 2;
  const half = (a, b) => { const k = a < b ? a + ' ' + b : b + ' ' + a; let m = cut.get(k); if (m === undefined) cut.set(k, m = put(mid(a, b, 0), mid(a, b, 1), mid(a, b, 2))); return m; };
  const todo = net.i, done = []; net.i = [];
  while (todo.length) {
    const c = todo.pop(), b = todo.pop(), a = todo.pop(), l = [long(a, b), long(b, c), long(c, a)], most = Math.max(...l); if (most < 0.9) { done.push(a, b, c); continue; }
    const k = l.indexOf(most), [u, v, w] = [[a, b, c], [b, c, a], [c, a, b]][k], m = half(u, v); todo.push(u, m, w, m, v, w);
  }
  net.i = done;
}
// Grass on the underside: the top's lip, the other way up
function underGrass(piece, loops, shade, climbs) {
  const net = new Net(), b = K.capBevel, y = piece.base, capOf = (p) => Math.min(K.capT, Math.max(0, (p.y - y) * 0.45)), wide = (p) => clamp(capOf(p) / 0.25, 0, 1), edge = K.overhang - b;
  const flat = loops.map((rim) => rim.map((p) => { const o = p.side ? (p.on ? 0 : -b * wide(p)) : p.under ? edge * wide(p) : 0; return { x: p.x + p.nx * o, z: p.z + p.nz * o }; })), ids = flat.map((l) => l.map((p) => net.put(p.x, y, p.z, [0, -1, 0], 0, 0, 1))), [xy, ...holes] = flat.map((l) => l.map((p) => new THREE.Vector2(p.x, p.z))), every = ids.flat();
  for (const [a, c, d] of THREE.ShapeUtils.triangulateShape(xy, holes)) net.tri(every[a], every[c], every[d]);
  if (climbs) shorten(net, (x, y, z) => net.put(x, y, z, [0, -1, 0], 0, 0, 1));
  const steps = [0.25, 0.5, 0.75, 1].map((q) => q * Math.PI / 2), round = (p, id) => { const t = capOf(p), r = Math.min(b, t / 2), w = wide(p), at = (o, h, up, out) => net.put(p.x + p.nx * o * w, y + h, p.z + p.nz * o * w, [p.nx * out, up, p.nz * out], 0, 0, shade(-up)); return [id, ...steps.map((a) => at(edge + Math.sin(a) * b, r * (1 - Math.cos(a)), -Math.cos(a), Math.sin(a))), ...[0, ...steps].map((a) => at(edge + Math.cos(a) * b, t - r + r * Math.sin(a), Math.sin(a), Math.cos(a))), at(-0.12, t, 1, 0)]; };
  loops.forEach((rim, l) => { let was = null; [...rim, rim[0]].forEach((p, i) => { const run = p.side || !p.under ? null : round(p, ids[l][i % rim.length]); if (run && was) net.rows(was, run); was = run; }); }); return net;
}
const STY = { top: TERRAIN_BLOCK.STYLES.grass.sideTop, bottom: TERRAIN_BLOCK.STYLES.grass.sideBottom };
