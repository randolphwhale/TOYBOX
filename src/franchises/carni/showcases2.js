// carni Wave 4 showcases (built lazily; pure JSON levels):
//   threeRingRhythm()  "Three-Ring Rhythm"   a tight course in three acts: Marchers and Beat Blocks, the Juggler's Arcs and the
//                       teeter boards, then the carousel, the steamroller chase and Maestro Metronome (who speeds the level up)
//   midwayAtDusk()     "The Midway at Dusk"  open exploration: six townsfolk, the "The Show Must Wind On" quest chain (RPG kit),
//                       quest-kit gates (Poster Wall, Ride Turnstile, Trapeze Curtain, Funhouse Door, Big Top seal) with
//                       backtracking, the midway booths, the Ferris Wheel, the big top rigging and Madame Auguri
//   calliopeLoop()     "Calliope Loop" (kart.js) the carnival kart track
import { carniRpg, DIALOGUES, NPC_DIALOGUE } from './townsfolk.js';
import { EXPLORE } from './explore.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const Y = 0.5; // top of a carni floor tile at y 0 (4 x 0.5 x 4 per scale unit, origin bottom centre)
// quest-kit parts read a prop the level leaves out from their OWN def (CONTRACTS3 section 19), so levels stay bare
function builder(prefix) {
  const P = [];
  const add = (type, pos, o = {}) => { const p = { id: prefix + (P.length + 1), type, pos: pos.map(r3), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: { ...(o.props || {}) } }; P.push(p); return p; };
  // a floor from (x0, z0) to (x1, z1) in whole 4 m tiles of a carni floor type
  const floor = (type, x0, z0, x1, z1, y = 0) => add(type, [(x0 + x1) / 2, y, (z0 + z1) / 2], { scale: [Math.abs(x1 - x0) / 4, 1, Math.abs(z1 - z0) / 4] });
  // a ring of big-top wall sections round (cx, cz); skip = section indexes left open (0 = the -Z side, counting clockwise from above)
  const tent = (cx, cz, skip = []) => { for (let k = 0; k < 8; k++) { if (skip.includes(k)) continue; const a = (k * 45 * Math.PI) / 180; add('carni_big_top_wall', [cx - 10 * Math.sin(a), Y, cz - 10 * Math.cos(a)], { yaw: k * 45 }); } };
  return { P, add, floor, tent };
}

