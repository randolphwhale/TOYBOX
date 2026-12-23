// Bouncer: a weapon mod that makes shots bounce. A red rubber ball on one fat yellow coil spring.
// Origin of the bare mod: the seat under the spring, +Y pointing out of the weapon. Metres, life size as a pickup.
import * as K from '../kit.js';
import blasterPiece, { shot, MUZZLE } from './gear_base_toy_blaster.js';
import swordPiece from './gear_base_wooden_sword.js';
const { V3, THREE, TAU, mix, sstep, clamp } = K;
const RED = '#f23d38', RED_LO = '#c9203a', YELLOW = '#ffc62b', YELLOW_LO = '#e08a14';
const COIL = 0.17, WIRE = 0.06, BALL = 0.235; // coil and wire radius, ball radius

// ---------- shapes
// One wire wound round Y, `per` steps a turn. Each end lies flat until it meets itself, so it closes into a level ring with the tip hidden inside the next turn.
// `lo` and `hi` are the flat turns at each end. The morph target pulls the turns together, so the wire keeps its thickness
const WIRE_AT = [0, 62, 124, 236, 298].map((d) => d * Math.PI / 180); // corners round the wire: a hexagon without its innermost corner, which hardly shows
function springGeo({ rings, per, len, lo, hi }) {
  const S = 5, turns = rings / per, soft = 0.2, ramp = (x) => (x <= 0 ? 0 : x < soft ? x * x / (2 * soft) : x - soft / 2), run = turns - lo - hi, top = ramp(run / 2);
  const H = (v) => { const x = v * turns - lo; return WIRE + (len - 2 * WIRE) * (x < run / 2 ? ramp(x) : 2 * top - ramp(run - x)) / (2 * top); };
  const thin = (v) => { const i = Math.round(Math.min(v, 1 - v) * rings); return i === 0 ? 0.7 : i === 1 ? 0.94 : 1; }, out = (v) => { const a = v * turns * TAU + 2.6; return V3(Math.sin(a), 0, Math.cos(a)); };
  const g = K.skinGrid(S, rings, (u, v) => { const b = WIRE_AT[Math.round(u * S)], r = WIRE * thin(v); return out(v).multiplyScalar(COIL + Math.cos(b) * r).add(V3(0, H(v) + Math.sin(b) * r, 0)); }); // no end caps: both tips are inside the wire
  const n = g.attributes.position.count, m = new Float32Array(n * 3), N = g.attributes.normal, A = new THREE.Color(YELLOW_LO), B = new THREE.Color(YELLOW), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(i / (S + 1)) / rings, b = WIRE_AT[i % (S + 1) % S]; m[i * 3 + 1] = WIRE - H(v);
    const q = out(v).multiplyScalar(Math.cos(b)); N.setXYZ(i, q.x, Math.sin(b), q.z); // true round-wire normals: the shine runs evenly along the coil
    const k = sstep(-0.9, 0.3, Math.cos(b)); col.set([mix(A.r, B.r, k), mix(A.g, B.g, k), mix(A.b, B.b, k)], i * 3); // the inside of the coil is a shade deeper
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.morphAttributes.position = [new THREE.BufferAttribute(m, 3)]; g.morphTargetsRelative = true; return g;
}
// a whole sphere; the rows next to the poles have half the sides, which never shows on the outline
function ballGeo(seg) {
  const p = [], c = [], idx = [], A = new THREE.Color(RED_LO), B = new THREE.Color(RED), rows = [[90, 1], [67, seg / 2], [45, seg], [22.5, seg], [0, seg], [-24, seg], [-54, seg / 2], [-90, 1]], at = [];
  for (const [d, m] of rows) { const e = d * Math.PI / 180, y = Math.sin(e), k = sstep(-0.9, 0.2, y); at.push([p.length / 3, m]); for (let i = 0; i < m; i++) { const a = i / m * TAU; p.push(Math.sin(a) * Math.cos(e), y, Math.cos(a) * Math.cos(e)); c.push(mix(A.r, B.r, k), mix(A.g, B.g, k), mix(A.b, B.b, k)); } }
  for (let r = 0; r < rows.length - 1; r++) {
    const [a, m] = at[r], [b, n] = at[r + 1], U = (i) => a + i % m, D = (i) => b + i % n;
    for (let i = 0; i < Math.min(m === 1 ? n : m, n === 1 ? m : n); i++) {
      if (m === 1) idx.push(a, D(i), D(i + 1)); else if (n === 1) idx.push(U(i), b, U(i + 1)); else if (m === n) idx.push(U(i), D(i), D(i + 1), U(i), D(i + 1), U(i + 1));
      else if (m < n) idx.push(U(i), D(2 * i), D(2 * i + 1), U(i), D(2 * i + 1), U(i + 1), U(i + 1), D(2 * i + 1), D(2 * i + 2));
      else idx.push(D(i), U(2 * i + 1), U(2 * i), D(i), D(i + 1), U(2 * i + 1), D(i + 1), U(2 * i + 2), U(2 * i + 1));
    }
  }
  const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry(); g.setAttribute('normal', new F(p, 3)); g.setAttribute('position', new F(p.map((x) => x * BALL), 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx); return g;
}
const paint = (warm, glow) => K.mat('#ffffff', { finish: 'rubber', spec: 0.4, sharp: 26, rim: 0.08, env: 0.04, vertexColors: true, emissive: warm, glow });

// ---------- the mod. 'full' is the pickup; 'small' has a shorter spring and is what a weapon wears
const KIND = { full: { rings: 34, per: 12, len: 0.42, lo: 0.9, hi: 0.9, seg: 16 }, small: { rings: 21, per: 11, len: 0.28, lo: 0.2, hi: 0.9, seg: 14 } };
const SINK = 0.172, GEO = {}; // the ball's centre above the top of the spring: it rests in the top ring
export function bouncer(kind = 'full') {
  const k = KIND[kind], G = GEO[kind] ??= { spring: springGeo(k), ball: ballGeo(k.seg) }, M = new K.Model('mod_bouncer');
  M.spring = M.add(G.spring, paint('#c87a00', 0.25), null, { name: 'spring' }); M.len = k.len;
  M.add(G.ball, paint('#a01020', 0.15), M.joint('ball', null, [0, k.len + SINK, 0]), { name: 'rubberBall' }); return M.root;
}
// k: 0 at rest, 1 fully squashed, below 0 stretched
export function setBouncer(g, k) {
  const M = g.userData.model, q = clamp(k, -0.5, 1) * 0.55; M.spring.morphTargetInfluences[0] = q;
  M.J.ball.position.y = M.len + SINK - q * (M.len - 2 * WIRE); K.squash(M.J.ball, clamp(k, -0.5, 1) * 0.16);
}
// a dip and a spring back, s seconds after the push
const boing = (s) => (s < 0 ? 0 : s < 0.09 ? K.ease(s / 0.09) : Math.exp(-(s - 0.09) * 6) * Math.cos((s - 0.09) * 21) * (1 - sstep(0.6, 0.85, s)));

// ---------- on a weapon: [seat, outward direction, scale] in the weapon's own space
export const FIT = {
  blaster: { p: [0, MUZZLE[1], 0.292], d: [0, 0, 1], s: 0.52 },
  sword: { p: [0, 0.252, -0.05], d: [0, 0.5, -1], s: 0.38 },
};
export function fitMod(weapon, where) {
  const m = bouncer('small'), F = FIT[where]; m.position.set(...F.p); m.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(...F.d)); m.scale.setScalar(F.s); weapon.add(m); return m;
}

