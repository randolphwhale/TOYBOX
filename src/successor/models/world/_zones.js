// Shared look of every invisible AREA in the level maker (trigger, detector, cutscene, camera, wind, weather, gravity, rooms...).
// A zone is a box pegged out with toys: chunky corner blocks with stubby arms, a padded ribbon (or rope) pinned along the ground, matching
// corner hints at the top, a faint floor wash with a stencilled motif every metre, and one sculpted emblem floating at the top middle.
// Nothing stands between the maker and what is inside. Every zone owns a colour + motif + emblem: change all three, never the build.
//
// HOW TO MAKE A NEW ZONE (see trigger_zone.js, the shortest example)
//   build(opts = {}) {
//     const m = new Model();
//     zone(m, { size: opts.size || SIZE, color: ZONE.wind, motif: MOTIF.arrow, emblem: drawWind });
//     return m.done(ZDONE);                       // ZDONE = the soft-shade settings that suit a big open box
//   },
//   animate: zoneAnimate,                         // emblem bobs and turns gently; call it first if you add your own motion
//   variants: zoneVariants(SIZE),                 // normal, small, long, big. Add your own states behind it
//   hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'what the zone does when touched', opts.shape),
//
// zone(m, o) options (only size, color, motif and emblem are normally needed):
//   size    [w, h, d] in metres. Blocks, arms, ribbon width, motif keep their size; pins and motifs repeat; the emblem grows a little
//           on big zones (up to x1.7) so it can still be found from far away.
//   color   main colour (hex): use ZONE.<name>, one per zone, so that no two zones share one.
//   accent  tips, pins and post knobs (default warm white).
//   motif   fn(g, i, j): paints ONE floor cell in white on a canvas; origin at the cell centre, cell = 100 units wide, keep within +-40.
//           Up on the canvas = away from the front (-Z). i, j are 0 or 1, for left / right or alternate cells. Only whole cells are laid,
//           centred, so a motif is never cut. Ready-made ones are in MOTIF. `null` = plain wash.
//           Define your own painter once at the top of your file, not inside build(): its texture is cached per function.
//   pitch   metres per floor cell (default 1).  turn = quarter turns of the motif (0..3, counter-clockwise from above) to show a direction.
//   emblem  fn(m, node, P): add your sculpture to `node`, centred on the origin, about 1 m tall and wide, facing +Z, readable from both sides.
//           P = { toy, color, light, dark, accent, ink }: paint with P.toy and `tone: P.color`. Start from cookie() (warm white backing slab)
//           and raise the symbol from it with relief(). Child nodes that move are fine.
//           It casts no shadow on purpose (a smudge on the floor of the zone reads as an object).
//   edge    'ribbon' (default), 'rope', or fn(g, w, h): paints your own ribbon, 256 x 64 px = 1 m along x full width (see cutscene_trigger).
//   edgeColor  colour that multiplies the ribbon paint (default none).
//   shape   'box' (default), 'round' (ellipse filling the size) or an array of [x, z] corners, counter-clockwise seen from above
//           starting anywhere, convex or not (territories). The emblem hangs over the origin.
//   on      tripped / someone is inside: knobs and pins light up yellow, the wash gets stronger.
//   top     false = no corner hints above.   floor: false = no wash and motifs (zones that float in the air).
// Returns { emblem, P, h } (the emblem node named 'emblem', the paint set, the height of the emblem centre).
import { THREE, M, C, TAU, clamp, mix, tint, smooth, lathe, ball, extrude, roundPath, paint, css } from '../worldkit.js';

// One colour per zone. Picked to stay apart from each other and from grass; Lad's teal, orange and yellow are avoided for full bodies.
export const ZONE = {
  trigger: 0xff5c9e, player: 0x3d94ff, cutscene: 0xffc21f, boss: 0x8b4fe0, camera: 0xf2543d, blocker: 0x6b76a8, territory: 0xc9793a, wind: 0x7fe0f5,
  weather: 0x8fa4ff, gravity: 0xa95cf0, room: 0xf0dfae, move: 0xff8f3a, view: 0x2cc7a8, viewRoom: 0xd6457f, goal: 0xb6ec3a,
};
export const ZDONE = { ao: 0.42, reach: 0.25 };
const WARM = 0xfff6e2, LIT = 0xffe23d, INSET = 0.14, PLATE = 0.3; // INSET: middle of the ribbon, inside the true edge of the zone. PLATE: width of a corner bracket

