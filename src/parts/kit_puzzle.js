// Wave 4K kit 'puzzle' palette parts (prefix pz_; CONTRACTS3.md 21). Owner: w4k_puzzle (stream k3_puzzle).
// Pre-wired: src/franchises/meadow/index.js (P('kit_puzzle')), src/franchises/index.js (special showcases: export `puzzleShowcase`; the key is
// already in SPECIAL_SHOWCASE_KEYS), src/packs/config.js (pack 'puzzle' -> assets/kit-puzzle.js). In the browser the app chunk lists bare
// stubs for these defs (ids from src/packs/manifest.gen.js, regenerated at build / dev start) and loads this body with the kit.
// Rules: runtime goes through ctx.kits.puzzle (create(part, ctx) -> ctx.kits.puzzle.create(part, ctx)); never import src/kits/** statically.
// Registrations at module load (rule vocabulary, editor panels, Level Settings groups, game templates) belong in the head
// src/packs/heads/puzzle.js, which this file imports first.
//
// Parts (30). Every piece snaps to the grid of the Puzzle Room it stands in (cell = the room's Cell size; pieces are built for 2 m
// cells and scaled with the room). The rules (one rule book for play and the solver) are in src/kits/puzzle/model.js.
//   room      pz_room (grid volume: floor, rim walls, entrance + exit doorways, move counter, par, undo / reset, solved trigger)
//   blocks    pz_block (push + pull), pz_crate (push only: sokoban), pz_heavy_block (weight 2, slow push), pz_ice_block (slides until
//             it hits something), pz_mirror_block (push, turn with {action}: reflects beams)
//   floor     pz_wall, pz_ledge (raised cell: stack levels), pz_pit (hole: blocks fill it), pz_ice_tile, pz_oneway_tile, pz_conveyor
//             (moves stacks one cell per move), pz_turntable (turns sliding blocks 90 degrees)
//   targets   pz_goal (sokoban target), pz_plate (pressure plate), pz_scale_plate (exact weight), pz_color_switch, pz_color_gate,
//             pz_gate (opens on its channel)
//   light     pz_emitter, pz_mirror (turn with {action}), pz_prism (splits a beam in two), pz_filter (recolours), pz_receiver,
//             pz_crank (turns every mirror on its channel)
//   travel    pz_teleport (pairs: blocks and the hero)
//   helpers   pz_reset_button, pz_hint_stone (shows the next best move), pz_scoreboard (moves / par / best / stars), pz_reward
//             (chest: opens when the room is solved, a gold star within par)
// Showcases (puzzleShowcase): "The Twelve Doors" (12 sample rooms ramping in difficulty) and "Lightworks Yard" (free 3D, top-down
// and side-view rooms). PZ_SAMPLES exports the 12 room maps (the editor panel inserts them).
import {iceSurface} from '../gfx/ice.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl } from '../collision/shapes.js';
import { pzRoom, PZ_COLORS, PZ_COLOR_NAMES } from '../packs/heads/puzzle.js';
import { fillFit } from '../gfx/signText.js';

export { pzRoom, PZ_COLORS };
const TAU = Math.PI * 2;
export const C0 = 2, H0 = 1.6; // pieces are built for a 2 m cell, 1.6 m level
const num = (part, k, d) => { const v = part?.props?.[k]; return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const str = (part, k, d, allowed) => { const v = part?.props?.[k]; if (typeof v !== 'string') return d; return allowed && !allowed.includes(v) ? d : v; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const N = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const T = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
export const CHANNEL_COL = { A: 0xff6a3d, B: 0x3dc8ff, C: 0x7ad94f, D: 0xffd23f, E: 0xc77dff, F: 0xff7ab8, Z: 0xffffff };
export const chanCol = (ch) => CHANNEL_COL[String(ch || 'A').toUpperCase()] ?? 0xff6a3d;
export const PAIR_COL = { A: 0xb06bff, B: 0x2fd4c4, C: 0xff9a3d, D: 0x5aa0ff };
export const pairCol = (p) => PAIR_COL[String(p || 'A').toUpperCase()] ?? 0xb06bff;
export const beamCol = (c) => (c === 'white' || !PZ_COLORS[c] ? PZ_COLORS.white : PZ_COLORS[c]);
const CHANNELS = ['A', 'B', 'C', 'D', 'E', 'F'];
const PAIRS = ['A', 'B', 'C', 'D'];
const COLOR_OPTS = PZ_COLOR_NAMES;
const lighten = (c, k = 0.35) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
const darken = (c, k = 0.55) => new THREE.Color(c).multiplyScalar(k).getHex();

// ================================================================================================================ merged builder
// One vertex-coloured toon mesh for the opaque body, one emissive mesh per glow colour, one see-through mesh per glass colour.
const _c = new THREE.Color();
export class VB {
  constructor() { this.base = []; this.glow = new Map(); this.glass = new Map(); }
  _x(g, x, y, z, rx = 0, ry = 0, rz = 0) { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; }
  add(g, c, o = {}) {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (g.index) g = g.toNonIndexed();
    if (o.glow != null) { const k = c + '|' + o.glow; (this.glow.get(k) || this.glow.set(k, { c, i: o.glow, g: [] }).get(k)).g.push(g); return this; }
    if (o.glass != null) { const k = c + '|' + o.glass + '|' + !!o.ice; (this.glass.get(k) || this.glass.set(k, { c, a: o.glass, ice: o.ice, g: [] }).get(k)).g.push(g); return this; }
    _c.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.base.push(g); return this;
  }
  // centred primitives
  box(w, h, d, x, y, z, c, o = {}) { return this.add(this._x(new THREE.BoxGeometry(w, h, d), x, y, z, o.rx, o.ry, o.rz), c, o); }
  cyl(rt, rb, h, x, y, z, c, o = {}) { return this.add(this._x(new THREE.CylinderGeometry(rt, rb, h, o.seg || 16, 1, false, 0, o.arc || TAU), x, y, z, o.rx, o.ry, o.rz), c, o); }
  ball(r, x, y, z, c, o = {}) { const g = new THREE.SphereGeometry(r, o.seg || 14, Math.max(6, ((o.seg || 14) * 0.7) | 0)); if (o.sy) g.scale(1, o.sy, 1); return this.add(this._x(g, x, y, z), c, o); }
  cone(r, h, x, y, z, c, o = {}) { return this.add(this._x(new THREE.ConeGeometry(r, h, o.seg || 12), x, y, z, o.rx, o.ry, o.rz), c, o); }
  torus(R, r, x, y, z, c, o = {}) { return this.add(this._x(new THREE.TorusGeometry(R, r, 8, o.seg || 28, o.arc || TAU), x, y, z, o.rx, o.ry, o.rz), c, o); }
  build(kit, target) {
    const root = target || new THREE.Group();
    if (this.base.length) { const g = this.base.length === 1 ? this.base[0] : mergeGeometries(this.base, false); if (g) { const m = kit.mesh(g, 0xffffff, { vertexColors: true }); root.add(m); } }
    for (const e of this.glow.values()) { const g = e.g.length === 1 ? e.g[0] : mergeGeometries(e.g, false); if (g) root.add(kit.mesh(g, e.c, { emissive: e.c, emissiveIntensity: e.i })); }
    for (const e of this.glass.values()) { const g = e.g.length === 1 ? e.g[0] : mergeGeometries(e.g, false); if (g) root.add(kit.mesh(g, e.c, { ...(e.ice ? iceSurface(e.a) : { transparent:true, opacity:e.a }), emissive: e.c, emissiveIntensity: 0.15 })); }
    this.base = []; this.glow.clear(); this.glass.clear();
    return root;
  }
}
const grp = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const named = (o, n) => { o.name = n; return o; };
const canDraw = () => { const d = globalThis.document; return !!(d?.createElement && !d.__qaStub); };
// small glyph textures (arrows, '?', numbers, star) for decals; null without a DOM (Node)
const GTEX = new Map();
export function glyphTexture(kind, color = '#ffffff', bg = null) {
  const key = kind + '|' + color + '|' + bg; if (GTEX.has(key)) return GTEX.get(key);
  let t = null;
  if (canDraw()) {
    try {
      const cv = globalThis.document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
      if (g) {
        if (bg) { g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 60, 0, TAU); g.fill(); }
        g.fillStyle = color; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 6; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (kind === 'reset') { g.lineWidth = 16; g.strokeStyle = color; g.beginPath(); g.arc(64, 66, 34, -0.3, TAU * 0.78); g.stroke(); g.beginPath(); g.moveTo(98, 34); g.lineTo(104, 74); g.lineTo(66, 56); g.closePath(); g.fill(); }
        else { g.font = '900 92px system-ui, sans-serif'; g.strokeText(kind, 64, 70); g.fillText(kind, 64, 70); }
        t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true;
      }
    } catch (e) { t = null; }
  }
  GTEX.set(key, t); return t;
}
const DECAL_GEO = new Map();
function decal(kit, kind, size, color, bg) {
  const tex = glyphTexture(kind, color, bg); if (!tex) return null;
  let geo = DECAL_GEO.get(size); if (!geo) { geo = new THREE.PlaneGeometry(size, size); geo.rotateX(-Math.PI / 2); geo.userData.shared = true; DECAL_GEO.set(size, geo); }
  const m = new THREE.Mesh(geo, kit.decal(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }))); m.renderOrder = 2; m.name = 'glyph'; return m;
}

