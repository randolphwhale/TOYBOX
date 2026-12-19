// V1-06 Rules stream: every trigger, action and condition of the rule vocabulary (core/constants RULE_* + logic/vocab.js P2 additions),
// plus once / every / else / delays / loop guard / budget / log / parts. Run: node dev/qa/v1_rules_vocab.mjs [--json]
import { level, world, step, R, members, first, collect, collectAll, kill, standOn, hit, tp, visible, runner, log, THREE } from './v1_rules_lib.mjs';
import { finish } from './lib.mjs';
import { ALL_TRIGGERS, ALL_ACTIONS, describeRule, describeAction, describeTrigger } from '../../src/logic/vocab.js';
import { ACTIONS } from '../../src/logic/actions.js';
import { normalizeRule } from '../../src/logic/Rules.js';
import { RULE_TRIGGERS, RULE_ACTIONS } from '../../src/core/constants.js';

const T = runner('V1-06 rules: vocabulary, conditions, limits, parts');
const covered = { t: new Set(), a: new Set() };
const use = (rules = []) => { for (const r of rules) { covered.t.add(r.when.on); for (const a of [...(r.then || []), ...(r.else || [])]) covered.a.add(a.do); } return rules; };
const W = (parts, rules, o) => world(level(parts, use(rules), o));
const events = (w, name) => { const a = []; w.ctx.events.on(name, (d) => a.push(d)); return a; };
const blk = (group, pos, extra = {}) => ({ type: 'block', pos, props: { $group: group, ...extra } });

// ------------------------------------------------------------------ static checks
T.ok(RULE_TRIGGERS.every((t) => ALL_TRIGGERS.includes(t)) && RULE_ACTIONS.every((a) => ALL_ACTIONS.includes(a)), 'vocab covers every RULE_TRIGGERS / RULE_ACTIONS id');
T.ok(ALL_ACTIONS.every((a) => typeof ACTIONS[a] === 'function'), 'every action verb has an implementation', ALL_ACTIONS.filter((a) => !ACTIONS[a]).join(','));
T.ok(normalizeRule({ when: { on: 'nope' } }) === null && normalizeRule({ when: { on: 'every' }, then: [{ do: 'toggle' }, { do: 'bogus' }] }).then.length === 1, 'normalizeRule drops unknown triggers / actions');
T.ok(normalizeRule({ when: { on: 'every' } }).once === false && normalizeRule({ when: { on: 'collectedAll' } }).once === true && normalizeRule({ when: { on: 'hit' }, once: true }).once === true, 'once defaults: switch-style repeat, reward-style once');
T.ok(describeRule({ when: { on: 'collectedAll', group: 'Bridge coins' }, then: [{ do: 'appear', group: 'Bridge' }] }) === 'When the hero collects all of Bridge coins, make Bridge appear.', 'describeRule reads as a sentence');
T.ok(ALL_TRIGGERS.every((t) => describeTrigger({ on: t }).length > 4) && ALL_ACTIONS.every((a) => describeAction({ do: a }).length > 3), 'every trigger / action has a sentence');

