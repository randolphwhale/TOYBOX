// Beach Ball: the classic blow-up ball. Six broad panels, red, white and blue twice round, and a plain white cap on each pole.
// The mesh follows the panel borders, so they stay sharp at any distance. One mesh, one draw call.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { THREE, V3, TAU, mix, sstep } = K;
export const R = 0.45; // the game's radius
const RED = 0, BLUE = 1, WHITE = 2, EDGE = 3, SWATCH = ['#dc3d37', '#3379d6', '#fff0d8', '#dcb58a']; // the picture is four flat colours in a row
const COLS = 3, ROWS = 10, POLE = 0.205;            // steps across a panel, steps from cap to cap, where the cap starts (radians)
const DIP = [0.984, 1, 1, 0.984], LEAN = 0.1;       // the faint puff: how far a border sinks, how far the light turns there
const LIE = [0.7, 0.3, 0.42], TURN = 0.62;           // how it lies at rest

function ballGeo() {
  const p = [], n = [], uv = [], idx = [];
  const v = (x, y, z, nx, ny, nz, c) => { const l = Math.hypot(nx, ny, nz); p.push(x, y, z); n.push(nx / l, ny / l, nz / l); uv.push((c + 0.5) / 4, 0.5); return p.length / 3 - 1; };
  [RED, WHITE, BLUE, RED, WHITE, BLUE].forEach((c, i) => {
    const o = p.length / 3, w = COLS + 1;
    for (let j = 0; j <= ROWS; j++) for (let k = 0; k <= COLS; k++) {
      const th = mix(POLE, Math.PI - POLE, j / ROWS), wide = Math.sin(th), a = (i + k / COLS) / 6 * TAU + TURN, r = R * mix(1, DIP[k], wide), b = a + (k / COLS - 0.5) * 2 * LEAN;
      v(wide * Math.sin(a) * r, Math.cos(th) * r, wide * Math.cos(a) * r, wide * Math.sin(b), Math.cos(th), wide * Math.cos(b), c);
      if (j < ROWS && k < COLS) { const s = o + j * w + k; idx.push(s, s + w, s + 1, s + 1, s + w, s + w + 1); }
    }
  });
  const S = COLS * 6, r0 = R * Math.sin(POLE), y0 = R * Math.cos(POLE);
  for (const s of [1, -1]) { // a cap: a low round button that grows out of the panels, its edge a little darker so it reads on the white ones too
    const ring = (r, y, out, c) => Array.from({ length: S }, (_, i) => { const a = i / S * TAU * s + TURN; return v(Math.sin(a) * r, y * s, Math.cos(a) * r, Math.sin(a) * out, s, Math.cos(a) * out, c); });
    const foot = ring(r0 + 0.001, y0 - 0.002, 1.8, EDGE), top = ring(r0 - 0.008, 0.453, 0.4, WHITE), mid = v(0, 0.459 * s, 0, 0, s, 0, WHITE);
    for (let i = 0; i < S; i++) { const j = (i + 1) % S; idx.push(foot[i], foot[j], top[i], top[i], foot[j], top[j], top[i], top[j], mid); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('uv', new F(uv, 2)); g.setIndex(idx); return K.place(g, { r: LIE });
}
let GEO = null, MAT = null;
const vinyl = () => MAT ??= K.mat('#ffffff', { finish: 'rubber', spec: 0.5, sharp: 28, env: 0.04, rim: 0.08, emissive: '#ffffff', glow: 0.16, map: K.paint(64, 4, (g) => SWATCH.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 16, 0, 16, 4); })) }); // glows faintly in its own colours, so the shaded side stays clean

// joints: move (gallery path) > squash (at the floor) > spin (the centre, what the game turns)
export function ball() {
  const M = new K.Model('beach_ball'); M.joint('move'); M.joint('squash', 'move'); M.joint('spin', 'squash', [0, R, 0]);
  M.add(GEO ??= ballGeo(), vinyl(), 'spin', { name: 'skin' }); return M;
}
const build = () => ball().bake();

