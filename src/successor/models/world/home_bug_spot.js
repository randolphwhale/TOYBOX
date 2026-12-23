// Bug Spot: tall garden flowers behind a hollow log, clover at the foot. A plump butterfly visits the flowers, a ladybird patrols the log.
import { Model, THREE, V3, M, TAU, clamp, mix, sstep, rng, skinGrid, tube, ball, extrude, loft, paint } from '../worldkit.js';
import { shiny, dye, tuft, bloom, fatLeaf, clover, aim, wrap } from './_homeyard.js';

// log: its middle, direction, half length, radius
const LOG = { c: V3(0.06, 0.27, 0.12), yaw: 0.24, L: 0.74, r: 0.27 };
const FLOWERS = [ //  foot, head, way it faces, head radius, look
  { f: [-0.12, -0.42], h: [-0.1, 1.24, -0.3], n: [-0.05, 0.75, 0.9], r: 0.37, petals: 7, petal: [0xe0308f, 0xff8ec8], heart: 0xffd23a },
  { f: [0.36, -0.5], h: [0.52, 0.96, -0.42], n: [0.4, 0.8, 0.75], r: 0.28, petals: 6, petal: [0xffd8ec, 0xffffff], heart: 0xffc02e },
  { f: [-0.52, -0.34], h: [-0.66, 0.86, -0.26], n: [-0.45, 0.8, 0.7], r: 0.27, petals: 6, petal: [0xffd8ec, 0xffffff], heart: 0xffc02e },
  { f: [0.16, -0.62], h: [0.2, 0.74, -0.78], n: [0.2, 1, -0.5], r: 0.23, petals: 6, petal: [0xe0308f, 0xff8ec8], heart: 0xffd23a },
];
const barkTex = () => paint('bugLogBark', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fbf3ea'; g.fillRect(0, 0, w, h); const R = rng(4); g.lineCap = 'round'; g.filter = 'blur(1.5px)';
  for (let i = 0; i < 15; i++) { const x = R() * w, y = R() * h, l = 24 + R() * 40; g.strokeStyle = i % 3 ? 'rgba(150,84,52,0.3)' : 'rgba(255,250,236,0.8)'; g.lineWidth = 4 + R() * 4; for (const X of [-w, 0, w]) for (const Y of [-h, 0, h]) { g.beginPath(); g.moveTo(x + X, y + Y); g.quadraticCurveTo(x + X + 5, y + Y + l / 2, x + X, y + Y + l); g.stroke(); } } g.filter = 'none'; });

