// Paper theatre: what the three "view" zones (vw_move_zone, vw_view_zone, vw_room_zone) share on top of _zones.js.
// The top corner hints of a tall zone used to look like stray bits. Here every corner gets a slim striped pole from the ground peg to the
// top bracket, and the brackets are tied together along the top (bunting, moulding or beam), so the box reads as one light stage.
//   poles(m, size, [colour, colour])        corner poles, fixed thickness and stripe size
//   bunting(m, size, colours) / topRails(m, size, tone, opts)   the top edges
//   paperPip(m, node, { back })             Pip cut out of card, in profile, running to +X; both sides printed. 1.85 m tall, feet at y = 0
//   rig(size, scale, up, down) + flyBar()   how the emblem hangs from a bar across the top (or stands on it when the zone is low)
//   lighten(m)                              cheaper ribbon pins: on a 16 m zone they were a third of all triangles
//   GLYPH / glyph()                         flat symbols that can be painted on the floor and raised on a card
import { THREE, M, C, TAU, V3, clamp, mix, tint, smooth, lathe, ball, rbox, tube, extrude, roundPath, paint, picture, css } from '../worldkit.js';
import { cookie } from './_zones.js';

export const CREAM = 0xfff6e2, toyMat = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.02 });
const INSET = 0.14; // where _zones.js stands its corner pegs
export const growth = ([w, , d]) => clamp(Math.sqrt(Math.min(w, d) / 4), 0.72, 1.6);

// ------------------------------------------------------------------ the box
// Cheap little timber: a block whose top edges (and, with both, bottom edges) are chamfered by b. 18 or 28 triangles instead of rbox's 108.
export function block(w, h, d, b = 0.03, both = false) {
  const R = (x, y, z) => [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], x = w / 2, z = d / 2, L = [...(both ? [R(x - b, 0, z - b)] : []), R(x, both ? b : 0, z), R(x, h - b, z), R(x - b, h, z - b)], pos = [], q = (a, c, e, f) => pos.push(...a, ...c, ...e, ...a, ...e, ...f);
  for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; q(L[j][i], L[j][k], L[j + 1][k], L[j + 1][i]); } q(...L[L.length - 1]); if (both) q(...[...L[0]].reverse());
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(g, 0.55);
}
const candy = (a, b) => paint(`theatre-pole:${a}:${b}`, 64, 64, [1, 0.8], (g, w, h) => { // slanted stripes, 0.4 m each
  g.fillStyle = css(a); g.fillRect(0, 0, w, h); g.fillStyle = css(b); for (const y of [-h, 0, h]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + h); g.lineTo(w, y + h * 1.5); g.lineTo(0, y + h / 2); g.fill(); }
});
export function poles(m, [w, h, d], [a, b], r = clamp(h * 0.011, 0.055, 0.1)) {
  const y0 = 0.13 + clamp(h * 0.2, 0.2, 0.6) + 0.14, y1 = h - 0.32; if (y1 - y0 < 0.1) return;
  const g = lathe([[r, y0], [r, y1]], { seg: 8, fillet: 0 }), mat = M(0xffffff, { tex: candy(a, b) });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(g, mat, { p: [x * (w / 2 - INSET), 0, z * (d / 2 - INSET)], ao: false, shadow: false, shade: 1.08 });
}
const edges = ([w, , d]) => { const x = w / 2 - INSET, z = d / 2 - INSET; return [[[-x, z], [x, z]], [[x, z], [x, -z]], [[x, -z], [-x, -z]], [[-x, -z], [-x, z]]]; };
const pennant = (w, h) => { const o = 0.018, q = 0.8, v = [[-w, 0, -o], [w, 0, -o], [w * 0.1, -h, -o], [-w * 0.1, -h, -o], [-w, 0, o], [w, 0, o], [w * 0.1, -h, o], [-w * 0.1, -h, o]], f = [[4, 7, 6, 5], [1, 2, 3, 0], [0, 3, 7, 4], [5, 6, 2, 1], [3, 2, 6, 7]], pos = f.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap((i) => v[i])); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
export function bunting(m, size, colours) { // a cord with paper flags, sagging a little between the corners
  const y = size[1] - 0.17, toy = toyMat(), k = clamp(size[1] / 7, 0.5, 1.2), W = 0.31 * k, flag = pennant(W, 0.72 * k); let c = 0;
  for (const [a, b] of edges(size)) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), sag = Math.min(0.7, L * 0.045), at = (t) => [mix(a[0], b[0], t), y - sag * 4 * t * (1 - t), mix(a[1], b[1], t)];
    m.add(tube(Array.from({ length: 7 }, (_, i) => at(i / 6)), 0.04, 0.04, { seg: 5, rings: 8, caps: false }), toy, { tone: CREAM, ao: false, shadow: false });
    const n = Math.max(1, Math.round((L - 0.7) / (W * 2.7))), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (let i = 0; i < n; i++) { const t = (0.35 + (i + 0.5) / n * (L - 0.7)) / L, p = at(t); m.add(flag, toy, { p: [p[0], p[1] + 0.01, p[2]], r: [0, yaw, sag * 4 * (2 * t - 1) / L], tone: colours[c++ % colours.length], shade: 1.14, ao: false, shadow: false }); }
  }
}
export function topRails(m, size, mat, { wide = 0.13, high = 0.13, ...o } = {}) { // straight mouldings joining the four top brackets
  for (const [a, b] of edges(size)) { const dx = b[0] - a[0], L = Math.hypot(dx, b[1] - a[1]) - 0.2, g = rbox(wide, L, high, 0.035, { seg: 1 }); g.translate(0, -L / 2, 0); g.rotateZ(Math.PI / 2); m.add(g, mat, { p: [(a[0] + b[0]) / 2, size[1] - 0.065, (a[1] + b[1]) / 2], r: [0, Math.abs(dx) > 0.01 ? 0 : Math.PI / 2, 0], ao: false, shadow: false, ...o }); }
}

