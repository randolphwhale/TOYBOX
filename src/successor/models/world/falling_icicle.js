// Icicle Drop: three snowed-in logs with a fat icicle frozen underneath. The icicle shakes, drops, shatters and grows back.
import { THREE, Model, mats, M, C, TAU, lathe, loft, ball, warp, picture, sstep, clamp } from '../worldkit.js';
import { iceMat, snowMat, iceSpike, iceChunk, snowCap } from './_ice.js';

const HANG = 1.5, TIP = 0.3; // the icicles hang from here; the big tip stops this far above the origin
// x, z, length, radius, share of the length that stays behind as a stub, lean, seed
const SPIKES = [
  { x: 0, z: 0.06, len: HANG - TIP, r: 0.38, cut: 0.14, lean: [0.03, 0.02], seed: 3, facets: 7, twist: 1.0 },
  { x: -0.44, z: 0.3, len: 0.72, r: 0.19, cut: 0.17, lean: [-0.03, 0.02], seed: 5, facets: 5, twist: 0.8, flare: 0.32, rings: 5 },
  { x: 0.45, z: 0.22, len: 0.52, r: 0.175, cut: 0.2, lean: [0.03, 0], seed: 8, facets: 5, twist: -0.8, flare: 0.32, rings: 5 },
  { x: 0.1, z: -0.44, len: 0.62, r: 0.19, cut: 0.18, lean: [0, -0.03], seed: 11, facets: 5, twist: 0.8, flare: 0.32, rings: 5 },
];
const LOGS = [[-0.44, 1.655, 0.205, 1.44, 0.01], [0, 1.675, 0.235, 1.5, 0], [0.44, 1.65, 0.2, 1.42, -0.01]]; // x, y, radius, length, z

const cutTex = () => picture('logcut', 128, 128, (g, w) => { const h = w / 2; g.fillStyle = '#ffe2a6'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(196,122,52,0.75)'; g.lineWidth = 6; for (const r of [14, 31, 47]) { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, q = r + Math.sin(a * 3 + r) * 1.8; g.lineTo(h + 3 + Math.cos(a) * q, h + 2 + Math.sin(a) * q); } g.stroke(); } });

function log(m, [x, y, r, len, z], i) {
  const g = lathe([[0, 0], [r * 0.95, 0], [r, len * 0.3], [r * 0.97, len * 0.7], [r * 0.95, len], [0, len]], { seg: 14, fillet: 0.045, steps: 2 }); g.translate(0, -len / 2, 0); g.rotateX(Math.PI / 2);
  m.add(g, mats.bark(0xcf8d50), { p: [x, y, z] });
  for (const s of [-1, 1]) { const c = new THREE.CircleGeometry(r * 0.79, 16); m.add(c, M(0xffffff, { tex: cutTex() }), { p: [x, y, z + s * (len / 2 + 0.006)], r: [0, s < 0 ? Math.PI : 0, i * 1.3] }); }
}

function holly(m) { // the small surprise: a sprig frozen into the snow
  const mat = M(0xffffff, { kind: 'gloss' }), W = [0.012, 0.05, 0.038, 0.078, 0.046, 0.07, 0.034, 0.01]; // half widths from stem to tip: prickles and dips
  const leaf = () => warp(loft(W.map((w, i) => [-0.13 + i * 0.041, w, 0.016]), { seg: 8, rings: 14 }), (v) => { v.z += Math.abs(v.x) * 0.45 - v.y * v.y * 1.6; }, 0.1);
  const at = [0.43, 1.93, 0.5];
  for (const [a, dx, dy, t] of [[1.15, -0.13, 0.035, 0x2fae45], [-1.05, 0.13, 0.03, 0x1f963c]]) m.add(leaf(), mat, { p: [at[0] + dx, at[1] + dy, at[2] + 0.06], r: [-0.65, 0, a], tone: t, s: 1.25 });
  for (const [dx, dy, dz] of [[-0.045, 0.05, 0.1], [0.055, 0.045, 0.095], [0.005, 0.1, 0.05]]) m.add(ball(0.058, 10, 7), mat, { p: [at[0] + dx, at[1] + dy, at[2] + dz], tone: C.red });
}

function shards(m, node) {
  const ice = iceMat(), lay = (g, x, z, r) => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r, 'YXZ'))); g.computeBoundingBox(); m.add(g, ice, { in: node, p: [x, -g.boundingBox.min.y - 0.012, z] }); };
  lay(iceSpike({ len: 0.62, r: 0.23, facets: 7, seed: 3, twist: 0.6, flare: 0, rings: 5, bulb: 0 }), 0.02, 0.2, [0, 0.55, -Math.PI / 2 + 0.34]);
  for (const [x, z, r, h, top, seed, rot] of [[0.27, -0.08, 0.23, 0.36, 0.66, 2, [0.2, 0.4, -0.28]], [0.46, 0.36, 0.12, 0.24, 0.6, 4, [1.35, 1, 0.3]], [-0.08, -0.36, 0.16, 0.34, 0.4, 6, [-1.25, 2.2, 0.2]], [-0.46, -0.2, 0.13, 0.17, 0.7, 7, [0.2, 0.3, 0.4]], [0.0, 0.56, 0.09, 0.14, 0.6, 9, [0.5, 0.2, 0.2]], [0.58, -0.3, 0.08, 0.13, 0.5, 12, [0, 0, -0.5]]]) lay(iceChunk({ r, h, top, seed }), x, z, rot);
}

