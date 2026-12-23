// Ribbon Moon. One idea: a real little moon, bent into a loop, that somebody gift wrapped. Creamy lilac rock with shallow
// craters, star crystals, mushrooms and moss cushions; one broad satin ribbon winds slowly round and round it and is tied in a big bow.
// The game's gravity pulls toward the centre line of a round band, 2 m from its middle to its skin, all the way round, so EVERY
// side is ground. The rock therefore stays within a few centimetres of r = 2 (craters are at most 7 cm from rim to floor).
//
// The path is the same formula as MoonPath in src/play/surfaceMoon.js.
import { Model, M, V3, TAU, THREE, smooth, paint, starPts, roundPath, clamp, css, mix, sstep, rng, lathe, pillow, heartPts, softBlobs } from '../worldkit.js';

const R = 2, P = TAU * R;              // band radius, and the way round it in metres
const HALF = 0.95, PIPE = 0.085;       // half the ribbon's width, thickness of the piping along its edges
const TILE = 3.8;                      // metres of ribbon per painted repeat (a star and two arrows)
const STYLES = {
  // rock: cream on the heights, lilac in the hollows, deep in the crater floors, blush here and there. Then ribbon, piping, crystals, plants.
  lagoon: { glow: '#a585d8', hi: '#ffefd8', lo: '#cdb4ec', deep: '#9478d4', blush: '#f6c6dc', silk: '#0b989c', silkHi: '#3fc8bc', silkLo: '#0a7690', pipe: '#ffe2a0', star: '#fff3c4', arrow: '#8cecd8', gem: '#ffd95e', gem2: '#ff9fcf', cap: '#ff7fa8', moss: '#8fdcb4' },
  sherbet: { glow: '#62b89c', hi: '#fffbe6', lo: '#aee6d0', deep: '#6cc4b4', blush: '#f3f0b8', silk: '#d93a86', silkHi: '#f56fab', silkLo: '#b42a78', pipe: '#fff0c4', star: '#fff3c4', arrow: '#ff9cc6', gem: '#ffd95e', gem2: '#ffa6d0', cap: '#8f6be0', moss: '#a8dc86' },
  midnight: { glow: '#6a74e0', hi: '#dde2fb', lo: '#98a2e8', deep: '#6b74cc', blush: '#c4a4ee', silk: '#6a3cc4', silkHi: '#9468e8', silkLo: '#5230a4', pipe: '#ffd27a', star: '#ffe9a0', arrow: '#b08cf6', gem: '#8fe9ff', gem2: '#ffb0dc', cap: '#ffb648', moss: '#7fc6e8' },
};
const styleOf = (o) => (STYLES[o.style] ? o.style : 'lagoon');

