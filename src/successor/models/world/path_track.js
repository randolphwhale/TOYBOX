// Path Track: a bead-maze toy. One plump enamel rail runs through every point of the route; cream beads and arrow studs are
// threaded on it at an even pitch, turned wooden knobs mark the points, and a disc with a pennant marks the start.
// The route is data: opts.points [[x, y, z], ...], opts.closed, opts.curve ('smooth' | 'round' | 'line'), opts.radius (round corners),
// or opts.path = a game Path ({ length, closed, nodeS, at(s), tangentAt(s) }). Local metres, first point = start = origin.
// Beads, arrows and knobs are InstancedMeshes: one small shape each, however long the route is.
import { Model, THREE, TAU, V3, C, M, mats, lathe, extrude, ball, tint, sstep, clamp, mergeGeos, smooth } from '../worldkit.js';

const Y = 0.14, HW = 0.17, HH = 0.095, PITCH = 0.85; // rail: height of its middle above the route, half width, half height
const COLORS = { violet: 0xa869ff, gold: 0xffc62e, sky: 0x4fc0ff, mint: 0x3fe0a4, pink: 0xff78b4, white: 0xf6f2ff, ember: 0xff8438 };
const ACCENT = 0xff5f86;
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

// ------------------------------------------------------------------ parts
// The rail: rings only where the route turns (or every 3 m), so a long straight costs almost nothing.
const SEC = [[0, 1, 1.16], [0.62, 0.86, 1.1], [1, 0.25, 1], [0.86, -0.55, 0.78], [0, -1, 0.62], [-0.86, -0.55, 0.78], [-1, 0.25, 1], [-0.62, 0.86, 1.1]];
function railGeo(w) {
  const { P, S, closed, L } = w, n = P.length - 1, dir = P.slice(1).map((p, i) => p.clone().sub(P[i]).normalize()), pick = [0]; let turn = 0;
  for (let i = 1; i < n; i++) { turn += dir[i].angleTo(dir[i - 1]); if (turn > 0.13 || S[i] - S[pick[pick.length - 1]] > 3) { pick.push(i); turn = 0; } } pick.push(n);
  const pos = [], nor = [], uv = [], col = [], idx = [], m = SEC.length; let last = null;
  for (const i of pick) {
    const a = i ? dir[i - 1] : closed ? dir[n - 1] : dir[0], b = i < n ? dir[i] : closed ? dir[0] : dir[n - 1], { R, U } = basis(a.clone().add(b), last), k = Math.min(1.6, 1 / Math.max(0.3, Math.cos(a.angleTo(b) / 2))); last = R;
    SEC.forEach(([x, y, c], j) => { const v = P[i].clone().addScaledVector(R, x * HW * k).addScaledVector(U, y * HH); v.y += Y; const N = R.clone().multiplyScalar(x / HW).addScaledVector(U, y / HH).normalize(); pos.push(...v); nor.push(...N); uv.push(j / 8, S[i]); col.push(c, c, c); });
  }
  for (let r = 0; r < pick.length - 1; r++) for (let j = 0; j < m; j++) { const a = r * m + j, b = r * m + (j + 1) % m, c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(idx); return g;
}
const tinted = (g, fn) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { const [h, s] = fn(p.getX(i), p.getY(i), p.getZ(i), n.getY(i)); k.set(h).multiplyScalar(s); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
const beadGeo = (lite) => tinted(ball(1, lite ? 7 : 9, lite ? 4 : 6, 0.235, 0.14, 0.15).translate(0, Y, 0), (x, y) => [C.cream, 0.72 + 0.3 * sstep(0, 0.2, y)]);
const chevron = (w = 0.64, l = 0.58, t = 0.13, bevel = 0.04, bseg = 2) => extrude([[-w / 2, -l * 0.5, 0.05], [0, -l * 0.2, 0.03], [w / 2, -l * 0.5, 0.05], [0, l * 0.5, 0.07]], t, { bevel, round: 0.04, steps: bseg, bseg }).rotateX(-Math.PI / 2).rotateY(Math.PI); // points to +Z
const arrowGeo = (lite) => tinted(chevron(0.64, 0.58, 0.13, 0.04, lite ? 1 : 2).translate(0, Y + 0.09, 0), (x, y, z, ny) => [ACCENT, ny > 0.5 ? 1.05 : 0.86]);
const knobGeo = (lite) => { // turned beech knob with a painted button on top
  const k = lathe([[0, 0], [0.32, 0, 0.02], [0.37, 0.11, 0.07], [0.3, 0.24, 0.04], [0.22, 0.26, 0.01]], { seg: lite ? 9 : 12, steps: 1 }), b = lathe([[0.235, 0.23], [0.235, 0.3, 0.04], [0.14, 0.355, 0.06], [0, 0.365]], { seg: lite ? 9 : 12, steps: 1 });
  return mergeGeos([tinted(k, (x, y) => [0xf2b768, 0.72 + 0.34 * sstep(0, 0.17, y)]), tinted(b, (x, y) => [ACCENT, 0.8 + 0.28 * sstep(0.2, 0.28, y)])]);
};
function instances(g, name, list, mat, geo) {
  if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length), mt = new THREE.Matrix4(), s = V3();
  list.forEach(([p, { F, R, U }, k = 1], i) => im.setMatrixAt(i, mt.makeBasis(R, U, F).scale(s.set(k, k, k)).setPosition(p)));
  im.name = name; im.castShadow = im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingBox(); im.computeBoundingSphere(); g.add(im);
}
// Pennant: hangs from the pole along +X, ripples in animate()
function pennant() { const N = 7, pos = [], T = 0.03, at = (i, s, f) => { const u = i / N; return [u * 0.92, (s ? 1 : -1) * 0.25 * (1 - u * 0.82), f * T * (1 - u * 0.4)]; };
  const q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < N; i++) { q(at(i, 0, 1), at(i + 1, 0, 1), at(i + 1, 1, 1), at(i, 1, 1)); q(at(i + 1, 0, -1), at(i, 0, -1), at(i, 1, -1), at(i + 1, 1, -1)); q(at(i, 1, 1), at(i + 1, 1, 1), at(i + 1, 1, -1), at(i, 1, -1)); q(at(i, 0, -1), at(i + 1, 0, -1), at(i + 1, 0, 1), at(i, 0, 1)); } q(at(N, 0, 1), at(N, 0, -1), at(N, 1, -1), at(N, 1, 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(g, 0.5); }
const POLE = [0.42, 0.1, 0];
const posts = (w, o) => (o.posts ? w.nodes.map((p, i) => [p, i]).filter(([p, i]) => i && p.y > 0.3) : []);

export default {
  id: 'path_track', label: 'Path Track', family: 'Contraptions', size: [10.6, 1.6, 10.6],
  build(opts = {}) {
    const w = route(opts), col = COLORS[opts.color] ?? opts.color ?? COLORS.violet, paint = M(0xffffff, { tex: 'paint', kind: 'gloss' }), wood = mats.wood(0xffcb82), m = new Model();
    const f0 = basis(w.at(0.25).sub(w.at(0))), yaw = Math.atan2(f0.F.x, f0.F.z), p0 = w.at(0);
    // start: a turned disc the rail runs into, a big arrow, and a pennant at its edge, clear of whatever rides past
    const st = m.node('start', p0.toArray(), null, [0, yaw, 0]);
    m.add(lathe([[0, 0], [0.5, 0, 0.02], [0.56, 0.1, 0.06], [0.49, 0.2, 0.03], [0.42, 0.21]], { seg: 24, steps: 2 }), wood, { in: st });
    m.add(lathe([[0.45, 0.17], [0.45, 0.24, 0.03], [0.36, 0.255, 0.04], [0, 0.265]], { seg: 24, steps: 2 }), paint, { in: st, tone: C.cream });
    m.add(chevron(0.58, 0.62, 0.1, 0.035), paint, { in: st, p: [-0.03, 0.29, 0.02], tone: ACCENT });
    m.add(lathe([[0, 0], [0.13, 0], [0.13, 0.12, 0.04], [0.06, 0.2], [0, 0.2]], { seg: 10, steps: 2 }), paint, { in: st, p: [POLE[0] + 0.06, POLE[1], 0], tone: col });
    m.add(lathe([[0, 0], [0.045, 0], [0.035, 1.35], [0, 1.35]], { seg: 8, fillet: 0.01, steps: 1 }), wood, { in: st, p: [POLE[0] + 0.06, 0.2, 0] });
    m.add(ball(0.085, 10, 8), paint, { in: st, p: [POLE[0] + 0.06, 1.58, 0], tone: ACCENT });
    const fl = m.node('flag', [POLE[0] + 0.06, 1.24, 0], st, [0, Math.PI / 2 - 0.5, 0]); m.add(pennant(), paint, { in: fl, tone: col, ao: false, shade: 1.2 });
    // a little wooden ladybird crawls along the rail and shows which way the route runs
    if (opts.runner !== false) { const r = m.node('runner', [0, 0, 0]);
      m.add(ball(0.2, 14, 7, 1, 0.92, 1.2).translate(0, 0, 0), paint, { in: r, tone: 0xff4a38, ao: false, shade: (x, y, z) => (Math.abs(x) < 0.018 ? 0.4 : 1) * (0.75 + 0.25 * sstep(-0.05, 0.12, y)) });
      m.add(ball(0.12, 10, 7, 1, 0.9, 0.9), paint, { in: r, p: [0, 0.03, 0.22], tone: C.navy, ao: false });
      for (const s of [-1, 1]) { m.add(ball(0.04, 8, 6), paint, { in: r, p: [s * 0.055, 0.075, 0.3], tone: C.white, ao: false }); for (const [y, z] of [[0.115, 0.1], [0.12, -0.09]]) m.add(ball(0.05, 8, 5, 1, 0.5, 1), paint, { in: r, p: [s * 0.115, y + 0.012, z], r: [0, 0, -s * 0.62], tone: C.navy, ao: false }); } }
    for (const [p] of posts(w, opts)) { // optional legs for a route in the air
      const h = p.y + 0.04; m.add(lathe([[0, 0], [0.24, 0], [0.24, 0.09, 0.03], [0.1, 0.17, 0.04], [0.075, h * 0.5], [0.1, h], [0, h]], { seg: 10, steps: 2 }), wood, { p: [p.x, 0, p.z] }); }
    const g = m.done({ ao: 0.4 });
    const rail = new Model(); rail.add(railGeo(w), paint, { tone: col, ao: false }); const rm = rail.done({ ao: 0 }).children[0]; rm.name = 'rail'; g.add(rm);
    // studs sit at an even pitch, centred between two knobs so they never touch one; the middle stud and every fourth from it is an arrow
    const lite = w.L > 60 || w.nodes.length > 24, beads = [], arrows = [], N = w.nodeS.length, last = N - 1;
    for (let k = 0; k < (w.closed ? N : last); k++) {
      const a = w.nodeS[k] + (k ? 0.6 : 0.92), b = (k < last ? w.nodeS[k + 1] : w.L) - (k < last ? 0.6 : w.closed ? 0.92 : 0.75), n = b < a ? 0 : Math.floor((b - a) / PITCH + 0.15) + 1, h = n >> 1, mid = (a + b) / 2;
      for (let i = 0; i < n; i++) { const s = mid + (i - (n - 1) / 2) * PITCH; ((i - h) % 4 === 0 && (n > 1 || k % 2 === 0) ? arrows : beads).push([w.at(s), w.frame(s)]); }
    }
    instances(g, 'beads', beads, paint, beadGeo(lite)); instances(g, 'arrows', arrows, paint, arrowGeo(lite));
    instances(g, 'knobs', w.nodes.map((p, i) => [p, w.frame(w.nodeS[i]), !w.closed && i === last ? 1.3 : 1]).slice(1), paint, knobGeo(lite));
    g.userData.route = w; this.animate(g, 0, opts); return g;
  },
  animate(group, t, opts = {}) {
    const w = group.userData.route, r = group.getObjectByName('runner'), f = group.getObjectByName('flag');
    if (r) { const sp = 1.1, span = w.closed ? w.L : Math.max(0.1, w.L - 1.6), s = w.closed ? (1.2 + t * sp) % w.L : 0.9 + (t * sp) % span, { F, R, U } = w.frame(s); 
      // it hops over every knob and over the start disc
      let hop = 0; w.nodeS.forEach((a, i) => { let d = Math.abs(s - a); if (w.closed) d = Math.min(d, w.L - d); hop = Math.max(hop, (i ? 0.3 : 0.32) * sstep(i ? 0.85 : 1.15, i ? 0.35 : 0.6, d)); });
      r.position.copy(w.at(s)).addScaledVector(U, HH + 0.05 + hop); r.position.y += Y; r.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F)); const e = w.closed ? 1 : clamp(Math.min(s - 0.9, w.L - 0.7 - s) / 0.35, 0.01, 1); r.scale.setScalar(e * 1.35); }
    if (f) { const p = f.children[0].geometry.attributes.position, b = p.userData0 || (p.userData0 = p.array.slice()); for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, b[i * 3 + 2] + Math.sin(x * 8 - t * 5) * 0.07 * Math.min(1, x * 2.4)); p.setY(i, b[i * 3 + 1] - x * x * 0.1); } p.needsUpdate = true; }
  },
  variants: [
    { label: 'Closed loop', opts: {} },
    { label: 'Open S-curve', opts: { closed: false, points: [[0, 0, 0], [2.4, 0, 1.6], [2, 0, 4.2], [-1.4, 0, 5.6], [-2, 0, 8.2], [0.6, 0, 9.8]] } },
    { label: 'Rising path on legs', opts: { closed: false, posts: true, points: [[0, 0, 0], [2.2, 0.5, 2], [2.4, 1.4, 5], [-0.4, 2.3, 6.6], [-3, 3.1, 5]] } },
    { label: 'Straight lines, rounded corners, sky blue', opts: { closed: true, curve: 'round', radius: 1, color: 'sky', points: [[0, 0, 0], [3, 0, 0], [3, 0, 5], [-3, 0, 5], [-3, 0, 0]] } },
  ],
  hitbox: (opts = {}) => {
    const w = route(opts), F = w.at(0.25).sub(w.at(0)).normalize(), yaw = Math.atan2(F.x, F.z), p = w.at(0), x = POLE[0] + 0.06;
    return [
      { type: 'cylinder', size: [0.54, 0.3], pos: p.toArray(), note: 'start disc: solid, low enough to step on' },
      { type: 'cylinder', size: [0.1, 1.4], pos: [p.x + Math.cos(yaw) * x, p.y + 0.25, p.z - Math.sin(yaw) * x], note: 'pennant pole' },
      ...posts(w, opts).map(([q]) => ({ type: 'cylinder', size: [0.13, q.y], pos: [q.x, 0, q.z], note: 'leg' })),
    ];
  },
  notes: 'A bead-maze toy: one plump enamel rail with cream beads, turned wooden knobs on the points you drag, and pink arrow studs that show the direction. A disc with a big arrow and a waving pennant marks the start, and a small wooden ladybird crawls along to show the way. The start disc, pole and optional legs are solid. The rail itself stays walk-through like the old one, so it never trips the player or the things that ride it.',
};
