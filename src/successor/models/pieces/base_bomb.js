// Bomb: one glossy blue-black ball, a short fat steel neck and a thick curved fuse. Lit, it carries one small round flame and
// pulses red, slowly and then faster. It goes off in one soft puff of five round clouds.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const BOMB_R = 0.32, FUSE_S = 3, BLAST_R = 3.2, BLAST_S = 1.15;
const R = BOMB_R, NAVY = '#232c52', NAVY_LO = '#171d3a', STEEL = '#b4c6de', STEEL_LO = '#7d92b6', ROPE = '#eab672', ROPE_LO = '#bd7f3f';
const NECK_TOP = 0.392, NECK_R = 0.142;

// a ball with exact normals, so the light rolls over it without a facet. The top row is left out: the neck covers it
function ballGeo(r, seg, rows, open = 0) {
  const g = new THREE.SphereGeometry(r, seg, rows, 0, TAU, open, Math.PI - open), I = [], p = g.attributes.position, a = V3(), b = V3(), c = V3();
  for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map((k) => g.index.getX(i + k)); a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a); if (b.cross(c).length() > 1e-7) I.push(...t); }
  g.setIndex(I); return g;
}
const neckGeo = () => K.gradY(K.smooth(new THREE.LatheGeometry([[0.136, 0.262], [NECK_R, 0.352], [0.118, NECK_TOP - 0.004], [0, NECK_TOP]].map((q) => new THREE.Vector2(...q)), 18)), 0.29, 0.35, STEEL_LO, STEEL);
const CURL = [V3(0, 0.37, 0), V3(0.002, 0.438, 0), V3(0.045, 0.492, 0), V3(0.115, 0.504, 0), V3(0.178, 0.476, 0), V3(0.194, 0.462, 0)], TIP = V3(0.184, 0.492, 0);
const thick = (v) => 0.041 * Math.sqrt(1 - 0.8 * Math.pow(v, 6)); // round at the tip
const fuseGeo = () => K.tint(K.tube(CURL, thick, thick, { seg: 6, rings: 6, up: V3(0, 0, 1) }), (x, y) => { const t = sstep(0.37, 0.47, y), a = new THREE.Color(ROPE_LO).lerp(new THREE.Color(ROPE), t); return [a.r, a.g, a.b]; });
const flameGeo = () => K.gradY(new THREE.LatheGeometry([[0, -0.056], [0.052, -0.034], [0.066, 0.01], [0.044, 0.062], [0.02, 0.09], [0, 0.098]].map((q) => new THREE.Vector2(...q)), 8), -0.02, 0.11, '#ffe45a', '#ff7a1c');
const flameMat = new THREE.MeshBasicMaterial({ vertexColors: true });

// joints: seat > swell (at the floor) > spin (centre of the ball, the one the game rolls) > flame
function bombModel(M = new K.Model('bomb'), parent = null, base = [0, 0, 0]) {
  M.joint('seat', parent, base); M.joint('swell', 'seat'); M.joint('spin', 'swell', [0, R, 0]); M.joint('flame', 'spin', TIP.toArray());
  const body = M.add(K.gradY(ballGeo(R, 18, 9, 0.33).rotateY(Math.PI / 2), -0.3, 0.2, NAVY_LO, NAVY), K.mat('#ffffff', { finish: 'gloss', spec: 0.62, sharp: 30, rim: 0.3, env: 0.12, emissive: '#10183c', glow: 0.5, unique: true }), 'spin', { name: 'bombBody', receive: false }); 
  const trim = M.add(K.merge([neckGeo(), fuseGeo()]), K.mat('#ffffff', { finish: 'satin', spec: 0.2, sharp: 26, rim: 0.08, emissive: '#5a4a50', glow: 0.25, unique: true }), 'spin', { name: 'bombFuse', receive: false });
  body.material.shadowSide = trim.material.shadowSide = THREE.FrontSide; // keeps the shadow whole and joined to the ball
  const flame = M.add(flameGeo(), flameMat, 'flame', { name: 'bombFlame', shadow: false, receive: false }); flame.visible = false;
  M.root.userData.bomb = { skin: body.material, flame }; return M;
}

