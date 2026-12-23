// Shield Bubble. The pickup is a clear soap bubble with a chubby shield inside. Cast, it is one big clean bubble round Pip.
//   spellBubble(M, parent)  the pickup        shieldBubble()  the big bubble; drive it with setBubble(b, { ... })
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
const F32 = THREE.Float32BufferAttribute;

// ---------- the soap film, the same for both bubbles. f = 0 in the middle .. 1 at the outline; q = the surface seen from the eye, -1..1
const SOAP = `
  uniform float uAlpha, uRim; vec4 acc = vec4(0.0);
  void lay(vec3 c, float a) { acc = vec4(c * a + acc.rgb * (1.0 - a), a + acc.a * (1.0 - a)); }
  float bean(vec2 q, float ang, float rad, float len, float w, float soft) { // a fat soft dash that follows the outline
    float a = atan(q.y, q.x) - ang; a = mod(a + 3.14159, 6.28318) - 3.14159; a = clamp(a, -len, len) + ang; return 1.0 - smoothstep(w - soft, w + soft, length(q - rad * vec2(cos(a), sin(a)))); }
  void soap(float f, vec2 q, float cover) {
    float k = pow(smoothstep(0.12, 0.95, f), 1.5);
    lay(mix(vec3(0.62, 0.88, 1.0), vec3(0.03, 0.30, 0.92), smoothstep(0.2, 0.85, f)), 0.05 + uRim * k);
    lay(vec3(1.0), 0.88 * bean(q, 2.32, 0.76, 0.24, 0.07, 0.045));
    lay(vec3(1.0), 0.34 * bean(q, -0.80, 0.80, 0.30, 0.04, 0.05));
    float a = acc.a * cover; if (a < 0.004) discard; gl_FragColor = vec4(acc.rgb / acc.a, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.a = a * uAlpha;
  }`;
const film = (vertexShader, main, u) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: SOAP + main, transparent: true, depthWrite: false, uniforms: Object.fromEntries(Object.entries({ uAlpha: 1, uRim: 0.72, ...u }).map(([k, v]) => [k, { value: v }])) });

// ---------- the pickup
const MR = 0.34, MY = 0.6; // radius and height of the small bubble
// the small bubble is a perfect ball seen from any side, so it is one square that faces the eye, laid just in front of the shield
const smallFilm = () => film(`varying vec2 vQ; void main() { vQ = position.xy / ${MR}; float s = length(modelMatrix[1].xyz); vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 e = normalize(-c.xyz), r = normalize(cross(vec3(0.0, 1.0, 0.0), e)), u = cross(e, r); float d = length(c.xyz), k = max(0.1, 1.0 - ${MR} * s / d);
    gl_Position = projectionMatrix * vec4((c.xyz + (r * position.x + u * position.y) * s) * k, 1.0); }`, // same place in the picture, only nearer
  'varying vec2 vQ; void main() { float r = length(vQ), w = fwidth(r); if (r > 1.0) discard; soap(1.0 - sqrt(max(0.0, 1.0 - r * r)), vQ, 1.0 - smoothstep(1.0 - 1.5 * w, 1.0, r)); }', {});

