// Shield Bubble. The pickup is a spell marble: clear glass in a three-pronged brass claw, with a shield of light alive inside, sending
// out one soft ring of protection after another. The shield itself is a cartoon soap bubble round Pip.
//   spellMarble(M, parent)  the marble and claw        shieldBubble()  the bubble; drive it with setBubble(b, { ... })
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
const BLUE = '#2f9cf5', R_GAME = 1.15; // the radius in magic.js

// ---------- glass and soap: one small unlit shader. Everything that must face you (rim, highlights) is worked out from the view, so it
// is right from every side and needs no sorting: the bubble writes no depth and draws its far half first, then its near half.
const VERT = `
  attribute vec3 dir; varying vec3 vN, vV, vD; varying float vY, vA;
  uniform vec3 uC, uAx, uHit; uniform float uS, uT, uWob, uDent, uRip, uRipA, uFloor; uniform vec2 uLean; uniform float uTail;
  vec3 shape(vec3 d) {
    float w = sin(d.y * 3.1 + uT * 2.3) * 0.5 + sin(d.x * 2.7 - uT * 1.9 + d.z * 2.2) * 0.5 + sin(d.z * 3.7 + uT * 2.9 - d.y * 1.6) * 0.4;
    float a = acos(clamp(dot(d, uHit), -1.0, 1.0));
    float r = 1.0 + uWob * w - uDent * exp(-a * a / 0.2) + uRipA * exp(-pow((a - uRip) / 0.27, 2.0)) * (1.0 - 0.6 * smoothstep(0.0, 3.1, a));
    vec3 q = d * r * uAx; q.z *= 1.0 + uTail * pow(0.5 - 0.5 * d.z, 2.0);
    vec3 p = uC + q * uS; p.xz += uLean * (p.y - uC.y);
    float k = 0.16 * uS, h = max(k - abs(p.y - uFloor), 0.0) / k; p.y = max(p.y, uFloor) + h * h * k * 0.25; // it settles on the ground instead of cutting into it
    return p;
  }
  void main() {
    vec3 d = normalize(dir), t = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(d, t);
    vec3 p = shape(d), n = cross(shape(normalize(d + t * 0.02)) - p, shape(normalize(d + b * 0.02)) - p);
    n *= dot(n, d) < 0.0 ? -1.0 : 1.0; n = length(n) > 1e-9 ? normalize(n) : d;
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * n; vV = -mv.xyz; vD = d; vY = (p.y - uFloor) / max(uS, 0.001); vA = acos(clamp(dot(d, uHit), -1.0, 1.0)); gl_Position = projectionMatrix * mv;
  }`;
const HEAD = `
  varying vec3 vN, vV, vD; varying float vY, vA; uniform float uAlpha, uT, uBack, uFlash, uRip, uRipA;
  vec4 acc = vec4(0.0); void over(vec3 c, float a) { a = clamp(a, 0.0, 1.0); acc = vec4(mix(acc.rgb, c, a), a + acc.a * (1.0 - a)); }   // rgb stays premultiplied: see lay()
  void lay(vec3 c, float a) { a = clamp(a, 0.0, 1.0); acc = vec4(c * a + acc.rgb * (1.0 - a), a + acc.a * (1.0 - a)); }
  float bean(vec2 q, float ang, float rad, float len, float w, float soft) { // a fat curved dash that follows the outline
    float a = atan(q.y, q.x) - ang; a = mod(a + 3.14159, 6.28318) - 3.14159; a = clamp(a, -len, len) + ang; return 1.0 - smoothstep(w - soft, w + soft, length(q - rad * vec2(cos(a), sin(a)))); }
  void done() { if (acc.a < 0.004) discard; float a = acc.a; gl_FragColor = vec4(acc.rgb / a, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * a * uAlpha, a * uAlpha); }
  void frame(out float f, out vec2 q) { vec3 V = normalize(vV), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), V)); f = 1.0 - clamp(dot(N, V), 0.0, 1.0); q = vec2(dot(N, r), dot(N, cross(V, r))); }`;
