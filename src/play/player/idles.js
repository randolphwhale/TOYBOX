// What Lad and Lass do when nobody moves them. LadAnim.idle() picks one of these each frame; `A` is the LadAnim, whose vocabulary
// (stand, foot, arm, hand) they are written in. Lad's own idle, the earnest hero looking around, is in ladanim.js.
//   lass    playful: hands behind her back, rocking; she tidies her hair, swishes her skirt, and now and then hops round to the
//           camera, waves and winks (w)
//   tired   one heart left: panting; after a while Lad bends over with his hands on his kneecaps to catch his breath (w).
//           Lass pants too, a hand on her chest and one on her hip
import * as THREE from 'three';
const V3 = THREE.Vector3, TAU = Math.PI * 2, SG = [-1, 1];
const sat = (x) => Math.min(1, Math.max(0, x)), lerp = (a, b, k) => a + (b - a) * k, smooth = (x) => { x = sat(x); return x * x * (3 - 2 * x); };
const swell = (u, a = 0.2, b = a) => smooth(u / a) * smooth((1 - u) / b); // in, stay, out
const _d = new V3(), _p = new V3(), _o = new V3(), _k = new V3();

export const FIRST = 5, EVERY = 6, HELLO = 4.6; // seconds: before the first little habit, from one to the next, and how long the wave takes
export const BEND = 4; // seconds of panting before Lad bends over
export const weary = (m, p) => { if (p.hearts === undefined) return false; const g = m.ctx?.game, h = g?.hearts ?? p.hearts, max = g?.maxHearts ?? 3; return h === 1 && max > 1; }; // someone who only ever has one heart is not tired, and neither is a copy of him without hearts of its own

// ---- one heart left
export function tired(A, p, T) {
  const m = A.m, s = A.idleT, lass = m.who === 'lass', free = !m.held && !m.carryMode, k = lass || !free ? 0 : smooth((s - BEND) / 0.8);
  const f = lerp(1.75, 1.3, sat(s / 14)), ph = (A.pant = (A.pant || 0) + A.dt * f * TAU), in_ = 0.5 + 0.5 * Math.sin(ph), puff = Math.sin(ph - 0.7); // quick breaths that slowly get longer
  T.bodyX = Math.sin(m.time * 0.8) * 0.01; T.mouth = puff < 0.1 ? 1 : 0.2; m.mien = 'tired';
  A.stand(lerp(0.17, 0.215, k), lerp(0, -0.03, k), lerp(0.02, -0.03, k), { knee: lerp(0.35, 0.6, k), yaw: lerp(0.12, 0.28, k) });
  // on his feet: shoulders heaving, arms hanging
  T.bodyY = lerp(-0.045 + 0.022 * in_, -0.105 + 0.014 * in_, k); T.torsoX = lerp(0.2 - 0.09 * in_, 0.63 - 0.08 * in_, k); T.torsoZ = Math.sin(m.time * 0.8) * 0.02; T.bodyZ = lerp(-0.02, -0.11, k);
  T.headX = lerp(0.14 - 0.16 * in_, -0.36 - 0.1 * in_, k); T.capeX = 0.1;
  A.arms(-0.2 + 0.08 * in_, 0.1 + 0.08 * in_, 0.25, 0.1);
  if (k > 0) { // hands on his kneecaps, elbows out; every so often he looks up, then lets his head hang again
    const u = ((s - BEND) % 7) / 7, up = smooth((u - 0.55) * 8) * smooth((0.9 - u) * 8); T.headX += (0.14 - 0.3 * up) * k;
    for (const j of [0, 1]) { knee(A, j, _k); const g = SG[j]; A.hand(j, g * _k.x, _k.y, _k.z, { k, tag: 'knee', dir: _d.set(-g * 0.35, -0.75, 0.55), palm: _p.set(-g * 0.1, -0.6, -0.8), pole: _o.set(g, 0.1, -0.35) }); }
  } else if (lass && free) {
    A.hand(0, 0.03, 0.72 + 0.01 * in_, 0.33, { tag: 'chest', dir: _d.set(0.9, 0.35, 0.1), palm: _p.set(0, 0, -1), pole: _o.set(-1, -0.6, 0.1) });
    hip(A, 1); T.torsoZ += 0.05; T.headZ = -0.05;
  }
}
// the front of a kneecap in body space, from the leg as it was last drawn
function knee(A, j, out) {
  const L = A.m.limbs.leg[j], n = L.cy.length >> 1; return out.set(0, L.cy[n], L.cz[n] + 0.1).applyQuaternion(A.m.legs[j].quaternion).add(A.hip[j]);
}
const hip = (A, j, k = 1) => A.hand(j, 0.31, 0.5, 0.05, { k, tag: 'hip', dir: _d.set(-SG[j] * 0.35, -0.75, 0.5), palm: _p.set(-SG[j], 0, 0), pole: _o.set(SG[j], 0, -0.5) });
const behind = (A, j, k = 1) => A.hand(j, 0.06, 0.55 + 0.03 * j, -0.27 - 0.03 * j, { k, tag: 'behind', dir: _d.set(-SG[j] * 0.8, -0.5, -0.2), palm: _p.set(0, 0, 1), pole: _o.set(SG[j], 0, -0.6) });

