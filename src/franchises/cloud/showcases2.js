// cloud Wave 4 showcases (built lazily; pure JSON levels):
//   crosswindTrial()   "Cadet Trial: Crosswind"   a tight linear obstacle course through all 13 clockwork sky foes
//   archipelago()      "The Archipelago Above"   open exploration: six townsfolk, the "Earning Your Wings" quest chain (RPG kit),
//                       ability gates on the quest kit (Gale Door, Storm Lock, Examiner's Seal) with backtracking, the undercloud
//                       wreck, weather clouds, a pressure valve, skyway junctions, Captain Petrel and Headmaster Nimbostratus
//   jetstreamJubilee() "Jetstream Jubilee" (kart.js) the signature kart track
import { cloudRpg, DIALOGUES, NPC_DIALOGUE } from './townsfolk.js';
import { EXPLORE } from './explore.js';

// quest-kit parts read a missing prop from the BASE mv_* def (HOOKS3 w4_dune request), so cloud gates carry their own defaults
const MV = Object.fromEntries(EXPLORE.map((d) => [d.id, Object.fromEntries(Object.entries(d.props || {}).filter(([, v]) => v && 'default' in v).map(([k, v]) => [k, v.default]))]));

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = [];
  const add = (type, pos, o = {}) => { const p = { id: prefix + (P.length + 1), type, pos: pos.map(r3), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: { ...(MV[type] ? structuredClone(MV[type]) : {}), ...(o.props || {}) } }; P.push(p); return p; };
  // an island deck: top at y, centred on x, running z0..z0+len along +z (cloud_sky_island is 6 x 1 x 6, origin bottom centre)
  const deck = (x, y, z0, len, w = 12) => add('cloud_sky_island', [x, y - 1, z0 + len / 2], { scale: [w / 6, 1, len / 6] });
  const pad = (x, y, z, w, d) => add('cloud_sky_island', [x, y - 1, z], { scale: [w / 6, 1, d / 6] });
  // a 4 m plank bridge (cloud_shape_slab 2 x 0.5 x 2) from (x, z0) running len along +z (or +x with alongX)
  const bridge = (x, y, z0, len, alongX = false, w = 4) => alongX ? add('cloud_shape_slab', [x + len / 2, y - 0.5, z0], { scale: [len / 2, 1, w / 2] }) : add('cloud_shape_slab', [x, y - 0.5, z0 + len / 2], { scale: [w / 2, 1, len / 2] });
  return { P, add, deck, pad, bridge };
}

