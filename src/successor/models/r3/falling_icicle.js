import { Model, THREE, V3, TAU, M, rbox, paint, css, rng, sstep, clamp, mix, smooth } from '../worldkit.js';
import { shadeOf } from '../../../gfx/paletteShades.js';
// Three heavy frozen beams tied by one cross batten underneath, a thick drift of snow sagging over the edges, and five cut-crystal
// icicles hanging from frosted roots, in plain sight at the front and the back. The roots stay on the timber: the ice breaks off below them, falls, shatters and grows out of them again.
const HANG = 1.55, ICE = '#2fb2ec', WOOD = '#b27440';
const PALETTE = [{ key: 'ice', label: 'Ice', design: ICE }, { key: 'wood', label: 'Timber', design: WOOD }]; // painted into textures: build() reads the picked colours itself
const FACET = 52; // ice atlas, in pixels: four facets side by side, then a 48 px strip for broken faces

// ---------- ice: x, z, length, radius, facets, seed, lean of the tip. One hero, a second, three small ones behind and beside
const SET = [
  [0.03, 0.14, 1.32, 0.3, 7, 3, [0.02, 0.01]], [-0.41, 0.2, 0.96, 0.215, 6, 8, [-0.03, 0.02]], [0.43, 0.24, 0.72, 0.18, 6, 12, [0.02, 0.01]],
  [0.24, -0.38, 0.76, 0.19, 6, 5, [0.01, -0.02]], [-0.27, -0.38, 0.58, 0.165, 5, 21, [0, 0]],
];
const PROF = [[0, 1], [0.14, 0.84], [0.36, 0.66], [0.47, 0.47], [0.9, 0.125], [1, 0.01]], SHORT = [[0, 1], [0.14, 0.82], [0.42, 0.62], [0.52, 0.45], [1, 0.01]];
const SKIN = (p, s) => { let j = 1; while (j < p.length - 1 && p[j][0] < s) j++; return mix(p[j - 1][1], p[j][1], (s - p[j - 1][0]) / (p[j][0] - p[j - 1][0])); }; // radius of a profile at s
function paintIce(g, w, h, c) { // each facet: frosted root, one deep heart, bright worn edges; one facet in four has three bubbles frozen inside
  for (let k = 0; k < 4; k++) {
    const x = k * FACET; g.save(); g.beginPath(); g.rect(x, 0, FACET, h); g.clip();
    let q = g.createLinearGradient(0, 0, 0, h); for (const [t, a] of [[0, '#f6fdff'], [0.07, '#dcf7ff'], [0.16, '#79d6fa'], [0.29, ICE], [0.6, '#1f9fe4'], [0.82, '#5fd2f8'], [1, '#e2faff']]) q.addColorStop(t, c(a)); g.fillStyle = q; g.fillRect(x, 0, FACET, h);
    const lens = (cx, y, l, r, col, a) => { g.fillStyle = css(c(col), a); g.beginPath(); g.moveTo(x + cx, y); g.quadraticCurveTo(x + cx + r, y + l * 0.35, x + cx - 3, y + l); g.quadraticCurveTo(x + cx - r, y + l * 0.55, x + cx, y); g.fill(); };
    lens([28, 24, 30, 26][k], 62, 150, 24, '#0d7fd0', 0.42);
    if (k === 1) for (const [a, b, r] of [[20, 104, 5.5], [29, 124, 3.6], [21, 142, 2.8]]) { g.fillStyle = css(c('#eafcff'), 0.85); g.beginPath(); g.ellipse(x + a, b, r, r * 1.2, 0, 0, 7); g.fill(); }
    for (const s of [0, 1]) { q = g.createLinearGradient(x + (s ? FACET : 0), 0, x + (s ? FACET - 9 : 9), 0); for (const [t, a] of [[0, 1], [0.35, 0.55], [1, 0]]) q.addColorStop(t, css(c('#ecfdff'), a)); g.fillStyle = q; g.fillRect(x, 0, FACET, h); }
    g.restore();
  }
  const q = g.createLinearGradient(208, 0, 256, 0); for (const [t, a] of [[0, '#2ba9e8'], [0.5, '#5accf6'], [0.84, '#9be4fd'], [0.9, '#ecfcff'], [1, '#ecfcff']]) q.addColorStop(t, c(a)); g.fillStyle = q; g.fillRect(208, 0, 48, h); // broken face: deep middle, worn rim
}
// A cut crystal spike, root at y = 0, tip at -len. Flat facets with narrow bevelled edges whose shading runs from one facet to the next.
// bevel 0 leaves the bevel strips out: the facets' painted light edges do the job on the small ones.
// from / to keep only a piece of it, closed with a rough bright broken face.
function spike({ len = 1, r = 0.2, n = 6, seed = 1, lean = [0, 0], prof = PROF, twist = 0.35, from = 0, to = 1, jag = 0.03, slope = 0, deep = 1, bevel = 0.016, bubbles = false }) {
  const R = rng(seed * 97 + 5), P = [], N = [], U = [], C = [], ang = [], ws = Array.from({ length: n }, () => 0.8 + R() * 0.45), sum = ws.reduce((a, b) => a + b); let acc = R() * TAU;
  for (const w of ws) { ang.push(acc); acc += w / sum * TAU; }
  const jit = prof.map(() => ang.map(() => [(R() - 0.5) * 0.085, 0.94 + R() * 0.12])), zig = ang.map((_, i) => jag / len * [1, -0.6, 0.35, -1, 0.7, -0.2, 0.1][i % 7] + slope / len * Math.sin(ang[i]));
  const radius = (i, s) => { let j = 1; const S = (k) => prof[k][0] + (k && k < prof.length - 1 ? jit[k][i][0] : 0), Q = (k) => prof[k][1] * (k && k < prof.length - 1 ? jit[k][i][1] : 1); while (j < prof.length - 1 && S(j) < s) j++; return mix(Q(j - 1), Q(j), clamp((s - S(j - 1)) / (S(j) - S(j - 1)))); };
  const rows = [from, ...prof.map((p) => p[0]).filter((s) => s > from + 0.05 && s < to - 0.05), to], last = rows.length - 1;
  const at = (i, j) => { i = (i + n) % n; let s = rows[j]; if (j && j < last) s += jit[prof.findIndex((p) => p[0] === s)][i][0]; else if ((j === 0 && from > 0) || (j === last && to < 1)) s += zig[i]; const a = ang[i] + twist * s, q = radius(i, s) * r; return [V3(Math.sin(a) * q + lean[0] * s * s, -s * len, Math.cos(a) * q + lean[1] * s * s), s]; };
  const tri = (...t) => { for (const q of t) { P.push(q.p.x, q.p.y, q.p.z); N.push(q.n.x, q.n.y, q.n.z); U.push(...q.u); C.push(q.c, q.c, q.c); } }, quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let j = 0; j < last; j++) {
    const row = ang.map((_, i) => {
      const [a, sa] = at(i, j), [b, sb] = at(i + 1, j), [c, sc] = at(i + 1, j + 1), [d, sd] = at(i, j + 1), tip = j === last - 1 && to === 1, w = Math.min(0.2, bevel / Math.max(0.001, a.distanceTo(b))), w2 = tip ? 0 : Math.min(0.2, bevel / Math.max(0.001, d.distanceTo(c)));
      const flat = c.clone().sub(a).cross(b.clone().sub(d)).normalize(), tone = [1.05, 0.88, 1.12, 0.95, 1.0, 0.84, 1.08][i % 7]; // neighbours differ, so the cut shows in flat light too
      const v = (p, q, f, s) => { const g = ang[i] + f * ws[i] / sum * TAU; return { p: p.clone().lerp(q, f), n: V3(Math.sin(g), 0, Math.cos(g)).multiplyScalar(0.14).addScaledVector(flat, 0.88).normalize(), u: [([0, bubbles ? 1 : 3, 2, 3, 0, 2, 3][i] * FACET + 1 + f * 50) / 256, 1 - clamp(s * deep, 0.004, 0.996)], c: tone }; };
      const q = [v(a, b, w, sa), v(d, c, w2, sd), v(d, c, 1 - w2, sc), v(a, b, 1 - w, sb)]; quad(...q); return q;
    });
    if (bevel) row.forEach((a, i) => { const b = row[(i + 1) % n], E = (q) => ({ ...q, c: 1.15 }); const T = [E(a[3]), E(a[2]), E(b[1]), E(b[0])]; if (j === last - 1 && to === 1) tri(T[0], T[1], T[3]); else quad(...T); });
  }
  const cap = (j, up) => { const L = ang.map((_, i) => at(i, j)[0]), m = L.reduce((a, b) => a.add(b), V3()).divideScalar(n); m.y += up * jag * 0.9; L.forEach((p, i) => { const q = L[(i + 1) % n], t = up > 0 ? [m, p, q] : [m, q, p], nn = t[1].clone().sub(m).cross(t[2].clone().sub(m)).normalize().multiplyScalar(0.4).add(V3(0, up * 0.7, 0)).normalize(); tri(...t.map((p, k) => ({ p, n: nn, u: [(k ? 252 : 211) / 256, 1 - ((i % 7) * 32 + (k ? (k === 1 ? 2 : 30) : 16)) / 256], c: 0.84 }))); }); };
  if (from > 0) cap(0, 1); if (to < 1) cap(last, -1);
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g;
}
// Only the glints, on black, added to the paint: a few broad slanted windows of light. A flat facet lights up whole, then goes out, as the camera moves.
function iceEnv() {
  const t = paint('fiEnv', 256, 128, 0, (g, w, h) => { g.fillStyle = '#04121c'; g.fillRect(0, 0, w, h); g.filter = 'blur(1.5px)'; g.fillStyle = '#e8fbff';
    for (const [x, l] of [[34, 15], [74, 9], [112, 17], [160, 10], [198, 16], [240, 11]]) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x + l, 10); g.lineTo(x + l - 9, 108); g.lineTo(x - 9, 108); g.fill(); } g.filter = 'none'; }, { repeat: false });
  if (t) t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
