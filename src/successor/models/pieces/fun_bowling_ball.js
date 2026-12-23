// Bowling ball: a heavy boiled sweet. Deep cherry glass with fat orange and amber swirls that wind out from both poles, one cream
// belt round the middle, and three finger holes that really go in.
// The belt is a great circle through the roll axis (local X), so it tumbles end over end and the roll is easy to read.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep } = K;
export const R = 0.3;
const BELT = 0.088; // half width of the belt, radians
const C = { deep: '#8a0626', red: '#d81f36', orange: '#ff7420', amber: '#ffc136', cream: '#fff0cf', hole: '#4d0a1c' };

// ---------- the picture: a disc that holds half the ball (both halves share it, turned), plus flat colours in two corners
const DISC = 0.485, SW = { cream: [0.045, 0.955], hole: [0.955, 0.955] };
let TEX = null;
const texture = () => TEX ??= K.paint(128, 128, (g, w, h) => {
  const im = g.createImageData(w, h), rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), P = Object.fromEntries(Object.entries(C).map(([k, c]) => [k, rgb(c)]));
  const lerp = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w - 0.5, v = 0.5 - (y + 0.5) / h, r = Math.hypot(u, v) / DISC, a = Math.atan2(v, u); let c;
    if (r > 1.06) c = u < 0 ? P.cream : P.hole;
    else {
      // three arms, wound tighter near the eye, with a slow lean so that they are not all alike
      const q = a * 3 - 5.4 * Math.pow(r, 0.8) + 0.55 * Math.sin(a + r * 3) + 0.35 * Math.sin(a * 2 - r * 4 + 1), s = 0.5 + 0.5 * Math.sin(q), s2 = 0.5 + 0.5 * Math.sin(q + 0.55);
      c = lerp(P.deep, P.red, sstep(0.08, 0.5, s)); c = lerp(c, P.orange, sstep(0.66, 0.76, s)); c = lerp(c, P.amber, sstep(0.93, 0.975, s2) * sstep(0.12, 0.3, r));
    }
    const i = (y * w + x) * 4; im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
});

