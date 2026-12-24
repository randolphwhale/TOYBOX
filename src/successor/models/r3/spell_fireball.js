// Fireball. The pickup is a scroll from _spells_scroll.js; the rest of this file is the spell when cast, in the game's own fire (w's Comet, from
// _hazards_fire.js): one ball of fire with its tail, upright in the hand and laid along its path when thrown, and one that swells up and dies where it lands.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { scroll, idle, collect, SPIN_Y, HITBOX } from './_spells_scroll.js';
import { paperScroll, idlePaper, collectPaper } from './_spells_paper.js';
import { addFire, burn as burnFire } from './_hazards_fire.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

export const R = 0.32; // belly radius, the projectile's own radius in the game
// ---------- the flame: the head's middle is the origin, the tail runs along +y. In the hand it stands upright
const bare = (root) => ({ root, node(name, p, parent) { const n = new THREE.Group(); n.name = name; n.position.set(...p); parent.add(n); return n; } }); // addFire hangs its fire in a model; here a plain group will do
const fire = (name, o) => addFire(bare(new THREE.Group()), { name, style: 'comet', ...o });
export const flame = (name = 'flame') => fire(name, { thrown: true, r: R });
// fly: 0 = standing in the hand, 1 = streaming behind a thrown ball
export const burn = (o, t, fly = 0) => burnFire(o, t, 1, mix(0.8, 1.2, fly));

// ---------- the projectile: origin at the middle of the ball, flies along +Z
export function fireball() { const g = new THREE.Group(), ball = flame('ball'); g.name = 'fireball'; ball.rotation.x = -Math.PI / 2; g.add(ball); g.userData.ball = ball; burn(ball, 0, 1); return g; }
export const flyFireball = (g, t) => burn(g.userData.ball, t * 1.8, 1);

// ---------- the impact, u = 0..1 over about 0.6 s: a white flash for three frames, and the same fire leaps up, wide and low, then draws in to nothing.
// Origin: the point of impact
const FLASH = [[1, '#ffd548'], [0.68, '#fffdf0']]; // a bold eight-pointed star, white in yellow
let star = null;
function starGeo() {
  if (star) return star; const P = [], C = [], tip = V3(), tilt = V3(0.5, 0.3, 0.81).normalize();
  FLASH.forEach(([k, c]) => { const p = new THREE.OctahedronGeometry(0.3 * k, 0).attributes.position, col = new THREE.Color(c); for (let i = 0; i < p.count; i += 3) { const t = [0, 1, 2].map((j) => V3().fromBufferAttribute(p, i + j).applyAxisAngle(tilt, 0.5)); tip.copy(t[0]).add(t[1]).add(t[2]).normalize().multiplyScalar(0.62 * k); for (let j = 0; j < 3; j++) for (const q of [t[j], t[(j + 1) % 3], tip]) { P.push(q.x, q.y, q.z); C.push(col.r, col.g, col.b); } } });
  star = new THREE.BufferGeometry(); star.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); star.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return star;
}
export function burst() {
  const g = new THREE.Group(), blast = fire('blast', { r: 0.62, h: 1.25, p: [0, -0.4, 0] }), flash = new THREE.Mesh(starGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true })); flash.name = 'flash'; flash.renderOrder = 5;
  g.name = 'burst'; g.add(blast, flash); g.userData = { blast, flash }; g.visible = false; return g;
}
export function setBurst(o, u) {
  o.visible = u > 0 && u < 1; if (!o.visible) return; const { blast, flash } = o.userData, out = 1 - Math.pow(1 - clamp((u - 0.03) / 0.3, 0, 1), 3), gone = sstep(0.45, 1, u);
  flash.visible = u < 0.17; flash.scale.setScalar(u < 0.09 ? 0.72 + 5 * u : Math.max(1e-3, 1.17 * (1 - sstep(0.09, 0.17, u)))); blast.visible = u > 0.03;
  burnFire(blast, 0.4 + u * 1.1, Math.max(1e-3, out * (1 - gone)), Math.max(1e-3, mix(0.35, 1, out) * (1 - gone))); blast.position.y = -0.4 + 0.35 * gone;
}

