// The Rollabout, shared by the gallery (r3/ride_ball.js) and the game (src/parts/ride_ball.js). Rollabout: a big clear ball that Lad runs inside. Two rubber treads, one each side of a wide clear window, so nothing passes in front of him
// from behind or from the side; the clear side domes are its doors. The glass is drawn from the eye, so its shine stays put while the ball turns.
import * as K from '../kit.js';
const { V3, THREE, TAU, mix } = K;
export const R = 1.35;                       // the glass, and the radius it rolls with
const X0 = 0.655, X1 = 0.825, LIFT = 0.06, SEGS = 36; // a tread runs from X0 to X1 out from the middle; X1 is also the edge of the door
export const PAINTS = { blue: ['#2f7de8', '#fff3dc'], violet: ['#8a5be0', '#fff3dc'], green: ['#35b05c', '#fff3dc'] };
export const COLOURS = { tread: PAINTS.blue[0], panel: PAINTS.blue[1], latch: '#ffcd2e' };
export const FLOOR = 0.09; // where flat soles meet the curved glass
const at = (x, r) => Math.sqrt(r * r - x * x); // how far from the axle a ball of radius r is at x

// ---------- glass
export const VERT = 'varying vec3 vN, vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }';
export const FRAG = `varying vec3 vN, vV; vec4 acc = vec4(0.0);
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
  const o = R + LIFT, i = R - 0.03, prof = b ? [[X0, at(X0, i)], [X0, at(X0, o - b)], [X0 + b, at(X0 + b, o)], [X1 - b, at(X1 - b, o)], [X1, at(X1, o - b)], [X1, at(X1, i)]] : [[X0, at(X0, i)], [X0, at(X0, o)], [X1, at(X1, o)], [X1, at(X1, i)]], shade = b ? SHADE : [SHADE[0], SHADE[2], SHADE[4], SHADE[5]];
  const P = [], N = [], C = [], col = [main, pale].map((c) => new THREE.Color(c)), q = V3(), e = V3(), f = V3();
  for (let k = 0; k < prof.length; k++) { const [x0, r0] = prof[k], [x1, r1] = prof[(k + 1) % prof.length], nx = -(r1 - r0), nr = x1 - x0, l = Math.hypot(nx, nr);
    for (let s = 0; s < SEGS; s++) { const c = col[s % 9 < 2 ? 1 : 0], a = s / SEGS * TAU, d = (s + 1) / SEGS * TAU, v = [[x0, r0, a], [x0, r0, d], [x1, r1, d], [x1, r1, a]];
      for (const j of [0, 1, 2, 0, 2, 3]) { const [x, r, w] = v[j]; P.push(x, Math.cos(w) * r, Math.sin(w) * r); N.push(nx / l, Math.cos(w) * nr / l, Math.sin(w) * nr / l); C.push(c.r * shade[k], c.g * shade[k], c.b * shade[k]); } } }
  const g = new THREE.BufferGeometry(), A = (a) => new THREE.Float32BufferAttribute(a, 3); g.setAttribute('position', A(P)); g.setAttribute('normal', A(N)); g.setAttribute('color', A(C)); g.setIndex([...Array(P.length / 3).keys()]);
  q.fromArray(P, 0); e.fromArray(P, 3).sub(q); f.fromArray(P, 6).sub(q); if (e.cross(f).dot(V3().fromArray(N, 0)) < 0) K.flip(g); return K.weld(g);
}

// joints: move (gallery path) > squash (at the floor) > roll (the centre) > doorL, doorR (hinged at the top)
// color names one of the PAINTS; the game passes the maker's own tread, panel and latch
export function ball({ color = 'blue', tread: main = PAINTS[color]?.[0] || color, panel: pale = COLOURS.panel, latch = COLOURS.latch } = {}) {
  const M = new K.Model('ride_ball'), tread = bandGeo(main, pale, X0, X1, LIFT), frame = bandGeo(pale, pale, X1, X1 + 0.06, 0.02, 0), hinge = K.rbox(0.2, 0.09, 0.34, 0.025, 1), rubber = K.mat('#ffffff', { finish: 'satin', vertexColors: true }), clasp = K.rbox(0.09, 0.2, 0.3, 0.03, 1), yel = K.mat(latch, { finish: 'satin' }), hr = at(X1, R);
  M.joint('move'); M.joint('squash', 'move'); M.joint('roll', 'squash', [0, R, 0]);
  M.add(slice(-X0 - 0.02, X0 + 0.02, 7), glass(), 'roll', { name: 'window', order: 3, shadow: false, receive: false });
  const cap = slice(X1 - 0.01, R, 4);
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
