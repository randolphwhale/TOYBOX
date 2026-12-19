// Starhopper Squadron Wave 4 showcases (owner w4_star). Built lazily by showcases() in index.js; every level is pure JSON.
//   1. Hull Breach Dash     tight obstacle course: the clockwork roster laid out to the beat, end to end, with checkpoints
//   2. The Pebble Belt      open exploration on the quest kit: four areas round a dock ring, ability gates, backtracking, a mini-boss
//   3. Dead Reckoning       RPG on the rpg kit: six crew with dialogue trees, a six-quest chain, loot tables, levelled foes, the Hollow Moon
//   4. Ringside Run         a full kart track from the kart kit's pieces in station metal and neon, a grid of karts + the Hull Racer
import { pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { ringsideRunTrack } from './kart.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // a deck of hull (or regolith) ground whose TOP sits at `top`, centred on x/z, w x d metres, 1 m thick
  const deck = (x, z, w, d, top = 2, style = 'star_hull') => add('star_shape_ground', [x, top - 1, z], { scale: [w / 8, 1, d / 8], props: { style } });
  const block = (x, z, w, d, top, h = top, style = 'star_hull') => add('star_shape_block', [x, top - h, z], { scale: [w / 2, h, d / 2], props: { style } });
  // a wall line along X (or Z with yaw 90) from a to b at c, h tall, leaving a door gap `gap` wide at `at` with a lintel above `door` m
  const wallLine = (axis, c, a, b, h, at, gap, door, base = 2) => {
    const seg = (s0, s1) => { const L = s1 - s0; if (L < 0.2) return; const m = (s0 + s1) / 2; const pos = axis === 'x' ? [m, base, c] : [c, base, m]; add('star_shape_wall', pos, { yaw: axis === 'x' ? 0 : 90, scale: [L / 4, h / 3, 1] }); };
    if (gap > 0) { seg(a, at - gap / 2); seg(at + gap / 2, b); const lintel = h - door; if (lintel > 0.2) add('star_shape_wall', axis === 'x' ? [at, base + door, c] : [c, base + door, at], { yaw: axis === 'x' ? 0 : 90, scale: [gap / 4, lintel / 3, 1] }); }
    else seg(a, b);
  };
  return { P, add, deck, block, wallLine };
}
const backdrop = (add, cx, cz, far = 120) => {
  add('star_gas_giant', [cx - far * 0.6, -20, cz + far], { scale: [3, 3, 3] });
  add('star_nebula_card', [cx + far * 0.5, 10, cz + far * 0.9], { yaw: -20, scale: [3, 3, 1], props: { color: 'violet' } });
  add('star_nebula_card', [cx - far, 0, cz - far * 0.2], { yaw: 80, scale: [3, 3, 1] });
};

