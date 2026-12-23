// Oil Puddle: a plump, glossy violet-brown slick with a rolled edge, soft rainbow swirls and a few stray drops.
import { THREE, TAU, Model, M, V3, skinGrid, clamp, mix, sstep, rng } from '../worldkit.js';
import { addFire, animateFire } from './_fire.js';

const time = { value: 0 }, MATS = {};
// Glossy paint plus: rainbow film in soft patches (metres, slowly kneading), a violet sheen on the rolled edge, cartoon glints.
function oilMat(hot) {
  const key = hot ? 'hot' : 'cold'; if (MATS[key]) return MATS[key];
  const base = M(hot ? 0x6a1420 : 0x451a4e, { kind: 'gloss', reflect: 0.01, rim: 0.35, glow: 0.2 }), m = MATS[key] = base.clone(); m.userData = { ...base.userData };
  m.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); s.uniforms.uOilT = time;
    s.vertexShader = 'varying vec2 vOP; varying vec3 vON;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = uv; vON = normal;');
    s.fragmentShader = `uniform float uOilT; varying vec2 vOP; varying vec3 vON;
      float oh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float on(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(oh(i), oh(i + vec2(1, 0)), f.x), mix(oh(i + vec2(0, 1)), oh(i + vec2(1, 1)), f.x), f.y); }
      vec3 oilHue(float h) { h = fract(h) * 5.0; vec3 a = vec3(0.90, 0.16, 0.52), b = vec3(1.0, 0.50, 0.16), c = vec3(0.30, 0.82, 0.30), d = vec3(0.08, 0.66, 0.78), e = vec3(0.34, 0.24, 0.92);
        return h < 1.0 ? mix(a, b, h) : h < 2.0 ? mix(b, c, h - 1.0) : h < 3.0 ? mix(c, d, h - 2.0) : h < 4.0 ? mix(d, e, h - 3.0) : mix(e, a, h - 4.0); }
      ` + s.fragmentShader.replace('#include <emissivemap_fragment>', `
      { vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * vOP * 1.25; float t = uOilT; vec2 w = vec2(on(p + vec2(3.1, t * 0.08)), on(p + vec2(t * 0.07, 17.7))) - 0.5;
        float f = on(p * 0.9 + w * 2.4 + 5.0), flat_ = smoothstep(0.93, 0.995, vON.y) * step(vOP.x, 500.0);
        float mask = smoothstep(0.40, 0.56, on(p * 0.95 + w * 1.8 + vec2(31.0, t * 0.04))) * flat_ * ${hot ? '0.12' : '0.8'};
        vec3 film = oilHue(f * 2.6 + t * 0.03); diffuseColor.rgb = mix(diffuseColor.rgb, film, mask * 0.62); totalEmissiveRadiance = diffuseColor.rgb * 0.22;
        ${hot ? 'totalEmissiveRadiance += vec3(0.95, 0.20, 0.0) * (0.16 + 0.3 * smoothstep(0.36, 0.44, f) + 0.5 * smoothstep(0.54, 0.62, f));' : ''}
        float sk = on(p * 0.75 + w * 0.8 + vec2(47.0, 3.0)); totalEmissiveRadiance += vec3(0.62, 0.46, 0.86) * smoothstep(0.65, 0.70, sk) * flat_ * ${hot ? '0.0' : '0.34'}; // soft patches of sky lying on the skin
        float g = dot(normalize(vON), normalize(vec3(-0.55, 0.62, 0.55))); totalEmissiveRadiance += vec3(1.0, 0.93, 1.0) * smoothstep(0.955, 0.985, g) * 0.85;
        totalEmissiveRadiance += ${hot ? 'vec3(0.75, 0.22, 0.05)' : 'vec3(0.30, 0.16, 0.42)'} * (1.0 - flat_) * smoothstep(0.1, 0.9, vON.y) * 0.55; }`); // the rolled edge is lighter, so it reads as raised
  };
  m.customProgramCacheKey = () => 'tbOil' + key; return m;
}