// ======================================================================== 1. Cadet Trial: Crosswind (tight course)
export function crosswindTrial() {
  const { P, add, deck } = builder('cwt');
  // 1. the launch deck; an Echo Gull wakes as you set off and shadows your trail all the way
  deck(0, 0, -4, 16); add('start', [0, 0.2, -1]);
  add('cloud_launch_deck', [-4.5, 0, 2]); add('cloud_flag_court', [4, 0, -2]); add('cloud_windsock', [5, 0, 8]);
  add('signpost', [2.5, 0, 1.5], { yaw: 180, props: { text: 'Cadet Trial: thirteen clockwork drills. Learn each rhythm, then go!' } });
  add('cloud_cw_echo_gull', [-3, 0, 9], { props: { delay: 2.2, wake: 6 } });
  // 2. Lane Drifter Shoal: hop fish to fish over a 14 m drop
  add('cloud_cw_lane_drifter', [0, -0.2, 12], { props: { length: 14, count: 4, speed: 2.4 } });
  // 3. deck: the Swabber's soapy lane and the Hail Skippers' ripple
  deck(0, 0, 26, 14); add('checkpoint', [0, 0, 27.5]);
  add('cloud_cw_swabber_loop', [-5, 0, 31], { yaw: 90, props: { range: 10, speed: 2 } });
  add('cloud_cw_hail_skippers', [5, 0, 35.5], { yaw: -90, props: { length: 10, count: 6 } });
  // 4. Kite Train guards a cloud-shelf hop
  add('cloud_cloud_shelf', [0, -0.3, 44], { scale: [1.2, 1, 1.4] });
  add('cloud_cw_kite_train', [0, 0, 44], { props: { count: 4, a: 4, b: 1.6, lift: 1.4, period: 9 } });
  // 5. deck: Thunderhead Pacer strikes its marks; the Semaphore signals, then gusts across the deck
  deck(0, 0, 48, 16); add('checkpoint', [0, 0, 49.5]);
  add('cloud_cw_thunderhead_pacer', [-4.5, 3.4, 54], { yaw: 90, props: { range: 9, speed: 2.4 } });
  add('cloud_cw_semaphore', [5.5, 0, 60.5], { yaw: -90, props: { sequence: 'LWRWF', reach: 10, force: 7 } });
  add('cloud_rigging_net', [-6.2, 0, 60], { yaw: 90, props: { width: 3, height: 3 } });
  // 6. Barometer Bobber lifts you to the upper deck
  add('cloud_cw_barometer_bobber', [0, -1, 68], { props: { travel: 4.2, period: 6 } });
  // 7. upper deck: Rat Relay timing gate, the Propeller Patrol's loop, a second Skipper line
  deck(0, 4, 71, 24); add('checkpoint', [0, 4, 72.5]);
  add('cloud_cw_rat_relay', [0, 4, 78], { yaw: 90, props: { count: 2, height: 3.5, speed: 2.6 } });
  add('cloud_cw_propeller_patrol', [3.5, 4.6, 85], { props: { radius: 3.5, period: 7, amp: 1 } });
  add('cloud_weather_cloud', [-5, 5.5, 88], { props: { state: 'puff' } });
  add('cloud_cloud_seeder', [-5, 4, 84], { yaw: 0, props: { range: 6 } });
  add('cloud_feather_coin', [-5, 7.6, 88]);
  // 8. the Anvil Squall crusher over a narrow bridge (ride it up for the coins, or dash under between slams)
  add('cloud_shape_slab', [0, 3.5, 99], { scale: [2, 1, 4] });
  add('cloud_cw_anvil_squall', [0, 4, 99], { props: { height: 6, period: 5, rest: 1.2 } });
  for (let i = 0; i < 3; i++) add('cloud_feather_coin', [0, 11.5 + i * 0.8, 99]);
  // 9. final deck: Broadside Battery lobs onto red marks; the Weathercock guards the star (stomp it from behind)
  deck(0, 4, 103, 22); add('checkpoint', [0, 4, 104.5]);
  add('cloud_cw_broadside_battery', [-7, 4, 108], { yaw: 90, props: { count: 4, spacing: 2.4, range: 9 } });
  add('cloud_cw_weathercock', [3, 4, 118], { props: { bearings: '0,90,180,270', hold: 1.8, reach: 6, force: 8 } });
  add('cloud_sky_lantern', [-5, 4, 121]); add('cloud_streamer_pole', [5, 4, 122]);
  add('goal_star', [0, 5, 122.5]);
  for (const [x, y, z, s] of [[-18, -10, 30, 1.2], [20, -12, 70, 1.5], [-22, -8, 110, 1.1], [16, -14, 0, 1]]) add('cloud_cumulonimbus_tower', [x, y, z], { scale: [s, s, s] });
  return { version: 1, name: 'Cadet Trial: Crosswind', franchise: 'cloud',
    settings: { sky: 'day', killY: -20, weather: { kind: 'wind', intensity: 0.4, windDir: 90, windSpeed: 4 }, objectives: [{ type: 'reach_goal', label: 'Pass all thirteen clockwork drills and reach the Goal Star' }], objectiveMode: 'all' },
    parts: P };
}