// ------------------------------------------------------------------ the path
const point = (o, t) => { const a = t * TAU, l = clamp(+o.lengthFactor || 1, 0.9, 1.5); return o.path === 'eight' ? V3(14 * l * Math.sin(a), 6 - 4 * Math.cos(a), 9 * Math.sin(2 * a)) : V3(9 * l * Math.sin(a), R, 9 * Math.cos(a)); };
// Measure the loop once, then ask for frames at any distance d along it (metres, wraps round):
// centre p, tangent T, side S, up U. It never twists: U always leans to the sky.
function route(o) {
  const K = 1440, len = [0], Q = Array.from({ length: K + 1 }, (_, i) => point(o, i % K / K)); for (let i = 1; i <= K; i++) len.push(len[i - 1] + Q[i].distanceTo(Q[i - 1]));
  const L = len[K];
  const at = (d) => { d = ((d % L) + L) % L; let a = 0, b = K; while (b - a > 1) { const c = (a + b) >> 1; len[c] <= d ? a = c : b = c; }
    const t = (a + (d - len[a]) / (len[b] - len[a])) / K, T = point(o, t + 1e-4).sub(point(o, t - 1e-4)).normalize(), U = V3(0, 1, 0).addScaledVector(T, -T.y).normalize(); return { p: point(o, t), T, U, S: T.clone().cross(U), d }; };
  return { L, at };
}
// The skin as a map: d metres along the loop, w metres round the band (0 on top, positive to the outside of the ring).
// Everything on the moon is laid out on this map and then wrapped, so it keeps its size in metres on every loop.
const memo = new Map();
function land(o) {
  const key = [o.path === 'eight' ? 8 : 0, clamp(+o.lengthFactor || 1, 0.9, 1.5)].join(); if (memo.has(key)) return memo.get(key);
  const { L, at } = route(o), n = Math.ceil(L / 0.3), F = Array.from({ length: n }, (_, i) => at(i / n * L));
  F.forEach((f, i) => { const k = F[(i + 1) % n].T.clone().sub(F[(i + n - 1) % n].T).multiplyScalar(n / 2 / L); f.kS = k.dot(f.S); f.kU = k.dot(f.U); });
  const frame = (d) => { const x = (((d % L) + L) % L) / L * n, i = Math.floor(x) % n, t = x - Math.floor(x), a = F[i], b = F[(i + 1) % n], g = { kS: mix(a.kS, b.kS, t), kU: mix(a.kU, b.kU, t) }; for (const k of ['p', 'T', 'U', 'S']) g[k] = a[k].clone().lerp(b[k], t); return g; };
  // how much longer the skin is than the centre line here (more outside a bend, less inside)
  const stretch = (d, w) => { const f = frame(d), q = w / R; return Math.max(0.3, 1 - R * (f.kS * Math.sin(q) + f.kU * Math.cos(q))); };
  const wave = [[8.5, 1, 0.3], [6, -2, 2.1], [4.6, 2, 4], [3.7, -1, 5.2]].map(([len, m, ph]) => [Math.round(L / len) * TAU / L, m / R, ph]);
  const lump = (d, w) => { let h = 0; for (const [k, m, ph] of wave) h += Math.sin(k * d + m * w + ph); return h * 0.01; }; // gentle, at most 4 cm
  const normal = (d, w) => { const f = frame(d), q = w / R; return f.S.multiplyScalar(Math.sin(q)).addScaledVector(f.U, Math.cos(q)).normalize(); };
  const spot = (d, w, h = 0) => { const f = frame(d), q = w / R, r = R + lump(d, w) + h; return f.p.addScaledVector(f.S, Math.sin(q) * r).addScaledVector(f.U, Math.cos(q) * r); };
  // the ribbon: whole turns, so it meets itself under the bow
  const eight = o.path === 'eight', turns = Math.max(3, Math.round(L / 15)), d0 = eight ? L / 2 : 0, side = eight ? -1 : 1, w0 = side * Math.PI / 4 * R, slope = turns * P / L;
  const wrap = (x, p) => x - Math.round(x / p) * p;
  const off = (d, w) => { const s = stretch(d, w); return wrap(w - w0 - slope * (d - d0), P) * s / Math.hypot(s, slope); };
  const step = (d, w, x, y) => [d + x / stretch(d, w + y), w + y]; // walk x metres along and y metres round
  const dist = (a, b) => { const y = wrap(b.w - a.w, P), x = wrap(b.d - a.d, L) * stretch(a.d, a.w); return Math.hypot(x, y); };
  // ---- who lives where. Things keep away from the ribbon, the bow and each other.
  const things = [{ kind: 'bow', d: d0, w: w0, r: 0, room: 2.5 }, { kind: 'crater', heart: true, d: d0 - 5.7, w: w0 + side * 0.1, r: 1.2, turn: 0, room: 1.7 }], rand = rng(eight ? 41 : 23);
  const put = (kind, count, r, room, ok = () => true) => { for (let i = 0; i < count; i++) { let best = null, far = 0;
    for (let k = 0; k < 26; k++) { const c = { kind, d: rand() * L, w: rand() * P, r: r * (0.88 + rand() * 0.26), turn: rand() * TAU, i }; c.room = c.r * room; if (Math.abs(off(c.d, c.w)) < HALF + c.room + 0.12 || stretch(c.d, c.w) < 0.6 || !ok(wrap(c.w, P) / R)) continue;
      let m = 9; for (const t of things) m = Math.min(m, dist(t, c) - t.room - c.room); if (m > far) { far = m; best = c; } } if (best) things.push(best); } };
  const per = L / 56.5 * (L > 80 ? 0.85 : 1), corner = (q) => { const a = Math.abs(q) % (Math.PI / 2); return Math.abs(a - Math.PI / 4) < 0.36 && Math.cos(q) > -0.62; }; // tall things grow on the diagonals: inside the old outline, and off the running line on top
  put('crater', Math.round(7 * per), 1.12, 1.42); put('gem', Math.round(6 * per), 0.5, 1.1, corner); put('shroom', Math.round(6 * per), 0.42, 1.2, corner);
  put('crater', Math.round(13 * per), 0.68, 1.42); put('moss', Math.round(9 * per), 0.42, 1.2); put('crater', Math.round(14 * per), 0.38, 1.42);
  const out = { L, at, frame, stretch, lump, normal, spot, off, step, things, turns, d0, w0, slope, side, slim: L > 80, wrap, per }; memo.set(key, out); return out;
}