// The emblem is stage scenery: it hangs from a fly bar across the top. up / down = how far it reaches above / below its centre at scale 1.
export function rig(size, scale, up, down) { const [w, h, d] = size, k = growth(size) * 1.12 * scale, hung = h - (up + down) * k > 2.5; return { size, scale, up, down, k, hung, y: hung ? h - 0.07 - up * k : h + 0.12 + down * k, alongZ: w > d * 1.5 }; }
export function flyBar(m, R, node, tone) { // call after zone(): puts the emblem in place
  const [w, h, d] = R.size, L = (R.alongZ ? d : w) - 0.3, t = clamp(h * 0.018, 0.1, 0.17), g = rbox(t, L, t, 0.035, { seg: 1 }); g.translate(0, -L / 2, 0); g.rotateZ(Math.PI / 2);
  m.add(g, toyMat(), { p: [0, h - 0.065, 0], r: [0, R.alongZ ? Math.PI / 2 : 0, 0], tone, shade: 1.14, ao: false, shadow: false }); node.position.y = node.userData.y = R.y;
  m.add(lathe([[t * 0.6, -t * 0.7], [t * 0.85, -t * 0.45], [t * 0.85, t * 0.45], [t * 0.6, t * 0.7], [0, t * 0.75]], { seg: 10, fillet: 0.02, steps: 1 }), toyMat(), { p: [0, h - 0.065, 0], tone: CREAM, ao: false, shadow: false });
  if (!R.hung) m.add(lathe([[0.05, -R.down - 0.14 / R.k], [0.05, -R.down + 0.08]], { seg: 7, fillet: 0 }), toyMat(), { in: node, tone: CREAM, ao: false, shadow: false });
}
export const cord = (m, node, a, b, r = 0.018) => m.add(tube([a, b], r, r, { seg: 5, rings: 1, caps: false }), toyMat(), { in: node, tone: CREAM, ao: false, shadow: false });
export function lighten(m) { const cap = lathe([[0.1, 0], [0.085, 0.045], [0, 0.062]], { seg: 7, fillet: 0, cos: -1 }).toNonIndexed(), b = new THREE.Box3(); for (const it of m.items) { if (it.g.attributes.position.count !== 135) continue; b.setFromBufferAttribute(it.g.attributes.position); const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2, c = it.g.attributes.color.array, g = cap.clone().translate(x, b.min.y, z), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c[0], c[1], c[2]], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); it.g = g; } }

