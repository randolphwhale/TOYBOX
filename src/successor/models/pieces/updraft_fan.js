import { Model, M, THREE, V3, TAU, lathe, smooth, mix, clamp, sstep, picture } from '../worldkit.js';
// Round 3, fourth pass: a plain duct fan. One dark steel drum with yellow blocks, one teal rim, white blades in a dark blue duct, and a guard to stand on.
// Nodes: `blades` (turns on y, positive = blows up), `wind` (air strokes, hide it when the game draws its own column).
export const GUARD = '#7c8cb0'; // the guard is a lighter shade of the drum
const TEAL = 0x16c0ae, DRUM = 0x6b7896, BAR = 0x7c8cb0, YELLOW = 0xffcf21, DUCT = 0x24468f, WHITE = 0xffffff, TOP = 0.6, SEG = 30, SIX = TAU / 6;
// Turning, and with Lad in the column (rad/s). Five blades repeat every 72 degrees: Build 42's 18 is 34 degrees a frame at 30 fps, almost exactly
// half a step, which flickers on the spot. 9 is 17 degrees and 13 is 25, so the eye follows each blade the right way round.
export const SPIN = 9, SPIN_LIFT = 13;
export const WIND_HEIGHT = 2.8; // metres of strokes shown in the gallery; opts.windHeight changes it

