// Zoom Boots. What defines the Build 42 pair and is kept: candy red boot, thick white sole, flat yellow band round the top, a yellow
// lightning bolt on both sides, and the red ring on the grass underneath.
// Ideas weighed: (a) the same boot, sculpted, with the bolt as a fat raised badge leaning into the run; (b) bolts that grow into heel
// wings; (c) coil springs in the heel. (a) is the one w already likes, so (a) it is, with the spring told by a two-tier cushion sole.
//
// Every part is modelled in Pip's foot-joint space (rig units, 1.25 = metres): y = 0 is the ankle, y = -0.115 the ground, +Z the toe.
// side = 1 is his right boot (+X); the left one is the same geometry mirrored.
import * as K from '../kit.js';
import { makePip, PIP_SCALE } from '../pip.js';
const { V3, THREE, sstep, mix, TAU } = K;
const RED = '#f5323c', WHITE = '#fff8ea', YELLOW = '#ffcb2b', TREAD = '#b01f34', LINING = '#8e1830';
const WORN_SHAFT = 0.022; // extra leg height when worn: the cuff then ends just under his shorts
const GROUND = -0.115, FOOT_IN_SHIN = -0.12; // the foot joint hangs this far under the shin joint

// ---------- the last: one foot shape every part is cut from. Rows: y, heel z, toe z, inner half width, outer half width, squareness
const LAST = [
  [-0.078, -0.134, 0.236, 0.112, 0.134, 2.5], [-0.045, -0.143, 0.254, 0.120, 0.145, 2.45], [-0.012, -0.143, 0.256, 0.121, 0.146, 2.4],
  [0.016, -0.136, 0.236, 0.117, 0.138, 2.3], [0.036, -0.128, 0.190, 0.112, 0.127, 2.15], [0.050, -0.121, 0.142, 0.107, 0.116, 2.05], [0.072, -0.113, 0.112, 0.103, 0.107, 2],
];
const row = (T, v) => { const x = K.clamp(v, 0, 1) * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)), t = x - i, a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(T.length - 1, i + 2)]; return b.map((_, k) => K.cr(a[k], b[k], c[k], d[k], t)); };
// a point on a cross-section; u = 0 at the heel, 0.25 outside, 0.5 toe
const around = ([y, z0, z1, wi, wo, e], u, grow = 0) => {
  const a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e);
  const z = (z0 + z1) / 2 + c * r * ((z1 - z0) / 2 + grow), low = 1 - sstep(0, 0.05, y);
  const waist = 1 - low * 0.13 * (1 - sstep(-0.06, 0.12, z));                              // narrow heel, wide toes
  return V3(s * r * ((s > 0 ? wo : wi) * waist + grow) - low * 0.012 * sstep(0.08, 0.25, z), y, z); // toes curl in a little: a left and a right
};
const kick = (g) => K.lumpy(g, (v) => { v.y += 0.016 * sstep(0.08, 0.28, v.z) + 0.006 * sstep(-0.1, -0.16, v.z) * sstep(-0.02, -0.075, v.y); }); // toe spring

const paintOn = (g, c, fn = () => 1) => { const q = new THREE.Color(c); return K.tint(g, (x, y, z, nx, ny, nz) => { const k = fn(x, y, z, nx, ny, nz); return [q.r * mix(1, k, 0.75), q.g * k, q.b * k]; }); };

// shoots at the finished upper, so the badges lie on the real surface
function shooter(g) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(); m.updateMatrixWorld(true); return (from, dir) => { rc.set(from, dir.clone().normalize()); const h = rc.intersectObject(m, false); return h.length ? h[0].point : null; }; }

