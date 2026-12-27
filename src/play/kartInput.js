// Karts have controls of their own (w, 25 December 2026): while he drives a kart with the new driving, this decides what the keys and
// the pad do, and nothing of the foot or vehicle layout leaks in. Play still reads the same fields (Input.js), filled from here.
//   Go W, Up / RT, A · Brake, then back S, Down / LT, B · Steer Left Right / left stick · Drift (in the air: a trick) Space / RB, LB
//   Item Left Shift / X · Look behind A / Y · Get out E / hold View
//   With the mouse: move it sideways to steer, hold the left button to drift left, the right button to drift right (w, 25 December 2026)
//   On wings: mouse up and down, S, or the left stick tip the nose; holding drift tucks the wings in. On a rail, drift is a trick, a mouse button jumps off to its side.
//   D is kept for a kart's special ability (a nitro, a while without slowing on grass...), which comes later (w, 26 December 2026)
// Not rebindable yet: the kart gets its own page in Controls when it goes into the game (plan step 5).
import { FEEL } from './kartFeel.js';

export const KART_KEYS = { go: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], drift: ['Space'], driftL: ['Mouse0'], driftR: ['Mouse2'], item: ['ShiftLeft'], look: ['KeyA'], ability: ['KeyD'] };
const HOLD_OUT = 0.4, PIXEL = 0.0035, FULL = 0.25, FAR = 1, WHEEL = 1 / 260, LEVER = 1 / 180, TILT = 1 / 170; // radians a pixel; full steering this far off its line; never asked further round than this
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
    was.lever = clamp((began ? (was.aim * k.driftDir) / 0.6 : was.lever) + px * k.driftDir * LEVER * FEEL.mouse, FEEL.driftOut > 0 ? -1 : 0, 1); s = was.lever * k.driftDir; k.aim = s * 0.35; was.aim = 0;
  } else { was.aim = clamp(was.aim + px * PIXEL * FEEL.mouse - turned, -FAR, FAR); s = clamp(was.aim / FULL, -1, 1); k.aim = was.aim; }
  if (k.mode === 'rail' || k.mode === 'wall' || k.mode === 'pipe') { was.aim *= Math.exp(-dt * 4); was.held = true; } else if (was.held) { was.held = false; was.aim = 0; } // what he leaned on a rail does not steer him afterwards
  if (press) was.push = Math.abs(s) > 0.06 ? 0.5 : 0; else was.push = k.driftDir ? 0 : Math.max(0, was.push - dt); // a gentle bend is enough to start a drift with
  return was.push > 0 && s ? Math.sign(s) * Math.max(0.3, Math.abs(s)) : s;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function pollKart(input, dt, pad, others) {
  const on = drivesKart(input);
  if (!on) { if (input.kart) { input.kart = null; input._kartWas = null; } return; }
  const K = input._keys, seq = (codes) => Math.max(0, ...codes.map((c) => K.get(c) || 0)), key = (codes) => codes.some((c) => K.has(c));
  const v = (i) => { const b = pad?.buttons?.[i]; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; }, down = (i) => v(i) > 0.35;
  const l = seq(KART_KEYS.left), r = seq(KART_KEYS.right), live = input.enabled, was = input._kartWas || (input._kartWas = { out: 0, aim: 0, wheel: 0, push: 0, key: 0, keyT: 0, button: 0 });
  const c = { go: 0, brake: 0, steer: 0, drift: false, item: false, look: false, ability: false, tilt: 0, side: 0 }, trig = (i) => (v(i) > 0.06 ? Math.min(1, v(i) * 1.1) : 0);
  if (live) {
    c.go = key(KART_KEYS.go) ? 1 : Math.max(trig(7), down(0) ? 1 : 0); c.brake = key(KART_KEYS.brake) ? 1 : Math.max(trig(6), down(1) ? 1 : 0);
    // a button drifts to its own side, whichever way he steers; the other one, pressed meanwhile, lets go (with the boost) and hops over to its side
    const L = seq(KART_KEYS.driftL), R = seq(KART_KEYS.driftR), button = L || R ? (R > L ? 1 : -1) : 0, over = button && was.button && button !== was.button; was.button = button;
    c.side = button; c.drift = !over && (!!button || key(KART_KEYS.drift) || down(5) || down(4)); c.item = key(KART_KEYS.item) || down(2); c.look = key(KART_KEYS.look) || down(3); c.ability = key(KART_KEYS.ability);
    const side = l || r ? (r > l ? 1 : -1) : 0, stick = dead(pad?.axes?.[0] || 0); was.keyT = side && side === was.key ? was.keyT + dt : 0; was.key = side; // the last one pressed wins
    const m = mouseSteer(was, input._hero().mounted.kb, input._mouse.side || 0, !!(side || stick), dt, c.drift && !was.jump);
    c.steer = side ? side * Math.min(1, 0.3 + (0.7 * was.keyT) / Math.max(0.001, FEEL.keys)) : stick || m;
    if (button && input._hero().mounted.kb.driftDir !== button && (c.drift && !was.jump || was.lean > 0 || input._hero().mounted.kb.airborne)) { was.lean = c.drift && !was.jump ? 0.5 : was.lean - dt; c.steer = button * (input._hero().mounted.kb.airborne && c.drift && !was.jump ? 1 : Math.max(0.3, c.steer * button)); } else was.lean = 0;
  }
  // on wings: the mouse, S or the down arrow, or the stick pulled back lift the nose; the mouse or the stick pushed forward drop it
  const K0 = input._hero().mounted.kb, stickY = dead(pad?.axes?.[1] || 0); if (!K0.gliding) was.tilt = 0; else if (live) was.tilt = clamp((was.tilt || 0) + (input._mouse.rise || 0) * TILT * FEEL.mouse, -1, 1);
  c.tilt = K0.gliding && live ? (key(KART_KEYS.brake) ? 1 : stickY || was.tilt) : 0;
  was.out = live && down(8) ? was.out + dt : 0; const out = was.out >= HOLD_OUT && !was.outDone; was.outDone = was.out >= HOLD_OUT;
  if (c.go || c.brake || c.steer) for (const b of [0, 1, 2, 3, 4, 5, 6, 7]) if (down(b)) input.usingGamepad = true;
  // the same mouse button is also a foot control (attack, spin): what the foot layout read this frame is wiped, or a drift would throw his item
  const edge = (name, now) => { const b = input[name]; b.pressed = now && !was[name]; b.released = !now && !!was[name]; b.held = now; was[name] = now; };
  for (const n of others) { const b = input[n]; b.pressed = b.held = b.released = false; }
  edge('jump', c.drift); edge('attack', c.item); edge('lookBack', c.look); if (out) input.action.pressed = input.action.held = true;
  input.move.x = c.steer; input.move.z = c.go - c.brake; input.look.dx = input.look.dy = 0; input.kart = c;
}
export const NOT_IN_A_KART = ['crouch', 'aim', 'cast', 'swap', 'drop', 'trick', 'recentre', 'tiptoe', 'spin', 'run'];
