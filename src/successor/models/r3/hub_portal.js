import { Model, THREE, V3, TAU, mix, clamp, M, paint, css, extrude } from '../worldkit.js';
import { crisp, lay, hue, blend, solid } from './_gates_craft.js';
import { portal, ripple } from './_gates_portal.js';
// A toy chest at house scale, built like the approved crate: a yellow frame of posts and rails with broad upright boards set back
// in it, a big lid resting open on the back edge and one ball in the top. The shared portal graphic stands inside the arched doorway.
const COLOR = 0x4fd36a, OPEN = -1.92, CYCLE = 5;
const FX = 1.65, FZ = 1.3, H = 3.3, RIM = 0.28; // top frame: half sizes, top, depth
const PX = 1.6, PZO = 1.25, POST = 0.22, RAIL = 0.24, BX = 1.51, BZ = 1.15, FOOT = 0.04; // posts, bottom rail, boards behind them, how much narrower it stands at the ground
const DW = 1.02, SPRING = 1.4, TOP = 2.4, CASE = 0.1, MAT = 0.035, PZ = 0.55, WELL = H - 0.35, BALL = 0.6; // doorway half width, arch, casing, floor, portal plane, floor of the open top, ball
const LX = 1.7, LB = -0.04, LF = 2 * FZ + 0.05, DROP = -0.1, EDGE = 0.17, CROWN = 0.62, LIP = 0.17; // lid from its hinge on the back edge: half width, back, front, how far it laps over the frame, height at the edge and in the middle, wall thickness
const reddish = (c) => { const h = new THREE.Color(c).getHSL({}).h; return h < 0.1 || h > 0.93; };
export const trimFor = (color) => (reddish(color) ? 0xffcc40 : 0xffc22e); // red and orange boxes need a slightly paler yellow

// The sheet: three box boards side by side (53 px each from row 6, grain along u), one honey board, the ball's stripes, and plain colours along the foot.
const spot = (u, px) => [u, 1 - px / 256], FLAT = ['trim', 'inside', 'cream', 'white', 'warm', 'box'], SWATCH = Object.fromEntries(FLAT.map((k, i) => [k, spot((i * 40 + 20) / 256, 244)]));
const deepOf = (c) => { const h = {}; new THREE.Color(c).getHSL(h, THREE.SRGBColorSpace); return new THREE.Color().setHSL(reddish(c) ? 0.98 : h.h + 0.04, Math.max(0.45, h.s * 0.9), 0.22, THREE.SRGBColorSpace).getHex(); }; // the box colour in shadow, leaning cool
const sheet = (color, accent, inside) => paint('hub_portal:chest:' + [color, accent].map((c) => new THREE.Color(c).getHexString()).join(), 256, 256, 0, (g) => {
  const row = (y, h, c) => { g.fillStyle = css(c); g.fillRect(0, y, 256, h); };
  const board = (y, h, c, d, [q, k, w]) => { row(y, h, c); row(y, 5, blend(c, d, 0.1)); row(y + h - 5, 5, blend(c, d, 0.14)); row(y, 2, blend(c, d, 0.6)); row(y + h - 2, 2, blend(c, d, 0.6));
g.strokeStyle = css(blend(c, d, 0.07)); g.lineWidth = w; g.beginPath(); g.moveTo(-9, y + q); g.bezierCurveTo(80, y + q - k, 170, y + q + k, 265, y + q); g.stroke(); }; // one broad soft grain, the whole length of the board
  const deep = deepOf(color); row(0, 172, blend(color, deep, 0.6)); [[33, 14, 11], [21, -13, 9], [29, 12, 12]].forEach((s, i) => board(6 + i * 53, 53, i === 1 ? blend(color, deep, 0.05) : color, deep, s));
  board(171, 37, 0xf2ac58, 0x7a3c14, [19, 9, 7]);
  row(208, 24, 0xfff6e2); g.fillStyle = css(reddish(color) ? 0x3f8ff0 : 0xf4503c); g.fillRect(0, 208, 92, 24); g.fillRect(164, 208, 92, 24);
  [accent, inside, 0xffedc4, 0xfffcf2, 0xe9a24c, color].forEach((c, i) => { g.fillStyle = css(c); g.fillRect(i * 40, 232, 40, 24); });
});
const soup = (t) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.flatMap((p) => [p[0], p[1], p[2]]), 3)); return g; };
const quad = (a, b, c, d) => [a, b, c, a, c, d]; // counter-clockwise
// A band that runs round a rectangle with narrow cut corners. profile: [[in from the outer edge, y], ...]; its visible side is on the right of its direction of travel seen from outside
const band = (x, z0, z1, cut, profile) => { const at = ([o, y]) => { const c = cut, a = x - o, p = z1 - o, q = z0 + o; return [[-a + c, y, p], [a - c, y, p], [a, y, p - c], [a, y, q + c], [a - c, y, q], [-a + c, y, q], [-a, y, q + c], [-a, y, p - c]]; }, t = [];
  for (let i = 0; i < profile.length - 1; i++) { const A = at(profile[i]), B = at(profile[i + 1]); for (let k = 0; k < 8; k++) { const n = (k + 1) % 8; t.push(...quad(A[k], A[n], B[n], B[k])); } } return t; };
