import { Model, M, THREE, TAU, clamp, mix, sstep, smooth, picture, css } from '../worldkit.js';
// Round 3, fourth pass. A festival mortar: a fat blue barrel that slides in a gold sleeve. The sleeve hangs on a steel axle between two plain
// red cheeks, which stand on a gold ring that turns on a dark steel foot. The foot is hollow, so the breech can swing down into it.
// Barrel space: +Y is the bore, -Z is the side that faces the sky. Pitch 45 means barrel.rotation.x = 45 degrees; the shot leaves towards +Z.
const PIVOT_Y = 1.45, RING_TOP = 0.56, DEG = Math.PI / 180, SLIDE = 0.2;
const LAMPS = [[0.62, 0.84], [0.62, -0.84], [-0.62, -0.84], [-0.62, 0.84]]; // x, z, in running order
const LOOK = { body: 0x2f7de8, carriage: 0xe8322f, trim: 0xffc02e, foot: 0x56617c }, COLORS = { blue: LOOK, red: { ...LOOK, body: 0xe8322f, carriage: 0x2f7de8 } };
const lookOf = (o = {}) => ({ ...(COLORS[o.color] || LOOK), ...(o.palette || {}) });
const pitchOf = (o = {}) => clamp(o.pitch ?? 45, 5, 85) * DEG;

// ------------------------------------------------------------------ paint: one flat colour per part, all in one material so each moving node is one draw call
const PARTS = ['body', 'carriage', 'trim', 'foot', 'steel', 'bore'], FIXED = { steel: 0xb4bfd6, bore: 0x35233f };
const MIRROR = { body: '#a0a0a0', carriage: '#484848', trim: '#d0d0d0', foot: '#808080', steel: '#ffffff', bore: '#000000' }; // how much each part mirrors the sky
const swatches = (key, colour) => picture('cannon4:' + key, 96, 16, (g) => PARTS.forEach((k, i) => { g.fillStyle = colour(k); g.fillRect(i * 16, 0, 16, 16); }));
const PM = new Map();
function paintMat(L) {
  const key = PARTS.map((k) => new THREE.Color(L[k] ?? FIXED[k]).getHexString()).join(); if (PM.has(key)) return PM.get(key);
  const tex = swatches(key, (k) => css(L[k] ?? FIXED[k])), own = swatches(key + ':own', (k) => (k === 'bore' ? '#000' : css(new THREE.Color(L[k] ?? FIXED[k]).multiplyScalar(k === 'foot' ? 0.22 : 0.62))));
  const m = M(0xffffff, { kind: 'gloss', tex, reflect: 0.42, glow: 0.45, rim: 0.16 }); // ours alone: the swatch picture is part of its key
  m.combine = THREE.MultiplyOperation; m.specular.set(0x5a5a5a); m.specularMap = swatches('mirror', (k) => MIRROR[k]); m.emissiveMap = own;
  m.polygonOffset = true; m.polygonOffsetFactor = 1; // pushes edge-on faces back, or slivers of the hidden neck show through the muzzle face as dark dots
  PM.set(key, m); return m;
}
const dye = (g, part) => { const uv = g.attributes.uv, u = (PARTS.indexOf(part) + 0.5) / PARTS.length; for (let i = 0; i < uv.count; i++) uv.setXY(i, u, 0.5); return g; };

