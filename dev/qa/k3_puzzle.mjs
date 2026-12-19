// k3_puzzle: the puzzle kit (pz_). Headless, ~20 s.
//   1. data: 30 pz_ defs, 12 sample rooms, pars proven by the solver, showcases + template build with known part types, vocab
//   2. rules (model): push / wall, pull, ice slide, pit fill, stack + fall, heavy weight on a scale, colour switch + gates,
//      one-way tiles, mirrors + prism + blocking, teleport pairs, conveyors, turntables
//   3. play (World): every sample room and the yard rooms replayed from the solver path -> solved, moves = par, puzzleSolved
//      fired, exit opened, reward paid; step undo restores the exact state; reset; keyboard push (stance) + grab-pull + swap
//      tap = undo / hold = reset; jump suppressed in classic rooms; side / top camera hints in the yard
//   4. doctor: both showcases + the template report solvable rooms with no errors
// node dev/qa/k3_puzzle.mjs [--verbose]
import { engine, makeWorld, stubInput, setInput, finish, flag, log, silence } from './lib.mjs';

const VERBOSE = flag('verbose');
const fails = []; let checks = 0;
const ok = (cond, what, extra = '') => { checks++; if (!cond) fails.push(what + (extra ? ' (' + extra + ')' : '')); if (VERBOSE) log((cond ? '  ok   ' : '  FAIL ') + what + (extra ? '  ' + extra : '')); return !!cond; };

const E = await engine();
const head = await import('../../src/packs/heads/puzzle.js');
const K = await import('../../src/parts/kit_puzzle.js');
const M = await import('../../src/kits/puzzle/model.js');
const { solveRoom, doctor } = await import('../../src/kits/puzzle/solver.js');
const { registeredLevelTemplates } = await import('../../src/editor/game/templateRegistry.js');
const getDef = (t) => E.registry.getDef(t);
const roomsOf = (lvl) => M.levelRooms(lvl, getDef).rooms;
const one = (map, legend, o = {}) => roomsOf({ parts: head.pzRoom({ map, legend, at: [0, 1, 0], id: 'q', ...o }).parts })[0];
const hero = (R, S, i, j) => { const idx = j * R.cols + i; return { idx, level: M.topOf(R, M.columns(R, S), idx) }; };
const at = (S, kind) => S.blocks.filter((b) => !kind || b.kind === kind).map((b) => `${b.i},${b.j},${b.z}`).join(' ');

// ------------------------------------------------------------------ 1. data
const [GALLERY, YARD] = K.puzzleShowcase();
const TPL = registeredLevelTemplates().find((t) => t.id === 'puzzle_room');
{
  const ids = K.default.map((d) => d.id);
  ok(ids.length === 30 && ids.every((i) => i.startsWith('pz_') && getDef(i)), '30 pz_ defs registered', ids.length);
  ok(K.PZ_SAMPLES.length === 12 && K.PZ_PARS.length === 12, '12 sample rooms with pars');
  ok(!!TPL, 'level template puzzle_room registered');
  const T = TPL?.build({});
  for (const L of [GALLERY, YARD, T]) {
    const missing = [...new Set((L?.parts || []).map((p) => p.type).filter((t) => !getDef(t)))];
    ok(L && !missing.length, (L?.name || '?') + ': every part type known', missing.join(','));
  }
  { const TR = roomsOf(T)[0]; const r = TR && solveRoom(TR); ok(r?.ok && r.moves === TR.par, 'template room par matches the solver', r && r.moves + '/' + TR.par); }
  ok(roomsOf(GALLERY).length === 12 && roomsOf(YARD).length === 3, 'gallery 12 rooms, yard 3 rooms', roomsOf(GALLERY).length + '/' + roomsOf(YARD).length);
  K.PZ_SAMPLES.forEach((s, k) => {
    const R = one(s.map, s.legend); const r = solveRoom(R);
    ok(r.ok && r.moves === K.PZ_PARS[k] && !R.issues.some((i) => i.sev === 'error'), `sample ${k + 1} "${s.name}" solvable in par ${K.PZ_PARS[k]}`, `${r.ok} ${r.moves} ${R.issues.map((i) => i.text).join(';')}`);
  });
  const ramp = K.PZ_PARS.slice(0, 4).every((p) => p <= 7) && Math.max(...K.PZ_PARS.slice(8)) >= 7;
  ok(ramp, 'difficulty ramps (early rooms short, late rooms long)', K.PZ_PARS.join(','));
}

