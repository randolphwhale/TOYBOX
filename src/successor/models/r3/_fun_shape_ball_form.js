// Pip himself curled up into a ball, and changing into it: views 1 and 2 of fun_shape_ball.js.
// Everything visible lies between two spheres: the floor touches only the outer one (BALL_R), so whatever part of him is underneath, he
// rolls smoothly. His parts are cut INTO that depth: face and jumper lie deepest, then hair, hat, and on top cuff, scarf, limbs.
// The bobble alone stands out, and pressStubs() flattens it where it meets the floor.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep } = K, RAD = Math.PI / 180;
export const BALL_R = 0.55; // the radius the game rolls with (systems/shapeshift.js)
const TILT = 19 * RAD; // his head is tipped back in the ball, so that at rest (roll = 0) he looks up and ahead
// pip.js COL, the main colours; [lit, main, shade, deep]: teal goes to blue, orange and yellow to red, red to plum
const C = { skin: '#ffcf9e', nose: '#ff9f86', cheek: '#ff9a8a', white: '#fffaf0', ink: '#15152a' };
const S = {
  hat: ['#2fd4c0', '#1fc4b2', '#14a5a0', '#0b7c86'], cuff: ['#22ae9d', '#12978a', '#0c7a78', '#07585f'], scarf: ['#ff5c5c', '#ee414a', '#c92a42', '#8f1a3a'],
  shirt: ['#ff9f56', '#ff8a3d', '#ee6a2b', '#bf431f'], shorts: ['#4a60c8', '#3a4db0', '#2d3a94', '#222a72'], hair: ['#a35a2b', '#8a4820', '#6f3519', '#4c2114'],
  mitten: ['#ffeb85', '#ffdf55', '#f9bd35', '#d98a1c'], boot: ['#ad6638', '#95522d', '#7a3e23', '#582a1a'], sole: ['#74421f', '#5a3018', '#4a2711', '#341a0d'], pom: ['#ffe36e', '#ffd23f', '#f7ae2a', '#cf7a18'],
};