// ---------- the calls the game needs
const COOL = new THREE.Color('#10183c'), HOT = new THREE.Color('#ff3a10'), WARM = new THREE.Color(3.2, 0.7, 0.15), WHITE = new THREE.Color('#ffffff');
// setFuse(group, k, t): k = time left / 3 s, from 1 to 0; null = not lit. t (seconds) only moves the flame
export function setFuse(g, k, t = 0) {
  const { skin, flame } = g.userData.bomb, J = g.userData.model.J, on = k !== null, s = on ? (1 - clamp(k, 0, 1)) * FUSE_S : 0;
  const beat = on ? 0.5 - 0.5 * Math.cos(TAU * (s + 0.5 * s * s)) : 0; // one beat a second at first, four at the end, going off on a full one
  const heat = beat * mix(0.6, 1, s / FUSE_S); skin.color.copy(WHITE).lerp(WARM, heat); skin.emissive.copy(COOL).lerp(HOT, heat); skin.emissiveIntensity = mix(0.5, 0.62, beat);
  J.swell.scale.setScalar(1 + beat * mix(0.035, 0.09, s / FUSE_S)); flame.visible = on;
  J.flame.scale.set(1 + 0.05 * Math.sin(t * 13), 1 + 0.12 * Math.sin(t * 13 + 2), 1 + 0.05 * Math.sin(t * 13)); J.flame.rotation.z = 0.1 * Math.sin(t * 7);
}
// settle(group): call after turning `spin` on the floor. Lifts the ball while the neck passes underneath
const d = V3();
export function settle(g, floor = true) { const { spin } = g.userData.model.J; d.set(0, 1, 0).applyQuaternion(spin.quaternion); spin.position.y = R + (floor ? Math.max(0, -d.y * NECK_TOP + Math.sqrt(Math.max(0, 1 - d.y * d.y)) * 0.112 - R) : 0); }

// ---------- the blast: five round clouds in metres, one instanced draw
const PUFF = [[0, 1.62, 0, 1.68], [1.02, 1.0, 1.12, 1.52], [-1.4, 0.92, 0.72, 1.4], [-0.72, 1.1, -1.32, 1.5], [1.4, 0.9, -0.72, 1.36]];
const FIRE = [[0, '#ffe9bb'], [0.16, '#ffcf66'], [0.38, '#ff9238'], [0.64, '#b5a39d'], [0.9, '#98929a']].map(([a, h]) => [a, new THREE.Color(h)]);
const fire = (u, out) => { let i = 1; while (i < FIRE.length - 1 && u > FIRE[i][0]) i++; const [a, A] = FIRE[i - 1], [b, B] = FIRE[i]; return out.copy(A).lerp(B, sstep(a, b, u)); };
export function addBlast(M, parent = null, s = 1) {
  const j = M.joint('blast', parent); j.userData.rest.s.setScalar(s); j.scale.setScalar(s);
  const geo = K.tint(ballGeo(1, 20, 12), (x, y) => { const k = sstep(-0.9, 0.5, y); return [mix(0.95, 1, k), mix(0.7, 1, k), mix(0.6, 1, k)]; }); // a little deeper underneath
  geo.boundingBox = new THREE.Box3(V3(-2.9, 0, -2.9), V3(2.9, 3.3, 2.9)); // the whole puff, for framing
  const m = new THREE.InstancedMesh(geo, K.mat('#ffffff', { finish: 'rubber', spec: 0, rim: 0.12, env: 0, vertexColors: true, emissive: '#ffffff', glow: 0.5, unique: true }), PUFF.length);
  m.name = 'blastPuffs'; m.userData.keep = true; m.frustumCulled = false; for (let i = 0; i < PUFF.length; i++) m.setColorAt(i, FIRE[0][1]); j.add(m);
  M.root.userData.blast = m; setBlast(M.root, -1); return j;
}
const mx = new THREE.Matrix4(), col = new THREE.Color();
// setBlast(group, u): u = seconds since the bang; hidden before 0 and after 1.15
export function setBlast(g, u) {
  const m = g.userData.blast; m.visible = u >= 0 && u < BLAST_S; if (!m.visible) return;
  const x = clamp(u / 0.26, 0, 1) - 1, grow = 1 + 2.3 * x * x * x + 1.3 * x * x, out = 1 - Math.pow(1 - clamp(u / 0.3, 0, 1), 3); // out fast, a hair too far, then settles
  PUFF.forEach(([px, py, pz, r], i) => {
    const late = i * 0.02, gone = sstep(0.5 + late, 0.97 + late, u), k = Math.max(0.001, grow * (1 - gone)), o = mix(0.25, 1, out) * (1 - 0.75 * gone); // draws in as it shrinks
    m.setMatrixAt(i, mx.makeScale(r * k, r * k, r * k).setPosition(px * o, mix(0.35, py, out) + 0.9 * gone, pz * o)); m.setColorAt(i, fire(u + (i ? 0.05 : 0), col));
  });
  m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.material.emissive.copy(fire(u, col)); m.material.emissiveIntensity = mix(0.38, 0.2, sstep(0.05, 0.6, u));
}

