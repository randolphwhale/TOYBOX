import { LevelBuilder } from '../../_shared/build.js';

const stage = (title, sky = 'day') => new LevelBuilder(title, { sky, killY: -10, bpm: 108 });
function tile(b, x, z, w, d, y = 1, style = 'wood', h = 1) {
  b.block('shape_block', x, z, y, w / 2, d / 2, h, { props: { style } });
}
const tip = (b, x, z, text, y = 1) => b.sign(text, [x, y, z], { yaw: 180 });
function buttons(b, n, pts) {
  pts.forEach(([x, z, y = 1], i) => b.add('meadow_medal', [x, y, z], { pid: 'w3-c' + n + '-button-' + ['honey', 'berry', 'cream'][i], props: { $kind: 'w3buttons' } }));
}
function show(b, when, group, text) {
  b.rule(when, [{ do: 'appear', group }, { do: 'toast', text }], { name: text, once: true });
}
const doors = [['c1', 0, 15, 180], ['c2', -10, 13, 145], ['c3', -16, 5, 90], ['c4', -15, -8, 60], ['c5', 10, 13, 210], ['boss', 16, 5, 270], ['secret', 15, -8, 300]];
function lodge() {
  const b = stage('Cocoa Lodge', 'sunset');
  tile(b, 0, 0, 50, 48, 1, 'snow', 3);
  tile(b, 0, -3, 26, 24, 1.2, 'wood', 0.25);
  b.start([0, 1.2, -10]);
  b.door('attic', [0, 1, -20], { label: 'Attic Landing', entrance: 'from-w3-hub' });
  for (const [key, x, z, yaw] of doors) {
    b.door('w3-' + key, [x, 1, z], { yaw, color: key === 'boss' ? 0xd95745 : 0x3684c5 });
    b.entrance('from-w3-' + key, [x * 0.72, 1.25, z * 0.72], { yaw });
  }
  b.add('frost_chalet', [-16, 1, -17]);
  b.add('frost_cocoa_stand', [9, 1.2, 4]);
  b.add('frost_campfire', [0, 1.2, 3]);
  b.add('crumb_pancake_stack', [-7, 1.2, 3], { props: { count: 6, step: 0.5, shift: 0.3 } });
  b.add('frost_ski_jump', [20, 1, -6]);
  b.add('frost_toboggan', [20, 1, -17]);
  b.star('w3-hub-sled', 'The cocoa jump', [20, 4, -2]);
  for (let x = -20; x <= 20; x += 5) b.add('frost_pine_tree', [x, 1, 21]);
  for (const [type, x, z, who, say] of [
    ['crumb_nana_nibbles', -3, -5, 'Nana', 'Morsel hid the birthday candles. Gather the three snowflakes by the doors and I will light a star instead!'],
    ['crumb_little_morsel', -5, 3, 'Morsel', 'My cake is six pancakes tall. The last one is still warm!'],
    ['npc_frost_pippa', 10, -6, 'Pippa', 'Pick up speed behind the ski jump. Look for a spark above the lip.'],
    ['npc_frost_fiddler', -8, 7, 'Fiddler', 'One icicle per note. A shimmer means the next note is coming.'],
    ['npc_frost_granny', 4, 4, 'Granny', 'A frozen jelly makes a very good trampoline.'],
    ['crumb_pip_pepperpot', 7, -8, 'Pepperpot', 'Stand clear of the stove while the Fridge Yeti is thawing!']
  ]) {
    b.dialogue(type, { nodes: [{ id: 'chat', who, say }] });
    b.npc(type, [x, 1.2, z], type, { yaw: 180 });
  }
  for (const x of [-10, 0, 10]) b.add('frost_snowflake', [x, 1, 18], { group: 'candles' });
  b.star('w3-hub-cake', 'A birthday wish', [-7, 4.2, 4.5], { hidden: true, group: 'wish' });
  show(b, { on: 'collectedAll', group: 'candles' }, 'wish', 'Make a wish on the pancake stack!');
  b.note('The flakes share a group so the order of the three doors does not matter.', [0, 3, 18]);
  b.note('Move the star with the last pancake when you change the stack height.', [-7, 5, 4.5]);
  return b.level();
}
function counter() {
  const b = stage('Counter Country');
  tile(b, 0, 17, 47, 50, 1, 'tiles');
  b.start([0, 1, -4]);
  tip(b, 3, -1, 'Climb the breadboard steps. The fridge and the sink each hold a secret.');
  b.add('crumb_sink_basin', [-13, 1, 12]);
  b.add('crumb_soup_lake', [-13, 1.5, 12], { scale: [2, 2, 2], props: { recipe: 'broth' } });
  b.add('crumb_tap', [-13, 5, 16]);
  b.add('crumb_toaster_pad', [-10, 1, 5]);
  b.star('w3-c1-sink', 'Down the plughole', [-13, 2, 12]);
  b.add('crumb_cupboard_block', [14, 1, 21], { scale: [2, 2, 2] });
  b.add('crumb_fridge_magnets', [14, 6, 16.9], { props: { text: 'Brr!' }, yaw: 180 });
  b.star('w3-c1-fridge', 'Icebox lookout', [14, 9, 20]);
  b.add('crumb_jelly_mould', [14, 1, 12], { props: { startSet: true, bounce: 29 } });
  b.add('crumb_freezer_vent', [17, 1, 12]);
  for (let i = 0; i < 6; i++) {
    const y = 2.3 + i * 1.3, z = 6 + i * 5;
    tile(b, 0, z, 9, 5, y, i % 2 ? 'wood' : 'candy', y - 1);
    b.add('coin', [0, y + 0.5, z]);
    if (i === 4) tile(b, 7, z, 5, 5, y, 'snow');
  }
  tile(b, 0, 37, 14, 7, 8.8, 'snow', 7.8);
  b.add('crumb_mixer_beaters', [-3, 4.9, 16], { props: { radius: 1.6 } });
  b.add('crumb_whisk_top', [3, 7.5, 26]);
  b.add('crumb_lollipop_tree', [-6, 8.8, 38]);
  b.add('crumb_spice_rack_cliff', [-15, 1, 31]);
  b.add('crumb_hob', [-9, 1, 24]);
  b.add('crumb_kettle_geyser', [-12, 1, 24]);
  b.goal([0, 8.8, 38]);
  buttons(b, 1, [[8, 1], [-19, 15], [5, 36, 8.8]]);
  b.note('The shelf to the right makes the fridge accessible even without the jelly.', [7, 8, 26]);
  b.note('The vent is close enough to keep the jelly set. Moving it away changes the jump.', [14, 3, 12]);
  return b.level();
}
function organ() {
  const b = stage('Icicle Organ', 'night');
  tile(b, 0, 33, 13, 80, 1, 'snow');
  b.start([0, 1, -4]);
  tip(b, 3, 0, 'Hit each bell to reveal the next one. Listen for the icicles between notes!');
  b.add('ch_beat_conductor', [-4, 1, 1], { props: { bpm: 108 } });
  for (let i = 0; i < 6; i++) {
    const z = 8 + i * 10, side = i % 2 ? -1 : 1;
    tile(b, 0, z, 13, 2, 8, 'ice');
    for (const sign of [-1, 1]) b.add('frost_ice_pillar', [sign * 5.8, 1, z]);
    b.add('frost_icicle_row', [side * 2, 6.9, z], { props: { sync: 'beat', count: 4, spacing: 1.3, beats: 8, phase: i / 6 } });
    b.add('ch_beat_spikes', [-side * 2, 1, z + 3], { props: { pattern: i % 2 ? '..x.' : 'x...' } });
    if (!(i % 2)) b.add('frost_yodel_bell', [4, 1, z - 4], { group: 'bell' + i, props: { channel: ['A','B','C'][i / 2], mode: 'on' } });
    b.add('coin', [0, 1.6, z + 4]);
  }
  b.checkpoint([0, 1, 33]);
  b.star('w3-c2-song', 'Three chimes', [4, 1, 65], { hidden: true, group: 'chord' });
  show(b, { on: 'channelOn', channel: 'A' }, 'bell2', 'The second bell is ready.');
  show(b, { on: 'channelOn', channel: 'B' }, 'bell4', 'One more note!');
  for (const p of b.parts) if (['bell2', 'bell4'].includes(p.props.$group)) p.props.$hidden = true;
  show(b, { on: 'channelOn', channel: 'C' }, 'chord', 'A chord rings beyond the organ!');
  b.star('w3-c2-clean', 'Without a scratch', [-3, 1, 65], { group: 'clean' });
  b.rule({ on: 'heroHurt' }, { do: 'vanish', group: 'clean' }, { name: 'Miss a beat' });
  b.goal([0, 1, 70]);
  buttons(b, 2, [[-4, 13], [4, 33], [-4, 53]]);
  b.note('Three single-use bells reveal one another in order. Hidden bells cannot be rung early.', [4, 3, 4]);
  b.note('Each arch offsets the icicle pattern by a sixth of the cycle.', [0, 6, 28]);
  return b.level();
}
function melt() {
  const b = stage('Melt and Set', 'sunset');
  tile(b, 0, 1, 22, 18);
  b.start([0, 1, -4]);
  tip(b, 3, 0, 'The stove bakes the batter. The freezer sets the jelly. Watch each change before jumping!');
  b.add('crumb_soup_lake', [0, 0, 15], { scale: [3, 1, 2.5], props: { recipe: 'batter', bakeTime: 2 } });
  b.add('crumb_hob', [3, 1, 9], { props: { radius: 10, power: 3 } });
  tile(b, 0, 25, 24, 10, 1, 'tiles');
  b.checkpoint([0, 1, 23]);
  b.add('crumb_jelly_mould', [-6, 1, 25], { props: { bounce: 26 } });
  b.add('crumb_freezer_vent', [-9, 1, 25], { props: { radius: 6 } });
  b.star('w3-c3-jelly', 'Perfect set', [-6, 7, 25]);
  b.add('gear_frost_ice_picks', [7, 1, 22]);
  b.add('frost_frozen_waterfall', [8, 1, 28], { yaw: 180 });
  b.star('w3-c3-falls', 'At the source', [8, 8, 28]);
  b.add('crumb_soup_lake', [0, -1, 41], { scale: [5, 1.5, 5.5] });
  for (let i = 0; i < 5; i++) {
    const x = [0, 2, 0, -2, 0][i], z = 32 + i * 4.5;
    b.add('frost_thin_ice', [x, 0.8, z], { scale: [1.3, 1, 1.3], props: { time: 1.5 } });
    b.add('crumb_ice_cube', [i % 2 ? -6 : 6, 0, z]);
  }
  tile(b, 0, 58, 18, 12, 1, 'ice');
  b.add('frost_frost_breather', [5, 1, 55]);
  b.goal([0, 1, 61]);
  buttons(b, 3, [[-6, 5], [4, 25], [-5, 57]]);
  b.note('The hob radius reaches the centre of the batter pan. Cold vents belong on the other bank.', [3, 2, 9]);
  b.note('The icy wall is climbable with the picks at its foot. The thin ice is the direct route.', [8, 3, 28]);
  return b.level();
}
function slide() {
  const b = stage('Soup Stock Slide', 'sunset');
  b.setExt('view', { preset: 'side', side: { layers: 1 } });
  b.start([0, 7, 0], { yaw: 90 });
  b.add('vw_backdrop', [45, -5, -26], { scale: [4, 1.2, 1], props: { look: 'hills', parallax: 0.5 } });
  b.add('crumb_soup_lake', [51, -3, 0], { scale: [22, 3, 2], props: { recipe: 'broth' } });
  for (let i = 0; i < 10; i++) {
    const x = i * 10, y = Math.max(1, 7 - i);
    b.add('frost_glacier_block', [x, y - 2, 0], { scale: [4, 1, 2] });
    if (i % 2) b.add('coin', [x, y + 0.6, 0], { group: 'croutons' });
    if ([1, 4, 7].includes(i)) b.add('crumb_cleaver_chopper', [x, y, -1.6]);
    if (i === 5) b.checkpoint([x, y, 0]);
  }
  tile(b, 100, 0, 12, 6, 1, 'wood');
  b.star('w3-c4-ladle', 'Over the broth', [34, 5.9, 0]);
  b.star('w3-c4-garnish', 'All five croutons', [98, 1, 0], { hidden: true, group: 'garnish' });
  show(b, { on: 'collectedAll', group: 'croutons' }, 'garnish', 'Five croutons for the soup!');
  b.goal([104, 1, 0]);
  buttons(b, 4, [[6, 0, 8.5], [45, 0, 4], [79, 0, 1]]);
  b.note('The side view centres on Z zero. Keep every pickup in that plane.', [0, 9, 0]);
  b.note('Only the five coins count for the garnish. The flower buttons have their own tally.', [50, 5, 0]);
  return b.level();
}
function chase() {
  const b = stage('Avalanche Kitchen');
  b.start([0, 13, -5]);
  tile(b, 0, 0, 18, 16, 13, 'snow');
  b.add('crumb_butter_sled', [4, 13, -1]);
  tip(b, -3, -1, 'Borrow the butter dish or run. Jump clear of the growing snowballs!', 13);
  b.add('frost_avalanche_trigger', [0, 13, 6], { props: { speed: 7, behind: 12, distance: 50, width: 15 } });
  for (let i = 0; i < 4; i++) {
    const z = 13 + 10 * i, y = 10 - 3 * i;
    b.add('frost_sled_chute', [0, y, z], { scale: [2.5, 1, 1] });
    b.add('frost_pine_tree', [6, y, z]);
  }
  tile(b, 0, 64, 30, 32, 1, 'snow', 3);
  b.add('frost_snow_roller', [6, 1, 49], { props: { length: 12 } });
  b.checkpoint([0, 1, 51]);
  tip(b, 3, 52, 'Lead the Fridge Yeti to a stove. A thawed yeti takes double damage.');
  for (const x of [-5, 5]) b.add('crumb_hob', [x, 1, 65]);
  b.add('crumb_fridge_yeti', [0, 1, 65], { group: 'fridge', props: { hp: 4 } });
  b.add('goal_star', [0, 1, 75], { group: 'thawed', hidden: true });
  show(b, { on: 'defeatedAll', group: 'fridge' }, 'thawed', 'The freezer is open!');
  b.star('w3-c5-slalom', 'Outside lane', [-4, 1, 49]);
  b.star('w3-c5-cold', 'Behind the stove', [10, 1, 68]);
  buttons(b, 5, [[-6, 1, 13], [8, 54], [-10, 70]]);
  b.note('The descending chutes lose exactly three metres each. Keep their lips flush.', [0, 12, 8]);
  b.note('The safe apron lets the rider dismount before the fight.', [0, 3, 51]);
  return b.level();
}
function chef() {
  const b = stage("The Head Chef's Gloves", 'night');
  tile(b, 0, 0, 36, 38, 1, 'tiles', 2);
  b.start([0, 1, -16]);
  tip(b, 3, -14, 'Dodge the drop. Stomp each resting mitt twice. With both dizzy, jump on the hat!');
  b.add('crumb_head_chef', [0, 1, 0], { props: { hp: 2, arena: 9 } });
  for (const s of [-1, 1]) {
    b.add('crumb_hob', [s * 12, 1, 3]);
    b.add('frost_cocoa_mug', [s * 10, 1, -6]);
    b.add('crumb_cupboard_block', [s * 12, 1, 15], { scale: [2, 2, 1] });
    b.add('frost_snowman_deco', [s * 12, 9, 15]);
    b.add('heart', [s * 6, 1, 7]);
  }
  b.note('The resting mitts need two hits each. The hat drops its own finish star.', [0, 3, 0]);
  b.note('The rolling pin sweeps a nine metre radius. Keep the outer recovery lanes clear.', [10, 3, -6]);
  return b.level();
}
function brittle() {
  const b = stage('Brittle Bridge', 'night');
  tile(b, 0, -2, 12, 10, 1, 'snow');
  b.start([0, 1, -3]);
  tip(b, 3, 0, 'Stay light on your feet. The right fork has a star!');
  for (let i = 0; i < 21; i++) {
    const z = 5 + i * 4.5, x = 1.7 * Math.sin(i * Math.PI / 3);
    b.add('frost_thin_ice', [x, 0.8, z], { scale: [1.25, 1, 1], props: { time: 0.95, refreeze: 12 } });
    b.add('coin', [x, 1.6, z]);
    if (i >= 7 && i <= 13) b.add('crumb_cookie_crumble', [5, 0.65, z], { props: { delay: 0.6 } });
  }
  b.star('w3-secret-cookie', 'One last bite', [5, 1, 50]);
  tile(b, 0, 101, 12, 11, 1, 'snow');
  b.goal([0, 1, 103]);
  b.note('The ice lasts for less than a second. Its long reset prevents backtracking.', [0, 2, 5]);
  b.note('Cookie platforms make a straight shortcut to the bonus star.', [5, 3, 50]);
  return b.level();
}
export const world = {
  n: 3, id: 'w3', name: 'Pantry Peaks', hub: 'w3-hub', need: 18, color: 0x68bfff,
  map: { style: 'island', nodes: {} },
  levels: { 'w3-hub': lodge(), 'w3-c1': counter(), 'w3-c2': organ(), 'w3-c3': melt(), 'w3-c4': slide(), 'w3-c5': chase(), 'w3-boss': chef(), 'w3-secret': brittle() },
  missions: {
    'w3-hub': { blurb: 'Find three snowflakes for Nana’s birthday pancakes.' },
    'w3-c1': { blurb: 'Climb the cutting boards or bounce up to the fridge.' },
    'w3-c2': { blurb: 'Ring the bells in order beneath the falling icicles.' },
    'w3-c3': { blurb: 'Bake a bridge, set a jelly and cross the broken ice.' },
    'w3-c4': { blurb: 'Slide past the cleavers. Five coins finish the soup.' },
    'w3-c5': { blurb: 'Escape the avalanche and thaw the Fridge Yeti.' },
    'w3-boss': { blurb: 'Daze both mitts to bring down the chef’s hat.' },
    'w3-secret': { blurb: 'Cross the pond before it cracks.' }
  }
};
