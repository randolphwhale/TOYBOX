// The game's molten LAVA, shared by every piece that holds some.
//
//   import { addLava, animateLava, lavaMat, lavaTime } from './_lava.js';
//   const root = m.done(); addLava(root, { size: [4, 0.9, 4] });  // pool with thick sides, crust islands and bubbles: 2 draw calls
//   animate(group, t) { animateLava(t); }
//
// The look is painted by a small shader in METRES, so it never stretches and never tiles: slow, warped patches in five flat-ish
// tones. The colour of a point only depends on its `uv` (metres), so the top, the rounded lip and the tongues running down the sides
// flow into each other without a seam. Unlit on purpose: lava is its own light, day and night.
// One time uniform (`lavaTime`, seconds) drives everything: flow, swell, drifting crust, bubbles. Nothing is rebuilt per frame.
import { THREE, TAU, mix, clamp, sstep, rng } from '../worldkit.js';

export const LAVA = { dark: 0xc92a10, deep: 0xee4a0e, mid: 0xff7a12, hot: 0xffa51e, pale: 0xffd23c, white: 0xfff0a0, crust: 0x43243c, crustTop: 0x5f3a52 };
export const lavaTime = { value: 0 };
export const animateLava = (t) => { lavaTime.value = t; };
const U = Object.fromEntries(Object.entries(LAVA).map(([k, c]) => ['uL_' + k, { value: new THREE.Color(c) }]));

const WAVE = `uniform float uLavaT;
float lavaWave(vec2 p) { return 0.024 * (sin(p.x * 1.15 + p.y * 0.5 + uLavaT * 0.9) + sin(p.y * 1.35 - p.x * 0.6 - uLavaT * 0.7)); }`;
const PAINT = `uniform float uLavaT; uniform vec3 ${Object.keys(U).join(', ')};
float lh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ln(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }
float lavaField(vec2 p) { // 0..1, about 2 m from patch to patch, kneaded so patches stretch and curl
  p = mat2(0.86, 0.51, -0.51, 0.86) * p; float t = uLavaT; vec2 q = p * 0.56 + vec2(t * 0.045, -t * 0.03);
  vec2 w = vec2(ln(q * 0.9 + vec2(7.3, t * 0.06)), ln(q * 0.9 + vec2(-t * 0.05, 19.1))) - 0.5;
  return ln(q + w * 2.3) * 0.68 + ln(mat2(0.6, -0.8, 0.8, 0.6) * q * 2.1 + w * 3.0 + 40.0) * 0.32; }
vec3 lavaPaint(vec2 p, float heat) { // heat pushes the whole ramp hotter (> 0) or cooler (< 0)
  float v = lavaField(p), d = v - lavaField(p + vec2(0.1, -0.13)), x = v + heat - 0.085;
  vec3 c = mix(uL_dark, uL_deep, smoothstep(0.16, 0.26, x)); c = mix(c, uL_mid, smoothstep(0.35, 0.41, x));
  c = mix(c, uL_hot, smoothstep(0.50, 0.56, x)); c = mix(c, uL_pale, smoothstep(0.65, 0.70, x)); c = mix(c, uL_white, smoothstep(0.80, 0.9, x));
  return c * (1.0 + clamp(d * 1.5, -0.16, 0.14)); }`;

