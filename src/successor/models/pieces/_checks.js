import { M, THREE, V3, ball, clamp, lathe, mix, sstep } from '../worldkit.js';
import { crisp } from './_craft.js';
// One look for every checkpoint and every ending: a white pole with a gold ball on a painted foot, and big checks.
// Red and white checks: a checkpoint. Black and white checks: the end. Grey and white checks: a checkpoint nobody has reached yet.
export const RED = ['#e3263a', '#fffdf6'], BLACK = ['#23232d', '#fffdf6'], GREY = ['#aeb3c4', '#f1f2f6'], FOOT = '#8ba3c2', WHITE = '#fff8ea', GOLD = 0xffc430;
export const golden = (color = GOLD) => M(color, { kind: 'metal', glow: 0.22 });
// The maker's colours on an ending: { dark, light, ball, foot }, and `pole` when it differs from the light checks.
export const ends = (c = {}) => ({ checks: [c.dark ?? BLACK[0], c.light ?? BLACK[1]], pole: { footColor: c.foot ?? FOOT, poleColor: c.pole ?? WHITE, knobColor: c.ball ?? GOLD } });
const own = new WeakMap(), scratch = new Map(), dyed = new Map(), tone = (hex, k) => new THREE.Color(hex).offsetHSL(0, 0, k);
const tonesOf = (pair) => { const k = pair.join(); let t = dyed.get(k); if (!t) { if (dyed.size > 64) dyed.clear(); dyed.set(k, (t = pair.map((h) => [tone(h, 0), tone(h, -0.05)]))); } return t; };

// ------------------------------------------------------------------ pole
// Stands on the ground at `p`. The mast is its own node, so it can shiver. Returns it; its origin is the top of the foot.
export function pole(m, { p = [0, 0, 0], h = 2.4, foot = 0.49, high = 0.22, r = 0.08, knob = 0.15, name = 'mast', footColor = FOOT, poleColor = WHITE, knobColor = GOLD } = {}) {
  m.add(crisp(lathe([[0, 0], [foot, 0], [foot * 0.87, high - 0.03], [foot * 0.81, high], [0, high]], { seg: 24, fillet: 0 })), M(footColor, { glow: 0.12 }),
    { p, ao: false, shade: (x, y, z) => (y < 0.01 ? 0.8 : Math.hypot(x, z) < 0.01 ? 0.8 : 1) });
  const mast = m.node(name, [p[0], p[1] + high, p[2]]);
  m.add(lathe([[r, 0], [r * 0.72, h - high]], { seg: 10, fillet: 0 }), M(poleColor, { kind: 'gloss', reflect: 0.03, glow: 0.2 }), { in: mast });
  m.add(ball(knob, 12, 8), golden(knobColor), { p: [0, h - high + knob * 0.66, 0], in: mast, ao: false });
  return mast;
}

// ------------------------------------------------------------------ hard checks
// A box cut into checks on every side. `lies`: it lies on the ground, so its bottom is one plain face. `pair` is [colour, white]; the check colour turns round the corners like painted wood.
export function checkBox(nx, ny, nz, w, h, d, pair, lies = false) {
  const pos = [], nor = [], col = [], n = [nx, ny, nz], s = [w, h, d], C = pair.map((c) => new THREE.Color(c));
  for (let a = 0; a < 3; a++) for (const side of [1, -1]) { const b = (a + 1) % 3, c = (a + 2) % 3, one = lies && a === 1 && side < 0, nb = one ? 1 : n[b], nc = one ? 1 : n[c];
    for (let i = 0; i < nb; i++) for (let j = 0; j < nc; j++) { const cell = []; cell[a] = side > 0 ? n[a] - 1 : 0; cell[b] = i; cell[c] = j; const k = C[(cell[0] + cell[1] + cell[2]) % 2];
      const v = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([p, q]) => { const o = []; o[a] = side * s[a] / 2; o[b] = ((i + p) / nb - 0.5) * s[b]; o[c] = ((j + q) / nc - 0.5) * s[c]; return o; }); if (side < 0) v.reverse();
      for (const t of [0, 1, 2, 0, 2, 3]) { pos.push(...v[t]); const q = [0, 0, 0]; q[a] = side; nor.push(...q); col.push(k.r, k.g, k.b); } } }
  const g = new THREE.BufferGeometry(); for (const [k, l] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g;
}
export const painted = () => clothMaterial();
// A line of checks painted across the ground, two rows deep.
export const line = (m, w, pair, { rows = 2, size = 0.5 } = {}) => m.add(checkBox(Math.max(2, Math.round(w / size)), 1, rows, w, 0.03, rows * size, pair, true), painted(), { p: [0, 0.015, 0], ao: false, shadow: false });

