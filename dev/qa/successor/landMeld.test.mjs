// Land that touches is one lawn, for every pair of shapes at many turns and heights: where the grass of one goes on into the grass of the other
// there is no step in the ground and no edge in the light, and no hole anywhere. A real step stays a step, and grass that nothing touches stays as it was.
//   node dev/qa/successor/landMeld.test.mjs [name]     (about a minute)
import { engine } from '../lib.mjs';
await engine();
const { landGroup } = await import('../../../src/gfx/landBuilder.js'), only = process.argv[2], G = 0.06;
let bad = 0, pairs = 0; const ok = (is, what, more = '') => { if (!is) { bad++; console.log(`FAIL ${what} ${more}`); } };
// what is seen straight from above: for each place the highest surface, which way it is lit, and whose it is
function above(g, [x0, x1, z0, z1]) {
  const w = Math.ceil((x1 - x0) / G), d = Math.ceil((z1 - z0) / G), y = new Float32Array(w * d).fill(-99), n = new Float32Array(w * d * 3), who = new Int8Array(w * d).fill(-1);
  g.children.forEach((part, k) => part.traverse((m) => { if (!m.isMesh || /blades/.test(m.name)) return; const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, I = m.geometry.index;
    for (let t = 0; t < (I ? I.count : P.count); t += 3) { const [a, b, c] = [0, 1, 2].map((q) => (I ? I.getX(t + q) : t + q)), X = [a, b, c].map((v) => P.getX(v)), Z = [a, b, c].map((v) => P.getZ(v)), A = (X[1] - X[0]) * (Z[2] - Z[0]) - (X[2] - X[0]) * (Z[1] - Z[0]); if (A > -1e-9) continue; // (only what looks up)
      for (let i = Math.max(0, Math.ceil((Math.min(...X) - x0) / G)); i <= Math.min(w - 1, Math.floor((Math.max(...X) - x0) / G)); i++) for (let j = Math.max(0, Math.ceil((Math.min(...Z) - z0) / G)); j <= Math.min(d - 1, Math.floor((Math.max(...Z) - z0) / G)); j++) {
        const x = x0 + i * G, z = z0 + j * G, v = ((X[2] - X[1]) * (z - Z[1]) - (x - X[1]) * (Z[2] - Z[1])) / A, u = ((X[0] - X[2]) * (z - Z[2]) - (x - X[2]) * (Z[0] - Z[2])) / A, s = 1 - u - v; if (v < -1e-6 || u < -1e-6 || s < -1e-6) continue; const q = j * w + i, h = v * P.getY(a) + u * P.getY(b) + s * P.getY(c);
        if (h > y[q]) { y[q] = h; who[q] = k; for (const [o, f] of ['getX', 'getY', 'getZ'].entries()) n[q * 3 + o] = v * N[f](a) + u * N[f](b) + s * N[f](c); } } } }));
  return { w, d, y, n, who };
}
const lit = (m, a, b) => { const p = [0, 1, 2].map((q) => m.n[a * 3 + q]), r = [0, 1, 2].map((q) => m.n[b * 3 + q]); return Math.acos(Math.min(1, (p[0] * r[0] + p[1] * r[1] + p[2] * r[2]) / (Math.hypot(...p) * Math.hypot(...r) || 1))) * 57.3; };
const rim = (m, a) => [[-3, 0], [3, 0], [0, -3], [0, 3]].some(([i, j]) => { const b = a + j * m.w + i; return !(m.y[b] > m.y[a] - 0.25); });
const block = (size, pos, turn = 0, more = {}) => ({ size, pos, turn, ...more }), rad = Math.PI / 180;
const POLY = [[-4, -3], [3, -4], [5, 1], [1, 4], [-3, 3]];
// The high end of a slope of h metres against a block as high, pushed `in` too far in under it, the two turned together. And land standing on or in the ground
const sets = {}; for (const turn of [0, 25, 70]) { const c = Math.cos(turn * rad), s = Math.sin(turn * rad), at = (x, y, z) => [x * c + z * s, y, -x * s + z * c];
  for (const [h, long] of [[1, 8], [2, 6], [3, 5]]) for (const push of [0, 0.05, 0.1]) for (const curve of [0, 60]) sets[`slope ${h} up in ${long}, curve ${curve}, ${push} too far, turn ${turn}`] = { list: [block([6, h, 6], at(0, 0, 0), turn * rad), block([4, h, long], at(0, 0, 3 + long / 2 - push), turn * rad, { shape: { kind: 'slope', curve: curve / 100 } })], joint: at(0, 0, 3), r: 1.4 };
  for (const [h, dome] of [[2, 20], [3, 60]]) sets[`hill ${h} high, dome ${dome}, half on a block, turn ${turn}`] = { list: [block([12, 1, 12], [0, 0, 0]), block([7, h, 7], at(2, 1, 0), turn * rad, { shape: { kind: 'hill', dome: dome / 100 } })], joint: at(2, 0, 0), r: 4.4 };
  sets[`Drawn Land level with a block, turn ${turn}`] = { list: [block([8, 2, 8], [-5, 0, 0]), block([10, 2, 8], [2, 0, 0], turn * rad, { shape: { kind: 'drawn', poly: POLY, round: 0 } })], joint: [-2, 0, 0], r: 2 };
  sets[`two slopes back to back, turn ${turn}`] = { list: [block([4, 2, 6], at(0, 0, 3), turn * rad, { shape: { kind: 'slope', curve: 0 } }), block([4, 2, 6], at(0, 0, -3), (turn + 180) * rad, { shape: { kind: 'slope', curve: 0 } })], joint: at(0, 0, 0), r: 1.6 };
}
for (const [name, { list, joint: [jx, , jz], r }] of Object.entries(sets)) { if (only && !name.includes(only)) continue; pairs++;
  const m = above(landGroup(list), [jx - r, jx + r, jz - r, jz + r]); let step = 0, light = 0, seen = 0, at = '';
  for (let j = 1; j < m.d - 1; j++) for (let i = 1; i < m.w - 1; i++) { const a = j * m.w + i; if (m.who[a] < 0) continue;
    for (const b of [a + 1, a + m.w]) { if (m.who[b] < 0 || m.who[a] === m.who[b]) continue; const flat = Math.min(m.n[a * 3 + 1], m.n[b * 3 + 1]); if (flat < 0.8 || rim(m, a)) continue; seen++; // (from one lawn into the other, neither is as steep as a wall, and it is not the outer edge of both)
      const o = b - a, on = (k, l) => (m.who[k] === m.who[l] ? Math.abs(m.y[k] - m.y[l]) : 0), dy = Math.abs(m.y[a] - m.y[b]) - 1.5 * Math.max(on(a, a - o), on(b, b + o), Math.sqrt(1 - flat * flat) / flat * G), // (more than the ground climbs on either side of it)
        l = lit(m, a, b); if (dy > step) step = dy; if (l > light) { light = l; at = `${(jx - r + i * G).toFixed(2)},${m.y[a].toFixed(2)},${(jz - r + j * G).toFixed(2)}`; } } }
  ok(seen > 5 || /dome 60/.test(name), /* (its foot is a wall all round) */ `${name}: they meet`, `${seen}`); ok(step < 0.03, `${name}: no step in the ground`, step.toFixed(3)); ok(light < (/dome 60/.test(name) ? 25 : 15), /* (its foot is nearly a wall, and meets the ground in a corner) */ `${name}: no edge in the light`, `${light.toFixed(0)} degrees in ${G * 100} cm at ${at}`); if (only) console.log(name, seen, step.toFixed(3), light.toFixed(1), at);
}
// every part of the land casts its shadow from the sunny side too, or a bright line stays along the foot of a wall in its own shade
landGroup([{ size: [3, 2, 3], pos: [0, 0, 0], turn: 0 }]).traverse((m) => { if (m.isMesh && m.castShadow) for (const t of [m.material].flat()) ok(t.shadowSide === 2, 'shadows start right at the foot', m.name || t.type); });
console.log(`${pairs} joints looked at, ${bad} problems`); process.exit(bad ? 1 : 0);
