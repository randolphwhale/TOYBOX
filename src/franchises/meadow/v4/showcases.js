// meadow Wave 4 showcases (built lazily, once). Ground slabs: 8 m per scale unit, top at y + 1.
//   clockworkClover()  the pure platformer: a timed obstacle course through the meadow clockwork (hedgerolls, dandypuffs, beat
//                      blooms, the Bumblebarge ferry, a honey / vine cliff) to a beanstalk you water yourself. Three medals.
//   tillysAcres()      ability-gated exploration + the quest chain "The Sky Garden": burrows, Cloudstep Boots, Anvil Drop,
//                      the hive gate, the Golden Seed and a beanstalk to a garden in the clouds.
//   sproutlingTrail()  the starter pet-battle route: pick Tumblet, Digby or Flitwing, cross Wobble Meadows to the Windmill Hall.
//   windmillWhirl()    the kart track (baked: kart_track.gen.js).
import { DIALOGUES, MEADOW_RPG } from './town.js';
import { WHIRL } from './kart_track.gen.js';

function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  return { P, add };
}

// ================================================================== 1. Clockwork Clover (tight obstacle course)
export function clockworkClover() {
  const { P, add } = builder('mcc');
  const slab = (x, z, sx, sz, y = 0) => add('ground_slab', [x, y, z], { scale: [sx, 1, sz] });
  // start lawn z -4..12
  slab(0, 4, 2, 2); add('start', [0, 1, 0]);
  add('ch_start_gate', [0, 1, 6], { props: { course: 'Clockwork Clover', width: 8, gold: 75, silver: 100, bronze: 140 } });
  add('ch_record_board', [-6, 1, 2], { yaw: 45, props: { course: 'Clockwork Clover' } });
  add('ch_course_sign', [5, 1, 2], { yaw: -30, props: { course: 'Clockwork Clover', text: 'Clockwork Clover: every hazard keeps time. Watch one loop, then go! Three medals are hidden on the way.' } });
  add('meadow_gate_arch', [0, 1, 10], { scale: [2, 1, 1] });
  for (const x of [-7, 7]) add('meadow_topiary', [x, 1, 9], { props: { shape: 'bunny' } });
  // A. hedge lane z 12..40: hedgerolls roll across the lane in turn
  slab(0, 26, 1, 3.5);
  for (const z of [15, 19, 23, 27, 31, 35]) for (const x of [-4.5, 4.5]) add('meadow_hedge_wall', [x, 1, z], { yaw: 90, scale: [1, 0.8, 1] });
  add('meadow_cw_hedgeroll', [-3.5, 1, 20], { yaw: 90, props: { length: 7, speed: 3, dwell: 0.6, phase: 0 } });
  add('meadow_cw_hedgeroll', [3.5, 1, 26], { yaw: -90, props: { length: 7, speed: 3, dwell: 0.6, phase: 0.33 } });
  add('meadow_cw_hedgeroll', [-3.5, 1, 32], { yaw: 90, props: { length: 7, speed: 3, dwell: 0.6, phase: 0.66 } });
  add('coin_line', [0, 1.5, 16], { props: { count: 8, spacing: 2.6 } });
  add('meadow_medal', [-5.8, 1, 37.5], { props: {} }); // tucked behind the last hedge
  // B. dandypuff gap z 40..52 (fall = restart at the checkpoint)
  for (const [z, y, ph] of [[43.5, 1.6, 0], [47.5, 2.4, 0.3], [51, 1.6, 0.6]]) add('meadow_cw_dandypuff', [0, y, z], { props: { bob: 0.6, period: 3, phase: ph } });
  add('meadow_medal', [0, 7, 47.5]); // bounce high off the middle puff
  // C. orchard yard z 52..76: snoozecap gate, mudnoses, leafcutters, nut lobber
  slab(0, 64, 2, 3); add('checkpoint', [5, 1, 55]);
  add('meadow_cw_snoozecap', [0, 1, 60], { props: { sleep: 3, wake: 2 } });
  for (const x of [-4.5, 4.5]) add('meadow_hedge_wall', [x * 1.6, 1, 60], { scale: [1.3, 1, 1] });
  add('meadow_cw_leafcutters', [-6, 1, 66], { props: { shape: 'loop', length: 8, width: 6, speed: 1.6 } });
  add('meadow_cw_mudnose', [4, 1, 70], { props: { leash: 6 } });
  add('meadow_stump_table', [-11, 1, 72]); add('meadow_cw_nutlob', [-11, 2.2, 72], { yaw: 60, props: { period: 2.5, range: 8 } });
  add('meadow_apple_tree', [11, 1, 58]); add('meadow_apple_tree', [-12, 1, 58], { props: { variant: 'green' } });
  add('meadow_milk_bottle', [10, 1, 72]);
  // D. bloom pit z 76..100: beat-synced blooms (pink on A, purple on B) and a gust goose
  add('ch_beat_conductor', [-7, 1, 74], { props: {} });
  [[80, 0, false], [84, 1.8, true], [88, -1.8, false], [92, 1.8, true], [96, 0, false]].forEach(([z, x, inv]) => add('meadow_bloom_platform', [x, -1, z], { props: { rule: 'beat', beats: 2, invert: inv } }));
  add('meadow_cw_gust_goose', [0, 3.5, 88], { props: { radius: 4, period: 8 } });
  // E. landing z 100..124, then the Bumblebarge ferry over the long gap z 124..148
  slab(0, 112, 2, 3); add('checkpoint', [-5, 1, 103]);
  add('meadow_cw_gnat_cloud', [3, 1.5, 112], { props: { outer: 3 } });
  add('meadow_seedspitter', [-9, 1, 118], { yaw: 90, props: { period: 2.2, range: 14 } });
  add('signpost', [5, 1, 121], { props: { text: 'Ride the Bumblebarge, but hop off before it gets grumpy!' } });
  add('meadow_cw_bumblebarge', [0, -1, 124], { props: { shape: 'line', length: 24, speed: 4, wait: 1.5, altitude: 0.6, patience: 5.5 } });
  add('meadow_cw_skimdragon', [6, 0, 136], { yaw: -90, props: { span: 10, altitude: 1.4 } });
  add('meadow_medal', [-6, 3, 136]); // a sideways leap from the barge at the right moment
  add('meadow_lily_pad', [-6, -0.3, 136]);
  // F. cliff z 148..184: vine curtain or honey wall up to the rain barrel and the bean
  slab(0, 160, 2, 3); add('checkpoint', [0, 1, 151]);
  add('meadow_bellflower_spring', [6, 1, 160]); add('meadow_four_leaf_clover', [6, 9, 160]);
  add('shape_cube', [0, 1, 180], { scale: [8, 2, 4], props: { style: 'meadow_hedge' } }); // 16 x 4 x 8, top y 5, z 176..184
  add('meadow_vine_curtain', [-3, 1, 175.6]); add('meadow_honey_wall', [3, 1, 175.6]);
  add('signpost', [-6, 1, 172], { props: { text: 'Climb the vines, or stick to the honey and jump!' } });
  add('meadow_rain_barrel', [2, 5, 177.2], { props: { reach: 8 } }); // pours along +z onto the bean
  add('signpost', [-2.5, 5, 178.5], { yaw: 20, props: { text: 'Bonk the rain barrel to water the magic bean.' } });
  add('meadow_beanstalk_seed', [2, 5, 181.5], { props: { height: 15, growTime: 3, leafEvery: 2.6, trigger: 'water' } });
  add('meadow_cloud_lawn', [7, 18.6, 181.5]); // top y 20
  add('ch_goal_gate', [7, 20, 181.5], { props: { course: 'Clockwork Clover', width: 5 } });
  add('goal_star', [7, 20, 183.5]);
  // dressing
  for (const [x, z] of [[-13, 0], [13, 6], [-12, 40], [12, 48], [-13, 100], [13, 108], [-13, 150], [13, 168]]) add('meadow_giant_daisy', [x, x < 0 ? -1.5 : 0, z]);
  for (const [x, z] of [[-9, 64], [9, 110], [-9, 166]]) add('meadow_clover_patch', [x, 1, z]);
  return {
    version: 1, name: 'Clockwork Clover', franchise: 'meadow',
    settings: { sky: 'day', killY: -14, timeLimit: 0, gravity: 1, music: 'meadow', objectives: [{ type: 'reach_goal', label: 'Reach the top of the beanstalk' }, { type: 'collect', tag: 'medal', count: 3, label: 'Find the three meadow medals', optional: true }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== 2. Tilly's Acres (ability-gated exploration + quest chain)
// hub farm x -32..32, z -24..24 (top 1); orchard behind the hive gate z -40..-24; burrows x 60..100 at top -15; deep burrow top -29
export function tillysAcres() {
  const { P, add } = builder('mta');
  const slab = (x, y, z, sx, sz) => add('ground_slab', [x, y, z], { scale: [sx, 1, sz] });
  slab(0, 0, 0, 8, 6); add('start', [0, 1, 20], { yaw: 180 });
  add('rpg_signpost', [3, 1, 18], { pid: 'wp_farm', yaw: 180, props: { name: "Tilly's Acres" } });
  add('signpost', [-3, 1, 18], { props: { text: "Tilly's Acres: talk to everyone. Crouch in burrow holes to travel underground." } });
  add('mv_save_station', [-26, 1, 18]);
  // townsfolk
  add('npc_meadow_farmer', [0, 1, 8], { yaw: 180, props: { name: 'Farmer Tilly', dialogue: 'tilly_talk', wander: 0 } });
  add('npc_meadow_baker', [-10, 1, 12], { yaw: 90, props: { name: 'Baker Bun', dialogue: 'bun_talk', wander: 1 } });
  add('npc_meadow_kid', [8, 1, 14], { yaw: -90, props: { name: 'Pip the Kid', dialogue: 'pip_talk', wander: 2 } });
  add('npc_meadow_miller', [20, 1, -8], { yaw: 200, props: { name: 'Miller Oswin', dialogue: 'oswin_talk', wander: 1 } });
  add('npc_meadow_beekeeper', [-14, 1, -16], { yaw: 160, props: { name: 'Beekeeper Honora', dialogue: 'honora_talk', wander: 1 } });
  add('vendor_stall', [-14, 1, 14], { yaw: 90, props: { title: "Bun's Bakery", stock: 'rpg:trail_mix:6, rpg:heart_tonic:8, rpg:sticky_jam_jar:10' } });
  add('rpg_rest_spot', [-4, 1, 12], { props: { name: 'Picnic blanket' } });
  // farm dressing: plough rows (the molehills), apple trees, windmill, hay
  add('meadow_plough_field', [-16, 1, 2]); add('meadow_plough_field', [-16, 1, -5]);
  add('meadow_cw_mudnose', [-16, 1, 0], { props: { leash: 5, $group: 'rows' } });
  for (const [x, z] of [[-28, 10], [28, 20], [-28, -6], [30, -20]]) add('meadow_apple_tree', [x, 1, z]);
  add('meadow_windmill_wheel', [24, 1, -18], { yaw: 180 }); add('meadow_mill_wall', [18, 1, -20]);
  add('meadow_hay_cart', [6, 1, 2], { yaw: 30 }); add('meadow_hay_bale', [9, 1, -1]); add('meadow_water_trough', [-6, 1, 2]);
  for (const x of [-30, -26, -22, -18]) add('meadow_picket_fence', [x, 1, 23.6]);
  // the barn + its fenced loft yard (Cloudstep gate) z 4..24, x 12..32
  add('meadow_barn', [16, 1, 10], { yaw: -90 });
  add('shape_cube', [27, 1, 12], { scale: [2.5, 2.2, 3], props: { style: 'wood' } }); // loft 5 x 4.4 x 6, top 5.4
  add('meadow_toadstool_stairs', [27, 1, 19], { yaw: 180 });
  for (const [x, z, yaw] of [[22.5, 22, 90], [22.5, 18, 90], [31.5, 22, 90], [25, 24, 0], [29, 24, 0]]) add('meadow_hedge_wall', [x, 1, z], { yaw, scale: [1, 1.6, 1] });
  add('mv_gate', [22.5, 1, 14.5], { yaw: 90, props: { need: 'ability:double_jump', look: 'door', name: 'Cloudstep gate' } });
  add('meadow_scarecrow_sentry', [26, 5.4, 11], { props: { $group: 'loft' } }); add('meadow_scarecrow_sentry', [28.5, 5.4, 14], { props: { $group: 'loft' } });
  add('mv_ability_shrine', [27, 5.4, 10], { props: { ability: 'ground_pound', name: 'Anvil Drop' } });
  add('rpg_map_marker', [27, 5.4, 12], { props: { name: 'barn_loft', label: 'Barn Loft', color: '#d84a3a' } });
  add('meadow_honey_jar', [28.5, 5.4, 10]);
  // Pip's hollow wall behind the barn
  add('mv_secret_wall', [9.5, 1, 18], { yaw: 90, props: { look: 'stone', width: 3, height: 3 } });
  for (const z of [15.5, 20.5]) add('meadow_hedge_wall', [7.5, 1, z], { yaw: 0, scale: [1, 1.4, 1] });
  add('mv_heart_vessel', [7, 1, 18]);
  // the hive gate and the orchard (z -40..-24)
  slab(-20, 0, -32, 3, 2);
  for (const [x, sx] of [[-30, 1], [-26, 1], [-23, 0.55], [-17, 0.55], [-14, 1], [-10, 1]]) add('meadow_hedge_wall', [x, 1, -24], { scale: [sx, 2, 1] });
  add('meadow_beehive_gate', [-20, 1, -24], { props: { need: 2 } });
  add('meadow_honey_jar', [12, 1, -2]);
  add('rpg_map_marker', [-20, 1, -30], { props: { name: 'orchard', label: 'The Orchard', color: '#f5b52e' } });
  for (const [x, z] of [[-28, -30], [-12, -30], [-28, -37], [-12, -37], [-20, -37]]) add('meadow_apple_tree', [x, 1, z], { props: { variant: z < -34 ? 'green' : 'red' } });
  add('rpg_loot_chest', [-20, 1, -38], { pid: 'ch_hive', props: { table: 'meadow_hive', look: 'wooden', name: 'Honey cache' } });
  add('meadow_garden_bench', [-24, 1, -28]); add('meadow_cw_gnat_cloud', [-16, 1.5, -33]);
  // burrows (x 60..100, top -15) with the crack to the deep burrow at x 74..78, z -10..-6
  slab(80, -16, 4, 5, 2); slab(67, -16, -8, 1.75, 1); slab(89, -16, -8, 2.75, 1);
  add('ground_slab', [76, -16, -11], { scale: [0.5, 1, 0.25] }); add('ground_slab', [76, -16, -5], { scale: [0.5, 1, 0.25] });
  add('mv_crack_floor', [76, -15, -8], { props: { width: 4, depth: 4, name: 'Cracked burrow floor' } });
  add('rpg_map_marker', [66, -15, 2], { props: { name: 'burrows', label: 'Old Grubb\'s Burrows', color: '#8a6a4a' } });
  for (const x of [62, 70, 78, 86, 94]) { add('meadow_burrow_wall', [x, -15, 11.5]); add('meadow_burrow_wall', [x, -15, -11.5]); }
  for (const [x, z] of [[72, 6], [82, -2], [90, 7]]) add('meadow_root_pillar', [x, -15, z]);
  for (const [x, z] of [[64, 9], [80, 9], [96, 9], [68, -10], [92, -10]]) add('meadow_lantern_beetle', [x, -15, z]);
  add('meadow_crystal_seam', [98, -15, -9]); add('meadow_worm_rail', [86, -15, 3]);
  add('npc_meadow_mole', [68, -15, 4], { yaw: 120, props: { name: 'Old Grubb', dialogue: 'grubb_talk', wander: 1 } });
  add('meadow_cw_shellguard', [88, -15, 2], { yaw: -90, props: { range: 4 } });
  add('mv_ability_shrine', [96, -15, 2], { props: { ability: 'double_jump', name: 'Cloudstep Boots' } });
  add('rpg_map_marker', [96, -15, 4], { props: { name: 'boot_shrine', label: 'Boot Shrine', color: '#7fd3ff' } });
  add('meadow_burrow_hole', [-22, 1, 8], { props: { pair: 'A' } }); add('meadow_burrow_hole', [63, -15, -2], { props: { pair: 'A' } });
  add('meadow_lantern_jar', [64, -15, 6]);
  // deep burrow (top -29): the Golden Seed, and a one-way burrow back up to the seed mound
  slab(76, -30, -8, 2, 2);
  add('rpg_map_marker', [76, -29, -10], { props: { name: 'deep_burrow', label: 'Deep Burrow', color: '#ffd23f' } });
  add('meadow_golden_seed', [74, -29, -10]); add('meadow_crystal_seam', [70, -29, -14]); add('meadow_lantern_beetle', [82, -29, -3]);
  add('meadow_burrow_hole', [80, -29, -4], { props: { pair: 'B' } }); add('meadow_burrow_hole', [-3, 1, -12], { props: { pair: 'B', exitOnly: true } });
  // the great seed mound -> beanstalk -> the Sky Garden (y 25)
  add('meadow_beanstalk_seed', [0, 1, -16], { props: { height: 24, growTime: 5, leafEvery: 3, trigger: 'seed' } });
  add('signpost', [3, 1, -12], { props: { text: 'The great seed mound. Something golden belongs here.' } });
  add('meadow_cloud_lawn', [4.5, 23.6, -16]); add('meadow_cloud_lawn', [10.5, 23.6, -16]); add('meadow_cloud_lawn', [10.5, 23.6, -22]);
  add('rpg_map_marker', [10.5, 25, -16], { props: { name: 'sky_garden', label: 'The Sky Garden', color: '#ffffff' } });
  add('meadow_giant_daisy', [12, 25, -21]); add('meadow_topiary', [9, 25, -18], { props: { shape: 'spiral' } });
  add('mv_ability_shrine', [10.5, 25, -22], { props: { ability: 'glide', name: 'Wisp Cape' } });
  add('goal_star', [12, 25, -15]);
  return {
    version: 1, name: "Tilly's Acres: The Sky Garden", franchise: 'meadow',
    settings: { sky: 'day', killY: -45, timeLimit: 0, gravity: 1, music: 'meadow', objectives: [{ type: 'reach_goal', label: 'Help the village and reach the Sky Garden' }], objectiveMode: 'all' },
    ext: { rpg: MEADOW_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}

// ================================================================== 3. Sproutling Trail (starter pet-battle route)
// home lawn z -12..20 -> Molehill Lane z -60..-12 (crossed by a brook bridge) -> Windmill Hall z -100..-68
export function sproutlingTrail() {
  const { P, add } = builder('mst');
  add('ground_slab', [0, 0, 4], { scale: [5, 1, 4] });
  add('ground_slab', [0, 0, -36], { scale: [5, 1, 6] });
  add('ground_slab', [0, 0, -64], { scale: [0.5, 1, 1] }); // bridge 4 m wide, z -68..-60 (the gate sits on it)
  add('ground_slab', [0, 0, -84], { scale: [4, 1, 4] });
  add('start', [0, 1, 16], { yaw: 180 });
  add('signpost', [3, 1, 13], { props: { text: 'Sproutling Trail: choose your first partner, then follow the lane to the Windmill Hall.' } });
  add('bt_starter', [0, 1, 6], { yaw: 180, props: { pet1: 'Tumblet', pet2: 'Digby', pet3: 'Flitwing', col1: 'bloom', col2: 'sand', col3: 'gale', level: 5 } });
  add('npc_meadow_farmer', [-5, 1, 8], { yaw: 120, props: { name: 'Farmer Tilly', lines: 'Tumblet, Digby or Flitwing: pick the one that looks at you first!|Treat them kindly and they will grow like beans.' } });
  add('bt_healer', [-12, 1, 10], { yaw: 90, props: { name: 'Clover Spring' } }); add('bt_storage', [-12, 1, 4], { yaw: 90 });
  add('meadow_barn', [12, 1, 10], { yaw: -90 }); add('meadow_hay_bale', [8, 1, 0]);
  // tall grass: rustling clover and a molehill field
  add('bt_zone', [-9, 1, -20], { scale: [1.5, 1, 1.4], props: { name: 'Clover Rows', style: 'rustle', pets: 'Tumblet 30 2-4, Flitwing 25 2-4, Budroll 20 3-4, Chestnip 5 4-5', density: 6, surface: 'grass' } });
  add('bt_zone', [10, 1, -40], { scale: [1.4, 1, 1.8], props: { name: 'Molehill Field', style: 'roaming', pets: 'Digby 35 3-5, Tumblet 20 3-5, Emberoll 15 4-5, Nimbloom 10 4-6', density: 5 } });
  add('bt_zone', [-10, 1, -50], { scale: [1.2, 1, 1], props: { name: 'Buttercup Bank', style: 'hidden', pets: 'Nimbloom 30 4-6, Flitwing 30 4-6, Chestnip 10 5-6', density: 3 } });
  for (const [x, z] of [[-14, -8], [-4, -14], [14, -28], [6, -46], [-14, -44]]) add('meadow_clover_patch', [x, 1, z]);
  for (const [x, z] of [[6, -36], [14, -42], [10, -50]]) add('meadow_giant_mushroom', [x, 1, z], { props: { size: 'small' } });
  // trainers along the lane
  add('bt_trainer', [4, 1, -16], { yaw: -90, pid: 'tr_dot', props: { name: 'Kid Dot', title: 'Lane Kid', cls: 'meadow', party: 'Tumblet 4', sight: 6, intro: 'I just got my first pet too! Battle me!', win: 'Aww. Tumblet, you did great anyway!', reward: 15, rewardItem: 'potion' } });
  add('bt_trainer', [-4, 1, -30], { yaw: 90, pid: 'tr_hollis', props: { name: 'Picnicker Hollis', title: 'Picnicker', cls: 'meadow', party: 'Chestnip 5, Budroll 5', sight: 6, intro: 'You stepped on my picnic blanket! Battle!', win: 'My sandwiches... and my pride.', reward: 25 } });
  add('meadow_stump_table', [-8, 1, -31]);
  add('bt_trainer', [5, 1, -52], { yaw: -90, pid: 'tr_oswin', props: { name: 'Miller Oswin', title: 'Windmill Miller', cls: 'meadow', party: 'Flitwing 6, Digby 6, Nimbloom 7', ai: 'clever', sight: 7, intro: 'The Hall is past my bridge. Show me your team first!', win: 'Well milled. The bridge is yours.', reward: 40, rewardItem: 'super_potion' } });
  add('bt_healer', [-8, 1, -56], { yaw: 90, props: { name: 'Mill Spring' } });
  // the brook crossing: gate on the bridge, opened by beating the miller
  add('water', [-12, -0.2, -64], { scale: [3.5, 1, 1] }); add('water', [12, -0.2, -64], { scale: [3.5, 1, 1] });
  add('door', [0, 1, -64], { props: { channel: 'mill_gate', $group: 'mill_gate' } });
  add('signpost', [3, 1, -59], { props: { text: 'Windmill Hall. The gate opens for whoever beats Miller Oswin.' } });
  // Windmill Hall
  add('meadow_windmill_wheel', [0, 1, -98], { yaw: 0 });
  add('bt_arena', [0, 1, -82], { yaw: 0 });
  add('bt_leader', [0, 1, -90], { yaw: 0, pid: 'ld_wren', props: { name: 'Warden Wren', title: 'Windmill Warden', type: 'bloom', party: 'Budroll 8, Moundlord 9, Bloomroll 10', badgeName: 'Windmill Badge', ai: 'clever', intro: 'Wind in the sails, roots in the ground. Show me how you have grown!' } });
  add('bt_static', [-12, 1, -94], { yaw: 60, props: { species: 'Old Thornback', level: 12, befriend: 'easy' } });
  for (const [x, z] of [[-14, -74], [14, -74], [14, -96]]) add('meadow_apple_tree', [x, 1, z]);
  for (const [x, z] of [[-18, 14], [18, 0], [-18, -26], [18, -20], [-18, -58]]) add('meadow_apple_tree', [x, 1, z], { props: { variant: 'green' } });
  for (const [x, z] of [[2, -6], [-2, -24], [2, -44]]) add('coin', [x, 1.5, z]);
  return {
    version: 1, name: 'Sproutling Trail: a Starter Pet Route', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, music: 'meadow',
      objectives: [{ type: 'flag', tag: 'badge_windmill', label: 'Win the Windmill Badge from Warden Wren', optional: false }], objectiveMode: 'all' },
    ext: {
      battle: { v: 1, rules: { levelCap: 30, benchXp: true }, bag: { potion: 5, super_potion: 1, tonic: 2, revive_bell: 1 }, tools: { treat: 10, net: 1, sweet_treat: 3 } },
      rules: [
        { id: 'r_mill', name: 'Beat Miller Oswin to open the bridge', when: { on: 'battleWon', group: 'Miller Oswin' }, then: [{ do: 'open', group: 'mill_gate' }, { do: 'toast', text: 'The bridge gate creaks open!' }] },
        { id: 'r_badge', name: 'Badge = level goal', when: { on: 'battleWon', group: 'Warden Wren' }, then: [{ do: 'setGameFlag', flag: 'badge_windmill' }, { do: 'win' }] },
        { id: 'r_first', name: 'First friend', when: { on: 'petBefriended' }, then: [{ do: 'toast', text: 'A new friend! Visit a spring to rest your team.' }] },
      ],
    },
    parts: P,
  };
}

// ================================================================== 4. Windmill Whirl (kart track, baked)
export function windmillWhirl() { return JSON.parse(JSON.stringify(WHIRL)); }

let _sc = null;
export const meadowV4Showcases = () => (_sc ||= [clockworkClover(), tillysAcres(), sproutlingTrail(), windmillWhirl()]);
