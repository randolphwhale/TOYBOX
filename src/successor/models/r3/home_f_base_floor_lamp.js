// Third round, simplified: a turned wooden foot, a straight wooden pole and an eight-panel cloth shade held by one brass knob.
// Nodes: `shade` (pivot under the knob) and in it `glowLamp`, the lit cloth: hide it and the lamp is off.
// opts: state 'on' | 'off', color = the shade, colors = { Wood, Shade }.
import { Model, M, THREE, V3, lathe, sstep, TAU } from '../worldkit.js';
import { WOOD, atlas, grain, lay, vgrad } from './_furniture_paint.js';
const BLUE = '#5f98f2', YELLOW = '#ffc736', ROSE = '#ff7f9d', MINT = '#4fd0a4';
const TOP = 1.6, SIDES = 8, WALL = 0.022, A = 128;
const R = { pole: [0, 0, 32, 128], foot: [36, 0, 64, 64], out: [36, 68, 24, 56], hem: [68, 68, 12, 12], top: [68, 84, 12, 12], plate: [68, 100, 12, 12] };
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const blend = (a, b, t) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), k = (s) => Math.round((p >> s & 255) * (1 - t) + (q >> s & 255) * t); return '#' + ((1 << 24) | (k(16) << 16) | (k(8) << 8) | k(0)).toString(16).slice(1); };
const deeper = (c, t) => { const h = new THREE.Color(c).getHSL({}).h; return blend(c, h > 0.02 && h < 0.22 ? '#a03a08' : '#4b2382', t); }; // shade of warm cloth leans to rust, of cool cloth to violet
const woods = (c) => (c ? { base: hex(c), dark: blend(hex(c), '#3a1408', 0.6), light: blend(hex(c), '#ffe9b0', 0.62) } : WOOD.frame);