// ------------------------------------------------------------------ outline
// Loop of corners [[x, z]...] at some distance inside the true edge, front left first, running to the right along the front.
const inward = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [z / l, -x / l]; };
function insetLoop(P, d) {
  const n = P.length; return P.map((p, i) => { const u = inward(P[(i + n - 1) % n], p), v = inward(p, P[(i + 1) % n]), k = d / Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k]; });
}
function plan(size, shape) { // -> loop(d): outline at inset d; sides(d): one polyline per side, each starting at a post
  const [w, , d] = size;
  if (shape === 'round') {
    const N = 48, at = (a, q) => [Math.sin(a) * Math.max(0.05, w / 2 - q), Math.cos(a) * Math.max(0.05, d / 2 - q)], off = -Math.PI / 4;
    return { loop: (q) => Array.from({ length: N }, (_, i) => at(off + i / N * TAU, q)), sides: (q) => [0, 1, 2, 3].map((s) => Array.from({ length: 13 }, (_, i) => at(off + (s + i / 12) / 4 * TAU, q))) };
  }
  const P = Array.isArray(shape) ? shape : [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
  return { loop: (q) => insetLoop(P, q), sides: (q) => { const L = insetLoop(P, q); return L.map((p, i) => [p, L[(i + 1) % L.length]]); } };
}
function track(line) { // walk a polyline by metres: at(s) -> { x, z, nx, nz } (n = inward)
  const S = [0]; for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const len = S[S.length - 1], p = (s) => { s = clamp(s, 0, len); let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1); return [mix(line[i - 1][0], line[i][0], t), mix(line[i - 1][1], line[i][1], t)]; };
  return { len, at: (s) => { const [x, z] = p(s), [nx, nz] = inward(p(s - 0.06), p(s + 0.06)); return { x, z, nx, nz }; } };
}
const geo = (pos, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };

// ------------------------------------------------------------------ edge
const pale = (c) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.62).getHex();
const satin = (col) => (g, w, h) => { // warm white ribbon with a coloured hem and fat running stitches, four to the metre
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); g.fillStyle = css(col); g.fillRect(0, 0, w, 13); g.fillRect(0, h - 13, w, 13); g.fillStyle = css(tint(col, 0.06)); for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(i * w / 4 + 12, h / 2 - 6, 40, 12, 6); g.fill(); }
};
function padded(T, s0, s1, wide, hi, lo, pins, step) { // quilted strip on the ground, pinched down at each pin
  const n = Math.max(1, pins) * step, pos = [], uv = [], idx = [], prof = [[-1, 0], [-0.8, 0.72], [0, 1], [0.8, 0.72], [1, 0]], k = prof.length;
  for (let j = 0; j <= n; j++) { const f = j / n, s = mix(s0, s1, f), q = T.at(s), b = Math.abs(Math.sin(f * Math.max(1, pins) * Math.PI)), puff = Math.pow(b, 0.6), W = wide * mix(0.8, 1, puff), H = mix(lo, hi, puff);
    prof.forEach(([a, y], i) => { pos.push(q.x - q.nx * a * W, y * H, q.z - q.nz * a * W); uv.push(s, i / (k - 1)); }); }
  for (let j = 0; j < n; j++) for (let i = 0; i < k - 1; i++) { const a = j * k + i, b = a + 1, c = a + k, d = c + 1; idx.push(a, d, c, a, b, d); }
  return smooth(geo(pos, uv, idx), 0.1);
}

