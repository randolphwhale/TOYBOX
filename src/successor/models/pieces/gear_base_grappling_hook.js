// Grappling Hook: a ship's rope reel on a belaying-pin handle. A fat drum of two-tone cord sits right over the fist between two
// red arms, a brass horn opens in front of it, and in the horn waits a big red three-petal claw, folded like a tulip.
// Grip at the origin, points along +Z. weapon() is the bare launcher; ropeGeo / Rope draw the cord between any two points.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;

const RED = '#e8343f', BRASS = '#f2ae2e', WOOD = '#b9682f', CREAM = '#fff0cf', BLUE = '#2f62c9';
const CY = 0.3, REEL_R = 0.138;                     // axle height over the grip, radius of the wound rope
export const MUZZLE = [0, CY, 0.2], STOW = 0.278;     // where the rope leaves the horn; z of the claw's hinge ring when it is stowed
export const OPEN = 0.95, BITE = 0.42;                // prong angles (0 = folded shut)
const ROPE_R = 0.03, PITCH = 0.15;                    // cord radius, metres per full twist

// ---------- the cord
let ropeMap = null;
const ropeMat = () => K.mat('#ffffff', { finish: 'matte', map: (ropeMap ??= K.paint(64, 64, (g, w, h) => { // one twist: a cream strand and a blue one, darker in the grooves
  const im = g.createImageData(w, h), A = [255, 240, 207], B = [47, 98, 201]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (((x / w + y / h) % 1) + 1) % 1, c = p < 0.5 ? A : B, q = (p % 0.5) * 2, k = 0.62 + 0.38 * sstep(0, 0.3, Math.min(q, 1 - q)), i = (y * w + x) * 4; for (let j = 0; j < 3; j++) im.data[i + j] = c[j] * k; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
}, { wrap: true })) });
let sharedRope = null; const theRope = () => (sharedRope ??= ropeMat());
const RS = 7;
// writes a cord from a to b into g. sag: metres it hangs in the middle; wave: [height, phase] of a ripple. The twist is anchored at b
function fillRope(g, a, b, sag, wave, rings) {
  const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, pts = [], sd = V3(0, 0, 0), up = V3(0, 0, 0), t = V3(0, 0, 0);
  for (let j = 0; j <= rings; j++) { const v = j / rings, q = a.clone().lerp(b, v), e = Math.sin(v * Math.PI); q.y -= 4 * sag * v * (1 - v); if (wave) { q.y += e * wave[0] * Math.sin(v * 15 - wave[1]); q.x += e * wave[0] * 0.7 * Math.cos(v * 12 - wave[1]); } pts.push(q); }
  let len = 0; const L = pts.map((q, j) => (len += j ? q.distanceTo(pts[j - 1]) : 0));
  for (let j = 0; j <= rings; j++) {
    t.copy(pts[Math.min(rings, j + 1)]).sub(pts[Math.max(0, j - 1)]); if (t.lengthSq() < 1e-10) t.set(0, 0, 1); t.normalize(); sd.set(Math.abs(t.y) > 0.95 ? 1 : 0, Math.abs(t.y) > 0.95 ? 0 : 1, 0).cross(t).normalize(); up.copy(t).cross(sd);
    for (let i = 0; i <= RS; i++) { const n = j * (RS + 1) + i, w = i / RS * TAU, c = Math.cos(w), s = Math.sin(w), x = sd.x * c + up.x * s, y = sd.y * c + up.y * s, z = sd.z * c + up.z * s; N.setXYZ(n, x, y, z); P.setXYZ(n, pts[j].x + x * ROPE_R, pts[j].y + y * ROPE_R, pts[j].z + z * ROPE_R); T.setXY(n, i / RS, (L[j] - len) / PITCH); }
  }
  P.needsUpdate = N.needsUpdate = T.needsUpdate = true; return g;
}
const blankRope = (rings) => { const n = (rings + 1) * (RS + 1), g = new THREE.BufferGeometry(), idx = []; for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); for (let j = 0; j < rings; j++) for (let i = 0; i < RS; i++) { const a = j * (RS + 1) + i, b = a + 1, c = a + RS + 1, d = c + 1; idx.push(a, b, d, a, d, c); } g.setIndex(idx); return g; };
export const ropeGeo = (a, b, sag = 0, { rings = 14, wave = null } = {}) => fillRope(blankRope(rings), a, b, sag, wave, rings);
// a cord that is redrawn every frame without making garbage: rope.set(a, b, sag, wave), points in the parent's space
export class Rope { constructor(M, parent, rings = 14) { this.rings = rings; this.mesh = M.add(blankRope(rings), theRope(), parent, { name: 'rope' }); this.mesh.frustumCulled = false; } set(a, b, sag = 0, wave = null) { this.mesh.visible = a.distanceTo(b) > 0.02; fillRope(this.mesh.geometry, a, b, sag, wave, this.rings); } }

