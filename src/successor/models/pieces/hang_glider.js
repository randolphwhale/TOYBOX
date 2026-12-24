// Hang Glider: a puffy orange wing on an A-shaped bar. One closed wing with a fat round front edge, one yellow chevron, one bar.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, sstep, clamp, mix, THREE } = K;
const ORANGE = '#ff8a24', YELLOW = '#ffd02e', DARK = '#3a3947';
const BAR = -1.92, BZ = -0.34, HALF = 2.6, GRIP = 0.4; // the bar's height and place under the wing, half the span, where each hand holds

// ---------- the wing. s: -1 tip .. 1 tip, c: 0 front edge .. 1 back edge
const CT = [0, 0.035, 0.12, 0.36, 0.68, 0.85, 1], CB = [0.99, 0.6, 0.2, 0.04], SPAN = 16;
function wingAt(s, c, top) {
  const a = Math.abs(s), end = Math.sqrt(Math.max(0, 1 - Math.pow(a, 5))), lead = 1.62 - 1.9 * (Math.hypot(a, 0.16) - 0.16), back = -0.72 - 0.24 * a * a, m = mix(lead, back, 0.62), k = mix(0.3, 1, end);
  const zl = m + (lead - m) * k, zb = m + (back - m) * k, ch = zl - zb;
  const puff = 0.15 * ch * Math.sin(Math.PI * Math.pow(c, 0.75)) + 0.26 * Math.sin(Math.PI * Math.min(1, a * 1.02)) * sstep(-0.1, 0.5, c), thick = (top ? 1 : -1) * mix(0.085, 0.035, c) * Math.sqrt(Math.min(1, c * 14)) * mix(0.55, 1, end);
  return V3(s * HALF, puff + thick + 0.16 * a * a, zl - c * ch);
}
function wingGeo() {
  const P = [...CT.map((c) => [c, true]), ...CB.map((c) => [c, false])], n = P.length;
  const g = K.skinGrid(n, SPAN, (u, v) => { const [c, top] = P[Math.round(u * n) % n], q = v * 2 - 1; return wingAt(q * (1.28 - 0.28 * q * q), c, top); }, { capA: true, capB: true });
  K.tint(g, (x, y, z, nx, ny) => { const k = ny < 0 ? 0 : sstep(0.05, 0.42, y); return [1, mix(0.84, 1.12, k), mix(0.6, 1.4, k)]; }); // a little deeper at the rim, lighter where it swells
  // the chevron is one strip of the wing's own triangles, so it is crisp, can't flicker and costs nothing
  const i = g.index.array, body = [], band = []; for (let k = 0; k < i.length; k += 3) { const j = Math.floor(k / 6), u = j % n; (j < n * SPAN && u === 3 ? band : body).push(i[k], i[k + 1], i[k + 2]); }
  return [body, band].map((l) => { const q = g.clone(); q.setIndex(l); return K.weld(q); });
}
const bend = (x) => { const w = sstep(0.45, 2.4, Math.abs(x)); return { wing: 1 - w, [x < 0 ? 'tipL' : 'tipR']: w }; };
let geo = null;
const shapes = () => (geo ||= { wing: wingGeo(), bar: K.tube([[-0.3, 0.35, 0.1], [-0.65, -0.95, -0.1], [-0.86, BAR + 0.15, BZ + 0.02], [-0.74, BAR, BZ], [-0.35, BAR, BZ], [0.35, BAR, BZ], [0.74, BAR, BZ], [0.86, BAR + 0.15, BZ + 0.02], [0.65, -0.95, -0.1], [0.3, 0.35, 0.1]].map((q) => V3(...q)), 0.062, 0.062, { seg: 6, rings: 16, up: V3(0, 0, 1) }) });

function build() {
  const S = shapes(), M = new K.Model('hang_glider'), J = ['wing', 'tipL', 'tipR'];
  M.joint('craft'); M.joint('wing', 'craft'); M.each((s, k) => M.joint('tip' + k, 'wing', [s * 0.45, 0, 0]));
  M.skin(S.wing[0].clone(), K.mat(ORANGE, { finish: 'cloth' }), J, { weight: bend, name: 'sail', receive: false }); M.skin(S.wing[1].clone(), K.mat(YELLOW, { finish: 'cloth' }), J, { weight: bend, name: 'chevron', receive: false });
  M.skin(S.bar.clone(), K.mat(DARK, { finish: 'satin' }), ['craft', 'wing'], { weight: (x, y) => { const w = sstep(-0.5, 0.25, y); return { craft: 1 - w, wing: w }; }, name: 'bar' }); // its top stays inside the wing when the wing squashes
  M.each((s, k) => M.socket('grip' + k, 'craft', [s * GRIP, BAR, BZ]));
  const out = M.bake(); pose(M, 0, 'idle', false); return out;
}

