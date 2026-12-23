// Race Ring. One idea: a pair of wings holds the hoop, like a laurel made of feathers. The next ring spreads its wings and beckons;
// a ring you have passed folds them round the hoop and shows a tick.
//
// Game use: setState(group, 'waiting' | 'next' | 'passed') swaps the paint, pose(group, { open, wave, t }) moves the feathers.
// Nodes: `badge` (with `number` and `tick`), `halo` (sheet of light and `orbit` twinkles, only for the next ring), instanced meshes `long` and `short`.
import { Model, M, V3, TAU, THREE, mix, clamp, sstep, tube, skinGrid, picture, css, tint, extrude, heartPts } from '../worldkit.js';
import { PAL, stateOf, tagRoles, swapRoles, copies, medal, twinkle, film } from './_airrings.js';

const R = 1.7, CY = 1.9;           // same circle as the old ring; the clear opening is 1.54 m in radius
const NL = 8, NS = 8;              // long and short feathers on each side
const OPEN = { waiting: 0.42, next: 1, passed: 0 };

// Feather lying in XY, root at the origin, tip up +Y, bending to -X. The same from both sides.
function feather(L, w, th, bend, seg, rings) {
  const W = (v) => (v < 0.62 ? mix(0.2, 1, Math.sin(v / 0.62 * Math.PI / 2)) : Math.sqrt(Math.max(0, 1 - ((v - 0.62) / 0.385) ** 2)));
  const at = (v) => 1 - (1 - v) ** 1.35, g = skinGrid(seg, rings, (u, v0) => { const v = at(v0), a = u * TAU, x = Math.cos(a), z = Math.sin(a); return V3(x * w * W(v) - bend * v * v, v * L, z * th * (0.35 + 0.65 * W(v))); }, { capA: false, capB: false });
  const q = g.index ? g.toNonIndexed() : g, P = q.attributes.position, uv = q.attributes.uv;
  for (let i = 0; i < P.count; i++) { const v = P.getY(i) / L; uv.setXY(i, clamp((P.getX(i) + bend * v * v) / w * 0.48 + 0.5), clamp(v, 0.01, 0.99)); } return q;
}
const paintFeather = (s) => picture('race_ring-feather-' + s, 128, 256, (g, w, h) => {
  const p = PAL[s], q = g.createLinearGradient(0, h, 0, 0); g.fillStyle = css(p.a); g.fillRect(0, 0, w, h);
  g.fillStyle = css(tint(p.b, s === 'next' ? 0.1 : 0.12)); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.36); g.quadraticCurveTo(w * 0.72, h * 0.5, w / 2, h * 0.56); g.quadraticCurveTo(w * 0.28, h * 0.5, 0, h * 0.36); g.fill();
  g.fillStyle = css(p.b); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.2); g.quadraticCurveTo(w * 0.72, h * 0.34, w / 2, h * 0.4); g.quadraticCurveTo(w * 0.28, h * 0.34, 0, h * 0.2); g.fill();
  g.lineWidth = 3; g.lineCap = 'round'; for (let y = -20; y < h; y += 20) for (const d of [-1, 1]) { g.strokeStyle = css(p.deep, 0.16); g.beginPath(); g.moveTo(w / 2, y + 46); g.quadraticCurveTo(w / 2 + d * 30, y + 28, w / 2 + d * 64, y); g.stroke(); }
  q.addColorStop(0, css(p.trim, 1)); q.addColorStop(1, css(0xffffff, 0.9)); g.strokeStyle = q; g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.1); g.stroke();
});
const table = (s) => { const p = PAL[s], glow = p.glow; return {
  feather: M(0xffffff, { tex: paintFeather(s), glow: glow + 0.08 }),
  hoop: M(p.rim, { kind: 'gloss', glow: glow + 0.05, emissive: p.rim }),
  badge: M(s === 'passed' ? 0xe6e2f6 : 0xfffffe, { kind: 'gloss', glow: s === 'next' ? 0.06 : 0.04, emissive: s === 'next' ? 0xffa040 : 0xc8a0ff, reflect: 0.03 }),
}; };

