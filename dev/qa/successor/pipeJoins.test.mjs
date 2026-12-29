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
is('a Loop beside a block', sets(part('p', 'land_loop', [0, 0, 0], [1, 1, 1], { thickness: 2 }), part('a', 'terrain_block', [15, 0, 0], [1, 2, 2])), 'ap');
is('Path Land beside a block, and one it only bends round', sets(part('p', 'vw_path_land', [0, 0, 0], [3, 1, 1], { $band: { pts: [[-14, 0], [0, 10], [14, 0]], closed: false, curve: 'smooth', s: 17 } }), part('a', 'terrain_block', [0, 0, 5.9]), part('b', 'terrain_block', [0, 0, -9.5], [0.5, 1, 0.8])), 'pa'.split('').sort().join(''));
is('Strata beside Stepped', sets({ ...trough, props: { ...UP, sides: 'strata' } }, deck), '');
is('Strata beside Strata', sets({ ...trough, props: { ...UP, sides: 'strata' } }, { ...deck, props: { sides: 'v1' } }), 'ap');
is('covered in grass', sets({ ...trough, props: { ...UP, sides: 'covered' } }, deck), '');
is('switched off', sets({ ...trough, props: { ...UP, join: 'off' } }, deck), '');
is('a Pipe that is a planet', sets({ ...trough, props: { ...UP, planet: true } }, deck), '');

// An arch that dips through a lawn at whatever height just goes in there: a filler at that spot stood up out of the grass as a brown spike. (Along level land there still is one: the next checks)
{ const { placePipe } = await import('../../../src/terrain/pipeLand.js'); let n = 0, first = ''; for (const size of [[24, 10, 8], [12, 5, 26], [14, 14, 8]]) for (const corners of [0, 60, 100]) for (let h = 0.3; h < size[1]; h += 0.05) {
    const lawn = { x: 0, z: 0, far: 60, inside: (x, y) => y < h }, p = placePipe({ size, shape: { kind: 'pipe', props: { ...ARCH, thickness: 1.2, corners } }, pos: [0, 0, 0] }).meet([lawn]); const side = p.fills.filter((f) => !f.end && f.full[1] - f.full[0] < p.round.r); if (side.length) { n += side.length; first ||= `${size} corners ${corners} lawn at ${h.toFixed(2)}`; } }
  ok(n === 0, 'an arch that dips through a lawn: no filler beside it', n ? `${n}, first: ${first}` : ''); }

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