// ------------------------------------------------------------------ cloth checks
// A sheet with a front, a back and cut edges. The corners of each check are its own, so the checks stay sharp while the sheet moves.
// spec: { cols, rows, sub (steps in one check), half (half the thickness), on, off } and, for a flag, { len, high }.
function grid(spec) {
  const key = [spec.cols, spec.rows, spec.sub].join(); if (scratch.has(key)) return scratch.get(key);
  const nu = spec.cols * spec.sub, nv = spec.rows, id = (i, j) => i * (nv + 1) + j, corners = [], quad = (a, b, c, d) => corners.push(a, b, c, a, c, d); // [i, j, side, edge, column, row]
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (const s of [1, -1]) { const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a, b, s, 0, i, j]); if (s < 0) p.reverse(); quad(...p); }
  for (let i = 0; i < nu; i++) { quad([i, nv, 1, 1, i, nv - 1], [i + 1, nv, 1, 1, i, nv - 1], [i + 1, nv, -1, 1, i, nv - 1], [i, nv, -1, 1, i, nv - 1]); quad([i, 0, -1, 1, i, 0], [i + 1, 0, -1, 1, i, 0], [i + 1, 0, 1, 1, i, 0], [i, 0, 1, 1, i, 0]); }
  for (let j = 0; j < nv; j++) quad([nu, j, 1, 2, nu - 1, j], [nu, j, -1, 2, nu - 1, j], [nu, j + 1, -1, 2, nu - 1, j], [nu, j + 1, 1, 2, nu - 1, j]);
  const P = Array.from({ length: (nu + 1) * (nv + 1) }, () => V3()), o = { nu, nv, id, corners, P, N: P.map(() => V3()), fold: new Float32Array(P.length) }; scratch.set(key, o); return o;
}
// One material for every cloth: the vertex colour lights itself a little, so a flat colour stays clean on the shaded side.
// Its shader is whole by itself, with the kit's soft sky rim written in, so the game can use it as it is (gfx/modelMaterial.js, ownShader).
const RIM = `{ vec3 cn = normalize(vNormal); float up = (vec4(cn, 0.0) * viewMatrix).y * 0.5 + 0.5, rf = pow(1.0 - clamp(dot(cn, normalize(vViewPosition)), 0.0, 1.0), 2.6);
  outgoingLight += (diffuseColor.rgb * 0.75 + 0.25) * vec3(0.686, 0.871, 1.0) * rf * up * 0.12; }
#include <opaque_fragment>`;
let CLOTH; const clothMaterial = () => { if (CLOTH) return CLOTH; CLOTH = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }); CLOTH.userData = { rim: 0, ownShader: true };
  CLOTH.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * 0.3;').replace('#include <opaque_fragment>', RIM); };
  CLOTH.customProgramCacheKey = () => 'tbFlagCloth'; return CLOTH; };
