// Slingshot: a forked branch, cut to length. Broad-grained wood, plain sawn tips, one thick red rubber band round each prong,
// and a dark leather cup that holds a grey pebble.
// Weapon space: metres, the origin is the middle of the fist, it shoots along +Z, the pouch is pulled toward -Z.
import * as K from '../kit.js';
import * as G from './_weapons_gear.js';
import { makePip, PIP_SCALE } from '../pip.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;

const LIFT = 0.03;                                                 // the fist sits this far below the middle of the handle, clear of the fork
const TIP = { x: 0.2, y: 0.388 + LIFT, z: -0.036 };                // where the bands leave the prongs
const REST_Z = -0.15, PULL = 0.2, DROP = 0.012;                    // the pouch hangs a little low at rest and comes into line when pulled
const STONE = 0.077, WALL = 0.012, CUP = STONE + 0.011;       // loaded pebble, leather thickness, middle of the leather
export const DRAW = { restZ: REST_Z, fullZ: REST_Z - PULL, y: TIP.y, muzzle: [0, TIP.y, 0.06] };
const DESIGN = { wood: '#ab662f', rubber: '#e8392f', leather: '#8a4334', stone: '#b3bfd3' };

// ---------- the picture
const SIZE = [256, 128], CELL = { bark: [0, 0, 96, 128], pouch: [160, 0, 96, 64], pale: [96, 64, 48, 64], end: [144, 64, 48, 48], rubber: [192, 64, 32, 64], stone: [224, 64, 32, 32], loop: [144, 112, 48, 16] };
const at = (cell, s, t) => { const [x, y, w, h] = CELL[cell]; return [(x + 1 + clamp(s, 0, 1) * (w - 2)) / SIZE[0], 1 - (y + h - 1 - clamp(t, 0, 1) * (h - 2)) / SIZE[1]]; };
function makeSkin(pal) {
  const c = G.colours(DESIGN, pal), W = (x) => c('wood', x), L = (x) => c('leather', x), R = (x) => c('rubber', x), T = (x) => c('stone', x);
  const cells = {
    // broad soft grain, as on the sword and the crate, and a gentle shade toward the turning sides
    bark: { paint: (g, w, h) => {
      G.fill(g, w, h, W());
      for (const [x, y0, y1, d, col, a, b] of [[38, -50, 78, 17, '#d8a062', 0.7, 4], [60, 44, 170, 17, '#d8a062', 0.7, -4], [64, -40, 60, 11, '#7b3f20', 0.5, 3], [31, 46, 160, 12, '#7b3f20', 0.5, 3], [10, -30, 90, 9, '#d8a062', 0.5, 2], [86, 30, 150, 9, '#d8a062', 0.5, -2]]) G.grain(g, x, y0, y1, d, W(col), a, b);
      G.fade(g, 0, 0, 22, h, W('#6b2f1e'), 0.45, 'left'); G.fade(g, w - 22, 0, 22, h, W('#6b2f1e'), 0.45, 'right');
    } },
    pale: { paint: (g, w, h) => { G.fill(g, w, h, W('#efc88c')); G.grain(g, 16, -20, 90, 11, W('#cf9450'), 0.4, 1); G.grain(g, 35, -20, 90, 10, W('#cf9450'), 0.4, -1); } },
    end: { paint: (g, w, h) => { G.fill(g, w, h, W('#f6d8a4')); } },
    pouch: { paint: (g, w, h) => { G.fill(g, w, h, L('#6e3826')); G.fade(g, 0, h * 0.4, w, h * 0.6, L('#3a1620'), 0.45, 'down'); } },
    rubber: { paint: (g, w, h) => { G.fill(g, w, h, R()); G.fade(g, w * 0.3, 0, w * 0.7, h, R('#a3152f'), 0.5, 'right'); }, shine: [0, 0.35] },
    loop: { paint: (g, w, h) => { G.fill(g, w, h, R()); G.fade(g, 0, 0, w, h, R('#a3152f'), 0.35, 'down'); }, shine: [0, 0.35] },
    // river stone: one calm cool grey that deepens underneath. No shine
    stone: { paint: (g, w, h) => { G.fill(g, w, h, T()); G.fade(g, 0, h * 0.3, w, h * 0.7, T('#7d86a6'), 0.7, 'down'); } },
  };
  for (const k in cells) cells[k].at = CELL[k];
  const A = G.atlas(SIZE, cells); return G.gearMat(A);
}

