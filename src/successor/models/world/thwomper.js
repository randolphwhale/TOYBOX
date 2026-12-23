// Crusher Block: "the Postmaster", a bossy old rubber stamp. Cobalt enamel body, fat red rubber foot, brass trim, cream whiskers.
// The sole is a real stamp: a flattened face (x x and a wobbly mouth), which is also the seal on the back.
//
// Nodes for the game (all inside `body`, the node to shake, drop and squash):
//   lids            both upper eyelids; rotation.x: -0.9 wide open, 0 half shut, 1.15 shut
//   pupilL, pupilR  rotation.x looks down (+) or up (-), rotation.y looks left / right
//   dizzyL, dizzyR  spiral eyes, shown instead of the pupils while stunned; spin rotation.z
//   browL, browR, tacheL, tacheR   rotation.z and position; mouth: scale; rings: rotation.x swings the side handles
// setFace(group, 'idle' | 'angry' | 'stunned', t) poses all of it at once. mixFace(group, a, b, k, t) blends two moods.
import { Model, M, C, V3, TAU, THREE, skinGrid, tube, ball, cyl, lathe, extrude, circlePts, smooth, tint, clamp, mix, sstep } from '../worldkit.js';

const BLUE = 0x3f6df0, BLUE_LT = 0x6f9bff, BLUE_DK = 0x2b48bd, RUBBER = 0xf2453c, RUBBER_DK = 0xb3263a, CREAM = 0xfff1d2, ROSE = 0xff8f8a;
const EYE = { x: 0.345, y: 1.43, r: 0.3 };
// body side profile: [y, half width]
const BODY = [[0.6, 1.1], [0.72, 1.072], [0.9, 1.045], [1.12, 1.03], [1.36, 1.032], [1.6, 1.048], [1.84, 1.078], [2.04, 1.11]];
const radiusAt = (y) => { let i = 0; while (i < BODY.length - 2 && y > BODY[i + 1][0]) i++; const a = BODY[i], b = BODY[i + 1]; return mix(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0]))); };
const faceZ = (x, y) => { const r = radiusAt(y); return r * Math.pow(1 - Math.pow(Math.min(0.99, Math.abs(x) / r), 4.8), 1 / 4.8); };
// the paint texture is 2 m wide: an even number of metres round makes it close without a seam at the back
const evenU = (g, seg, rows) => { const u = g.attributes.uv, n = (seg + 1) * rows, per = u.getX(seg), k = 2 * Math.max(1, Math.round(per / 2)) / per; for (let i = 0; i < n; i++) u.setX(i, u.getX(i) * k); return g; };
// squarish slab through [y, radius] rows; points crowd into the corners so they stay round with few triangles
const slab = (rows, { seg = 28, e = 4.8, capA = true, capB = true } = {}) => evenU(skinGrid(seg, rows.length - 1, (u, v) => {
  const [y, r] = rows[Math.round(v * (rows.length - 1))], a = u * TAU, b = a + 0.16 * Math.sin(4 * a), x = -Math.sin(b), z = -Math.cos(b), k = r / Math.pow(Math.pow(Math.abs(x), e) + Math.pow(Math.abs(z), e), 1 / e);
  return V3(x * k, y, z * k); }, { capA, capB }), seg, rows.length);
