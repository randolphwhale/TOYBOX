// Bouncer: a weapon mod that makes shots bounce. One thick green hexagon ring round a dark well; in the well a wide steel spring carries a
// big rubber ball. A plain steel foot under it; on a weapon the foot becomes a claw. Metres, life size as a pickup.
//
// THE HOUSING IS SHARED. modHousing({ color, mount }) is the empty module every weapon mod can use: give it the mod's colour and stand
// another working part in the window (a frost crystal, a flame). Space inside: see WINDOW. A thin dark plate closes the window halfway
// through, so the part always stands against dark, from both sides, and shows a half on each.
// Origin of a module: the middle of the hexagon. +Y is up through the ball, the faces look along +Z and -Z and are the same.
import * as K from '../kit.js';
import blasterPiece, { shot, MUZZLE } from './_spells_blaster.js';
import swordPiece from './_spells_sword.js';
const { V3, THREE, TAU, mix, sstep, clamp } = K;
export const COLOR = '#6af274';                                              // the Bouncer's green (6be36b in the game)
const STEEL = '#c3cddb';

// ---------- the housing: flat facets with their own normals, so every bevel stays crisp; plain colours, no texture
const IN = 0.37, OUT = 0.46, RIM = 0.155, BEV = 0.026, FOOT = 0.505, COS = Math.cos(Math.PI / 6);
export const WINDOW = { floor: -IN, inner: IN, depth: RIM * 2, outer: OUT, foot: -FOOT }, JAW = 0.495; // for the part that goes inside
class Faces {
  constructor() { this.p = []; this.n = []; this.c = []; }
  poly(q, n, col) { // q: corners in order; turned to face n by itself. col: one colour, or one per corner
    const a = V3(), b = V3(), f = V3(), C = q.map((_, i) => (Array.isArray(col) ? col[i] : col)); for (let i = 1; i < q.length - 1; i++) f.add(a.copy(q[i]).sub(q[0]).cross(b.copy(q[i + 1]).sub(q[0])));
    const ok = f.dot(n) >= 0, N = f.normalize().multiplyScalar(ok ? 1 : -1);
    for (let i = 1; i < q.length - 1; i++) for (const k of ok ? [0, i, i + 1] : [0, i + 1, i]) { this.p.push(q[k].x, q[k].y, q[k].z); this.n.push(N.x, N.y, N.z); this.c.push(C[k].r, C[k].g, C[k].b); }
  }
  geo() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('color', new F(this.c, 3)); return K.weld(g); }
}
// the colours of a housing: the dark well, the mod's colour and one light shade of it for the bevel
const palette = (color) => ({ dark: new THREE.Color('#1c2140'), wall: new THREE.Color('#2a3157'), main: new THREE.Color(color).multiplyScalar(0.8), lit: new THREE.Color(color).lerp(new THREE.Color('#f6fff0'), 0.5), steel: new THREE.Color(STEEL) });
function frame(f, C) {
  const at = (i, a, z) => V3(Math.sin(i * TAU / 6 - TAU / 12) * a / COS, Math.cos(i * TAU / 6 - TAU / 12) * a / COS, z);
  // section through one side: [distance from the middle, z] and the colour of the strip that follows
  const S = [[IN, RIM, C.main], [OUT - BEV, RIM, C.lit], [OUT, RIM - BEV, C.main]];
  for (let i = 0; i < 6; i++) {
    const o = at(i, 1, 0).add(at(i + 1, 1, 0)).normalize(), side = (a0, z0, a1, z1, c) => { const n = o.clone().multiplyScalar(Math.abs(z1 - z0)).setZ(Math.abs(a1 - a0) * Math.sign(z0 + z1)); if (a0 === IN && a1 === IN) n.negate(); f.poly([at(i, a0, z0), at(i + 1, a0, z0), at(i + 1, a1, z1), at(i, a1, z1)], n, c); };
    for (const z of [-1, 1]) { for (let j = 0; j < 2; j++) side(S[j][0], z * S[j][1], S[j + 1][0], z * S[j + 1][1], S[j][2]); side(IN, z * RIM, IN, 0, C.wall); }
    f.poly([at(i, OUT, RIM - BEV), at(i + 1, OUT, RIM - BEV), at(i + 1, OUT, BEV - RIM), at(i, OUT, BEV - RIM)], o, C.main);
  }
  for (const z of [-1, 1]) for (let i = 0; i < 6; i++) f.poly([V3(0, 0, 0), at(i, IN, z * 0.02), at(i + 1, IN, z * 0.02)], V3(0, 0, z), C.dark); // the plate across the window, a hair hollow: two flat ones seen exactly edge-on flicker as a thin line through the ring
}
// a steel bar with a square section, led along a list of [centre, sideways direction, half thickness]; `w` = half width along `ax`
function bar(f, list, ax, w, col) {
  const R = list.map(([c, o, h]) => [[-h, -w], [-h, w], [h, w], [h, -w]].map(([a, b]) => c.clone().addScaledVector(o, a).addScaledVector(ax, b))), N = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  for (let i = 0; i < list.length - 1; i++) for (let k = 0; k < 4; k++) { const k1 = (k + 1) % 4; f.poly([R[i][k], R[i][k1], R[i + 1][k1], R[i + 1][k]], list[i][1].clone().add(list[i + 1][1]).multiplyScalar(N[k][0]).addScaledVector(ax, N[k][1]), col); }
  for (const [i, j] of [[0, 1], [list.length - 1, list.length - 2]]) f.poly(R[i], list[i][0].clone().sub(list[j][0]), col);
}
// mounts, all in module units. foot: a plain tab, for the pickup. claw: two steel jaws round a barrel of radius `grip`, under the hexagon.
// hooks: two steel hooks round a flat blade behind it, `blade` = [half width, half thickness, distance behind the hexagon's middle]. none: bare
const MOUNT = {
  foot(f, C) { bar(f, [[V3(0, -OUT + 0.01, 0), V3(1, 0, 0), 0.105], [V3(0, -FOOT - 0.02, 0), V3(1, 0, 0), 0.085]], V3(0, 0, 1), 0.085, C.steel); },
  claw(f, C, { grip = 0.08, cuts = 4 }) {
    const cy = -JAW - grip;
    for (const s of [-1, 1]) { const L = []; for (let i = 0; i <= cuts; i++) { const t = i / cuts, a = mix(0, 2.4, t), o = V3(s * Math.sin(a), Math.cos(a), 0), h = mix(0.045, 0.034, t); L.push([V3(0, cy, 0).addScaledVector(o, grip + h), o, h]); } bar(f, L, V3(0, 0, 1), 0.09, C.steel); }
  },
  hooks(f, C, { blade: [w, h, z] }) {
    for (const s of [-1, 1]) {
      const p = [[0.42, 0.1], [0.42, z - h * 0.05], [w + 0.03, z + h * 0.6], [w * 0.4, z + h * 1.12]].map(([x, d]) => V3(s * x, 0, -d)), o = [[1, 0], [1, 0], [0.75, -0.66], [0.4, -0.92]].map(([x, d]) => V3(s * x, 0, d).normalize());
      bar(f, p.map((c, i) => [c, o[i], 0.03]), V3(0, 1, 0), 0.085, C.steel);
    }
  },
  none() {},
};
const HGEO = new Map(), metal = () => K.mat('#ffffff', { finish: 'metal', vertexColors: true, env: 0.1, spec: 0.22, sharp: 22, rim: 0 });
export const housingMaterial = () => metal();
// the empty module as one mesh. color: the mod's own; mount: 'foot' | 'claw' | 'hooks' | 'none'
export function modHousing({ color = COLOR, mount = 'foot', ...o } = {}) {
  const key = JSON.stringify([color, mount, o]);
  if (!HGEO.has(key)) { const f = new Faces(), C = palette(color); frame(f, C); MOUNT[mount](f, C, o); HGEO.set(key, f.geo()); }
  const m = new THREE.Mesh(HGEO.get(key), metal()); m.name = 'modHousing'; m.castShadow = true; m.receiveShadow = false; /* a shadow on it only gives stripes on the sides that face away from the sun */ return m;
}