// ---------- the shape. Points on a sphere joined by their convex hull, with exact rings for the belt and the three holes
function hull(P) {
  const F = [], A = V3(), B = V3(), add = (a, b, c) => { A.copy(P[b]).sub(P[a]); B.copy(P[c]).sub(P[a]); const n = A.clone().cross(B).normalize(); F.push({ v: [a, b, c], n, d: n.dot(P[a]) }); };
  const far = (f) => { let k = -1, m = -1; P.forEach((p, i) => { const d = f(p); if (d > m) { m = d; k = i; } }); return k; };
  const a = 0, b = far((p) => p.distanceTo(P[a])), c = far((p) => Math.min(p.distanceTo(P[a]), p.distanceTo(P[b]))), n = P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a])).normalize(), d = far((p) => Math.abs(p.clone().sub(P[a]).dot(n)));
  const t = [a, b, c, d]; for (const [i, j, k, o] of [[0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 3, 1], [1, 2, 3, 0]]) { add(t[i], t[j], t[k]); const f = F.at(-1); if (P[t[o]].dot(f.n) > f.d) { F.pop(); add(t[i], t[k], t[j]); } }
  P.forEach((p, i) => {
    if (t.includes(i)) return; const E = new Map(); let any = false;
    for (let q = F.length - 1; q >= 0; q--) { const f = F[q]; if (p.dot(f.n) > f.d + 1e-9) { any = true; F.splice(q, 1); for (let e = 0; e < 3; e++) { const x = f.v[e], y = f.v[(e + 1) % 3], r = y + '_' + x; if (E.has(r)) E.delete(r); else E.set(x + '_' + y, [x, y]); } } }
    if (any) for (const [x, y] of E.values()) add(x, y, i);
  });
  return F.map((f) => f.v);
}
const HOLE = { lip: 0.06, crest: 0.049, bore: 0.037, seg: 12 }, HOLES = [[-0.072, 0.047], [0.072, 0.047], [0, -0.086]]; // metres from the pole
const uvAt = (d) => { const s = d.z >= 0 ? 1 : -1, t = Math.acos(clamp(Math.abs(d.z), 0, 1)), r = Math.sin(t / 2) / Math.SQRT1_2 * DISC, l = Math.hypot(d.x, d.y) || 1; return [0.5 + d.x / l * r * s, 0.5 + d.y / l * r * s]; };
let GEO = null;
function geometry() {
  if (GEO) return GEO; const P = [], kind = [];
  const put = (p, k) => { P.push(p.normalize()); kind.push(k); }, N = 28;
  for (const s of [1, -1]) for (let i = 0; i < N; i++) { const a = (i + (s > 0 ? 0 : 0.5)) / N * TAU; put(V3(Math.cos(a) * Math.cos(BELT), Math.sin(a) * Math.cos(BELT), s * Math.sin(BELT)), 'belt'); }
  const H = HOLES.map(([x, y]) => { const n = V3(x, y, Math.sqrt(R * R - x * x - y * y)).normalize(), u = V3(0, 1, 0).cross(n).normalize(), v = n.clone().cross(u); return { n, at: (r, h, i) => { const a = i / HOLE.seg * TAU; return n.clone().multiplyScalar(h).addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r); } }; });
  const flat = Math.sqrt(R * R - HOLE.lip ** 2);
  H.forEach((h) => { put(h.n.clone(), 'mid'); for (let i = 0; i < HOLE.seg; i++) put(h.at(HOLE.lip, flat, i), 'rim'); });
  const M = 204; for (let i = 0; i < M; i++) { const z = 1 - (i + 0.5) / M * 2, a = i * 2.399963, q = Math.sqrt(1 - z * z), p = V3(q * Math.cos(a), q * Math.sin(a), z); if (Math.abs(Math.asin(z)) < BELT + 0.13 || H.some((h) => p.angleTo(h.n) < HOLE.lip / R + 0.11)) continue; put(p, ''); }
  const pos = [], nor = [], uv = [], v3 = (p, n, t) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(t[0], t[1]); };
  for (const f of hull(P)) { if (f.some((i) => kind[i] === 'mid')) continue; const belt = f.every((i) => kind[i] === 'belt'); for (const i of f) v3(P[i].clone().multiplyScalar(R), P[i], belt ? SW.cream : uvAt(P[i])); }
  const shell = new K.THREE.BufferGeometry(), F = (a, s) => new K.THREE.Float32BufferAttribute(a, s); shell.setAttribute('position', F(pos, 3)); shell.setAttribute('normal', F(nor, 3)); shell.setAttribute('uv', F(uv, 2));
  // each hole: a rounded cream lip standing a few millimetres proud, then a dark bore with a floor
  const L = [K.weld(shell)];
  for (const h of H) {
    const strip = (rows, sw, cap) => { const g = K.skinGrid(HOLE.seg, rows.length - 1, (u, v) => { const [r, y] = rows[Math.round(v * (rows.length - 1))]; return h.at(r, y, Math.round(u * HOLE.seg)); }, { capB: cap }), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, ...sw); return g; };
    const out = (g, test) => { const p = g.attributes.position, n = g.attributes.normal, i = 0; const a = V3().fromBufferAttribute(p, i), b = V3().fromBufferAttribute(n, i); if (test(a, b) < 0) { K.flip(g); for (let k = 0; k < n.count * 3; k++) n.array[k] *= -1; } return g; };
    const axis = (a) => a.clone().sub(h.n.clone().multiplyScalar(a.dot(h.n)));
    L.push(out(strip([[HOLE.lip, flat], [HOLE.crest, R - 0.0005], [HOLE.bore, R - 0.009]], SW.cream, false), (a, b) => b.dot(h.n)));
    L.push(out(strip([[HOLE.bore, R - 0.009], [HOLE.bore * 0.86, R - 0.06]], SW.hole, true), (a, b) => -axis(a).dot(b)));
  }
  // the pole (and the holes) look up and forward; a small lean keeps the belt off the level
  return GEO = K.place(K.merge(L), { r: [-0.62, 0.3, 0.14] });
}
const material = () => MAT ??= K.mat('#ffffff', { finish: 'gloss', map: texture(), spec: 0.75, sharp: 90, env: 0.1, rim: 0.05 }); let MAT = null;
// put the bowling ball on a joint, centred on it
export const addBowlingBall = (M, at) => M.add(geometry(), material(), at, { name: 'bowlingBall' });

