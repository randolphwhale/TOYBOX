// V1-03 Feel stream owns. Vertical kit: climbables and wall-kick shafts (PLAN3 3.6, feel.md section 6).
// Every climbable is a NON-SOLID sensor collider carrying `climb: 'ladder'|'net'|'pole'|'bars'|'rope'` (desc.climb and
// flags.climb); the hero's climbing states live in src/play/player/climb.js and read the collider geometry:
//   ladder / net : box centred on the climbing plane (local z = 0), the hero hangs `standoff` in front of / behind it
//   pole / rope  : cylinder around the axis (rope: anchor = collider top)
//   bars         : box under the grip line (grip = collider top - desc.grip)
// Lengths are props (metres, any length: rungs / mesh cells / vines tile instead of stretching), so scaleMode is 'none'
// and `measures` (src/parts/measures.js) puts them under Placement and on the size arrows.
// Climbables accept $motion (a ladder on a moving platform, a rope hanging from an airship): the hero follows the live collider.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Mech, num, bool, str, hurtPlayer, distToPlayer, getPlayer, toWorld, V3 } from './mech_util.js';
import { box, cyl, netWeave } from '../collision/shapes.js';

const DEG = Math.PI / 180;
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
const P = (part, k, d, a, b) => clampN(num(part, k, d), a, b);
const climbSensor = (kind, desc) => ({ ...desc, climb: kind, flags: { solid: false, sensor: true, climb: kind, ...(desc.flags || {}) } });
const sBox = (kind, w, h, d, offset, extra = {}) => climbSensor(kind, { shape: 'box', offset, half: [w / 2, d / 2], h, ...extra });
const sCyl = (kind, r, h, offset, extra = {}) => climbSensor(kind, { shape: 'cyl', offset, radius: r, h, ...extra });

// ---------- geometry helpers (merged: a 64 m ladder is still 2 draw calls) ----------
function geoBox(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx || ry || rz) g.rotateX(rx).rotateY(ry).rotateZ(rz); g.translate(x, y, z); return g; }
function geoCyl(r, len, x, y, z, axis = 'y', seg = 8) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z); return g;
}
function merged(kit, geos, color, opts) {
  const list = geos.filter(Boolean).map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of list) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); }
  const geo = list.length ? mergeGeometries(list, false) : new THREE.BufferGeometry();
  return kit.mesh(geo, color, opts);
}
const STYLE = {
  wood: { rail: 'wood', rung: 'woodDark' }, metal: { rail: 'metalDark', rung: 'metal' }, rope: { rail: 0xc9a46a, rung: 0xb58a4c },
  candy: { rail: 'pink', rung: 'white' }, gold: { rail: 'gold', rung: 'yellow' },
};

// =====================================================================================================================
// Ladder
// =====================================================================================================================
function ladderMesh(part, kit) {
  const L = P(part, 'length', 4, 0.5, 64), W = P(part, 'width', 0.9, 0.5, 3), st = STYLE[str(part, 'style', 'wood', Object.keys(STYLE))] || STYLE.wood;
  const rope = str(part, 'style', 'wood') === 'rope';
  const g = kit.group();
  const rails = [], rungs = [];
  for (const sx of [-1, 1]) rails.push(rope ? geoCyl(0.035, L, sx * W / 2, L / 2, 0, 'y', 6) : geoBox(0.09, L, 0.11, sx * W / 2, L / 2, 0));
  const n = Math.max(1, Math.floor((L - 0.15) / 0.3));
  for (let i = 0; i < n; i++) rungs.push(geoCyl(rope ? 0.04 : 0.038, W, 0, 0.25 + i * ((L - 0.35) / Math.max(1, n - 1 || 1)), 0, 'x', 8));
  g.add(merged(kit, rails, st.rail)); g.add(merged(kit, rungs, st.rung));
  // top hooks (reads as "climb over here")
  for (const sx of [-1, 1]) { const h = kit.box(0.09, 0.08, 0.32, st.rail); h.position.set(sx * W / 2, L - 0.04, -0.12); g.add(h); }
  return g;
}
const ladder = {
  id: 'ladder', goesOn: ['floor', 'wall'], category: 'contraptions', label: 'Ladder', tags: ['climb', 'vertical'], tier: 0,
  description: 'Climb up and down (forward / back). Jump leaps off, crouch slides down; at the top you vault onto the ledge behind it. Any length',
  size: [0.9, 4, 0.2], scaleMode: 'none', measures: { x: 'width', y: 'length' },
  props: {
    length: { type: 'number', label: 'Length (m)', default: 4, min: 0.5, max: 64, step: 0.5, soft: [1, 16], hard: [0.5, 64], tip: 'Height of the ladder; rungs repeat every 30 cm' },
    width: { type: 'number', label: 'Width (m)', default: 0.9, min: 0.5, max: 3, step: 0.1, tip: 'Distance between the rails' },
    style: { type: 'select', label: 'Style', options: Object.keys(STYLE), default: 'wood', tip: 'Wood, metal, rope, candy or gold' },
  },
  buildMesh: ladderMesh,
  colliders: (part) => { const L = P(part, 'length', 4, 0.5, 64), W = P(part, 'width', 0.9, 0.5, 3); return [sBox('ladder', W + 0.1, L, 1.0, [0, 0, 0], { standoff: 0.42 })]; },
};

// =====================================================================================================================
// Climbing net / climbing wall / vines (free 2D climbing on a vertical surface)
// =====================================================================================================================
function netMesh(part, kit, defStyle = 'rope') {
  const W = P(part, 'width', 3, 0.6, 32), H = P(part, 'height', 4, 0.6, 32);
  const style = str(part, 'style', defStyle, ['rope', 'vine', 'grid', 'holds']);
  const frame = bool(part, 'frame', defStyle !== 'vine');
  const g = kit.group();
  if (style === 'vine') {
    const stems = [], leaves = [];
    const nx = Math.max(2, Math.round(W / 0.45));
    for (let i = 0; i < nx; i++) {
      const x = -W / 2 + 0.2 + (i * (W - 0.4)) / Math.max(1, nx - 1), wob = (i % 3) * 0.07;
      const segLen = Math.max(0.5, (nx * H) / 2400); // triangle budget: <= ~2400 stem segments however big the curtain is
      const segs = Math.max(2, Math.round(H / segLen));
      for (let k = 0; k < segs; k++) { const y0 = (k * H) / segs, y1 = ((k + 1) * H) / segs, xo = Math.sin(k * 1.7 + i) * 0.06 + wob; stems.push(geoBox(0.06, y1 - y0 + 0.02, 0.06, x + xo, (y0 + y1) / 2, 0.02)); if ((k + i) % 2 === 0) leaves.push(geoBox(0.22, 0.03, 0.14, x + xo + 0.1 * (k % 2 ? 1 : -1), y0 + 0.25, 0.06, 0.5, 0, (k % 2 ? 1 : -1) * 0.6)); }
    }
    g.add(merged(kit, stems, 0x3d8a2e)); g.add(merged(kit, leaves, 'leaf'));
  } else if (style === 'holds') {
    const wall = kit.box(W, H, 0.2, 'stone'); wall.position.z = -0.12; g.add(wall);
    const holds = []; let k = 0;
    const sp = Math.max(1, Math.sqrt((W * H) / (0.42 * 0.45) / 3000)); // <= ~3000 holds
    for (let y = 0.4; y < H - 0.1; y += 0.42 * sp) for (let x = -W / 2 + 0.25; x < W / 2 - 0.1; x += 0.45 * sp) { k++; const j = ((k * 37) % 7) / 7; holds.push(geoBox(0.14 + j * 0.06, 0.1, 0.08, x + (j - 0.5) * 0.18, y + (j - 0.5) * 0.1, 0.02, 0, 0, j * 1.2)); }
    g.add(merged(kit, holds, 'orange'));
  } else {
    const c = style === 'grid' ? 'metalDark' : 0xd9b47a, r = style === 'grid' ? 0.025 : 0.03, cell = style === 'grid' ? 0.3 : 0.4;
    const lines = [];
    for (let x = -W / 2; x <= W / 2 + 1e-3; x += cell) lines.push(geoCyl(r, H, x, H / 2, 0, 'y', 5));
    for (let y = 0.05; y <= H + 1e-3; y += cell) lines.push(geoCyl(r, W, 0, y, 0, 'x', 5));
    g.add(merged(kit, lines, c));
  }
  if (frame && style !== 'holds') {
    const fr = [geoBox(0.14, H + 0.2, 0.14, -W / 2 - 0.08, (H + 0.2) / 2, 0), geoBox(0.14, H + 0.2, 0.14, W / 2 + 0.08, (H + 0.2) / 2, 0), geoBox(W + 0.3, 0.14, 0.14, 0, H + 0.13, 0)];
    g.add(merged(kit, fr, style === 'vine' ? 'woodDark' : style === 'grid' ? 'metal' : 'wood'));
  }
  return g;
}
const netProps = (style) => ({
  width: { type: 'number', label: 'Width (m)', default: 3, min: 0.6, max: 32, step: 0.5, soft: [1, 12], hard: [0.6, 32], tip: 'Climbable width; the mesh repeats' },
  height: { type: 'number', label: 'Height (m)', default: 4, min: 0.6, max: 32, step: 0.5, soft: [1, 16], hard: [0.6, 32], tip: 'Climbable height; vault onto a ledge at the top' },
  style: { type: 'select', label: 'Look', options: ['rope', 'vine', 'grid', 'holds'], default: style, tip: 'Rope net, hanging vines, metal grid or a climbing wall with holds' },
  frame: { type: 'bool', label: 'Frame', default: true, tip: 'Posts and a top bar around the net' },
});
const netColliders = (part) => { const W = P(part, 'width', 3, 0.6, 32), H = P(part, 'height', 4, 0.6, 32); return [sBox('net', W, H, 1.0, [0, 0, 0], { standoff: 0.42 })]; };
// a rope net is solid: Lad climbs it, stands on its top bar and never falls through it. Vines are foliage and stay open.
const weaveCols = (W, H, frame, z = 0) => netWeave(W + (frame ? 0.3 : 0), H + (frame ? 0.2 : 0), [0, 0, z]);
const ropeNetColliders = (part) => [...netColliders(part), weaveCols(P(part, 'width', 3, 0.6, 32), P(part, 'height', 4, 0.6, 32), bool(part, 'frame', true))];
const climbNet = {
  id: 'climb_net', goesOn: ['floor', 'wall'], category: 'contraptions', label: 'Climbing Net', tags: ['climb', 'vertical'], tier: 0,
  description: 'Climb in any direction. Jump off or leap sideways, hold Crouch to slide and use Let go to drop. Attack spins round to the other side. Nobody falls or runs through it.',
  size: [3, 4, 0.2], scaleMode: 'none', measures: { x: 'width', y: 'height' }, props: netProps('rope'), buildMesh: (part, kit) => netMesh(part, kit), colliders: ropeNetColliders,
};
const climbVines = {
  id: 'climb_vines', goesOn: ['floor', 'wall'], category: 'contraptions', label: 'Climbing Vines', tags: ['climb', 'vertical', 'nature'], tier: 0,
  description: 'A curtain of vines to climb in any direction. Jump off, hold Crouch to slide or use Let go to drop. Spin through free-hanging vines.',
  size: [3, 4, 0.2], scaleMode: 'none', measures: { x: 'width', y: 'height' }, props: { ...netProps('vine'), frame: { type: 'bool', label: 'Frame', default: false, tip: 'Wooden posts around the vines' } },
  buildMesh: (part, kit) => netMesh(part, kit, 'vine'), colliders: netColliders,
};
const climbWall = {
  id: 'climb_wall', goesOn: ['floor', 'wall'], category: 'contraptions', label: 'Climbing Wall', tags: ['climb', 'vertical'], tier: 1,
  description: 'A solid wall studded with holds: climb its face in any direction, vault over the top',
  size: [3, 4, 0.3], scaleMode: 'none', measures: { x: 'width', y: 'height' }, props: { ...netProps('holds') },
  buildMesh: (part, kit) => netMesh(part, kit, 'holds'),
  colliders: (part) => { const W = P(part, 'width', 3, 0.6, 32), H = P(part, 'height', 4, 0.6, 32); return [box(W, H, 0.2, [0, 0, -0.12]), sBox('net', W, H, 0.8, [0, 0, 0.18], { standoff: 0.22 })]; },
};

