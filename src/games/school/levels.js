// W5a-SCHOOL Hero Camp (V3_WAVE5 3.1 Wing A): the camp yard hub and the eleven play lessons A1 to A11. Made only from palette parts,
// rules, signs and mode-kit HUD widgets, so "Edit a copy" shows a maker how a tutorial is built. Every prompt uses {action} tokens
// (signText): the same sign reads right in Keys + Mouse and in Two Hands. Each lesson has one idea; its finish is gated by doing it.
// Heights and gaps come from the hero's arcs (src/play/player/tuning.js derive): jump 2.6 m up / 5.6 m far, second hop 3.6 m, triple
// 5.0 m / 7.8 m, long jump 10.5 m far, backflip 4.3 m up, ledge grab reach 4.4 m.
import { LevelBuilder } from '../_shared/build.js';

const SKY = ['day', 'sunset', 'day', 'dusk', 'day', 'sunset', 'day', 'dusk', 'day', 'sunset', 'night'];
// LevelBuilder.block takes w / d as SCALE (a block part is 2 x 1 x 2 m); every size in this file is in metres, so halve them here
const blk = (L, type, x, z, top, w = 2, d = w, h = 1, o = {}) => L.block(type, x, z, top, w / 2, d / 2, h, o);
const counter = (L, v, target, label, icon = 'star', pos = [9, 1, -6]) => L.add('md_hud_counter', pos, { props: { var: v, target, label, icon, anchor: 'tr' } });
// a fence of blocks round the goal that a rule removes: the lesson's finish is earned
function fenceGoal(L, x, z, top = 1, name = 'Fence') {
  const g = [];
  g.push(blk(L, 'block', x, z - 2.5, top + 2, 6, 1, 2, { props: { color: '#ffcf4a' } }));
  g.push(blk(L, 'block', x - 3.5, z, top + 2, 1, 6, 2, { props: { color: '#ffcf4a' } }));
  g.push(blk(L, 'block', x + 3.5, z, top + 2, 1, 6, 2, { props: { color: '#ffcf4a' } }));
  g.push(blk(L, 'block', x, z + 2.5, top + 2, 6, 1, 2, { props: { color: '#ffcf4a' } }));
  L.group(name, g); L.add('goal_star', [x, top, z], { hidden: true, group: 'Prize' });
  return g;
}
const exitSign = (L, pos, yaw = 180) => L.sign('Stuck? Press {pause} and pick Back to the camp.', pos, { yaw });

// ------------------------------------------------------------------ hub: the camp yard, a door per lesson
export const LESSONS = [
  ['a1', 'Two Ways to Play'], ['a2', 'Hop, Skip, Triple'], ['a3', 'Long and High'], ['a4', 'Spin and Twirl'], ['a5', 'Dive, Roll, Pound'],
  ['a6', 'Walls and Ledges'], ['a7', 'In the Water'], ['a8', 'Keys and Gates'], ['a9', 'Tools of the Trade'], ['a10', 'Wheels and Wings'], ['a11', 'Graduation Run'],
];
export function hub() {
  const L = new LevelBuilder('Camp Yard', { sky: 'day' });
  L.add('ground_slab', [0, 0, 8], { scale: [5, 1, 4] });
  L.start([0, 1, -6]);
  L.sign('Welcome to Hero Camp! Each door is one lesson. Walk in to start.', [3, 1, -5], { yaw: 180 });
  L.sign('Move with {up} {left} {down} {right}, hop with {jump}.', [-3, 1, -5], { yaw: 180 });
  // two rows of doors, in lesson order, left to right
  LESSONS.forEach(([id, label], i) => {
    const row = i < 6 ? 0 : 1; const k = row ? i - 6 : i; const n = row ? 5 : 6;
    const x = (k - (n - 1) / 2) * 6.2; const z = row ? 18 : 6;
    L.door(id, [x, 1, z], { label: `${i + 1}. ${label}` });
  });
  L.add('tree', [-17, 1, 0]); L.add('tree', [17, 1, 0]); L.add('tree', [-17, 1, 20]); L.add('tree', [17, 1, 20]);
  L.note('Each Level Door leads to one lesson (Leads to = the lesson level). In a hub world the Game Board adds a door for every new level.', [0, 3, 6], { title: 'One door per lesson' });
  L.note('The lessons open in order (the world chains them), so a door shows a lock until the lesson before it is cleared.', [0, 3, 18], { title: 'In order' });
  return L.level();
}

