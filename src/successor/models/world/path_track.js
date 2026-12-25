// Path Track, second round, plain: one plump rail along the whole route, fat arrow beads that slide along it, and a domed start with a pennant.
// The route is data: opts.points [[x, y, z], ...], opts.closed, opts.curve ('smooth' | 'round' | 'line'), opts.radius (round corners),
// or opts.path = a game Path ({ length, closed, nodeS, at(s), tangentAt(s) }). Local metres, first point = start = origin.
import { Model, THREE, TAU, V3, lathe, extrude, sstep, clamp } from '../worldkit.js';
import { shine, YELLOW, WHITE } from './_plain.js';
const Y = 0.23, RR = 0.13, GAP = 5; // rail: height of its middle above the route, radius; metres between arrow beads
const COLORS = { violet: 0x9a63e0, gold: 0xffc824, sky: 0x3f9bf0, mint: 0x2fd0a0, pink: 0xff78b4, white: 0xffffff, ember: 0xff8438 };
const POLE = 0.5;
const loopPts = (r = 5, n = 8) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + i / n * TAU; return [Math.cos(a) * r, 0, r + Math.sin(a) * r]; });

// ------------------------------------------------------------------ the route: a dense polyline measured in metres
function route(o = {}) {
  if (o.path?.at && o.path.length > 0) { const q = o.path, n = Math.min(4000, Math.ceil(q.length / 0.2)), P = Array.from({ length: n + 1 }, (_, i) => { const a = q.at(q.closed && i === n ? 0 : i / n * q.length); return V3(a.x, a.y, a.z); }); return measure(P, q.closed, q.nodeS.map((s) => q.at(s)).map((a) => V3(a.x, a.y, a.z)), q.nodeS); }
  const src = (o.points?.length ? o.points : loopPts()).map((p) => (Array.isArray(p) ? V3(...p) : V3(p.x, p.y, p.z))), pts = src.filter((p, i) => !i || p.distanceTo(src[i - 1]) > 1e-3);
  let closed = o.closed ?? !o.points; if (closed && pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-3) pts.pop(); closed = closed && pts.length > 2;
  if (pts.length < 2) pts.push(pts[0].clone().add(V3(0, 0, 1)));
  const N = pts.length, segs = closed ? N : N - 1, P = [], at = [], curve = o.curve || 'smooth';
  if (curve === 'smooth' && N > 2) { const c = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'); for (let i = 0; i < segs; i++) { at.push(P.length); const k = clamp(Math.ceil(pts[i].distanceTo(pts[(i + 1) % N]) / 0.2), 4, 96); for (let j = 0; j < k; j++) P.push(c.getPoint((i + j / k) / segs)); } }
  else for (let i = 0; i < (closed ? N : N - 1); i++) { // straight runs, with an arc at each corner when 'round'
    const p = pts[i], a = pts[(i - 1 + N) % N].clone().sub(p), b = pts[(i + 1) % N].clone().sub(p), la = a.length(), lb = b.length(); a.normalize(); b.normalize(); const th = a.angleTo(b);
    if (curve !== 'round' || (!closed && !i) || th > Math.PI - 0.01 || th < 0.01) { at.push(P.length); P.push(p.clone()); continue; }
    const t = Math.min((o.radius ?? 1.5) / Math.tan(th / 2), Math.min(la, lb) * 0.5), r = t * Math.tan(th / 2), c = p.clone().add(a.clone().add(b).normalize().multiplyScalar(r / Math.sin(th / 2))), u = p.clone().addScaledVector(a, t).sub(c), w = p.clone().addScaledVector(b, t).sub(c), sw = Math.PI - th, k = Math.max(4, Math.ceil(sw / 0.15)); if (k % 2) at.push(P.length + (k + 1) / 2); else at.push(P.length + k / 2);
    for (let j = 0; j <= k; j++) P.push(c.clone().addScaledVector(u, Math.sin((1 - j / k) * sw) / Math.sin(sw)).addScaledVector(w, Math.sin(j / k * sw) / Math.sin(sw)));
  }
  if (closed) { if (at[0]) { const k = at[0]; P.push(...P.splice(0, k)); at.forEach((a, i) => { at[i] = a - k; }); } P.push(P[0].clone()); } else { at.push(P.length); P.push(pts[N - 1].clone()); }
  return measure(P, closed, at.map((i) => P[i]), null, at);
}
function measure(P, closed, nodes, nodeS, idx) {
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + P[i].distanceTo(P[i - 1])); const L = S[S.length - 1];
  const wrap = (s) => (closed ? ((s % L) + L) % L : clamp(s, 0, L)), find = (s) => { let a = 0, b = P.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (S[m] <= s) a = m; else b = m - 1; } return a; };
  const at = (s) => { s = wrap(s); const k = find(s); return P[k].clone().lerp(P[k + 1], (s - S[k]) / (S[k + 1] - S[k] || 1)); };
  const frame = (s) => { const h = Math.min(0.12, L / 8), F = at(s + h).sub(at(s - h)); return basis(F); };
  return { P, S, L, closed, nodes, nodeS: nodeS || idx.map((i) => S[i]), at, frame };
}
function basis(F, last) { F.normalize(); let R = V3(F.z, 0, -F.x); if (R.lengthSq() < 1e-3) R = last ? last.clone().addScaledVector(F, -last.dot(F)) : V3(1, 0, 0); R.normalize(); return { F, R, U: F.clone().cross(R).normalize() }; }

