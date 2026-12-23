// Fireball. The pickup is a scroll from _spells_scroll.js; the rest of this file is the spell when cast: one chubby flame. A round glowing belly that runs up into a tall soft S-shaped tongue, with three small ones around it.
// In the hand it stands upright; thrown, it is the same model laid along its flight path, tail behind. Origin: the middle of the belly.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { scroll, idle, collect, SPIN_Y, HITBOX } from './_spells_scroll.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

export const R = 0.32; // belly radius, the projectile's own radius in the game
// ---------- the shape: a round belly that runs up into one S-shaped tongue, and three small tongues around it at uneven heights. One closed skin: each
// small tongue is pulled out of the belly's own grid, then every point is laid on the melted form of all four, so there are no joins.
// Main spine: x, y, z, radius. Small ones: out from the axis, y, radius; at = column of the belly they grow from, row = its middle ring
const SEG = 16, BODY = [[0, 0, 0, 0.33], [0, 0.09, 0, 0.318], [-0.015, 0.23, 0, 0.245], [-0.045, 0.37, 0.012, 0.172], [-0.055, 0.51, 0.024, 0.115], [-0.02, 0.635, 0.012, 0.072], [0.04, 0.74, -0.01, 0.036]];
const SIDES = [
  { at: 1, row: 3, dy: 0, k: 1 },
  { at: 6, row: 3, dy: -0.05, k: 0.9 },
  { at: 12, row: 3, dy: 0.05, k: 0.95 },
];
const TONGUE = [[0.13, 0.06, 0.18], [0.26, 0.1, 0.142], [0.36, 0.18, 0.102], [0.41, 0.285, 0.066], [0.4, 0.39, 0.034]];
const spine = (l, v) => { const x = v * (l.length - 1), i = Math.min(l.length - 2, Math.floor(x)), at = (j) => l[clamp(j, 0, l.length - 1)]; return l[0].map((_, k) => K.cr(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k], x - i)); };
const MELT = 0.035;
let geo = null;
export function flameGeo() {
  if (geo) return geo;
  const sides = SIDES.map((q) => { const a = q.at / SEG * TAU, c = Math.cos(a), n = Math.sin(a); return { ...q, c, n, l: TONGUE.map(([o, y, r], i) => { const e = 0.13 + (o - 0.13) * q.k; return [e * c, y * q.k + q.dy, e * n, r * q.k]; }) }; });
  const all = [BODY, ...sides.map((q) => q.l)].map((l) => Array.from({ length: 15 }, (_, i) => spine(l, i / 14)));
  const field = (p) => { let s = 0; for (const l of all) { let d = 9; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], t = clamp(((p.x - a[0]) * x + (p.y - a[1]) * y + (p.z - a[2]) * z) / (x * x + y * y + z * z), 0, 1);
    d = Math.min(d, Math.hypot(p.x - a[0] - x * t, p.y - a[1] - y * t, p.z - a[2] - z * t) - mix(a[3], b[3], t)); } s += Math.exp(-d / MELT); } return -MELT * Math.log(s); };
  const grad = (p, e = 4e-3) => V3(...['x', 'y', 'z'].map((k) => { const a = p.clone(), b = p.clone(); a[k] += e; b[k] -= e; return (field(a) - field(b)) / (2 * e); }));
  const lay = (p) => { for (let i = 0; i < 3; i++) { const g = grad(p); p.addScaledVector(g, -field(p) / Math.max(0.3, g.lengthSq())); } return p; };
  const P = [], pin = [], tri = [], put = (p, fix) => (P.push(lay(p)), pin.push(fix), P.length - 1), quad = (a, b, c, d) => tri.push([a, b, c], [a, c, d]);
  // the belly and the main tongue: rings from the bottom up
  const rings = [[-1.12, 0], [-0.7, 0], [-0.27, 0], [0, 0.15], [0, 0.34], [0, 0.52], [0, 0.68], [0, 0.8], [0, 0.91], [0, 1]].map(([a, v], j) => {
    const q = spine(BODY, v), t = spine(BODY, Math.min(1, v + 0.03)).map((x, i) => x - spine(BODY, Math.max(0, v - 0.03))[i]), T = V3(t[0], t[1], t[2]).normalize(), X = V3(1, 0, 0).addScaledVector(T, -T.x).normalize(), Z = X.clone().cross(T), n = j > 6 ? 8 : SEG, end = v === 1 ? 0.55 : 0, w = q[3] * (end ? 0.8 : 1);
    return Array.from({ length: n }, (_, i) => { const u = i / n * TAU; return put(V3(q[0], q[1] + Math.sin(a) * q[3], q[2]).addScaledVector(T, end * q[3]).addScaledVector(X, Math.cos(u) * Math.cos(a) * w).addScaledVector(Z, Math.sin(u) * Math.cos(a) * w), j > 5); });
  });
  const hole = (j, i) => sides.some((q) => (j === q.row || j === q.row + 1) && (i === q.at || i === (q.at + SEG - 1) % SEG));
  for (let j = 1; j < rings.length; j++) { const A = rings[j - 1], B = rings[j];
    for (let i = 0; i < B.length; i++) { const k = (i + 1) % B.length; if (A.length === B.length) { if (!hole(j, i)) quad(A[i], A[k], B[k], B[i]); } else tri.push([A[2 * i], A[2 * i + 1], B[i]], [A[2 * i + 1], B[k], B[i]], [A[2 * i + 1], A[(2 * i + 2) % SEG], B[k]]); } }
  const fan = (r, end) => r.forEach((a, i) => tri.push([a, r[(i + 1) % r.length], end]));
  fan(rings[0], put(V3(0, -0.32, 0), true)); { const e = BODY.at(-1); fan(rings.at(-1), put(V3(e[0] + 0.018, e[1] + 0.031, e[2]), true)); }
  // the small tongues, from the eight points round each opening
  for (const q of sides) {
    let last = [[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]].map(([j, i]) => rings[q.row + j][(q.at + i + SEG) % SEG]);
    P[rings[q.row][q.at]] = null; // the middle of the opening is gone
    const S = V3(-q.n, 0, q.c);
    for (const v of [0.45, 0.68, 0.86, 1]) { const m = spine(q.l, v), a = spine(q.l, v - 0.03), b = spine(q.l, Math.min(1, v + 0.03)), T = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), W = S.clone().cross(T).negate(), end = v === 1 ? 0.55 : 0, w = m[3] * (end ? 0.8 : 1);
      if (W.x * q.c + W.z * q.n < 0) W.negate();
      const r = Array.from({ length: 8 }, (_, i) => put(V3(m[0], m[1], m[2]).addScaledVector(T, end * m[3]).addScaledVector(W, Math.cos(i / 8 * TAU) * w).addScaledVector(S, Math.sin(i / 8 * TAU) * w), v > 0.8));
      r.forEach((x, i) => { const k = (i + 1) % 8; quad(last[i], last[k], r[k], x); }); last = r;
      if (v === 1) fan(r, put(V3(m[0], m[1], m[2]).addScaledVector(T, m[3]), true)); }
  }
  // even the grid out along the surface
  const near = P.map(() => new Set()); for (const t of tri) for (let i = 0; i < 3; i++) { near[t[i]].add(t[(i + 1) % 3]); near[t[i]].add(t[(i + 2) % 3]); }
  for (let n = 0; n < 4; n++) { const Q = P.map((p, i) => { if (!p || pin[i]) return p; const m = V3(); for (const k of near[i]) m.add(P[k]); return lay(p.clone().lerp(m.divideScalar(near[i].size), 0.4)); }); Q.forEach((p, i) => { P[i] = p; }); }
  const id = [], pos = [], nor = [], idx = [], u = V3(), w = V3(); let c = 0; P.forEach((p, i) => { if (!p) return; const n = grad(p).normalize().lerp(V3(p.x, p.y, p.z).normalize(), 0.35).normalize(); id[i] = c++; pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); });
  for (const [a, b, d] of tri) { u.subVectors(P[b], P[a]).cross(w.subVectors(P[d], P[a])); const out = u.dot(grad(P[a]).add(grad(P[b])).add(grad(P[d]))) > 0; idx.push(id[a], id[out ? b : d], id[out ? d : b]); }
  const A = THREE.Float32BufferAttribute; geo = new THREE.BufferGeometry(); geo.setAttribute('position', new A(pos, 3)); geo.setAttribute('normal', new A(nor, 3)); geo.setIndex(idx); return geo;
}

