// Land that meets other land, looked at closely from all round: nowhere can one look in between two pieces (into their insides or out at the sky),
// and nowhere do two walls lie on one another, which flickers in play. A ramp and the block it leads to have one edge of grass between them.
//   node dev/qa/successor/landJoints.test.mjs [name]
import { engine } from '../lib.mjs';
const { THREE } = await engine(); const { landGroup } = await import('../../../src/gfx/landBuilder.js'), only = process.argv[2];
let bad = 0; const ok = (good, name, note) => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const B = (size, x, z, more = {}) => ({ size, pos: [x, 0, z], turn: 0, ...more }), slope = (size, x, z, curve = 0, more = {}) => B(size, x, z, { shape: { kind: 'slope', curve }, ...more }), ground = { size: [60, 3, 60], pos: [0, -3, 0], turn: 0 };
// what lies in it, and the places to look at: [x, y, z]
const sets = {
  'steps beside a block': [[1, 2, 3, 4].map((h) => B([5, h, 4], 4.5, 14 - 4 * h)).concat(B([8, 4, 8], -2, 7)), [[2, 3, 3], [2, 2.6, 3], [2, 1.7, 3], [2, 2, 8], [2, 1, 11], [2, 3, 0], [7, 3, 0], [7, 2, 4], [7, 1, 8]]],
  'a ramp as wide as its block': [[B([8, 3, 5], 0, -2.5), slope([8, 3, 8], 0, 4)], [[4, 3, 0], [-4, 3, 0], [4, 1.5, 0], [-4, 1.5, 0]]],
  'a ramp pushed in a little': [[B([8, 3, 8], 0, -4), slope([6, 3, 7], -1, 3.4)], [[2, 3, 0], [-4, 3, 0], [2, 1.5, 0]]],
  'a steep ramp, half a metre in': [[B([15, 5, 12], 0, -6), slope([4, 5, 5], -5, 2.4)], [[-3, 5, 0], [-7, 5, 0], [-3, 2.5, 0]]],
  'a curved ramp': [[B([10, 4, 6], 0, -3), slope([5, 4, 9], 1, 4.45, 1)], [[3.5, 4, 0], [-1.5, 4, 0]]],
  'a lower block turned against a higher one': [[B([8, 3, 8], 0, 0), B([8, 2, 8], 7, 3, { turn: 0.49 })], [[4, 2, 1], [4, 1.9, 4]]],
};
for (const [name, [list, places]] of Object.entries(sets)) for (const turn of [0, 0.6]) { if (only && !name.includes(only)) continue;
  const c = Math.cos(turn), s = Math.sin(turn), there = (x, z) => [x * c + z * s, -x * s + z * c], g = landGroup([ground, ...list.map((b) => { const [x, z] = there(b.pos[0], b.pos[2]); return { ...b, pos: [x, b.pos[1], z], turn: b.turn + turn }; })]), meshes = [];
  g.updateMatrixWorld(true); g.children.forEach((part, k) => part.traverse((m) => { if (!m.isMesh || m.name === 'grass-blades') return; m.userData = { k, turf: !!m.material.name?.includes('grass') || m === part.children[0] }; m.material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); meshes.push(m); }));
  let inside = 0, twice = 0, n = 0, where = ''; const seed = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }; let q = 0;
  for (const [px, py, pz] of places) { const [x, z] = there(px, pz); for (let i = 0; i < 700; i++) { const a = seed(q++) * 2 * Math.PI, e = 0.05 + seed(q++) * 0.9, to = new THREE.Vector3(x + (seed(q++) - 0.5) * 0.6, py + (seed(q++) - 0.7) * 0.6, z + (seed(q++) - 0.5) * 0.6), d = new THREE.Vector3(-Math.cos(a) * Math.cos(e), -Math.sin(e), -Math.sin(a) * Math.cos(e)), from = to.clone().addScaledVector(d, -3);
      if (list.some((b) => { const u = from.x * c - from.z * s - b.pos[0], v = from.x * s + from.z * c - b.pos[2], C = Math.cos(b.turn), S = Math.sin(b.turn); return Math.abs(u * C - v * S) < b.size[0] / 2 + 0.2 && Math.abs(u * S + v * C) < b.size[2] / 2 + 0.2 && from.y < b.size[1] + 0.05; })) continue; // (from inside land)
      const hits = new THREE.Raycaster(from, d).intersectObjects(meshes, false), h = hits[0]; if (!h) continue; n++; const back = (t) => t.face.normal.dot(d) > 1e-3; const seen = hits.find((t) => !back(t)); if (back(h) && !(seen && seen.distance - h.distance < 0.25)) { inside++; if (process.env.SAY) console.log('in', from.toArray().map((t) => t.toFixed(2)).join(), h.point.toArray().map((t) => t.toFixed(2)).join(), h.object.userData.k, h.object.userData.turf); where ||= h.point.toArray().map((t) => t.toFixed(2)).join(); continue; } if (back(h)) continue;
      if (hits.some((t) => t !== h && t.distance - h.distance < 0.0015 && !back(t) && t.object.userData.k !== h.object.userData.k && !(t.object.userData.turf && h.object.userData.turf) && Math.abs(t.face.normal.dot(h.face.normal)) > 0.98)) { twice++; where ||= h.point.toArray().map((t) => t.toFixed(2)).join(); } } }
  ok(!inside && twice < 2, `${name}, turned ${Math.round(turn * 57.3)}:`, `${n} looks, ${inside} go in between, ${twice} meet two walls at once ${where}`);
}
// Seen from above, only the land itself is there: nothing comes up out of the ground past the foot of a ramp, no scrap of grass sticks out at a corner
const { placeAll } = await import('../../../src/terrain/landShapes.js'), GRASSY = ['top', 'front', 'back', 'left', 'right'], ramps = [[0, 3], [0.5, 4], [1, 3], [0, 8], [0, 0.8], [0.5, 1]].map(([curve, high], i) => slope([8, high, 8], -32 + 13 * i, 0, curve));
const above = { 'the feet of ramps': [ramps, ramps.flatMap((r) => [-4, 4].map((x) => [r.pos[0] + x, 4])), 0], 'walls of grass that meet': [[B([8, 5, 8], 32, -197, { grass: GRASSY }), B([8, 3, 7], 39, -194, { turn: 28 * Math.PI / 180, grass: GRASSY }), slope([6, 5, 5], 32, -190.6, 0, { grass: ['top', 'left', 'right', 'back'] })], [[35, -193], [35, -192.6], [29, -193], [36, -196.3]], 0],
  'walls of grass in steps': [[B([8, 4, 8], 0, 0, { grass: GRASSY }), B([8, 2, 6], 0, 7, { grass: GRASSY }), B([5, 2, 5], 6.5, 1, { grass: GRASSY })], [[-4, 4], [4, 4], [4, 3.5], [4, -1.5]], 0] };