const m4 = new THREE.Matrix4(), mA = new THREE.Matrix4(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(), flip = new THREE.Matrix4().makeRotationY(Math.PI);
export function pose(group, { open = 0.42, wave = 0, t = 0 } = {}) {
  const put = (im, i, th, r, a, z, tilt, lift, s) => { // th: 0 at the bottom, pi at the top, up the right side
    e1.set(lift, tilt, th - a - Math.PI / 2, 'ZYX'); q1.setFromEuler(e1); m4.compose(V3(Math.sin(th) * r, -Math.cos(th) * r, z), q1, V3(s, s, s));
    im.setMatrixAt(i, m4); im.setMatrixAt(i + im.count / 2, mA.multiplyMatrices(flip, m4)); };
  const beat = (k) => wave * Math.sin(t * 5 - k * 4.2);
  const L = group.getObjectByName('long'), S = group.getObjectByName('short');
  for (let i = 0; i < NL; i++) { const k = i / (NL - 1), a = mix(0.05, mix(0.2, 0.98, k), open) + beat(k) * 0.13 * mix(0.5, 1, k); put(L, i, mix(0.24, 2.42, k), R, a, 0, 0.2, 0, mix(0.55, 1.22, k ** 1.25) * mix(0.84, 1, open)); }
  for (let f = 0; f < 2; f++) for (let i = 0; i < NS; i++) { const k = i / (NS - 1), a = mix(0.02, mix(0.16, 0.5, k), open) + beat(k + 0.1) * 0.08; put(S, f * NS + i, mix(0.12, 2.6, k), R - 0.02, a, f ? -0.1 : 0.1, 0.2, f ? 0.06 : -0.06, mix(0.66, 1.12, k)); }
  L.instanceMatrix.needsUpdate = S.instanceMatrix.needsUpdate = true;
}
export function setState(group, s) {
  swapRoles(group, table(s)); const N = (n) => group.getObjectByName(n);
  N('halo').visible = s === 'next'; N('tick').visible = s === 'passed'; N('number').visible = s !== 'passed';
}

export default {
  id: 'race_ring', label: 'Race Ring', family: 'Racing', size: [3.8, 3.8, 0.5],
  build(opts = {}) {
    const s = stateOf(opts), T = table(s), m = new Model(), c = m.node('centre', [0, CY, 0]);
    const n = clamp(Math.round(opts.index || 1), 1, 99);
    m.add(tube(Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * TAU) * (R - 0.055), Math.sin(i / 16 * TAU) * (R - 0.055), 0]), 0.1, 0.15, { closed: true, seg: 8, rings: 40, up: V3(0, 0, 1) }), T.hoop, { in: c, ao: false });
    medal(m, T.badge, 0.54, n, [0, 2 * R + 0.54, 0], { tones: { rim: 0xff4f90, face: 0xfff7e0, ink: 0x4a1fa0 } });
    // a heart clasp where the two wings meet
    m.add(extrude(heartPts(0.44, 20), 0.42, { bevel: 0.09, bseg: 2 }), T.badge, { in: c, p: [0, -R + 0.05, 0], tone: 0xff4f90, shade: 1.25, ao: false });
    const h = m.node('halo', [0, 0, 0], c), o = m.node('orbit', [0, 0, 0], h), [fg, fm] = film(R - 0.1); m.add(fg, fm, { in: h, ao: false, shadow: false });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, r = [1.2, 1.3, 1.12, 1.32, 1.24][i]; m.add(twinkle([0.17, 0.11, 0.14, 0.1, 0.13][i]), M(0xffffff, { kind: 'glow' }), { in: o, p: [Math.cos(a) * r, Math.sin(a) * r, i % 2 ? 0.12 : -0.12], ao: false }); }
    const g = m.done({ ao: 0 }), ctr = g.getObjectByName('centre'), sh = (x, y) => mix(0.8, 1.06, sstep(0, 0.5, y));
    copies('long', ctr, feather(1.02, 0.235, 0.055, 0.2, 6, 6), T.feather, NL * 2, sh); copies('short', ctr, feather(0.6, 0.2, 0.05, 0.1, 6, 4), T.feather, NS * 4, sh);
    tagRoles(g, T); setState(g, s); pose(g, { open: OPEN[s] }); return g;
  },
  setState, pose,
  animate(group, t, opts = {}) {
    let s = stateOf(opts), open = OPEN[s], wave = s === 'next' ? 1 : s === 'waiting' ? 0.22 : 0, spin = 0;
    if (opts.show === 'passing') { // next, then someone flies through: a wide flap, the medal spins, the wings fold
      const u = t % 5, k = u - 2; s = u < 2.3 ? 'next' : 'passed'; open = k < 0 ? 1 : k < 0.3 ? 1 + Math.sin(k / 0.3 * Math.PI / 2) * 0.45 : k < 2.4 ? mix(1.45, 0, sstep(0.3, 1, k)) : sstep(2.4, 3, k); wave = k < 0 ? 1 : 0; spin = sstep(0, 1, k) * TAU;
      if (group.userData.st !== s) { group.userData.st = s; setState(group, s); }
    }
    pose(group, { open, wave, t: wave < 0.5 ? t * 0.35 : t });
    const b = group.getObjectByName('badge'), w = s === 'next' ? 1 : 0.25; b.rotation.y = spin + Math.sin(t * 2.2) * 0.22 * w; b.scale.setScalar(1 + (s === 'next' ? Math.sin(t * 5) * 0.05 : 0));
    group.getObjectByName('orbit').rotation.z = t * 0.9; group.getObjectByName('centre').position.y = CY;
  },
  variants: [{ label: 'Waiting its turn', opts: { state: 'waiting', index: 2 } }, { label: 'Next ring', opts: { state: 'next', index: 1 } }, { label: 'Passed', opts: { state: 'passed', index: 1 } }, { label: 'Flying through', opts: { state: 'next', show: 'passing', index: 3 } }, { label: 'Two digits', opts: { state: 'next', index: 12 } }],
  hitbox: [{ type: 'cylinder', size: [R + 0.2, 0.3], pos: [0, CY, -0.15], rot: [Math.PI / 2, 0, 0], sensor: true, note: 'counts as passed; the feathers are soft and never stop you' }],
  notes: 'Two wings hold a hoop. The next ring in the race turns yellow and pink, fills with light and flaps to call you over; rings that are still waiting are cream and violet, and a ring you have passed folds its wings and shows a tick. Nothing here is solid, as before: the feathers are soft, so you can brush the rim on foot, on a mount or in the air.',
};