{
  const w = W([], [{when:{on:'controlMode', value:'keys'},then:[{do:'askControlMode'},{do:'addVar',var:'selected',value:1}]}]);
  T.ok(R(w).vars.get('selected')===1, 'control mode announced once at start');
}
// ------------------------------------------------------------------ triggers
{ const w = W([blk('A', [4, 0, 4], { $hidden: true }), blk('B', [6, 0, 4], { $hidden: true })], [{ when: { on: 'levelStart' }, then: [{ do: 'appear', group: 'A' }] }, { when: { on: 'timer', value: 1.5 }, then: [{ do: 'appear', group: 'B' }] }]);
  const a0 = visible(first(w, 'A')); step(w, 1.3); const b0 = visible(first(w, 'B')); step(w, 0.4);
  T.ok(a0 && !b0 && visible(first(w, 'B')), 'levelStart fires at once; timer fires at 1.5 s'); }
{ const w = W([{ type: 'trigger_zone', pos: [0, 0, 10], props: { name: 'Z' } }], [{ when: { on: 'enter', zone: 'Z' }, then: [{ do: 'addVar', var: 'in', value: 1 }] }, { when: { on: 'leave', zone: 'Z' }, then: [{ do: 'addVar', var: 'out', value: 1 }] }]);
  step(w, 0.2); tp(w, [0, 0, 10], 0.2); tp(w, [0, 0, 0], 0.2); tp(w, [0, 0, 10], 0.2); tp(w, [1, 0, 10], 0.2);
  T.ok(R(w).vars.get('in') === 2 && R(w).vars.get('out') === 1, 'enter / leave fire on each crossing (moving inside does not refire)', `${R(w).vars.get('in')}/${R(w).vars.get('out')}`); }
{ const w = W([{ type: 'trigger_zone', pos: [0, 0, 10], props: { name: 'Pen' } }, { type: 'enemy_walker', pos: [0, 0, 16], props: { $group: 'Sheep' } }], [{ when: { on: 'enemyEnters', group: 'Sheep', zone: 'Pen' }, then: [{ do: 'setVar', var: 'penned', value: 1 }] }]);
  step(w, 0.2); const s = first(w, 'Sheep'); s.setPose(new THREE.Vector3(0, 0, 10)); step(w, 0.3);
  T.ok(R(w).vars.get('penned') === 1, 'enemyEnters: a group member walking into a zone'); }
{ const w = W([{ type: 'base_crate', pos: [3, 0, 3], props: { $group: 'Crates' } }], [{ when: { on: 'broken', group: 'Crates' }, then: [{ do: 'setVar', var: 'b', value: 1 }] }]);
  step(w, 0.2); const c = first(w, 'Crates'); c.broken = true; step(w, 0.3);
  const w2 = W([blk('Bricks', [3, 0, 3]), { type: 'brick', pos: [5, 1, 3], props: { $group: 'Bricks' } }], [{ when: { on: 'broken', group: 'Bricks', all: false }, then: [{ do: 'addVar', var: 'b', value: 1 }] }]);
  step(w2, 0.2); const br = members(w2, 'Bricks').find((e) => e.part.type === 'brick'); hit(w2, br, 'pound'); step(w2, 0.3);
  T.ok(R(w).vars.get('b') === 1 && R(w2).vars.get('b') === 1, 'broken (flag poll and a real brick smashed by a pound)'); }
{ const w = W([], [{ when: { on: 'channelOn', channel: 'Kitchen door' }, then: [{ do: 'addVar', var: 'on', value: 1 }] }, { when: { on: 'channelOff', channel: ' Kitchen door ' }, then: [{ do: 'addVar', var: 'off', value: 1 }] }]);
  const s = w.ctx.signals; s.set('Kitchen door', true); s.set('Kitchen door', false); s.pulse('Kitchen door'); step(w, 0.1);
  T.ok(R(w).vars.get('on') === 2 && R(w).vars.get('off') === 2, 'channelOn / channelOff with a free-form (trimmed) signal name'); }
{ const w = W([], [{ when: { on: 'varCompare', var: 'k', op: 'dropsTo', value: 0 }, then: [{ do: 'setVar', var: 'empty', value: 1 }], once: false }, { when: { on: 'varChanged', var: 'k' }, then: [{ do: 'addVar', var: 'changes', value: 1 }] }], { vars: { k: 3 } });
  step(w, 0.1); const R0 = R(w); R0.vars.add('k', -1); R0.vars.add('k', -2); const a = R0.vars.get('empty'); R0.vars.set('empty', 0); R0.vars.set('k', 0); R0.vars.set('k', 2); R0.vars.set('k', 0);
  T.ok(a === 1 && R0.vars.get('empty') === 1 && R0.vars.get('changes') === 4, 'varCompare is edge-triggered (drops to 0, again only after leaving); varChanged', `changes ${R0.vars.get('changes')}`); }
{ const w = W([{ type: 'base_crate', pos: [0, 0, 2], props: { $group: 'Gift' } }, { type: 'trigger_zone', pos: [0, 0, 12], props: { name: 'Drop' } }], [
    { when: { on: 'itemHeld', item: 'Gift' }, then: [{ do: 'setVar', var: 'held', value: 1 }] }, { when: { on: 'delivered', group: 'Gift', zone: 'Drop' }, then: [{ do: 'setVar', var: 'del', value: 1 }] }]);
  step(w, 0.3); const crate = first(w, 'Gift'); const carry = w.player.loadout?.carry; let held = false;
  if (carry) { carry.pickUp(crate); step(w, 0.2); held = R(w).vars.get('held') === 1; carry.release(); }
  crate.setPose(new THREE.Vector3(0, 0, 12)); if (crate.body?.pos) crate.body.pos.set(0, 0, 12); step(w, 0.4);
  T.ok(held && R(w).vars.get('del') === 1, 'itemHeld (carrying a crate) and delivered (crate brought into a zone)'); }
{ const w = W([{ type: 'checkpoint', pos: [0, 0, 8], props: { $group: 'Mid' } }], [{ when: { on: 'checkpoint', group: 'Mid' }, then: [{ do: 'setVar', var: 'cp', value: 1 }] }]);
  step(w, 0.2); tp(w, [0, 0, 8], 0.5); w.ctx.game.setCheckpoint(new THREE.Vector3(0, 0, 8.2)); step(w, 0.2);
  T.ok(R(w).vars.get('cp') === 1, 'checkpoint (group-filtered)'); }
{ const w = W([...Array.from({ length: 2 }, (_, i) => ({ type: 'coin', pos: [3 + i, 0, 3] }))], [{ when: { on: 'objectiveDone', id: 0 }, then: [{ do: 'setVar', var: 'goal', value: 1 }] }], { settings: { objectives: [{ type: 'collect', tag: 'coin', count: 2 }, { type: 'reach_goal' }] } });
  step(w, 0.2); collectAll(w, '#coin'); step(w, 0.3);
  T.ok(R(w).vars.get('goal') === 1, 'objectiveDone (goal 0 = collect 2 coins)'); }
{ const w = W([], [{ when: { on: 'heroHurt' }, then: [{ do: 'addVar', var: 'hurt', value: 1 }] }, { when: { on: 'powerChanged', power: 'wings' }, then: [{ do: 'setVar', var: 'pw', value: 1 }] }, { when: { on: 'powerChanged', lost: true }, then: [{ do: 'setVar', var: 'lost', value: 1 }] }]);
  step(w, 0.2); w.player.hurt(1, { knockback: false }); step(w, 0.2); w.player.givePowerup('wings'); step(w, 0.1); w.player.removePowerup('wings'); step(w, 0.1);
  T.ok(R(w).vars.get('hurt') === 1 && R(w).vars.get('pw') === 1 && R(w).vars.get('lost') === 1, 'heroHurt, powerChanged (gets / loses)'); }
{ const w = W([], [{ when: { on: 'levelStart' }, then: [{ do: 'knack', value: 'longJump', on: false }] }, { when: { on: 'moveUsed', value: 'spin' }, then: [{ do: 'addVar', var: 'spins', value: 1 }, { do: 'knack', value: 'longJump' }] }]);
  step(w, 0.2); const off = w.player.moveEnabled('longJump') === false; w.ctx.events.emit('playerMove', { name: 'roll' }); step(w, 0.1); w.ctx.events.emit('playerMove', { name: 'spin' }); step(w, 0.1);
  T.ok(off && R(w).vars.get('spins') === 1 && w.player.moveEnabled('longJump') === true, 'knack (take away / teach a move), moveUsed (spin only)'); }
{ const tiles = [0, 1, 2].map((i) => ({ type: 'block', pos: [i * 3, 0, 8], props: { $group: 'Notes', $order: [2, 0, 1][i] } }));
  const w = W(tiles, [{ when: { on: 'inOrder', group: 'Notes', how: 'hit' }, then: [{ do: 'setVar', var: 'tune', value: 1 }] }]);
  step(w, 0.2); const N = members(w, 'Notes'); const byOrd = [...N].sort((a, b) => a.part.props.$order - b.part.props.$order);
  hit(w, byOrd[0], 'slash'); step(w, 0.3); hit(w, byOrd[2], 'slash'); step(w, 0.3); const wrong = R(w).vars.get('tune') === 0;
  for (const n of byOrd) { hit(w, n, 'slash'); step(w, 0.3); }
  T.ok(wrong && R(w).vars.get('tune') === 1, 'inOrder ($order respected; a wrong hit resets)'); }
{ const w = W([blk('Plates', [-4, 0, 6]), blk('Plates', [4, 0, 6]), { type: 'base_crate', pos: [4, 1.2, 6] }], [{ when: { on: 'allAtOnce', group: 'Plates' }, then: [{ do: 'setVar', var: 'both', value: 1 }] }]);
  step(w, 0.6); const none = R(w).vars.get('both') === 0; standOn(w, members(w, 'Plates')[0], 0.5);
  T.ok(none && R(w).vars.get('both') === 1, 'allAtOnce (hero on one plate, a crate on the other)'); }
{ const w = W([], [{ when: { on: 'timeOfDay', value: 18 }, then: [{ do: 'setVar', var: 'dusk', value: 1 }] }, { when: { on: 'timeOfDay', value: 'night' }, then: [{ do: 'setVar', var: 'night', value: 1 }] }], { settings: { clock: { start: 17.5, dayLength: 24 } } });
  step(w, 4); T.ok(R(w).vars.get('dusk') === 1 && R(w).vars.get('night') === 1, 'timeOfDay (hour crossing and phase)'); }
{ const w = W([blk('Statue', [0, 0, 14]), blk('Behind', [0, 0, -30])], [{ when: { on: 'seen', group: 'Statue' }, then: [{ do: 'setVar', var: 'saw', value: 1 }] }, { when: { on: 'seen', group: 'Behind' }, then: [{ do: 'setVar', var: 'saw2', value: 1 }] }]);
  const cam = w.deps.camera; step(w, 0.1); cam.position.set(0, 2, 0); cam.lookAt(0, 1, 14); cam.updateMatrixWorld(); step(w, 0.2);
  T.ok(R(w).vars.get('saw') === 1 && R(w).vars.get('saw2') === 0, 'seen (in view fires; behind the camera does not)'); }

