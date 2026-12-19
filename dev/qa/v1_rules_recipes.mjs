// V1-06 Rules stream: the 30 recipes of docs/design/rules_vocab.md section 8, each built as a real level (World + registry) and played
// headlessly. Run: node dev/qa/v1_rules_recipes.mjs [--json]
import { level, world, step, R, members, first, collect, collectAll, kill, standOn, hit, tp, visible, logText, runner, log, THREE } from './v1_rules_lib.mjs';
import { npcHub } from '../../src/systems/npc.js';
import { finish } from './lib.mjs';

const T = runner('V1-06 rules: 30 recipes');
const coins = (n, group, x0 = 3, z = 0, type = 'coin') => Array.from({ length: n }, (_, i) => ({ type, pos: [x0 + i * 1.5, 0, z], props: { $group: group } }));
const enemies = (n, group, x0, z, extra = {}) => Array.from({ length: n }, (_, i) => ({ type: 'enemy_walker', pos: [x0 + i * 2, 0, z], props: { $group: group, ...extra } }));
const lift = (group, pos, extra = {}) => ({ type: 'block', pos, scale: [2, 0.5, 2], props: { $group: group, $motion: { kind: 'line', pts: [[0, 0, 0], [0, 6, 0]], startOn: 'rule', speed: 2 }, ...extra } });
const mover = (w, g) => first(w, g)?.mover;
const spyWater = (w) => {
  const calls = []; const t = () => +R(w).time.toFixed(2);
  for (const e of w.entities) if (typeof e.onRuleAction === 'function') { const o = e.onRuleAction.bind(e); e.onRuleAction = (verb, a, c) => { if (verb === 'drain') calls.push(['drain', a.group, a.seconds, t()]); else if (verb === 'waterLevel') calls.push(['set', a.group, a.value, a.seconds, t()]); return o(verb, a, c); }; }
  const W = w.ctx.water; if (W && !calls.length) { W.setLevel = (n, y, s) => (calls.push(['set', n, y, s, t()]), 1); W.drain = (n, s) => (calls.push(['drain', n, s, t()]), 1); }
  return calls;
};
const events = (w, name) => { const a = []; w.ctx.events.on(name, (d) => a.push(d)); return a; };
const killAll = (w, g) => { for (const e of [...members(w, g)]) if (e.alive !== false) kill(w, e); step(w, 0.3); };
function talk(w, npc, picked = null) { const hub = npcHub(w.ctx); hub.openDialogue(npc, [{ text: 'Hello!', choices: [] }], {}); if (picked && hub.dlg) hub.dlg.picked = picked; hub.closePanel(); step(w, 0.1); }

// 1 Coin bridge
{ const w = world(level([...coins(6, 'Bridge coins'), { type: 'block', pos: [0, 0, 8], scale: [4, 0.5, 2], props: { $group: 'Bridge', $hidden: true } }],
    [{ id: 'r1', name: 'Bridge appears', once: true, when: { on: 'collectedAll', group: 'Bridge coins' }, then: [{ do: 'appear', group: 'Bridge', fx: 'poof', show: false }] }]));
  step(w, 0.2); const b = first(w, 'Bridge'); const hidden0 = !visible(b);
  for (const c of members(w, 'Bridge coins').slice(0, 5)) collect(w, c); step(w, 0.3); const mid = !visible(b);
  collect(w, members(w, 'Bridge coins')[5]); step(w, 0.2);
  T.ok(hidden0 && mid && visible(b) && b.colliders.every((c) => c.enabled), '1 Coin bridge', `5/6 hidden ${mid}, 6/6 visible ${visible(b)}`); }
// 2 Red-coin star (show it)
{ const w = world(level([...coins(8, 'Red coins', -6, 4), { type: 'goal_star', pos: [0, 2, 10], props: { $group: 'Star', $hidden: true } }],
    [{ name: 'Star', when: { on: 'collectedAll', group: 'Red coins' }, then: [{ do: 'appear', group: 'Star', show: true }] }]));
  step(w, 0.2); collectAll(w, 'Red coins'); const dirOn = !!w.ctx.director?.active; const before = visible(first(w, 'Star'));
  step(w, 1.2); T.ok(dirOn && !before && visible(first(w, 'Star')), '2 Red-coin star (camera shows it first, then it appears)', `director ${dirOn}`); }
