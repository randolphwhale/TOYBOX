// The remade Spring Pad, Locked Door and Lectern in play: what is solid, resizing, the ground-pound bounce, opening, colours.
//   node dev/qa/successor/approvedModels.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry, THREE } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { kit } = await import('../../../src/gfx/meshkit.js');
const { ensureKits } = await import('../../../src/kits/load.js'); await ensureKits(['home']);
const spring = registry.getDef('spring_pad'), door = registry.getDef('padlock_door'), lectern = registry.getDef('home_f_base_lectern');
const part = (def, props = {}, scale = [1, 1, 1]) => ({ id: 'x', type: def.id, pos: [0, 0, 0], scale, props });
const sized = (def, p) => { const g = def.buildMesh(p, kit); g.scale.set(...p.scale); g.updateMatrixWorld(true); return new THREE.Box3().setFromObject(g); };
const node = (g, n) => g.getObjectByName(n);
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const near = (a, b, e, why) => assert(Math.abs(a - b) <= e, `${why}: ${a} against ${b}`);
const drop = (p, x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); p._apiMoved = true; p.setState('fall'); p.grounded = p.body.grounded = false; p.body.groundCollider = null; };

// ---- Spring Pad
for (const s of [[1, 1, 1], [3, 3, 3], [2.5, 1, 2.5], [1, 4, 1], [0.5, 0.5, 0.5]]) {
  const p = part(spring, {}, s), b = sized(spring, p), cols = spring.colliders(p), pad = cols[2];
  near(b.max.x - b.min.x, 1.6 * s[0], 0.12 * s[0], 'width'); near((pad.offset[1] + pad.h) * s[1], b.max.y, 0.03 * s[1], 'the cushion you land on is the one you see');
}
{ const wire = (s) => { const g = spring.buildMesh(part(spring, {}, s), kit); g.scale.set(...s); g.updateMatrixWorld(true); return new THREE.Box3().setFromObject(node(g, 'coil').children[0]).max.x; };
  near(wire([1, 4, 1]), wire([1, 1, 1]), 0.02, 'a taller pad has more turns, not fatter ones'); }
ok('Spring Pad: the solid shape follows the model at every size');

function bounce(scale, { pound = false, hold = false, x = 0 } = {}) {
  const s = mkWorld([...flat(), P('spring_pad', [0, 0, 0], { scale })], [0, 0.05, -6], 0), { p, inp } = s, top = 0.83 * scale[1]; s.settle(5);
  drop(p, x, top + 2, 0); if (pound) { p.setState('pound'); p.poundPhase = 1; p.vel.y = -30; } inp.jump.held = hold;
  let up = false, hi = 0; s.run(260, () => { if (p.vel.y > 5) up = true; if (up) hi = Math.max(hi, p.pos.y); }); return up ? hi - top : 0;
}
for (const s of [[1, 1, 1], [3, 3, 3], [1, 3, 1], [3, 1, 3]]) {
  const a = bounce(s), b = bounce(s, { pound: true }), edge = bounce(s, { x: 0.6 * s[0] });
  assert(a > 3, `x${s}: bounces (${a})`); assert(b > a * 1.4, `x${s}: a ground pound goes higher (${b} against ${a})`); near(edge, a, 0.3, `x${s}: the edge of the cushion bounces as well`);
}
{ const s = mkWorld([...flat(), P('spring_pad', [0, 0, 0], { scale: [4, 4, 4] })], [0, 0.05, -8], 0); s.settle(5); let hi = 0; s.run(240, (f, p, i) => { i.move.z = 1; hi = Math.max(hi, p.pos.y); }); assert(hi < 1.5, 'walking into its side does not throw Lad: ' + hi); assert(s.p.pos.z < -2.5 || Math.abs(s.p.pos.x) > 2.5, 'and he does not walk through it'); }
{ const s = mkWorld([...flat(), P('spring_pad', [0, 0, 0])], [0, 0.05, -6], 0), e = s.w.entities.find((q) => q.part?.type === 'spring_pad'); s.settle(5); const rest = e.top.position.y; drop(s.p, 0, 2, 0); let lo = rest; s.run(60, () => { lo = Math.min(lo, e.top.position.y); }); assert(lo < rest - 0.15, 'the cushion goes down'); s.p.pos.set(0, 0.05, -6); s.run(150); near(e.top.position.y, rest, 0.02, 'and comes back'); }
ok('Spring Pad: bounces, and higher after a ground pound');

