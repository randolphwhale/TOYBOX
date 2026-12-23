// Ramrod: a battering ram with a worried face. All the weight is at the front: a deep woolly chest, a low head and two big ridged
// horns, on short sturdy legs with cloven hooves. The fleece is about thirty large locks that grow from the brow, back and down.
import * as K from '../kit.js';
const { V3, clamp, sstep, mix, ease, TAU, THREE } = K;
const WOOL = '#fffaf0', WOOL_SHADE = '#c9aed6', SKIN = '#6a4fa0', SKIN_DARK = '#4a3782', MUZZLE = '#a98fd4', HORN = '#ffc526', HORN_SHADE = '#e08a14', HOOF = '#2f2250', INK = '#241838';

// ---------- pictures
// one lock of wool, tip at the bottom: lilac shade where it comes out from under the next lock and along its sides, and a bright rolled tip
const woolTex = () => K.paint(64, 64, (g, w, h) => {
  K.vgrad(g, w, h, [[0, WOOL_SHADE], [0.12, WOOL_SHADE], [0.34, '#f1e4ea'], [0.55, WOOL], [1, '#ffffff']]);
  for (const x of [0, w]) { const q = g.createLinearGradient(x, 0, Math.abs(x - w * 0.16), 0); q.addColorStop(0, K.hex(WOOL_SHADE, 0.9)); q.addColorStop(1, K.hex(WOOL_SHADE, 0)); g.fillStyle = q; g.fillRect(0, 0, w, h * 0.8); }
});
// horn: gold with growth ridges, each a dark groove with a bright lip, paler toward the tip
const RIDGES = 8;
const hornTex = () => K.paint(64, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, '#ffeaa0'], [0.3, '#ffd450'], [0.55, HORN], [1, '#f7ad1c']]);
  for (let i = 1; i < RIDGES; i++) { const y = h * (1 - i / RIDGES); g.fillStyle = K.hex(HORN_SHADE, 0.35); g.fillRect(0, y - 2.5, w, 3); g.fillStyle = K.hex('#b85f0c', 0.85); g.fillRect(0, y, w, 1.6); g.fillStyle = K.hex('#fff2b4', 0.8); g.fillRect(0, y + 1.6, w, 2); }
});
// the hide of the head: violet, lighter muzzle with a clean curved edge, two nostrils
const hideTex = () => K.paint(128, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, '#7a5db6'], [0.5, SKIN], [0.7, '#5c4394'], [1, SKIN_DARK]]);
  g.fillStyle = MUZZLE; g.beginPath(); g.moveTo(0, h * 0.84); g.bezierCurveTo(w * 0.3, h * 0.84, w * 0.36, h * 0.64, w * 0.5, h * 0.64); g.bezierCurveTo(w * 0.64, h * 0.64, w * 0.7, h * 0.84, w, h * 0.84); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  for (const s of [-1, 1]) K.oval(g, w * (0.5 + s * 0.05), h * 0.72, 2.7, 4.3, INK, s * 0.45);
});
// the face: Wobbler's eyes, the original's worried brows and an unsure mouth
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(256, (g) => {
  const roll = mode.startsWith('roll') ? +mode.slice(4) / 6 * TAU : null;
  for (const s of [-1, 1]) {
    const x = s * 0.39, y = 0.08, rx = 0.3, ry = 0.38;
    const wide = mode === 'wide' ? 1.1 : 1; if (mode === 'shut') K.line(g, [[x - 0.22, y], [x, y - 0.18, x + 0.22, y]], INK, 0.08);
    else if (mode === 'squeeze' || (mode === 'peek' && s < 0)) K.line(g, [[x + s * 0.2, y + 0.18], [x - s * 0.18, y], [x + s * 0.2, y - 0.18]], INK, 0.09);
    else {
      K.oval(g, x, y, rx * wide, ry * wide, '#ffffff'); const px = roll === null ? x - s * 0.05 : x + Math.cos(roll * s) * 0.12, py = roll === null ? y - 0.03 : y + Math.sin(roll * s) * 0.14, k = roll === null ? 1 : 0.8;
      K.oval(g, px, py, 0.17 * k, 0.24 * k, INK); K.oval(g, px + 0.06, py + 0.1, 0.055, 0.075, '#ffffff');
    }
    K.poly(g, [[s * 0.12, 0.72], [s * 0.18, 0.86, s * 0.42, 0.71], [s * 0.7, 0.55, s * 0.78, 0.34], [s * 0.58, 0.48, s * 0.4, 0.53], [s * 0.16, 0.57, s * 0.12, 0.72]], INK);
  }
  if (roll !== null) K.oval(g, 0, -0.78, 0.09, 0.08, INK);
  else K.line(g, [[-0.19, -0.93], [-0.1, -0.82, 0, -0.89], [0.1, -0.96, 0.19, -0.85]], INK, 0.065);
}, 0.9);