// the one small picture: two calm pieces of wood, plain cloth
function picture(shade, W, lit) {
  return atlas(['lamp5', shade, W.base, W.dark, lit].join(), A, A, (g) => {
    const fill = ([x, y, w, h], top, bottom) => { g.fillStyle = top; g.fillRect(x - 2, y - 2, w + 4, h / 2); g.fillStyle = bottom; g.fillRect(x - 2, y + h / 2, w + 4, h / 2 + 2); vgrad(g, x - 2, y, w + 4, h, [[0, top], [1, bottom]]); }; // two pixels of margin, so no neighbour bleeds in
    g.fillStyle = W.base; g.fillRect(0, 0, A, A);
    grain(g, ...R.pole, { wood: W, along: 'y', n: 3, seed: 3, k: 1.6 });
    if (lit) { const near = blend(hex(new THREE.Color(shade).offsetHSL(0, 0.1, 0.11)), '#fff0c8', 0.25), far = hex(new THREE.Color(shade).offsetHSL(0, 0.05, 0.01)); fill(R.out, far, near); fill(R.hem, near, near); fill(R.top, far, far); fill(R.plate, '#fff0c0', '#fff0c0'); }
    else { fill(R.out, deeper(shade, 0.12), shade); fill(R.hem, shade, shade); fill(R.top, shade, shade); fill(R.plate, '#f3e3c4', '#f3e3c4'); }
  });
}
// Flat faces stay flat and only the narrow bevel turns the light: normals weighted by the size of the flat face they belong to.
function crisp(g, cos = 0.3) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, out = new Float32Array(p.count * 3), F = [], at = new Map(), sum = new Map(), A0 = V3(), B = V3(), D = V3();
  const key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join();
  for (let i = 0; i < p.count; i += 3) {
    A0.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A0); D.fromBufferAttribute(p, i + 2).sub(A0); const n = B.clone().cross(D), area = n.length() / 2; n.normalize();
    const plane = [n.x, n.y, n.z].map((x) => Math.round(x * 50)).join() + '|' + Math.round(A0.dot(n) * 200); F.push([n, plane]); sum.set(plane, (sum.get(plane) || 0) + area);
    for (let j = 0; j < 3; j++) { const k = key(i + j); (at.get(k) || at.set(k, []).get(k)).push(i / 3); }
  }
  for (let i = 0; i < p.count; i++) { const me = F[(i / 3) | 0][0], seen = new Set(); A0.set(0, 0, 0); for (const t of at.get(key(i))) { const [n, pl] = F[t]; if (!seen.has(pl) && n.dot(me) > cos) { seen.add(pl); A0.addScaledVector(n, sum.get(pl) ** 2); } } A0.normalize(); out.set([A0.x, A0.y, A0.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
// one band of flat panels between two rings [radius, y]
function panels(rows) {
  const pos = [], uv = [], [lo, hi] = rows;
  for (let i = 0; i < SIDES; i++) { const p = (r, k) => { const a = ((i + k) % SIDES - 0.5) / SIDES * TAU; return [Math.sin(a) * r[0], r[1], Math.cos(a) * r[0]]; }, q = [[p(lo, 0), 0], [p(lo, 1), 0], [p(hi, 1), 1], [p(hi, 0), 1]];
    for (const n of [0, 1, 2, 0, 2, 3]) { pos.push(...q[n][0]); uv.push(0.5, q[n][1]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
const ROWS = [[0.272, -0.416], [0.164, 0.025]], DEEP = 0.02; // the shade, hem to top; how far its two plates sit inside it

function build(opts = {}) {
  const C = opts.colors || {}, shade = hex(C.Shade ?? opts.color ?? BLUE), W = woods(C.Wood);
  const m = new Model(), S = m.node('shade', [0, TOP, 0]), stand = M(0xffffff, { tex: picture(shade, W, false), glow: 0.1 }), put = (g, r, pick) => lay(g, r, [A, A], pick), mid = () => [0.5, 0.5];
  m.add(put(crisp(lathe([[0, 0], [0.235, 0], [0.235, 0.055], [0.215, 0.075], [0, 0.075]], { seg: 24, fillet: 0 })), R.foot, (x, y, z) => [0.5 + x * 2.1, 0.5 - z * 2.1]), stand);
  m.add(put(lathe([[0.046, 0.073], [0.036, TOP - 0.01]], { seg: 10, fillet: 0 }), R.pole), stand);
  const cloth = (mat, node, k, lining = mat) => { // k: the lit cloth is a skin this much outside the plain one, clear enough that the plain one never sparkles through
    const [[r0, y0], [r1, y1]] = [[ROWS[0][0] + k, ROWS[0][1] - k], [ROWS[1][0] + k, ROWS[1][1] + k]], o = { in: node, ao: false, shadow: !k }, q0 = r0 - WALL - 2 * k, q1 = r1 - WALL - 2 * k;
    m.add(put(panels([[r0, y0], [r1, y1]]), R.out, (x, y) => [0.5, (y - y0) / (y1 - y0)]), mat, o);
    // hem and top: the edge of the cloth, a short slope inwards, then a pale plate that closes the shade
    for (const [r, rows] of [[R.top, [[r1, y1], [q1, y1]]], [R.top, [[q1, y1], [q1 - DEEP, y1 - DEEP]]], [R.plate, [[q1 - DEEP, y1 - DEEP], [0, y1 - DEEP]]], [R.hem, [[q0, y0], [r0, y0]]], [R.hem, [[q0 - DEEP, y0 + DEEP], [q0, y0]]], [R.plate, [[0, y0 + DEEP], [q0 - DEEP, y0 + DEEP]]]]) m.add(put(panels(rows), r, mid), r === R.plate ? lining : mat, o);
  };
  cloth(stand, S, 0);
  // the light is a second, glowing skin on the same cloth. The game switches every lamp by showing or hiding its `glow...` nodes, so this one works too
  if (opts.state !== 'off') { const lit = (glow) => M(0xffffff, { tex: picture(shade, W, true), glow, rim: 0 }); cloth(lit(0.5), m.node('glowLamp', [0, 0, 0], S), 0.012, lit(1)); } // the lining is the brightest part
  m.add(lathe([[0.03, 0], [0.03, 0.03], [0.045, 0.05], [0.045, 0.07], [0.03, 0.088], [0, 0.092]], { seg: 10, fillet: 0, cos: 0.6 }), M(0xf0ac3c, { kind: 'metal', glow: 0.03 }), { in: S, ao: false });
  const root = m.done({ ao: 0.35 }); root.getObjectByName('glowLamp')?.traverse((o) => { o.receiveShadow = false; }); return root; // cloth that shines takes no shadow
}
export default {
  id: 'home_f_base_floor_lamp', label: 'Floor Lamp', family: 'Furniture', size: [0.5, 1.7, 0.5], build,
  animate(g, t) { // now and then the shade nods and settles
    const S = g.getObjectByName('shade'), k = ((t % 3) + 3) % 3, a = Math.exp(-1.7 * k) * (1 - sstep(2.2, 3, k)) * sstep(0, 0.12, k); if (S) { S.rotation.x = -a * 0.2 * Math.sin(k * TAU * 1.1); S.rotation.z = a * 0.01 * Math.sin(k * TAU * 1.1 + 1); }
  },
  variants: [{ label: 'Blue, on', opts: {} }, { label: 'Blue, off', opts: { state: 'off' } }, { label: 'Yellow, on', opts: { color: YELLOW } }, { label: 'Yellow, off', opts: { color: YELLOW, state: 'off' } }, { label: 'Rose, on', opts: { color: ROSE } }, { label: 'Mint, on', opts: { color: MINT } }],
  palette: [{ key: 'Wood', label: 'Wood', design: WOOD.frame.base }, { key: 'Shade', label: 'Shade', design: BLUE }],
  hitbox: [{ type: 'cylinder', size: [0.235, 0.075], pos: [0, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.046, 1.105], pos: [0, 0.075, 0], note: 'pole' }, { type: 'cylinder', size: [0.265, 0.445], pos: [0, 1.18, 0], note: 'shade' }],
  blurb: 'A plain standing lamp: a wooden pole on a round foot, and a big cloth shade with eight flat sides, held on by a brass knob.',
  notes: 'A straight wooden pole stands on one round wooden foot, like the original lamp, and carries a cloth shade in one colour. When it is on, the cloth is the same colour but brighter, palest at the hem. The shade nods now and then. True size 0.56 wide and 1.69 tall.',
};