// ---------- faces with their place in the picture, so every part can go in one mesh
class Soup {
  constructor() { this.p = []; this.t = []; }
  tri(cell, P, T) { for (let i = 0; i < 3; i++) { this.p.push(P[i].x, P[i].y, P[i].z); this.t.push(...at(cell, ...T[i])); } return this; }
  quad(cell, a, b, c, d, A, B, C, D) { return this.tri(cell, [a, b, c], [A, B, C]).tri(cell, [a, c, d], [A, C, D]); }
  done(deg = 40) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); return K.crease(g, deg); }
}
const N = 12, ang = (i) => i / N * TAU; // the picture runs left to right in front and back again behind: no seam
const circle = (c, T, rx, rz = rx, n = N) => { const u = V3(T.y, -T.x, 0).normalize(); return Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return c.clone().addScaledVector(u, Math.sin(a) * rx).add(V3(0, 0, Math.cos(a) * rz)); }); };
function sleeve(S, cell, A, B, va, vb, uf) { const n = A.length; uf ??= (i) => 0.5 + 0.48 * Math.sin(i / n * TAU); for (let i = 0; i < n; i++) { const k = (i + 1) % n; S.quad(cell, A[i], A[k], B[k], B[i], [uf(i), va], [uf(i + 1), va], [uf(i + 1), vb], [uf(i), vb]); } }
function lid(S, cell, R, flip) { const n = R.length, q = (i) => [0.5 + 0.48 * Math.sin(i / n * TAU), 0.5 - 0.48 * Math.cos(i / n * TAU)]; for (let i = 1; i < n - 1; i++) flip ? S.tri(cell, [R[0], R[i + 1], R[i]], [q(0), q(i + 1), q(i)]) : S.tri(cell, [R[0], R[i], R[i + 1]], [q(0), q(i), q(i + 1)]); }

