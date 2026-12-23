// Shared toy television for the six HUD widgets: a cream rounded set on two stubby feet, leaning back a little so the raised
// camera sees its screen. Every widget sculpts its own picture so that it climbs out of the screen and past the top of the frame.
// Nearly everything is one white gloss material with the colour baked in the vertices (`tone`), so a whole set is one draw call.
import { M, V3, THREE, skinGrid, loft, tube, extrude, lathe, ball, cyl, rbox, smooth, metreUV, clamp } from '../worldkit.js';

export const COL = { cream: 0xffe9bd, peri: 0x7c8cff, periDark: 0x5a68e6, tang: 0xff7d14 };
export const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.025, rim: 0.3 });
export const LIFT = 1.1, WHITE = 1.2; // front faces turn from the sun: baked a little brighter
export const LEAN = -0.07;

// Solid with depth along Z from rings [z, halfWidth, halfHeight, y = 0, squareness, x = 0]
export const zloft = (S, o) => loft(S.map(([z, a, b, y = 0, e = 5, x = 0]) => [z, a, b, -y, e, x]), o).rotateX(Math.PI / 2);
// Turned shape facing +Z (knobs, coins, clocks): profile of [radius, z]
export const dish = (p, o) => lathe(p, o).rotateX(Math.PI / 2);
export const pill = (w, h, d, o = {}) => extrude([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, { round: h / 2 - 0.001, bevel: Math.min(h, d) * 0.35, steps: 2, bseg: 1, ...o });

// Little superellipse bean, for slots and marks: far cheaper than a pill
export const bean = (w, h, d, e = 2.6) => { const g = ball(1, 10, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 / Math.pow(Math.abs(x) ** e + Math.abs(y) ** e + Math.abs(z) ** e, 1 / e); p.setXYZ(i, x * k * w / 2, y * k * h / 2, z * k * d / 2); } return smooth(g, -0.2); };
const soup = (pos, cos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, cos); };
export { soup };
// Plump cushion of any outline that can see its own centre (heart, star). The front only, unless `back`.
export function puff(o, thick, { prof = [[1, 0], [0.95, 0.45], [0.78, 0.78], [0.42, 0.96]], c = [0, 0], cos = -0.2, back = false } = {}) {
  const n = o.length, pos = [], pt = (k, i, s) => { const p = o[i % n], [q, z] = prof[k]; return [c[0] + (p[0] - c[0]) * q, c[1] + (p[1] - c[1]) * q, s * thick * z]; };
  const tri = (a, b, d, s) => (s > 0 ? pos.push(...a, ...b, ...d) : pos.push(...a, ...d, ...b));
  for (const s of back ? [1, -1] : [1]) for (let i = 0; i < n; i++) {
    for (let k = 0; k < prof.length - 1; k++) { const a = pt(k, i, s), b = pt(k, i + 1, s), e = pt(k + 1, i, s), d = pt(k + 1, i + 1, s); tri(a, b, d, s); tri(a, d, e, s); }
    tri(pt(prof.length - 1, i, s), pt(prof.length - 1, i + 1, s), [c[0], c[1], s * thick], s);
  }
  return soup(pos, cos);
}
// Fat tick, centred on its elbow
export const tickPts = (k = 1) => [[-0.02, -0.1], [0.2, 0.17], [0.13, 0.235], [-0.028, 0.045], [-0.105, 0.125], [-0.175, 0.06]].map(([x, y]) => [x * k, y * k, 0.026 * k]);
export const bangTop = (h, r) => loft([[0, r * 0.38, r * 0.38], [0.03, r * 0.56, r * 0.52], [h * 0.5, r * 0.8, r * 0.7], [h * 0.86, r, r * 0.8], [h * 0.98, r * 0.72, r * 0.6], [h, r * 0.3, r * 0.3]], { seg: 14, rings: 9 });

