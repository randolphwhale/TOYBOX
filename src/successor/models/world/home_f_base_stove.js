// Kitchen Stove: a plump enamel range on bun feet with a pie rising behind the oven window and a fat kettle on the hob.
// Nodes: `lid` (pivot at the kettle's rim, rattles), `towel` (pivot on the rail, sways), `puff0..2` (steam, only when cooking).
// opts: state 'off' | 'cooking', color = the enamel.
import { Model, THREE, M, V3, TAU, lathe, tube, ring, ball, extrude, heartPts, skinGrid, picture, turnUV, rbox, roundPath, clamp } from '../worldkit.js';
import { slab, sheet, cloth, pine, enamel, brass, CREAM, BLUE, ROSE, MINT } from './_kitchenware.js';

const W = 0.8, D = 0.6, TOP = 0.95, FZ = 0.275;                                // hob surface; front face of the body
const RAIL = [0, 0.645, FZ + 0.115], K = [0.185, TOP + 0.03, 0.02], KA = -0.62; // towel rail, kettle, which way its spout turns
const DARK = 0x4a4f78, WHITE = 0xfffaf0, PER = 2.4;
const spoutTip = V3(-0.255, 0.215, 0).applyAxisAngle(V3(0, 1, 0), KA).add(V3(...K));

