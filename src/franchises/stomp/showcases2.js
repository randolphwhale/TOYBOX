// stomp Wave 4 showcases (built lazily):
//   rooftopRushHour()  "Rooftop Rush Hour": a TIGHT linear course run by the clockwork city (convoy crossing held by a Crossing Warden,
//                      Lift-Bot cradles up a facade, a Semaphore Gantry over a narrow roof, a Wrecking Pendulum over the alley gap,
//                      Missile Metronome reticles, a Pigeon Loop and a Steam Roller lane). Two checkpoints; the goal on the last roof.
//   downtownSandbox()  "Downtown Sandbox": an OPEN, ability-gated exploration hub on the quest kit + the RPG kit (townsfolk, branching
//                      talks, the quest chain "Two Sides of the Boulevard"). Hub plaza -> pencil bridge west to Ottoline's lab
//                      (Pocket Charm; the drain pipe is the tiny shortcut home; a dollhouse secret) -> awning bounce north to the
//                      water-tower roof (Kaiju Heart) -> Brittle Facade south-east (Corps Keycard) -> Corps barrier east -> Gridlock in
//                      the plaza (Key to the City) -> City Hall door -> the roof bell and the goal star.
//   rampageArena()     "Rampage Arena": the SCORE-ATTACK signature genre on the mode kit (level.ext.mode: Score attack, 2:00, combo,
//                      bronze / silver / gold medals). Zip into the Monster Suit, wreck toy blocks, Corps units and traffic; Size-Ray
//                      Arches grow you to Titan; Rebuild Crews put buildings back; the Rampage Clock is the stadium scoreboard.
import { trainer } from './npcs.js';
import { DIALOGUES, STOMP_RPG } from './npcs.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // shape block (2 x 1 x 2, origin at its base centre) stretched to w x h x d, base at y
  const block = (x, y, z, w, h, d, style = 'stomp_asphalt') => add('stomp_shape_block', [x, y, z], { scale: [r3(w / 2), r3(h), r3(d / 2)], props: { style } });
  // floor whose TOP is at y = top
  const floor = (x, z, w, d, top = 1, h = 1, style) => block(x, top - h, z, w, h, d, style);
  return { P, add, block, floor };
}