// 3 Clear the camp
{ const w = world(level([...enemies(4, 'Camp guards', -4, 10), { type: 'door', pos: [0, 0, 16], props: { $group: 'Cage', channel: 'Q' } }],
    [{ when: { on: 'defeatedAll', group: 'Camp guards' }, then: [{ do: 'open', group: 'Cage' }] }]));
  step(w, 0.2); const cage = first(w, 'Cage'); for (const e of members(w, 'Camp guards').slice(0, 3)) kill(w, e); step(w, 0.2); const mid = !cage.isOpen;
  kill(w, members(w, 'Camp guards')[3]); step(w, 1.2);
  T.ok(mid && cage.isOpen && cage.open > 0.9, '3 Clear the camp (cage door rolls open)', `door open ${cage.open?.toFixed?.(2)}`); }
// 4 Ambush
{ const w = world(level([{ type: 'trigger_zone', pos: [0, 0, 12], scale: [2, 1, 2], props: { name: 'Clearing' } }, ...enemies(3, 'Bandits', -2, 18, { $hidden: true }), { type: 'poof_block', pos: [0, 0, 6], scale: [3, 3, 0.5], props: { $group: 'Gate', startHidden: false, when: 'rule' } }],
    [{ name: 'Ambush', when: { on: 'enter', zone: 'Clearing' }, then: [{ do: 'appear', group: 'Bandits' }, { do: 'close', group: 'Gate' }], once: true },
      { name: 'Gate opens', when: { on: 'defeatedAll', group: 'Bandits' }, then: [{ do: 'open', group: 'Gate' }] }]));
  step(w, 0.2); const gate = first(w, 'Gate'); const b0 = members(w, 'Bandits').every((e) => !visible(e));
  tp(w, [0, 0, 12], 0.3); const b1 = members(w, 'Bandits').every(visible); const closed = visible(gate);
  killAll(w, 'Bandits'); T.ok(b0 && b1 && closed && !visible(gate), '4 Ambush (zone -> bandits appear, gate shut; all defeated -> gate opens)'); }
// 5 Crumbling path
{ const tiles = Array.from({ length: 4 }, (_, i) => ({ type: 'block', pos: [i * 2.5, 2, 8], scale: [2, 0.5, 2], props: { $group: 'Tiles' } }));
  const w = world(level(tiles, [{ name: 'Crumble', when: { on: 'stoodOn', group: 'Tiles' }, then: [{ do: 'vanish', group: '@self', delay: 0.6, for: 4 }] }]));
  step(w, 0.2); const [t0, t1] = members(w, 'Tiles'); standOn(w, t1, 0.3); const a = visible(t1); step(w, 0.5); const b = !visible(t1) && visible(t0);
  tp(w, [0, 0, 0], 4.2); T.ok(a && b && visible(t1), '5 Crumbling path (only the tile stood on drops, returns after 4 s)'); }
// 6 Ground-pound secret (real pound landing)
{ const w = world(level([{ type: 'block', pos: [0, 0, 6], scale: [3, 0.5, 3], props: { $group: 'Cracked slab' } }, { type: 'block', pos: [0, 0, 12], scale: [2, 2, 2], props: { $group: 'Hidden stairs', $hidden: true } }],
    [{ name: 'Secret', when: { on: 'hit', group: 'Cracked slab', by: 'pound' }, then: [{ do: 'vanish', group: 'Cracked slab' }, { do: 'appear', group: 'Hidden stairs' }] }]));
  step(w, 0.2); const slab = first(w, 'Cracked slab'); hit(w, slab, 'slash'); const notByAttack = visible(slab);
  standOn(w, slab, 0.3); w.player._poundLand(); step(w, 0.2);
  T.ok(notByAttack && !visible(slab) && visible(first(w, 'Hidden stairs')), '6 Ground-pound secret (an attack does nothing, a pound opens it)'); }
