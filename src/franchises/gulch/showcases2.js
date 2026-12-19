// gulch Wave 4 showcases (built lazily by index.js):
//   clockworkDash()      "Clockwork Canyon Dash": a TIGHT linear course run by the twelve clockwork foes (rattler rail crossing,
//                        signal-arm gate, jackrabbit bounce to a ledge, mortar rings, buzzard gap, stamp mill + steam kettle, a
//                        freight-beetle ferry over the drop, spark swarm, bounty hound and a paddle patrol before the star).
//   brasswaterJunction() "Brasswater Junction": an OPEN, ability-gated exploration map AND the RPG town: six townsfolk with dialogue
//                        trees, the six-quest chain "The Golden Spike" (levelled outlaws on the line, the old shaft, the valve
//                        hall, the vault, the Overland Juggernaut). Gates: Rockfall (Blasting License), Steam Valve (Steamjack Rig),
//                        Vault Door (Vault Key), Rail Gate (Rail Pass), Marshal's Seal (Marshal's Duster).
//   strongboxRun()       "The 4:15 Strongbox Run": the signature TRAIN HEIST. A steam train loops the canyon with outlaws on its
//                        roofs; board it, fight along the cars and crack the strongbox car (flag gulch_heist) while it moves.
//   freightCompany()     "Brasswater Freight Co.": the signature DELIVERY TYCOON. Ore mines make crates, carry them in your wagon
//                        to the depot for cash, buy upgrades at the company offices and hire a freight train that loads and
//                        sells by itself. The mode kit runs it: score target 600 on the rule counter `cash`.
import { railTurtle } from './trains.js';
import { DIALOGUES, NPC_DIALOGUE, GULCH_RPG } from './town.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // red-rock floor whose TOP is at y = top (universal shape 'ground' is 8 x 1 x 8, origin at its base)
  const floor = (x, z, w, d, top = 1, h = 1) => add('gulch_shape_ground', [x, top - h, z], { scale: [r3(w / 8), h, r3(d / 8)] });
  // block (2 x 1 x 2) stretched to w x h x d, base at y
  const block = (x, y, z, w, h, d, type = 'gulch_shape_block') => add(type, [x, y, z], { scale: [r3(w / 2), r3(h), r3(d / 2)] });
  return { P, add, floor, block };
}