// The rail: rings only where the route turns (or every 6 m), so a long straight costs almost nothing.
function railGeo(w, m = 6) {
  const { P, S, closed } = w, n = P.length - 1, dir = P.slice(1).map((p, i) => p.clone().sub(P[i]).normalize()), pick = [0]; let turn = 0;
  for (let i = 1; i < n; i++) { turn += dir[i].angleTo(dir[i - 1]); if (turn > 0.17 || S[i] - S[pick[pick.length - 1]] > 6) { pick.push(i); turn = 0; } } pick.push(n);
  const pos = [], nor = [], idx = []; let last = null;
  for (const i of pick) {
    const a = i ? dir[i - 1] : closed ? dir[n - 1] : dir[0], b = i < n ? dir[i] : closed ? dir[0] : dir[n - 1], { R, U } = basis(a.clone().add(b), last), k = Math.min(1.6, 1 / Math.max(0.3, Math.cos(a.angleTo(b) / 2))); last = R;
    for (let j = 0; j < m; j++) { const q = (j + 0.5) / m * TAU, x = Math.sin(q), y = Math.cos(q), v = P[i].clone().addScaledVector(R, x * RR * k).addScaledVector(U, y * RR); pos.push(v.x, v.y + Y, v.z); nor.push(...R.clone().multiplyScalar(x).addScaledVector(U, y)); }
  }
  for (let r = 0; r < pick.length - 1; r++) for (let j = 0; j < m; j++) { const a = r * m + j, b = r * m + (j + 1) % m, c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const posts = (w, o) => (o.posts ? w.nodes.filter((p, i) => i && p.y > 0.3) : []);

export default {
  id: 'path_track', label: 'Path Track', family: 'Contraptions', size: [10.8, 1.8, 10.9],
  build(opts = {}) {
    const w = route(opts), rail = shine(COLORS[opts.color] ?? opts.color ?? COLORS.violet), red = shine(0xff5a50), m = new Model();
    m.add(railGeo(w), rail, { ao: false });
    for (const p of posts(w, opts)) m.add(lathe([[0.24, 0], [0.1, 0.22, 0.1], [0.1, p.y + Y]], { seg: 8, steps: 1 }), rail, { p: [p.x, 0, p.z], ao: false });
    if (!w.closed) m.add(new THREE.SphereGeometry(0.24, 8, 6), rail, { p: [w.P[w.P.length - 1].x, w.P[w.P.length - 1].y + Y + 0.06, w.P[w.P.length - 1].z], ao: false });
    // start: a dome the rail runs into, and a pennant at its edge, clear of whatever rides past
    const f = basis(w.at(0.25).sub(w.at(0))).F, st = m.node('start', w.at(0).toArray(), null, [0, Math.atan2(f.x, f.z), 0]);
    m.add(lathe([[0.68, 0], [0.66, 0.14], [0.42, 0.32], [0, 0.4]], { seg: 14, fillet: 0.06, steps: 1, cos: 0 }), red, { in: st, ao: false, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.16, y) });
    m.add(lathe([[0.075, 0.15], [0.075, 1.72], [0, 1.78]], { seg: 6, fillet: 0.03, steps: 1 }), shine(WHITE), { in: st, p: [POLE, 0, 0], ao: false });
    const fl = m.node('flag', [POLE, 1.33, 0], st);
    m.add(extrude([[0, -0.36, 0.03], [1.05, 0, 0.12], [0, 0.36, 0.03]], 0.13, { bevel: 0.045, steps: 1, bseg: 1 }), red, { in: fl, ao: false });
    const g = m.done({ ao: 0 }), n = opts.runner === false ? 0 : Math.max(1, Math.round(w.L / GAP));
    if (n) { // arrow beads, threaded on the rail
      const bead = lathe([[0, -0.3], [0.42, -0.36], [0.12, 0.44], [0, 0.44]], { seg: 8, fillet: 0.08, steps: 1, cos: 0.2 }).rotateX(Math.PI / 2).scale(1, 0.56, 1).translate(0, Y, 0); bead.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bead.attributes.position.count * 3).fill(1), 3));
      const im = new THREE.InstancedMesh(bead, shine(YELLOW), n); im.name = 'runner'; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g.add(im);
    }
    g.userData.route = w; this.animate(g, 0, opts); return g;
  },
  animate(group, t) {
    const w = group.userData.route, r = group.getObjectByName('runner'), f = group.getObjectByName('flag'), X = new THREE.Matrix4();
    if (r) { for (let i = 0; i < r.count; i++) { const s = (i / r.count * w.L + 1.3 + t * 1.4) % w.L, { F, R, U } = w.frame(s), k = Math.max(0.01, sstep(0.45, 1.05, s) * sstep(w.closed ? 0.45 : 0, w.closed ? 1.05 : 0.5, w.L - s)), p = w.at(s).addScaledVector(U, -Y * k); p.y += Y; r.setMatrixAt(i, X.makeBasis(R, U, F).scale(V3(k, k, k)).setPosition(p)); } r.instanceMatrix.needsUpdate = true; }
    if (f) f.rotation.set(0, Math.PI / 2 - 0.5 + Math.sin(t * 2.5) * 0.22, Math.sin(t * 5) * 0.05);
  },
  variants: [
    { label: 'Closed loop', opts: {} },
    { label: 'Open S-curve', opts: { closed: false, points: [[0, 0, 0], [2.4, 0, 1.6], [2, 0, 4.2], [-1.4, 0, 5.6], [-2, 0, 8.2], [0.6, 0, 9.8]] } },
    { label: 'Rising path on legs', opts: { closed: false, posts: true, points: [[0, 0, 0], [2.2, 0.5, 2], [2.4, 1.4, 5], [-0.4, 2.3, 6.6], [-3, 3.1, 5]] } },
    { label: 'Straight lines, rounded corners, sky blue', opts: { closed: true, curve: 'round', radius: 1, color: 'sky', points: [[0, 0, 0], [3, 0, 0], [3, 0, 5], [-3, 0, 5], [-3, 0, 0]] } },
  ],
  hitbox: (opts = {}) => {
    const w = route(opts), F = w.at(0.25).sub(w.at(0)).normalize(), yaw = Math.atan2(F.x, F.z), p = w.at(0);
    return [
      { type: 'cylinder', size: [0.62, 0.32], pos: p.toArray(), note: 'start dome: solid, low enough to step on' },
      { type: 'cylinder', size: [0.08, 1.5], pos: [p.x + Math.cos(yaw) * POLE, p.y + 0.25, p.z - Math.sin(yaw) * POLE], note: 'pennant pole' },
      ...posts(w, opts).map((q) => ({ type: 'cylinder', size: [0.12, q.y], pos: [q.x, 0, q.z], note: 'leg' })),
    ];
  },
  notes: 'One plump shiny rail that follows the whole route, with fat yellow arrow beads that slide along it to show the way. A red dome with a pennant marks the start. The dome, the pole and the optional legs are solid. The rail itself stays walk-through as before, so it never trips Lad or the things that ride it.',
};
