// The remade Brick (parts/bricks.js) does all the legacy Brick did, more bricks come with a larger one, and every Brick is a block of its own.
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
  const s = play(wall), get = (x, y) => live(s, 'brick_block').find((e) => e.pos.x === x && e.pos.y === y), whole = (e) => e.object3D.visible && tris(e.object3D), one = whole(get(2, 1));
  assert(!registry.getDef('brick_block').joins && !s.w._joins?.shapes.length, 'Bricks never merge (w)'); assert(live(s, 'brick_block').every((e) => whole(e) === one), 'each is drawn whole');
  get(2, 2).onHit({ kind: 'head' }, s.w.ctx); s.run(3); assert(get(2, 2).body.position.y > 0.05); assert.equal(get(1, 2).body.position.y, 0, 'only the bumped one hops'); s.run(20);
  get(0, 0).onHit({ kind: 'shell' }, s.w.ctx); s.run(2); assert.equal(live(s, 'brick_block').length, 14); const bits = live(s, 'brick_bits'); assert.equal(bits.length, 1); assert.equal(bits[0].bits.length, 1);
  s.run(43); assert.equal(live(s, 'brick_bits').length, 0, 'the lumps are gone within three quarters of a second');
  for (const e of live(s, 'brick_block').slice(0, 10)) e.onHit({ kind: 'explosion' }, s.w.ctx); s.run(1); assert.equal(live(s, 'brick_block').length, 4); }
ok('every Brick is a block of its own: it hops and breaks alone, in a few lumps that vanish quickly');

{ const def = registry.getDef('brick_block'), size = (scale) => { const g = def.buildMesh({ id: 'x', type: def.id, pos: [0, 0, 0], scale, props: {} }, kit); g.scale.set(...scale); g.updateMatrixWorld(true); return [new THREE.Box3().setFromObject(g), tris(g)]; }, one = size([1, 1, 1])[1];
  for (const s of [[1, 1, 1], [2, 1, 1], [3, 2, 1], [1, 4, 1], [0.5, 0.5, 0.5], [2.4, 1, 1], [40, 3, 1]]) { const [b, t] = size(s), v = b.getSize(new THREE.Vector3()).toArray(); v.forEach((q, i) => assert(Math.abs(q - s[i]) < 0.02 * Math.max(1, s[i]), `${s}: ${v}`)); if (s.every(Number.isInteger) && s[0] < 14) assert(Math.abs(t / one - s[0] * s[1] * s[2]) < 0.25 * s[0] * s[1] * s[2], `${s} has as many bricks as it has metres: ${t / one}`); }
  const s = play([P('brick_block', [0, 0, 0], { scale: [6, 4, 3] })]); live(s, 'brick_block')[0].onHit({ kind: 'explosion', from: s.p }, s.w.ctx); s.run(3); const bits = live(s, 'brick_bits')[0]; assert(bits.bits.length <= 3, 'a large one stays cheap to break'); s.run(45); assert(!live(s, 'brick_bits').length); }
ok('a larger one has more bricks, not larger ones');

// mortar = the vertices painted from the mortar cell of the atlas (its left edge, below the brick faces)
{ const def = registry.getDef('brick_block'), out = (x) => { let far = 0, seen = 0; def.buildMesh({ id: 'x', type: def.id, pos: [x, 0, 0], scale: [1, 1, 1], props: {} }, kit).traverse((m) => { if (!m.isMesh) return; const { position: p, uv } = m.geometry.attributes;
    for (let i = 0; i < p.count; i++) if (uv.getX(i) < 16 / 256 && uv.getY(i) < 1 - 88 / 128) { seen++; far = Math.max(far, Math.abs(p.getX(i)), Math.abs(p.getZ(i))); } }); assert(seen > 20, 'the mortar is found'); return far; };
  for (let x = 0; x < 6; x++) assert(out(x) < 0.47, `mortar stays back in the joints, no dark bits at the edge (${out(x)})`); }
ok('no mortar sticks out between the bricks of a block');

{ const L = (from) => ({ settings: { pieces: { v: 4, from } }, ext: {}, parts: [{ type: 'brick', pos: [0, 0, 0], props: { paletteWash: 'rose' } }] });
  const a = sortPieces(L('successor'), () => true).parts[0]; assert.equal(a.type, 'brick_block'); assert.equal(a.props.paletteWash, 'rose', 'an old tint stays'); assert.equal(sortPieces(L('legacy'), () => true).parts[0].type, 'brick');
  assert(registry.isLegacy('brick') && !registry.isLegacy('brick_block')); }
ok('successor levels get the remade one, legacy levels keep the legacy one');
console.log(`PASS bricks: ${n} groups`); process.exit(0);