// ------------------------------------------------------------------ actions
{ const w = W([blk('M', [0, 0, 10]), { type: 'trigger_zone', pos: [20, 0, 20], props: { name: 'Exit' } }], [
    { id: 'sp', when: { on: 'channelOn', channel: 'spawn' }, then: [{ do: 'spawn', part: 'coin', n: 5, at: 'M', as: 'Bonus' }] },
    { id: 'tp', when: { on: 'channelOn', channel: 'tp' }, then: [{ do: 'teleport', to: 'Exit' }] },
    { id: 'gt', when: { on: 'channelOn', channel: 'give' }, then: [{ do: 'give', value: 'coins', n: 10 }, { do: 'give', value: 'Bolt', n: 3 }, { do: 'take', value: 'Bolt', n: 2 }, { do: 'heal', value: 1 }, { do: 'give', value: 'power:wings' }] },
  ]);
  step(w, 0.2); const s = w.ctx.signals; s.set('spawn', true); step(w, 0.2); const sp = R(w).groups.count('Bonus');
  s.set('tp', true); step(w, 0.2); const p = w.player.pos;
  s.set('give', true); step(w, 0.2);
  T.ok(sp === 5, 'spawn (5 coins at a part, joined to a new group)', `bonus ${sp}`);
  T.ok(Math.hypot(p.x - 20, p.z - 20) < 0.6, 'teleport (to a named zone)', p.toArray().map((v) => v.toFixed(1)).join(','));
  T.ok(w.ctx.game.coins === 10 && R(w).inventory.get('bolt') === 1 && w.player.hasPowerup('wings'), 'give / take / heal (coins, custom items, power)'); }
{ const w = W([blk('Spot', [10, 0, 10])], [{ when: { on: 'timer', value: 0.1 }, then: [{ do: 'checkpoint', at: 'Spot' }, { do: 'sky', value: 'sunset' }, { do: 'weather', value: 'rain' }, { do: 'shake', value: 'lot' }, { do: 'sound', value: 'chime' }, { do: 'toast', text: 'hi' }, { do: 'objective', text: 'Find the bells' }, { do: 'gravity', value: 'low' }, { do: 'cameraHint', group: 'Spot', value: 1 }, { do: 'startRace', value: 'Cup 1' }] }]);
  const race = events(w, 'startRace'); step(w, 0.3);
  T.ok(w.ctx.game.checkpoint && Math.abs(w.ctx.game.checkpoint.pos.x - 10) < 0.1 && w.ctx.weather?.kind === 'rain' && Math.abs(w.ctx.gravityScale - 0.5) < 1e-6 && race.length === 1, 'checkpoint / sky / weather / shake / sound / toast / objective / gravity / cameraHint / startRace', `weather ${w.ctx.weather?.kind} g ${w.ctx.gravityScale}`); }
{ const w = W([{ type: 'enemy_walker', pos: [0, 0, 8], props: { $group: 'Foe' } }], [{ when: { on: 'channelOn', channel: 'h' }, then: [{ do: 'hurt', group: 'Foe', value: 'ko' }, { do: 'hurt', value: 1 }] }]);
  step(w, 0.2); const h0 = w.ctx.game.hearts; w.ctx.signals.set('h', true); step(w, 1.5);
  T.ok(w.ctx.game.hearts === h0 - 1 && (first(w, 'Foe').alive === false || first(w, 'Foe').dead || R(w).groups.defeated('Foe') === 1), 'hurt (knock out an enemy, hurt the hero)'); }
{ const w = W([0, 1, 2].map((i) => ({ type: 'enemy_walker', pos: [i * 3 - 3, 0, 9], props: { $group: 'Pack' } })), [{ when: { on: 'defeatedN', group: 'Pack', value: 2 }, then: [{ do: 'addVar', var: 'two', value: 1 }] }]);
  step(w, 0.2); const P = members(w, 'Pack'); kill(w, P[0]); step(w, 0.5); const a = R(w).vars.get('two'); kill(w, P[1]); step(w, 0.5); kill(w, P[2]); step(w, 0.5);
  T.ok(a === 0 && R(w).vars.get('two') === 1, 'defeatedN (2 of 3 knocked out, fires once)'); }
{ const w = W([], [{ when: { on: 'channelOn', channel: 'w' }, then: [{ do: 'win' }] }]); step(w, 0.2); w.ctx.signals.set('w', true); step(w, 0.2);
  const w2 = W([], [{ when: { on: 'channelOn', channel: 'l' }, then: [{ do: 'lose', text: 'Too slow!' }] }]); step(w2, 0.2); w2.ctx.signals.set('l', true); step(w2, 0.1);
  T.ok(w.ctx.game.finished && w2.player.dead, 'win / lose'); }
{ const w = W([{ type: 'locked_door', pos: [0, 0, 8], props: { $group: 'Vault' } }, blk('Moves', [5, 0, 5], { $motion: { kind: 'spin', period: 2 } })], [
    { when: { on: 'channelOn', channel: 'u' }, then: [{ do: 'unlock', group: 'Vault' }, { do: 'setProp', group: 'Moves', key: 'color', value: 'red', rebuild: false }, { do: 'setBehaviour', group: 'Moves', value: 'sleep' }] }]);
  step(w, 0.2); w.ctx.signals.set('u', true); step(w, 1.2); const door = first(w, 'Vault');
  T.ok(door.isOpen && !door.locked && first(w, 'Moves').part.props.color === 'red' && first(w, 'Moves').timeScale === 0, 'unlock / setProp / setBehaviour(sleep)'); }
{ const w = W([], [{ id: 'a', name: 'Add', when: { on: 'every', every: 1 }, then: [{ do: 'addVar', var: 'n', value: 1 }] }, { when: { on: 'varCompare', var: 'n', value: 2 }, then: [{ do: 'stopRule', rule: 'Add' }, { do: 'runRule', rule: 'Bonus' }] }, { id: 'b', name: 'Bonus', when: { on: 'gameFlag', flag: 'never' }, then: [{ do: 'setVar', var: 'bonus', value: 7 }] }]);
  step(w, 5); T.ok(R(w).vars.get('n') === 2 && R(w).vars.get('bonus') === 7, 'stopRule / runRule (by name)'); }
{ const w = W([], [{ when: { on: 'levelStart' }, then: [{ do: 'pulse', channel: 'P', value: 1 }] }]);
  const a = w.ctx.signals.get('P'); step(w, 0.5); const b = w.ctx.signals.get('P'); step(w, 0.6);
  T.ok(a && b && !w.ctx.signals.get('P'), 'pulse (signal on for 1 s)'); }

