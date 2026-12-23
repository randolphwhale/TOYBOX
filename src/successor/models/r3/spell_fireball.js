// Fireball. The pickup is a scroll from _spells_scroll.js; the rest of this file is the spell when cast: one layered flame, the same design as the drawing on the scroll. A round belly runs up into a tall S-shaped tongue, with four shorter ones around it and loose licks peeling off.
// In the hand it stands upright; thrown, it is the same model laid along its flight path, tail behind. Origin: the middle of the belly.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { scroll, idle, collect, SPIN_Y, HITBOX } from './_spells_scroll.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

export const R = 0.32; // belly radius, the projectile's own radius in the game
// ---------- how the fire is drawn. Every flame is a nest of closed shells, one inside the other, each one flat colour from deep red outside to white
// inside, and the inner ones are always drawn over the outer ones (the whole flame sits at the depth of its middle, each layer a hair nearer). So from
// every side the eye sees one clean outline inside the next: the stepped flame painted on the scroll, but solid. No lights, no transparency, one draw.
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const blendC = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
function fxMat(name, uniforms, head, move, tintIt = '') { // basic material with its own vertex movement, and a shadow that moves with it
  const patch = (m, key) => { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = head + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position;\n${move}`); if (!key) s.vertexShader = ('attribute float aRank;\n' + s.vertexShader).replace('#include <color_vertex>', `#include <color_vertex>\n${tintIt}`).replace('#include <project_vertex>', `#include <project_vertex>\n { vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.z += aRank * 0.012 * length(modelMatrix[1].xyz) + (mvPosition.z - c.z) * 0.002; c = projectionMatrix * c; gl_Position.z = c.z / c.w * gl_Position.w; }`); }; m.customProgramCacheKey = () => name + key; return m; };
  const m = patch(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), ''); m.userData.shadow = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), 'depth'); return m;
}
const spine = (l, v) => { const x = v * (l.length - 1), i = Math.min(l.length - 2, Math.floor(x)), at = (j) => l[clamp(j, 0, l.length - 1)]; return l[0].map((_, k) => K.cr(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k], x - i)); };
// one shell round a spine [x, y, z, radius], `inset` metres inside the full shape. Where the radius runs out the shell ends in a point, so the inner shells
// are shorter and their tongues sharper. round: close the start with half a ball. Writes to out.put(point, spine point, v, colour)
function shell(out, l, inset, { seg, rings, round = false, color, drop = 0 }) {
  const c = V3(), T = V3(), X = V3(), Z = V3(), q0 = V3(), q1 = V3(), r = (v) => spine(l, v)[3] - inset; let lo = 0, hi = 1; if (r(0) <= 0.004) { lo = 0.02; while (lo < 0.9 && r(lo) <= 0.004) lo += 0.02; if (lo >= 0.9) return; hi = 1; }
  const v0 = r(0) <= 0.004 ? lo - 0.02 : 0; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (r(m) > 0) lo = m; else hi = m; } const end = lo, rows = [], down = round ? (seg > 11 ? 4 : seg > 9 ? 3 : 2) : 0;
  for (let j = -down; j <= rings; j++) {
    const v = j <= 0 ? v0 : mix(v0, end, Math.pow(j / rings, 0.92)), a = spine(l, Math.max(0, v - 0.02)), b = spine(l, Math.min(1, v + 0.02)), q = spine(l, v), an = j < 0 ? -j / (down + 0.12) * Math.PI / 2 : 0;
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); X.set(1, 0, 0).addScaledVector(T, -T.x).normalize(); Z.crossVectors(X, T); c.set(q[0], q[1], q[2]); const w = j === rings || (j === 0 && v0 > 0) ? 0 : Math.max(0, q[3] - inset);
    rows.push(Array.from({ length: seg }, (_, i) => { const u = i / seg * TAU; q0.copy(c).addScaledVector(X, Math.cos(u) * w * Math.cos(an)).addScaledVector(Z, Math.sin(u) * w * Math.cos(an)).addScaledVector(T, -Math.sin(an) * w); q0.y -= drop; q1.copy(c); q1.y -= drop; return out.put(q0, q1, v, color(v)); }));
  }
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, A = rows[j - 1], B = rows[j]; out.quad(A[i], B[i], B[k], A[k]); }
  if (round) { const q = spine(l, 0), w = Math.max(0, q[3] - inset); q0.set(q[0], q[1] - w - drop, q[2]); q1.set(q[0], q[1] - drop, q[2]); const m = out.put(q0, q1, 0, color(0)); for (let i = 0; i < seg; i++) out.tri(rows[0][i], rows[0][(i + 1) % seg], m); }
}
function sink(extra) { // collects points; extra() gives the other attributes of the part being written
  const P = [], C = [], I = [], X = {}; for (const k in extra) X[k] = [];
  const o = { set: {}, put(p, c, v, col) { P.push(p.x, p.y, p.z); C.push(...col); for (const k in extra) X[k].push(...extra[k](o.set, c, v, p)); return P.length / 3 - 1; },
    tri(a, b, c) { const q = (i) => V3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), A = q(a), n = q(b).sub(A).cross(q(c).sub(A)); if (n.lengthSq() > 1e-14) I.push(a, b, c); }, quad(a, b, c, d) { o.tri(a, b, c); o.tri(a, c, d); },
    done(r) { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('color', new F(C, 3)); for (const k in X) g.setAttribute(k, new F(X[k], X[k].length / (P.length / 3))); g.setIndex(I); g.boundingSphere = new THREE.Sphere(V3(), r); return g; } };
  return o;
}