// 7 Step-on elevator
{ const w = world(level([lift('Lift', [0, 0, 6])], [{ name: 'Go up', when: { on: 'stoodOn', group: 'Lift' }, then: [{ do: 'motionStart', group: 'Lift' }] },
    { name: 'Come back', when: { on: 'moverArrived', group: 'Lift' }, then: [{ do: 'motionReverse', group: 'Lift', delay: 2 }] }]));
  step(w, 0.2); const m = mover(w, 'Lift'); const idle = m && !m.playing; standOn(w, first(w, 'Lift'), 0.3); const going = m?.playing;
  let rev = 0; const r0 = m.reverse.bind(m); m.reverse = () => { rev++; r0(); };
  R(w).fire('moverArrived', { group: 'Lift', entity: first(w, 'Lift'), at: 'end' }); step(w, 1); const notYet = rev === 0; step(w, 1.2);
  T.ok(idle && going && notYet && rev >= 1, '7 Step-on elevator (starts when stood on, reverses 2 s after arriving)', `reverse calls ${rev}`); }
// 8 Timed dash
{ const blocks = Array.from({ length: 5 }, (_, i) => ({ type: 'block', pos: [i * 2, 1, 10], props: { $group: 'Blue blocks', $hidden: true } }));
  const w = world(level([{ type: 'switch', pos: [0, 0, 4], props: { channel: 'Blue' } }, ...blocks], [{ name: 'Blue dash', when: { on: 'channelOn', channel: 'Blue' }, then: [{ do: 'appear', group: 'Blue blocks' }, { do: 'vanish', group: 'Blue blocks', delay: 8 }] }]));
  step(w, 0.2); w.ctx.signals.set('Blue', true); step(w, 1); const on = members(w, 'Blue blocks').every(visible); step(w, 6.5); const still = members(w, 'Blue blocks').every(visible); step(w, 1);
  T.ok(on && still && members(w, 'Blue blocks').every((e) => !visible(e)), '8 Timed dash (blocks for 8 s after the button)'); }
// 9 Key and lock (+ otherwise)
{ const w = world(level([{ type: 'block', pos: [0, 0, 6], scale: [2, 0.3, 2], props: { $group: 'Lock plate' } }, { type: 'door', pos: [0, 0, 10], props: { $group: 'Vault door', channel: 'V' } }],
    [{ id: 'r9', name: 'Vault door', once: true, when: { on: 'stoodOn', group: 'Lock plate' }, if: [{ item: 'key', n: 1 }], then: [{ do: 'take', value: 'key', n: 1 }, { do: 'open', group: 'Vault door' }], else: [{ do: 'say', text: 'It needs a key.' }] }]));
  const says = events(w, 'ruleSay'); step(w, 0.2); const plate = first(w, 'Lock plate'), door = first(w, 'Vault door');
  standOn(w, plate, 0.3); const refused = !door.isOpen && says.some((s) => /needs a key/.test(s.text));
  tp(w, [0, 0, 0], 0.3); w.ctx.game.addKey(); standOn(w, plate, 1.2);
  T.ok(refused && door.isOpen && w.ctx.game.keys === 0, '9 Key and lock (refuses without a key, takes it and opens with one)', `keys ${w.ctx.game.keys}`); }
// 10 Five-switch gate (once each + counter)
{ const sw = Array.from({ length: 5 }, (_, i) => ({ type: 'block', pos: [i * 3 - 6, 0, 8], scale: [1, 1, 1], props: { $group: 'Switches' } }));
  const w = world(level([...sw, { type: 'door', pos: [0, 0, 16], props: { $group: 'Great gate', channel: 'G2' } }],
    [{ name: 'Count switch', when: { on: 'hit', group: 'Switches' }, eachOnce: true, then: [{ do: 'addVar', var: 'Switches', value: 1 }] },
      { name: 'Great gate', when: { on: 'varCompare', var: 'Switches', op: 'reaches', value: 5 }, then: [{ do: 'open', group: 'Great gate' }] }]));
  step(w, 0.2); const S = members(w, 'Switches'); hit(w, S[0], 'slash'); step(w, 0.3); hit(w, S[0], 'slash'); step(w, 0.3); const once = R(w).vars.get('Switches') === 1;
  for (const s of S.slice(1)) { hit(w, s, 'head'); step(w, 0.25); }
  T.ok(once && R(w).vars.get('Switches') === 5 && first(w, 'Great gate').isOpen, '10 Five-switch gate (each switch counts once; 5 opens the gate)'); }
