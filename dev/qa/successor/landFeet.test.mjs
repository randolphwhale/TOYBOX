// Check: what land looks like where it meets other land, for faults that were seen in play once. Run: node dev/qa/successor/landFeet.test.mjs
//   the foot of round land is lit evenly all round (no pleats), the painting on a lip of grass is not stretched, no edge of grass is torn open,
//   a wall of a path keeps its own look round a tight bend, and a Pipe takes away nothing beyond its ends and keeps its own floor
import { engine } from '../lib.mjs';
const { THREE } = await engine(); const { landGroup, facesOf } = await import('../../../src/gfx/landBuilder.js'), { placeAll } = await import('../../../src/terrain/landShapes.js');
let bad = 0; const ok = (good, name, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const ground = { size: [40, 3, 40], pos: [0, -3, 0], turn: 0, seed: 'g' }, land = (size, shape, more = {}) => ({ size, pos: [0, 0, 0], turn: 0, seed: 's', ...(shape ? { shape } : {}), ...more });
const meshes = (g) => { const out = []; g.updateMatrixWorld(true); g.traverse((m) => { if (m.isMesh && m.name !== 'grass-blades') out.push(m); }); return out; };

// ---- the light at one height above the ground, all round a foot
for (const [name, size, shape] of [...[[12, 3, 0.5], [12, 5, 0.5], [12, 6, 1], [8, 10, 0.6], [9, 6, 0.7], [8, 2.5, 0.4], [3, 1, 0], [2, 1, 1]].map(([w, h, dome]) => [`hill ${w} wide, ${h} high, dome ${dome}`, [w, h, w], { kind: 'hill', dome }]),
  ...[[13, 4, 1], [13, 3, 0.8]].map(([w, h, round]) => [`ring ${w} wide, ${h} high, round ${round}`, [w, h, w], { kind: 'ring', band: 4, round }])]) for (const on of [false, true]) {
  const g = landGroup([...(on ? [ground] : []), land(size, shape)]), list = meshes(g); list.forEach((m) => { m.material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); }); let worst = 0;
  for (const y of [0.06, 0.15, 0.3]) { const seen = []; for (let k = 0; k < 144; k++) { const a = (k + 0.3) / 144 * 2 * Math.PI, d = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)), hit = new THREE.Raycaster(new THREE.Vector3(-d.x * 30, y, -d.z * 30), d).intersectObjects(list, false)[0]; if (!hit) continue;
      const { a: i, b: j, c: l } = hit.face, N = hit.object.geometry.attributes.normal, P = hit.object.geometry.attributes.position, V = (at, q) => new THREE.Vector3().fromBufferAttribute(at, q), w = THREE.Triangle.getBarycoord(hit.point, V(P, i), V(P, j), V(P, l), new THREE.Vector3()), n = V(N, i).multiplyScalar(w.x).addScaledVector(V(N, j), w.y).addScaledVector(V(N, l), w.z); seen.push(Math.atan2(n.y, -n.dot(d)) * 180 / Math.PI); }
    const mean = seen.reduce((a, b) => a + b, 0) / seen.length; worst = Math.max(worst, ...seen.map((v) => Math.abs(v - mean))); }
  ok(worst < 5, `${name}${on ? ', on grass' : ''}: lit evenly round its foot`, `${worst.toFixed(1)} degrees`);
}