// ---------- the branch. Prongs: x, y, radius, lean (0 = straight up)
const UP = V3(0, 1, 0), HAND = [[-0.225, 0.052, 0.05, 0.004], [-0.215, 0.062, 0.059, 0.003], [0, 0.054, 0.052, 0], [0.142, 0.075, 0.064, 0]];
const ARM = { 1: [[0.056, 0.206, 0.057, 0.55], [0.118, 0.265, 0.053, 0.72], [0.168, 0.322, 0.052, 0.36], [0.189, 0.362, 0.051, 0.2]], [-1]: [[0.053, 0.203, 0.058, 0.55], [0.121, 0.255, 0.056, 0.8], [0.173, 0.316, 0.053, 0.32], [0.189, 0.362, 0.051, 0.2]] };
const vBark = (y) => (y + 0.23) / 0.6;
const dir = (s, l) => V3(s * Math.sin(l), Math.cos(l), 0);
function knob(F, s) { // the tip above the rubber: sawn off square, not quite round
  const T = dir(s, 0.2), at0 = V3(s * 0.186, 0.347, 0), n = 12, ring = (d, r) => { const c = at0.clone().addScaledVector(T, d); return circle(c, T, r, r, n).map((p, i) => p.sub(c).multiplyScalar(1 + 0.022 * Math.sin(i / n * TAU * 2 + s) + 0.018 * Math.sin(i / n * TAU * 3 + 1.4 * s)).add(c)); };
  const a = ring(0.078, 0.0545), b = ring(0.126, 0.0535), c = ring(0.131, 0.049); sleeve(F, 'pale', a, b, 0, 0.92); sleeve(F, 'pale', b, c, 0.92, 1); lid(F, 'end', c);
}
function branch() {
  const S = new Soup(), F = new Soup(), R = HAND.map(([y, rx, rz, x]) => circle(V3(x, y, 0), UP, rx, rz)); lid(S, 'end', R[0], true);
  for (let j = 1; j < HAND.length; j++) sleeve(S, 'bark', R[j - 1], R[j], vBark(HAND[j - 1][0]), vBark(HAND[j][0]));
  const top = R.at(-1), sad = Array.from({ length: 5 }, (_, i) => { const a = (i + 1) / 6 * Math.PI; return V3(0, 0.15 + 0.074 * Math.sin(a), 0.064 * Math.cos(a)); }); // front to back
  for (const s of [1, -1]) {
    let last = s > 0 ? [...top.slice(0, 7), ...[...sad].reverse()] : [top[0], ...sad, ...top.slice(6)], v = vBark(0.142);
    for (const [x, y, r, l] of ARM[s]) { const now = circle(V3(s * x, y, 0), dir(s, l), r), w = vBark(y); sleeve(S, 'bark', last, now, v, w); last = now; v = w; }
    knob(F, s);
  }
  return K.merge([S.done(65), F.done(35)]);
}
// ---------- the rubber's end: one plain thick band round the prong, cut square
function wrap(s) {
  const S = new Soup(), T = dir(s, 0.2), c0 = V3(s * 0.186, 0.347, 0).addScaledVector(T, 0.043), D = [[-0.044, 0.046], [-0.044, 0.0625], [0.041, 0.0625], [0.041, 0.05]].map(([d, r]) => circle(c0.clone().addScaledVector(T, d), T, r, r));
  [[0.9, 1], [1, 0], [0, 0]].forEach(([a, b], i) => sleeve(S, 'loop', D[i], D[i + 1], a, b)); return S.done(40);
}
// ---------- rubber and pouch: redrawn as they are pulled. From above, the line runs straight from each prong until it touches the pebble, then round it
const RS = 4, PC = 10, PV = 4; // steps along each rubber, columns and rows of the leather
class Strip {
  constructor() {
    const uv = [], idx = [], quads = (o, w, h, turn) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = o + j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1; turn ? idx.push(a, d, b, a, c, d) : idx.push(a, b, d, a, d, c); } }; let n = 0;
    this.faces = []; for (const s of [-1, 1]) for (let f = 0; f < 4; f++) { quads(n, RS, 1); this.faces.push([s, f, n]); n += (RS + 1) * 2; for (const t of [0, 1]) for (let i = 0; i <= RS; i++) uv.push(...at('rubber', f & 1 ? 0.04 : mix(0.04, 0.96, t), i / RS)); }
    this.leather = n; for (const side of [0, 1]) { quads(n, PC, PV, true); n += (PC + 1) * (PV + 1); for (let j = 0; j <= PV; j++) for (let i = 0; i <= PC; i++) uv.push(...at('pouch', side ? 1 - i / PC : i / PC, j / PV)); }
    this.rim = n; const loop = 2 * (PC + PV); quads(n, loop, 1, true); n += (loop + 1) * 2; for (const t of [0, 1]) for (let i = 0; i <= loop; i++) uv.push(...at('pouch', i / loop, 0.98));
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); this.set(0, 0, 0);
  }
  set(k, swing, buzz) {
    const p = this.geo.attributes.position, taut = sstep(0, 0.22, k), y0 = TIP.y - DROP * (1 - taut) + Math.max(0, swing) * 0.6, cz = REST_Z - PULL * k + swing + CUP; // cz: centre of the pebble
    const dx = TIP.x, dz = TIP.z - cz, d = Math.hypot(dx, dz), axis = Math.atan2(dz, dx), touch = axis - Math.acos(clamp(CUP / d, -1, 1)), run = Math.sqrt(Math.max(1e-6, d * d - CUP * CUP)), ear = Math.min(0.062, run * 0.45); // angles from +x toward +z
    const plan = (l, out = 0) => { // l: metres along the leather from its middle; returns x, z and how far into the ear
      const s = Math.sign(l) || 1, a0 = -Math.PI / 2, arc = (touch - a0) * CUP, q = Math.abs(l); if (q <= arc) { const a = a0 + q / CUP; return [s * Math.cos(a) * (CUP + out), cz + Math.sin(a) * (CUP + out), 0, a]; }
      const e = q - arc, tx = -Math.sin(touch), tz = Math.cos(touch); return [s * (Math.cos(touch) * (CUP + out) + tx * e), cz + Math.sin(touch) * (CUP + out) + tz * e, e, touch];
    }, arc = (touch + Math.PI / 2) * CUP, half = arc + ear;
    // leather: a cup in the middle, flat ears at the ends
    const pt = (i, j, side) => { const l = mix(-half, half, i / PC), v = j / PV * 2 - 1, q = Math.abs(l) / half, fl = 1 - sstep(0.25, 0.85, q), [x, z, , a] = plan(l, (side ? -1 : 1) * WALL / 2), h = mix(0.036, 0.066, 1 - q * q), f = v * h / CUP, curl = (1 - Math.cos(f)) * CUP * 0.95 * fl; return [x - Math.sign(l) * Math.cos(a) * curl, y0 + mix(v * h, Math.sin(f) * CUP, fl), z - Math.sin(a) * curl]; };
    let o = this.leather; for (const side of [0, 1]) for (let j = 0; j <= PV; j++) for (let i = 0; i <= PC; i++) p.setXYZ(o++, ...pt(side ? PC - i : i, j, side));
    const edge = []; for (let i = 0; i < PC; i++) edge.push([i, 0]); for (let j = 0; j < PV; j++) edge.push([PC, j]); for (let i = PC; i > 0; i--) edge.push([i, PV]); for (let j = PV; j >= 0; j--) edge.push([0, j]);
    for (const side of [1, 0]) for (const [i, j] of edge) p.setXYZ(o++, ...pt(i, j, side));
    // rubber: flat ribbon, widest where it wraps the prong, thinner the more it is pulled
    for (const [s, f, n] of this.faces) for (let i = 0; i <= RS; i++) {
      const v = i / RS, m = Math.sin(Math.PI * v), end = plan(s * (half - 0.014)); /* the end is held inside the leather */ const x = mix(s * TIP.x, end[0], v), z = mix(TIP.z, end[1], v), y = mix(TIP.y, y0, v) + buzz * m, h = mix(mix(0.034, 0.027, v), 0.017, m * (0.35 + 0.65 * k)), t = mix(mix(0.0075, 0.005, k), 0.0045, sstep(0.4, 0.8, v)), a = Math.atan2(end[1] - TIP.z, end[0] - s * TIP.x), nx = s * Math.sin(a), nz = -s * Math.cos(a); // n points back
      const c = [[1, -1], [1, 1], [-1, 1], [-1, -1]], A = c[f], B = c[(f + 1) % 4]; for (const [e, q] of [A, B].entries()) p.setXYZ(n + (e * (RS + 1)) + (s > 0 ? RS - i : i), x + nx * t * q[0], y + h * q[1], z + nz * t * q[0]);
    }
    p.needsUpdate = true; this.geo.computeVertexNormals();
  }
}