// 11 Chain reaction
{ const w = world(level([lift('Platform A', [0, 0, 6]), lift('Platform B', [6, 0, 6])], [{ when: { on: 'moverArrived', group: 'Platform A' }, then: [{ do: 'motionStart', group: 'Platform B' }] }]));
  step(w, 0.2); const b0 = mover(w, 'Platform B')?.playing; R(w).fire('moverArrived', { entity: first(w, 'Platform A') }); step(w, 0.1);
  T.ok(b0 === false && mover(w, 'Platform B').playing, '11 Chain reaction'); }
// 12 Drawbridge lever
{ const w = world(level([{ type: 'logic_lever', pos: [0, 0, 4], props: { out: 'Bridge lever' } }, { type: 'block', pos: [0, 0, 10], scale: [2, 0.4, 6], props: { $group: 'Drawbridge', $motion: { kind: 'swing', startOn: 'rule', amp: 80, period: 3 } } }],
    [{ when: { on: 'channelOn', channel: 'Bridge lever' }, then: [{ do: 'motionStart', group: 'Drawbridge' }] }, { when: { on: 'channelOff', channel: 'Bridge lever' }, then: [{ do: 'motionReverse', group: 'Drawbridge' }] }]));
  step(w, 0.2); const m = mover(w, 'Drawbridge'); const lever = first(w, '#logic_lever'); lever.flip(); step(w, 0.4); const started = m.playing; const d0 = m.dir; lever.cd = 0; lever.flip(); step(w, 0.2);
  T.ok(started && m.dir === -d0, '12 Drawbridge lever (real lever: on starts, off sends it back)'); }
// 13 Train on demand
{ const w = world(level([{ type: 'trigger_zone', pos: [10, 0, 0], props: { name: 'Station' } }, lift('Train', [10, 0, 6])],
    [{ when: { on: 'enter', zone: 'Station' }, then: [{ do: 'motionStart', group: 'Train' }] }, { when: { on: 'moverArrived', group: 'Train', at: 'Station' }, then: [{ do: 'motionStop', group: 'Train' }] }]));
  step(w, 0.2); tp(w, [10, 0, 0], 0.2); const m = mover(w, 'Train'); const go = m.playing;
  R(w).fire('moverArrived', { entity: first(w, 'Train'), at: 'end' }); step(w, 0.1); const ignoredEnd = m.playing;
  R(w).fire('moverArrived', { entity: first(w, 'Train'), at: 'Station' }); step(w, 0.1);
  T.ok(go && ignoredEnd && !m.playing, '13 Train on demand (stops only at the Station stop)'); }
// 14 Saw corridor off-switch
{ const w = world(level([lift('Saws', [0, 0, 8]), lift('Saws', [4, 0, 8]), { type: 'laser_gate', pos: [0, 0, 14], props: { $group: 'Lasers' } }],
    [{ when: { on: 'channelOn', channel: 'Red' }, then: [{ do: 'motionStop', group: 'Saws' }, { do: 'vanish', group: 'Lasers', for: 6 }] }]));
  step(w, 0.2); for (const s of members(w, 'Saws')) s.mover.start(); w.ctx.signals.set('Red', true); step(w, 0.3);
  const stopped = members(w, 'Saws').every((s) => !s.mover.playing); const off = !visible(first(w, 'Lasers')); step(w, 6);
  T.ok(stopped && off && visible(first(w, 'Lasers')), '14 Saw corridor off-switch (saws stop, lasers off for 6 s)'); }
// 15 Speed-up finale (P2 setSpeed + music)
{ const w = world(level([...coins(5, 'Tower stars', -3, 5, 'star_shard'), { type: 'block', pos: [0, -3, 0], scale: [20, 0.5, 20], props: { $group: 'Lava', $motion: { kind: 'line', pts: [[0, 0, 0], [0, 20, 0]], speed: 0.5, mode: 'once' } } }],
    [{ when: { on: 'collectedN', group: 'Tower stars', n: 3 }, then: [{ do: 'setSpeed', group: 'Lava', value: 2 }, { do: 'music', value: 'chip' }] }]));
  const mus = events(w, 'music'); step(w, 0.2); const S = members(w, 'Tower stars'); collect(w, S[0]); collect(w, S[1]); step(w, 0.2); const k0 = mover(w, 'Lava').speedK; collect(w, S[2]); step(w, 0.2);
  T.ok(k0 === 1 && mover(w, 'Lava').speedK === 2 && mus.length === 1, '15 Speed-up finale (3 of 5 stars: lava x2, music changes)'); }
