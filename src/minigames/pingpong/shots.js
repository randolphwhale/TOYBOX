// fx_pingpong: stroke -> shot. Everything here is in the HITTER's frame (hitter at z < 0 hitting toward +z, hitter's right = -x).
// A stroke is what the hand did: {kind?, aim -1..1 (+ = hitter's right), spin -1..1 (- chop / push .. + topspin brush),
// power 0..1, side -1..1 (side spin), smash, drop}. The shot is solved with the real ball physics (physics.solveShot) to land
// where the stroke points, then perturbed by the execution error: timing / sweet-spot quality, risk (power, smash, wide aim),
// pressure of the incoming ball (pace), and spin you did not answer (incoming topspin flies up / long off a flat bat,
// incoming backspin drops into the net), so reading the spin and choosing the right stroke matters.
import { TABLE, BALL, solveShot, clearsNet, setSpin, topspinOf } from './physics.js';

export const KINDS = ['drive', 'loop', 'smash', 'push', 'chop', 'block', 'drop', 'lob'];
// how much of the incoming spin each stroke answers (0 = all of it shows up as error)
const ABSORB_TOP = { drive: 0.45, loop: 0.85, smash: 0.7, push: 0.3, chop: 0.8, block: 0.6, drop: 0.15, lob: 0.7 };
const ABSORB_BACK = { drive: 0.25, loop: 0.8, smash: 0.35, push: 0.9, chop: 0.6, block: 0.05, drop: 0.65, lob: 0.6 };

export function strokeKind(s) {
  if (s.kind) return s.kind;
  if (s.smash) return 'smash';
  if (s.drop) return 'drop';
  if (s.spin <= -0.35) return 'push';
  if (s.spin >= 0.45) return 'loop';
  if (s.power < 0.15 && Math.abs(s.spin) < 0.3) return 'block';
  return 'drive';
}
// the shot the stroke asks for (target on the far half, horizontal launch speed, spin)
export function intendedShot(s, inc) {
  const k = strokeKind(s), p = clamp(s.power ?? 0.5, 0, 1), sp = clamp(s.spin ?? 0, -1, 1), aim = clamp(s.aim ?? 0, -1, 1);
  const incSpeed = inc ? Math.hypot(inc.v.x, inc.v.y, inc.v.z) : 6, topIn = inc ? topspinOf(inc) : 0;
  let tz, vh, top, side = clamp(s.side ?? 0, -1, 1) * 60;
  switch (k) {
    case 'smash': tz = 0.95; vh = 16.5 + 3.5 * p; top = 50; break;
    case 'loop': tz = 0.62 + 0.42 * p; vh = 7 + 7 * p; top = 120 + 120 * Math.max(0, sp) * (0.5 + 0.5 * p); break;
    case 'push': tz = 0.5 + 0.5 * p; vh = 3.6 + 3.2 * p; top = -(80 + 90 * Math.abs(Math.min(0, sp))); break;
    case 'chop': tz = 0.85 + 0.2 * p; vh = 5 + 2.5 * p; top = -(150 + 60 * Math.abs(Math.min(0, sp))); break; // deep, heavy backspin from far back
    case 'block': tz = 0.85; vh = clamp(0.42 * incSpeed + 2.5, 4, 11); top = Math.max(0, topIn) * 0.3 + 20; break;
    case 'drop': tz = 0.3; vh = 2.4; top = -50; break;
    case 'lob': tz = 1.1; vh = 4.5; top = 90; break;
    default: tz = 0.58 + 0.45 * p; vh = 6 + 8 * p; top = 30 + 70 * Math.max(0, sp) - 40 * Math.max(0, -sp);
  }
  const tx = -aim * (TABLE.halfW - 0.13);
  return { kind: k, tx, tz, vh, top, side, risk: (k === 'smash' ? 0.7 : 0) + p * p * 0.7 + Math.abs(aim) * 0.25 + (k === 'drop' ? 0.35 : 0) };
}
// quality 0..1 -> base angle error (rad, 1 sigma)
export const sigmaOf = (q) => 0.008 + 0.075 * Math.pow(1 - clamp(q, 0, 1), 1.2);

