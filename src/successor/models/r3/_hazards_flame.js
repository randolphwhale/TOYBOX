// The one flame of the hazards: a designed cartoon fire of licking tongues. One mesh, one draw, however many flames share the node.
//   addFlame(m, { name, p, r, h, full, at, turn, parent, ... }) -> the named node (r, h = widest radius and height in metres, foot at p)
//   flicker(node, t, across, up)      pose one flame at time t; across / up scale its width and height. The tongues are laid out again
//                                     for the new height, so a sputter is a proper small flame and not a squashed big one
//   flickerRow(node, t, across, up)   the same for a node that holds several flames; every foot stays in place
// Everything loops in 2.4 s and depends only on t: no clock, no random. Instances share the material; each has its own vertices, so a
// piece shifts its phase by adding to t.
//
// How it works. The mesh is only the outline: one body and a few tongues that stream up it. The colours are drawn per pixel, as bands of
// heat: hottest in the middle and at the foot, coolest at the rim and the tip, so the bands stay smooth curves whatever the triangles do.
// Depth is set per pixel too: a whole flame lies on one sheet that faces the camera, the hotter pixels a little in front. So where licks
// overlap the hottest shows, whichever is nearer, and they melt into one fire. Seen from above it goes back to the real depth.
import { THREE, TAU, clamp, mix, sstep } from '../worldkit.js';
import { shadeOf } from '../../../gfx/paletteShades.js';

export const FLAME = '#ff7a12'; // the main colour; the shades below follow it
export const FLAME_SHADES = ['#fff7b8', '#ffdb3c', '#ffb01f', '#f4500f', '#d92a10'];
export const FLAME_LOOP = 2.4;
const VERT = 'attribute vec4 aFire; attribute vec3 aAxis; varying vec4 vFire, vProj; varying vec3 vCore; varying vec2 vLick;\n', PUSH = `
  vFire = aFire; vLick = uv; vProj = vec4(projectionMatrix[2].zw, projectionMatrix[3].zw); float fs = length(modelViewMatrix[0].xyz);
  vCore = vec3((modelViewMatrix * vec4(aAxis.x, position.y, aAxis.y, 1.0)).z + aAxis.z * fs, fs, position.y);`;
// aFire: x = time in loops, y = heat before the drawing, z = depth given to heat (m), w = 1 on the body. uv: foot to tip, round.
const HEAD = `varying vec4 vFire, vProj; varying vec3 vCore; varying vec2 vLick; uniform vec3 uBand[6];
float fireAbove() { float d = dot(normalize(viewMatrix[1].xyz), normalize(vViewPosition)); return d * d; }   // 1 when seen straight from above
float fireHeat() {
  float s = vLick.x, a = vLick.y, t = vFire.x, x = 1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
  float rim = 1.0 - sqrt(max(0.0, 1.0 - (1.0 - x) * (1.0 - x)));   // 0 at the outline, 1 in the middle, even steps on screen
  float w = abs(fract(a * 4.0 + 0.2 * sin(6.2832 * (s * 1.5 - t * 3.0)) + s * 0.35) - 0.5) * 2.0;   // four licks round, swaying as they rise
  float beat = 0.72 + 0.28 * sin(6.2832 * (s * 0.7 - t * 3.0 + a * 2.0));
  float lick = (1.0 - w) * (1.0 - w) * beat;          // sharp crest, round valley
  float cool = 1.0 - rim;
  float body = vFire.w, edge = mix(max(0.0, vFire.y - 0.02) * smoothstep(0.42, 0.96, cool), 0.55 * cool * cool * cool, body);   // body: 1 on the body, 0 on a tongue. A tongue has a red rim however hot it is
  return vFire.y - edge + body * 0.56 * lick * smoothstep(0.0, 0.35, s) + body * 0.46 * smoothstep(0.05, 0.75, rim) * (1.0 - smoothstep(0.0, 0.55, s)) + 0.3 * fireAbove();
}
vec3 fireBands(float h) {
  float e = max(fwidth(h) * 0.7, 1e-4); vec3 c = uBand[5];
  c = mix(c, uBand[4], smoothstep(-e, e, h - 0.12)); c = mix(c, uBand[3], smoothstep(-e, e, h - 0.3));
  c = mix(c, uBand[2], smoothstep(-e, e, h - 0.5)); c = mix(c, uBand[1], smoothstep(-e, e, h - 0.62)); return mix(c, uBand[0], smoothstep(-e, e, h - 0.92));
}
`;
const BODY = `{ float fh = fireHeat(), flat1 = 1.0 - smoothstep(0.6, 0.95, fireAbove()), up1 = vFire.z * vCore.y;
  float fz = mix(-vViewPosition.z, vCore.x, flat1 * mix(1.0, smoothstep(0.0, 0.12, vLick.x), vFire.w)) - up1 * flat1 * (1.0 - clamp(fh, 0.0, 1.1) / 1.1);
  totalEmissiveRadiance = fireBands(fh); gl_FragDepth = clamp(0.5 * (vProj.x * fz + vProj.z) / (vProj.y * fz + vProj.w) + 0.5, 0.0, 1.0); }`;