// body section: a rounded oblong whose sides swell in the middle
function body() {
  const Y = [[0.1, 0.05], [0.112, 0.02], [0.15, 0], [0.3, 0], [0.48, 0], [0.66, 0], [0.8, 0], [0.86, 0.006], [0.875, 0.03]], r = 0.1, n = 5, S = [];
  for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) S.push([c, i / (n - 1) * Math.PI / 2]);
  return skinGrid(S.length, Y.length - 1, (u, v) => { const [c, a] = S[Math.round(u * S.length) % S.length], [y, inset] = Y[Math.round(v * (Y.length - 1))], sw = 0.028 * (1 - ((y - 0.47) / 0.38) ** 2), hx = W / 2 - 0.035 + sw - inset, hz = FZ + sw * 0.25 - inset, th = c * Math.PI / 2 + a;
    return V3([1, -1, -1, 1][c] * (hx - r) + Math.cos(th) * r, y, [1, 1, -1, -1][c] * (hz - r) + Math.sin(th) * r); }, { capA: true });
}
const archPts = (w, h, r) => roundPath([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map((p, i) => [...p, i < 2 ? 0.03 : r]), 0.03, 5);
const windowPic = (on) => picture('stove_window_' + on, 192, 128, (g, w, h) => {
  const q = g.createRadialGradient(w / 2, h * 0.75, 4, w / 2, h * 0.6, w * 0.62); for (const [t, c] of on ? [[0, '#fff3a6'], [0.45, '#ffc044'], [1, '#f4702a']] : [[0, '#6c72a8'], [1, '#474c80']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = on ? '#e2622a' : '#383c69'; g.fillRect(0, 108, w, 7); for (let x = 14; x < w; x += 27) g.fillRect(x, 108, 6, 20); // rack
  const crust = on ? '#d9761f' : '#a5826e', top = on ? '#ffd27a' : '#cdb094', dish = on ? '#d8405f' : '#7a5d8f'; // pie: dish, domed crust, crimped rim, heart vent
  g.fillStyle = dish; g.beginPath(); g.moveTo(42, 78); g.lineTo(150, 78); g.lineTo(136, 109); g.lineTo(56, 109); g.fill();
  g.fillStyle = top; g.beginPath(); g.ellipse(96, 76, 54, 44, 0, Math.PI, 0); g.fill(); g.fillStyle = crust; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(40 + i * 16, 78, 9.5, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(96, 64); g.bezierCurveTo(72, 48, 84, 34, 96, 46); g.bezierCurveTo(108, 34, 120, 48, 96, 64); g.fill();
  g.fillStyle = `rgba(255,255,255,${on ? 0.3 : 0.2})`; g.beginPath(); g.moveTo(26, 0); g.lineTo(54, 0); g.lineTo(6, h); g.lineTo(-22, h); g.fill(); g.beginPath(); g.moveTo(64, 0); g.lineTo(72, 0); g.lineTo(24, h); g.lineTo(16, h); g.fill();
});

function pose(group, t, opts = {}) {
  const on = opts.state !== 'off', lid = group.getObjectByName('lid'), tw = group.getObjectByName('towel'), w = TAU / PER;
  if (lid) { const k = on ? 0.35 + 0.65 * Math.max(0, Math.sin(t * w)) ** 0.5 : 0; lid.position.y = K[1] + 0.183 + k * 0.022 * Math.abs(Math.sin(t * w * 5)); lid.rotation.set(k * 0.1 * Math.sin(t * w * 5), KA, k * 0.14 * Math.sin(t * w * 5 + 1.2)); }
  if (tw) tw.rotation.x = -0.02 + (on ? 0.045 : 0.015) * Math.sin(t * w);
  for (let i = 0; i < 3; i++) { const p = group.getObjectByName('puff' + i); if (!p) continue; const q = ((t / PER + i / 3) % 1 + 1) % 1, s = Math.max(0.001, Math.min(1, q * 3.2) * (0.5 + q * 0.75) * (1 - clamp((q - 0.72) / 0.28) ** 2)), out = 1 - (1 - q) ** 2;
    p.position.set(spoutTip.x - out * 0.13 + Math.sin(q * 6 + i) * 0.02, spoutTip.y + 0.03 + q * 0.46, spoutTip.z + out * 0.06); p.scale.setScalar(s); p.rotation.set(0, q * 2 + i, q); }
}

export default {
  id: 'home_f_base_stove', label: 'Kitchen Stove', family: 'Furniture', size: [W, 1, D],
  build(opts = {}) {
    const on = opts.state !== 'off', col = new THREE.Color(opts.color ?? BLUE).getHex(), rose = col === ROSE ? BLUE : ROSE;
    const m = new Model(), en = enamel(), metal = brass(), wood = pine(), E = (g, tone, o) => m.add(g, en, { tone, ...o });
    const lite = new THREE.Color(col).offsetHSL(col === BLUE ? -0.035 : 0, 0.1, -0.03).getHex();
    // bun feet, body, kick rail
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(lathe([[0.045, 0], [0.075, 0.02, 0.02], [0.078, 0.07, 0.03], [0.045, 0.1, 0.015], [0.055, 0.125]], { seg: 10, steps: 2 }), wood, { p: [x * 0.29, 0, z * 0.195] });
    E(body(), lite);
    // hob: a thick cream top with a rolled edge, flat at 0.95
    m.add(slab(W + 0.02, D + 0.01, 0.09, { r: 0.11, b: 0.042, two: true, nx: 3, ny: 2 }), en, { tone: CREAM, p: [0, TOP - 0.09, 0], r: [-Math.PI / 2, 0, 0] });
    // splash back: one cloud-like curve with a brass heart
    { const o = [[-0.36, 0, 0], [0.36, 0, 0]]; for (let i = 0; i <= 20; i++) { const u = i / 20, x = 0.36 - 0.72 * u, c = Math.abs(u - 0.5) * 2; o.push([x, 0.075 * Math.pow(Math.max(0, 1 - c ** 6), 0.5) + 0.075 * Math.exp(-((c / 0.42) ** 2)), 0]); }
      E(extrude(o, 0.06, { bevel: 0.02, bseg: 1, round: 0 }), CREAM, { p: [0, TOP - 0.012, -0.262] }); m.add(extrude(heartPts(0.085, 26), 0.03, { bevel: 0.01, bseg: 1, round: 0 }), metal, { p: [0, TOP + 0.072, -0.23] }); }
    const glass = M(0xffffff, on ? { kind: 'glow', tex: windowPic(true) } : { kind: 'gloss', tex: windowPic(false), reflect: 0.12 });
    // hob rings: dark dish, coil and boss. The one under the kettle glows.
    for (const s of [-1, 1]) { const hot = on && s > 0, p = [s * 0.185, TOP - 0.002, 0.02], coil = hot ? glass : en, o = hot ? { p, tone: 0xff8a50 } : { p, tone: 0x8f97bd };
      E(lathe([[0.166, 0], [0.16, 0.012, 0.005], [0.14, 0.014, 0.004], [0.13, 0.006], [0, 0.006]], { seg: 20, steps: 1 }), DARK, { p, ao: false });
      const big = ring(0.018, 0.133, 0.133, 0.014, 0.012, { n: 12, seg: 5, rings: 20 }); if (hot) big.attributes.uv.array.fill(0.62);
      m.add(big, coil, { ...o, ao: false }); if (!hot) { m.add(ring(0.018, 0.085, 0.085, 0.014, 0.012, { n: 12, seg: 5, rings: 16 }), coil, { ...o, ao: false }); m.add(lathe([[0.045, 0], [0.04, 0.026, 0.01], [0, 0.028]], { seg: 12, steps: 1 }), coil, { ...o, ao: false }); } }
    // three fat knobs on a cream strip
    E(slab(0.66, 0.125, 0.022, { r: 0.06, b: 0.018, nx: 3, ny: 1, arc: [0, 0.3, 1] }), CREAM, { p: [0, 0.777, FZ - 0.002] });
    [-0.215, 0, 0.215].forEach((x, i) => { const a = [0.5, 0, on ? -1.35 : 0][i] * (i ? 1 : 0), p = [x, 0.777, FZ + 0.012]; m.add(lathe([[0.052, 0], [0.052, 0.04, 0.012], [0.042, 0.056, 0.01], [0, 0.058]], { seg: 14, steps: 1 }), en, { tone: rose, p, r: [Math.PI / 2, 0, 0] }); E(rbox(0.022, 0.09, 0.03, 0.008, { seg: 1 }), WHITE, { p: [p[0] - Math.sin(a) * -0.043, p[1] - Math.cos(a) * 0.043, p[2] + 0.052], r: [0, 0, a] }); });
    // oven door, plump and cream, with an arched window
    const DZ = FZ - 0.004; E(slab(0.6, 0.545, 0.05, { r: 0.08, b: 0.034, puff: 0.012, nx: 3, ny: 3 }), CREAM, { p: [0, 0.425, DZ] });
    const WY = 0.225, WW = 0.4, WH = 0.29, wz = DZ + 0.064, arch = archPts(WW, WH, 0.12);
    { const g = new THREE.ShapeGeometry(new THREE.Shape(arch.map((p) => new THREE.Vector2(...p)))), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / WW + 0.5, u.getY(i) / WH); m.add(g, glass, { p: [0, WY, wz], ao: false }); }
    m.add(tubeLoop(arch, 0.021), metal, { p: [0, WY, wz], ao: false });
    // towel rail on two stubby brackets
    for (const s of [-1, 1]) { m.add(tube([[s * 0.24, RAIL[1], DZ + 0.03], [s * 0.24, RAIL[1], RAIL[2]]], 0.02, 0.02, { seg: 8, rings: 1 }), metal); m.add(ball(0.033, 10, 7), metal, { p: [s * 0.25, RAIL[1], RAIL[2]] }); }
    m.add(turnUV(tube([[-0.25, RAIL[1], RAIL[2]], [0.25, RAIL[1], RAIL[2]]], 0.02, 0.02, { seg: 10, rings: 1 })), wood);
    // checked towel folded over the rail
    const T = m.node('towel', RAIL), tz = 0.03; m.add(sheet(6, 9, (u, v) => { const s = [-0.17, -0.09, -0.02, 0, 0.022, 0.044, 0.066, 0.11, 0.16, 0.205][Math.round(v * 9)], x = (u - 0.5) * 0.17, f = clamp((s - 0.066) / 0.2) * 0.012 * Math.cos(u * TAU * 1.5); if (s <= 0) return V3(x, s, -tz + 0.004); if (s >= 0.066) return V3(x * (1 + (s - 0.066) * 0.35), -(s - 0.066), tz + f); const a = Math.PI * s / 0.066; return V3(x, Math.sin(a) * tz, -Math.cos(a) * tz); }, [0.17, 0.375]), cloth(rose, 0.085), { in: T, p: [-0.165, 0, 0], ao: false });
    // back: an inset panel with three vents
    E(slab(0.56, 0.5, 0.02, { r: 0.07, b: 0.016, nx: 1, ny: 1, arc: [0, 0.3, 1] }), CREAM, { p: [0, 0.47, -FZ - 0.0], r: [0, Math.PI, 0] }); for (const y of [0.38, 0.47, 0.56]) E(tube([[-0.15, y, -FZ - 0.02], [0.15, y, -FZ - 0.02]], 0.014, 0.022, { seg: 8, rings: 1 }), lite);
    // kettle: fat pear, honey grip on a brass bow, spout like a swan's neck
    const kp = { p: K, r: [0, KA, 0] };
    E(lathe([[0, 0], [0.12, 0, 0.01], [0.152, 0.03, 0.03], [0.142, 0.115, 0.05], [0.092, 0.175, 0.03], [0.082, 0.19]], { seg: 18, steps: 2 }), rose, kp); m.add(ring(0.183, 0.082, 0.082, 0.014, 0.012, { n: 12, seg: 5, rings: 16 }), metal, kp);
    E(tube([[-0.11, 0.06, 0], [-0.185, 0.095, 0], [-0.205, 0.17, 0], [-0.258, 0.215, 0]], (v) => 0.043 - v * 0.019, (v) => 0.043 - v * 0.019, { seg: 8, rings: 7, up: V3(0, 0, 1) }), rose, kp);
    m.add(tube([[-0.262, 0.219, 0], [-0.243, 0.203, 0]], 0.031, 0.031, { seg: 10, rings: 1, up: V3(0, 0, 1) }), metal, kp); E(ball(0.021, 8, 5), DARK, { ...kp, p: spoutTip.toArray() });
    m.add(tube([[0.12, 0.13, 0], [0.142, 0.23, 0], [0.09, 0.325, 0], [0, 0.35, 0], [-0.09, 0.325, 0], [-0.125, 0.23, 0], [-0.105, 0.14, 0]], 0.014, 0.014, { seg: 6, rings: 12, up: V3(0, 0, 1) }), metal, kp);
    m.add(tube([[0.085, 0.329, 0], [0, 0.352, 0], [-0.085, 0.329, 0]], (v) => 0.02 + 0.012 * Math.sin(v * Math.PI), (v) => 0.02 + 0.012 * Math.sin(v * Math.PI), { seg: 9, rings: 6, up: V3(0, 0, 1) }), wood, kp);
    const L = m.node('lid', [K[0], K[1] + 0.183, K[2]], undefined, [0, KA, 0]); E(lathe([[0.02, -0.004], [0.082, 0, 0.006], [0.078, 0.02, 0.012], [0.03, 0.045, 0.02], [0.016, 0.052, 0.008], [0.03, 0.078, 0.02], [0, 0.096, 0.015]], { seg: 14, steps: 1 }), CREAM, { in: L });
    if (on) for (let i = 0; i < 3; i++) { const n = m.node('puff' + i, spoutTip.toArray()); for (const [x, y, z, r] of [[0, 0, 0, 0.082], [0.075, -0.015, 0.02, 0.058], [-0.07, -0.02, 0.01, 0.052], [0.01, 0.06, -0.02, 0.055]]) m.add(ball(r, r > 0.06 ? 9 : 7, 5), M(0xffffff, { glow: 0.5, emissive: 0xdfeaf6 }), { in: n, p: [x, y, z], ao: false, shadow: false }); }
    const g = m.done(); pose(g, 0.6, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Blueberry, cooking', opts: { state: 'cooking', color: BLUE } }, { label: 'Blueberry, off', opts: { state: 'off', color: BLUE } }, { label: 'Rose, cooking', opts: { state: 'cooking', color: ROSE } }, { label: 'Mint, cooking', opts: { state: 'cooking', color: MINT } }],
  hitbox: [
    { type: 'box', size: [0.8, TOP, 0.6], pos: [0, 0, 0], note: 'range, flat on top at 0.95 m' },
    { type: 'box', size: [0.58, 0.09, 0.14], pos: [0, 0.6, 0.35], note: 'towel rail' },
    { type: 'box', size: [0.72, 0.14, 0.06], pos: [0, TOP, -0.262], note: 'splash back' },
    { type: 'cylinder', size: [0.155, 0.38], pos: [K[0], TOP, K[2]], note: 'kettle' },
  ],
  notes: 'A plump enamel range on wooden bun feet, with fat knobs, a checked towel on the rail and a pie rising behind the arched oven window. When it cooks, the window and the ring under the kettle glow, the lid rattles and the spout puffs steam. The range, its rail, the splash back and the kettle are solid, and the left ring is free for things to stand on.',
};
// round piping along a closed flat outline (x, y), corners exactly where the points are
function tubeLoop(pts, r, seg = 7) {
  const n = pts.length; return skinGridClosed(n, seg, (i, a) => { const p = pts[i % n], q = pts[(i + 1) % n], o = pts[(i - 1 + n) % n], tx = q[0] - o[0], ty = q[1] - o[1], l = Math.hypot(tx, ty) || 1; return V3(p[0] + ty / l * Math.cos(a) * r, p[1] - tx / l * Math.cos(a) * r, Math.sin(a) * r); });
}
const skinGridClosed = (n, seg, f) => skinGrid(seg, n, (u, v) => f(Math.round(v * n), u * TAU));