// ------------------------------------------------------------------ a net of triangles over scattered points (Delaunay, Bowyer Watson).
// Lets the craters have many small triangles and the plains between them a few large ones, in one closed skin.
function net(X, Y) {
  const n = X.length, lo = -1e3, hi = 3e3; X = [...X, lo, hi, lo]; Y = [...Y, lo, lo, hi];
  const V = [n, n + 1, n + 2], A = [-1, -1, -1], dead = [], orient = (a, b, x, y) => (X[b] - X[a]) * (y - Y[a]) - (Y[b] - Y[a]) * (x - X[a]);
  const inside = (t, x, y) => { const [a, b, c] = [V[t * 3], V[t * 3 + 1], V[t * 3 + 2]], ax = X[a] - x, ay = Y[a] - y, bx = X[b] - x, by = Y[b] - y, cx = X[c] - x, cy = Y[c] - y, p = ax * ax + ay * ay, q = bx * bx + by * by, r = cx * cx + cy * cy; return ax * (by * r - q * cy) - ay * (bx * r - q * cx) + p * (bx * cy - by * cx) > 0; };
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => { const p = Math.floor(X[a]), q = Math.floor(X[b]); return p - q || (p % 2 ? Y[b] - Y[a] : Y[a] - Y[b]); }); let last = 0;
  for (const i of order) {
    const x = X[i], y = Y[i]; let t = last; for (let g = 0; g < 9999; g++) { let k = 0; while (k < 3 && orient(V[t * 3 + k], V[t * 3 + (k + 1) % 3], x, y) >= 0) k++; if (k === 3) break; t = A[t * 3 + k]; }
    const bad = [t], rim = []; dead[t] = true; for (let b = 0; b < bad.length; b++) for (let k = 0; k < 3; k++) { const u = A[bad[b] * 3 + k]; if (u >= 0 && dead[u]) continue; if (u >= 0 && inside(u, x, y)) { dead[u] = true; bad.push(u); } }
    for (const b of bad) for (let k = 0; k < 3; k++) { const u = A[b * 3 + k]; if (u < 0 || !dead[u]) rim.push([V[b * 3 + k], V[b * 3 + (k + 1) % 3], u, b]); }
    const from = new Map(), to = new Map(); rim.forEach((e, j) => { const id = j < bad.length ? bad[j] : V.length / 3; if (j < bad.length) dead[id] = false; e.push(id); V[id * 3] = e[0]; V[id * 3 + 1] = e[1]; V[id * 3 + 2] = i; A[id * 3] = e[2]; A[id * 3 + 1] = A[id * 3 + 2] = -1; from.set(e[0], id); to.set(e[1], id); });
    for (const [a, b, u, old, id] of rim) { if (u >= 0) for (let k = 0; k < 3; k++) if (V[u * 3 + k] === b && V[u * 3 + (k + 1) % 3] === a) A[u * 3 + k] = id; A[id * 3 + 1] = from.get(b); A[id * 3 + 2] = to.get(a); last = id; }
  }
  const out = []; for (let t = 0; t < V.length / 3; t++) if (!dead[t] && V[t * 3] < n && V[t * 3 + 1] < n && V[t * 3 + 2] < n) out.push([V[t * 3], V[t * 3 + 1], V[t * 3 + 2]]); return out;
}