// =====================================================================================================================
// Pole (climb, orbit, perch on top, pole-top jump)
// =====================================================================================================================
function poleMesh(part, kit) {
  const H = P(part, 'height', 5, 1, 64), st = str(part, 'style', 'metal', ['metal', 'wood', 'candy', 'bamboo']);
  const g = kit.group();
  const col = { metal: 'metal', wood: 'wood', candy: 'white', bamboo: 0x9ccc5a }[st];
  const p = kit.cyl(0.11, 0.11, H, col, 12); g.add(p);
  if (st === 'candy') { const rings = []; for (let y = 0.2; y < H; y += 0.5) rings.push(geoCyl(0.115, 0.18, 0, y, 0, 'y', 12)); g.add(merged(kit, rings, 'red')); }
  if (st === 'bamboo') { const rings = []; for (let y = 0.6; y < H; y += 0.8) rings.push(geoCyl(0.13, 0.05, 0, y, 0, 'y', 10)); g.add(merged(kit, rings, 0x7aa83e)); }
  const base = kit.cyl(0.32, 0.38, 0.12, 'metalDark', 16); g.add(base);
  const cap = kit.sphere(0.16, st === 'candy' ? 'red' : 'yellow'); cap.position.y = H - 0.06; g.add(cap);
  return g;
}
const climbPole = {
  id: 'climb_pole', category: 'contraptions', label: 'Climbing Pole', tags: ['climb', 'vertical'], tier: 0,
  description: 'Grab it, climb up and down, left / right circles around it. At the top you perch: jump from there for a big pole-top jump',
  size: [0.7, 5, 0.7], scaleMode: 'none', measures: { y: 'height' },
  props: {
    height: { type: 'number', label: 'Height (m)', default: 5, min: 1, max: 64, step: 0.5, soft: [2, 16], hard: [1, 64], tip: 'Pole height' },
    style: { type: 'select', label: 'Style', options: ['metal', 'wood', 'candy', 'bamboo'], default: 'metal', tip: 'Look of the pole' },
  },
  buildMesh: poleMesh,
  colliders: (part) => { const H = P(part, 'height', 5, 1, 64); return [cyl(0.12, H - 0.05, [0, 0, 0]), sCyl('pole', 0.6, H, [0, 0, 0], { standoff: 0.5 })]; },
};

// =====================================================================================================================
// Monkey bars and ceiling grate (hand-over-hand under the grip line)
// =====================================================================================================================
function barsMesh(part, kit) {
  const L = P(part, 'length', 6, 1, 64), Hb = P(part, 'barHeight', 3.2, 2, 16), W = 1.0;
  const g = kit.group(); const rails = [], rungs = [], posts = [];
  for (const sx of [-1, 1]) rails.push(geoBox(0.08, 0.1, L, sx * W / 2, Hb + 0.05, 0));
  const n = Math.max(2, Math.round(L / 0.4));
  for (let i = 0; i <= n; i++) rungs.push(geoCyl(0.035, W, 0, Hb, -L / 2 + (i * L) / n, 'x', 8));
  if (bool(part, 'posts', true)) for (const sz of [-1, 1]) for (const sx of [-1, 1]) posts.push(geoBox(0.1, Hb + 0.15, 0.1, sx * (W / 2 + 0.05), (Hb + 0.15) / 2, sz * (L / 2 + 0.05)));
  g.add(merged(kit, rails, 'metalDark')); g.add(merged(kit, rungs, 'yellow')); if (posts.length) g.add(merged(kit, posts, 'metalDark'));
  return g;
}
const monkeyBars = {
  id: 'monkey_bars', category: 'contraptions', label: 'Monkey Bars', tags: ['climb', 'vertical'], tier: 0,
  description: 'Jump up (holding jump) to grab the bars, then swing hand over hand. Jump swings off forward, crouch lets go',
  size: [1, 3.4, 6], scaleMode: 'none', measures: { y: 'barHeight', z: 'length' },
  props: {
    length: { type: 'number', label: 'Length (m)', default: 6, min: 1, max: 64, step: 0.5, soft: [2, 24], hard: [1, 64], tip: 'Length along the arrow' },
    barHeight: { type: 'number', label: 'Bar height (m)', default: 3.2, min: 2, max: 16, step: 0.1, tip: '3.2 m = reachable with a plain jump' },
    posts: { type: 'bool', label: 'Posts', default: true, tip: 'Support posts at the ends (turn off to hang the bars from something)' },
  },
  buildMesh: barsMesh,
  colliders: (part) => {
    const L = P(part, 'length', 6, 1, 64), Hb = P(part, 'barHeight', 3.2, 2, 16), out = [sBox('bars', 1.1, 2.55, L, [0, Hb - 2.3, 0], { grip: 0.25 })];
    if (bool(part, 'posts', true)) for (const sz of [-1, 1]) for (const sx of [-1, 1]) out.push(box(0.12, Hb + 0.15, 0.12, [sx * 0.55, 0, sz * (L / 2 + 0.05)]));
    return out;
  },
};
function grateMesh(part, kit) {
  const W = P(part, 'width', 4, 1, 32), D = P(part, 'depth', 4, 1, 32), Hb = P(part, 'barHeight', 3.2, 2, 16);
  const g = kit.group(); const bars = [];
  for (let x = -W / 2; x <= W / 2 + 1e-3; x += 0.35) bars.push(geoBox(0.05, 0.08, D, x, Hb + 0.04, 0));
  for (let z = -D / 2; z <= D / 2 + 1e-3; z += 0.7) bars.push(geoBox(W, 0.06, 0.05, 0, Hb + 0.03, z));
  const frame = [geoBox(W + 0.2, 0.16, 0.12, 0, Hb + 0.08, -D / 2 - 0.06), geoBox(W + 0.2, 0.16, 0.12, 0, Hb + 0.08, D / 2 + 0.06), geoBox(0.12, 0.16, D, -W / 2 - 0.06, Hb + 0.08, 0), geoBox(0.12, 0.16, D, W / 2 + 0.06, Hb + 0.08, 0)];
  // Recessed mesh backing supports feet between the wide crossbars.
  g.add(kit.at(kit.box(W, .035, D, kit.mat(0x6a7785,{transparent:true,opacity:.45})),0,Hb,0));
  g.add(merged(kit, bars, 'metal')); g.add(merged(kit, frame, 'metalDark'));
  return g;
}
const ceilingGrate = {
  id: 'ceiling_grate', category: 'contraptions', label: 'Ceiling Grate', tags: ['climb', 'vertical'], tier: 1,
  description: 'A walkable grate you can also hang under and cross hand over hand in any direction',
  size: [4, 3.4, 4], scaleMode: 'none', measures: { x: 'width', y: 'barHeight', z: 'depth' },
  props: {
    width: { type: 'number', label: 'Width (m)', default: 4, min: 1, max: 32, step: 0.5, tip: 'Size across' },
    depth: { type: 'number', label: 'Depth (m)', default: 4, min: 1, max: 32, step: 0.5, tip: 'Size along the arrow' },
    barHeight: { type: 'number', label: 'Height (m)', default: 3.2, min: 2, max: 16, step: 0.1, tip: 'Height of the grate above the part origin' },
  },
  buildMesh: grateMesh,
  colliders: (part) => { const W = P(part, 'width', 4, 1, 32), D = P(part, 'depth', 4, 1, 32), Hb = P(part, 'barHeight', 3.2, 2, 16); return [box(W + 0.2, 0.16, D + 0.2, [0, Hb, 0]), sBox('bars', W, 2.3, D, [0, Hb - 2.3, 0], { grip: 0.02 })]; },
};