// ---------- the flame: a round belly that runs up into one tall S-shaped tongue, with four shorter ones round it, at uneven heights
const BODY = [[0, 0, 0, 0.32], [0, 0.11, 0, 0.306], [-0.02, 0.25, 0, 0.246], [-0.055, 0.4, 0.01, 0.17], [-0.065, 0.55, 0.02, 0.112], [-0.02, 0.69, 0.012, 0.064], [0.065, 0.81, -0.005, 0]];
const LICK = [[0.1, -0.02, 0.2], [0.18, 0.1, 0.165], [0.25, 0.25, 0.115], [0.275, 0.4, 0.062], [0.25, 0.56, 0]]; // out from the axis, y, radius
const SIDES = [{ a: 0.12, k: 0.9, dy: 0 }, { a: 1.75, k: 0.8, dy: -0.04 }, { a: 3.2, k: 1.06, dy: 0.07 }, { a: 4.75, k: 0.94, dy: 0.03 }];
const PEEL = [[0, -0.12, 0, 0], [0.012, -0.05, 0, 0.066], [0.004, 0.03, 0, 0.066], [-0.03, 0.12, 0, 0.034], [-0.02, 0.21, 0, 0]]; // a lick that has come loose
const PEELS = [[0.07, 0.62, 0, 0, 1], [0.24, 0.36, 0.04, 0.42, 0.85], [-0.24, 0.42, 0.02, 0.71, 0.95], [0.02, 0.34, 0.22, 0.2, 0.8], [-0.04, 0.36, -0.22, 0.88, 0.85]]; // where it leaves from, when, how big
//             inset, how far it sinks, colour at the root, colour at the tip, sides, rings
const LAYERS = [[0, 0, '#e2391a', '#b91d1b', 14, 7], [0.03, 0, '#ff6a1c', '#f04a1a', 10, 6], [0.088, 0.016, '#ffa21c', '#ff8c1a', 8, 5], [0.152, 0.045, '#ffdc3c', '#ffcb2c', 8, 4], [0.206, 0.07, '#ffef9a', '#ffe678', 6, 3], [0.222, 0.075, '#fffbe6', '#fff6c4', 6, 2]];
let geo = null;
export function flameGeo() {
  if (geo) return geo;
  const out = sink({ aAxis: (s, c) => [c.x, c.y, c.z], aFire: (s, c, v) => [s.kind, s.kind ? 0 : v, s.ph], aRank: (s) => [s.rank] });
  LAYERS.forEach(([inset, drop, c0, c1, seg, rings], n) => {
    const A = lin(c0), B = lin(c1), col = (v) => blendC(A, B, sstep(0.25, 0.95, v));
    out.set = { kind: 0, ph: 0, rank: n }; shell(out, BODY, inset, { seg, rings, round: true, color: col, drop });
    if (n < 3) SIDES.forEach((q, i) => { const c = Math.cos(q.a), s = Math.sin(q.a); out.set = { kind: 0, ph: 1.7 + i * 2.1, rank: n + 0.15 + i * 0.1 }; shell(out, LICK.map(([o, y, r]) => [o * c, y * q.k + q.dy, o * s, r * q.k]), inset * (n > 1 ? 1.12 : 1), { seg: [6, 5, 4][n], rings: [4, 3, 3][n], color: col, drop }); });
    if (n < 3) PEELS.forEach(([x, y, z, ph, k], i) => { out.set = { kind: 1, ph, x, y, z, rank: n + 0.6 + i * 0.06 }; const t = out.put; out.put = (p, a, v, cc) => { a.set(x, y, z); return t(p, a, v, cc); }; shell(out, PEEL.map((q) => q.map((e, j) => e * k * (j === 0 && i % 2 ? -1 : 1))), inset * 0.62 * k, { seg: 4, rings: n > 1 ? 2 : 3, color: col }); out.put = t; });
  });
  geo = out.done(1.6); return geo;
}
export function flameMat() {
  const time = { value: 0 }, sway = { value: 1 }, fly = { value: 0 };
  const m = fxMat('flame', { fTime: time, fSway: sway, fFly: fly }, 'uniform float fTime, fSway, fFly; attribute vec3 aAxis, aFire;\n', `
    float up = max(0.0, aAxis.y), k = smoothstep(0.02, 0.75, up) * fSway; vec3 ax = aAxis, off = position - aAxis;
    if (aFire.x < 0.5) { // belly and tongues: a swelling runs up each one, it stretches and falls back, and its tip whips from side to side
      float ph = aFire.z, v = aFire.y * aFire.y;
      off *= 1.0 + 0.16 * k * sin(fTime * 8.5 - up * 11.0 + ph);
      ax.y += v * fSway * (0.085 * sin(fTime * 6.1 + ph * 1.9) + 0.045 * sin(fTime * 10.3 + ph));
      ax.x += k * 0.1 * sin(fTime * 6.3 - up * 6.5 + ph * 0.6); ax.z += k * 0.08 * sin(fTime * 5.1 - up * 6.0 + 1.3 + ph * 0.6);
      ax.y += fFly * up * (0.34 + 0.2 * v); ax.xz *= 1.0 - fFly * 0.16 * v;
    } else { // loose licks: born inside a tongue, they rise, thin out and are gone
      float u = fract(fTime * 0.62 + aFire.z), s = smoothstep(0.0, 0.22, u) * (1.0 - smoothstep(0.45, 1.0, u)) * mix(0.62, 1.12, fFly);
      off = position * vec3(s, s * mix(1.0, 1.5, fFly), s); ax.y += u * mix(0.36, 0.72, fFly) + fFly * 0.08; ax.xz *= mix(0.85, 1.25, u); ax.x += 0.06 * sin(u * 7.0 + aFire.z * 20.0) * u; }
    transformed = ax + off;`);
  Object.assign(m.userData, { time, sway, fly }); return m;
}
export function flame(name = 'flame') { const o = new THREE.Mesh(flameGeo(), flameMat()); o.name = name; o.castShadow = true; o.customDepthMaterial = o.material.userData.shadow; o.userData.keep = true; return o; }
// fly: 0 = standing in the hand, 1 = streaming behind a thrown ball
export const burn = (o, t, sway = 1, fly = 0) => { const q = o.material.userData; q.time.value = t; q.sway.value = sway; q.fly.value = fly; };

