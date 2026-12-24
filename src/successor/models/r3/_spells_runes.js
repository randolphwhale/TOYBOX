// The runes on the paper scrolls: thick solid shapes, one colour each, that stand out of the paper on both sides.
//   runeOf(key) -> { geo, tris }        key: a spell id or a school name, or 'mystery'. At most BUDGET corners each. SIZE tall, middle at 0, 0, 0
//   runeSkin(key, tone) -> canvas texture for its two faces, shaded as if it were rounded.   tone: { main, deep, lite }
//   hasRune(key)
// A shape is drawn in a box of 100 x 100, y down, as closed outlines. An outline inside another is a hole.
import * as K from '../kit.js';
const { THREE, TAU, clamp, mix } = K;
export const BUDGET = 47, SIZE = 0.56, DEPTH = 0.085; // DEPTH: how far it stands out on each side

// ---------- drawing
const path = (d) => { // M L C Z, absolute. Curves become short lines, thinned out below
  const n = d.match(/[MLCZ]|-?[\d.]+/g), out = []; let i = 0, c = '', x = 0, y = 0;
  while (i < n.length) { if (/[MLCZ]/.test(n[i])) c = n[i++]; if (c === 'Z') continue; const v = (k) => +n[i + k];
    if (c === 'C') { const [a, b, e, f, g, h] = [0, 1, 2, 3, 4, 5].map(v); for (let k = 1; k <= 14; k++) { const t = k / 14, u = 1 - t; out.push([u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * e + t * t * t * g, u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * f + t * t * t * h]); } x = g; y = h; i += 6; } else { x = v(0); y = v(1); out.push([x, y]); i += 2; } }
  return out;
};
const ring = (x, y, r, n = 40, ry = r) => Array.from({ length: n }, (_, i) => [x + Math.sin(i / n * TAU) * r, y - Math.cos(i / n * TAU) * ry]);
const star = (x, y, r, k, n, a = 0) => Array.from({ length: n * 2 }, (_, i) => { const q = a + i * Math.PI / n, s = i % 2 ? k : r; return [x + Math.sin(q) * s, y - Math.cos(q) * s]; });
const flip = (p) => p.map(([x, y]) => [100 - x, y]).reverse();
// a stroke that swells: w is its width along the way, 0..1
const brush = (p, w) => { const n = p.length - 1, L = [], R = []; p.forEach(([x, y], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = w(i / n) / 2, nx = (b[1] - a[1]) / l * k, ny = -(b[0] - a[0]) / l * k; L.push([x + nx, y + ny]); R.unshift([x - nx, y - ny]); }); return [...L, ...R]; };
const curl = (x0, y0, cx, cy, r, turn) => { const p = []; for (let i = 0; i < 6; i++) p.push([mix(x0, cx, i / 6), mix(y0, cy - r, i / 6 * i / 6 * (3 - i / 3))]); for (let i = 0; i <= 20; i++) { const a = i / 20 * turn, q = r * (1 - 0.42 * i / 20); p.push([cx + Math.sin(a) * q, cy - Math.cos(a) * q]); } return p; };
const gust = (x0, y0, cx, cy, r, w, turn = 4.6) => brush(curl(x0, y0, cx, cy, r, turn), (t) => w * (t < 0.3 ? 0.25 + 2.5 * t : 1 - 0.35 * (t - 0.3) / 0.7));