// ---------- fleece
// a smooth hull from a few ellipsoids [y, z, rx, ry, rz]; returns fn(direction) -> [point, normal] as seen from the centre c
function hull(list, c, k) {
  const f = (x, y, z) => { let d = 9; for (const [cy, cz, rx, ry, rz] of list) { const a = x / rx, b = (y - cy) / ry, e = (z - cz) / rz, k0 = Math.hypot(a, b, e), q = k0 * (k0 - 1) / (Math.hypot(a / rx, b / ry, e / rz) || 1), h = Math.max(k - Math.abs(q - d), 0) / k; d = Math.min(d, q) - h * h * k * 0.25; } return d; };
  return (d) => {
    let lo = 0, hi = 2; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; f(c.x + d.x * m, c.y + d.y * m, c.z + d.z * m) < 0 ? (lo = m) : (hi = m); }
    const p = c.clone().addScaledVector(d, lo), e = 0.01; return [p, V3(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize()];
  };
}
// rows of overlapping locks on a hull. They grow away from the pole direction A. Row: [root angle, tip angle, how many, start half a step on, thickness]
// a lock lengthwise, root to tip: [how far along, width, height]. It is a teardrop dome, so every edge that shows is a round scallop.
// The locks on the back make the outline of the whole animal, so they are cut finer
const LOCK = [[0, 0.6, 0], [0.34, 1.05, 0.68], [0.62, 1.16, 1], [0.86, 1.1, 0.76], [1, 0.94, -0.1]], CROWN = [[0, 0.6, 0], [0.24, 0.95, 0.55], [0.44, 1.1, 0.87], [0.62, 1.16, 1], [0.8, 1.13, 0.87], [0.93, 1.03, 0.5], [1, 0.94, -0.1]], ROUND = 0.5, SOFT = 0.45;
// points across a lock, evenly round its half-circle tip: [sideways -1..1, height]
const across = (n) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n - 0.5) * Math.PI; return [Math.sin(a), i % n ? Math.cos(a) : -0.2]; });
// is a triangle wholly under one lock? over: for each point, the locks above it
const buried = (over, tri) => over[tri[0]].some((l) => over[tri[1]].includes(l) && over[tri[2]].includes(l));
// returns the coat, and over(direction): which locks safely cover the hull there. Buried triangles are left out
function fleece(surf, A, W, rows, skip = () => false) {
  const side = V3().crossVectors(W, A), dir = (a, b) => A.clone().multiplyScalar(Math.cos(a)).addScaledVector(W, Math.cos(b) * Math.sin(a)).addScaledVector(side, Math.sin(b) * Math.sin(a));
  const out = [], locks = [];
  rows.forEach(([a0, a1, n, half], row) => { // where the locks lie, spaced evenly round their row
    const N = 72, am = mix(a0, a1, 0.6), len = [0]; let q = surf(dir(am, 0))[0]; for (let i = 1; i <= N; i++) { const r = surf(dir(am, i / N * TAU))[0]; len.push(len[i - 1] + r.distanceTo(q)); q = r; }
    const turn = (s) => { const w = Math.floor(s), x = (s - w) * len[N]; let i = 0; while (len[i + 1] < x) i++; return (w + (i + (x - len[i]) / (len[i + 1] - len[i])) / N) * TAU; };
    for (let i = 0; i < n; i++) { const s0 = (i + (half ? 0.5 : 0)) / n, [p, nn] = surf(dir(mix(a0, a1, 0.7), turn(s0))); if (!skip(p, nn)) locks.push({ row, nn, at: (u, v, w) => [mix(a0, a1, u * (1 - ROUND * u * (1 - Math.sqrt(1 - v * v)))), turn(s0 + v * w * 0.5 / n)] }); }
  });
  for (const l of locks) { l.mid = l.at(0, 0, 1)[1]; l.half = [l.mid - l.at(0, -1, 1)[1], l.at(0, 1, 1)[1] - l.mid]; }
  const over = (d, row = -1, edge = 0.86) => { const a = d.angleTo(A), b = Math.atan2(d.dot(side), d.dot(W)); return locks.filter((l) => { if (l.row <= row) return false; const o = b - l.mid - Math.round((b - l.mid) / TAU) * TAU, v = o / l.half[o < 0 ? 0 : 1]; return Math.abs(v) < edge && a < l.at(edge - 0.02, v, 1)[0] && a > l.at(0.12, 0, 1)[0]; }); };
  locks.forEach(({ row, nn: mn, at }) => {
    const thick = rows[row][4], cuts = mn.y < -0.35 ? 6 : 8, prof = mn.y > 0.6 ? CROWN : LOCK, V = across(cuts), COLS = cuts + 1, pos = [], uv = [], idx = [], big = [], gone = [];
    prof.forEach(([u, wide, high]) => V.forEach(([v, arch]) => { const d = dir(...at(u, v, wide)), [p, nn] = surf(d); gone.push(over(d, row)); p.addScaledVector(nn, thick * high * arch); pos.push(p.x, p.y, p.z); big.push(nn); uv.push(0.5 + 0.47 * v, 0.99 - u * 0.98); }));
    const tri = (...t) => { if (!buried(gone, t)) idx.push(...t); };
    for (let j = 0; j < prof.length - 1; j++) for (let m = 0; m < cuts; m++) { const a = j * COLS + m, b = a + 1, c = a + COLS, d = c + 1; if (m < cuts / 2) { tri(a, c, d); tri(a, d, b); } else { tri(a, c, b); tri(b, c, d); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (V3().fromBufferAttribute(g.attributes.normal, (prof.length - 2) * COLS + cuts / 2).dot(mn) < 0) { K.flip(g); g.computeVertexNormals(); }
    const nr = g.attributes.normal, v = V3(); big.forEach((b, j) => { v.fromBufferAttribute(nr, j).lerp(b, SOFT).normalize(); nr.setXYZ(j, v.x, v.y, v.z); }); out.push(g); // light falls over the whole fleece as one soft form; the picture draws the locks
  });
  return [K.merge(out), over];
}
// the smooth hide under the locks, only where it can be seen
const under = (surf, detail, over) => {
  const g = K.weld(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), P = g.attributes.position, I = g.index.array, gone = [];
  for (let i = 0; i < P.count; i++) { const d = V3().fromBufferAttribute(P, i).normalize(), [p] = surf(d); gone.push(over(d, -1, 0.74)); P.setXYZ(i, p.x, p.y, p.z); }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.count).fill([0.5, 0.95]).flat(), 2)); K.smooth(g);
  const keep = []; for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; if (!buried(gone, t)) keep.push(...t); } g.setIndex(keep); return g;
};
// tie every point of a shape to joints: fn(x, y, z) -> [[joint number, weight], ...]
const bind = (g, fn) => { const P = g.attributes.position, I = [], W = []; for (let i = 0; i < P.count; i++) { const w = typeof fn === 'number' ? [[fn, 1]] : fn(P.getX(i), P.getY(i), P.getZ(i)); for (let c = 0; c < 4; c++) { I.push(w[c]?.[0] ?? 0); W.push(w[c]?.[1] ?? 0); } } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); return g; };