// ------------------------------------------------------------------ A1: move and look
function a1() {
  const L = new LevelBuilder('Two Ways to Play', { sky: SKY[0] });
  L.add('ground_slab', [0, 0, 8], { scale: [3, 1, 4] });
  L.start([0, 1, -5]);
  L.sign('Move with {up} {left} {down} {right}. The camera follows you.', [2.5, 1, -4], { yaw: 180 });
  L.sign('Turn the view with {lookLeft} {lookRight}. Press {recentre} to snap it behind you.', [-2.5, 1, -4], { yaw: 180 });
  L.sign('Keys + Mouse: the mouse turns the view. Two Hands: one hand moves, the other looks. Switch any time: {pause}, then Controls.', [-8, 1, 1], { yaw: 90 });
  L.add('tree', [-3, 1, 9]); L.add('tree', [3, 1, 9]);
  const loop = [[-3, 6.4], [-5.6, 9], [-3, 11.6], [0, 9], [3, 6.4], [5.6, 9], [3, 11.6], [0, 13]];
  L.group('Eight', loop.map(([x, z], i) => L.add('coin', [x, 1.6, z], { pid: 'a1-loop-' + i })));
  L.sign('Run a figure of eight round the two trees: every coin counts.', [0, 1, 3], { yaw: 180 });
  // three things to look at (the seen trigger fires when a part first comes into view)
  L.group('Look', [L.add('lamp_post', [-11, 1, 22]), L.add('lamp_post', [11, 1, 22]), L.add('lamp_post', [11, 1, -7])]);
  counter(L, 'Loop', 8, 'Loop coins', 'coin');
  L.rule({ on: 'collectedAny', group: 'Eight' }, { do: 'addVar', var: 'Loop', value: 1 }, { name: 'Count a loop coin', once: false });
  L.rule({ on: 'seen', group: 'Look' }, { do: 'addVar', var: 'Looked', value: 1 }, { name: 'Spot a lamp', once: false });
  L.rule({ on: 'collectedAll', group: 'Eight' }, [{ do: 'vanish', group: 'Fence' }, { do: 'appear', group: 'Prize' }], { name: 'Open the fence' });
  L.vars({ Loop: 0, Looked: 0 });
  fenceGoal(L, 0, 20);
  L.note('The HUD Counter shows the var Loop; rule "Count a loop coin" adds 1 for every coin of the group Eight.', [9, 2.5, -6], { title: 'A checklist on the HUD' });
  L.note('Rule "Open the fence": when all of Eight are collected, the group Fence vanishes and the star is free.', [0, 3.5, 17], { title: 'Earned finish' });
  L.note('The signs use {action} tokens, so each player sees their own keys or buttons.', [0, 2.5, -4], { title: 'One sign, both modes' });
  return L.level();
}

