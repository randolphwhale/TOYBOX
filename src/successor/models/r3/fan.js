import { Model, M, THREE, V3, TAU, lathe, smooth, mix, clamp, sstep, paint, picture } from '../worldkit.js';
// Round 3: a duct fan built like the real machine. A dark steel drum stands on a flange, six striped blocks carry the teal rim,
// five broad white blades turn in a deep blue duct, and a guard of six straight steel bars lies flush with the rim so Pip can stand on it.
// Nodes: `blades` (turns on y, positive = blows up), `wind` (air ribbons, hide it when the game draws its own column).
const TEAL = 0x16c0ae, DRUM = 0x54617f, BAR = 0x7c8cb0, WHITE = 0xffffff, TOP = 0.6, WALL = 1.17, SEG = 30, RIM = 0.574, SIX = TAU / 6, DUCT = 1.0;
// Turning, and with Pip in the column (rad/s). Five blades repeat every 72 degrees: Build 42's 18 is 34 degrees a frame at 30 fps, almost exactly
// half a step, which flickers on the spot. 9 is 17 degrees and 13 is 25, so the eye follows each blade the right way round.
export const SPIN = 9, SPIN_LIFT = 13;
export const WIND_HEIGHT = 2.8; // metres of ribbons shown in the gallery; opts.windHeight changes it

