// Level Door: a plump castle doorway. A cream stone arch on two fluted columns, painted double doors with a star shaped window
// that splits down the middle when they swing open, and a painted whirl behind them.
// opts.state: 'closed' (default) | 'open' | 'locked' | 'cycle' (gallery only: shows the doors opening and closing). opts.color: the level's colour.
// Moving nodes: leafL, leafR (pivot at the hinge, rotation.y = -/+ angle), swirl (rotation.z), lock (only when locked).
import { THREE, Model, M, C, TAU, clamp, sstep, mix, rbox, extrude, loft, lathe, tube, ball, starPts, heartPts, paint as canvas, softBlobs, picture, tint, metreUV } from '../worldkit.js';

const FLOOR = 0.3, SPRING = 2.5, IN = 1.1, OPEN = 1.5; // floor height, arch centre height, half width of the doorway, open angle (86 degrees: clears the columns)
const HX = 1.08, HZ = 0.14, LY = FLOOR + 0.04, CY = 2.335; // hinge x and z, bottom of the leaves, height of the star window
const arc = (cx, cy, r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [cx + Math.cos(t) * r, cy + Math.sin(t) * r, 0]; });
const HALF = Math.PI / 2;

// sunny plaster stone: nearly white, a few broad warm patches. And brushed door paint: soft long strokes, no knots
const plaster = () => canvas('leveldoor-plaster', 256, 256, 2, (g, w, h) => { g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 26, 24, 64, ['#e2b98a', '#ffffff', '#d8b0a0'], 0.16); softBlobs(g, w, h, 8, 26, 4, 9, ['#c99a72', '#ffffff'], 0.22); });
const brushed = () => canvas('leveldoor-brushed', 128, 256, [0.8, 1.6], (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 15; i++) { const x = (i * 47) % w, k = 5 + (i * 7) % 9, f = i % 3; g.strokeStyle = f ? 'rgba(70,50,130,0.09)' : 'rgba(40,20,90,0.13)'; g.lineWidth = f ? k : 3; for (const o of [-w, 0, w]) { g.beginPath(); for (let y = 0; y <= h; y += 16) g.lineTo(x + o + Math.sin(y / h * TAU + i) * 5, y); g.stroke(); } } });