const LOOKS = new Map();
function look(colour) {
  const key = '#' + new THREE.Color(colour).getHexString(); if (LOOKS.has(key)) return LOOKS.get(key);
  const [pale, yellow, amber, red, deep] = FLAME_SHADES.map((c) => shadeOf(c, FLAME, key)), bands = { value: [pale, yellow, amber, key, red, deep].map((c) => new THREE.Color(c)) };
  const fire = (s) => { s.uniforms.uBand = bands;
    s.vertexShader = VERT + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>' + PUSH);
    s.fragmentShader = s.fragmentShader.replace('void main() {', HEAD + 'void main() {').replace('#include <emissivemap_fragment>', BODY); };
  // Lit by itself alone: black paint, all colour in the glow. Lambert and not Basic, because the game's shader patch needs its varyings.
  // The game clones a material and then sets its own shader patch on the clone (gfx/modelMaterial.js), so a clone chains whatever it is given.
  const arm = (m) => { let game = null, gameKey = null, both = fire;
    Object.defineProperty(m, 'onBeforeCompile', { configurable: true, enumerable: true, get: () => both, set: (f) => { game = f; both = (s, r) => { fire(s); game.call(m, s, r); }; } });
    const id = () => 'hazardFlame' + (gameKey ? '|' + gameKey.call(m) : ''); Object.defineProperty(m, 'customProgramCacheKey', { configurable: true, enumerable: true, get: () => id, set: (f) => { gameKey = f; } });
    m.clone = () => arm(new THREE.MeshLambertMaterial().copy(m)); return m; };
  const m = arm(new THREE.MeshLambertMaterial({ color: 0x000000, emissive: key })); m.userData.rim = 0; m.userData.noBatch = true;
  LOOKS.set(key, m); return m;
}

