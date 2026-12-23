// Checkpoint: a sleepy wooden peg doll in a long striped nightcap. Touch it and it wakes up: the eyes open and the limp cap
// fills with wind and flies like a flag. The cap is one skinned mesh; its bones are the named nodes cap0..cap7.
import { Model, THREE, mats, M, C, V3, TAU, warp, loft, lathe, tube, ring, ball, lump, skinGrid, extrude, starPts, paint, mix, clamp, sstep, rng } from '../worldkit.js';

const BONES = 8, LEN = 1.58, D = LEN / BONES, BANDS = 6;
const HEAD_Y = 1.02, CAP_Y = 0.5; // neck pivot above the ground; cap opening above the neck
const LOOK = {
  on: { capA: 0xff3f36, capB: 0xfff3d8, cuff: 0xffd02c, pom: 0xffd02c, base: 0xffd02c, coat: 0x12bfae, coat2: 0xfff3d8, star: 0xffd02c },
  idle: { capA: 0x8f9cc4, capB: 0xdfe2ee, cuff: 0xc3c9e0, pom: 0xdfe2ee, base: 0xc3c9e0, coat: 0x8595bd, coat2: 0xdfe2ee, star: 0xdfe2ee },
};
// lean of each bone away from straight up, in degrees
const FLY = [0, 8, 34, 70, 98, 102, 76, 44], HANG = [6, 38, 92, 142, 172, 184, 182, 178];

// chunky knitting: rows of fat V stitches, white based. 0.25 m
const knit = () => paint('checkpoint-knit', 128, 128, 0.25, (g, w, h) => {
  g.fillStyle = '#efe4e2'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let x = 0; x < 4; x++) for (let y = -1; y < 5; y++) for (const s of [-1, 1]) {
    const cx = x * 32 + 16, cy = y * 32 + 16;
    g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.beginPath(); g.moveTo(cx + s * 9, cy - 9); g.lineTo(cx + s * 4, cy + 9); g.stroke();
  }
});

// very quiet turned grain for the face: a few broad soft bands. 1 m
const pegwood = () => paint('checkpoint-peg', 128, 128, 1, (g, w, h) => {
  g.fillStyle = '#fffaf2'; g.fillRect(0, 0, w, h); const R = rng(8);
  for (let i = 0; i < 9; i++) { const y = (i + 0.5) * h / 9, a = R() * 6; g.strokeStyle = `rgba(196,120,60,${0.1 + R() * 0.1})`; g.lineWidth = 3 + R() * 4; g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, y + Math.sin(x / w * TAU + a) * 3); g.stroke(); }
});

function paintBands(g, at) { // one flat colour per triangle, so stripes have clean edges
  const o = g.toNonIndexed(), p = o.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) { k.set(at((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3)).multiplyScalar(1.12); for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); }
  o.setAttribute('color', new THREE.BufferAttribute(c, 3)); return o;
}

function pose(group, t, opts) {
  const on = opts.state !== 'idle', k = clamp(opts.rise ?? (on ? 1 : 0)), N = (n) => group.getObjectByName(n);
  let prev = 0, prevY = 0;
  for (let i = 0; i < BONES; i++) {
    const b = N('cap' + i), f = i / (BONES - 1); if (!b) return;
    const wave = Math.sin(t * TAU * 0.8 - i * 0.95) * (3 + 15 * f) * sstep(0, 0.3, f), sway = Math.sin(t * TAU * 0.25 - i * 0.35) * 3.5 * f;
    const a = mix(HANG[i] + sway, FLY[i] + wave, k), y = mix(Math.sin(t * TAU * 0.25 + 1) * 3 * f, Math.sin(t * TAU * 0.8 - i * 0.8 + 1) * 11 * f, k);
    b.rotation.set((y - prevY) * Math.PI / 180, 0, -(a - prev) * Math.PI / 180); prev = a; prevY = y;
  }
  const breath = Math.sin(t * TAU * 0.25), hop = Math.sin(t * TAU * 0.8);
  const body = N('body'), head = N('head'), eyes = N('eyes');
  body.scale.set(1 - 0.012 * breath, 1 + mix(0.016 * breath, 0.02 * hop, k), 1 - 0.012 * breath); body.rotation.z = mix(0, 0.025 * Math.sin(t * TAU * 0.4), k);
  head.rotation.set(mix(0.14 + 0.035 * breath, -0.05, k), 0, mix(-0.1, 0.05 * Math.sin(t * TAU * 0.4 + 0.6), k));
  if (on && eyes) { const q = (t % 2.5) - 2.3; eyes.scale.y = q > 0 ? Math.max(0.1, Math.abs(1 - q * 10)) : 1; }
}