// ---------- 0: in the field
function field() {
  const M = new K.Model('mod_bouncer_pickup'), spin = M.joint('spin', null, [0, 0.62, 0]), lean = new THREE.Group(); lean.rotation.z = -0.13;
  M.mod = bouncer(); M.mod.position.y = -0.39; lean.add(M.mod); spin.add(lean); return M.root;
}
function animateField(g, t) {
  const M = g.userData.model, J = M.rest(); J.spin.rotation.y = t * 1.1; J.spin.position.y += 0.035 * Math.sin(t * 2.2); setBouncer(M.mod, 0.75 * boing((t + 1.5) % 1.9));
}

// ---------- 1: on the Toy Blaster. The held blaster fires every 1.2 s; its shot is swapped for one that bounces
const FIRE = 0.3, LOOP = 1.2, DOWN = 0.3, FAST = 3.2, R = 0.1;
const HB = blasterPiece.views[1], HS = swordPiece.views[1];
function onBlaster() { const g = HB.build({}), s = shot(); g.add(s); Object.assign(g.userData, { mod: fitMod(g.userData.w, 'blaster'), hop: s }); return g; }
function animateBlaster(g, t, o) {
  HB.animate(g, t, o); const { mod, hop, s, p, w } = g.userData, age = ((t % LOOP) + LOOP) % LOOP - FIRE; s.visible = false; setBouncer(mod, boing(age));
  p.visible = false; const at = g.worldToLocal(w.localToWorld(V3(0, MUZZLE[1], 0.64)));
  hop.visible = age >= 0 && age < 0.85; if (!hop.visible) return;
  const y0 = 1.02, b = age - DOWN, near = Math.max(0, 1 - Math.abs(b) / 0.06); // it drops to the ground, then hops once
  hop.position.set(at.x, b < 0 ? mix(y0, R, (age / DOWN) ** 2) : R + 3.6 * b - 0.5 * 9 * b * b, at.z + age * FAST);
  hop.rotation.x = Math.atan2(b < 0 ? 2 * (y0 - R) * age / DOWN ** 2 : 9 * b - 3.6, FAST); hop.scale.setScalar((1 - sstep(0.7, 0.85, age)) * sstep(-0.03, 0.04, age) + 0.01); if (near) { hop.rotation.x *= 1 - near; hop.scale.y *= 1 - 0.35 * near; }
}

// ---------- 2: on the Wooden Sword
function onSword() { const g = HS.build({}); g.userData.model.mod = fitMod(g.userData.model.sword, 'sword'); return g; }
function animateSword(g, t, o) { HS.animate(g, t, { ...o, anim: 'hold' }); setBouncer(g.userData.model.mod, boing(((t % 1.6) + 1.6) % 1.6 - 0.3)); }

export default {
  id: 'mod_bouncer', label: 'Bouncer', family: 'Weapon mods', old: 'mod_bouncer',
  blurb: 'A red rubber ball on a fat yellow spring that makes a weapon\'s shots bounce.',
  build: field, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.4], sensor: true, note: 'touch it to fit it, same as now' }],
  views: [
    { label: 'In the field' },
    { label: 'On the Toy Blaster', build: onBlaster, animate: animateBlaster, anims: ['shoot'], hitbox: HB.hitbox },
    { label: 'On the Wooden Sword', build: onSword, animate: animateSword, anims: ['boing'], hitbox: [] },
  ],
  notes: "Joint 'spin' is the game's spin node. bouncer() is the bare mod, seat at its origin, +Y out of the weapon; setBouncer(mod, 0 to 1) squashes it. "
    + 'fitMod(weapon, "blaster" or "sword") adds the small version; other weapons need their own line in FIT. The game does not draw fitted mods yet. With it on the blaster, start shots 0.25 m in front of MUZZLE.',
};