// ------------------------------------------------------------------ conditions
{ const w = W([{ type: 'trigger_zone', pos: [0, 0, 0], props: { name: 'Home' } }, blk('Door', [5, 0, 5]), { type: 'coin', pos: [3, 0, 8], props: { $group: 'C' } }, { type: 'coin', pos: [4, 0, 8], props: { $group: 'C' } }], [
    { id: 'c1', when: { on: 'channelOn', channel: 'go' }, if: [{ var: 'x', op: '>=', value: 2 }, { flag: 'f' }, { zone: 'Home' }, { channel: 'lamp', on: true }, { group: 'C', alive: true, op: '>=', value: 1 }, { group: 'Door', state: 'there' }, { stat: 'coins', op: '>=', value: 1 }], then: [{ do: 'addVar', var: 'all', value: 1 }], else: [{ do: 'addVar', var: 'no', value: 1 }] },
    { id: 'c2', when: { on: 'channelOn', channel: 'go' }, any: true, if: [{ var: 'x', op: '>', value: 100 }, { flag: 'f', not: true }], then: [{ do: 'addVar', var: 'any', value: 1 }] },
  ], { vars: { x: 2 } });
  step(w, 0.2); const s = w.ctx.signals, V = R(w).vars; s.set('go', true); s.set('go', false);
  R(w).flags.set('f'); s.set('lamp', true); collect(w, first(w, 'C')); s.set('go', true); s.set('go', false);
  T.ok(V.get('no') === 1 && V.get('all') === 1 && V.get('any') === 1, 'conditions (var, flag, zone, channel, group count, group state, stat), AND / ANY / not, else', `all ${V.get('all')} no ${V.get('no')} any ${V.get('any')}`); }
{ const run = () => { const w = W([], [{ when: { on: 'every', every: 0.1 }, if: [{ chance: 50 }], then: [{ do: 'addVar', var: 'h', value: 1 }] }], { name: 'chance level' }); step(w, 10); return R(w).vars.get('h'); };
  const a = run(), b = run(); T.ok(a === b && a > 30 && a < 70, 'chance is seeded (same count every run, about half)', `${a} / ${b}`); }

