import { Model, THREE, M, V3, TAU, ball, picture, paint, tint, css, mix, clamp, sstep } from '../worldkit.js';
import { goldMetal } from './_scenery_craft.js';
// Third round: a cast iron street lamp. Square panelled plinth, round fluted shaft in two castings joined by a brass collar, a square cradle, and a flared
// lantern: four iron corner bars, a sill and a head, four glass panes, the globe inside, a swept hip roof with a vent and a brass finial.
// Nodes: `lantern` (pivot at its seat on the shaft, y 2.52), `halo` (sprite, only when lit, centred on the game's light at y 3.05).
const IRON = 0x2a3b78, WARM = 0xffd27a, LIGHT_Y = 3.05, SEAT = 2.52, Q = Math.SQRT2; // Q: half width of a square -> its corner radius

// ------------------------------------------------------------------ painted iron, one 256 px atlas. Eight columns of 32 px; v runs up each band of a casting.
const S = 256, CW = S / 8, REG = { body: 0, edge: 1, flute: 2, panel: 3, roof: 5, under: 7 }, WIDE = { panel: 2, roof: 2 };
const ironTex = (c) => paint('lamp_post_iron_' + new THREE.Color(c).getHexString(), S, S, 0, (g) => {
  const lt = (a) => css(tint(c, 0.25, 0.02, -0.04), a), dk = (a) => css(tint(c, -0.14, 0.1, 0.035), a), mid = css(c);
  const fill = (x, y, w, h, vertical, stops) => { const q = vertical ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0); for (const [t, col] of stops) q.addColorStop(t, col); g.fillStyle = q; g.fillRect(x, y, w, h); };
  g.fillStyle = mid; g.fillRect(0, 0, S, S);
  fill(0, 0, CW, S, true, [[0, lt(0.4)], [0.35, lt(0)], [0.6, dk(0)], [1, dk(0.6)]]);
  g.fillStyle = css(tint(c, 0.2, 0, -0.035)); g.fillRect(CW, 0, CW, S);
  fill(CW * 2, 0, CW, S, false, [[0, lt(0.85)], [0.13, lt(0.5)], [0.24, dk(0.25)], [0.45, dk(0.4)], [0.78, dk(0.05)], [0.88, lt(0.35)], [1, lt(0.85)]]);
  { // plinth side: a sunk panel in a frame, light on the lower lip, shadow under the upper one
    const x = CW * 3, w = CW * 2; fill(x, 0, w, S, true, [[0, lt(0.28)], [0.4, lt(0)], [1, dk(0.45)]]); g.fillStyle = lt(0.6); g.fillRect(x, 0, 3, S); g.fillRect(x + w - 3, 0, 3, S);
    const px = x + 12, py = 34, pw = w - 24, ph = S - 68; g.fillStyle = dk(0.7); g.fillRect(px, py, pw, ph); g.fillStyle = mid; g.fillRect(px + 4, py + 14, pw - 7, ph - 22); fill(px + 4, py + 14, pw - 7, ph - 22, true, [[0, dk(0.35)], [1, lt(0.3)]]); g.fillStyle = lt(0.7); g.fillRect(px, py + ph - 8, pw, 8); g.fillRect(px + pw - 3, py + 6, 3, ph - 6);
  }
  { // roof side: light along the hips and the eave, deep under the vent
    const x = CW * 5, w = CW * 2; fill(x, 0, w, S, true, [[0, dk(0.5)], [0.35, dk(0)], [0.8, lt(0.25)], [1, lt(0.3)]]); g.fillStyle = lt(0.75); g.fillRect(x, 0, 6, S); g.fillRect(x + w - 6, 0, 6, S); fill(x, 0, w, 34, true, [[0, lt(0.7)], [0.35, lt(0.55)], [1, lt(0)]]);
  }
  g.fillStyle = css(tint(c, -0.07, 0.06, 0.025)); g.fillRect(CW * 7, 0, CW, S);
});
// Gloss paint on iron: a clear reflection and a broad cool highlight
const IM = new Map();
function ironMat(c) { const k = new THREE.Color(c).getHex(); if (!IM.has(k)) { const a = M(0xffffff, { tex: ironTex(k), kind: 'metal', reflect: 0.24, glow: 0.2 }), b = a.clone(); b.onBeforeCompile = a.onBeforeCompile; b.customProgramCacheKey = a.customProgramCacheKey; b.specular.set(0x6c7cab); b.shininess = 34; IM.set(k, b); } return IM.get(k); }
const U = (k, u) => { const e = WIDE[k] || k === 'flute' ? 1.5 : 10; return (REG[k] * CW + e + u * ((WIDE[k] || 1) * CW - 2 * e)) / S; }; // plain columns keep well clear of their neighbours, so nothing bleeds in at a distance
const geo = (pos, nor, uv) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('uv', new F(uv, 2)); return g; };

