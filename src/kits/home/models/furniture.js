// W3-07 Home kit: procedural furniture models (400 pieces from src/parts/kit_home.js FURNITURE).
// buildFurniture(kit, f, variant = 0) -> THREE.Group, origin bottom-centre, front +Z, fitted to f.size metres. Each set has a
// style (woods, fabrics, metal, accent, glow, leg type, corner rounding, motif) applied by 18 slot builders; 32 signature and
// ~70 base builders add the rest. Meshes are merged per material (mergeByMaterial) so a piece costs a few draw calls; nodes
// named 'anim*' (moving bits) and 'glow*' (lamp light: verbs switch them) stay separate. Everything is built from rounded
// solids with real thickness and detail at 1x, so pieces read as finished at any size (no textures that stretch).
import { collection } from './collections.js';
import { lecternMesh, remadeFurniture, bookcaseMesh, BOOKCASE_ROWS } from './remade.js';
import { shelfBooks, manyBooks } from './books.js';
import { booksOf, hasContent } from '../../../systems/books.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ------------------------------------------------------------------ set styles
// wood, wood2 (dark trim), fab, fab2, metal, acc, glow, leg, r (corner radius), motif, alt (variant swaps [fab, wood])
export const STYLES = {
  base: { wood: 0xd9a86c, wood2: 0x9a6a3e, fab: 0xe8dcc8, fab2: 0x8fb5d8, metal: 0xb8c0cc, acc: 0x6a9ad8, glow: 0xffe6a0, leg: 'tapered', r: 0.04, motif: 'none', alt: [[0x9fc77a, 0xc48a52], [0xe88a8a, 0x7a5236]] },
  clover: { wood: 0xf3e6c8, wood2: 0xb8865a, fab: 0xf07a8a, fab2: 0xffffff, metal: 0xd8c8a0, acc: 0x7fc65a, glow: 0xfff0b0, leg: 'turned', r: 0.05, motif: 'daisy', alt: [[0x7ab8e8, 0xd9b48a], [0xffd23f, 0xa8d878]] },
  bunk9: { wood: 0xd8e0ea, wood2: 0x5a6a80, fab: 0x3a5a9a, fab2: 0x9ad0ff, metal: 0x8fa0b8, acc: 0x5aa8ff, glow: 0x9ae8ff, leg: 'tube', r: 0.08, motif: 'porthole', alt: [[0xe8784a, 0xe8ecf2], [0x5ad89a, 0xb8c4d4]] },
  ember: { wood: 0x6a4228, wood2: 0x3a2418, fab: 0xa82a2a, fab2: 0xe8c060, metal: 0x4a4a52, acc: 0xc8412e, glow: 0xffa040, leg: 'claw', r: 0.03, motif: 'shield', alt: [[0x2a5aa8, 0x7a5232], [0x2a8a4a, 0x55361f]] },
  cabin: { wood: 0xb89a78, wood2: 0x6a5240, fab: 0x2a5a8a, fab2: 0xf2ead8, metal: 0xd8a83a, acc: 0x2f9bb8, glow: 0xffd890, leg: 'block', r: 0.05, motif: 'rope', alt: [[0xc84a3a, 0xa08060], [0x4a8a5a, 0xc8ae8c]] },
  brass: { wood: 0x7a4a2a, wood2: 0x4a2a18, fab: 0x8a3a2a, fab2: 0x3a6a5a, metal: 0xd8a040, acc: 0xc8923a, glow: 0xffc870, leg: 'claw', r: 0.03, motif: 'gear', alt: [[0x2a4a6a, 0x6a3a22], [0x5a3a6a, 0x8a5a36]] },
  manor: { wood: 0x3a2a3a, wood2: 0x1e1622, fab: 0x6a3a8a, fab2: 0xd8c8e8, metal: 0x8a8a9a, acc: 0x8a4fc8, glow: 0xc8a0ff, leg: 'claw', r: 0.03, motif: 'candle', alt: [[0x2a6a5a, 0x4a3240], [0xa82a4a, 0x2e2230]] },
  canopy: { wood: 0xc8a860, wood2: 0x7a6230, fab: 0x4aa04a, fab2: 0xe8d8a0, metal: 0x8a8a7a, acc: 0x3e9a4a, glow: 0xfff0a0, leg: 'pillar', r: 0.06, motif: 'leaf', alt: [[0xd8783a, 0xb89850], [0x3a8ab8, 0xd8b870]] },
  neon: { wood: 0x2a2a3a, wood2: 0x14141e, fab: 0x3a3a5a, fab2: 0xff3fbf, metal: 0xd8dce8, acc: 0xff3fbf, glow: 0x5af0ff, leg: 'hairpin', r: 0.05, motif: 'neon', alt: [[0x5a2a6a, 0x2a2a3a], [0x2a5a6a, 0x323246]] },
  club: { wood: 0xe8e0d0, wood2: 0x2a4a8a, fab: 0x2a6ac8, fab2: 0xffb020, metal: 0xc8ccd4, acc: 0xffb020, glow: 0xfff4c8, leg: 'tube', r: 0.06, motif: 'pennant', alt: [[0xd83a3a, 0xe8e0d0], [0x2aa85a, 0xe0d8c4]] },
  nook: { wood: 0xd89a5a, wood2: 0x9a5a2a, fab: 0xf8d8e8, fab2: 0xfff4d8, metal: 0xe8c8a8, acc: 0xff8ab0, glow: 0xffe0b0, leg: 'bun', r: 0.1, motif: 'biscuit', alt: [[0xb8e8c8, 0xc88a4a], [0xc8b8f8, 0xe0aa6a]] },
  chalet: { wood: 0xd8b07a, wood2: 0x8a5a32, fab: 0xc83a3a, fab2: 0xf2f2f2, metal: 0x9ab0c0, acc: 0x6ac8e8, glow: 0xffd8a0, leg: 'block', r: 0.06, motif: 'snowflake', alt: [[0x3a6ac8, 0xc8a070], [0x3a8a5a, 0xe0c08a]] },
  studio: { wood: 0xf4ece0, wood2: 0x2a2a2a, fab: 0xff8a7a, fab2: 0xf8f4ec, metal: 0xc8c0b0, acc: 0xff8a7a, glow: 0xfff2d8, leg: 'block', r: 0.015, motif: 'fold', alt: [[0x7ab8d8, 0xece2d2], [0xa8d87a, 0xf0e6d8]] },
  suite: { wood: 0xe8c890, wood2: 0xb08a4a, fab: 0x2a5ab8, fab2: 0xf2d87a, metal: 0xe8b840, acc: 0xe8b840, glow: 0xffe8a0, leg: 'pillar', r: 0.04, motif: 'sun', alt: [[0x2aa89a, 0xd8b880], [0xc84a3a, 0xf0d8a8]] },
  tinytown: { wood: 0xf2f2f2, wood2: 0x3a3a4a, fab: 0xe84a4a, fab2: 0xffd23f, metal: 0xa8b0bc, acc: 0xe84a4a, glow: 0xfff0a0, leg: 'block', r: 0.07, motif: 'block', alt: [[0x3a8ae8, 0xf2f2f2], [0x4ac86a, 0xe8e8e8]] },
  bigtop: { wood: 0xf8f0e0, wood2: 0xc83a4a, fab: 0xe83a5a, fab2: 0xffffff, metal: 0xe8c040, acc: 0xe83a5a, glow: 0xfff0a0, leg: 'turned', r: 0.06, motif: 'stripe', alt: [[0x3a6ae8, 0xf8f0e0], [0x4ab86a, 0xfaf2e2]] },
  cadet: { wood: 0xe8e4dc, wood2: 0x8a6a40, fab: 0x8ab8ff, fab2: 0xffffff, metal: 0xd8a848, acc: 0x8ab8ff, glow: 0xf0f8ff, leg: 'tube', r: 0.09, motif: 'cloud', alt: [[0xffb8c8, 0xe8e4dc], [0xb8e8a8, 0xece6da]] },
};
export function styleFor(setId, variant = 0) {
  const S = { ...(STYLES[setId] || STYLES.base) };
  const v = (variant | 0) % 3;
  if (v > 0 && S.alt?.[v - 1]) { S.fab = S.alt[v - 1][0]; S.wood = S.alt[v - 1][1]; }
  return S;
}
export const VARIANT_NAMES = ['Classic', 'Alt colour', 'Bright'];

// ------------------------------------------------------------------ build context
function ctxFor(k, S, dims) {
  const [W, H, D] = dims; const g = k.group();
  const rr = (w, h, d) => Math.max(0.004, Math.min(S.r, w * 0.3, h * 0.3, d * 0.3));
  const C = {
    k, S, g, W, H, D,
    add(o, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, parent = g) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; },
    box(w, h, d, c, x = 0, y = 0, z = 0, ry = 0, parent) { return C.add(k.roundedBox(w, h, d, rr(w, h, d), c), x, y, z, ry, 0, 0, parent); },
    sharp(w, h, d, c, x = 0, y = 0, z = 0, ry = 0, parent) { return C.add(k.box(w, h, d, c), x, y, z, ry, 0, 0, parent); },
    cyl(rt, rb, h, c, x = 0, y = 0, z = 0, seg = 16, parent) { return C.add(k.cyl(rt, rb, h, c, seg), x, y, z, 0, 0, 0, parent); },
    rod(r, len, c, x, y, z, axis = 'x', seg = 10, parent) { const m = k.cyl(r, r, len, c, seg); m.geometry.translate(0, -len / 2, 0); const o = C.add(m, x, y, z, 0, 0, 0, parent); if (axis === 'x') o.rotation.z = Math.PI / 2; else if (axis === 'z') o.rotation.x = Math.PI / 2; return o; },
    sph(r, c, x = 0, y = 0, z = 0, parent) { return C.add(k.sphere(r, c), x, y - r, z, 0, 0, 0, parent); },
    blob(r, c, sx, sy, sz, x = 0, y = 0, z = 0, parent) { return C.add(k.blob(r, c, undefined, sx, sy, sz), x, y, z, 0, 0, 0, parent); },
    glow(c = S.glow) { return k.glow(c); },
    named(name, parent = g) { const n = k.group(); n.name = name; parent.add(n); return n; },
    // four legs inside a w x d footprint, height h, by the style's leg type
    legs(w, d, h, inset = 0.06, c = S.wood2, parent) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C.leg(sx * (w / 2 - inset), sz * (d / 2 - inset), h, c, parent);
    },
    leg(x, z, h, c = S.wood2, parent) {
      switch (S.leg) {
        case 'block': C.box(0.07, h, 0.07, c, x, 0, z, 0, parent); break;
        case 'tube': C.cyl(0.022, 0.022, h, S.metal, x, 0, z, 10, parent); C.cyl(0.035, 0.035, 0.02, S.metal, x, 0, z, 10, parent); break;
        case 'hairpin': for (const o of [-0.025, 0.025]) { const r = C.cyl(0.008, 0.008, h, S.metal, x + o, 0, z, 6, parent); r.rotation.z = o * 3; } break;
        case 'bun': C.cyl(0.03, 0.03, h, c, x, 0, z, 10, parent); C.blob(0.055, S.wood, 1, 0.7, 1, x, 0, z, parent); break;
        case 'pillar': C.cyl(0.045, 0.05, h, c, x, 0, z, 10, parent); C.box(0.11, 0.03, 0.11, c, x, h - 0.03, z, 0, parent); break;
        case 'claw': C.cyl(0.025, 0.035, h, c, x, 0, z, 10, parent); C.sph(0.04, S.metal, x, 0.04, z, parent); break;
        case 'turned': C.cyl(0.025, 0.04, h, c, x, 0, z, 10, parent); C.sph(0.035, c, x, h * 0.55, z, parent); break;
        default: C.cyl(0.024, 0.04, h, c, x, 0, z, 10, parent);
      }
    },
    cushion(w, h, d, c, x, y, z, parent) { return C.add(k.roundedBox(w, h, d, Math.min(0.08, h * 0.45, w * 0.3, d * 0.3), c), x, y, z, 0, 0, 0, parent); },
    // the set's motif, a small emblem facing +Z centred at (x, y, z), size s
    motif(x, y, z, s = 0.12, parent = g, ry = 0) {
      const m = k.group(); C.add(m, x, y, z, ry, 0, 0, parent);
      const A = (o, a = 0, b = 0, c = 0, rz = 0) => { o.position.set(a, b, c); o.rotation.z = rz; m.add(o); return o; };
      switch (S.motif) {
        case 'daisy': for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const p = k.blob(s * 0.28, 0xffffff, undefined, 1, 1, 0.35); p.geometry.translate(0, -s * 0.28, 0); A(p, Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42, 0); } { const c = k.blob(s * 0.26, 0xffd23f, undefined, 1, 1, 0.5); c.geometry.translate(0, -s * 0.26, 0); A(c, 0, 0, s * 0.05); } break;
        case 'porthole': { const t = k.torus(s * 0.5, s * 0.1, S.metal); t.geometry.translate(0, -s * 0.6, 0); A(t); const gl = k.cyl(s * 0.45, s * 0.45, 0.01, k.glow(S.glow), 16); gl.rotation.x = Math.PI / 2; A(gl, 0, 0, -0.004); gl.rotation.x = Math.PI / 2; break; }
        case 'shield': { const sh = k.roundedBox(s * 0.8, s, s * 0.12, s * 0.12, S.acc); sh.geometry.translate(0, -s / 2, 0); A(sh); const b = k.box(s * 0.12, s * 0.8, s * 0.16, S.fab2); b.geometry.translate(0, -s * 0.4, 0); A(b); const b2 = k.box(s * 0.6, s * 0.12, s * 0.16, S.fab2); b2.geometry.translate(0, -s * 0.06, 0); A(b2, 0, 0.05 * s, 0); break; }
        case 'rope': { const t = k.torus(s * 0.45, s * 0.09, 0xe8d6a8); t.geometry.translate(0, -s * 0.54, 0); A(t); const t2 = k.torus(s * 0.25, s * 0.08, 0xd8c08a); t2.geometry.translate(0, -s * 0.33, 0); A(t2, 0, 0, 0.01); break; }
        case 'gear': { const c = k.cyl(s * 0.38, s * 0.38, s * 0.12, S.metal, 14); c.rotation.x = Math.PI / 2; A(c); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const t = k.box(s * 0.16, s * 0.16, s * 0.12, S.metal); t.geometry.translate(0, -s * 0.08, -s * 0.06); A(t, Math.cos(a) * s * 0.44, Math.sin(a) * s * 0.44, 0, a); } const hub = k.cyl(s * 0.12, s * 0.12, s * 0.16, S.wood2, 10); hub.rotation.x = Math.PI / 2; A(hub, 0, 0, 0.01); break; }
        case 'candle': { const c = k.cyl(s * 0.14, s * 0.16, s * 0.6, 0xf2ead8, 10); c.geometry.translate(0, -s * 0.5, 0); A(c); const f = k.cone(s * 0.1, s * 0.3, k.glow(0xffb040), 8); f.geometry.translate(0, s * 0.1, 0); A(f); break; }
        case 'leaf': { const l = k.blob(s * 0.4, 0x5ac85a, undefined, 0.6, 1.1, 0.2); l.geometry.translate(0, -s * 0.44, 0); A(l, 0, 0, 0, 0.4); const l2 = k.blob(s * 0.3, 0x3e9a4a, undefined, 0.6, 1.1, 0.2); l2.geometry.translate(0, -s * 0.33, 0); A(l2, -s * 0.2, -s * 0.1, 0.01, -0.5); break; }
        case 'neon': { const b = k.roundedBox(s * 1.2, s * 0.14, s * 0.1, s * 0.05, k.glow(S.glow)); A(b, 0, s * 0.1, 0); const b2 = k.roundedBox(s * 0.8, s * 0.14, s * 0.1, s * 0.05, k.glow(S.acc)); A(b2, 0, -s * 0.2, 0); break; }
        case 'pennant': { const p = k.cone(s * 0.45, s * 1.1, S.acc, 3); p.rotation.z = -Math.PI / 2; p.scale.z = 0.15; A(p, -s * 0.4, 0, 0, -Math.PI / 2); break; }
        case 'biscuit': { const d = k.cyl(s * 0.45, s * 0.45, s * 0.12, 0xe8b070, 14); d.rotation.x = Math.PI / 2; A(d); for (const [a, b] of [[-0.18, 0.12], [0.16, 0.1], [0, -0.18]]) { const dot = k.sphere(s * 0.06, 0x7a4a2a); dot.geometry.translate(0, -s * 0.06, 0); A(dot, a * s, b * s, s * 0.08); } break; }
        case 'snowflake': for (let i = 0; i < 3; i++) { const b = k.box(s * 0.12, s * 0.95, s * 0.06, 0xffffff); b.geometry.translate(0, -s * 0.475, 0); A(b, 0, 0, 0, (i * Math.PI) / 3); } break;
        case 'fold': { const t1 = k.cone(s * 0.5, s * 0.6, S.acc, 3); t1.scale.z = 0.12; A(t1, -s * 0.15, -s * 0.3, 0); const t2 = k.cone(s * 0.35, s * 0.45, 0x7ab8d8, 3); t2.scale.z = 0.12; A(t2, s * 0.25, -s * 0.3, 0.01); break; }
        case 'sun': { const d = k.cyl(s * 0.3, s * 0.3, s * 0.08, k.glow(0xffd23f), 16); d.rotation.x = Math.PI / 2; A(d); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = k.box(s * 0.08, s * 0.2, s * 0.06, S.metal); r.geometry.translate(0, -s * 0.1, 0); A(r, Math.cos(a) * s * 0.45, Math.sin(a) * s * 0.45, 0, a - Math.PI / 2); } break; }
        case 'block': [[0xe84a4a, -0.3], [0x3a8ae8, 0], [0xffd23f, 0.3]].forEach(([c, x], i) => { const b = k.roundedBox(s * 0.28, s * 0.28, s * 0.2, s * 0.04, c); A(b, x * s, -s * 0.3 + (i % 2) * s * 0.1, 0); }); break;
        case 'stripe': for (let i = 0; i < 3; i++) { const b = k.box(s * 0.25, s, s * 0.06, i % 2 ? 0xffffff : S.acc); b.geometry.translate(0, -s / 2, 0); A(b, (i - 1) * s * 0.25, 0, 0); } break;
        case 'cloud': { const c = k.cloud(s * 0.35, 0xffffff); A(c, 0, -s * 0.3, 0); break; }
        default: { const d = k.cyl(s * 0.3, s * 0.3, s * 0.06, S.acc, 14); d.rotation.x = Math.PI / 2; A(d); }
      }
      return m;
    },
    lampShade(r, h, x, y, z, parent = g) { // a shade with a glowing bulb inside (named glow for the Light verb)
      const sh = C.cyl(r * 0.72, r, h, S.fab2, x, y, z, 18, parent);
      const gl = C.named('glowLamp', parent); C.sph(r * 0.45, C.glow(), x, y + h * 0.35, z, gl);
      const ring = C.add(k.torus(r * 0.98, 0.012, S.acc), x, y - 0.012, z, 0, Math.PI / 2, 0, parent); ring.position.y = y + 0.004; ring.geometry.translate(0, -(r * 0.98 + 0.012), 0);
      return sh;
    },
    books(w, y, z, n, parent = g) { // a row of books standing on a shelf at height y
      const cols = [0xc83a3a, 0x3a6ac8, 0x3aa85a, 0xe8b040, 0x8a4fc8, 0xf2ead8, 0x2a2a3a];
      let x = -w / 2 + 0.03; let i = 0;
      while (x < w / 2 - 0.06 && i < n) { const bw = 0.04 + ((i * 37) % 5) * 0.008; const bh = 0.16 + ((i * 53) % 7) * 0.015; C.box(bw, bh, 0.16, cols[(i * 3 + n) % cols.length], x + bw / 2, y, z, 0, parent); x += bw + 0.008; i++; }
    },
    frame(w, h, c, x, y, z, inner, parent = g) { // picture frame: border + inner panel
      C.box(w, h, 0.05, c, x, y, z, 0, parent); C.sharp(w * 0.8, h * 0.78, 0.02, inner ?? S.fab2, x, y + h * 0.11, z + 0.025, 0, parent);
    },
  };
  return C;
}