const windTex = () => picture('fan4-wind', 8, 32, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [t, a] of [[0, 0], [0.16, 1], [0.84, 1], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${a})`); g.clearRect(0, 0, w, h); g.fillStyle = q; g.fillRect(0, 0, w, h); });

// ---------------------------------------------------------------- shapes
const geo = (pos, idx, cos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return smooth(g.toNonIndexed(), cos); };
const turned = (rows, seg = SEG) => smooth(lathe(rows, { seg, fillet: 0 }).toNonIndexed(), 0.86); // corners stay crisp
// Flat guard bar from z0 to z1 with chamfered top edges. Open below: the closed duct is under it, nobody can see there
function bar(z0, z1, w, c = 0.016) {
  const S = [[-w / 2, 0.52], [-w / 2, TOP - c], [c - w / 2, TOP], [w / 2 - c, TOP], [w / 2, TOP - c], [w / 2, 0.52]], pos = [], idx = [];
  for (const z of [z0, z1]) for (const [x, y] of S) pos.push(x, y, z);
  for (let k = 0; k < 5; k++) idx.push(k, k + 6, k + 1, k + 1, k + 6, k + 7);
  for (let k = 1; k < 5; k++) idx.push(6, 6 + k + 1, 6 + k, 0, k, k + 1); return geo(pos, idx, 0.86);
}
// Yellow block: a plain plate with a chamfered face, w x h, centred, back open against the drum
function block(w, h, d, c = 0.02) {
  const pos = [], idx = []; for (const [k, z] of [[0, -d], [0, d - c], [c, d]]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pos.push(x * (w / 2 - k), y * (h / 2 - k), z);
  for (let j = 0; j < 8; j += 4) for (let i = 0; i < 4; i++) { const a = j + i, b = j + (i + 1) % 4; idx.push(a, b, b + 4, a, b + 4, a + 4); }
  idx.push(8, 9, 10, 8, 10, 11); return geo(pos, idx, 0.9);
}
// Propeller blade: a cambered aerofoil section, steep at the hub and flat at the tip, swept back. The low edge leads and scoops the air up.
// Rows [radius, chord, sweep]: narrow root, broad paddle, round tip. Between two blades the blue shows as a clear wedge.
const ROWS = [[0.17, 0.26, 0.06], [0.34, 0.33, 0.03], [0.54, 0.43, -0.04], [0.74, 0.47, -0.13], [0.87, 0.43, -0.19], [0.93, 0.34, -0.225], [0.96, 0.2, -0.25]];
function propeller() {
  const S = [[0, 0], [0.16, 0.5], [0.5, 0.62], [1, 0.1], [0.4, -0.38]], pos = [], idx = [], n = ROWS.length - 1; // round nose, thin tail
  for (const [r, c, sw] of ROWS) { const v = Math.min(1, (r - 0.17) / 0.78), p = mix(0.92, 0.24, v ** 0.8), th = mix(0.1, 0.055, v);
    for (const [x, q] of S) { const l = (0.5 - x) * c, y = q * th + 0.035 * (1 - (2 * x - 1) ** 2), a = (l * Math.cos(p) + y * Math.sin(p)) / Math.max(r, 0.32) + sw; pos.push(Math.sin(a) * r, y * Math.cos(p) - l * Math.sin(p), Math.cos(a) * r);  } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = i * 5 + k, b = i * 5 + (k + 1) % 5; idx.push(a, b, a + 5, b, b + 5, a + 5); }
  for (let k = 1; k < 4; k++) idx.push(n * 5, n * 5 + k, n * 5 + k + 1);
  const g = geo(pos, idx, 0.1), N = g.attributes.normal, q = V3(); // normals lean upward: all five blades take the same cool light, undersides too, and the shade shows the twist
  for (let i = 0; i < N.count; i++) { q.fromBufferAttribute(N, i); q.y = Math.abs(q.y); q.multiplyScalar(0.6).add(V3(0, 0.55, 0)).normalize(); N.setXYZ(i, q.x, q.y, q.z); } return g;
}
// ---------------------------------------------------------------- air ribbons
// Soft ribbons rise almost upright out of the grille, evenly staggered in height so that three or four show. The shader turns each
// cross-section to the viewer, so a ribbon never folds edge-on, and both ends melt away by opacity.
const CUT = 14, LEN = 1.5, TURN = 0.14, FLOW = 1.7, WIDE = 0.14;
const ribbons = (H) => Math.round(3 + H * 0.36); // a taller column gets more ribbons, a little further apart
function poseWind(mesh, t, H) {
  const { position: P, normal: N, color: C, uv: U } = mesh.geometry.attributes, span = H + LEN, n = ribbons(H); let i = 0;
  for (let j = 0; j < n; j++) { const head = ((t * FLOW / span + j / n) % 1) * span, r = j % 2 ? 0.84 : 0.64, l = Math.hypot(1, r * TURN); // neighbours in height stand 137 degrees apart
    for (let k = 0; k <= CUT; k++) { const s = k / CUT, y = head - LEN * (1 - s), a = j * 2.4 + y * TURN;
      const fade = sstep(0, 0.45, s) * (1 - sstep(0.84, 1, s)) * sstep(0.02, 0.4, y) * (1 - sstep(H - 0.5, H, y)), w = WIDE * mix(0.35, 1, Math.sin(Math.PI * s * 0.85));
      for (const e of [1, 0]) { P.setXYZ(i, Math.sin(a) * r, clamp(y, 0, H), Math.cos(a) * r); N.setXYZ(i, Math.cos(a) * r * TURN / l, 1 / l, -Math.sin(a) * r * TURN / l); U.setXY(i, w, e); C.setW(i, fade); i++; } } }
  P.needsUpdate = N.needsUpdate = U.needsUpdate = C.needsUpdate = true;
}
let WM; const windMat = () => { if (WM) return WM; WM = M(WHITE, { kind: 'glow', tex: windTex(), side: THREE.DoubleSide, opacity: 0.5 }).clone(); // position = middle of the ribbon, normal = its direction, uv = half width and side
  WM.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec3 along = (modelViewMatrix * vec4(normal, 0.0)).xyz, across = cross(along, normalize(mvPosition.xyz));
    mvPosition.xyz += across / max(length(across), 0.25) * uv.x * (uv.y * 2.0 - 1.0) * length(modelViewMatrix[0].xyz); gl_Position = projectionMatrix * mvPosition;`); };
  WM.customProgramCacheKey = () => 'fan4-wind'; WM.userData.ownShader = true; return WM; };
function windMesh(H) {
  const count = ribbons(H), n = count * (CUT + 1) * 2, idx = [], g = new THREE.BufferGeometry(); for (let r = 0; r < count; r++) for (let k = 0; k < CUT; k++) { const b = (r * (CUT + 1) + k) * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(n * z).fill(k === 'color' ? 1 : 0), z)); g.setIndex(idx);
  g.boundingBox = new THREE.Box3(V3(-1.3, 0, -1.3), V3(1.3, H, 1.3)); g.boundingSphere = new THREE.Sphere(V3(0, H / 2, 0), Math.hypot(1.9, H / 2 + 0.1));
  const m = new THREE.Mesh(g, windMat()); m.name = 'windRibbons'; return m;
}

