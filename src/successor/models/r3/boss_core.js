// The Boss Builder's boss: a musk ox king who wears his own coat as his robe. A big friendly head, a plain cream belly between the
// two sides of the coat, horns that curl round his cheeks, and a crown whose red cushion is the button Pip is meant to stomp.
// Modelled at the game's default boss size, 2.2, in metres. Everything is skinned to one set of joints and drawn in three meshes.
import * as K from '../kit.js';
const { V3, THREE, TAU, mix, clamp, sstep } = K;

// ---------- the six main colours. Every other shade is worked out from these
const BODY = '#8a4ad8', CREAM = '#fff0d2', GOLD = '#ffc928', DARK = '#33204a', RED = '#e2334f', WHITE = '#ffffff';
const BASE = 2.2;
const blend = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const shift = (c, h, s, l) => '#' + new THREE.Color(c).offsetHSL(h, s, l).getHexString();
const sizeOf = (o = {}) => clamp((typeof o.size === 'number' ? o.size : o.bossSize) || BASE, 1, 4);
// close shades of a main colour: a small turn in hue, and the lightness times k, so dark colours work too
const shade = (c, h, k) => { const q = {}; new THREE.Color(c).getHSL(q); return shift(c, h, 0, q.l * (k - 1)); }, coatOf = (c) => shade(c, -0.012, 0.79);

// ---------- the face: one picture for each mood, with the Wobbler's eyes and one pair of brows
const FACE = { cy: 2.03, w: 1.5, h: 0.95 };
const paintFace = (mode, skin) => K.sticker(128, (g) => {
  const ink = blend(DARK, '#120820', 0.3), brow = blend(coatOf(skin), DARK, 0.6), mad = mode === 'angry', wide = mode === 'wide';
  for (const s of [-1, 1]) {
    const x = s * 0.45, y = -0.08;
    if (mode === 'dizzy') { K.line(g, [[x - 0.22, y + 0.24], [x + 0.22, y - 0.24]], ink, 0.13); K.line(g, [[x - 0.22, y - 0.24], [x + 0.22, y + 0.24]], ink, 0.13); }
    else if (mode === 'ouch') K.line(g, [[x + s * 0.24, y + 0.26], [x - s * 0.2, y], [x + s * 0.24, y - 0.26]], ink, 0.13);
    else if (mode === 'happy') K.line(g, [[x - 0.28, y - 0.14], [x, y + 0.36, x + 0.28, y - 0.14]], ink, 0.12);
    else if (mode === 'shut') K.line(g, [[x - 0.28, y - 0.03], [x, y - 0.28, x + 0.28, y - 0.03]], ink, 0.12);
    else { // round and open. Determined: the brow presses the top of the eye down on a slant
      g.save(); if (mad) { K.poly(g, [[x - 0.6, -1], [x + 0.6, -1], [x + 0.6, y + 0.24 + s * 0.2], [x - 0.6, y + 0.24 - s * 0.2]]); g.clip(); }
      const k = wide ? 1.08 : 1, px = x - s * 0.06, py = y - 0.04; K.oval(g, x, y, 0.34 * k, 0.46 * k, WHITE); K.oval(g, px, py, 0.19, 0.28, ink); K.oval(g, px + 0.07, py + 0.12, 0.065, 0.09, WHITE); g.restore();
    }
    const by = mad ? 0.34 : mode === 'calm' ? 0.58 : 0.64, t = mad ? 0.14 : mode === 'dizzy' || mode === 'ouch' ? -0.1 : 0; // t: outer end up, inner end down
    K.line(g, [[x - s * 0.24, by - t], [x + s * 0.02, by + 0.16, x + s * 0.3, by - 0.02 + t]], brow, 0.15);
  }
}, FACE.w / FACE.h);

// ---------- shape helpers
// the coat: one thick skin hanging from `rows` ([y, rx, rz, cz] from the neck to the hem), cut at the hem into n very large locks.
// gap(t) = how far it is parted at the front, in radians; tip = how deep the notches are. It has an outside, a lining and a rim that
// joins them all the way round, so it is closed from every side (the lining is left out high up, where the body fills the coat). Each lock swells between two broad valleys, painted a little darker
function fleece(rows, n, { gap, tip = 0.2, bulge = 0.13, thick = 0.06, down = 8, per = 8, top, low, valley }) {
  const G = (k) => rows[clamp(k, 0, rows.length - 1)], R = (t) => { const x = clamp(t, 0, 1) * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(x)); return [0, 1, 2, 3].map((k) => K.cr(G(i - 1)[k], G(i)[k], G(i + 1)[k], G(i + 2)[k], x - i)); };
  const nu = n * per, w = nu + 1, pos = [], col = [], idx = [], A = new THREE.Color(top), B = new THREE.Color(low), C = new THREE.Color(valley), c = new THREE.Color();
  for (const inner of [0, 1]) for (let j = 0; j <= down; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, x = u * n, id = Math.min(n - 1, Math.floor(x + 1e-6)), f = clamp((x - id) * 2 - 1, -1, 1), round = 1 - f * f, t = (j / down) * (1 - tip + tip * round ** 0.75), g = gap(t), a = mix(g, TAU - g, u);
    const [y, rx, rz, cz] = R(t), swell = sstep(0.12, 0.75, t), out = bulge * round ** 0.8 * swell - 0.02 * sstep(0.15, 0, Math.min(u, 1 - u)) - inner * thick; // the front edges lie close to the belly
    pos.push(Math.sin(a) * Math.max(0, rx + out), y, Math.cos(a) * Math.max(0, rz + out) + cz);
    const edge = i === 0 || i === nu ? 0 : (1 - sstep(0, 0.55, round)) * swell; c.copy(A).lerp(B, sstep(0.05, 0.8, t)).lerp(C, inner ? 1 : 0.7 * edge); col.push(c.r, c.g, c.b);
  }
  const quad = (a, b, d, e) => idx.push(a, d, b, b, d, e), m = w * (down + 1); // a b above d e, seen from outside
  for (let j = 0; j < down; j++) { for (let i = 0; i < nu; i++) { const a = j * w + i; quad(a, a + 1, a + w, a + w + 1); if (j > 1 || i < 3 || i > nu - 4) quad(m + a + 1, m + a, m + a + w + 1, m + a + w); } const a = j * w, b = a + nu; quad(m + a, a, m + a + w, a + w); quad(b, m + b, b + w, m + b + w); }
  for (let i = 0; i < nu; i++) { const a = down * w + i; quad(a, a + 1, m + a, m + a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); return K.crease(geo, 40);
}
// a finger: a tube with a round ball at both ends, r0 wide at the knuckle and r1 at the tip
function digit(pts, r0, r1) {
  const c = new THREE.CatmullRomCurve3(pts), up = V3(0, 0, 1), rows = [[0, -1, 0], [0, -0.7, 0.71], [0, 0, 1], [0.35, 0, 1], [0.7, 0, 1], [1, 0, 1], [1, 0.5, 0.866], [1, 0.866, 0.5], [1, 1, 0]]; // [along, beyond the end, width]
  const mid = c.getPoint(0.5); return K.skinGrid(11, rows.length - 1, (u, v) => { const [t, e, w] = rows[Math.round(v * (rows.length - 1))], T = c.getTangent(t), r = mix(r0, r1, t) + 0.05 * t * (1 - t), a = u * TAU, x = up.clone().cross(T).normalize(), y = T.clone().cross(x); return c.getPoint(t).sub(mid).addScaledVector(T, e * r).addScaledVector(x, Math.cos(a) * w * r).addScaledVector(y, Math.sin(a) * w * r); }).translate(...mid);
}
const paintY = (g, y0, y1, c0, c1) => K.gradY(g, y0, y1, c0, c1);
// drops the triangles that lie wholly inside another shape, where hidden(x, y, z) is true at all three corners
const cull = (g, hidden) => { const p = g.attributes.position, a = g.index.array, keep = []; for (let i = 0; i < a.length; i += 3) { const t = [a[i], a[i + 1], a[i + 2]]; if (!t.every((j) => hidden(p.getX(j), p.getY(j), p.getZ(j)))) keep.push(...t); } return g.setIndex(keep); };
const flat = (g, c) => K.tint(g, () => c);