// ---------- the shot: a grey pebble, 0.12 m radius in flight
let streakG = null; const stones = new Map();
function stoneGeo(r, fine = 2) { // a river stone: worn smooth, a little longer than wide, no two sides quite alike
  const key = r + '/' + fine; if (stones.has(key)) return stones.get(key); const g = new THREE.IcosahedronGeometry(1, fine), p = g.attributes.position, v = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = 0.95 + 0.05 * Math.sin(2.1 * v.x + 1.3 * v.y + 0.6) + 0.04 * Math.sin(2.4 * v.y - 1.7 * v.z + 2) - 0.02 * v.x * v.z; p.setXYZ(i, v.x * k * r * 1.05, v.y * k * r * 0.95, v.z * k * r); }
  const uv = []; for (let i = 0; i < p.count; i++) uv.push(...at('stone', 0.5 + 0.46 * p.getX(i) / r, 0.5 + 0.46 * p.getY(i) / r)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const q = K.crease(g, 170); stones.set(key, q); return q;
}
export const pebbleGeo = () => stoneGeo(0.12, 3);
export function pebble(opts) { const g = new THREE.Group(), m = new THREE.Mesh(pebbleGeo(), skin(opts?.palette)); g.name = 'base_pebble'; m.name = 'stone'; m.castShadow = m.receiveShadow = true; g.add(m); return g; }
export function trail() { const m = new THREE.Mesh(streakG ??= K.tube([V3(0, 0, -0.02), V3(0, 0, -0.25), V3(0, 0, -0.55)], (v) => 0.09 * (1 - v) + 0.001, (v) => 0.09 * (1 - v) + 0.001, { seg: 8, rings: 3 }), K.glow('#fff3cf', { opacity: 0.55 })); m.name = 'trail'; return m; }