// ---- Locked Door
for (const s of [[1, 1, 1], [2, 1, 1], [0.5, 0.5, 0.5], [1, 2, 3], [0.3, 0.3, 0.3]]) {
  const p = part(door, {}, s), b = sized(door, p), c = door.colliders(p); assert.equal(c.length, 4);
  near(b.max.x - b.min.x, 3 * s[0], 0.1, 'width'); near(b.max.y, 3.5 * s[1], 0.1, 'height');
  for (const d of c) assert(d.half[0] > 0 && d.half[1] > 0 && d.h > 0); const [l, r, lin, mid] = c; near(2 * (l.half[0] + r.half[0] + mid.half[0]), 3, 1e-6, 'no gap beside the door'); near(mid.h + lin.h, 3.5, 1e-6, 'no gap above it');
}
assert(node(door.buildMesh(part(door, {}, [2, 1, 1]), kit), 'door2'), 'a wide doorway has two doors'); assert(!node(door.buildMesh(part(door), kit), 'door2'));
ok('Locked Door: frame and lock keep their size, nothing to slip through');

for (const [scale, from] of [[[1, 1, 1], -1], [[1, 1, 1], 1], [[2, 1, 1], -1], [[1.5, 1.5, 1.5], 1]]) {
  const s = mkWorld([...flat(), P('padlock_door', [0, 0, 0], { scale })], [0, 0.05, from * 6], 0), { p, w } = s, e = w.entities.find((q) => q.part?.type === 'padlock_door'); s.settle(5);
  let keys = 0, asked = 0; w.ctx.game.useKey = () => { asked++; return keys > 0 && !!keys--; };
  const walk = (frames) => s.run(frames, (f, q, i) => { i.move.z = -from; });
  walk(120); assert(Math.sign(p.pos.z) === from && !e.unlocked && asked, 'shut without a key'); assert(e.locks.every((l) => l.visible)); e.object3D.updateMatrixWorld(true); for (const l of e.locks) assert(new THREE.Vector3(0, 1, 0).transformDirection(l.matrixWorld).y > 0.95, 'both padlocks hang the right way up');
  keys = 2; s.run(1); assert(e.unlocked); s.run(70); assert.equal(keys, 1, 'takes one key'); assert.equal(e.side, -from, 'swings away from Lad'); assert(e.locks.every((l) => !l.visible), 'the lock is gone');
  const tip = new THREE.Vector3(e.leaves[0].s * e.leaves[0].w, 1, 0); e.object3D.updateMatrixWorld(true); e.leaves[0].node.localToWorld(tip); assert(Math.sign(tip.z) === -from, 'the open door stands on the far side');
  assert(e.swung?.length === e.leaves.length, 'and is solid'); const c = e.leaves[0].node.localToWorld(new THREE.Vector3(e.leaves[0].s * e.leaves[0].w * 0.7, 0, 0));
  const hit = w.ctx.world.raycast(new THREE.Vector3(c.x - 3, 1, c.z), new THREE.Vector3(1, 0, 0), 6); assert(hit && Math.abs(hit.point.x - c.x) < 0.3 * scale[0], 'where it is seen');
  walk(150); assert(Math.sign(p.pos.z) === -from && Math.abs(p.pos.x) < 1.2 * scale[0], 'Lad walks through: ' + p.pos.toArray());
}
{ const s = mkWorld([...flat(), P('padlock_door', [0, 0, 0])], [0, 0.05, -6], 0), e = s.w.entities.find((q) => q.part?.type === 'padlock_door'); e.loadTravel({ unlocked: true }); s.run(2); assert.equal(e.open, 1); assert(!e.locks[0].visible); }
ok('Locked Door: opens with one key from either side, at several sizes; an old save of an open door stays open');

