import { THREE, Model, M, V3, lathe, skinGrid, smooth, sstep, mix, clamp, paint, picture, css, rng, TAU } from '../worldkit.js';
import { crisp, hue, blend, lay } from './_gates_craft.js';
// Round 3: an arrival mat with a doorbell. A bent-wood tray, round behind and pointed in front, so the outline itself says "that way".
// In it a woven mat edged with rope, with an arrow and the two shoe prints of whoever is about to stand there. The bell hangs from a crook that also reaches forward.
const PINK = 0xf2588f, WOOD = 0xc07a45, CREAM = 0xfff3dc;
const R = 0.62, CZ = -0.08, TIP = 0.768, PHI = Math.acos(R / TIP), HA = Math.atan2(0.5, -0.42), HR = 0.65, HX = Math.sin(HA) * HR, HZ = Math.cos(HA) * HR + CZ; // round part, its centre, distance to the point, where the straight sides begin, the bell post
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
const TRAY = [[0, 0, 0], [0.012, 0.1, 0.31], [0.03, 0.12, 0.41], [0.1, 0.12, 0.83], [0.122, 0.098, 0.92]];
function plate() {
  const pos = [], uv = [], T = 0.011, O = [[-T, 0.012], [0.012 - T, 0.1 + T * 0.4], [0.03 - T * 0.3, 0.12 + T], [0.1, 0.12 + T], [0.113, 0.107]], I = [[0, 0.012], ...TRAY.slice(1, 4).map((q) => q.slice(0, 2)), [0.113, 0.107]];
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
// One sheet of wood, in pixels: 0-128 the tray (across = outer side, lip, top, inner lip; up = back joint to the point), 128-224 the post, 224-384 the bracket (end grain above, sides below)
const WW = 384, WH = 512, wuv = (x, y) => [x / WW, 1 - y / WH];
const woodTex = (c) => picture('entry_point_wood' + hex(c), WW, WH, (g) => {
  const dark = blend(c, 0x4a1c2e, 0.5), deep = blend(dark, 0x2a1020, 0.4), light = blend(c, 0xffd796, 0.42), R0 = rng(41), h = WH;
  const zone = (x, y, w, hh, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); g.translate(x, y); g.fillStyle = css(c); g.fillRect(0, 0, w, hh); fn(w, hh); g.restore(); };
  const grain = (w, hh, n, l0, l1) => { g.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = R0() * w, y = R0() * hh * 1.2 - hh * 0.2, l = l0 + R0() * l1, b = (R0() - 0.5) * 9; g.strokeStyle = css(R0() < 0.55 ? dark : light, 0.24 + R0() * 0.2); g.lineWidth = 2 + R0() * 4; for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + b, y + l / 2, x + o, y + l); g.stroke(); } } };
  // the same strokes with pointed ends, for the post and the bracket, whose pixels are taller than wide
  const fibre = (w, hh, n, l0, l1, t) => { for (let i = 0; i < n; i++) { const x = (i + R0() * 0.8) / n * w, y = R0() * (hh + l0) - l0, l = l0 + R0() * l1, b = (R0() - 0.5) * 5, k = (0.6 + R0() * 0.8) * t; g.fillStyle = css(i % 3 ? dark : light, 0.34 + R0() * 0.2); for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + b + k, y + l / 2, x + o, y + l); g.quadraticCurveTo(x + o + b - k, y + l / 2, x + o, y); g.fill(); } } };
  const wash = (x0, y0, x1, y1, w, hh, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, k, a] of stops) q.addColorStop(t, css(k, a)); g.fillStyle = q; g.fillRect(0, 0, w, hh); };
  zone(0, 0, 128, h, (w) => {
    grain(w, h, 26, 90, 190);
    wash(0, 0, w, 0, w, h, [[0, dark, 0.7], [0.12, dark, 0.25], [0.24, dark, 0], [0.32, light, 0.95], [0.4, light, 0.9], [0.44, light, 0.15], [0.7, light, 0], [0.8, dark, 0.15], [0.85, light, 0.55], [0.9, dark, 0.6], [1, dark, 0.9]]);
    for (const v of [0, JOINT]) { const y = h * (1 - v); g.fillStyle = css(light, 0.6); g.fillRect(0, v ? y - 8 : y - 6, w, 3); g.fillStyle = css(deep); g.fillRect(0, v ? y - 5 : y - 3, w, v ? 5 : 3); // joint between two pieces, and the two pegs that hold it
      if (v) for (const k of [-19, 15]) { g.fillStyle = css(dark, 0.9); g.beginPath(); g.ellipse(w * 0.62, y + k, 8, 4.6, 0, 0, TAU); g.fill(); g.fillStyle = css(light, 0.9); g.beginPath(); g.ellipse(w * 0.61, y + k - 0.8, 5.6, 3, 0, 0, TAU); g.fill(); } }
  });
  // post: long grain, in the shade of the upper collar, then a light worn edge, and dark where it goes into its foot
  zone(128, 0, 96, h, (w, hh) => { fibre(w, hh, 15, 190, 300, 3); wash(0, 0, 0, hh, w, hh, [[0, deep, 0.75], [0.055, dark, 0.55], [0.075, light, 0.85], [0.12, light, 0.45], [0.3, light, 0], [0.62, dark, 0], [0.88, dark, 0.6], [1, deep, 0.85]]); });
  // bracket: end grain on top, sides below with a light top edge and a dark foot
  zone(224, 0, 160, 160, (w, hh) => { g.fillStyle = css(light, 0.55); g.fillRect(0, 0, w, hh); for (let r = 116, i = 0; r > 8; r -= 15, i++) { g.strokeStyle = css(dark, i % 2 ? 0.42 : 0.62); g.lineWidth = i % 2 ? 3 : 5; g.beginPath(); g.ellipse(w * 0.5, hh * 0.5, r * 1.04, r * 0.94, 0.3, 0, TAU); g.stroke(); } });
  zone(224, 384, 160, 128, (w, hh) => { fibre(w, hh, 20, 60, 90, 2.2); wash(0, 0, 0, hh, w, hh, [[0, light, 1], [0.13, light, 0.95], [0.18, light, 0.3], [0.4, light, 0], [0.55, dark, 0.05], [0.85, dark, 0.65], [1, deep, 0.9]]); });
});
const S = 1.2, Z0 = 0.05; // the mat picture covers S x S metres; up in the picture is forward
const ARROW = [[0.047, -0.43], [0.047, 0.06], [0.335, 0.06], [0, 0.42], [-0.335, 0.06], [-0.047, 0.06], [-0.047, -0.43]]; // runs between the feet
const matTex = (c) => picture('entry_point_mat' + hex(c), 512, 512, (g, w, h) => {
  const k = w / S, X = (x) => w / 2 - x * k, Y = (z) => h / 2 - (z - Z0) * k, deep = blend(c, 0x6a1a78, 0.42), light = blend(c, 0xffd0b8, 0.4);
  g.fillStyle = css(c); g.fillRect(0, 0, w, h);
  const path = (o = 0) => { g.beginPath(); ARROW.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(z) + o)); g.closePath(); };
  const shoe = (q) => { const p = (x, y) => [x * k, -y * k]; g.beginPath(); g.moveTo(...p(-0.05, -0.15)); g.bezierCurveTo(...p(-0.05, -0.215), ...p(0.052, -0.215), ...p(0.052, -0.15)); g.bezierCurveTo(...p(0.05, -0.05), ...p(0.088, 0), ...p(0.08, 0.09)); g.bezierCurveTo(...p(0.07, 0.2), ...p(-0.06, 0.2), ...p(-0.068, 0.08)); g.bezierCurveTo(...p(-0.07, 0), ...p(-0.048, -0.06), ...p(-0.05, -0.15)); g.closePath(); };
  // every light mark: a dark edge below and behind, then the cream yarn
  const mark = (draw, fill) => { g.lineJoin = 'round'; g.save(); g.shadowColor = css(deep, 0.8); g.shadowBlur = 10; g.strokeStyle = css(deep); g.lineWidth = 9; draw(); g.stroke(); g.restore(); g.fillStyle = css(fill); draw(); g.fill(); };
  // weave first: broad soft cords across the pink. The cream lies on top, almost plain
  const n = 24, r = h / n, weave = (a) => { for (let j = 0; j < n; j++) { const q = g.createLinearGradient(0, j * r, 0, (j + 1) * r); q.addColorStop(0, css(0xffffff, a * 0.8)); q.addColorStop(0.45, css(0xffffff, 0)); q.addColorStop(0.6, css(deep, 0)); q.addColorStop(1, css(deep, a * 1.5)); g.fillStyle = q; g.fillRect(0, j * r, w, r); } };
  weave(0.13);
  mark(path, CREAM);
  for (const s of [1, -1]) { g.save(); g.translate(X(s * 0.205), Y(-0.185)); g.rotate(s * -0.12); g.scale(-s * 1.08, 1.04); mark(shoe, CREAM); g.strokeStyle = css(blend(c, deep, 0.5)); g.lineWidth = 9; g.beginPath(); g.moveTo(-0.054 * k, 0.07 * k); g.lineTo(0.054 * k, 0.07 * k); g.stroke(); g.restore(); } // heel
  weave(0.025);
  // the tray and rope shade the edge of the mat
  const e = (d) => { g.beginPath(); const q = [...HALF.map((_, i) => at(i, d, 0, 1)), ...HALF.map((_, i) => at(i, d, 0, -1)).reverse()]; q.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](X(v.x), Y(v.z))); g.closePath(); };
  for (const [lw, a] of [[70, 0.12], [46, 0.16], [26, 0.25]]) { g.strokeStyle = css(deep, a); g.lineWidth = lw; e(0.13); g.stroke(); }
});
// the cloth under the bell: the mat's pink, one soft fold down it, and a cream hem that follows the cut tail
const TL = 0.45, tagTex = (c) => picture('entry_point_tag' + hex(c), 128, 256, (g, w, h) => {
  const deep = blend(c, 0x6a1a78, 0.42), light = blend(c, 0xffd0b8, 0.4); g.fillStyle = css(c); g.fillRect(0, 0, w, h);
  const q = g.createLinearGradient(0, 0, w, 0); for (const [t, k, a] of [[0, light, 0.5], [0.12, light, 0], [0.24, light, 0.5], [0.4, light, 0], [0.66, deep, 0.28], [0.86, deep, 0], [1, deep, 0.2]]) q.addColorStop(t, css(k, a)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.lineJoin = 'miter'; for (const [k, lw, o] of [[deep, 30, -1], [CREAM, 22, 0]]) { g.strokeStyle = css(k, o ? 0.6 : 1); g.lineWidth = lw; g.beginPath(); g.moveTo(-10, h - 26 + o * 2); g.lineTo(w / 2, h - 66 + o * 2); g.lineTo(w + 10, h - 26 + o * 2); g.stroke(); }
});
const ropeTex = () => paint('entry_point_rope', 64, 64, 0, (g, w, h) => { g.fillStyle = '#fff3dc'; g.fillRect(0, 0, w, h); g.lineCap = 'butt'; for (let i = -1; i < 3; i++) { const y = i * 64; g.strokeStyle = '#c98f7c'; g.lineWidth = 11; g.beginPath(); g.moveTo(-10, y + 74); g.lineTo(74, y - 10); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.beginPath(); g.moveTo(-10, y + 98); g.lineTo(74, y + 14); g.stroke(); } });
// brass: left part goes round turned shapes (sky, warm body, dark band), right part is the folded plate with two pins on each side
const brassTex = () => paint('entry_point_brass', 256, 64, 0, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 128, 0); for (const [t, k] of [[0, '#ffc545'], [0.1, '#ffdf78'], [0.2, '#f3a837'], [0.27, '#cf7c2e'], [0.35, '#f7b13b'], [0.42, '#ffd863'], [0.46, '#fff3b4'], [0.51, '#ffd45a'], [0.64, '#f9b83e'], [0.74, '#d08030'], [0.8, '#f0a638'], [0.9, '#ffd65e'], [1, '#ffc545']]) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, 0, 128, h);
  const p = g.createLinearGradient(128, 0, 256, 0); for (const [t, k] of [[0, '#ffdc6c'], [0.5, '#ffc94c'], [0.9, '#f3b03c'], [0.93, '#fff0b0'], [1, '#fff0b0']]) p.addColorStop(t, k); g.fillStyle = p; g.fillRect(128, 0, 128, h);
  g.fillStyle = '#a3542a'; g.beginPath(); g.ellipse(224, 33, 9, 8, 0, 0, TAU); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.ellipse(223, 31, 7, 6, 0, 0, TAU); g.fill();
}, { repeat: false });
// round wire along a flat path of [y, z, radius]; the path lies in the plane x = 0
const wire = (P, seg, capB = false) => { const g = skinGrid(seg, P.length - 1, (u, v) => { const j = Math.round(v * (P.length - 1)), a = P[Math.max(0, j - 1)], b = P[Math.min(P.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = u * TAU, r = P[j][2], n = Math.cos(t) * r; return V3(Math.sin(t) * r, P[j][0] + (b[1] - a[1]) / l * n, P[j][1] - (b[0] - a[0]) / l * n); }, { capB, uvm: false }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, clamp(u.getX(i)) * 0.49 + 0.004, 0.5); return g; };
const arc = (y, z, r, a0, a1, n, w0, w1 = w0) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n); return [y + Math.sin(a) * r, z + Math.cos(a) * r, mix(w0, w1, i / n)]; });
// the wooden bracket that carries the post: square outside, its inner side an arc that laps over the tray's flat rim
function bracket() {
  const W = 0.115, IN = 0.535, OUT = 0.757, ch = 0.022, top = 0.168, bev = 0.016, O = [[0.6, -W, 0], [OUT - ch, -W, 0], [OUT, ch - W, 0], [OUT, W - ch, 0], [OUT - ch, W, 0], [0.6, W, 0]];
  for (const q of [1, 0.34, -0.34, -1]) O.push([Math.sqrt(IN * IN - (q * W) ** 2), q * W, 0.108]); // [out from the tray's centre, along the rim, where its side begins]
  const pos = [], uv = [], c0 = [0.65, 0], P = (o, y, k) => { const r = o[0] - Math.sign(o[0] - c0[0]) * k * (o[0] > 0.7 || o[0] < 0.57 ? 1 : 0), w = o[1] - Math.sign(o[1]) * k * (Math.abs(o[1]) > 0.09 ? 1 : 0); return [r, w, y]; };
  const put = (T, U) => { for (const i of [0, 1, 2]) { const [r, w, y] = T[i]; pos.push(r * Math.sin(HA) + w * Math.cos(HA), y, r * Math.cos(HA) - w * Math.sin(HA) + CZ); uv.push(...U[i]); } };
  let l = 0; O.forEach((a, i) => { const b = O[(i + 1) % O.length], d = Math.hypot(a[0] - b[0], a[1] - b[1]), X0 = 226 + l * 190, X1 = 226 + (l + d) * 190, V = (y) => 510 - y / top * 124; l += d;
    const rows = [[a[2], b[2], 0], [top - bev, top - bev, 0], [top, top, bev]];
    for (let j = 0; j < 2; j++) { const [p, q] = [rows[j], rows[j + 1]], A = P(a, p[0], p[2]), B = P(b, p[1], p[2]), C = P(b, q[1], q[2]), D = P(a, q[0], q[2]), E = [[X0, V(p[0])], [X1, V(p[1])], [X1, V(q[1])], [X0, V(q[0])]].map((e) => wuv(...e)); put([A, B, C], [E[0], E[1], E[2]]); put([A, C, D], [E[0], E[2], E[3]]); }
    const T = [P(a, top, bev), P(b, top, bev), [...c0, top]]; put(T, T.map((q) => wuv(304 + (q[1]) * 620, 80 + (q[0] - 0.65) * 620)));
  });
  for (let i = 1; i < 5; i++) { const T = [O[0], O[i + 1], O[i]].map(([r, w]) => [r, w, 0]); put(T, T.map(() => wuv(300, 500))); } // underside
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
// one length of thin cloth between heights y0 and y1 of the whole tag, hung from y = 0; notch: the cut tail
function cloth(y0, y1, notch = 0) {
  const w = (y) => mix(0.09, 0.112, y / TL), T = 0.005, L = [[-w(y0), 0], [-w(y1), y0 - y1], [0, y0 - y1 + notch], [w(y1), y0 - y1], [w(y0), 0]], pos = [], tri = (...q) => q.forEach((v) => pos.push(...v)), f = (i, z) => [...L[i], z];
  for (const z of [1, -1]) for (const [a, b, c] of [[0, 1, 2], [0, 2, 4], [2, 3, 4]]) z > 0 ? tri(f(a, T), f(b, T), f(c, T)) : tri(f(a, -T), f(c, -T), f(b, -T));
  if (y0) for (const z of [1, -1]) { const a = [L[0][0], 0, T * z], b = [L[4][0], 0, T * z], c = [b[0], 0.008, 0.002 * z], d = [a[0], 0.008, 0.002 * z]; z > 0 ? (tri(a, b, c), tri(a, c, d)) : (tri(a, c, b), tri(a, d, c)); } // a tongue behind the length above, so the bend never opens
  for (const i of notch ? [0, 1, 2, 3] : [0, 3]) { tri(f(i, -T), f(i + 1, -T), f(i + 1, T)); tri(f(i, -T), f(i + 1, T), f(i, T)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return lay(g, (p) => [0.5 + p.x / 0.226, 1 - (y0 - p.y) / TL]);
}
const turned = (g) => { const n = g.attributes.uv, p = g.attributes.position; if (g.index) return turned(g.toNonIndexed()); for (let i = 0; i < p.count; i += 3) { const a = [0, 1, 2].map((j) => Math.hypot(p.getX(i + j), p.getZ(i + j)) < 1e-4 ? null : Math.atan2(p.getX(i + j), p.getZ(i + j)) / TAU + 0.5), f = a.filter((x) => x != null), hi = Math.max(...f), lo = Math.min(...f); for (let j = 0; j < 3; j++) { let u = a[j] ?? (hi - lo > 0.5 ? 0 : (hi + lo) / 2); if (hi - lo > 0.5 && u < 0.5) u += 1; n.setXY(i + j, clamp(u > 1 ? 1 : u, 0, 1) * 0.496 + 0.002, 0.5); } } return g; };
const brassHue = (g, low = -1, high = 1) => hue(g, (p, n) => blend(blend(0xffffff, 0xc4703c, 0.45 * sstep(0.1, -0.9, n.y)), 0x9a4a30, 0.3 * (1 - sstep(low, high, p.y))));

function build(opts = {}) {
  const c = { mat: PINK, wood: WOOD, ...(opts.colors || {}) }, m = new Model(), wood = M(0xffffff, { tex: woodTex(c.wood) }), brass = M(0xffffff, { kind: 'metal', tex: brassTex(), reflect: 0.32, emissive: 0x8a3a00, glow: 0.3 });
  // tray: outer side, narrow lips, flat top, inner side
  const tray = run(TRAY), tu = tray.attributes.uv; for (let i = 0; i < tu.count; i++) tu.setX(i, mix(2, 126, tu.getX(i)) / WW);
  m.add(crisp(tray), wood, { ao: false });
  m.add(lay(fill(0, 0, 0, -1), (p) => [(70 + p.x * 40) / WW, p.z * 0.4 + 0.4]), wood, { ao: false, shade: 0.6 });
  m.add(brassHue(crisp(plate()), 0, 0.1), brass, { ao: false });
  // rope laid in the groove, then the mat
  const rope = Array.from({ length: 6 }, (_, i) => { const a = Math.PI * (1.15 - 1.3 * i / 5); return [0.142 + Math.cos(a) * 0.032, 0.092 + Math.sin(a) * 0.036, i / 5]; });
  m.add(smooth(run(rope, 22, true), 0.2), M(0xffffff, { tex: ropeTex() }), { ao: false });
  m.add(lay(smooth(fill(0.15, 0.078, 0.035), 0), (p) => [0.5 - p.x / S, 0.5 + (p.z - Z0) / S]), M(0xffffff, { tex: matTex(c.mat) }), { ao: false });
  // bell post: a square bracket lapped over the rim, a turned post, brass collars, and a crook that ends in an open hook
  m.add(crisp(bracket(), 0.8), wood, { ao: false });
  const post = lathe([[0.056, 0.17], [0.047, 0.55], [0.04, 0.95]], { seg: 10, fillet: 0 }), pu = post.attributes.uv; for (let i = 0; i < pu.count; i++) pu.setXY(i, ...wuv(129 + pu.getX(i) * 94, 510 - (post.attributes.position.getY(i) - 0.17) / 0.78 * 508));
  m.add(post, wood, { p: [HX, 0, HZ], ao: false });
  m.add(brassHue(turned(crisp(lathe([[0.083, 0.166], [0.083, 0.203], [0.072, 0.226], [0.05, 0.226]], { seg: 10, fillet: 0 }))), 0.1, 0.25), brass, { p: [HX, 0, HZ], ao: false });
  m.add(brassHue(turned(crisp(lathe([[0.04, 0.93], [0.062, 0.945], [0.062, 0.99], [0.026, 1.03]], { seg: 10, fillet: 0 }))), 0.8, 1), brass, { p: [HX, 0, HZ], ao: false });
  const PI = Math.PI, HK = 0.3, HY = 1.27; // hook: centre of its curl
  m.add(brassHue(wire([[1.02, 0, 0.028], [1.16, 0, 0.027], ...arc(1.3, 0.13, 0.13, PI, 0, 14, 0.027, 0.022), ...arc(HY, HK, 0.04, PI, PI * 2.1, 7, 0.02, 0.015), [HY + 0.026, HK + 0.041, 0.007]], 7, true), 1, 1.2), brass, { p: [HX, 0, HZ], ao: false });
  // bell: hangs by its own loop from the hook and turns where the two touch
  const bell = m.node('bell', [HX, HY - 0.022, HZ + HK]), B = -0.1;
  m.add(brassHue(wire(arc(-0.046, 0, 0.056, -0.4 * PI, 1.4 * PI, 10, 0.013).map(([y, z, r]) => [y, z * 0.8, r]), 5), -0.3, -0.05), brass, { in: bell, r: [0, PI / 2, 0], ao: false });
  m.add(brassHue(turned(lathe([[0.125, -0.25], [0.158, -0.275, 0], [0.17, -0.25, 0], [0.14, -0.2, 0], [0.128, -0.196, 0], [0.108, -0.12], [0.096, -0.05], [0.062, -0.012], [0, 0.002]], { seg: 16, fillet: 0, cos: 0.75 })), -0.42, -0.16), brass, { in: bell, p: [0, B, 0], ao: false });
  m.add(hue(turned(lathe([[0, -0.03], [0.07, -0.07], [0.125, -0.25]], { seg: 16, fillet: 0 })), () => 0x6a2c20), brass, { in: bell, p: [0, B, 0], ao: false });
  // cloth in three lengths, each hinged on the one above
  const pink = M(0xffffff, { tex: tagTex(c.mat), glow: 0.4 }), CUT = [0, 0.17, 0.3, TL]; let up = bell;
  ['tag', 'tag_mid', 'tag_tip'].forEach((name, i) => { up = m.node(name, [0, i ? CUT[i - 1] - CUT[i] : B - 0.2, 0], up); m.add(cloth(CUT[i], CUT[i + 1], i === 2 ? 0.07 : 0), pink, { in: up, ao: false }); });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'entry_point', label: 'Entrance', family: 'Level flow', size: [1.4, 0.3, 1.4], build,
  palette: [{ key: 'mat', label: 'Mat', design: '#f2588f', shades: [] }, { key: 'wood', label: 'Wood', design: '#c07a45', shades: [] }],
  // a slow sway as if the door behind it had just closed (6 s loop); each length of the cloth follows later and swings wider than the one above
  animate(g, t) {
    const N = ['bell', 'tag', 'tag_mid', 'tag_tip'].map((n) => g.getObjectByName(n)); if (!N[0]) return; const s = (x) => Math.sin(x * TAU / 3) * 0.12 + Math.sin(x * TAU / 6) * 0.05;
    const a = [s(t), s(t - 0.25) * 1.25 - 0.03, s(t - 0.5) * 1.7, s(t - 0.75) * 2.2 + 0.06]; N.forEach((n, i) => { if (n) n.rotation.x = a[i] - (i ? a[i - 1] : 0); });
  },
  variants: [],
  hitbox: [{ type: 'box', size: [1.4, 0.3, 1.4], pos: [0, 0, 0], sensor: true, note: 'maker marker, hidden and not solid in play' }],
  blurb: 'A welcome mat with a doorbell that marks where Pip arrives and which way he faces. It replaces the flat pink disc and flag, and the pink cloth under the bell now does the flag\'s job.',
  notes: 'An arrival mat with a doorbell. The wooden tray comes to a brass point, and the arrow runs between two shoe prints, so it shows where Pip stands and which way he faces. The bell sways gently on its hook and the cloth trails after it; it is a marker for the maker and is hidden in play, as before.',
};
