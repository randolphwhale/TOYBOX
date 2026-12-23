// Bouncer, the first of the weapon mods, and the body that all the others share.
// Ideas weighed: (a) a fat enamel cup on a brass collar with a two-pin plug below and the power standing on top as a real little toy;
// (b) a flat cog-edged token with the emblem in relief; (c) a glass capsule with the emblem inside. (b) disappears edge on and (c) hides
// the toy behind a reflection, so (a): it says "plugs in" from below and "what it does" from above, at any angle.
//
// A mod's origin is its seat: the underside of the collar. +Y points out of the weapon, the plug goes in along -Y. Metres, life size
// as a pickup; on a weapon it is drawn at FIT_SCALE.
import * as K from '../kit.js';
import { addStand, bobStand } from './_stand.js';
import blasterPiece, { weapon as blaster } from './gear_base_toy_blaster.js';
import swordPiece, { weapon as sword } from './gear_base_wooden_sword.js';
const { V3, THREE, TAU, sstep, mix, clamp } = K;
const BRASS = '#ffc038', NAVY = '#2b3a8c', CREAM = '#fff1d6', CORAL = '#ff4a4f', MINT = '#12c4a0';

// ---------- the shared body
export const DISH = 0.176;       // height of the floor the emblem stands on
export const DISH_R = 0.15;     // and its clear radius
const enamel = () => K.mat('#ffffff', { finish: 'gloss', vertexColors: true, env: 0.12, spec: 0.55 });
const brass = () => K.mat(BRASS, { finish: 'metal', env: 0.45 });
const paintOn = (g, c, fn = () => 1) => { const q = new THREE.Color(c); return K.tint(g, (x, y, z) => { const k = fn(x, y, z); return [q.r * mix(1, k, 0.8), q.g * k, q.b * mix(1, k, 0.85)]; }); };
// The rim says which slot the mod goes in, because a new mod replaces the one in its slot: core = cog, payload = round, trigger = square
// (the cog has eight teeth, cut from 32 steps: two up, two down)
const RIM = {
  core: (u) => 1 + 0.062 * Math.sign(Math.cos((u + 1 / 64) * TAU * 8)),
  payload: () => 1.01,
  trigger: (u) => { const a = u * TAU, n = 4.2; return 0.93 / Math.pow(Math.pow(Math.abs(Math.sin(a)), n) + Math.pow(Math.abs(Math.cos(a)), n), 1 / n); },
};
const _body = {};
function bodyGeo(slot, color) {
  return (_body[slot + color] ??= (() => {
    const rim = RIM[slot] || RIM.core, seg = slot === 'payload' ? 24 : 32, f = (u, v, y) => mix(1, rim(u), sstep(0.05, 0.09, y));
    const cup = K.loft([[0.05, 0.13, 0.13], [0.06, 0.18, 0.18], [0.095, 0.202, 0.202], [0.18, 0.2, 0.2]], { seg, capA: false, capB: false, f });
    const lip = K.loft([[0.172, 0.196, 0.196], [0.188, 0.21, 0.21], [0.208, 0.198, 0.198], [0.206, 0.17, 0.17], [0.17, 0.158, 0.158]], { seg, capA: false, capB: false, f });
    const dish = K.lathe([[0.17, DISH - 0.003], [0, DISH]], { seg: 16, smoothing: 1 });
    const stub = K.lathe([[0, -0.09], [0.092, -0.09], [0.106, -0.076], [0.12, 0.004]], { seg: 14, smoothing: 1 });
    const gloss = K.merge([paintOn(cup, color, (x, y) => mix(0.7, 1.04, sstep(0.05, 0.15, y))), paintOn(lip, CREAM, (x, y, z) => (Math.hypot(x, z) < 0.17 ? 0.8 : 1)), paintOn(dish, color, (x, y, z) => mix(0.5, 0.72, sstep(0.16, 0.05, Math.hypot(x, z)))), paintOn(stub, NAVY, (x, y) => mix(0.8, 1.05, sstep(-0.08, 0, y)))]);
    const collar = K.lathe([[0.1, 0], [0.156, 0], [0.18, 0.016], [0.18, 0.042], [0.158, 0.058], [0.12, 0.058]], { seg: 20, smoothing: 1 });
    const pin = K.loft([[-0.198, 0.018, 0.012], [-0.19, 0.032, 0.021], [-0.168, 0.037, 0.024], [-0.08, 0.037, 0.024]], { seg: 8, capB: false });
    const metal = K.merge([collar, ...[-1, 1].map((s) => K.place(pin.clone(), { p: [s * 0.05, 0, 0], r: [0, Math.PI / 2, 0] }))]);
    return { gloss, metal };
  })());
}
// Adds the common body to a Model and returns the joint its emblem stands on (origin on the dish floor, clear radius DISH_R).
//   const M = new K.Model('mod_x'), top = modBody(M, { color: '#ffc928', slot: 'payload' }); M.add(boltGeo, mat, top);
export function modBody(M, { color = MINT, slot = 'core', parent = null } = {}) {
  const b = M.joint('modBody', parent), G = bodyGeo(slot, color);
  M.add(G.gloss, enamel(), b, { name: 'modCup' }); M.add(G.metal, brass(), b, { name: 'modBrass' });
  return M.joint('emblem', b, [0, DISH, 0]);
}
// The brass eyelet a weapon wears where a mod goes in: origin on the seat, a skirt below it that sinks into the weapon
let _sock;
export function modSocket({ skirt = 0.1 } = {}) {
  _sock ??= [K.lathe([[0.18, -0.16], [0.184, -0.03], [0.176, -0.008], [0.158, 0], [0.136, -0.006], [0.128, -0.03]], { seg: 20, smoothing: 1 }), K.lathe([[0.132, -0.024], [0, -0.024]], { seg: 16, smoothing: 1 })];
  const g = new THREE.Group(), a = new THREE.Mesh(_sock[0], brass()), b = new THREE.Mesh(_sock[1], K.mat('#1a2358', { finish: 'matte' })); a.scale.y = skirt / 0.16; a.castShadow = a.receiveShadow = true; a.name = 'modSocket'; b.name = 'modHole'; g.add(a, b); return g;
}