// ================================================================== 1. Hull Breach Dash (obstacle course)
function hullBreachDash() {
  const { P, add, deck, block } = builder('hb');
  // S0 launch deck
  deck(0, 0, 10, 10); add('start', [0, 2, -3]);
  add('star_holo_sign', [3.2, 2, -2], { yaw: 200, props: { text: 'HULL BREACH: everything here keeps the beat. Watch one cycle, then go.' } });
  add('star_server_wall', [-4.6, 2, 0], { yaw: 90 }); add('star_cable_bundle', [3, 2, 3], { yaw: 90 });
  // S1 sweep deck: a Sweepbot combs the floor in rows while a Pulse Pylon skips rings across it
  deck(0, 12, 10, 14);
  add('star_sweepbot', [-4, 2, 6], { props: { width: 8, depth: 10, rowGap: 3.3, speed: 2 } });
  add('star_pulse_pylon', [3.6, 2, 15], { props: { period: 2.4, maxRadius: 6.5, ringSpeed: 5 } });
  for (const z of [8, 11, 14, 17]) add('star_chip', [-1.5, 2.3, z]);
  // S2 laser corridor (6 wide): a low beam to jump, then a high beam to crouch-slide under
  deck(0, 25, 6, 12);
  add('star_laser_skimmer', [-3, 2, 22.5], { yaw: 90, props: { beamLen: 6, range: 3, period: 3.2, beam: 'low' } });
  add('star_laser_skimmer', [-3, 2, 27.5], { yaw: 90, props: { beamLen: 6, range: 3, period: 3.2, beam: 'high', phase: 0.5 } });
  add('star_truss_beam', [-3.4, 0.8, 25], { yaw: 90, scale: [2, 1, 1] }); add('star_truss_beam', [3.4, 0.8, 25], { yaw: 90, scale: [2, 1, 1] });
  add('checkpoint', [0, 2, 30]);
  // S3 hologrid over the void: rows blink on the beat, hop row to row
  add('star_hologrid', [0, 1.65, 35], { props: { cols: 3, rows: 4, tile: 2, pattern: 'rows', beats: 2, warn: 0.45 } });
  add('star_holo_sign', [-3.4, 2, 30.5], { yaw: 150, props: { text: 'HOLOGRID: rows swap on the beat' } });
  // S4 orbit gate: an Orbitkin Shell to slip through, then the Mag Hopper's stepping discs with a Sparklet knot overhead
  deck(0, 42, 8, 6);
  add('star_orbitkin_shell', [0, 2, 42], { props: { count: 6, gaps: 2, radius: 2.4, period: 5, incline: 25 } });
  for (const z of [47.5, 51, 54.5]) add('star_shape_disc', [0, 1.5, z], { props: { style: 'star_hull' } });
  add('star_mag_hopper', [0, 2, 47.5], { props: { pads: 3, spacing: 3.5, pattern: 'line', period: 1.1 } });
  add('star_sparklet_swarm', [0, 3.6, 51], { props: { count: 4, width: 2.6, depth: 1.2, rise: 0.6, period: 6 } });
  add('star_chip', [0, 3, 49.2]); add('star_chip', [0, 3, 52.7]);
  // S5 blast-door row: run with the travelling wave
  deck(0, 65, 5, 16);
  add('star_blast_doors', [0, 2, 59], { props: { count: 4, gap: 4, period: 4, wave: 0.12, open: 0.5 } });
  add('checkpoint', [0, 2, 74]);
  // S6 crusher hall: the Pulsar Press marches its row while an Airlock Lurker guards the exit
  deck(0, 80, 6, 14);
  add('star_pulsar_press', [0, 2, 77], { props: { slots: 3, spacing: 3, height: 4, rest: 0.8 } });
  add('star_airlock_lurker', [-2.6, 2, 85.2], { yaw: 90, props: { period: 3, dist: 2.4, hide: 0.9 } });
  add('star_hull_plate', [3.6, 1, 80], { scale: [0.3, 3, 3] }); add('star_hull_plate', [-3.6, 1, 80], { scale: [0.3, 3, 3] });
  // S7 the comet gap: ride the Comet Train's ice cars across; its head burns
  add('star_comet_train', [0, 0.5, 87.5], { yaw: 180, props: { cars: 6, a: 3, b: 8, speed: 3.2, altitude: 1.5 } });
  add('star_holo_sign', [3, 2, 85.8], { yaw: 200, props: { text: 'RIDE THE ICE CARS. NOT THE HEAD.' } });
  add('star_comet_tail', [14, 9, 95], { yaw: 160 });
  // S8 the bridge: an Echo Trooper replays your route, a Satellite Lobber shells marked spots, a Gyro Sentinel guards the star
  deck(0, 114, 8, 20);
  add('checkpoint', [0, 2, 106]);
  add('star_echo_trooper', [2.5, 2, 107], { props: { delay: 2, wake: 6 } });
  add('star_satellite_lobber', [-3.2, 2, 118], { yaw: 160, props: { targets: 3, near: 4, far: 9, spread: 30, period: 2.2 } });
  add('star_gyro_sentinel', [0, 2, 116], { props: { rpm: 12, arc: 110, hp: 2 } });
  add('goal_star', [0, 3, 121]);
  add('star_antenna_farm', [3.4, 2, 122]); add('star_dead_satellite', [-12, 5, 100], { yaw: 30 });
  block(0, 98, 2, 2, -6, 2); // a lonely hull chunk under the comet gap (decor depth cue)
  backdrop(add, 0, 60);
  return {
    version: 1, name: 'Starhopper: Hull Breach Dash', franchise: 'star',
    settings: { sky: 'space', gravity: 1, killY: -14, timeLimit: 0, bpm: 100,
      objectives: [{ type: 'reach_goal', label: 'Run the breached hull to the Goal Star: every hazard keeps the beat' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== 2. The Pebble Belt (open exploration, quest kit)
function pebbleBelt() {
  const { P, add, deck, block, wallLine } = builder('pb');
  const room = (x, z, w, d, name, area, h = 2) => add('mv_room', [x, 0, z], { scale: [w / 16, h, d / 16], props: { name, area } });
  // ---- hub: the Dock Ring (save, map, warp)
  deck(0, 0, 24, 24);
  add('start', [0, 2, -3]);
  add('mv_save_station', [-7, 2, -7], { props: { style: 'star', name: 'Dock Ring' } });
  add('mv_map_station', [7, 2, -7], { props: { area: 'all', style: 'star' } });
  add('mv_warp_gate', [7, 2, 7], { props: { style: 'star', name: 'Dock Ring' } });
  add('star_holo_sign', [0, 2, 3.5], { yaw: 180, props: { text: 'PEBBLE BELT. East: Tether Reach. North: Zero-G Shaft (airlock). West: Gravity Terraces. South: Reactor.' } });
  add('npc_star_scrap', [-3, 2, 6], { yaw: 160 });
  room(0, 0, 24, 24, 'Dock Ring', 'Dock Ring');
  room(23, 0, 22, 14, 'Tether Gap', 'Tether Reach'); room(0, 21, 6, 18, 'Airlock Spine', 'Zero-G Shaft');
  room(-18, 0, 12, 6, 'Lock Bridge', 'Gravity Terraces'); room(0, -18, 6, 12, 'Reactor Spine', 'Reactor Deck');
  // secret closet in the hub corner: a loose hull plate hides a power cell
  add('star_shape_wall', [-10.75, 2, 9], { yaw: 90, scale: [1, 1, 1] }); add('star_shape_wall', [-7.25, 2, 9], { yaw: 90, scale: [1, 1, 1] });
  add('star_shape_wall', [-9, 2, 11.25], { scale: [1, 1, 1] }); add('star_shape_plate', [-9, 5, 9], { scale: [2.2, 1, 2.4] });
  add('mv_star_loose_plate', [-9, 2, 6.9], { props: { width: 3, height: 3, by: 'any' } });
  add('mv_star_power_cell', [-9, 2, 9.4]);
  // ---- EAST: Tether Reach (no gate). Rock stepping stones + tether posts, or ride the Shuttlebug; the Ion Keycard waits on a moon
  for (const [x, z, s] of [[16, 0, 1], [21, 2, 2], [26, -1, 3], [31, 1, 4]]) add('star_asteroid_chunk', [x, 1, z], { props: { seed: s, skin: 'dust' } });
  add('star_tether_post', [18.5, 2.4, 4], { props: { height: 3, length: 5 } }); add('star_tether_post', [28.5, 2.4, -3.5], { props: { height: 3, length: 5 } });
  add('star_shuttlebug', [13, 1, -6], { yaw: 90, props: { shape: 'line', length: 22, speed: 3, dock: 1.5, dump: false } });
  deck(42, 0, 16, 18, 2, 'star_regolith');
  room(42, 0, 16, 18, 'Tether Reach', 'Tether Reach');
  add('star_planetoid_rock', [44, 2, 0], { props: { skin: 'ice' } });
  add('mv_star_ion_key', [44, 6.1, 0], { props: { item: 'star_ion_key' } });
  add('star_orbitkin_shell', [44, 2, 0], { props: { count: 5, gaps: 2, radius: 3.4, period: 6, incline: 35 } });
  add('star_satellite_lobber', [48, 2, 6], { yaw: 225, props: { targets: 3, near: 4, far: 8, spread: 50 } });
  add('mv_shard', [38, 2.5, -6], { props: { area: 'Tether Reach' } }); add('star_glow_lichen', [37, 2, 6]); add('star_ice_spike', [49, 2, -6]);
  add('star_slingshot_star', [36, 3, 0], { yaw: -90, props: { radius: 2.5, power: 20, orbits: 2 } });
  // ---- NORTH: Zero-G Shaft behind an airlock (needs the Ion Keycard). Float up the shaft to the Moonwalk Suit
  deck(0, 21, 6, 18);
  wallLine('x', 30, -12, 12, 6.5, 0, 4.2, 4.6);
  add('mv_star_airlock', [0, 2, 30], { props: { width: 4, need: 'item:star_ion_key', style: 'star' } });
  deck(0, 42, 24, 24);
  room(0, 42, 24, 24, 'Zero-G Shaft', 'Zero-G Shaft', 3);
  add('star_zero_g_zone', [0, 2, 42], { props: { width: 8, height: 18, depth: 8, drag: 1.2, lift: 5 } });
  add('star_drift_jelly', [-1.5, 6, 42], { props: { radius: 2.5, period: 7, plane: 'upright' } });
  add('star_drift_jelly', [1.5, 12, 42], { props: { radius: 2.5, period: 7, plane: 'upright', phase: 0.5 } });
  deck(0, 51, 8, 6, 16);
  add('mv_star_moonwalk_pod', [0, 16, 51.5], { props: { ability: 'star_moonwalk', style: 'star' } });
  add('star_holo_sign', [3.8, 2, 37], { yaw: 200, props: { text: 'ZERO-G SHAFT: hold Jump to rise, Crouch to sink.' } });
  add('mv_warp_gate', [8, 2, 36], { props: { style: 'star', name: 'Zero-G Shaft' } });
  add('mv_shard', [-9, 2.5, 50], { props: { area: 'Zero-G Shaft' } }); add('star_hydro_bed', [-8, 2, 34]); add('star_vent_floor', [8, 2, 48]);
  // ---- WEST: Gravity Terraces behind a gravity lock (needs the Moonwalk Suit). Terraces 5.5 m up: Comet Suit + Black Box
  deck(-18, 0, 12, 6);
  wallLine('z', -24, -12, 12, 7, 0, 4.2, 5);
  add('mv_star_gravity_lock', [-24, 2, 0], { yaw: 90, props: { width: 4, height: 5, need: 'ability:star_moonwalk', look: 'barrier', style: 'star' } });
  deck(-46, 0, 44, 24, 2, 'star_regolith');
  room(-46, 0, 44, 24, 'Gravity Terraces', 'Gravity Terraces', 2);
  block(-40, -2, 8, 8, 7.5, 5.5, 'star_regolith');
  add('mv_star_comet_pod', [-40, 7.5, -2], { props: { ability: 'star_comet', style: 'star' } });
  block(-60, 4, 8, 8, 7.5, 5.5, 'star_regolith');
  add('mv_star_black_box', [-60, 7.5, 4], { props: { item: 'star_black_box' } });
  add('star_sweepbot', [-34, 2, 6], { props: { width: 10, depth: 4, rowGap: 2, speed: 2.2, push: 6 } });
  add('mv_warp_gate', [-30, 2, -8], { props: { style: 'star', name: 'Terraces' } });
  add('star_monolith', [-52, 2, -8]); add('star_starlight_tree', [-30, 2, 9]); add('star_moon_arch', [-50, 2, 9]);
  add('mv_shard', [-66, 2.5, -9], { props: { area: 'Gravity Terraces' } });
  add('star_holo_sign', [-27, 2, -4], { yaw: 90, props: { text: 'TERRACES: too high for normal boots.' } });
  // ---- SOUTH: Reactor Deck behind the Reactor Seal (Black Box + Comet Suit). Warden Halo guards the Goal Star
  deck(0, -18, 6, 12);
  wallLine('x', -24, -14, 14, 7, 0, 5.2, 5.4);
  add('mv_star_reactor_seal', [0, 2, -24], { yaw: 180, props: { width: 5, height: 5, need: 'item:star_black_box + ability:star_comet', style: 'star' } });
  deck(0, -40, 32, 32);
  room(0, -40, 32, 32, 'Reactor Deck', 'Reactor Deck', 2);
  add('star_warden_halo', [0, 2, -42], { props: { arena: 13 } });
  add('star_echo_trooper', [5, 2, -28], { props: { delay: 2.5, wake: 6 } });
  add('star_reactor_core', [-12, 2, -52]); add('star_reactor_core', [12, 2, -52]);
  add('mv_shard', [13, 2.5, -27], { props: { area: 'Reactor Deck' } });
  // ---- belt dressing: drifting moons and pebbles round the ring (decor), far backdrop
  add('star_peanut_moon', [22, -6, 26], { yaw: 30 }); add('star_half_moon', [-22, -1, 30]); add('star_rock_ring', [26, -10, -30], { scale: [1.5, 1, 1.5] });
  add('star_planetoid', [-30, 10, 30], { props: { size: 3, style: 'moss' } });
  add('star_asteroid_chunk', [18, 8, 18], { props: { seed: 2 } }); add('star_asteroid_chunk', [-16, 12, -20], { props: { seed: 3 } });
  backdrop(add, 0, 0, 140);
  return {
    version: 1, name: 'Starhopper: The Pebble Belt', franchise: 'star',
    settings: { sky: 'space', gravity: 1, killY: -24, timeLimit: 0,
      objectives: [{ type: 'reach_goal', label: 'Find the Ion Keycard, both suits and the Black Box, unseal the Reactor and beat Warden Halo' }], objectiveMode: 'all' },
    ext: { quest: { start: 'basic', energy: 3, map: true, areaNames: { 'Dock Ring': 'Dock Ring', 'Tether Reach': 'Tether Reach', 'Zero-G Shaft': 'Zero-G Shaft', 'Gravity Terraces': 'Gravity Terraces', 'Reactor Deck': 'Reactor Deck' } } },
    parts: P,
  };
}

// ================================================================== 3. Dead Reckoning (RPG kit)
const T = (id, nodes, start) => [id, { start: start || nodes[0].id, nodes }];
function deadReckoning() {
  const { P, add, deck, block, wallLine } = builder('dr');
  // ---- the waystation concourse (north), the cargo bay (east), the observation deck (west), the long spoke south to the moon
  deck(0, 0, 40, 32); deck(30, 0, 20, 20); deck(-28, 4, 16, 16, 3.5); deck(0, -30, 8, 28); deck(0, -58, 40, 28, 2, 'star_regolith');
  add('star_shape_stairs_wide', [-19, 2, 4], { yaw: -90, scale: [0.5, 1, 0.75] });
  add('start', [0, 2, 12], { yaw: 180 });
  add('rpg_signpost', [3, 2, 10], { pid: 'wp_concourse', yaw: 180, props: { name: 'Concourse' } });
  add('star_holo_sign', [-3, 2, 10], { yaw: 160, props: { text: 'WAYSTATION DEAD RECKONING. Talk to crew with a gold ! for jobs; everyone else knows something.' } });
  // quest givers (gold !)
  add('rpg_quest_giver', [-8, 2, 4], { yaw: 90, pid: 'g_juno', props: { name: 'Quartermaster Juno', look: 'merchant', style: 'star', quest: 'dr_power, dr_mites', lines: 'Lights on, mites gone. Best shift in a month.' } });
  add('rpg_quest_giver', [-30, 3.5, 8], { yaw: 90, pid: 'g_bex', props: { name: 'Navigator Bex', look: 'scholar', style: 'star', quest: 'dr_chart, dr_pip', lines: 'The stars are where I left them. Mostly.' } });
  add('rpg_quest_giver', [8, 2, -8], { yaw: -90, pid: 'g_rho', props: { name: 'Captain Rho', look: 'captain', style: 'star', quest: 'dr_beacon, dr_moon', lines: 'Dead Reckoning holds. Because of you.' } });
  // the six crew (dialogue trees in ext.dialogues)
  add('npc_star_wrenna', [12, 2, 6], { yaw: -120, props: { name: 'Mechanic Wrenna', dialogue: 'dr_wrenna', wander: 1 } });
  add('npc_star_odo', [-12, 2, -8], { yaw: 60, props: { name: 'Odo', dialogue: 'dr_odo', wander: 1 } });
  add('npc_star_lumen', [-26, 3.5, 0], { yaw: 90, props: { name: 'Doctor Lumen', dialogue: 'dr_lumen', wander: 0 } });
  add('npc_star_vey', [4, 2, -12], { yaw: 200, props: { name: 'Pilot Vey', dialogue: 'dr_vey', wander: 1 } });
  add('npc_star_scrap', [16, 2, -10], { yaw: -60, props: { name: 'Scrap', dialogue: 'dr_scrap', wander: 2 } });
  add('npc_star_pip', [34, 2, 7], { yaw: -90, pid: 'pip', props: { name: 'Pip', tag: 'pip', dialogue: 'dr_pip', wander: 0, flee: false } });
  // shop, rest, shrine, companions
  add('vendor_stall', [14, 2, 12], { yaw: -90, props: { title: 'Galley & Spares', stock: 'rpg:heart_tonic:8, rpg:zoom_brew:14, rpg:spark_cracker:10, rpg:star_brew:40' } });
  add('rpg_rest_spot', [-16, 2, 12], { yaw: 90, props: { name: 'Crew Bunks' } });
  add('rpg_stat_shrine', [-16, 2, -12], { yaw: 45, pid: 'sh_core', props: { mode: 'point', stat: 'grit' } });
  add('rpg_companion_recruit', [6, 2, 2], { yaw: 160, pid: 'c_vey', props: { archetype: 'retired_knight', name: 'Deckhand Tam', look: 'star' } });
  // quest places + loot
  add('rpg_map_marker', [-30, 3.5, -1], { props: { name: 'obs_deck', label: 'Observation Deck', color: '#7fe3ff' } });
  add('rpg_map_marker', [30, 2, 0], { props: { name: 'cargo_bay', label: 'Cargo Bay', color: '#ffb347' } });
  add('rpg_map_marker', [0, 2, -46], { props: { name: 'beacon', label: 'Beacon Mast', color: '#ff8a2e' } });
  add('rpg_map_marker', [0, 2, -62], { props: { name: 'moon_core', label: 'Hollow Moon', color: '#ff5a5a' } });
  add('star_antenna_farm', [0, 2, -46]);
  for (const [x, z] of [[17, -14], [-18, -2], [24, 8]]) add('rpg_loot_chest', [x, 2, z], { yaw: x > 0 ? -90 : 90, pid: `ice_${x}_${z}`, props: { table: 'ice_cores', look: 'iron', name: 'Coolant locker' } });
  add('rpg_loot_chest', [-33, 3.5, 2], { yaw: 90, pid: 'ch_chart', props: { table: 'chart', look: 'crystal', name: 'Chart case' } });
  add('rpg_loot_chest', [36, 2, -6], { yaw: -90, pid: 'ch_cargo', props: { table: 'star_salvage', look: 'iron', name: 'Cargo crate' } });
  // dressing
  wallLine('x', 16, -20, 20, 4, 0, 0, 0);
  for (const x of [-12, 12]) add('star_server_wall', [x, 2, 15.4]);
  for (const [x, z] of [[-6, -14], [10, 14]]) add('star_hydro_bed', [x, 2, z]);
  add('star_tube_corridor', [20, 2, 0], { yaw: 90 }); add('star_cargo_crate', [33, 2, -8]); add('star_cargo_crate', [34, 2, -8]); add('star_cargo_crate', [33.5, 2.9, -8]);
  add('star_space_console', [-30, 3.5, 11]); add('star_monolith', [-34, 3.5, -2]);
  // ---- cargo bay mites (level 1-3), the spoke (level 3-4), the moon field (level 5-7) and the Hollow Moon
  add('rpg_level_zone', [30, 2, 0], { scale: [1.2, 1, 1.2], props: { min: 1, max: 3 } });
  for (const [x, z, t] of [[26, -4, 'star_rock_mite'], [32, 3, 'star_rock_mite'], [28, 6, 'star_hull_crawler'], [35, -2, 'star_hull_crawler']]) add(t, [x, 2, z], { props: { $group: 'mites' } });
  add('rpg_level_zone', [0, 2, -30], { scale: [0.6, 1, 1.8], props: { min: 3, max: 4 } });
  add('star_zap_trooper', [0, 2, -26], { props: { $group: 'spoke', $lvl: 3 } }); add('star_trundle_bot', [2, 2, -36], { props: { $group: 'spoke', $lvl: 4, $rank: 'elite', $loot: 'star_salvage' } });
  add('rpg_rest_spot', [-2.6, 2, -40], { yaw: 90, props: { name: 'Spoke Airlock' } });
  add('rpg_level_gate', [0, 2, -44.5], { props: { need: 'level', value: 4, openText: 'The moon hatch cycles open.' } });
  wallLine('x', -44.5, -20, 20, 4, 0, 4.4, 4.4);
  add('rpg_level_zone', [0, 2, -58], { scale: [2.5, 1, 1.7], props: { min: 5, max: 7 } });
  add('star_meteor_mole', [-12, 2, -52], { props: { $group: 'moon', $lvl: 5 } }); add('star_plasma_slug', [12, 2, -54], { props: { $group: 'moon', $lvl: 6 } });
  add('star_chrono_cadet', [-14, 2, -64], { props: { $group: 'moon', $lvl: 6, $rank: 'elite', $loot: 'treasure_m' } });
  add('star_hollow_moon', [0, 2, -64], { props: { $group: 'boss', $lvl: 8, $rank: 'boss', arena: 16 } });
  add('rpg_loot_chest', [16, 2, -66], { yaw: -90, pid: 'ch_moon', props: { table: 'treasure_l', look: 'royal', name: 'Moon vault' } });
  for (const [x, z] of [[-17, -48], [17, -48], [-17, -68], [17, -68]]) add('star_ice_spike', [x, 2, z]);
  add('star_half_moon', [-10, 2, -70]); add('star_glow_lichen', [8, 2, -50]);
  backdrop(add, 0, -20, 130);
  const rpg = {
    enemyLevel: 'auto', spread: 1, xpRate: 1.3, lootRate: 1,
    loot: {
      ice_cores: { label: 'Coolant locker', rolls: 1, guaranteed: [{ give: 'crystal_shard', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 60, n: [3, 6] }, { give: 'heart_tonic', w: 40, n: [1, 1] }] },
      chart: { label: 'Chart case', rolls: 1, guaranteed: [{ give: 'star_map', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 1, n: [5, 10] }] },
      star_salvage: { label: 'Star salvage', rolls: 2, entries: [{ give: 'gear:@star', w: 20, n: [1, 1] }, { give: 'spark_cracker', w: 30, n: [1, 2] }, { give: 'heart_tonic', w: 30, n: [1, 2] }, { give: 'zoom_brew', w: 20, n: [1, 1] }] },
    },
    quests: [
      { id: 'dr_power', name: 'Lights Out', giver: 'Quartermaster Juno', summary: 'The concourse runs on spare coolant cores. Fetch three crystal cores from the coolant lockers.',
        offer: 'Half the lights are out and the galley freezer is singing. Three crystal cores from the coolant lockers, please. Quickly.', thanks: 'Lights! Heat! You are my favourite person this shift.',
        steps: [{ type: 'collect', item: 'crystal_shard', n: 3 }, { type: 'bring', item: 'crystal_shard', n: 3, who: 'Quartermaster Juno' }], rewards: { xp: 70, sparks: 20, items: [{ id: 'heart_tonic', n: 2 }] } },
      { id: 'dr_mites', name: 'Hull Mites', giver: 'Quartermaster Juno', requires: 'dr_power', summary: 'Rock mites and hull crawlers are chewing the cargo bay seals.',
        offer: 'Now the lights are on I can SEE the mites. Clear four out of the cargo bay?', thanks: 'Seals holding. Take this, it fell off a freighter. Legally.',
        steps: [{ type: 'defeat', enemy: 'mites', n: 4 }, { type: 'talk', who: 'Quartermaster Juno' }], rewards: { xp: 110, sparks: 30, table: 'star_salvage' } },
      { id: 'dr_chart', name: 'The Lost Chart', giver: 'Navigator Bex', requires: 'dr_mites', summary: 'Bex needs the old star map from the chart case on the observation deck.',
        offer: 'We are flying by dead reckoning, which is fine until it is not. My star map is in the chart case up on the deck. Bring it?', thanks: 'There you are, old friend. And there is the beacon mast. Of course.',
        steps: [{ type: 'goto', where: 'obs_deck', radius: 5 }, { type: 'collect', item: 'star_map', n: 1 }, { type: 'bring', item: 'star_map', n: 1, who: 'Navigator Bex' }], rewards: { xp: 120, sparks: 25 } },
      { id: 'dr_pip', name: 'Walk Pip Home', giver: 'Navigator Bex', requires: 'dr_chart', summary: 'Pip wandered into the cargo bay to look at the stars. Walk them back to Bex.',
        offer: 'My apprentice Pip went to the cargo bay window and has not come back. Walk them home? They get lost in thought. And in corridors.', thanks: 'Pip! What did we say about corridors?',
        steps: [{ type: 'goto', where: 'cargo_bay', radius: 6 }, { type: 'escort', who: 'pip', where: 'Navigator Bex', radius: 3 }, { type: 'talk', who: 'Navigator Bex' }], rewards: { xp: 90, sparks: 20, items: [{ id: 'zoom_brew', n: 1 }] } },
      { id: 'dr_beacon', name: 'Light the Beacon', giver: 'Captain Rho', requires: 'dr_pip', summary: 'Ignite the beacon mast at the end of the south spoke so ships can find us.',
        offer: 'Bex found the chart; now ships need to find US. Down the south spoke is the beacon mast. Ignite it. Mind the patrol bots.', thanks: 'I can see the beacon from the bridge. Good work, cadet.',
        steps: [{ type: 'useAt', where: 'beacon', verb: 'Ignite' }, { type: 'talk', who: 'Captain Rho' }], rewards: { xp: 160, sparks: 40, table: 'star_salvage' } },
      { id: 'dr_moon', name: 'The Hollow Moon', giver: 'Captain Rho', requires: 'dr_beacon', summary: 'The beacon woke something in the hollow moon below. Reach level 4, go through the moon hatch and stop it.',
        offer: 'The beacon woke the moon. The WHOLE moon. It is hollow, and it is angry. You will need level 4 to pass the hatch.', thanks: 'The moon is quiet. The station is yours to command any time, cadet.',
        steps: [{ type: 'goto', where: 'moon_core', radius: 8 }, { type: 'defeat', enemy: 'boss', n: 1 }, { type: 'talk', who: 'Captain Rho' }], rewards: { xp: 400, sparks: 100, table: 'treasure_l', skill: 1 } },
    ],
  };
  const dialogues = Object.fromEntries([
    T('dr_wrenna', [
      { id: 'a', say: 'Mind the cable, cadet. Need something fixed, or just here to watch a genius work?', emote: 'happy', choices: [{ label: 'What is wrong with the lights?', goto: 'b' }, { label: 'Any tips?', goto: 'c' }, { label: 'Just watching.', goto: '$end' }] },
      { id: 'b', if: { quest: 'dr_power', state: 'done' }, else: 'b2', say: 'Nothing, now! Those cores you found are humming like a choir.', goto: '$end' },
      { id: 'b2', say: 'Coolant cores ran dry. Juno is handing out the job; the lockers have spares, one per locker.', emote: 'worried', goto: '$end' },
      { id: 'c', say: 'Rest at the crew bunks before the spoke. And the cargo crates? Stomp the crawlers, never the mites from the front.', goto: '$end' },
    ]),
    T('dr_odo', [
      { id: 'a', say: 'Beep. Odo, station butler unit. How may I misplace your luggage today?', choices: [{ label: 'Tell me about the station.', goto: 'b' }, { label: 'Tell me a joke.', goto: 'c' }] },
      { id: 'b', say: 'Dead Reckoning: four decks, one spoke, one moon below. The moon is hollow. Nobody asks why. I ask why. Daily.', goto: '$end' },
      { id: 'c', say: 'Why did the comet stay home? It had too many tails to finish. {wave}Beep.{/}', emote: 'happy', goto: '$end' },
    ]),
    T('dr_lumen', [
      { id: 'a', say: 'Doctor Lumen, ship medic. You look all in one piece. Let us keep it that way.', choices: [{ label: 'Any medicine?', goto: 'b' }, { label: 'What is below the station?', goto: 'c' }] },
      { id: 'b', say: 'The galley sells heart tonics. Drink one before you meet anything bigger than you.', goto: '$end' },
      { id: 'c', if: { quest: 'dr_beacon', state: 'done' }, else: 'c2', say: 'The moon is moving. Its shell rings when it slams. Watch the ceiling, and keep moving.', emote: 'worried', goto: '$end' },
      { id: 'c2', say: 'Just rock. Quiet rock. Very quiet. I prefer it that way.', goto: '$end' },
    ]),
    T('dr_vey', [
      { id: 'a', say: 'Pilot Vey. My ship is the shiny one. Well. The one that used to be shiny.', choices: [{ label: 'Can I fly it?', goto: 'b' }, { label: 'How do I get stronger?', goto: 'c' }] },
      { id: 'b', say: 'After you light the beacon, maybe. Until then she stays on the pad.', goto: '$end' },
      { id: 'c', say: 'Every job you finish teaches you something. The moon hatch will not open for anyone under level four.', goto: '$end' },
    ]),
    T('dr_scrap', [
      { id: 'a', say: 'Psst. Scrap. I find things. Things find me. Want to know where the good loot is?', choices: [{ label: 'Yes.', goto: 'b' }, { label: 'No thanks.', goto: 'c' }] },
      { id: 'b', say: 'Cargo crate by the bay window. And the elite bot on the spoke always carries salvage. Always.', emote: 'happy', goto: '$end' },
      { id: 'c', say: 'Your loss. I will be here. Finding things.', goto: '$end' },
    ]),
    T('dr_pip', [
      { id: 'a', if: { quest: 'dr_pip', state: 'active' }, else: 'b', say: 'Oh! Is it time to go back? I was counting stars. I got to eleventy.', emote: 'surprised', goto: '$end' },
      { id: 'b', say: 'Bex says the stars are where she left them. I think one moved. That one. No, that one.', goto: '$end' },
    ]),
  ]);
  return {
    version: 1, name: 'Starhopper: Dead Reckoning', franchise: 'star',
    settings: { sky: 'space', gravity: 1, killY: -20, timeLimit: 0, objectives: [{ type: 'reach_goal', label: 'Help the crew of Dead Reckoning and silence the Hollow Moon' }], objectiveMode: 'all' },
    ext: { rpg, dialogues },
    parts: P,
  };
}

// ================================================================== 4. Ringside Run (kart track)
function ringsideRun() {
  const base = 1;
  const parts = ringsideRunTrack(base);
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = Math.min(64, Math.ceil((mx[0] - mn[0] + 60) / 8)), sz = Math.min(64, Math.ceil((mx[1] - mn[1] + 60) / 8));
  const out = [{ id: 'rr_ground', type: 'star_shape_ground', pos: [r3(cx), 0, r3(cz)], rot: 0, yaw: 0, scale: [sx, 1, sz], props: { style: 'star_regolith' } }, ...parts];
  let n = 0; const add = (type, pos, o = {}) => out.push({ id: 'rrx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} });
  const grid = parts[0]; const gp = (l, f) => localToWorld(grid, [l, DECK_Y, f]);
  add('kart_race_controller', gp(0, 20), { yaw: grid.yaw, props: { trackName: 'Ringside Run', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  add('start', gp(0, 10), { yaw: grid.yaw });
  add('star_hull_racer', gp(-9.5, 20), { yaw: grid.yaw });
  const byIdx = parts.filter((q) => q.type !== 'star_kt_launch_gantry'); // placement indices skip the finish arch piece
  const onPiece = (idx, f, lat = 0) => { const p = byIdx[idx]; const s = pieceGeom(p).segs[0]; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dy = 0, dyaw = 0) => { const k = onPiece(idx, f, lat); add(type, [k.pos[0], k.pos[1] - DECK_Y + dy, k.pos[2]], { yaw: k.yaw + dyaw, props }); return k; };
  put('kart_item_row', 7, 0.5, 0, { count: 4, spacing: 2.6 }, 0.6, 90); put('kart_item_row', 13, 0.5, 0, { count: 4, spacing: 2.6 }, 0.6, 90);
  put('kart_coin_line', 1, 0.1, 0, { count: 5, shape: 'zigzag' }, 0.6);
  put('kt_lamp_posts', 0, 0.2, 0, { width: 15 }); put('kt_arrow_board', 2, 0.5, 11); put('kt_arrow_board', 14, 0.5, 9.5);
  // station dressing off the road (ground level)
  for (const [i, f, l, t] of [[0, 0.4, -16, 'star_antenna_farm'], [5, 0.5, -22, 'star_dead_satellite'], [8, 0.5, 18, 'star_server_wall'], [11, 0.5, -20, 'star_monolith'], [13, 0.5, 22, 'star_starlight_tree'], [2, 0.5, -24, 'star_peanut_moon'], [15, 0.5, 20, 'star_half_moon'], [6, 0.3, 18, 'star_ice_spike']]) {
    const k = onPiece(i, f, l); add(t, [k.pos[0], base, k.pos[2]], { yaw: k.yaw });
  }
  backdrop(add, cx, cz, 180);
  return { version: 1, name: 'Starhopper: Ringside Run', franchise: 'star', settings: { sky: 'space', killY: -40, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish Ringside Run in the top 3' }], objectiveMode: 'all' }, ext: { v: 3, kart: { track: { name: 'Ringside Run' } } }, parts: out };
}

let _lv = null;
export const starLevels = () => (_lv ||= [hullBreachDash(), pebbleBelt(), deadReckoning(), ringsideRun()]);
