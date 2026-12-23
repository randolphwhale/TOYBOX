// Death Zones (src/play/deathZones.js): the level boundary, in data and in the running game.
//   node dev/qa/death_zones.mjs
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput, silence, log } from './lib.mjs';
import { FACES, readZones, zonesPatch, levelBounds, resolveZones, zoneSummary, LOST } from '../../src/play/deathZones.js';

const E = await engine(), def = (t) => E.registry.getDef(t);
let n = 0, bad = 0;
const test = async (name, fn) => { const s = silence(); let err = null; try { await fn(); } catch (e) { err = e; } s.restore(); n++; if (err) { bad++; log('  FAIL ' + name + '\n       ' + (err.message || err).split('\n').slice(0, 6).join('\n       ')); } else log('  PASS ' + name); };
const part = (id, type, pos, o = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...o });
const ground = (o = {}) => part('g', 'ground_slab', [0, 0, 0], { scale: [4, 1, 4], ...o });
const start = (pos = [0, 1.1, 0]) => part('s', 'start', pos);
const level = (parts, settings = {}) => ({ version: 1, name: 'Zones', settings: { sky: 'day', killY: -30, timeLimit: 0, ...settings }, parts });
const play = async (parts, settings) => { const w = await makeWorld(level(parts, settings)); setInput(w, stubInput()); tick(w, 60); return w; }; // long enough to stand on the ground
const tick = (w, k, each) => { for (let i = 0; i < k; i++) { each?.(w.player, i); w._substep(0.01, true); } };
const put = (w, x, y, z) => { const p = w.player; p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.grounded = false; p.body.grounded = false; p._apiMoved = true; p.setState('fall'); };
const face = (o) => ({ deathZones: { faces: o } });
// drop the hero at a height and count how far down they get before the zone takes them (null = they lived)
const fallFrom = (w, x, y, z, max = 400) => { put(w, x, y, z); w.deathZones.fresh = true; let top = null; for (let i = 0; i < max; i++) { top ??= w.player.pos.clone(); w._substep(0.01, true); if (w.player.dead) return top.distanceTo(w.player.pos); } return null; };

log('data');
await test('an old level is one floor at killY and nothing else', () => {
  for (const [s, y] of [[{ killY: -14 }, -14], [{}, -30], [{ killY: 'x' }, -30], [undefined, -30]]) {
    const z = readZones(s), p = resolveZones(z, null);
    assert.deepEqual(p, { bottom: y }); assert.equal(z.fall.on, false);
  }
  assert.deepEqual(zonesPatch(readZones({ killY: -14 })), { killY: -14, deathZones: undefined });
});
await test('zones survive a save, and an off face remembers its place', () => {
  const z = readZones({ killY: -12 });
  Object.assign(z.faces.top, { on: true, at: 33 }); Object.assign(z.faces.left, { on: true, mode: 'auto', gap: 8 }); Object.assign(z.faces.right, { on: false, at: 71 });
  z.faces.bottom.on = false; Object.assign(z.fall, { on: true, max: 18 });
  assert.deepEqual(readZones(JSON.parse(JSON.stringify(zonesPatch(z)))), z);
});
await test('damaged data falls back to sensible faces', () => {
  const z = readZones({ killY: null, deathZones: { faces: { top: 7, left: { on: true, at: 'far', gap: -4 } }, fall: { on: true, max: 'x' } } });
  assert.equal(z.faces.bottom.at, -30); assert.equal(z.faces.top.on, false); assert.equal(z.faces.left.at, -40); assert.equal(z.faces.left.gap, 0); assert.equal(z.fall.max, 25);
});
await test('faces that follow the pieces measure size, turn, route and turning', () => {
  const lone = levelBounds(level([ground({ scale: [2, 1, 1] })]), def); assert.deepEqual([lone.min[0], lone.max[0], lone.max[2]], [-8, 8, 4]);
  const quarter = levelBounds(level([ground({ scale: [2, 1, 1], rot: 1 })]), def); assert.ok(Math.abs(quarter.max[2] - 8) < 1e-9 && Math.abs(quarter.max[0] - 4) < 1e-9);
  const lift = levelBounds(level([ground(), part('m', 'brick', [0, 4, 0], { props: { $motion: { kind: 'line', pts: [[0, 0, 0], [0, -30, 0]], speed: 3 } } })]), def);
  assert.ok(lift.min[1] <= -26 + 1e-6 && lift.min[1] > -28, 'route reaches ' + lift.min[1]); assert.equal(lift.outer.bottom, 'm');
  const old = levelBounds(level([ground(), part('m', 'moving_platform', [0, 0, 0], { props: { offset: [0, 0, 60] } })]), def); assert.ok(old.max[2] > 60);
  const still = levelBounds(level([ground(), part('m', 'brick', [20, 0, 0], { props: { $motion: { kind: 'spin', period: 2, axis: 'x' } } })]), def); assert.ok(still.min[1] < 0);
});
await test('maker tools do not push a face outward', () => {
  const b = levelBounds(level([ground(), part('a', 'trigger_zone', [200, -90, 0]), part('b', 'cam_volume', [-200, 0, 0]), part('c', 'gravity_field', [0, 200, 0]), part('d', 'path_track', [0, 0, 300])]), def);
  assert.equal(b.max[0], 16); assert.equal(b.min[1], 0); assert.ok(b.max[1] < 5 && b.max[2] === 16);
  assert.equal(levelBounds(level([part('a', 'trigger_zone', [1, 1, 1])]), def), null);
});
await test('the summary reads like a sentence', () => {
  const z = readZones({ killY: -20 }); assert.equal(zoneSummary(z, resolveZones(z, null)), 'Bottom at −20 m');
});