// upright decal facing +Z
function vdecal(kit, kind, size, color, bg) { const d = decal(kit, kind, size, color, bg); if (!d) return null; d.geometry = vGeo(size); return d; }
const VGEO = new Map(); const vGeo = (s) => { let g = VGEO.get(s); if (!g) { g = new THREE.PlaneGeometry(s, s); g.userData.shared = true; VGEO.set(s, g); } return g; };
// ================================================================================================================ room
export const FLOOR_STYLES = {
  tiles: { label: 'Sand tiles', a: 0xf1dfb6, b: 0xe4cc98, grout: 0x9a8562, wall: 0xc9b48b, trim: 0x8a7350, cap: 0xe8d6ae },
  stone: { label: 'Grey stone', a: 0xc9ced8, b: 0xb6bcc8, grout: 0x6c7280, wall: 0xa3aab7, trim: 0x5d6472, cap: 0xd5dae3 },
  temple: { label: 'Jade temple', a: 0x9fd8c4, b: 0x86c6b1, grout: 0x3f6d61, wall: 0x6fae9b, trim: 0xd9a63a, cap: 0xf0c75a },
  wood: { label: 'Workshop wood', a: 0xd9a46a, b: 0xc88f55, grout: 0x6b4a2c, wall: 0xa87648, trim: 0x5a3c22, cap: 0xe7b981 },
  night: { label: 'Night garden', a: 0x5d6aa8, b: 0x4f5b96, grout: 0x252a4d, wall: 0x434e86, trim: 0xa9b7ff, cap: 0x7f8bd0 },
  moss: { label: 'Mossy ruin', a: 0xa9c98a, b: 0x93b874, grout: 0x55663f, wall: 0x8e9a82, trim: 0x5f6b52, cap: 0xb6c4a3 },
};
const STYLE_IDS = Object.keys(FLOOR_STYLES);
const SIDES = ['N', 'E', 'S', 'W', 'none'];
export function roomDims(part) {
  const cols = clamp(Math.round(num(part, 'cols', 6)), 1, 24), rows = clamp(Math.round(num(part, 'rows', 6)), 1, 24), cell = clamp(num(part, 'cell', 2), 1.5, 4);
  return { cols, rows, cell, H: cell * 0.8, wallLv: clamp(Math.round(num(part, 'wallHeight', 2)), 1, 4), style: FLOOR_STYLES[str(part, 'floor', 'tiles')] || FLOOR_STYLES.tiles };
}
// door gaps: [{side, k (cell index along the side), exit}]
export function roomDoors(part) {
  const { cols, rows } = roomDims(part); const out = [];
  for (const [key, atKey, exit] of [['entrance', 'entranceAt', false], ['exit', 'exitAt', true]]) {
    const side = str(part, key, exit ? 'N' : 'S', SIDES); if (side === 'none') continue;
    const along = side === 'E' || side === 'W' ? rows : cols; let k = Math.round(num(part, atKey, -1)); if (k < 0 || k >= along) k = Math.floor((along - 1) / 2);
    if (!out.some((d) => d.side === side && d.k === k)) out.push({ side, k, exit });
  }
  return out;
}
// rim segments per side as [from, to] cell ranges (gaps removed). Wall runs just outside the grid.
function rimRuns(n, gaps) { const runs = []; let s = 0; for (let k = 0; k <= n; k++) { if (k === n || gaps.includes(k)) { if (k > s) runs.push([s, k]); s = k + 1; } } return runs; }
const WT = 0.5; // rim wall thickness
function sideFrame(side, cols, rows, c) { // origin + along axis for a side: returns (k0, k1) -> {x, z, w, d}
  const hx = (cols * c) / 2, hz = (rows * c) / 2;
  if (side === 'N') return (a, b) => ({ x: -hx + ((a + b) / 2) * c, z: -hz - WT / 2, w: (b - a) * c, d: WT });
  if (side === 'S') return (a, b) => ({ x: -hx + ((a + b) / 2) * c, z: hz + WT / 2, w: (b - a) * c, d: WT });
  if (side === 'W') return (a, b) => ({ x: -hx - WT / 2, z: -hz + ((a + b) / 2) * c, w: WT, d: (b - a) * c });
  return (a, b) => ({ x: hx + WT / 2, z: -hz + ((a + b) / 2) * c, w: WT, d: (b - a) * c });
}
export function roomRim(part) {
  const { cols, rows, cell: c, H, wallLv } = roomDims(part); const doors = roomDoors(part); const h = wallLv * H;
  const walls = [];
  for (const side of ['N', 'E', 'S', 'W']) {
    const n = side === 'E' || side === 'W' ? rows : cols; const gaps = doors.filter((d) => d.side === side).map((d) => d.k); const F = sideFrame(side, cols, rows, c);
    for (const [a, b] of rimRuns(n, gaps)) walls.push({ ...F(a, b), h, side });
  }
  const hx = (cols * c) / 2, hz = (rows * c) / 2;
  const corners = [[-hx - WT / 2, -hz - WT / 2], [hx + WT / 2, -hz - WT / 2], [-hx - WT / 2, hz + WT / 2], [hx + WT / 2, hz + WT / 2]];
  const gaps = doors.map((d) => ({ ...d, ...sideFrame(d.side, cols, rows, c)(d.k, d.k + 1) }));
  return { walls, corners, gaps, h, hx, hz };
}
// the room mesh; holes = Set of cell indices without floor (pits, added at runtime by the kit)
export function roomMesh(part, kit, holes = null) {
  const { cols, rows, cell: c, H, style: st } = roomDims(part); const vb = new VB(); const rim = roomRim(part);
  const hx = (cols * c) / 2, hz = (rows * c) / 2;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (holes?.has(j * cols + i)) continue;
    const x = -hx + (i + 0.5) * c, z = -hz + (j + 0.5) * c;
    vb.box(c, 0.45, c, x, -0.275, z, st.grout);
    vb.box(c - 0.1, 0.1, c - 0.1, x, -0.05, z, (i + j) % 2 ? st.b : st.a);
  }
  // rim walls with a cap, plinth and pilasters
  const sideCam = str(part, 'camera', 'auto') === 'side';
  for (const w of rim.walls) {
    if (sideCam && w.side === 'S') { vb.box(w.w, 0.3, w.d, w.x, 0.15 - 0.5 + 0.25, w.z, st.trim); continue; } // side view: the near wall is only a kerb (its collider stays)
    vb.box(w.w, w.h, w.d, w.x, w.h / 2 - 0.5 + 0.25, w.z, st.wall);
    vb.box(w.w + (w.d > w.w ? 0.16 : 0), 0.22, w.d + (w.w > w.d ? 0.16 : 0), w.x, w.h - 0.25 + 0.11, w.z, st.cap);
    vb.box(w.w + (w.d > w.w ? 0.1 : 0), 0.3, w.d + (w.w > w.d ? 0.1 : 0), w.x, 0.15 - 0.5 + 0.25, w.z, st.trim);
  }
  const post = (x, z, h) => { vb.box(WT + 0.3, h + 0.3, WT + 0.3, x, (h + 0.3) / 2 - 0.5, z, st.trim); vb.box(WT + 0.42, 0.24, WT + 0.42, x, h - 0.08, z, st.cap); vb.ball(0.24, x, h + 0.2, z, st.cap); };
  for (const [x, z] of rim.corners) post(x, z, rim.h - 0.25);
  // door posts + lintel
  for (const g of rim.gaps) {
    const along = g.side === 'N' || g.side === 'S'; const lh = rim.h + 0.6;
    for (const s of [-1, 1]) { const px = along ? g.x + s * (c / 2 + 0.12) : g.x, pz = along ? g.z : g.z + s * (c / 2 + 0.12); post(px, pz, lh - 0.25); }
    if (g.exit) { // only the exit gets a lintel: the entrance stays open so the follow camera behind the hero sees in
      vb.box(along ? c + 0.4 : WT + 0.36, 0.5, along ? WT + 0.36 : c + 0.4, g.x, lh - 0.25 + 0.05, g.z, 0xd9a63a);
      vb.box(along ? c * 0.5 : WT + 0.4, 0.3, along ? WT + 0.4 : c * 0.5, g.x, lh + 0.3, g.z, 0xffd23f);
    }
    // threshold strip on the floor (in the gap, flush with the tiles)
    vb.box(along ? c : WT, 0.45, along ? WT : c, g.x, -0.275, g.z, st.grout);
    vb.box(along ? c - 0.1 : WT - 0.04, 0.1, along ? WT - 0.04 : c - 0.1, g.x, -0.05, g.z, g.exit ? 0xffd98a : st.cap);
  }
  const root = vb.build(kit);
  // exit door: bars that sink into the floor when the room is solved
  const ex = rim.gaps.find((g) => g.exit);
  if (ex) {
    const along = ex.side === 'N' || ex.side === 'S'; const dv = new VB(); const n = 5;
    for (let k = 0; k < n; k++) { const o = -c / 2 + (k + 0.5) * (c / n); dv.cyl(0.075, 0.075, rim.h, along ? ex.x + o : ex.x, rim.h / 2, along ? ex.z : ex.z + o, 0x6a5a48, { seg: 8 }); dv.cone(0.13, 0.3, along ? ex.x + o : ex.x, rim.h + 0.1, along ? ex.z : ex.z + o, 0xd9a63a, { seg: 8 }); }
    for (const y of [0.5, rim.h * 0.62]) dv.box(along ? c : 0.16, 0.14, along ? 0.16 : c, ex.x, y, ex.z, 0x8a7350);
    dv.box(along ? 0.7 : 0.2, 0.7, along ? 0.2 : 0.7, ex.x, rim.h * 0.45, ex.z, 0xffd23f, { glow: 0.5 });
    const door = named(dv.build(kit), 'exitDoor'); root.add(door); root.userData.refs = { exitDoor: door };
  }
  return root;
}
export function roomColliders(part, holes = null) {
  const { cols, rows, cell: c } = roomDims(part); const rim = roomRim(part); const out = [];
  const hx = (cols * c) / 2, hz = (rows * c) / 2;
  for (let j = 0; j < rows; j++) { // merged floor runs per row
    let s = -1; for (let i = 0; i <= cols; i++) { const hole = i === cols || holes?.has(j * cols + i); if (!hole && s < 0) s = i; if (hole && s >= 0) { out.push(box((i - s) * c, 0.5, c, [-hx + ((s + i) / 2) * c, -0.5, -hz + (j + 0.5) * c])); s = -1; } }
  }
  for (const g of rim.gaps) out.push(box(g.w, 0.5, g.d, [g.x, -0.5, g.z]));
  for (const w of rim.walls) out.push(box(w.w, w.h + 0.25, w.d, [w.x, -0.5, w.z]));
  for (const [x, z] of rim.corners) out.push(box(WT + 0.3, rim.h + 0.25, WT + 0.3, [x, -0.5, z]));
  const ex = rim.gaps.find((g) => g.exit); if (ex) out.push(box(ex.w, rim.h, ex.d, [ex.x, 0, ex.z], { tag: 'pz_exit' }));
  return out;
}
function roomGizmo(part) {
  const { cols, rows, cell: c } = roomDims(part); const hx = (cols * c) / 2, hz = (rows * c) / 2; const pts = [];
  for (let i = 0; i <= cols; i++) pts.push(new THREE.Vector3(-hx + i * c, 0.06, -hz), new THREE.Vector3(-hx + i * c, 0.06, hz));
  for (let j = 0; j <= rows; j++) pts.push(new THREE.Vector3(-hx, 0.06, -hz + j * c), new THREE.Vector3(hx, 0.06, -hz + j * c));
  const g = new THREE.Group(); g.name = 'pz_grid';
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0.75, depthTest: false })));
  for (const d of roomDoors(part)) { // arrows: in at the entrance, out at the exit
    const F = sideFrame(d.side, cols, rows, c)(d.k, d.k + 1); const dir = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[d.side]; const s = d.exit ? 1 : -1;
    const a = new THREE.Vector3(F.x - dir[0] * c * 0.6 * s, 0.1, F.z - dir[1] * c * 0.6 * s), b = new THREE.Vector3(F.x + dir[0] * c * 0.6 * s, 0.1, F.z + dir[1] * c * 0.6 * s);
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: d.exit ? 0xffd23f : 0x7ad94f, depthTest: false })));
  }
  return g;
}