// ======================================================================== 2. The Archipelago Above (open exploration)
export function archipelago() {
  const { P, add, pad, bridge } = builder('arc');
  const npc = (type, pos, yaw, name) => add(type, pos, { yaw, props: { dialogue: NPC_DIALOGUE[type], ...(name ? { name } : {}) } });
  // ---- hub: the Cloudcastle Academy (30 x 30, top y 0)
  pad(0, 0, 0, 30, 30); add('start', [0, 0.2, -10]);
  add('mv_save_station', [-9, 0, -10], { props: { name: 'Academy Quad' } });
  add('cloud_academy_tower', [-11, 0, 10]); add('cloud_lecture_dome', [10, 0, 9]); add('cloud_bell_cloister', [-11, 0, -2], { yaw: 90 }); add('cloud_flag_court', [0, 0, 4]);
  npc('cloud_npc_wingmaster', [-2.5, 0, -5], 160); npc('cloud_npc_isobar', [5, 0, 2], -120); npc('cloud_npc_quartermistress', [-6, 0, 3], 120);
  npc('cloud_npc_bosun_jo', [6, 0, -6], -60); npc('cloud_npc_wrenna', [2, 0, -2], 200); npc('cloud_npc_old_stratus', [-7, 0, -6], 80);
  add('rpg_loot_chest', [12, 0, -12], { yaw: -45, props: { table: 'cw_locker', look: 'wooden', name: 'Cadet locker' } });
  add('mv_cloud_galecape_shrine', [8, 0, -11], { yaw: -30 });
  add('signpost', [2, 0, -8], { yaw: 180, props: { text: 'North: flight deck. East: the garden and observatory. West: the Skyway (Gale Door). South: the undercloud wreck.' } });
  // ---- north: the flight deck and glide slalom (quest 1)
  bridge(0, 0, 15, 10); add('cloud_shape_slab', [0, -0.5, 30], { scale: [3, 1, 4] }); add('cloud_windsock', [2.5, 0, 31]);
  for (const [x, y, z] of [[2, -1, 38], [-2, -2, 45], [2, -3, 52]]) add('cloud_cloud_shelf', [x, y, z], { scale: [1.2, 1, 1.6] });
  add('cloud_updraft', [-1, -12, 47], { props: { height: 10, strength: 10 } });
  pad(0, -3, 60, 12, 10); add('rpg_map_marker', [0, -3, 60], { props: { name: 'slalom_finish', label: 'Slalom finish', color: '#ffd23f' } }); add('cloud_streamer_pole', [3, -3, 61]);
  add('cloud_wind_lane', [-4, -2.1, 56], { yaw: 180, props: { length: 26, rise: 3, speed: 12 } }); // ride home
  // ---- east: the academy garden and the observatory (quest 2): seed the garden cloud, then climb the cloud stair
  bridge(15, 0, 0, 14, true); pad(38, 0, 0, 18, 18);
  add('cloud_cloud_seeder', [33, 0, -4], { yaw: 90, props: { range: 12, to: 'next' } });
  add('rpg_map_marker', [34, 0, -1.5], { props: { name: 'academy_garden', label: 'Academy garden', color: '#5fd35f' } });
  for (const [x, z] of [[38, 3], [41, -2], [36, 5]]) add('flowers', [x, 0, z]);
  for (let i = 0; i < 4; i++) add('cloud_weather_cloud', [40 + i * 2.2, 1.6 + i * 2.2, 6 - i * 2.4], { props: { state: 'puff' } });
  add('cloud_pressure_valve', [44, 0, 6], { yaw: -90, props: { mode: 'cycle', step: 0.25 } });
  add('cloud_cw_barometer_bobber', [50, 0, -1.5], { props: { follow: 'pressure', travel: 9 } });
  pad(48, 10, -10, 10, 10); add('cloud_observatory', [50, 10, -12]);
  add('rpg_map_marker', [46, 10, -8], { props: { name: 'observatory', label: 'Observatory', color: '#9fe8ff' } });
  add('cloud_altitude_band', [48, 8, -10], { props: { band: 'thin', width: 24, thickness: 10 } });
  add('mv_cloud_star_compass_key', [45, 10, -12]);
  // ---- west: the Gale Door and the Skyway (quest 5); needs the Gale Cape. The Sky-chart Door hides the Captain's Commission
  bridge(-33, 0, 0, 18, true); add('mv_cloud_gale_door', [-22, 0, 0], { yaw: 90 });
  pad(-40, 0, 0, 14, 14); add('cloud_wind_lane', [-47.5, 0.9, 0], { yaw: -90, props: { length: 18, rise: 4, speed: 13 } });
  pad(-70, 4, 0, 10, 10); add('cloud_skyway_junction', [-70, 4.1, 0], { yaw: -90, props: { outlets: '0', speed: 'gale' } });
  add('cloud_wind_lane', [-75.5, 4.9, 0], { yaw: -90, props: { length: 14, rise: 2, speed: 13 } });
  pad(-96, 6, 0, 14, 14); add('rpg_map_marker', [-94, 6, -3], { props: { name: 'skyway_terminus', label: 'Skyway terminus', color: '#b58cff' } });
  pad(-108, 6, 0, 10, 6); add('mv_cloud_chart_door', [-103.5, 6, 0], { yaw: 90 }); add('mv_cloud_commission_scroll_key', [-109, 6, 0]);
  add('cloud_wind_lane', [-89.5, 6.9, 5], { yaw: 90, props: { length: 44, rise: -6, speed: 14 } }); // the way back
  // ---- south: down to the undercloud wreck (quest 3); the Stormcaller locker hides in it
  add('cloud_wind_lane', [-3, 0.9, -15.5], { yaw: 180, props: { length: 22, rise: -12, speed: 11 } });
  pad(0, -12, -46, 24, 20); add('cloud_altitude_band', [0, -17, -46], { props: { band: 'under', width: 40, thickness: 10 } });
  add('cloud_hull_bow', [-4, -12, -52], { yaw: 30 }); add('cloud_hull_stern', [6, -12, -40], { yaw: -150 }); add('cloud_envelope', [9, -12, -52]);
  for (const [x, z] of [[-6, -42], [4, -50], [-1, -55]]) add('rpg_loot_chest', [x, -12, z], { yaw: 20, props: { table: 'cw_wreck', look: 'wooden', name: 'Wreck crate' } });
  add('cloud_cw_hail_skippers', [-8, -12, -38], { yaw: 90, props: { length: 10 } });
  add('mv_cloud_stormcaller_shrine', [8, -12, -46], { yaw: -90 });
  add('mv_cloud_cracked_hull', [-10, -12, -46], { yaw: 90 }); add('mv_cloud_heart_balloon', [-11.4, -12, -46]);
  add('cloud_wind_lane', [3, -11.1, -35.5], { yaw: 0, props: { length: 22, rise: 12, speed: 12 } }); // the way home
  add('signpost', [6, -12, -38], { yaw: 180, props: { text: 'Wind lane home: step in and it flies you back to the academy.' } });
  // ---- south-east: the convoy dock (quest 4) and Captain Petrel's Sister Sloops circling it
  bridge(10, 0, -29, 14); pad(18, 0, -42, 26, 26);
  for (const [x, z] of [[12, -36], [24, -36], [18, -34]]) add('cloud_gale_corsair', [x, 0, z], { yaw: 180, props: { patrol: 2.5, rope: false, $group: 'boarders' } });
  add('cloud_captain_petrel', [18, 0, -46], { yaw: 0, props: { radius: 15, height: 0.5 } });
  pad(35, 0, -42, 8, 3); add('mv_cloud_squall_panel', [32, 0, -42], { yaw: 90 }); add('cloud_sky_pearl', [37, 0.6, -42]);
  // ---- north-east: the Storm Lock, the Exam Court and the graduation hall (quest 6)
  bridge(15, 0, 12, 27, true); bridge(40, 0, 10, 10); add('mv_cloud_storm_lock', [40, 0, 15]);
  pad(52, 0, 35, 30, 30); add('cloud_headmaster_nimbostratus', [52, 0, 35], { props: { arena: 10 } });
  bridge(52, 0, 50, 12); add('mv_cloud_examiners_seal', [52, 0, 52]);
  pad(52, 0, 69, 14, 14); add('cloud_figurehead', [56, 0, 73]); add('goal_star', [52, 1, 69]);
  pad(40, 0, 69, 10, 4); add('mv_cloud_captains_gate', [44.5, 0, 69], { yaw: 90 }); add('rpg_loot_chest', [37, 0, 69], { yaw: 90, props: { table: 'treasure_m', look: 'royal', name: 'Captain\'s chest' } });
  for (const [x, y, z, s] of [[-30, -20, 40, 1.4], [30, -22, -70, 1.2], [-50, -18, -40, 1], [80, -20, 10, 1.6], [0, -25, 90, 1.3]]) add('cloud_cumulonimbus_tower', [x, y, z], { scale: [s, s, s] });
  return { version: 1, name: 'The Archipelago Above', franchise: 'cloud',
    settings: { sky: 'day', killY: -40, weather: { kind: 'wind', intensity: 0.5, windDir: 45, windSpeed: 5 }, objectives: [{ type: 'reach_goal', label: 'Earn your wings: graduate from the academy and claim the Goal Star' }], objectiveMode: 'all' },
    ext: { rpg: cloudRpg(), dialogues: structuredClone(DIALOGUES), quest: { start: 'all', map: true, areaNames: { hub: 'Cloudcastle Academy' } } },
    parts: P };
}
