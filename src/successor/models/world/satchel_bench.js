// Satchel Bench: a giant leather satchel, opened up and used as a workshop. The bag is the bench, its flap is thrown up over a rail
// as back board and awning, and a thick worktop sits in its mouth.
// Nodes (names the game looks up): benchBody (squash), benchHammer (pivot at the grip), benchLamp (firefly jar), strapL / strapR (loose ends of the flap straps), benchVise (screw).
import { THREE, Model, M, V3, TAU, loft, tube, ring, lathe, extrude, heartPts, circlePts, ball, skinGrid, warp, shiftUV, paint, softBlobs, rng, mix, clamp, sstep } from '../worldkit.js';
import { timber } from './_doors.js';
import { block } from './_workshop.js';

const HAM = [0.62, 1.11, 0.28], HAMY = 2.5; // where the hammer rests
const TOP = 1.06; // worktop height, as before
const K = { hide: 0xf2ab60, hideD: 0xb9683a, piping: 0x9c4f2a, lining: 0xa8def8, pocket: 0x6fc0f2, thread: 0xfff3d6, wood: 0xffd48c, woodD: 0xf5bd7a, brass: 0xffc43a, rose: 0xff5f8a, mint: 0x7fe0b4, cream: 0xfff0cf, steel: 0xc3d2ea, blue: 0x5d86d6 };
// saddle leather: soft clouds of tone and a few broad creases. 1.2 m
const leather = () => paint('satchel_leather', 256, 256, 1.2, (g, w, h) => {
  g.fillStyle = '#fdf6ee'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 14, 34, 22, 60, ['#b0683a', '#ffffff', '#ffffff'], 0.17); const R = rng(6); g.lineCap = 'round'; g.filter = 'blur(1.2px)';
  for (let i = 0; i < 15; i++) { const x = R() * w, y = R() * h, a = R() * 1.2 - 0.6, l = 14 + R() * 26; for (const o of [-w, 0, w]) { g.strokeStyle = i % 3 ? 'rgba(150,80,40,0.17)' : 'rgba(255,255,255,0.7)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + o - l, y - a * l); g.quadraticCurveTo(x + o, y + 6, x + o + l, y + a * l); g.stroke(); } } g.filter = 'none';
});

// ---- the flap: a side view line [z, y] from the bag's back edge, up over the rail and forward to its hanging tip
const LINE = new THREE.CatmullRomCurve3([[-0.6, 0.86], [-0.615, 1.3], [-0.6, 1.8], [-0.57, 2.18], [-0.42, 2.44], [-0.16, 2.48], [0.1, 2.4], [0.235, 2.24], [0.28, 2.06]].map(([z, y]) => V3(0, y, z)), false, 'centripetal'); LINE.arcLengthDivisions = 300;
const LEN = LINE.getLength(), HW = 1.05, CR = 0.3;
const sagAt = (s, x) => -0.05 * sstep(1.55, LEN, s) * Math.cos(x / HW * Math.PI * 2) * 0.6; // the awning dips a little between its straps
// point on the flap: s metres along, x across, off metres to the outside
const flap = (s, x = 0, off = 0) => { const u = clamp(s / LEN), p = LINE.getPointAt(u), t = LINE.getTangentAt(u); return V3(x, p.y + t.z * off + sagAt(s, x), p.z - t.y * off); };
const tilt = (s) => { const t = LINE.getTangentAt(clamp(s / LEN)); return Math.atan2(t.z, t.y); }; // lean of the flap (rotation x that lays +y along it)
const strip = (s0, s1, x, w, th, off, rings) => tube(Array.from({ length: rings + 1 }, (_, i) => flap(mix(s0, s1, i / rings), x, off)), w, th, { seg: 8, rings, up: V3(0, 0, -1), square: 4 });

const turn = (p, seg = 8) => lathe(p, { seg, fillet: 0, cos: 0.2 }); // small turned things: few faces, soft shading
const flat = (a, b) => new THREE.PlaneGeometry(a, b).rotateX(-Math.PI / 2);
function buckle(m, mat, o, w = 0.13, h = 0.12) { // square brass frame with a pin
  m.add(extrude([[-w, -h], [w, -h], [w, h], [-w, h]], 0.05, { bevel: 0.016, round: 0.035, steps: 1, bseg: 1, holes: [[[-w + 0.05, -h + 0.05], [-w + 0.05, h - 0.05], [w - 0.05, h - 0.05], [w - 0.05, -h + 0.05]]] }), mat, { ...o, tone: K.brass });
}

export default {
  id: 'satchel_bench', label: 'Satchel Bench', family: 'Crafting', size: [2.6, 2.6, 1.4],
  build() {
    const m = new Model(), hide = M(0xffffff, { tex: leather() }), lit = M(0xffffff, { tex: leather(), glow: 0.13, emissive: 0x4aa8e0 }), wood = timber(), brass = M(0xffffff, { kind: 'metal', glow: 0.14, emissive: 0xb07818 }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.06 });
    const b = m.node('benchBody'), H = (g, tone, o = {}) => m.add(g, tone === K.lining || tone === K.pocket ? lit : hide, { in: b, tone, ...o }), W = (g, tone, o = {}) => m.add(g, wood, { in: b, tone, ...o }), T = (g, tone, o = {}) => m.add(g, toy, { in: b, tone, ...o }), B = (g, tone, o = {}) => m.add(g, brass, { in: b, tone, ...o });
    const dash = (p, r, l = 0.075, o = {}) => T(new THREE.PlaneGeometry(0.024, l), K.thread, { p, r, ao: false, ...o });

    // ---- the bag: plump leather body on turned feet
    H(loft([[0.1, 0.98, 0.42, 0, 5], [0.17, 1.09, 0.5, 0, 5], [0.4, 1.2, 0.575, 0, 4], [0.68, 1.16, 0.56, 0, 4.5], [0.88, 1.1, 0.53, 0, 5]], { seg: 22, rings: 6, capB: false }), K.hide, { shade: (x, y) => mix(0.92, 1.1, sstep(0.1, 0.7, y)) });
    const sq = (a, rx, rz, e = 4.6) => { const s = Math.sin(a), c = Math.cos(a), k = 1 / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e); return [s * k * rx, c * k * rz]; };
    const seam = (y, rx, rz, r, tone) => H(tube(Array.from({ length: 16 }, (_, i) => { const [x, z] = sq((i + 0.5) / 16 * TAU, rx, rz); return V3(x, y, z); }), r, r, { closed: true, seg: 5, rings: 16 }), tone);
    seam(0.165, 1.09, 0.5, 0.045, K.piping); seam(0.865, 1.12, 0.545, 0.06, K.hideD);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) W(turn([[0, 0], [0.1, 0], [0.13, 0.07], [0.09, 0.16]], 9), K.woodD, { p: [sx * 0.86, 0, sz * 0.34] });

    // front: two satchel straps with buckles, and three pockets
    for (const sx of [-1, 1]) {
      H(tube([[sx * 0.52, 0.86, 0.575], [sx * 0.52, 0.68, 0.605], [sx * 0.52, 0.42, 0.61], [sx * 0.52, 0.2, 0.555]], 0.085, 0.022, { seg: 8, rings: 5, up: V3(0, 0, 1), square: 4 }), K.hideD);
      buckle(m, brass, { in: b, p: [sx * 0.52, 0.55, 0.635] }); B(block(0.035, 0.15, 0.035, 0.012), K.brass, { p: [sx * 0.52, 0.49, 0.655] });
      const px = sx * 0.83; // small pockets
      H(warp(block(0.34, 0.36, 0.14, 0.05), (v) => { v.x *= 1 - 0.12 * v.y / 0.36; }), 0xffc27a, { p: [px, 0.24, 0.545], r: [0, sx * 0.12, 0] });
      H(tube([[px - 0.13, 0.598, 0.603 + sx * 0.018], [px + 0.13, 0.598, 0.603 - sx * 0.018]], 0.034, 0.034, { seg: 6, rings: 1 }), K.piping);
    }
    H(warp(block(0.66, 0.42, 0.18, 0.06), (v) => { v.z += 0.03 * Math.cos(v.x * 4) * (v.z > 0 ? 1 : 0); }), 0xffc27a, { p: [0, 0.22, 0.55] });
    H(extrude([[-0.36, 0.2, 0.05], [-0.36, 0.04, 0.12], [-0.14, -0.13, 0.12], [0.14, -0.13, 0.12], [0.36, 0.04, 0.12], [0.36, 0.2, 0.05]], 0.075, { bevel: 0.025, steps: 2, bseg: 1 }), K.lining, { p: [0, 0.52, 0.665], r: [-0.07, 0, 0], shade: 1.08 });
    T(extrude(heartPts(0.2, 14), 0.07, { bevel: 0.025, bseg: 1 }), K.rose, { p: [0, 0.47, 0.715], r: [-0.07, 0, 0] });
    for (const [x, y, a] of [[-0.305, 0.63, 0], [-0.3, 0.54, 0.25], [-0.225, 0.465, 0.85], [-0.125, 0.41, 1.15], [0.125, 0.41, -1.15], [0.225, 0.465, -0.85], [0.3, 0.54, -0.25], [0.305, 0.63, 0]]) dash([x, y, 0.708 + (y - 0.52) * -0.07], [0, 0, a], 0.07);
    // things that live in the small pockets: a folding rule and a roll of paper
    W(block(0.09, 0.3, 0.035, 0.012), 0xffd24a, { p: [-0.89, 0.46, 0.585], r: [0, -0.1, 0.12] }); T(turn([[0, 0], [0.06, 0], [0.06, 0.3], [0.03, 0.3], [0.03, 0.27]], 9), K.cream, { p: [0.82, 0.47, 0.57], r: [0, 0, -0.14] });

    // ---- worktop: four thick worn boards and two end cleats
    for (let i = 0; i < 4; i++) { const g = block(0.3, 2.3, 0.16, 0.035); shiftUV(g, i * 0.37, i * 0.7); g.translate(0, -1.15, 0); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2); W(g, [0xffd07c, 0xffdf9c, 0xffc870, 0xffd88c][i], { p: [0, TOP - 0.08, -0.45 + i * 0.3], ao: true }); }
    for (const sx of [-1, 1]) { W(block(0.2, 0.19, 1.26, 0.045), K.woodD, { p: [sx * 1.2, TOP - 0.18, 0] }); for (const z of [-0.4, 0.4]) B(ball(0.035, 6, 3, 1, 0.6, 1), K.brass, { p: [sx * 1.2, TOP + 0.01, z] }); }

    // ---- posts and rail that hold the flap up
    for (const sx of [-1, 1]) { W(turn([[0.085, 0], [0.085, 0.1], [0.06, 0.16], [0.062, 0.9], [0.055, 1.25], [0.085, 1.3], [0.085, 1.36], [0.05, 1.4], [0.04, 1.42]], 7), K.woodD, { p: [sx * 1.14, TOP, -0.4] }); }
    for (const sx of [-1, 1]) B(ball(0.09, 9, 6), K.brass, { p: [sx * 1.14, 2.52, -0.4] });
    W(tube([[-1.14, 2.33, -0.4], [0, 2.33, -0.4], [1.14, 2.33, -0.4]], 0.045, 0.045, { seg: 7, rings: 2 }), K.woodD);

    // ---- the flap
    // rows sit closer together round the corners of the tip, where the outline turns
    const skin = (s0, s1, inset, off, th, n) => { const rows = []; for (let i = 0; i <= n; i++) rows.push(mix(s0, s1 - CR, i / n)); for (const a of [0.35, 0.65, 0.88, 1]) rows.push(s1 - CR + CR * Math.sin(a * Math.PI / 2));
      return skinGrid(12, rows.length - 1, (u, v) => { const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU, x = Math.cos(a), y = Math.sin(a), k = 1 / Math.pow(x ** 6 + y ** 6, 1 / 6), e = s1 - q, w = HW - inset - (e < CR ? CR - Math.sqrt(Math.max(0, CR * CR - (CR - e) ** 2)) : 0) * 0.92; return flap(q, x * k * w, off + y * k * th); }, { capA: true, capB: true }); };
    H(skin(0, LEN - 0.005, 0, 0, 0.045, 11), K.hide, { shade: (x, y) => mix(0.95, 1.1, sstep(1, 2.3, y)) });
    H(skin(0.2, LEN - 0.075, 0.075, -0.035, 0.03, 10), K.lining, { shade: 1.12 });
    for (const sx of [-1, 1]) for (let s = 0.34; s < LEN - 0.4; s += 0.24) { const p = flap(s, sx * (HW - 0.115), -0.07); dash([p.x, p.y, p.z], [tilt(s), 0, 0]); }
    for (let i = -3; i <= 3; i++) { const p = flap(LEN - 0.125, i * 0.19, -0.07); dash([p.x, p.y + 0.0, p.z], [tilt(LEN - 0.12), 0, 0, 'YXZ'], 0.02, { s: [4.2, 1, 1] }); }
    // two long straps over the outside, with buckles, and their loose ends swinging at the front
    for (const sx of [-1, 1]) {
      H(strip(0.1, LEN - 0.1, sx * 0.52, 0.09, 0.024, 0.055, 10), K.hideD);
      const s = LEN - 0.2, p = flap(s, sx * 0.52, 0.1); buckle(m, brass, { in: b, p: [p.x, p.y, p.z], r: [tilt(s), 0, 0] }, 0.14, 0.125);
      const q = flap(LEN - 0.1, sx * 0.52, 0.055), n = m.node(sx < 0 ? 'strapL' : 'strapR', [q.x, q.y, q.z], b);
      m.add(tube([[0, 0.03, 0], [0, -0.08, 0.02], [0, -0.2, 0.012], [0, -0.3, 0]], (v) => 0.088 * (v > 0.8 ? 1 - (v - 0.8) * 2.6 : 1), 0.024, { seg: 8, rings: 6, up: V3(0, 0, 1), square: 4 }), hide, { in: n, tone: K.hideD });
      for (const y of [-0.1, -0.19]) m.add(ball(0.022, 5, 3, 1, 1, 0.5), brass, { in: n, tone: K.brass, p: [0, y, 0.04] });
    }
    H(tube([[-1.02, 0.905, -0.655], [1.02, 0.905, -0.655]], 0.05, 0.026, { seg: 8, rings: 1, up: V3(0, 0, -1), square: 4 }), K.hideD); // the seam where the flap joins the bag
    // back: a big sewn heart patch
    { const s = 0.95, p = flap(s, 0, 0.055); H(extrude(circlePts(0.3, 14), 0.05, { bevel: 0.02, bseg: 1 }), K.lining, { p: [0, p.y, p.z], r: [tilt(s), 0, 0] }); T(extrude(heartPts(0.34, 16), 0.07, { bevel: 0.028, bseg: 1 }).rotateY(Math.PI), K.rose, { p: [0, p.y, p.z - 0.035], r: [tilt(s), 0, 0] }); }

    // ---- inside of the flap: a tool strap above, stitched pockets below
    const zf = -0.5; // face of the lining
    // three deep pockets
    for (const [x, w, tone] of [[-0.6, 0.56, K.pocket], [0, 0.56, K.hide], [0.6, 0.56, K.pocket]]) {
      H(warp(block(w, 0.42, 0.24, 0.06), (v) => { v.z += v.z > 0 ? 0.03 * v.y / 0.42 : 0; }), tone, { p: [x, TOP + 0.02, zf + 0.06] });
      H(tube([[x - w / 2 + 0.01, TOP + 0.44, zf + 0.185], [x, TOP + 0.43, zf + 0.205], [x + w / 2 - 0.01, TOP + 0.44, zf + 0.185]], 0.03, 0.03, { seg: 6, rings: 5 }), K.piping);
      for (let i = -2; i <= 2; i++) dash([x + i * 0.095, TOP + 0.36, zf + 0.213], [0, 0, Math.PI / 2], 0.055);
    }
    // cloth rolls
    for (const [x, z, h, c, r, t] of [[-0.75, 0.045, 0.48, K.rose, 0.085, 0.12], [-0.57, 0.08, 0.6, K.cream, 0.095, 0], [-0.41, 0.05, 0.42, K.mint, 0.08, -0.14]]) { T(turn([[0, 0], [r, 0], [r * 1.05, h - 0.02], [r * 0.9, h], [r * 0.6, h], [r * 0.52, h - 0.025], [r * 0.3, h - 0.025], [r * 0.24, h], [0, h]], 8), c, { p: [x, TOP + 0.24, zf + z], r: [0, 0, t], ao: false, shade: 1.3 }); }
    // jars of goo and stardust, with cork stoppers, and a brush
    const jar = (x, c, k) => { T(turn([[0.08, 0], [0.12, 0.05], [0.125, 0.2 * k], [0.08, 0.28 * k], [0.08, 0.31 * k]], 10), c, { p: [x, TOP + 0.3, zf + 0.09], shade: (_, y) => 1.15 + y * 0.9, ao: false }); W(turn([[0.085, 0], [0.1, 0.03], [0.085, 0.1], [0, 0.11]], 9), K.woodD, { p: [x, TOP + 0.3 + 0.29 * k, zf + 0.09], ao: false }); };
    jar(-0.135, 0x9be84a, 1.15); jar(0.12, 0xc48bff, 0.85);
    // scissors, handles up, a long feather and a stick of wood
    for (const q of [-1, 1]) { T(ring(0, 0.075, 0.1, 0.028, 0.028, { n: 8, seg: 5, rings: 10 }).rotateX(Math.PI / 2), K.rose, { p: [0.47 + q * 0.078, 1.72, zf + 0.12], r: [0, 0, -q * 0.3], ao: false }); T(block(0.055, 0.36, 0.03, 0.012), K.steel, { p: [0.47 - q * 0.05, 1.3, zf + 0.1 + q * 0.015], r: [0, 0, -q * 0.22] }); }
    B(ball(0.035, 7, 4, 1, 1, 0.7), K.brass, { p: [0.47, 1.56, zf + 0.135] });
    T(loft([[0, 0.015, 0.015], [0.2, 0.085, 0.022], [0.42, 0.1, 0.022], [0.6, 0.035, 0.012], [0.65, 0.004, 0.004]], { seg: 8, rings: 7 }), 0x4fb4ff, { p: [0.71, TOP + 0.28, zf + 0.1], r: [0.08, 0, -0.1], ao: false });

    // ---- on the worktop: a tiny satchel, half made
    const q = [-0.12, TOP, 0.2];
    T(warp(new THREE.BoxGeometry(1, 0.014, 0.62, 6, 1, 4).translate(0, 0.007, 0), (v) => { const c = sstep(0.36, 0.5, v.x) * sstep(0.1, 0.31, v.z); v.y += c * 0.09; }), K.cream, { p: [q[0], TOP, q[2]], r: [0, 0.07, 0] }); // pattern paper
    H(extrude([[-0.2, -0.16, 0.06], [0.2, -0.16, 0.06], [0.23, 0.12, 0.04], [-0.23, 0.12, 0.04]], 0.05, { bevel: 0.018, bseg: 1 }), K.hide, { p: [-0.32, TOP + 0.04, 0.24], r: [-Math.PI / 2, 0.12, 0, 'YXZ'], shade: 1.05 });
    for (let i = 0; i < 9; i++) { const x = i < 3 ? -0.155 : i > 5 ? 0.155 : -0.09 + (i - 3) * 0.09, z = i < 3 ? 0.0 + i * 0.075 : i > 5 ? 0.0 + (8 - i) * 0.075 : 0.125, a = i >= 3 && i <= 5 ? Math.PI / 2 : 0; T(flat(0.022, 0.05), K.thread, { p: [-0.32 + x + z * 0.12, TOP + 0.07, 0.24 + z - 0.03 - x * 0.12], r: [0, a + 0.12, 0], ao: false }); }
    H(extrude([[-0.19, 0.12, 0.03], [-0.19, 0, 0.08], [-0.08, -0.12, 0.06], [0.08, -0.12, 0.06], [0.19, 0, 0.08], [0.19, 0.12, 0.03]], 0.045, { bevel: 0.016, bseg: 1 }), K.pocket, { p: [0.12, TOP + 0.036, 0.22], r: [-Math.PI / 2, -0.25, 0] });
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.05 + i / 6 * 0.9); T(flat(0.055, 0.02), K.blue, { p: [0.12 + Math.cos(a) * 0.27, TOP + 0.017, 0.2 + Math.sin(a) * 0.2], r: [0, Math.PI / 2 - a, 0], ao: false }); }
    // spool with its thread running to the stitches
    W(turn([[0, 0], [0.1, 0], [0.1, 0.035], [0.05, 0.05], [0.05, 0.19], [0.1, 0.205], [0.1, 0.24], [0.03, 0.24], [0.03, 0.22]], 9), K.wood, { p: [-0.92, TOP, 0.16] }); T(turn([[0.05, 0], [0.09, 0.02], [0.095, 0.07], [0.09, 0.13], [0.05, 0.15]], 9), K.rose, { p: [-0.92, TOP + 0.045, 0.16] });
    T(tube([[-0.85, TOP + 0.1, 0.22], [-0.76, TOP + 0.02, 0.38], [-0.62, TOP + 0.02, 0.42], [-0.5, TOP + 0.075, 0.3]], 0.011, 0.011, { seg: 3, rings: 8 }), K.rose, { ao: false });
    // vise clamped to the front right corner
    { const x = 0.86, z = 0.44; T(block(0.34, 0.1, 0.36, 0.035), K.blue, { p: [x, TOP, z - 0.02] }); T(block(0.36, 0.27, 0.13, 0.045), K.blue, { p: [x, TOP + 0.07, z - 0.12] }); T(block(0.36, 0.27, 0.12, 0.045), K.blue, { p: [x, TOP + 0.07, z + 0.12] });
      T(block(0.3, 0.1, 0.05, 0.015), K.steel, { p: [x, TOP + 0.23, z - 0.05] }); T(block(0.3, 0.1, 0.05, 0.015), K.steel, { p: [x, TOP + 0.23, z + 0.065] }); W(block(0.13, 0.36, 0.06, 0.02), K.wood, { p: [x, TOP + 0.13, z + 0.008], r: [0, 0, 0.08] });
      const v = m.node('benchVise', [x, TOP + 0.17, z + 0.18], b); m.add(turn([[0, 0], [0.04, 0], [0.04, 0.05], [0.06, 0.06], [0.06, 0.12], [0, 0.13]], 9).rotateX(Math.PI / 2), toy, { in: v, tone: K.steel }); m.add(tube([[-0.14, 0, 0.09], [0.14, 0, 0.09]], 0.018, 0.018, { seg: 6, rings: 1 }), toy, { in: v, tone: K.steel }); for (const s of [-1, 1]) m.add(ball(0.036, 7, 5), toy, { in: v, tone: K.rose, p: [s * 0.14, 0, 0.09] }); }
    // hammer: lies beside the work, taps when something is made
    const ham = m.node('benchHammer', HAM, b, [0, HAMY, 0]); ham.rotation.order = 'YZX';
    m.add(turn([[0, 0], [0.036, 0.01], [0.042, 0.12], [0.026, 0.26], [0.03, 0.46]], 8).rotateZ(-Math.PI / 2), wood, { in: ham, tone: K.woodD }); m.add(turn([[0, 0], [0.06, 0], [0.07, 0.03], [0.05, 0.08], [0.05, 0.17], [0.075, 0.2], [0.075, 0.27], [0, 0.275]], 9).rotateX(Math.PI / 2).translate(0.44, 0, -0.14), toy, { in: ham, tone: K.rose });
    // firefly jar hanging from the awning
    { const p = flap(2.0, 0.8, -0.05); const l = m.node('benchLamp', [0.8, p.y - 0.3, p.z + 0.04], b); m.add(tube([[0, 0.31, -0.04], [0, 0, 0]], 0.012, 0.012, { seg: 5, rings: 1, up: V3(1, 0, 0) }), hide, { in: l, tone: K.piping });
      m.add(turn([[0.09, 0], [0.09, 0.05], [0.03, 0.09], [0, 0.09]], 9), brass, { in: l, tone: K.brass, p: [0, -0.07, 0] }); m.add(lathe([[0, 0], [0.1, 0.01, 0.05], [0.13, 0.13, 0.07], [0.08, 0.215]], { seg: 14, steps: 2 }), M(0xffe884, { kind: 'glow' }), { in: l, p: [0, -0.28, 0], ao: false, shade: (x, y) => 0.88 + y * 0.6, shadow: false }); }

    // ---- shoulder strap: hooked to both sides of the bag's right end, flopped onto the grass
    for (const z of [-0.3, 0.3]) B(ring(0, 0.085, 0.07, 0.022, 0.022, { n: 8, seg: 5, rings: 10 }).rotateX(Math.PI / 2).rotateY(Math.PI / 2), K.brass, { p: [1.19, 0.72, z] });
    H(tube([[1.2, 0.68, 0.3], [1.24, 0.45, 0.33], [1.24, 0.2, 0.34], [1.29, 0.09, 0.2], [1.31, 0.07, 0], [1.29, 0.09, -0.2], [1.24, 0.2, -0.34], [1.24, 0.45, -0.33], [1.2, 0.68, -0.3]], 0.065, 0.02, { seg: 8, rings: 13, up: V3(1, 0, 0), square: 4 }), K.hideD);
    return m.done();
  },
  animate(g, t, { state } = {}) {
    const N = (n) => g.getObjectByName(n), busy = state === 'making';
    for (const [n, p] of [['strapL', 0], ['strapR', 0.9]]) { const o = N(n); if (o) { o.rotation.x = Math.sin(t * 1.7 + p) * 0.1; o.rotation.z = Math.sin(t * 1.1 + p) * 0.03; } }
    const l = N('benchLamp'); if (l) { l.rotation.z = Math.sin(t * 1.3) * 0.08; l.scale.setScalar(1 + Math.sin(t * 3) * 0.03); }
    const h = N('benchHammer'), b = N('benchBody'), v = N('benchVise'); if (!h || !busy) return;
    // three good taps on the leather, then the hammer lies down again. 3 seconds
    const s = t % 3, up = sstep(0.1, 0.45, s) * (1 - sstep(2.05, 2.4, s)), q = (s - 0.5) / 0.5, k = q > 0 && q < 3 ? q % 1 : 0, lift = q > 0 && q < 3 ? Math.sin(Math.PI * Math.min(1, Math.pow(k, 0.75))) : 0;
    const hit = q > 1 && q < 4 ? Math.exp(-(q % 1) * 9) : 0;
    h.position.set(HAM[0], HAM[1] + 0.13 * up, HAM[2]); h.rotation.set(up * Math.PI / 2, HAMY + 0.45 * up, up * 0.05 + lift * 0.95);
    b.scale.set(1 + hit * 0.008, 1 - hit * 0.018, 1 + hit * 0.008); v.rotation.z = sstep(2.3, 2.9, s) * Math.PI;
  },
  variants: [{ label: 'Making something', opts: { state: 'making' } }],
  hitbox: [
    { type: 'box', size: [2.34, 0.88, 1.16], pos: [0, 0, 0], note: 'the bag' },
    { type: 'box', size: [2.6, 0.19, 1.3], pos: [0, 0.87, 0], note: 'the worktop, stand on it' },
    { type: 'box', size: [2.36, 1.42, 0.3], pos: [0, 1.06, -0.52], note: 'the back board, its pockets and posts' },
    { type: 'box', size: [2.1, 0.4, 0.8], pos: [0, 2.07, -0.12], note: 'the awning' },
    { type: 'box', size: [0.36, 0.34, 0.4], pos: [0.86, 1.06, 0.44], note: 'the vise' },
  ],
  notes: 'A giant leather satchel, opened up and used as a workshop. Its flap is thrown over a rail to make the back wall and a little awning with two buckled straps, and the pockets inside hold cloth, jars, scissors and a feather. On the worktop lies a tiny satchel, half sewn. When you make something the hammer taps it by itself; the straps and the firefly lamp always sway a little. The bag, worktop, back wall and awning are solid. The shoulder strap on the grass is soft, so you walk through it.',
};