// ======================================================================== 1. Three-Ring Rhythm (tight course)
export function threeRingRhythm() {
  const { P, add, floor } = builder('trr');
  // ---- ACT ONE: the March (z -6..46)
  floor('carni_boardwalk', -6, -6, 6, 16); add('start', [0, Y, -3]);
  add('carni_marquee_sign', [0, Y, 15], { yaw: 180 });
  add('signpost', [3, Y, -2], { yaw: 180, props: { text: 'Everything here moves on the beat. Listen, count, then go!' } });
  add('carni_cw_marcher', [-3, Y, 3], { props: { shape: 'loop', width: 6, depth: 6 } });
  add('carni_cw_cymbal_monkey', [3.5, Y, 9], { props: { pattern: 'x...', radius: 3 } });
  add('carni_ticket', [0, Y + 0.3, 6]); add('carni_ticket', [0, Y + 0.3, 8]); add('carni_ticket', [0, Y + 0.3, 10]);
  add('carni_pennant_pole', [-5.5, Y, 14]); add('carni_pennant_pole', [5.5, Y, 14]);
  // the Beat Blocks bridge (A and B swap every 2 beats; jump when the leaving set flashes)
  add('carni_beat_blocks', [0, -0.25, 23], { yaw: 90, props: { pattern: 'ABABAB', every: 2, spacing: 2.4 } });
  floor('carni_boardwalk', -6, 30, 6, 46); add('checkpoint', [0, Y, 31.5]);
  add('carni_cw_hoop_roller', [-5, Y, 35], { yaw: 90, props: { range: 10, speed: 2 } });
  add('carni_cw_tin_top', [3, Y, 38], { props: { shape: 'circle', radius: 2.2, speed: 1.5 } });
  add('carni_cw_jack_sprung', [0, Y, 43], { props: { height: 3, every: 4, up: 2 } });
  add('carni_poster_wall', [-6.2, Y, 40], { yaw: 90 }); add('carni_lamp_post', [5.6, Y, 44]);
  // ---- ACT TWO: the Jugglers (z 46..100)
  add('carni_cw_juggler_arc', [0, Y, 45.5], { props: { span: 11, height: 3.2, pins: 3, flight: 2 } });
  add('signpost', [3.5, Y, 44.5], { yaw: 180, props: { text: 'Ride the pins! Each one lands on the beat.' } });
  floor('carni_boardwalk', -6, 56, 6, 76); add('checkpoint', [0, Y, 57.5]);
  add('carni_tempo_lever', [5, Y, 58.5], { yaw: -90, props: { slow: 90, mid: 112, fast: 140 } });
  add('signpost', [5, Y, 61], { yaw: -90, props: { text: 'Too fast? Pull the Tempo Lever to slow the whole course.' } });
  add('carni_teeter_board', [-3, Y, 65], { props: { power: 24 } });
  add('carni_rigging_catwalk', [-3, Y, 71.5], { props: { height: 6 } });
  for (let i = 0; i < 4; i++) add('carni_ticket', [-3, Y + 6.6, 69.5 + i * 1.3]);
  add('carni_cw_dove_flight', [2.5, Y, 70], { props: { count: 5, width: 3, depth: 2, height: 1.4, beats: 12 } });
  add('carni_balloon_bunch', [5, Y, 74]);
  // the narrow bridge and its Wire Walker (gap guard)
  floor('carni_boardwalk', -0.8, 76, 0.8, 84);
  add('carni_cw_wire_walker', [0, Y, 76.5], { props: { length: 7, speed: 1.5, pause: 2 } });
  floor('carni_boardwalk', -6, 84, 6, 100); add('checkpoint', [0, Y, 85.5]);
  add('carni_cw_strongbot_press', [0, Y, 91], { props: { height: 3, every: 6 } });
  add('carni_cw_mortar', [4.5, Y, 98.5], { yaw: 180, props: { pattern: 'x...', dists: '5,8,11', flight: 2 } });
  add('carni_hay_bale', [-4.5, Y, 96]); add('carni_circus_trunk', [-5, Y, 89], { yaw: 90 });
  // ---- ACT THREE: the Ring (z 100..180)
  add('carni_cw_carousel_chargers', [0, Y - 1.2, 106], { props: { count: 4, radius: 3.5, beats: 12, bob: 0.8 } });
  add('signpost', [3, Y, 99], { yaw: 180, props: { text: 'Hop on a horse, ride it round, hop off the far side.' } });
  floor('carni_boardwalk', -6, 112, 6, 124); add('checkpoint', [0, Y, 113.5]);
  add('carni_clock_face_wall', [-5.6, Y, 118], { yaw: 90 }); add('carni_automaton_statue', [5, Y, 120], { yaw: -90 });
  floor('carni_midway_path', -6, 128, 6, 154); floor('carni_boardwalk', -2, 124, 2, 128);
  add('carni_cw_steamroller', [0, Y, 129], { props: { length: 24, speed: 3, wait: 6, repeat: 'loop' } });
  add('signpost', [-3.5, Y, 129], { yaw: 180, props: { text: 'RUN! The steamroller waits six beats, then never stops.' } });
  for (let i = 0; i < 5; i++) add('carni_ticket', [0, Y + 0.3, 134 + i * 3.5]);
  floor('carni_boardwalk', -2, 154, 2, 158);
  // the Maestro's ring
  floor('carni_sawdust_floor', -12, 158, 12, 182); add('checkpoint', [0, Y, 159.5]);
  add('carni_ring_curb', [0, Y, 170], { props: { radius: 11.4 } });
  add('carni_maestro_metronome', [0, Y, 170], { props: { arena: 10, gongs: 4 } });
  for (const [x, z, yaw] of [[-11, 180, 135], [11, 180, -135]]) add('carni_tier_seating', [x, Y, z], { yaw });
  add('carni_bandstand', [0, Y, 181], { yaw: 180 });
  for (const [x, z] of [[-11.5, 160], [11.5, 160]]) add('carni_lamp_post', [x, Y, z]);
  return { version: 1, name: 'Three-Ring Rhythm', franchise: 'carni',
    settings: { sky: 'sunset', killY: -20, bpm: 112, musicTrack: 'carni', objectives: [{ type: 'reach_goal', label: 'Keep the beat through all three acts and outplay Maestro Metronome' }], objectiveMode: 'all' },
    parts: P };
}

