// The Pipe (play/bends.js): with the right settings it is exactly the old Arch, Tunnel and Half-pipe, and at every setting it fills
// the size it says, has no breaks in its curve and keeps its thickness.
import { Vector3 as V } from 'three';
import { bentShape } from '../../../src/play/bends.js';
let bad = 0; const check = (name, ok, note = '') => { if (!ok) bad++; if (!ok || !note) console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + note}`); };
let R = 20261227; const rnd = () => ((R = (R * 16807) % 2147483647) / 2147483647);
for (const [name, kind, size, set] of [['Arch', 'arch', [18, 10, 8], { open: 1, to: 'down' }], ['Tunnel', 'tunnel', [14, 14, 16], { open: 0 }], ['Half-pipe', 'halfpipe', [20, 9, 16], { open: 1, to: 'up' }]]) for (const planet of [true, false]) {
  const a = bentShape(kind, size, planet, 2), b = bentShape('pipe', size, planet, 2, set); let most = 0; const p = new V(), q = new V(), s = new V();
  for (let i = 0; i < 3000; i++) { s.set((rnd() - 0.5) * size[0] * 1.4, rnd() * size[1] * 1.3, (rnd() - 0.5) * size[2] * 1.3); most = Math.max(most, Math.abs(a.core(s, p).distanceTo(s) - b.core(s, q).distanceTo(s))); }
  check(`${name}${planet ? ' as a planet' : ''}: the same shape`, most < 0.01, `${most.toFixed(3)} m apart`);
}
let n = 0; const wrong = [];
for (const size of [[14, 14, 16], [18, 10, 8], [6, 20, 8], [40, 16, 30], [3, 3, 2]]) for (const T of [0.4, 2.2]) for (const planet of [true, false]) for (const to of ['down', 'up', 'left', 'right']) for (const corner of [0, 0.4, 1]) for (const open of [0, 0.1, 0.5, 0.85, 0.99, 1]) {
  const s = bentShape('pipe', size, planet, T, { open, to, corner }), g = s.strip.segs, deep = s.thick / 2 - s.r, lo = [9e9, 9e9], hi = [-9e9, -9e9]; let gap = 0; n++;
  const end = (k, u) => (k.R ? [k.cx + k.R * Math.cos(k.from + k.sweep * u), k.cy + k.R * Math.sin(k.from + k.sweep * u)] : [k.ax + k.ux * u, k.ay + k.uy * u]);
  for (let i = 1; i < g.length; i++) { const a = end(g[i - 1], 1), b = end(g[i], 0); gap = Math.max(gap, Math.hypot(a[0] - b[0], a[1] - b[1])); }
  for (let i = 0; i <= 300; i++) { const m = s.strip.at(s.strip.from + (s.strip.to - s.strip.from) * i / 300); for (const k of [1, -1]) ['x', 'y'].forEach((c, j) => { const v = m.p[c] + k * deep * m.n[c]; lo[j] = Math.min(lo[j], v - s.r); hi[j] = Math.max(hi[j], v + s.r); }); }
  const off = Math.max(Math.abs(lo[0] + size[0] / 2), Math.abs(hi[0] - size[0] / 2), s.strip.flat ? 0 : Math.abs(lo[1]), Math.abs(hi[1] - size[1])), thin = Math.abs(s.thick - Math.min(T, Math.min(size[0], size[1]) * 0.4));
  if (gap > 1e-6 || off > 0.06 || thin > 1e-6) wrong.push(`${size} thick ${T} ${to} corner ${corner} open ${open}: break ${gap.toFixed(3)}, size off by ${off.toFixed(3)}, thickness by ${thin.toFixed(3)}`);
}
check(`${n} settings fill their size and keep their thickness`, !wrong.length, '\n' + wrong.slice(0, 5).join('\n'));
console.log(`pipe shape: ${bad} problems`); process.exit(bad ? 1 : 0);