// ---------- the surface: the kit's smooth rubber with the blend from pale yellow to red-orange worked out per pixel, from how near the line of
// sight passes to the middle of the belly. So the core glows softly from every side. The tongues sway in the vertex shader.
const C = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
export function flameMat() {
  const m = K.mat('#ffffff', { finish: 'rubber', unique: true, env: 0, spec: 0, rim: 0 }), base = m.onBeforeCompile, time = { value: 0 }, sway = { value: 1 };
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.fTime = time; s.uniforms.fSway = sway;
    s.vertexShader = 'uniform float fTime, fSway; varying vec3 fMid, fPos; varying float fSize;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float fk = smoothstep(0.05, 0.75, position.y) * fSway;
      transformed.x += fk * 0.075 * sin(fTime * 5.0 - position.y * 4.0 + position.x * 5.0); transformed.z += fk * 0.05 * sin(fTime * 3.7 - position.y * 3.5 + position.x * 7.0);
      transformed.y += fk * 0.05 * sin(fTime * 4.3 + position.x * 9.0);
      fPos = position; fMid = (modelViewMatrix * vec4(0.0, -0.05, 0.0, 1.0)).xyz; fSize = length(modelMatrix[1].xyz);`);
    s.fragmentShader = 'varying vec3 fMid, fPos; varying float fSize;\n' + s.fragmentShader.replace('#include <color_fragment>', `{
        vec3 d = normalize(-vViewPosition); float h = length(fMid - d * dot(fMid, d)) / fSize, up = max(0.0, length(fPos) - 0.33); h = sqrt(h * h + up * up);
        vec3 c = mix(${C('#fff6b8')}, ${C('#ffdc3c')}, smoothstep(0.02, 0.2, h)); c = mix(c, ${C('#ff9a1c')}, smoothstep(0.14, 0.36, h)); c = mix(c, ${C('#f2481c')}, smoothstep(0.3, 0.66, h)); diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.55;');
  };
  m.customProgramCacheKey = () => 'fireball'; m.userData.time = time; m.userData.sway = sway; return m;
}
export function flame(name = 'flame') { const o = new THREE.Mesh(flameGeo(), flameMat()); o.name = name; o.castShadow = true; o.userData.keep = true; return o; }
export const burn = (o, t, sway = 1) => { o.material.userData.time.value = t; o.material.userData.sway.value = sway; };