let BODY, BITS;
// Liquid. Needs `uv` = position in metres and `aLava` = (rim glow, over the edge 0..1, cool towards the foot 0..1, how much it swells 0..1)
export function lavaMat() {
  if (BODY) return BODY; BODY = new THREE.MeshBasicMaterial({ color: 0xffffff });
  BODY.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, { uLavaT: lavaTime });
    s.vertexShader = WAVE + '\nattribute vec4 aLava; varying vec4 vLava; varying vec2 vLP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLava = aLava; vLP = uv; transformed.y += lavaWave(position.xz) * aLava.w;');
    s.fragmentShader = PAINT + '\nvarying vec4 vLava; varying vec2 vLP;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      vec3 top = lavaPaint(vLP, vLava.x * 0.2 - 0.12 * smoothstep(0.05, 0.3, vLava.y)), low = lavaPaint(vLP * 1.15 + 9.0, -0.12 - 0.3 * vLava.z);
      low = mix(low, uL_dark * 0.8, 0.35 + 0.3 * vLava.z);
      low = mix(low, uL_crust * 1.15, smoothstep(0.0, 0.06, vLava.z - 0.95 * lavaField(vLP * 1.7 + 30.0) - 0.12)); // cooled, crusty feet
      float e = smoothstep(0.42, 0.58, vLava.y); diffuseColor.rgb = mix(top, low, e);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(uL_hot, uL_pale, 0.45), smoothstep(0.2, 0.34, vLava.y) * (1.0 - e) * 0.75); // hot lip along the running edge`); };
  BODY.customProgramCacheKey = () => 'tbLava'; return BODY;
}
// Everything that floats in it. aAt = (pivot x, pivot z, phase 0..1, kind: 0 crust, 1 bubble, 2 ripple, 3 drop), aMove = kind's own numbers
function bitsMat() {
  if (BITS) return BITS; BITS = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  BITS.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, { uLavaT: lavaTime });
    s.vertexShader = WAVE + '\nattribute vec4 aAt; attribute vec3 aMove; varying vec3 vBN, vBV, vBL; varying vec2 vKind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec2 pv = aAt.xy; vec3 l = vec3(position.x - pv.x, position.y - aMove.x, position.z - pv.y), n = normal; float t = uLavaT, ph = aAt.z * 6.2832; vBL = l; vKind = vec2(aAt.w, aAt.z);
        if (aAt.w < 0.5) { // crust: drifts round a small loop, turns a little, rides the swell
          float a = 0.3 * sin(t * 0.21 + ph); mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a)); l.xz = R * l.xz; n.xz = R * n.xz;
          l.y += l.x * 0.05 * sin(t * 0.9 + ph) + l.z * 0.05 * cos(t * 0.8 + ph); pv += aMove.y * vec2(sin(t * 0.27 + ph), cos(t * 0.23 + ph * 2.0)); }
        else { float q = fract(t / aMove.z + aAt.z), pop = 0.8;
          if (aAt.w < 1.5) { float g = smoothstep(0.0, 0.5, q), puff = smoothstep(0.7, pop, q), jig = 0.05 * sin(q * 40.0) * g; float k = q > pop ? 0.0 : 1.0;
            l *= k * (g * 0.92 + 0.16 * puff) * vec3(1.0 - jig, 0.72 + 0.3 * g + jig, 1.0 - jig); }
          else if (aAt.w < 2.5) { float r = smoothstep(pop - 0.03, 1.0, q), k = 1.0 - r; float on = step(pop, q); l.xz *= on * mix(0.8, 1.7, 1.0 - k * k); l.y = l.y * on * k * 1.3 - 0.03 * (1.0 - k) - 0.1 * (1.0 - on); }
          else { float s = clamp((q - pop) / (1.0 - pop), 0.0, 1.0), on = step(pop, q); vec2 dir = vec2(cos(aMove.y), sin(aMove.y)); l *= on * (1.0 - 0.5 * s); l.xz += dir * (0.1 + 0.42 * s); l.y += on * (0.12 + 2.1 * s - 2.45 * s * s) - 0.12 * (1.0 - on); } }
        transformed = vec3(l.x + pv.x, l.y + aMove.x + lavaWave(pv), l.z + pv.y); vBN = n; vBV = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - transformed; }`);
    s.fragmentShader = PAINT + '\nvarying vec3 vBN, vBV, vBL; varying vec2 vKind;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      vec3 N = normalize(vKind.x > 0.5 && vKind.x < 1.5 ? vBL + vec3(0.0, 0.02, 0.0) : vBN), V = normalize(vBV); float lit = dot(N, normalize(vec3(-0.45, 1.0, 0.6)));
      if (vKind.x < 0.5) { diffuseColor.rgb = vColor;
        float up = smoothstep(0.55, 0.9, N.y) * step(vColor.r, 0.45); vec2 q = vBL.xz * mat2(cos(vKind.y * 6.0), sin(vKind.y * 6.0), -sin(vKind.y * 6.0), cos(vKind.y * 6.0));
        diffuseColor.rgb *= 1.0 + up * 0.22 * (smoothstep(0.42, 0.58, ln(vBL.xz * 4.5 + vKind.y * 50.0)) - 0.4); }
      else { float f = clamp(dot(N, V), 0.0, 1.0); vec3 c = mix(uL_mid, uL_hot, smoothstep(0.2, 0.42, f)); c = mix(c, uL_pale, smoothstep(0.3, 0.62, lit)); c = mix(c, vec3(1.0, 0.95, 0.72), smoothstep(0.9, 0.94, lit));
        if (vKind.x < 1.5) c = mix(uL_deep, c, smoothstep(0.0, 0.05, vBL.y)); diffuseColor.rgb = c; }`); };
  BITS.customProgramCacheKey = () => 'tbLavaBits'; return BITS;
}

