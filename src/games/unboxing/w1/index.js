import { LevelBuilder } from '../../_shared/build.js';

function stage(name, sky = 'day', settings = {}) {
  return new LevelBuilder(name, { sky, killY: -9, ...settings });
}
function lawn(b, x, z, w, d, top = 1, h = 1) {
  b.add('ground_slab', [x, top - h, z], { scale: [w / 8, h, d / 8] });
}
function hint(b, pos, text) { b.sign(text, pos, { yaw: 180 }); }
function button(b, id, pos) { b.add('meadow_medal', pos, { pid: id, props: { $kind: 'w1buttons' } }); }
function resident(b, id, pos, who, say) {
  b.dialogue(id, { nodes: [{ id: 'hello', who, say }] });
  b.npc('npc_' + id, pos, id, { yaw: 180, group: id });
}
function reveal(b, when, group, text, name) {
  b.rule(when, [{ do: 'appear', group }, { do: 'toast', text }], { name, once: true });
}

function common() {
  const b = stage('Clover Common');
  lawn(b, 0, 0, 52, 48);
  b.start([0, 1, -9]);
  b.door('attic', [0, 1, -20], { label: 'Attic Landing', entrance: 'from-w1-hub' });
  const doors = [
    ['c1', 0, 12, 180], ['c2', -10, 11, 150], ['c3', -16, 3, 100], ['c4', -15, -7, 65],
    ['c5', 10, 11, 210], ['boss', 16, 3, 260], ['secret', 15, -7, 295],
  ];
  for (const [suffix, x, z, yaw] of doors) {
    const id = 'w1-' + suffix;
    b.door(id, [x, 1, z], { yaw, color: suffix === 'secret' ? 0x9955e5 : suffix === 'boss' ? 0xeb5241 : 0x50b885 });
    b.entrance('from-' + id, [x * 0.7, 1, z * 0.7], { yaw });
    for (const s of [-1, 1]) b.add('meadow_topiary', [x + s * 3 * Math.cos(yaw * Math.PI / 180), 1, z - s * 3 * Math.sin(yaw * Math.PI / 180)]);
  }
  b.add('champ_podium', [0, 1, 0], { yaw: 180 });
  b.add('champ_trophy', [0, 2.6, 0]);
  hint(b, [3, 1, -6], 'Three stars from Sunny Side Up earn you a match with the Mascot. Find all 15 gold flower buttons for the Marathon!');
  resident(b, 'champ_marshal', [6, 1, -2], 'Marshal Tibbet', 'A key for beating the Mascot. The rules say you can use its own serve. I checked twice.');
  resident(b, 'meadow_miller', [4, 1, 7], 'Oswin', 'I lost a star while grinding flour. One of the sails took it right up over my head!');
  resident(b, 'meadow_beekeeper', [9, 1, 4], 'Honora', 'The Queen gets tired after her third trick. Give her a tap when she sees stars.');
  resident(b, 'champ_bench', [-9, 1, -5], 'Bench', 'I run the sprint for the view. My best time is three days.');
  resident(b, 'champ_juno', [-18, 1, -18], 'Juno', 'Run through all eight track coins. Start at the arch!');
  resident(b, 'meadow_mole', [-6, 1, 4], 'Grubb', 'A bird stole my three petals! Look behind the doors. I’ll wait here.');
  for (const x of [-8, 0, 8]) {
    b.add('meadow_apple_tree', [x, 1, 20]);
    b.add('meadow_petal', [x, 1, 17], { group: 'lost-petals' });
  }
  b.star('w1-hub-petals', 'A gift from Grubb', [-4, 1, 4], { hidden: true, group: 'thanks' });
  reveal(b, { on: 'collectedAll', group: 'lost-petals' }, 'thanks', 'Grubb has a thank-you gift!', 'Return the petals');
  b.add('meadow_gate_arch', [-21, 1, -14]);
  b.row('coin', [-21, 1.5, -11], [-21, 1.5, 10], 8, { group: 'track' });
  b.add('champ_finish_arch', [-21, 1, 14]);
  b.star('w1-hub-sprint', 'Full lap', [-21, 1, 17], { hidden: true, group: 'prize' });
  reveal(b, { on: 'collectedAll', group: 'track' }, 'prize', 'A perfect line!', 'Practice run');
  b.note('Each run has its own group. The track coins reveal a star behind the finish.', [-21, 2, -14]);
  b.note('Add a fourth petal to the lost-petals group and the same rule now needs four.', [-6, 2, 4]);
  return b.level();
}


