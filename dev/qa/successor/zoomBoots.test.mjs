// The Zoom Boots: the world around Lad slows to a crawl, he runs super fast and is hard to steer, and a red tail follows him. The world
// is at its own speed again when they run out, when he rides, and when the level starts over. Levels from Build 42 keep the old boots.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
import { T0 } from '../../../src/play/player/tuning.js';
import { CRAWL } from '../../../src/play/powerups.js';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0; const errs = []; console.error = (...a) => errs.push(a.map((x) => x?.message || String(x)).join(' '));
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d !== '' ? '  (' + d + ')' : ''}`); };
let id = 0; const part = (type, pos, scale = [1, 1, 1], props = {}, more = {}) => ({ id: 'p' + ++id, type, pos, scale, props, rot: 0, yaw: 0, ...more });
const STEP = 1 / 60, near = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);
async function level(parts = [], legacy = false) {
  const w = await makeWorld({ version: 1, name: 'zoom', settings: { killY: -40, ...(legacy ? { pieces: { from: 'legacy', v: 0 } } : {}) }, parts: [part('start', [0, 0, 0]), part('block', [0, -1, 0], [400, 1, 400]), ...parts] });
  const p = w.player, go = { x: 0, z: 0 }, hold = (x = 0, z = 0) => { go.x = x; go.z = z; }; setInput(w, stubInput());
  const tick = (n) => { while (n-- > 0) { const y = w.ctx.camera.inputYaw ?? w.ctx.camera.yaw, s = Math.sin(y), c = Math.cos(y); w.input.move.x = -go.x * c + go.z * s; w.input.move.z = go.x * s + go.z * c; w.update(STEP); } }; // a direction in the level, however the camera has turned
  return { w, p, hold, tick, wear: () => { p.givePowerup('boots', { worn: !legacy && {} }); }, dispose: () => w.dispose() };
}
const dist = (p, q) => Math.hypot(p.pos.x - q.x, p.pos.z - q.z), pos = (e) => ({ x: e.pos.x, y: e.pos.y, z: e.pos.z });

// ---- the world
{
  const L = await level([part('enemy_walker', [20, 0, 20])]), { w, p } = L, foe = w.entities.find((e) => e.isActor);
  L.tick(30); const up = foe.update; let seen = 0; foe.update = function (dt, c) { seen += dt; return up.call(this, dt, c); };
  L.tick(60); const normal = seen; ok('without the boots a creature lives a second in a second', near(normal, 1, 0.02), normal.toFixed(2));
  const t0 = w.ctx.time; L.wear(); L.tick(60); seen = 0; const t1 = w.ctx.time, h1 = w.ctx.heroTime; L.tick(120);
  ok('with them the world crawls', near(seen / 2, CRAWL, 0.05), (seen / 2).toFixed(3)); ok('... its clock too', near((w.ctx.time - t1) / 2, CRAWL, 0.05)); ok('... but not his own', near(w.ctx.heroTime - h1, 2, 0.01));
  ok('it does not stop at once: it glides down', t1 - t0 > CRAWL + 0.05, (t1 - t0).toFixed(2));
  const got = p.powerups.find((x) => x.id === 'boots'); ok('they last by his clock', near(15 - got.t, 3, 0.03), got.t.toFixed(1));
  got.t = 0.75; L.tick(2); L.tick(20); ok('it wakes before they run out', w.pace > CRAWL * 2 && w.pace < 1, w.pace.toFixed(2)); L.tick(60); ok('and is itself when they have', w.pace === 1 && !p.hasPowerup('boots'));
  L.wear(); L.tick(60); w.restart?.(); ok('a new try starts at full speed', w.pace === 1); L.dispose();
}
// ---- what is his keeps his speed
{
  const L = await level(), { w, p } = L; L.wear(); L.tick(60);
  const shot = w.ctx.spawn('proj_fireball', { pos: [0, 5, 0], yawRad: 0, vel: { x: 0, y: 0, z: 14 }, props: { owner: 'player' } }); shot.fromPlayer = true; L.tick(1); const a = pos(shot); L.tick(12); const mine = Math.hypot(shot.pos.x - a.x, shot.pos.z - a.z);
  const theirs = w.ctx.spawn('proj_fireball', { pos: [3, 5, 0], yawRad: 0, vel: { x: 0, y: 0, z: 14 }, props: { owner: 'enemy' } }); L.tick(1); const b = pos(theirs); L.tick(12); const slow = Math.hypot(theirs.pos.x - b.x, theirs.pos.z - b.z);
  ok('his own shot flies as fast as ever', mine > 2, mine.toFixed(2)); ok('a foe\'s shot crawls', slow > 0 && slow < mine * 0.25, slow.toFixed(2)); L.dispose();
}
{ // punches: a creature is safe after a hit for as long as he thinks it is
  const L = await level([part('enemy_walker', [12, 0, 12])]), { w } = L, foe = w.entities.find((e) => e.isActor); L.wear(); L.tick(60); foe.invuln = 0.12; L.tick(9); ok('a foe can be hit again as soon as ever', foe.invuln <= 0, foe.invuln.toFixed(3)); L.dispose();
}
// ---- him
const runs = {};
for (const boots of [false, true]) {
  const L = await level(), { p } = L, r = runs[boots] = {}; if (boots) L.wear(); L.tick(10);
  L.hold(0, 1); let t = 0; while (p.hSpeed < 0.95 * p._t.runSpeed && t < 300) { L.tick(1); t++; } r.start = t * STEP; L.tick(60); r.top = p.hSpeed; const heading = Math.atan2(p.vel.x, p.vel.z);
  L.hold(1, 0); let from = pos(p); t = 0; while (t < 300 && Math.abs(Math.atan2(p.vel.x, p.vel.z) - heading) < 1.4) { L.tick(1); t++; } r.turn = dist(p, from); L.tick(60);
  L.hold(); from = pos(p); t = 0; while (p.hSpeed > 0.1 && t < 400) { L.tick(1); t++; } r.stop = dist(p, from); L.dispose();
}
const say = (r) => `top ${r.top.toFixed(1)} m/s, there in ${r.start.toFixed(2)} s, stops in ${r.stop.toFixed(1)} m, a right angle takes ${r.turn.toFixed(1)} m`;
console.log(`  as always: ${say(runs[false])}\n  in the boots: ${say(runs[true])}`);
ok('he is more than twice as fast', runs[true].top > 2 * runs[false].top); ok('and harder to stop', runs[true].stop > 5 * runs[false].stop); ok('and to turn', runs[true].turn > 4 * runs[false].turn);
// ---- the tail
{
  const L = await level(), { p } = L, tail = () => p.model.powerWear?.boots?.tail; L.wear(); L.tick(30); ok('standing still he has no tail', !tail()?.showing);
  L.hold(0, 1); L.tick(90); ok('running he has a red one', tail()?.showing && tail().colour.r > 3 * tail().colour.g);
  const back = () => { let far = 0; const a = tail().pos, m = tail().mesh; for (let i = 0; i < a.length; i += 3) far = Math.max(far, Math.hypot(a[i] - p.pos.x, a[i + 2] - p.pos.z)); return m.visible ? far : 0; }; ok('several metres long, behind him', back() > 4 && back() < 14, back().toFixed(1));
  let wrong = 0; for (let i = 2; i < tail().pos.length; i += 3) if (tail().pos[i] > p.pos.z + 0.2) wrong++; ok('and none of it in front', !wrong, wrong);
  L.hold(); L.tick(90); ok('it goes when he stops', !tail().showing); L.hold(0, 1); L.tick(60); p.removePowerup('boots'); L.tick(2); ok('and when the boots do', !tail().showing); L.dispose();
}
// ---- the world without colours
{
  const { greyFor, ownColours } = await import('../../../src/gfx/greyWorld.js'), L = await level(), { w, p } = L; L.tick(10); ok('at full speed the world has its colours', greyFor(w) === 0); L.wear(); L.hold(0, 1); L.tick(90); ok('slowed it has none', greyFor(w) === 1);
  const own = ownColours(w); ok('he and his tail keep theirs', own.includes(p.model.root) && own.includes(p.model.powerWear.boots.tail.mesh)); p.powerups[0].t = 0.6; L.tick(1); L.tick(12); ok('they come back as it wakes', greyFor(w) > 0 && greyFor(w) < 1, greyFor(w).toFixed(2)); L.tick(90); ok('all of them', greyFor(w) === 0); L.dispose();
}
// ---- Build 42
{
  const L = await level([part('enemy_walker', [20, 0, 20])], true), { w, p } = L; L.wear(); L.hold(0, 1); L.tick(120); ok('a level from Build 42 has the old boots: half as fast again, and the world as it was', w.pace === 1 && near(p.hSpeed, T0.runSpeed * 1.5, 0.03) && !p.model.powerWear?.boots?.tail, p.hSpeed.toFixed(1)); L.dispose();
}
ok('nothing went wrong on the way', !errs.length, errs[0]);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
