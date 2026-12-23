// Launch Cannon: a circus cannon. Tub base (still) > turntable (yaw) > barrel (pitch, at the trunnions) > shell (recoil, squash) > fuse > spark.
// Barrel space: +Y is the bore, -Z is the top side. Pitch 45 means barrel.rotation.x = 45 degrees and the shot leaves towards +Z, as in the old part.
import { Model, mats, M, C, V3, TAU, THREE, lathe, extrude, rbox, tube, roundPath, starPts, heartPts, metreUV, smooth, clamp, sstep, turnUV } from '../worldkit.js';

const PIVOT_Y = 1.45, DEG = Math.PI / 180, DECK = 0.46;
const CREAM = 0xfff4d6;
const COLORS = {
  red: { main: 0xf23a34, deep: 0xc9252f, star: 0xf23a34 },
  blue: { main: 0x2f86f2, deep: 0x2462cc, star: 0x2f86f2 },
};
const pitchOf = (o = {}) => clamp(o.pitch ?? 45, 5, 85) * DEG;

// ---- barrel outline: [radius, distance along the bore from the trunnions]
const SIDE = [[0.02, -0.76], [0.3, -0.72], [0.6, -0.55], [0.765, -0.27], [0.81, 0.02], [0.765, 0.34], [0.635, 0.72], [0.545, 1.08], [0.545, 1.32], [0.62, 1.55], [0.72, 1.7]];
const curve = new THREE.CatmullRomCurve3(SIDE.map(([r, y]) => V3(r, y, 0)), false, 'centripetal');
const OUT = curve.getPoints(13).map((p) => [Math.max(0, p.x), p.y]);
const radiusAt = (y) => { for (let i = 1; i < OUT.length; i++) if (y <= OUT[i][1]) { const a = OUT[i - 1], b = OUT[i], t = (y - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * t; } return OUT[OUT.length - 1][0]; };

// Raised band that hugs the barrel between y - w and y + w.
const band = (y, w, t, seg = 28, fillet = 0.035) => lathe([[radiusAt(y - w) - 0.03, y - w], [radiusAt(y - w) + t, y - w], [radiusAt(y + w) + t, y + w], [radiusAt(y + w) - 0.03, y + w]], { seg, fillet, steps: 1, cos: 0.2 });

// Puffy applique: an outline pillowed `h` high, laid on any surface by map(x, y, height) -> Vector3.
function applique(outline, h, map, { round = 0.03, steps = 1 } = {}) {
  const O = roundPath(outline, round, steps), n = O.length, pos = [], uv = [], R = [[0, h], [0.78, h * 0.92], [1, h * 0.25], [1, -0.03]];
  const at = (i, j) => { const [k, z] = R[j], p = O[i % n]; return [map(p[0] * k, p[1] * k, z), p[0] * k, p[1] * k]; };
  const tri = (...l) => { for (const [v, x, y] of l) { pos.push(v.x, v.y, v.z); uv.push(x, y); } };
  for (let i = 0; i < n; i++) for (let j = 0; j < R.length - 1; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); if (j) tri(a, c, b); tri(b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.4);
}
// ...on the barrel at angle a (0 = top side), centred y0 along the bore; the outline's +Y points at the muzzle
const onBarrel = (a, y0) => (x, y, z) => { const r = radiusAt(y0 + y), q = Math.PI + a + x / radiusAt(y0); return V3(Math.sin(q) * (r + z), y0 + y, Math.cos(q) * (r + z)); };

// Little burst: a ball whose twelve corners are pulled out into orange tips.
function sparkGeo(r) {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, c = [], v = V3(), core = new THREE.IcosahedronGeometry(1, 0).attributes.position, hot = new THREE.Color(0xfff07a), tip = new THREE.Color(0xff8a1c), q = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let is = false; for (let j = 0; j < core.count; j++) if (q.fromBufferAttribute(core, j).normalize().dot(v) > r * 0.999) is = true; if (is) p.setXYZ(i, v.x * 1.9, v.y * 1.9, v.z * 1.9); c.push(...(is ? tip : hot).toArray()); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}

export default {
  id: 'cannon', label: 'Launch Cannon', family: 'Contraptions', size: [2.6, 3.5, 2.6],
  build(opts = {}) {
    const K = COLORS[opts.color] || COLORS.red, m = new Model(), enamel = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.025 }), brass = mats.gold(), wood = mats.wood(0xffc06c);
    const paint = (geo, tone, o = {}) => m.add(geo, enamel, { tone, ...o });

    // ---- circus tub: stands still
    const tubR = (y) => 1.3 - (y - 0.06) * 0.3;
    paint(lathe([[1.0, 0.06], [tubR(0.06), 0.06], [tubR(0.36), 0.36], [1.0, 0.36]], { seg: 32, fillet: 0.04, steps: 1 }), K.deep);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; paint(applique([[0.29, 0.1], [-0.29, 0.1], [0, -0.13]], 0.022, (x, y, z) => { const r = tubR(0.225 + y) + z; return V3(Math.sin(a + x / 1.26) * r, 0.225 + y, Math.cos(a + x / 1.26) * r); }, { round: 0.045 }), CREAM); }
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; paint(lathe([[0.13, 0], [0.19, 0.07], [0.15, 0.15], [0, 0.18]], { seg: 10, fillet: 0.05, steps: 1, cos: 0 }), C.gold, { p: [Math.sin(a) * 1.17, 0, Math.cos(a) * 1.17] }); }

    // ---- turntable: deck, cradle, trunnion caps
    const tt = m.node('turntable', [0, 0.36, 0]), Y = -0.36;
    m.add(metreUV(lathe([[1.13, 0.4], [1.13, DECK], [0, DECK]], { seg: 32, fillet: 0 })), wood, { in: tt, p: [0, Y, 0], tone: 0xe8c39a });
    m.add(lathe([[1.1, 0.34], [1.27, 0.34], [1.27, 0.475], [1.1, 0.475], [1.1, 0.44]], { seg: 32, fillet: 0.05, steps: 1, cos: 0.1 }), brass, { in: tt, p: [0, Y, 0] });
    // carved cheeks: rolled feet, a waist, a round head that carries the trunnion, and a heart cut right through
    const cheek = [[-0.6, 0, 0.05], [0.6, 0, 0.05], [0.66, 0.16, 0.1], [0.46, 0.27, 0.08], [0.33, 0.52, 0.2], [0.4, 0.86, 0.14], [0.36, 1.18, 0.16], [0.2, 1.36, 0.16], [-0.2, 1.36, 0.16], [-0.36, 1.18, 0.16], [-0.4, 0.86, 0.14], [-0.33, 0.52, 0.2], [-0.46, 0.27, 0.08], [-0.66, 0.16, 0.1]];
    const heart = heartPts(0.36, 16);
    for (const s of [-1, 1]) {
      m.add(extrude(cheek, 0.2, { bevel: 0.045, steps: 2, bseg: 1 }), wood, { in: tt, p: [s * 0.95, Y + DECK - 0.01, 0], r: [0, Math.PI / 2, 0] });
      paint(applique(heart, 0.04, (x, y, z) => V3(s * (1.05 + z), Y + DECK + 0.4 + y, -s * x), { round: 0 }), K.star, { in: tt });
      const cap = [s * 1.02, PIVOT_Y + Y, 0], r = [0, 0, -s * Math.PI / 2];
      m.add(lathe([[0.33, 0], [0.33, 0.1], [0.25, 0.14], [0.23, 0.09], [0, 0.09]], { seg: 22, fillet: 0.03, steps: 1 }), brass, { in: tt, p: cap, r });
      paint(applique(starPts(0.2, 0.108), 0.05, (x, y, z) => V3(s * (0.09 + z), y, -s * x)), K.star, { in: tt, p: cap });
    }
    for (const z of [-0.52, 0.52]) m.add(turnUV(rbox(1.76, 0.13, 0.17, 0.045)), wood, { in: tt, p: [0, Y + DECK - 0.01, z], tone: 0xe8c39a });

    // ---- barrel
    const barrel = m.node('barrel', [0, PIVOT_Y + Y, 0], tt, [Math.PI / 2 - pitchOf(opts), 0, 0]), sh = m.node('shell', [0, 0, 0], barrel), B = { in: sh };
    paint(lathe(OUT, { seg: 28, fillet: 0, cos: 0.2 }), K.main, B);
    paint(band(0.72, 0.29, 0.018, 28, 0), CREAM, B); // cream sash with stars
    for (let i = 0; i < 7; i++) paint(applique(starPts(0.185, 0.1), 0.045, onBarrel(i / 7 * TAU, 0.72)), K.star, B);
    m.add(band(0.42, 0.065, 0.055), brass, B); m.add(band(1.03, 0.06, 0.06), brass, B); m.add(band(-0.42, 0.06, 0.045), brass, B);
    m.add(lathe([[0.5, 1.5], [0.68, 1.6], [0.84, 1.66], [0.84, 1.86], [0.52, 1.86], [0.5, 1.6]], { seg: 28, fillet: 0.1, steps: 2, cos: 0 }), brass, B); // rolled lip
    const bore = lathe([[0.512, 1.65], [0.47, 1.1], [0, 0.95]], { seg: 24, fillet: 0 }), bn = bore.attributes.normal; for (let i = 0; i < bn.count; i++) bn.setXYZ(i, 0, -1, 0); // turned from the light: a deep dark hole without a shine
    paint(bore, C.navy, { ...B, ao: false, shade: (x, y) => 0.3 + 0.75 * sstep(1.05, 1.68, y) });
    m.add(lathe([[0, -0.96], [0.13, -0.95], [0.21, -0.85], [0.12, -0.75], [0.27, -0.735], [0.31, -0.66]], { seg: 12, fillet: 0.06, steps: 2, cos: 0 }), brass, B); // cascabel knob
    m.add(lathe([[0.17, 0], [0.17, 1.98]], { seg: 12, fillet: 0 }), brass, { ...B, p: [-0.99, 0, 0], r: [0, 0, -Math.PI / 2] }); // trunnion pin

    // ---- fuse: node +Y points out of the top of the breech
    const vy = -0.2, vr = radiusAt(vy); m.add(lathe([[0.15, -0.05], [0.13, 0.06], [0.07, 0.08], [0.05, 0.03]], { seg: 14, fillet: 0.03, steps: 2 }), brass, { ...B, p: [0, vy, -vr], r: [-Math.PI / 2, 0, 0] });
    const fuse = m.node('fuse', [0, vy, -vr], sh, [-Math.PI / 2, 0, 0]);
    const P = [[0, -0.02, 0], [0, 0.12, 0]]; for (let i = 0; i <= 9; i++) { const a = -0.5 + i / 9 * 6.6, q = -0.1 + i * 0.025; P.push([Math.sin(a) * 0.13 + q * 0.7, 0.4 - Math.cos(a) * 0.17, Math.sin(a) * 0.13 - q * 0.7]); } // one loop, like a cursive e
    const end = P[P.length - 1]; P.push([end[0] + 0.16, end[1] + 0.12, end[2] + 0.12], [end[0] + 0.18, end[1] + 0.28, end[2] + 0.14]);
    m.add(tube(P, 0.055, 0.055, { seg: 6, rings: 27 }), mats.rope(0xffe9c0), { in: fuse });
    const spark = m.node('spark', [end[0] + 0.18, end[1] + 0.33, end[2] + 0.14], fuse);
    m.add(sparkGeo(0.1), mats.glow(0xffffff), { in: spark, ao: false });
    return m.done();
  },
  animate(g, t, opts = {}) {
    const n = (k) => g.getObjectByName(k), T = 7, u = ((t % T) + T) % T, shell = n('shell'), base = Math.PI / 2 - pitchOf(opts);
    const aim = u < 4 ? Math.sin(u / 4 * TAU) * (0.5 - 0.5 * Math.cos(u / 4 * TAU * 2)) ** 0.5 : 0; // left, right, back to centre
    n('turntable').rotation.y = aim * 0.55;
    const k = sstep(4.1, 5.1, u) * (u < 5.1 ? 1 : 0), f = u - 5.1; // charge, then time since the shot
    let y = 0, wide = 1 + k * 0.13, long = 1 - k * 0.15, x = Math.sin(t * 70) * 0.018 * k, kick = 0;
    if (f >= 0) { const e = Math.exp(-f * 4.2) * (1 - sstep(1.4, 1.9, f)), w = Math.cos(f * 17); y = -0.2 * Math.exp(-f * 3.4) * sstep(0, 0.07, f) * (1 - sstep(1.4, 1.9, f)); long = 1 + 0.2 * e * w; wide = 1 - 0.1 * e * w; kick = e * Math.sin(f * 11) * 0.09; }
    y = Math.max(y, 0.97 * long - (PIVOT_Y - DECK) / Math.sin(pitchOf(opts))); // the knob never hits the deck
    shell.position.set(x, y, 0); shell.scale.set(Math.min(wide, 1.03), long, wide); // no wider than the cradle allows
    n('barrel').rotation.x = base - kick;
    n('fuse').rotation.set(-Math.PI / 2 + Math.sin(t * 3.1) * 0.06 + kick * 2, 0, Math.sin(t * 2.3) * 0.08);
    n('spark').scale.setScalar(Math.max(0.001, f >= 0 ? sstep(1.2, 1.8, f) : 1 + 0.16 * Math.sin(t * 19) + k * 0.7));
  },
  variants: [
    { label: 'Red', opts: { color: 'red' } }, { label: 'Blue', opts: { color: 'blue' } },
    { label: 'Aimed low', opts: { color: 'red', pitch: 10 } }, { label: 'Aimed high', opts: { color: 'blue', pitch: 80 } },
  ],
  hitbox: (opts = {}) => {
    const p = pitchOf(opts);
    return [
      { type: 'cylinder', size: [1.3, DECK], pos: [0, 0, 0], note: 'solid base, stand on it' },
      { type: 'box', size: [0.32, 1.36, 0.8], pos: [-1, DECK, 0], note: 'cradle side' }, { type: 'box', size: [0.32, 1.36, 0.8], pos: [1, DECK, 0], note: 'cradle side' },
      { type: 'sphere', size: [0.81], pos: [0, PIVOT_Y, 0], note: 'belly' },
      { type: 'cylinder', size: [0.74, 1.6], pos: [0, PIVOT_Y + 0.26 * Math.sin(p), 0.26 * Math.cos(p)], rot: [Math.PI / 2 - p, 0, 0], note: 'barrel, follows the aim' },
    ];
  },
  notes: 'A circus cannon: a big bellied enamel barrel with a rolled brass mouth wide enough for Pip, on a carved cradle with heart badges and a tub with bunting. The turntable turns, the barrel tips at the brass star caps, and it squashes, kicks back and stretches when it fires; the fuse and its spark wiggle. The base, cradle and barrel are solid; hop in to be launched the way the mouth points.',
};