function hill() {
  const b = stage('Wobble Hill');
  lawn(b, 0, 18, 48, 52);
  b.start([0, 1, -3]);
  hint(b, [3, 1, 0], 'Dot: Eight pink petals make a flower. I bet something blooms here!');
  for (const s of [-1, 1]) {
    b.add('meadow_giant_daisy', [s * 6, 1, -2]);
    b.add('meadow_apple_tree', [s * 18, 1, 6]);
    b.add('meadow_picket_fence', [s * 9, 1, 4]);
    b.add('meadow_topiary', [s * 5, 8.5, 35]);
  }
  for (let i = 0; i < 5; i++) {
    const top = 2.5 + i * 1.5, z = 10 + i * 5;
    lawn(b, 0, z, 14, 5, top, top - 1);
    b.add('flowers', [i % 2 ? -5 : 5, top, z]);
    b.add('coin', [0, top + 0.6, z]);
  }
  lawn(b, 0, 37, 14, 9, 8.5, 7.5);
  b.add('meadow_hay_cart', [-4, 8.5, 39]);
  b.add('meadow_stump_table', [3, 8.5, 38]);
  b.goal([0, 8.5, 37]);
  b.add('meadow_cw_leafcutters', [-5, 4, 15], { yaw: 90, props: { shape: 'line', length: 9, speed: 1.5 } });
  b.add('meadow_cw_snoozecap', [3, 7, 25]);
  b.add('meadow_burrow_hole', [-14, 1, 10], { props: { pair: 'picnic' } });
  b.add('meadow_burrow_hole', [-5, 8.5, 31], { props: { pair: 'picnic' } });
  hint(b, [-11, 1, 9], 'Crouch on the mound. Grubb dug a shortcut to the picnic.');
  b.add('meadow_beanstalk_seed', [9, 1, 31], { props: { trigger: 'start', height: 9, leafEvery: 2 } });
  b.add('meadow_windmill_wheel', [15, 1, 17], { props: { rpm: 4, windLinked: false } });
  b.star('w1-c1-mill', 'On the highest sail', [15, 12.5, 17.9]);
  b.add('meadow_barn', [-16, 1, 29]);
  b.add('meadow_hay_bale', [-12, 1, 20]);
  b.add('meadow_garden_sprinkler', [15, 1, 36]);
  for (const [x, z] of [[-8, 1], [-17, 9], [-10, 21], [-16, 38], [10, 37], [14, 26], [19, 13], [8, 1]])
    b.add('meadow_petal', [x, 1, z], { group: 'petals' });
  b.star('w1-c1-bloom', 'Eight petals', [0, 1, 4], { hidden: true, group: 'bloom' });
  reveal(b, { on: 'collectedAll', group: 'petals' }, 'bloom', 'A star bloomed by the entrance!', 'Eight petals bloom');
  button(b, 'w1-c1-button-gate', [-5, 1, 4]);
  button(b, 'w1-c1-button-barn', [-21.5, 1, 31]);
  button(b, 'w1-c1-button-picnic', [3, 9.7, 38]);
  b.note('The terraces need only a standing jump. The burrow bypasses the guards and the stalk brings explorers up from the far side.', [0, 3, 10]);
  b.note('Each extra metre of sail radius raises the top gondola by two metres. Move the star to match.', [15, 12, 18]);
  return b.level();
}