// ---------- resting: nose and bar on the grass, like a tent. Low points at a tilt, for keeping both on the ground
const barLow = (a) => 0.066 - (BAR * Math.cos(a) - BZ * Math.sin(a)), noseLow = (a) => 0.05 + 1.55 * Math.sin(a);
const PITCH = (() => { let a = 0.2, b = 1.2; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; noseLow(m) < barLow(m) ? (a = m) : (b = m); } return a; })(), LIFT = barLow(PITCH), BACK = -0.2;
export const FLY_Y = 2.65;
const LOOP = 2.8;
function pose(M, t, anim, fly) {
  const J = M.rest(), c = J.craft, s = Math.sin; let up = 0, roll = 0, puff = 1, bank = 0;
  if (fly) {
    c.position.set(0, FLY_Y + s(t * 2.2) * 0.05, 0); c.rotation.x = -0.05 + s(t * 2.2 - 0.6) * 0.03; up = 0.05 + s(t * 2.2 - 0.9) * 0.04; puff = 1 + s(t * 2.2) * 0.05;
    const side = anim === 'bankLeft' ? -1 : anim === 'bankRight' ? 1 : 0, u = t % LOOP;
    if (side) { // a small lean the wrong way, over it goes, a wobble, then level with a little overshoot
      bank = side * (-0.1 * Math.sin(Math.PI * clamp(u / 0.3, 0, 1)) + 0.55 * sstep(0.2, 0.75, u) * (1 - sstep(1.9, 2.4, u)) + (u > 0.75 && u < 1.9 ? 0.05 * K.jelly(u - 0.75, 2, 3) : 0) - (u > 2.4 ? 0.07 * Math.sin(Math.PI * (u - 2.4) / 0.4) : 0));
      roll = -side * 0.16 * (sstep(0.15, 0.4, u) - sstep(0.5, 0.95, u)) + side * 0.12 * (sstep(1.85, 2.1, u) - sstep(2.2, 2.6, u)); c.rotation.x -= 0.1 * Math.abs(bank); up += 0.1 * Math.abs(bank);
    } else if (anim === 'glide') bank = 0.05 * s(t * 1.1);
    else if (anim === 'dive') { c.rotation.x = 0.38 + s(t * 5) * 0.012; up = -0.03 + s(t * 19) * 0.008; puff = 0.8; }
    else if (anim === 'flare') { const d = -0.12 * Math.sin(Math.PI * clamp(u / 0.3, 0, 1)), f = sstep(0.2, 0.6, u) * (1 - sstep(2.1, 2.6, u)); c.rotation.x += -d * 0.8 - 0.46 * f; c.position.y += 0.16 * f; up += 0.16 * sstep(0.25, 0.7, u) * (1 - sstep(2, 2.4, u)) + (u > 0.6 ? 0.06 * K.jelly(u - 0.6, 2.2, 3) : 0); puff = 1 + 0.4 * f; }
    c.rotation.z = bank;
  } else { c.position.z = BACK; c.rotation.x = PITCH; up = 0.02 * s(t * 1.6); puff = 1 + 0.06 * s(t * 1.6 + 0.6); }
  if (anim === 'bounced') { const u = t % 1.6, q = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.6, 3.4); puff -= 0.6 * q; up += 0.4 * (u < 0.05 ? 0 : K.jelly(u - 0.05, 2.6, 3)) + 0.16 * q; if (fly) c.position.y -= 0.16 * q; else c.rotation.x -= 0.05 * Math.max(0, q); }
  J.wing.scale.y = puff; J.tipL.rotation.z = -up + roll; J.tipR.rotation.z = up + roll;
  if (!fly) c.position.y = Math.max(barLow(c.rotation.x), noseLow(c.rotation.x));
  return bank;
}