// ------------------------------------------------------------------ shapes
// Turned shape from [radius, y] points in one colour.
function turn(pts, seg, part, cos = 0.6) {
  const pos = [], put = (i, j) => { const a = (i % seg) / seg * TAU, [r, y] = pts[j]; pos.push(Math.sin(a) * r, y, Math.cos(a) * r); };
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < seg; i++) { if (pts[j][0] > 1e-5) { put(i, j); put(i + 1, j); put(i + 1, j + 1); } if (pts[j + 1][0] > 1e-5) { put(i, j); put(i + 1, j + 1); put(i, j + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return dye(smooth(g, cos), part);
}
// Plate cut from an outline (counter-clockwise): crisp bevel round the outer face (+Z), plain edge at the back, which is never seen close up.
function slab(o, depth, b) {
  const n = o.length, z = depth / 2, pos = [], ins = o.map((p, i) => { const a = o[(i - 1 + n) % n], c = o[(i + 1) % n], nrm = (s, e) => { const l = Math.hypot(e[0] - s[0], e[1] - s[1]); return [-(e[1] - s[1]) / l, (e[0] - s[0]) / l]; }, u = nrm(a, p), v = nrm(p, c), k = b / Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k]; });
  const quad = (A, za, B, zb, i) => { const j = (i + 1) % n, P = (q, w) => [q[0], q[1], w]; pos.push(...P(A[i], za), ...P(A[j], za), ...P(B[j], zb), ...P(A[i], za), ...P(B[j], zb), ...P(B[i], zb)); };
  for (let i = 0; i < n; i++) { quad(o, -z, o, z - b, i); quad(o, z - b, ins, z, i); }
  const T = THREE.ShapeUtils.triangulateShape(o.map((p) => new THREE.Vector2(p[0], p[1])), []); for (const [a, c, d] of T) { const f = THREE.ShapeUtils.area([a, c, d].map((k) => ({ x: o[k][0], y: o[k][1] }))) > 0 ? [a, c, d] : [a, d, c]; for (const k of f) pos.push(ins[k][0], ins[k][1], z); for (const k of [f[0], f[2], f[1]]) pos.push(o[k][0], o[k][1], -z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return dye(smooth(g, 0.75), 'carriage');
}
const HEAD = PIVOT_Y - RING_TOP; // axle height above the ring
function cheekShape() { // drawn from the side: a wide foot, two straight cuts, a round head
  const o = [[-0.58, 0], [0.58, 0], [0.58, 0.16]]; for (let i = 0; i <= 8; i++) { const a = (i / 8 * 1.12 - 0.06) * Math.PI; o.push([Math.cos(a) * 0.38, HEAD + Math.sin(a) * 0.38]); } o.push([-0.58, 0.16]); return o;
}

function build(opts = {}) {
  const m = new Model(), mat = paintMat(lookOf(opts)), F = 22;
  // foot: a plain steel drum with a well for the breech
  m.add(turn([[0, 0], [1.3, 0], [1.3, 0.07], [1.22, 0.4], [1.18, 0.436]], F, 'foot', 0.9), mat);
  m.add(turn([[0.86, 0.45], [0.86, 0.13], [0, 0.13]], F, 'foot', 0.9), mat, { shade: (x, y) => (y > 0.3 ? 0.6 : 0.4) });
  // turning ring, cheeks, lamps
  const tt = m.node('turntable');
  m.add(turn([[1.2, 0.425], [1.2, 0.53], [1.17, RING_TOP], [0.84, RING_TOP], [0.84, 0.42]], F, 'trim', 0.8), mat, { in: tt });
  const cheek = slab(cheekShape(), 0.24, 0.03); for (const s of [-1, 1]) m.add(cheek, mat, { in: tt, p: [s * 0.915, RING_TOP - 0.006, 0], r: [0, -Math.PI / 2, 0], s: [1, 1, -s] });
  const lamp = m.node('lamps', [0, 0, 0], tt), glow = M(0xffffff, { kind: 'glow' });
  for (const [x, z] of LAMPS) m.add(turn([[0.15, 0], [0.145, 0.08], [0.09, 0.16], [0, 0.19]], 8, 'trim', -1), glow, { in: lamp, p: [x, RING_TOP - 0.005, z], ao: false });
  // aim: sleeve and axle tilt together
  const barrel = m.node('barrel', [0, PIVOT_Y, 0], tt, [Math.PI / 2 - pitchOf(opts), 0, 0]), B = { in: barrel }, K = 24, R = 26;
  m.add(turn([[0.66, -0.15], [0.755, -0.13], [0.755, 0.11], [0.66, 0.13]], K, 'trim', 0.8), mat, B);
  for (const s of [-1, 1]) m.add(turn([[0.2, 0], [0.2, 0.36], [0.175, 0.385], [0, 0.385]], 14, 'steel', 0.8), mat, { ...B, p: [s * 0.71, 0, 0], r: [0, 0, -s * Math.PI / 2] });
  // the barrel itself slides in the sleeve
  const sh = m.node('shell', [0, 0, 0], barrel), H = { in: sh };
  m.add(turn([[0, -1.0], [0.2, -0.97], [0.45, -0.81], [0.63, -0.52], [0.69, -0.16], [0.68, 0.3], [0.64, 0.75], [0.625, 1.15], [0.65, 1.5]], K, 'body', 0), mat, H);
  m.add(turn([[0.63, 1.48], [0.78, 1.5], [0.78, 1.7], [0.745, 1.745], [0.54, 1.745]], R, 'trim', 0.8), mat, H);
  m.add(turn([[0.54, 1.742], [0.49, 1.35], [0.46, 0.15], [0, 0.15]], R, 'bore', 0.4), mat, { ...H, ao: false, shade: (x, y) => mix(0.12, 1, sstep(1.0, 1.72, y)) });
  const g = m.done({ ao: 0.42 });
  g.getObjectByName('barrel').traverse((x) => { x.receiveShadow = false; }); // its own muzzle threw a ragged edge of shadow along the smooth barrel
  setLamps(g, [1, 1, 1, 1]); return g;
}

// ------------------------------------------------------------------ what the game drives
const OFF = [0xd9822e, 0x7a3524], ON = [0xffffd8, 0xffe03a], on = OFF.concat(ON).map((c) => new THREE.Color(c)), q = new THREE.Color(), q2 = new THREE.Color();
// Four lamps, each 0 (off) to 1 (lit). Colours live in the vertices, so all four are one draw call.
function setLamps(g, list) {
  const mesh = g.getObjectByName('lamps').children[0], c = mesh.geometry.attributes.color, N = mesh.geometry.attributes.normal, n = c.count / 4;
  for (let i = 0; i < c.count; i++) { const k = clamp(list[(i / n) | 0] ?? 0), up = clamp(N.getY(i) * 1.1 - 0.15); q.copy(on[1]).lerp(on[0], up); q2.copy(on[3]).lerp(on[2], up); q.lerp(q2, k); c.setXYZ(i, q.r, q.g, q.b); } c.needsUpdate = true;
}
const setAim = (g, pitchDeg, yaw = 0) => { g.getObjectByName('barrel').rotation.x = Math.PI / 2 - clamp(pitchDeg, 5, 85) * DEG; g.getObjectByName('turntable').rotation.y = yaw; };
// charge 0..1: the barrel draws back into its sleeve, shortens and trembles. recoil -1..1: 1 = thrown right back, below 0 = stretched forward.
function setPose(g, { charge = 0, recoil = 0, t = 0 } = {}) {
  const s = g.getObjectByName('shell'), tt = g.getObjectByName('turntable'), back = Math.max(0, recoil), fwd = Math.max(0, -recoil), k = clamp(charge);
  s.position.set(0, -0.1 * k - SLIDE * back + 0.05 * fwd, 0); s.rotation.y = Math.sin(t * 74) * 0.02 * k * k; const len = 1 - 0.16 * k - 0.05 * back + 0.18 * fwd, wide = 1 + 0.035 * k - 0.02 * fwd; s.scale.set(wide, len, wide);
  const sq = 0.045 * k + 0.05 * back - 0.02 * fwd; tt.scale.set(1 + sq * 0.3, 1 - sq, 1 + sq * 0.3); tt.position.x = Math.sin(t * 61) * 0.008 * k * k;
}
// The running light: `turns` = how many lamps it has passed. One lamp is bright, the one behind it still fades.
const chase = (turns) => [0, 1, 2, 3].map((i) => { const d = (((turns - i) % 4) + 4) % 4; return d < 1 ? 1 : d < 2 ? 0.45 * (2 - d) : 0; });

export default {
  id: 'cannon', label: 'Launch Cannon', family: 'Contraptions', size: [2.6, 3.24, 3.09], build, // at rest, aimed at 45: the foot is 2.6 across and the muzzle reaches z = 1.79, past the foot's 1.3
  drive: { aim: setAim, pose: setPose, lamps: setLamps, chase },
  animate(g, t, opts = {}) { // 6 s: look round, settle, charge 0.8 s, bang at 4.6, recoil and settle
    const u = ((t % 6) + 6) % 6, P = pitchOf(opts) / DEG, look = u < 3.5 ? Math.sin(u / 3.5 * TAU) * 0.45 * Math.sin(u / 3.5 * Math.PI) : 0, nod = u < 3.5 ? Math.sin(u / 3.5 * TAU * 2) * 4 * Math.sin(u / 3.5 * Math.PI) : 0;
    setAim(g, clamp(P + nod, 5, 85), look);
    const c = u >= 3.8 && u < 4.6 ? (u - 3.8) / 0.8 : 0, f = u - 4.6; let recoil = 0;
    if (f >= 0) recoil = f < 0.05 ? -1 : f < 0.12 ? mix(-1, 1, sstep(0.05, 0.12, f)) : Math.exp(-(f - 0.12) * 4.2) * Math.cos((f - 0.12) * 11) * (1 - sstep(0.9, 1.3, f)); // kicks forward for a blink, slams back, rocks to rest
    setPose(g, { charge: sstep(0, 1, c), recoil, t: u });
    setLamps(g, c > 0 ? chase(4 * (c * 1.2 + c * c * 1.8)) : f >= 0 && f < 0.12 ? [1, 1, 1, 1] : f >= 0 && f < 0.7 ? [0, 0, 0, 0] : [1, 1, 1, 1]);
  },
  variants: [{ label: 'Blue', opts: {} }, { label: 'Red', opts: { color: 'red' } }, { label: 'Aimed low', opts: { pitch: 5 } }, { label: 'Aimed high', opts: { pitch: 85 } }],
  hitbox: (opts = {}) => {
    const p = pitchOf(opts), rot = [Math.PI / 2 - p, 0, 0], at = (d) => [0, PIVOT_Y + Math.sin(p) * d, Math.cos(p) * d];
    return [{ type: 'cylinder', size: [1.25, RING_TOP], pos: [0, 0, 0], note: 'foot and ring, stand on it' }, ...[-1, 1].map((s) => ({ type: 'box', size: [0.3, 1.3, 1], pos: [s * 0.93, RING_TOP, 0], note: 'cheek' })),
      { type: 'sphere', size: [0.68], pos: at(-0.34), note: 'breech' }, { type: 'cylinder', size: [0.72, 1.75], pos: at(-0.3), rot, note: 'barrel, follows the aim' }, { type: 'cylinder', size: [0.78, 0.3], pos: at(1.45), rot, note: 'muzzle, follows the aim' }];
  },
  palette: [{ key: 'body', label: 'Barrel', design: '#2f7de8', shades: [] }, { key: 'carriage', label: 'Cheeks', design: '#e8322f', shades: [] }, { key: 'trim', label: 'Bands', design: '#ffc02e', shades: [] }, { key: 'foot', label: 'Foot', design: '#56617c', shades: [] }],
  paletteKeeps: ['#35233f'],
  blurb: 'Pip climbs in and is fired out. The barrel turns and tilts to aim.',
  notes: 'A festival cannon: a fat blue barrel with a gold muzzle ring, hung in one gold sleeve between two plain red cheeks, on a gold ring that turns on a dark steel foot. From Build 42 it keeps the blue barrel, gold muzzle, domed breech, red cheeks, dark open mouth and the four lamps, which run round faster and faster while it charges. It looks about, draws itself in and trembles, jumps forward with the bang, slams back into the sleeve and rocks to rest.',
};