const HEAD = [[1.3, 0.3, 0.3, 0.3], [1.42, 0.66, 0.54, 0.32], [1.72, 0.84, 0.68, 0.3], [2.05, 0.83, 0.68, 0.26], [2.32, 0.66, 0.56, 0.2], [2.47, 0.42, 0.36, 0.16], [2.55, 0.02, 0.02, 0.15]];
// horns by size: buds, the full curl, and a grand sweep for the huge one
const HORN = { s: [[0.36, 2.26, 0.13], [0.76, 2.36, 0.1], [0.98, 2.42, 0.16], [1.06, 2.62, 0.2]], m: [[0.36, 2.26, 0.13], [0.8, 2.26, 0.1], [1.04, 2.0, 0.22], [1.22, 1.93, 0.45], [1.32, 2.12, 0.65], [1.28, 2.38, 0.66]] };
HORN.l = HORN.m; HORN.xl = [[0.36, 2.26, 0.13], [0.8, 2.26, 0.1], [1.12, 1.98, 0.26], [1.4, 2.02, 0.52], [1.52, 2.3, 0.64], [1.48, 2.56, 0.6], [1.38, 2.78, 0.5]];
const BUILD = { s: { head: 1.16, crown: 1.12 }, m: {}, l: { handL: 1.12, handR: 1.12 }, xl: { head: 0.9, crown: 1.06, handL: 1.22, handR: 1.22 } }; // proportions: the small one is all head, the huge one all hands
const lookOf = (o) => (BUILD[o.size] && o.size !== 'm' ? o.size : ((k) => (k < 1.6 ? 's' : k > 3.4 ? 'xl' : k > 2.7 ? 'l' : 'm'))(sizeOf(o)));
// ---------- joints, each with its place in the whole model as it is built. The arms are built straight, so an elbow has no folds when a fist goes up; reach() bends them
const JOINTS = { all: [0, 0, 0], hips: [0, 0.42, 0], chest: [0, 1.0, 0], coat: [0, 1.35, -0.05], head: [0, 1.55, 0.02], jaw: [0, 1.55, 0.42], crown: [0, 2.44, 0.15], cushion: [0, 2.64, 0.15] };
const PARENT = { hips: 'all', chest: 'hips', coat: 'chest', head: 'chest', jaw: 'head', crown: 'head', cushion: 'crown' };
for (const [s, k] of [[-1, 'L'], [1, 'R']]) {
  Object.assign(JOINTS, { ['arm' + k]: [s * 0.84, 1.5, -0.02], ['fore' + k]: [s * 1.048, 1.06, 0.131], ['hand' + k]: [s * 1.225, 0.683, 0.26], ['wrist' + k]: [s * 1.225, 0.683, 0.26], ['fing' + k]: [s * 1.225, 0.383, 0.28], ['thumb' + k]: [s * 1.185, 0.563, 0.44], ['foot' + k]: [s * 0.5, 0, 0.2] });
  Object.assign(PARENT, { ['arm' + k]: 'chest', ['fore' + k]: 'arm' + k, ['hand' + k]: 'fore' + k, ['wrist' + k]: 'fore' + k, ['fing' + k]: 'hand' + k, ['thumb' + k]: 'hand' + k, ['foot' + k]: 'all' });
}
const NAMES = Object.keys(JOINTS), at = (n) => V3(...JOINTS[n]);
// tie a shape to one joint, or to several with weight(x, y, z) -> { joint: share }
function tie(g, w) {
  const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n * 3; i++) p.array[i] = Math.round(p.array[i] * 1e4) / 1e4; // points shared by two pieces land on exactly the same spot, so no hairline can open between them
  for (let i = 0; i < n; i++) { const l = typeof w === 'string' ? [[w, 1]] : Object.entries(w(p.getX(i), p.getY(i), p.getZ(i))).filter((q) => q[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, b) => a + b[1], 0) || 1; l.forEach(([j, v], c) => { si[i * 4 + c] = NAMES.indexOf(j); sw[i * 4 + c] = v / t; }); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
const spine = (x, y) => { const t = sstep(0.5, 1.15, y); return { hips: 1 - t, chest: t }; };

// all the shapes in one colour and one build, merged by material and kept, so a second boss costs nothing to make
const made = {};
function shapes(color, look) {
  if (made[color + look]) return made[color + look];
  const deep = shade(color, -0.012, 0.88), light = shade(color, 0.008, 1.05), coat = coatOf(color), coatDeep = shade(coat, -0.01, 0.87), creamDeep = blend(CREAM, '#d08a80', 0.3), gum = blend(RED, '#3a0a2a', 0.62), tongue = blend(RED, '#ffb0b0', 0.45);
  const skin = [], hard = []; // two materials: hide, coat, hoof and cloth; horn, tooth and gold

  // body: a plain cream barrel. Its sides and back are under the coat
  const body = cull(K.loft([[0.3, 0.4, 0.36, 0], [0.38, 0.72, 0.68, 0], [0.7, 0.88, 0.88, 0.04], [1.1, 0.85, 0.88, 0.05], [1.5, 0.7, 0.7, 0], [1.75, 0.5, 0.5, 0], [1.95, 0.2, 0.2, 0]], { seg: 28, rings: 10 }), (x, y, z) => z < -0.1 && y > 1.05);
  skin.push(tie(K.tint(body, (x, y, z) => (Math.abs(Math.atan2(x, z - 0.03)) > 1.25 ? coatDeep : blend(creamDeep, CREAM, sstep(0.3, 1.0, y)))), spine));
  // coat: closed over the neck, so no gap can open behind the head, and parted over the belly
  const robe = fleece([[2.0, 0, 0, -0.08], [1.92, 0.5, 0.46, -0.1], [1.65, 0.84, 0.77, -0.09], [1.25, 0.96, 0.96, -0.05], [0.8, 1.0, 1.06, -0.06], [0.28, 0.98, 1.12, -0.1]], 5, { gap: (t) => 0.3 + 0.42 * t, top: coat, low: blend(coat, coatDeep, 0.35), valley: coatDeep });
  skin.push(tie(robe, (x, y) => { const t = sstep(0.5, 1.15, y), c = sstep(1.3, 0.4, y) * 0.8; return { hips: (1 - t) * (1 - c), chest: t * (1 - c), coat: c }; }));

  // head, cream muzzle and a jaw that really opens
  const head = K.loft(HEAD, { seg: 40, rings: 13 }), faceGeo = cull(K.weld(K.patch(head, { ...FACE, lift: 0.002 })), (x, y) => y < 1.74 || Math.abs(x) > 0.63); // no picture under the muzzle or out on the cheeks
  skin.push(tie(paintY(cull(head, (x, y, z) => y < 1.6 && z < -0.12), 1.35, 2.3, color, light), 'head'));
  // both lips curl up at the corners, and thin out toward them, and both draw in there, so muzzle and jaw close into one corner that sinks into the cheek
  const smile = (g) => K.lumpy(g, (v) => { const x = Math.abs(v.x); v.y = mix(v.y, 1.5, 0.62 * sstep(1.0, 0.6, v.z) + (v.y > 1.5 ? 0.16 * sstep(0.2, 0.6, x) : 0)) + 0.13 * (x / 0.6) ** 2; v.x *= 1 - 0.3 * sstep(0.86, 0.4, v.z); });
  const muzzle = cull(K.loft([[1.5, 0.57, 0.5, 0.765, 2.3], [1.53, 0.6, 0.53, 0.765, 2.3], [1.66, 0.61, 0.53, 0.76, 2.3], [1.79, 0.54, 0.47, 0.71, 2.2], [1.87, 0.38, 0.32, 0.65, 2.1], [1.91, 0.12, 0.1, 0.6, 2]], { seg: 40, rings: 13 }), (x, y, z) => z < 0.42);
  skin.push(tie(smile(K.tint(muzzle, (x, y) => (y < 1.505 ? gum : CREAM))), 'head'));
  const jaw = cull(K.loft([[1.2, 0.22, 0.2, 0.7, 2.2], [1.23, 0.42, 0.38, 0.72, 2.3], [1.34, 0.57, 0.51, 0.75, 2.3], [1.47, 0.61, 0.54, 0.765, 2.3], [1.5, 0.57, 0.5, 0.765, 2.3]], { seg: 40, rings: 7 }), (x, y, z) => z < 0.32);
  skin.push(tie(smile(K.tint(jaw, (x, y) => (y > 1.495 ? gum : blend(creamDeep, CREAM, sstep(1.2, 1.4, y))))), 'jaw'));
  skin.push(tie(flat(K.place(cull(K.ball(0.36, 0.1, 0.36, 12), (x, y) => y < 0.001), { p: [0, 1.48, 0.84] }), tongue), 'jaw'));
  // the back of the mouth: a dark pouch that stretches between head and jaw, so no coat shows behind the tongue
  skin.push(tie(flat(K.place(cull(K.ball(0.53, 0.16, 0.36, 10), (x, y, z) => z < 0.01), { p: [0, 1.545, 0.66] }), blend(gum, '#1a0418', 0.5)), (x, y) => { const t = sstep(1.62, 1.36, y); return { head: 1 - t, jaw: t }; }));
  // broad ox nose, and the two square lower teeth that oxen really have, worn over the lip with great pride
  const nose = cull(K.lumpy(K.ball(0.25, 0.14, 0.12, 18), (v) => { v.x *= 1 + v.y * 1.3; }), (x, y, z) => z < -0.075);
  hard.push(tie(flat(K.place(nose, { p: [0, 1.79, 1.16], r: [-0.35, 0, 0] }), DARK), 'head'));
  for (const s of [-1, 1]) hard.push(tie(flat(K.place(K.rbox(0.16, 0.24, 0.1, 0.03, 1), { p: [s * 0.27, 1.56, 1.247], r: [-0.05, s * 0.3, s * -0.07] }), WHITE), 'jaw'));

  for (const [s, k] of [[-1, 'L'], [1, 'R']]) {
    // horn: rooted beside the crown, down round the cheek and up again. Three broad ridges, each flaring to one crisp edge and sloping
    // back in, then a smooth darker tip. Each run of rows is one smooth piece, and the crisp edges are where two pieces meet
    const path = new THREE.CatmullRomCurve3(HORN[look].map(([x, y, z]) => V3(s * x, y, z)), false, 'centripetal'), N = 240, fr = path.computeFrenetFrames(N);
    const runs = [[[0, 0.001], [0.005, 0.15], [0.03, 0.19], [0.1, 0.204], [0.16, 0.222]], [[0.16, 0.222], [0.195, 0.188], [0.24, 0.194], [0.3, 0.206], [0.36, 0.224]], [[0.36, 0.224], [0.395, 0.19], [0.44, 0.196], [0.5, 0.206], [0.56, 0.22]],
      [[0.56, 0.22], [0.595, 0.185], [0.65, 0.181], [0.71, 0.171], [0.77, 0.157]], [[0.77, 0.157, 1], [0.83, 0.134, 1], [0.89, 0.103, 1], [0.95, 0.063, 1], [0.985, 0.03, 1], [1, 0.001, 1]]]; // [place along the horn, radius, dark]
    for (const rows of runs) {
      const n = rows.length - 1, mid = path.getPointAt((rows[0][0] + rows[n][0]) / 2); // built round its own middle, so the kit can tell the outside from the inside
      const h = K.skinGrid(16, n, (u, v) => { const [p, w] = rows[Math.round(v * n)], r = look === 's' && p < 0.6 ? 0.2 + (w - 0.2) * (p < 0.04 ? 1 : 0.5) : w, q = Math.round(p * N), a = u * TAU; return path.getPointAt(p).sub(mid).addScaledVector(fr.normals[q], Math.cos(a) * r).addScaledVector(fr.binormals[q], Math.sin(a) * r); });
      hard.push(tie(flat(h.translate(...mid), rows[0][2] ? blend(CREAM, '#a86a4c', 0.6) : CREAM), 'head'));
    }
    // arm: smooth hide. It starts as a ball round its own joint, so the shoulder stays round however far it is raised, and ends in one round the wrist
    const A = at('arm' + k), E = at('fore' + k), H = at('hand' + k), D = E.clone().sub(A).normalize(), cap = (x) => Math.sqrt(1 - clamp(x, 0, 1) ** 2 * 0.96), fat = (v) => (0.28 - 0.08 * v) * cap(1 - v / 0.24) * cap((v - 0.86) / 0.14);
    const arm = K.tube([A.clone().addScaledVector(D, -0.28), A, E, H.clone().addScaledVector(H.clone().sub(E).normalize(), 0.1)], fat, fat, { seg: 16, rings: 18, up: V3(0, 0, 1) });
    skin.push(tie(paintY(arm, 0.65, 1.6, color, deep), (x, y, z) => { const b = clamp(V3(x, y, z).sub(E).dot(H.clone().sub(E)) / H.distanceToSquared(E), -1, 1), t = sstep(-0.6, 0.6, b), w = sstep(0.5, 0.95, b); return { ['arm' + k]: 1 - t, ['fore' + k]: t * (1 - w), ['wrist' + k]: w }; }));
    // hand: a palm and three thick fingers. It hangs, thumb forward, palm to the body. Every finger starts as a ball round its own knuckle,
    // deep in the palm, so it stays seated however far it curls
    const P = (x, y, z) => V3(H.x + s * x, H.y + y, H.z + z);
    const palm = K.loft([[-0.43, 0.03, 0.1, 0.01], [-0.41, 0.1, 0.2, 0.01], [-0.35, 0.155, 0.275, 0.01], [-0.22, 0.19, 0.305, 0.02], [-0.06, 0.2, 0.265, 0.015], [0.07, 0.17, 0.2, 0], [0.14, 0.1, 0.115, 0], [0.165, 0.03, 0.03, 0]], { seg: 18, rings: 9 }); palm.translate(H.x, H.y, H.z); skin.push(tie(flat(palm, color), 'hand' + k));
    for (const [i, z] of [[0, 0.195], [1, 0.005], [2, -0.185]]) { const l = i === 1 ? 1.09 : 1; skin.push(tie(flat(digit([P(0, -0.3, z), P(0.025, -0.42 * l, z * 1.06), P(-0.03, -0.54 * l, z * 1.1)], 0.098, 0.098), color), 'fing' + k)); }
    skin.push(tie(flat(digit([P(-0.04, -0.12, 0.18), P(-0.07, -0.22, 0.35), P(-0.13, -0.33, 0.42)], 0.108, 0.104), color), 'thumb' + k));
    // foot: one broad plain hoof, the sole wider than the top, and a plain leg above it
    const [fx, , fz] = JOINTS['foot' + k], hoof = K.loft([[0, 0.31, 0.37, 0.12, 2.5], [0.04, 0.335, 0.39, 0.12, 2.5], [0.2, 0.3, 0.34, 0.06, 2.4], [0.33, 0.25, 0.25, 0, 2.2]], { seg: 20, rings: 3, capB: false });
    hoof.translate(fx, 0, fz); skin.push(tie(flat(hoof, DARK), 'foot' + k));
    const leg = K.loft([[0.24, 0.24, 0.24, 0], [0.27, 0.31, 0.31, 0], [0.4, 0.33, 0.33, 0], [0.66, 0.27, 0.27, 0], [0.86, 0.2, 0.2, 0], [0.96, 0.05, 0.05, 0]], { seg: 16, rings: 5 }); leg.translate(fx, 0, 0.17); skin.push(tie(flat(leg, coat), 'foot' + k));
  }

  // crown: one thick plain band that rises into five points, and the cushion
  const C = at('crown'), pts = 5;
  const wall = K.crease(K.skinGrid(30, 5, (u, v) => {
    const a = u * TAU, j = Math.round(v * 5) % 5, x = u * pts, p = Math.max(0, 1 - Math.abs(x - Math.round(x)) * 2.1), top = 0.21 + 0.3 * p; // outer foot, outer waist, outer top, inner top, inner foot
    const [y, r] = [[0, 0.46], [0.13, 0.46], [top, 0.46 + 0.03 * p], [top, 0.395 + 0.05 * p], [0, 0.38]][j], R = r + y * 0.2; return V3(Math.sin(a) * R, y, Math.cos(a) * R);
  }), 32); wall.translate(C.x, C.y, C.z); hard.push(tie(paintY(wall, C.y, C.y + 0.5, blend(GOLD, '#e07a10', 0.15), GOLD), 'crown'));
  const cushion = K.lathe([[0, -0.12], [0.36, -0.12, 1], [0.41, 0], [0.38, 0.11], [0.26, 0.2], [0, 0.23]], { seg: 18, smoothing: 1 }); cushion.translate(...JOINTS.cushion); skin.push(tie(flat(cushion, RED), 'cushion'));

  return made[color + look] = { skin: K.merge(skin), hard: K.merge(hard), face: tie(faceGeo, 'head') };
}
let mats; const faces = {}, face = (mode, color) => faces[mode + color] ||= paintFace(mode, color);

function build(o = {}) {
  const M = new K.Model('boss'), color = o.color || BODY, phase = clamp(Math.round(o.phase || 1), 1, 3), look = lookOf(o), S = shapes(color, look);
  mats ||= { skin: K.mat(WHITE), hard: K.mat(WHITE, { finish: 'satin' }) };
  for (const n of NAMES) M.joint(n, PARENT[n] || null, PARENT[n] ? at(n).sub(at(PARENT[n])).toArray() : JOINTS[n]);
  for (const k in mats) M.skin(S[k], mats[k], NAMES);
  const eyes = K.stickerMat(face('calm', color)); M.skin(S.face, eyes, NAMES, { name: 'face' });
  M.each((s, k) => M.socket('palm' + k, 'hand' + k, [0, -0.3, 0.05]));
  M.socket('headTop', 'cushion', [0, 0.22, 0]); M.socket('mouth', 'head', [0, -0.05, 1.2]);
  for (const [n, k] of Object.entries(BUILD[look])) M.J[n].userData.rest.s.setScalar(k);
  const root = M.bake(); root.userData.boss = { eyes, color, phase }; root.scale.setScalar(sizeOf(o) / BASE); return root;
}
// ---------- arms: a hand is put somewhere, and the elbow follows. Positions are measured from the chest joint, x = outward
const POSE = {
  rest: { p: [1.23, -0.13, 0.16], f: [0.04, -1, 0.1], n: [-1, 0, 0.25], e: [1, 0, -0.9], c: 0.3 },
  belly: { p: [0.76, -0.1, 1.0], f: [-1, -0.12, 0.14], n: [-0.15, 0, -1], e: [1, -0.3, 0.1], c: 0.1 },
  crouch: { p: [1.3, -0.35, -0.25], f: [0.1, -1, -0.3], n: [-1, 0, 0], e: [0.6, 0, -1], c: 1.1 },
  high: { p: [1.3, 1.72, -0.12], f: [-0.25, 1, -0.25], n: [0.1, 0.2, 1], e: [1, 0, -0.4], c: 1.35 },
  floor: { p: [0.7, 0.18, 1.4], f: [0.12, -0.02, 1], n: [0, -1, 0], e: [1, 0.3, 0], c: -0.08 }, // measured from the ground, not the chest
  proud: { p: [1.56, 0.1, 0.5], f: [0.25, 1, 0.1], n: [-1, 0, 0.3], e: [0.5, -1, -0.3], c: 1.4 },
  limp: { p: [1.12, -0.1, 0.6], f: [0, -1, 0.15], n: [-0.6, 0, -0.8], e: [1, 0, -0.5], c: 0.25 },
  fling: { p: [1.5, 0.75, 0.2], f: [0.8, 0.7, 0], n: [0, 0, 1], e: [0, -1, -0.5], c: -0.2 },
  wave: { p: [1.6, 0.4, 0.62], f: [0.15, 1, 0.05], n: [0, 0, 1], e: [0.4, -1, -0.4], c: -0.12 },
};
const HAND = 0.7; // wrist to the tips of the hanging fingers
const lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const blendPose = (a, b, t) => (t <= 0 ? a : t >= 1 ? b : { p: lerp3(a.p, b.p, t), f: lerp3(a.f, b.f, t), n: lerp3(a.n, b.n, t), e: lerp3(a.e, b.e, t), c: mix(a.c, b.c, t) });
const _x = V3(), _y = V3(), _z = V3(), _m = new THREE.Matrix4(), _c = new THREE.Matrix4(), _i = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qh = new THREE.Quaternion();
const chestSpace = (J) => { _c.identity(); for (const n of ['all', 'hips', 'chest']) { J[n].updateMatrix(); _c.multiply(J[n].matrix); } return [_c, _i.copy(_c).invert()]; };
// puts one hand at `q` (chest space). floor (0 to 1) moves it onto POSE.floor, which stays glued to the ground however the body moves
function reach(J, k, q, floor, [out, inv]) {
  const s = k === 'L' ? -1 : 1, v = (a) => V3(a[0] * s, a[1], a[2]), A = J['arm' + k], F = J['fore' + k], H = J['hand' + k], u0 = F.userData.rest.p, f0 = H.userData.rest.p, l1 = u0.length(), l2 = f0.length();
  const t = v(q.p), f = v(q.f).normalize(), n = v(q.n).normalize(), g = POSE.floor;
  if (floor > 0) { t.lerp(v(g.p).applyMatrix4(inv), floor); f.lerp(v(g.f).transformDirection(inv), floor).normalize(); n.lerp(v(g.n).transformDirection(inv), floor).normalize(); }
  // a hand never sinks into the ground: the wrist is kept a hand's length above it when the fingers hang, its thickness when they lie flat
  const dip = Math.max(0, -_x.copy(f).transformDirection(out).y); t.applyMatrix4(out); t.y = Math.max(t.y, HAND * H.scale.y * (dip + 0.22 * Math.sqrt(1 - dip * dip))); t.applyMatrix4(inv);
  A.position.y += 0.16 * sstep(0.2, 1.1, t.y - A.position.y); // raising a hand lifts the shoulder too, clear of the collar
  const d = t.clone().sub(A.position), len = d.length(), st = Math.max(1, len / ((l1 + l2) * 0.985)), a = l1 * st, b = l2 * st; d.normalize(); // arms stretch a little when they must
  const e = v(lerp3(q.e, g.e, floor)); e.addScaledVector(d, -e.dot(d)).normalize(); const along = clamp((a * a - b * b + len * len) / (2 * len), -a, a), elbow = d.clone().multiplyScalar(along).addScaledVector(e, Math.sqrt(Math.max(0, a * a - along * along)));
  A.quaternion.copy(_q1.setFromUnitVectors(_x.copy(u0).normalize(), _y.copy(elbow).normalize())); F.position.copy(u0).multiplyScalar(st); H.position.copy(f0).multiplyScalar(st); J['wrist' + k].position.copy(H.position); // the wrist only slides, so a stretched arm keeps its hand
  F.quaternion.setFromUnitVectors(_x.copy(f0).normalize(), _y.copy(t).sub(A.position).sub(elbow).normalize().applyQuaternion(_q2.copy(_q1).invert()));
  // hand: fingers along f, palm toward n (at rest: down, and toward the body)
  _y.copy(f).negate(); _x.copy(n).multiplyScalar(-s).addScaledVector(_y, _x.copy(n).multiplyScalar(-s).dot(_y) * -1).normalize(); _z.crossVectors(_x, _y); _qh.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  H.quaternion.copy(_q1.multiply(F.quaternion).invert().multiply(_qh)); const c = mix(q.c, g.c, floor); J['fing' + k].rotation.z = -s * c; J['thumb' + k].rotation.set(0.55 * c, 0, s * (0.5 * floor - 0.8 * c));
}

// ---------- movement
const keys = (t, l) => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t < l[i][0]) return mix(l[i - 1][1], l[i][1], K.ease((t - l[i - 1][0]) / (l[i][0] - l[i - 1][0]))); return l[l.length - 1][1]; };
const arc = (u) => { u = clamp(u, 0, 1); return 4 * u * (1 - u); };
function animate(group, t, { anim = 'idle' } = {}) {
  const J = group.userData.model.rest(), B = group.userData.boss, W = K.wave, calm = B.phase > 2 ? 'angry' : 'calm'; let mode = t % 3.7 < 0.13 ? 'shut' : calm, L = POSE.rest, R = POSE.rest, floor = 0;
  const turn = (j, x = 0, y = 0, z = 0) => { J[j].rotation.x += x; J[j].rotation.y += y; J[j].rotation.z += z; }, grow = (j, x, y = x, z = x) => { J[j].scale.x *= x; J[j].scale.y *= y; J[j].scale.z *= z; };
  const squash = (k) => grow('hips', 1 + k * 0.5, 1 - k, 1 + k * 0.5), press = (k) => grow('cushion', 1 + k * 0.12, 1 - k, 1 + k * 0.12), nudge = (q, x = 0, y = 0, z = 0) => ({ ...q, p: [q.p[0] + x, q.p[1] + y, q.p[2] + z] });
  turn('crown', 0.05, 0, -0.07); // worn at an angle, always
  if (anim === 'idle') { // deep breaths, chin up; every eight seconds a contented pat on the belly
    const u = t % 8, b = W(t, 0.375), q = W(t, 0.125), pat = keys(u, [[3.9, 0], [4.5, 1], [6.1, 1], [6.8, 0]]), tap = pat > 0.98 ? Math.abs(Math.sin((u - 4.5) * TAU * 0.94)) : 0, hit = u > 5 && u < 7 ? K.jelly((u - 5.03) % 0.53, 5, 9) * pat : 0;
    grow('chest', 1 + 0.018 * b, 1 + 0.02 * b, 1 + 0.03 * b); squash(0.018 * hit); turn('hips', 0, 0, 0.025 * q); turn('chest', -0.02 * b - 0.05 * pat, 0.03 * q); turn('head', 0.03 * W(t, 0.375, -0.12) - 0.09 * pat, 0.1 * W(t, 0.125, -0.1), -0.025 * q); turn('coat', 0.03 * W(t, 0.375, -0.2), 0, 0.03 * W(t, 0.125, -0.12)); turn('crown', 0, 0, 0.02 * W(t, 0.125, -0.2));
    L = R = nudge(POSE.rest, 0.02 * b, 0.02 * W(t, 0.375, -0.1)); R = blendPose(R, nudge(POSE.belly, 0.02 * tap, 0, 0.15 * tap), pat); if (pat > 0.5 && u < 6.2) mode = 'happy';
  } else if (anim === 'walk') { // a rolling stomp. A planted foot moves straight back at one speed, so it never slides: 0.76 m each 0.78 s
    const T = 1.3, w = t * TAU / T; let land = 0;
    for (const [k, q, s] of [['L', 0, -1], ['R', 0.5, 1]]) {
      const p = (t / T + q) % 1, F = J['foot' + k]; if (p < 0.6) { F.position.z += 0.38 - 0.76 * p / 0.6; land += Math.exp(-p * 14); } else { const v = (p - 0.6) / 0.4; F.position.z += -0.38 + 0.76 * K.ease(v); F.position.y += 0.24 * Math.sin(v * Math.PI); F.rotation.x += 0.35 * Math.sin(v * TAU); F.position.x += s * 0.04 * Math.sin(v * Math.PI); }
    }
    const roll = Math.sin(w + 0.25), sw = Math.cos(w); J.hips.position.x = -roll * 0.13; J.hips.position.y += 0.05 * Math.abs(Math.cos(w + 0.25)) - 0.04 * land; squash(0.07 * land); turn('hips', 0.06, sw * -0.12, roll * 0.1); turn('chest', 0.03, sw * 0.2, -roll * 0.03); turn('head', -0.06 + 0.05 * Math.sin(2 * w - 0.6), -sw * 0.09, -roll * 0.07); turn('coat', 0.08 + 0.05 * Math.sin(2 * w - 1.2), sw * -0.06, 0.09 * Math.sin(w - 0.6)); turn('crown', 0, 0, -0.05 * Math.sin(w - 0.7)); press(0.05 * land);
    L = nudge(POSE.rest, 0.04, 0.04 + 0.06 * sw * sw, -0.38 * sw); R = nudge(POSE.rest, 0.04, 0.04 + 0.06 * sw * sw, 0.38 * sw); L = { ...L, c: 0.9, f: [0.12, -1, 0.1 - 0.35 * sw] }; R = { ...R, c: 0.9, f: [0.12, -1, 0.1 + 0.35 * sw] };
  } else if (anim === 'slam') { // dip, heave both fists over the crown, strain on tiptoe until 1.12 s; palms swing out past the horns and hit the ground at 1.3 s
    const u = t % 3, dip = keys(u, [[0, 0], [0.22, 1], [0.5, 0]]), up = keys(u, [[0.2, 0], [0.68, 1], [1.12, 1.08], [1.28, 0]]), dn = keys(u, [[1.12, 0], [1.29, 1], [2.05, 1], [2.65, 0]]), j = K.jelly(u - 1.3, 2.8, 4.5), hold = sstep(0.6, 0.72, u) * (1 - sstep(1.08, 1.14, u)) * Math.sin(t * 55);
    squash(0.12 * dip - 0.09 * up + 0.17 * j); J.hips.position.y += 0.15 * up - 0.1 * dn; J.hips.position.z += -0.1 * up + 0.16 * dn; turn('hips', 0.12 * dip - 0.16 * up + 0.3 * dn, 0, 0.012 * hold); turn('chest', 0.1 * dip - 0.16 * up + 0.3 * dn + 0.05 * j, 0, 0.012 * hold);
    turn('head', -0.12 * dip + 0.1 * up - 0.42 * dn + 0.16 * j); turn('coat', 0.05 * up - 0.25 * dn - 0.2 * j); for (const k of 'LR') { const h = Math.max(0, up); J['foot' + k].rotation.x += 0.22 * h; J['foot' + k].position.y += 0.115 * h; }
    L = R = u > 1.12 && u < 1.29 ? nudge(POSE.high, 0.7 * arc((u - 1.12) / 0.17), 0, 0.5 * arc((u - 1.12) / 0.17)) : blendPose(blendPose(POSE.rest, POSE.crouch, dip), POSE.high, up); floor = u < 1.6 ? sstep(1.12, 1.29, u) : dn;
    J.crown.position.y += 0.34 * arc((u - 1.3) / 0.42); turn('crown', 0, 0, 0.2 * K.jelly(u - 1.72, 3, 5)); press(0.3 * K.jelly(u - 1.72, 4, 7)); J.jaw.rotation.x = 0.1 * up + 0.42 * sstep(1.14, 1.26, u) * (1 - sstep(1.55, 1.95, u)); mode = u > 0.2 && u < 1.95 ? 'angry' : u < 2.7 && u > 2.2 ? 'happy' : mode;
  } else if (anim === 'roar') { // breathes in until he is all chest, then lets go with the whole jaw
    const u = t % 3, inh = keys(u, [[0, 0], [0.62, 1], [0.8, 1.05], [0.95, 0]]), r = keys(u, [[0.8, 0], [0.97, 1], [2.1, 1], [2.55, 0]]), sh = r * Math.sin(t * 48);
    squash(0.05 * inh - 0.05 * r); grow('chest', 1 + 0.07 * inh, 1 + 0.02 * inh, 1 + 0.1 * inh); turn('hips', -0.1 * inh + 0.14 * r); turn('chest', -0.1 * inh + 0.06 * r, 0, 0.01 * sh); turn('head', -0.16 * inh - 0.2 * r + 0.012 * sh, 0, 0.015 * sh); turn('coat', 0.06 * inh - 0.16 * r + 0.02 * sh);
    J.jaw.rotation.x = -0.02 * inh + (0.62 + 0.03 * sh) * r; J.crown.position.y += 0.07 * Math.abs(Math.sin(t * 21)) * r; turn('crown', 0, 0, 0.03 * sh); L = R = blendPose(blendPose(POSE.rest, POSE.crouch, inh * 0.8), nudge(POSE.proud, 0, 0.015 * sh), r); mode = r > 0.25 ? 'angry' : inh > 0.4 ? 'shut' : mode;
  } else if (anim === 'dizzy') { // the opening: he bows until the red cushion faces the player, and it throbs
    const a = t * TAU / 2.4, q = Math.sin(a), c = Math.cos(a), lag = (d) => Math.sin(a - d), beat = Math.max(0, Math.sin(a * 3)) ** 2;
    J.hips.position.y -= 0.07; squash(0.05); turn('hips', 0.14 + 0.06 * c, 0, 0.09 * q); turn('chest', 0.24 + 0.06 * Math.cos(a - 0.5), 0, 0.09 * lag(0.5)); turn('head', 0.24 + 0.07 * Math.cos(a - 0.9), 0, 0.13 * lag(0.9)); turn('coat', -0.12 + 0.05 * c, 0, 0.08 * lag(1.3)); turn('crown', 0, 0, 0.05 * lag(1.6)); J.jaw.rotation.x = 0.2 + 0.05 * lag(1.2);
    grow('cushion', 1 + 0.03 * beat, 1 + 0.3 * beat, 1 + 0.03 * beat); L = nudge(POSE.limp, 0.05 * lag(1), 0, 0.16 * lag(1.2)); R = nudge(POSE.limp, -0.05 * lag(1), 0, 0.16 * lag(1.2)); mode = 'dizzy';
  } else if (anim === 'hurt') {
    const u = t % 1.4, k = keys(u, [[0, 0], [0.07, 1], [0.35, 0.8], [0.95, 0]]), j = K.jelly(u - 0.06, 3.5, 4.5);
    squash(0.15 * j); J.hips.position.z -= 0.12 * k; turn('hips', -0.16 * k); turn('chest', -0.12 * k, 0.12 * k, 0.06 * j); turn('head', -0.1 * k + 0.12 * j, 0.14 * k); turn('coat', -0.2 * j); J.crown.position.y += 0.36 * arc((u - 0.05) / 0.5); turn('crown', 0, 0, 0.18 * j); press(u < 0.1 ? 0.7 * k : 0.35 * K.jelly(u - 0.55, 4, 7)); J.jaw.rotation.x = 0.4 * k; L = R = blendPose(POSE.rest, POSE.fling, k); if (k > 0.2) mode = 'ouch';
  } else if (anim === 'defeated') { // windmills, sits down with a bump, the crown lands on his brow, and he takes it with a grin and a wave
    const u = t % 6, back = 1 - sstep(5.3, 5.8, u), sit = keys(u, [[1.05, 0], [1.38, 1]]) * back, j = K.jelly(u - 1.38, 2.6, 3.2), tt = (1 - sstep(1.0, 1.3, u)) * sstep(0, 0.2, u), q = Math.sin(u * 9), slip = sstep(1.95, 2.25, u) * back, wv = keys(u, [[3.0, 0], [3.4, 1], [4.9, 1], [5.3, 0]]);
    squash(0.2 * j * back); J.hips.position.y -= 0.25 * sit; J.hips.position.z -= 0.22 * sit; turn('hips', -0.1 * sit - 0.08 * tt, 0, tt * q * 0.1); turn('chest', 0.05 * sit, 0, tt * q * 0.05); turn('head', 0.16 * slip - 0.1 * wv, 0, 0.06 * wv - 0.05 * tt * q); turn('coat', 0.1 * sit - 0.1 * j * back, 0, -0.06 * tt * q); grow('coat', 1 + 0.1 * sit, 1 - 0.08 * sit, 1 + 0.06 * sit);
    for (const [k, s] of [['L', -1], ['R', 1]]) { const F = J['foot' + k]; F.position.y += 0.34 * sit + 0.12 * tt * Math.max(0, s * q); F.position.z += 0.5 * sit; F.position.x += s * 0.1 * sit; F.rotation.x -= 1.15 * sit - 0.1 * j * back; F.rotation.y += s * 0.25 * sit; }
    J.crown.position.y += 0.75 * arc((u - 1.38) / 0.6) - 0.06 * slip; J.crown.position.z += 0.09 * slip; turn('crown', 0.26 * slip, 0, -0.14 * slip + 0.12 * K.jelly(u - 1.98, 3, 4) * back); press(0.3 * K.jelly(u - 1.98, 4, 6));
    const spin = u * 13, wind = (a) => nudge(POSE.fling, -0.05, -0.15 + 0.4 * Math.sin(a), 0.3 * Math.cos(a)), sag = blendPose(POSE.rest, { ...POSE.limp, p: [1.2, 0.0, 0.5], f: [0.1, -0.75, 0.6] }, sit); L = blendPose(sag, wind(spin), tt); R = blendPose(blendPose(sag, wind(spin + 2.4), tt), { ...POSE.wave, p: [1.6 + 0.08 * Math.sin(u * 12), 0.4, 0.62], f: [0.35 * Math.sin(u * 12 - 0.4), 1, 0.05] }, wv);
    J.jaw.rotation.x = 0.35 * tt + 0.2 * j * back + 0.14 * wv; mode = u > 0.1 && u < 1.38 ? 'wide' : u < 1.95 && u > 1.3 ? 'ouch' : u < 2.9 && u > 1.9 ? (u % 0.5 < 0.12 ? 'shut' : 'wide') : u > 2.9 && u < 5.3 ? 'happy' : mode;
  } else if (anim === 'bounced') { // Pip lands on the cushion: it sinks first, then everything under it gives
    const u = t % 1.6, k = u < 0.09 ? u / 0.09 : K.jelly(u - 0.09, 2.5, 4), c = u < 0.05 ? u / 0.05 : K.jelly(u - 0.05, 3.4, 5); press(0.75 * c); squash(0.24 * k); turn('head', 0.08 * k); turn('coat', -0.2 * K.jelly(u - 0.1, 2.3, 3.5)); J.crown.position.y += 0.2 * arc((u - 0.12) / 0.45); turn('crown', 0, 0, 0.14 * K.jelly(u - 0.2, 2.4, 4)); L = R = nudge(POSE.rest, 0.2 * k, 0.25 * Math.max(0, k)); J.jaw.rotation.x = 0.25 * Math.max(0, k); if (u < 0.55) mode = 'ouch';
  }
  const space = chestSpace(J); reach(J, 'L', L, floor, space); reach(J, 'R', R, floor, space);
  const m = face(mode, B.color); if (B.eyes.map !== m) B.eyes.map = m;
}

