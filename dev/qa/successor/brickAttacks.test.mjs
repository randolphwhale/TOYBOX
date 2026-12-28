// Every attack of Lad’s breaks a Brick (w). With the real buttons, in a real World.
//   node dev/qa/successor/brickAttacks.test.mjs [--v]
import * as THREE from 'three';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const V = process.argv.includes('--v'); let fail = 0, n = 0;
const ok = (c, name, info = '') => { n++; if (!c) fail++; if (!c || V) console.log(`${c ? 'ok' : 'FAIL'} ${name}${info !== '' ? `  (${info})` : ''}`); };
const B = (x, y, z, o) => P('brick_block', [x, y, z], o);
const stage = (bricks, at = [0, 0.02, 0], yaw = 0) => { const s = mkWorld([...flat(), ...bricks], at, yaw); s.settle(8); s.p.yaw = yaw; s.left = () => bricks.filter((b) => s.w.entities.some((e) => e.part?.id === b.id && e.alive !== false)).map((b) => bricks.indexOf(b)); return s; };
const say = (l) => (l.length ? 'left ' + l.join(' ') : 'none left');
const lane = (z = 1.1) => stage([B(0, 0, z), B(0, 0, z + 1), B(0, -1, z)]); // one in front, one behind that, one in the floor (the floor under it stays solid)
const { STRIKES } = await import('../../../src/play/player/tuning.js');

{ const s = lane(); s.p._startPunch(s.p._t, false); s.run(30); ok(s.left().join() === '1,2', 'a punch breaks the Brick in front, not the one behind it or the floor', say(s.left())); ok(!s.errs.length, 'without errors', s.errs[0]); }
{ const s = lane(); s.p._startPunch(s.p._t, false, 0); s.run(30); ok(s.left().length === 3, 'a quiet slap on tiptoe leaves it whole', say(s.left())); }
for (const kind of ['_startSpin', '_startAirSpin']) { const s = lane(0.9); s.p[kind](s.p._t, { mag: 0, x: 0, z: 0 }); s.run(30); ok(s.left().join() === '1,2', `${kind.slice(6)} breaks it, not the one behind or the floor`, say(s.left())); }
for (const name of Object.keys(STRIKES)) { const s = lane(STRIKES[name].back ? 1.2 : 1); s.p._startStrike(name, s.p._t); s.run(50); const l = s.left(); ok(!l.includes(0), name + ' breaks it', say(l)); ok(l.includes(2), name + ' leaves the floor', say(l)); ok(!s.errs.length, name + ': no errors', s.errs[0]); }
{ const s = stage([B(0, 0, 1.2), B(0, 1, 1.2)]); s.inp.press('jump'); s.run(6); s.p._startPunch(s.p._t, true); s.run(20); ok(s.left().length < 2, 'a jump kick breaks one', say(s.left())); }
{ // a stone wall between
  const s = mkWorld([...flat(), P('block', [0, 0, 0.8], { scale: [6, 3, 0.2] }), B(0, 0, 1.45)], [0, 0.02, 0]); s.settle(8); s.p._startPunch(s.p._t, false); s.run(30); ok(s.w.entities.some((e) => e.part?.type === 'brick_block' && e.alive !== false), 'not through a wall'); }
for (const [name, o, at] of [['long, struck near its end', { scale: [9, 2, 1] }, [3.9, 0, 1.1]], ['tall, struck from half way up', { scale: [1, 6, 1] }, [0, -3, 1.1]], ['turned an eighth', { yaw: Math.PI / 4 }, [0, 0, 1.2]]])
  for (const [how, go] of [['punch', (p) => p._startPunch(p._t, false)], ['spin', (p) => p._startSpin(p._t)]]) { const s = stage([B(...at, o)]); go(s.p); s.run(30); ok(!s.left().length, `a ${how} breaks one that is ${name}`); }
for (const button of ['attack', 'spin']) { // with the buttons, at a wall two deep
  const bricks = []; for (const z of [1.2, 2.2]) for (let y = 0; y < 3; y++) for (let x = -2; x <= 2; x++) bricks.push(B(x, y, z));
  const s = stage(bricks), I = s.inp, press = (b, frames = 34) => { I[b].pressed = I[b].held = true; s.run(1); I[b].pressed = I[b].held = false; I[b].released = true; s.run(1); I[b].released = false; s.run(frames); };
  I.spin = { pressed: false, held: false, released: false }; const moves = []; s.w.ctx.events.on('playerMove', (m) => moves.push(m.name)); press(button);
  const gone = () => { const l = s.left(); return bricks.filter((_, k) => !l.includes(k)).map((b) => b.pos); }, one = gone(), at = (g) => g.map((p) => p.join()).join(' ');
  ok(moves[0] === (button === 'spin' ? 'spin' : 'punch'), `the ${button} button`, moves.join()); ok(one.some((p) => p[1] === 0) && one.some((p) => p[1] === 1) && one.every((p) => p[1] < 2), `one ${button} at a wall makes a gap as high as Lad`, at(one)); ok(one.every((p) => p[2] < 2), 'and leaves the row behind', at(one)); if (button === 'attack') ok(one.every((p) => p[0] === 0), 'a fist makes it no wider than he is', at(one));
  I.move.z = 1; for (let k = 0; k < 6; k++) press(button, 40); ok(s.p.pos.z > 2.8, 'and he can fight his way through', `z ${s.p.pos.z.toFixed(1)}, ${gone().length} broke`); }
{ // a foe's blow and a shot are not his swing
  const s = stage([B(0, 0, 1)]), e = s.w.entities.find((q) => q.part?.type === 'brick_block'); s.w.ctx.combat.meleeArc(s.p.pos, 0, { range: 2, owner: { pos: s.p.pos }, statics: true, hit: { kind: 'blunt' } }); ok(e.alive !== false, 'a foe’s swing leaves it'); e.onHit({ kind: 'shot', from: s.p }, s.w.ctx); ok(e.alive !== false, 'and so does a plain shot'); }
{ // every weapon that is swung: the shapes combat knows
  for (const shape of ['arc', 'line', 'ring', 'slam', 'rise', 'cleave', 'trail']) for (const staticKind of ['slash', 'blunt', 'pierce']) { const s = lane(1.1); s.w.ctx.combat.sweep(shape, { origin: s.p.pos.clone(), yaw: 0, range: 1.8, owner: s.p, exclude: new Set(), statics: true, staticKind, hit: { kind: staticKind, damage: 1 }, juice: false }); s.run(2); ok(s.left().join() === '1,2', `a weapon swing breaks it (${shape}, ${staticKind})`, say(s.left())); } }
console.log(`${fail ? 'FAIL' : 'PASS'} brickAttacks: ${n - fail} of ${n}`); process.exit(fail ? 1 : 0);