// patch lying on a sphere of radius R round the origin, facing +z: an ellipse of angular half size ax, ay about (ox, oy)
function patch(R, ax, ay, ox = 0, oy = 0, n = 18, rows = 3) {
  const pos = [], at = (k, a) => { const x = ox + Math.cos(a) * ax * k, y = oy + Math.sin(a) * ay * k; return V3(Math.sin(x) * Math.cos(y) * R, Math.sin(y) * R, Math.cos(x) * Math.cos(y) * R); };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = [at(j / rows, a), at((j + 1) / rows, a), at((j + 1) / rows, b), at(j / rows, b)]; for (const k of j ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) pos.push(p[k].x, p[k].y, p[k].z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(g);
}
const crossPts = (R, w) => { const o = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); o.push([c * R + s * w, s * R - c * w, 0.05], [c * R - s * w, s * R + c * w, 0.05], [c * w - s * w, s * w + c * w, 0.02]); } return o; };
const wavePts = (w, h, amp) => { const n = 9, a = [], b = []; for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n, y = Math.sin(i / n * TAU * 1.5) * amp; a.push([x, y - h / 2, i % n ? 0 : 0.04]); b.unshift([x, y + h / 2, i % n ? 0 : 0.04]); } return [...a, ...b]; };
// the squashed face, facing +z, `k` = scale
const flatFace = (k, d, bevel = 0.015) => [[extrude(crossPts(0.25 * k, 0.075 * k), d, { bevel, steps: 1, bseg: 1 }), -0.36 * k, 0.17 * k], [extrude(crossPts(0.25 * k, 0.075 * k), d, { bevel, steps: 1, bseg: 1 }), 0.36 * k, 0.17 * k], [extrude(wavePts(0.95 * k, 0.15 * k, 0.07 * k), d, { bevel, steps: 1, bseg: 1 }), 0, -0.33 * k]];