// ---------- the projectile: origin at the middle of the ball, flies along +Z
export function fireball() { const g = new THREE.Group(), ball = flame('ball'); g.name = 'fireball'; ball.rotation.x = -Math.PI / 2; g.add(ball); g.userData.ball = ball; burn(ball, 0, 0.9, 1); return g; }
export const flyFireball = (g, t) => burn(g.userData.ball, t * 1.8, 0.9, 1);

// ---------- the impact, u = 0..1 over about 0.6 s. A white flash for three frames, uneven forked tongues that shoot out and burn away from the root
// in the first third, then three puffs of smoke that rise and shrink, and some embers falling. Origin: the point of impact; the ball came in along +Z
const TONGUE = [[0, 0, 0, 0], [0.004, 0.07, 0, 0.1], [0.03, 0.24, 0, 0.128], [0.012, 0.44, 0.01, 0.09], [-0.05, 0.64, 0.02, 0.056], [-0.035, 0.82, 0, 0.032], [0.045, 1, -0.02, 0]]; // out along y, waving in x
const FORKS = [[[0.02, 0.2, 0, 0], [0.06, 0.32, 0, 0.07], [0.115, 0.46, 0, 0.052], [0.125, 0.59, 0, 0.026], [0.085, 0.72, 0, 0]], [[0.01, 0.36, 0, 0], [0.03, 0.47, 0.01, 0.06], [0.085, 0.62, 0.02, 0.044], [0.13, 0.75, 0.02, 0.02], [0.115, 0.88, 0, 0]]]; // the second tip: low or high on the tongue
//              angle round the path, along it, length, width, which fork, mirrored
const TONGUES = [[1.42, -0.22, 1.12, 1.05, 1, 1], [2.55, 0.12, 0.7, 0.95, 0, -1], [0.3, -0.5, 0.9, 1, 0, 1], [-0.62, -0.05, 0.56, 0.85, -1, 1], [3.95, 0.05, 0.68, 0.8, -1, -1], [1.0, -1.9, 0.84, 0.95, 1, -1]];
const PUFFS = [[-0.13, 0, 0.05, 0.25, 0], [0.15, -0.05, -0.1, 0.19, 0.4], [0.06, 0.2, -0.03, 0.17, 0.9]]; // x, y, z, radius, how late
let popGeo = null;
function burstGeo() {
  if (popGeo) return popGeo;
  const out = sink({ aDir: (s) => s.dir, aSide: (s) => s.side, aKind: (s) => [s.kind, s.ph, s.len ?? 1], aRank: (s) => [s.rank] }), D = V3(), S = V3(), Z = V3(0, 0, 1), O = V3(), still = { ph: 0, dir: [0, 0, 0], side: [0, 0, 0] };
  const ico = (r, d, fn) => { const b = new THREE.IcosahedronGeometry(r, d).attributes.position; for (let i = 0; i < b.count; i += 3) fn([0, 1, 2].map((k) => V3().fromBufferAttribute(b, i + k)), i / 3); };
  // flash: a star of twenty uneven points
  [[1, '#ffd23a'], [0.8, '#fff6b0'], [0.6, '#ffffff']].forEach(([k, c]) => { out.set = { ...still, kind: 0, rank: 7 - k }; const col = lin(c); ico(0.29 * k, 0, (t, i) => { const v = t.map((q) => out.put(q, O, 0, col)), tip = out.put(D.copy(t[0]).add(t[1]).add(t[2]).normalize().multiplyScalar([0.64, 0.42, 0.52, 0.38, 0.58][(i * 3) % 5] * k), O, 0, col); for (let j = 0; j < 3; j++) out.tri(v[j], v[(j + 1) % 3], tip); }); });
  // the heart of the fire, which the tongues grow out of
  [[0.25, '#e2391a', 1], [0.215, '#ff6f1c', 0], [0.18, '#ffc22a', 0]].forEach(([k, c, d], n) => { out.set = { ...still, kind: 4, rank: n + 0.05 }; ico(k, d, (t) => out.tri(...t.map((q) => out.put(q, O, 0, lin(c))))); });
  // the tongues: each has a second tip, but for the two short ones
  TONGUES.forEach(([a, z, len, w, fork, m], i) => {
    D.set(Math.cos(a), Math.sin(a), z).normalize(); S.crossVectors(Z, D).normalize().multiplyScalar(m); S.y += 0.45; S.addScaledVector(D, -S.dot(D)).normalize(); const dir = D.toArray(), side = S.toArray(), ph = (i * 0.37) % 1, fit = (l) => l.map(([x, y, zz, r]) => [x * w, y, zz * w, r * w]);
    [[0, '#e2391a', '#b91d1b'], [0.026, '#ff6f1c', '#f4501a'], [0.066, '#ffc22a', '#ffa21c']].forEach(([inset, c0, c1], n) => { const A = lin(c0), B = lin(c1), color = (v) => blendC(A, B, sstep(0.3, 0.9, v)); out.set = { kind: 1, ph, len, dir, side, rank: n + i * 0.02 };
      shell(out, fit(TONGUE), inset, { seg: [5, 4, 4][n], rings: [6, 5, 3][n], color }); if (fork >= 0 && n < 2) shell(out, fit(FORKS[fork]), inset * 0.8, { seg: 4, rings: [4, 3][n], color }); });
  });
  // smoke: round puffs, always turned to the eye. Three flat steps, each a smaller round set higher in the last, so the shade gathers underneath. Where puffs
  // touch, the same steps run together into one cloud
  PUFFS.forEach(([x, y, z, r, late], i) => [['#85705f', 1, 0, 0, 24], ['#a8937f', 0.87, -0.03, 0.12, 22], ['#c6b39d', 0.56, -0.1, 0.32, 16]].forEach(([c, k, cx, cy, N], n) => {
    const col = lin(c); out.set = { kind: 2, ph: late, dir: [x, y, z], side: [0, 0, 0], rank: n - 4 + i * 0.1 }; const mid = out.put(D.set(cx * r, cy * r, 0), O, 0, col), l = Array.from({ length: N }, (_, j) => { const b = j / N * TAU; return out.put(D.set((cx + Math.sin(b) * k) * r, (cy + Math.cos(b) * k) * r, 0), O, 0, col); }); l.forEach((a, j) => out.tri(a, l[(j + 1) % N], mid)); }));
  for (let i = 0; i < 9; i++) { const y = 0.75 - 1.1 * i / 9, r = Math.sqrt(1 - y * y), a = i * 2.39996 + 0.4, k = 0.04 * (1 - 0.13 * (i % 4)); out.set = { kind: 3, rank: 6, ph: (i * 0.37) % 1, dir: [Math.cos(a) * r, y, Math.sin(a) * r - 0.15], side: [0, 0, 0] }; const c = lin(i % 3 ? '#ff7a1c' : '#ffc22a'), v = [[1, 0, 0], [-1, 0, 0], [0, 1.5, 0], [0, -1.5, 0], [0, 0, 1], [0, 0, -1]].map((q) => out.put(D.set(...q).multiplyScalar(k), O, 0, c)); for (const x of [0, 1]) for (const yy of [2, 3]) for (const z of [4, 5]) out.tri(v[x], v[yy], v[z]); }
  popGeo = out.done(1.2); popGeo.boundingBox = new THREE.Box3(V3(-0.8, -0.8, -0.8), V3(0.8, 0.8, 0.8)); return popGeo;
}
export function burst() {
  const u = { value: 0 }, m = fxMat('burst', { fU: u }, 'uniform float fU; attribute vec3 aDir, aSide, aKind;\n', `
    float u = fU, ph = aKind.y;
    if (aKind.x < 0.5) { transformed *= u < 0.09 ? 0.72 + 5.0 * u : 1.15 * (1.0 - smoothstep(0.09, 0.17, u)); }
    else if (aKind.x < 1.5) { // a tongue lies along a curved path from its root to its tip; the tip shoots out and slows, then the root burns away after it
      float far = aKind.z, y = position.y, a = 1.0 - pow(1.0 - clamp(u / 0.24, 0.0, 1.0), 2.6), head = far * mix(0.25, 1.0, a), burnt = clamp((u - 0.15 - 0.03 * ph) / 0.17, 0.0, 1.0), s = mix(head * burnt * 0.96, head, y);
      float k = 0.9 / far, an = k * s; vec3 T = aDir * cos(an) + aSide * sin(an), N = aSide * cos(an) - aDir * sin(an), B = cross(N, T);
      float w = smoothstep(0.02, 0.1, u) * (1.0 - burnt * burnt * 0.9) * step(burnt, 0.995), wave = 0.05 * y * sin(y * 8.0 - u * 34.0 + ph * 6.0);
      transformed = (aDir * sin(an) + aSide * (1.0 - cos(an))) / k + (N * (position.x + wave) + B * position.z) * w; }
    else if (aKind.x > 3.5) { transformed *= smoothstep(0.02, 0.1, u) * (1.0 - smoothstep(0.13, 0.225, u)); }
    else if (aKind.x < 2.5) { // smoke: swells up out of the dying fire, rises, and draws in to nothing as one cloud
      float q = clamp((u - 0.2 - 0.07 * ph) / 0.66, 0.0, 1.0), s = smoothstep(-0.05, 0.24, q) * (1.0 - smoothstep(0.4, 0.95, q)); vec2 p = position.xy * s;
      vec3 R = normalize(vec3(modelViewMatrix[0][0], modelViewMatrix[1][0], modelViewMatrix[2][0])), U = normalize(vec3(modelViewMatrix[0][1], modelViewMatrix[1][1], modelViewMatrix[2][1]));
      transformed = R * p.x + U * p.y + aDir * (0.35 + 0.65 * s) + vec3(0.0, 0.5 * (1.0 - (1.0 - q) * (1.0 - q)), 0.0); }
    else { float a = 1.0 - pow(1.0 - u, 2.2); transformed = position * (1.0 - u * u) * smoothstep(0.02, 0.1, u) + aDir * a * (0.72 + 0.3 * ph) - vec3(0.0, 0.55 * u * u, 0.0); }`,
  'if (aKind.x > 0.5 && aKind.x < 1.5) vColor.rgb = mix(vColor.rgb, vec3(0.7, 0.04, 0.012), 0.4 * smoothstep(0.2, 0.34, fU));');
  const o = new THREE.Mesh(burstGeo(), m); m.userData.u = u; o.name = 'burst'; o.visible = false; o.userData.keep = true; return o;
}
export function setBurst(o, u) { o.visible = u > 0 && u < 1; if (o.visible) o.material.userData.u.value = u; }