// ---------- the weapon
const skins = new Map(); let forkG = null;
const skin = (pal) => { const k = JSON.stringify(Object.keys(DESIGN).map((n) => pal?.[n] || 0)); if (!skins.has(k)) skins.set(k, makeSkin(pal)); return skins.get(k); };
export function weapon(opts = {}) {
  const mat = skin(opts.palette), M = new K.Model('slingshot'), W = M.root, strip = new Strip();
  M.add(forkG ??= K.merge([branch(), wrap(1), wrap(-1)]).translate(0, LIFT, 0), mat, W, { name: 'fork' }); const band = M.add(strip.geo, mat, W, { name: 'band' }); band.frustumCulled = false; M.socket('muzzle', W, DRAW.muzzle);
  const load = M.joint('load', W, [0, TIP.y, REST_Z]), stone = M.joint('stone', load, [0, 0, CUP]); M.add(stoneGeo(STONE), mat, stone, { name: 'loadedBall' });
  // k: 0 at rest .. 1 full pull. swing: metres the pouch overshoots toward the target (+) or back (-), for the wobble after a shot. loaded: false once the pebble has flown
  const setDraw = (k, { swing = 0, buzz = 0, loaded = true } = {}) => { k = clamp(k, 0, 1); strip.set(k, swing, buzz); load.position.set(0, TIP.y - DROP * (1 - sstep(0, 0.22, k)), REST_Z - PULL * k + swing); stone.visible = loaded; };
  setDraw(0); W.stockDraw = { load, lines: [band], sling: true }; W.setDraw = setDraw; W.userData.setDraw = setDraw; W.userData.stone = stone; return W;
}

// ---------- view 0: in the field
function buildField(opts) { const M = new K.Model('gear_base_slingshot'), f = M.joint('float', null, [0, 0.74, 0]), w = weapon(opts); w.scale.setScalar(1.2); w.position.y = -0.13 - 1.2 * LIFT; w.rotation.z = -0.14; f.add(w); return M.root; }
const animField = (g, t) => { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; };