// ------------------------------------------------------------------ floor
const washTex = () => paint('zone-wash', 8, 64, 0, (g, w, h) => { for (let y = 0; y < h; y++) { const f = y / (h - 1), a = 0.42 + 0.58 * Math.pow(1 - f, 1.6); g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(0, y, w, 1); } }, { repeat: false }); // row 0 = the edge
function washGeo(P) { // a band that fades from the ribbon inwards, then an even middle
  const A = P.loop(INSET), band = 0.75, B = P.loop(INSET + band), n = A.length, pos = [], uv = [], idx = [];
  for (const p of A) { pos.push(p[0], 0, p[1]); uv.push(0.5, 1); } for (const p of B) { pos.push(p[0], 0, p[1]); uv.push(0.5, 0); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, j, n + j, i, n + j, n + i); }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(B.map((p) => new THREE.Vector2(p[0], -p[1])), [])) idx.push(n + a, n + b, n + c);
  return geo(pos, uv, idx);
}
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
function motifGeo(P, pitch, turn) { // whole cells only, centred; one quad per unbroken run
  const L = P.loop(INSET + 0.12), X = L.map((p) => p[0]), Z = L.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z);
  const e = 1e-3, nx = Math.floor((x1 - x0 + e) / pitch), nz = Math.floor((z1 - z0 + e) / pitch), ox = (x0 + x1) / 2 - nx * pitch / 2, oz = (z0 + z1) / 2 - nz * pitch / 2, pos = [], uv = [], idx = [];
  const ok = (i, j) => { for (const a of [0.06, 0.94]) for (const b of [0.06, 0.94]) if (!inside(L, ox + (i + a) * pitch, oz + (j + b) * pitch)) return false; return true; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx;) { if (!ok(i, j)) { i++; continue; } let k = i; while (k < nx && ok(k, j)) k++;
    const b = pos.length / 3; for (const [u, v] of [[i, j + 1], [k, j + 1], [k, j], [i, j]]) { pos.push(ox + u * pitch, 0, oz + v * pitch); let a = u / 2, c = -v / 2; for (let q = 0; q < (turn & 3); q++) [a, c] = [c, -a]; uv.push(a, c); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); i = k; }
  return pos.length ? geo(pos, uv, idx) : null;
}
const KEYS = new Map(), fnKey = (f) => { if (!KEYS.has(f)) KEYS.set(f, KEYS.size + 1); return KEYS.get(f); }; // textures are cached per function: define motif and edge painters once, at the top of your file
const motifTex = (key, fn) => paint('zone-motif:' + key, 256, 256, 0, (g) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.save(); g.translate(64 + i * 128, 64 + j * 128); g.scale(1.28, 1.28); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 11; fn(g, i, j); g.restore(); } }, { repeat: false });