// ---------------------------------------------------------------- painted surfaces
const box = (x, y, w, h, S = 256) => (u, v) => [(x + 1 + u * (w - 2)) / S, 1 - (y + h - 1 - v * (h - 2)) / S]; // pixel rect -> UV, v up
const A = { block: box(0, 0, 128, 72), side: box(4, 78, 24, 24), duct: box(0, 108, 128, 52), lens: box(0, 164, 64, 64), floor: box(128, 0, 128, 128) };
const lin = (g, x0, y0, x1, y1, st) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of st) q.addColorStop(t, c); return q; };
const atlas = (on) => picture('fan3-' + on, 256, 256, (g) => {
  g.fillStyle = lin(g, 0, 0, 0, 72, [[0, '#ffdf4a'], [0.5, '#ffcf21'], [1, '#f2ab16']]); g.fillRect(0, 0, 128, 72); // warning block: two broad dark bands
  g.save(); g.beginPath(); g.rect(0, 0, 128, 72); g.clip(); g.fillStyle = lin(g, 0, 0, 0, 72, [[0, '#45405c'], [1, '#262238']]); for (const x of [0, 60]) { g.beginPath(); g.moveTo(x, 72); g.lineTo(x + 28, 72); g.lineTo(x + 68, 0); g.lineTo(x + 40, 0); g.fill(); } g.restore();
  g.fillStyle = '#f0ac18'; g.fillRect(0, 74, 32, 32);
  g.fillStyle = lin(g, 0, 108, 0, 160, on ? [[0, '#17306e'], [1, '#1f4c96']] : [[0, '#3a3f6b'], [0.5, '#2a2b52'], [1, '#1c1a38']]); g.fillRect(0, 108, 128, 52); // duct wall
  { const x = 192, y = 64, q = g.createRadialGradient(x, y, 8, x, y, 64); for (const [t, c] of on ? [[0, '#1f55d0'], [1, '#2b68ea']] : [[0, '#23235a'], [1, '#303272']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(128, 0, 128, 128); }
  { const x = 32, y = 196, q = g.createRadialGradient(x - 6, y - 8, 2, x, y, 30); for (const [t, c] of on ? [[0, '#f4ffd8'], [0.4, '#8df25a'], [1, '#2bb84a']] : [[0, '#c8606a'], [0.4, '#8b2f48'], [1, '#5a2040']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 164, 64, 64); }
});
// drum: upper half = a third of the wall, one panel with an air slot and one plain for the lamp; lower half = brushed steel.
// Pale, so the paint colour multiplies it.
const D = { wall: (u, v) => [u, 0.5 + v * 0.5], plain: (u, v) => [u, 0.03 + v * 0.44] };
const drumTex = () => paint('fan3-drum', 512, 128, 1, (g, w, h) => {
  g.fillStyle = lin(g, 0, 0, 0, 64, [[0, '#8d8fb4'], [0.35, '#d5d9ea'], [1, '#f4f5fb']]); g.fillRect(0, 0, w, 64); // shadow under the rim
  g.fillStyle = '#ffffff'; rr(g, 330, 17, 108, 35, 11); g.fillStyle = '#23203c'; rr(g, 333, 16, 102, 32, 10); g.fillStyle = '#454870'; rr(g, 341, 35, 86, 9, 4); // one wide air slot
  g.fillStyle = '#eceef6'; g.fillRect(0, 64, w, 64); for (const [x, y, l, k] of [[10, 74, 210, 3], [270, 84, 180, 2], [90, 98, 250, 3], [0, 112, 140, 2], [330, 116, 160, 3]]) { g.fillStyle = k > 2 ? '#ffffff' : '#ccd0e2'; g.fillRect(x, y, l, k); }
});
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
// rim: gloss paint with a light worn edge on both sides of the flat top
const R = { top: (u, v) => [u, 0.02 + v * 0.96], plain: () => [0.3, 0.5] };
const rimTex = () => paint('fan3-rim', 32, 64, 1, (g, w, h) => { g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#ffffff'], [0.1, '#ffffff'], [0.16, '#e2e2e6'], [0.5, '#e9e9ec'], [0.84, '#e2e2e6'], [0.9, '#ffffff'], [1, '#ffffff']]); g.fillRect(0, 0, w, h); });
const bladeTex = () => picture('fan3-blade', 128, 128, (g, w, h) => { // u leading to trailing edge, v hub to tip: white worn nose, cool tail
  g.fillStyle = lin(g, 0, 0, w, 0, [[0, '#ffffff'], [0.16, '#ffffff'], [0.24, '#eef4ff'], [0.55, '#dde8fc'], [0.76, '#b4c7f3'], [1, '#7f99de']]); g.fillRect(0, 0, w, h);
  g.fillStyle = lin(g, 0, h * 0.6, 0, h, [[0, 'rgba(92,116,190,0)'], [1, 'rgba(92,116,190,0.7)']]); g.fillRect(0, h * 0.6, w, h * 0.4);
});
const windTex = () => picture('fan3-wind', 8, 32, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = lin(g, 0, 0, 0, h, [[0, 'rgba(255,255,255,0)'], [0.14, '#ffffff'], [0.6, '#ffffff'], [0.86, '#c9f3ff'], [1, 'rgba(201,243,255,0)']]); g.fillRect(0, 0, w, h); });

// ---------------------------------------------------------------- shapes
const geo = (pos, uv, idx, cos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g.toNonIndexed(), cos); };
// Turned skin from rows [r, y, map]: `map` paints the strip that starts at that row, once per sixth of the circle. Corners stay crisp.
function turned(rows, { seg = SEG, off = 0, cos = 0.86, n = 6 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = i / seg * TAU, b = (i + 1) / seg * TAU, s = ((i / seg * n + off) % 1 + 1) % 1, map = rows[j][2] || (() => [0, 0]), k = pos.length / 3;
    for (const [q, ang, u, v] of [[rows[j], a, s, 0], [rows[j], b, s + n / seg, 0], [rows[j + 1], b, s + n / seg, 1], [rows[j + 1], a, s, 1]]) { pos.push(Math.sin(ang) * q[0], q[1], Math.cos(ang) * q[0]); uv.push(...map(u, v)); }
    if (rows[j][0] > 1e-5) idx.push(k, k + 1, k + 2); if (rows[j + 1][0] > 1e-5) idx.push(k, k + 2, k + 3);
  }
  return geo(pos, uv, idx, cos);
}
// Flat guard bar along [[x, z]...] with chamfered top edges. No undersides: the closed duct is below, nobody can see them
function bar(pts, w0, top, bot, { c = 0.014, lug = w0 } = {}) { // the outer end widens to a lug
  const pos = [], uv = [], idx = [], n = pts.length;
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = (a[0] - b[0]) / l, w = i === n - 1 ? lug : w0;
    for (const [o, y] of [[-w / 2, bot], [-w / 2, top - c], [c - w / 2, top], [w / 2 - c, top], [w / 2, top - c], [w / 2, bot]]) { pos.push(p[0] + nx * o, y, p[1] + nz * o); uv.push(o, i * 0.2); } });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k, b = a + 1; idx.push(a, a + 6, b, b, a + 6, b + 6); }
  const e = (n - 1) * 6; for (let k = 1; k < 5; k++) idx.push(e, e + k, e + k + 1); return geo(pos, uv, idx, 0.86);
}
const hoop = (r, w, top, bot, seg, c = 0.014) => turned([[r + w / 2, bot], [r + w / 2, top - c], [r + w / 2 - c, top], [r - w / 2 + c, top], [r - w / 2, top - c], [r - w / 2, bot]], { seg });
// Propeller blade: a cambered aerofoil section, steep at the hub and flat at the tip, swept back. The low edge leads and scoops the air up.
// Rows [radius, chord, sweep]: narrow root, broad paddle, round tip. Between two blades the blue shows as a clear wedge.
const ROWS = [[0.17, 0.26, 0.06], [0.34, 0.36, 0.03], [0.54, 0.5, -0.04], [0.74, 0.56, -0.13], [0.87, 0.51, -0.19], [0.93, 0.4, -0.225], [0.96, 0.2, -0.25]];
function propeller() {
  const S = [[0, 0], [0.16, 0.5], [0.5, 0.62], [1, 0.1], [0.4, -0.38]], pos = [], uv = [], idx = [], n = ROWS.length - 1; // round nose, thin tail
  for (const [r, c, sw] of ROWS) { const v = Math.min(1, (r - 0.17) / 0.78), p = mix(0.92, 0.24, v ** 0.8), th = mix(0.1, 0.055, v);
    for (const [x, q] of S) { const l = (0.5 - x) * c, y = q * th + 0.035 * (1 - (2 * x - 1) ** 2), a = (l * Math.cos(p) + y * Math.sin(p)) / Math.max(r, 0.32) + sw; pos.push(Math.sin(a) * r, y * Math.cos(p) - l * Math.sin(p), Math.cos(a) * r); uv.push(mix(0.02, 0.98, x), mix(0.02, 0.98, v)); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = i * 5 + k, b = i * 5 + (k + 1) % 5; idx.push(a, a + 5, b, b, a + 5, b + 5); }
  for (let k = 1; k < 4; k++) idx.push(n * 5, n * 5 + k + 1, n * 5 + k);
  const g = geo(pos, uv, idx, 0.1), N = g.attributes.normal, q = V3(); // normals lean upward: all five blades take the same cool light, undersides too, and the paint shows the twist
  for (let i = 0; i < N.count; i++) { q.fromBufferAttribute(N, i); q.y = Math.abs(q.y); q.multiplyScalar(0.6).add(V3(0, 0.55, 0)).normalize(); N.setXYZ(i, q.x, q.y, q.z); } return g;
}
// Warning block: a pressed plate with a chamfered face, w x h, face at z
function block(w, h, z, back, c = 0.028) {
  const pos = [], uv = [], idx = [], P = [[-w / 2, 0, back], [w / 2, 0, back], [w / 2, h, back], [-w / 2, h, back], [-w / 2, 0, z - c], [w / 2, 0, z - c], [w / 2, h, z - c], [-w / 2, h, z - c], [c - w / 2, c, z], [w / 2 - c, c, z], [w / 2 - c, h - c, z], [c - w / 2, h - c, z]];
  const quad = (a, b, d, e, m) => { const k = pos.length / 3; [a, b, d, e].forEach((i) => { pos.push(...P[i]); uv.push(...m(P[i][0] / w + 0.5, P[i][1] / h)); }); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad(8, 9, 10, 11, A.block); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(4 + i, 4 + j, 8 + j, 8 + i, A.block); quad(i, j, 4 + j, 4 + i, A.side); } return geo(pos, uv, idx, 0.9);
}
const HOOP = 0.4, steelUV = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.45, 0.07); return g; }; // a plain spot of the steel picture
const polar = (r, a) => [Math.sin(a) * r, Math.cos(a) * r];

