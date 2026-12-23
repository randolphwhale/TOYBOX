import { M, clamp, mix, ball, rbox, extrude, smooth } from '../worldkit.js';
// Shared by the race gates, the garage and the stable: one white paint coloured per part, the start lamps, a flat line, a fat roof.
import { shine, WHITE } from './_plain.js';
export const paint = () => shine(WHITE, { glow: 0, reflect: 0.05 }); // colour comes from `tone`: for small painted things on the ground
export const CREAM = 0xfff0cc, OFF = 0xd9def0;
const lens = { off: () => shine(OFF, { reflect: 0.12 }), red: () => M(0xff3a3a, { kind: 'gloss', glow: 0.7, emissive: 0xff1c1c, reflect: 0.05 }), green: () => M(0x3df06a, { kind: 'gloss', glow: 0.55, emissive: 0x18e84a, reflect: 0.05 }) };
// Three fat lamps that go right through, so both faces show them. lamp0 is on the racers' left (they come from -Z).
export function lamps(m, y, z, r, gap, parent) {
  for (let i = 0; i < 3; i++) m.add(ball(1, 14, 6, r, z, r).rotateX(Math.PI / 2), lens.off(), { in: m.node('lamp' + i, [(1 - i) * gap, y, 0], parent), ao: false, shadow: false });
}
// state: 0..3 = red lamps lit, 'go' = all green. pop 0..1 swells the lamp that has just changed.
export function setLamps(group, state, pop = 0) {
  for (let i = 0; i < 3; i++) {
    const n = group.getObjectByName('lamp' + i); if (!n) continue; const go = state === 'go', mat = go ? lens.green() : i < state ? lens.red() : lens.off();
    n.traverse((o) => { if (o.isMesh) o.material = mat; }); const k = 1 + (go || i === state - 1 ? 0.2 * pop : 0); n.scale.set(k, k, 1);
  }
}
// gallery loop of 7 s: rest, three reds one by one, green
export function countdown(t) { const u = t % 7, i = Math.min(4, Math.floor(u)); return { state: i < 4 ? i : 'go', pop: i ? clamp(1 - (u - i) * 3) : 0, go: i < 4 ? -1 : u - 4 }; }
export const line = (m, len, wide, mat, tone = WHITE) => m.add(rbox(len, 0.04, wide, 0.015, { seg: 1 }), mat, { tone, ao: false, shadow: false });
// Fat roof: `top` = outer line [[x, y, round], ...] from the left eave to the right one, th thick, len deep.
export function roof(top, th, len, bevel = 0.14) {
  const n = top.length, under = top.map(([x, y, r], i) => { const a = top[Math.max(0, i - 1)], b = top[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x + (b[1] - a[1]) / l * th, y - (b[0] - a[0]) / l * th, r]; });
  return smooth(extrude([...under, ...top.slice().reverse()], len, { bevel, round: 0, steps: 1, bseg: 1 }), 0.55);
}
export const arc = (hw, y0, y1, n = 8, r = 0) => Array.from({ length: n + 1 }, (_, i) => { const x = i / n * 2 - 1; return [x * hw, mix(y1, y0, x * x), r]; });
