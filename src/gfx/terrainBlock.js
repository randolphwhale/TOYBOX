// Successor terrain block (approved 2026-12-22). The visible model of a resizable block: a grass cap that overhangs a little,
// with one rounded profile swept around a rounded-rectangle outline, over earth sides. Every detail is a fixed world size
// (corner radius, lip, bevels, texture scale), so resizing only stretches the flat middle. The collision box is unchanged.
// Design pages: /mnt/project-files/successor/style/terrain/ (terrain-block.html, grass-versions.html, sides-versions.html).
import * as THREE from 'three';
import { terrainMaterial, paletteShift } from './terrainMaterial.js';
import { bladesFor } from './grassBlades.js';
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
function sideMat(key, make, color, shift = null) {
  const id = key + color + (shift ? shift.key : ''); if (sideMats[id]) return sideMats[id];
  const m = terrainMaterial({ map: tex(make()), color: color || 0xffffff, ...EARTH, shift });
  m.emissive.set(0x3c2410);
  if (shift) { const y = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, k = y(m.emissive) / y(new THREE.Color(shift.design)); m.emissive.set(shift.picked).multiplyScalar(k); } // same share of self-light, in the picked colour
  return (sideMats[id] = m);
} // a little self-light: earth sides facing away from the sun stay warm, not muddy
const _sideTex = {}; const sideTex = (k, f) => _sideTex[k] || (_sideTex[k] = f());
const _tex = {};
function styleMats(name, shift = null) {
  const id = name + (shift ? shift.key : ''); if (_tex[id]) return _tex[id];
  const st = STYLES[name];
  // broad variation: the approved warm/cool drift at its approved strength, ~2.5x larger, from world noise (never repeats, never scales with the block)
  const top = terrainMaterial({ map: tex(sideTex('top:' + name, st.top)), rotate: true, warm: [1.2, 1.05, 0.95], cool: [0.84, 0.95, 1.05], freq: [1 / 2.5, 1, 1 / 2.5], sheen: 1, shift });
  // the same grass for a surface that turns corners (grass on several faces): made only when needed
  let wrap = null; const wrapped = () => (wrap ||= terrainMaterial({ map: top.map, rotate: true, warm: [1.2, 1.05, 0.95], cool: [0.84, 0.95, 1.05], freq: [1 / 2.5, 1, 1 / 2.5], sheen: 1, shift, tri: K.texM }));
  let round = null; const ball = () => (round ||= terrainMaterial({ map: top.map, warm: [1.2, 1.05, 0.95], cool: [0.84, 0.95, 1.05], freq: [1 / 2.5, 1 / 2.5, 1 / 2.5], sheen: 1, shift, tri: K.texM, ball: true })); // and for a ball (terrainBall.js)
  return (_tex[id] = { top, st, wrapped, ball, shift });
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
// Design colours the maker's palette is measured from: a picked colour shifts the whole painted look by the same hue / saturation /
// lightness step, so every subtle variation keeps its difference. Unset = exactly as designed.
export const EARTH_DESIGN = { v1: '#d69a3c', v2: '#c88c46' };
export const GRASS_DESIGN = GRASS.base;
export const GRASS_FACES = ['top', 'bottom', 'front', 'back', 'right', 'left']; // opposite faces in pairs
const FACE = { top: [1, 1], bottom: [1, -1], front: [2, 1], back: [2, -1], right: [0, 1], left: [0, -1] }; // [axis, sign]
export function grassFacesOf(v) { const a = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : ['top']; return GRASS_FACES.filter((f) => a.includes(f)); }

// Build the visible model for a block whose collision box is w×h×d with its top at y = h (bottom at 0).
function buildBlock(w, h, d, style = 'grass', opts = {}) {
  if (!STYLES[style]) style = 'grass';
  const mode = opts.sides === 'v1' ? 'v1' : 'v2', pal = opts.palette || {};
  const gShift = paletteShift(GRASS_DESIGN, pal.grass), eShift = paletteShift(EARTH_DESIGN[mode], pal.earth);
  const { top, st, wrapped } = styleMats(style, gShift);
  const faces = opts.grass === undefined ? ['top'] : grassFacesOf(opts.grass);
  const topOnly = faces.length === 1 && faces[0] === 'top';
  const grp = new THREE.Group(), sides = [];
  const v1Mat = () => sideMat('v1', () => sideTex('v1', sideV1), undefined, eShift);
  const v2Mat = (col) => sideMat('v2', () => sideTex('v2', sideV2), col, eShift);
  if (topOnly) {
    const capT = Math.min(K.capT, h * 0.6), o = K.overhang;
    // grass cap: slightly larger than the box, flush with the top
    const cap = roundedSlab(w + 2 * o, d + 2 * o, capT, h - capT, K.capR + o, K.capBevel, 'drape', K.texM);
    shade(cap, (y, ny) => { const t = Math.min(1, Math.max(0, (ny + 1) / 1.6)); return st.lipShade + (1 - st.lipShade) * t * t * (3 - 2 * t); });
    grp.add(new THREE.Mesh(cap, [top, top]));
    // body: inside the box footprint, soft vertical edges, gradient darker toward the bottom
    const bodyH = h - capT + 0.02, lipY = h - capT;
    const shadeBody = (geo) => shade(geo, (y, ny, x, z) => {
      if (ny < -0.9) return 0.95 * st.sideBottom; const t = h > 0 ? y / lipY : 1, k = st.sideBottom + (st.sideTop - st.sideBottom) * Math.min(1, Math.max(0, t)), under = Math.min(1, Math.max(0, (lipY - y) / 0.5)); return k * (0.62 + 0.38 * under); });
    if (bodyH > 0.02 && mode === 'v1') {
      const body = roundedSlab(w, d, bodyH + 0.06, -0.06, K.bodyR, K.bodyBevel, 'wrap', K.texM * K.v1Scale, K.texM * 4 * K.v1Scale); shadeBody(body);
      const m = new THREE.Mesh(body, [v1Mat(), v1Mat()]); sides.push(m); grp.add(m);
    } else if (bodyH > 0.02) {
      // stacked layers at fixed world thickness measured down from the lip, each stepping in or out a little
      let top = bodyH, i = 0;
      while (top > -0.06) {
        const [th, inset, col] = V2_LAYERS[layerAt(i++)], bot = Math.max(-0.06, top - th), lh = top - bot + (i === 1 ? 0 : 0.002);
        const ins = Math.min(inset, w / 2 - 0.1, d / 2 - 0.1);
        const geo = roundedSlab(w - 2 * ins, d - 2 * ins, lh, bot, Math.max(0.05, K.bodyR - ins), Math.min(0.13, lh / 2 - 0.002), 'wrap', K.texM); shadeBody(geo);
        const m = new THREE.Mesh(geo, [v2Mat(col), v2Mat(col)]); sides.push(m); grp.add(m);
        top = bot;
      }
    }
  } else buildFaces(grp, sides, w, h, d, faces, mode, st, wrapped, v1Mat, v2Mat, opts.crisp ? 0.02 : undefined);
  // the earth sides don't take the sun's shadow map (the lip's shadow there was ragged); the shade under the lip is painted in instead
  const sc = opts.scale || [1, 1, 1];
  // UVs here are already in world metres: mark them so the generic scale pass (terrain/index.js tileToScale) leaves them alone.
  // Without this it multiplied them by the part scale, so a taller or wider block got tighter bands and a smaller grass pattern.
  grp.traverse((m) => { if (!m.isMesh) return; m.geometry.userData.worldUV = true; m.castShadow = true; m.receiveShadow = !sides.includes(m) || !faces.includes('top'); // an earth top still catches shadows
    if (sc[0] !== 1 || sc[1] !== 1 || sc[2] !== 1) { const p = m.geometry.attributes.position, n = m.geometry.attributes.normal;
      for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) / sc[0], p.getY(i) / sc[1], p.getZ(i) / sc[2]); const nx = n.getX(i) * sc[0], ny = n.getY(i) * sc[1], nz = n.getZ(i) * sc[2], l = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / l, ny / l, nz / l); }
      m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); } });
  // the occasional blade of grass, on every grass face (added last: it brings its own scaling)
  const blades = bladesFor(faces.map((f) => { const [a, sg] = FACE[f], [p, q] = [[2, 1], [0, 2], [0, 1]][a], e = (k) => [0, 1, 2].map((i) => +(i === k)), ext = [w, h, d], o = [-w / 2, 0, -d / 2]; if (sg > 0) o[a] += ext[a]; return { origin: o, u: e(p), v: e(q), n: e(a).map((x) => x * sg), w: ext[p], h: ext[q] }; }), { grass: styleMats(style, gShift), seed: opts.seed, scale: sc, max: opts.tufts ?? 700 });
  if (blades) grp.add(blades);
  return grp;
}

