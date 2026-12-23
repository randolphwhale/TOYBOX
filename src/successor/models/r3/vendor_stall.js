// Vendor Stall, third round, calmer pass: a timber stall under one striped awning that slopes down towards the customer. Three large goods show what a shop is:
// a flask and a spell scroll on the counter. The Spark in its gold ring is the shop sign and names the money it takes.
import { THREE, Model, TAU, extrude, lathe, smooth, warp, paint, css, tint, mix, M } from '../worldkit.js';
import { plank, woodTex, goldMetal, PINE } from './_scenery_craft.js';
const AWNING = { berry: 0xe02f42, sky: 0x2b86e6, sunny: 0xffbc1f }, CREAM = 0xfff3da, SPARK = 0xffe92e, PAPER = 0xffe6ac, RIBBON = 0x8a3fd6;
const FRONT = 1.14, BACK = -1.16, YF = 2.72, YB = 3.2, HALF = 1.62, N = 5, SW = HALF * 2 / N, T = 0.07; // awning: front and back edge, top of the cloth at both, five stripes of SW
const PITCH = Math.atan2(YB - YF, FRONT - BACK), top = (z) => mix(YF, YB, (FRONT - z) / (FRONT - BACK)); // height of the awning at a depth

// one stripe of the roof: the side view of the cloth (a slight sag between its two rails) pushed out to the width of the stripe
function stripe() {
  const up = [], low = [], K = 6; for (let i = 0; i <= K; i++) { const t = i / K, z = mix(FRONT, BACK, t), y = top(z) - YF - 0.045 * Math.sin(Math.PI * t); up.push([-z, y, 0]); low.unshift([i ? -z : 0.008 - z, y - T, 0]); } // the front end is cut back a hair under its top edge, behind the hanging edge
  up.push([-BACK + T, YB - YF - 0.01, 0], [-BACK + T, YB - YF - 0.26, 0], [-BACK, YB - YF - 0.26, 0]); // the back end folds down over the rail
  return extrude([...low.slice(1), ...up, [-BACK, YB - YF - T, 0]], SW, { bevel: 0, round: 0 }).rotateY(Math.PI / 2);
}
// one tongue of the hanging edge, as wide as its stripe, with a broad round end. Its front starts exactly at the front edge of the cloth and it swings on that edge, so there is no seam
const tongue = () => warp(extrude([[-SW / 2, 0], [-SW / 2, -0.2], ...Array.from({ length: 15 }, (_, i) => { const a = Math.PI * (1 + (i + 1) / 16); return [Math.cos(a) * SW / 2, -0.2 + Math.sin(a) * 0.17]; }), [SW / 2, -0.2], [SW / 2, 0]], T, { bevel: 0, round: 0 }).translate(0, 0, -T / 2), (v) => { if (v.z < -0.01 && v.y > -T) v.y = -T; }, 0.55); // the back starts under the cloth
// a sheet of paper rolled up: the spiral is the real shape, so the ends show it. The loose edge lies at the bottom, where the roll rests. from, to: which part of the
// turns to make, grow: how far outside the paper, end: thickness at the loose edge, where the ribbon folds over the paper's edge; the ribbon is the outermost turn once more, just outside it.
function roll(R, len, { from = 0, to = 1.9, grow = 0, th = 0.026, end = th, n = 40 } = {}) {
  const turns = 1.9, out = [], inn = []; for (let i = 0; i <= n; i++) { const k = mix(from, to, i / n), a = (k - turns + 0.79) * TAU, r = R + grow - (turns - k) * 0.05; out.push([Math.cos(a) * r, Math.sin(a) * r]); const q = r - (i === n ? end : th); inn.unshift([Math.cos(a) * q, Math.sin(a) * q]); }
  return extrude([...out, ...inn], len, { bevel: 0, round: 0 }).rotateY(Math.PI / 2);
}
// all cloth and paper shares one sheet of four plain colours
const dyes = (list) => paint(`vendor_stall_${list.map((c) => new THREE.Color(c).getHexString()).join('_')}`, 64, 16, 0, (g) => list.forEach((c, i) => { g.fillStyle = css(c); g.fillRect(i * 16, 0, 16, 16); }), { repeat: false });
const dye = (g, i) => { const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (i + 0.5) / 4, 0.5); return g; };

