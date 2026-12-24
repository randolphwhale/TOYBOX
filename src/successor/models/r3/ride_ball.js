// Rollabout: a big clear ball that Lad runs inside. Two rubber treads, one each side of a wide clear window, so nothing passes in front of him
// from behind or from the side; the clear side domes are its doors. The glass is drawn from the eye, so its shine stays put while the ball turns.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
export const R = 1.35;                       // the glass, and the radius it rolls with
const X0 = 0.655, X1 = 0.825, LIFT = 0.06, SEGS = 36; // a tread runs from X0 to X1 out from the middle; X1 is also the edge of the door
const PAINTS = { blue: ['#2f7de8', '#fff3dc'], violet: ['#8a5be0', '#fff3dc'], green: ['#35b05c', '#fff3dc'] }, LATCH = '#ffcd2e';
const at = (x, r) => Math.sqrt(r * r - x * x); // how far from the axle a ball of radius r is at x

// ---------- glass
const VERT = 'varying vec3 vN, vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }';
const FRAG = `varying vec3 vN, vV; vec4 acc = vec4(0.0);
  void lay(vec3 c, float a) { acc = vec4(c * a + acc.rgb * (1.0 - a), a + acc.a * (1.0 - a)); }
  float bean(vec2 q, float ang, float rad, float len, float w, float soft) { float a = mod(atan(q.y, q.x) - ang + 3.14159, 6.28318) - 3.14159; a = clamp(a, -len, len) + ang; return 1.0 - smoothstep(w - soft, w + soft, length(q - rad * vec2(cos(a), sin(a)))); }
  void main() {
    vec3 v = normalize(vV), n = normalize(vN), r = normalize(cross(vec3(0.0, 1.0, 0.0), v)), u = cross(v, r); float f = 1.0 - clamp(dot(n, v), 0.0, 1.0); vec2 q = vec2(dot(n, r), dot(n, u));
    lay(mix(vec3(0.72, 0.92, 1.0), vec3(0.10, 0.42, 0.90), smoothstep(0.3, 0.95, f)), 0.15 + 0.8 * pow(smoothstep(0.15, 0.92, f), 1.6));
    lay(vec3(1.0), 0.85 * bean(q, 2.28, 0.80, 0.26, 0.055, 0.03));
    lay(vec3(1.0), 0.30 * bean(q, -0.80, 0.84, 0.32, 0.03, 0.03));
    gl_FragColor = vec4(acc.rgb / acc.a, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.a = acc.a; }`;
let GLASS; const glass = () => GLASS ??= new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
function slice(x0, x1, n) { // the part of the ball between x0 and x1, with the ball's own normals
  const a0 = Math.asin(x0 / R), a1 = Math.asin(Math.min(1, x1 / R)), g = K.skinGrid(SEGS, n, (u, v) => { const a = mix(a0, a1, v), r = Math.max(1e-4, Math.cos(a)) * R; return V3(Math.sin(a) * R, Math.cos(u * TAU) * r, Math.sin(u * TAU) * r); });
  const p = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < p.count; i++) m.setXYZ(i, p.getX(i) / R, p.getY(i) / R, p.getZ(i) / R); return g;
}

