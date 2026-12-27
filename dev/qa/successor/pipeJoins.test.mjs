// Check: a Pipe joins the land it really touches, and where its round rim meets that land there is no groove, to look at or to walk over.
// Run: node dev/qa/successor/pipeJoins.test.mjs
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll(); const { joinClusters } = await import('../../../src/terrain/joins.js');
let bad = 0; const ok = (good, name, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const part = (id, type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ id, type, pos, props, scale, yaw, rot: 0 }), UP = { opening: 100, openTo: 'up', thickness: 2, grassOn: 'inside' }, ARCH = { opening: 100, openTo: 'down', thickness: 2 };
const sets = (...p) => joinClusters(p, (q) => registry.getDef(q.type)).map((c) => c.members.map((m) => m.id).sort().join('')).sort().join(' '), is = (name, got, want) => ok(got === want, name, got === want ? '' : `got "${got}", want "${want}"`);
const deck = part('a', 'terrain_block', [11, 0, 0], [1, 7, 2]), trough = part('p', 'land_pipe', [0, 0, 0], [1, 0.5, 1], UP);
is('a half-pipe beside a deck', sets(trough, deck), 'ap');
is('a block standing under an arch', sets(part('p', 'land_pipe', [0, 0, 0], [1, 1, 1], ARCH), part('a', 'terrain_block', [0, 0, 0], [0.5, 1, 0.5])), '');
is('an arch on a block', sets(part('p', 'land_pipe', [0, 1, 0], [1, 1, 1], ARCH), part('a', 'terrain_block', [0, 0, 0], [3, 1, 3])), 'ap');
is('two arches end to end', sets(part('p', 'land_pipe', [0, 0, 0], [1, 1, 1], ARCH), part('q', 'land_pipe', [0, 0, 16], [1, 1, 1], ARCH)), 'pq');
is('Strata beside Stepped', sets({ ...trough, props: { ...UP, sides: 'strata' } }, deck), '');
is('Strata beside Strata', sets({ ...trough, props: { ...UP, sides: 'strata' } }, { ...deck, props: { sides: 'v1' } }), 'ap');
is('covered in grass', sets({ ...trough, props: { ...UP, sides: 'covered' } }, deck), '');
is('switched off', sets({ ...trough, props: { ...UP, join: 'off' } }, deck), '');
is('a Pipe that is a planet', sets({ ...trough, props: { ...UP, planet: true } }, deck), '');

// The height of the ground along a line, felt from above
async function heights(parts, from, to, top) {
  const w = await makeWorld({ name: 'joins', version: 1, settings: { killY: -90 }, parts: [part('start', 'start', [0, 60, 0]), ...parts] }); for (let i = 0; i < 3; i++) w.update(1 / 60);
  const D = new THREE.Vector3(0, -1, 0), out = []; for (let i = 0; i <= 200; i++) { const o = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), i / 200); o.y = top + 3; out.push(top + 3 - (w.col.raycast(o, D, 30)?.dist ?? 30)); } return { w, out };
}
const spread = (list, y) => Math.max(...list.map((v) => Math.abs(v - y)));
for (const yaw of [0, 25]) for (const scale of [[1, 0.5, 1], [2, 1, 1.5]]) {
  const c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180), at = (x, y, z) => [x * c + z * s, y, -x * s + z * c], W = 7 * scale[0], H = 14 * scale[1], name = `${scale.join(' x ')}, turned ${yaw}`;
  const parts = [part('p', 'land_pipe', [0, 0, 0], scale, UP, yaw), part('a', 'terrain_block', at(W + 4, 0, 0), [1, H, 2 * scale[2]], {}, yaw)];
  const { w, out } = await heights(parts, at(W + 3, 0, 1), at(W - 1.8, 0, 1), H); ok(spread(out, H) < 0.04, `from the deck over the rim of a half-pipe ${name}: level ground`, spread(out, H).toFixed(3));
  const apart = await heights(parts.map((p) => ({ ...p, props: { ...p.props, join: 'off' } })), at(W + 3, 0, 1), at(W - 1.8, 0, 1), H); ok(spread(apart.out, H) > 0.3, `the same set apart keeps its groove`, spread(apart.out, H).toFixed(2));
  // the deck goes: so does what was filled up beside it
  w.despawn(w.byId.get('a')); for (let i = 0; i < 5; i++) w.update(1 / 60); const o = new THREE.Vector3(...at(W - 0.4, H + 3, 1)), d = w.col.raycast(o, new THREE.Vector3(0, -1, 0), 30)?.dist ?? 30; ok(d > 3.1 && d < 4.5, 'and the groove is open again once the deck is gone', d.toFixed(2));
}
{ const { w, out } = await heights([part('p', 'land_pipe', [0, 0, 0], [1, 1, 1], ARCH), part('q', 'land_pipe', [0, 0, 16], [1, 1, 1], ARCH)], [0, 0, 2], [0, 0, 14], 14); ok(spread(out, 14) < 0.04, 'along two arches end to end: level ground', spread(out, 14).toFixed(3));
  // and Lad runs along them without a bump
  const p = w.player, I = stubInput(); setInput(w, I); p._wish = () => ({ x: 0, z: 1, mag: 1 }); p.pos.set(0, 14.1, 1); p.vel.set(0, 0, 0); p.setState('fall'); let low = 99, high = -99, end = 0; for (let i = 0; i < 260; i++) { w.update(1 / 60); if (i > 20 && p.pos.z < 15) { low = Math.min(low, p.pos.y); high = Math.max(high, p.pos.y); } end = p.pos.z; } ok(end > 12 && high - low < 0.06, 'Lad runs from one onto the other', `up and down by ${(high - low).toFixed(3)}, came to ${end.toFixed(1)}`); }
console.log(bad ? `${bad} problems` : 'all ok'); process.exit(bad ? 1 : 0);