// ---------- one 256 px picture: his face on top, a swatch of each material below. Swatches repeat by geometry, one per segment
const FACE = { s: 0.41, w: 0.98, y0: -0.3, y1: 0.24, h: 141 }; // 1 face unit = s metres; the picture covers w by (y0..y1) metres
const T = { hat: [0, 144, 32, 112], cuff: [32, 144, 32, 56], scarf: [32, 200, 32, 56], tail: [64, 144, 32, 112], shirt: [96, 144, 32, 56], shorts: [96, 200, 32, 56], hair: [128, 144, 32, 112], mitten: [160, 144, 32, 56], boot: [160, 200, 32, 56], sole: [192, 144, 32, 56], skin: [192, 200, 32, 56], pom: [224, 144, 32, 56], nose: [224, 200, 32, 56] };
const PAD = 3, uvAt = (n, u, v) => { const [x, y, w, h] = T[n]; return [(x + PAD + clamp(u, 0, 1) * (w - 2 * PAD)) / 256, 1 - (y + PAD + (1 - clamp(v, 0, 1)) * (h - 2 * PAD)) / 256]; };
const PAINT = { // g is a w by h canvas, row 0 at the top (v = 1)
  hat(g, w, h) { // cuff at the bottom, pole at the top, his white stripe, knitted stitches in the same teal
    K.vgrad(g, w, h, [[0, S.hat[0]], [0.5, S.hat[1]], [0.9, S.hat[1]], [0.955, S.hat[2]], [1, S.hat[3]]]);
    const a = h * 0.615, b = h * 0.835, wh = (y0, y1) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, '#fffdf6'); q.addColorStop(0.75, C.white); q.addColorStop(1, '#f1dfc8'); g.fillStyle = q; g.fillRect(0, y0, w, y1 - y0); };
    wh(a, b); for (let y = -8; y < h; y += 8.15) { const on = y > a - 4 && y < b - 5; K.line(g, [[1, y], [w / 2, y + 6], [w - 1, y]], K.hex(on ? '#dcc4a8' : S.hat[2], on ? 0.32 : 0.55), 1.5); }
    g.fillStyle = K.hex(S.hat[3], 0.55); g.fillRect(0, b, w, 1.5);
  },
  cuff(g, w, h) { // one rib and one groove; the top edge is the fold and catches the light
    const q = g.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, S.cuff[2]], [0.22, S.cuff[1]], [0.5, S.cuff[0]], [0.78, S.cuff[1]], [1, S.cuff[2]]]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
    K.vgrad(g, w, h, [[0, K.hex('#46cdb8', 0.8)], [0.16, K.hex('#46cdb8', 0)], [0.7, K.hex(S.cuff[3], 0)], [1, K.hex(S.cuff[3], 0.85)]]);
  },
  scarf(g, w, h) { K.vgrad(g, w, h, [[0, S.scarf[2]], [0.2, S.scarf[0]], [0.42, S.scarf[1]], [0.72, S.scarf[2]], [1, S.scarf[3]]]); for (let y = -13; y < h + 13; y += 13) K.line(g, [[-w, y + 26], [2 * w, y - 13]], K.hex(S.scarf[3], 0.3), 2.2); /* rises one stitch per segment, so it runs on round the belt */ },
  tail(g, w, h) { K.vgrad(g, w, h, [[0, S.scarf[2]], [0.3, S.scarf[0]], [0.7, S.scarf[1]], [1, S.scarf[3]]]); g.fillStyle = S.pom[1]; g.fillRect(0, h * 0.16, w, h * 0.17); g.fillStyle = K.hex(S.pom[3], 0.8); g.fillRect(0, h * 0.33, w, 2); K.poly(g, [[0, 0], [5, 0], [5, h], [0, h]], K.hex(S.scarf[3], 0.4)); K.poly(g, [[w, 0], [w - 5, 0], [w - 5, h], [w, h]], K.hex(S.scarf[3], 0.4)); },
  shirt(g, w, h) { K.vgrad(g, w, h, [[0, S.shirt[3]], [0.12, S.shirt[2]], [0.4, S.shirt[1]], [0.8, S.shirt[1]], [0.9, S.shirt[0]], [1, S.shirt[2]]]); },
  shorts(g, w, h) { K.vgrad(g, w, h, [[0, S.shorts[1]], [0.5, S.shorts[0]], [0.8, S.shorts[1]], [1, S.shorts[3]]]); },
  hair(g, w, h) { K.vgrad(g, w, h, [[0, S.hair[3]], [0.2, S.hair[2]], [0.5, S.hair[1]], [0.85, S.hair[0]], [1, S.hair[1]]]); for (const [x, c, a] of [[6, 3, 0.35], [12, 0, 0.5], [20, 3, 0.3], [26, 0, 0.4]]) K.line(g, [[x, 0], [x + 2, h / 2, x, h]], K.hex(S.hair[c], a), 2); },
  mitten(g, w, h) { K.vgrad(g, w, h, [[0, S.mitten[0]], [0.55, S.mitten[1]], [0.85, S.mitten[2]], [1, S.mitten[3]]]); },
  boot(g, w, h) { K.vgrad(g, w, h, [[0, S.boot[0]], [0.5, S.boot[1]], [0.85, S.boot[2]], [1, S.boot[3]]]); },
  sole(g, w, h) { K.vgrad(g, w, h, [[0, S.sole[0]], [0.7, S.sole[1]], [0.9, S.sole[2]], [1, S.sole[3]]]); },
  skin(g, w, h) { g.fillStyle = C.skin; g.fillRect(0, 0, w, h); }, nose(g, w, h) { g.fillStyle = C.nose; g.fillRect(0, 0, w, h); },
  pom(g, w, h) { K.vgrad(g, w, h, [[0, S.pom[0]], [0.45, S.pom[1]], [0.8, S.pom[2]], [1, S.pom[3]]]); },
};
let ART = null;
const art = () => ART ??= [0, 1].map((shut) => { const t = K.paint(256, 256, (g) => {
  g.fillStyle = C.skin; g.fillRect(0, 0, 256, 256);
  for (const n in T) { // each swatch is stretched out under its neighbours' edge, so that small mip levels do not bleed
    const [x, y, w, h] = T[n], c = document.createElement('canvas'), iw = w - 2 * PAD, ih = h - 2 * PAD; c.width = iw; c.height = ih; PAINT[n](c.getContext('2d'), iw, ih);
    g.imageSmoothingEnabled = false; g.drawImage(c, x, y, w, h); g.drawImage(c, x + PAD, y + PAD);
  }
  g.save(); g.beginPath(); g.rect(0, 0, 256, FACE.h); g.clip();
  const sx = 256 / FACE.w * FACE.s, sy = FACE.h / (FACE.y1 - FACE.y0) * FACE.s; g.setTransform(sx, 0, 0, -sy, 128, FACE.h + FACE.y0 / FACE.s * sy); g.lineCap = 'round';
  for (const s of [-1, 1]) { // pip.js's own face, number for number
    K.oval(g, s * 0.62, -0.27, 0.165, 0.12, C.cheek); g.save(); g.translate(s * 0.335, 0.08);
    if (shut) K.line(g, [[-0.15, -0.02], [0, -0.14, 0.15, -0.02]], C.ink, 0.055);
    else { K.oval(g, 0, 0, 0.205, 0.295, '#ffffff'); K.oval(g, -s * 0.012, -0.012, 0.13, 0.19, C.ink); K.oval(g, -s * 0.012 + 0.036, 0.065, 0.05, 0.06, '#ffffff'); }
    g.restore();
  }
  K.oval(g, 0, -0.485, 0.155, 0.052, C.ink); g.restore();
}); t.wrapS = K.THREE.ClampToEdgeWrapping; return t; });