// ---------- treads: a flat rubber band with crisp bevels, in one colour, with four pale blocks so that the turning can be seen
// shade: the outside is painted plain, its bevels catch light, the sides and the inside are darker
const SHADE = [0.86, 1.16, 1, 1.16, 0.86, 0.8];
function bandGeo(main, pale, X0, X1, LIFT, b = 0.03) {
  const o = R + LIFT, i = R - 0.03, prof = [[X0, at(X0, i)], [X0, at(X0, o - b)], [X0 + b, at(X0 + b, o)], [X1 - b, at(X1 - b, o)], [X1, at(X1, o - b)], [X1, at(X1, i)]];
  const P = [], N = [], C = [], col = [main, pale].map((c) => new THREE.Color(c)), q = V3(), e = V3(), f = V3();
  for (let k = 0; k < prof.length; k++) { const [x0, r0] = prof[k], [x1, r1] = prof[(k + 1) % prof.length], nx = -(r1 - r0), nr = x1 - x0, l = Math.hypot(nx, nr);
    for (let s = 0; s < SEGS; s++) { const c = col[s % 9 < 2 ? 1 : 0], a = s / SEGS * TAU, d = (s + 1) / SEGS * TAU, v = [[x0, r0, a], [x0, r0, d], [x1, r1, d], [x1, r1, a]];
      for (const j of [0, 1, 2, 0, 2, 3]) { const [x, r, w] = v[j]; P.push(x, Math.cos(w) * r, Math.sin(w) * r); N.push(nx / l, Math.cos(w) * nr / l, Math.sin(w) * nr / l); C.push(c.r * SHADE[k], c.g * SHADE[k], c.b * SHADE[k]); } } }
  const g = new THREE.BufferGeometry(), A = (a) => new THREE.Float32BufferAttribute(a, 3); g.setAttribute('position', A(P)); g.setAttribute('normal', A(N)); g.setAttribute('color', A(C)); g.setIndex([...Array(P.length / 3).keys()]);
  q.fromArray(P, 0); e.fromArray(P, 3).sub(q); f.fromArray(P, 6).sub(q); if (e.cross(f).dot(V3().fromArray(N, 0)) < 0) K.flip(g); return K.weld(g);
}

// joints: move (gallery path) > squash (at the floor) > roll (the centre) > doorL, doorR (hinged at the top)
function ball({ color = 'blue' } = {}) {
  const M = new K.Model('ride_ball'), [main, pale] = PAINTS[color] || [color, '#fff3dc'], tread = bandGeo(main, pale, X0, X1, LIFT), frame = bandGeo(pale, pale, X1, X1 + 0.06, 0.02, 0.015), hinge = K.rbox(0.2, 0.09, 0.34, 0.025, 1), rubber = K.mat('#ffffff', { finish: 'satin', vertexColors: true }), clasp = K.rbox(0.09, 0.2, 0.3, 0.03, 1), yel = K.mat(LATCH, { finish: 'satin' }), hr = at(X1, R);
  M.joint('move'); M.joint('squash', 'move'); M.joint('roll', 'squash', [0, R, 0]);
  M.add(slice(-X0 - 0.02, X0 + 0.02, 8), glass(), 'roll', { name: 'window', order: 3, shadow: false, receive: false });
  const cap = slice(X1 - 0.01, R, 5);
  M.each((s, k) => {
    M.add(s > 0 ? tread : K.mirrorX(tread), rubber, 'roll', { name: 'tread' + k, receive: false });
    M.joint('door' + k, 'roll', [s * X1, hr, 0]);
    M.add(s > 0 ? cap : K.mirrorX(cap), glass(), 'door' + k, { p: [-s * X1, -hr, 0], name: 'dome' + k, order: 3, shadow: false, receive: false });
    M.add(hinge, K.mat(main, { finish: 'satin' }), 'roll', { p: [s * X1, hr + 0.04, 0], r: [0, 0, s * -0.66], name: 'hinge' + k });
    M.add(s > 0 ? frame : K.mirrorX(frame), rubber, 'door' + k, { p: [-s * X1, -hr, 0], name: 'frame' + k, receive: false });
    const a = -0.72; M.add(clasp, yel, 'door' + k, { p: [s * 0.055, -hr * 2 + 0.05, 0], r: [0, 0, s * a], name: 'latch' + k });
  });
  return M;
}
const FLOOR = 0.09; // where his flat soles meet the curved glass
const withLad = (o) => { const M = ball(o); M.bake(); M.lad = makeLad(); M.J.squash.add(M.lad.root); M.lad.root.position.y = FLOOR; return M.root; };

