// Wave 4 stream w4_champ: balance sims for the three league sports (pure, deterministic cores: no World, no DOM).
// Each sport is played by human-like bots (same control model and limits as a person: reaction time, aim error, key or mouse
// speed caps) against every rival tier, plus "exploit" bots that try a cheap strategy. Thresholds (common sense, see the report):
//   - ladder: for every bot, win% falls tier by tier (easy >= medium >= hard >= pro, 12 points of noise allowed)
//   - accessible: a novice beats a Rookie often enough (Air Puck / Spot Kick >= 55%, Curling >= 30%)
//   - not a pushover: even a strong player loses to the Champion more often than not (<= 50%)
//   - skill pays: a perfect player still beats the Champion sometimes (>= 30%) and a strong one beats a Rookie (>= 85%)
//   - no cheese: exploit bots (Air Puck turtle / spam, Spot Kick standing keeper / one-corner kicker, Curling all-blast) lose to the
//     Club rival (<= 20%, corner kicks <= 85% vs Club and <= 45% vs Pro)
// Usage: node dev/qa/w4_champ_sports.mjs [--n 24] [--verbose]
import { log, finish, flag, opt, heavySlot } from './lib.mjs';
heavySlot('w4_champ_sports');
const AP = await import('../../src/franchises/champ/sports/airpuck.js');
const SK = await import('../../src/franchises/champ/sports/spotkick.js');
const CU = await import('../../src/franchises/champ/sports/curling.js');
const N = Math.max(6, +opt('n', 24) || 24);
const fails = []; const metrics = {};
const fail = (m) => { fails.push(m); log('FAIL ' + m); };

function rate(sport, mk, tier, n) {
  let w = 0;
  for (let i = 0; i < n; i++) {
    let r;
    if (sport === 'airpuck') r = AP.simMatch({ seed: 1000 + i * 7, player: mk(), rival: new AP.AirPuckAI({ tier }) });
    else if (sport === 'spotkick') r = SK.simMatch({ seed: 500 + i * 13, player: mk(), rival: new SK.SpotKickAI({ tier }) });
    else r = CU.simMatch({ seed: 300 + i * 17, player: mk(), rival: new CU.CurlingAI({ tier }) });
    if (r.winner === 'player') w++;
  }
  return Math.round((100 * w) / n);
}
const BOTS = {
  airpuck: { n: N, mk: (skill, style = 'normal', mode = 'keys') => () => new AP.AirPuckBot({ skill, mode, style }), tiers: AP.TIER_IDS },
  spotkick: { n: N * 3, mk: (skill, style = 'normal') => () => new SK.SpotKickBot({ skill, style }), tiers: SK.TIER_IDS },
  curling: { n: Math.max(12, N), mk: (skill, style = 'normal') => () => new CU.CurlingBot({ skill, style }), tiers: CU.TIER_IDS },
};
const ACCESS = { airpuck: 55, spotkick: 55, curling: 30 };
const t0 = Date.now();
for (const [sport, B] of Object.entries(BOTS)) {
  const table = {};
  for (const skill of ['novice', 'decent', 'strong', 'perfect']) {
    table[skill] = B.tiers.map((tier) => rate(sport, B.mk(skill), tier, B.n));
    log(`${sport.padEnd(9)} ${skill.padEnd(8)} ` + B.tiers.map((t, i) => `${t}:${table[skill][i]}%`).join('  '));
    const row = table[skill]; for (let i = 1; i < row.length; i++) if (row[i] > row[i - 1] + 12) fail(`${sport} ladder: ${skill} wins ${row[i]}% vs ${B.tiers[i]} but ${row[i - 1]}% vs ${B.tiers[i - 1]}`);
  }
  const last = B.tiers.length - 1;
  if (table.novice[0] < ACCESS[sport]) fail(`${sport}: a novice wins only ${table.novice[0]}% vs the Rookie (want >= ${ACCESS[sport]}%)`);
  if (table.strong[last] > 50) fail(`${sport}: a strong player wins ${table.strong[last]}% vs the Champion (want <= 50%: too easy)`);
  if (table.perfect[last] < 30) fail(`${sport}: a perfect player wins only ${table.perfect[last]}% vs the Champion (want >= 30%)`);
  if (table.strong[0] < 85) fail(`${sport}: a strong player wins only ${table.strong[0]}% vs the Rookie (want >= 85%)`);
  metrics[sport] = table;
}
// exploits
const EXPLOITS = [
  ['airpuck', 'turtle (park in goal)', BOTS.airpuck.mk('decent', 'turtle'), 'medium', 20],
  ['airpuck', 'spam (always charge)', BOTS.airpuck.mk('decent', 'spam'), 'medium', 20],
  ['spotkick', 'standing keeper', BOTS.spotkick.mk('decent', 'stand'), 'medium', 20],
  ['spotkick', 'one-corner kicker', BOTS.spotkick.mk('strong', 'corner'), 'medium', 85],
  ['spotkick', 'one-corner kicker', BOTS.spotkick.mk('strong', 'corner'), 'pro', 45],
  ['curling', 'all-blast thrower', BOTS.curling.mk('blast', 'blast'), 'medium', 20],
];
metrics.exploits = {};
for (const [sport, name, mk, tier, max] of EXPLOITS) {
  const w = rate(sport, mk, tier, BOTS[sport].n); metrics.exploits[`${sport}/${name}/${tier}`] = w;
  log(`${sport.padEnd(9)} exploit ${name} vs ${tier}: ${w}% (max ${max}%)`);
  if (w > max) fail(`${sport} exploit "${name}" wins ${w}% vs ${tier} (max ${max}%)`);
}
// determinism: the same seed gives the same match
{ const a = AP.simMatch({ seed: 42, player: new AP.AirPuckBot({ skill: 'decent' }), rival: new AP.AirPuckAI({ tier: 'hard' }) }); const b = AP.simMatch({ seed: 42, player: new AP.AirPuckBot({ skill: 'decent' }), rival: new AP.AirPuckAI({ tier: 'hard' }) });
  if (JSON.stringify(a.score) !== JSON.stringify(b.score) || a.t !== b.t) fail('airpuck: same seed, different match'); }
{ const a = CU.simMatch({ seed: 9, player: new CU.CurlingBot({ skill: 'decent' }), rival: new CU.CurlingAI({ tier: 'medium' }), ends: 1 }); const b = CU.simMatch({ seed: 9, player: new CU.CurlingBot({ skill: 'decent' }), rival: new CU.CurlingAI({ tier: 'medium' }), ends: 1 });
  if (JSON.stringify(a.score) !== JSON.stringify(b.score)) fail('curling: same seed, different match'); }
log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
if (flag('verbose')) log(JSON.stringify(metrics));
finish({ name: 'w4_champ_sports', status: fails.length ? 'FAIL' : 'PASS', summary: fails.length + ' failures', offenders: fails, metrics });
