// Surprise box: Toybox's signature block. A toy display box with bumper corners, clear film windows, a turning prize, a round
// hatch on top and a big push button underneath that peeks out below the frame, so you can tell where to bonk it.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { THREE, V3 } = K;

// ---------- sizes. The whole piece is 1 x 1 x 1 m; the corner bumpers and the hatch rim are the parts that reach the full size
const HW = 0.468, Y0 = 0.13, Y1 = 0.968, CY = (Y0 + Y1) / 2, HH = (Y1 - Y0) / 2; // frame, set in from the bumpers
const WALL = 0.105, ROUND = 0.075, WIN = [0.33, 0.295, 0.18], HATCH = 0.3, WELL = 0.29;
const LOOK = {
  full: { frame: '#ff7a22', frameLow: '#e8541a', inside: '#b8431c', cap: '#12a99b', capLow: '#0b8583', button: '#ee2f3f', trim: '#fff3d6', floor: '#fff3d6' },
  used: { frame: '#a3978c', frameLow: '#877b73', inside: '#5f5652', cap: '#7b7676', capLow: '#676264', button: '#81696a', trim: '#b5aca0', floor: '#8a8078' },
};

// points round a rounded rectangle, n + 1 to each corner
const loop = (a, b, r, n) => { const o = []; for (let c = 0; c < 4; c++) { const q = c * Math.PI / 2, sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1; for (let i = 0; i <= n; i++) { const t = q + (i / n) * Math.PI / 2; o.push([sx * (a - r) + Math.cos(t) * r, sy * (b - r) + Math.sin(t) * r]); } } return o; };
// one wall of the frame: rolls in from the box edge, across the face, round the window lip, through the wall and back out inside.
// All six walls share their edge points, so together they are one closed shell.
function wall([n, u, v], hn, hu, hv, [wa, wb, wr], seg) {
  const c = (d) => 1 - Math.cos(d * Math.PI / 180), s = (d) => 1 - Math.sin(d * Math.PI / 180), R = ROUND;
  const L = [[hu - R * s(45), hv - R * s(45), 0, R * c(45)], [hu - R * s(20), hv - R * s(20), 0, R * c(20)], [hu - R, hv - R, 0, 0],
    [wa + 0.022, wb + 0.022, wr + 0.022, 0], [wa + 0.005, wb + 0.005, wr + 0.005, 0.008], [wa, wb, wr, 0.026], [wa, wb, wr, WALL], [hu - WALL, hv - WALL, 0, WALL]];
  const pos = [], idx = [], W = 4 * (seg + 1);
  for (const [a, b, r, d] of L) for (const [x, y] of loop(a, b, r, seg)) { const p = V3().addScaledVector(n, hn - d).addScaledVector(u, x).addScaledVector(v, y); pos.push(p.x, p.y + CY, p.z); }
  const P = (i) => V3().fromArray(pos, i * 3), tri = (a, b, d) => { const A = P(a); if (P(b).sub(A).cross(P(d).sub(A)).length() > 1e-7) idx.push(a, b, d); };
  for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < W; i++) { const a = j * W + i, b = j * W + (i + 1) % W; tri(a, b, b + W); tri(a, b + W, a + W); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return K.smooth(g);
}
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (a) => a.clone().negate();
const SIDES = [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y]];
function frameGeo(C) {
  const g = K.merge([...SIDES.map((b) => wall(b, HW, HW, HH, WIN, 4)), wall([Y, X, neg(Z)], HH, HW, HW, [HATCH, HATCH, HATCH], 5), wall([neg(Y), X, Z], HH, HW, HW, [WELL, WELL, WELL], 5)]);
  K.smooth(g); // across the walls too, so the posts read as one rounded piece
  const hi = new THREE.Color(C.frame), lo = new THREE.Color(C.frameLow), inn = new THREE.Color(C.inside);
  return K.tint(g, (x, y, z) => { const deep = Math.max(Math.abs(x), Math.abs(z)) < HW - WALL + 0.004 && y > Y0 + 0.05 && y < Y1 - 0.05, c = deep ? inn : lo.clone().lerp(hi, K.sstep(0.08, 0.6, y)); return [c.r, c.g, c.b]; });
}
// corner bumper: the three outer faces of a rounded cube, its rim tucked under the frame's skin. The lower four are also feet
function bumper(sx, sy, sz) {
  const A = [0.286, 0.295, 0.315, 0.4, 0.45, 0.4995], drop = [0, 0.01, 0, 0, 0, 0], R = 0.12, H = 0.4995, n = 5, sink = [HW - 0.02, sy < 0 ? 0.5 - Y0 - 0.02 : HW - 0.02, HW - 0.02], pos = [], idx = [];
  for (let k = 0; k < 3; k++) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const I = [0, 0, 0]; I[k] = n; I[(k + 1) % 3] = i; I[(k + 2) % 3] = j; const p = I.map((q) => A[q]), c = p.map((q) => Math.min(q, H - R)), d = p.map((q, m) => q - c[m]), l = Math.hypot(...d);
    const low = Math.max(...I.map((q) => drop[q])), rim = I.includes(0);
    let q = l > 1e-6 ? c.map((e, m) => e + d[m] / l * (R - low)) : p; if (rim) q = q.map((e, m) => Math.min(e, sink[m])); pos.push(q[0] * sx, 0.5 + q[1] * sy, q[2] * sz);
  }
  for (let k = 0; k < 3; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = k * 36 + j * 6 + i, b = a + 1, c = a + 6, d = c + 1; if ((i < 2) !== (j < 2)) idx.push(a, b, c, b, d, c); else idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); if (sx * sy * sz < 0) K.flip(g); return K.smooth(g);
}
// clear film: painted once, laid on every window. Milky at the edge, clear in the middle, one toy-shop gleam
let filmTex;
const filmMap = () => (filmTex ??= K.paint(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h); const q = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.64); q.addColorStop(0, 'rgba(170,240,255,0.04)'); q.addColorStop(1, 'rgba(150,232,255,0.42)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const bar = (a, b, k) => { g.fillStyle = `rgba(255,255,255,${k})`; g.beginPath(); g.moveTo(0, a); g.lineTo(a, 0); g.lineTo(b, 0); g.lineTo(0, b); g.fill(); }; bar(44, 66, 0.72); bar(74, 80, 0.6);
}));
// the far side of the box is a deeper blue, so the prize stands out. Always drawn before the near side: a fixed order, nothing to sort
const backMat = () => K.glow('#1f63c4', { opacity: 0.5, side: THREE.BackSide });
const filmMat = (side = THREE.FrontSide) => K.glow('#ffffff', { map: filmMap(), transparent: true, depthWrite: false, side });
function sideFilm() { // four flat panes, edges buried in the frame. Only outward faces are drawn, so there is never more than one layer
  return K.merge([0, 1, 2, 3].map((i) => { const g = new THREE.PlaneGeometry(0.69, 0.62); return K.place(g, { p: [Math.sin(i * Math.PI / 2) * 0.425, CY, Math.cos(i * Math.PI / 2) * 0.425], r: [0, i * Math.PI / 2, 0] }); }));
}

