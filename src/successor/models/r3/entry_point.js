import { THREE, Model, M, V3, lathe, tube, extrude, smooth, sstep, mix, clamp, paint, picture, css, rng, TAU } from '../worldkit.js';
import { crisp, hue, blend, lay } from './_gates_craft.js';
// Round 3: an arrival mat with a doorbell. A bent-wood tray, round behind and pointed in front, so the outline itself says "that way".
// In it a woven mat edged with rope, with an arrow and the two shoe prints of whoever is about to stand there. The bell hangs from a crook that also reaches forward.
const PINK = 0xf2588f, WOOD = 0xc07a45, CREAM = 0xfff3dc;
const R = 0.62, CZ = -0.08, TIP = 0.768, PHI = Math.acos(R / TIP), HX = 0.5, HZ = -0.5; // round part, its centre, distance to the point, where the straight sides begin, the bell post
const NA = 14;
// one side of the outline, back to tip: [x, z] about the centre for the outer edge. Every inner edge is the same outline, smaller.
const HALF = [...Array.from({ length: NA + 1 }, (_, i) => { const a = Math.PI - i / NA * (Math.PI - PHI); return [Math.sin(a) * R, Math.cos(a) * R]; }), [Math.sin(PHI) * R / 2, (Math.cos(PHI) * R + TIP) / 2], [0, TIP]];
const LEN = [0]; for (let i = 1; i < HALF.length; i++) LEN.push(LEN[i - 1] + Math.hypot(HALF[i][0] - HALF[i - 1][0], HALF[i][1] - HALF[i - 1][1]));
const TOTAL = LEN[LEN.length - 1], JOINT = LEN[NA] / TOTAL;
const at = (i, d, y, s) => { const k = (R - d) / R; return V3(HALF[i][0] * k * s, y, HALF[i][1] * k + CZ); };
// run a cross-section [distance in from the edge, height, u] round the whole outline, mitred at the point
function run(profile, vk = 1, on = false) { // on: the picture runs on round the back instead of mirroring
  const pos = [], uv = [];
  for (const s of [1, -1]) for (let i = 0; i < HALF.length - 1; i++) for (let j = 0; j < profile.length - 1; j++) {
    const [p, q] = [profile[j], profile[j + 1]], a = [at(i, p[0], p[1], s), p[2], LEN[i]], b = [at(i + 1, p[0], p[1], s), p[2], LEN[i + 1]], c = [at(i + 1, q[0], q[1], s), q[2], LEN[i + 1]], d = [at(i, q[0], q[1], s), q[2], LEN[i]];
    for (const [P, u, l] of s < 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) { pos.push(P.x, P.y, P.z); uv.push(u, l / TOTAL * vk * (on ? s : 1)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
// filled outline at inset d, domed by `rise`
function fill(d, y, rise, up = 1) {
  const pos = [], K = rise ? [1, 0.72, 0.36, 0] : [1, 0], P = (i, k, s) => { const v = at(i, d, 0, s); return V3(v.x * k, y + rise * (1 - k * k * k), (v.z - CZ) * k + CZ); };
  for (const s of [1, -1]) for (let i = 0; i < HALF.length - 1; i++) for (let j = 0; j < K.length - 1; j++) {
    const a = P(i, K[j], s), b = P(i + 1, K[j], s), c = P(i + 1, K[j + 1], s), e = P(i, K[j + 1], s), T = K[j + 1] ? [a, b, c, a, c, e] : [a, b, c];
    for (let t = 0; t < T.length; t += 3) { const [x, y0, z] = T.slice(t, t + 3); for (const v of s * up < 0 ? [x, y0, z] : [x, z, y0]) pos.push(v.x, v.y, v.z); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
// folded brass plate over the mitre at the point: outside, lip, top and inside, with its own thickness
const TRAY = [[0, 0, 0], [0.012, 0.1, 0.31], [0.03, 0.12, 0.41], [0.1, 0.12, 0.83], [0.113, 0.107, 0.88], [0.113, 0.05, 1]];
function plate() {
  const pos = [], uv = [], T = 0.011, O = [[-T, 0.012], [0.012 - T, 0.1 + T * 0.4], [0.03 - T * 0.3, 0.12 + T], [0.1, 0.12 + T], [0.113, 0.107]], I = [[0, 0.012], ...TRAY.slice(1, 5).map((q) => q.slice(0, 2))];
  const P = (d, y, w, s) => { const k = (R - d) / R, a = HALF[HALF.length - 1], b = HALF[NA]; return V3(mix(a[0], b[0], w) * k * s, y, mix(a[1], b[1], w) * k + CZ); }, W = 0.42;
  const quad = (a, b, c, d, s, U, j) => { const E = [U[0], U[1], U[1], U[0]], V = [j === 2 ? 0.05 : 0.02, j === 2 ? 0.05 : 0.02, j === 2 ? 0.95 : 0.02, j === 2 ? 0.95 : 0.02]; for (const i of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) uv.push(E[i], V[i]); for (const v of s > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) pos.push(v.x, v.y, v.z); };
  for (const s of [1, -1]) for (let j = 0; j < 4; j++) {
    quad(P(...O[j], W, s), P(...O[j], 0, s), P(...O[j + 1], 0, s), P(...O[j + 1], W, s), s, [0.995, 0.505], j);
    quad(P(...I[j], W, s), P(...O[j], W, s), P(...O[j + 1], W, s), P(...I[j + 1], W, s), s, [0.98, 0.98], 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
// ---------------------------------------------------------------- paint
const hex = (c) => new THREE.Color(c).getHexString();
// wood for the tray: across = outer side, lip, top, lip, inner side; along = back joint to the point
const woodTex = (c) => picture('entry_point_wood' + hex(c), 128, 512, (g, w, h) => {
  const dark = blend(c, 0x4a1c2e, 0.5), light = blend(c, 0xffd796, 0.42), R0 = rng(41);
  g.fillStyle = css(c); g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const x = R0() * w, y = R0() * h, l = 90 + R0() * 190, b = (R0() - 0.5) * 9; g.strokeStyle = css(R0() < 0.55 ? dark : light, 0.24 + R0() * 0.2); g.lineWidth = 2 + R0() * 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b, y + l / 2, x, y + l); g.stroke(); }
  const q = g.createLinearGradient(0, 0, w, 0); for (const [t, k, a] of [[0, dark, 0.7], [0.12, dark, 0.25], [0.24, dark, 0], [0.32, light, 0.95], [0.4, light, 0.9], [0.44, light, 0.15], [0.7, light, 0], [0.8, dark, 0.15], [0.85, light, 0.55], [0.9, dark, 0.6], [1, dark, 0.9]]) q.addColorStop(t, css(k, a)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (const v of [0, JOINT]) { const y = h * (1 - v); g.fillStyle = css(light, 0.6); g.fillRect(0, v ? y - 8 : y - 6, w, 3); g.fillStyle = css(blend(dark, 0x2a1020, 0.4)); g.fillRect(0, v ? y - 5 : y - 3, w, v ? 5 : 3); // joint between two pieces, and the two pegs that hold it
    if (v) for (const k of [-19, 15]) { g.fillStyle = css(dark, 0.9); g.beginPath(); g.ellipse(w * 0.62, y + k, 8, 4.6, 0, 0, TAU); g.fill(); g.fillStyle = css(light, 0.9); g.beginPath(); g.ellipse(w * 0.61, y + k - 0.8, 5.6, 3, 0, 0, TAU); g.fill(); } }
});
const S = 1.2, Z0 = 0.05; // the mat picture covers S x S metres; up in the picture is forward
const ARROW = [[0.065, -0.43], [0.065, 0.04], [0.33, 0.04], [0, 0.4], [-0.33, 0.04], [-0.065, 0.04], [-0.065, -0.43]]; // runs between the feet
const matTex = (c) => picture('entry_point_mat' + hex(c), 512, 512, (g, w, h) => {
  const k = w / S, X = (x) => w / 2 - x * k, Y = (z) => h / 2 - (z - Z0) * k, deep = blend(c, 0x6a1a78, 0.42), light = blend(c, 0xffd0b8, 0.4);
  g.fillStyle = css(c); g.fillRect(0, 0, w, h);
  const path = (o = 0) => { g.beginPath(); ARROW.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(z) + o)); g.closePath(); };
  const shoe = (q) => { const p = (x, y) => [x * k, -y * k]; g.beginPath(); g.moveTo(...p(-0.05, -0.15)); g.bezierCurveTo(...p(-0.05, -0.215), ...p(0.052, -0.215), ...p(0.052, -0.15)); g.bezierCurveTo(...p(0.05, -0.05), ...p(0.088, 0), ...p(0.08, 0.09)); g.bezierCurveTo(...p(0.07, 0.2), ...p(-0.06, 0.2), ...p(-0.068, 0.08)); g.bezierCurveTo(...p(-0.07, 0), ...p(-0.048, -0.06), ...p(-0.05, -0.15)); g.closePath(); };
  // every light mark: a dark edge below and behind, then the cream yarn
  const mark = (draw, fill) => { g.lineJoin = 'round'; g.save(); g.shadowColor = css(deep, 0.8); g.shadowBlur = 10; g.strokeStyle = css(deep); g.lineWidth = 9; draw(); g.stroke(); g.restore(); g.fillStyle = css(fill); draw(); g.fill(); };
  mark(path, CREAM);
  for (const s of [1, -1]) { g.save(); g.translate(X(s * 0.2), Y(-0.17)); g.rotate(s * -0.12); g.scale(-s, 0.94); mark(shoe, blend(c, CREAM, 0.6)); g.strokeStyle = css(deep, 0.75); g.lineWidth = 7; g.beginPath(); g.moveTo(-0.06 * k, 0.075 * k); g.lineTo(0.06 * k, 0.075 * k); g.stroke(); g.restore(); } // heel line
  // weave: broad cords across, each lit on top and dark below, with a soft over-and-under
  const n = 30, r = h / n; for (let j = 0; j < n; j++) { const y = j * r; g.fillStyle = css(deep, 0.2); g.fillRect(0, y + r - 5, w, 5); g.fillStyle = css(0xffffff, 0.16); g.fillRect(0, y + 2, w, 4); for (let i = -1; i < 40; i++) { const x = (i + (j % 2) / 2) * w / 40; g.strokeStyle = css(deep, 0.07); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + r - 3); g.lineTo(x + 6, y + 3); g.stroke(); } }
  // the tray and rope shade the edge of the mat
  const e = (d) => { g.beginPath(); const q = [...HALF.map((_, i) => at(i, d, 0, 1)), ...HALF.map((_, i) => at(i, d, 0, -1)).reverse()]; q.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](X(v.x), Y(v.z))); g.closePath(); };
  for (const [lw, a] of [[70, 0.12], [46, 0.16], [26, 0.25]]) { g.strokeStyle = css(deep, a); g.lineWidth = lw; e(0.13); g.stroke(); }
  // spare corner: the cloth that hangs from the bell, with a cream hem
  g.fillStyle = css(c); g.fillRect(0, 0, 88, 150); const t = g.createLinearGradient(0, 0, 0, 60); t.addColorStop(0, css(deep, 0.75)); t.addColorStop(1, css(deep, 0)); g.fillStyle = t; g.fillRect(0, 0, 88, 60); g.fillStyle = css(light, 0.35); g.fillRect(12, 0, 10, 150);
  g.strokeStyle = css(CREAM); g.lineWidth = 13; g.beginPath(); g.moveTo(-4, 119); g.lineTo(44, 98); g.lineTo(92, 119); g.stroke();
});
const ropeTex = () => paint('entry_point_rope', 64, 64, 0, (g, w, h) => { g.fillStyle = '#fff3dc'; g.fillRect(0, 0, w, h); g.lineCap = 'butt'; for (let i = -1; i < 3; i++) { const y = i * 64; g.strokeStyle = '#c98f7c'; g.lineWidth = 11; g.beginPath(); g.moveTo(-10, y + 74); g.lineTo(74, y - 10); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.beginPath(); g.moveTo(-10, y + 98); g.lineTo(74, y + 14); g.stroke(); } });
// brass: left part goes round turned shapes (sky, warm body, dark band), right part is the folded plate with two pins on each side
const brassTex = () => paint('entry_point_brass', 256, 64, 0, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 128, 0); for (const [t, k] of [[0, '#ffc545'], [0.1, '#ffdf78'], [0.2, '#f3a837'], [0.27, '#cf7c2e'], [0.35, '#f7b13b'], [0.42, '#ffd863'], [0.46, '#fff3b4'], [0.51, '#ffd45a'], [0.64, '#f9b83e'], [0.74, '#d08030'], [0.8, '#f0a638'], [0.9, '#ffd65e'], [1, '#ffc545']]) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, 0, 128, h);
  const p = g.createLinearGradient(128, 0, 256, 0); for (const [t, k] of [[0, '#fff0a8'], [0.07, '#ffd052'], [0.45, '#f2ab38'], [0.55, '#ffd65e'], [0.72, '#ffe58e'], [0.8, '#f7b840'], [0.93, '#e2912f'], [0.94, '#fff0b0'], [1, '#fff0b0']]) p.addColorStop(t, k); g.fillStyle = p; g.fillRect(128, 0, 128, h);
  g.fillStyle = '#a3542a'; g.beginPath(); g.ellipse(224, 33, 9, 8, 0, 0, TAU); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.ellipse(223, 31, 7, 6, 0, 0, TAU); g.fill();
}, { repeat: false });
const pipe = (...a) => { const g = tube(...a), u = g.attributes.uv; let m = 0; for (let i = 0; i < u.count; i++) m = Math.max(m, u.getX(i)); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / m * 0.49 + 0.004, 0.5); return g; };
const turned = (g) => { const n = g.attributes.uv, p = g.attributes.position; if (g.index) return turned(g.toNonIndexed()); for (let i = 0; i < p.count; i += 3) { const a = [0, 1, 2].map((j) => Math.hypot(p.getX(i + j), p.getZ(i + j)) < 1e-4 ? null : Math.atan2(p.getX(i + j), p.getZ(i + j)) / TAU + 0.5), f = a.filter((x) => x != null), hi = Math.max(...f), lo = Math.min(...f); for (let j = 0; j < 3; j++) { let u = a[j] ?? (hi - lo > 0.5 ? 0 : (hi + lo) / 2); if (hi - lo > 0.5 && u < 0.5) u += 1; n.setXY(i + j, clamp(u > 1 ? 1 : u, 0, 1) * 0.496 + 0.002, 0.5); } } return g; };
const brassHue = (g, low = -1, high = 1) => hue(g, (p, n) => blend(blend(0xffffff, 0xc4703c, 0.45 * sstep(0.1, -0.9, n.y)), 0x9a4a30, 0.3 * (1 - sstep(low, high, p.y))));

