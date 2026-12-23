// The game's stylised FIRE, shared by every piece that burns. Solid nested shapes: deep orange outside, gold inside, pale core.
//
//   import { addFire, animateFire } from './_fire.js';
//   const f = addFire(m, 'bowl', { name: 'flame', p: [0, 1.2, 0], r: 0.4, h: 0.8 });   // m = Model; call before m.done()
//   animate(group, t) { animateFire(group, t); }                                      // licks every fire in the group, loops every FIRE_LOOP s
// Kinds: 'bowl' (one plump curled flame with side tongues), 'column' (tall jet), 'small' (candle, torch, sputter).
// A fire is ONE mesh and ONE draw call. Grow, shrink or hide it with its node (scale / visible); the licking happens inside the mesh.
//
// How it works: each tongue is a teardrop built straight, then laid along a bending spine every frame, so the layers of a tongue bend
// together and never poke through each other. Only the far side of each layer is drawn, so from every angle you look past the orange
// into the gold and then the core: a clean cartoon outline with no transparency and no sorting.
import { THREE, M, TAU, clamp, mix, sstep, skinGrid, rng } from '../worldkit.js';

export const FIRE_LOOP = 2.4; // seconds
export const FIRE = { outer: 0xff5208, tip: 0xf23a0c, middle: 0xffb514, core: 0xfff2ae };
let MAT; // aPush (metres) sets the outer layers a little deeper than the inner ones, so overlapping tongues melt into one outline
export function fireMat() {
  if (MAT) return MAT; MAT = M(0xffffff, { kind: 'glow', side: THREE.BackSide }).clone();
  MAT.onBeforeCompile = (s) => { s.vertexShader = 'attribute float aPush;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = projectionMatrix * (mvPosition - vec4(0.0, 0.0, aPush, 0.0)); gl_Position.z = q.z / q.w * gl_Position.w; }'); };
  MAT.customProgramCacheKey = () => 'tbFire'; return MAT;
}

const TEAR = (s) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, 0.52))), 1.08);                  // plump low, long point
const JET = (s) => mix(0.66, 1, sstep(0, 0.32, s)) * Math.pow(Math.max(0, 1 - Math.pow(s, 2)), 1.05) * sstep(-0.02, 0.012, s); // narrow at the mouth, swells, closes to a point
// layer: [first s, last s, width, colour, never wider than this share of the outer layer]
const LAYERS = [[0, 1, 1, 'outer', 1], [0.035, 0.74, 0.7, 'middle', 0.8], [0.06, 0.47, 0.42, 'core', 0.55]];

