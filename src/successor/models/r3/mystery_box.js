// Mystery Box: a plain orange frame with clear glass, and the prize inside changes on an even beat. Whoever bumps it gets the prize that is showing.
// Twelve sturdy posts with narrow bevels that catch the light, one deeper shade on every inner side, a pale floor behind the prize. No textures but the small one on the glass. Two draw calls plus the prize.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { prizes, reveal, fit, face, ROOM } from './_mystery_box_prizes.js';
export { fit, face, ROOM };
const { V3, mix, clamp } = K;

// ---------- colours: one orange with a light for the bevels and one deeper red-orange for every inner side; the mark; the pale floor; the glass
const ORANGE = '#ff8a1f', ORANGE_HI = '#ffa840', ORANGE_LO = '#e2500f', WHITE = '#fffaf0', PALE = '#fff0d0', GLASS = '#a8e2ff';
const LIVE = { base: ORANGE, hi: ORANGE_HI, lo: ORANGE_LO, mark: WHITE, floor: PALE, glass: GLASS }, SPENT = { base: '#a37a62', hi: '#b98f75', lo: '#7d5646', mark: '#c4ab95', floor: '#b39c86', glass: '#8d93a8' }; // spent: the same with the life gone out of them

// ---------- measures, in metres from the middle of the cube
const H = 0.5, B = 0.022, E = H - B;                      // half size, edge bevel, flat part
const OPEN = 0.39, LIP = 0.012, PANE = H - 0.028, LID = H - 0.03, FLOAT = 0.46; // half the opening, its bevel, where the glass sits, how deep lid and underside lie, how high the prize floats (a little low, so the lid hides less of it from above)

// ---------- shape. A corner is { p, n, c: colour }; every polygon is turned to face `out`
function mesher() {
  const P = [], N = [], T = [], C = [], a = V3(), b = V3();
  const face = (q, out) => { const ccw = a.copy(q[1].p).sub(q[0].p).cross(b.copy(q[2].p).sub(q[0].p)).dot(out) > 0; for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) { const o = q[k], n = o.n || out; P.push(o.p.x, o.p.y + H, o.p.z); N.push(n.x, n.y, n.z); T.push(...(o.t || [0, 0])); if (o.c) C.push(o.c.r, o.c.g, o.c.b); } };
  const done = () => { const g = new K.THREE.BufferGeometry(), A = K.THREE.Float32BufferAttribute; g.setAttribute('position', new A(P, 3)); g.setAttribute('normal', new A(N, 3)); g.setAttribute('uv', new A(T, 2)); if (C.length) g.setAttribute('color', new A(C, 3)); return K.weld(g); };
  return { face, done };
}
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (q) => q.clone().negate();
const SIDES = [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y], [Y, X, neg(Z)], [neg(Y), X, Z]]; // four sides, lid, underside
const put = ([n, r, u], x, y, d) => V3().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(n, d);
const square = (s) => [[-s, -s], [s, -s], [s, s], [-s, s]];