// ---------- view 0: the pickup is a scroll (_spells_scroll.js)
const SPELL = { id: 'fireball', school: 'ember', type: 'bolt' };
const buildField = (o = {}) => scroll({ ...SPELL, face: o.face || 'spell' });
const animField = (g, t, { anim = 'idle' } = {}) => (anim === 'collect' ? collect(g, t % 1.8) : idle(g, t));

// ---------- view 2: every spell of the base set, then a school scroll and a mystery scroll
const FAMILY = [['fireball', 'ember', 'bolt'], ['ice_bolt', 'rime', 'bolt'], ['chain_lightning', 'tempest', 'bolt'], ['heal', 'dawn', 'ward'], ['shield_bubble', 'dawn', 'ward'], ['blink', 'dusk', 'move'], ['levitate', 'clockwork', 'move'], ['gust', 'tempest', 'bolt'], ['quake', 'grove', 'zone'],
  ['time_slow', 'clockwork', 'charm'], ['summon_sprite', 'dawn', 'summon'], ['star_rain', 'dawn', 'zone'], ['bubble_trap', 'tide', 'charm'], ['spring_leap', 'clockwork', 'move'], ['treasure_magnet', 'clockwork', 'trick'], ['sparkle_nova', 'dawn', 'bolt'], ['gust', 'tempest', 'bolt', 'school'], ['blink', 'dusk', 'move', 'mystery']];
