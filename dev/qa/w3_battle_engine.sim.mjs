// W3-04 balance simulator (docs/design/battle.md section 19): thousands of headless AI-vs-AI pet battles with random legal
// level-50 teams, then flags broken content:
//   dominant   win contribution significantly over the bar (z >= 2 vs the bar, z >= 3 vs 50%) on fully evolved teams (starter / base-form
//              outliers are warnings: they only meet each other in early routes): moves > 58%, species > 57%, types > 54%,
//              abilities / items > 56% (PLAN3 / design 19)
//   useless    win contribution under 100 - bar with z >= 3 (a move or species that loses whatever it does)
//   dead       moves chosen in < 0.05% of turns, or chosen in < 8% of the battles where a pet carried them
//   broken     moves that fail / miss / get blocked on > 60% of uses, damaging moves that never deal damage
//   loops      exceptions, battles that never end (step cap), more than 400 events in one step, turn-limit endings > 2%
// Pools: finals (fully evolved + solos, BST 460-500, level 50), starters (A-line bases, level 15), bases (B/C-line bases, level 22),
// apex (apex + mythic), both (finals / starters / bases in turn; teams never mix pools, so species compare against their own tier),
// all (anything, BST-skewed). Move win contribution = win rate of sides that fielded a pet carrying the move (less biased than
// 'used in a win', which favours finishers); the used-in-battle win rate is reported alongside.
// Usage: node dev/qa/w3_battle_engine.sim.mjs [--pool both] [--n 6000] [--size 3] [--level 50] [--tier 2] [--sets random|suggest] [--seed s] [--json] [--all]
import { finish, log, flag, opt, table, pct } from './lib.mjs';
import * as B from '../../src/kits/battle/engine/index.js';