// Tongue: { x, y, z foot; a direction it leans to; h, r; lean, curl (radians); wave (how much it licks); k licks per loop; ph 0..1;
//           pin 0..1: how far the tip is pulled back over the foot (1 = dead upright; the body still ripples); side: sideways sway of the tip;
//           layers 1..3; prof; rise: [toY, spin] = is born at y, climbs to toY while turning by spin, melts away, `k` times per loop }
function makeFire(T, { colors = FIRE, detail = 1 } = {}) {
  const pos = [], uv = [], col = [], idx = [], src = [], push = [], fat = Math.max(...T.map((t) => t.r)); const c0 = new THREE.Color(), c1 = new THREE.Color();
  for (const t of T) {
    const prof = t.prof || TEAR; t.start = pos.length / 3;
    for (let l = 0; l < (t.layers ?? 3); l++) {
      const [a, b, w, cn, lim] = LAYERS[l], big = t.big ? 1 : 0, seg = Math.round(([8, 7, 6][l] + big * 4) * detail), rings = Math.round(([8, 6, 5][l] + big * (t.prof ? 8 : 5)) * detail);
      const g = skinGrid(seg, rings, (u, v) => { const e = v * v * (3 - 2 * v) * 0.6 + v * 0.4, s = mix(a, b, e), q = clamp((s - a) / (b - a)), R = t.r * Math.min(w * prof(q), lim * prof(s) + 1e-4); return new THREE.Vector3(Math.sin(u * TAU) * Math.max(R, 1e-4), s, Math.cos(u * TAU) * Math.max(R, 1e-4)); }, { uvm: false });
      const base = pos.length / 3, P = g.attributes.position, U = g.attributes.uv; c0.set(colors[cn]); c1.set(l ? colors[cn] : colors.tip);
      for (let i = 0; i < P.count; i++) { src.push(P.getX(i), P.getY(i), P.getZ(i)); pos.push(0, 0, 0); push.push([1.7, 0.85, 0][l] * fat * (t.rise ? 1 : sstep(0.05, 0.4, P.getY(i)))); uv.push(U.getX(i), U.getY(i)); const k = l ? 0 : sstep(0.35, 1, P.getY(i)); col.push(mix(c0.r, c1.r, k), mix(c0.g, c1.g, k), mix(c0.b, c1.b, k)); }
      for (let i = 0; i < g.index.count; i += 3) idx.push(g.index.getX(i) + base, g.index.getX(i + 2) + base, g.index.getX(i + 1) + base); // laying it along the spine mirrors it
    }
    t.end = pos.length / 3;
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3], ['aPush', push, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.userData.worldUV = true; g.userData.fire = { T, src: new Float32Array(src) };
  const mesh = new THREE.Mesh(g, fireMat()); mesh.castShadow = mesh.receiveShadow = false; mesh.userData.fire = true;
  // pose() would only move positions; normals are kept at rest because the paint is unlit
  poseFire(mesh, 0.6); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.35; return mesh;
}
const N = 20, sx = new Float32Array(N + 1), sy = new Float32Array(N + 1), th = new Float32Array(N + 1);
function poseFire(mesh, time) {
  const g = mesh.geometry, { T, src } = g.userData.fire, out = g.attributes.position.array, W = TAU * time / FIRE_LOOP;
  for (const t of T) {
    const k = t.k ?? 2, ph = (t.ph ?? 0) * TAU; let size = 1, y0 = t.y || 0, a = t.a || 0, h = t.h, off = 1;
    if (t.rise) { const q = (((time / FIRE_LOOP * k + (t.ph ?? 0)) % 1) + 1) % 1; size = Math.pow(Math.sin(Math.PI * clamp(q)), 0.6); y0 = mix(y0, t.rise[0], q); a += (t.rise[1] || 0) * q; off = mix(1, t.rise[2] ?? 1, q); }
    else h *= 1 + (t.jump ?? 0.09) * Math.sin(W * k + ph * 1.7);
    h *= size; const wave = t.wave ?? 0.4, lean = t.lean ?? 0, curl = t.curl ?? 0, ds = h / N, lick = t.rise ? 2 : k;
    sx[0] = sy[0] = 0;
    for (let i = 0; i <= N; i++) { const s = i / N; th[i] = lean * Math.cos(s * 2.7) + curl * s * s * s + wave * Math.min(1, s * 1.6) * Math.sin(W * lick + ph - s * (t.ripple ?? 4.2)); if (i) { const m = (th[i] + th[i - 1]) / 2; sx[i] = sx[i - 1] + Math.sin(m) * ds; sy[i] = sy[i - 1] + Math.cos(m) * ds; } }
    if (t.pin) { const e = sx[N] * t.pin; for (let i = 1; i <= N; i++) sx[i] -= e * i / N; }
    const dx = Math.sin(a), dz = Math.cos(a), foot = (t.d || 0) * off, X = (t.x || 0) + dx * foot, Z = (t.z || 0) + dz * foot;
    for (let i = t.start; i < t.end; i++) {
      const s = src[i * 3 + 1], f = s * N, j = Math.min(N - 1, f | 0), q = f - j, O = mix(th[j], th[j + 1], q), puff = size * (1 + (t.puff ?? 0.09) * Math.sin(W * lick * 1 + ph - s * 7)), x = src[i * 3] * puff, z = src[i * 3 + 2] * puff;
      const u = mix(sx[j], sx[j + 1], q) + x * Math.cos(O), y = mix(sy[j], sy[j + 1], q) - x * Math.sin(O), side = z + h * (t.side ?? 0.07) * s * s * Math.sin(W * lick + ph * 2 + 1.3 - s * 3);
      out[i * 3] = X + dx * u + dz * side; out[i * 3 + 1] = y0 + y; out[i * 3 + 2] = Z + dz * u - dx * side;
    }
  }
  g.attributes.position.needsUpdate = true;
}

// Recipes. r = half width of the whole fire, h = height of the tallest tip (both in metres, at rest).
const KINDS = {
  bowl({ r, h, a = 1.9, seed = 1 }) {
    const R = rng(seed), T = [{ big: 1, a, h: h * 1.12, r: r * 0.77, lean: -0.32, curl: 1.35, wave: 0.3, k: 2, ph: 0 }];
    for (let i = 0; i < 4; i++) T.push({ a: a + 0.7 + i * TAU / 4, d: r * 0.52, h: h * [0.74, 0.5, 0.64, 0.46][i], r: r * [0.4, 0.36, 0.4, 0.34][i], lean: 0.34, curl: 1.1, wave: 0.42, k: i % 2 ? 2 : 3, ph: 0.2 + i * 0.27 + R() * 0.05, layers: 2 });
    for (let i = 0; i < 2; i++) T.push({ a: a + 2.6 + 1.6 * i, d: r * 0.62, y: h * 0.6, h: h * 0.24, r: r * 0.16, lean: 0.2, curl: 0.8, wave: 0.4, k: 1, ph: 0.15 + i * 0.5, layers: 2, rise: [h * 1.12, 0.8, 0.8] });
    return T;
  },
  small({ r, h, a = 1.9 }) {
    return [{ big: 1, a, h: h * 1.1, r: r * 0.8, lean: -0.25, curl: 1.4, wave: 0.38, k: 3 }, { a: a + 2.2, d: r * 0.5, h: h * 0.55, r: r * 0.42, lean: 0.35, curl: 1, k: 2, ph: 0.4, layers: 2 }, { a: a - 1.8, d: r * 0.5, h: h * 0.45, r: r * 0.4, lean: 0.35, curl: 1, k: 3, ph: 0.7, layers: 2 }];
  },
  // An upright jet: the trunk ripples but its tip stays over the mouth; crowns of four tongues peel off evenly all round and climb it.
  column({ r, h, a = 1.7 }) {
    const T = [{ big: 1, prof: JET, a, h: h * 1.03, r: r * 0.84, wave: 0.2, ripple: 8, pin: 0.75, side: 0.02, puff: 0.12, jump: 0.03, k: 4 }];
    for (let c = 0; c < 2; c++) for (let i = 0; i < 4; i++) T.push({ a: a + (i + c / 2) * TAU / 4, d: r * 0.42, y: h * 0.05, h: h * 0.3, r: r * 0.36, lean: 0.32, curl: 1.2, wave: 0.16, side: 0.03, k: 2, ph: c / 2 + 0.1, layers: 2, rise: [h * 0.62, 0.5, 0.5] });
    for (let i = 0; i < 2; i++) T.push({ a: a + 1 + i * Math.PI, d: r * 0.6, y: h * 0.6, h: h * 0.09, r: r * 0.16, lean: 0.2, curl: 0.8, k: 2, ph: 0.1 + i / 2, layers: 2, rise: [h * 0.98, 1, 0.5] });
    return T;
  },
};
// Adds a fire to a Model under its own named node (returned). o: name, p, in (parent node), r, h, a (way the main tip curls), colors, detail
export function addFire(m, kind = 'bowl', o = {}) {
  const n = m.node(o.name || 'flame', o.p || [0, 0, 0], o.in); n.add(makeFire(KINDS[kind]({ r: 0.4, h: 0.8, ...o }), o)); return n;
}
// Licks every visible fire below `group` for time t (seconds). Seamless every FIRE_LOOP seconds. Offset t to put two fires out of step.
export function animateFire(group, t) { group.traverseVisible((o) => { if (o.userData.fire) poseFire(o, t); }); }
