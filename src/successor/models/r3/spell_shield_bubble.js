// Shield Bubble. The pickup is a scroll from _spells_scroll.js; the rest of this file is the spell when cast: one big soap film round Pip that is secretly a shield.
//   shieldBubble()            the bubble: stand it at Pip's feet        setBubble(b, { ... })   drives all of it; see the list above setBubble
// One mesh holds the far side and the near side of the film, far side first, so Pip always sits between them. One more small mesh, the droplets, is only drawn for a moment.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { scroll, idle, collect, HITBOX } from './_spells_scroll.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
const F32 = THREE.Float32BufferAttribute;

// ---------- size. A little taller than wide, so it clears his bobble; it stands on the floor and stops there
const R_GAME = 1.15, AX = V3(1.3, 1.42, 1.3), CY = 1.3;

// ---------- the colours of the film, one loop of a strip: the hues a soap film really runs through, kept to a sweet few
const STRIP = ['#2f86ff', '#5a6bff', '#a45cf6', '#ff6fc0', '#ff9f9a', '#ffd873', '#8ff0b8', '#3fd2f2'];
let strip = null;
function stripTex() {
  if (strip) return strip; const n = 64, d = new Uint8Array(n * 4), A = new THREE.Color(), B = new THREE.Color();
  for (let i = 0; i < n; i++) { const x = i / n * STRIP.length, k = Math.floor(x); A.set(STRIP[k]).lerp(B.set(STRIP[(k + 1) % STRIP.length]), x - k).convertLinearToSRGB(); d.set([A.r * 255, A.g * 255, A.b * 255, 255], i * 4); }
  strip = new THREE.DataTexture(d, n, 1); strip.colorSpace = THREE.SRGBColorSpace; strip.wrapS = THREE.RepeatWrapping; strip.minFilter = strip.magFilter = THREE.LinearFilter; strip.needsUpdate = true; return strip;
}
const C = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

// ---------- shared by both shaders: where the film is, and the shield drawn round the struck point
const COMMON = `
  uniform vec3 uC, uAx, uHit; uniform float uT, uWob, uDent, uRing, uFloor, uSwell; uniform vec2 uLean;
  float ringAt() { return uRing * 2.9; }                                      // how far the ripple has run, in radians over the film
  float ringK() { return uRing > 0.0 && uRing < 1.0 ? (1.0 - uRing) * (1.0 - uRing) : 0.0; }
  vec3 shape(vec3 d) {
    float a = acos(clamp(dot(d, uHit), -1.0, 1.0)), w = (a - ringAt()) / 0.2;
    float r = 1.0 + uWob * (sin(d.y * 2.4 + uT * 2.0) + sin(d.x * 2.2 - uT * 1.6 + d.z * 1.7)) - uDent * exp(-a * a / 0.2) + ringK() * 0.07 * exp(-w * w);
    vec3 p = uC + d * r * uAx * uSwell; p.xz += uLean * (p.y - uC.y);
    float k = 0.14, h = max(k - abs(p.y - uFloor), 0.0) / k; p.y = max(p.y, uFloor) + h * h * k * 0.25; return p; // a soft flat foot on the ground
  }`;
const VERT = COMMON + `
  varying vec3 vN, vV, vD; varying float vUp, vNear;
  void main() {
    vec3 eye = ((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - uC) / uAx, e = normalize(eye), s = normalize(cross(abs(e.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0), e)); // the grid turns to the eye, so its outline is always round
    vec3 d = normalize(s * position.x + cross(e, s) * position.y + e * position.z), t = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(d, t), p = shape(d);
    vec3 n = cross(shape(normalize(d + t * 0.03)) - p, shape(normalize(d + b * 0.03)) - p); n = length(n) > 1e-9 ? normalize(n) : d; n *= dot(n, d) < 0.0 ? -1.0 : 1.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * n; vV = -mv.xyz; vD = d; vUp = p.y - uFloor; vNear = smoothstep(1.05, 1.5, length(eye)); gl_Position = projectionMatrix * mv;
  }`;
