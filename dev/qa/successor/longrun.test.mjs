// Things that must not wear out while the game is simply left running. Sound: longrunAudio.test.mjs. Real app: longrunBrowser.test.mjs.
//   node dev/qa/successor/longrun.test.mjs
import { engine, makeWorld, stubInput, setInput, silence, installDomStub } from '../lib.mjs';
const { THREE } = await engine(); silence();
const { LessonRunner, STALL_S } = await import('../../../src/school/engine.js');
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; process.stdout.write(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}\n`); };
const P = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });
const base = [P('s', 'start', [0, 0, 0]), P('g', 'terrain_block', [0, -1, 0], {}, [8, 1, 8])];
const play = async (parts = []) => { const w = await makeWorld({ version: 1, name: 'long', settings: { killY: -40 }, parts: [...base, ...parts] }); setInput(w, stubInput()); for (let i = 0; i < 5; i++) w.update(1 / 60); return w; };
const run = (w, s) => { for (let i = 0; i < s * 60; i++) w.update(1 / 60); };

{ // whatever is spawned and gone again is let go, and rules still count it
  const w = await play([P('c1', 'coin', [6, 1, 6]), P('c2', 'coin', [7, 1, 6])]), G = w.ctx.rules.groups, held = () => { const all = new Set(); for (const n of ['#coin', 'cat:items', 'cat:pickups', '#cannonball', '#proj_cannonball', 'tag:x']) for (const e of G.get(n)) all.add(e); return [...all]; };
  const n0 = G.count('#coin'); const gone = [];
  for (let i = 0; i < 200; i++) { const e = w.ctx.spawn('coin', { pos: new THREE.Vector3(8, 1, 8) }); w.update(1 / 60); gone.push(e); e.collected = true; w.ctx.despawn(e); w.update(1 / 60); }
  ok('spawned things that left are not held', !held().some((e) => gone.includes(e) || e.alive === false && e.object3D), `${gone.length} spawned`);
  ok('they still count as members and as collected', G.count('#coin') === n0 + 200 && G.collected('#coin') === 200 && G.alive('#coin') === n0, [G.count('#coin'), G.collected('#coin'), G.alive('#coin')].join());
  const placed = w.byId.get('c1'); w.ctx.despawn(placed); w.update(1 / 60); ok('a placed piece that is gone keeps its place in its group', G.get('#coin').includes(placed) && G.isGone(placed));
  const shot = { part: { id: 'x', type: 'proj_test', props: {}, spawned: true }, def: { category: 'projectiles' }, isProjectile: true, alive: true, pos: new THREE.Vector3() };
  for (let i = 0; i < 50; i++) { const e = { ...shot, part: { ...shot.part, id: 'x' + i } }; w.events.emit('entitySpawned', e); e.alive = false; w.events.emit('entityRemoved', e); }
  ok('shots leave the lists altogether', G.count('#proj_test') === 0 && G.collected('#proj_test') === 50); w.dispose();
}
{ // Overclock lasts four seconds of play, not four seconds on the wall
  const overclock = (await import('../../../src/systems/api.js')).getSpell('volt_overclock'); const w = await play(), c = w.ctx, at = {};
  overclock.cast(w.player, c, null, 1); run(w, 1); const T = Date.now(); while (Date.now() - T < 4400) await new Promise((r) => setTimeout(r, 100));
  at.away = c.timeScale; run(w, 2.5); at.late = c.timeScale; run(w, 1); at.over = c.timeScale; ok('a paused spell waits', at.away === 0.5 && at.late === 0.5 && at.over === 1, JSON.stringify(at));
  overclock.cast(w.player, c, null, 1); run(w, 2); overclock.cast(w.player, c, null, 1); run(w, 3); const mid = c.timeScale; run(w, 1.5); ok('cast twice, it still ends at normal speed', mid === 0.5 && c.timeScale === 1); w.dispose();
}
{ // the lesson clock
  let t = 0; const real = performance.now; performance.now = () => t;
  const ed = { store: { parts: [], toJSON: () => ({}), load() {} }, selection: [], tool: 'select' }, L = new LessonRunner(ed, { id: 'x', title: 'x', steps: [{ say: '', done: () => false }, { say: '', done: () => false }] }, { persist: false });
  L.enterStep(0); const work = (s) => { for (let i = 0; i < s * 5; i++) { t += 200; L.tickClock(); } };
  work(10); L.pause(true); t += 8 * 3600e3; L.pause(false); const a = L.elapsed(); work(5); t += 3600e3; L.tickClock(); const b = L.elapsed();
  ok('hours away are not lesson time', a < 12 && b < 18, `${a.toFixed(1)} s, then ${b.toFixed(1)} s`); ok('coming back does not count as being stuck', !L.stalled()); work(STALL_S); ok('being stuck still does', L.stalled()); performance.now = real;
}
process.stdout.write(fail ? `${fail} FAILED\n` : 'All passed\n'); process.exit(fail ? 1 : 0);