// one hop: pressed for `down` seconds (k deep), then `air` seconds up to height H and back. Returns height and squash
function hop(s, down, air, k, H) {
  if (s < down) return { y: 0, k: k * Math.sin(Math.PI * Math.pow(s / down, 0.8)) };
  const f = (s - down) / air; return { y: 4 * f * (1 - f) * H, k: -0.42 * k * Math.pow(Math.abs(1 - 2 * f), 3) * sstep(0, 0.07, f) * sstep(1, 0.93, f) };
}
// ground pound: [pressed, in the air, squash, height] of each hop, dying away
const POUND = [[0.26, 1.0, 0.56, 1.4], [0.18, 0.62, 0.3, 0.55], [0.14, 0.38, 0.16, 0.19], [0.12, 0.2, 0.08, 0.05]], POUND_T = 3.5;
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'bounce') { const T = 1.05, s = t % T, b = hop(s, 0.19, T - 0.19, 0.27, 0.62); J.move.position.y = b.y; K.squash(J.squash, b.k); J.spin.rotation.x = K.ease(s / T) * TAU; return; }
  if (anim === 'pound') {
    let s = t % POUND_T, i = 0; while (i < POUND.length && s >= POUND[i][0] + POUND[i][1]) { s -= POUND[i][0] + POUND[i][1]; i++; }
    if (i < POUND.length) { const [d, a, k, H] = POUND[i], b = hop(s, d, a, k, H); J.move.position.y = b.y; K.squash(J.squash, b.k); if (!i) J.spin.rotation.x = sstep(d, d + a, s) * TAU; } return;
  }
  const sway = K.wave(t, 0.22) * 0.13; J.move.position.x = -sway * R; J.spin.rotation.z = sway; K.squash(J.squash, 0.012 + K.wave(t, 0.44) * 0.012); // rolls a little way and back, breathing
}

// ---------- carried: hugged in front, a mitten pressed on each side
const AT = V3(0, 0.67, 0.75), MITT = 0.12, w0 = V3(), w1 = V3();
function hug(g, t) {
  const { pip, ball: B } = g.userData, J = pip.joints, b = Math.sin(t * 2.1) * 0.006; J.head.rotation.set(-0.1 + b, Math.sin(t * 0.7) * 0.08, 0); J.hips.position.y = pip.D.hip; J.spine.rotation.set(-0.04, 0, 0);
  B.position.set(AT.x, AT.y - R + b, AT.z); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', -1], ['R', 1]]) { // swing the arm in until the mitten rests on the ball
    let lo = 0, hi = 0.8; for (let i = 0; i < 12; i++) { const x = (lo + hi) / 2; pip.reach(k, w0.set(s * x, AT.y + 0.05 + b, 0.5).applyMatrix4(g.matrixWorld)); g.worldToLocal(pip.J['hand' + k].getWorldPosition(w1)); w1.distanceTo(w0.set(AT.x, AT.y + b, AT.z)) > R + MITT ? (hi = x) : (lo = x); }
  }
}
function buildCarried() { const g = new THREE.Group(), pip = makePip(), B = build(); g.add(pip.root, B); Object.assign(g.userData, { pip, ball: B }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }

const HIT = [{ type: 'sphere', size: [R], pos: [0, R, 0], bouncy: true, note: 'solid and very bouncy, the radius the game uses' }];
export default {
  id: 'base_beach_ball', label: 'Beach Ball', family: 'Props', old: 'base_beach_ball',
  blurb: 'The classic blow-up beach ball in red, white and blue, with a small white cap at each end.',
  build, anims: ['idle', 'bounce', 'pound'], animate, hitbox: HIT,
  views: [
    { label: 'On the ground', build, animate, anims: ['idle', 'bounce', 'pound'], ground: 'grass' },
    { label: 'Carried', build: buildCarried, animate: (g, t, { dt = 1 / 60 } = {}) => { g.userData.pip.pose(t, 'carry', dt); hug(g, t); }, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, { type: 'sphere', size: [R], pos: AT.toArray(), bouncy: true, note: 'the ball' }] },
  ],
  bounce: 'It squashes and springs back tall; a ground pound presses it to half its height and throws it more than twice as high.',
  notes: '`spin` (centre, y 0.45) is the node the game rolls, as before. The resting angle is built into the mesh. `squash` (at the floor) is for landings; `move` is only for the gallery. '
    + 'Landing: squash 0.27 for 0.19 s. Ground pound: 0.56 for 0.26 s, then three smaller hops. Carried: ball centre (0, 0.67, 0.75) from his feet.',
};
