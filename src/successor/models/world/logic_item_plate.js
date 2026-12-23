// Item Detector Plate: a padded weighing tray. A star shaped dish is sunk in a quilted cushion; a little dial on the front swings when something is put down.
import { Model, M, THREE, V3, TAU, clamp, mix, extrude, lathe, starPts, tube, skinGrid, ball, picture, roundPath } from '../worldkit.js';
import { wood, enamel, lit, squareTurn, squircle, thump, HONEY, HONEY_DARK, CREAM, LIT } from './_logicfloor.js';

const SEG = 60, TRAY = [[1.02, 0.002], [1.075, 0.012], [1.1, 0.1, 0.06], [1.085, 0.155, 0.045], [0.99, 0.155, 0.04], [0.955, 0.07, 0.02]];
// polar radius of a fat rounded star (tip to the back), scaled by k
const STAR = (() => { const P = roundPath(starPts(0.68, 0.4).map(([x, y]) => [x, y, 0.16]), 0.1, 6), N = 360, o = [];
  for (let i = 0; i < N; i++) { const a = i / N * TAU, dx = Math.sin(a), dy = -Math.cos(a); let best = 0.5; for (let j = 0; j < P.length; j++) { const [x1, y1] = P[j], [x2, y2] = P[(j + 1) % P.length], ex = x2 - x1, ey = y2 - y1, det = dx * -ey + dy * ex; if (Math.abs(det) < 1e-9) continue; const r = (x1 * -ey + y1 * ex) / det, s = (dx * y1 - dy * x1) / det; if (r > 0 && s >= -1e-6 && s <= 1.000001) best = r; } o.push(best); } return (a) => o[((Math.round(a / TAU * N) % N) + N) % N]; })();
const star = (a, k = 0) => { const r = STAR(a) + k; return [Math.sin(a) * r, Math.cos(a) * r]; }; // a = 0 faces +z; the tip looks to -z
const starFloor = (y, k) => skinGrid(SEG, 1, (u, v) => { const [x, z] = star(u * TAU, k); return V3(x * (1 - v) + 1e-4 * Math.sin(u * TAU) * v, y, z * (1 - v) + 1e-4 * Math.cos(u * TAU) * v); });
const DIAL = [0, 0.205, 1.08], TILT = 0.22;
const face = () => picture('logic_item_dial', 128, 64, (g, w, h) => { g.fillStyle = '#fff6df'; g.fillRect(0, 0, w, h); const c = w / 2; for (const [a, b, q] of [[1, 1.34, '#9fd3ff'], [1.34, 1.66, '#ffe07a'], [1.66, 2, '#ffb52e']]) { g.fillStyle = q; g.beginPath(); g.arc(c, h, 60, a * Math.PI, b * Math.PI); g.arc(c, h, 34, b * Math.PI, a * Math.PI, true); g.fill(); } g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 10; g.lineTo(c + 41 + Math.cos(a) * r, h - 21 + Math.sin(a) * r); } g.fill(); });

