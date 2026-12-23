// Kart Grand Prix Gate. One idea: a giant engine part holds up the race. Each tower is a stack of fat tyres with a huge spark plug
// standing in it, a swelling chequered banner bows between them, and a winged wheel sits on the row of start lamps.
//
// Nodes: lamp0, lamp1, lamp2 (setLamps(group, 0..3 | 'go')), wheel (spins), wingL / wingR (flap from the hub), spark (visible on go).
import { Model, M, C, V3, TAU, mix, clamp, rbox, loft, lathe, tube, extrude, skinGrid, smooth, starPts, roundPath, circlePts, paint, sstep } from '../worldkit.js';
import { toy, goldMat, groundLine, lamps, setLamps, countdown, LAMP_VARIANTS, NAVY, CREAM } from './_racegates.js';

const VIOLET = 0x7a48ee, PLUM = 0xa27cff, CORAL = 0xff5d73;
const clearW = (o) => clamp(o.width ?? 12, 6, 40);

// Banner cloth, bottom to top of one face: coral hem, two rows of chequers, coral line, violet field with soft light chevrons.
const bannerTex = () => paint('gp-banner', 256, 256, [2, 1], (g, w, h) => { // 2 x 2 chequers long = one chevron
  const Y = (v) => (1 - v) * h; g.fillStyle = '#8450f4'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ab84ff'; for (const x of [-256, 0]) { g.beginPath(); g.moveTo(x + 90, Y(1)); g.lineTo(x + 190, Y(1)); g.lineTo(x + 256, Y(0.8)); g.lineTo(x + 190, Y(0.6)); g.lineTo(x + 90, Y(0.6)); g.lineTo(x + 156, Y(0.8)); g.fill(); }
  g.fillStyle = '#fff6e0'; g.fillRect(0, Y(0.56), w, h * 0.48); g.fillStyle = '#39427a'; for (const x of [0, 128]) { g.fillRect(x, Y(0.56), 64, h * 0.24); g.fillRect(x + 64, Y(0.32), 64, h * 0.24); }
  g.fillStyle = '#ffd23c'; g.fillRect(0, Y(0.605), w, h * 0.05); g.fillRect(0, Y(0.08), w, h * 0.08);
});

const curve = (x, L) => 1 - (x / L) ** 2;                      // 0 at the towers, 1 in the middle
const midY = (x, L) => 4.84 + 0.64 * curve(x, L), halfH = (x, L) => 0.36 + 0.27 * curve(x, L), halfD = (x, L) => 0.25 + 0.16 * curve(x, L);
function banner(L) {
  const rings = Math.max(14, Math.round(L * 2.2) * 2), seg = 12, g = skinGrid(seg, rings, (u, v) => {
    const x = mix(-L, L, v), a = u * TAU, c = Math.sin(a), s = -Math.cos(a), q = 1 / Math.pow(Math.abs(c) ** 3.2 + Math.abs(s) ** 3.2, 1 / 3.2);
    return V3(x, midY(x, L) + s * q * halfH(x, L), c * q * halfD(x, L));
  }, { capA: true, capB: true });
  // v of the picture = height within the banner; u = length, counted in banner heights so the chequers stay square as it swells
  const p = g.attributes.position, uv = g.attributes.uv, run = (x) => { const n = 12; let s = 0; for (let i = 0; i < n; i++) s += x / n / (halfH((i + 0.5) / n * x, L) * 2 * 0.48); return s; };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); uv.setXY(i, run(x), clamp((p.getY(i) - midY(x, L)) / halfH(x, L) / 2 + 0.5, 0.004, 0.996)); }
  return g;
}

// fat lying tyre: round shoulders, so the stack has deep creases, and a chunky painted tread
const treadTex = () => paint('gp-tread', 128, 128, [0.5, 1], (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(34,30,74,0.5)'; g.lineWidth = 15;
  for (const x of [0, 64, 128]) { g.beginPath(); g.moveTo(x - 10, h * 0.15); g.lineTo(x + 12, h * 0.33); g.lineTo(x + 2, h * 0.43); g.stroke(); g.beginPath(); g.moveTo(x + 42, h * 0.85); g.lineTo(x + 20, h * 0.67); g.lineTo(x + 30, h * 0.57); g.stroke(); }
});
function tyre(R, h) {
  const g = lathe([[R * 0.5, 0], [R * 0.76, 0.005], [R * 0.93, h * 0.1], [R, h * 0.28], [R * 1.01, h * 0.5], [R, h * 0.72], [R * 0.93, h * 0.9], [R * 0.76, h - 0.005], [R * 0.5, h]], { seg: 20, fillet: 0, cos: -0.5 });
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, p.getY(i) / h); return g;
}