// ------------------------------------------------------------------ slot builders (shared by every set)
const SLOT = {
  bed(C) { const { W, H, D, S } = C; const fh = 0.32;
    C.box(W, fh, D, S.wood, 0, 0.12, 0); C.legs(W, D, 0.14, 0.08);
    C.cushion(W - 0.12, 0.2, D - 0.2, 0xf8f6f0, 0, 0.12 + fh, 0.02); // mattress
    C.cushion(W - 0.1, 0.12, D * 0.62, S.fab, 0, 0.12 + fh + 0.12, D * 0.17); // quilt
    C.sharp(W - 0.08, 0.03, 0.12, S.fab2, 0, 0.12 + fh + 0.2, D * 0.17 - D * 0.31 + 0.05);
    C.cushion(W * 0.36, 0.12, 0.32, 0xffffff, -W * 0.22, 0.12 + fh + 0.18, -D / 2 + 0.3); C.cushion(W * 0.36, 0.12, 0.32, 0xffffff, W * 0.22, 0.12 + fh + 0.18, -D / 2 + 0.3);
    C.box(W, H, 0.1, S.wood, 0, 0, -D / 2 + 0.05); C.box(W, 0.5, 0.08, S.wood, 0, 0, D / 2 - 0.04);
    C.box(W + 0.04, 0.05, 0.14, S.wood2, 0, H - 0.05, -D / 2 + 0.05); C.motif(0, H * 0.72, -D / 2 + 0.11, 0.18); },
  sofa(C) { const { W, H, D, S } = C; const arm = 0.18;
    C.box(W, 0.3, D, S.fab, 0, 0.1, 0); C.legs(W, D, 0.12, 0.08);
    for (const sx of [-1, 1]) C.cushion(arm, 0.62, D, S.fab, sx * (W / 2 - arm / 2), 0.1, 0);
    C.cushion(W - arm * 2, H - 0.12, 0.22, S.fab, 0, 0.1, -D / 2 + 0.11);
    const n = W > 1.4 ? 2 : 1; for (let i = 0; i < n; i++) C.cushion((W - arm * 2) / n - 0.03, 0.14, D - 0.3, S.fab2, -((W - arm * 2) / 2) + ((W - arm * 2) / n) * (i + 0.5), 0.4, 0.06);
    C.cushion(0.36, 0.3, 0.12, S.acc, -W / 2 + arm + 0.25, 0.5, -D / 2 + 0.3); C.motif(0, H * 0.7, -D / 2 + 0.23, 0.12); },
  chair(C) { const { W, H, D, S } = C; const sh = 0.46;
    C.legs(W, D, sh - 0.05, 0.06); C.box(W, 0.06, D, S.wood, 0, sh - 0.06, 0); C.cushion(W - 0.08, 0.06, D - 0.1, S.fab, 0, sh, 0.01);
    for (const sx of [-1, 1]) C.box(0.05, H - sh + 0.05, 0.05, S.wood, sx * (W / 2 - 0.05), sh - 0.05, -D / 2 + 0.04);
    C.box(W - 0.06, (H - sh) * 0.42, 0.05, S.wood, 0, H - (H - sh) * 0.42, -D / 2 + 0.04); C.motif(0, H - (H - sh) * 0.2, -D / 2 + 0.075, 0.1); },
  table(C) { const { W, H, D, S } = C;
    C.box(W, 0.06, D, S.wood, 0, H - 0.06, 0); C.sharp(W - 0.14, 0.08, D - 0.14, S.wood2, 0, H - 0.14, 0); C.legs(W, D, H - 0.06, 0.1);
    C.sharp(W * 0.55, 0.008, D * 0.3, S.fab2, 0, H, 0); C.cyl(0.05, 0.06, 0.12, S.metal, 0, H, 0, 10); C.sph(0.06, S.acc, 0, H + 0.2, 0); },
  side(C) { const { W, H, D, S } = C;
    C.box(W, 0.05, D, S.wood, 0, H - 0.05, 0); C.box(W - 0.06, H * 0.38, D - 0.06, S.wood, 0, H * 0.45, 0); C.legs(W, D, H * 0.46, 0.06);
    C.sph(0.025, S.metal, 0, H * 0.66, D / 2 - 0.01); C.motif(0, H * 0.58, D / 2 - 0.02, 0.08); },
  desk(C) { const { W, H, D, S } = C;
    C.box(W, 0.05, D, S.wood, 0, H - 0.05, 0); C.box(W * 0.34, H - 0.05, D - 0.04, S.wood, W / 2 - W * 0.17, 0, 0); C.legs(W, D, H - 0.05, 0.05);
    for (let i = 0; i < 3; i++) { C.sharp(W * 0.3, (H - 0.12) / 3 - 0.03, 0.02, S.wood2, W / 2 - W * 0.17, 0.04 + i * ((H - 0.12) / 3), D / 2); C.sph(0.018, S.metal, W / 2 - W * 0.17, 0.12 + i * ((H - 0.12) / 3), D / 2 + 0.02); }
    C.box(0.3, 0.02, 0.22, 0xf8f4e8, -W * 0.15, H, 0.02); C.cyl(0.035, 0.03, 0.1, S.acc, -W * 0.38, H, -D * 0.2, 10); },
  shelf(C) { const { W, H, D, S } = C; const n = Math.max(3, Math.round(H / 0.42));
    for (const sx of [-1, 1]) C.box(0.05, H, D, S.wood, sx * (W / 2 - 0.025), 0, 0);
    C.sharp(W - 0.06, H - 0.01, 0.02, S.wood2, 0, 0.005, -D / 2 + 0.013);
    for (let i = 0; i <= n; i++) { const y = i === n ? H - 0.04 : 0.02 + (i * (H - 0.06)) / n; C.box(W - 0.02, 0.04, D - 0.01, S.wood, 0, y, 0.004); if (i < n && i % 2 === 0 && !C.readable) C.books(W - 0.1, y + 0.04, 0.0, 9 + i); }
    // the maker's own books: the two book shelves first (upper one first), then the shelves between them
    if (C.readable) { const at = (i) => 0.06 + (i * (H - 0.06)) / n, all = [...Array(n).keys()]; const rows = [...all.filter((i) => i % 2 === 0).reverse(), ...(manyBooks(C.readable, W - 0.12) ? all.filter((i) => i % 2) : [])]; shelfBooks(C, C.readable, { w: W - 0.12, rows: rows.map(at), h: Math.min(0.3, (H - 0.06) / n - 0.08), d: D * 0.55 }); }
    C.motif(0, H - 0.02, D / 2 - 0.02, 0.1); },
  wardrobe(C) { const { W, H, D, S } = C;
    C.box(W, H - 0.1, D, S.wood, 0, 0.08, 0); C.legs(W, D, 0.1, 0.06); C.box(W + 0.06, 0.06, D + 0.05, S.wood2, 0, H - 0.06, 0);
    for (const sx of [-1, 1]) { C.sharp(W / 2 - 0.05, H - 0.32, 0.02, S.wood2, sx * (W / 4), 0.2, D / 2); C.sharp(W / 2 - 0.12, H - 0.5, 0.02, S.fab2, sx * (W / 4), 0.29, D / 2 + 0.016); C.cyl(0.015, 0.015, 0.16, S.metal, sx * 0.05, H * 0.5, D / 2 + 0.03, 8); }
    C.motif(0, H - 0.18, D / 2 + 0.02, 0.12); },
  lamp(C) { const { H, S } = C; C.cyl(0.18, 0.2, 0.04, S.wood2, 0, 0, 0, 18); C.cyl(0.022, 0.022, H - 0.4, S.metal, 0, 0.04, 0, 8); C.lampShade(0.24, 0.34, 0, H - 0.38, 0); },
  tlamp(C) { const { H, S } = C; C.cyl(0.08, 0.1, 0.06, S.wood2, 0, 0, 0, 14); C.blob(0.08, S.acc, 1, 1.2, 1, 0, 0.05, 0); C.cyl(0.015, 0.015, H * 0.35, S.metal, 0, 0.2, 0, 6); C.lampShade(0.15, 0.2, 0, H - 0.2, 0); },
  rug(C) { const { W, D, S } = C;
    const base = C.add(C.k.roundedBox(W, 0.02, D, 0.008, S.fab), 0, 0, 0); base.receiveShadow = true; base.castShadow = false;
    C.sharp(W - 0.18, 0.024, D - 0.18, S.fab2, 0, 0.0, 0).castShadow = false; C.sharp(W - 0.34, 0.028, D - 0.34, S.acc, 0, 0.0, 0).castShadow = false;
    C.sharp(W - 0.5, 0.03, D - 0.5, S.fab, 0, 0, 0).castShadow = false;
    for (const sz of [-1, 1]) for (let x = -W / 2 + 0.08; x <= W / 2 - 0.07; x += 0.12) C.sharp(0.025, 0.012, 0.08, S.fab2, x, 0, sz * (D / 2 + 0.03)).castShadow = false; },
  art(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.025;
    C.box(W, H, 0.05, S.wood2, 0, 0, z); C.sharp(W - 0.1, H - 0.1, 0.02, 0xf4eedc, 0, 0.05, z + 0.025);
    C.sharp(W - 0.14, (H - 0.14) * 0.45, 0.02, S.acc, 0, 0.07, z + 0.03); C.add(C.k.sphere(Math.min(W, H) * 0.1, 0xffd23f), W * 0.22, H * 0.62, z + 0.03);
    C.add(C.k.cone(W * 0.22, H * 0.35, S.fab, 3), -W * 0.12, 0.08 + (H - 0.14) * 0.3, z + 0.035).scale.z = 0.1; C.motif(0, H - 0.02, z + 0.06, 0.06); },
  clock(C) { const { W, H, D, S } = C; const r = Math.min(W, H) / 2; const z = -D / 2;
    const face = C.add(C.k.cyl(r, r, 0.05, S.wood, 24), 0, r, z + 0.03, 0, Math.PI / 2, 0); face.geometry.translate(0, -0.025, 0);
    const f2 = C.add(C.k.cyl(r * 0.84, r * 0.84, 0.02, 0xfaf6ec, 24), 0, r, z + 0.06, 0, Math.PI / 2, 0); f2.geometry.translate(0, -0.01, 0);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; C.sharp(0.015, i % 3 ? 0.025 : 0.05, 0.01, S.wood2, Math.sin(a) * r * 0.7, r + Math.cos(a) * r * 0.7 - 0.012, z + 0.07, -a); }
    const hands = C.named('animClock'); hands.position.set(0, r, z + 0.075);
    const hh = C.k.box(0.02, r * 0.45, 0.008, 0x2a2a2a); hands.add(hh); const mh = C.k.box(0.012, r * 0.68, 0.008, 0x2a2a2a); mh.name = 'min'; mh.position.z = 0.006; hands.add(mh);
    C.sph(0.02, S.acc, 0, r + 0.02, z + 0.085); },
  plant(C) { const { H, S } = C; const ph = Math.min(0.4, H * 0.35);
    C.cyl(0.2, 0.15, ph, S.acc, 0, 0, 0, 16); C.cyl(0.215, 0.215, 0.05, S.wood2, 0, ph - 0.04, 0, 16); C.cyl(0.18, 0.18, 0.02, 0x5a3a24, 0, ph + 0.003, 0, 16);
    const leaves = [0x4aa84a, 0x5ac85a, 0x3e8a3e];
    for (let i = 0; i < 7; i++) { const a = i * 2.39; const h = ph + (H - ph) * (0.35 + ((i * 37) % 10) / 16); const l = C.blob(0.1 + (i % 3) * 0.03, leaves[i % 3], 0.7, 1.7, 0.35, Math.cos(a) * 0.08, ph, Math.sin(a) * 0.08); l.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5); l.scale.y = (h - ph) / 0.5; }
    C.sph(0.035, S.fab, 0.06, H * 0.88, 0.04); },
  stove(C) { const { W, H, D, S } = C;
    C.box(W, H - 0.06, D, S.wood, 0, 0.04, 0); C.sharp(W + 0.02, 0.05, D + 0.02, S.metal, 0, H - 0.05, 0); C.legs(W, D, 0.05, 0.05, S.metal);
    C.sharp(W * 0.7, H * 0.42, 0.02, 0x2a2a2a, 0, 0.16, D / 2); C.sharp(W * 0.56, H * 0.28, 0.025, C.glow(0xff8a3a), 0, 0.22, D / 2 + 0.005);
    C.rod(0.012, W * 0.6, S.metal, W * 0.3, H * 0.66, D / 2 + 0.04, 'x', 8);
    for (const sx of [-1, 1]) { const b = C.cyl(0.11, 0.11, 0.02, 0x3a3a3a, sx * W * 0.22, H + 0.002, 0, 16); C.cyl(0.06, 0.06, 0.022, 0x5a5a5a, sx * W * 0.22, H + 0.004, 0, 12); }
    for (let i = 0; i < 3; i++) C.cyl(0.025, 0.025, 0.03, S.acc, -W * 0.3 + i * W * 0.3, H * 0.8, D / 2 + 0.01, 10).rotation.x = Math.PI / 2;
    C.cyl(0.1, 0.09, 0.12, S.acc, W * 0.22, H + 0.02, 0, 14); },
  chest(C) { const { W, H, D, S } = C;
    C.box(W, H * 0.62, D, S.wood, 0, 0, 0); const lid = C.named('animLid'); lid.position.set(0, H * 0.62, -D / 2);
    const l = C.k.roundedBox(W + 0.02, H * 0.38, D + 0.02, Math.min(S.r, 0.05), S.wood); l.position.z = D / 2; lid.add(l);
    for (const sx of [-0.33, 0.33]) { C.sharp(0.06, H * 0.62, D + 0.02, S.metal, sx * W, 0.006, 0); const s2 = C.k.box(0.06, H * 0.38 + 0.01, D + 0.04, S.metal); s2.position.set(sx * W, 0, D / 2); lid.add(s2); }
    C.box(0.12, 0.12, 0.04, S.metal, 0, H * 0.5, D / 2 + 0.01); C.motif(0, H * 0.34, D / 2 + 0.01, 0.12); },
  music(C) { const { W, H, D, S } = C;
    C.box(W, H * 0.8, D, S.wood, 0, 0, 0); C.sharp(W * 0.45, H * 0.5, 0.02, S.fab2, -W * 0.18, H * 0.12, D / 2);
    for (let i = 0; i < 4; i++) C.sharp(W * 0.4, 0.01, 0.022, S.wood2, -W * 0.18, H * 0.16 + i * H * 0.11, D / 2 + 0.002);
    C.cyl(0.04, 0.04, 0.03, S.acc, W * 0.26, H * 0.5, D / 2, 12).rotation.x = Math.PI / 2; C.cyl(0.03, 0.03, 0.03, S.metal, W * 0.26, H * 0.25, D / 2, 12).rotation.x = Math.PI / 2;
    C.rod(0.008, H * 0.6, S.metal, W * 0.35, H * 0.8, -D * 0.2, 'y', 6); C.sph(0.02, S.acc, W * 0.35, H * 1.4, -D * 0.2);
    C.box(W * 0.5, 0.05, D * 0.4, S.wood2, 0, H * 0.8, 0); },
  window(C) { const { W, H, D, S } = C; const z = -D / 2;
    C.box(W, H, 0.06, S.wood, 0, 0, z + 0.03); C.sharp(W - 0.1, H - 0.1, 0.02, C.glow(0xcfeaff), 0, 0.05, z + 0.056);
    C.sharp(0.04, H - 0.1, 0.03, S.wood, 0, 0.05, z + 0.065); C.sharp(W - 0.1, 0.04, 0.03, S.wood, 0, H / 2 - 0.02, z + 0.065);
    C.box(W + 0.1, 0.05, 0.16, S.wood2, 0, -0.02, z + 0.08);
    for (const sx of [-1, 1]) C.cushion(W * 0.22, H * 0.9, 0.04, S.fab, sx * (W / 2 - W * 0.06), H * 0.05, z + 0.1);
    C.cyl(0.05, 0.04, 0.08, S.acc, W * 0.25, 0.03, z + 0.1, 10); C.blob(0.06, 0x5ac85a, 1, 1, 1, W * 0.25, 0.1, z + 0.1); },
};
SLOT.tlamp.top = 0;

