// Producer: a fat round planter tub with three giant radishes and a watering can that swings round on a crane.
// Moving nodes: 'crop0'..'crop2' (use poseCrop(node, g), g = 0 empty .. 1 ripe), 'arm' (turns about the post), 'can' (inside arm, tips about z),
// 'drops' (inside arm, visible while it pours), 'bloom' (the daisy on the post: scale 0.01 closed .. 1 open = ready to pick).
import { Model, THREE, V3, TAU, mix, clamp, sstep, loft, lathe, tube, ball, ring, lump, extrude, circlePts, smooth } from '../worldkit.js';
import { wood, toy, W, cbox, turned } from './_market.js';

const SUN = 0xffd23c, SUN2 = 0xffe27a, CREAM = 0xfff6e0, SOIL = 0xb8703f, MAG = 0xff5fa6, CAN = 0x4cbcf5, LEAF = 0x5ccc3a, LEAF2 = 0x93e04e;
const N = 14, SOILY = 0.66, CR = 0.73, ANG = [0, TAU / 3, -TAU / 3], TURN = [0.25, 1.3, -1.1], SIZE = [1, 0.94, 1.05];
const at = (i, r = CR) => [Math.sin(ANG[i]) * r, 0, Math.cos(ANG[i]) * r];

// tub: bulging staves in two tones, one skin
function tub() {
  const g = loft([[0.1, 1.06, 1.06], [0.16, 1.12, 1.12], [0.34, 1.235, 1.235], [0.56, 1.29, 1.29], [0.78, 1.27, 1.27]], { seg: N * 4, rings: 4, capA: true, capB: false, f: (u) => { const q = Math.abs(((u * N) % 1) * 2 - 1); return 1 - 0.035 * q ** 4; } }).toNonIndexed();
  const p = g.attributes.position, c = new Float32Array(p.count * 3), A = new THREE.Color(SUN), B = new THREE.Color(SUN2);
  for (let i = 0; i < p.count; i += 3) { const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), z = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), k = Math.floor((Math.atan2(-x, -z) / TAU + 1) % 1 * N) % 2 ? A : B; for (let j = 0; j < 3; j++) c.set([k.r, k.g, k.b], (i + j) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
// broad floppy leaf from the origin: up, then out along +Z. A thick little paddle with a raised rib
function paddle(len, wide, up, seg = 6) {
  return tube([[0, 0, 0], [0, len * 0.42 * up, len * 0.1], [0, len * 0.78 * up, len * 0.36], [0, len * 0.8 * up, len * 0.68]], (v) => (v < 0.3 ? mix(0.05, 0.045, v / 0.3) : mix(0.045, wide, Math.sin(Math.min(1, (v - 0.3) / 0.7) * Math.PI) ** 0.7)), (v) => mix(0.05, 0.022, v), { seg: 5, rings: seg, up: V3(0, 0, -1), caps: false });
}
function radish(m, node, i) {
  const T = toy(), r = 0.47 * SIZE[i], o = { in: node, ao: false };
  const rows = [[0, -1.25], [0.12, -1.02], [0.5, -0.8], [0.9, -0.42], [1.05, 0.05], [0.97, 0.45], [0.66, 0.78], [0.24, 0.86], [0, 0.8]];
  m.add(turned(rows, r, 14, -1), T, { ...o, shade: (x, y) => mix(0.86, 1.06, sstep(-0.3, 0.4, y / r)), tone: MAG });
  m.add(turned([[0, -1.27], [0.14, -1.03], [0.52, -0.8], [0.9, -0.42], [0.98, -0.2], [0.95, -0.19]], r * 1.012, 14, -1), T, { ...o, tone: 0xfff4f4 });
  m.add(ball(r * 0.15, 7, 5, 1, 1.5, 0.4), T, { ...o, p: [-r * 0.52, r * 0.42, r * 0.72], r: [-0.5, -0.62, 0.3], tone: 0xffc4dc }); // painted shine
  for (let k = 0; k < 5; k++) m.add(paddle(0.6 + (k % 2) * 0.08, 0.17, k % 2 ? 0.95 : 0.66), T, { ...o, p: [0, r * 0.74, 0], r: [0, k / 5 * TAU + 0.35, 0], tone: k % 2 ? LEAF : LEAF2 });
  m.add(paddle(0.42, 0.1, 1.5, 6), T, { ...o, p: [0, r * 0.74, 0], r: [0, 2.2, 0], tone: LEAF2 });
}
// g: 0 = nothing, 0.2 = sprout, 1 = ripe and popping out of the soil
export function poseCrop(node, g, i = +node.name.slice(4), sq = 0) {
  const k = g < 0.02 ? 0.001 : mix(0.56, 1, clamp(g)), r = 0.47 * SIZE[i], p = at(i); node.visible = g >= 0.02;
  node.scale.set(k * (1 - sq * 0.5), k * (1 + sq), k * (1 - sq * 0.5)); node.position.set(p[0], SOILY + 0.07 + r * k * mix(-0.86, 0.62, sstep(0.12, 1, g)), p[2]);
}
const GROW = [0.62, 0.4, 0.12];

export default {
  id: 'md_producer', label: 'Producer', family: 'Signs and shops', size: [3.8, 2.4, 4],
  build(opts = {}) {
    const m = new Model(), wd = wood(), ty = toy();
    // ---- tub on stubby feet, two hoops, fat petal rim
    m.add(tub(), ty, { shade: 1.12 });
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; m.add(turned([[0.13, 0], [0.2, 0.05], [0.2, 0.13], [0.12, 0.2]], 1, 8, 0), wd, { p: [Math.sin(a) * 1.0, 0, Math.cos(a) * 1.0], tone: W.mid }); }
    m.add(ring(0.2, 1.135, 1.135, 0.045, 0.06, { seg: 5, rings: 28, square: 2 }), wd, { tone: W.mid });
    m.add(ring(0.8, 1.23, 1.23, 0.125, 0.085, { seg: 7, rings: 30, square: 2.6 }), wd, { tone: CREAM, shade: 1.08 });
    // plaque with a sprout, front and back
    for (const s of [0, Math.PI]) { const F = (g, z, y, tone, rz = 0, x = 0, sh = 1.12) => { g.rotateZ(rz); g.translate(x, y, z); g.rotateX(-0.12); g.rotateY(s); m.add(g, ty, { p: [0, 0.46, 0], tone, shade: sh }); };
      F(extrude(circlePts(0.27, 18), 0.12, { bevel: 0.035, bseg: 1 }), 1.29, 0, CREAM); 
      for (const d of [-1, 1]) F(ball(0.115, 8, 6, 1, 0.55, 0.4), 1.36, 0.05, d < 0 ? LEAF : LEAF2, d * 0.55, d * 0.095, 1.05);
      F(cbox(0.05, 0.17, 0.05, 0.015), 1.355, -0.16, LEAF); }
    // ---- soil: one domed bed, three planting mounds
    m.add(lathe([[1.23, 0.79, 0], [1.13, SOILY + 0.03, 0], [0.98, SOILY + 0.02, 0], [0.5, SOILY + 0.05, 0], [0, SOILY + 0.08, 0]], { seg: 22, fillet: 0, cos: -1 }), ty, { tone: SOIL });
    for (let i = 0; i < 3; i++) { const p = at(i); m.add(lathe([[0.45, -0.05, 0], [0.4, 0.05, 0], [0.28, 0.12, 0], [0.13, 0.13, 0], [0, 0.06, 0]], { seg: 14, fillet: 0, cos: -1 }), ty, { p: [p[0], SOILY, p[2]], tone: 0xd9935a }); }
    for (let i = 0; i < 6; i++) { const a = i * 2.4 + 0.5, r = 0.98 - (i % 3) * 0.05; m.add(lump(0.055 + (i % 2) * 0.02, { detail: 0, seed: i, sq: 0.7 }), ty, { p: [Math.sin(a) * r, SOILY + 0.03, Math.cos(a) * r], tone: i % 3 ? 0xd9935c : 0x9a5a38 }); }
    // ---- post with a climbing vine; the daisy bud on top tells when it is ready
    m.add(turned([[0.13, 0.6], [0.1, 0.8], [0.075, 1.4], [0.08, 2.1], [0.12, 2.14], [0.12, 2.2], [0.07, 2.24]], 1, 10, 0.3), wd, { tone: W.honey });
    const vine = Array.from({ length: 12 }, (_, i) => { const a = i / 11 * TAU * 1.6 + 1, y = mix(0.72, 1.92, i / 11); return [Math.sin(a) * 0.115, y, Math.cos(a) * 0.115]; }); m.add(tube(vine, 0.026, 0.026, { seg: 4, rings: 17 }), ty, { tone: LEAF });
    for (const i of [3, 6, 9]) { const [x, y, z] = vine[i]; m.add(ball(0.1, 6, 4, 0.7, 0.3, 1).translate(0, 0, 0.09), ty, { p: [x, y, z], r: [-0.5, Math.atan2(x, z), 0], tone: LEAF2 }); }
    const FP = [0, 2.45, 0.05], FR = [-0.42, 0, 0];
    m.add(tube([[0, 2.2, 0], [0, 2.32, -0.02], FP], 0.036, 0.036, { seg: 6, rings: 4 }), ty, { tone: LEAF });
    m.add(turned([[0, -0.1], [0.11, -0.05], [0.125, 0.03], [0.07, 0.12], [0, 0.16]], 1, 9, -1).rotateX(1.1), ty, { p: FP, tone: LEAF });
    const bl = m.node('bloom', FP, null, FR), B = { in: bl, ao: false };
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.add(ball(0.13, 6, 4, 0.78, 1.35, 0.4), ty, { ...B, p: [Math.sin(a) * 0.235, Math.cos(a) * 0.235, 0.05 + (i % 2) * 0.018], r: [0.18, 0, -a], order: 'ZYX', tone: i % 2 ? 0xfffdf6 : 0xfff0f4 }); }
    m.add(ball(0.155, 10, 6, 1, 1, 0.62), ty, { ...B, p: [0, 0, 0.1], tone: 0xffb321 });
    // ---- crane arm and the watering can
    const arm = m.node('arm', [0, 2.12, 0]), A = { in: arm, ao: false };
    m.add(ring(0, 0.115, 0.115, 0.045, 0.075, { seg: 6, rings: 12, n: 8, square: 3 }), wd, { ...A, tone: W.mid });
    m.add(tube([[-0.1, 0, 0], [-0.3, 0.02, 0], [-0.36, 0.05, 0]], 0.05, 0.05, { seg: 7, rings: 4 }), wd, { ...A, tone: W.honey }); m.add(ball(0.1, 9, 7), wd, { ...A, p: [-0.38, 0.05, 0], tone: 0xff6a5a });
    m.add(tube([[0.1, -0.02, 0], [0.3, 0.07, 0], [0.52, 0.1, 0], [0.68, 0.03, 0]], (v) => mix(0.055, 0.04, v), (v) => mix(0.065, 0.045, v), { seg: 7, rings: 8 }), wd, { ...A, tone: W.honey });
    const can = m.node('can', [0.5, 0.06, 0], arm); can.scale.setScalar(1.3); const K = { in: can, ao: false };
    m.add(lathe([[0, -0.46], [0.235, -0.46], [0.245, -0.41], [0.19, -0.14], [0.21, -0.12], [0.2, -0.09], [0.15, -0.09], [0.13, -0.15], [0, -0.15]].map((p) => [...p, 0]), { seg: 14, fillet: 0, cos: 0.4 }), ty, { ...K, p: [-0.02, 0, 0], tone: CAN, shade: 1.1 });
    m.add(ring(-0.29, 0.222, 0.222, 0.022, 0.035, { seg: 4, rings: 14, n: 10 }), ty, { ...K, p: [-0.02, 0, 0], tone: CREAM });
    m.add(tube([[-0.17, -0.1, 0], [-0.13, 0.0, 0], [0, 0.035, 0], [0.11, 0.0, 0], [0.15, -0.1, 0]], 0.03, 0.03, { seg: 6, rings: 9 }), ty, { ...K, tone: 0xff6a5a });
    m.add(tube([[0.17, -0.38, 0], [0.3, -0.3, 0], [0.42, -0.14, 0]], (v) => mix(0.065, 0.045, v), (v) => mix(0.065, 0.045, v), { seg: 7, rings: 5 }), ty, { ...K, tone: CAN });
    m.add(turned([[0.045, 0], [0.12, 0.085], [0.12, 0.115], [0, 0.135]], 1, 10, 0.3), ty, { ...K, p: [0.405, -0.16, 0], r: [0, 0, -0.75], tone: SUN2 });
    const dr = m.node('drops', [0.86, -0.72, 0], arm); for (let i = 0; i < 7; i++) m.add(turned([[0, -0.05], [0.036, -0.025], [0.03, 0.015], [0, 0.085]], 1.15, 6, -1), ty, { in: dr, ao: false, shadow: false, p: [Math.sin(i * 2.4) * 0.12, 0.12 - i * 0.075, Math.cos(i * 2.4) * 0.08], tone: i % 2 ? 0x7fdcff : 0xc4f1ff });
    // ---- three giants
    for (let i = 0; i < 3; i++) radish(m, m.node('crop' + i, [0, 0, 0], null, [0, TURN[i], 0]), i);
    // ---- the ring to walk through: flat stepping rounds of sawn wood
    for (let i = 0; i < 11; i++) { const a = (i + 0.5) / 11 * TAU, r = 1.66, k = i % 2 ? 1 : 0.86; m.add(turned([[0.235, 0], [0.24, 0.045], [0.2, 0.062]], k, 9, 0), wd, { p: [Math.sin(a) * r, 0, Math.cos(a) * r], ao: false, tone: 0xd98a4c }); m.add(turned([[0.2, 0.062], [0.17, 0.068], [0, 0.068]], k, 9, 0), ty, { p: [Math.sin(a) * r, 0, Math.cos(a) * r], ao: false, tone: i % 2 ? 0xffdca0 : 0xffcf8c }); m.add(turned([[0.105, 0.0685], [0.07, 0.074], [0, 0.074]], k, 7, 0), ty, { p: [Math.sin(a) * r, 0, Math.cos(a) * r], ao: false, tone: 0xf0ab64 }); }
    // ---- a snail out for a stroll on the rim
    const S = (g, x, y, z, tone, r = [0, 0, 0]) => { const a = 0.62; m.add(g.rotateZ(r[2]).translate(x, y, z).rotateY(a), ty, { p: [Math.sin(a) * 1.24, 0.875, Math.cos(a) * 1.24], tone, ao: false }); };
    S(tube([[-0.17, 0.015, 0], [0, 0.03, 0], [0.12, 0.04, 0], [0.17, 0.13, 0]], (v) => mix(0.03, 0.05, v), 0.036, { seg: 6, rings: 6 }), 0, 0, 0, 0xffe0b0);
    S(ball(0.115, 9, 6, 1, 1, 0.72), -0.03, 0.14, 0, 0xb47cff); for (const s of [-1, 1]) { S(ring(0, 0.055, 0.055, 0.018, 0.018, { seg: 4, rings: 7, n: 7 }).rotateX(Math.PI / 2), -0.03, 0.14, s * 0.078, 0xe6d0ff); S(tube([[0.17, 0.14, s * 0.02], [0.2, 0.23, s * 0.05]], 0.012, 0.012, { seg: 4, rings: 1 }), 0, 0, 0, 0xffe0b0); S(ball(0.024, 5, 4), 0.2, 0.24, s * 0.05, 0x25305e); }
    const g = m.done({ ao: 0.45 }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = (k) => g.getObjectByName(k); if (!n('arm')) return; const s = opts.state, grow = [0, 0, 0], sq = [0, 0, 0]; let open = 0, pour = 0, turn = -Math.PI / 6;
    const spin = (u) => { const q = ((u % 3) + 3) % 3, i = Math.floor(q); return i + sstep(0.62, 1, q - i); }; // stops at each crop, then swings on
    const work = (time) => { const u = time / 2.2, f = ((u % 1) + 1) % 1; pour = sstep(0.02, 0.16, f) * (1 - sstep(0.5, 0.62, f)); turn = -Math.PI / 2 + spin(u) * TAU / 3; };
    if (s === 'empty') { turn = -Math.PI / 6 + 0.05 * Math.sin(t * TAU / 4); }
    else if (s === 'growing') { work(t); for (let i = 0; i < 3; i++) { grow[i] = (opts.grow || GROW)[i]; sq[i] = 0.035 * Math.sin(t * TAU / 1.1 + i * 2); } }
    else if (s === 'ready') { for (let i = 0; i < 3; i++) { grow[i] = 1; sq[i] = 0.045 * Math.sin(t * TAU / 0.8 + i * 2.1); } open = 1; }
    else { const L = 13.2, u = (t % L + L) % L; // whole story: ready, picked one by one, watered, ripe again
      for (let i = 0; i < 3; i++) { const e = u - 2.6 - i * 0.22; grow[i] = u < 6 ? 1 - sstep(0, 0.3, e) : clamp((u - 3.6 - i * 0.7) / 7.2); if (u >= 3.6 && u < 6) grow[i] = Math.max(grow[i], clamp((u - 3.6 - i * 0.7) / 7.2)); sq[i] = 0.045 * Math.sin(t * TAU / 1.1 + i * 2.1); }
      open = u < 2.6 ? 1 : u < 6 ? 1 - sstep(2.6, 3, u) : sstep(12.2, 12.8, u); const end = 3.6 + 2.2 * 2.62; if (u > 3.6 && u < end) work(u - 3.6); else if (u >= end) turn = Math.PI * (5 / 6 + sstep(end, end + 1.2, u)); else turn = -Math.PI * mix(1 / 6, 1 / 2, sstep(3, 3.6, u)); }
    for (let i = 0; i < 3; i++) { const c = n('crop' + i); poseCrop(c, grow[i], i, sq[i]); c.rotation.z = grow[i] > 0.9 ? 0.05 * Math.sin(t * TAU / 1.6 + i * 2) : 0; }
    n('arm').rotation.y = turn; n('can').rotation.z = -0.5 * pour + 0.05 * Math.sin(t * TAU / 2.2);
    const d = n('drops'); d.visible = pour > 0.6; d.position.y = -0.7 - 0.075 * ((t * 7) % 1); d.scale.y = 1.05;
    const b = n('bloom'), k = Math.max(0.01, open); b.visible = open > 0.02; b.scale.setScalar(k * (1 + 0.04 * Math.sin(t * TAU / 0.8))); b.rotation.z = 0.12 * Math.sin(t * TAU / 3.2);
  },
  variants: [{ label: 'Ready to pick', opts: { state: 'ready' } }, { label: 'Growing', opts: { state: 'growing' } }, { label: 'Empty', opts: { state: 'empty' } }],
  hitbox: (opts = {}) => [
    { type: 'cylinder', size: [1.32, 0.88], pos: [0, 0, 0], note: 'solid tub, can be stood on' },
    ...(opts.state === 'empty' ? [{ type: 'cylinder', size: [0.13, 1.5], pos: [0, 0.88, 0], note: 'post' }] : opts.state === 'growing' ? [{ type: 'cylinder', size: [0.45, 0.35], pos: [0, 0.75, 0.73], note: 'big crop' }, { type: 'cylinder', size: [0.13, 1.5], pos: [0, 0.88, 0], note: 'post' }]
      : [...[0, 1, 2].map((i) => { const p = at(i); return { type: 'cylinder', size: [0.46, 0.74], pos: [p[0], 0.68, p[2]], note: 'giant radish' }; }), { type: 'cylinder', size: [0.13, 1.5], pos: [0, 0.88, 0], note: 'post' }]),
    { type: 'cylinder', size: [1.95, 2], pos: [0, 0, 0], sensor: true, note: 'step inside the ring to pick what is ripe' },
  ],
  notes: 'A sunny round planter with three giant radishes. A little watering can swings round on a crane and waters them in turn while they swell out of the soil. When they are ripe they wobble and the daisy on the post opens. Walk inside the ring of wooden rounds to pick them. The tub is solid, the ring is flat.',
};
