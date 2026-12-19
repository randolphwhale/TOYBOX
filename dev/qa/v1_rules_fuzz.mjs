// V1-06 Rules stream: fuzz test. Random (valid, half-valid and garbage) rule sets on a level with every kind of group, driven by
// random hero moves, pickups, knockouts, signals, vars and engine fire() calls. Checks: nothing throws out of the engine, no rule
// action errors, at most RULE_LIMITS.actionsPerFrame actions per frame, frames stay fast, the same seed gives the same rule log,
// and restart / dispose leave nothing behind. Run: node dev/qa/v1_rules_fuzz.mjs [--seeds N] [--json]
import { level, world, step, R, members, collect, kill, tp, runner, log, THREE } from './v1_rules_lib.mjs';
import { ALL_TRIGGERS, ALL_ACTIONS } from '../../src/logic/vocab.js';
import { RULE_LIMITS } from '../../src/core/constants.js';
import { silence } from './lib.mjs';

const T = runner('V1-06 rules: fuzz');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const SEEDS = arg('--seeds', 12), FRAMES = arg('--frames', 900);

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const GROUPS = ['Coins', 'Foes', 'Blocks', 'Hidden', 'Zone', 'Plates', 'Door', 'Movers', 'Nobody', '@self', '@hero', '#coin', 'tag:coin', '', null];
const CHANNELS = ['A', 'B', 'Kitchen door', ' a ', 'ping', 'pong', 7, null];
const VARS = ['score', 'Score', 'lives', 'k', '', 'x y'];
const WEIRD = [null, undefined, NaN, Infinity, -1, 0, 1, 2.5, 1e9, '', 'zzz', true, false, [], {}, [1, 2], { a: 1 }, '<b>hi</b>', '\u0000', 'appear'];