function build() {
  const m = new Model(), paint = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.015 }), brass = M(C.gold, { kind: 'metal' });
  const body = m.node('body'), at = (geo, tone, o = {}) => m.add(geo, paint, { in: body, tone, ...o }), gold = (geo, o = {}) => m.add(geo, brass, { in: body, ...o });

  // ---- foot: one fat rubber cushion with a groove round its middle and a recessed sole
  at(slab([[0.09, 0.93], [0.0, 0.97], [0.0, 1.1], [0.05, 1.18], [0.16, 1.2], [0.24, 1.18], [0.285, 1.12], [0.33, 1.17], [0.42, 1.185], [0.5, 1.15], [0.55, 1.05]], { capB: false }), RUBBER, { shade: (x, y, z, nx, ny) => (y > 0.08 && y < 0.1 && ny < -0.5 ? 0.85 : 1) });
  for (const [g, x, y] of flatFace(1.3, 0.12)) at(g, CREAM, { p: [x, 0.06, y], r: [Math.PI / 2, 0, 0], ao: false });
  // ---- body, brass belt, cap
  gold(slab([[0.5, 1.09], [0.53, 1.155], [0.585, 1.17], [0.64, 1.155], [0.67, 1.07]], { capA: false, capB: false }));
  at(slab(BODY, { capA: false, capB: false }), BLUE, { shade: (x, y) => mix(0.86, 1.06, sstep(0.6, 1.9, y)) });
  at(slab([[1.98, 1.06], [1.99, 1.13], [2.04, 1.18], [2.14, 1.2], [2.22, 1.19], [2.27, 1.15], [2.3, 1.02]]), BLUE_DK);
  gold(slab([[2.24, 1.1], [2.235, 1.17], [2.285, 1.205], [2.35, 1.2], [2.395, 1.15], [2.395, 1.07], [2.33, 1.02]], { capA: false, capB: false }));
  at(slab([[2.33, 1.05], [2.37, 1.0], [2.385, 0.92]]), RUBBER, { ao: false });
  at(slab([[2.38, 0.74], [2.398, 0.72], [2.4, 0.69], [2.4, 0.61], [2.386, 0.58]]), CREAM, { ao: false });
  at(slab([[2.38, 0.6], [2.392, 0.55], [2.396, 0.45]]), RUBBER, { ao: false });
  gold(cyl(0.1, 0.13, 0.04, { seg: 14, bevel: 0.015 }), { p: [0, 2.365, 0], ao: false });

  // ---- back: his own mark, on a cream seal with a brass rim
  const bz = -faceZ(0, 1.3);
  gold(lathe([[0, 0], [0.62, 0], [0.62, 0.09], [0.5, 0.09], [0.48, 0.03]], { seg: 24, fillet: 0.035, steps: 2 }), { p: [0, 1.32, bz + 0.03], r: [-Math.PI / 2, 0, 0] });
  at(extrude(circlePts(0.52, 24), 0.05, { bevel: 0 }), CREAM, { p: [0, 1.32, bz - 0.02], ao: false });
  for (const [g, x, y] of flatFace(0.66, 0.05, 0)) at(g, RUBBER, { p: [-x, 1.34 + y, bz - 0.055], r: [0, Math.PI, 0] });

  // ---- side handles: brass rings on bosses
  const rings = m.node('rings', [0, 1.52, 0], body);
  for (const s of [-1, 1]) {
    const x = s * radiusAt(1.52);
    gold(lathe([[0.19, 0], [0.18, 0.05], [0.1, 0.07], [0.1, 0.15], [0, 0.16]], { seg: 14, fillet: 0.025, steps: 1 }), { p: [x - s * 0.02, 1.52, 0], r: [0, 0, -s * Math.PI / 2] });
    m.add(tube(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [0, -0.25 + Math.cos(a) * 0.27, Math.sin(a) * 0.3]; }), 0.055, 0.055, { closed: true, rings: 18, seg: 6, up: V3(1, 0, 0) }), brass, { in: rings, p: [x + s * 0.09, 0, 0] });
  }

  // ---- face
  const ez = faceZ(EYE.x, EYE.y) - 0.1, lids = m.node('lids', [0, EYE.y, ez], body);
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R', p = [s * EYE.x, EYE.y, ez];
    at(new THREE.SphereGeometry(EYE.r, 20, 7, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), 0xffffff, { p });
    m.add(new THREE.SphereGeometry(0.328, 18, 5, 0, TAU, 0, Math.PI / 2), paint, { in: lids, p: [s * EYE.x, 0, 0], tone: BLUE_LT, ao: false });
    m.add(tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.sin(a) * 0.318, 0, Math.cos(a) * 0.318]; }), 0.022, 0.03, { closed: true, rings: 18, seg: 5 }), paint, { in: lids, p: [s * EYE.x, 0, 0], tone: BLUE_DK, ao: false });
    const pu = m.node('pupil' + n, p, body), dz = m.node('dizzy' + n, p, body);
    m.add(patch(0.306, 0.42, 0.56), paint, { in: pu, tone: C.ink, ao: false, shadow: false });
    m.add(patch(0.312, 0.14, 0.17, 0.14, 0.25, 12, 1), paint, { in: pu, tone: 0xffffff, ao: false, shadow: false });
    m.add(tube(Array.from({ length: 26 }, (_, i) => { const k = i / 25, a = k * TAU * 2.3 * s, q = 0.04 + k * 0.76; return [Math.cos(a) * Math.sin(q) * 0.3, Math.sin(a) * Math.sin(q) * 0.3, Math.cos(q) * 0.3]; }), 0.027, 0.02, { rings: 26, seg: 4, up: V3(0, 0, 1) }), paint, { in: dz, tone: C.ink, ao: false, shadow: false });
    dz.visible = false;
    // brow: a bushy caterpillar, thick near the nose
    const br = m.node('brow' + n, [s * 0.37, 1.83, faceZ(0.37, 1.83) + 0.07], body);
    m.add(tube([[-0.27, -0.03, 0], [-0.1, 0.035, 0.03], [0.12, 0.03, 0.01], [0.33, -0.06, -0.1]], (v) => 0.085 * (1.22 - 0.5 * v) * Math.sqrt(Math.max(0.015, 1 - Math.pow(Math.abs(v * 2 - 1), 3.4))), (v) => 0.1 * (1.22 - 0.5 * v) * Math.sqrt(Math.max(0.015, 1 - Math.pow(Math.abs(v * 2 - 1), 3.4))), { rings: 12, seg: 10, up: V3(0, 1, 0) }), paint, { in: br, tone: CREAM, s: [s, 1, 1], ao: false });
    // moustache half: a big comma that curls up at the tip
    const ta = m.node('tache' + n, [s * 0.05, 1.03, faceZ(0, 1.03) + 0.07], body);
    m.add(tube([[-0.06, 0.02, 0.02], [0.13, 0, 0.05], [0.38, -0.09, 0.03], [0.62, -0.08, -0.03], [0.76, 0.07, -0.08], [0.74, 0.19, -0.08]], (v) => 0.02 + 0.13 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v * 0.93 + 0.07), 0.62)), 0.75), (v) => 0.02 + 0.15 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v * 0.93 + 0.07), 0.62)), 0.75), { rings: 15, seg: 9, up: V3(0, 1, 0) }), paint, { in: ta, tone: CREAM, s: [s, 1, 1], ao: false });
    // rosy cheek
    at(ball(1, 12, 6, 0.13, 0.095, 0.03), ROSE, { p: [s * 0.8, 1.25, faceZ(0.8, 1.25)], r: [0, s * 0.32, 0], ao: false });
  }
  at(ball(0.165, 14, 10, 1.12, 0.95, 1), RUBBER, { p: [0, 1.18, faceZ(0, 1.18) + 0.13], ao: false });
  const mouth = m.node('mouth', [0, 0.9, faceZ(0, 0.85)], body);
  m.add(ball(1, 18, 6, 0.27, 0.17, 0.035), paint, { in: mouth, tone: 0x4a1636, p: [0, -0.1, 0], ao: false, shadow: false });
  m.add(ball(1, 12, 6, 0.16, 0.08, 0.04), paint, { in: mouth, tone: ROSE, p: [0, -0.18, 0.012], ao: false, shadow: false });
  const g = m.done({ ground: false }); setFace(g, 'idle', 0); return g;
}

