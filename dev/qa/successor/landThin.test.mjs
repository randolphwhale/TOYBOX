// Land is drawn with no more triangles than its shape needs, and is worked out once for the editor, undo and play:
// what is taken out leaves the surface and its light where they were, its edges stay, and a model that was kept is the same as a new one.
//   node dev/qa/successor/landThin.test.mjs     (a few seconds)
import { engine } from '../lib.mjs';
await engine();
const { thinNet } = await import('../../../src/gfx/thinNet.js'), { landGroup } = await import('../../../src/gfx/landBuilder.js');
let bad = 0; const ok = (is, what, more = '') => { if (!is) bad++; console.log(`${is ? 'ok  ' : 'FAIL'} ${what} ${more}`); };
const sheet = (height, n = 40, a = 0.25) => { const net = { p: [], n: [], t: [], c: [], i: [] }, e = 1e-3;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = i * a, z = j * a, u = -(height(x + e, z) - height(x - e, z)) / (2 * e), v = -(height(x, z + e) - height(x, z - e)) / (2 * e), l = Math.hypot(u, 1, v); net.p.push(x, height(x, z), z); net.n.push(u / l, 1 / l, v / l); net.t.push(x / 4, z / 4); net.c.push(1, 1, 1); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; net.i.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); } return net; };
const at = (net, x, z) => { for (let t = 0; t < net.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => net.i[t + k] * 3), P = net.p, D = (P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2]), s = ((x - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (z - P[a + 2])) / D, u = ((P[b] - P[a]) * (z - P[a + 2]) - (x - P[a]) * (P[b + 2] - P[a + 2])) / D; if (s < -1e-6 || u < -1e-6 || s + u > 1 + 1e-6) continue; const m = (L) => [0, 1, 2].map((k) => L[a + k] * (1 - s - u) + L[b + k] * s + L[c + k] * u); return { y: m(P)[1], n: m(net.n), D }; } return null; };
for (const [name, height, most] of [['a level lawn', () => 1, 0.15], ['a straight slope', (x) => x * 0.7, 0.15], ['a round rise', (x, z) => 2 * Math.exp(-((x - 5) ** 2 + (z - 5) ** 2) / 6), 0.95]]) {
  const was = sheet(height), now = thinNet(sheet(height)); let far = 0, turn = 0, holes = 0, wrong = 0;
  for (let k = 0; k < 900; k++) { const x = 0.05 + (k * 0.6180339) % 1 * 9.9, z = 0.05 + (k * 0.7548776) % 1 * 9.9, a = at(was, x, z), b = at(now, x, z); if (!b) { holes++; continue; } if (b.D * a.D < 0) wrong++; far = Math.max(far, Math.abs(a.y - b.y)); turn = Math.max(turn, Math.hypot(...a.n.map((v, q) => v - b.n[q]))); }
  const edge = (net) => { let n = 0; for (let i = 0; i < net.p.length; i += 3) if ([net.p[i], net.p[i + 2]].some((v) => v < 1e-6 || v > 10 - 1e-6)) n++; return n; };
  ok(!holes && !wrong && far < 0.01 && turn < 0.04, `${name}: the surface and its light stay`, `${(far * 1000).toFixed(1)} mm, ${turn.toFixed(3)}, ${holes} holes`); ok(edge(now) === edge(was), `${name}: its edges stay`); ok(now.i.length < was.i.length * most, `${name}: fewer triangles`, `${was.i.length / 3} to ${now.i.length / 3}`); }
const land = [{ size: [8, 2, 8], pos: [0, 0, 0], turn: 0, seed: 'a' }, { size: [4, 2, 6], pos: [2, 0, 6], turn: 0.4, seed: 'b', shape: { kind: 'slope', curve: 0 } }], numbers = (g) => { const out = []; g.traverse((m) => { if (m.isMesh) out.push([...m.geometry.attributes.position.array], [...(m.geometry.index?.array || [])]); }); return JSON.stringify(out); };
const one = landGroup(land), first = numbers(one), two = landGroup(land); ok(numbers(two) === first, 'land that was kept is the same as new');
let own = true; const seen = new Set(); one.traverse((m) => m.isMesh && seen.add(m.geometry)); two.traverse((m) => { if (m.isMesh && seen.has(m.geometry)) own = false; }); ok(own, 'everyone gets a model of their own');
one.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.geometry.boundingBox?.makeEmpty(); } }); ok(numbers(landGroup(land)) === first, 'throwing one away leaves the others');
ok(numbers(landGroup([land[0], { ...land[1], turn: 0.5 }])) !== first, 'land that has changed is worked out anew');
console.log(bad ? `${bad} problems` : 'all ok'); process.exit(bad ? 1 : 0);