// ---------- Bouncer's emblem: a brass spring with a rubber ball
const REST = 0.25, BALL = 0.152, SEAT = 0.094; // free length of the spring, ball radius, ball centre over the top coil
let _emb, _skin;
const ballSkin = () => (_skin ??= K.paint(64, 64, (g, w, h) => {
  K.vgrad(g, w, h, [[0, '#ff6a5e'], [0.45, CORAL], [1, '#e2304a']]); g.fillStyle = CREAM; g.fillRect(0, h * 0.385, w, h * 0.23);
}));
function emblemGeo() {
  return (_emb ??= (() => {
    // 2.6 turns, waisted, both ends wound flat. Each vertex remembers the height of its wire, so one morph target shortens the spring
    // without squashing the wire
    const N = 32, S = 6, turns = 2.6, R = (v) => 0.1 + 0.024 * Math.pow(Math.abs(v * 2 - 1), 2) - 0.034 * sstep(0.86, 1, v), H = (v) => REST * mix(sstep(0.0, 1, v), v, 0.42), r = 0.026;
    const at = (v) => V3(Math.cos(v * turns * TAU) * R(v), H(v), Math.sin(v * turns * TAU) * R(v)), hs = [];
    const g = K.skinGrid(S, N, (u, v) => { const p = at(v), a = u * TAU, o = V3(p.x, 0, p.z).normalize(), k = v < 0.001 || v > 0.999 ? 0.7 : 1; hs.push(p.y); return p.addScaledVector(o, Math.cos(a) * r * k).add(V3(0, Math.sin(a) * r * k, 0)); }, { capA: true, capB: true });
    const P = g.attributes.position, m = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const w = i < (N + 1) * (S + 1) ? H(Math.floor(i / (S + 1)) / N) : i < (N + 1) * (S + 1) + S + 1 ? 0 : REST; m[i * 3 + 1] = -w; const q = Math.hypot(P.getX(i), P.getZ(i)); m[i * 3] = P.getX(i) / q * 0.02 * Math.sin(Math.PI * w / REST); m[i * 3 + 2] = P.getZ(i) / q * 0.02 * Math.sin(Math.PI * w / REST); }
    g.morphAttributes.position = [new THREE.BufferAttribute(m, 3)]; g.morphTargetsRelative = true; K.tint(g, (x, y, z, nx, ny, nz) => { const l = Math.hypot(x, z) || 1, o = (nx * x + nz * z) / l; return [mix(0.72, 1.06, sstep(-0.7, 0.5, o)), mix(0.5, 1.04, sstep(-0.7, 0.5, o)), mix(0.35, 1, sstep(-0.7, 0.5, o))]; }); g.translate(0, 0.024, 0); g.computeBoundingSphere();
    return { spring: g, ball: K.ball(BALL, BALL, BALL, 18) };
  })());
}
// The bare mod
export function bouncer({ color = MINT, name = 'mod_bouncer' } = {}) {
  const M = new K.Model(name), top = modBody(M, { color }), G = emblemGeo();
  M.add(G.spring, K.mat('#ffd052', { finish: 'metal', env: 0.4 }), top, { name: 'spring' });
  const b = M.joint('ball', top, [0, 0.024 + REST + SEAT, 0]); M.add(G.ball, K.mat('#ffffff', { finish: 'gloss', map: ballSkin(), env: 0.06, spec: 0.4, sharp: 40 }), b, { r: [0.32, 0, -0.42], name: 'rubberBall' });
  setBouncer(M.root, {}); return M.root;
}
// spring = change in length (metres, minus is squashed), air = how far the ball has left it, turn = ball's roll, lean = the whole toy
export function setBouncer(g, { spring = 0, air = 0, turn = 0, lean = 0 } = {}) {
  const J = g.userData.model.J, s = J.spring_ ??= g.getObjectByName('spring'); s.morphTargetInfluences[0] = clamp(-spring / REST, -0.4, 0.62);
  J.ball.position.set(0, 0.024 + REST + SEAT + spring + air, 0); const k = air > 0 ? -Math.min(0.09, air * 0.9) : clamp(-spring * 2.4, -0.08, 0.2); K.squash(J.ball, k); J.ball.rotation.y = turn; J.emblem.rotation.z = lean;
}
// one hop every 2.2 s: dip, fire, fly, land, ring down
const HOP = 2.2, T1 = 0.42, T2 = 0.5, FLY = 0.56, HIGH = 0.13;
export function boing(t) {
  const u = ((t % HOP) + HOP) % HOP; if (u < T1) return { spring: -0.078 * K.ease(u / T1) };
  if (u < T2) return { spring: -0.078 * Math.cos((u - T1) / (T2 - T1) * Math.PI / 2) };
  const f = u - T2; if (f < FLY) { const k = f / FLY; return { spring: 0.03 * Math.exp(-f * 8) * Math.sin(f * 30), air: Math.max(0.0001, 4 * HIGH * k * (1 - k) - 0.03 * Math.exp(-f * 8) * Math.sin(f * 30)), turn: TAU * K.ease(k) }; }
  const q = f - FLY; return { spring: -0.072 * Math.exp(-q * 5) * Math.sin(q * 16) * (1 - sstep(0.9, 1.14, q)), lean: 0.05 * Math.exp(-q * 4) * Math.sin(q * 11) * (1 - sstep(0.9, 1.14, q)) };
}

