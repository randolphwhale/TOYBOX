// Toy Blaster and its projectile, the toy laser.
// Ideas weighed: (a) a humming top laid on its side: a fat tin teardrop, three rings of light stepping down the barrel, a glowing bulb
// plugged in the top like a light bulb; (b) a flying saucer on a handle, the rings spinning flat round the rim; (c) a tin fish that
// spits light. (a) is the one that reads as a ray gun at 40 pixels and shows the player something from behind, so (a) it is.
//
// weapon(): origin in the middle of the grip, shoots along +Z, metres. Colours: Pip's orange over his navy, one cream line between them.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { V3, THREE, TAU, sstep, mix, clamp } = K;
const ORANGE = '#ff7a24', NAVY = '#2f429f', CREAM = '#fff1d6', BRASS = '#ffc52e', RED = '#f0353f';
const AXIS = 0.19, TIP = 0.497;                    // height of the barrel line over the grip; z of the muzzle

// ---------- paint
const paintOn = (g, c, fn = () => 1) => { const q = new THREE.Color(c); return K.tint(g, (x, y, z, nx, ny, nz) => { const k = fn(x, y, z, nx, ny, nz); return [q.r * mix(1, k, 0.8), q.g * k, q.b * mix(1, k, 0.85)]; }); };
const plain = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.97, 0.5); return g; }; // the white strip of the tin sheet
let _tin, _face;
// The printed tin sheet: across = top of the body to its belly (both sides share it), up = tail to nose
const tinSheet = () => (_tin ??= K.paint(128, 128, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const W = 116; g.save(); g.beginPath(); g.rect(0, 0, W, h); g.clip();
  const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, '#ff8f33'); q.addColorStop(0.35, ORANGE); q.addColorStop(0.7, '#ee5f16'); g.fillStyle = q; g.fillRect(0, 0, W, h);
  const edge = (o) => { g.beginPath(); g.moveTo(W + 4, h + 2); g.lineTo(W * 0.60 + o, h + 2); g.bezierCurveTo(W * 0.74 + o, h * 0.66, W * 0.72 + o, h * 0.4, W * 0.18 + o, -4); g.lineTo(W + 4, -4); g.closePath(); g.fill(); };
  g.fillStyle = CREAM; edge(-7); g.fillStyle = NAVY; edge(0); g.restore();
}));
const dialFace = () => (_face ??= K.sticker(128, (g) => {
  g.fillStyle = CREAM; g.fillRect(-1, -1, 2, 2); const A = (u) => (225 - 270 * u) * Math.PI / 180; // u = 0 empty, 1 full
  const arc = (a, b, c, r = 0.68, lw = 0.26) => { g.beginPath(); g.arc(0, 0, r, A(a), A(b), true); g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'butt'; g.stroke(); };
  arc(0, 1, '#1b2a6b', 0.68, 0.34); arc(0.012, 0.25, RED); arc(0.25, 0.988, '#22cdf2');
  for (let i = 1; i < 12; i++) arc(i / 12 - 0.007, i / 12 + 0.007, '#1b2a6b', 0.68, 0.26);
  K.poly(g, [[0.09, -0.36], [-0.12, -0.62], [-0.01, -0.62], [-0.07, -0.86], [0.14, -0.56], [0.03, -0.56]], ORANGE);
}));

