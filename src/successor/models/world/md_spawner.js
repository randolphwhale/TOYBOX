// Wave Spawner: a crooked patchwork tent that is really a sleeping beastie. The door is its mouth (two curtain halves sewn with felt teeth),
// the windows are its eyes, the bent tip puffs purple smoke. Moving nodes: tent (breathes, squashes), curtainL/R (rotate Y, 0 shut, open
// sideways inside the walls), flapL/R (rotate X, eyelids), pupils, peepers (eyes in the dark), smoke0..2, tongue (scale Z).
import { Model, THREE, M, C, V3, TAU, clamp, mix, sstep, tube, ball, lathe, loft, lump, extrude, circlePts, paint, rng } from '../worldkit.js';
import { drape, sheet, patch, normalOf, seat } from './_drape.js';

const RED = 0xff6248, SALMON = 0xffd58c, CREAM = 0xffe9bd, PLUM = 0x8a45d0, PLUMD = 0x3c1c66, HONEY = 0xffc23c;
const AW = 0.68, DOOR = 1.6, SIDE = Math.PI / 4, TOPH = 3.2, BEND = 0.98, BY = 1.85, DIR = [0.94, -0.34], OPEN = 0.9;
const RAD = [[0, 1.53], [0.3, 1.5], [0.8, 1.42], [1.2, 1.28], [1.6, 1.07], [2, 0.8], [2.4, 0.52], [2.8, 0.31], [3.2, 0.15]];
const rad = (h) => { let i = 0; while (i < RAD.length - 2 && h > RAD[i + 1][0]) i++; const a = RAD[Math.max(0, i - 1)][1], b = RAD[i][1], c = RAD[i + 1][1], d = RAD[Math.min(RAD.length - 1, i + 2)][1], t = (h - RAD[i][0]) / (RAD[i + 1][0] - RAD[i][0]); return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
// point of the tent wall at angle a (0 = front) and height h along the crooked middle line; k = radius factor, out = extra radius
const wall = (a, h, k = 1, out = 0) => {
  let sag = 0; const w = ((a % TAU) + TAU) % TAU; if (w > SIDE && w < TAU - SIDE) sag = 0.055 * Math.abs(Math.sin(((w - SIDE) % SIDE) / SIDE * Math.PI)) * (1 - sstep(1.5, 2.6, h));
  const r = rad(h) * k * (1 - sag) + out, x = Math.sin(a) * r, z = Math.cos(a) * r; if (h <= BY) return V3(x, h, z);
  const th = (h - BY) * BEND, along = x * DIR[0] + z * DIR[1], px = x - along * DIR[0], pz = z - along * DIR[1], cx = (1 - Math.cos(th)) / BEND + along * Math.cos(th);
  return V3(px + DIR[0] * cx, BY + Math.sin(th) / BEND - along * Math.sin(th), pz + DIR[1] * cx);
};
// true metres along the wall near (a0, h0), sideways and up the slope
const local = (a0, h0) => { const k = 0.1 / wall(a0, h0 + 0.05).distanceTo(wall(a0, h0 - 0.05)); return (x, y) => wall(a0 + x / rad(h0), h0 + (y - h0) * k); };
const arch = (s, g = 0) => { const t = Math.PI * (1 - s), c = Math.cos(t), k = 0.62; return [Math.sign(c) * Math.pow(Math.abs(c), k) * (AW + g), Math.pow(Math.max(0, Math.sin(t)), k) * (DOOR + g)]; };
const inside = (g) => { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.computeVertexNormals(); return g; };

// hand-woven felt with soft creases. 1 m
const felt = () => paint('spawner-felt', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#fbf7f2'; g.fillRect(0, 0, w, h); const R = rng(14); g.lineCap = 'round';
  for (let i = 0; i < 190; i++) { const x = R() * w, y = R() * h, d = i % 2 ? 1 : -1, l = 9 + R() * 9; g.strokeStyle = R() < 0.55 ? 'rgba(120,40,60,0.055)' : 'rgba(255,255,255,0.6)'; g.lineWidth = 4; for (const p of [-w, 0, w]) for (const q of [-h, 0, h]) { g.beginPath(); g.moveTo(x + p, y + q); g.lineTo(x + p + l * d, y + q + l); g.stroke(); } }
});

