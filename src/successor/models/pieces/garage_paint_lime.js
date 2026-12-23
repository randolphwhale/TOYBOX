// Garage paint: a short fat open tin, full to the brim, with a long and a short drip over the rim.
// One model for every colour in the Garage: build({ paint, finish }). Two meshes, tin and paint.
import * as K from '../kit.js';
const { V3, THREE, TAU } = K;

// The game's PAINTS (src/systems/garage.js), nudged so each reads as wet paint in this light. lo = its shaded side.
export const PAINTS = {
  lime:      { label: 'Lime Fizz', c: '#c6f21a', lo: '#a2da12' },
  cherry:    { label: 'Cherry Pop', c: '#f0313c', lo: '#c01c36' },
  ocean:     { label: 'Ocean Blue', c: '#2f86fa', lo: '#1f5cd6' },
  grape:     { label: 'Grape Soda', c: '#9a54e6', lo: '#6f34bc' },
  sunburst:  { label: 'Sunburst', c: '#ffb824', lo: '#f08c14' },
  bubblegum: { label: 'Bubblegum', c: '#ff85c0', lo: '#ea5a9e' },
  midnight:  { label: 'Midnight', c: '#36418a', lo: '#222a62' },
  chrome:    { label: 'Mirror Chrome', c: '#8497b4', lo: '#53637f', finish: 'chrome' },
  galaxy:    { label: 'Galaxy Swirl', c: '#5a35c4', lo: '#a03cc0', finish: 'galaxy' },
  gold:      { label: 'Solid Gold', c: '#f4bd2c', lo: '#d08a14', finish: 'gold' },
  pearl:     { label: 'Pearl Shimmer', c: '#fbf3ff', lo: '#e3c4ec', finish: 'pearl' },
};
const pick = ({ paint = 'lime', finish } = {}) => { const P = PAINTS[paint] || { c: paint, lo: '#' + new THREE.Color(paint).multiplyScalar(0.62).getHexString() }; return finish ? { ...P, finish } : P; };

const SEG = 16, FLOAT = 0.2;
// the tin's outline, [radius, height, normal out, normal up]
const FOOT = [0.366, 0, 0.6, -0.8], BAND0 = [0.39, 0.07, 1, -0.06], BAND1 = [0.39, 0.27, 1, 0], NECK = [0.39, 0.52, 1, 0];
const RIM = [[0.39, 0.52, 0.5, -0.86], [0.436, 0.562, 1, 0], [0.412, 0.622, 0.55, 0.83], [0.35, 0.618, -0.35, 0.94]];
const LEVEL = 0.616;
// drips lie over the middle of one side of the tin each
const DRIP_AT = [1, 15];

class Mesh3 { // positions, normals and colours written by hand, so every form is lit as one clean roll
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.col = new THREE.Color(); }
  v(p, n, hex) { n.normalize(); this.col.set(hex); this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(this.col.r, this.col.g, this.col.b); return this.p.length / 3 - 1; }
  ring([r, y, no, nu], hex) { return Array.from({ length: SEG }, (_, i) => { const a = i / SEG * TAU, s = Math.sin(a), c = Math.cos(a); return this.v(V3(s * r, y, c * r), V3(s * no, nu, c * no), hex); }); }
  wall(a, b) { for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG; this.i.push(a[i], a[j], b[j], a[i], b[j], b[i]); } } // a below b
  geo() { const g = new THREE.BufferGeometry(), F = (a) => new THREE.Float32BufferAttribute(a, 3); g.setAttribute('position', F(this.p)); g.setAttribute('normal', F(this.n)); g.setAttribute('color', F(this.c)); g.setIndex(this.i); return g; }
}

function tinGeo() {
  const m = new Mesh3(), W = '#ffffff', LOW = '#c3cad6';
  const base = m.ring([FOOT[0], 0, 0, -1], LOW); for (let i = 1; i < SEG - 1; i++) m.i.push(base[0], base[i + 1], base[i]);
  m.wall(m.ring(FOOT, LOW), m.ring(BAND0, W)); m.wall(m.ring(BAND1, W), m.ring(NECK, '#d3d9e3'));
  const R = RIM.map((q, i) => m.ring(q, i ? W : LOW)); for (let i = 0; i < 3; i++) m.wall(R[i], R[i + 1]);
  return m.geo();
}