// a bold sans serif question mark: one even stroke with square ends that swings into its foot, and a round dot. s = height, middle at 0, 0. Returns flat polygons
function question(s) {
  const w = 0.1 * s, r = 0.205 * s, cy = 0.5 * s - w - r, end = 2.55, L = [], out = [], n = 16, m = 6;
  for (let i = 0; i <= n; i++) { const a = mix(-1.6, end, i / n); L.push([Math.sin(a) * r, cy + Math.cos(a) * r, Math.sin(a), Math.cos(a)]); }
  const [ex, ey] = L[n], f = end - Math.PI / 2, r2 = ex / (1 - Math.cos(f)); // the tail bends the other way until it hangs straight down under the middle
  for (let i = 1; i <= m; i++) { const a = f * (1 - i / m); L.push([r2 * (1 - Math.cos(a)), ey - r2 * (Math.sin(f) - Math.sin(a)), Math.cos(a), -Math.sin(a)]); }
  L.push([0, -0.18 * s, 1, 0]);
  for (let i = 0; i < L.length - 1; i++) out.push([[i, 1], [i + 1, 1], [i + 1, -1], [i, -1]].map(([j, g]) => [L[j][0] + L[j][2] * w * g, L[j][1] + L[j][3] * w * g]));
  const d = w * 1.16; out.push(Array.from({ length: 20 }, (_, i) => [Math.cos(i / 20 * K.TAU) * d, -0.5 * s + d + Math.sin(i / 20 * K.TAU) * d])); return out;
}
function frameGeo(C, used) {
  const { face, done } = mesher(), [base, hi, lo, white, pale] = [C.base, C.hi, C.lo, C.mark, C.floor].map((c) => new K.THREE.Color(c));
  const v = (p, n, c = base) => ({ p, n, c: (c === white ? c.clone() : c.clone().lerp(lo, 0.45 * (1 - K.sstep(-0.5, 0.2, p.y)))).multiplyScalar(1 + 1.9 * Math.max(0, -n.y)) }); // a little deeper towards the ground; what faces down is lifted, so its shade stays orange instead of brown
  // inner sides keep one even shade: marked with u = 1, the material keeps them turned from the sun however the box is rotated, so no ragged shadow line crosses them
  const DOWN = V3(0, -1, 0), deep = lo.clone().multiplyScalar(used ? 2.1 : 3.5), ground = pale.clone().multiplyScalar(used ? 1.8 : 6), inside = (p, c = deep) => ({ p, n: DOWN, c, t: [1, 0] });
  SIDES.forEach((S, f) => {
    const n = S[0];
    // from the outside in: flat front, narrow bevel, one deep inner side
    const strip = (a, za, b, zb, lean, c) => { const A = square(a), D = square(b); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, w = [-(A[i][0] + A[j][0]) / 2 / a, -(A[i][1] + A[j][1]) / 2 / a], m = put(S, w[0] * lean[0], w[1] * lean[0], lean[1]).normalize(); face([[A[i], za], [A[j], za], [D[j], zb], [D[i], zb]].map(([q, z]) => (c ? v(put(S, ...q, z), m, c) : inside(put(S, ...q, z)))), m); } };
    strip(E, H, OPEN + LIP, H, [0, 1], base); strip(OPEN + LIP, H, OPEN, H - LIP, [1, 1], base); strip(OPEN, H - LIP, OPEN, OPEN, [1, 0]);
    if (f < 4 || (used && f === 4)) return; // spent: the lid is gone, the prize left that way
    face(square(OPEN).map((q) => v(put(S, ...q, LID), n)), n); face(square(OPEN).map((q) => inside(put(S, ...q, LID - 0.02), f === 5 ? ground : deep)), neg(n));
    for (const q of question(0.62)) face(q.map(([x, y]) => v(put(S, x, y, LID + 0.004), n, white)), n);
  });
  // twelve narrow bevels along the edges and a small facet on each corner: they carry the light
  for (const [p, q, w] of [[X, Y, Z], [Y, Z, X], [Z, X, Y]]) for (const s of [1, -1]) for (const u of [1, -1]) { const A = p.clone().multiplyScalar(s), D = q.clone().multiplyScalar(u), m = A.clone().add(D).normalize(), c = (a, b, e) => v(V3().addScaledVector(A, a).addScaledVector(D, b).addScaledVector(w, e * E), m, hi); face([c(H, E, -1), c(E, H, -1), c(E, H, 1), c(H, E, 1)], m); }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) { const m = V3(x, y, z).normalize(); face([[H, E, E], [E, H, E], [E, E, H]].map((q) => v(V3(q[0] * x, q[1] * y, q[2] * z), m, hi)), m); }
  return done();
}
// both sides of the glass in one mesh, the far sides first, so the tint is always behind the reflection and neighbouring boxes sort as wholes
const glassGeo = () => { const { face, done } = mesher(); for (const far of [true, false]) SIDES.slice(0, 4).forEach((S) => { const n = far ? neg(S[0]) : S[0]; face(square(OPEN).map(([x, y]) => ({ p: put(S, x, y, PANE), n, t: [(x / OPEN * 0.96 + (far ? 3 : 1)) / 4, (y / OPEN * 0.96 + 1) / 2] })), n); }); return done(); };
// left half: near side, clear with one soft reflection across the upper left corner. Right half: far side, a faint even tint
function paintGlass(g, C) {
  const live = C === LIVE; g.clearRect(0, 0, 256, 128); g.fillStyle = K.hex(C.glass, live ? 0.4 : 0.35); g.fillRect(128, 0, 128, 128);
  g.fillStyle = K.hex(C.glass, 0.05); g.fillRect(0, 0, 128, 128); g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); K.poly(g, [[0, 52], [52, 0], [24, 0], [0, 24]], `rgba(255,255,255,${live ? 0.36 : 0.12})`); g.restore();
}