const SEEDS = [[0.85, 0.12, 0.42], [-0.93, 0.3, 0.2], [0.1, -0.35, -0.93], [-0.35, 0.8, -0.5], [-0.3, -0.45, 0.84], [0.25, 0.85, 0.5], [0.62, -0.72, -0.1]].map((v) => V3(...v).normalize()); // where the film tears; the first is the struck point
const FRAG = COMMON + `
  uniform sampler2D uStrip; uniform float uAlpha, uCrest, uRise, uPop, uWear, uHoop; uniform vec3 uSeed[7];
  varying vec3 vN, vV, vD; varying float vUp, vNear; vec4 acc = vec4(0.0);
  void lay(vec3 c, float a) { a = clamp(a, 0.0, 1.0); acc = vec4(c * a + acc.rgb * (1.0 - a), a + acc.a * (1.0 - a)); }
  float smax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
  float heater(vec2 q, float soft) { // distance to the outline of a shield: a peaked top, full sides, one point below; about 0.8 to each side
    float x = abs(q.x), side = length(vec2(x + 0.915, q.y - 0.42)) - 1.715, u = clamp(1.0 - x / 0.8, 0.0, 1.0), top = q.y - (0.6 + 0.2 * u * u); return smax(side, top, soft); }
  float pane(vec2 q) { // a window of four panes, bent along the outline, its middle up and to the left
    float r = length(q), a = atan(q.y * -0.683 - q.x * 0.731, q.x * -0.683 + q.y * 0.731); vec2 p = vec2(a / 0.34, (r - 0.735) / 0.125); p.x *= mix(1.15, 0.92, smoothstep(-1.0, 1.0, p.y));
    vec2 c = abs(abs(p) - vec2(0.53, 0.56)) - vec2(0.30, 0.26); float d = length(max(c, 0.0)) - 0.17, w = clamp(fwidth(p.y), 0.02, 0.5); return 1.0 - smoothstep(-w, w * 0.6, d); }
  void main() {
    vec3 V = normalize(vV), N = normalize(vN), d = normalize(vD); bool far = !gl_FrontFacing; if (far) N = -N; float nv = clamp(dot(N, V), 0.0, 1.0), r = sqrt(1.0 - nv * nv), near = far ? 0.0 : 1.0;
    vec3 X = normalize(cross(vec3(0.0, 1.0, 0.0), V)); vec2 q = vec2(dot(N, X), dot(N, cross(V, X))); // the film as the eye sees it, -1..1 both ways
    float lip = 0.0, glow = 0.0;
    if (uRise < 1.0) { // drawn up from the ground behind a hoop of light
      float h = mix(-1.0, 1.04, uRise) - d.y + 0.03 * sin(atan(d.z, d.x) * 3.0 + uT * 11.0) * (1.0 - uRise); if (h < 0.0) discard; lip = 1.0 - smoothstep(0.045, 0.07, h); glow = 0.5 * (1.0 - smoothstep(0.0, 0.4, h)); }
    if (uPop > 0.0) { // holes open in seven places and eat towards each other; a few rags are left, then nothing
      float m = 9.0; for (int i = 0; i < 7; i++) m = min(m, acos(clamp(dot(d, uSeed[i]), -1.0, 1.0)) - (uPop * 1.15 - (i == 0 ? 0.0 : 0.06 + float(i) * 0.03)));
      m += 0.045 * sin(d.x * 11.0 + d.y * 7.0) * sin(d.z * 10.0 - d.y * 6.0); if (m < 0.0) discard; lip = 1.0 - smoothstep(0.022, 0.045, m); glow = 0.22 * (1.0 - smoothstep(0.0, 0.25, m)); }
    // where the ripple is
    vec3 up = abs(uHit.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0), hr = normalize(cross(up, uHit)), hu = cross(uHit, hr); float ang = acos(clamp(dot(d, uHit), -1.0, 1.0)); vec2 sp = vec2(dot(d, hr), dot(d, hu)); sp *= ang / max(length(sp), 1e-4) / 0.42;
    float rk = ringK(), run = ringAt() / 0.42, s = mix(heater(sp, 0.25), length(sp) - 0.85, smoothstep(0.8, 3.5, run)) - run;
    // the film: clear in the middle, then ribbons of colour that wander, a deeper edge, one fine bright line
    vec3 w = d * vec3(1.6, 2.8, 1.6) + 0.6 * sin(d.yzx * 3.1 + uT * vec3(0.5, 0.37, 0.43)); float flow = sin(w.x + 1.3 * sin(w.y + uT * 0.3)) + sin(w.z * 1.2 - w.y - uT * 0.25);
    float hue = 0.8 + (r - 0.62) * 1.25 + flow * 0.21 + 0.05 * sin(uT * 0.7) + uWear * 0.3 + rk * 0.5 * exp(-s * s * 1.5), low = smoothstep(0.15, 0.8, vUp), zone = smoothstep(0.66, 0.97, r) * mix(0.1, 1.0, smoothstep(0.3, 1.2, vUp)), lamp = clamp(0.5 + 0.62 * dot(q, vec2(-0.68, 0.73)), 0.0, 1.0);
    vec3 soap = texture2D(uStrip, vec2(hue, 0.5)).rgb; soap = mix(soap, ${C('#ff6f8e')}, uWear * 0.35);
    lay(${C('#c9efff')}, 0.04 + 0.05 * near * low * smoothstep(0.3, 0.8, r)); lay(soap, zone * mix(0.3, 0.72, near)); lay(mix(${C('#3558e8')}, ${C('#d8408e')}, uWear), near * low * 0.5 * smoothstep(0.88, 0.985, r) * (1.0 - 0.6 * lamp));
    lay(${C('#f4fcff')}, near * low * smoothstep(0.978 - 0.012 * lamp, 0.988, r) * (0.35 + 0.65 * lamp));
    lay(vec3(1.0), uHoop > -1.2 ? 0.55 * zone * (1.0 - smoothstep(0.0, 0.07, abs(d.y - uHoop))) : 0.0);
    if (uCrest > 0.0) { // the shield itself, seen only where it was struck
      float h = heater(sp / (1.0 + 0.35 * exp(-uRing * 22.0)), 0.12), a = max(fwidth(h), 0.004), k = uCrest * mix(0.55, 1.0, near), fill = k * (0.35 + 0.65 * uCrest) * 0.95; float down = smoothstep(0.55, -0.8, sp.y), side = smoothstep(-a, a, sp.x);
      // the shield of the scroll: a white glint round it, a gold rim, a red field in two halves
      lay(${C('#fdfdff')}, k * (1.0 - smoothstep(0.03, 0.03 + a, h))); lay(${C('#7a2a28')}, fill * (1.0 - smoothstep(-0.045 - a, -0.045, h)));
      lay(mix(${C('#ffe05a')}, ${C('#f7981c')}, down), fill * (1.0 - smoothstep(-0.085 - a, -0.085, h))); lay(${C('#fff5b4')}, fill * (1.0 - smoothstep(0.0, a, abs(h + 0.115) - 0.014)) * smoothstep(-0.1, 0.4, sp.y - sp.x * 0.7));
      lay(${C('#8c1f2c')}, fill * (1.0 - smoothstep(-0.235 - a, -0.235, h))); lay(mix(mix(${C('#ff6a58')}, ${C('#d9303c')}, side), mix(${C('#e53a3a')}, ${C('#a81f38')}, side), down), fill * (1.0 - smoothstep(-0.265 - a, -0.265, h - 0.03 * smoothstep(0.1, 0.5, sp.y)))); }
    if (rk > 0.0) { float b = max(0.0, 1.0 - abs(s) / (0.13 + run * 0.03)), c = max(0.0, 1.0 - abs(s + 0.34 + run * 0.12) / (0.08 + run * 0.02)); lay(vec3(1.0), sqrt(rk) * mix(0.45, 1.0, zone) * (0.95 * b * b * (3.0 - 2.0 * b) + 0.5 * c) * mix(0.5, 1.0, near)); }
    // daylight from a window, and its small upside-down twin on the far side
    lay(vec3(1.0), mix(0.3 * pane(q * 1.12), 0.94 * pane(q), near) * low);
    lay(${C('#dff6ff')}, glow); lay(vec3(1.0), lip);
    float a = acc.a * uAlpha * vNear * smoothstep(0.0, 0.1, vUp + 0.02); if (a < 0.004) discard; gl_FragColor = vec4(acc.rgb / acc.a, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.a = a;
  }`;