export default {
  id: 'vendor_stall', label: 'Vendor Stall', family: 'Signs and shops', size: [3.24, 3.94, 2.6],
  blurb: 'A market stall under a broad striped awning, with a Spark in a gold ring as its sign. A flask and a spell scroll stand on the counter, and it is otherwise plain sawn timber.',
  build({ color = 'berry', canvas = CREAM, timber = PINE } = {}) {
    const m = new Model(), main = AWNING[color] ?? color, W = M(0xffffff, { tex: woodTex(timber, { grain: 0.7 }), emissive: 0xffa060, glow: 0.12, rim: 0 }), base = new THREE.Color(timber);
    const c = new THREE.Color(tint(timber, -0.155, 0.08, -0.018)), oak = new THREE.Color(c.r / base.r, c.g / base.g, c.b / base.b), CL = M(0xffffff, { tex: dyes([main, canvas, PAPER, RIBBON]), glow: 0.14, rim: 0.1 }), GL = M(0xffffff, { kind: 'gloss', reflect: 0.08, rim: 0.2 });
    const w = (len, wide, thick, axis, p, o = {}, r) => m.add(plank(len, wide, thick, { axis, bevel: 0.022, ...o }), W, { p, r, tone: o.pine ? undefined : oak });
    // frame: four posts, a rafter on each pair, a rail across the front and the back between the rafters. The rafters sag with the cloth, and every top ends
    // inside the cloth (also when it lifts), so no gap and no beam end shows
    const zm = (FRONT + BACK) / 2, sag = (z) => 0.045 * Math.sin(Math.PI * (FRONT - z) / (FRONT - BACK));
    for (const s of [-1, 1]) {
      for (const [z, k] of [[0.84, 0], [-0.98, 1]]) { const h = top(z) - sag(z) - 0.055; w(h, 0.19, 0.19, 'y', [s * 1.46, h / 2, z], { col: k, seed: 3 + s, cut: 0.19 * Math.tan(PITCH) }, [0, Math.PI / 2, 0]); }
      w(2.22, 0.12, 0.12, 'z', [s * 1.46, top(zm) - 0.113, zm], { col: 0, seed: 2, bow: 0.045, rows: 6 }, [PITCH, 0, 0]);
    }
    for (const [z, k, y] of [[FRONT - 0.09, 0, 0.15], [BACK + 0.09, 2, 0.13]]) w(2.92, 0.1, 0.1, 'x', [0, top(z) - y, z], { col: k, seed: 5 });
    // counter: three broad boards across the front, one board at each end, one thick top
    for (let i = 0; i < 3; i++) w(2.8, 0.337, 0.08, 'x', [0, 0.168 + i * 0.335, 0.86], { col: [0, 3, 2][i], seed: 4 + i, pine: true });
    for (const s of [-1, 1]) w(1.02, 0.6, 0.08, 'y', [s * 1.44, 0.51, 0.52], { col: 2, seed: 6, pine: true }, [0, Math.PI / 2, 0]);
    w(3.24, 0.86, 0.1, 'x', [0, 1.05, 0.6], { col: 0, seed: 9 }, [-Math.PI / 2, 0, 0]);
    // back wall: five broad boards held by two battens
    for (let i = 0; i < 5; i++) w(2.34, 0.562, 0.06, 'y', [(i - 2) * 0.56, 1.17, -0.98], { col: [0, 3, 2, 0, 3][i], seed: 11 + i, pine: true, bevel: 0.007 });
    for (const y of [0.5, 1.9]) w(2.76, 0.17, 0.06, 'x', [0, y, -1.035], { col: 2, seed: 7 });
    // awning
    const roof = m.node('awning', [0, YF, 0]), val = m.node('valance', [0, YF, FRONT]); val.scale.x = 1.001; // a hair wider, so its ends do not share a plane with the cloth
    // the hanging edge casts no shadow: its scallops read as damage on the counter
    for (let i = 0; i < N; i++) { const x = (i - (N - 1) / 2) * SW, k = i % 2; m.add(dye(stripe(), k), CL, { in: roof, p: [x, 0, 0] }); m.add(dye(tongue(), k), CL, { in: val, p: [x, 0, 0], shadow: false }); }
    // sign: a plain gold ring let into the back rail; the Spark reaches from its top to its foot and turns on those two points
    const ey = YB + 0.33, ez = BACK + 0.09; m.add(smooth(lathe([[0.3, -0.05], [0.39, -0.05], [0.41, -0.03], [0.41, 0.03], [0.39, 0.05], [0.3, 0.05], [0.3, -0.05]], { seg: 36, fillet: 0 }).toNonIndexed(), 0.8).rotateX(Math.PI / 2), goldMetal(), { p: [0, ey, ez], ao: false });
    m.add(new THREE.OctahedronGeometry(1, 0).scale(0.22, 0.31, 0.22), M(SPARK, { kind: 'gloss', glow: 0.4, reflect: 0.05 }), { in: m.node('emblem', [0, ey, ez]), ao: false, shadow: false });
    // goods
    const cy = 1.1, f = [-0.95, cy, 0.62], G = 1.15, big = (p) => p.map(([x, y]) => [x * G, y * G]), turned = (p, tone) => m.add(lathe(big(p), { seg: 24, fillet: 0, cos: 0.6 }), GL, { p: f, tone });
    turned([[0, 0], [0.19, 0], [0.25, 0.1], [0.25, 0.2], [0.19, 0.32]], 0x1f6df0); turned([[0.19, 0.32], [0.1, 0.42], [0.085, 0.54], [0.12, 0.55], [0.12, 0.6], [0, 0.6]], 0xa6d4ff);
    m.add(lathe(big([[0.065, 0.59], [0.075, 0.68], [0, 0.68]]), { seg: 16, fillet: 0 }), W, { p: f, tone: oak });
    const at = { p: [0.93, cy + 0.168, 0.6], r: [0, 0.22, 0] }; m.add(dye(roll(0.17, 0.72), 2), CL, at); m.add(dye(roll(0.17, 0.13, { from: 0.917, to: 1.915, grow: 0.012, end: 0.055, n: 21 }), 3), CL, at);
    return m.done({ ao: 0.5 });
  },
  animate(g, t) {
    const a = t * TAU / 4; g.getObjectByName('awning').scale.y = 1 + 0.015 * (1 + Math.sin(a)); // the cloth lifts a little and settles
    g.getObjectByName('valance').rotation.x = -0.05 - 0.06 * Math.sin(a - 0.7); g.getObjectByName('emblem').rotation.y = a;
  },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sky', opts: { color: 'sky' } }, { label: 'Sunny', opts: { color: 'sunny' } }],
  palette: [{ key: 'color', label: 'Awning', design: '#e02f42' }, { key: 'canvas', label: 'Light stripe', design: '#fff3da' }, { key: 'timber', label: 'Wood', design: '#dea75f' }],
  hitbox: [
    { type: 'box', size: [3.24, 1.1, 0.83], pos: [0, 0, 0.615], note: 'solid counter, can be stood on' },
    { type: 'box', size: [3.08, 2.34, 0.16], pos: [0, 0, -0.99], note: 'solid back wall' },
    { type: 'box', size: [3.24, 0.1, 2.35], pos: [0, 2.86, -0.01], rot: [PITCH, 0, 0], bouncy: true, note: 'the awning: bounce on it' },
    { type: 'box', size: [0.19, 1.5, 0.19], pos: [-1.46, 1.1, 0.84], note: 'left front post' },
    { type: 'box', size: [0.19, 1.5, 0.19], pos: [1.46, 1.1, 0.84], note: 'right front post' },
  ],
  notes: 'One striped awning slopes from the back wall down to the customer, and the Spark turns in a plain gold ring on the back rail as the shop sign. A flask and a spell scroll stand on the counter, with a clear gap in the middle for the shopkeeper. The awning is bouncy, the counter, the back wall and the front posts are solid, and the ring, the hanging edge and the goods are walk-through.',
};
