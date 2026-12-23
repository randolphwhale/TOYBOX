// Fuse Bomb: a tin toy bomb in two enamelled halves. A flame-tooth belt runs round the lower half, the upper half is a lid with a
// fat brass cap and a thick rope fuse. When it is lit the spark eats the rope (three painted lengths, one per second), the lid lifts
// and rattles on a glowing core, and red heat creeps over the enamel from the seam. No face, no feet.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;
export const BOMB_R = 0.32, FUSE_S = 3, BLAST_R = 3.2;
const SEAM = 0.066, SHELL = 0.314, ROPE_R = 0.031, CAP_Y = 0.372, CAP_RIM = 0.085;
const C = { plum: '#2a2263', deep: '#1d1548', cream: '#fff0cf', flame: '#f4502c', brass: '#f2ac2e', rope: '#e9bd78', ropeDark: '#b97a3c', mark: '#e8412f' };
const geoOf = (P, I, extra = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); for (const k in extra) g.setAttribute(k, new THREE.Float32BufferAttribute(extra[k][0], extra[k][1])); g.setIndex(I); return g; };
const at = (y) => [SHELL * Math.pow(1 - Math.pow(Math.abs(y) / 0.318, 2.25), 1 / 2.25), y]; // a touch fuller than a sphere

// ---------- the enamel: one small painted strip for both halves (bottom plug, shell, belt, lid), repeated 8 times round the ball
const V_OF = [[-0.33, 0], [-0.3, 0.1], [-0.092, 0.24], [0.06, 0.74], [0.34, 1]]; // height on the ball -> place in the strip
const vOf = (y) => { for (let i = 1; i < V_OF.length; i++) if (y <= V_OF[i][0]) { const [a, u] = V_OF[i - 1], [b, w] = V_OF[i]; return mix(u, w, (y - a) / (b - a)); } return 1; };
let enamelTex = null, ropeTex = null;
const enamelMap = () => (enamelTex ??= K.paint(64, 128, (g, w, h) => {
  const Y = (y) => h * (1 - vOf(y)); K.vgrad(g, w, h, [[0, '#352c7c'], [0.24, C.plum], [0.76, C.plum], [0.9, C.deep], [1, C.deep]]);
  // the plug underneath: the belt's teeth again, closed into an eight-point star
  g.fillStyle = C.brass; g.fillRect(0, h * 0.9, w, h); g.fillStyle = C.flame; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.965); g.lineTo(w * 0.5, h * 0.922); g.lineTo(w, h * 0.965); g.lineTo(w, h); g.fill();
  const y0 = Y(-0.088), y1 = Y(0.056); g.fillStyle = C.cream; g.fillRect(0, y1, w, y0 - y1);
  g.fillStyle = C.flame; g.beginPath(); g.moveTo(0, y0 + 1); g.lineTo(0, y0 - 5); g.quadraticCurveTo(w * 0.3, y0 - 14, w * 0.5, y1 + 9); g.quadraticCurveTo(w * 0.7, y0 - 14, w, y0 - 5); g.lineTo(w, y0 + 1); g.fill();
}));
const ropeMap = () => (ropeTex ??= K.paint(32, 128, (g, w, h) => {
  g.fillStyle = C.rope; g.fillRect(0, 0, w, h); g.strokeStyle = C.ropeDark; g.lineWidth = 3.2;
  for (let i = -2; i < 14; i++) { g.beginPath(); g.moveTo(-4, i * 12.8 + 1.6); g.lineTo(w + 4, i * 12.8 + 17.6); g.stroke(); }
  for (const k of [1 / 3, 2 / 3]) { g.fillStyle = C.mark; g.fillRect(0, h * (1 - k) - 5.5, w, 11); } // one mark per second
}));
// gloss enamel that can turn red hot from the seam outward. heat 0..1 = how far, flash 0..1 = the warning blink
function enamel() {
  const m = K.mat('#ffffff', { finish: 'gloss', map: enamelMap(), env: 0.14, unique: true }), base = m.onBeforeCompile, u = { bHeat: { value: 0 }, bFlash: { value: 0 } };
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, u);
    s.vertexShader = 'varying float vBy;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBy = position.y;');
    s.fragmentShader = 'varying float vBy; uniform float bHeat; uniform float bFlash;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
      float d = abs(vBy - ${SEAM.toFixed(3)}) / 0.27, e = bHeat * 1.25;
      float red = 1.0 - smoothstep(e - 0.10, e, d), org = 1.0 - smoothstep(e * 0.62 - 0.10, e * 0.62, d), yel = 1.0 - smoothstep(e * 0.26 - 0.08, e * 0.26, d);
      float lum = 0.72 + 0.28 * dot(outgoingLight, vec3(0.4)); float on = step(0.001, bHeat);
      outgoingLight = mix(outgoingLight, vec3(0.72, 0.015, 0.03) * lum + 0.10 * outgoingLight, red * on);
      outgoingLight = mix(outgoingLight, vec3(1.0, 0.15, 0.01) * lum, org * on);
      outgoingLight = mix(outgoingLight, vec3(1.0, 0.58, 0.04), yel * on);
      outgoingLight = mix(outgoingLight, vec3(1.0, 0.62, 0.12), bFlash * (1.0 - 0.6 * smoothstep(0.0, 1.0, d)));
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bombEnamel'; m.userData.bomb = u; return m;
}