// ---------- where it goes on a weapon
export const FIT_SCALE = 0.35;
export const FIT = { // seat position and outward direction, in each weapon's own space
  blaster: { p: [0.131, 0.221, 0.0], d: [1, 0.24, 0], skirt: 0.2 },
  sword: { p: [0, 0.226, -0.112], d: [0, 0.55, -1], skirt: 0.24 },
};
// Puts a socket and a mod on a weapon. Returns the joint that moves when the mod goes in
export function fitMod(w, where, mod) {
  const j = new THREE.Group(), slide = new THREE.Group(), F = FIT[where]; j.name = 'modMount'; j.position.set(...F.p); j.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(...F.d).normalize()); j.scale.setScalar(FIT_SCALE); j.add(modSocket({ skirt: F.skirt }), slide); slide.add(mod); w.add(j); return { mount: j, slide, mod };
}
// the flash when it clicks: a ring that opens round the collar and eight sparks. Preview of the real effect
let _fl;
function flash(color = '#9dffe6') {
  _fl ??= [new THREE.TorusGeometry(0.24, 0.022, 6, 24).rotateX(Math.PI / 2), K.merge(Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU; return K.place(K.ball(0.02, 0.02, 0.06, 6), { p: [Math.sin(a) * 0.33, 0, Math.cos(a) * 0.33], r: [0, a, 0] }); }))];
  const g = new THREE.Group(); g.add(new THREE.Mesh(_fl[0], K.glow(color)), new THREE.Mesh(_fl[1], K.glow('#fff8d8'))); g.position.y = 0.03; g.name = 'fitFlash'; g.visible = false; return g;
}
function openFlash(g, k) { g.visible = k > 0 && k < 1; if (!g.visible) return; const e = 1 - (1 - k) ** 2; g.children[0].scale.set(0.8 + e * 0.75, 1.6 * (1 - k) + 0.05, 0.8 + e * 0.75); g.children[1].scale.setScalar(0.75 + e * 0.75); g.children[1].scale.y = Math.max(0.05, 1 - k); }
// hover, drop, click, ring down, stay, pop out again
const LOOP = 3.2, DROP = 0.55, CLICK = 0.75, OUT = 2.75;
function fitAt(t) {
  const u = ((t % LOOP) + LOOP) % LOOP; let y;
  if (u < DROP) y = 0.62 + 0.02 * Math.sin(u / DROP * Math.PI); else if (u < CLICK) { const k = (u - DROP) / (CLICK - DROP); y = 0.62 * (1 - k * k); } else if (u < OUT) y = 0; else { const k = (u - OUT) / (LOOP - OUT); y = 0.62 * K.ease(k); }
  const q = u - CLICK, inn = q > 0 && u < OUT; // the ball keeps coming when the cup stops
  const s = inn ? -0.095 * Math.exp(-q * 4.2) * Math.sin(q * 17) : u < DROP ? 0 : u < CLICK ? 0.03 * (u - DROP) / (CLICK - DROP) : 0;
  return { y, set: { spring: s, lean: inn ? 0.06 * Math.exp(-q * 4) * Math.sin(q * 12) : 0 }, thump: inn ? Math.exp(-q * 14) : 0, flash: q > 0 ? q / 0.42 : 0 };
}
function drive(f, t, anim) {
  const A = anim === 'fit' ? fitAt(t) : { y: 0, set: boing(t), thump: 0, flash: 0 };
  f.slide.position.y = A.y; K.squash(f.slide, A.thump * 0.16); setBouncer(f.mod, A.set); openFlash(f.flash, A.flash); return A;
}
const withFlash = (f) => { f.flash = flash(); f.mount.add(f.flash); return f; };