// ---------- shapes that lie on a ball. Directions are latitude and longitude in degrees: longitude 0 is his front, 90 his left hand side (+X)
const dir = (la, lo) => V3(Math.cos(la * RAD) * Math.sin(lo * RAD), Math.sin(la * RAD), Math.cos(la * RAD) * Math.cos(lo * RAD));
// rows of points -> geometry; cells of a swatch are given per quad, so a swatch can repeat. pt(i, j) -> Vector3, uv(i, j, corner u, corner v)
function net(cols, rows, pt, uv, deg = 50) {
  const P = [], U = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = pt(i + a, j + b); P.push(p.x, p.y, p.z); U.push(...uv(i, j, a, b)); }
  // drop slivers with no area (poles, pointed ends)
  const Q = [], W = [], A = V3(), B = V3(), D = V3();
  for (let i = 0; i < P.length; i += 9) { A.fromArray(P, i); B.fromArray(P, i + 3).sub(A); D.fromArray(P, i + 6).sub(A); if (B.cross(D).lengthSq() > 1e-13) { Q.push(...P.slice(i, i + 9)); W.push(...U.slice(i / 3 * 2, i / 3 * 2 + 6)); } }
  let out = 0; for (let i = 0; i < Q.length; i += 9) { A.fromArray(Q, i); B.fromArray(Q, i + 3).sub(A); D.fromArray(Q, i + 6).sub(A); out += B.cross(D).dot(A); }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(W, 2)); if (out < 0) for (const a of [Q, W]) { const n = a === Q ? 3 : 2, b = g.attributes[n === 3 ? 'position' : 'uv'].array; for (let i = 0; i < b.length; i += 3 * n) for (let k = 0; k < n; k++) { const t = b[i + n + k]; b[i + n + k] = b[i + 2 * n + k]; b[i + 2 * n + k] = t; } }
  return K.crease(g, deg);
}
// a band round the pole. rows: [[latitude, radius, v], ...] from the bottom up; f(lon, row) may add to the radius
function band(tile, rows, seg, { per = 1, from = 0, to = 360, f = null, deg = 50, lat = null } = {}) {
  const lo = (i) => mix(from, to, i / seg);
  return net(seg, rows.length - 1, (i, j) => { const [la, r] = rows[j]; return dir(lat ? lat(lo(i), j, i) : la, lo(i)).multiplyScalar(r + (f ? f(lo(i), j, i) : 0)); }, (i, j, a, b) => uvAt(tile, tile === 'shorts' ? 0.5 : ((i % per) + a) / per, rows[j + b][2]), deg);
}
const curve = (pts) => new K.THREE.CatmullRomCurve3(pts.map(([la, lo]) => dir(la, lo)), false, 'centripetal');
const PILLOW = [[-1, 0], [-0.9, 0.62], [-0.5, 0.95], [0, 1], [0.5, 0.95], [0.9, 0.62], [1, 0]], FLAT = [[-1, 0], [-0.93, 1], [0, 1.02], [0.93, 1], [1, 0]];
// a strap laid along a path on the ball: arms, scarf tails, locks. w(v) half width in metres, h(v) 0..1 share of the height between `base` and `top`
function strap(tile, pts, { w, h = () => 1, base = 0.49, top = 0.55, n = 8, prof = PILLOW, along = true, flat = null, deg = 50 }) {
  const c = curve(pts), fr = []; for (let j = 0; j <= n; j++) { const v = j / n, p = c.getPoint(v).normalize(), t = c.getTangent(v); fr.push([p, t.cross(p).normalize(), w(v), h(v)]); }
  return net(prof.length - 1, n, (i, j) => { const [p, s, wj, hj] = fr[j], [x, y] = prof[i], a = x * wj / top; return p.clone().multiplyScalar(Math.cos(a)).addScaledVector(s, Math.sin(a)).multiplyScalar(mix(base, top, y * hj)); }, (i, j, a, b) => flat != null ? uvAt(tile, 0.5, flat) : along ? uvAt(tile, (prof[i + a][0] + 1) / 2, (j + b) / n) : uvAt(tile, (j + b) / n, prof[i + a][1] * h((j + b) / n) * 0.88), deg);
}
// a rounded pad pressed on the ball: mittens, boots, soles, ears. out(angle) = distance from the middle in metres (0 = along `up`)
function pad(tile, at, { up = 0, out, base = 0.49, top = 0.55, n = 14, steps = [[1, 0], [0.94, 0.6], [0.76, 0.93], [0.4, 1], [0, 1]], deg = 50, v = null }) {
  const p = dir(...at), e = V3(0, 1, 0).addScaledVector(p, -p.y).normalize().applyAxisAngle(p, up * RAD), s = e.clone().cross(p);
  return net(n, steps.length - 1, (i, j) => { const a = (i % n) / n * TAU, [q, y] = steps[j], d = out(a) * q / top; return p.clone().multiplyScalar(Math.cos(d)).addScaledVector(e, Math.sin(d) * Math.cos(a)).addScaledVector(s, -Math.sin(d) * Math.sin(a)).multiplyScalar(mix(base, top, y)); },
    (i, j, a, b) => { const [q, y] = steps[j + b], c = Math.cos((i + a) / n * TAU) * q; return uvAt(tile, 0.5 + 0.5 * Math.sin((i + a) / n * TAU) * q, v ? v(c, y) : clamp(0.42 + 0.5 * c, 0, 1) * mix(0.35, 1, y)); }, deg);
}
const both = (g) => K.merge([g, K.mirrorX(g)]);
const oval = (w, l) => (a) => 1 / Math.hypot(Math.sin(a) / w, Math.cos(a) / l);