// ---- Lass
export function lass(A, p, T) {
  const m = A.m, t = m.time, br = Math.sin(t * 2.6), free = !m.held && !m.carryMode, sway = Math.sin(t * 1.35);
  // standing: hands together behind her back, her weight going gently from one foot to the other
  A.foot(0, 0.12, 0.0, { yaw: 0.02, pitch: 0.22 * sat(sway) }); A.foot(1, 0.12, 0.0, { yaw: 0.02, pitch: 0.22 * sat(-sway) });
  T.bodyY = -0.012 + 0.01 * br; T.bodyX = sway * 0.035; T.torsoZ = -sway * 0.05; T.torsoY = sway * 0.08; T.torsoX = -0.02; T.headZ = sway * 0.07; T.headY = Math.sin(t * 0.67) * 0.18; T.headX = -0.02 + 0.02 * br;
  A.arms(0.1, 0.25, 0.5, 0.2); if (!free) return;
  const q = A.idleT - FIRST, n = q < 0 ? -1 : Math.floor(q / EVERY) % 4, c = q < 0 ? 0 : q % EVERY;
  let hands = [1, 1];
  if (n === 0 && c < 2.6) hands = hair(A, T, c / 2.6);
  else if (n === 1 && c < 2.2) hands = swish(A, T, c / 2.2);
  else if (n === 2 && c < HELLO) hands = hello(A, p, T, c);
  else if (n === 3 && c < 2) { const u = c / 2, k = swell(u), h = Math.abs(Math.sin(u * TAU * 1.5)) * k; A.stand(0.12, 0, 0, { pitch: 0.55 * h, yaw: 0.02 }); T.bodyY += 0.075 * h; T.bodyX *= 1 - k; T.headZ = Math.sin(u * TAU * 1.5) * 0.14 * k; m.mien = k > 0.3 ? 'smile' : null; } // up on her toes and down
  for (const j of [0, 1]) if (hands[j]) (m.backObj ? hip : behind)(A, j); // something hangs on her back: hands on her hips
}
// she tucks her hair back on one side, with her head leaning into the hand
function hair(A, T, u) {
  const k = swell(u, 0.22), w = smooth((u - 0.3) / 0.4); T.headZ = lerp(T.headZ, 0.16, k); T.headY = lerp(T.headY, 0.22, k); T.torsoZ = lerp(T.torsoZ, 0.05, k);
  A.hand(0, lerp(0.47, 0.52, w), lerp(1.2, 1.04, w), lerp(0.2, 0.0, w), { k, tag: 'hair', dir: _d.set(0.1, 0.9, -0.3), palm: _p.set(1, 0, 0), pole: _o.set(-1, -0.6, 0.2) });
  if (k > 0.6) A.m.mien = 'smile'; return [0, 1];
}
// her skirt swings as she turns her hips one way and the other, arms a little out
function swish(A, T, u) {
  const k = swell(u, 0.15), a = Math.sin(u * TAU * 2) * k; T.torsoY = a * 0.5; T.headY = -a * 0.25; T.torsoZ *= 1 - k; T.bodyX = a * 0.03; A.arms(-0.05, 0.25 + 0.4 * k, 0.35, 0.1);
  A.foot(0, 0.12, 0, { yaw: 0.02 - a * 0.25, pitch: 0.35 * sat(a) }); A.foot(1, 0.12, 0, { yaw: 0.02 + a * 0.25, pitch: 0.35 * sat(-a) }); if (k > 0.5) A.m.mien = 'smile'; return [0, 0];
}
// A hop round to whoever is watching, a big wave, a wink, and a hop back.
const TURN = 0.42, NEAR = 0.6; // closer than NEAR to the camera's direction only her head turns
function hello(A, p, T, s) {
  const m = A.m, cam = m.ctx?.camera?.camera?.position;
  if (s < 0.05 || A.camA == null) { A.camA = 0; A.camUp = 0; if (cam) { m.root.updateWorldMatrix(true, false); _k.copy(cam); m.root.worldToLocal(_k); A.camA = Math.atan2(_k.x, _k.z); A.camUp = Math.atan2(_k.y - 1.3, Math.hypot(_k.x, _k.z)); } }
  const far = Math.abs(A.camA) > NEAR, a = smooth(s / TURN), b = smooth((s - HELLO + TURN) / TURN), on = a * (1 - b), look = Math.max(-0.6, Math.min(0.6, A.camA));
  T.headX = lerp(T.headX, -Math.max(-0.2, Math.min(0.35, A.camUp * 0.6)), on); T.bodyX *= 1 - on; T.torsoY *= 1 - on; T.headY *= 1 - on;
  if (far) {
    m.direct = { spinY: A.camA * on };
    const v = a < 1 ? s / TURN : b > 0 ? (s - HELLO + TURN) / TURN : 0, h = v > 0 && v < 1 ? Math.sin(Math.PI * v) : 0; T.bodyY += 0.13 * h; A.stand(0.12, 0, 0, { y: 0.13 * h, pitch: 0.5 * h, yaw: 0.02, fast: h > 0 });
  } else T.headY = look * on;
  // the wave: elbow out, the mitten swinging from side to side beside her head
  const u = sat((s - TURN) / (HELLO - TURN * 2)), k = swell(u, 0.12), w = Math.sin((s - TURN) * 11) * k, wink = u > 0.5 && u < 0.72;
  T.torsoZ = lerp(T.torsoZ, -0.07, k); T.headZ = lerp(T.headZ, wink ? 0.2 : 0.07, k); T.bodyX = lerp(T.bodyX, 0.03, k); if (u > 0 && u < 1) A.foot(0, 0.13, -0.02, { yaw: 0.02, pitch: 0.4 * k });
  if (k > 0) A.hand(0, 0.56 + 0.07 * w, 1.17 - 0.02 * Math.abs(w), 0.16, { k, tag: 'wave', dir: _d.set(-0.25 - 0.45 * w, 1, 0.05), palm: _p.set(0, 0, 1), pole: _o.set(-1, -0.7, 0) });
  if (k > 0.2) m.mien = wink ? 'wink' : 'smile';
  return [k > 0 ? 0 : 1, 1];
}