// Ready-made floor stencils. Each: (g, i, j), white, origin at the cell centre, within +-40 of 100.
const oval = (g, x, y, a, b = a, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); }, poly = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.lineWidth = 7; g.stroke(); g.fill(); }, line = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const hole = (g, fn) => { g.globalCompositeOperation = 'destination-out'; fn(); g.globalCompositeOperation = 'source-over'; };
export const MOTIF = {
  steps: (g) => { for (const k of [-1, 1]) { g.save(); g.translate(k * 18, k * 8); g.rotate(-k * -0.1); g.scale(k, 1); oval(g, 0, -11, 13, 18, 0.08); oval(g, -1, 19, 10, 8.5); g.restore(); } },
  head: (g) => { g.scale(1.1, 1.14); oval(g, 0, -31, 9.5); g.beginPath(); g.moveTo(-20, 3); g.bezierCurveTo(-20, -33, 20, -33, 20, 3); g.fill(); g.beginPath(); g.roundRect(-29, -7, 58, 14, 7); g.fill(); g.beginPath(); g.moveTo(-23, 12); g.bezierCurveTo(-22, 43, 22, 43, 23, 12); g.closePath(); g.fill(); hole(g, () => { oval(g, -9, 21, 5, 6); oval(g, 9, 21, 5, 6); }); },
  clap: (g) => { g.beginPath(); g.roundRect(-34, -6, 68, 40, 8); g.fill(); g.save(); g.translate(-34, -13); g.rotate(-0.24); g.beginPath(); g.roundRect(0, -18, 68, 18, 5); g.fill(); hole(g, () => { for (const x of [21, 47]) { g.beginPath(); g.moveTo(x, -20); g.lineTo(x + 11, -20); g.lineTo(x + 3, 2); g.lineTo(x - 8, 2); g.fill(); } }); g.restore(); hole(g, () => { g.beginPath(); g.moveTo(-9, 2); g.lineTo(15, 14); g.lineTo(-9, 26); g.fill(); }); },
  arrow: (g) => poly(g, [0, -30], [24, -4], [10, -4], [10, 28], [-10, 28], [-10, -4], [-24, -4]),                    // points away from the front; use `turn`
  chevron: (g) => { g.lineWidth = 13; line(g, [-22, 2], [0, -20], [22, 2]); line(g, [-22, 26], [0, 4], [22, 26]); },
  camera: (g) => { g.beginPath(); g.roundRect(-32, -10, 44, 34, 8); g.fill(); poly(g, [18, 4], [32, -5], [32, 19], [18, 10]); oval(g, -21, -20, 9); oval(g, 0, -21, 11); },
  cross: (g) => { g.lineWidth = 15; line(g, [-19, -19], [19, 19]); line(g, [19, -19], [-19, 19]); },
  paw: (g, i, j) => { g.rotate((i + j) % 2 ? 0.25 : -0.25); oval(g, 0, 13, 19, 15); for (const [x, y] of [[-23, -5], [-9, -19], [9, -19], [23, -5]]) oval(g, x, y, 7.5, 9.5); },
  gust: (g) => { g.lineWidth = 9; g.beginPath(); g.moveTo(-32, -4); g.lineTo(10, -4); g.arc(10, -17, 13, Math.PI / 2, -Math.PI, true); g.stroke(); g.beginPath(); g.moveTo(-20, 14); g.lineTo(20, 14); g.arc(20, 23, 9, -Math.PI / 2, Math.PI * 0.8); g.stroke(); },
  cloud: (g) => { oval(g, -14, 6, 16); oval(g, 6, -6, 20); oval(g, 22, 9, 13); g.beginPath(); g.roundRect(-30, 4, 65, 18, 9); g.fill(); },
  drop: (g) => { g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(8, -12, 21, -4, 21, 11); g.arc(0, 11, 21, 0, Math.PI); g.bezierCurveTo(-21, -4, -8, -12, 0, -30); g.fill(); },
  swirl: (g) => { g.lineWidth = 10; g.beginPath(); for (let k = 0; k <= 60; k++) { const a = k / 60 * TAU * 1.75, r = 3 + k / 60 * 27; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); },
  room: (g) => { g.lineWidth = 10; line(g, [8, 26], [26, 26], [26, -26], [-26, -26], [-26, 26], [-10, 26]); },
  star: (g) => poly(g, ...Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + k / 10 * TAU, r = k % 2 ? 13 : 28; return [Math.cos(a) * r, Math.sin(a) * r]; })),
};