// Main outline: a very round box with lazy bulges about 1 m apart, so a long slick gets more bulges instead of longer ones.
function outline(w, d, seed) {
  const R = rng(seed * 31 + 7), r = Math.min(w, d) * 0.47, a = w / 2 - r, b = d / 2 - r, L = 4 * (a + b) + TAU * r, n = Math.max(5, Math.round(L / 1.15)), amp = Math.min(0.1, r * 0.12), p1 = R() * TAU, p2 = R() * TAU;
  const at = (s) => { let x = ((s % 1) + 1) % 1 * L, px, pz, nx, nz; const q = r * TAU / 4;
    // straight then a quarter turn, four times: +z end first
    const seq = [[2 * a, 0], [q, 1], [2 * b, 0], [q, 1], [2 * a, 0], [q, 1], [2 * b, 0], [q, 1]]; let i = 0; while (i < 7 && x > seq[i][0]) x -= seq[i++][0]; const k = i >> 1, turn = i & 1, f = seq[i][0] ? x / seq[i][0] : 0, hw = k & 1 ? b : a, hd = k & 1 ? a : b;
    if (!turn) { nx = 0; nz = 1; px = mix(-hw, hw, f); pz = hd + r; } else { nx = Math.sin(f * TAU / 4); nz = Math.cos(f * TAU / 4); px = hw + nx * r; pz = hd + nz * r; }
    const c = [1, 0, -1, 0][k], S = [0, 1, 0, -1][k], out = [px * c + pz * S, -px * S + pz * c, nx * c + nz * S, -nx * S + nz * c];
    const v = amp * (0.62 * Math.sin(s * TAU * n + p1) + 0.45 * Math.sin(s * TAU * Math.max(2, Math.round(n * 0.6)) + p2)) - amp * 0.45; return [out[0] + out[2] * v, out[1] + out[3] * v, out[2], out[3]]; };
  return { at, L, r };
}
const cap = 0.105; // height of the rolled edge
// Rolled edge (a fat tube of surface tension), then a shallow dish that swells again in the middle.
const EDGE = [[-0.05, 0], [0.0, 0.026], [-0.005, 0.062], [-0.05, 0.095], [-0.11, cap], [-0.18, 0.096], [-0.27, 0.085]];
function pool(w, d, seed) {
  const O = outline(w, d, seed), seg = clamp(Math.round(O.L / 0.15), 36, 84), pts = Array.from({ length: seg }, (_, i) => O.at(i / seg)), E = EDGE.length;
  const inner = [[0.76, 0.094], [0.46, 0.112], [0.14, 0.12]], ax = Math.max(0, w - d) / 2, az = Math.max(0, d - w) / 2, rows = E + inner.length - 1, k = clamp(O.r / 0.8, 0.5, 1.4);
  const g = skinGrid(seg, rows, (u, v) => { const [x, z, nx, nz] = pts[Math.round(u * seg) % seg], j = Math.round(v * rows); if (j < E) { const [o, y] = EDGE[j]; return V3(x + nx * o * k, y, z + nz * o * k); }
    const [q, y] = inner[j - E], o = -0.27 * k, X = x + nx * o, Z = z + nz * o, sx = clamp(X, -ax, ax), sz = clamp(Z, -az, az); return V3(mix(sx, X, q), y, mix(sz, Z, q)); }, { capB: true }); // rings shrink onto the puddle's spine
  return xzUV(g, seed);
}
const xzUV = (g, seed) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) + seed * 5.3, p.getZ(i) + seed * 3.1); return g; };
function drop(r, seed) { // a stray blob: same rolled skin, but domed
  const a = seed * 1.7, h = Math.min(0.1, r * 0.55), P = [[0.9, 0], [1, 0.25], [0.93, 0.55], [0.7, 0.85], [0.36, 1.04], [0.05, 1.12]];
  return skinGrid(14, P.length - 1, (u, v) => { const [q, y] = P[Math.round(v * (P.length - 1))], t = u * TAU, k = r * q * (1 + 0.1 * Math.sin(2 * t + a)); return V3(Math.sin(t) * k, y * h, Math.cos(t) * k); }, { capB: true });
}
// Free corners outside the round outline are where the strays land. Always inside the footprint.
function strays(w, d) { const s = clamp(Math.min(w, d) / 2, 0.55, 1.5), c = (sx, sz, r) => [sx * (w / 2 - r - 0.015), sz * (d / 2 - r - 0.015), r]; return [c(1, 1, 0.15 * s), c(-1, -1, 0.12 * s), c(-1, 1, 0.09 * s)]; }
function fires(w, d) { // [x, z, r, h, kind]: one to six flames spread along the slick, biggest near the middle
  const long = Math.max(w, d), wide = Math.min(w, d), R = rng(5), out = [], two = wide > 2.4 ? 2 : 1, n = clamp(Math.round(long / 1.25), 1, two > 1 ? 3 : 5);
  for (let i = 0; i < n; i++) for (let j = 0; j < two; j++) { const p = ((i + 0.5) / n - 0.5) * (long - 0.7), q = (two > 1 ? (j - 0.5) * wide * 0.46 : (i % 2 - 0.5) * wide * 0.16) + (R() - 0.5) * 0.1, big = (i + j) % 2 === 0, r = Math.min(0.5, wide * 0.23) * (big ? 1.08 : 0.72); out.push([w >= d ? p : q, w >= d ? q : p, r, r * (big ? 2.5 : 2.2), 'bowl']); }
  if (n < 2 || (n < 3 && two < 2)) for (const [a, b, r] of [[0.31, 0.22, 0.11], [-0.33, 0.12, 0.13], [0.05, -0.34, 0.1]].slice(0, 2 + (n < 2))) out.push([a * w, b * d, r * wide * 0.8, r * wide * 2, 'small']);
  return out;
}