function parts() {
  const P = [];
  for (let i = 0; i < 6; i++) P.push({ type: 'coin', pos: [i * 1.5 - 4, 0.5, 6], props: { $group: 'Coins' } });
  for (let i = 0; i < 3; i++) P.push({ type: 'enemy_walker', pos: [i * 4 - 4, 0, 14], props: { $group: 'Foes' } });
  for (let i = 0; i < 4; i++) P.push({ type: 'block', pos: [i * 2 - 3, 0, -6], props: { $group: 'Blocks', $order: 3 - i } });
  for (let i = 0; i < 3; i++) P.push({ type: 'block', pos: [i * 2 + 6, 1, 0], props: { $group: 'Hidden', $hidden: true } });
  for (let i = 0; i < 2; i++) P.push({ type: 'block', pos: [i * 4 - 2, -0.6, 20], scale: [1.5, 0.3, 1.5], props: { $group: 'Plates' } });
  P.push({ type: 'trigger_zone', pos: [-8, 0, 0], props: { name: 'Zone' } });
  P.push({ type: 'door', pos: [10, 0, 10], props: { $group: 'Door', channel: 'A' } });
  P.push({ type: 'block', pos: [-10, 0, 10], props: { $group: 'Movers', $motion: { kind: 'slide', to: [0, 0, 4], period: 2 } } });
  P.push({ type: 'counter_display', pos: [0, 0, -12], props: { group: 'Coins' } });
  P.push({ type: 'var_display', pos: [4, 0, -12], props: { var: 'score', hud: true } });
  P.push({ type: 'poof_block', pos: [-4, 0, -12], props: { when: 'signal', channel: 'B' } });
  P.push({ type: 'reward_spot', pos: [8, 0, -12], props: { watch: 'Coins', when: 'collectedAll', reward: 'coins' } });
  P.push({ type: 'rule_timer', pos: [12, 0, -12], props: { name: 'Clock', seconds: 3, startOn: 'levelStart' } });
  return P;
}
function pick(r, a) { return a[Math.floor(r() * a.length)]; }
function randomRule(r, i) {
  const z = r();
  if (z < 0.06) return pick(r, [null, 7, 'rule', [], { when: null }, { when: { on: 'every' }, then: 'nope' }, { then: [{ do: 'appear' }] }, { when: { on: pick(r, ALL_TRIGGERS) }, then: [null, 5, { do: null }, { nope: 1 }] }]);
  const v = () => (r() < 0.25 ? pick(r, WEIRD) : null);
  const when = { on: r() < 0.04 ? 'notATrigger' : pick(r, ALL_TRIGGERS) };
  if (r() < 0.8) when.group = pick(r, GROUPS); if (r() < 0.4) when.zone = pick(r, ['Zone', 'Nowhere', '@self']);
  if (r() < 0.4) when.channel = pick(r, CHANNELS); if (r() < 0.3) when.var = pick(r, VARS);
  if (r() < 0.5) when.value = v() ?? Math.floor(r() * 5); if (r() < 0.3) when.every = v() ?? 0.2 + r() * 2; if (r() < 0.2) when.n = v() ?? 1 + Math.floor(r() * 4);
  if (r() < 0.2) when.op = pick(r, ['>=', '<', '==', 'dropsTo', 'reaches', 'bogus']); if (r() < 0.1) when.for = v() ?? r() * 2;
  const act = () => {
    const a = { do: r() < 0.03 ? 'notAnAction' : pick(r, ALL_ACTIONS) };
    if (r() < 0.7) a.group = pick(r, GROUPS); if (r() < 0.4) a.channel = pick(r, CHANNELS); if (r() < 0.4) a.var = pick(r, VARS);
    if (r() < 0.6) a.value = v() ?? pick(r, [1, 2, 0, 'coins', 'key', 'star', 'rain', 'night', 'low', 'sleep', 'chase', 'Clock', 'power:wings', 'coin']);
    if (r() < 0.2) a.delay = v() ?? r() * 3; if (r() < 0.15) a.text = pick(r, ['Hello', '', 'A very long caption '.repeat(20), null]);
    if (r() < 0.1) a.part = pick(r, ['coin', 'block', 'heart', 'nope', null]); if (r() < 0.1) a.n = v() ?? Math.floor(r() * 30);
    if (r() < 0.1) a.to = pick(r, ['Zone', 'Blocks', [1, 2, 3], 'Nowhere']); if (r() < 0.1) a.rule = pick(r, ['r0', 'r3', 'missing']);
    if (r() < 0.05) a.show = true; if (r() < 0.05) a.key = pick(r, ['color', 'speed', '$group']);
    return a;
  };
  const rule = { id: r() < 0.9 ? 'r' + i : undefined, name: r() < 0.5 ? 'Rule ' + i : undefined, when, then: Array.from({ length: 1 + Math.floor(r() * 3) }, act) };
  if (r() < 0.3) rule.else = [act()];
  if (r() < 0.3) rule.once = pick(r, [true, false, 'yes', 0]);
  if (r() < 0.35) rule.if = Array.from({ length: 1 + Math.floor(r() * 2) }, () => pick(r, [{ var: pick(r, VARS), op: '>=', value: 1 }, { flag: 'f' }, { zone: 'Zone' }, { channel: 'A' }, { group: 'Coins', alive: true, op: '<', value: 3 }, { chance: 50 }, { item: 'key' }, { power: 'wings' }, { not: true, flag: 'g' }, null, 'junk']));
  if (r() < 0.1) rule.any = true;
  return rule;
}
function rulesFor(seed) { const r = rng(seed * 7919 + 13); const n = 6 + Math.floor(r() * 30); return Array.from({ length: n }, (_, i) => randomRule(r, i)); }