// Rounded rectangle walked by arc length: at(s 0..1) -> [x, z, normal x, normal z]
function track(w, d, r) {
  const a = w - 2 * r, b = d - 2 * r, q = r * TAU / 4, L = 2 * (a + b) + 4 * q, parts = [[a, 0], [q, 1], [b, 0], [q, 1], [a, 0], [q, 1], [b, 0], [q, 1]];
  return { L, at(s) { let x = (((s % 1) + 1) % 1) * L, i = 0; while (i < 7 && x > parts[i][0]) x -= parts[i++][0]; const k = i >> 1, f = x / parts[i][0], th = -k * TAU / 4; let px, pz, nx, nz; // side k starts on the front (+z), walking to +x
    const hw = k % 2 ? b / 2 : a / 2, hd = k % 2 ? w / 2 : d / 2; if (!parts[i][1]) { px = mix(-hw, hw, f); pz = hd; nx = 0; nz = 1; } else { const g = f * TAU / 4; nx = Math.sin(g); nz = Math.cos(g); px = hw + nx * r; pz = hd - r + nz * r; }
    const c = Math.cos(th), S = Math.sin(th); return [px * c - pz * S, px * S + pz * c, nx * c - nz * S, nx * S + nz * c]; } };
}
class Buf { constructor(spec) { this.spec = spec; this.a = spec.map(() => []); this.idx = []; this.n = 0; }
  v(...vals) { vals.forEach((x, i) => this.a[i].push(...x)); return this.n++; }
  quad(a, b, c, d) { this.idx.push(a, b, d, a, d, c); }
  geo() { const g = new THREE.BufferGeometry(); this.spec.forEach(([k, n], i) => g.setAttribute(k, new THREE.Float32BufferAttribute(this.a[i], n))); g.setIndex(this.idx); g.computeVertexNormals(); g.userData.worldUV = true; return g; } }

export const lavaSurface = (h) => h - 0.06; // height of the liquid in a pool h metres tall
// The liquid itself: gently swelling top, raised hot lip, tongues that run down thick sides. size in metres.
export function lavaBody([w, h, d], seed = 1) {
  const B = new Buf([['position', 3], ['uv', 2], ['aLava', 4]]), S = lavaSurface(h), R = rng(seed * 91 + 3), ox = seed * 13.7, oz = seed * 7.9, T = track(w, d, Math.min(0.3, w * 0.24, d * 0.24));
  const n = Math.max(6, Math.round(T.L / clamp(T.L / 26, 0.72, 1.4))), W = Array.from({ length: n }, () => 0.7 + R() * 0.6), sum = W.reduce((a, b) => a + b), F = n > 26 ? [0, 0.1, 0.33, 0.67, 0.9] : [0, 0.08, 0.24, 0.5, 0.76, 0.92], cols = []; let acc = 0;
  const reach = Math.min(0.62, S * 0.72); W.forEach((x, k) => { const len = reach * (k % 2 ? 0.62 + R() * 0.38 : 0.26 + R() * 0.24); for (const f of F) cols.push([(acc + x * f) / sum, Math.pow(Math.sin(Math.PI * f), 0.46), len]); acc += x; });
  const rows = cols.map(([s, arch, len]) => { const [x, z, nx, nz] = T.at(s), tip = 0.11 + arch * len, foot = Math.max(0.02, S - tip - 0.06), o = arch;
    // [out from the edge, y, rim glow, over, cool, swell]
    const P = [[-0.34, S - 0.07, 0, 0, 0], [-0.21, S, 0, 0, 0], [-0.1, S + 0.04, 0.75, 0, 0], [-0.02, S + 0.028, 1, 0, 0], [0.028 + 0.03 * o, S - 0.05, 0.55, 0, 0], [0.04 + 0.06 * o, S - tip * 0.62, 0.12, 0.1, 0], [0.035 + 0.055 * o, S - tip + 0.012, 0.1, 0.36, 0], [0.0, S - tip - 0.05, 0, 0.75, 0.05], [0.05 + 0.02 * Math.sin(s * T.L * 5), 0, 0, 1, 1]];
    return P.map(([out, y, a, b, c]) => { const m = out + Math.max(0, S - y) * (out > 0 || y < S - 0.08 ? 1 : 0) * (out < -0.3 ? 0 : 1); return B.v([x + nx * out, y, z + nz * out], [x + nx * m + ox, z + nz * m + oz], [a, b, c, 0]); }); });
  rows.forEach((A, i) => { const C = rows[(i + 1) % rows.length]; for (let j = 0; j < A.length - 1; j++) B.quad(A[j], A[j + 1], C[j], C[j + 1]); });
  const cuts = (L) => { const e = L / 2 - 0.15, i = Math.max(0.05, e - 0.45), k = Math.min(24, Math.max(1, Math.round(2 * i / clamp(L / 16, 0.55, 0.8)))), o = [-e]; for (let j = 0; j <= k; j++) o.push(-i + 2 * i * j / k); o.push(e); return o; };
  const X = cuts(w), Z = cuts(d), G = Z.map((z) => X.map((x) => B.v([x, S, z], [x + ox, z + oz], [0, 0, 0, sstep(0.18, 0.7, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)))])));
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) B.quad(G[j][i], G[j + 1][i], G[j][i + 1], G[j + 1][i + 1]);
  return B.geo();
}

