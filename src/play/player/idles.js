// What Lad and Lass do when nobody moves them. LadAnim.idle() calls idles() each frame; `A` is the LadAnim, whose vocabulary
// (stand, foot, arm, hand) these are written in. At first they simply stand; the little habits come later and with long pauses (w).
//   lad     the earnest hero: looks around, straightens the beanie, bounces on his toes, stands proud with his fists on his hips
//   lass    playful: hands behind her back, rocking; she tidies her hair, swishes her skirt, rises on her toes, and now and then
//           hops round to the camera, waves and winks (w)
//   doze    left alone for long with more than one heart: both nod off on their feet, catch themselves twice, then sleep (w)
//   tired   one heart left: panting; after a while Lad bends over with his hands on his kneecaps to catch his breath (w).
//           Lass pants too, a hand on her chest and one on her hip
import * as THREE from 'three';
const V3 = THREE.Vector3, TAU = Math.PI * 2, SG = [-1, 1];
const sat = (x) => Math.min(1, Math.max(0, x)), lerp = (a, b, k) => a + (b - a) * k, smooth = (x) => { x = sat(x); return x * x * (3 - 2 * x); };
const swell = (u, a = 0.2, b = a) => smooth(u / a) * smooth((1 - u) / b); // in, stay, out
const _d = new V3(), _p = new V3(), _o = new V3(), _k = new V3();

export const SETTLE = 4, FIRST = 10, EVERY = 14, HELLO = 5.2; // seconds: of plain standing, before the first little habit, from one to the next, and how long the wave takes
export const DOZE = FIRST + 4 * EVERY; // left alone this long they doze off: after one round of the four habits
export const BEND = 4; // seconds of panting before Lad bends over
export const weary = (m, p) => {
  if (p.hearts === undefined) return false; // a copy without health of its own
  // Compare in displayed units. One hit can cost several hearts or skip past the last ten points.
  const g = m.ctx?.game, hit = g?.healthKind?.hit ?? 1;
  const left = g?.health ?? g?.hearts ?? p.hearts, max = g?.maxHealth ?? g?.maxHearts ?? 3;
  return left > 0 && left <= hit && max > hit;
};

// ---- which of them it is now
export function idles(A, p, T, dt) {
  const m = A.m, cam = m.ctx?.camera, yaw = cam?.yaw ?? 0, pitch = cam?.pitch ?? 0, busy = m.ctx?.paused || A.punch || m.swingA;
  const looked = Math.abs(yaw - (A.camYaw ?? yaw)) + Math.abs(pitch - (A.camPitch ?? pitch)) > 1e-3; A.camYaw = yaw; A.camPitch = pitch; // whoever turns the camera is still there
  if (busy) A.idleT = 0;
  A.aloneT = busy || looked || A.idleT <= dt ? 0 : A.aloneT + dt;
  if (weary(m, p)) { A.dozeK = 0; return tired(A, p, T); }
  const habit = habitAt(A.idleT), off = sleepy(m, p) && A.aloneT >= DOZE && (A.dozeK > 0 || habit.c > HELLO || habit.c < 0.1);
  if (!off && A.dozeK > 0) A.idleT = Math.min(A.idleT, SETTLE); // woken: he stands for a while before the next habit
  A.dozeT = off ? (A.dozeT || 0) + dt : 0; A.dozeK = off ? Math.min(1, (A.dozeK || 0) + dt / 1.2) : Math.max(0, (A.dozeK || 0) - dt / 0.25);
  const now = A.dozeK > 0 ? { n: -1, c: Infinity } : habit; if (m.who === 'lass') lass(A, p, T, now); else lad(A, T, now);
  if (A.dozeK > 0) doze(A, T, smooth(A.dozeK));
}
const sleepy = (m, p) => p.hearts !== undefined && (m.ctx?.game?.hearts ?? p.hearts) > 1; // a copy of him without hearts of its own (a picture in a menu) stays awake
const habitAt = (t) => { const q = t - FIRST; return q < 0 ? { n: -1, c: Infinity } : { n: Math.floor(q / EVERY) % 4, c: q % EVERY }; }; // n: which one, c: seconds since it began

