// Barrel: the wooden crate's sibling. Fourteen staves, two recessed board heads and two flat iron hoops. One mesh, one painted texture, one draw call.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix } = K;
const HALF = 0.47, H = HALF * 2, BELLY = 0.42, END = 0.345, STAVES = 14, SEG = STAVES * 2;   // half height, height, widest and end radius, staves, sides of the outline
const Rof = (d) => BELLY - (BELLY - END) * Math.abs(d / HALF) ** 2.1;                       // radius at a distance d from the middle
const HOOP = [0.226, 0.316], IRON = 0.015;                                                 // a hoop at each quarter: from, to (heights from the middle). Thickness of the band
const HEAD = 0.415, WALL = 0.046, CHIP = 0.012;                                             // height of the sunken head, thickness of a stave, bevel on the chime

// Main colours (the crate's own four, and iron). Everything else is one of these laid over another
const FRAME = '#b0783e', BOARD = '#dea75f', DARK = '#6b3a17', LIGHT = '#ffdf9c', STEEL = '#5a6d8f';
const STEEL_D = '#363d62', STEEL_L = '#c9dcff';                                             // STEEL in shade (towards violet), STEEL in light

// ---------- the painted sheet, 128 x 256. 141 pixels a metre along the staves, as on the crate
const PX = 132 / H, CUT = [134, 143], INNER = [143.5, 147], BAND = [153, 163], LAPY = 180, SHINE = 169, DISC = [42, 215]; // rows: staves 0 to 132, cut ends, inside of the chime, hoop, light on iron, head
const RIM = Rof(HALF - CHIP) - WALL, HPX = 40 / RIM, BW = 20 / HPX;                        // radius of the head, its pixels a metre, width of its boards
const uv = (x, y) => [x / 128, 1 - y / 256], vOf = (d) => 66 - d * PX;
function paintSheet(g) {
  const r = K.rng(12), box = (x, y, w, h, f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); };
  const fill = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const fade = (x, y, w, h, c, a, b, across) => { const q = across ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, K.hex(c, a)); q.addColorStop(1, K.hex(c, b)); fill(x, y, w, h, q); };
  // the crate's long soft strokes: a along the board, y across it
  const grain = (put, len, y0, h, n, k = 1) => { for (let i = 0; i < n; i++) {
    const y = y0 + h * (i + 0.5 + (r() - 0.5) * 0.5) / n, a = -30 + r() * len * 0.5, b = a + len * (0.55 + r() * 0.5), w = (r() - 0.5) * 3, c = i % 2 ? LIGHT : DARK;
    for (const [lw, al] of [[3.4, 0.07], [2.1, 0.1], [1, 0.12]]) K.poly(g, [put(a, y), [...put(mix(a, b, 0.4), y + w - lw), ...put(b, y)], [...put(mix(a, b, 0.6), y + w + lw), ...put(a, y)]], K.hex(c, al * k));
  } };
  fill(0, 0, 128, 256, FRAME);
  // four staves, three times round the barrel
  for (let i = 0; i < 4; i++) box(i * 32, 0, 32, 133, () => {
    const x = i * 32; fill(x, 0, 32, 133, K.hex(BOARD, [0.5, 0.2, 0.72, 0.36][i])); grain((a, b) => [b, a], 133, x + 4, 24, 5, 0.8);
    fade(x, 0, 7, 133, DARK, 0.3, 0, true); fade(x + 25, 0, 7, 133, DARK, 0, 0.3, true);          // the stave turns away at both sides
    fill(x + 1.4, 0, 1.6, 133, K.hex(LIGHT, 0.6)); fill(x + 29, 0, 1.6, 133, K.hex(LIGHT, 0.3)); // light on its two cut edges
    fill(x, 0, 1.4, 133, DARK); fill(x + 30.6, 0, 1.4, 133, DARK);
  });
  for (const s of [-1, 1]) {
    for (const [d, e] of [[HOOP[0], -1], [HOOP[1], 1]]) { const y = vOf(s * d), k = -s * e * 6; k > 0 ? fade(0, y, 128, k, DARK, 0.62, 0) : fade(0, y + k, 128, -k, DARK, 0, 0.62); }
    const y = vOf(s * HALF); fill(0, s > 0 ? y : y - 1.6, 128, 1.6, K.hex(LIGHT, 0.4));
  }
  // cut ends of the staves, paler, with a joint between each pair; under them the inside of the chime
  fill(0, CUT[0] - 1, 128, 10, BOARD); fill(0, CUT[0] - 1, 128, 10, K.hex(LIGHT, 0.22)); fill(0, 143, 128, 8, FRAME); fade(0, 143, 128, 5, DARK, 0.25, 0.78); fill(0, 148, 128, 3, K.hex(DARK, 0.78));
  for (let i = 0; i <= 4; i++) { fill(i * 32 - 0.8, CUT[0] - 1, 1.6, 18, K.hex(DARK, 0.8)); }
  // iron: a plain stretch, and a stretch where the band overlaps itself and is riveted
  box(0, 151, 128, 14, () => {
    fill(0, 151, 128, 14, STEEL); fade(0, 157, 128, 8, STEEL_D, 0, 0.55); fill(0, 151, 128, 3.2, K.hex(STEEL_L, 0.55)); fill(0, 162.2, 128, 3, K.hex(STEEL_D, 0.6));
  });
  box(88, 175, 40, 34, () => {
    const at = (v) => LAPY + (v - BAND[0]) * 2.4; fill(88, 175, 40, 34, STEEL); g.imageSmoothingEnabled = true; g.drawImage(g.canvas, 4, 151, 40, 14, 88, at(151), 40, 14 * 2.4); // an enlarged copy of the plain stretch, so the two meet without a seam
    fill(118, 175, 1.8, 34, STEEL_D); fill(116.2, 175, 1.8, 34, K.hex(STEEL_L, 0.8));
    for (const x of [100, 110.5]) { K.oval(g, x + 0.5, at(158) + 0.9, 4.3, 3.7, K.hex(STEEL_D, 0.9)); K.oval(g, x, at(158), 3.4, 2.8, STEEL); K.oval(g, x - 0.5, at(158) - 0.6, 2.2, 1.7, STEEL_L); }
  });
  // the light that slides over the iron as it turns: dark, a broad cool sheen with a hard edge, dark, a thin bounce
  { const q = g.createLinearGradient(0, 0, 128, 0); for (const [t, c] of [[0, 0.62], [0.1, 0.66], [0.17, 0.32], [0.45, 0.4], [0.62, 0.5], [0.68, 0.95], [0.77, 1], [0.81, 0.58], [1, 0.5]]) { const v = Math.round(c * 255); q.addColorStop(t, `rgb(${v},${v},${v})`); } fill(0, 165, 128, 9, q); }
  // the head: four boards let into the staves
  box(0, 174, 86, 82, () => {
    const [cx, cy] = DISC, bw = 20; fill(0, 174, 86, 82, BOARD);
    for (let i = 0; i < 4; i++) { const y = cy + (i - 2) * bw; box(0, y, 86, bw, () => { fill(0, y, 86, bw, K.hex(i % 2 ? LIGHT : DARK, [0.05, 0.12, 0.07, 0.03][i])); grain((a, b) => [a, b], 90, y + 2, bw - 4, 4); }); }
    for (let i = -1; i < 2; i++) { const y = cy + i * bw; fade(0, y - 4, 86, 4, DARK, 0, 0.22); fill(0, y - 0.9, 86, 1.8, K.hex(DARK, 0.72)); fill(0, y + 0.9, 86, 1.2, K.hex(LIGHT, 0.55)); }
    const R = 40, q = g.createRadialGradient(cx, cy, R - 9, cx, cy, R); q.addColorStop(0, K.hex(DARK, 0)); q.addColorStop(0.6, K.hex(DARK, 0.25)); q.addColorStop(1, K.hex(DARK, 0.72)); fill(0, 174, 86, 82, q);
  });
}