// ---------- view 0: in the field
const SEAT_Y = 0.52, SHOW = 1.15;
function field() { const M = new K.Model('mod_bouncer_pickup'), f = addStand(M, { color: MINT, hover: SEAT_Y }); M.mod = bouncer(); M.mod.scale.setScalar(SHOW); f.add(M.mod); return M.root; }
function animateField(g, t) { const M = g.userData.model; bobStand(M, t, { y: SEAT_Y, bob: 0.03 }); setBouncer(M.mod, boing(t)); }

// ---------- view 1: fitted, the weapons alone and near
function fitted() {
  const g = new THREE.Group(), b = blaster(), s = sword(); b.position.set(0.3, 0.42, -0.05); b.rotation.y = 0.35; s.position.set(-0.3, 0.34, 0); s.rotation.set(0, Math.PI + 0.3, -0.12); g.add(b, s);
  const mb = withFlash(fitMod(b, 'blaster', bouncer())), ms = withFlash(fitMod(s, 'sword', bouncer())); g.userData = { b, s, mb, ms }; return g;
}
function animateFitted(g, t, { anim }) {
  const { b, s, mb, ms } = g.userData, A = drive(mb, t, anim); drive(ms, anim === 'fit' ? t : t + 0.8, anim); b.rotation.z = -A.thump * 0.08; s.rotation.x = A.thump * 0.05;
}