// ------------------------------------------------------------------ signature builders (2 per set)
const SIG = {
  springsofa(C) { SLOT.sofa(C); const { W, D, S } = C; for (let i = 0; i < 4; i++) { const t = C.add(C.k.torus(0.05, 0.012, S.metal), -W / 2 + 0.35 + i * (W - 0.7) / 3, 0.0, D / 2 - 0.02, 0, 0, 0); t.scale.y = 0.7; } C.sph(0.05, 0xff4fa0, W / 2 - 0.3, 0.6, D / 2 - 0.1); },
  beehive(C) { const { W, H, S } = C; C.legs(W * 0.8, W * 0.8, 0.35, 0.06); for (let i = 0; i < 3; i++) C.box(W * (0.9 - i * 0.06), (H - 0.5) / 3 - 0.02, W * (0.9 - i * 0.06), i % 2 ? 0xf2d26a : 0xe8b840, 0, 0.35 + i * ((H - 0.5) / 3), 0); C.add(C.k.cone(W * 0.6, 0.22, S.wood2, 4), 0, H - 0.22, 0, Math.PI / 4); C.sharp(0.16, 0.04, 0.04, 0x2a1a0a, 0, 0.42, W * 0.45); const b = C.named('animBees'); for (let i = 0; i < 3; i++) { const bee = C.k.blob(0.035, 0xffd23f, undefined, 1.3, 1, 1); bee.position.set(Math.cos(i * 2.1) * 0.35, 0.6 + i * 0.15, Math.sin(i * 2.1) * 0.35); b.add(bee); } },
  gravpad(C) { const { W, D, S } = C; C.cyl(W / 2, W / 2 + 0.02, 0.12, S.metal, 0, 0, 0, 24); C.cyl(W / 2 - 0.12, W / 2 - 0.12, 0.14, 0x2a3a5a, 0, 0, 0, 24); const gl = C.named('glowPad'); C.cyl(W / 2 - 0.2, W / 2 - 0.2, 0.16, C.glow(0x9ae8ff), 0, 0, 0, 24, gl); for (let i = 0; i < 3; i++) { const r = C.add(C.k.torus(W / 2 - 0.25 - i * 0.12, 0.015, C.glow(0x5af0ff)), 0, 0.3 + i * 0.2, 0, 0, Math.PI / 2, 0, gl); r.geometry.translate(0, -(W / 2 - 0.25 - i * 0.12 + 0.015), 0); } },
  hologlobe(C) { const { W, H, S } = C; C.cyl(W * 0.35, W * 0.45, 0.2, S.metal, 0, 0, 0, 18); C.cyl(0.05, 0.05, H * 0.35, S.metal, 0, 0.2, 0, 8); const gl = C.named('animGlobe'); gl.position.y = H * 0.68; const s = C.k.sphere(W * 0.3, C.k.mat(0x5aa8ff, { transparent: true, opacity: 0.55, emissive: 0x2a6aaa })); s.position.y = -W * 0.3; gl.add(s); for (let i = 0; i < 3; i++) { const r = C.k.torus(W * 0.36, 0.008, C.glow(0x9ae8ff)); r.geometry.translate(0, -(W * 0.36 + 0.008), 0); r.rotation.set(Math.PI / 2 + i * 0.6, i, 0); gl.add(r); } },
  armour(C) { const { W, H, S } = C; C.cyl(W * 0.4, W * 0.45, 0.1, S.wood2, 0, 0, 0, 16); C.cyl(0.03, 0.03, H * 0.4, S.wood2, 0, 0.1, 0, 8); const m = S.metal; C.box(0.28, 0.35, 0.18, m, 0, H * 0.42, 0); C.box(0.42, 0.5, 0.26, m, 0, H * 0.58, 0); C.sph(0.14, m, 0, H * 0.94, 0); C.sharp(0.2, 0.03, 0.02, 0x1a1a1a, 0, H * 0.9, 0.13); for (const sx of [-1, 1]) { C.sph(0.1, m, sx * 0.27, H * 0.82, 0); C.add(C.k.capsule(0.06, 0.4, m), sx * 0.3, H * 0.42, 0); } C.motif(0, H * 0.75, 0.14, 0.16); C.add(C.k.cone(0.05, 0.25, S.acc, 8), 0, H, 0); },
  secretcase(C) { SLOT.shelf(C); const { W, H, D } = C; C.box(0.05, 0.22, 0.16, 0xc8a040, W * 0.18, H * 0.5, 0.02); },
  aquawall(C) { const { W, H, D, S } = C; C.box(W, 0.6, D, S.wood, 0, 0, 0); C.box(W, 0.08, D, S.wood2, 0, H - 0.08, 0); C.add(C.k.roundedBox(W - 0.06, H - 0.7, D - 0.06, 0.02, C.k.mat(0x6ac8e8, { transparent: true, opacity: 0.4, emissive: 0x1a4a6a })), 0, 0.6, 0); C.sharp(W - 0.1, 0.06, D - 0.1, 0xe8d8a8, 0, 0.6, 0); for (let i = 0; i < 4; i++) C.blob(0.05 + (i % 2) * 0.03, 0x3aa85a, 0.4, 3, 0.4, -W / 2 + 0.3 + i * 0.45, 0.62, -D / 4 + (i % 2) * 0.1); C.named('animTank').position.set(0, 0.6 + (H - 0.7) / 2, 0); C.motif(0, 0.42, D / 2 + 0.01, 0.14); },
  hammock(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) { C.cyl(0.05, 0.06, H, S.wood2, sx * (W / 2 - 0.06), 0, 0, 10); C.cyl(0.12, 0.12, 0.06, S.wood2, sx * (W / 2 - 0.06), 0, 0, 12); } const cloth = C.add(C.k.blob(0.5, S.fab, undefined, (W - 0.4) / 1, 0.18, D * 0.9), 0, H * 0.32, 0); for (const sx of [-1, 1]) C.rod(0.012, 0.32, 0xe8d6a8, sx * (W / 2 - 0.08), H * 0.9, 0, 'y', 6); for (let i = -2; i <= 2; i++) C.sharp(0.04, 0.012, D * 0.85, S.fab2, i * (W - 0.6) / 5, H * 0.32 + 0.16, 0); },
  railway(C) { const { W, D, S } = C; C.box(W, 0.2, D, 0x5aa85a, 0, 0, 0); const t = C.add(C.k.torus(W * 0.36, 0.03, 0x5a4a3a), 0, 0.2, 0, 0, Math.PI / 2, 0); t.geometry.translate(0, -(W * 0.36 + 0.03), 0); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; C.sharp(0.03, 0.02, 0.14, S.wood2, Math.cos(a) * W * 0.36, 0.2, Math.sin(a) * W * 0.36, -a); } const tr = C.named('animTrain'); tr.position.y = 0.22; const loco = C.k.group(); loco.position.x = W * 0.36; tr.add(loco); const bd = C.k.roundedBox(0.12, 0.12, 0.26, 0.03, 0xc83a3a); loco.add(bd); const ch = C.k.cyl(0.025, 0.025, 0.1, 0x2a2a2a, 8); ch.position.set(0, 0.12, 0.08); loco.add(ch); C.add(C.k.cone(0.2, 0.3, 0x5a8a4a, 10), -W * 0.12, 0.2, -D * 0.1); C.blob(0.1, 0x8a9aa8, 1.2, 0.8, 1, W * 0.12, 0.2, D * 0.08); },
  piano(C) { const { W, H, D, S } = C; C.box(W, H, D * 0.6, S.wood, 0, 0, -D * 0.2); C.box(W, 0.08, D, S.wood, 0, H * 0.52, 0); C.sharp(W - 0.1, 0.03, D * 0.3, 0xf8f6f0, 0, H * 0.6, D * 0.25); for (let i = 0; i < 14; i++) C.sharp(0.03, 0.02, D * 0.17, 0x1a1a1a, -W / 2 + 0.12 + i * (W - 0.24) / 13, H * 0.63, D * 0.2); C.legs(W, D * 0.4, H * 0.52, 0.06); C.sharp(W * 0.4, H * 0.25, 0.02, S.fab2, 0, H * 0.68, D * 0.1 + 0.01); C.motif(0, H * 0.95, D * 0.1 + 0.02, 0.14); C.lampShade(0.08, 0.1, W * 0.38, H, -D * 0.2); },
  portrait(C) { const { W, H, D, S } = C; const z = -D / 2; C.box(W, H, 0.06, 0xc8a040, 0, 0, z + 0.03); C.sharp(W - 0.14, H - 0.14, 0.02, 0x3a2a4a, 0, 0.07, z + 0.06); C.blob(W * 0.22, 0xe8d0b0, 1, 1.2, 0.3, 0, H * 0.42, z + 0.07); C.blob(W * 0.3, 0x2a1a3a, 1.2, 0.6, 0.3, 0, 0.07, z + 0.07); const e = C.named('animEyes'); e.position.set(0, H * 0.62, z + 0.12); for (const sx of [-1, 1]) { const ey = C.k.sphere(0.03, 0xffffff); ey.position.x = sx * 0.06; e.add(ey); const pu = C.k.sphere(0.014, 0x1a1a1a); pu.position.set(sx * 0.06, 0.016, 0.022); e.add(pu); } },
  cauldron(C) { const { W, H, S } = C; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; C.cyl(0.03, 0.04, 0.2, 0x2a2a2a, Math.cos(a) * W * 0.3, 0, Math.sin(a) * W * 0.3, 8); } C.blob(W * 0.45, 0x2a2a32, 1, 0.8, 1, 0, 0.1, 0); const rim = C.add(C.k.torus(W * 0.36, 0.04, 0x3a3a42), 0, H * 0.78, 0, 0, Math.PI / 2, 0); rim.geometry.translate(0, -(W * 0.36 + 0.04), 0); const gl = C.named('glowBrew'); C.cyl(W * 0.34, W * 0.34, 0.04, C.glow(0x7aff5a), 0, H * 0.74, 0, 20, gl); for (let i = 0; i < 4; i++) C.sph(0.04 + i * 0.01, C.glow(0xb8ff8a), Math.cos(i * 1.7) * 0.12, H * 0.82 + i * 0.03, Math.sin(i * 1.7) * 0.12, gl); },
  vineswing(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) C.cyl(0.07, 0.08, H, S.wood2, sx * (W / 2 - 0.08), 0, 0, 10); C.rod(0.07, W, S.wood2, W / 2, H - 0.08, 0, 'x', 10); for (const sx of [-1, 1]) C.rod(0.014, H - 0.7, 0x5a8a3a, sx * 0.25, H - 0.08, 0, 'y', 6); C.box(0.7, 0.06, 0.32, S.wood, 0, 0.6, 0); for (let i = 0; i < 6; i++) C.blob(0.08, 0x4aa84a, 1, 0.6, 0.6, -W / 2 + 0.2 + i * (W - 0.4) / 5, H - 0.12, 0.05); },
  terrawall(C) { SIG.aquawall(C); const { W, D } = C; for (let i = 0; i < 3; i++) C.blob(0.12, 0x6a5a3a, 1.4, 0.4, 1, -W / 3 + i * W / 3, 0.62, 0); },
  arcade(C) { const { W, H, D, S } = C; C.box(W, H * 0.55, D, S.wood, 0, 0, 0); C.box(W, H * 0.45, D * 0.6, S.wood, 0, H * 0.55, -D * 0.2); C.sharp(W - 0.12, H * 0.3, 0.03, C.glow(0x2a6aff), 0, H * 0.6, D * 0.1 + 0.01); C.box(W, 0.05, D * 0.4, S.wood2, 0, H * 0.53, D * 0.3); C.cyl(0.02, 0.02, 0.08, S.metal, -W * 0.2, H * 0.58, D * 0.3, 8); C.sph(0.04, 0xff3a3a, -W * 0.2, H * 0.66, D * 0.3); for (let i = 0; i < 2; i++) C.cyl(0.035, 0.035, 0.02, i ? 0xffd23f : 0x3aff8a, W * (0.05 + i * 0.18), H * 0.58, D * 0.3, 12); C.sharp(W - 0.06, H * 0.08, 0.03, C.glow(S.acc), 0, H * 0.9, D * 0.1 + 0.005); for (const sx of [-1, 1]) C.sharp(0.02, H - 0.1, D - 0.02, C.glow(S.glow), sx * (W / 2 + 0.005), 0.05, 0); },
  discofloor(C) { const { W, D } = C; const n = 4; const cols = [0xff3fbf, 0x5af0ff, 0xffe03a, 0x7aff5a]; const gl = C.named('animDisco'); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = C.k.roundedBox(W / n - 0.04, 0.05, D / n - 0.04, 0.01, C.glow(cols[(i + j) % 4])); t.position.set(-W / 2 + (i + 0.5) * W / n, 0, -D / 2 + (j + 0.5) * D / n); t.castShadow = false; gl.add(t); } C.sharp(W + 0.04, 0.03, D + 0.04, 0x1a1a2a, 0, 0, 0); },
  trophycase(C) { SLOT.shelf(C); const { W, H, D } = C; for (let i = 0; i < 3; i++) { const x = -W / 3 + i * W / 3; C.cyl(0.05, 0.07, 0.04, 0x3a3a3a, x, H * 0.52, 0); C.cyl(0.02, 0.02, 0.08, 0xffd23f, x, H * 0.56, 0, 8); C.cyl(0.08, 0.04, 0.1, 0xffd23f, x, H * 0.64, 0, 12); } },
  hoop(C) { const { W, H, D, S } = C; C.box(W, 0.12, D, S.wood2, 0, 0, 0); C.cyl(0.04, 0.04, H - 0.5, S.metal, 0, 0.12, -D / 2 + 0.1, 10); C.box(W * 0.9, 0.6, 0.05, 0xffffff, 0, H - 0.65, -D / 2 + 0.1); C.sharp(W * 0.4, 0.3, 0.06, S.acc, 0, H - 0.6, -D / 2 + 0.1); const r = C.add(C.k.torus(0.18, 0.015, 0xff6a2a), 0, H - 0.65, -D / 2 + 0.33, 0, Math.PI / 2, 0); r.geometry.translate(0, -0.195, 0); C.add(C.k.cyl(0.18, 0.12, 0.25, C.k.mat(0xffffff, { transparent: true, opacity: 0.6 }), 12, { }), 0, H - 0.9, -D / 2 + 0.33); C.sph(0.11, 0xff8a2a, W * 0.3, 0.34, D * 0.25); },
  teapot(C) { const { W, H, S } = C; C.cyl(W / 2, W / 2 + 0.05, 0.4, S.wood, 0, 0, 0, 24); C.cyl(W / 2 - 0.08, W / 2 - 0.08, 0.42, C.k.mat(0xd8a060, { emissive: 0x3a2008 }), 0, 0, 0, 24); C.blob(W * 0.25, S.fab, 1, 0.9, 1, 0, 0.55, 0); C.cyl(0.04, 0.04, 0.2, S.fab, 0, 0.45, 0, 8); C.sph(0.05, S.acc, 0, H, 0); const sp = C.add(C.k.cyl(0.035, 0.06, 0.4, S.fab, 10), W * 0.28, 0.8, 0, 0, 0, -0.9); const h = C.add(C.k.torus(0.12, 0.03, S.fab), -W * 0.27, 0.62, 0, Math.PI / 2); C.cyl(0.02, 0.03, 0.35, C.k.mat(0xd8a060, { transparent: true, opacity: 0.7 }), W * 0.42, 0.42, 0, 8); },
  cakestand(C) { const { W, H, S } = C; C.cyl(W * 0.3, W * 0.4, 0.04, S.metal, 0, 0, 0, 16); C.cyl(0.02, 0.02, H * 0.5, S.metal, 0, 0.04, 0, 8); C.cyl(W / 2, W / 2, 0.03, 0xffffff, 0, H * 0.3, 0, 20); const cake = C.named('animCake'); C.cyl(W * 0.36, W * 0.36, H * 0.3, 0xf8d8e8, 0, H * 0.33, 0, 20, cake); C.cyl(W * 0.37, W * 0.37, 0.04, 0xff8ab0, 0, H * 0.6, 0, 20, cake); C.sph(0.04, 0xe83a3a, 0, H * 0.7, 0, cake); },
  hearth(C) { const { W, H, D, S } = C; C.box(W, H, D, 0xb8b0a8, 0, 0, 0); C.box(W + 0.1, 0.12, D + 0.1, S.wood2, 0, H * 0.6, 0); C.sharp(W * 0.6, H * 0.42, 0.05, 0x1a1a1a, 0, 0.05, D / 2 - 0.02); const gl = C.named('glowFire'); C.add(C.k.cone(0.16, 0.36, C.glow(0xff8a2a), 8), -0.1, 0.1, D / 2 - 0.05, 0, 0, 0, gl); C.add(C.k.cone(0.12, 0.28, C.glow(0xffd23f), 8), 0.12, 0.1, D / 2 - 0.05, 0, 0, 0, gl); C.rod(0.05, W * 0.4, S.wood2, W * 0.2, 0.08, D / 2 - 0.1, 'x', 8); for (let i = 0; i < 5; i++) C.sharp(W / 5 - 0.02, 0.08, 0.02, 0x9a9088, -W / 2 + (i + 0.5) * W / 5, 0.3 + (i % 2) * 0.4, D / 2 + 0.001); C.motif(0, H * 0.8, D / 2 + 0.02, 0.16); },
  snowglobe(C) { const { W, H, S } = C; C.cyl(W * 0.42, W * 0.48, H * 0.25, S.wood2, 0, 0, 0, 18); C.add(C.k.sphere(W * 0.4, C.k.mat(0xdff4ff, { transparent: true, opacity: 0.45 })), 0, H * 0.22, 0); C.add(C.k.cone(0.08, 0.18, 0x3a8a5a, 8), 0, H * 0.3, 0); C.blob(0.12, 0xffffff, 1, 0.3, 1, 0, H * 0.25, 0); },
  foldbed(C) { SLOT.bed(C); const { W, H, D, S } = C; for (let i = 0; i < 3; i++) C.box(W / 3 - 0.02, H + 0.5, 0.04, i % 2 ? S.fab : 0xf8f4ec, -W / 3 + i * W / 3, 0, -D / 2 - 0.02, (i - 1) * 0.12); },
  mobile(C) { const { W, H, S } = C; C.rod(0.008, H * 0.4, S.wood2, 0, H, 0, 'y', 6); const m = C.named('animMobile'); m.position.y = H * 0.6; const bar = C.k.cyl(0.006, 0.006, W, S.wood2, 6); bar.rotation.z = Math.PI / 2; bar.position.x = W / 2; m.add(bar); for (const [x, c] of [[-W * 0.4, S.acc], [W * 0.4, 0x7ab8d8], [0, 0xffd23f]]) { const s = C.k.cone(0.09, 0.16, c, 3); s.position.set(x, -0.35, 0); m.add(s); const str = C.k.cyl(0.003, 0.003, 0.2, 0xffffff, 4); str.position.set(x, -0.2, 0); m.add(str); } },
  sunmirror(C) { const { W, H, D, S } = C; C.cyl(W * 0.4, W * 0.45, 0.12, S.wood2, 0, 0, 0, 16); C.cyl(0.04, 0.04, H * 0.45, S.metal, 0, 0.12, 0, 8); const disc = C.add(C.k.cyl(W * 0.45, W * 0.45, 0.06, S.metal, 24), 0, H * 0.72, 0.03, 0, Math.PI / 2 - 0.3, 0); disc.geometry.translate(0, -0.03, 0); const gl = C.named('glowMirror'); const m2 = C.add(C.k.cyl(W * 0.38, W * 0.38, 0.065, C.glow(0xfff4c0), 24), 0, H * 0.72, 0.035, 0, Math.PI / 2 - 0.3, 0, gl); m2.geometry.translate(0, -0.0325, 0); C.motif(0, H * 0.3, W * 0.2, 0.12); },
  sarcophagus(C) { const { W, H, D, S } = C; C.box(W, H, D, S.metal, 0, 0, 0); C.box(W - 0.08, H - 0.1, 0.04, S.fab, 0, 0.05, D / 2); C.blob(W * 0.28, 0xe8c890, 1, 1.2, 0.3, 0, H * 0.72, D / 2 + 0.02); for (let i = 0; i < 4; i++) C.sharp(W - 0.12, 0.04, 0.05, S.metal, 0, H * 0.2 + i * 0.12, D / 2 + 0.01); C.motif(0, H * 0.55, D / 2 + 0.05, 0.14); },
  playmat(C) { const { W, D } = C; C.sharp(W, 0.02, D, 0x5a5a6a, 0, 0, 0).castShadow = false; C.sharp(W, 0.022, 0.3, 0x3a3a3a, 0, 0, 0).castShadow = false; for (let x = -W / 2 + 0.15; x < W / 2; x += 0.3) C.sharp(0.12, 0.024, 0.03, 0xffffff, x, 0, 0).castShadow = false; const cols = [0xe84a4a, 0x3a8ae8, 0xffd23f, 0x4ac86a]; for (let i = 0; i < 5; i++) { const h = 0.08 + (i % 3) * 0.06; C.box(0.18, h, 0.18, cols[i % 4], -W / 2 + 0.3 + i * (W - 0.6) / 4, 0.02, (i % 2 ? 1 : -1) * D * 0.3); } },
  robot(C) { const { W, H, S } = C; C.cyl(W * 0.3, W * 0.35, 0.15, 0x5a5a6a, 0, 0, 0, 16); C.box(W * 0.6, H * 0.45, W * 0.5, S.metal, 0, 0.15, 0); C.box(W * 0.5, H * 0.28, W * 0.45, S.metal, 0, H * 0.65, 0); C.sharp(W * 0.36, 0.06, 0.02, C.glow(0x5af0ff), 0, H * 0.78, W * 0.23); C.rod(0.01, 0.18, S.metal, 0, H * 0.93, 0, 'y', 6); C.sph(0.03, C.glow(0xff3a3a), 0, H + 0.03, 0); for (const sx of [-1, 1]) C.add(C.k.capsule(0.045, 0.3, S.metal), sx * W * 0.38, H * 0.25, 0); C.motif(0, H * 0.45, W * 0.26, 0.12); C.cyl(0.08, 0.06, 0.12, 0x5a8ac8, W * 0.38, H * 0.2, 0.08, 10); },
  carousel(C) { const { W, H, D, S } = C; C.cyl(0.5, 0.55, 0.12, S.metal, 0, 0, 0, 20); C.cyl(0.03, 0.03, H - 0.12, 0xe8c040, 0, 0.12, 0, 10); const hz = C.named('animRide'); hz.position.y = 0.7; const body = C.k.blob(0.22, 0xffffff, undefined, 0.8, 0.9, 1.6); body.position.y = -0.1; hz.add(body); const nk = C.k.blob(0.1, 0xffffff, undefined, 0.8, 1.6, 0.9); nk.position.set(0, 0.2, 0.3); hz.add(nk); const hd = C.k.blob(0.1, 0xffffff, undefined, 0.8, 0.9, 1.5); hd.position.set(0, 0.42, 0.4); hz.add(hd); const mane = C.k.blob(0.06, S.acc, undefined, 0.6, 2, 0.8); mane.position.set(0, 0.32, 0.22); hz.add(mane); const sad = C.k.roundedBox(0.3, 0.06, 0.3, 0.02, S.acc); sad.position.y = 0.26; hz.add(sad); C.add(C.k.cone(0.4, 0.3, S.fab, 12), 0, H - 0.3, 0); C.motif(0, 0.06, 0.52, 0.1); },
  fortune(C) { const { W, H, D, S } = C; C.box(W, H * 0.5, D, S.wood2, 0, 0, 0); C.box(W, 0.1, D, 0xe8c040, 0, H - 0.1, 0); for (const sx of [-1, 1]) C.cyl(0.04, 0.04, H * 0.5, 0xe8c040, sx * (W / 2 - 0.05), H * 0.5, D / 2 - 0.05, 8); C.sharp(W - 0.04, H * 0.5, 0.02, 0x3a1a3a, 0, H * 0.5, -D / 2 + 0.02); const gl = C.named('glowBall'); C.sph(0.15, C.k.mat(0xc8a0ff, { transparent: true, opacity: 0.75, emissive: 0x6a3aaa }), 0, H * 0.5 + 0.3, 0, gl); C.cyl(0.1, 0.12, 0.06, 0xe8c040, 0, H * 0.5, 0, 12); C.blob(0.16, S.fab, 1, 1.1, 0.8, 0, H * 0.62, -D * 0.25); C.motif(0, H * 0.3, D / 2 + 0.01, 0.16); },
  cloudbed(C) { const { W, H, D, S } = C; C.legs(W, D, 0.18, 0.12, S.metal); for (let i = 0; i < 5; i++) C.blob(W * 0.3, 0xffffff, 1.1, 0.55, 1, -W * 0.3 + (i % 3) * W * 0.3, 0.16 + (i > 2 ? 0.08 : 0), -D * 0.3 + Math.floor(i / 3) * D * 0.5 + (i % 2) * 0.1); C.cushion(W - 0.2, 0.12, D * 0.55, S.fab, 0, 0.42, D * 0.15); C.add(C.k.cloud(0.4, 0xffffff), 0, H - 0.45, -D / 2 + 0.1); C.motif(0, H * 0.6, -D / 2 + 0.3, 0.14); },
  telescope(C) { const { W, H, S } = C; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const l = C.add(C.k.cyl(0.02, 0.025, H * 0.6, S.wood2, 8), Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2); l.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); } const t = C.named('animScope'); t.position.y = H * 0.6; const tube = C.k.cyl(0.07, 0.09, 0.8, S.metal, 14); tube.rotation.x = -1.0; tube.position.z = -0.1; t.add(tube); const ey = C.k.cyl(0.03, 0.03, 0.1, 0x3a3a3a, 8); ey.rotation.x = -1.0; ey.position.set(0, -0.05, 0.12); t.add(ey); },
};