// ------------------------------------------------------------------ paint
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const rockTex = () => paint('ribbon_moon_rock', 256, 256, 0, (g, w, h) => { g.fillStyle = '#fbf8fb'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 30, 18, 52, ['#c3aee6', '#ffffff', '#f3cfe0'], 0.2); softBlobs(g, w, h, 17, 9, 5, 9, ['#8d74c8'], 0.4); });
// x across the ribbon (its whole width), up = the way it runs
const silkTex = (id, s) => paint('ribbon_moon_silk_' + id, 256, 512, 0, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, s.silkLo], [0.2, s.silk], [0.36, s.silkHi], [0.5, s.silk], [0.78, s.silk], [0.88, s.silkHi], [1, s.silkLo]]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.save(); g.scale(w / (2 * HALF), h / TILE); const X = HALF; g.lineJoin = 'round';
  for (const y of [2.15, 2.95]) { const a = 0.52, t = 0.3, k = 0.42; poly(g, roundPath([[X - a, y + k], [X, y], [X + a, y + k], [X + a, y + k + t], [X, y + t], [X - a, y + k + t]].map((p) => [...p, 0.06]), 0.06, 4)); g.fillStyle = s.arrow; g.fill(); }
  const st = (r, y) => poly(g, roundPath(starPts(r, r * 0.56).map(([a, b]) => [X + a, y - b, r * 0.2]), 0, 4)); st(0.66, 1.03); g.fillStyle = css(s.silkLo, 0.75); g.fill(); st(0.6, 0.98); g.fillStyle = s.star; g.fill(); g.restore();
});

// ------------------------------------------------------------------ silk bands. rows: [{ p centre, a across (unit), n outward (unit), w half width, v }]
// Returns the cloth and its two piped edges. back: also close the underside (for the loops and tails of the bow).
function band(rows, { back = false, puff = 0.014, lift = 0, notch = 0 } = {}) {
  const face = [], pipe = [], at = (r, x, y) => (r.at ? r.at(x, y) : r.p.clone().addScaledVector(r.a, x).addScaledVector(r.n, y)), T = 0.036, u = (r, x) => 0.5 + x / r.w * 0.5;
  const grid = (into, sec, flip) => { const G = rows.map((r) => sec(r)); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < G[0].length - 1; j++) { const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]; for (const [a, b] of flip ? q : q.reverse()) into.push([at(rows[a], ...G[a][b]), u(rows[a], G[a][b][0]), rows[a].v]); } };
  grid(face, (r) => [-1, -0.5, 0, 0.5, 1].map((k) => [k * r.w, lift + T + puff * (1 - k * k)])); if (back) grid(face, (r) => [-1, 0, 1].map((k) => [k * r.w, lift]), true);
  for (const k of [-1, 1]) grid(pipe, (r) => (back ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]).map((i) => { const q = back ? i / 4 * TAU : mix(-0.35, Math.PI + 0.35, i / 3), e = back ? PIPE * 0.85 : PIPE; return [k * r.w - Math.cos(q) * e, !back && i % 3 === 0 ? -0.13 : lift + 0.02 + Math.sin(q) * e]; }));
  const geo = (l) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.flatMap((e) => e[0].toArray()), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(l.flatMap((e) => [e[1], e[2]]), 2)); return smooth(g, 0.1); };
  return [geo(face), geo(pipe)];
}

