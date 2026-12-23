// Third round: a farm signal post that is an up arrow by construction. The timber post is the shaft and its little painted roof the head; level lamps climb the post,
// a shop sign with a modelled emblem hangs from the arm and a coin waits in the slot of the pay box. Moving nodes: 'arrow' (roof on a brass rod), 'sign', 'lever', 'lamps'.
import { THREE, Model, TAU, clamp, sstep, mix, lathe, extrude, paint, tint, css, circlePts, rectPts, ball, tube, M } from '../worldkit.js';
import { plank, wood, woodTex, coin, PINE } from './_scenery_craft.js';
const ID = 'md_upgrade_station', STAT = { speed: 0x2b7fee, cap: 0x35ad45, value: 0xffac00, helper: 0x8a55dd }; // the four trades: blue, green, amber, purple
const GOLD = 0xffc02e, IRON = 0x66718e, RED = 0xe62a2a, CREAM = '#fff8df', FRAME = 0xbd8463, DARKWOOD = 0xa06a52, MAX = 5;
const H = 0.28, PX = 0.3, PZ = -0.1, BOX = 0.98, ARM = 2.3, SX = -0.42, SR = 0.46, SY = 1.71 - ARM, ROOF = 2.4, SLOT = [-0.24, BOX + 0.035, 0.31], LEVER = [0.52, 0.72, 0.16], REST = 0.03, HIGH = 0.13;

