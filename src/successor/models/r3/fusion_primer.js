// The Fusion Primer Pad: a low five-cornered dais of carved stone, the floor-level sibling of the Fusion Tome. Five stone blocks hold one
// coloured gem each, one for every spell in the deck. Glowing lines run from the gems to a raised plate with a bright rim, inlaid with the
// Tome's own sign: a flame and a drop running into one stone. Five small spell scrolls circle above it and turn towards the camera. Step on:
// the scrolls make way, the plate sinks, light runs in, and they fly into Pip.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { scroll } from './_spells_scroll.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

export const COLORS = { stone: '#9a8fae', gold: '#f2b233', gem: '#b05cff', fire: '#ff5a26', water: '#2b86f5' };
// school and type come from SPELL_META in systems/spells.js; the colour is the gem in the pad, matched to the picture on the scroll
export const SPELLS = {
  fireball: ['ember', 'bolt', '#ff5a1c'], ice_bolt: ['rime', 'bolt', '#8fe6ff'], bubble_trap: ['tide', 'charm', '#2f86ff'], gust: ['tempest', 'bolt', '#4fd6a0'], chain_lightning: ['tempest', 'bolt', '#ffd21f'],
  quake: ['grove', 'zone', '#b5713a'], star_rain: ['dawn', 'zone', '#ffd21f'], heal: ['dawn', 'ward', '#ff4f74'], time_slow: ['clockwork', 'charm', '#27b7a0'], levitate: ['clockwork', 'move', '#f4f0ff'],
  blink: ['dusk', 'move', '#8a48e0'], summon_sprite: ['dawn', 'summon', '#ffd21f'], shield_bubble: ['dawn', 'ward', '#7ccdf8'], treasure_magnet: ['clockwork', 'trick', '#f03a3a'], sparkle_nova: ['dawn', 'bolt', '#ff62c4'],
};
// same ids and order as PRIMER_PRESETS in franchises/_base/w6_fusion.js
export const PRESETS = {
  elements: { label: 'Elements', spells: ['fireball', 'ice_bolt', 'bubble_trap', 'gust', 'chain_lightning'] }, wild: { label: 'Wild Magic', spells: ['quake', 'star_rain', 'heal', 'time_slow', 'levitate'] },
  trickster: { label: 'Trickster', spells: ['blink', 'summon_sprite', 'shield_bubble', 'treasure_magnet', 'sparkle_nova'] }, guardian: { label: 'Guardian', spells: ['fireball', 'quake', 'shield_bubble', 'heal', 'time_slow'] },
};
// Places round the pad: the deck keeps its order, but scrolls of one colour (one school) are kept apart. Three of a colour (Trickster) leave one pair.
const perms = (l) => (l.length < 2 ? [l] : l.flatMap((q, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((k) => [q, ...k])));
export function ringOrder(list) { const school = (id) => (SPELLS[id] || ['clockwork'])[0], cost = (l) => l.filter((q, i) => school(q) === school(l[(i + 1) % l.length])).length; return perms(list.slice(1)).map((l) => [list[0], ...l]).reduce((a, b) => (cost(b) < cost(a) ? b : a)); }

// ---------- colour helpers, as in fusion_tome.js: every shade is worked out from a main colour
const C3 = (c) => new THREE.Color(c), toward = (c, d, k) => '#' + C3(c).lerp(C3(d), k).getHexString();
const dark = (c, k = 0.5, hue = '#2a0a3c') => toward(c, hue, k), lite = (c, k = 0.5, hue = '#fff2c8') => toward(c, hue, k);
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

// ---------- polygon soup: { p, uv, brightness, light } per corner; normals from K.crease, so narrow bevels stay crisp
const normalOf = (q) => { const a = V3(...q[0]), n = V3(...q[1]).sub(a).cross(V3(...q[2]).sub(a)); return n.normalize().toArray(); };
class Soup {
  constructor() { this.P = []; this.T = []; this.C = []; this.A = []; }
  face(pts, uvs, c = 1, at = 9) { for (let i = 1; i < pts.length - 1; i++) for (const k of [0, i, i + 1]) { this.P.push(...pts[k]); this.T.push(...uvs[k]); const q = Array.isArray(c) ? c[k] : c; this.C.push(q, q, q); this.A.push(Array.isArray(at) ? at[k] : at); } return this; }
  // N = roughly where the face looks; the corners are put in the right order for it
  put(q, N, uv, c = 1, at = 9) { const m = normalOf(q); if (m[0] * N[0] + m[1] * N[1] + m[2] * N[2] < 0) { q = [...q].reverse(); if (Array.isArray(c)) c = [...c].reverse(); if (Array.isArray(at)) at = [...at].reverse(); } return this.face(q, q.map(uv), c, at); }
  done(deg = 40) { const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(this.P, 3)); g.setAttribute('uv', F(this.T, 2)); g.setAttribute('color', F(this.C, 3)); g.setAttribute('aAt', F(this.A, 1)); g.setAttribute('normal', F(new Float32Array(this.P.length), 3)); return K.crease(g, deg); }
}

// ---------- measures. Angle 0 = +Z (the front); block i is centred on the corner BA[i]; a flat side faces the front
const N5 = 5, SIDE = 1.02, CUT = 0.18, TOP = 0.13, PLATE = 0.6, PTOP = 0.2, GAP = 0.665, GEM_R = 0.915, DIP = 0.052;
const BA = [0, 1, 2, 3, 4].map((i) => (i + 0.5) * TAU / 5), HALF = TAU / 10, CIRC = SIDE / Math.cos(HALF);
const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];