export default {
  id: 'boss_core', label: 'Boss Builder', family: 'Enemies', old: 'boss_core',
  blurb: 'A musk ox monarch who wears his own coat as a royal robe. He keeps the purple body, cream horns and belly, big eyes, dark feet and five-point crown of the original. The red cushion in the crown is where to stomp.',
  build, animate, anims: ['idle', 'walk', 'slam', 'roar', 'dizzy', 'hurt', 'defeated', 'bounced'],
  // pos is the place at rest. `joint` names the joint a shape rides on: the stomp target swings a long way in "dizzy"
  hitbox: (o = {}) => { const k = sizeOf(o) / BASE, { head = 1, crown = 1, handL: hand = 1 } = BUILD[lookOf(o)], up = (y) => 1.55 + (y - 1.55) * head, fwd = (z) => 0.02 + (z - 0.02) * head; return [
    { type: 'cylinder', size: [1.06, 1.5], pos: [0, 0.3, -0.05], joint: 'chest', note: 'coat and belly: solid' },
    { type: 'cylinder', size: [0.84 * head, 1.12 * head], pos: [0, up(1.36), fwd(0.36)], joint: 'head', bouncy: true, note: 'head and muzzle: a stomp here counts too. Moves with joint head' },
    { type: 'cylinder', size: [0.52 * head * crown, 0.47 * head * crown], pos: [0, up(2.44), fwd(0.15)], joint: 'crown', bouncy: true, note: 'crown and cushion: stomp here. Moves with joint crown' },
    ...[-1, 1].flatMap((s) => { const q = s < 0 ? 'L' : 'R'; return [
      { type: 'capsule', size: [0.27, 0.85], pos: [1.04 * s, 0.93, -0.07], joint: 'arm' + q, note: 'upper arm: solid' },
      { type: 'capsule', size: [0.29 * hand, 0.86 * hand], pos: [1.23 * s, 0.87 - 0.69 * hand, 0.19], joint: 'hand' + q, note: 'wrist and hand: solid. Its joint is the wrist, so it follows a raised or planted hand' }]; }),
    { type: 'box', size: [1.7, 0.4, 0.82], pos: [0, 0, 0.29], joint: 'all', note: 'hooves' },
  ].map((h) => ({ ...h, size: h.size.map((v) => +(v * k).toFixed(3)), pos: h.pos.map((v) => +(v * k).toFixed(3)) })); },
  sizes: { s: { scale: 0.5, label: 'Small Boss', note: 'A young pretender: bigger head, horn buds, and a crown he has to grow into.' }, l: { scale: 1.36, label: 'Big Boss', note: 'Heavier hands.' }, xl: { scale: 1.82, label: 'Huge Boss', note: 'Small head on a mountain of coat, great hands, and horns that sweep above his brow.' } },
  variants: [{ label: 'Boss' }, { label: 'Nearly beaten (phase 3)', opts: { phase: 3 } }, { label: 'Another colour', opts: { color: '#2f9e8f' } }, { label: 'Smallest (size 1)', opts: { bossSize: 1 } }, { label: 'Largest (size 4)', opts: { bossSize: 4 } }],
  bounce: 'The cushion sinks first, then his whole body squashes, the coat flares and the crown hops.',
  notes: 'Main colours: BODY (the maker option, passed as color), CREAM, GOLD, DARK, RED, WHITE. Coat and brows are worked out from them. Boss size 1 to 4: pass size as a number, or bossSize; 2.2 is the size he was modelled at, and the hitbox follows. Under 1.6 he gets the small build, over 2.7 the big one, over 3.4 the huge one. phase 3 changes only the resting face, to determined. '
    + 'Slam: warning until 1.12 s, palms hit the ground at 1.3 s, 1.4 m in front of him, 3 s long. Roar: the shout runs 0.95 to 2.1 s of 3 s. Hurt 1.4 s, dizzy loops at 2.4 s. "defeated" gets up at 5.3 s only so the gallery can loop: hold it before then. Walk covers 1 m a second at size 2.2: play it at (speed / 1 m) x (2.2 / size) so the hooves do not slide. Horns are walk-through on purpose. '
    + 'Hitbox: every shape has a joint field. Take its offset from that joint with idle at 0 s and carry it with the joint each frame, above all head and crown in "dizzy", where the cushion bows forward and down. Each arm is two shapes, on its shoulder joint and its wrist joint. Joints: all, hips, chest, coat, head, jaw, crown, cushion, armL/R, foreL/R, wristL/R, handL/R, fingL/R, thumbL/R, footL/R. Sockets: headTop, mouth, palmL, palmR.',
};
