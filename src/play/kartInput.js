// Karts have controls of their own (w, 25 December 2026): while he drives a kart with the new driving, this decides what the keys and
// the pad do, and nothing of the foot or vehicle layout leaks in. Play still reads the same fields (Input.js), filled from here.
//   Go W, Up / RT, A · Brake, then back S, Down / LT, B · Steer A D, Left Right / left stick · Drift (in the air: a trick) Space / RB, LB
//   Item Left Shift / X · Look behind C / Y · Get out E / hold View
// Not rebindable yet: the kart gets its own page in Controls when it goes into the game (plan step 5).
export const KART_KEYS = { go: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], drift: ['Space'], item: ['ShiftLeft'], look: ['KeyC'] };
const HOLD_OUT = 0.4;
export const drivesKart = (input) => !!input._hero()?.mounted?.kb?.drive;
const dead = (x) => { const m = Math.abs(x); return m < 0.14 ? 0 : Math.sign(x) * Math.min(1, (m - 0.14) / 0.8); };

export function pollKart(input, dt, pad, others) {
  const on = drivesKart(input);
  if (!on) { if (input.kart) { input.kart = null; input._kartWas = null; } return; }
  const K = input._keys, seq = (codes) => Math.max(0, ...codes.map((c) => K.get(c) || 0)), key = (codes) => codes.some((c) => K.has(c));
  const v = (i) => { const b = pad?.buttons?.[i]; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; }, down = (i) => v(i) > 0.35;
  const l = seq(KART_KEYS.left), r = seq(KART_KEYS.right), live = input.enabled, was = input._kartWas || (input._kartWas = { out: 0 });
  const c = { go: 0, brake: 0, steer: 0, drift: false, item: false, look: false }, trig = (i) => (v(i) > 0.06 ? Math.min(1, v(i) * 1.1) : 0);
  if (live) {
    c.go = key(KART_KEYS.go) ? 1 : Math.max(trig(7), down(0) ? 1 : 0); c.brake = key(KART_KEYS.brake) ? 1 : Math.max(trig(6), down(1) ? 1 : 0);
    c.steer = l || r ? (r > l ? 1 : -1) : dead(pad?.axes?.[0] || 0); // the last one pressed wins
    c.drift = key(KART_KEYS.drift) || down(5) || down(4); c.item = key(KART_KEYS.item) || down(2); c.look = key(KART_KEYS.look) || down(3);
  }
  was.out = live && down(8) ? was.out + dt : 0; const out = was.out >= HOLD_OUT && !was.outDone; was.outDone = was.out >= HOLD_OUT;
  if (c.go || c.brake || c.steer) for (const b of [0, 1, 2, 3, 4, 5, 6, 7]) if (down(b)) input.usingGamepad = true;
  const edge = (name, now) => { const b = input[name]; if (now && !was[name]) b.pressed = true; if (!now && was[name]) b.released = true; b.held = now; was[name] = now; };
  for (const n of others) { const b = input[n]; b.pressed = b.held = b.released = false; }
  edge('jump', c.drift); edge('attack', c.item); edge('lookBack', c.look); if (out) input.action.pressed = input.action.held = true;
  input.move.x = c.steer; input.move.z = c.go - c.brake; input.look.dx = input.look.dy = 0; input.kart = c;
}
export const NOT_IN_A_KART = ['crouch', 'aim', 'cast', 'swap', 'drop', 'trick', 'recentre', 'tiptoe', 'spin', 'run'];