// 16 Beat blocks (rule) + poof_block beat mode
{ const A = Array.from({ length: 3 }, (_, i) => ({ type: 'block', pos: [i * 2, 1, 8], props: { $group: 'Blocks A' } })), B = Array.from({ length: 3 }, (_, i) => ({ type: 'block', pos: [i * 2, 1, 12], props: { $group: 'Blocks B', $hidden: true } }));
  const w = world(level([...A, ...B, { type: 'poof_block', pos: [10, 1, 10], props: { when: 'every', beat: 2, startHidden: true } }], [{ name: 'Beat', when: { on: 'every', every: 2 }, then: [{ do: 'toggle', group: 'Blocks A' }, { do: 'toggle', group: 'Blocks B' }] }]));
  const st = () => [visible(first(w, 'Blocks A')), visible(first(w, 'Blocks B')), visible(first(w, '#poof_block'))].map(Number).join('');
  const s0 = st(); step(w, 2.1); const s1 = st(); step(w, 2); const s2 = st();
  T.ok(s0 === '100' && s1 === '011' && s2 === '100', '16 Beat blocks (A and B swap every 2 s; poof block on the beat too)', `${s0} ${s1} ${s2}`); }
// 17 Flood the chamber (show it)
{ const w = world(level([{ type: 'block', pos: [0, 0, 5], props: { $group: 'Valve' } }, { type: 'water', pos: [0, -2, 14], scale: [3, 1, 3], props: { $group: 'Chamber water' } }],
    [{ when: { on: 'hit', group: 'Valve' }, then: [{ do: 'waterLevel', group: 'Chamber water', value: 'High', seconds: 5, show: true }] }]));
  const calls = spyWater(w); step(w, 0.2); hit(w, first(w, 'Valve'), 'slash'); const dir = !!w.ctx.director?.active; const early = calls.length; step(w, 1.2);
  T.ok(dir && early === 0 && calls.length === 1 && calls[0][1] === 'Chamber water' && calls[0][2] === 'High' && calls[0][3] === 5, '17 Flood the chamber (camera glides over, water set to High over 5 s)', JSON.stringify(calls[0])); }
// 18 Drain to reveal
{ const w = world(level([...enemies(2, 'Plug guards', -2, 10), { type: 'water', pos: [0, -2, 16], scale: [3, 1, 3], props: { $group: 'Moat' } }, { type: 'tide_treasure_chest', pos: [0, -2, 16], props: { $group: 'Sunken chest', $hidden: true } }],
    [{ when: { on: 'defeatedAll', group: 'Plug guards' }, then: [{ do: 'drain', group: 'Moat' }, { do: 'appear', group: 'Sunken chest', delay: 3 }] }]));
  const calls = spyWater(w); step(w, 0.2); killAll(w, 'Plug guards'); const drained = calls.some((c) => c[0] === 'drain' && c[1] === 'Moat'); const early = visible(first(w, 'Sunken chest')); step(w, 3.2);
  T.ok(drained && !early && visible(first(w, 'Sunken chest')), '18 Drain to reveal (drain now, chest 3 s later)', `drained ${drained} early ${early} chest ${visible(first(w, 'Sunken chest'))}`); }
// 19 Tide clock
{ const w = world(level([{ type: 'water', pos: [0, -3, 0], scale: [10, 1, 10], props: { $group: 'Sea' } }],
    [{ when: { on: 'every', every: 20 }, then: [{ do: 'waterLevel', group: 'Sea', value: 'High', seconds: 6 }, { do: 'waterLevel', group: 'Sea', value: 'Low', seconds: 6, delay: 10 }] }]));
  const calls = spyWater(w); step(w, 41);
  const seq = calls.map((c) => c[2] + '@' + Math.round(c[4])).join(' ');
  T.ok(seq === 'High@20 Low@30 High@40', '19 Tide clock (High at 20 s, Low at 30 s, again at 40 s)', seq); }