// A Pipe that goes through other land hollows it out. What can be seen of it and what is solid are the same, he can walk through, and the land closes again once the Pipe is gone
const TUBE = { thickness: 1 }, THIN = { ...ARCH, thickness: 1 }, TROUGH = { ...UP, thickness: 1 }, ray = new THREE.Raycaster();
function apart(w) { // rays from all round and from inside: how much of what they meet is seen in one place and solid in another
  const roots = [...w.entities].filter((e) => e.part && registry.getDef(e.part.type)?.joins && e.object3D).map((e) => e.object3D), list = []; for (const r of roots) { r.updateMatrixWorld(true); r.traverse((m) => { if (m.isMesh && m.name !== 'grass-blades') list.push(m); }); }
  let n = 0, off = 0, first = ''; const shoot = (o, d) => { ray.set(o, d); ray.far = 40; const v = ray.intersectObjects(list, false)[0]?.distance ?? 40, c = w.col.raycast(o, d, 40)?.dist ?? 40; if (v === 40 && c === 40) return; n++; const slant = 0.35; if (Math.abs(v - c) > slant) { const p = o.clone().addScaledVector(d, Math.min(v, c)); if ([[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].some(([a, b]) => { const side = new THREE.Vector3(-d.z, 0, d.x).normalize(), up = new THREE.Vector3(0, 1, 0), q = o.clone().addScaledVector(side.lengthSq() ? side : new THREE.Vector3(1, 0, 0), a).addScaledVector(Math.abs(d.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : up, b); ray.set(q, d); const V = ray.intersectObjects(list, false)[0]?.distance ?? 40, C = w.col.raycast(q, d, 40)?.dist ?? 40; return Math.abs(V - c) <= slant || Math.abs(C - v) <= slant; })) return; off++; first ||= `${p.toArray().map((x) => x.toFixed(1))} seen ${v.toFixed(1)}, solid ${c.toFixed(1)}`; } };
  for (let i = 0; i < 26; i++) for (let j = 0; j < 14; j++) { const x = -13 + i + 0.31, y = 0.33 + j; shoot(new THREE.Vector3(x, y, 20), new THREE.Vector3(0, 0, -1)); shoot(new THREE.Vector3(x, y, -20), new THREE.Vector3(0, 0, 1)); shoot(new THREE.Vector3(20, y, x), new THREE.Vector3(-1, 0, 0)); }
  for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) shoot(new THREE.Vector3(-13 + i + 0.31, 16, -13 + j + 0.27), new THREE.Vector3(0, -1, 0));
  for (const z of [-7, -3.3, 0.4, 4.1, 7.2]) for (let i = 0; i < 24; i++) for (const lean of [-0.4, 0, 0.4]) { const a = i / 24 * Math.PI * 2; shoot(new THREE.Vector3(0.1, 3.1, z), new THREE.Vector3(Math.cos(a), Math.sin(a), lean).normalize()); }
  return { share: off / Math.max(1, n), n, first };
}
const HILL = { dome: 50 }, world = async (parts) => { const w = await makeWorld({ name: 'hollow', version: 1, settings: { killY: -90 }, parts: [part('start', 'start', [0, 60, 0]), ...parts] }); for (let i = 0; i < 3; i++) w.update(1 / 60); return w; };
const GROUND = part('g', 'terrain_block', [0, -1, 0], [6, 1, 6]), hollows = {
  'a tube through a Hill': [part('p', 'land_pipe', [0, 0, 0], [0.5, 0.5, 1.7], TUBE), part('a', 'land_hill', [0, 0, 0], [2, 4, 2], HILL)],
  'an arch through a Hill, turned': [GROUND, part('p', 'land_pipe', [0, -0.5, 0], [0.7, 0.6, 1.5], THIN, 25), part('a', 'land_hill', [0, 0, 0], [2, 4, 1.8], { dome: 100 })],
  'a short tube through a block': [part('p', 'land_pipe', [0, 1, 0], [0.5, 0.5, 0.8], TUBE), part('a', 'terrain_block', [0, 0, 0], [2, 11, 2])],
  'a trench through a block, turned': [part('p', 'land_pipe', [0, 1, 0], [0.7, 0.4, 1.1], TROUGH, 20), part('a', 'terrain_block', [0, 0, 0], [2, 9, 2])],
  'a cave in a Hill': [part('p', 'land_pipe', [0, 0, 8], [0.5, 0.5, 0.8], TUBE), part('a', 'land_hill', [0, 0, 0], [2, 4, 2], HILL)],
  'a tube through a Slope': [part('p', 'land_pipe', [0, 0, -3], [0.4, 0.4, 1.3], TUBE, 90), part('a', 'land_slope', [0, 0, 0], [2, 3, 2])],
  'a tube through climbing Path Land': [part('p', 'land_pipe', [0, 0, 0], [0.45, 0.45, 1.4], TUBE), part('a', 'vw_path_land', [0, 0, 0], [3, 4, 2.5], { rise: 3, $band: { pts: [[-20, 0], [-6, -3], [6, 3], [20, 0]], closed: false, curve: 'smooth', s: 21 } })],
  'a tube through Drawn Land': [part('p', 'land_pipe', [0, 0, 0], [0.45, 0.45, 1.4], TUBE), part('a', 'land_drawn', [0, 0, 0], [1, 5, 1], { poly: [[-9, -6], [2, -8], [9, -3], [5, 0], [9, 6], [-2, 8], [-8, 4], [-5, 0]] })],
  'a tube through a Ring': [part('p', 'land_pipe', [0, 0, 0], [0.5, 0.5, 1.6], TUBE), part('a', 'land_ring', [0, 0, 0], [1.2, 5, 1.2])],
};
for (const [name, parts] of Object.entries(hollows)) {
  const w = await world(parts), r = apart(w); ok(r.share < 0.01, `${name}: solid where it is seen, and nowhere else`, `${(r.share * 100).toFixed(1)}% of ${r.n} apart ${r.first}`);
  const yaw = (parts.find((p) => p.id === 'p').yaw || 0) * Math.PI / 180, mid = parts.find((p) => p.id === 'p').pos, along = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), from = new THREE.Vector3(mid[0], Math.max(mid[1], 0) + 2.4, mid[2]).addScaledVector(along, 13), d = w.col.raycast(from, along.clone().negate(), 26)?.dist ?? 26;
  if (/cave/.test(name)) ok(d > 18 && d < 20.5, `${name}: it ends in a wall`, d.toFixed(1)); else if (/short/.test(name)) ok(Math.abs(d - 5) < 0.2, `${name}: it takes nothing beyond its own ends, so the block's walls are whole`, d.toFixed(1)); else ok(d === 26, `${name}: the way through is open`, d.toFixed(1));
  if (!/cave|Slope/.test(name)) { const p = w.player, I = stubInput(); setInput(w, I); p.invincible = true; p.pos.copy(from).addScaledVector(along, -13 + 3.5 * parts.find((p) => p.id === 'p').scale[2]); p.pos.y = mid[1] + 2; p.vel.set(0, 0, 0); p.setState('fall'); const was = p.pos.clone().sub(new THREE.Vector3(...mid)).dot(along); p._wish = () => ({ x: -along.x, z: -along.z, mag: 1 }); let now = was; for (let i = 0; i < 240 && now > -was; i++) { w.update(1 / 60); now = p.pos.clone().sub(new THREE.Vector3(...mid)).dot(along); } ok(now <= -was, `${name}: Lad runs through`, `from ${was.toFixed(1)} to ${now.toFixed(1)}`); }
  w.despawn(w.byId.get('p')); for (let i = 0; i < 5; i++) w.update(1 / 60); const shut = w.col.raycast(from, along.clone().negate(), 26)?.dist ?? 26, e = w.byId.get('a'); ok(shut < 20 && e.colliders.length === 1, `${name}: whole again without the Pipe`, `${shut.toFixed(1)}, ${e.colliders.length} solid`); w.dispose?.();
}