// ---------- stand-in prizes (the game puts its real pickups on `stage`)
// a plump cushion shape from an outline: swells from the edge to the middle, front and back
function puff(pts, depth, sub = 2) {
  const o = new THREE.CatmullRomCurve3(pts.map((q) => V3(q[0], q[1], 0)), true, 'centripetal').getPoints(pts.length * sub); o.pop();
  const S = [[0.02, -1], [0.45, -0.86], [0.8, -0.55], [1, 0], [0.8, 0.55], [0.45, 0.86], [0.02, 1]];
  return K.skinGrid(o.length, S.length - 1, (u, v) => { const [k, z] = S[Math.round(v * (S.length - 1))], q = o[Math.round(u * o.length) % o.length]; return V3(q.x * k, q.y * k, z * depth / 2); }, { capA: true, capB: true });
}
const PRIZES = {
  star: () => [puff([...Array(10)].map((_, i) => { const a = i / 10 * K.TAU, r = i % 2 ? 0.15 : 0.265; return [Math.sin(a) * r, Math.cos(a) * r]; }), 0.2), '#ffc91f'],
  heart: () => [puff([[0, -0.25], [0.15, -0.12], [0.245, 0.04], [0.21, 0.18], [0.1, 0.21], [0, 0.13], [-0.1, 0.21], [-0.21, 0.18], [-0.245, 0.04], [-0.15, -0.12]], 0.22), '#ff3f63'],
  gem: () => [K.crease(K.lathe([[0, -0.24], [0.21, 0.06], [0.13, 0.19], [0, 0.19]], { seg: 6, smoothing: 1 }), 20), '#8a5bff'],
};
const PRIZE_Y = 0.35; // above the stage