// ------------------------------------------------------------------ moods
const MOOD = {
  //        lid, pupil down, pupil cross, brow tilt, brow y, brow forward, brow skew, moustache tilt, moustache y, skew, mouth w, mouth h
  idle:    { lid: 0.08, down: 0.5, cross: 0, tilt: -0.16, by: 0, bz: 0, bs: 0, tt: -0.17, ty: 0, ts: 0, mw: 0.5, mh: 0.4 },
  angry:   { lid: -0.4, down: 0.28, cross: 0.12, tilt: 0.45, by: -0.13, bz: 0.085, bs: 0, tt: -0.27, ty: 0.12, ts: 0, mw: 1.3, mh: 1.3 },
  stunned: { lid: -0.75, down: 0, cross: 0, tilt: -0.34, by: 0.05, bz: 0.02, bs: 0.1, tt: -0.14, ty: 0.02, ts: 0.16, mw: 0.62, mh: 0.95 },
};
export function mixFace(g, a, b, k, t = 0, o = {}) {
  const A = MOOD[a] || MOOD.idle, B = MOOD[b] || MOOD.idle, q = (n) => mix(A[n], B[n], k) + (o[n] || 0), N = (n) => g.getObjectByName(n), dz = (k > 0.5 ? b : a) === 'stunned';
  N('lids').rotation.x = q('lid');
  for (const [n, s] of [['L', -1], ['R', 1]]) {
    const pu = N('pupil' + n), di = N('dizzy' + n), br = N('brow' + n), ta = N('tache' + n), h = (x) => (x.userData.home = x.userData.home || x.position.clone());
    pu.visible = !dz; di.visible = dz; pu.rotation.set(q('down'), -s * q('cross') + (o.look || 0), 0); di.rotation.z = -s * t * 5;
    const hb = h(br), ht = h(ta); br.position.set(hb.x, hb.y + q('by') + s * q('bs') * 0.4, hb.z + q('bz')); br.rotation.z = s * q('tilt') + q('bs');
    ta.position.set(ht.x, ht.y + q('ty'), ht.z); ta.rotation.z = s * q('tt') + q('ts');
  }
  N('mouth').scale.set(q('mw'), q('mh'), 1);
}
export const setFace = (g, state, t = 0, o) => mixFace(g, state, state, 0, t, o);
const blink = (t, every = 3.2) => { const x = t % every - (every - 0.3); return x > 0 ? Math.sin(x / 0.3 * Math.PI) : 0; };
const doze = (t, f = 1) => { const k = Math.sin(t * TAU / 4) * f; return { lid: 0.12 * k + blink(t) * 0.8 * f, ty: 0.012 * k, tt: 0.05 * k, mh: 0.12 * k, look: 0.22 * f * Math.sin(t * TAU / 6) }; };
const HOVER = 1.7, CYCLE = 6;