// Grass on any set of faces, as ONE smooth surface. Each grass face is a rounded slab like the top cap (same thickness, lip and
// bevel); the slabs are joined as a distance field and meshed once, so where two grass faces meet they share one rounded edge:
// no seams, no overlapping surfaces, no gaps. Towards an earth face the slab keeps its overhanging lip; towards another grass face
// it ends flush. Over an earth TOP the rim stays low (you walk there). Every size is fixed in metres.
function grassSkin(lo, hi, faces, thick, st, bevel = K.capBevel) {
  const has = new Set(faces), o = K.overhang, low = 0.04;
  const name = (axis, sign) => GRASS_FACES.find((f) => FACE[f][0] === axis && FACE[f][1] === sign);
  const minT = Math.min(...faces.map((f) => thick[f])), b = Math.max(0.01, Math.min(bevel, minT / 2 - 0.004));
  const slabs = faces.map((f) => {
    const [a, sg] = FACE[f], t = thick[f], [p, q] = [0, 1, 2].filter((x) => x !== a);
    const end = (ax, s) => (has.has(name(ax, s)) ? 0 : name(ax, s) === 'top' ? low : o);
    const e = { p: [end(p, -1), end(p, 1)], q: [end(q, -1), end(q, 1)] };
    const box = { a, p, q, c: sg > 0 ? hi[a] - t / 2 : lo[a] + t / 2, t: t / 2,
      p0: lo[p] - e.p[0], p1: hi[p] + e.p[1], q0: lo[q] - e.q[0], q1: hi[q] + e.q[1], r: [] };
    const rMax = Math.min(box.p1 - box.p0, box.q1 - box.q0) / 2 - 0.002;
    for (const i of [0, 1]) for (const k of [0, 1]) box.r[i * 2 + k] = Math.max(b, Math.min(rMax, e.p[i] && e.q[k] ? K.capR + Math.min(e.p[i], e.q[k]) : b)); // corner shared with another grass face: just the bevel
    return box;
  });
  const P = [0, 0, 0];
  const sdf = (x, y, z) => {
    P[0] = x; P[1] = y; P[2] = z; let best = 1e9;
    for (const s of slabs) {
      const u = P[s.p] - (s.p0 + s.p1) / 2, v = P[s.q] - (s.q0 + s.q1) / 2, r = s.r[(u > 0 ? 2 : 0) + (v > 0 ? 1 : 0)];
      const dx = Math.abs(u) - (s.p1 - s.p0) / 2 + r, dy = Math.abs(v) - (s.q1 - s.q0) / 2 + r;
      const flat = Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - r + b, deep = Math.abs(P[s.a] - s.c) - s.t + b;
      const d = Math.min(Math.max(flat, deep), 0) + Math.hypot(Math.max(flat, 0), Math.max(deep, 0)) - b; if (d < best) best = d;
    }
    return best;
  };
  // grid lines: fine near both ends of each axis (where the rounding is), one long cell between them
  const axis = (a) => {
    const step = 0.065, from = lo[a] - o - step * 1.6, to = hi[a] + o + step * 1.6, zone = o + K.capT + 0.2, out = [];
    const n = Math.ceil(zone / step);
    if (to - from < 2 * zone + step) { const m = Math.ceil((to - from) / step); for (let i = 0; i <= m; i++) out.push(from + (to - from) * i / m); }
    else { for (let i = 0; i <= n; i++) out.push(from + zone * i / n); for (let i = n; i >= 0; i--) out.push(to - zone * i / n); }
    return out;
  };
  const X = axis(0), Y = axis(1), Z = axis(2), nx = X.length, ny = Y.length, nz = Z.length;
  const F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = sdf(X[i], Y[j], Z[k]);
  // surface nets: one vertex per cell the surface passes through, then settled exactly onto the surface
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], col = [], idx = [];
  const grad = (x, y, z) => { const h = 0.004, gx = sdf(x + h, y, z) - sdf(x - h, y, z), gy = sdf(x, y + h, z) - sdf(x, y - h, z), gz = sdf(x, y, z + h) - sdf(x, y, z - h), l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
  const dirs = faces.map((f) => FACE[f]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const edge = (i0, j0, k0, i1, j1, k1) => { const a = F[at(i0, j0, k0)], c = F[at(i1, j1, k1)]; if ((a < 0) === (c < 0)) return; const t = a / (a - c); sx += X[i0] + (X[i1] - X[i0]) * t; sy += Y[j0] + (Y[j1] - Y[j0]) * t; sz += Z[k0] + (Z[k1] - Z[k0]) * t; n++; };
    for (const u of [0, 1]) for (const v of [0, 1]) { edge(i, j + u, k + v, i + 1, j + u, k + v); edge(i + u, j, k + v, i + u, j + 1, k + v); edge(i + u, j + v, k, i + u, j + v, k + 1); }
    if (!n) continue;
    let x = sx / n, y = sy / n, z = sz / n, g;
    for (let it = 0; it < 3; it++) { g = grad(x, y, z); const d = sdf(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    g = grad(x, y, z); cell[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(...g);
    // the top cap's own shading, measured from the nearest-facing grass side: full on the face, darker round and under the lip
    let up = -1; for (const [a, sg] of dirs) up = Math.max(up, g[a] * sg);
    const t = Math.min(1, Math.max(0, (up + 1) / 1.6)), c = st.lipShade + (1 - st.lipShade) * t * t * (3 - 2 * t); col.push(c, c, c);
  }
  const quad = (a, b2, c, d, flip) => { if (a < 0 || b2 < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b2, a, d, c); else idx.push(a, b2, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = F[at(i, j, k)] < 0;
    if (s0 !== F[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !s0);
    if (s0 !== F[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !s0);
    if (s0 !== F[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !s0);
  }
  const g = new THREE.BufferGeometry(), f3 = (a) => new THREE.Float32BufferAttribute(a, 3), uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / K.texM, pos[i + 2] / K.texM);
  g.setAttribute('position', f3(pos)); g.setAttribute('normal', f3(nor)); g.setAttribute('color', f3(col)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('tbL', f3(pos)); g.setAttribute('tbN', f3(nor)); g.setIndex(idx); // metres and true normals, untouched by the part scale
  return g;
}

function buildFaces(grp, sides, w, h, d, faces, mode, st, wrapped, v1Mat, v2Mat, bevel) {
  const lo = [-w / 2, 0, -d / 2], hi = [w / 2, h, d / 2], ext = [w, h, d], has = new Set(faces);
  const opposite = (f) => GRASS_FACES[GRASS_FACES.indexOf(f) ^ 1];
  const thick = {}; for (const f of faces) thick[f] = Math.min(K.capT, ext[FACE[f][0]] * (has.has(opposite(f)) ? 0.5 : 0.6));
  if (faces.length) grp.add(new THREE.Mesh(grassSkin(lo, hi, faces, thick, st, bevel), wrapped()));
  if (faces.length === 6) return; // no earth to see
  // earth body: under the top it tucks in as it does on a plain block; behind other grass faces it runs halfway into the grass,
  // so its own rounded edges stay hidden
  const b0 = [...lo], b1 = [...hi];
  for (const f of faces) { const [a, sg] = FACE[f], in_ = f === 'top' ? thick[f] - 0.02 : thick[f] / 2; if (sg > 0) b1[a] = hi[a] - in_; else b0[a] = lo[a] + in_; }
  if (!has.has('bottom')) b0[1] = -0.06;
  const bw = b1[0] - b0[0], bd = b1[2] - b0[2], cx = (b0[0] + b1[0]) / 2, cz = (b0[2] + b1[2]) / 2;
  if (bw < 0.05 || bd < 0.05 || b1[1] - b0[1] < 0.02) return;
  const lipY = has.has('top') ? h - thick.top : h;
  const shadeBody = (geo) => shade(geo, (y, ny) => {
    if (ny < -0.9) return 0.95 * st.sideBottom; const t = y / lipY, k = st.sideBottom + (st.sideTop - st.sideBottom) * Math.min(1, Math.max(0, t));
    return has.has('top') ? k * (0.62 + 0.38 * Math.min(1, Math.max(0, (lipY - y) / 0.5))) : k; });
  const add = (geo, mats) => { shadeBody(geo); geo.translate(cx, 0, cz); const m = new THREE.Mesh(geo, mats); sides.push(m); grp.add(m); };
  if (mode === 'v1') { add(roundedSlab(bw, bd, b1[1] - b0[1], b0[1], K.bodyR, K.bodyBevel, 'wrap', K.texM * K.v1Scale, K.texM * 4 * K.v1Scale), [v1Mat(), v1Mat()]); return; }
  let topY = b1[1], i = 0;
  while (topY > b0[1] + 0.001) {
    const [th, inset, col] = V2_LAYERS[layerAt(i++)], bot = Math.max(b0[1], topY - th), lh = topY - bot + (i === 1 ? 0 : 0.002);
    const ins = Math.max(0, Math.min(inset, bw / 2 - 0.1, bd / 2 - 0.1));
    add(roundedSlab(bw - 2 * ins, bd - 2 * ins, lh, bot, Math.max(0.05, K.bodyR - ins), Math.min(0.13, lh / 2 - 0.002), 'wrap', K.texM), [v2Mat(col), v2Mat(col)]);
    topY = bot;
  }
}

export const TERRAIN_BLOCK = { K, STYLES };
// a style's grass materials, for other pieces made of the same ground: { top, wrapped(), ball(), shift }
export const terrainGrass = (palette, style = 'grass') => styleMats(STYLES[style] ? style : 'grass', paletteShift(GRASS_DESIGN, palette?.grass));
export const SIDE_MODES = ['v1', 'v2'];
export function terrainBlockMesh(w, h, d, { style = 'grass', sides = 'v2', scale = [1, 1, 1], palette, grass, seed = 0, tufts, crisp = false } = {}) { return buildBlock(w, h, d, style, { sides, scale, palette, grass, seed, tufts, crisp }); }  // tufts: most tufts of grass blades (a run of sections shares one block's worth)