// =====================================================================================================================
// Swinging rope (pendulum; up / down climbs, left / right pumps, jump releases)
// =====================================================================================================================
const ropeLen = (part) => P(part, 'length', 5, 1, 32);
const ropeTop = (part) => Math.max(ropeLen(part) + 0.5, P(part, 'anchor', 7, 1.5, 64));
function ropeMesh(part, kit) {
  const L = ropeLen(part), A = ropeTop(part);
  const g = kit.group();
  const piv = kit.group(); piv.position.y = A; g.add(piv);
  const segs = []; const n = Math.max(2, Math.round(L / 0.25));
  for (let i = 0; i < n; i++) { const y = -(i + 0.5) * (L / n); segs.push(geoCyl(0.05, L / n * 0.98, 0, y, 0, 'y', 6)); if (i % 2 === 0) segs.push(geoBox(0.07, 0.04, 0.07, 0, y, 0, 0, 0.8, 0)); }
  piv.add(merged(kit, segs, 0xc9a46a));
  const knot = kit.sphere(0.1, 0xa8823f); knot.position.y = -L - 0.1; piv.add(knot);
  const ring = kit.torus(0.09, 0.025, 'metalDark'); ring.rotation.x = Math.PI / 2; ring.position.y = -0.05; piv.add(ring);
  if (bool(part, 'frame', true)) {
    const fr = [geoBox(0.18, A + 0.2, 0.18, -1.3, (A + 0.2) / 2, 0), geoBox(0.18, A + 0.2, 0.18, 1.3, (A + 0.2) / 2, 0), geoBox(2.8, 0.2, 0.2, 0, A + 0.1, 0)];
    g.add(merged(kit, fr, 'woodDark'));
  }
  g.userData.refs = { piv };
  return g;
}
class SwingRope2 extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rider = null; this.th = 0; this.om = 0; this.ax = 1; this.az = 0; this.sway = P(part, 'sway', 8, 0, 30) * DEG; this.ph = (this.pos.x * 0.37 + this.pos.z * 0.71) % 6.28; }
  step(dt) {
    const piv = this.refs.piv; if (!piv) return;
    const L = ropeLen(this.part);
    if (this.rider) { // follow the hero's swing (world swing plane -> local)
      const R = this.rider; this.th = R.th; this.om = R.om;
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); this.ax = R.dx * c + R.dz * s; this.az = -R.dx * s + R.dz * c;
    } else { // free pendulum, settling into a gentle idle sway
      const g = 9.8; this.om += (-(g / L) * Math.sin(this.th) - 0.6 * this.om) * dt; this.th += this.om * dt;
      if (Math.abs(this.th) < 0.05 && Math.abs(this.om) < 0.1) { this.th = this.sway * Math.sin(this.t * 1.3 + this.ph) * 0.5; this.ax = 1; this.az = 0; }
    }
    _dir.set(this.ax * Math.sin(this.th), -Math.cos(this.th), this.az * Math.sin(this.th)).normalize();
    piv.quaternion.setFromUnitVectors(_down, _dir);
  }
}
const _dir = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0);
const climbRope = {
  id: 'climb_rope', category: 'contraptions', label: 'Climbing Rope', tags: ['climb', 'vertical'], tier: 0,
  description: 'Catch it mid-air: up / down climbs, left / right pumps the swing, crouch slides, jump lets go with the swing\'s speed. Chain several for a swing course',
  size: [2.8, 7, 0.4], scaleMode: 'none', measures: { y: 'anchor', also: ['length'] },
  sizeFor: (part) => [bool(part, 'frame', true) ? 2.8 : 0.5, ropeTop(part), 0.4], // a rope longer than the frame lifts it
  props: {
    length: { type: 'number', label: 'Rope length (m)', default: 5, min: 1, max: 32, step: 0.5, tip: 'A longer rope swings wider' },
    anchor: { type: 'number', label: 'Anchor height (m)', default: 7, min: 1.5, max: 64, step: 0.5, tip: 'Where the rope hangs from (above the part origin)' },
    frame: { type: 'bool', label: 'Frame', default: true, tip: 'Wooden gallows frame (turn off to hang it from a ceiling or a mover)' },
    sway: { type: 'number', label: 'Idle sway (deg)', default: 8, min: 0, max: 30, step: 1, tip: 'Gentle swing while nobody holds it' },
  },
  buildMesh: ropeMesh,
  colliders: (part) => {
    const L = ropeLen(part), A = ropeTop(part), out = [sCyl('rope', 0.45, L, [0, A - L, 0])];
    if (bool(part, 'frame', true)) for (const sx of [-1, 1]) out.push(box(0.2, A + 0.2, 0.2, [sx * 1.3, 0, 0]));
    return out;
  },
  create: (part, ctx) => new SwingRope2(part, ctx),
};

// =====================================================================================================================
// Wall-kick shaft (two facing walls; surface Normal / Grippy / Slick)
// =====================================================================================================================
function shaftMesh(part, kit) {
  const G = P(part, 'gap', 3, 1.5, 8), H = P(part, 'height', 8, 2, 64), D = P(part, 'depth', 3, 1, 8), surf = str(part, 'surface', 'normal', ['normal', 'grip', 'slick']);
  const g = kit.group();
  const c = surf === 'slick' ? 'ice' : surf === 'grip' ? 0x9b7b5a : 'stone';
  const walls = [geoBox(0.5, H, D, -(G / 2 + 0.25), H / 2, 0), geoBox(0.5, H, D, G / 2 + 0.25, H / 2, 0)];
  g.add(merged(kit, walls, c, surf === 'slick' ? { roughness: 0.15 } : undefined));
  const marks = [];
  for (let y = 0.8; y < H - 0.3; y += 1.6) for (const sx of [-1, 1]) { marks.push(geoBox(0.04, 0.12, D * 0.7, sx * (G / 2 + 0.01), y, 0)); if (surf === 'grip') for (let z = -D / 2 + 0.3; z < D / 2 - 0.2; z += 0.45) marks.push(geoBox(0.05, 0.08, 0.08, sx * G / 2, y + 0.4, z)); }
  g.add(merged(kit, marks, surf === 'slick' ? 'white' : surf === 'grip' ? 'orange' : 'yellow'));
  return g;
}
const wallkickShaft = {
  id: 'wallkick_shaft', category: 'contraptions', label: 'Wall-Kick Shaft', tags: ['vertical', 'walls'], tier: 1,
  description: 'Two facing walls to kick up between. Grippy walls hold you still for a second; slick walls can\'t be slid or kicked',
  size: [4, 8, 3], scaleMode: 'none', measures: { x: 'gap', y: 'height', z: 'depth' },
  props: {
    gap: { type: 'number', label: 'Gap (m)', default: 3, min: 1.5, max: 8, step: 0.25, tip: '2.5-4 m is comfortable, 6 m is the expert maximum' },
    height: { type: 'number', label: 'Height (m)', default: 8, min: 2, max: 64, step: 0.5, soft: [3, 24], hard: [2, 64], tip: 'Each kick rises about 2.8 m' },
    depth: { type: 'number', label: 'Depth (m)', default: 3, min: 1, max: 8, step: 0.5, tip: 'Wall width along the arrow' },
    surface: { type: 'select', label: 'Wall surface', options: ['normal', 'grip', 'slick'], default: 'normal', tip: 'Normal, Grippy (no sliding for 1 s) or Slick (no wall slide or kick)' },
  },
  buildMesh: shaftMesh,
  colliders: (part) => {
    const G = P(part, 'gap', 3, 1.5, 8), H = P(part, 'height', 8, 2, 64), D = P(part, 'depth', 3, 1, 8), surf = str(part, 'surface', 'normal', ['normal', 'grip', 'slick']);
    const f = surf === 'grip' ? { grip: true } : surf === 'slick' ? { slick: true } : {};
    return [box(0.5, H, D, [-(G / 2 + 0.25), 0, 0], f), box(0.5, H, D, [G / 2 + 0.25, 0, 0], f)];
  },
};

// =====================================================================================================================
// W3-09 Challenge kit: more vertical pieces (ch_ prefix; owner w3_challenge). Same collider conventions as above; timed ones
// are pure functions of the part clock (ctx.time + phase, rule verbs motionStart / motionStop / motionReverse / setSpeed).
// =====================================================================================================================
const CN = (label, d, min, max, step, tip, extra) => ({ type: 'number', label, default: d, min, max, step, tip, ...(extra || {}) });
const CS = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const CB = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const CT = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const phaseP = () => ({ phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1)') });
const modT = (a, n) => ((a % n) + n) % n;
const smoothT = (t) => { t = clampN(t, 0, 1); return t * t * (3 - 2 * t); };
const CHC = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 1, ...o, tags: ['climb', 'vertical', 'challenge', ...(o.tags || [])] });
// clocked Mech: deterministic T, rule verbs
class Timed extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 1; this.run = true; this.T0 = 0; this.base = 0; this.phase = num(part, 'phase', 0); }
  now(cycle = 1) { const t = this.ctx.time || 0; return this.phase * cycle + this.T0 + (this.run ? (t - this.base) * this.k : 0); }
  _rebase(c) { const t = this.ctx.time || 0; this.T0 = this.now(c) - this.phase * c; this.base = t; }
  onRuleAction(verb, args) {
    const c = this.cycle?.() || 1;
    if (verb === 'motionStop') { this._rebase(c); this.run = false; } else if (verb === 'motionStart') { this._rebase(c); this.run = true; }
    else if (verb === 'motionReverse') { this._rebase(c); this.k = -this.k; } else if (verb === 'setSpeed') { this._rebase(c); this.k = Math.sign(this.k || 1) * Math.max(0, +(args?.value ?? 1) || 0); }
    else return false;
    try { this.mover && this.ctx.motion && (verb === 'motionStop' ? this.mover.stop() : verb === 'motionStart' ? this.mover.start() : verb === 'motionReverse' ? this.mover.reverse() : this.mover.setSpeed(+(args?.value ?? 1) || 0)); } catch (e) {}
    return true;
  }
}