// ---- nodding off, on top of the standing pose
const NODS = [[0, 4.2, 0.6], [5.6, 10.6, 0.85]], ASLEEP = 12.2; // head sinks from, until he starts awake, how far; then he sleeps
function doze(A, T, k) {
  const m = A.m, s = A.dozeT, slow = Math.sin(m.time * 1.5), lean = Math.sin(m.time * 0.55); let d = 0, up = 0;
  for (const [a, b, far] of NODS) { if (s >= a && s < b) d = far * smooth((s - a) / (b - a)) ** 1.5; else if (s >= b && s < b + 1.3) { const u = (s - b) / 1.3; d = far * (1 - smooth(u * 7)); up = smooth(u * 7) * smooth((1 - u) * 2.5); } }
  if (s >= ASLEEP) d = smooth((s - ASLEEP) / 3);
  const out = s >= ASLEEP + 1.5; if (s > 0 && (out || d > 0.35)) m._sleep = true; // eyes shut, slow breaths
  m.mien = up > 0.3 ? null : 'sleepy';
  const mix = (key, to) => { T[key] = lerp(T[key], to, k); };
  mix('headX', (m.who === 'lass' ? 0.36 : 0.46) * d + (out ? 0.035 * slow : 0) - 0.14 * up); mix('headZ', 0.13 * d); mix('headY', 0.3 * up * Math.sin(s * 9)); 
  mix('torsoX', 0.03 + 0.17 * d - 0.05 * up); mix('torsoY', 0); mix('torsoZ', lean * 0.035 * d); mix('bodyX', lean * 0.022 * d); mix('bodyZ', -0.03 * d);
  mix('bodyY', -0.015 - 0.045 * d + (out ? 0.008 * slow : 0) + 0.02 * up); mix('mouth', out && slow > 0 ? 1 : 0); mix('hatS', 0);
  A.stand(m.who === 'lass' ? 0.13 : 0.165, 0, 0, { knee: 0.35 }); A.arms(-0.16 * d - 0.25 * up, 0.17 + 0.2 * up, 0.25 + 0.2 * up, 0.12);
}