const CYC = 4;
function pose(g, t, opts = {}) {
  const N = (n) => g.getObjectByName(n), st = opts.state || 'waiting', c = (t / CYC) % 1, ph = t / CYC * TAU;
  // wave loop: snore, startled eyes, wide open yawn, little gulps while foes come out, shut
  const e = (c - 0.14) * CYC, over = e > 0 && c < 0.8 ? Math.exp(-e * 3.4) * Math.sin(e * 13) : 0;
  const k = st === 'open' ? 1 : st === 'wave' ? sstep(0.13, 0.2, c) * (1 - sstep(0.84, 0.93, c)) : 0;
  const eye = st === 'open' ? 1 : st === 'wave' ? sstep(0.05, 0.09, c) * (1 - sstep(0.88, 0.96, c)) : 0;
  const breath = Math.sin(ph * 2), gulp = k > 0.95 ? Math.max(0, Math.sin(ph * 4)) * 0.03 : 0, done = st === 'done';
  N('tent').scale.set(1 + breath * 0.008 * (1 - k) - over * 0.045 + gulp * 0.4, (done ? 0.93 : 1) + breath * 0.016 * (1 - k) + over * 0.09 - gulp, 1 + breath * 0.008 * (1 - k) - over * 0.045 + gulp * 0.4);
  N('curtainL').rotation.y = -OPEN * k - over * 0.04 * (k > 0.5 ? 1 : 0); N('curtainR').rotation.y = OPEN * k + over * 0.04 * (k > 0.5 ? 1 : 0);
  const blink = eye > 0.95 && (t % 2) > 1.88 ? 0.7 : 0; for (const s of ['L', 'R']) N('flap' + s).rotation.x = N('flap' + s).userData.rx - (eye * (1 - blink)) * 2.05 - (1 - eye) * 0.03 * (1 + breath);
  N('pupils').position.x = 0.035 * Math.sin(ph * 2) * eye; N('peepers').visible = k > 0.3; N('peepers').position.y = 0.05 * Math.sin(ph * 3);
  N('tongue').scale.set(1, 1, mix(0.8, 1, k) + 0.02 * breath * (1 - k));
  for (let i = 0; i < 3; i++) { const p = N('smoke' + i); if (!p) continue; const u = (t / CYC * (k ? 2 : 1) + i / 3) % 1, q = sstep(0, 0.35, u) * (1 - sstep(0.7, 1, u)); p.scale.setScalar(Math.max(0.001, q * (0.6 + 0.5 * u))); p.position.set(MOUTH.x + 0.1 + 0.22 * u + 0.05 * Math.sin(u * 8), MOUTH.y + 0.03 + 0.5 * u, MOUTH.z - 0.03 - 0.1 * u); }
}
const MOUTH = wall(0, TOPH, 0.001);