// ---------- view 3: in Pip's hands, using the poses the two weapons already have
function inHand() {
  const g = new THREE.Group(), B = blasterPiece.views[1], S = swordPiece.views[1], a = B.build({}), c = S.build({}); a.position.x = 0.8; c.position.x = -0.8; g.add(a, c);
  g.userData = { a, c, B, S, ma: withFlash(fitMod(a.userData.w, 'blaster', bouncer())), mc: withFlash(fitMod(c.userData.model.sword, 'sword', bouncer())) }; return g;
}
function animateHand(g, t, { anim, dt = 1 / 60 }) { const { a, c, B, S, ma, mc } = g.userData; B.animate(a, 0.2 + 0.15 * Math.sin(t * 2), { anim: 'shoot', dt }); S.animate(c, t, { anim: 'hold', dt }); drive(ma, t, anim); drive(mc, anim === 'fit' ? t : t + 0.8, anim); }

// ---------- view 2: the family. Bouncer finished, three others as unpainted clay on the finished body
const CLAY = () => K.mat('#f4ead8', { finish: 'matte' });
const SKETCH = {
  heavy_head: { color: '#c0772e', slot: 'core', emblem: () => K.merge([K.sculpt([{ t: 'ball', p: [0, 0.11, 0], r: [0.135, 0.12, 0.125] }, { t: 'path', pts: [[-0.068, 0.19, 0, 0.026], [-0.074, 0.27, 0, 0.026], [0, 0.31, 0, 0.026], [0.074, 0.27, 0, 0.026], [0.068, 0.19, 0, 0.026]], k: 0.02 }], { res: 26 })]) },
  zapline: { color: '#ffbf1f', slot: 'payload', emblem: () => K.extrude([[-0.02, -0.01], [0.115, 0.215], [0.032, 0.205], [0.085, 0.365], [-0.06, 0.365], [-0.115, 0.15], [-0.025, 0.16]], 0.1, { bevel: 0.024, bevelSeg: 2 }) },
  on_parry: { color: '#3d9ff2', slot: 'trigger', emblem: () => { const g = K.extrude([[0, 0.0], [0.105, 0.09], [0.14, 0.2], [0.13, 0.315], [0, 0.35], [-0.13, 0.315], [-0.14, 0.2], [-0.105, 0.09]], 0.085, { bevel: 0.024, curve: true, seg: 3 }); return K.merge([g, K.place(K.ball(0.05, 0.05, 0.03, 12), { p: [0, 0.205, 0.045] })]); } },
};
function family() {
  const M = new K.Model('mod_family'), xs = [-0.78, -0.26, 0.26, 0.78]; M.mods = [];
  M.add(K.shadeBelow(K.rbox(2.12, 0.2, 0.5, 0.07, 2), 0, 0.12, 0.7).translate(0, 0.1, 0), K.mat('#a8602f', { finish: 'satin' }));
  const put = (x, m) => { const s = modSocket({ skirt: 0.06 }); s.position.set(x, 0.225, 0); M.root.add(s); m.position.set(x, 0.225, 0); M.root.add(m); };
  M.mod = bouncer(); put(xs[0], M.mod);
  Object.entries(SKETCH).forEach(([id, d], i) => { const S = new K.Model('mod_' + id), top = modBody(S, d); S.add(d.emblem(), CLAY(), top); put(xs[i + 1], S.root); });
  return M.root;
}

