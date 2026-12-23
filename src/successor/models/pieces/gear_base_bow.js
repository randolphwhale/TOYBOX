// Toy recurve bow and its arrow. Ideas tried on paper:
//   A  a plank of honey wood bent like a ruler, red tape grip: friendly, but it is the old bow with rounder edges.
//   B  a coat-hanger of teal rubber with a big yellow ring to shoot through: original, but the ring outgrows Pip's hand.
//   C  a lacquered red recurve, thick as a toy skateboard: the riser steps aside to make a window for the arrow, teal wrap, yellow
//      knobs on tips that flick forward. Picked: it reads as a bow from the side AND from the front.
// Space of the bow: origin = middle of the grip (where the palm is), +Z = where it shoots, limbs along Y. The arrow lies on the shelf
// above the fist (y = ARROW_Y), not through the fist.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { V3, THREE, mix, clamp, sstep, TAU } = K;
const C = { red: '#e8383d', deep: '#b81f35', cream: '#fff0cf', teal: '#17b3a2', yellow: '#ffc928', shaft: '#ffe0a0', string: '#fff8e4' };
export const ARROW_Y = 0.168, DRAW = 0.3, ARROW_LEN = 0.84;
const YC = 0.05;                                   // the limbs mirror about this height

// ---------- the bow's spine: [y, z, half width, half thickness, x offset]
const LIMB = [ // upper limb from where it leaves the riser to the tip
  [0.262, 0.028, 0.078, 0.045], [0.325, -0.012, 0.086, 0.038], [0.39, -0.08, 0.081, 0.034], [0.445, -0.147, 0.070, 0.031],
  [0.497, -0.186, 0.058, 0.029], [0.546, -0.176, 0.048, 0.028], [0.578, -0.128, 0.040, 0.028], [0.588, -0.082, 0.034, 0.027]];
const RISER = [[-0.112, 0.026, 0.062, 0.048, 0], [-0.07, 0.006, 0.043, 0.042, 0], [-0.005, -0.004, 0.049, 0.05, 0], [0.065, 0.004, 0.043, 0.043, 0],
  [0.113, 0.02, 0.06, 0.05, 0.004], [0.142, 0.03, 0.049, 0.05, 0.036], [0.168, 0.034, 0.032, 0.049, 0.062], [0.196, 0.036, 0.034, 0.047, 0.058], [0.228, 0.034, 0.064, 0.046, 0.02]];