const SOAP = HEAD + `
  void main() {
    float f; vec2 q; frame(f, q); float near = 1.0 - uBack;
    vec3 blue = vec3(0.03, 0.30, 0.86), ice = vec3(0.55, 0.88, 1.0), white = vec3(1.0);
    float foot = smoothstep(0.0, 0.30, vY);
    lay(ice, mix(0.05, 0.03, uBack) + (near * 0.20 + 0.06) * smoothstep(0.15, 0.75, f));                              // the film itself, almost nothing in the middle
    float s = dot(vD, normalize(vec3(0.55, 0.75, 0.35))) + 0.12 * sin(vD.x * 4.0 + uT * 0.9) + 0.08 * sin(vD.z * 5.0 - uT * 0.7); // the sheen: a ribbon of soap colours
    float ph = s * 0.42 - uT * 0.11, band = pow(0.5 + 0.5 * cos(6.28318 * ph), 5.0);
    vec3 soap = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.36, 0.64) + ph * 3.4 + 0.12)); soap = mix(soap, white, 0.22);
    lay(soap, band * mix(0.10, 0.62, smoothstep(0.12, 0.72, f)) * mix(1.0, 0.45, uBack) * smoothstep(0.1, 0.75, vY));
    lay(white, smoothstep(0.56, 0.74, f) * mix(0.72, 0.16, uBack) * mix(0.55, 1.0, foot));                            // bright rim
    lay(blue, smoothstep(0.76, 0.90, f) * mix(0.85, 0.0, uBack) * mix(0.5, 1.0, foot));                                // a thin blue edge so the rim also shows against the sky
    lay(white, uBack * 0.60 * exp(-pow((vY - 0.03) / 0.045, 2.0)) * smoothstep(-1.0, -0.86, -abs(vD.y)));                       // light where it rests on the ground
    float w = sin(uT * 1.7) * 0.03;
    lay(white, near * (0.92 * bean(q, 2.36 + w, 0.76, 0.32, 0.070, 0.022) + 0.92 * bean(q, 2.96 + w, 0.78, 0.03, 0.052, 0.022) + 0.5 * bean(q, -0.72 - w, 0.83, 0.34, 0.034, 0.03)));
    float ring = exp(-pow((vA - uRip) / 0.11, 2.0));                                                                 // a hit: flash, then a ring of light running round
    lay(vec3(1.0, 0.93, 0.62), uFlash * (0.9 * exp(-vA * vA / 0.36) + 0.9 * smoothstep(0.42, 0.72, f) * exp(-vA * vA / 1.6))); lay(white, uFlash * 1.4 * exp(-vA * vA / 0.12)); lay(white, clamp(uRipA * 9.0, 0.0, 0.85) * ring);
    done();
  }`;
const GLASS = HEAD + `
  void main() {
    float f; vec2 q; frame(f, q);
    lay(vec3(0.62, 0.90, 1.0), 0.10 + 0.34 * smoothstep(0.2, 0.7, f)); lay(vec3(1.0), 0.5 * smoothstep(0.50, 0.66, f)); lay(vec3(0.05, 0.36, 0.86), 0.80 * smoothstep(0.66, 0.84, f));
    lay(vec3(0.85, 0.98, 1.0), 0.55 * bean(q, -0.9, 0.80, 0.55, 0.05, 0.05));
    lay(vec3(1.0), 0.97 * bean(q, 2.29, 0.68, 0.22, 0.085, 0.03));
    done();
  }`;
const PULSE = HEAD + `
  void main() { float f; vec2 q; frame(f, q); lay(vec3(0.72, 0.96, 1.0), 0.10 * smoothstep(0.2, 0.7, f) + 0.85 * smoothstep(0.5, 0.78, f)); done(); }`;