const bolt = 'M64 0L16 56L42 58L30 100L86 38L58 38Z', heart = 'M50 95C22 74 3 56 3 33C3 15 16 6 29 6C39 6 46 11 50 20C54 11 61 6 71 6C84 6 97 15 97 33C97 56 78 74 50 95Z';
const RUNES = {
  // the spells
  fireball: () => [path('M54 0C60 20 92 32 92 64C92 86 74 100 50 100C26 100 8 86 8 64C8 46 18 38 22 22C31 27 36 34 38 42C48 32 56 18 54 0Z'), path('M50 88C38 88 31 81 31 71C31 60 45 56 50 42C56 56 69 60 69 71C69 81 62 88 50 88Z')],
  ice_bolt: () => [path('M50 0L69 22L63 88L50 100L37 88L31 22Z'), path('M4 34L18 40L31 74L30 92L20 86L4 54Z'), flip(path('M4 34L18 40L31 74L30 92L20 86L4 54Z'))],
  chain_lightning: () => [path('M46 0L4 52L27 54L14 98L64 38L40 38Z'), path('M84 22L56 58L72 60L62 96L98 50L81 50Z')],
  heal: () => [path(heart)],
  shield_bubble: () => [ring(50, 50, 50), ring(50, 50, 38), path('M50 19C58 26 66 28 75 28C76 54 68 70 50 81C32 70 24 54 25 28C34 28 42 26 50 19Z')],
  blink: () => [path('M46 6L100 50L46 94L62 50Z'), path('M22 20L52 50L22 80L32 50Z'), path('M3 33L20 50L3 67L9 50Z')],
  levitate: () => [path('M92 2C60 2 26 20 18 54L30 58L15 66C14 72 14 76 14 80L4 96L13 100L24 85C34 85 42 82 50 77L46 66L62 68C70 61 76 52 80 44L68 40L85 34C91 22 93 12 92 2Z')],
  gust: () => [gust(-2, 46, 68, 31, 25, 20), gust(8, 76, 54, 86, 14, 16, 3.9)],
  quake: () => [path('M4 88L16 40L34 14L52 6L44 34L56 52L42 70L50 94L12 94Z'), path('M66 8L82 26L96 60L94 94L62 94L54 71L69 51L57 34Z')],
  time_slow: () => [path('M12 0L88 0L88 15L80 17C80 36 66 42 60 50C66 58 80 64 80 83L88 85L88 100L12 100L12 85L20 83C20 64 34 58 40 50C34 42 20 36 20 17L12 15Z'), path('M34 19L66 19C64 28 56 32 50 39C44 32 36 28 34 19Z')],
  summon_sprite: () => [path('M50 8C62 14 60 28 57 36C60 60 56 84 50 100C44 84 40 60 43 36C40 28 38 14 50 8Z'), path('M38 50C14 52 -6 30 0 4C22 2 40 24 38 50Z'), path('M38 57C18 56 2 70 10 92C28 98 40 80 38 57Z'), flip(path('M38 50C14 52 -6 30 0 4C22 2 40 24 38 50Z')), flip(path('M38 57C18 56 2 70 10 92C28 98 40 80 38 57Z'))],
  star_rain: () => [star(38, 62, 42, 22, 5, -0.3), path('M46 20L88 -4L66 38Z'), path('M75 47L104 22L79 72Z')],
  bubble_trap: () => [ring(38, 41, 40, 16), ring(38, 41, 24, 11), ring(80, 83, 18, 11), ring(91, 42, 11, 9)],
  spring_leap: () => [path('M50 0L94 40L68 40L68 56L32 56L32 40L6 40Z'), path('M28 63L50 70L72 63L72 76L50 83L28 76Z'), path('M28 82L50 89L72 82L72 95L50 102L28 95Z')],
  treasure_magnet: () => [path('M4 34L32 34L32 54C32 66 39 72 50 72C61 72 68 66 68 54L68 34L96 34L96 54C96 82 78 100 50 100C22 100 4 82 4 54Z'), path('M4 4L32 4L32 25L4 25Z'), path('M68 4L96 4L96 25L68 25Z')],
  sparkle_nova: () => [Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, r = i % 2 ? 24 : i % 4 ? 37 : 52; return [50 + Math.sin(a) * r, 50 - Math.cos(a) * r]; })],
  // the schools, for the spells that have no rune of their own
  ember: () => [path('M54 0C60 20 92 32 92 64C92 86 74 100 50 100C26 100 8 86 8 64C8 46 18 38 22 22C31 27 36 34 38 42C48 32 56 18 54 0Z')],
  rime: () => [star(50, 50, 52, 15, 6)], tempest: () => [path(bolt)],
  tide: () => [path('M0 90C0 40 22 8 58 8C84 8 100 28 98 50C94 40 84 36 74 38C62 41 58 52 63 62C69 74 84 80 100 78L100 96L0 96Z')],
  grove: () => [path('M10 96C-4 44 24 4 96 2C100 60 74 90 32 84L20 100Z')],
  dawn: () => [ring(50, 50, 25), ...Array.from({ length: 8 }, (_, i) => { const a = i * TAU / 8, f = (r, w) => [50 + Math.sin(a) * r + Math.cos(a) * w, 50 - Math.cos(a) * r + Math.sin(a) * w]; return [f(52, 0), f(32, 9), f(32, -9)]; })],
  dusk: () => [path('M64 2C30 -2 4 22 4 52C4 80 26 100 54 100C72 100 86 92 94 78C70 82 46 68 44 42C43 26 50 12 64 2Z'), star(77, 34, 20, 9, 4)],
  clockwork: () => [Array.from({ length: 8 }, (_, i) => [[-0.29, 36], [-0.19, 51], [0.19, 51], [0.29, 36]].map(([b, r]) => { const a = i * TAU / 8 + b; return [50 + Math.sin(a) * r, 50 - Math.cos(a) * r]; })).flat(), ring(50, 50, 15, 16)],
  mystery: () => [path('M17 34C15 14 30 0 51 0C72 0 86 13 86 31C86 47 74 53 66 59C62 62 62 65 62 70L39 70C38 58 41 51 50 45C57 41 62 38 62 31C62 25 57 21 51 21C43 21 40 26 40 34Z'), ring(51, 88, 13)],
};
const TWO = new Set(['mystery']); // these read wrong in a mirror, so each side gets its own, the right way round
export const hasRune = (key) => !!RUNES[key];