// ================================================================================================================ blocks
const BW = C0 * 0.96; // block footprint (a 4 cm gap each side)
function blockBody(vb, main, edge, h = H0) {
  vb.box(BW, h, BW, 0, h / 2, 0, main);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) vb.box(0.16, h + 0.01, 0.16, sx * (BW / 2 - 0.06), h / 2, sz * (BW / 2 - 0.06), edge);
  for (const y of [0.07, h - 0.07]) { vb.box(BW + 0.02, 0.14, 0.14, 0, y, BW / 2 - 0.06, edge); vb.box(BW + 0.02, 0.14, 0.14, 0, y, -BW / 2 + 0.06, edge); vb.box(0.14, 0.14, BW + 0.02, BW / 2 - 0.06, y, 0, edge); vb.box(0.14, 0.14, BW + 0.02, -BW / 2 + 0.06, y, 0, edge); }
}
function blockMesh(part, kit) { // push + pull: rope handles on every face say "grab me"
  const vb = new VB(); blockBody(vb, 0xe0a868, 0x9a6335);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; const s = Math.sin(a), co = Math.cos(a); const r = BW / 2 + 0.03;
    vb.box(BW * 0.62, BW * 0.4, 0.05, s * r, H0 * 0.5, co * r, 0xc98a4b, { ry: a });
    vb.torus(0.22, 0.05, s * (r + 0.04), H0 * 0.52, co * (r + 0.04), 0xf2e2b8, { ry: a, arc: Math.PI, rz: Math.PI, seg: 12 });
    for (const k of [-1, 1]) vb.cyl(0.07, 0.07, 0.08, s * (r + 0.02) + co * k * 0.22, H0 * 0.52, co * (r + 0.02) - s * k * 0.22, 0x6a5a48, { rx: Math.PI / 2, ry: a, seg: 8 }); }
  vb.box(BW * 0.7, 0.04, BW * 0.7, 0, H0 + 0.02, 0, 0xf0c48a);
  return vb.build(kit);
}
function crateMesh(part, kit) { // sokoban crate: planks + braces + a star stencil, no handles (push only)
  const vb = new VB(); const main = 0xf0b44c, edge = 0x8a5a24; blockBody(vb, main, edge);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a), r = BW / 2 + 0.025;
    vb.box(BW * 1.15, 0.16, 0.05, s * r, H0 / 2, co * r, edge, { ry: a, rz: 0.68 });
    for (const y of [0.45, 0.8, 1.15]) vb.box(BW * 0.86, 0.025, 0.03, s * (r - 0.012), y, co * (r - 0.012), darken(main, 0.82), { ry: a }); }
  vb.box(BW * 0.84, 0.05, BW * 0.84, 0, H0 + 0.02, 0, lighten(main, 0.2));
  const g = vb.build(kit); const st = kit.star ? kit.star(0.34, 0.06, 0xfff1c2) : null; if (st) { st.rotation.x = -Math.PI / 2; st.position.y = H0 + 0.04; st.position.z = 0.3; g.add(st); }
  return g;
}
function heavyMesh(part, kit) { // iron-bound granite, rivets, "2" weight plates: weight 2, push only
  const vb = new VB(); const main = 0x7d8796, edge = 0x3d434e; blockBody(vb, main, edge);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a), r = BW / 2 + 0.03;
    vb.box(0.7, 0.5, 0.06, s * r, H0 * 0.5, co * r, 0xd9a63a, { ry: a });
    for (const k of [-1, 1]) for (const y of [0.35, H0 - 0.35]) vb.ball(0.07, s * (r + 0.01) + co * k * 0.62, y, co * (r + 0.01) - s * k * 0.62, 0xb8c2cf, { seg: 8 }); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) vb.box(0.4, 0.12, 0.4, sx * 0.62, -0.02 + 0.06, sz * 0.62, edge);
  const g = vb.build(kit);
  for (let f = 0; f < 4; f++) { const d = vdecal(kit, '2', 0.46, '#3d2a08'); if (!d) break; d.position.set(0, H0 * 0.5, BW / 2 + 0.065); const h = grp(d); h.rotation.y = f * Math.PI / 2; g.add(h); }
  return g;
}
function iceMesh(part, kit) { // frosted ice: glassy shell, snowy cap, a bright core
  const vb = new VB();
  vb.box(BW, H0, BW, 0, H0 / 2, 0, 0xbfeaff, { glass: 0.72, ice:true });
  vb.box(BW * 0.62, H0 * 0.6, BW * 0.62, 0, H0 / 2, 0, 0xe8fbff, { glow: 0.25 });
  vb.box(BW + 0.04, 0.16, BW + 0.04, 0, H0 - 0.02, 0, 0xffffff);
  for (const [x, z] of [[-0.5, 0.4], [0.35, -0.3], [0.1, 0.55]]) vb.ball(0.18, x, H0 + 0.06, z, 0xffffff, { seg: 10, sy: 0.6 });
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a), r = BW / 2 + 0.01; vb.box(0.08, H0 * 0.55, 0.02, s * r + co * 0.45, H0 * 0.5, co * r - s * 0.45, 0xffffff, { ry: a, rz: 0.4 }); }
  return vb.build(kit);
}
// mirror pane group (rotates); angle 45 = '/', 135 = '\'
function mirrorPane(kit, w, h, y) {
  const vb = new VB(); vb.box(w, h, 0.08, 0, y, 0, 0xdff4ff, { glow: 0.35 }); vb.box(w + 0.14, 0.12, 0.16, 0, y + h / 2, 0, 0xb8862e); vb.box(w + 0.14, 0.12, 0.16, 0, y - h / 2, 0, 0xb8862e);
  vb.box(0.12, h, 0.16, -w / 2 - 0.05, y, 0, 0xb8862e); vb.box(0.12, h, 0.16, w / 2 + 0.05, y, 0, 0xb8862e); vb.box(w * 0.92, h * 0.92, 0.03, 0, y, -0.06, 0x41506a);
  return named(vb.build(kit), 'pane');
}
const paneAngle = (part) => ((num(part, 'angle', 45) === 135 ? 135 : 45) * Math.PI) / 180;
function mirrorBlockMesh(part, kit) {
  const vb = new VB(); const fr = 0x8d8478, tr = 0x5c554c;
  vb.box(BW, 0.28, BW, 0, 0.14, 0, fr); vb.box(BW, 0.22, BW, 0, H0 - 0.11, 0, fr);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) vb.box(0.22, H0, 0.22, sx * (BW / 2 - 0.11), H0 / 2, sz * (BW / 2 - 0.11), tr);
  vb.box(BW * 0.5, 0.05, BW * 0.5, 0, H0 + 0.02, 0, 0xc0c8d4);
  const g = vb.build(kit); const pane = mirrorPane(kit, BW * 1.18, H0 - 0.62, H0 / 2); pane.rotation.y = paneAngle(part); g.add(pane); g.userData.refs = { pane };
  return g;
}