// ---------- his head, in its own frame (the pole is the bobble), tipped back by TILT
const SEG = 36;
function headParts() {
  const L = [], R = 0.514;
  // face: skin with cheeks in relief; the picture is laid on from the front
  { const cols = 24, la = [-37, -29, -21, -13, -4, 7, 26]; const pt = (i, j) => { const lo = mix(-118, 118, i / cols), d = dir(la[j] + 14 * (1 - Math.cos(lo * RAD)) * (26 - la[j]) / 63, lo), x = Math.abs(d.x) * R / FACE.s, y = d.y * R / FACE.s; return d.multiplyScalar(R + 0.016 * Math.exp(-(((x - 0.62) / 0.24) ** 2) - (((y + 0.27) / 0.2) ** 2))); };
    L.push(net(cols, la.length - 1, pt, (i, j, a, b) => { const p = pt(i + a, j + b), x = p.z < 0 ? Math.sign(p.x) * 0.49 : p.x; return [clamp(x / FACE.w + 0.5, 0.004, 0.996), 1 - (1 - clamp((p.y - FACE.y0) / (FACE.y1 - FACE.y0), 0.01, 0.99)) * FACE.h / 256]; })); }
  L.push(band('skin', [[-13, 0.51, 0], [2, 0.512, 0.5], [26, 0.512, 1]], 12, { from: 112, to: 248 })); // nape
  const n = K.ball(0.056, 0.048, 0.05, 12); n.attributes.uv.array.forEach((_, i, a) => { if (i % 2 === 0) { [a[i], a[i + 1]] = uvAt('nose', 0.5, 0.5); } }); L.push(K.place(n, { p: dir(-5, 0).multiplyScalar(0.508).toArray() }));
  const ear = K.ball(0.05, 0.08, 0.062, 10), eu = uvAt('skin', 0.5, 0.5); ear.attributes.uv.array.forEach((_, i, a) => { a[i] = eu[i % 2]; }); L.push(both(K.place(ear, { p: [0.525, -0.015, -0.03] })));
  // hair: a thick cap behind, cut into pointed tufts over the nape
  const tuft = [9, 5, -6, 2, -7, 3, -8, 3, -7, 2, -6, 5, 9], lon = [97, 105, 119, 130, 147, 157, 175, 186, 204, 215, 233, 247, 263], hs = tuft.length - 1; // five broad tips, swept a little to one side
  const hr = [0.49, 0.551, 0.545, 0.53];
  L.push(net(hs, 3, (i, j) => { const e = i === 0 || i === hs, la = j === 3 ? 28 : j === 2 ? mix(tuft[i], 28, 0.5) : tuft[i] + (j ? 0 : 1.5); return dir(la, lon[i]).multiplyScalar(e && j ? 0.519 : hr[j] - (j && j < 3 && i % 2 && !e ? 0.012 : 0)); }, (i, j, a, b) => uvAt('hair', a, [0, 0.14, 0.6, 1][j + b]), 60));
  const lock = (pts, w, o = {}) => strap('hair', pts, { w: (v) => w * Math.pow(1 - v * v, 0.6) + 1e-4, h: (v) => 1 - v * 0.55, base: 0.495, top: 0.541, n: 5, prof: [[-1, 0], [-0.55, 0.85], [0.1, 1], [0.7, 0.8], [1, 0]], ...o });
  L.push(both(lock([[24, 80], [9, 84], [-7, 83]], 0.066, { top: 0.537 })), lock([[25, 19], [18.5, 6], [13, -13]], 0.06, { top: 0.533 }));
  // hat: knitted dome with his white stripe, then the folded cuff, a thick ribbed roll standing proud of face and dome
  const dome = [[38, 0.51, 0.02], [42, 0.532, 0.09], [46, 0.538, 0.165], [58, 0.541, 0.385], [68, 0.542, 0.6], [79, 0.544, 0.8], [90, 0.545, 1]];
  L.push(band('hat', dome, SEG));
  const cuff = [[21.5, 0.492, 0], [21, 0.53, 0.12], [24, 0.548, 0.3], [31, 0.551, 0.6], [37, 0.549, 0.85], [40, 0.539, 0.97], [40, 0.515, 1]];
  L.push(band('cuff', cuff, SEG, { per: 2, f: (lo, j, i) => (j > 0 && j < 6 && i % 2 === 0 ? -0.012 : 0), deg: 70 }));
  return L.map((g) => K.place(g, { r: [-TILT, 0, 0] }));
}
// ---------- his body: scarf, jumper, limbs. The scarf is tipped a little the other way, low at the back, so his nape shows
const scarfBelt = (y, half = 7.5, top = 0.546) => K.place(band('scarf', [[y - half - 1, 0.49, 0], [y - half, top - 0.022, 0.1], [y - half * 0.5, top, 0.4], [y + half * 0.5, top, 0.7], [y + half, top - 0.013, 0.95], [y + half, 0.485, 1]], 32, { deg: 60, f: (lo, j) => (j > 0 && j < 5 ? -0.02 * sstep(75, 45, Math.abs((lo + 180) % 360 - 180)) : 0) }), { r: [-6 * RAD, 0, 0] });
const trunk = (hem, r = 0.522, top = -21) => [ // jumper with a raised hem, and the seat of his shorts, which he sits on
  band('shirt', [[hem, 0.5, 0], [hem, r + 0.006, 0.08], [hem + 5, r + 0.004, 0.2], [mix(hem, top, 0.5), r, 0.6], [top, r - 0.004, 1]], 32, { lat: (lo, j) => [hem, hem, hem + 5, mix(hem, top, 0.5), top + 6 * Math.cos(lo * RAD)][j] }),
  band('shorts', [[hem + 3, 0.508, 0], [hem - 5, 0.532, 0.25], [hem - 12, 0.545, 0.55], [hem - 20, 0.549, 0.75], [-82, 0.55, 0.9], [-90, 0.55, 1]], 28),
  strap('shorts', [[hem - 3, 180], [-74, 180], [-90, 0], [-74, 0], [hem - 3, 0]], { w: () => 0.013, base: 0.53, top: 0.5535, n: 14, prof: [[-1, 0], [-0.7, 1], [0.7, 1], [1, 0]], flat: 0.02 })]; // the middle seam