// ---------- rope ladder (sways gently, rope rails and wooden planks)
function ropeLadderMesh(part, kit) {
  const L = P(part, 'length', 5, 1, 64), W = P(part, 'width', 0.9, 0.5, 3), g = kit.group(), sw = kit.group(); g.add(sw); sw.position.y = L;
  const rails = [], rungs = [];
  for (const sx of [-1, 1]) rails.push(geoCyl(0.03, L, sx * W / 2, -L / 2, 0, 'y', 6));
  const n = Math.max(1, Math.floor((L - 0.15) / 0.32));
  for (let i = 0; i < n; i++) rungs.push(geoBox(W + 0.06, 0.05, 0.14, 0, -L + 0.25 + i * ((L - 0.35) / Math.max(1, n - 1 || 1)), 0));
  sw.add(merged(kit, rails, 0xc9a46a)); sw.add(merged(kit, rungs, 'wood'));
  const top = [geoBox(W + 0.5, 0.12, 0.25, 0, -0.06, -0.1)]; for (const sx of [-1, 1]) top.push(geoCyl(0.06, 0.2, sx * (W / 2 + 0.12), -0.06, -0.1, 'y', 8));
  sw.add(merged(kit, top, 'woodDark'));
  g.userData.refs = { sw };
  return g;
}
class RopeLadder extends Mech { step() { const s = this.refs.sw; if (s) { s.rotation.x = Math.sin(this.t * 1.1 + this.pos.x) * 0.025 * (this.player && this.standing() ? 0 : 1); s.rotation.z = Math.sin(this.t * 0.8 + this.pos.z) * 0.015; } } }

// ---------- drop ladder (stowed short until its channel turns on / a rule says open or appear)
function dropLadderMesh(part, kit) {
  const L = P(part, 'length', 6, 1, 64), W = 0.9, g = kit.group();
  const housing = [geoBox(W + 0.5, 0.4, 0.5, 0, L + 0.2, -0.1)]; g.add(merged(kit, housing, 'metalDark'));
  const slide = kit.group(); g.add(slide);
  const rails = [], rungs = []; for (const sx of [-1, 1]) rails.push(geoBox(0.08, L, 0.1, sx * W / 2, L / 2, 0));
  const n = Math.max(1, Math.floor((L - 0.15) / 0.3)); for (let i = 0; i < n; i++) rungs.push(geoCyl(0.035, W, 0, 0.25 + i * ((L - 0.35) / Math.max(1, n - 1 || 1)), 0, 'x', 8));
  slide.add(merged(kit, rails, 'metal')); slide.add(merged(kit, rungs, 'yellow'));
  g.userData.refs = { slide };
  return g;
}
class DropLadder extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = P(part, 'length', 6, 1, 64); this.stow = Math.min(this.L, P(part, 'stowed', 1, 0.5, 8)); this.open = bool(part, 'startOpen', false); this.ext = this.open ? 1 : 0; this.ch = str(part, 'channel', 'A'); this._apply(true); }
  onSignal(ch, on) { if (ch === this.ch) this.setOpen(on); }
  onRuleAction(verb) { if (verb === 'open' || verb === 'appear') { this.setOpen(true); return true; } if (verb === 'close' || verb === 'vanish') { this.setOpen(false); return true; } if (verb === 'toggle') { this.setOpen(!this.open); return true; } return false; }
  setOpen(on) { if (this.open === !!on) return; this.open = !!on; this.sfx(on ? 'door' : 'switch', { pitch: 1.2 }); }
  _apply(force) {
    const vis = this.stow + (this.L - this.stow) * smoothT(this.ext); const d = this.colliderDescs[0];
    if (this.refs.slide) this.refs.slide.position.y = this.L - vis;
    if (d) { const want = this.L - vis; if (force || Math.abs(d.offset[1] - want) > 1e-4) { d.offset[1] = want; d.h = vis; this.ctx.world?._refreshOwner?.(this); } }
  }
  step(dt) { const tgt = this.open ? 1 : 0; if (this.ext !== tgt) { this.ext = tgt > this.ext ? Math.min(1, this.ext + dt / 0.6) : Math.max(0, this.ext - dt / 0.8); this._apply(); } }
}

// ---------- spiked pole (spike collars slide up and down the pole on a cycle)
function spikedPoleMesh(part, kit) {
  const g = poleMesh({ props: { height: P(part, 'height', 6, 2, 64), style: 'metal' } }, kit), n = Math.round(P(part, 'collars', 1, 1, 4)); const collars = [];
  for (let i = 0; i < n; i++) { const c = kit.group(); const parts = [geoCyl(0.26, 0.3, 0, 0, 0, 'y', 12)]; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const sp = new THREE.ConeGeometry(0.07, 0.3, 6); sp.rotateZ(-Math.PI / 2); sp.rotateY(-a); sp.translate(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4); parts.push(sp); } c.add(merged(kit, parts.slice(0, 1), 'metalDark')); c.add(merged(kit, parts.slice(1), 'white')); c.position.y = 1 + i; g.add(c); collars.push(c); }
  g.userData.refs = { collars };
  return g;
}
class SpikedPole extends Timed {
  constructor(part, ctx) { super(part, ctx); this.H = P(part, 'height', 6, 2, 64); this.per = P(part, 'period', 4, 0.5, 30); this.n = Math.round(P(part, 'collars', 1, 1, 4)); this.lo = 0.4; this.hi = this.H - 0.5; this._w = new THREE.Vector3(); }
  cycle() { return this.per; }
  step() {
    const T = this.now(this.per);
    for (let i = 0; i < this.n; i++) {
      const u = modT(T / this.per + i / this.n, 1), y = this.lo + (this.hi - this.lo) * (u < 0.5 ? smoothT(u * 2) : 1 - smoothT((u - 0.5) * 2)); const c = this.refs.collars?.[i]; if (c) { c.position.y = y; c.rotation.y += 0.05; }
      toWorld(this, V3(0, y, 0), this._w); if (distToPlayer(this.ctx, this._w) < 0.42 && hurtPlayer(this.ctx, this._w.clone(), { knockback: 7 })) this.sfx('hurt', { pitch: 1.3 });
    }
  }
}

// ---------- perch tower (pole with pads alternating sides)
function perchMesh(part, kit) {
  const H = P(part, 'height', 10, 3, 64), gap = P(part, 'gap', 2.5, 1, 8), g = poleMesh({ props: { height: H, style: str(part, 'style', 'wood', ['metal', 'wood', 'candy', 'bamboo']) } }, kit);
  const pads = [], rims = []; let i = 0; for (let y = gap; y < H - 0.4; y += gap, i++) { const a = (i % 2 ? 1 : -1); pads.push(geoCyl(0.6, 0.18, a * 0.65, y, 0, 'y', 16)); rims.push(geoCyl(0.62, 0.05, a * 0.65, y + 0.1, 0, 'y', 16)); }
  g.add(merged(kit, pads, 'wood')); g.add(merged(kit, rims, 'yellow'));
  return g;
}
const perchCols = (part) => { const H = P(part, 'height', 10, 3, 64), gap = P(part, 'gap', 2.5, 1, 8), out = [cyl(0.12, H - 0.05, [0, 0, 0]), sCyl('pole', 0.6, H, [0, 0, 0], { standoff: 0.5 })]; let i = 0; for (let y = gap; y < H - 0.4; y += gap, i++) out.push(cyl(0.6, 0.18, [(i % 2 ? 1 : -1) * 0.65, y - 0.09, 0])); return out; };

// ---------- pole row
function poleRowMesh(part, kit) { const n = Math.round(P(part, 'count', 4, 2, 16)), sp = P(part, 'spacing', 3, 1, 12), g = kit.group(); for (let i = 0; i < n; i++) { const p = poleMesh({ props: { height: polesH(part, i), style: str(part, 'style', 'bamboo', ['metal', 'wood', 'candy', 'bamboo']) } }, kit); p.position.z = i * sp; g.add(p); } return g; }
const polesH = (part, i) => Math.max(1, P(part, 'height', 4, 1, 64) + i * P(part, 'climb', 0, -4, 8));
const poleRowCols = (part) => { const n = Math.round(P(part, 'count', 4, 2, 16)), sp = P(part, 'spacing', 3, 1, 12), out = []; for (let i = 0; i < n; i++) { const H = polesH(part, i); out.push(cyl(0.12, H - 0.05, [0, 0, i * sp]), sCyl('pole', 0.6, H, [0, 0, i * sp], { standoff: 0.5 })); } return out; };

// ---------- twin nets (two parallel nets facing each other: leap between them)
function twinMesh(part, kit) { const gap = P(part, 'gap', 3, 1.5, 8), g = kit.group(); for (const sz of [-1, 1]) { const n = netMesh({ props: { width: P(part, 'width', 3, 0.6, 32), height: P(part, 'height', 6, 0.6, 32), style: str(part, 'style', 'rope', ['rope', 'vine', 'grid']), frame: true } }, kit); n.position.z = sz * gap / 2; g.add(n); } return g; }
const twinCols = (part) => { const gap = P(part, 'gap', 3, 1.5, 8), W = P(part, 'width', 3, 0.6, 32), H = P(part, 'height', 6, 0.6, 32); return [sBox('net', W, H, 0.9, [0, 0, -gap / 2], { standoff: 0.42 }), sBox('net', W, H, 0.9, [0, 0, gap / 2], { standoff: 0.42 }), weaveCols(W, H, true, -gap / 2), weaveCols(W, H, true, gap / 2)]; };

