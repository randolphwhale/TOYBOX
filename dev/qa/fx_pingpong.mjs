// fx_pingpong headless QA: table-tennis physics, rules, serve solver, and BALANCE by simulation.
//   physics: bounce restitution, spin kick on the table (topspin forward / backspin checks up), Magnus dip, net, shot solver accuracy
//   rules:   11 points win by 2, deuce serve alternation, best-of games and first-server alternation, serve / let / volley calls
//   balance: scripted human-like players (src/minigames/pingpong/bot.js: reaction, misjudgement, timing spread, spin reading)
//            against every AI tier; the medium AI vs a decent player must be a coin flip (40-60 %), easy clearly winnable, pro
//            only for strong / perfect play; rallies of real length; no degenerate strategy (standing still, mashing) wins.
// Usage: node dev/qa/fx_pingpong.mjs [--n 80] [--json]   (the medium coin-flip series runs 2n games)
import { opt, flag, finish, log } from './lib.mjs';
import { TABLE, BALL, makeBall, simulate, setSpin, solveShot, step, topspinOf } from '../../src/minigames/pingpong/physics.js';
import { MatchScore, Rally } from '../../src/minigames/pingpong/rules.js';
import { serveShot } from '../../src/minigames/pingpong/shots.js';
import { PingPongGame, HUMAN } from '../../src/minigames/pingpong/game.js';
import { PingPongAI, TIER_IDS, PERSONALITY_IDS } from '../../src/minigames/pingpong/ai.js';
import { PingPongBot } from '../../src/minigames/pingpong/bot.js';