// ---------- the spring: one whole coil on each side of the plate, wide and shallow, so the turns run on round the back of themselves and
// are never cut by the plate. It comes up out of the window's floor and its last end goes up into the ball. Pressing it is one morph: every turn sinks
const COIL = 0.2, BEND = 0.042, WIRE = 0.03, BALL = 0.18, TURNS = 2, MID = 0.082, SIT = -0.034, LEN = 0.36, REST = 0.125, STROKE = 0.12, HEAD = 0.066; // COIL: half width to the wire's middle. BEND: radius of the round ends. MID: a coil's middle in front of the plate. LEN: height of the wire's end. REST: ball's centre above that. HEAD: room over the ball
function springGeo(cuts, seg) {
  const W = COIL - BEND, path = [], P = [], N = [], D = [], I = []; // path: [x, z, the way out] seen from above
  const bend = (s) => { for (let i = 0; i <= cuts; i++) { const a = i / cuts * Math.PI, x = s * Math.sin(a), z = s === 1 ? Math.cos(a) : -Math.cos(a); path.push([s * W + x * BEND, z * BEND, x, z]); } };
  path.push([-W, BEND, 0, 1]); for (let t = 0; t < TURNS; t++) { bend(1); bend(-1); } bend(1); path.push([0, -BEND, 0, -1]);
  const far = [0]; for (let i = 1; i < path.length; i++) far.push(far[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  for (const f of [1, -1]) {
    const at = P.length / 3;
    path.forEach(([x, z, ox, oz], i) => { const k = far[i] / far.at(-1), y = SIT + (LEN - SIT) * k; for (let s = 0; s < seg; s++) { const b = s / seg * TAU, c = Math.cos(b), h = Math.sin(b); P.push(f * (x + ox * c * WIRE), y + h * WIRE, f * (MID + z + oz * c * WIRE)); N.push(f * ox * c, h, f * oz * c); D.push(0, -STROKE * k, 0); } });
    for (let i = 0; i < path.length - 1; i++) for (let s = 0; s < seg; s++) { const a = at + i * seg + s, b = at + i * seg + (s + 1) % seg, c = a + seg, d = b + seg; I.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setIndex(I); g.morphAttributes.position = [new F(D, 3)]; g.morphTargetsRelative = true; return g;
}
const wire = () => K.mat(STEEL, { finish: 'metal', env: 0.14, spec: 0.3, sharp: 20, rim: 0 }), rubber = () => K.mat(BALLC, { finish: 'rubber', spec: 0, env: 0, rim: 0.04, emissive: BALLC, glow: 0.12 });
const BALLC = '#7df56a';

// ---------- the mod
// full: the pickup. small: on a weapon, lighter. The ball's poles face front and back, so its outline there is a true circle
const KIND = { full: { cuts: 4, wire: 5, seg: 24, rows: 8 }, small: { cuts: 3, wire: 5, seg: 16, rows: 6 } }, GEO = {};
export function bouncer(kind = 'full', opts = {}) {
  const k = KIND[kind], G = GEO[kind] ??= { spring: springGeo(k.cuts, k.wire), ball: new THREE.SphereGeometry(BALL, k.seg, k.rows).rotateX(Math.PI / 2) }, M = new K.Model('mod_bouncer');
  M.root.add(modHousing(opts)); M.spring = M.add(G.spring, wire(), null, { p: [0, -IN, 0], name: 'spring', receive: false });
  M.add(G.ball, rubber(), M.joint('ball', null, [0, -IN + LEN + REST, 0]), { name: 'rubberBall', receive: false }); return M.root;
}
// k: 0 at rest, 1 pressed right down, below 0 thrown up (to -2, where the ball meets the top of the window)
export function setBouncer(g, k) {
  const M = g.userData.model, q = clamp(k, -2, 1), down = q > 0 ? q : q / 2 * HEAD / STROKE; M.spring.morphTargetInfluences[0] = down; M.J.ball.position.y = -IN + LEN + REST - down * STROKE; K.squash(M.J.ball, Math.max(q, 0) * 0.14);
}
// pressed down fast, thrown back past its rest height once, then still. s: seconds after the push
export const boing = (s) => (s < 0 ? 0 : s < 0.07 ? K.ease(s / 0.07) : s < 0.6 ? Math.exp(-(s - 0.07) * 10) * Math.cos((s - 0.07) * 25) * (1 - sstep(0.42, 0.6, s)) : 0);
// the same with more life, as the previews use it: the ball is thrown up against the top of the window
export const boingBig = (s) => { const k = boing(s); return k < 0 ? k * 6.5 : k; };

// ---------- on a weapon, in the weapon's own space, one line each.
// barrel: the claw bites a round barrel. p = a point on the barrel's middle line, r = its radius there, lean = how far the module is tipped to the outside, s = scale
// blade: the hooks hold a flat blade. p = the middle of the blade there, half = its half width and thickness, s = scale
export const FIT = {
  blaster: { barrel: true, p: [0, MUZZLE[1], 0.154], r: 0.097, lean: 1.5, s: 0.33 },
  sword: { blade: true, p: [0, 0.445, 0], half: [0.085, 0.048], s: 0.245 },
};
export function fitMod(weapon, where) {
  const F = FIT[where], s = F.s, grip = F.r / s, back = F.blade && F.half[1] / s + RIM + 0.012, m = bouncer('small', F.barrel ? { mount: 'claw', grip, cuts: 3 } : { mount: 'hooks', blade: [F.half[0] / s, F.half[1] / s, back] });
  if (F.barrel) { m.rotation.z = -F.lean; m.position.set(0, (JAW + grip) * s, 0).applyEuler(m.rotation); } else { m.rotation.y = Math.PI; m.position.z = -back * s; }
  m.position.add(V3(...F.p)); m.scale.setScalar(s); weapon.add(m); return m;
}

// ---------- 0: in the field
function field() {
  const M = new K.Model('mod_bouncer_pickup'), spin = M.joint('spin', null, [0, 0.84, 0]); M.mod = bouncer(); M.mod.rotation.z = -0.1; spin.add(M.mod); return M.root;
}
function animateField(g, t) {
  const M = g.userData.model, J = M.rest(); J.spin.rotation.y = t * 1.1; J.spin.position.y += 0.035 * Math.sin(t * 2.2); setBouncer(M.mod, boingBig((t + 1.5) % 1.9));
}

// ---------- 1: on the Toy Blaster. The held blaster fires every 1.2 s; its shot is swapped for one that bounces
const FIRE = 0.3, LOOP = 1.2, DOWN = 0.3, FAST = 3.2, R = 0.1;
const HB = blasterPiece.views[1], HS = swordPiece.views[1];
function onBlaster() { const g = HB.build({}), s = shot(); g.add(s); Object.assign(g.userData, { mod: fitMod(g.userData.w, 'blaster'), hop: s }); return g; }
function animateBlaster(g, t, o) {
  HB.animate(g, t, o); const { mod, hop, s, w } = g.userData, age = ((t % LOOP) + LOOP) % LOOP - FIRE; s.visible = false; setBouncer(mod, boingBig(age));
  const at = g.worldToLocal(w.localToWorld(V3(...MUZZLE)));
  hop.visible = age >= 0 && age < 0.85; if (!hop.visible) return;
  const y0 = at.y, b = age - DOWN, near = Math.max(0, 1 - Math.abs(b) / 0.06); // it drops to the ground, then hops once
  hop.position.set(at.x, b < 0 ? mix(y0, R, (age / DOWN) ** 2) : R + 3.6 * b - 0.5 * 9 * b * b, at.z + 0.08 + age * FAST);
  hop.rotation.x = Math.atan2(b < 0 ? 2 * (y0 - R) * age / DOWN ** 2 : 9 * b - 3.6, FAST); hop.scale.setScalar((1 - sstep(0.7, 0.85, age)) * sstep(-0.03, 0.04, age) + 0.01); if (near) { hop.rotation.x *= 1 - near; hop.scale.y *= 1 - 0.35 * near; }
}

// ---------- 2: on the Wooden Sword
function onSword() { const g = HS.build({}); g.userData.model.mod = fitMod(g.userData.model.sword, 'sword'); return g; }
function animateSword(g, t, o) { HS.animate(g, t, { ...o, anim: 'hold' }); setBouncer(g.userData.model.mod, boingBig(((t % 1.6) + 1.6) % 1.6 - 0.3)); }

export default {
  id: 'mod_bouncer', label: 'Bouncer', family: 'Weapon mods', old: 'mod_bouncer',
  blurb: 'A green hexagon with a rubber ball on a wide spring inside, which makes a weapon\'s shots bounce.',
  build: field, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.4], sensor: true, note: 'touch it to fit it, same as now' }],
  views: [
    { label: 'In the field' },
    { label: 'On the Toy Blaster', build: onBlaster, animate: animateBlaster, anims: ['shoot'], hitbox: HB.hitbox },
    { label: 'On the Wooden Sword', build: onSword, animate: animateSword, anims: ['boing'], hitbox: [] },
  ],
  notes: "Joint 'spin' is the game's spin node. bouncer() is the bare mod with its origin in the middle of the hexagon; setBouncer(mod, 0 to 1) presses the ball down and boing(seconds) is its timing (boingBig on a weapon). "
    + 'fitMod(weapon, "blaster" or "sword") clips on a lighter version; if a weapon changes shape, change its one line in FIT, and give each new weapon its own line. The game does not draw fitted mods yet. '
    + 'Other mods: modHousing({ color }) is the same housing without the spring and ball; put their own part in the window (sizes in WINDOW). '
    + 'Main colours: the mod\'s green, dark navy and steel; no textures.',
};