export default {
  id: 'elem_oil_puddle', label: 'Oil Puddle', family: 'Hazards', size: [2, 0.1, 2],
  build(opts = {}) {
    const [w, , d] = opts.size || [2, 0.1, 2], seed = opts.seed || 1, st = opts.state || 'oil', m = new Model();
    if (st !== 'burnt') { const oil = m.node('oil'), mat = oilMat(st === 'burning');
      m.add(pool(w, d, seed), mat, { in: oil, ao: false, shadow: false }); strays(w, d).forEach(([x, z, r], i) => { const g = drop(r, seed + i); g.translate(x, 0, z); m.add(xzUV(g, seed + 200), mat, { in: oil, ao: false, shadow: false }); }); }
    if (st === 'burning') fires(w, d).forEach(([x, z, r, h, kind], i) => addFire(m, kind, { name: 'flame' + i, p: [x, 0.09, z], r, h, a: 1.2 + i * 2.1, seed: i + 1, detail: w * d > 5 ? 0.68 : 0.85 }));
    return m.done();
  },
  animate(group, t) { time.value = t; group.children.forEach((c, i) => { if (c.name.startsWith('flame')) animateFire(c, t + i * 0.53); }); },
  variants: [
    { label: 'Normal, 2 x 2', opts: {} },
    { label: 'Burning', opts: { state: 'burning' } },
    { label: 'Long, 6 x 1.6', opts: { size: [6, 0.1, 1.6] } },
    { label: 'Big, 5 x 4', opts: { size: [5, 0.1, 4] } },
    { label: 'Big, burning', opts: { size: [5, 0.1, 4], state: 'burning' } },
    { label: 'Long, burning', opts: { size: [6, 0.1, 1.6], state: 'burning' } },
  ],
  hitbox: (o = {}) => { const [w, , d] = o.size || [2, 0.1, 2], hot = o.state === 'burning';
    return [{ type: 'box', size: [w * 0.94, 0.12, d * 0.94], sensor: true, note: 'touch only: slippery to walk through' }, ...(hot ? [{ type: 'box', size: [w * 0.84, 0.9, d * 0.84], sensor: true, hurts: true, note: 'fire, only while burning' }] : [])]; },
  notes: 'A plump, shiny slick with a rolled edge, soft rainbow swirls that slowly turn, and a few stray drops. You walk through it and slip. Any flame sets it alight: the oil glows from below and fire dances on top until it is used up.',
};