function buildFamily() { const g = new THREE.Group(), all = FAMILY.map(([id, school, type, face], i) => { const o = scroll({ id, school, type, face, halo: false }), w = new THREE.Group(); w.position.set((i % 6 - 2.5) * 1.32, (2 - Math.floor(i / 6)) * 1.24, 0); w.add(o); g.add(w); return o; }); g.userData.all = all; return g; }
const animFamily = (g, t) => g.userData.all.forEach((o, i) => { idle(o, t + i * 0.7); const J = o.userData.J; J.spin.position.y = SPIN_Y; J.spin.rotation.y = 0.32 * Math.sin((t - 0.35) * 1.3); });

// ---------- view 1: Pip throws it. One loop: the flame lights in his mitten, he coils away with it, lifts his front foot, steps into the throw, the body
// turns first and the arm whips after it, and he follows through before stepping back
const LOOP = 2.6, THROW = 1.05, FLY = 0.2, POP = 0.62, LEN = 1.75, YAW = -0.2, HELD = 0.52, MIDZ = 1.1, FLYY = 0.86;
const KEY = { // [time, values...], eased between
  arm: [[0, 0.75, -0.5, 0.45], [0.4, 0.75, -0.15, 0.6], [0.8, 0.9, 0.12, -0.75], [0.87, 0.9, 0.16, -0.8], [THROW, 0.7, 0, 0.82], [1.24, -0.5, -0.72, 0.72], [1.5, -0.45, -0.75, 0.66], [2.05, 0.75, -0.6, 0.35], [LOOP, 0.75, -0.5, 0.45]], // where the right arm points, from the shoulder
  off: [[0, -0.75, -0.6, 0.25], [0.4, -0.7, -0.45, 0.5], [0.85, -0.45, 0, 1], [1, -0.9, -0.2, 0.35], [1.2, -0.95, -0.35, -0.55], [1.5, -0.95, -0.4, -0.45], [2.05, -0.75, -0.62, 0.2], [LOOP, -0.75, -0.6, 0.25]], // the left one
  turn: [[0, 0, 0], [0.35, 0.1, 0.02], [0.82, 1, -0.16], [0.87, 1.04, -0.18], [THROW, 0.05, 0.14], [1.24, -0.66, 0.36], [1.45, -0.6, 0.3], [2.05, 0, 0], [LOOP, 0, 0]], // chest: twist (+ takes the throwing shoulder back), lean
  hips: [[0, 0, 0, 0, 0], [0.4, 0.12, -0.02, -0.012, -0.01], [0.8, 0.5, 0.035, -0.02, -0.06], [0.86, 0.46, 0.03, -0.022, -0.04], [THROW, -0.12, -0.01, -0.03, 0.075], [1.24, -0.32, -0.02, -0.036, 0.1], [1.5, -0.28, -0.015, -0.03, 0.092], [2.05, 0, 0, 0, 0], [LOOP, 0, 0, 0, 0]], // turn, x, y, z
};
const at = (k, u) => { const l = KEY[k]; let i = 0; while (i < l.length - 2 && u >= l[i + 1][0]) i++; const a = l[i], b = l[i + 1], k0 = clamp((u - a[0]) / (b[0] - a[0]), 0, 1), q = b[0] === THROW ? Math.pow(k0, 1.6) : a[0] === THROW ? 1 - Math.pow(1 - k0, 2.2) : K.ease(k0); /* the throw gathers speed right up to the release */ return a.slice(1).map((v, j) => mix(v, b[j + 1], q)); };
// feet, in Pip's own units: where they stand (x, z, turn). They only move while they are in the air
const STAND = { L: [-0.128, 0, -0.22], R: [0.128, 0, 0.22] }, STEP_L = [-0.135, 0.215, -0.1];
const stride = (u, a, b, p, q) => { const k = clamp((u - a) / (b - a), 0, 1), e = K.ease(k); return { p: p.map((v, i) => mix(v, q[i], e)), up: Math.sin(k * Math.PI) }; };
const footL = (u) => { const go = u < 1.4, o = go ? stride(u, 0.5, 0.97, STAND.L, STEP_L) : stride(u, 1.62, 1.98, STEP_L, STAND.L); return { x: o.p[0], z: o.p[1], yaw: o.p[2], y: o.up * (go ? 0.11 : 0.05), pitch: (go ? -0.35 : 0.12) * o.up }; };
const footR = (u) => { const k = sstep(0.93, 1.1, u) * (1 - sstep(1.62, 1.95, u)); return { x: STAND.R[0], z: STAND.R[1], yaw: STAND.R[2], y: 0, pitch: 0.62 * k }; }; // the back foot rolls up onto its toes
const DOWN = V3(0, -1, 0), v1 = V3(), v2 = V3(), v3 = V3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(), TOE = 0.2;
function leg(pip, k, f) { // both leg bones worked out from where the foot is
  const { D, joints: J } = pip, l1 = D.t1, l2 = D.hip - D.t1 - D.ankle, hips = J.hips, toe = f.pitch > 0 && f.y < 1e-4 ? TOE : 0; // toe: the tip of the boot stays where it is while the heel comes up
  qa.setFromEuler(eu.set(0, f.yaw, 0)); v2.set(0, 0, toe).applyQuaternion(qa); qb.setFromEuler(eu.set(f.pitch, f.yaw, 0, 'YXZ')); eu.order = 'XYZ'; v1.set(0, D.ankle, -toe).applyQuaternion(qb).add(v2); v1.x += f.x; v1.y += f.y; v1.z += f.z;
  qa.copy(hips.quaternion).invert(); v2.copy(v1).sub(hips.position).applyQuaternion(qa).sub(J['leg' + k].position); const d = clamp(v2.length(), 0.06, l1 + l2 - 1e-4), bend = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  v3.set(0, -l1 - l2 * Math.cos(bend), -l2 * Math.sin(bend)).normalize(); J['leg' + k].quaternion.setFromUnitVectors(v3, v2.normalize()); J['shin' + k].rotation.set(bend, 0, 0);
  qa.copy(hips.quaternion).multiply(J['leg' + k].quaternion).multiply(J['shin' + k].quaternion).invert(); J['foot' + k].quaternion.copy(qa).multiply(qb);
}
function limb(pip, k, U, F) { // upper arm and forearm, each pointed the way it should go in Pip's own space
  const J = pip.joints; qa.copy(J.hips.quaternion).multiply(J.spine.quaternion).invert(); v1.set(...U).normalize().applyQuaternion(qa); J['arm' + k].quaternion.setFromUnitVectors(DOWN, v1);
  qa.premultiply(qb.copy(J['arm' + k].quaternion).invert()); v1.set(...F).normalize().applyQuaternion(qa); J['fore' + k].quaternion.setFromUnitVectors(DOWN, v1);
}
const ID = new THREE.Quaternion(), LAID = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -Math.PI / 2), H = V3();
function pose(g, u, t, dt) {
  const { s, pip } = g.userData, J = pip.joints; pip.pose(t, 'stand', dt); const [turn, x, y, z] = at('hips', u), [tw, ln] = at('turn', u);
  J.hips.rotation.set(0, turn, 0); J.hips.position.set(x, pip.D.hip + y + Math.sin(t * 2.1) * 0.004, z); J.spine.rotation.set(ln, tw - turn, 0, 'YXZ'); J.head.rotation.set(-ln * 0.75, -tw * 0.88, 0, 'YXZ');
  leg(pip, 'L', footL(u)); leg(pip, 'R', footR(u)); limb(pip, 'R', at('arm', u), at('arm', Math.max(0, u - 0.03))); limb(pip, 'L', at('off', u), at('off', u).map((v, i) => v + [0.25, 0.1, 0.35][i]));
  s.updateMatrixWorld(true); return s.worldToLocal(pip.J.handR.getWorldPosition(H));
}
const seat = (size, h, u, out) => { const [x, y, z] = at('arm', u); return out.set(x, y, z).normalize().multiplyScalar(0.45).add(v1.set(0, 0.9, 0)).normalize().multiplyScalar(R * size + 0.075).add(h); }; // the flame sits on the mitten
function buildCast() {
  const g = new THREE.Group(), s = new THREE.Group(), pip = makePip(), ball = flame('ball'), pop = burst(); s.rotation.y = YAW; s.position.set(-Math.sin(YAW) * MIDZ, 0, -Math.cos(YAW) * MIDZ); g.add(s); s.add(pip.root, ball, pop);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 2.1), K.glow('#ffffff')); frame.geometry.setDrawRange(0, 0); frame.name = 'framing'; frame.position.set(0, 1, 1.4); s.add(frame); // draws nothing: keeps the whole throw in the picture
  g.userData = { s, pip, ball, pop }; g.updateMatrixWorld(true); g.userData.from = seat(HELD, pose(g, THROW, 0, 1), THROW, V3()); return g; // from: where the ball leaves the mitten
}
function animCast(g, t, { dt = 1 / 60 } = {}) {
  const { ball, pop, from } = g.userData, u = ((t % LOOP) + LOOP) % LOOP, h = pose(g, u, t, dt), a = u - THROW, grow = sstep(0.08, 0.42, u) * (1 + 0.18 * Math.sin(clamp((u - 0.3) / 0.3, 0, 1) * Math.PI));
  ball.visible = grow > 0.01 && a < FLY; const lay = sstep(-0.09, 0.05, a); burn(ball, t + Math.max(0, a) * 0.8, 1, sstep(0.01, 0.13, a)); ball.quaternion.slerpQuaternions(ID, LAID, lay);
  if (a < 0) { ball.scale.setScalar(Math.max(HELD * grow, 1e-3)); seat(HELD * grow, h, u, ball.position); } else { // it keeps its speed all the way, and slides onto the flight line in the first tenth of a second
    const e = sstep(0, 0.1, a); ball.scale.setScalar(mix(HELD, 1, sstep(0, 0.16, a))); ball.position.set(mix(from.x, 0.1, e), mix(from.y, FLYY, e), mix(from.z, 0.65 + LEN, a / FLY)); }
  pop.position.set(0.1, FLYY, 0.75 + LEN); setBurst(pop, (a - FLY + 0.017) / POP);
}