const mats = new Map();
function iceMat(pick) {
  if (mats.has(pick)) return mats.get(pick); const c = (h) => shadeOf(h, ICE, pick);
  const src = M(0xffffff, { kind: 'gloss', tex: paint('fiIce' + (pick || ''), 256, 256, 0, (g, w, h) => paintIce(g, w, h, c), { repeat: false }), glow: 0.6, rim: 0.7 }), m = src.clone();
  m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; m.userData = { ...src.userData }; m.envMap = iceEnv(); m.combine = THREE.AddOperation; m.reflectivity = 0.44; m.shininess = 90; m.specular.set(0xffffff); mats.set(pick, m); return m;
}

// ---------- ledge: one 256 px picture. Rows 0..88 long grain (two beams' faces), 88..128 batten and undersides, 128..188 three sawn ends, 192..256 snow
const LX = 176; // pixels a metre along the grain
function paintLedge(g, w, h, c) {
  const DARK = c('#5c3120'), LIGHT = c('#f0bd7c'), R = rng(17);
  const face = (y, H, base) => { g.save(); g.beginPath(); g.rect(0, y, w, H); g.clip(); g.fillStyle = base; g.fillRect(0, y, w, H);
    for (let i = 0; i < 7; i++) { const yy = y + H * (i + 0.5) / 7, a = R() * 90 - 20, l = 90 + R() * 140, k = 2 + R() * 3; g.fillStyle = css(i % 2 ? LIGHT : DARK, 0.2); g.beginPath(); g.moveTo(a, yy); g.quadraticCurveTo(a + l / 2, yy - k, a + l, yy); g.quadraticCurveTo(a + l / 2, yy + k, a, yy); g.fill(); }
    const q = g.createLinearGradient(0, y, 0, y + H); for (const [t, a, col] of [[0, 0.75, LIGHT], [0.09, 0.3, LIGHT], [0.2, 0, LIGHT], [0.7, 0, DARK], [0.92, 0.4, DARK], [1, 0.15, DARK]]) q.addColorStop(t, css(col, a)); g.fillStyle = q; g.fillRect(0, y, w, H); g.restore(); };
  face(0, 44, c(WOOD)); face(44, 44, c('#a4673a')); face(88, 40, c('#8d5533'));
  g.strokeStyle = css(DARK, 0.65); g.lineWidth = 2; g.lineCap = 'round'; for (const [x, y, l] of [[0, 25, 46], [190, 18, 66], [20, 70, 58]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y + 1); g.stroke(); } // drying cracks
  for (let k = 0; k < 3; k++) { // sawn ends: three quiet growth rings and a bright worn edge
    const x = k * 84, y = 128, W = 84, H = 60, cx = x + [36, 50, 40][k], cy = y + [36, 30, 24][k]; g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.fillStyle = c('#d0935a'); g.fillRect(x, y, W, H);
    g.lineWidth = 3; g.strokeStyle = css(c('#b0713f'), 0.5); for (const r of [12, 26, 42]) { g.beginPath(); g.ellipse(cx, cy, r * 1.1, r * 0.8, 0.2 * k, 0, 7); g.stroke(); }
    g.strokeStyle = css(LIGHT, 0.85); g.lineWidth = 7; g.strokeRect(x, y, W, H); g.strokeStyle = css(DARK, 0.28); g.lineWidth = 4; g.strokeRect(x + 6, y + 6, W - 12, H - 12); g.restore();
  }
  g.fillStyle = '#ffffff'; g.fillRect(0, 188, w, 68); // snow. Left half: the top seen from above, with two long wind drifts, crisp at the crest and fading out below. Right half: the sides
  for (const [x, y, l, k] of [[24, 211, 62, 15], [52, 229, 58, 13]]) { const q = g.createLinearGradient(0, y - 3, 0, y + k * 0.75); q.addColorStop(0, 'rgba(150,196,244,0.42)'); q.addColorStop(1, 'rgba(150,196,244,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x, y + 2); g.bezierCurveTo(x + l * 0.3, y - 7, x + l * 0.6, y + 4, x + l, y - 1); g.quadraticCurveTo(x + l * 0.55, y + k * 1.7, x, y + 2); g.fill(); }
}
// The self light is painted as well: a touch of its own colour on the wood, clear blue on the snow, so snow in shade turns blue and never grey.
function ledgeMat(pick) {
  const k = 'w' + pick; if (mats.has(k)) return mats.get(k); const draw = (g, w, h) => paintLedge(g, w, h, (q) => shadeOf(q, WOOD, pick));
  const src = M(0xffffff, { tex: paint('fiLedge' + (pick || ''), 256, 256, 0, draw, { repeat: false }), emissive: 0xffffff, glow: 1, rim: 0.12 }), m = src.clone();
  m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; m.userData = { ...src.userData };
  m.emissiveMap = paint('fiLedgeLight' + (pick || ''), 256, 256, 0, (g, w, h) => { draw(g, w, h); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, w, 188); g.fillStyle = '#4580b8'; g.fillRect(0, 188, 136, 68); const q = g.createLinearGradient(0, 192, 0, 232); q.addColorStop(0, '#4580b8'); q.addColorStop(1, '#5ba3d8'); g.fillStyle = q; g.fillRect(136, 188, 120, 68); }, { repeat: false }); mats.set(k, m); return m;
}
// squared timber lying along Z: crisp 2 cm bevels, long grain on its sides, a sawn end at both ends
function beam(w, h, len, k, row = 0) {
  const g = rbox(w, h, len, 0.02, { seg: 1 }), p = g.attributes.position, uv = g.attributes.uv; g.translate(0, -h / 2, 0);
  for (let i = 0; i < p.count; i++) { const f = i >> 4, x = p.getX(i), y = p.getY(i), z = p.getZ(i); // rbox gives 16 corners to each of its faces: +x -x +y -y +z -z
    if (f > 3) uv.setXY(i, ((k % 3) * 84 + 42 + x / w * 80) / 256, 1 - (158 - y / h * 56) / 256);
    else { const R = f === 3 ? [88, 40] : row === 2 ? [88, 40] : [(k + f) % 2 * 44, 44], v = f < 2 ? 0.5 - y / h : 0.5 + x / w * 0.9; uv.setXY(i, (128 + z * LX + (k % 2 ? 3 : -3)) / 256, 1 - (R[0] + 1 + v * (R[1] - 2)) / 256); } }
  const I = Array.from(g.index.array); g.setIndex(I.filter((_, i) => I[i - i % 3] >> 4 !== 2)); return g; // the top is always covered: by snow, or by the beam above
}
// Snow: a flat top to stand on, a soft shoulder, and heavy rounded tongues slumping over the timber. No two alike, with calm stretches between, so it never turns into a row of scallops.
const SAG = [ // from the front left corner round to the right: [width, how far it hangs]
  [0.7, 0], [1.5, 0.17], [0.9, 0.015], [1.1, 0.09], [1.3, 0.16], [0.9, 0], [1.2, 0.07], [0.8, 0.015], [1.6, 0.18], [1.0, 0.06], [1.0, 0], [1.2, 0.13], [0.8, 0.015], [1.0, 0.05], [1.5, 0.18], [0.7, 0.06],
];
function snow() {
  const H = 0.668, tot = SAG.reduce((a, q) => a + q[0], 0), cols = []; let acc = 0;
  const edge = (t) => { const a = (t % 1) * 4, s = Math.floor(a), f = (a - s) * 2 - 1, k = Math.max(0, (Math.abs(f) - 0.78) / 0.22), e = f * (1 - 0.04 * k * k), o = 1 - 0.07 * k * k; return [[e, o], [o, -e], [-e, -o], [-o, e]][s].map((x) => x * H); };
  SAG.forEach(([w, d], q) => { const m = d > 0.12 ? 6 : d > 0.02 ? 4 : 2; for (let i = 0; i < m; i++) { const f = (1 - Math.cos(i / m * Math.PI)) / 2 * 0.4 + i / m * 0.6; const h = f ** [1.5, 0.66, 1.25, 0.75][q % 4]; cols.push([edge((acc + f * w) / tot), 0.012 + d * (1 - Math.abs(2 * h - 1) ** 2.4) ** 0.75]); } acc += w; });
  const n = cols.length, RINGS = [[0.9, 1.95, 0, 0], [0.99, 1.915, 0.05, 0.02], [1.035, 1.85, 0.12, 0.3], [1.035, 1.85, 0.12, 0.3], [1.035, 1.785, 0.2, 0.85], [1.005, 1.75, 0.12, 1], [0.92, 1.77, 0, 0.8]]; // factor of the outline, height, bulge and drop under a tongue
  const P = [], I = [], C = [], U = [], top = new THREE.Color('#ffffff'), low = new THREE.Color('#b4d9fb'), c = new THREE.Color();
  const put = (x, y, z, k, side) => { P.push(x, y, z); c.copy(top).lerp(low, k); C.push(c.r, c.g, c.b); U.push(side ? 0.8 : 0.03 + (x + 0.75) * 0.29, side ? 0.25 - 0.045 * (side - 3) : 0.225 - (z + 0.75) * 0.125); };
  RINGS.forEach(([f, y, b, w], j) => { for (const [[x, z], d] of cols) { const o = f + b * d; put(x * o, y - d * w, z * o, [0, 0.04, 0.2, 0.2, 0.6, 1, 1][j], j > 2 ? j : 0); } });
  put(0, 1.957, 0, 0);
  for (let j = 0; j < RINGS.length - 1; j++) if (j !== 2) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b + n, a + n, a, b, b + n); }
  for (let i = 0; i < n; i++) I.push(RINGS.length * n, (i + 1) % n, i);
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  const A = V3().fromArray(P, 0), B = V3().fromArray(P, 3), D = V3().fromArray(P, RINGS.length * n * 3); if (B.sub(D).cross(A.sub(D)).y < 0) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); return smooth(g, -1);
}