const uniforms = (o = {}) => Object.fromEntries(Object.entries({ uC: V3(0, 0, 0), uAx: V3(1, 1, 1), uHit: V3(1, 0, 0), uS: 1, uT: 0, uWob: 0, uDent: 0, uRip: 0, uRipA: 0, uFloor: -9, uLean: new THREE.Vector2(), uTail: 0, uAlpha: 1, uFlash: 0, uBack: 0, ...o }).map(([k, v]) => [k, { value: v }]));
const film = (frag, u, side = THREE.FrontSide) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u, side, transparent: true, depthWrite: false, premultipliedAlpha: true });
// a ball whose true direction is kept in `dir`, so the shader can bend it freely
const filmBall = (rx, ry, rz, y, seg, rings) => { const g = new THREE.SphereGeometry(1, seg, rings); g.setAttribute('dir', g.attributes.position.clone()); g.scale(rx, ry, rz); g.translate(0, y, 0); return g; };

// ---------- the pickup
const MR = 0.25;
// half outline of the shield, from the top middle round to the point: [x, y]
const OUT = [[0, 0.148], [0.045, 0.138], [0.088, 0.130], [0.122, 0.112], [0.129, 0.066], [0.125, 0.012], [0.108, -0.046], [0.080, -0.098], [0.042, -0.140], [0, -0.164]];
const outline = (n) => { const l = [...OUT, ...OUT.slice(1, -1).reverse().map((q) => [-q[0], q[1]])], c = new THREE.CatmullRomCurve3(l.map((q) => V3(q[0], q[1], 0)), true, 'centripetal'); return Array.from({ length: n }, (_, i) => c.getPoint(i / n)); };
function emblem(M, parent) {
  const n = 28, O = outline(n), W = 0.021;
  // two fields, light and deep blue, meeting in a soft keel down the middle, and a gold boss: the parts of a shield, nothing written on it
  const field = (sx, c0, c1) => { const P = [], I = [], R = 3; for (let j = 0; j <= R; j++) for (let i = 0; i <= 14; i++) { const p = O[(sx > 0 ? i : n - i) % n], y = p.y * j / R; P.push(p.x * j / R, y, 0.008 + 0.050 * (1 - (j / R) ** 2) * (1 - 0.10 * Math.abs(p.x) / 0.13) ); }
    for (let j = 0; j < R; j++) for (let i = 0; i < 14; i++) { const a = j * 15 + i, b = a + 1, c = a + 15, d = c + 1; sx < 0 ? I.push(a, c, d, a, d, b) : I.push(a, d, c, a, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return K.gradY(g, -0.16, 0.13, c0, c1); };
  const both = (g) => K.merge([g, K.place(g.clone(), { r: [0, Math.PI, 0] })]);
  M.add(both(K.merge([field(1, '#0f4fd0', '#2292f6'), field(-1, '#2a86f0', '#5fd6ff')])), K.mat('#ffffff', { finish: 'satin', glow: 0.18, emissive: '#1f86ff' }), parent);
  const rim = K.skinGrid(n, 5, (u, v) => { const i = Math.round(u * n) % n, p = O[i], a = v * TAU, q = O[(i + 1) % n].clone().sub(O[(i + n - 1) % n]).normalize(); return V3(p.x - q.y * Math.cos(a) * W, p.y + q.x * Math.cos(a) * W, Math.sin(a) * W * 1.5); });
  M.add(rim, K.mat('#fff4d8', { finish: 'satin', glow: 0.16, emissive: '#bfe6ff' }), parent);
  const boss = K.lathe([[0.046, 0], [0.044, 0.012], [0.028, 0.026], [0, 0.031]], { seg: 14, smoothing: 1 }); boss.rotateX(Math.PI / 2);
  M.add(both(K.place(boss, { p: [0, 0.010, 0.048] })), K.mat('#ffc62e', { finish: 'gloss', glow: 0.12 }), parent);
}
export function spellMarble(M, parent) {
  const L = [K.lathe([[0, -0.375], [0.022, -0.372], [0.034, -0.355], [0.026, -0.336], [0.03, -0.322], [0.062, -0.30], [0.086, -0.268], [0.082, -0.25], [0.05, -0.246], [0, -0.25]], { seg: 10, smoothing: 1 })];
  for (let i = 0; i < 3; i++) { // the same claw as the Fireball's marble: up round the glass, a small curl outward, a round tip
    const R = MR + 0.021, pts = [-1.54, -0.95, -0.5, -0.1, 0.2].map((a) => V3(0, Math.sin(a) * R, Math.cos(a) * R)); pts.push(V3(0, 0.107, 0.293), V3(0, 0.118, 0.327)); const turn = { r: [0, (i + 0.5) * TAU / 3, 0] };
    L.push(K.place(K.tube(pts, (v) => 0.034 * mix(1, 0.52, v), (v) => 0.021 * mix(1, 0.8, v), { seg: 6, rings: 9, up: V3(1, 0, 0) }), turn), K.place(K.place(K.ball(0.026, 0.026, 0.026, 8), { p: [0, 0.118, 0.33] }), turn));
  }
  M.add(K.shadeBelow(K.merge(L), -0.38, 0.05, 0.62), K.mat('#dba43c', { finish: 'metal', env: 0.3 }), parent, { name: 'claw' });
  const spirit = M.joint('spirit', parent, [0, 0, 0]); emblem(M, spirit);
  const u = uniforms({ uS: MR }), up = uniforms({ uS: 0.1 });
  M.add(filmBall(MR, MR, MR, 0, 14, 9), film(PULSE, up), parent, { name: 'pulse', order: 2 }); M.add(filmBall(MR, MR, MR, 0, 22, 13), film(GLASS, u), parent, { name: 'marble', order: 3 });
  parent.userData.pulse = up; return parent;
}
export function liveMarble(J, parent, t) { // the shield sways and breathes, and rings of protection grow from it to the glass
  const u = (t * 0.55) % 1, k = 1 - (1 - u) * (1 - u); parent.userData.pulse.uS.value = mix(0.11, MR * 0.97, k); parent.userData.pulse.uAlpha.value = sstep(0, 0.15, u) * (1 - sstep(0.6, 1, u));
  J.spirit.rotation.set(0, Math.sin(t * 1.6) * 0.35, Math.sin(t * 1.1) * 0.06); J.spirit.scale.setScalar(1 + 0.05 * Math.exp(-u * 7));
}
function buildField() { const M = new K.Model('spell_shield_bubble'), f = addStand(M, { color: '#35b4ff' }); spellMarble(M, M.joint('marbleAt', f, [0, 0.2, 0])); return M.bake(); }
function animateField(g, t) { const M = g.userData.model, J = bobStand(M, t); liveMarble(J, J.marbleAt, t); }

// ---------- the bubble. Its foot rests on y = 0 with Pip standing in the middle
const CY = 1.24, AX = V3(1.24, 1.47, 1.24), RV = 1.27, HIT = V3(0.86, 0.22, -0.46).normalize();
export function shieldBubble() {
  const g = new THREE.Group(); g.name = 'shieldBubble'; const geo = filmBall(AX.x, CY, AX.z, CY, 36, 22), u = uniforms({ uC: V3(0, CY, 0), uAx: AX, uHit: HIT, uFloor: 0.015 });
  for (const [n, side, back] of [['far', THREE.BackSide, 1], ['near', THREE.FrontSide, 0]]) { const m = new THREE.Mesh(geo, film(SOAP, { ...u, uBack: { value: back } }, side)); m.name = n; m.renderOrder = 5 - back; m.frustumCulled = false; g.add(m); }
  g.userData.u = u; return g;
}
export function setBubble(b, { t = 0, size = 1, alpha = 1, at = null, wob = 0.012, dent = 0, ripple = 0, rippleAmp = 0, flash = 0, lean = 0, tail = 0, ground = 0.015 } = {}) {
  const u = b.userData.u; b.visible = alpha > 0.01 && size > 0.01; u.uT.value = t; u.uS.value = size; u.uAlpha.value = alpha; at ? u.uC.value.copy(at) : u.uC.value.set(0, CY, 0); u.uWob.value = wob; u.uDent.value = dent; u.uRip.value = ripple; u.uRipA.value = rippleAmp; u.uFlash.value = flash; u.uLean.value.set(0, lean); u.uTail.value = tail; u.uFloor.value = ground;
}
// what is left when it pops: tapered arcs of the skin and fat drops, thrown outward. Two draw calls
const NA = 7, ND = 12, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = V3(), _p = V3(), _d = V3(), _x = V3(), _u = V3(), _Z = V3(0, 0, 1);
function splash() {
  const g = new THREE.Group(); g.name = 'splash'; const pts = [-0.34, -0.17, 0, 0.17, 0.34].map((a) => V3(Math.sin(a) * RV, 0, (Math.cos(a) - 1) * RV)), th = (v) => 0.004 + 0.060 * Math.pow(Math.sin(Math.PI * mix(0.02, 0.98, v)), 0.5);
  const arc = K.tube(pts, th, (v) => th(v) * 0.6, { seg: 7, rings: 10, up: V3(0, 0, 1) }), drop = K.lathe([[0, -0.07], [0.045, -0.055], [0.066, -0.015], [0.052, 0.030], [0.022, 0.085], [0, 0.125]], { seg: 10, smoothing: 1 }); drop.rotateX(-Math.PI / 2);
  const wet = K.mat('#a9e6ff', { finish: 'gloss', glow: 0.35, emissive: BLUE });
  g.userData = { arcs: new THREE.InstancedMesh(arc, wet, NA), drops: new THREE.InstancedMesh(drop, wet, ND) }; for (const m of [g.userData.arcs, g.userData.drops]) { m.frustumCulled = false; g.add(m); }
  const r = K.rng(11), dirs = (n, lo, hi, ph) => Array.from({ length: n }, (_, i) => { const y = mix(lo, hi, (i + 0.5) / n), a = i * 2.39996 + ph, c = Math.sqrt(1 - y * y); return { d: V3(Math.sin(a) * c, y, Math.cos(a) * c), k: 0.8 + r() * 0.5, spin: (r() - 0.5) * 5, roll: r() * TAU }; });
  g.userData.a = dirs(NA, -0.15, 0.60, 0.9); g.userData.d = dirs(ND, -0.35, 0.95, 1.7); return g;
}
function throwSplash(g, a, { from = null, n = ND } = {}) { // a = seconds since the burst; from = burst from one point (a hit) instead of the whole skin
  g.visible = a > 0 && a < 0.62; if (!g.visible) return; const { arcs, drops } = g.userData, out = 1 - Math.exp(-a * 7), fade = 1 - sstep(0.26, 0.60, a);
  arcs.visible = !from; g.userData.a.forEach((q, i) => { _d.copy(q.d); _p.copy(_d).multiplyScalar(RV * (1 + out * 0.32 * q.k)); _p.y += CY - 1.2 * a * a; _u.copy(K.Y).addScaledVector(_d, -_d.y).normalize(); _q.setFromRotationMatrix(_m.makeBasis(_u, _x.crossVectors(_d, _u), _d)).multiply(_q2.setFromAxisAngle(_Z, q.spin * (0.12 + out * 0.12))); // pieces of the skin, still standing where the skin was
    arcs.setMatrixAt(i, _m.compose(_p, _q, _s.set(fade * (1 - 0.25 * out), fade, fade))); });
  g.userData.d.forEach((q, i) => {
    if (from) _d.copy(from).multiplyScalar(0.9).addScaledVector(q.d, 0.95).normalize(); else _d.copy(q.d);
    if (from) _p.copy(from).multiplyScalar(RV).addScaledVector(_d, out * 0.8 * q.k); else _p.copy(_d).multiplyScalar(RV * (0.94 + out * 0.62 * q.k)); _p.y = Math.max(0.05, _p.y + CY + 0.5 * a - 4.2 * a * a);
    _x.copy(_d).multiplyScalar(Math.exp(-a * 7) * 4); _x.y += 0.5 - 8.4 * a; _q.setFromUnitVectors(_Z, _x.normalize().negate()); const s = i < n ? fade * q.k * (from ? 1.0 : 1.35) : 0; drops.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(s))); });
  arcs.instanceMatrix.needsUpdate = drops.instanceMatrix.needsUpdate = true;
}