// ---------- view 0: the pickup is a scroll (_spells_scroll.js)
const SPELL = { id: 'fireball', school: 'ember', type: 'bolt' };
const buildField = (o = {}) => (o.paper ? paperScroll : scroll)({ ...SPELL, face: o.face || 'spell' }); // paper: the version with no wood, which w asked to see beside this one
const animField = (g, t, { anim = 'idle' } = {}) => { const paper = !!g.userData.paper; if (anim === 'collect') (paper ? collectPaper : collect)(g, t % 1.8); else (paper ? idlePaper : idle)(g, t); };

// ---------- view 2: every spell of the base set, then a school scroll and a mystery scroll
const FAMILY = [['fireball', 'ember', 'bolt'], ['ice_bolt', 'rime', 'bolt'], ['chain_lightning', 'tempest', 'bolt'], ['heal', 'dawn', 'ward'], ['shield_bubble', 'dawn', 'ward'], ['blink', 'dusk', 'move'], ['levitate', 'clockwork', 'move'], ['gust', 'tempest', 'bolt'], ['quake', 'grove', 'zone'],
  ['time_slow', 'clockwork', 'charm'], ['summon_sprite', 'dawn', 'summon'], ['star_rain', 'dawn', 'zone'], ['bubble_trap', 'tide', 'charm'], ['spring_leap', 'clockwork', 'move'], ['treasure_magnet', 'clockwork', 'trick'], ['sparkle_nova', 'dawn', 'bolt'], ['gust', 'tempest', 'bolt', 'school'], ['blink', 'dusk', 'move', 'mystery']];
function buildFamily({ make = scroll } = {}) { const g = new THREE.Group(), all = FAMILY.map(([id, school, type, face], i) => { const o = make({ id, school, type, face, halo: false }), w = new THREE.Group(); w.position.set((i % 6 - 2.5) * 1.32, (2 - Math.floor(i / 6)) * 1.24, 0); w.add(o); g.add(w); return o; }); g.userData.all = all; return g; }
const animFamily = (g, t) => g.userData.all.forEach((o, i) => { idle(o, t + i * 0.7); const J = o.userData.J; J.spin.position.y = SPIN_Y; J.spin.rotation.y = 0.32 * Math.sin((t - 0.35) * 1.3); });
// the same family, all paper. Wider apart, for the rings
const buildPapers = () => { const g = buildFamily({ make: paperScroll }); g.children.forEach((w, i) => w.position.set((i % 6 - 2.5) * 1.5, (2 - Math.floor(i / 6)) * 1.5, 0)); return g; };
const animPapers = (g, t) => g.userData.all.forEach((o, i) => { idlePaper(o, t + i * 0.7); o.userData.J.spin.rotation.y = 0.32 * Math.sin((t - 0.35) * 1.3); });
// both versions of three spells: wood on the left of each pair, paper on the right
const PAIRS = [['fireball', 'ember', 'bolt'], ['shield_bubble', 'dawn', 'ward'], ['blink', 'dusk', 'move']];
function buildPair() { const g = new THREE.Group(), all = PAIRS.flatMap(([id, school, type], i) => [scroll, paperScroll].map((make, k) => { const o = make({ id, school, type }); o.position.x = (i - 1) * 2.7 + (k - 0.5) * 1.15; g.add(o); return o; })); g.userData.all = all; return g; }
const animPair = (g, t) => g.userData.all.forEach((o) => { (o.userData.paper ? idlePaper : idle)(o, t); o.userData.J.spin.rotation.y = 0.45 * Math.sin((t - 0.35) * 1.3); });