// n points at even steps round a closed outline
const evenly = (o, n) => { const l = [0]; o.forEach((p, i) => { const q = o[(i + 1) % o.length]; l.push(l[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }); let j = 0; return Array.from({ length: n }, (_, i) => { const d = (i + 0.5) / n * l[o.length]; while (l[j + 1] < d) j++; const p = o[j], q = o[(j + 1) % o.length], t = (d - l[j]) / (l[j + 1] - l[j]); return [mix(p[0], q[0], t), mix(p[1], q[1], t)]; }); };

// ------------------------------------------------------------------ the rock
function rock(A, s) {
  const { L, wrap } = A, rand = rng(7), pts = [], craters = A.things.filter((t) => t.kind === 'crater'), { slim } = A;
  const add = (d, w, h, c) => pts.push([((d % L) + L) % L + rand() * 1e-3, ((w % P) + P) % P + rand() * 1e-3, h, c]); // c: -1 crater floor, 0 plain, 1 rim
  for (const t of craters) t.st = A.stretch(t.d, t.w);
  for (const t of craters) { // rings of a crater: [distance / rim radius, height in metres, tone]
    const big = t.r > 0.95, mid = t.r > 0.5, n = (big ? 15 : mid ? 11 : 9) - (slim ? 1 : 0), deep = big ? -0.034 : mid ? -0.032 : -0.026, top = big ? 0.036 : mid ? 0.034 : 0.026;
    const prof = t.heart ? [[0.62, deep, -0.55], [0.8, deep * 0.7, -1], [0.97, top, 1], [1.15, top * 0.85, 0.85], [1.42, 0, 0.1]] : mid ? [[0.7, deep, -0.55], [0.87, deep * 0.6, -1], [0.99, top, 1], [1.13, top * 0.85, 0.85], [1.42, 0, 0.1]] : [[0.72, deep, -0.9], [1, top, 1], [1.4, 0, 0.1]];
    // one crater is a heart; the others are nearly round
    const N = t.heart ? 36 : n, heart = t.heart && evenly(heartPts(2.1, 240), N), form = (a) => 1 + 0.05 * Math.sin(a * 2 + t.turn) + 0.03 * Math.sin(a * 3);
    add(...A.step(t.d, t.w, 0, 0), deep, -0.45); for (const [q, h, c] of prof) for (let i = 0; i < N; i++) { const a = t.turn + i / N * TAU, z = t.r * q, [x, y] = heart ? [heart[i][0], -A.side * heart[i][1]] : [Math.cos(a) * form(a), Math.sin(a) * form(a)]; add(...A.step(t.d, t.w, x * z, y * z), h, c); }
  }
  const m = 13, n = Math.round(L / (slim ? 1.2 : 1.1)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = { d: (i + 0.5 + (rand() - 0.5) * 0.3) / n * L, w: (j + (i % 2) * 0.5 + (rand() - 0.5) * 0.3) / m * P };
    let free = true; for (const t of craters) { const y = wrap(c.w - t.w, P), x = wrap(c.d - t.d, L); if (Math.abs(x) < 6 && Math.abs(y) < 2.2 && Math.hypot(x * t.st, y) < t.r * 1.42 + 0.25) { free = false; break; } } if (free) add(c.d, c.w, Math.abs(A.off(c.d, c.w)) < HALF - 0.3 ? -0.06 : 0, 0); } // the rock dips a little under the ribbon, so it never shows through
  // copies past every edge of the map close the skin on itself
  const X = [], Y = [], id = [], pad = 2.6; pts.forEach(([d, w], i) => { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const x = d + a * L, y = w + b * P; if (x > -pad && x < L + pad && y > -pad && y < P + pad) { X.push(x); Y.push(y); id.push(i); } } });
  const cols = [s.lo, s.hi, s.deep, s.blush].map((c) => new THREE.Color(c)), pos = [], uv = [], col = [], V = pts.map(([d, w, h, c]) => {
    const l = A.lump(d, w) / 0.025, b = Math.sin(TAU * Math.round(L / 13) * d / L + w / R + 1) * 0.5 + 0.5, k = new THREE.Color().copy(cols[0]).lerp(cols[1], sstep(-1.2, 0.5, l)); k.lerp(cols[3], b * b * 0.5); if (c < 0) k.lerp(cols[2], -c * 0.9); if (c > 0) k.lerp(cols[1], c * 0.85); return [A.spot(d, w, h), k, A.spot(d, w, h * 2.6 + A.lump(d, w) * 0.8)]; }), sculpt = [];
  const tu = Math.round(L / 4) / L; for (const t of net(X, Y)) { const cx = (X[t[0]] + X[t[1]] + X[t[2]]) / 3, cy = (Y[t[0]] + Y[t[1]] + Y[t[2]]) / 3; if (cx < 0 || cx >= L || cy < 0 || cy >= P) continue; for (const i of [t[0], t[2], t[1]]) { const [p, k, e] = V[id[i]]; pos.push(p.x, p.y, p.z); sculpt.push(e.x, e.y, e.z); uv.push(X[i] * tu, Y[i] * 3 / P); col.push(k.r, k.g, k.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // light it as if the relief were two and a half times as deep: reads from far away, while feet stay on the ground
  const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(sculpt, 3)); g.setAttribute('normal', smooth(e, -1).attributes.normal); return g;
}

// ------------------------------------------------------------------ what grows and lies on it (each stands on y = 0, a little sunk)
const flat = (tris) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(tris.length * 6), 2)); g.computeVertexNormals(); return g; };
// a cut star: ten points with cut-off tips and a ridge from its heart to every point
const starGem = (r, deep = 0.32) => { const o = roundPath(starPts(r, r * 0.55).map(([a, b], i) => [a, b, i % 2 ? 0 : r * 0.16]), 0, 1), t = []; o.forEach(([x, y], i) => { const [a, b] = o[(i + 1) % o.length], e = r * 0.07; t.push([[0, 0, r * deep], [x, y, e], [a, b, e]], [[0, 0, -r * deep], [a, b, -e], [x, y, -e]], [[x, y, e], [x, y, -e], [a, b, -e]], [[x, y, e], [a, b, -e], [a, b, e]]); }); return flat(t); };
const dome = (r, h, seg = 9) => lathe([[r * 0.95, -0.08], [r, h * 0.35], [r * 0.7, h * 0.84], [0, h]], { seg, fillet: 0, cos: -1 });