// ---------- a flat star that always faces the camera: rings of [points, outer, inner, colour], back to front
function starGeo(layers, bits = 0) {
  const P = [], I = [], CO = []; let z = 0;
  for (const [n, ro, ri, color, turn = 0] of layers) {
    const c = new THREE.Color(color), b = P.length / 3; P.push(0, 0, z); CO.push(c.r, c.g, c.b);
    for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + turn, r = i % 2 ? ri : ro * (i % 4 ? 0.8 : 1); P.push(Math.sin(a) * r, Math.cos(a) * r, z); CO.push(c.r, c.g, c.b); I.push(b, b + 1 + ((i + 1) % (n * 2)), b + 1 + i); }
    z += ro * 0.05;
  }
  const first = P.length / 3; const c = new THREE.Color('#ffd84a'); for (let i = 0; i < bits; i++) { const b = P.length / 3; for (let k = 0; k < 4; k++) { P.push(0, 0, z); CO.push(c.r, c.g, c.b); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = geoOf(P, I, { color: [CO, 3] }); g.computeVertexNormals(); g.userData.bits = [first, bits, z]; return g;
}
const starMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
const faceCamera = (mesh) => { const q = new THREE.Quaternion(), p = V3(), s = V3(), r = new THREE.Quaternion(), z = V3(0, 0, 1), z2 = V3(); mesh.frustumCulled = false; mesh.onBeforeRender = (R, S, cam) => { mesh.matrixWorld.decompose(p, q, s); cam.getWorldQuaternion(q); if (mesh.userData.toward) p.addScaledVector(z2.setFromMatrixPosition(cam.matrixWorld).sub(p).normalize(), mesh.userData.toward); q.multiply(r.setFromAxisAngle(z, mesh.userData.turn || 0)); mesh.matrixWorld.compose(p, q, s); }; return mesh; };

// ---------- the bomb. Joints: move (gallery) > seat > swell (floor) > spin (centre; the game rolls it) > lid
function bombModel(M = new K.Model('fuseBomb'), parent = null, base = [0, 0, 0]) {
  M.joint('seat', parent, base); M.joint('swell', 'seat'); M.joint('spin', 'swell', [0, BOMB_R, 0]); M.joint('lid', 'spin');
  const paintUv = (g) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * 8, p.getY(i) < -0.3 ? Math.hypot(p.getX(i), p.getZ(i)) : vOf(p.getY(i))); return g; };
  const skin = enamel(), L = (p) => K.lathe(p, { seg: 24, smoothing: 1 });
  const low = L([[0, -0.32], [0.1, -0.308, 1], at(-0.258), at(-0.18), [0.308, -0.092], [0.3215, -0.08], [0.325, -0.015], [0.319, 0.048], [0.27, 0.06]]);
  M.add(paintUv(low), skin, 'spin', { name: 'bombBase' });
  const top = L([[0.262, 0.072], [0.3085, 0.078], at(0.15), at(0.222), at(0.283)]);
  M.add(paintUv(top), skin, 'lid', { name: 'bombLid' });
  const cap = K.lathe([[0.16, 0.226], [0.192, 0.272], [0.184, 0.302], [0.158, 0.322], [0.094, 0.331], [CAP_RIM, 0.36], [0.066, CAP_Y], [0.022, 0.338]], { seg: 16, smoothing: 1 });
  const bolt = () => K.lathe([[0.031, -0.01], [0.024, 0.013], [0, 0.02]], { seg: 6, smoothing: 1 }), bolts = [];
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; bolts.push(K.place(K.place(bolt(), { r: [Math.PI / 2, 0, 0] }), { p: [Math.sin(a) * 0.182, 0.284, Math.cos(a) * 0.182], r: [0, a, 0] })); }
  M.add(K.tint(K.merge([cap, ...bolts]), (x, y, z) => { const r = Math.hypot(x, z); return r < 0.06 ? 0.4 : mix(0.72, 1, sstep(0.24, 0.264, y)) * (r > 0.09 && r < 0.115 && y > 0.32 ? 0.82 : 1); }), K.mat(C.brass, { finish: 'metal', env: 0.35 }), 'lid', { name: 'bombCap' });
  const core = M.add(K.lathe([[0.285, 0.03], [0.262, 0.13]], { seg: 24, smoothing: 1 }), new THREE.MeshBasicMaterial({ color: '#1a1036' }), 'spin', { name: 'bombCore', shadow: false });
  // the rope: a tube whose rings are laid along the curl again whenever it burns or folds
  const S = 6, N = 13, P = new Array((S + 1) * (N + 1) * 3 + 3).fill(0), T = new Array(P.length / 3 * 2).fill(0), I = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + 1, c = a + S + 1; I.push(a, b, c + 1, a, c + 1, c); }
  const tip = (S + 1) * (N + 1); for (let i = 0; i < S; i++) I.push(N * (S + 1) + i, N * (S + 1) + i + 1, tip);
  const rg = geoOf(P, I, { normal: [P.slice(), 3], uv: [T, 2], color: [P.map(() => 1), 3] }); const rope = M.add(rg, K.mat('#ffffff', { finish: 'cloth', map: ropeMap(), vertexColors: true, unique: true }), 'lid', { name: 'bombFuse' }); rope.frustumCulled = false; rope.userData.grid = [S, N];
  const spark = M.add(starGeo([[8, 0.125, 0.06, '#ff7a1c'], [6, 0.085, 0.045, '#ffd83d', 0.3], [4, 0.045, 0.026, '#fffbe0', 0.1]], 5), starMat, 'lid', { name: 'bombSpark', shadow: false, receive: false }); faceCamera(spark); spark.userData.toward = 0.045; spark.visible = false;
  M.root.userData.bomb = { skin: skin.userData.bomb, core, rope, spark, down: V3(0, -1, 0), k: 1, lit: false, sway: 0, t: 0 };
  layFuse(M.root); return M;
}
// the curl, as points from the cap to the tip, all the same distance apart
const CURL = (() => { const c = new THREE.CatmullRomCurve3([V3(0, 0.335, 0), V3(-0.012, 0.42, 0), V3(0.03, 0.495, 0.004), V3(0.115, 0.525, 0.012), V3(0.187, 0.482, 0.026), V3(0.212, 0.415, 0.042), V3(0.262, 0.385, 0.055), V3(0.312, 0.415, 0.06)], false, 'centripetal'); return c.getSpacedPoints(32); })();
// How far the ball has to ride up when the cap is underneath. down = the floor's direction in the ball's own space
const rideOf = (d) => Math.max(0, CAP_Y * d.y + CAP_RIM * Math.hypot(d.x, d.z) - BOMB_R, 0.294 * d.y + 0.186 * Math.hypot(d.x, d.z) - BOMB_R);
function layFuse(g) {
  const B = g.userData.bomb, { rope, spark, down } = B, [S, N] = rope.userData.grid, floor = BOMB_R + rideOf(down) - ROPE_R * 0.9, n = CURL.length - 1, seg = CURL[0].distanceTo(CURL[1]);
  // walk along the rope: keep each step's length, lie down on the floor instead of passing through it, slide round the ball
  const L = [CURL[0].clone()], q = V3(), e = V3(); for (let i = 1; i <= n; i++) {
    q.copy(CURL[i]).sub(CURL[i - 1]); const bend = B.sway * Math.sin(i / n * 1.6); e.set(q.x * Math.cos(bend) - q.y * Math.sin(bend), q.x * Math.sin(bend) + q.y * Math.cos(bend), q.z + bend * 0.004); const p = L[i - 1].clone().add(e);
    for (let r = 0; r < 3; r++) { const h = p.dot(down) - floor; if (h > 0 && i > 2) { p.addScaledVector(down, -h); } const m = p.length(); if (m < BOMB_R + ROPE_R && i > 4) p.multiplyScalar((BOMB_R + ROPE_R) / m); e.copy(p).sub(L[i - 1]); if (e.lengthSq() < 1e-8) e.set(1, 0, 0); p.copy(L[i - 1]).addScaledVector(e.normalize(), seg); }
    L.push(p);
  }
  const P = rope.geometry.attributes.position, O = rope.geometry.attributes.normal, U = rope.geometry.attributes.uv, CO = rope.geometry.attributes.color, end = Math.max(0.06, B.k) * n, sd = V3(), up = V3(), T = V3(), p = V3(), ref = V3(0, 0, 1);
  const pt = (x, o) => { const i = clamp(Math.floor(x), 0, n - 1); return o.copy(L[i]).lerp(L[i + 1], x - i); };
  for (let j = 0; j <= N; j++) {
    const x = j / N * end; pt(x, p); pt(Math.min(n, x + 0.8), T).sub(pt(Math.max(0, x - 0.8), up)).normalize(); up.copy(ref).addScaledVector(T, -ref.dot(T)).normalize(); ref.copy(up); sd.copy(T).cross(up);
    const left = (end - x) / n, r = ROPE_R * (1 + 0.16 * sstep(0.12, 0, B.lit ? 1 : left)) * (j === N ? 0.82 : 1), burn = B.lit ? sstep(0.11, 0.01, left) : 0;
    for (let i = 0; i <= S; i++) { const a = i / S * TAU, c = Math.cos(a), s = Math.sin(a), v = j * (S + 1) + i; O.setXYZ(v, up.x * c + sd.x * s, up.y * c + sd.y * s, up.z * c + sd.z * s); P.setXYZ(v, p.x + O.getX(v) * r, p.y + O.getY(v) * r, p.z + O.getZ(v) * r); U.setXY(v, i / S, x / n); CO.setXYZ(v, mix(1, 0.3, burn), mix(1, 0.13, burn), mix(1, 0.1, burn)); }
  }
  const v = (S + 1) * (N + 1); P.setXYZ(v, p.x + T.x * 0.012, p.y + T.y * 0.012, p.z + T.z * 0.012); O.setXYZ(v, T.x, T.y, T.z); U.setXY(v, 0.5, end / n); CO.setXYZ(v, 1, 1, 1); for (const a of [P, O, U, CO]) a.needsUpdate = true;
  rope.geometry.boundingBox = null; rope.geometry.boundingSphere = null;
  pt(end, spark.position).addScaledVector(T, 0.022);
}

