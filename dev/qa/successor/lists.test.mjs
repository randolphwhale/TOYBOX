// The lists tucked away in the game: what a level, a stat, a weapon or clothes can give, what a rule can wait for, ask and do, what can bring something out...
// docs/successor/AUDITS.md says when they are gone through. lists.audited.json is how they stood at the last audit, and at which commit.
//   node dev/qa/successor/lists.test.mjs              the check: every list can be read, and an audit is due when MOST entries came or went since the last one
//   node dev/qa/successor/lists.test.mjs --show       every list in full; new entries are marked +, those that are gone -
//   node dev/qa/successor/lists.test.mjs --audited    record today's lists as gone through (at the end of an audit only)
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const FILE = new URL('./lists.audited.json', import.meta.url), MOST = 40, src = (p) => import('../../../src/' + p), git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const [fx, V, inside, S, L, moves, bonus, mut, sys, obj, death] = await Promise.all(['play/effects.js', 'logic/vocab.js', 'parts/insideRules.js', 'core/stats.js', 'core/levels.js', 'play/player/moveset.js', 'systems/items/bonus.js', 'systems/mutators.js', 'game/systemsList.js', 'systems/objectives.js', 'play/deathRule.js'].map(src));
for (const f of fs.readdirSync(new URL('../../../src/packs/heads/', import.meta.url))) await import('../../../src/packs/heads/' + f); await import('../../../src/systems/fixtures.js'); // what systems add to the rules by themselves
const vocab = fs.readFileSync(new URL('../../../src/logic/vocab.js', import.meta.url), 'utf8'), asks = vocab.slice(vocab.indexOf('export function describeCondition'), vocab.indexOf('export function describeRule'));
const says = (o) => Object.entries(o).map(([id, x]) => [id, Array.isArray(x) ? x[0] : x?.label || id]);
const lists = {
  'What clothes, weapons, stats, skills, levels and rules can change about the hero': says(fx.EFFECT_KINDS),
  'Moves that can be given or taken': says(moves.MOVE_INFO),
  'Bonuses drawn at random': bonus.RANDOM.map((r) => { const id = Array.isArray(r) ? r[0] : r.id; return [id, fx.EFFECT_KINDS[id]?.label || id]; }),
  'What gives XP': L.XP_FROM,
  'The usual stats': S.SIX.map((s) => [s.id, s.label]), 'The usual skills': S.TWELVE.map((s) => [s.id, s.label]), 'What a skill costs': S.PRICES,
  'What a rule can wait for': [...new Set([...V.ALL_TRIGGERS, ...Object.keys(V.TRIGGERS)])].map((id) => [id, V.TRIGGERS[id]?.label || id]),
  'What a rule can ask (conditions)': [...new Set([...asks.matchAll(/c\.(\w+) != null/g)].map((m) => m[1]))].filter((k) => !['collected', 'defeated'].includes(k)).map((k) => [k, k]),
  'What a rule can do': V.ALL_ACTIONS.map((id) => [id, id]),
  'When what is inside comes out': says(inside.WHEN),
  'Goals': obj.OBJECTIVE_TYPES.map((t) => (typeof t === 'string' ? [t, t] : [t.type || t.id, t.label])),
  'What can come back after dying': death.KINDS.map((k) => [k.id, k.label || k.id]),
  'Game modifiers': mut.MUTATORS.map((m) => [m.id, m.label || m.id]),
  'Systems and displays': sys.SYSTEMS.map((s) => [s.id, s.label]),
};
for (const [name, l] of Object.entries(lists)) { assert(l.length, name + ' is empty: this check reads it from the wrong place'); for (const [id, label] of l) assert(id && label, `${name}: an entry without a name`); assert.equal(new Set(l.map((x) => x[0])).size, l.length, name + ' has one entry twice'); }
const was = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : null, came = {}, gone = {};
for (const [name, l] of Object.entries(lists)) { const old = was?.lists[name] || {}; came[name] = l.filter(([id]) => !(id in old)); gone[name] = Object.entries(old).filter(([id]) => !l.some((x) => x[0] === id)); }
const total = (o) => Object.values(o).reduce((n, l) => n + l.length, 0);
if (process.argv.includes('--show')) {
  for (const [name, l] of Object.entries(lists)) { console.log(`\n## ${name} (${l.length})`); for (const x of l) console.log(`${was && came[name].includes(x) ? '+' : ' '} ${x[1]}  [${x[0]}]`); for (const [id, label] of gone[name]) console.log(`- ${label}  [${id}]`); }
  if (was) { console.log(`\nLast audit: ${was.date}, at ${was.commit}. Everything merged or built since:`); try { console.log(git('log', '--no-merges', '--format=%h %s', was.commit + '..HEAD')); } catch (e) { console.log('(that commit is not here: git fetch origin successor)'); } }
}
if (process.argv.includes('--audited')) { fs.writeFileSync(FILE, JSON.stringify({ date: new Date().toISOString().slice(0, 10), commit: git('rev-parse', '--short=10', 'HEAD'), lists: Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, Object.fromEntries(l)])) }, null, 1) + '\n'); console.log('recorded'); process.exit(0); }
if (!was) console.log('no audit yet'); else { const n = total(came) + total(gone); console.log(`${n} entries came or went since the audit of ${was.date}`); assert(n < MOST, `an audit is due: ${n} entries came or went since ${was.date}. See docs/successor/AUDITS.md`); }
console.log(`[lists] PASS: ${Object.keys(lists).length} lists`);