// ---------------------------------------------------------------- air ribbons
// Three broad ribbons climb one spiral over the rim. The shader turns each cross-section to the viewer, so a ribbon never folds edge-on,
// and both ends melt away by opacity. They start faint, which keeps the guard and hub in clear view.
const CUT = 20, LEN = 2.5, TURN = 0.9, FLOW = 1.5, WIDE = 0.15, OUT = 1.08;
const ribbons = (H) => { const n = Math.max(1, Math.round((H + LEN) / 5.4)), o = []; for (let j = 0; j < n; j++) for (let k = 0; k < 3; k++) o.push([k * TAU / 3 + j * 2.4, (k / 3 + j) / n]); return o; }; // a taller column gets more ribbons
function poseWind(mesh, t, H) {
  const { position: P, normal: N, color: C, uv: U } = mesh.geometry.attributes, span = H + LEN - 0.9; let i = 0;
  for (const [a0, ph] of ribbons(H)) { const head = ((t * FLOW / span + ph) % 1) * span + 0.4;
    for (let k = 0; k <= CUT; k++) { const s = k / CUT, y = head - LEN * (1 - s), a = a0 + y * TURN, r = OUT * (1 + 0.05 * y / H), l = Math.hypot(1, r * TURN);
      const fade = sstep(0, 0.35, s) * (1 - sstep(0.72, 1, s)) * sstep(0.25, 1.15, y) * (1 - sstep(H - 0.6, H, y)), w = WIDE * mix(0.55, 1, Math.sin(Math.PI * s));
      for (const e of [1, 0]) { P.setXYZ(i, Math.sin(a) * r, clamp(y, 0, H), Math.cos(a) * r); N.setXYZ(i, Math.cos(a) * r * TURN / l, 1 / l, -Math.sin(a) * r * TURN / l); U.setXY(i, w, e); C.setW(i, fade); i++; } } }
  P.needsUpdate = N.needsUpdate = U.needsUpdate = C.needsUpdate = true;
}
let WM; const windMat = () => { if (WM) return WM; WM = M(WHITE, { kind: 'glow', tex: windTex(), side: THREE.DoubleSide, opacity: 0.88 }).clone(); // position = middle of the ribbon, normal = its direction, uv = half width and side
  WM.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec3 along = (modelViewMatrix * vec4(normal, 0.0)).xyz, across = cross(along, normalize(mvPosition.xyz));
    mvPosition.xyz += across / max(length(across), 0.25) * uv.x * (uv.y * 2.0 - 1.0) * length(modelViewMatrix[0].xyz); gl_Position = projectionMatrix * mvPosition;`); };
  WM.customProgramCacheKey = () => 'fan3-wind'; return WM; };
function windMesh(H) {
  const count = ribbons(H).length, n = count * (CUT + 1) * 2, idx = [], g = new THREE.BufferGeometry(); for (let r = 0; r < count; r++) for (let k = 0; k < CUT; k++) { const b = (r * (CUT + 1) + k) * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(n * z).fill(k === 'color' ? 1 : 0), z)); g.setIndex(idx);
  g.boundingBox = new THREE.Box3(V3(-1.3, 0, -1.3), V3(1.3, H, 1.3)); g.boundingSphere = new THREE.Sphere(V3(0, H / 2, 0), Math.hypot(1.9, H / 2 + 0.1));
  const m = new THREE.Mesh(g, windMat()); m.name = 'windRibbons'; return m;
}

// ---------------------------------------------------------------- the machine
function build(opts = {}) {
  const on = opts.state !== 'off', m = new Model(), steel = M(WHITE, { kind: 'metal', reflect: 0.27, tex: drumTex() }), teal = M(TEAL, { kind: 'gloss', reflect: 0.05, rim: 0.12, glow: 0.1, tex: rimTex() }), art = M(WHITE, { kind: 'gloss', reflect: 0.04, tex: atlas(on), glow: 0.3 });
  // drum: foot flange, waisted wall with air slots
  m.add(turned([[0, 0, D.plain], [1.3, 0, D.plain], [1.3, 0.085, D.plain], [1.275, 0.11, D.plain], [WALL, 0.11, D.wall], [WALL, 0.44]], { n: 3, off: 0.25 }), steel, { tone: DRUM });
  for (let i = 0; i < 6; i++) m.add(block(0.56, 0.33, 1.27, 1.1), art, { r: [0, (i + 0.5) * SIX, 0], p: [0, 0.105, 0] });
  // status lamps on every other wall panel, so one can be seen from any side
  for (let i = 0; i < 3; i++) { const r = [Math.PI / 2, i * SIX * 2, 0], p = [Math.sin(r[1]) * WALL, 0.27, Math.cos(r[1]) * WALL];
    m.add(steelUV(lathe([[0.135, -0.04], [0.135, 0.045], [0.112, 0.065], [0.09, 0.065]], { seg: 8, fillet: 0, cos: 0.8 })), steel, { p, r, tone: BAR });
    const L = lathe([[0.1, 0.05], [0.07, 0.092], [0, 0.105]], { seg: 8, fillet: 0, cos: 0.5 }), P = L.attributes.position; for (let k = 0; k < P.count; k++) L.attributes.uv.setXY(k, ...A.lens(0.5 + P.getX(k) * 4.8, 0.5 - P.getZ(k) * 4.8)); m.add(L, art, { p, r, ao: false }); }
  // rim: rolled teal ring whose inner lip funnels into the duct
  m.add(turned([[WALL - 0.02, 0.43, R.plain], [1.275, 0.43, R.plain], [1.3, 0.455, R.plain], [1.3, RIM - 0.028, R.plain], [1.272, RIM, R.top], [1.1, RIM, R.plain], [1.08, RIM - 0.02, R.plain], [DUCT, 0.44, R.plain], [DUCT, 0.4]], { seg: SEG }), teal, { shade: (x, y, z) => (Math.hypot(x, z) < 1.09 ? 0.45 + 0.5 * sstep(0.4, 0.6, y) : 1) });
  // duct: painted depth
  m.add(turned([[DUCT + 0.005, 0.42, (u, v) => A.duct(u % 1, 1 - v)], [DUCT - 0.02, 0.07]], { seg: SEG }), art, { ao: false });
  const fl = turned([[DUCT, 0.075], [0, 0.075]], { seg: SEG }), FP = fl.attributes.position; for (let k = 0; k < FP.count; k++) { fl.attributes.uv.setXY(k, ...A.floor(0.5 + FP.getX(k) / 2.02, 0.5 - FP.getZ(k) / 2.02)); fl.attributes.normal.setXYZ(k, 0, -1, 0); } // turned from the sun: one even blue, no sheen or bar shadows
  m.add(fl, art, { ao: false });
  // rotor
  const blades = m.node('blades', [0, 0.29, 0], m.root, [0, 0.35, 0]), white = M(WHITE, { kind: 'gloss', reflect: 0, tex: bladeTex(), emissive: 0x9db8f0, glow: 0.12 }), P = propeller();
  for (let i = 0; i < 5; i++) m.add(P, white, { in: blades, r: [0, i * TAU / 5, 0], ao: false });
  const hub = lathe([[0.2, -0.2], [0.225, -0.18], [0.225, 0.1], [0.2, 0.13], [0.2, 0.17], [0.13, 0.25], [0, 0.275]], { seg: 12, fillet: 0, cos: 0.8 }), HU = hub.attributes.uv; for (let k = 0; k < HU.count; k++) HU.setXY(k, 0.1, 0.9);
  m.add(hub, white, { in: blades, ao: false, tone: TEAL });
  // guard: one hoop that frames the hub, and six straight bars that run out over the rim and are bolted down there
  m.add(steelUV(hoop(HOOP, 0.1, TOP, 0.53, 20)), steel, { ao: false, tone: BAR });
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) * SIX;
    m.add(steelUV(bar([[HOOP + 0.03, 0], [1.02, 0], [1.21, 0]].map(([q, b]) => polar(q, a + b)), 0.1, TOP - 0.004, 0.53, { lug: 0.16 })), steel, { ao: false, tone: BAR });
    m.add(steelUV(lathe([[0.052, 0.59], [0.046, 0.61], [0, 0.61]], { seg: 6, fillet: 0, cos: 0.9 })), steel, { p: [Math.sin(a) * 1.165, 0, Math.cos(a) * 1.165], ao: false, tone: DRUM }); }
  if (on && opts.wind !== false) { const w = m.node('wind', [0, TOP, 0]), H = opts.windHeight || WIND_HEIGHT, mesh = windMesh(H); w.userData.H = H; poseWind(mesh, 0, H); w.add(mesh); }
  m.done({ ao: 0.35, reach: 0.2 }); blades.children[0].receiveShadow = blades.children[0].castShadow = false; return m.root; // blades stay clean white under the bars, the floor stays calm
}
// For the game: add spin * dt to blades.rotation.y itself, then call this with the running time to move the ribbons.
export function driveWind(g, t) { const w = g.getObjectByName('wind'); if (w && w.visible) poseWind(w.children[0], t, w.userData.H); }
export default {
  id: 'fan', label: 'Updraft Fan', family: 'Contraptions', size: [2.6, 0.6, 2.6], build,
  animate(g, t, opts = {}) { if (opts.state === 'off') return; g.getObjectByName('blades').rotation.y = 0.35 + t * (opts.spin ?? SPIN); driveWind(g, t); },
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }],
  hitbox: [{ type: 'cylinder', size: [1.29, 0.6], pos: [0, 0, 0], note: 'solid drum and guard: stand on top at 0.6 m' }],
  palette: [{ key: 'trim', label: 'Rim and hub', design: '#16c0ae', shades: [] }, { key: 'body', label: 'Drum', design: '#54617f', shades: [] }, { key: 'guard', label: 'Guard', design: '#7c8cb0', shades: [] }],
  paletteKeeps: ['#ffcf21', '#262238', '#ffffff'],
  notes: 'A steel duct fan with a teal rim, five broad twisted white blades and a teal hub under a guard of six straight bars and one hoop that Pip can stand on. The dark drum, the guard and the yellow and black warning blocks of the old one are all back. When it is on, the inside is blue, three lamps glow green and three soft ribbons of air spiral up from the rim; when it is off, the inside is dark, the lamps are a dull red and the blades stand still.',
};
