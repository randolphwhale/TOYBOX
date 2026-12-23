// Map Lectern: a grand stone table with a scroll map rolled out on it. The land stands up from the paper in relief, a path of light draws
// itself from the camp to the tower, and an armillary turns in the arms of a copper crescent moon behind it.
// Nodes: relief (hills, woods, boat: posed vertex by vertex), ink (the coloured map, wiped in from the left), route (dashes, drawRange),
// ringA / ringB / star (the armillary). opts.state: 'done' | 'filling' | 'blank'.
import { Model, THREE, M, V3, TAU, loft, lathe, tube, ring, extrude, starPts, ball, picture, mix, clamp, sstep, smooth, warp } from '../worldkit.js';
import { O, stone, copper, light, blocks, chartFloor, constellation, colorTri } from './_observatory_stations.js';

const TILT = 0.36, HUB = [0, 1.26, 0.12], W = 1.86, D = 1.26, PY = 0.035;           // table slope and middle; the flat of the paper; its top
const ARM = [0, 2.5, -0.62];                                                      // middle of the armillary
const CAMP = [-0.7, 0.42], TOWER = [0.6, -0.4];
const ROUTE = [[-0.6, 0.4], [-0.42, 0.24], [-0.28, 0.1], [-0.08, 0.13], [0.1, 0.13], [0.27, 0.05], [0.24, -0.12], [0.36, -0.25], [0.46, -0.33]];
const RIVER = [[-0.3, -0.3], [-0.14, -0.17], [-0.12, 0.0], [0.02, 0.14], [0.06, 0.27], [0.24, 0.4]];