function buildAround() { const g = new THREE.Group(), pip = makePip(), b = shieldBubble(), s = splash(); s.visible = false; g.add(pip.root, b, s); g.userData = { pip, b, s }; return g; }
const back = (u, k = 2.4) => { u -= 1; return 1 + (k + 1) * u * u * u + k * u * u; }; // ease out past the end and back
const _h = V3(), _c = V3();
function animateAround(g, t, { anim = 'idle', dt = 1 / 60 }) {
  const { pip, b, s } = g.userData, R = pip.rig.J; pip.pose(t, 'stand', dt); s.visible = false;
  if (anim === 'cast') {
    const L = 2.6, u = t % L, up = sstep(0.05, 0.45, u) * (1 - sstep(0.95, 1.35, u)), push = sstep(0.42, 0.62, u) * (1 - sstep(0.9, 1.3, u)); // hand up, a little bubble on the palm, then out it goes
    R.armR.rotation.x = mix(R.armR.rotation.x, -1.05 - push * 0.35, up); R.armR.rotation.z = mix(R.armR.rotation.z, 0.85, up); R.foreR.rotation.x = mix(R.foreR.rotation.x, -0.30 + push * 0.2, up); R.armL.rotation.z -= 0.35 * push; R.spine.rotation.x -= 0.07 * push; R.head.rotation.x -= 0.10 * up; R.head.rotation.y = mix(R.head.rotation.y, 0.18, up);
    g.updateWorldMatrix(true, true); g.worldToLocal(pip.J.handR.getWorldPosition(_h)); const small = 0.21 * back(clamp((u - 0.12) / 0.34, 0, 1)); _h.y += 0.06 + small * 1.3; _h.z += 0.05;
    const e = clamp((u - 0.52) / 0.42, 0, 1), k = e > 0 ? back(e, 2.0) : 0, size = u < 0.12 ? 0 : mix(small, 1, k), j = K.jelly(u - 0.9, 2.6, 4.5);
    setBubble(b, { t, size, at: _c.set(0, CY * Math.max(1, size), 0).lerp(_h, 1 - sstep(0, 0.55, e)), wob: 0.012 + 0.03 * Math.abs(j) * (u > 0.9 ? 1 : 0), alpha: 1 - sstep(L - 0.18, L - 0.02, u), ground: 0.015 });
    b.userData.u.uFlash.value = 0; return;
  }
  if (anim === 'hit') {
    const L = 1.9, u = t % L, a = u - 0.3, on = a > 0, f = on ? Math.exp(-a * 6.5) : 0;
    const dent = on ? 0.34 * Math.exp(-a * 5.0) * Math.cos(a * 15) * sstep(0, 0.035, a) : 0;
    setBubble(b, { t, dent, ripple: on ? a * 4.2 : 0, rippleAmp: on ? 0.075 * Math.exp(-a * 2.6) * sstep(0.02, 0.1, a) : 0, flash: f, wob: 0.012 + (on ? 0.014 * Math.exp(-a * 2.5) : 0) }); if (on) throwSplash(s, a, { from: HIT, n: 7 });
    R.spine.rotation.z += f * 0.10; R.spine.rotation.x -= f * 0.12; R.head.rotation.z += f * 0.10; R.armL.rotation.z -= f * 0.5; R.armR.rotation.z += f * 0.5; return;
  }
  if (anim === 'pop') {
    const L = 2.0, u = t % L, a = u - 0.55, q = sstep(0.12, 0.55, u); // it trembles, swells, and is gone
    setBubble(b, { t: t + q * u * 6, size: 1 + 0.05 * q + (a > 0 ? a * 1.4 : 0), at: _c.set(0, CY * (1 + 0.05 * q), 0), wob: 0.012 + 0.018 * q, flash: 0, alpha: (a > 0 ? 1 - sstep(0, 0.07, a) : 1) * (1 - sstep(L - 0.02, L, u)) * (u > 1 ? 0 : 1) }); if (u > 1.7) setBubble(b, { t, alpha: sstep(1.72, 1.98, u) });
    throwSplash(s, a); return;
  }
  setBubble(b, { t });
}
function animateRun(g, t, { dt = 1 / 60 }) { const { pip, b, s } = g.userData; pip.pose(t, 'run', dt); s.visible = false; const h = Math.abs(Math.cos(t * pip.rig.F.runSpeed)); setBubble(b, { t: t * 1.7, lean: -0.06, tail: 0.22 + 0.03 * Math.sin(t * 5), wob: 0.017, at: _c.set(0, CY + 0.03 * h, 0.05) }); }

