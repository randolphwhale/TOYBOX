// Computer against computer, to check balance: node dev/summons/sim.mjs [battles] [mode] [key=value of CFG ...]
import { MONS, CARDS, ITEMS } from './data.js';
import { CFG, newBattle, startRound, act, clone, rng, monsOf, unit, movesOf } from './rules.js';
import { plan, choose } from './brain.js';
const [N = 100, mode = 'speed', ...cfg] = process.argv.slice(2); let level = 'fair', levels = null;
for (const c of cfg) { const [k, v] = c.split('='); if (k === 'level') level = v; else if (k === 'vs') levels = v.split(','); else CFG[k] = v === 'true' ? true : v === 'false' ? false : +v; }
const ids = Object.keys(MONS), stat = {}, mvs = {}, T = { rounds: [], turns: [], first: 0, dec: 0, burst: 0, burstD: 0, dmg: 0, cower: 0, build: 0, bump: 0, lead: 0, leadN: 0, close: 0, storm: 0, item: 0, levelWin: 0, ms: 0, acts: 0 };
for (const i of ids) stat[i] = { n: 0, w: 0 };
export function party(r, team, n = 5, withCards = true) {
  const pool = ids.slice(), p = []; while (p.length < n) p.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const cards = Object.keys(CARDS), items = Object.keys(ITEMS), xs = [0, 2, 4, 6, 8];
  return p.map((sp, i) => { const m = [0, 1, 2, 3]; if (withCards && r() < 0.5) m[Math.floor(r() * 4)] = cards.splice(Math.floor(r() * cards.length), 1)[0]; const front = MONS[sp].role === 'front' ? 2 : 1; return { sp, moves: m, item: r() < 0.6 ? items[Math.floor(r() * 4)] : null, x: xs[i], y: team ? front : 8 - front }; });
}
for (let g = +(process.env.FROM || 0); g < +N + +(process.env.FROM || 0); g++) {
  const r = rng(g * 77 + 5), A = party(r, 0), B = party(r, 1), first = g % 2;
  const s = newBattle({ seed: g + 1, map: ['meadow', 'open', 'quarry', 'garden'][g % 4], parties: [A, B], mode, first }); startRound(s, null);
  let turns = 0, lead = null; const lv = (t) => (levels ? levels[t ^ (g % 2)] : level);
  while (!s.over && turns < 400) {
    if (mode !== 'speed' && s.active == null) act(s, { t: 'pickMon', id: choose(s, lv(s.side), r) });
    const u = unit(s, s.active), t0 = performance.now(), p = plan(s, lv(u.team), r); T.ms += performance.now() - t0; turns++; T.acts += p.acts.length - 1;
    for (const a of p.acts) {
      const log = []; if (s.over || s.active !== u.id) break; if (a.t === 'move') { const k = u.sp + ':' + movesOf(u)[a.i].name; mvs[k] = (mvs[k] || 0) + 1; } if (a.t === 'cower') T.cower++; if (a.t === 'item') T.item++;
      act(s, a, log); let inB = 0; for (const e of log) { if (e.t === 'burst') { T.burst++; T.burstD += e.n; } if (e.t === 'hurt') T.dmg += e.n; if (e.t === 'push' && e.bump) T.bump++; if (e.t === 'build') T.build++; if (e.t === 'storm') T.storm++; }
    }
    const a = monsOf(s, 0).length, b = monsOf(s, 1).length; if (lead === null && Math.abs(a - b) >= 1) lead = a > b ? 0 : 1;
  }
  const w = s.over ? s.over.winner : -1; T.rounds.push(s.round); T.turns.push(turns); if (w >= 0) { T.dec++; if (w === first) T.first++; if (levels && levels[w ^ (g % 2)] === levels[0]) T.levelWin++; if (lead !== null) { T.leadN++; if (lead === w) T.lead++; } if (monsOf(s, w).length <= 2) T.close++; }
  A.forEach((c) => { stat[c.sp].n++; if (w === 0) stat[c.sp].w++; }); B.forEach((c) => { stat[c.sp].n++; if (w === 1) stat[c.sp].w++; });
}
if (process.env.JSON_OUT) { const { writeFileSync } = await import('node:fs'); writeFileSync(process.env.JSON_OUT, JSON.stringify({ stat, mvs, T, N: +N })); process.exit(); }
const avg = (l) => l.reduce((a, b) => a + b, 0) / l.length, q = (l, p) => l.slice().sort((a, b) => a - b)[Math.floor(l.length * p)];
console.log(`${N} battles ${mode} ${cfg.join(' ')}\nrounds avg ${avg(T.rounds).toFixed(1)} (10%-90% ${q(T.rounds, .1)}-${q(T.rounds, .9)}), turns ${avg(T.turns).toFixed(0)}, decided ${T.dec}, storm rounds/battle ${(T.storm / N).toFixed(2)}`);
console.log(`side going first wins ${(100 * T.first / T.dec).toFixed(0)}%, first KO wins ${(100 * T.lead / T.leadN).toFixed(0)}%, winner left with 1-2: ${(100 * T.close / T.dec).toFixed(0)}%${levels ? `, ${levels[0]} beats ${levels[1]} ${(100 * T.levelWin / T.dec).toFixed(0)}%` : ''}`);
const tt = T.turns.reduce((a, b) => a + b, 0); console.log(`per battle: bursts ${(T.burst / N).toFixed(1)}, bumps ${(T.bump / N).toFixed(1)}, builds ${(T.build / N).toFixed(1)}, items ${(T.item / N).toFixed(1)}; cowers ${(100 * T.cower / tt).toFixed(0)}% of turns; actions per turn ${(T.acts / tt).toFixed(1)}; ${(T.ms / tt).toFixed(0)} ms per turn`);
console.log(ids.map((i) => `${i} ${(100 * stat[i].w / stat[i].n).toFixed(0)}%`).join('  '));
if (+N >= 60) for (const i of ids) console.log(i.padEnd(10), Object.entries(mvs).filter(([k]) => k.startsWith(i + ':') ).sort((a, b) => b[1] - a[1]).map(([k, v]) => k.split(':')[1] + ' ' + v).join(', '));
