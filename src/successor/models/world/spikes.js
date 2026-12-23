// Spike Trap: fat ivory thorns in red collars, set in a chunky stone tray. One node, `spikes`, sinks into the tray.
import { Model, THREE, mats, M, C, V3, TAU, clamp, mix, sstep, lathe, loft, metreUV, smooth, spread } from '../worldkit.js';

const TOP = 0.3, FLOOR = 0.235, REST = 0.24;      // walkable top (rim and collars), tray floor, height of the spikes node when up
const PX = 0.58, PZ = 0.5, EDGE = 0.41;           // spike spacing along a row, between rows, and first spike centre to the outer edge
const CR = 0.26;                                  // corner radius of the tray, seen from above
const DOWN = { y: 0.105, sy: 0.395 }; // node pose when retracted: the thorns stay inside the tray, so nothing shows under a floating trap; the tips still peek 5 cm out of the collars

// Sweep a side profile [[inset, y], ...] round a rounded rectangle. Corners keep their radius at every size.
function sweep(w, d, prof, { seg = 5, cos = 0.6 } = {}) {
  const loop = [], X = w / 2 - CR, Z = d / 2 - CR;
  for (const [sx, sz, a0] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) for (let i = 0; i <= seg; i++) { const a = (a0 + i / seg) * TAU / 4; loop.push([sx * X, sz * Z, Math.sin(a), Math.cos(a)]); }
  const pos = [], idx = [], n = loop.length;
  // extra stops along the straights, so the baked shade has something to hold on to
  const L = []; loop.forEach((p, i) => { const q = loop[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]), k = len > 0.01 ? Math.max(1, Math.min(8, Math.round(len / 0.6))) : 1; for (let j = 0; j < k; j++) L.push([mix(p[0], q[0], j / k), mix(p[1], q[1], j / k), p[2], p[3]]); });
  for (const [ins, y] of prof) for (const [x, z, nx, nz] of L) pos.push(x + nx * (CR - ins), y, z + nz * (CR - ins));
  const m = L.length; for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m, c = a + m, e = b + m; idx.push(a, b, e, a, e, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); metreUV(g); return smooth(g, cos);
}
// The lip of the tray, outside to inside, and a sticking plaster laid over it: a strip `t` proud of the same profile.
const LIP = [[0.02, 0.215], [0.02, 0.262], [0.032, 0.288], [0.06, TOP], [0.13, TOP], [0.155, 0.288], [0.17, 0.255]];
function drape(w, prof, t) {
  const n = prof.length, rows = prof.map(([ins, y], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)], dz = a[0] - b[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1, end = i === 0 || i === n - 1; return { z: -ins + dy / l * (end ? 0.001 : t), y: y + Math.abs(dz) / l * (end ? 0.001 : t), bz: -ins, by: y, hw: w / 2 * (end ? 0.72 : 1) }; });
  const p = [], q = (A, B, C1, D) => p.push(...A, ...B, ...C1, ...A, ...C1, ...D);
  for (let i = 0; i < n - 1; i++) { const a = rows[i], b = rows[i + 1]; q([-a.hw, a.y, a.z], [a.hw, a.y, a.z], [b.hw, b.y, b.z], [-b.hw, b.y, b.z]); for (const s of [-1, 1]) { const A = [s * a.hw, a.y, a.z], B = [s * b.hw, b.y, b.z], D = [s * b.hw, b.by, b.bz], E = [s * a.hw, a.by, a.bz]; s > 0 ? q(A, E, D, B) : q(A, B, D, E); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return smooth(metreUV(g), 0.6);
}
// Low relief warning tooth, facing +Z: a bevelled triangle, no hidden back.
function tooth(w, h, t, b = 0.022) {
  const O = [[-w / 2, 0], [w / 2, 0], [0, h]], cy = h / 3, k = 1 - b / (h / 3), I = O.map(([x, y]) => [x * k, cy + (y - cy) * k]), p = [];
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; p.push(...O[i], 0, ...O[j], 0, ...I[j], t, ...O[i], 0, ...I[j], t, ...I[i], t); }
  p.push(...I[0], t, ...I[1], t, ...I[2], t);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return metreUV(g);
}
// Polished ivory. The thorns are so steep that sun glints miss them, so a soft painted glint follows the viewer (upper left).
let IVORY;
function ivoryMat() {
  if (IVORY) return IVORY; const base = M(0xffecc6, { kind: 'gloss', reflect: 0.05, rim: 0.5 }); IVORY = base.clone(); IVORY.emissive.set(0x5a3c1c); IVORY.emissiveIntensity = 0.4;
  IVORY.onBeforeCompile = (s) => { base.onBeforeCompile(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 gu = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, gf = cross(vec3(1.0, 0.0, 0.0), gu); float gl = dot(normalize(vNormal), normalize(vec3(-0.52, 0.0, 0.0) + gu * 0.24 + gf * 0.8)); outgoingLight = mix(outgoingLight, vec3(1.0, 1.0, 0.98), smoothstep(0.955, 0.985, gl) * 0.85); }\n#include <opaque_fragment>`); };
  IVORY.customProgramCacheKey = () => 'tbSpikeIvory'; return IVORY;
}
// One thorn: swollen just above the collar, then a clean sweep to a small round tip that leans over.
function thorn(seg, rings) {
  const g = loft([[0, 0.15, 0.15, 0, 2, 0], [0.09, 0.166, 0.166, 0, 2, -0.012], [0.2, 0.15, 0.15, 0, 2, -0.022], [0.32, 0.112, 0.112, 0, 2, -0.014], [0.44, 0.07, 0.07, 0, 2, 0.018], [0.55, 0.029, 0.029, 0, 2, 0.064], [0.61, 0.004, 0.004, 0, 2, 0.1]], { seg, rings, capA: false });
  const P = g.attributes.position, c = new Float32Array(P.count * 3), A = new THREE.Color(0xd9823a), B = new THREE.Color(0xffffff), q = new THREE.Color();
  for (let i = 0; i < P.count; i++) q.lerpColors(A, B, sstep(0.03, 0.27, P.getY(i))).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
// Staggered lattice with a fixed pitch: more thorns when bigger, never wider gaps.
function lattice(w, d) {
  let K = Math.max(0, Math.floor((w - EDGE * 2) / (PX / 2) + 0.01)), J = Math.max(0, Math.floor((d - EDGE * 2) / PZ + 0.01)); if (!J) K -= K % 2; if (!K) J -= J % 2;
  const o = []; for (let j = 0; j <= J; j++) for (let i = 0; i <= K; i++) if ((i + j) % 2 === 0) o.push([(i - K / 2) * PX / 2, (j - J / 2) * PZ, j]); return o;
}
// ext: 1 up, 0 down (a little over 1 is a springy overshoot). shake: 0..1 warning wiggle.
export function poseSpikes(group, ext, shake = 0, t = 0) {
  const s = group.getObjectByName('spikes'); if (!s) return;
  s.position.set(Math.sin(t * 47) * 0.014 * shake, mix(DOWN.y, REST, Math.min(1, ext)), Math.sin(t * 39 + 1) * 0.01 * shake);
  s.scale.y = mix(DOWN.sy, 1, ext) + Math.abs(Math.sin(t * 26)) * 0.16 * shake;
}
const dims = (o = {}) => { const s = o.size || [2, 0.85, 2]; return [Math.max(0.9, s[0]), Math.max(0.9, s[2])]; };

export default {
  id: 'spikes', label: 'Spike Trap', family: 'Hazards', size: [2, 0.85, 2],
  build(opts = {}) {
    const [w, d] = dims(opts), m = new Model(), S = m.node('spikes', [0, REST, 0]), at = lattice(w, d), many = at.length > 12, lots = at.length > 90;
    const stone = mats.stone(0x7d6fd0), rim = mats.stone(0xd0c8f6), red = M(0xf0282c, { kind: 'gloss', reflect: 0.03 }), hole = M(C.ink), gold = M(C.yellow, { kind: 'gloss' }), ivory = ivoryMat();
    // tray: a flared foot, sides that lean in, and a thick rounded lip
    m.add(sweep(w, d, [[0.13, 0.004], [0.03, 0], [0, 0.03], [0, 0.05], [0.045, 0.085], [0.06, 0.2]]), stone);
    m.add(sweep(w, d, [[0.07, 0.185], [0.035, 0.195], [0.02, 0.215], [0.02, 0.262], [0.032, 0.288], [0.06, TOP], [0.13, TOP], [0.155, 0.288], [0.178, FLOOR]]), rim);
    m.add(metreUV(new THREE.PlaneGeometry(w - 0.22, d - 0.22).rotateX(Math.PI / 2)), stone, { p: [0, 0.004, 0] }); // closed underside, for traps on floating platforms
    const nx = Math.max(2, Math.round((w - 0.3) / 0.4)), nz = Math.max(2, Math.round((d - 0.3) / 0.4)), fp = new THREE.PlaneGeometry(w - 0.34, d - 0.34, Math.min(nx, 20), Math.min(nz, 20)).rotateX(-Math.PI / 2);
    m.add(metreUV(fp), stone, { p: [0, FLOOR, 0], shade: 0.8 });
    // warning teeth round the sides
    const T = tooth(0.2, 0.135, 0.034);
    for (const [len, off, r] of [[w, d, 0], [d, w, 1], [w, d, 2], [d, w, 3]]) for (const { x } of spread(len - 0.44, 0.25)) { const a = r * Math.PI / 2, z = off / 2 - 0.056; m.add(T, gold, { p: [Math.cos(a) * x + Math.sin(a) * z, 0.07, -Math.sin(a) * x + Math.cos(a) * z], r: [-0.1, a, 0], ao: false }); }
    // collars, dark holes, thorns
    const cs = lots ? 8 : many ? 10 : 16, collar = lathe([[0.255, FLOOR - 0.005], [0.235, TOP + 0.005], [0.182, TOP + 0.005], [0.172, FLOOR]], { seg: cs, fillet: 0.024, steps: many ? 1 : 2 });
    const disc = new THREE.CircleGeometry(0.19, cs).rotateX(-Math.PI / 2), th = lots ? thorn(7, 5) : many ? thorn(8, 6) : thorn(12, 9);
    for (const [x, z, j] of at) {
      m.add(collar, red, { p: [x, 0, z], ao: false, shade: (a, y, b, nx1, ny, nz1) => (a * nx1 + b * nz1 < -0.02 ? 0.45 : mix(0.78, 1, clamp(ny * 1.4))) });
      m.add(disc, hole, { p: [x, FLOOR + 0.008, z], ao: false });
      m.add(th, ivory, { in: S, p: [x, 0, z], r: [0, j % 2 ? Math.PI : 0, 0], ao: false });
    }
    // somebody has already been here: a sticking plaster on the lip
    const px = w / 2 - Math.min(0.62, w * 0.36), skin = M(0xffffff), band = drape(0.2, LIP, 0.014);
    m.add(band, skin, { p: [px, 0, d / 2], ao: false, tone: 0xffb984 }); m.add(drape(0.1, LIP.slice(2, 6), 0.022), skin, { p: [px, 0, d / 2], ao: false, tone: C.cream });
    const g = m.done({ ao: 0.5 }); if (opts.state === 'down') poseSpikes(g, 0); return g;
  },
  // Same timing as the game: up in 0.08 s, down in 0.3 s, half a second of warning before they strike.
  animate(g, t, opts = {}) {
    const c = ((t % 4) + 4) % 4;
    if (opts.state === 'down') { const q = t % 2; poseSpikes(g, 0, q > 1.4 ? Math.sin((q - 1.4) / 0.6 * Math.PI) : 0, t); return; }
    if (c < 2) { const u = c / 0.08; poseSpikes(g, u < 1 ? u : 1 + Math.exp(-(c - 0.08) * 9) * Math.sin((c - 0.08) * 32) * 0.12); } else { const f = clamp((c - 2) / 0.3); poseSpikes(g, 1 - f * f, c > 3.5 ? clamp((c - 3.5) / 0.12) : 0, t); }
  },
  variants: [
    { label: 'Up', opts: {} },
    { label: 'Down (safe for now)', opts: { state: 'down' } },
    { label: 'Small 1 x 1 m', opts: { size: [1, 0.85, 1] } },
    { label: 'Long 6 x 1.5 m', opts: { size: [6, 0.85, 1.5] } },
    { label: 'Big 4 x 4 m', opts: { size: [4, 0.85, 4] } },
  ],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, TOP, d], note: 'solid tray, stand on it when the spikes are down' }, ...(opts.state === 'down' ? [] : [{ type: 'box', size: [w - 0.1, 0.55, d - 0.1], pos: [0, TOP, 0], sensor: true, hurts: true, note: 'spikes, only while they are up' }])]; },
  notes: 'A chunky stone tray of fat ivory thorns, each in its own red collar, with yellow warning teeth round the sides and a sticking plaster on the lip where somebody found out the hard way. The thorns drop into the tray together: when they are down only the tips peek out, and they rattle for half a second before they strike. The tray is always solid, the thorns only hurt while they are up, and a bigger trap gets more thorns at the same spacing.',
};
