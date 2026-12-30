// Karts have controls of their own (w, 25 December 2026): while he drives a kart with the new driving, this decides what the keys and
// the pad do, and nothing of the foot or vehicle layout leaks in. Play still reads the same fields (Input.js), filled from here.
//   Left button held while going straight on charges a jump, let go it leaps the way he steers.
//   The kart goes by itself (w, 27 December 2026). Hold S: it slows down to a stop and stands there. Tap S twice and hold it the second time:
//   it slows to a stop and then backs up. The mouse steers. Left button drifts, the way he steers. Shaking the mouse in the air is a trick.
//   Right button: item. The middle button is kept for a kart's special ability, which comes later. A look behind · D horn
//   Without the mouse: left and right arrows steer, down arrow is S, Space drifts and tricks. Pad: LT or B is S, left stick, RB LB drift and trick, X item, Y look behind, hold View gets out
//   Before the start of a race: W, the up arrow, the drift button, RT or A, held from the right moment, gives the start boost.
//   On wings: the mouse leans the kart while it moves; still, it flies straight. Pulled back it floats for a moment, pushed forward it dives (the stick
//   and the up and down arrows do the same). S, LT or B folds the wings. On a rail the left button leaps off, the way the mouse leans; a shake is a trick on the spot. On a wall both leap off.
// Not rebindable yet: the kart gets its own page in Controls when it goes into the game (plan step 5).
import { FEEL } from './kartFeel.js';

export const KART_KEYS = { start: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], drift: ['Space'], slide: ['Mouse0'], item: ['Mouse2', 'ShiftLeft'], ability: ['Mouse1'], look: ['KeyA'], horn: ['KeyD'] };
const HOLD_OUT = 0.4, PIXEL = 0.0035, FULL = 0.25, FAR = 1, WING = 1 / 110, NOSE = 30, NOSE_TIME = 1.2, WHEEL = 1 / 260, LEVER = 1 / 180, TILT = 1 / 200, LEAN = 1 / 90, AGAIN = 0.4, SHAKE = 32; // radians a pixel; full steering this far off its line; never asked further round than this
export const drivesKart = (input) => !!input._hero()?.mounted?.kb?.drive;
const dead = (x) => { const m = Math.abs(x); return m < 0.14 ? 0 : Math.sign(x) * Math.min(1, (m - 0.14) / 0.8); };