// ------------------------------------------------------------------ A2: jump, second hop, triple jump
function a2() {
  const L = new LevelBuilder('Hop, Skip, Triple', { sky: SKY[1] });
  L.add('ground_slab', [0, 0, 14], { scale: [2.5, 1, 5] });
  L.start([0, 1, -4]);
  L.sign('Press {jump} to hop. Hold it longer to hop higher.', [3, 1, -3], { yaw: 180 });
  blk(L, 'grass_block', -6, 2, 2, 3, 2);
  blk(L, 'grass_block', -6, 6, 3.4, 3, 2, 2.4);
  L.sign('Jump again just as you land: the second hop goes higher. Try the tall step.', [-3.5, 1, 1], { yaw: 180 });
  L.sign('Run and hop three times in a row, each right as you land: the triple jump! Do it twice.', [3, 1, 3], { yaw: 180 });
  counter(L, 'Triples', 2, 'Triple jumps', 'star');
  L.rule({ on: 'moveUsed', value: 'tripleJump' }, { do: 'addVar', var: 'Triples', value: 1 }, { name: 'Count a triple jump', once: false });
  L.rule({ on: 'varCompare', var: 'Triples', op: '>=', value: 2 }, { do: 'appear', group: 'Steps' }, { name: 'Show the steps' });
  L.vars({ Triples: 0 });
  blk(L, 'grass_block', 0, 32, 8, 6, 4, 7);
  L.group('Steps', [1, 2, 3, 4, 5, 6].map((k) => blk(L, 'block', 0, 21.4 + k * 1.4, 1 + k, 4, 1.4, k, { hidden: true, props: { color: '#ffcf4a' } })));
  L.goal([0, 8, 32]);
  L.star('a2-star-step', 'Tall Step Star', [-6, 3.4, 6]);
  L.note('Rule "Count a triple jump" listens for the move tripleJump (trigger "the hero uses MOVE") and adds 1 to Triples.', [9, 2.5, -6], { title: 'Moves as triggers' });
  L.note('The steps are hidden blocks in the group Steps; "Show the steps" makes them appear at two triple jumps.', [0, 4, 26], { title: 'Hidden steps' });
  L.note('The tall step rises 2.4 m. A full hop lifts your feet 2.6 m, so take off near the edge.', [-6, 4.5, 6], { title: 'Sized by the jump' });
  return L.level();
}

// ------------------------------------------------------------------ A3: long jump, backflip, side flip
function a3() {
  const L = new LevelBuilder('Long and High', { sky: SKY[2], killY: -12 });
  blk(L, 'grass_block', 0, 0, 1, 8, 14, 2);
  L.start([0, 1, -5]);
  L.sign('Run, hold {crouch}, then press {jump}: a long jump. The gap is 7 m.', [3, 1, 2], { yaw: 180 });
  blk(L, 'grass_block', 0, 20, 1, 8, 12, 2);
  L.checkpoint([2.5, 1, 16]);
  blk(L, 'grass_block', 0, 28, 5, 8, 4, 6);
  L.sign('Stand still, hold {crouch} and press {jump}: a backflip, straight up. Grab the ledge!', [3, 1, 22], { yaw: 180 });
  L.sign('Run one way, turn back hard and press {jump}: a side flip.', [-3, 1, 22], { yaw: 180 });
  L.goal([0, 5, 28.5]);
  L.star('a3-star-far', 'Far Star', [0, 2.2, 10.5]);
  L.note('The gap is 7 m: a jump reaches 5.6 m, a long jump 10.5 m. The landing block starts at z 14.', [0, 3, 10.5], { title: 'Gap sized for the long jump' });
  L.note('The wall rises 4 m: a backflip (4.3 m) or a ledge grab gets you up; a plain jump does not.', [0, 6.5, 26], { title: 'A wall for the backflip' });
  L.note('The checkpoint after the gap keeps retries short.', [2.5, 3, 16], { title: 'Checkpoint' });
  return L.level();
}