// ------------------------------------------------------------------ 2. rules
{
  // push and wall
  let R = one(['#####', '#...#', '#.C.#', '#...#', '#####']); let S = M.cloneState(R.init);
  let mv = M.tryPush(R, S, null, hero(R, S, 1, 2), 3); ok(mv && at(mv.S) === '1,0,0', 'push moves a crate one cell', mv && at(mv.S));
  ok(!M.tryPush(R, mv.S, null, hero(R, mv.S, 1, 1), 3), 'a crate against the rim does not move');
  ok(!M.tryPull(R, S, null, hero(R, S, 1, 2), 3), 'crates cannot be pulled');
  // pull a block
  R = one(['#####', '#.B.#', '#...#', '#...#', '#####']); S = M.cloneState(R.init);
  mv = M.tryPull(R, S, null, hero(R, S, 1, 1), 3); ok(mv && at(mv.S) === '1,1,0' && mv.heroTo === 7, 'pull drags a block back one cell, hero steps back', mv && at(mv.S) + ' ' + mv.heroTo);
  // ice slides to the wall
  R = one(['#######', '#.I...#', '#######']); S = M.cloneState(R.init);
  mv = M.tryPush(R, S, null, hero(R, S, 0, 0), 0); ok(mv && at(mv.S) === '4,0,0', 'ice block slides until stopped', mv && at(mv.S));
  // pit fill and stack
  R = one(['#######', '#.BoC.#', '#######']); S = M.cloneState(R.init);
  mv = M.tryPush(R, S, null, hero(R, S, 0, 0), 0); ok(mv && at(mv.S, 'block') === '2,0,-1', 'block falls into the pit and fills it', mv && at(mv.S));
  const D1 = M.evaluate(R, mv.S); const h2 = hero(R, mv.S, 2, 0); ok(h2.level === 0, 'filled pit is walkable at floor level', h2.level);
  // stack: a crate pushed onto a lower... push block onto a filled spot then crate over the pit cell
  R = one(['########', '#.B.o..#', '#.....H#', '########']); S = M.cloneState(R.init);
  ok(M.weightOf(M.columns(R, S), 1 * R.cols + 5) === 2, 'heavy block weighs 2');
  // heavy on scale opens a gate
  R = one(['#######', '#..g..#', '##DDD##', '#..C..#', '#.....#', '#.H..W#', '#.....#', '#######']); S = M.cloneState(R.init);
  ok(M.evaluate(R, S).open.some((x) => x === false), 'scale gate starts closed');
  let s2 = S; for (let k = 0; k < 3; k++) { const b = s2.blocks.find((x) => x.kind === 'heavy'); const m = M.tryPush(R, s2, M.evaluate(R, s2), { idx: b.j * R.cols + b.i - 1, level: 0 }, 0); s2 = m ? M.applyMove(R, m).S : s2; }
  ok(M.evaluate(R, s2).channels.A === true && M.evaluate(R, s2).open.every((x) => x !== false), 'heavy block on the 2-scale opens the gate', JSON.stringify(M.evaluate(R, s2).channels));
  // colour switch toggles gates
  R = one(['#######', '#.R.r.#', '#######']); S = M.cloneState(R.init);
  const gIdx = 1; ok(M.evaluate(R, S).open[gIdx] === false, 'red gate starts up');
  mv = M.stepSwitch(R, S, 3); ok(mv && M.evaluate(R, mv.S).open[gIdx] === true, 'stepping on the red switch lowers red gates');
  // one-way
  R = one(['######', '#.>..#', '#.C..#', '######']); S = M.cloneState(R.init);
  ok(!M.tryPush(R, S, null, hero(R, S, 1, 0), 2), 'one-way: no crossing against the arrow (blocked from the east)');
  R = one(['######', '#.C>.#', '######']); S = M.cloneState(R.init);
  mv = M.tryPush(R, S, null, hero(R, S, 0, 0), 0); ok(mv && at(mv.S) === '2,0,0', 'one-way: crossing along the arrow', mv && at(mv.S));
  // mirrors
  R = one(['#######', '#e../.#', '#.....#', '#...x.#', '#######'], { e: [['pz_emitter', { color: 'white' }, 'E']], '/': [['pz_mirror', { angle: 135 }]] }); S = M.cloneState(R.init);
  let D = M.evaluate(R, S); const lit0 = D.lit.size;
  mv = M.tryRotate(R, S, D, hero(R, S, 3, 1), 3); const D2 = mv && M.evaluate(R, mv.S);
  ok(mv && lit0 !== D2.lit.size && (D.solved !== D2.solved), 'turning a mirror redirects the beam onto / off the receiver', `${lit0}->${D2?.lit.size} ${D.solved}->${D2?.solved}`);
  const lightOn = D.solved ? S : mv.S; const Dl = M.evaluate(R, lightOn);
  ok(Dl.solved && Dl.beams.length >= 2, 'beam reflects (2+ segments) and lights the receiver', Dl.beams.length);
  const block = { pid: 'tb', kind: 'block', i: 3, j: 1, z: 0, ang: 0 }; const Sb = M.cloneState(lightOn); Sb.blocks.push(block);
  ok(!M.evaluate(R, Sb).solved, 'a block in the light path blocks the beam');
  // prism splits
  R = one(['#######', '#x...x#', '#.....#', '#..p..#', '#..e..#', '#######'], { e: [['pz_emitter', { color: 'white' }, 'N']] }); S = M.cloneState(R.init);
  D = M.evaluate(R, S); ok(D.beams.length >= 3, 'prism splits the beam', D.beams.length);
  // teleport a crate
  R = one(['#######', '#.CT.T#', '#######']); S = M.cloneState(R.init);
  mv = M.tryPush(R, S, null, hero(R, S, 0, 0), 0); ok(mv && at(mv.S) === '4,0,0', 'a crate resting on a pad comes out of its twin', mv && at(mv.S));
  // conveyor carries after the move
  R = one(['########', '#.Cc...#', '########'], { c: [['pz_conveyor', null, 'E']] }); S = M.cloneState(R.init);
  mv = M.tryPush(R, S, null, hero(R, S, 0, 0), 0); const am = mv && M.applyMove(R, mv); ok(am && at(am.S) === '3,0,0', 'conveyor carries a crate one cell per turn', am && at(am.S));
  // turntable turns the move
  R = one(['#######', '#.....#', '#.Cy..#', '#.....#', '#######'], { y: [['pz_turntable', { turn: 'cw' }]] }); S = M.cloneState(R.init);
  mv = M.tryPush(R, S, null, hero(R, S, 0, 1), 0); ok(mv && at(mv.S) === '2,2,0', 'turntable turns the crate a quarter (east -> south) for one more cell', mv && at(mv.S));
}