const PIP_BOX = [-0.8, 0.8].map((x) => ({ type: 'capsule', size: [0.4, 2.0], pos: [x, 0, 0], note: "Pip's own hitbox, unchanged: a fitted mod adds nothing" }));
export default {
  id: 'mod_bouncer', label: 'Bouncer', family: 'Weapon mods', old: 'mod_bouncer',
  blurb: 'A plug-in toy instead of a glowing chip: a coral rubber ball that boings on a real brass spring, standing in a mint enamel cup with a two-pin plug underneath. Every other mod can use the same cup and plug, with its own little toy on top.',
  build: field, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.4], sensor: true, note: 'touch it to fit it, same as the game now' }],
  views: [
    { label: 'In the field', build: field, animate: animateField, anims: ['idle'], ground: 'grass' },
    { label: 'Fitted', build: fitted, animate: animateFitted, anims: ['idle', 'fit'], ground: 'grass', hitbox: [] },
    { label: 'Family (rough sketch)', build: family, animate(g, t) { setBouncer(g.userData.model.mod, boing(t)); }, anims: ['idle'], ground: 'grass', hitbox: [] },
    { label: 'In hand', build: inHand, animate: animateHand, anims: ['idle', 'fit'], ground: 'grass', hitbox: PIP_BOX },
  ],
  notes: "HOW TO MAKE THE NEXT MOD. const M = new K.Model('mod_x'), top = modBody(M, { color, slot }); M.add(yourToy, material, top). modBody gives the brass plug and collar, the enamel cup in the mod's colour and its cream lip (2 draw calls, about 900 triangles, geometry shared). "
    + 'The joint it returns, emblem, has its origin on the floor of the cup. Keep the toy inside a 0.15 m radius at the bottom, up to 0.2 m above the lip, 0.35 to 0.5 m tall, in one or two materials and under 800 triangles, with its colours different from the cup. slot is core, payload or trigger (SLOT_OF in systems/mods.js) and sets the shape of the rim: cog, round or square, so you can see which mod a new one will replace. '
    + 'The three clay emblems in the Family view (Heavy Head, Zapline, On Parry) are rough ideas, not finished designs. '
    + 'ORIGIN: the seat, underside of the collar. +Y points out of the weapon and the plug goes in along -Y. '
    + 'ON A WEAPON: the game does not draw fitted mods today, it only tints the shots and shows them on the HUD, so this part is new. FIT holds the seat and direction for the blaster and the sword, FIT_SCALE the size, and fitMod(weapon, where, mod) adds a brass eyelet and the mod; every other weapon needs its own FIT line. This places one mod; the seats for payload and trigger are not chosen yet. The sword wears it on its back face, the one turned away from Pip in his hold pose. '
    + "NODES: float (hover and spin, takes the place of the old group 'spin'), modBody, emblem, modCup, modBrass, spring (one morph target, 1 = fully flat, so the wire keeps its thickness), ball. setBouncer(mod, { spring, air, turn, lean }) moves them and boing(t) is the idle. Clone nothing by hand: spring influence is per mesh, geometry is shared. "
    + 'COLOUR: the cup is a deeper mint than the 0x6be36b in the code, which disappears on grass; the HUD colour should follow it. The ring and sparks in the fit animation are a preview of the effect, not part of the model.',
};