// ---------- the launcher
const col = (g, c) => { const q = new THREE.Color(c); return K.tint(g, () => [q.r, q.g, q.b]); };
const alongZ = (g) => g.rotateX(Math.PI / 2), alongX = (g) => g.rotateZ(-Math.PI / 2);

function handleGeo() { // a turned belaying pin: round knob, slim waist, a swell that fills the palm
  const g = K.lathe([[0, -0.195], [0.034, -0.192], [0.057, -0.174], [0.057, -0.154], [0.038, -0.134], [0.037, -0.1], [0.046, -0.02], [0.04, 0.07], [0.038, 0.13]], { seg: 12, smoothing: 1 });
  const c = new THREE.Color(WOOD); return K.tint(K.smooth(g), (x, y, z) => { const k = 1 + 0.13 * Math.sin(Math.atan2(x, z) * 4 + y * 9) - 0.25 * sstep(0.1, 0.15, y) - 0.12 * sstep(-0.12, -0.14, y) * sstep(-0.16, -0.14, y); return [c.r * k, c.g * k, c.b * k]; });
}
function armGeo() { // one side arm, seen from the side: round boss on the axle, one leg down to the grip, one forward to the horn
  const o = [], arc = (z, y, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = mix(a0, a1, i / n); o.push([z + Math.cos(a) * r, y + Math.sin(a) * r]); } };
  arc(0, CY, 0.067, 1.25, Math.PI + 0.25, 7); o.push([-0.043, CY - 0.09]); o.push([-0.044, 0.125]); o.push([0.044, 0.125]); o.push([0.049, CY - 0.1]); o.push([0.072, CY - 0.062]); o.push([0.115, CY - 0.05]); o.push([0.185, CY - 0.052]); o.push([0.185, CY + 0.052]); o.push([0.115, CY + 0.047]); o.push([0.06, CY + 0.052]);
  return K.extrude(o, 0.034, { bevel: 0.012, bevelSeg: 2 }).rotateY(-Math.PI / 2);
}
function reelGeo() { // four fat turns of cord, wound barrel-shaped. The painted twist runs round the drum
  const turns = [0.112, 0.124, 0.124, 0.112], w = 0.0315, seg = 20, sub = 3, pr = []; // [x, r, u]
  pr.push([-0.068, 0.04, 0]);
  turns.forEach((R, k) => { const x0 = (k - 1.5) * w, a0 = k === 0 ? Math.PI * 1.0 : Math.PI * 0.84, a1 = k === 3 ? 0 : Math.PI * 0.16; for (let i = 0; i <= sub; i++) { const a = mix(a0, a1, i / sub); pr.push([x0 + Math.cos(a) * 0.0185, R - 0.004 + Math.sin(a) * 0.0185, k + i / sub]); } });
  pr.push([0.068, 0.04, 4]);
  const pos = [], uv = [], idx = [], n = pr.length; for (let i = 0; i <= seg; i++) for (const [x, r, u] of pr) { const a = i / seg * TAU; pos.push(x, Math.cos(a) * r, Math.sin(a) * r); uv.push(u, i / seg * 6); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); K.smooth(g); return g;
}
function prongGeo() { // one petal: hinge at the origin, bulges out along +Y, hooks back in at the tip. Red, with a round brass toe
  const fat = (v) => Math.sqrt(1 - Math.pow(v, 6) * 0.94);
  const g = K.tube([V3(0, 0, -0.012), V3(0, 0.036, 0.03), V3(0, 0.08, 0.1), V3(0, 0.078, 0.185), V3(0, 0.03, 0.243), V3(0, -0.022, 0.256)], (v) => (0.032 + 0.045 * Math.sin(Math.min(1, v * 1.2) * Math.PI * 0.88)) * fat(v), (v) => (0.03 + 0.013 * Math.sin(v * Math.PI)) * fat(v), { seg: 8, rings: 10, up: V3(0, 1, 0) });
  // the brass toe gets its own vertices, so the colour changes on a clean line
  const uv = g.attributes.uv, toe = 0.795, idx = [...g.index.array], map = new Map(), n0 = uv.count, keep = []; for (let i = 0; i < idx.length; i += 3) if ([0, 1, 2].every((k) => uv.getY(idx[i + k]) > toe)) for (let k = 0; k < 3; k++) { const q = idx[i + k]; if (!map.has(q)) { map.set(q, n0 + keep.length); keep.push(q); } idx[i + k] = map.get(q); }
  for (const nm of ['position', 'normal', 'uv']) { const a = g.attributes[nm], z = [...a.array]; for (const q of keep) for (let c = 0; c < a.itemSize; c++) z.push(a.array[q * a.itemSize + c]); g.setAttribute(nm, new THREE.Float32BufferAttribute(z, a.itemSize)); } g.setIndex(idx);
  const r = new THREE.Color(RED), b = new THREE.Color('#ffc53d'); let i = 0; return K.tint(g, () => { const v = g.attributes.uv.getY(i), c = i++ >= n0 ? b : r, k = mix(0.72, 1, sstep(0, 0.35, v)); return [c.r * k, c.g * k, c.b * k]; });
}

