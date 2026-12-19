// tide Wave 4 showcases (built lazily, all on a real sea: water_sea + a seabed under everything):
//   riggingRace()      "Rigging Race": a TIGHT linear course run by the twelve clockwork foes and moving ships: shoal wheel and urchin
//                      lane on the quay, a ferry ship across open water, clam stepping stones under a bobber mine, a moray gate in
//                      the sea wall, reef-ray platforms, anchor drops on the long pier, the rigging monkey and cannon crew on the
//                      galleon dock, puffer buoys, a bellows jelly field and a wake-shark chase to the star.
//   brinebeardLagoon() "Brinebeard Lagoon": an OPEN sailing world with islands on the quest kit (ability + item gated, tide rising and
//                      falling): Harbour Isle hub (Tidefins, boats, save, map) -> Gull Cay (Gullwing cape, gull gap -> brass compass)
//                      -> Wreck Reef (Pearl Diver suit, air pockets, breath gate -> pearl key, depth hatch -> ticket) -> Kelp Isle
//                      (kelp curtain, low-tide gate -> ticket) -> Fog Bank (fog seal -> ticket + Bosun Barnaby) -> harbour gate
//                      (3 tickets) -> the Drowned Dreadnought -> pearl door -> star. Two ships sail the lagoon; townsfolk talk.
//   brinebeardRegatta() "Brinebeard Regatta": the signature BOAT RACE: a Grand Circuit laid on the open sea (start gate + 8 race
//                      rings round the islands), five Regatta Rival skippers, you start aboard the Regatta Cutter.
//   moonPearlHarbour() "Brinebeard Harbour: The Moon Pearl": the RPG village (townsfolk dialogue trees, quest chain, loot, levels).
import { DIALOGUES, TIDE_RPG } from './town.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // sand ground (tide_beach_floor is 8 x 1 x 8, origin at its base) whose TOP is at y = top, h metres thick
  const floor = (x, z, w, d, top = 1, h = 1) => add('tide_beach_floor', [x, top - h, z], { scale: [r3(w / 8), h, r3(d / 8)] });
  // plank dock (tide_dock_planks is 4 x 1 x 4) whose top is at y = top
  const dock = (x, z, w, d, top = 1.4, yaw = 0) => add('tide_dock_planks', [x, top - 1, z], { yaw, scale: [r3(w / 4), 1, r3(d / 4)] });
  return { P, add, floor, dock };
}
const sea = (add, cx, cz, w, d, bed = -7, o = {}) => { add('tide_seabed_floor', [cx, bed - 1, cz], { scale: [r3(w / 10), 1, r3(d / 10)] }); add('water_sea', [cx, o.y ?? 0, cz], { props: { tint: '#1fa6a8', surface: o.surface || 'ripple', tideAmp: o.amp || 0, tidePeriod: o.period || 40 } }); };

