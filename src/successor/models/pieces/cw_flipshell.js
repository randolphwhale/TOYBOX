// Flipshell: a wind-up tin turtle. The shell sits on an axle between a front and a back bracket, so it can really roll over:
// smooth green tin up = a platform, red tin with spikes up = keep off. Legs, head and key hang on the brackets and never roll.
import * as K from '../kit.js';
const { V3, TAU, clamp, sstep, ease } = K;
const GREEN = '#20b98a', DEEP = '#0c7a66', PALE = '#b9f0c4', MINT = '#7fe0ae', CREAM = '#fff3cf', RED = '#e62a22', DARKRED = '#94121f', YEL = '#ffc92e', INK = '#2a1a2c', TIN = '#c6d2dc', BRASS = '#f0b13c';
const AX = 0.41;                                   // height of the axle
const RX = 0.585, RZ = 0.53, SQ = 2.3;              // the shell seen from above
const HIP = [0.455, 0.265, 0.49];
const LOOK = {
  s: { head: 1.22, key: 1.18, ring: 5, outer: 0, loops: 2, top: 'daisy' },
  m: { head: 1, key: 1, ring: 6, outer: 0, loops: 2, top: 'scutes' },
  l: { head: 0.94, key: 1.02, ring: 6, outer: 10, loops: 2, top: 'scutes' },
  xl: { head: 0.86, key: 1.06, ring: 6, outer: 12, loops: 4, top: 'star', brow: 1 },
};
const plan = (a) => { const s = Math.sin(a), c = Math.cos(a), r = 1 / Math.pow(Math.abs(s) ** SQ + Math.abs(c) ** SQ, 1 / SQ); return [s * r * RX, c * r * RZ]; };

// one pressed shell half. prof = [[radius 0..1, height], ...] from the seam to the middle; the picture is laid on by distance from the middle
function half(prof, seg = 36) {
  let L = 0; const d = prof.map((q, i) => (i ? (L += Math.hypot((q[0] - prof[i - 1][0]) * 0.5, q[1] - prof[i - 1][1])) : 0)), n = prof.length - 1;
  const g = K.skinGrid(seg, n, (u, v) => { const i = Math.round(v * n), [x, z] = plan(u * TAU); return V3(x * prof[i][0], prof[i][1], z * prof[i][0]); });
  const uv = g.attributes.uv, w = seg + 1;
  for (let j = 0; j <= n; j++) for (let i = 0; i < w; i++) { const a = (i / seg) * TAU, r = (1 - d[j] / L) * 0.495; uv.setXY(j * w + i, 0.5 + Math.sin(a) * r, 0.5 - Math.cos(a) * r); }
  return { g, L, at: (r) => 1 - (() => { for (let i = 1; i < prof.length; i++) if (prof[i][0] <= r) { const k = (prof[i - 1][0] - r) / (prof[i - 1][0] - prof[i][0] || 1); return d[i - 1] + (d[i] - d[i - 1]) * k; } return L; })() / L };
}
const SAFE = [[1, 0.0], [0.99, 0.06], [0.955, 0.125], [0.9, 0.18], [0.83, 0.225], [0.77, 0.25], [0.75, 0.265], [0.73, 0.285], [0.7, 0.295], [0.45, 0.298], [0, 0.3]];
const SPIKY = [[1, 0.0], [0.975, 0.035], [0.92, 0.07], [0.85, 0.092], [0.83, 0.108], [0.8, 0.118], [0.6, 0.142], [0.3, 0.158], [0, 0.162]];