export default {
  id: 'checkpoint', label: 'Checkpoint', family: 'Level flow', size: [1, 2.6, 1],
  build(opts = {}) {
    const state = opts.state === 'idle' ? 'idle' : 'on', on = state === 'on', L = LOOK[state];
    const m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.02 }), wool = M(0xffffff, { tex: knit() }), wood = M(0xffd596, { tex: pegwood() }), ink = M(0xffffff);
    // flower-shaped foot
    const petals = (u) => 1 - 0.13 * (1 - Math.abs(Math.cos(u * TAU * 4)));
    m.add(loft([[0, 0.48, 0.48], [0.035, 0.52, 0.52], [0.1, 0.51, 0.51], [0.15, 0.45, 0.45], [0.165, 0.3, 0.3]], { seg: 48, rings: 7, capA: false, f: petals }), toy, { tone: L.base, shade: 1.2 });
    // turned skittle body
    const body = m.node('body', [0, 0.13, 0]);
    m.add(lathe([[0.37, 0], [0.385, 0.05], [0.36, 0.12], [0.32, 0.13]], { seg: 24, fillet: 0.03 }), toy, { in: body, tone: L.coat2 });
    m.add(lathe([[0.33, 0.1], [0.355, 0.27, 0.12], [0.28, 0.56, 0.2], [0.19, 0.79, 0.1], [0.17, 0.95]], { seg: 24, steps: 4 }), toy, { in: body, tone: L.coat, shade: 1.12 });
    m.add(ring(0.81, 0.205, 0.205, 0.06, 0.055, { seg: 8, rings: 20 }), toy, { in: body, tone: L.coat2 });
    m.add(extrude(starPts(0.14, 0.078), 0.1, { bevel: 0.025, round: 0.03 }), toy, { in: body, tone: L.star, shade: 1.25, p: [0, 0.42, 0.296], r: [-0.27, 0, 0] });
    // head and face
    const head = m.node('head', [0, HEAD_Y - 0.13, 0], body), R = [0.45, 0.4, 0.425], hy = 0.33;
    const skull = warp(ball(1, 24, 14, ...R), (v) => { if (v.y > 0.2) { const k = 1 - 1.6 * (v.y - 0.2); v.x *= k; v.z *= k; v.y = 0.2 + (v.y - 0.2) * 0.35; } }, -1); // flat crown, hidden in the cap
    m.add(skull, wood, { in: head, p: [0, hy, 0], ao: false, shade: (x, y) => 1.24 * mix(0.76, 1, sstep(-0.42, -0.2, y)) * mix(1, 0.8, sstep(0.05, 0.14, y)) });
    const on_ = (x, y, out = 0) => { const z = Math.sqrt(Math.max(0, 1 - (x / R[0]) ** 2 - ((y - hy) / R[1]) ** 2)) * R[2]; return [x, y, z + out]; };
    const stroke = (pts, w) => tube(pts.map(([x, y]) => on_(x, y, 0.004)), w, w, { seg: 6, rings: 8, up: V3(0, 0, 1) });
    for (const s of [-1, 1]) m.add(ball(1, 12, 8, 0.075, 0.052, 0.022), toy, { in: head, tone: 0xff8f86, ao: false, p: on_(s * 0.265, 0.195, -0.004), r: [0.2, s * 0.65, 0] });
    m.add(ball(0.066, 12, 8, 1.15, 0.9, 1), toy, { in: head, tone: 0xff6a3c, ao: false, p: on_(0, 0.235, 0.025) });
    if (on) {
      const eyes = m.node('eyes', [0, 0.315, 0], head);
      for (const s of [-1, 1]) { const p = on_(s * 0.15, 0.315, -0.004); p[1] = 0; m.add(ball(1, 14, 10, 0.056, 0.084, 0.024), ink, { in: eyes, tone: C.ink, p, r: [0, s * 0.33, 0], ao: false }); m.add(ball(0.024, 8, 6), ink, { in: eyes, p: [p[0] + 0.016, 0.034, p[2] + 0.02], ao: false }); }
      m.add(stroke([[-0.11, 0.155], [-0.06, 0.112], [0, 0.098], [0.06, 0.112], [0.11, 0.155]], 0.021), toy, { in: head, tone: C.ink });
    } else {
      for (const s of [-1, 1]) m.add(stroke([[s * 0.085, 0.325], [s * 0.115, 0.29], [s * 0.155, 0.278], [s * 0.195, 0.29], [s * 0.225, 0.325]], 0.022), toy, { in: head, tone: C.ink });
      m.add(ball(1, 10, 8, 0.036, 0.042, 0.018), toy, { in: head, tone: C.ink, ao: false, p: on_(0, 0.125, 0) });
    }
    // the nightcap, modelled standing straight up, then bent by its bones
    const cap = m.node('cap', [0, CAP_Y, 0], head);
    const wx = on ? 1 : 0.86, rad = (y) => { const v = clamp(y / LEN); return mix(0.43, 0.095, Math.pow(v, 0.8)) + 0.05 * Math.sin(v * Math.PI) * (on ? 1 : 0.3); };
    const sock = skinGrid(18, BANDS * 4, (u, v) => { const y = v * LEN, a = u * TAU, puff = 0.018 * Math.sin(((v * BANDS) % 1) * Math.PI), r = rad(y) + puff, f = mix(1, wx, sstep(0.1, 0.4, v)); return V3(-Math.sin(a) * r * f, y, -Math.cos(a) * r); });
    m.add(paintBands(sock, (y) => (Math.floor(y / LEN * BANDS) % 2 ? L.capB : L.capA)), wool, { in: cap });
    m.add(ring(0, 0.42, 0.4, 0.08, 0.092, { seg: 8, rings: 26 }), wool, { in: cap, tone: L.cuff, shade: 1.25 });
    m.add(lump(0.21, { amp: 0.06, f: 9, seed: 4, detail: 4 }), wool, { in: cap, ao: false, tone: L.pom, shade: (x, y) => 1.22 + y * 0.5, p: [0, LEN + 0.1, 0] });
    const g = m.done(); const cloth = skin(g, cap); pose(g, 0.6, { state }); g.updateMatrixWorld(true); cloth.computeBoundingBox(); cloth.geometry.boundingBox = cloth.boundingBox.clone(); return g;
  },
  animate: pose,
  variants: [{ label: 'Reached (awake)', opts: { state: 'on' } }, { label: 'Not reached (asleep)', opts: { state: 'idle' } }],
  hitbox: [
    { type: 'cylinder', size: [0.5, 0.15], pos: [0, 0, 0], note: 'flower foot, low enough to step on' },
    { type: 'cylinder', size: [0.38, 1.1], pos: [0, 0, 0], note: 'solid body' },
    { type: 'sphere', size: [0.5], pos: [0, 1.42, 0], note: 'solid head' },
    { type: 'cylinder', size: [0.85, 2.4], pos: [0, 0, 0], sensor: true, note: 'touch zone: wakes the doll and saves the spot' },
  ],
  notes: 'A sleepy wooden peg doll in a long striped nightcap. Until you reach it, it dozes in faded blue with the cap hanging limp. Touch it and it wakes up, turns bright, and the cap fills with wind and flies like a flag with a bobble on the end. The doll and its foot are solid, the cap is soft and you pass through it.',
};

// Swap the finished cap mesh for a skinned one that follows a chain of named nodes.
function skin(root, cap) {
  const src = cap.children.find((c) => c.isMesh), geo = src.geometry, p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4), bones = [];
  for (let i = 0; i < p.count; i++) { const f = clamp(p.getY(i) / D - 0.5, 0, BONES - 1), a = Math.min(BONES - 2, Math.floor(f)), w = f - a; si[i * 4] = a; si[i * 4 + 1] = a + 1; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  for (let i = 0; i < BONES; i++) { const b = new THREE.Bone(); b.name = 'cap' + i; b.userData.node = true; b.position.y = i ? D : 0; (bones[i - 1] || cap).add(b); bones.push(b); }
  const s = new THREE.SkinnedMesh(geo, src.material); s.name = 'capCloth'; s.castShadow = s.receiveShadow = true; s.frustumCulled = false;
  cap.remove(src); cap.add(s); root.updateMatrixWorld(true); s.bind(new THREE.Skeleton(bones)); return s;
}