for (const [name, [list, places]] of Object.entries(above)) { if (only && !name.includes(only)) continue;
  const all = [{ ...ground, size: [160, 3, 460] }, ...list], g = landGroup(all), land = placeAll(all), meshes = [], ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), V = new THREE.Vector3(); let n = 0, out = 0, dark = 0, where = ''; g.updateMatrixWorld(true);
  g.traverse((m) => { if (m.isMesh && m.name !== 'grass-blades') { m.material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); meshes.push(m); } }); const feet = name.includes('feet');
  for (const [px, pz] of places) for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) { const x = px + i * 0.02 + 0.003, z = pz + j * 0.02 + 0.004, by = land.slice(1).filter((p) => p.plan(x, z) < (feet ? 0.17 : 0.012)); if (feet ? z < pz + 0.02 : by.length) continue; n++;
    ray.set(V.set(x, 20, z), down); const h = ray.intersectObjects(meshes, false)[0], c = h.object.geometry.attributes.color, shade = Math.min(...[h.face.a, h.face.b, h.face.c].map((k) => c.getX(k)));
    const soft = feet ? ray.set(V.set(px > list.find((r) => Math.abs(r.pos[0] - px) < 5).pos[0] ? px - 2 : px + 2, 20, z), down) || ray.intersectObjects(meshes, false)[0].point.y : 0; // (the grass is rounded into the ground at the foot: as high there as in the middle of the ramp)
    if (h.point.y > soft + 0.01) { out++; where ||= h.point.toArray().map((t) => t.toFixed(2)).join(); } else if (shade < 0.9) { dark++; where ||= h.point.toArray().map((t) => t.toFixed(2)).join(); } }
  ok(!out && !dark, `${name}, from above:`, `${n} places beside the land, ${out} with something sticking out, ${dark} dark ${where}`); }