const arch = (w, spring, top, n = 16) => [[w, 0], ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.cos(a) * w, spring + Math.sin(a) * (top - spring)]; }), [-w, 0]]; // from the right foot over to the left foot
const flower = () => { const s = new THREE.Shape(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU, r = 0.13 + 0.095 * Math.pow(Math.abs(Math.cos(a * 2.5)), 0.7); return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r); })); s.holes.push(new THREE.Path(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.cos(i / 10 * TAU) * 0.06, Math.sin(i / 10 * TAU) * 0.06)))); return new THREE.ShapeGeometry(s); };

function build({ color = COLOR, accent = trimFor(color), shut = false } = {}) {
  const m = new Model(), P = solid(M(0xffffff, { tex: sheet(color, accent, blend(color, deepOf(color), 0.5)), glow: 0.3 })), warm = (lid) => (p, n) => blend(0xffffff, reddish(color) ? 0xffc890 : 0xffdf9c, Math.max(lid ? 0 : -n.y, -n.z, Math.abs(n.x) * 0.6)); // yellow leans to orange in the shade, never to olive
  const lining = solid(M(0xffffff, { tex: sheet(color, accent, blend(color, deepOf(color), 0.5)), glow: 0.24 }));
  const plain = (g, k, o = {}) => { g = lay(crisp(g), () => SWATCH[k]); m.add(k === 'trim' ? hue(g, warm(o.in)) : g, o.mat || P, o); };
  const under = H - RIM, foot = (p) => { const k = FOOT * (1 - clamp(p[1] / under)); return [p[0] - Math.sign(p[0]) * k * clamp((Math.abs(p[0]) - 1.18) / 0.1), p[1], p[2] + (p[2] < 0 ? k : 0)]; }; // sides and back lean in a little toward the ground, the front stays upright for the doorway
  // ---- the boards, three a side, set back behind the frame
  const ix = PX - POST + 0.02, iz = PZO - POST + 0.02, hole = arch(DW + 0.04, SPRING, TOP + 0.04), face = new THREE.ShapeGeometry(new THREE.Shape([[ix, 0], [ix, under], [-ix, under], [-ix, 0], ...hole.slice().reverse()].map((p) => new THREE.Vector2(...p))));
  const f = face.toNonIndexed().attributes.position, t = [-1, 1].flatMap((s) => quad([s * BX, 0, s * iz], [s * BX, 0, -s * iz], [s * BX, under, -s * iz], [s * BX, under, s * iz])).concat(quad([ix, 0, -BZ], [-ix, 0, -BZ], [-ix, under, -BZ], [ix, under, -BZ]));
  for (let i = 0; i < f.count; i++) t.push([f.getX(i), f.getY(i), BZ]);
  m.add(lay(crisp(soup(t.map(foot))), (p, n) => spot(0.05 + 0.9 * p.y / under, 6 + 159 * (0.5 + (Math.abs(n.x) > Math.abs(n.z) ? p.z / 2 / iz : p.x / 2 / ix)))), P);
  // ---- the frame: four posts, a low rail between them, and the top
  const b = 0.045, c = 0.05, T = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const line = [[PX - POST, BZ - 0.02], [PX - POST, PZO - c], [PX - POST + c, PZO], [PX - c, PZO], [PX, PZO - c], [PX, PZO - POST + c], [PX - c, PZO - POST], [BX - 0.02, PZO - POST]].map(([x, z]) => [x * sx, z * sz]);
    for (let i = 0; i < line.length - 1; i++) { const [p, q] = sx * sz > 0 ? [line[i], line[i + 1]] : [line[i + 1], line[i]]; T.push(...quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], under + 0.05, q[1]], [p[0], under + 0.05, p[1]])); }
  }
  const rail = (at, x0, x1, d, back) => { const pr = [[d, 0], [d, RAIL - b], [d - b, RAIL], [back, RAIL]]; for (let i = 0; i < 3; i++) T.push(...quad(at(x0, pr[i]), at(x1, pr[i]), at(x1, pr[i + 1]), at(x0, pr[i + 1]))); };
  const ex = PX - POST + 0.01, ez = PZO - POST + 0.01, rx = PX - 0.03, rz = PZO - 0.03;
  rail((x, [o, y]) => [-x, y, -o], -ex, ex, rz, BZ - 0.01);
  rail((x, [o, y]) => [o, y, -x], -ez, ez, rx, BX - 0.01); rail((x, [o, y]) => [-o, y, x], -ez, ez, rx, BX - 0.01);
  plain(soup(T.map(foot)), 'trim');
  plain(soup(band(FX, -FZ, FZ, 0.06, [[FX - BX + 0.02, under], [b, under], [0, under + b], [0, H - b], [b, H], [0.3 - b, H], [0.3, H - b]])), 'trim');
  if (!shut) { // ---- the open top: a warm floor and the one ball
    const a = FX - 0.3, q = FZ - 0.3; plain(soup([...band(a, -q, q, 0.06, [[0, H - b], [0, WELL]]), ...quad([-a, WELL, q], [a, WELL, q], [a, WELL, -q], [-a, WELL, -q])]), 'warm');
    const axis = V3(-0.42, 0.8, 0.42).normalize(), g = new THREE.SphereGeometry(BALL, 22, 9, 0, TAU, 0, Math.PI * 0.68);
    m.add(lay(g, (p) => spot(0.5 + p.dot(axis) / BALL * 0.49, 220)), P, { p: [0.42, WELL + BALL, 0.1] });
  }
  // ---- doorway: a plain yellow casing with the thickness of the wall behind it
  const wall = (line, prof) => { const T = []; for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < line.length - 1; i++) { const at = (k, [o, z]) => { const p = line[k], w = DW + o; return p[1] === 0 ? [Math.sign(p[0]) * w, 0, z] : [p[0] / DW * w, SPRING + (p[1] - SPRING) / (TOP - SPRING) * (TOP - SPRING + o), z]; }; T.push(...quad(at(i, prof[j]), at(i, prof[j + 1]), at(i + 1, prof[j + 1]), at(i + 1, prof[j]))); } return soup(T); };
  const line = arch(DW, SPRING, TOP), out = PZO, e = 0.035;
  plain(wall(line, [[0, BZ - 0.2], [0, out - e], [e, out], [CASE - e, out], [CASE, out - e], [CASE, BZ - 0.01]]), 'trim');
  if (!shut) { plain(wall(line, [[0, PZ - 0.02], [0, BZ - 0.2]]), 'inside', { ao: false }); portal(m, arch(DW + 0.02, SPRING - MAT, TOP - MAT + 0.02), color, { at: [0, MAT, PZ] }); }
  // ---- the flower, painted on the boards. The game may put the level's own emblem here: 1.1 x 0.4 m round this middle
  m.add(lay(flower(), () => SWATCH.white), P, { shade: 1.15, s: 0.86, p: [0, (TOP + CASE + under) / 2, BZ + 0.012] });
  // ---- mat: thin, inside the casing, and also the floor of the doorway
  if (!shut) { const x = DW - 0.005, z0 = PZ - 0.1, z1 = FZ + 0.45, k = 0.015; plain(soup([...band(x, z0, z1, 0.05, [[0, 0], [0, MAT - k], [k, MAT]]), ...quad([-x + 0.05, MAT, z1 - k], [x - 0.05, MAT, z1 - k], [x - k, MAT, z1 - 0.05], [-x + k, MAT, z1 - 0.05]), ...quad([-x + k, MAT, z1 - 0.05], [x - k, MAT, z1 - 0.05], [x - k, MAT, z0], [-x + k, MAT, z0])]), 'trim'); }
  lidOn(m, P, plain, shut, lining);
  if (shut) boards(m, P);
  const g = m.done({ ao: 0 }); g.traverse((o) => { if (o.isMesh && o.material === lining) o.receiveShadow = false; }); return g; // a shallow hollow only catches broken slivers of shadow
}
// The lid: the same boards laid over a gentle crown, on a plain edge that laps over the frame when shut, with a plain cream hollow.
function lidOn(m, P, plain, shut, lining) {
  const lid = m.node('lid', [0, H, -FZ], m.root, [shut ? 0 : OPEN, 0, 0]), c = 0.04, N = 5, zs = (i) => mix(LB, LF, [0, 0.1, 0.34, 0.66, 0.9, 1][i]), ys = (i) => [EDGE, 0.5, CROWN][Math.min(i, N - i)];
  const t = [];
  plain(soup(band(LX, LB, LF, c, [[LIP, DROP], [c, DROP], [0, DROP + c], [0, EDGE]])), 'box', { in: lid });
  const row = (i) => { const end = i === 0 ? LB + c : i === N ? LF - c : zs(i), y = Math.max(EDGE, ys(i) - c * 1.2); return [[-LX, y, end], [-LX + c, ys(i), zs(i)], [LX - c, ys(i), zs(i)], [LX, y, end]]; };
  for (let i = 0; i < N; i++) { const A = row(i + 1), B = row(i); for (let k = 0; k < 3; k++) t.push(...quad(A[k], A[k + 1], B[k + 1], B[k])); }
  for (const s of [0, 3]) for (let i = 1; i < N; i++) { const p = row(0)[s], a = row(i)[s], b = row(i + 1)[s]; t.push(...(s ? [p, a, b] : [p, b, a])); }
  const top = t.length - (N - 1) * 6, first = top - N * 18; let at = -1; // each board of the crown takes one painted board; the walls take a plain stretch of one
  m.add(lay(crisp(soup(t)), (p, n) => { const v = ++at; if (v >= first && v < top) { const i = Math.floor((v - first) / 18), z = clamp((p.z - zs(i)) / (zs(i + 1) - zs(i))); return spot(0.5 + p.x / 3.6, 6 + 53 * (i % 3) + 1 + 51 * z); } return spot(0.02, 10 + 30 * clamp(1 - p.y / CROWN)); }), P, { in: lid });
  const a = LX - LIP, z0 = LB + LIP, z1 = LF - LIP, d = 0.15; if (shut) return;
  plain(soup([...band(a, z0, z1, c, [[0, d], [0, DROP]]), ...quad([-a, d, z0], [a, d, z0], [a, d, z1], [-a, d, z1])]), 'cream', { in: lid, shade: (x, y, z, nx, ny) => (ny < -0.5 ? 1.04 : 0.9), mat: lining });
}
// No level inside yet: four honey boards fill the doorway and one plank is nailed across.
function boards(m, P) {
  const w = DW / 2, top = (x) => SPRING + (TOP - SPRING) * Math.sqrt(Math.max(0, 1 - (x / (DW + 0.12)) ** 2)) + 0.05; // a little larger than the arch, so no gap shows at the casing
  for (let i = 0; i < 4; i++) { const x0 = -DW + i * w, x1 = x0 + w, out = (x) => (Math.abs(x) > DW - 0.001 ? x * 1.03 : x), T = []; for (let k = 0; k < 4; k++) { const a = out(mix(x0, x1, k / 4)), b = out(mix(x0, x1, (k + 1) / 4)); T.push(...quad([a, 0, 0], [b, 0, 0], [b, top(b), 0], [a, top(a), 0])); }
    m.add(lay(crisp(soup(T)), (p) => spot(0.1 + p.y / 3, 172 + 35 * clamp((p.x - x0) / w))), P, { p: [0, 0, BZ - 0.08] }); }
  const g = crisp(extrude([[-1.3, -0.2, 0], [1.3, -0.2, 0], [1.3, 0.2, 0], [-1.3, 0.2, 0]], 0.12, { bevel: 0.03, bseg: 1, steps: 1 }));
  m.add(lay(g, (p) => spot(0.5 + p.x / 2.8, 172 + 35 * (0.5 - p.y / 0.4))), P, { p: [0, 1.25, PZO + 0.07], r: [0, 0, 0.12] });
}