// ---------- the broken pieces. node: [where it lies, how high it flies, spin, pieces: [spike options, turn, offset]]
const [HERO, SECOND] = SET.map(([, , len, r, n, seed, lean], i) => ({ len, r, n, seed, lean, prof: i ? SHORT : PROF, bubbles: true }));
const SHARDS = [
  { at: [0.36, 0.3], fly: 0.42, spin: [2.2, 0.8, -3.4], list: [[{ ...HERO, from: 0.12, to: 0.42 }, [1.3, 1.0, 0.3], [0, 0]], [{ len: 0.36, r: 0.09, n: 4, seed: 31, prof: SHORT, from: 0.3 }, [1.35, 2.2, 0], [0.22, 0.2]]] },
  { at: [-0.36, 0.3], fly: 0.55, spin: [-3, 1.2, 2.6], list: [[{ ...HERO, from: 0.45, to: 0.74 }, [1.42, 0.75, 0], [0, 0]], [{ len: 0.32, r: 0.085, n: 4, seed: 33, prof: SHORT, from: 0.3 }, [1.35, 0.3, 0.7], [-0.24, 0.18]]] },
  { at: [0.22, -0.4], fly: 0.62, spin: [-2.4, -1, -2.8], list: [[{ ...SECOND, from: 0.1, to: 0.5 }, [1.36, 2.0, 0], [0, 0]], [{ ...HERO, from: 0.76, to: 1 }, [1.45, 0.4, 0], [0.24, 0.12]]] },
  { at: [-0.4, -0.36], fly: 0.36, spin: [2.8, -1.4, 2.2], list: [[{ ...SECOND, from: 0.5, to: 1 }, [1.42, -2.4, 0], [0, 0]]] },
];
function piece([o, r, [x, z]]) { const g = spike({ jag: 0.05, slope: 0.07, bevel: 0, ...o }); g.computeBoundingBox(); const c = g.boundingBox.getCenter(V3()); g.translate(-c.x, -c.y, -c.z); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r, 'YXZ'))); g.computeBoundingBox(); g.translate(x, -g.boundingBox.min.y - 0.012, z); return g; }