function hedge() {
  const b = stage('Hurdle Hedge Dash', 'sunset');
  lawn(b, 0, 16, 14, 44);
  lawn(b, 0, 54, 12, 28);
  lawn(b, 0, 81, 16, 22);
  b.start([0, 1, -2]);
  hint(b, [3, 1, 1], 'Dot: Reach the far arch without getting hurt. Watch those prickles roll!');
  b.add('champ_starting_gate', [0, 1, 5]);
  for (const s of [-1, 1]) for (const z of [10, 14, 18, 22, 26, 30, 34, 46, 50, 54, 58, 62, 74, 78, 82]) {
    if (s === 1 && z === 26) continue;
    b.add('meadow_hedge_wall', [s * 4.5, 1, z], { yaw: 90 });
  }
  for (const z of [11, 19, 27, 48, 60, 76, 82]) {
    b.row('champ_hurdle', [-2, 1, z], [2, 1, z], 3);
    b.coinArc(0, z - 2, 1, 0, z + 2, 1);
  }
  for (const [i, z] of [32, 53, 57, 79].entries()) b.add('meadow_cw_hedgeroll', [-3.4, 1, z], { yaw: 90, props: { speed: 3.4, length: 6.8, dwell: 0.25, phase: i * 0.25 } });
  lawn(b, 12, 26, 10, 16);
  b.add('champ_half_pipe', [12, 1, 26]);
  b.star('w1-c2-pipe', 'Behind the hedge', [12, 4.12, 32.5]);
  b.checkpoint([0, 1, 43]);
  b.add('meadow_windup_key', [2.8, 1, 50]);
  b.add('champ_finish_arch', [0, 1, 85]);
  b.star('w1-c2-clean', 'No scratches', [3, 1, 87], { group: 'clean' });
  b.rule({ on: 'heroHurt' }, { do: 'vanish', group: 'clean' }, { name: 'Lose the perfect run', once: true });
  b.goal([0, 1, 90]);
  button(b, 'w1-c2-button-hedge', [-5.8, 1, 12]);
  button(b, 'w1-c2-button-pipe', [12, 4.12, 19.5]);
  button(b, 'w1-c2-button-last', [4, 1, 71]);
  b.note('The rollers use the same speed but different phases. Change the phase to shift the moment a lane is safe.', [0, 3, 53]);
  b.note('The open hedge leads to the pipe. Leave a wide gap so a player sprinting past can see the reward.', [4, 2, 26]);
  return b.level();
}