// Skin through rounded-rectangle rings [z, halfWidth, halfHeight, y, cornerRadius] with gently swelling sides; the points sit in the corners
export function shell(S, { cap = true, capB = false, n = 5, swell = 0.012 } = {}) {
  const loop = S.map(([z, w, h, y = 0, r = 0.1]) => { const o = [];
    for (let q = 0; q < 4; q++) { const sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1; for (let i = 0; i < n; i++) { const a = (q + i / (n - 1)) * Math.PI / 2; o.push(V3(sx * (w - r) + Math.cos(a) * r, y + sy * (h - r) + Math.sin(a) * r, z)); }
      o.push(q % 2 ? V3(sx * (w + swell), y, z) : V3(0, y + sy * (h + swell), z)); }
    return o; });
  const N = loop[0].length; return skinGrid(N, S.length - 1, (u, v) => loop[Math.round(v * (S.length - 1))][Math.round(u * N) % N].clone(), { capA: cap, capB });
}
// The set. accent = screen colour; back = outline (list of points) or list of geometries for the badge behind;
// antennae = [[x at the casing, lean x, height, tip colour]...]. Everything hangs in the returned `tv` node: screen glass is near z = 0.09.
export const CY = 0.56, SCREEN = { y: 0.6, w: 0.54, h: 0.3, z: 0.085 };
export function television(m, { accent, badge = [], antennae = [], knob = COL.tang }) {
  const mat = toy(), tv = m.node('tv', [0, 0.12, 0], null, [LEAN, 0, 0]), P = (x, y, z) => [x, y - 0.12, z];
  const add = (g, tone, x = 0, y = 0, z = 0, o = {}) => m.add(g, o.mat || mat, { in: tv, tone, shade: LIFT, ...o, p: P(x, y, z) });
  const sy = SCREEN.y - CY, W = SCREEN.w, H = SCREEN.h;
  // casing: tube hump behind, fat belly, rolled lip, then down into the screen well
  add(shell([[-0.135, 0.36, 0.2, 0.01, 0.12], [-0.128, 0.4, 0.24, 0.01, 0.13], [-0.1, 0.44, 0.275, 0.01, 0.14], [-0.085, 0.54, 0.345, 0, 0.17], [-0.055, 0.62, 0.41, 0, 0.19], [-0.01, 0.66, 0.44, 0, 0.2], [0.075, 0.665, 0.445, 0, 0.2], [0.12, 0.645, 0.425, 0, 0.19], [0.145, 0.61, 0.39, 0, 0.17], [0.15, 0.575, 0.34, sy, 0.15], [0.05, W, H, sy, 0.13]]), COL.cream, 0, CY, 0, { shade: (x, y, z) => 1.1 + 0.22 * clamp(-(z + 0.04) / 0.06) });
  // periwinkle bezel lying in the well's mouth, and the domed screen
  add(shell([[0.1, W + 0.042, H + 0.042, 0, 0.17], [0.158, W + 0.036, H + 0.036, 0, 0.165], [0.172, W + 0.012, H + 0.012, 0, 0.15], [0.158, W - 0.014, H - 0.014, 0, 0.13], [0.06, W - 0.02, H - 0.02, 0, 0.12]], { cap: false }), COL.peri, 0, SCREEN.y);
  add(shell([[0.05, W, H, 0, 0.13], [0.066, W * 0.95, H * 0.93, 0, 0.12], [0.084, W * 0.66, H * 0.62, 0, 0.1], [0.09, W * 0.25, H * 0.25, 0, 0.04]], { capB: true }), accent, 0, SCREEN.y, 0, { ao: false });
  // control lip: two dials and a speaker grille of three pills
  for (const [x, r] of [[0.47, 0.055], [0.34, 0.04]]) { add(dish([[0, 0], [r * 1.15, 0], [r, 0.05], [0, 0.055]], { seg: 12, fillet: 0.018, steps: 1 }), knob, x, 0.215, 0.135); }
  for (const i of [0, 1, 2]) add(bean(0.036, 0.09, 0.035), COL.periDark, -0.5 + i * 0.065, 0.215, 0.148);
  // back: vents, a dial with a pointer, and the widget's own symbol
  for (const i of [0, 1, 2]) add(bean(0.3 - i * 0.05, 0.042, 0.05, 4), COL.periDark, 0.17, 0.5 - i * 0.075, -0.135);
  add(dish([[0, 0], [0.1, 0], [0.1, 0.025], [0, 0.025]], { seg: 14, fillet: 0.015, steps: 1 }), COL.peri, 0.17, 0.68, -0.132, { r: [0, Math.PI, 0] });
  add(dish([[0, 0], [0.066, 0], [0.056, 0.045], [0, 0.05]], { seg: 12, fillet: 0.018, steps: 1 }), knob, 0.17, 0.68, -0.147, { r: [0, Math.PI, 0] });
  add(rbox(0.022, 0.06, 0.02, 0.008, { seg: 1 }), COL.cream, 0.17, 0.685, -0.198, { r: [0, 0, 0] });
  add(dish([[0, 0], [0.18, 0], [0.18, 0.03], [0, 0.03]], { seg: 18, fillet: 0.018, steps: 1 }), accent, -0.2, 0.57, -0.13, { r: [0, Math.PI, 0] });
  for (const g of badge) add(g, COL.cream, -0.2, 0.57, -0.166, { r: [0, Math.PI, 0] });
  // feet: splayed stubs in socks; they stay upright while the set leans
  for (const s of [-1, 1]) {
    m.add(loft([[0, 0.1, 0.135, 0, 2.5, s * 0.05], [0.03, 0.115, 0.15, 0, 2.5, s * 0.045], [0.08, 0.1, 0.125, 0, 2.5, s * 0.025], [0.15, 0.085, 0.1, 0, 3, 0], [0.2, 0.085, 0.09, 0, 3, 0]], { seg: 12, rings: 5, capB: false }), mat, { p: [s * 0.4, 0, 0], tone: COL.peri });
    m.add(loft([[0, 0.1, 0.13, 0, 2.5, s * 0.05], [0.015, 0.125, 0.16, 0, 2.5, s * 0.05], [0.05, 0.12, 0.155, 0, 2.5, s * 0.045], [0.06, 0.1, 0.13, 0, 2.5, s * 0.04]], { seg: 12, rings: 3 }), mat, { p: [s * 0.4, 0, 0], tone: COL.tang });
  }
  // rabbit ears on one node, so they can shiver together
  if (antennae.length) {
    const ears = m.node('ears', P(0, 0.97, -0.03), tv);
    for (const [x, dx, h, tip = accent] of antennae) {
      m.add(cyl(0.05, 0.068, 0.09, { seg: 10, bevel: 0.02 }), mat, { in: ears, p: [x, -0.03, 0], tone: COL.periDark });
      m.add(tube([[x, 0.03, 0], [x + dx * 0.4, 0.03 + h * 0.5, 0], [x + dx, h, 0]], 0.02, 0.02, { seg: 6, rings: 4 }), mat, { in: ears, tone: COL.peri });
      m.add(ball(0.055, 8, 6), mat, { in: ears, p: [x + dx, h, 0], tone: tip });
    }
  }
  return { tv, add, mat, at: P };
}
// Small shiver of the ears; k = strength
export const shiver = (group, t, k = 1) => { const e = group.getObjectByName('ears'); k = Math.min(k, 1.8); if (e) e.rotation.set(Math.sin(t * 3.1) * 0.03 * k, 0, Math.sin(t * 4.3) * 0.035 * k); };
// 0..1..0 hop
export const hop = (u) => (u <= 0 || u >= 1 ? 0 : 4 * u * (1 - u));
export const backOut = (x) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
export const HUD = { family: 'Mode kit', size: [1.4, 1.25, 0.3] };
export const zone = [{ type: 'box', size: [1.36, 1.2, 0.34], pos: [0, 0, 0], sensor: true, note: 'nothing solid: the game hides this set while you play, so you walk straight through' }];