// ---------- fewer corners: leave out what bends the outline least, until the whole rune is within its budget
const area = (p) => p.reduce((s, [x, y], i) => { const q = p[(i + 1) % p.length]; return s + (x * q[1] - q[0] * y) / 2; }, 0);
const inside = ([x, y], p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const plans = new Map();
function planOf(key) {
  if (plans.has(key)) return plans.get(key); const all = RUNES[key]().map((p) => p.filter((q, i) => { const r = p[(i + 1) % p.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 0.3; })), max = TWO.has(key) ? BUDGET * 0.66 : BUDGET;
  const cost = (p, i) => { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; };
  for (;;) { let best = Infinity, who = null; for (const p of all) if (p.length > 3) for (let i = 0; i < p.length; i++) { const c = cost(p, i); if (c < best) { best = c; who = [p, i]; } } const n = all.reduce((s, p) => s + p.length, 0); if (!who || (n <= max && best > 1.2)) break; who[0].splice(who[1], 1); }
  const solids = [], holes = []; for (const p of all) (all.some((q) => q !== p && Math.abs(area(q)) > Math.abs(area(p)) && inside(p[0], q)) ? holes : solids).push(p); // a solid inside a hole stands two deep, and is a solid
  for (const p of [...holes]) if (all.filter((q) => q !== p && Math.abs(area(q)) > Math.abs(area(p)) && inside(p[0], q)).length === 2) { holes.splice(holes.indexOf(p), 1); solids.push(p); }
  for (const p of solids) if (area(p) > 0) p.reverse(); for (const p of holes) if (area(p) < 0) p.reverse(); // y is down here, so a solid turns this way to run against the clock in the model
  const plan = solids.map((p) => ({ p, holes: holes.filter((h) => inside(h[0], p) && !solids.some((s) => s !== p && Math.abs(area(s)) < Math.abs(area(p)) && inside(h[0], s))) })); plans.set(key, plan); return plan;
}

// ---------- the solid
const PX = 256, PAD = 18, geos = new Map();
export function runeOf(key) {
  if (geos.has(key)) return geos.get(key); const P = [], N = [], U = [], I = [], k = SIZE / 100, two = TWO.has(key);
  const put = (x, y, z, n, u, v) => { P.push(x, y, z); N.push(...n); U.push(u, v); return P.length / 3 - 1; }, uv = ([x, y]) => [(PAD + x / 100 * (PX - 2 * PAD)) / PX, 1 - (PAD + y / 100 * (PX - 2 * PAD)) / PX];
  for (const side of [1, -1]) for (const { p, holes } of planOf(key)) {
    const X = (q) => (q[0] - 50) * k * (two ? side : 1), Y = (q) => (50 - q[1]) * k, turned = two && side < 0, V = (q) => new THREE.Vector2(q[0], -q[1]);
    const pts = [p, ...holes].flat(), base = pts.map((q) => put(X(q), Y(q), side * DEPTH, [0, 0, side], ...uv(q))); for (const t of THREE.ShapeUtils.triangulateShape(p.map(V), holes.map((h) => h.map(V)))) { const [a, b, c] = t.map((i) => base[i]); (side > 0) ? I.push(a, b, c) : turned ? I.push(a, b, c) : I.push(a, c, b); }
    if (side < 0 && !two) continue; // its walls run right through the paper
    for (const o of [p, ...holes]) { const m = o.length, flat = o.map((q, i) => { const r = o[(i + 1) % m], dx = X(r) - X(q), dy = Y(r) - Y(q), l = (Math.hypot(dx, dy) || 1) * (turned ? -1 : 1); return [dy / l, -dx / l, 0]; });
      const soft = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < 0.5) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l, 0]; }; // round where the outline curves, crisp at its corners
      o.forEach((q, i) => { const r = o[(i + 1) % m], n = soft(flat[i], flat[(i + m - 1) % m]), e = soft(flat[i], flat[(i + 1) % m]), u = 5 / PX, v = 1 - 5 / PX, z0 = side * DEPTH, z1 = two ? 0 : -DEPTH;
      const a = put(X(q), Y(q), z0, n, u, v), b = put(X(q), Y(q), z1, n, u, v), c = put(X(r), Y(r), z1, e, u, v), d = put(X(r), Y(r), z0, e, u, v); I.push(a, b, c, a, c, d); }); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const out = { geo: g, tris: I.length / 3 }; geos.set(key, out); return out;
}

// ---------- its skin: how far each spot lies from the edge gives it a round shoulder, and the light falls on that from the upper left
export const outline = (g, key, s, x = 0, y = 0) => { g.beginPath(); for (const { p, holes } of planOf(key)) for (const o of [p, ...holes]) { o.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](x + q[0] * s, y + q[1] * s)); g.closePath(); } };
export function runeSkin(key, { main, deep, lite }) {
  return K.paint(PX, PX, (g) => {
    g.fillStyle = '#000'; outline(g, key, (PX - 2 * PAD) / 100, PAD, PAD); g.fill('evenodd'); const im = g.getImageData(0, 0, PX, PX), a = im.data, n = PX * PX, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = a[i * 4 + 3] > 127 ? 1e3 : 0;
    const go = (i, j, w) => { if (d[j] + w < d[i]) d[i] = d[j] + w; }; for (let y = 1; y < PX - 1; y++) for (let x = 1; x < PX - 1; x++) { const i = y * PX + x; go(i, i - 1, 1); go(i, i - PX, 1); go(i, i - PX - 1, 1.41); go(i, i - PX + 1, 1.41); } for (let y = PX - 2; y; y--) for (let x = PX - 2; x; x--) { const i = y * PX + x; go(i, i + 1, 1); go(i, i + PX, 1); go(i, i + PX + 1, 1.41); go(i, i + PX - 1, 1.41); }
    const R = 32; let h = d.map((q) => { const t = 1 - Math.min(1, q / R); return Math.sqrt(1 - t * t) * R; }); for (let pass = 0; pass < 5; pass++) for (const s of [1, PX]) { const o = h.slice(); for (let i = 2 * s; i < n - 2 * s; i++) o[i] = (h[i - 2 * s] + h[i - s] + h[i] + h[i + s] + h[i + 2 * s]) / 5; h = o; } // rounded, then smoothed so the ridges are soft
    const rgb = (c) => { const q = new THREE.Color(c).convertLinearToSRGB(); return [q.r * 255, q.g * 255, q.b * 255]; }, D = rgb(deep), M = rgb(main), L = rgb(lite);
    for (let i = PX; i < n - PX; i++) { const gx = (h[i + 1] - h[i - 1]) / 2, gy = (h[i + PX] - h[i - PX]) / 2, l = Math.hypot(gx, gy, 1), s = (gx * 0.42 + gy * 0.66 + 0.62) / l, up = clamp((s - 0.66) / 0.3, 0, 1), dn = clamp((0.6 - s) / 0.75, 0, 1), rim = 0.55 * clamp((5 - d[i]) / 4, 0, 1); for (let c = 0; c < 3; c++) { let q = mix(M[c], L[c], up * up * (3 - 2 * up)); q = mix(q, D[c], Math.max(dn * 0.8, rim)); a[i * 4 + c] = q; } a[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); g.globalCompositeOperation = 'destination-over'; g.fillStyle = deep; g.fillRect(0, 0, PX, PX);
  });
}