// ---------- the shape. A corner is { p, n, t: [u, v], c: brightness }, heights counted from the middle of the belly
const F32 = (a, s) => new K.THREE.Float32BufferAttribute(a, s), shade = (c) => [c, c * mix(0.8, 1, c), c * mix(0.62, 1, c)]; // darker means redder, as on the crate
function skin() { const P = [], N = [], T = [], C = []; return {
  tri(...q) { for (const o of q) { P.push(o.p.x, o.p.y, o.p.z); N.push(o.n.x, o.n.y, o.n.z); T.push(...o.t); C.push(...shade(o.c ?? 1)); } },
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); },
  done(y = 0) { const g = new K.THREE.BufferGeometry(); g.setAttribute('position', F32(P, 3)); g.setAttribute('normal', F32(N, 3)); g.setAttribute('uv', F32(T, 2)); g.setAttribute('color', F32(C, 3)); return K.weld(g).translate(0, y, 0); },
}; }
const TONE = [1, 0.9, 1.03, 0.95, 1.05, 0.91, 0.98, 1.04, 0.9, 1.01, 0.93, 1.05, 0.96, 1.02];              // no two staves in a row are quite the same wood
const PIC = [0, 2, 1, 3, 0, 1, 2, 3, 1, 0, 3, 2, 0, 1];
const step = TAU / SEG, FLAT = 0.5;                                                         // a stave is flatter than the barrel is round
const slope = (d) => (BELLY - END) * 2.1 / HALF * Math.sign(d) * Math.abs(d / HALF) ** 1.1;  // how much the surface leans outwards from the belly
const dir = (a, r, d) => V3(Math.sin(a) * r, d, Math.cos(a) * r);
// a flat band that leans with the staves: upper edge, face, lower edge (and its inside, once it has come off). s = 1 upper, -1 lower; lap = where it is riveted
function hoop(S, s, lap, inside, foot = () => 1) {
  const [a, b] = HOOP, ra = Rof(a), rb = Rof(b), lean = slope((a + b) / 2), e = 0.003;
  const ring = (A, B) => { for (let i = 0; i < SEG; i++) { // two rows: radius, height, normal (outward, up), texture row, brightness
    const w = i === lap ? [92, 124] : [4, 80], at = ([r, d, nr, ny, v, c = 1], j) => ({ p: dir((i + j) * step, r, d * s), n: dir((i + j) * step, nr, ny * s).normalize(), t: uv(w[j], i === lap ? LAPY + (v - BAND[0]) * 2.4 : v), c: c * foot(d * s) }), q = [at(A, 0), at(A, 1), at(B, 1), at(B, 0)];
    S.quad(...(s > 0 ? q : q.reverse()));
  } };
  const lo = s > 0 ? BAND[1] : BAND[0], hi = s > 0 ? BAND[0] : BAND[1], E = (d, k) => [Rof(d) + k * IRON, d + (k ? (d === a ? e : -e) : 0), 0.7, d === a ? -1 : 1, 154.5, d === a ? 0.6 : 0.66];
  ring(E(a, 0), E(a, 1)); ring([ra + IRON, a + e, 1, lean, lo], [rb + IRON, b - e, 1, lean, hi]); ring(E(b, 1), E(b, 0));
  if (inside) ring([rb, b, -1, 0, 160, 0.62], [ra, a, -1, 0, 160, 0.62]);
}
function barrelGeo() {
  const S = skin(), foot = (d) => mix(0.74, 1, K.sstep(-HALF, -0.16, d));
  const wood = (lo, hi, row, tone = 1) => { for (let i = 0; i < STAVES; i++) for (const h of [0, 1]) { // one strip of staves between two rows
    const mid = (i + 0.5) * 2 * step, at = ([r, d, nr, ny, v, c = 1], k) => ({ p: dir(mid + (k - 1) * step, r, d), n: dir(mid + (k - 1) * step * FLAT, nr, ny).normalize(), t: uv(PIC[i] * 32 + k * 16, v), c: c * TONE[i] * foot(d) });
    S.quad(at(lo, h), at(lo, h + 1), at(hi, h + 1), at(hi, h));
  } };
  const side = (d) => [Rof(d), d, 1, slope(d), vOf(d)];
  const cuts = [-HOOP[0], -0.08, 0.08, HOOP[0]]; for (let i = 0; i < 3; i++) wood(side(cuts[i]), side(cuts[i + 1]));
  for (const s of [-1, 1]) {
    const go = (a, b) => (s > 0 ? wood(a, b) : wood(b, a)), f = (r, d, nr, ny, v, c) => [r, s * d, nr, s * ny, v, c], out = (d) => side(s * d);
    go(out(HOOP[1]), out(HALF - CHIP));
    const r0 = Rof(HALF - CHIP), r1 = END - CHIP * 0.9, r2 = RIM;
    go(f(r0, HALF - CHIP, 1, 1, CUT[0], 1.08), f(r1, HALF, 1, 1, CUT[0] + 2, 1.08));
    go(f(r1, HALF, 0, 1, CUT[0] + 2), f(r2, HALF, 0, 1, CUT[1]));
    go(f(r2, HALF, -1, 0.25, INNER[0]), f(r2, HEAD, -1, 0.25, INNER[1]));
    const q = Array.from({ length: SEG }, (_, i) => { const p = dir(i * step, r2, s * HEAD); return { p, n: V3(0, s, 0), t: uv(DISC[0] + p.x * HPX, DISC[1] + p.z * HPX), c: s > 0 ? 1 : 0.8 }; });
    for (let i = 1; i < SEG - 1; i++) s > 0 ? S.tri(q[0], q[i], q[i + 1]) : S.tri(q[0], q[i + 1], q[i]);
    hoop(S, s, s > 0 ? 25 : 11, false, foot);
  }
  return S.done(HALF);
}
let GEO = null, MAT = null, CAST = null;
// casts its shadow as if a tenth smaller, like the crate, so the hoops and rims never throw ragged shadows on the barrel itself
const caster = () => { const m = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * 0.9, ${HALF} + (position.y - ${HALF}) * 0.86, position.z * 0.9);`); }; m.customProgramCacheKey = () => 'base_barrel_shadow'; return m; };
// the crate's wood. Texels in the rows of the hoops also get the painted light, looked up by the way they face, so it slides as the barrel turns
function paintMat() {
  if (MAT) return MAT; MAT = K.mat('#ffffff', { finish: 'matte', map: K.paint(128, 256, paintSheet), vertexColors: true, rim: 0, spec: 0, emissive: '#ffa060', glow: 0.12 });
  const kit = MAT.onBeforeCompile; MAT.onBeforeCompile = (s) => { kit(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    if (vMapUv.y < ${(1 - 150.8 / 256).toFixed(4)} && (vMapUv.y > ${(1 - 165 / 256).toFixed(4)} || (vMapUv.x > 0.7 && vMapUv.y < ${(1 - 175 / 256).toFixed(4)}))) {
      vec3 bN = normalize(normal); float bL = textureLod(map, vec2(0.5 + 0.49 * clamp(dot(bN, vec3(-0.74, 0.56, 0.2)), -1.0, 1.0), ${(1 - SHINE / 256).toFixed(4)}), 0.0).r;
      bL = mix(min(bL, 0.55), bL, smoothstep(0.3, 0.62, bN.z)); outgoingLight = outgoingLight * (0.55 + 1.1 * bL) + vColor.r * vec3(0.5, 0.68, 0.95) * 0.25 * smoothstep(0.55, 1.0, bL); // no glare right at the outline, where it breaks into pale dots at game size
    }
    #include <opaque_fragment>`); }; MAT.customProgramCacheKey = () => 'base_barrel_iron'; return MAT;
}
export function barrel() { // spin = the middle of the belly: turn it to roll or tumble
  const M = new K.Model('base_barrel'); M.joint('sway'); M.joint('spin', 'sway', [0, HALF, 0]);
  M.add(GEO ??= barrelGeo(), paintMat(), 'spin', { p: [0, -HALF, 0], name: 'barrel' }).customDepthMaterial = CAST ??= caster(); return M;
}
const build = () => barrel().bake();
function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}