// ------------------------------------------------------------------ emblem building blocks
// Warm white backing slab that follows the symbol `grow` metres outside its outline: this rim makes every emblem read on any background.
export function cookie(outline, { grow = 0.07, depth = 0.14, bevel = 0.04, round = 0.05, steps = 2 } = {}) {
  const S = outline instanceof THREE.Shape ? outline.getPoints(8) : roundPath(outline, round, steps).map((p) => new THREE.Vector2(p[0], p[1])), g = new THREE.ExtrudeGeometry(new THREE.Shape(S), { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: grow - bevel, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2 + bevel); return smooth(g.index ? g.toNonIndexed() : g, 0.55);
}
// Raised symbol, right through the slab so that it shows on both faces. depth must be larger than the cookie's.
export const relief = (outline, depth = 0.24, o = {}) => extrude(outline, depth, { bevel: 0.04, round: 0.05, steps: 2, bseg: 1, curve: 6, ...o });

// ------------------------------------------------------------------ the zone
export function zone(m, o) {
  const size = o.size, [w, h, d] = size, col = o.color ?? ZONE.trigger, accent = o.on ? LIT : o.accent ?? WARM, P = plan(size, o.shape), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.02 }), lamp = o.on ? M(LIT, { kind: 'glow' }) : toy;
  const paints = { toy, color: col, light: tint(col, 0.12), dark: tint(col, -0.14), accent: WARM, ink: C.ink };
  const lampO = (x) => (o.on ? { shade: (a, b) => 0.9 + b * 0.4, ...x } : { tone: accent, ...x });
  const A = clamp(Math.min(w, d) * 0.19, 0.24, 0.6), AV = clamp(h * 0.2, 0.2, 0.6), sides = P.sides(INSET).map(track), n = sides.length;

  // corners: a flat rounded bracket hugging the edge, with a turned peg standing on it (a short one hanging from the top corners)
  const out = P.sides(0.0).map(track), inn = P.sides(PLATE).map(track), bent = Array.isArray(o.shape) || o.shape !== 'round' ? [0, 1] : [0, 0.34, 0.67, 1], TH = 0.13;
  const peg = lathe([[0.15, 0], [0.155, 0.05, 0.03], [0.085, 0.09, 0], [0.125, AV * 0.42, 0.12], [0.07, AV - 0.02, 0], [0.105, AV + 0.01, 0], [0.09, AV + 0.06]], { seg: 10, steps: 1 }), drop = lathe([[0.13, 0], [0.13, 0.05, 0.03], [0.07, 0.1, 0], [0.07, 0.18]], { seg: 8, steps: 1 });
  const knob = ball(0.14, 10, 6), stud = ball(0.06, 7, 4, 1, 0.55, 1);
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n, F = sides[i], B = sides[p], c = F.at(0), pts = [], add = (T, s, r) => { const q = T.at(s); pts.push([q.x, -q.z, r]); };
    for (const t of [...bent].reverse()) if (t) add(out[p], out[p].len - A * t * out[p].len / B.len - INSET * t, t === 1 ? 0.12 : 0.02); add(out[i], 0, 0.13); for (const t of bent) if (t) add(out[i], A * t * out[i].len / F.len + INSET * t, t === 1 ? 0.12 : 0.02);
    for (const t of [...bent].reverse()) if (t) add(inn[i], Math.max(0.03, A * t - (PLATE - INSET) * t) * inn[i].len / F.len, t === 1 ? 0.12 : 0.02); add(inn[i], 0, 0.1); for (const t of bent) if (t) add(inn[p], inn[p].len - Math.max(0.03, A * t - (PLATE - INSET) * t) * inn[p].len / B.len, t === 1 ? 0.12 : 0.02);
    const plate = extrude(pts, TH, { bevel: 0.045, steps: 2, bseg: 1 }).rotateX(-Math.PI / 2);
    for (const top of o.top === false ? [0] : [0, 1]) {
      const y = top ? h - TH : 0, sh = { shadow: !top };
      m.add(plate, toy, { tone: col, shade: 1.16, p: [0, y + TH / 2, 0], ...sh });
      if (!top) for (const T of [F, B]) { const q = T.at(T === F ? A - 0.06 : T.len - A + 0.06); m.add(stud, lamp, lampO({ p: [q.x, y + TH, q.z], shade: 1.1, ...sh })); }
      m.add(top ? drop : peg, toy, { tone: col, shade: 1.12, p: [c.x, top ? y + 0.02 : TH - 0.02, c.z], s: top ? [1, -1, 1] : 1, ...sh });
      m.add(knob, lamp, lampO({ p: [c.x, top ? y - 0.23 : TH + AV + 0.11, c.z], s: top ? 0.85 : 1, shade: 1.12, ...sh }));
    }
  }

  // ribbon or rope along the ground, pinned about every 1.3 m
  const rope = o.edge === 'rope', own = typeof o.edge === 'function', band = rope ? 'rope' : paint(own ? 'zone-edge:' + fnKey(o.edge) : 'zone-ribbon:' + col, 256, 64, 1, own ? o.edge : satin(col)), em = M(o.edgeColor ?? (rope ? 0xf0c98a : 0xffffff), { tex: band });
  const total = sides.reduce((s, T) => s + T.len, 0), pitch = Math.max(1.3, total / 70), pin = lathe([[0.1, 0], [0.095, 0.035, 0], [0.05, 0.057, 0], [0, 0.062]], { seg: 9, steps: 1 });
  for (const T of sides) { const s0 = A * 0.8, s1 = T.len - A * 0.8; if (s1 - s0 < 0.1) continue; const k = Math.max(1, Math.round((s1 - s0) / pitch));
    const g = padded(T, s0, s1, rope ? 0.075 : 0.125, rope ? 0.13 : 0.085, rope ? 0.1 : 0.03, k, o.shape === 'round' ? 5 : 4); if (rope) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * 0.25, u.getX(i)); } m.add(g, em, { shade: 1.12 });
    for (let i = 1; i < k; i++) { const q = T.at(mix(s0, s1, i / k)); m.add(pin, lamp, lampO({ p: [q.x, rope ? 0.075 : 0.02, q.z], shade: 1.1 })); } }

  // floor
  if (o.floor !== false) {
    m.add(washGeo(P), M(o.on ? 0xffee9a : pale(col), { kind: 'glow', tex: washTex(), opacity: o.on ? 0.79 : 0.66, offset: 1 }), { p: [0, 0.012, 0], ao: false, shadow: false });
    const g = o.motif && motifGeo(P, o.pitch ?? 1, o.turn ?? 0);
    if (g) { const t = motifTex(fnKey(o.motif), o.motif); if (t) t.wrapS = t.wrapT = THREE.RepeatWrapping; m.add(g, M(tint(col, 0.02), { kind: 'glow', tex: t, opacity: 0.78, offset: 2 }), { p: [0, 0.02, 0], ao: false, shadow: false }); }
  }

  // emblem: inside the box near the top, or just above it when the zone is too low to leave Lad room
  const k = clamp(Math.sqrt(Math.min(w, d) / 4), 0.72, 1.6) * 1.12 * (o.emblemScale ?? 1), low = h - 1.15 * k < 1.6, y = low ? h + 0.62 * k : h - 0.5 * k, e = m.node('emblem', [0, y, 0]);
  e.scale.setScalar(k); e.userData.y = y; if (o.emblem) { const from = m.items.length; o.emblem(m, e, paints); for (const it of m.items.slice(from)) it.shadow = false; } // no stray shadow on the floor of the zone
  return { emblem: e, P: paints, h: y };
}