// ------------------------------------------------------------------ base builders (80 base pieces; slot builders cover some)
const BASE = {
  bunk(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) for (const sz of [-1, 1]) C.box(0.07, H, 0.07, S.wood2, sx * (W / 2 - 0.035), 0, sz * (D / 2 - 0.035)); for (const y of [0.25, H * 0.55]) { C.box(W, 0.1, D, S.wood, 0, y, 0); C.cushion(W - 0.1, 0.14, D - 0.1, 0xf8f6f0, 0, y + 0.1, 0); C.cushion(W - 0.08, 0.08, D * 0.6, y < 0.5 ? S.fab : S.acc, 0, y + 0.22, D * 0.18); C.cushion(W * 0.6, 0.1, 0.28, 0xffffff, 0, y + 0.22, -D / 2 + 0.25); } for (let i = 0; i < 4; i++) C.sharp(0.36, 0.04, 0.04, S.wood2, W / 2 - 0.25, 0.4 + i * (H * 0.55 - 0.3) / 3, D / 2 + 0.02); C.box(W, 0.18, 0.05, S.wood, 0, H - 0.18, D / 2 - 0.03); },
  cot(C) { const { W, H, D, S } = C; for (const sz of [-1, 0, 1]) { const x1 = C.add(C.k.cyl(0.015, 0.015, H * 1.3, S.metal, 6), 0, 0, sz * (D / 2 - 0.1)); x1.rotation.z = 1.0; const x2 = C.add(C.k.cyl(0.015, 0.015, H * 1.3, S.metal, 6), 0, 0, sz * (D / 2 - 0.1)); x2.rotation.z = -1.0; } C.box(W, 0.06, D, 0x6a8a4a, 0, H - 0.06, 0); C.cushion(W * 0.6, 0.1, 0.3, 0xf2ead8, 0, H, -D / 2 + 0.25); C.cushion(W - 0.06, 0.06, D * 0.5, 0x8aa86a, 0, H, D * 0.15); },
  sofa: SLOT.sofa, bed: SLOT.bed, table: SLOT.table, desk: SLOT.desk, shelf: SLOT.shelf, wardrobe: SLOT.wardrobe, chest: SLOT.chest, stove: SLOT.stove, lamp: SLOT.lamp, clock: SLOT.clock,
  armchair(C) { const { W, H, D, S } = C; C.box(W, 0.3, D, S.fab, 0, 0.1, 0); C.legs(W, D, 0.12, 0.08); for (const sx of [-1, 1]) C.cushion(0.18, 0.62, D, S.fab, sx * (W / 2 - 0.09), 0.1, 0); C.cushion(W - 0.36, H - 0.12, 0.2, S.fab, 0, 0.1, -D / 2 + 0.1); C.cushion(W - 0.4, 0.14, D - 0.3, S.fab2, 0, 0.4, 0.06); C.cushion(0.3, 0.26, 0.1, S.acc, 0, 0.5, -D / 2 + 0.26); },
  beanbag(C) { const { W, H, S } = C; C.blob(W / 2, S.fab, 1, (H / W) * 1.1, 1, 0, 0, 0); C.blob(W * 0.3, S.fab, 1, 0.7, 0.8, 0, H * 0.55, -W * 0.18); C.sharp(0.02, 0.02, 0.02, S.acc, 0, H * 0.9, 0); },
  stool(C) { const { W, H, S } = C; C.cyl(W / 2, W / 2, 0.06, S.wood, 0, H - 0.06, 0, 18); C.cyl(W / 2 - 0.04, W / 2 - 0.04, 0.04, S.fab, 0, H, 0, 18); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const l = C.add(C.k.cyl(0.02, 0.028, H - 0.04, S.wood2, 8), Math.cos(a) * W * 0.3, 0, Math.sin(a) * W * 0.3); l.rotation.set(-Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1); } const r = C.add(C.k.torus(W * 0.28, 0.012, S.wood2), 0, H * 0.35, 0, 0, Math.PI / 2, 0); r.geometry.translate(0, -(W * 0.28 + 0.012), 0); },
  bench(C) { const { W, H, D, S } = C; C.box(W, 0.06, D, S.wood, 0, H - 0.06, 0); for (const sx of [-1, 1]) C.box(0.06, H - 0.06, D - 0.06, S.wood2, sx * (W / 2 - 0.12), 0, 0); C.sharp(W - 0.3, 0.05, 0.04, S.wood2, 0, H * 0.3, 0); },
  roundtable(C) { const { W, H, S } = C; C.cyl(W / 2, W / 2, 0.05, S.wood, 0, H - 0.05, 0, 28); C.cyl(W / 2 - 0.05, W / 2 - 0.05, 0.05, S.wood2, 0, H - 0.1, 0, 28); C.cyl(0.05, 0.06, H - 0.1, S.wood2, 0, 0.05, 0, 12); C.cyl(W * 0.25, W * 0.3, 0.05, S.wood2, 0, 0, 0, 18); C.cyl(0.06, 0.05, 0.12, 0xf2f2f2, 0, H, 0, 12); C.blob(0.06, 0xff6a8a, 1, 1, 1, 0, H + 0.12, 0); },
  dresser(C) { const { W, H, D, S } = C; C.box(W, H - 0.06, D, S.wood, 0, 0.06, 0); C.legs(W, D, 0.08, 0.05); C.box(W + 0.04, 0.04, D + 0.03, S.wood2, 0, H - 0.04, 0); for (let r = 0; r < 3; r++) for (const sx of [-1, 1]) { const y = 0.12 + r * (H - 0.2) / 3; C.sharp(W / 2 - 0.06, (H - 0.2) / 3 - 0.04, 0.02, S.wood2, sx * W / 4, y, D / 2); C.sph(0.02, S.metal, sx * W / 4, y + (H - 0.2) / 6 - 0.04, D / 2 + 0.02); } C.add(C.k.roundedBox(0.3, 0.4, 0.03, 0.02, C.k.mat(0xcfeaff, { emissive: 0x2a3a4a })), -W * 0.2, H, -D / 2 + 0.06); },
  coatstand(C) { const { H, S } = C; C.cyl(0.2, 0.22, 0.04, S.wood2, 0, 0, 0, 16); C.cyl(0.025, 0.03, H - 0.06, S.wood, 0, 0.04, 0, 10); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const p = C.add(C.k.cyl(0.012, 0.012, 0.2, S.wood2, 6), Math.cos(a) * 0.06, H - 0.3, Math.sin(a) * 0.06); p.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); } C.blob(0.14, S.fab, 0.8, 1.6, 0.5, 0.1, H - 0.75, 0); C.sph(0.05, S.wood2, 0, H + 0.02, 0); C.add(C.k.cyl(0.13, 0.09, 0.08, S.acc, 14), -0.08, H - 0.2, 0.04); },
  fridge(C) { const { W, H, D, S } = C; C.box(W, H, D, 0xf2f2f2, 0, 0, 0); C.sharp(W - 0.04, 0.02, 0.02, 0xc8c8c8, 0, H * 0.62, D / 2); for (const y of [H * 0.4, H * 0.78]) C.rod(0.014, 0.25, S.metal, W / 2 - 0.08, y + 0.12, D / 2 + 0.03, 'y', 8); C.sharp(0.1, 0.1, 0.01, S.acc, -W * 0.2, H * 0.75, D / 2 + 0.01); C.sharp(0.08, 0.12, 0.01, 0xffd23f, -W * 0.05, H * 0.8, D / 2 + 0.01); },
  sink(C) { const { W, H, D, S } = C; BASE.counter(C); C.sharp(W * 0.5, 0.02, D * 0.6, 0x9aa8b8, 0, H, 0); const t = C.add(C.k.cyl(0.015, 0.015, 0.22, S.metal, 8), 0, H, -D / 2 + 0.08); const sp = C.rod(0.012, 0.14, S.metal, 0, H + 0.22, -D / 2 + 0.08, 'z', 8); },
  counter(C) { const { W, H, D, S } = C; C.box(W, H - 0.05, D - 0.02, S.wood, 0, 0, -0.01); C.sharp(W + 0.02, 0.05, D + 0.02, 0xe8e4dc, 0, H - 0.05, 0); C.sharp(W - 0.06, 0.06, 0.02, 0x3a3a3a, 0, 0, D / 2 - 0.03); for (const sx of [-1, 1]) { C.sharp(W / 2 - 0.05, H - 0.2, 0.02, S.wood2, sx * W / 4, 0.08, D / 2 - 0.01); C.sph(0.018, S.metal, sx * 0.06, H * 0.7, D / 2 + 0.01); } },
  island(C) { BASE.counter(C); const { W, H, D, S } = C; for (const sx of [-1, 1]) { C.cyl(0.15, 0.15, 0.05, S.fab, sx * W * 0.3, 0.66, D / 2 + 0.3, 14); C.cyl(0.02, 0.02, 0.66, S.metal, sx * W * 0.3, 0, D / 2 + 0.3, 8); } C.blob(0.12, 0xffa03a, 1, 0.8, 1, -W * 0.2, H, 0); C.blob(0.06, 0xe83a3a, 1, 1, 1, W * 0.1, H, 0.05); },
  kettle(C) { const { W, H, S } = C; C.blob(W * 0.4, S.acc, 1, (H / W) * 0.9, 1, 0, 0, 0); C.cyl(0.03, 0.03, 0.03, 0x2a2a2a, 0, H * 0.82, 0, 8); const sp = C.add(C.k.cyl(0.015, 0.03, 0.14, S.acc, 8), W * 0.32, H * 0.3, 0, 0, 0, -0.8); const h = C.add(C.k.torus(0.07, 0.012, 0x2a2a2a), 0, H * 0.72, 0, 0, 0, 0); },
  toaster(C) { const { W, H, D, S } = C; C.box(W, H, D, S.metal, 0, 0, 0); for (const sx of [-1, 1]) C.sharp(W * 0.32, 0.01, D * 0.25, 0x2a2a2a, sx * W * 0.2, H, 0); const t = C.named('animToast'); C.box(W * 0.28, 0.12, D * 0.2, 0xe8b070, -W * 0.2, H - 0.06, 0, 0, t); C.sharp(0.03, 0.06, 0.02, 0x2a2a2a, W / 2 - 0.03, H * 0.6, 0); },
  bathtub(C) { const { W, H, D, S } = C; C.box(W, H, D, 0xffffff, 0, 0.08, 0); C.sharp(W - 0.14, 0.02, D - 0.14, C.k.mat(0x9ad8f0, { emissive: 0x1a4a5a }), 0, H + 0.065, 0); C.legs(W, D, 0.1, 0.12, S.metal); C.rod(0.015, 0.18, S.metal, -W / 2 + 0.1, H + 0.08, 0, 'y', 8); for (let i = 0; i < 5; i++) C.sph(0.04 + (i % 2) * 0.02, 0xffffff, -W * 0.2 + i * 0.12, H + 0.14, (i % 2) * 0.1 - 0.05); C.blob(0.06, 0xffd23f, 1, 0.8, 1.3, W * 0.25, H + 0.08, 0.05); },
  shower(C) { const { W, H, D, S } = C; C.box(W, 0.1, D, 0xe8eef2, 0, 0, 0); for (const sx of [-1, 1]) C.cyl(0.02, 0.02, H - 0.1, S.metal, sx * (W / 2 - 0.03), 0.1, D / 2 - 0.03, 8); C.sharp(W, 0.04, 0.04, S.metal, 0, H - 0.04, D / 2 - 0.03); C.sharp(W - 0.06, H - 0.12, 0.02, C.k.mat(0xbfe6ff, { transparent: true, opacity: 0.4 }), 0, 0.1, -D / 2 + 0.02); C.cyl(0.02, 0.02, H - 0.2, S.metal, 0, 0.1, -D / 2 + 0.06, 8); const hd = C.add(C.k.cyl(0.1, 0.06, 0.05, S.metal, 14), 0, H - 0.15, -D / 2 + 0.2); C.add(C.k.cyl(0.015, 0.015, 0.18, S.metal, 8), 0, H - 0.12, -D / 2 + 0.12).rotation.x = Math.PI / 2; C.cushion(W * 0.45, H * 0.8, 0.03, S.fab, -W * 0.25, 0.15, D / 2 - 0.05); },
  basin(C) { const { W, H, D, S } = C; C.cyl(0.08, 0.12, H - 0.15, 0xf2f2f2, 0, 0, -0.05, 14); const b = C.add(C.k.blob(W / 2, 0xffffff, undefined, 1, 0.35, D / W), 0, H - 0.2, 0); C.sharp(W * 0.6, 0.01, D * 0.5, C.k.mat(0x9ad8f0, { emissive: 0x1a4a5a }), 0, H - 0.02, 0.02); C.rod(0.012, 0.12, S.metal, 0, H + 0.08, -D / 2 + 0.06, 'y', 8); C.add(C.k.roundedBox(W * 0.7, W * 0.8, 0.03, 0.02, C.k.mat(0xcfeaff, { emissive: 0x2a3a4a })), 0, H + 0.25, -D / 2); },
  laundry(C) { const { W, H, S } = C; C.cyl(W / 2, W / 2 - 0.05, H, 0xd8c08a, 0, 0, 0, 16); for (let i = 1; i < 5; i++) { const r = C.add(C.k.torus(W / 2 - 0.05 + i * 0.012, 0.01, 0xb89a68), 0, (i * H) / 5, 0, 0, Math.PI / 2, 0); r.geometry.translate(0, -(W / 2 - 0.05 + i * 0.012 + 0.01), 0); } C.blob(0.15, S.fab, 1.2, 0.6, 1, 0, H - 0.05, 0); C.blob(0.1, S.acc, 1, 0.8, 1, 0.08, H, 0.06); },
  towelrail(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) { C.cyl(0.02, 0.02, H, S.metal, sx * (W / 2 - 0.03), 0, 0, 8); C.cyl(0.08, 0.08, 0.02, S.metal, sx * (W / 2 - 0.03), 0, 0, 12); } for (const y of [H * 0.55, H - 0.04]) C.rod(0.015, W - 0.06, S.metal, W / 2 - 0.03, y, 0, 'x', 8); C.box(W * 0.55, H * 0.45, 0.05, S.fab, 0, H * 0.5, 0.02); C.sharp(W * 0.55, 0.03, 0.06, S.fab2, 0, H * 0.58, 0.02); },
  ceilinglamp(C) { const { H, S } = C; C.cyl(0.08, 0.08, 0.04, S.metal, 0, H - 0.04, 0, 12); C.rod(0.006, H * 0.6, 0x2a2a2a, 0, H - 0.04, 0, 'y', 6); const sh = C.add(C.k.cone(0.28, 0.24, S.fab2, 20, { side: THREE.DoubleSide }), 0, H * 0.28, 0); const gl = C.named('glowLamp'); C.sph(0.08, C.glow(), 0, H * 0.32, 0, gl); },
  fairylights(C) { const { W, H, D } = C; const z = -D / 2 + 0.03; const n = Math.max(6, Math.round(W / 0.16)); const gl = C.named('glowLamp'); const cols = [0xffd23f, 0xff6a8a, 0x5af0ff, 0x7aff5a]; for (let i = 0; i < n; i++) { const t = i / (n - 1); const x = -W / 2 + t * W; const y = H - 0.05 - Math.sin(t * Math.PI) * H * 0.6; C.sph(0.025, C.glow(cols[i % 4]), x, y, z, gl); if (i < n - 1) { const x2 = -W / 2 + ((i + 1) / (n - 1)) * W; const y2 = H - 0.05 - Math.sin(((i + 1) / (n - 1)) * Math.PI) * H * 0.6; const l = Math.hypot(x2 - x, y2 - y); const w = C.add(C.k.cyl(0.004, 0.004, l, 0x2a3a2a, 4), x, y, z); w.rotation.z = -Math.atan2(x2 - x, y2 - y); } } },
  candle(C) { const { W, S } = C; C.cyl(W * 0.45, W * 0.5, 0.03, S.metal, 0, 0, 0, 14); const gl = C.named('glowLamp'); [[0, 0.2], [-0.07, 0.14], [0.07, 0.11]].forEach(([x, h], i) => { C.cyl(0.025, 0.025, h, 0xf8f0e0, x, 0.03, (i % 2) * 0.03, 10); C.add(C.k.cone(0.015, 0.05, C.glow(0xffb040), 6), x, 0.03 + h + 0.01, (i % 2) * 0.03, 0, 0, 0, gl); }); },
  lantern(C) { const { W, H, S } = C; C.cyl(W * 0.4, W * 0.45, 0.04, S.metal, 0, 0, 0, 8); C.add(C.k.cyl(W * 0.3, W * 0.3, H * 0.55, C.k.mat(0xffe6a0, { transparent: true, opacity: 0.55, emissive: 0x6a4a10 }), 8), 0, 0.04, 0); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; C.cyl(0.008, 0.008, H * 0.55, S.metal, Math.cos(a) * W * 0.3, 0.04, Math.sin(a) * W * 0.3, 6); } C.add(C.k.cone(W * 0.42, H * 0.2, S.metal, 8), 0, H * 0.59, 0); const h = C.add(C.k.torus(0.04, 0.008, S.metal), 0, H * 0.78, 0); const gl = C.named('glowLamp'); C.sph(0.04, C.glow(0xffb040), 0, H * 0.32, 0, gl); },
  desklamp(C) { const { H, S } = C; C.cyl(0.1, 0.12, 0.03, S.acc, 0, 0, 0, 14); const a1 = C.add(C.k.cyl(0.012, 0.012, H * 0.55, S.metal, 6), 0, 0.03, 0); a1.rotation.z = 0.3; const a2 = C.add(C.k.cyl(0.012, 0.012, H * 0.45, S.metal, 6), -H * 0.16, H * 0.55, 0); a2.rotation.z = -1.1; const sh = C.add(C.k.cone(0.09, 0.12, S.acc, 14, { side: THREE.DoubleSide }), 0.06, H * 0.62, 0, 0, 0, 2.4); const gl = C.named('glowLamp'); C.sph(0.035, C.glow(), 0.08, H * 0.6, 0, gl); },
  nightlight(C) { const { W, H, S } = C; C.cyl(W * 0.4, W * 0.45, 0.04, S.wood2, 0, 0, 0, 14); const gl = C.named('glowLamp'); C.add(C.k.blob(W * 0.35, C.k.mat(0xfff4c8, { emissive: 0xffd880, emissiveIntensity: 0.8 }), undefined, 1, 1.1, 1), 0, 0.04, 0, 0, 0, 0, gl); C.add(C.k.cone(0.03, 0.06, 0xffd23f, 5), 0.06, H * 0.8, 0.03); },
  discoball(C) { const { W, H, S } = C; C.rod(0.006, H * 0.4, 0x2a2a2a, 0, H, 0, 'y', 6); const b = C.named('animDisco'); b.position.y = H * 0.32; const ball = C.k.mesh(new THREE.IcosahedronGeometry(W * 0.4, 1), C.k.mat(0xd8dce8, { emissive: 0x3a3a4a })); ball.material.flatShading = true; b.add(ball); },
  fishtank(C) { const { W, H, D, S } = C; C.box(W, 0.06, D, S.wood2, 0, 0, 0); C.add(C.k.roundedBox(W - 0.03, H - 0.1, D - 0.03, 0.01, C.k.mat(0x6ac8e8, { transparent: true, opacity: 0.4, emissive: 0x1a4a6a })), 0, 0.06, 0); C.sharp(W - 0.05, 0.04, D - 0.05, 0xe8d8a8, 0, 0.06, 0); C.box(W, 0.04, D, S.wood2, 0, H - 0.04, 0); C.blob(0.05, 0x3aa85a, 0.4, 3 * (H / 1), 0.4, -W * 0.3, 0.1, -D * 0.15); C.blob(0.04, 0x8a9aa8, 1.3, 0.6, 1, W * 0.25, 0.1, 0); C.named('animTank').position.set(0, H * 0.5, 0); },
  fishbowl(C) { const { W, H, S } = C; const r = Math.min(W, H) * 0.5; // a round goldfish bowl with a flared rim, gravel and a weed
    C.cyl(r * 0.45, r * 0.5, 0.03, S.wood2, 0, 0, 0, 16); C.add(C.k.mesh(new C.k.THREE.SphereGeometry(r, 20, 14, 0, Math.PI * 2, 0.55, Math.PI - 0.95).translate(0, r * 0.84, 0), C.k.mat(0x6ac8e8, { transparent: true, opacity: 0.4, emissive: 0x1a4a6a })), 0, 0.02, 0);
    C.cyl(r * 0.55, r * 0.55, r * 0.35, C.k.mat(0x7ac8f0, { transparent: true, opacity: 0.35 }), 0, 0.03 + r * 0.25, 0, 16); C.cyl(r * 0.5, r * 0.5, 0.03, 0xe8d8a8, 0, 0.035, 0, 14); C.add(C.k.mesh(new C.k.THREE.TorusGeometry(r * 0.53, 0.014, 6, 24).rotateX(Math.PI / 2), C.k.mat(0x9adcf0, { transparent: true, opacity: 0.6 })), 0, 0.02 + r * 1.69, 0);
    C.blob(0.03, 0x3aa85a, 0.5, 3, 0.5, -r * 0.3, 0.05, -r * 0.15); C.named('animTank').position.set(0, r * 0.8, 0); },
  terrarium(C) { BASE.fishtank(C); const { W, D } = C; C.blob(W * 0.25, 0x7a5a3a, 1.4, 0.35, 1, 0, 0.1, 0); C.blob(0.05, 0x4aa84a, 0.6, 2.5, 0.6, -W * 0.25, 0.1, D * 0.1); },
  plinth(C) { const { W, H, S } = C; C.box(W, 0.1, W, 0xd8d0c0, 0, 0, 0); C.box(W * 0.75, H - 0.2, W * 0.75, 0xe8e0d0, 0, 0.1, 0); C.box(W, 0.1, W, 0xd8d0c0, 0, H - 0.1, 0); C.sharp(W * 0.4, 0.06, 0.01, 0xc8a040, 0, H * 0.5, W * 0.375 + 0.002); },
  glasscase(C) { const { W, H, D, S } = C; C.box(W, H * 0.5, D, S.wood, 0, 0, 0); C.add(C.k.roundedBox(W - 0.04, H * 0.45, D - 0.04, 0.01, C.k.mat(0xdff4ff, { transparent: true, opacity: 0.3 })), 0, H * 0.5, 0); C.box(W, 0.05, D, S.wood2, 0, H - 0.05, 0); C.sharp(W * 0.6, 0.05, 0.01, 0xc8a040, 0, H * 0.3, D / 2 + 0.002); C.sph(0.08, 0xc8a0ff, 0, H * 0.5 + 0.18, 0); },
  cardframe(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.025; C.box(W, H, 0.04, 0xc8a040, 0, 0, z); C.sharp(W * 0.75, H * 0.78, 0.02, 0xffffff, 0, H * 0.11, z + 0.02); C.sharp(W * 0.6, H * 0.4, 0.022, S.acc, 0, H * 0.4, z + 0.021); C.add(C.k.star(W * 0.12, 0.01, 0xffd23f), 0, H * 0.2, z + 0.03); },
  cardwall(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.025; C.box(W, H, 0.04, S.wood2, 0, 0, z); const cols = [0xe84a4a, 0x3a8ae8, 0xffd23f, 0x4ac86a, 0x8a4fc8, 0xff8a3a, 0x5af0ff, 0xff4fa0, 0xc8a040]; for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * W * 0.3, y = H * 0.18 + Math.floor(i / 3) * H * 0.3; C.sharp(W * 0.22, H * 0.25, 0.02, 0xffffff, x, y, z + 0.02); C.sharp(W * 0.17, H * 0.12, 0.022, cols[i], x, y + H * 0.1, z + 0.021); } },
  trophyshelf(C) { const { W, H, D, S } = C; const z = -D / 2; C.box(W, 0.05, D, S.wood, 0, 0.05, z + D / 2); for (const sx of [-1, 1]) C.sharp(0.04, 0.12, D * 0.8, S.wood2, sx * (W / 2 - 0.1), -0.02, z + D * 0.4); for (let i = 0; i < 3; i++) { const x = -W / 3 + i * W / 3; const c = [0xffd23f, 0xd8dce8, 0xc87a3a][i]; C.cyl(0.04, 0.05, 0.04, 0x3a3a3a, x, 0.1, z + D / 2, 10); C.cyl(0.015, 0.015, 0.08, c, x, 0.14, z + D / 2, 8); C.cyl(0.07, 0.03, 0.1, c, x, 0.22, z + D / 2, 12); } },
  stickerboard(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.02; C.box(W, H, 0.04, 0xc8a070, 0, 0, z); C.sharp(W - 0.08, H - 0.08, 0.02, 0xe8d0a0, 0, 0.04, z + 0.02); const cols = [0xff4fa0, 0x5af0ff, 0xffd23f, 0x7aff5a, 0xff8a3a]; for (let i = 0; i < 8; i++) { const x = -W / 2 + 0.16 + (i % 4) * (W - 0.3) / 3, y = 0.16 + Math.floor(i / 4) * (H - 0.3); const s = C.add(C.k.cyl(0.06, 0.06, 0.01, cols[i % 5], i % 2 ? 5 : 12), x, y + 0.06, z + 0.035); s.rotation.x = Math.PI / 2; } },
  photoframe(C) { const { W, H, D, S } = C; const f = C.add(C.k.roundedBox(W, H, 0.03, 0.01, S.wood2), 0, 0, 0); f.rotation.x = -0.2; const p = C.add(C.k.box(W * 0.75, H * 0.7, 0.01, 0x8ac8e8), 0, H * 0.13, 0.02); p.rotation.x = -0.2; const p2 = C.add(C.k.blob(W * 0.15, 0xffd9b3, undefined, 1, 1.2, 0.3), 0, H * 0.3, 0.035); C.sharp(0.02, H * 0.6, 0.15, S.wood2, 0, 0, -0.08); },
  easel(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) { const l = C.add(C.k.cyl(0.02, 0.025, H, S.wood, 6), sx * W * 0.3, 0, D * 0.15); l.rotation.z = sx * 0.15; l.rotation.x = -0.1; } const b = C.add(C.k.cyl(0.02, 0.025, H, S.wood, 6), 0, 0, -D * 0.3); b.rotation.x = 0.3; C.sharp(W * 0.8, 0.04, 0.1, S.wood, 0, H * 0.4, D * 0.18); const cv = C.add(C.k.roundedBox(W * 0.75, H * 0.45, 0.03, 0.01, 0xf8f6f0), 0, H * 0.43, D * 0.15); cv.rotation.x = -0.12; C.add(C.k.blob(W * 0.15, S.acc, undefined, 1.4, 1, 0.2), -W * 0.1, H * 0.6, D * 0.17).rotation.x = -0.12; C.add(C.k.blob(W * 0.1, 0x3aa85a, undefined, 1.6, 0.8, 0.2), W * 0.12, H * 0.5, D * 0.17).rotation.x = -0.12; },
  mannequin(C) { const { W, H, S } = C; C.cyl(W * 0.35, W * 0.4, 0.05, S.wood2, 0, 0, 0, 16); C.cyl(0.02, 0.02, H * 0.45, S.wood2, 0, 0.05, 0, 8); C.blob(0.2, S.fab, 1, 1.4, 0.75, 0, H * 0.45, 0); C.blob(0.14, S.fab, 1.3, 0.9, 0.9, 0, H * 0.4, 0); C.cyl(0.04, 0.05, 0.12, 0xe8d8c0, 0, H * 0.82, 0, 10); C.sph(0.1, 0xe8d8c0, 0, H, 0); C.sharp(0.36, 0.06, 0.02, S.acc, 0, H * 0.75, 0.12); },
  globe(C) { const { W, H, S } = C; C.cyl(W * 0.35, W * 0.4, 0.05, S.wood2, 0, 0, 0, 16); C.cyl(0.025, 0.03, H * 0.4, S.wood2, 0, 0.05, 0, 8); const ring = C.add(C.k.torus(W * 0.42, 0.015, S.metal), 0, H * 0.45, 0, Math.PI / 2, 0.4); const gb = C.named('animGlobe'); gb.position.y = H * 0.45 + W * 0.42; const s = C.k.sphere(W * 0.38, 0x3a8ae8); s.position.y = -W * 0.38; gb.add(s); for (let i = 0; i < 4; i++) { const l = C.k.blob(W * 0.12, 0x5ac85a, undefined, 1.2, 0.9, 0.5); const a = i * 1.6; l.position.set(Math.cos(a) * W * 0.33, -W * 0.38 + Math.sin(i) * W * 0.15, Math.sin(a) * W * 0.33); l.lookAt(0, l.position.y, 0); gb.add(l); } },
  toychest(C) { SLOT.chest(C); const { W, H, D } = C; C.sph(0.08, 0xe84a4a, -W * 0.25, H + 0.08, 0); C.box(0.12, 0.12, 0.12, 0x3a8ae8, W * 0.2, H, 0); },
  gametable(C) { const { W, H, D, S } = C; C.box(W, 0.06, D, S.wood, 0, H - 0.06, 0); C.sharp(W - 0.1, 0.01, D - 0.1, 0x2a8a4a, 0, H, 0); C.cyl(0.08, 0.1, H - 0.06, S.wood2, 0, 0, 0, 12); C.cyl(W * 0.3, W * 0.35, 0.05, S.wood2, 0, 0, 0, 16); for (let i = 0; i < 4; i++) C.sharp(0.12, 0.012, 0.17, i % 2 ? 0xffffff : 0xe84a4a, -0.3 + i * 0.2, H + 0.01, (i % 2) * 0.2 - 0.1, i * 0.3); },
  rockinghorse(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) { const r = C.add(C.k.torus(D * 0.6, 0.025, S.wood2), sx * W * 0.35, -D * 0.6 * 0.55, 0, Math.PI / 2); r.scale.y = 0.6; } const hz = C.named('animRide'); hz.position.y = 0.3; const body = C.k.blob(0.2, S.wood, undefined, 0.8, 0.85, 1.7); hz.add(body); const nk = C.k.blob(0.09, S.wood, undefined, 0.8, 1.6, 0.9); nk.position.set(0, 0.25, 0.3); hz.add(nk); const hd = C.k.blob(0.09, S.wood, undefined, 0.8, 0.9, 1.5); hd.position.set(0, 0.48, 0.38); hz.add(hd); const mn = C.k.blob(0.05, S.fab, undefined, 0.6, 2, 0.8); mn.position.set(0, 0.36, 0.2); hz.add(mn); const sd = C.k.roundedBox(0.28, 0.05, 0.3, 0.02, S.acc); sd.position.y = 0.32; hz.add(sd); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = C.k.cyl(0.025, 0.025, 0.25, S.wood2, 6); l.position.set(sx * 0.1, -0.2, sz * 0.25); hz.add(l); } },
  trampoline(C) { const { W, H, S } = C; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; C.cyl(0.025, 0.025, H - 0.05, S.metal, Math.cos(a) * W * 0.44, 0, Math.sin(a) * W * 0.44, 8); } const r = C.add(C.k.torus(W * 0.46, 0.06, 0x3a8ae8), 0, H - 0.06, 0, 0, Math.PI / 2, 0); r.geometry.translate(0, -(W * 0.46 + 0.06), 0); r.position.y = H - 0.03; const m = C.named('animPad'); m.position.y = H - 0.05; const mat = C.k.cyl(W * 0.4, W * 0.4, 0.02, 0x2a2a2a, 24); m.add(mat); C.cyl(W * 0.1, W * 0.1, 0.025, 0xffd23f, 0, H - 0.05, 0, 16); },
  slide(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) { C.cyl(0.025, 0.025, H, S.metal, sx * (W / 2 - 0.04), 0, -D / 2 + 0.1, 8); C.cyl(0.025, 0.025, H + 0.3, S.metal, sx * (W / 2 - 0.04), 0, -D / 2 + 0.5, 8); } C.box(W, 0.06, 0.5, S.acc, 0, H, -D / 2 + 0.3); for (let i = 0; i < 4; i++) C.sharp(W - 0.1, 0.03, 0.05, S.metal, 0, 0.25 + i * (H - 0.3) / 3, -D / 2 + 0.1); const sl = C.add(C.k.roundedBox(W - 0.08, 0.05, Math.hypot(H, D - 0.5), 0.02, 0xffd23f), 0, H * 0.5, 0.25, 0, Math.atan2(H, D - 0.5), 0); sl.geometry.translate(0, -0.025, 0); for (const sx of [-1, 1]) { const rl = C.add(C.k.roundedBox(0.04, 0.12, Math.hypot(H, D - 0.5), 0.015, 0xffd23f), sx * (W / 2 - 0.06), H * 0.5, 0.25, 0, Math.atan2(H, D - 0.5), 0); rl.geometry.translate(0, -0.03, 0); } },
  swingset(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = C.add(C.k.cyl(0.035, 0.04, H * 1.04, S.acc, 8), sx * (W / 2 - 0.1), 0, sz * D * 0.35); l.rotation.x = -sz * 0.32; } C.rod(0.045, W, S.metal, W / 2, H - 0.05, 0, 'x', 10); for (const sx of [-0.25, 0.25]) { for (const o of [-0.16, 0.16]) C.rod(0.008, H - 0.55, 0x5a5a5a, sx * W + o, H - 0.05, 0, 'y', 4); C.box(0.42, 0.05, 0.2, S.fab, sx * W, 0.5, 0); } },
  ballpit(C) { const { W, H, S } = C; C.box(W, H * 0.7, W, S.acc, 0, 0, 0); C.box(W - 0.12, H * 0.72, W - 0.12, 0x3a8ae8, 0, 0, 0); const cols = [0xe84a4a, 0xffd23f, 0x4ac86a, 0xff4fa0, 0xffffff, 0xff8a3a]; for (let i = 0; i < 22; i++) { const a = i * 2.39, r = Math.sqrt(i / 22) * (W / 2 - 0.15); C.sph(0.07, cols[i % 6], Math.cos(a) * r, H * 0.7 + 0.07 + (i % 3) * 0.04, Math.sin(a) * r); } },
  sandbox(C) { const { W, H, S } = C; for (const r of [0, 1, 2, 3]) C.box(r % 2 ? 0.12 : W, H, r % 2 ? W : 0.12, S.wood, r === 1 ? -W / 2 + 0.06 : r === 3 ? W / 2 - 0.06 : 0, 0, r === 0 ? -W / 2 + 0.06 : r === 2 ? W / 2 - 0.06 : 0); C.sharp(W - 0.2, H * 0.7, W - 0.2, 0xf2d898, 0, 0, 0); C.add(C.k.cone(0.15, 0.18, 0xe8c878, 10), -W * 0.2, H * 0.7, 0.1); C.cyl(0.08, 0.1, 0.12, 0xe84a4a, W * 0.2, H * 0.7, -0.1, 12); C.rod(0.01, 0.25, 0x3a8ae8, W * 0.25, H * 0.9, 0.2, 'x', 6); },
  dartboard(C) { const { W, H, D, S } = C; const z = -D / 2; const r = Math.min(W, H) / 2; const cols = [0x2a2a2a, 0xf2e8c8, 0xc83a3a, 0x2a8a4a]; for (let i = 0; i < 4; i++) { const d = C.add(C.k.cyl(r * (1 - i * 0.22), r * (1 - i * 0.22), 0.04 + i * 0.004, cols[i], 24), 0, r, z + 0.02, 0, Math.PI / 2, 0); d.geometry.translate(0, -0.02 - i * 0.003, 0); } C.sph(0.025, 0xc83a3a, 0, r + 0.02, z + 0.06); C.add(C.k.cyl(0.006, 0.006, 0.12, 0x3a8ae8, 6), r * 0.3, r * 1.2, z + 0.08).rotation.x = Math.PI / 2; },
  blocks(C) { const { W, H, S } = C; const cols = [0xe84a4a, 0x3a8ae8, 0xffd23f, 0x4ac86a, 0xff8a3a]; const B = [[-0.2, 0, -0.15], [0.12, 0, -0.1], [-0.05, 0, 0.18], [-0.1, 0.2, -0.05], [0.05, 0.4, -0.05]]; B.forEach(([x, y, z], i) => C.box(0.2, 0.2, 0.2, cols[i % 5], x * (W / 0.8), y, z * (W / 0.8), i * 0.3)); C.add(C.k.cone(0.12, 0.18, 0x8a4fc8, 4), 0.05, 0.6, -0.05, Math.PI / 4); },
  workbench(C) { const { W, H, D, S } = C; C.box(W, 0.08, D, S.wood, 0, H - 0.08, 0); C.legs(W, D, H - 0.08, 0.08, S.wood2); C.sharp(W - 0.2, 0.04, D - 0.2, S.wood2, 0, 0.2, 0); C.box(W, 0.6, 0.05, S.wood2, 0, H, -D / 2 + 0.025); for (let i = 0; i < 3; i++) C.sharp(0.03, 0.2, 0.02, S.metal, -W * 0.3 + i * 0.25, H + 0.25, -D / 2 + 0.06); C.box(0.2, 0.12, 0.15, 0xc83a3a, W * 0.3, H, 0.05); C.add(C.k.cyl(0.02, 0.02, 0.3, S.wood2, 6), -W * 0.1, H + 0.02, 0.1).rotation.z = Math.PI / 2; C.box(0.08, 0.06, 0.12, S.metal, -W * 0.1 - 0.15, H, 0.1); },
  shed(C) { const { W, H, D, S } = C; C.box(W, H * 0.72, D, S.wood, 0, 0, 0); for (let i = 0; i < 6; i++) C.sharp(0.02, H * 0.72, 0.02, S.wood2, -W / 2 + (i + 0.5) * W / 6, 0, D / 2 + 0.005); const r1 = C.add(C.k.roundedBox(W / 2 + 0.25, 0.08, D + 0.3, 0.02, S.acc), -W / 4 - 0.05, H * 0.72 + H * 0.12, 0, 0, 0, 0.5); const r2 = C.add(C.k.roundedBox(W / 2 + 0.25, 0.08, D + 0.3, 0.02, S.acc), W / 4 + 0.05, H * 0.72 + H * 0.12, 0, 0, 0, -0.5); C.add(C.k.wedge(D, H * 0.28, W, S.wood), 0, H * 0.72, 0, Math.PI / 2).scale.set(1, 1, 1); C.sharp(W * 0.4, H * 0.55, 0.03, S.wood2, 0, 0, D / 2 + 0.01); C.sph(0.03, S.metal, W * 0.12, H * 0.3, D / 2 + 0.04); },
  mailbox(C) { const { W, H, S } = C; C.box(0.08, H * 0.7, 0.08, S.wood2, 0, 0, 0); C.box(W, W * 0.6, W * 1.2, S.acc, 0, H * 0.7, 0); C.add(C.k.cyl(W / 2, W / 2, W * 1.2, S.acc, 16), 0, H * 0.7 + W * 0.6, 0, 0, Math.PI / 2, 0).geometry.translate(0, -W * 0.6, 0); C.sharp(0.03, 0.2, 0.06, 0xe83a3a, W / 2 + 0.015, H * 0.75, 0.05); C.sharp(0.1, 0.04, 0.04, 0xe83a3a, W / 2 + 0.06, H * 0.92, 0.05); },
  noticeboard(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.025; C.box(W, H, 0.04, S.wood2, 0, 0, z); C.sharp(W - 0.08, H - 0.08, 0.02, 0xc8a070, 0, 0.04, z + 0.02); const cols = [0xffffff, 0xfff4b0, 0xc8e8ff, 0xffd0e0]; for (let i = 0; i < 5; i++) { const p = C.add(C.k.box(0.22, 0.26, 0.01, cols[i % 4]), -W / 2 + 0.2 + (i % 3) * (W - 0.4) / 2, 0.12 + Math.floor(i / 3) * 0.32, z + 0.035); p.rotation.z = ((i * 37) % 7 - 3) * 0.04; C.sph(0.015, 0xe84a4a, p.position.x, p.position.y + 0.25, z + 0.05); } },
  calendar(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.015; C.box(W, H, 0.02, 0xffffff, 0, 0, z); C.sharp(W, H * 0.25, 0.022, S.acc, 0, H * 0.75, z + 0.002); for (let i = 0; i < 20; i++) C.sharp(W * 0.1, H * 0.08, 0.024, i === 9 ? 0xe84a4a : 0xd8d8d8, -W * 0.36 + (i % 5) * W * 0.18, H * 0.08 + Math.floor(i / 5) * H * 0.15, z + 0.003); C.rod(0.008, W * 0.9, S.metal, W * 0.45, H, z + 0.01, 'x', 6); },
  maptable(C) { BASE.table(C); const { W, H, D, S } = C; C.sharp(W * 0.8, 0.012, D * 0.7, 0xf2e2b8, 0, H, 0); C.blob(W * 0.15, 0x5ac85a, 1.4, 0.1, 1, -W * 0.15, H + 0.012, 0); C.blob(W * 0.1, 0x5ac85a, 1.2, 0.1, 1, W * 0.2, H + 0.012, D * 0.1); C.add(C.k.cone(0.02, 0.12, 0xe84a4a, 6), W * 0.1, H + 0.01, -D * 0.1); },
  diary(C) { const { W, H, D, S } = C; C.box(W, H * 0.6, D, S.acc, 0, 0, 0); C.sharp(W - 0.03, H * 0.5, D - 0.02, 0xf8f4e8, 0.01, 0.01, 0); C.sharp(0.02, H * 0.62, D, S.wood2, -W / 2 + 0.01, 0, 0); C.add(C.k.cyl(0.006, 0.006, 0.18, 0x2a2a2a, 6), W * 0.25, H * 0.65, 0).rotation.z = Math.PI / 2 - 0.3; },
  doorbell(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.02; C.box(W, H, 0.04, S.metal, 0, 0, z); C.add(C.k.cyl(W * 0.25, W * 0.25, 0.03, C.glow(0xffd23f), 12), 0, H * 0.5, z + 0.03, 0, Math.PI / 2, 0); },
  safe(C) { const { W, H, D, S } = C; C.box(W, H, D, 0x4a5058, 0, 0, 0); C.sharp(W - 0.1, H - 0.1, 0.02, 0x5a6068, 0, 0.05, D / 2); const dial = C.add(C.k.cyl(0.08, 0.08, 0.04, S.metal, 18), 0, H * 0.55, D / 2 + 0.02, 0, Math.PI / 2, 0); C.rod(0.015, 0.16, S.metal, W * 0.2, H * 0.4, D / 2 + 0.04, 'y', 8); for (const sx of [-1, 1]) C.sharp(0.04, 0.1, 0.03, S.metal, -W / 2 + 0.04, H * (sx > 0 ? 0.75 : 0.2), D / 2 + 0.01); },
  fence(C) { const { W, H, D, S } = C; const n = Math.max(3, Math.round(W / 0.25)); for (let i = 0; i < n; i++) { const x = -W / 2 + (i + 0.5) * W / n; C.box(0.09, H - 0.08, 0.04, 0xf8f6f0, x, 0, 0); C.add(C.k.cone(0.065, 0.1, 0xf8f6f0, 4), x, H - 0.1, 0, Math.PI / 4); } for (const y of [H * 0.25, H * 0.7]) C.sharp(W, 0.06, 0.03, 0xf2eee6, 0, y, -0.035); },
  hedge(C) { const { W, H, D } = C; C.box(W, H * 0.85, D, 0x3e8a3e, 0, 0, 0); const n = Math.max(2, Math.round(W / 0.5)); for (let i = 0; i < n; i++) C.blob(D * 0.55, i % 2 ? 0x4aa84a : 0x45a045, (W / n) / D * 1.3, 0.7, 1, -W / 2 + (i + 0.5) * W / n, H * 0.55, 0); for (let i = 0; i < 4; i++) C.sph(0.04, 0xff6a8a, -W * 0.35 + i * W * 0.22, H * 0.7, D / 2); },
  gate(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) { C.box(0.12, H + 0.1, 0.12, S.wood2, sx * (W / 2 - 0.06), 0, 0); C.sph(0.07, S.wood2, sx * (W / 2 - 0.06), H + 0.24, 0); } for (let i = 0; i < 5; i++) C.box(0.08, H * 0.8, 0.035, 0xf8f6f0, -W * 0.3 + i * W * 0.15, 0.05, 0); for (const y of [0.2, H * 0.65]) C.sharp(W - 0.24, 0.07, 0.03, 0xf2eee6, 0, y, -0.03); const dg = C.add(C.k.box(0.06, W * 0.8, 0.03, 0xf2eee6), 0, 0.2, -0.03); dg.rotation.z = Math.atan2(W - 0.3, H * 0.45) ; },
  gardenbench(C) { const { W, H, D, S } = C; for (const sx of [-1, 1]) { C.box(0.06, 0.45, D, 0x3a3a3a, sx * (W / 2 - 0.05), 0, 0); C.box(0.06, H - 0.45, 0.06, 0x3a3a3a, sx * (W / 2 - 0.05), 0.45, -D / 2 + 0.05); C.box(0.06, 0.06, D * 0.7, 0x3a3a3a, sx * (W / 2 - 0.05), 0.62, 0); } for (let i = 0; i < 4; i++) C.box(W, 0.035, D / 4 - 0.02, S.wood, 0, 0.42, -D / 2 + (i + 0.5) * D / 4); for (let i = 0; i < 3; i++) C.box(W - 0.1, 0.08, 0.03, S.wood, 0, 0.55 + i * 0.12, -D / 2 + 0.06); },
  picnic(C) { const { W, D, S } = C; const n = 6; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) C.sharp(W / n, 0.02 + ((i + j) % 2) * 0.002, D / n, (i + j) % 2 ? 0xffffff : 0xe84a4a, -W / 2 + (i + 0.5) * W / n, 0, -D / 2 + (j + 0.5) * D / n).castShadow = false; C.box(0.36, 0.2, 0.26, 0xc8a070, W * 0.25, 0.02, -D * 0.2); C.add(C.k.torus(0.12, 0.015, 0x9a7a4a), W * 0.25, 0.22, -D * 0.2, 0); C.cyl(0.04, 0.05, 0.15, 0xe8f4ff, -W * 0.2, 0.02, D * 0.15, 10); C.sph(0.06, 0xe83a3a, -W * 0.05, 0.08, -D * 0.05); },
  campfire(C) { const { W, S } = C; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; C.blob(0.09, 0x8a9098, 1.2, 0.7, 1, Math.cos(a) * W * 0.4, 0, Math.sin(a) * W * 0.4); } for (let i = 0; i < 3; i++) C.rod(0.045, W * 0.6, 0x6a4a2a, (W * 0.3), 0.05, 0, 'x', 8).rotation.y = i * 1.05; const gl = C.named('glowFire'); C.add(C.k.cone(0.16, 0.42, C.glow(0xff7a2a), 8), 0, 0.08, 0, 0, 0, 0, gl); C.add(C.k.cone(0.1, 0.3, C.glow(0xffd23f), 8), 0.03, 0.08, 0.02, 0, 0, 0, gl); },
  well(C) { const { W, H, S } = C; C.cyl(W / 2, W / 2, 0.7, 0x9a9890, 0, 0, 0, 20); C.cyl(W / 2 - 0.1, W / 2 - 0.1, 0.72, 0x3a4a5a, 0, 0, 0, 20); const rim = C.add(C.k.torus(W / 2 - 0.02, 0.06, 0xb8b4ac), 0, 0.7, 0, 0, Math.PI / 2, 0); rim.geometry.translate(0, -(W / 2 + 0.04), 0); for (const sx of [-1, 1]) C.box(0.1, H - 0.8, 0.1, S.wood2, sx * (W / 2 - 0.08), 0.7, 0); C.rod(0.04, W - 0.1, S.wood2, W / 2 - 0.05, H - 0.65, 0, 'x', 8); const r1 = C.add(C.k.roundedBox(W * 0.62, 0.06, W * 0.9, 0.02, S.acc), -W * 0.24, H - 0.28, 0, 0, 0, 0.6); const r2 = C.add(C.k.roundedBox(W * 0.62, 0.06, W * 0.9, 0.02, S.acc), W * 0.24, H - 0.28, 0, 0, 0, -0.6); C.rod(0.008, 0.6, 0xe8d6a8, 0, H - 0.65, 0, 'y', 4); C.cyl(0.1, 0.08, 0.16, S.wood, 0, H - 1.4, 0, 10); },
  scarecrow(C) { const { W, H, S } = C; C.cyl(0.035, 0.04, H * 0.85, S.wood2, 0, 0, 0, 8); C.rod(0.03, W, S.wood2, W / 2, H * 0.62, 0, 'x', 8); C.blob(0.16, 0x6a8ac8, 1.2, 1.4, 0.8, 0, H * 0.45, 0); for (const sx of [-1, 1]) C.blob(0.08, 0x6a8ac8, 2.2, 0.8, 0.8, sx * W * 0.28, H * 0.58, 0); C.sph(0.14, 0xf2d898, 0, H * 0.92, 0); C.add(C.k.cone(0.22, 0.24, 0xc8a060, 14), 0, H * 0.9, 0); for (const sx of [-1, 1]) C.sph(0.02, 0x2a2a2a, sx * 0.05, H * 0.86, 0.12); C.sharp(0.08, 0.015, 0.02, 0x2a2a2a, 0, H * 0.8, 0.13); },
  birdbath(C) { const { W, H, S } = C; C.cyl(W * 0.3, W * 0.35, 0.08, 0xd8d0c0, 0, 0, 0, 16); C.cyl(0.08, 0.12, H - 0.2, 0xe0d8c8, 0, 0.08, 0, 12); C.add(C.k.cyl(W / 2, W * 0.25, 0.14, 0xd8d0c0, 20), 0, H - 0.14, 0); C.cyl(W / 2 - 0.05, W / 2 - 0.05, 0.02, C.k.mat(0x8ad8f0, { emissive: 0x1a4a5a }), 0, H - 0.03, 0, 20); C.blob(0.05, 0x8a6a4a, 1, 1, 1.4, W * 0.35, H, 0); },
  lamppost(C) { const { H, S } = C; C.cyl(0.14, 0.18, 0.2, 0x2a2a32, 0, 0, 0, 12); C.cyl(0.04, 0.05, H - 0.5, 0x2a2a32, 0, 0.2, 0, 10); C.add(C.k.torus(0.08, 0.015, 0x2a2a32), 0, H - 0.5, 0); C.add(C.k.cyl(0.14, 0.1, 0.3, C.k.mat(0xfff4c8, { transparent: true, opacity: 0.6, emissive: 0x8a6a2a }), 8), 0, H - 0.38, 0); const gl = C.named('glowLamp'); C.sph(0.07, C.glow(0xffe6a0), 0, H - 0.18, 0, gl); C.add(C.k.cone(0.2, 0.15, 0x2a2a32, 8), 0, H - 0.1, 0); },
};
// slot builders double as base builders for the remaining names
for (const k of Object.keys(SLOT)) if (!BASE[k]) BASE[k] = SLOT[k];