// the whirl: three fat painted arms running into a warm bright heart, fading to the dark of the recess at the rim
function whirl(color) {
  return picture('leveldoor-whirl-' + color.toString(16), 256, 256, (g, w, h) => {
    const im = g.createImageData(w, h), rgb = (c) => { const n = new THREE.Color(c).getHex(); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const deep = rgb(deepOf(color)), mid = rgb(tint(color, -0.06, 0.1)), light = rgb(tint(color, 0.13, 0.1)), hot = [255, 246, 205];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = (x + 0.5) / w * 2 - 1, Y = (y + 0.5) / h * 2 - 1, r = Math.hypot(X, Y), a = Math.atan2(Y, X), s = Math.sin(3 * a + 7.5 * Math.log(r + 0.12)), k = (y * w + x) * 4;
      const body = 1 - sstep(0.62, 0.98, r), A = sstep(-0.35, -0.1, s) * body, B = sstep(0.45, 0.65, s) * (1 - sstep(0.5, 0.85, r)), H = 1 - sstep(0.12, 0.28, r + s * 0.035);
      for (let j = 0; j < 3; j++) { let c = mix(deep[j], mid[j], A); c = mix(c, light[j], B); im.data[k + j] = mix(c, hot[j], H); } im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
}
const deepOf = (c) => tint(c, -0.3, 0.05);

// one leaf in its own space: hinge on x = 0, front face on z = 0, meeting edge at x = L
function leaf(m, node, side, paint, gold, color) {
  const L = 1.073, ax = 1.08, ay = SPRING - LY, R = 1.065, cy = CY - LY, D = 0.17, put = (g, mat, o = {}) => m.add(g, mat, { in: node, ...o, p: [(o.p?.[0] ?? 0) * side, o.p?.[1] ?? 0, o.p?.[2] ?? 0], s: [side, 1, 1], r: o.r });
  const outline = [[0.015, 0, 0], [L, 0, 0], ...arc(L, cy, 0.45, -HALF, -3 * HALF, 8), [L, ay + R, 0], ...arc(ax, ay, R, HALF + 0.12, Math.PI, 8)];
  const low = [[0.19, 0.27, 0.1], [L - 0.17, 0.27, 0.1], [L - 0.17, 0.98, 0.1], [0.19, 0.98, 0.1]];
  const r2 = 0.63, a0 = Math.asin((1.42 - cy) / r2), up = [[0.19, 1.42, 0.06], ...arc(L, cy, r2, Math.PI - a0, HALF + 0.27, 7), ...arc(ax, ay, 0.89, HALF + 0.19, Math.PI, 6)];
  const rail = tint(color, -0.03), field = tint(color, 0.05, 0.2);
  put(extrude(outline, D, { bevel: 0.035, holes: [[...low].reverse(), [...up].reverse()], bseg: 1, steps: 2 }), paint, { p: [0, 0, -D / 2], tone: rail });
  put(extrude(low, 0.15, { bevel: 0.07, bseg: 1 }), paint, { p: [0, 0, -D / 2], tone: field });
  put(extrude(up, 0.15, { bevel: 0.055, bseg: 1, steps: 2 }), paint, { p: [0, 0, -D / 2], tone: field });
  // half of the gold star window; both halves make one star when shut
  const st = Array.from({ length: 6 }, (_, i) => { const a = -HALF - i * Math.PI / 5, q = i % 2 ? 0.4 : 0.215; return [L + Math.cos(a) * q, cy + Math.sin(a) * q, 0]; });
  put(extrude([...arc(L, cy, 0.54, HALF, 3 * HALF, 10), ...st], 0.27, { bevel: 0.045, bseg: 2, round: 0 }), gold, { p: [0, 0, -D / 2] });
  // strap hinges with a heart at the tip, wrapped round a fat knuckle
  for (const y of [0.13, 1.17]) {
    put(extrude([[0, -0.075], [0.56, -0.05], [0.56, 0.05], [0, 0.075]], 0.07, { bevel: 0.025, round: 0, bseg: 1 }), gold, { p: [0.0, y, 0.02] });
    put(extrude(heartPts(0.31, 12), 0.1, { bevel: 0.04, bseg: 1 }), gold, { p: [0.62, y, 0.025] });
    put(lathe([[0, -0.14], [0.068, -0.14], [0.068, 0.14], [0, 0.14]], { seg: 8, fillet: 0.03, steps: 1 }), gold, { p: [0.0, y, 0.0] });
  }
  // ring handle hanging from a round boss
  put(lathe([[0, 0], [0.09, 0], [0.09, 0.03], [0.05, 0.075], [0, 0.085]], { seg: 12, fillet: 0.02, steps: 1 }), gold, { p: [L - 0.12, 1.2, -0.005], r: [HALF, 0, 0] });
  put(tube(Array.from({ length: 10 }, (_, i) => [Math.sin(i / 10 * TAU) * 0.115, -Math.cos(i / 10 * TAU) * 0.125, 0]), 0.028, 0.028, { closed: true, seg: 5, rings: 12, up: new THREE.Vector3(0, 0, 1) }), gold, { p: [L - 0.12, 1.07, 0.06], r: [0.12, 0, 0] });
}

function build(opts = {}) {
  const m = new Model(), state = opts.state || 'closed', locked = state === 'locked', color = opts.color ?? 0x9b6bff;
  const stone = M(0xffffff, { tex: plaster(), rim: 0.28 }), paint = M(0xffffff, { tex: brushed(), rim: 0.12 }), gold = M(C.gold, { kind: 'metal' });
  const cream = 0xffedc6, cream2 = 0xffdfa8, tan = 0xffcf88, tan2 = 0xf2ad60;
  // two broad steps with generous round corners, and a runner in the level's colour
  const step = (w, z0, z1, y, h, r, tone) => m.add(extrude([[-w / 2, -z1, r], [w / 2, -z1, r], [w / 2, -z0, 0.14], [-w / 2, -z0, 0.14]], h, { bevel: 0.045, steps: 5, bseg: 1 }), stone, { p: [0, y + h / 2, 0], r: [-HALF, 0, 0], tone });
  step(3.8, -1.05, 1.05, 0, 0.16, 0.42, tan2); step(3.5, -0.8, 0.76, 0.13, FLOOR - 0.13, 0.26, tan);
  const run = [[0, 0.312, 0.24], [0, 0.312, 0.5], [0, 0.312, 0.7], [0, 0.29, 0.772], [0, 0.2, 0.785], [0, 0.172, 0.83], [0, 0.17, 0.95], [0, 0.155, 1.045], [0, 0.09, 1.07], [0, 0.03, 1.07]];
  const lane = (x, w, h, tone, lift) => m.add(tube(run.map(([, y, z]) => [x, y, z]), w, h, { seg: x ? 5 : 8, rings: 11, square: 6, up: new THREE.Vector3(0, 1, 0) }), stone, { tone });
  lane(0, 0.66, 0.018, tint(color, -0.02, 0.05)); for (const s of [-1, 1]) lane(s * 0.52, 0.06, 0.028, 0xffc93c);
  // piers behind, fluted columns in front, one impost across both
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const w = i % 2 ? 0.53 : 0.62; m.add(rbox(w, 0.66, 0.64, 0.05, { seg: 1 }), stone, { p: [s * (IN + w / 2), FLOOR + i * 0.66 - 0.005, -0.13], tone: i % 2 ? cream : cream2 }); }
    const x = s * 1.41, z = 0.35;
    m.add(rbox(0.56, 0.16, 0.54, 0.04, { seg: 1 }), stone, { p: [x, FLOOR - 0.01, z], tone: tan });
    m.add(lathe([[0.2, 0], [0.265, 0], [0.265, 0.13], [0.2, 0.13], [0.22, 0.22], [0.17, 0.23]], { seg: 16, fillet: 0.05, steps: 1 }), stone, { p: [x, FLOOR + 0.14, z], tone: cream });
    m.add(loft([[0, 0.2, 0.2], [0.5, 0.22, 0.22], [1.0, 0.2, 0.2], [1.42, 0.17, 0.17]], { seg: 32, rings: 4, capA: false, capB: false, f: (u) => 1 - 0.2 * (0.5 + 0.5 * Math.cos(u * TAU * 8)) }), stone, { p: [x, FLOOR + 0.34, z], tone: cream });
    m.add(lathe([[0.13, 0], [0.19, 0], [0.19, 0.07], [0.13, 0.07]], { seg: 16, fillet: 0.03, steps: 1 }), gold, { p: [x, 1.98, z] });
    m.add(lathe([[0.15, 0], [0.18, 0.1], [0.27, 0.16], [0.27, 0.24]], { seg: 16, fillet: 0.05, steps: 1 }), stone, { p: [x, 2.05, z], tone: cream });
    m.add(rbox(0.7, 0.22, 1.12, 0.055, { seg: 1 }), stone, { p: [s * 1.41, SPRING - 0.22, 0.075], tone: tan });
  }
  // fat voussoirs, every other one a little prouder, and a painted keystone with a gold star
  const key = 0.23, one = (HALF - key) / 4;
  const wedge = (r0, r1, half, d) => extrude([...arc(0, 0, r1, HALF - half, HALF + half, 2), ...arc(0, 0, r0, HALF + half, HALF - half, 2)], d, { bevel: 0.06, round: 0, bseg: 2 });
  const big = wedge(IN, 1.72, one / 2, 1.06), small = wedge(IN, 1.64, one / 2, 0.98);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.add(i % 2 ? small : big, stone, { p: [0, SPRING, 0.07], r: [0, 0, s * (key + one * (i + 0.5))], tone: i % 2 ? cream : cream2 });
  m.add(extrude([[-0.255, 1.1], [0.255, 1.1], [0.43, 1.84, 0.09], [-0.43, 1.84, 0.09]], 1.2, { bevel: 0.07, round: 0.04 }), stone, { p: [0, SPRING, 0.08], tone: tint(color, 0.02) });
  m.add(extrude(starPts(0.235, 0.135), 0.12, { bevel: 0.045, round: 0.04, steps: 1, bseg: 2 }), locked ? stone : gold, { p: [0, SPRING + 1.51, 0.7], ...(locked ? { tone: 0xb9b6c8 } : {}) });
  // back wall: plaster outside, the dark of the recess inside
  const wall = (r, y) => [[-r, y, 0], [r, y, 0], ...arc(0, SPRING, r, 0, Math.PI, 14)];
  m.add(extrude(wall(1.16, FLOOR - 0.02), 0.1, { bevel: 0.01, bseg: 1 }), stone, { p: [0, 0, -0.35], tone: cream2 });
  m.add(extrude(starPts(0.56, 0.32, 5), 0.12, { bevel: 0.05, round: 0.08, steps: 1, bseg: 1 }), stone, { p: [0, 2.3, -0.445], tone: tint(color, 0.04) });
  m.add(lathe([[0.78, 0], [0.78, 0.06], [0, 0.06]], { seg: 28, fillet: 0.04, steps: 1 }), stone, { p: [0, 2.3, -0.39], r: [-HALF, 0, 0], tone: cream });
  // a little daisy that found a crack in the top step
  const D = [1.5, FLOOR - 0.13, 0.86];
  m.add(tube([[0, 0, 0], [0.03, 0.18, 0.02], [0, 0.34, 0.05]], 0.022, 0.022, { seg: 5, rings: 3 }), stone, { p: D, tone: C.leaf });
  for (const s of [-1, 1]) m.add(ball(0.5, 8, 5, 0.26, 0.05, 0.13), stone, { p: [D[0] + s * 0.11, D[1] + 0.07, D[2]], r: [0, 0, s * 0.5], tone: C.leafLight });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(ball(0.5, 6, 4, 0.12, 0.12, 0.05), stone, { p: [D[0] + Math.sin(a) * 0.08, D[1] + 0.36 + Math.cos(a) * 0.08, D[2] + 0.06], tone: 0xffffff, ao: false }); }
  m.add(ball(0.055, 8, 5), stone, { p: [D[0], D[1] + 0.36, D[2] + 0.08], tone: C.yellow, ao: false });

  if (!locked) {
    // the still dark of the recess, the turning whirl and the stars it carries share one painted picture
    const glow = M(0xffffff, { tex: whirl(color), kind: 'glow' }), flat = (pts, uv) => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])))), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, uv, uv); return g; };
    m.add(flat(wall(1.12, FLOOR), 0.03), glow, { p: [0, 0, -0.29], ao: false, shadow: false });
    const sw = m.node('swirl', [0, 2.2, -0.26]); m.add(new THREE.CircleGeometry(1.55, 40), glow, { in: sw, ao: false, shadow: false });
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = [0.72, 1.0, 0.86][i % 3], r = i % 2 ? 0.09 : 0.13; m.add(flat(starPts(r, r * 0.52), 0.5), glow, { in: sw, p: [Math.cos(a) * q, Math.sin(a) * q, 0.05], r: [0, 0, a * 2], ao: false, shadow: false }); }
  } else m.add(metreUV(new THREE.ShapeGeometry(new THREE.Shape(wall(1.12, FLOOR).map((q) => new THREE.Vector2(q[0], q[1])))).toNonIndexed()), stone, { p: [0, 0, -0.29], tone: deepOf(color), ao: false });
  const lf = m.node('leafL', [-HX, LY, HZ]), rt = m.node('leafR', [HX, LY, HZ]);
  leaf(m, lf, 1, paint, gold, color); leaf(m, rt, -1, paint, gold, color);
  if (locked) {
    const k = m.node('lock', [0, CY, HZ]);
    for (const s of [-1, 1]) {
      m.add(rbox(2.3, 0.27, 0.09, 0.035, { seg: 1 }), M(0xb4c8ea, { kind: 'metal', tex: 'metal', reflect: 0.3 }), { in: k, p: [Math.sin(s * 0.62) * 0.135, -Math.cos(0.62) * 0.135, 0.12 + s * 0.012], r: [0, 0, s * 0.62] });
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) m.add(ball(0.08, 8, 4, 1, 1, 0.7), gold, { in: k, p: [x * 0.8, y * 0.572, 0.165] });
    m.add(extrude(starPts(0.76, 0.445), 0.2, { bevel: 0.075, round: 0.13, bseg: 2 }), gold, { in: k, p: [0, 0, 0.28] });
    m.add(lathe([[0.31, 0], [0.31, 0.06], [0.25, 0.1], [0, 0.11]], { seg: 22, fillet: 0.03, steps: 1 }), stone, { in: k, p: [0, 0, 0.36], r: [HALF, 0, 0], tone: 0xfff3d6 });
    m.add(extrude([...arc(0, 0.055, 0.085, -0.95, Math.PI + 0.95, 12), [-0.09, -0.17, 0.03], [0.09, -0.17, 0.03]], 0.04, { bevel: 0.01, round: 0, bseg: 1 }), stone, { in: k, p: [0, 0, 0.465], tone: C.navy });
  }
  pose(m.root, 1); const g = m.done({ ao: 0.5 }); /* soft shade is baked with the doors open, so their backs stay bright */ pose(g, state === 'open' ? 1 : 0); return g;
}
function pose(g, k) { const l = g.getObjectByName('leafL'), r = g.getObjectByName('leafR'); if (l) l.rotation.y = -OPEN * k; if (r) r.rotation.y = OPEN * k; }

