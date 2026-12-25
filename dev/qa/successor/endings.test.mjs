// The black and white endings: Finish Line, Goal Pole and Finish Zone do what their legacy pieces did, at every size and turn, and their cloth moves.
// Run: node dev/qa/successor/endings.test.mjs
import * as THREE from 'three';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0; const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL', m, d); } };
const part = (type, pos, o = {}) => ({ id: o.id || type, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
async function stage(parts, ext = {}) {
  const w = await makeWorld({ name: 'Endings', version: 1, ext, settings: { killY: -30 }, parts: [part('start', [0, 0, -20]), part('terrain_block', [0, -1, 0], { scale: [30, 1, 30] }), ...parts] });
  const input = stubInput(); setInput(w, input); for (let i = 0; i < 20; i++) w.update(1 / 60);
  return { w, input, p: w.player, e: w.entities.find((x) => x.part?.type === parts[0].type), tick: (n, f) => { for (let i = 0; i < n; i++) { f?.(i); w.update(1 / 60); } } };
}
const cloth = (e, name = 'canvas') => e.object3D.getObjectByName(name), shape = (m) => [...m.geometry.attributes.position.array.slice(0, 300)].map((v) => v.toFixed(3)).join();
const goTo = (S, x, y, z) => { S.p.teleport(new THREE.Vector3(x, y, z), 0); S.p.vel.set(0, 0, 0); };
// walk him along a line in the piece's own space
function walk(S, x, from, to, k = 1, n = 60) {
  const { p, e, tick } = S, c = Math.cos(e.yaw), s = Math.sin(e.yaw), at = (z) => [e.pos.x + x * k * c + z * s, e.pos.z - x * k * s + z * c];
  goTo(S, at(from)[0], 0.02, at(from)[1]); tick(2); tick(n, (i) => { const [X, Z] = at(from + (to - from) * (i / n)); p.vel.x = (X - p.pos.x) * 60; p.vel.z = (Z - p.pos.z) * 60; p.pos.set(X, p.pos.y, Z); });
}

// ---- Finish Line: crossing between the poles ends the race, from either side; passing beside them does not
for (const type of ['finish_line', 'race_finish']) for (const o of [{}, { yaw: 90 }, { scale: [2, 2, 2] }]) for (const [x, dir, want] of [[0, 1, true], [2, -1, true], [4.2, 1, false]]) {
  const S = await stage([part(type, [0, 0, 0], o)]), k = o.scale?.[0] || 1, name = `${type} ${JSON.stringify(o)} at ${x}, ${dir}`;
  walk(S, x, -3 * dir, 3 * dir, k); ok(!!S.w.ctx.objectives?.race?.finished === want, name, JSON.stringify(S.w.ctx.objectives?.race));
}
{ // the cloth is each piece's own, moves, and billows after a crossing; the poles stop him
  const S = await stage([part('race_finish', [0, 0, 0], { id: 'a' }), part('race_finish', [0, 0, 12], { id: 'b' })]), [a, b] = S.w.entities.filter((e) => e.part?.type === 'race_finish');
  ok(cloth(a).geometry !== cloth(b).geometry, 'two finish lines have a cloth each'); const was = shape(cloth(a)); S.tick(20); ok(shape(cloth(a)) !== was, 'the cloth waves');
  walk(S, 0, -3, 3); ok(a.since < 2 && b.since > 5, 'only the one he crossed billows', `${a.since} ${b.since}`);
  goTo(S, 3, 0.02, -2.5); S.input.move = { x: 0, y: 0 }; S.tick(90, () => { S.p.vel.z = 5; S.p.vel.x = 0; }); ok(S.p.pos.z < -0.1 || Math.abs(S.p.pos.x - 3) > 0.4, 'a pole stands in his way', S.p.pos.toArray().map((v) => v.toFixed(2)).join());
}
// ---- Goal Pole: the higher he catches it, the more points, and the flag slides down
for (const height of [4, 8, 20]) {
  const got = {}; for (const type of ['ch_goal_flag', 'ch_goal_pole']) for (const high of [0.15, 0.95]) {
    const S = await stage([part(type, [0, 0, 0], { props: { height, winLevel: false } }), part('ch_start_gate', [0, 0, -12], { props: { startOn: 'levelStart', countdown: false } })]), { e, p } = S; S.tick(10);
    let bonus = 0; const C = e.C, fin = C.finish.bind(C); C.finish = (g, q) => { bonus = q.bonus; return fin(g, q); };
    const flag = e.object3D.getObjectByName('flag') || e.refs.flag, y0 = flag.position.y; goTo(S, 0.3, height * high, 0); S.tick(4); ok(e.grabbed, `${type} ${height} m: grabbed at ${high}`);
    S.tick(120); ok(y0 - flag.position.y > (type === 'ch_goal_pole' ? height - 2.6 : height - 1), `${type} ${height} m: the flag slides down`, `${y0} ${flag.position.y}`); got[type + high] = bonus;
  }
  ok(got['ch_goal_pole0.95'] > got['ch_goal_pole0.15'], `${height} m: higher is worth more`, JSON.stringify(got));
  for (const h of [0.15, 0.95]) ok(Math.abs(got['ch_goal_pole' + h] - got['ch_goal_flag' + h]) <= 150, `${height} m: about the points of the legacy pole`, JSON.stringify(got));
}
// ---- Finish Zone: wins, scores for him and for a ball, and its flags rise and sink
const mode = (o) => ({ mode: { countIn: false, results: false, ...o } }), M = (S) => S.w.ctx.kits?.mode;
for (const o of [{}, { yaw: 45, props: { width: 9, depth: 3 } }, { props: { width: 2, depth: 2 } }]) {
  const S = await stage([part('md_finish_zone', [0, 0, 0], o)], mode({ win: 'goal' })), name = 'Finish Zone ' + JSON.stringify(o), { e } = S; S.tick(5); ok(M(S)?.running, name + ': the mode runs');
  const f = e.object3D.getObjectByName('flagL'), low = f.position.y; walk(S, 0, -5, 0, 1, 50); ok(M(S).state === 'over' && M(S).result.won, name + ': reaching it wins', M(S).state);
  S.tick(90); ok(f.position.y > low + 0.7, name + ': the flags are up', `${low} ${f.position.y}`); ok(S.p.pos.y > 0.03, name + ': he stands on the mat, not in it', S.p.pos.y);
}
{ const S = await stage([part('md_finish_zone', [0, 0, 0], { props: { points: 5 } })], mode({ win: 'score', target: 99 })), { e } = S, f = e.object3D.getObjectByName('flagR'), low = f.position.y; S.tick(5);
  walk(S, 0, -5, 0); ok(M(S).score() === 5, 'other modes: it scores', M(S).score()); S.tick(80); const up = f.position.y; walk(S, 0, 0, 5); S.tick(200); ok(up > low + 0.7 && Math.abs(f.position.y - low) < 0.05, 'the flags sink again', `${low} ${up} ${f.position.y}`);
  walk(S, 0, -5, 0); ok(M(S).score() === 10, 'and it scores again', M(S).score()); S.tick(80); ok(f.position.y > low + 0.7, 'and they rise again'); }
for (const speed of [3, 7]) { const S = await stage([part('md_finish_zone', [0, 0, 0], { props: { who: 'ball', points: 1 } }), part('sport_ball', [0, 0.2, -5])], mode({ win: 'score', target: 99 })), b = S.w.entities.find((e) => e.part?.type === 'sport_ball');
  S.tick(5); S.tick(120, (i) => { if (i < 60) b.body.vel.z = speed; }); ok(M(S).score() === 1, `a ball at ${speed} m/s rolls onto the mat and scores`, `${M(S).score()} ball at ${b.pos.toArray().map((v) => v.toFixed(2)).join()}`); }
// ---- a level made in the successor with the old ids gets these; what only the old Finish Zone had is left behind
{ const { sortPieces } = await import('../../../src/systems/pieceEra.js'); const lv = (from) => sortPieces({ settings: { pieces: { v: 9, from } }, parts: [part('finish_line', [0, 0, 0]), part('ch_goal_flag', [0, 0, 0], { props: { height: 12 } }), part('md_goal_zone', [0, 0, 0], { props: { width: 7, label: 'GOAL', color: '#ff0000' } })], ext: { rules: [{ then: [{ do: 'sound', value: 'finish_line' }] }] } });
  const n = lv('successor'), l = lv('legacy'); ok(n.parts.map((x) => x.type).join() === 'race_finish,ch_goal_pole,md_finish_zone' && n.parts[1].props.height === 12 && n.parts[2].props.width === 7 && !('label' in n.parts[2].props), 'successor levels get the new ones', JSON.stringify(n.parts));
  ok(n.ext.rules[0].then[0].value === 'finish_line', 'the sound called finish_line keeps its name'); ok(l.parts.map((x) => x.type).join() === 'finish_line,ch_goal_flag,md_goal_zone', 'legacy levels keep the old ones'); }
console.log(`endings: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