// ------------------------------------------------------------------ public
const _m = new THREE.Matrix4();
// Merge every plain mesh under g into one mesh per material (keeps 'anim*' / 'glow*' subtrees and see-through meshes apart).
export function mergeByMaterial(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const buckets = new Map(); const kill = [];
  const keep = (o) => { for (let p = o; p && p !== g; p = p.parent) if (/^(anim|glow)/.test(p.name)) return true; return false; };
  g.traverse((o) => {
    if (!o.isMesh || keep(o) || Array.isArray(o.material) || !o.geometry?.attributes?.position) return;
    const m = o.material; const key = m.uuid + (o.castShadow ? 's' : 'n');
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(key)) buckets.set(key, { m, cast: o.castShadow, list: [] });
    buckets.get(key).list.push(geo); kill.push(o);
  });
  for (const o of kill) { o.parent?.remove(o); }
  for (const { m, cast, list } of buckets.values()) {
    let merged = null; try { merged = mergeGeometries(list, false); } catch (e) { merged = null; }
    for (const x of list) if (x !== merged) x.dispose?.();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m); mesh.castShadow = cast; mesh.receiveShadow = true; g.add(mesh);
  }
  // drop now-empty groups
  const empty = []; g.traverse((o) => { if (o !== g && !o.isMesh && !o.children.length && !/^(anim|glow)/.test(o.name)) empty.push(o); });
  for (const o of empty) o.parent?.remove(o);
  return g;
}
export function hasBuilder(name) { return name==='collection' || !!(SIG[name] || BASE[name] || SLOT[name]); }
// p2 coherence: a set's renamed slot piece looks like its name (a Brass Gramophone has a horn, a Canopy Log Drum is a drum,
// a Driftwood Kelp Jar is a jar of kelp, a Canopy Stone Hearth is a hearth). lookFor(f) matches the label; NOUN_LOOK builders
// keep the slot's footprint, top height and named animated / glow nodes, so verbs and stacking work as before.
const NOUN_LOOKS = [
  [/gramophone/i, 'gramophone'], [/organ|calliope/i, 'organ'], [/log drum/i, 'drum'], [/chimes/i, 'chimes'], [/harp/i, 'harp'],
  [/lute|fiddle/i, 'lute'], [/synth/i, 'synth'], [/squeezebox/i, 'squeezebox'], [/music box/i, 'musicbox'],
  [/kelp jar/i, 'kelpjar'], [/fern/i, 'fern'], [/\bfir\b/i, 'fir'], [/palm/i, 'palm'], [/bonsai/i, 'bonsai'], [/balloon tree/i, 'balloontree'], [/turf tub/i, 'turf'],
  [/hearth|woodburner/i, 'hearth'], [/porthole/i, 'porthole'], [/arrow-slit/i, 'slit'], [/shoji|leafy screen/i, 'shoji'], [/locker/i, 'locker'], [/tin\b/i, 'tin'], [/candelabra/i, 'candelabra'], [/paper lantern/i, 'paperlantern'], [/street lamp/i, 'streetlamp'], [/digital clock/i, 'digiclock'], [/banner/i, 'banner'], [/pennant/i, 'pennant'], [/leaf mask/i, 'mask'], [/antlers/i, 'antlers'], [/neon sign/i, 'neonsign'], [/glyph tablet/i, 'tablet'], [/gauge panel/i, 'gauges'],
];
const LOOK_SLOT = { gramophone: 'music', organ: 'music', drum: 'music', chimes: 'music', harp: 'music', lute: 'music', synth: 'music', squeezebox: 'music', musicbox: 'music',
  kelpjar: 'plant', fern: 'plant', fir: 'plant', palm: 'plant', bonsai: 'plant', balloontree: 'plant', turf: 'plant', hearth: 'stove',
  porthole: 'window', slit: 'window', shoji: 'window', locker: 'chest', tin: 'chest', candelabra: 'lamp', paperlantern: 'lamp', streetlamp: 'lamp', digiclock: 'clock',
  banner: 'art', pennant: 'art', mask: 'art', antlers: 'art', neonsign: 'art', tablet: 'art', gauges: 'art' };