// a mitten in one piece, its thumb a lobe on the `side` edge with a notch before it, and a ribbed cuff at the wrist
const mitt = (at, up, side, top) => [
  pad('mitten', at, { up, top, n: 28, deg: 80, steps: [[1, 0], [0.93, 0.62], [0.74, 0.93], [0.4, 1], [0, 1]], out: (a) => { const d = Math.atan2(Math.sin(a - side * 68 * RAD), Math.cos(a - side * 68 * RAD)); return oval(0.094, 0.135)(a) * (1 + 0.06 * Math.cos(a)) + 0.05 * Math.exp(-((d / 0.4) ** 4)) - 0.01 * Math.exp(-(((d + side * 0.52) / 0.2) ** 2)); } }),
  pad('mitten', move(at, up, -0.12), { up, top: top - 0.001, n: 14, out: (a) => 1 / Math.pow(Math.abs(Math.sin(a) / 0.088) ** 4 + Math.abs(Math.cos(a) / 0.04) ** 4, 0.25), deg: 45 })];
const move = ([la, lo], up, d) => [la + Math.cos(up * RAD) * d / 0.55 / RAD, lo - Math.sin(up * RAD) * d / 0.55 / RAD / Math.cos(la * RAD)];
const SOLE = [[1, 0], [0.93, 1], [0, 1]];
// a boot with its sole outward: brown upper all round, then tread and heel as two crisp raised pieces. at = middle, up = where the toe points
const boot = (at, up) => [pad('boot', at, { up, out: (a) => oval(0.14, 0.2)(a) * (1 + 0.08 * Math.cos(a)), top: 0.549, n: 26, deg: 80, v: (c, y) => (y < 0.1 ? 0 : 0.62 + 0.36 * c) }), pad('sole', move(at, up, 0.055), { up, out: oval(0.1, 0.112), base: 0.535, top: 0.555, steps: SOLE, n: 16 }), pad('sole', move(at, up, -0.106), { up, out: oval(0.07, 0.042), base: 0.535, top: 0.555, steps: SOLE, n: 14 })];
const tails = (y = -24) => [strap('tail', [[y, 172], [y - 17, 170], [y - 34, 164]], { w: (v) => mix(0.055, 0.08, v), h: (v) => (v > 0.999 ? 0 : v < 0.01 ? 0.75 : 1), prof: FLAT, top: 0.549, n: 6, deg: 40 }), strap('tail', [[y, 190], [y - 12, 195], [y - 24, 201]], { w: (v) => mix(0.055, 0.078, v), h: (v) => (v > 0.999 ? 0 : v < 0.01 ? 0.75 : 1), prof: FLAT, top: 0.542, n: 5, deg: 40 })];
const sleeve = (pts, o = {}) => strap('shirt', pts, { w: (v) => mix(0.075, 0.085, v), top: 0.546, ...o });
// Toes up in front, soles out, holding his boots from outside. (Tried and dropped: hands clasped under the chin with the boots below, which
// from in front was a head on a stripe; and hands holding the hat down, which hid the hat and cut across the face.)
const bodyParts = () => [scarfBelt(-21), ...trunk(-52), ...[sleeve([[-35, 148], [-41, 126], [-39, 99], [-30, 73]], { w: (v) => mix(0.055, 0.092, sstep(0, 0.4, v)), h: (v) => sstep(-0.35, 0.3, v), top: 0.55, n: 8, along: false }), ...mitt([-27, 57], 66, -1, 0.555), ...boot([-28, 22], -8)].map(both), ...tails(-28)];