// ---------- 0 on the ground
const build = () => bombModel().bake();
function animate(g, t) { const J = g.userData.model.rest(); setFuse(g, null); J.spin.rotation.z = Math.sin(t * 1.5) * 0.045; }
// ---------- 1 lit, 3 explosion. The bang is drawn at 0.3 size beside the close-up bomb and at real size in its own view
const withBlast = (s) => () => { const M = bombModel(); addBlast(M, null, s); return M.bake(); };
const back = (J, u) => { const x = clamp(u / 0.3, 0, 1) - 1; J.seat.scale.setScalar(Math.max(0.01, 1 + 2.3 * x * x * x + 1.3 * x * x)); };
function animateLit(g, t, { anim } = {}) {
  const J = g.userData.model.rest();
  if (anim !== 'explode') { setBlast(g, -1); setFuse(g, 1 - (t % FUSE_S) / FUSE_S, t); return; }
  const u = t % 2.6, bang = u - 0.5; setBlast(g, bang); J.seat.visible = bang < 0 || bang > 1.35; // the last half second, bang, a new one
  if (bang < 0) setFuse(g, -bang / FUSE_S, t); else { setFuse(g, null); back(J, bang - 1.35); }
}
// ---------- 2 carried: hugged in front, upright, a mitten on each side
const HOLD = V3(0, 0.62, 0.62), w = V3(), c = V3();
function hug(g, t) {
  const { lad, bomb } = g.userData, J = lad.joints, b = Math.sin(t * 2.1) * 0.006;
  J.hips.position.y = lad.D.hip; J.spine.rotation.set(-0.04, 0, 0); J.head.rotation.set(-0.1 + b, Math.sin(t * 0.7) * 0.06, 0);
  bomb.rotation.y = -0.2; bomb.position.set(0, HOLD.y - R + b, HOLD.z); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', -1], ['R', 1]]) { // close each arm until its mitten rests on the ball
    let a = 0.95, z = 0.1; for (let i = 0; i < 9; i++) { const m = (a + z) / 2; lad.reach(k, g.localToWorld(w.set(s * m, HOLD.y + 0.03 + b, HOLD.z - 0.12))); lad.J['hand' + k].localToWorld(c.set(0, -0.1, 0)); g.worldToLocal(c); Math.hypot(c.x, c.y - HOLD.y - b, c.z - HOLD.z) > R + PALM ? (a = m) : (z = m); }
  }
}
const PALM = 0.085; // half a mitten, less a little squeeze
function buildCarried() { const g = new THREE.Group(), lad = makeLad(), bomb = build(); g.add(lad.root, bomb); Object.assign(g.userData, { lad, bomb }); lad.pose(0, 'carry', 9); hug(g, 0); return g; }
function animateCarried(g, t, { dt = 1 / 60 } = {}) {
  const { lad, bomb } = g.userData; lad.pose(t, 'carry', dt); hug(g, t); const J = bomb.userData.model.rest(); setFuse(bomb, 1 - (t % FUSE_S) / FUSE_S, t);
  J.seat.position.y = -(J.swell.scale.y - 1) * R; // in his hands it swells from the middle
}

const BODY = { type: 'sphere', size: [R], pos: [0, R, 0], note: 'the ball: rolls, bumps, can be carried' };
export default {
  id: 'base_bomb', label: 'Bomb', family: 'Props', old: 'base_bomb',
  blurb: 'The classic round bomb: a glossy blue-black ball with a fat steel neck and a thick curved fuse.',
  build, animate, anims: ['idle'], hitbox: [BODY],
  views: [
    { label: 'On the ground' },
    { label: 'Lit', build: withBlast(0.3), animate: animateLit, anims: ['fuse', 'explode'] },
    { label: 'Carried', build: buildCarried, animate: animateCarried, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Lad's own hitbox, unchanged" }, { ...BODY, pos: HOLD.toArray() }] },
    { label: 'Explosion, real size', build: withBlast(1), animate: (g, t) => animateLit(g, t + 0.4, { anim: 'explode' }), anims: ['explode'], old: false, hitbox: [{ type: 'sphere', size: [BLAST_R], pos: [0, R, 0], sensor: true, note: 'the blast, radius 3.2 m' }] },
  ],
  notes: 'Node "spin" (y 0.32) is the one the game rolls. setFuse(group, k, t): k = fuseT / 3 from 1 to 0, null = not lit; it does the flame, colour and swelling, so drop the visScale pulse and hitFlash for this prop. '
    + 'After turning "spin" on the floor call settle(group): it lifts the ball up to 7 cm while the neck passes under. The hitbox stays the plain sphere. '
    + 'addBlast(model) once, then setBlast(group, seconds since the bang), 1.15 s long, 3.2 m; one pooled blast can serve every bomb. In the Lit view the blast is drawn at 0.3 size to fit the picture. '
    + 'Carried upright, centre (0, 0.62, 0.62) from his feet.',
};