export const lookFor = (f) => { if (!f || f.set === 'base' || f.signature) return null; const noun = String(f.desc || '').split(' from the ')[0]; for (const [re, k] of NOUN_LOOKS) if (LOOK_SLOT[k] === f.slot && re.test(noun)) return k; return null; };
const potBase = (C, r = 0.2, h = 0.34, c = C.S.acc) => { C.cyl(r, r * 0.75, h, c, 0, 0, 0, 16); C.cyl(r + 0.015, r + 0.015, 0.05, C.S.wood2, 0, h - 0.04, 0, 16); C.cyl(r * 0.9, r * 0.9, 0.02, 0x5a3a24, 0, h + 0.003, 0, 16); return h; };
export const NOUN_LOOK = {
  gramophone(C) { const { W, H, D, S } = C;
    C.box(W * 0.8, H * 0.32, D * 0.9, S.wood, 0, 0, 0); C.cyl(W * 0.3, W * 0.3, 0.02, 0x2a2a2a, 0, H * 0.32, 0, 20); C.cyl(0.015, 0.015, 0.03, S.metal, 0, H * 0.34, 0, 6);
    const arm = C.rod(0.012, H * 0.3, S.metal, W * 0.25, H * 0.33, -D * 0.25, 'y', 6); void arm;
    const horn = C.add(C.k.cone(W * 0.32, H * 0.55, S.metal, 18), W * 0.12, H * 0.72, -D * 0.05, 0, -0.9, 0); horn.geometry.translate(0, 0, 0); C.cyl(0.02, 0.03, H * 0.18, S.metal, W * 0.25, H * 0.52, -D * 0.25, 8); },
  organ(C) { const { W, H, D, S } = C;
    C.box(W, H * 0.45, D, S.wood, 0, 0, 0); C.sharp(W * 0.86, 0.03, D * 0.35, 0xf6f2ea, 0, H * 0.45, D * 0.2); for (let i = 0; i < 6; i++) C.sharp(W * 0.05, 0.02, D * 0.18, 0x2a2a2a, -W * 0.33 + i * W * 0.13, H * 0.47, D * 0.15);
    const n = 7; for (let i = 0; i < n; i++) { const h = H * (0.35 + 0.5 * (1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2))); C.cyl(W * 0.045, W * 0.045, h, S.metal, -W * 0.39 + i * (W * 0.78) / (n - 1), H * 0.45, -D * 0.25, 10); } },
  drum(C) { const { W, H, D, S } = C;
    const r = Math.min(H, D) * 0.45; const log = C.add(C.k.cyl(r, r, W * 0.9, S.wood2, 16), -W * 0.45, r + 0.02, 0, 0, 0, -Math.PI / 2); void log;
    C.sharp(W * 0.6, 0.03, r * 0.35, 0x2a1a10, 0, r * 2 + 0.005, 0); for (const sx of [-1, 1]) { C.box(0.06, 0.06, D * 0.8, S.wood, sx * W * 0.3, 0, 0); C.rod(0.008, W * 0.25, S.wood, sx * W * 0.1, r * 2 + 0.05, D * 0.3, 'x', 6); } },
  chimes(C) { const { W, H, S } = C;
    C.cyl(W * 0.35, W * 0.35, 0.03, S.wood, 0, H - 0.05, 0, 18); C.rod(0.006, 0.1, S.metal, 0, H + 0.08, 0, 'y', 6);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, l = H * (0.4 + (i % 3) * 0.12); C.cyl(0.018, 0.018, l, S.metal, Math.cos(a) * W * 0.25, H - 0.08 - l, Math.sin(a) * W * 0.25, 8); }
    C.cyl(0.04, 0.04, 0.02, S.acc, 0, H * 0.35, 0, 10); },
  harp(C) { const { W, H, D, S } = C;
    C.box(W * 0.6, 0.06, D * 0.7, S.wood2, 0, 0, 0); C.cyl(0.03, 0.035, H * 0.9, S.metal, -W * 0.25, 0.05, 0, 10);
    const top = C.add(C.k.torus(W * 0.28, 0.025, S.metal), 0, H * 0.72, 0, 0, 0, 0); top.scale.y = 0.5;
    C.box(0.05, H * 0.75, 0.06, S.wood, W * 0.2, 0.05, 0); for (let i = 0; i < 6; i++) C.cyl(0.004, 0.004, H * (0.75 - i * 0.07), 0xf6eedc, -W * 0.18 + i * W * 0.07, 0.06, 0, 4); },
  lute(C) { const { W, H, D, S } = C;
    C.cyl(W * 0.3, W * 0.34, 0.04, S.wood2, 0, 0, 0, 14); C.cyl(0.02, 0.02, H * 0.55, S.wood2, 0, 0.04, -D * 0.2, 8); C.rod(0.015, W * 0.5, S.wood2, -W * 0.25, H * 0.12, 0.02, 'x', 6);
    const body = C.blob(W * 0.25, S.wood, 0.85, 1.25, 0.4, 0, H * 0.12, 0); void body; C.cyl(W * 0.06, W * 0.06, 0.02, 0x2a1a10, 0, H * 0.32, W * 0.1, 12).rotation.x = Math.PI / 2;
    C.box(W * 0.08, H * 0.45, 0.04, S.wood2, 0, H * 0.48, 0.02); C.box(W * 0.12, H * 0.1, 0.05, S.wood2, 0, H * 0.9, 0.02); },
  synth(C) { const { W, H, D, S } = C;
    C.box(W, H * 0.25, D, S.wood2, 0, 0, 0); C.sharp(W * 0.92, 0.02, D * 0.5, 0xf6f6f6, 0, H * 0.25, D * 0.2);
    for (let i = 0; i < 7; i++) C.sharp(W * 0.05, 0.015, D * 0.28, 0x1a1a1a, -W * 0.39 + i * W * 0.13, H * 0.27, D * 0.12);
    for (let i = 0; i < 4; i++) C.cyl(0.02, 0.02, 0.03, C.glow(S.acc), -W * 0.3 + i * W * 0.2, H * 0.25, -D * 0.25, 10); },
  squeezebox(C) { const { W, H, D, S } = C;
    for (const sx of [-1, 1]) { C.box(W * 0.22, H * 0.8, D * 0.8, S.wood, sx * W * 0.36, 0, 0); for (let i = 0; i < 3; i++) C.sph(0.02, 0xf6eedc, sx * W * 0.36, H * (0.25 + i * 0.2), D * 0.42); }
    for (let i = 0; i < 6; i++) C.sharp(W * 0.07, H * 0.72 - (i % 2) * 0.03, D * 0.74, i % 2 ? S.fab : S.fab2, -W * 0.22 + i * W * 0.088, 0.02 + (i % 2) * 0.015, 0); },
  musicbox(C) { const { W, H, D, S } = C;
    C.box(W * 0.85, H * 0.45, D * 0.85, S.wood, 0, 0, 0); const lid = C.named('animLid'); lid.position.set(0, H * 0.45, -D * 0.42);
    const l = C.k.roundedBox(W * 0.85, 0.04, D * 0.85, 0.01, S.wood2); l.position.set(0, D * 0.42, 0); l.rotation.x = -Math.PI / 2; lid.add(l);
    C.cyl(0.03, 0.03, 0.08, 0xf6eedc, 0, H * 0.45, 0, 10); C.sph(0.05, S.acc, 0, H * 0.62, 0); C.rod(0.01, 0.1, S.metal, W * 0.43, H * 0.22, 0, 'x', 6); C.box(0.02, 0.08, 0.02, S.metal, W * 0.52, H * 0.18, 0); C.motif(0, H * 0.22, D * 0.43, 0.08); },
  kelpjar(C) { const { H, S } = C;
    C.cyl(0.2, 0.2, 0.05, S.wood2, 0, 0, 0, 18); const jar = C.add(C.k.cyl(0.19, 0.19, H * 0.75, C.k.glow ? 0xbfe6f0 : 0xbfe6f0, 20), 0, 0.05, 0); jar.material = jar.material.clone(); jar.material.transparent = true; jar.material.opacity = 0.35;
    C.cyl(0.13, 0.15, 0.08, S.metal, 0, H * 0.8, 0, 16); for (let i = 0; i < 5; i++) { const a = i * 1.3; const k = C.blob(0.05, i % 2 ? 0x4f7a32 : 0x6a8a3a, 0.6, 1, 0.3, Math.cos(a) * 0.08, 0.06, Math.sin(a) * 0.08); k.scale.y = (H * (0.45 + (i % 3) * 0.08)) / 0.1; } },
  fern(C) { const { H } = C; const ph = potBase(C, 0.2, Math.min(0.34, H * 0.3));
    for (let i = 0; i < 9; i++) { const a = i * 0.7; const fr = C.named('frond'); fr.position.set(0, ph, 0); fr.rotation.set(0, a, 0.9 - (i % 3) * 0.15);
      C.add(C.k.cyl(0.008, 0.008, (H - ph) * 0.9, 0x3e8a3e, 5), 0, 0, 0, 0, 0, 0, fr); for (let j = 1; j < 7; j++) { const blade=new THREE.SphereGeometry(1,10,6);
        const width=.078*(1-.05*j);
        blade.scale(width,.011,.03);
        const l=C.k.mesh(blade,C.k.mat(j%2?0x5ac85a:0x72d566));
        C.add(l,0,j*(H-ph)*.12,0,.12,j%2?.18:-.18,.07,fr); } } },
  fir(C) { const { H, S } = C; const ph = potBase(C, 0.2, Math.min(0.3, H * 0.27), S.wood2); C.cyl(0.035, 0.035, 0.15, 0x6a4a2a, 0, ph, 0, 8);
    for (let i = 0; i < 3; i++) { const r = 0.24 - i * 0.06, h = (H - ph - 0.1) * 0.42; C.add(C.k.cone(r, h, 0x2f6a4a, 10), 0, ph + 0.1 + i * h * 0.6, 0); C.add(C.k.cone(r * 0.95, h * 0.25, 0xf2f8ff, 10), 0, ph + 0.1 + i * h * 0.6 + h * 0.75, 0); } },
  palm(C) { const { H } = C; const ph = potBase(C, 0.2, Math.min(0.3, H * 0.27)); C.cyl(0.04, 0.05, H - ph - 0.15, 0x8a6a40, 0, ph, 0, 8);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const l = C.blob(0.1, 0x4aa84a, 2.6, 0.15, 0.5, Math.cos(a) * 0.18, H - 0.18, Math.sin(a) * 0.18); l.rotation.set(0, -a, -0.35); } },
  bonsai(C) { const { H, S } = C; C.box(0.45, 0.12, 0.3, S.acc, 0, 0, 0); const t = C.cyl(0.03, 0.05, H * 0.45, 0x6a4a2a, 0, 0.12, 0, 8); t.rotation.z = 0.3;
    for (const [x, y, r] of [[-0.12, H * 0.55, 0.13], [0.06, H * 0.68, 0.11], [0.16, H * 0.5, 0.09]]) C.blob(r, 0x3e8a3e, 1.4, 0.55, 1, x, y, 0); },
  balloontree(C) { const { H, S } = C; const ph = potBase(C, 0.2, Math.min(0.3, H * 0.27));
    const cols = [0xe83a5a, 0xffd23f, 0x3a8ae8, 0x4ac86a, 0xffffff]; for (let i = 0; i < 6; i++) { const a = i * 1.1, h = H * (0.6 + (i % 3) * 0.12); C.rod(0.004, h - ph, 0xf6eedc, Math.cos(a) * 0.06, h, Math.sin(a) * 0.06, 'y', 4); C.sph(0.09, cols[i % 5], Math.cos(a) * 0.12, h + 0.05, Math.sin(a) * 0.12); } },
  turf(C) { const { W, H, S } = C; C.cyl(0.24, 0.2, H * 0.3, S.metal, 0, 0, 0, 18); C.cyl(0.22, 0.22, 0.03, 0x4aa84a, 0, H * 0.3, 0, 18);
    for (let i = 0; i < 24; i++) { const a = i * 2.4, r = 0.04 + (i % 6) * 0.03; C.cyl(0.006, 0.002, 0.12 + (i % 4) * 0.03, 0x5ac85a, Math.cos(a) * r, H * 0.3, Math.sin(a) * r, 4); } C.motif(0, H * 0.18, 0.22, 0.1); },
  hearth(C) { const { W, H, D, S } = C; const stone = 0x9a948a;
    C.box(W, H - 0.06, D, stone, 0, 0, 0); C.sharp(W + 0.08, 0.06, D + 0.06, S.wood2, 0, H - 0.06, 0);
    C.sharp(W * 0.6, H * 0.5, 0.04, 0x1a1410, 0, 0.08, D / 2 - 0.01); const fire = C.named('glowFire'); C.add(C.k.cone(W * 0.12, H * 0.25, C.glow(0xff8a3a), 8), 0, 0.1, D / 2 - 0.12, 0, 0, 0, fire); C.add(C.k.cone(W * 0.08, H * 0.18, C.glow(0xffd23f), 8), W * 0.1, 0.1, D / 2 - 0.1, 0, 0, 0, fire);
    for (const sx of [-1, 1]) C.rod(0.02, W * 0.2, 0x5a3a24, sx * W * 0.05 - W * 0.1, 0.1, D / 2 - 0.12, 'x', 6);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) C.sharp(W * 0.22, 0.012, 0.01, 0x7a746a, -W * 0.37 + c * W * 0.25 + (r % 2) * 0.06, H * (0.15 + r * 0.2), D / 2 + 0.005); },
  porthole(C) { const { W, H, D, S } = C; const z = -D / 2; const r = Math.min(W, H) * 0.45;
    const rim = C.add(C.k.torus(r, Math.max(0.035, r * 0.12), S.metal), 0, H / 2, z + 0.04); rim.geometry.translate(0, -(r + Math.max(0.035, r * 0.12)), 0); rim.position.y = H / 2 + r + Math.max(0.035, r * 0.12) - r - Math.max(0.035, r * 0.12);
    const gl = C.cyl(r, r, 0.02, C.glow(0xcfeaff), 0, H / 2, z + 0.03, 24); gl.rotation.x = Math.PI / 2; gl.geometry.translate(0, -0.01, 0);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; C.sph(0.018, S.metal, Math.cos(a) * r * 1.12, H / 2 + Math.sin(a) * r * 1.12, z + 0.07); } },
  slit(C) { const { W, H, D, S } = C; const z = -D / 2; const stone = 0x9a948a;
    for (const sx of [-1, 1]) C.box(W * 0.4, H, 0.08, stone, sx * W * 0.3, 0, z + 0.04); C.box(W * 0.2, H * 0.12, 0.08, stone, 0, H * 0.88, z + 0.04); C.box(W * 0.2, H * 0.12, 0.08, stone, 0, 0, z + 0.04);
    C.sharp(W * 0.2, H * 0.76, 0.02, C.glow(0xcfeaff), 0, H * 0.12, z + 0.02); C.sharp(W * 0.45, H * 0.07, 0.03, C.glow(0xcfeaff), 0, H * 0.48, z + 0.02); },
  shoji(C) { const { W, H, D, S } = C; const z = -D / 2;
    C.box(W, H, 0.05, S.wood2, 0, 0, z + 0.025); C.sharp(W - 0.08, H - 0.08, 0.02, C.glow(0xfff6e0), 0, 0.04, z + 0.05);
    for (let i = 1; i < 4; i++) C.sharp(0.025, H - 0.08, 0.03, S.wood2, -W / 2 + (i * W) / 4, 0.04, z + 0.06); for (let i = 1; i < 4; i++) C.sharp(W - 0.08, 0.025, 0.03, S.wood2, 0, (i * H) / 4, z + 0.06); C.motif(W * 0.3, H * 0.75, z + 0.08, 0.1); },
  locker(C) { const { W, H, D, S } = C; const lw = W * 0.9; C.box(lw, H, D, S.metal, 0, 0, 0);
    C.sharp(lw * 0.9, H * 0.92, 0.02, S.acc, 0, H * 0.04, D / 2); for (let i = 0; i < 4; i++) C.sharp(lw * 0.5, 0.02, 0.025, S.wood2, 0, H * (0.68 + i * 0.06), D / 2 + 0.005); C.sharp(0.03, 0.1, 0.03, S.metal, lw * 0.32, H * 0.42, D / 2 + 0.01); C.motif(0, H * 0.25, D / 2 + 0.02, 0.1); },
  tin(C) { const { W, H, D, S } = C; const r = Math.min(W, D) * 0.48; C.cyl(r, r, H * 0.82, S.acc, 0, 0, 0, 24); const lid = C.named('animLid'); lid.position.set(0, H * 0.8, 0); C.add(C.k.cyl(r * 1.03, r * 1.03, H * 0.18, S.metal, 24), 0, 0, 0, 0, 0, 0, lid);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; C.sph(0.035, 0x7a4a2a, Math.cos(a) * r * 0.98, H * 0.45, Math.sin(a) * r * 0.98); } C.motif(0, H * 0.45, r + 0.01, 0.12); },
  candelabra(C) { const { H, S } = C; C.cyl(0.16, 0.2, 0.04, S.metal, 0, 0, 0, 14); C.cyl(0.02, 0.025, H * 0.72, S.metal, 0, 0.04, 0, 8); C.rod(0.012, 0.42, S.metal, -0.21, H * 0.72, 0, 'x', 6);
    const gl = C.named('glowLamp'); for (const x of [-0.21, 0, 0.21]) { C.cyl(0.03, 0.03, 0.04, S.metal, x, H * 0.72, 0, 8); C.cyl(0.02, 0.02, H * 0.16, 0xf2ead8, x, H * 0.75, 0, 8); C.add(C.k.cone(0.018, 0.06, C.glow(0xffb040), 8), x, H * 0.91, 0, 0, 0, 0, gl); } },
  paperlantern(C) { const { H, S } = C; C.cyl(0.14, 0.18, 0.04, S.wood2, 0, 0, 0, 14); C.cyl(0.015, 0.015, H * 0.55, S.wood2, 0, 0.04, 0, 6);
    const gl = C.named('glowLamp'); C.add(C.k.blob(0.2, C.glow(0xfff2d8), undefined, 1, 1.25, 1), 0, H * 0.55, 0, 0, 0, 0, gl); for (let i = 0; i < 4; i++) { const t = C.add(C.k.torus(0.2 * (i === 0 || i === 3 ? 0.7 : 0.98), 0.008, S.fab), 0, H * 0.58 + i * 0.12, 0, 0, Math.PI / 2, 0); t.geometry.translate(0, 0, 0); } C.cyl(0.08, 0.08, 0.04, S.fab, 0, H - 0.04, 0, 12); },
  streetlamp(C) { const { H, S } = C; C.cyl(0.12, 0.15, 0.1, 0x3a3a4a, 0, 0, 0, 10); C.cyl(0.025, 0.03, H * 0.82, 0x3a3a4a, 0, 0.1, 0, 8); C.rod(0.015, 0.2, 0x3a3a4a, 0, H * 0.9, 0, 'x', 6);
    C.add(C.k.cone(0.12, 0.12, 0x3a3a4a, 4), 0, H * 0.9, 0, Math.PI / 4); const gl = C.named('glowLamp'); C.sph(0.06, C.glow(), 0, H * 0.86, 0, gl); C.cyl(0.08, 0.1, 0.08, 0x3a3a4a, 0, H * 0.82, 0, 4); },
  digiclock(C) { const { W, H, D, S } = C; const z = -D / 2; C.box(W, H * 0.55, 0.06, 0x1a1a24, 0, H * 0.22, z + 0.03); const gl = C.named('glowDigits');
    for (let i = 0; i < 4; i++) { const x = -W * 0.33 + i * W * 0.22 + (i > 1 ? 0.03 : 0); C.add(C.k.box(W * 0.13, H * 0.3, 0.01, C.glow(S.acc)), x, H * 0.34, z + 0.065, 0, 0, 0, gl); } C.sph(0.012, C.glow(S.acc), 0, H * 0.55, z + 0.07); C.sph(0.012, C.glow(S.acc), 0, H * 0.43, z + 0.07); },
  banner(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.03;
    C.rod(0.02, W * 0.9, S.wood2, -W * 0.45, H - 0.03, z + 0.02, 'x', 8); const b = C.add(C.k.cone(W * 0.36, H * 0.9, S.acc, 3), 0, 0.02, z, Math.PI, Math.PI, 0); b.scale.z = 0.05; b.rotation.set(0, 0, Math.PI); b.position.y = H * 0.48;
    C.sharp(W * 0.62, H * 0.6, 0.02, S.acc, 0, H * 0.32, z); C.motif(0, H * 0.75, z + 0.02, 0.18); },
  pennant(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.02; C.rod(0.015, H * 0.7, S.wood2, -W * 0.45, H * 0.15, z + 0.015, 'y', 6);
    const p = C.add(C.k.cone(H * 0.25, W * 0.85, S.acc, 3), -W * 0.02, H * 0.55, z, 0, 0, -Math.PI / 2); p.scale.z = 0.06; C.motif(-W * 0.22, H * 0.48, z + 0.02, 0.12); },
  mask(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.03;
    const m = C.blob(Math.min(W, H) * 0.38, S.wood, 0.8, 1.15, 0.25, 0, 0.02, z); void m; for (const sx of [-1, 1]) { C.sph(0.05, 0x1a1410, sx * W * 0.1, H * 0.58, z + 0.07); const l = C.blob(0.12, 0x4aa84a, 0.6, 1.4, 0.2, sx * W * 0.32, H * 0.3, z); l.rotation.z = sx * 0.5; }
    C.sharp(W * 0.16, 0.03, 0.03, 0x1a1410, 0, H * 0.32, z + 0.08); },
  antlers(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.03; const ice = 0xd8f0ff;
    const plaque = C.add(C.k.roundedBox(W * 0.35, H * 0.4, 0.04, 0.02, S.wood), 0, H * 0.05, z); void plaque;
    for (const sx of [-1, 1]) { const a = C.cyl(0.02, 0.03, H * 0.6, ice, sx * W * 0.08, H * 0.35, z + 0.03, 8); a.rotation.z = -sx * 0.6; for (let i = 0; i < 2; i++) { const t = C.cyl(0.012, 0.018, H * 0.22, ice, sx * W * (0.18 + i * 0.1), H * (0.55 + i * 0.12), z + 0.03, 6); t.rotation.z = sx * 0.3; } } },
  neonsign(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.02; C.sharp(W, H * 0.8, 0.02, 0x1a1a24, 0, H * 0.1, z);
    const gl = C.named('glowSign'); const t = C.add(C.k.torus(H * 0.22, 0.02, C.glow(S.acc)), -W * 0.22, H * 0.5, z + 0.03, 0, 0, 0, gl); void t; C.add(C.k.roundedBox(W * 0.38, 0.04, 0.03, 0.015, C.glow(S.glow)), W * 0.15, H * 0.6, z + 0.03, 0, 0, 0, gl); C.add(C.k.roundedBox(W * 0.3, 0.04, 0.03, 0.015, C.glow(S.glow)), W * 0.12, H * 0.4, z + 0.03, 0, 0, 0, gl); },
  tablet(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.03; C.box(W * 0.7, H, 0.05, 0xd8b878, 0, 0, z);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C.sharp(W * 0.1, H * 0.12, 0.02, r === 1 && c === 1 ? S.acc : 0x7a5a2a, -W * 0.2 + c * W * 0.2, H * (0.2 + r * 0.28), z + 0.03); },
  gauges(C) { const { W, H, D, S } = C; const z = -D / 2 + 0.03; C.box(W, H, 0.05, S.wood2, 0, 0, z);
    for (const [x, y, r] of [[-W * 0.24, H * 0.55, H * 0.25], [W * 0.18, H * 0.62, H * 0.18], [W * 0.22, H * 0.25, H * 0.12]]) { const f = C.cyl(r, r, 0.03, S.metal, x, y, z + 0.03, 18); f.rotation.x = Math.PI / 2; const fc = C.cyl(r * 0.82, r * 0.82, 0.035, 0xf6eedc, x, y, z + 0.035, 18); fc.rotation.x = Math.PI / 2; C.sharp(0.01, r * 0.7, 0.01, 0xc8301c, x, y - 0.02, z + 0.06, 0); }
    C.rod(0.012, W * 0.8, S.metal, -W * 0.4, H * 0.12, z + 0.05, 'x', 6); },
};
// furniture remade for the successor: record id -> (variant, props) => model
const REMADE = { base_lectern: lecternMesh };
export function buildFurniture(k, f, variant = 0, o = {}) {
  if (f.remade) {
    const part = { props: { ...o.props, variant } }, own = f.remade === 'bookcase' && part.props.readable === true ? booksOf(part).filter(hasContent) : [];
    const g = f.remade === 'bookcase' ? bookcaseMesh(part, own.length > 0) : remadeFurniture(f.remade, part);
    if (own.length) { const C = ctxFor(k, styleFor('base', 0), f.size), { main, more, w, ...at } = BOOKCASE_ROWS; shelfBooks(C, own, { ...at, w, rows: [...main, ...(manyBooks(own, w) ? more : [])] }); mergeByMaterial(C.g); g.add(C.g); }
    g.userData.furn = f.id; return g;
  }
  if (REMADE[f.id]) { const g = REMADE[f.id](variant, o.props || {}); g.userData.furn = f.id; return g; }
  const S = styleFor(f.style || f.set, variant);
  const C = ctxFor(k, S, f.size);
  // the maker's books show on the piece as soon as reading is on (props: the placed part's)
  C.props = o.props || {};
  const own = C.props.readable === true ? booksOf(o).filter(hasContent) : []; C.readable = own.length ? own : null;
  if(f.builder==='collection')S.acc=variant?S.fab:f.accent;
  const fn = f.builder==='collection'?()=>collection(C,f):(f.signature ? SIG[f.builder] : null) || NOUN_LOOK[lookFor(f)] || (f.set === 'base' ? BASE[f.builder] : SLOT[f.builder]) || BASE[f.builder] || SLOT.side;
  try { fn(C); } catch (e) { console.error('[home] furniture ' + f.id, e); }
  if (o.merge !== false) mergeByMaterial(C.g);
  C.g.userData.furn = f.id;
  return C.g;
}
export const BUILDER_NAMES = () => ({ slot: Object.keys(SLOT), sig: Object.keys(SIG), base: Object.keys(BASE) });