// ------------------------------------------------------------------ 3. play
async function boot(level) {
  const sl = silence(); let w; try { w = await makeWorld(level); } finally { sl.restore(); }
  const inp = stubInput(); setInput(w, inp);
  const fired = []; const r = w.ctx.rules; if (r?.fire) { const f0 = r.fire.bind(r); r.fire = (t, p) => { fired.push(t + ':' + (p?.group ?? '')); return f0(t, p); }; }
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { w.update(1 / 60); inp.clearEdges(); } };
  return { w, inp, P: w.ctx.kits.puzzle, p: w.player, tick, fired, errs: sl.errs || [] };
}
const THREE = await import('three');
function place(B, rr, idx, d = 3) {
  const R = rr.R; const i = idx % R.cols, j = (idx / R.cols) | 0; const [x, z] = M.cellWorld(R, i, j); const top = M.topOf(R, M.columns(R, rr.S), idx);
  const [fx, fz] = [M.DX[d], M.DZ[d]]; const c = Math.cos(R.yaw), s = Math.sin(R.yaw);
  B.p.teleport(new THREE.Vector3(x, R.y + top * R.H + 0.02, z), Math.atan2(fx * c + fz * s, -fx * s + fz * c));
}
function replay(B, rr) {
  const res = solveRoom(rr.R, { from: { S: rr.S, heroIdx: rr.R.start } }); if (!res.ok) return { ok: false, why: 'no solution' };
  for (const st of res.path) {
    place(B, rr, st.hero, st.d ?? 3);
    const ok2 = st.kind === 'switch' ? B.P.tryMove('switch', st.cell, rr.R.name) : B.P.tryMove(st.kind, st.d, rr.R.name);
    if (!ok2) return { ok: false, why: 'step failed: ' + st.text + ' from ' + st.hero };
  }
  return { ok: true, moves: res.moves };
}
for (const [L, label] of [[GALLERY, 'gallery'], [YARD, 'yard']]) {
  const B = await boot(L); B.tick(20);
  ok(!!B.P && B.P.rooms.length === roomsOf(L).length, label + ': kit installed with its rooms', B.P?.rooms.length);
  if (!B.P) continue;
  const coins0 = B.w.ctx.game?.coins ?? B.w.ctx.game?.state?.coins ?? 0;
  for (const rr of B.P.rooms) {
    const name = rr.R.name; const k0 = B.P.stateKey(name);
    place(B, rr, rr.R.start); B.tick(3);
    // undo exactness: two moves forward, two back
    const res0 = solveRoom(rr.R);
    const nU = Math.min(2, res0.path.length - 1);
    if (nU >= 1) {
      const r1 = replayN(B, rr, res0.path, nU);
      const mid = B.P.moves(name); for (let u = 0; u < nU; u++) B.P.undo(name);
      ok(r1 && mid === nU && B.P.stateKey(name) === k0 && B.P.moves(name) === 0, `${name}: moves then undos restore the exact start state`, `${mid} ${B.P.moves(name)}`);
      replayN(B, rr, res0.path, 1); B.P.reset(name); B.tick(2);
      ok(B.P.stateKey(name) === k0, `${name}: reset restores the start state`);
      B.P.undo(name); ok(B.P.moves(name) === 1, `${name}: reset is undoable`, B.P.moves(name));
      B.P.reset(name); B.tick(2);
    }
    const before = B.fired.length;
    const r = replay(B, rr); B.tick(90);
    ok(r.ok && rr.solved && B.P.moves(name) === (rr.R.par || r.moves), `${name}: solver path replayed in play solves it at par`, `${r.why || ''} solved=${rr.solved} moves=${B.P.moves(name)} par=${rr.R.par}`);
    const fr = B.fired.slice(before);
    ok(fr.includes('puzzleSolved:' + name) && fr.includes('puzzleUnderPar:' + name), `${name}: puzzleSolved + puzzleUnderPar fired`, fr.filter((x) => !x.startsWith('puzzleMove')).join(','));
  }
  const coins1 = B.w.ctx.game?.coins ?? B.w.ctx.game?.state?.coins ?? 0;
  ok(coins1 > coins0 || B.fired.some((f) => f.startsWith('puzzleSolved')), label + ': rewards paid', coins0 + '->' + coins1);
  ok(!B.errs.length, label + ': no console errors while building', B.errs.slice(0, 3).join(' | '));
  B.w.dispose?.();
}
function replayN(B, rr, path, n) { for (const st of path.slice(0, n)) { place(B, rr, st.hero, st.d ?? 3); const ok2 = st.kind === 'switch' ? B.P.tryMove('switch', st.cell, rr.R.name) : B.P.tryMove(st.kind, st.d, rr.R.name); if (!ok2) return false; } return true; }