const pict = (a, b) => K.paint(256, 512, (g) => [a, b].forEach((fn, i) => { g.save(); g.beginPath(); g.rect(0, i * 256, 256, 256); g.clip(); g.translate(128, 128 + i * 256); g.scale(128, 128); g.lineCap = g.lineJoin = 'round'; fn(g); g.restore(); }));
const uvHalf = (g, i) => { const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setY(k, u.getY(k) / 2 + (i ? 0 : 0.5)); return g; };
const disc = (g, r, c) => K.oval(g, 0, 0, r, r, c);
const at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
// scuffs: bare tin showing where hands and floors have rubbed the print away
function wear(g, seed, spots) { const R = K.rng(seed); for (const [r, n] of spots) for (let i = 0; i < n; i++) { const a = R() * TAU, len = 0.04 + R() * 0.12, w = 0.012 + R() * 0.016; g.beginPath(); for (let k = 0; k <= 6; k++) g.lineTo(...at(a + (k / 6) * len, r + (R() - 0.5) * 0.014)); g.strokeStyle = '#d9e2e6'; g.lineWidth = w; g.stroke(); } }
function safePic(top, S) {
  return (g) => {
    const e = S.at(0.72), band = S.at(0.96);
    disc(g, 1.42, DEEP); disc(g, band, CREAM);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, b = TAU / 48; K.poly(g, [at(a - b, band - 0.005), at(a + b, band - 0.005), at(a, band - 0.13)], DEEP); }
    disc(g, band - 0.135, GREEN);
    const scute = (pts, c, hi) => { K.poly(g, pts, c); K.line(g, [...pts, pts[0]], CREAM, 0.03); if (hi) K.line(g, hi, 'rgba(255,255,255,.45)', 0.022); };
    if (top === 'scutes') {
      const o = band - 0.15, h = 0.36;
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, b = TAU / 12; const p = [at(a - b, h), at(a + b, h), at(a + b, o), at(a, o + 0.0), at(a - b, o)]; K.poly(g, p, i % 2 ? '#8ce6b4' : '#4fd3a0'); }
      for (let i = 0; i < 6; i++) { const b = (i / 6) * TAU + TAU / 12; K.line(g, [at(b, h), at(b, o)], CREAM, 0.045); }
      disc(g, 0, CREAM); scute([0, 1, 2, 3, 4, 5].map((i) => at((i / 6) * TAU + TAU / 12, h)), CREAM);
      for (let i = 0; i < 6; i++) { const [x, y] = at((i / 6) * TAU, 0.13); K.oval(g, x, y, 0.066, 0.1, GREEN, Math.PI - (i / 6) * TAU); } disc(g, 0.07, YEL);
    } else if (top === 'daisy') {
      disc(g, e * 0.96, PALE); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, [x, y] = at(a, 0.3); K.oval(g, x, y, 0.115, 0.2, CREAM, Math.PI - a); } disc(g, 0.17, YEL);
    } else {
      disc(g, e * 0.97, CREAM); disc(g, e * 0.97 - 0.04, PALE);
      for (const [n, r0, r1, c, o] of [[8, 0.22, 0.5, GREEN, 0.5], [8, 0.24, 0.6, CREAM, 0], ]) K.poly(g, [...Array(n * 2)].map((_, i) => at(((i / 2 + o) / n) * TAU, i % 2 ? r0 : r1)), c);
      disc(g, 0.17, YEL); disc(g, 0.1, CREAM);
    }
    for (const s of [-1, 1]) for (const [w, h, c] of [[0.125, 0.25, '#ffcb4a'], [0.075, 0.2, '#33201a']]) { g.beginPath(); g.roundRect(s * S.at(0.86) - w, -h, w * 2, h * 2, w * 0.8); g.fillStyle = c; g.fill(); }
    wear(g, 5, [[e + 0.03, 7], [0.985, 14]]);
  };
}
const spikyPic = (S) => (g) => {
  const b = S.at(0.84); disc(g, 1.42, YEL);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, q = TAU / 40; K.poly(g, [at(a, 1.02), at(a + q, 1.02), at(a + q * 1.7, b - 0.02), at(a + q * 0.7, b - 0.02)], INK); }
  disc(g, b, DARKRED); disc(g, b - 0.05, RED);
  K.poly(g, [...Array(24)].map((_, i) => at((i / 24) * TAU, i % 2 ? 0.34 : 0.56)), '#ff7a2e'); disc(g, 0.2, YEL);
  wear(g, 9, [[b, 7], [0.985, 12]]);
};
const FACES = {};
const face = (k) => (FACES[k] ??= K.sticker(256, (g) => {
  K.poly(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]], MINT); g.scale(0.76, 0.76);
  // painted muzzle, mouth, cheeks, eyes: all one print, as on a real tin toy
  K.oval(g, 0, -0.5, 0.66, 0.36, CREAM); K.oval(g, -0.13, -0.3, 0.035, 0.05, DEEP); K.oval(g, 0.13, -0.3, 0.035, 0.05, DEEP);
  const mad = k === 'angry', w = 0.075;
  if (!mad) { K.oval(g, -0.74, -0.24, 0.14, 0.1, '#ff8a78'); K.oval(g, 0.74, -0.24, 0.14, 0.1, '#ff8a78'); }
  if (mad) { g.save(); g.beginPath(); g.roundRect(-0.36, -0.68, 0.72, 0.2, 0.08); g.fillStyle = '#ffffff'; g.fill(); g.clip(); for (const x of [-0.18, 0, 0.18]) K.line(g, [[x, -0.7], [x, -0.46]], INK, 0.035); g.restore(); g.beginPath(); g.roundRect(-0.36, -0.68, 0.72, 0.2, 0.08); g.strokeStyle = INK; g.lineWidth = 0.055; g.stroke(); }
  else if (k === 'worry') K.line(g, [[-0.3, -0.56], [-0.15, -0.46, 0, -0.56], [0.15, -0.66, 0.3, -0.56]], INK, w);
  else K.line(g, [[-0.32, -0.48], [0, -0.76, 0.32, -0.48]], INK, w);
  for (const s of [-1, 1]) { g.save(); g.translate(s * 0.37, 0.24); g.scale(0.44, 0.46); K.eye(g, { s, mode: { open: 0, shut: 1, happy: 2, angry: 3, worry: 5 }[k], w: 0.66, h: 0.95, lidC: RED }); g.restore(); }
}));