// ---- edges of grass: torn open, and how far the painting is stretched
for (const [name, piece, [gx, gy, gz] = [0, 0, 0]] of [['curved slope in a level', land([10, 7, 18], { kind: 'slope', curve: 1 }), [-24, 0, -4]], ['slope', land([8, 3, 8], { kind: 'slope' })], ['narrow slope', land([2, 2, 6], { kind: 'slope' })], ['curved slope', land([10, 7, 18], { kind: 'slope', curve: 1 })], ['hill', land([12, 3, 12], { kind: 'hill', dome: 0 })]]) {
  const g = landGroup([gx ? { size: [64, 3, 50], pos: [gx, gy - 3, gz], turn: 0, seed: 'g' } : ground, piece]), top = g.children[1].children[0], P = top.geometry.attributes.position, I = top.geometry.index, [w, , d] = piece.size;
  if (/slope/.test(name)) { const list = meshes(g), grass = list.filter((m) => m === g.children[0].children[0] || m === top); let holes = 0, n = 0; list.forEach((m) => { m.material = new THREE.MeshBasicMaterial(); }); // (seen from its front alone, as in play)
    for (const k of [-1, 1]) for (let z = d / 2 - 0.02; z > d / 2 - Math.min(d * 0.4, 3.2); z -= 0.02) for (const x of [0.14, 0.07, 0.03, 0]) for (const [a, h] of [[1, 0.35], [0.3, 0.35]]) { const at = new THREE.Vector3(k * (w / 2 - x), piece.shape.curve ? 7 * ((t) => t * t * (3 - 2 * t))(0.5 - z / d) : piece.size[1] * (0.5 - z / d), z), way = new THREE.Vector3(k * a, -h, -0.8).normalize(), hit = new THREE.Raycaster(at.clone().addScaledVector(way, -1.5), way, 0, 1.75).intersectObjects(list, false)[0]; if (!hit) continue; n++; if (!grass.includes(hit.object)) holes++; }
    ok(n > 100 && !holes, `${name}: its edge is whole, seen from over it`, `${holes} of ${n} looks go through`); }
  if (/slope/.test(name)) { const U = top.geometry.attributes.uv; let most = 1; for (let i = 0; i < I.count; i += 3) for (let q = 0; q < 3; q++) { const a = I.getX(i + q), b = I.getX(i + (q + 1) % 3), l = Math.hypot(P.getX(a) - P.getX(b), P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b)), across = Math.abs(P.getZ(a) - P.getZ(b)) < 0.01 * l && Math.min(Math.abs(P.getX(a)), Math.abs(P.getX(b))) > piece.size[0] / 2 - 0.02 && P.getY(b) > 0.6 && P.getY(a) > 0.6; if (across && l > 0.02) most = Math.max(most, l / 4 / Math.max(1e-6, Math.hypot(U.getX(a) - U.getX(b), U.getY(a) - U.getY(b)))); }
    ok(most < 1.6, `${name}: the painting on its lip is not stretched`, `${most.toFixed(2)} times`); }
}

// ---- a path that turns tighter than it is wide: every wall on one side of it is that side
{ const band = { pts: [[4, 4], [12, -2], [21, 4], [29, -1]], closed: false, curve: 'smooth', s: 15.413 }, list = [land([31, 4.5, 5], { kind: 'path', long: 30.8, wide: 5, band }, { grass: ['top', 'front'] })], [p] = placeAll(list), f = facesOf(p, list[0]), n = p.outline.length, is = p.outline.map((a, i) => { const b = p.outline[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z); return f.side((b.z - a.z) / l, -(b.x - a.x) / l, (a.x + b.x) / 2, (a.z + b.z) / 2); });
  const turns = is.filter((v, i) => v !== is[(i + 1) % n]).length; ok(turns === 2, 'a path with grass on one side, round a tight bend: one stretch of grass', `${turns / 2} stretches`); }

// ---- a Pipe through land
{ const pipe = (size, props, y = 0, turn = 0) => ({ size, pos: [0, y, 0], turn, shape: { kind: 'pipe', props } }), taken = (list, x, z) => list[0].hollows.some((h) => h.reach(x, z));
  for (const turn of [0, 0.44]) { const c = Math.cos(turn), s = Math.sin(turn), all = placeAll([land([30, 5, 24]), pipe([5, 4, 13], { opening: 100, openTo: 'up', thickness: 1, corners: 20 }, 2, turn)]); ok(taken(all, 0, 0), `half-pipe in a block, turned ${turn}: it is open along the Pipe`);
    ok(![-1, 1].some((k) => [6.6, 7.5, 9].some((z) => taken(all, k * z * s, k * z * c))), 'and whole beyond its ends'); }
  for (const deep of [0.6, 0.9, 1.1]) { const all = placeAll([land([60, 4, 60], null, { pos: [0, -4, 0] }), pipe([9, 8, 30], { thickness: 1 }, -deep)]), P = all[1]; let shows = 0; for (let z = -12; z <= 12; z += 2) { const y = all[0].hollows.map((h) => h.reach(0, z)).find(Boolean); if (!y && -0.2 > -deep + 1 - 0.1) shows++; } ok(P.pipe && !shows, `a closed Pipe ${deep} m down in the ground keeps its own floor`); } }
console.log(bad ? `${bad} problems` : 'all ok'); process.exit(bad ? 1 : 0);