export default {
  id: 'hub_portal', label: 'Toy Box Portal', family: 'Level flow', size: [2 * FX, H, 2 * FZ], build,
  blurb: 'A giant toy chest you walk into to visit another level: a yellow frame round broad painted boards, a big lid resting open, one big ball in the top, and an arched doorway.',
  animate(g, t, opts = {}) {
    if (opts.shut) return; const l = g.getObjectByName('lid');
    if (l) l.rotation.x = OPEN + Math.sin(t * TAU / CYCLE) * 0.025;
    ripple(g, t);
  },
  variants: [{ label: 'Green', opts: {} }, { label: 'Sky', opts: { color: 0x3f9bf0 } }, { label: 'Red-orange', opts: { color: 0xfb5a2c } }, { label: 'Shut (no level inside yet)', opts: { shut: true } }],
  palette: [{ key: 'color', label: 'Box', design: '#4fd36a' }, { key: 'accent', label: 'Frame', design: '#ffc22e' }],
  hitbox: (opts = {}) => opts.shut ? [
    { type: 'box', size: [2 * FX, H, 2 * FZ], pos: [0, 0, 0], note: 'box with its shut door' }, { type: 'box', size: [2 * LX, 0.62, LF - LB], pos: [0, H, -FZ + (LF + LB) / 2], note: 'shut lid, stand on it' },
  ] : [
    { type: 'box', size: [2 * DW, MAT, FZ + 0.45 - PZ + 0.1], pos: [0, 0, (FZ + 0.45 + PZ - 0.1) / 2], note: 'floor and mat' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [FX - DW, H, 2 * FZ], pos: [s * (FX + DW) / 2, 0, 0], note: 'side wall' })),
    { type: 'box', size: [2 * DW, TOP, 0.64], pos: [0, 0, -0.98], note: 'back wall; you walk through the portal graphic, which is not solid' },
    { type: 'box', size: [2 * DW, WELL - TOP, 2 * FZ], pos: [0, TOP, 0], note: 'over the doorway, floor of the open top' },
    { type: 'box', size: [2 * DW, H - WELL, 0.3], pos: [0, WELL, FZ - 0.15], note: 'front of the frame, stand on it' },
    { type: 'sphere', size: [BALL], pos: [0.42, WELL + BALL, 0.1], note: 'ball' },
    { type: 'box', size: [2 * LX, 0.6, LF - LB], pos: [0, H - Math.sin(OPEN) * (LF + LB) / 2, -FZ + Math.cos(OPEN) * (LF + LB) / 2], rot: [OPEN, 0, 0], note: 'open lid' },
  ],
  notes: 'A big toy chest built like the crate: yellow corner posts, a top frame and a low rail round the sides and back, with three broad painted boards set back on each side. The crowned lid is the colour of the box and rests open past upright on the back edge, and one big ball with a white band sits in the top. The arched doorway holds the same portal graphic as the other level doors, in the colour of the box. A box with no level yet has no ball, its lid is down over the frame, and one plank is nailed across the door.',
};