// ================================================================================================================ floor pieces
function wallMesh(part, kit) {
  const lv = clamp(Math.round(num(part, 'height', 2)), 1, 4), h = lv * H0; const vb = new VB(); const st = FLOOR_STYLES[str(part, 'look', 'stone')] || FLOOR_STYLES.stone;
  vb.box(C0, h, C0, 0, h / 2, 0, st.wall);
  for (let y = 0.4; y < h - 0.2; y += 0.8) for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a), r = C0 / 2 + 0.005; vb.box(C0 * 0.98, 0.05, 0.02, s * r, y, co * r, st.grout, { ry: a }); }
  vb.box(C0 + 0.12, 0.22, C0 + 0.12, 0, h + 0.11, 0, st.cap); vb.box(C0 + 0.08, 0.26, C0 + 0.08, 0, 0.13, 0, st.trim);
  return vb.build(kit);
}
function ledgeMesh(part, kit) {
  const lv = clamp(Math.round(num(part, 'height', 1)), 1, 3), h = lv * H0; const vb = new VB(); const st = FLOOR_STYLES[str(part, 'look', 'tiles')] || FLOOR_STYLES.tiles;
  vb.box(C0, h, C0, 0, h / 2, 0, st.wall); vb.box(C0 - 0.1, 0.1, C0 - 0.1, 0, h + 0.03, 0, st.a); vb.box(C0 + 0.04, 0.14, C0 + 0.04, 0, h - 0.07, 0, st.trim);
  for (let k = 1; k < lv; k++) vb.box(C0 + 0.02, 0.06, C0 + 0.02, 0, k * H0, 0, st.grout);
  return vb.build(kit);
}
function pitMesh(part, kit) {
  const dp = clamp(Math.round(num(part, 'depth', 1)), 1, 3), h = dp * H0; const vb = new VB(); const t = 0.12;
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a), r = C0 / 2 - t / 2; vb.box(C0, h, t, s * r, -h / 2, co * r, 0x5a5048, { ry: a }); vb.box(C0 + 0.12, 0.08, 0.16, s * (C0 / 2 + 0.02), 0.04, co * (C0 / 2 + 0.02), 0x3a332c, { ry: a }); }
  for (let k = 1; k < dp; k++) for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a), r = C0 / 2 - t - 0.01; vb.box(C0 - 2 * t, 0.06, 0.02, s * r, -k * H0, co * r, 0x3a332c, { ry: a }); }
  vb.box(C0 - 2 * t, 0.2, C0 - 2 * t, 0, -h - 0.1, 0, 0x2a2420);
  for (const [x, z] of [[-0.4, 0.3], [0.35, -0.2], [0.1, 0.5]]) vb.ball(0.12, x, -h + 0.04, z, 0x4a4038, { seg: 8, sy: 0.5 });
  const g = vb.build(kit);
  // editor cover: the room's floor covers the hole until play rebuilds the floor around it
  const cover = kit.mesh(new THREE.BoxGeometry(C0 - 0.2, 0.02, C0 - 0.2).translate(0, 0.03, 0), 0x1d1a17); cover.name = 'cover'; g.add(cover);
  g.userData.refs = { cover };
  return g;
}
const TILE_H = 0.08;
function tilePlate(vb, c, o = {}) { vb.box(C0 - 0.16, TILE_H, C0 - 0.16, 0, TILE_H / 2, 0, c, o); }
function iceTileMesh(part, kit) {
  const vb = new VB(); tilePlate(vb, 0xcdefff, { glass: 0.85, ice:true });
  for (const [x, z, r] of [[-0.4, -0.3, 0.5], [0.35, 0.25, -0.6], [0.1, -0.55, 0.3]]) vb.box(0.7, 0.012, 0.06, x, TILE_H + 0.006, z, 0xffffff, { ry: r });
  vb.box(C0 - 0.1, 0.03, 0.05, 0, 0.015, (C0 - 0.1) / 2, 0x9fd4f0); vb.box(C0 - 0.1, 0.03, 0.05, 0, 0.015, -(C0 - 0.1) / 2, 0x9fd4f0);
  return vb.build(kit);
}
function chevrons(vb, color, n = 3, y = TILE_H + 0.012, o = {}) {
  for (let k = 0; k < n; k++) { const z = -0.5 + k * 0.5; for (const s of [-1, 1]) vb.box(0.5, 0.025, 0.14, s * 0.2, y, z - Math.abs(s) * 0, color, { ry: s * 0.78, ...o }); }
}
function onewayMesh(part, kit) {
  const vb = new VB(); tilePlate(vb, 0x3a7d6a);
  for (let k = 0; k < 3; k++) { const z = 0.45 - k * 0.48; for (const s of [-1, 1]) vb.box(0.56, 0.03, 0.15, s * 0.19, TILE_H + 0.015, z - 0.19, 0x9ff0c8, { ry: -s * 0.8, glow: 0.45 }); }
  vb.box(0.12, 0.04, C0 - 0.3, -(C0 / 2 - 0.2), TILE_H + 0.02, 0, 0x26564a); vb.box(0.12, 0.04, C0 - 0.3, C0 / 2 - 0.2, TILE_H + 0.02, 0, 0x26564a);
  return vb.build(kit);
}
function conveyorMesh(part, kit) {
  const vb = new VB(); vb.box(C0 - 0.12, 0.1, C0 - 0.12, 0, 0.05, 0, 0x3d434e);
  for (const z of [-(C0 / 2 - 0.2), C0 / 2 - 0.2]) vb.cyl(0.1, 0.1, C0 - 0.3, 0, 0.12, z, 0xb8c2cf, { rz: Math.PI / 2, seg: 10 });
  vb.box(C0 - 0.5, 0.04, C0 - 0.42, 0, 0.12, 0, 0x2b3045);
  const g = vb.build(kit); const cv = new VB();
  for (let k = 0; k < 3; k++) { const z = 0.5 - k * 0.5; for (const s of [-1, 1]) cv.box(0.42, 0.025, 0.12, s * 0.15, 0.155, z - 0.15, 0xffc61a, { ry: -s * 0.8, glow: 0.5 }); }
  const ch = named(cv.build(kit), 'chev'); g.add(ch); g.userData.refs = { chev: ch }; return g;
}
function turntableMesh(part, kit) {
  const cw = str(part, 'turn', 'cw') !== 'ccw'; const vb = new VB();
  vb.box(C0 - 0.12, 0.06, C0 - 0.12, 0, 0.03, 0, 0x4a4f5e);
  const g = vb.build(kit); const dv = new VB();
  dv.cyl(0.88, 0.9, 0.1, 0, 0.1, 0, 0x8f97b8, { seg: 32 }); dv.cyl(0.25, 0.25, 0.04, 0, 0.17, 0, 0xd9a63a, { seg: 16 });
  dv.torus(0.6, 0.05, 0, 0.16, 0, 0xffd23f, { rx: Math.PI / 2, arc: Math.PI * 1.4, glow: 0.5 });
  const ax = Math.cos(Math.PI * 1.4) * 0.6, az = -Math.sin(Math.PI * 1.4) * 0.6; dv.cone(0.14, 0.3, ax, 0.16, az, 0xffd23f, { rx: Math.PI / 2, rz: Math.PI * 1.4 + Math.PI, glow: 0.5 });
  const disc = named(dv.build(kit), 'disc'); if (!cw) disc.scale.x = -1; g.add(disc); g.userData.refs = { disc }; return g;
}
function goalMesh(part, kit) {
  const vb = new VB(); const c = 0xffd23f; const r = C0 / 2 - 0.22;
  vb.box(C0 - 0.2, 0.03, C0 - 0.2, 0, 0.015, 0, 0x5a4a22);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a); vb.box(2 * r, 0.06, 0.12, s * r, 0.04, co * r, c, { ry: a, glow: 0.7 }); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) vb.box(0.26, 0.08, 0.26, sx * r, 0.05, sz * r, 0xfff1a8, { glow: 0.9 });
  const g = vb.build(kit); const star = decal(kit, '★', 0.9, '#ffe27a'); if (star) { star.position.y = 0.05; g.add(star); }
  g.userData.refs = { ring: g.children.find((m) => m.material?.emissive && m.material.emissiveIntensity === 0.7) || null }; return g;
}
function plateMesh(part, kit) {
  const col = chanCol(str(part, 'channel', 'A')); const vb = new VB(); vb.box(C0 - 0.24, 0.08, C0 - 0.24, 0, 0.04, 0, 0x4a4f5e);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, s = Math.sin(a), co = Math.cos(a), r = C0 / 2 - 0.2; vb.box(C0 - 0.3, 0.1, 0.08, s * r, 0.05, co * r, col, { ry: a, glow: 0.4 }); }
  const g = vb.build(kit); const pv = new VB(); pv.box(C0 - 0.62, 0.14, C0 - 0.62, 0, 0.15, 0, lighten(col, 0.25)); pv.box(C0 - 0.9, 0.02, C0 - 0.9, 0, 0.23, 0, darken(col, 0.8));
  const w = Math.max(1, Math.round(num(part, 'weight', 1))); for (let k = 0; k < Math.min(6, w); k++) pv.ball(0.08, -0.3 + k * 0.15, 0.24, 0, 0xffffff, { seg: 8, sy: 0.5 });
  const top = named(pv.build(kit), 'top'); g.add(top); g.userData.refs = { top }; return g;
}
function scaleMesh(part, kit) { // round weigh plate with a dial post: needs EXACTLY its weight
  const col = chanCol(str(part, 'channel', 'A')); const w = clamp(Math.round(num(part, 'weight', 2)), 1, 8); const vb = new VB();
  vb.cyl(0.9, 0.95, 0.08, 0, 0.04, 0, 0x4a4f5e, { seg: 28 });
  for (let k = 0; k < w; k++) { const a = (k / w) * TAU; vb.box(0.16, 0.06, 0.16, Math.sin(a) * 0.8, 0.09, Math.cos(a) * 0.8, col, { glow: 0.6 }); }
  const g = vb.build(kit); const pv = new VB(); pv.cyl(0.68, 0.7, 0.14, 0, 0.15, 0, 0xc0c8d4, { seg: 28 }); pv.cyl(0.5, 0.5, 0.02, 0, 0.225, 0, lighten(col, 0.3), { seg: 28 });
  const top = named(pv.build(kit), 'top'); g.add(top);
  const d = decal(kit, String(w), 0.7, '#ffffff'); if (d) { d.position.y = 0.24; top.add(d); }
  g.userData.refs = { top }; return g;
}
function switchMesh(part, kit) {
  const c = PZ_COLORS[str(part, 'color', 'red')] ?? PZ_COLORS.red; const vb = new VB();
  vb.cyl(0.78, 0.86, 0.1, 0, 0.05, 0, 0x3d434e, { seg: 28 }); vb.torus(0.66, 0.05, 0, 0.11, 0, c, { rx: Math.PI / 2, glow: 0.6 });
  const g = vb.build(kit); const bv = new VB(); bv.ball(0.5, 0, 0.1, 0, c, { seg: 20, sy: 0.55 }); bv.cyl(0.12, 0.12, 0.06, 0, 0.38, 0, 0xffffff, { seg: 10 });
  const btn = named(bv.build(kit), 'btn'); g.add(btn); g.userData.refs = { btn }; return g;
}
function cgateMesh(part, kit) { // coloured bars that rise from a floor slot (2 levels tall when up)
  const c = PZ_COLORS[str(part, 'color', 'red')] ?? PZ_COLORS.red; const vb = new VB(); const h = 2 * H0;
  vb.box(C0 - 0.1, 0.06, C0 - 0.1, 0, 0.03, 0, darken(c, 0.4)); vb.box(C0 - 0.4, 0.07, 0.3, 0, 0.04, 0, 0x1d1a17);
  const g = vb.build(kit); const bv = new VB(); const n = 5;
  for (let k = 0; k < n; k++) { const x = -C0 / 2 + 0.2 + (k + 0.5) * ((C0 - 0.4) / n); bv.box(0.18, h, 0.18, x, h / 2, 0, c, { glow: 0.35 }); bv.box(0.24, 0.12, 0.24, x, h, 0, lighten(c, 0.4)); }
  bv.box(C0 - 0.3, 0.14, 0.14, 0, h * 0.5, 0, darken(c, 0.7)); bv.box(C0 - 0.3, 0.14, 0.14, 0, h * 0.85, 0, darken(c, 0.7));
  const bars = named(bv.build(kit), 'bars'); g.add(bars); g.userData.refs = { bars };
  if (part?.props?.inverted) bars.position.y = -h + 0.08;
  return g;
}
function gateMesh(part, kit) { // a stone door in a frame: two leaves slide apart when its channel is on
  const col = chanCol(str(part, 'channel', 'A')); const vb = new VB(); const h = 2 * H0;
  for (const s of [-1, 1]) { vb.box(0.3, h + 0.4, 0.6, s * (C0 / 2 - 0.15), (h + 0.4) / 2, 0, 0x8d8478); vb.box(0.38, 0.3, 0.7, s * (C0 / 2 - 0.15), h + 0.4, 0, 0x5c554c); }
  vb.box(C0, 0.35, 0.6, 0, h + 0.22, 0, 0x8d8478); vb.box(0.42, 0.42, 0.66, 0, h + 0.22, 0, col, { glow: 0.6 });
  const g = vb.build(kit); const leaves = [];
  for (const s of [-1, 1]) { const lv = new VB(); const w = (C0 - 0.6) / 2; lv.box(w, h, 0.3, s * w / 2, h / 2, 0, 0xb3a996); lv.box(0.1, h * 0.9, 0.34, s * (w - 0.08), h / 2, 0, col, { glow: 0.4 }); lv.box(w * 0.7, 0.1, 0.34, s * w / 2, h * 0.3, 0, 0x7a705e); lv.box(w * 0.7, 0.1, 0.34, s * w / 2, h * 0.7, 0, 0x7a705e); const L = named(lv.build(kit), 'leaf'); L.userData.side = s; g.add(L); leaves.push(L); }
  g.userData.refs = { leaves }; return g;
}
function teleportMesh(part, kit) {
  const c = pairCol(str(part, 'pair', 'A')); const vb = new VB();
  vb.cyl(0.9, 0.95, 0.12, 0, 0.06, 0, 0x2b3045, { seg: 28 }); vb.torus(0.82, 0.06, 0, 0.13, 0, lighten(c, 0.3), { rx: Math.PI / 2, glow: 0.8 });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; vb.box(0.14, 0.05, 0.3, Math.sin(a) * 0.82, 0.13, Math.cos(a) * 0.82, 0xd8dde6, { ry: a }); }
  const g = vb.build(kit); const sv = new VB(); sv.cyl(0.62, 0.62, 0.03, 0, 0.14, 0, c, { seg: 28, glow: 0.7 });
  for (let k = 0; k < 3; k++) sv.torus(0.18 + k * 0.14, 0.025, 0, 0.165, 0, 0xffffff, { rx: Math.PI / 2, arc: Math.PI * 1.2, rz: k * 1.2, glow: 0.9 });
  const swirl = named(sv.build(kit), 'swirl'); g.add(swirl);
  const tag = decal(kit, str(part, 'pair', 'A'), 0.36, '#ffffff', null); if (tag) { tag.position.set(0, 0.17, 0.66); g.add(tag); }
  g.userData.refs = { swirl }; return g;
}
function resetMesh(part, kit) {
  const vb = new VB(); vb.box(C0 - 0.5, 0.12, C0 - 0.5, 0, 0.06, 0, 0x3d434e); vb.cyl(0.62, 0.66, 0.08, 0, 0.16, 0, 0xffc61a, { seg: 24 });
  const g = vb.build(kit); const bv = new VB(); bv.cyl(0.5, 0.52, 0.16, 0, 0.27, 0, 0xff4d5a, { seg: 24 }); const btn = named(bv.build(kit), 'btn');
  const d = decal(kit, 'reset', 0.8, '#ffffff'); if (d) { d.position.y = 0.36; btn.add(d); }
  g.add(btn); g.userData.refs = { btn }; return g;
}

