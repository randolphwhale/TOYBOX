// Garage Bay: a toy workshop under a striped barrel roof. Moving nodes keep the old names, so systems/garage.js still finds them:
// 'gaDoor' (holds gaDoor0..4, bottom to top), 'gaTable' (turntable), 'gaRing' (its ring of lamps), 'gaSign' (wrench), 'gaBeacon' (spins during a tune-up).
import { Model, M, paint, THREE, TAU, mix, sstep, gearPts, lathe, ball, extrude, circlePts, cyl, warp, metreUV } from '../worldkit.js';
import { profile, roofSheet, block, board, bar, wood, toy } from './_workshop.js';

const CORAL = 0xff4f35, CREAM = 0xfff4d8, BLUE = 0xa6dcff, BLUE_D = 0x5c93d8, HONEY = 0xf2b765, HONEY_D = 0xc98544, BUTTER = 0xffd95e, RUBBER = 0x4a4c70, SILVER = 0xdbe5f2, MINT = 0x7fdcb0;
const F = 0.08, LINTEL = 4.1, ZD = 2.78, NS = 5, SH = (LINTEL - F) / NS; // floor top, door height, door plane, door sections
// the roof line: a round barrel that turns down into a hanging valance at each side
const R = 5.31, TOP = 5.3, arcY = (x) => TOP - R + Math.sqrt(R * R - x * x);
const ROOF = (() => { const o = []; for (let i = -8; i <= 8; i++) { const x = i / 8 * 3.18; o.push([x, arcY(x)]); } return [[-3.42, 3.74], [-3.42, 3.98], [-3.36, 4.13], ...o, [3.36, 4.13], [3.42, 3.98], [3.42, 3.74]]; })();

// double ended spanner lying along x, or a ring spanner standing along y
function spanner(L, r, sw, { ring = false, n = 6 } = {}) {
  const jaw = (s) => { const c = L / 2 - r, a0 = Math.asin(sw / r), o = [], open = 0.5; for (let i = 0; i <= n; i++) { const a = mix(Math.PI - a0, open, i / n); o.push([c + Math.cos(-a) * r, Math.sin(-a) * r, i === n ? r * 0.12 : 0]); }
    const nw = Math.sin(open) * r; o.push([c + r * 0.12, -nw * 0.86, r * 0.14], [c - r * 0.12, 0, r * 0.2], [c + r * 0.12, nw * 0.86, r * 0.14]); for (let i = 0; i <= n; i++) { const a = mix(open, Math.PI - a0, i / n); o.push([c + Math.cos(a) * r, Math.sin(a) * r, i === 0 ? r * 0.12 : 0]); } return s > 0 ? o : o.map(([x, y, q]) => [-x, -y, q]); };
  if (!ring) return [[...jaw(1), ...jaw(-1)], []];
  const c = L / 2 - r * 0.9, rr = r * 0.9, a0 = Math.asin(sw / rr);
  const loop = []; for (let i = 0; i <= 6; i++) { const a = mix(a0, TAU - a0, i / 6); loop.push([-c + Math.cos(a) * rr, Math.sin(a) * rr, 0]); }
  return [[...jaw(1), ...loop], [circlePts(rr * 0.52, 6, -c, 0)]];
}
// fat toy tyre, axis up, centred on its middle; hub separately
const T1 = (pts, seg, cos = 0.1) => lathe(pts, { seg, fillet: 0, cos });
const tyre = (r, w, seg = 14) => T1([[r * 0.72, -w / 2], [r * 0.93, -w * 0.45], [r, -w * 0.2], [r, w * 0.2], [r * 0.93, w * 0.45], [r * 0.72, w / 2], [r * 0.6, w * 0.4]], seg);
const whitewall = (r, w, seg = 14) => T1([[r * 0.8, w * 0.46], [r * 0.79, w * 0.56], [r * 0.69, w * 0.57], [r * 0.66, w * 0.48]], seg);
const hub = (r, w, seg = 12) => T1([[r * 0.62, 0], [r * 0.62, w * 0.42], [r * 0.48, w * 0.44], [r * 0.4, w * 0.28], [r * 0.24, w * 0.32], [r * 0.2, w * 0.52], [0, w * 0.56]], seg, 0.6);
const peg = (r0, r1, h, seg = 8) => T1([[0, 0], [r0, 0], [r1, h], [0, h]], seg, 0.5);
function wheel(m, mat, r, w, tone, q) { m.add(tyre(r, w), mat, { ...q, tone: RUBBER, shade: 1.15 }); m.add(whitewall(r, w), mat, { ...q, tone: CREAM }); m.add(hub(r, w), mat, { ...q, tone }); }
function tin(m, mat, p, c, a) {
  const r = 0.28, h = 0.46; m.add(T1([[r, 0], [r, 0.07], [r * 0.93, 0.08], [r * 0.93, h - 0.08], [r, h - 0.07], [r, h], [r * 0.84, h], [r * 0.82, h - 0.05]], 10, 0.7), mat, { p, tone: SILVER });
  m.add(peg(r * 0.84, r * 0.84, h - 0.045, 10), mat, { p, tone: c, ao: false, shade: 1.1 }); m.add(T1([[r * 0.98, 0.12], [r * 0.98, h - 0.12]], 10), mat, { p, tone: c });
  m.add(ball(1, 6, 5, 0.08, 0.11, 0.04), mat, { p: [p[0] + Math.sin(a) * r, p[1] + h - 0.1, p[2] + Math.cos(a) * r], r: [0, a, 0], tone: c, ao: false }); // the drip that got away
}
// curved arrow on the turntable
function turnArrow(r, w, a0, a1) { const o = [], n = 7, P = (q, a) => [Math.cos(a) * q, Math.sin(a) * q]; for (let i = 0; i <= n; i++) o.push([...P(r + w / 2, mix(a0, a1, i / n)), 0]); o.push([...P(r + w * 1.15, a1), 0.03], [...P(r, a1 + 0.34), 0.05], [...P(r - w * 1.15, a1), 0.03]); for (let i = n; i >= 0; i--) o.push([...P(r - w / 2, mix(a0, a1, i / n)), 0]); return extrude(o, 0.03, { bevel: 0, steps: 1 }).rotateX(-Math.PI / 2); }