// ================================================================== Rigging Race (course runs toward +Z; quay tops at y = 1.4)
export function riggingRace() {
  const { P, add, floor, dock } = builder('rr');
  const Q = 1.4; // quay top = ship deck height on a sea at y 0
  sea(add, 0, 110, 90, 260, -6);
  // 1. quay start: shoal wheel and urchin lane (z 0..22)
  floor(0, 9, 16, 22, Q, 7.4);
  add('start', [0, Q, 0]);
  add('signpost', [-3, Q, 1.5], { props: { text: 'Rigging Race! Every foe here runs like clockwork: watch one cycle, then go.' } });
  add('tide_shoal_wheel', [0, Q + 0.6, 9], { props: { count: 10, gaps: '0,1', radius: 3.5, spin: 3 } });
  add('tide_urchin_roller', [-6, Q, 17], { yaw: 90, props: { shape: 'line', length: 12, speed: 3 } });
  add('tide_barrel_stack', [6, Q, 4]); add('tide_lobster_pots', [-6, Q, 3]); add('tide_pier_post', [7.5, Q, 19.5]); add('tide_pier_post', [-7.5, Q, 19.5]);
  // 2. ferry ship across open water (z 20..46): it docks at each end, ride it over
  add('tide_sailing_ship', [0, 0, 27], { props: { shape: 'line', length: 14, speed: 3, pause: 2.5, colour: 'teal' } });
  add('signpost', [3.5, Q, 19], { props: { text: 'Wait for the ferry, then hop aboard.' } });
  floor(0, 52, 14, 12, Q, 7.4);
  add('checkpoint', [0, Q, 50]);
  // 3. clam stepping stones under a bobber mine, then the moray gate in the sea wall (z 58..82)
  add('tide_clam_row', [0, 0.2, 60], { props: { count: 5, spacing: 2.6, open: 1.6, shut: 1.2, wave: 0.5 } });
  add('tide_bobber_mine', [2.5, 1.2, 66], { props: { range: 3, period: 3 } });
  floor(0, 78, 14, 8, Q, 7.4);
  add('tide_sea_wall', [-5, Q, 80], { scale: [0.75, 1, 1] }); add('tide_sea_wall', [5, Q, 80], { scale: [0.75, 1, 1] });
  add('tide_moray_gate', [0, Q, 80], { yaw: 90, props: { reach: 3, out: 1, rest: 1.8 } });
  add('tide_glow_anemone', [-6, Q, 76]); add('tide_glow_anemone', [6, Q, 76]);
  // 4. reef rays carry you over the shoals (z 82..104)
  add('tide_reef_ray', [-2, 0.9, 84], { props: { shape: 'line', length: 16, speed: 3 } });
  add('tide_reef_ray', [2, 0.9, 100], { yaw: 180, props: { shape: 'line', length: 16, speed: 3, phase: 0.5 } });
  add('tide_brain_coral_dome', [-9, -6, 94]); add('tide_tube_sponge', [8, -6, 90]); add('tide_coral_shelf', [9, -6, 98]);
  // 5. long pier: anchor drops overhead, puffer buoys alongside (z 104..132)
  dock(0, 118, 6, 28, Q);
  for (const [z, ph] of [[110, 0], [117, 0.33], [124, 0.66]]) add('tide_anchor_drop', [0, Q + 6, z], { props: { hang: 2, rest: 1.5, winch: 2, phase: ph } });
  add('tide_puffer_buoy', [-4.5, 0.2, 114], { props: { calm: 2, puff: 1.5 } }); add('tide_puffer_buoy', [4.5, 0.2, 122], { props: { calm: 2, puff: 1.5, phase: 0.5 } });
  add('tide_mooring_barrel', [-5, -3, 128], { props: { chain: 4 } });
  // 6. galleon dock: the rigging monkey on the mast and the cannon crew lobbing at the lane (z 132..158)
  floor(0, 145, 16, 26, Q, 7.4);
  add('checkpoint', [0, Q, 134]);
  add('tide_mast_sail', [-5, Q, 142]); add('tide_rigging_monkey', [-5, Q, 142.8], { props: { height: 6, speed: 2, pause: 1 } });
  add('tide_cannon_crew', [7, Q, 146], { yaw: -90, props: { marks: 3, distance: 7, spacing: 3, every: 2.4 } });
  add('tide_cannonball_pile', [6, Q, 152]); add('tide_jolly_flag', [7, Q, 140]);
  // 7. bellows jelly field over a shallow lagoon, then the wake-shark chase to the star (z 158..196)
  floor(0, 170, 14, 4, Q, 7.4); floor(-4, 178, 4, 4, Q, 7.4); floor(4, 184, 4, 4, Q, 7.4);
  add('tide_bellows_jelly', [0, 1.6, 178], { props: { range: 5, speed: 1, pulse: 3, reach: 4 } });
  floor(0, 196, 16, 20, Q, 7.4);
  add('tide_wake_shark', [0, Q, 188], { props: { delay: 2.5, wake: 8 } });
  add('goal_star', [0, Q + 1, 202]);
  add('tide_lighthouse', [-6, Q, 203]); add('tide_anchor_monument', [5, Q, 202]);
  for (const [x, z] of [[-14, 30], [14, 40], [-15, 70], [15, 110], [-16, 150], [16, 180]]) add('tide_rock_islet', [x, -1.2, z], { scale: [2, 1.4, 2] });
  for (const [x, z] of [[-7, 54], [7, 196]]) add('tide_palm', [x, Q, z]);
  return {
    version: 1, name: 'Brinebeard Bay: Rigging Race', franchise: 'tide',
    settings: { sky: 'day', killY: -12, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Run the Rigging Race and grab the star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Brinebeard Lagoon (quest kit, open sailing world; tide moves)
export function brinebeardLagoon() {
  const { P, add, floor, dock } = builder('bl');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  const isle = (x, z, w, d, top = 1.5) => floor(x, z, w, d, top, top + 9); // sand island rising from the seabed (y -8)
  sea(add, 0, 0, 260, 260, -8, { y: -0.5, amp: 0.9, period: 36, surface: 'choppy' });
  // ---- HARBOUR ISLE (hub, 0,0)
  isle(0, 0, 32, 28);
  add('start', [0, 1.5, 6], { yaw: 180 });
  add('signpost', [-3, 1.5, 8], { props: { text: 'Brinebeard Lagoon. Sail to the islands: each one hides a power or a key. Tickets open the harbour gate south.' } });
  add('mv_save_station', [5, 1.5, 6], { props: { style: 'classic', name: 'Harbour Bench' } });
  add('mv_map_station', [-6, 1.5, 2], { props: { area: 'all' } });
  add('mv_tide_tidefins', [0, 1.5, -6]);
  add('tide_lighthouse', [-11, 1.5, -8]); add('tide_shell_hut', [10, 1.5, -6], { yaw: -90 }); add('tide_stilt_house', [-11, 1.5, 8], { yaw: 90 });
  add('npc_tide_shipwright', [9, 1.5, 3], { yaw: -90, props: { name: 'Shipwright Odessa', dialogue: 'odessa_talk', wander: 1 } });
  add('npc_tide_diver', [-6, 1.5, -3], { yaw: 90, props: { name: 'Diver Coralie', dialogue: 'coralie_talk', wander: 1 } });
  add('npc_tide_parrot', [-9, 1.5, 4], { yaw: 90, props: { name: 'Bosun Crackers', dialogue: 'crackers_talk', wander: 0 } });
  add('tide_jetty_t', [0, -1, 20]);
  add('tide_vh_saucy_gull', [-4, -0.5, 26], { yaw: 0 }); add('tide_vh_reef_skipper', [4, -0.5, 26], { yaw: 0 });
  add('signpost', [2, 1.5, 13], { props: { text: 'Boats at the jetty: press {action} to take the tiller.' } });
  for (const [x, z] of [[-14, 12], [14, 12], [13, -12], [-3, -12]]) add('tide_palm', [x, 1.5, z]);
  room(0, 1.5, 0, 32, 12, 28, 'Harbour Isle', 'bay');
  // two ships sail the lagoon: a ring round the harbour and a ferry to Wreck Reef
  add('tide_sailing_ship', [0, -0.5, 0], { props: { shape: 'circle', radius: 36, speed: 3, colour: 'red' } });
  add('tide_sailing_ship', [22, -0.5, -4], { yaw: 90, props: { shape: 'line', length: 26, speed: 3.5, pause: 3, colour: 'teal' } });
  // ---- GULL CAY (north, 0,-70): climb the kelp ladder to the Gullwing shrine; the gull gap leads to the brass compass
  isle(0, -70, 24, 20);
  floor(-4, -76, 8, 8, 9.5, 8); add('tide_kelp_ladder', [-4, 1.5, -71.6]);
  add('mv_tide_gull_shrine', [-4, 9.5, -78]);
  add('tide_crows_nest', [8, 1.5, -64]);
  add('mv_tide_gull_gap', [0, 9.5, -80], { yaw: 90, props: { width: 4, height: 4 } });
  floor(12, -84, 6, 6, 9.5, 2); add('mv_tide_compass', [12, 9.5, -84]);
  add('mv_tide_ticket', [8, 1.5, -72], { props: { area: 'bay' } });
  add('tide_gull_bandit', [4, 1.5, -66]); add('tide_parrot_spy', [-8, 1.5, -64]);
  room(0, 1.5, -72, 30, 16, 26, 'Gull Cay', 'bay');
  // ---- WRECK REEF (east, 70,0): Pearl Diver suit on the reef top; dive to the sunken hull (air pockets, breath gate -> pearl key)
  isle(64, 0, 14, 12);
  add('mv_tide_diver_shrine', [64, 1.5, 0]);
  add('tide_suit_diver', [60, 1.5, 3]);
  add('tide_sunken_hull', [82, -8, 0], { yaw: 90 });
  add('tide_air_pocket', [76, -3.5, -6], { props: { radius: 2 } }); add('tide_air_pocket', [86, -4, 6], { props: { radius: 2 } });
  add('tide_breath_gate', [82, -8, -10], { props: { air: 8, width: 3, height: 3.5 } });
  add('mv_tide_pearl_key', [82, -7.4, -14]);
  add('tide_depth_hatch', [70, -8, 12], { props: { mode: 'flooded', depth: 2, radius: 1.4 } });
  add('mv_tide_ticket', [70, -7.4, 16], { props: { area: 'bay' } });
  add('tide_riptide_lane', [74, -4, 8], { yaw: 90, props: { width: 3, height: 3, length: 14, speed: 5, reverse: 'tide' } });
  add('tide_coral_arch', [76, -8, -2]); add('tide_brain_coral_dome', [90, -8, -8]); add('tide_glow_anemone', [78, -8, 4]); add('tide_tube_sponge', [88, -8, 10]);
  add('tide_eel_dart', [80, -5, 2]); add('tide_jelly_lantern', [86, -3, -4]); add('tide_moray_gate', [76, -8, 14], { yaw: 90 });
  room(76, -8, 0, 34, 12, 34, 'Wreck Reef', 'bay');
  // ---- KELP ISLE (west, -66,0): cut the kelp curtain; the low-tide gate opens only when the tide is out
  isle(-66, 0, 22, 18);
  add('mv_tide_kelp_curtain', [-62, 1.5, -6], { props: { width: 3, height: 3 } });
  add('tide_mangrove_arch', [-70, 1.5, 4]); add('tide_kelp', [-60, 1.5, 6]);
  add('tide_low_tide_gate', [-80, -1.5, 0], { yaw: 90, props: { opensAt: 'low', mark: 1 } });
  floor(-88, 0, 8, 8, 0.6, 9.6); add('mv_tide_ticket', [-88, 0.6, 0], { props: { area: 'bay' } });
  add('tide_mooring_barrel', [-78, -6, -8], { props: { chain: 5.5 } }); add('tide_mooring_barrel', [-82, -6, -12], { props: { chain: 5.5 } });
  add('tide_kelp_strangler', [-68, 1.5, -4]); add('tide_deckhand_crab', [-62, 1.5, 4]);
  add('mv_tide_clam_heart', [-62, 1.5, -10]);
  room(-72, 1.5, 0, 40, 12, 26, 'Kelp Isle', 'bay');
  // ---- FOG BANK (south, 0,70): fog seal (compass) -> Bosun Barnaby; harbour gate (3 tickets) -> the Dreadnought -> pearl door -> star
  isle(0, 64, 24, 14);
  add('mv_tide_fog_seal', [0, 1.5, 71], { props: { width: 4, height: 5 } });
  isle(0, 84, 28, 24);
  add('tide_bosun_barnaby', [0, 1.5, 86], { yaw: 180 });
  add('mv_tide_harbour_gate', [0, 1.5, 97], { props: { width: 5, height: 5 } });
  isle(0, 116, 40, 34);
  add('tide_drowned_dreadnought', [0, 1.5, 118], { yaw: 180 });
  add('mv_tide_pearl_door', [0, 1.5, 133], { props: { width: 3, height: 4 } });
  floor(0, 138, 8, 8, 1.5, 10.5); add('goal_star', [0, 2.5, 139]);
  add('tide_sea_wall', [-8, 1.5, 97]); add('tide_sea_wall', [8, 1.5, 97]); add('tide_sea_wall', [-7, 1.5, 71], { scale: [0.75, 1, 1] }); add('tide_sea_wall', [7, 1.5, 71], { scale: [0.75, 1, 1] });
  add('tide_wreck_rib', [-14, 1.5, 112]); add('tide_wreck_rib', [14, 1.5, 124], { yaw: 180 });
  room(0, 1.5, 64, 24, 12, 14, 'Fog Landing', 'bay');
  room(0, 1.5, 84, 28, 12, 24, 'Bosun\'s Reef', 'fog', { needs: 'item:brass_compass' });
  room(0, 1.5, 120, 40, 18, 46, 'Dreadnought Grave', 'fog', { needs: 'shards:bay:3' });
  // dressing round the lagoon
  for (const [x, z] of [[-40, -40], [40, -40], [-40, 40], [44, 44], [-100, -30], [100, 30]]) add('tide_rock_islet', [x, -1.5, z], { scale: [2, 1.6, 2] });
  for (const [x, z] of [[30, -30], [-30, 30]]) add('tide_buoy', [x, -0.5, z]);
  void dock;
  return {
    version: 1, name: 'Brinebeard Bay: Brinebeard Lagoon', franchise: 'tide',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Sail the lagoon, open every gate and take the star from the Drowned Dreadnought' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { bay: 'Brinebeard Lagoon', fog: 'The Fog Bank' } }, dialogues: DIALOGUES, player: { air: 20 } },
    parts: P,
  };
}

// ================================================================== Brinebeard Regatta (Grand Circuit on the sea)
export function brinebeardRegatta() {
  const { P, add, floor } = builder('rg');
  const A = 72, B = 46; // course ellipse (x radius, z radius); the start line sits at (0, -B) heading +X
  sea(add, 0, 0, 240, 180, -9, { y: 0, surface: 'ripple' });
  const at = (th) => [A * Math.sin(th), -B * Math.cos(th)], yawAt = (th) => (Math.atan2(A * Math.cos(th), B * Math.sin(th)) * 180) / Math.PI;
  for (let i = 1; i <= 8; i++) { const th = (i / 9) * Math.PI * 2; const [x, z] = at(th); add('race_ring', [x, 0, z], { yaw: yawAt(th), scale: [2.4, 2.4, 2.4], props: { index: i } }); }
  add('circuit_start_gate', [0, 0, -B], { yaw: 90, props: { laps: 3, width: 12, winPlace: 3, autoStart: true } });
  // grid: five rival skippers and you, behind the line
  const names = [['Salty Sal', '#ff5a5a', 4], ['Cap\'n Pike', '#ffc61a', 3], ['Marina Mae', '#34c768', 3], ['Old Kipper', '#9b6bff', 2], ['Tess Tiller', '#4d8dff', 4]];
  const grid = [[-4, -4.5, -0.6], [-4, 4.5, 0.6], [-10, -4.5, -0.6], [-10, 4.5, 0.6], [-10, 0, 0]];
  names.forEach(([name, color, skill], i) => add('tide_regatta_rival', [grid[i][0], 0, -B + grid[i][1]], { yaw: 90, props: { name, color, skill, lane: grid[i][2] } }));
  add('tide_vh_regatta_cutter', [-4, 0, -B], { yaw: 90, props: { startOccupied: true } });
  add('start', [-4, 0.6, -B], { yaw: 90 });
  // islands in the infield: Harbour Isle with the lighthouse, two sand cays, and a pier grandstand by the line
  floor(0, 0, 40, 22, 1.4, 10.4); add('tide_lighthouse', [0, 1.4, 0]); add('tide_stilt_house', [-12, 1.4, 4], { yaw: 90 }); add('tide_shell_hut', [12, 1.4, -3]);
  for (const [x, z] of [[-16, -6], [16, 6], [-6, 8], [7, -7]]) add('tide_palm', [x, 1.4, z]);
  add('tide_sand_cay', [-40, -0.6, 6], { scale: [1.6, 1, 1.2] }); add('tide_sand_cay', [40, -0.6, -6], { scale: [1.6, 1, 1.2] });
  add('tide_jetty_t', [0, -0.6, -B - 16], { yaw: 180 });
  add('tide_jolly_flag', [-4, 1.4, -B - 20]); add('tide_jolly_flag', [4, 1.4, -B - 20]);
  add('signpost', [0, 1.4, -B - 12], { props: { text: 'Brinebeard Regatta: three laps through every ring. Steer with the stick; ride a wake to hop.' } });
  // anchored ships and buoys mark the outside of the course
  add('tide_sailing_ship', [-A - 20, 0, 0], { props: { shape: 'circle', radius: 6, speed: 1, colour: 'red' } });
  add('tide_sailing_ship', [A + 20, 0, 0], { props: { shape: 'circle', radius: 6, speed: 1, colour: 'teal', phase: 0.5 } });
  for (let i = 0; i < 18; i++) { const th = (i / 18) * Math.PI * 2 + 0.17; const x = (A + 11) * Math.sin(th), z = -(B + 11) * Math.cos(th); add('tide_buoy', [x, 0, z]); }
  for (const [x, z] of [[-100, -60], [100, 60], [-95, 55], [95, -55]]) add('tide_rock_islet', [x, -1.5, z], { scale: [2.4, 1.8, 2.4] });
  return {
    version: 1, name: 'Brinebeard Bay: Brinebeard Regatta', franchise: 'tide',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'race', label: 'Win the Regatta: finish in the top 3' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Brinebeard Harbour: The Moon Pearl (RPG village)
export function moonPearlHarbour() {
  const { P, add, floor } = builder('mp');
  sea(add, 0, -20, 180, 200, -8, { y: -0.5 });
  // harbour plateau, reef east, lighthouse point north, the Dreadnought's grave far north
  floor(0, 0, 44, 36, 1, 9);
  floor(34, 0, 22, 16, 1.5, 9.5);
  floor(0, -36, 24, 18, 3, 11); add('tide_sand_block', [0, 1, -25], { scale: [4, 1, 2] });
  floor(0, -72, 36, 30, 2, 10);
  floor(-14, -52, 6, 14, 2, 10);
  add('start', [0, 1, 14], { yaw: 180 });
  add('rpg_signpost', [3, 1, 12], { pid: 'wp_harbour', yaw: 180, props: { name: 'Brinebeard Harbour' } });
  add('signpost', [-3, 1, 12], { props: { text: 'Brinebeard Harbour. Talk to folk with a gold ! over their heads. Open the journal for quests, bag and map.' } });
  // townsfolk (dialogue trees) + quest givers
  add('rpg_quest_giver', [-6, 1, 4], { yaw: 90, pid: 'g_greta', props: { name: 'Harbourmistress Greta Gale', look: 'merchant', style: 'tide', quest: 'moon_pearl, sea_legs, two_anchors', lines: 'Moorings are two doubloons a night!' } });
  add('npc_tide_harbourmistress', [-8, 1, 6], { yaw: 90, props: { name: 'Greta', dialogue: 'greta_talk', wander: 1 } });
  add('rpg_quest_giver', [0, 3, -40], { yaw: 0, pid: 'g_finn', props: { name: 'Lighthouse Keeper Finn', look: 'elder', style: 'tide', quest: 'into_the_deep, dreadnought', lines: 'Keep the lamp lit.' } });
  add('npc_tide_lightkeeper', [3, 3, -38], { yaw: -30, props: { name: 'Finn', dialogue: 'finn_talk', wander: 1 } });
  add('npc_tide_shipwright', [12, 1, 8], { yaw: -90, props: { name: 'Shipwright Odessa', dialogue: 'odessa_talk', wander: 1 } });
  add('rpg_quest_giver', [12, 1, -6], { yaw: -60, pid: 'g_coralie', props: { name: 'Diver Coralie', look: 'child', style: 'tide', quest: 'coralie_pearls', lines: 'Blub!' } });
  add('npc_tide_diver', [14, 1, -9], { yaw: -40, props: { name: 'Coralie', dialogue: 'coralie_talk', wander: 0 } });
  add('npc_tide_parrot', [-4, 1, -10], { props: { name: 'Bosun Crackers', tag: 'crackers', dialogue: 'crackers_talk', wander: 1 } });
  add('rpg_quest_giver', [-12, 1, -6], { yaw: 60, pid: 'g_tam', props: { name: 'Cabin-Kid Tam', look: 'child', style: 'tide', quest: 'tam_regatta', lines: 'Ahoy!' } });
  add('npc_tide_cabin_kid', [-14, 1, -8], { yaw: 60, props: { name: 'Tam', dialogue: 'tam_talk', wander: 2 } });
  // harbour dressing + services
  add('tide_shell_hut', [-16, 1, 10], { yaw: 90 }); add('tide_stilt_house', [16, 1, 12], { yaw: -90 }); add('tide_barrel_stack', [8, 1, 13]);
  add('vendor_stall', [-8, 1, 13], { yaw: 180, props: { title: 'Barnacle Bargains', stock: 'rpg:heart_tonic:8, rpg:grand_tonic:30', keeper: 'npc_tide_fishmonger' } });
  add('rpg_rest_spot', [-16, 1, 0], { yaw: 90, props: { name: 'Hammock' } });
  add('rpg_stat_shrine', [0, 1, -12], { pid: 'sh_tide', props: { mode: 'point', stat: 'grit' } });
  add('tide_anchor_monument', [0, 1, 2]);
  for (const [x, z] of [[-19, 15], [19, 15], [-19, -14], [19, -15]]) add('tide_palm', [x, 1, z]);
  for (const [x, z] of [[-17, -12], [17, 2]]) add('rpg_loot_chest', [x, 1, z], { yaw: x > 0 ? -90 : 90, pid: `chest_${x}_${z}`, props: { table: 'tide_chest', look: 'wooden', name: 'Sea chest' } });
  add('tide_jetty_t', [0, -1, 24]); add('tide_vh_regatta_cutter', [-4, -0.5, 30]);
  add('rpg_map_marker', [0, 1, 30], { props: { name: 'gull_cay', label: 'Gull Cay landing', color: '#7fd6ff' } });
  // the reef east (level 1-3): Barnaby's crew and the bosun himself
  add('rpg_level_zone', [34, 1.5, 0], { scale: [1.6, 1, 1.2], props: { min: 1, max: 3 } });
  add('tide_deckhand_crab', [30, 1.5, 3], { props: { $group: 'reef_crew' } }); add('tide_cutlass_swab', [38, 1.5, -2], { props: { $group: 'reef_crew' } }); add('tide_powder_monkey', [32, 1.5, -4], { props: { $group: 'reef_crew', $lvl: 2 } });
  add('tide_bosun_barnaby', [40, 1.5, 2], { yaw: -90, props: { $group: 'reef', $lvl: 3, $rank: 'boss', $loot: 'tide_hoard' } });
  add('rpg_loot_chest', [42, 1.5, -5], { yaw: -90, pid: 'ch_reef', props: { table: 'tide_wreck', look: 'iron', name: 'Bosun\'s strongbox' } });
  for (const [x, z] of [[28, -6], [36, 6], [44, -2]]) add('tide_pearl', [x, 2.2, z]);
  // lighthouse point (north): lamp top marker, diver shrine marker, deep hatch marker
  add('tide_lighthouse', [6, 3, -40]);
  add('rpg_map_marker', [6, 3, -40], { props: { name: 'lamp_top', label: 'Lighthouse', color: '#ffd84a' } });
  add('rpg_map_marker', [-14, 2, -52], { props: { name: 'diver_shrine', label: 'Diver\'s Shrine', color: '#8ff0d8' } }); add('tide_glow_anemone', [-14, 2, -54]);
  add('rpg_map_marker', [10, 2, -60], { props: { name: 'deep_hatch', label: 'Deep Hatch', color: '#c8a8ff' } }); add('tide_depth_hatch', [10, 2, -60], { props: { mode: 'drained' } });
  // the Dreadnought's grave (level 4-6)
  add('rpg_level_zone', [0, 2.5, -72], { scale: [3.6, 1.4, 3], props: { min: 4, max: 6 } });
  add('rpg_level_gate', [0, 3, -46], { props: { need: 'level', value: 4, openText: 'The grave path is open!' } });
  add('tide_ghost_sailor', [-8, 2, -64], { props: { $group: 'grave' } }); add('tide_treasure_ghoul', [8, 2, -64], { props: { $group: 'grave', $rank: 'elite', $loot: 'tide_hoard' } });
  add('tide_drowned_dreadnought', [0, 2, -78], { yaw: 0, props: { $group: 'grave', $lvl: 7, $rank: 'boss', $loot: 'boss' } });
  add('tide_wreck_rib', [-12, 2, -80]); add('tide_wreck_rib', [12, 2, -80], { yaw: 180 });
  return {
    version: 1, name: 'Brinebeard Harbour: The Moon Pearl', franchise: 'tide',
    settings: { sky: 'dusk', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Bring the Moon Pearl home: sink the Drowned Dreadnought' }], objectiveMode: 'all' },
    ext: { rpg: TIDE_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}