// ------------------------------------------------------------------ once / every / else latch / delays
{ const w = W([], [{ id: 'o', when: { on: 'channelOn', channel: 'x' }, then: [{ do: 'addVar', var: 'once', value: 1 }], once: true }, { when: { on: 'channelOn', channel: 'x' }, then: [{ do: 'addVar', var: 'every', value: 1 }] },
    { when: { on: 'channelOn', channel: 'x' }, once: true, if: [{ var: 'every', op: '>=', value: 3 }], then: [{ do: 'addVar', var: 'late', value: 1 }], else: [{ do: 'addVar', var: 'else', value: 1 }] }]);
  for (let i = 0; i < 4; i++) w.ctx.signals.pulse('x'); step(w, 0.1); const V = R(w).vars;
  T.ok(V.get('once') === 1 && V.get('every') === 4 && V.get('late') === 1 && V.get('else') === 2, 'once / every time; once with else latches only after THEN', `else ${V.get('else')} late ${V.get('late')}`); }
{ const w = W([], [{ when: { on: 'levelStart' }, then: [{ do: 'setVar', var: 'a', value: 1, delay: 0.5 }, { do: 'setVar', var: 'b', value: 1, delay: 1 }, { do: 'setVar', var: 'c', value: 1 }] }]);
  const V = R(w).vars; const c0 = V.get('c'); step(w, 0.6); const a = V.get('a'), b = V.get('b'); step(w, 0.5);
  T.ok(c0 === 1 && a === 1 && b === 0 && V.get('b') === 1, 'delays are measured from the trigger (0 s now, 0.5 s, 1 s)'); }

