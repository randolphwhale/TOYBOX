import { Model, M, THREE, V3, TAU, lathe, smooth, mix, clamp, sstep, paint, picture } from '../worldkit.js';
// Round 3: a duct fan built like the real machine. A dark steel drum stands on a flange, six striped blocks carry the teal rim,
// five twisted white blades turn in a deep duct, and a swirl guard of flat steel bars lies flush with the rim so Pip can stand on it.
// Nodes: `blades` (turns on y, positive = blows up), `wind` (air ribbons, hide it when the game draws its own column).
const TEAL = 0x16c0ae, DRUM = 0x54617f, BAR = 0x7c8cb0, WHITE = 0xffffff, TOP = 0.6, WALL = 1.17, SEG = 30, RIM = 0.574, SIX = TAU / 6, DUCT = 1.0;
export const SPIN = 18, SPIN_LIFT = 30; // rad/s: turning, and with Pip in the column (the numbers of Build 42)
export const WIND_HEIGHT = 2.8; // metres of ribbons shown in the gallery; opts.windHeight changes it

// ---------------------------------------------------------------- painted surfaces
const box = (x, y, w, h, S = 256) => (u, v) => [(x + 1 + u * (w - 2)) / S, 1 - (y + h - 1 - v * (h - 2)) / S]; // pixel rect -> UV, v up
const A = { block: box(0, 0, 128, 72), side: box(4, 78, 24, 24), duct: box(0, 108, 128, 52), lens: box(0, 164, 64, 64), floor: box(128, 0, 128, 128) };
const lin = (g, x0, y0, x1, y1, st) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of st) q.addColorStop(t, c); return q; };
const atlas = (on) => picture('fan3-' + on, 256, 256, (g) => {
  g.fillStyle = lin(g, 0, 0, 0, 72, [[0, '#ffdf4a'], [0.5, '#ffcf21'], [1, '#f2ab16']]); g.fillRect(0, 0, 128, 72); // warning block: three broad stripes
  g.save(); g.beginPath(); g.rect(0, 0, 128, 72); g.clip(); g.fillStyle = lin(g, 0, 0, 0, 72, [[0, '#45405c'], [1, '#262238']]); for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 52 + 2, 72); g.lineTo(i * 52 + 28, 72); g.lineTo(i * 52 + 70, 0); g.lineTo(i * 52 + 44, 0); g.fill(); } g.restore();
  g.fillStyle = '#f0ac18'; g.fillRect(0, 74, 32, 32);
  g.fillStyle = lin(g, 0, 108, 0, 160, on ? [[0, '#1c2f63'], [0.45, '#1a5a94'], [1, '#2fb4dc']] : [[0, '#3a3f6b'], [0.5, '#2a2b52'], [1, '#1c1a38']]); g.fillRect(0, 108, 128, 52); // duct wall
  { const x = 192, y = 64, q = g.createRadialGradient(x, y, 8, x, y, 64); for (const [t, c] of on ? [[0, '#16306a'], [0.55, '#1c6aa6'], [1, '#38bde2']] : [[0, '#17152f'], [1, '#262748']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(128, 0, 128, 128);
    g.strokeStyle = on ? '#163a72' : '#11102a'; g.lineWidth = 13; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 64, y + Math.sin(a) * 64); g.stroke(); } } // motor arms
  { const x = 32, y = 196, q = g.createRadialGradient(x - 6, y - 8, 2, x, y, 30); for (const [t, c] of on ? [[0, '#f4ffd8'], [0.4, '#8df25a'], [1, '#2bb84a']] : [[0, '#c8606a'], [0.4, '#8b2f48'], [1, '#5a2040']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 164, 64, 64); }
});
// drum: upper half = a third of the wall, one panel with air slots and one plain for the lamp; lower half = brushed steel.
// Pale, so the paint colour multiplies it.
const D = { wall: (u, v) => [u, 0.5 + v * 0.5], plain: (u, v) => [u, 0.03 + v * 0.44] };
const drumTex = () => paint('fan3-drum', 512, 128, 1, (g, w, h) => {
  g.fillStyle = lin(g, 0, 0, 0, 64, [[0, '#8d8fb4'], [0.35, '#d5d9ea'], [1, '#f4f5fb']]); g.fillRect(0, 0, w, 64); // shadow under the rim
  for (const x of [336, 370, 404]) { g.fillStyle = '#ffffff'; rr(g, x - 3, 13, 34, 41, 9); g.fillStyle = '#23203c'; rr(g, x, 14, 28, 36, 8); g.fillStyle = '#4d5078'; rr(g, x + 14, 17, 11, 30, 5); }
  g.fillStyle = '#eceef6'; g.fillRect(0, 64, w, 64); for (const [x, y, l, k] of [[10, 74, 210, 3], [270, 84, 180, 2], [90, 98, 250, 3], [0, 112, 140, 2], [330, 116, 160, 3]]) { g.fillStyle = k > 2 ? '#ffffff' : '#ccd0e2'; g.fillRect(x, y, l, k); }
});
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
// rim: gloss paint with a light worn edge on both sides of the flat top
const R = { top: (u, v) => [u, 0.02 + v * 0.96], plain: () => [0.3, 0.5] };
const rimTex = () => paint('fan3-rim', 32, 64, 1, (g, w, h) => { g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#ffffff'], [0.1, '#ffffff'], [0.16, '#e2e2e6'], [0.5, '#e9e9ec'], [0.84, '#e2e2e6'], [0.9, '#ffffff'], [1, '#ffffff']]); g.fillRect(0, 0, w, h); });
const bladeTex = () => picture('fan3-blade', 128, 128, (g, w, h) => { // u leading to trailing edge, v hub to tip
  g.fillStyle = lin(g, 0, 0, w, 0, [[0, '#ffffff'], [0.14, '#ffffff'], [0.3, '#eef3fb'], [0.75, '#dfe7f5'], [1, '#b9c5e2']]); g.fillRect(0, 0, w, h);
  g.fillStyle = lin(g, 0, h * 0.5, 0, h, [[0, 'rgba(96,104,168,0)'], [1, 'rgba(96,104,168,0.75)']]); g.fillRect(0, h * 0.5, w, h * 0.5);
});
const windTex = () => picture('fan3-wind', 8, 32, (g, w, h) => { g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#ffffff'], [0.6, '#ffffff'], [0.72, '#bdf3ff'], [1, '#bdf3ff']]); g.fillRect(0, 0, w, h); });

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
function propeller(n = 7) {
  const S = [[0, 0], [0.16, 0.5], [0.5, 0.62], [1, 0.1], [0.5, -0.3], [0.16, -0.4]], pos = [], uv = [], idx = []; // round nose, thin tail
  for (let i = 0; i <= n; i++) { const v = i / n, r = mix(0.17, 0.955, 1 - (1 - v) ** 1.45), c = mix(0.27, 0.68, sstep(0, 0.75, v)) * [1, 0.93, 0.66][Math.max(0, i - n + 2)], p = mix(1.0, 0.4, v ** 0.8), th = mix(0.1, 0.055, v), sw = -0.32 * v * v + (i === n ? 0.05 : 0);
    for (const [x, q] of S) { const s = (0.5 - x) * c, y = q * th + 0.03 * (1 - (2 * x - 1) ** 2), a = (s * Math.cos(p) + y * Math.sin(p)) / Math.max(r, 0.32) + sw; pos.push(Math.sin(a) * r, y * Math.cos(p) - s * Math.sin(p), Math.cos(a) * r); uv.push(mix(0.02, 0.98, x), mix(0.02, 0.98, v)); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const a = i * 6 + k, b = i * 6 + (k + 1) % 6; idx.push(a, a + 6, b, b, a + 6, b + 6); }
  for (let k = 1; k < 5; k++) idx.push(n * 6, n * 6 + k + 1, n * 6 + k);
  return geo(pos, uv, idx, 0.1);
}
// Warning block: a pressed plate with a chamfered face, w x h, face at z
function block(w, h, z, back, c = 0.028) {
  const pos = [], uv = [], idx = [], P = [[-w / 2, 0, back], [w / 2, 0, back], [w / 2, h, back], [-w / 2, h, back], [-w / 2, 0, z - c], [w / 2, 0, z - c], [w / 2, h, z - c], [-w / 2, h, z - c], [c - w / 2, c, z], [w / 2 - c, c, z], [w / 2 - c, h - c, z], [c - w / 2, h - c, z]];
  const quad = (a, b, d, e, m) => { const k = pos.length / 3; [a, b, d, e].forEach((i) => { pos.push(...P[i]); uv.push(...m(P[i][0] / w + 0.5, P[i][1] / h)); }); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad(8, 9, 10, 11, A.block); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(4 + i, 4 + j, 8 + j, 8 + i, A.block); quad(i, j, 4 + j, 4 + i, A.side); } return geo(pos, uv, idx, 0.9);
}
const polar = (r, a) => [Math.sin(a) * r, Math.cos(a) * r];

// ---------------------------------------------------------------- air ribbons
const RIB = [[0, 0.97, 0, 0.13], [2.09, 0.9, 0.333, 0.13], [4.19, 0.97, 0.667, 0.13], [3.1, 0.6, 0.17, 0.1], [0.4, 0.6, 0.72, 0.1]], CUT = 18, LEN = 2.5, TURN = 1.25, FLOW = 1.5;
const ribbons = (H) => { const n = Math.max(1, Math.round((H + LEN) / 5.3)), o = []; for (let j = 0; j < n; j++) for (const [a, r, ph, w] of RIB) o.push([a + j * 2.4, r, (ph + j) / n, w]); return o; }; // a taller column gets more ribbons
function poseWind(mesh, t, H) { // each ribbon slides up its own spiral, swells out of the guard and thins away at the top
  const p = mesh.geometry.attributes.position, span = H + LEN; let i = 0;
  for (const [a0, r0, ph, w] of ribbons(H)) { const head = ((t * FLOW / span + ph) % 1) * span;
    for (let k = 0; k <= CUT; k++) { const s = k / CUT, h = head - LEN * (1 - s), y = clamp(h, 0, H), a = a0 + y * TURN, r = r0 * (1 + 0.05 * y / H), q = w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, 1.35))), 0.8) * sstep(-0.02, 0.3, h) * (1 - sstep(H - 0.9, H, h));
      const dy = r * TURN, l = Math.hypot(1, dy), ex = -q / l, ey = q * dy / l; // across the ribbon, on the cylinder
      for (const e of [1, -1]) p.setXYZ(i++, Math.sin(a + e * ex / r) * r, y + e * ey, Math.cos(a + e * ex / r) * r); } }
  p.needsUpdate = true;
}
function windMesh(H) {
  const count = ribbons(H).length, n = count * (CUT + 1) * 2, uv = [], idx = [], g = new THREE.BufferGeometry(); for (let r = 0; r < count; r++) for (let k = 0; k <= CUT; k++) { const b = (r * (CUT + 1) + k) * 2; uv.push(0.5, 1, 0.5, 0); if (k < CUT) idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setIndex(idx);
  g.boundingBox = new THREE.Box3(V3(-1.1, 0, -1.1), V3(1.1, H, 1.1)); g.boundingSphere = new THREE.Sphere(V3(0, H / 2, 0), Math.hypot(1.2, H / 2 + 0.1));
  const m = new THREE.Mesh(g, M(WHITE, { kind: 'glow', tex: windTex(), side: THREE.DoubleSide, opacity: 0.85 })); m.name = 'windRibbons'; return m;
}

// ---------------------------------------------------------------- the machine
function build(opts = {}) {
  const on = opts.state !== 'off', m = new Model(), drum = M(DRUM, { kind: 'metal', reflect: 0.25, tex: drumTex() }), guard = M(BAR, { kind: 'metal', reflect: 0.3 }), teal = M(TEAL, { kind: 'gloss', reflect: 0.05, rim: 0.12, glow: 0.1, tex: rimTex() }), art = M(WHITE, { kind: 'gloss', reflect: 0.04, tex: atlas(on), glow: 0.3 });
  // drum: foot flange, waisted wall with air slots
  m.add(turned([[0, 0, D.plain], [1.3, 0, D.plain], [1.3, 0.085, D.plain], [1.275, 0.11, D.plain], [WALL, 0.11, D.wall], [WALL, 0.44]], { n: 3, off: 0.25 }), drum);
  for (let i = 0; i < 6; i++) m.add(block(0.56, 0.33, 1.27, 1.1), art, { r: [0, (i + 0.5) * SIX, 0], p: [0, 0.105, 0] });
  // status lamps on every other wall panel, so one can be seen from any side
  for (let i = 0; i < 3; i++) { const r = [Math.PI / 2, i * SIX * 2, 0], p = [Math.sin(r[1]) * WALL, 0.27, Math.cos(r[1]) * WALL];
    m.add(lathe([[0.135, -0.04], [0.135, 0.045], [0.112, 0.065], [0.09, 0.065]], { seg: 10, fillet: 0, cos: 0.8 }), guard, { p, r });
    const L = lathe([[0.1, 0.05], [0.07, 0.092], [0, 0.105]], { seg: 10, fillet: 0, cos: 0.5 }), P = L.attributes.position; for (let k = 0; k < P.count; k++) L.attributes.uv.setXY(k, ...A.lens(0.5 + P.getX(k) * 4.8, 0.5 - P.getZ(k) * 4.8)); m.add(L, art, { p, r, ao: false }); }
  // rim: rolled teal ring whose inner lip funnels into the duct
  m.add(turned([[WALL - 0.02, 0.43, R.plain], [1.275, 0.43, R.plain], [1.3, 0.455, R.plain], [1.3, RIM - 0.028, R.plain], [1.272, RIM, R.top], [1.1, RIM, R.plain], [1.08, RIM - 0.02, R.plain], [DUCT, 0.44, R.plain], [DUCT, 0.4]], { seg: 32 }), teal, { shade: (x, y, z) => (Math.hypot(x, z) < 1.09 ? 0.45 + 0.5 * sstep(0.4, 0.6, y) : 1) });
  // duct: painted depth
  m.add(turned([[DUCT + 0.005, 0.42, (u, v) => A.duct(u % 1, 1 - v)], [DUCT - 0.02, 0.07]], { seg: 32 }), art, { ao: false });
  const fl = turned([[DUCT, 0.075], [0, 0.075]], { seg: 32 }), FP = fl.attributes.position; for (let k = 0; k < FP.count; k++) fl.attributes.uv.setXY(k, ...A.floor(0.5 + FP.getX(k) / 2.02, 0.5 - FP.getZ(k) / 2.02)); m.add(fl, art, { ao: false });
  // rotor
  const blades = m.node('blades', [0, 0.29, 0], m.root, [0, 0.35, 0]), white = M(WHITE, { kind: 'gloss', reflect: 0.03, tex: bladeTex() }), P = propeller();
  for (let i = 0; i < 5; i++) m.add(P, white, { in: blades, r: [0, i * TAU / 5, 0], ao: false });
  const hub = lathe([[0.2, -0.2], [0.225, -0.18], [0.225, 0.1], [0.2, 0.13], [0.2, 0.17], [0.13, 0.25], [0, 0.275]], { seg: 14, fillet: 0, cos: 0.8 }), HU = hub.attributes.uv; for (let k = 0; k < HU.count; k++) HU.setXY(k, 0.1, 0.9);
  m.add(hub, white, { in: blades, ao: false, tone: TEAL });
  // guard: two hoops and eight swirled bars that end under the lip of the rim
  m.add(hoop(0.31, 0.08, TOP, 0.53, 18), guard, { ao: false }); m.add(hoop(0.72, 0.08, TOP, 0.53, 28), guard, { ao: false });
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) * SIX; // each bar runs out over the rim and is bolted down there
    m.add(bar([[0.31, -0.42], [0.52, -0.2], [0.8, -0.04], [1.0, 0], [1.21, 0]].map(([q, b]) => polar(q, a + b)), 0.09, TOP - 0.004, 0.53, { lug: 0.15 }), guard, { ao: false });
    m.add(lathe([[0.052, 0.59], [0.046, 0.61], [0, 0.61]], { seg: 6, fillet: 0, cos: 0.9 }), drum, { p: [Math.sin(a) * 1.165, 0, Math.cos(a) * 1.165], ao: false }); }
  if (on && opts.wind !== false) { const w = m.node('wind', [0, TOP, 0]), H = opts.windHeight || WIND_HEIGHT, mesh = windMesh(H); w.userData.H = H; poseWind(mesh, 0, H); w.add(mesh); }
  m.done({ ao: 0.35, reach: 0.2 }); blades.children[0].receiveShadow = false; return m.root; // turning blades stay clean white under the bars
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
  notes: 'A steel duct fan with a teal rim, five twisted white blades and a teal hub under a guard of flat swirled bars that Pip can stand on. The dark drum, the guard and the yellow and black warning blocks of the old one are all back. When it is on, the inside and three lamps light up and ribbons of air rise out of it; when it is off, the inside is dark, the lamps are out and the blades stand still.',
};
