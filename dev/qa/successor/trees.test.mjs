// Trees and bushes: looks, height, climbing the trunk, leaves that let everything through, the burst of leaves, and old levels.
//   node dev/qa/successor/trees.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry, THREE } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { kit } = await import('../../../src/gfx/meshkit.js');
const tree = registry.getDef('tree'), bush = registry.getDef('bush'), LOOKS = ['tiers', 'cloud', 'bell'].flatMap((shape) => ['clumps', 'smooth'].map((leaves) => ({ shape, leaves })));
const part = (def, props = {}, s = 1) => ({ id: 'x', type: def.id, pos: [0, 0, 0], scale: [s, s, s], props });
const box = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };

// ---- models
for (const l of LOOKS) {
  const a = box(tree.buildMesh(part(tree, l), kit)), b = box(tree.buildMesh(part(tree, { ...l, height: 9 }), kit));
  assert(Math.abs(b.max.y - a.max.y - 5) < 0.01, 'height raises the crown by itself'); assert(Math.abs((b.max.x - b.min.x) - (a.max.x - a.min.x)) < 0.01, 'a taller tree is not wider');
  assert(a.min.y > -0.05 && a.max.y > 3.5 && a.max.y < 4.3, 'about 4 m tall');
  const c = tree.colliders(part(tree, l)).find((d) => d.climb === 'pole'), top = c.offset[1] + c.h;
  assert(Math.abs(top - a.max.y) < 0.12, `${l.shape} ${l.leaves}: the climb ends at ${top.toFixed(2)}, leaves end at ${a.max.y.toFixed(2)}`);
}
// painted leaves on the smooth trees: the texture runs on over every edge, at any size, so no leaf shape is cut in two. Only the middle of the underside is plain
for (const shape of ['tiers', 'cloud', 'bell']) for (const S of [1, 4]) tree.buildMesh(part(tree, { shape, leaves: 'smooth' }, S), kit).getObjectByName('crown').traverse((o) => { if (!o.isMesh) return; const { position: p, uv } = o.geometry.attributes, seen = new Map(); let shared = 0;
  for (let i = 0; i < p.count; i++) { const u = [uv.getX(i), uv.getY(i)]; if (u[0] < 0.02 && u[1] < 0.02) continue; assert(u.every((v) => v >= 0 && v <= 1), 'the texture does not repeat'); const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join(), w = seen.get(k); if (w) { shared++; assert(Math.hypot(u[0] - w[0], u[1] - w[1]) < 1e-3, `${shape}: the painted leaves jump at an edge`); } else seen.set(k, u); }
  assert(shared > 500); });
assert.equal(box(tree.buildMesh(part(tree, { height: 1 }), kit)).max.y.toFixed(3), box(tree.buildMesh(part(tree), kit)).max.y.toFixed(3)); // 4 m is the shortest
ok('six looks; height is separate from size');

// one Leaves colour moves every shade, and no design colour is left behind
{ const shades = (o) => { const s = new Set(); o.traverse((m) => { if (!m.isMesh) return; const c = m.geometry.attributes.color; for (let i = 0; i < c.count; i += 7) { const k = new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).multiply(m.material.color); s.add(k.g > k.r * 1.15 ? 'green' : k.b > k.r ? 'blue' : 'warm'); } }); return s; };
  const picked = tree.buildMesh(part(tree, { $look: { palette: { leaves: '#e8784a', trunk: '#6a5acd' } } }), kit);
  assert(!shades(picked).has('green'), 'orange leaves have no green shade left'); assert(shades(picked).has('blue')); assert.equal(tree.palette.length, 2);
  assert(!shades(bush.buildMesh(part(bush, { $look: { palette: { leaves: '#e8784a' } } }), kit)).has('green'), 'an orange bush has no green shade left'); assert.equal(bush.palette.length, 1); const b = box(bush.buildMesh(part(bush), kit)); assert(b.max.y < 1.25 && b.max.y > 0.8 && b.min.y > -0.15); ok('the palette colours cover every shade'); }

// old levels: pine and palm keep their models and solid shapes until their styles arrive
for (const v of ['pine', 'palm']) { const d = part(tree, { variant: v }); assert(tree.oldLook(d)); assert(!tree.colliders(d).some((c) => c.climb)); assert.equal(tree.sizeFor(d)[1], 4); }
assert(!tree.oldLook(part(tree, { variant: 'round' }))); ok('old pine and palm trees keep their models');