// ---------- the calls the game needs
// setFuse(group, k, t): k = time left / 3 s, from 1 to 0. k = null puts the bomb out. t (seconds) only drives the flicker.
export function setFuse(g, k, t = 0) {
  const B = g.userData.bomb, J = g.userData.model.J, on = k !== null; B.lit = on; B.k = on ? clamp(k, 0, 1) : 1; B.spark.visible = on;
  const burnt = on ? 1 - B.k : 0, sec = burnt * FUSE_S, rate = sec < 1 ? 2 : sec < 2 ? 4 : 8, beat = on ? Math.pow(0.5 - 0.5 * Math.cos(sec * rate * TAU), 1.6) : 0; // 2, 4, 8 pulses a second, as now
  B.beat = beat; B.skin.bHeat.value = on ? 0.05 + 0.95 * Math.pow(burnt, 1.15) + beat * 0.05 : 0; B.skin.bFlash.value = beat * mix(0.05, 0.5, burnt * burnt);
  const swell = 1 + beat * mix(0.045, 0.13, burnt) + (sec > 2.4 ? (sec - 2.4) * 0.28 : 0); J.swell.scale.set(swell * (1 + beat * 0.02), swell, swell * (1 + beat * 0.02));
  const lift = on ? 0.004 + 0.034 * burnt * burnt + beat * mix(0.006, 0.024, burnt) : 0; J.lid.position.y = lift; B.core.scale.y = 1 + lift / 0.13; J.lid.rotation.set(Math.sin(t * 41) * 0.055 * burnt * burnt, 0, Math.sin(t * 33 + 1) * 0.055 * burnt * burnt);
  B.core.material.color.set(on ? '#ffb52a' : '#1a1036').lerp(new THREE.Color('#fff3b0'), on ? beat * 0.7 : 0);
  B.spark.scale.setScalar((1 + 0.22 * Math.sin(t * 47) + 0.12 * Math.sin(t * 71)) * mix(1, 1.35, burnt)); B.spark.userData.turn = Math.floor(t * 18) * 0.9;
  const [first, bits, z] = B.spark.geometry.userData.bits, p = B.spark.geometry.attributes.position; for (let i = 0; i < bits; i++) { const u = (t * 2.6 + i * 0.37) % 1, a = i * 2.4 + Math.floor(t * 2.6 + i * 0.37) * 1.7, r = 0.1 + u * 0.13, s = 0.017 * (1 - u), x = Math.sin(a) * r, y = Math.cos(a) * r; [[0, s], [s, 0], [0, -s], [-s, 0]].forEach((c, h) => p.setXYZ(first + i * 4 + h, x + c[0], y + c[1], z)); } p.needsUpdate = true;
  layFuse(g);
}
// settle(group): call after turning `spin`. Lifts the ball over its cap and folds the rope along the floor, so neither sinks in.
const _q = new THREE.Quaternion();
export function settle(g, floor = true) { const B = g.userData.bomb, J = g.userData.model.J; B.down.set(0, floor ? -1 : 0, 0); if (floor) B.down.applyQuaternion(_q.copy(J.spin.quaternion).invert()); J.spin.position.y = BOMB_R + (floor ? rideOf(B.down) : 0); layFuse(g); }

