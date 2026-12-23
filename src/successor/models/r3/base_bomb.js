// Bomb: two cast-iron halves that meet in a raised ridge, a turned shoulder, a machined steel neck with an open mouth, and a fuse of
// real three-strand cord whose end is dipped in yellow striking wax. Lit, the wax is gone and the cord burns down to the neck.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const BOMB_R = 0.32, FUSE_S = 3, BLAST_R = 3.2, BLAST_S = 1.15;
const R = BOMB_R;

// ---------- colours: four main ones, every shade listed beside its own
const IRON = '#191d3a', IRON_LIT = '#2d3768', IRON_EDGE = '#6474c0', IRON_DEEP = '#101128', IRON_VIOLET = '#22143f', IRON_PIT = '#0a081a';
const STEEL = '#a9bcd6', STEEL_LIT = '#eef6ff', STEEL_DEEP = '#5a6796', STEEL_LINE = '#454d7c', STEEL_PIT = '#231f45';
const CORD = '#eab068', CORD_LIT = '#ffe0a4', CORD_DEEP = '#a4582c', CHAR = '#3a2030';
const WAX = '#ffd23f', WAX_LIT = '#fff3a0', WAX_DEEP = '#fbb526';
const GROUND = '#4fc552'; // what the iron mirrors along its lower rim. The game may set it to the colour underfoot

// ---------- one painted texture, 128 x 256. Everything wraps round in u; the rows are listed here
const TW = 128, TH = 256, ROW = { iron: [0, 112], seam: [116, 136], boss: [140, 152], steel: [157, 184], pit: [188, 196], cord: [200, 232], wax: [236, 243], char: [247, 254] };
const row = (k, t) => 1 - mix(ROW[k][0], ROW[k][1], t) / TH;
function paintBomb(g) {
  const r = K.rng(5), bar = (y, h, c) => { g.fillStyle = c; g.fillRect(0, y, TW, h); };
  const ramp = (y0, y1, stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, y0, TW, y1 - y0); };
  bar(0, TH, IRON);
  // iron: row 0 is the top of the ball, 112 the bottom. Lit crown, deep violet belly
  ramp(0, 114, [[0, IRON], [0.24, IRON_LIT], [0.5, IRON], [0.84, IRON_DEEP], [1, IRON_VIOLET]]);
  for (let i = 0; i < 24; i++) { // broad soft marks left by the sand mould, lying round the ball
    const y = 14 + r() * 92, x = r() * TW, l = 26 + r() * 40, w = 1 + r() * 1.4, c = r() < 0.5 ? IRON_LIT : IRON_DEEP;
    for (const o of [-TW, 0, TW]) K.oval(g, x + o, y, l / 2, w, K.hex(c, 0.16));
  }
  ramp(14, 27, [[0, K.hex(IRON_VIOLET, 0.95)], [0.35, K.hex(IRON_VIOLET, 0.8)], [1, K.hex(IRON_VIOLET, 0)]]); // tucked under the shoulder
  // the ridge where the two halves of the casting meet: lit edges, and the joint itself as a dark line down the middle
  ramp(113, 139, [[0, IRON_PIT], [0.12, IRON_VIOLET], [0.2, IRON_LIT], [0.27, IRON_EDGE], [0.31, IRON_LIT], [0.46, IRON_LIT], [0.475, IRON_PIT], [0.525, IRON_PIT], [0.54, IRON_LIT], [0.69, IRON_LIT], [0.73, IRON_EDGE], [0.8, IRON_LIT], [0.88, IRON_VIOLET], [1, IRON_PIT]]);
  // shoulder: the same iron, turned bright on its edge
  ramp(139, 154, [[0, IRON_VIOLET], [0.3, IRON], [0.5, IRON_LIT], [0.6, IRON_EDGE], [0.7, IRON_LIT], [0.86, IRON_DEEP], [1, IRON_PIT]]);
  // steel: from the foot of the neck up to the lip
  ramp(154, 186, [[0, STEEL_DEEP], [0.12, STEEL_DEEP], [0.3, STEEL], [0.46, STEEL_DEEP], [0.5, STEEL_LINE], [0.55, STEEL], [0.62, STEEL_LIT], [0.8, STEEL], [0.87, STEEL_LIT], [1, STEEL_LIT]]);
  ramp(186, 198, [[0, STEEL_DEEP], [0.25, STEEL_LINE], [0.7, STEEL_PIT], [1, STEEL_PIT]]);
  // cord: three strands side by side (the twist is in the mesh), each with fibres running across it
  const strands = (y0, y1, deep, mid, lit) => { for (let x = 0; x < TW; x++) { const k = 0.5 - 0.5 * Math.cos(x / TW * 3 * TAU), c = new THREE.Color(deep).lerp(new THREE.Color(mid), sstep(0.03, 0.3, k)).lerp(new THREE.Color(lit), sstep(0.5, 0.95, k) * 0.9); g.fillStyle = '#' + c.getHexString(); g.fillRect(x, y0, 1, y1 - y0); } };
  strands(198, 234, CORD_DEEP, CORD, CORD_LIT);
  g.save(); g.beginPath(); g.rect(0, 198, TW, 36); g.clip();
  for (let s = 0; s < 3; s++) for (let i = -1; i < 7; i++) { const x = (s + 0.5) * TW / 3, y = 200 + i * 6; K.line(g, [[x - 14, y - 3], [x + 14, y + 4]], K.hex(CORD_DEEP, 0.3), 1); }
  ramp(198, 212, [[0, K.hex(CHAR, 0.9)], [0.25, K.hex(CORD_DEEP, 0.75)], [1, K.hex(CORD_DEEP, 0)]]); g.restore(); // in the shade of the mouth
  ramp(234, 245, [[0, WAX_DEEP], [0.22, WAX_DEEP], [0.42, WAX], [0.6, WAX], [0.8, WAX_LIT], [1, WAX_LIT]]); strands(245, 256, '#140b18', CHAR, '#6a3a3c');
}
let TEX = null; const tex = () => TEX ??= K.paint(TW, TH, paintBomb);

