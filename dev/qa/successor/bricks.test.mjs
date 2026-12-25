// The remade Brick (parts/bricks.js) does all the legacy Brick did, more bricks come with a larger one, and bricks that touch are one wall.
//   node dev/qa/successor/bricks.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry, THREE } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { kit } = await import('../../../src/gfx/meshkit.js'), { sortPieces } = await import('../../../src/systems/pieceEra.js');
let n = 0; const ok = (t) => { n++; console.log('ok ' + t); };
const play = (parts, at = [0, 0.05, -6]) => { const s = mkWorld([...flat(), ...parts], at, 0); s.settle(5); return s; };
const live = (s, id) => s.w.entities.filter((e) => e.part?.type === id && e.alive !== false), tris = (o) => { let t = 0; o.traverseVisible((m) => { if (m.isMesh) t += m.geometry.attributes.position.count / 3; }); return t; };
const drop = (p, y) => { p.pos.set(0, y, 0); p.vel.set(0, 0, 0); p._apiMoved = true; p.setState('fall'); p.grounded = p.body.grounded = false; p.body.groundCollider = null; };

for (const id of ['brick', 'brick_block']) { // the same questions to both
  const hits = {}; for (const kind of ['pound', 'crush', 'shell', 'explosion', 'shot', 'slash', 'spin', 'stomp', 'head']) { const s = play([P(id, [0, 0, 0])]); live(s, id)[0].onHit({ kind, from: s.p }, s.w.ctx); s.run(2); hits[kind] = !live(s, id).length; }
  assert.deepEqual(hits, { pound: true, crush: true, shell: true, explosion: true, shot: false, slash: false, spin: false, stomp: false, head: false }, id);
  { const s = play([P(id, [0, 0, 0])]); live(s, id)[0].onHit({ kind: 'head', big: true, from: s.p }, s.w.ctx); s.run(2); assert(!live(s, id).length, id + ': a grown Lad breaks it with his head'); }
  { const s = play([P(id, [0, 0, 0])]); drop(s.p, 1.6); s.run(40); assert(Math.abs(s.p.pos.y - 1) < 0.03, id + ': Lad stands on it'); assert(live(s, id).length); }
  { const s = play([P(id, [0, 0, 0])]); drop(s.p, 3); s.p.setState('pound'); s.p.poundPhase = 1; s.p.vel.y = -30; s.run(30); assert(!live(s, id).length, id + ': a ground pound breaks it'); assert(s.p.pos.y < 0.5); }
  { const s = play([P(id, [0, 2.4, 0])], [0, 0.05, 0]); let hop = 0; s.run(90, (f, p, i) => { i.jump.held = true; i.jump.pressed = f === 2; hop = Math.max(hop, live(s, id)[0]?.body.position.y || 0); }); assert(hop > 0.2, `${id}: hops when Lad bumps it (${hop})`); assert(Math.abs(live(s, id)[0].body.position.y) < 1e-6, 'and settles'); }
}
ok('breaks and hops for everything the legacy Brick did, and for nothing else');

{ const wall = []; for (let x = 0; x < 5; x++) for (let y = 0; y < 3; y++) wall.push(P('brick_block', [x, y, 4]));
  const s = play(wall), J = () => s.w._joins.shapes.map((q) => q.members.length), get = (id) => live(s, 'brick_block').find((e) => `w${e.pos.x}${e.pos.y}` === id), full = tris(s.w.root);
  assert.deepEqual(J(), [15]);
  get('w22').onHit({ kind: 'head' }, s.w.ctx); s.run(3); assert.deepEqual(J(), [14]); assert(get('w22').body.position.y > 0.05); s.run(20); assert.deepEqual(J(), [15]); assert.equal(tris(s.w.root), full, 'the wall is whole again');
  get('w00').onHit({ kind: 'shell' }, s.w.ctx); s.run(2); assert.deepEqual(J(), [14], 'the block that carried the picture is gone, the others stay'); assert.equal(live(s, 'brick_bits').length, 1); s.run(110); assert.equal(live(s, 'brick_bits').length, 0, 'loose bricks vanish');
  for (const e of live(s, 'brick_block').slice(0, 10)) e.onHit({ kind: 'explosion' }, s.w.ctx); s.run(1); assert.equal(live(s, 'brick_block').length, 4); assert.equal(s.w._joins.shapes.reduce((a, q) => a + q.members.length, 0) <= 4, true); }
ok('a wall is one picture; its bricks still hop and break one by one');

{ const def = registry.getDef('brick_block'), size = (scale) => { const g = def.buildMesh({ id: 'x', type: def.id, pos: [0, 0, 0], scale, props: {} }, kit); g.scale.set(...scale); g.updateMatrixWorld(true); return [new THREE.Box3().setFromObject(g), tris(g)]; }, one = size([1, 1, 1])[1];
  for (const s of [[1, 1, 1], [2, 1, 1], [3, 2, 1], [1, 4, 1], [0.5, 0.5, 0.5], [2.4, 1, 1], [40, 3, 1]]) { const [b, t] = size(s), v = b.getSize(new THREE.Vector3()).toArray(); v.forEach((q, i) => assert(Math.abs(q - s[i]) < 0.02 * Math.max(1, s[i]), `${s}: ${v}`)); if (s.every(Number.isInteger) && s[0] < 14) assert(Math.abs(t / one - s[0] * s[1] * s[2]) < 0.25 * s[0] * s[1] * s[2], `${s} has as many bricks as it has metres: ${t / one}`); }
  const s = play([P('brick_block', [0, 0, 0], { scale: [6, 4, 3] })]); live(s, 'brick_block')[0].onHit({ kind: 'explosion', from: s.p }, s.w.ctx); s.run(3); const bits = live(s, 'brick_bits')[0]; assert(bits.bits.length <= 8, 'a large one stays cheap to break'); s.run(110); assert(!live(s, 'brick_bits').length); }
ok('a larger one has more bricks, not larger ones');

{ const L = (from) => ({ settings: { pieces: { v: 4, from } }, ext: {}, parts: [{ type: 'brick', pos: [0, 0, 0], props: { paletteWash: 'rose' } }] });
  const a = sortPieces(L('successor'), () => true).parts[0]; assert.equal(a.type, 'brick_block'); assert.equal(a.props.paletteWash, 'rose', 'an old tint stays'); assert.equal(sortPieces(L('legacy'), () => true).parts[0].type, 'brick');
  assert(registry.isLegacy('brick') && !registry.isLegacy('brick_block')); }
ok('successor levels get the remade one, legacy levels keep the legacy one');
console.log(`PASS bricks: ${n} groups`); process.exit(0);