// ------------------------------------------------------------------ castings
// A cast stack. P = [[radius, y, paint of the band below this point], ...] upward. Bands meet in hard edges; neighbours with the same paint flow into one curve.
// A casting with roof sides is cut in three across all the way (so no pinholes open along a joint), so the painted light along a hip keeps one width all the way up.
// n sides: smooth round, or `flat` sided with one side to +Z. 'flute' bands sink every second edge by `sink`.
const HIPW = 0.026, ALL = [[0, 1, 0, 1]], HIP = [[0, 0, 0, 0.1], [0.5, 0.5, 0.1, 0.9], [1, 1, 0.9, 1]];
function cast(P, n, { flat = false, sink = 0.16 } = {}) {
  const pos = [], nor = [], uv = [], N = P.length - 1, B = [], cut = P.some((p) => p[2] === 'roof');
  for (let j = 0; j < N; j++) { const [r0, y0] = P[j], [r1, y1, k = 'body'] = P[j + 1], len = Math.hypot(r1 - r0, y1 - y0); B.push({ r0, y0, r1, y1, k, len, n: [(y1 - y0) / len, (r0 - r1) / len] }); }
  const joins = (a, b) => a && b && a.k === b.k && a.k !== 'edge' && a.k !== 'under' && a.n[0] * b.n[0] + a.n[1] * b.n[1] > 0.6;
  for (let j = 0; j < N;) { let e = j; while (joins(B[e], B[e + 1])) e++; let L = 0; const all = B.slice(j, e + 1).reduce((s, b) => s + b.len, 0); for (let i = j; i <= e; i++) { B[i].v0 = L / all; L += B[i].len; B[i].v1 = L / all; } j = e + 1; }
  const avg = (a, b) => { const x = a.n[0] + b.n[0], y = a.n[1] + b.n[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  B.forEach((b, j) => {
    const lo = joins(B[j - 1], b) ? avg(B[j - 1], b) : b.n, hi = joins(b, B[j + 1]) ? avg(b, B[j + 1]) : b.n, fl = b.k === 'flute', ang = (i) => (i + (flat ? 0.5 : 0)) / n * TAU, dip = (i) => (fl && i % 2 ? 1 - sink : 1);
    for (let i = 0; i < n; i++) for (const [s0, s1, u0, u1] of cut ? HIP : ALL) {
      const q = [[i, b.r0, b.y0, lo, 0], [i + 1, b.r0, b.y0, lo, 1], [i + 1, b.r1, b.y1, hi, 1], [i, b.r1, b.y1, hi, 0]].map(([s, r, y, m, side]) => { const a = ang(s), d = r * dip(s), f = flat ? ang(i + 0.5) : a + (fl ? (side ? -1 : 1) * (i % 2 ? -0.5 : 0.5) * 0.9 : 0); let X = Math.sin(a) * d, Z = Math.cos(a) * d; if (cut) { const o = ang(side ? i : i + 1), e = Math.min(0.5, HIPW / (2 * r * Math.sin(Math.PI / n))), k = side ? (s1 === 1 ? 0 : s1 === 0 ? 1 - e : e) : (s0 === 0 ? 0 : s0 === 1 ? 1 - e : e); X += (Math.sin(o) * d - X) * k; Z += (Math.cos(o) * d - Z) * k; } return { p: [X, y, Z], n: [Math.sin(f) * m[0], m[1], Math.cos(f) * m[0]], t: [U(b.k, fl ? (i % 2 + side) / 2 : flat ? (side ? u1 : u0) : (i + side) % 2), 0.01 + 0.98 * (y === b.y0 && m === lo ? b.v0 : b.v1)] }; });
      q[0].t[1] = q[1].t[1] = 0.01 + 0.98 * b.v0; q[2].t[1] = q[3].t[1] = 0.01 + 0.98 * b.v1;
      for (const t of [b.r0 > 1e-5 && [0, 1, 2], b.r1 > 1e-5 && [0, 2, 3]]) if (t) for (const c of t) { pos.push(...q[c].p); nor.push(...q[c].n); uv.push(...q[c].t); }
    }
  });
  return geo(pos, nor, uv);
}
const at = (i, h, y) => { const a = (i + 0.5) / 4 * TAU; return V3(Math.sin(a) * h * Q, y, Math.cos(a) * h * Q); }; // corner i of a square of half width h
// Reads the uv of a part into one field [u0, v0, u1, v1] of an atlas.
const into = (g, [a, b, c, d]) => { const T = g.attributes.uv; for (let i = 0; i < T.count; i++) T.setXY(i, mix(a, c, T.getX(i)), mix(b, d, T.getY(i))); return g; };
// Corner bar of the lantern from half width h0 at y0 to h1 at y1: an L-shaped angle iron with a leg `w` along each pane, a chamfered corner and an inner face.
// part 'out': the iron you see from outside, 'in': the three faces turned to the globe, wound for a BackSide material, null: all six.
function angleBar(i, h0, y0, h1, y1, w, part = null, b = 0.016, d = 0.045) {
  const pos = [], nor = [], uv = [], a = (i + 0.5) / 4 * TAU, sx = Math.sign(Math.sin(a)), sz = Math.sign(Math.cos(a)), sec = (h, y) => [[h - w, h - d], [h - w, h], [h - b, h], [h, h - b], [h, h - w], [h - d, h - w]].map(([x, z]) => V3(x * sx, y, z * sz)), A = sec(h0, y0), B = sec(h1, y1), K = ['body', 'body', 'edge', 'body', 'body', 'under'], mid = V3(sx * (h0 - w / 2), 0, sz * (h0 - w / 2));
  for (let k = 0; k < 6; k++) { const inner = k === 0 || k > 3; if (part && inner !== (part === 'in')) continue; const j = (k + 1) % 6, q = [A[k], A[j], B[j], B[k]], n = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize(), out = q[0].clone().add(q[1]).multiplyScalar(0.5).sub(mid).setY(0), f = n.dot(out) < 0; if (f) n.negate(); const t = [[0, 0.02], [1, 0.02], [1, 0.98], [0, 0.98]];
    for (const c of f !== (part === 'in') ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { pos.push(...q[c].toArray()); nor.push(...n.toArray()); uv.push(part === 'in' ? t[c][0] : U(K[k], t[c][0]), t[c][1]); } }
  return geo(pos, nor, uv);
}
// The lit underside of the roof, seen from below through a BackSide material.
function ceiling(h, y) { const pos = [], uv = []; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...at(k, h, y).toArray()); uv.push(...[[0, 0], [1, 0], [1, 1], [0, 1]][k]); } const g = geo(pos, pos, uv); g.computeVertexNormals(); return g; }
function panes(h0, y0, h1, y1, floor = null) { const pos = [], uv = []; for (let i = 0; i < 4; i++) { const q = [at(i, h0, y0), at(i + 1, h0, y0), at(i + 1, h1, y1), at(i, h1, y1)], t = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k].toArray()); uv.push(...t[k]); } } if (floor != null) for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(...at(k, h0, floor).toArray()); uv.push(...[[0, 0], [1, 0], [1, 1], [0, 1]][k]); } const g = geo(pos, pos, uv); g.computeVertexNormals(); return g; }
// Light of the lamp on its own iron: brightens and warms what faces the globe, less with distance.
function lamplit(g, c, y0 = 0) {
  const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, o = new Float32Array(P.count * 3), l = new THREE.Color(c); for (let i = 0; i < P.count; i++) { const d = V3(-P.getX(i), LIGHT_Y - y0 - P.getY(i), -P.getZ(i)), r = d.length(), f = clamp(d.normalize().dot(V3(N.getX(i), N.getY(i), N.getZ(i))) + 0.1) * (1 - sstep(0.2, 0.95, r)); const k = [1, 0.1, 1, 1, 1, 1, 1, 1][(T.getX(i) * 8) | 0]; o.set([1 + f * k * l.r * 24, 1 + f * k * l.g * 11, 1 + f * k * (l.b * 3 - 0.8)], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(o, 3)); return g;
}

// ------------------------------------------------------------------ glass and light
const hex = (c) => new THREE.Color(c).getHexString(), radial = (g, w, y, r, stops) => { const q = g.createRadialGradient(w / 2, y, 0, w / 2, y, r); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, w); };
// A deeper or paler shade of the light: warm colours go towards orange, cool ones towards blue, white stays white.
const glow = (c, l, turn = 0) => { const h = new THREE.Color(c).getHSL({}); return tint(c, l, h.s > 0.15 ? 0.1 : 0, h.s < 0.15 ? 0 : h.h < 0.17 || h.h > 0.92 ? -turn : h.h > 0.42 && h.h < 0.72 ? turn : 0); };
const cool = (c) => { const k = new THREE.Color(c); return k.getHSL({}).s < 0.15 ? k.lerp(new THREE.Color(0xa8dcff), 0.45).getHex() : c; }; // a white light gets faintly blue glass, or the globe would vanish in it
// near panes: clear in the middle, coloured towards the frame. Far panes (seen from inside) carry the full gradient.
const litPane = (c) => picture('lamp_post_lit_' + hex(c), 128, 128, (g, w, _, k = cool(c)) => radial(g, w, 66, 92, [[0, css(glow(k, 0.16), 0)], [0.2, css(glow(k, 0.16, -0.012), 0.12)], [0.34, css(glow(k, 0.09, -0.012), 0.42)], [0.64, css(glow(k, -0.05), 0.42)], [1, css(glow(k, -0.17, 0.045), 0.95)]]));
// The inside of a lit lantern, one 256 x 128 px atlas: far panes and floor | underside of the roof, bright over the globe and iron again at the eave | inner faces of the corner bars.
const BACK = { pane: [2, 2, 118, 126], roof: [124, 2, 240, 126], bar: [246, 2, 254, 126] }, field = (k) => [BACK[k][0] / 256, BACK[k][1] / 128, BACK[k][2] / 256, BACK[k][3] / 128];
const litBack = (c, iron) => picture('lamp_post_back_' + hex(c) + '_' + hex(iron), 256, 128, (g) => {
  c = cool(c);
  const spot = (x, w, stops) => { g.save(); g.beginPath(); g.rect(x, 0, w, 128); g.clip(); g.translate(x + w / 2, 64); g.scale(w / 128, 1); const q = g.createRadialGradient(0, 0, 0, 0, 0, 92); for (const [t, col] of stops) q.addColorStop(t, col); g.fillStyle = q; g.fillRect(-64, -64, 128, 128); g.restore(); };
  spot(0, 121, [[0, css(glow(c, 0.16, -0.012))], [0.42, css(glow(c, 0.0, -0.004))], [1, css(glow(c, -0.17, 0.035))]]);
  spot(121, 122, [[0, css(glow(c, 0.14, -0.012))], [0.2, css(glow(c, 0.06, -0.004))], [0.42, css(glow(c, -0.08, 0.02))], [0.55, css(glow(c, -0.24, 0.03))], [0.76, css(tint(iron, 0.02, 0, 0))], [1, css(tint(iron, -0.08, 0.05, 0.02))]]);
  const q = g.createLinearGradient(0, 0, 0, 128); for (const [t, l] of [[0, -0.36], [0.5, -0.26], [1, -0.34]]) q.addColorStop(t, css(glow(c, l, 0.045))); g.fillStyle = q; g.fillRect(243, 0, 13, 128);
});
const coldPane = () => picture('lamp_post_glass', 128, 128, (g, w) => { const q = g.createLinearGradient(0, 0, 0, w); for (const [t, c] of [[0, 'rgba(80,160,226,0.72)'], [0.5, 'rgba(176,224,246,0.4)'], [1, 'rgba(92,140,188,0.66)']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, w); for (const [x, s, a] of [[36, 26, 0.6], [74, 9, 0.55]]) { g.fillStyle = `rgba(240,250,255,${a})`; g.beginPath(); g.moveTo(x + 34, 0); g.lineTo(x + 34 + s, 0); g.lineTo(x - 30 + s, w); g.lineTo(x - 30, w); g.fill(); } });
// The glow round the lantern: the light's own colour, deepened so it stays gold over a blue or a night sky, thinning to nothing with no edge anywhere.
const haloTex = (c) => picture('lamp_post_halo_' + hex(c), 128, 128, (g, w) => radial(g, w, 64, 63, Array.from({ length: 17 }, (_, i) => { const r = i / 16; return [r, css(glow(c, new THREE.Color(c).getHSL({}).s < 0.15 ? 0 : -0.11 + 0.07 * r, 0.01), (1 - r * r) ** 1.7)]; })));

// The halo is a flat sprite through the middle of the lantern. It is tested for depth 0.65 m further back, so it glows round the iron and never cuts a line across it.
// The game clones this material for each lamp, so the clone carries the same change.
function haloMat(c) {
  const hook = (m) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; { vec4 q = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.65, 0.0)); gl_Position.z = q.z / q.w * gl_Position.w; }'); }; m.customProgramCacheKey = () => 'lampHalo'; m.clone = () => hook(new THREE.SpriteMaterial().copy(m)); return m; };
  return hook(new THREE.SpriteMaterial({ map: haloTex(c), transparent: true, depthWrite: false, opacity: 0.27, blending: THREE.NormalBlending, fog: false }));
}

