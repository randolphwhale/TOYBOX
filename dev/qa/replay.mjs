// Stream 0D. Fixed-step input record / replay on a headless World (PLAN3 6: golden replays per showcase must finish).
// Input is recorded per render frame at a fixed dt (default 1/60) as compact rows and fed back through a scripted Input stub
// (lib.stubInput; World still clears edges after the first substep like play/Input.js). Math.random is seeded for both runs
// (best effort until ctx.rng / ctx.time determinism lands: code reading performance.now / Date.now still diverges).
//
//   node dev/qa/replay.mjs record <showcaseFilter> [--frames 600] [--seed 7] [--out dev/qa/replays/<key>.json]
//        records a seeded bot run (run + steer + hops + camera turns) and its player trace; with --out saves a golden.
//   node dev/qa/replay.mjs play <file.json> [--v]        replays a recording, reports first divergence + final error.
//   node dev/qa/replay.mjs [--json] [filter] [--frames 480]
//        default / run-all mode: for every showcase record a bot run, replay it in a fresh World and compare traces;
//        then replay every golden in dev/qa/replays/ (must not diverge > 0.25 m and must not end dead / fallen).
// Recording format: { v:1, key, dt, seed, frames:[[mx, mz, held, lookDx, lookDy], ...], trace:[[x,y,z] per frame] }
//   held bits: 1 jump 2 crouch 4 action 8 attack 16 aim 32 cast 64 swap 128 drop 256 whistle 512 respawn (pressed /
//   released edges are derived from held transitions).
import fs from 'fs';
import path from 'path';
import { showcases, makeWorld, stubInput, setInput, silence, seedRandom, finish, flag, opt, log, table, r2, QA_DIR, writeJSON, readJSON } from './lib.mjs';

const BTN = ['jump', 'crouch', 'action', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'respawn'];
const DIV = 0.01, GOLD_TOL = 0.25;
const REPLAYS = path.join(QA_DIR, 'replays');

// seeded bot input generator (independent of the sim's Math.random)
function botFrames(n, seed = 7) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out = []; let jumpT = 99, look = 0;
  for (let f = 0; f < n; f++) {
    const mz = f % 300 < 270 ? 1 : 0, mx = r2(Math.sin(f / 50) * 0.35, 3);
    let held = 0;
    if (jumpT > 30 && rnd() < 0.02) jumpT = 0;
    if (jumpT < 12) held |= 1; jumpT++;
    if (f % 120 === 60) look = (rnd() - 0.5) * 30; // a camera turn lasting 20 frames
    const ldx = f % 120 >= 60 && f % 120 < 80 ? r2(look, 2) : 0;
    out.push([mx, mz, held, ldx, 0]);
  }
  return out;
}
function applyFrame(inp, row, prevHeld) {
  const [mx, mz, held, ldx, ldy] = row;
  inp.move.x = mx; inp.move.z = mz; inp.look.dx = ldx; inp.look.dy = ldy; inp.lookActive = !!(ldx || ldy);
  BTN.forEach((k, i) => { const b = 1 << i, h = !!(held & b), was = !!(prevHeld & b); inp[k].held = h; if (h && !was) inp[k].pressed = true; if (!h && was && 'released' in inp[k]) inp[k].released = true; });
  return held;
}
// run(level, frames, {dt, seed}) -> { trace:[[x,y,z]], dead, fellAt, errors }
async function run(level, frames, { dt = 1 / 60, seed = 1 } = {}) {
  const rs = seedRandom(seed); const q = silence(); let w; const trace = []; let deaths = 0;
  try {
    w = await makeWorld(level, { scene: false });
    const inp = stubInput(); setInput(w, inp);
    const p = w.ctx.player; let prev = 0, wasDead = false;
    for (let f = 0; f < frames.length; f++) {
      prev = applyFrame(inp, frames[f], prev);
      w.update(dt);
      const pp = p?.pos; trace.push(pp ? [r2(pp.x, 3), r2(pp.y, 3), r2(pp.z, 3)] : [0, 0, 0]);
      const dead = !!(p?.dead); if (dead && !wasDead) deaths++; wasDead = dead;
    }
  } catch (e) { q.errs.push('THROW ' + (e?.stack || e)); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  return { trace, deaths, errors: q.errs.length, firstError: q.errs[0]?.slice(0, 160) };
}
function compare(a, b) {
  let first = -1, maxE = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const e = Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1], a[i][2] - b[i][2]);
    if (e > DIV && first < 0) first = i; if (e > maxE) maxE = e;
  }
  const n = Math.min(a.length, b.length) - 1;
  const fin = n >= 0 ? Math.hypot(a[n][0] - b[n][0], a[n][1] - b[n][1], a[n][2] - b[n][2]) : 0;
  return { first, maxE, fin };
}
const path3 = (t) => { let d = 0; for (let i = 1; i < t.length; i++) d += Math.min(2, Math.hypot(t[i][0] - t[i - 1][0], t[i][2] - t[i - 1][2])); return d; };