log('in play');
await test('old floor: alive just above killY, dead just below', async () => {
  const w = await play([ground(), start()], { killY: -14 }); assert.equal(w.killY, -14);
  put(w, 60, -13, 0); tick(w, 1); assert.equal(w.player.dead, false); put(w, 60, -14.2, 0); tick(w, 1);
  assert.equal(w.player.dead, true); assert.equal(w.player.deathReason, 'fall');
});
await test('every face kills just past it and not just inside it', async () => {
  const faces = { top: { on: true, at: 30 }, left: { on: true, at: -50 }, right: { on: true, at: 45 }, back: { on: true, at: -35 }, front: { on: true, at: 60 } };
  const w = await play([ground(), start()], face(faces));
  for (const f of FACES) {
    const at = f.id === 'bottom' ? -30 : faces[f.id].at, c = [0, 12, 0]; if (f.axis !== 1) c[1] = 12;
    const go = (d) => { w.player.respawn(); const q = [...c]; q[f.axis] = at + f.sign * d; put(w, ...q); tick(w, 1); return w.player.dead; };
    assert.equal(go(-1.5), false, f.id + ' inside'); assert.equal(go(1), true, f.id + ' outside'); assert.equal(w.player.fallCause, f.id);
  }
});
await test('dying past a face respawns at the start', async () => {
  const w = await play([ground(), start()], face({ right: { on: true, at: 40 } }));
  put(w, 41, 5, 0); tick(w, 1); assert.ok(w.player.dead); assert.ok(w.player.vel.y <= 0, 'keeps the speed for the falling pose'); tick(w, 60);
  tick(w, 160); assert.equal(w.player.dead, false); assert.ok(Math.abs(w.player.pos.x) < 1);
});
await test('a face that follows the pieces sits past a moving platform', async () => {
  const w = await play([ground(), start(), part('m', 'brick', [0, 4, 0], { props: { $motion: { kind: 'line', pts: [[0, 0, 0], [0, -30, 0]], speed: 3 } } })], face({ bottom: { mode: 'auto', gap: 10 } }));
  assert.ok(Math.abs(w.killY + 36) < 0.1, 'floor ' + w.killY);
});
await test('no floor: the hero may drop far, but never forever', async () => {
  const w = await play([ground(), start()], face({ bottom: { on: false } }));
  put(w, 60, -120, 0); tick(w, 1); assert.equal(w.player.dead, false);
  put(w, 60, -LOST - 2, 0); tick(w, 1); assert.equal(w.player.dead, true);
  w.player.respawn(); put(w, 60, LOST + 30, 0); tick(w, 1); assert.equal(w.player.dead, true, 'lost upward');
});
await test('enemies, crates and mounts obey every face; bosses may leap over', async () => {
  const w = await play([ground(), start(), part('e', 'enemy_walker', [6, 1, 0]), part('c', 'base_crate', [-6, 1, 0]), part('k', 'boat', [0, 1, 8])], face({ right: { on: true, at: 40 } }));
  const at = (id) => w.byId.get(id);
  const e = at('e'), c = at('c'), k = at('k'); assert.ok(e && c && k, 'pieces built');
  const boss = { pos: e.pos.clone().setX(60), isBoss: true, body: { grounded: true } }; assert.equal(w.deathZones.enemyOut(boss), false);
  e.pos.x = 41; c.pos.x = 41; c.wake?.(); k.pos.x = 41; tick(w, 30);
  assert.ok(e.dead || e.dying || e.alive === false || !w.byId.get('e'), 'enemy gone'); assert.ok(c.pos.x < 30, 'crate home ' + c.pos.x); assert.ok(k.pos.x < 30, 'boat home ' + k.pos.x);
});