// adds the launcher to a model under `parent`. Nodes: handle, reel, claw, prong1..3, muzzle
function addWeapon(M, parent = null) {
  const satin = K.mat('#ffffff', { finish: 'satin' }), brass = K.mat(BRASS, { finish: 'metal', env: 0.3 }), hub = K.mat('#ffffff', { finish: 'metal', env: 0.3 });
  const w = M.joint('launcher', parent), h = M.joint('handle', w);
  const arm = K.shadeBelow(col(armGeo(), RED), 0.12, 0.27, 0.72);
  const saddle = K.place(K.rbox(0.19, 0.044, 0.104, 0.016, 1), { p: [0, 0.135, 0] });
  const collar = alongZ(K.lathe([[0.05, 0.15], [0.088, 0.152], [0.102, 0.164], [0.102, 0.19], [0.088, 0.203], [0.06, 0.205]], { seg: 18, smoothing: 1 })).translate(0, CY, 0);
  M.add(K.merge([handleGeo(), K.place(arm.clone(), { p: [-0.086, 0, 0] }), K.place(arm, { p: [0.086, 0, 0] }), K.tint(col(saddle, RED), (x, y, z, nx, ny) => (ny > 0.7 ? 0.5 : 0.85)), col(K.smooth(collar), RED)]), satin, h, { name: 'body' });
  const horn = K.smooth(alongZ(K.lathe([[0.066, 0.198], [0.07, 0.225], [0.086, 0.258], [0.116, 0.284], [0.137, 0.29], [0.144, 0.301], [0.136, 0.312], [0.118, 0.306], [0.092, 0.286], [0.068, 0.25], [0.056, 0.205], [0, 0.2]], { seg: 20, smoothing: 1 })).translate(0, CY, 0));
  K.tint(horn, (x, y, z) => { const r = Math.hypot(x, y - CY); return r < 0.115 && z > 0.2 && z < 0.292 && r < 0.052 + (z - 0.2) * 0.62 ? mix(0.4, 0.85, sstep(0.22, 0.29, z)) : 1; });
  M.add(horn, brass, h, { name: 'horn' });
  const reel = M.joint('reel', w, [0, CY, 0]); M.add(reelGeo(), theRope(), reel, { name: 'reelRope' });
  const cap = alongX(K.lathe([[0.05, 0.096], [0.052, 0.108], [0.038, 0.12], [0, 0.124]], { seg: 12, smoothing: 1 }));
  const crank = K.tube([V3(0.122, 0, 0), V3(0.13, 0.04, 0), V3(0.132, 0.085, 0)], (v) => mix(0.021, 0.016, v), 0.011, { seg: 6, rings: 3, up: V3(1, 0, 0) });
  const knob = alongX(K.lathe([[0.014, 0.13], [0.026, 0.145], [0.031, 0.17], [0.022, 0.19], [0, 0.195]], { seg: 10, smoothing: 1 })).translate(0, 0.085, 0);
  M.add(K.merge([col(K.mirrorX(cap), BRASS), col(cap, BRASS), col(crank, BRASS), col(knob, WOOD)]), hub, reel, { name: 'crank' });
  const claw = M.joint('claw', w, [0, CY, STOW]);
  const core = K.smooth(alongZ(K.lathe([[0, -0.05], [0.036, -0.046], [0.04, -0.02], [0.048, 0], [0.046, 0.02], [0.03, 0.045], [0, 0.055]], { seg: 12, smoothing: 1 })));
  M.add(core, brass, claw, { name: 'clawHub' }); const pg = prongGeo();
  for (let i = 0; i < 3; i++) { // Z turns it to its place round the hub, X opens it
    const a = i * TAU / 3, j = M.joint('prong' + (i + 1), claw, [-Math.sin(a) * 0.034, Math.cos(a) * 0.034, 0.004]); j.rotation.order = 'ZXY'; j.rotation.z = a; j.userData.rest.r = j.rotation.clone(); M.add(pg, satin, j, { name: 'prongMesh' + (i + 1) });
  }
  M.socket('muzzle', w, MUZZLE); return w;
}
// open: 0 shut .. OPEN; out: metres the claw is out of the horn; turn: angle of the reel
export function poseWeapon(J, { open = 0, out = 0, turn = 0, twist = 0 } = {}) { for (let i = 1; i <= 3; i++) J['prong' + i].rotation.x = -open; J.claw.position.z = STOW + out; J.claw.rotation.z = twist; J.reel.rotation.x = turn; }
export function weapon() { const M = new K.Model('base_grappling_hook'); addWeapon(M); return M.bake(); }