// ---------- the projectile: origin at the middle of the ball, flies along +Z
export function fireball() { const g = new THREE.Group(), ball = flame('ball'); g.name = 'fireball'; ball.rotation.x = -Math.PI / 2; g.add(ball); g.userData.ball = ball; return g; }
export const flyFireball = (g, t) => burn(g.userData.ball, t * 2, 0.9);

// ---------- the puff at the end: three soft round blobs, overlapping, that swell and fade. u = 0..1
const PUFF = [[-0.42, -0.2, 0.1, 0.68], [0.45, -0.12, -0.1, 0.58], [0.02, 0.42, 0.05, 0.62]]; // x, y, z, radius
function puffGeo() {
  const b = new THREE.IcosahedronGeometry(1, 2), p = b.attributes.position, pos = [], nor = [], A = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  for (const [x, y, z, r] of PUFF) for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); pos.push(x + X * r, y + Y * r, z + Z * r); nor.push(X, Y, Z); }
  g.setAttribute('position', new A(pos, 3)); g.setAttribute('normal', new A(nor, 3)); return g;
}
export function burst() {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { u: { value: 0 } },
    vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float u; varying vec3 n, v; void main(){ float f = clamp(dot(normalize(n), normalize(v)), 0.0, 1.0);
      vec3 c = mix(${C('#ff8a2a')}, ${C('#fff0b0')}, smoothstep(0.2, 1.0, f)); gl_FragColor = vec4(c, smoothstep(0.0, 0.75, f) * (1.0 - smoothstep(0.45, 1.0, u)));
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(puffGeo(), m); o.name = 'burst'; o.visible = false; return o;
}
export function setBurst(o, u) { o.visible = u > 0 && u < 1; if (o.visible) { o.scale.setScalar(mix(0.3, 0.5, 1 - Math.pow(1 - u, 3))); o.material.uniforms.u.value = u; } }

// ---------- view 0: the pickup is a scroll (_spells_scroll.js)
const SPELL = { id: 'fireball', school: 'ember', type: 'bolt' };
const buildField = (o = {}) => scroll({ ...SPELL, face: o.face || 'spell' });
const animField = (g, t, { anim = 'idle' } = {}) => (anim === 'collect' ? collect(g, t % 1.8) : idle(g, t));

// ---------- view 2: every spell of the base set, then a school scroll and a mystery scroll
const FAMILY = [['fireball', 'ember', 'bolt'], ['ice_bolt', 'rime', 'bolt'], ['chain_lightning', 'tempest', 'bolt'], ['heal', 'dawn', 'ward'], ['shield_bubble', 'dawn', 'ward'], ['blink', 'dusk', 'move'], ['levitate', 'clockwork', 'move'], ['gust', 'tempest', 'bolt'], ['quake', 'grove', 'zone'],
  ['time_slow', 'clockwork', 'charm'], ['summon_sprite', 'dawn', 'summon'], ['star_rain', 'dawn', 'zone'], ['bubble_trap', 'tide', 'charm'], ['spring_leap', 'clockwork', 'move'], ['treasure_magnet', 'clockwork', 'trick'], ['sparkle_nova', 'dawn', 'bolt'], ['gust', 'tempest', 'bolt', 'school'], ['blink', 'dusk', 'move', 'mystery']];
function buildFamily() { const g = new THREE.Group(), all = FAMILY.map(([id, school, type, face], i) => { const o = scroll({ id, school, type, face, halo: false }), w = new THREE.Group(); w.position.set((i % 6 - 2.5) * 1.32, (2 - Math.floor(i / 6)) * 1.24, 0); w.add(o); g.add(w); return o; }); g.userData.all = all; return g; }
const animFamily = (g, t) => g.userData.all.forEach((o, i) => { idle(o, t + i * 0.7); const J = o.userData.J; J.spin.position.y = SPIN_Y; J.spin.rotation.y = 0.32 * Math.sin((t - 0.35) * 1.3); });

// ---------- view 1: Pip throws it. One loop
const LOOP = 2.4, THROW = 0.98, FLY = 0.5, POP = 0.5, LEN = 1.75, YAW = -0.2, HELD = 0.52, MIDZ = 1.1, FLYY = 0.86;
// time, where the arm points (from the shoulder), twist, lean, left arm out
const KEYS = [[0, 0.75, -0.5, 0.45, 0, 0, 0.5], [0.35, 1, -0.25, 0, -0.15, -0.03, 0.6], [0.8, 1, -0.2, -0.35, -0.4, -0.1, 0.95], [0.9, 1, -0.2, -0.4, -0.43, -0.11, 1], [THROW, 0.7, -0.35, 0.8, 0.2, 0.1, 0.6], [1.12, 0.5, -0.05, 1, 0.42, 0.16, 0.6], [1.45, 0.5, -0.05, 1, 0.36, 0.12, 0.45], [2, 0.75, -0.5, 0.45, 0, 0, 0.5], [LOOP, 0.75, -0.5, 0.45, 0, 0, 0.5]];
const keyed = (u) => { let i = 0; while (i < KEYS.length - 2 && u >= KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1], k = K.ease(clamp((u - a[0]) / (b[0] - a[0]), 0, 1)); return a.map((q, j) => mix(q, b[j], k)); };
const S = V3(), H = V3(), D = V3(), FROM = V3(0.42, 1.08, 0.62), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), LAID = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -Math.PI / 2);
function buildCast() {
  const g = new THREE.Group(), s = new THREE.Group(), pip = makePip(), ball = flame('ball'), pop = burst(); s.rotation.y = YAW; s.position.set(-Math.sin(YAW) * MIDZ, 0, -Math.cos(YAW) * MIDZ); g.add(s); s.add(pip.root, ball, pop);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 2.1), K.glow('#ffffff')); frame.geometry.setDrawRange(0, 0); frame.name = 'framing'; frame.position.set(0, 1, 1.4); s.add(frame); // draws nothing: keeps the whole throw in the picture
  g.userData = { s, pip, ball, pop }; return g;
}
function animCast(g, t, { dt = 1 / 60 } = {}) {
  const { s, pip, ball, pop } = g.userData, u = ((t % LOOP) + LOOP) % LOOP, J = pip.joints, [, x, y, z, tw, ln, out] = keyed(u);
  pip.pose(t, 'stand', dt); J.spine.rotation.set(ln, tw, 0); J.head.rotation.set(-ln * 0.7, -tw * 0.85, 0); J.armL.rotation.set(-0.2, 0, -out); J.foreL.rotation.set(-0.3, 0, 0);
  g.updateWorldMatrix(true, true); s.worldToLocal(J.armR.getWorldPosition(S)); D.set(x, y, z).normalize(); pip.reach('R', s.localToWorld(S.clone().add(D)));
  s.worldToLocal(pip.J.handR.getWorldPosition(H));
  const a = u - THROW, grow = sstep(0.1, 0.45, u); ball.visible = grow > 0.01 && a < FLY; burn(ball, a < 0 ? t : t * 2);
  if (a < 0) { // it sits on the mitten, standing up
    const size = HELD * grow; ball.scale.setScalar(Math.max(size, 1e-3)); D.lerp(V3(0, 1, 0), 0.5).normalize(); ball.position.copy(H).addScaledVector(D, R * size + 0.07); FROM.copy(ball.position); ball.quaternion.slerpQuaternions(Q.identity(), Q2.copy(LAID), sstep(-0.08, 0, a));
  } else { const k = clamp(a / FLY, 0, 1); ball.quaternion.copy(LAID); ball.scale.setScalar(mix(HELD, 1, sstep(0, 0.16, a))); ball.position.set(mix(0.4, 0.1, sstep(0, 0.5, k)), FLYY, 0.8 + (LEN - 0.15) * k); }
  pop.position.set(0.1, FLYY, 0.65 + LEN); setBurst(pop, (a - FLY + 0.03) / POP);
}