// ---------- view 1: Pip aims
const LOOP = 2.6, STRETCH = 1.3, A1 = 0.11 * PIP_SCALE, A2 = 0.1 * PIP_SCALE, PALM = 0.108 * 0.92 * PIP_SCALE, DOWN = V3(0, -1, 0);
const wobble = (s) => (s < 0 ? 0 : Math.exp(-s * 7) * Math.sin(s * 30));
// Hand to a place with a bent elbow: palm on `at`, fingers along `dir`, thumb toward `thumb`. pip.reach does it when the arm is straight.
function grip(pip, k, at, dir, thumb, pole) { // his short arms may grow up to STRETCH times, as with the Bow
  const J = pip.joints, arm = J['arm' + k], fore = J['fore' + k], hand = J['hand' + k], S = V3(), q = new THREE.Quaternion(), qp = new THREE.Quaternion();
  pip.root.updateMatrixWorld(true); arm.getWorldPosition(S); const wrist = at.clone().addScaledVector(dir, -PALM), d = wrist.clone().sub(S), len = d.length(), grow = clamp((len + 0.0005) / (A1 + A2), 1, STRETCH), L1 = A1 * grow, L2 = A2 * grow, D = clamp(len, 0.06, L1 + L2 - 0.0005); d.normalize(); fore.position.y = -L1 / PIP_SCALE; hand.position.y = -L2 / PIP_SCALE;
  pip.reach(k, S.clone().addScaledVector(d, 1)); const c = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), e = d.clone().multiplyScalar(c).addScaledVector(side, Math.sqrt(1 - c * c));
  const put = (b, way) => { b.parent.getWorldQuaternion(qp).invert(); b.quaternion.copy(q.setFromUnitVectors(DOWN, way.clone().applyQuaternion(qp))); b.updateMatrixWorld(true); };
  put(arm, e); const E = S.clone().addScaledVector(e, L1), W = S.clone().addScaledVector(d, D); put(fore, W.clone().sub(E).normalize());
  const y = dir.clone().negate(), z = thumb.clone().addScaledVector(y, -thumb.dot(y)).normalize(), x = y.clone().cross(z); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); hand.parent.getWorldQuaternion(qp).invert(); hand.quaternion.copy(qp.multiply(q)); hand.updateMatrixWorld(true);
  return { miss: len - D, stretch: grow }; // how far short the arm fell
}
function buildAim(opts) {
  const g = new THREE.Group(), pip = makePip(), w = weapon(opts), shot = new THREE.Group(); shot.add(pebble(opts), trail()); g.add(pip.root, w, shot); Object.assign(g.userData, { pip, w, shot }); return g;
}
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'ZYX')); // lean of z, then turn of y
// He stands side-on like an archer (and like the Bow's Pip): chest toward -X, the front arm down and out holding the fork beside his body, the other
// mitten pinching the pouch at shoulder height. The tips stay under his chin line, so both show past his body from behind. [at rest, full pull], metres round his feet
// hips / yaw: turn of hips and chest. lean / tip: spine, away from the fork and toward the target. look: the head. hand: middle of the fist. cant: lean of the fork (20 degrees)
// palm: the pulling palm from the middle of the pouch, in the slingshot's space; fingers / thumb: which way they point
export const AIM = { hips: [-0.8, -0.85], yaw: [-1.68, -1.69], lean: [-0.11, -0.1], tip: [0.14, 0.07], look: [[0.02, 0], [-0.1, -0.15], [-0.1, -0.14]], hand: [[-0.326, -0.337], [0.488, 0.483], [0.189, 0.199]], cant: [0.35, 0.35], shift: -0.017, palm: [0.088, -0.044, -0.046], fingers: [-1.06, 0.3, 0.41], thumb: [0.17, 0.5, 1.18] };
function animAim(g, t, { anim = 'shoot', dt = 1 / 60 } = {}) {
  const { pip, w, shot } = g.userData, J = pip.joints, u = anim === 'shoot' ? t % LOOP : 0, REL = 1.35, A = AIM;
  const full = K.ease(clamp((u - 0.25) / 0.8, 0, 1)), s = u - REL, k = s < 0 ? full : clamp(1 - s / 0.05, 0, 1), relax = K.ease(clamp((s - 0.35) / 0.6, 0, 1)), turn = s < 0 ? full : 1 - relax, kick = s > 0 ? Math.exp(-s * 9) * Math.sin(Math.min(s * 22, Math.PI)) : 0;
  const X = (q) => mix(q[0], q[1], turn), qy = (a) => new THREE.Quaternion().setFromAxisAngle(UP, a);
  pip.pose(t, 'stand', dt); const hy = X(A.hips); J.hips.rotation.set(0, hy, 0); J.hips.position.x = A.shift; J.hips.position.y -= 0.01 * turn;
  J.spine.quaternion.copy(qy(-hy)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(X(A.tip), 0, X(A.lean)))).multiply(qy(X(A.yaw)));
  J.legR.rotation.set(0, 0, 0.26); J.legL.rotation.set(0, 0, -0.26); J.footR.rotation.set(0, 0.35, -0.26); J.footL.rotation.set(0, -0.1, 0.26); pip.root.updateMatrixWorld(true);
  J.head.quaternion.copy(J.spine.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(Q(X(A.look[0]) - kick * 0.1, X(A.look[1]), X(A.look[2])))); pip.root.updateMatrixWorld(true);
  // the slingshot hand
  const at = V3(X(A.hand[0]), X(A.hand[1]) + kick * 0.02, X(A.hand[2]) - kick * 0.03), S = V3(); J.armR.getWorldPosition(S); w.position.copy(at); w.rotation.set(-kick * 0.25, 0, X(A.cant)); w.updateMatrixWorld(true);
  const up = V3(0, 1, 0).applyQuaternion(w.quaternion), arms = [grip(pip, 'R', at, at.clone().sub(S).normalize().add(V3(-0.4, 0, 0.2)).projectOnPlane(up).normalize(), up, V3(0.2, -1, 0))];
  w.setDraw(k, { swing: s > 0.05 ? 0.09 * wobble(s - 0.05) : 0, buzz: 0.02 * wobble(s), loaded: s < 0.03 || s > 0.7 }); w.updateMatrixWorld(true);
  // the pulling hand pinches the back of the pouch; after the shot it stays back for a moment, then brings the next pebble to the pouch
  const held = (kk) => w.localToWorld(V3(A.palm[0], TIP.y - DROP * (1 - sstep(0, 0.22, kk)) + A.palm[1], REST_Z - PULL * kk + A.palm[2]));
  const to = s < 0 ? held(k) : held(1).lerp(held(0), relax); if (s > 0) to.z -= 0.05 * Math.sin(Math.min(1, s / 0.35) * Math.PI);
  const dir = V3(...A.fingers).applyQuaternion(w.quaternion).normalize(); arms.push(grip(pip, 'L', to, dir, V3(...A.thumb), V3(0.2, -1, -0.5))); g.userData.arms = arms;
  const f = s - 0.03; shot.visible = f > 0 && f < 0.32; shot.position.copy(w.localToWorld(V3(0, TIP.y, 0))); shot.position.z += f * 8; shot.children[1].scale.z = clamp(f * 8, 0.05, 1); shot.scale.setScalar(f > 0.24 ? Math.max(0.01, 1 - (f - 0.24) / 0.08) : mix(0.64, 1, clamp(f / 0.06, 0, 1)));
}