// ---------- the light on it. One material; `fin` says what each part is made of: x iron, y steel
const FRAG = `{
  vec3 bN = normalize(normal), bV = normalize(vViewPosition), bW = inverseTransformDirection(bN, viewMatrix), bR = inverseTransformDirection(reflect(-bV, bN), viewMatrix);
  float bF = 1.0 - clamp(dot(bN, bV), 0.0, 1.0); vec3 bL = vec3(0.4, 0.8, 0.45); float bK = 1.0;
  #if NUM_DIR_LIGHTS > 0
    bL = directionalLights[0].direction; bK = clamp(dot(directionalLights[0].color, vec3(0.42)), 0.0, 1.0);
  #endif
  float bD = dot(bN, bL);
  // iron: shade turns to violet, the sky lies on the upper rim, the ground on the lower one
  vec3 iron = outgoingLight + vec3(0.030, 0.010, 0.075) * (1.0 - smoothstep(-0.45, 0.35, bD)) * (0.4 + 0.6 * bK);
  iron += vec3(0.13, 0.21, 0.46) * smoothstep(0.45, 0.95, bF) * smoothstep(-0.05, 0.55, bW.y) * (0.25 + 0.75 * bK);
  float low = smoothstep(0.34, 0.58, bF) * (1.0 - smoothstep(0.60, 0.80, bF)) * smoothstep(-0.25, -0.65, bW.y);
  iron += mix(uGround, vec3(0.16, 0.24, 0.75), 0.55) * (0.2 + 0.8 * bK) * low * 0.34;
  if (vFin.x < 0.95) iron *= mix(0.5, 1.0, smoothstep(-0.75, 0.25, bW.y));
  // hot iron: black to crimson to orange to white. The glow climbs from the belly, and the joint in the ridge glows first
  float ht = uHeat * (1.16 - 0.36 * bF) - (vUp + 0.25) * 0.42 * (1.0 - smoothstep(0.9, 1.1, uHeat)) * min(1.0, uHeat * 3.0) - (1.0 - step(0.95, vFin.x)) * 0.16 * smoothstep(0.004, 0.03, diffuseColor.b) * uHeat; vec3 fire = mix(vec3(0.30, 0.004, 0.030), vec3(0.80, 0.022, 0.022), smoothstep(0.15, 0.55, ht));
  fire = mix(fire, vec3(1.0, 0.20, 0.012), smoothstep(0.50, 0.92, ht)); fire = mix(fire, vec3(1.0, 0.80, 0.30), smoothstep(0.98, 1.22, ht));
  iron = mix(iron, fire * (0.80 + 0.28 * smoothstep(-0.6, 0.6, bD)) + iron * 0.35, smoothstep(0.02, 0.50, ht));
  // the window: a bent four-cornered light with one bar across it
  vec3 bH = normalize(bL + bV), bT = normalize(cross(vec3(0.0, 1.0, 0.0), bH)), bB = cross(bH, bT);
  vec2 q = vec2(dot(bN, bT), dot(bN, bB)) ; q = mat2(0.94, -0.34, 0.34, 0.94) * q; q.y += q.x * q.x * 0.9; q.x *= 1.0 - q.y * 0.9;
  vec2 e = abs(q) - vec2(0.150, 0.125) + 0.045; float w = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.045;
  float ball = step(0.95, vFin.x), win = ball * (1.0 - smoothstep(-0.012, 0.012, w)) * smoothstep(0.008, 0.02, abs(q.x + 0.045)) * step(0.0, dot(bN, bH));
  float halo = ball * (1.0 - smoothstep(0.0, 0.30, w)) * 0.10;
  iron += (win * vec3(0.93, 0.97, 1.0) * 0.86 + halo * vec3(0.45, 0.6, 1.0)) * bK;
  // steel: a hard horizon, a bright sky, and one tall streak on the lit side
  float hz = smoothstep(-0.06, 0.02, bR.y); vec3 refl = mix(vec3(0.20, 0.20, 0.42), mix(vec3(0.95, 0.98, 1.0), vec3(0.36, 0.55, 0.86), smoothstep(0.05, 0.85, bR.y)), hz);
  vec3 steel = mix(outgoingLight, refl * (0.35 + 0.65 * bK) * (0.2 + diffuseColor.rgb) * 0.95, 0.5) * 0.86;
  vec2 hx = normalize(inverseTransformDirection(bH, viewMatrix).xz + 1e-4), nx = normalize(bW.xz + 1e-4); steel += vec3(0.38) * smoothstep(0.90, 0.985, dot(hx, nx)) * (1.0 - smoothstep(0.75, 0.95, abs(bW.y))) * bK;
  outgoingLight = mix(mix(outgoingLight, iron, max(vFin.x, 0.0)), steel, vFin.y); if (abs(vFin.x) + vFin.y < 0.01) outgoingLight = mix(outgoingLight, diffuseColor.rgb * (0.3 + 0.7 * bK), 0.4);
  outgoingLight = mix(outgoingLight, diffuseColor.rgb * (0.55 + 0.45 * bK) * 1.12, max(-vFin.x, 0.0) * 0.75);
}
#include <opaque_fragment>`;
function bombMat() {
  const m = K.mat('#ffffff', { finish: 'gloss', map: tex(), rim: 0, spec: 0, env: 0, unique: true }), u = { uHeat: { value: 0 }, uGround: { value: new THREE.Color(GROUND) } };
  m.userData.bomb = u; m.shadowSide = THREE.FrontSide;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec2 fin; varying vec2 vFin; varying float vUp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = fin; vUp = position.y / 0.32;');
    s.fragmentShader = 'varying vec2 vFin; varying float vUp; uniform float uHeat; uniform vec3 uGround;\n' + s.fragmentShader.replace('#include <opaque_fragment>', FRAG);
  };
  m.customProgramCacheKey = () => 'base_bomb'; return m;
}