// ------------------------------------------------------------------ A4: spin and twirl
function a4() {
  const L = new LevelBuilder('Spin and Twirl', { sky: SKY[3], killY: -12 });
  L.add('ground_slab', [0, 0, 2], { scale: [2.5, 1, 2.5] });
  L.start([0, 1, -5]);
  L.sign('Press {attack} to spin. Spin into the three wind-up bots!', [3, 1, -4], { yaw: 180 });
  L.group('Bots', [L.add('enemy_walker', [-4, 1, 5], { props: { patrol: 2, speed: 1.2, chase: false } }), L.add('enemy_walker', [0, 1, 7], { props: { patrol: 2, speed: 1.2, chase: false } }), L.add('enemy_walker', [4, 1, 5], { props: { patrol: 2, speed: 1.2, chase: false } })]);
  counter(L, 'Bots', 3, 'Bots beaten', 'skull');
  [1, 2, 3].forEach((n) => L.rule({ on: 'defeatedN', n, group: 'Bots' }, { do: 'setVar', var: 'Bots', value: n }, { name: 'Count bots: ' + n }));
  L.rule({ on: 'defeatedAll', group: 'Bots' }, { do: 'appear', group: 'Bridge' }, { name: 'Lower the plank' });
  L.vars({ Bots: 0 });
  L.sign('Jump first, then press {attack} for an air spin. It gives you one extra lift.', [-3, 1, 1], { yaw: 180 });
  L.group('Bridge', [blk(L, 'block', 0, 13, 1, 2, 2, 1, { hidden: true })]);
  L.sign('Twirl! Press {attack} on the ground, then {jump} while spinning. Keep holding {jump} to float down.', [3, 1, 10], { yaw: 180 });
  L.add('ground_slab', [0, 0, 24], { scale: [2, 1, 1.5] });
  L.goal([0, 1, 25]);
  L.note('Rule "Lower the plank": defeating all of Bots makes the hidden stepping block in the middle of the gap appear.', [0, 3, 13], { title: 'Bots open the way' });
  L.note('The plank extends the runway by two metres. Spin on the ground and jump during the spin to practise floating across.', [0, 3, 18], { title: 'A longer runway' });
  return L.level();
}

// ------------------------------------------------------------------ A5: dive, roll, ground pound
function a5() {
  const L = new LevelBuilder('Dive, Roll, Pound', { sky: SKY[4] });
  L.add('ground_slab', [0, 0, 8], { scale: [3, 1, 4.5] });
  L.start([0, 1, -5]);
  L.sign('Jump, then press {crouch} in the air: a ground pound! Pound the three switches.', [3, 1, -4], { yaw: 180 });
  L.group('Posts', ['p1', 'p2', 'p3'].map((ch, i) => L.add('switch', [-6 + i * 6, 1, 4], { props: { channel: ch, mode: 'once', trigger: 'pound' } })));
  counter(L, 'Pounds', 3, 'Switches', 'bolt');
  ['p1', 'p2', 'p3'].forEach((ch) => L.rule({ on: 'channelOn', channel: ch }, { do: 'addVar', var: 'Pounds', value: 1 }, { name: 'Count switch ' + ch }));
  L.rule({ on: 'varCompare', var: 'Pounds', op: '>=', value: 3 }, [{ do: 'vanish', group: 'Fence' }, { do: 'appear', group: 'Prize' }], { name: 'Open the fence' });
  L.vars({ Pounds: 0 });
  L.sign('Press {action} in the air to dive forward. Hold {crouch} and press {action} to roll.', [-3, 1, 9], { yaw: 180 });
  // the roll tunnel: a low roof you dive or roll under for the coins
  blk(L, 'block', -8, 14, 2.6, 3, 6, 0.6, { props: { color: '#a0d8ff' } });
  L.group('Tunnel', [0, 1, 2].map((i) => L.add('coin', [-8, 1.5, 12 + i * 2])));
  fenceGoal(L, 4, 20);
  L.note('Set Trigger to pound and Mode to once. Each switch counts once. Three ground pounds open the fence and reveal the star.', [0, 3, 4], { title: 'Three switches, one counter' });
  L.note('The tunnel roof is a 0.6 m slab on nothing: purely a place to practise rolling under.', [-8, 4, 14], { title: 'Roll tunnel' });
  return L.level();
}