// ================================================================== Clockwork Canyon Dash (course runs toward +Z)
export function clockworkDash() {
  const { P, add, floor, block } = builder('cd');
  // 1. start, a rail crossing with a Rail Rattler, the Signal Arm gate (z -4..22, top 1)
  floor(0, 9, 10, 26);
  add('start', [0, 1, 0]);
  add('signpost', [-3.5, 1, 1.5], { props: { text: 'Clockwork Canyon Dash! Every foe here runs like clockwork: watch one cycle, then go.' } });
  railTurtle(add, { x: -8, y: 1, z: 8, yaw: 90 }).straight(8).straight(8);
  add('gulch_cw_rail_rattler', [-6, 1, 8], { yaw: 90, props: { range: 12, speed: 4 } });
  add('gulch_crossbuck', [5.5, 1, 6], { yaw: 0 });
  add('gulch_cw_signal_arm', [-4.6, 1, 16], { props: { reach: 9, open: 2, closed: 1.5 } });
  add('gulch_nugget', [0, 1.6, 12]); add('gulch_nugget', [0, 1.6, 19]);
  // 2. Spring Jackrabbit bounces you up the 3.5 m ledge (stairs round the side for the careful) (z 22..36, top 1)
  floor(0, 29, 16, 14);
  block(0, 1, 44, 16, 3.5, 16, 'gulch_shape_block');
  add('gulch_cw_spring_jackrabbit', [0, 1, 25], { props: { pads: 3, spacing: 3, order: '012', hop: 0.7, rest: 1 } });
  add('gulch_shape_stairs', [-6.5, 1, 34], { scale: [1.5, 1.75, 2] });
  add('signpost', [3.5, 1, 23], { props: { text: 'Bounce off the jackrabbit while it sits on the last pad.' } });
  add('checkpoint', [3, 4.5, 38]);
  // 3. Mortar Mule rings, then the Gyro Buzzard gap (top 4.5; ledge z 36..52, pit 52..60 with one step, landing 60..)
  add('gulch_cw_mortar_mule', [0, 4.5, 51], { yaw: 180, props: { marks: 3, distance: 7, spacing: 2.5, every: 1.8 } });
  floor(0, 56, 3, 3, 4.5, 2);
  add('gulch_cw_gyro_buzzard', [0, 4.5, 56], { props: { radius: 3, height: 1.4, lap: 4 } });
  add('gulch_nugget', [0, 6, 56]);
  // 4. Stamp Mill (walls force you under it) + the Steam Kettle jump-rope (z 60..80)
  floor(0, 70, 10, 20, 4.5, 3.5);
  block(-5.5, 4.5, 68, 1, 5, 4, 'gulch_shape_wall'); block(5.5, 4.5, 68, 1, 5, 4, 'gulch_shape_wall');
  add('gulch_cw_stamp_mill', [0, 4.5, 68], { props: { count: 4, order: '0213', stepTime: 0.6 } });
  add('gulch_cw_steam_kettle', [0, 4.5, 76], { props: { radius: 4.5, build: 1.6, roll: 1.4 } });
  add('checkpoint', [3.5, 4.5, 79]);
  // 5. Freight Beetle ferry over the drop (pit z 80..96)
  add('gulch_cw_freight_beetle', [0, 4.5, 81.5], { props: { range: 13, speed: 2.4, pause: 1.2 } });
  add('signpost', [-3.5, 4.5, 78.5], { props: { text: 'Ride the freight beetle across. Hop on while it waits at the near mark.' } });
  // 6. Spark Swarm, Bounty Hound, Paddle Patroller, then the star (z 96..118)
  floor(0, 107, 12, 22, 4.5, 3.5);
  add('gulch_cw_spark_swarm', [0, 4.5, 100], { props: { sparks: 5, width: 5, lap: 3 } });
  add('gulch_cw_bounty_hound', [0, 4.5, 108], { yaw: 180, props: { wake: 9, lunge: 8, rest: 1 } });
  add('gulch_cw_paddle_patroller', [-4.5, 4.5, 112], { yaw: 90, props: { shape: 'line', length: 9, speed: 2.2 } });
  add('gulch_cw_vault_tortoise', [3, 4.5, 104], { props: { shape: 'loop', width: 3, depth: 4, speed: 1.2 } });
  add('goal_star', [0, 5.5, 116]);
  for (const [x, z] of [[-7, 2], [7, 14], [-9, 30], [9, 40], [-7, 108], [7, 112]]) add('gulch_hoodoo', [x, x < 0 && z < 40 ? 1 : 4.5, z]);
  add('gulch_canyon_wall', [-10, 1, 20], { yaw: 90 }); add('gulch_canyon_wall', [10, 1, 26], { yaw: -90 });
  return {
    version: 1, name: 'Brasswater Gulch: Clockwork Canyon Dash', franchise: 'gulch',
    settings: { sky: 'sunset', killY: -12, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Dash through Clockwork Canyon to the star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Brasswater Junction (exploration + RPG town)
export function brasswaterJunction() {
  const { P, add, floor, block } = builder('bj');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  const npc = (type, pos, yaw, name, wander = 1, pid) => add(type, pos, { yaw, pid, props: { name, dialogue: NPC_DIALOGUE[type], wander } });
  // ---- TOWN (x -24..24, z -24..24, top 1)
  floor(0, 0, 48, 48);
  add('start', [0, 1, 18], { yaw: 180 });
  add('rpg_signpost', [3, 1, 15], { pid: 'wp_town', yaw: 180, props: { name: 'Brasswater Junction' } });
  add('signpost', [-3, 1, 15], { props: { text: 'Brasswater Junction. Folk with a gold ! have work. Open the journal for quests, bag and map.' } });
  add('rpg_quest_giver', [-4, 1, 6], { yaw: 90, pid: 'g_mayor', props: { name: 'Mayor Hattie Brassbuckle', look: 'noble', style: 'gulch', quest: GULCH_RPG.quests.map((q) => q.id).join(', '), lines: 'The railway WILL come!' } });
  npc('npc_gulch_mayor', [-6, 1, 4], 90, 'Mayor Hattie Brassbuckle', 0);
  npc('npc_gulch_stationmaster', [18, 1, 10], -90, 'Stationmaster Ozias Pike', 1);
  npc('npc_gulch_prospector', [16, 1, -10], -90, 'Old Nell Nuggetts', 1);
  npc('npc_gulch_inventor', [-14, 1, -8], 90, 'Tinker Wren', 0);
  npc('npc_gulch_saloon', [-12, 1, 10], 90, 'Juniper Fizz', 0);
  npc('npc_gulch_kid', [4, 1, -4], 0, 'Pip Rattlesby', 2, 'pip');
  // town dressing + services
  add('gulch_saloon_front', [-18, 1, 10], { yaw: 90 });
  add('mv_gulch_saloon_panel', [-14.2, 1, 15], { yaw: 90 });
  add('rpg_loot_chest', [-18, 1, 18], { yaw: 90, pid: 'ch_saloon', props: { table: 'gulch_strongbox', look: 'wooden', name: 'Saloon stash' } });
  add('gulch_general_store', [-18, 1, -8], { yaw: 90 });
  add('vendor_stall', [-10, 1, -14], { yaw: 0, props: { title: 'Juniper\'s Sarsaparilla & Supplies', stock: 'rpg:heart_tonic:8, rpg:grand_tonic:30' } });
  add('gulch_station_platform', [20, 1, 6], { yaw: 90 });
  add('gulch_water_tank_spout', [20, 1, -4]);
  add('mv_save_station', [8, 1, 10], { props: { name: 'Depot Bench' } }); add('rpg_rest_spot', [10, 1, 12], { props: { name: 'Depot Bench' } });
  add('mv_map_station', [-2, 1, -2], { props: { area: 'all' } });
  add('rpg_stat_shrine', [0, 1, -12], { pid: 'sh_gulch', props: { mode: 'point', stat: 'grit' } });
  add('gulch_wanted_board', [2, 1, 8], { yaw: 180 }); add('gulch_hitch_post', [-8, 1, 14], { yaw: 90 }); add('gulch_water_trough', [-8, 1, 17], { yaw: 90 });
  for (const [x, z] of [[-22, 22], [22, 22], [-22, -22], [12, -22]]) add('gulch_cactus', [x, 1, z]);
  // the bank vault (north-west): Vault Door -> the vault (Golden Spike strongbox + Marshal's Duster)
  block(-16, 1, -24, 1, 5, 10, 'gulch_shape_wall'); block(-4, 1, -24, 1, 5, 10, 'gulch_shape_wall'); block(-10, 1, -29.5, 13, 5, 1, 'gulch_shape_wall');
  add('mv_gulch_vault_door', [-10, 1, -19.5]);
  add('rpg_map_marker', [-10, 1, -24], { props: { name: 'vault', label: 'Old Bank Vault', color: '#d9a53a' } });
  add('rpg_loot_chest', [-13, 1, -27], { yaw: 0, pid: 'ch_vault', props: { table: 'gulch_vault', look: 'iron', name: 'The old vault' } });
  add('mv_gulch_marshal_shrine', [-7, 1, -26]);
  room(-10, 1, -24, 12, 6, 10, 'Old Bank Vault', 'Town', { needs: 'item:gulch_vault_key' });
  // ---- EAST LINE (x 24..64): levelled outlaws squatting on the rails, the mine mouth
  floor(44, 0, 40, 16);
  railTurtle(add, { x: 24, y: 1, z: 0, yaw: 90 }).straight(8).straight(8).straight(8).straight(8).straight(8);
  add('rpg_level_zone', [44, 1, 0], { scale: [2.4, 1, 1], props: { min: 1, max: 3 } });
  add('gulch_tumble_rustler', [36, 1, 3], { props: { $group: 'line' } }); add('gulch_lasso_lad', [44, 1, -3], { props: { $group: 'line' } }); add('gulch_clank_deputy', [52, 1, 2], { props: { $group: 'line', $lvl: 2 } });
  add('gulch_cw_rail_rattler', [40, 1, 0], { yaw: 90, props: { range: 16, speed: 3 } });
  add('gulch_telegraph_line', [44, 1, 7]);
  add('rpg_map_marker', [58, 1, 0], { props: { name: 'mine_mouth', label: 'Mine Mouth', color: '#c8643c' } });
  add('gulch_mine_entrance', [64, 1, 0], { yaw: -90 });
  // the old shaft (north of the mine mouth): Mining Office + the Blasting License, mine bats; Rail Pass hidden here
  floor(56, -22, 16, 28);
  add('gulch_mine_scaffold', [50, 1, -16]); add('gulch_mine_bat', [56, 4, -24]); add('gulch_mine_bat', [60, 4, -30]);
  add('rpg_map_marker', [56, 1, -30], { props: { name: 'mining_office', label: 'Mining Office', color: '#d8432e' } });
  add('mv_gulch_blasting_shrine', [56, 1, -32]);
  add('mv_gulch_rail_pass', [62, 1, -32]);
  add('mv_gulch_rotten_boards', [52, 1, -30]);
  room(56, 1, -22, 16, 8, 28, 'Old Shaft', 'Mine');
  // the Rockfall -> valve hall (Steamjack Rig) -> Steam Valve gate -> key ledge (Vault Key)
  floor(84, 0, 32, 16);
  block(70, 1, -6, 1, 6, 4, 'gulch_shape_wall'); block(70, 1, 6, 1, 6, 4, 'gulch_shape_wall');
  add('mv_gulch_rockfall', [70, 1, 0], { yaw: 90 });
  add('rpg_map_marker', [82, 1, 0], { props: { name: 'valve_hall', label: 'Valve Hall', color: '#d9a53a' } });
  add('mv_gulch_steamjack_shrine', [86, 1, 0]);
  add('gulch_cw_steam_kettle', [80, 1, 4], { props: { radius: 4, build: 2, roll: 1.4 } });
  add('gulch_boiler', [94, 1, -4]); add('gulch_steam_pipe', [92, 1, 5]);
  room(84, 1, 0, 30, 10, 16, 'Valve Hall', 'Mine', { needs: 'ability:gulch_blasting' });
  floor(84, -18, 12, 20, 1);
  block(78, 1, -8.5, 4, 6, 1, 'gulch_shape_wall'); block(90, 1, -8.5, 4, 6, 1, 'gulch_shape_wall');
  add('mv_gulch_steam_valve', [84, 1, -8.5]);
  block(84, 1, -24, 6, 3, 6);
  add('gulch_cw_spring_jackrabbit', [84, 1, -14], { yaw: 180, props: { pads: 2, spacing: 3, order: '01', hop: 0.8, rest: 1.4 } });
  add('rpg_map_marker', [84, 4, -24], { props: { name: 'key_ledge', label: 'Key Ledge', color: '#ffd84a' } });
  add('mv_gulch_vault_key', [84, 4, -25]);
  add('mv_gulch_canteen_vessel', [80, 1, -26]);
  room(84, 1, -18, 12, 8, 20, 'Key Ledge', 'Mine', { needs: 'ability:gulch_steamjack' });
  // ---- RAIL YARD (south, behind the Rail Gate): Ticket Inspector Gage + a strongbox
  floor(0, 38, 28, 28);
  block(-8, 1, 24.5, 12, 4, 1, 'gulch_shape_wall'); block(8, 1, 24.5, 12, 4, 1, 'gulch_shape_wall');
  add('mv_gulch_rail_gate', [0, 1, 24.5]);
  add('gulch_inspector_gage', [0, 1, 47], { yaw: 180, props: { $group: 'yard', $lvl: 3, $rank: 'elite', arena: 10, dropStar: false } });
  add('gulch_engine_shed', [-8, 1, 44], { yaw: 90 }); add('gulch_freight_crate', [8, 1, 34]); add('gulch_freight_crate', [9, 1, 36]);
  add('rpg_loot_chest', [8, 1, 46], { yaw: -90, pid: 'ch_yard', props: { table: 'gulch_strongbox', look: 'iron', name: 'Yard strongbox' } });
  room(0, 1, 38, 28, 10, 28, 'Rail Yard', 'Town', { needs: 'item:gulch_rail_pass' });
  // ---- WEST: the jailhouse Marshal's Seal -> the last stretch of line and the Overland Juggernaut
  block(-24.5, 1, -8, 1, 5, 14, 'gulch_shape_wall'); block(-24.5, 1, 8, 1, 5, 14, 'gulch_shape_wall');
  add('mv_gulch_marshal_seal', [-24.5, 1, 0], { yaw: 90 });
  floor(-56, 0, 60, 36);
  add('rpg_level_zone', [-56, 1, 0], { scale: [3.6, 1.2, 2.2], props: { min: 4, max: 6 } });
  add('gulch_steam_hog', [-34, 1, 6], { props: { $group: 'spike' } }); add('gulch_sharpshooter', [-40, 1, -8], { props: { $group: 'spike' } });
  add('gulch_cw_bounty_hound', [-44, 1, 4], { yaw: 90, props: { wake: 10 } });
  add('rpg_map_marker', [-60, 1, 0], { props: { name: 'last_stretch', label: 'The Last Stretch', color: '#7a4a2a' } });
  add('gulch_overland_juggernaut', [-66, 1, 0], { yaw: 90, props: { $group: 'spike', $lvl: 6, $rank: 'boss', $loot: 'boss', arena: 16, dropStar: false } });
  railTurtle(add, { x: -80, y: 1, z: -12, yaw: 0 }).straight(8).straight(8).straight(8);
  add('goal_star', [-80, 2.5, 0]);
  room(-56, 1, 0, 60, 14, 36, 'The Last Stretch', 'Line', { needs: 'ability:gulch_marshal' });
  room(0, 1, 0, 48, 10, 48, 'Brasswater Junction', 'Town');
  room(44, 1, 0, 40, 10, 16, 'East Line', 'Line');
  return {
    version: 1, name: 'Brasswater Gulch: Brasswater Junction', franchise: 'gulch',
    settings: { sky: 'sunset', killY: -12, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Drive the Golden Spike: stop the Overland Juggernaut at the end of the line' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { Town: 'Brasswater Junction', Line: 'The Brasswater Line', Mine: 'Nuggetts Mine' } }, rpg: GULCH_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}

// a rounded-rectangle rail loop: straights along Z of length L at x = x0 and x0 + 2R, joined by two U-turns (left turns)
function railLoop(add, x0, y, z0, L, R) { const t = railTurtle(add, { x: x0, y, z: z0, yaw: 0 }); t.straight(L).curve('left', R).curve('left', R).straight(L).curve('left', R).curve('left', R); return t; }

// ================================================================== The 4:15 Strongbox Run (train heist)
export function strongboxRun() {
  const { P, add, floor } = builder('sr');
  floor(12, 16, 72, 72);
  railLoop(add, 0, 1, 0, 32, 12);
  add('start', [-6, 1, 6], { yaw: 90 });
  add('signpost', [-8, 1, 4], { props: { text: 'The 4:15 carries the Iron Baron\'s strongbox. Board it, beat the crew, crack the strongbox car (3 hits or a blast)!' } });
  add('gulch_station_platform', [-3.6, 1, 14], { yaw: 90 });
  add('gulch_block_signal', [-2, 1, 26], { props: { channel: 'S', cycle: 18, red: 0.3 } });
  add('gulch_steam_train', [0, 1, 20], { props: { cars: 'TBSPF', speed: 6, wait: 2, stop: 'S', crew: 'gulch_clank_deputy, gulch_lasso_lad, -, gulch_sharpshooter, gulch_tumble_rustler', heist: 'H' } });
  add('gulch_water_crane', [26.5, 1, 16], { yaw: -90 });
  add('gulch_crossbuck', [-2, 1, -14]);
  add('gulch_cw_gyro_buzzard', [12, 1, 16], { props: { radius: 6, height: 5, lap: 6 } });
  add('gulch_coal_tipple', [30, 1, 4], { yaw: -90 });
  add('gulch_rock_arch', [12, 1, 44]); add('gulch_rail_tunnel', [24, 1, 16]);
  for (const [x, z] of [[-14, -10], [40, 30], [-14, 40], [40, -10], [10, 16]]) add('gulch_hoodoo', [x, 1, z]);
  add('gulch_telegraph_line', [-10, 1, 20], { yaw: 90 });
  add('goal_star', [-8, 2, 30]);
  return {
    version: 1, name: 'Brasswater Gulch: The 4:15 Strongbox Run', franchise: 'gulch',
    settings: { sky: 'sunset', killY: -12, timeLimit: 0, gravity: 1, objectives: [{ type: 'flag', tag: 'gulch_heist', count: 1, label: 'Crack the strongbox on the moving 4:15' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Brasswater Freight Co. (delivery tycoon)
export function freightCompany() {
  const { P, add, floor } = builder('fc');
  floor(12, 16, 72, 72);
  railLoop(add, 0, 1, 0, 32, 12);
  add('start', [12, 1, 16], { yaw: 0 });
  add('signpost', [10, 1, 14], { props: { text: 'Brasswater Freight Co.: load ore at the mines (west), sell it at the depot (east), buy upgrades at the offices. 600 cash wins.' } });
  for (const z of [4, 16, 28]) add('gulch_ore_mine', [-6.5, 1, z], { yaw: 90, props: { every: 4, start: 1 } });
  add('gulch_freight_depot', [30.5, 1, 16], { yaw: -90, props: { price: 25 } });
  add('gulch_company_office', [8, 1, 30], { yaw: 180, props: { upgrade: 'wagon', cost: 50 } });
  add('gulch_company_office', [12, 1, 30], { yaw: 180, props: { upgrade: 'mine', cost: 60 } });
  add('gulch_company_office', [16, 1, 30], { yaw: 180, props: { upgrade: 'price', cost: 80 } });
  add('gulch_company_office', [12, 1, 3], { yaw: 0, props: { upgrade: 'train', cost: 150, max: 1, channel: 'T' } });
  add('gulch_steam_train', [0, 1, 10], { props: { cars: 'TBFB', speed: 5, wait: 1, run: 'T' } });
  add('gulch_water_crane', [26.5, 1, 4], { yaw: -90 });
  add('gulch_ore_heap', [-14, 1, 16]); add('gulch_engine_shed', [12, 1, -16], { yaw: 90 });
  add('gulch_loading_ramp', [-3.2, 1, 22], { yaw: 90 }); add('gulch_loading_ramp', [27.2, 1, 22], { yaw: -90 });
  for (const [x, z] of [[-16, -8], [40, 40], [-16, 44], [40, -8]]) add('gulch_cactus', [x, 1, z]);
  return {
    version: 1, name: 'Brasswater Gulch: Brasswater Freight Co.', franchise: 'gulch',
    settings: { sky: 'day', killY: -12, timeLimit: 0, gravity: 1, kits: { mode: true } },
    // the mode kit (Wave 4K) runs the game: score target 600 on the rule counter `cash` (the same counter the depot pays into)
    ext: { v: 3, mode: { win: 'score', target: 600, time: 0, scoreVar: 'cash', currency: 'cash', title: 'Brasswater Freight Co.' },
      vars: { cash: { value: 0 }, cargo: { value: 0, hud: { label: 'Crates', icon: 'items' } }, cargoMax: { value: 3 } } },
    parts: P,
  };
}