// ---------- movement
const SPEED = 3.3, PATH = 1.5, LOOP = 1.7;
const jelly = (s) => Math.exp(-s * 4.2) * Math.cos(s * 15);
function animate(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const M = g.userData.model, J = M.rest(), lad = M.lad; let mode = 'stand', y = 0;
  if (anim === 'roll') { // round a circle, exactly as far as the ball turns; it leans into the bend
    const d = SPEED * t, a = d / PATH; J.move.position.set(-Math.cos(a) * PATH, 0, Math.sin(a) * PATH); J.move.rotation.y = a; J.roll.rotation.x = d / R; mode = 'run';
  } else if (anim === 'jump') {
    const u = (t % LOOP) / LOOP, h = clamp((u - 0.18) / 0.44, 0, 1), up = u > 0.18 && u < 0.62, s = (u - 0.62) * LOOP; y = up ? 4 * h * (1 - h) * 1.1 : 0;
    K.squash(J.squash, u <= 0.18 ? 0.09 * Math.sin(u / 0.18 * Math.PI / 2) : up ? mix(0.09, -0.05, sstep(0, 0.25, h)) : 0.13 * jelly(s)); mode = up ? 'fall' : 'crouch'; if (s > 0.35) mode = 'stand';
  } else if (anim === 'bounced') { const s = t % LOOP - 0.12; K.squash(J.squash, s < 0 ? 0 : s < 0.08 ? 0.16 * s / 0.08 : 0.16 * jelly(s - 0.08)); mode = s > 0 && s < 0.4 ? 'crouch' : 'stand'; }
  else { const s = Math.sin(t * 1.3) * 0.09; J.roll.rotation.x = s; J.move.position.z = s * R; } // a slow rock
  J.move.position.y = y;
  if (lad) { lad.pose(t, mode, dt); lad.root.position.y = FLOOR + (y > 0 ? 0.08 * sstep(0.25, 0.8, y) : 0); // he gives with the ball, so he stays inside it
    if (anim === 'idle') { const R2 = lad.joints, w = Math.sin(t * 1.3 + 0.5); for (const [k, s] of [['L', -1], ['R', 1]]) R2['arm' + k].rotation.z = s * (1.05 + 0.18 * w * s); R2.spine.rotation.x += 0.08 * w; } }
}
// Getting in: the right dome swings up, he hops through sideways, and it shuts behind him
const IN = 3.6;
function getIn(g, t, { dt = 1 / 60 } = {}) {
  const M = g.userData.model, J = M.rest(), u = t % IN, open = sstep(0.15, 0.55, u) * (1 - sstep(1.75, 2.05, u)), run = clamp((u - 0.5) / 0.4, 0, 1), h = clamp((u - 0.9) / 0.5, 0, 1), s = u - 1.4, lad = M.lad;
  J.doorR.rotation.z = open * 1.75; const turn = sstep(1.6, 1.9, u); lad.root.position.set(mix(mix(3.9, 2.1, run), 0, h), h * FLOOR + 4 * h * (1 - h) * 0.25, 0); lad.root.rotation.y = -Math.PI / 2 * (1 - turn);
  if (s > 0) { const q = 0.05 * jelly(s); K.squash(J.squash, q); }
  lad.pose(t, h > 0 && h < 1 ? 'fall' : run > 0 && run < 1 ? 'run' : u > 1.3 && u < 1.65 ? 'crouch' : u > 2.3 && u < 3.2 ? 'cheer' : 'stand', dt); lad.rig.root.position.y = 0;
}

const ANIMS = ['idle', 'roll', 'jump', 'bounced'], hitbox = [{ type: 'sphere', size: [R], pos: [0, R, 0], bouncy: true, note: 'the whole ball' }];
export default {
  id: 'ride_ball', label: 'Rollabout', family: 'Rides',
  blurb: 'A big clear ball that Lad runs inside. It has two rubber treads, and the clear dome on each side is a door. It would be a ride like the karts, in place of the Ball form powerup.',
  old: 'fun_shape_ball', // the powerup it would replace
  build: withLad, animate, anims: ANIMS, hitbox, variants: Object.keys(PAINTS).map((c) => ({ label: c[0].toUpperCase() + c.slice(1), opts: { color: c } })),
  views: [{ label: 'Lad inside' }, { label: 'Empty', build: (o) => ball(o).bake(), animate, anims: ANIMS }, { label: 'Getting in', build: withLad, animate: getIn, anims: ['get in'] }],
  bounce: 'The ball squashes at the floor and wobbles back.',
  notes: 'Rolls with radius 1.35: roll.rotation.x += distance / 1.35, and the ball turns to face the way it goes, so the treads stay left and right. Doors: doorR/doorL.rotation.z, +-1.75 is open. Palette: tread and pale panels.',
};
