// A ground pound breaks everything breakable he comes down on (w): "if you ground pound on more than one (lie, say, your GP lands in the middle
// of two), both should break". Asked of every piece in the game that a pound breaks when it lies alone, those still to come included: two of them
// side by side, a pound on the line between them, and both are gone. Beside them, where his feet do not reach, a third stays.
//   node dev/qa/successor/poundPair.test.mjs [--only=brick_block]
import { engine, installDomStub, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll(); installDomStub();
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(','), part = (type, pos, id, scale = [1, 1, 1]) => ({ id, type, pos, scale, props: {}, rot: 0, yaw: 0 });
let fail = 0, pairs = 0; const broke = []; const gone = (w, id) => { const e = w.entities.find((x) => x.id === id || x.part?.id === id); return !e || e.alive === false || !!e.broken; };
async function pound(parts, x, z = 0) {
  const w = await makeWorld({ version: 1, name: 'pound', settings: { killY: -40 }, parts: [part('start', [-12, 0, 0], 's'), part('block', [0, -1, 0], 'floor', [60, 1, 60]), ...parts] }), si = stubInput(); setInput(w, si); const p = w.player;
  const solid = w.entities.filter((e) => parts.some((q) => q.id === e.part?.id)), box = new THREE.Box3(); for (const e of solid) if (e.object3D) box.expandByObject(e.object3D);
  p.pos.set(x, (box.isEmpty() ? 1 : box.max.y) + 0.6, z); p.vel.set(0, -30, 0); p._apiMoved = true; p.setState('pound'); p.poundPhase = 1; p.grounded = p.body.grounded = false; p.body.groundCollider = null;
  for (let i = 0; i < 24; i++) w.update(1 / 60); const out = Object.fromEntries(parts.map((q) => [q.id, gone(w, q.id)])); out.x = p.pos.x; w.dispose(); return out;
}
const say = console.error; console.error = () => {};
for (const d of registry.allDefs()) {
  if (only ? !only.includes(d.id) : d.hidden || !d.create || d.category === 'enemies' || !d.colliders) continue;
  try {
    const w = await makeWorld({ version: 1, name: 'one', settings: {}, parts: [part('start', [-12, 0, 0], 's'), part('block', [0, -1, 0], 'floor', [60, 1, 60]), part(d.id, [0, 0, 0], 'a')] }), e = w.entities.find((x) => x.part?.id === 'a'); const may = e && !e.isActor && typeof e.onHit === 'function' && (e.breakable || e.isBreakable || 'broken' in e || e.poundable), b = new THREE.Box3(); if (may) for (const c of e.colliders || []) if (!c.flags?.sensor && Number.isFinite(c.minX)) b.union(new THREE.Box3(new THREE.Vector3(c.minX, c.minY, c.minZ), new THREE.Vector3(c.maxX, c.maxY, c.maxZ))); w.dispose();
    if (!may || b.isEmpty()) continue; const wide = b.max.x - b.min.x, mid = (b.max.x + b.min.x) / 2; if (!(await pound([part(d.id, [-mid, 0, 0], 'a')], 0)).a) continue;
    pairs++; broke.push(d.id); const at = (k) => k * wide - mid, r = await pound([part(d.id, [at(-0.5), 0, 0], 'a'), part(d.id, [at(0.5), 0, 0], 'b'), ...(wide > 0.7 ? [part(d.id, [at(1.5), 0, 0], 'c')] : [])], 0);
    if (!r.a || !r.b) { fail++; console.log(`FAIL ${d.id}: pounded in the middle of two, ${!r.a && !r.b ? 'neither' : 'only one'} breaks`); } else if (r.c === true && d.id === 'brick_block') { fail++; console.log('FAIL brick_block: one he did not land on broke too'); }
  } catch (e) { if (only) { fail++; console.log(`FAIL ${d.id}: ${e.message}`); } }
}
{ const q = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, z], i) => part('brick_block', [x, 0, z], 'q' + i)), r = await pound(q, 0); if (!q.every((b) => r[b.id])) { fail++; console.log('FAIL four bricks that meet under his feet: ' + JSON.stringify(r)); } }
console.error = say; if (!pairs) { fail++; console.log('FAIL no piece breaks at all: the check itself is broken'); }
console.log(`${fail ? 'FAIL' : 'PASS'} poundPair: ${pairs} pieces break in twos (${broke.join(', ')})`); process.exit(fail ? 1 : 0);