// ---- in play
function count(s) { const seen = { leaves: 0, sound: 0, at: [] }; s.w.ctx.particles.burst = (k, at) => { if (k === 'leaves') { seen.leaves++; seen.at.push([at.x, at.y, at.z, s.p.pos.y, s.p.pos.y + s.p.height]); } }; s.w.ctx.audio = { play: (k) => { if (k === 'rustle') seen.sound++; }, setListener() {} }; return seen; }
const attach = (s) => { s.settle(10); s.run(60, (f, p, i) => { i.move.z = p.climb ? 0 : 1; }); assert.equal(s.p.climb?.kind, 'pole', 'walks up to the trunk and holds on'); s.run(15); };
const orbit = {}, up = {};
for (const S of [1, 2, 4]) {
  const s = mkWorld([...flat(), P('tree', [0, 0, 0], { scale: [S, S, S] })], [0, 0.05, -4 - S], 0), seen = count(s), { p, inp } = s; attach(s);
  const bark = 0.26 * S, off = () => Math.hypot(p.pos.x, p.pos.z) - bark; s.run(200, () => { inp.move.z = p.pos.y < 1.2 * S ? 1 : 0; }); s.run(2); assert(Math.abs(off() - 0.38 * p.scale) < 0.02, 'hangs off the bark: ' + off());
  // all the way round
  const turn = () => Math.atan2(p.pos.x, p.pos.z); let a = turn(), sum = 0, f = 0; s.run(900, () => { const b = turn(); sum += Math.atan2(Math.sin(b - a), Math.cos(b - a)); a = b; if (Math.abs(sum) < 2 * Math.PI) { f++; inp.move.x = 1; } else inp.move.x = 0; });
  orbit[S] = f / 60; assert(p.climb, 'still holding on after a full turn');
  // to the top, through the leaves
  let t = 0; s.run(1500, () => { inp.move.z = p.state === 'polePerch' ? 0 : 1; if (p.state !== 'polePerch') t++; }); up[S] = t / 60;
  assert.equal(p.state, 'polePerch', `size ${S}: reaches the top (${p.state} at ${p.pos.y.toFixed(2)})`); assert(Math.abs(p.pos.y - 3.8 * S) < 0.25 * S, 'on the leaves: ' + p.pos.y);
  assert.equal(seen.sound, 0, 'leaves make no sound'); assert.equal(seen.leaves, 1, `size ${S}: one burst on the way up, not ${seen.leaves}`);
  { const [x, y, z, , head] = seen.at[0], under = 1.4 * S; assert(Math.abs(y - under) < 0.45 * S, `size ${S}: leaves at ${y.toFixed(2)}, the crown starts at ${under.toFixed(2)}`); if (S > 1) assert(Math.abs(head - y) < 0.15, 'just as his head goes in'); assert(Math.hypot(x, z) < 1.3 * S); }
  const y = p.pos.y;
  // let go of the stick, then walk off: nothing up there holds him, so he drops through the leaves to the ground
  s.run(6); let low = y, held = 0; s.run(240, () => { inp.move.x = p.pos.y > 0.3 ? 1 : 0; if (p.grounded && !p.climb && p.pos.y > 0.3 && Math.hypot(p.pos.x, p.pos.z) > bark + 0.4) held++; low = Math.min(low, p.pos.y); });
  assert(low < 0.3 && p.grounded, `size ${S}: drops to the ground, ${p.state} at ${p.pos.y.toFixed(2)}`); assert.equal(held, 0, 'leaves never carry him'); assert(seen.leaves <= 2, 'at most one more burst as he drops in: ' + seen.leaves); assert.deepEqual(s.errs, []); s.w.dispose();
}
assert(orbit[1] < orbit[2] && orbit[2] < orbit[4]); assert(orbit[4] / orbit[1] > 2 && orbit[4] / orbit[1] < 2.6, JSON.stringify(orbit)); ok(`round the trunk: ${Object.entries(orbit).map(([k, v]) => `size ${k} ${v.toFixed(1)} s`).join(', ')}; to the top: ${Object.values(up).map((v) => v.toFixed(1)).join(', ')} s`);

{ const s = mkWorld([...flat(), P('tree', [0, 0, 0], { props: { height: 12 } })], [0, 0.05, -5], 0), { p, inp } = s; attach(s); s.run(900, () => { inp.move.z = p.state === 'polePerch' ? 0 : 1; }); assert.equal(p.state, 'polePerch'); assert(Math.abs(p.pos.y - 11.8) < 0.2, 'top of a 12 m tree: ' + p.pos.y);
  inp.press('crouch'); s.run(1); inp.release('crouch'); s.run(120); assert.equal(p.state, 'pole', 'crouch climbs back down: ' + p.state); inp.press('jump'); s.run(1); inp.release('jump'); s.run(5); assert(!p.climb, 'jump leaps off'); s.w.dispose(); ok('a 12 m tree, up and back down'); }

