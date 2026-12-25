// A bent piece is one solid per stretch (sweptStrip). It has to be solid exactly where its slices are: nothing filled in between, such
// as the middle of a loop, and nothing left out. Loops that drift sideways, tunnels, arches and turned strips.
//   node dev/qa/successor/bentSolid.test.mjs
import assert from 'node:assert/strict';
import { engine } from '../lib.mjs';
await engine();
const { sweptStrip, sweptSection } = await import('../../../src/collision/sweptSection.js');
// a strip `wide` across and `thick`, bent round a circle of radius R from angle a0 to a1 (0 = lowest point), drifting sideways, and turned
const strip = ({ R, a0, a1, wide, thick, drift = 0, turn = 0, n = 48 }) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + (a1 - a0) * i / n, side = drift * (i / n - 0.5), c = Math.cos(turn), s = Math.sin(turn);
  return [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([w, t]) => { const r = R + t * thick, x = Math.sin(a) * r, y = 20 - Math.cos(a) * r, z = side + w * wide / 2; return [x * c + z * s, y, z * c - x * s]; });
});
const T = Math.PI, CASES = { loop: { R: 7, a0: 0, a1: 2 * T, wide: 7, thick: 1.2, drift: 7.5 }, 'loop without drift': { R: 7, a0: 0, a1: 2 * T, wide: 7, thick: 1.2 }, 'loop from the side': { R: 7, a0: 1, a1: 1 + 2 * T, wide: 5, thick: 1, drift: -6 },
  arch: { R: 7, a0: T / 2, a1: 1.5 * T, wide: 8, thick: 1.5 }, 'half-pipe, turned': { R: 7, a0: -T / 2, a1: T / 2, wide: 16, thick: 1.5, turn: 0.5 }, 'tunnel, turned': { R: 5, a0: 0.3, a1: 0.3 + 2 * T, wide: 16, thick: 1, turn: 0.7 } };
const solidIn = (cs, x, y, z) => cs.some((c) => { const [hx, hz] = c.half, u = (x - c.offset[0]) / hx, v = (z - c.offset[2]) / hz; if (Math.abs(u) > 1 || Math.abs(v) > 1) return false;
  const t = c.top(u, v), b = c.bottom(u, v), h = (y - c.offset[1]) / c.h; return t > b && h <= t && h >= b; });
let seed = 7, bad = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (const [name, o] of Object.entries(CASES)) {
  const rings = strip(o), one = [], many = []; sweptStrip(one, rings, {}); for (let i = 1; i < rings.length; i++) sweptSection(many, rings[i - 1], rings[i], {});
  const S = o.R + o.thick + 1, Z = (o.wide + Math.abs(o.drift || 0)) / 2 + 1, M = o.turn ? Math.hypot(S, Z) : 0; let filled = 0, lost = 0, n = 0;
  for (let i = 0; i < 20000; i++) { const x = (rnd() * 2 - 1) * (M || S), y = 20 + (rnd() * 2 - 1) * S, z = (rnd() * 2 - 1) * (M || Z), a = solidIn(one, x, y, z), b = solidIn(many, x, y, z); n += b; if (a && !b) filled++; if (b && !a) lost++; }
  const ok = one.length <= 4 && n > 500 && filled + lost <= 20; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${one.length} solids for ${many.length} slices, ${filled} points filled in, ${lost} lost, of ${n} solid`);
}
assert.equal(bad, 0);