// ---------- the stone sheet, 256 x 256: top of a block (seen from above, outer edge up), its side, and plain stone below
const SH = 256, PM = 200, CELL = { x: 128, y: 128, r0: 0.53 }, BAND = [0, 134, 256, 30], PLAIN = 168; // PM = pixels a metre on the block tops
const topUV = (a0) => ([x, , z]) => { const c = Math.cos(a0), s = Math.sin(a0), u = x * c - z * s, r = x * s + z * c; return [clamp(CELL.x + u * PM, 1, 255) / SH, 1 - clamp(CELL.y - (r - CELL.r0) * PM, 1, 131) / SH]; };
const plainUV = ([x, y, z]) => [clamp(0.5 + (x + z) * 0.36, 0.01, 0.99), 1 - clamp(PLAIN + 44 + (z - x) * 26 - y * 60, PLAIN + 2, 254) / SH];
const outline = (d = 0) => { // block outline in its own frame [sideways, outward]: ends on the pentagon's sides, corner cut off, inner edge an arc
  const c = Math.cos(HALF), s = Math.sin(HALF), e = 0.006, on = (t, k) => [k * (s * SIDE - c * t), c * SIDE + s * t], half = SIDE * Math.tan(HALF) - CUT, L = [];
  L.push(on(e, -1), on(half, -1), on(half, 1), on(e, 1)); const a1 = HALF - (e + 0.001) / GAP; for (let i = 0; i <= 8; i++) { const a = mix(a1, -a1, i / 8); L.push([Math.sin(a) * GAP, Math.cos(a) * GAP]); } return inset(L, d);
};
function inset(L, d) { if (!d) return L; const n = L.length; return L.map((p, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n], e = (q, r) => { const x = r[0] - q[0], y = r[1] - q[1], l = Math.hypot(x, y); return [y / l, -x / l]; }, m = e(a, p), k = e(p, b), x = m[0] + k[0], y = m[1] + k[1], q = 2 / (x * x + y * y); return [p[0] + x * q * d, p[1] + y * q * d]; }); }
const trace = (g, L, close = true) => { g.beginPath(); L.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); if (close) g.closePath(); };
function chip(g, x, y, a, q, D, L, k = 1) { const pts = [[-1, -0.3], [-0.2, -0.55], [0.9, -0.35], [1, 0.1], [0.3, 0.5], [-0.6, 0.4]].map(([u, v], i) => { const w = 0.85 + 0.3 * Math.sin(q * 5 + i * 2.3); return [x + a * u * w, y + a * 0.62 * v * w]; }); K.poly(g, pts.map(([u, v]) => [u + 0.6 * k, v + 1.5 * k]), K.hex(L, 0.85)); K.poly(g, pts, K.hex(D, 0.55)); }
const slab = (c) => toward(c, '#3a1a92', 0.77); // the blocks: the Tome's stone, deeper. Its own pale lilac stays on the cut edges
const stoneTex = (c) => once('stone' + c, () => K.paint(SH, SH, (g) => {
  const r = K.rng(5), b = slab(c), D = dark(b, 0.62, '#1f0d4c'), L = lite(c, 0.12, '#fbeeff'); g.fillStyle = c; g.fillRect(0, 0, SH, SH); g.fillStyle = b; g.fillRect(0, 0, SH, PLAIN - 2);
  for (let i = 0; i < 40; i++) K.blob(g, r() * SH, r() * SH, 20 + r() * 34, i % 2 ? D : L, 0.13);
  // the top of a block
  g.save(); g.beginPath(); g.rect(0, 0, SH, 132); g.clip(); g.translate(CELL.x, CELL.y); g.scale(PM, -PM); g.translate(0, -CELL.r0); g.lineJoin = 'round';
  for (const [w, a] of [[0.16, 0.1], [0.09, 0.14], [0.045, 0.2]]) { trace(g, outline(0.01)); g.strokeStyle = K.hex(D, a); g.lineWidth = w; g.stroke(); } // shade creeping in from the edge
  for (const [w, col, a, d] of [[0.014, L, 0.26, 0.03], [0.02, D, 0.85, 0.05], [0.012, L, 0.34, 0.066]]) { trace(g, outline(d)); g.strokeStyle = K.hex(col, a); g.lineWidth = w; g.stroke(); } // lit edge, then a cut groove
  for (const [rr, a] of [[0.235, 0.14], [0.2, 0.22], [0.178, 0.35]]) K.oval(g, 0, GEM_R, rr, rr, K.hex(D, a)); // hollow round the gem
  g.lineCap = 'butt'; for (const [w, col, a] of [[0.13, D, 0.18], [0.096, D, 0.7]]) K.line(g, [[0, 0.5], [0, GEM_R]], K.hex(col, a), w); for (const s of [-1, 1]) K.line(g, [[s * 0.053, 0.5], [s * 0.053, GEM_R - 0.17]], K.hex(L, 0.4), 0.011);
  g.restore(); for (const q of [[38, 62, 6, 0.6], [206, 84, 7, 2.1], [170, 18, 6, 1.1]]) chip(g, ...q, D, L);
  // the side: lit under the edge, one chiselled line all the way round, and dark where it meets the grass
  { const [x, y, w, h] = BAND, q = g.createLinearGradient(0, y, 0, y + h); g.save(); g.beginPath(); g.rect(x, y - 1, w, h + 2); g.clip(); q.addColorStop(0, K.hex(L, 0.34)); q.addColorStop(0.3, K.hex(L, 0.06)); q.addColorStop(0.5, K.hex(D, 0.12)); q.addColorStop(0.78, K.hex(D, 0.5)); q.addColorStop(1, K.hex('#150a38', 0.86)); g.fillStyle = q; g.fillRect(x, y - 1, w, h + 2);
    g.fillStyle = K.hex(D, 0.9); g.fillRect(x, y + 10, w, 3); g.fillStyle = K.hex(L, 0.42); g.fillRect(x, y + 13, w, 1.8); g.restore(); }
  for (const q of [[60, 196, 7, 0.4], [180, 222, 7, 1.7]]) chip(g, ...q, D, L);
}));

