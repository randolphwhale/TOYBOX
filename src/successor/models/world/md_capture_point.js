import { Model, THREE, TAU, clamp, mix, lathe, ball, extrude } from '../worldkit.js';
// Second round, plain: a wide round pad with a fat rim that fills with your colour, and one big flag that climbs a white pole.
// Moving nodes: 'flag' (slides up, waves). pose(group, t, { side: 'none' | 'red' | 'blue', k: 0..1, owned }).
import { shine, plain, gold, WHITE, RED, BLUE } from './_plain.js';
const COL = { none: WHITE, red: RED, blue: BLUE }, OFF = 0xffffff, PAD = 0xffb84d, TOP = 0.12, POLE = 3.05, LOW = 0.5, HIGH = 1.6, N = 16;
const rad = (o = {}) => clamp(o.radius ?? 3, 1.5, 10);
const rimMat = (side) => shine(side === 'none' ? OFF : COL[side]), clothMat = (side) => plain(COL[side], { side: THREE.DoubleSide, glow: 0.35 });
// red is a swallow tail, blue has a round end, nobody's is plain: shape as well as colour
const END = { none: [[1.6, 0.06, 0.1], [1.6, 1.0, 0.1]], red: [[1.85, 0, 0], [1.3, 0.53, 0], [1.85, 1.06, 0]], blue: [[1.45, 0.02, 0.1], [1.72, 0.25, 0.2], [1.8, 0.53, 0.2], [1.72, 0.81, 0.2], [1.45, 1.04, 0.1]] };
export function pose(g, t, { side = 'none', k = 0, owned = false } = {}) {
  k = side === 'none' ? 0 : owned ? 1 : clamp(k); const U = g.userData, lit = Math.round(k * N), f = g.getObjectByName('flag');
  U.on.material = rimMat(side); U.on.geometry.setDrawRange(0, lit * U.per); U.on.visible = lit > 0; U.off.geometry.setDrawRange(lit * U.per, (N - lit) * U.per); U.off.visible = lit < N;
  for (const s of ['none', 'red', 'blue']) f.getObjectByName('flag_' + s).visible = s === side;
  f.position.y = mix(LOW, HIGH, k) + (owned ? 0.04 * Math.sin(t * TAU / 1.2) : 0); f.rotation.y = 0.22 * Math.sin(t * TAU / 3); f.children.forEach((c) => { c.rotation.x = 0.06 * Math.sin(t * TAU / 1.5); });
}
const cycle = (t) => { const q = ((t % 8) + 8) % 8; return q < 1 ? {} : q < 4 ? { side: 'blue', k: (q - 1) / 3 } : q < 7 ? { side: 'blue', owned: true } : { side: 'blue', k: 8 - q }; };
export default {
  id: 'md_capture_point', label: 'Capture Point', family: 'Mode kit', size: [6, 3.3, 6], pose,
  build(opts = {}) {
    const m = new Model(), R = rad(opts), w = clamp(R * 0.13, 0.26, 0.5), wh = shine(WHITE);
    m.add(lathe([[R - w - 0.02, 0], [R - w - 0.02, TOP], [0, TOP]], { seg: 32, fillet: 0 }), shine(PAD), { ao: false });
    m.add(lathe([[0.5, TOP - 0.02], [0.48, 0.22], [0.2, 0.4], [0.12, 0.6], [0.1, POLE], [0, POLE]], { seg: 10, fillet: 0.03, steps: 1, cos: 0.2 }), wh); m.add(ball(0.21, 10, 7), gold(), { p: [0, POLE + 0.04, 0], ao: false });
    const f = m.node('flag', [0.08, LOW, 0]);
    for (const s of ['none', 'red', 'blue']) { const g = extrude([[0, 0, 0], ...END[s], [0, 1.06, 0]], 0.09, { bevel: 0.03, steps: 2, bseg: 1 }); const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + 0.12 * Math.sin(P.getX(i) * 2.6)); m.add(g, clothMat(s), { in: m.node('flag_' + s, [0, 0, 0], f), ao: false, s: [1.22, 1.24, 1] }); }
    // the rim: 16 fat pieces that touch, from the back round to the left. Two meshes share it, one per colour, so no work per frame.
    const S = [[R - w, 0.17], [R - w + 0.07, 0.22], [R - 0.07, 0.22], [R, 0.15], [R, 0]], n = N * 3, pos = []; const at = (j, i) => { const a = Math.PI - i / n * TAU; return [Math.sin(a) * S[j][0], S[j][1], Math.cos(a) * S[j][0]]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const A = at(j, i), B = at(j, i + 1), C = at(j + 1, i + 1), D = at(j + 1, i); pos.push(...A, ...B, ...C, ...A, ...C, ...D); }
    const g = m.done({ ao: 0.3 }), geo = () => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); q.computeVertexNormals(); return q; };
    for (const k of ['on', 'off']) { const q = new THREE.Mesh(geo(), rimMat('none')); q.name = 'rim_' + k; q.castShadow = q.receiveShadow = true; g.add(q); g.userData[k] = q; } g.userData.per = 3 * 4 * 6;
    pose(g, 0, opts.side ? opts : {}); return g;
  },
  animate(g, t, opts = {}) { pose(g, t, opts.side ? opts : cycle(t)); },
  variants: [{ label: 'Nobody has it', opts: { side: 'none' } }, { label: 'Blue is half way', opts: { side: 'blue', k: 0.5 } }, { label: 'Red owns it', opts: { side: 'red', k: 1, owned: true } }, { label: 'Small (3 m)', opts: { radius: 1.5, side: 'blue', k: 1, owned: true } }, { label: 'Big (12 m)', opts: { radius: 6, side: 'red', k: 0.7 } }],
  hitbox: (opts = {}) => { const R = rad(opts); return [{ type: 'cylinder', size: [R, 0.14], pos: [0, 0, 0], note: 'pad, walk on it' }, { type: 'cylinder', size: [0.45, 0.24], pos: [0, 0.12, 0], note: 'foot of the pole' }, { type: 'cylinder', size: [0.14, POLE - 0.1], pos: [0, 0.3, 0], note: 'pole' }, { type: 'cylinder', size: [R, 3], pos: [0, 0.14, 0], sensor: true, note: 'stand here to claim it' }]; },
  notes: 'A wide round pad with one big flag. While you stand on it the rim fills with your colour and your flag climbs the pole. The red flag has a swallow tail and the blue one a round end, so shape tells the teams apart too. A bigger radius makes a wider pad; the pole and flag keep their size.',
};