// ---- Lectern
{ const book = { title: 'A', text: 'words', color: '#2f66b3', page: 'fancy' };
  const plain = lectern.buildMesh(part(lectern), kit), read = lectern.buildMesh(part(lectern, { readable: true, $books: [book] }), kit), unwritten = lectern.buildMesh(part(lectern, { readable: true }), kit);
  assert(node(plain, 'book')); assert(!node(plain, 'page')); assert(node(read, 'page'), 'a readable book has a page that lifts'); assert(!node(unwritten, 'page'));
  const cols = (g) => { const o = new Set(); node(g, 'book').traverse((m) => { if (m.isMesh) o.add(m.material.color.getHexString()); }); return [...o]; };
  assert.deepEqual(cols(plain).sort(), ['f0464f', 'ffffff'], 'a cover and blank pages, nothing else'); assert(cols(read).includes('2f66b3'), "the maker's book keeps its colour");
  for (const furniture of [undefined, 2]) { // inside the home system, as in old levels, and as plain furniture
  const s = mkWorld([...flat(), P('home_f_base_lectern', [0, 0, 3], { props: { readable: true, $books: [book] } })], [0, 0.05, 0], 0, { settings: { furniture } }), e = s.w.entities.find((q) => q.part?.type === 'home_f_base_lectern'); s.settle(5);
  let up = 0; s.run(200, () => { up = Math.max(up, node(e.object3D, 'page').rotation.z); }); assert(up > 0.6, 'the page lifts');
  s.run(120, (f, p, i) => { i.move.z = 1; }); assert(s.p.pos.z < 2.75, 'solid: ' + s.p.pos.z); } }
ok('Lectern: blank pages, solid, and the page lifts when there is something to read');

{ // glow paint in the game: its shader has no normals or light to read, so nothing patched in may ask for them
  const { gameMaterial } = await import('../../../src/gfx/modelMaterial.js'), { M } = await import('../../../src/successor/models/worldkit.js');
  const code = (kind) => { const m = gameMaterial(M('#ffd33d', { kind })), sh = { uniforms: {}, ...(m.isMeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.toon) }; m.onBeforeCompile(sh); return sh.fragmentShader; };
  assert(!/vNormal\)|vViewPosition|totalEmissiveRadiance/.test(code('glow')), 'glow paint asks for normals or light it does not have'); assert(/uRimC \* rf/.test(code('matte')), 'matte paint has its sky rim'); }
ok('glow paint works in the game');

for (const [def, count] of [[spring, 4], [door, 2], [lectern, 2]]) assert.equal(def.palette.length, count);
// ---- Noticeboard: blank papers, a roof to stand on, a gap under the cork, its own colours
{ const def = registry.getDef('village_noticeboard'), old = registry.getDef('home_noticeboard'); assert(!registry.isLegacy('village_noticeboard') && registry.isLegacy('home_noticeboard'));
  assert.deepEqual(Object.keys(def.props), Object.keys(old.props), 'it keeps every setting of the legacy board');
  for (const s of [0.5, 1, 3]) { const p = part(def, {}, [s, s, s]), b = sized(def, p); near(b.max.y, 2.34 * s, 0.05 * s, 'height'); near(b.max.x - b.min.x, 2.42 * s, 0.06 * s, 'width');
    const w = mkWorld([...flat(), P('village_noticeboard', [0, 0, 0], { scale: [s, s, s] })], [0, 0.05, -6 * s], 0); w.settle(5); drop(w.p, 0.02, 2.34 * s + 1, 0); let top = Infinity; w.run(60, (f, q) => { top = Math.min(top, q.pos.y); }); assert(top > 1.3 * s, `size ${s}: he fell through the roof to ${top}`); }
  node(def.buildMesh(part(def), kit), 'note').traverse((o) => { if (o.isMesh) assert(!o.material.map, 'nothing is drawn on the paper'); });
  const blue = []; def.buildMesh(part(def, { $look: { palette: { roof: '#3366ff' } } }), kit).traverse((o) => { if (o.isMesh) blue.push(o.material.color.getHexString()); }); assert(blue.includes('3366ff'), 'the pins and roof can be another colour');
  ok('Noticeboard: legacy one beside it, blank papers, solid roof at three sizes, colours'); }

console.log(`PASS approved models: ${n} groups`); process.exit(0);
