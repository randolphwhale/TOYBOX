// Grappling Hook: a hand launcher with a reel of rope on its back, a plain dark barrel and a steel hook: a spear point with three claws.
// Dark body, one orange band, slanted red grip and a pale barbed head, as the Build 42 one had. Grip at the origin (middle of the fist), points along +Z.
import * as K from '../kit.js';
import { atlas, gearMat, colours, crisp, block, fill, fade, wood } from './_weapons_gear.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, clamp, sstep } = K;

const CY = 0.235, DY = 0.335, DZ = -0.045;         // height of the barrel's axis; middle of the reel
const FLANGE = 0.143, WOUND = 0.114, ROPE_R = 0.019; // reel: its discs, and the middle of the rope wound on it
export const MUZZLE = [0, CY, 0.332], STOW = 0.33;  // mouth of the barrel; where the hook's eye sits when stowed
const DESIGN = { body: '#46546f', band: '#f48c28', grip: '#d5392f', steel: '#cbd6e4' };

// ---------- the painted picture: one calm colour a part, with one soft blend from light to shade
function picture(c) {
  const plain = (key, dark, a = 0.7, light) => (g, w, h) => { fill(g, w, h, c(key)); if (light) fade(g, 0, 0, w, h * 0.4, light, 0.5, 'up'); fade(g, 0, h * 0.35, w, h * 0.65, c(key, dark), a, 'down'); };
  return atlas(128, { // up = the top of the part
    body: { at: [0, 0, 32, 64], shine: [0.08, 0.6], paint: plain('body', '#38466a', 0.8, c('body', '#62779c')) },
    disc: { at: [32, 0, 32, 64], shine: [0.08, 0.6], paint: (g, w, h) => { fill(g, w, h, c('body', '#435070')); fade(g, 0, h * 0.4, w, h * 0.6, c('body', '#323c5c'), 0.8, 'down'); } },
    band: { at: [64, 0, 32, 64], shine: [0.05, 0.6], paint: plain('band', '#cf6322') },
    grip: { at: [96, 0, 32, 64], shine: [0, 0.15], paint(g, w, h) { plain('grip', '#9c2130', 0.6)(g, w, h); fade(g, 0, 0, w, h * 0.16, c('grip', '#6d1426'), 0.8, 'up'); } },
    steel: { at: [0, 64, 32, 64], shine: [0.5, 0.3], paint: plain('steel', '#8b9bbb', 0.6) }, // up = the point
    bore: { at: [32, 64, 32, 64], paint: (g, w, h) => fill(g, w, h, '#1c2138') },
    rope: { at: [64, 64, 64, 64], paint: (g, w, h) => ropeBit(g, w, h, 3, 1) }, // a third of the way round
  });
}
// a piece of rope: one tan, n broad slanting strokes along w. The ends meet, `e` pixels in from the sides
function ropeBit(g, w, h, n, e = 0) { fill(g, w, h, '#dfb878'); const s = (w - e * 2) / n; for (let i = -2; i <= n; i++) K.line(g, [[e + i * s, h * 1.02], [e + (i + 1.3) * s, -h * 0.02]], K.hex('#a8743c', 0.55), s * 0.26); }