// Crust islands and bubbles in one mesh. Placed so that nothing ever touches its neighbour or the edge, wherever it drifts.
export function lavaBits([w, h, d], seed = 1, { crust = 1, bubbles = 1 } = {}) {
  const B = new Buf([['position', 3], ['color', 3], ['aAt', 4], ['aMove', 3]]), S = lavaSurface(h), R = rng(seed * 57 + 11), used = [], area = w * d;
  const place = (r, gap) => { for (let k = 0; k < 200; k++) { const mx = w / 2 - r - gap - 0.22, mz = d / 2 - r - gap - 0.22; if (mx < 0 || mz < 0) return null; const x = (R() * 2 - 1) * mx, z = (R() * 2 - 1) * mz; if (used.every(([a, b, c]) => Math.hypot(a - x, b - z) > c + r + gap)) { used.push([x, z, r + gap]); return [x, z]; } } return null; };
  const col = (c) => new THREE.Color(c).toArray(), Y = col(LAVA.pale), O = col(LAVA.hot), D = col(LAVA.dark), K = col(LAVA.crust), T = col(LAVA.crustTop), H = col(0x8a5670);
  const nc = crust ? Math.min(13, Math.max(1, Math.round(area / 3.4 * crust))) : 0, big = Math.min(1.05, Math.min(w, d) * 0.2), tiny = Math.min(w, d) < 3, rc = (i) => big * (tiny ? 0.62 : 1) * [1, 0.32, 0.62, 0.26, 0.84, 0.36][i % 6], spots = [];
  const nb = bubbles ? Math.min(9, Math.max(2, Math.round(area / 3 * bubbles))) : 0, rb = (i) => Math.min(0.42, Math.min(w, d) * (tiny ? 0.095 : 0.12)) * [1, 0.66, 0.85, 0.55][i % 4], bspots = [];
  const raft = (i) => { const r = rc(i); spots[i] = place(r * 1.2, Math.min(0.14, r * 0.4)); }; // biggest raft first, then the bubbles, then the rest
  if (tiny && nb) bspots[0] = place(rb(0) * 1.25, 0.05); if (nc) raft(0); for (let i = tiny ? 1 : 0; i < nb; i++) bspots[i] = place(rb(i) * 1.25, 0.05); for (let i = 1; i < nc; i++) raft(i);
  for (let i = 0; i < nc; i++) {
    const r = rc(i), dr = Math.min(0.14, r * 0.4), at = spots[i]; if (!at) continue;
    // A raft is one lumpy plate broken into pieces that still lie together: each piece reaches from its own middle to the plate's
    // outline or to half way to its neighbour, whichever comes first, with soft corners. Lava glows up through the breaks.
    const a0 = R() * TAU, a1 = R() * TAU, ph = R(), nCell = r > 0.7 ? 4 : r > 0.42 ? 3 : r > 0.3 ? 2 : 1, out = (a) => r * (1 + 0.2 * Math.sin(a * 2 + a0) + 0.08 * Math.sin(a * 3 + a1));
    const mids = [[0, 0]]; if (nCell > 1) { mids.length = 0; for (let k = 0, near = 0.95; k < 400 && mids.length < nCell; k++, near *= 0.996) { const a = R() * TAU, q = r * (0.2 + 0.5 * R()), x = Math.sin(a) * q, z = Math.cos(a) * q; if (mids.every(([u, v]) => Math.hypot(u - x, v - z) > r * near)) mids.push([x, z]); } }
    mids.forEach(([cx, cz], me) => {
      const seg = nCell === 1 ? 8 : nc > 8 ? 9 : 10, th = (0.085 + Math.min(r, 0.7) * 0.1) * (0.85 + R() * 0.4), tx = (R() - 0.5) * 0.12, tz = (R() - 0.5) * 0.12, gap = 0.05;
      const rad = (a) => { const sx = Math.sin(a), cz2 = Math.cos(a); let lo = 0, hi = r * 2; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2, x = cx + sx * m, z = cz + cz2 * m; Math.hypot(x, z) < out(Math.atan2(x, z)) ? lo = m : hi = m; } let inv = lo ** -5;
        mids.forEach(([ox, oz], k) => { if (k === me) return; const dx = ox - cx, dz = oz - cz, D = Math.hypot(dx, dz), c = (sx * dx + cz2 * dz) / D; if (c > 0.05) inv += ((D / 2 - gap) / c) ** -5; }); return inv ** -0.2; };
      const P = [[1.0, 0.1, -0.04, Y], [1.0, 0.0, 0.026, O], [1.0, -0.004, 0.04, D], [0.985, 0, th * 0.66, K], [0.9, 0, th, H], [0.68, 0, th * 1.12, T]], rows = [];
      const at4 = [at[0], at[1], ph, 0], mv = [S, dr, 0], put = (a, k, e, y, c) => { const q = rad(a) * k + e, x = Math.sin(a) * q, z = Math.cos(a) * q; return B.v([at[0] + cx + x, S + y + (y > 0.05 ? tx * x + tz * z : 0), at[1] + cz + z], c, at4, mv); };
      for (const [k, e, y, c] of P) { const row = []; for (let j = 0; j < seg; j++) row.push(put(j / seg * TAU + me, k, e, y, c)); rows.push(row); }
      for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < seg; j++) B.quad(rows[k][j], rows[k][(j + 1) % seg], rows[k + 1][j], rows[k + 1][(j + 1) % seg]);
      const c = put(0, 0, 0, th * 1.16, T), L = rows[rows.length - 1]; for (let j = 0; j < seg; j++) B.idx.push(L[j], L[(j + 1) % seg], c);
    });
  }
  for (let i = 0; i < nb; i++) {
    const r = rb(i), at = bspots[i]; if (!at) continue; const ph = (0.3 + i * 0.382) % 1, per = 3.6, WS = nb > 5 ? 10 : 12, HS = nb > 5 ? 4 : 5, rows = [];
    for (let k = 0; k <= HS; k++) { const e = k / HS * TAU / 4, y = Math.sin(e) * r, q = Math.cos(e) * r + (k ? 0 : r * 0.22), row = []; for (let j = 0; j < WS; j++) { const a = j / WS * TAU; row.push(B.v([at[0] + Math.sin(a) * q, S + (k ? y : -0.03), at[1] + Math.cos(a) * q], Y, [at[0], at[1], ph, 1], [S, 0, per])); } rows.push(row); }
    for (let k = 0; k < HS; k++) for (let j = 0; j < WS; j++) B.quad(rows[k][j], rows[k][(j + 1) % WS], rows[k + 1][j], rows[k + 1][(j + 1) % WS]);
    const rg = [[0.72, -0.02], [0.88, 0.05], [1.04, -0.02]].map(([q, y]) => Array.from({ length: WS }, (_, j) => { const a = j / WS * TAU; return B.v([at[0] + Math.sin(a) * q * r, S + y, at[1] + Math.cos(a) * q * r], Y, [at[0], at[1], ph, 2], [S, 0, per]); }));
    for (let k = 0; k < 2; k++) for (let j = 0; j < WS; j++) B.quad(rg[k + 1][j], rg[k + 1][(j + 1) % WS], rg[k][j], rg[k][(j + 1) % WS]);
    for (let j = 0; j < 3; j++) { const z = r * [0.3, 0.24, 0.2][j], g = new THREE.IcosahedronGeometry(z, 0), p = g.attributes.position, a = j * 2.2 + i, ids = []; for (let k = 0; k < p.count; k++) ids.push(B.v([at[0] + p.getX(k), S + p.getY(k), at[1] + p.getZ(k)], Y, [at[0], at[1], ph, 3], [S, a, per])); B.idx.push(...ids); }
  }
  return B.geo();
}
// Adds a whole pool to a finished group. o: size [w, h, d] metres, seed, crust and bubbles (0 = none, 1 = normal, 2 = twice as many)
export function addLava(group, o) {
  const body = new THREE.Mesh(lavaBody(o.size, o.seed), lavaMat()); body.name = 'lava'; body.castShadow = true; group.add(body);
  if (o.crust !== 0 || o.bubbles !== 0) { const bits = new THREE.Mesh(lavaBits(o.size, o.seed, o), bitsMat()); bits.name = 'lavaBits'; group.add(bits); }
  return body;
}
