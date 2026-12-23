import { Model, M, THREE, picture, rng, tint, css, lathe, TAU } from '../worldkit.js';
import { plank, wood, WALNUT, PINE } from './_scenery_craft.js';
// Two posts, a beam and a sill hold a cork board; three broad red boards a side lap over each other to make the roof. Four large papers, one with a picture.
const ROOF = 0xdc4331, TIMBER = WALNUT, BOARD = PINE, CORK = 0xd09a5c;
const PX = 0.85, POST = 0.2, Y0 = 0.55, H = 0.98, W = 1.56; // posts, cork (its sides end inside the posts)
const HW = 1.12, RIDGE = 2.18, TILT = 0.52, ZF = 0.2, ZB = -0.2, THICK = 0.105, LIFT = 0.036; // roof: half width, height of the line the boards rest on, its slope
const CZ = -0.045; // the cork stands back between the posts, so that a lifted paper never passes their front face
const lineY = (x) => RIDGE - Math.abs(x) * Math.tan(TILT);
const PXM = 186, PIN = 0.045, ART = { request: [0, 0, 106, 142], yellow: [110, 0, 76, 86], pink: [190, 0, 65, 78], blue: [110, 100, 106, 56] };
// which paper, x, height of its top above the cork's foot, tilt, how far it stands off the cork. The first is the node 'note'.
const LIST = [['request', -0.4, 0.84, 0.045, 0.014], ['yellow', 0.13, 0.86, -0.04, 0.012], ['pink', 0.54, 0.83, 0.05, 0.008], ['blue', 0.36, 0.355, -0.03, 0.014]];
const line = (g, c, w, x0, x1, y) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); };
const papers = () => picture('home_noticeboard_papers', 256, 256, (g) => {
  const sheet = (k, c, fn) => { const [x, y, w, h] = ART[k]; g.save(); g.beginPath(); g.rect(x - 1, y - 1, w + 2, h + 2); g.clip(); g.translate(x, y); g.fillStyle = css(c); g.fillRect(-2, -2, w + 4, h + 4); fn(w, h); g.restore(); };
  sheet('request', 0xfff6df, (w) => { // a villager would like a fish
    g.fillStyle = '#f08a2c'; g.beginPath(); g.moveTo(66, 58); g.lineTo(94, 36); g.lineTo(94, 80); g.closePath(); g.fill(); g.beginPath(); g.ellipse(45, 58, 34, 23, 0, 0, 7); g.fill();
    g.fillStyle = '#4a3550'; g.beginPath(); g.arc(28, 53, 5, 0, 7); g.fill(); line(g, '#8d7a96', 8, 16, w - 16, 102); line(g, '#8d7a96', 8, 16, w - 40, 121); });
  const text = (c, ...ends) => (w) => ends.forEach((e, i) => line(g, c, 8, 14, w * e, 36 + i * 18));
  sheet('yellow', 0xffdc6e, text('#b8782c', 0.82, 0.82, 0.55)); sheet('pink', 0xffb3cc, text('#b85a82', 0.78, 0.6)); sheet('blue', 0x9ad4f7, (w) => { line(g, '#4a7fb8', 8, 14, w - 16, 28); line(g, '#4a7fb8', 8, 14, w - 44, 44); });
});
const cork = () => picture('home_noticeboard_cork', 256, 160, (g, w, h) => { // broad quiet crumbs, the shade under the beam and one soft shadow under each paper
  const r = rng(3), sh = (a) => css(0x7a332c, a); g.fillStyle = css(CORK); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.fillStyle = css(tint(CORK, i % 2 ? -0.08 : 0.06, 0.04, 0), 0.3); g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 3, 2 + r() * 2, r() * 3, 0, 7); g.fill(); }
  const q = g.createLinearGradient(0, 0, 0, 34); q.addColorStop(0, sh(0.5)); q.addColorStop(1, sh(0)); g.fillStyle = q; g.fillRect(0, 0, w, 34);
  g.filter = 'blur(2px)'; for (const [k, x, y, a] of LIST) { const pw = ART[k][2] / PXM, ph = ART[k][3] / PXM; g.save(); g.translate((x / W + 0.5) * w, (1 - y / H) * h); g.rotate(-a); g.fillStyle = sh(0.42); g.fillRect((-pw / 2 + 0.018) / W * w, 0.02 / H * h, pw / W * w, ph / H * h); g.restore(); } g.filter = 'none';
});
// a thin sheet hanging from its pin, its foot curling a little away from the cork
function sheet(k, curl) {
  const [x, y, w, h] = ART[k], pw = w / PXM, ph = h / PXM, g = new THREE.PlaneGeometry(pw, ph, 1, 4).translate(0, PIN - ph / 2, 0), P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { const v = (PIN - P.getY(i)) / ph; P.setZ(i, curl * v * v * (1 + P.getX(i) / pw)); U.setXY(i, (x + 1 + U.getX(i) * (w - 2)) / 256, 1 - (y + 1 + (1 - U.getY(i)) * (h - 2)) / 256); }
  g.computeVertexNormals(); return g;
}
// one roof board, running front to back. Each reaches 5 mm further than the one below, so no two ends share a plane. Its foot laps over the board below; the top pair is mitred at the ridge.
function roofBoard(s, j, n) {
  const L = HW / Math.cos(TILT), step = L / n, wide = step + 0.05, g = plank(ZF - ZB - (n - 1 - j) * 0.01, wide, THICK, { axis: 'z', bevel: 0.016, seed: 31 + j * 2 + s, col: 0 }), P = g.attributes.position;
  const a = TILT - Math.atan(LIFT / step), top = L - (j + 1) * step, O = [top * Math.cos(TILT), RIDGE - top * Math.sin(TILT)]; // where the board's upper edge rests
  for (let i = 0; i < P.count; i++) { let u = P.getX(i) * s + wide / 2; const v = P.getY(i) + THICK / 2; if (j === n - 1 && u < 0.03) u = -v * Math.tan(a); P.setXYZ(i, s * (O[0] + u * Math.cos(a) + v * Math.sin(a)), O[1] - u * Math.sin(a) + v * Math.cos(a), P.getZ(i) + (ZF + ZB) / 2); }
  const N = g.attributes.normal, T = g.attributes.uv; for (let i = 0; i < N.count; i++) { if (Math.abs(N.getZ(i)) > 0.9) T.setXY(i, 240 / 256, 0.75); // plain sawn ends, no rings
    const x = N.getX(i) * s, y = N.getY(i); N.setXYZ(i, s * (x * Math.cos(a) + y * Math.sin(a)), -x * Math.sin(a) + y * Math.cos(a), N.getZ(i)); }
  return g;
}
// the plain board that fills the gable; its top edge is inside the roof boards and its sides are inside the posts
function gable(z) {
  const up = 0.05, y0 = Y0 + H + 0.02, pts = [[-PX, y0], [PX, y0], [PX, lineY(PX) + up], [0, RIDGE + up], [-PX, lineY(PX) + up]], P = [], T = [], N = [], f = Math.sign(z);
  for (const t of [[0, 1, 2], [0, 2, 3], [0, 3, 4]]) for (const i of f > 0 ? t : [t[0], t[2], t[1]]) { const [x, y] = pts[i]; P.push(x, y, z); N.push(0, 0, f); T.push((56 * 2 + 4 + (y - y0) / (RIDGE + up - y0) * 48) / 256, x / 1.6 + 0.2); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); return g;
}
// a plain slab hidden inside the roof boards that casts the roof's shadow: the lapped boards themselves throw a jagged one
function shade() {
  const x = HW - 0.05, a = 0.05, b = 0.085, s = new THREE.Shape([[-x, lineY(x) + a], [0, RIDGE + a], [x, lineY(x) + a], [x, lineY(x) + b], [0, RIDGE + b], [-x, lineY(x) + b]].map((p) => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(s, { depth: ZF - ZB - 0.03, bevelEnabled: false }).translate(0, 0, ZB + 0.015);
}
export default {
  id: 'home_noticeboard', label: 'Noticeboard', family: 'Signs and shops', size: [1.6, 2.2, 0.4],
  build() {
    const m = new Model(), dark = wood(TIMBER, { grain: 0.7, edge: 0.7 }), pale = wood(BOARD), red = wood(ROOF, { grain: 0.7 }), back = { tone: 0xffdcc0 }, sheets = M(0xffffff, { tex: papers(), glow: 0.16, side: THREE.DoubleSide, rim: 0.08, offset: -1 }), pin = M(ROOF, { kind: 'gloss', reflect: 0.05, glow: 0.2 });
    // offset: a sheet seen exactly edge-on sinks back, so it cannot speckle through the post in front of it
    const tall = lineY(PX) + 0.03;
    for (const s of [-1, 1]) { m.add(plank(tall, POST, POST, { seed: 3 + s, ends: [1.1, 1] }), dark, { p: [s * PX, tall / 2, 0] }); for (let j = 0; j < 3; j++) m.add(roofBoard(s, j, 3), red, { shadow: false }); }
    m.add(shade(), dark, { ao: false });
    m.add(plank(W + 0.04, 0.13, 0.17, { axis: 'x', seed: 6, col: 2 }), dark, { p: [0, Y0 + H + 0.03, 0] }); // beam
    m.add(plank(W + 0.04, 0.11, 0.18, { axis: 'x', seed: 2, col: 0 }), pale, { p: [0, Y0 - 0.02, 0], tone: 0xffeedd }); // sill; both ends stop well inside the posts
    m.add(new THREE.PlaneGeometry(W, H), M(0xffffff, { tex: cork(), glow: 0.2 }), { p: [0, Y0 + H / 2, CZ] });
    for (let i = 0; i < 3; i++) m.add(plank(W, H / 3, 0.03, { axis: 'x', seed: 8 + i, col: [0, 2, 0][i], bevel: 0 }), pale, { p: [0, Y0 + H * (i + 0.5) / 3, CZ - 0.021], tone: [0xffdcc0, 0xeac6aa, 0xffdcc0][i] }); // three broad boards behind the cork, flush, told apart by shade
    m.add(gable(0.072), pale, { ao: false, tone: 0xf2dccb }); m.add(gable(-0.072), pale, { ao: false, ...back });
    LIST.forEach(([k, x, y, a, off], i) => { const at = [x, Y0 + y - PIN, CZ + off]; m.add(sheet(k, [0.03, 0.045, 0.035, 0.04][i]), sheets, i ? { p: at, r: [0, 0, a], ao: false, shadow: false } : { in: m.node('note', at, m.root, [0, 0, a]), ao: false, shadow: false });
      m.add(lathe([[0.036, 0], [0.036, 0.022], [0.024, 0.036], [0, 0.036]], { seg: 14, fillet: 0, cos: 0.2 }).rotateX(Math.PI / 2), pin, { p: at, ao: false, shadow: false }); });
    return m.done({ ao: 0.42 });
  },
  // the request lifts in a small breeze, twice, then lies still
  animate(g, t) { const n = g.getObjectByName('note'); if (!n) return; const a = t * TAU / 4; n.rotation.x = -0.02 - 0.062 * Math.max(0, Math.sin(a)) ** 2 * (1 + 0.45 * Math.sin(a * 5)); },
  variants: [],
  palette: [{ key: 'roof', label: 'Roof', design: '#dc4331' }, { key: 'timber', label: 'Posts', design: '#8a5230' }, { key: 'board', label: 'Boards', design: '#dea75f' }, { key: 'cork', label: 'Cork', design: '#d09a5c' }],
  hitbox: [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.21, 1.6, 0.21], pos: [s * PX, 0, 0], note: 'post' })),
    { type: 'box', size: [W, 1.45, 0.18], pos: [0, 0.475, 0], note: 'cork, sill and gable' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.32, 0.13, 0.4], pos: [s * 0.57, 1.85, 0], rot: [0, 0, -s * TILT], note: 'roof, stand on it' })),
  ],
  blurb: 'A village noticeboard: two posts, a cork board and a red roof of six broad boards. Four large papers are pinned to it, one asking for a fish. The shingles, the NEWS sign and the small pictures are gone.',
  notes: 'Two posts, a cork board and a plain red roof made of three broad boards on each side. Four papers are pinned up; the one with the fish is a villager\'s request and lifts in the breeze. Posts, board and roof are solid, the papers and the gap under the board are not.',
};