const SPINE = [...LIMB.map((q) => [2 * YC - q[0], q[1], q[2], q[3], 0]).reverse(), ...RISER, ...LIMB.map((q) => [...q, 0])];
const curve = (k) => new THREE.CatmullRomCurve3(SPINE.map((q) => k(q)), false, 'centripetal');
const at = (() => { // position, tangent and size at 0..1 along the control points
  const n = SPINE.length - 1;
  return (v) => { const x = clamp(v, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, a = SPINE[Math.max(0, i - 1)], b = SPINE[i], c = SPINE[i + 1], d = SPINE[Math.min(n, i + 2)];
    const o = b.map((_, k) => K.cr(a[k], b[k], c[k], d[k], t)); return { y: o[0], z: o[1], w: o[2], h: o[3], x: o[4] }; };
})();
const frame = (v) => { const p = at(v), a = at(v - 0.004), b = at(v + 0.004), T = V3(0, b.y - a.y, b.z - a.z).normalize(); return { p, T, N: V3(0, -T.z, T.y) }; }; // N: toward the target side
const vAtY = (y) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; at(m).y < y ? a = m : b = m; } return a; };
// a skin round the spine between v0 and v1. grow: added to both half sizes. e: squareness
function sweep(v0, v1, { seg = 12, rings = 40, grow = 0, e = 2.7, capA = true, capB = true, bump = null } = {}) {
  const fr = []; for (let j = 0; j <= rings; j++) fr.push(frame(mix(v0, v1, j / rings)));
  return K.skinGrid(seg, rings, (u, v) => { const { p, N } = fr[Math.round(v * rings)], a = u * TAU, c = Math.cos(a), s = Math.sin(a), r = 1 / Math.pow(Math.abs(c) ** e + Math.abs(s) ** e, 1 / e), g = grow + (bump ? bump(u, v) : 0);
    return V3(p.x + c * r * (p.w + g), p.y, p.z).addScaledVector(N, s * r * (p.h + g)); }, { capA, capB });
}
const dye = (g, c) => K.tint(g, () => c);
const col = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
// stripe of inlay on the target side of a limb: a shallow raised strip with a rounded end
function inlay(v0, v1) {
  const n = 16, pos = [], idx = [], nor = [];
  for (let j = 0; j <= n; j++) { const t = j / n, { p, N } = frame(mix(v0, v1, t)), w = p.w * 0.36 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 5)), 0.5) + 0.0015;
    for (const [s, l] of [[-1, -0.004], [-0.72, 0.0042], [0.72, 0.0042], [1, -0.004]]) { const q = V3(p.x + s * w, p.y, p.z).addScaledVector(N, p.h + l); pos.push(q.x, q.y, q.z); const m = V3(s * 0.35, 0, 0).add(N).normalize(); nor.push(m.x, m.y, m.z); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i, b = a + 1, c = a + 4, d = c + 1; idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  const m = 8 * 18 + 6, A = V3().fromArray(pos, idx[m] * 3), B = V3().fromArray(pos, idx[m + 1] * 3), D = V3().fromArray(pos, idx[m + 2] * 3); if (B.sub(A).cross(D.sub(A)).dot(V3().fromArray(nor, idx[m] * 3)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx);
  return dye(g, C.cream);
}
// limb joints sit on the spine at these heights (upper limb; the lower one mirrors them)
const JY = [0.25, 0.335, 0.425], FLEX = [0.36, 0.36, 0.28];
const V_APEX = vAtY(0.505), V_APEX_L = vAtY(2 * YC - 0.505);

function bowGeo() {
  const body = sweep(0, 1, { seg: 12, rings: 40 });
  K.tint(body, (x, y, z, nx, ny, nz) => { const a = col(C.red), b = col(C.deep), k = clamp(0.5 - nz * 0.62, 0, 1) * 0.75; return a.map((q, i) => mix(q, b[i], k)); }); // the belly (string side) is a deeper red
  // five rolls of tape, wound at a slant, with darker grooves
  const roll = (u, v) => Math.sqrt(Math.abs(Math.sin((v * 5 + 0.13 * Math.sin(u * TAU)) * Math.PI))) * Math.min(1, v * 12, (1 - v) * 12);
  const wrap = sweep(vAtY(-0.122), vAtY(0.1), { seg: 10, rings: 30, grow: 0.0025, e: 2.3, bump: (u, v) => 0.0105 * roll(u, v) }), wu = wrap.attributes.uv; let wi = 0;
  { const a = col(C.teal); K.tint(wrap, () => { const k = mix(0.5, 1, sstep(0.1, 0.75, roll(wu.getX(wi), wu.getY(wi++)))); return a.map((q) => q * k); }); }
  const parts = [body, wrap, inlay(vAtY(0.258), vAtY(0.5)), inlay(vAtY(2 * YC - 0.5), vAtY(2 * YC - 0.258))];
  for (const s of [1, -1]) {
    const v = s > 0 ? 1 : 0, { p, T } = frame(v), d = T.clone().multiplyScalar(s), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
    const cap = K.lathe([[0.034, -0.026], [0.047, -0.019], [0.049, 0.005], [0.04, 0.029], [0.021, 0.042], [0, 0.046]], { seg: 10, smoothing: 1 }); K.smooth(cap); cap.applyQuaternion(q); cap.translate(p.x, p.y, p.z); parts.push(dye(cap, C.yellow));
    // the end of the string lies on the belly from the tip to where it lifts off
    const va = s > 0 ? V_APEX : V_APEX_L, pts = []; for (let i = 0; i <= 4; i++) { const f = frame(mix(va, v, i / 4)); pts.push(V3(0, f.p.y, f.p.z).addScaledVector(f.N, -(f.p.h + 0.006))); }
    parts.push(dye(K.tube(pts, 0.0105, 0.0105, { seg: 6, rings: 7, up: V3(1, 0, 0) }), C.string));
  }
  return K.merge(parts);
}

// ---------- the arrow: origin at the nock, flies along +Z
export function arrowGeo(len = ARROW_LEN) {
  const R = 0.0235, parts = [], turn = (g) => g.rotateX(Math.PI / 2);
  parts.push(dye(turn(K.lathe([[R, 0.01], [R, len - 0.16]], { seg: 10 })), C.shaft));
  parts.push(dye(turn(K.lathe([[0, -0.022], [0.024, -0.018], [0.036, 0.004], [0.034, 0.03], [0.022, 0.04]], { seg: 10, smoothing: 1 })), C.red));
  // a plump gumdrop point with a rolled skirt: a soft triangle from every side
  const head = K.lathe([[0.018, len - 0.176], [0.066, len - 0.2], [0.09, len - 0.186], [0.092, len - 0.164], [0.07, len - 0.108], [0.043, len - 0.046], [0.024, len - 0.012], [0, len]], { seg: 14, smoothing: 1 });
  K.smooth(turn(head)); parts.push(dye(head, C.yellow));
  const f = K.extrude([[0.05, 0.012], [0.235, 0.012], [0.2, 0.062], [0.13, 0.1], [0.045, 0.108], [0.022, 0.09], [0.04, 0.05]], 0.02, { bevel: 0.007, bevelSeg: 1, curve: true, seg: 2 });
  for (let i = 0; i < 3; i++) { const g = f.clone(); g.rotateY(-Math.PI / 2); g.rotateZ(i * TAU / 3); parts.push(dye(g, i ? C.teal : C.red)); }
  return K.merge(parts);
}
const toyMat = () => K.mat('#ffffff', { finish: 'satin', spec: 0.22, sharp: 34 });

// the bare weapon. root.userData.setDraw(k, { arrow, ring }): k 0..1; ring shakes the string after a shot (metres)
export function weapon({ arrow = true } = {}) {
  const M = new K.Model('base_bow'), names = ['grip'], jy = {}; M.joint('grip');
  for (const [s, k] of [[1, 'U'], [-1, 'D']]) { let par = 'grip', last = [0, 0]; JY.forEach((y, i) => { const Yy = s > 0 ? y : 2 * YC - y, z = at(vAtY(Yy)).z, n = `limb${k}${i + 1}`; M.joint(n, par, [0, Yy - last[0], z - last[1]]); last = [Yy, z]; par = n; names.push(n); });
    const f = frame(s > 0 ? V_APEX : V_APEX_L), q = V3(0, f.p.y, f.p.z).addScaledVector(f.N, -(f.p.h + 0.006)); jy[k] = M.socket('string' + k, par, [0, q.y - last[0], q.z - last[1]]); }
  M.skin(bowGeo(), toyMat(), names, { name: 'bowBody', weight: (x, y) => { const k = y > YC ? 'U' : 'D', h = Math.abs(y - YC) + YC, w = {}, b = 0.034; let left = 1;
    for (let i = 2; i >= 0; i--) { const t = sstep(JY[i] - b, JY[i] + b, h) * left; if (t > 0) w[`limb${k}${i + 1}`] = t; left -= t; } if (left > 1e-4) w.grip = left; return w; } });
  const sm = K.mat(C.string, { finish: 'cloth', glow: 0.22 }), unit = new THREE.CylinderGeometry(0.0095, 0.0095, 1, 6), lines = [0, 1].map((i) => M.add(unit, sm, M.root, { name: 'line' + i }));
  M.joint('nock', M.root); M.add(K.ball(0.0135, 0.03, 0.0135, 8), K.mat(C.red, { finish: 'satin' }), 'nock', { name: 'serving' }); // bead of thread where the arrow clips on
  const load = M.joint('load', M.root, [0, ARROW_Y, 0]); M.add(arrowGeo(), toyMat(), load, { name: 'loadArrow' });
  const root = M.bake(), chain = (o) => { const q = V3(0, 0, 0), m = new THREE.Matrix4(); m.identity(); for (let p = o; p && p !== root; p = p.parent) { p.updateMatrix(); m.premultiply(p.matrix); } return q.applyMatrix4(m); };
  const bend = (f) => { for (const [s, k] of [[-1, 'U'], [1, 'D']]) for (let i = 0; i < 3; i++) M.J[`limb${k}${i + 1}`].rotation.x = s * f * FLEX[i]; };
  const need = (z) => { const n = V3(0, ARROW_Y, z); return chain(jy.U).distanceTo(n) + chain(jy.D).distanceTo(n); };
  bend(0); const z0 = chain(jy.U).z, L0 = need(z0);
  // how far the limbs must bend so the string keeps its length, solved once for 25 draws
  const table = []; for (let i = 0; i <= 24; i++) { const z = z0 - DRAW * i / 24; let a = 0, b = 1.5; for (let q = 0; q < 26; q++) { const m = (a + b) / 2; bend(m); need(z) > L0 ? a = m : b = m; } table.push(i ? a : 0); }
  const up = V3(0, 1, 0), d = V3(0, 0, 0), n = V3(0, 0, 0);
  const setDraw = (k, { arrow: on = arrow, ring = 0 } = {}) => {
    k = clamp(k, 0, 1); const x = k * 24, i = Math.min(23, Math.floor(x)); bend(mix(table[i], table[i + 1], x - i) - ring * 0.5);
    const a = [chain(jy.U), chain(jy.D)], z = z0 - DRAW * k; n.set(0, ARROW_Y, z + ring);
    lines.forEach((m, q) => { d.copy(n).sub(a[q]); m.position.copy(n).add(a[q]).multiplyScalar(0.5); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(up, d.normalize()); });
    M.J.nock.position.copy(n); load.position.set(0, ARROW_Y, z); load.rotation.set(0, 0, 0); load.scale.setScalar(1); load.visible = on; root.userData.draw = k; return z;
  };
  Object.assign(root.userData, { setDraw, load, lines, z0, flex: table[24] }); root.stockDraw = { load, lines, setDraw }; setDraw(0); return root;
}
// the projectile as the game has it: centred, 0.12 above its origin
export function projectile({ len = 0.9 } = {}) { const M = new K.Model('base_arrow'); const p = M.joint('pivot', M.root, [0, 0.12, 0]); M.add(arrowGeo(len), toyMat(), p, { p: [0, 0, -len / 2], name: 'arrow' }); return M.bake(); }

// ---------- view 0: on the stand
function buildPickup() {
  const M = new K.Model('gear_base_bow'); addStand(M, { color: C.red, hover: 0.8 }); const w = weapon(); w.rotation.x = 0; w.position.y = -YC; const tilt = M.joint('tilt', 'float', [0, 0, 0], [0, -1.15, 0.16]); tilt.add(w); M.root.userData.bow = w; const g = M.bake(); g.updateMatrixWorld(true); return g;
}
const animPickup = (g, t) => { bobStand(g.userData.model, t, { y: 0.8 }); g.updateMatrixWorld(true); }; // the skinned limbs need fresh matrices for bounds

// ---------- view 1: Pip shoots
const L1 = 0.11, L2 = 0.1 + 0.108 * 0.92, S = 1.25;
// put the palm on a world point: bend the elbow until the length fits, turn the arm toward it, then roll the elbow round that line
function grab(pip, k, target, roll = 0) {
  const arm = pip.joints['arm' + k], fore = pip.joints['fore' + k], a = V3(0, 0, 0), p = V3(0, 0, 0), q = new THREE.Quaternion(), pq = new THREE.Quaternion();
  pip.reach(k, target); arm.getWorldPosition(a); const D = clamp(a.distanceTo(target) / S, 0.12, L1 + L2 - 1e-4), c = (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2); fore.rotation.set(-Math.acos(clamp(c, -1, 1)), 0, 0); pip.root.updateMatrixWorld(true);
  pip.J['hand' + k].getWorldPosition(p); const dir = target.clone().sub(a).normalize(); q.setFromUnitVectors(p.sub(a).normalize(), dir).premultiply(new THREE.Quaternion().setFromAxisAngle(dir, roll));
  arm.parent.getWorldQuaternion(pq); const w = arm.getWorldQuaternion(new THREE.Quaternion()).premultiply(q); arm.quaternion.copy(pq.invert().multiply(w)); pip.root.updateMatrixWorld(true); return pip.J['hand' + k].getWorldPosition(p);
}
// Pip's arms are short and his head is wide, so the pose was solved for clearance: [string at rest, full draw]. He turns side-on and
// pushes the bow out while he pulls. yaw: turn of the body, cant: lean of the bow away from his face, lean / tip: spine
export const AIM = { yaw: [-1.162, -1.622], hand: [[-0.162, 0.654, 0.569], [-0.25, 0.687, 0.663]], cant: [0.436, 0.422], lean: [0.391, 0.344], tip: [-0.131, 0], look: [0.07, -0.08, -0.1], palm: 0.095, rollR: 1.2, rollL: -1.1 };
function buildAim() {
  const g = new THREE.Group(), pip = makePip(), bow = weapon(); g.add(pip.root, bow); const shot = projectile({ len: ARROW_LEN }); shot.name = 'shot'; g.add(shot); Object.assign(g.userData, { pip, bow, shot }); return g;
}
const LOOP = 3.2;
function animAim(g, t, { anim = 'shoot', dt = 1 / 60 } = {}) {
  const { pip, bow, shot } = g.userData, J = pip.joints, u = anim === 'shoot' ? t % LOOP : 1.2, A = AIM;
  // 0 nocked, 0.25-1.0 draw, hold to 1.5, let go, 1.95 the hand goes down for a new arrow, 2.3 comes up with it, 2.95 nocked
  const k = u < 1.5 ? K.ease(clamp((u - 0.25) / 0.75, 0, 1)) : 0, since = u - 1.5, ring = since > 0 ? 0.045 * Math.exp(-since * 7) * Math.sin(since * 62) : 0, kick = since > 0 ? Math.exp(-since * 6) * Math.min(1, since * 30) : 0;
  const f = u < 1.5 ? k : 1 - K.ease(clamp((u - 1.85) / 0.75, 0, 1)), X = (q) => mix(q[0], q[1], f), yaw = X(A.yaw), qy = (a) => new THREE.Quaternion().setFromAxisAngle(K.Y, a);
  pip.pose(t, 'stand', dt); const br = Math.sin(t / LOOP * TAU) * 0.003;
  J.hips.rotation.set(0, yaw * 0.35, 0); // the lean is toward the target, whatever way the hips face
  J.spine.quaternion.copy(qy(-yaw * 0.35)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(X(A.lean), 0, X(A.tip)))).multiply(qy(yaw));
  J.legL.rotation.set(0.12, 0, -0.14); J.legR.rotation.set(-0.12, 0, 0.14); J.footL.rotation.set(-0.12, -0.1, 0.14); J.footR.rotation.set(0.12, 0.3, -0.14); pip.root.updateMatrixWorld(true);
  // the head faces the target on its own, with a small tilt over the arrow
  J.head.quaternion.copy(J.spine.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...A.look)))); pip.root.updateMatrixWorld(true);
  const palm = grab(pip, 'R', V3(X(A.hand.map((q) => q[0])), X(A.hand.map((q) => q[1])) + br, X(A.hand.map((q) => q[2]))), A.rollR);
  bow.position.copy(palm); bow.rotation.set(-kick * 0.07, 0, X(A.cant)); const reload = u > 2.25, z = bow.userData.setDraw(k, { arrow: u < 1.5 || reload, ring }); bow.updateMatrixWorld(true);
  const P = A.palm, load = bow.userData.load, onString = V3(0, ARROW_Y, z - P).applyMatrix4(bow.matrixWorld), back = V3(0, ARROW_Y, bow.userData.z0 - DRAW - P).applyMatrix4(bow.matrixWorld), hip = V3(-0.5, 0.52, 0.02);
  let hand = onString; if (since > 0) { const a = K.ease(clamp(since / 0.12, 0, 1)), b = K.ease(clamp((u - 1.8) / 0.42, 0, 1)), c = K.ease(clamp((u - 2.32) / 0.6, 0, 1)); hand = back.clone().lerp(back.clone().add(V3(-0.05, 0.02, -0.04)), a).lerp(hip, b).lerp(onString, c);
    if (reload) { const pop = K.ease(clamp((u - 2.25) / 0.14, 0, 1)), n = bow.worldToLocal(hand.clone()); load.scale.setScalar(Math.max(0.01, pop)); load.rotation.set(mix(0.2, 0, c), mix(-0.7, 0, c), 0, 'YXZ'); load.position.copy(n).add(V3(0, 0, P).applyEuler(load.rotation)); } }
  grab(pip, 'L', hand, A.rollL);
  // the loosed arrow
  const fly = since > 0 && since < 0.3; shot.visible = fly; if (fly) { const p = V3(0, ARROW_Y, bow.userData.z0 + ARROW_LEN / 2 + since * 14).applyMatrix4(bow.matrixWorld); shot.position.copy(p).y -= 0.12; shot.rotation.z = 0; }
}