// ------------------------------------------------------------------ A6: ladders, nets, poles, wall kicks
function a6() {
  const L = new LevelBuilder('Walls and Ledges', { sky: SKY[5], killY: -12 });
  L.add('ground_slab', [0, 0, 4], { scale: [3, 1, 3.5] });
  L.start([0, 1, -6]);
  // the practice tower: three tiers, three ways up
  blk(L, 'block', 0, 10, 5, 10, 6, 4, { props: { color: '#c9b48a' } });
  L.add('ladder', [0, 1, 6.9], { yaw: 0, props: { length: 4 } });
  L.sign('Walk into the ladder and hold {up} to climb.', [3, 1, 4], { yaw: 180 });
  blk(L, 'block', 0, 12.5, 9, 6, 3, 4, { props: { color: '#b39a6e' } });
  L.add('climb_net', [0, 5, 10.9], { props: { width: 3, height: 4 } });
  L.sign('Nets climb every way. Press {jump} to leap off.', [3, 5, 8], { yaw: 180 });
  blk(L, 'block', 0, 15, 13, 6, 2, 4, { props: { color: '#9a805a' } });
  L.add('ladder', [0, 9, 13.9], { props: { length: 4 } });
  L.add('climb_pole', [7, 1, 3], { props: { height: 5 } });
  L.add('coin', [7, 7.4, 3]);
  L.sign('On the pole, use {left} and {right} to turn. Climb with {up}, then press {jump} at the top!', [5, 1, 0], { yaw: 180 });
  L.goal([0, 13, 15]);
  // the wall-kick shaft beside the tower (optional star)
  blk(L, 'block', -9, 8, 9, 1, 6, 8, { props: { color: '#e4e9f2' } });
  blk(L, 'block', -12.5, 8, 9, 1, 6, 8, { props: { color: '#e4e9f2' } });
  L.add('big_coin', [-10.75, 9.6, 8]);
  L.sign('Jump at a wall and press {jump} again as you touch it: a wall kick. Zig-zag up the shaft to the big coin!', [-8, 1, 3], { yaw: 180 });
  L.note('Ladder, Net and Pole are climb parts: the hero grabs them by walking in. Their size props set the height.', [3, 6, 8], { title: 'Climb parts' });
  L.note('The shaft walls are 2.5 m apart: close enough to kick from one to the other.', [-10.75, 10, 8], { title: 'Wall-kick shaft' });
  return L.level();
}

// ------------------------------------------------------------------ A7: swimming
function a7() {
  const L = new LevelBuilder('In the Water', { sky: SKY[6] });
  L.add('ground_slab', [0, 0, -6], { scale: [3, 1, 1] });
  L.start([0, 1, -7]);
  L.add('water_round', [0, -2, 8], { scale: [5, 3, 4] });
  L.add('ground_slab', [0, -3, 8], { scale: [3, 1, 3] });
  L.sign('Swim with {up} {left} {down} {right}. Press {jump} to rise, {crouch} to dive. {attack} under water: a swim dash.', [3, 1, -4], { yaw: 180 });
  L.group('Shells', [L.add('gem', [-5, 0.3, 6], { pid: 'a7-shell-a' }), L.add('gem', [5, 0.3, 10], { pid: 'a7-shell-b' }), L.add('gem', [0, 0.3, 13], { pid: 'a7-shell-c' })]);
  L.add('current', [-6, -1, 12], { yaw: 90, props: { speed: 3 } });
  counter(L, 'Shells', 3, 'Shells', 'gem');
  L.rule({ on: 'collectedAny', group: 'Shells' }, { do: 'addVar', var: 'Shells', value: 1 }, { name: 'Count a shell', once: false });
  L.rule({ on: 'collectedAll', group: 'Shells' }, [{ do: 'vanish', group: 'Fence' }, { do: 'appear', group: 'Prize' }], { name: 'Open the fence' });
  L.vars({ Shells: 0 });
  L.add('ground_slab', [0, 0, 22], { scale: [3, 1, 1.5] });
  fenceGoal(L, 0, 24);
  L.note('A Round Pool scaled wide and deep, with a floor slab under it: deep enough to dive, shallow enough to see.', [0, 1, 8], { title: 'The pool' });
  L.note('The Current pushes swimmers along its arrow: here it carries you towards the last shell.', [-6, 1, 12], { title: 'Current' });
  return L.level();
}