// the whole ball as rings round the line of sight, far side first; rings are close together at the outline
function filmGeo(seg = 72, polar = [2.75, 2.35, 2.0, 1.78, 1.64, 1.55, 1.47, 1.38, 1.24, 1.05, 0.82, 0.55, 0.28]) {
  const p = [0, 0, -1], idx = []; for (const a of polar) for (let i = 0; i < seg; i++) { const b = i / seg * TAU; p.push(Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)); } p.push(0, 0, 1);
  for (let k = 0; k <= polar.length; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, o = 1 + (k - 1) * seg; if (!k) idx.push(0, 1 + j, 1 + i); else if (k === polar.length) idx.push(o + i, o + j, o + seg); else idx.push(o + i, o + j, o + seg + i, o + j, o + seg + j, o + seg + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(p, 3)); g.setIndex(idx); return g;
}

// ---------- the droplets: little bubbles flung off the film, all in one mesh of squares that face the eye. clock 0..1
const DROPS = 18;
function dropGeo() {
  const r = K.rng(11), p = [], n = [], u = [], idx = [];
  for (let i = 0; i < DROPS; i++) { const y = 1 - 2 * (i + 0.5) / DROPS, a = i * 2.39996 + r() * 0.5, k = Math.sqrt(1 - y * y), size = i % 3 ? mix(0.03, 0.055, r()) : mix(0.075, 0.11, r()), pace = mix(0.6, 1.25, r()); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x, z, 0); n.push(k * Math.cos(a), y, k * Math.sin(a)); u.push(size, pace); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(p, 3)); g.setAttribute('normal', new F32(n, 3)); g.setAttribute('uv', new F32(u, 2)); g.setIndex(idx); return g;
}
const dropMat = (u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: u.uC, uAx: u.uAx, uHit: u.uHit, uFloor: u.uFloor, uSwell: u.uSwell, uAlpha: u.uAlpha, uDrops: { value: 0 }, uOne: { value: 0 } },
  vertexShader: `uniform vec3 uC, uAx, uHit; uniform float uDrops, uOne, uFloor, uSwell; varying vec2 vQ; varying float vPx;
  void main() { vQ = position.xy; float k = uDrops, go = 1.0 - (1.0 - k) * (1.0 - k); vec3 way = normalize(mix(normal, uHit * 1.5 + normal, uOne)), at = normalize(mix(normal, uHit + normal * 0.45, uOne));
    vec3 p = uC + at * uAx * uSwell + way * go * uv.y * mix(0.62, 0.85, uOne); p.y += (0.35 * go - 0.75 * k * k) * uv.y; p.y = max(p.y, uFloor + uv.x);
    float s = uv.x * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.55 + 0.25 * fract(uv.y * 7.0), 1.0, k)); vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += position.xy * s * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uAlpha; varying vec2 vQ;
  void main() { float r = length(vQ), w = fwidth(r); if (r > 1.0) discard; float shine = 1.0 - smoothstep(0.2, 0.32, length(vQ - vec2(-0.36, 0.36))); vec3 c = mix(${C('#bfeaff')}, ${C('#3f7bff')}, smoothstep(0.45, 0.8, r)); c = mix(c, vec3(1.0), max(shine, smoothstep(0.8, 0.86, r)));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.a = uAlpha * max(max(0.45, smoothstep(0.4, 0.8, r)), shine) * (1.0 - smoothstep(1.0 - 1.5 * w, 1.0, r)); }` });