// ---------- the blast: ten curled puffs, a flash star and a ring. Everything is in metres, for a radius of 3.2
const PUFFS = 10;
function puffGeo() { // one curl of smoke seen from the front: a fat spiral that winds into its own middle, on a softly lobed cushion
  const P = [], O = [], I = [], R = 14, S = 4, F = (s) => { const a = 2.5 - s * TAU * 1.3, r = 0.07 + 0.5 * Math.pow(s, 0.95); return [Math.cos(a) * r, Math.sin(a) * r, 0.36 - 0.28 * s]; };
  for (let j = 0; j <= R; j++) { const s = Math.pow(j / R, 0.85), p = F(s), q = F(s + 0.01), l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l, w = mix(0.11, 0.4, s) * (s > 0.8 ? Math.sqrt(1 - Math.pow((s - 0.8) / 0.2, 2) * 0.95) : 1);
    for (let i = 0; i <= S; i++) { const a = i / S * Math.PI, c = Math.cos(a), h = Math.sin(a); P.push(p[0] + nx * c * w, p[1] + ny * c * w, p[2] + h * w * 0.9); O.push(nx * c, ny * c, h); } }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + 1, c = a + S + 1; I.push(a, b, c + 1, a, c + 1, c); }
  const b = P.length / 3, n = 18; P.push(0, 0, 0.1); O.push(0, 0, -1); for (let i = 0; i < n; i++) { const a = i / n * TAU, r = i % 3 ? 0.97 : 0.87; P.push(Math.cos(a) * r, Math.sin(a) * r, -0.05); O.push(0, 0, -1); I.push(b, b + 1 + i, b + 1 + ((i + 1) % n)); }
  return [P, O, I];
}
const puffMat = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uP: { value: Array.from({ length: PUFFS }, () => new THREE.Vector4()) }, uQ: { value: Array.from({ length: PUFFS }, () => new THREE.Vector3()) } },
  vertexShader: `attribute float puff; uniform vec4 uP[${PUFFS}]; uniform vec3 uQ[${PUFFS}]; varying vec3 vN; varying float vHot;
  void main() { int i = int(puff + 0.5); vec4 a = uP[i]; vec3 b = uQ[i]; float c = cos(b.x), s = sin(b.x); mat2 m = mat2(c, s, -s, c); vec3 p = position, n = normal; p.x *= b.z; n.x *= b.z; p.xy = m * p.xy; n.xy = m * n.xy; float k = a.w * length(modelMatrix[0].xyz);
  vec4 v = modelViewMatrix * vec4(a.xyz, 1.0); v.xyz += p * k; vN = n; vHot = b.y; gl_Position = projectionMatrix * v; }`,
  // two flat tones, light from the upper left; hot = fire colours, cold = smoke colours
  fragmentShader: `varying vec3 vN; varying float vHot; void main() { vec3 n = normalize(vN); float l = smoothstep(0.30, 0.36, dot(n, normalize(vec3(-0.45, 0.75, 0.6)))); float back = step(n.z, -0.2); 
  vec3 lit = mix(vec3(1.0, 0.90, 0.74), vec3(1.0, 0.70, 0.07), vHot), dark = mix(vec3(0.56, 0.40, 0.46), vec3(1.0, 0.17, 0.01), vHot); vec3 c = mix(mix(dark, lit, l), dark * mix(vec3(0.68, 0.58, 0.72), vec3(0.62, 0.5, 0.75), vHot), back); gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  }` });