export function poseItemPlate(g, k) {
  const p = g.getObjectByName('pad'), n = g.getObjectByName('needle'), l = g.getObjectByName('starLit'); if (p) p.scale.y = mix(1, 0.8, k); if (n) n.rotation.y = mix(1.05, -1.05, k); if (l) l.visible = k > 0.5; const o = g.getObjectByName('sample'); if (o) o.position.y = k > 0 ? mix(0.75, 0.1, Math.min(1, k)) : 0.75;
}
export default {
  id: 'logic_item_plate', label: 'Item Detector Plate', family: 'Logic', size: [2.2, 0.2, 2.2],
  build({ state, demo = state !== 'empty', color = 0x4aa6f7 } = {}) {
    const m = new Model(), W = wood(), E = enamel(), cloth = M(0xffffff, { tex: 'paint' }), pad = m.node('pad'), L = m.node('starLit');
    m.add(squareTurn(TRAY, { along: true, e: 4 }), W, { tone: HONEY });
    m.add(squareTurn([[0, 0.003], [1.03, 0.003]], { seg: 24, steps: 1, e: 4 }), W, { tone: HONEY_DARK, ao: false });
    // quilted cushion from the star's edge out to the tray, one puff between each pair of seams
    const R = 11; m.add(skinGrid(SEG, R, (u, v) => { const a = u * TAU, f = clamp((v * R - 1) / (R - 1)), [x0, z0] = star(a, v === 0 ? -0.012 : 0), [x1, z1] = squircle(a, 0.968, 0.968, 4), seam = Math.pow(Math.abs(Math.cos(a * 2.5)), 0.45);
      const y = v === 0 ? 0.07 : 0.108 + Math.pow(Math.sin(Math.PI * clamp(0.1 + f * 0.86)), 0.7) * mix(0.012, 0.088, seam); return V3(mix(x0, x1, f), y, mix(z0, z1, f)); }), cloth, { in: pad, tone: color, ao: false, shade: (x, y) => mix(0.72, 1.04, clamp((y - 0.1) / 0.075)) });
    m.add(tube(Array.from({ length: SEG }, (_, i) => { const [x, z] = star(i / SEG * TAU, 0.012); return V3(x, 0.128, z); }), 0.036, 0.03, { closed: true, seg: 6, rings: SEG }), cloth, { in: pad, tone: CREAM, ao: false });
    m.add(starFloor(0.088, 0), E, { tone: 0xb97a3e, ao: false }); m.add(starFloor(0.094, 0), lit(), { in: L, tone: LIT, ao: false, shadow: false });
    for (let i = 0; i < 4; i++) { const [x, z] = squircle((i + 0.5) * Math.PI / 2, 1.0, 1.0, 4); m.add(lathe([[0.125, 0], [0.125, 0.03, 0.02], [0.095, 0.045, 0.02], [0.085, 0.085, 0.05], [0, 0.1]], { seg: 12, fillet: 0.02, steps: 2 }), E, { p: [x, 0.135, z], tone: 0xffc233, ao: false }); }
    m.add(starFloor(0.097, -0.13), E, { tone: 0xdca45a, ao: false }); m.add(starFloor(0.101, -0.13), lit(), { in: L, tone: 0xfff29a, ao: false, shadow: false });
    // the scale's dial: a half moon standing on the front rim, tipped towards the player
    const D = m.node('dial', DIAL, m.root, [TILT, 0, 0]), half = (r, y) => [[-r, y, 0.04], [r, y, 0.04], ...Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, 0]; })];
    m.add(extrude(half(0.36, -0.1), 0.2, { bevel: 0.035, bseg: 2 }).rotateX(-Math.PI / 2).translate(0, -0.1, 0).rotateX(TILT), W, { p: DIAL, tone: HONEY, ao: false });
    m.add(new THREE.CircleGeometry(0.29, 18, 0, Math.PI).rotateX(-Math.PI / 2), M(0xffffff, { tex: face(), glow: 0.25 }), { in: D, p: [0, 0.006, 0.0], ao: false });
    const n = m.node('needle', [0, 0.01, -0.02], D);
    m.add(extrude([[-0.035, 0, 0.01], [0.035, 0, 0.01], [0.016, 0.235, 0.012], [-0.016, 0.235, 0.012]], 0.03, { bevel: 0.01, bseg: 1, steps: 1 }).rotateX(-Math.PI / 2), E, { in: n, p: [0, 0.018, 0], tone: 0xe8322f, ao: false });
    m.add(lathe([[0.065, 0], [0.055, 0.045], [0, 0.055]], { seg: 10, fillet: 0.02, steps: 1 }), E, { in: n, tone: 0xe8322f, ao: false });
    // something to weigh, for the gallery only: a striped toy ball
    if (demo) { const o = m.node('sample', [0, 0.1, 0.02]), bg = ball(0.4, 18, 12).toNonIndexed(), P = bg.attributes.position, col = new Float32Array(P.count * 3), q = new THREE.Color();
      for (let i = 0; i < P.count; i += 3) { const x = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, y = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, z = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3; q.set(Math.abs(y) > 0.37 ? 0xffcf21 : Math.floor((Math.atan2(z, -x) / TAU + 1) * 6) % 2 ? 0xfff4de : 0xf2467c); for (let j = 0; j < 3; j++) q.toArray(col, (i + j) * 3); }
      bg.setAttribute('color', new THREE.BufferAttribute(col, 3)); m.add(bg.rotateX(0.35).rotateZ(0.25), E, { in: o, p: [0, 0.395, 0], ao: false }); }
    const g = m.done({ ao: 0.45 }); poseItemPlate(g, state === 'holding' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { poseItemPlate(g, state === 'holding' ? 1 : state === 'empty' ? 0 : thump(t, 3.6, 1.2, 2.8)); },
  variants: [{ label: 'Empty', opts: { state: 'empty' } }, { label: 'Holding something', opts: { state: 'holding' } }],
  hitbox: [{ type: 'box', size: [2.2, 0.1, 2.2], note: 'low step, same height as before; items rest on it' }],
  notes: 'A padded weighing tray for things, not for boots. A star shaped dish is sunk into a quilted blue cushion in a honey wood frame, with a little dial on the front rim. Put something down and the cushion gives, the needle swings over to the star, and the star lights up warm yellow. The tray is a low solid step at the same height as the old one. The ball is only there to show how it works.',
};