function tower(m, s, X, pt, gold) {
  const at = (y, dx = 0, dz = 0) => [s * X + dx, y, dz];
  [[0, 0.56, 0.56, 0], [0.53, 0.545, 0.54, 0.02], [1.04, 0.53, 0.52, -0.02]].forEach(([y, R, h, dx], i) => m.add(tyre(R, h), M(0xffffff, { tex: treadTex(), kind: 'gloss', reflect: 0.03 }), { p: at(y, s * dx), r: [0, i * 0.4, 0], tone: i === 1 ? CORAL : NAVY, shade: i === 1 ? 1.08 : 1.35 }));
  // spark plug: hexagon nut, ribbed porcelain, collar that grips the banner, terminal
  m.add(lathe([[0.42, 1.5], [0.45, 1.62], [0.36, 1.68], [0.36, 1.72]], { seg: 16, fillet: 0.03, steps: 1 }), gold, { p: at(0) });
  m.add(lathe([[0.3, 1.68], [0.5, 1.72], [0.5, 2.1], [0.3, 2.16]], { seg: 6, fillet: 0.05, steps: 1, cos: 0.7 }), gold, { p: at(0), r: [0, Math.PI / 6, 0] });
  const P = [[0.38, 2.1], [0.43, 2.16], [0.43, 2.5], [0.38, 2.6]]; for (let i = 0; i < 3; i++) { const y = 2.7 + i * 0.46, r = 0.445 - i * 0.025; P.push([r - 0.12, y], [r - 0.03, y + 0.05], [r, y + 0.15], [r - 0.03, y + 0.26], [r - 0.12, y + 0.34]); }
  P.push([0.28, 4.3]);
  m.add(lathe(P, { seg: 16, fillet: 0, cos: -0.6 }), pt, { p: at(0), tone: 0xfffaf0, shade: 1.06 });
  m.add(lathe([[0.2, 4.06], [0.42, 4.12], [0.5, 4.36, 0], [0.53, 4.85, 0], [0.5, 5.34, 0], [0.42, 5.5], [0.18, 5.56]], { seg: 16, fillet: 0.07, steps: 1, cos: 0.1 }), pt, { p: at(0), tone: VIOLET });
  for (const y of [4.27, 5.28]) m.add(lathe([[0.42, 0], [0.545, 0.02], [0.545, 0.13], [0.42, 0.15]], { seg: 16, fillet: 0.03, steps: 1 }), gold, { p: at(y) });
  m.add(lathe([[0.26, 5.52], [0.25, 5.66], [0.14, 5.72], [0.14, 5.78], [0.25, 5.84], [0.25, 6.05], [0.15, 6.12], [0, 6.13]], { seg: 12, fillet: 0.03, steps: 1 }), gold, { p: at(0) });
}

// One feather, root at the origin, pointing along +x, tip curling up a little
const feather = (L, w) => extrude([[0, -w * 0.4, 0.03], [L * 0.5, -w * 0.62, 0.3], [L * 0.9, -w * 0.3, 0.2], [L, w * 0.62, 0.06], [L * 0.6, w * 0.46, 0.3], [0, w * 0.4, 0.03]], 0.2, { bevel: 0.07, steps: 2, bseg: 1 });

const LY = 5.2, WY = 6.16; // lamp row, wheel centre
function crown(m, pt, gold) {
  // lamp box: a fat pill that grips the banner front and back
  const pill = (w, h, d, t) => m.add(extrude(rectR(w, h), d, { bevel: 0.07, round: h * 0.48, steps: 4, bseg: 1 }), pt, { p: [0, LY, 0], tone: t });
  pill(3.7, 1.04, 0.98, CREAM); pill(3.48, 0.84, 1.04, NAVY);
  lamps(m, { y: LY, z: 0.51, r: 0.35, gap: 1.06, rimMat: gold });
  // winged wheel
  for (const s of [-1, 1]) {
    const w = m.node(s < 0 ? 'wingL' : 'wingR', [s * 0.42, WY, 0]);
    [[2.25, 0.4, 0.15, 1.7, 0xfffaf0], [1.75, 0.38, 0.03, 2.2, 0xffdf9c], [1.25, 0.36, -0.1, 2.7, 0xfffaf0]].forEach(([L, h, a, z, tone], i) => m.add(feather(L, h), pt, { in: w, p: [0, 0.2 - i * 0.18, 0], r: [0, 0, s * a], s: [s, 1, z], tone }));
  }
  const wh = m.node('wheel', [0, WY, 0]);
  m.add(tube(Array.from({ length: 14 }, (_, i) => [Math.cos(i / 14 * TAU) * 0.5, Math.sin(i / 14 * TAU) * 0.5, 0]), 0.17, 0.47, { closed: true, seg: 8, rings: 22, up: V3(0, 0, 1), square: 2.8 }), pt, { in: wh, tone: NAVY, shade: 1.2 });
  m.add(lathe([[0, -0.4], [0.39, -0.4], [0.39, 0.4], [0, 0.4]], { seg: 18, fillet: 0.03, steps: 1 }), pt, { in: wh, r: [Math.PI / 2, 0, 0], tone: CORAL });
  m.add(extrude(starPts(0.36, 0.17).map((p, i) => [...p, i % 2 ? 0.03 : 0.06]), 0.94, { bevel: 0.05, steps: 1, bseg: 1 }), gold, { in: wh });
}
const rectR = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];

