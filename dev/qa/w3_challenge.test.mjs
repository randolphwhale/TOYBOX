// W3-09 Challenge kit headless test (node dev/qa/w3_challenge.test.mjs [--json] [filter]).
//   1. registry: every ch_ part (kit + climb) and cw_ enemy 17-40 is registered, with props that carry tips
//   2. every part builds and plays 4 s on a test floor without errors / NaN (default props)
//   3. determinism: each showcase level run twice gives identical part states
//   4. course flow: start gate -> split -> goal = medal, record, ghost; no-hit fail; collect gate; time limit; instant retry
//   5. beat blocks follow the Beat Conductor; jump blocks follow jumps; rule verbs stop / reverse part clocks
import path from 'path';
import { engine, makeWorld, silence, finish, log, ROOT, FILTER, stubInput, setInput } from './lib.mjs';

const E = await engine();
const KC = await import(path.join(ROOT, 'src/parts/kit_challenge.js'));
const res = { name: 'w3_challenge', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const fail = (m) => { res.offenders.push(m); };
const DT = 1 / 60;
const run = (w, secs) => { for (let i = 0, n = Math.round(secs / DT); i < n; i++) w.update(DT); };
const floor = (extra = []) => ({ version: 1, name: 'ch test', settings: { sky: 'day', killY: -30 }, parts: [
  { id: 'g1', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [4, 1, 4], props: {} },
  { id: 's1', type: 'start', pos: [0, 1, -12], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ...extra] });
const P = (id, type, pos, props = {}, yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale: [1, 1, 1], props });
async function world(level) { const s = silence(); let w = null, err = null; try { w = await makeWorld(level); } catch (e) { err = e; } s.restore(); return { w, err, errs: s.errs }; }
function play(w, secs) { const s = silence(); let err = null; try { run(w, secs); } catch (e) { err = e; } s.restore(); return { err, errs: s.errs }; }
const ent = (w, id) => w.entities.find((e) => e.part?.id === id);

// ------------------------------------------------------------------ 1 registry
const all = E.registry.allDefs();
const ch = all.filter((d) => d.id.startsWith('ch_')), cw = all.filter((d) => /^cw_/.test(d.id));
const mine = KC.default.map((d) => d.id), cwMine = mine.filter((i) => i.startsWith('cw_'));
res.metrics.chParts = ch.length; res.metrics.cwNew = cwMine.filter((i) => !E.registry.getDef(i)?.hidden).length; res.metrics.cwTotal = cw.filter((d) => !d.hidden).length;
if (ch.length < 100) fail(`only ${ch.length} ch_ parts registered (want >= 100)`);
for (const id of mine) if (!E.registry.getDef(id)) fail('not registered: ' + id);
if (res.metrics.cwNew !== 24) fail(`clockwork 17-40: ${res.metrics.cwNew} visible defs (want 24)`);
for (const d of [...ch, ...cw.filter((x) => cwMine.includes(x.id))]) {
  if (d.hidden) continue;
  for (const [k, p] of Object.entries(d.props || {})) if (!k.startsWith('$') && p && typeof p === 'object' && !p.tip) { fail(`${d.id}.${k} has no tip`); break; }
  if (!d.description || d.description.length < 20) fail(d.id + ' description too short');
}

// ------------------------------------------------------------------ 2 every part plays
let built = 0; const NOW = Date.now();
for (const d of [...ch, ...cw.filter((x) => cwMine.includes(x.id))]) {
  if (FILTER && !d.id.includes(FILTER)) continue;
  const { w, err, errs } = await world(floor([P('t', d.id, [0, 1, 0])]));
  if (err || !w) { fail(`${d.id}: world ${err?.message || err}`); continue; }
  const r = play(w, 4);
  if (r.err) fail(`${d.id}: play ${r.err.message}`); const e = [...errs, ...r.errs].filter((x) => /challenge|ch_|cw_|kit/i.test(x) || /TypeError|ReferenceError/.test(x)); if (e.length) fail(`${d.id}: ${e[0].slice(0, 160)}`);
  for (const x of w.entities) if (x.pos && !Number.isFinite(x.pos.x + x.pos.y + x.pos.z)) { fail(`${d.id}: NaN position on ${x.part?.type}`); break; }
  if (d.id.startsWith('ch_') && d.create && !['ch_slip_tile', 'ch_thin_ledge', 'ch_kick_panel', 'ch_hang_ledge', 'ch_peg_wall'].includes(d.id)) { const t = ent(w, 't'); if (t?._static) fail(`${d.id}: no runtime entity (kit create missing)`); }
  built++; try { w.dispose?.(); } catch (e) { /* ignore */ }
}
res.metrics.partsPlayed = built; res.metrics.partsMs = Date.now() - NOW;

// ------------------------------------------------------------------ 3 determinism of the showcase pack
const pack = KC.challengeShowcase(); res.metrics.showcaseLevels = pack.length; if (pack.length < 5) fail('showcase has fewer than 5 levels');
const snap = (w) => w.entities.filter((e) => e.part?.type?.startsWith('ch_') || e.part?.type?.startsWith('cw_')).map((e) => [e.part.type, e.pos.x.toFixed(4), e.pos.y.toFixed(4), e.pos.z.toFixed(4), (e.yaw || 0).toFixed(4),
  ...(e.colliderDescs || []).map((c) => (c.offset || []).map((v) => (+v).toFixed(4)).join(',')), ...(e.colliders || []).map((c) => (c.enabled === false ? 0 : 1))].join(' ')).join('\n');
for (const lvl of pack) {
  const a = await world(lvl), b = await world(lvl); if (a.err || b.err) { fail(`${lvl.name}: ${a.err || b.err}`); continue; }
  const ra = play(a.w, 6), rb = play(b.w, 6); if (ra.err || rb.err) { fail(`${lvl.name}: play ${(ra.err || rb.err).message}`); continue; }
  const errs = [...a.errs, ...ra.errs].filter((x) => /TypeError|ReferenceError|challenge/.test(x)); if (errs.length) fail(`${lvl.name}: ${errs[0].slice(0, 160)}`);
  if (snap(a.w) !== snap(b.w)) fail(`${lvl.name}: two runs differ (not deterministic)`);
  if (!a.w.ctx.kits?.challenge) fail(`${lvl.name}: challenge kit not installed`);
}

// ------------------------------------------------------------------ 4 course flow
{
  const lvl = floor([P('sg', 'ch_start_gate', [0, 1, -8], { course: '', gold: 5, silver: 8, bronze: 12 }), P('sp', 'ch_split_gate', [0, 1, 0]), P('gg', 'ch_goal_gate', [0, 1, 8], { winLevel: false }), P('rb', 'ch_record_board', [6, 1, 0])]);
  const { w } = await world(lvl); const p = w.player, K = w.ctx.kits.challenge, C = K.course('');
  play(w, 0.2); if (C.state !== 'idle') fail('course should be idle before the start gate: ' + C.state);
  p.teleport({ x: 0, y: 1, z: -7 }); play(w, 0.2); if (C.state !== 'running') fail('crossing the start gate should start the clock: ' + C.state);
  play(w, 1); p.teleport({ x: 0, y: 1, z: 1 }); play(w, 0.1); if (C.splitTimes[0] == null) fail('split gate did not record');
  play(w, 1.5); p.teleport({ x: 0, y: 1, z: 9 }); play(w, 0.1);
  if (C.state !== 'done') fail('goal gate should finish the course: ' + C.state); else { res.metrics.courseTime = +C.result.time.toFixed(2); if (C.result.medal !== 'gold') fail('a 2.9 s run with gold 5 should be gold: ' + C.result.medal); if (!C.record.ghost || C.record.ghost.length < 50) fail('ghost not recorded'); }
  // instant retry: the Retry action restarts the level (world time back to ~0, course idle, record kept)
  const inp = stubInput(); setInput(w, inp); inp.respawn.pressed = true; play(w, DT); inp.respawn.pressed = false; await new Promise((r) => setTimeout(r, 5)); play(w, 0.05);
  const C2 = w.ctx.kits.challenge.course(''); if (w.ctx.time > 0.5) fail('instant retry did not restart the level (time ' + w.ctx.time.toFixed(2) + ')'); if (C2.state !== 'idle') fail('after retry the course should be idle: ' + C2.state); if (C2.record.best == null) fail('record lost on retry');
}
{ // no-hit
  const { w } = await world(floor([P('sg', 'ch_start_gate', [0, 1, -8], { course: 'nh', clear: 'nohit', startOn: 'levelStart', countdown: false }), P('gg', 'ch_goal_gate', [0, 1, 8], { course: 'nh', winLevel: false })]));
  play(w, 0.3); const C = w.ctx.kits.challenge.course('nh'); if (C.state !== 'running') fail('levelStart course should run: ' + C.state);
  w.player.iframes = 0; w.player.hurt?.(1, { from: w.player.pos.clone() }); play(w, 0.1); if (C.state !== 'failed') fail('no-hit run should fail after a hurt: ' + C.state);
}
{ // collect gate + time limit
  const { w } = await world(floor([P('sg', 'ch_start_gate', [0, 1, -8], { course: 'c', clear: 'collect', startOn: 'levelStart', countdown: false, limit: 30 }), P('gg', 'ch_goal_gate', [0, 1, 8], { course: 'c', winLevel: false }), P('c1', 'coin', [10, 1.5, 10])]));
  play(w, 0.3); const C = w.ctx.kits.challenge.course('c'); w.player.teleport({ x: 0, y: 1, z: 7 }); play(w, 0.1); w.player.teleport({ x: 0, y: 1, z: 9 }); play(w, 0.1);
  if (C.state === 'done') fail('collect course finished with a coin left');
  const { w: w2 } = await world(floor([P('sg', 'ch_start_gate', [0, 1, -8], { course: 't', startOn: 'levelStart', countdown: false, limit: 1 }), P('gg', 'ch_goal_gate', [0, 1, 8], { course: 't' })]));
  play(w2, 1.3); if (w2.ctx.kits.challenge.course('t').state !== 'failed') fail('time limit should fail the run');
}
{ // countdown freezes the hero then starts
  const { w } = await world(floor([P('sg', 'ch_start_gate', [0, 1, -8], { course: 'cd', startOn: 'levelStart', countdown: true })]));
  play(w, 1); const C = w.ctx.kits.challenge.course('cd'); if (C.state !== 'countdown') fail('countdown expected: ' + C.state); play(w, 2.3); if (C.state !== 'running') fail('countdown should end running: ' + C.state);
}

// ------------------------------------------------------------------ 5 beat / jump / rule verbs
{
  const { w } = await world(floor([P('bc', 'ch_beat_conductor', [6, 1, 6], { bpm: 120 }), P('r', 'ch_beat_red', [0, 1, 0]), P('b', 'ch_beat_blue', [3, 1, 0]), P('y', 'ch_beat_yellow', [-3, 1, 0])]));
  const on = (id) => ent(w, id).colliders[0].enabled !== false;
  play(w, 0.25); const s1 = [on('r'), on('b'), on('y')]; play(w, 0.5); const s2 = on('y'); play(w, 0.5); const s3 = [on('r'), on('b')];
  if (!(s1[0] && !s1[1] && s1[2])) fail('beat 0: red solid, blue ghost, yellow solid expected ' + s1);
  if (s2) fail('beat 1: yellow should be a ghost'); if (!(!s3[0] && s3[1])) fail('beat 2: blue solid, red ghost expected ' + s3);
  if (Math.abs((w.ctx.beat?.bpm || 0) - 120) > 0.01) fail('conductor did not set the tempo');
}
{
  const { w } = await world(floor([P('jr', 'ch_jump_block_red', [0, 1, 0]), P('jb', 'ch_jump_block_blue', [3, 1, 0])]));
  play(w, 0.2); const r0 = ent(w, 'jr').colliders[0].enabled !== false; w.ctx.__chJumps.n++; play(w, 0.1); const r1 = ent(w, 'jr').colliders[0].enabled !== false, b1 = ent(w, 'jb').colliders[0].enabled !== false;
  if (!(r0 && !r1 && b1)) fail('jump blocks should swap on a jump');
}
{
  const { w } = await world(floor([P('cr', 'ch_crusher', [0, 1, 0], { period: 3 })]));
  play(w, 1.0); const c = ent(w, 'cr'); c.onRuleAction('motionStop', {}); const y0 = c.colliderDescs[0].offset[1]; play(w, 1.5); const y1 = c.colliderDescs[0].offset[1];
  if (Math.abs(y0 - y1) > 1e-6) fail('motionStop should freeze the crusher'); c.onRuleAction('motionStart', {}); play(w, 2); if (Math.abs(c.colliderDescs[0].offset[1] - y1) < 1e-6) fail('motionStart should resume the crusher');
}
res.status = res.offenders.length ? 'FAIL' : 'PASS';
res.summary = `${res.metrics.chParts} ch_ parts, ${res.metrics.cwNew} new clockwork (${res.metrics.cwTotal} total), ${built} parts played, ${pack.length} showcase courses; ${res.offenders.length} problems`;
finish(res);