// ---- the shape. A lick is rows of rings; row 0 is open on the body and a point on a tongue, the last row is always a point.
const plan = (f) => [{ seg: f.seg, rows: f.rings }, ...Array.from({ length: f.tongues }, (_, i) => ({ seg: f.tseg, rows: f.trows, i }))];
function shell(f) {
  const idx = []; let base = 0;
  for (const _ of f.at) for (const { seg, rows, i } of plan(f)) { const w = seg + 1;
    for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) { const a = base + j * w + k, b = a + 1, c = a + w, d = c + 1;
      if (j === rows - 1) idx.push(a, b, c); else { if (j || i == null) idx.push(a, b, d); idx.push(a, d, c); } }
    base += w * (rows + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['aFire', 4], ['aAxis', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(base * n), n).setUsage(THREE.DynamicDrawUsage));
  return g;
}
const RINGS = {}, ring = (seg) => RINGS[seg] ||= Float64Array.from({ length: seg * 2 + 2 }, (_, k) => { const a = ((k >> 1) % seg) / seg * TAU; return k % 2 ? Math.cos(a) : Math.sin(a); }); // sine, cosine round a ring
// Two characters, and every height between them is a mix: LOW, a fire sitting on its fuel, and JET, one shot up out of a nozzle.
const LOW = { blast: -0.2, mouth: 0.86, belly: 0.2, a: 0.95, pow: 1.45, tall: 0.98, sway: 0.42, k: 0.85, bulge: 0.13, from: -0.02, to: 0.8, len: 0.62, leap: 0.3, near: 0.3, fat: 0.35, tip: 1.9, out: 0.3, curl: 0.2, free: 0.5 };
const JET = { blast: 0.2, mouth: 0.4, belly: 0.42, a: 1.7, leap: 0.14, near: 0, pow: 1.5, tall: 0.84, sway: 0.4, k: 1, bulge: 0.12, from: 0.18, to: 0.92, len: 0.34, fat: 0.42, tip: 1.6, out: 0.7, curl: 0.5, free: 0.5 };
function pose(g, f, t, across, up) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, F = g.attributes.aFire.array, X = g.attributes.aAxis.array, T = t / FLAME_LOOP, w = T * TAU, loops = ((T % 1) + 1) % 1, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let v = 0;
  const put = (x, y, z, s, a, hot, push, foot, ax, az, gi) => { const p = v * 3, q = v * 4; P[p] = x; P[p + 1] = y; P[p + 2] = z; X[p] = ax; X[p + 1] = az; X[p + 2] = gi; U[v * 2] = s; U[v * 2 + 1] = a; F[q] = loops; F[q + 1] = hot; F[q + 2] = push; F[q + 3] = foot; v++;
    if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z; };
  // smooth normals of the grid just laid: round x up. A point takes the direction of the ring next to it.
  const smooth = (v0, seg, rows, closed) => { const W = seg + 1;
    for (let j = 0; j <= rows; j++) for (let k = 0; k <= seg; k++) { const J = j === rows ? j - 1 : closed && !j ? 1 : j, K = k % seg, A = (v0 + J * W + (K + 1) % seg) * 3, B = (v0 + J * W + (K + seg - 1) % seg) * 3, C = (v0 + Math.min(rows, J + 1) * W + K) * 3, D = (v0 + Math.max(0, J - 1) * W + K) * 3;
      const ax = P[A] - P[B], ay = P[A + 1] - P[B + 1], az = P[A + 2] - P[B + 2], bx = P[C] - P[D], by = P[C + 1] - P[D + 1], bz = P[C + 2] - P[D + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.sqrt(x * x + y * y + z * z), o = (v0 + j * W + k) * 3;
      if (l > 1e-12) { N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; } else { N[o] = Math.sin(K / seg * TAU); N[o + 1] = 0; N[o + 2] = Math.cos(K / seg * TAU); } } };
  f.at.forEach(([ox, oz, sc = 1], n) => {
    const H = Math.max(0.001, f.h * up * sc), R = Math.min(f.r * across * sc, H * 0.6), tall = f.full * sstep(2.4, 5, H / R), ph = f.turn + ox * 2 + n * 2.1, S = {};
    for (const k in LOW) S[k] = mix(LOW[k], JET[k], tall); S.mouth -= 0.36 * f.full * (1 - tall); /* a jet that only sputters still fits its nozzle */
    const B = H * S.tall * (1 + 0.05 * Math.sin(w * f.beats + ph)), roll = (s) => TAU * S.k * s - w * f.waves + ph, bend = (s) => R * S.sway * sstep(0.02, 0.75, s) * (0.6 + 0.6 * s);
    const cx = (s) => bend(s) * Math.sin(roll(s)), cz = (s) => bend(s) * Math.cos(roll(s) + 0.3);
    // narrow at the mouth, widest at the belly, then a long hollow taper to a point; bulges of gas travel up it
    const girth = (s) => mix(S.mouth, 1.1, 1 - (1 - Math.min(1, Math.max(0, s) / S.belly)) ** 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, s), S.a)), S.pow) * (1 + S.bulge * sstep(0.04, 0.35, s) * Math.sin(roll(s) + TAU * 0.6 * s + 1));
    const near = R * S.near * (1 - f.full); // a low fire is drawn a little in front of the fuel it stands on
    for (const { seg, rows, i } of plan(f)) { const v0 = v, C = ring(seg);
      if (i == null) { // the body
        for (let j = 0; j <= rows; j++) { const s = j / rows, r = j === rows ? 0 : R * girth(s), ax = ox + cx(s), az = oz + cz(s);
          for (let k = 0; k <= seg; k++) put(ax + C[k * 2] * r, s * B, az + C[k * 2 + 1] * r, s, k / seg, 0.84 - s + S.blast * (1 - sstep(0, 0.4, s)), R * 0.3, 1, ax, az, r + near); }
        smooth(v0, seg, rows, false); continue;
      }
      // a tongue: born inside the body, streams up along it, curls away, lets go near the top and thins to nothing as a drop in the air.
      // It is nothing at both ends of its life, so the restart never shows; each new one leaves on another side.
      const age = T * f.beats + i / f.tongues + n * 0.29, life = age - Math.floor(age), turn = ((Math.floor(age) % f.beats) + f.beats) % f.beats, free = sstep(S.free - 0.15, 1, life), size = sstep(0, 0.3, life) * Math.pow(1 - sstep(S.free, 1, life), 0.8) * (1 - 0.25 * free);
      const dir = ph + i * f.around + turn * 2.0 + life * 0.6, y0 = H * (mix(S.from, S.to, life) + S.leap * free * free), len = H * S.len * Math.pow(size, mix(0.6, 0.95, free)) * (1 - 0.2 * free), fat = R * S.fat * size, dx = Math.sin(dir), dz = Math.cos(dir), s0 = y0 / B, hug = R * girth(clamp(s0)), wig = i % 2 ? 1 : -1;
      const e0 = mix(1.25, 0.6, free), e1 = S.tip, qm = e0 / (e0 + e1), peak = 1 / (Math.pow(qm, e0) * Math.pow(1 - qm, e1)), rad = (q) => (q <= 0 || q >= 1 ? 0 : fat * peak * Math.pow(q, e0) * Math.pow(1 - q, e1)); // pointed at both ends while it holds on, a round bottomed drop once free
      // while it holds on, its outer edge carries on the edge of the body and then flares away; once free it drifts on its own
      const line = (q) => { const y = y0 + len * q, s = Math.min(1.15, mix(s0, y / B, 0.6)), out = mix(hug * 1.02 - fat * mix(1.1, 0.9, q), hug * 0.3 + R * 0.12, free) + R * size * (S.out * q * q * (1.9 - 1.15 * q) + S.curl * wig * q * q * (q - 0.35)), side = R * S.curl * size * 0.7 * q * Math.sin(q * 3 - w * f.beats * 2 + i * 2); return [ox + cx(s) + dx * out + dz * side, y, oz + cz(s) + dz * out - dx * side]; };
      const heat0 = 0.05 * (i % 3 - 1) - 0.3 * (1 - sstep(0.05, 0.3, life));
      for (let j = 0; j <= rows; j++) { const q = Math.pow(j / rows, 1.25), c = line(q), a = line(Math.max(0, q - 0.05)), b = line(Math.min(1, q + 0.05)), r = rad(q);
        let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        const ul = Math.hypot(ty, tx) || 1, ux = ty / ul, uy = -tx / ul, wx = uy * tz, wy = -ux * tz, wz = ux * ty - uy * tx; // ring axes square to the curl: u right, w front
        // the middle of the body beside this ring, taken at two heights and drawn as a straight line between them
        const ya = c[1] - r - 0.001 * H, yb = c[1] + r + 0.001 * H, xa = ox + cx(ya / B), xb = ox + cx(yb / B), za = oz + cz(ya / B), zb = oz + cz(yb / B), ga = R * girth(ya / B), gb = R * girth(yb / B);
        for (let k = 0; k <= seg; k++) { const S1 = C[k * 2] * r, c1 = C[k * 2 + 1] * r, y = Math.max(0, c[1] + uy * S1 + wy * c1), s = y / B, hot = 0.38 + 0.62 * Math.max(0, 1 - s * 1.12) ** 1.1 + 0.06 * (1 - free) - 0.3 * q * q + heat0, h = (y - ya) / (yb - ya), ax = mix(xa, xb, h), az = mix(za, zb, h), gi = mix(ga, gb, h) + near; put(c[0] + ux * S1 + wx * c1, y, c[2] + wz * c1, q, k / seg + i * 0.37, hot, R * 0.3, 0, ax, az, gi); } }
      smooth(v0, seg, rows, true);
    }
  });
  for (const k of ['position', 'normal', 'uv', 'aFire', 'aAxis']) g.attributes[k].needsUpdate = true;
  (g.boundingBox ||= new THREE.Box3()).set(new THREE.Vector3(...lo), new THREE.Vector3(...hi)); g.boundingBox.getBoundingSphere(g.boundingSphere ||= new THREE.Sphere());
}