export default {
  id: 'spell_fireball', label: 'Fireball', family: 'Spells', old: 'spell_fireball',
  blurb: 'A magic scroll with a flame painted on it. Red silk means the Ember school. Cast, Pip steps in and throws a ball of fire that bursts into forked flames and a puff of smoke.',
  build: buildField, anims: ['idle', 'collect'], animate: animField,
  hitbox: HITBOX,
  variants: [{ label: 'Spell' }, { label: 'Only the school shows', opts: { face: 'school' } }, { label: 'Mystery', opts: { face: 'mystery' } }],
  views: [
    { label: 'The scroll' },
    { label: 'Cast', build: buildCast, animate: animCast, anims: ['cast'], hitbox: [] },
    { label: 'The whole family', build: buildFamily, animate: animFamily, anims: ['idle'], hitbox: [] },
  ],
  notes: 'Pickup: nodes `spin` (rests at y 0.7) and `halo` as the game expects. `revealCard` maps to face. Run idle(g, t), and collect(g, t, { face, from }) when taken: 1.25 s, longer than the 0.22 s shrink the game has now. Animate each frame only near the camera: idle moves the paper on the CPU. '
    + 'flame() is the upright one: burn(flame, t, sway, fly) moves it, fly 0..1 streams it out behind. fireball() is the projectile: origin in the middle of the ball, radius 0.32 m as now, flies along +Z; run flyFireball(ball, t). burst() is the impact, about 1 m in radius, with its origin at the point of impact: setBurst(burst, u), u = 0..1 over 0.6 s. All three are one draw, unlit, and their motion runs on the graphics card. '
    + 'In magic.js they replace the magic_fireball mesh and the onImpact particles. The Cast view flies slower than the game (24 m/s).',
};