// ---------- the plate: a bright rim, calm stone inside it, and the sign: a flame and a drop running into one violet stone
const RIM = 0.482, JOIN = [0, 0.2], GR = 0.14; // the inner edge of the rim; the joined stone and its radius. x right, y toward the front
const FLAME = [[0.01, 0.24], [-0.32, 0.19, -0.44, 0, -0.39, -0.185], [-0.375, -0.255, -0.42, -0.31], [-0.33, -0.31, -0.285, -0.255], [-0.27, -0.345, -0.315, -0.425], [-0.17, -0.385, -0.135, -0.245], [-0.1, -0.275, -0.105, -0.33], [-0.015, -0.23, -0.035, -0.07], [-0.025, 0.05, 0.01, 0.1]];
const DROP = [[-0.01, 0.24], [0.28, 0.21, 0.425, 0.05, 0.405, -0.13], [0.385, -0.27, 0.2, -0.435], [0.045, -0.27, 0.04, -0.12], [0.035, 0.03, -0.01, 0.1]];
const about = (P, [x, y], k, dx = 0, dy = 0) => P.map((q) => q.map((v, i) => (i % 2 ? y + (v - y) * k + dy : x + (v - x) * k + dx)));
const PC = 256, PK = 124 / PLATE, plateUV = ([x, , z]) => [0.5 + x * PK / PC, 0.5 - z * PK / PC];
const plateTex = (c) => once('plate' + JSON.stringify(c), () => K.paint(PC, PC, (g) => {
  const cream = lite(c.gold, 0.66, '#fff3d6'), s = toward(c.stone, '#5a3cae', 0.66), D = dark(slab(c.stone), 0.6, '#1f0d4c'), L = lite(c.stone, 0.3, '#fbeeff'), r = K.rng(11); g.fillStyle = cream; g.fillRect(0, 0, PC, PC);
  g.translate(PC / 2, PC / 2); g.scale(PK, PK); g.lineJoin = g.lineCap = 'round'; const ringAt = (q, w, col) => { g.beginPath(); g.arc(0, 0, q, 0, TAU); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }, disc = (q, f) => { g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fillStyle = f; g.fill(); };
  // the rim: one bright band, warmer towards its inner edge
  { const q = g.createRadialGradient(0, 0, RIM, 0, 0, 0.6); q.addColorStop(0, toward(cream, c.gold, 0.75)); q.addColorStop(0.24, toward(cream, c.gold, 0.22)); q.addColorStop(0.5, cream); q.addColorStop(1, lite(cream, 0.4, '#fffdf0')); disc(0.62, q); }
  disc(RIM, D); disc(RIM - 0.018, s); g.save(); g.beginPath(); g.arc(0, 0, RIM - 0.018, 0, TAU); g.clip(); for (let i = 0; i < 16; i++) K.blob(g, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, 0.14 + r() * 0.16, i % 2 ? D : L, 0.09);
  { const q = g.createRadialGradient(0.01, 0.02, 0.28, 0, 0, RIM); q.addColorStop(0, K.hex(D, 0)); q.addColorStop(0.7, K.hex(D, 0.14)); q.addColorStop(1, K.hex(D, 0.6)); disc(RIM, q); } g.restore();
  // the sign. Each stream: a dark cut, a thin cream line, its colour running to violet at the stone, and one light patch inside
  g.translate(0, 0.02); g.scale(0.9, 0.9); const both = [[FLAME, c.fire, [[-0.22, 0.0], 0.52, 0.0, 0.05], toward(c.fire, '#ffd23c', 0.72)], [DROP, c.water, [[0.23, -0.02], 0.5, -0.035, 0.0], lite(c.water, 0.42, '#c8f4ff')]];
  for (const [w, col] of [[0.075, D], [0.034, cream]]) for (const [P] of both) { K.poly(g, P); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  for (const [P, col, [at, k, dx, dy], hi] of both) { const q = g.createLinearGradient(0, -0.05, 0, JOIN[1]); q.addColorStop(0, col); q.addColorStop(1, toward(col, c.gem, 0.75)); K.poly(g, P, q); g.save(); K.poly(g, P); g.clip(); K.poly(g, about(P, at, k, dx, dy), hi); g.restore(); }
  // the joined stone, cut with eight sides
  const R = GR, P = (i, q) => [Math.sin((i + 0.5) * TAU / 8) * q, JOIN[1] - Math.cos((i + 0.5) * TAU / 8) * q], oct = (q) => Array.from({ length: 8 }, (_, i) => P(i, q)); K.poly(g, oct(R + 0.05), D); K.poly(g, oct(R + 0.034), cream); K.poly(g, oct(R + 0.006), dark(c.gem, 0.5));
  for (let i = 0; i < 8; i++) { const l = -Math.cos((i + 1.6) * TAU / 8); K.poly(g, [P(i, R), P(i + 1, R), P(i + 1, R * 0.56), P(i, R * 0.56)], l < 0 ? lite(c.gem, 0.15 - l * 0.45, '#ffe0ff') : dark(c.gem, l * 0.42, '#3a10a0')); } K.poly(g, oct(R * 0.56), lite(c.gem, 0.5, '#ffd8ff')); K.poly(g, [P(4, R * 0.56), P(5, R * 0.56), P(6, R * 0.56), P(7, R * 0.56)], lite(c.gem, 0.82, '#ffffff'));
}));

// ---------- the shapes
function blockGeo(i) { // one carved block. Its ends stop just short of the next one, so the joints are real
  const S = new Soup(), a0 = BA[i], co = Math.cos(a0), si = Math.sin(a0), W = (p, y) => [p[0] * co + p[1] * si, y, -p[0] * si + p[1] * co], uv = topUV(a0), b = 0.02;
  const lo = outline(0), hi = outline(b), n = lo.length;
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, d = [lo[k][0] - lo[j][0], lo[k][1] - lo[j][1]], l = Math.hypot(...d), N = W([-d[1] / l, d[0] / l], 0), out = j < 3, side = ([x, y, z]) => { const u = x * co - z * si; return [clamp(0.5 + u * 0.7, 0.01, 0.99), 1 - (BAND[1] + 1.5 + (1 - clamp(y / TOP, 0, 1)) * (BAND[3] - 3)) / SH]; };
    S.put([W(lo[j], 0), W(lo[k], 0), W(lo[k], TOP - b), W(lo[j], TOP - b)], N, side, out ? 1 : 0.62);
    S.put([W(lo[j], TOP - b), W(lo[k], TOP - b), W(hi[k], TOP), W(hi[j], TOP)], [N[0], 0.9, N[2]], plainUV, out ? 0.88 : 0.6);
  }
  for (const t of THREE.ShapeUtils.triangulateShape(hi.map((q) => new THREE.Vector2(...q)), [])) S.put(t.map((q) => W(hi[q], TOP)), [0, 1, 0], uv, 0.95);
  for (const t of THREE.ShapeUtils.triangulateShape(lo.map((q) => new THREE.Vector2(...q)), [])) S.put(t.map((q) => W(lo[q], 0)), [0, -1, 0], plainUV, 0.6);
  return S.done(28);
}
const disc = (prof, n, uv, { cap = false, bottom = false, at = null } = {}) => { const S = new Soup(), p = ([r, y], i) => polar((i + 0.5) / n * TAU, r, y), A = (q) => (at ? at(q[0]) : 9); for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const a = prof[j], b = prof[j + 1], N = normalOf([p(a, i), p(a, i + 1), p(b, i + 1)]); S.put([p(a, i), p(a, i + 1), p(b, i + 1), p(b, i)], N, uv, a[2] ?? 1, [A(a), A(a), A(b), A(b)]); }
  if (cap) { const q = prof.at(-1); for (let i = 0; i < n; i++) S.put([[0, q[1], 0], p(q, i), p(q, i + 1)], [0, 1, 0], uv, 1, [A([0]), A(q), A(q)]); } if (bottom) { const q = prof[0]; S.put(Array.from({ length: n }, (_, i) => p(q, i)), [0, -1, 0], uv, 0.6); } return S; };