// ------------------------------------------------------------------ Pip, cut out of card
const oval = (g, x, y, a, b = a, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); };
export function drawPip(g) { // metres, y up, feet at 0, running to +X
  const F = (c) => { g.fillStyle = c; }, limb = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  // far arm and leg
  limb('#e0701f', 0.13, [-0.08, 0.72], [-0.32, 0.62]); F('#ffd84a'); oval(g, -0.38, 0.6, 0.095, 0.085, 0.4);
  limb('#2b3b9a', 0.2, [-0.06, 0.46], [-0.24, 0.34]); F('#7a4022'); oval(g, -0.35, 0.24, 0.1, 0.16, 0.75);
  // near leg, body
  limb('#3a4fbd', 0.21, [0.05, 0.46], [0.2, 0.33]); F('#8f4e2c'); oval(g, 0.25, 0.19, 0.1, 0.11); oval(g, 0.33, 0.13, 0.17, 0.1); F('#59301b'); g.beginPath(); g.roundRect(0.14, 0.035, 0.36, 0.055, 0.025); g.fill();
  F('#3a4fbd'); oval(g, 0, 0.5, 0.235, 0.13); F('#ff8a34'); g.beginPath(); g.moveTo(-0.24, 0.5); g.bezierCurveTo(-0.27, 0.95, 0.24, 0.98, 0.25, 0.52); g.closePath(); g.fill();
  // near arm
  limb('#ff9d4f', 0.14, [0.02, 0.74], [0.16, 0.6], [0.33, 0.66]); F('#ffe066'); oval(g, 0.38, 0.69, 0.1, 0.09, 0.6);
  // scarf flying behind
  F('#c92337'); g.beginPath(); g.moveTo(-0.14, 0.93); g.bezierCurveTo(-0.32, 0.98, -0.42, 0.82, -0.56, 0.93); g.lineTo(-0.55, 0.82); g.bezierCurveTo(-0.42, 0.7, -0.3, 0.86, -0.12, 0.82); g.fill();
  F('#ea3b4b'); oval(g, 0.02, 0.88, 0.23, 0.085);
  // head
  F('#7a4320'); oval(g, -0.13, 1.14, 0.25, 0.25); F('#ffcfa0'); g.beginPath(); g.moveTo(-0.16, 1.32); g.bezierCurveTo(-0.22, 0.98, -0.06, 0.88, 0.12, 0.89); g.bezierCurveTo(0.34, 0.92, 0.4, 1.1, 0.34, 1.34); g.closePath(); g.fill();
  F('#ffbf8c'); oval(g, -0.13, 1.1, 0.05, 0.075); F('#ff9c8a'); oval(g, 0.09, 1.0, 0.065, 0.045); F('#ff8f86'); oval(g, 0.385, 1.08, 0.075, 0.07);
  F('#ffffff'); oval(g, 0.225, 1.17, 0.078, 0.115); F('#1b1b36'); oval(g, 0.25, 1.165, 0.047, 0.078); F('#ffffff'); oval(g, 0.268, 1.2, 0.018, 0.024); F('#1b1b36'); oval(g, 0.27, 0.985, 0.045, 0.02, 0.2);
  // hat
  F('#21c6b3'); g.beginPath(); g.moveTo(-0.33, 1.36); g.bezierCurveTo(-0.32, 1.6, -0.2, 1.72, -0.2, 1.72); g.bezierCurveTo(0.1, 1.72, 0.32, 1.56, 0.36, 1.38); g.closePath(); g.fill();
  limb('#ffffff', 0.06, [-0.31, 1.43], [0, 1.46], [0.34, 1.44]); limb('#0f9c8c', 0.15, [-0.31, 1.33], [0, 1.36], [0.33, 1.35]); F('#ffd23f'); oval(g, -0.235, 1.755, 0.105);
}
const PIPX = [-0.7, 0.58], PIPY = [-0.04, 1.96]; // the printed sheet, metres
const pipSheet = () => picture('theatre-pip', 256, 400, (g, w, h) => { g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h); const k = w / (PIPX[1] - PIPX[0]), q = h / (PIPY[1] - PIPY[0]); g.setTransform(k, 0, 0, -q, -PIPX[0] * k, h + PIPY[0] * q); drawPip(g); g.setTransform(1, 0, 0, 1, 0, 0); });
const CUT = [[-0.38, 0.03], [-0.13, 0.17], [-0.03, 0.3], [0.05, 0.18], [0.08, -0.01, 0.05], [0.53, -0.01, 0.06], [0.53, 0.18, 0.08], [0.34, 0.36], [0.31, 0.53], [0.53, 0.62], [0.51, 0.8, 0.08], [0.33, 0.83], [0.4, 0.97], [0.5, 1.08, 0.07], [0.43, 1.24], [0.45, 1.44, 0.1], [0.2, 1.68, 0.2], [-0.08, 1.78], [-0.2, 1.92, 0.1], [-0.4, 1.83, 0.09], [-0.36, 1.6], [-0.44, 1.38, 0.1], [-0.43, 1.06, 0.1], [-0.61, 1.0, 0.05], [-0.62, 0.78, 0.05], [-0.38, 0.72], [-0.52, 0.6, 0.08], [-0.4, 0.47, 0.06], [-0.3, 0.44], [-0.53, 0.32, 0.08], [-0.5, 0.1, 0.08]];
export function paperPip(m, node, { s = 1, p = [0, 0, 0], flat = false } = {}) {
  const o = { in: node, s, p, shadow: false }, T = 0.07;
  m.add(extrude(CUT, T, { bevel: 0.018, bseg: 1, steps: 1, round: 0.06 }), toyMat(), { ...o, tone: CREAM, ao: false });
  const pts = roundPath(CUT, 0.06, 1).map((q) => new THREE.Vector2(q[0], q[1])), mid = pts.reduce((a, q) => a.add(q), new THREE.Vector2()).divideScalar(pts.length);
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((q) => { const dx = q.x - mid.x, dy = q.y - mid.y, l = Math.hypot(dx, dy); return new THREE.Vector2(q.x - dx / l * 0.022, q.y - dy / l * 0.022); }))), P = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < P.count; i++) u.setXY(i, (P.getX(i) - PIPX[0]) / (PIPX[1] - PIPX[0]), (P.getY(i) - PIPY[0]) / (PIPY[1] - PIPY[0]));
  const mat = M(0xffffff, { tex: pipSheet(), glow: 0.12 }), back = g.clone(), ix = back.index; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } back.computeVertexNormals();
  m.add(g, mat, { ...o, p: [p[0], p[1], p[2] + s * (T / 2 + 0.004)], ao: false }); if (!flat) m.add(back, mat, { ...o, p: [p[0], p[1], p[2] - s * (T / 2 + 0.004)], ao: false });
}

