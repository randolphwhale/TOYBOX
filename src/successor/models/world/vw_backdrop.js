// Backdrop: huge painted scenery behind a side-view level. One idea: a real toy theatre set. The sky is torn paper in bands, clouds hang on strings
// from a wooden header and drift, and three rows of cut-out card stand in the slots of a wooden sill, one behind another, with air between them.
//
// opts.size [w, h, d]: motifs keep their size in metres and repeat with variation; a taller one gets more sky, a deeper one more air between the rows.
// opts.look: 'hills' (default) | 'forest' | 'castle' | 'city' | 'cave' | 'clouds'. opts.parallax (0.4): 0 means it never moves, and only then it is solid.
// Nodes: far, mid, near (the game may slide them a little against each other), hang0, hang1 (clouds, position.x), star (the hanging toy), spin (rotation.z), blink, flag.
import { THREE, Model, M, C, TAU, clamp, mix, rng, tube, tint } from '../worldkit.js';
import { cutCard, paper, gouache, wood, board, pin, string, arcPts, WHITE, BRASS, KRAFT, lit } from './_sidekit.js';

const SIZE = [24, 10, 0.5], SILL = 0.2, PI = Math.PI;
const LOOKS = {
  hills: { sky: [0x4db4ff, 0xd9f4ff], far: 0x86cfe0, mid: 0x8fdc62, near: 0x3dbb50, cloud: 0xf3f9ff },
  forest: { sky: [0x7fdcd0, 0xf3ffd8], far: 0x8edcb0, mid: 0x56c274, near: 0x2f9e58, cloud: 0xf6fff4 },
  castle: { sky: [0x8a6cf5, 0xffd3c4], far: 0xc0a2f7, mid: 0xf2dcff, near: 0x7f62dc, cloud: 0xffeaf3 },
  city: { sky: [0x5fbcff, 0xffe4ea], far: 0xa8cdf7, mid: 0x6f9cf0, near: 0x4bbf7a, cloud: 0xffffff },
  cave: { sky: [0x2f3aa0, 0x5fc4e8], far: 0x8f7bf0, mid: 0x9a5fd6, near: 0x5a48c0, cloud: 0x8f76dc },
  clouds: { sky: [0x3da2ff, 0xc9efff], far: 0xc4dcff, mid: 0xffdcea, near: 0xfafcff, cloud: 0xffffff },
};
const lookOf = (o) => (LOOKS[o.look] ? o.look : 'hills');

// ------------------------------------------------------------------ motif shapes, all in metres, standing on y = 0
const lobed = (w, h, n, k = 5, y0 = 0) => { const o = [[-w * 0.43, y0, 0.1], [w * 0.43, y0, 0.1]]; for (let i = 0; i <= n * k; i++) { const u = i / (n * k), a = mix(0.12, PI - 0.12, u), f = 0.86 + 0.2 * Math.sqrt(Math.abs(Math.sin(u * n * PI))); o.push([Math.cos(a) * w / 2 * f, y0 + Math.sin(a) * h * f, 0]); } return o; };
const crown = (r, n = 6, sy = 1) => Array.from({ length: n * 3 }, (_, i) => { const u = i / (n * 3), a = u * TAU, f = 0.9 + 0.15 * Math.sqrt(Math.abs(Math.sin(u * n * PI))); return [Math.cos(a) * r * f, Math.sin(a) * r * f * sy, 0]; });
const pinePts = (w, h, n = 3) => { const o = [[-w / 2, 0, 0.06], [w / 2, 0, 0.06]], L = []; for (let i = 1; i < n; i++) { const y = h * i / n * 0.95, a = w / 2 * (1 - i / n); L.push([a * 0.72, y + 0.05, 0.03], [a * 1.12, y - 0.04, 0.05]); } const R = [...L, [0, h, 0.08]]; return [...o, ...R, ...L.map(([x, y, r]) => [-x, y, r]).reverse()]; };
const spike = (w, h, lean = 0) => [[-w / 2, 0, 0], [w / 2, 0, 0], [w * 0.3, h * 0.4, 0.4], [w * 0.1 + lean, h, 0.1], [-w * 0.12 + lean, h * 0.96, 0.1], [-w * 0.32, h * 0.35, 0.4]];
const box = (w, h, r = 0.04) => [[-w / 2, 0, r], [w / 2, 0, r], [w / 2, h, r], [-w / 2, h, r]];

