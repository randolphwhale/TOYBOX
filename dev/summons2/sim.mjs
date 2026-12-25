// Computer against computer, to check balance: node dev/summons2/sim.mjs [battles] [mode] [key=value of CFG ...]
import { MONS, CARDS, ITEMS, GEAR } from './data.js';
import { CFG, setSize, GIFTS, newBattle, startRound, act, clone, rng, monsOf, unit, movesOf } from './rules.js';
import { plan, choose } from './brain.js';
const [N = 100, mode = 'speed', ...cfg] = process.argv.slice(2); let level = 'fair', levels = null;
for (const c of cfg) { const [k, v] = c.split('='); if (k === 'level') level = v; else if (k === 'vs') levels = v.split(','); else if (k === 'n') setSize(+v); else CFG[k] = v === 'true' ? true : v === 'false' ? false : +v; }
const cardStat = {}, bad = {}; const ids = Object.keys(MONS), stat = {}, mvs = {}, T = { rounds: [], turns: [], first: 0, dec: 0, burst: 0, burstD: 0, dmg: 0, cower: 0, build: 0, bump: 0, lead: 0, leadN: 0, close: 0, storm: 0, item: 0, levelWin: 0, ms: 0, acts: 0 };
for (const i of ids) stat[i] = { n: 0, w: 0 };
export function party(r, team, n = 5) {
  const pool = ids.slice(), p = [], N = CFG.size, own = new Set(), take = (l) => { const f = l.filter((c) => !own.has(c)); const c = f[Math.floor(r() * f.length)]; if (c) own.add(c); return c; }; while (p.length < n) p.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const weapons = Object.keys(CARDS).filter((c) => CARDS[c].kind === 'weapon'), gear = Object.keys(GEAR);
  return p.map((sp, i) => { const d = MONS[sp], m = [0, 1, 2, 3], q = [1, 2, 3]; const put = (c) => { if (c) m[q.splice(Math.floor(r() * q.length), 1)[0]] = c; }; if (r() < 0.45) put(take(d.learns)); if (d.hands && r() < 0.35) put(take(weapons.filter((c) => !CARDS[c].two || d.hands > 1))); const front = d.role === 'front' ? 2 : 1; return { sp, moves: m, items: r() < 0.6 ? [GIFTS[Math.floor(r() * GIFTS.length)]] : [], gear: r() < 0.6 ? take(gear) : null, x: Math.round((i + 0.5) * N / n - 0.5), y: team ? front : N - 1 - front }; });
}
for (let g = +(process.env.FROM || 0); g < +N + +(process.env.FROM || 0); g++) {
  const r = rng(g * 77 + 5), A = party(r, 0), B = party(r, 1), first = g % 2;
  const s = newBattle({ seed: g + 1, map: ['meadow', 'open', 'quarry', 'garden', 'wood', 'rink'][g % 6], parties: [A, B], mode, first }); startRound(s, null);
  let turns = 0, lead = null; const lv = (t) => (levels ? levels[t ^ (g % 2)] : level);
  while (!s.over && turns < 400) {
    if (mode !== 'speed' && s.active == null) act(s, { t: 'pickMon', id: choose(s, lv(s.side), r) });
    const u = unit(s, s.active), t0 = performance.now(), p = plan(s, lv(u.team), r); T.ms += performance.now() - t0; turns++; T.acts += p.acts.length - 1;
    for (const a of p.acts) {
      const log = []; if (s.over || s.active !== u.id) break; if (a.t === 'move') { const k = u.sp + ':' + movesOf(u, s)[a.i].name; mvs[k] = (mvs[k] || 0) + 1; } if (a.t === 'cower') T.cower++; if (a.t === 'item') T.item++;
      if (!act(s, a, log)) bad[a.t] = (bad[a.t] || 0) + 1; for (const q of s.units) if (!Number.isFinite(q.hp) || q.x < 0 || q.x >= s.n || (!q.dead && !q.under && s.units.some((o) => o !== q && !o.dead && !o.under && o.x === q.x && o.y === q.y))) throw new Error('two on one tile or off the board after ' + JSON.stringify(a) + ' by ' + u.sp + ' seed ' + g + JSON.stringify(log)); for (const e of log) mvs['ev:' + e.t] = (mvs['ev:' + e.t] || 0) + 1; let inB = 0; for (const e of log) { if (e.t === 'burst') { T.burst++; T.burstD += e.n; } if (e.t === 'hurt') T.dmg += e.n; if (e.t === 'push' && e.bump) T.bump++; if (e.t === 'build') T.build++; if (e.t === 'storm') T.storm++; }
    }
    const a = monsOf(s, 0).length, b = monsOf(s, 1).length; if (lead === null && Math.abs(a - b) >= 1) lead = a > b ? 0 : 1;
  }
  const w = s.over ? s.over.winner : -1; T.rounds.push(s.round); T.turns.push(turns); if (w >= 0) { T.dec++; if (w === first) T.first++; if (levels && levels[w ^ (g % 2)] === levels[0]) T.levelWin++; if (lead !== null) { T.leadN++; if (lead === w) T.lead++; } if (monsOf(s, w).length <= 2) T.close++; }
  [A, B].forEach((l, t) => l.forEach((c) => { for (const k of [...c.moves.filter((m) => typeof m !== 'number'), ...(c.gear ? [c.gear] : [])]) { cardStat[k] ||= { n: 0, w: 0 }; cardStat[k].n++; if (w === t) cardStat[k].w++; } }));
  A.forEach((c) => { stat[c.sp].n++; if (w === 0) stat[c.sp].w++; }); B.forEach((c) => { stat[c.sp].n++; if (w === 1) stat[c.sp].w++; });
}
if (process.env.JSON_OUT) { const { writeFileSync } = await import('node:fs'); writeFileSync(process.env.JSON_OUT, JSON.stringify({ stat, cardStat, bad, mvs, T, N: +N })); process.exit(); }
const avg = (l) => l.reduce((a, b) => a + b, 0) / l.length, q = (l, p) => l.slice().sort((a, b) => a - b)[Math.floor(l.length * p)];
console.log(`${N} battles ${mode} ${cfg.join(' ')}\nrounds avg ${avg(T.rounds).toFixed(1)} (10%-90% ${q(T.rounds, .1)}-${q(T.rounds, .9)}), turns ${avg(T.turns).toFixed(0)}, decided ${T.dec}, storm rounds/battle ${(T.storm / N).toFixed(2)}`);
console.log(`side going first wins ${(100 * T.first / T.dec).toFixed(0)}%, first KO wins ${(100 * T.lead / T.leadN).toFixed(0)}%, winner left with 1-2: ${(100 * T.close / T.dec).toFixed(0)}%${levels ? `, ${levels[0]} beats ${levels[1]} ${(100 * T.levelWin / T.dec).toFixed(0)}%` : ''}`);
const tt = T.turns.reduce((a, b) => a + b, 0); console.log(`per battle: bursts ${(T.burst / N).toFixed(1)}, bumps ${(T.bump / N).toFixed(1)}, builds ${(T.build / N).toFixed(1)}, items ${(T.item / N).toFixed(1)}; cowers ${(100 * T.cower / tt).toFixed(0)}% of turns; actions per turn ${(T.acts / tt).toFixed(1)}; ${(T.ms / tt).toFixed(0)} ms per turn`);
console.log(ids.map((i) => `${i} ${(100 * stat[i].w / stat[i].n).toFixed(0)}%`).join('  '));
if (+N >= 60) for (const i of ids) console.log(i.padEnd(10), Object.entries(mvs).filter(([k]) => k.startsWith(i + ':') ).sort((a, b) => b[1] - a[1]).map(([k, v]) => k.split(':')[1] + ' ' + v).join(', '));