function build(opts = {}) {
  const c = { mat: PINK, wood: WOOD, ...(opts.colors || {}) }, m = new Model(), wood = M(0xffffff, { tex: woodTex(c.wood) }), brass = M(0xffffff, { kind: 'metal', tex: brassTex(), reflect: 0.32, emissive: 0x8a3a00, glow: 0.3 });
  // tray: outer side, narrow lips, flat top, inner side
  m.add(crisp(run(TRAY)), wood, { ao: false });
  m.add(lay(fill(0, 0, 0, -1), (p) => [0.55 + p.x * 0.2, p.z * 0.4 + 0.4]), wood, { ao: false, shade: 0.6 });
  m.add(brassHue(crisp(plate()), 0, 0.1), brass, { ao: false });
  // rope laid in the groove, then the mat
  const rope = Array.from({ length: 6 }, (_, i) => { const a = Math.PI * (1.15 - 1.3 * i / 5); return [0.142 + Math.cos(a) * 0.032, 0.092 + Math.sin(a) * 0.036, i / 5]; });
  m.add(smooth(run(rope, 22, true), 0.2), M(0xffffff, { tex: ropeTex() }), { ao: false });
  m.add(lay(smooth(fill(0.15, 0.078, 0.035), 0), (p) => [0.5 - p.x / S, 0.5 + (p.z - Z0) / S]), M(0xffffff, { tex: matTex(c.mat) }), { ao: false });
  // bell post: a block let into the tray, a turned post, a brass collar and crook
  const wv = (g) => lay(g, (p, n) => [Math.abs(n.y) > 0.8 ? 0.6 : 0.5 + 0.12 * Math.sin(Math.atan2(p.x, p.z)), 0.1 + p.y * 0.5]);
  m.add(wv(crisp(lathe([[0, 0], [0.13, 0], [0.123, 0.15], [0.105, 0.17], [0.05, 0.17]], { seg: 12, fillet: 0 }))), wood, { p: [HX, 0, HZ] });
  m.add(wv(lathe([[0.056, 0.1], [0.046, 0.6], [0.04, 0.98]], { seg: 10, fillet: 0 })), wood, { p: [HX, 0, HZ], ao: false });
  m.add(brassHue(turned(crisp(lathe([[0.056, 0.17], [0.085, 0.17], [0.085, 0.205], [0.072, 0.23], [0.05, 0.23]], { seg: 10, fillet: 0 }))), 0.1, 0.25), brass, { p: [HX, 0, HZ], ao: false });
  m.add(brassHue(turned(crisp(lathe([[0.04, 0.93], [0.062, 0.945], [0.062, 0.99], [0.026, 1.03]], { seg: 10, fillet: 0 }))), 0.8, 1), brass, { p: [HX, 0, HZ], ao: false });
  m.add(brassHue(pipe([[0, 1, 0], [0, 1.16, 0], [0, 1.31, 0.07], [0, 1.36, 0.19], [0, 1.3, 0.3], [0, 1.22, 0.3]], 0.026, 0.026, { seg: 6, rings: 11, caps: false, up: V3(1, 0, 0) }), 1, 1.2), brass, { p: [HX, 0, HZ], ao: false });
  // bell: turned, with a lip you can see the thickness of
  const bell = m.node('bell', [HX, 1.225, HZ + 0.3]);
  m.add(brassHue(turned(lathe([[0.125, -0.25], [0.158, -0.275, 0], [0.17, -0.25, 0], [0.14, -0.2, 0], [0.128, -0.196, 0], [0.108, -0.12], [0.096, -0.05], [0.062, -0.01], [0.022, 0.008]], { seg: 16, fillet: 0, cos: 0.75 })), -0.42, -0.16), brass, { in: bell, ao: false });
  m.add(lathe([[0, -0.03], [0.07, -0.07], [0.125, -0.25]].reverse(), { seg: 16, fillet: 0 }), M(0x8a4a2c, { side: THREE.BackSide }), { in: bell, ao: false });
  const tag = m.node('tag', [0, -0.2, 0], bell);
  m.add(lay(smooth(extrude([[-0.07, -0.33], [0, -0.28], [0.07, -0.33], [0.05, -0.02], [-0.05, -0.02]], 0.03, { bevel: 0.006, round: 0.01, steps: 1, bseg: 1 }), 0.5), (p) => [(44 + p.x * 560) / 512, 1 + p.y * 440 / 512]), M(0xffffff, { tex: matTex(c.mat) }), { in: tag, ao: false });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'entry_point', label: 'Entrance', family: 'Level flow', size: [1.4, 0.3, 1.4], build,
  palette: [{ key: 'mat', label: 'Mat', design: '#f2588f', shades: [] }, { key: 'wood', label: 'Wood', design: '#c07a45', shades: [] }],
  // a slow sway as if the door behind it had just closed; the cloth follows a little late
  animate(g, t) { const b = g.getObjectByName('bell'), k = g.getObjectByName('tag'); if (!b) return; const s = (x) => Math.sin(x * TAU / 3) * 0.12 + Math.sin(x * TAU / 6) * 0.05; b.rotation.x = s(t); k.rotation.x = s(t - 0.4) * 1.7 - s(t); },
  variants: [],
  hitbox: [{ type: 'box', size: [1.4, 0.3, 1.4], pos: [0, 0, 0], sensor: true, note: 'maker marker, hidden and not solid in play' }],
  notes: 'An arrival mat with a doorbell. The wooden tray comes to a brass point, and the arrow runs between two shoe prints, so it shows where Pip stands and which way he faces. The bell sways gently; it is a marker for the maker and is hidden in play, as before.',
};