// 20 Blob ferry (water as a zone)
{ const w = world(level([{ type: 'water', pos: [0, 0, 8], scale: [2, 2, 2], props: { $group: 'Blob 1', $motion: { kind: 'line', pts: [[0, 0, 0], [12, 0, 0]], startOn: 'rule' } } }],
    [{ when: { on: 'enter', zone: 'Blob 1' }, then: [{ do: 'motionStart', group: 'Blob 1' }] }, { when: { on: 'moverArrived', group: 'Blob 1' }, then: [{ do: 'motionReverse', group: 'Blob 1', delay: 3 }] }]));
  step(w, 0.2); const b = first(w, 'Blob 1'); const idle = !b.mover.playing; tp(w, [b.pos.x, b.pos.y + 0.5, b.pos.z], 0.3); const go = b.mover.playing;
  let rev = 0; const r0 = b.mover.reverse.bind(b.mover); b.mover.reverse = () => { rev++; r0(); };
  R(w).fire('moverArrived', { entity: b }); step(w, 2.5); const notYet = rev === 0; step(w, 0.7);
  T.ok(idle && go && notYet && rev >= 1, '20 Blob ferry (swim in to start it; it returns 3 s after arriving)'); }
// 21 Three-wave arena
{ const w = world(level([{ type: 'trigger_zone', pos: [0, 0, 20], scale: [3, 1, 3], props: { name: 'Arena' } }, { type: 'poof_block', pos: [0, 0, 12], scale: [4, 3, 0.5], props: { $group: 'Doors', startHidden: true, when: 'rule' } },
    ...enemies(2, 'Wave 1', -2, 26, { $hidden: true }), ...enemies(3, 'Wave 2', -3, 28, { $hidden: true }), { type: 'enemy_boss', pos: [0, 0, 30], props: { $group: 'Boss', $hidden: true } }],
    [{ name: 'Lock in', when: { on: 'enter', zone: 'Arena' }, then: [{ do: 'appear', group: 'Doors' }, { do: 'appear', group: 'Wave 1' }], once: true },
      { name: 'Wave 2', when: { on: 'defeatedAll', group: 'Wave 1' }, then: [{ do: 'appear', group: 'Wave 2' }] },
      { name: 'Boss', when: { on: 'defeatedAll', group: 'Wave 2' }, then: [{ do: 'appear', group: 'Boss', show: true }] },
      { name: 'Victory', when: { on: 'defeatedAll', group: 'Boss' }, then: [{ do: 'vanish', group: 'Doors' }, { do: 'give', value: 'star', n: 1 }] }]));
  step(w, 0.2); tp(w, [0, 0, 20], 0.3); const s1 = visible(first(w, 'Doors')) && members(w, 'Wave 1').every(visible) && !visible(first(w, 'Wave 2'));
  killAll(w, 'Wave 1'); const s2 = members(w, 'Wave 2').every(visible) && !visible(first(w, 'Boss'));
  killAll(w, 'Wave 2'); step(w, 1.2); const s3 = visible(first(w, 'Boss'));
  killAll(w, 'Boss'); T.ok(s1 && s2 && s3 && !visible(first(w, 'Doors')) && w.ctx.game.stars === 1, '21 Three-wave arena (lock-in, waves, boss, doors open, star)', `${s1} ${s2} ${s3}`); }
// 22 Alarm (setBehaviour)
{ const w = world(level([{ type: 'trigger_zone', pos: [0, 0, 10], props: { name: 'Spotlight' } }, ...enemies(2, 'Guards', -2, 20)],
    [{ when: { on: 'enter', zone: 'Spotlight' }, then: [{ do: 'setChannel', channel: 'Alarm', value: true }, { do: 'setBehaviour', group: 'Guards', value: 'chase' }, { do: 'music', value: 'spooky' }] }]));
  const mus = events(w, 'music'); step(w, 0.2); tp(w, [0, 0, 10], 0.3);
  T.ok(w.ctx.signals.get('Alarm') && members(w, 'Guards').every((g) => g.ruleBehaviour === 'chase' || g.forceAggro) && mus.length === 1, '22 Alarm (signal on, guards chase, music)'); }