// ---------- view 1: Lad throws it. One loop: the flame lights in his mitten, he coils away with it, lifts his front foot, steps into the throw, the body
// turns first and the arm whips after it, and he follows through before stepping back
const LOOP = 2.6, THROW = 1.05, FLY = 0.2, POP = 0.62, LEN = 1.75, YAW = -0.2, HELD = 0.52, MIDZ = 1.1, FLYY = 0.86;
const KEY = { // [time, values...], eased between
  arm: [[0, 0.75, -0.5, 0.45], [0.4, 0.75, -0.15, 0.6], [0.8, 0.9, 0.12, -0.75], [0.87, 0.9, 0.16, -0.8], [THROW, 0.7, 0, 0.82], [1.24, -0.5, -0.72, 0.72], [1.5, -0.45, -0.75, 0.66], [2.05, 0.75, -0.6, 0.35], [LOOP, 0.75, -0.5, 0.45]], // where the right arm points, from the shoulder
  off: [[0, -0.75, -0.6, 0.25], [0.4, -0.7, -0.45, 0.5], [0.85, -0.45, 0, 1], [1, -0.9, -0.2, 0.35], [1.2, -0.95, -0.35, -0.55], [1.5, -0.95, -0.4, -0.45], [2.05, -0.75, -0.62, 0.2], [LOOP, -0.75, -0.6, 0.25]], // the left one
  turn: [[0, 0, 0], [0.35, 0.1, 0.02], [0.82, 1, -0.16], [0.87, 1.04, -0.18], [THROW, 0.05, 0.14], [1.24, -0.66, 0.36], [1.45, -0.6, 0.3], [2.05, 0, 0], [LOOP, 0, 0]], // chest: twist (+ takes the throwing shoulder back), lean
  hips: [[0, 0, 0, 0, 0], [0.4, 0.12, -0.02, -0.012, -0.01], [0.8, 0.5, 0.035, -0.02, -0.06], [0.86, 0.46, 0.03, -0.022, -0.04], [THROW, -0.12, -0.01, -0.03, 0.075], [1.24, -0.32, -0.02, -0.036, 0.1], [1.5, -0.28, -0.015, -0.03, 0.092], [2.05, 0, 0, 0, 0], [LOOP, 0, 0, 0, 0]], // turn, x, y, z
};
const at = (k, u) => { const l = KEY[k]; let i = 0; while (i < l.length - 2 && u >= l[i + 1][0]) i++; const a = l[i], b = l[i + 1], k0 = clamp((u - a[0]) / (b[0] - a[0]), 0, 1), q = b[0] === THROW ? Math.pow(k0, 1.6) : a[0] === THROW ? 1 - Math.pow(1 - k0, 2.2) : K.ease(k0); /* the throw gathers speed right up to the release */ return a.slice(1).map((v, j) => mix(v, b[j + 1], q)); };
// feet, in Lad's own units: where they stand (x, z, turn). They only move while they are in the air
const STAND = { L: [-0.128, 0, -0.22], R: [0.128, 0, 0.22] }, STEP_L = [-0.135, 0.215, -0.1];
const stride = (u, a, b, p, q) => { const k = clamp((u - a) / (b - a), 0, 1), e = K.ease(k); return { p: p.map((v, i) => mix(v, q[i], e)), up: Math.sin(k * Math.PI) }; };
const footL = (u) => { const go = u < 1.4, o = go ? stride(u, 0.5, 0.97, STAND.L, STEP_L) : stride(u, 1.62, 1.98, STEP_L, STAND.L); return { x: o.p[0], z: o.p[1], yaw: o.p[2], y: o.up * (go ? 0.11 : 0.05), pitch: (go ? -0.35 : 0.12) * o.up }; };
const footR = (u) => { const k = sstep(0.93, 1.1, u) * (1 - sstep(1.62, 1.95, u)); return { x: STAND.R[0], z: STAND.R[1], yaw: STAND.R[2], y: 0, pitch: 0.62 * k }; }; // the back foot rolls up onto its toes
const DOWN = V3(0, -1, 0), v1 = V3(), v2 = V3(), v3 = V3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(), TOE = 0.2;
function leg(lad, k, f) { // both leg bones worked out from where the foot is
  const { D, joints: J } = lad, l1 = D.t1, l2 = D.hip - D.t1 - D.ankle, hips = J.hips, toe = f.pitch > 0 && f.y < 1e-4 ? TOE : 0; // toe: the tip of the boot stays where it is while the heel comes up
  qa.setFromEuler(eu.set(0, f.yaw, 0)); v2.set(0, 0, toe).applyQuaternion(qa); qb.setFromEuler(eu.set(f.pitch, f.yaw, 0, 'YXZ')); eu.order = 'XYZ'; v1.set(0, D.ankle, -toe).applyQuaternion(qb).add(v2); v1.x += f.x; v1.y += f.y; v1.z += f.z;
  qa.copy(hips.quaternion).invert(); v2.copy(v1).sub(hips.position).applyQuaternion(qa).sub(J['leg' + k].position); const d = clamp(v2.length(), 0.06, l1 + l2 - 1e-4), bend = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  v3.set(0, -l1 - l2 * Math.cos(bend), -l2 * Math.sin(bend)).normalize(); J['leg' + k].quaternion.setFromUnitVectors(v3, v2.normalize()); J['shin' + k].rotation.set(bend, 0, 0);
  qa.copy(hips.quaternion).multiply(J['leg' + k].quaternion).multiply(J['shin' + k].quaternion).invert(); J['foot' + k].quaternion.copy(qa).multiply(qb);
}
function limb(lad, k, U, F) { // upper arm and forearm, each pointed the way it should go in Lad's own space
  const J = lad.joints; qa.copy(J.hips.quaternion).multiply(J.spine.quaternion).invert(); v1.set(...U).normalize().applyQuaternion(qa); J['arm' + k].quaternion.setFromUnitVectors(DOWN, v1);
  qa.premultiply(qb.copy(J['arm' + k].quaternion).invert()); v1.set(...F).normalize().applyQuaternion(qa); J['fore' + k].quaternion.setFromUnitVectors(DOWN, v1);
}
const ID = new THREE.Quaternion(), LAID = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -Math.PI / 2), H = V3();
function pose(g, u, t, dt) {
  const { s, lad } = g.userData, J = lad.joints; lad.pose(t, 'stand', dt); const [turn, x, y, z] = at('hips', u), [tw, ln] = at('turn', u);
  J.hips.rotation.set(0, turn, 0); J.hips.position.set(x, lad.D.hip + y + Math.sin(t * 2.1) * 0.004, z); J.spine.rotation.set(ln, tw - turn, 0, 'YXZ'); J.head.rotation.set(-ln * 0.75, -tw * 0.88, 0, 'YXZ');
  leg(lad, 'L', footL(u)); leg(lad, 'R', footR(u)); limb(lad, 'R', at('arm', u), at('arm', Math.max(0, u - 0.03))); limb(lad, 'L', at('off', u), at('off', u).map((v, i) => v + [0.25, 0.1, 0.35][i]));
  s.updateMatrixWorld(true); return s.worldToLocal(lad.J.handR.getWorldPosition(H));
}
const seat = (size, h, u, out) => { const [x, y, z] = at('arm', u); return out.set(x, y, z).normalize().multiplyScalar(0.45).add(v1.set(0, 0.9, 0)).normalize().multiplyScalar(R * size + 0.075).add(h); }; // the flame sits on the mitten
function buildCast() {
  const g = new THREE.Group(), s = new THREE.Group(), lad = makeLad(), ball = flame('ball'), pop = burst(); s.rotation.y = YAW; s.position.set(-Math.sin(YAW) * MIDZ, 0, -Math.cos(YAW) * MIDZ); g.add(s); s.add(lad.root, ball, pop);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 2.1), K.glow('#ffffff')); frame.geometry.setDrawRange(0, 0); frame.name = 'framing'; frame.position.set(0, 1, 1.4); s.add(frame); // draws nothing: keeps the whole throw in the picture
  g.userData = { s, lad, ball, pop }; g.updateMatrixWorld(true); g.userData.from = seat(HELD, pose(g, THROW, 0, 1), THROW, V3()); return g; // from: where the ball leaves the mitten
}
function animCast(g, t, { dt = 1 / 60 } = {}) {
  const { ball, pop, from } = g.userData, u = ((t % LOOP) + LOOP) % LOOP, h = pose(g, u, t, dt), a = u - THROW, grow = sstep(0.08, 0.42, u) * (1 + 0.18 * Math.sin(clamp((u - 0.3) / 0.3, 0, 1) * Math.PI));
  ball.visible = grow > 0.01 && a < FLY; const lay = sstep(-0.09, 0.05, a); burn(ball, t + Math.max(0, a) * 0.8, sstep(0.01, 0.13, a)); ball.quaternion.slerpQuaternions(ID, LAID, lay);
  if (a < 0) { ball.scale.setScalar(Math.max(HELD * grow, 1e-3)); seat(HELD * grow, h, u, ball.position); } else { // it keeps its speed all the way, and slides onto the flight line in the first tenth of a second
    const e = sstep(0, 0.1, a); ball.scale.setScalar(mix(HELD, 1, sstep(0, 0.16, a))); ball.position.set(mix(from.x, 0.1, e), mix(from.y, FLYY, e), mix(from.z, 0.65 + LEN, a / FLY)); }
  pop.position.set(0.1, FLYY, 0.75 + LEN); setBurst(pop, (a - FLY + 0.017) / POP);
}

