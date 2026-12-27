// Karts have controls of their own (w, 25 December 2026): while he drives a kart with the new driving, this decides what the keys and
// the pad do, and nothing of the foot or vehicle layout leaks in. Play still reads the same fields (Input.js), filled from here.
//   The mouse drives (w, 27 December 2026): sideways steers; forward speeds up and back slows down, and the speed stays where it is set,
//   so nothing is held to keep going. Left button drifts, the way he steers. Shaking it in the air is a trick. Right button: item.
//   The middle button is kept for a kart's special ability, which comes later. W full speed at once · S brake, then back · A look behind · D horn
//   Without the mouse: arrows go, brake and steer, Space drifts and tricks. Pad: RT or A go, LT or B brake, left stick, RB LB drift and trick, X item, Y look behind, hold View gets out
//   On wings: mouse forward and back, S, or the left stick tip the nose; holding drift tucks the wings in. On a rail, drift hops on the spot, or off to the side he steers to.
// Not rebindable yet: the kart gets its own page in Controls when it goes into the game (plan step 5).
import { FEEL } from './kartFeel.js';

export const KART_KEYS = { full: ['KeyW'], go: ['ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], drift: ['Space'], slide: ['Mouse0'], item: ['Mouse2', 'ShiftLeft'], ability: ['Mouse1'], look: ['KeyA'], horn: ['KeyD'] };
const HOLD_OUT = 0.4, PIXEL = 0.0035, FULL = 0.25, FAR = 1, WHEEL = 1 / 260, LEVER = 1 / 180, TILT = 1 / 170, PEDAL = 1 / 190, SPARE = 1.3, SHAKE = 55; // radians a pixel; full steering this far off its line; never asked further round than this
export const drivesKart = (input) => !!input._hero()?.mounted?.kb?.drive;
const dead = (x) => { const m = Math.abs(x); return m < 0.14 ? 0 : Math.sign(x) * Math.min(1, (m - 0.14) / 0.8); };

// The mouse, two ways. Pointing: it turns the line the kart should take, and the kart steers onto it and straightens up by itself, so a
// small movement is a small correction. In a drift it sets how tight the drift is, and that stays as set: not pointed into it, the gentlest. Wheel: it moves a wheel that stays put.
function mouseSteer(was, k, px, keyed, dt, press) {
  const turned = k.turned - (was.turned ?? k.turned), ended = was.drift && !k.driftDir, began = k.driftDir && was.drift !== k.driftDir; was.turned = k.turned; was.drift = k.driftDir;
  if (keyed || was.of !== k || was.wheelOn !== FEEL.wheel || (ended && !FEEL.wheel)) was.aim = was.wheel = 0;
  was.of = k; was.wheelOn = FEEL.wheel; if (keyed) { k.aim = 0; was.push = 0; return 0; }
  let s;
  if (FEEL.wheel) { was.wheel = clamp(was.wheel + px * WHEEL * FEEL.mouse, -1, 1); s = Math.abs(was.wheel) < 0.04 ? 0 : was.wheel; k.aim = 0; }
  else if (k.driftDir) {
    was.lever = clamp((began ? (was.aim * k.driftDir) / 0.6 - 0.25 : was.lever) + px * k.driftDir * LEVER * FEEL.mouse, FEEL.driftOut > 0 ? -1 : 0, 1); s = was.lever * k.driftDir; k.aim = s * 0.35; was.aim = 0;
  } else { was.aim = clamp(was.aim + px * PIXEL * FEEL.mouse - turned, -FAR, FAR); s = clamp(was.aim / FULL, -1, 1); k.aim = was.aim; }
  if (k.mode === 'rail' || k.mode === 'wall' || k.mode === 'pipe') { was.aim *= Math.exp(-dt * 4); was.held = true; } else if (was.held) { was.held = false; was.aim = 0; } // what he leaned on a rail does not steer him afterwards
  if (press) was.push = 0.5; else was.push = k.driftDir ? 0 : Math.max(0, was.push - dt); // a gentle bend is enough to start a drift with
  return was.push > 0 && Math.abs(s) > 0.06 ? Math.sign(s) * Math.max(0.3, Math.abs(s)) : s;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// The pedal: mouse forward pushes it down, back lets it up and then brakes, and it stays where it is put. A steering hand moves in an arc,
// so only movement that is mostly forward or back counts, and full speed has a little spare travel that fills up again by itself.
function mousePedal(was, k, rise, side, dt, held) {
  if (was.pedalOf !== k) { was.pedalOf = k; was.pedal = 0; }
  if (!held && Math.abs(rise) > 0.8 * Math.abs(side)) was.pedal = clamp(was.pedal + rise * PEDAL * FEEL.pedal * (Math.abs(rise) > 900 * dt ? 1.8 : 1), -1, SPARE);
  if (was.pedal >= 0.93) was.pedal = Math.min(SPARE, was.pedal + 0.6 * dt);
  return was.pedal;
}
// Shaking: a good deal of movement in a quarter of a second that gets the mouse nowhere
function shaken(was, x, y, path, dt) {
  const fade = Math.exp(-dt / 0.16); was.sx = (was.sx || 0) * fade + x; was.sy = (was.sy || 0) * fade + y; was.sp = (was.sp || 0) * fade + path; was.waste = was.sp - Math.hypot(was.sx, was.sy);
  if (was.waste < SHAKE * 0.4) was.shook = false; const now = was.waste > SHAKE && !was.shook; if (now) was.shook = true; return now;
}

export function pollKart(input, dt, pad, others) {
  const on = drivesKart(input);
  if (!on) { if (input.kart) { input.kart = null; input._kartWas = null; } return; }
  const K = input._keys, seq = (codes) => Math.max(0, ...codes.map((c) => K.get(c) || 0)), key = (codes) => codes.some((c) => K.has(c));
  const v = (i) => { const b = pad?.buttons?.[i]; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; }, down = (i) => v(i) > 0.35;
  const l = seq(KART_KEYS.left), r = seq(KART_KEYS.right), live = input.enabled, was = input._kartWas || (input._kartWas = { out: 0, aim: 0, wheel: 0, push: 0, key: 0, keyT: 0, button: 0 });
  const c = { go: 0, brake: 0, steer: 0, drift: false, trick: false, park: false, item: false, look: false, ability: false, tilt: 0, side: 0 }, trig = (i) => (v(i) > 0.06 ? Math.min(1, v(i) * 1.1) : 0);
  if (live) {
    const kb = input._hero().mounted.kb, M = input._mouse, px = M.side || 0, up = M.rise || 0, flying = kb.airborne || kb.mode === 'rail' || kb.mode === 'wall' || kb.mode === 'pipe'; was.down = flying ? 0.2 : (was.down || 0) - dt;
    const shook = shaken(was, px, up, M.path ?? Math.hypot(px, up), dt), shaking = was.waste > SHAKE * 0.45;
    const pedal = mousePedal(was, kb, up, px, dt, was.down > 0 || shaking); if (key(KART_KEYS.full)) was.pedal = SPARE; kb.pedal = clamp(was.pedal, 0, 1);
    const speed = Math.hypot(kb.speed, kb.lat) * (kb.speed < 0 ? -1 : 1);
    c.brake = key(KART_KEYS.brake) ? 1 : Math.max(trig(6), down(1) ? 1 : 0); c.go = c.brake ? 0 : Math.max(key(KART_KEYS.go) || key(KART_KEYS.full) ? 1 : 0, trig(7), down(0) ? 1 : 0, clamp(pedal, 0, 1));
    if (!c.brake && !c.go && pedal < -0.08) { if (speed > 0.6) c.brake = Math.min(1, -pedal * 2.5); else c.park = true; } // the mouse brakes to a stand; only S goes back
    c.drift = key(KART_KEYS.slide) || key(KART_KEYS.drift) || down(5) || down(4); was.trickT = shook ? 0.12 : (was.trickT || 0) - dt; c.trick = was.trickT > 0 || key(KART_KEYS.drift) || down(5) || down(4);
    c.item = key(KART_KEYS.item) || down(2); c.look = key(KART_KEYS.look) || down(3); c.ability = key(KART_KEYS.ability); c.horn = key(KART_KEYS.horn);
    const side = l || r ? (r > l ? 1 : -1) : 0, stick = dead(pad?.axes?.[0] || 0); was.keyT = side && side === was.key ? was.keyT + dt : 0; was.key = side; // the last one pressed wins
    const m = mouseSteer(was, kb, flying && shaking ? 0 : px, !!(side || stick), dt, c.drift && !was.jump);
    c.steer = side ? side * Math.min(1, 0.3 + (0.7 * was.keyT) / Math.max(0.001, FEEL.keys)) : stick || m;
  }
  // on wings: the mouse, S or the down arrow, or the stick pulled back lift the nose; the mouse or the stick pushed forward drop it
  const K0 = input._hero().mounted.kb, stickY = dead(pad?.axes?.[1] || 0); if (!K0.gliding) was.tilt = 0; else if (live) was.tilt = clamp((was.tilt || 0) + (input._mouse.rise || 0) * TILT * FEEL.mouse, -1, 1);
  c.tilt = K0.gliding && live ? (key(KART_KEYS.brake) ? 1 : stickY || was.tilt) : 0;
  was.out = live && down(8) ? was.out + dt : 0; const out = was.out >= HOLD_OUT && !was.outDone; was.outDone = was.out >= HOLD_OUT;
  if (c.go || c.brake || c.steer) for (const b of [0, 1, 2, 3, 4, 5, 6, 7]) if (down(b)) input.usingGamepad = true;
  // the same mouse button is also a foot control (attack, spin): what the foot layout read this frame is wiped, or a drift would throw his item
  const edge = (name, now) => { const b = input[name]; b.pressed = now && !was[name]; b.released = !now && !!was[name]; b.held = now; was[name] = now; };
  for (const n of others) { const b = input[n]; b.pressed = b.held = b.released = false; }
  edge('jump', c.drift); edge('attack', c.item); edge('lookBack', c.look); if (c.horn || was.whistle) edge('whistle', !!c.horn); if (out) input.action.pressed = input.action.held = true;
  input.move.x = c.steer; input.move.z = c.go - c.brake; input.look.dx = input.look.dy = 0; input.kart = c;
}
export const NOT_IN_A_KART = ['crouch', 'aim', 'cast', 'swap', 'drop', 'trick', 'recentre', 'tiptoe', 'spin', 'run'];
