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
console.log(bad ? `${bad} problems` : 'all ok'); process.exit(bad ? 1 : 0);