// Drive a world with a seeded script. Returns {log, maxActions, maxMs, thrown, errors}.
function drive(seed, rules) {
  const w = world(level(parts(), rules, { name: 'fuzz ' + seed, vars: { score: 0, lives: { value: 3, min: 0, max: 9 } } }));
  const r = rng(seed); let maxActions = 0, maxMs = 0, thrown = null, overBudget = 0;
  const lim = RULE_LIMITS.actionsPerFrame;
  const s = silence();
  try {
    for (let f = 0; f < FRAMES; f++) {
      const x = r();
      if (x < 0.02) w.ctx.signals.set(pick(r, CHANNELS), r() < 0.5);
      else if (x < 0.03) { const c = members(w, 'Coins').find((e) => e.alive !== false); if (c?.collect) c.collect(w.ctx); }
      else if (x < 0.035) { const e = members(w, 'Foes').find((m) => m.alive !== false); if (e) { w.ctx.events.emit('enemyDied', { entity: e, type: e.part?.type, pos: e.pos.clone() }); w.ctx.despawn(e); } }
      else if (x < 0.05) w.player.teleport(new THREE.Vector3(r() * 24 - 12, 0.2, r() * 32 - 12));
      else if (x < 0.06) R(w).vars.set(pick(r, VARS), Math.floor(r() * 6) - 1);
      else if (x < 0.065) R(w).fire(pick(r, ALL_TRIGGERS), pick(r, [{}, { group: pick(r, GROUPS) }, { channel: pick(r, CHANNELS) }, null]));
      else if (x < 0.067) { const b = members(w, 'Blocks')[Math.floor(r() * 4)]; try { b?.onHit?.({ kind: 'pound', from: w.player, pos: b.pos.clone() }, w.ctx); } catch (e) { thrown ||= e; } }
      else if (x < 0.068) w.player.hurt?.(1, { knockback: false });
      const a0 = R(w).stats.actions, t0 = performance.now();
      try { w.update(1 / 60); } catch (e) { thrown ||= e; break; }
      const ms = performance.now() - t0, da = R(w).stats.actions - a0;
      if (f > 5) maxMs = Math.max(maxMs, ms);
      maxActions = Math.max(maxActions, da); if (da > lim) overBudget++;
      if (w.player.dead && r() < 0.05) { try { w.restart(); } catch (e) { thrown ||= e; break; } }
    }
  } finally { s.restore(); }
  const ruleErrs = R(w).debugLog.filter((e) => e.kind === 'error' && /failed:/.test(e.text));
  return { w, log: R(w).debugLog.map((e) => `${e.t.toFixed(3)} ${e.text}`), maxActions, maxMs, thrown, overBudget, errs: [...w._errs, ...s.errs], ruleErrs, stats: { ...R(w).stats } };
}

let worst = { ms: 0, actions: 0 }, totalFired = 0, totalActions = 0, nonDet = [], crashes = [], budget = [], errs = [], slow = [];
for (let k = 0; k < SEEDS; k++) {
  const seed = 1000 + k * 37, rules = rulesFor(seed);
  const a = drive(seed, rules), b = drive(seed, rulesFor(seed));
  totalFired += a.stats.fired; totalActions += a.stats.actions;
  worst.ms = Math.max(worst.ms, a.maxMs); worst.actions = Math.max(worst.actions, a.maxActions);
  if (a.thrown || b.thrown) crashes.push(`seed ${seed}: ${(a.thrown || b.thrown)?.stack?.split('\n').slice(0, 3).join(' | ')}`);
  if (a.overBudget) budget.push(`seed ${seed}: ${a.overBudget} frames over (max ${a.maxActions})`);
  const ruleErr = [...a.ruleErrs.map((e) => e.text), ...a.errs.filter((e) => /\[rules\]/.test(String(e)))];
  if (ruleErr.length) errs.push(`seed ${seed}: ${String(ruleErr[0]).slice(0, 200)}`);
  if (a.maxMs > 60) slow.push(`seed ${seed}: ${a.maxMs.toFixed(1)} ms`);
  const same = a.log.length === b.log.length && a.log.every((l, i) => l === b.log[i]);
  if (!same) { const i = a.log.findIndex((l, j) => l !== b.log[j]); nonDet.push(`seed ${seed}: line ${i}: "${a.log[i]}" vs "${b.log[i]}"`); }
  // restart + dispose leave nothing behind
  try {
    const sl = silence(); try { a.w.restart(); for (let i = 0; i < 20; i++) a.w.update(1 / 60); } finally { sl.restore(); }
    const fresh = R(a.w); if (!fresh || fresh.debugLog.some((e) => e.kind === 'error' && /failed:/.test(e.text))) errs.push(`seed ${seed}: errors after restart`);
    const sd = silence(); try { a.w.dispose?.(); b.w.dispose?.(); } finally { sd.restore(); }
  } catch (e) { crashes.push(`seed ${seed} restart/dispose: ${e.message}`); }
}
T.ok(crashes.length === 0, `${SEEDS} seeds x ${FRAMES} frames: nothing throws out of the engine`, crashes[0] || `${totalFired} rule firings, ${totalActions} actions`);
T.ok(errs.length === 0, 'no rule action fails on garbage input', errs[0]);
T.ok(budget.length === 0, `never more than ${RULE_LIMITS.actionsPerFrame} actions in one frame`, budget[0] || `worst ${worst.actions}`);
T.ok(slow.length === 0, 'no frame takes more than 60 ms with fuzzed rules', slow[0] || `worst ${worst.ms.toFixed(1)} ms`);
T.ok(nonDet.length === 0, 'same seed, same rule log (deterministic)', nonDet[0]);
T.ok(totalFired > SEEDS * 10, 'fuzzed rules actually fire', `${totalFired}`);

