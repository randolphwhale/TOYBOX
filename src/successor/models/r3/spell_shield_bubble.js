// Shield Bubble. The pickup is a scroll from _spells_scroll.js; the rest of this file is the spell when cast: one big plain toy bubble round Lad.
//   shieldBubble()            the bubble: stand it at Lad's feet        setBubble(b, { ... })   drives all of it; see the list above setBubble
// The bubble is a flat graphic on a round shell: a pale rim of even width with one blue tone inside it, a clear middle, one highlight.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { scroll, idle, collect, HITBOX } from './_spells_scroll.js';
import { paperScroll, idlePaper, collectPaper } from './_spells_paper.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
const F32 = THREE.Float32BufferAttribute;

// ---------- size. It clears his bobble and holds his boots; what would be under the floor slides along the line of sight, so the outline stays round
const R_GAME = 1.15, AX = V3(1.3, 1.42, 1.3), CY = 1.3, HIT_FROM = V3(0.85, 0.12, 0.42).normalize();
const PALE = '#def5ff', BLUE = '#4a9ff0', PALE_WARM = '#ffe9d2', BLUE_WARM = '#ff8a55';
const C = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

const VERT = `
  uniform vec3 uC, uAx, uHit; uniform float uT, uWob, uDent, uFloor, uSwell; uniform vec2 uLean; varying vec3 vG, vD; varying float vEye;
  void main() {
    vec3 cam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz, eye = (cam - uC) / (uAx * uSwell), e = normalize(eye), s = normalize(cross(abs(e.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0), e)); // the grid turns to the eye, so its outline is always round
    vec3 d = normalize(s * position.x + cross(e, s) * position.y + e * position.z); float a = acos(clamp(dot(d, uHit), -1.0, 1.0));
    vec3 p = uC + d * uAx * uSwell * (1.0 + uWob * (sin(d.y * 2.4 + uT * 2.0) + sin(d.x * 2.2 - uT * 1.6 + d.z * 1.7)) - uDent * exp(-a * a / 0.4));
    p.xz += uLean * (p.y - uC.y); if (p.y < uFloor && cam.y > uFloor + 0.05) p = mix(cam, p, (cam.y - uFloor) / (cam.y - p.y)); else p.y = max(p.y, uFloor); vG = position; vD = d; vEye = length(eye); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const FRAG = `
  uniform vec3 uHit; uniform float uAlpha, uRing, uRise, uPop, uWear; varying vec3 vG, vD; varying float vEye; vec4 acc = vec4(0.0);
  void lay(vec3 c, float a) { a = clamp(a, 0.0, 1.0); acc = vec4(c * a + acc.rgb * (1.0 - a), a + acc.a * (1.0 - a)); }
  float turn(float a) { return mod(a + ${(Math.PI).toFixed(6)}, ${TAU.toFixed(6)}) - ${(Math.PI).toFixed(6)}; }
  // where the eye sees this point of the shell: r 0 in the middle, 1 on the outline; a = angle from the top, clockwise
  float arc(float r, float a, float mid, float half_, float at, float w) { return length(vec2(max(abs(turn(a - mid)) - half_, 0.0) * at, r - at)) - w; } // a piece of a ring with round ends
  float rim(float r, float a, float at, float w, float cut) {
    if (uPop > 0.0) { float m = 9.0; for (int i = 0; i < 5; i++) { float f = float(i); m = min(m, arc(r, a, f * ${(TAU / 5).toFixed(5)} + 0.35 + 0.16 * sin(f * 2.6), (0.5 + 0.1 * sin(f * 4.1)) * (1.0 - uPop), at, w * (1.0 - 0.5 * uPop))); } return m; }
    return uRise < 1.0 ? arc(r, a, ${Math.PI.toFixed(5)}, uRise * 3.25 - cut, at, w) : abs(r - at) - w; }
  void main() {
    vec3 g = normalize(vG); float D = max(vEye, 1.02), sn = length(g.xy), r = sn * sqrt(D * D - 1.0) / (D - g.z), a = atan(g.x, g.y), px = max(fwidth(r), 0.001);
    bool near = gl_FrontFacing; float whole = uPop > 0.0 ? 0.0 : smoothstep(0.75, 1.0, uRise);
    #define ink(d) (1.0 - smoothstep(-px, px, d))
    if (near) {
      vec3 pale = mix(${C(PALE)}, ${C(PALE_WARM)}, uWear), blue = mix(${C(BLUE)}, ${C(BLUE_WARM)}, uWear);
      lay(pale, 0.07 * whole);
      if (uPop <= 0.0) lay(blue, mix(0.55, 0.8, uWear) * ink(rim(r, a, 0.88, 0.09, 0.09)) * smoothstep(-0.012, 0.012, length(r * vec2(sin(a), cos(a)) - vec2(-0.032, 0.036)) - 0.895)); // the one shade, wider away from the light
      lay(pale, 0.95 * ink(uPop > 0.0 ? rim(r, a, 0.955, 0.042, 0.0) : rim(r, a, 0.97, 0.03, 0.0)));
      lay(vec3(1.0), 0.95 * whole * ink(arc(r, a, -0.8, 0.12, 0.7, 0.085)));
    }
    if (uRing > 0.0 && uRing < 1.0) { // one plain ring, running from the struck point over the shell
      float h = acos(clamp(dot(normalize(vD), uHit), -1.0, 1.0)), w = 0.05 * (1.0 - 0.6 * uRing), f = max(fwidth(h), 0.002); lay(vec3(1.0), (near ? 0.9 : 0.3) * (1.0 - uRing * uRing) * (1.0 - smoothstep(w - f, w + f, abs(h - uRing * 2.4)))); }
    float al = acc.a * uAlpha * smoothstep(1.05, 1.5, vEye); if (al < 0.004) discard; gl_FragColor = vec4(acc.rgb / acc.a, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.a = al;
  }`;

// the ball as rings round the line of sight, far half first. The far half is only drawn while a hit runs over it
const SEG = 48, FAR = [2.7, 2.2, 1.85], NEAR = [Math.PI / 2, 1.49, 1.42, 1.33, 1.18, 0.95, 0.65, 0.32], FAR_N = SEG * 3 * (FAR.length * 2 + 1);
function shellGeo() {
  const polar = [...FAR, ...NEAR], p = [0, 0, -1], idx = []; for (const a of polar) for (let i = 0; i < SEG; i++) { const b = i / SEG * TAU; p.push(Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)); } p.push(0, 0, 1);
  for (let k = 0; k <= polar.length; k++) for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG, o = 1 + (k - 1) * SEG; if (!k) idx.push(0, 1 + j, 1 + i); else if (k === polar.length) idx.push(o + i, o + j, o + SEG); else idx.push(o + i, o + j, o + SEG + i, o + j, o + SEG + j, o + SEG + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(p, 3)); g.setIndex(idx); return g;
}

// ---------- four round drops for the pop, squares that face the eye. [angle from the top, size, how far]
const DROPS = [[-0.38, 0.13, 0.42], [1.06, 0.1, 0.55], [2.12, 0.115, 0.34], [-1.5, 0.085, 0.5]];
function dropGeo() {
  const p = [], u = [], n = [], idx = []; DROPS.forEach(([a, size, way], i) => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x, y, 0); n.push(Math.sin(a), Math.cos(a), 0); u.push(size, way); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(p, 3)); g.setAttribute('normal', new F32(n, 3)); g.setAttribute('uv', new F32(u, 2)); g.setIndex(idx); return g;
}
const dropMat = (u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: u.uC, uAx: u.uAx, uAlpha: u.uAlpha, uWear: u.uWear, uDrops: { value: 0 } },
  vertexShader: `uniform vec3 uC, uAx; uniform float uDrops; varying vec2 vQ;
  void main() { vQ = position.xy; float k = uDrops, go = 1.0 - (1.0 - k) * (1.0 - k), m = length(modelMatrix[1].xyz); vec4 mv = modelViewMatrix * vec4(uC, 1.0);
    mv.xy += m * (normal.xy * (uAx.x + uv.y * go) + position.xy * uv.x * (1.0 - smoothstep(0.6, 1.0, k))); mv.y -= m * 0.2 * k * k; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uAlpha, uWear; varying vec2 vQ;
  void main() { float r = length(vQ), w = fwidth(r); if (r > 1.0) discard; gl_FragColor = vec4(mix(${C(PALE)}, ${C(PALE_WARM)}, uWear), 1.0);
    #include <colorspace_fragment>
    gl_FragColor.a = uAlpha * (1.0 - smoothstep(1.0 - 1.5 * w, 1.0, r)); }` });

export function shieldBubble() {
  const u = { uC: V3(0, CY, 0), uAx: AX.clone(), uHit: HIT_FROM.clone(), uT: 0, uWob: 0, uDent: 0, uRing: 0, uFloor: 0.22, uSwell: 1, uLean: new THREE.Vector2(), uAlpha: 1, uRise: 1, uPop: 0, uWear: 0 };
  const box = new THREE.Box3(V3(-AX.x, 0, -AX.z), V3(AX.x, CY + AX.y, AX.z)), m = new THREE.Mesh(shellGeo(), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])) }));
  m.material.forceSinglePass = true; m.geometry.boundingBox = box; m.name = 'shieldBubble'; m.renderOrder = 4; m.frustumCulled = false; m.userData.keep = true;
  const drops = new THREE.Mesh(dropGeo(), dropMat(m.material.uniforms)); drops.geometry.boundingBox = box; drops.name = 'droplets'; drops.renderOrder = 5; drops.frustumCulled = false; drops.visible = false; m.add(drops); m.userData.drops = drops; return m;
}
// t       seconds, keeps the shell moving              size, alpha, at (height of the middle), wob, dent, lean, ground   as in round 2
// stretch above 0 taller and thinner                   rise    0..1 the rim drawn up from the ground, closing over his head
// from    the way the hit came from, a unit vector from the middle of the bubble     ring    0..1 the run of the one ring
// pop     0..1 the rim in five arcs that shrink away   drops   0..1 the flight of the four drops, 0 = none
// ground  the outline stays above this height, so grass does not cut it; -9 in the air
// wear    0..1 a warm rim, for the last hit left       warn    0..1 it breathes thin and full: nearly over
// crest, hoop and spray are still accepted and do nothing: the painted shield, the ring of light and the spray of a hit are gone
export function setBubble(b, { t = 0, size = 1, alpha = 1, at = CY, wob = 0.005, dent = 0, lean = 0, ground = 0.22, stretch = 0, rise = 1, ring = 0, from = HIT_FROM, pop = 0, drops = 0, wear = 0, warn = 0 } = {}) {
  const u = b.material.uniforms, d = b.userData.drops, on = drops > 0 && drops < 1; b.visible = alpha > 0.01 && size > 0.01 && rise > 0 && (pop < 1 || on); if (warn) alpha *= 1 - warn * (0.35 + 0.35 * Math.sin(t * 16));
  u.uT.value = t; u.uSwell.value = size; u.uAlpha.value = alpha; u.uC.value.set(0, at + AX.y * stretch, 0); u.uWob.value = wob; u.uDent.value = dent; u.uLean.value.set(0, lean); u.uFloor.value = ground;
  u.uAx.value.set(AX.x * (1 - stretch * 0.5), AX.y * (1 + stretch), AX.z * (1 - stretch * 0.5)); u.uRise.value = rise; u.uRing.value = ring; u.uHit.value.copy(from).normalize(); u.uPop.value = pop; u.uWear.value = wear;
  d.visible = on; d.material.uniforms.uDrops.value = drops; if (pop >= 1) b.geometry.setDrawRange(0, 0); else if (ring > 0 && ring < 1) b.geometry.setDrawRange(0, Infinity); else b.geometry.setDrawRange(FAR_N, Infinity);
}
// The four moments, as settings for setBubble. a = seconds since it began: setBubble(b, { t, ...hitAt(a), from })
export const APPEAR = 0.8, HIT = 0.8, POP = 0.3;
export const idleAt = (t) => ({ stretch: 0.01 * Math.sin(t * 1.9) });
export function appearAt(a) { // the rim is drawn up both sides, meets over his head a little too tall, and settles
  const c = a - 0.3; return { rise: K.ease(clamp(a / 0.3, 0, 1)), stretch: c < 0 ? 0.07 * sstep(0.1, 0.3, a) : 0.07 * Math.cos(c * 2.2 * TAU) * Math.exp(-c * 8) };
}
export function hitAt(a) { // a soft dent that springs back, and one ring
  if (a <= 0) return {}; return { ring: clamp(1 - Math.pow(1 - clamp(a / 0.5, 0, 1), 1.5), 0, 1), dent: 0.28 * Math.cos(Math.min(a, 0.8) * 11) * Math.exp(-a * 6) * sstep(0, 0.05, a) };
}
export function popAt(a) { // a quick swell, then the rim breaks into arcs and four drops fly
  if (a <= 0) return {}; const k = clamp((a - 0.07) / 0.2, 0, 1); return { size: 1 + 0.07 * sstep(0, 0.07, a) + 0.1 * (1 - (1 - k) * (1 - k)), pop: k > 0 ? 0.12 + 0.88 * k : 0, drops: (a - 0.07) / 0.23, wob: 0 };
}

// ---------- view 0: the pickup is a scroll
const SPELL = { id: 'shield_bubble', school: 'dawn', type: 'ward' };
const buildField = (o = {}) => (o.wood ? scroll : paperScroll)({ ...SPELL, face: o.face || 'spell', age: o.age }); // wood: the version before, on wooden rollers, kept to compare
const animField = (g, t, { anim = 'idle' } = {}) => { const paper = !!g.userData.paper; if (anim === 'collect') (paper ? collectPaper : collect)(g, t % 1.8); else (paper ? idlePaper : idle)(g, t); };

// ---------- view 1: round Lad
function buildAround() { const g = new THREE.Group(), lad = makeLad(), b = shieldBubble(); g.add(lad.root, b); g.userData = { lad, b }; return g; }
function animAround(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { lad, b } = g.userData, J = lad.rig.J; lad.pose(t, 'stand', dt);
  const arms = (out, fore) => { J.armL.rotation.z -= out; J.armR.rotation.z += out; J.foreL.rotation.x -= fore; J.foreR.rotation.x -= fore; };
  if (anim === 'appear') { const a = t % 2.4 - 0.25, k = sstep(-0.2, 0, a) * (1 - sstep(0.5, 0.85, a)), up = sstep(-0.02, 0.35, a); arms(k * mix(0.15, 1.05, up), k * 0.3); J.spine.rotation.x += k * mix(0.12, -0.08, up); J.head.rotation.x -= k * 0.12 * up; setBubble(b, { t, ...appearAt(a), alpha: a < 0 ? 0 : 1 - sstep(1.85, 2.1, a) }); return; }
  if (anim === 'hit') { const a = t % 2 - 0.25, f = a > 0 ? sstep(0, 0.05, a) * Math.exp(-a * 5) : 0; J.spine.rotation.z += f * 0.16; J.spine.rotation.x -= f * 0.06; J.head.rotation.z += f * 0.14; arms(f * 0.5, f * 0.3); setBubble(b, { t, ...hitAt(a), from: V3(0.95, 0.15, -0.3), wear: sstep(0, 0.4, a) * (1 - sstep(1.45, 1.75, a)) }); return; }
  if (anim === 'pop') { const a = t % 2 - 0.25, f = a > 0 ? sstep(0, 0.06, a) * Math.exp(-a * 4) : 0; arms(f * 0.55, f * 0.4); J.head.rotation.x -= f * 0.12; setBubble(b, a < 1.2 ? { t, wear: 1, ...popAt(a) } : { t, wear: 1, alpha: sstep(1.45, 1.75, a) }); return; }
  setBubble(b, { t, ...idleAt(t) });
}

export default {
  id: 'spell_shield_bubble', label: 'Shield Bubble', family: 'Spells', old: 'spell_shield_bubble',
  blurb: 'A curl of old parchment with a shield in a bubble drawn on it in ink. Cast, one plain round bubble closes over Lad and dents wherever it is hit.',
  build: buildField, anims: ['idle', 'collect'], animate: animField, hitbox: HITBOX,
  variants: [{ label: 'Spell' }, { label: 'Only the school shows', opts: { face: 'school' } }, { label: 'Mystery', opts: { face: 'mystery' } }, { label: 'Less aged', opts: { age: 'worn' } }, { label: 'More aged', opts: { age: 'ancient' } }, { label: 'The first version, with wood', opts: { wood: true } }],
  views: [
    { label: 'The scroll' },
    { label: 'Around Lad', build: buildAround, animate: animAround, anims: ['idle', 'appear', 'hit', 'pop'], ground: 'grass', hitbox: [{ type: 'sphere', size: [R_GAME], pos: [0, R_GAME, 0], sensor: true, note: 'the game radius, 1.15 m' }] },
  ],
  notes: 'Pickup: see _spells_paper.js, and _spells_ink.js for the paper and the runes. In magic.js shield_bubble, shieldBubble() replaces shell and rim. Add it to the scene at Lad\'s feet, not 0.95 m up; it is 2.6 m wide and 2.7 m tall so it clears his bobble. Every frame: setBubble(b, { t, ...idleAt(t) }), and for a moment '
    + '...appearAt(a), ...hitAt(a) with `from`, or ...popAt(a), where a is seconds since it began (APPEAR, HIT, POP seconds long). `from` is a unit vector from the middle of the bubble towards the attacker. wear: 1 when one hit is left. warn: 1 for the last 2 seconds, in place of the old blinking. ground: -9 in the air. '
    + 'popAt brings its own four drops, so drop the old bubble and ring particles. One draw, two while the drops fly. It fades out by itself when the camera comes inside. It ignores fog.',
};