export default {
  id: 'spell_fireball', label: 'Fireball', family: 'Spells', old: 'spell_fireball',
  blurb: 'A magic scroll with a flame printed on it. Red silk means the Ember school. Cast, Lad steps in and throws a ball of fire that leaps up into flames where it lands. All its fire is the Comet style you chose.',
  build: buildField, anims: ['idle', 'collect'], animate: animField,
  hitbox: HITBOX,
  variants: [{ label: 'Spell' }, { label: 'Only the school shows', opts: { face: 'school' } }, { label: 'Mystery', opts: { face: 'mystery' } }, { label: 'All paper', opts: { paper: true } }, { label: 'All paper, only the school shows', opts: { paper: true, face: 'school' } }, { label: 'All paper, mystery', opts: { paper: true, face: 'mystery' } }],
  views: [
    { label: 'The scroll' },
    { label: 'Cast', build: buildCast, animate: animCast, anims: ['cast'], hitbox: [] },
    { label: 'The whole family', build: buildFamily, animate: animFamily, anims: ['idle'], hitbox: [] },
    { label: 'The whole family, all paper', build: buildPapers, animate: animPapers, anims: ['idle'], hitbox: [] },
    { label: 'Both versions, side by side', build: buildPair, animate: animPair, anims: ['idle'], ground: 'grass', hitbox: [] },
  ],
  notes: 'Pickup: nodes `spin` (rests at y 0.7) and `halo` as the game expects. `revealCard` maps to face. Run idle(g, t), and collect(g, t, { face, from }) when taken: 1.25 s, longer than the 0.22 s shrink the game has now. Animate each frame only near the camera: idle moves the paper on the CPU. '
    + 'flame() is the upright one: burn(flame, t, fly) moves it, fly 0..1 streams it out behind. fireball() is the projectile: origin in the middle of the ball, radius 0.32 m as now, flies along +Z; run flyFireball(ball, t). burst() is the impact, about 1 m in radius, with its origin at the point of impact: setBurst(burst, u), u = 0..1 over 0.6 s. Its fire comes from _hazards_fire.js: unlit, and moved by the graphics card. '
    + 'In magic.js they replace the magic_fireball mesh and the onImpact particles. The Cast view flies slower than the game (24 m/s).',
};