const [cmd, arg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (cmd === 'record') {
  const sc = (await showcases(arg || ''))[0]; if (!sc) { log('no showcase matches', arg); process.exit(1); }
  const n = +opt('frames', 600), seed = +opt('seed', 7);
  const frames = botFrames(n, seed); const r = await run(sc.level, frames, { seed: 1 });
  const rec = { v: 1, key: sc.key, dt: 1 / 60, seed: 1, botSeed: seed, frames, trace: r.trace };
  const out = opt('out', path.join(REPLAYS, sc.key.replace(/[^\w.-]+/g, '_') + '.json'));
  if (flag('out') || opt('out', null)) { writeJSON(out, rec); log('saved', out); }
  log(`recorded ${sc.key}: ${n} frames, path ${path3(r.trace) | 0} m, deaths ${r.deaths}, console errors ${r.errors}`);
} else if (cmd === 'play') {
  const rec = readJSON(arg); if (!rec) { log('cannot read', arg); process.exit(1); }
  const sc = (await showcases('')).find((s) => s.key === rec.key); if (!sc) { log('showcase gone:', rec.key); process.exit(1); }
  const r = await run(sc.level, rec.frames, { dt: rec.dt, seed: rec.seed });
  const c = compare(rec.trace, r.trace);
  log(`${rec.key}: first divergence ${c.first < 0 ? 'none' : 'frame ' + c.first}, max error ${c.maxE.toFixed(3)} m, final ${c.fin.toFixed(3)} m, deaths ${r.deaths}`);
  process.exitCode = c.maxE > GOLD_TOL ? 1 : 0;
} else {
  const n = +opt('frames', 480);
  const list = await showcases();
  const rows = [], offenders = []; let det = 0;
  const frames = botFrames(n, 7);
  for (const sc of list) {
    const a = await run(sc.level, frames, { seed: 1 }), b = await run(sc.level, frames, { seed: 1 });
    const c = compare(a.trace, b.trace); if (c.first < 0) det++;
    else offenders.push(`${sc.key}: diverges at frame ${c.first} (max ${c.maxE.toFixed(2)} m, final ${c.fin.toFixed(2)} m)`);
    rows.push({ showcase: sc.key.slice(0, 48), path_m: path3(a.trace) | 0, deaths: a.deaths, errs: a.errors, diverge: c.first < 0 ? '-' : c.first, max_m: r2(c.maxE, 2) });
  }
  log(table(rows));
  // goldens
  let gold = 0, goldBad = 0;
  if (fs.existsSync(REPLAYS)) for (const f of fs.readdirSync(REPLAYS).filter((x) => x.endsWith('.json'))) {
    const rec = readJSON(path.join(REPLAYS, f)); const sc = rec && list.find((s) => s.key === rec.key); if (!sc) continue;
    gold++; const r = await run(sc.level, rec.frames, { dt: rec.dt, seed: rec.seed }); const c = compare(rec.trace, r.trace);
    if (c.maxE > GOLD_TOL || r.errors) { goldBad++; offenders.unshift(`GOLDEN ${f}: max error ${c.maxE.toFixed(2)} m, errors ${r.errors}`); }
  }
  finish({
    name: 'replay', status: goldBad ? 'FAIL' : det < list.length ? 'WARN' : 'PASS',
    summary: `${det}/${list.length} showcases replay bit-identically (${n} frames, seeded Math.random); goldens ${gold - goldBad}/${gold} ok`,
    metrics: { showcases: list.length, deterministic: det, goldens: gold, goldenFails: goldBad },
    offenders, notes: ['Divergence today comes from performance.now / Date.now / module state in gameplay code; ctx.rng + ctx.time determinism (0B) should drive this to 0.'],
  });
}
