// Check: terrain blocks that touch join into one closed surface, and only the blocks that should join do.
// Run: node dev/qa/successor/terrainJoins.test.mjs   (the gate runs it too)
import { terrainBlockMesh, GRASS_FACES } from '../../../src/gfx/terrainBlock.js';
import { joinClusters } from '../../../src/terrain/joins.js';
let bad = 0; const check = (name, ok, more = '') => { if (!ok) { bad++; console.log('FAIL', name, more); } };
// ---- which blocks join ----
const def = { joins: true, size: [8, 1, 8], props: { sides: { default: 'v2' }, style: { default: 'grass' } } }, defOf = (p) => (p.type === 'terrain_block' ? def : { size: [1, 1, 1], props: {} });
const at = (id, x, y, z, props = {}, more = {}) => ({ id, type: 'terrain_block', pos: [x, y, z], yaw: 0, rot: 0, scale: [1, 1, 1], props, ...more });
const sets = (...parts) => joinClusters(parts, defOf).map((c) => c.members.map((m) => m.id).sort().join('')).sort().join(' ');
const is = (name, got, want) => check(name, got === want, `got "${got}", want "${want}"`);
is('side by side', sets(at('a', 0, 0, 0), at('b', 8, 0, 0)), 'ab');
is('stacked and overlapping', sets(at('a', 0, 0, 0), at('b', 3, 1, 0), at('c', 5, 1.5, 0)), 'abc');
is('a gap', sets(at('a', 0, 0, 0), at('b', 8.1, 0, 0)), '');
is('only an edge touches', sets(at('a', 0, 0, 0), at('b', 8, 1, 0)), '');
is('Stepped beside Strata', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { sides: 'v1' })), '');
is('the same look spelled out or left at its default', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { sides: 'v2' })), 'ab');
is('different colours', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $look: { palette: { grass: '#ff0000' } } })), '');
is('different grass faces still join', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { grass: ['front'] })), 'ab');
is('switched off', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { join: 'off' })), '');
is('own motion', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $motion: { kind: 'path' } })), '');
is('hidden until a rule', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $hidden: true })), '');
is('invisible', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $look: { invisible: true } })), '');
const ride = { $group: ['g'], $motion: { kind: 'path', rigid: 'g' } };
is('a group that moves as one', sets(at('a', 0, 0, 0, ride), at('b', 8, 0, 0, ride), at('c', 16, 0, 0)), 'ab');
is('a group that starts hidden', sets(at('a', 0, 0, 0, { $group: ['g'], $hidden: true }), at('b', 8, 0, 0, { $group: ['g'], $hidden: true }), at('c', 16, 0, 0)), 'ab');
// ---- closed surfaces ----
const open = (g) => { const p = g.attributes.position, ix = g.index.array, ids = new Map(), w = [], E = new Map(); let n = 0;
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 2e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); w.push(ids.get(k)); }
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = w[ix[i + k]], b = w[ix[i + (k + 1) % 3]]; if (a !== b) { const key = a < b ? a + '_' + b : b + '_' + a; E.set(key, (E.get(key) || 0) + (a < b ? 1 : -1)); } }
  for (const v of E.values()) if (v) n++; return n; };
let R = 20261223; const rnd = () => ((R = (R * 16807) % 2147483647) / 2147483647), shapes = [];
shapes.push([[[-7, 0, -2.5], [7, 3, 2.5]], [[-6, 3, -2.5], [-2, 6, 2.5]], [[2.5, 3, -2.5], [6.5, 6, 2.5]], [[-7, 6, -2.5], [7, 9, 2.5]]].map(([lo, hi]) => ({ lo, hi, faces: ['top'] }))); // w's sketch: a window
shapes.push([[[0, 0, 0], [5, 8, 5]], [[5, 0, 0], [12, 3, 5]]].map(([lo, hi]) => ({ lo, hi, faces: ['top'] }))); // and the L
for (let c = 0; c < 40; c++) { const snap = [1, 0.5, 0.25, 0.1][c % 4], list = []; for (let i = 0, k = 2 + Math.floor(rnd() * 5); i < k; i++) { const lo = [0, 1, 2].map(() => Math.round(rnd() * 5 / snap) * snap), s = [0, 1, 2].map(() => Math.max(snap, 0.4, Math.round(rnd() * 4 / snap) * snap)); list.push({ lo, hi: lo.map((v, a) => v + s[a]), faces: c % 3 ? GRASS_FACES.filter(() => rnd() < 0.5) : ['top'] }); } shapes.push(list); }
let n = 0; shapes.forEach((joined, i) => { for (const sides of ['v1', 'v2']) for (const m of terrainBlockMesh(1, 1, 1, { sides, joined }).children) { if (!m.geometry.attributes.uv) continue; n++; const o = open(m.geometry); check(`shape ${i} ${sides} is closed`, !o, `${o} open edges`); } });
console.log(`${n} joined surfaces checked, ${bad} problems`); if (bad) process.exit(1);