function gear(r, teeth, w) { const p = []; for (let i = 0; i < teeth; i++) for (const [o, k] of [[-0.28, 0.76], [-0.17, 1], [0.17, 1], [0.28, 0.76]]) { const a = ((i + o) / teeth) * TAU; p.push([Math.cos(a) * r * k, Math.sin(a) * r * k]); } return K.extrude(p, w, { bevel: 0.008, bevelSeg: 1 }); }
const ANK = 0.1, SHIN = HIP[1] - ANK, LEGS = ['FL', 'FR', 'BL', 'BR'];

function build(opts = {}) {
  const q = LOOK[opts.size] || LOOK.m, M = new K.Model('flipshell'), metal = K.mat('#ffffff', { finish: 'metal' }), tin = K.mat('#ffffff', { finish: 'gloss' });
  const col = (g, c) => K.tint(g, () => c);
  M.joint('base'); M.joint('body', 'base'); M.joint('roll', 'body', [0, AX, 0]); M.joint('spikes', 'roll', [0, -0.09, 0]); M.joint('head', 'body', [0, 0.45, 0.62]); M.joint('key', 'body', [0, AX, -0.63]); M.joint('gears', 'roll', [0, 0.1, 0]);

  // --- shell
  const A = half(SAFE), B = half(SPIKY);
  M.add(K.merge([uvHalf(A.g, 0), K.place(uvHalf(B.g, 1), { r: [0, 0, Math.PI] })]), K.mat('#ffffff', { finish: 'gloss', map: pict(safePic(q.top, A), spikyPic(B)), env: 0.12, spec: 0.4 }), 'roll');
  // folded seam: the bottom half's edge is rolled over the top half's, with rivets through it
  const lipP = [[0.985, -0.03], [1.055, -0.032], [1.075, -0.018], [1.08, 0], [1.075, 0.018], [1.055, 0.032], [0.985, 0.03]];
  const lip = K.skinGrid(36, 6, (u, v) => { const [r, y] = lipP[Math.round(v * 6)], [x, z] = plan(u * TAU); return V3(x * r, y, z * r); });
  M.add(col(lip, TIN), metal, 'roll');
  const riv = (r = 0.02) => K.lathe([[r, 0], [r * 0.75, r * 0.6], [0, r * 0.8]], { seg: r > 0.03 ? 10 : 6, smoothing: 1 });
  for (let i = 0; i < 12; i++) { const [x, z] = plan(((i + 0.5) / 12) * TAU); for (const s of [1, -1]) M.add(K.place(col(riv(0.023), BRASS), { p: [x * 1.03, s * 0.031, z * 1.03], r: [s > 0 ? 0 : Math.PI, 0, 0] }), metal, 'roll'); }
  // spikes
  const spike = (h, r) => K.gradY(K.lathe([[r * 1.25, -0.02], [r * 1.18, 0.012], [r * 0.86, 0.03], [r * 0.6, h * 0.42], [r * 0.3, h * 0.78], [0, h]], { seg: h > 0.15 ? 10 : 7, smoothing: 1 }), h * 0.02, h * 0.3, '#ff9d3c', '#fff6dc');
  const put = (x, z, h, r, lean) => { const rr = Math.hypot(x / RX, z / RZ), y = 0.16 - 0.045 * rr * rr, a = Math.atan2(x, z), g = K.place(spike(h, r), { r: [lean, 0, 0] }); K.place(g, { r: [0, a, 0], p: [x, y, z] }); K.place(g, { r: [0, 0, Math.PI] }); K.place(g, { p: [0, 0.09, 0] }); M.add(g, tin, 'spikes'); };
  put(0, 0, 0.29, 0.1, 0); for (let i = 0; i < q.ring; i++) { const a = ((i + 0.5) / q.ring) * TAU; put(Math.sin(a) * 0.32, Math.cos(a) * 0.29, 0.24, 0.084, 0.26); }
  for (let i = 0; i < q.outer; i++) { const a = ((i + 0.5) / q.outer) * TAU, [x, z] = plan(a); put(x * 0.76, z * 0.76, 0.12, 0.045, 0.55); }
  // works: two gears on one shaft, showing through slots in the shoulders
  for (const s of [-1, 1]) {
    M.add(K.place(col(gear(0.17, 10, 0.055), BRASS), { r: [0, Math.PI / 2, 0], p: [s * 0.495, 0, 0] }), metal, 'gears');
  }

  // --- frame: a strap at each end carries the axle and the legs
  for (const e of [1, -1]) {
    const pts = [[-HIP[0] - 0.045, HIP[1], HIP[2] - 0.02], [-0.27, 0.35, 0.575], [0, AX - 0.03, 0.605], [0.27, 0.35, 0.575], [HIP[0] + 0.045, HIP[1], HIP[2] - 0.02]].map((p) => V3(p[0], p[1], p[2] * e));
    M.add(col(K.tube(pts, 0.015, (v) => (0.06 + 0.045 * Math.sin(v * Math.PI)) * Math.sqrt(0.12 + 0.88 * sstep(0, 0.09, Math.min(v, 1 - v))), { seg: 8, rings: 14 }), CREAM), tin, 'body');
    M.add(K.place(col(K.lathe([[0.075, -0.075], [0.075, 0.0], [0.06, 0.02], [0.045, 0.024], [0.045, 0.034], [0.06, 0.04], [0.045, 0.05], [0.03, 0.09], [0, 0.09]], { seg: 14, smoothing: 1 }), BRASS), { r: [e * Math.PI / 2, 0, 0], p: [0, AX, e * 0.61] }), tin, 'body');
  }

  // --- legs
  const legO = [[-0.075, 0], [-0.053, 0.055], [0, 0.078], [0.053, 0.055], [0.075, 0], [0.072, -0.18], [-0.066, -0.18]];
  const names = [], bits = [], on = (g, j) => { const n = g.attributes.position.count, w = new Float32Array(n * 4), x = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { x[i * 4] = names.indexOf(j); w[i * 4] = 1; } g.setAttribute('skinIndex', new K.THREE.BufferAttribute(x, 4)); g.setAttribute('skinWeight', new K.THREE.BufferAttribute(w, 4)); bits.push(g); };
  for (const id of LEGS) {
    const s = id[1] === 'L' ? -1 : 1, e = id[0] === 'F' ? 1 : -1, x = s * (HIP[0] + 0.055), z = e * HIP[2], hip = 'leg' + id, foot = 'foot' + id;
    M.joint(hip, 'base', [x, HIP[1], z]); M.joint(foot, hip, [0, -SHIN, 0]); names.push(hip, foot);
    on(K.place(col(K.extrude(legO, 0.08, { bevel: 0.02, bevelSeg: 2, curve: true, seg: 2 }), GREEN), { r: [0, -Math.PI / 2, 0], p: [x, HIP[1], z] }), hip);
    on(K.place(col(riv(0.042), BRASS), { r: [0, 0, -s * Math.PI / 2], p: [x + s * 0.037, HIP[1], z] }), hip);
    const shoe = K.loft([[0, 0.09, 0.135, 0.035, 2.5], [0.022, 0.1, 0.148, 0.037, 2.5], [0.07, 0.098, 0.14, 0.033, 2.4], [0.12, 0.076, 0.1, 0.008, 2.3], [0.142, 0.052, 0.07, 0, 2.2]], { seg: 13, rings: 5 });
    on(K.place(K.tint(shoe, (a, y) => (y < 0.03 ? '#e8b95a' : CREAM)), { p: [x, 0, z] }), foot);
  }
  M.skin(K.merge(bits), tin, names);

  // --- head
  const H = K.lumpy(new K.THREE.SphereGeometry(1, 26, 16), (v) => {
    const f = Math.max(0, v.z), snout = Math.exp(-(((v.y + 0.38) / 0.36) ** 2)), brow = Math.exp(-(((v.y - 0.55) / 0.25) ** 2));
    v.x *= 1.08 + 0.1 * snout - 0.06 * brow; v.z += 0.7 * f * snout + 0.05 * f * brow; if (v.y < -0.62) v.y = -0.62 - (Math.abs(v.y) - 0.62) * 0.4; v.y *= 0.98;
    v.set(v.x * 0.215, v.y * 0.225, v.z * 0.185);
  }), hs = q.head, HP = { p: [0, 0.055 * hs, 0.18 * hs], s: hs };
  // the whole head is one print: flat from the front, plain mint round the back. Light is evened out across the face, as on Pip
  { const P = H.attributes.position, N = H.attributes.normal, uv = H.attributes.uv, a = V3(), b = V3(); for (let i = 0; i < P.count; i++) { let u = P.getX(i) / 0.283, v = P.getY(i) / 0.263; const r = Math.hypot(u, v) || 1e-4; if (P.getZ(i) < 0) { u *= 0.95 / r; v *= 0.95 / r; } uv.setXY(i, u / 2 + 0.5, v / 2 + 0.5); a.fromBufferAttribute(N, i); b.set(P.getX(i) * 0.8, P.getY(i) * 0.6 + 0.03, P.getZ(i) + 0.12).normalize(); a.lerp(b, 0.55 * sstep(-0.05, 0.1, P.getZ(i))).normalize(); N.setXYZ(i, a.x, a.y, a.z); } }
  M.add(K.place(H, HP), K.mat('#ffffff', { finish: 'gloss', map: face('open'), spec: 0.25, env: 0.1 }), 'head', { name: 'face' });
  // folded seam over the crown and a rivet at each cheek
  const crest = [...Array(9)].map((_, i) => { const a = 0.95 + (i / 8) * 2.5; return V3(0, 0.055 * hs + Math.sin(a) * 0.222 * hs, 0.18 * hs + Math.cos(a) * 0.187 * hs); });
  M.add(col(K.tube(crest, (v) => 0.016 * Math.sqrt(Math.sin(Math.PI * clamp(v, 0.02, 0.98))), (v) => 0.024 * Math.sqrt(Math.sin(Math.PI * clamp(v, 0.02, 0.98))), { seg: 6, rings: 10, up: V3(0, 1, 0.01) }), CREAM), tin, 'head');
  for (const s of [-1, 1]) M.add(K.place(col(riv(0.036 * hs), BRASS), { r: [0, 0, -s * Math.PI / 2], p: [s * 0.226 * hs, 0.02 * hs, 0.17 * hs] }), tin, 'head');

  if (q.brow) M.add(col(K.tube([-0.185, -0.11, 0, 0.11, 0.185].map((x) => V3(x * hs, (0.212 - Math.abs(x) * 0.4) * hs, (0.18 + 0.166 * Math.sqrt(1 - (x / 0.205) ** 2)) * hs)), (v) => 0.02 * hs, 0.026 * hs, { seg: 8, rings: 10 }), BRASS), tin, 'head');

  // --- key
  const ks = q.key, bow = [], n = q.loops;
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; const r = 0.07 + 0.205 * Math.pow(Math.abs(Math.cos((a * n) / 2)), 0.75); bow.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const holes = [...Array(n)].map((_, i) => { const a = (i / n) * TAU, o = []; for (let k = 0; k < 14; k++) { const b = (-k / 14) * TAU, x = 0.175 + Math.cos(b) * 0.05, y = Math.sin(b) * (n > 2 ? 0.035 : 0.055); o.push([x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]); } return o; });
  M.add(K.place(col(K.extrude(bow, 0.055, { bevel: 0.016, bevelSeg: 1, holes }), BRASS), { p: [0, 0, -0.14], s: [ks, ks, 1] }), metal, 'key');
  M.add(K.place(col(K.lathe([[0.035, 0], [0.035, 0.09], [0.055, 0.1], [0.055, 0.17], [0.04, 0.185], [0, 0.19]], { seg: 12, smoothing: 1 }), BRASS), { r: [-Math.PI / 2, 0, 0] }), metal, 'key');
  return M.bake();
}