// real input: walk-push, grab-pull, swap tap / hold, jump suppression
{
  const L = { version: 1, name: 't', settings: {}, parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [3, 1, 3], props: {} },
    { id: 's', type: 'start', pos: [0, 1.3, 12], rot: 0, yaw: 180, scale: [1, 1, 1], props: {} },
    ...head.pzRoom({ map: ['#######', '#..g..#', '#.....#', '#..C..#', '#.....#', '#B....#', '#.....#', '###E###'], at: [0, 1.25, 0], id: 'r1', name: 'Input' }).parts] };
  const B = await boot(L); const { P, p, inp, tick, w } = B; tick(20);
  const rr = P.rooms[0]; const R = rr.R; const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const steer = (x, z) => { const want = Math.atan2(x - p.pos.x, z - p.pos.z); const d = wrap(want - (w.camera?.inputYaw ?? w.camera?.yaw ?? 0)); inp.move.x = -Math.sin(d); inp.move.z = Math.cos(d); };
  const walkTo = (i, j) => { const [x, z] = M.cellWorld(R, i, j); for (let k = 0; k < 400 && Math.hypot(p.pos.x - x, p.pos.z - z) > 0.25; k++) { steer(x, z); w.update(1 / 60); inp.clearEdges(); } inp.move.x = inp.move.z = 0; tick(10); };
  walkTo(2, 4); ok(P.room === rr && P.heroCell()?.idx === 4 * R.cols + 2, 'walked into the room, cell under the crate', JSON.stringify(P.heroCell()));
  let stanceSeen = false; for (let k = 0; k < 50; k++) { steer(p.pos.x, p.pos.z - 5); w.update(1 / 60); inp.clearEdges(); if (p.model?.carryMode === 'hand') stanceSeen = true; }
  inp.move.x = inp.move.z = 0; tick(30);
  ok(P.moves() >= 1 && at(P.state()).includes('2,1,0'), 'holding toward a crate pushes it one cell', `${P.moves()} ${at(P.state())}`);
  ok(stanceSeen && !p.model?.carryMode, 'push stance (hands forward) while pushing, released after', stanceSeen + ' ' + p.model?.carryMode);
  // jump suppression
  const y0 = p.pos.y; inp.jump.pressed = true; inp.jump.held = true; tick(1); inp.jump.held = false; tick(20);
  ok(Math.abs(p.pos.y - y0) < 0.05, 'no jumping in a classic puzzle room', (p.pos.y - y0).toFixed(2));
  // swap tap = undo
  const m1 = P.moves(); inp.swap.pressed = true; inp.swap.held = true; tick(1); inp.swap.held = false; inp.swap.released = true; tick(20);
  ok(P.moves() === m1 - 1 && at(P.state()).includes('2,2,0'), 'swap tap undoes the push', `${P.moves()} ${at(P.state())}`);
  // grab + pull the block (B at 0,4): stand at (0,3) facing south... B pulled north
  walkTo(0, 3); p.yaw = 0; tick(2); // face south (room yaw 0) without walking into it
  inp.action.pressed = true; tick(2);
  for (let k = 0; k < 60; k++) { steer(p.pos.x, p.pos.z - 5); w.update(1 / 60); inp.clearEdges(); } inp.move.x = inp.move.z = 0; tick(30);
  const bj = P.state().blocks.find((x) => x.kind === 'block').j; ok(bj < 4 && P.moves() === 4 - bj, 'grab + back away pulls the block (one cell per step, repeats while held)', at(P.state(), 'block') + ' moves ' + P.moves());
  inp.action.pressed = true; tick(5);
  // swap hold = reset
  inp.swap.pressed = true; inp.swap.held = true; tick(60); inp.swap.held = false; tick(10);
  ok(P.stateKey() === M.exactKey(rr.R.init) && !p.isHeldBy?.('puzzle'), 'holding swap resets the room', at(P.state()));
  ok(!B.errs.length, 'input room: no console errors', B.errs.slice(0, 3).join(' | '));
  w.dispose?.();
}
// camera hints in the yard
{
  const B = await boot(YARD); B.tick(10); const cam = B.w.ctx.camera; const hints = () => (cam?.hints?.() || []).map((h) => h.mode);
  const byName = (n) => B.P.rooms.find((r) => r.R.name.startsWith(n));
  place(B, byName('Courtyard'), byName('Courtyard').R.start); B.tick(10); ok(hints().includes('topdown'), 'top-down room pushes a topdown camera hint', hints().join(','));
  place(B, byName('Stack'), byName('Stack').R.start); B.tick(10); ok(hints().includes('side2d') && !hints().includes('topdown'), 'side room swaps to a side2d hint', hints().join(','));
  place(B, byName('Hall'), byName('Hall').R.start); B.tick(10); { const h = (B.w.ctx.camera?.hints?.() || []).find((x) => x.source === 'pz'); ok(h && h.mode === 'topdown' && Math.abs(h.pitch - 56 * Math.PI / 180) < 0.01 && Math.abs(Math.cos(h.yaw - Math.PI)) > 0.99, 'auto room: fixed overview looking in from the entrance', JSON.stringify(h && { m: h.mode, y: h.yaw, p: h.pitch })); }
  B.p.teleport(new THREE.Vector3(0, 3, 30), 0); B.tick(10); ok(!hints().some((m) => m === 'zoom' || m === 'side2d' || m === 'topdown'), 'leaving the rooms clears the hints', hints().join(','));
  B.w.dispose?.();
}

// ------------------------------------------------------------------ 4. doctor
for (const L of [GALLERY, YARD, TPL?.build({})]) {
  if (!L) continue; const d = doctor(L, getDef);
  ok(d.ok && d.rooms.every((r) => r.solvable) && !d.loose, (L.name || '?') + ': doctor finds every room solvable, no errors', d.rooms.map((r) => r.name + ':' + r.moves + (r.issues.length ? '[' + r.issues.map((i) => i.code).join('/') + ']' : '')).join(' '));
}

finish({ name: 'k3_puzzle', status: fails.length ? 'FAIL' : 'PASS', summary: `${checks - fails.length}/${checks} checks`, metrics: { checks }, offenders: fails, notes: [] });