const SPHERE = [{ type: 'sphere', size: [R_GAME], pos: [0, R_GAME, 0], sensor: true, note: 'the game radius, 1.15 m; the shield takes the hit wherever Pip would be hurt' }];
export default {
  id: 'spell_shield_bubble', label: 'Shield Bubble', family: 'Spells', old: 'spell_shield_bubble',
  blurb: 'Learn it from a glass marble in a brass claw with a shield of light inside, sending out rings of protection. Cast it and a soap bubble pops into place round Pip, ripples when something hits it, and bursts into drops when it is used up.',
  build: buildField, animate: animateField, anims: ['idle'], ground: 'grass',
  hitbox: [{ type: 'cylinder', size: [0.55, 1.3], sensor: true, note: 'collect sensor, same as the game now' }],
  views: [
    { label: 'In the field', build: buildField, animate: animateField, anims: ['idle'], ground: 'grass' },
    { label: 'Around Pip', build: buildAround, animate: animateAround, anims: ['idle', 'cast', 'hit', 'pop'], ground: 'grass', hitbox: SPHERE },
    { label: 'Around Pip, running', build: buildAround, animate: animateRun, anims: ['run'], ground: 'grass', hitbox: SPHERE },
  ],
  notes: 'Pickup: spellMarble(M, joint) builds the claw, glass, pulse and emblem; liveMarble(J, joint, t) moves them. The claw has the same shape as the one in spell_fireball.js: when both are approved, move one copy into _stand.js. '
    + 'Shield: shieldBubble() and setBubble(bubble, { t, size, alpha, at, dent, ripple, rippleAmp, flash, lean, tail, ground }); splash() and throwSplash() are the drops and arcs. No game code looks up nodes by name here: shieldBubble() replaces shell and rim in magic.js shield_bubble. '
    + 'The game bubble is a 1.15 m sphere centred 0.95 m up. The new Pip is 2.55 m tall with his bobble, so that sphere would cut through his hat. The drawn bubble is therefore 1.24 m in radius and 2.7 m tall, and rests on the ground; put it at the feet of Pip, not at 0.95. '
    + 'Pass ground: -9 when he is in the air and the foot rounds off. The shield has no collider in the game: it eats 2 hits (3 at level 3) inside p.hurt and lasts 15 s. The film ignores fog.',
};