export default {
  id: 'progress_door', label: 'Level Door', family: 'Level flow', size: [3.8, 4.4, 2.1],
  build,
  animate(g, t, opts = {}) {
    const st = opts.state || 'closed', s = g.getObjectByName('swirl'), k = g.getObjectByName('lock');
    if (s) s.rotation.z = t * 0.9;
    if (st === 'open') pose(g, 1 + Math.sin(t * 1.1) * 0.012);
    if (st === 'cycle') { const c = t % 6; pose(g, sstep(0.8, 1.7, c) * (1 - sstep(4.4, 5.2, c)) + Math.sin(clamp((c - 1.7) / 0.7) * Math.PI) * -0.04); }
    if (k) { const c = t % 4, e = c < 0.7 ? Math.sin(c / 0.7 * Math.PI) : 0; k.rotation.z = Math.sin(c * 36) * 0.03 * e; } // the lock rattles now and then
  },
  variants: [{ label: 'Closed', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Locked', opts: { state: 'locked' } }, { label: 'Opening and closing', opts: { state: 'cycle' } }, { label: 'Another level colour, open', opts: { state: 'open', color: 0xf0483e } }, { label: 'Another level colour, closed', opts: { color: 0x1fa8d8 } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [3.8, 0.16, 2.1], pos: [0, 0, 0], note: 'first step' },
    { type: 'box', size: [3.5, FLOOR - 0.16, 1.56], pos: [0, 0.16, -0.02], note: 'second step' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.6, SPRING - FLOOR, 1.08], pos: [s * 1.41, FLOOR, 0.07], note: 'pier and column' })),
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.0, 0.56, 1.04], pos: [s * 0.8, SPRING + 0.77, 0.07], rot: [0, 0, -s * 0.87], note: 'side of the arch' })),
    { type: 'box', size: [1.1, 0.72, 1.1], pos: [0, 3.62, 0.07], note: 'top of the arch' },
    { type: 'box', size: [2.2, 3.2, 0.16], pos: [0, FLOOR, -0.36], note: 'back wall' },
    ...(opts.state === 'open' ? [-1, 1].map((s) => ({ type: 'box', size: [0.2, 2.9, 1.05], pos: [s * 0.95, LY, 0.67], note: 'open door leaf' })) : [{ type: 'box', size: [2.2, 3.2, 0.24], pos: [0, FLOOR, 0.06], note: 'shut doors: switch off as they open' }]),
  ],
  notes: 'A plump castle doorway with painted double doors. A star window sits where the doors meet, so the magic behind them shines through and the star splits in two when they swing open. A locked door has crossed steel bars and a big gold star lock, and its keystone star turns to plain stone. The doors, keystone and carpet take the colour of the level. The arch, columns, steps and shut doors are solid; the doorway is free to walk into when open.',
};