function canal() {
  const b = stage('Kickabout Canal');
  lawn(b, 0, 5, 30, 22);
  b.start([0, 1, -3]);
  b.add('champ_pitch', [0, 1, 6]);
  b.add('champ_soccer_goal', [-9, 1, 6], { yaw: 90, props: { channel: 'A' } });
  b.add('champ_soccer_ball', [0, 1.4, 6]);
  b.add('champ_kickball', [4, 1.4, 9]);
  b.add('champ_ball_dispenser', [10, 1, 6], { yaw: -90 });
  b.add('champ_bleachers', [10, 1, 13]);
  b.add('champ_confetti_cannon', [-12, 1, 9], { props: { channel: 'A' } });
  hint(b, [4, 1, -2], 'Dot: Kick a ball into the net for a bonus. Pick another ball up with {action} if you need a second chance.');
  b.star('w1-c3-net', 'Nothing but net', [-6, 1, 13], { group: 'score', hidden: true });
  reveal(b, { on: 'channelOn', channel: 'A' }, 'score', 'A star for the striker!', 'Award the goal');
  b.checkpoint([0, 1, 14]);
  lawn(b, 0, 35, 24, 38, -2);
  b.add('water', [0, -2, 35], { scale: [6, 2.2, 9.5] });
  for (const s of [-1, 1]) {
    b.add('meadow_reed_clump', [s * 10, 0, 21]);
    b.add('meadow_reed_clump', [s * 9, 0, 47]);
  }
  for (const [i, z] of [20, 25, 30, 35, 40, 45, 50].entries()) {
    const y = [2, 3, 4, 4, 4, 3, 2][i];
    b.add('block', [0, y - 0.6, z], { scale: [2.5, 0.6, 2], props: { color: i % 2 ? '#df884b' : '#fabe54' } });
    b.add('coin', [0, y + 0.6, z]);
    b.add('meadow_lily_pad', [i === 3 ? 3.5 : 6, 0.2, z], { scale: [1.4, 1, 1.4] });
  }
  b.add('meadow_lily_pad', [0, 0.2, 35]);
  b.star('w1-c3-low', 'Under the crossing', [0, 0.5, 35]);
  lawn(b, 0, 65, 26, 22);
  b.add('champ_foosball_rod', [0, 1, 61]);
  b.add('champ_soccer_ball', [0, 1, 57]);
  b.add('champ_goalie_glove', [3, 1, 67]);
  b.add('champ_finish_arch', [0, 1, 70]);
  b.goal([0, 1, 73]);
  button(b, 'w1-c3-button-net', [-12.5, 1, 6]);
  button(b, 'w1-c3-button-lily', [6, 0.5, 45]);
  button(b, 'w1-c3-button-stand', [10, 1, 15.5]);
  b.note('The net pulses A. A one-shot rule turns that short pulse into a permanent reveal for the current run.', [-9, 2, 6]);
  b.note('A thin bridge leaves enough space for the lower lily pad and its star. Change the water height and test the clearance again.', [0, 2, 35]);
  return b.level();
}


function sprint() {
  const course = 'Sunny Side Sprint';
  const b = stage(course);
  lawn(b, 0, 7, 14, 26);
  b.start([0, 1, -3]);
  b.add('ch_start_gate', [0, 1, 2], { props: { course, width: 10, gold: 20, silver: 30, bronze: 45, countdown: false } });
  b.add('ch_record_board', [-5, 1, -2], { props: { course } });
  hint(b, [4, 1, -2], 'Dot: The middle route saves time. Reach the second star within 20 seconds of entering the level!');
  for (const z of [9, 15]) b.add('champ_sprint_strip', [0, 1, z]);
  for (let i = 0; i < 5; i++) {
    const x = i % 2 ? 1 : -1, z = 24 + i * 6;
    lawn(b, x, z, 5, 4);
    b.add('coin', [x, 1.6, z]);
  }
  lawn(b, -10, 36, 6, 32);
  lawn(b, -10, 17, 6, 6);
  b.add('champ_tyre_run', [-10, 1, 30]);
  b.add('champ_hurdle_hopper', [-11, 1, 44]);
  b.star('w1-c4-scenic', 'The scenic route', [-11, 1, 36]);
  lawn(b, -3, 61, 20, 18);
  b.add('champ_treadmill', [3, 1, 60]);
  b.add('champ_hurdle', [0, 1, 65]);
  lawn(b, 0, 87, 12, 34);
  b.add('champ_sprint_strip', [0, 1, 76]);
  for (const x of [-4, 4]) for (const z of [74, 80, 86, 92]) b.add('champ_training_cone', [x, 1, z]);
  b.add('champ_hurdle', [1, 1, 83]);
  b.add('champ_hurdle', [-1, 1, 88]);
  b.star('w1-c4-fast', 'Beat the buzzer', [0, 1, 92], { group: 'fast' });
  b.rule({ on: 'timer', value: 20 }, { do: 'vanish', group: 'fast' }, { name: 'Twenty second sprint' });
  b.add('ch_goal_gate', [0, 1, 98], { props: { course, width: 10 } });
  button(b, 'w1-c4-button-board', [-5, 1, -4.5]);
  button(b, 'w1-c4-button-island', [1, 1, 36]);
  button(b, 'w1-c4-button-belt', [5, 1, 65]);
  b.note('Both gates share a course name. Set medal times on the start gate and copy them to the level card.', [0, 2, 2]);
  b.note('The outside track is continuous. The shorter path has small gaps, a button and a head start on the timed star.', [0, 2, 36]);
  return b.level();
}