// ---------- view 2: the arrow, flying and stuck
function buildArrow() {
  const M = new K.Model('arrows'), k = 1.35, fly = M.joint('fly', M.root, [0, 1.35, 0.55], [0, Math.PI / 2, 0]), roll = M.joint('roll', fly);
  M.add(arrowGeo(0.9), toyMat(), roll, { p: [0, 0, -0.45 * k], s: k, name: 'arrow' });
  // trail: one tapering ribbon of air with two thin lines beside it
  const cone = (r, l) => K.lathe([[0, 0], [r * 0.45, l * 0.35], [r, l * 0.85], [r * 0.7, l * 0.97], [0, l]], { seg: 10, smoothing: 2 }).rotateX(Math.PI / 2).translate(0, 0, -l);
  const air = M.joint('trail', fly, [0, 0, -0.45 * k - 0.05]); M.add(K.merge([cone(0.042, 0.62), ...[0, 1, 2].map((i) => cone(0.013, 0.36).translate(Math.sin(i * TAU / 3 + 0.5) * 0.15, Math.cos(i * TAU / 3 + 0.5) * 0.15, 0.06))]), K.glow('#fffbe6', { opacity: 0.72 }), air, { name: 'air', shadow: false });
  // a fence post with a chamfered top
  const post = K.loft([[0, 0.17, 0.17, 0, 4], [0.03, 0.185, 0.185, 0, 4], [0.4, 0.165, 0.165, 0, 4], [0.76, 0.172, 0.172, 0, 4], [0.83, 0.168, 0.168, 0, 4], [0.875, 0.13, 0.13, 0, 3.6]], { seg: 20, rings: 12 });
  const grain = K.paint(64, 128, (g, w, h) => { K.vgrad(g, w, h, [[0, '#c98a4c'], [0.55, '#a9672f'], [1, '#7a4420']]); g.lineWidth = 2; g.strokeStyle = 'rgba(94,50,20,.38)'; for (let i = 0; i < 7; i++) { const x = 5 + i * 9; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 4, h * 0.3, x - 4, h * 0.6, x + 1, h); g.stroke(); } });
  M.add(post, K.mat('#ffffff', { finish: 'matte', map: grain }), M.root, { p: [0.55, 0, -0.35], name: 'post' });
  const stuck = M.joint('stuck', M.root, [0.55 - 0.165, 0.56, -0.35], [0.16, Math.PI / 2, 0, 'YXZ']); stuck.rotation.order = 'YXZ'; stuck.userData.rest.r.copy(stuck.rotation);
  M.add(arrowGeo(0.9), toyMat(), stuck, { p: [0, 0, -0.8], name: 'stuckArrow' }); // the point is 0.1 deep
  return M.bake();
}
function animArrow(g, t) { const J = g.userData.model.rest(), u = t % 2.5; J.roll.rotation.z = t * TAU * 0.4; J.fly.position.y += Math.sin(t * TAU * 0.4) * 0.03; J.fly.rotation.z = 0; J.trail.scale.set(1, 1, 1 + 0.12 * Math.sin(t * TAU * 2.4)); const q = Math.exp(-u * 4.5) * 0.09; J.stuck.rotation.x += q * Math.sin(u * 48); J.stuck.rotation.y += q * 0.5 * Math.cos(u * 41); }