// timber on the back of the set: narrower at the back, with no front face, so nothing of it can ever glint through the sky from the front
function batten(L, w, d) {
  const F = [[-w / 2, -L / 2], [w / 2, -L / 2], [w / 2, L / 2], [-w / 2, L / 2]].map(([x, y]) => [x, y, d / 2]), c = 0.055, B = F.map(([x, y]) => [x - Math.sign(x) * c, y - Math.sign(y) * c, -d / 2]), pos = [], uv = [];
  const q = (...v) => { for (const i of [0, 2, 1, 0, 3, 2]) { pos.push(...v[i]); uv.push(v[i][0] + v[i][2], v[i][1]); } }; for (let i = 0; i < 4; i++) q(F[i], F[(i + 1) % 4], B[(i + 1) % 4], B[i]); q(B[0], B[1], B[2], B[3]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
function build(opts = {}) {
  const [w, h, d] = opts.size || SIZE, look = lookOf(opts), P = LOOKS[look], m = new Model(), card = gouache(), W = wood(), R = rng(look.length * 31 + 7);
  const z0 = -d / 2 - 0.08, z1 = d / 2 + 0.08, zs = z0 + 0.2, Z = [0, 1, 2, 3].map((i) => mix(zs + 0.1, z1 - 0.05, i / 3)); // back, front, sky, then clouds / far / mid / near
  const node = { sky: null, far: m.node('far', [0, 0, Z[1]]), mid: m.node('mid', [0, 0, Z[2]]), near: m.node('near', [0, 0, Z[3]]) }, T = clamp((Z[1] - Z[0]) * 0.5, 0.05, 0.09);
  const put = (n, pts, tone, x = 0, y = 0, z = 0, o = {}) => m.add(cutCard(pts, { T: 0.045, rim: 0.05, b: 0, back: d > 1 ? KRAFT : null, steps: 1, tone, ...o }), card, { in: n, p: [x, y, z], r: [0, 0, o.turn || 0], shade: lit(1.32, 2.1), ao: false });
  const glue = (n, pts, tone, x, y, z, o = {}) => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), 1); m.add(g, card, { in: n, p: [x, y, z], r: [0, 0, o.turn || 0], tone, shade: 1.32, ao: false, shadow: false }); }; // flat paper stuck on a card
  const slab = (L, a, b, x, y, z, turn = 0) => m.add(batten(L, a, b), W, { p: [x, y, z], r: [0, 0, turn], ao: false, shade: lit(1.35, 1.9) });
  const row = (pitch, jit, fn, margin = 0) => { const L = w - margin * 2, n = Math.max(1, Math.round(L / pitch)), p = L / n; for (let i = 0; i < n; i++) fn(-L / 2 + (i + 0.5) * p + (R() - 0.5) * jit * p, i, n, R()); };
  const inX = (x, half) => clamp(x, -w / 2 + half, w / 2 - half);
  // a strip of card right across, its upper edge given by top(x) in metres
  const strip = (n, top, tone, { step = 0.6, z = 0, y0 = SILL - 0.05, ...o } = {}) => { const k = Math.max(4, Math.round(w / step / 0.62)), pts = [[-w / 2, y0, 0], [w / 2, y0, 0]]; for (let i = k; i >= 0; i--) { const x = -w / 2 + i / k * w; pts.push([x, top(x), 0]); } put(n, pts, tone, 0, 0, z, { T, rim: 0.06, ...o }); };
  const ph = [R() * 6, R() * 6, R() * 6, R() * 6], wave = (i, a, l) => (x) => a * (0.62 * Math.sin(x * TAU / l + ph[i]) + 0.38 * Math.sin(x * TAU / (l * 0.43) + ph[i] * 2));
  const farY = Math.min(h * 0.5, 7), midY = Math.min(h * 0.3, 4.2), nearY = Math.min(h * 0.13, 1.5), am = Math.min(1, h / 8); // heights of the three rows
  const big = (v) => v * clamp(h / 7, 0.45, 1); // on a low backdrop the tall motifs come in their smaller cut
  const seat = (f, x, half) => Math.min(f(inX(x - half, 0)), f(x), f(inX(x + half, 0))); // the ground under a motif

  // ---------------- back: a batten frame in raw timber, braced like real scenery
  const nv = Math.max(2, Math.round(w / 3) + 1), nh = Math.max(2, Math.round((h - 0.3) / 3) + 1), bay = (w - 0.2) / (nv - 1), bh = (h - 0.24) / (nh - 1);
  for (let i = 0; i < nv; i++) slab(h - 0.04, 0.18, 0.09, -w / 2 + 0.1 + i * bay, h / 2, z0 + 0.1);
  for (let j = 0; j < nh; j++) slab(w - 0.02, 0.18, 0.06, 0, 0.12 + j * bh, z0 + 0.06, PI / 2);
  for (let i = 0; i < nv - 1; i += 2) for (let j = 0; j < nh - 1; j++) slab(Math.hypot(bay, bh) - 0.3, 0.13, 0.05, -w / 2 + 0.1 + (i + 0.5) * bay, 0.12 + (j + 0.5) * bh, z0 + 0.1, (j + i / 2) % 2 ? Math.atan2(bay, bh) : -Math.atan2(bay, bh));
  put(null, [[-0.5, -0.36, 0.08], [0.46, -0.4, 0.08], [0.52, 0.34, 0.08], [-0.44, 0.4, 0.08]], 0xffd98a, -w / 2 + 0.1 + bay * 1.5, 0.12 + bh * 0.5, z0 + 0.14, { T: 0.03, back: 0xff9d8a }); // somebody mended a tear from behind
  // sill with the rows standing in it, header with the strings
  m.add(board(w + 0.12, SILL, z1 - z0 + 0.04, 0.03), W, { p: [0, 0, 0], ao: false }); m.add(board(w + 0.12, 0.2, Z[0] - z0 + 0.16, 0.03, 2), W, { p: [0, h - 0.2, (Z[0] + z0 + 0.08) / 2 ], ao: false });
  // ---------------- sky: torn paper bands, paler towards the horizon
  const low = look === 'cave' ? midY : Math.min(farY * 0.75, h - 2.4), nb = Math.max(3, Math.round((h - low) / 1.35)), a = new THREE.Color(P.sky[0]), b = new THREE.Color(P.sky[1]), skyC = (t) => a.clone().lerp(b, t).getHex();
  put(null, box(w, h - 0.06, 0.01), skyC(0), 0, 0.03, zs - 0.03, { T: 0.03, rim: 0.0, back: 0xf3cf98 });
  for (let i = 1; i < nb; i++) { const y = mix(h - 0.2, low, i / nb), f = (x) => y + 0.2 * Math.sin(x * TAU / 7.3 + i * 2.1) + 0.1 * Math.sin(x * TAU / 3.1 + i * 4); strip(null, f, skyC(i / (nb - 1)), { step: 0.9, z: zs - 0.015 + i * 0.06 / nb, T: 0.01, rim: 0.03, y0: Math.max(0.1, y - (h - low) / nb - 0.7) }); }

  // ---------------- hanging things
  const hang = [m.node('hang0', [0, 0, Z[0] - 0.02]), m.node('hang1', [0, 0, Z[0] + 0.035])], roof = h - 0.12, skyLow = (look === 'clouds' ? midY + 1.2 : farY + 0.9), room = roof - 0.9 - skyLow;
  const sx = inX(look === 'castle' ? -w / 2 + w / Math.max(1, Math.round(w / 9)) : -w / 2 + Math.max(2.2, w * 0.21), 1.2 + Math.min(0.5, w * 0.03));
  const cloudCard = (n, x, y, s, tone, k) => { const cw = 2.6 * s; put(n, lobed(cw, 0.95 * s, k), tone, x, y); glue(n, lobed(cw * 0.55, 0.42 * s, 3, 3).map((p) => [p[0], p[1]]), tint(tone, -0.045), x + cw * 0.1, y + 0.1 * s, 0.03); for (const q of [-0.28, 0.28]) string(m, n, [x + q * cw, y + 0.6 * s, -0.01], [x + q * cw, roof, -0.01], 0.018, 0xfff6de); };
  const drift = Math.min(0.5, w * 0.03);
  if (look !== 'cave' && room > -0.4) for (let r = 0; r < Math.max(1, Math.round(room / 2.6)); r++) row(4.6, 0.35, (x, i, n, q) => { if (n > 1 && Math.abs(x - sx) < 2.5 * clamp(h / 7, 0.55, 1) + 0.3) return; const s = [1, 0.72, 1.18][(i + r) % 3] * clamp(h / 7, 0.55, 1); cloudCard(hang[(i + r) % 2], inX(x, 1.5 * s + drift), clamp(skyLow + Math.max(0, room) * ((r + 0.25 + 0.6 * ((i * 0.62 + q * 0.3) % 1)) / Math.max(1, Math.round(room / 2.6))), skyLow - 0.4, roof - 1.15 * s), s, P.cloud, 4 + (i % 2)); }, 0.4);
  const sy = clamp(roof - (look === 'cave' ? 4.3 : 2.2) * clamp(h / 8, 0.6, 1), skyLow - 0.3, roof - 1.25), star = m.node('star', [sx, sy, Z[0] + 0.0]), brass = M(BRASS, { kind: 'metal' });
  const hook = (dx, y) => string(m, star, [dx, y, -0.02], [dx, roof - sy, -0.02], 0.02, 0xfff6de), sun = (r, tone, ray) => { const s = m.node('spin', [0, 0, 0], star), o = []; for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; o.push([Math.cos(q - 0.17) * r, Math.sin(q - 0.17) * r, 0.02], [Math.cos(q) * r * (i % 2 ? 1.3 : 1.45), Math.sin(q) * r * (i % 2 ? 1.3 : 1.45), 0.06], [Math.cos(q + 0.17) * r, Math.sin(q + 0.17) * r, 0.02]); } put(s, o, ray, 0, 0, 0, { T: 0.03 }); put(s, arcPts(0, 0, r * 0.88, r * 0.88, 0, TAU * 0.96, 23), tone, 0, 0, 0.035, { T: 0.03 }); pin(m, star, brass, 0, 0, 0.055, 0.13); hook(0, r); };
  const k = big(1);
  // ---------------- rows
  if (look === 'hills') {
    sun(0.72 * k, 0xffe04a, 0xffb03a);
    const f = (x) => farY + wave(0, 1.25 * am, 11)(x); strip(node.far, f, P.far, { step: 0.7 }); strip(node.far, (x) => f(x) - 0.9 * am - 0.25 * Math.sin(x * 1.1), 0xa4dfe6, { step: 0.9, z: T / 2 + 0.006, T: 0.01, rim: 0, b: 0.002, edge: 0xa4dfe6 });
    const g = (x) => midY + wave(1, 0.8 * am, 9)(x); strip(node.mid, g, P.mid);
    row(8, 0.2, (x, i) => { x = inX(x, 1.7); const y = seat(g, x, 0.7) - 0.1; if (i % 3 === 1 || (w < 12 && i === 0)) mill(x, y); else { house(node.mid, x, y, [0xff8f7a, 0xffc857, 0x7fb4ff][i % 3]); } });
    row(2.3, 0.5, (x, i, n, q) => { const y = g(x) - 0.45 - q * Math.max(0, midY - nearY - 1.3); if (y > nearY + 0.6) glue(node.mid, i % 2 ? lobed(0.95, 0.3, 3, 3) : lobed(0.6, 0.22, 2, 3), 0xb3ec7c, inX(x, 0.5), y, T / 2 + 0.012); });
    const e = (x) => nearY + wave(2, 0.28 * am, 6)(x); row(3.1, 0.55, (x, i, n, q) => { if (i % 4 !== 3) tree(node.near, inX(x, 0.95 * k), e(x) - 0.1, k * (0.8 + 0.35 * q), [0x2fa84a, 0x57c64e, 0xff9a4d][i % 5 === 4 ? 2 : i % 2], -0.03); });
    strip(node.near, e, P.near, { step: 0.45 }); fringe(node.near, 0x63d25c);
  } else if (look === 'forest') {
    sun(0.62 * k, 0xfff2a0, 0xffe07a);
    strip(node.far, (x) => farY - 1.6 * k, P.far, { step: 4 }); row(1.55, 0.35, (x, i, n, q) => put(node.far, pinePts(1.9 * k, (2.6 + 1.4 * q) * k), i % 2 ? P.far : 0x7bd0a4, inX(x, 1.05 * k), farY - 2.3 * k, -T / 2 - 0.02 - (i % 2) * 0.012, { T: 0.02 }));
    strip(node.mid, (x) => midY - 0.7 + wave(1, 0.3, 7)(x), 0x47b067, { step: 0.8 }); row(2.3, 0.4, (x, i, n, q) => { const r = (0.95 + 0.4 * q) * k; if (i % 3 === 2) put(node.mid, pinePts(2.1 * k, 3.4 * k), 0x3fa564, inX(x, 1.2 * k), midY - 1.5, -T / 2 - 0.02, { T: 0.03 }); else tree(node.mid, inX(x, 1.5 * k), midY - 1.0, r * 1.25, i % 2 ? 0x6fd07c : P.mid, 0.05); });
    const e = (x) => nearY * 0.8 + wave(2, 0.22 * am, 5)(x), ty = Math.min(h - 0.5, midY + farY * 0.45); // two or three big trees right at the front, tall enough to frame the picture
    row(10, 0.15, (x, i, n) => bigTree(inX(n > 1 && i === 0 ? -w / 2 : n > 1 && i === n - 1 ? w / 2 : x, 1.5 * k), ty, i)); strip(node.near, e, P.near, { step: 0.45 }); row(2.6, 0.5, (x, i) => { if (i % 2) mushroom(inX(x, 0.5), e(x) - 0.1, 0.8 + 0.3 * (i % 3 === 0)); }); fringe(node.near, 0x55bf6c);
  } else if (look === 'castle') {
    put(star, [...arcPts(0, 0, 0.85 * k, 0.85 * k, 0.9, TAU - 0.9, 14), ...arcPts(0.36 * k, 0, 0.66 * k, 0.66 * k, TAU - 1.25, 1.25, 10)].map(([x, y]) => [x, y, 0.02]), 0xfff0a8, 0, 0, 0.02, { turn: 0.35, T: 0.04 }); hook(-0.3 * k, 0.75 * k);
    row(3.4, 0.6, (x, i, n, q) => { const y = roof - 0.5 - q * Math.max(0.3, room * 0.5), s = 0.2 + 0.07 * (i % 2); if (y > skyLow && Math.abs(x - sx) > 1.6) { put(hang[i % 2], Array.from({ length: 10 }, (_, j) => { const r = j % 2 ? s * 0.52 : s, u = PI / 2 + j / 10 * TAU; return [Math.cos(u) * r, Math.sin(u) * r, 0.02]; }), 0xffe27a, inX(x, 0.6), y, 0, { rim: 0.02, T: 0.03 }); string(m, hang[i % 2], [inX(x, 0.6), y + s, 0], [inX(x, 0.6), roof, 0], 0.014, 0xfff6de); } });
    const pk = (x) => { const u = ((x + 40) / 5.2) % 1, q = Math.floor((x + 40) / 5.2); return farY - 1.2 * am + (1.7 + 0.8 * Math.sin(q * 2.4)) * am * (1 - Math.abs(u * 2 - 1)); }; strip(node.far, pk, P.far, { step: 0.65 });
    castle();
    const e = (x) => nearY + 0.15 + wave(2, 0.35 * am, 7)(x); row(2.7, 0.5, (x, i, n, q) => { if (i % 3 !== 2) tree(node.near, inX(x, 0.9 * k), e(x) - 0.1, k * (0.72 + 0.3 * q), [0xb05ce0, 0xe06cc4][i % 2], -0.03); }); strip(node.near, e, P.near, { step: 0.45 }); fringe(node.near, 0xa184f2);
  } else if (look === 'city') {
    blimp(); const sk = []; for (let x = -w / 2, i = 0; x < w / 2 - 0.05; i++) { const q = R(), ww = Math.min(1.1 + q * 1.1, w / 2 - x); const y = farY - 1.3 * k + 2.4 * k * R(); sk.push([x + (i ? 0.01 : 0), y, 0.03], [x + ww - 0.01, y, 0.03]); x += ww; } sk[sk.length - 1][0] = w / 2; put(node.far, [[-w / 2, 0.15, 0], [w / 2, 0.15, 0], ...sk.reverse()], P.far, 0, 0, 0, { T });
    row(1.7, 0.5, (x, i, n, q) => { for (let j = 0; j < 2 + (i % 2); j++) glue(node.far, box(0.2, 0.28), 0xd6eaff, inX(x, 0.4), farY - (1.75 + j * 0.55) * k - q * 0.3, T / 2 + 0.01); });
    strip(node.mid, () => nearY + 0.4, 0x5b86dc, { step: 5 }); row(2.45, 0.12, (x, i, n, q) => tower(inX(x, 1.0), i, q)); row(3.4, 0.1, (x, i) => shop(inX(x, 1.45 * Math.min(1, k + 0.2)), i));
  } else if (look === 'cave') {
    strip(node.far, (x) => farY - 1.5 * k + wave(0, 0.5, 6)(x), P.far); row(2.6, 0.5, (x, i, n, q) => put(node.far, spike(1.6 * k, (2.2 + 1.6 * q) * k, 0.12 * (i % 2 ? 1 : -1)), i % 2 ? P.far : 0x7f6ae4, inX(x, 0.95), farY - 2.3 * k, -T / 2 - 0.02, { T: 0.03 }));
    const down = (n, y0, tone, sd, l) => { const kk = Math.max(8, Math.round(w / 0.32)), pts = [[w / 2, h - 0.12, 0], [-w / 2, h - 0.12, 0]]; for (let i = 0; i <= kk; i++) { const x = -w / 2 + i / kk * w, q = (x + 90) / 1.9 + sd, c = Math.floor(q), u = Math.abs((q - c) * 2 - 1); pts.push([x, y0 - l * (0.35 + 0.65 * Math.abs(Math.sin(c * 2.3 + sd))) * Math.exp(-u * u * 7) - 0.25 * Math.sin(x * 0.7 + sd), 0]); } put(n, pts, tone, 0, 0, 0, { T }); };
    down(node.far, h - 1.3 * k, 0x7f6ae4, 1, 2.3 * k); down(node.mid, h - 0.75 * k, 0x8850c6, 2.5, 1.9 * k);
    const g = (x) => midY - 0.6 + wave(1, 0.6 * am, 8)(x); strip(node.mid, g, P.mid); row(4.4, 0.4, (x, i, n, q) => (i % 2 ? put(node.mid, spike(1.5 * k, (1.7 + q) * k), 0x8850c6, inX(x, 0.9), seat(g, x, 0.6) - 0.5, -T / 2 - 0.02, { T: 0.03 }) : crystal(node.mid, inX(x, 1), seat(g, x, 0.6) - 0.1, 1.15 * k, i)));
    const e = (x) => nearY + wave(2, 0.35 * am, 5.5)(x); row(4, 0.5, (x, i) => (i % 2 ? mushroom(inX(x, 0.7), e(x) - 0.1, 1.3 * k, 0x5fe0e8) : crystal(node.near, inX(x, 0.9), seat(e, x, 0.4) - 0.15, 0.85 * k, i + 1))); strip(node.near, e, P.near, { step: 0.45 }); fringe(node.near, 0x7864da);
    bat(star, 0, 0, 1.7 * k); hook(0, 0.2); row(8, 0.3, (x, i) => { const hx = inX(x + 2.4, 1), y = roof - (3.5 + (i % 2) * 0.9) * k; bat(hang[i % 2], hx, y, 1.15 * k); string(m, hang[i % 2], [hx, y + 0.15, -0.02], [hx, roof, -0.02], 0.016, 0xfff6de); });
  } else {
    const bank = (n, y, am2, l, tone, i) => { strip(n, (x) => { const c = ((x + 60) / l) % 1, q = Math.floor((x + 60) / l); return y + am2 * (0.35 * Math.sin(q * 1.9 + i) + 0.75 * Math.sqrt(Math.max(0, Math.sin(c * PI)))); }, tone, { step: l / 6, rim: 0.07 }); };
    rainbow(); bank(node.far, farY - 0.9 * am, 1.2 * am, 2.9, P.far, 0); bank(node.mid, midY - 0.6 * am, 1.05 * am, 2.3, P.mid, 2); bank(node.near, nearY, 0.75 * am, 1.7, P.near, 4); fringe(node.near, 0xd5e8ff);
    row(6, 0.4, (x, i) => put(node.mid, lobed(2.6 * k, 0.8 * k, 4), 0xffeef5, inX(x, 1.4), midY - 1.25 * am, T / 2 + 0.03, { T: 0.03 })); balloon();
  }
  function fringe(n, tone) { row(1.9, 0.4, (x, i) => glue(n, i % 2 ? lobed(0.8, 0.26, 3, 3) : lobed(0.5, 0.18, 2, 3), tone, inX(x, 0.45), 0.3 + (i % 3) * 0.17 * Math.min(1, nearY), T / 2 + 0.012)); }
  function tree(n, x, y, s, tone, z) { put(n, [[-0.13 * s, 0, 0], [0.13 * s, 0, 0], [0.09 * s, 0.9 * s, 0], [-0.09 * s, 0.9 * s, 0]], 0xb9794a, x, y, z, { T: 0.03, rim: 0.02 }); put(n, crown(0.86 * s, 6, 0.95), tone, x, y + 1.45 * s, z + 0.03, { T: 0.035 }); glue(n, crown(0.36 * s, 4, 0.8), tint(tone, 0.07), x - 0.22 * s, y + 1.68 * s, z + 0.056); }
  function house(n, x, y, roofC) { const s = Math.max(0.6, k); put(n, box(1.15 * s, 0.95 * s), 0xfff0cf, x, y, T / 2 + 0.03, { T: 0.03 }); put(n, [[-0.8 * s, 0, 0.05], [0.8 * s, 0, 0.05], [0.45 * s, 0.62 * s, 0.06], [-0.45 * s, 0.62 * s, 0.06]], roofC, x, y + 0.85 * s, T / 2 + 0.06, { T: 0.03, rim: 0.04 }); glue(n, arcPts(0, 0.3 * s, 0.15 * s, 0.15 * s, 0, PI, 5).concat([[-0.15 * s, 0], [0.15 * s, 0]]), 0x8a5a3a, x - 0.22 * s, y + 0.02, T / 2 + 0.052); glue(n, box(0.28 * s, 0.28 * s), 0x6fc4ff, x + 0.24 * s, y + 0.36 * s, T / 2 + 0.052); }
  function mill(x, y) { const s = Math.max(0.55, k), n = node.mid, z = T / 2 + 0.03; put(n, [[-0.55 * s, 0, 0], [0.55 * s, 0, 0], [0.36 * s, 1.9 * s, 0.03], [-0.36 * s, 1.9 * s, 0.03]], 0xfff3dc, x, y, z, { T: 0.03 }); put(n, [[-0.5 * s, 0, 0.05], [0.5 * s, 0, 0.05], [0, 0.6 * s, 0.12]], 0xff6b5e, x, y + 1.82 * s, z + 0.025, { T: 0.03, rim: 0.04 }); glue(n, box(0.26 * s, 0.4 * s), 0x8a5a3a, x, y + 0.02, z + 0.022); glue(n, box(0.2 * s, 0.24 * s), 0x6fc4ff, x, y + 0.85 * s, z + 0.022);
    if (!m.root.getObjectByName('sails')) { const q = m.node('sails', [x, y + 1.72 * s, z + 0.075], n); for (let i = 0; i < 4; i++) put(q, [[-0.05 * s, 0, 0], [0.05 * s, 0, 0], [0.24 * s, 0.35 * s, 0.03], [0.24 * s, 1.25 * s, 0.04], [-0.05 * s, 1.25 * s, 0.03]], 0xffd35a, 0, 0, i % 2 * 0.004, { T: 0.025, rim: 0.03, turn: i * PI / 2 + 0.3 }); pin(m, q, brass, 0, 0, 0.018, 0.09); } }
  function bigTree(x, top, i) { const n = node.near, tw = 0.46 * k; put(n, [[-tw * 1.7, 0, 0], [tw * 1.7, 0, 0], [tw * 0.9, 0.9, 0.5], [tw * 0.7, top - 1.4 * k, 0.1], [-tw * 0.7, top - 1.4 * k, 0.1], [-tw * 0.9, 0.9, 0.5]], 0xb57a4c, x, 0.2, -0.045, { T: 0.03 }); put(n, crown(1.42 * k, 8, 0.86), i % 2 ? 0x3fb35c : 0x35a854, x, top - 1.0 * k, -0.012, { T: 0.035 }); glue(n, crown(0.6 * k, 5, 0.7), 0x62cb70, x - 0.3 * k, top - 0.55 * k, 0.014); glue(n, crown(0.38 * k, 4, 0.7), 0x62cb70, x + 0.62 * k, top - 1.25 * k, 0.014);
    if (i === 0) { const o = m.node('owl', [x, Math.max(1.6, top * 0.45), 0.0], n), s = Math.max(0.6, k); put(o, arcPts(0, 0, 0.3 * s, 0.38 * s, 0, TAU * 0.95, 13), 0x7a4a2c, 0, 0, -0.012, { T: 0.03, rim: 0.03, edge: 0xe0a870 }); for (const e of [-1, 1]) glue(o, arcPts(0, 0, 0.12 * s, 0.12 * s, 0, TAU * 0.92, 11), 0xfff3b0, e * 0.12 * s, 0.05 * s, 0.012); const bl = m.node('blink', [0, 0.05 * s, 0.02], o); for (const e of [-1, 1]) glue(bl, arcPts(0, 0, 0.06 * s, 0.07 * s, 0, TAU * 0.9, 9), C.ink, e * 0.12 * s, 0, 0); glue(o, [[-0.05 * s, 0], [0, -0.1 * s], [0.05 * s, 0]], 0xff9a3c, 0, -0.04 * s, 0.016); } }
  function mushroom(x, y, s, tone = 0xff6b5e) { put(node.near, [[-0.1 * s, 0, 0], [0.1 * s, 0, 0], [0.07 * s, 0.5 * s, 0], [-0.07 * s, 0.5 * s, 0]], 0xfff0d6, x, y, -0.05, { T: 0.02, rim: 0.015 }); put(node.near, [[-0.4 * s, 0.4 * s, 0.05], [0.4 * s, 0.4 * s, 0.05], ...arcPts(0, 0.45 * s, 0.38 * s, 0.38 * s, 0.1, PI - 0.1, 8)], tone, x, y, -0.03, { T: 0.025, rim: 0.03 }); for (const [a1, b1, r] of [[-0.14, 0.6, 0.06], [0.1, 0.68, 0.07], [0.2, 0.52, 0.04]]) glue(node.near, arcPts(0, 0, r * s, r * s, 0, TAU * 0.88, 7), 0xfff6e4, x + a1 * s, y + b1 * s, -0.012); }
  function crystal(n, x, y, s, i) { const c = [0x6ff0f2, 0xff9ade, 0xb7ff8a][i % 3]; for (const [dx, hh, ww, t, zz] of [[-0.42, 1.05, 0.42, 0.42, 0], [0.4, 1.2, 0.42, -0.36, 0.006], [0, 1.75, 0.56, 0.02, 0.028]]) { put(n, [[-ww * 0.38 * s, 0, 0], [ww * 0.38 * s, 0, 0], [ww * 0.5 * s, hh * 0.68 * s, 0.02], [0, hh * s, 0.02], [-ww * 0.5 * s, hh * 0.68 * s, 0.02]], c, x + dx * s * 0.7, y, (n === node.near ? -0.05 : T / 2 + 0.02) + zz, { T: 0.025, rim: 0.03, turn: t }); if (!t || t < 0.1 && t > 0) glue(n, [[0.02 * s, 0.1 * s], [ww * 0.3 * s, 0.1 * s], [ww * 0.38 * s, hh * 0.66 * s], [0.02 * s, hh * 0.88 * s]], 0xffffff, x, y, (n === node.near ? -0.05 : T / 2 + 0.02) + zz + 0.02); } }
  function bat(n, x, y, s) { const half = [[0, 0.16], [0.1, 0.3], [0.14, 0.16], [0.34, 0.2], [0.72, 0.36], [0.68, 0.05], [0.5, 0.1], [0.4, -0.1], [0.24, 0.0], [0.12, -0.18], [0, -0.22]]; put(n, [...half.slice().reverse(), ...half.slice(1, -1).map(([a1, b1]) => [-a1, b1])].map(([a1, b1]) => [a1 * s, b1 * s, 0.01]), 0x33276e, x, y, 0, { rim: 0.03, T: 0.03 }); for (const e of [-1, 1]) glue(n, arcPts(0, 0, 0.045 * s, 0.055 * s, 0, TAU * 0.88, 7), 0xffe04a, x + e * 0.065 * s, y + 0.05 * s, 0.022); }
  function castle() { const n = node.mid, z = T / 2 + 0.02, unit = 9, N = Math.max(1, Math.round(w / unit)); const wallY = midY - 0.4;
    const tooth = [], c = 0.5, kk = Math.max(4, Math.round(w / c / 2)) * 2 + 1; for (let i = 0; i < kk; i++) { const x = w / 2 - (i + 0.5) / kk * w, y = wallY + (i % 2 ? 0 : 0.32), q = w / kk / 2; tooth.push([x + q, y, 0.02], [x - q, y, 0.02]); } put(n, [[-w / 2, 0.15, 0], [w / 2, 0.15, 0], ...tooth], P.mid, 0, 0, 0, { T });
    const tow = (x, hh, ww, roofC, zz, fl) => { x = inX(x, ww * 0.75); hh = Math.min(hh, h - 1.3 * k - 0.4); put(n, [[-ww / 2, 0, 0], [ww / 2, 0, 0], [ww / 2, hh - 0.35, 0], [ww * 0.62, hh - 0.2, 0.02], [ww * 0.62, hh, 0.02], [-ww * 0.62, hh, 0.02], [-ww * 0.62, hh - 0.2, 0.02], [-ww / 2, hh - 0.35, 0]], [0xffeaf6, 0xe6d0ff][zz > 0.03 ? 0 : 1], x, 0.3, z + zz, { T: 0.03 }); put(n, [[-ww * 0.72, 0, 0.05], [ww * 0.72, 0, 0.05], [0.0, 1.25 * ww, 0.08]], roofC, x, hh + 0.26, z + zz + 0.02, { T: 0.03, rim: 0.04 }); for (const y of [0.75, 1.75]) if (hh - y > nearY + 0.3) glue(n, arcPts(0, 0.2, 0.13, 0.13, 0, PI, 5).concat([[-0.13, -0.08], [0.13, -0.08]]), y > 1 ? 0x8a6cd8 : 0xffd66a, x, hh - y, z + zz + 0.022);
      if (fl) { const y = hh + 0.26 + 1.25 * ww, f = m.node('flag' + fl, [x, y, z + zz + 0.01], n); string(m, n, [x, y - 0.2, z + zz], [x, y + 0.5, z + zz], 0.025, 0xfff6de); put(f, [[0.02, 0.18, 0.01], [0.6, 0.3, 0.02], [0.44, 0.42 - 0.08, 0.01], [0.6, 0.46, 0.02], [0.02, 0.5, 0.01]].map(([p, q, r]) => [p, q, r]), 0xff5f8f, 0, 0, 0, { T: 0.02, rim: 0.02 }); } };
    row(unit, 0.15, (x, i) => { const v = i % 3; tow(x - 1.55 * k, midY + (v === 1 ? 1.9 : 1.1) * k, 1.0 * k, 0x5f8cf5, 0, 0); tow(x + 1.6 * k, midY + (v === 2 ? 2.1 : 1.3) * k, 1.0 * k, 0x5f8cf5, 0, 0); tow(x, midY + (v === 0 ? 2.5 : 1.8) * k, 1.45 * k, 0xff6b8f, 0.045, i + 1); if (N > 1 || w > 9) tow(x + 4.4, midY + 0.4 * k, 0.9 * k, 0xffa45c, 0, 0); });
    row(2.1, 0.6, (x, i, nn, q) => { const y = nearY + 0.6 + q * Math.max(0, wallY - nearY - 1.1); if (y < wallY - 0.3) { glue(n, box(0.42, 0.2), 0xddc4fb, inX(x, 0.4), y, T / 2 + 0.008); glue(n, box(0.3, 0.2), 0xddc4fb, inX(x + 0.42, 0.3), y - 0.24, T / 2 + 0.008); } }); }
  function tower(x, i, q) { const n = node.mid, z = T / 2 + 0.02 + (i % 2) * 0.03, ww = [1.5, 1.9, 1.3][i % 3], hh = Math.min(h - 0.8, midY + (0.2 + 2.0 * ((i * 0.618) % 1)) * k + 0.6 * k), tone = [0xff8a80, 0x7aa8ff, 0xffd16b, 0x9c8cf5, 0x6fd6c0][(i * 2) % 5], v = i % 4; x = inX(x, ww / 2 + 0.05);
    const top = v === 0 ? [[ww / 2, hh, 0.03], [-ww / 2, hh, 0.03]] : v === 1 ? [[ww / 2, hh - 0.6, 0.03], [ww * 0.28, hh - 0.6, 0.02], [ww * 0.28, hh, 0.03], [-ww * 0.28, hh, 0.03], [-ww * 0.28, hh - 0.6, 0.02], [-ww / 2, hh - 0.6, 0.03]] : v === 2 ? arcPts(0, hh - ww / 2, ww / 2, ww / 2, 0, PI, 10) : [[ww / 2, hh - 0.7, 0.03], [-ww / 2, hh, 0.05]];
    put(n, [[-ww / 2, 0.3, 0], [ww / 2, 0.3, 0], ...top], tone, x, 0, z, { T: 0.03 }); const cols = Math.round(ww / 0.5), p = (ww - 0.2) / cols; for (let y = nearY + 0.9; y < hh - 1.0; y += 0.62) for (let c = 0; c < cols; c++) glue(n, [[-0.12, 0], [0.12, 0], [0.12, 0.32], [-0.12, 0.32]], (c * 7 + Math.round(y * 5) + i) % 4 ? 0xfff3c0 : tint(tone, -0.12), x - ww / 2 + 0.1 + (c + 0.5) * p, y, z + 0.022);
    if (v === 0) { string(m, n, [x + 0.2, hh - 0.05, z], [x + 0.2, hh + 0.7, z], 0.025, 0xfff6de); put(n, arcPts(0, 0, 0.1, 0.1, 0, TAU * 0.9, 7), 0xff5548, x + 0.2, hh + 0.75, z, { T: 0.03, rim: 0.02 }); } }
  function shop(x, i) { const n = node.near, s = Math.min(1, k + 0.2), ww = 2.7 * s, hh = (1.55 + 0.25 * (i % 2)) * s; if (i % 3 === 2) { tree(n, x - 0.75 * s, 0.15, 0.85 * s, 0x43bd5e, 0); tree(n, x + 0.75 * s, 0.15, 0.72 * s, 0x7ad35e, 0); return; }
    const tone = [0xff9f6b, 0xb99cff][i % 2], aw = [0xff5f6e, 0x2fa8e8][i % 2]; put(n, box(ww, hh), tone, x, 0.15, 0, { T: 0.05 }); glue(n, box(ww * 0.42, 0.62 * s), 0xcaf0ff, x + ww * 0.2, 0.42, 0.032); glue(n, box(0.5 * s, 0.85 * s), 0x7a4c38, x - ww * 0.24, 0.2, 0.032); const N = 7; for (let j = 0; j < N; j++) { const q = ww * 1.04 / N; glue(n, [[-q / 2, 0.08 * s], [0, 0], [q / 2, 0.08 * s], [q / 2, 0.36 * s], [-q / 2, 0.36 * s]], j % 2 ? 0xfffaf0 : aw, x + (j - 3) * q, 1.1 * s, 0.045); } }
  function blimp() { put(star, arcPts(0, 0, 1.15 * k, 0.5 * k, 0, TAU * 0.96, 23), 0xff7a6b, 0, 0, 0.02, { T: 0.04 }); glue(star, arcPts(0, 0, 1.02 * k, 0.16 * k, 0, TAU * 0.96, 17), 0xfff0cf, 0, 0, 0.044); put(star, [[-0.32 * k, 0, 0.04], [0.32 * k, 0, 0.04], [0.38 * k, 0.2 * k, 0.03], [-0.38 * k, 0.2 * k, 0.03]], 0x7a5be0, 0, -0.66 * k, 0.03, { rim: 0.03, T: 0.03 }); put(star, [[0, -0.1], [0.42, -0.34], [0.36, 0], [0.42, 0.34], [0, 0.1]].map(([a1, b1]) => [a1 * k, b1 * k, 0.03]), 0xffcf4a, 0.95 * k, 0, -0.012, { T: 0.03, rim: 0.03 }); hook(-0.6 * k, 0.35 * k); hook(0.6 * k, 0.35 * k); }
  function balloon() { const s = 1.0 * k; put(star, [...arcPts(0, 0, 0.8 * s, 0.82 * s, -0.55, PI + 0.55, 18), [-0.2 * s, -0.95 * s, 0.03], [0.2 * s, -0.95 * s, 0.03]], 0xff6b6b, 0, 0.2 * s, 0.02, { T: 0.04 }); glue(star, [...arcPts(0, 0, 0.36 * s, 0.76 * s, -0.5, PI + 0.5, 12), [-0.1 * s, -0.88 * s], [0.1 * s, -0.88 * s]], 0xfff3d6, 0, 0.2 * s, 0.044); glue(star, [...arcPts(0, 0, 0.12 * s, 0.75 * s, -0.5, PI + 0.5, 10), [-0.04 * s, -0.88 * s], [0.04 * s, -0.88 * s]], 0xff6b6b, 0, 0.2 * s, 0.05); put(star, [[-0.2 * s, 0, 0.04], [0.2 * s, 0, 0.04], [0.24 * s, 0.3 * s, 0.02], [-0.24 * s, 0.3 * s, 0.02]], 0xd9964e, 0, -1.35 * s, 0.02, { rim: 0.02 }); for (const e of [-0.17, 0.17]) string(m, star, [e * s, -1.08 * s, 0.02], [e * s, -0.7 * s, 0.02], 0.016); hook(0, 0.9 * s); }
  function rainbow() { const y0 = farY - 1.1 * am, r = Math.min(h - 0.9 - y0, w * 0.3, 4.6), x = Math.min(w / 2 - r - 0.2, w * 0.16), cs = [0xff7f86, 0xffb95e, 0xffe873, 0x8fe08a, 0x7cc4ff]; cs.forEach((c, i) => { const q = r - i * 0.3; if (q > 0.8) put(node.far, [...arcPts(0, 0, q, q, 0, PI, 22), ...arcPts(0, 0, q - 0.34, q - 0.34, PI, 0, 22)], c, x, y0, -0.05 - i * 0.004, { T: 0.02, rim: i ? 0 : 0.0, edge: i ? c : WHITE }); }); }
  return m.done({ ao: 0 });
}
export default {
  id: 'vw_backdrop', label: 'Backdrop', family: 'Side view kit', size: SIZE,
  build,
  animate(group, t, opts = {}) {
    const g = (n) => group.getObjectByName(n), w = (opts.size || SIZE)[0], dr = Math.min(0.5, w * 0.03), look = lookOf(opts); if (!g('near')) return;
    g('hang0').position.x = dr * Math.sin(t * TAU / 16); g('hang1').position.x = dr * Math.sin(t * TAU / 16 + 2.2);
    const s = g('star'); s.userData.x ??= s.position.x; s.userData.y ??= s.position.y; if (look === 'city' || look === 'clouds' || look === 'cave') s.position.x = s.userData.x + dr * Math.sin(t * TAU / 16 + 4); 
    const sp = g('spin'); if (sp) sp.rotation.z = -t * TAU / 32; const sa = g('sails'); if (sa) sa.rotation.z = -t * TAU / 8;
    for (let i = 1; i < 12; i++) { const f = g('flag' + i); if (f) f.rotation.y = 0.45 * Math.sin(t * TAU / 2 + i); }
    const b = g('blink'); if (b) { const q = t % 4; b.scale.y = q > 3.6 && q < 3.8 ? 0.1 : 1; b.position.x = 0.035 * Math.sin(t * TAU / 8); }
  },
  variants: [
    { label: 'Hills, 24 x 10 m', opts: {} },
    { label: 'Forest', opts: { look: 'forest' } },
    { label: 'Castle', opts: { look: 'castle' } },
    { label: 'City', opts: { look: 'city' } },
    { label: 'Cave', opts: { look: 'cave' } },
    { label: 'Clouds', opts: { look: 'clouds' } },
    { label: 'Small, 8 x 5 m, fixed and solid', opts: { size: [8, 5, 0.5], parallax: 0 } },
    { label: 'Long, 48 x 10 m, castle', opts: { size: [48, 10, 0.5], look: 'castle' } },
    { label: 'Tall and deep, 20 x 16 x 3 m, hills', opts: { size: [20, 16, 3] } },
  ],
  hitbox: (opts = {}) => { const [w, h, d] = opts.size || SIZE; return opts.parallax === 0 ? [{ type: 'box', size: [w, h, d + 0.16], pos: [0, 0, 0], note: 'solid, because it never moves' }] : []; },
  notes: 'A toy theatre set the size of a house. The sky is torn paper, clouds drift on strings from a wooden header, and three rows of cut-out card stand in a wooden sill with real space between them. Six scenes: hills, forest, castle, city, cave and clouds, each with its own hanging toy. Made wider it gets more trees and houses, taller it gets more sky, and nothing stretches. With parallax it slides with the camera, so it is not solid; set parallax to 0 and it is. The back shows the timber frame.',
};
