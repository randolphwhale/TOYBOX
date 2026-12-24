// Barrel: a plump classic barrel, the crate's twin. One closed mesh, one 128 px painted texture in the crate's wood, one draw call.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, TAU, clamp, mix } = K;
const HALF = 0.47, BELLY = 0.42, SEG = 16, H = HALF * 2;             // half height, widest radius, sides of the outline
const Rof = (d) => BELLY - 0.14 * (d / HALF) ** 2;                  // radius at a distance d from the middle
const HOOP = [0.222, 0.326], FAT = 0.026, LID = [0.226, 0.42], RIM = 0.262; // hoop from, to; its thickness; lid radius and height; crest of the rim
const STAVES = 84, LIDY = 92, LIDX = 38, LPX = 142, IRON = [106, 108]; // texture: stave rows 0 to 84, half a lid below them, a plain patch for the hoops
const FRAME = '#b0783e', BOARD = '#dea75f', DARK = '#6b3a17', LIGHT = '#ffdf9c', HOOPC = '#66574c';
const uv = (x, y) => [x / 128, 1 - y / 128];

// ---------- the painted wood. Five staves fill the width and go round twice, so the picture meets itself without a seam
function paintWood(g) {
  const r = K.rng(12), W = 128 / 5;
  const grain = (put, len, y0, h, n) => { // the crate's long soft strokes: x along the board, y across it
    for (let i = 0; i < n; i++) {
      const y = y0 + h * (i + 0.5 + (r() - 0.5) * 0.5) / n, a = -14 + r() * len * 0.4, b = a + len * (0.65 + r() * 0.5), w = (r() - 0.5) * 2.5, c = i % 2 ? LIGHT : DARK;
      for (const [lw, al] of [[3.8, 0.06], [2.4, 0.09], [1.2, 0.1]]) K.poly(g, [put(a, y), [...put(mix(a, b, 0.4), y + w - lw), ...put(b, y)], [...put(mix(a, b, 0.6), y + w + lw), ...put(a, y)]], K.hex(c, al));
    }
  };
  const seam = (pts, off) => { K.line(g, pts, K.hex(DARK, 0.2), 4); K.line(g, pts, K.hex(DARK, 0.62), 1.9); K.line(g, pts.map(off), K.hex(LIGHT, 0.4), 1); };
  g.fillStyle = BOARD; g.fillRect(0, 0, 128, 128);
  g.save(); g.beginPath(); g.rect(0, 0, 128, STAVES + 2); g.clip();
  for (let i = 0; i < 5; i++) {
    const x = i * W, k = [0, 0.14, -0.05, 0.07, -0.08][i]; g.save(); g.beginPath(); g.rect(x, 0, W, STAVES + 2); g.clip();
    if (k) { g.fillStyle = K.hex(k > 0 ? LIGHT : DARK, Math.abs(k)); g.fillRect(x, 0, W, 128); } grain((a, b) => [b, a], 96, x + 2.5, W - 5, 4); g.restore();
  }
  for (let i = 0; i <= 5; i++) seam([[i * W, -4], [i * W, 100]], ([x, y]) => [x + 1.7, y]);
  for (const s of [-1, 1]) for (const [d, e] of [[HOOP[0], -1], [HOOP[1], 1]]) { // soft shade where a hoop sits on the wood
    const y = STAVES / 2 + s * d / H * STAVES, y1 = y + s * e * 6, q = g.createLinearGradient(0, y, 0, y1); q.addColorStop(0, K.hex(DARK, 0.42)); q.addColorStop(1, K.hex(DARK, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y, y1), 128, 6);
  }
  g.restore();
  // half a lid: three broad planks, mirrored along the middle one
  g.save(); g.beginPath(); g.rect(0, LIDY - 5, 76, 128); g.clip(); const m = 0.08 * LPX;
  g.fillStyle = K.hex(LIGHT, 0.12); g.fillRect(0, LIDY - 5, 80, m + 5); grain((a, b) => [a, b], 80, LIDY + 1, m - 2, 2); grain((a, b) => [a, b], 80, LIDY + m + 2, 22, 4);
  seam([[-4, LIDY + m], [84, LIDY + m]], ([x, y]) => [x, y + 2]);
  const q = g.createRadialGradient(LIDX, LIDY, 0.17 * LPX, LIDX, LIDY, 0.232 * LPX); q.addColorStop(0, K.hex(DARK, 0)); q.addColorStop(1, K.hex(DARK, 0.5)); g.fillStyle = q; g.fillRect(0, LIDY - 5, 80, 60); g.restore();
  g.fillStyle = HOOPC; g.fillRect(84, STAVES + 5, 44, 44);
}