// a frame standing on the skin: y = outward, z = along the band turned by `turn`
function stand(A, t, sink = 0) { const n = A.normal(t.d, t.w), f = A.frame(t.d), z = f.T.clone().addScaledVector(n, -f.T.dot(n)).normalize().applyAxisAngle(n, t.turn || 0), x = n.clone().cross(z); const p = A.spot(t.d, t.w, -sink), e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z), 'YXZ'); return { p: p.toArray(), r: [e.x, e.y, e.z], x, y: n, z }; }

export default {
  id: 'gravity_ribbon', label: 'Ribbon Moon', family: 'World effects and gravity', size: [22, 4, 22],
  build(opts = {}) {
    const m = new Model(), id = styleOf(opts), s = STYLES[id], A = land(opts), { L } = A;
    const stone = M(0xffffff, { tex: rockTex(), emissive: s.glow, glow: 0.3 }), silk = M(0xffffff, { tex: silkTex(id, s), kind: 'gloss', glow: 0.36 }), plain = M(0xffffff, { kind: 'gloss', emissive: 0xc08868, glow: 0.3 }), gem = M(0xffffff, { kind: 'gloss', glow: 0.25 });
    m.add(rock(A, s), stone);
    // the ribbon
    const row = (d, w, dir, half, v, h = 0, notch = 0) => { const st = A.stretch(d, w), l = Math.hypot(dir[0] * st, dir[1]), t = [dir[0] * st / l, dir[1] / l]; // t: unit direction on the skin, in metres
      return { w: half, v, at: (x, y) => { const k = notch * Math.abs(x) / half; return A.spot(...A.step(d, w, t[1] * x + t[0] * k, -t[0] * x + t[1] * k), h + y); } }; };
    const run = Math.hypot(L, A.turns * P), tiles = Math.round(run / TILE), n = Math.round(run / (A.slim ? 1 : 0.88)), rows = [];
    for (let i = 0; i <= n; i++) { const d = A.d0 + i / n * L; rows.push(row(d, A.w0 + A.slope * (d - A.d0), [1, A.slope], HALF, i / n * tiles)); }
    const [cloth, edge] = band(rows, {}); m.add(cloth, silk); m.add(edge, plain, { tone: s.pipe });
    this.bow(m, A, s, silk, plain, row);
    // crystals, mushrooms and moss
    for (const t of A.things) {
      const g = stand(A, t), on = (geo, mat, tone, p = [0, 0, 0], r = [0, 0, 0], k = 1, shade = 1) => { const w = V3(...g.p).addScaledVector(g.x, p[0]).addScaledVector(g.y, p[1]).addScaledVector(g.z, p[2]); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...g.r, 'YXZ')).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ'))), e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); m.add(geo, mat, { p: w.toArray(), r: [e.x, e.y, e.z], s: k, tone, shade }); };
      if (t.kind === 'gem') { const c = t.i % 2 ? s.gem2 : s.gem; on(starGem(0.72), gem, c, [0, 0.5, 0], [-0.12, 0.3, 0.22]); on(starGem(0.3), gem, t.i % 2 ? s.gem : s.gem2, [0.62, 0.18, 0.16], [0.2, -0.5, -0.3]); on(dome(0.46, 0.17, 10), stone, s.hi, [0, 0, 0]); }
      if (t.kind === 'shroom') for (const [x, z, k] of [[0, 0, 1], [0.38, 0.14, 0.62]]) {
        on(lathe([[0.13, -0.08], [0.09, 0.2], [0.1, 0.36]], { seg: 6, fillet: 0, cos: -1 }), plain, '#fff4e4', [x, 0, z], [0, 0, k < 1 ? -0.2 : 0.08], k);
        on(lathe([[0.06, 0.32], [0.29, 0.27], [0.34, 0.36], [0.26, 0.52], [0.13, 0.6], [0, 0.62]], { seg: k < 1 ? 7 : 9, fillet: 0, cos: -0.2 }), plain, s.cap, [x, 0, z], [0, 0, k < 1 ? -0.2 : 0.08], k); }
      if (t.kind === 'moss') for (const [x, z, k] of [[0, 0, 1.1], [0.36, 0.12, 0.7], [-0.08, 0.34, 0.55]]) on(dome(0.27, 0.2, 7), plain, s.moss, [x, 0, z], [0, 0, 0], k, (a, y) => 0.8 + y);
    }
    return m.done({ ao: 0 });
  },
  // the bow: two fat loops along the band, a knot, and two tails that lie down over the rock
  bow(m, A, s, silk, plain, row) {
    const t = { d: A.d0, w: A.w0, turn: Math.PI / 2 }, g = stand(A, t), O = V3(...g.p), X = g.z.clone(), Z = X.clone().cross(g.y), put = (l) => { m.add(l[0], silk); m.add(l[1], plain, { tone: s.pipe }); };
    X.applyAxisAngle(g.y, -Math.PI / 2); Z.copy(X).cross(g.y);
    for (const k of [-1, 1]) { // each loop is one strip that leaves the knot, turns over and comes back underneath
      const path = [[0.12, 0.42], [0.62, 0.86], [1.3, 1.02], [1.9, 0.86], [2.14, 0.5], [1.86, 0.16], [1.2, 0.1], [0.12, 0.2]], c = new THREE.CatmullRomCurve3(path.map(([x, y]) => V3(x, y, 0))), rows = [], N = 15;
      for (let i = 0; i <= N; i++) { const v = i / N, p = c.getPointAt(v), d = c.getTangentAt(v), out = V3(-d.y, d.x, 0); rows.push({ p: O.clone().addScaledVector(X, p.x * k).addScaledVector(g.y, p.y), a: Z.clone().multiplyScalar(k), n: X.clone().multiplyScalar(out.x * k).addScaledVector(g.y, out.y), w: mix(0.24, 0.72, sstep(0, 1.5, p.x)), v: 0.42 + v * 1.15 }); }
      put(band(rows, { back: true }));
      const tail = [], n = 7, lean = k * (k * A.side > 0 ? 0.75 : 1.5); for (let i = 0; i <= n; i++) { const v = i / n, [d, w] = A.step(A.d0, A.w0, k * 0.1 + v * lean + Math.sin(v * 5) * 0.1, A.side * (0.1 + v * 2.15)); tail.push(row(d, w, [lean + Math.cos(v * 5) * 0.5, A.side * 2.15], mix(0.26, 0.5, v), 0.5 + v * 0.62, 0.1 + 0.05 * Math.sin(v * 9) ** 2, i === n ? 0.3 : 0)); }
      put(band(tail, { back: true }));
    }
    const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, g.y, Z), 'YXZ'), knot = pillow(0.72, 0.62, 0.8, 0.22, 0.05, 4); const ku = knot.attributes.uv, kp = knot.attributes.position; for (let i = 0; i < ku.count; i++) ku.setXY(i, 0.5 + kp.getZ(i) * 0.9, 0.51); m.add(knot, silk, { p: O.clone().addScaledVector(g.y, 0.08).toArray(), r: [e.x, e.y, e.z] });
    m.add(starGem(0.3, 0.4), plain, { p: O.clone().addScaledVector(g.y, 0.76).toArray(), r: new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Z.clone().negate(), g.y), 'YXZ').toArray().slice(0, 3), tone: s.star });
  },
  variants: [
    { label: 'Ring, lagoon', opts: { path: 'ring', style: 'lagoon' } }, { label: 'Ring, sherbet', opts: { path: 'ring', style: 'sherbet' } }, { label: 'Ring, midnight', opts: { path: 'ring', style: 'midnight' } },
    { label: 'Figure eight, lagoon', opts: { path: 'eight', style: 'lagoon' } }, { label: 'Longest ring', opts: { path: 'ring', style: 'sherbet', lengthFactor: 1.5 } },
  ],
  // A round bar for each short stretch, end to end along the band.
  hitbox: (opts = {}) => {
    const { L, at } = route(opts), n = Math.round(L / 1.6), out = [];
    for (let i = 0; i < n; i++) {
      const f = at(i / n * L), h = at((i + 1) / n * L), a = f.p, b = h.p, d = b.clone().sub(a), l = d.length() + 2.2 * R * Math.tan(f.T.angleTo(h.T) / 2), // long enough to meet its neighbour on the outside of the bend
        mid = a.add(b).multiplyScalar(0.5).lerp(at((i + 0.5) / n * L).p, 0.6); d.normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d));
      out.push({ type: 'cylinder', size: [R, l], pos: mid.addScaledVector(d, -l / 2).toArray(), rot: [e.x, e.y, e.z], ...(i ? {} : { note: 'the whole band is solid and walkable, on every side' }) });
    }
    // the big things on it, as they stand on the skin. Moss is soft: walk through it.
    const A = land(opts), solid = (t, type, size, up, extra) => { const g = stand(A, t), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(g.x, g.y, g.z)), e = new THREE.Euler().setFromQuaternion(q); out.push({ type, size, pos: V3(...g.p).addScaledVector(g.y, up).toArray(), ...(type === 'sphere' ? {} : { rot: [e.x, e.y, e.z] }), ...extra }); };
    for (const t of A.things) {
      if (t.kind === 'bow') solid(t, 'box', [1.3, 1, 4.2], 0, { note: 'the bow' });
      if (t.kind === 'gem') solid(t, 'sphere', [0.55], 0.5, { note: 'star crystal' });
      if (t.kind === 'shroom') solid(t, 'cylinder', [0.34, 0.6], 0, { bouncy: true, note: 'mushroom, a small bounce' });
    }
    return out;
  },
  notes: 'A real little moon bent into a loop and gift wrapped: creamy rock with shallow craters, star crystals, mushrooms and soft moss, and one satin ribbon that winds round and round it, tied in a single big bow. The arrows on the ribbon show which way the loop runs, and one crater, beside the bow, is a heart. Pip can walk on every side. The rock, the crystals and the bow are solid, the mushrooms give a small bounce and moss is walk-through. The figure eight, the loop length and the three palettes all still work. Nothing moves.',
};