// ---------- the turned body: strips of [radius, height, normal r, normal y, texture v]. Neighbouring strips share an edge but not a normal, so edges stay crisp
class Mesh3 {
  constructor() { this.P = []; this.N = []; this.T = []; this.F = []; this.I = []; }
  strip(L, seg, fin, a0 = 0, a1 = TAU) {
    const b = this.P.length / 3, w = seg + 1;
    for (const [r, y, nr, ny, v] of L) for (let i = 0; i <= seg; i++) { const a = a1 - a0 < TAU ? mix(a0, a1, i / seg) : (i % seg) / seg * TAU, s = Math.sin(a), c = Math.cos(a); this.P.push(r * s, y, r * c); this.N.push(nr * s, ny, nr * c); this.T.push(i / seg, v); this.F.push(...fin); }
    for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < seg; i++) { const a = b + j * w + i, d = a + w; if (L[j][0] > 1e-5) this.I.push(a, d, a + 1); if (L[j + 1][0] > 1e-5) this.I.push(a + 1, d, d + 1); }
  }
  // straight walls through [radius, height] points, top to bottom; k = texture rows. lean: how much of the neighbour's direction a corner takes
  wall(pts, k, seg, fin, t0 = 0, t1 = 1, ...span) {
    let len = 0; const d = [0]; for (let i = 1; i < pts.length; i++) d.push(len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], m = Math.hypot(b[0] - a[0], b[1] - a[1]), nr = -(b[1] - a[1]) / m, ny = (b[0] - a[0]) / m, v = (q) => row(k, mix(t0, t1, q / len)); this.strip([[...a, nr, ny, v(d[i - 1])], [...b, nr, ny, v(d[i])]], seg, fin, ...span); }
  }
  geo() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.P, 3)); g.setAttribute('normal', new F(this.N, 3)); g.setAttribute('uv', new F(this.T, 2)); g.setAttribute('fin', new F(this.F, 2)); g.setIndex(this.I); return g; }
}
const IRON_F = [1, 0], TRIM_F = [0.9, 0], STEEL_F = [0, 1], CORD_F = [0, 0];
const arc = (a, b, n, r = R) => Array.from({ length: n + 1 }, (_, i) => { const p = mix(a, b, i / n); return [Math.sin(p) * r, Math.cos(p) * r, Math.sin(p), Math.cos(p), row('iron', p / Math.PI)]; });
const SEG = 30, NSEG = 20;
const NECK_TOP = 0.4, NECK_R = 0.134, SEAM = 0.95; // SEAM: which way the ridge faces
function bodyGeo() {
  const m = new Mesh3(); m.strip(arc(0.5, Math.PI, 12), SEG, IRON_F);
  // shoulder: a turned step the neck is set into
  m.wall([[0.108, 0.298], [0.142, 0.306], [0.158, 0.306], [0.168, 0.297], [0.18, 0.258]], 'boss', 28, TRIM_F, 1, 0);
  // neck: floor of the mouth and bore, then lip, bevel, rim, bevel, throat
  m.wall([[0.0001, 0.345], [0.09, 0.345], [0.09, 0.39]], 'pit', NSEG, STEEL_F, 1, 0.1);
  m.wall([[0.09, 0.39], [0.099, NECK_TOP], [0.123, NECK_TOP], [NECK_R, 0.389], [NECK_R, 0.366], [0.124, 0.355], [0.112, 0.351], [0.119, 0.296]], 'steel', NSEG, STEEL_F, 1, 0);
  // ridge: a flat-topped hoop with narrow bevels, stood on edge
  const s = new Mesh3(), h = 0.030, o = R + 0.012, b = 0.008; s.wall([[R - 0.004, h + 0.002], [o - b, h], [o, h - b], [o, b - h], [o - b, -h], [R - 0.004, -h - 0.002]], 'seam', 26, TRIM_F, 0, 1, 0.525, TAU - 0.525); // stops inside the shoulder
  const g = s.geo().rotateX(-Math.PI / 2).rotateY(SEAM + Math.PI / 2), n = m.P.length / 3, A = g.attributes; m.P.push(...A.position.array); m.N.push(...A.normal.array); m.T.push(...A.uv.array); m.F.push(...A.fin.array); for (const i of g.index.array) m.I.push(n + i);
  return m.geo();
}