export function build(o = {}) {
  const C = o.used ? LOOK.used : LOOK.full, M = new K.Model('mystery_box'), fin = o.used ? 'matte' : 'satin';
  const body = M.joint('body'); const paint = K.mat('#ffffff', { finish: fin });
  M.add(frameGeo(C), paint, body);
  const caps = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) caps.push(bumper(x, y, z));
  M.add(K.gradY(K.merge(caps), 0, 0.9, C.capLow, C.cap), paint, body);
  // the push button in the underside: collar fixed, dome slides up when bonked
  M.add(K.lathe([[WELL + 0.035, Y0 + 0.012], [WELL + 0.03, Y0 - 0.014], [WELL - 0.02, Y0 - 0.016], [WELL - 0.03, Y0 + 0.018]].reverse(), { seg: 20, smoothing: 1 }), K.mat(C.trim, { finish: fin }), body);
  const btn = M.joint('button', body, [0, o.used ? 0.06 : 0, 0]), r = WELL - 0.034;
  const dome = K.lathe([[0, 0.002], [r * 0.4, 0.005], [r * 0.62, 0.012], [r * 0.86, 0.032], [r, 0.075], [r, 0.152], [WELL - 0.004, 0.156]], { seg: 20, smoothing: 1 });
  M.add(dome, K.mat(C.button, { finish: o.used ? 'matte' : 'gloss', ...(o.used ? {} : { glow: 0.35 }) }), btn);
  M.add(K.lathe([[r * 0.42, 0.0005], [r * 0.62, 0.0075]], { seg: 20, smoothing: 1 }), K.mat(C.trim, { finish: fin }), btn);
  // inside floor: the little turntable the prize floats over
  M.add(K.lathe([[WELL + 0.02, Y0 + WALL - 0.005], [WELL - 0.01, Y0 + WALL + 0.025], [0, Y0 + WALL + 0.035]], { seg: 20, smoothing: 1 }), K.mat(C.floor, { finish: fin }), body);
  // round hatch, hinged at the back
  const lid = M.joint('lid', body, [0, 0.965, -HATCH - 0.045]), lz = HATCH + 0.045, R1 = HATCH + 0.035;
  M.add(K.lathe([[HATCH - 0.075, 0.945], [R1 - 0.03, 0.945], [R1, 0.965], [R1 - 0.006, 0.988], [R1 - 0.028, 0.9995], [HATCH - 0.05, 0.9995], [HATCH - 0.075, 0.985], [HATCH - 0.075, 0.945]], { seg: 20, smoothing: 1 }), K.mat(C.cap, { finish: fin }), lid, { p: [0, -0.965, lz] });
  M.add(K.place(K.lathe([[0, -0.085], [0.026, -0.085], [0.031, -0.075], [0.031, 0.075], [0.026, 0.085], [0, 0.085]], { seg: 8, smoothing: 1 }), { r: [0, 0, Math.PI / 2] }), K.mat(C.trim, { finish: fin }), lid);
  if (o.used) M.add(K.lathe([[HATCH - 0.07, 0.978], [0, 0.984]], { seg: 20, smoothing: 1 }), K.mat(C.frame, { finish: 'matte', side: THREE.DoubleSide }), lid, { p: [0, -0.965, lz] });
  else {
    M.add(K.place(new THREE.CircleGeometry(HATCH - 0.07, 20), { r: [-Math.PI / 2, 0, 0] }), filmMat(THREE.DoubleSide), lid, { p: [0, 0.012, lz], order: 2, name: 'lidFilm' });
    M.add(sideFilm(), backMat(), body, { order: 1, name: 'filmFar' });
    M.add(sideFilm(), filmMat(), body, { order: 2, name: 'film' });
  }
  const stage = M.joint('stage', body, [0, 0.2, 0]);
  if (!o.used) { const ph = M.joint('placeholder', stage, [0, PRIZE_Y, 0]); (o.changing ? ['star', 'heart', 'gem'] : ['star']).forEach((k, i) => { const [g, c] = PRIZES[k](); M.add(g, K.mat(c, { finish: 'gloss', glow: 0.36 }), ph, { receive: false, name: 'prize' + i }).visible = !i; }); }
  M.used = !!o.used; return M.bake();
}

