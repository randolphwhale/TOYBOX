// Trick Hoop. One idea: a shooting star has looped the loop, and its tail of three twisted ribbons is the hoop you jump through.
// It bounces on two springs, each planted in a little cloud, so it looks right on the ground and high up in the air.
//
// Nodes: `hoop` (star, ribbons; bobs on the springs), `springs` (stretch to follow), `star` (turns), `tail0..2` (loose ribbon ends, flutter),
// `spark` and `flash` (little stars, a star of light in the opening: only while lit). The game can call pose(group, t, k): k = 1 the moment you fly through, fading to 0.
import { Model, M, starPts, roundPath, V3, TAU, THREE, mix, sstep, clamp, tube, ball, lathe } from '../worldkit.js';
import { toy, gold, T, puffStar, ribbon } from './_festive.js';

const CY = 1.45, R = 1.23, HEAD = 0.72, HEAD_R = 1.32, FOOT = 1.05, KNEE = 0.3;  // hoop centre and radius; angle and radius of the star; springs
const CLAMP = Math.PI / 2 + 0.55;                             // where the springs hold the hoop
const RIB = [0xff5a9d, 0xfff4e0, 0x8f66ea];
const LOOP = 5.0;                                             // the tail runs this far round from the star (radians, down the right side first)
const at = (v, r = R) => { const a = HEAD + 0.12 + v * LOOP; return [Math.sin(a) * r, Math.cos(a) * r, a]; };
const thick = (v) => mix(0.155, 0.055, v);       // the tail thins out

function strands(m, paint, hoop) {
  for (let k = 0; k < 3; k++) {
    const pts = []; for (let i = 0; i <= 40; i++) { const v = i / 40, [, , a] = at(v), w = v * TAU * 4.2 + k / 3 * TAU, q = thick(v) * 0.62, r = R + 0.01 + Math.cos(w) * q; pts.push([Math.sin(a) * r, Math.cos(a) * r, Math.sin(w) * q]); }
    m.add(tube(pts, (v) => thick(v) * 0.8, undefined, { seg: 6, rings: 42, up: V3(0, 0, 1) }), paint, { in: hoop, tone: RIB[k], ao: false });
  }
}
function tails(m, paint, hoop) { // loose ends: they leave the hoop at its thin end and wave behind it
  const [x, y, a] = at(1), dir = [Math.cos(a), -Math.sin(a)], out = [Math.sin(a), Math.cos(a)];
  [[0.82, 0.17, 0.06], [0.95, 0.04, -0.2], [0.7, -0.16, 0.2]].forEach(([len, o, z], k) => {
    const n = m.node('tail' + k, [x, y, 0], hoop), P = (d, e0, f) => { const e = e0 - d * d * 0.3; return [dir[0] * d + out[0] * e, dir[1] * d + out[1] * e, f]; };
    m.add(ribbon([P(-0.12, 0, 0), P(len * 0.28, o * 0.4 + 0.07, z * 0.6), P(len * 0.55, o * 0.8 - 0.07, z * 1.1), P(len * 0.8, o + 0.03, z * 1.4), P(len, o * 1.1 - 0.05, z * 1.7)], (v) => mix(0.12, 0.25, v), V3(out[0], out[1], 0.45).normalize(), 12), paint, { in: n, tone: RIB[k], ao: false });
  });
}

function build() {
  const m = new Model(), paint = toy(0.22), metal = gold(), glowing = toy(0.221).clone();
  glowing.onBeforeCompile = toy(0.221).onBeforeCompile; glowing.customProgramCacheKey = toy(0.221).customProgramCacheKey; glowing.name = 'hoopLight'; // its own copy, so one hoop can light up alone
  const hoop = m.node('hoop', [0, CY, 0]);
  strands(m, glowing, hoop); tails(m, glowing, hoop);
  // the star itself
  const st = m.node('star', [Math.sin(HEAD) * HEAD_R, Math.cos(HEAD) * HEAD_R, 0], hoop);
  m.add(puffStar(0.47, 0.21, { steps: 2 }), glowing, { in: st, tone: T.lemon, r: [0, 0, -0.2], ao: false });
  // small stars riding on the tail, front and back
  for (const [v, s] of [[0.115, 0.2], [0.45, 0.2], [0.83, 0.17]]) { const [x, y] = at(v); m.add(puffStar(s, 0.13 + s * 0.4, { steps: 1 }), glowing, { in: hoop, p: [x, y, 0], r: [0, 0, v * 9], tone: T.lemon, ao: false }); }
  // springs on their clouds
  const sp = m.node('springs', [0, KNEE, 0]);
  for (const s of [-1, 1]) {
    const pts = [], TURN = 3, H = 0.42; for (let i = 0; i <= TURN * 9; i++) { const v = i / (TURN * 9), a = v * TURN * TAU; pts.push([s * FOOT + Math.cos(a) * 0.125, v * H, Math.sin(a) * 0.125]); }
    m.add(tube(pts, 0.036, undefined, { seg: 4, rings: 28 }), metal, { in: sp });
    m.add(lathe([[0, 0], [0.17, 0], [0.17, 0.06, 0.025], [0, 0.07]], { seg: 14, steps: 1 }), metal, { p: [s * FOOT, KNEE - 0.045, 0] });
    // cloud: three puffs with a flat base
    for (const [x, z, r] of [[0, 0, 0.27], [-0.2 * s, 0.03, 0.2], [0.17 * s, -0.02, 0.2], [0.02 * s, 0.16, 0.18]]) m.add(ball(r, 10, 6, 1, 0.82, 1), paint, { p: [s * FOOT + x, r * 0.62, z], tone: T.white, shade: (a, y) => mix(0.9, 1.05, sstep(-0.12, 0.12, y)) });
    // clamp that holds the tail
    const a = s * CLAMP; m.add(ball(0.2, 12, 8, 0.72, 1, 1), metal, { in: hoop, p: [Math.sin(a) * R, Math.cos(a) * R, 0], r: [0, 0, -a], ao: false });
    m.add(lathe([[0.15, 0], [0.17, 0.02], [0.13, 0.09], [0.08, 0.12]], { seg: 12, steps: 1 }), metal, { in: hoop, p: [s * FOOT, KNEE + 0.4 - CY, 0], ao: false });
  }
  // little stars that burst out of the ring when you go through
  const sk = m.node('spark', [0, CY, 0]); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.add(puffStar(i % 3 ? 0.09 : 0.13, 0.04, { steps: 0 }), glowing, { in: sk, p: [Math.sin(a) * R, Math.cos(a) * R, i % 2 ? 0.12 : -0.12], tone: i % 2 ? T.white : T.lemon, r: [0, 0, i], ao: false }); }
  // a flash of starlight in the opening
  const fl = m.node('flash', [0, CY, 0]); const oS = (r) => new THREE.Shape(roundPath(starPts(r, r * 0.6).map((p) => [...p, r * 0.12])).map(([x, y]) => new THREE.Vector2(x, y))), sh = oS(1.12); sh.holes.push(oS(0.84));
  m.add(new THREE.ShapeGeometry(sh), M(0xffe14a, { kind: 'glow', opacity: 0.75, side: THREE.DoubleSide }), { in: fl, ao: false, shadow: false });
  const g = m.done(); pose(g, 0, 0); return g;
}