// full: 1 = a jet out of a nozzle, 0 = a fire on its fuel. tongues: how many peel off (default by shape). colour: the main colour ('#rrggbb'), shades follow.
export function addFlame(m, { name = 'flame', p = [0, 0, 0], r = 0.4, h = 1, turn = 0, full = 0, at = [[0, 0, 1]], parent, tongues, colour = FLAME } = {}) {
  const n = m.node(name, p, parent || m.root), tall = h / r > 4, crowd = at.length > 4; // a crowd of small flames: fewer facets each
  const f = { r, h, full, turn, at: at.map((q) => [...q]), ...(tall ? { seg: 9, rings: 22, tseg: 6, trows: 9, tongues: 6, around: 2.4, waves: 2, beats: 2 } : crowd ? { seg: 8, rings: 9, tseg: 6, trows: 6, tongues: 2, around: 2.6, waves: 2, beats: 2 } : at.length > 1 ? { seg: 8, rings: 10, tseg: 6, trows: 6, tongues: 2, around: 2.6, waves: 2, beats: 2 } : { seg: 8, rings: 13, tseg: 6, trows: 9, tongues: 3, around: 2.4, waves: 2, beats: 2 }) };
  if (tongues != null) f.tongues = tongues;
  const o = new THREE.Mesh(shell(f), look(colour)); o.name = 'fire'; o.castShadow = o.receiveShadow = false; o.userData.noBatch = true; // its vertices move: never bake it into a batch
  o.geometry.userData = { fire: o.uuid }; n.userData.fire = f; n.add(o); pose(o.geometry, f, 0.6, 1, 1); return n;
}
export function flicker(n, t, across = 1, up = 1) {
  const o = n?.getObjectByName('fire'), f = n?.userData.fire; if (!o || !f) return;
  if (o.geometry.userData.fire !== o.uuid) { o.geometry = o.geometry.clone(); o.geometry.userData = { fire: o.uuid }; } // a cloned model gets vertices of its own
  pose(o.geometry, f, t, across, up);
}
export const flickerRow = flicker;