// A pathological set: every trigger x every action at once, plus a self-feeding var loop and a channel storm.
{
  const rules = [];
  ALL_TRIGGERS.forEach((t, i) => rules.push({ id: 'all' + i, when: { on: t, group: 'Coins', channel: 'A', var: 'k', zone: 'Zone', every: 0.25, value: 1 }, then: ALL_ACTIONS.filter((a) => !['win', 'lose', 'hurt', 'teleport'].includes(a)).map((a) => ({ do: a, group: 'Hidden', channel: 'B', var: 'k', value: 1 })), once: false }));
  const s = silence(); let w, thrown = null, max = 0;
  try { w = world(level(parts(), rules, { name: 'storm' })); for (let f = 0; f < 240; f++) { const a0 = R(w).stats.actions; w.update(1 / 60); max = Math.max(max, R(w).stats.actions - a0); if (f % 7 === 0) w.ctx.signals.toggle('A'); } }
  catch (e) { thrown = e; } finally { s.restore(); }
  T.ok(!thrown && max <= RULE_LIMITS.actionsPerFrame && R(w).debugLog.some((e) => e.kind === 'budget'), 'storm: every trigger x every action at once stays inside the budget and says so', thrown ? thrown.message : `max ${max}/frame, deferred ${R(w).stats.deferred}`);
}
{ // self-feeding rules: synchronous (var feeds itself) and through the budget (a delayed self-retrigger)
  const s = silence(); let w;
  try {
    w = world(level([], [{ name: 'Self', when: { on: 'varChanged', var: 'k' }, then: [{ do: 'addVar', var: 'k', value: 1 }] }, { name: 'Echo', when: { on: 'channelOn', channel: 'e' }, then: [{ do: 'pulse', channel: 'e', value: 0 }, { do: 'addVar', var: 'echo', value: 1 }] }], { name: 'self' }));
    R(w).vars.set('k', 1); w.ctx.signals.set('e', true); for (let f = 0; f < 120; f++) w.update(1 / 60);
  } finally { s.restore(); }
  const L = R(w).debugLog.filter((e) => e.kind === 'loop').map((e) => e.text);
  T.ok(L.some((t) => t.includes('Self')) && R(w).vars.get('k') < 20, 'a rule that sets itself off is paused by the loop guard and named in the log', L[0]);
}

const res = T.done();
if (process.argv.includes('--json')) console.log(JSON.stringify(res));
console.log(`\n[v1_rules_fuzz] ${res.fail ? 'FAIL' : 'PASS'}: ${res.pass}/${res.pass + res.fail} fuzz checks`);