export default {
  id: 'md_spawner', label: 'Wave Spawner', family: 'Mode kit', size: [3.5, 3, 3.5],
  build(opts = {}) {
    const st = opts.state || 'waiting', done = st === 'done', m = new Model(), cloth = M(0xffffff, { tex: felt() }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03 }), glow = M(0xffffff, { kind: 'glow' });
    // trodden earth, so the tent sits in the ground
    m.add(loft([[0, 1.72, 1.72], [0.05, 1.67, 1.67], [0.085, 1.45, 1.45]], { seg: 28, rings: 3, capA: false, f: (u) => 1 + 0.025 * Math.sin(u * TAU * 5) + 0.02 * Math.sin(u * TAU * 3 + 1) }), cloth, { tone: 0xd99a5e, ao: false });
    const T = m.node('tent');
    // walls: seven sagging cloth panels and the face
    const fade = (x, y) => mix(0.98, 1.12, clamp(y / 2.4));
    for (let i = 0; i < 6; i++) { const a0 = SIDE * (1 + i); m.add(sheet(4, 10, (u, v) => wall(a0 + u * SIDE, v * TOPH, 1, v === 0 ? 0.03 : 0), { w: 1, h: 3 }), cloth, { in: T, tone: i % 2 ? RED : SALMON, shade: i % 2 ? fade : (x, y) => fade(x, y) * 1.12 }); }
    const cols = [[-SIDE, 0], ...Array.from({ length: 17 }, (_, i) => arch(i / 16)), [SIDE, 0]];
    m.add(sheet(18, 10, (u, v) => { const [a, y] = cols[Math.round(u * 18)], h = mix(y, TOPH, v), q = mix(a, u * 2 * SIDE - SIDE, sstep(0, 0.5, v)); return wall(q, h); }, { w: 2, h: 3 }), cloth, { in: T, tone: RED, shade: fade });
    // corded seams with fat hand stitches, and pegs
    for (let i = 0; i < 7; i++) { const a = SIDE * (1 + i); m.add(tube(Array.from({ length: 11 }, (_, j) => wall(a, 0.02 + j / 10 * (TOPH - 0.06), 1, 0.01)), (v) => mix(0.052, 0.03, v), undefined, { seg: 5, rings: 9 }), cloth, { in: T, tone: CREAM });
      if (i === 0 || i === 6 || i === 2 || i === 4) { const o = wall(a, 0.45, 1, 0.02), s = Math.sin(a), q = Math.cos(a); m.add(tube([o.toArray(), [s * 1.62, 0.26, q * 1.62], [s * 1.68, 0.2, q * 1.68]], 0.024, undefined, { seg: 5, rings: 4 }), cloth, { tone: CREAM, ao: false }); m.add(lathe([[0, 0], [0.05, 0], [0.06, 0.24], [0.085, 0.27], [0.07, 0.34], [0, 0.35]], { seg: 6, fillet: 0.02, steps: 1 }), toy, { p: [s * 1.68, 0.02, q * 1.68], r: [0.16 * q, 0, -0.16 * s], tone: HONEY }); } }
    // rolled opening of the tip
    m.add(tube(Array.from({ length: 10 }, (_, i) => wall(i / 10 * TAU, TOPH - 0.02, 1, 0.015)), 0.05, undefined, { closed: true, seg: 6, rings: 12 }), cloth, { in: T, tone: PLUM, shade: 1.2 });
    m.add(sheet(8, 1, (u, v) => wall(u * TAU, TOPH - 0.03, 0.05 + v * 0.95), { flip: true }), cloth, { in: T, tone: PLUMD, ao: false });
    // patches, sewn on
    const stitch = (S, x, y, rot) => m.add(drape(new THREE.BoxGeometry(0.125, 0.036, 0.03), S, { x, y, rot, lift: 0.036 }), cloth, { in: T, tone: 0xfff6e0, shade: 1.1, ao: false });
    for (const [a, h, w, q, rot, tone] of [[1.2, 1.05, 0.5, 0.46, 0.15, PLUM], [-1.18, 0.62, 0.46, 0.5, -0.12, HONEY], [2.75, 1.1, 0.56, 0.5, 0.2, RED], [-2.35, 0.9, 0.5, 0.52, -0.2, PLUM]]) {
      const S = local(a, h); m.add(patch(S, 0, h, w, q, { rot, n: 5 }), cloth, { in: T, tone, shade: 1.12 }); const c = Math.cos(rot), s = Math.sin(rot);
      for (const [x, y, r] of [[-w / 2, 0.1, 0], [-w / 2, -0.1, 0], [w / 2, 0.1, 0], [w / 2, -0.1, 0], [0.1, q / 2, 1], [-0.1, q / 2, 1], [0.1, -q / 2, 1], [-0.1, -q / 2, 1]]) stitch(S, x * c - y * s, h + x * s + y * c, rot + r * Math.PI / 2);
    }
    // a stubby tail pokes out under the back
    m.add(tube([[0, 0.3, -1.38], [0.05, 0.2, -1.6], [0.2, 0.22, -1.72], [0.33, 0.4, -1.7]], (v) => mix(0.13, 0.035, v * v), undefined, { seg: 7, rings: 7 }), cloth, { in: T, tone: PLUM, shade: 1.25 });
    // padded lip and the row of wave buttons along it
    m.add(tube(Array.from({ length: 21 }, (_, i) => { const [a, y] = arch(i / 20, 0.015); return wall(a, y, 1, 0.02); }), 0.1, 0.085, { seg: 7, rings: 26 }), cloth, { in: T, tone: PLUM, shade: 1.25 });
    for (let i = 0; i < 6; i++) { const [a, y] = arch(0.2 + i * 0.12, 0.01), q = seat(wall, a, y, 0.095), lit = i < (done ? 6 : opts.cleared ?? 2); m.add(ball(1, 8, 4, 0.08, 0.08, 0.045), lit ? glow : toy, { in: T, ...q, tone: lit ? 0xffe45a : 0xc9a3ee, ao: false }); }
    // the dark inside, a little lit from below
    m.add(inside(loft([[0.06, 1.12, 1.12], [0.8, 1.08, 1.08], [1.4, 0.86, 0.86], [1.78, 0.4, 0.4], [1.84, 0.1, 0.1]], { seg: 18, rings: 6, capA: false })), glow, { in: T, tone: 0xb04ff0, shade: (x, y, z) => mix(0.62, 0.2, sstep(0, 1.3, y)) * mix(1, 0.8, sstep(0.2, 1, z)), ao: false, shadow: false });
    m.add(sheet(8, 8, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1; return V3(x * Math.sqrt(1 - y * y / 2) * 1.44, 0.106, y * Math.sqrt(1 - x * x / 2) * 1.44); }, { flip: true }), glow, { in: T, tone: 0x7a38bc, shade: (x, y, z) => mix(0.45, 1, sstep(-0.9, 1.3, z)), ao: false, shadow: false });
    const pe = m.node('peepers', [0, 0, 0], T); for (const [x, y, z, r] of [[-0.42, 0.62, 0.1, 0.1], [0.36, 0.95, -0.1, 0.085], [0.12, 0.42, 0.25, 0.075]]) for (const s of [-1, 1]) m.add(ball(1, 8, 4, r, r * 1.25, r * 0.4), glow, { in: pe, p: [x + s * r * 1.2, y, z], r: [0, 0, s * 0.25], tone: 0xffe65a, ao: false, shadow: false }), m.add(ball(1, 6, 4, r * 0.36, r * 0.7, r * 0.2), glow, { in: pe, p: [x + s * r * 1.1, y - 0.01, z + r * 0.36], tone: C.ink, ao: false, shadow: false });
    for (const s of [-1, 1]) m.add(sheet(4, 5, (u, v) => wall(s * mix(0.6, 1.75, s > 0 ? u : 1 - u), 0.06 + v * 1.8, 1, -0.09), { flip: true }), glow, { in: T, tone: 0x3a1a66, ao: false, shadow: false }); // lining behind the drawn curtains
    // curtain mouth: each half turns about the middle of the tent and hides inside the wall
    const IN = -0.24, S = (x, y) => wall(x, y, 1, IN), smile = (a) => 0.74 + 0.34 * (a / AW) ** 2, gap = (a) => 0.33 * (1 - 0.45 * (a / AW) ** 2);
    for (const s of [-1, 1]) {
      const cu = m.node(s < 0 ? 'curtainL' : 'curtainR', [0, 0, 0], T), W = AW + 0.1, fold = (a) => 0.022 * Math.sin(a * 21);
      const span = (u) => (s < 0 ? -W + u * W : u * W); m.add(sheet(11, 7, (u, v) => { const a = span(u); return wall(a, 0.1 + v * 1.62, 1, IN + fold(a)); }, { w: 1, h: 1.6 }), cloth, { in: cu, tone: 0xa95ce8, shade: (x, y) => mix(1.2, 0.95, sstep(0.9, 1.7, y)), ao: false });
      m.add(sheet(9, 2, (u, v) => { const a = s < 0 ? -0.66 + u * 0.66 : u * 0.66; return wall(a, smile(a) + (v * 2 - 1) * (gap(a) + 0.02), 1, IN + 0.035); }), cloth, { in: cu, tone: 0x4a2183, ao: false });
      const tooth = (a, up, w, len) => { const q = smile(a) + (up ? -gap(a) - 0.03 : gap(a) + 0.03), d = up ? 1 : -1, T0 = [[-w, 0, 0.03], [w, 0, 0.03], [w * 0.28, len, 0.05], [-w * 0.28, len, 0.05]].map(([x, y, r]) => [x, y * d, r]); if (!up) T0.reverse(); m.add(drape(extrude(T0, 0.07, { bevel: 0.025, bseg: 1, steps: 1 }), (x, y) => S(a + x / 1.3, y), { y: q, lift: 0.07 }), cloth, { in: cu, tone: 0xfff4d8, shade: 1.12, ao: false }); };
      for (const a of [0.125, 0.355, 0.56]) tooth(s * a, false, a > 0.5 ? 0.105 : 0.135, a > 0.5 ? 0.3 : 0.44); for (const a of [0.24, 0.465]) tooth(s * a, true, 0.13, a > 0.4 ? 0.32 : 0.4);
      if (s > 0) tooth(0, true, 0.13, 0.4);
    }
    // eyes: two round windows of different size under cloth lids
    for (const [s, a, h, R] of [[-1, -0.42, 2.0, 0.235], [1, 0.4, 2.04, 0.195]]) {
      const Q = local(a, h), hk = Q(0, h + R + 0.04), top = { ...seat(Q, 0, h, 0), p: hk.addScaledVector(normalOf(Q, 0, h), 0.022).toArray() };
      m.add(drape(extrude(circlePts(R, 18), 0.05, { bevel: 0.015, bseg: 1 }), Q, { y: h }), glow, { in: T, tone: done ? 0x8d5fc4 : 0xffe04a, ao: false });
      m.add(tube(Array.from({ length: 14 }, (_, i) => { const q = i / 14 * TAU; return Q(Math.sin(q) * R, h + Math.cos(q) * R).addScaledVector(normalOf(Q, 0, h), 0.02); }), 0.045, undefined, { closed: true, seg: 5, rings: 16 }), cloth, { in: T, tone: CREAM });
      const f = m.node(s < 0 ? 'flapL' : 'flapR', top.p, T, top.r); f.rotation.order = 'YXZ'; f.userData.rx = top.r[0]; const D = R * 2 + 0.05;
      m.add(extrude(circlePts(R + 0.045, 16, 0, -D / 2, D / 2), 0.05, { bevel: 0.018, bseg: 1 }), cloth, { in: f, p: [0, 0, 0.03], tone: PLUM, shade: 1.3, ao: false });
      m.add(tube([[-R * 0.62, -D * 0.5, 0.06], [-R * 0.3, -D * 0.64, 0.066], [R * 0.3, -D * 0.64, 0.066], [R * 0.62, -D * 0.5, 0.06]], 0.024, 0.014, { seg: 5, rings: 8, up: V3(0, 0, 1) }), cloth, { in: f, tone: 0xfff4d8, shade: 1.1, ao: false });
      for (const x of [-0.45, 0, 0.45]) m.add(tube([[x * R, -D * (0.63 - Math.abs(x) * 0.08), 0.062], [x * R * 1.5, -D * (0.76 - Math.abs(x) * 0.08), 0.062]], 0.018, 0.012, { seg: 5, rings: 1, up: V3(0, 0, 1) }), cloth, { in: f, tone: 0xfff4d8, shade: 1.1, ao: false });
    }
    const pu = m.node('pupils', [0, 0, 0], T); for (const [a, h, R] of [[-0.42, 2.0, 0.235], [0.4, 2.04, 0.195]]) m.add(drape(extrude(circlePts(R * 0.42, 12, 0, 0, R * 0.66), 0.03, { bevel: 0.01, bseg: 1 }), local(a, h), { x: a < 0 ? 0.03 : -0.03, y: h - 0.02, lift: 0.032 }), toy, { in: pu, tone: C.ink, ao: false });
    // tongue doormat
    const to = m.node('tongue', [0, 0, 1.2]), tl = (z) => 0.36 * Math.sqrt(Math.max(0, 1 - Math.pow(clamp((z - 0.2) / 0.4), 3)));
    m.add(sheet(8, 9, (u, v) => { const z = Math.sin(v * Math.PI / 2) * 0.6, x = u * 2 - 1; return V3(x * tl(z), 0.1 + 0.05 * (1 - Math.pow(Math.abs(x), 3)) * Math.min(1, tl(z) * 5) - 0.08 * sstep(0.25, 0.6, z) * (Math.abs(x) > 0.99 ? 1.2 : 0.7) - (Math.abs(x) > 0.99 ? 0.06 : 0) - 0.022 * Math.exp(-((x * 5) ** 2)), z); }, { flip: true }), toy, { in: to, tone: 0xff86b4, shade: 1.12, ao: false });
    // smoke, or a white hanky once every wave is beaten
    if (!done) for (let i = 0; i < 3; i++) m.add(lump(0.25, { seed: i + 3, amp: 0.2, f: 3, detail: 2 }), M(0xc08cff, { emissive: 0x7a3fd0, glow: 0.35 }), { in: m.node('smoke' + i, [0, 0, 0]), ao: false, shadow: false });
    else { m.add(tube([[MOUTH.x - 0.12, MOUTH.y - 0.1, MOUTH.z], [MOUTH.x + 0.05, MOUTH.y + 0.02, MOUTH.z], [MOUTH.x + 0.12, MOUTH.y + 0.5, MOUTH.z]], 0.03, undefined, { seg: 6, rings: 5 }), toy, { in: T, tone: HONEY }); m.add(sheet(8, 4, (u, v) => V3(MOUTH.x + 0.1 - u * 0.64, MOUTH.y + 0.1 + v * 0.44 - u * 0.05, MOUTH.z + 0.05 * Math.sin(u * 7) * u), { w: 0.5, h: 0.4, flip: true }), M(0xffffff, { side: THREE.DoubleSide, emissive: 0x8f8a9a, glow: 1 }), { in: T, tone: 0xfffaf0, shade: 1.1, ao: false }); }
    const g = m.done(); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Snoring (waiting)', opts: {} }, { label: 'A wave comes (loop)', opts: { state: 'wave' } }, { label: 'Wide open', opts: { state: 'open' } }, { label: 'All waves beaten', opts: { state: 'done' } }],
  hitbox: (o = {}) => [
    ...[72, 126, 180, 234, 288].map((d) => { const a = d * Math.PI / 180; return { type: 'box', size: [1.38, 1.7, 0.4], pos: [Math.sin(a) * 1.2, 0, Math.cos(a) * 1.2], rot: [0, a, 0], note: 'cloth wall' }; }),
    { type: 'cylinder', size: [0.92, 0.6], pos: [0, 1.7, 0], note: 'roof, solid from below too' },
    { type: 'cylinder', size: [0.42, 0.65], pos: [0.3, 2.3, -0.1], note: 'crooked tip' },
    ...(o.state === 'open' || o.state === 'wave' ? [] : [{ type: 'box', size: [1.8, 1.7, 0.3], pos: [0, 0, 1.12], note: 'curtain, solid only while shut' }]),
  ],
  notes: 'A crooked patchwork tent that is really a sleeping beastie. It snores purple smoke through its bent tip with its toothy curtain sewn shut. When a wave comes the window eyes pop open, the curtain mouth sweeps aside, foes blink in the dark and march out over the tongue doormat. One button on the lip lights up for every wave you beat, and at the end it waves a white hanky. The walls are solid; the doorway is solid only while the curtain is shut.',
};