// painted boards, 4.2 m tall: soft grooves, a little shade under the eaves and above the skirting
const siding = () => M(0xffffff, { kind: 'gloss', tex: paint('garage_siding', 128, 256, [1.24, 4.2], (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) { const x = i * 64; g.fillStyle = 'rgba(40,80,150,0.3)'; g.fillRect(x, 0, 4, h); g.fillStyle = 'rgba(40,80,150,0.1)'; g.fillRect(x + 4, 0, 4, h); g.fillStyle = i ? 'rgba(255,255,255,0.5)' : 'rgba(70,120,200,0.07)'; g.fillRect(x + 8, 0, 56, h); }
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(40,70,150,0.34)'); q.addColorStop(0.16, 'rgba(40,70,150,0)'); q.addColorStop(0.72, 'rgba(40,70,150,0)'); q.addColorStop(0.88, 'rgba(40,70,150,0.22)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }) });
const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
const glassDisc = (r) => new THREE.CircleGeometry(r, 20);
const ringFrame = (r, w, d) => lathe([[r - w * 0.5, -d / 2 - 0.05], [r + w * 0.6, -d / 2 - 0.05], [r + w * 0.6, d / 2 + 0.05], [r - w * 0.5, d / 2 + 0.05], [r - w * 0.5, -d / 2 - 0.05]], { seg: 20, fillet: 0, cos: 0.1 }).rotateX(Math.PI / 2);
function skylight(pr, a, b, zs) { const g = new THREE.PlaneGeometry(1, 1, 8, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const q = pr.at(mix(a, b, P.getX(i) + 0.5), 0.02); P.setXYZ(i, q[0], q[1], -P.getY(i) * 2 * zs); } g.computeVertexNormals(); return g; }
// doorstep: a wedge from the floor down to the grass
function step(w, z0, z1, h) { const a = w / 2, g = new THREE.BufferGeometry(), A = [-a, h, z0], B = [a, h, z0], D = [a, h, z0 + 0.12], E = [-a, h, z0 + 0.12], G = [-a, 0.004, z1], H = [a, 0.004, z1], I = [-a, 0, z0], J = [a, 0, z0]; g.setAttribute('position', new THREE.Float32BufferAttribute([E, D, B, E, B, A, G, H, D, G, D, E, G, E, A, G, A, I, H, J, B, H, B, D].flat(), 3)); g.computeVertexNormals(); return metreUV(g); }
// one door section: two bowed slats; the lowest one wears a coral bumper with a pull handle
function slats(m, node, mat, i) {
  const prof = []; for (let k = 0; k < 2; k++) for (const [f, z] of [[0.02, 0.02], [0.14, 0.075], [0.5, 0.1], [0.86, 0.075], [0.98, 0.02]]) prof.push([z, (k + f) * SH / 2]);
  const pts = [...prof, ...prof.map(([z, y]) => [-z * 0.5, y]).reverse()].map(([z, y]) => [z, y, 0]);
  m.add(extrude(pts, 5.66, { bevel: 0, steps: 1 }).rotateY(-Math.PI / 2), mat, { in: node, tone: i % 2 ? CREAM : 0xffe08a, shade: 1.1, ao: false });
  if (!i) { m.add(block(5.66, 0.2, 0.26, 0.06), mat, { in: node, tone: CORAL }); m.add(bar([[-0.45, 0.3, 0.1], [-0.4, 0.3, 0.2], [0.4, 0.3, 0.2], [0.45, 0.3, 0.1]], 0.05, 0.05, [0, 1, 0]), mat, { in: node, tone: BLUE_D }); }
}
// k: 0 shut, 1 open. Each section slides up; whatever reaches the drum is wound on, so only that slat gets shorter.
function pose(g, k) { const lift = k * (LINTEL - F - 0.12); for (let i = 0; i < NS; i++) { const d = g.getObjectByName('gaDoor' + i), y = F + i * SH + lift, f = clampY((LINTEL + 0.12 - y) / SH); d.position.y = y - LINTEL; d.scale.y = f; d.visible = f > 0.02; } }
const clampY = (x) => Math.max(0.001, Math.min(1, x));