// clockwork: moves in ticks. n ticks per unit, each one snaps over and then waits
const tick = (x, sharp = 2.6) => { const i = Math.floor(x); return i + ease(clamp((x - i) * sharp, 0, 1)); };
// weight on the legs: they splay out front and back and the toy sinks. a in radians
const splay = (L, a) => { L.FL -= a; L.FR -= a; L.BL += a; L.BR += a; };
function animate(group, t, { anim = 'walk', up = 'smooth', size = 'm' } = {}) {
  const M = group.userData.model, J = M.rest(), L = { FL: 0, FR: 0, BL: 0, BR: 0 }, lift = { FL: 0, FR: 0, BL: 0, BR: 0 }, toe = 0;
  let side = up === 'spike' ? 1 : 0, air = 0, turn = 0, rock = 0, press = 0, mood = '', nod = 0, look = 0, tiltHead = 0, headUp = 0, wind = t * 4, bob = 0;
  if (anim === 'walk') { // six ticks to a stride; diagonal legs work together, the head follows a tick late
    const u = tick(t * 6) / 6, late = tick(t * 6 - 0.45, 1.6) / 6, c = Math.sin(u * TAU), v = Math.cos(u * TAU);
    for (const id of LEGS) { const p = id === 'FL' || id === 'BR' ? 1 : -1; L[id] = 0.62 * c * p; lift[id] = 0.045 * Math.max(0, -v * p); }
    rock = 0.05 * v; bob = 0.012 * Math.abs(v); tiltHead = -0.09 * Math.cos(late * TAU); look = 0.12 * Math.sin(late * TAU); nod = 0.05 * Math.cos(late * TAU * 2);
  } else if (anim === 'warn') { // 1.6 s: each knock is bigger than the last, then a held breath
    const u = t % 1.6, k = sstep(0, 1.1, u) * (1 - sstep(1.25, 1.4, u)); rock = 0.2 * k * Math.sin(u * TAU * 5); splay(L, 0.22 * k); mood = 'worry'; look = -0.35 * k * Math.sin(u * TAU * 2.5); nod = 0.08 * k; headUp = 0.012 * k * Math.sin(u * TAU * 10); wind = t * 4 + 0.8 * k * Math.sin(u * TAU * 5);
  } else if (anim === 'flip') { // 2.2 s a side: rest, wobble, crouch, pop over, land with a clank
    const P = 2.2, n = Math.floor(t / P), u = t - n * P, k = sstep(0.5, 1.4, u) * (1 - sstep(1.4, 1.5, u)), f = clamp((u - 1.62) / 0.36, 0, 1), crouch = sstep(1.42, 1.56, u) * (1 - sstep(1.58, 1.66, u)), hit = u > 1.98 ? K.jelly(u - 1.98, 4, 6) * sstep(1.98, 2.0, u) : u < 0.6 ? K.jelly(u + 0.22, 4, 6) : 0;
    side = (side + n) % 2; turn = ease(f); air = 0.4 * 4 * f * (1 - f); rock = 0.18 * k * Math.sin(u * TAU * 5) - 0.1 * crouch + 0.13 * hit * (u > 1.6 || n > 0 ? 1 : 0); if (n === 0 && u < 0.6) rock = 0;
    const h = n === 0 && u < 0.6 ? 0 : hit; splay(L, 0.15 * k + 0.75 * crouch + 0.6 * Math.max(0, h) - 0.35 * Math.sin(f * Math.PI)); press = 0.07 * h; nod = 0.25 * crouch - 0.35 * Math.sin(f * Math.PI) + 0.3 * h; headUp = -0.03 * h; if (u > 0.5 && u < 1.98) mood = 'worry'; else if (u > 1.98) mood = side ? 'open' : 'angry'; wind = t * 4 + 6 * n + 6 * turn;
  } else if (anim === 'bounced') { // Pip lands: legs splay, the tin gives like an oil can and springs back
    const u = t % 1.6, h = K.jelly(u, 3.4, 4.2) * sstep(0, 0.05, u); splay(L, 0.95 * Math.max(0, h) + 0.12 * Math.max(0, -h)); press = 0.16 * h; rock = 0.05 * Math.sin(u * TAU * 3.4) * Math.exp(-u * 4); nod = 0.4 * K.jelly(u - 0.05, 3.4, 4); headUp = 0.05 * -h; mood = u < 0.32 ? 'shut' : u < 1.15 ? 'happy' : 'open'; wind = t * 4 - 1.6 * h; bob = 0.03 * Math.max(0, -h);
  } else { // idle: ticking over, a look around, a blink
    const a = tick(t * 1.0, 3) % 4; look = 0.3 * Math.sin((a / 4) * TAU); nod = 0.03 * K.jelly((t * 2) % 1, 2, 5); rock = 0.012 * K.jelly((t * 2) % 1, 3, 6); wind = t * 2; if (t % 3.2 > 3.05) mood = 'shut';
  }
  if (!mood) mood = side ? 'angry' : 'open';
  const roll = (side + turn) * Math.PI;
  J.roll.rotation.z = roll + rock; J.roll.scale.y = 1 - press; J.body.rotation.z = rock * 0.12; J.body.position.y = bob;
  J.spikes.scale.y = 0.28 + 0.72 * sstep(0.35, 0.95, -Math.cos(roll)); // spikes shoot out of the tin as the belly comes up
  J.key.rotation.z = -tick(wind) * 0.42; J.gears.rotation.x = tick(wind) * (TAU / 20);
  J.head.rotation.set(nod, look, tiltHead); J.head.position.y += headUp;
  let base = 9; for (const id of LEGS) base = Math.min(base, SHIN * (1 - Math.cos(L[id])) + lift[id]);
  J.base.position.y = air - base; for (const id of LEGS) { const l = J['leg' + id]; l.rotation.x = L[id]; l.position.y += lift[id]; J['foot' + id].rotation.x = -L[id] - lift[id] * 5 + (air ? 0.5 * air : 0); }
  const m = group.getObjectByName('face').material; m.map = face(mood);
}