// ---------- the fuse: three strands laid together. Nine points round, two on each strand and one in each groove, and the whole ring turns as it climbs, so the twist is real.
// Every ring knows its place along the cord; burning only moves the rings past the burnt end back onto it
const LINE = new THREE.CatmullRomCurve3([V3(0.004, 0.33, 0), V3(-0.012, 0.43, 0), V3(0.022, 0.492, 0), V3(0.088, 0.512, 0), V3(0.15, 0.484, 0), V3(0.205, 0.488, 0)], false, 'centripetal');
const LEN = LINE.getLength(), NR = 9, CR = 15, HEAD = 4, FROM = 0.37, TURNS = 1.6; // rings of cord, rings of the end, how much is left at the bang
// the end, as [along in metres, radius, depth of the grooves, texture row 0..1]: dipped and flared, or burnt to a stub
const DIPPED = [[0, 0.043, 0.06, 0], [0.008, 0.054, 0.05, 0.2], [0.042, 0.054, 0.07, 0.6], [0.064, 0.030, 0.10, 1]], BURNT = [[0, 0.035, 0.13, 0], [0.006, 0.033, 0.2, 0.2], [0.02, 0.024, 0.25, 0.7], [0.032, 0.008, 0.3, 1]];
const cordR = (v) => mix(0.043, 0.035, v);
const fp = V3(), ft = V3(), fs = V3(), fn = V3(), fz = V3(0, 0, 1), fq = V3();
function layFuse(g, cut, lit) {
  const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, end = lit ? BURNT : DIPPED; let i = 0;
  const ringAt = (v, off, r, deep, tv, slope) => {
    LINE.getPointAt(clamp(v, 0, 1), fp); LINE.getTangentAt(clamp(v, 0, 1), ft); fp.addScaledVector(ft, off); fs.copy(fz); fn.crossVectors(ft, fs).normalize();
    const tw = (v + off / LEN) * TURNS * TAU;
    for (let k = 0; k <= NR; k++) { const a = (k % NR) / NR * TAU + tw, q = r * (k % 3 ? 1 : 1 - deep * 1.6); fq.copy(fs).multiplyScalar(Math.cos(a)).addScaledVector(fn, Math.sin(a)); P.setXYZ(i, fp.x + fq.x * q, fp.y + fq.y * q, fp.z + fq.z * q); fq.addScaledVector(ft, slope).normalize(); N.setXYZ(i, fq.x, fq.y, fq.z); T.setXY(i, k / NR, tv); i++; }
  };
  for (let j = 0; j < CR; j++) { const v = Math.min(j / (CR - 1), cut); ringAt(v, 0, cordR(v), 0.13, row('cord', v), 0); }
  const kind = lit ? 'char' : 'wax'; end.forEach(([o, r, d, t], j) => ringAt(cut, o, r, d, row(kind, mix(0.1, 0.9, t)), [-0.5, 0.1, 0.6, 2.5][j]));
  P.needsUpdate = N.needsUpdate = T.needsUpdate = true; const last = end[3][0]; LINE.getPointAt(cut, fp); LINE.getTangentAt(cut, ft); return fp.addScaledVector(ft, last * 0.7);
}
function fuseGeo() {
  const rings = CR + HEAD, n = rings * (NR + 1), g = new THREE.BufferGeometry(), I = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('fin', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  for (let j = 0; j < rings - 1; j++) for (let k = 0; k < NR; k++) { const a = j * (NR + 1) + k, b = a + NR + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const e = (rings - 1) * (NR + 1); for (let k = 1; k < NR - 1; k++) I.push(e, e + k, e + k + 1); g.setIndex(I); for (let i = CR * (NR + 1); i < n; i++) g.attributes.fin.setX(i, -1); layFuse(g, 1, false); g.computeBoundingSphere(); g.boundingBox = new THREE.Box3(V3(-0.06, 0.33, -0.05), V3(0.27, 0.56, 0.05)); return g;
}

// ---------- the flame: one leaning, two-tongued shape with a hot heart, and five sparks thrown from it. One draw
function flameGeo() {
  const P = [], N = [], S = [], I = [], prof = [[0, -0.034], [0.034, -0.026], [0.05, 0.0], [0.049, 0.026], [0.037, 0.056], [0.021, 0.088], [0.008, 0.116], [0, 0.13]], seg = 10;
  prof.forEach(([r, y], j) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU, lean = 0.10 * Math.pow(clamp(y / 0.13, 0, 1), 1.6); P.push(Math.sin(a) * r - lean * 0.22 , y, Math.cos(a) * r); const p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(prof.length - 1, j + 1)], n = V3(p1[1] - p0[1], -(p1[0] - p0[0]), 0).normalize(); N.push(Math.sin(a) * n.x, n.y, Math.cos(a) * n.x); S.push(0, 0, 0, -1); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg; if (j) I.push(a, b, c); if (j < prof.length - 2) I.push(b, d, c); }
  const r = K.rng(4); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + r(), d = V3(Math.sin(a), 0.75 + r() * 0.7, Math.cos(a)).normalize(), sd = V3(Math.cos(a), 0, -Math.sin(a)), up = d.clone().cross(sd), b = P.length / 3; for (const [q, m] of [[d, 0.030], [sd, 0.013], [up, 0.013], [sd, -0.013], [up, -0.013], [d, -0.026]]) { P.push(q.x * m, q.y * m, q.z * m); N.push(d.x, d.y, d.z); S.push(d.x, d.y, d.z, k / 5); } for (let i = 0; i < 4; i++) I.push(b, b + 1 + i, b + 1 + (i + 1) % 4, b + 5, b + 1 + (i + 1) % 4, b + 1 + i); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('spark', new F(S, 4)); g.setIndex(I); return g;
}
function flameMat() {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), u = { uT: { value: 0 } }; m.userData.u = u;
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = u.uT;
    s.vertexShader = 'attribute vec4 spark; uniform float uT; varying float vHot; varying vec3 vNv; varying vec3 vPv; varying float vY;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; vHot = -1.0; vY = position.y;
      if (spark.w >= 0.0) { float a = fract(uT * 2.3 + spark.w); vHot = a; transformed = position * (1.0 - a * a) * smoothstep(0.0, 0.12, a) + spark.xyz * (0.03 + 0.17 * a) + vec3(0.0, 0.02 - 0.14 * a * a, 0.0); }
      else { float h = clamp(position.y / 0.13, 0.0, 1.0); transformed.x += h * h * 0.035 * sin(uT * 15.0 - position.y * 22.0); transformed.z += h * h * 0.03 * cos(uT * 12.0 - position.y * 20.0); }
      vNv = normalize(normalMatrix * normal); vPv = (modelViewMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = 'varying float vHot; varying vec3 vNv; varying vec3 vPv; varying float vY;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      float f = abs(dot(normalize(vNv), normalize(vPv))) - smoothstep(0.0, 0.13, vY) * 0.42; vec3 cR = vec3(1.0, 0.20, 0.02), cO = vec3(1.0, 0.50, 0.03), cY = vec3(1.0, 0.80, 0.16), cW = vec3(1.0, 0.98, 0.78);
      outgoingLight = vHot >= 0.0 ? mix(cY, cR, smoothstep(0.2, 0.9, vHot)) : mix(mix(mix(cR, cO, smoothstep(0.05, 0.34, f)), cY, smoothstep(0.50, 0.57, f)), cW, smoothstep(0.76, 0.83, f));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'base_bomb_flame'; return m;
}

// joints: seat > swell (at the floor) > spin (centre of the ball, the one the game rolls) > flame (rides the burning end)
const GEO = {};
function bombModel(M = new K.Model('bomb'), parent = null, base = [0, 0, 0]) {
  M.joint('seat', parent, base); M.joint('swell', 'seat'); M.joint('spin', 'swell', [0, R, 0]); M.joint('flame', 'spin', [0.24, 0.49, 0]);
  const m = bombMat(); M.add(GEO.body ??= bodyGeo(), m, 'spin', { name: 'bombBody', receive: false }); const fuse = M.add(fuseGeo(), m, 'spin', { name: 'bombFuse', receive: false }); fuse.frustumCulled = false;
  const fm = flameMat(), flame = M.add(GEO.flame ??= flameGeo(), fm, 'flame', { name: 'bombFlame', shadow: false, receive: false }); flame.visible = false;
  M.root.userData.bomb = { heat: m.userData.bomb.uHeat, ground: m.userData.bomb.uGround, fuse: fuse.geometry, flame, time: fm.userData.u.uT, cut: 1, lit: false }; return M;
}

// ---------- the calls the game needs
// setFuse(group, k, t): k = time left / 3 s, from 1 to 0; null = not lit. t (seconds) only moves the flame
export function setFuse(g, k, t = 0) {
  const B = g.userData.bomb, J = g.userData.model.J, on = k !== null, s = on ? (1 - clamp(k, 0, 1)) * FUSE_S : 0, left = FUSE_S - s;
  const cut = on ? mix(1, FROM, s / FUSE_S) : 1; if (cut !== B.cut || on !== B.lit) { J.flame.position.copy(layFuse(B.fuse, cut, on)); B.cut = cut; B.lit = on; }
  const beat = on ? Math.pow(0.5 - 0.5 * Math.cos(TAU * (s + 0.5 * s * s)), 1.5) : 0; // one beat a second at first, four at the end
  const last = on ? sstep(0.16, 0.02, left) : 0, u = s / FUSE_S;                       // the held breath: it draws in and goes white-hot
  B.heat.value = Math.max(beat * mix(0.5, 0.95, u), u * u * 0.35) * (1 - last) + last * 1.1;
  const w = beat * mix(0.03, 0.085, u); J.swell.scale.set(1 + w * (1 - last) - 0.1 * last, 1 + w * 0.8 * (1 - last) - 0.16 * last, 1 + w * (1 - last) - 0.1 * last);
  B.flame.visible = on; B.time.value = t; const f = mix(1, 1.35, u) * (on ? sstep(-0.02, 0.12, s) : 1); J.flame.scale.set(f * (1 + 0.06 * Math.sin(t * 23)), f * (1 + 0.13 * Math.sin(t * 17 + 2)), f * (1 + 0.06 * Math.sin(t * 23)));
}
// settle(group): call after turning `spin` on the floor. Lifts the ball while the neck passes underneath
const d = V3();
export function settle(g, floor = true) { const { spin } = g.userData.model.J; d.set(0, 1, 0).applyQuaternion(spin.quaternion); spin.position.y = R + (floor ? Math.max(0, -d.y * 0.389 + Math.sqrt(Math.max(0, 1 - d.y * d.y)) * NECK_R - R, -d.y * NECK_TOP + Math.sqrt(Math.max(0, 1 - d.y * d.y)) * 0.123 - R) : 0); }

// ---------- the blast, in metres: a white-hot heart, a shell of billowing puffs that cool from their crests inward, eight spikes and a ring on the floor
const LOBES = (() => { const L = [], r = K.rng(21); for (let i = 0; i < 13; i++) { const y = 1 - 2 * (i + 0.5) / 13, a = i * 2.39996 + r() * 0.5, q = Math.sqrt(1 - y * y), k = 0.60 + r() * 0.04; L.push([V3(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(k), 0.40 + r() * 0.09]); } return L; })();
function puffGeo() { // a ball pushed out to the surface of thirteen smaller ones: real creases between round lobes
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, n = g.attributes.normal, C = [], v = V3(), h = V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let best = 0, bn = v.clone(), second = 0;
    for (const [c, r] of LOBES) { const b = v.dot(c), q = r * r - c.lengthSq() + b * b; if (q <= 0) continue; const t = b + Math.sqrt(q); if (t > best) { second = best; best = t; bn.copy(v).multiplyScalar(t).sub(c).normalize(); } else if (t > second) second = t; }
    h.copy(v).multiplyScalar(best || 0.8); p.setXYZ(i, h.x, h.y, h.z); bn.lerp(v, 0.22).normalize(); n.setXYZ(i, bn.x, bn.y, bn.z); C.push(clamp((best - 0.86) / 0.17, 0, 1));
  }
  g.setAttribute('crest', new THREE.Float32BufferAttribute(C, 1)); g.deleteAttribute('uv'); g.computeBoundingSphere(); return g;
}
//             x     y     z     r    late
const PUFF = [[0, 1.15, 0, 1.75, -0.16], ...[0, 1, 2, 3, 4].map((i) => { const a = i / 5 * TAU + 0.45, r = [1.22, 1.02, 1.3, 1.08, 1.15][i]; return [Math.sin(a) * (3.1 - r), r * 0.8, Math.cos(a) * (3.1 - r), r, i * 0.018]; }), ...[0, 1, 2].map((i) => { const a = i / 3 * TAU + 1.1, r = [1.12, 0.92, 1.0][i]; return [Math.sin(a) * 1.05, 2.2 + i * 0.12, Math.cos(a) * 1.05, r, 0.03 + i * 0.02]; })];
function puffMat() {
  const m = K.mat('#ffffff', { finish: 'rubber', rim: 0, spec: 0, env: 0, unique: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float crest; attribute float age; varying float vCrest; varying float vAge;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrest = crest; vAge = age;');
    s.fragmentShader = 'varying float vCrest; varying float vAge;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 pN = inverseTransformDirection(normalize(normal), viewMatrix); float h = vAge + (vCrest - 0.55) * 0.20 * smoothstep(0.05, 0.6, vAge) + pN.y * 0.24 * smoothstep(0.0, 0.4, vAge) + pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0) * mix(0.42, 0.14, smoothstep(0.0, 0.4, vAge));
      vec3 c = mix(vec3(1.0, 0.97, 0.72), vec3(1.0, 0.74, 0.10), smoothstep(0.02, 0.24, h)); c = mix(c, vec3(1.0, 0.34, 0.03), smoothstep(0.26, 0.48, h)); c = mix(c, vec3(0.52, 0.09, 0.14), smoothstep(0.55, 0.68, h));
      vec3 smoke = mix(vec3(0.095, 0.055, 0.19), vec3(0.36, 0.28, 0.48), smoothstep(-0.55, 0.75, pN.y + (vCrest - 0.5) * 0.5)) * clamp(outgoingLight * 0.9 + 0.25, 0.0, 1.15);
      outgoingLight = mix(c, smoke, smoothstep(0.68, 0.80, h)); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'base_bomb_puff'; return m;
}
function ringGeo() { // the ring is a low wedge; the spikes are long four-sided darts. `part` is 0 for the ring, 1 for a spike
  const P = [], C = [], K1 = [], I = [], n = 48, put = (x, y, z, c, k) => { P.push(x, y, z); C.push(...new THREE.Color(c).toArray()); K1.push(k); return P.length / 3 - 1; };
  for (let i = 0; i < n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a); put(s, 0, c, '#ff9a1e', 0); put(s * 0.93, 1, c * 0.93, '#ffe98a', 0); put(s * 0.78, 0, c * 0.78, '#ff6a14', 0); }
  for (let i = 0; i < n; i++) { const a = i * 3, b = ((i + 1) % n) * 3; I.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2); }
  for (let k = 0; k < 9; k++) { const up = k % 2 ? 0.95 : 0.32, a = k / 9 * TAU + 0.2, e = V3(Math.sin(a), up, Math.cos(a)).normalize(), s = V3(Math.cos(a), 0, -Math.sin(a)), u = e.clone().cross(s), w = 0.10, at = (t, q, m) => e.clone().multiplyScalar(t).addScaledVector(q, m); const L = [put(...at(0.2, s, 0), '#ffffff', 1), ...[[s, w], [u, w], [s, -w], [u, -w]].map(([q, m]) => put(...at(0.52, q, m), '#ffe45e', 1)), put(...at(k % 2 ? 0.92 : 1, s, 0), '#ff8a1c', 1)]; for (let i = 0; i < 4; i++) { const x = L[1 + i], y = L[1 + (i + 1) % 4]; I.push(L[0], y, x, L[5], x, y); } }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('color', new F(C, 3)); g.setAttribute('part', new F(K1, 1)); g.setIndex(I); return g;
}
function ringMat() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), u = { uRing: { value: V3(1, 1, 1) }, uSpike: { value: new THREE.Vector2(1, 1) } }; m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = 'attribute float part; uniform vec3 uRing; uniform vec2 uSpike;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed;
    if (part < 0.5) { float r = length(position.xz); vec2 e = position.xz / r; transformed = vec3(e.x * (uRing.x - (1.0 - r) * uRing.y), 0.03 + position.y * uRing.z, e.y * (uRing.x - (1.0 - r) * uRing.y)); }
    else { transformed = position * uSpike.x * uSpike.y + vec3(0.0, 0.5, 0.0); }`); };
  m.customProgramCacheKey = () => 'base_bomb_ring'; return m;
}
export function addBlast(M, parent = null, s = 1) {
  const j = M.joint('blast', parent); j.userData.rest.s.setScalar(s); j.scale.setScalar(s);
  const geo = (GEO.puff ??= puffGeo()).clone(); geo.setAttribute('age', new THREE.InstancedBufferAttribute(new Float32Array(PUFF.length), 1)); geo.boundingBox = new THREE.Box3(V3(-3.1, 0, -3.1), V3(3.1, 3.5, 3.1)); // the whole blast, for framing
  const m = new THREE.InstancedMesh(geo, puffMat(), PUFF.length); m.name = 'blastPuffs'; m.castShadow = true; m.userData.keep = true; m.frustumCulled = false; j.add(m);
  const ring = new THREE.Mesh(GEO.ring ??= ringGeo(), ringMat()); ring.name = 'blastRing'; ring.userData.keep = true; ring.frustumCulled = false; j.add(ring);
  M.root.userData.blast = { m, ring }; setBlast(M.root, -1); return j;
}
const crumb = (k) => (k < 0.1 ? 0.0001 : k); // the last crumbs are left out
const mx = new THREE.Matrix4(), mq = new THREE.Quaternion(), me = new THREE.Euler(), mp = V3(), ms = V3();
// setBlast(group, u): u = seconds since the bang; hidden before 0 and after 1.15
export function setBlast(g, u) {
  const { m, ring } = g.userData.blast, on = u >= 0 && u < BLAST_S; m.visible = on; ring.visible = on && u < 0.4; if (!on) return;
  const age = m.geometry.attributes.age, U = ring.material.userData.u;
  PUFF.forEach(([px, py, pz, r, late], i) => {
    const v = Math.max(0, u - Math.max(0, late)), x = clamp(v / 0.24, 0, 1) - 1, grow = 1 + 2.6 * x * x * x + 1.6 * x * x, out = 1 - Math.pow(1 - clamp(v / 0.26, 0, 1), 3); // out fast, a hair too far, then settles
    const gone = sstep(0.52 + i * 0.03, 0.86 + i * 0.03, u), k = crumb((i ? Math.max(0.12, grow) : 0.42 + 0.58 * grow) * (1 - gone)); // each puff curls up and is gone, one after another
    me.set(i * 1.3 + u * 0.5, i * 2.1 + u * (i % 2 ? 0.9 : -0.9), gone * 0.8); ms.setScalar(r * k); mp.set(px * mix(0.15, 1, out), mix(0.5, py, out) + 0.25 * sstep(0.25, 0.9, u) + 0.9 * gone, pz * mix(0.15, 1, out));
    m.setMatrixAt(i, mx.compose(mp, mq.setFromEuler(me), ms)); age.setX(i, u * 1.55 + late * 1.2 + (i ? 0.02 : 0));
  });
  m.instanceMatrix.needsUpdate = age.needsUpdate = true;
  const o = 1 - Math.pow(1 - clamp(u / 0.3, 0, 1), 3), thin = 1 - sstep(0.16, 0.42, u); U.uRing.value.set(mix(0.6, BLAST_R, o), 3.4 * thin * mix(0.6, 1, o), 0.24 * thin);
  const a = clamp(u / 0.13, 0, 1); U.uSpike.value.set(mix(1.2, BLAST_R * 1.02, 1 - (1 - a) ** 2), 1 - sstep(0.12, 0.34, u));
}

// ---------- 0 on the ground
const build = () => bombModel().bake();
function animate(g, t) { const J = g.userData.model.rest(); setFuse(g, null); J.spin.rotation.z = Math.sin(t * 1.5) * 0.045; }
// ---------- 1 lit, 3 explosion. The bang is drawn at 0.3 size beside the close-up bomb and at real size in its own view
const withBlast = (s) => () => { const M = bombModel(); addBlast(M, null, s); return M.bake(); };
const back = (J, u) => { const x = clamp(u / 0.3, 0, 1) - 1; J.seat.scale.setScalar(Math.max(0.01, 1 + 2.3 * x * x * x + 1.3 * x * x)); };
function animateLit(g, t, { anim } = {}) {
  const J = g.userData.model.rest(); g.userData.bomb.cut = -1;
  if (anim !== 'explode') { setBlast(g, -1); setFuse(g, 1 - (t % FUSE_S) / FUSE_S, t); return; }
  const u = t % 2.6, bang = u - 0.5; setBlast(g, bang); J.seat.visible = bang < 0 || bang > 1.35; // the last half second, bang, a new one
  if (bang < 0) setFuse(g, -bang / FUSE_S, t); else { setFuse(g, null); back(J, bang - 1.35); }
}
// ---------- 2 carried: hugged in front, upright, a mitten on each side
const HOLD = V3(0, 0.62, 0.62), w = V3(), c = V3();
const PALM = 0.085; // half a mitten, less a little squeeze
function hug(g, t) {
  const { pip, bomb } = g.userData, J = pip.joints, r = R * bomb.userData.model.J.swell.scale.x, b = Math.sin(t * 2.1) * 0.006;
  J.hips.position.y = pip.D.hip; J.spine.rotation.set(-0.04, 0, 0); J.head.rotation.set(-0.1 + b, Math.sin(t * 0.7) * 0.06, 0);
  bomb.rotation.y = -0.55; bomb.position.set(0, HOLD.y - R + b, HOLD.z); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', -1], ['R', 1]]) { // close each arm until its mitten rests on the ball
    let a = 0.95, z = 0.1; for (let i = 0; i < 9; i++) { const m = (a + z) / 2; pip.reach(k, g.localToWorld(w.set(s * m, HOLD.y + 0.03 + b, HOLD.z - 0.12))); pip.J['hand' + k].localToWorld(c.set(0, -0.1, 0)); g.worldToLocal(c); Math.hypot(c.x, c.y - HOLD.y - b, c.z - HOLD.z) > r + PALM ? (a = m) : (z = m); }
  }
}
function buildCarried() { const g = new THREE.Group(), pip = makePip(), bomb = build(); g.add(pip.root, bomb); Object.assign(g.userData, { pip, bomb }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }
function animateCarried(g, t, { dt = 1 / 60 } = {}) {
  const { pip, bomb } = g.userData; pip.pose(t, 'carry', dt); const J = bomb.userData.model.rest(); bomb.userData.bomb.cut = -1; setFuse(bomb, 1 - (t % FUSE_S) / FUSE_S, t); hug(g, t); // the mittens follow the swelling
  J.seat.position.y = -(J.swell.scale.y - 1) * R; // in his hands it swells from the middle
}

const BODY = { type: 'sphere', size: [R], pos: [0, R, 0], note: 'the ball: rolls, bumps, can be carried' };
export default {
  id: 'base_bomb', label: 'Bomb', family: 'Props', old: 'base_bomb',
  blurb: 'A cast-iron bomb with a raised casting ridge, a machined steel neck and a twisted cord fuse dipped in yellow wax.',
  build, animate, anims: ['idle'], hitbox: [BODY],
  views: [
    { label: 'On the ground' },
    { label: 'Lit', build: withBlast(0.3), animate: animateLit, anims: ['fuse', 'explode'] },
    { label: 'Carried', build: buildCarried, animate: animateCarried, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, { ...BODY, pos: HOLD.toArray() }] },
    { label: 'Explosion, real size', build: withBlast(1), animate: (g, t) => animateLit(g, t + 0.4, { anim: 'explode' }), anims: ['explode'], old: false, hitbox: [{ type: 'sphere', size: [BLAST_R], pos: [0, R, 0], sensor: true, note: 'the blast, radius 3.2 m' }] },
  ],
  notes: 'Node "spin" (y 0.32) is the one the game rolls. setFuse(group, k, t): k = fuseT / 3 from 1 to 0, null = not lit; it does the flame, the burning cord, colour and swelling, so drop the visScale pulse and hitFlash for this prop. '
    + 'After turning "spin" on the floor call settle(group): it lifts the ball up to 9 cm while the neck passes under. The hitbox stays the plain sphere. '
    + 'addBlast(model) once, then setBlast(group, seconds since the bang), 1.15 s long, 3.2 m; one pooled blast can serve every bomb. In the Lit view the blast is drawn at 0.3 size to fit the picture. '
    + 'userData.bomb.ground.value is the colour mirrored along the lower rim (meadow green by default): set it to the ground underfoot. '
    + 'Carried upright, centre (0, 0.62, 0.62) from his feet.',
};