export default {
  id: 'gear_base_slingshot', label: 'Slingshot', family: 'Weapons', old: 'gear_base_slingshot',
  blurb: 'A forked branch with plain sawn tips, a thick red rubber band round each prong and a dark leather cup that holds a grey pebble.',
  palette: [{ key: 'wood', label: 'Wood', design: DESIGN.wood }, { key: 'rubber', label: 'Rubber', design: DESIGN.rubber }, { key: 'leather', label: 'Leather', design: DESIGN.leather }, { key: 'stone', label: 'Pebble', design: DESIGN.stone }],
  build: buildField, anims: ['idle'], animate: animField,
  hitbox: [{ type: 'cylinder', size: [0.5, 1.25], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Aiming', build: buildAim, animate: animAim, anims: ['shoot'], hitbox: [] },
  ],
  notes: `weapon({ palette }) returns the bare slingshot: the origin is the middle of the fist, it shoots along +Z, muzzle [0, ${TIP.y}, 0.06] (also a node "muzzle"). `
    + 'setDraw(k), k = 0 at rest to 1 at full pull, replaces drawString for this weapon: one line at its top, if (group.setDraw) return group.setDraw(q). setDraw(0, { swing, buzz }) gives the wobble after a shot, in metres. '
    + 'The pebble is now always in the pouch, as in the old model: pass { loaded: false } from the shot until the next pebble is loaded. '
    + `Rubber and pouch are one mesh, "band"; stockDraw = { load, lines: [band], sling: true }. The node "load" follows the pouch, from z ${REST_Z} to ${(REST_Z - PULL).toFixed(2)}: the pulling hand can follow it. The node "stone" is the loaded pebble. `
    + 'The aiming view uses the side-on AIM pose, close to the Bow\'s: the fork in the front hand (pip.J.handR) beside his body, leaning 20 degrees outward, the pouch pinched by the other mitten at shoulder height. '
    + 'His arms may stretch up to STRETCH = 1.3 times (grip() moves joints fore and hand), as with the Bow. '
    + 'pebble({ palette }) is the shot, 0.12 m radius as now; trail() is its streak. In the field it is drawn 1.2 times the size it has in his hand.',
};