const chart = (blank) => picture(blank ? 'map-station-blank' : 'map-station-land', 256, 176, (g, w, h) => {
  const X = (x) => (x / W + 0.5) * w, Y = (z) => (z / D + 0.5) * h, line = (l) => { g.beginPath(); l.forEach(([x, z], i) => { if (!i) return g.moveTo(X(x), Y(z)); const p = l[i - 1]; g.quadraticCurveTo(X(p[0]), Y(p[1]), X((p[0] + x) / 2), Y((p[1] + z) / 2)); if (i === l.length - 1) g.lineTo(X(x), Y(z)); }); };
  g.fillStyle = '#fff0cd'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round';
  g.save(); g.beginPath(); g.roundRect(11, 11, w - 22, h - 22, 9); g.clip();
  const coast = () => { g.beginPath(); g.moveTo(X(1), Y(0.02)); g.bezierCurveTo(X(0.72), Y(-0.02), X(0.62), Y(0.16), X(0.46), Y(0.24)); g.bezierCurveTo(X(0.3), Y(0.3), X(0.22), Y(0.36), X(0.12), Y(0.7)); g.lineTo(X(1), Y(0.7)); g.closePath(); };
  if (blank) {
    g.strokeStyle = 'rgba(196,122,78,0.95)'; g.lineWidth = 4; g.setLineDash([1, 8]); coast(); g.stroke(); line(RIVER); g.stroke();
    for (const [x, z, r] of [[-0.5, -0.3, 0.17], [-0.68, -0.05, 0.1], [0.6, -0.4, 0.13], [-0.68, 0.4, 0.12], [-0.02, -0.42, 0.1]]) { g.beginPath(); g.ellipse(X(x), Y(z), r / W * w, r / D * h, 0, 0, TAU); g.stroke(); }
  } else {
    g.fillStyle = '#a5dc7c'; g.fillRect(0, 0, w, h);
    for (const [x, z, r, c] of [[-0.55, -0.32, 0.36, '#cfe08c'], [0.55, -0.36, 0.28, '#c2e58a'], [-0.62, 0.38, 0.27, '#83cb69'], [0.05, -0.42, 0.16, '#83cb69']]) { g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(z), r / W * w, r / D * h, 0, 0, TAU); g.fill(); }
    coast(); g.strokeStyle = '#ffe9b0'; g.lineWidth = 11; g.stroke(); g.fillStyle = '#4fb4ee'; g.fill();
    g.strokeStyle = '#4fb4ee'; g.lineWidth = 9; line(RIVER); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3; for (const [x, z] of [[0.75, 0.16], [0.38, 0.47], [0.8, 0.46]]) { g.beginPath(); for (let i = -9; i <= 9; i += 1) g.lineTo(X(x) + i, Y(z) + Math.sin(i * 0.7) * 1.8); g.stroke(); }
  }
  g.restore(); g.strokeStyle = blank ? '#e2b183' : '#ef7a63'; g.lineWidth = 4; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 11); g.stroke();
});
// paper: a strip along x whose two ends roll up, all depth D2 along z. Flat part carries UV 0..1 across W
function scroll() {
  const D2 = D + 0.06, T = 0.022, top = [], R = 0.13, n = 15;
  for (let i = 0; i <= n; i++) { const a = -0.1 + i / n * (TAU * 1.12), r = R * (1 - 0.42 * i / n); top.push([W / 2 + 0.06 + Math.sin(a) * r, PY + R - Math.cos(a) * r]); }
  const right = [[W / 2, PY], ...top.slice(1)], path = [...right.slice().reverse().map(([x, y]) => [-x, y]), ...right]; // left tip .. right tip
  const nrm = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const pos = [], uv = [], q = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); } };
  let fl = false; const P = (i, z, k) => [path[i][0] - nrm[i][0] * T * k, path[i][1] - nrm[i][1] * T * k, z, fl ? path[i][0] / W * 0.998 + 0.5 : 0.012, fl ? 0.5 - z / D * 0.998 : 0.5];
  for (let i = 0; i < path.length - 1; i++) { const z = D2 / 2; fl = Math.abs(path[i][1] - PY) + Math.abs(path[i + 1][1] - PY) < 1e-6; q(P(i, z, 0), P(i + 1, z, 0), P(i + 1, -z, 0), P(i, -z, 0)); fl = false; q(P(i, -z, 1), P(i + 1, -z, 1), P(i + 1, z, 1), P(i, z, 1)); q(P(i, z, 1), P(i + 1, z, 1), P(i + 1, z, 0), P(i, z, 0)); q(P(i, -z, 0), P(i + 1, -z, 0), P(i + 1, -z, 1), P(i, -z, 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.4);
}
// tiny landscape. Every feature keeps its own centre in its UVs, so pose() can grow it out of the paper
function land(m, node) {
  const mat = M(0xffffff, { glow: 0.1, emissive: 0xffffff });
  const put = (g, tone, x, z, o = {}) => { const q = g.index ? g.toNonIndexed() : g, u = new Float32Array(q.attributes.position.count * 2); for (let i = 0; i < u.length; i += 2) { u[i] = (o.c || [x])[0]; u[i + 1] = o.c ? o.c[1] : z; } q.setAttribute('uv', new THREE.BufferAttribute(u, 2)); m.add(q, mat, { in: node, tone, p: [x, o.y || 0, z], r: o.r, s: o.s, ao: false, shadow: o.shadow, shade: o.shade || ((a, y, b, nx, ny) => 0.92 + 0.14 * ny) }); };
  const peak = (h, r, seed) => colorTri(loft([[-0.01, r, r], [h * 0.3, r * 0.74, r * 0.74], [h * 0.68, r * 0.36, r * 0.36], [h, r * 0.1, r * 0.1]], { seg: 9, rings: 6, capA: false, f: (u, v) => 1 + 0.09 * Math.sin(u * TAU * 3 + seed) * (1 - v * 0.5) }), (x, y) => (y > h * 0.6 ? 0xffffff : y > h * 0.28 ? 0xb39ae6 : 0x8fc772));
  put(peak(0.52, 0.24, 0), 0xffffff, -0.52, -0.33); put(peak(0.36, 0.18, 2), 0xffffff, -0.74, -0.18); put(peak(0.3, 0.16, 4), 0xffffff, -0.27, -0.44);
  const tree = (x, z, s, c) => { s *= 1.3; put(lathe([[0.022, -0.005], [0.018, 0.06]], { seg: 5, steps: 1, fillet: 0.001 }), 0xb0713c, x, z, { s }); put(loft([[0.035, 0.03, 0.03], [0.065, 0.078, 0.078], [0.12, 0.062, 0.062], [0.175, 0.026, 0.026], [0.19, 0.005, 0.005]], { seg: 8, rings: 5, capB: false }), c, x, z, { s }); };
  tree(-0.8, 0.22, 1.05, 0x2fa552); tree(-0.62, 0.16, 0.95, 0x46b957); tree(-0.4, 0.44, 0.95, 0x2fa552); tree(-0.82, 0.42, 0.85, 0x46b957); tree(0.02, -0.43, 0.95, 0x46b957); tree(0.17, -0.36, 0.8, 0x2fa552);
  // camp: a coral tent with a doorway
  put(colorTri(loft([[-0.005, 0.1, 0.1, 0, 3], [0.15, 0.012, 0.012, 0, 2]], { seg: 8, rings: 2 }), () => 0xffffff), O.coral, CAMP[0], CAMP[1], { r: [0, 0.39, 0], s: 1.35 });
  put(extrude([[-0.028, 0], [0.028, 0], [0, 0.085]], 0.02, { bevel: 0.004, bseg: 1, round: 0, steps: 1 }), O.cream, CAMP[0], CAMP[1], { c: CAMP, r: [-0.5, 0, 0], s: 1.35 });
  // bridge
  const B = ROUTE[4]; put(tube([[-0.13, 0, 0], [-0.05, 0.045, 0], [0.05, 0.045, 0], [0.13, 0, 0]], 0.016, 0.048, { seg: 6, rings: 6, square: 4, up: V3(0, 0, 1) }), 0xf0b070, 0.03, 0.135);
  // the old observatory on its hill, with a coral dome
  const T = TOWER; put(loft([[-0.01, 0.17, 0.15], [0.05, 0.13, 0.115], [0.075, 0.05, 0.05]], { seg: 12, rings: 4, capA: false }), 0x8fce6c, ...T);
  const Z = { s: 1.35, c: T };
  put(lathe([[0.078, 0.05], [0.064, 0.24], [0.082, 0.25], [0.082, 0.275], [0.05, 0.28]], { seg: 10, fillet: 0.006, steps: 1 }), O.cream, ...T, Z);
  put(lathe([[0.076, 0.27], [0.072, 0.32, 0.03], [0.036, 0.365, 0.03], [0, 0.375]], { seg: 10, fillet: 0.02, steps: 1 }), O.coral, ...T, Z);
  put(ball(0.03, 6, 5), 0xffd75a, ...T, { y: 0.525, c: T });
  put(extrude([[-0.02, 0], [0.02, 0], [0.02, 0.05], [0, 0.07], [-0.02, 0.05]], 0.03, { bevel: 0.004, bseg: 1, round: 0, steps: 1 }), O.ink, T[0], T[1] + 0.09, { c: T, y: 0.09, s: 1.3 });
  // a paper boat on the painted sea and a cloud snagged on the peak (their centres mark them as movers)
  const S = [0.62, 0.36]; put(loft([[-0.004, 0.05, 0.026], [0.045, 0.092, 0.045], [0.05, 0.07, 0.03]], { seg: 10, rings: 3 }), O.coral, ...S); put(extrude([[0.004, 0.05], [0.075, 0.06], [0.004, 0.2]], 0.014, { bevel: 0.004, bseg: 1, round: 0.004, steps: 1 }), 0xffffff, ...S); put(extrude([[-0.06, 0.06], [-0.006, 0.05], [-0.006, 0.16]], 0.014, { bevel: 0.004, bseg: 1, round: 0.004, steps: 1 }), O.cream, ...S);
  for (const [dx, dz, r] of [[0, 0, 0.066], [0.075, 0.012, 0.048], [-0.072, 0.012, 0.045]]) put(ball(r, 7, 5, 1.15, 0.72, 0.9), 0xffffff, -0.5 + dx, -0.12 + dz, { c: [-0.5, -0.12], y: 0.4 });
}

function pose(group, t, opts = {}) {
  const N = (n) => group.getObjectByName(n), st = opts.state || 'done', c = (t % 8) / 8;
  const wipe = opts.fill ?? (st === 'blank' ? 0 : st === 'done' ? 1 : sstep(0.03, 0.42, c) * (1 - sstep(0.95, 1, c))), sweep = mix(-W / 2, W / 2, wipe);
  const ink = N('ink')?.children[0], rel = N('relief')?.children[0], run = N('route')?.children[0]; if (!rel) return;
  const base = (o) => o.geometry.userData.rest || (o.geometry.userData.rest = [o.geometry.attributes.position.array.slice(), o.geometry.attributes.uv.array.slice()]);
  { const [p, u] = base(ink), P = ink.geometry.attributes.position, U = ink.geometry.attributes.uv; ink.visible = wipe > 0.001; for (let i = 0; i < P.count; i++) { const x = Math.min(p[i * 3], sweep); P.setX(i, x); U.setX(i, x / W + 0.5); } P.needsUpdate = U.needsUpdate = true; }
  { const [p, u] = base(rel), P = rel.geometry.attributes.position; rel.visible = wipe > 0.001;
    for (let i = 0; i < P.count; i++) { const cx = u[i * 2], cz = u[i * 2 + 1], q = clamp((sweep - cx) / 0.3 + (wipe >= 1 ? 9 : 0)), k = q >= 1 ? 1 : Math.max(0.001, 1 + 1.9 * (q - 1) ** 3 + 0.9 * (q - 1) ** 2); let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      if (cx === rel.userData.boat) { const r = 0.12 * Math.sin(t * TAU / 4), X = x - cx; x = cx + X * Math.cos(r) - y * Math.sin(r) + 0.07 * Math.sin(t * TAU / 8); y = y * Math.cos(r) + X * Math.sin(r) + 0.008 * Math.sin(t * TAU / 2); }
      else if (cz === rel.userData.cloud) { x += 0.13 * Math.sin(t * TAU / 8 + 1); y += 0.015 * Math.sin(t * TAU / 4); }
      P.setXYZ(i, cx + (x - cx) * k, y * k * 1.0, cz + (z - cz) * k); } P.needsUpdate = true; }
  const go = st === 'blank' ? 0 : st === 'done' ? sstep(0.04, 0.5, c) : clamp((c - 0.42) / 0.3), end = st === 'filling' && c > 0.93 ? 0 : 1, { dash, n } = run.geometry.userData; run.visible = go > 0 && end > 0; run.geometry.setDrawRange(0, Math.floor(go * n + 0.001) * dash);
  const mk = N('mark'); mk.visible = go > 0 && end > 0; const f = go * (ROUTE.length - 1), i = Math.min(ROUTE.length - 2, Math.floor(f)), arrive = sstep(0.95, 1, go); const cur = mk.userData.curve.getPointAt(go);
  mk.position.set(cur.x, PY + mix(0.07, 0.72, arrive) + 0.02 * Math.sin(t * TAU / 2) * arrive + (cur.y - PY), mix(cur.z, TOWER[1], arrive)); mk.position.x = mix(cur.x, TOWER[0], arrive); mk.scale.setScalar(mix(0.62, 1.15, arrive)); mk.rotation.y = t * TAU / 4;
  const on = st === 'blank' ? 0 : 1; N('ringA').rotation.set(0, on ? t * TAU / 8 : 0.7, 0.4, 'ZYX'); N('ringB').rotation.set(1.25, 0, on ? -t * TAU / 8 : 0.2, 'XYZ'); N('star').rotation.y = on ? t * TAU / 8 : 0.3; N('star').scale.setScalar(on ? 1 + 0.05 * Math.sin(t * TAU / 2) : 0.86);
}

export default {
  id: 'mv_map_station', label: 'Map Lectern', family: 'Pets, quests and exploration', size: [3.4, 3.2, 3.4],
  build(opts = {}) {
    const m = new Model(), S = stone(), K = copper(), L = light(), blank = opts.state === 'blank';
    // stepped base with an engraved compass
    blocks(m, S, { r: 1.7, y0: 0, y1: 0.22, n: 12, per: 4, tone: O.moon }); blocks(m, S, { r: 1.45, y0: 0.18, y1: 0.45, n: 10, per: 4, tone: O.white });
    m.add(ring(0.445, 1.17, 1.17, 0.035, 0.03, { seg: 5, rings: 30 }), K, { tone: O.copper });
    chartFloor(m, 'compass', 1.16, 0.448, (g, c, R) => { constellation(g, c, [[-0.6, -0.1, 11], [-0.45, 0.28, 8], [-0.62, 0.5, 9], [-0.2, 0.62, 12], [0.12, 0.55, 7], [0.42, 0.55, 11], [0.6, 0.2, 9], [0.55, -0.15, 12]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]]); });
    // pedestal: a stout fluted stone calyx
    m.add(lathe([[0.72, 0.44], [0.74, 0.5], [0.7, 0.58], [0.56, 0.6]], { seg: 24, fillet: 0.04, steps: 1 }), S, { tone: O.moon });
    m.add(warp(loft([[0.56, 0.56, 0.54], [0.66, 0.44, 0.43], [0.78, 0.42, 0.41], [0.92, 0.56, 0.5], [1.1, 0.9, 0.62]], { seg: 30, rings: 8, f: (u) => 1 - 0.09 * (1 - Math.abs(Math.sin(u * TAU * 5))) }), (v) => { v.y -= v.z * Math.tan(TILT) * sstep(0.74, 1.05, v.y); }), S, { tone: O.white });
    m.add(ring(0.71, 0.43, 0.42, 0.05, 0.045, { seg: 6, rings: 20 }), K, { tone: O.copper });
    // table: moonstone under-slab, white slab, copper rim
    const tb = m.node('table', HUB, undefined, [TILT, 0, 0]), I = { in: tb }, out = (w, d, r) => [[-w / 2, -d / 2, r], [w / 2, -d / 2, r], [w / 2, d / 2, r], [0, d / 2 + 0.12, 0.7], [-w / 2, d / 2, r]];
    m.add(extrude(out(2.2, 1.35, 0.3), 0.16, { bevel: 0.05, bseg: 1 }).rotateX(-Math.PI / 2), S, { ...I, p: [0, -0.2, 0], tone: O.moonDeep });
    m.add(extrude(out(2.62, 1.62, 0.3), 0.17, { bevel: 0.05, bseg: 3 }).rotateX(-Math.PI / 2), S, { ...I, p: [0, -0.085, 0], tone: O.white });
    // the phases of the moon, set into the front edge
    [-2, -1, 0, 1, 2].forEach((k) => { const R = 0.052, o = []; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI; o.push([Math.cos(a) * R, Math.sin(a) * R, 0]); } const bulge = [-1, -0.2, 0.75][Math.abs(k)]; for (let i = 5; i > 0; i--) { const a = -Math.PI / 2 + i / 6 * Math.PI; o.push([Math.cos(a) * R * bulge , Math.sin(a) * R, 0]); }
      m.add(extrude(o, 0.03, { bevel: 0.008, bseg: 1, round: 0, steps: 0 }), S, { ...I, p: [k * 0.27, -0.085, 0.81], r: [0, 0, k < 0 ? Math.PI : 0], tone: O.copper, ao: false }); });
    m.add(scroll(), M(0xffffff, { tex: chart(true), glow: 0.2, emissive: 0xffe8c0 }), { ...I, ao: false });
    const sheet = new THREE.PlaneGeometry(W, D, 24, 1).rotateX(-Math.PI / 2); m.add(sheet, M(0xffffff, { tex: chart(false), glow: 0.12, emissive: 0xffffff }), { in: m.node('ink', [0, PY + 0.006, 0], tb), ao: false, shadow: false });
    land(m, m.node('relief', [0, PY + 0.006, 0], tb));
    // the route: dashes in walking order
    const curve = new THREE.CatmullRomCurve3(ROUTE.map(([x, z], i) => V3(x, PY + 0.016 + (i === 4 || i === 3 ? 0.05 : 0), z))), route = m.node('route', [0, 0, 0], tb), n = 12;
    for (let i = 0; i < n; i++) { const a = curve.getPointAt((i + 0.2) / n), b = curve.getPointAt((i + 0.5) / n), c = curve.getPointAt((i + 0.8) / n); m.add(tube([a, b, c], (v) => 0.03 * (v === 0 || v === 1 ? 0.55 : 1), 0.012, { seg: 5, rings: 3 }), L, { in: route, tone: 0xff5546, ao: false }); }
    const mark = m.node('mark', [0, 0, 0], tb); mark.userData.curve = curve; m.add(extrude(starPts(0.12, 0.062), 0.065, { bevel: 0.016, bseg: 1, round: 0.012, steps: 1 }), M(0xffdc5a, { glow: 0.6 }), { in: mark, ao: false });
    // crescent moon cradle
    const cres = []; for (let i = 0; i <= 12; i++) { const a = mix(-2.35, 2.35, i / 12); cres.push([ARM[0] + Math.sin(a) * 0.62, ARM[1] - Math.cos(a) * 0.62, ARM[2]]); }
    m.add(tube(cres, (v) => mix(0.035, 0.115, Math.sin(Math.PI * v) ** 0.8), (v) => mix(0.035, 0.085, Math.sin(Math.PI * v)), { seg: 8, rings: 18, up: V3(0, 0, 1) }), K, { tone: O.copper });
    for (const s of [-1, 1]) m.add(ball(0.065, 8, 6), K, { p: [s * Math.sin(2.35) * 0.62, ARM[1] - Math.cos(2.35) * 0.62, ARM[2]], tone: O.rub });
    m.add(tube([[0, 1.28, -0.66], [0, 1.52, -0.72], [0, 1.72, -0.68], [0, 1.88, -0.62]], (v) => mix(0.17, 0.085, sstep(0, 0.7, v)), (v) => mix(0.15, 0.085, sstep(0, 0.7, v)), { seg: 10, rings: 5 }), K, { tone: O.copper });
    m.add(ring(1.68, 0.1, 0.1, 0.045, 0.04, { seg: 6, rings: 12 }), K, { p: [0, 0, -0.69], tone: O.rub });
    // armillary: axis arrow, two rings, a coral star
    const ax = [Math.sin(0.4), Math.cos(0.4)]; const arm = m.node('armillary', ARM, undefined, [0, 0, 0]);
    const A = m.node('ringA', [0, 0, 0], arm), B = m.node('ringB', [0, 0, 0], arm);
    m.add(tube(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return V3(Math.sin(a) * 0.47, Math.cos(a) * 0.47, 0); }), 0.028, 0.045, { closed: true, seg: 6, rings: 26, up: V3(0, 0, 1), square: 3 }), K, { in: A, tone: 0xffffff }); m.add(ball(0.075, 8, 6), K, { in: A, p: [0.47, 0, 0], tone: O.moonDeep });
    m.add(ring(0, 0.36, 0.36, 0.026, 0.05, { seg: 6, rings: 22, square: 3 }).rotateX(Math.PI / 2), K, { in: B, tone: O.copper }); m.add(ball(0.055, 8, 5), K, { in: B, p: [0, 0.355, 0], tone: O.rub });
    const st = m.node('star', [0, 0, 0], arm); m.add(extrude(starPts(0.27, 0.15), 0.17, { bevel: 0.05, round: 0.035, steps: 2, bseg: 1 }), blank ? S : M(0xff7a66, { glow: 0.62 }), { in: st, tone: blank ? O.moonDeep : 0xffffff, ao: false });
    const g = m.done(); const run = g.getObjectByName('route').children[0], rel = g.getObjectByName('relief').children[0]; run.geometry.userData.n = n; run.geometry.userData.dash = run.geometry.attributes.position.count / n;
    const uvs = rel.geometry.attributes.uv; let bx = null, cz = null; for (let i = 0; i < uvs.count; i++) { if (Math.abs(uvs.getX(i) - 0.62) < 1e-4) bx = uvs.getX(i); if (Math.abs(uvs.getY(i) + 0.12) < 1e-4) cz = uvs.getY(i); } rel.userData.boat = bx; rel.userData.cloud = cz;
    pose(g, 4.6, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Map copied', opts: { state: 'done' } }, { label: 'Filling in', opts: { state: 'filling' } }, { label: 'Not read yet (blank map)', opts: { state: 'blank' } }],
  hitbox: [
    { type: 'cylinder', size: [1.7, 0.22], pos: [0, 0, 0], note: 'lower step' }, { type: 'cylinder', size: [1.45, 0.45], pos: [0, 0, 0], note: 'upper step, same height as before' },
    { type: 'cylinder', size: [0.58, 0.55], pos: [0, 0.45, 0], note: 'pedestal' }, { type: 'box', size: [2.64, 0.32, 1.7], pos: [0, 1.0, 0.03], rot: [TILT, 0, 0], note: 'sloped table with the map' },
    { type: 'sphere', size: [0.68], pos: ARM, note: 'armillary in its crescent' },
  ],
  notes: 'A grand stone table with a scroll rolled out on it. The map is empty until you read it: then colour washes across the paper, hills, woods and an old tower pop up, and a dotted path of light draws itself to the goal. Behind it an armillary turns in a copper crescent moon. A paper boat rocks on the painted sea. The steps, table and armillary are solid.',
};