const BOLT = [[0.02, 1], [0.78, 1], [0.34, 0.24], [0.86, 0.24], [-0.72, -1], [-0.2, -0.16], [-0.68, -0.16]];
function bolt(hit, side, { y, z, w, h, t }) {
  const src = K.extrude(BOLT.map(([a, b]) => [a * w, b * h]), t, { bevel: 0.007, bevelSeg: 1 }), p = src.attributes.position, ix = src.index, todo = [], out = [];
  for (let i = 0; i < ix.count; i += 3) { const q = [0, 1, 2].map((k) => V3().fromBufferAttribute(p, ix.getX(i + k))); if (q.some((v) => v.z > -t / 2 + 1e-4)) todo.push(q); } // the back is never seen
  while (todo.length) { // cut the big flat pieces finer, so the badge can bend round the ankle
    const q = todo.pop(), L = [0, 1, 2].map((k) => q[k].distanceTo(q[(k + 1) % 3])), k = L.indexOf(Math.max(...L)); if (L[k] < 0.075) { out.push(...q); continue; }
    const a = q[k], b = q[(k + 1) % 3], c = q[(k + 2) % 3], m = a.clone().lerp(b, 0.5); todo.push([a, m, c], [m, b, c]);
  }
  const pos = out.flatMap((v) => { const a = v.x + z, b = v.y + y, q = hit(V3(side * 0.4, b, a), V3(-side, 0, 0)); return [(q ? q.x : side * 0.1) + side * (v.z + t / 2 - t * 0.25), b, a]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex([...Array(pos.length / 3).keys()]); if (side > 0) K.flip(g); return K.crease(g, 38);
}

// One right boot as a single painted mesh. shaft: extra height of the leg (the pickup stands taller than Pip's short legs allow).
// open: model the inside of the boot (not needed with a leg in it)
// big: how much fatter the foot is cut (worn, so that the change of boots reads from behind); out: slides the foot outward so the pair does not touch
export function bootGeo({ shaft = WORN_SHAFT, open = true, seg = 20, big = 1, out = 0 } = {}) {
  const tall = shaft > 0.1, grown = ([y, a, b, wi, wo, e]) => { const k = mix(big, 1, sstep(0.01, 0.07, y)), q = out * (1 - sstep(-0.01, 0.06, y)); const l = mix(1, k, 0.12); return [y, a * l, b * l, wi * mix(1, k, 0.5) - q, wo * k + q, e]; };
  const T = LAST.map(grown); if (!tall) [[3, 0.222], [4, 0.162], [5, 0.129]].forEach(([i, z]) => { T[i][2] = z; }); // worn: a lower instep, so the short leg still reads as a boot
  const top = T.at(-1); if (shaft) { T.push([top[0] + shaft, -0.118, 0.118, 0.108, 0.112, 2]); } const topY = T.at(-1)[0], parts = [];
  const upper = K.skinGrid(seg, 10, (u, v) => around(row(T, v), u)); const hit = shooter(upper.clone());
  // sole: two fat cushions with a pinch between them; the front climbs into a toe bumper
  const base = grown([-0.045, -0.143, 0.254, 0.120, 0.145, 2.45]), S = [[-0.105, -0.012], [-0.101, 0.004], [-0.091, 0.013], [-0.079, 0.002], [-0.069, 0.015], [-0.055, 0.0145], [-0.045, 0.004], [-0.047, -0.012]];
  const sole = K.skinGrid(seg + 2, S.length - 1, (u, v) => { const [y, grow] = S[Math.round(v * (S.length - 1))], q = around([y, ...base.slice(1)], u, grow); q.y += v > 0.5 ? 0.02 * sstep(0.08, 0.26, q.z) * sstep(-0.08, -0.05, y) : 0; return q; }, { capA: true });
  // tread: four rounded bars that reach the ground
  const lug = (z, d, w, x) => K.loft([[GROUND, w * 0.88, d * 0.7, z, 3.4, x], [GROUND + 0.004, w, d, z, 3.4, x], [-0.1, w, d, z, 3.4, x]].map(([y, rx, rz, cz, e, cx]) => [y, rx * big, rz * big, cz, e, cx + out]), { seg: 8, rings: 2, capB: false });
  parts.push(paintOn(kick(upper), RED, (x, y, z, nx, ny) => mix(0.74, 1, sstep(-0.07, 0.01, y)) * (ny < -0.2 ? 0.8 : 1)));
  parts.push(paintOn(kick(sole), WHITE, (x, y) => (y < -0.1 ? 0.8 : mix(0.86, 1, sstep(-0.1, -0.06, y)))));
  parts.push(paintOn(kick(K.merge([lug(-0.095, 0.03, 0.09, 0.008), lug(-0.012, 0.024, 0.092, 0.008), lug(0.066, 0.024, 0.104, 0.008), lug(0.142, 0.026, 0.108, 0.006)])), TREAD));
  // tongue: narrow where it leaves the toe, a pinch under the cuff, then a round pillow that curls forward over it, with a small bolt
  const cy = topY - 0.006, zf = tall ? 0.138 : 0.152, tp = new THREE.CatmullRomCurve3(tall
    ? [V3(0, 0.02, 0.222), V3(0, 0.037, 0.176), V3(0, 0.058, 0.144), V3(0, 0.092, 0.13), V3(0, cy - 0.05, 0.13), V3(0, cy - 0.012, zf), V3(0, cy + 0.03, zf + 0.004), V3(0, cy + 0.054, zf + 0.022)]
    : [V3(0, 0.014, 0.214), V3(0, 0.028, 0.183), V3(0, 0.047, 0.156), V3(0, cy - 0.016, zf + 0.002), V3(0, cy + 0.02, zf + 0.004), V3(0, cy + 0.046, zf + 0.012)], false, 'centripetal');
  const nT = 12, pinch = tall ? 0.56 : 0.36, L0 = tp.getLength(), frame = (v) => { const d = tp.getTangentAt(v); return [tp.getPointAt(v), V3(0, -d.z, d.y)]; }; // point, and the way out of the boot
  const tip = (v) => Math.sqrt(Math.max(0.0004, 1 - Math.pow(Math.max(0, (v - 0.8) / 0.2), 2.2))) * Math.sqrt(Math.max(0.0004, 1 - Math.pow(Math.max(0, 1 - v / 0.16), 2)));
  const tw = (v) => (mix(0.036, 0.047, sstep(0, pinch, v)) + 0.012 * sstep(pinch, pinch + 0.2, v)) * tip(v), th = (v) => (0.021 - 0.006 * Math.exp(-(((v - pinch) / 0.07) ** 2)) + 0.006 * sstep(pinch, pinch + 0.2, v)) * Math.sqrt(tip(v));
  const tongue = K.skinGrid(8, nT, (u, v) => { v = mix(v, 0.5 - 0.5 * Math.cos(v * Math.PI), 0.7); const [q, n] = frame(v), a = u * TAU, c = Math.cos(a); return V3(q.x + Math.sign(c) * Math.pow(Math.abs(c), 0.8) * tw(v), q.y, q.z).addScaledVector(n, Math.sin(a) * th(v)); }, { capA: true, capB: true });
  const badge = K.extrude(BOLT.map(([a, b]) => [a * (tall ? 0.028 : 0.03), b * (tall ? 0.034 : 0.03)]), 0.014, { bevel: 0.004, bevelSeg: 1 }), bv = tall ? 0.79 : 0.7;
  K.lumpy(badge, (p) => { const v = K.clamp(bv + p.y / L0, 0, 1), [q, n] = frame(v); const x = p.x, h = p.z; p.copy(q).addScaledVector(n, th(v) * Math.pow(Math.max(0, 1 - (x / tw(v)) ** 2), 0.4) + h - 0.003); p.x = x; }); K.crease(badge, 38);
  const before = parts.reduce((a, g) => a + g.attributes.position.count, 0); parts.push(paintOn(kick(tongue), WHITE, (x, y, z, nx, ny, nz) => (nz + ny < 0 ? 0.8 : 1)), paintOn(kick(badge), YELLOW)); const after = before + tongue.attributes.position.count + badge.attributes.position.count;
  // the bolt, raised, leaning into the run, on both sides as before
  const by = tall ? 0.062 : 0.002, bh = tall ? 0.103 : 0.05, bw = tall ? 0.078 : 0.08, bz = tall ? -0.014 : -0.03;
  for (const s of [1, -1]) parts.push(paintOn(bolt(hit, s, { y: by, z: bz, w: bw, h: bh, t: 0.02 }), YELLOW));
  // cuff: a fat soft roll, thicker behind, with the inside of the boot under it
  const cuff = K.skinGrid(8, 16, (u, v) => {
    const a = (v % 1) * TAU, s = Math.sin(a), c = -Math.cos(a), b = u * TAU, R = tall ? 0.111 : 0.11, cb = Math.cos(b), sb = Math.sin(b), r = R + Math.sign(cb) * Math.pow(Math.abs(cb), 0.75) * (tall ? 0.0185 : 0.0225 + 0.003 * sb);
    return V3(s * r + (tall ? 0 : 0.007), cy + Math.sign(sb) * Math.pow(Math.abs(sb), 0.75) * (tall ? 0.031 : 0.034) - c * (tall ? 0.012 : 0.004), c * r * 1.05);
  });
  parts.push(paintOn(cuff, YELLOW));
  if (open) { const inn = K.skinGrid(16, 2, (u, v) => { const a = u * TAU, i = Math.round(v * 2), r = [0.072, 0.084, 0.096][i], y = [-0.03, -0.018, cy + (i ? Math.cos(a) * 0.012 : 0)][i]; return V3(Math.sin(a) * r, y, -Math.cos(a) * r * 1.05); }, { capA: true }); parts.push(paintOn(K.flip((() => { const n2 = inn.attributes.normal; for (let i = 0; i < n2.array.length; i++) n2.array[i] *= -1; return inn; })()), LINING, (x, y) => mix(0.45, 1, sstep(-0.03, topY, y)))); }
  const g = K.merge(parts); g.userData.tongue = [before, after]; return g;
}
const bootMat = () => K.mat('#ffffff', { finish: 'satin', vertexColors: true });

// ---------- the pickup
const PICK = 1.5, FLOAT = 0.24;
function buildPickup() {
  const M = new K.Model('pu_boots'), spin = M.joint('spin', null, [0, FLOAT, 0]), R = bootGeo({ shaft: 0.14, seg: 18 }), L = K.mirrorX(R);
  M.each((s, k) => { M.joint('boot' + k, spin, [s * 0.218, 0, 0]); M.add(s > 0 ? R : L, bootMat(), 'boot' + k, { p: [0, -GROUND * PICK, -0.045 * PICK], s: PICK, name: 'pickup' + k }); });
  // the old halo, as three swooshes chasing each other
  M.joint('halo', null, [0, 0.045, 0]);
  const arc = (a0) => { const n = 7, pts = Array.from({ length: n }, (_, i) => { const a = a0 + i / (n - 1) * 1.95; return V3(Math.sin(a) * 0.43, 0, Math.cos(a) * 0.43); }); const w = (v) => 0.004 + 0.034 * Math.pow(v, 0.8) * Math.sqrt(1 - Math.pow(v, 9) * 0.98); return K.tube(pts, w, (v) => w(v) * 0.6, { seg: 5, rings: 9 }); };
  M.add(K.merge([0, 1, 2].map((i) => arc(i * TAU / 3))), K.mat('#ff4d4d', { finish: 'satin', glow: 0.35 }), 'halo', { name: 'haloRing' });
  const disc = new THREE.CircleGeometry(0.4, 24).rotateX(-Math.PI / 2); M.add(disc, K.glow('#ff6a5a', { opacity: 0.3 }), M.root, { p: [0, 0.03, 0], name: 'disc' });
  return M.bake();
}
function animatePickup(g, t) {
  const J = g.userData.model.rest(); J.spin.position.y = FLOAT + 0.03 + Math.sin(t * 2.4) * 0.045; J.spin.rotation.y = 0.35 + t * 1.1;
  for (const [k, ph] of [['L', 0], ['R', Math.PI]]) { const w = t * 2.4 + ph, b = J['boot' + k]; b.position.y = 0.035 * Math.sin(w); b.position.z = 0.045 * Math.cos(w); b.rotation.x = -0.1 - 0.12 * Math.sin(w); } // treading air
  J.halo.rotation.y = -t * 1.6; J.halo.scale.setScalar(1 + Math.sin(t * 4) * 0.04);
}

// ---------- worn by Pip
// Hides his own boot and sole (the only meshes hanging on the foot joints) and puts these on. The toe and sole are skinned to the foot, the
// cuff to a small bone of its own that rides on the shin: it takes half the bend of the ankle, and slides up the leg as the ankle folds, so
// in a deep crouch it rests on the instep instead of sinking in. The bone works itself out from the foot joint, nothing to call per frame.
// Call before the first pose().
export function wearBoots(pip) {
  const R = bootGeo({ open: false, seg: 18, big: 1.13, out: 0.01 }), L = K.mirrorX(R), J = pip.rig.J, cy = WORN_SHAFT + 0.066;
  for (const [k, geo] of [['L', L], ['R', R]]) {
    const foot = J['foot' + k], cuff = new THREE.Bone(); cuff.name = 'cuff' + k; J['shin' + k].add(cuff);
    cuff.updateMatrix = function () { const a = foot.rotation.x; this.position.set(0, FOOT_IN_SHIN + cy + 0.072 * sstep(0, 0.9, -a), 0); this.rotation.set(a * 0.54, foot.rotation.y, 0); THREE.Bone.prototype.updateMatrix.call(this); };
    for (const c of foot.children) if (c.isMesh) c.visible = false;
    geo.translate(0, FOOT_IN_SHIN, 0); const m = pip.rig.add(geo, bootMat(), J['shin' + k], { bones: [cuff, foot], ys: [0, FOOT_IN_SHIN] }); m.name = 'zoomBoot' + k;
    const P = geo.attributes.position, ix = geo.attributes.skinIndex, w = geo.attributes.skinWeight, [ta, tb] = R.userData.tongue;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i) - FOOT_IN_SHIN, z = P.getZ(i), q = i >= ta && i < tb ? sstep(0.004, 0.05, y) : sstep(-0.012, 0.05, y) * (1 - sstep(0.1, 0.17, z) * (1 - sstep(0.03, 0.05, y))); ix.setXYZW(i, 0, 1, 0, 0); w.setXYZW(i, q, 1 - q, 0, 0); }
  }
}
// Heel puffs and a yellow spark at each push-off
const RUN = 17;
function speedFx(root) {
  const fx = new THREE.Group(); fx.name = 'speedFx'; root.add(fx);
  const puff = K.merge([[0, 0, 0, 0.1], [0.085, -0.015, -0.03, 0.07], [-0.08, -0.02, 0.01, 0.075], [0.01, 0.065, -0.03, 0.068]].map(([x, y, z, r]) => K.place(new THREE.IcosahedronGeometry(r, 1), { p: [x, y, z] }))); K.smooth(puff);
  const dart = K.tube([V3(0, 0, 0.18), V3(0, 0, 0.05), V3(0, 0, -0.34)], (v) => 0.088 * Math.sin(Math.PI * Math.pow(v * 0.96 + 0.02, 0.5)), (v) => 0.088 * Math.sin(Math.PI * Math.pow(v * 0.96 + 0.02, 0.5)), { seg: 5, rings: 6 });
  const list = []; for (const s of [-1, 1]) { for (const i of [0, 1]) { const m = new THREE.Mesh(puff, K.mat('#fff3d6', { finish: 'cloth', glow: 0.12 })); m.name = 'puff'; fx.add(m); list.push({ m, s, i }); } const d = new THREE.Mesh(dart, K.glow(YELLOW)); d.name = 'streak'; fx.add(d); list.push({ m: d, s, dart: true }); }
  return (t) => { const T = TAU / RUN; for (const { m, s, i, dart: dt } of list) {
    const off = (s < 0 ? 0.6 : 0.1) * T, span = dt ? T : T * 2, a = ((((t - off - (i || 0) * T) % span) + span) % span) / span;
    if (dt) { const k = a < 0.6 ? Math.sin(a / 0.6 * Math.PI) : 0; m.visible = k > 0.03; m.position.set(s * 0.17, 0.19, -0.5 - a * 0.75); m.scale.set(k, k, 0.5 + k * 0.7); }
    else { const k = Math.min(1, a * 6 + 0.35) * (1 - sstep(0.35, 0.95, a)); m.visible = k > 0.03; m.position.set(s * (0.16 + a * 0.1), 0.09 + a * 0.2, -0.36 - a * 0.95); m.rotation.set(a * 1.5, s * a * 2 + i, 0); m.scale.setScalar(Math.max(0.01, k)); }
  } };
}
function buildWorn({ fx = false } = {}) {
  const pip = makePip(), g = new THREE.Group(); wearBoots(pip); g.add(pip.root); g.userData.pip = pip; if (fx) { pip.rig.F.runSpeed = RUN; g.userData.fx = speedFx(g); } return g;
}
const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged: worn boots add nothing to it" }];