// w: a tiny tree is not for climbing
for (const l of LOOKS) { const s = mkWorld([...flat(), P('tree', [0, 0, 0], { scale: [0.25, 0.25, 0.25], props: l })], [0, 0.05, -2], 0), { p, inp } = s; s.settle(10); s.run(150, () => { inp.move.z = 1; assert(!p.climb, 'the smallest tree cannot be grabbed'); }); inp.press('jump'); s.run(60, () => { assert(!p.climb, 'nor from a jump'); }); s.w.dispose(); }
ok('the smallest tree cannot be climbed');

for (const S of [1, 3]) { const s = mkWorld([...flat(), P('tree', [0.45 * S, 0, 0], { scale: [S, S, S] })], [0, 0.05, -4 - S], 0), { p, inp } = s; s.settle(10); s.run(150, () => { inp.move.z = 1; assert(!p.climb, 'running past a trunk does not grab it'); }); assert(p.pos.z > 4, 'past it: ' + p.pos.z); s.w.dispose(); }
ok('running past a trunk slides round it');

{ const s = mkWorld([...flat(), P('bush', [0, 0, 0])], [0, 0.05, -3], 0), seen = count(s), { p, inp } = s; s.settle(10); let min = 9, z = -3; s.run(90, () => { inp.move.z = 1; min = Math.min(min, p.hSpeed || 9); z = p.pos.z; });
  assert(z > 2, 'walks straight through a bush'); assert.equal(seen.leaves, 1, 'one burst for one pass'); assert.equal(seen.sound, 0);
  assert(seen.at[0][2] < -0.5 && seen.at[0][1] > 0.1, 'on the side he walks in from: ' + seen.at[0]);
  s.run(90, () => { inp.move.z = -1; }); assert.equal(seen.leaves, 2, 'and one more when he comes back'); assert(seen.at[1][2] > 0.5, 'from the other side'); s.w.dispose(); ok('bushes are walk-through: one burst each time he goes in, no sound'); }
{ // leaves let everything through: rays, falling Pip, at every size and height
  for (const [S, height] of [[1, 4], [2.5, 4], [1, 11], [0.5, 4]]) for (const l of LOOKS) { const s = mkWorld([...flat(), P('tree', [0, 0, 0], { scale: [S, S, S], props: { ...l, height } })], [0, 0.05, -9 * S], 0), top = tree.colliders(part(tree, { ...l, height })).find((d) => d.climb).h * S;
    for (const r of [0.5, 0.8, 1.1]) for (let a = 0; a < 6.2; a += 0.8) { const o = new THREE.Vector3(Math.sin(a) * r * S, top + 2, Math.cos(a) * r * S), hit = s.w.ctx.world.raycast(o, new THREE.Vector3(0, -1, 0), top + 5); assert(hit && hit.point.y < 0.6 * S, `a falling thing passes the leaves: ${JSON.stringify(l)} size ${S} stopped at ${hit?.point.y}`); }
    s.w.dispose(); }
  const s = mkWorld([...flat(), P('tree', [0, 0, 0], { scale: [3, 3, 3] })], [2.4, 16, 0], 0), seen = count(s); s.run(200); assert(s.p.pos.y < 0.3, 'falls through the crown: ' + s.p.pos.y); assert.equal(seen.leaves, 1); assert(seen.at[0][1] > 5, 'leaves fly at the top, where he drops in: ' + seen.at[0]); s.w.dispose(); ok('leaves are never solid'); }
{ // moving about inside, and jittering at the edge
  const s = mkWorld([...flat(), P('bush', [0, 0, 0], { scale: [3, 3, 3] })], [0, 0.05, -5], 0), seen = count(s), { p, inp } = s; s.settle(10); s.run(600, () => { inp.move.z = p.pos.z < 0 ? 1 : -1; inp.move.x = 0; }); assert.equal(seen.leaves, 1, 'moving about inside adds none: ' + seen.leaves);
  s.run(600, () => { const edge = -2.45; inp.move.z = p.pos.z < edge ? 1 : -1; }); assert(seen.leaves <= 2, 'hovering at the edge does not repeat: ' + seen.leaves); s.w.dispose(); ok('no repeats inside or at the edge'); }
console.log(`ok ${n} groups`);