// ---------- motion. Each pose may be called by the game on its own; s = seconds since it began
const G = 40, SHAKE = 0.45, GROW = 0.7; // legacy gravity, warning and growth
const parts = (group) => ({ drop: group.getObjectByName('drop'), sh: group.getObjectByName('shards') });
const rest = (d) => { d.visible = true; d.position.set(0, HANG, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); };
export function poseShake(group, s) { const { drop } = parts(group); rest(drop); const k = sstep(0, SHAKE * 0.7, s), slip = sstep(SHAKE - 0.09, SHAKE - 0.04, s); drop.rotation.z = Math.sin(s * 70) * 0.045 * k; drop.rotation.x = Math.cos(s * 57) * 0.022 * k; drop.position.x = Math.sin(s * 70) * 0.012 * k; drop.position.y = HANG - 0.045 * slip; } // rattles harder, then cracks loose with a short slip
export function poseShatter(group, s, life = 3.2) { // the pieces jump apart, bounce once, lie still, then sink and melt
  const { drop, sh } = parts(group); drop.visible = false; sh.visible = s < life; const melt = sstep(life - 0.6, life, s);
  SHARDS.forEach((q, i) => { const n = sh.getObjectByName('shard' + i), T = q.fly, f = clamp(s / T), b = clamp((s - T) / 0.2), out = 1 - (1 - f) ** 2.1, y0 = [0.85, 0.3, 0.6, 0.35][i], h = s < T ? y0 * (1 - f) + 4 * (0.55 + i % 2 * 0.2) * f * (1 - f) : b < 1 ? 0.2 * 4 * b * (1 - b) * 0.35 : 0;
    n.position.set(q.at[0] * mix(0.42, 0.93 + 0.07 * b, out), h - 0.05 * melt, q.at[1] * mix(0.42, 0.93 + 0.07 * b, out)); n.rotation.set(...q.spin.map((a) => a * (1 - f) + (b > 0 && b < 1 ? Math.sin(b * Math.PI) * 0.05 * Math.sign(a) : 0))); n.scale.set(mix(1, 0.6, melt), mix(1, 0.05, melt), mix(1, 0.6, melt)); });
}
export function poseGrow(group, k) { const { drop, sh } = parts(group); rest(drop); sh.visible = false; k = clamp(k); const e = 1 - (1 - k) ** 2.4, o = Math.sin(clamp((k - 0.55) / 0.45) * Math.PI) * 0.05, w = 0.6 + 0.4 * sstep(0, 0.6, k); drop.scale.set(w, Math.max(0.02, e + o), w); }