// ---------- ceiling net (hang under a rope net; nothing to stand on above)
function ceilNetMesh(part, kit) {
  const W = P(part, 'width', 4, 1, 32), D = P(part, 'depth', 6, 1, 32), Hb = P(part, 'barHeight', 3.2, 2, 16), g = kit.group(), lines = [];
  for (let x = -W / 2; x <= W / 2 + 1e-3; x += 0.4) lines.push(geoCyl(0.03, D, x, Hb + Math.sin(x) * 0.02, 0, 'z', 5));
  for (let z = -D / 2; z <= D / 2 + 1e-3; z += 0.4) lines.push(geoCyl(0.03, W, 0, Hb, z, 'x', 5));
  g.add(merged(kit, lines, 0xd9b47a));
  if (bool(part, 'posts', true)) { const posts = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) posts.push(geoBox(0.14, Hb + 0.2, 0.14, sx * (W / 2 + 0.07), (Hb + 0.2) / 2, sz * (D / 2 + 0.07))); posts.push(geoBox(W + 0.3, 0.12, 0.12, 0, Hb + 0.1, -D / 2 - 0.07), geoBox(W + 0.3, 0.12, 0.12, 0, Hb + 0.1, D / 2 + 0.07)); g.add(merged(kit, posts, 'wood')); }
  return g;
}

// ---------- zigzag bars (monkey bars turning left and right in 90 degree legs)
const zzLegs = (part) => { const n = Math.round(P(part, 'legs', 3, 1, 8)), L = P(part, 'legLength', 4, 1.5, 16), out = []; let x = 0, z = 0; for (let i = 0; i < n; i++) { const alongZ = i % 2 === 0; const dir = alongZ ? 1 : (str(part, 'turn', 'right', ['right', 'left', 'alternate']) === 'left' ? -1 : str(part, 'turn', 'right') === 'alternate' ? ((i >> 1) % 2 ? -1 : 1) : 1); const x2 = alongZ ? x : x + dir * L * -1, z2 = alongZ ? z + L : z; out.push({ alongZ, cx: (x + x2) / 2, cz: (z + z2) / 2, len: L + 1.0 }); x = x2; z = z2; } return out; };
function zigzagMesh(part, kit) {
  const Hb = P(part, 'barHeight', 3.2, 2, 16), g = kit.group(), rails = [], rungs = [], posts = [];
  for (const l of zzLegs(part)) {
    for (const s of [-1, 1]) rails.push(l.alongZ ? geoBox(0.08, 0.1, l.len, l.cx + s * 0.5, Hb + 0.05, l.cz) : geoBox(l.len, 0.1, 0.08, l.cx, Hb + 0.05, l.cz + s * 0.5));
    const n = Math.max(2, Math.round(l.len / 0.4)); for (let i = 0; i <= n; i++) { const t = -l.len / 2 + (i * l.len) / n; rungs.push(l.alongZ ? geoCyl(0.035, 1.0, l.cx, Hb, l.cz + t, 'x', 8) : geoCyl(0.035, 1.0, l.cx + t, Hb, l.cz, 'z', 8)); }
    posts.push(geoBox(0.1, Hb + 0.15, 0.1, l.cx, (Hb + 0.15) / 2, l.cz));
  }
  g.add(merged(kit, rails, 'metalDark')); g.add(merged(kit, rungs, 'orange')); g.add(merged(kit, posts, 'metalDark'));
  return g;
}
const zigzagCols = (part) => { const Hb = P(part, 'barHeight', 3.2, 2, 16), out = []; for (const l of zzLegs(part)) out.push(l.alongZ ? sBox('bars', 1.1, 2.55, l.len, [l.cx, Hb - 2.3, l.cz], { grip: 0.25 }) : sBox('bars', l.len, 2.55, 1.1, [l.cx, Hb - 2.3, l.cz], { grip: 0.25 })); return out; };

// ---------- shuttle bar (a grip bar riding a rail back and forth)
function shuttleMesh(part, kit) {
  const L = P(part, 'length', 8, 2, 64), Hb = P(part, 'barHeight', 3.4, 2, 16), g = kit.group();
  g.add(merged(kit, [geoBox(0.16, 0.16, L + 1, 0, Hb + 0.55, L / 2), geoBox(0.2, Hb + 0.7, 0.2, 0, (Hb + 0.7) / 2, -0.6), geoBox(0.2, Hb + 0.7, 0.2, 0, (Hb + 0.7) / 2, L + 0.6)], 'metalDark'));
  const car = kit.group(); car.add(merged(kit, [geoBox(0.4, 0.3, 0.4, 0, Hb + 0.5, 0), geoBox(0.06, 0.45, 0.06, -0.5, Hb + 0.2, 0), geoBox(0.06, 0.45, 0.06, 0.5, Hb + 0.2, 0)], 'metal')); car.add(merged(kit, [geoCyl(0.045, 1.2, 0, Hb, 0, 'x', 10)], 'yellow')); g.add(car);
  g.userData.refs = { car };
  return g;
}
class ShuttleBar extends Timed {
  constructor(part, ctx) { super(part, ctx); this.L = P(part, 'length', 8, 2, 64); this.sp = P(part, 'speed', 2, 0.2, 12); this.pause = P(part, 'pause', 1, 0, 10); this.per = 2 * (this.L / this.sp + this.pause); }
  cycle() { return this.per; }
  step() {
    const c = modT(this.now(this.per), this.per), m = this.L / this.sp; let z;
    if (c < this.pause) z = 0; else if (c < this.pause + m) z = this.L * smoothT((c - this.pause) / m); else if (c < 2 * this.pause + m) z = this.L; else z = this.L * (1 - smoothT((c - 2 * this.pause - m) / m));
    if (this.refs.car) this.refs.car.position.z = z; const d = this.colliderDescs[0]; if (d) d.offset[2] = z;
  }
}

// ---------- rope row (several swing ropes from one beam)
function ropeRowMesh(part, kit) {
  const n = Math.round(P(part, 'count', 3, 2, 12)), sp = P(part, 'spacing', 3.5, 1.5, 12), L = P(part, 'length', 4, 1, 32), A = Math.max(L + 0.5, P(part, 'anchor', 6, 1.5, 64)), g = kit.group(), pivs = [];
  g.add(merged(kit, [geoBox(0.3, 0.3, (n - 1) * sp + 1.2, 0, A + 0.15, (n - 1) * sp / 2), geoBox(0.3, A + 0.3, 0.3, 0, (A + 0.3) / 2, -0.6), geoBox(0.3, A + 0.3, 0.3, 0, (A + 0.3) / 2, (n - 1) * sp + 0.6)], 'woodDark'));
  for (let i = 0; i < n; i++) { const piv = kit.group(); piv.position.set(0, A, i * sp); const segs = []; const k = Math.max(2, Math.round(L / 0.25)); for (let j = 0; j < k; j++) segs.push(geoCyl(0.05, L / k * 0.98, 0, -(j + 0.5) * (L / k), 0, 'y', 6)); piv.add(merged(kit, segs, 0xc9a46a)); const knot = kit.sphere(0.1, 0xa8823f); knot.position.y = -L - 0.2; piv.add(knot); g.add(piv); pivs.push(piv); }
  g.userData.refs = { pivs };
  return g;
}
class RopeRow extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = Math.round(P(part, 'count', 3, 2, 12)); this.sw = P(part, 'sway', 10, 0, 30) * DEG; this.st = Array.from({ length: this.n }, () => ({ th: 0, om: 0, ax: 0, az: 1 })); }
  step(dt) {
    const p = getPlayer(this.ctx), held = p?.climb?.collider, L = P(this.part, 'length', 4, 1, 32);
    for (let i = 0; i < this.n; i++) {
      const s = this.st[i], piv = this.refs.pivs?.[i]; if (!piv) continue;
      const mine = held && held.owner === this && held.desc === this.colliderDescs[i];
      if (mine && this.rider) { const R = this.rider; s.th = R.th; s.om = R.om; const c = Math.cos(-this.yaw), si = Math.sin(-this.yaw); s.ax = R.dx * c + R.dz * si; s.az = -R.dx * si + R.dz * c; }
      else { s.om += (-(9.8 / L) * Math.sin(s.th) - 0.6 * s.om) * dt; s.th += s.om * dt; if (Math.abs(s.th) < 0.05 && Math.abs(s.om) < 0.1) { s.th = this.sw * 0.5 * Math.sin(this.t * 1.2 + i * 1.7); s.ax = 0; s.az = 1; } }
      _dir.set(s.ax * Math.sin(s.th), -Math.cos(s.th), s.az * Math.sin(s.th)).normalize(); piv.quaternion.setFromUnitVectors(_down, _dir);
    }
  }
}
const ropeRowCols = (part) => { const n = Math.round(P(part, 'count', 3, 2, 12)), sp = P(part, 'spacing', 3.5, 1.5, 12), L = P(part, 'length', 4, 1, 32), A = Math.max(L + 0.5, P(part, 'anchor', 6, 1.5, 64)), out = []; for (let i = 0; i < n; i++) out.push(sCyl('rope', 0.45, L, [0, A - L, i * sp])); out.push(box(0.3, A + 0.3, 0.3, [0, 0, -0.6]), box(0.3, A + 0.3, 0.3, [0, 0, (n - 1) * sp + 0.6])); return out; };

// ---------- hanging chain (a rope that hangs from a ceiling plate; links instead of rope)
function chainMesh(part, kit) {
  const L = ropeLen(part), A = ropeTop(part), g = kit.group(), piv = kit.group(); piv.position.y = A; g.add(piv);
  const links = []; const n = Math.max(2, Math.round(L / 0.22)); for (let i = 0; i < n; i++) { const t = new THREE.TorusGeometry(0.08, 0.025, 6, 10); if (i % 2) t.rotateY(Math.PI / 2); t.rotateX(Math.PI / 2); t.rotateX(Math.PI / 2); t.translate(0, -(i + 0.5) * (L / n), 0); links.push(t); }
  piv.add(merged(kit, links, 'metal')); const w = kit.sphere(0.16, 'metalDark'); w.position.y = -L - 0.25; piv.add(w);
  g.add(merged(kit, [geoBox(0.8, 0.12, 0.8, 0, A + 0.06, 0)], 'metalDark'));
  g.userData.refs = { piv };
  return g;
}