// ================================================================================================================ light pieces
const BEAM_Y = H0 * 0.5;
function pedestal(vb, h = 0.5, c = 0x8d8478) { vb.box(1.3, 0.2, 1.3, 0, 0.1, 0, darken(c, 0.75)); vb.box(1.0, h, 1.0, 0, 0.2 + h / 2, 0, c); vb.box(1.1, 0.1, 1.1, 0, 0.2 + h + 0.05, 0, lighten(c, 0.2)); }
function emitterMesh(part, kit) { // a brass lantern on a plinth, lens toward +Z
  const c = beamCol(str(part, 'color', 'white')); const vb = new VB(); pedestal(vb, 0.25);
  vb.cyl(0.36, 0.42, 0.7, 0, BEAM_Y, -0.1, 0xb8862e, { rx: Math.PI / 2, seg: 16 }); vb.cyl(0.42, 0.42, 0.12, 0, BEAM_Y, 0.3, 0x6a4a1e, { rx: Math.PI / 2, seg: 16 });
  vb.cyl(0.3, 0.3, 0.06, 0, BEAM_Y, 0.37, c, { rx: Math.PI / 2, seg: 16, glow: 1.2 });
  vb.box(0.12, 0.5, 0.12, 0, BEAM_Y + 0.5, -0.1, 0x6a4a1e); vb.torus(0.16, 0.04, 0, BEAM_Y + 0.82, -0.1, 0xb8862e, { seg: 12 });
  return vb.build(kit);
}
function mirrorMesh(part, kit) {
  const vb = new VB(); pedestal(vb, 0.12, 0x6f7886); const ch = str(part, 'channel', '');
  if (ch) vb.ball(0.1, 0.55, 0.38, 0.55, chanCol(ch), { glow: 0.8, seg: 8 });
  const g = vb.build(kit); const pane = mirrorPane(kit, C0 * 0.92, 1.0, BEAM_Y + 0.08); const holder = named(grp(pane), 'turn');
  const pv = new VB(); pv.cyl(0.08, 0.08, 0.4, 0, 0.42, 0, 0xb8862e, { seg: 8 }); holder.add(pv.build(kit));
  holder.rotation.y = paneAngle(part); g.add(holder); g.userData.refs = { pane: holder }; return g;
}
function prismMesh(part, kit) {
  const vb = new VB(); pedestal(vb, 0.2, 0x8d8478);
  const geo = new THREE.CylinderGeometry(0.55, 0.55, 0.9, 3); geo.rotateY(Math.PI / 6);
  vb.add(vb._x(geo, 0, BEAM_Y + 0.05, 0), 0xe6dcff, { glass: 0.7 }); vb.cyl(0.25, 0.25, 0.5, 0, BEAM_Y + 0.05, 0, 0xffffff, { seg: 3, glow: 0.8 });
  return named(vb.build(kit), 'prism');
}
function filterMesh(part, kit) {
  const c = beamCol(str(part, 'color', 'red')); const vb = new VB(); pedestal(vb, 0.12, 0x6f7886);
  vb.box(1.1, 1.0, 1.1, 0, BEAM_Y + 0.08, 0, c, { glass: 0.55 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) vb.box(0.1, 1.1, 0.1, sx * 0.55, BEAM_Y + 0.08, sz * 0.55, 0x3d434e);
  vb.box(1.2, 0.1, 1.2, 0, BEAM_Y + 0.63, 0, 0x3d434e);
  return vb.build(kit);
}
function receiverMesh(part, kit) {
  const want = str(part, 'color', 'any'); const c = want === 'any' ? 0xfff6d8 : beamCol(want); const vb = new VB(); pedestal(vb, 0.2);
  vb.cyl(0.5, 0.3, 0.35, 0, BEAM_Y - 0.3, 0, 0xb8862e, { seg: 18 }); vb.torus(0.48, 0.05, 0, BEAM_Y - 0.12, 0, chanCol(str(part, 'channel', 'A')), { rx: Math.PI / 2, glow: 0.6 });
  const g = vb.build(kit); const orb = kit.mesh(new THREE.SphereGeometry(0.4, 18, 12).translate(0, BEAM_Y + 0.05, 0), c, { emissive: c, emissiveIntensity: 0.12, transparent: true, opacity: 0.85 });
  orb.name = 'orb'; g.add(orb); g.userData.refs = { orb }; return g;
}
function crankMesh(part, kit) {
  const col = chanCol(str(part, 'channel', 'A')); const vb = new VB(); pedestal(vb, 0.5, 0x6f7886);
  vb.box(0.3, 0.6, 0.3, 0, 1.0, 0, 0x5c554c);
  const g = vb.build(kit); const wv = new VB(); wv.torus(0.5, 0.06, 0, 0, 0, col, { seg: 24 }); for (let k = 0; k < 4; k++) wv.box(0.9, 0.07, 0.07, 0, 0, 0, 0x8d8478, { rz: (k * Math.PI) / 4 }); wv.cyl(0.07, 0.07, 0.4, 0.5, 0, 0.2, 0xd8dde6, { rx: Math.PI / 2, seg: 8 }); wv.ball(0.1, 0, 0, 0.1, col, { glow: 0.6 });
  const wheel = named(wv.build(kit), 'wheel'); wheel.position.set(0, 1.25, 0.22); g.add(wheel); g.userData.refs = { wheel }; return g;
}
function hintMesh(part, kit) {
  const vb = new VB(); vb.box(1.3, 0.2, 0.9, 0, 0.1, 0, 0x6f7886); vb.box(1.0, 1.5, 0.35, 0, 0.95, 0, 0x9aa3ad); vb.cyl(0.5, 0.5, 0.35, 0, 1.7, 0, 0x9aa3ad, { rx: Math.PI / 2, seg: 18, arc: Math.PI });
  const g = vb.build(kit); const d = vdecal(kit, '?', 0.8, '#7fe3ff'); if (d) { d.position.set(0, 1.15, 0.18); g.add(d); }
  else { const o = kit.mesh(new THREE.SphereGeometry(0.15, 10, 8).translate(0, 1.15, 0.2), 0x7fe3ff, { emissive: 0x7fe3ff, emissiveIntensity: 0.8 }); g.add(o); }
  return g;
}
// ================================================================================================================ helpers that read the room
export function boardTexture(lines, w = 512, h = 320) {
  if (!canDraw()) return null;
  const cv = globalThis.document.createElement('canvas'); cv.width = w; cv.height = h; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.userData.canvas = cv; drawBoard(t, lines); return t;
}
export function drawBoard(t, d) {
  const cv = t?.userData?.canvas; const g = cv?.getContext?.('2d'); if (!g) return;
  const W = cv.width, Hh = cv.height; g.fillStyle = '#1d2438'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#d9a63a'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, Hh - 10);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9a8'; fillFit(g, String(d.title || 'Puzzle Room'), W / 2, 50, W - 40, { size: 44, min: 22, weight: 800 });
  g.font = '700 38px system-ui, sans-serif'; g.fillStyle = '#ffffff'; g.fillText(`Moves ${d.moves ?? 0}   Par ${d.par || '-'}`, W / 2, 130);
  g.fillStyle = '#9fd4ff'; g.fillText(d.best ? `Best ${d.best}` : 'Not solved yet', W / 2, 190);
  for (let k = 0; k < 3; k++) { const x = W / 2 + (k - 1) * 80, y = 262, on = k < (d.stars || 0); g.fillStyle = on ? '#ffd23f' : '#3b4560'; g.beginPath(); for (let q = 0; q < 10; q++) { const a = -Math.PI / 2 + (q * Math.PI) / 5, r = q % 2 ? 14 : 32; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); }
  t.needsUpdate = true;
}
function scoreboardMesh(part, kit) {
  const vb = new VB(); for (const s of [-1, 1]) vb.box(0.2, 2.6, 0.2, s * 1.3, 1.3, -0.05, 0x6a4a1e); vb.box(3.0, 1.9, 0.14, 0, 2.05, -0.06, 0x5a3c22); vb.box(3.2, 0.2, 0.3, 0, 3.05, -0.06, 0xd9a63a);
  const g = vb.build(kit);
  const tex = boardTexture({ title: str(part, 'title', '') || 'Puzzle Room', moves: 0, par: 0 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.68), kit.decal(tex ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshBasicMaterial({ color: 0x1d2438 })));
  face.position.set(0, 2.05, 0.02); face.name = 'face'; g.add(face); g.userData.refs = { face, tex }; return g;
}
function rewardMesh(part, kit) {
  const vb = new VB(); vb.box(1.4, 0.7, 0.95, 0, 0.35, 0, 0x8a5a24); vb.box(1.46, 0.12, 1.0, 0, 0.12, 0, 0xd9a63a); vb.box(1.46, 0.12, 1.0, 0, 0.62, 0, 0xd9a63a); vb.box(0.26, 0.3, 0.06, 0, 0.55, 0.5, 0xffd23f);
  const g = vb.build(kit); const lv = new VB(); lv.box(1.4, 0.36, 0.95, 0, 0.18, 0.475, 0x9a6a2c); lv.box(1.46, 0.1, 1.0, 0, 0.32, 0.475, 0xd9a63a); lv.cyl(0.47, 0.47, 1.4, 0, 0.36, 0.475, 0x9a6a2c, { rz: Math.PI / 2, seg: 14, arc: Math.PI });
  const lid = named(lv.build(kit), 'lid'); lid.position.set(0, 0.7, -0.475); g.add(lid);
  const star = kit.star ? kit.star(0.45, 0.18, 0xffd23f) : kit.mesh(new THREE.SphereGeometry(0.4), 0xffd23f); star.name = 'star'; star.position.set(0, 1.6, 0); star.visible = false; g.add(star);
  g.userData.refs = { lid, star }; return g;
}

// ================================================================================================================ part defs
const kitCreate = (part, ctx) => { const k = ctx?.kits?.puzzle; return k?.create ? k.create(part, ctx) : undefined; };
const PZ = (o) => ({ category: 'logic', scaleMode: 'none', tier: 0, accepts: [], emits: [], create: kitCreate, ...o, tags: ['puzzle', 'grid', ...(o.tags || [])], puzzle: true, kit: 'puzzle' });
const CELL_TIP = ' Snaps to the grid of the Puzzle Room it stands in.';
const blockCol = () => [box(BW, H0, BW)];
const tileCol = () => [];
const CH_PROP = (tip) => ({ channel: S('Channel', CHANNELS, 'A', tip) });
export const PZ_DEFS = [
  PZ({ id: 'pz_room', label: 'Puzzle Room', category: 'logic', size: [14, 3.6, 14],
    measures: { x: { prop: 'cols', whole: true }, y: { prop: 'wallHeight', whole: true }, z: { prop: 'rows', whole: true }, also: ['cell'] },
    sizeFor: (part) => { const d = roomDims(part); return [d.cols * d.cell + 2, d.wallLv * d.H + 0.4, d.rows * d.cell + 2]; }, tags: ['room', 'sokoban', 'volume', 'moves', 'par', 'undo'], emits: ['puzzleSolved', 'puzzleUnderPar', 'puzzleMove', 'puzzleReset'], accepts: ['reset', 'solve', 'open', 'close'],
    description: 'A grid room for block puzzles: floor tiles, rim walls with an entrance and an exit door. Puzzle pieces inside snap to its grid. In play it counts moves against the par, {swap} undoes a move (hold it to reset), and solving it opens the exit and fires the Puzzle solved rule. The Puzzle panel checks it is solvable and finds the par',
    props: {
      name: T('Name', 'Puzzle Room', 'Shown on screen, on scoreboards and in rules (puzzleSolved)'),
      cols: N('Columns', 6, 1, 24, 1, 'Cells across (X)'), rows: N('Rows', 6, 1, 24, 1, 'Cells deep (Z). 1 row = a side-view puzzle'), cell: N('Cell size (m)', 2, 1.5, 4, 0.5, 'Grid cell size; pieces scale with it'),
      par: N('Par (moves)', 0, 0, 999, 1, 'Moves for a gold star. 0 = not set: the Puzzle panel solver finds the best and sets it'),
      solve: S('Solved when', ['auto', 'goals', 'beams', 'plates', 'all', 'channel', 'none'], 'auto', 'Auto: every goal covered, else every receiver lit, else every plate pressed. Channel: when Solve channel is on'),
      solveChannel: S('Solve channel', CHANNELS, 'A', 'Used when Solved when = Channel'),
      entrance: S('Entrance side', SIDES, 'S', 'Wall with the open doorway (N = -Z)'), entranceAt: N('Entrance cell', -1, -1, 23, 1, 'Which cell along that wall (-1 = middle)'),
      exit: S('Exit side', SIDES, 'N', 'Wall with the exit door that opens when the room is solved'), exitAt: N('Exit cell', -1, -1, 23, 1, 'Which cell along that wall (-1 = middle)'),
      lockExit: B('Exit locked until solved', true, 'Off: the exit is a plain doorway'),
      jump: B('Hero can jump', false, 'Off (classic): no jumping inside, so blocks are pushed around, never hopped. On: climb blocks and ledges one level, stack puzzles, side-view rooms'),
      wallHeight: N('Wall height (levels)', 2, 1, 4, 1, 'Rim wall height in block levels'),
      floor: S('Floor style', STYLE_IDS, 'tiles', 'Look of the floor and rim'),
      camera: S('Camera', ['auto', 'overview', 'top', 'side', 'free'], 'auto', 'Auto: a fixed overview looking in from the entrance (or the level view kit decides). Top: steep top-down. Side: side view along the X axis (the near wall becomes a kerb). Free: no change'),
      signal: T('Solved signal', '', 'Channel switched on when solved (doors, lifts, rules elsewhere)'),
      undo: B('Undo / reset keys', true, 'Off: only Reset Buttons reset the room'),
    },
    buildMesh: roomMesh, colliders: (part) => roomColliders(part), editorGizmo: roomGizmo }),
  // blocks
  PZ({ id: 'pz_block', label: 'Push Block', category: 'land', size: [2, 1.6, 2], tags: ['block', 'push', 'pull', 'box'], description: 'A handled block: walk into it to push it one cell; stand next to it, hold {action} and back away to pull it.' + CELL_TIP, props: {}, buildMesh: blockMesh, colliders: blockCol }),
  PZ({ id: 'pz_crate', label: 'Sokoban Crate', category: 'land', size: [2, 1.6, 2], tags: ['crate', 'sokoban', 'push'], description: 'Push only (no handles): crates cornered against a wall are stuck for good, the classic sokoban rule. Push them onto Goals.' + CELL_TIP, props: {}, buildMesh: crateMesh, colliders: blockCol }),
  PZ({ id: 'pz_heavy_block', label: 'Heavy Block', category: 'land', size: [2, 1.6, 2], tags: ['heavy', 'weight', 'iron', 'push'], description: 'Iron-bound granite: weighs 2 on plates and scales, takes a long shove to move and cannot be pulled.' + CELL_TIP, props: {}, buildMesh: heavyMesh, colliders: blockCol }),
  PZ({ id: 'pz_ice_block', label: 'Ice Block', category: 'land', size: [2, 1.6, 2], tags: ['ice', 'slide', 'push'], description: 'Slides after a push until it hits something: a wall, another block, a closed gate. Stoppers decide where it ends.' + CELL_TIP, props: {}, buildMesh: iceMesh, colliders: blockCol }),
  PZ({ id: 'pz_mirror_block', label: 'Mirror Block', category: 'land', size: [2, 1.6, 2], tags: ['mirror', 'beam', 'light', 'push'], description: 'A pushable frame with a mirror: reflects light beams. Press {action} beside it to turn the mirror.' + CELL_TIP,
    props: { angle: S('Mirror angle', [45, 135], 45, '45 = like /, 135 = like \\ (seen from above, north up)') }, buildMesh: mirrorBlockMesh, colliders: blockCol }),
  // floor pieces
  PZ({ id: 'pz_wall', label: 'Puzzle Wall', category: 'land', size: [2, 3.2, 2], tags: ['wall', 'obstacle'], description: 'A full cell of wall: nothing passes, beams stop.' + CELL_TIP, props: { height: N('Height (levels)', 2, 1, 4, 1, 'Block levels tall'), look: S('Look', STYLE_IDS, 'stone', 'Stone colours') }, buildMesh: wallMesh, colliders: (p) => [box(C0, clamp(Math.round(num(p, 'height', 2)), 1, 4) * H0, C0)] }),
  PZ({ id: 'pz_ledge', label: 'Ledge', category: 'land', size: [2, 1.6, 2], tags: ['ledge', 'step', 'stack', 'level'], description: 'A raised cell (1 to 3 levels). Blocks pushed off it drop; a block pushed against it stops. With jumping on, the hero climbs one level at a time: stack blocks to make steps.' + CELL_TIP, props: { height: N('Height (levels)', 1, 1, 3, 1, 'Levels'), look: S('Look', STYLE_IDS, 'tiles', 'Colours') }, buildMesh: ledgeMesh, colliders: (p) => [box(C0, clamp(Math.round(num(p, 'height', 1)), 1, 3) * H0, C0)] }),
  PZ({ id: 'pz_pit', label: 'Pit', category: 'land', size: [2, 1.6, 2], tags: ['pit', 'hole', 'fill', 'gap'], description: 'A hole in the room floor. Push a block in to fill it (a deep pit takes one block per level); the hero who falls in is set back on safe ground.' + CELL_TIP, props: { depth: N('Depth (levels)', 1, 1, 3, 1, 'Blocks it takes to fill') }, buildMesh: pitMesh, colliders: (p) => { const d = clamp(Math.round(num(p, 'depth', 1)), 1, 3) * H0; return [box(C0, 0.3, C0, [0, -d - 0.3, 0])]; } }),
  PZ({ id: 'pz_ice_tile', label: 'Ice Tile', category: 'land', size: [2, 0.1, 2], tags: ['ice', 'slippery', 'slide'], description: 'Slippery floor: a block pushed onto it keeps sliding across ice. The hero skids too.' + CELL_TIP, props: {}, buildMesh: iceTileMesh, colliders: () => [box(C0 - 0.16, TILE_H, C0 - 0.16, [0, 0, 0], { ice: true })] }),
  PZ({ id: 'pz_oneway_tile', label: 'One-Way Tile', category: 'land', size: [2, 0.1, 2], tags: ['oneway', 'arrow', 'direction'], description: 'Crossed only in its arrow direction (rotate the part to aim it), by blocks and the hero alike: order matters.' + CELL_TIP, props: {}, buildMesh: onewayMesh, colliders: tileCol }),
  PZ({ id: 'pz_conveyor', label: 'Conveyor Tile', category: 'land', size: [2, 0.2, 2], tags: ['conveyor', 'belt', 'turn'], description: 'After every move, carries the stack standing on it one cell along its arrows (rotate to aim). Turn-based, so it is a puzzle, not a reflex test.' + CELL_TIP, props: {}, buildMesh: conveyorMesh, colliders: () => [box(C0 - 0.12, 0.1, C0 - 0.12)] }),
  PZ({ id: 'pz_turntable', label: 'Turntable', category: 'land', size: [2, 0.2, 2], tags: ['turntable', 'rotate', 'redirect'], description: 'A block that slides onto it is turned 90 degrees (clockwise or not) and sent one cell further.' + CELL_TIP, props: { turn: S('Turn', ['cw', 'ccw'], 'cw', 'Clockwise or counter-clockwise (seen from above)') }, buildMesh: turntableMesh, colliders: () => [box(C0 - 0.12, 0.06, C0 - 0.12)] }),
  // targets and switches
  PZ({ id: 'pz_goal', label: 'Goal Tile', category: 'land', size: [2, 0.1, 2], tags: ['goal', 'target', 'sokoban'], description: 'A glowing target. The room is solved when every goal holds a block (by default).' + CELL_TIP, props: { accepts: S('Accepts', ['any', 'crate', 'block', 'heavy', 'ice', 'mirror'], 'any', 'Which block counts on it') }, buildMesh: goalMesh, colliders: tileCol }),
  PZ({ id: 'pz_plate', label: 'Pressure Plate', category: 'land', size: [2, 0.25, 2], tags: ['plate', 'button', 'switch', 'weight'], emits: [], description: 'Pressed while enough weight stands on it (blocks: 1, heavy: 2; the hero counts 1 when allowed). Every plate and receiver on a channel must be satisfied to open its gates.' + CELL_TIP,
    props: { ...CH_PROP('Gates and doors on this channel open while it is pressed'), weight: N('Weight needed', 1, 1, 6, 1, 'Stack blocks to add weight'), hero: B('Hero presses it', true, 'Off: only blocks count (puzzles where the hero cannot hold the door)') }, buildMesh: plateMesh, colliders: tileCol }),
  PZ({ id: 'pz_scale_plate', label: 'Scale Plate', category: 'land', size: [2, 0.25, 2], tags: ['scale', 'weight', 'exact', 'plate'], description: 'Needs EXACTLY its weight (the number on it): too much is as wrong as too little. Stack and mix blocks.' + CELL_TIP,
    props: { ...CH_PROP('Channel it satisfies'), weight: N('Exact weight', 2, 1, 8, 1, 'Blocks weigh 1, heavy blocks 2') }, buildMesh: scaleMesh, colliders: tileCol }),
  PZ({ id: 'pz_color_switch', label: 'Colour Switch', category: 'land', size: [2, 0.4, 2], tags: ['switch', 'colour', 'toggle'], description: 'Flips its colour every time the hero steps on it or a block comes to rest on it: every Colour Gate of that colour rises or sinks.' + CELL_TIP,
    props: { color: S('Colour', COLOR_OPTS, 'red', 'Gates of this colour answer it') }, buildMesh: switchMesh, colliders: tileCol }),
  PZ({ id: 'pz_color_gate', label: 'Colour Gate', category: 'land', size: [2, 3.2, 2], tags: ['gate', 'colour', 'bars'], description: 'Coloured bars: up (blocking) until a switch of its colour flips, then down. Inverted gates do the opposite. Bars never close on a block.' + CELL_TIP,
    props: { color: S('Colour', COLOR_OPTS, 'red', 'Which switch colour drives it'), inverted: B('Starts down', false, 'Down at first, up after a flip') }, buildMesh: cgateMesh, colliders: () => [box(C0 - 0.3, 2 * H0, 0.3)] }),
  PZ({ id: 'pz_gate', label: 'Puzzle Gate', category: 'land', size: [2, 3.6, 0.7], tags: ['gate', 'door', 'channel'], accepts: ['open', 'close'], description: 'A stone door that slides open while its channel is on (every plate, scale and receiver on that channel satisfied). Rotate it to face the way you need.' + CELL_TIP,
    props: { ...CH_PROP('The channel that opens it'), inverted: B('Open when off', false, 'Closes when the channel turns on') }, buildMesh: gateMesh, colliders: () => [box(C0 - 0.6, 2 * H0, 0.3), box(0.3, 2 * H0 + 0.4, 0.6, [-(C0 / 2 - 0.15), 0, 0]), box(0.3, 2 * H0 + 0.4, 0.6, [C0 / 2 - 0.15, 0, 0])] }),
  // light
  PZ({ id: 'pz_emitter', label: 'Beam Lantern', category: 'land', size: [1.3, 1.8, 1.3], tags: ['beam', 'light', 'laser', 'emitter'], description: 'Shines a light beam along the grid in the direction it faces (rotate it). Mirrors, prisms and filters bend, split and colour it; blocks and walls stop it.' + CELL_TIP,
    props: { color: S('Colour', ['white', ...COLOR_OPTS], 'white', 'Beam colour') }, buildMesh: emitterMesh, colliders: () => [box(1.2, 1.4, 1.2)] }),
  PZ({ id: 'pz_mirror', label: 'Turning Mirror', category: 'land', size: [2, 1.6, 1.3], tags: ['mirror', 'beam', 'reflect', 'rotate'], description: 'A fixed mirror on a pivot: reflects beams 90 degrees. Press {action} beside it to turn it (one move). Cranks turn every mirror on their channel.' + CELL_TIP,
    props: { angle: S('Mirror angle', [45, 135], 45, '45 = like /, 135 = like \\ (seen from above, north up)'), channel: S('Crank channel', ['', ...CHANNELS], '', 'A Crank on this channel turns it too (empty = none)') }, buildMesh: mirrorMesh, colliders: () => [box(1.2, 1.4, 1.2)] }),
  PZ({ id: 'pz_prism', label: 'Prism', category: 'land', size: [1.3, 1.6, 1.3], tags: ['prism', 'beam', 'split'], description: 'Splits a beam into two, to its left and right.' + CELL_TIP, props: {}, buildMesh: prismMesh, colliders: () => [box(1.2, 1.4, 1.2)] }),
  PZ({ id: 'pz_filter', label: 'Colour Filter', category: 'land', size: [1.3, 1.6, 1.3], tags: ['filter', 'beam', 'colour', 'glass'], description: 'A beam passing through comes out its colour. Coloured receivers want the right colour.' + CELL_TIP, props: { color: S('Colour', COLOR_OPTS, 'red', 'Colour it gives the beam') }, buildMesh: filterMesh, colliders: () => [box(1.2, 1.4, 1.2)] }),
  PZ({ id: 'pz_receiver', label: 'Beam Receiver', category: 'land', size: [1.3, 1.6, 1.3], tags: ['receiver', 'beam', 'sensor', 'target'], description: 'Lights up when a beam (of its colour) reaches it: satisfies its channel, and beam rooms are solved when every receiver is lit.' + CELL_TIP,
    props: { ...CH_PROP('Channel it satisfies while lit'), color: S('Wants colour', ['any', 'white', ...COLOR_OPTS], 'any', 'Which beam colour lights it') }, buildMesh: receiverMesh, colliders: () => [box(1.2, 1.4, 1.2)] }),
  PZ({ id: 'pz_crank', label: 'Mirror Crank', category: 'land', size: [1.3, 1.8, 1.3], tags: ['crank', 'mirror', 'remote', 'rotate'], description: 'Press {action} beside it: every Turning Mirror on its channel turns at once (one move).' + CELL_TIP, props: { ...CH_PROP('Mirrors with this crank channel turn') }, buildMesh: crankMesh, colliders: () => [box(1.2, 1.4, 1.2)] }),
  // travel
  PZ({ id: 'pz_teleport', label: 'Teleport Pad', category: 'land', size: [2, 0.2, 2], tags: ['teleport', 'portal', 'pair', 'warp'], description: 'Pads with the same letter are a pair: a block that comes to rest on one appears on the other (if it is free); the hero steps on to cross.' + CELL_TIP,
    props: { pair: S('Pair', PAIRS, 'A', 'Pads with the same letter are linked (in a ring when there are more than two)') }, buildMesh: teleportMesh, colliders: () => [box(1.8, 0.12, 1.8)] }),
  // helpers
  PZ({ id: 'pz_reset_button', label: 'Reset Button', category: 'land', size: [2, 0.4, 2], tags: ['reset', 'button', 'restart'], description: 'Step on it to put every piece of the room back where it started (undoable).' + CELL_TIP, props: {}, buildMesh: resetMesh, colliders: tileCol }),
  PZ({ id: 'pz_hint_stone', label: 'Hint Stone', category: 'land', size: [1.3, 2.2, 0.9], tags: ['hint', 'help', 'solver'], description: 'Press {action} beside it: the solver works out the next best move from where you are and points at it (not counted as a move).' + CELL_TIP, props: {}, buildMesh: hintMesh, colliders: () => [box(1.2, 1.4, 0.8)] }),
  PZ({ id: 'pz_scoreboard', label: 'Puzzle Scoreboard', category: 'decor', size: [3.2, 3.2, 0.4], tags: ['scoreboard', 'moves', 'par', 'stars'], description: 'A board showing the moves, par, best and stars of the nearest Puzzle Room (or the one named). Place it outside the grid, by the entrance.',
    props: { room: T('Room name', '', 'Empty = the nearest room'), title: T('Title', '', 'Empty = the room name') }, buildMesh: scoreboardMesh, colliders: () => [box(3.1, 3.2, 0.3)] }),
  PZ({ id: 'pz_reward', label: 'Puzzle Chest', category: 'items', size: [1.5, 2, 1.1], tags: ['reward', 'chest', 'star', 'coins'], description: 'Opens when its room is solved: coins, and a gold star when solved within par. Place it behind the exit.',
    props: { room: T('Room name', '', 'Empty = the nearest room'), coins: N('Coins', 5, 0, 50, 1, 'Coins it gives') }, buildMesh: rewardMesh, colliders: () => [box(1.4, 0.7, 0.95)] }),
];
for (const d of PZ_DEFS) if (d.id !== 'pz_room' && d.id !== 'pz_scoreboard' && d.id !== 'pz_reward') d.cellPiece = true;

// ================================================================================================================ sample rooms (ramping)
// map rows include the rim ('#', 'E' entrance gap, 'X' exit gap). Legend: src/packs/heads/puzzle.js PZ_LEGEND (+ per-room overrides).
export const PZ_SAMPLES = [
  { name: 'First Push', blurb: 'Walk into the crate to push it onto the goal.', map: ['##X##', '#.g.#', '#...#', '#.C.#', '#...#', '##E##'] },
  { name: 'Around the Pillar', blurb: 'Crates only move the way you push: get behind them.', map: ['###X###', '#.....#', '#...g.#', '#.#...#', '#..C..#', '#.....#', '###E###'] },
  { name: 'Pull Back', blurb: 'Hold {action} next to a handled block and back away to pull it off the wall.', map: ['###X###', '#B.#..#', '#..#..#', '#g....#', '#.....#', '###E###'] },
  { name: 'Fill the Gap', blurb: 'A block pushed into a pit fills it: then the crate can cross.', map: ['###X###', '#..g..#', '#ooooo#', '#.....#', '#.B.C.#', '#.....#', '###E###'] },
  { name: 'Slippery Square', blurb: 'Ice blocks slide until something stops them. Park a stopper first, then let it slide onto the frosty goal.', map: ['#####X#', '#.....#', '#..g..#', '#.....#', '#.I.B.#', '#.....#', '#E#####'], legend: { g: [['pz_goal', { accepts: 'ice' }]] } },
  { name: 'Heavy Matters', blurb: 'The scale wants exactly 2: one heavy block, or two blocks stacked... here, the heavy one. Its gate frees the crate.', map: ['###X###', '#..g..#', '##DDD##', '#..C..#', '#.....#', '#.H..W#', '#.....#', '###E###'] },
  { name: 'Red, Blue', blurb: 'Stepping on a switch flips every gate of its colour.', map: ['#####X#', '#g...g#', '#RR.UU#', '#.C.C.#', '#.....#', '#r...u#', '#.....#', '###E###'] },
  { name: 'One Way Street', blurb: 'Arrow tiles are crossed one way only, by crates and by you. The goals must be reached from the side.', map: ['###X###', '#g...g#', '#v...v#', '#.C.C.#', '#.>.<.#', '#.....#', '###E###'] },
  { name: 'Hall of Mirrors', blurb: 'Press {action} at a mirror to turn it. Light the receiver.', map: ['#####X#', '#e../.#', '#.....#', '#./...#', '#.../x#', '#.....#', '#E#####'], legend: { e: [['pz_emitter', { color: 'white' }, 'E']] } },
  { name: 'Split Decision', blurb: 'A prism splits the beam left and right. Push and turn the two mirror blocks so both halves find a receiver.', map: ['###X###', '#x...x#', '#.....#', '#..p..#', '#.....#', '#.me.n#', '#.....#', '###E###'], legend: { e: [['pz_emitter', { color: 'white' }, 'N']] } },
  { name: 'Teleport Yard', blurb: 'A crate that comes to rest on a pad comes out of its twin. You can use the pads too, when the far one is free.', map: ['###X###', '#gT.tg#', '#.....#', '###o###', '#.....#', '#.T.t.#', '#.C.C.#', '#.....#', '###E###'] },
  { name: 'Grand Works', blurb: 'Move the mirror block out of the light so the receiver opens the gate, then send the crate round the turntable.', map: ['#######X##', '#g..D...##', '######..##', '#..C..y.##', '#.......##', '#e.m.cccx#', '#.......##', '####E#####'], legend: { e: [['pz_emitter', { color: 'white' }, 'E']], c: [['pz_conveyor', null, 'E']], y: [['pz_turntable', { turn: 'ccw' }]] } },
];
// lay a set of sample rooms out around a plaza: entrance faces the plaza, a chest behind every exit
function gallery() {
  const parts = []; let n = 0; const id = (k) => 'tw_' + k + '_' + (n++);
  const P = (type, pos, o = {}) => parts.push({ id: o.id || id(type), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  P('ground_slab', [0, 0, 0], { scale: [16, 1, 3] });
  P('start', [0, 1, 0], { yaw: 0 });
  P('signpost', [3, 1, 3], { yaw: 0, props: { text: 'The Twelve Doors: twelve puzzle rooms, easiest on the left. {swap} undoes a move; hold it to reset.' } });
  const ROW = 6; const pitch = 20;
  PZ_SAMPLES.forEach((s, k) => {
    const north = k < ROW; const col = north ? k : k - ROW; const x = (col - (ROW - 1) / 2) * pitch; const yaw = north ? 0 : 180;
    const zc = (north ? -1 : 1) * (12 + roomDepth(s.map) / 2); const S2 = pzRoom({ map: s.map, legend: s.legend, at: [x, 1.25, zc], yaw, id: 'tw' + (k + 1), name: `${k + 1}. ${s.name}`, par: PAR[k] || 0 });
    parts.push(...S2.parts);
    // a path from the plaza to the entrance, and a ledge + chest behind the exit
    const dz = north ? -1 : 1; const half = S2.size[1] / 2;
    P('ground_slab', [x, 0, zc - dz * 0], { scale: [S2.size[0] / 8 + 0.4, 1, S2.size[1] / 8 + 1.2] });
    P('pz_scoreboard', [x + 4.2, 1, dz * 9.5], { yaw: north ? 180 : 0, props: { room: `${k + 1}. ${s.name}` } });
    P('pz_reward', [x, 1, zc + dz * (half + 3.2)], { yaw: north ? 180 : 0, props: { room: `${k + 1}. ${s.name}`, coins: 3 + k } });
  });
  return { version: 1, name: 'The Twelve Doors', settings: { sky: 'day', killY: -30, timeLimit: 0, showcase: 'Puzzle Rooms' }, parts };
}
const roomDepth = (map) => (map.length - 1) * 2;
// par of each sample room (proven by dev/qa/k3_puzzle.mjs with the solver)
export const PZ_PARS = [2, 3, 2, 7, 6, 5, 8, 10, 2, 7, 4, 10];
const PAR = PZ_PARS;
// "Lightworks Yard": one room per view. Top-down sokoban, a side-view stacking climb (1 row deep, jumping on), a free-3D beam hall
function yard() {
  const parts = []; let n = 0; const P = (type, pos, o = {}) => parts.push({ id: o.id || 'ly_' + type + '_' + (n++), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  P('ground_slab', [0, 0, 10], { scale: [9, 1, 6] }); P('start', [0, 1, 26], { yaw: 180 });
  P('signpost', [3, 1, 24], { yaw: 180, props: { text: 'Lightworks Yard: a top-down room, a side-view climb and a hall of light.' } });
  const top = pzRoom({ id: 'lyA', at: [-20, 1.25, 6], name: 'Courtyard (top-down)', par: 6, props: { camera: 'top', floor: 'temple' },
    map: ['####X####', '#.......#', '#.C.#.C.#', '#..g.g..#', '#.#...#.#', '#..C.g..#', '#.......#', '####E####'] });
  const side = pzRoom({ id: 'lyB', at: [0, 1.25, 4], name: 'Stack Climb (side view)', par: 2, props: { camera: 'side', jump: true, floor: 'wood', wallHeight: 4, solve: 'goals', exit: 'E', entrance: 'W' },
    legend: { L: [['pz_ledge', { height: 2 }]], K: [['pz_ledge', { height: 2 }], ['pz_crate']] },
    map: ['##########', 'E.B.LKg..X', '##########'] });
  const hall = pzRoom({ id: 'lyC', at: [22, 1.25, 6], name: 'Hall of Light', par: 6, props: { floor: 'night' },
    legend: { e: [['pz_emitter', { color: 'white' }, 'E']], f: [['pz_filter', { color: 'blue' }]], x: [['pz_receiver', { channel: 'A', color: 'blue' }]], '/': [['pz_mirror', { angle: 45, channel: 'A' }]], k: [['pz_crank', { channel: 'A' }]] },
    map: ['####X####', '#e..f../#', '#.......#', '#..m....#', '#x......#', '#......k#', '####E####'] });
  parts.push(...top.parts, ...side.parts, ...hall.parts);
  P('ground_slab', [22, 0, 6], { scale: [1.6, 1, 1.5] }); P('ground_slab', [-20, 0, 6], { scale: [2.1, 1, 2] }); P('ground_slab', [0, 0, 4], { scale: [3, 1, 0.8] });
  P('pz_reward', [-20, 1, -6.5], { props: { room: 'Courtyard (top-down)' } }); P('pz_reward', [10.5, 1, 4], { yaw: 90, props: { room: 'Stack Climb (side view)' } }); P('pz_reward', [22, 1, -4], { props: { room: 'Hall of Light' } });
  return { version: 1, name: 'Lightworks Yard', settings: { sky: 'sunset', killY: -30, timeLimit: 0, showcase: 'Puzzle Rooms' }, parts };
}
export const puzzleShowcase = () => [gallery(), yard()];
export { gallery as puzzleGallery, yard as puzzleYard };

export default PZ_DEFS;
