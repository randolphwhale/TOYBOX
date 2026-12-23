// Successor terrain block (approved 2026-12-22). The visible model of a resizable block: a grass cap that overhangs a little,
// with one rounded profile swept around a rounded-rectangle outline, over earth sides. Every detail is a fixed world size
// (corner radius, lip, bevels, texture scale), so resizing only stretches the flat middle. The collision box is unchanged.
// Design pages: /mnt/project-files/successor/style/terrain/ (terrain-block.html, grass-versions.html, sides-versions.html).
import * as THREE from 'three';
import { terrainMaterial } from './terrainMaterial.js';
const canvas = (w, h, fn) => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
const tex = (cv) => { if (!cv) return null; const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// Fixed world-size details: none of these scale with the block.
const K = { overhang: 0.16, capT: 0.42, capR: 0.36, capBevel: 0.17, bodyR: 0.22, bodyBevel: 0.13, texM: 4 /* metres per texture tile */, v1Scale: 1 /* soft bands: tile size multiplier (1 = the approved design-page size: one tile 4 m across, 16 m down) */ };
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// soft, broad blotches: low-frequency only, no speckle
function softField(g, S, seed, n, rMin, rMax, cols, alpha) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = R() * S, y = R() * S, r = rMin + R() * (rMax - rMin), c = cols[(R() * cols.length) | 0];
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, c + alpha); gr.addColorStop(1, c + '00');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}
// Grass microtexture: many thin soft strands; colour drifts slowly between a warm and a cool green (tileable, no dark "dirty" marks)
function grassTop(o) {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = o.base; g.fillRect(0, 0, S, S);
    if (o.sheen) softField(g, S, 3, 14, 70, 150, o.sheen.cols, o.sheen.a);
    const R = rng(o.seed || 11), W = new THREE.Color(o.warm), Cc = new THREE.Color(o.cool), tmp = new THREE.Color(); g.lineCap = 'round';
    for (let k = 0; k < o.n; k++) {
      const x = R() * S, y = R() * S, u = x / S * 6.2832, v = y / S * 6.2832;
      const drift = R(); // fine-scale only: broad hue drift comes from world noise in the shader (terrainMaterial)
      tmp.copy(Cc).lerp(W, drift).offsetHSL(0, 0, (R() - 0.35) * o.light);
      const a = -Math.PI / 2 + (R() - 0.5) * o.spread, l = o.l[0] + R() * (o.l[1] - o.l[0]);
      g.strokeStyle = `rgba(${(tmp.r * 255) | 0},${(tmp.g * 255) | 0},${(tmp.b * 255) | 0},${o.a})`; g.lineWidth = o.w[0] + R() * (o.w[1] - o.w[0]);
      const dx = Math.cos(a) * l, dy = Math.sin(a) * l, bend = (R() - 0.5) * l * 0.3;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = x + ox, Y = y + oy; if (X < -24 || X > S + 24 || Y < -24 || Y > S + 24) continue; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + dx / 2 + bend, Y + dy / 2, X + dx, Y + dy); g.stroke(); }
    }
    if (o.blur) { const big = canvas(S * 3, S * 3, (h) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h.drawImage(g.canvas, a * S, b * S); }); g.filter = `blur(${o.blur}px)`; g.drawImage(big, S, S, S, S, 0, 0, S, S); g.filter = 'none'; }
  });
}
const GRASS = { base: '#35bd2d', warm: '#a2e44d', cool: '#28ba66', n: 22000, w: [0.9, 1.45], l: [6, 12], a: 0.19, light: 0.17, spread: 0.88, blur: 0.5 };
const STYLES = {
  grass: {
    top: () => grassTop(GRASS),
    lipShade: 0.62, sideTop: 1.05, sideBottom: 0.78, tufts: '#3cc832',
  },
};
// Version 1 (3D Land-like): warm golden earth, many thin near-level bands of close tone, soft edges, fine horizontal streaks,
// broad darker stretches. Tiles both ways at K.texM metres.
function sideV1() {
  return canvas(256, 1024, (g, S, SH) => {
    const R = rng(21); g.fillStyle = '#d69a3c'; g.fillRect(0, 0, S, SH);
    const tones = ['#dca444', '#cf9238', '#d99f40', '#c98c36', '#e0aa4a', '#d3963a', '#d7a046', '#cb8f37'];
    let y = 0; const bands = []; while (y < SH) { const hh = 7 + R() * 16; bands.push([y, hh]); y += hh; } const sc = SH / y;
    let prev = -1; for (const [y0, hh] of bands) { let c; do { c = (R() * tones.length) | 0; } while (c === prev); prev = c; const Y = y0 * sc, H = hh * sc, ph = R() * 6.28, amp = 0.6 + R() * 1.2;
      g.fillStyle = tones[c]; g.beginPath(); g.moveTo(0, Y + H + 2); for (let x = 0; x <= S; x += 4) g.lineTo(x, Y + Math.sin(x / S * 6.2832 + ph) * amp); g.lineTo(S, Y + H + 2); g.closePath(); g.fill(); }
    // fine horizontal streaks
    for (let i = 0; i < 1040; i++) { const x = R() * S, yy = R() * SH, l = 20 + R() * 70; g.strokeStyle = R() < 0.5 ? 'rgba(255,220,140,0.10)' : 'rgba(120,70,20,0.10)'; g.lineWidth = 1; for (const ox of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, yy); g.lineTo(x + ox + l, yy + (R() - 0.5)); g.stroke(); } }
    // soften band edges (tile-aware)
    const big = canvas(S * 3, SH * 3, (h) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h.drawImage(g.canvas, a * S, b * SH); });
    g.filter = 'blur(1.2px)'; g.drawImage(big, S, SH, S, SH, 0, 0, S, SH); g.filter = 'none';
  });
}
// Version 2 (shape): quiet painting; the interest comes from chunky layers that step in and out in the model.
function sideV2() {
  return canvas(256, 256, (g, S) => {
    const R = rng(31); g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) { const x = R() * S, yy = R() * S, l = 30 + R() * 80; g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,120,90,0.10)'; g.lineWidth = 1.2; for (const ox of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, yy); g.lineTo(x + ox + l, yy); g.stroke(); } }
    const big = canvas(S * 3, S * 3, (h) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h.drawImage(g.canvas, a * S, b * S); });
    g.filter = 'blur(1px)'; g.drawImage(big, S, S, S, S, 0, 0, S, S); g.filter = 'none';
  });
}
const V2_LAYERS = [ // from the top of the earth down: [thickness m, inset m, colour]; repeats every 5.4 m. Few thick layers of uneven height,
  // close tones, steps deep and round enough that the shade under each reads as a soft band, not a hairline, with the pixel look on.
  [1.1, 0.0, '#c88c46'], [0.75, 0.11, '#d39b52'], [1.4, 0.03, '#bd8240'], [0.9, 0.13, '#cc934b'], [1.25, 0.05, '#c48843'],
];
// the order of the layers down a side: no fixed cycle (a tall block used to show the same five layers over and over), never the
// same layer twice in a row, and the same order on every block, so neighbouring blocks still line up from the lip down
const LAYER_SEQ = (() => { const R = rng(57), out = []; let prev = -1; for (let i = 0; i < 64; i++) { let k; do { k = (R() * V2_LAYERS.length) | 0; } while (k === prev); out.push((prev = k)); } out[0] = 0; if (out[1] === 0) out[1] = 1; return out; })();
const layerAt = (i) => (i < LAYER_SEQ.length ? LAYER_SEQ[i] : (i * 7 + ((i * i) >> 3)) % V2_LAYERS.length);
const sideMats = {};
const EARTH = { rotate: false, warm: [1.04, 1.0, 0.94], cool: [0.84, 0.8, 0.78], freq: [1 / 7, 1 / 1.6, 1 / 7] };
function sideMat(key, make, color) { if (sideMats[key + color]) return sideMats[key + color]; const m = terrainMaterial({ map: tex(make()), color: color || 0xffffff, ...EARTH }); m.emissive.set(0x3c2410); return (sideMats[key + color] = m); } // a little self-light: earth sides facing away from the sun stay warm, not muddy
const _sideTex = {}; const sideTex = (k, f) => _sideTex[k] || (_sideTex[k] = f());
const _tex = {};
function styleMats(name) {
  if (_tex[name]) return _tex[name];
  const st = STYLES[name];
  // broad variation: the approved warm/cool drift at its approved strength, ~2.5x larger, from world noise (never repeats, never scales with the block)
  const top = terrainMaterial({ map: tex(st.top()), rotate: true, warm: [1.2, 1.05, 0.95], cool: [0.84, 0.95, 1.05], freq: [1 / 2.5, 1, 1 / 2.5] });
  return (_tex[name] = { top, st });
}
// A rounded slab built as one profile swept around a rounded-rectangle outline.
// Outline: 4 corner arcs (centres inset by R) with no duplicate points; the straight edges are the quads between corners.
// Profile: a quarter-round bevel of radius b at the bottom and top, straight between. Fixed world sizes, any footprint.
// uv 'drape': the top's world xz, continued outward over the bevel and side (texture flows over the lip without a seam).
// uv 'wrap': u = distance around the outline (snapped so it closes on a whole tile), v = height (bands run round corners).
function roundedSlab(w, d, h, y0, R, b, uvMode, m, mV = m) {
  R = Math.max(0.02, Math.min(R, w / 2 - 0.001, d / 2 - 0.001)); b = Math.max(0.005, Math.min(b, R - 0.001, h / 2 - 0.001));
  const N = 8, K = 5, hx = w / 2 - R, hz = d / 2 - R, out = [];
  const corners = [[hx, hz, 0], [-hx, hz, Math.PI / 2], [-hx, -hz, Math.PI], [hx, -hz, Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) for (let i = 0; i <= N; i++) { const a = a0 + i / N * Math.PI / 2; out.push([cx, cz, Math.cos(a), Math.sin(a)]); }
  const P = out.length;
  // distance around the outline at offset R (the block's own edge), closed perimeter snapped to whole tiles
  const s = [0]; for (let i = 1; i <= P; i++) { const p = out[i - 1], q = out[i % P]; s.push(s[i - 1] + Math.hypot(q[0] + q[2] * R - p[0] - p[2] * R, q[1] + q[3] * R - p[1] - p[3] * R)); }
  const per = s[P], snap = Math.max(1, Math.round(per / m)) / per;
  // profile rings, bottom to top: [inset e, y, cos phi, sin phi, distance down from the top edge]
  const rings = [], topArc = b * Math.PI / 2, sideH = h - 2 * b;
  for (let i = 0; i <= K; i++) { const f = -Math.PI / 2 + i / K * Math.PI / 2; rings.push([b - b * Math.cos(f), y0 + b + b * Math.sin(f), Math.cos(f), Math.sin(f), topArc + sideH + b * (-f)]); }
  for (const yy of [0.5, 0.25]) if (sideH > yy + 0.05) rings.push([0, y0 + h - b - yy, 1, 0, topArc + yy]); // extra rings near the top of the side, for the soft shade under the lip
  for (let i = 0; i <= K; i++) { const f = i / K * Math.PI / 2; rings.push([b - b * Math.cos(f), y0 + h - b + b * Math.sin(f), Math.cos(f), Math.sin(f), b * (Math.PI / 2 - f)]); }
  const pos = [], nor = [], uv = [], idx = [];
  const put = (x, y, z, nx, ny, nz, u, v) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, v); return pos.length / 3 - 1; };
  const ringStart = [];
  for (const [e, y, c, sn, t] of rings) {
    ringStart.push(pos.length / 3);
    for (let i = 0; i <= P; i++) { // P+1: the wrap column repeats the first point with u = whole tiles (no seam)
      const [cx, cz, dx, dz] = out[i % P], r = R - e, x = cx + dx * r, z = cz + dz * r;
      let u, v;
      if (uvMode === 'drape') { const k = R - b + t; u = (cx + dx * k) / m; v = (cz + dz * k) / m; }
      else { u = s[i] * snap; v = y / mV; }
      put(x, y, z, dx * c, sn, dz * c, u, v);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < P; i++) {
    const a = ringStart[r] + i, b2 = a + 1, c2 = ringStart[r + 1] + i, d2 = c2 + 1; idx.push(a, c2, b2, b2, c2, d2);
  }
  // top and bottom: fans from the centre (the outline is convex), with their own vertices and flat world-xz UVs so a cap never
  // smears the side mapping across it. The bottom fan is its own material group (an underside look for the earth).
  const sideCount = idx.length;
  const fan = (ring, y, ny) => {
    const ctr = put(0, y, 0, 0, ny, 0, ny > 0 ? 0 : 0.37, ny > 0 ? 0 : 0.37), first = pos.length / 3;
    for (let i = 0; i < P; i++) { const j = (ringStart[ring] + i) * 3; put(pos[j], y, pos[j + 2], 0, ny, 0, ny > 0 ? pos[j] / m : 0.37, ny > 0 ? pos[j + 2] / m : 0.37); }
    for (let i = 0; i < P; i++) { const a = first + i, b2 = first + (i + 1) % P; if (ny > 0) idx.push(ctr, b2, a); else idx.push(ctr, a, b2); }
  };
  fan(rings.length - 1, y0 + h, 1); const topEnd = idx.length; fan(0, y0, -1);
  const g = new THREE.BufferGeometry(); g.addGroup(0, topEnd, 0); g.addGroup(topEnd, idx.length - topEnd, 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
function shade(g, fn) { const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = fn(p.getY(i), n.getY(i), p.getX(i), p.getZ(i)); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
// Build the visible model for a block whose collision box is w×h×d with its top at y = h (bottom at 0).
function buildBlock(w, h, d, style = 'grass', opts = {}) {
  if (!STYLES[style]) style = 'grass';
  const { top, st } = styleMats(style);
  const grp = new THREE.Group();
  const capT = Math.min(K.capT, h * 0.6), o = K.overhang;
  // grass cap: slightly larger than the box, flush with the top
  const cap = roundedSlab(w + 2 * o, d + 2 * o, capT, h - capT, K.capR + o, K.capBevel, 'drape', K.texM);
  shade(cap, (y, ny) => { const t = Math.min(1, Math.max(0, (ny + 1) / 1.6)); return st.lipShade + (1 - st.lipShade) * t * t * (3 - 2 * t); });
  grp.add(new THREE.Mesh(cap, [top, top]));
  // body: inside the box footprint, soft vertical edges, gradient darker toward the bottom
  const bodyH = h - capT + 0.02, lipY = h - capT, mode = opts.sides || 'v2';
  const shadeBody = (geo) => shade(geo, (y, ny, x, z) => {
    if (ny < -0.9) return 0.95 * st.sideBottom; const t = h > 0 ? y / lipY : 1, k = st.sideBottom + (st.sideTop - st.sideBottom) * Math.min(1, Math.max(0, t)), under = Math.min(1, Math.max(0, (lipY - y) / 0.5)); return k * (0.62 + 0.38 * under); });
  const sides = [];
  if (bodyH > 0.02 && mode === 'v1') {
    const body = roundedSlab(w, d, bodyH + 0.06, -0.06, K.bodyR, K.bodyBevel, 'wrap', K.texM * K.v1Scale, K.texM * 4 * K.v1Scale); shadeBody(body);
    const m = new THREE.Mesh(body, [sideMat('v1', () => sideTex('v1', sideV1)), sideMat('v1', () => sideTex('v1', sideV1))]); sides.push(m); grp.add(m);
  } else if (bodyH > 0.02) {
    // stacked layers at fixed world thickness measured down from the lip, each stepping in or out a little
    let top = bodyH, i = 0;
    while (top > -0.06) {
      const [th, inset, col] = V2_LAYERS[layerAt(i++)], bot = Math.max(-0.06, top - th), lh = top - bot + (i === 1 ? 0 : 0.002);
      const ins = Math.min(inset, w / 2 - 0.1, d / 2 - 0.1);
      const geo = roundedSlab(w - 2 * ins, d - 2 * ins, lh, bot, Math.max(0.05, K.bodyR - ins), Math.min(0.13, lh / 2 - 0.002), 'wrap', K.texM); shadeBody(geo);
      const m = new THREE.Mesh(geo, [sideMat('v2', () => sideTex('v2', sideV2), col), sideMat('v2', () => sideTex('v2', sideV2), col)]); sides.push(m); grp.add(m);
      top = bot;
    }
  }
  // the earth sides don't take the sun's shadow map (the lip's shadow there was ragged); the shade under the lip is painted in instead
  const sc = opts.scale || [1, 1, 1];
  // UVs here are already in world metres: mark them so the generic scale pass (terrain/index.js tileToScale) leaves them alone.
  // Without this it multiplied them by the part scale, so a taller or wider block got tighter bands and a smaller grass pattern.
  grp.traverse((m) => { if (!m.isMesh) return; m.geometry.userData.worldUV = true; m.castShadow = true; m.receiveShadow = !sides.includes(m);
    if (sc[0] !== 1 || sc[1] !== 1 || sc[2] !== 1) { const p = m.geometry.attributes.position, n = m.geometry.attributes.normal;
      for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) / sc[0], p.getY(i) / sc[1], p.getZ(i) / sc[2]); const nx = n.getX(i) * sc[0], ny = n.getY(i) * sc[1], nz = n.getZ(i) * sc[2], l = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / l, ny / l, nz / l); }
      m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); } });
  return grp;
}

export const TERRAIN_BLOCK = { K, STYLES };
export const SIDE_MODES = ['v1', 'v2'];
export function terrainBlockMesh(w, h, d, { style = 'grass', sides = 'v2', scale = [1, 1, 1] } = {}) { return buildBlock(w, h, d, style, { sides, scale }); }