// ---------- light: white in the middle, colour toward the edge, a deep rim so it stands out on pale sky as well as on grass.
// The vertex colour's red channel is how brightly that part is lit
export const lightMat = (o = {}) => new THREE.ShaderMaterial({
  uniforms: { core: { value: new THREE.Color(o.core || '#f4ffff') }, mid: { value: new THREE.Color(o.mid || '#2fe0ff') }, rim: { value: new THREE.Color(o.rim || '#0a62e8') }, off: { value: new THREE.Color(o.off || '#0b6fb0') }, power: { value: o.power ?? 1 }, width: { value: o.width ?? 0.45 }, fade: { value: 1 } },
  vertexColors: true, transparent: !!o.transparent, depthWrite: !o.transparent, side: o.side ?? THREE.FrontSide,
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vL; varying float vUp; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vUp = normalize(mat3(modelMatrix) * normal).y; vV = -p.xyz; vL = color.r; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 core, mid, rim, off; uniform float power, width, fade; varying vec3 vN; varying vec3 vV; varying float vL; varying float vUp;
    void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float k = clamp(vL * power, 0.0, 1.0);
      vec3 lit = mix(rim, mid, smoothstep(0.05, 0.5, f)); lit = mix(lit, core, smoothstep(1.0 - width, 1.0, f) * smoothstep(0.35, 1.0, k));
      vec3 dim = off * (0.62 + 0.38 * smoothstep(-0.7, 0.8, vUp)) + vec3(0.12, 0.35, 0.4) * smoothstep(0.86, 0.97, vUp);
      gl_FragColor = vec4(mix(dim, lit, smoothstep(0.0, 0.55, k)), fade);
      #include <colorspace_fragment>
    }`,
});
// a soft shell of glow: thick in the middle, gone at the edge
export const haloMat = (c = '#1fb6ff', a = 0.5) => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c) }, a: { value: a } }, transparent: true, depthWrite: false, side: THREE.BackSide, // seen from the inside, so it never dulls the core
  vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform vec3 c; uniform float a; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(c, a * smoothstep(0.0, 0.85, f)); #include <colorspace_fragment>\n }'.replace(' #include', '\n#include') });
const level = (g, k) => K.tint(g, () => k);

// ---------- hard parts
const alongZ = (g, z = 0, y = AXIS) => g.rotateX(Math.PI / 2).translate(0, y, z);
const donut = (z, R, r, w = r, seg = 6, n = 18) => alongZ(new THREE.TorusGeometry(R, 1, seg, n).rotateX(Math.PI / 2), 0, 0) && (() => { const g = new THREE.TorusGeometry(R, r, seg, n); g.scale(1, 1, w / r); g.translate(0, AXIS, z); return K.smooth(g); })();
const DIAL = { p: [0, AXIS + 0.03, -0.172], a: 0.42 };
const BULB = { p: [0, AXIS + 0.098, 0.028] };

function tinParts() {
  const L = [];
  // body: a fat teardrop, a little fuller below than above
  const B = K.loft([[-0.158, 0.066, 0.066, 0], [-0.142, 0.086, 0.085, 0], [-0.1, 0.108, 0.106, 0], [-0.03, 0.12, 0.116, 0.002], [0.045, 0.114, 0.111, 0.002], [0.115, 0.092, 0.092, 0], [0.175, 0.07, 0.07, 0], [0.205, 0.062, 0.062, 0]], { seg: 20, rings: 9, capA: false, capB: false });
  { const u = B.attributes.uv; for (let i = 0; i < u.count; i++) { const a = u.getX(i); u.setXY(i, 0.02 + Math.min(a, 1 - a) * 2 * 0.87, clamp(u.getY(i), 0.01, 0.99)); } }
  L.push(paintOn(alongZ(B), '#ffffff', (x, y) => mix(0.8, 1, sstep(AXIS - 0.12, AXIS - 0.02, y))));
  const add = (g, c, fn) => L.push(paintOn(plain(g), c, fn));
  // barrel: a cream collar, a navy core stepping down, an orange bell round the lens
  add(alongZ(K.lathe([[0.056, 0.184], [0.072, 0.186], [0.081, 0.197], [0.0795, 0.21], [0.067, 0.22], [0.048, 0.219]], { seg: 16, smoothing: 1 })), CREAM, (x, y) => mix(0.78, 1, sstep(AXIS - 0.08, AXIS, y)));
  add(alongZ(K.lathe([[0.056, 0.2], [0.05, 0.25], [0.041, 0.33], [0.036, 0.4], [0.038, 0.43]], { seg: 12, smoothing: 1 })), NAVY);
  add(alongZ(K.lathe([[0.03, 0.408], [0.046, 0.414], [0.061, 0.438], [0.066, 0.462], [0.059, 0.473], [0.047, 0.468], [0.04, 0.45]], { seg: 16, smoothing: 1 })), ORANGE, (x, y, z) => (z > 0.448 && Math.hypot(x, y - AXIS) < 0.05 ? 0.7 : 1));
  // front sight: a bobble on a short stalk
  add(K.tube([V3(0, AXIS + 0.062, 0.196), V3(0, AXIS + 0.1, 0.2), V3(0, AXIS + 0.132, 0.21)], (v) => mix(0.013, 0.007, v), (v) => mix(0.016, 0.007, v), { seg: 6, rings: 3, up: V3(1, 0, 0) }), NAVY);
  add(K.ball(0.0195, 0.0195, 0.0195, 8).translate(0, AXIS + 0.148, 0.214), BRASS);
  // rear sight and silhouette: twin tail fins, you look between them
  for (const s of [-1, 1]) {
    const f = K.extrude([[0.05, -0.02], [0.012, 0.03], [-0.035, 0.066], [-0.098, 0.088], [-0.1, 0.07], [-0.082, 0.035], [-0.085, -0.02]], 0.026, { bevel: 0.0115, bevelSeg: 1, curve: true, seg: 2 });
    f.rotateY(-Math.PI / 2); // outline x runs along +Z, y up
    add(K.place(f, { p: [s * 0.056, AXIS + 0.083, -0.055], r: [0, s * 0.1, -s * 0.5] }), NAVY, (x, y) => mix(0.8, 1.12, sstep(AXIS + 0.08, AXIS + 0.17, y)));
  }
  // socket of the bulb
  add(K.lathe([[0.058, -0.02], [0.064, 0.0], [0.063, 0.014], [0.055, 0.02], [0.046, 0.015], [0.043, 0.004]], { seg: 16, smoothing: 1 }).translate(...BULB.p), BRASS);
  add(K.lathe([[0.046, 0.006], [0, 0.003]], { seg: 12, smoothing: 1 }).translate(...BULB.p), '#1a2358');
  // bezel of the dial, a short tilted pod grown out of the tail
  add(K.place(K.lathe([[0.07, -0.06], [0.08, -0.016], [0.084, 0.012], [0.078, 0.024], [0.068, 0.024], [0.062, 0.012]], { seg: 18, smoothing: 1 }), { p: DIAL.p, r: [-(Math.PI / 2 - DIAL.a), 0, 0] }), BRASS, (x, y) => mix(0.82, 1, sstep(AXIS - 0.06, AXIS + 0.02, y)));
  // grip, fat and leaning back, melting up into the belly; an orange heel
  add(K.loft([[-0.15, 0.05, 0.06, -0.056, 2.4], [-0.1, 0.055, 0.069, -0.042, 2.3], [-0.045, 0.054, 0.066, -0.022, 2.3], [0.01, 0.048, 0.056, -0.001, 2.2], [0.055, 0.053, 0.065, 0.005, 2.2], [0.095, 0.063, 0.081, 0.006, 2.1], [0.13, 0.066, 0.086, 0.004, 2]], { seg: 12, rings: 8, capA: false, capB: false }), NAVY, (x, y) => mix(0.82, 1, sstep(-0.12, 0, y)));
  add(K.loft([[-0.178, 0.04, 0.05, -0.063, 2.5], [-0.173, 0.054, 0.066, -0.0625, 2.5], [-0.158, 0.061, 0.074, -0.059, 2.5], [-0.143, 0.06, 0.073, -0.054, 2.5], [-0.136, 0.05, 0.061, -0.052, 2.5]], { seg: 12, rings: 4, capB: true }), ORANGE, (x, y) => mix(0.72, 1, sstep(-0.175, -0.15, y)));
  // trigger guard, sized for a mitten
  add(K.tube([V3(0, AXIS - 0.045, 0.19), V3(0, AXIS - 0.1, 0.205), V3(0, 0.035, 0.19), V3(0, -0.005, 0.14), V3(0, -0.022, 0.08), V3(0, -0.018, 0.02)], 0.0125, 0.021, { seg: 6, rings: 10, up: V3(1, 0, 0) }), NAVY);
  return K.merge(L);
}

const RINGS = [[0.262, 0.079, 0.0165], [0.318, 0.066, 0.015], [0.371, 0.054, 0.0135]];
let _geo; // shared by every copy
const geos = () => (_geo ??= (() => {
  const parts = [...RINGS.map(([z, R, r]) => donut(0, R, r, r * 0.95, 5, 16).translate(0, 0, z)), alongZ(K.lathe([[0.046, 0], [0.043, 0.018], [0.03, 0.034], [0.0, 0.042]], { seg: 14, smoothing: 1 }), 0.455)];
  const ranges = []; let n = 0; for (const p of parts) { ranges.push([n, n + p.attributes.position.count]); n += p.attributes.position.count; }
  const glass = level(K.lathe([[0.041, 0.008], [0.051, 0.028], [0.0515, 0.046], [0.043, 0.066], [0.024, 0.08], [0, 0.085]], { seg: 16, smoothing: 1 }), 1);
  const plug = plain(K.merge([paintOn(K.lathe([[0, -0.05], [0.017, -0.046], [0.028, -0.035], [0.03, -0.004]], { seg: 10, smoothing: 1 }), CREAM), paintOn(K.lathe([[0.03, -0.004], [0.042, 0.0], [0.043, 0.012], [0.038, 0.014]], { seg: 12, smoothing: 1 }), NAVY)]));
  const trig = K.tube([V3(0, 0.02, 0), V3(0, -0.018, 0.002), V3(0, -0.05, 0.007), V3(0, -0.076, 0.022)], (v) => mix(0.0135, 0.009, v), (v) => mix(0.016, 0.0125, v), { seg: 6, rings: 5, up: V3(1, 0, 0) });
  const needle = K.merge([K.extrude([[-0.0065, -0.012], [0.0065, -0.012], [0.0025, 0.046], [-0.0025, 0.046]], 0.006, { bevel: 0.002, bevelSeg: 1 }), K.lathe([[0.0125, 0], [0.0095, 0.006], [0, 0.0085]], { seg: 9, smoothing: 1 }).rotateX(Math.PI / 2)]);
  return { tin: tinParts(), lights: K.merge(parts.map((p) => level(p, 1))), ranges, glass, plug, trig, needle, dial: new THREE.CircleGeometry(0.066, 20) };
})());

// The bare weapon. Drive it with setBlaster(weapon, {...})
export function weapon({ name = 'blaster' } = {}) {
  const G = geos(), M = new K.Model(name), gloss = K.mat('#ffffff', { finish: 'gloss', vertexColors: true, map: tinSheet(), env: 0.12, spec: 0.55 });
  M.add(G.tin, gloss, null, { name: 'shell' });
  const lights = G.lights.clone(); M.add(lights, lightMat({ rim: '#12a9f2', mid: '#3ce6ff', width: 0.7 }), null, { name: 'barrelRings', shadow: true });
  M.joint('trigger', null, [0, AXIS - 0.09, 0.118]); M.add(G.trig, K.mat(RED, { finish: 'gloss' }), 'trigger');
  const cell = M.joint('cell', null, BULB.p); const glass = lightMat({ width: 0.75 }); M.add(G.glass, glass, cell, { name: 'cellGlass' }); M.add(G.plug, gloss, cell, { name: 'cellPlug' });
  const dial = M.joint('dial', null, DIAL.p); dial.rotation.set(-DIAL.a, Math.PI, 0, 'YXZ'); dial.userData.rest.r.copy(dial.rotation);
  M.add(G.dial, K.mat('#ffffff', { finish: 'gloss', map: dialFace(), env: 0.06, spec: 0.25 }), dial, { p: [0, 0, 0.0135], name: 'dialFace' });
  M.joint('needle', dial, [0, 0, 0.0185]); M.add(G.needle, K.mat('#c81f36', { finish: 'gloss' }), 'needle');
  M.socket('muzzle', null, [0, AXIS, TIP]);
  M.root.userData.blaster = { lights, ranges: G.ranges, glass }; setBlaster(M.root, {}); return M.root;
}
// charge 0..1 (dial and bulb), lit = brightness of [ring 1, 2, 3, lens], pull 0..1 (trigger), out 0..1 (reload: the bulb pops out, a new one drops in)
export function setBlaster(g, { charge = 1, lit = [1, 1, 1, 1], pull = 0, out = 0 } = {}) {
  const { lights, ranges, glass } = g.userData.blaster, J = g.userData.model.J, c = lights.attributes.color;
  ranges.forEach(([a, b], i) => { for (let k = a; k < b; k++) c.setX(k, lit[i]); }); c.needsUpdate = true;
  J.trigger.rotation.x = pull * 0.36; J.trigger.position.z = 0.118 - pull * 0.008; J.needle.rotation.z = mix(135, -135, clamp(charge, 0, 1)) * Math.PI / 180;
  const p = J.cell.position.set(...BULB.p); J.cell.rotation.set(0, 0, 0); J.cell.scale.setScalar(1); J.cell.visible = true; glass.uniforms.power.value = mix(0.12, 1, sstep(0, 0.8, charge));
  if (out > 0 && out < 1) {
    if (out < 0.45) { const u = out / 0.45; p.y += 0.62 * u - 0.5 * u * u; p.x += 0.3 * u * u; J.cell.rotation.set(-u * 2.2, 0, -u * 5); J.cell.scale.setScalar(1 - sstep(0.8, 1, u)); glass.uniforms.power.value = 0.05; }
    else { const u = clamp((out - 0.5) / 0.3, 0, 1); p.y += 0.24 * (1 - u * u); J.cell.rotation.y = (1 - u) * 5; J.cell.scale.setScalar(Math.max(0.001, sstep(0, 0.35, u))); glass.uniforms.power.value = 1; }
  }
}

// ---------- the projectile: a bean of light wearing two of the barrel's rings. Flies along +Z, about 0.7 m long
let _shot, _pop;
export function shot() {
  _shot ??= (() => {
    const bean = level(K.loft([[-0.31, 0.014, 0.014], [-0.29, 0.027, 0.027], [-0.2, 0.046, 0.046], [-0.09, 0.07, 0.07], [0.03, 0.09, 0.09], [0.12, 0.084, 0.084], [0.18, 0.054, 0.054], [0.2, 0.016, 0.016]], { seg: 14, rings: 12 }).rotateX(Math.PI / 2), 1);
    const halo = K.loft([[-0.42, 0.01, 0.01], [-0.36, 0.05, 0.05], [-0.16, 0.115, 0.115], [0.05, 0.15, 0.15], [0.17, 0.135, 0.135], [0.25, 0.08, 0.08], [0.275, 0.01, 0.01]], { seg: 14, rings: 10 }).rotateX(Math.PI / 2);
    const hoop = (R, r) => level(K.smooth(new THREE.TorusGeometry(R, r, 6, 20)), 1); return { bean, halo, a: hoop(0.155, 0.02), b: hoop(0.108, 0.016) };
  })();
  const M = new K.Model('toyLaser'), m = lightMat({ width: 0.72, mid: '#22d0ff', rim: '#0a4fe0' }), h = lightMat({ width: 0.75, mid: '#25dcff', rim: '#0a7cf0' }); M.add(_shot.bean, m, null, { shadow: false, name: 'core' });
  M.add(_shot.halo, haloMat(), null, { shadow: false, name: 'halo', order: 2 });
  M.joint('hoopA', null, [0, 0, 0.01]); M.add(_shot.a, h, 'hoopA', { shadow: false }); M.joint('hoopB', null, [0, 0, -0.16]); M.add(_shot.b, h, 'hoopB', { shadow: false }); return M.root;
}
export function flyShot(g, age) { // the hoops breathe along the bean
  const J = g.userData.model.J, w = Math.sin(age * 26); J.hoopA.position.z = 0.01 + w * 0.02; J.hoopB.position.z = -0.16 - w * 0.02; J.hoopA.scale.setScalar(1 + w * 0.07); J.hoopB.scale.setScalar(1 - w * 0.09);
}
// ---------- the muzzle pop: a warm star with a ring of light opening round it. k = 0..1 through its life
export function pop() {
  _pop ??= (() => {
    const L = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, l = i % 2 ? 0.15 : 0.235, d = (r, z) => V3(Math.sin(a) * r, Math.cos(a) * r, z); const prof = (v) => 0.008 + 0.052 * Math.pow(1 - v, 0.85); L.push(K.tube([d(0.01, 0), d(l * 0.5, 0.02), d(l, 0.055)], prof, (v) => prof(v) * 0.75, { seg: 6, rings: 3, up: V3(0, 0, 1) })); }
    L.push(K.ball(0.07, 0.07, 0.062, 12).translate(0, 0, 0.02)); return { star: level(K.merge(L), 1), ring: level(K.smooth(new THREE.TorusGeometry(0.2, 0.017, 6, 22)), 1) };
  })();
  const M = new K.Model('muzzlePop'); M.joint('star'); M.add(_pop.star, lightMat({ core: '#fffbe0', mid: '#ffd02a', rim: '#ff6a10', width: 0.5 }), 'star', { shadow: false }); M.joint('ring', null, [0, 0, 0.03]); M.add(_pop.ring, lightMat({ width: 0.75, mid: '#25dcff', rim: '#0a7cf0' }), 'ring', { shadow: false }); return M.root;
}
export function openPop(g, k, on = k >= 0 && k < 1) { g.visible = on; if (!on) return; const J = g.userData.model.J, s = Math.sin(Math.PI * Math.pow(k * 0.9 + 0.08, 0.55)); J.star.scale.setScalar(Math.max(0.01, s)); J.star.rotation.z = k * 0.7; J.ring.scale.set(0.8 + k * 0.75, 0.8 + k * 0.75, Math.max(0.05, 1.3 * (1 - k))); J.ring.position.z = -0.02 + k * 0.09; }

// ---------- motion
const LOOP = 1.6, SHOTS = [0.5, 0.67, 0.84], ONE = [1, 1, 1, 1];
const calm = (t) => ONE.map((_, i) => 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos((t * 0.8 - i * 0.2) * TAU), 3)); // a slow wave from the body to the tip
function firing(t) { // everything the shoot loop needs at time t: deterministic
  const u = ((t % LOOP) + LOOP) % LOOP, ages = SHOTS.map((s) => u - s), lit = [0, 0, 0, 0].map((_, i) => 0.3 + ages.reduce((a, q) => a + Math.exp(-Math.pow((q + 0.095 - i * 0.032) / 0.03, 2)), 0) * 1.1);
  const last = ages.filter((q) => q >= 0).pop(), kick = last === undefined ? 0 : Math.max(0, 1 - last / 0.15); let pull = 0; for (const q of ages) pull = Math.max(pull, sstep(-0.05, 0, q) * (1 - sstep(0.03, 0.09, q)));
  const n = ages.filter((q) => q >= 0).length, refill = sstep(1.2, 1.5, u); return { ages, last, kick: kick * kick * (3 - 2 * kick), set: { lit: lit.map((q) => Math.min(1, q)), pull, charge: 1 - n / 12 * (1 - refill) } };
}
function fx(root) { const o = { pop: pop(), shots: SHOTS.map(() => shot()) }; root.add(o.pop, ...o.shots); return o; }

// 0: in the field
const SHOW = 1.3;
function buildField() { const M = new K.Model('gear_base_toy_blaster'), f = addStand(M, { color: '#39e6ff' }); const w = weapon(); w.scale.setScalar(SHOW); w.position.set(0, -0.09 * SHOW, -0.15 * SHOW); f.add(w); M.root.userData.w = w; return M.root; }
function animateField(g, t) { bobStand(g.userData.model, t); setBlaster(g.userData.w, { lit: calm(t) }); }

// 1: held. One arm straight out, the other balancing; the wrist turned so the thumb closes on the near side of the grip
const AIM = { arm: [-1.05, 0.0, 0.42], fore: -0.22, twist: -1.25, grip: [0, -0.012, 0.0] };
function buildHeld() {
  const g = new THREE.Group(), pip = makePip(), w = weapon(); g.add(pip.root); pip.J.handR.add(w); g.userData = { pip, w, fx: fx(g) }; return g;
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = V3(0, 0, 0);
function animateHeld(g, t, { dt = 1 / 60 }) {
  const { pip, w, fx: f } = g.userData, F = firing(t), k = F.kick, R = pip.rig.J; pip.pose(t, 'stand', dt);
  R.spine.rotation.set(0.05 - k * 0.07, -0.2 - k * 0.05, 0); R.head.rotation.set(-0.02 - k * 0.04, 0.2, 0.05);
  R.armR.rotation.set(AIM.arm[0] - k * 0.05, 0.16, AIM.arm[2]); R.foreR.rotation.set(AIM.fore - k * 0.12, 0, 0); R.handR.rotation.set(0, AIM.twist, 0);
  R.armL.rotation.set(0.35 + k * 0.1, 0, -0.85 - k * 0.08); R.foreL.rotation.set(-0.7, 0, 0);
  // the blaster always points where Pip faces, whatever the wrist does
  g.updateWorldMatrix(true, true); pip.J.handR.getWorldQuaternion(_q).invert(); g.getWorldQuaternion(w.quaternion).multiply(new THREE.Quaternion().setFromEuler(_e.set(-k * 0.2, 0, 0))).premultiply(_q);
  w.position.set(...AIM.grip).applyQuaternion(w.quaternion); setBlaster(w, F.set); w.updateWorldMatrix(true, true);
  g.worldToLocal(w.userData.model.J.muzzle.getWorldPosition(_v)); f.pop.position.copy(_v); openPop(f.pop, F.last === undefined ? -1 : F.last / 0.13);
  f.shots.forEach((s, i) => { const a = F.ages[i]; s.visible = a > 0.012 && a < 0.36; if (!s.visible) return; s.position.set(_v.x, 1.02, 0.95 + a * 9); s.position.y = g.userData.y0 ??= _v.y; s.scale.setScalar(sstep(0, 0.05, a) * (1 - sstep(0.26, 0.36, a)) + 0.01); flyShot(s, a); });
}

// 2: first person. The same turn as src/play/firstPerson.js draw() gives it (position 0.32k, -0.29k, -0.46; pitch -0.11, yaw pi + 0.16),
// carried over to the gallery's opening camera, so the first picture w sees is the player's own view of it
const [CAM, EYE] = (() => {
  const k = Math.tan(38 * Math.PI / 180), ray = V3(0.32 * k, -0.29 * k, -0.46).normalize(), az = 0.6, el = 0.3;
  const cam = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), V3(0, 0, 0), V3(0, 1, 0)));
  return [cam.clone(), cam.multiply(new THREE.Quaternion().setFromUnitVectors(ray, V3(0, 0, -1)))];
})();
function buildFirst() {
  const g = new THREE.Group(), eye = new THREE.Group(), w = weapon(); eye.name = 'eye'; eye.quaternion.copy(EYE); eye.position.set(0.19, -0.1, 0).applyQuaternion(CAM); eye.position.y += 0.75; g.add(eye);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); pane.name = 'framing'; pane.quaternion.copy(CAM); pane.position.y = 0.75; g.add(pane); eye.add(w); // the pane draws nothing: it only keeps the blaster at the lower right
  const f = fx(w); g.userData = { w, fx: f }; return g;
}
function animateFirst(g, t, { anim }) {
  const { w, fx: f } = g.userData; let kick = 0, rl = 0, S = { lit: calm(t) }, F = null;
  if (anim === 'shoot') { F = firing(t); kick = F.kick; S = F.set; } else if (anim === 'reload') { const u = clamp((t % 1.9) / 1.1, 0, 1); rl = Math.sin(Math.PI * u); S = { out: u, charge: sstep(0.78, 0.95, u) , lit: u < 0.8 ? [0.1, 0.1, 0.1, 0.1] : [0, 1, 2, 3].map((i) => 0.1 + 0.9 * Math.exp(-Math.pow((t % 1.9 - 0.95 - i * 0.07) / 0.08, 2)) + 0.3 * sstep(1.2, 1.5, t % 1.9)) }; if (u >= 1) S.charge = 1; }
  w.position.set(0, 0.006 * Math.sin(t * 2.2) - 0.14 * rl, 0.09 * kick); w.rotation.set(-0.11 - kick * 0.13 + 0.5 * rl, Math.PI + 0.16, -0.46 * rl, 'YXZ'); setBlaster(w, S);
  f.pop.position.set(0, AXIS, TIP); openPop(f.pop, !F || F.last === undefined ? -1 : F.last / 0.13);
  f.shots.forEach((s, i) => { const a = F ? F.ages[i] : -1; s.visible = a > 0.012 && a < 0.3; if (s.visible) { s.position.set(0, AXIS, TIP + 0.25 + a * 14); s.scale.setScalar(sstep(0, 0.05, a) * (1 - sstep(0.2, 0.3, a)) + 0.01); flyShot(s, a); } });
}

// 3: the projectile and the pop, large
function buildShot() { const g = new THREE.Group(), s = shot(), p = pop(); s.scale.setScalar(1.6); p.scale.setScalar(1.6); s.position.set(0.5, 0.75, 0); p.position.set(-0.5, 0.75, -0.05); g.add(s, p); g.userData = { s, p }; return g; }
function animateShot(g, t) { const { s, p } = g.userData; flyShot(s, t * 0.35); s.position.y = 0.75 + Math.sin(t * 2) * 0.03; s.rotation.y = 0; openPop(p, ((t * 0.8) % 1.25) / 1.0); }

const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged: a held weapon adds nothing" }];
export default {
  id: '_r1_gear_base_toy_blaster', label: 'Toy Blaster, round one', family: 'Weapons', old: 'weapon_base_toy_blaster',
  blurb: 'Still the orange and navy blaster with cyan light, now a fat tin ray gun: three rings light up in turn down the barrel, the bulb on top glows with the charge and pops out when you reload, and a dial on the back shows what is left. It fires beans of light that wear the same rings.',
  build: buildField, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor, same as the game now' }],
  views: [
    { label: 'In the field', build: buildField, animate: animateField, anims: ['idle'], ground: 'grass' },
    { label: 'Held', build: buildHeld, animate: animateHeld, anims: ['shoot'], hitbox: PIP_BOX },
    { label: 'First person', build: buildFirst, animate: animateFirst, anims: ['idle', 'shoot', 'reload'], ground: 'none', hitbox: [] },
    { label: 'Shot', build: buildShot, animate: animateShot, anims: ['fly'], hitbox: [{ type: 'sphere', size: [0.16], pos: [0.5, 0.75, 0], sensor: true, note: "the shot's own 0.1 m radius, shown 1.6 times life size" }] },
  ],
  notes: 'weapon() is the bare blaster: origin in the grip, shoots along +Z, 0.24 x 0.55 x 0.72 m (old: 0.16 x 0.38 x 0.63; it grew so the grip shows below a mitten and the barrel clears it). Set rec.muzzle to [0, 0.19, 0.497]: heldMesh() otherwise takes the middle of the bounding box, which is too low here. '
    + 'Nodes: muzzle (socket), barrelRings (mesh; the red channel of its vertex colour is the light level of ring 1, 2, 3 and the lens), trigger (pivot at the top), cell (the bulb that pops out on reload), dial and needle (270 degrees, full to empty). '
    + 'setBlaster(weapon, { charge, lit, pull, out }) drives them all: charge = clip / 12, out = 1 - reloadT / reload. firstPerson.js scales a weapon by its reach, so this one needs no change there, and it already does the recoil and the reload tilt. '
    + 'Projectile base_laser: shot() and flyShot(), muzzle pop: pop() and openPop(). In the game the shot flies at 50 m/s; the views slow it down so it can be seen. '
    + 'Held: the wrist is turned 1.25 rad about the forearm so the thumb closes on the inner side of the grip; PlayerModel should do the same for every ranged weapon with a pistol grip.',
};