// ---------- views
const T_FIRE = 3.4; // seconds, the whole shot
const bump = (t, a, b, c, d) => sstep(a, b, t) * (1 - sstep(c, d, t));
function buildField() {
  const M = new K.Model('gear_base_grappling_hook'), f = addStand(M, { color: RED }), tilt = M.joint('tilt', f, [0, 0.06, 0]); tilt.rotation.set(-0.3, -1.75, 0, 'YXZ'); tilt.userData.rest.r.copy(tilt.rotation); tilt.scale.setScalar(1.2); tilt.userData.rest.s.copy(tilt.scale);
  const w = addWeapon(M, tilt); w.position.set(0, -0.12, -0.16); w.userData.rest.p.copy(w.position); return M.bake();
}
function buildHeld({ post = false } = {}) {
  const M = new K.Model('held'), pip = makePip(); M.pip = pip; M.root.add(pip.root); if (post) pip.root.position.z = -1.98;
  const w = addWeapon(M, null); pip.J.handR.add(w); M.gun = w; M.rope = null; return M;
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
// one hand forward and a little out to the side, the other back for balance. The launcher stays level
function holdPose(M, t, dt, { kick = 0, lean = 0, pitch = 0 } = {}) {
  const { pip } = M, J = pip.joints; pip.pose(t, 'stand', dt); const b = Math.sin(t * TAU / T_FIRE);
  J.head.rotation.set(-0.02, 0.05, 0.02 * b); J.spine.rotation.set(0.03 - lean * 0.2 - kick * 0.1, 0.08, 0);
  J.armR.rotation.set(-1.0 - 0.03 * b - kick * 0.18, 0, 0.5); J.foreR.rotation.set(-0.16 + lean * 0.05, 0, 0); J.handR.rotation.set(0, -0.8, 0);
  J.armL.rotation.set(0.5 + lean * 0.35 + 0.03 * b, 0, -0.75 - lean * 0.2); J.foreL.rotation.set(-0.7, 0, 0);
  J.legL.rotation.set(-0.3 - lean * 0.1, 0, -0.05); J.footL.rotation.x = 0.3 + lean * 0.1; J.shinL.rotation.x = 0; J.legR.rotation.set(0.28, 0, 0.06); J.shinR.rotation.x = 0.05; J.footR.rotation.x = -0.3;
  J.hips.position.y -= 0.012; pip.root.updateMatrixWorld(true); const w = M.gun; w.parent.getWorldQuaternion(q1).invert(); q2.setFromEuler(new THREE.Euler(-pitch - kick * 0.18, 0, 0)); w.quaternion.copy(q1).multiply(q2); w.position.set(0, 0, 0); w.updateMatrixWorld(true);
}
function postGeo() { // a squat mooring post with a chamfered cap
  const g = K.rbox(0.34, 1.32, 0.34, 0.05, 2); g.translate(0, 0.64, 0); const c = new THREE.Color('#b87a42'); K.lumpy(g, (v) => { const k = 1 - 0.1 * sstep(0, 1.2, v.y); v.x *= k; v.z *= k; });
  return K.shadeBelow(K.tint(g, (x, y, z) => { const k = 1 + 0.07 * Math.sin(x * 40 + Math.sin(y * 6)) + (y > 1.28 ? 0.16 : 0); return [c.r * k, c.g * k, c.b * k]; }), 0, 0.3, 0.6);
}
function buildFire() {
  const M = buildHeld({ post: true }), p = M.joint('post', null, [0, 0, 1.98]); M.add(postGeo(), K.mat('#ffffff', { finish: 'matte' }), p, { name: 'postMesh' });
  M.add(K.place(K.rbox(0.36, 0.09, 0.36, 0.03, 2), { p: [0, 0.6, 0] }), K.mat(RED, { finish: 'satin' }), p, { name: 'postBand' });
  M.rope = new Rope(M, null, 22); return M.root;
}
function animFire(group, t, dt) {
  const M = group.userData.model, u = (t + 0.25) % T_FIRE, J = M.J; // 0.25 fire, 0.8 bite, 1.05 taut, 1.75 let go, 2.7 home
  const taut = bump(u, 0.95, 1.1, 1.75, 1.83), kick = bump(u, 0.24, 0.29, 0.34, 0.6) + 0.7 * bump(u, 2.66, 2.7, 2.72, 2.95);
  M.rest(); holdPose(M, t, dt, { kick, lean: taut + 0.4 * bump(u, 1.75, 1.9, 2.5, 2.7) });
  M.gun.updateMatrixWorld(true); const px = M.gun.getWorldPosition(V3(0, 0, 0)); J.post.position.x = px.x; const hit = 1.98 - 0.158 - 0.225, home = px.z + STOW, far = hit - home;
  const f = clamp((u - 0.25) / 0.55, 0, 1), back = clamp((u - 1.75) / 0.95, 0, 1), go = u < 1.75 ? 1 - Math.pow(1 - f, 1.35) : 1 - Math.pow(back, 1.5), shake = K.jelly(u - 0.8, 7, 6);
  const open = u < 0.8 ? OPEN * sstep(0.27, 0.42, u) : u < 1.75 ? mix(OPEN, BITE, sstep(0.8, 0.86, u)) : OPEN * 0.85 * (1 - sstep(2.2, 2.55, u)) * sstep(1.75, 1.83, u) + BITE * (1 - sstep(1.75, 1.83, u));
  const out = far * go; poseWeapon(J, { open, out, turn: -(out / REEL_R), twist: u < 1.75 ? f * TAU / 3 : 0 });
  J.post.rotation.x = 0.05 * shake - 0.035 * taut;
  M.gun.updateMatrixWorld(true); const a = J.muzzle.getWorldPosition(V3(0, 0, 0)), b = J.claw.localToWorld(V3(0, 0, -0.045)); group.worldToLocal(a); group.worldToLocal(b);
  const fly = u < 0.8 ? 1 : 0; M.rope.set(a, b, fly ? 0.05 * f : u < 1.75 ? 0.17 * (1 - taut) * sstep(0.8, 0.92, u) + 0.05 * (1 - sstep(0.8, 0.92, u)) : 0.1 * Math.sin(back * Math.PI), u < 1.75 ? [0.075 * (1 - sstep(0.8, 1.05, u)) * f + 0.012 * taut * Math.max(0, 1 - (u - 1.05) * 3), u * 26] : [0.03 * Math.sin(back * Math.PI), u * 22]);
}
function buildClose() { const M = new K.Model('close'); const w = addWeapon(M, null); w.position.y = 0.26; w.userData.rest.p.copy(w.position); M.rope = new Rope(M, w, 4); return M.bake(); }
function animClose(group, t, anim) {
  const M = group.userData.model, J = M.rest(); let open = 0, out = 0, turn = 0;
  if (anim === 'open') { const u = (t + 0.6) % 3; out = 0.17 * bump(u, 0.15, 0.4, 2.1, 2.5); open = OPEN * bump(u, 0.35, 0.65, 1.65, 2.05) + (u > 0.62 ? 0.12 * Math.exp((0.62 - u) * 6) * Math.sin((u - 0.62) * 30) : 0); turn = -out / REEL_R * 2.2; }
  else { open = 0.03 * Math.sin(t * 2); turn = 0.05 * Math.sin(t * 2); }
  poseWeapon(J, { open, out, turn }); M.rope.set(V3(...MUZZLE), V3(0, CY, STOW + out - 0.045));
}

export default {
  id: 'gear_base_grappling_hook', label: 'Grappling Hook', family: 'Weapons', old: 'gear_base_grappling_hook',
  blurb: 'A ship\'s rope reel on a turned wooden handle, with a brass horn and a big red claw folded inside like a tulip. The claw opens when it flies, and the rope really unwinds from the reel.',
  build: buildField, anims: ['idle'],
  animate(group, t) { const M = group.userData.model; bobStand(M, t); const u = t % 4, o = bump(u, 0.2, 0.5, 1.0, 1.35); poseWeapon(M.J, { open: 0.45 * o, out: 0.03 * o, turn: -0.5 * o }); },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect it' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => { const M = buildHeld(); return M.root; }, anims: ['idle'], hitbox: [], animate(group, t, { dt }) { const M = group.userData.model; M.rest(); holdPose(M, t, dt); poseWeapon(M.J, { open: 0.02 * Math.sin(t * 2) }); } },
    { label: 'Firing', build: buildFire, anims: ['fire'], hitbox: [], animate(group, t, { dt }) { animFire(group, t, dt); } },
    { label: 'Close up', build: buildClose, anims: ['open', 'idle'], hitbox: [], animate(group, t, { anim }) { animClose(group, t, anim); } },
  ],
  notes: 'weapon() returns the bare launcher: grip at the origin, points along +Z, as before. Shut it is 0.37 wide with the crank, 0.66 high, 0.69 long; the old one was 0.19 x 0.35 x 0.6. The extra height is there because Pip\'s fist is 0.27 m across and the reel has to sit above it. '
    + 'Nodes: launcher, handle (still parts), reel (turn about X; angle = -rope out / 0.138), claw (slides along Z; reparent it to the world while it flies), prong1, prong2, prong3 (rotation.x = -open: 0 shut, 0.42 biting, 0.95 wide), muzzle (rope start; use it for rec.muzzle [0, 0.3, 0.2] and in loadout._hand for the rope). poseWeapon(J, { open, out, turn, twist }) sets them all. '
    + 'The game looks up no node of this weapon by name today; weapons.js takes the tip of the bounding box as the muzzle, so give the record a muzzle. '
    + 'Rope: ropeGeo(a, b, sag, { rings, wave }) makes one cord between two points; new Rope(M, parent, rings).set(a, b, sag, wave) redraws the same cord every frame (replaces _ropeMesh and its stretched cylinder in loadout.js). The twist is in the texture and follows the true length, so 22 m costs the same as 3 m; a straight taut rope needs only 1 ring. It is anchored at the claw, so it visibly runs out of the horn. '
    + 'In the field it is shown at 1.2 times its held size. In the Held views the right hand is turned 0.8 rad about the forearm so the thumb lies beside the handle, and the launcher is then levelled; the grip needs the same turn in the game, or the thumb touches the red saddle.',
};
