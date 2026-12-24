// Townsfolk rig: one skeleton and one set of movements for every person (bakers, trainers, guards, drivers). It holds no shapes:
// each character models their own body on these joints, so nobody looks like a recoloured copy, but they all move well.
//   const M = new K.Model('baker'); const F = folkRig(M, { hip: 0.5, chest: 0.62, ... }); M.add(geo, mat, 'head', ...)
//   animate(g, t, { anim }) { folkPose(g.userData.model, t, anim); /* then your own extras: hat wobble, prop, blink */ }
// Joints: hips > spine > head;  spine > armL > foreL > handL (and R);  hips > legL > shinL > footL (and R). L is -X. Arms rest straight
// down: a limb hangs along -Y from its joint. For seamless sleeves and legs use M.skin with those joints.
import { TAU, clamp, mix, sstep, jelly } from './kit.js';
// metres. A grown-up is about 1.75 to 2.0 tall without a hat (Lad is 1.85 to the top of his hat); a child about 1.4
export const FOLK = { hip: 0.5, neck: 1.04, shX: 0.27, shY: 0.93, upper: 0.17, fore: 0.16, hipX: 0.13, thigh: 0.19, ankle: 0.12, armOut: 0.32, lean: 0 };
export function folkRig(M, dims = {}) {
  const D = { ...FOLK, ...dims }; M.D = D; M.joint('hips', null, [0, D.hip, 0]); M.joint('spine', 'hips', [0, 0.02, 0]); M.joint('head', 'spine', [0, D.neck - D.hip - 0.02, 0]);
  M.each((s, k) => { M.joint('arm' + k, 'spine', [s * D.shX, D.shY - D.hip - 0.02, 0]); M.joint('fore' + k, 'arm' + k, [0, -D.upper, 0]); M.joint('hand' + k, 'fore' + k, [0, -D.fore, 0]); M.joint('leg' + k, 'hips', [s * D.hipX, 0, 0]); M.joint('shin' + k, 'leg' + k, [0, -D.thigh, 0]); M.joint('foot' + k, 'shin' + k, [0, -(D.hip - D.thigh - D.ankle), 0]); });
  return D;
}
export const FOLK_ANIMS = ['idle', 'walk', 'talk', 'wave', 'cheer', 'bounced'];
// anims: idle walk run talk wave cheer sit drive bounced (Lad lands on their head) alert. hold: 'L' | 'R' keeps that hand forward (a prop)
export function folkPose(M, t, anim = 'idle', { hold = null, holdX = -0.75, speed = 1 } = {}) {
  const J = M.rest(), D = M.D, s = Math.sin, br = s(t * 2.2), S = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z); let hipY = 0;
  const arm = (k, x, out, elbow, y = 0) => { const q = k === 'L' ? -1 : 1; S('arm' + k, x, y, q * out); S('fore' + k, elbow, 0, 0); }, leg = (k, x, knee, foot = 0, out = 0) => { S('leg' + k, x, 0, (k === 'L' ? -1 : 1) * out); S('shin' + k, knee); S('foot' + k, foot, (k === 'L' ? -1 : 1) * 0.16); };
  S('spine', D.lean + br * 0.015); S('head', -D.lean - 0.01 + br * 0.02, s(t * 0.7) * 0.18, s(t * 0.9) * 0.03); arm('L', 0.04 + br * 0.03, D.armOut + br * 0.02, -0.3); arm('R', 0.04 - br * 0.03, D.armOut - br * 0.02, -0.3); leg('L', 0, 0.02); leg('R', 0, 0.02); hipY = br * 0.006;
  if (anim === 'walk' || anim === 'run' || anim === 'alert') {
    const R = anim === 'run', w = t * (R ? 12 : 8) * speed, a = s(w), c = Math.cos(w), st = R ? 0.95 : 0.6; hipY = Math.abs(c) * (R ? 0.07 : 0.035); S('hips', R ? 0.12 : 0.04, -a * 0.12, c * 0.035); S('spine', D.lean + (R ? 0.12 : 0.03), a * 0.22, 0); S('head', -D.lean - (R ? 0.18 : 0.04), -a * 0.1, 0);
    for (const [k, q] of [['L', a], ['R', -a]]) { const lift = Math.max(0, k === 'L' ? c : -c); leg(k, -q * st - 0.06, 0.15 + lift * (R ? 1.1 : 0.7) + Math.max(0, -q) * 0.25, q * 0.2 + Math.max(0, -q) * 0.3); arm(k, q * (R ? 0.9 : 0.55), D.armOut * 0.7 + 0.08, R ? -1.3 : -0.45 + q * 0.2); }
  } else if (anim === 'talk') { const b = s(t * 7.5) * (0.5 + 0.5 * s(t * 1.9)); S('head', -0.03 + Math.abs(b) * 0.07, s(t * 1.3) * 0.16, b * 0.05); arm('R', -0.75 + b * 0.25, 0.35, -1.1 + s(t * 5) * 0.2); arm('L', -0.2 - b * 0.1, 0.35, -0.7); }
  else if (anim === 'wave') { arm('R', -0.2, 2.45 + s(t * 9) * 0.12, 0); J.foreR.rotation.z = 0.3 + s(t * 9) * 0.4; S('head', -0.04, 0.05, 0.1); S('spine', D.lean, 0, -0.05); hipY = Math.abs(s(t * 4.5)) * 0.015; }
  else if (anim === 'cheer') { const u = (t * 1.6) % 1, h = u < 0.25 ? 0 : 4 * ((u - 0.25) / 0.75) * (1 - (u - 0.25) / 0.75), cr = u < 0.25 ? s(u / 0.25 * Math.PI) : 0; M.root.position.y = h * 0.28; hipY = -cr * 0.06; for (const k of ['L', 'R']) { arm(k, -0.15, 2.4 + s(t * 14) * 0.12, -0.15); leg(k, h ? 0.15 : -cr * 0.6, h ? 0.4 : cr * 1.1, h ? 0.3 : -cr * 0.5, 0.06); } S('head', -0.16); }
  else if (anim === 'sit' || anim === 'drive') { for (const k of ['L', 'R']) { leg(k, -1.45, anim === 'drive' ? 0.45 : 1.35, 0, 0.1); if (anim === 'drive') arm(k, -1.2 + s(t * 1.7) * (k === 'L' ? 0.12 : -0.12), 0.12, -0.35); else arm(k, -0.35, 0.18, -0.5); } }
  else if (anim === 'bounced') { const u = t % 1.6, q = jelly(u, 3.2, 3.6), k = clamp(q, -0.6, 1); hipY = -Math.max(0, k) * 0.13; S('spine', D.lean + k * 0.18); S('head', k * 0.16, 0, s(u * 20) * 0.08 * Math.exp(-u * 3)); J.head.scale.set(1 + k * 0.1, 1 - k * 0.2, 1 + k * 0.1); J.spine.scale.set(1 + k * 0.05, 1 - k * 0.09, 1 + k * 0.05); for (const n of ['L', 'R']) { arm(n, 0, mix(D.armOut, 1.4, Math.max(0, k)), -0.3); leg(n, -Math.max(0, k) * 0.7, Math.max(0, k) * 1.4, -Math.max(0, k) * 0.7, Math.max(0, k) * 0.2); } }
  if (anim !== 'cheer') M.root.position.y = 0; if (hold && !['cheer', 'wave'].includes(anim)) { J['arm' + hold].rotation.set(holdX, 0, (hold === 'L' ? -1 : 1) * 0.14); J['fore' + hold].rotation.set(-0.7, 0, 0); }
  J.hips.position.y += hipY; return J;
}
// 1 while the eyes should be shut
export const blink = (t, ph = 0) => ((t + ph) % 3.9) < 0.12;