// ======================================================================== 2. The Midway at Dusk (open exploration)
export function midwayAtDusk() {
  const { P, add, floor, tent } = builder('mad');
  const npc = (type, pos, yaw) => add(type, pos, { yaw, props: { dialogue: NPC_DIALOGUE[type] } });
  const mark = (name, label, pos, color = '#ffd23a') => add('rpg_map_marker', pos, { props: { name, label, color } });
  // ---- hub: the fairground square (32 x 32)
  floor('carni_sawdust_floor', -16, -16, 16, 16); add('start', [0, Y, -12]);
  add('mv_save_station', [-11, Y, -12], { props: { name: 'Fairground Square' } });
  add('mv_map_station', [11, Y, -12], { props: { area: 'all', name: 'Fair map' } });
  add('carni_bulb_arch', [0, Y, -15]); add('carni_clock_tower', [0, Y, 2]); add('carni_bandstand', [9, Y, 9], { yaw: -135 });
  npc('carni_npc_barker', [-3, Y, -8], 160); npc('carni_npc_keysmith', [4, Y, -6], -140); npc('carni_npc_latchford', [-8, Y, -4], 100);
  npc('carni_npc_gus', [8, Y, 2], -90);
  add('carni_ticket_booth', [-12, Y, 6], { yaw: 90 }); add('carni_vh_carousel_kart', [-6, Y, 10], { yaw: 30 }); add('carni_vh_highwheel', [-9, Y, 12], { yaw: 60 });
  for (const [x, z] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) add('carni_lamp_post', [x, Y, z]);
  add('signpost', [2.5, Y, -11], { yaw: 180, props: { text: 'East: the Midway games. North: the cog yard (Poster Wall). South: the pier (Ride Turnstile). West: the bandstand and the big top.' } });
  // ---- east: the Midway (quest 1: tickets)
  floor('carni_midway_path', 16, -8, 40, 8);
  add('carni_whack_a_cog', [26, Y, 6], { yaw: 180, props: { target: 6, beats: 32, prize: 3 } });
  add('carni_high_striker', [34, Y, 6.2], { yaw: 180, props: { prize: 3 } });
  add('carni_duck_gallery', [26, Y, -6.5], { props: { channel: 'D' } });
  add('carni_game_stall', [36, Y, -6], { yaw: 0 }); add('carni_prize_wall', [39.5, Y, 0], { yaw: -90 });
  for (const [x, z] of [[19, 0], [21, 0], [23, 0], [30, 0], [32, 0], [37, 2]]) add('carni_ticket', [x, Y + 0.3, z]);
  add('mv_carni_mainspring_trunk', [38, Y, -1], { yaw: -90 });
  add('carni_balloon_bunch', [18, Y, 6]); add('carni_popcorn_stand', [18, Y, -6], { yaw: 90 });
  // ---- north: the Poster Wall and the cog yard (quest 2: wind the barrel, ride the Ferris Wheel to the platform)
  floor('carni_boardwalk', -2, 16, 2, 20); add('mv_carni_poster_wall', [0, Y, 18], { props: { width: 4.2 } });
  floor('carni_boardwalk', -12, 20, 12, 40);
  add('carni_ferris_wheel', [0, Y, 34], { props: { start: 0, belt: 'F', per: 14 } });
  add('carni_mainspring_barrel', [-6, Y, 24], { props: { channel: 'F', per: 20 } });
  add('signpost', [-3.5, Y, 22], { yaw: 180, props: { text: 'Wind the Mainspring Barrel: it powers the Ferris Wheel belt.' } });
  add('carni_gear_cog', [-8, Y, 32], { props: { radius: 2.5, motor: true } }); add('carni_gear_cog', [-8, Y, 37.3], { props: { radius: 2.5 } });
  add('carni_rigging_catwalk', [6.8, Y, 34], { props: { height: 6 } }); mark('wheel_platform', 'Wheel platform', [6.8, Y + 6, 34]);
  add('mv_carni_wristband_key', [6.8, Y + 6, 36]);
  add('carni_ticket', [6.8, Y + 6.4, 32]);
  // ---- south: the Ride Turnstile and the pier (quest 3: the key thieves); the prize-crate secret
  floor('carni_boardwalk', -2, -20, 2, -16); add('mv_carni_ride_turnstile', [0, Y, -18], { props: { width: 4.2 } });
  floor('carni_boardwalk', -6, -48, 6, -20);
  for (const z of [-26, -34, -42]) { add('carni_pier_deck', [-9, -2, z]); add('carni_pier_deck', [9, -2, z]); }
  add('carni_tin_drummer', [-2, Y, -32], { props: { $group: 'key_thieves' } }); add('carni_tin_drummer', [2, Y, -40], { props: { $group: 'key_thieves' } });
  add('carni_vh_swan_pedalo', [-9, Y, -30]); add('carni_queue_rails', [3.5, Y, -24]);
  add('mv_carni_acrobat_trunk', [0, Y, -45.5]);
  add('rpg_loot_chest', [4, Y, -46], { yaw: -30, props: { table: 'sw_prize', name: 'Prize crate' } });
  floor('carni_boardwalk', 6, -36, 14, -32); add('mv_carni_crate_wall', [7, Y, -34], { yaw: 90, props: { width: 4.2 } });
  add('mv_carni_prize_heart', [12, Y, -34]);
  add('mv_carni_ticket_stub', [-4, Y + 0.3, -46]);
  // ---- west: the bandstand and the Calliope (quest 4)
  floor('carni_sawdust_floor', -32, -8, -16, 8);
  add('carni_calliope_organ', [-28, Y, 2], { yaw: 90, props: { pads: 4, tune: '1324', channel: 'C' } }); mark('calliope', 'Calliope Organ', [-25, Y, 2]);
  npc('carni_npc_pip_quaver', [-22, Y, -4], 60);
  add('carni_tempo_lever', [-20, Y, 6], { yaw: 180 }); add('carni_hay_bale', [-30, Y, -6]);
  add('mv_carni_ticket_stub', [-30, Y + 0.3, 6]);
  // ---- north-west: the Trapeze Curtain and the big top (quest 5: the high rigging; the Master Winding Key)
  add('mv_carni_trapeze_curtain', [-24, Y, 10], { props: { width: 4.2 } }); floor('carni_boardwalk', -26, 8, -22, 12);
  floor('carni_sawdust_floor', -36, 12, -12, 36);
  tent(-24, 24, [0]); add('carni_circus_ring', [-24, Y, 24]);
  npc('carni_npc_volanta', [-21, Y, 15], 200);
  add('carni_teeter_board', [-24, Y, 22], { props: { power: 26 } });
  add('carni_rigging_catwalk', [-24, Y, 30], { props: { height: 7 } }); mark('high_rigging', 'High rigging', [-24, Y + 7, 30]);
  add('mv_carni_master_key_pickup', [-24, Y + 7, 32]);
  add('carni_tent_pole', [-24, Y, 34]); add('carni_tier_seating', [-31, Y, 20], { yaw: 90 }); add('carni_tier_seating', [-17, Y, 20], { yaw: -90 });
  add('mv_carni_ticket_stub', [-24, Y + 7.3, 28]);
  // ---- north-east: the Funhouse Door and Madame Auguri's booth (quest 6); the Big Top seal and the Goal Star
  floor('carni_boardwalk', 12, 26, 16, 30); add('mv_carni_funhouse_door', [14, Y, 28], { yaw: 90, props: { width: 4.2 } });
  floor('carni_sawdust_floor', 16, 16, 40, 40);
  add('carni_madame_auguri', [28, Y, 32], { yaw: 180, props: { arena: 11 } });
  add('carni_fortune_tent', [36, Y, 20], { yaw: -45 }); add('carni_poster_wall', [39.6, Y, 28], { yaw: -90 });
  add('mv_carni_big_top_seal', [28, Y, 42], { props: { width: 4.2 } }); floor('carni_boardwalk', 26, 40, 30, 44);
  floor('carni_midway_path', 22, 44, 34, 56); add('goal_star', [28, Y + 1, 51]); add('carni_marquee_sign', [28, Y, 55], { yaw: 180 });
  return { version: 1, name: 'The Midway at Dusk', franchise: 'carni',
    settings: { sky: 'sunset', killY: -30, bpm: 132, musicTrack: 'carni', objectives: [{ type: 'reach_goal', label: 'Wind the carnival back up: help the townsfolk, break Madame Auguri\'s fortune and claim the Goal Star' }], objectiveMode: 'all' },
    ext: { rpg: carniRpg(), dialogues: structuredClone(DIALOGUES), quest: { start: 'all', map: true, areaNames: { hub: 'The Midway' } } },
    parts: P };
}