// ---- one heart left
export function tired(A, p, T) {
  const m = A.m, s = A.idleT, lass = m.who === 'lass', free = !m.held && !m.carryMode, k = lass || !free ? 0 : smooth((s - BEND) / 0.8);
  const f = lerp(1.75, 1.3, sat(s / 14)), ph = (A.pant = (A.pant || 0) + A.dt * f * TAU), in_ = 0.5 + 0.5 * Math.sin(ph), puff = Math.sin(ph - 0.7); // quick breaths that slowly get longer
  T.bodyX = Math.sin(m.time * 0.8) * 0.01; T.mouth = puff < 0.1 ? 1 : 0.2; m.mien = 'tired';
  // Keep Lass's knees under her hips as she exhales and shifts her weight.
  // Her boots stay planted and the same stance works in every outfit.
  A.stand(lerp(0.17, 0.215, k), lerp(0, -0.03, k), lerp(0.02, -0.03, k), { knee: lass ? -0.2 : lerp(0.35, 0.6, k), yaw: lerp(0.12, 0.28, k) });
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

// ---- Lad
function lad(A, T, { n, c }) {
  const m = A.m, t = m.time, br = Math.sin(t * 2.6), sway = Math.sin(t * 0.9), on = smooth((A.idleT - SETTLE) / 2);
  A.stand(0.165); T.bodyY = -0.018 + 0.012 * br; T.bodyX = sway * 0.018; T.torsoZ = -sway * 0.025; T.torsoX = 0.03;
  T.headY = Math.sin(t * 0.7) * 0.25 * (Math.sin(t * 0.23) > 0.3 ? 1 : 0.2) * on; T.headX = 0.03 * br; T.headZ = sway * 0.03;
  A.arms(0.02 - 0.03 * br, 0.2 + 0.025 * br, 0.42, 0.15);
  if (m.held || m.carryMode) return;
  if (n === 3) { if (c < PROUD) proud(A, T, c / PROUD); return; }
  const u = c / 2.4; if (u >= 1) return; const k = swell(u);
  if (n === 0) { T.headY = lerp(T.headY, Math.sin(u * TAU) * 0.75, k); T.torsoY = Math.sin(u * TAU) * 0.225 * k; T.headX = -0.08 * k; } // looks around
  else if (n === 1) { // tugs the beanie snug, first on his right, then on his left: his arms are short, so his head leans into the hand
    const w = Math.sin(u * TAU) * k; T.headZ = 0.2 * w; T.headX = 0.16 * k; T.hatS = -0.07 * Math.abs(w); T.torsoZ = 0.05 * w;
    for (const j of [0, 1]) { const to = -SG[j] * w; A.hand(j, 0.59 + 0.06 * to, 1.3 - 0.03 * sat(to) - 0.12 * sat(-to), 0.2, { k, tag: 'hat', dir: _d.set(-SG[j] * 0.15, 1, 0), palm: _p.set(-SG[j], 0, 0), pole: _o.set(SG[j], -0.4, 0.1) }); }
  }
  else { const h = Math.abs(Math.sin(u * TAU * 2)) * k; A.stand(0.165, 0, 0, { pitch: 0.5 * h }); T.bodyY += 0.07 * h; A.arms(-0.25 * k, 0.2 + 0.25 * h, 0.6); T.mouth = 0.25 * k; } // bounces on his toes
}
// the hero he means to be: fists on his hips, chest out, chin up, and one firm nod
const PROUD = 3.6;
function proud(A, T, u) {
  const k = swell(u, 0.14), nod = Math.sin(Math.PI * sat((u - 0.5) / 0.16)), puff = smooth((u - 0.1) / 0.2) * k;
  A.stand(lerp(0.165, 0.21, k), 0, 0, { yaw: lerp(0.12, 0.3, k) }); T.torsoX = lerp(0.03, -0.13, puff); T.bodyY += 0.018 * puff; T.torsoZ *= 1 - k; T.bodyX *= 1 - k;
  T.fistL = T.fistR = 0.1 * k; T.headX = -0.13 * puff + 0.3 * nod * k; T.headY = lerp(T.headY, 0.12, k); T.headZ *= 1 - k; T.capeX = 0.22 + 0.25 * puff; if (k > 0.5) A.m.mien = 'smile';
  for (const j of [0, 1]) A.hand(j, 0.43, 0.6, 0.09, { k, tag: 'hip', dir: _d.set(-SG[j] * 0.75, -0.45, 0.35), palm: _p.set(-SG[j] * 0.4, -0.2, -1), pole: _o.set(SG[j], 0.25, -0.35) }); // elbows wide, so that it shows from behind too
}

// ---- Lass
// Her hands never jump from one place to another: each travels on one curve from behind her back (v 0), out past her hip and hanging
// at her side (v 1), up to what she reaches for (v 2), and back the same way.
const BACK = { at: new V3(0.06, 0.55, -0.27), dir: new V3(-0.8, -0.5, -0.2), palm: new V3(0, 0, 1), pole: new V3(1, 0, -0.6) }, HIPS = { at: new V3(0.31, 0.5, 0.05), dir: new V3(-0.35, -0.75, 0.5), palm: new V3(-1, 0, 0), pole: new V3(1, 0, -0.5) };
const SIDE = { at: new V3(0.45, 0.47, 0), dir: new V3(0.15, -1, 0.05), palm: new V3(-1, 0, 0.1), pole: new V3(1, 0, -0.6) }, GOAL = { at: new V3(), dir: new V3(), palm: new V3(), pole: new V3() }; // x is outward
const goal = (x, y, z, dir, palm, pole) => { GOAL.at.set(x, y, z); GOAL.dir.set(...dir); GOAL.palm.set(...palm); GOAL.pole.set(...pole); return GOAL; };
function travel(A, j, v, to = null) {
  const from = A.m.backObj ? HIPS : BACK, k = smooth(Math.abs(v - 1) / 0.3); if (k <= 0) return; // at her side the arm just hangs
  const g = SG[j], a = v < 1 ? from : SIDE, b = v < 1 ? SIDE : to, u = v < 1 ? v : v - 1, h = (e) => { const p0 = from.at[e], p1 = SIDE.at[e], p2 = to ? to.at[e] : p1, mid = (p2 - p0) / 2, m0 = v < 1 ? p1 - p0 : mid, m1 = v < 1 ? mid : p2 - p1, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a.at[e] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b.at[e] + (u3 - u2) * m1; };
  const w = smooth(u), aim = (o, q) => { o.lerpVectors(a[q], b[q], w); o.x *= g; return o; }, round = v < 1 && from === BACK ? Math.sin(Math.PI * u) : 0; // round her hip, not through it
  A.hand(j, h('x') + 0.07 * round, h('y'), h('z') - 0.07 * round, { k, tag: 'lass', dir: aim(_d, 'dir').normalize(), palm: aim(_p, 'palm').normalize(), pole: aim(_o, 'pole') });
}
const there = (s, len, a, b = a) => smooth(s / a) * smooth((len - s) / b); // 0 to 1 and back, in seconds
const HAIR = 3.4, SWISH = 3.2, TOES = 2;
function lass(A, p, T, { n, c }) {
  const m = A.m, t = m.time, br = Math.sin(t * 2.6), free = !m.held && !m.carryMode, rest = smooth((A.idleT - SETTLE) / 0.9) * (1 - smooth((A.dozeK || 0) * 1.4)), sway = Math.sin(t * 1.35) * lerp(0.35, 1, rest);
  // standing: after a moment her hands go together behind her back; her weight goes gently from one foot to the other
  A.foot(0, 0.12, 0.0, { yaw: 0.02, pitch: 0.22 * sat(sway) * rest }); A.foot(1, 0.12, 0.0, { yaw: 0.02, pitch: 0.22 * sat(-sway) * rest });
  T.bodyY = -0.012 + 0.01 * br; T.bodyX = sway * 0.035; T.torsoZ = -sway * 0.05; T.torsoY = sway * 0.08; T.torsoX = -0.02; T.headZ = sway * 0.07; T.headY = Math.sin(t * 0.67) * 0.18 * rest; T.headX = -0.02 + 0.02 * br;
  A.arms(0.02, 0.2, 0.3, 0.12); if (!free) return;
  const v = [1 - rest, 1 - rest]; let to = null;
  if (n === 0 && c < HAIR) { v[0] = 2 * there(c, HAIR, 0.9); to = hair(A, T, c); }
  else if (n === 1 && c < SWISH) { v[0] = v[1] = there(c, SWISH, 0.5); swish(A, T, sat((c - 0.4) / (SWISH - 0.8))); }
  else if (n === 2 && c < HELLO) { v[0] = 2 * there(c - TURN * 0.6, HELLO - TURN * 1.2, 0.7, 0.8); to = hello(A, p, T, c); }
  else if (n === 3 && c < TOES) { const u = c / TOES, k = swell(u), h = Math.abs(Math.sin(u * TAU * 1.5)) * k; A.stand(0.12, 0, 0, { pitch: 0.55 * h, yaw: 0.02 }); T.bodyY += 0.075 * h; T.bodyX *= 1 - k; T.headZ = Math.sin(u * TAU * 1.5) * 0.14 * k; m.mien = k > 0.3 ? 'smile' : null; } // up on her toes and down
  for (const j of [0, 1]) travel(A, j, v[j], j ? null : to);
}
// she smooths her hair down on one side, with her head leaning into the hand
function hair(A, T, c) {
  const k = there(c, HAIR, 0.9), w = smooth((c - 1) / 1.1); T.headZ = lerp(T.headZ, 0.16, k); T.headY = lerp(T.headY, 0.22, k); T.torsoZ = lerp(T.torsoZ, 0.05, k);
  if (k > 0.6) A.m.mien = 'smile'; return goal(lerp(0.6, 0.63, w), lerp(1.2, 0.98, w), lerp(0.22, 0.2, w), [-0.25, 0.9, -0.3], [-1, 0, -0.2], [1, -0.6, 0.2]);
}
// her skirt swings as she turns her hips one way and the other, arms a little out
function swish(A, T, u) {
  const k = swell(u, 0.15), a = Math.sin(u * TAU * 2) * k; T.torsoY = lerp(T.torsoY, 0, k) + a * 0.5; T.headY = -a * 0.25; T.torsoZ *= 1 - k; T.bodyX = a * 0.03; A.arms(lerp(0.02, -0.05, k), 0.2 + 0.45 * k, 0.32, 0.1);
  A.foot(0, 0.12, 0, { yaw: 0.02 - a * 0.25, pitch: 0.35 * sat(a) }); A.foot(1, 0.12, 0, { yaw: 0.02 + a * 0.25, pitch: 0.35 * sat(-a) }); if (k > 0.5) A.m.mien = 'smile';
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
  const u = sat((s - TURN) / (HELLO - TURN * 2)), k = swell(u, 0.12), w = Math.sin((s - TURN) * 11) * swell(u, 0.2), wink = u > 0.5 && u < 0.72;
  T.torsoZ = lerp(T.torsoZ, -0.07, k); T.headZ = lerp(T.headZ, wink ? 0.2 : 0.07, k); T.bodyX = lerp(T.bodyX, 0.03, k); if (u > 0 && u < 1) A.foot(0, 0.13, -0.02, { yaw: 0.02, pitch: 0.4 * k });
  if (k > 0.2) m.mien = wink ? 'wink' : 'smile';
  return goal(0.56 + 0.07 * w, 1.17 - 0.02 * Math.abs(w), 0.16, [0.25 + 0.45 * w, 1, 0.05], [0, 0, 1], [1, -0.7, 0]);
}