const around = (g, i, r, y) => K.place(g, { p: polar(BA[i], r, y), r: [0, BA[i], 0] });
// aAt = when the light arrives, aKind = 0 glass, 1 metal, 2 glow. K.merge drops attributes it does not know, so they are carried over by hand
const fill = (g, name, v) => { g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
const setAt = (g, v) => fill(g, 'aAt', v), kind = (g, v) => fill(g, 'aKind', v);
const join = (l, names) => { const g = K.merge(l); for (const n of names) { const size = l[0].attributes[n].itemSize; g.setAttribute(n, new THREE.Float32BufferAttribute(l.flatMap((q) => [...q.attributes[n].array]), size)); } return g; };
const stoneGem = (c) => { // a wide flat gem with a table, set almost level with the stone
  const r = 0.128, L = [[r, 0], [r, 0.014], [r * 0.62, 0.036]].map(([x, y]) => new THREE.Vector2(x, y)), g = new THREE.LatheGeometry(L, 8).toNonIndexed(), top = new THREE.CircleGeometry(r * 0.62, 8).rotateX(-Math.PI / 2).translate(0, 0.036, 0).rotateY(-Math.PI / 2).toNonIndexed(), q = K.merge([g, top]).toNonIndexed(); q.computeVertexNormals();
  const A = C3(lite(c, 0.42, '#ffffff')), B = C3(c), D = C3(dark(c, 0.42)); let i = 0; return K.tint(q, (x, y, z, nx, ny, nz) => { const f = Math.floor(i++ / 3), t = ny > 0.9 ? 0.1 : clamp(-nx * 0.75 - nz * 0.55 + ((f >> 1) % 2 ? 0.12 : -0.12), -0.9, 0.9), o = B.clone().lerp(t > 0 ? A : D, Math.abs(t)); return [o.r, o.g, o.b]; });
};

// ---------- light that runs along the inlay. aAt = when it arrives (0 at the gems, 1 at the middle); wave = [head, strength]
function lit(m, U, { flash = 0.5, mask = false, tint = '#ffffff' } = {}) {
  const base = m.onBeforeCompile, tc = { value: C3(tint) }; m.onBeforeCompile = (s) => { base(s); s.uniforms.uWave = U; s.uniforms.uTint = tc;
    s.vertexShader = 'attribute float aAt; varying float vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = aAt;');
    s.fragmentShader = 'uniform vec2 uWave; uniform vec3 uTint; varying float vAt;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{ float q = uWave.x - vAt, w = smoothstep(0.0, 0.1, q) * uWave.y * (0.45 + 1.1 * exp(-5.0 * max(q - 0.1, 0.0)));
      ${mask ? 'float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); w *= smoothstep(0.8, 0.93, (hi - lo) / max(hi, 0.01));' : ''}
      outgoingLight += diffuseColor.rgb * w * 0.7 + uTint * w * ${flash.toFixed(2)}; }
      #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'primer' + mask + flash; return m;
}
// gold, glass and glowing inlay in one draw: aKind says which is which. uGlow = how bright the inlay burns
function jewels(U, glow) {
  const m = lit(K.mat('#ffffff', { finish: 'metal', vertexColors: true, spec: 0.6, sharp: 34, unique: true }), U, { flash: 0.28, tint: '#ffeaff' }), base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { base(s); s.uniforms.uGlow = glow; s.vertexShader = 'attribute float aKind; varying float vKind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKind = aKind;');
    s.fragmentShader = 'uniform float uGlow; varying float vKind;\n' + s.fragmentShader.replace(', kMetal);', ', step(0.5, vKind));').replace('0.3 * kF, kMetal)', '0.3 * kF, step(0.5, vKind))').replace('kTint * kSpec.x *', 'kTint * kSpec.x * mix(0.65, 1.0, step(0.5, vKind)) *').replace('kEnv * mix(', 'kEnv * mix(0.1, 1.0, step(0.5, vKind)) * mix(').replace('{ float q = uWave.x', '{ if (vKind > 1.5) outgoingLight = diffuseColor.rgb * uGlow; float q = uWave.x'); };
  m.customProgramCacheKey = () => 'primer-jewels'; return m;
}
const beamTex = () => once('beam', () => K.paint(8, 64, (g, w, h) => { const q = g.createLinearGradient(0, h, 0, 0); for (const [t, a] of [[0, 0.95], [0.12, 0.6], [0.45, 0.2], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = q; g.fillRect(0, 0, w, h); }));

// ---------- the five scrolls as one skinned mesh with one 512 px picture. They are the small scrolls of _spells_scroll.js; the parts of each
// one's own sheet that it wears are packed side by side: [from x, y, w, h, to x, y, w, h]
const AT = 512, PACK = (i) => [[0, 0, 160, 170, 2 + (i % 3) * 170, 2 + (i > 2) * 174, 160, 170], [164, 0, 92, 54, 2 + i * 100, 350, 92, 54], [168, 170, 86, 86, 2 + i * 100, 412, 86, 86], [164, 72, 92, 36, 350, 178 + i * 33, 92, 30]];
function scrollSet(list) {
  const one = list.map((id) => { const [school = 'clockwork', type = 'bolt'] = SPELLS[id] || []; return scroll({ id, school, type, size: 'mini' }).children[0]; });
  const look = once('scrolls' + list, () => { const map = K.paint(AT, AT, (g) => { g.fillStyle = '#c98a4a'; g.fillRect(0, 0, AT, AT); one.forEach((m, i) => { for (const [x, y, w, h, X, Y, W, H] of PACK(i)) { g.drawImage(m.material.map.image, x, y, w, h, X - 1.5, Y - 1.5, W + 3, H + 3); g.drawImage(m.material.map.image, x, y, w, h, X, Y, W, H); } }); });
    return facing(K.mat('#ffffff', { finish: 'matte', map, rim: 0, spec: 0, emissive: '#ffb27a', glow: 0.16 })); });
  const geo = one.map((m, i) => { const g = m.geometry.clone(), t = g.attributes.uv; for (let k = 0; k < t.count; k++) { const x = t.getX(k) * 256, y = (1 - t.getY(k)) * 256, r = PACK(i).find(([a, b, w, h]) => x >= a - 0.6 && x <= a + w + 0.6 && y >= b - 0.6 && y <= b + h + 0.6); t.setXY(k, (r[4] + (x - r[0]) / r[2] * r[6]) / AT, 1 - (r[5] + (y - r[1]) / r[3] * r[7]) / AT); } return g; });
  return { geo, look };
}
// Seen edge-on a scroll says nothing, so each one turns about its own middle towards the camera, but only partly: it keeps up to TURN of its
// place in the ring. This uses the direction the camera looks in, not where the eye is, so both eyes of a stereo picture see the same solid thing.
const TURN = 0.55;
function facing(m) {
  m.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec3 aMid, aOut;\n' + s.vertexShader.replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
    vec3 fMid = (skinMatrix * vec4(aMid, 1.0)).xyz, fOut = (skinMatrix * vec4(aOut, 0.0)).xyz; mat3 fCam = transpose(mat3(modelViewMatrix)); vec3 fTo = normalize(fCam[2]); fTo -= normalize(fCam[1]) * max(fTo.y, 0.0);
    float fD = atan(fTo.x, fTo.z) - atan(fOut.x, fOut.z); fD -= ${TURN.toFixed(2)} * sin(fD); float fS = sin(fD), fC = cos(fD); mat3 fRot = mat3(fC, 0.0, -fS, 0.0, 1.0, 0.0, fS, 0.0, fC); objectNormal = fRot * objectNormal;`)
    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n transformed = fMid + fRot * (transformed - fMid);'); };
  m.customProgramCacheKey = () => 'primer-facing'; return m;
}

const MATTE = { finish: 'matte', vertexColors: true, rim: 0.04, spec: 0.03 };
const ORBIT = 0.98, HOVER = 1.08, SIZE = 1.22, LEAN = 0.3, CARDS = 1.0; // the scrolls: how far out, how high, how big, how far back they lean; CARDS = the height the game gives `cards`
const WIDE = 1.26, LOW = 0.42; // the same ring while Pip is on the pad: out of his way
export function build(o = {}) {
  const c = { ...COLORS, ...o.colors }, list = ringOrder(o.spells || (PRESETS[o.preset] || PRESETS.elements).spells), M = new K.Model('fusion_primer'), U = M.wave = { value: new THREE.Vector2(0, 0) }; M.glow = { value: 1 }; Object.assign(M, { wide: 0, near: 0, part: 0, dir: 0, lag: 0, order: list });
  const stone = once('ms' + c.stone, () => K.mat('#ffffff', { ...MATTE, map: stoneTex(c.stone), emissive: '#c9b4ff', glow: 0.15 }));
  M.add(K.merge([...BA.map((_, i) => blockGeo(i)), disc([[0.98, 0.006], [0.98, 0.085, 0.4], [0.5, 0.085, 0.4]], 20, plainUV, { bottom: true }).done()]), stone, null, { name: 'stand' });
  // glowing inlay: a ring round the plate and a line in from every gem
  const ringAt = 0.42, glowGeo = [disc([[GAP + 0.004, 0.104], [0.585, 0.104]], 30, () => [0, 0], { at: () => ringAt }).done(), ...BA.map((_, i) => { const S = new Soup(), w = 0.034, A = GEM_R - 0.14, B = GAP + 0.004, y = TOP + 0.003; S.put([[-w, y, A], [w, y, A], [w, y, B], [-w, y, B]], [0, 1, 0], () => [0, 0], 1, [0.1, 0.1, ringAt, ringAt]); S.put([[-w, y, B], [w, y, B], [w, y - 0.03, B - 0.012], [-w, y - 0.03, B - 0.012]], [0, 0.5, -1], () => [0, 0], 0.9, ringAt); return K.place(S.done(), { r: [0, BA[i], 0] }); })];
  const cup = () => disc([[0.156, TOP - 0.004, 0.9], [0.156, TOP + 0.02, 1], [0.146, TOP + 0.03, 1.15], [0.13, TOP + 0.03, 1], [0.118, TOP + 0.008, 0.7]], 16, () => [0, 0]).done(30), inlay = toward(c.gem, '#ffd0ff', 0.2);
  M.add(join([...glowGeo.map((g) => kind(K.tint(g, () => inlay), 2)), ...BA.map((_, i) => kind(K.tint(around(cup(), i, GEM_R, 0), () => c.gold), 1)), ...list.map((id, i) => kind(setAt(around(stoneGem((SPELLS[id] || [])[2] || c.gem), i, GEM_R, TOP + 0.012), 0), 0))], ['aAt', 'aKind']), jewels(U, M.glow), null, { name: 'inlay, cups and gems', shadow: false });
  // the plate Pip stands on
  M.joint('plate'); const pr = disc([[PLATE - 0.004, 0.09, 0.62], [PLATE, PTOP - 0.024, 0.8], [PLATE - 0.02, PTOP, 1]], 30, plateUV, { cap: true, at: (r) => 1.05 - r / PLATE * 0.5 });
  M.add(pr.done(30), lit(K.mat('#ffffff', { ...MATTE, map: plateTex(c), unique: true, emissive: '#e0d0ff', glow: 0.13 }), U, { mask: true, flash: 0.08 }), 'plate', { name: 'plate top' });
  // light standing up out of the ring
  const bg = new THREE.CylinderGeometry(0.7, 0.628, 1, 30, 1, true).translate(0, 0.5, 0); M.joint('beam', null, [0, 0.1, 0]);
  M.beam = M.add(bg, K.glow(lite(c.gem, 0.1, '#ffd9ff'), { map: beamTex(), additive: true, side: THREE.DoubleSide }), 'beam', { name: 'light', shadow: false, receive: false }); M.beam.material = M.beam.material.clone(); M.beam.raycast = () => {};
  // five scrolls. `cards` is the name the game knows; card0 to card4 carry one scroll each
  M.joint('cards', null, [0, CARDS, 0]); M.cards = list.map((id, i) => { const j = M.joint('card' + i, 'cards', polar(BA[i], ORBIT, HOVER - CARDS), [0, BA[i], 0]); j.rotation.order = j.userData.rest.r.order = 'YXZ'; j.userData.rest.r.x = j.rotation.x = -LEAN; j.userData.rest.s.setScalar(SIZE); j.scale.setScalar(SIZE); return j; });
  M.root.updateMatrixWorld(true); const { geo, look } = scrollSet(list), three = (g, n, v) => { const k = g.attributes.position.count, a = new Float32Array(k * 3); for (let i = 0; i < k; i++) a.set(v, i * 3); g.setAttribute(n, new THREE.BufferAttribute(a, 3)); };
  geo.forEach((g, i) => { g.applyMatrix4(M.cards[i].matrixWorld); const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let k = 0; k < n; k++) { si[k * 4] = i; sw[k * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); three(g, 'aMid', polar(BA[i], ORBIT, HOVER)); three(g, 'aOut', polar(BA[i], 1, 0)); });
  const sm = new THREE.SkinnedMesh(join(geo, ['aMid', 'aOut']), look); sm.name = 'scrolls'; sm.userData.keep = true; sm.receiveShadow = false; sm.raycast = () => {}; M.root.add(sm); sm.bind(new THREE.Skeleton(M.cards), new THREE.Matrix4()); sm.boundingSphere = new THREE.Sphere(V3(0, 0.8, 0), 1.9);
  shine(M, 0); return M.root;
}

// ---------- motion
export const STEP = 1.5; // seconds
const back = (u, k = 1.9) => { const q = u - 1; return 1 + (k + 1) * q * q * q + k * q * q; };
function shine(M, k) { M.glow.value = 1 + 0.4 * k; M.beam.material.opacity = 0.16 + 0.5 * k; M.J.beam.scale.set(1, 0.2 + 0.75 * k, 1); }
// the ring of scrolls opens out and sinks, 0 = as it floats alone, 1 = Pip has room. Call after the joints are set for the frame
const angle = (M, i) => { const a = BA[i] + M.lag; return a + PART * M.part * Math.sin(a + M.J.cards.rotation.y - M.dir); }; // each scroll's place in the ring, pushed away from Pip's side
const home = (M, i, k, o) => o.set(...polar(angle(M, i), mix(ORBIT, WIDE, k), mix(HOVER, LOW, k) - CARDS));
export function spread(M, k) { M.wide = k; M.cards.forEach((j, i) => { home(M, i, k, j.position); j.position.y += M.bob ? M.bob[i] : 0; j.rotation.y = angle(M, i); }); }
// Pip is coming: dist = metres from the pad's middle, dir = atan2(x, z) of where he is, both in the pad's own frame. From NEAR metres the ring sinks
// and opens, slows, and turns until a gap faces him; its two neighbours lean away. Once he is on the plate the ring closes evenly round him.
export const NEAR = 3.5; const PART = 0.38, wrap = (a, n = TAU) => a - Math.round(a / n) * n;
export function approach(M, dist, dir, dt = 1 / 60) {
  const turn = M.J.cards.rotation.y, was = M.part; M.near = 1 - sstep(2.25, NEAR, dist); M.part = M.near * sstep(0.35, 0.9, dist); if (dist > 0.1) M.dir = dir;
  if (M.turn !== undefined) M.lag -= wrap(turn - M.turn) * M.part; M.turn = turn;
  const shut = Math.max(1 - Math.exp(-14 * M.part * dt), M.part > was ? (M.part - was) / (1 - was) : 0); M.lag = wrap(M.lag + wrap(M.dir - turn - M.lag, TAU / 5) * shut); spread(M, M.near); // BA is half a step off, so 0 is a gap
}
// call every frame after Pip steps on, when `cards` has been set for the frame: u = seconds since. hold = he is still on the plate
const w1 = V3();
export function step(M, u, { hold = true, wide = Math.max(M.near, hold ? sstep(0, 0.3, u) : 0), target = [0, 0.95, 0] } = {}) {
  const J = M.J; if (u < 0) { if (wide) spread(M, wide); return 0; } M.wide = wide; const end = u >= STEP, down = u < 0.1 ? K.ease(u / 0.1) * 1.15 : 1 + 0.15 * Math.exp(-(u - 0.1) * 9) * Math.cos((u - 0.1) * 26); J.plate.position.y = -DIP * (hold ? down : down * (1 - back(clamp((u - 1.2) / 0.3, 0, 1)))); if (end) { M.wave.value.set(0, 0); spread(M, wide); return 0; }
  const fade = 1 - sstep(1.05, STEP, u); M.wave.value.set(u / 0.42, fade); let flash = 0; J.cards.updateMatrix();
  M.cards.forEach((j, i) => { // wind up outward, swoop round and in, vanish; then spring back out
    const q = j.userData.rest, p0 = home(M, i, wide, w1), a0 = angle(M, i), r0 = mix(ORBIT, WIDE, wide), bob = M.bob ? M.bob[i] : 0, t0 = 0.24 + i * 0.09, wind = sstep(0.06 + i * 0.05, t0, u), go = clamp((u - t0) / 0.3, 0, 1), k = go * go * (1.6 - 0.6 * go), come = clamp((u - 1.06 - i * 0.045) / 0.26, 0, 1); if (go >= 1) flash = Math.max(flash, Math.exp(-(u - t0 - 0.3) * 11));
    p0.y += bob; if (come > 0) { const b = back(come); j.position.set(p0.x * b, p0.y - 0.12 * (1 - b), p0.z * b); j.scale.setScalar(SIZE * Math.max(0.001, b)); j.rotation.y = a0 - (1 - K.ease(come)) * 1.6; return; }
    const a = a0 + k * 1.9, r = r0 * (1 + 0.1 * wind) * (1 - k), y = mix(p0.y + 0.1 * wind, target[1] - J.cards.position.y, k) + Math.sin(go * Math.PI) * 0.16; j.position.set(Math.sin(a) * r + target[0] * k, y, Math.cos(a) * r + target[2] * k); j.rotation.y = a; j.rotation.x = q.r.x - 0.35 * wind * (1 - go); j.scale.setScalar(go >= 1 ? 0.001 : SIZE * (1 + 0.08 * wind) * (1 - 0.82 * Math.pow(go, 1.7)));
  });
  shine(M, Math.max(sstep(0.12, 0.4, u) * 0.75 * fade, flash)); return flash;
}
function idle(M, t, turn = t * 0.9) {
  const J = M.rest(); J.cards.rotation.y = turn; M.bob = M.cards.map((_, i) => Math.sin(t * 2 - i * TAU / 5 * 2) * 0.03); spread(M, 0); M.cards.forEach((j, i) => { j.rotation.z = Math.sin(t * 1.6 - i * 1.7) * 0.04; }); M.wave.value.set(0, 0); shine(M, 0.1 + 0.1 * Math.sin(t * 2.4));
}
export function animate(g, t, { anim = 'idle' } = {}) { const M = g.userData.model; idle(M, t); if (anim === 'step') step(M, (t % 2.2) - 0.1, { hold: false }); }

// ---------- Pip walks onto it from behind and takes the five spells in
const LOOP = 4.25, ON = 1.45, FAR = 4, PH = 0.7;
function used(o) { const g = new THREE.Group(), pip = makePip(), pad = build(o); g.add(pad, pip.root); Object.assign(g.userData, { pip, pad }); pip.pose(0, 'stand', 9); pip.root.position.y = PTOP - DIP; return g; }
function use(g, t, anim, dt) {
  const { pip, pad } = g.userData, M = pad.userData.model, R = pip.root; if (t < 0.01) M.lag = 0; idle(M, t);
  if (anim === 'stand') { pip.pose(t, 'stand', dt); spread(M, 1); M.J.plate.position.y = -DIP; R.position.set(0, PTOP - DIP, 0); return; }
  const u = t % LOOP, s = u - ON; // walk on, step, small cheer, stand
  pip.pose(t, u < ON - 0.04 ? 'run' : s > 0.72 && s < 1.6 ? 'cheer' : s > 0 && s < 0.16 ? 'crouch' : 'stand', dt); const z = -FAR * (1 - clamp(u / ON, 0, 1)), r = Math.abs(z); approach(M, r, Math.PI, dt); const f = step(M, s, { target: [0, PH + 0.2, 0] });
  if (s < 0) M.J.plate.position.y = 0; R.position.set(0, mix(0, TOP, sstep(1.12, 0.98, r)) + (PTOP - TOP) * sstep(0.66, 0.52, r) + (s >= 0 ? M.J.plate.position.y : 0), z); const p = 1 + 0.05 * f; R.scale.set(p, 1 + 0.03 * f, p);
}

const HIT = [{ type: 'cylinder', size: [1.1, TOP], note: 'solid stone rim, a low step' }, { type: 'cylinder', size: [PLATE, PTOP], note: 'solid plate, the same 0.2 m as before' }, { type: 'cylinder', size: [1.15, 1.6], sensor: true, note: 'trigger: swaps the deck' }];
export default {
  id: 'fusion_primer', label: 'Fusion Primer Pad', family: 'Items', old: 'fusion_primer',
  blurb: 'A low stone pad with five gems and five small spell scrolls circling above it. Step on the plate and the five spells become your deck.',
  build, animate, anims: ['idle', 'step'], hitbox: HIT, variants: Object.entries(PRESETS).map(([preset, p]) => ({ label: p.label, opts: { preset } })),
  views: [{ label: 'In the field' }, { label: 'Pip steps on it', build: used, anims: ['stand', 'step on'], hitbox: HIT, animate: (g, t, { anim = 'stand', dt = 1 / 60 } = {}) => use(g, t, anim, dt) }],
  palette: [{ key: 'stone', label: 'Stone', design: COLORS.stone }, { key: 'gold', label: 'Metal', design: COLORS.gold }, { key: 'gem', label: 'Magic', design: COLORS.gem }, { key: 'fire', label: 'First stream', design: COLORS.fire }, { key: 'water', label: 'Second stream', design: COLORS.water }],
  notes: 'Joint `cards` keeps its name and the old lines that spin and bob it (rotation.y, position.y = 1.0 + ...) still work. Each scroll turns itself towards the camera in its shader; nothing has to be passed in. '
    + 'While Pip is near, call approach(model, dist, dir, dt) each frame after setting `cards`: dist = metres from the middle of the pad, dir = atan2(x, z) of where he is, both in the pad\'s own frame. Within 3.5 m the scrolls sink, open and turn a gap towards him, from any side; keep calling until he is farther than that. '
    + 'When he steps on, also call step(model, u, { hold }) each frame after approach: u = seconds since, 1.5 s long, hold = he is still on the plate. While he is there the scrolls float wider and lower, clear of his body; approach raises them again as he leaves. step returns how bright the flash is, 0 to 1. Keep calling it while he stands there. '
    + 'The plate (joint `plate`) sinks 5 cm: lower its solid shape by plate.position.y as well, or his boots will stand 5 cm above it. '
    + 'opts.preset picks the deck, opts.spells = [ids] sets any five (model.order = which spell card0 to card4 carry: scrolls of one colour are kept apart), opts.colors = { stone, gold, gem, fire, water }. A spell that is not in SPELLS needs its school, type and gem colour added there. '
    + 'Walk-through on purpose: the scrolls and the light. The scrolls cast no shadow, so the plate stays clear.',
};