// ---------- everything is made once and shared
const made = {}, once = (k, fn) => (made[k] ??= fn());
function shadeInside(m) { // see `inside` in frameGeo
  const kit = m.onBeforeCompile; m.customProgramCacheKey = () => 'mystery_box_frame';
  m.onBeforeCompile = (s, r) => { kit(s, r); s.vertexShader = 'varying float vInside;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vInside = uv.x;'); s.fragmentShader = 'varying float vInside;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#if NUM_DIR_LIGHTS > 0\n if (vInside > 0.5) normal = -directionalLights[0].direction;\n#endif'); };
  return m;
}
const frameMat = (used) => once('frame' + used, () => shadeInside(K.mat('#ffffff', { finish: 'satin', vertexColors: true, rim: 0.03, spec: used ? 0 : 0.08, sharp: 30, env: 0, emissive: used ? '#6a4a3c' : '#e06a10', glow: 0.16, unique: true })));
const glassMat = (used) => once('glass' + used, () => { const map = K.paint(256, 128, (g) => paintGlass(g, used ? SPENT : LIVE)); return K.glow('#ffffff', { map, transparent: true, depthWrite: false }); });
function looks(M, used) { // the one place that dresses the box
  used = !!used; if (M.look === used) return; M.look = used;
  M.frame.geometry = once('g' + used, () => frameGeo(used ? SPENT : LIVE, used)); M.frame.material = frameMat(used); M.glass.geometry = once('p', glassGeo); M.glass.material = glassMat(used);
}
// it casts its shadow as if a little smaller, so the rails never get ragged shadows from their own edges
const caster = () => once('cast', () => { const m = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * 0.86, ${H} + (position.y - ${H}) * 0.86, position.z * 0.86);`); }; m.customProgramCacheKey = () => 'mystery_box_shadow'; return m; });

export function build(o = {}) {
  const M = new K.Model('mystery_box'), body = M.joint('body'); M.used = !!o.used;
  M.frame = M.add(new K.THREE.BufferGeometry(), frameMat(false), body, { name: 'frame' }); M.glass = M.add(new K.THREE.BufferGeometry(), glassMat(false), body, { name: 'glass', shadow: false, receive: false }); looks(M, M.used);
  M.frame.castShadow = M.glass.castShadow = true; M.frame.customDepthMaterial = M.glass.customDepthMaterial = caster();
  M.joint('placeholder', M.joint('stage', body, [0, 0.2, 0]), [0, FLOAT - 0.2, 0]);
  M.list = M.used ? [] : prizes(); M.list.forEach((p, i) => { reveal(p, !i); M.J.placeholder.add(p); }); return M.root;
}

// ---------- the beat. Each prize shows for exactly `rate` seconds, always in the same order
export const RATE = 0.6, POP = 0.1;
export function beat(t, rate = RATE) { // -> { n: how many swaps so far, u: 0..1 through this turn, pop: size of the prize, tick: squash of the box, turn: angle of the prize }
  const x = t / rate + 1e-6, n = Math.floor(x), u = x - n, k = Math.min(1, u * rate / POP), s = Math.sin(k * Math.PI);
  return { n, u, pop: mix(0.7, 1, K.ease(k)) + 0.13 * s, tick: 0.035 * s, turn: mix(-0.34, 0.34, u) }; // the prize swings evenly from one side to the other, so its angle tells how much of its time is left
}
// ---------- the bump, h seconds after the head touches the underside: pressed flat, thrown up long and thin, dropped, and a wobble to rest
export function bump(h) { // -> { y: height, squash, tilt, dressed: true once it should wear its used look }
  if (h < 0) return { y: 0, squash: 0, tilt: 0, dressed: false };
  const press = 0.07, air = 0.34, u = (h - press) / air, land = h - press - air;
  if (u < 0) return { y: 0, squash: 0.2 * Math.sin(h / press * Math.PI / 2), tilt: 0, dressed: false };
  if (u < 1) return { y: 4 * u * (1 - u) * 0.34, squash: mix(0.2, -0.17, K.sstep(0, 0.22, u)) * (1 - 0.75 * K.sstep(0.35, 0.65, u)), tilt: Math.sin(u * Math.PI) * 0.07, dressed: true };
  return { y: 0, squash: 0.17 * Math.exp(-land * 8) * Math.sin(land * 24 + 0.35), tilt: -0.045 * Math.exp(-land * 7) * Math.sin(land * 26), dressed: true };
}
const show = (M, J, i, b) => { M.list.forEach((p, k) => { reveal(p, k === i); p.userData.turn.rotation.y = b.turn; }); J.placeholder.scale.setScalar(b.pop); };
const pose = (M, J, h, k) => { const b = bump(h); J.body.position.y = b.y * k; J.body.rotation.z = b.tilt * k; K.squash(J.body, b.squash * k); return b; };
// at: when the head touches in each loop
export function animate(group, t, { anim = 'idle', at = 1.5, loop = 3, speed = RATE } = {}) {
  const M = group.userData.model, J = M.rest(), hit = anim === 'hit', h = hit ? t % loop - at : -1, b = beat(hit && h > 0 ? t - h : t, speed); // from the touch on, the beat stands still
  const out = bump(h).dressed; looks(M, M.used || out); if (M.list.length) show(M, J, out ? -1 : b.n % M.list.length, b);
  if (h >= 0) pose(M, J, h, M.used ? 0.25 : 1); else if (!M.used) K.squash(J.body, b.tick);
}

// ---------- the prize on its own, for the two gallery views
function makePrize() { const g = new K.THREE.Group(); g.list = prizes(); g.list.forEach((p) => { reveal(p, false); g.add(p); }); g.visible = false; return g; }
const only = (g, i, turn, aside) => { g.visible = true; g.list.forEach((p, k) => { reveal(p, k === i); p.userData.turn.rotation.y = turn; p.userData.aside = aside; }); };
const lift = (f) => 1 - (1 - clamp(f / 0.4, 0, 1)) ** 2;           // up through the open lid
const spin = (f) => 0.34 + (K.TAU - 0.34) * K.ease(clamp(f / 0.7, 0, 1)); // one turn, ending with its best side to the front
const gone = (f) => (f < 0 ? 1 : f > 0.16 ? 0 : 1 + 0.18 * Math.sin(f / 0.16 * Math.PI) - (f / 0.16) ** 3); // a last little pop
const OUT = 0.07; // seconds from the touch until the lid is open: the same moment as bump().dressed

// on its own: the prize rises out of the lid, turns once, hangs there to be seen and pops away
function buildSolo(o) { const g = build(o), M = g.userData.model; if (!M.used) { g.add(M.out = makePrize()); const top = new K.THREE.Mesh(K.ball(0.001, 0.001, 0.001, 4), K.mat('#ffffff')); top.position.y = 1.3; g.add(top); } return g; }
function animateSolo(g, t, o = {}) {
  animate(g, t, o); const M = g.userData.model, f = o.anim === 'hit' && M.out ? t % 3 - 1.5 - OUT : -1; if (!M.out) return;
  M.out.visible = f >= 0 && f < 1.26; if (!M.out.visible) return;
  only(M.out, beat(t - f - OUT, o.speed).n % M.out.list.length, spin(f), 1 - lift(f)); M.out.position.y = mix(FLOAT, 1.3, lift(f)); M.out.scale.setScalar(Math.max(0.001, mix(1, 0.86, lift(f)) * gone(f - 1.1)));
}

// ---------- in use: Pip waits for the prize he wants, springs up and bumps it with his head; that very prize comes out of the lid and lands between his gloves
const HANG = 3.3, REACH = 0.36, START = 1.44, TOUCH = START + 1.5 * 0.44, USE = 4.8; // REACH: how far he must rise until his bobble is pressed against the box. 4.8 s is 8 beats, so each loop gives another prize
const DROP = 0.72, CATCH = 1.26, HOLD = 0.45, PALM = V3(0, 0.8, 0.7), HELD = 0.88; // seconds after OUT: starts down, is caught, stays in his hands; where his palms go (as far apart as the prize is wide), size of the prize there
const qa = {}, w0 = V3(), w1 = V3();
function buildUse(o) {
  const g = new K.THREE.Group(), pip = makePip(), box = build(o), prize = makePrize(); box.position.y = HANG; g.add(pip.root, box, prize); pip.pose(0, 'stand', 10);
  const top = new K.THREE.Mesh(K.ball(0.001, 0.001, 0.001, 4), K.mat('#ffffff')); top.position.y = HANG + 1.75; g.add(top); // a speck, so the picture leaves room for the prize
  Object.assign(g.userData, { pip, box, prize }); return g;
}
function animateUse(g, t, { anim = 'idle', dt = 1 / 60, speed = RATE } = {}) {
  const { pip, box, prize } = g.userData, hit = anim === 'hit', s = t % USE - START, h = t % USE - TOUCH, f = hit ? h - OUT : -1, going = hit && s > 0 && s < 1.44, glad = f > CATCH + HOLD + 0.18 && f < 2.3; animate(box, t, { anim, at: TOUCH, loop: USE, speed });
  pip.pose(going ? s : t, going ? 'jump' : glad ? 'cheer' : 'stand', dt); const a = clamp((s / 1.5 - 0.16) / 0.28, 0, 1), d = clamp((h - 0.05) / 0.31, 0, 1); pip.root.position.y = going ? REACH * (h < 0 ? a * (1.6 - 0.6 * a) : 1 - d * d) : 0;
  K.squash(pip.root, going && h >= 0 && h < 0.2 ? 0.05 * Math.sin(h / 0.2 * Math.PI) : 0);
  const push = hit && h > 0 ? 0.12 * (h < 0.07 ? Math.sin(h / 0.14 * Math.PI) : 1 - K.sstep(0.07, 0.2, h)) : 0; box.position.y = HANG + push; pip.root.position.y += push; // his head stays on the underside while it gives way
  // his hands come up as the prize falls, give a little when it lands, and let go after it has popped away
  const land = f - CATCH, dip = land > 0 ? -0.05 * Math.exp(-land * 9) * Math.sin(Math.min(land * 16, Math.PI)) : 0, w = K.sstep(CATCH - 0.32, CATCH - 0.08, f) * (1 - K.sstep(CATCH + HOLD + 0.17, CATCH + HOLD + 0.32, f)), J = pip.joints;
  const n = beat(t - h, speed).n % prize.list.length, wide = prize.list[n].userData.half * HELD;
  if (w > 0) { g.updateMatrixWorld(true); for (const [k, sg] of [['L', -1], ['R', 1]]) { const parts = [J['arm' + k], J['fore' + k]]; parts.forEach((q, i) => (qa[k + i] ??= q.quaternion.clone()).copy(q.quaternion)); pip.reach(k, g.localToWorld(w0.set(sg * wide, PALM.y + dip, PALM.z))); parts.forEach((q, i) => q.quaternion.slerp(qa[k + i], 1 - w)); } }
  prize.visible = f >= 0 && f < CATCH + HOLD + 0.16; if (!prize.visible) return;
  only(prize, n, spin(f), 1 - lift(f));
  if (w === 1) { g.updateMatrixWorld(true); g.worldToLocal(pip.J.handL.getWorldPosition(w0)); g.worldToLocal(pip.J.handR.getWorldPosition(w1)); w0.add(w1).multiplyScalar(0.5); w0.y += 0.06; w0.z += 0.1; } else w0.copy(PALM);
  const v = clamp((f - DROP) / (CATCH - DROP), 0, 1), front = Math.sin(clamp(v / 0.4, 0, 1) * Math.PI / 2); // over the front edge, down past his face, into his hands
  prize.position.set(0, mix(mix(HANG + FLOAT, HANG + 1.35, lift(f)), w0.y, v * v), mix(1.0 * front, w0.z, K.sstep(0.75, 1, v))); prize.scale.setScalar(Math.max(0.001, mix(1, HELD, v) * gone(land - HOLD)));
}

export default {
  id: 'mystery_box', label: 'Mystery Box', family: 'Items', old: 'mystery_box',
  blurb: 'A see-through orange display case whose prize keeps changing on an even beat: bump it at the right moment and you get the prize you see.',
  build, animate, anims: ['idle', 'hit'], variants: [{ label: 'Ready', opts: {} }, { label: 'Used', opts: { used: true } }],
  views: [{ label: 'On its own', build: buildSolo, animate: animateSolo }, { label: 'Hit by Pip', build: buildUse, animate: animateUse, anims: ['hit', 'idle'], hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, HANG, 0], note: 'solid' }] }],
  notes: "Same origin and 1 m size as before. The four sides are clear glass; lid and underside are solid orange with the question mark (upright on the lid for a player looking from the front, +z), the floor inside is pale so the prize stands out. build({ used }) is the only switch. "
    + "Nodes the game looks up: `body` (hop and squash; when used, take the contents of the `body` of build({ used: true }): dull, empty, and its lid is gone, because the prize left that way), `stage` and `placeholder` (this page's own prizes: hide or clear it, or hide the whole `stage` when used). "
    + "PREVIEWS: do not use a fixed scale. For each prize call fit(model, yaw) (exported here), add what it returns to `stage` at y 0.26 and it fills the case: at most 0.64 m high and 0.7 m wide, centred by its bounding box (for the present coin, heart and gem that is a scale of about 0.8, where the game now uses 0.55). It also makes the prize face every camera, and seen at a corner post it steps aside so the post does not hide its middle (set holder.userData.aside to 0 once the prize is out of the box), so stop spinning `stage`; yaw picks a prize's best side (boots and cape as listed in _mystery_box_prizes.js). See-through prizes need renderOrder -1, so they are drawn before the glass. "
    + "BEAT: prize number = beat(time, speed).n % pool length, with `speed` the piece's own Cycle setting (default 0.6 s). beat() also gives the prize's scale (a pop that ends after 0.1 s), a small squash for `body` at each swap, and an even swing whose angle shows how much of the turn is left. In MysteryBoxEntity subtract the rate from cycT instead of setting it to 0, so turns stay exactly equal at any frame rate, start cycT at 0, and drop the idle rocking of `body`, so the swap is the only thing that moves. Give the prize that shows at the moment of contact. "
    + "bump(h) gives the hit: height, squash, tilt and when to swap to the used look. Keep the meshes' customDepthMaterial.",
  hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, 0, 0], note: 'solid: stand on it, bump it from below' }],
};