// ---------- 0: on the ground. joints: move (gallery path) > spin (the game turns this)
function build() { const M = new K.Model('bowling_ball'); M.joint('move'); M.joint('spin', 'move', [0, R, 0]); addBowlingBall(M, 'spin'); return M.bake(); }
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'roll') { const path = 0.4, d = 1.5 * t, a = d / path; J.move.position.set(-Math.cos(a) * path, 0, Math.sin(a) * path); J.move.rotation.y = a; J.spin.rotation.x = d / R; return; }
  const k = K.wave(t, 0.28) * 0.09; J.move.position.z = k * R; J.spin.rotation.x = k; // too heavy to do more than settle to and fro
}

// ---------- 1: Pip swings it one-handed. His arm is short and the ball is big, so it swings wide and he leans the other way
function buildSwing() { const M = new K.Model('bowling'); const pip = makePip(); M.joint('pip'); M.J.pip.add(pip.root); M.joint('held'); addBowlingBall(M, 'held'); const r = M.bake(); r.userData.pip = pip; return r; }
const PERIOD = 2.4, aHand = V3(), aArm = V3(), aim = V3(), pole = V3(0, 0, 1).applyEuler(new K.THREE.Euler(-0.62, 0.3, 0.14));
function animateSwing(g, t, { dt = 1 / 60 } = {}) {
  const J = g.userData.model.rest(), pip = g.userData.pip, Q = pip.joints; pip.pose(t, 'stand', dt);
  const u = (t / PERIOD) % 1, s = -Math.cos(u * TAU), w = mix(s, Math.sin(s * Math.PI / 2), 0.35), low = 1 - w * w; // -1 behind him, +1 in front
  const alpha = w > 0 ? w * 1.45 : w * 1.05;
  Q.spine.rotation.set(0.1 + 0.16 * low - 0.1 * Math.max(0, w), -0.3 * w, 0.2 + 0.08 * low); Q.head.rotation.set(-0.1 - 0.12 * low, 0.25 * w, -0.16);
  Q.armL.rotation.set(0.5 * w, 0, -1.25 - 0.15 * low); Q.foreL.rotation.set(-0.3, 0, 0);
  Q.legL.rotation.x = -0.34; Q.footL.rotation.x = 0.3; Q.legR.rotation.x = 0.3; Q.footR.rotation.x = -0.32; pip.root.position.y = -0.02; // one foot forward
  g.updateWorldMatrix(true, true); Q.armR.getWorldPosition(aArm);
  aim.set(0.74, -0.62 * Math.cos(alpha), 0.95 * Math.sin(alpha)).normalize(); const world = aim.clone().transformDirection(g.matrixWorld); pip.reach('R', aArm.clone().addScaledVector(world, 1));
  g.worldToLocal(pip.J.handR.getWorldPosition(aHand)); J.held.position.copy(aHand).addScaledVector(aim, R + 0.062); // the mitten (0.135 thick) is pressed onto the ball
  J.held.quaternion.setFromUnitVectors(pole, aim.clone().negate()); // finger holes under the fingers
}

export default {
  id: 'fun_bowling_ball', label: 'Bowling ball', family: 'Fun',
  blurb: 'A heavy, glossy ball like a boiled sweet: cherry red with fat orange and amber swirls. The finger holes really go in, and a cream belt shows how fast it is rolling.',
  build, animate, anims: ['idle', 'roll'],
  hitbox: [{ type: 'sphere', size: [R], pos: [0, R, 0], note: 'solid, heavy; roll, kick, carry' }],
  views: [
    { label: 'On the ground', build, animate, anims: ['idle', 'roll'] },
    { label: 'Bowling', build: buildSwing, animate: animateSwing, anims: ['swing'], hitbox: [] },
  ],
  notes: 'Node `spin` (y 0.3, the centre) is the one props.js turns while it rolls (getObjectByName("spin")). `move` is only for the gallery. The mitten sits 0.36 m from the ball centre when held.',
};