const HIT = 2.2; // seconds in one loop of `hit`
export function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), ph = J.placeholder;
  if (M.used) { if (anim === 'hit') { const u = (t % 1.2) / 0.25; if (u < 1) J.body.position.y = Math.sin(u * Math.PI) * 0.07; } return; }
  const list = ph.children, beat = 0.6, i = Math.floor(t / (anim === 'hit' ? HIT : beat)) % list.length, u = (t / beat) % 1;
  list.forEach((m, k) => { m.visible = k === i; });
  if (anim !== 'hit') {
    if (list.length > 1) { const k = K.ease(Math.min(1, u / 0.22)); ph.scale.setScalar(0.25 + 0.75 * k + 0.12 * Math.sin(k * Math.PI)); }
    J.stage.rotation.y = t * 2.5; ph.position.y = PRIZE_Y + K.wave(t, 0.5) * 0.018;
    const n = (t % 2.4) / 0.5; if (n < 1) J.button.position.y = Math.sin(n * Math.PI) ** 2 * 0.022; // the button winks now and then
    return;
  }
  const h = t % HIT, hopT = K.clamp(h / 0.34, 0, 1), up = Math.sin(hopT * Math.PI);
  J.body.position.y = up * 0.3; const s = h < 0.34 ? up * 0.1 - 0.16 * Math.exp(-(((h - 0.03) / 0.035) ** 2)) : -0.13 * K.jelly(h - 0.34, 3.4, 7);
  J.body.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6);
  J.button.position.y = 0.062 * (1 - K.sstep(0.18, 0.6, h));
  const open = K.sstep(0.04, 0.16, h) * (1 - K.sstep(1.75, 1.95, h)); J.lid.rotation.x = -open * (1.95 + 0.18 * K.jelly(h - 0.16, 3, 5));
  const f = K.clamp((h - 0.06) / 0.5, 0, 1), out = 1 - (1 - f) ** 3, gone = K.sstep(1.45, 1.65, h), back = K.sstep(1.95, 2.15, h);
  J.stage.rotation.y = h * 2.5 + out * 6; J.stage.position.y = 0.2 + (gone < 1 ? out * 1.05 : 0); ph.scale.setScalar(Math.max(0.001, gone < 1 ? (1 + 0.4 * K.sstep(0.6, 1, out)) * (1 - gone) : back));
  J.stage.rotation.y *= gone < 1 ? 1 : 0;
}

const HANG = 3; // a row at bonking height: full, changing, used
function buildRow() {
  const g = new THREE.Group(); [{}, { changing: true }, { used: true }].forEach((o, i) => { const b = build(o); b.position.set(i - 1, HANG, 0); g.add(b); });
  const pip = makePip(); pip.pose(1, 'stand', 10); g.add(pip.root); g.userData.pip = pip; return g;
}
function animateRow(g, t, o) { g.children.slice(0, 3).forEach((b) => animate(b, t, o)); g.userData.pip.pose(t, 'stand', o.dt); }
function buildUnder(o) { const g = new THREE.Group(), b = build(o); b.rotation.x = -1.15; b.position.y = 0.5; g.add(b); return g; }

export default {
  id: 'mystery_box', label: 'Surprise box', family: 'Items', old: 'mystery_box',
  blurb: 'A toy display box with clear windows, bumper corners and a prize turning inside. The big red button underneath peeks out below the frame to say "bonk me here", and the prize pops out of a round hatch on top.',
  build, animate, anims: ['idle', 'hit'],
  variants: [{ label: 'Full', opts: {} }, { label: 'Prize changing', opts: { changing: true } }, { label: 'Used', opts: { used: true } }],
  views: [{ label: 'On its own' }, { label: 'Hanging in a row, Pip below', build: buildRow, animate: animateRow, hitbox: [-1, 0, 1].map((x) => ({ type: 'box', size: [1, 1, 1], pos: [x, HANG, 0] })) }, { label: 'Underside', build: buildUnder, animate: (g, t, o) => animate(g.children[0], t, o), hitbox: [], ground: 'none' }],
  notes: 'Same origin and 1 m size as before. Nodes the game looks up: `body` (hop and squash; on use the game empties it and puts the spent look in, so take that from build({ used: true })), `stage` (turns, holds the prizes at 0.55 scale; hide it when used), `placeholder` (hidden once real prizes are in). Raise the game prizes to about y 0.2 on `stage` so they sit mid-window. New: `button` (slide up 0.06 when hit), `lid` (rotation.x to about -1.95, pivot at the back). Windows are `filmFar` (inner faces, renderOrder 1) and `film` / `lidFilm` (outer faces, renderOrder 2), no depth write, so nothing needs sorting. The spent box has a solid hatch and open windows.',
  hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, 0, 0], note: 'solid: Pip stands on it, and bonks the button from below' }],
};