// ---------- the shape: one skin from the lower lid round to the upper one
const vOf = (d) => STAVES / 2 - clamp(d / H, -0.485, 0.485) * STAVES;
function geometry(P, N, T, C, I) { const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setAttribute('color', new F(C, 3)); if (I) g.setIndex(I); return g; }
const shade = (c) => [c, c * mix(0.8, 1, c), c * mix(0.6, 1, c)];
function barrelGeo() {
  const P = [], N = [], T = [], C = [];
  const tri = (...q) => { for (const o of q) { P.push(o.p.x, o.p.y + HALF, o.p.z); N.push(o.n.x, o.n.y, o.n.z); T.push(...o.t); C.push(...shade(o.c)); } };
  // a row: radius, height from the middle, normal (outward, up), brightness, iron or wood
  const at = ([r, d, nr, ny, c = 1, iron], i) => { const a = i / SEG * TAU, s = Math.sin(a), k = Math.cos(a), n = V3(s * nr, ny, k * nr).normalize(); return { p: V3(s * r, d, k * r), n, c, t: iron ? uv(...IRON) : uv(i / SEG * 256, vOf(d)) }; };
  const strip = (lo, hi) => { for (let i = 0; i < SEG; i++) { const a = at(lo, i), b = at(lo, i + 1), c = at(hi, i), d = at(hi, i + 1); tri(a, b, d); tri(a, d, c); } };
  const wood = (d, c) => [Rof(d), d, 1, 1.27 * d, c];
  for (const s of [-1, 1]) {
    const go = (a, b) => (s > 0 ? strip(a, b) : strip(...[b, a].map((q) => [q[0], -q[1], q[2], -q[3], q[1] ? (q[4] ?? 1) * 0.94 : 1, q[5]]))), [h0, h1] = HOOP, e = 0.02;
    go(wood(0), wood(h0));
    const lie = 1.27 * (h0 + h1) / 2, iron = (d, fat, lean, c) => [Rof(d) + fat, d, 1, lie + lean, c, true]; // thick band, its edges rolled over
    go(iron(h0, 0, -2.2, 0.72), iron(h0 + e, FAT, -0.45, 1)); go(iron(h0 + e, FAT, -0.45, 1), iron(h1 - e, FAT, 0.45, 1)); go(iron(h1 - e, FAT, 0.45, 1), iron(h1, 0, 2.2, 0.8));
    const edge = [Rof(0.438), 0.438, 1, 0.75], crest = [RIM, HALF, 0.05, 1, 1.04];
    go(wood(h1), edge); go(edge, crest); go(crest, [LID[0], LID[1], -1, 0.5, 0.7]);
    // sunken lid, in two mirrored halves so the picture folds along the middle
    for (const z of [-1, 1]) {
      const q = Array.from({ length: SEG / 2 + 1 }, (_, i) => { const a = (i / SEG + 0.25) * TAU, x = Math.sin(a) * LID[0], w = Math.cos(a) * LID[0] * -z; return { p: V3(x, s * LID[1], w), n: V3(0, s, 0), c: s > 0 ? 1 : 0.9, t: uv(LIDX + x * LPX, LIDY + Math.abs(w) * LPX) }; });
      for (let i = 1; i < q.length - 1; i++) s * z > 0 ? tri(q[0], q[i + 1], q[i]) : tri(q[0], q[i], q[i + 1]);
    }
  }
  return K.weld(geometry(P, N, T, C));
}
let GEO = null, MAT = null, CAST = null;
// casts its shadow as if a tenth smaller, like the crate, so the hoops and rims never throw ragged shadows on the barrel itself
const caster = () => { const m = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * 0.9, ${HALF} + (position.y - ${HALF}) * 0.9, position.z * 0.9);`); }; m.customProgramCacheKey = () => 'base_barrel_shadow'; return m; };
const wood = () => MAT ??= K.mat('#ffffff', { finish: 'matte', map: K.paint(128, 128, paintWood), vertexColors: true, rim: 0, spec: 0.05, emissive: '#ffa060', glow: 0.12 });
export function barrel() { // spin = the middle of the belly: turn it to roll or tumble
  const M = new K.Model('base_barrel'); M.joint('sway'); M.joint('spin', 'sway', [0, HALF, 0]);
  M.add(GEO ??= barrelGeo(), wood(), 'spin', { p: [0, -HALF, 0], name: 'barrel' }).customDepthMaterial = CAST ??= caster(); return M;
}
const build = () => barrel().bake();
function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}

// ---------- rolling on the belly. x = distance rolled along X: one full turn is 2.64 m
const qa = new K.THREE.Quaternion(), LIE = new K.THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), Z = V3(0, 0, 1), UP = V3(0, 1, 0);
export function rollPose(spin, x) {
  const turn = x / BELLY, step = TAU / SEG, off = turn - Math.round(turn / step) * step;                 // the flat sides touch the ground too
  spin.position.set(x, BELLY * Math.cos(off), 0); spin.quaternion.setFromAxisAngle(Z, -turn).multiply(LIE);
}
const REACH = 1.0;
function buildRolling() { // the gallery frames a view by the mesh's box, so give it the room the rolling needs
  const g = build(), m = g.getObjectByName('barrel'); m.geometry = m.geometry.clone(); m.geometry.boundingBox = new K.THREE.Box3(V3(-REACH - BELLY, 0, -BELLY), V3(REACH + BELLY, H, BELLY)); return g;
}
const roll = (g, t) => rollPose(g.userData.model.rest().spin, REACH * Math.sin((t - 0.35) * 1.5));

// ---------- carried: lying across his chest, a mitten behind each end
const HOLD = V3(0, 0.62, 0.70), PALM = V3(0.462, 0.69, 0.32), w0 = V3();
function hug(g, t) {
  const { lad, box } = g.userData, J = lad.joints, b = Math.sin(t * 2.1) * 0.006;
  J.head.rotation.set(-0.06 + b, Math.sin(t * 0.7) * 0.08, 0); J.hips.position.y = lad.D.hip; J.spine.rotation.set(-0.1, 0, 0);
  box.rotation.set(0, 0, Math.PI / 2); box.position.set(HOLD.x + HALF, HOLD.y + b, HOLD.z); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', -1], ['R', 1]]) lad.reach(k, w0.set(s * PALM.x, PALM.y + b, PALM.z).applyMatrix4(g.matrixWorld));
}
function buildCarried() { const g = new K.THREE.Group(), lad = makeLad(), box = build(); g.add(lad.root, box); Object.assign(g.userData, { lad, box }); lad.pose(0, 'carry', 9); hug(g, 0); return g; }

// ---------- broken: seven bowed staves and a hoop in the barrel's own paint. One bone each, one draw call, 280 triangles
const LOOP = 3.2, POP = 0.14, GONE = 1.9, BACK = 2.6, LONG = 0.43, BOW = 0.09, THICK = 0.06, RING = 14;
function staveGeo(n) { // lies along X, its outside up
  const P = [], N = [], T = [], C = [], I = [], mid = (n % 5 + 0.5) * 128 / 5;
  const row = (x, lean, c) => { const e = Math.abs(x) / LONG, w = mix(0.122, 0.098, e * e), y = BOW * (1 - e * e); for (const [sy, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const v = V3(x / LONG * 0.4 * sy + Math.sign(x) * lean, sy, sz * 0.6).normalize(); P.push(x, y + (sy > 0 ? THICK : 0), sz * w * (sy > 0 ? 1 : 0.9)); N.push(v.x, v.y, v.z); T.push(...uv(mid + sz * 9.5, vOf(x))); C.push(...shade(c * (sy > 0 ? 1 : 0.85))); } };
  for (const x of [-1, -0.36, 0.36, 1]) row(x * LONG, 0, 1); row(-LONG, 2.5, 0.9); row(LONG, 2.5, 0.9);
  for (const a of [0, 4, 8]) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; I.push(a + i, a + j, a + i + 4, a + j, a + j + 4, a + i + 4); }
  I.push(16, 18, 17, 16, 19, 18, 20, 21, 22, 20, 22, 23); return geometry(P, N, T, C, I);
}
function hoopGeo() { // the middle of the band is at the origin
  const P = [], N = [], T = [], C = [], I = [], r = 0.385, sec = [[0.028, -0.048], [0.028, 0.048], [-0.012, 0]];
  for (let i = 0; i < RING; i++) for (const [o, y] of sec) { const a = i / RING * TAU, n = V3(Math.sin(a) * (o > 0 ? 1 : -1), Math.sign(y) * 0.5, Math.cos(a) * (o > 0 ? 1 : -1)).normalize(); P.push(Math.sin(a) * (r + o), y, Math.cos(a) * (r + o)); N.push(n.x, n.y, n.z); T.push(...uv(...IRON)); C.push(1, 1, 1); }
  for (let i = 0; i < RING; i++) for (let j = 0; j < 3; j++) { const a = i * 3, b = ((i + 1) % RING) * 3, k = (j + 1) % 3; I.push(a + j, b + j, b + k, a + j, b + k, a + k); }
  return geometry(P, N, T, C, I);
}
export function buildBroken() {
  const M = new K.Model('base_barrel_broken'), r = K.rng(7), L = [], geos = [], stand = new K.THREE.Quaternion().setFromAxisAngle(Z, -Math.PI / 2);
  const add = (p, g) => { const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let j = 0; j < n; j++) { si[j * 4] = L.length; sw[j * 4] = 1; } g.setAttribute('skinIndex', new K.THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new K.THREE.BufferAttribute(sw, 4)); g.translate(...p.c.toArray()); M.joint(p.name, null, p.c.toArray()); L.push(p); geos.push(g); };
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU, ea = a + (r() - 0.5) * 0.3, e = 0.95 + r() * 0.2;
    const p = { name: 'stave' + i, c: V3(Math.sin(a) * 0.28, HALF, Math.cos(a) * 0.28), end: V3(Math.sin(ea) * e, 0.002, Math.cos(ea) * e), top: 0.6 + r() * 0.5, fly: 0.6 + r() * 0.12, axis: V3(Math.cos(a), 0, -Math.sin(a)) };
    p.q0 = new K.THREE.Quaternion().setFromAxisAngle(UP, a - Math.PI / 2).multiply(stand); p.q1 = new K.THREE.Quaternion().setFromAxisAngle(UP, ea - Math.PI / 2 + (r() - 0.5) * 0.9); add(p, staveGeo(i));
  }
  add({ name: 'hoop', c: V3(0, HALF + 0.26, 0), end: V3(0, 0.047, 0), fly: 0.74 }, hoopGeo());
  M.skin(K.merge(geos), wood(), L.map((p) => p.name), { name: 'pieces' });
  const whole = build(); M.root.add(whole); M.root.traverse((o) => { if (o.name === 'pieces') o.visible = false; }); Object.assign(M.root.userData, { parts: L, whole }); return M.root;
}
export function animateBroken(g, t) { // it takes the hit, the staves burst open, land, hop once, lie still and shrink; then the gallery pops a new barrel in
  const { model, parts, whole } = g.userData, J = model.rest(), u = ((t % LOOP) + LOOP) % LOOP, s = u - POP, open = s >= 0 && u < BACK;
  whole.visible = !open; g.traverse((o) => { if (o.name === 'pieces') o.visible = open; });
  if (s < 0) { const h = Math.sin(u / POP * Math.PI) * 0.12; whole.scale.set(1 + h, 1 - h, 1 + h); return; }
  if (!open) { const f = clamp((u - BACK) / 0.4, 0, 1) - 1; whole.scale.setScalar(Math.max(0.001, 1 + 2.4 * f ** 3 + 1.4 * f ** 2)); return; }
  for (const p of parts) {
    const b = J[p.name], f = clamp(s / p.fly, 0, 1), a = (s - p.fly) / 0.2, k = clamp(1 - (s - GONE) / 0.3, 0.001, 1);
    if (p.name === 'hoop') { // up, down, then it rattles flat
      const c = clamp((s - p.fly) / 0.7, 0, 1), tilt = 0.4 * Math.sin(Math.min(1, f) * Math.PI / 2) * (1 - c) ** 1.5, ph = 3 + s * 9;
      b.quaternion.setFromAxisAngle(w0.set(Math.cos(ph), 0, Math.sin(ph)), tilt); b.position.y = mix(p.c.y, p.end.y, f) * k + 4 * f * (1 - f) * 0.75 + Math.sin(tilt) * 0.41 * f; b.scale.setScalar(k); continue;
    }
    const out = 1 - (1 - f) ** 1.6; b.position.set(mix(p.c.x, p.end.x, out), (mix(p.c.y, p.end.y, f) + 4 * f * (1 - f) * p.top) * k + (a > 0 && a < 1 ? 0.28 * a * (1 - a) : 0), mix(p.c.z, p.end.z, out));
    b.quaternion.slerpQuaternions(p.q0, p.q1, K.ease(f)); if (f < 1) b.quaternion.premultiply(qa.setFromAxisAngle(p.axis, TAU * f)); b.scale.setScalar(k);
  }
}

// ---------- hitbox: three stacked cylinders, turned with the barrel
const STEPS = [[0.3, H, 'ends: flat, stand on it'], [0.385, 0.66, 'shoulders'], [BELLY, 0.36, 'belly']];
const solid = (pos, rot) => STEPS.map(([r, h, note]) => ({ type: 'cylinder', size: [r, h], pos: pos(h), ...(rot && { rot }), note: 'solid ' + note }));
const UPRIGHT = solid((h) => [0, HALF - h / 2, 0]);
export default {
  id: 'base_barrel', label: 'Barrel', family: 'Props', old: 'base_barrel',
  blurb: "A plump classic barrel in the crate's warm painted wood, with two thick dark hoops.",
  build, animate: idle, anims: ['idle'], hitbox: UPRIGHT,
  views: [
    { label: 'On the ground', build, animate: idle, anims: ['idle'] },
    { label: 'Rolling', build: buildRolling, animate: roll, anims: ['roll'], hitbox: solid((h) => [0, BELLY, -h / 2], [Math.PI / 2, 0, 0]) },
    { label: 'Carried', build: buildCarried, animate: (g, t, { dt = 1 / 60 } = {}) => { g.userData.lad.pose(t, 'carry', dt); hug(g, t); }, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Lad's own hitbox, unchanged" }, ...solid((h) => [HOLD.x + h / 2, HOLD.y, HOLD.z], [0, 0, Math.PI / 2])] },
    { label: 'Broken', build: buildBroken, animate: animateBroken, anims: ['break'], hitbox: UPRIGHT.map((h) => ({ ...h, note: 'gone the moment it breaks; the staves are only for show' })) },
  ],
  notes: '0.94 m tall, 0.84 m wide, origin at the bottom centre. The game looks up `spin`: the middle of the belly, 0.47 m up. Joint `sway` is free for a landing squash. '
    + 'Rolling radius 0.42 m, one turn = 2.64 m: rollPose(spin, distance). '
    + 'The mesh carries a customDepthMaterial (slightly smaller shadow): keep it when swapping materials or instancing. '
    + 'Breaking: swap in buildBroken(), run animateBroken(g, t) from 0 and remove it at t = 2.4.',
};