function bout(b, type, y, z, hp) {
  b.add(type, [0, y, z], { yaw: 180, props: { hp, channel: 'B', dropStar: false, arena: 10 } });
  b.add('goal_star', [0, y, z + 8], { group: 'award', hidden: true });
  reveal(b, { on: 'channelOn', channel: 'B' }, 'award', 'Claim the star behind the arena!', 'A victory opens the podium');
  for (const s of [-1, 1]) {
    b.add('heart', [s * 9, y, z - 4]);
    b.add('meadow_giant_daisy', [s * 10, y, z + 8]);
    b.add('champ_bleachers', [s * 6, y, z + 10], { yaw: 180 });
  }
  b.note('The boss sends B on defeat. Disable its automatic drop and use that signal to reveal the finish on solid ground.', [0, y + 2, z]);
}

function stadium() {
  const b = stage('Beanstalk Stadium', 'sunset', { startGear: ['champ_baseball_bat'] });
  b.start([0, 1, -5]);
  lawn(b, 0, 1, 20, 16);
  b.add('meadow_beanstalk_seed', [0, 1, 6], { props: { trigger: 'start', height: 13, leafEvery: 2 } });
  b.add('meadow_bellflower_spring', [-6, 1, 4]);
  hint(b, [3, 1, 0], 'Dot: Climb the beanstalk or hop up the floating pitches. The Queen is waiting at the top!');
  button(b, 'w1-c5-button-flower', [-6, 7, 4]);
  const steps = [[6, 7], [9, 11], [9, 16], [5, 18], [0, 18], [-5, 16], [-5, 11], [-1, 11]];
  for (const [i, [x, z]] of steps.entries()) {
    const y = 2.5 + i * 1.5;
    b.add('champ_turf_slab', [x, y - 0.5, z]);
    b.add('coin', [x, y + 0.6, z]);
  }
  b.star('w1-c5-pitch', 'Touchline', [10.5, 5.5, 17]);
  button(b, 'w1-c5-button-turn', [-6, 10, 17]);
  lawn(b, 0, 17, 8, 6, 14, 0.8);
  b.checkpoint([0, 14, 17]);
  b.add('meadow_bellflower_spring', [2.5, 14, 18]);
  b.star('w1-c5-dive', 'Cloud nine', [2.5, 20, 18]);
  for (const x of [-4, 0, 4]) b.add('meadow_lily_pad', [x, 14, 22]);
  lawn(b, 0, 38, 28, 26, 15);
  button(b, 'w1-c5-button-cloud', [-10, 15, 28]);
  b.checkpoint([0, 15, 26]);
  b.add('gear_champ_baseball_bat', [2, 15, 27]);
  bout(b, 'meadow_boss_bumblemum', 15, 38, 6);
  b.note('Space the leaves closely enough to jump between them. The longer path around the pole holds a star of its own.', [0, 8, 6]);
  return b.level();
}

function mascot() {
  const b = stage('The Unbeaten Mascot', 'night', { startGear: ['champ_tennis_racket'] });
  lawn(b, 0, 2, 34, 40);
  b.start([0, 1, -14]);
  hint(b, [3, 1, -12], 'Dot: Face the glowing ball. Press {attack} as it reaches you, then hit the dizzy Mascot!');
  b.add('gear_champ_tennis_racket', [0, 1, -10]);
  b.checkpoint([0, 1, -8]);
  b.add('champ_court_lines', [0, 1, 4], { scale: [2, 1, 2] });
  for (const s of [-1, 1]) {
    b.add('champ_grandstand', [s * 14, 1, 4], { yaw: -90 * s });
    b.add('champ_floodlight_mast', [s * 13, 1, -8]);
    b.add('champ_trophy_statue', [s * 5, 1, 18]);
  }
  bout(b, 'champ_unbeaten_mascot', 1, 5, 6);
  b.note('The serve begins ten metres from the Mascot. Both the racket and the checkpoint are outside that circle.', [0, 2, -10]);
  return b.level();
}