// ---------- rolling on the belly. x = distance rolled along X: one full turn is 2.64 m
const qa = new K.THREE.Quaternion(), LIE = new K.THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), Z = V3(0, 0, 1), UP = V3(0, 1, 0);
export function rollPose(spin, x) {
  const turn = x / BELLY, off = turn - Math.round(turn / step) * step;                 // the flat sides touch the ground too
  spin.position.set(x, BELLY * Math.cos(off), 0); spin.quaternion.setFromAxisAngle(Z, -turn).multiply(LIE);
}
const REACH = 1.0;
function buildRolling() { // the gallery frames a view by the mesh's box, so give it the room the rolling needs
  const g = build(), m = g.getObjectByName('barrel'); m.geometry = m.geometry.clone(); m.geometry.boundingBox = new K.THREE.Box3(V3(-REACH - BELLY, 0, -BELLY), V3(REACH + BELLY, H, BELLY)); return g;
}
const roll = (g, t) => rollPose(g.userData.model.rest().spin, REACH * Math.sin((t - 0.35) * 1.5));

// ---------- carried: lying across his front, belly against the jumper, a mitten cupped under the lower back corner of each end. He bends his knees and leans back against the weight
const HOLD = V3(0, 0.7, 0.64), CUP = 0.62, GRIP = 0.44, PALM = 0.1, WRIST = 0.124;      // the middle of the barrel from his feet; how far below its back the mittens sit (radians); how far out; thickness of a mitten, palm to wrist
const w0 = V3(), w1 = V3(), w2 = V3(), qb = new K.THREE.Quaternion(), mb = new K.THREE.Matrix4(), DOWN = V3(0, -1, 0);
function hug(g, t) {
  const { pip, box } = g.userData, J = pip.joints, D = pip.D, sc = pip.rig.root.scale.x, b = Math.sin(t * 2.1);
  const u = (t % 5.2) - 3.2, hitch = u > 0 && u < 0.7 ? Math.sin(u / 0.7 * TAU) * Math.sin(u / 0.7 * Math.PI) : 0;      // now and then he dips and hitches it up
  const dip = 0.8 + 0.3 * Math.max(0, hitch) + b * 0.02;
  const lean = -0.1 + b * 0.006, th = -0.62 * dip + 0.1, kn = 1.12 * dip, shin = D.hip - D.t1 - D.ankle;
  J.hips.position.y = D.ankle + D.t1 * Math.cos(lean + th) + shin * Math.cos(lean + th + kn); J.hips.rotation.set(lean, 0, 0); J.spine.rotation.set(-0.08, 0, 0); J.head.rotation.set(-0.02 + b * 0.012 - Math.max(0, hitch) * 0.05, Math.sin(t * 0.7) * 0.1, 0);
  for (const [k, s] of [['L', -1], ['R', 1]]) { J['leg' + k].rotation.set(th, 0, s * 0.14); J['shin' + k].rotation.x = kn; J['foot' + k].rotation.set(-lean - th - kn, s * 0.3, -s * 0.14); }
  box.rotation.set(0, 0, Math.PI / 2 + Math.sin(t * 1.05) * 0.008); const y = HOLD.y + b * 0.004 - hitch * 0.022; box.position.set(HOLD.x + HALF, y, HOLD.z); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const arm = J['arm' + k], fore = J['fore' + k], hand = J['hand' + k]; arm.position.set(s * D.shX, D.shY - D.hip - 0.02, 0.07);      // shoulders forward
    const c = Math.cos(CUP), q = Math.sin(CUP), R = Rof(GRIP) + PALM; w1.set(-s * 0.1, -c, q).normalize();                              // the way the fingers point: down and under
    w0.set(s * GRIP, y - q * R, HOLD.z - c * R).addScaledVector(w1, -WRIST).applyMatrix4(g.matrixWorld);                              // the wrist
    pip.root.updateMatrixWorld(true); arm.parent.worldToLocal(w0).sub(arm.position); const len = w0.length();
    fore.rotation.set(0, 0, 0); fore.position.y = -(len - D.a2); arm.quaternion.setFromUnitVectors(DOWN, w0.divideScalar(len));       // his sleeves give by 10 cm
    w1.negate(); w2.set(s, 0, 0).addScaledVector(w1, -s * w1.x).normalize(); mb.makeBasis(w0.crossVectors(w1, w2), w1, w2);             // thumb outwards, along the end
    arm.updateMatrixWorld(true); fore.getWorldQuaternion(qb).invert(); hand.quaternion.copy(qb.multiply(g.getWorldQuaternion(qa)).multiply(qa.setFromRotationMatrix(mb)));
  }
}
function buildCarried() { const g = new K.THREE.Group(), pip = makePip(), box = build(); g.add(pip.root, box); Object.assign(g.userData, { pip, box }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }

// ---------- broken: the same fourteen staves, two hoops and the four boards of the upper head, starting exactly where they sat. One bone each, one draw call
const LOOP = 3.2, POP = 0.14, GONE = 1.9, BACK = 2.6, INNERR = END - WALL;
function staveGeo(S, i) { // a bowed plank with a thick wedge section
  const mid = (i + 0.5) * 2 * step, u0 = PIC[i] * 32, rows = [-HALF, -0.18, 0.18, HALF];
  const at = (d, k, inn, n, t, c = 1) => ({ p: dir(mid + k * step * 0.97, Rof(d) - (inn ? WALL : 0), d), n: n.normalize(), t, c: c * TONE[i] });
  for (let j = 0; j < 3; j++) { const a = rows[j], b = rows[j + 1], o = (d, k) => at(d, k, 0, dir(mid + k * step * FLAT, 1, slope(d)), uv(u0 + 16 + k * 16, vOf(d))), n = (d, k) => at(d, k, 1, dir(mid, -1, -slope(d)), uv(u0 + 16 - k * 12, vOf(d * 0.2)), 0.8);
    S.quad(o(a, -1), o(a, 1), o(b, 1), o(b, -1)); S.quad(n(a, 1), n(a, -1), n(b, -1), n(b, 1));
    for (const k of [-1, 1]) { const e = (d, inn) => at(d, k, inn, dir(mid + k * Math.PI / 2, 1, 0), uv(u0 + (inn ? 12 : 6), vOf(d * 0.2)), 0.86); S.quad(...(k > 0 ? [e(a, 0), e(a, 1), e(b, 1), e(b, 0)] : [e(a, 1), e(a, 0), e(b, 0), e(b, 1)])); }
  }
  for (const s of [-1, 1]) { const e = (k, inn) => at(s * HALF, k, inn, V3(0, s, 0), uv(u0 + 16 + k * 14, CUT[inn])); S.quad(...(s > 0 ? [e(-1, 0), e(1, 0), e(1, 1), e(-1, 1)] : [e(-1, 1), e(1, 1), e(1, 0), e(-1, 0)])); }
}
const HEADR = RIM, THICK = 0.035;
function boardGeo(S, i) { // one board of the head: straight joints, round ends
  const z0 = (i - 2) * BW + 0.003, z1 = (i - 1) * BW - 0.003, half = (z) => Math.sqrt(Math.max(0, HEADR ** 2 - z * z)), zs = i === 0 ? [mix(-HEADR, z1, 0.06), mix(-HEADR, z1, 0.4), z1] : i === 3 ? [z0, mix(z0, HEADR, 0.6), mix(z0, HEADR, 0.94)] : [z0, z1];
  const rim = [...zs.map((z) => [half(z), z]), ...[...zs].reverse().map((z) => [-half(z), z])];
  const at = ([x, z], up, n) => ({ p: V3(x, HEAD - (up ? 0 : THICK), z), n, t: uv(DISC[0] + clamp(x, -0.24, 0.24) * HPX, DISC[1] + (i - 1.5) * 20 + clamp(z * HPX - (i - 1.5) * 20, -8, 8)), c: up ? 1 : 0.8 });
  for (let k = 1; k < rim.length - 1; k++) { const U = V3(0, 1, 0), D = V3(0, -1, 0); S.tri(at(rim[0], 1, U), at(rim[k + 1], 1, U), at(rim[k], 1, U)); S.tri(at(rim[0], 0, D), at(rim[k], 0, D), at(rim[k + 1], 0, D)); }
  rim.forEach((p, k) => { const q = rim[(k + 1) % rim.length], n = V3(q[1] - p[1], 0, p[0] - q[0]).normalize(), c = (o) => ({ ...o, c: 0.86 }); S.quad(c(at(p, 1, n)), c(at(q, 1, n)), c(at(q, 0, n)), c(at(p, 0, n))); });
}
// where each piece comes to rest: direction, distance, twist (measured so that no piece passes through another or through a hoop)
const REST = [[0.11, 0.72, 1.05], [0.65, 1.34, -0.57], [1.06, 0.73, 0.58], [1.54, 1.29, 0.08], [1.97, 0.94, -1.15], [2.42, 1.36, 0.58], [2.94, 1.07, 0.48], [-2.82, 1.45, -1.01], [-2.48, 0.71, -1.15], [-2.04, 1.34, 0.98], [-1.52, 0.8, -1.15], [-1.16, 1.26, 0.29], [-0.66, 1.1, 0.12], [-0.12, 1.24, 0.07]];
const REST_HEAD = [[3.17, 0.54, 0.5], [2.2, 0.34, -1], [-0.89, 0.36, 0.15], [0, 0.5, -0.4]];
const turnTo = (o, k) => new K.THREE.Quaternion().setFromAxisAngle(V3(o.z, 0, -o.x), k); // tips a standing piece over, its top towards o
export function buildBroken() {
  const M = new K.Model('base_barrel_broken'), r = K.rng(7), L = [], geos = [];
  const add = (p, make) => { // p.c = the joint, p.o = the way it flies, p.end = where it lies, p.tip = how far it turns over on the way, p.yaw = and round
    const S = skin(); make(S); const g = S.done(HALF), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let j = 0; j < n; j++) { si[j * 4] = L.length; sw[j * 4] = 1; }
    g.setAttribute('skinIndex', new K.THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new K.THREE.BufferAttribute(sw, 4)); M.joint(p.name, null, p.c.toArray()); L.push(p); geos.push(g);
  };
  for (let i = 0; i < STAVES; i++) { // each ends on its back rim, the bow upwards, some near and some far
    const a = (i + 0.5) * 2 * step, [ea, e, yaw] = REST[i], o = dir(a, 1, 0);
    add({ name: 'stave' + i, c: dir(a, INNERR, HALF), o, end: dir(ea, e, 0.007), tip: i % 3 === 1 ? -Math.PI / 2 : 1.5 * Math.PI, yaw, top: (i % 2 ? 0.5 : 0.85) + r() * 0.4, fly: 0.5 + r() * 0.26 }, (S) => staveGeo(S, i));
  }
  for (let i = 0; i < 4; i++) { const z = (i - 1.5) * BW, o = dir([Math.PI, 2.2, -0.9, 0][i], 1, 0); add({ name: 'head' + i, c: V3(0, HALF + HEAD - THICK, z), o, end: dir(REST_HEAD[i][0], REST_HEAD[i][1], 0.001), tip: TAU, yaw: REST_HEAD[i][2], top: 1.0 + i * 0.12, fly: 0.7 + i * 0.03 }, (S) => boardGeo(S, i)); }
  for (const s of [1, -1]) { const y = HALF + s * (HOOP[0] + HOOP[1]) / 2; add({ name: s > 0 ? 'hoop' : 'hoop1', hoop: true, c: V3(0, y, 0), end: s > 0 ? V3(-0.22, 0.046, 0.1) : V3(0.32, 0.046, -0.16), lean: s > 0 ? 0.15 : 0, fly: s > 0 ? 0.74 : 0.5, top: s > 0 ? 0.75 : 0.45, ph: s * 2 }, (S) => hoop(S, s, 25, true)); }
  M.skin(K.merge(geos), paintMat(), L.map((p) => p.name), { name: 'pieces' });
  const whole = build(); M.root.add(whole); M.root.traverse((o) => { if (o.name === 'pieces') o.visible = false; }); Object.assign(M.root.userData, { parts: L, whole }); return M.root;
}
export function animateBroken(g, t) { // it takes the hit, bursts, the pieces land, hop once, lie still and shrink; then the gallery pops a new barrel in
  const { model, parts, whole } = g.userData, J = model.rest(), u = ((t % LOOP) + LOOP) % LOOP, s = u - POP, open = s >= 0 && u < BACK;
  whole.visible = !open; g.traverse((o) => { if (o.name === 'pieces') o.visible = open; });
  if (s < 0) { const h = Math.sin(u / POP * Math.PI) * 0.12; whole.scale.set(1 + h, 1 - h, 1 + h); return; }
  if (!open) { const f = clamp((u - BACK) / 0.4, 0, 1) - 1; whole.scale.setScalar(Math.max(0.001, 1 + 2.4 * f ** 3 + 1.4 * f ** 2)); return; }
  for (const p of parts) {
    const b = J[p.name], f = clamp(s / p.fly, 0, 1), a = (s - p.fly) / 0.2, k = clamp(1 - (s - GONE) / 0.3, 0.001, 1), out = 1 - (1 - f) ** 1.6;
    const y = mix(p.c.y, p.end.y, f) + 4 * f * (1 - f) * p.top; b.position.set(mix(p.c.x, p.end.x, out), y * k, mix(p.c.z, p.end.z, out)); b.scale.setScalar(k);
    if (p.hoop) { // up, down, then it rattles flat
      const c = clamp((s - p.fly) / 0.7, 0, 1), tilt = 0.45 * Math.sin(f * Math.PI / 2) * (1 - c) ** 1.5, ph = p.ph + s * 9;
      b.quaternion.setFromAxisAngle(w0.set(0.43, 0, 0.9), p.lean * c).multiply(qa.setFromAxisAngle(w0.set(Math.cos(ph), 0, Math.sin(ph)), tilt)); b.position.y += (Math.sin(tilt) + Math.sin(p.lean * c)) * 0.41 * f * k; continue; // the last one comes to rest leaning on the first
    }
    if (a > 0 && a < 1) b.position.y += 0.28 * a * (1 - a);
    b.quaternion.setFromAxisAngle(UP, p.yaw * K.ease(f)).multiply(turnTo(p.o, p.tip * mix(f, K.ease(f), 0.4)));
  }
}