export default {
  id: 'spell_fireball', label: 'Fireball', family: 'Spells', old: 'spell_fireball',
  blurb: 'A magic scroll with a flame painted on it. Red silk means the Ember school. Cast, it throws a chubby round fireball.',
  build: buildField, anims: ['idle', 'collect'], animate: animField,
  hitbox: HITBOX,
  variants: [{ label: 'Spell' }, { label: 'Only the school shows', opts: { face: 'school' } }, { label: 'Mystery', opts: { face: 'mystery' } }],
  views: [
    { label: 'The scroll' },
    { label: 'Cast', build: buildCast, animate: animCast, anims: ['cast'], hitbox: [] },
    { label: 'The whole family', build: buildFamily, animate: animFamily, anims: ['idle'], hitbox: [] },
  ],
  notes: 'Pickup: nodes `spin` (rests at y 0.7) and `halo` as the game expects. `revealCard` maps to face. Run idle(g, t), and collect(g, t, { face, from }) when taken: 1.25 s, longer than the 0.22 s shrink the game has now. Animate each frame only near the camera: idle moves the paper on the CPU. '
    + 'flame() is the upright one: burn(flame, t) sways its tongues. fireball() is the projectile: origin in the middle of the ball, radius 0.32 m as now, flies along +Z; run flyFireball(ball, t). burst() is the puff: setBurst(burst, u), u = 0..1 over half a second. '
    + 'In magic.js they replace the magic_fireball mesh and the onImpact particles. The Cast view flies slower than the game (24 m/s).',
};