// ------------------------------------------------------------------ painted faces: one 256 px sheet per colour
const CELL = { panel: [0, 0, 128, 128], field: [128, 0, 128, 128], up: [0, 128, 128, 80], weave: [128, 128, 64, 64], straw: [192, 128, 64, 64], back: [128, 192, 64, 64], plain: [204, 204, 40, 40] };
const STENCIL = {
  speed(g) { g.lineWidth = 4; g.beginPath(); g.arc(7, 7, 8, 0, 7); g.stroke(); for (const [a, l] of [[-2.35, 30], [-2.8, 25], [-3.25, 19]]) { g.save(); g.translate(4, 3); g.rotate(a); g.beginPath(); g.moveTo(5, -2); g.lineTo(l * 0.6, -4); g.lineTo(l, 0); g.lineTo(l * 0.6, 3.5); g.lineTo(5, 2); g.fill(); g.restore(); } },
  cap(g) { g.lineWidth = 3; g.beginPath(); g.ellipse(0, 1, 15, 18, 0, Math.PI, 0); g.stroke(); g.fillRect(-18, 0, 36, 4); g.beginPath(); g.moveTo(-15, 6); g.lineTo(15, 6); g.lineTo(11, 20); g.lineTo(-11, 20); g.fill(); for (const x of [-8, 0, 8]) { g.beginPath(); g.arc(x, x ? -4 : -7, 5, 0, 7); g.fill(); } },
  value(g) { g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.stroke(); g.fillRect(-3, -10, 6, 20); },
  helper(g) { g.beginPath(); g.ellipse(0, 8, 22, 6, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-12, 1); g.quadraticCurveTo(-11, -15, 0, -14); g.quadraticCurveTo(11, -15, 12, 1); g.fill(); },
};
const sheet = (c, stat) => paint(`${ID}_${stat}_${c.toString(16)}`, 256, 256, 0, (g) => {
  const down = (x, y, w, h, cs) => { const q = g.createLinearGradient(0, y, 0, y + h); cs.forEach((k, i) => q.addColorStop(i / (cs.length - 1), k)); g.fillStyle = q; g.fillRect(x, y, w, h); };
  const sh = (l, h = 0) => css(tint(c, l, 0.02, h)), soft = (x, y, w, h) => { for (const [k, a] of [[12, 0.16], [7, 0.24], [3, 0.4]]) { g.strokeStyle = css(tint(c, -0.26, 0, 0.04), a); g.lineWidth = k; g.strokeRect(x + k / 2, y + k / 2, w - k, h - k); } };
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  down(0, 0, 128, 128, [sh(0.07, -0.012), sh(0), sh(-0.1, 0.02)]); soft(0, 0, 128, 128);
  down(0, 128, 128, 80, [sh(0.08, -0.012), sh(0), sh(-0.08, 0.02)]); soft(0, 128, 128, 80);
  { const q = g.createRadialGradient(182, 48, 4, 192, 64, 68); const F = stat === 'value' ? ['#8c3f22', '#66271f', '#431523'] : [css(tint(c, -0.14, -0.2, 0.02)), css(tint(c, -0.29, -0.2, 0.04)), css(tint(c, -0.4, -0.15, 0.05))]; q.addColorStop(0, F[0]); q.addColorStop(0.7, F[1]); q.addColorStop(1, F[2]); g.fillStyle = q; g.fillRect(128, 0, 128, 128); }
  // UP in plain sans serif strokes, with one painted drop shadow
  g.lineJoin = 'miter'; for (const [d, col] of [[3, sh(-0.27, 0.04)], [0, CREAM]]) { g.strokeStyle = col; g.lineWidth = 14; g.beginPath(); g.moveTo(26 + d, 142 + d); g.lineTo(26 + d, 175 + d); g.arc(41 + d, 175 + d, 15, Math.PI, 0, true); g.lineTo(56 + d, 142 + d); g.stroke(); g.beginPath(); g.moveTo(81 + d, 197 + d); g.lineTo(81 + d, 149 + d); g.lineTo(96 + d, 149 + d); g.arc(96 + d, 162 + d, 13, -Math.PI / 2, Math.PI / 2); g.lineTo(81 + d, 175 + d); g.stroke(); }
  g.save(); g.beginPath(); g.rect(128, 128, 64, 64); g.clip(); g.fillStyle = '#7c3f1f'; g.fillRect(128, 128, 64, 64); for (let y = 0; y < 4; y++) for (let x = -1; x < 4; x++) { const X = 128 + x * 16 + (y % 2) * 8, Y = 128 + y * 16; g.fillStyle = '#d98f3c'; g.fillRect(X + 1, Y + 2, 14, 13); g.fillStyle = '#ffcb74'; g.fillRect(X + 2, Y + 3, 11, 5); } g.restore();
  g.fillStyle = '#f7c94f'; g.fillRect(192, 128, 64, 64); for (let y = 0; y < 64; y += 16) { g.fillStyle = '#d98f2c'; g.fillRect(192, 128 + y, 64, 3); g.fillStyle = '#ffe48a'; g.fillRect(192, 131 + y, 64, 4); }
  // the back of the sign: the same emblem as one cream stencil
  { const q = g.createRadialGradient(160, 224, 2, 160, 224, 33); for (const [k, col] of [[0, sh(0.06, -0.01)], [0.65, sh(-0.03)], [0.88, sh(-0.12, 0.02)], [1, sh(-0.26, 0.04)]]) q.addColorStop(k, col); g.fillStyle = q; g.fillRect(128, 192, 64, 64); g.fillStyle = g.strokeStyle = CREAM; g.save(); g.translate(160, 224); STENCIL[stat](g); g.restore(); }
}, { repeat: false });
const painted = (c, stat) => M(0xffffff, { kind: 'gloss', tex: sheet(c, stat), reflect: 0.03 }), metal = () => M(0xffffff, { kind: 'metal', reflect: 0.42, glow: 0.05 }), glow = () => M(0xffffff, { kind: 'glow' });
// Lay a geometry on one cell of the sheet, seen along the axis that is left out of `ax`.
function on(geo, name, ax = 'xy') {
  const g = geo.index ? geo.toNonIndexed() : geo, [x, y, w, h] = CELL[name], p = g.attributes.position, k = (a) => 'xyz'.indexOf(a), U = k(ax[0]), V = k(ax[1]), o = new Float32Array(p.count * 2), A = p.array, lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (let i = 0; i < p.count; i++) [U, V].forEach((q, j) => { lo[j] = Math.min(lo[j], A[i * 3 + q]); hi[j] = Math.max(hi[j], A[i * 3 + q]); });
  for (let i = 0; i < p.count; i++) { const s = (A[i * 3 + U] - lo[0]) / (hi[0] - lo[0] || 1), t = (A[i * 3 + V] - lo[1]) / (hi[1] - lo[1] || 1); o[i * 2] = (x + 1.5 + s * (w - 3)) / 256; o[i * 2 + 1] = 1 - (y + 1.5 + (1 - t) * (h - 3)) / 256; }
  g.setAttribute('uv', new THREE.BufferAttribute(o, 2)); return g;
}
// Drop triangles nobody can see (plank ends inside a joint). keep(ny, y) looks at the face's own upward slope and height.
function trim(g, keep) { const o = {}, P = g.attributes.position.array, ids = []; for (let i = 0; i < P.length; i += 9) { const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (keep(y / (Math.hypot(x, y, z) || 1), (P[i + 1] + P[i + 4] + P[i + 7]) / 3)) ids.push(i / 3, i / 3 + 1, i / 3 + 2); } const n = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize; o[k] = new Float32Array(ids.length * s); ids.forEach((q, j) => { for (let e = 0; e < s; e++) o[k][j * s + e] = a.array[q * s + e]; }); n.setAttribute(k, new THREE.BufferAttribute(o[k], s)); } return n; }
// Cut a round emblem part flat where it meets the sign, so that nothing shows on the back.
function relief(g0, z, k) { const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, A = P.array; let n = 0; const at = (i) => A[i * 3 + 2] * k + z; for (let i = 0; i < P.count; i++) if (at(i) < 0) n++; if (!n) return g; const below = []; for (let i = 0; i < P.count; i += 3) below.push(at(i) <= 0 && at(i + 1) <= 0 && at(i + 2) <= 0); let t = 0; const r = trim(g, () => !below[t++]), Q = r.attributes.position; for (let i = 0; i < Q.count; i++) if (Q.getZ(i) * k + z < -0.01) Q.setZ(i, (-0.01 - z) / k); return r; }
const cut = (pts, d, bevel = 0.012) => extrude(pts, d, { bevel, round: 0, bseg: 1, steps: 1 }), turnZ = (g) => g.rotateX(Math.PI / 2);