export function shieldBubble() {
  const u = { uC: V3(0, CY, 0), uAx: AX.clone(), uHit: SEEDS[0].clone(), uT: 0, uWob: 0, uDent: 0, uRing: 0, uFloor: 0.02, uSwell: 1, uLean: new THREE.Vector2(), uStrip: stripTex(), uAlpha: 1, uCrest: 0, uRise: 1, uPop: 0, uWear: 0, uHoop: -2, uSeed: SEEDS.map((v) => v.clone()) };
  const box = new THREE.Box3(V3(-AX.x, 0, -AX.z), V3(AX.x, CY + AX.y, AX.z)), m = new THREE.Mesh(filmGeo(), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])) }));
  m.material.forceSinglePass = true; m.geometry.boundingBox = box; m.name = 'shieldBubble'; m.renderOrder = 4; m.frustumCulled = false; m.userData.keep = true;
  const drops = new THREE.Mesh(dropGeo(), dropMat(m.material.uniforms)); drops.geometry.boundingBox = box; drops.name = 'droplets'; drops.renderOrder = 5; drops.frustumCulled = false; drops.visible = false; m.add(drops); m.userData.drops = drops; return m;
}
// t       seconds, keeps the film moving               size, alpha, at (height of the middle), wob, dent, lean, ground   as in round 2
// stretch above 0 taller and thinner                   rise    0..1 the film drawn up from the ground
// from    the way the hit came from, a unit vector from the middle of the bubble     crest 0..1 the shield at that point     ring 0..1 the ripple's run
// pop     0..1 the film torn away                      drops   0..1 the droplets' flight, 0 = none; spray: true = from the struck point only
// wear    0..1 rosier film, for the last hit left       warn    0..1 it breathes thin and full: nearly over
// hoop    -1..1 height of the ring of light, -2 = none
export function setBubble(b, { t = 0, size = 1, alpha = 1, at = CY, wob = 0.006, dent = 0, lean = 0, ground = 0.02, stretch = 0, rise = 1, crest = 0, ring = 0, from = SEEDS[0], pop = 0, drops = 0, spray = false, wear = 0, warn = 0, hoop = -2 } = {}) {
  const u = b.material.uniforms, d = b.userData.drops, on = drops > 0 && drops < 1; b.visible = alpha > 0.01 && size > 0.01 && (rise > 0 || on); if (warn) { alpha *= 1 - warn * (0.35 + 0.35 * Math.sin(t * 16)); wob += 0.006 * warn; }
  u.uT.value = t; u.uSwell.value = size; u.uAlpha.value = alpha; u.uC.value.set(0, at + AX.y * stretch, 0); u.uWob.value = wob; u.uDent.value = dent; u.uLean.value.set(0, lean); u.uFloor.value = ground;
  u.uAx.value.set(AX.x * (1 - stretch * 0.5), AX.y * (1 + stretch), AX.z * (1 - stretch * 0.5)); u.uRise.value = rise; u.uCrest.value = crest; u.uRing.value = ring; u.uHit.value.copy(from).normalize(); u.uSeed.value[0].copy(u.uHit.value); u.uPop.value = pop; u.uWear.value = wear; u.uHoop.value = hoop;
  d.visible = on; d.material.uniforms.uDrops.value = drops; d.material.uniforms.uOne.value = spray ? 1 : 0; b.geometry.setDrawRange(0, pop >= 1 ? 0 : Infinity);
}
// The four moments, as settings for setBubble. a = seconds since it began: setBubble(b, { t, ...hitAt(a), from })
export const APPEAR = 1.1, HIT = 1, POP = 0.75;
const spring = (a, hz, fade) => (a > 0 ? Math.sin(a * hz * TAU) * Math.exp(-a * fade) : 0);
export const idleAt = (t) => { const k = (t % 4.2) / 1.5; return { wob: 0.008, stretch: 0.008 * Math.sin(t * 1.9), hoop: k < 1 ? mix(-1.05, 1.05, K.ease(k)) : -2 }; };
export function appearAt(a) { // drawn up behind a hoop, closes over his head with a snap, bounces once or twice
  const c = a - 0.42; return { rise: clamp(1 - Math.pow(1 - clamp(a / 0.42, 0, 1), 1.6), 0, 1), stretch: 0.1 * sstep(0, 0.42, a) * (c < 0 ? 1 : 0) + (c > 0 ? 0.1 * Math.cos(c * 2.6 * TAU) * Math.exp(-c * 6) : 0), wob: 0.006 + (c > 0 ? 0.014 * Math.exp(-c * 4) : 0) };
}
export function hitAt(a) { // the crest flashes, the blow runs over the film as rings that start in the crest's own shape
  if (a <= 0) return {}; return { crest: sstep(0, 0.04, a) * (1 - sstep(0.2, 0.5, a)), ring: clamp(a / 0.62, 0, 1), dent: 0.17 * Math.cos(Math.min(a, 0.75) * 12) * Math.exp(-a * 6.5) * sstep(0, 0.05, a), wob: 0.006 + 0.014 * Math.exp(-a * 3), stretch: 0.03 * spring(a, 2.6, 5), drops: a / 0.5, spray: true };
}
export function popAt(a) { // the film tears from the struck point; rags and droplets fly
  if (a <= 0) return {}; const k = clamp(a / 0.3, 0, 1); return { pop: 0.12 + 0.88 * k, size: 1 + 0.16 * (1 - Math.pow(1 - k, 2)), drops: (a - 0.05) / 0.65, wob: 0.016 };
}