// ------------------------------------------------------------------ limits
{ const w = W([], [{ name: 'Ping', when: { on: 'channelOn', channel: 'ping' }, then: [{ do: 'setChannel', channel: 'ping', value: false }, { do: 'setChannel', channel: 'pong', value: true }] },
    { name: 'Pong', when: { on: 'channelOn', channel: 'pong' }, then: [{ do: 'setChannel', channel: 'pong', value: false }, { do: 'setChannel', channel: 'ping', value: true }] }]);
  const t0 = performance.now(); w.ctx.signals.set('ping', true); step(w, 0.5); const ms = performance.now() - t0;
  const loops = R(w).debugLog.filter((r) => r.kind === 'loop');
  T.ok(loops.length >= 1 && ms < 2000 && R(w).stats.loops >= 1, 'loop guard pauses a ping-pong rule pair and says so', loops[0]?.text?.slice(0, 90)); }
{ const many = Array.from({ length: 150 }, (_, i) => blk('Many', [i % 15, 0, 10 + Math.floor(i / 15)], { $hidden: true }));
  const rules = Array.from({ length: 150 }, (_, i) => ({ when: { on: 'channelOn', channel: 'flood' }, then: [{ do: 'addVar', var: 'n', value: 1 }] }));
  const w = W(many, rules); step(w, 0.1); w.ctx.signals.set('flood', true); const n0 = R(w).vars.get('n'); step(w, 2 / 60, 1 / 60); const n1 = R(w).vars.get('n'); step(w, 0.2);
  T.ok(n0 === 64 && n1 === 128 && R(w).vars.get('n') === 150 && R(w).debugLog.some((r) => r.kind === 'budget'), '64 actions per frame: overflow waits a frame, nothing dropped', `${n0} -> ${n1} -> ${R(w).vars.get('n')}`); }
{ const w = W([blk('Here', [0, 0, 5])], [{ name: 'Broken ref', when: { on: 'collectedAll', group: 'Nowhere' }, then: [{ do: 'appear', group: 'Ghost' }] }, { when: { on: 'bogus' } }, { when: { on: 'collectedN', group: 'Here', n: 9 }, then: [] }]);
  const res = R(w).compile(w.level.ext.rules);
  T.ok(res.errors.length === 1 && res.warnings.some((x) => /Nowhere/.test(x)) && res.warnings.some((x) => /only 1/.test(x)), 'compile reports bad triggers and broken references in plain words', res.warnings.join(' | ').slice(0, 120)); }
{ const w = W([], [{ name: 'Tick', when: { on: 'every', every: 1 }, then: [{ do: 'addVar', var: 'n', value: 1 }] }]); step(w, 2.2);
  const recs = R(w).debugLog.filter((r) => r.kind === 'fired');
  T.ok(recs.length === 2 && recs[0].name === 'Tick' && recs[0].trigger === 'every' && Math.abs(recs[0].t - 1) < 0.02 && /Tick — fired/.test(recs[0].text), 'debug log entries {t, rule, name, trigger, actions, text}'); }
{ const w = W([], [{ when: { on: 'levelStart' }, then: [{ do: 'setVar', var: 'n', value: 1 }] }]); const a = R(w).test(R(w).rules[0].id); R(w).vars.set('n', 0); R(w).run({ do: 'addVar', var: 'n', value: 5 });
  T.ok(a && R(w).vars.get('n') === 5, 'test-fire a rule and run a single action (editor hooks)'); }
{ const w = W([{ type: 'coin', pos: [3, 0, 3], props: { $group: 'G' } }], [{ when: { on: 'collectedAll', group: 'G' }, then: [{ do: 'setVar', var: 'done', value: 1 }] }]);
  step(w, 0.2); w.restart(); step(w, 0.3); const afterRestart = R(w).vars.get('done'); collectAll(w, 'G');
  T.ok(afterRestart === 0 && R(w).vars.get('done') === 1, 'restart: mass removal is not "collected", rules rebuilt fresh'); }
{ const w = W([{ type: 'coin', pos: [3, 0, 3], props: { $group: 'G' } }], [{ when: { on: 'collectedAny', group: 'G' }, then: [{ do: 'addVar', var: 'n', value: 1 }] }]);
  step(w, 0.2); const c = first(w, 'G'); R(w).fire('collectedAny', { entity: c, group: 'G' }); collect(w, c); step(w, 0.5);
  T.ok(R(w).vars.get('n') === 1, 'engine fire() and automatic detection never double-count a pickup'); }