const POM_R = 0.135, POM_C = 0.075;
const pomGeo = () => { const g = K.smooth(new K.THREE.IcosahedronGeometry(POM_R, 2)), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, ...uvAt('pom', 0.5, p.getY(i) / POM_R / 2 + 0.5)); return g; };
// joints: move (gallery path) > squash (at the floor) > roll (the ball's centre) > bobble
export function ballModel() {
  const M = new K.Model('shapeForm'); M.joint('move'); M.joint('squash', 'move'); M.joint('roll', 'squash', [0, BALL_R, 0]);
  const m = K.mat('#ffffff', { finish: 'crisp', map: art()[0], unique: true, emissive: '#ffffff', glow: 0.1 }); m.shadowSide = K.THREE.FrontSide;
  M.add(K.merge([...headParts(), ...bodyParts()]), m, 'roll', { name: 'ballBody', receive: false });
  M.joint('bobble', 'roll', [0, Math.cos(TILT) * BALL_R * 0.97, -Math.sin(TILT) * BALL_R * 0.97], [-TILT, 0, 0]);
  M.add(pomGeo(), m, 'bobble', { p: [0, POM_C, 0], name: 'bobbleMesh', receive: false });
  return M;
}
// The bobble is soft: it presses flat where the ball meets the floor. Call after setting roll.rotation.x. soft 0..1 presses it a little more (landings)
export function pressStubs(J, roll, soft = 0) {
  const down = -Math.cos(roll - TILT), side = Math.sqrt(Math.max(0, 1 - down * down)); let k = 1;
  if (down > 0) while (k > 0.06 && (BALL_R * 0.97 + POM_C * k) * down + Math.hypot(POM_R * k * down, POM_R * side) > BALL_R + 0.003) k -= 0.02;
  k *= 1 - soft; J.bobble.scale.set(1 + (1 - k) * 0.25, k, 1 + (1 - k) * 0.25);
}
export const eyes = (g, shut) => g.traverse((o) => { if (o.name === 'ballBody') o.material.map = o.material.emissiveMap = art()[shut]; });
const blinkAt = (t) => (t % 3.7 > 2.9 && t % 3.7 < 3.02 ? 1 : 0);
// Squash after a landing: s = seconds since it touched down, k = how hard (0..1). Returns the amount for K.squash; it rings out in about half a second
export const landing = (s, k = 1) => (s < 0 || s > 0.7 ? 0 : 0.24 * k * Math.exp(-s * 7) * Math.cos(s * 20));
export function animateBall(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'roll' || anim === 'bounce') { // round a circle: the turn of the ball is the distance travelled divided by its radius
    const path = 0.6, d = (anim === 'roll' ? 2.6 : 1.5) * t, a = d / path, u = t % 0.95, up = clamp((u - 0.12) / 0.68, 0, 1); let k = 0;
    if (anim === 'bounce') { J.move.position.y = 4 * up * (1 - up) * 0.75; k = u < 0.12 ? 0.24 * Math.sin((0.45 + 0.55 * u / 0.12) * Math.PI) : u > 0.8 ? 0.24 * Math.sin((u - 0.8) / 0.15 * 0.45 * Math.PI) : -0.12 * sstep(0.12, 0.17, u) * (1 - sstep(0.2, 0.45, u)); K.squash(J.squash, k); }
    J.move.position.x = -Math.cos(a) * path; J.move.position.z = Math.sin(a) * path; J.move.rotation.y = a; J.roll.rotation.x = d / BALL_R; pressStubs(J, up > 0 && up < 1 ? TILT : J.roll.rotation.x); eyes(g, anim === 'bounce' && k > 0.1 ? 1 : 0); return;
  }
  const b = K.wave(t, 0.36), sway = K.wave(t, 0.18) * 0.07; // breathing, and a slow rock that rolls rather than slides
  K.squash(J.squash, b * 0.014 + 0.01); J.move.position.z = sway * BALL_R; J.roll.rotation.x = sway; pressStubs(J, sway, b * 0.03); eyes(g, blinkAt(t));
}