// ---------- view 0: the pickup is a scroll
const SPELL = { id: 'shield_bubble', school: 'dawn', type: 'ward' };
const buildField = (o = {}) => scroll({ ...SPELL, face: o.face || 'spell' });
const animField = (g, t, { anim = 'idle' } = {}) => (anim === 'collect' ? collect(g, t % 1.8) : idle(g, t));

// ---------- view 1: round Pip
function buildAround() { const g = new THREE.Group(), pip = makePip(), b = shieldBubble(); g.add(pip.root, b); g.userData = { pip, b }; return g; }
function animAround(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { pip, b } = g.userData, J = pip.rig.J; pip.pose(t, 'stand', dt);
  const arms = (out, fore) => { J.armL.rotation.z -= out; J.armR.rotation.z += out; J.foreL.rotation.x -= fore; J.foreR.rotation.x -= fore; };
  if (anim === 'appear') { const a = t % 2.4 - 0.25, k = sstep(-0.2, 0, a) * (1 - sstep(0.5, 0.85, a)), up = sstep(-0.02, 0.35, a); arms(k * mix(0.15, 1.05, up), k * 0.3); J.spine.rotation.x += k * mix(0.12, -0.08, up); J.head.rotation.x -= k * 0.12 * up; setBubble(b, { t, ...appearAt(a), alpha: a < 0 ? 0 : 1 - sstep(1.85, 2.1, a) }); return; }
  if (anim === 'hit') { const a = t % 2 - 0.25, f = a > 0 ? sstep(0, 0.05, a) * Math.exp(-a * 5) : 0; J.spine.rotation.z += f * 0.16; J.spine.rotation.x -= f * 0.06; J.head.rotation.z += f * 0.14; arms(f * 0.5, f * 0.3); setBubble(b, { t, ...hitAt(a), wear: sstep(0, 0.4, a) * (1 - sstep(1.45, 1.75, a)) }); return; }
  if (anim === 'pop') { const a = t % 2 - 0.25, f = a > 0 ? sstep(0, 0.06, a) * Math.exp(-a * 4) : 0; arms(f * 0.55, f * 0.4); J.head.rotation.x -= f * 0.12; setBubble(b, a < 1.2 ? { t, wear: 1, ...popAt(a) } : { t, wear: 1, alpha: sstep(1.45, 1.75, a) }); return; }
  setBubble(b, { t, ...idleAt(t) });
}