// Mitred roof course from its right half (outer line, inner line), then board paint laid down the slope with the grain along the ridge.
const both = (out, inn) => [...inn.map(([x, y]) => [-x, y, 0]).reverse().slice(0, -1), ...inn.map(([x, y]) => [x, y, 0]), ...out.map(([x, y]) => [x, y, 0]).reverse(), ...out.slice(1).map(([x, y]) => [-x, y, 0])];
const barge = (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.5 ? 1.6 : 1);
function boards(g, col, wide = 0) { const p = g.attributes.position, u = g.attributes.uv, N = g.attributes.normal, hi = Math.max(...Array.from({ length: p.count }, (_, i) => Math.abs(p.getX(i)))); for (let i = 0; i < p.count; i++) { const f = Math.abs(p.getX(i)) / hi; if (wide) u.setXY(i, (clamp(0.5 + p.getX(i) / 1.1) * 220 + 2) / 256, p.getY(i) / 1.6); else u.setXY(i, (col * 56 + 2 + f * 52) / 256, p.getZ(i) / 1.6 + (p.getX(i) > 0 ? 0.4 : 0) + (Math.abs(N.getZ(i)) > 0.5 ? p.getY(i) : 0)); } return g; }
// ------------------------------------------------------------------ the round foot: sixteen staves, an iron hoop, five sawn boards on top
function foot(m, wd, iron, R = 0.88, n = 16) {
  const pos = [], nor = [], tex = [], a = (i) => (i + 0.5) / n * TAU, U = (c, k) => (c * 56 + 2 + clamp(k) * 52) / 256, F = THREE.Float32BufferAttribute;
  for (let i = 0; i < n; i++) { const p = (j, r, y) => [Math.sin(a(j)) * r, y, Math.cos(a(j)) * r], q = [p(i, R, 0), p(i + 1, R, 0), p(i + 1, R - 0.03, H - 0.05), p(i, R - 0.03, H - 0.05)], T = [[0, 0], [1, 0], [1, 0.15], [0, 0.15]]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); nor.push(Math.sin(a(i + 0.5)), 0.1, Math.cos(a(i + 0.5))); tex.push(U(i % 4, T[k][0]), T[k][1] + i * 0.13); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('uv', new F(tex, 2)); m.add(g, wd, { tone: DARKWOOD });
  m.add(lathe([[R - 0.03, 0.06], [R + 0.016, 0.06], [R + 0.01, 0.15], [R - 0.03, 0.15]], { seg: n, fillet: 0, cos: 0.4 }).rotateY(Math.PI / n), metal(), { tone: IRON, in: iron });
  const poly = Array.from({ length: n }, (_, i) => [Math.sin(a(i)) * R, Math.cos(a(i)) * R]), wide = Math.max(...poly.map((p) => p[0])), S = 5;
  const reach = (x) => { let z = 0; for (let i = 0; i < n; i++) { const A = poly[i], B = poly[(i + 1) % n]; if (Math.abs(A[0] - B[0]) > 1e-6 && (A[0] - x) * (B[0] - x) <= 0) z = Math.max(z, Math.abs(mix(A[1], B[1], (x - A[0]) / (B[0] - A[0])))); } return z; };
  for (let i = 0; i < S; i++) {
    const x0 = -wide + 2 * wide * i / S + 0.004, x1 = -wide + 2 * wide * (i + 1) / S - 0.004, between = [...new Set(poly.map((p) => +p[0].toFixed(4)))].filter((x) => x > x0 + 0.02 && x < x1 - 0.02).sort((p, q) => p - q), xs = [x0, ...between, x1];
    const s = cut([...xs.map((x) => [x, -reach(x), 0]), ...xs.map((x) => [x, reach(x), 0]).reverse()], 0.07).rotateX(-Math.PI / 2).translate(0, H - 0.035, 0), p = s.attributes.position, u = s.attributes.uv;
    for (let k = 0; k < p.count; k++) u.setXY(k, U(i % 4, (p.getX(k) - x0) / (x1 - x0)), p.getZ(k) / 1.6 + i * 0.37); m.add(trim(s, (ny) => ny > -0.9), wd, { tone: [0xf4e2d6, 0xffffff, 0xf2e2d6, 0xfff8f0, 0xecdccf][i] });
  }
}
// ------------------------------------------------------------------ emblems: small modelled reliefs inside a circle of radius 0.38, rising from z = 0
const feather = (l, w, A, dx, dy) => [[0, -w * 0.32, 0], [l * 0.55, -w * 0.52, 0.12], [l * 0.88, -w * 0.4, 0.05], [l, w * 0.25, 0.02], [l * 0.6, w * 0.46, 0.12], [0, w * 0.3, 0]].map(([x, y, f]) => [dx + x * Math.cos(A) - y * Math.sin(A), dy + x * Math.sin(A) + y * Math.cos(A), f]);
const EMBLEM = {
  speed(put) { // a wheel that has grown a wing
    put(turnZ(lathe([[0.13, -0.035], [0.215, -0.035], [0.215, 0.035], [0.13, 0.035], [0.13, -0.035]], { seg: 14, fillet: 0, cos: 0.4 })), { tone: GOLD, p: [0.1, -0.12, 0.04] });
    for (const r of [0.2, 0.2 + TAU / 6, 0.2 + TAU / 3]) put(cut(rectPts(0.29, 0.045), 0.04, 0), { tone: 0xe89c1c, p: [0.1, -0.12, 0.035], r: [0, 0, r] });
    [[0.36, 0.13, 3.42, 0x86b8fa], [0.46, 0.14, 2.96, 0xbedcff], [0.55, 0.15, 2.5, 0xffffff]].forEach(([l, w, A, tone], i) => put(extrude(feather(l, w, A, 0.1, -0.1), 0.06, { bevel: 0.016, round: 0, bseg: 1, steps: 2 }), { tone, p: [0, 0, 0.075 + i * 0.02] }));
  },
  cap(put) { // a basket heaped high
    for (const [x, y, z, r, tone] of [[-0.14, 0.03, 0.05, 0.105, 0xe5262b], [0.14, 0.03, 0.05, 0.105, 0xe5262b], [-0.055, 0.12, 0.04, 0.1, 0xd41f30], [0.075, 0.13, 0.05, 0.1, 0xee3a2a], [0, 0.03, 0.09, 0.105, 0xf4492f]]) put(ball(r, 8, 6), { tone, p: [x, y, z] });
    put(on(lathe([[0, -0.29], [0.19, -0.29], [0.28, 0]], { seg: 14, fillet: 0 }), 'weave'), { s: [1, 1, 0.6], p: [0, 0, 0.02] }, true);
    put(lathe([[0.25, -0.03], [0.305, -0.03], [0.31, 0.04], [0.25, 0.04]], { seg: 14, fillet: 0, cos: 0.3 }), { tone: 0xffc872, s: [1, 1, 0.6], p: [0, 0, 0.02] });
    put(tube([[-0.28, 0, 0], [-0.23, 0.23, 0], [0, 0.34, 0], [0.23, 0.23, 0], [0.28, 0, 0]], 0.024, 0.024, { seg: 5, rings: 10 }), { tone: 0xe09a48, p: [0, 0, 0.05] });
  },
  value(put) { coin({ add: (g, mat, o) => put(g, { ...o, shadow: true, shade: 1.25, tone: mat.userData.tb.color }) }, 0.32, { p: [0, 0, 0.045] }, { seg: 18, both: false }); }, // one big coin
  helper(put, c) { // the straw hat of a farm hand, with a ribbon in the station's colour
    const sit = (g) => g.rotateX(0.52).rotateZ(-0.14).applyMatrix4(new THREE.Matrix4().makeScale(0.9, 0.9, 0.5)).translate(-0.005, -0.075, 0.155);
    put(sit(on(lathe([[0.15, -0.02], [0.355, -0.06], [0.36, -0.03], [0.17, 0.02]], { seg: 18, fillet: 0, cos: 0 }), 'straw')), {}, true);
    put(sit(lathe([[0.2, 0], [0.19, 0.09]], { seg: 14, fillet: 0 })), { tone: tint(c, 0.02, 0.1) });
    put(sit(on(lathe([[0.185, 0.085], [0.165, 0.23], [0.1, 0.275], [0, 0.26]], { seg: 14, fillet: 0.02, steps: 1, cos: 0 }), 'straw')), {}, true);
  },
};
// ------------------------------------------------------------------ lamps: five are always built; setLevel spreads and hides them by moving vertices
const LAMP = 0.098;
function lampParts(m, node, c) {
  const collar = turnZ(lathe([[LAMP * 1.22, 0], [LAMP * 1.2, 0.035], [LAMP * 0.94, 0.045]], { seg: 12, fillet: 0, cos: 0.4 })), dome = (r, h) => turnZ(lathe([[r, 0.03], [r * 0.72, 0.03 + h * 0.75], [0, 0.03 + h]], { seg: 12, fillet: 0, cos: -1 }));
  for (let i = 0; i < MAX; i++) { m.add(collar, metal(), { tone: GOLD, ao: false, in: node }); m.add(dome(LAMP * 0.93, 0.08), metal(), { tone: tint(c, -0.32, -0.45, 0.02), ao: false, in: node }); }
  const lit = dome(LAMP, 0.095), P = lit.index ? lit.toNonIndexed() : lit, N = P.attributes.normal, col = new Float32Array(N.count * 3), hot = new THREE.Color(0xfffbe0), warm = new THREE.Color(c).getHSL({}).h < 0.16, body = new THREE.Color(warm ? 0xffd21f : tint(c, 0.12, 0.35, -0.02)), rim = new THREE.Color(warm ? 0xff9a0a : tint(c, -0.02, 0.2, 0.01)), q = new THREE.Color();
  for (let i = 0; i < N.count; i++) { const f = N.getX(i) * -0.35 + N.getY(i) * 0.45 + N.getZ(i) * 0.82; q.copy(rim).lerp(body, sstep(0.1, 0.7, f)).lerp(hot, 0.85 * sstep(0.8, 1, f)); q.toArray(col, i * 3); }
  P.setAttribute('color', new THREE.BufferAttribute(col, 3)); for (let i = 0; i < MAX; i++) m.add(P, glow(), { ao: false, shadow: false, in: node });
}
// Put the lamps where they belong. pop = [index, scale] for the lamp that has just lit; shine(i) = brightness of lamp i.
function layLamps(g, pop = null, shine = null) {
  const { level, max, lamps } = g.userData.up, pitch = Math.min(0.31, 1.2 / max), y = (i) => (BOX + ROOF) / 2 - 0.05 + (i - (max - 1) / 2) * pitch;
  for (const { mesh, base, color, each, lit } of lamps) { const p = mesh.geometry.attributes.position, c = mesh.geometry.attributes.color;
    for (let i = 0; i < MAX; i++) { const show = i < (lit ? level : max), s = show ? (pop && pop[0] === i ? pop[1] : 1) : 0, b = lit && shine ? shine(i) : 1; for (let k = i * each; k < (i + 1) * each; k++) { p.setXYZ(k, PX + base[k * 3] * s, y(Math.min(i, max - 1)) + base[k * 3 + 1] * s, PZ + 0.2 + base[k * 3 + 2] * s); if (lit) c.setXYZ(k, color[k * 3] * b, color[k * 3 + 1] * b, color[k * 3 + 2] * b); } }
    p.needsUpdate = true; if (lit) c.needsUpdate = true; }
}
const read = (o) => { const max = Math.round(clamp(o.max ?? 5, 1, MAX)); return { max, level: Math.round(clamp(o.level ?? 3, 0, max)), stat: STAT[o.stat] ? o.stat : 'speed' }; };
// The coin stands in the slot (dy = 0), hops or sinks into the box; null = no coin.
function layCoin(g, dy) { const { mesh, base } = g.userData.up.coin, p = mesh.geometry.attributes.position; for (let i = 0; i < base.length / 3; i++) dy == null ? p.setXYZ(i, SLOT[0], 0.6, 0.2) : p.setXYZ(i, base[i * 3], base[i * 3 + 1] + dy + 0.08, base[i * 3 + 2]); p.needsUpdate = true; }
// Show another level without rebuilding. The gilded roof and the empty slot mean: nothing left to buy.
export function setLevel(g, level, max = g.userData.up.max) {
  const u = g.userData.up; u.max = Math.round(clamp(max, 1, MAX)); u.level = Math.round(clamp(level, 0, u.max)); const top = u.level >= u.max;
  g.getObjectByName('arrow').children[0].material = top ? u.gilt : u.paint; const T = u.tip, q = T.mesh.geometry.attributes.position; for (let i = 0; i < T.base.length / 3; i++) q.setXYZ(i, ...(top ? [T.base[i * 3], T.base[i * 3 + 1], T.base[i * 3 + 2]] : [0, 0.3, 0])); q.needsUpdate = true;
  layCoin(g, top ? null : 0); layLamps(g); return g;
}
const pose = (g, lift, squash = 0) => { const a = g.getObjectByName('arrow'); a.position.y = ROOF + lift; a.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5); };
const bounce = (t, f, d) => Math.sin(t * TAU * f) * Math.exp(-t * d);
export const BUY_TIME = 2.2, BUY_HIT = 0.8; // seconds; at BUY_HIT the lamp lights: play the ding there
// One purchase, s seconds after paying: the coin drops, the lever comes down, the roof ducks, then clunk: it shoots up, one more lamp lights and all settles.
export function buy(g, s, level) {
  const u = g.userData.up, hit = s >= BUY_HIT, want = hit ? level : level - 1; if (u.level !== want) setLevel(g, want); const top = u.level >= u.max, e = s - BUY_HIT, end = top ? HIGH : REST, was = REST;
  const back = sstep(1.6, 1.95, s); layCoin(g, !(s < 0.5 || (!top && s > 1.6)) ? null : s < 0.5 ? 0.16 * Math.sin(clamp(s / 0.24) * Math.PI / 2) - 0.5 * sstep(0.22, 0.48, s) : -0.34 * (1 - back) + 0.03 * Math.sin(back * Math.PI));
  g.getObjectByName('lever').rotation.x = s < 0.4 ? -0.12 * sstep(0.2, 0.4, s) : !hit ? mix(-0.12, 1.15, sstep(0.45, 0.72, s)) : 1.15 * (1 - sstep(0, 0.5, e)) - 0.1 * bounce(Math.max(0, e - 0.4), 2.2, 5);
  const duck = sstep(0.45, 0.75, s); if (!hit) pose(g, was - 0.025 * duck, 0.14 * duck); else pose(g, end + 0.3 * Math.exp(-e * 4.2) * Math.abs(Math.cos(e * 7)) * sstep(0, 0.07, e), -0.16 * Math.exp(-e * 7) * Math.cos(e * 18));
  g.getObjectByName('sign').rotation.x = hit ? 0.2 * bounce(e, 1.35, 2.2) : 0; layLamps(g, hit ? [level - 1, 1 + 0.55 * Math.exp(-e * 5) * Math.cos(e * 13)] : null, top ? (i) => 1 + 0.16 * Math.cos((s * 1.1 - i / MAX) * TAU) : null);
}
const GAP = 0.5, LOOP = BUY_TIME + GAP * 2;
export default {
  id: ID, label: 'Upgrade Station', family: 'Signs and shops', size: [1.8, 3.3, 1.8],
  build(opts = {}) {
    const m = new Model(), { max, level, stat } = read(opts), c = new THREE.Color(opts.color || STAT[stat]).getHex(), wd = wood(new THREE.Color(opts.wood || PINE).getHex()), pt = painted(c, stat), up = [0, 0, Math.PI / 2];
    const lampN = m.node('lamps'), arrow = m.node('arrow', [PX, ROOF, PZ]), sign = m.node('sign', [SX, ARM, PZ]), lever = m.node('lever', LEVER), body = m.node('body');
    const put = (node) => (g, o = {}, laid = false) => m.add(laid ? g : on(g, 'plain'), pt, { in: node, ...(laid ? { shade: 1.16 } : {}), ...o }), add = put(body);
    coin({ add: (g, mat, o) => add(g, { ...o, shadow: true, shade: 1.25, tone: mat.userData.tb.color }) }, 0.2, { p: SLOT }, { seg: 16, both: false }); const coinN = m.items.reduce((n, i) => n + i.g.attributes.position.count, 0);
    lampParts(m, lampN, c); const iron = (g, o) => m.add(g, metal(), { in: lampN, ...o });
    foot(m, wd, lampN);
    // post, arm through it, and a brace
    m.add(trim(plank(ROOF - H - 0.06, 0.38, 0.36, { seed: 3, bevel: 0.03, col: 0 }), (ny) => ny > -0.3), wd, { tone: FRAME, p: [PX, (ROOF + H - 0.06) / 2, PZ] });
    m.add(plank(1.5, 0.13, 0.13, { axis: 'x', seed: 5 }), wd, { tone: DARKWOOD, p: [-0.13, ARM, PZ] });
    add(cut(rectPts(0.27, ROOF - BOX - 0.16), 0.03, 0.008), { tone: stat === 'value' ? 0x5a2320 : tint(c, -0.3, -0.25, 0.03), p: [PX, (ROOF + BOX) / 2 - 0.05, PZ + 0.187] });
    iron(lathe([[0.075, 0], [0.075, 0.5]], { seg: 8, fillet: 0 }), { tone: 0xffd23c, ao: false, shade: 1.25, p: [PX, ROOF - 0.07, PZ] });
    // pay box: enamel panels in a timber frame, plank lid, brass slot
    add(on(cut(rectPts(0.86, 0.66), 0.56, 0.01), 'panel'), { p: [0, H + 0.33, 0.2] }, true); add(on(cut(rectPts(0.72, 0.45), 0.04), 'up'), { shade: 1.3, p: [0, 0.605, 0.49] }, true);
    for (const x of [-0.45, 0.45]) for (const z of [-0.07, 0.47]) m.add(trim(plank(0.66, 0.12, 0.1, { seed: 11 + x * 4 + z }), (ny) => Math.abs(ny) < 0.3), wd, { tone: FRAME, p: [x, H + 0.33, z] });
    for (const [z, w, s] of [[0.36, 0.34, 21], [0.055, 0.26, 24]]) m.add(plank(1.14, w, 0.075, { axis: 'x', seed: s }), wd, { p: [0, BOX - 0.04, z], r: [-Math.PI / 2, 0, 0], tone: 0xf3d9c4 });
    iron(cut(rectPts(0.54, 0.15), 0.03, 0.01).rotateX(-Math.PI / 2), { tone: GOLD, p: [SLOT[0], BOX + 0.012, SLOT[2]] }); iron(cut(rectPts(0.44, 0.075), 0.02, 0).rotateX(-Math.PI / 2), { tone: 0x3a2433, p: [SLOT[0], BOX + 0.024, SLOT[2]] });
    // lever on its iron boss
    iron(lathe([[0.1, 0], [0.1, 0.05], [0.06, 0.07]], { seg: 10, fillet: 0, cos: 0.4 }), { tone: IRON, p: [LEVER[0] - 0.02, LEVER[1], LEVER[2]], r: [0, 0, -Math.PI / 2] });
    m.add(tube([[0.05, 0, 0], [0.09, 0.05, 0], [0.12, 0.42, 0]], 0.03, 0.03, { seg: 6, rings: 3 }), metal(), { tone: 0xa9b4c8, in: lever }); m.add(ball(0.092, 9, 6), metal(), { tone: RED, in: lever, p: [0.12, 0.47, 0] });
    // the hanging sign
    const face = [0, SY, 0], S = put(sign); S(turnZ(lathe([[SR - 0.07, -0.05], [SR, -0.05], [SR, 0.05], [SR - 0.07, 0.05]], { seg: 20, fillet: 0, cos: 0.4 })), { tone: GOLD, p: face });
    S(on(turnZ(lathe([[SR - 0.05, 0.02], [0, 0.02]], { seg: 20, fillet: 0 })), 'field'), { p: face }, true); S(on(turnZ(lathe([[0, -0.02], [SR - 0.05, -0.02]], { seg: 20, fillet: 0 })), 'back'), { p: face }, true);
    for (const x of [-0.2, 0.2]) S(extrude(rectPts(0.19, 0.36, 0, -0.07), 0.07, { bevel: 0, round: 0, holes: [rectPts(0.14, 0.14).reverse()] }), { tone: IRON, p: [x, 0, 0], r: [0, Math.PI / 2, 0] });
    EMBLEM[stat]((g, o = {}, laid) => { const p = o.p || [0, 0, 0]; S(relief(g, p[2], o.s ? o.s[2] : 1), { ...o, p: [p[0], p[1] + SY, p[2] + 0.02] }, laid); }, c);
    // the roof: lapped painted boards on a solid gable
    const rp = wood(c);
    m.add(lathe([[0.075, 0.69], [0.05, 0.76], [0.105, 0.85], [0.06, 0.93], [0, 1.03]], { seg: 10, fillet: 0, cos: 0.2 }), rp, { in: arrow, ao: false, shade: 1.1 }); const tipN = m.items[m.items.length - 1].g.attributes.position.count; // finial of the top level
    m.add(boards(cut([[-0.5, 0], [0.5, 0], [0, 0.56]], 0.46, 0.01), 0, 1.6), rp, { in: arrow, tone: 0xb3a3c8 });
    m.add(boards(cut(both([[0, 0.66], [0.28, 0.33], [0.6, 0.05]], [[0, 0.56], [0.235, 0.283], [0.557, 0.001]]), 0.68), 1), rp, { in: arrow, shade: barge }); m.add(boards(cut(both([[0, 0.745], [0.376, 0.319]], [[0, 0.66], [0.28, 0.33], [0.34, 0.2775]]), 0.74), 2), rp, { in: arrow, shade: barge });
    const g = m.done({ ao: 0.45 }), L = g.getObjectByName('lamps'), of = (geo) => { const p = geo.attributes.position.array.slice(); return p; };
    const count = (kind) => m.items.filter((i) => i.node === lampN && (kind ? i.mat === glow() : i.mat === metal())).slice(0, kind ? 1 : 2).reduce((a, i) => a + i.g.attributes.position.count, 0);
    const pay = g.getObjectByName('body').children[0]; g.userData.up = { level, tip: { mesh: arrow.children[0], base: arrow.children[0].geometry.attributes.position.array.slice(0, tipN * 3) }, coin: { mesh: pay, base: pay.geometry.attributes.position.array.slice(0, coinN * 3) }, max, paint: rp, gilt: M(0xffffff, { kind: 'metal', tex: woodTex(0xffbe22, { grain: 0.7, edge: 1.4 }), reflect: 0.36, glow: 0.12 }), lamps: L.children.map((mesh) => { const lit = mesh.material === glow(); return { mesh, lit, each: count(lit), base: of(mesh.geometry), color: mesh.geometry.attributes.color.array.slice() }; }) };
    setLevel(g, level, max); return g;
  },
  animate(g, t, opts = {}) {
    if (opts.buying) { const { level } = read(opts), s = ((t % LOOP) + LOOP) % LOOP - GAP; buy(g, clamp(s, 0, BUY_TIME), level + 1); return; }
    const u = g.userData.up, top = u.level >= u.max, k = ((t % 2.4) + 2.4) % 2.4 / 2.4, wave = Math.sin(t * TAU / 2.4);
    if (top) { pose(g, HIGH + 0.025 * wave); layLamps(g, null, (i) => 1 + 0.16 * Math.cos((t / 1.2 - i / MAX) * TAU)); } // proud: roof held high, light running up the post
    else { const h = clamp((k - 0.1) / 0.32), air = 4 * h * (1 - h); pose(g, REST + 0.09 * air, 0.05 * Math.sin(clamp(k / 0.1) * Math.PI) + 0.05 * Math.sin(clamp((k - 0.42) / 0.14) * Math.PI)); }
    g.getObjectByName('sign').rotation.x = 0.035 * Math.sin(t * TAU / 4.8); g.getObjectByName('lever').rotation.x = 0;
  },
  palette: [{ key: 'color', label: 'Paint (each upgrade has its own)', design: '#2b7fee' }, { key: 'wood', label: 'Timber', design: '#dea75f' }],
  variants: [{ label: 'Faster, level 3 of 5', opts: { stat: 'speed', level: 3, max: 5 } }, { label: 'Bigger, level 2 of 4', opts: { stat: 'cap', level: 2, max: 4 } }, { label: 'Worth more, level 4 of 5', opts: { stat: 'value', level: 4, max: 5 } }, { label: 'Helper, level 1 of 3', opts: { stat: 'helper', level: 1, max: 3 } }, { label: 'Top level', opts: { stat: 'speed', level: 5, max: 5 } }, { label: 'Buying a level', opts: { stat: 'cap', level: 2, max: 5, buying: true } }],
  hitbox: [
    { type: 'cylinder', size: [0.88, H], pos: [0, 0, 0], note: 'solid foot' }, { type: 'box', size: [1.14, BOX - H, 0.72], pos: [0, H, 0.2], note: 'pay box, can be stood on' }, { type: 'box', size: [0.38, ROOF - H - 0.06, 0.36], pos: [PX, H, PZ], note: 'post' },
    { type: 'box', size: [0.94, 1.13, 0.14], pos: [SX, 1.24, PZ], note: 'hanging sign and arm' }, { type: 'box', size: [1.05, 0.34, 0.66], pos: [PX, ROOF + REST, PZ], note: 'roof' }, { type: 'box', size: [0.5, 0.32, 0.66], pos: [PX, ROOF + 0.34, PZ], note: 'roof ridge' },
  ],
  notes: 'A farm signal post: the timber post and its little painted roof make an up arrow, and one lamp climbs the post for each level you buy. The hanging sign shows what gets better: a winged wheel for faster, a heaped basket for bigger, a coin for worth more, a straw hat for a helper. Drop the coin, the lever clunks, the roof leaps and a new lamp lights. At the top level the roof turns gold with a finial on its ridge and the slot is empty. The lever and the coin are walk-through.',
};
