import { Model, clamp, tube, ball, V3 } from '../worldkit.js';
// Second round, plain: a fat cream rope net in one plump orange frame. The net bellies out a little and breathes.
import { shine } from './_plain.js';
import { bar, archPath, ropeMat, num } from './_p_climb.js';
const CELL = 0.6, R = 0.07, POST = 0.16, LOW = 0.2;
const dims = (o = {}) => ({ W: num(o.width ?? o.size?.[0], 3, 0.6, 32), H: num(o.height ?? o.size?.[1], 4, 0.6, 32), frame: o.frame !== false });
const lines = (a, b) => { const n = Math.max(1, Math.round((b - a) / CELL) - 1), p = (b - a) / (n + 1); return Array.from({ length: n }, (_, i) => a + (i + 1) * p); };
// the belly: four straight runs each way, the same for both directions, so ropes always meet where they cross
const K = [0, 0.8, 1, 0.8, 0], poly = (v) => { const x = clamp(v) * 4, i = Math.min(3, Math.floor(x)); return K[i] + (K[i + 1] - K[i]) * (x - i); };
export default {
  id: 'climb_net', label: 'Climbing Net', family: 'Climbing', size: [3, 4, 0.2],
  build(opts = {}) {
    const { W, H, frame } = dims(opts), m = new Model(), net = m.node('net'), rope = ropeMat(), X = frame ? W / 2 + 0.05 : W / 2 - R, T = frame ? H + 0.05 : H - R, B = frame ? LOW : R;
    const belly = Math.min(0.22, 0.05 * Math.min(W, H)), at = (x, y) => V3(x, y, belly * poly((x + X) / (2 * X)) * poly((y - B) / (T - B)));
    const run = (a, b) => m.add(tubeLine(Array.from({ length: 5 }, (_, i) => at(a[0] + (b[0] - a[0]) * i / 4, a[1] + (b[1] - a[1]) * i / 4))), rope, { in: net, ao: false });
    for (const y of [B, ...lines(B, T), ...(frame ? [] : [T])]) run([-X, y], [X, y]);
    for (const x of [...lines(-X, X), ...(frame ? [] : [-X, X])]) run([x, B], [x, T]);
    if (frame) m.add(bar(archPath(W / 2 + 0.14, H + 0.12, Math.min(0.5, W * 0.3)), POST, undefined, { domes: [false, false] }), shine(0xff8b2e));
    else for (const x of [-X, X]) for (const y of [B, T]) m.add(ball(0.13, 8, 6), rope, { in: net, p: [x, y, 0], ao: false });
    return m.done({ ao: 0.35, ground: frame });
  },
  animate(group, t) { group.getObjectByName('net').scale.z = 1 + 0.45 * Math.sin(t * 1.25); },
  variants: [{ label: 'Normal', opts: {} }, { label: 'Small', opts: { width: 1.5, height: 2 } }, { label: 'Large', opts: { width: 7, height: 6 } }, { label: 'Net only', opts: { frame: false } }],
  hitbox: (opts = {}) => { const { W, H, frame } = dims(opts); return [
    { type: 'box', size: [W, H, 1], pos: [0, 0, 0], sensor: true, climb: 'net', standoff: 0.42, note: 'climb it from the front or the back' },
    { type: 'box', size: [W, H, 0.14], pos: [0, 0, 0], note: 'the ropes: solid. Only a hero holding the net turns round through them' },
    ...(frame ? [...[-1, 1].map((s) => ({ type: 'box', size: [0.32, H + 0.1, 0.32], pos: [s * (W / 2 + 0.14), 0, 0], note: 'post' })), { type: 'box', size: [W, 0.32, 0.32], pos: [0, H - 0.04, 0], oneWay: true, note: 'top beam: stand on it, never blocks the climb over the top' }] : [])]; },
  notes: 'A fat cream rope net in one plump orange frame. The net bellies out a little and breathes in the wind. Climb it from both sides; nobody falls or runs through it. The posts are solid and you can stand on the beam. A bigger net gets more ropes, never thicker or wider ones.',
};
function tubeLine(pts) { return tube(pts, R, R, { seg: 6, rings: 4, caps: false, up: V3(0, 0, 1) }); }