export function cloth(node, spec, name = 'canvas') { // add it after Model.done(), because it is redrawn while it moves
  const s = { sub: 4, half: 0.021, on: RED, off: GREY, ...spec }, n = grid(s).corners.length, g = new THREE.BufferGeometry(); for (const [k, q] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * q), q));
  const mesh = new THREE.Mesh(g, clothMaterial()); mesh.name = name; mesh.userData.cloth = s; mesh.userData.noBatch = true; mesh.castShadow = mesh.receiveShadow = true; node.add(mesh); own.set(mesh, g); return mesh;
}
const E = V3(), T = V3(), Q = new THREE.Color();
function drape(mesh, at, wipe = 1) { // at(u 0..1, s -1..1, out) sets the place and returns the fold: 1 a ridge, -1 a hollow
  if (own.get(mesh) !== mesh.geometry) { mesh.geometry = mesh.geometry.clone(); mesh.geometry.userData = {}; own.set(mesh, mesh.geometry); } // a cloned model gets its own cloth
  const S = mesh.userData.cloth, { nu, nv, id, corners, P, N, fold } = grid(S), { position: p, normal: nn, color: c } = mesh.geometry.attributes;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) fold[id(i, j)] = at(i / nu, j / nv * 2 - 1, P[id(i, j)]);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { E.copy(P[id(Math.min(nu, i + 1), j)]).sub(P[id(Math.max(0, i - 1), j)]); T.copy(P[id(i, Math.min(nv, j + 1))]).sub(P[id(i, Math.max(0, j - 1))]); N[id(i, j)].copy(E).cross(T).normalize(); }
  const tones = [tonesOf(S.on), tonesOf(S.off)], upTo = wipe * (S.cols + 0.5) - 0.25;
  corners.forEach(([i, j, sd, kind, col, row], k) => { const q = id(i, j), n = N[q], h = S.half * sd; p.setXYZ(k, P[q].x + n.x * h, P[q].y + n.y * h, P[q].z + n.z * h);
    if (kind) { E.copy(P[q]).sub(P[kind === 1 ? id(i, j ? nv - 1 : 1) : id(nu - 1, j)]).normalize(); nn.setXYZ(k, E.x, E.y, E.z); } else nn.setXYZ(k, n.x * sd, n.y * sd, n.z * sd);
    const x = Math.floor(col / S.sub), [a, b] = tones[x < upTo ? 0 : 1][(x + S.rows - 1 - row) % 2]; Q.copy(a).lerp(b, kind ? 0.6 : clamp(0.5 - fold[q] * sd * 0.6)); c.setXYZ(k, Q.r, Q.g, Q.b); });
  for (const b of [p, nn, c]) b.needsUpdate = true; mesh.geometry.computeBoundingSphere(); mesh.geometry.boundingBox = null;
}
const STEPS = 36, X = new Float32Array(STEPS + 1), Y = new Float32Array(STEPS + 1);
// A flag on a pole. droop 0 flying, 1 hanging, below 0 thrown upward. wipe 0 grey, 1 coloured. squash 0..1 bunches the hanging folds.
// The cloth never stretches: whatever a wave uses up sideways, and whatever falls, is taken off its reach from the pole.
export function fly(mesh, { droop = 0, wipe = 1, t = 0, wind = 1, squash = 0 } = {}) {
  const { len, high, start = 0.03 } = mesh.userData.cloth, k0 = len / 1.36, D = clamp(droop, -0.6, 1.1), hang = clamp(D), dl = len / STEPS;
  const wave = (d, s) => { const u = d / len, e = d / k0, root = sstep(0, 0.4, u), w1 = Math.sin(e * 5.4 - t * 5.6 + s * 0.3), w2 = Math.sin(e * 4.6 + s * 0.12 - 0.3 + Math.sin(t * 1.6) * 0.2);
    return [root * k0 * ((1 - hang) * wind * mix(0.07, 0.12, u) * w1 + hang * (0.1 + 0.03 * squash) * w2), root * mix(w1, w2, hang)]; };
  X[0] = Y[0] = 0; for (let k = 0; k < STEPS; k++) { const d = (k + 0.5) / STEPS, a = D * (0.55 + 0.47 * sstep(0, 0.3, d)) + (1 - hang) * 0.09 * Math.sin(d * 4 - t * 5.6 - 0.6) * d, dz = (wave((k + 1) * dl, 0)[0] - wave(k * dl, 0)[0]) / dl;
    X[k + 1] = X[k] + Math.sqrt(Math.max(0.1, Math.cos(a) ** 2 - dz * dz)) * dl; Y[k + 1] = Y[k] - Math.sin(a) * dl * mix(1, 0.58 - 0.2 * squash, hang); }
  const look = (A, u) => { const x = clamp(u) * STEPS, i = Math.min(STEPS - 1, x | 0); return mix(A[i], A[i + 1], x - i); };
  drape(mesh, (u, s, o) => { const [z, f] = wave(u * len, s); o.set(start + look(X, u), look(Y, u) + s * high / 2 * mix(1, 0.94, u) * mix(1, 0.66, hang * sstep(0.1, 1, u)), z); return f; }, wipe);
}
// A banner tied at both ends: it hangs in a shallow curve and a slow wave runs along it.
export function sway(mesh, { t = 0, wind = 1 } = {}) {
  const { len, high, sag = 0.3 } = mesh.userData.cloth;
  drape(mesh, (u, s, o) => { const x = (u - 0.5) * len, tie = Math.sin(u * Math.PI) ** 0.6, w = Math.sin(x * 2.1 - t * 2.6 + s * 0.35); o.set(x, -sag * Math.sin(u * Math.PI) + s * high / 2, tie * wind * (0.14 * w + 0.05 * (1 - s))); return w * tie; });
}
// The rise that a touch sets off, moved evenly over RISE_SECONDS: the flag dips, shoots up, overshoots and settles.
export const RISE_SECONDS = 1.05;
export function rise(flag, mesh, mast, r, { low, high, t = 0, hang = 1 }) { // low, high: from the foot of the mast
  const k0 = mesh.userData.cloth.len / 1.36, q0 = clamp(r), DIP = 0.26, HIT = 0.5, down = low - 0.2 * k0, q = clamp((q0 - HIT) / (1 - HIT)), up = clamp((q0 - DIP) / (HIT - DIP)), ring = q > 0 && q < 1 ? Math.exp(-5 * q) * (1 - q) : 0;
  let y, droop, sy = 1, squash = 0;
  if (q0 <= DIP) { squash = sstep(0, DIP * 0.85, q0); sy = 1 - 0.2 * squash; y = mix(low, down, squash); droop = mix(hang, 1.05, squash); } // sinks and gathers
  else if (q0 < HIT) { const k = clamp(up / 0.3); squash = 1 - k; sy = up < 0.3 ? mix(0.8, 1.1, k) : mix(1.1, 1, (up - 0.3) / 0.7); y = mix(down, high + 0.06, up ** 1.35); droop = 1.05 - 0.1 * up; } // shoots up, cloth trailing
  else { y = high + 0.06 * ring * Math.cos(q * 15); droop = 0.07 + 0.88 * Math.cos(q * 9) * Math.exp(-3.6 * q) * (1 - q); } // overshoots, throws the cloth up, settles
  flag.scale.set(1 + (1 - sy) * 0.35, sy, 1 + (1 - sy) * 0.35); flag.position.y = y; mast.rotation.z = 0.03 * ring * Math.sin(q * 22);
  mesh.rotation.y = mix(-0.12 + 0.05 * Math.sin(t * 1.3), 0.1 * Math.sin(t * 2.1), sstep(HIT, 1, q0));
  fly(mesh, { droop, wipe: sstep(DIP, HIT + 0.04, q0), t, wind: 1 + 0.35 * ring, squash });
}