let pass = 0, fail = 0; const offenders = [], metrics = {};
const ok = (c, m) => { if (c) { pass++; log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
const N = +opt('n', 80);

log('-- physics');
{
  const b = makeBall(); b.p.y = 0.3; b.p.z = -0.6; let top = 0, bounced = false;
  simulate(b, { maxT: 1.2, stopAt: (ev) => { if (ev.type === 'table') { if (bounced) return true; bounced = true; } return false; }, onStep: (s) => { if (bounced) top = Math.max(top, s.p.y); return false; } });
  ok(top > 0.2 && top < 0.26, `drop from 30 cm rebounds to ${(top * 100).toFixed(1)} cm (e = ${BALL.e})`);
  const kick = (spin) => { const s = makeBall(); s.p.y = BALL.r + 0.004; s.p.z = -0.8; s.v.z = 5; s.v.y = -2.5; setSpin(s, spin); /* same impact for all three */ let o = null; simulate(s, { maxT: 1, stopAt: (ev, x) => { if (ev.type === 'table') { o = { vz: x.v.z, top: topspinOf(x) }; return true; } return false; } }); return o; };
  const vt = kick(200), vf = kick(0), vb = kick(-200);
  ok(vt.vz > vf.vz + 0.3 && vb.vz <= vf.vz + 0.05, `spin on the bounce: topspin kicks on (${vt.vz.toFixed(2)} m/s), flat ${vf.vz.toFixed(2)}, backspin ${vb.vz.toFixed(2)} (sliding friction caps the check-up)`);
  ok(vf.top > 30 && vb.top < -30, `the table turns a flat ball into topspin (${vf.top.toFixed(0)} rad/s) while backspin survives (${vb.top.toFixed(0)}): it stays low and dies`);
  const land = (spin) => { const s = makeBall(); s.p.y = 0.25; s.p.z = -1.6; s.v.z = 10; s.v.y = 1.5; setSpin(s, spin); let z = null; simulate(s, { maxT: 2, stopAt: (ev) => { if (ev.type === 'table' || ev.type === 'floor') { z = ev.z ?? ev.p.z; return true; } return false; } }); return z; };
  ok(land(200) < land(0) - 0.15 && land(-200) > land(0) + 0.1, `Magnus: topspin dips (${land(200).toFixed(2)}), flat ${land(0).toFixed(2)}, backspin floats (${land(-200).toFixed(2)})`);
  const n = makeBall(); n.p.y = 0.11; n.p.z = -0.4; n.v.z = 8; const evs = simulate(n, { maxT: 2 }).events;
  ok(evs[0]?.type === 'net' && evs.find((e) => e.type === 'table')?.side === -1, 'a low ball hits the net and drops on the hitter\'s side (' + evs.slice(0, 3).map((e) => e.type).join(',') + ')');
  let worst = 0;
  for (const [vh, top, tx, tz] of [[6, 0, 0.3, 0.9], [9, 150, -0.4, 1.0], [5, -120, 0.2, 0.7], [14, 200, 0, 1.05], [3, -60, 0.1, 0.4]]) {
    const r = solveShot({ x: 0.1, y: 0.25, z: -1.6 }, tx, tz, vh, top, 0); worst = Math.max(worst, Math.hypot(r.land.x - tx, r.land.z - tz));
  }
  ok(worst < 0.03, `shot solver lands within ${(worst * 100).toFixed(1)} cm of its target`);
  let legal = 0, tot = 0;
  for (const kind of ['short', 'long', 'fast']) for (const spin of [-0.8, 0, 0.8]) for (const y of [0.15, 0.3, 0.45]) for (const aim of [-0.8, 0, 0.8]) {
    const s = makeBall(); s.p.x = 0.1; s.p.y = y; s.p.z = -1.55; serveShot(s, { kind, spin, aim }, { quality: 1, rng: () => 0.5 });
    const e = simulate(s, { maxT: 2 }).events.filter((x) => x.type !== 'net'); tot++;
    if (e[0]?.type === 'table' && e[0].side < 0 && e[1]?.type === 'table' && e[1].side > 0) legal++;
  }
  ok(legal / tot >= 0.95, `perfect serves are legal ${legal}/${tot} (every kind, spin, aim, contact height)`);
}

log('-- rules');
{
  const m = new MatchScore({ points: 11, bestOf: 3 }); const srv = [];
  for (let i = 0; i < 20; i++) { srv.push(m.server[0]); m.award(i % 2 ? 'rival' : 'player'); }
  ok(srv.join('') === 'pprrpprrpprrpprrpprr', 'serve passes every 2 points (' + srv.join('') + ')');
  ok(m.pts.player === 10 && m.pts.rival === 10 && m.status().deuce, '10-10 is deuce');
  const s1 = m.server; m.award('player'); const s2 = m.server; ok(s1 !== s2, 'at deuce the serve passes every point');
  ok(m.status().gamePoint === 'player', '11-10 is game point');
  m.award('rival'); ok(m.games.player === 0 && m.games.rival === 0, '11-11: no game yet (win by 2)');
  m.award('player'); m.award('player'); ok(m.games.player === 1 && m.gameNo === 2 && m.pts.player === 0, '13-11 wins the game, game 2 starts');
  ok(m.server === 'rival', 'the side that received first serves first in game 2');
  for (let i = 0; i < 11; i++) m.award('player'); ok(m.over && m.winner === 'player', 'best of 3: two games win the match');
  const r = new Rally('player');
  r.hit('player'); ok(r.table('rival')?.why === 'FAULT!', 'serve that skips the own half = fault');
  const r2 = new Rally('player'); r2.hit('player'); r2.table('player'); r2.net(); ok(r2.table('rival')?.let === true, 'serve clipping the net then landing in = let');
  const r3 = new Rally('player'); r3.hit('player'); r3.table('player'); r3.table('rival'); ok(r3.table('rival')?.winner === 'player', 'unreturned serve bouncing twice = point to the server');
  const r4 = new Rally('player'); r4.hit('player'); r4.table('player'); r4.table('rival'); r4.hit('rival'); ok(r4.hit('player', { ballOver: true })?.winner === 'rival', 'volley over the table = point lost');
  const r5 = new Rally('player'); r5.hit('player'); r5.table('player'); r5.table('rival'); r5.hit('rival'); ok(r5.hit('player', { ballOver: false, wouldLand: false })?.winner === 'player', 'volleying a ball that was going out = point won');
  const r6 = new Rally('player'); r6.hit('player'); r6.table('player'); r6.table('rival'); r6.hit('rival'); ok(r6.table('rival')?.winner === 'player', 'a return bouncing on its own half = point lost');
  const r7 = new Rally('player'); r7.hit('player'); r7.table('player'); r7.table('rival'); r7.hit('rival'); ok(r7.floor()?.winner === 'player', 'a return off the end = out');
}

log('-- balance (bestOf 1 to 11; human-like bots vs AI tiers)');
function match({ tier, skill, mode = 'keys', personality = 'allround', seed, ctrl = null }) {
  const g = new PingPongGame({ seed, bestOf: 1, firstServer: seed % 2 ? 'player' : 'rival' });
  g.setController('player', ctrl || new PingPongBot({ skill, mode })); g.setController('rival', new PingPongAI({ tier, personality }));
  g.start(); let n = 0; while (g.state !== 'over' && n < 300000) { g.step(1 / 240); n++; }
  return g;
}
function series(o, n = N) {
  let w = 0, pts = 0, ptsAll = 0; const sh = [], why = {}; let aces = 0, faults = 0, srvPts = 0, dur = 0;
  for (let i = 0; i < n; i++) {
    const g = match({ ...o, seed: 7000 + i * 13 }); if (g.score.winner === 'player') w++; dur += g.t;
    for (const p of g.stats.points) {
      ptsAll++; if (p.winner === 'player') pts++; sh.push(p.shots); why[p.why] = (why[p.why] || 0) + 1;
      if (p.server === 'rival') { srvPts++; if (p.why === 'ACE!') aces++; }
      if (p.server === 'player' && p.shots <= 1 && p.winner === 'rival') faults++;
    }
  }
  const avg = sh.reduce((a, b) => a + b, 0) / sh.length;
  return { win: w / n, ptShare: pts / ptsAll, rally: +avg.toFixed(2), long: sh.filter((s) => s >= 8).length / sh.length, aceRate: aces / Math.max(1, srvPts), botServeFault: faults / Math.max(1, ptsAll - srvPts), secs: dur / n };
}
const fmt = (r) => `bot wins ${(r.win * 100).toFixed(0)}% (points ${(r.ptShare * 100).toFixed(0)}%), rally ${r.rally} shots, ${(r.long * 100).toFixed(0)}% rallies >= 8, AI aces ${(r.aceRate * 100).toFixed(0)}%, bot serve faults ${(r.botServeFault * 100).toFixed(0)}%, ${r.secs.toFixed(0)} s / game`;
const table = {};
for (const tier of TIER_IDS) { table['decent_keys_vs_' + tier] = series({ tier, skill: 'decent' }, tier === 'medium' ? N * 2 : N); log(`  decent (keys) vs ${tier}: ${fmt(table['decent_keys_vs_' + tier])}`); }
table.decent_mouse_vs_medium = series({ tier: 'medium', skill: 'decent', mode: 'mouse' }); log(`  decent (mouse) vs medium: ${fmt(table.decent_mouse_vs_medium)}`);
table.novice_vs_easy = series({ tier: 'easy', skill: 'novice' }); log(`  novice vs easy: ${fmt(table.novice_vs_easy)}`);
table.strong_vs_hard = series({ tier: 'hard', skill: 'strong' }); log(`  strong vs hard: ${fmt(table.strong_vs_hard)}`);
table.strong_vs_pro = series({ tier: 'pro', skill: 'strong' }); log(`  strong vs pro: ${fmt(table.strong_vs_pro)}`);
table.perfect_vs_pro = series({ tier: 'pro', skill: 'perfect' }, Math.ceil(N / 3)); log(`  perfect vs pro: ${fmt(table.perfect_vs_pro)}`);
for (const pe of PERSONALITY_IDS) { table['decent_vs_medium_' + pe] = series({ tier: 'medium', skill: 'decent', personality: pe }, Math.ceil(N / 2)); log(`  decent vs medium ${pe}: ${fmt(table['decent_vs_medium_' + pe])}`); }
// degenerate strategies
class Passive { attach(g, s) { g.paddles[s].mode = 'keys'; } think(g, s) { if ((g.state === 'serve' || g.state === 'toss') && g.rally.server === s && g.stateT > 0.5 + (g.state === 'toss' ? g.tossIdeal - 0.5 : 0)) g.press(s, {}); } }
class Masher { attach(g, s) { this.g = g; g.paddles[s].mode = 'keys'; this.n = 0; } think(g, s) { if ((this.n++ % 72) === 0) g.press(s, { top: g.rng() < 0.5, smash: g.rng() < 0.2 }); } }
{
  let pts = 0, all = 0; for (let i = 0; i < 6; i++) { const g = match({ tier: 'easy', seed: 9 + i, ctrl: new Passive() }); for (const p of g.stats.points) { all++; if (p.winner === 'player') pts++; } }
  table.passive_vs_easy = { ptShare: pts / all }; log(`  standing still vs easy: ${(100 * pts / all).toFixed(0)}% of points`);
  let mp = 0, ma = 0, mw = 0; for (let i = 0; i < 6; i++) { const g = match({ tier: 'easy', seed: 19 + i, ctrl: new Masher() }); if (g.score.winner === 'player') mw++; for (const p of g.stats.points) { ma++; if (p.winner === 'player') mp++; } }
  table.masher_vs_easy = { ptShare: mp / ma, wins: mw }; log(`  mashing the hit button (no aiming) vs easy: ${(100 * mp / ma).toFixed(0)}% of points`);
}
metrics.balance = table;
const T = table;
ok(T.decent_keys_vs_easy.win >= 0.8, 'easy is clearly winnable for a decent player (' + (T.decent_keys_vs_easy.win * 100).toFixed(0) + '%)');
ok(T.novice_vs_easy.win >= 0.5, 'a novice beats easy at least half the time (' + (T.novice_vs_easy.win * 100).toFixed(0) + '%)');
ok(T.decent_keys_vs_medium.win >= 0.4 && T.decent_keys_vs_medium.win <= 0.6, 'medium vs a decent player is a coin flip: 40-60% (' + (T.decent_keys_vs_medium.win * 100).toFixed(0) + '%)');
ok(T.decent_mouse_vs_medium.win >= 0.3 && T.decent_mouse_vs_medium.win <= 0.7, 'mouse and keys schemes are on par vs medium (mouse ' + (T.decent_mouse_vs_medium.win * 100).toFixed(0) + '%)');
ok(T.decent_keys_vs_hard.win >= 0.1 && T.decent_keys_vs_hard.win <= 0.4, 'hard beats a decent player most of the time (' + (T.decent_keys_vs_hard.win * 100).toFixed(0) + '%)');
ok(T.strong_vs_hard.win >= 0.35 && T.strong_vs_hard.win <= 0.75, 'a strong player can take hard (' + (T.strong_vs_hard.win * 100).toFixed(0) + '%)');
ok(T.decent_keys_vs_pro.win <= 0.1, 'pro is out of reach for a decent player (' + (T.decent_keys_vs_pro.win * 100).toFixed(0) + '%)');
ok(T.perfect_vs_pro.win >= 0.4, 'pro is beatable with near-perfect play (' + (T.perfect_vs_pro.win * 100).toFixed(0) + '%)');
ok(T.decent_keys_vs_medium.rally >= 4 && T.decent_keys_vs_medium.rally <= 9, 'real rallies at medium: average ' + T.decent_keys_vs_medium.rally + ' shots');
ok(TIER_IDS.every((t, i) => i === 0 || T['decent_keys_vs_' + t].ptShare < T['decent_keys_vs_' + TIER_IDS[i - 1]].ptShare), 'each tier is harder than the last (point share falls)');
ok(T.decent_keys_vs_medium.aceRate < 0.12, 'serves are not free points (AI ace rate ' + (T.decent_keys_vs_medium.aceRate * 100).toFixed(0) + '%)');
ok(T.decent_keys_vs_medium.botServeFault < 0.08, 'a decent player rarely faults a serve (' + (T.decent_keys_vs_medium.botServeFault * 100).toFixed(0) + '%)');
ok(PERSONALITY_IDS.every((p) => T['decent_vs_medium_' + p].win >= 0.25 && T['decent_vs_medium_' + p].win <= 0.75), 'every rival style at medium stays fair (' + PERSONALITY_IDS.map((p) => p + ' ' + (T['decent_vs_medium_' + p].win * 100).toFixed(0) + '%').join(', ') + ')');
ok(T.passive_vs_easy.ptShare < 0.2, 'standing still loses (' + (T.passive_vs_easy.ptShare * 100).toFixed(0) + '% of points vs easy)');
ok(T.masher_vs_easy.wins === 0 && T.masher_vs_easy.ptShare < 0.35, 'mashing the button without moving never wins, even vs easy (' + (T.masher_vs_easy.ptShare * 100).toFixed(0) + '% of points: the easy rival\'s own errors)');
void TABLE; void step; void topspinOf; void HUMAN; void flag;
finish({ name: 'fx_pingpong', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, metrics, offenders });