// ================================================================== Rooftop Rush Hour (course runs toward +Z)
export function rooftopRushHour() {
  const { P, add, block, floor } = builder('rr');
  // 1. street + convoy crossing (z -4..22): the Crossing Warden holds STOP (channel A) and the convoy halts; or ride the bus roofs
  floor(0, 9, 16, 26);
  add('start', [0, 1, -2]);
  add('signpost', [-3.5, 1, 0], { props: { text: 'Rooftop Rush Hour! The whole city runs to a timetable: watch one cycle, then go.' } });
  add('stomp_rush_convoy', [-20, 1, 14], { yaw: 90, props: { shape: 'line', length: 40, mix: 'cb.tb.', gap: 6, speed: 5, stopChannel: 'A' } });
  add('stomp_crossing_warden', [6.5, 1, 11], { yaw: -90, props: { reach: 2.5, hold: 3, rest: 3, channel: 'A' } });
  add('signpost', [3.5, 1, 8.5], { props: { text: 'Cross while the Warden holds STOP, or hop along the bus roofs.' } });
  for (const z of [4, 6, 8]) add('coin', [0, 1.6, z]);
  block(-7.5, 1, 20, 1, 1.2, 4, 'stomp_concrete'); block(7.5, 1, 20, 1, 1.2, 4, 'stomp_concrete');
  // 2. Lift-Bot cradles up the facade (z 24..28) onto the first roof (top 7.5)
  floor(0, 25, 10, 6);
  add('stomp_liftbot_stack', [0, 1, 26.2], { props: { count: 3, spacing: 2.6, travel: 6, period: 5 } });
  block(0, 1, 34, 6, 6.5, 10, 'stomp_plaster'); // roof 1: x -3..3, z 29..39, top 7.5
  add('signpost', [3.6, 1, 23], { props: { text: 'Ride a cradle up. Neighbours move in opposite directions.' } });
  add('checkpoint', [0, 7.5, 30.5]);
  // 3. Semaphore Gantry over the narrow roof: arms drop in the order 0 2 1 3
  add('stomp_semaphore_gantry', [-2.5, 7.5, 35], { yaw: 90, props: { arms: 3, spacing: 2.4, reach: 5, pattern: '021', stepTime: 0.7 } });
  // 4. alley gap guarded by the Wrecking Pendulum (z 39..42.5), roof 2 (z 42.5..48, top 7.5)
  add('stomp_wrecking_pendulum', [0, 7.5, 40.75], { props: { chain: 6, arc: 50, period: 3.6, breaks: false } });
  block(0, 1, 45.25, 6, 6.5, 5.5, 'stomp_plaster');
  add('coin', [0, 9, 40.75]);
  // 5. Missile Metronome lobbing at three reticles across roof 3 (z 51..61); gap 48..51
  block(0, 1, 56, 8, 6.5, 10, 'stomp_plaster');
  add('stomp_missile_metronome', [0, 7.5, 68], { yaw: 180, props: { marks: 3, distance: 11, spacing: 2.5, every: 1.2, flight: 1.1 } });
  add('signpost', [3.5, 7.5, 52], { props: { text: 'Missiles land on the glowing reticles, in order. Run between them.' } });
  // roof 4 (z 61..71) with the launcher, the checkpoint and a Pigeon Loop over the far edge
  block(0, 1, 66, 8, 6.5, 10, 'stomp_concrete');
  add('checkpoint', [-2.5, 7.5, 63]);
  add('stomp_pigeon_loop', [0, 7.5, 70], { props: { radius: 3.5, period: 7, perches: 4, altitude: 2 } });
  add('stomp_neon_sign', [3, 7.5, 70.5], { yaw: 180 });
  // 6. drop off the roof into the Steam Roller lane (z 71..97): the roller ping-pongs ACROSS the walkway
  floor(0, 84, 8, 26);
  floor(0, 84, 22, 6);
  add('stomp_steam_roller', [-10, 1, 84], { yaw: 90, props: { range: 20, speed: 3, pause: 0.6 } });
  add('signpost', [3, 1, 76], { props: { text: 'Steam Roller crossing! Only a Titan can stop it. Dash across behind it.' } });
  for (const z of [80, 90, 92]) add('coin', [0, 1.6, z]);
  // 7. goal roof: a two-step climb on Bottle-Cap stones and the star
  add('stomp_bottle_cap_stones', [0, 1, 96], { yaw: 90 });
  block(0, 1, 102, 6, 1.4, 6, 'stomp_plaster');
  add('goal_star', [0, 2.4, 103]);
  for (const [x, z] of [[-9, 2], [9, 6], [-9, 26], [9, 28]]) add('stomp_lamp_post', [x, 1, z]);
  for (const [x, z] of [[-14, 30], [14, 36], [-14, 56], [14, 62]]) add('stomp_skyscraper', [x, 0, z]);
  return {
    version: 1, name: 'Big Stomp Boulevard: Rooftop Rush Hour', franchise: 'stomp',
    settings: { sky: 'day', killY: -8, timeLimit: 0, gravity: 1, bpm: 120, music: 'stomp', objectives: [{ type: 'reach_goal', label: 'Cross the clockwork city and grab the star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Downtown Sandbox (quest kit + RPG kit)
export function downtownSandbox() {
  const { P, add, block, floor } = builder('ds');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  const npc = (type, pos, yaw, name, dialogue, wander = 1) => add(type, pos, { yaw, props: { name, dialogue, wander } });
  // ---- HUB plaza (x -16..16, z -16..16, top 1)
  floor(0, 0, 32, 32, 1, 1, 'stomp_concrete');
  add('start', [0, 1, -12]);
  add('signpost', [3, 1, -12], { props: { text: 'Downtown! Talk to folk with a gold ! over their heads. Shrink, grow and find the keys of the city.' } });
  add('mv_save_station', [-3, 1, -13], { props: { name: 'Bus Shelter Save' } });
  add('mv_map_station', [5, 1, -14], { props: { area: 'all' } });
  room(0, 1, 0, 32, 12, 32, 'Boulevard Plaza', 'Downtown');
  add('stomp_fountain_plaza', [0, 1, 2]);
  npc('stomp_npc_mayor', [-4, 1, -6], 30, 'Mayor Plumtree', 'mayor_talk', 0);
  npc('stomp_npc_sergeant', [11, 1, 3], -90, 'Sergeant Sparkplug', 'sergeant_talk', 0);
  npc('stomp_npc_fan', [-8, 1, 7], 90, 'Kiko the Kaiju Fan', 'kiko_talk', 2);
  npc('stomp_npc_benny', [5, 1, -7], -30, 'Benny the Bus Driver', 'benny_talk', 0);
  npc('stomp_npc_dot', [11, 1, -11], -60, 'Dot Girder', 'dot_talk', 1);
  npc('stomp_npc_ottoline', [-12, 1, -9], 90, 'Dr. Ottoline Minim-Vale', 'ottoline_talk', 0);
  add('stomp_bus_stop', [6, 1, -10.5], { yaw: 180 });
  add('stomp_construction_scaffold', [13, 1, -13.5], { yaw: 0 });
  add('rpg_map_marker', [13, 7, -13.5], { props: { name: 'crane_top', label: 'Crane Top', color: '#ffd23f' } });
  { const t = trainer([13, 1, 12], -135); add(t.type, t.pos, { yaw: t.yaw, props: t.props }); }
  add('vendor_stall', [-12, 1, 12], { yaw: 135, props: { title: 'Corner Shop', stock: 'rpg:heart_tonic:8, rpg:fuse_bomb:10, rpg:grand_tonic:30' } });
  for (const [x, z] of [[-15, -15], [15, 15], [-15, 0], [15, -2]]) add('stomp_lamp_post', [x, 1, z]);
  add('stomp_news_kiosk', [-6, 1, 12], { yaw: 180 }); add('stomp_park_bench', [3, 1, 8], { yaw: 180 }); add('stomp_mailbox', [-2, 1, -9]);
  // ---- WEST: the storm canal (x -24..-16) and Ottoline's lab island (x -44..-24). Pencil bridge north; drain pipe south (tiny shortcut)
  floor(-20, 0, 8, 32, -2, 1, 'stomp_concrete');
  add('stomp_pencil_bridge', [-20, 0.2, 10]);
  add('signpost', [-14, 1, 11], { props: { text: 'Ottoline\'s lab: over the pencil bridge. Small folk can take the drain pipe.' } });
  // the culvert: a low covered bridge (1 m clearance) behind the drain-pipe gate: the tiny shortcut home
  block(-20, 0, -6, 8, 1, 4, 'stomp_concrete'); block(-20, 1, -8.25, 8, 2.5, 0.5, 'stomp_plaster'); block(-20, 1, -3.75, 8, 2.5, 0.5, 'stomp_plaster'); block(-20, 2, -6, 8, 1.5, 5, 'stomp_plaster');
  add('mv_stomp_drain_pipe', [-15.6, 1, -6], { yaw: 90 });
  add('stomp_matchbox_stair', [-18, -2, -12], { yaw: 90 });
  floor(-34, 0, 20, 32, 1, 1, 'stomp_parkgrass');
  room(-34, 1, 0, 20, 12, 32, 'Minim Lab Lawn', 'Lab');
  add('rpg_map_marker', [-32, 1, -6], { props: { name: 'lab', label: 'Ottoline\'s Lab', color: '#d08cff' } });
  add('mv_stomp_pocket_charm', [-30, 1, -10]);
  add('signpost', [-27, 1, -12], { props: { text: 'Pocket Charm: stand still and hold {crouch} to shrink. Tiny, you fit drain pipes and dollhouse doors.' } });
  add('stomp_dollhouse', [-36, 1, 6], { yaw: 90, props: { w: 6, h: 5, d: 6, tinyDoor: true } });
  add('mv_stomp_hotdog_heart', [-36, 1.2, 6]);
  add('stomp_size_ray_arch', [-38, 1, -6], { yaw: 90, props: { to: 'tiny', duration: 25 } });
  add('stomp_grow_gnat', [-30, 1, 10]);
  // ---- NORTH: awning bounce up to the water-tower roof (Kaiju Heart)
  floor(0, 22, 20, 12, 1, 1, 'stomp_concrete');
  add('stomp_awning_row', [0, 1, 24.7], { yaw: 180, props: { count: 4, spacing: 3, period: 3, bounce: 14 } });
  block(0, 1, 31, 14, 7, 12, 'stomp_plaster'); // roof top 8 (z 25..37)
  add('stomp_water_tower', [3, 8, 32]);
  add('mv_stomp_kaiju_heart', [-3, 8, 31]);
  add('rpg_map_marker', [-3, 8, 31], { props: { name: 'water_tower', label: 'Water Tower', color: '#5fd35a' } });
  add('signpost', [6, 1, 19], { props: { text: 'Bounce up the awnings as they roll out. The roof holds a Kaiju Heart.' } });
  room(0, 1, 26, 20, 14, 20, 'Awning Street', 'North');
  // ---- SOUTH-EAST: the Corps depot behind a Brittle Facade (Kaiju Heart or a Big hero) -> Corps Keycard
  block(10, 1, -22, 12, 4, 0.6, 'stomp_plaster'); block(-6, 1, -22, 12, 4, 0.6, 'stomp_plaster');
  add('stomp_brittle_facade', [2, 1, -22], { props: { w: 4, h: 4, needs: 'big' } });
  floor(2, -25, 20, 18, 1, 1, 'stomp_concrete');
  add('mv_stomp_corps_keycard', [2, 1, -30]);
  add('stomp_corps_depot', [-5, 1, -30]); add('stomp_corps_trooper', [7, 1, -29]); add('stomp_size_ray_arch', [-14, 1, -18], { yaw: 0, props: { to: 'big', duration: 15 } });
  add('signpost', [-8, 1, -19], { props: { text: 'Cracked shop front: too strong for toy-size you. Grow Big (the arch) or carry a Kaiju Heart.' } });
  room(2, 1, -28, 20, 10, 12, 'Corps Depot', 'Downtown');
  // ---- EAST: Corps barrier -> Gridlock plaza (x 18..46): the jam, its signal boxes, the Key to the City
  block(17, 1, -9.5, 2, 5, 15, 'stomp_plaster'); block(17, 1, 9.5, 2, 5, 15, 'stomp_plaster'); floor(17, 0, 2, 4, 1, 1, 'stomp_concrete');
  add('mv_stomp_corps_barrier', [17, 1, 0], { yaw: 90 });
  floor(32, 0, 28, 28, 1, 1, 'stomp_asphalt');
  room(32, 1, 0, 28, 14, 28, 'Gridlock Plaza', 'East');
  add('rpg_map_marker', [28, 1, 0], { props: { name: 'plaza', label: 'Gridlock Plaza', color: '#ff8a3d' } });
  add('stomp_boss_gridlock', [36, 1, 0], { yaw: -90, props: { $group: 'boss', $lvl: 3 } });
  add('mv_stomp_city_seal', [42, 1, 8]);
  add('mv_stomp_anvil_drop', [42, 1, -8]);
  for (const [x, z] of [[24, 10], [24, -10], [40, 11]]) add('stomp_parked_car', [x, 1, z], { yaw: 90 });
  add('rpg_level_zone', [32, 1, 0], { scale: [2.8, 1, 2.8], props: { min: 2, max: 4 } });
  // ---- NORTH-WEST: City Hall (door needs the Key to the City) -> stairs -> roof bell + goal star
  // City Hall (x -16..-4, z 16..28): hollow hall, walls 9 m; the door needs the Key to the City; cradles up to the roof deck
  block(-10, 1, 27.5, 12, 9, 1, 'stomp_plaster'); block(-15.5, 1, 22, 1, 9, 12, 'stomp_plaster'); block(-4.5, 1, 22, 1, 9, 12, 'stomp_plaster');
  block(-13.75, 1, 16.5, 4.5, 9, 1, 'stomp_plaster'); block(-6.25, 1, 16.5, 4.5, 9, 1, 'stomp_plaster'); block(-10, 5, 16.5, 3, 5, 1, 'stomp_plaster');
  add('mv_stomp_city_hall_door', [-10, 1, 16.5], { props: { name: 'City Hall' } });
  add('rpg_map_marker', [-10, 1, 14], { props: { name: 'city_hall', label: 'City Hall', color: '#ffd23f' } });
  add('stomp_liftbot_stack', [-10, 1, 21.5], { props: { count: 3, spacing: 2.6, travel: 8, period: 6 } });
  block(-10, 9, 25, 10, 1, 4, 'stomp_plaster');
  add('rpg_map_marker', [-10, 10, 25], { props: { name: 'bell', label: 'Boulevard Bell', color: '#ffffff' } });
  add('goal_star', [-10, 10, 25.5]);
  add('mv_stomp_billboard_wall', [-15.7, 1, 4], { yaw: 90 });
  add('rpg_loot_chest', [-18.5, 1, 4], { yaw: 90, pid: 'ds_chest', props: { table: 'stomp_vault', look: 'iron', name: 'Hidden city vault' } });
  return {
    version: 1, name: 'Big Stomp Boulevard: Downtown Sandbox', franchise: 'stomp',
    settings: { sky: 'day', killY: -12, timeLimit: 0, gravity: 1, music: 'stomp', objectives: [{ type: 'reach_goal', label: 'Unite both sides of the boulevard: ring the bell on City Hall' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { Downtown: 'Downtown', Lab: 'Minim Lab', North: 'Awning Street', East: 'Gridlock Plaza' } }, rpg: STOMP_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}

// ================================================================== Rampage Arena (mode kit: score attack)
export function rampageArena() {
  const { P, add, block, floor } = builder('ra');
  floor(0, 0, 76, 62, 1, 1, 'stomp_asphalt');
  add('start', [0, 1, -24]);
  add('stomp_monster_suit', [0, 1, -19]);
  add('signpost', [3, 1, -23], { props: { text: 'RAMPAGE ARENA! Zip into the suit ({action}), wreck everything, chain hits for combos. Gold at 1500.' } });
  add('stomp_rampage_clock', [0, 1, 29], { yaw: 180, scale: [2, 2, 2], props: { target: 1500, time: 120, start: 'level', winLevel: false, loseRestarts: false } });
  // arena wall: Corps barriers and stands
  for (const s of [-1, 1]) { block(s * 30.5, 1, 0, 1, 2, 62, 'stomp_concrete'); block(0, 1, s * 30.5, 62, 2, 1, 'stomp_concrete'); }
  for (const [x, z, yaw] of [[-34, 0, 90], [34, 0, -90]]) add('kart_grandstand', [x, 1, z], { yaw, props: { length: 40 } });
  // blocks of toy town: houses, shops, apartments, towers in a grid, with streets between
  const kinds = ['stomp_toy_house', 'stomp_corner_shop', 'stomp_toy_cottage', 'stomp_apartment', 'stomp_floor_block', 'stomp_gas_station', 'stomp_office_tower', 'stomp_corps_depot'];
  let k = 0;
  for (const x of [-20, -10, 10, 20]) for (const z of [-8, 2, 12, 22]) { add(kinds[k % kinds.length], [x, 1, z], { yaw: (k % 4) * 90, props: { respawn: 25 } }); k++; }
  for (let i = 0; i < 3; i++) add('stomp_floor_block', [0, 1 + i * 2, 16], { props: { respawn: 25 } });
  // traffic and Corps: crushable points
  add('stomp_rush_convoy', [0, 1, 7], { props: { shape: 'loop', width: 44, depth: 30, mix: 'ctcb', gap: 7, speed: 4 } });
  add('stomp_corps_tank', [-15, 1, -14]); add('stomp_corps_tank', [15, 1, -14]); add('stomp_corps_trooper', [-5, 1, -10]); add('stomp_corps_trooper', [5, 1, -10]);
  add('stomp_missile_battery', [0, 1, 26]); add('stomp_jet_wing', [0, 1, 0], { props: { height: 12, radius: 16 } });
  // undoers + scale toys
  add('stomp_rebuild_crew', [-15, 1, 6]); add('stomp_rebuild_crew', [15, 1, 18]);
  add('stomp_bubblegum_blob', [0, 1, -4]);
  add('stomp_size_ray_arch', [-25, 1, -20], { yaw: 45, props: { to: 'titan', duration: 15 } });
  add('stomp_size_ray_arch', [25, 1, -20], { yaw: -45, props: { to: 'big', duration: 20 } });
  add('stomp_demolition_charge', [-25, 1, 25]); add('stomp_demolition_charge', [25, 1, 25]);
  return {
    version: 1, name: 'Big Stomp Boulevard: Rampage Arena', franchise: 'stomp',
    settings: { sky: 'sunset', killY: -10, timeLimit: 0, gravity: 1, music: 'stomp', objectives: [], objectiveMode: 'all' },
    ext: { v: 3, mode: { win: 'best', time: 120, medals: [500, 1000, 1500], combo: { on: true, window: 3, max: 5 }, scoreVar: 'Score', title: 'Rampage Arena' } },
    parts: P,
  };
}