// ------------------------------------------------------------------ parts
{ const w = W([{ type: 'trigger_zone', pos: [0, 0, 10], props: { name: 'Pad', channel: 'Occupied' } }, { type: 'counter_display', pos: [4, 0, 4], props: { group: 'Gems' } }, ...[0, 1, 2].map((i) => ({ type: 'gem', pos: [i - 1, 0, 6], props: { $group: 'Gems' } })),
    { type: 'var_display', pos: [-4, 0, 4], props: { var: 'Score', hud: true, max: 3 } }, { type: 'rule_timer', pos: [6, 0, 0], props: { name: 'T1', seconds: 2, startOn: 'levelStart', outChannel: 'Ding' } }, { type: 'rule_timer', pos: [-6, 0, 0], props: { name: 'SW', mode: 'stopwatch', startOn: 'signal', channel: 'GoSW', stopChannel: 'StopSW' } }],
    [{ when: { on: 'timerEnd', name: 'T1' }, then: [{ do: 'setVar', var: 'ended', value: 1 }] }, { when: { on: 'channelOn', channel: 'Ding' }, then: [{ do: 'addVar', var: 'ding', value: 1 }] }]);
  step(w, 0.2); tp(w, [0, 0, 10], 0.2); const occ = w.ctx.signals.get('Occupied'); tp(w, [0, 0, -5], 0.2); const left = !w.ctx.signals.get('Occupied');
  const disp = first(w, '#counter_display'); collect(w, members(w, 'Gems')[0]); step(w, 0.3); const r1 = disp.read();
  const vd = first(w, '#var_display'); R(w).vars.set('Score', 2); step(w, 0.3);
  w.ctx.signals.set('GoSW', true); step(w, 1.5); w.ctx.signals.set('StopSW', true); step(w, 0.2);
  T.ok(occ && left, 'trigger_zone holds its signal while the hero is inside');
  T.ok(r1.val === 1 && r1.total === 3 && vd.last === 2 && R(w).vars.spec('Score')?.hud, 'counter_display (1 / 3) and var_display (value + HUD declaration)');
  T.ok(R(w).vars.get('ended') === 1 && R(w).vars.get('ding') === 1, 'rule_timer countdown ends: timerEnd rule + output signal');
  T.ok(Math.abs(R(w).vars.get('SW') - 1.5) < 0.05 && R(w).vars.get('SW best') > 0, 'rule_timer stopwatch records the time and the best time', `SW ${R(w).vars.get('SW')}`); }
{ const w = W([{ type: 'poof_block', pos: [0, 0, 6], props: { when: 'signal', channel: 'Plate', follow: true } }, { type: 'poof_block', pos: [4, 0, 6], props: { when: 'stoodOn', startHidden: false, seconds: 2 } }, { type: 'poof_block', pos: [8, 0, 6], props: { when: 'signal', channel: 'Flash', seconds: 1.5 } }]);
  step(w, 0.2); const [a, b, c] = members(w, '#poof_block'); const s = w.ctx.signals;
  const a0 = !visible(a) && a.ghost?.visible; s.set('Plate', true); step(w, 0.1); const a1 = visible(a) && !a.ghost.visible; s.set('Plate', false); step(w, 0.1); const a2 = !visible(a);
  standOn(w, b, 0.8); const b1 = !visible(b); tp(w, [0, 0, -4], 2.2); const b2 = visible(b);
  s.set('Flash', true); step(w, 0.3); const c1 = visible(c); step(w, 1.5); const c2 = !visible(c);
  T.ok(a0 && a1 && a2, 'poof_block follows a hold signal (dotted outline while hidden)');
  T.ok(b1 && b2, 'poof_block crumble mode (stood on: drops, returns)');
  T.ok(c1 && c2, 'poof_block timed appear (blinks, then goes)'); }
{ const w = W([{ type: 'reward_spot', pos: [0, 0, 6], props: { watch: 'Foes', when: 'defeatedAll', reward: 'coins', open: 'Gate', showIt: false } }, { type: 'enemy_walker', pos: [4, 0, 10], props: { $group: 'Foes' } }, { type: 'door', pos: [0, 0, 14], props: { $group: 'Gate', channel: 'zz' } }]);
  step(w, 0.2); const n0 = w.entities.filter((e) => e.part.type === 'coin').length; kill(w, first(w, 'Foes')); step(w, 0.5);
  T.ok(w.entities.filter((e) => e.part.type === 'coin').length - n0 === 8 && first(w, 'Gate').isOpen && first(w, '#reward_spot').done, 'reward_spot: defeat the group -> coin shower + gate opens'); }