export default {
  id: 'falling_icicle', label: 'Icicle Drop', family: 'Hazards', size: [1.4, 1.95, 1.4],
  build(opts = {}) {
    const m = new Model(), ice = iceMat(), fallen = opts.state === 'fallen';
    LOGS.forEach((l, i) => log(m, l, i));
    m.add(snowCap(1.42, 0.24, 1.3, { drip: 0.2, seed: 4 }), snowMat(), { p: [0, 1.75, 0] });
    holly(m);
    const drop = m.node('drop', [0, HANG, 0]), sh = m.node('shards');
    for (const s of SPIKES) {
      m.add(iceSpike({ ...s, to: s.cut, rings: 2 }), ice, { p: [s.x, HANG, s.z] });
      m.add(iceSpike({ ...s, from: s.cut, grow: 1.03 }), ice, { in: drop, p: [s.x, 0, s.z] });
    }
    shards(m, sh); const g = m.done({ ao: 0.45, ground: false });
    drop.visible = !fallen; sh.visible = fallen; return g;
  },
  // hang, shake, drop, shatter, melt, grow back. The game drives the same two nodes; `drop` pivots where the ice meets the logs.
  animate(group, t, opts = {}) {
    const drop = group.getObjectByName('drop'), sh = group.getObjectByName('shards'); if (!drop || opts.state === 'fallen') return;
    const T = ((t % 5.4) + 5.4) % 5.4, S = 1.2, F = 1.85, L = F + Math.sqrt(2 * TIP / 14), G = 4.2;
    drop.visible = true; drop.position.set(0, HANG, 0); drop.rotation.set(0, 0, 0); drop.scale.set(1, 1, 1); sh.visible = false; sh.scale.set(1, 1, 1); sh.position.y = 0;
    if (T >= S && T < F) { const k = sstep(S, S + 0.35, T); drop.rotation.z = Math.sin(T * 55) * 0.035 * k; drop.rotation.x = Math.sin(T * 43) * 0.02 * k; drop.position.y = HANG - 0.02 * k; }
    else if (T >= F && T < L) drop.position.y = HANG - 0.02 - 7 * (T - F) ** 2;
    else if (T >= L && T < G) {
      const k = clamp((T - L) / 0.09); drop.visible = k < 1; drop.scale.set(1 + k * 0.25, 1 - k * 0.8, 1 + k * 0.25); drop.position.y = (HANG - TIP) * (1 - k * 0.8);
      const p = clamp((T - L) / 0.3), melt = 1 - sstep(3.5, 4.1, T); sh.visible = melt > 0.01; const o = mix3(p); sh.scale.set(o * (0.6 + 0.4 * melt), Math.max(0.01, o * melt), o * (0.6 + 0.4 * melt)); sh.position.y = Math.sin(p * Math.PI) * 0.22;
    } else if (T >= G) { const k = clamp((T - G) / 0.8), e = 1 - (1 - k) ** 3 + Math.sin(k * Math.PI) * 0.08; drop.scale.set(0.55 + 0.45 * e, Math.max(0.02, e), 0.55 + 0.45 * e); }
  },
  variants: [{ label: 'Hanging', opts: {} }, { label: 'Fallen', opts: { state: 'fallen' } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [1.4, 0.5, 1.4], pos: [0, 1.45, 0], note: 'solid, stand on the snow' },
    ...(opts.state === 'fallen' ? [] : [{ type: 'cylinder', size: [0.26, 0.65], pos: [0, 0.8, 0.06], hurts: true, note: 'big icicle, moves with the falling part' }, { type: 'cylinder', size: [0.12, 0.5], pos: [0.02, 0.3, 0.07], hurts: true, note: 'its tip' },
      ...SPIKES.slice(1).map((s) => ({ type: 'cylinder', size: [s.r * 0.8, s.len * 0.75], pos: [s.x + s.lean[0] * 0.4, HANG - s.len * 0.8, s.z + s.lean[1] * 0.4], hurts: true, note: 'small icicle, falls with the big one' }))]),
  ],
  notes: 'Three logs tucked under a plump blanket of snow, with one fat icicle and three small ones frozen underneath. A zigzag crack shows where the ice will snap: it shakes, drops as one piece, shatters into shards and grows back. The logs and snow are solid and you can stand on them, the icicle hurts, and the broken shards are only for show.',
};
const mix3 = (p) => 0.35 + 0.65 * (1 - (1 - p) ** 2);