const bolt = () => extrude([[-0.03, -0.24, 0.01], [0.17, 0.05, 0.02], [0.05, 0.05, 0.01], [0.12, 0.26, 0.02], [-0.16, -0.05, 0.02], [-0.04, -0.05, 0.01]], 0.1, { bevel: 0.025, bseg: 1, steps: 1 });

export function pose(group, state, t = 0, pop = 0, go = -1) {
  setLamps(group, state, pop); const N = (n) => group.getObjectByName(n), on = state === 'go', w = Math.sin(t * TAU * (on ? 1 : 0.25));
  N('wheel').rotation.z = -t * TAU / (on ? 1 : 4) ; for (const [n, s] of [['wingL', -1], ['wingR', 1]]) N(n).rotation.z = s * ((on ? 0.14 : 0.04) * w + (on ? 0.06 : 0));
  const sp = N('spark'); sp.visible = on; for (const c of sp.children) { const k = 0.8 + 0.2 * Math.sin(t * TAU * 2 + c.position.x); c.scale.setScalar(k); c.rotation.y = Math.sin(t * TAU) * 0.5; }
}

export default {
  id: 'kart_gp_gate', label: 'Kart Grand Prix Gate', family: 'Racing', size: [13, 6.5, 1],
  build(opts = {}) {
    const m = new Model(), pt = toy(), gold = goldMat(), W = clearW(opts), X = W / 2 + 0.5;
    for (const s of [-1, 1]) tower(m, s, X, pt, gold);
    m.add(banner(X - 0.12), M(0xffffff, { tex: bannerTex(), glow: 0.1 }), {});
    crown(m, pt, gold); groundLine(m, W - 0.1, 0.43, CORAL, pt);
    const sp = m.node('spark'); for (const s of [-1, 1]) m.add(bolt(), M(0xffe95a, { kind: 'glow' }), { in: m.node(s < 0 ? 'boltL' : 'boltR', [s * X, 6.45, 0], sp), ao: false, shadow: false });
    const g = m.done({ reach: 0.5 }); pose(g, opts.state === 'count' ? 0 : opts.state ?? 0); return g;
  },
  pose, setLamps,
  animate(group, t, opts = {}) { if (opts.state === 'count') { const c = countdown(t); pose(group, c.state, t, c.pop, c.go); } else pose(group, opts.state ?? 0, t); },
  variants: LAMP_VARIANTS,
  hitbox: (opts = {}) => { const W = clearW(opts), X = W / 2 + 0.5; return [
    ...[-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.55, 1.56], pos: [s * X, 0, 0], note: 'tyre stack' }, { type: 'cylinder', size: [0.47, 4.55], pos: [s * X, 1.56, 0], note: 'spark plug' }]),
    { type: 'box', size: [W * 0.66, 0.85, 0.72], pos: [0, 5.05, 0], note: 'banner, solid so you can stand on it' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [X * 0.4, 0.8, 0.56], pos: [s * X * 0.8, 4.58, 0], rot: [0, 0, -s * 0.14], note: 'low end of the banner' })),
    { type: 'box', size: [3.7, 1.04, 1.04], pos: [0, 4.68, 0], note: 'lamp box' }, { type: 'box', size: [1.25, 1.1, 0.94], pos: [0, 5.72, 0], note: 'wheel' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [2.05, 0.55, 0.36], pos: [s * 1.6, 6.02, 0], rot: [0, 0, s * 0.13], note: 'wing' })),
  ]; },
  notes: 'Two towers of fat tyres with a giant spark plug standing in each, and a chequered banner that swells towards a winged wheel. The three lamps light red one by one for the countdown and all turn green on go, when the wheel spins fast, the wings flap and the spark plugs spark. Both faces look the same, so racers and the camera both see the lamps. Towers and banner are solid, and the 12 m road between them stays clear.',
};