// ------------------------------------------------------------------ A8: keys and gates
function a8() {
  const L = new LevelBuilder('Keys and Gates', { sky: SKY[7] });
  L.add('ground_slab', [0, 0, 12], { scale: [2, 1, 5] });
  L.start([0, 1, -6]);
  L.sign('Walk into a key to pick it up. Each key here opens the gate of its colour.', [3, 1, -5], { yaw: 180 });
  L.group('Key A', [L.add('key', [-4, 1.2, 0], { pid: 'a8-key-a' })]);
  blk(L, 'block', -5, 6, 7, 7, 1, 6); blk(L, 'block', 5, 6, 7, 7, 1, 6);
  L.group('Gate A', [blk(L, 'block', 0, 6, 7, 3, 1, 6, { props: { color: '#ffcf4a' } })]);
  L.group('Key B', [L.add('key', [4, 1.2, 12], { pid: 'a8-key-b' })]);
  blk(L, 'block', -5, 18, 7, 7, 1, 6); blk(L, 'block', 5, 18, 7, 7, 1, 6);
  L.group('Gate B', [blk(L, 'block', 0, 18, 7, 3, 1, 6, { props: { color: '#4fb4ff' } })]);
  L.rule({ on: 'collectedAny', group: 'Key A' }, { do: 'vanish', group: 'Gate A' }, { name: 'Key A opens gate A' });
  L.rule({ on: 'collectedAny', group: 'Key B' }, { do: 'vanish', group: 'Gate B' }, { name: 'Key B opens gate B' });
  counter(L, 'Keys', 2, 'Keys', 'key');
  L.rule({ on: 'collectedAny', group: 'Key A' }, { do: 'addVar', var: 'Keys', value: 1 }, { name: 'Count key A' });
  L.rule({ on: 'collectedAny', group: 'Key B' }, { do: 'addVar', var: 'Keys', value: 1 }, { name: 'Count key B' });
  L.vars({ Keys: 0 });
  L.goal([0, 1, 26]);
  L.sign('The second key waits behind the first gate.', [3, 1, 8], { yaw: 180 });
  L.note('Each key is alone in its group (Key A, Key B); rule "Key A opens gate A" vanishes the gate group when it is collected.', [0, 4.5, 6], { title: 'Key and gate rules' });
  L.note('The second key sits behind the first gate, so the order teaches itself.', [4, 3, 12], { title: 'Order by layout' });
  return L.level();
}

// ------------------------------------------------------------------ A9: weapon and targets
function a9() {
  const L = new LevelBuilder('Tools of the Trade', { sky: SKY[8] });
  L.add('ground_slab', [0, 0, 8], { scale: [3, 1, 4.5] });
  L.start([0, 1, -6]);
  L.add('cb_gear_case', [0, 1, -1], { props: { weapon: 'realm_scimitar' } });
  L.sign('Walk into the case to take the weapon. {attack} swings it; {aim} lines up a shot; {swap} changes what you hold.', [3, 1, -3], { yaw: 180 });
  L.group('Targets', [L.add('enemy_walker', [-5, 1, 10], { props: { patrol: 0, chase: false } }), L.add('enemy_walker', [0, 1, 12], { props: { patrol: 0, chase: false } }), L.add('enemy_walker', [5, 1, 10], { props: { patrol: 0, chase: false } })]);
  counter(L, 'Targets', 3, 'Targets', 'skull');
  [1, 2, 3].forEach((n) => L.rule({ on: 'defeatedN', n, group: 'Targets' }, { do: 'setVar', var: 'Targets', value: n }, { name: 'Count targets: ' + n }));
  L.rule({ on: 'defeatedAll', group: 'Targets' }, [{ do: 'vanish', group: 'Fence' }, { do: 'appear', group: 'Prize' }], { name: 'Open the fence' });
  L.vars({ Targets: 0 });
  L.add('suit_wardrobe', [-8, 1, 2], { yaw: 90 });
  L.sign('The wardrobe holds power suits: press {action} to put one on, again for the next.', [-6, 1, 0], { yaw: 120 });
  fenceGoal(L, 0, 22);
  L.note('A Gear Display Case gives one weapon on touch: the case’s Weapon prop picks which.', [0, 3.5, -1], { title: 'Weapon case' });
  L.note('The targets stand still (Patrol 0, no chase): a range, not a fight.', [0, 3, 12], { title: 'Target range' });
  return L.level();
}