export default {
  id: 'spell_shield_bubble', label: 'Shield Bubble', family: 'Spells', old: 'spell_shield_bubble',
  blurb: 'A magic scroll with a shield in a bubble painted on it. Cast, a soap film closes round Pip. The shield from the scroll flashes on it wherever it is hit.',
  build: buildField, anims: ['idle', 'collect'], animate: animField, hitbox: HITBOX,
  variants: [{ label: 'Spell' }, { label: 'Only the school shows', opts: { face: 'school' } }, { label: 'Mystery', opts: { face: 'mystery' } }],
  views: [
    { label: 'The scroll' },
    { label: 'Around Pip', build: buildAround, animate: animAround, anims: ['idle', 'appear', 'hit', 'pop'], ground: 'grass', hitbox: [{ type: 'sphere', size: [R_GAME], pos: [0, R_GAME, 0], sensor: true, note: 'the game radius, 1.15 m' }] },
  ],
  notes: 'Pickup: see _spells_scroll.js. In magic.js shield_bubble, shieldBubble() replaces shell and rim. Add it to the scene at Pip\'s feet, not 0.95 m up; it is 2.6 m wide and 2.7 m tall so it clears his bobble. Every frame: setBubble(b, { t, ...idleAt(t) }), and for a moment '
    + '...appearAt(a), ...hitAt(a) with `from`, or ...popAt(a), where a is seconds since it began (APPEAR, HIT, POP seconds long). `from` is a unit vector from the middle of the bubble towards the attacker. wear: 1 when one hit is left. warn: 1 for the last 2 seconds, in place of the old blinking. ground: -9 in the air. '
    + 'hitAt and popAt bring their own droplets, so drop the old bubble and ring particles. One draw, two while droplets fly. It fades out by itself when the camera comes inside. It ignores fog.',
};