function pose(g, t) { const h = g.getObjectByName('halo'); if (!h) return; const k = Math.sin(t * TAU / 4) * 0.7 + Math.sin(t * TAU / 2 + 0.8) * 0.3; h.material.opacity = 0.27 + 0.03 * k; h.scale.setScalar(1.7 + 0.05 * k); } // a slow breath, loops every 4 s

export default {
  id: 'lamp_post', label: 'Lamp Post', family: 'Scenery', size: [0.8, 3.64, 0.8],
  build(opts = {}) {
    const lit = opts.state !== 'off', light = new THREE.Color(opts.color ?? WARM).getHex(), m = new Model(), paintCol = opts.iron ?? IRON, iron = ironMat(paintCol), brass = goldMetal(), sq = { flat: true };
    // plinth: two steps, the panelled die, a cap
    m.add(cast([[0, 0], [0.33 * Q, 0, 'under'], [0.33 * Q, 0.1], [0.312 * Q, 0.12, 'edge'], [0.265 * Q, 0.125], [0.265 * Q, 0.2], [0.245 * Q, 0.22, 'edge'], [0.2 * Q, 0.225], [0.16 * Q, 0.66, 'panel'], [0.2 * Q, 0.69, 'under'], [0.2 * Q, 0.755], [0.183 * Q, 0.772, 'edge'], [0, 0.775]], 4, sq), iron);
    // lower casting, brass collar where the two meet, long upper casting, neck rings
    m.add(cast([[0.165, 0.765], [0.165, 0.81], [0.15, 0.825, 'edge'], [0.124, 0.88], [0.116, 0.96], [0.112, 1.2]], 16), iron);
    m.add(cast([[0.1, 1.155], [0.14, 1.157, 'under'], [0.14, 1.18], [0.16, 1.19, 'edge'], [0.16, 1.24], [0.14, 1.25, 'edge'], [0.14, 1.273], [0.09, 1.28, 'under']], 16), brass);
    m.add(cast([[0.112, 1.25], [0.08, 2.4, 'flute']], 16), iron);
    m.add(cast([[0.07, 2.36], [0.125, 2.38, 'under'], [0.125, 2.43], [0.11, 2.445, 'edge'], [0.088, 2.45], [0.088, SEAT + 0.02]], 16), iron);
    // the lantern
    const L = m.node('lantern', [0, SEAT, 0]), I = { in: L }, y = (v) => v - SEAT, add = (g, mat = iron, o = {}) => m.add(lit && mat === iron ? lamplit(g, light, SEAT) : g, mat, { ...I, ...o });
    add(cast([[0, y(2.52)], [0.094 * Q, y(2.52), 'under'], [0.096 * Q, y(2.56)], [0.126 * Q, y(2.64)], [0.205 * Q, y(2.7)], [0.225 * Q, y(2.7), 'under'], [0.225 * Q, y(2.755)], [0.208 * Q, y(2.77), 'edge'], [0, y(2.772)]], 4, sq));
    for (let i = 0; i < 4; i++) add(angleBar(i, 0.198, y(2.76), 0.305, y(3.25), 0.055, lit ? 'out' : null));
    m.add(cast([...(lit ? [] : [[0, y(3.225)]]), [0.395 * Q, y(3.225), 'under'], [0.395 * Q, y(3.265)], [0.38 * Q, y(3.28), 'edge'], [0.27 * Q, y(3.32), 'roof'], [0.17 * Q, y(3.385), 'roof'], [0.115 * Q, y(3.46), 'roof'], [0.14 * Q, y(3.465), 'under'], [0.14 * Q, y(3.49)], [0, y(3.515)]], 4, sq), iron, I);
    m.add(cast([[0.055, y(3.49)], [0.055, y(3.515)], [0.034, y(3.525), 'under'], [0.05, y(3.54), 'edge'], [0.052, y(3.56)], [0.034, y(3.585)], [0, y(3.635), 'edge']], 12), brass, I);
    m.add(cast([[0.06, y(2.77)], [0.06, y(2.86)], [0.09, y(2.875)], [0, y(2.88)]], 10), brass, { ...I, ao: false, shade: lit ? 1.5 : 1 }); // burner under the globe
    m.add(ball(0.13, 14, 10, 1, 1.15, 1), lit ? M(new THREE.Color(light).lerp(new THREE.Color(0xffffff), 0.88).getHex(), { kind: 'glow' }) : M(0xf4f8ff, { kind: 'gloss', reflect: 0.1, glow: 0.4 }), { ...I, p: [0, y(3.0), 0], ao: false });
    const glass = (mat, floor) => m.add(panes(0.182, y(2.765), 0.288, y(3.235), floor), mat, { ...I, ao: false, shadow: false });
    glass(lit ? M(0xffffff, { tex: litPane(light), kind: 'glow', opacity: 0.999 }) : M(0xffffff, { tex: coldPane(), kind: 'glass', opacity: 1, reflect: 0.12, glow: 0.45 }));
    if (lit) { // everything seen from inside: the far panes, a bright floor, the glowing underside of the roof and the amber inner faces of the bars
      const mat = M(0xffffff, { tex: litBack(light, paintCol), kind: 'glow', side: THREE.BackSide }), put = (g, k) => m.add(into(g, field(k)), mat, { ...I, ao: false, shadow: false });
      put(panes(0.182, y(2.765), 0.288, y(3.235), y(2.79)), 'pane'); put(ceiling(0.395, y(3.225)), 'roof'); for (let i = 0; i < 4; i++) put(angleBar(i, 0.198, y(2.76), 0.305, y(3.25), 0.055, 'in'), 'bar');
    }
    const g = m.done({ ao: 0.4 }), LN = g.getObjectByName('lantern'); LN.traverse((o) => { if (!o.isMesh) return; if (o.material.transparent) o.renderOrder = 1; if (lit && o.material.type === 'MeshBasicMaterial') o.castShadow = true; }); // full of light: the sun draws no shadows inside it
    if (lit) { const h = new THREE.Sprite(haloMat(light)); h.name = 'halo'; h.position.y = y(LIGHT_Y); h.scale.setScalar(1.7); h.renderOrder = 2; LN.add(h); }
    return g;
  },
  animate: pose,
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }, { label: 'On, blue light', opts: { state: 'on', color: '#7fc4ff' } }],
  palette: [{ key: 'iron', label: 'Iron', design: '#2a3b78' }, { key: 'color', label: 'Light', design: '#ffd27a' }],
  hitbox: [
    { type: 'box', size: [0.66, 0.21, 0.66], pos: [0, 0, 0], note: 'steps' }, { type: 'box', size: [0.4, 0.57, 0.4], pos: [0, 0.2, 0], note: 'plinth' },
    { type: 'cylinder', size: [0.12, 1.98], pos: [0, 0.72, 0], note: 'shaft' }, { type: 'box', size: [0.56, 0.54, 0.56], pos: [0, 2.7, 0], note: 'lantern' }, { type: 'box', size: [0.79, 0.08, 0.79], pos: [0, 3.22, 0], note: 'eave' }, { type: 'box', size: [0.42, 0.21, 0.42], pos: [0, 3.3, 0], note: 'roof' },
  ],
  blurb: 'A cast iron street lamp with a glowing glass lantern. The glow round it is now a soft gold by day and by night, and the light warms the underside of the roof and the inside of the frame.',
  notes: 'A cast iron street lamp: a stepped, panelled foot, a slim fluted post with a brass collar, and a flared glass lantern with a swept roof. The lamp globe sits inside the glass on the centre line, exactly where the game puts its light. It can be on or off, the light can be any colour, and everything you see is solid.',
};