export default {
  id: 'falling_icicle', label: 'Icicle Drop', family: 'Hazards', size: [1.4, 1.95, 1.4], palette: PALETTE,
  build(opts = {}) {
    const pick = opts.palette || opts.$look?.palette || {}, m = new Model(), ice = iceMat(pick.ice), ledge = ledgeMat(pick.wood), fallen = opts.state === 'fallen';
    [[-0.422, 1.25, 0], [0, 1.31, 0.005], [0.422, 1.23, -0.01]].forEach(([x, len, z], i) => m.add(beam(0.424, 0.23, len, i), ledge, { p: [x, 1.655, z], r: [0, 0, [0.02, -0.012, -0.02][i]] }));
    m.add(beam(0.15, 0.09, 1.2, 1, 2), ledge, { p: [0, 1.51, -0.13], r: [0, Math.PI / 2, 0] });
    m.add(snow(), ledge, { ao: false });
    const drop = m.node('drop', [0, HANG, 0]), sh = m.node('shards');
    SET.forEach(([x, z, len, r, n, seed, lean], i) => {
      const y = 1.555, o = { r, n, seed, lean, prof: i ? SHORT : PROF, bevel: i < 2 ? 0.016 : 0, bubbles: i < 2 };
      m.add(spike({ ...o, len, from: 0.012, jag: 0.012 }), ice, { in: drop, p: [x, y - 0.03 - HANG, z], ao: false });
      const D = i < 2 ? 0.2 : 0.16, near = SKIN(o.prof, (D - 0.05) / len) + 0.045; // the frosted root that stays behind, closing snugly round the ice
      m.add(spike({ ...o, bevel: 0, len: D, lean: [0, 0], twist: 0.35 * D / len, prof: [[0, Math.min(1.24, (0.625 - Math.abs(x)) / r, (0.61 - Math.abs(z)) / r)], [0.4, 1.04], [1, near], [1.5, near]], to: 0.86, jag: 0.07, deep: 0.27, bubbles: false }), ice, { p: [x, y + 0.02, z], ao: false });
    });
    SHARDS.forEach((q, i) => { const n = m.node('shard' + i, [q.at[0], 0, q.at[1]], sh); for (const l of q.list) m.add(piece(l), ice, { in: n, ao: false }); });
    const g = m.done({ ao: 0.45, ground: false }); drop.visible = !fallen; sh.visible = fallen; return g;
  },
  // the whole act: hang, rattle, drop, stick for a blink, shatter, melt, grow out of the roots again
  animate(group, t, opts = {}) {
    if (opts.state === 'fallen') return; const T = ((t % 6) + 6) % 6, S = 1.2, F = S + SHAKE, D = 0.42, L = F + Math.sqrt(2 * D / G), B = L + 0.07, E = B + 3.2, { drop, sh } = parts(group);
    if (T >= B && T < E) return poseShatter(group, T - B);
    if (T >= E) return poseGrow(group, (T - E) / GROW);
    rest(drop); sh.visible = false;
    if (T >= S && T < F) poseShake(group, T - S); else if (T >= F && T < L) drop.position.y = HANG - 0.045 - G / 2 * (T - F) ** 2; else if (T >= L) { drop.position.y = HANG - 0.045 - D; drop.rotation.z = Math.sin((T - L) * 90) * 0.03; }
  },
  variants: [{ label: 'Hanging', opts: {} }, { label: 'Fallen', opts: { state: 'fallen' } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [1.4, 0.4, 1.4], pos: [0, 1.55, 0], note: 'solid, stand on the snow' },
    ...(opts.state === 'fallen' ? [] : [[[0.2, 0.72], [0.03, 0.83, 0.14], 'big icicle'], [[0.1, 0.55], [0.04, 0.28, 0.15], 'its tip'], [[0.13, 0.86], [-0.42, 0.69, 0.21], 'second icicle'], [[0.11, 0.62], [0.44, 0.93, 0.24], 'right icicle']].map(([size, pos, n]) => ({ type: 'cylinder', size, pos, hurts: true, note: n + ', moves with the falling part' })).concat({ type: 'box', size: [0.74, 0.64, 0.2], pos: [-0.01, 0.91, -0.385], hurts: true, note: 'both back icicles, moves with the falling part; the gap between them is too narrow for Pip' })),
  ],
  blurb: 'A snowy ledge of three frozen beams with five cut-ice icicles hanging under it, one of them big. The five spikes, the snow slab you can stand on and the shake, drop, shatter and regrow all come from the old model.',
  notes: 'The ice rattles, breaks off below its frosted roots, sticks in the ground for a blink, shatters into pieces of the same ice, melts and grows back out of the roots. Its flat facets light up and go out as the camera moves. The snow is solid and you can stand on it. The icicles hurt, and the broken pieces are only for show.',
};