// ---------- hitbox: three stacked cylinders, turned with the barrel
const STEPS = [[END, H, 'ends: flat, stand on it'], [0.4, 0.66, 'hoops'], [BELLY, 0.36, 'belly']];
const solid = (pos, rot) => STEPS.map(([r, h, note]) => ({ type: 'cylinder', size: [r, h], pos: pos(h), ...(rot && { rot }), note: 'solid ' + note }));
const UPRIGHT = solid((h) => [0, HALF - h / 2, 0]);
export default {
  id: 'base_barrel', label: 'Barrel', family: 'Props', old: 'base_barrel',
  blurb: "A plump classic barrel made of the crate's painted wood, with two flat iron hoops and a sunken lid at each end.",
  build, animate: idle, anims: ['idle'], hitbox: UPRIGHT,
  views: [
    { label: 'On the ground', build, animate: idle, anims: ['idle'] },
    { label: 'Rolling', build: buildRolling, animate: roll, anims: ['roll'], hitbox: solid((h) => [0, BELLY, -h / 2], [Math.PI / 2, 0, 0]) },
    { label: 'Carried', build: buildCarried, animate: (g, t, { dt = 1 / 60 } = {}) => { g.userData.pip.pose(t, 'carry', dt); hug(g, t); }, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, ...solid((h) => [HOLD.x + h / 2, HOLD.y, HOLD.z], [0, 0, Math.PI / 2])] },
    { label: 'Broken', build: buildBroken, animate: animateBroken, anims: ['break'], hitbox: UPRIGHT.map((h) => ({ ...h, note: 'gone the moment it breaks; the staves are only for show' })) },
  ],
  notes: '0.94 m tall, 0.84 m wide, origin at the bottom centre. The game looks up `spin`: the middle of the belly, 0.47 m up. Joint `sway` is free for a landing squash. '
    + 'Rolling radius 0.42 m, one turn = 2.64 m: rollPose(spin, distance). '
    + 'The mesh carries a customDepthMaterial (slightly smaller shadow): keep it when swapping materials or instancing. '
    + 'The iron and the wood are one material: a small shader patch (onBeforeCompile) gives only the hoops their sliding light. If you clone it, copy onBeforeCompile and customProgramCacheKey too; without them the hoops are still painted iron. '
    + 'Carried: the middle of the barrel is at (0, 0.70, 0.64) from his feet, not (0, 0.62, 0.70) as in the game now, so that its belly presses 4 cm into the jumper. He bends his knees (hips 3 cm lower), leans back about 10 degrees and brings his shoulders 9 cm forward; the mittens cup the back lower corner of each end, 35 degrees under the middle, thumbs outwards, and his sleeves stretch 10 cm to get there. See hug(). '
    + 'Breaking: swap in buildBroken() (joints stave0 to stave13, head0 to head3, hoop, hoop1), run animateBroken(g, t) from 0 and remove it at t = 2.4. Its pieces start exactly where they sat in the whole barrel.',
};