// Calm float: a slow bob and a swing of the emblem to either side, so its shape shows. Period 6 s. on: a quicker, happier hop.
export function zoneAnimate(group, t, opts = {}) {
  const e = group.getObjectByName('emblem'); if (!e) return; const y = e.userData.y ?? (e.userData.y = e.position.y);
  if (opts.on) { const q = (t * 1.25) % 1; e.position.y = y + 0.09 * Math.sin(Math.PI * q); e.rotation.set(0, 0.3 * Math.sin(t * TAU * 1.25 / 2), 0.07 * Math.sin(t * TAU * 1.25 / 2)); return; }
  e.position.y = y + 0.045 * Math.sin(t * TAU / 3); e.rotation.set(0, 0.42 * Math.sin(t * TAU / 6), 0);
}
export const zoneVariants = ([w, h, d], extra = []) => [{ label: `Normal, ${w} x ${h} x ${d} m`, opts: {} }, ...extra, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Long, 12 x 3 x 3 m', opts: { size: [12, 3, 3] } }, { label: 'Big, 14 x 6 x 10 m', opts: { size: [14, 6, 10] } }];
export const zoneHitbox = ([w, h, d], note, shape) => [shape === 'round' && Math.abs(w - d) < 0.01 ? { type: 'cylinder', size: [w / 2, h], pos: [0, 0, 0], sensor: true, note } : { type: 'box', size: [w, h, d], pos: [0, 0, 0], sensor: true, note }];
