// The Fence: four kinds along any line, free or as a carpet, on flat land, over a hill and round a planetoid; and what older levels hold.
import * as THREE from 'three';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { sortPieces } = await import('../../../src/systems/pieceEra.js'), { LOOKS } = await import('../../../src/successor/models/pieces/garden_fence.js'), def = registry.getDef('garden_fence');
let bad = 0, n = 0; const check = (what, ok, saw = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } };
const part = (id, type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale, props }), near = (a, b, d = 0.02) => a.every((v, i) => Math.abs(v - b[i]) <= d);
// ---- older levels
const level = (from, scale, props = {}) => sortPieces({ version: 1, settings: { pieces: { v: 12, from } }, parts: [part('f', 'fence', [0, 0, 0], props, scale)] }, () => false).parts[0];
check('a legacy level keeps its fence', level('legacy', [3, 1, 1]).type === 'fence');
const old = level('successor', [3, 1.5, 1], { $look: { palette: { fff3dc: '#3366ff' } } });
check('a level made here gets the new fence, as long and as high', old.type === 'garden_fence' && near(old.props.pts[0], [-3, 0, 0]) && near(old.props.pts[1], [3, 0, 0]) && old.props.height === 1.5 && old.props.lay === 'free' && near(old.scale, [1, 1, 1]) && old.props.$look.palette.paint === '#3366ff', JSON.stringify(old));
// ---- by itself: the outline is what is drawn, also stretched
const box = (o) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return [b.min.toArray(), b.max.toArray()]; };
const lines = { straight: { pts: [[-3, 0, 0], [3, 0, 0]] }, bends: { pts: [[-5, 0, 2], [-2, 0, -1.5], [2, 0, 1.5], [5, 0, -2]] }, yard: { pts: [[-3, 0, -2], [3, 0, -2], [3, 0, 2], [-3, 0, 2]], closed: true, nodes: [0, 1, 2, 3].map(() => ({ sharp: true })) }, rise: { pts: [[-4, 0, 0], [0, 1.5, 0], [4, 2, 0]] } };
for (const look of LOOKS) for (const [name, l] of Object.entries(lines)) for (const scale of [[1, 1, 1], [2, 1.5, 0.7]]) {
  const p = part('f', 'garden_fence', [0, 0, 0], { look, lay: 'free', height: 1.2, ...l }, scale), g = new THREE.Group(); g.scale.set(...scale); g.add(def.buildMesh(p, null)); const [a, b] = box(g), s = def.sizeFor(p), c = def.baseFor(p), lo = [0, 1, 2].map((k) => (c[k] - (k === 1 ? 0 : s[k] / 2)) * scale[k]), hi = [0, 1, 2].map((k) => (c[k] + (k === 1 ? s[k] : s[k] / 2)) * scale[k]);
  check(`${look} ${name} ${scale}: the outline fits`, [0, 1, 2].every((k) => Math.abs(hi[k] - b[k]) < 0.45 && Math.abs(a[k] - lo[k]) < 0.45), JSON.stringify([a, b, lo, hi].map((x) => x.map((v) => +v.toFixed(2)))));
  check(`${look} ${name}: every number is one`, g.children[0].children.every((m) => m.geometry.attributes.position.array.every(Number.isFinite) && m.geometry.attributes.normal.array.every(Number.isFinite)));
}
{ let t = 0, d = 0; for (const look of LOOKS) { t = 0; d = 0; def.buildMesh(part('f', 'garden_fence', [0, 0, 0], { look })).traverse((m) => { if (m.isMesh) { d++; t += m.geometry.attributes.position.count / 3; } }); check(`${look}: cheap`, t < 1000 && d <= 2, [t, d]); } }
// ---- in play. Lad runs at it from both sides and never gets through; walking on along it does not catch him
const flat = part('g', 'terrain_block', [0, -2, 0], {}, [30, 2, 30]);
async function run(parts, from, move, s = 2.5) { const w = await makeWorld({ version: 1, settings: {}, parts: [part('s', 'start', from), ...parts] }), I = stubInput(); setInput(w, I); for (let i = 0; i < 20; i++) w.update(1 / 60); I.move.x = move[0]; I.move.z = move[1]; const cam = w.ctx.camera || w.camera; const P = [w.player.pos.toArray()]; for (let i = 0; i < s * 60; i++) { w.update(1 / 60); P.push(w.player.pos.toArray()); } return { w, P, e: w.entities.find((x) => x.part?.type === 'garden_fence') }; }
for (const look of LOOKS) for (const lay of ['free', 'carpet']) for (const yaw of [0, 30, 90]) {
  const f = part('f', 'garden_fence', [0, 0, 0], { look, lay, pts: [[-14, 0, 0], [14, 0, 0]] }, [1, 1, 1], yaw), a = yaw * Math.PI / 180, nrm = [Math.sin(a), Math.cos(a)], sides = [];
  for (const side of [1, -1]) { const w = await makeWorld({ version: 1, settings: {}, parts: [part('s', 'start', [nrm[0] * 3 * side, 0.1, nrm[1] * 3 * side]), flat, f] }); for (let i = 0; i < 20; i++) w.update(1 / 60);
    let least = 9; for (let i = 0; i < 120; i++) { w.player.vel.x = -nrm[0] * 7 * side; w.player.vel.z = -nrm[1] * 7 * side; w.update(1 / 60); const q = w.player.pos; least = Math.min(least, (q.x * nrm[0] + q.z * nrm[1]) * side); } sides.push(least); }
  check(`${look}, ${lay}, turned ${yaw}: it stops him`, sides.every((d) => d > 0.2 && d < 1.2), sides.map((d) => d.toFixed(2)));
}
// along it, leaning into it: the posts, which stand out a little, do not hold him up
for (const look of LOOKS) for (const yaw of [0, 30]) {
  const a = yaw * Math.PI / 180, nrm = [Math.sin(a), Math.cos(a)], t = [Math.cos(a), -Math.sin(a)], w = await makeWorld({ version: 1, settings: {}, parts: [part('s', 'start', [nrm[0] - t[0] * 9, 0.1, nrm[1] - t[1] * 9]), flat, part('f', 'garden_fence', [0, 0, 0], { look, lay: 'free', pts: [[-14, 0, 0], [14, 0, 0]] }, [1, 1, 1], yaw)] }); for (let i = 0; i < 20; i++) w.update(1 / 60);
  let slow = 9, was = null; for (let i = 0; i < 100; i++) { w.player.vel.x = t[0] * 6 - nrm[0] * 3; w.player.vel.z = t[1] * 6 - nrm[1] * 3; w.update(1 / 60); const s = w.player.pos.x * t[0] + w.player.pos.z * t[1]; if (i > 15 && i % 6 === 0) { if (was !== null) slow = Math.min(slow, (s - was) * 10); was = s; } }
  check(`${look}, turned ${yaw}: he slides along it`, slow > 2.5, slow.toFixed(2));
}
// ---- a carpet over a hill: it stands on the land everywhere, plumb
const hill = part('h', 'land_hill', [0, -0.1, 0], {}, [1.5, 1, 1.5]);
for (const look of LOOKS) {
  const { w, e } = await run([flat, hill, part('f', 'garden_fence', [0, 0, 0], { look, lay: 'carpet', pts: [[-12, 0, 0.5], [12, 0, 0.5]] })], [0, 0.1, 9], [0, 0], 0.1), g = e.object3D, [a, b] = box(g), top = w.collision?.groundAt?.(0, 0.5);
  check(`${look}: up over a hill`, b[1] > 2.5 && a[1] < 0.2 && a[1] > -0.6, JSON.stringify([a, b])); check(`${look}: its solids go with it`, e.colliders.length > 6 && Math.max(...e.colliders.map((c) => c.maxY ?? 0)) > 2.3, [e.colliders.length, Math.max(...e.colliders.map((c) => c.maxY ?? 0))]);
}
// ---- right round a planetoid
for (const look of LOOKS) {
  const R = 6, planet = part('p', 'gravity_planetoid', [0, 0, 0], {}, [3, 3, 3]), sz = registry.getDef('gravity_planetoid').size, r = sz[0] * 3 / 2, pts = Array.from({ length: 8 }, (_, i) => { const t = i / 8 * Math.PI * 2; return [Math.sin(t) * r, r + Math.cos(t) * r, 0]; });
  const { e } = await run([planet, part('f', 'garden_fence', [0, 0, 0], { look, lay: 'carpet', closed: true, pts })], [0, 2 * r + 0.5, 3], [0, 0], 0.1), [a, b] = box(e.object3D);
  check(`${look}: right round a planetoid`, a[1] < -0.7 && b[1] > 2 * r + 0.7 && a[0] < -r - 0.7 && b[0] > r + 0.7 && b[2] - a[2] < 1, JSON.stringify([a, b, r])); check(`${look}: solid all the way round`, e.colliders.length > 8 && Math.min(...e.colliders.map((c) => c.minY ?? 0)) < -0.5, e.colliders.length);
}
// whole wherever the planetoid is: on a slanted way down to it, land at the edge of a search cell must not be missed
{ const r = 4.8, seen = new Set(); for (const x of [0, 1.3, 2.7, -45, -135, 45]) for (const y of [20, 21.9]) { const { e } = await run([part('p', 'gravity_planetoid', [x, y, 2 * x], {}, [0.6, 0.6, 0.6]), flat, part('f', 'garden_fence', [x, y, 2 * x], { look: 'link', lay: 'carpet', closed: true, pts: Array.from({ length: 8 }, (_, i) => [Math.sin(i * Math.PI / 4) * r, r + Math.cos(i * Math.PI / 4) * r, 0]) })], [0, 0.1, 9], [0, 0], 0.05); let posts = 0; e.object3D.traverse((m) => { if (m.isMesh) posts += m.geometry.attributes.position.count; }); seen.add(posts); }
  check('round a small planetoid without a gap, wherever it is', seen.size === 1, [...seen]); }
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