// 23 Boss phases (actor hits through ctx.hitHooks)
{ const w = world(level([{ type: 'enemy_boss', pos: [0, 0, 14], props: { $group: 'Boss' } }, { type: 'block', pos: [6, 0, 14], props: { $group: 'Shield pylons', $hidden: true } }, lift('Arena floor', [0, -1, 20])],
    [{ when: { on: 'hit', group: 'Boss' }, then: [{ do: 'addVar', var: 'Boss hits', value: 1 }] },
      { when: { on: 'varCompare', var: 'Boss hits', op: 'reaches', value: 3 }, then: [{ do: 'appear', group: 'Shield pylons' }, { do: 'motionStart', group: 'Arena floor' }] }]));
  step(w, 0.2); const boss = first(w, 'Boss'); const h2 = () => { const was = boss.hp; boss.invuln = 0; hit(w, boss, 'slash'); boss.hp = Math.max(was, 5); step(w, 0.3); };
  h2(); h2(); const two = R(w).vars.get('Boss hits') === 2 && !visible(first(w, 'Shield pylons')); h2();
  T.ok(two && R(w).vars.get('Boss hits') === 3 && visible(first(w, 'Shield pylons')) && mover(w, 'Arena floor').playing, '23 Boss phases (3 hits: pylons appear, floor moves)', `hits ${R(w).vars.get('Boss hits')}`); }
// 24 Mercy platforms (heroDown + kept counter)
{ const lv = level([{ type: 'block', pos: [0, 0, 8], props: { $group: 'Helper blocks', $hidden: true } }],
    [{ name: 'Count tries', when: { on: 'heroDown' }, then: [{ do: 'addVar', var: 'Tries', value: 1 }] },
      { name: 'Mercy', when: { on: 'heroDown' }, if: [{ var: 'Tries', op: 'atLeast', value: 3 }], then: [{ do: 'appear', group: 'Helper blocks' }] }], { vars: { Tries: { value: 0, keep: true } } });
  const w = world(lv); step(w, 0.2);
  for (let i = 0; i < 3; i++) { w.player.kill('test'); step(w, 1.6); }
  const ok1 = R(w).vars.get('Tries') === 3 && visible(first(w, 'Helper blocks'));
  w.restart(); step(w, 0.2);
  T.ok(ok1 && R(w).vars.get('Tries') === 3, '24 Mercy platforms (third knock-out shows helpers; Tries survives a restart)', `tries ${R(w).vars.get('Tries')}`); }
// 25 Fetch quest (talkedTo + items + flag)
{ const w = world(level([{ type: 'npc_meadow_baker', pos: [0, 0, 6], props: { $group: 'Mossby' } }, ...coins(6, 'Acorn', -4, 12, 'gem')],
    [{ name: 'Fetch', once: true, when: { on: 'talkedTo', group: 'Mossby' }, if: [{ item: 'Acorn', n: 6 }], then: [{ do: 'take', value: 'Acorn', n: 6 }, { do: 'give', value: 'star', n: 1 }, { do: 'setGameFlag', flag: 'helped Mossby' }], else: [{ do: 'say', who: 'Mossby', text: 'Six acorns, please!' }] }]));
  step(w, 0.2); const npc = first(w, 'Mossby'); talk(w, npc); const asked = /acorns/.test(npc.bubble || '');
  collectAll(w, 'Acorn'); const have = R(w).inventory.get('acorn'); talk(w, npc);
  T.ok(asked && have === 6 && w.ctx.game.stars === 1 && R(w).flags.get('helped Mossby') && R(w).inventory.get('Acorn') === 0, '25 Fetch quest (asks, then takes 6 acorns for a star and remembers it)', `asked ${asked} have ${have}`); }
// 26 Remembered shortcut (flag survives restart)
{ const w = world(level([{ type: 'logic_lever', pos: [0, 0, 4], props: { out: 'Fix' } }, { type: 'block', pos: [0, 0, 10], scale: [2, 0.4, 6], props: { $group: 'Bridge', $hidden: true } }],
    [{ when: { on: 'gameFlag', flag: 'bridge fixed' }, then: [{ do: 'appear', group: 'Bridge' }] }, { when: { on: 'channelOn', channel: 'Fix' }, then: [{ do: 'setGameFlag', flag: 'bridge fixed' }] }]));
  step(w, 0.3); const h0 = !visible(first(w, 'Bridge')); first(w, '#logic_lever').flip(); step(w, 0.3); const v1 = visible(first(w, 'Bridge'));
  w.restart(); step(w, 0.5);
  T.ok(h0 && v1 && visible(first(w, 'Bridge')), '26 Remembered shortcut (flag set by a lever; bridge is there after a restart)'); }