const open = (opts, t) => { // 1 = rolled right up
  if (opts.door === 'open') return 1; if (opts.door === 'shut') return 0;
  const q = t % 11; if (q < 5) return 1; if (q < 6.6) { const k = (q - 5) / 1.6; return 1 - (k < 0.86 ? (k / 0.86) ** 1.7 : 1 - 0.035 * Math.sin((k - 0.86) / 0.14 * Math.PI)); } if (q < 8.6) return 0; return sstep(8.6, 10.4, q); };

export default {
  id: 'garage_bay', label: 'Garage Bay', family: 'Racing', size: [7, 5.4, 7],
  build(opts = {}) {
    const m = new Model(), ty = toy(), wd = wood(), pr = profile(ROOF), dock = opts.floor === false, glow = M(0xffffff, { kind: 'glow' }), GLASS = M(0xd8f2ff, { kind: 'glass', opacity: 0.2, side: THREE.DoubleSide });
    // ---- striped barrel roof: eight puffy hoops, the four in the middle cut open for a skylight
    const N = 8, zw = 6.7 / N, cut0 = pr.sAt(-1.72), cut1 = pr.sAt(1.72);
    for (let i = 0; i < N; i++) {
      const z0 = -3.35 + i * zw + 0.004, z1 = z0 + zw - 0.008, dome = (z) => Math.sqrt(Math.max(0, 1 - ((z - z0) / (z1 - z0) * 2 - 1) ** 2)), hang = (z) => 0.3 * dome(z), puff = (z) => 0.055 * dome(z), tone = i % 2 ? CREAM : CORAL, o = { z0, z1, th: 0.13, puff, nz: 4 };
      const E = 0.26;
      if (i >= 2 && i <= 5) { m.add(roofSheet(pr, { ...o, rings: 5, s0: (z) => E - hang(z), s1: () => cut0 }), ty, { tone }); m.add(roofSheet(pr, { ...o, rings: 5, s0: () => cut1, s1: (z) => pr.L - E + hang(z) }), ty, { tone }); }
      else m.add(roofSheet(pr, { ...o, rings: 12, s0: (z) => E - hang(z), s1: (z) => pr.L - E + hang(z) }), ty, { tone });
    }
    // skylight: a honey frame that follows the barrel, one cross of glazing bars, curved glass
    const zs = 1.675, arcAt = (z, off, n = 6, x = 1.72) => Array.from({ length: n + 1 }, (_, i) => { const q = pr.at(mix(cut0, cut1, i / n) + (x - 1.72) * (i / n * 2 - 1), off); return [q[0], q[1], z]; });
    for (const s of [-1, 1]) { m.add(bar(arcAt(s * zs, 0.03, 6, 1.8), 0.13, 0.1), wd, { tone: HONEY }); const q = pr.at(s < 0 ? cut0 : cut1, 0.03); m.add(bar([[q[0], q[1], -zs], [q[0], q[1], zs]], 0.1, 0.13, [q[3], -q[2], 0]), wd, { tone: HONEY }); }
    m.add(bar(arcAt(0, 0.03), 0.05, 0.07), wd, { tone: HONEY }); { const q = pr.at(pr.L / 2, 0.03); m.add(bar([[0, q[1], -zs], [0, q[1], zs]], 0.06, 0.055, [0, 1, 0]), wd, { tone: HONEY }); }
    m.add(skylight(pr, cut0, cut1, zs), GLASS, { shadow: false, ao: false });
    // ---- side walls: powder blue, one round "wheel" window each, a fat skirting in deeper blue
    for (const s of [-1, 1]) {
      m.add(extrude([[-3.18, dock ? 0.02 : 0], [3.0, dock ? 0.02 : 0], [3.0, 4.14], [-3.18, 4.14]], 0.22, { bevel: 0, steps: 1, holes: [circlePts(0.84, 16, 0, 2.3)] }).rotateY(Math.PI / 2), siding(), { p: [s * 3.07, 0, 0], tone: BLUE, ao: false, shade: 1.12 });
      m.add(ringFrame(0.84, 0.13, 0.2), ty, { p: [s * 3.07, 2.3, 0], r: [0, Math.PI / 2, 0], tone: CREAM });
      m.add(peg(0.17, 0.17, 0.24, 10).translate(0, -0.12, 0), ty, { p: [s * 3.07, 2.3, 0], r: [0, 0, Math.PI / 2], tone: CORAL });
      for (let i = 0; i < 3; i++) m.add(block(0.1, 1.72, 0.1, 0.025).translate(0, -0.86, 0), ty, { p: [s * 3.07, 2.3, 0], r: [i * Math.PI / 3, 0, 0], tone: CREAM });
      m.add(glassDisc(0.82), GLASS, { p: [s * 3.07, 2.3, 0], r: [0, Math.PI / 2, 0], shadow: false, ao: false });
      m.add(block(0.34, 0.62, 6.1, 0.07), ty, { p: [s * 3.09, 0, -0.1], tone: BLUE_D, shade: 1.08 }); m.add(block(0.3, 0.13, 6.05, 0.05), ty, { p: [s * 3.08, 3.72, -0.1], tone: CREAM });
      m.add(block(0.29, 0.12, 6.05, 0.05), ty, { p: [s * 3.08, 0.58, -0.1], tone: CREAM });
      // front pillars: swelling at the foot like toy skittles, clear opening 5.64 m
      m.add(T1([[0.31, 0], [0.32, 0.17], [0.23, 0.27], [0.26, 0.8], [0.205, 2.3], [0.19, 3.74], [0.28, 3.83], [0.28, 4.0], [0.2, 4.08]], 12, 0.45), ty, { p: [s * 3.12, 0, 3.12], tone: CREAM, shade: 1.12 });
      for (const y of [0.98, 1.5]) m.add(T1([[0.2, y], [0.285, y + 0.03], [0.275, y + 0.27], [0.19, y + 0.3]], 12, 0.45), ty, { p: [s * 3.12, 0, 3.12], tone: CORAL });
    }
    // ---- back wall and front gable follow the barrel
    const arch = (hw, y0, off, n = 14) => { const o = [[-hw, y0, 0.03], [hw, y0, 0.03]]; for (let i = 0; i <= n; i++) { const x = mix(hw, -hw, i / n); o.push([x, arcY(x) + off, 0]); } return o; };
    m.add(extrude(arch(3.14, 0, -0.03), 0.22, { bevel: 0, steps: 1 }), siding(), { p: [0, 0, -3.09], tone: BLUE, ao: false, shade: 1.25 });
    m.add(block(6.3, 0.62, 0.34, 0.07), ty, { p: [0, 0, -3.1], tone: BLUE_D, shade: 1.08 }); m.add(block(6.25, 0.12, 0.29, 0.05), ty, { p: [0, 0.58, -3.09], tone: CREAM });
    m.add(extrude(arch(3.0, LINTEL, -0.03, 16), 0.2, { bevel: 0, steps: 1 }), ty, { p: [0, 0, 3.08], tone: BLUE_D, shade: 1.15, ao: false });
    m.add(block(5.9, 0.17, 0.3, 0.05), ty, { p: [0, LINTEL, 3.1], tone: CREAM });
    // marquee bulbs round the front arch
    m.add(bar(Array.from({ length: 11 }, (_, i) => { const x = mix(-3.1, 3.1, i / 10); return [x, arcY(x) - 0.13, 3.23]; }), 0.085, 0.07), ty, { tone: CREAM });
    for (let i = 0; i < 9; i++) { const a = mix(-0.54, 0.54, i / 8), x = Math.sin(a) * (R - 0.13); m.add(T1([[0.085, 0], [0.06, 0.05], [0, 0.07]], 7).rotateX(Math.PI / 2), glow, { p: [x, arcY(x) - 0.12, 3.285], tone: 0xffeaa0, ao: false }); }
    m.add(bar(Array.from({ length: 11 }, (_, i) => { const x = mix(-3.1, 3.1, i / 10); return [x, arcY(x) - 0.13, -3.23]; }), 0.07, 0.05), ty, { tone: CREAM });
    // spare wheel on the back, so the garden side is worth seeing
    wheel(m, ty, 0.82, 0.32, CORAL, { p: [0, 2.55, -3.34], r: [-Math.PI / 2, 0, 0] });
    // ---- floor
    if (!dock) {
      m.add(block(6.1, F, 6.4, 0.03), ty, { tone: 0xd9c9ae });
      const T = 8, tw = 5.86 / T; for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) m.add(flat(tw, tw), ty, { p: [-2.93 + (i + 0.5) * tw, F + 0.004, -2.93 + (j + 0.5) * tw], tone: (i + j) % 2 ? 0xfff2da : 0xf3c9a4 });
      m.add(step(5.6, 3.12, 3.6, F), ty, { tone: BLUE_D, shade: 1.1 }); for (let i = 0; i < 7; i++) m.add(flat(0.46, 0.2), ty, { p: [(i - 3) * 0.78, F + 0.006, 3.06], tone: CORAL });
    } else {
      for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) m.add(board(6.1, 0.18, 0.14, 'z', i + s * 4), wd, { p: [s * (2.6 + (i - 1) * 0.19 + 0.12), 0.93, -0.05], tone: [HONEY, 0xffcf85, HONEY][i] }); for (const z of [-2.6, 0, 2.6]) { m.add(cyl(0.13, 0.15, 1.35, { seg: 10, bevel: 0.05 }), wd, { p: [s * 2.55, -0.2, z], tone: HONEY_D }); m.add(tyre(0.24, 0.12, 10), ty, { p: [s * 2.36, 0.72, z], r: [0, 0, Math.PI / 2], tone: RUBBER }); } }
    }
    // ---- turntable: a big cream dish in a coral rim, two arrows that say "I turn"
    const table = m.node('gaTable', [0, dock ? 0.9 : F, 0]);
    if (!dock) {
      m.add(lathe([[2.26, 0.006], [2.26, 0.05], [2.02, 0.05], [2.0, 0.035]], { seg: 32, fillet: 0, cos: 0.4 }), ty, { in: table, tone: CORAL });
      m.add(lathe([[2.03, 0.036], [0.62, 0.036], [0.6, 0.05], [0, 0.055]], { seg: 32, fillet: 0 }), ty, { in: table, tone: CREAM, shade: 1.12, ao: false });
      for (const a of [0, Math.PI]) m.add(turnArrow(1.36, 0.34, a + 0.25, a + 2.35), ty, { in: table, p: [0, 0.045, 0], tone: BLUE_D, shade: 1.15 });
      m.add(extrude(gearPts(0.46, 8, 0.1), 0.04, { bevel: 0, steps: 1, round: 0 }).rotateX(-Math.PI / 2), ty, { in: table, p: [0, 0.06, 0], tone: BUTTER }); m.add(peg(0.17, 0.17, 0.05, 10), ty, { in: table, p: [0, 0.065, 0], tone: CORAL });
    }
    const lampRing = m.node('gaRing', [0, dock ? 0.98 : F, 0]); // little floor lamps round it
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, r = 2.38; if (dock && Math.abs(Math.sin(a) * r) < 2.3) continue; m.add(T1([[0.1, 0], [0.075, 0.05], [0, 0.065]], 7), glow, { in: lampRing, p: [Math.sin(a) * r, 0.01, Math.cos(a) * r], tone: 0xffe07a, ao: false, shadow: false }); }
    // ---- tool wall: pegboard, fat spanners, a bench with drawers and somebody's wind-up racer
    m.add(block(3.5, 1.55, 0.1, 0.045), wd, { p: [0, 1.42, -2.94], tone: HONEY_D }); m.add(block(3.28, 1.33, 0.1, 0.03), wd, { p: [0, 1.53, -2.92], tone: 0xffd796 });
    const tools = [[-1.12, 1.08, SILVER, 1], [0.06, 1.12, CORAL, 0], [0.55, 0.92, BUTTER, 1]];
    for (const [x, L, c, k] of tools) { const [o, h] = spanner(L, 0.21, 0.085, { ring: !!k, n: 2 }); m.add(extrude(o, 0.09, { bevel: 0.028, holes: h, bseg: 1, steps: 1 }).rotateZ(Math.PI / 2), ty, { p: [x, 2.2, -2.8], r: [0, 0, (x > 0 ? -1 : 1) * 0.06], tone: c }); }
    // mallet and screwdriver between them
    m.add(peg(0.065, 0.05, 0.78), wd, { p: [-0.55, 1.66, -2.8], tone: HONEY }); m.add(T1([[0, 0], [0.11, 0], [0.14, 0.04], [0.14, 0.38], [0.11, 0.42], [0, 0.42]], 9, 0.6), ty, { p: [-0.55 + 0.21, 2.46, -2.78], r: [0, 0, Math.PI / 2], tone: BLUE_D, shade: 1.1 });
    m.add(peg(0.075, 0.1, 0.42), ty, { p: [1.08, 2.3, -2.8], tone: BLUE_D }); m.add(peg(0.035, 0.035, 0.44, 6), ty, { p: [1.08, 1.88, -2.8], tone: SILVER }); m.add(block(0.12, 0.1, 0.04, 0.012), ty, { p: [1.08, 1.8, -2.8], tone: SILVER });
    for (const s of [-1, 1]) m.add(peg(0.05, 0.05, 0.05).rotateX(Math.PI / 2), ty, { p: [s * 1.55, 2.72, -2.87], tone: CREAM });
    if (!dock) {
      m.add(block(3.2, 0.72, 0.36, 0.05), ty, { p: [0, F + 0.06, -2.77], tone: BLUE_D, shade: 1.15 }); m.add(block(3.45, 0.12, 0.5, 0.045), wd, { p: [0, F + 0.77, -2.72], tone: HONEY });
      for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.77; m.add(block(0.68, 0.5, 0.08, 0.03), ty, { p: [x, F + 0.17, -2.57], tone: i % 2 ? CREAM : CORAL }); m.add(ball(0.07, 6, 4), ty, { p: [x, F + 0.42, -2.51], tone: i % 2 ? CORAL : CREAM }); }
      const by = F + 0.89, bz = -2.68; m.add(warp(block(0.5, 0.17, 0.24, 0.05), (v) => { if (v.y > 0.1) v.x *= 0.72; }), ty, { p: [1.15, by + 0.05, bz], r: [0, 0.35, 0], tone: MINT }); m.add(ball(0.09, 8, 6), ty, { p: [1.13, by + 0.24, bz], tone: CREAM });
      for (const x of [-1, 1]) for (const z of [-1, 1]) { const a = 0.35, X = x * 0.16, Z = z * 0.13; m.add(peg(0.08, 0.08, 0.07).translate(0, -0.035, 0).rotateX(Math.PI / 2), ty, { p: [1.15 + X * Math.cos(a) + Z * Math.sin(a), by + 0.075, bz - X * Math.sin(a) + Z * Math.cos(a)], r: [0, a, 0], tone: RUBBER }); }
      // tyre stack and paint tins fill the back corners, outside the turntable
      [[0, 0], [0.05, -0.03], [-0.04, 0.04]].forEach(([x, z], i) => { const o = { p: [-2.38 + x, F + 0.16 + i * 0.31, -2.38 + z] }; m.add(tyre(0.54, 0.32, 13), ty, { ...o, tone: RUBBER, shade: 1.15 }); m.add(whitewall(0.54, 0.32, 13), ty, { ...o, tone: [CORAL, CREAM, BUTTER][i] }); });
      tin(m, ty, [2.62, F, -2.3], CORAL, -0.9); tin(m, ty, [2.18, F, -2.62], BUTTER, -0.3); tin(m, ty, [2.42, F + 0.46, -2.45], MINT, -0.5);
    }
    // two enamel lamps hang under the roof
    for (const s of [-1, 1]) { m.add(peg(0.025, 0.025, 0.5, 5), ty, { p: [s * 2.05, 4.32, 0], tone: CREAM }); m.add(lathe([[0, 0.18], [0.1, 0.17], [0.33, 0], [0.36, 0], [0.12, 0.2], [0.09, 0.28]], { seg: 12, fillet: 0, cos: 0.4 }), ty, { p: [s * 2.05, 4.1, 0], tone: BUTTER }); m.add(ball(0.12, 8, 5), glow, { p: [s * 2.05, 4.14, 0], tone: 0xfff6c8, ao: false }); }
    // ---- roll-up door: five sections that wind on to a drum behind the gable
    m.add(peg(0.2, 0.2, 5.3, 10).rotateZ(Math.PI / 2).translate(2.65, 0, 0), ty, { p: [0, LINTEL + 0.2, ZD], tone: SILVER });
    for (const s of [-1, 1]) m.add(block(0.1, LINTEL - F, 0.2, 0.03), ty, { p: [s * 2.89, F, ZD], tone: SILVER });
    const door = m.node('gaDoor', [0, LINTEL, ZD]);
    for (let i = 0; i < NS; i++) { const d = m.node('gaDoor' + i, [0, F + i * SH - LINTEL, 0], door); slats(m, d, ty, i); }
    // ---- the sign: a wrench as wide as a kart, with a racing wheel for a middle
    const sign = m.node('gaSign', [0, 4.66, 3.33]); const [so] = spanner(3.3, 0.4, 0.17);
    m.add(extrude(so, 0.16, { bevel: 0.05, steps: 1, bseg: 1 }), ty, { in: sign, tone: BUTTER, shade: 1.1, ao: false });
    { const o = { in: sign, p: [0, 0, 0.06], r: [Math.PI / 2, 0, 0], ao: false }; m.add(tyre(0.5, 0.24, 18), ty, { ...o, tone: RUBBER, shade: 1.15 }); m.add(whitewall(0.5, 0.24, 18), ty, { ...o, tone: CREAM }); m.add(hub(0.5, 0.3, 14), ty, { ...o, tone: CORAL }); m.add(peg(0.08, 0.06, 0.06), ty, { ...o, p: [0, 0, 0.21], tone: CREAM }); }
    // ---- beacon on the roof
    m.add(peg(0.27, 0.2, 0.13, 12), ty, { p: [0, TOP + 0.06, 2.55], tone: SILVER }); m.add(ball(1, 10, 6, 0.17, 0.2, 0.17), ty, { p: [0, TOP + 0.19, 2.55], tone: 0xffa04a });
    const bc = m.node('gaBeacon', [0, TOP + 0.21, 2.55]); m.add(ball(1, 10, 6, 0.185, 0.215, 0.185), glow, { in: bc, tone: 0xffb040, ao: false, shadow: false }); for (const s of [-1, 1]) m.add(ball(1, 6, 4, 0.2, 0.09, 0.09), glow, { in: bc, p: [s * 0.2, 0.04, 0], tone: 0xfff2b0, ao: false, shadow: false }); bc.visible = !!opts.tuning;
    const g = m.done({ ao: 0.5, reach: 0.5 }); pose(g, open(opts, 0)); return g;
  },
  animate(group, t, opts = {}) {
    const g = (n) => group.getObjectByName(n); pose(group, opts.tuning ? 1 : open(opts, t));
    g('gaSign').rotation.z = Math.sin(t * 1.5) * 0.035; const s = 1 + Math.sin(t * (opts.tuning ? 6 : 2)) * 0.008; g('gaRing').scale.set(s, 1, s);
    const b = g('gaBeacon'); b.visible = !!opts.tuning; if (opts.tuning) { b.rotation.y = t * 8; g('gaTable').rotation.y = t * 0.55; }
  },
  variants: [{ label: 'Door open', opts: { door: 'open' } }, { label: 'Door shut', opts: { door: 'shut' } }, { label: 'Tune-up running', opts: { door: 'open', tuning: true } }, { label: 'Boat dock, no floor', opts: { floor: false, door: 'open' } }],
  hitbox: (opts = {}) => {
    const wall = (s) => ({ type: 'box', size: [0.3, 4.5, 6.6], pos: [s * 3.13, 0, -0.03], note: 'side wall and pillar; the doorway stays 5.7 m wide' }), a = 0.38, L = 1.5;
    const l = [wall(-1), wall(1), { type: 'box', size: [6.5, 4.5, 0.42], pos: [0, 0, -3.14], note: 'back wall' }, { type: 'box', size: [3.6, 0.5, 6.7], pos: [0, 4.82, 0], note: 'roof and skylight, stand on it' },
      ...[-1, 1].map((s) => ({ type: 'box', size: [L * 1.3, 0.3, 6.7], pos: [s * 2.52, 4.36, 0], rot: [0, 0, -s * a], note: 'roof slope' })), { type: 'box', size: [5.9, 0.75, 0.5], pos: [0, LINTEL, 3.15], note: 'gable and wrench sign' }];
    if (opts.floor === false) for (const s of [-1, 1]) l.push({ type: 'box', size: [0.62, 0.28, 6.2], pos: [s * 2.72, 0.75, -0.05], note: 'jetty' });
    else l.push({ type: 'box', size: [5.9, F, 6.4], pos: [0, 0, 0], note: 'floor, level with the turntable' }, { type: 'box', size: [3.45, 1, 0.5], pos: [0, 0, -2.7], note: 'workbench' }, { type: 'cylinder', size: [0.56, 1.02], pos: [-2.38, 0, -2.38], note: 'tyre stack' }, { type: 'box', size: [0.92, 0.55, 0.9], pos: [2.45, 0, -2.5], note: 'paint tins' });
    if (opts.door === 'shut') l.push({ type: 'box', size: [5.7, LINTEL, 0.24], pos: [0, 0, ZD], note: 'door, only while it is down' });
    return l;
  },
  notes: 'A toy workshop under a striped barrel roof, with a skylight so the kart on the turntable can be seen from above. The roll-up door winds on to a drum, the wrench sign rocks, and the turntable and beacon spin during a tune-up. Walls, roof, bench, tyres and tins are solid; the doorway and the turntable are clear.',
};