// ---------- view 3: the bare bow
function buildBare() { const g = new THREE.Group(), w = weapon(); w.position.y = 0.6; g.add(w); g.userData.bow = w; g.updateMatrixWorld(true); return g; }
function animBare(g, t, { anim } = {}) { const u = t % 2.6, b = g.userData.bow; if (anim !== 'draw') { b.userData.setDraw(0, { arrow: false }); return; }
  const k = u < 1.6 ? K.ease(clamp((u - 0.15) / 0.95, 0, 1)) : 0, s = u - 1.6; b.userData.setDraw(k, { arrow: u < 1.6 && u > 0.1 || u > 2.4, ring: s > 0 ? 0.045 * Math.exp(-s * 6) * Math.sin(s * 62) : 0 }); }

const HELD = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged by the bow" }];
export default {
  id: 'gear_base_bow', label: 'Bow', family: 'Weapons', old: 'gear_base_bow',
  blurb: 'A stout red toy recurve with a teal wrapped grip and yellow knobs, thick from every side. The limbs really bend, and the arrow has a fat yellow point and three broad fins.',
  build: buildPickup, anims: ['idle'], animate: animPickup,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.45], sensor: true, note: 'collect sensor, drawn round the stand, bow and arrow' }],
  views: [
    { label: 'In the field', build: buildPickup, animate: animPickup, anims: ['idle'], ground: 'grass' },
    { label: 'Aiming', build: buildAim, animate: animAim, anims: ['shoot'], hitbox: HELD },
    { label: 'Arrow', build: buildArrow, animate: animArrow, anims: ['idle'], hitbox: [{ type: 'sphere', size: [0.12], pos: [0.5, 1.35, 0.55], sensor: true, note: 'projectile radius 0.12, as in the game' }] },
    { label: 'Close up', build: buildBare, animate: animBare, anims: ['draw', 'rest'], hitbox: [] },
  ],
  notes: 'Origin = middle of the grip, shoots along +Z, limbs along Y, as now. root.stockDraw = { load, lines, setDraw }: load is the joint "load" (the nocked arrow, origin at its nock), lines are the meshes "line0" (upper) and "line1" (lower), '
    + 'unit cylinders scaled in Y like the old ones. In weaponMotion.drawString(group, q) return early with group.stockDraw.setDraw(q, { arrow: q > .01 }) when setDraw exists: the old numbers (string ends at y .462, z .231, travel .44) do not fit this bow. '
    + 'setDraw(k, { arrow, ring }) moves the nock from z -.222 to -.522, bends limbU1-3 and limbD1-3 by a solved amount so the string never stretches, ends the string where it lifts off each limb (sockets stringU, stringD) and slides the arrow. '
    + 'ring (metres) shakes the string after a shot: .045 * exp(-7t) * sin(62t). The arrow lies on a shelf above the fist at y .168, not through the grip, so use muzzle [0, .168, .62] (at rest) instead of [0, 0, .54]. '
    + 'Do not merge the bow: "bowBody" is one skinned mesh. Projectile: projectile() returns the arrow centred 0.12 above its origin, 0.9 long, radius 0.12 unchanged. It has a point, not a suction cup, because it can stick at any angle and into round things: for the 2.5 s stick, stop it with the point 0.1 deep and let it quiver. '
    + 'Aiming: Pip needs the AIM pose (side-on, spine leaning, bow leaning about 25 degrees away from his face); with the old pose, both arms straight ahead, the string would cut through his head.',
};