// ---------- flown by Lad. He hangs inside the craft joint, so his hands stay on the bar whatever the glider does
function buildFlown() {
  const root = build(), M = root.userData.model, lad = makeLad(); M.J.craft.add(lad.root); root.userData.lad = lad; root.traverse((o) => { if (o.name === 'sail' || o.name === 'chevron') o.castShadow = false; }); animateFlown(root, 0, { dt: 10 }); return root;
}
function animateFlown(root, t, { anim = 'glide', dt = 1 / 60 } = {}) {
  const M = root.userData.model, lad = root.userData.lad, P = lad.joints, D = lad.D, bank = pose(M, t, anim, true), c = M.J.craft, late = Math.sin(t * 2.2 - 1.2), dive = anim === 'dive', tilt = c.rotation.x + 0.05;
  lad.pose(t, 'glide', dt); lad.rig.tails.forEach((b, i) => b.forEach((n, j) => { n.rotation.x = (j ? 0.06 : 0.22) + Math.sin(t * 9 - j * 1.1 + i) * 0.1; })); // the scarf streams along his back
  const lean = (dive ? 1.2 : 1.05) + late * 0.04 - Math.max(0, -tilt) * 0.9, sway = -bank * 0.7; lad.root.position.set(0, 0, 0); lad.root.rotation.set(lean, 0, 0);
  P.head.rotation.x = -lean * 0.8 + (dive ? 0.1 : 0); P.head.rotation.z = -bank * 0.15; for (const k of 'LR') P['leg' + k].rotation.z += sway;
  // straight arms: put his shoulders exactly one arm's length from the hand holds
  root.updateMatrixWorld(true); const at = (o) => c.worldToLocal(o.getWorldPosition(V3(0, 0, 0))), sL = at(P.armL), sR = at(P.armR), arm = (D.a1 + D.a2 + 0.099) * 1.25, dx = GRIP - (sR.x - sL.x) / 2, len = Math.sqrt(Math.max(0.01, arm * arm - dx * dx)), ang = dive ? -0.5 : -0.55;
  lad.root.position.set(-(sL.x + sR.x) / 2, BAR - Math.sin(ang) * len - (sL.y + sR.y) / 2, BZ - Math.cos(ang) * len - (sL.z + sR.z) / 2); root.updateMatrixWorld(true);
  for (const k of 'LR') lad.reach(k, M.J['grip' + k].getWorldPosition(V3(0, 0, 0)));
}

const hit = (a, y, z) => { // boxes that follow the tilted wing
  const at = (x, v, w) => [x, y + v * Math.cos(a) - w * Math.sin(a), z + v * Math.sin(a) + w * Math.cos(a)];
  return [{ type: 'box', size: [2.2, 0.46, 1.7], pos: at(0, 0, 0.1), rot: [a, 0, 0], bouncy: true, note: 'middle of the wing' }, { type: 'box', size: [0.9, 0.26, 0.75], pos: at(0, -0.06, 1.2), rot: [a, 0, 0], bouncy: true, note: 'nose' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.45, 0.38, 1.05], pos: at(s * 1.8, 0.1, -0.35), rot: [a, 0, 0], bouncy: true, note: 'wing tip' })), { type: 'box', size: [1.85, 1.75, 0.16], pos: at(0, BAR - 0.06, BZ), rot: [a, 0, 0], note: 'bar' }];
};
export default {
  id: 'hang_glider', label: 'Hang Glider', family: 'Vehicles', old: 'hang_glider',
  blurb: 'A soft, puffy orange wing with one yellow chevron and one sturdy bar to hold. It keeps the old glider\'s colours and loses all the ribs, ribbons and patterns.',
  build, animate: (g, t, { anim = 'idle' } = {}) => pose(g.userData.model, t, anim, !['idle', 'bounced'].includes(anim)), anims: ['idle', 'glide', 'bankLeft', 'bankRight', 'dive', 'flare', 'bounced'], hitbox: hit(PITCH, LIFT, BACK),
  views: [{ label: 'Waiting on the ground', anims: ['idle', 'bounced'] }, { label: 'Flown by Lad', build: buildFlown, animate: animateFlown, anims: ['glide', 'bankLeft', 'bankRight', 'dive', 'flare', 'bounced'], ground: 'none', hitbox: hit(-0.05, FLY_Y, 0) }],
  bounce: 'The puffy wing squashes flat, springs back up and both tips flap.',
  notes: 'Joints: craft (height, pitch, bank), wing (scale.y is how full it is), tipL and tipR (bend). Sockets gripL and gripR are where the hands go; put Lad inside craft and his hands stay on. Front is +Z: a right turn is craft.rotation.z above 0.',
};