// 27 Level intro
{ const w = world(level([], [{ name: 'Intro', when: { on: 'levelStart' }, then: [{ do: 'playCutscene', value: 'Fly-by' }, { do: 'say', text: 'Find the three bells!', delay: 0.5 }] }],
    { ext: { cutscenes: { 'Fly-by': { title: 'Bell Valley', shots: [{ pos: [10, 8, 10], look: [0, 0, 0], dur: 1, hold: 0.5 }] } } } }));
  const says = events(w, 'ruleSay'); const dir = !!w.ctx.director?.active; step(w, 0.8);
  T.ok(dir && says.some((s) => s.text === 'Find the three bells!'), '27 Level intro (fly-by plays at once, then the caption)'); }
// 28 Secret exit
{ const w = world(level([{ type: 'key', pos: [4, 0, 4], props: { $group: 'Moon key' } }, { type: 'link_door', pos: [0, 0, 12], props: { $group: 'Moon door', $hidden: true } }],
    [{ when: { on: 'collectedAny', group: 'Moon key' }, then: [{ do: 'appear', group: 'Moon door' }] }]));
  step(w, 0.2); const h = !visible(first(w, 'Moon door')); collect(w, first(w, 'Moon key')); step(w, 0.3);
  T.ok(h && visible(first(w, 'Moon door')), '28 Secret exit (key reveals the door)'); }
// 29 Rival encounter
for (const beaten of [false, true]) {
  const w = world(level([{ type: 'trigger_zone', pos: [0, 0, 10], props: { name: 'Bridge zone' } }, { type: 'npc_meadow_kid', pos: [3, 0, 12], props: { $group: 'Rook' } }],
    [{ when: { on: 'enter', zone: 'Bridge zone' }, if: [{ flag: 'beat Rook', is: false }], then: [{ do: 'say', who: 'Rook', text: 'Not so fast!' }, { do: 'startBattle', group: 'Rook', value: 'Rook', delay: 1 }] }]));
  const bat = events(w, 'startBattle'); if (beaten) R(w).flags.set('beat Rook'); step(w, 0.2); tp(w, [0, 0, 10], 1.3);
  const rook = first(w, 'Rook');
  if (!beaten) T.ok(/Not so fast/.test(rook.bubble || '') && bat.length === 1 && bat[0].trainer === 'Rook', '29a Rival encounter (Rook speaks, then the battle starts)');
  else T.ok(bat.length === 0 && !rook.bubble, '29b Rival encounter (skipped once Rook is beaten)');
}
// 30 Race the clock (success and failure)
for (const win of [true, false]) {
  const w = world(level([{ type: 'block', pos: [0, 0, 4], scale: [2, 0.3, 2], props: { $group: 'Start pad' } }, ...Array.from({ length: 12 }, (_, i) => ({ type: 'coin', pos: [i * 2 - 11, 1, 14], props: { $group: 'Ring trail', $hidden: true } }))],
    [{ name: 'Go!', when: { on: 'stoodOn', group: 'Start pad' }, once: true, then: [{ do: 'timerShow', value: 45, name: 'Rings' }, { do: 'appear', group: 'Ring trail' }] },
      { name: 'All rings', when: { on: 'collectedAll', group: 'Ring trail' }, then: [{ do: 'give', value: 'star' }, { do: 'timerStop', name: 'Rings' }] },
      { name: 'Too slow', when: { on: 'timerEnd', name: 'Rings' }, then: [{ do: 'vanish', group: 'Ring trail' }] }]));
  step(w, 0.2); standOn(w, first(w, 'Start pad'), 0.3); const shown = members(w, 'Ring trail').every(visible) && !!R(w).timer('Rings');
  if (win) { step(w, 5); collectAll(w, 'Ring trail'); step(w, 45); T.ok(shown && w.ctx.game.stars === 1 && !R(w).timer('Rings'), '30a Race the clock (all 12 rings in time: star, countdown stops)'); }
  else { const r0 = members(w, 'Ring trail'); collect(w, r0[0]); step(w, 46); T.ok(shown && w.ctx.game.stars === 0 && r0.slice(1).every((e) => !visible(e)), '30b Race the clock (too slow: the rings vanish)'); }
}

const res = T.done();
finish?.({ name: 'v1_rules_recipes', status: res.fail ? 'FAIL' : 'PASS', summary: `${res.pass}/${res.pass + res.fail} recipe checks`, metrics: res, offenders: [], notes: [] });