// ---------------------------------------------------------------- the machine
function build(opts = {}) {
  const on = opts.state !== 'off', { trim = TEAL, body = DRUM, guard = BAR } = opts.colors || {}, m = new Model(), steel = M(WHITE, { kind: 'metal', reflect: 0.2 }), paint = M(WHITE, { kind: 'gloss', reflect: 0.04 }), flat = M(DUCT, { kind: 'matte', rim: 0, glow: 0.35 });
  m.add(turned([[0, 0], [1.3, 0], [1.2, 0.45]]), steel, { tone: body });
  for (let i = 0; i < 6; i++) m.add(block(0.4, 0.17, 0.05), paint, { tone: YELLOW, ao: false, r: [-0.219, i * SIX, 0], p: [Math.sin(i * SIX) * 1.232, 0.22, Math.cos(i * SIX) * 1.232] });
  m.add(turned([[1.19, 0.42], [1.27, 0.42], [1.27, TOP - 0.03], [1.24, TOP], [1.03, TOP], [1, TOP - 0.03], [1, 0.42]]), paint, { tone: trim, ao: false });
  m.add(turned([[1.005, 0.43], [0.99, 0.075], [0, 0.075]]), flat, { ao: false, shade: (x, y) => mix(0.8, 1, sstep(0.05, 0.4, y)) });
  const blades = m.node('blades', [0, 0.29, 0], m.root, [0, 0.35, 0]), white = M(WHITE, { kind: 'gloss', reflect: 0, emissive: 0xc4d2f4, glow: 0.12 }), P = propeller();
  for (let i = 0; i < 5; i++) m.add(P, white, { in: blades, r: [0, i * TAU / 5, 0], ao: false, shade: (x, y, z) => mix(0.66, 1, sstep(-0.16, 0.1, y)) });
  m.add(turned([[0.2, -0.2], [0.2, 0.08], [0, 0.12]], 12), white, { in: blades, ao: false, shade: 0.8 });
  for (let i = 0; i < 6; i++) m.add(bar(0.1, 1.13, 0.11), steel, { tone: guard, ao: false, p: [0, 0.004, 0], r: [0, (i + 0.5) * SIX, 0] });
  m.add(turned([[0.24, 0.52], [0.24, 0.605], [0.215, 0.63], [0, 0.63]], 16), paint, { tone: on ? trim : body, ao: false }); // the cap is teal when on, dark when off
  if (on && opts.wind !== false) { const w = m.node('wind', [0, TOP, 0]), H = opts.windHeight || WIND_HEIGHT, mesh = windMesh(H); w.userData.H = H; poseWind(mesh, 0, H); w.add(mesh); }
  m.done({ ao: 0.15, reach: 0.2 }); blades.children[0].receiveShadow = blades.children[0].castShadow = false; return m.root; // blades stay clean white under the bars
}
// For the game: add spin * dt to blades.rotation.y itself, then call this with the running time to move the wind.
export function driveWind(g, t) { const w = g.getObjectByName('wind'); if (w && w.visible) poseWind(w.children[0], t, w.userData.H); }
export default {
  id: 'updraft_fan', label: 'Updraft Fan', family: 'Contraptions', size: [2.6, 0.6, 2.6], build,
  animate(g, t, opts = {}) { if (opts.state === 'off') return; g.getObjectByName('blades').rotation.y = 0.35 + t * (opts.spin ?? SPIN); driveWind(g, t); },
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }],
  hitbox: [{ type: 'cylinder', size: [1.29, 0.6], pos: [0, 0, 0], note: 'solid drum and guard: stand on top at 0.6 m' }],
  palette: [{ key: 'trim', label: 'Rim and cap', design: '#16c0ae' }, { key: 'body', label: 'Drum and guard', design: '#6b7896' }],
  blurb: 'Blows upward and lifts whoever is above it. The pale strokes show how high the air reaches.',
  notes: 'A dark steel drum fan with yellow blocks, one teal rim and five plain white blades, under a guard of six straight bars that Lad can stand on. The drum, blocks, rim, guard and white blades of the old one are kept. When it is on, the blades turn, soft strokes of air rise and the cap in the middle is teal; when it is off, the blades stand still and the cap is dark.',
};