function marathon() {
  const b = stage('Wobble Marathon', 'night');
  lawn(b, 0, 10, 12, 30);
  b.start([0, 1, 0]);
  hint(b, [3, 1, 2], 'Dot: No checkpoints. Remember everything you learned!');
  for (let i = 0; i < 4; i++) b.add('meadow_cw_hedgeroll', [-4, 1, 7 + i * 5], { yaw: 90, props: { length: 8, phase: i / 4, speed: 4 } });
  for (let i = 0; i < 7; i++) {
    const x = Math.sin(i * Math.PI / 2) * 2, z = 28 + i * 5;
    b.add('meadow_lily_pad', [x, 0.7, z], { scale: [1.5, 1, 1.5] });
    b.add('coin', [x, 1.6, z]);
  }
  lawn(b, 0, 73, 10, 24);
  b.add('heart', [0, 1, 63]);
  b.add('champ_foosball_rod', [0, 1, 69]);
  b.add('champ_foosball_rod', [0, 1, 77], { yaw: 180 });
  for (let i = 0; i < 6; i++) {
    const z = 89 + 6 * i;
    lawn(b, 0, z, 5, 4, 1 + i);
    b.add('coin', [0, 1.5 + i, z]);
  }
  lawn(b, 0, 139, 12, 32, 7);
  b.add('meadow_windup_key', [3, 7, 126]);
  b.add('champ_hurdle_hopper', [0, 7, 130]);
  b.add('meadow_cw_hedgeroll', [-4, 7, 137], { yaw: 90, props: { length: 8, speed: 5 } });
  b.add('meadow_bellflower_spring', [-3, 7, 142]);
  b.star('w1-secret-high', 'Victory leap', [-3, 13, 142]);
  b.add('champ_finish_arch', [0, 7, 147]);
  b.goal([0, 7, 151]);
  b.note('The coin chain bends with the lily pads. Each landing is wide enough to correct the next jump.', [0, 2, 28]);
  b.note('The heart marks the midpoint. A player can recover here, but a fall still costs the run.', [0, 3, 63]);
  return b.level();
}

export const world = {
  n: 1, id: 'w1', name: 'Sunny Side Up', hub: 'w1-hub', need: 0, color: 0x55bd78,
  map: { style: 'island', nodes: { 'w1-hub': [0.5, 0.54], 'w1-c1': [0.5, 0.15], 'w1-c2': [0.29, 0.26],
    'w1-c3': [0.14, 0.5], 'w1-c4': [0.25, 0.78], 'w1-c5': [0.71, 0.26], 'w1-boss': [0.86, 0.5], 'w1-secret': [0.75, 0.78] } },
  levels: { 'w1-hub': common(), 'w1-c1': hill(), 'w1-c2': hedge(), 'w1-c3': canal(), 'w1-c4': sprint(),
    'w1-c5': stadium(), 'w1-boss': mascot(), 'w1-secret': marathon() },
  missions: {
    'w1-c1': { blurb: 'Pick a path to the picnic at the top. Watch for the high sails!' },
    'w1-c2': { blurb: 'Hop to the rhythm of the hedge. A clean run earns a second star.' },
    'w1-c3': { blurb: 'Score on the pitch, then take the high road or slip under the crossing.' },
    'w1-c4': { blurb: 'Risk a shortcut or save your strength for the home straight.', medals: { gold: 20, silver: 30, bronze: 45 } },
    'w1-c5': { blurb: 'Climb to the cloud arena and outwit Queen Bumblemum.' },
    'w1-boss': { blurb: 'Bat a serve back to stun the Mascot, then strike for the first Lid Key.' },
    'w1-secret': { blurb: 'One long run. No checkpoint. A star floats above the last obstacle.' },
  },
};