const hitbox = (o = {}) => (o.up === 'spike' ? [
  { type: 'cylinder', size: [0.42, 0.36], pos: [0, 0.54, 0], note: 'spikes up: hurts, never a foothold' },
  { type: 'box', size: [1.2, 0.46, 1.08], pos: [0, 0.08, 0], note: 'shell: solid from the sides, hurts while the spikes are up' },
] : [
  { type: 'box', size: [1.0, 0.16, 0.92], pos: [0, 0.55, 0], note: 'safe side up: a solid moving platform to stand on and ride, no bounce' },
  { type: 'box', size: [1.2, 0.47, 1.08], pos: [0, 0.08, 0], note: 'shell: solid from the sides' },
]).concat([
  { type: 'sphere', size: [0.24], pos: [0, 0.5, 0.83], note: 'head: solid bump' },
  { type: 'box', size: [0.24, 0.5, 0.2], pos: [0, 0.16, -0.8], note: 'wind-up key: solid, harmless' },
]);

export default {
  id: 'cw_flipshell', label: 'Flipshell', family: 'Clockwork enemies',
  blurb: 'Still the green wind-up turtle that rolls over on a timer, now plainly a tin toy with a riveted shell, a big brass key and gears showing at its shoulders. The green flower side is smooth and flat to ride on. The other side is red with hazard stripes, and its spikes shoot out as it comes up.',
  build, anims: ['walk', 'idle', 'warn', 'flip', 'bounced'], animate, hitbox,
  views: [{ label: 'Safe side up' }, { label: 'Spikes up', opts: { up: 'spike' }, anims: ['walk', 'idle', 'warn', 'flip'] }],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Flipshell', note: 'Big head and big key for its body, one large daisy on top, five spikes. Suggested: flips more often.' },
    l: { scale: 1.6, label: 'Big Flipshell', note: 'A second ring of small spikes around the edge of the red side.' },
    xl: { scale: 2.5, label: 'Huge Flipshell', note: 'Star medallion on top, a four-leaf key, a brass brow and twelve edge spikes. Suggested: a longer wobble before it flips. Room for Pip to run about on top.' },
  },
  bounce: 'On the green side the legs splay, the tin top gives and springs back, the head nods and the key jumps back a notch. It is a solid platform, so Pip is not thrown up.',
  notes: 'Joint `roll` turns the shell about Z (0 = safe up, PI = spikes up); head, legs and key never roll. Turning needs a hop of about 0.4 m at the halfway point (times the size scale) or the rim cuts the ground: raise joint `base`. Joint `spikes` scale y 0.28 (tucked in) to 1 (out) follows the roll. `key` turns about Z, `gears` about X. Mesh `face` swaps its picture: open, shut, happy, angry, worry. Start with opts.up = "spike" for spikes up. Legs and feet are bones legFL..legBR and footFL..footBR.',
};