// ---------- kick tower (wall-kick shaft with rest ledges alternating sides)
function kickTowerMesh(part, kit) {
  const g = shaftMesh(part, kit), G = P(part, 'gap', 3, 1.5, 8), H = P(part, 'height', 12, 2, 64), D = P(part, 'depth', 3, 1, 8), every = P(part, 'every', 4, 1.5, 16), ls = [], tr = [];
  let i = 0; for (let y = every; y < H - 0.5; y += every, i++) { const sx = i % 2 ? 1 : -1; ls.push(geoBox(0.9, 0.25, D, sx * (G / 2 - 0.45), y, 0)); tr.push(geoBox(0.92, 0.05, D * 1.01, sx * (G / 2 - 0.45), y + 0.14, 0)); }
  g.add(merged(kit, ls, 'wood')); g.add(merged(kit, tr, 'yellow'));
  return g;
}
const kickTowerCols = (part) => { const G = P(part, 'gap', 3, 1.5, 8), H = P(part, 'height', 12, 2, 64), D = P(part, 'depth', 3, 1, 8), every = P(part, 'every', 4, 1.5, 16), out = wallkickShaft.colliders(part); let i = 0; for (let y = every; y < H - 0.5; y += every, i++) out.push(box(0.9, 0.25, D, [(i % 2 ? 1 : -1) * (G / 2 - 0.45), y - 0.125, 0])); return out; };

// ---------- hazard shaft (spike strips slide out of the walls in turn)
function hazardShaftMesh(part, kit) {
  const g = shaftMesh(part, kit), G = P(part, 'gap', 3, 1.5, 8), H = P(part, 'height', 10, 2, 64), D = P(part, 'depth', 3, 1, 8), every = P(part, 'every', 3, 1.5, 16), strips = [];
  let i = 0; for (let y = every; y < H - 0.5; y += every, i++) { const sx = i % 2 ? 1 : -1; const s = kit.group(); const sp = []; for (let z = -D / 2 + 0.25; z < D / 2; z += 0.4) { const c = new THREE.ConeGeometry(0.12, 0.5, 6); c.rotateZ(sx * Math.PI / 2); c.translate(-sx * 0.25, 0, z); sp.push(c); } s.add(merged(kit, sp, 'white')); s.add(merged(kit, [geoBox(0.1, 0.4, D * 0.95, 0, 0, 0)], 'red')); s.position.set(sx * G / 2, y, 0); s.userData = { sx, y }; g.add(s); strips.push(s); }
  g.userData.refs = { strips };
  return g;
}
class HazardShaft extends Timed {
  constructor(part, ctx) { super(part, ctx); this.per = P(part, 'period', 3, 0.5, 30); this.G = P(part, 'gap', 3, 1.5, 8); this.D = P(part, 'depth', 3, 1, 8); this._w = new THREE.Vector3(); }
  cycle() { return this.per; }
  step() {
    const strips = this.refs.strips || [], T = this.now(this.per), p = getPlayer(this.ctx);
    strips.forEach((s, i) => {
      const u = modT(T / this.per + (i % 2) * 0.5, 1); const out = u < 0.1 ? smoothT(u / 0.1) : u < 0.45 ? 1 : u < 0.55 ? 1 - smoothT((u - 0.45) / 0.1) : 0;
      const sx = s.userData.sx; s.position.x = sx * (this.G / 2 + 0.25 - out * 0.5); s.visible = true;
      if (out > 0.6 && p) { const l = this.playerLocal(); if (l && Math.abs(l.y + 0.8 - s.userData.y) < 0.75 && Math.abs(l.z) < this.D / 2 && sx * l.x > this.G / 2 - 0.85 && sx * l.x < this.G / 2) { /* inside the shaft, not behind its wall */ toWorld(this, V3(s.position.x, s.userData.y, l.z), this._w); if (hurtPlayer(this.ctx, this._w.clone(), { knockback: 6 })) this.sfx('hurt', { pitch: 1.2 }); } }
    });
  }
}

// ---------- kick panel (one wall slab to zig-zag kick between)
function kickPanelMesh(part, kit) {
  const H = P(part, 'height', 6, 1, 64), D = P(part, 'depth', 3, 0.5, 16), surf = str(part, 'surface', 'normal', ['normal', 'grip', 'slick']), g = kit.group();
  g.add(merged(kit, [geoBox(0.5, H, D, 0, H / 2, 0)], surf === 'slick' ? 'ice' : surf === 'grip' ? 0x9b7b5a : 'stone', surf === 'slick' ? { roughness: 0.15 } : undefined));
  const m = []; for (let y = 0.8; y < H - 0.3; y += 1.6) for (const sx of [-1, 1]) m.push(geoBox(0.04, 0.12, D * 0.7, sx * 0.26, y, 0)); g.add(merged(kit, m, surf === 'slick' ? 'white' : surf === 'grip' ? 'orange' : 'yellow'));
  return g;
}

// ---------- hang ledge (a strip to grab and shimmy along)
function hangLedgeMesh(part, kit) {
  const L = P(part, 'length', 6, 1, 64), Hl = P(part, 'height', 3, 1, 32), g = kit.group();
  if (bool(part, 'wall', true)) g.add(merged(kit, [geoBox(L, Hl + 1.2, 0.5, 0, (Hl + 1.2) / 2, -0.25)], 'stone'));
  g.add(merged(kit, [geoBox(L, 0.2, 0.45, 0, Hl, 0.22)], 'wood')); g.add(merged(kit, [geoBox(L, 0.04, 0.47, 0, Hl + 0.12, 0.22)], 'yellow'));
  return g;
}
const hangLedgeCols = (part) => { const L = P(part, 'length', 6, 1, 64), Hl = P(part, 'height', 3, 1, 32), out = [box(L, 0.2, 0.45, [0, Hl - 0.1, 0.22])]; if (bool(part, 'wall', true)) out.push(box(L, Hl + 1.2, 0.5, [0, 0, -0.25])); return out; };

// ---------- crumbling holds (climb wall whose holds give way after a while; they reform)
function crumbleMesh(part, kit) { const g = netMesh({ props: { width: P(part, 'width', 3, 0.6, 32), height: P(part, 'height', 5, 0.6, 32), style: 'holds' } }, kit); g.children.forEach((c, i) => { if (i === 1) c.name = 'holds'; }); g.userData.refs = { holds: g.children[1] }; return g; }
class CrumbleHolds extends Mech {
  constructor(part, ctx) { super(part, ctx); this.hold = P(part, 'hold', 2.5, 0.5, 20); this.back = P(part, 'respawn', 3, 0.5, 30); this.t1 = 0; this.gone = 0; }
  step(dt) {
    const p = getPlayer(this.ctx), d = this.colliderDescs[1], on = p?.climb?.collider?.owner === this;
    if (this.gone > 0) { this.gone -= dt; if (this.gone <= 0) { this.setColEnabled(1, true); if (this.refs.holds) { this.refs.holds.visible = true; this.refs.holds.scale.setScalar(1); } this.burst('poof', this.world(0, P(this.part, 'height', 5, 0.6, 32) / 2, 0.3), { count: 12 }); } return; }
    if (on) this.t1 += dt; else this.t1 = Math.max(0, this.t1 - dt * 0.5);
    const h = this.refs.holds; if (h) { const w = this.t1 / this.hold; h.position.x = w > 0.6 ? Math.sin(this.t * 60) * 0.02 * w : 0; }
    if (this.t1 >= this.hold) { this.t1 = 0; this.gone = this.back; this.setColEnabled(1, false); if (h) h.visible = false; this.sfx('crumble'); this.burst('debris', this.world(0, P(this.part, 'height', 5, 0.6, 32) / 2, 0.3), { count: 20, color: 0xff8a3d }); void d; }
  }
}

// ---------- sprout stalk (a vine pole that grows when its channel turns on, a rule says appear / open, or at level start)
function sproutMesh(part, kit) {
  const H = P(part, 'height', 10, 2, 64), g = kit.group(), stalk = kit.group(); g.add(stalk);
  const segs = [], leaves = []; const n = Math.max(2, Math.round(H / 0.5)); for (let i = 0; i < n; i++) { const y = (i + 0.5) * H / n, x = Math.sin(i * 0.9) * 0.06; segs.push(geoCyl(0.14, H / n * 1.02, x, y, 0, 'y', 8)); if (i % 2 === 0) leaves.push(geoBox(0.55, 0.04, 0.3, x + (i % 4 ? 0.3 : -0.3), y, 0, 0, i * 1.3, (i % 4 ? 1 : -1) * 0.4)); }
  stalk.add(merged(kit, segs, 0x4caf50)); stalk.add(merged(kit, leaves, 'leaf')); const top = kit.sphere(0.35, 0x9ccc5a); top.position.y = H - 0.2; stalk.add(top);
  g.add(merged(kit, [geoCyl(0.6, 0.3, 0, 0.15, 0, 'y', 14)], 'dirt'));
  g.userData.refs = { stalk };
  return g;
}
class SproutStalk extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = P(part, 'height', 10, 2, 64); this.when = str(part, 'grow', 'signal', ['signal', 'start']); this.ch = str(part, 'channel', 'A'); this.grow = this.when === 'start'; this.f = 0; this._apply(true); }
  onSignal(ch, on) { if (ch === this.ch && on && !this.grow) { this.grow = true; this.sfx('powerup', { pitch: 0.8 }); } }
  onRuleAction(verb) { if (verb === 'appear' || verb === 'open' || verb === 'toggle') { if (!this.grow) { this.grow = true; this.sfx('powerup', { pitch: 0.8 }); } return true; } return false; }
  _apply(force) { const h = Math.max(0.05, this.H * this.f); if (this.refs.stalk) this.refs.stalk.scale.set(this.f > 0.02 ? 1 : 0.01, Math.max(0.01, this.f), this.f > 0.02 ? 1 : 0.01); for (let i = 0; i < 2; i++) { const d = this.colliderDescs[i]; if (d) d.h = h; } this.setColEnabled(0, this.f > 0.1); this.setColEnabled(1, this.f > 0.1); if (force || this.grow) this.ctx.world?._refreshOwner?.(this); }
  step(dt) { if (this.grow && this.f < 1) { this.f = Math.min(1, this.f + dt / P(this.part, 'growTime', 2, 0.2, 20)); this._apply(); if (Math.random() < dt * 20) this.burst('leaf', this.world(0, this.H * this.f, 0), { count: 1 }); } }
}