// ------------------------------------------------------------------ symbols: thick strokes and arrow heads, within +-0.4
const head = (x, y, a, s = 0.2) => ({ head: [[1, 0], [-0.35, 1], [-0.35, -1]].map(([p, q]) => [x + s * (p * Math.cos(a) - q * Math.sin(a)), y + s * (p * Math.sin(a) + q * Math.cos(a))]) });
const arc = (cx, cy, rx, ry, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const q = mix(a, b, i / n); return [cx + rx * Math.cos(q), cy + ry * Math.sin(q)]; });
const UP = Math.PI / 2, floorBar = { line: [[-0.27, -0.35], [0.27, -0.35]] };
export const GLYPH = {
  walk: [{ line: [[-0.2, 0], [0.2, 0]] }, head(0.22, 0, 0), head(-0.22, 0, Math.PI)],
  jump: [floorBar, { line: [[0, -0.17], [0, 0.14]] }, head(0, 0.17, UP, 0.23)],
  double: [floorBar, head(0, -0.08, UP, 0.19), head(0, 0.21, UP, 0.19)],
  long: [{ line: arc(-0.04, -0.2, 0.27, 0.4, Math.PI, 0.35) }, head(0.23, -0.1, -1.35, 0.2), { line: [[-0.34, -0.36], [-0.2, -0.36]] }, { line: [[0.12, -0.36], [0.34, -0.36]] }],
  spin: [{ line: arc(0, 0, 0.27, 0.27, -4.1, 0.55, 18) }, head(0.2, 0.2, 2.45, 0.2)],
  down: [floorBar, { line: [[0, 0.36], [0, 0.04]] }, head(0, -0.03, -UP, 0.21)],
  wall: [{ line: [[-0.32, -0.32], [-0.32, 0.32]] }, { line: [[0.32, -0.32], [0.32, 0.32]] }, { line: [[-0.1, -0.3], [0.14, -0.1], [-0.05, 0.1]] }, head(-0.03, 0.13, 1.75, 0.17)],
  climb: [{ line: [[-0.19, -0.37], [-0.19, 0.37]] }, { line: [[0.19, -0.37], [0.19, 0.37]] }, ...[-0.22, 0, 0.22].map((y) => ({ line: [[-0.19, y], [0.19, y]] }))],
  water: [0.17, -0.15].map((y) => ({ line: Array.from({ length: 17 }, (_, i) => [-0.34 + i / 16 * 0.68, y + 0.085 * Math.sin(i / 16 * TAU * 1.5)]) })),
};
export const paintGlyph = (name, k = 78) => (g) => { g.lineWidth = 0.17 * k; for (const s of GLYPH[name]) { g.beginPath(); (s.line || s.head).forEach(([x, y], i) => (i ? g.lineTo(x * k, -y * k) : g.moveTo(x * k, -y * k))); if (s.head) { g.closePath(); g.fill(); } else g.stroke(); } };
const strip = (L, w) => { // outline of a thick polyline, counter-clockwise
  const N = L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), k = w / 2, r = L.length > 5 ? 0 : 0.03;
  const cap = (i) => (i === 0 || i === L.length - 1 ? 0.045 : r); return [...L.map((p, i) => [p[0] - N[i][0] * k, p[1] - N[i][1] * k, cap(i)]), ...L.map((p, i) => [p[0] + N[i][0] * k, p[1] + N[i][1] * k, cap(i)]).reverse()];
};
export function glyph(m, node, name, mat, { depth = 0.2, w = 0.13, ...o } = {}) { for (const s of GLYPH[name]) m.add(extrude(s.head || strip(s.line, w), depth, { bevel: 0.03, round: 0.045, bseg: 1, steps: 2 }), mat, { in: node, ...o }); }