// The mouse, two ways. Pointing: it turns the line the kart should take, and the kart steers onto it and straightens up by itself, so a
// small movement is a small correction. In a drift it sets how tight the drift is, and that stays as set: not pointed into it, the gentlest. Wheel: it moves a wheel that stays put.
function mouseSteer(was, k, px, keyed, dt, press) {
  const turned = k.turned - (was.turned ?? k.turned), ended = was.drift && !k.driftDir, began = k.driftDir && was.drift !== k.driftDir; was.turned = k.turned; was.drift = k.driftDir;
  if (k.gliding !== was.glided) { was.glided = k.gliding; was.aim = was.wheel = was.wing = was.tilt = was.tip = was.tiltT = 0; } // on wings he starts straight ahead, whatever the hand did on the ramp
  if (keyed || was.of !== k || was.wheelOn !== FEEL.wheel || (ended && !FEEL.wheel)) was.aim = was.wheel = 0;
  was.of = k; was.wheelOn = FEEL.wheel; if (keyed) { k.aim = 0; was.push = 0; return 0; }
  let s; if (k.mode === 'rail' || k.mode === 'wall') { // the kart leans the way the mouse went last, and stays leaning a while: that is where it leaps, or how it climbs
    if (was.leanOn !== k.mode) { was.leanOn = k.mode; was.lean = 0; } was.lean = clamp((was.lean + px * LEAN * FEEL.mouse) * Math.exp(-dt * (k.mode === 'wall' ? 2 : 0.5)), -1, 1); was.aim = was.wheel = 0; if (Math.abs(was.lean) > 0.03) was.leanTo = Math.sign(was.lean); k.aim = was.lean * 0.3; was.push = 0; return was.lean;
  } was.leanOn = '';
  if (k.gliding) { was.wing = clamp((was.wing + px * WING * FEEL.mouse) * Math.exp(-dt * 3), -1, 1); k.aim = was.aim = was.wheel = was.push = 0; return Math.abs(was.wing) < 0.04 ? 0 : was.wing; } // it springs back when the hand stops
  if (FEEL.wheel) { was.wheel = clamp(was.wheel + px * WHEEL * FEEL.mouse, -1, 1); s = Math.abs(was.wheel) < 0.04 ? 0 : was.wheel; k.aim = 0; }
  else if (k.driftDir) {
    was.lever = clamp((began ? (was.aim * k.driftDir) / 0.6 - 0.25 : was.lever) + px * k.driftDir * LEVER * FEEL.mouse, FEEL.driftOut > 0 ? -1 : 0, 1); s = was.lever * k.driftDir; k.aim = s * 0.35; was.aim = 0;
  } else { was.aim = clamp(was.aim + px * PIXEL * FEEL.mouse - turned, -FAR, FAR); s = clamp(was.aim / FULL, -1, 1); k.aim = was.aim; }
  if (k.mode === 'pipe') { was.aim *= Math.exp(-dt * 4); was.held = true; } else if (was.held) { was.held = false; was.aim = 0; } // what he leaned on a rail does not steer him afterwards
  if (press) was.push = 0.5; else was.push = k.driftDir ? 0 : Math.max(0, was.push - dt); // a gentle bend is enough to start a drift with
  return was.push > 0 && Math.abs(s) > 0.06 ? Math.sign(s) * Math.max(0.3, Math.abs(s)) : s;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// The brake: held, it slows the kart to a stand and keeps it there. Pressed again within a moment of letting go, however long the first
// press was, it goes on past the stand and backs up for as long as it is held.
function brakes(was, k, held, dt) {
  was.gap = held ? was.gap ?? 9 : (was.gap ?? 9) + dt; // time since it was let go
  if (held && !was.braking) was.back = was.gap < AGAIN && !k.airborne;
  if (held) was.gap = k.airborne ? 9 : 0; was.braking = held; return held && !was.back && Math.hypot(k.speed, k.lat) < 0.6 ? 'stand' : held;
}
// Shaking: a good deal of movement in a quarter of a second that gets the mouse nowhere
function shaken(was, x, y, path, dt) {
  const fade = Math.exp(-dt / 0.2); was.sx = (was.sx || 0) * fade + x; was.sy = (was.sy || 0) * fade + y; was.sp = (was.sp || 0) * fade + path; was.waste = was.sp - Math.hypot(was.sx, was.sy);
  was.since = (was.since ?? 9) + dt; const now = was.waste > SHAKE && was.since > 0.2; if (now) was.since = 0; return now; // going on shaking asks again and again: begun on the ramp, it still counts in the air
}

export function pollKart(input, dt, pad, others) {
  const on = drivesKart(input);
  if (!on) { if (input.kart) { input.kart = null; input._kartWas = null; } return; }
  const K = input._keys, seq = (codes) => Math.max(0, ...codes.map((c) => K.get(c) || 0)), key = (codes) => codes.some((c) => K.has(c));
  const v = (i) => { const b = pad?.buttons?.[i]; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; }, down = (i) => v(i) > 0.35;
  const l = seq(KART_KEYS.left), r = seq(KART_KEYS.right), live = input.enabled, was = input._kartWas || (input._kartWas = { out: 0, aim: 0, wheel: 0, push: 0, key: 0, keyT: 0, button: 0 });
  const c = { go: 0, brake: 0, steer: 0, start: false, drift: false, trick: false, park: false, item: false, look: false, ability: false, tilt: 0, side: 0, drop: false };
  if (live) {
    const kb = input._hero().mounted.kb, M = input._mouse, px = M.side || 0, up = M.rise || 0, flying = kb.airborne || kb.mode === 'rail' || kb.mode === 'wall' || kb.mode === 'pipe'; was.down = flying ? 0.2 : (was.down || 0) - dt;
    const shook = shaken(was, px, up, M.path ?? Math.hypot(px, up), dt), loose = flying || kb.piped > 0.5, shaking = was.shaking = was.waste > SHAKE * 0.45 && was.waste > 1.2 * Math.hypot(was.sx, was.sy); // a clear movement one way steers at once, also right after a shake
    const brake = brakes(was, kb, key(KART_KEYS.brake) || down(6) || down(1), dt); c.park = brake === 'stand'; c.brake = brake === true ? 1 : 0; c.go = brake ? 0 : 1;
    c.drift = key(KART_KEYS.slide) || key(KART_KEYS.drift) || down(5) || down(4); was.trickT = shook ? 0.1 : (was.trickT || 0) - dt; c.trick = was.trickT > 0 || key(KART_KEYS.drift) || down(5) || down(4);
    c.start = c.drift || key(KART_KEYS.start) || down(7) || down(0); c.item = key(KART_KEYS.item) || down(2); c.look = key(KART_KEYS.look) || down(3); c.ability = key(KART_KEYS.ability); c.horn = key(KART_KEYS.horn);
    const side = l || r ? (r > l ? 1 : -1) : 0, stick = dead(pad?.axes?.[0] || 0); was.keyT = side && side === was.key ? was.keyT + dt : 0; was.key = side; // the last one pressed wins
    const m = mouseSteer(was, kb, loose && shook ? -was.sx : loose && shaking ? 0 : px, !!(side || stick), dt, c.drift && !was.jump);
    if (kb.mode === 'rail' && key(KART_KEYS.slide)) c.side = (side || was.leanTo || 1) * (0.8 + 0.4 * Math.abs(side || was.lean || 0)); // the button always leaps off
    c.steer = side ? side * Math.min(1, 0.3 + (0.7 * was.keyT) / Math.max(0.001, FEEL.keys)) : stick || m;
  }
  // on wings: three heights. A clear pull back floats, a push forward dives, each for a moment; moving back the other way only ends it
  const K0 = input._hero().mounted.kb, stickY = dead(pad?.axes?.[1] || 0), S = live && (key(KART_KEYS.brake) || down(6) || down(1)); if (!K0.gliding) was.tilt = was.tip = was.tiltT = 0; else if (live) {
    const y = input._mouse.rise || 0, on = !was.shaking && Math.abs(y) > Math.abs(input._mouse.side || 0); was.tip = (was.tip || 0) * Math.exp(-dt / 0.2) + (on ? y * FEEL.mouse : 0); if (was.tiltT > 0 && (was.tiltT -= dt) <= 0) was.tilt = 0;
    if (Math.abs(was.tip) > NOSE) { const to = -Math.sign(was.tip); if (was.tilt && was.tilt !== to) { was.tilt = 0; was.tiltT = 0; } else { was.tilt = to; was.tiltT = NOSE_TIME; } was.tip = 0; }
    const keyed = key(['ArrowDown']) ? 1 : key(['ArrowUp']) ? -1 : 0; c.tilt = keyed || stickY || was.tilt; c.drop = !!(S && !was.stop && !key(['ArrowDown']));
  }
  was.stop = S; was.folded = S && (K0.gliding || was.folded); if (live && (K0.gliding || was.folded)) { c.go = 1; c.brake = 0; c.park = false; } // the S that folded the wings does not also brake him as he lands
  was.out = live && down(8) ? was.out + dt : 0; const out = was.out >= HOLD_OUT && !was.outDone; was.outDone = was.out >= HOLD_OUT;
  for (const b of [0, 1, 2, 3, 4, 5, 6, 7]) if (down(b)) input.usingGamepad = true;
  // the same mouse button is also a foot control (attack, spin): what the foot layout read this frame is wiped, or a drift would throw his item
  const edge = (name, now) => { const b = input[name]; b.pressed = now && !was[name]; b.released = !now && !!was[name]; b.held = now; was[name] = now; };
  for (const n of others) { const b = input[n]; b.pressed = b.held = b.released = false; }
  edge('jump', c.drift); edge('attack', c.item); edge('lookBack', c.look); if (c.horn || was.whistle) edge('whistle', !!c.horn); if (out) input.action.pressed = input.action.held = true;
  input.move.x = c.steer; input.move.z = c.go - c.brake; input.look.dx = input.look.dy = 0; input.kart = c;
}
export const NOT_IN_A_KART = ['crouch', 'aim', 'cast', 'swap', 'drop', 'trick', 'recentre', 'tiptoe', 'spin', 'run'];