// ---------- peg wall (islands of holds: leap from patch to patch)
const pegPatches = (part) => { const W = P(part, 'width', 6, 2, 32), H = P(part, 'height', 8, 2, 32), ps = P(part, 'patch', 1.6, 0.8, 4), gx = P(part, 'gapX', 1.4, 0.5, 4), gy = P(part, 'gapY', 1.2, 0.5, 4), out = []; let r = 0; for (let y = 0.5; y + ps <= H + 1e-3; y += ps + gy, r++) for (let x = -W / 2 + (r % 2 ? (ps + gx) / 2 : 0); x + ps <= W / 2 + 1e-3; x += ps + gx) out.push({ x: x + ps / 2, y, s: ps }); return out; };
function pegWallMesh(part, kit) {
  const W = P(part, 'width', 6, 2, 32), H = P(part, 'height', 8, 2, 32), g = kit.group();
  g.add(merged(kit, [geoBox(W, H, 0.3, 0, H / 2, -0.15)], 'stone'));
  const pads = [], pegs = []; for (const q of pegPatches(part)) { pads.push(geoBox(q.s, q.s, 0.05, q.x, q.y + q.s / 2, 0.02)); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) pegs.push(geoCyl(0.05, 0.22, q.x - q.s / 3 + a * q.s / 3, q.y + q.s / 6 + b * q.s / 3, 0.1, 'z', 6)); }
  g.add(merged(kit, pads, 0x8a6a48)); g.add(merged(kit, pegs, 'yellow'));
  return g;
}
const pegWallCols = (part) => { const W = P(part, 'width', 6, 2, 32), H = P(part, 'height', 8, 2, 32), out = [box(W, H, 0.3, [0, 0, -0.15])]; for (const q of pegPatches(part)) out.push(sBox('net', q.s, q.s, 0.7, [q.x, q.y, 0.2], { standoff: 0.22 })); return out; };