// ---------- shapes
const alongZ = (g) => g.rotateX(Math.PI / 2), alongX = (g) => g.rotateZ(-Math.PI / 2);
const round = (x, y) => 1 - Math.abs(Math.atan2(x, y)) / Math.PI; // 1 at the top, 0 underneath, the same on both sides
// a turned shape, no empty triangles at its poles. Hard edges wherever two bands meet at more than `deg` degrees
const lathe = (prof, seg) => { const g = K.lathe(prof, { seg, smoothing: 1 }).toNonIndexed(), p = g.attributes.position, u = g.attributes.uv, P = [], U = [], A = V3(), B = V3(), C = V3(); for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); if (B.cross(C).length() > 1e-8) for (let k = i; k < i + 3; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); U.push(u.getX(k), u.getY(k)); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return o; };
const turn = (prof, seg = 20, deg = 30) => crisp(alongZ(lathe(prof, seg)), deg), reel = (prof, seg = 20, deg = 30) => crisp(alongX(lathe(prof, seg)), deg);
// a straight bar with its four long edges cut off flat, through rings [y, half width, half depth, middle z]. Both ends open unless capped
function bar(R, b, capA = true) {
  const pos = [], ring = R.map(([y, w, d, z]) => [[w, -d + b], [w, d - b], [w - b, d], [-w + b, d], [-w, d - b], [-w, -d + b], [-w + b, -d], [w - b, -d]].map(([x, q]) => [x, y, z + q])), tri = (...q) => { for (const v of q) pos.push(...v); };
  for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, A = ring[k], B = ring[k + 1]; tri(A[i], B[i], B[j]); tri(A[i], B[j], A[j]); }
  if (capA) for (let i = 1; i < 7; i++) tri(ring[0][0], ring[0][i], ring[0][i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return crisp(g, 25);
}
// one claw, [out, along, half width, outer height, inner height]: a kite section with one sharp ridge outside and a sharp edge inside
const CLAW = [[0.028, 0.098, 0.036, 0.03, 0.03], [0.075, 0.139, 0.037, 0.035, 0.032], [0.115, 0.158, 0.038, 0.039, 0.032], [0.152, 0.163, 0.038, 0.041, 0.032], [0.186, 0.156, 0.038, 0.041, 0.031], [0.215, 0.138, 0.037, 0.04, 0.029], [0.238, 0.111, 0.033, 0.035, 0.025], [0.252, 0.075, 0.027, 0.029, 0.02], [0.255, 0.025, 0.017, 0.019, 0.013], [0.238, -0.05, 0, 0, 0]];
function claw() {
  const pos = [], n = CLAW.length, R = CLAW.map(([r, z, w, o, i], k) => { const a = CLAW[Math.max(0, k - 1)], b = CLAW[Math.min(n - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nr = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; return [[0, r + nr * o, z + nz * o], [w, r, z], [0, r - nr * i, z - nz * i], [-w, r, z]]; });
  const put = (k, e) => pos.push(...R[k][e]);
  for (let k = 0; k < n - 1; k++) for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; put(k, e); put(k, f); put(k + 1, f); if (k < n - 2) { put(k, e); put(k + 1, f); put(k + 1, e); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return crisp(g, 30);
}
// the body from the side, [z, y]: low at the back, where the reel sits in it, and as tall as the barrel in front
const SIDE = [[-0.1, 0.14], [0.142, 0.14], [0.142, 0.328], [0.08, 0.328], [-0.135, 0.215]], HALF = 0.09;

function build(A) { // the two meshes: launcher with its reel, and hook
  const U = A.uv, onY = (g, name, y0, y1) => U(g, name, (x, y) => [0.5, (y - y0) / (y1 - y0)]), about = (g, name) => U(g, name, (x, y) => [0.5, round(x, y)]);
  const block = onY(crisp(K.extrude(SIDE, HALF * 2, { bevel: 0.009, bevelSeg: 1 }).rotateY(-Math.PI / 2), 28), 'body', 0.14, 0.328);
  const barrel = [about(turn([[0.084, 0.13], [0.084, 0.29], [0.106, 0.29], [0.106, 0.332], [0.078, 0.332]], 18), 'body'), U(turn([[0.078, 0.332], [0, 0.262]], 18), 'bore'), about(turn([[0.094, 0.14], [0.094, 0.19], [0.083, 0.19]], 18), 'band')].map((g) => g.translate(0, CY, 0));
  const grip = onY(bar([[-0.212, 0.045, 0.062, -0.122], [-0.202, 0.053, 0.07, -0.117], [0.15, 0.049, 0.058, 0.042]], 0.015), 'grip', -0.212, 0.15);
  // the reel, round its own axle: two plain discs and the rope between them
  const disc = (s) => { const g = reel([[0.1, 0], [FLANGE, 0], [FLANGE, 0.017], [FLANGE - 0.006, 0.024], [FLANGE - 0.03, 0.024], [FLANGE - 0.038, 0.012], [0, 0.012]]); if (s < 0) K.place(g, { s: [-1, 1, 1] }); return onY(g.translate(s * HALF, 0, 0), 'disc', -FLANGE, FLANGE); };
  const raw = alongX(lathe([[WOUND + 0.01, -HALF], [WOUND + 0.01, HALF]], 18)), ru = raw.attributes.uv; // the cell goes three times round
  const wound = crisp(U(raw, 'rope', (x, y, z, a, b, c, i) => { const t = i - i % 3, m = (ru.getX(t) + ru.getX(t + 1) + ru.getX(t + 2)); return [ru.getX(i) * 3 - Math.floor(m), ru.getY(i)]; }), 60);
  const bone = (g, k) => { const n = g.attributes.position.count, a = new Uint16Array(n * 4), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = k; w[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g; }; // body and reel are one mesh on two joints: one draw call
  // the hook. Its origin is the eye, where the rope is tied. A plain shaft, the spear point and three claws in line with its ridges
  const shaft = turn([[0, -0.066], [0.032, -0.05], [0.032, 0.13]], 8), tip = turn([[0.03, 0.1], [0.076, 0.17], [0, 0.335]], 6, 20);
  const hook = K.merge([tip, shaft, ...[0, 1, 2].map((i) => K.place(claw(), { r: [0, 0, i * TAU / 3] }))]);
  U(hook, 'steel', (x, y, z) => [0.5, (z + 0.066) / 0.3]);
  return { body: K.merge([bone(K.merge([block, ...barrel, grip]), 0), bone(K.merge([disc(1), disc(-1), wound]).translate(0, DY, DZ), 1)]), hook };
}
const cordGeo = () => { const g = new THREE.CylinderGeometry(ROPE_R, ROPE_R, 1, 7, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5); return g; }; // from 0 to 1 along +Z
const ropeTexture = () => K.paint(16, 32, (g, w, h) => { g.translate(w, 0); g.rotate(Math.PI / 2); ropeBit(g, h, w, 1); }, { wrap: true });

// one picture and one material for every copy with the same colours
const sets = new Map(); let SHAPES, CORD;
function look(palette) {
  const key = Object.keys(DESIGN).map((k) => palette?.[k] || '').join(); if (sets.has(key)) return sets.get(key);
  const A = picture(colours(DESIGN, palette)); SHAPES ??= build(A); const s = gearMat({ map: A.map, shine: A.shine }); sets.set(key, s); return s;
}
// Nodes: launcher (still part), drum (the reel, turns on X), claw (the hook), rope, muzzle
function addWeapon(M, parent = null, palette = null) {
  const w = M.joint('launcher', parent), mat = look(palette); CORD ??= gearMat({ map: ropeTexture() });
  const drum = M.joint('drum', w, [0, DY, DZ]), body = new THREE.SkinnedMesh(SHAPES.body, mat); body.name = 'body'; body.castShadow = body.receiveShadow = true; body.userData.keep = true; w.add(body);
  body.bind(new THREE.Skeleton([w, drum], [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, -DY, -DZ)]), new THREE.Matrix4()); // drawn in the launcher's own space, wherever that is
  const claw = M.joint('claw', w, [0, CY, STOW]); M.add(SHAPES.hook, mat, claw, { name: 'hook' });
  const rope = M.joint('rope', w, [0, CY, 0.262]); M.add(cordGeo(), CORD, rope, { name: 'cord' }); rope.visible = false;
  M.socket('muzzle', w, MUZZLE); return w;
}
// puts the hook's eye at `at` (launcher space; none = stowed), turned by twist about its own axis, stretches the rope to it and
// turns the reel by as much as has run off it
const _d = V3(0, 0, 0), _t = new THREE.Quaternion(), FWD = V3(0, 0, 1), HOME = V3(0, CY, STOW);
export function poseWeapon(J, at = null, twist = 0) {
  J.claw.position.copy(at || HOME); _d.subVectors(J.claw.position, J.rope.position); const l = _d.length(); _d.divideScalar(l);
  J.rope.quaternion.setFromUnitVectors(FWD, _d); J.claw.quaternion.copy(J.rope.quaternion).multiply(_t.setFromAxisAngle(FWD, twist)); J.rope.scale.set(1, 1, l); J.rope.visible = !!at && l > 0.08;
  J.drum.rotation.x = at ? (l - (STOW - 0.262)) / WOUND : 0;
  if (J.rope.visible) { const g = J.rope.children[0].geometry, p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, p.getZ(i) * l / 0.09); u.needsUpdate = true; } // the twist keeps its size
}
export function weapon(opts = {}) { const M = new K.Model('base_grappling_hook'); addWeapon(M, null, opts.palette); return M.bake(); }

// ---------- views
function buildField(opts = {}) {
  const M = new K.Model('gear_base_grappling_hook'), f = M.joint('float', null, [0, 0.72, 0]), tilt = M.joint('tilt', f); tilt.rotation.set(-0.3, -0.9, 0, 'YXZ'); tilt.scale.setScalar(1.15); tilt.userData.rest.r.copy(tilt.rotation); tilt.userData.rest.s.copy(tilt.scale);
  const w = addWeapon(M, tilt, opts.palette); w.position.set(0, -0.16, -0.17); w.userData.rest.p.copy(w.position); return M.root;
}
function buildHeld(opts = {}) {
  const M = new K.Model('held'), pip = makePip(); M.pip = pip; M.root.add(pip.root); M.grip = V3(0.59, 0.93, 3.5);
  const w = addWeapon(M, null, opts.palette); pip.J.handR.add(w); M.gun = w; return M;
}
// the same shot, 3 m to the top of a low board wall, so the whole flight is in the picture. One claw comes down behind the beam and its point goes into the wood
let BOARDS; const WALL_D = 0.3, WALL_BACK = -0.002; // the beam's depth; its back face, seen from the hook's eye
function buildWall(opts) {
  const M = buildHeld(opts); M.pip.root.position.z = -1.6; M.grip.z -= 1.6; BOARDS ??= gearMat({ map: K.paint(128, 128, (g, w, h) => { wood(g, w, h, { base: '#c08a54', dark: '#8a5630', light: '#e6bb84', n: 8, seed: 9 }); }) });
  const top = M.grip.y - ROPE_R, z = M.grip.z + WALL_BACK - WALL_D / 2, w = M.joint('wall', null, [M.grip.x, 0, z]), lay = (g, u, along) => { // the grain runs along the beam and up the boards; cut ends show plain wood
    const p = g.attributes.position, n = g.attributes.normal, a = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), end = (along ? nx : ny) > 0.8, q = along ? [end ? z * 0.1 : nz > ny ? y : z, x] : [nx > nz ? z : x, y]; a.setXY(i, 0.5 + u + q[0] * 0.8, end ? 0.5 : 0.5 + q[1] * 0.85); } return g; };
  const parts = [lay(block(1.0, 0.27, WALL_D, 0.02), 0, true).translate(0, top - 0.135, 0)]; for (const i of [-1, 0, 1]) parts.push(lay(block(0.29, top - 0.24, 0.17, 0.014), 0.3 * i, false).translate(i * 0.3, (top - 0.24) / 2, 0));
  const g = K.merge(parts); M.add(K.shadeBelow(g, 0, 0.5, 0.72), BOARDS, w, { name: 'wall' });
  M.chips = [0, 1, 2, 3, 4].map((i) => { const c = M.joint('chip' + i, w, [0, top - 0.2, -WALL_BACK]); M.add(lay(block(0.075, 0.03, 0.045, 0.008), 0.1 * i, true), BOARDS, c, { name: 'chip' }); c.visible = false; return c; }); return M;
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), E = new THREE.Euler();
// one hand forward and a little out to the side, the other back for balance. The launcher stays level
function holdPose(M, t, dt, { kick = 0, lean = 0 } = {}) {
  const { pip } = M, J = pip.joints; pip.pose(t, 'stand', dt); const b = Math.sin(t * 2.1);
  J.head.rotation.set(-0.04, 0.03, 0.11 + 0.02 * b); J.spine.rotation.set(0.03 - lean * 0.2 - kick * 0.1, 0.05, 0.03); // he leans his head a little away, so the reel stays clear of his cheek
  J.armR.rotation.set(-1.17 - 0.03 * b - kick * 0.1, 0, 1.08); J.foreR.rotation.set(-0.12 + lean * 0.05, 0, 0); J.handR.rotation.set(0, -0.8, 0);
  J.armL.rotation.set(0.5 + lean * 0.35 + 0.03 * b, 0, -0.75 - lean * 0.2); J.foreL.rotation.set(-0.7, 0, 0);
  J.legL.rotation.set(-0.3 - lean * 0.1, 0, -0.05); J.footL.rotation.x = 0.3 + lean * 0.1; J.shinL.rotation.x = 0; J.legR.rotation.set(0.28, 0, 0.06); J.shinR.rotation.x = 0.05; J.footR.rotation.x = -0.3;
  J.hips.position.y -= 0.012; pip.root.updateMatrixWorld(true); const w = M.gun; w.parent.getWorldQuaternion(q1).invert(); pip.root.getWorldQuaternion(q2); q1.multiply(q2).multiply(q2.setFromEuler(E.set(-kick * 0.18, 0, 0))); w.quaternion.copy(q1); w.position.set(0, 0, 0); w.updateMatrixWorld(true);
}
const bump = (t, a, b, c, d) => sstep(a, b, t) * (1 - sstep(c, d, t));
const T_FIRE = 2.8, _p = V3(0, 0, 0); // seconds
function animFire(group, t, dt) { // 0.4 shoot, 0.85 lands, 1.0 grips and pulls tight, 1.75 lets go, 2.4 home
  const M = group.userData.model, u = t % T_FIRE; M.rest();
  const wall = !!M.chips, off = wall ? 1.75 : 0.95, home = off + 0.65; // with nothing to grip it comes straight back
  const taut = wall ? bump(u, 1.0, 1.12, 1.6, 1.75) : 0, kick = bump(u, 0.39, 0.44, 0.48, 0.75) + 0.6 * bump(u, home - 0.04, home, home + 0.02, home + 0.25);
  holdPose(M, t, dt, { kick, lean: taut });
  const f = clamp((u - 0.4) / 0.45, 0, 1), back = clamp((u - off) / 0.65, 0, 1), out = u < off, go = out ? 1 - (1 - f) ** 1.5 : 1 - back ** 1.6;
  _p.copy(M.grip); M.root.localToWorld(_p); M.gun.worldToLocal(_p); _p.z += out ? 0.1 * (1 - sstep(0.95, 1.05, u)) : 0; _p.lerp(HOME, 1 - go);
  _p.y += 0.34 * (out ? Math.sin(Math.PI * Math.min(1, f * 0.8)) * (1 - sstep(0.85, 0.95, u)) : 1.4 * Math.sin(Math.PI * Math.sqrt(back)) * (1 - back)); // over the top, then down behind it
  poseWeapon(M.J, go > 0.001 ? _p : null, Math.PI * (out ? sstep(0, 0.7, f) : 1 - sstep(0.4, 1, back)));
  if (wall) M.chips.forEach((c, i) => { const k = (u - 1.0) / 0.45, a = i - 2; c.visible = k > 0 && k < 1; if (!c.visible) return; c.position.x += a * 0.2 * k; c.position.y += 0.5 * k - 0.85 * k * k + 0.03 * (i % 2); c.position.z += (0.14 + 0.05 * (i % 2)) * k; c.rotation.set(k * 7 + i, k * 5 * a, 0); c.scale.setScalar(1 - k * k); }); // splinters where the point goes in
}

export default {
  id: 'gear_base_grappling_hook', label: 'Grappling Hook', family: 'Weapons', old: 'gear_base_grappling_hook',
  blurb: 'A dark launcher with a reel of rope on its back, one orange band and a slanted red grip. It fires a bright steel hook with a spear point and three claws.',
  palette: [{ key: 'body', label: 'Body', design: DESIGN.body }, { key: 'band', label: 'Band', design: DESIGN.band }, { key: 'grip', label: 'Grip', design: DESIGN.grip }, { key: 'steel', label: 'Hook', design: DESIGN.steel }],
  build: buildField, anims: ['idle'],
  animate(group, t) { const J = group.userData.model.rest(); J.float.position.y += 0.035 * Math.sin(t * 2.2); J.float.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.6, 1.35], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: (o) => buildHeld(o).root, anims: ['idle', 'fire'], hitbox: [], animate(group, t, { anim, dt }) { if (anim === 'fire') return animFire(group, t, dt); const M = group.userData.model; M.rest(); holdPose(M, t, dt); poseWeapon(M.J); } },
    { label: 'Firing at a wall', build: (o) => buildWall(o).root, anims: ['fire'], hitbox: [], animate(group, t, { dt }) { animFire(group, t, dt); } },
  ],
  notes: 'weapon({ palette }) returns the bare launcher: grip at the origin (middle of the fist), points along +Z. Nodes: launcher, drum (the reel, turns on X; it is a joint of the one skinned launcher mesh, so copy the weapon with weapon() or SkeletonUtils.clone, not with .clone()), claw (the hook; its origin is the eye the rope is tied to, reparent it to the world while it flies), '
    + 'rope (a cylinder 1 m long along +Z: aim it and set scale.z to the length), muzzle (0, 0.235, 0.332). poseWeapon(J, at, twist) does all of it for a hook position in launcher space, turns the reel by the rope that has run out and keeps the twist of the rope its true size; no position = stowed. '
    + 'The claws curve back and bite when pulled: land the hook past the edge, turned so that one claw points down, then pull. '
    + 'The game looks up no node by name today; weapons.js takes the tip of the bounding box as the muzzle, so give the record a muzzle. '
    + 'In the Held views the right hand is turned 0.8 rad about the forearm and the launcher is then levelled; the grip needs the same in the game. In the field it is shown at 1.15 times its held size. The wall and its splinters belong to the preview.',
};