log('long falls');
const long = (max, extra = {}) => ({ killY: -500, deathZones: { fall: { on: true, max }, ...extra } });
await test('kills after the chosen distance, not before', async () => {
  const w = await play([ground(), start()], long(20));
  const d = fallFrom(w, 60, 50, 0); assert.ok(d > 19.5 && d < 21, 'fell ' + d);
  w.player.respawn(); assert.equal(fallFrom(w, 0, 18, 0), null, '18 m onto the ground is safe');
});
await test('counts from the top of the jump and starts again on landing', async () => {
  const w = await play([ground(), start()], long(20));
  put(w, 60, 0, 0); w.player.vel.y = 24; w.deathZones.fresh = true; let top = -1e9; for (let i = 0; i < 600 && !w.player.dead; i++) { w._substep(0.01, true); if (!w.player.dead) top = Math.max(top, w.player.pos.y); }
  const d = top - w.player.pos.y; assert.ok(w.player.dead && d > 19 && d < 21.5, 'from the top ' + d);
  w.player.respawn(); for (let i = 0; i < 4; i++) assert.equal(fallFrom(w, 0, 14, 0, 160), null);
});
await test('gliding down slowly is not falling', async () => {
  const w = await play([ground(), start()], long(20)); put(w, 60, 100, 0); w.deathZones.fresh = true;
  tick(w, 2500, (p) => { p.vel.y = -2.5; }); assert.equal(w.player.dead, false); assert.ok(w.player.pos.y < 60);
});
await test('a teleport is not a fall', async () => {
  const w = await play([ground(), start()], long(20)); put(w, 60, 100, 0); tick(w, 20); w.player.pos.y = 40; tick(w, 2); assert.equal(w.player.dead, false);
});
await test('upside-down gravity: falling up is falling', async () => {
  const w = await play([ground(), start(), part('f', 'gravity_field', [60, 0, 0], { scale: [2, 40, 2], props: { direction: 'up' } })], long(20));
  put(w, 60, 20, 0); tick(w, 2); const y = w.player.pos.y; let k = 0; while (!w.player.dead && k++ < 600) w._substep(0.01, true);
  const d = w.player.pos.y - y; assert.ok(w.player.dead && d > 17 && d < 23, 'fell up ' + d);
});
await test('flipping gravity starts a new fall', async () => {
  const w = await play([ground(), start(), part('f', 'gravity_field', [60, 0, 0], { scale: [2, 20, 2], props: { direction: 'down', signal: 'flip', override: 'up' } })], long(20));
  put(w, 60, 100, 0); w.deathZones.fresh = true; tick(w, 1); while (w.player.pos.y > 86) w._substep(0.01, true);
  w.signals.set('flip', true); tick(w, 2); assert.ok(w.deathZones.drop < 1, 'drop after the flip ' + w.deathZones.drop); assert.equal(w.player.dead, false);
});
await test('planet: walking all the way round is safe, falling to it from too high is not', async () => {
  const parts = [part('p', 'gravity_planet', [0, 0, 0], { props: { reach: 60 } }), start([0, 16.1, 0])];
  const w = await play(parts, long(12)); tick(w, 60); const inp = w.input; const low = { y: 99 };
  inp.move.z = 1; for (let i = 0; i < 2600 && !w.player.dead; i++) { w._substep(0.01, true); inp.move.z = 1; low.y = Math.min(low.y, w.player.pos.y); }
  assert.equal(w.player.dead, false, 'walked round'); assert.ok(low.y < 3, 'reached the underside ' + low.y);
  inp.move.z = 0; w.player.respawn(); tick(w, 30); put(w, 30, 8, 0); w.deathZones.fresh = true; tick(w, 1); const x = w.player.pos.x; let k = 0; while (!w.player.dead && k++ < 600) w._substep(0.01, true);
  const d = x - w.player.pos.x; assert.ok(w.player.dead && d > 11 && d < 14, 'fell sideways ' + d);
});
await test('a bounce starts a new fall', async () => {
  const w = await play([ground(), start(), part('t', 'trampoline', [60, 0, 0], { scale: [2, 1, 2] })], long(20)); put(w, 60, 18, 0); w.deathZones.fresh = true;
  let up = false; for (let i = 0; i < 600 && !up; i++) { tick(w, 1); up = w.player.vel.y > 5; } assert.ok(up, 'bounced');
  let top = -1e9; for (let i = 0; i < 900 && !w.player.dead; i++) { tick(w, 1); const p = w.player; if (p.vel.y > 0) top = Math.max(top, p.pos.y); else if (p.pos.x < 70) { p.pos.x = 80; p._apiMoved = true; w.deathZones.last.copy(p.pos); } }
  const d = top - w.player.pos.y; assert.ok(d > 19 && d < 22, 'fell ' + d);
});
await test('a boat going down pools is not falling', async () => {
  const size = def('water').size, parts = [ground(), start(), part('v', 'vh_motorboat', [100, 2, 0])]; for (let i = 0; i < 9; i++) parts.push(part('w' + i, 'water', [100 + i * 12, -i * 5 - 2, 0], { scale: [12 / size[0], 4 / size[1], 3] }));
  const w = await play(parts, long(25)), v = w.byId.get('v'); w.player.mount(v); assert.equal(w.player.mounted, v); const y = v.pos.y;
  for (let i = 0; i < 1500 && v.pos.x < 190 && !w.player.dead; i++) { v.body.vel.x = 5; v.body.vel.z = 0; tick(w, 1); } assert.equal(w.player.dead, false); assert.ok(v.pos.y < y - 28, 'came down ' + (y - v.pos.y));
});
await test('diving as a borrowed flier is not falling', async () => {
  const w = await makeWorld({ ...level([ground(), start(), part('e', 'enemy_flyer', [3, 2, 0])], long(25)), ext: { view: { possession: true } } }); setInput(w, stubInput()); tick(w, 5); w.borrow.enter(w.byId.get('e')); assert.ok(w.borrow.host);
  w.input.jump = { held: true, pressed: false, released: false }; tick(w, 1200); const y = w.player.pos.y; w.input.jump = { held: false, pressed: false, released: false }; w.input.crouch = { held: true, pressed: false, released: false };
  tick(w, 900); assert.equal(w.player.dead, false); assert.ok(w.player.pos.y < y - 30);
});
await test('a Start high in the air lets the hero land once', async () => { const w = await play([ground(), start([0, 40, 0])], long(25)); tick(w, 600); assert.equal(w.player.dead, false); assert.ok(w.player.grounded); assert.ok(fallFrom(w, 60, 50, 0) > 24, 'and later falls count'); });
await test('a zipline reaches to its end post', () => { const b = levelBounds(level([ground(), part('z', 'zipline', [4, 1, 0], { rot: 1, props: { offset: [40, -2, 0] } })]), def); assert.ok(b.min[2] < -39 || b.max[2] > 39); assert.ok(b.max[0] < 30); });
await test('off means off', async () => { const w = await play([ground(), start()], { killY: -500 }); assert.equal(fallFrom(w, 60, 50, 0, 300), null); });

log(`\n[death_zones] ${bad ? 'FAIL' : 'PASS'}: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