// ------------------------------------------------------------------ A10: rides
function a10() {
  const L = new LevelBuilder('Wheels and Wings', { sky: SKY[9] });
  L.add('ground_slab', [0, 0, 8], { scale: [4, 1, 4.5] });
  L.start([0, 1, -5]);
  L.add('kart', [-6, 1, 0], { yaw: 0 });
  L.sign('Press {action} by the kart to hop in, {action} again to hop out. Drive it round the tree!', [-3, 1, -3], { yaw: 180 });
  L.add('tree', [-6, 1, 12]);
  L.add('water_round', [10, 0.05, 10], { scale: [2.5, 1, 3] });
  L.add('boat', [10, 1.2, 6]);
  L.sign('The boat only goes on water. Walk in with {action} and putter to the far side.', [6, 1, 2], { yaw: 180 });
  blk(L, 'grass_block', -9, 22, 5, 6, 6, 4);
  L.add('ramp', [-9, 1, 17], { yaw: 0, scale: [3, 2, 2] });
  L.add('hang_glider', [-9, 5, 22]);
  L.sign('Grab the glider with {action}, run off the edge and glide down.', [-6, 5, 21], { yaw: 180 });
  blk(L, 'grass_block', -5, 32, 1, 14, 12, 2);
  L.add('coin', [-9, 3, 30]); L.add('coin', [-6, 2.5, 33]);
  L.goal([0, 1, 24]);
  L.note('Vehicles are plain parts: Go-Kart, Motorboat, Hang Glider. {action} gets in or out; each one shows its own controls.', [0, 3, 0], { title: 'Rides' });
  L.note('The glider hill is 4 m high; follow the coins down to the landing lawn, then walk back to the star.', [-9, 7, 24], { title: 'Glide coins' });
  return L.level();
}

// ------------------------------------------------------------------ A11: graduation run (no prompts; medal times in the level card)
function a11() {
  const L = new LevelBuilder('Graduation Run', { sky: SKY[10], killY: -12 });
  blk(L, 'grass_block', 0, 0, 1, 8, 14, 2);
  L.start([0, 1, -5]);
  L.sign('Everything you learnt, one run. Beat the clock!', [3, 1, -4], { yaw: 180 });
  L.add('md_hud_timer', [9, 1, -6], { props: { anchor: 'tc' } });
  // 1 long jump gap
  blk(L, 'grass_block', 0, 18, 1, 8, 8, 2);
  L.checkpoint([2.5, 1, 16]);
  // 2 second-hop step
  blk(L, 'grass_block', 0, 24, 3.4, 8, 4, 4.4);
  // 3 ladder up to the high deck
  blk(L, 'grass_block', 0, 30, 8, 8, 8, 9);
  L.add('ladder', [0, 3.4, 25.9], { props: { length: 4.6 } });
  L.checkpoint([2.5, 8, 28]);
  // 4 switch that drops the last wall
  L.add('switch', [0, 8, 31], { props: { channel: 'grad', mode: 'once' } });
  L.group('Wall', [blk(L, 'block', 0, 33.5, 11, 8, 1, 3, { props: { color: '#ffcf4a' } })]);
  L.rule({ on: 'channelOn', channel: 'grad' }, [{ do: 'vanish', group: 'Wall' }, { do: 'appear', group: 'Prize' }], { name: 'Drop the wall' });
  L.add('goal_star', [0, 8, 33], { hidden: true, group: 'Prize' });
  L.note('No prompts on purpose: the course repeats moves in the order the camp taught them.', [0, 3, 0], { title: 'A test, not a lesson' });
  L.note('Medal times are on the level (bronze, silver, gold): the clear card shows which one you got.', [0, 10, 30], { title: 'Medals' });
  return L.level();
}

export const BUILD = { a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11 };
export const MEDALS = { a11: { gold: 14, silver: 20, bronze: 30 } };