function log(m, mat) { // a hollow log along X: bark outside, a pale rolled lip, a warm hollow
  const { L, r } = LOG, k = new THREE.Color(), A = new THREE.Color(0xa8653a), B = new THREE.Color(0xd8965a), LIP = new THREE.Color(0xffdfa4), IN = new THREE.Color(0x8a4a3c), n = 9;
  // profile from the left hollow, round the lip, along the bark and into the right hollow: [x, radius]
  const prof = [[-L + 0.4, 0.02], [-L + 0.34, r * 0.6], [-L + 0.05, r * 0.66], [-L, r * 0.74], [-L - 0.01, r * 0.9], [-L + 0.05, r * 1.04], [-L * 0.4, r * 0.95], [L * 0.25, r * 0.96], [L - 0.06, r * 1.08], [L + 0.01, r * 0.94], [L, r * 0.76], [L - 0.05, r * 0.68], [L - 0.34, r * 0.6], [L - 0.4, 0.02]];
  const g = skinGrid(14, prof.length - 1, (u, v) => { const j = Math.round(v * (prof.length - 1)), [x, q] = prof[j], a = u * TAU, out = j > 3 && j < 10, w = 1 + (out ? 0.035 * Math.sin(a * 4 + x * 2) + 0.03 * Math.sin(a * 2 + 1) : 0.02 * Math.sin(a * 2 + 1)); return V3(x + (j > 1 && j < 12 ? 0.045 * Math.sin(a * 3 + Math.sign(x)) : 0), Math.max(-LOG.c.y + 0.004, Math.cos(a) * q * w), Math.sin(a) * q * w); }, { capA: true, capB: true });
  const at = { p: LOG.c.toArray(), r: [0, LOG.yaw, 0] };
  m.add(dye(g, (x, y, z, nx) => { const q = Math.hypot(y, z), e = Math.abs(x) > L - 0.03; return e ? k.copy(LIP) : q < r * 0.72 && Math.abs(x) < L ? k.copy(IN).lerp(LIP, 0.35 * sstep(L - 0.3, L, Math.abs(x))) : k.copy(A).lerp(B, clamp(0.45 + y / r * 0.55)); }), mat.bark, at);
  // a broken branch stub, cut pale
  m.add(tube([[0.3, 0.1, 0.18], [0.36, 0.2, 0.32], [0.38, 0.28, 0.4]], (v) => 0.095 - 0.02 * v, undefined, { seg: 8, rings: 3 }), mat.bark, { ...at, tone: 0xc27a48 }); 
  const e = aim([0.02, 0.62, 0.8]); m.add(ball(1, 8, 5, 0.074, 0.02, 0.074), mat.toy, { p: V3(0.38, 0.285, 0.405).applyEuler(new THREE.Euler(0, LOG.yaw, 0)).add(LOG.c).toArray(), r: [e[0], e[1] + LOG.yaw, e[2]], tone: 0xffdfa4, ao: false });
  // a moss blanket thrown over the back shoulder
  const moss = skinGrid(16, 4, (u, v) => { const a = u * TAU, R0 = [1, 0.97, 0.72, 0.4, 0.02][Math.round(v * 4)], s = 1 + 0.13 * Math.sin(a * 4 + 1) + 0.06 * Math.sin(a * 7), x = -0.28 + Math.cos(a) * 0.36 * s * R0, th = -0.12 + Math.sin(a) * 0.95 * s * R0, q = r + [-0.02, 0.05, 0.07, 0.08, 0.08][Math.round(v * 4)]; return V3(x, Math.cos(th) * q, Math.sin(th) * q); });
  m.add(dye(moss, (x, y) => k.set(0x55b83a).lerp(new THREE.Color(0xb4e64e), sstep(0.05, 0.32, y))), mat.toy, at);
}
function butterfly(m, mat) {
  const n = m.node('butterfly', [0, 1.5, 0]), W = [m.node('wingL', [-0.035, 0.05, 0], n), m.node('wingR', [0.035, 0.05, 0], n)], put = (g, tone, o = {}) => m.add(g, mat, { in: n, tone, ao: false, ...o });
  put(loft([[-0.2, 0.012, 0.012], [-0.14, 0.05, 0.05], [0, 0.068, 0.066], [0.1, 0.058, 0.058], [0.15, 0.02, 0.02]], { seg: 8, rings: 6 }), 0x5a3a9a, { r: [Math.PI / 2, 0, 0] });
  for (const z of [-0.11, -0.03]) put(loft([[0, 0.055 + (z + 0.11) * 0.2, 0.053 + (z + 0.11) * 0.2], [0.03, 0.057 + (z + 0.11) * 0.2, 0.055 + (z + 0.11) * 0.2]], { seg: 10, rings: 1, capA: false, capB: false }), 0xfff0cf, { p: [0, 0, z], r: [Math.PI / 2, 0, 0], s: 1.12 });
  put(ball(0.088, 10, 7), 0x6a46b0, { p: [0, 0.03, 0.19] });
  for (const s of [-1, 1]) { put(ball(0.034, 7, 5, 0.85, 1.1, 0.6), 0xffffff, { p: [s * 0.043, 0.05, 0.257] }); put(ball(0.02, 6, 4, 0.85, 1.2, 0.6), 0x22213a, { p: [s * 0.041, 0.048, 0.278] }); put(ball(0.018, 6, 4), 0xff8fb8, { p: [s * 0.066, 0.008, 0.246] });
    put(tube([[s * 0.03, 0.1, 0.2], [s * 0.07, 0.2, 0.25], [s * 0.13, 0.23, 0.29]], 0.011, 0.011, { seg: 4, rings: 3 }), 0x5a3a9a); put(ball(0.03, 6, 4), 0xffd23a, { p: [s * 0.135, 0.232, 0.292] });
    const w = W[s > 0 ? 1 : 0], add = (pts, tone, y, d = 0.03) => { const g = extrude(pts, d, { bevel: d > 0.031 ? 0 : 0.012, bseg: 1, steps: 2, round: 0.1 }); g.rotateX(-Math.PI / 2); if (s < 0) g.rotateZ(Math.PI); g.translate(0, y, 0); m.add(g, mat, { in: w, tone, ao: false }); };
    // outlines drawn from above: x outwards, y towards the tail once laid flat
    const up = [[0, 0.02, 0.01], [0.09, -0.07, 0.03], [0.38, -0.27, 0.13], [0.46, -0.02, 0.13], [0.22, 0.1, 0.08], [0, 0.1, 0.01]], lo = [[0, 0.03, 0.01], [0.24, 0.05, 0.08], [0.32, 0.25, 0.12], [0.13, 0.31, 0.1], [0, 0.12, 0.01]];
    const rot = (P) => P.map(([x, z, q]) => [x, -z, q]).reverse();
    const lay = (P, tone, y, k = 1, c = [0, 0], d) => add(rot(P.map(([x, z, q]) => [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k, q * k])), tone, y, d);
    lay(lo, 0x3f8cff, -0.008); lay(up, 0x6fb4ff, 0.012); lay(up, 0xd8f0ff, 0.018, 0.5, [0.27, -0.09], 0.036); lay(lo, 0xffd9f0, -0.002, 0.42, [0.2, 0.18], 0.036);
    for (const [x, z, q] of [[0.385, -0.16, 0.026], [0.395, -0.055, 0.02]]) for (const y of [0.028, -0.004]) m.add(ball(q, 7, 4, 1, 0.35, 1), mat, { in: w, p: [s * x, s > 0 ? y : 0.024 - y, z], tone: 0xffffff, ao: false });
  }
}
function ladybird(m, mat) {
  const n = m.node('ladybird', [0, 0.6, 0]), put = (g, tone, o = {}) => m.add(g, mat, { in: n, tone, ao: false, ...o }), k = new THREE.Color();
  const S = [[-0.085, 0.075, 0.03], [0.085, 0.075, 0.03], [-0.095, 0.045, -0.075], [0.095, 0.045, -0.075]];
  const shell = loft([[0.012, 0.13, 0.15], [0.04, 0.145, 0.165], [0.1, 0.118, 0.135], [0.145, 0.06, 0.07], [0.156, 0.004, 0.004]], { seg: 12, rings: 6, capB: false });
  put(dye(shell, (x, y) => k.set(0xe8242f).lerp(new THREE.Color(0xff5a48), sstep(0.06, 0.15, y))), 0xffffff);
  put(tube([[0, 0.05, 0.155], [0, 0.13, 0.09], [0, 0.163, 0], [0, 0.13, -0.09], [0, 0.05, -0.16]], 0.008, 0.006, { seg: 4, rings: 8 }), 0x3a2340);
  for (const [x, , z] of S) { const y = 0.156 * Math.sqrt(Math.max(0.05, 1 - (x / 0.15) ** 2 - (z / 0.17) ** 2)), N = [x / 0.0225, y / 0.0243, z / 0.0289]; put(ball(1, 8, 4, 0.036, 0.012, 0.036), 0x3a2340, { p: [x, y + 0.004, z], r: aim(N) }); }
  put(ball(0.082, 10, 6, 1.1, 0.9, 0.9), 0x3a2340, { p: [0, 0.065, 0.165] });
  for (const s of [-1, 1]) { put(ball(0.034, 7, 5, 0.9, 1.1, 0.7), 0xffffff, { p: [s * 0.043, 0.088, 0.218] }); put(ball(0.019, 6, 4, 0.9, 1.2, 0.7), 0x22213a, { p: [s * 0.04, 0.086, 0.238] }); put(tube([[s * 0.03, 0.13, 0.18], [s * 0.05, 0.19, 0.22], [s * 0.085, 0.205, 0.24]], 0.009, 0.009, { seg: 4, rings: 3 }), 0x3a2340); put(ball(0.018, 6, 4), 0x3a2340, { p: [s * 0.087, 0.206, 0.241] });
    for (const z of [0.09, 0, -0.09]) put(ball(1, 5, 3, 0.045, 0.018, 0.02), 0x3a2340, { p: [s * 0.135, 0.016, z] }); }
}
const bugsOf = (o = {}) => (o.bugs == null ? ['butterfly', 'ladybird'] : o.bugs === 'none' ? [] : [].concat(o.bugs));
export default {
  id: 'home_bug_spot', label: 'Bug Spot', family: 'Furniture', size: [2, 1, 2],
  build(opts = {}) {
    const m = new Model(), t = M(0xffffff, { rim: 0.24, emissive: 0x9a8a78, glow: 0.09 }), g = shiny(), R = rng(17), bugs = bugsOf(opts), open = bugs.length ? 1 : 0, mat = { toy: t, bark: M(0xffffff, { tex: barkTex(), emissive: 0x9a6a50, glow: 0.22 }) };
    const nodes = [m.node('flower', [FLOWERS[0].f[0], 0, FLOWERS[0].f[1]]), m.node('flowers')], put = (geo, n, at, o = {}) => m.add(geo, t, { in: n, ao: false, ...o, p: [(o.p || [0, 0, 0])[0] + at[0], (o.p || [0, 0, 0])[1], (o.p || [0, 0, 0])[2] + at[1]] });
    FLOWERS.forEach((F, i) => { const n = nodes[i ? 1 : 0], at = [F.f[0] - (i ? 0 : FLOWERS[0].f[0]), F.f[1] - (i ? 0 : FLOWERS[0].f[1])], hy = F.h[1] * (open ? 1 : 0.9), tip = V3(F.h[0] - F.f[0], hy, F.h[2] - F.f[1]), N = V3(...F.n).normalize(), k = new THREE.Color();
      if (!open) N.y *= 1.4; const root = tip.clone().addScaledVector(N, -F.r * 0.12);
      put(dye(tube([[0, 0, 0], [tip.x * 0.15 - 0.03, hy * 0.45, tip.z * 0.1 - 0.05], [root.x - N.x * 0.1, root.y - 0.14, root.z - N.z * 0.12], root], (v) => 0.036 - 0.01 * v, undefined, { seg: 6, rings: 6, caps: false }), (x, y) => k.set(0x2f9d3e).lerp(new THREE.Color(0x7fd040), clamp(y / hy))), n, at);
      put(ball(1, 7, 4, F.r * 0.3, F.r * 0.22, F.r * 0.3), n, at, { p: root.clone().addScaledVector(N, -F.r * 0.06).toArray(), r: aim(N), tone: 0x55b83a });
      bloom(m, t, n, [tip.x + at[0], tip.y, tip.z + at[1]], N, F.r * (open ? 1 : 1.05), { ...F, open, spin: i * 0.7 });
      const big = i === 0 ? 1.15 : 0.85; for (const [y, a, l] of [[0.05, i * 2.2 + 0.5, 0.5], [0.04, i * 2.2 + 2.7, 0.46], [hy * 0.42, i * 1.7 + 4.3, 0.32]]) put(fatLeaf(l * big, 0.24 * big, 0.62), n, at, { p: [y > 0.1 ? -0.02 : 0, y, y > 0.1 ? -0.03 : 0], r: [0, a, 0] }); });
    log(m, mat);
    // clover carpet in front, one lucky four-leaf among them, standing a little prouder
    const C = [[-0.2, 0.72, 0.28, 0.25, 4], [-0.68, 0.6, 0.24, 0.23, 3], [-0.48, 0.8, 0.12, 0.17, 3], [0.14, 0.72, 0.14, 0.18, 3], [0.68, 0.56, 0.23, 0.22, 3], [0.42, 0.74, 0.12, 0.16, 3]];
    for (const [x, z, h, r, n] of C) clover(m, t, null, x, z, h, r, n, R, n > 3 ? { a: 0x6fc93a, b: 0xd6f25a, lean: [0, 0.45] } : { a: 0x34b44a, b: 0x7be85a, lean: [(R() - 0.5) * 0.5, 0.2 + R() * 0.25] });
    tuft(m, t, 0.86, 0.08, 0.36, R, { n: 4 }); tuft(m, t, -0.82, 0.12, 0.34, R, { n: 4 });
    if (bugs.includes('butterfly')) butterfly(m, g); if (bugs.includes('ladybird')) ladybird(m, g);
    return m.done({ ao: 0.45, reach: 0.28 });
  },
  animate(group, t) {
    ['flower', 'flowers'].forEach((q, i) => { const n = group.getObjectByName(q); if (n) n.rotation.set((i ? 0.012 : 0.025) * Math.sin(t * TAU / 4 + i), 0, (i ? 0.018 : 0.035) * Math.sin(t * TAU / 4 + i * 1.8)); });
    const b = group.getObjectByName('butterfly');
    if (b) { // rests on the big pink flower with slow wings, then flutters once round the patch and comes home
      const T = 9, q = wrap(t, T), rest = 3.2, k = clamp((q - rest) / (T - rest)), e = k * k * (3 - 2 * k), a = e * TAU, fly = sstep(0, 0.1, k) * (1 - sstep(0.9, 1, k)), H = FLOWERS[0], hx = H.h[0] - 0.02, hy = H.h[1] + 0.17, hz = H.h[2] + 0.1;
      b.position.set(hx + Math.sin(a) * 0.78, hy + fly * (0.12 + 0.07 * Math.sin(t * 7) - 0.18 * Math.sin(a / 2) ** 2), hz + (1 - Math.cos(a)) * 0.42);
      const dir = Math.atan2(Math.cos(a) * 0.78, Math.sin(a) * 0.42 + 1e-4), face = mix(0.35, dir, 1); b.rotation.set(mix(0.55, 0.15, fly), fly > 0 ? lerpAng(0.35, face, fly) : 0.35, 0.12 * fly * Math.sin(t * 7));
      const slow = 0.42 + 0.36 * Math.sin(t * 2.2), fast = 0.35 + 0.8 * Math.sin(t * 24), w = mix(slow, fast, fly), L = b.getObjectByName('wingL'), Rr = b.getObjectByName('wingR'); if (L) { b.scale.setScalar(1.25); L.rotation.z = -w; Rr.rotation.z = w; }
    }
    const l = group.getObjectByName('ladybird');
    if (l) { // walks along the top of the log, looks about, turns and walks back
      const T = 12, q = wrap(t + 1.6, T) / T, seg = q < 0.4 ? [mix(-0.02, 0.52, sstep(0, 0.4, q)), 1] : q < 0.5 ? [0.52, 1 - 2 * sstep(0.4, 0.5, q)] : q < 0.9 ? [mix(0.52, -0.02, sstep(0.5, 0.9, q)), -1] : [-0.02, -1 + 2 * sstep(0.9, 1, q)], x = seg[0], walk = q < 0.4 || (q > 0.5 && q < 0.9) ? 1 : 0;
      const p = V3(x, LOG.r * (0.96 + 0.09 * sstep(0.2, 0.68, x)) - 0.012, 0.05).applyEuler(new THREE.Euler(0, LOG.yaw, 0)).add(LOG.c); l.position.copy(p); l.rotation.set(0, LOG.yaw + seg[1] * Math.PI / 2, walk * 0.05 * Math.sin(t * 16)); l.scale.set(1.15, 1.15, 1.15);
    }
  },
  variants: [{ label: 'Two visitors', opts: {} }, { label: 'Ladybird only', opts: { bugs: 'ladybird' } }, { label: 'Empty: flowers closed', opts: { bugs: 'none' } }],
  hitbox: [{ type: 'box', size: [1.52, 0.53, 0.5], pos: [LOG.c.x, 0, LOG.c.z], rot: [0, LOG.yaw, 0], note: 'the log: solid, stand on it' }],
  notes: 'A sunny corner bugs love: tall pink and white flowers behind a mossy hollow log, with clover in front and one lucky four-leaf among it. A plump butterfly rests on the big flower and flutters round, and a ladybird walks up and down the log. When no bug is home the flowers close into buds, so you can tell from afar. Only the log is solid; flowers and clover let Pip tiptoe through.',
};
function lerpAng(a, b, k) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; }