// ---------- changing. He hops, tucks into a somersault and lands as a ball; and the same the other way. There is no cut: he folds up until head and
// pulled-down hat have the ball's outline, and then for four frames both models are there, turning together with their faces in one place, while the ball grows out from inside his head.
export function buildChange() {
  const M = ballModel(), pip = makePip(); M.joint('pipTurn'); M.joint('pip', 'pipTurn'); M.J.pip.add(pip.root); M.root.userData.pip = pip; M.root.userData.pom = pip.joints.pom.position.clone(); M.root.userData.hat = pip.rig.G.hat.position.clone(); return M.root;
}
const PS = 1.25, HC = (D, k, h, sink = 0) => (D.hip + (D.neck - D.hip - sink) * k + D.head * h) * PS; // height of his head's middle: body scaled by k, head by h, and sunk into his collar
// q: 0 = Pip, 1 = ball. C = height of the middle of his head (the ball's middle), spin = the somersault
export function morph(g, q, C, spin, t, dt) {
  const J = g.userData.model.J, pip = g.userData.pip, P = pip.joints, a = sstep(0, 0.5, q), b = clamp((q - 0.62) / 0.26, 0, 1), k = mix(1, 0.56, sstep(0.05, 0.62, q)) - b * 0.3, sink = 0.27 * sstep(0, 0.6, q), h = mix(1, 0.94, sstep(0.3, 0.62, q)) - b * 0.12;
  J.move.visible = b > 0; J.pipTurn.visible = b < 1; J.bobble.visible = b >= 1; J.move.position.y = C - BALL_R; J.roll.rotation.x = spin; J.roll.scale.setScalar(mix(0.78, 1, b)); eyes(g, 0);
  if (b >= 1) return;
  pip.pose(0.5 + t * 0.4, 'stand', dt); // t stays clear of his blink
  J.pipTurn.position.y = C; J.pipTurn.rotation.x = spin; J.pip.position.set(0, -HC(pip.D, k, h, sink), 0); P.head.position.y = pip.D.neck - pip.D.hip - 0.02 - sink;
  P.hips.scale.setScalar(k); P.head.scale.setScalar(h / k); P.head.rotation.set(mix(P.head.rotation.x, -TILT, a), P.head.rotation.y * (1 - a), P.head.rotation.z * (1 - a)); P.spine.rotation.x *= 1 - a;
  for (const [n, s] of [['L', -1], ['R', 1]]) { P['leg' + n].rotation.x = mix(P['leg' + n].rotation.x, -2.1, a); P['shin' + n].rotation.x = mix(P['shin' + n].rotation.x, 1.7, a); P['arm' + n].rotation.x = mix(P['arm' + n].rotation.x, -1.1, a); P['arm' + n].rotation.z = mix(P['arm' + n].rotation.z, s * 0.35, a); P['fore' + n].rotation.x = mix(P['fore' + n].rotation.x, -0.7, a); }
  // his hat is pulled down until cuff and bobble lie exactly where the ball has them
  const low = sstep(0.05, 0.6, q), hat = pip.rig.G.hat, r0 = g.userData.hat, r1 = g.userData.pom; hat.position.y = mix(r0.y, 0.215, low); hat.position.z = mix(r0.z, 0, low); hat.rotation.x = -0.17 * (1 - low); hat.scale.set(mix(1, 0.99, low), mix(1, 0.62, low), mix(1, 0.99, low));
  P.pom.position.set(0, mix(r1.y, pip.D.head + 0.495, low), mix(r1.z, 0, low));
}
const turn = (x) => { x = clamp(x, 0, 1); return TAU * (1 - Math.pow(1 - x * x * (1.6 - 0.6 * x), 1.5)); }; // quick into the turn, slow out of it
export function animateChange(g, t, { dt = 1 / 60 } = {}) {
  const J = g.userData.model.rest(), D = g.userData.pip.D, H = HC(D, 1, 1), u = t % 4.6, A = 0.85, Bk = 2.75, L = 0.56, hop = (s) => { const x = clamp(s / L, 0, 1); return 4 * x * (1 - x); }, wind = (at, d = 0.2) => (u > at - d && u < at ? Math.sin((u - at + d) / d * Math.PI * 0.62) : 0);
  let q = 0, C = H, spin = 0, k = 0;
  if (u < A) k = 0.2 * wind(A);
  else if (u < Bk) { const s = u - A; q = clamp(s / 0.27, 0, 1); C = mix(H, BALL_R, sstep(0, 0.34, s)) + hop(s) * 0.62; spin = turn((s - 0.03) / (L - 0.03)); k = landing(s - L) + 0.26 * wind(Bk); }
  else { const s = u - Bk; q = 1 - clamp((s - 0.17) / 0.29, 0, 1); C = mix(BALL_R, H, sstep(0.14, 0.5, s)) + hop(s) * 0.62; spin = turn(s / (L - 0.03)); k = landing(s - L, 0.8); }
  morph(g, q, C, spin, u, dt);
  if (q >= 1) { K.squash(J.squash, k); pressStubs(J, C > BALL_R + 0.02 ? TILT : spin, clamp(k, 0, 0.4)); eyes(g, k > 0.1 ? 1 : 0); }
  else if (k) { const y = 1 - k, w = 1 + k * 0.5; J.pipTurn.scale.set(w, y, w); J.pipTurn.position.y = C * y; }
}

export const FORM_NOTES = 'Form (view 1): root `shapeForm`, origin on the floor, front +Z. `roll` (y 0.55) takes roll.rotation.x += h * dt / 0.55 unchanged; roll = 0, or any full turn, is his rest pose with the face up and ahead. '
  + 'After setting roll call pressStubs(joints, roll.rotation.x) every frame, so that the bobble presses flat on the floor (in the air pass 0). When he stops, ease roll.rotation.x to the nearest full turn in about 0.3 s, otherwise he may rest on his face. '
  + 'No other part passes the 0.55 sphere where he rolls (only his ears stand out 2.5 cm, on the axis), so the collision stays that sphere. `squash` (at the floor) is for landings: K.squash(joints.squash, landing(seconds, strength 0..1)). `move` is only for the gallery. '
  + 'Blink: swap map and emissiveMap of ballBody, as in eyes(). Changing (view 2): do not swap at once in attach() and detachMesh(). Keep Pip visible while morph() runs, under 0.3 s each way inside a hop of 0.56 s; Pip and ball turn together about one centre, so give the ball the player\'s yaw. Input stays live during it, and the collision can change on its first frame. If he is hit or changes in the air, run the same morph without the hop.';