// a drip: five points across, laid along the tin's outline. Rows are [radius, height, half width, thickness, normal out, normal up, sag]
// (sag: how far the middle hangs below the edges, which rounds the end)
const OVER = [[0.338, 0.6175, 0.112, 0, 0, 1, 0], [0.412, 0.622, 0.108, 0.022, 0.55, 0.83, 0], [0.436, 0.562, 0.1, 0.03, 1, 0.05, 0]];
const DRIPS = [
  [...OVER, [0.39, 0.47, 0.084, 0.05, 1, 0, 0], [0.39, 0.36, 0.1, 0.06, 1, 0, 0], [0.39, 0.285, 0.09, -0.006, 1, 0, 0.05]],
  [...OVER, [0.39, 0.475, 0.1, 0.06, 1, 0, 0], [0.39, 0.4, 0.09, -0.006, 1, 0, 0.05]],
];
const ACROSS = [-1, -0.62, 0, 0.62, 1], BULGE = [0, 0.74, 1, 0.74, 0], HANG = [1, 0.2, 0, 0.2, 1], SINK = -0.004;
function paintGeo(P) {
  const m = new Mesh3();
  m.wall(m.ring(BAND0, P.lo), m.ring(BAND1, P.c));
  const edge = m.ring([RIM[3][0] + 0.004, LEVEL, 0.3, 1], P.c), mid = m.v(V3(0, LEVEL + 0.006, 0), V3(0, 1, 0), P.c); for (let i = 0; i < SEG; i++) m.i.push(edge[i], edge[(i + 1) % SEG], mid);
  DRIPS.forEach((rows, d) => {
    const a = (DRIP_AT[d] + 0.5) / SEG * TAU, D = new Mesh3(); let last = null;
    rows.forEach(([r, y, w, h, no, nu, sag], j) => {
      const l = Math.hypot(no, nu), row = ACROSS.map((x, k) => { const q = a + x * w / r, t = h < 0 ? h : SINK + (h - SINK) * BULGE[k], R = r + t * no / l; return D.v(V3(Math.sin(q) * R, y + t * nu / l + sag * HANG[k], Math.cos(q) * R), V3(0, 1, 0), j > 2 && k % 4 === 0 ? P.lo : P.c); });
      if (last) for (let k = 0; k < 4; k++) k < 2 ? D.i.push(row[k], row[k + 1], last[k], row[k + 1], last[k + 1], last[k]) : D.i.push(row[k], row[k + 1], last[k + 1], row[k], last[k + 1], last[k]);
      last = row;
    });
    const g = D.geo(); g.computeVertexNormals(); const n = g.attributes.normal; for (let k = 0; k < 5; k++) n.setXYZ(k, 0, 1, 0); // melts into the pool
    const b = m.p.length / 3; m.p.push(...D.p); m.c.push(...D.c); m.n.push(...n.array); m.i.push(...D.i.map((i) => i + b));
  });
  return m.geo();
}

const tinMat = () => K.mat('#d2dae6', { finish: 'metal', env: 0.4, spec: 0.4, sharp: 30, vertexColors: true });
const FINISH = { chrome: { finish: 'metal', env: 0.75, spec: 0.8 }, gold: { finish: 'metal', env: 0.3, spec: 0.7 }, pearl: { finish: 'gloss', rim: 0.25, env: 0.12 } };
// a little glow keeps the shaded side from going muddy
const paintMat = (P) => K.mat('#ffffff', { vertexColors: true, emissive: P.lo, glow: 0.16, ...(FINISH[P.finish] || { finish: 'gloss', env: 0.06, spec: 0.55, sharp: 34 }) });

function build(opts = {}) {
  const P = pick(opts), M = new K.Model('garage_paint'); M.joint('spin', null, [0, FLOAT, 0]);
  M.add(tinGeo(), tinMat(), 'spin', { name: 'tin' }); M.add(paintGeo(P), paintMat(P), 'spin', { name: 'paint' });
  return M.bake();
}
function animate(g, t) { const J = g.userData.model.rest(); J.spin.rotation.y = t * 1.6; J.spin.position.y += Math.sin(t * 2.4) * 0.04; }

// ---------- view 1: four other colours side by side
const ROW = ['cherry', 'ocean', 'sunburst', 'grape'];
function buildRow() { const g = new THREE.Group(); ROW.forEach((paint, i) => { const q = build({ paint }); q.position.x = (i - 1.5) * 1.1; g.add(q); }); return g; }
function animateRow(g, t) { g.children.forEach((q) => animate(q, t)); }

export default {
  id: 'garage_paint_lime', label: 'Lime Paint', family: 'Garage', old: 'garage_paint_lime',
  blurb: 'A short, fat paint tin, full to the brim with lime paint that is running over the rim.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.55, 0.9], sensor: true, note: 'collect it by touching it' }],
  variants: ['lime', 'cherry', 'ocean', 'sunburst', 'bubblegum', 'midnight', 'chrome', 'galaxy', 'gold', 'pearl', 'grape'].map((k) => ({ label: PAINTS[k].label, opts: { paint: k } })),
  views: [{ label: 'In the field' }, { label: 'Other colours', build: buildRow, animate: animateRow, hitbox: [] }],
  notes: 'build({ paint, finish }) covers all 11 garage_paint_<key> pieces: paint is a PAINTS key or any colour, finish is chrome, gold, galaxy or pearl. Joint "spin" is the node the pickup code turns; meshes "tin" and "paint". Lime is yellower than the game\'s #7ad83a so that it stands off the grass.',
};