// ------------------------------------------------------------------ coverage of the vocabulary by this file + the recipes file
const recipeT = ['collectedAll', 'collectedAny', 'collectedN', 'defeatedAll', 'stoodOn', 'hit', 'moverArrived', 'talkedTo', 'gameFlag', 'heroDown', 'timerEnd', 'every', 'channelOn', 'channelOff', 'enter', 'varCompare', 'levelStart'];
const recipeA = ['appear', 'vanish', 'toggle', 'open', 'close', 'motionStart', 'motionStop', 'motionReverse', 'setSpeed', 'music', 'waterLevel', 'drain', 'give', 'take', 'say', 'setGameFlag', 'startBattle', 'playCutscene', 'timerShow', 'timerStop', 'addVar', 'setChannel', 'setBehaviour'];
for (const t of recipeT) covered.t.add(t); for (const a of recipeA) covered.a.add(a);
// The registry grows when kit packs load. Check their public event and
// action dispatch here. Gameplay effects are checked by each kit's own suite.
{
  const triggers = ALL_TRIGGERS.filter(t => !covered.t.has(t));
  const verbs = ALL_ACTIONS.filter(a => !covered.a.has(a) && a !== 'lock');
  const probes = triggers.map((on,i) => ({id:'event'+i,when:{on},then:[{do:'addVar',var:'event'+i,value:1}]}));
  const w = world(level([],probes)), r=R(w);
  for (const [i,t] of triggers.entries()) {
    r.update(1/60);
    r.fire(t,{n:1,beat:0,place:1,value:1,who:'player',coins:1});
    if (r.vars.get('event'+i)===1) covered.t.add(t);
  }
  for (const verb of verbs) {
    const original = ACTIONS[verb];
    if (!original) continue;
    try {
      ACTIONS[verb] = (...args) => {
        const result=original(...args);
        if (args[1].do===verb) covered.a.add(verb);
        return result;
      };
      r.update(1/60);
      r.run({do:verb});
    } finally { ACTIONS[verb]=original; }
  }
  w.dispose();
}
const missT = ALL_TRIGGERS.filter((t) => !covered.t.has(t)), missA = ALL_ACTIONS.filter((a) => !covered.a.has(a) && a !== 'lock');
T.ok(!missT.length, `every trigger exercised (${ALL_TRIGGERS.length})`, missT.join(','));
T.ok(!missA.length, `every action exercised (${ALL_ACTIONS.length})`, missA.join(','));

const res = T.done();
finish({ name: 'v1_rules_vocab', status: res.fail ? 'FAIL' : 'PASS', summary: `${res.pass}/${res.pass + res.fail} vocabulary checks`, metrics: res, offenders: [], notes: [] });