export default {
  id: 'pu_boots', label: 'Zoom Boots', family: 'Powers', old: 'pu_boots',
  blurb: 'Still the red boots with the white sole, yellow cuff and lightning bolt, now a proper left and right pair with fat toes, cushion soles and a padded tongue with its own little bolt. Pip wears the same boots, cuff and all, and they kick up puffs and yellow streaks when he runs.',
  build: buildPickup, anims: ['idle'], animate: animatePickup,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor, same as the game now' }],
  views: [
    { label: 'In the field', build: buildPickup, animate: animatePickup, anims: ['idle'], ground: 'grass' },
    { label: 'Worn, standing', build: () => buildWorn(), animate: (g, t, { anim, dt }) => g.userData.pip.pose(t, anim || 'stand', dt), anims: ['stand', 'jump', 'crouch'], hitbox: PIP_BOX },
    { label: 'Worn, running', build: () => buildWorn({ fx: true }), animate: (g, t, { dt }) => { g.userData.pip.pose(t, 'run', dt); g.userData.fx(t); }, anims: ['run'], hitbox: PIP_BOX },
  ],
  notes: 'Game lookups today: PickupEntity uses getObjectByName("halo") (here: joint "halo") and the "spin" group (here: joint "spin"); each boot is its own node, bootL and bootR, pivot at the sole. '
    + 'PlayerModel.setPowerups(["boots"]) only recolours Pip; call wearBoots(pip) instead: it hides the boot and sole meshes on footL / footR and adds zoomBootL / zoomBootR, skinned to the foot and to a small extra bone, cuffL / cuffR, on the shin that follows the ankle by itself. '
    + 'In-game Pip has stiff legs (pipkit.js, boot groups in pm.boots, inner scale 1.25): there bootGeo({ open: false }) can hang rigid on the same group, right boot = +X, left = K.mirrorX. '
    + 'The pickup is the same boot with a taller leg (shaft 0.14); worn, the foot is about 13 percent fatter than his own boot, the tread sits on the same level as his own sole, and the cuff ends just under his shorts. '
    + 'Worn boots do not change the hitbox of Pip. speedFx replaces the "fire" particle in PlayerModel; show it only on the ground at zoom speed.',
};