// One wall that two blocks of different depth make together is one plain wall: nothing stands out of it where they meet. A slab under the corner of others has a plain
// corner, without scraps at its top. And from below one cannot look up between two blocks that end at the same height beside a deeper one
{ const shot = (list) => { const g = landGroup(list), meshes = []; g.updateMatrixWorld(true); g.traverse((m) => { if (m.isMesh && m.name !== 'grass-blades') { m.material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); meshes.push(m); } }); return (from, to, far = 50) => { const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a).normalize(); return new THREE.Raycaster(a, d, 0, far).intersectObjects(meshes, false)[0]; }; };
  const A = (size, x, y, z) => ({ size, pos: [x, y, z], turn: 0 });
  if (!only || 'one wall'.includes(only)) { const look = shot([A([44, 4, 16], 0, -4, 22), A([8, 12, 10], -18, -12, 35), slope([9, 3, 9], 9, 22)]); let n = 0, out = 0, where = '';
    for (const side of [-1, 1]) for (let y = -3.3; y < -0.5; y += 0.07) for (let z = 29.7; z < 30.35; z += 0.013) { const h = look([-22.6, y, z + side * 0.9], [-22, y, z]); n++; if (!h || Math.abs(h.face.normal.z) > 0.3) { out++; where ||= h ? h.point.toArray().map((t) => t.toFixed(2)).join() : 'nothing there'; } }
    ok(!out, 'one wall of two blocks:', `${n} looks, ${out} meet something that stands out of it ${where}`); }
  if (!only || 'a slab under others'.includes(only)) { const look = shot([A([8, 4, 28], -18, -4, 0), A([8, 4, 28], 18, -4, 0), A([44, 4, 10], 0, -4, -19), A([44, 4, 16], 0, -4, 22), A([28, 2, 28], 0, -5, 0), A([8, 12, 30], 18, -12, 45), A([40, 4, 54], 42, -4, 3), slope([9, 3, 9], 9, 22)]); let n = 0, out = 0, slit = 0, where = '';
    for (const [x, z] of [[-14, 14], [14, 14], [-14, -14]]) for (let i = -25; i <= 25; i++) for (let j = 0; j <= 40; j++) { const u = Math.sign(x), v = Math.sign(z), h = look([x + u * 1.2, -4.9, z + v * 1.2], [x + (u * v) * -i * 0.012, -4.5 + j * 0.02, z + i * 0.012]); if (!h) continue; n++; const q = h.face.normal; if (Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z)) < 0.97 && Math.abs(q.x) > 0.2 && Math.abs(q.z) > 0.2) { out++; where ||= h.point.toArray().map((t) => t.toFixed(2)).join(); } }
    for (let i = 0; i < 1500; i++) { const z = 15 + i * 0.0097; const h = look([16, -4.45, 12], [22 + (i % 30) * 0.02 - 0.3, -4, z]); if (!h || h.point.y > -3.95) slit++; }
    ok(!out && !slit, 'a slab under others:', `${n} looks at its corners, ${out} meet a scrap ${where}, ${slit} of 1500 go up between two undersides`); } }
console.log(bad ? `${bad} problems` : 'all ok'); process.exit(bad ? 1 : 0);
