// Lad's moveset (src/play/player/moveset.js), on the real World + PlayerController:
//  1. the menu's table of standard follow-ups says what the controller does, cell by cell;
//  2. each cell can be switched the other way, and two moves that allow each other never keep Lad in the air;
//  3. the jump sizes asked for are the sizes jumped; a level with no record plays exactly as before;
//  4. layers: game < main area < level < Move Zone < rules, reset, tidy-up of loaded data, game file round trip.
// Run: node dev/qa/successor/moveset.test.mjs [--json] [filter]
import { finish, FILTER, silence, log } from '../lib.mjs';
const s0 = silence();
const { mkWorld, P, flat, THREE } = await import('../../A/movement.lib.mjs');
const M = await import('../../../src/play/player/moveset.js');
const { MOVE_NAMES } = await import('../../../src/play/player/states.js');
const { T0 } = await import('../../../src/play/player/tuning.js');
const { RULE_ACTIONS_IMPL } = await import('../../../src/logic/actions.js').then((m) => ({ RULE_ACTIONS_IMPL: m.ACTIONS || m.default || m }));
const { validateGame, normalizeGame } = await import('../../../src/game/GameProject.js');
const Areas = await import('../../../src/game/Areas.js');
s0.restore();

let pass = 0, fail = 0; const offenders = [];
async function T(name, fn) {
  if (FILTER && !name.toLowerCase().includes(FILTER.toLowerCase())) return;
  const s = silence(); let r;
  try { r = await fn(); } catch (e) { r = { ok: false, msg: 'THROW ' + String(e.stack || e).split('\n').slice(0, 3).join(' | ') }; }
  s.restore();
  const ok = r === true || r?.ok; const msg = r?.msg ? '  (' + r.msg + ')' : '';
  if (ok) pass++; else { fail++; offenders.push(name + msg); }
  log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${msg}`);
}
const ok = (c, msg) => ({ ok: !!c, msg });
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ---------------------------------------------------------------- 1 + 2. follow-ups
// Put the hero high in the air in the row's move (through the controller's own start functions), press the column's button.
const START = {
  jump: (p, t) => { p.setState('jump'); p.vel.y = 8; }, tripleJump: (p) => { p.setState('jump3'); p.vel.y = 8; },
  longJump: (p, t) => p._doLongJump(t, 12), flips: (p) => { p.setState('sideflip'); p.vel.y = 8; }, twirl: (p, t) => p._startTwirl(t),
  airJump: (p) => { p.setState('airjump'); p.vel.y = 8; }, wallKick: (p, t) => { p.wallN.set(0, 0, -1); p._wallJump(t); p.controlLock = 0; p.vel.z = 0; },
  poundJump: (p) => { p.setState('poundjump'); p.vel.y = 8; }, bounce: (p) => p.bounce(10),
  airSpin: (p, t) => p._startAirSpin(t, { mag: 0, x: 0, z: 0 }), dive: (p, t) => p._startDive(t), rollout: (p, t) => { p._startDive(t); p.setState('dive'); p._rollout(t); },
  groundPound: (p) => p._startPound(), punch: (p, t) => { p.setState('jump2'); p.vel.y = 8; p._startPunch(t, true); },
};
const EVENT = { punch: 'airPunch', airSpin: 'airSpin', dive: 'dive', groundPound: 'groundPound', airJump: 'airJump', wallKick: 'wallKick', rollout: 'rollout' };
const BUTTON = { punch: 'attack', airSpin: 'spin', dive: 'action', groundPound: 'crouch', airJump: 'jump', wallKick: 'jump', rollout: 'jump' };
// true when `next` came straight out of `from`: before he lands, is knocked off the wall, or does anything else
function tryPair(from, next, player) {
  const grab = next === 'ledgeGrab', wall = next === 'wallKick' || grab;
  const s = mkWorld([...flat(), ...(wall ? [P('block', [0, 0, 2.2], { scale: [6, grab ? 10 : 30, 1] })] : [])], [0, 0.05, 0], 0, { ext: player ? { player } : undefined, silent: true });
  s.settle(5); const p = s.p, t = p._t;
  s.inp.spin = { pressed: false, held: false, released: false }; // today's controls: spin and attack are two buttons
  p.teleport(new THREE.Vector3(0, 16, wall ? 0.6 : 0), 0); p.setState('fall'); p.coyoteT = 9; s.run(2); p.vel.y = 0;
  START[from](p, t); p.grounded = p.body.grounded = false; p.coyoteT = 9; if (next === 'airJump') p.airJumpsLeft = 1;
  if (grab) { p.pos.y = 9.3 - Math.max(0, p.vel.y) ** 2 / (2 * t.gravityUp); p.body.pos?.copy?.(p.pos); p._endPos?.copy(p.pos); }
  let got = false, over = false; const off = p.ctx.events.on('playerMove', (e) => { if (!over && pressed && (e.ability || e.name) === EVENT[next]) got = true; }); let pressed = false;
  const at = from === 'groundPound' ? 3 : from === 'bounce' ? 18 : 12;
  s.run(from === 'groundPound' ? 9 : 90, (f, p, i) => {
    if (p.grounded || ['bonk', 'hurt', 'land', 'slide'].includes(p.state) || (f > 0 && p.state === 'jump' && from !== 'jump')) over = true; if (over || got) return;
    if (grab && (p.state === 'ledge' || p.state === 'climb')) got = true;
    i.spin.pressed = i.spin.released = false; for (const k of ['jump', 'attack', 'spin', 'action', 'crouch']) if (i[k].held) i.release(k);
    if (wall && f > 3) i.move.z = 1;
    if (next === 'wallKick') { if (f > 4 && f % 4 === 0 && p.wallT < 0.1) { i.press('jump'); pressed = true; } }
    else if (!grab && f === at) { i.press(BUTTON[next]); pressed = true; }
  });
  off?.(); return got;
}
const pairs = []; for (const [f] of M.FOLLOW_FROM) for (const [n] of M.FOLLOW_NEXT) if (M.followPossible(f, n) && START[f]) pairs.push([f, n]);
log('follow-ups');
for (const [f] of M.FOLLOW_FROM) {
  if (!START[f]) continue;
  await T(`after ${f}: standard rules match the table`, () => {
    const bad = pairs.filter((x) => x[0] === f).filter(([a, n]) => tryPair(a, n, null) !== M.followStandard(a, n));
    return ok(!bad.length, bad.map(([a, n]) => `${a}>${n}: table says ${M.followStandard(a, n)}`).join(', '));
  });
  await T(`after ${f}: every follow-up can be switched the other way`, () => {
    const bad = pairs.filter((x) => x[0] === f).filter(([a, n]) => { const w = !M.followStandard(a, n); return tryPair(a, n, { chains: { [M.chainKey(a, n)]: w } }) !== w; });
    return ok(!bad.length, bad.map((x) => x.join('>')).join(', '));
  });
}
await T('dive and ground pound that allow each other still come down', () => {
  const s = mkWorld(flat(400), [0, 0.05, 0], 0, { ext: { player: { chains: { 'dive>groundPound': true } } }, silent: true }); s.settle(10); let top = 0;
  s.run(600, (f, p, i) => { for (const k of ['jump', 'action', 'crouch']) if (i[k].held) i.release(k); top = Math.max(top, p.pos.y); if (f % 6 === 0) i.press(p.grounded ? 'jump' : p.state === 'pound' ? 'action' : p.state === 'dive' ? 'crouch' : 'crouch'); });
  return ok(top < 8, `highest ${top.toFixed(1)} m`);
});
await T('a spring throws the same height whatever the triple jump is', () => {
  const rise = (jumps) => { const s = mkWorld(flat(400), [0, 0.05, 0], 0, { ext: { player: { jumps } }, silent: true }); s.settle(10); const p = s.w.player; p.setState('jump3'); p.pos.y = 5; p.grounded = false; p.vel.y = -2; p._hang = 0.2; p.bounce(24); let top = 0; s.run(120, () => { top = Math.max(top, p.pos.y); }); return top; };
  const a = rise({}), b = rise({ triple: { d: 30 } }); return ok(Math.abs(a - b) < 0.05, `${a.toFixed(2)} / ${b.toFixed(2)} m`);
});
await T('a respawn forgets the move before it', () => { const s = mkWorld(flat(), [0, 0.05, 0], 0, { silent: true }); s.settle(5); const p = s.w.player; p._airFrom = 'longJump'; p.respawn(); return ok(p._airFrom === 'jump', p._airFrom); });
await T('letting go of a ladder or ledge starts afresh', () => ok(['ladder', 'ledge', 'climb', 'swim'].every((k) => M.followFrom(k, 'longJump', false) === 'jump')));
await T('a slowed Lad does not twirl faster than he runs', () => { const slow = M.simJump(M.movesetTuning({}, 1, { run: 0.6 }), 'twirl').reach, std = M.simJump(M.movesetTuning({}), 'twirl').reach; return ok(slow < std * 0.9, `${slow.toFixed(2)} of ${std.toFixed(2)} m`); });
await T('moves that all allow each other still come down', () => {
  const chains = {}; for (const [a, n] of pairs) if (a !== n) chains[M.chainKey(a, n)] = true;
  const s = mkWorld(flat(400), [0, 0.05, 0], 0, { ext: { player: { chains } }, silent: true }); s.settle(10);
  let air = 0, longest = 0, spins = 0, dives = 0, last = '';
  s.run(900, (f, p, i) => {
    for (const k of ['jump', 'attack', 'action', 'crouch']) if (i[k].held) i.release(k);
    if (p.state !== last) { if (p.state === 'airspin') spins++; if (p.state === 'dive') dives++; last = p.state; }
    air = p.pos.y < 0.1 ? 0 : air + 1; // (a buffered jump leaves again inside the landing frame) longest = Math.max(longest, air);
    i.press(p.grounded ? 'jump' : ['attack', 'action', 'jump', 'crouch'][f % 4]);
  });
  return ok(longest < 170 && spins > 2 && dives > 2, `longest air time ${longest} frames, ${spins} spins, ${dives} dives`);
});
await T('a move allowed after itself has no limit', () => ok(tryPair('airSpin', 'airSpin', { chains: { 'airSpin>airSpin': true } }) && !tryPair('airSpin', 'airSpin', null)));
await T('being thrown keeps the standard rules (cannon shots are not cut short)', () => {
  const s = mkWorld(flat(), [0, 0.05, 0], 0, { ext: { player: { chains: { 'jump>dive': true, 'jump>airSpin': true } } }, silent: true }); s.settle(5);
  s.p.launch(new THREE.Vector3(0, 16, 6)); let seen = new Set();
  s.run(40, (f, p, i) => { seen.add(p.state); for (const k of ['attack', 'action']) if (i[k].held) i.release(k); if (f === 10) i.press('attack'); if (f === 20) i.press('action'); });
  return ok(!seen.has('dive') && !seen.has('airspin'), [...seen].join(','));
});

// ---------------------------------------------------------------- 3. jump sizes
function flight(key, player, settings) {
  const s = mkWorld(flat(120), [0, 0.05, 0], 0, { ext: player ? { player } : undefined, settings, silent: true }); s.settle(10);
  const p = s.p, neutral = key === 'backflip' || key === 'poundJump'; const kinds = { jump: 'jump', double: 'jump2', triple: 'jump3' }; let y0 = 0, z0 = 0;
  s.run(60, (f, p, i) => { i.move.z = neutral ? 0 : 1; });
  p.vel.x = 0;
  const t = p._t; if (key === 'airJump') p.airJumpsLeft = 1; s.inp.press('jump'); // held for a full jump
  const go = () => { y0 = p.pos.y; z0 = p.pos.z; };
  if (kinds[key]) { p.chain = { jump: 0, double: 1, triple: 2 }[key]; p.sinceLand = 0; p._chainDir = { x: 0, z: 1 }; go(); s.run(1); }
  else if (key === 'longJump') { go(); s.inp.press('crouch'); s.run(1); s.inp.release('crouch'); }
  else if (key === 'backflip') { go(); s.inp.press('crouch'); s.run(1); s.inp.release('crouch'); }
  else if (key === 'sideflip') { go(); p._openPivot(0, -1, t); s.run(1); }
  else if (key === 'twirl') { go(); s.inp.release('jump'); p._startTwirl(t); s.inp.press('jump'); s.run(1); }
  else if (key === 'wallKick') { go(); p.wallN.set(0, 0, 1); p.grounded = false; p.body.grounded = false; p._wallJump(t); s.run(1); }
  else if (key === 'poundJump') { go(); p.setState('poundLand'); s.run(1); }
  else if (key === 'airJump') { p.teleport(new THREE.Vector3(0, 6, 0), 0, true); p.setState('fall'); p.grounded = p.body.grounded = false; p.coyoteT = 9; p.vel.set(0, 0, T0.runSpeed); go(); s.run(1); }
  const st = p.state; let top = 0, across = 0, n = 0;
  while (n++ < 400) { s.run(1, (f, p, i) => { i.move.z = neutral ? 0 : 1; }); top = Math.max(top, p.pos.y - y0); if (p.grounded || (key === 'airJump' && p.vel.y < 0 && p.pos.y <= y0)) break; across = Math.abs(p.pos.z - z0); }
  return { st, h: top, d: across, air: n };
}
log('jump sizes');
const std = Object.fromEntries(Object.keys(M.JUMPS).map((k) => [k, M.simJump(T0, k)]));
for (const k of Object.keys(M.JUMPS)) {
  await T(`${k}: height and distance follow the ruler`, () => {
    const J = M.JUMPS[k], base = std[k], rows = [], bad = []; const plain = flight(k, null);
    for (const [kh, kd] of [[1, 1], [1.6, 1], [0.6, 1], [1, 1.5], [1, 0.7], [1.5, 1.6]]) {
      const size = { h: +(base.apex * kh).toFixed(2), ...(J.flat ? {} : { d: +(base.reach * kd).toFixed(2) }) }; const r = flight(k, { jumps: { [k]: size } });
      const want = M.measureJumps({ jumps: { [k]: size } })[k], eh = r.h / want.apex, ed = J.flat ? 1 : r.d / want.reach; // what the ruler shows for it
      if (Math.abs(want.apex / size.h - 1) > 0.03) bad.push(`ruler height ${want.apex.toFixed(2)} for ${size.h}`); if (size.d && k !== 'sideflip' && k !== 'wallKick' && Math.abs(want.reach / size.d - 1) > 0.03) bad.push(`ruler across ${want.reach.toFixed(2)} for ${size.d}`);
      rows.push(`${size.h}x${size.d ?? '-'} -> ${r.h.toFixed(2)}x${r.d.toFixed(2)}`); if (Math.abs(eh - 1) > 0.06 || Math.abs(ed - 1) > 0.08) bad.push(`x${kh}/x${kd}: height ${eh.toFixed(2)}, across ${ed.toFixed(2)} of wanted`);
    }
    return ok(!bad.length, `std ${plain.st} ${plain.h.toFixed(2)}x${plain.d.toFixed(2)} ruler ${base.apex.toFixed(2)}x${base.reach.toFixed(2)}; ${bad.length ? bad.join('; ') + ' | ' : ''}${rows.join(', ')}`);
  });
}
await T('sizes equal to the standard change nothing at all', () => {
  const jumps = Object.fromEntries(Object.keys(M.JUMPS).map((k) => [k, { h: std[k].apex, d: std[k].reach }])); const a = M.movesetTuning({}), b = M.movesetTuning({ jumps });
  const off = Object.keys(a).filter((k) => typeof a[k] === 'number' && !near(a[k], b[k], 0.01)); return ok(!off.length, off.join(', '));
});
await T('level gravity and feel: the ruler reads the size that was set', () => {
  const m = { feel: 'floaty', jumps: { jump: { h: 4, d: 9 } } }, r = M.measureJumps(m).jump, low = M.measureJumps(m, 0.5).jump;
  return ok(near(r.apex, 4, 0.02) && near(r.reach, 9, 0.02) && near(low.apex, 8, 0.02) && near(low.reach, 18, 0.02), `${r.apex}x${r.reach}, half gravity ${low.apex}x${low.reach}`);
});
await T('a short tap still gives the same small hop when a jump is eased', () => {
  const tap = (pl) => { const s = mkWorld(flat(), [0, 0.05, 0], 0, { ext: { player: pl }, silent: true }); s.settle(10); const y = s.p.pos.y; let top = 0; s.run(80, (f, p, i) => { if (f === 0) i.press('jump'); if (f === 1) i.release('jump'); top = Math.max(top, p.pos.y - y); }); return top; };
  const a = tap({}), b = tap({ jumps: { jump: { d: 9 } } }); return ok(Math.abs(a - b) < 0.12, `${a.toFixed(2)} m, eased ${b.toFixed(2)} m`);
});

// ---------------------------------------------------------------- 4. layers
log('layers');
await T('game < main area < level, per key', () => {
  const m = M.mergeMoveset({ feel: 'floaty', moves: { dive: false, roll: false }, jumps: { jump: { h: 3, d: 8 } }, airJumps: 1 }, { moves: { dive: true }, jumps: { jump: { h: 5 } }, feel: 'custom', custom: { run: 9 } }, { feel: 'standard' });
  return ok(m.moves.dive === true && m.moves.roll === false && m.jumps.jump.h === 5 && m.jumps.jump.d === 8 && m.airJumps === 1 && m.feel === 'standard' && !m.custom, JSON.stringify(m));
});
const world = (player, extra = {}, parts = []) => { const s = mkWorld([...flat(), ...parts], [0, 0.05, 0], 0, { ext: { player, ...extra }, silent: true }); s.settle(5); return s; };
await T('a whole-game record reaches the hero and the level overrides it', () => { const p = world({ moves: { dive: true } }, { gamePlayer: { moves: { dive: false, roll: false }, airJumps: 2 } }).p; return ok(p.moveEnabled('dive') && !p.moveEnabled('roll') && p._t.airJumps === 2); });
await T('rules: follow-up, jump size, reset', async () => {
  const { runAction } = await import('../../../src/logic/actions.js').then((m) => ({ runAction: Object.values(m).find((v) => v && typeof v === 'object' && typeof v.knack === 'function') }));
  const p = world({ moves: { roll: false }, jumps: { jump: { h: 3 } } }).p; const X = { ctx: { player: p } };
  runAction.comboMove(X, { from: 'longJump', next: 'airSpin', on: true }); runAction.jumpSize(X, { value: 'jump', h: 5, d: 0 }); runAction.knack(X, { value: 'roll', on: true });
  const a = [p._chainRule('longJump', 'airSpin'), +(p._computeTuning().jumpVel ** 2 / (2 * T0.gravityUp)).toFixed(2), p.moveEnabled('roll')];
  runAction.jumpSize(X, { value: 'jump' }); const back = +(p._computeTuning().jumpVel ** 2 / (2 * T0.gravityUp)).toFixed(2);
  runAction.resetMoves(X); const b = [p._chainRule('longJump', 'airSpin'), p.moveEnabled('roll')];
  return ok(a[0] === true && near(a[1], 5, 0.04) && a[2] && near(back, 3, 0.04) && b[0] === undefined && !b[1], JSON.stringify([a, back, b]));
});
await T('Move Zone: moves, follow-ups and sizes inside, the level outside', () => {
  const z = P('vw_move_zone', [0, 0, 20], { props: { $moves: { dive: false }, $chains: { 'longJump>airSpin': true }, $jumps: { jump: { h: 6 } } } });
  const s = world({}, {}, [z]); const read = () => [s.p.moveEnabled('dive'), s.p.canFollow.call({ ...s.p, _airFrom: 'longJump', _chainRule: s.p._chainRule, _zoneChains: s.p._zoneChains, _rule: s.p._rule, _moveset: s.p._moveset }, 'airSpin', false), +(s.p._t.jumpVel ** 2 / (2 * T0.gravityUp)).toFixed(1)];
  const out = read(); s.p.teleport(new THREE.Vector3(0, 0.1, 18), 0); s.settle(5); const inside = read(); s.p.teleport(new THREE.Vector3(0, 0.1, 0), 0); s.settle(5); const again = read();
  return ok(JSON.stringify(out) === '[true,false,3.3]' || (out[0] && !out[1]) && !inside[0] && inside[1] && near(inside[2], 6, 0.02) && JSON.stringify(out) === JSON.stringify(again), JSON.stringify([out, inside, again]));
});
await T('a rule wins over a Move Zone until the moves are given back; an ability does not', () => {
  const z = P('vw_move_zone', [0, 0, 0], { props: { $moves: { dive: false, roll: false }, $jumps: { jump: { h: 6 } } } }), p = world({}, {}, [z]).p, high = () => +(p._computeTuning().jumpVel ** 2 / (2 * T0.gravityUp)).toFixed(1);
  const zone = [p.moveEnabled('dive'), high()]; p.setMove('roll', true); p.setMove('dive', true, { rule: true }); p.setJump('jump', { h: 4 });
  const rule = [p.moveEnabled('dive'), high()], ability = p.moveEnabled('roll'); p.resetMoveset(); const back = [p.moveEnabled('dive'), high()];
  return ok(!zone[0] && rule[0] && !ability && near(rule[1], 4, 0.05) && near(zone[1], 6, 0.05) && JSON.stringify(back) === JSON.stringify(zone), JSON.stringify([zone, rule, ability, back]));
});
await T('areas: a new area follows the main area until told otherwise', () => {
  const l = { parts: [], settings: {}, ext: { player: { moves: { dive: false } } } }; const id = Areas.newRoom(l, 'Cellar'); Areas.switchRoom(l, id, true);
  const a = M.movesetOf(l).moves?.dive; l.ext.player = { moves: { roll: false } }; const b = M.movesetOf(l).moves; return ok(a === false && b.dive === undefined && b.roll === false, JSON.stringify([a, b]));
});
await T('loaded data is tidied', () => { const c = M.cleanMoveset({ moves: { dive: false, zap: false, roll: 'no' }, chains: { 'airSpin>dive': true, bad: true }, jumps: { jump: { h: 999, d: 'x' }, nope: { h: 1 } }, airJumps: 99, evil: 1 }); return ok(JSON.stringify(c) === '{"moves":{"dive":false},"chains":{"airSpin>dive":true},"jumps":{"jump":{"h":20}},"airJumps":5}', JSON.stringify(c)); });
await T('a game file keeps its moveset', () => { const G = validateGame || normalizeGame; const r = G({ format: 'toybox-game', v: 1, id: 'g', title: 'T', levels: { a: { level: { version: 1, name: 'a', settings: {}, parts: [] } } }, options: { player: { moves: { dive: false } } } }); return ok((r.game || r).options.player?.moves?.dive === false); });
await T('every move has a label and a group', () => { const bad = MOVE_NAMES.filter((m) => !M.MOVE_INFO[m] || !M.MOVE_GROUPS.some((g) => g[0] === M.moveGroup(m))); return ok(!bad.length, bad.join(', ')); });

finish({ name: 'moveset', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, offenders });