export default {
  id: 'thwomper', label: 'Crusher Block', family: 'Hazards', size: [2.4, 2.4, 2.4],
  build, setFace, mixFace,
  // No state: the whole act (wait, wind-up shake, slam, dazed rest, rise). With a state: that mood, held.
  animate(g, t, { state } = {}) {
    const b = g.getObjectByName('body'), r = g.getObjectByName('rings'); b.position.set(0, 0, 0); b.scale.set(1, 1, 1); b.rotation.z = 0; r.rotation.x = 0;
    if (state === 'angry') { setFace(g, 'angry', t, { mh: 0.08 * Math.sin(t * 31), tt: 0.04 * Math.sin(t * 37) }); b.position.x = Math.sin(t * 50) * 0.012; r.rotation.x = 0.35 * Math.sin(t * 16); return; }
    if (state === 'stunned') { setFace(g, 'stunned', t, { ts: 0.05 * Math.sin(t * 4), bs: 0.04 * Math.sin(t * 3) }); r.rotation.x = 0.16 * Math.sin(t * 7); return; }
    if (state === 'idle') { setFace(g, 'idle', t, doze(t)); r.rotation.x = 0.05 * Math.sin(t * 1.6); return; }
    const c = t % CYCLE, bob = (x) => Math.sin(x * TAU / 2.2) * 0.05;
    if (c < 2.2) { b.position.y = HOVER + bob(c); setFace(g, 'idle', c, doze(c, 1 - sstep(1.8, 2.2, c))); r.rotation.x = 0.05 * Math.sin(c * TAU / 2.2); }
    else if (c < 2.75) { const k = (c - 2.2) / 0.55; b.position.set(Math.sin(c * 80) * 0.05, HOVER + 0.22 * sstep(0, 1, k), 0); mixFace(g, 'idle', 'angry', sstep(0, 0.45, k), c); r.rotation.x = 0.4 * Math.sin(c * 40) * k; }
    else if (c < 2.97) { const k = (c - 2.75) / 0.22; b.position.y = (HOVER + 0.22) * (1 - k * k); b.scale.set(0.97, 1.05, 0.97); setFace(g, 'angry', c); r.rotation.x = 0.4 * (1 - k); }
    else if (c < 4.3) { const k = c - 2.97, q = Math.exp(-k * 7) * Math.cos(k * 22); b.scale.set(1 + 0.09 * q, 1 - 0.13 * q, 1 + 0.09 * q); setFace(g, 'stunned', c, { ts: 0.05 * Math.sin(c * 4) }); r.rotation.x = 0.9 * Math.exp(-k * 2.2) * Math.sin(k * 14); }
    else { const k = (c - 4.3) / 1.7; b.position.y = HOVER * sstep(0, 1, k); mixFace(g, 'stunned', 'idle', sstep(0, 0.35, k), c, { lid: 0.12 * Math.sin(k * Math.PI) }); r.rotation.x = 0.08 * Math.sin(k * TAU) * (1 - k); }
  },
  variants: [{ label: 'Dozing', opts: { state: 'idle' } }, { label: 'Angry (falling)', opts: { state: 'angry' } }, { label: 'Stunned (just landed)', opts: { state: 'stunned' } }],
  hitbox: [{ type: 'box', size: [2.4, 2.4, 2.4], note: 'solid, crushes what is under it, stand on top' }],
  notes: 'A bossy old rubber stamp with whiskers, half asleep until somebody walks under him. He shakes, slams down on his fat rubber foot, sees spirals for a moment and floats back up. The sole is a real stamp of a flattened face, so you can read the danger from below. The whole block is solid and the padded top is flat to stand on.',
};