// ---------- layout. Everything is modelled in place, standing still; joints bend it
const KEYS = ['FL', 'FR', 'BL', 'BR'], FOOT = { FL: [-0.25, 0.14], FR: [0.25, 0.14], BL: [-0.21, -0.52], BR: [0.21, -0.52] }, HIP = 0.45, THIGH = 0.2, SHIN = 0.16, ANKLE = 0.09, STAND = 0.001;
const HEAD = [0, 0.8, 0.4], RUMP = [0, 0.66, -0.25], TAIL = [0, 0.78, -0.84], TILT = -0.4, EAR = [0.16, -0.06, 0.14], SKULL = [0, -0.06, 0.25];
const JOINTS = ['body', 'rump', 'head', 'tail', 'earL', 'earR', ...KEYS.flatMap((k) => ['leg' + k, 'shin' + k, 'hoof' + k])], JN = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
const cache = {};
function shapes(coat = 1) { // coat: how deep the wool is
  if (cache['wool' + coat]) return cache;
  const surf = hull([[0.77, 0.0, 0.47, 0.42, 0.35], [0.68, -0.47, 0.35, 0.33, 0.35]], V3(0, 0.7, -0.2), 0.2), pole = V3(0, 0.42, 0.91).normalize();
  const spine = (x, y, z) => { const r = 1 - sstep(-0.5, 0.05, z); return [[JN.body, 1 - r], [JN.rump, r]]; };
  const [locks, over] = fleece(surf, pole, V3(0, pole.z, -pole.y), [[2.1, 2.98, 5, 0, 0.1], [1.7, 2.55, 6, 1, 0.12], [1.18, 2.05, 7, 0, 0.135], [0.68, 1.52, 7, 1, 0.135], [0.15, 1.0, 5, 0, 0.12]].map((q) => [...q.slice(0, 4), q[4] * coat]), (p, n) => n.y < -0.86 || (p.z > 0.26 && Math.abs(p.x) < 0.27 && p.y > 0.66 && p.y < 0.9)) /* none where the belly, collar or head hide them */;
  const top = K.loft([[-0.075, 0.12, 0.135, 0.02], [-0.045, 0.158, 0.185, 0.015], [0.02, 0.15, 0.16], [0.07, 0.1, 0.1, -0.02], [0.09, 0.02, 0.02, -0.02]], { seg: 18, rings: 4, capA: false, f: (u) => 0.82 + 0.2 * Math.abs(Math.cos(Math.PI * 5 * (u - 0.5))) }); K.place(top, { p: [0, HEAD[1] + 0.225, HEAD[2] + 0.165], r: [0.25, 0, 0] }); { const u = top.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, mix(0.05, 0.62, u.getY(i))); }
  const tail = K.loft([[-0.17, 0.02, 0.02, -0.02], [-0.13, 0.075, 0.07, -0.02], [-0.04, 0.09, 0.08], [0.04, 0.05, 0.05, 0.02], [0.07, 0.01, 0.01, 0.03]], { seg: 8, rings: 4 }); { const u = tail.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, mix(0.1, 0.95, u.getY(i))); } K.place(tail, { p: [TAIL[0], TAIL[1], TAIL[2] - 0.03], r: [0.5, 0, 0] });
  // a plump collar where the neck leaves the fleece
  const collar = K.tube(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return V3(0.2 * Math.sin(a), 0.72 + 0.22 * Math.cos(a), 0.35 - 0.02 * Math.cos(a)); }), 0.075, 0.075, { seg: 5, rings: 12, closed: true, up: V3(0, 0, 1) }); { const P = collar.attributes.position, u = collar.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, mix(0.8, 0.35, sstep(0.14, 0.28, Math.hypot(P.getX(i), P.getY(i) - 0.72)))); }
  // woolly breeches: closed domes round the hip joints, deep inside the coat, so they never open however the leg swings
  const cuffs = KEYS.map((k) => { const g = K.loft([[0.312, 0.07, 0.08], [0.314, 0.1, 0.11], [0.36, 0.13, 0.142], [0.47, 0.115, 0.13], [0.55, 0.03, 0.04]], { seg: 9, capA: false }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, mix(0.12, 0.8, u.getY(i))); K.place(g, { p: [FOOT[k][0], 0, FOOT[k][1]] }); return bind(g, JN['leg' + k]); });
  cache['wool' + coat] = K.merge([bind(under(surf, 2, over), spine), bind(locks, spine), bind(collar, spine), bind(top, JN.head), bind(tail, JN.tail), ...cuffs]);

  const head = K.loft([[-0.34, 0.06, 0.05, 0.0], [-0.325, 0.115, 0.1, 0.0, 2.2], [-0.25, 0.145, 0.135, 0.0, 2.3], [-0.11, 0.165, 0.16, -0.005, 2.3], [0.02, 0.235, 0.19, -0.02, 2.6], [0.14, 0.255, 0.205, -0.035, 2.6], [0.25, 0.2, 0.17, -0.05, 2.2], [0.32, 0.07, 0.07, -0.06]], { seg: 18, rings: 8 });
  cache.head = head; cache.face = K.patch(head, { cy: 0, w: 0.522, h: 0.58 });

  // the path of a horn: out of the brow, up, back, down and forward again, spreading outward, with the open side of the curl turned to the front
  const N = V3(1, 0, 0.55).normalize(), F = V3(-0.55, 0, 1).normalize(), curl = [V3(0.04, 0, 0.17), V3(0.16, 0.245, 0.12)];
  for (let i = 2; i <= 12; i++) { const t = i / 12, a = 0.36 - t * 0.86 * TAU, r = 0.225 * mix(1, 0.7, t); curl.push(V3(0.22 + 0.16 * sstep(0, 0.45, t), 0.12, 0.06).addScaledVector(F, Math.sin(a) * r).addScaledVector(V3(0, 1, 0), Math.cos(a) * r).addScaledVector(N, t * t * 0.2)); }
  cache.curl = curl; cache.N = N;

  const ear = K.tube([V3(...EAR), V3(0.29, -0.11, 0.11), V3(0.42, -0.2, 0.12)], (v) => 0.004 + 0.066 * Math.sin(Math.PI * Math.min(1, 0.25 + v * 0.75)), 0.022, { seg: 6, rings: 5, up: V3(0, 0.4, 1) }); K.place(ear, { p: HEAD });
  K.tint(ear, (x, y, z, nx, ny, nz) => (nz > 0.55 ? MUZZLE : SKIN));
  const neck = K.gradY(K.tube([V3(0, 0.66, 0.1), V3(0, 0.75, 0.36), V3(0, 0.76, 0.58)], 0.15, 0.18, { seg: 8, rings: 3 }), 0.5, 0.9, SKIN_DARK, SKIN_DARK);
  const parts = [bind(ear, JN.earR), bind(K.mirrorX(ear), JN.earL), bind(neck, (x, y, z) => { const h = sstep(0.2, 0.5, z); return [[JN.body, 1 - h], [JN.head, h]]; })], hoofs = [];
  for (const k of KEYS) {
    const [x, z] = FOOT[k], b = k[0] === 'B' ? -0.012 : 0.012;
    const g = K.gradY(K.loft([[0.075, 0.075, 0.08], [0.13, 0.066, 0.07], [0.2, 0.07, 0.075, b * 0.4], [0.25, 0.08, 0.086, b], [0.33, 0.072, 0.08]], { seg: 8, rings: 4, capA: false, capB: false }), 0.08, 0.32, SKIN_DARK, SKIN); K.place(g, { p: [x, 0, z] });
    parts.push(bind(g, (X, y) => { const s = sstep(0.27, 0.23, y), h = sstep(0.12, 0.08, y); return [[JN['leg' + k], 1 - s], [JN['shin' + k], s * (1 - h)], [JN['hoof' + k], s * h]]; }));
    const cleft = (u) => (Math.abs(u - 0.5) < 0.01 ? 0.62 : 1), h = K.crease(K.loft([[0, 0.112, 0.13, 0.03], [0.022, 0.122, 0.142, 0.032], [0.108, 0.082, 0.09, 0.008]], { seg: 12, capB: false, f: cleft }), 62); K.tint(h, (X, Y, Z) => (Math.abs(X) < 1e-3 && Z > 0.04 ? 0.45 : 1)); K.place(h, { p: [x, 0, z] }); hoofs.push(bind(h, JN['hoof' + k]));
  }
  cache.hide = K.merge(parts); cache.hoofs = K.merge(hoofs); return cache;
}
// a horn: rings along the curl, four to a growth ridge, each ridge a soft swelling between two grooves. Fourteen sides at the thick end, fewer toward the tip
function horns(fat, turn = 1) {
  const S = shapes(), c = new THREE.CatmullRomCurve3(S.curl.slice(0, Math.round(12 * turn)), false, 'centripetal'), steps = turn < 1 ? [1, 1.09] : [1, 1.06, 1.1, 1.07], pos = [], uv = [], idx = [], rings = [];
  for (let i = 0; i < RIDGES; i++) for (let q = 0; q < steps.length; q++) {
    const v = (i + q / steps.length) / RIDGES, p = c.getPointAt(v), T = c.getTangentAt(v), a = T.clone().cross(S.N).normalize(), b = a.clone().cross(T), r = 0.12 * fat * Math.pow(1 - v, 0.6) * steps[q], n = Math.round(mix(14, 6, sstep(0.05, 0.8, v)));
    rings.push([pos.length / 3, n]); for (let k = 0; k <= n; k++) { const w = k / n * TAU, o = p.clone().addScaledVector(a, Math.cos(w) * r).addScaledVector(b, Math.sin(w) * r); pos.push(o.x, o.y, o.z); uv.push(k / n, v); }
  }
  const tip = c.getPointAt(1); rings.push([pos.length / 3, 1]); pos.push(...tip, ...tip); uv.push(0, 1, 1, 1);
  for (let j = 1; j < rings.length; j++) { const [a, n] = rings[j - 1], [b, m] = rings[j]; for (let i = 0, k = 0; i < n || k < m;) if (k === m || (i < n && (i + 1) / n <= (k + 1) / m)) { idx.push(a + i, b + k, a + i + 1); i++; } else { idx.push(a + i, b + k, b + k + 1); k++; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); K.smooth(g); return K.merge([g, K.mirrorX(g)]);
}
// a lamb has a big head and two stubby horns, a grown ram a deep winter coat, an old one very heavy horns. [horn thickness, how much of the curl, head size, depth of the wool]
const AGE = { s: [0.9, 0.5, 1.16, 1], m: [1, 1, 1, 1], l: [1.1, 1, 0.96, 1.55], xl: [1.3, 1, 0.94, 1] };

function build({ size = 'm' } = {}) {
  const [, , skull, coat] = AGE[size], S = shapes(coat), M = new K.Model('ramrod'), front = [HEAD[0], HEAD[1], HEAD[2] + 0.16 * (coat - 1)] /* deep wool pushes the head forward, so the horns stay clear */, up = ([x, y, z], [a, b, c]) => [x - a, y - b, z - c], O = [0, 0.3, 0], hg = (cache['horn' + size] ||= horns(...AGE[size].slice(0, 2)));
  M.joint('hips', null, O); M.joint('body', 'hips'); M.joint('rump', 'body', up(RUMP, O)); M.joint('tail', 'rump', up(TAIL, RUMP)); M.joint('head', 'hips', up(front, O)).userData.rest.s.setScalar(skull); M.coat = coat;
  M.each((s, k) => M.joint('ear' + k, 'head', [s * EAR[0], EAR[1], EAR[2]]));
  for (const k of KEYS) { M.joint('leg' + k, null, [FOOT[k][0], HIP, FOOT[k][1]]); M.joint('shin' + k, 'leg' + k, [0, -THIGH, 0]); M.joint('hoof' + k, 'shin' + k, [0, -SHIN, 0]); }
  cache.woolMap ||= woolTex(); cache.hideMap ||= hideTex(); cache.hornMap ||= hornTex();
  const at = { p: SKULL, r: [TILT, 0, 0], s: 1.07 };
  M.tinted = [M.skin(S['wool' + coat], K.mat('#ffffff', { finish: 'cloth', map: cache.woolMap }), JOINTS, { name: 'wool' }), M.skin(S.hide, K.mat('#ffffff'), JOINTS, { name: 'hide' }), M.skin(S.hoofs, K.mat(HOOF, { finish: 'satin', spec: 0.05 }), JOINTS, { name: 'hooves' }),
    M.add(S.head, K.mat('#ffffff', { map: cache.hideMap }), 'head', { ...at, name: 'skull' }), M.add(hg, K.mat('#ffffff', { finish: 'satin', spec: 0.3, map: cache.hornMap }), 'head', { name: 'horns' })];
  for (const m of M.tinted) { const src = m.material; m.material = src.clone(); m.material.onBeforeCompile = src.onBeforeCompile; m.material.customProgramCacheKey = src.customProgramCacheKey; m.userData.base = m.material.color.clone(); }
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { ...at, name: 'face' });
  M.socket('hatTop', 'head', [0, 0.27, 0.1]); return M.bake();
}
const DOWN = V3(0, -1, 0), X = V3(1, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V3();
// put each hoof where it should be, never with its toe or heel in the ground; the leg follows and bends at the knee. at: { x, y, z: moved from its footprint, pitch: toe down }
function stand(J, fn = () => ({})) {
  for (const n of ['hips', 'body', 'rump']) J[n].updateMatrix();
  for (const k of KEYS) {
    const { x = 0, y = 0, z = 0, pitch = 0 } = fn(k) || {}, L = J['leg' + k], S = J['shin' + k], H = J['hoof' + k], back = k[0] === 'B';
    const h = V3(FOOT[k][0], HIP - STAND - 0.3, FOOT[k][1]); _m.multiplyMatrices(J.hips.matrix, J.body.matrix); if (back) { h.sub(J.rump.userData.rest.p); _m.multiply(J.rump.matrix); } h.applyMatrix4(_m);
    const sole = ANKLE * Math.cos(pitch) + Math.sin(pitch) * (pitch > 0 ? 0.174 : -0.112); // how far toe or heel reaches below the ankle
    const foot = V3(FOOT[k][0] + x, Math.max(ANKLE + y, sole), FOOT[k][1] + z), d = foot.sub(h), len = clamp(d.length(), 0.09, THIGH + SHIN - 0.0005), bend = back ? 1 : -1;
    const a = Math.acos(clamp((THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len), -1, 1)), b = Math.acos(clamp((SHIN * SHIN + len * len - THIGH * THIGH) / (2 * SHIN * len), -1, 1));
    L.position.copy(h); L.quaternion.setFromUnitVectors(DOWN, d.normalize()).multiply(_q.setFromAxisAngle(X, bend * a)); S.quaternion.setFromAxisAngle(X, -bend * (a + b));
    _q2.copy(L.quaternion).multiply(S.quaternion).invert(); H.quaternion.copy(_q2).multiply(_q.setFromAxisAngle(X, pitch));
  }
}
// ---------- motion
const HOT = new THREE.Color(1, 0.13, 0.1), _c = new THREE.Color();
const bump = (a, b, u) => (u > a && u < b ? Math.sin((u - a) / (b - a) * Math.PI) : 0), span = (a, b, u) => ease(clamp((u - a) / (b - a), 0, 1));
// one stride: on the ground the hoof travels back at a steady speed, then swings forward with the toe tucked. duty = share of the time on the ground
function stride(u, duty, reach, lift) {
  u = ((u % 1) + 1) % 1; if (u < duty) return { z: reach * (1 - 2 * u / duty) };
  const s = (u - duty) / (1 - duty), up = Math.sin(s * Math.PI); return { z: -reach + 2 * reach * ease(s), y: lift * up, pitch: 0.9 * up * (1 - s) };
}
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), W = K.wave, B = J.hips, H = J.head;
  const sq = (k) => { J.body.scale.set(1 + k * 0.45, 1 - k, 1 + k * 0.4); H.position.y -= 0.42 * k; }, ears = (up, flick = 0) => { J.earL.rotation.z = -up - flick; J.earR.rotation.z = up; };
  let mode = (t % 3.3) < 0.12 ? 'shut' : 'open', red = 0, feet;
  if (anim === 'walk') {
    // four slow beats; the heavy front dips onto each forefoot, the rump and tail sway after it
    const f = t * 2.1, p = f * TAU; B.position.y += -0.042 + 0.012 * Math.cos(p * 2); B.rotation.z = 0.045 * Math.sin(p); B.position.x = 0.018 * Math.sin(p + 0.3); sq(0.02 * Math.cos(p * 2 + 0.6)); J.rump.rotation.y = 0.07 * Math.sin(p - 0.7); J.rump.rotation.z = -0.06 * Math.sin(p - 0.5);
    H.rotation.x = 0.06 + 0.07 * Math.cos(p * 2 - 0.9); H.rotation.z = -0.05 * Math.sin(p - 0.3); H.position.y -= 0.012 * Math.cos(p * 2 - 0.9); ears(0.14 * Math.cos(p * 2 - 1.9)); J.tail.rotation.y = 0.45 * Math.sin(p - 1.2);
    const at = { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 }; feet = (k) => stride(f + at[k], 0.56, 0.16, 0.075);
  } else if (anim === 'windup') {
    // startles and sinks back on its haunches, drops the horns, rakes the ground three times with one forefoot, coils and shivers. 1.3 s, then it goes
    const u = t % 1.65, back = span(0, 0.3, u) * (1 - span(1.42, 1.65, u)), low = span(0.2, 0.45, u) * (1 - span(1.42, 1.65, u)), coil = span(1.05, 1.28, u) * (1 - span(1.42, 1.65, u)), gasp = bump(0, 0.36, u), r = clamp((u - 0.4) / 0.24, 0, 2.999), q = r % 1, raking = u > 0.4 && u < 1.12;
    const reach = q < 0.45 ? mix(-0.13, 0.22, ease(q / 0.45)) : mix(0.22, -0.13, ease((q - 0.45) / 0.55)), drag = raking && q > 0.45 ? Math.sin((q - 0.45) / 0.55 * Math.PI) : 0;
    B.position.z = -0.13 * back - 0.05 * coil + 0.025 * drag; B.position.y -= 0.045 * back + 0.02 * coil; B.rotation.x = -0.1 * back + 0.02 * drag; B.position.x = 0.007 * Math.sin(u * 70) * low; sq(0.05 * low + 0.05 * coil); J.rump.rotation.x = 0.12 * back;
    H.rotation.x = -0.3 * gasp + 0.52 * low + 0.12 * coil + 0.07 * drag; H.position.y += 0.05 * gasp - 0.05 * low; H.position.z -= 0.03 * coil; ears(0.5 * gasp - 0.35 * low); J.tail.rotation.x = -0.6 * back; J.tail.rotation.y = 0.25 * Math.sin(u * 40) * low;
    red = low * (0.46 + 0.42 * Math.sin(u * 22)); mode = u < 0.42 ? 'wide' : 'open';
    const settle = span(1.12, 1.24, u); feet = (k) => (k === 'FR' && raking ? { z: reach * (1 - settle) * (u < 0.45 ? (u - 0.4) / 0.05 : 1), y: q < 0.45 ? 0.17 * Math.sin(q / 0.45 * Math.PI) : 0, pitch: q < 0.45 ? 0.5 * Math.sin(q / 0.45 * Math.PI) : 0.25 * drag } : { x: 0.03 * back * (k[1] === 'L' ? -1 : 1) });
  } else if (anim === 'charge') {
    // a heavy gallop: hind pair shoves, the body stretches out and flies, the forefeet slam down and the back folds. Eyes shut tight, with one peek
    const f = t * 3.4, u = f % 1, p = u * TAU, fly = bump(0.2, 0.5, u) * 0.6 + bump(0.7, 0.98, u); B.position.y += -0.08 + 0.13 * fly; B.rotation.x = 0.06 + 0.13 * Math.cos(p - 0.7); J.rump.rotation.x = 0.2 * Math.cos(p - 1.5); J.body.scale.set(1 - 0.05 * fly, 1 - 0.06 * fly + 0.04 * Math.cos(p - 0.7), 1 + 0.1 * fly);
    H.rotation.x = 0.36 - 0.12 * Math.cos(p - 1.1); H.position.y -= 0.03 + 0.03 * Math.cos(p - 1.0) - 0.6 * Math.max(0, H.scale.y - 1) /* a lamb's big chin stays off the ground */; H.position.z += 0.03 + 0.05 * fly; ears(-0.25 + 0.35 * Math.cos(p - 1.9)); J.tail.rotation.x = -0.7 + 0.4 * Math.cos(p - 2.4); red = 0.12; mode = (t % 1.7) > 1.3 ? 'peek' : 'squeeze';
    const at = { FL: 0.04, FR: -0.04, BL: 0.52, BR: 0.44 }; feet = (k) => stride(f + at[k], 0.15, 0.25, 0.14);
  } else if (anim === 'dizzy') {
    // bonk: the wall drives the head back into the wool and the body piles up behind it, held for a beat; then he hops back, lands on his
    // bottom, reels, shakes it off and stands up by 1.8 s
    const u = t % 2.4, hit = span(0, 0.05, u) * (1 - span(0.17, 0.27, u)), quake = u < 0.17 ? 0.06 * K.jelly(u - 0.05, 12, 9) * hit : 0, air = clamp((u - 0.18) / 0.3, 0, 1), hop = 0.5 * air * (1 - air), sit = span(0.2, 0.48, u) * (1 - span(1.55, 1.8, u)), a = u * TAU * 1.1, shake = span(1.25, 1.36, u) * (1 - span(1.6, 1.75, u)), reel = sit * (1 - span(1.2, 1.35, u)), plop = u > 0.48 ? 0.16 * K.jelly(u - 0.48, 3, 5) : 0;
    B.position.z = 0.15 * hit - 0.14 * sit; B.position.y += hop - (0.082 - 0.04 * M.coat) * sit - 0.02 * hit; B.rotation.x = 0.17 * hit - 0.42 * sit; B.rotation.z = 0.08 * Math.sin(a) * reel; J.body.scale.set(1 + 0.04 * hit + plop * 0.45, 1 + 0.12 * hit + quake - plop, 1 - 0.27 * hit + quake + plop * 0.4); J.rump.rotation.x = 0.16 * hit;
    H.scale.multiply(_v.set(1 + 0.1 * hit, 1 + 0.08 * hit, 1 - 0.24 * hit)); H.position.z -= 0.14 * hit; H.position.y += 0.03 * hit - plop * 0.4; H.rotation.set(-0.24 * hit + 0.34 * sit + 0.16 * Math.cos(a) * reel, 0.45 * shake * Math.sin(u * 34), 0.26 * Math.sin(a + 0.5) * reel); ears(0.7 * hit - 0.3 * reel + 0.3 * Math.sin(a - 0.6) * reel + 0.6 * shake * Math.sin(u * 34 - 1)); J.tail.rotation.set(-0.8 * hit, 0.5 * shake * Math.sin(u * 34 - 1.5), 0);
    feet = (k) => { const s = k[1] === 'L' ? -1 : 1; return k[0] === 'F' ? { y: hop, z: -0.02 * sit, x: s * 0.05 * sit } : { y: hop + 0.09 * hit + 0.03 * sit, z: 0.17 * sit, x: s * 0.13 * sit, pitch: 0.7 * hit - 0.75 * sit }; };
    mode = u < 0.42 || shake > 0.3 ? 'squeeze' : u < 1.3 ? 'roll' + (Math.floor(u * 9) % 6) : 'open';
  } else if (anim === 'stomped') {
    const u = t % 2.4, f = sstep(0.3, 0.37, u) * (1 - sstep(2, 2.15, u)), j = 0.14 * K.jelly(u - 2.15, 4, 7); sq(0.5 * f + j); B.position.y -= 0.2 * f + 0.1 * Math.max(0, j); H.position.z += 0.05 * f; H.position.y += 0.05 * f; H.rotation.x = -0.27 * f; ears(-0.3 * f + 0.4 * j); J.tail.rotation.x = -0.5 * f;
    feet = (k) => ({ x: (k[1] === 'L' ? -1 : 1) * 0.15 * f, z: (k[0] === 'F' ? 0.1 : -0.08) * f }); if (u > 0.3 && u < 2.15) mode = 'roll' + (Math.floor(u * 7) % 6);
  } else if (anim === 'bounced') {
    const u = t % 1.6, k = u < 0.08 ? 0.4 * u / 0.08 : 0.4 * K.jelly(u - 0.08, 2.7, 4), late = u > 0.12 ? K.jelly(u - 0.12, 2.4, 3.5) : 0; sq(k); B.position.y -= 0.16 * Math.max(0, k); H.rotation.x = 0.35 * late; ears(0.6 * (u > 0.17 ? K.jelly(u - 0.17, 2.4, 3) : 0)); J.tail.rotation.x = 0.7 * late;
    feet = (q) => ({ x: (q[1] === 'L' ? -1 : 1) * 0.12 * Math.max(0, k) }); if (u < 0.5) mode = 'squeeze';
  } else {
    // breathes, glances nervously to one side and then the other, flicks an ear and wags its tail
    const u = t % 5, look = span(1, 1.25, u) * (1 - span(2.1, 2.35, u)) - span(2.75, 3, u) * (1 - span(4, 4.25, u)); sq(0.022 * W(t, 0.6)); B.position.x = 0.015 * look; J.rump.rotation.y = -0.05 * look;
    H.position.z += 0.07 * Math.abs(look); H.rotation.set(0.03 * W(t, 0.6, -0.15) - 0.02 * Math.abs(look), 0.31 * look, 0.05 * look); ears(0.05 * W(t, 0.6, -0.2) + 0.18 * Math.abs(look), 0.5 * bump(0.5, 0.62, u) + 0.4 * bump(0.66, 0.78, u)); J.tail.rotation.y = 0.5 * Math.sin(u * 22) * bump(3.1, 3.9, u);
  }
  stand(J, feet);
  for (const m of M.tinted) m.material.color.copy(m.userData.base).lerp(_c.copy(m.userData.base).multiply(HOT), red);
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
export default {
  id: 'enemy_charger', label: 'Ramrod', family: 'Enemies', old: 'enemy_charger',
  blurb: 'A battering ram with a worried face. The fleece is made of large overlapping locks of wool, the horns are heavy ridged curls, and he has a real ram\'s head with a pale muzzle, nostrils and ears, legs that bend and cloven hooves. He still has the big nervous eyes and worried brows of the original, and he charges with them squeezed shut, which is why he runs into walls.',
  build, animate, anims: ['idle', 'walk', 'windup', 'charge', 'dizzy', 'stomped', 'bounced'],
  hitbox: [
    { type: 'box', size: [1.08, 0.88, 0.78], pos: [0, 0.34, -0.02], bouncy: true, note: 'chest: stomp here' },
    { type: 'box', size: [0.84, 0.7, 0.5], pos: [0, 0.34, -0.66], bouncy: true, note: 'rump, lower than the chest: stomp here' },
    { type: 'box', size: [0.7, 0.34, 0.95], pos: [0, 0, -0.17], note: 'legs' },
    { type: 'box', size: [0.52, 0.66, 0.58], pos: [0, 0.42, 0.66], note: 'head' },
    { type: 'box', size: [1.26, 0.56, 0.5], pos: [0, 0.64, 0.6], sensor: true, note: 'horns: hurt Pip while he charges, and notice when he rams a wall' },
  ],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Ramrod', note: 'A lamb: a bigger head and two short horns that have not curled yet.' },
    l: { scale: 1.6, label: 'Big Ramrod', note: 'A ram in his winter coat: much deeper wool, and slightly thicker horns.' },
    xl: { scale: 2.5, label: 'Huge Ramrod', note: 'An old ram: very heavy horns and a slightly smaller head.' },
  },
  bounce: 'The fleece sinks like a cushion and springs back, the legs buckle outward, the eyes squeeze shut, and the head, ears and tail follow last.',
  notes: 'Main colours: WOOL, SKIN, MUZZLE, HORN, HOOF, INK (WOOL_SHADE, SKIN_DARK and HORN_SHADE are their shades). Joints: hips (whole body), body (squash), rump (bends the back), tail, head, earL, earR, and for each leg FL FR BL BR: leg, shin, hoof. Socket hatTop. The hooves are placed on the ground and the legs bend to reach them, so change the body freely and call stand() last. '
    + 'Ground speed of a planted hoof at normal size: walk 1.2 m/s (legacy walks at 1.2), charge 11.3 m/s (legacy dashes at 12; for another dash speed play the charge at speed / 11.3). A size multiplies both by its scale. '
    + 'Old states: idle, wander = walk, aim = windup from 0 to 0.35 s, paw = windup from 0.35 to 1.3 s, dash = charge, stunned = dizzy (starts at the bonk, squashed against the wall until 0.17 s, standing again at 1.8 s). The windup after 1.3 s and the end of "stomped" only close the loop for the gallery. The red flash tints this copy of the model only. Dust and dizzy stars are not in the model: the game makes them.',
};