// execute: set ball b's velocity / spin for a stroke from contact point (the ball's current position) in the hitter frame.
// o: {quality 0..1, errMul (skill), rng () -> [0,1), pressure?}. Returns {kind, sol, pitchOff, sigma, intended}.
export function executeShot(b, stroke, o = {}) {
  const rng = o.rng || Math.random, gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += rng(); return (u - 2) / 0.5774; }; // ~N(0,1)
  const inc = { v: { ...b.v }, w: { ...b.w } };
  const topIn = topspinOf(inc), sideIn = b.w.y, incSpeed = Math.hypot(b.v.x, b.v.y, b.v.z);
  const I = intendedShot(stroke, inc);
  const from = b.p;
  let vh = I.vh, sol = null;
  for (let i = 0; i < 6; i++) { sol = solveShot(from, I.tx, I.tz, vh, I.top, I.side); if (clearsNet(sol, 0.015)) break; vh *= 0.86; }
  // errors
  const q = clamp(o.quality ?? 0.8, 0, 1), pressure = clamp((incSpeed - 5) / 14, 0, 1) * 0.6;
  const sigma = sigmaOf(q) * (1 + I.risk) * (1 + pressure) * (o.errMul ?? 1);
  const absorb = topIn >= 0 ? ABSORB_TOP[I.kind] : ABSORB_BACK[I.kind];
  const pitchOff = 0.06 * clamp(topIn / 120, -2.2, 2.2) * (1 - absorb) * (o.spinBlind ? 1.4 : 1);
  const yawOff = 0.05 * clamp(sideIn / 80, -2, 2) * (1 - absorb * 0.6);
  const dp = pitchOff + gauss() * sigma, dy = yawOff + gauss() * sigma * 0.75, ds = 1 + gauss() * sigma * 0.35;
  const v = sol.v, h = Math.hypot(v.x, v.z), sp = Math.hypot(h, v.y);
  let el = Math.atan2(v.y, h) + dp, az = Math.atan2(v.x, v.z) + dy; const S = sp * ds;
  b.v.x = Math.sin(az) * Math.cos(el) * S; b.v.z = Math.cos(az) * Math.cos(el) * S; b.v.y = Math.sin(el) * S;
  setSpin(b, I.top * (0.9 + 0.2 * rng()), I.side);
  b._netT = 0;
  return { kind: I.kind, sol, pitchOff, sigma, intended: I, topIn, incSpeed };
}

// ------------------------------------------------------------------ serve
// serve from the hitter's end: first bounce on the own half at z1, then land on the far half near tz2.
// kind: 'long' | 'short' | 'fast'; spin: -1..1; aim -1..1; side -1..1.
import { makeBall, copyBall, simulate } from './physics.js';
const _sb = makeBall();
export function serveShot(b, s, o = {}) {
  const rng = o.rng || Math.random, gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += rng(); return (u - 2) / 0.5774; };
  const kind = s.kind || (s.smash ? 'fast' : s.drop ? 'short' : 'long');
  let z1 = kind === 'short' ? -0.5 : kind === 'fast' ? -1.1 : -0.9; const tz2 = kind === 'short' ? 0.4 : kind === 'fast' ? 1.18 : 1.02;
  const aim = clamp(s.aim ?? 0, -1, 1), tx2 = -aim * 0.5; let x1 = 0;
  const spin = clamp(s.spin ?? 0, -1, 1), top = kind === 'fast' ? 40 + 80 * Math.max(0, spin) : spin * 160, side = clamp(s.side ?? 0, -1, 1) * 90;
  // landing of the second bounce for a launch speed: 'own' = too slow (bounced twice on the server's half), 'net' / 'long' = too
  // fast (too flat to clear the net after the bounce, or off the far end), else the z on the far half
  const landOf = (vh) => {
    const sol = solveShot(b.p, x1, z1, vh, top, side);
    const t = copyBall(b, _sb); t.v.x = sol.v.x; t.v.y = sol.v.y; t.v.z = sol.v.z; setSpin(t, top, side); t._netT = 0;
    let land = null, n = 0, res = 'long';
    simulate(t, { maxT: 2.5, stopAt: (ev, ball) => {
      if (ev.type === 'table') { n++; if (n === 1) return false; if (ev.side < 0) { res = 'own'; return true; } land = { x: ball.p.x, z: ball.p.z }; res = 'in'; return true; }
      if (ev.type === 'net') { res = 'net'; return true; }
      res = n >= 1 ? 'long' : 'own'; return true;
    } });
    return { sol, land, res };
  };
  // the first bounce moves back toward the server until a serve through it is possible (a low contact cannot bounce short)
  let best = null, lo = 1.2, hi = 11;
  for (let tries = 0; tries < 5 && !best; tries++, z1 = Math.max(-1.3, z1 - 0.2)) {
    x1 = b.p.x + (tx2 - b.p.x) * ((z1 - b.p.z) / (tz2 - b.p.z));
    lo = 1.2; hi = kind === 'fast' ? 16 : 11; let bestE = Infinity;
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2, r = landOf(m);
      if (r.res === 'own' || (r.res === 'in' && r.land.z < tz2)) lo = m; else hi = m;
      if (r.res === 'in') { const e = Math.abs(r.land.z - tz2); if (e < bestE) { bestE = e; best = { vh: m, ...r }; } }
    }
  }
  const r = best || landOf((lo + hi) / 2);
  const q = clamp(o.quality ?? 0.8, 0, 1), sigma = sigmaOf(q) * (0.55 + (kind === 'fast' ? 0.5 : 0) + Math.abs(aim) * 0.2) * (o.errMul ?? 1);
  const v = r.sol.v, hh = Math.hypot(v.x, v.z), sp = Math.hypot(hh, v.y);
  const el = Math.atan2(v.y, hh) + gauss() * sigma * 0.7, az = Math.atan2(v.x, v.z) + gauss() * sigma * 0.6, S = sp * (1 + gauss() * sigma * 0.6);
  b.v.x = Math.sin(az) * Math.cos(el) * S; b.v.z = Math.cos(az) * Math.cos(el) * S; b.v.y = Math.sin(el) * S;
  setSpin(b, top, side); b._netT = 0;
  return { kind, sigma, top };
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export { clamp };
void BALL;