const CH_CLIMB = [
  CHC({ id: 'ch_rope_ladder', goesOn: ['floor', 'wall'], label: 'Rope Ladder', tags: ['ladder', 'rope'], size: [1.4, 5, 0.3], description: 'A swaying rope ladder with wooden rungs. Hang it from a ledge, an airship or a moving platform. Any length',
    props: { length: CN('Length (m)', 5, 1, 64, 0.5, 'Ladder length (it hangs down from the top)', { soft: [1, 16], hard: [1, 64] }), width: CN('Width (m)', 0.9, 0.5, 3, 0.1, 'Rung width') },
    buildMesh: ropeLadderMesh, colliders: (part) => { const L = P(part, 'length', 5, 1, 64), W = P(part, 'width', 0.9, 0.5, 3); return [sBox('ladder', W + 0.1, L, 1.0, [0, 0, 0], { standoff: 0.42 })]; }, create: (part, ctx) => new RopeLadder(part, ctx) }),
  CHC({ id: 'ch_drop_ladder', goesOn: ['floor', 'wall'], label: 'Drop Ladder', tags: ['ladder', 'switch', 'unlock'], size: [1.4, 6.4, 0.5], description: 'A ladder stowed up in its housing that slides down when its channel turns on (or a rule says open / appear): a reward for hitting a switch',
    props: { length: CN('Length (m)', 6, 1, 64, 0.5, 'Full ladder length'), stowed: CN('Stowed (m)', 1, 0.5, 8, 0.25, 'Length showing while stowed'), channel: { type: 'text', label: 'Channel', default: 'A', tip: 'Drops while this channel is on', channel: true }, startOpen: CB('Starts down', false, 'Start extended (a rule can pull it up)') },
    buildMesh: dropLadderMesh, colliders: (part) => [sBox('ladder', 1.0, P(part, 'length', 6, 1, 64), 1.0, [0, 0, 0], { standoff: 0.42 }), box(1.4, 0.4, 0.5, [0, P(part, 'length', 6, 1, 64), -0.1])], create: (part, ctx) => new DropLadder(part, ctx), accepts: ['open', 'close', 'toggle', 'appear', 'vanish'] }),
  CHC({ id: 'ch_spiked_pole', label: 'Spiked Pole', tags: ['pole', 'spikes', 'timed', 'hazard'], size: [0.9, 6, 0.9], description: 'A climbing pole with spiked collars sliding up and down it: climb past them in the gaps, or orbit to wait',
    props: { height: CN('Height (m)', 6, 2, 64, 0.5, 'Pole height'), collars: CN('Collars', 1, 1, 4, 1, 'Spiked collars on the pole'), period: CN('Cycle (s)', 4, 0.5, 30, 0.25, 'Seconds for a collar to go up and down'), ...phaseP() },
    buildMesh: spikedPoleMesh, colliders: (part) => { const H = P(part, 'height', 6, 2, 64); return [cyl(0.12, H - 0.05, [0, 0, 0]), sCyl('pole', 0.6, H, [0, 0, 0], { standoff: 0.5 })]; }, create: (part, ctx) => new SpikedPole(part, ctx), accepts: ['motionStart', 'motionStop', 'motionReverse', 'setSpeed'] }),
  CHC({ id: 'ch_perch_tower', label: 'Perch Tower', tags: ['pole', 'tower', 'platforms'], size: [2, 10, 1.4], description: 'A tall pole with round perches on alternating sides: climb, hop to a perch, rest, climb on',
    props: { height: CN('Height (m)', 10, 3, 64, 0.5, 'Pole height'), gap: CN('Perch every (m)', 2.5, 1, 8, 0.25, 'Height between perches'), style: CS('Style', ['metal', 'wood', 'candy', 'bamboo'], 'wood', 'Look of the pole') },
    buildMesh: perchMesh, colliders: perchCols }),
  CHC({ id: 'ch_pole_row', label: 'Pole Row', tags: ['pole', 'row', 'leap'], size: [0.7, 4, 10], description: 'A line of poles to leap between (pole-top jumps go furthest). Climb step makes each pole taller (or shorter) than the last',
    props: { count: CN('Poles', 4, 2, 16, 1, 'How many poles'), spacing: CN('Spacing (m)', 3, 1, 12, 0.25, 'Distance between poles'), height: CN('Height (m)', 4, 1, 64, 0.5, 'First pole height'), climb: CN('Climb step (m)', 0, -4, 8, 0.25, 'Each pole is this much taller'), style: CS('Style', ['metal', 'wood', 'candy', 'bamboo'], 'bamboo', 'Look of the poles') },
    buildMesh: poleRowMesh, colliders: poleRowCols }),
  CHC({ id: 'ch_twin_nets', label: 'Twin Nets', tags: ['net', 'leap', 'corridor'], size: [3, 6, 3.4], description: 'Two climbing nets facing each other across a gap: leap from one to the other (back jump) to dodge what climbs with you',
    props: { width: CN('Width (m)', 3, 0.6, 32, 0.5, 'Net width'), height: CN('Height (m)', 6, 0.6, 32, 0.5, 'Net height'), gap: CN('Gap (m)', 3, 1.5, 8, 0.25, 'Distance between the nets'), style: CS('Look', ['rope', 'vine', 'grid'], 'rope', 'Net look') },
    buildMesh: twinMesh, colliders: twinCols }),
  CHC({ id: 'ch_ceiling_net', label: 'Ceiling Net', tags: ['net', 'hang', 'ceiling', 'bars'], size: [4, 3.4, 6], description: 'A rope net strung overhead: jump up to grab it and cross hand over hand in any direction. Nothing to stand on above',
    props: { width: CN('Width (m)', 4, 1, 32, 0.5, 'Size across'), depth: CN('Depth (m)', 6, 1, 32, 0.5, 'Size along the arrow'), barHeight: CN('Height (m)', 3.2, 2, 16, 0.1, '3.2 m = reachable with a plain jump'), posts: CB('Posts', true, 'Corner posts (off to hang it from a ceiling)') },
    buildMesh: ceilNetMesh, colliders: (part) => { const W = P(part, 'width', 4, 1, 32), D = P(part, 'depth', 6, 1, 32), Hb = P(part, 'barHeight', 3.2, 2, 16), out = [sBox('bars', W, 2.3, D, [0, Hb - 2.3, 0], { grip: 0.02 })]; if (bool(part, 'posts', true)) for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(box(0.14, Hb + 0.2, 0.14, [sx * (W / 2 + 0.07), 0, sz * (D / 2 + 0.07)])); return out; } }),
  CHC({ id: 'ch_zigzag_bars', label: 'Zigzag Bars', tags: ['bars', 'monkey bars', 'turns'], size: [5, 3.4, 9], description: 'Monkey bars that turn a corner at the end of each leg: swing round the turns without dropping',
    props: { legs: CN('Legs', 3, 1, 8, 1, 'Number of straight legs'), legLength: CN('Leg length (m)', 4, 1.5, 16, 0.5, 'Length of each leg'), turn: CS('Turns', ['right', 'left', 'alternate'], 'right', 'Which way the legs turn'), barHeight: CN('Bar height (m)', 3.2, 2, 16, 0.1, '3.2 m = reachable with a plain jump') },
    buildMesh: zigzagMesh, colliders: zigzagCols }),
  CHC({ id: 'ch_shuttle_bar', label: 'Shuttle Bar', tags: ['bars', 'moving', 'ride', 'rail'], size: [1.4, 4.2, 9], description: 'A single grip bar that rides a rail back and forth, pausing at each end: hang on and let it carry you across',
    props: { length: CN('Rail length (m)', 8, 2, 64, 0.5, 'How far it travels'), barHeight: CN('Bar height (m)', 3.4, 2, 16, 0.1, 'Grip height'), speed: CN('Speed (m/s)', 2, 0.2, 12, 0.1, 'Travel speed'), pause: CN('Pause (s)', 1, 0, 10, 0.25, 'Rest at each end'), ...phaseP() },
    buildMesh: shuttleMesh, colliders: (part) => { const Hb = P(part, 'barHeight', 3.4, 2, 16), L = P(part, 'length', 8, 2, 64); return [sBox('bars', 1.3, 2.5, 0.6, [0, Hb - 2.25, 0], { grip: 0.25 }), box(0.2, Hb + 0.7, 0.2, [0, 0, -0.6]), box(0.2, Hb + 0.7, 0.2, [0, 0, L + 0.6])]; }, create: (part, ctx) => new ShuttleBar(part, ctx), accepts: ['motionStart', 'motionStop', 'motionReverse', 'setSpeed'] }),
  CHC({ id: 'ch_rope_row', label: 'Rope Row', tags: ['rope', 'swing', 'row'], size: [0.4, 6.5, 8], description: 'Several swing ropes hanging from one beam: swing, let go at the top of the arc, catch the next',
    props: { count: CN('Ropes', 3, 2, 12, 1, 'How many ropes'), spacing: CN('Spacing (m)', 3.5, 1.5, 12, 0.25, 'Distance between ropes'), length: CN('Rope length (m)', 4, 1, 32, 0.5, 'Rope length'), anchor: CN('Beam height (m)', 6, 1.5, 64, 0.5, 'Height of the beam'), sway: CN('Idle sway (deg)', 10, 0, 30, 1, 'Gentle swing while nobody holds them') },
    buildMesh: ropeRowMesh, colliders: ropeRowCols, create: (part, ctx) => new RopeRow(part, ctx) }),
  CHC({ id: 'ch_hang_chain', label: 'Hanging Chain', tags: ['rope', 'chain', 'swing', 'ceiling'], size: [0.8, 7, 0.8], description: 'A heavy chain hanging from a ceiling plate: grab it mid-air, climb and swing like a rope',
    props: { length: CN('Chain length (m)', 5, 1, 32, 0.5, 'Chain length'), anchor: CN('Anchor height (m)', 7, 1.5, 64, 0.5, 'Where it hangs from'), sway: CN('Idle sway (deg)', 4, 0, 30, 1, 'Gentle swing while nobody holds it') },
    buildMesh: chainMesh, colliders: (part) => { const L = ropeLen(part), A = ropeTop(part); return [sCyl('rope', 0.45, L, [0, A - L, 0])]; }, create: (part, ctx) => new SwingRope2(part, ctx) }),
  CHC({ id: 'ch_kick_tower', label: 'Kick Tower', tags: ['walls', 'wall kick', 'tower'], size: [4, 12, 3], description: 'A tall wall-kick shaft with rest ledges on alternating walls: kick up, catch your breath, kick on',
    props: { gap: CN('Gap (m)', 3, 1.5, 8, 0.25, 'Distance between the walls'), height: CN('Height (m)', 12, 2, 64, 0.5, 'Shaft height'), depth: CN('Depth (m)', 3, 1, 8, 0.5, 'Wall width'), every: CN('Ledge every (m)', 4, 1.5, 16, 0.25, 'Height between ledges'), surface: CS('Wall surface', ['normal', 'grip', 'slick'], 'normal', 'Normal, Grippy or Slick walls') },
    buildMesh: kickTowerMesh, colliders: kickTowerCols }),
  CHC({ id: 'ch_hazard_shaft', label: 'Hazard Shaft', tags: ['walls', 'wall kick', 'spikes', 'timed', 'hazard'], size: [4, 10, 3], description: 'A wall-kick shaft whose walls push out spike strips in turn: kick off the side that is clear',
    props: { gap: CN('Gap (m)', 3, 1.5, 8, 0.25, 'Distance between the walls'), height: CN('Height (m)', 10, 2, 64, 0.5, 'Shaft height'), depth: CN('Depth (m)', 3, 1, 8, 0.5, 'Wall width'), every: CN('Strip every (m)', 3, 1.5, 16, 0.25, 'Height between spike strips'), period: CN('Cycle (s)', 3, 0.5, 30, 0.25, 'Seconds for one in-out cycle'), surface: CS('Wall surface', ['normal', 'grip', 'slick'], 'normal', 'Wall surface'), ...phaseP() },
    buildMesh: hazardShaftMesh, colliders: (part) => wallkickShaft.colliders(part), create: (part, ctx) => new HazardShaft(part, ctx), accepts: ['motionStart', 'motionStop', 'motionReverse', 'setSpeed'] }),
  CHC({ id: 'ch_kick_panel', label: 'Kick Panel', tags: ['walls', 'wall kick', 'panel'], size: [0.5, 6, 3], create: undefined, description: 'A single standing wall to kick off. Place them in a zig-zag for a wall-kick staircase',
    props: { height: CN('Height (m)', 6, 1, 64, 0.5, 'Wall height'), depth: CN('Width (m)', 3, 0.5, 16, 0.25, 'Wall width'), surface: CS('Surface', ['normal', 'grip', 'slick'], 'normal', 'Normal, Grippy (holds you a second) or Slick (no wall slide or kick)') },
    buildMesh: kickPanelMesh, colliders: (part) => { const s = str(part, 'surface', 'normal', ['normal', 'grip', 'slick']); return [box(0.5, P(part, 'height', 6, 1, 64), P(part, 'depth', 3, 0.5, 16), [0, 0, 0], s === 'grip' ? { grip: true } : s === 'slick' ? { slick: true } : {})]; } }),
  CHC({ id: 'ch_hang_ledge', goesOn: ['floor', 'wall'], label: 'Hang Ledge', tags: ['ledge', 'shimmy', 'hang'], size: [6, 4.2, 0.9], create: undefined, description: 'A narrow ledge on a wall: jump up to grab it and shimmy along (left / right), climb up where there is room',
    props: { length: CN('Length (m)', 6, 1, 64, 0.5, 'Ledge length'), height: CN('Height (m)', 3, 1, 32, 0.25, 'Ledge height (2.6 to 3.2 = grab from a jump)'), wall: CB('Backing wall', true, 'Wall behind the ledge (off to stick it to your own wall)') },
    buildMesh: hangLedgeMesh, colliders: hangLedgeCols }),
  CHC({ id: 'ch_crumble_holds', goesOn: ['floor', 'wall'], label: 'Crumbling Holds', tags: ['climb wall', 'crumble', 'timed'], size: [3, 5, 0.4], description: 'A climbing wall whose holds give way if you hang on too long: shake, crumble, reform a few seconds later',
    props: { width: CN('Width (m)', 3, 0.6, 32, 0.5, 'Wall width'), height: CN('Height (m)', 5, 0.6, 32, 0.5, 'Wall height'), hold: CN('Holds for (s)', 2.5, 0.5, 20, 0.25, 'Climbing time before it crumbles'), respawn: CN('Reforms after (s)', 3, 0.5, 30, 0.5, 'Time before the holds return') },
    buildMesh: crumbleMesh, colliders: (part) => { const W = P(part, 'width', 3, 0.6, 32), H = P(part, 'height', 5, 0.6, 32); return [box(W, H, 0.2, [0, 0, -0.12]), sBox('net', W, H, 0.8, [0, 0, 0.18], { standoff: 0.22 })]; }, create: (part, ctx) => new CrumbleHolds(part, ctx) }),
  CHC({ id: 'ch_sprout_stalk', label: 'Sprout Stalk', tags: ['pole', 'vine', 'grow', 'beanstalk'], size: [1.2, 10, 1.2], description: 'A vine that shoots up out of the ground when its channel turns on (or a rule says appear), becoming a climbing pole. Or let it grow at level start',
    props: { height: CN('Height (m)', 10, 2, 64, 0.5, 'Full height'), grow: CS('Grows', ['signal', 'start'], 'signal', 'Signal: when the channel turns on. Start: right away'), channel: { type: 'text', label: 'Channel', default: 'A', tip: 'Grows when this channel turns on', channel: true }, growTime: CN('Grow time (s)', 2, 0.2, 20, 0.1, 'Seconds to reach full height') },
    buildMesh: sproutMesh, colliders: (part) => { const H = P(part, 'height', 10, 2, 64); return [cyl(0.15, H, [0, 0, 0]), sCyl('pole', 0.6, H, [0, 0, 0], { standoff: 0.5 })]; }, create: (part, ctx) => new SproutStalk(part, ctx), accepts: ['appear', 'open', 'toggle'] }),
  CHC({ id: 'ch_peg_wall', goesOn: ['floor', 'wall'], label: 'Peg Wall', tags: ['climb wall', 'pegs', 'leap'], size: [6, 8, 0.4], create: undefined, description: 'A wall with islands of pegs and bare gaps between: climb a patch, side-leap or jump to the next',
    props: { width: CN('Width (m)', 6, 2, 32, 0.5, 'Wall width'), height: CN('Height (m)', 8, 2, 32, 0.5, 'Wall height'), patch: CN('Patch size (m)', 1.6, 0.8, 4, 0.1, 'Size of each peg patch'), gapX: CN('Side gap (m)', 1.4, 0.5, 4, 0.1, 'Bare gap between patches across'), gapY: CN('Up gap (m)', 1.2, 0.5, 4, 0.1, 'Bare gap between rows') },
    buildMesh: pegWallMesh, colliders: pegWallCols }),
];

export default [ladder, climbNet, climbVines, climbWall, climbPole, monkeyBars, ceilingGrate, climbRope, wallkickShaft, ...CH_CLIMB];