export function pose(group, t, k = 0) {
  const g = (n) => group.getObjectByName(n), hoop = g('hoop'), kick = k > 0 ? Math.sin((1 - k) * 16) * k * 0.08 : 0, y = Math.max(-0.05, Math.sin(t * 2.1) * 0.022 + kick);
  hoop.position.y = CY + y; hoop.rotation.set(kick * 0.8, 0, Math.sin(t * 1.3) * 0.012 + kick * 0.25); hoop.scale.setScalar(1 + k * 0.03);
  g('springs').scale.y = 1 + y / 0.42;
  g('star').rotation.set(0, 0, Math.sin(t * 1.7) * 0.18 + (1 - k) * k * 6); g('star').scale.setScalar(1 + Math.sin(t * 3.4) * 0.025 + k * 0.12);
  for (let i = 0; i < 3; i++) g('tail' + i).rotation.set(Math.sin(t * 3.1 + i * 2) * 0.22, Math.sin(t * 2.6 + i * 1.6) * 0.3, Math.sin(t * 3.7 + i * 2.3) * 0.14);
  const sp = g('spark'); sp.visible = k > 0.02; const u = 1 - k; sp.scale.setScalar(1 + u * 0.32); sp.rotation.z = u * 0.8;
  const fl = g('flash'), f = clamp((1 - k) / 0.45); fl.visible = k > 0.02 && f < 1; fl.scale.setScalar(Math.max(0.01, f < 0.6 ? sstep(0, 0.6, f) * 0.95 : 0.95 * (1 - sstep(0.6, 1, f)))); fl.rotation.z = f * 1.2;
  let mat = null; hoop.traverse((o) => { if (o.isMesh && o.material.name === 'hoopLight') mat = o.material; }); if (mat) mat.emissiveIntensity = 0.22 + 0.75 * k;
}

const seg = (n) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, h = 0.24, w = 2 * R * Math.tan(Math.PI / n) + 0.05, x = Math.sin(a) * R, y = CY + Math.cos(a) * R; return { type: 'box', size: [w, h, h], pos: [x + Math.sin(a) * -h / 2, y - Math.cos(a) * h / 2, 0], rot: [0, 0, -a], note: 'ribbon' }; }).filter((_, i) => i > 1); // none across the gap: the loose ribbon ends are soft
export default {
  id: 'style_hoop', label: 'Trick Hoop', family: 'Sports and party', size: [2.8, 2.8, 0.4],
  build,
  pose,
  // through: a jump every 2.4 seconds. lit: held at its brightest.
  animate(group, t, opts = {}) { if (opts.state === 'through') { const u = t % 2.4; pose(group, t, clamp(1 - u / 1.3)); } else pose(group, t, opts.state === 'lit' ? 0.8 : 0); },
  variants: [{ label: 'Ready', opts: {} }, { label: 'Someone jumps through', opts: { state: 'through' } }],
  hitbox: [
    ...seg(12),
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.66, 0.36, 0.5], pos: [s * FOOT, 0, 0.03], note: 'cloud and spring' })),
    { type: 'sphere', size: [0.3], pos: [Math.sin(HEAD) * (HEAD_R + 0.04), CY + Math.cos(HEAD) * (HEAD_R + 0.04), 0], note: 'star' },
    { type: 'box', size: [1.7, 1.7, 0.3], pos: [0, CY - 0.85, 0], sensor: true, note: 'trick zone in the opening' },
  ],
  notes: 'A shooting star has looped the loop, and its tail of three twisted ribbons is the hoop. The loose ribbon ends flutter and the hoop bobs on two springs planted in small clouds, so it looks at home on the ground and in the air. When someone jumps through, it lights up, bounces and throws out stars. The ribbon ring, star and clouds are solid, the loose ends are not, and the opening is clear.',
};
