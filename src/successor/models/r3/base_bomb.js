// Bomb: the classic one. A smooth round blue-black ball, one plain steel neck and a short thick cord with a yellow tip.
// Lit, the tip is gone, the cord burns down to the neck and the ball flushes red in a quickening pulse.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { BLAST_R, BLAST_S, addBlast, setBlast } from './_base_bomb_blast.js';
export { BLAST_R, BLAST_S, addBlast, setBlast };
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const BOMB_R = 0.32, FUSE_S = 3;
const R = BOMB_R;

// ---------- colours: one each for ball, neck, cord and tip, and shades of them. No textures
const IRON = '#1b213c', HOT = '#f02318', STEEL = '#a9b5c6', CORD = '#d6994f', TIP = '#ffcf33', CHAR = '#3a2430';
const rgb = (c, k = 1) => new THREE.Color(c).toArray().map((x) => x * k);
const GROOVE = [0.50, 0.36, 0.30]; // the shade between two strands: the cord's own colour, darker and redder
// what a part is made of: x iron, y steel (cord and tip are neither)
const IRON_F = [1, 0], STEEL_F = [0, 1];

function bombMat() {
  const m = K.mat('#ffffff', { finish: 'metal', rim: 0, spec: 0, env: 0, unique: true, vertexColors: true }), u = { uHeat: { value: 0 }, uHot: { value: new THREE.Color(HOT) } };
  m.userData.bomb = u; m.shadowSide = THREE.FrontSide;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec2 fin; varying vec2 vFin; varying vec3 vUp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = fin; vUp = normalMatrix * vec3(0.0, 1.0, 0.0);');
    s.fragmentShader = 'varying vec2 vFin; varying vec3 vUp; uniform float uHeat; uniform vec3 uHot;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uHot, uHeat * vFin.x);`)
      .replace('#include <opaque_fragment>', `{
        vec3 bN = normalize(normal), bV = normalize(vViewPosition), bL = normalize((viewMatrix * vec4(0.4, 0.8, 0.45, 0.0)).xyz); float bK = 1.0;
        #if NUM_DIR_LIGHTS > 0
          bL = directionalLights[0].direction; bK = clamp(dot(directionalLights[0].color, vec3(0.42)), 0.0, 1.0);
        #endif
        vec3 bH = normalize(bL + bV); float bD = dot(bN, bL), bS = dot(bN, bH);
        // iron: one long soft slope from a deep violet-blue shade to a slightly lighter side, then one small highlight that follows the eye
        vec3 iron = outgoingLight * mix(vec3(0.62, 0.58, 0.80), vec3(1.0), smoothstep(-0.75, 0.35, bD)) + diffuseColor.rgb * bK * (0.08 + mix(1.0, 0.25, uHeat) * smoothstep(0.1, 1.0, bD) + 0.35 * uHeat);
        float gl = smoothstep(0.972, 0.994, bS); iron = mix(iron, vec3(0.90, 0.94, 1.0), 0.95 * bK * gl * gl * gl);
        // steel: a dark band beside a bright one, upright along the neck whichever way it is turned
        vec3 up = normalize(vUp), side = normalize(cross(up, bV)); float to = dot(bL, side), x = dot(bN, side) - 0.55 * to, wall = 1.0 - smoothstep(0.5, 0.95, abs(dot(bN, up)));
        float far = x > 0.0 ? smoothstep(0.3, -0.3, to) : smoothstep(-0.3, 0.3, to), ax = abs(x); // the dark one lies on the side away from the light
        float band = 0.98 + 0.42 * smoothstep(0.34, 0.12, ax) - 0.50 * far * smoothstep(0.26, 0.44, ax) * smoothstep(0.98, 0.62, ax);
        vec3 steel = mix(outgoingLight, diffuseColor.rgb * band * mix(0.35, 1.0, bK), wall);
        outgoingLight = mix(mix(outgoingLight, steel, vFin.y), iron, vFin.x);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'base_bomb_mid'; return m;
}

// ---------- ball and neck: strips of [radius, height, normal r, normal y]. The neck's faces share edges but not normals, so they stay crisp
class Turned {
  constructor() { this.P = []; this.N = []; this.C = []; this.F = []; this.I = []; }
  strip(L, seg, color, fin) {
    const b = this.P.length / 3, w = seg + 1;
    for (const [r, y, nr, ny] of L) for (let i = 0; i <= seg; i++) { const a = (i % seg) / seg * TAU, s = Math.sin(a), c = Math.cos(a); this.P.push(r * s, y, r * c); this.N.push(nr * s, ny, nr * c); this.C.push(...color); this.F.push(...fin); }
    for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < seg; i++) { const a = b + j * w + i, d = a + w; if (L[j][0] > 1e-5) this.I.push(a, d, a + 1); if (L[j + 1][0] > 1e-5) this.I.push(a + 1, d, d + 1); }
  }
  geo() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.P, 3)); g.setAttribute('normal', new F(this.N, 3)); g.setAttribute('color', new F(this.C, 3)); g.setAttribute('fin', new F(this.F, 2)); g.setIndex(this.I); return g; }
}
const SEG = 48, NECK_R = 0.136, NECK_TOP = 0.392, BEVEL = 0.010, JOIN = Math.asin(NECK_R / 0.32); // the ball starts exactly where the neck stands on it
function bodyGeo() {
  const m = new Turned(), c = rgb(STEEL), q = Math.SQRT1_2, r = NECK_R - BEVEL, y = NECK_TOP - BEVEL, N = 21, LOW = 16;
  const at = (i) => { const p = mix(JOIN, Math.PI, i / N), k = i < N ? 1 : 0; return [Math.sin(p) * R * k, Math.cos(p) * R, Math.sin(p) * k, Math.cos(p)]; };
  const run = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => at(a + i));
  m.strip(run(0, LOW), SEG, rgb(IRON), IRON_F); const top = LOW * (SEG + 1), low = m.P.length / 3; m.strip(run(LOW + 1, N), SEG / 2, rgb(IRON), IRON_F);
  for (let i = 0; i <= SEG; i++) m.C.splice(i * 3, 3, ...rgb(IRON, 0.4)); // the seat: the ball darkens where the neck presses on it
  for (let i = 0; i < SEG / 2; i++) { const a = top + i * 2, b = low + i; m.I.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2); } // half the columns underneath, where the outline never lies
  const cap = m.P.length / 3; m.strip([[r, NECK_TOP, 0, 1]], SEG, c, STEEL_F); for (let i = 1; i < SEG - 1; i++) m.I.push(cap, cap + i, cap + i + 1);
  m.strip([[r, NECK_TOP, q, q], [NECK_R, y, q, q]], SEG, rgb(STEEL, 1.25), STEEL_F);
  m.strip([[NECK_R, y, 1, 0], [NECK_R, Math.cos(JOIN) * R, 1, 0]], SEG, c, STEEL_F);
  return m.geo();
}

// ---------- the fuse: three plump strands laid round each other, and its end. The mesh lines run along the strands. Every ring knows its place along
// the cord; burning only moves the rings past the burnt end back onto it
const LINE = new THREE.CatmullRomCurve3([V3(-0.01, 0.375, 0), V3(0.002, 0.450, 0), V3(0.048, 0.505, 0), V3(0.118, 0.510, 0), V3(0.178, 0.468, 0)], false, 'centripetal');
const NR = 12, NT = 18, CR = 17, HEAD = 7, FROM = 0.34, CORD_R = 0.037, TURNS = 1.15; // points round the cord and round the tip, rings of cord, rings of the end, how much is left at the bang
// how far out and which way the cord's skin faces at each of its points: three round strands, four points each, the first in the groove
const STRAND = Array.from({ length: NR }, (_, k) => { const h = Math.abs((k % 4) / 4 * 2 - 1), g = k % 4 === 0; return { a: k / NR * TAU, r: CORD_R * (g ? 0.74 : 1 - 0.05 * h), g }; });
// the end, as [along in metres, radius, slope]: a round yellow tip, or a burnt stub. Both start inside the cord
const BALL = 0.045, DIPPED = Array.from({ length: HEAD }, (_, i) => { const a = mix(2.5, 0.12, i / (HEAD - 1)); return [0.029 + Math.cos(a) * BALL, Math.sin(a) * BALL, Math.cos(a) / Math.sin(a)]; });
const BURNT = [[-0.004, 0.024, -3], [0.001, 0.036, -0.6], [0.010, 0.036, 0], [0.019, 0.033, 0.4], [0.025, 0.027, 1], [0.029, 0.018, 2.2], [0.031, 0.008, 5]];
const fp = V3(), ft = V3(), fn = V3(), fz = V3(0, 0, 1), fq = V3(), fr = V3();
function layFuse(g, cut, lit) {
  const { position: P, normal: N, color: C } = g.attributes, end = lit ? BURNT : DIPPED; let i = 0;
  const frame = (v, off) => { LINE.getPointAt(clamp(v, 0, 1), fp); LINE.getTangentAt(clamp(v, 0, 1), ft); fp.addScaledVector(ft, off); fn.crossVectors(ft, fz).normalize(); };
  const out = (a) => fq.copy(fz).multiplyScalar(Math.cos(a)).addScaledVector(fn, Math.sin(a));
  const cord = rgb(CORD), groove = cord.map((x, k) => x * GROOVE[k]), tip = rgb(lit ? CHAR : TIP);
  for (let j = 0; j < CR; j++) {
    const v = Math.min(j / (CR - 1), cut), full = sstep(0.01, 0.15, cut - v); frame(v, 0); // the strands run together where they enter the tip
    for (let k = 0; k < NR; k++) {
      const q = STRAND[k], a = q.a + v * TURNS * TAU, r = mix(CORD_R * 0.78, q.r, full), mid = (Math.floor(k / 4) + 0.5) / 3 * TAU + v * TURNS * TAU; out(a); P.setXYZ(i, fp.x + fq.x * r, fp.y + fq.y * r, fp.z + fq.z * r);
      if (!q.g) { fr.copy(fq).multiplyScalar(q.r); out(mid); fr.addScaledVector(fq, -0.42 * CORD_R).normalize(); } else fr.copy(fq); // each strand is lit as a round thing of its own
      N.setXYZ(i, fr.x, fr.y, fr.z); C.setXYZ(i, ...(q.g ? groove.map((x, n) => mix(cord[n], x, full)) : cord)); i++;
    }
  }
  for (const [o, r, sl] of end) { frame(cut, o); for (let k = 0; k < NT; k++) { out(k / NT * TAU); P.setXYZ(i, fp.x + fq.x * r, fp.y + fq.y * r, fp.z + fq.z * r); fq.addScaledVector(ft, sl).normalize(); N.setXYZ(i, fq.x, fq.y, fq.z); C.setXYZ(i, ...tip); i++; } }
  P.needsUpdate = N.needsUpdate = C.needsUpdate = true; LINE.getPointAt(cut, fp); LINE.getTangentAt(cut, ft); return fp.addScaledVector(ft, end[HEAD - 1][0] * 0.7);
}
function fuseGeo() {
  const n = CR * NR + HEAD * NT, g = new THREE.BufferGeometry(), I = [], put = (k, w) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w), w));
  const tube = (b, rings, m) => { for (let j = 0; j < rings - 1; j++) for (let k = 0; k < m; k++) { const a = b + j * m + k, c = b + j * m + (k + 1) % m; I.push(a, c, a + m, c, c + m, a + m); } };
  put('position', 3); put('normal', 3); put('color', 3); put('fin', 2); tube(0, CR, NR); tube(CR * NR, HEAD, NT);
  const e = n - NT; for (let k = 1; k < NT - 1; k++) I.push(e, e + k, e + k + 1);
  g.setIndex(I); layFuse(g, 1, false); g.computeBoundingSphere(); g.boundingBox = new THREE.Box3(V3(-0.06, 0.36, -0.06), V3(0.26, 0.56, 0.06)); return g;
}

// ---------- the flame: one leaning drop in two flat tones
function flameGeo() {
  const P = [], N = [], I = [], prof = [[0, -0.044], [0.030, -0.036], [0.051, -0.014], [0.058, 0.012], [0.052, 0.040], [0.035, 0.074], [0.015, 0.112], [0, 0.142]], seg = 12;
  prof.forEach(([r, y], j) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU, p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(prof.length - 1, j + 1)], n = V3(p1[1] - p0[1], -(p1[0] - p0[0]), 0).normalize(); P.push(Math.sin(a) * r, y, Math.cos(a) * r); N.push(Math.sin(a) * n.x, n.y, Math.cos(a) * n.x); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg; if (j) I.push(a, b, c); if (j < prof.length - 2) I.push(b, d, c); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setIndex(I); return g;
}
function flameMat() {
  const m = new THREE.MeshBasicMaterial({ color: '#ff7a14' }), u = { uT: { value: 0 }, uHeart: { value: new THREE.Color('#ffe45c') } }; m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform float uT; varying vec3 vNv; varying vec3 vPv; varying float vY;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; vY = position.y;
      float h = clamp(position.y / 0.14, 0.0, 1.0); transformed.x += h * h * (0.035 * sin(uT * 15.0 - position.y * 22.0) - 0.02); transformed.z += h * h * 0.03 * cos(uT * 12.0 - position.y * 20.0);
      vNv = normalize(normalMatrix * normal); vPv = (modelViewMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = 'uniform vec3 uHeart; varying vec3 vNv; varying vec3 vPv; varying float vY;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      float f = abs(dot(normalize(vNv), normalize(vPv))) - smoothstep(0.0, 0.12, vY) * 0.45; outgoingLight = mix(outgoingLight, uHeart, smoothstep(-0.7, 0.7, (f - 0.66) / max(fwidth(f), 1e-4)));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'base_bomb_flame2'; return m;
}

// joints: seat > swell (at the floor) > spin (centre of the ball, the one the game rolls) > flame (rides the burning end)
const GEO = {};
function bombModel(M = new K.Model('bomb'), parent = null, base = [0, 0, 0]) {
  M.joint('seat', parent, base); M.joint('swell', 'seat'); M.joint('spin', 'swell', [0, R, 0]); M.joint('flame', 'spin', [0.24, 0.49, 0]);
  const m = bombMat(); M.add(GEO.body ??= bodyGeo(), m, 'spin', { name: 'bombBody', receive: false }); const fuse = M.add(fuseGeo(), m, 'spin', { name: 'bombFuse', receive: false }); fuse.frustumCulled = false;
  const fm = flameMat(), flame = M.add(GEO.flame ??= flameGeo(), fm, 'flame', { name: 'bombFlame', shadow: false, receive: false }); flame.visible = false;
  M.root.userData.bomb = { heat: m.userData.bomb.uHeat, fuse: fuse.geometry, flame, time: fm.userData.u.uT, cut: 1, lit: false }; return M;
}

// ---------- the calls the game needs
// setFuse(group, k, t): k = time left / 3 s, from 1 to 0; null = not lit. t (seconds) only moves the flame
export function setFuse(g, k, t = 0) {
  const B = g.userData.bomb, J = g.userData.model.J, on = k !== null, s = on ? (1 - clamp(k, 0, 1)) * FUSE_S : 0, left = FUSE_S - s;
  const cut = on ? mix(1, FROM, s / FUSE_S) : 1; if (cut !== B.cut || on !== B.lit) { J.flame.position.copy(layFuse(B.fuse, cut, on)); B.cut = cut; B.lit = on; }
  const beat = on ? Math.pow(0.5 - 0.5 * Math.cos(TAU * (s + 0.5 * s * s)), 1.5) : 0; // one beat a second at first, four at the end
  const last = on ? sstep(0.16, 0.02, left) : 0, u = s / FUSE_S;                       // the held breath: it stays red and draws in
  B.heat.value = Math.max(beat * mix(0.75, 1, u), last);
  const w = beat * mix(0.03, 0.085, u); J.swell.scale.set(1 + w * (1 - last) - 0.1 * last, 1 + w * 0.8 * (1 - last) - 0.16 * last, 1 + w * (1 - last) - 0.1 * last);
  B.flame.visible = on; B.time.value = t; const f = mix(1, 1.35, u) * (on ? sstep(-0.02, 0.12, s) : 1); J.flame.scale.set(f * (1 + 0.06 * Math.sin(t * 23)), f * (1 + 0.13 * Math.sin(t * 17 + 2)), f * (1 + 0.06 * Math.sin(t * 23)));
}
// settle(group): call after turning `spin` on the floor. Lifts the ball while the neck passes underneath
const d = V3();
export function settle(g, floor = true) { const { spin } = g.userData.model.J; d.set(0, 1, 0).applyQuaternion(spin.quaternion); spin.position.y = R + (floor ? Math.max(0, -d.y * (NECK_TOP - BEVEL) + Math.sqrt(Math.max(0, 1 - d.y * d.y)) * NECK_R - R, -d.y * NECK_TOP + Math.sqrt(Math.max(0, 1 - d.y * d.y)) * (NECK_R - BEVEL) - R) : 0); }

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
const HOLD = V3(0, 0.61, 0.575), STRETCH = 1.34, S = V3(), C = V3(), U = V3(), W = V3();
const PALM = 0.085; // half a mitten, less a little squeeze
// worried: wide whites, small pupils fixed on the bomb, lids that slope away, mouth turned down. Painted over his own face, so his colours follow
function worried(face) {
  const c = document.createElement('canvas'), n = c.width = c.height = face.image.width, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(face.image, 0, 0);
  const d = g.getImageData(n / 2, Math.round(n * 0.38), 1, 1).data, skin = `rgb(${d[0]},${d[1]},${d[2]})`; g.translate(n / 2, n / 2); g.scale(n / 2.4, -n / 2.4); g.lineCap = g.lineJoin = 'round';
  for (const s of [-1, 1]) { g.save(); g.translate(s * 0.335, 0.08); K.oval(g, 0, 0, 0.225, 0.315, skin); K.oval(g, 0, 0, 0.21, 0.30, '#ffffff'); K.oval(g, -s * 0.030, -0.085, 0.086, 0.125, '#15152a'); K.oval(g, -s * 0.030 + 0.026, -0.035, 0.032, 0.038, '#ffffff'); K.poly(g, [[-s * 0.26, 0.36], [-s * 0.20, 0.255], [s * 0.02, 0.215, s * 0.25, 0.02], [s * 0.30, 0.36]], skin); K.line(g, [[-s * 0.155, 0.235], [s * 0.05, 0.195, s * 0.195, 0.075]], '#15152a', 0.032); g.restore(); }
  K.oval(g, 0, -0.485, 0.175, 0.07, skin); K.line(g, [[-0.115, -0.535], [0, -0.425, 0.115, -0.535]], '#15152a', 0.05);
  const t = face.clone(); t.image = c; t.needsUpdate = true; return t;
}
// both mittens go as far under and round the front of the ball as his arms allow, and rest exactly on it
function hug(g, t, left = FUSE_S) {
  const { pip, bomb } = g.userData, J = pip.joints, r = R * bomb.userData.model.J.swell.scale.x, fear = sstep(1.1, 0.8, left), b = Math.sin(t * 2.1) * 0.006 + fear * Math.sin(t * 55) * 0.004;
  J.hips.position.y = pip.D.hip; J.spine.rotation.set(0.10 - fear * 0.05, 0, 0); J.head.rotation.set(-0.16 - fear * 0.07 + b, Math.sin(t * 0.7) * 0.06 * (1 - fear), fear * Math.sin(t * 40) * 0.012);
  if (fear > 0.5) pip.rig.headMat.map = g.userData.worry ??= worried(pip.rig.faces[0]);
  bomb.rotation.y = -0.55; bomb.position.set(0, HOLD.y - R + b, HOLD.z);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const arm = J['arm' + k], hand = J['hand' + k]; arm.position.z = 0.075; arm.scale.y = STRETCH; hand.scale.y = 1 / STRETCH; g.updateMatrixWorld(true);
    arm.getWorldPosition(S); g.worldToLocal(S); pip.J['hand' + k].localToWorld(C.set(0, 0, 0)); g.worldToLocal(C); const L = C.distanceTo(S), rho = r + PALM; C.set(HOLD.x, HOLD.y + b, HOLD.z);
    U.copy(C).sub(S); const D = U.length(); U.divideScalar(D); const q = clamp((L * L - rho * rho + D * D) / (2 * D), -L, L), h = Math.sqrt(L * L - q * q); W.set(s * 0.5, -0.7, 0.8).addScaledVector(U, -W.dot(U)).normalize();
    pip.reach(k, g.localToWorld(S.addScaledVector(U, q).addScaledVector(W, h)));
  }
}
function buildCarried() { const g = new THREE.Group(), pip = makePip(), bomb = build(); g.add(pip.root, bomb); Object.assign(g.userData, { pip, bomb }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }
function animateCarried(g, t, { dt = 1 / 60 } = {}) {
  const { pip, bomb } = g.userData; pip.pose(t, 'carry', dt); const J = bomb.userData.model.rest(); bomb.userData.bomb.cut = -1; setFuse(bomb, 1 - (t % FUSE_S) / FUSE_S, t); hug(g, t, FUSE_S - t % FUSE_S); // the mittens follow the swelling
  J.seat.position.y = -(J.swell.scale.y - 1) * R; // in his hands it swells from the middle
}

const BODY = { type: 'sphere', size: [R], pos: [0, R, 0], note: 'the ball: rolls, bumps, can be carried' };
export default {
  id: 'base_bomb', label: 'Bomb', family: 'Props', old: 'base_bomb',
  blurb: 'A round blue-black bomb with a steel neck and a short cord fuse with a yellow tip.',
  build, animate, anims: ['idle'], hitbox: [BODY],
  views: [
    { label: 'On the ground' },
    { label: 'Lit', build: withBlast(0.3), animate: animateLit, anims: ['fuse', 'explode'] },
    { label: 'Carried', build: buildCarried, animate: animateCarried, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, { ...BODY, pos: HOLD.toArray() }] },
    { label: 'Explosion, real size', build: withBlast(1), animate: (g, t) => animateLit(g, t + 0.4, { anim: 'explode' }), anims: ['explode'], old: false, hitbox: [{ type: 'sphere', size: [BLAST_R], pos: [0, R, 0], sensor: true, note: 'the blast, radius 3.2 m' }] },
  ],
  notes: 'Node "spin" (y 0.32) is the one the game rolls. setFuse(group, k, t): k = fuseT / 3 from 1 to 0, null = not lit; it does the flame, the burning cord, colour and swelling, so drop the visScale pulse and hitFlash for this prop. '
    + 'After turning "spin" on the floor call settle(group): it lifts the ball up to 9 cm while the neck passes under. The hitbox stays the plain sphere. '
    + 'addBlast(model) once, then setBlast(group, seconds since the bang), 0.88 s long, 3.2 m; one pooled blast can serve every bomb. The blast (_base_bomb_blast.js) is two draws, about 150 triangles, needs WebGL 2 and an ordinary depth buffer (each puff is a ball worked out in the shader), and skips a puff the camera is inside of. In the Lit view the blast is drawn at 0.3 size to fit the picture. '
    + 'There are no textures. The bomb is about 2,450 triangles in one material (two draws), most of them in the ball so that its outline stays round, plus the flame while lit. '
    + 'Carried upright, centre (0, 0.61, 0.575) from his feet; to get his mittens under the front his arms are 1.34 times as long and his shoulders come 9 cm forward in this pose. In the last second he wears the worried face painted by worried().',
};