// half outline of the shield: a gently arched top, a round shoulder, a full side, a blunt tip. [x, y, direction it faces in degrees]
const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n }, (_, i) => { const d = mix(a0, a1, i / (n - 1)), a = d * TAU / 360; return [cx + r * Math.cos(a), cy + r * Math.sin(a), d]; });
const side = (n) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t, a = [0.198, 0.12], b = [0.2, -0.085], c = [0.026, -0.226], at = (k) => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k], to = (k) => u * (b[k] - a[k]) + t * (c[k] - b[k]); return [at(0), at(1), Math.atan2(to(0), -to(1)) * 360 / TAU]; });
const OUT = [[0, 0.208, 90], [0.075, 0.198, 80], ...arc(0.14, 0.125, 0.058, 74, 2, 4), ...side(5), [0, -0.238, -90]];
const SECT = [[0, 0, 0], [0.012, 0.034, 40], [0.046, 0.056, 87]]; // [in from the edge, how thick, how far it leans to the front]
export function shieldGeo(left, right) { // two halves that share the middle line, so the colours meet cleanly
  const p = [], q = [], c = [], idx = [], col = new THREE.Color(), n = OUT.length, rad = TAU / 360;
  for (const side of [1, -1]) for (const [sx, hex] of [[1, right], [-1, left]]) {
    const base = p.length / 3, turn = side * sx > 0, tri = (a, b, d) => (turn ? idx.push(base + a, base + b, base + d) : idx.push(base + a, base + d, base + b)); col.set(hex);
    const put = (x, y, z, nx, ny, nz) => { p.push(x * sx, y, z * side); q.push(nx * sx, ny, nz * side); c.push(col.r, col.g, col.b); };
    for (const [w, z, lean] of SECT) for (const [x, y, d] of OUT) { const nx = Math.cos(d * rad), ny = Math.sin(d * rad), k = Math.cos(lean * rad); put(Math.max(0, x - nx * w), y - ny * w, z, nx * k, ny * k, Math.sin(lean * rad)); }
    put(0, 0.03, 0.064, 0, 0, 1);
    for (let j = 0; j < SECT.length; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1; if (j < SECT.length - 1) { tri(a, a + n, b); tri(b, a + n, b + n); } else tri(a, SECT.length * n, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(p, 3)); g.setAttribute('normal', new F32(q, 3)); g.setAttribute('color', new F32(c, 3)); g.setIndex(idx); return g;
}
export function spellBubble(M, parent) {
  const spin = M.joint('spin', parent, [0, 0, 0]);
  M.add(shieldGeo('#fff3d8', '#1268f4'), K.mat('#ffffff', { finish: 'rubber', env: 0.05, spec: 0.4, sharp: 40, rim: 0.05, vertexColors: true, emissive: '#6a5e50', glow: 0.32 }), spin, { name: 'shield', receive: false });
  return M.add(new THREE.PlaneGeometry(MR * 2, MR * 2), smallFilm(), parent, { name: 'bubble', order: 3, receive: false });
}
function buildField() { const M = new K.Model('spell_shield_bubble'); spellBubble(M, M.joint('float', null, [0, MY, 0])); return M.bake(); }
function animateField(g, t) { const J = g.userData.model.rest(); J.float.position.y += 0.05 * Math.sin(t * 2); J.spin.rotation.y = t * 1.1; }

// ---------- the big bubble, standing on y = 0 with Pip in the middle
const R_GAME = 1.15, AX = V3(1.24, 1.47, 1.24), CY = 1.24, HIT = V3(1, 0.12, -0.25).normalize();
const VERT = `
  varying vec3 vN, vV; uniform vec3 uC, uAx, uHit; uniform float uS, uT, uWob, uDent, uFloor; uniform vec2 uLean;
  vec3 shape(vec3 d) {
    float a = acos(clamp(dot(d, uHit), -1.0, 1.0)), r = 1.0 + uWob * (sin(d.y * 2.4 + uT * 2.0) + sin(d.x * 2.2 - uT * 1.6 + d.z * 1.7)) - uDent * exp(-a * a / 0.22);
    vec3 p = uC + d * r * uAx * uS; p.xz += uLean * (p.y - uC.y);
    float k = 0.16 * uS, h = max(k - abs(p.y - uFloor), 0.0) / k; p.y = max(p.y, uFloor) + h * h * k * 0.25; return p; // a soft flat foot on the ground
  }
  void main() {
    vec3 e = normalize(((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - uC) / uAx), s = normalize(cross(abs(e.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0), e)); // the dome turns to the eye
    vec3 d = normalize(s * position.x + cross(e, s) * position.y + e * position.z), t = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(d, t), p = shape(d);
    vec3 n = cross(shape(normalize(d + t * 0.03)) - p, shape(normalize(d + b * 0.03)) - p); n = length(n) > 1e-9 ? normalize(n) : d; n *= dot(n, d) < 0.0 ? -1.0 : 1.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * n; vV = -mv.xyz; gl_Position = projectionMatrix * mv;
  }`;
const MAIN = `varying vec3 vN, vV; void main() { vec3 V = normalize(vV), N = normalize(vN), r = normalize(cross(vec3(0.0, 1.0, 0.0), V)); soap(1.0 - clamp(dot(N, V), 0.0, 1.0), vec2(dot(N, r), dot(N, cross(V, r))), 1.0); }`;
// only the half that faces the eye is ever drawn, so that is all there is: a dome with an even 40-sided outline
function domeGeo(seg = 40, polar = [0.5, 0.95, 1.25, 1.45, 1.7]) {
  const p = [0, 0, 1], idx = []; for (const a of polar) for (let i = 0; i < seg; i++) { const b = i / seg * TAU; p.push(Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)); }
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; idx.push(0, 1 + i, 1 + j); for (let k = 0; k < polar.length - 1; k++) { const o = 1 + k * seg; idx.push(o + i, o + seg + i, o + j, o + j, o + seg + i, o + seg + j); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(p, 3)); g.setIndex(idx); return g;
}
export function shieldBubble() {
  const m = new THREE.Mesh(domeGeo(), film(VERT, MAIN, { uC: V3(0, CY, 0), uAx: AX, uHit: HIT, uS: 1, uT: 0, uWob: 0, uDent: 0, uFloor: 0.02, uLean: new THREE.Vector2() }));
  m.geometry.boundingBox = new THREE.Box3(V3(-AX.x, 0, -AX.z), V3(AX.x, CY + AX.y, AX.z)); m.name = 'shieldBubble'; m.renderOrder = 4; m.frustumCulled = false; return m;
}
export function setBubble(b, { t = 0, size = 1, alpha = 1, at = CY, wob = 0.006, dent = 0, lean = 0, ground = 0.02 } = {}) {
  const u = b.material.uniforms; b.visible = alpha > 0.01 && size > 0.01; u.uT.value = t; u.uS.value = size; u.uAlpha.value = alpha; u.uC.value.set(0, at, 0); u.uWob.value = wob; u.uDent.value = dent; u.uLean.value.set(0, lean); u.uFloor.value = ground;
}

function buildAround() { const g = new THREE.Group(), pip = makePip(), b = shieldBubble(); g.add(pip.root, b); g.userData = { pip, b }; return g; }
function animateAround(g, t, { anim = 'idle', dt = 1 / 60 }) {
  const { pip, b } = g.userData, J = pip.rig.J; pip.pose(t, 'stand', dt);
  if (anim === 'appear') { // grows from his middle, a little too far, and settles
    const u = t % 2.4, k = clamp((u - 0.15) / 0.5, 0, 1) - 1, size = u < 0.15 ? 0 : 1 + 2.4 * k * k * k + 1.4 * k * k, j = K.jelly(u - 0.6, 2.2, 4);
    return setBubble(b, { t, size, at: mix(1.0, CY, clamp(size, 0, 1)), wob: 0.006 + 0.012 * Math.abs(j), alpha: sstep(0, 0.35, size) * (1 - sstep(2.15, 2.38, u)) });
  }
  if (anim === 'hit') { // one soft dent that springs back
    const u = t % 1.8, a = u - 0.3, f = a > 0 ? Math.exp(-a * 6) * sstep(0, 0.06, a) : 0;
    setBubble(b, { t, dent: a > 0 ? 0.5 * Math.exp(-a * 4) * Math.max(Math.cos(a * 11), 0.3 * Math.cos(a * 11)) * sstep(0, 0.07, a) : 0, wob: 0.006 + (a > 0 ? 0.012 * Math.exp(-a * 2.5) : 0) });
    J.spine.rotation.z += f * 0.1; J.head.rotation.z += f * 0.1; J.armL.rotation.z -= f * 0.4; J.armR.rotation.z += f * 0.4; return;
  }
  if (anim === 'pop') { // swells a touch, then is gone in a tenth of a second
    const u = t % 2, a = u - 0.5, q = sstep(0.1, 0.5, u); let size = 1 + 0.05 * q, alpha = 1;
    if (a > 0) { size += 0.22 * (1 - Math.exp(-a * 18)); alpha = 1 - sstep(0, 0.13, a); } if (u > 1.6) { size = 1; alpha = sstep(1.65, 1.95, u); }
    return setBubble(b, { t, size, at: CY * size, alpha, wob: 0.006 });
  }
  setBubble(b, { t, wob: 0.008 });
}

const SPHERE = [{ type: 'sphere', size: [R_GAME], pos: [0, R_GAME, 0], sensor: true, note: 'the game radius, 1.15 m' }];
export default {
  id: 'spell_shield_bubble', label: 'Shield Bubble', family: 'Spells', old: 'spell_shield_bubble',
  blurb: 'A soap bubble with a little blue shield inside; cast it and one big clear bubble protects Pip.',
  build: buildField, animate: animateField, anims: ['idle'], ground: 'grass',
  hitbox: [{ type: 'cylinder', size: [0.55, 1.3], sensor: true, note: 'collect sensor, same as the game now' }],
  views: [
    { label: 'Pickup', build: buildField, animate: animateField, anims: ['idle'], ground: 'grass' },
    { label: 'Around Pip', build: buildAround, animate: animateAround, anims: ['idle', 'appear', 'hit', 'pop'], ground: 'grass', hitbox: SPHERE },
  ],
  notes: 'shieldBubble() replaces shell and rim in magic.js shield_bubble; setBubble(b, { t, size, alpha, at, wob, dent, lean, ground }) drives it. Put it at Pip\'s feet, not 0.95 m up. It is drawn 1.24 m in radius and about 2.7 m tall so it clears his hat. '
    + 'Pass ground: -9 in the air. No node is looked up by name.',
};