// The same joints and tunnels on a kart, a mount and a ball
for (const ride of ['kart_racer', 'fern_raptor_mount', 'ride_ball']) for (const [name, parts, from, dir, to, level] of [
  ['along two arches end to end', [part('p', 'land_pipe', [0, 0, 0], [1, 1, 1], ARCH), part('q', 'land_pipe', [0, 0, 16], [1, 1, 1], ARCH)], [0, 14.2, -4], [0, 1], 18, 14],
  ['off a deck over the rim of a half-pipe', [part('p', 'land_pipe', [0, 0, 0], [2, 1, 1.5], UP), part('a', 'terrain_block', [20, 0, 0], [1.5, 14, 3])], [22, 14.2, 0], [-1, 0], 16, 14],
  ['through a Hill', [GROUND, part('p', 'land_pipe', [0, -0.5, 0], [0.8, 0.7, 1.5], THIN), part('a', 'land_hill', [0, 0, 0], [2, 5, 1.8], { dome: 60 })], [0, 0.2, 16], [0, -1], 15, 0]]) {
  const w = await world([...parts, part('k', ride, from, [1, 1, 1], {}, Math.atan2(dir[0], dir[1]) * 180 / Math.PI)]), p = w.player, I = stubInput(), k = w.byId.get('k'); setInput(w, I); p.invincible = true; p.pos.set(from[0], from[1] + 0.5, from[2]); p.vel.set(0, 0, 0); p.mount(k);
  for (let i = 0; i < 40; i++) w.update(1 / 60); const s0 = k.pos.x * dir[0] + k.pos.z * dir[1], y0 = k.pos.y; const steer = () => { if (ride === 'kart_racer') { I.move.z = 1; return; } // (the stick is told from the camera: try it, and see which way each half of it goes)
    const way = { ...p._wish({ ...I, move: { x: 0, z: 1 } }) }, side = { ...p._wish({ ...I, move: { x: 1, z: 0 } }) }; I.move.z = way.x * dir[0] + way.z * dir[1]; I.move.x = side.x * dir[0] + side.z * dir[1]; };
  let low = 0, high = 0, went = 0, on = p.mounted === k; for (let i = 0; i < 600 && went < to; i++) { steer(); w.update(1 / 60); went = k.pos.x * dir[0] + k.pos.z * dir[1] - s0; if (/rim/.test(name) && went > 7.5) continue; low = Math.min(low, k.pos.y - y0); high = Math.max(high, k.pos.y - y0); }
  ok(on && went >= to * 0.9 && high - low < 0.12, `${ride} ${name}`, `${on ? '' : 'not mounted, '}went ${went.toFixed(1)} m, up and down by ${(high - low).toFixed(3)}`); w.dispose?.(); }
console.log(bad ? `${bad} problems` : 'all ok'); process.exit(bad ? 1 : 0);