const SPOT = (() => { const l = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; l.push([Math.sin(a) * (2.05 + (i % 2) * 0.25), 0.95 - (i % 2) * 0.27, Math.cos(a) * (2.05 + (i % 2) * 0.25), 1.18 - (i % 2) * 0.35]); } for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.8; l.push([Math.sin(a) * 1.15, 1.95 + (i % 2) * 0.2, Math.cos(a) * 1.15, 1.2]); } l.push([0, 2.4, 0, 1.0]); return l; })();
const RING_N = 36;
export function addBlast(M, parent = null, s = 1) {
  const j = M.joint('blast', parent); j.userData.rest.s.setScalar(s); j.scale.setScalar(s);
  const [P, O, I] = puffGeo(), PP = [], OO = [], II = [], ID = []; for (let i = 0; i < PUFFS; i++) { const b = PP.length / 3; PP.push(...P); OO.push(...O); II.push(...I.map((x) => x + b)); for (let k = 0; k < P.length / 3; k++) ID.push(i); }
  const g = geoOf(PP, II, { normal: [OO, 3], puff: [ID, 1] }); g.boundingBox = new THREE.Box3(V3(-BLAST_R, 0, -BLAST_R), V3(BLAST_R, 3.3, BLAST_R)); g.boundingSphere = new THREE.Sphere(V3(0, 1, 0), 4);
  const puffs = M.add(g, puffMat(), 'blast', { name: 'blastPuffs', shadow: false }); puffs.frustumCulled = false;
  const flash = faceCamera(M.add(starGeo([[9, 3.1, 1.5, '#ff8a1c'], [9, 2.3, 1.15, '#ffe04a', 0.17], [7, 1.35, 0.8, '#fffdf0', 0.1]]), starMat, 'blast', { p: [0, 1.0, 0], name: 'blastFlash', shadow: false, receive: false }));
  const RP = [], RC = [], RI = [], c = ['#fff6d8', '#ffc52e', '#ff6a1c'].map((x) => new THREE.Color(x)); for (let i = 0; i <= RING_N; i++) for (let k = 0; k < 3; k++) { RP.push(0, 0, 0); RC.push(c[k].r, c[k].g, c[k].b); } for (let i = 0; i < RING_N; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; RI.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const ring = M.add(geoOf(RP, RI, { normal: [RP.map((x, i) => (i % 3 === 1 ? 1 : 0)), 3], color: [RC, 3] }), starMat, 'blast', { name: 'blastRing', shadow: false, receive: false }); ring.frustumCulled = false; ring.geometry.boundingBox = new THREE.Box3(V3(-BLAST_R, 0, -BLAST_R), V3(BLAST_R, 0.1, BLAST_R));
  M.root.userData.blast = { puffs, flash, ring, j }; setBlast(M.root, -1); return j;
}
export const BLAST_S = 1.15;
// setBlast(group, u): u = seconds since the bang; before 0 and after 1.15 it is hidden
export function setBlast(g, u) {
  const { puffs, flash, ring, j } = g.userData.blast; j.visible = u >= 0 && u < BLAST_S; if (!j.visible) return;
  const f = u / 0.2; flash.visible = f < 1; if (flash.visible) { flash.scale.setScalar(Math.max(0.01, Math.sin(Math.min(1, f * 1.15 + 0.22) * Math.PI))); flash.userData.turn = u * 2; }
  const { uP, uQ } = puffs.material.uniforms, out = 1 - Math.pow(1 - clamp(u / 0.34, 0, 1), 3);
  SPOT.forEach(([x, y, z, r], i) => { const late = (i % 5) * 0.045, grow = 1 - Math.pow(1 - clamp((u - 0.02) / 0.26, 0, 1), 3), gone = sstep(0.62 + late, 0.98 + late, u), k = mix(0.2, 1, out), side = i % 2 ? 1 : -1; uP.value[i].set(x * k, mix(0.4, y, out) + u * 0.45 * (y > 1.5 ? 1 : 0.35), z * k, r * grow * (1 - gone)); uQ.value[i].set(side * (i * 1.3 - out * 1.2 - u * 0.7 - gone * 2.6), 1 - sstep(0.2 + late, 0.5 + late, u), side); });
  const r = BLAST_R * (1 - Math.pow(1 - clamp(u / 0.3, 0, 1), 3)), w = 0.62 * (1 - sstep(0.12, 0.8, u)); ring.visible = w > 0.01; const p = ring.geometry.attributes.position; for (let i = 0; i <= RING_N; i++) { const a = i / RING_N * TAU, s = Math.sin(a), c = Math.cos(a); [[0, 0.05], [0.5, 0.05 + w * 0.16], [1, 0.05]].forEach(([d, y], k) => { const q = Math.max(0, r - w * d); p.setXYZ(i * 3 + k, s * q, y, c * q); }); } p.needsUpdate = true;
}

// ---------- 0: on the ground
function buildBomb() { const M = bombModel(); addBlast(M, null, 0.3); return M.bake(); }
const reset = (g) => { const J = g.userData.model.rest(), B = g.userData.bomb; B.sway = 0; B.down.set(0, -1, 0); J.seat.visible = true; return J; };
const LIT0 = 0.5, BOOM = LIT0 + FUSE_S, BACK = BOOM + 1.5, LOOP = BACK + 0.9;
function pop(J, f) { J.seat.scale.setScalar(f < 1 ? Math.max(0.01, 1 + 2.2 * Math.pow(f - 1, 3) + 1.2 * Math.pow(f - 1, 2)) : 1); }
function animateBomb(g, t, { anim } = {}) {
  const J = reset(g), B = g.userData.bomb;
  if (anim === 'lit') {
    const u = t % LOOP, run = u - LIT0; setBlast(g, u - BOOM); if (u >= BOOM && u < BACK) { J.seat.visible = false; return; }
    B.sway = Math.sin(u * 9) * 0.05 * (run > 0 && run < 3 ? 1 : 0.3); setFuse(g, run >= 0 && run < FUSE_S ? 1 - run / FUSE_S : null, u); if (u >= BACK) pop(J, (u - BACK) / 0.35);
    if (run > 1.6 && run < 3) J.seat.position.x = Math.sin(u * 52) * 0.006 * (run - 1.6); return;
  }
  setBlast(g, -1);
  if (anim === 'roll') { const a = Math.sin(t * 0.9) * TAU; J.seat.position.x = 0; J.spin.rotation.x = a; setFuse(g, null, t); settle(g); return; }
  J.spin.rotation.z = Math.sin(t * 1.5) * 0.05; J.spin.rotation.x = Math.sin(t * 1.1 + 1) * 0.03; B.sway = Math.sin(t * 1.5 - 0.7) * 0.11; setFuse(g, null, t);
}
// ---------- 1: carried
const HOLD = [0, 0.61, 0.6];
function buildCarried() { const M = new K.Model('carriedBomb'), pip = makePip(); M.joint('pip'); M.J.pip.add(pip.root); M.joint('hold'); bombModel(M, 'hold'); M.root.userData.pip = pip; return M.bake(); }
function animateCarried(g, t, { dt = 1 / 60 } = {}) {
  const J = reset(g), pip = g.userData.pip, B = g.userData.bomb, u = t % FUSE_S; pip.pose(t, 'carry', dt);
  // his arms are too short to reach over that hat, so he hugs the bomb to his chest, tipped away from his face
  B.sway = Math.sin(t * 6) * 0.06; setFuse(g, 1 - u / FUSE_S, t); const bob = Math.sin(t * 2.1) * 0.008; J.hold.position.set(0, HOLD[1] - BOMB_R + bob, HOLD[2]); J.spin.rotation.set(0.62, 0, -0.2);
  const k = J.swell.scale.y - 1; J.seat.position.set(0, -k * BOMB_R, k * BOMB_R * 0.8);
  for (const [n, s] of [['L', -1], ['R', 1]]) pip.reach(n, V3(s * 0.32, HOLD[1] - 0.02 + bob, HOLD[2] - 0.1));
}
// ---------- 2: the explosion at full size
function buildBoom() { const M = bombModel(); addBlast(M); return M.bake(); }
const BOOM_LOOP = 2.6;
function animateBoom(g, t) { const J = reset(g), u = t % BOOM_LOOP; setBlast(g, u - 0.12); J.seat.visible = u < 0.12 || u > 1.6; if (!J.seat.visible) return; setFuse(g, u < 0.12 ? 0.04 * (1 - u / 0.12) : u > 2.1 ? mix(0.17, 0.04, (u - 2.1) / 0.5) : null, u); if (u > 1.6) pop(J, (u - 1.6) / 0.35); }

const BODY = { type: 'sphere', size: [BOMB_R], pos: [0, BOMB_R, 0], note: 'the ball: rolls, bumps, can be carried' };
export default {
  id: 'base_bomb', label: 'Fuse Bomb', family: 'Props',
  blurb: 'A heavy toy bomb in navy enamel with a brass cap and a fat rope fuse, instead of the plain black ball. The spark eats the rope in three seconds while the lid rattles open and the shell turns red hot from the seam.',
  build: buildBomb, animate: animateBomb, anims: ['idle', 'lit', 'roll'], hitbox: [BODY],
  views: [
    { label: 'On the ground', build: buildBomb, animate: animateBomb, anims: ['idle', 'lit', 'roll'], hitbox: [BODY] },
    { label: 'Carried', build: buildCarried, animate: animateCarried, anims: ['carried'], hitbox: [{ ...BODY, pos: HOLD }] },
    { label: 'Explosion', build: buildBoom, animate: animateBoom, anims: ['boom'], hitbox: [BODY, { type: 'sphere', size: [BLAST_R], pos: [0, BOMB_R, 0], sensor: true, note: 'the blast, radius 3.2 m' }] },
  ],
  notes: 'Node `spin` (at y 0.32) is still the one the game rolls. setFuse(group, k, t): k = fuseT / 3 from 1 to 0, null = not lit; it does the rope, spark, heat, swelling and lid, so drop the visScale pulse and hitFlash in props.js for this prop. '
    + 'ROLLING: the body rolls as a 0.32 sphere. The rope is limp: after turning `spin`, call settle(group) (pass false in the air or in hands). It folds the rope flat along the floor and lifts the ball up to 7 cm as the fat cap passes underneath, a small toy-like bump that is only visual; the hitbox stays the plain sphere. '
    + 'BLAST: addBlast(model) once, then setBlast(group, seconds since the bang), 1.15 s long, 3.2 m radius, always faces the camera; one pooled blast can serve every bomb. In the first view the blast is shown at 0.3 size so it fits the picture. '
    + 'CARRIED: Pip cannot reach over his own hat (his hands stop beside his cheeks in the carry pose), so this view hugs the bomb to his chest. For true overhead carrying the game would need longer arms or a hands-off float.',
};