const POOL = opt('pool', 'both'), N = +opt('n', 6000), SIZE = +opt('size', 3), LEVEL = +opt('level', 50), TIER = +opt('tier', 2), SETS = opt('sets', 'random'), SEED = opt('seed', 'w3');
const t0 = Date.now();
const mk = () => ({ n: 0, w: 0 });
const roster = {}, mv = {}, sp = {}, ty = {}, ab = {}, it = {}, ar = {}; const spPool = {};
for (const k in B.ARCHETYPES) ar[k] = { n: 0, w: 0 };
for (const m of B.MOVE_LIST) mv[m.id] = { ...mk(), uses: 0, carried: 0, usedIn: 0, uw: 0, fails: 0, dmg: 0 };
for (const id of Object.keys(mv)) roster[id] = mk();
for (const s of B.SPECIES_LIST) sp[s.id] = mk();
for (const t of B.TYPE_IDS) ty[t] = mk();
for (const a of B.ABILITY_LIST) ab[a.id] = mk();
for (const k of B.ITEM_KINDS) it[k] = mk();
const errors = {}; let stuck = 0, bigStep = 0, turnLimit = 0, draws = 0, totalTurns = 0, illegal = 0, reached60 = 0;
const turns = [];
const POOLS = {
  finals: B.SPECIES_LIST.filter((s) => !s.evolves.length && !s.static && (s.stage > 0 || s.lineKind === 'S')).map((s) => s.id),
  starters: B.SPECIES_LIST.filter((s) => s.line === 'A0').map((s) => s.id),
  bases: B.SPECIES_LIST.filter((s) => s.line === 'B0' || s.line === 'C0').map((s) => s.id),
  apex: B.SPECIES_LIST.filter((s) => s.static).map((s) => s.id),
  all: B.SPECIES_LIST.map((s) => s.id),
};
for (let i = 0; i < N; i++) {
  const pk = POOL === 'both' ? ['finals', 'finals', 'starters', 'bases'][i % 4] : POOL; const pool = POOLS[pk] || POOLS.all;
  const lvl = pk === 'starters' ? 15 : pk === 'bases' ? 22 : LEVEL;
  const teams = [B.randomTeam(`${SEED}a${i}`, { size: SIZE, level: lvl, sets: SETS, pool }), B.randomTeam(`${SEED}b${i}`, { size: SIZE, level: lvl, sets: SETS, pool })];
  const used = [new Set(), new Set()], uidSide = {};
  teams.forEach((t, n) => t.forEach((r) => { uidSide[r.uid] = n; }));
  let lastMove = {}; const fullPool = POOL !== 'both' || pk === 'finals';
  let r;
  try {
    r = B.runBattle({ seed: `${SEED}:${i}`, sides: [{ name: 'A', party: teams[0], ai: TIER }, { name: 'B', party: teams[1], ai: TIER }] }, {
      maxSteps: 1500,
      onStep(s, evs) {
        if (evs.length > 400) bigStep++;
        for (const e of evs) {
          if (e.t === 'illegal') illegal++;
          if (!fullPool) continue;
          if (e.t === 'move' && !e.called && mv[e.move]) { const side = uidSide[e.uid]; mv[e.move].uses++; used[side].add(e.move); lastMove[e.uid] = e.move; }
          if ((e.t === 'fail' || e.t === 'miss' || e.t === 'blocked') && mv[e.move]) mv[e.move].fails++;
          if (e.t === 'blocked') { const m = lastMove[Object.keys(lastMove).find((u) => uidSide[u] !== e.side)]; if (m && mv[m]) mv[m].fails++; }
          if (e.t === 'damage' && (e.src === 'move' || e.src === 'delayed') && e.amount > 0 && mv[e.move]) mv[e.move].dmg++;
        }
      },
    });
  } catch (e) { const k = String(e.stack || e).split('\n').slice(0, 3).join(' | '); errors[k] = (errors[k] || 0) + 1; continue; }
  if (r.stuck) { stuck++; continue; }
  const full = POOL !== 'both' || pk === 'finals'; // moves, types, abilities and items are judged on fully evolved level-50 teams
  const s = r.state; turns.push(s.turn); totalTurns += s.turn; if (s.turn >= 60) reached60++;
  if (s.result.reason === 'turnLimit') turnLimit++;
  if (s.result.winner == null) { draws++; continue; }
  for (const n of [0, 1]) {
    const won = s.result.winner === n ? 1 : 0;
    if (full) for (const id of used[n]) { mv[id].usedIn++; mv[id].uw += won; }
    // The winner can leave healthy pets on the bench. Include them when
    // assessing randomly assigned moves, alongside the historic entered
    // metric so older reports can be compared on unchanged thresholds.
    if (full) {
      const ids = new Set(teams[n].flatMap(p => p.moves.map(m => m.id)));
      for (const id of ids) { roster[id].n++; roster[id].w += won; }
    }
    // one observation per side and key (team-mates share the outcome, so repeats would overstate significance)
    const seen = new Set(); const add = (tab, k) => { if (k == null || seen.has(tab === mv ? 'm' + k : tab === ty ? 't' + k : tab === ab ? 'a' + k : tab === it ? 'i' + k : tab === ar ? 'r' + k : 's' + k)) return; seen.add(tab === mv ? 'm' + k : tab === ty ? 't' + k : tab === ab ? 'a' + k : tab === it ? 'i' + k : tab === ar ? 'r' + k : 's' + k); tab[k].n++; tab[k].w += won; };
    for (const p of s.sides[n].party) {
      const S = B.SPECIES[p.species]; add(sp, p.species); spPool[p.species] = pk;
      if (!full) continue;
      for (const t of S.types) add(ty, t);
      add(ar, S.archetype); add(ab, p.ability);
      if (p.itemStart) add(it, B.ITEMS[p.itemStart].kind);
      if (p.entered) for (const m of p.moves) { mv[m.id].carried++; add(mv, m.id); }
    }
  }
}
const ms = Date.now() - t0;
const decided = turns.length - draws;
const rate = (o) => (o.n ? o.w / o.n : 0.5);
const z = (o) => (o.n ? (rate(o) - 0.5) / Math.sqrt(0.25 / o.n) : 0);
const fmt = (o) => `${(100 * rate(o)).toFixed(1)}% of ${o.n}`;
const flags = { dominant: [], useless: [], dead: [], broken: [], warn: [] };
function judge(kind, table_, bar, names) {
  for (const [id, o] of Object.entries(table_)) {
    if (o.n < 40) continue;
    const r = rate(o), zz = z(o), nm = names(id);
    // significance is tested against the bar itself (not 50%): ~600 entities are judged per run, so "over the bar and
    // significantly over 50%" flags a few near-bar entries by chance; "significantly over the bar" does not
    const zb = (r - bar) / Math.sqrt((bar * (1 - bar)) / o.n);
    if (r > bar && zz >= 3 && zb >= 2) flags.dominant.push(`${kind} ${nm}: ${fmt(o)} (z ${zz.toFixed(1)})`);
    else if (r > bar) flags.warn.push(`${kind} ${nm} over ${Math.round(bar * 100)}% but not significant: ${fmt(o)}`);
    if (r < 1 - bar && zz <= -3) flags.useless.push(`${kind} ${nm}: ${fmt(o)} (z ${zz.toFixed(1)})`);
  }
}
judge('move', roster, 0.58, (id) => B.MOVES[id].name);
const rosterWeak = flags.useless.splice(0), rosterStrong = flags.dominant.splice(0), rosterWarn = flags.warn.splice(0);
judge('move', mv, 0.58, (id) => B.MOVES[id].name);
judge('species', Object.fromEntries(Object.entries(sp).filter(([id]) => (spPool[id] || 'finals') === 'finals' || POOL !== 'both')), 0.57, (id) => B.SPECIES[id].name);
const earlyFlags = { dominant: flags.dominant.length, useless: flags.useless.length };
judge('species', Object.fromEntries(Object.entries(sp).filter(([id]) => POOL === 'both' && spPool[id] && spPool[id] !== 'finals')), 0.57, (id) => B.SPECIES[id].name + ' (' + spPool[id] + ')');
const early = flags.dominant.splice(earlyFlags.dominant), earlyU = flags.useless.splice(earlyFlags.useless);
flags.warn.push(...early.map((x) => 'early-stage ' + x), ...earlyU.map((x) => 'early-stage useless ' + x));
judge('type', ty, 0.54, (id) => B.TYPES[id].name);
judge('ability', ab, 0.56, (id) => B.ABILITIES[id].name);
judge('item', it, 0.56, (id) => (B.ITEMS[id] || B.ITEMS[id + '_bloom']).name.replace('Bloom ', ''));
const allUses = Object.values(mv).reduce((a, o) => a + o.uses, 0);
for (const [id, o] of Object.entries(mv)) {
  const name = B.MOVES[id].name;
  if (o.uses / Math.max(1, allUses) < 0.0005) flags.dead.push(`${name}: ${o.uses} uses (${(100 * o.uses / Math.max(1, allUses)).toFixed(3)}% of moves)`);
  else if (o.carried > 50 && o.usedIn / o.carried < 0.08) flags.dead.push(`${name}: used in ${(100 * o.usedIn / o.carried).toFixed(1)}% of battles where carried`);
  if (o.uses >= 30 && o.fails / o.uses > 0.6) flags.broken.push(`${name}: fails/misses/blocked on ${(100 * o.fails / o.uses).toFixed(0)}% of ${o.uses} uses`);
  if (B.MOVES[id].damaging && o.uses >= 30 && o.dmg === 0) flags.broken.push(`${name}: ${o.uses} uses, never dealt damage`);
}
const errCount = Object.values(errors).reduce((a, b) => a + b, 0);
const loops = [];
if (errCount) loops.push(...Object.entries(errors).map(([k, v]) => `${v}x ${k}`));
if (stuck) loops.push(`${stuck} battles hit the step cap`);
if (bigStep) loops.push(`${bigStep} steps emitted > 400 events`);
if (turnLimit / Math.max(1, turns.length) > 0.02) loops.push(`${turnLimit} battles ended on the turn limit`);
const med = pct(turns, 50), p98 = pct(turns, 98);
log(`${N} battles (pool ${POOL}, ${SIZE}v${SIZE}, level ${LEVEL}, AI tier ${TIER}, ${SETS} sets) in ${(ms / 1000).toFixed(1)} s (${(ms / N).toFixed(2)} ms each)`);
log(`turns: median ${med}, p98 ${p98}, mean ${(totalTurns / Math.max(1, turns.length)).toFixed(1)}, reached turn 60: ${(100 * reached60 / Math.max(1, turns.length)).toFixed(2)}%, turn-limit ${turnLimit}, draws ${draws}, illegal ${illegal}`);
const top = (tab, names, k = 8) => Object.entries(tab).filter(([, o]) => o.n >= 40).sort((a, b) => rate(b[1]) - rate(a[1])).slice(0, k).map(([id, o]) => ({ name: names(id), win: (100 * rate(o)).toFixed(1) + '%', n: o.n, z: z(o).toFixed(1), ...(o.usedIn != null ? { usedWin: (100 * o.uw / Math.max(1, o.usedIn)).toFixed(1) + '%', uses: o.uses } : {}) }));
if (!flag('json')) {
  log('\nMove comparison including the unused bench (same 42% and 58% thresholds)');
  log('All-roster low: ' + rosterWeak.length + ', high: ' + rosterStrong.length);
  for (const line of [...rosterWeak, ...rosterStrong, ...rosterWarn]) log('  ' + line);
  log('The original move flags below include only pets that entered combat.');
  log('\nhighest-winning species:\n' + table(top(sp, (id) => B.SPECIES[id].name)));
  log('\nhighest-winning moves:\n' + table(top(mv, (id) => B.MOVES[id].name)));
  log('\ntypes:\n' + table(top(ty, (id) => B.TYPES[id].name, 16)));
  log('\narchetypes (info):\n' + table(top(ar, (id) => id, 12)));
  const show = (k) => { const a = flags[k]; log(`\n${k} (${a.length}):`); a.slice(0, flag('all') ? 1e9 : 25).forEach((x) => log('  ' + x)); };
  for (const k of ['dominant', 'useless', 'broken', 'dead', 'warn']) show(k);
  if (loops.length) { log('\nloops / errors:'); loops.forEach((x) => log('  ' + x)); }
}
const hard = flags.dominant.length + flags.broken.length + loops.length;
finish({
  name: 'w3_battle_engine.sim',
  status: hard ? 'FAIL' : flags.useless.length || flags.dead.length ? 'WARN' : 'PASS',
  summary: `${turns.length}/${N} battles ok; median ${med} turns (p98 ${p98}); dominant ${flags.dominant.length}, useless ${flags.useless.length}, broken ${flags.broken.length}, dead ${flags.dead.length}, loops/errors ${loops.length}`,
  metrics: { rosterWeak: rosterWeak.length, rosterStrong: rosterStrong.length, battles: N, ms, median: med, p98, draws, turnLimit, illegal, errors: errCount, stuck, dominant: flags.dominant.length, useless: flags.useless.length, broken: flags.broken.length, dead: flags.dead.length },
  offenders: [...loops, ...flags.dominant, ...flags.broken, ...flags.useless, ...flags.dead],
});
