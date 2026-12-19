// crumb Wave 4 showcases (docs/V3_WAVE4.md): three levels, each built lazily (functions, cached in index.js).
//   1. "Five-Minute Fry-Up"     a tight, linear obstacle course: all thirteen clockwork kitchen enemies, each in its course role,
//                                over four counters (floor run, gap guards, the steam lift to the high shelf, the drop to the finish).
//   2. "The Great Pantry"       open, ability-gated exploration on the quest kit with an RPG quest chain: Jelly Shrine -> Jelly Grate
//                                -> Golden Whisk -> Lid Hatch -> cellar save room + Hot Sauce Shrine -> Caramel Door -> Oven Mitt ->
//                                Hot Oven Door -> the Souffle Sultan. Six townsfolk with dialogue trees, a Biscuit Nook party corner
//                                (home kit furniture), a crumb pet trainer (battle kit), a secret shortbread wall, levelled enemies.
//   3. "Sunday Roast Raceway"   a full kart race (kart kit) on a candy-themed piece track, with all eight crumb kitchen hazards.
import { pieceGeom, localToWorld, dirToWorld, DECK_Y, layChain, closeChain } from '../../parts/kit_kart_track.js';
import { DIALOGUES, rpgData } from './town.js';
import { QUEST_DEFS } from './powers.js';
import { racewayTrack } from './kart.js';

// code-built levels write each mv_crumb_* part's own defaults (need / style / ability / item / by / size) into its props, so
// quest-kit parts read a prop the level leaves out from their OWN def (CONTRACTS3 section 19), so levels stay bare

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: { ...(o.props || {}) } }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  return { P, add };
}

// ================================================================== 1. Five-Minute Fry-Up
export function fryUpLevel() {
  const { P, add } = builder('fry');
  const sign = (pos, text, yaw = 180) => add('signpost', pos, { yaw, props: { text } });
  // counter 1 (top y 1): floor hazards
  add('crumb_counter_top', [0, 0, 9], { scale: [1.5, 1, 2.4] });            // x -6..6, z -0.6..18.6
  add('start', [0, 1, 1], { yaw: 0 });
  sign([3.5, 1, 2], 'Five-Minute Fry-Up! Every kitchen clock ticks on the same beat: learn it and run.');
  add('crumb_rolling_pin_patrol', [-3, 1, 6], { yaw: 90, props: { range: 6, speed: 2.4, pause: 0.5 } });  // floor hazard: jump it
  add('coin_line', [0, 1.6, 8], { props: { count: 4, spacing: 1.2 } });
  add('crumb_pea_stream', [0, 1, 12], { props: { shape: 'circle', radius: 3, count: 6, speed: 2.2 } });      // swarm: thread the gaps
  add('crumb_egg_timer', [-4, 1, 16], { yaw: 90, props: { range: 7, speed: 1.4, fuse: 4 } });               // patrol with a ring
  add('crumb_icing_drip', [0, 1, 18.4], { props: {} });
  // gap 1 (3 m) guarded by a whisk top on counter 2
  add('crumb_counter_top', [0, 0, 30], { scale: [1.5, 1, 2] });             // z 22..38
  add('crumb_whisk_top', [-3, 1, 23.5], { yaw: 90, props: { dashLen: 6, dashSpeed: 9, rest: 1.4 } });     // gap guard
  add('crumb_meatball_orbit', [0, 1, 30], { props: { radius: 3, arms: 2, balls: 1 } });                   // area denial
  add('crumb_cupcake_heart', [5, 1, 27]);
  add('crumb_toast_popper', [-4, 1, 35.5], { props: { period: 3, height: 3, hang: 1.4 } });               // timed platform
  add('crumb_kettle_puffer', [3, 1, 36], { props: { period: 3.5, up: 1.8, lift: 9, column: 7 } });        // timed lift up
  add('crumb_fork_ladder', [5.6, 1, 37.6], { yaw: 180 });
  sign([-1, 1, 33.5], 'Ride the kettle steam (or the toast) up to the spice shelf');
  // counter 3 (top y 6): the high shelf
  add('crumb_counter_top', [0, 5, 47], { scale: [1.5, 1, 2] });             // z 39..55, top 6
  add('crumb_cleaver_chopper', [0, 6, 42], { props: { marks: 4, spacing: 2, order: '1324' } });          // ceiling crusher: read the order
  add('crumb_jelly_guard', [0, 6, 48.5], { props: { width: 3, depth: 2 } });                             // shield: soften it with heat
  add('crumb_candle', [-4.5, 6, 47.5], { props: { lit: false, power: 1.4, radius: 4 } });
  sign([4.2, 6, 46], 'Jelly Guards bounce you off. Light the candle: warm jelly goes soft.');
  add('crumb_pepper_mortar', [3.5, 6, 54], { yaw: 180, props: { marks: 3, first: 3, spacing: 2.5, every: 1.6 } });  // lobber
  add('coin_line', [-3, 6.6, 51], { props: { count: 4, spacing: 1 } });
  // counter 4 (top y 1): the drop and the dash home
  add('crumb_counter_top', [0, 0, 67], { scale: [1.5, 1, 2.2] });           // z 58.2..75.8
  add('crumb_dumpling_hopper', [-4, 1, 60], { yaw: 90, props: { hops: 3, dist: 2.5, height: 1.6 } });     // bounceable stepping stone
  add('crumb_sugar_caravan', [3, 1, 62], { props: { shape: 'loop', width: 4, depth: 6, count: 3, speed: 1.4 } });  // ride the cubes
  add('crumb_napkin_flag', [5, 1, 70]);
  add('crumb_echo_eclair', [0, 1, 64], { yaw: 180, props: { delay: 2.5, wake: 6 } });                    // chaser: it replays your path
  sign([-3, 1, 66], 'The Echo Eclair copies your steps 2.5 s late. Keep moving!');
  add('goal_star', [0, 1.5, 74]);
  for (const [x, z] of [[-9, 10], [9, 20], [-9, 40], [9, 60], [-9, 70]]) add('crumb_salt_shaker', [x, 0, z]);
  add('crumb_lollipop_tree', [8, 0, 4]); add('crumb_lollipop_tree', [-8, 0, 30]);
  add('ground_slab', [0, -0.6, 38], { scale: [4, 1, 7] });
  return { version: 1, name: 'Crumb: Five-Minute Fry-Up', franchise: 'crumb',
    settings: { sky: 'day', killY: -12, timeLimit: 300, gravity: 1, musicTrack: 'crumb', objectives: [{ type: 'reach_goal', label: 'Reach the Goal Star before the timer pings' }], objectiveMode: 'all' },
    ext: { v: 3 }, parts: P };
}

// ================================================================== 2. The Great Pantry
export function pantryLevel() {
  const { P, add } = builder('pan');
  const wall = (x, z, len, yaw = 0, h = 2) => add('crumb_tile_wall', [x, 1, z], { yaw, scale: [len / 6, h, 1] });   // 6 m per unit, 4 m tall per unit
  const sign = (pos, text, yaw = 0) => add('signpost', pos, { yaw, props: { text } });
  // ---- the floor (top y 1) with a 4 x 4 hole for the Lid Hatch at (0, -36)
  add('crumb_counter_top', [0, 0, 7], { scale: [12, 1, 10.25] });           // z -34..48
  add('crumb_counter_top', [0, 0, -43], { scale: [12, 1, 1.25] });          // z -48..-38
  add('crumb_counter_top', [-25, 0, -36], { scale: [5.75, 1, 0.5] });
  add('crumb_counter_top', [25, 0, -36], { scale: [5.75, 1, 0.5] });
  // map rooms: free floor rooms touch the gated rooms only on their gate side (the quest doctor links touching rooms)
  add('mv_room', [3.5, 1, 4.5], { scale: [3.9375, 1, 3.8125], props: { name: 'Pantry Floor', area: 'Pantry' } });    // x -28..35, z -26..35
  add('mv_room', [-19.5, 1, -35.5], { scale: [1.1875, 1, 1.3125], props: { name: 'Spice Lane', area: 'Pantry' } });   // x -29..-10, z -46..-25
  add('mv_room', [0, 1, -28.5], { scale: [0.75, 1, 0.3125], props: { name: 'Cupboard Step', area: 'Pantry' } });     // x -6..6, z -31..-26
  add('mv_room', [41, 1, -7], { scale: [0.625, 1, 0.625], props: { name: 'Whisk Alcove', area: 'Pantry' } });        // x 36..46, z -12..-2
  // ---- hub: start, townsfolk, save lantern, map lectern, shop
  add('start', [0, 1, 20], { yaw: 180 });
  sign([3, 1, 18], 'The Great Pantry. Talk to Madame Brulee: it is somebody\'s birthday. Press the map key to see what you have found.', 180);
  add('crumb_madame_brulee', [-5, 1, 12], { yaw: 120, props: { name: 'Madame Brulee', tag: 'brulee', dialogue: 'crumb_brulee' } });
  add('crumb_osgood_strainer', [6, 1, 8], { yaw: -110, props: { name: 'Osgood Strainer', tag: 'osgood', dialogue: 'crumb_osgood' } });
  add('crumb_little_morsel', [-2, 1, 6], { yaw: 180, props: { name: 'Little Morsel', tag: 'morsel', dialogue: 'crumb_morsel' } });
  add('crumb_sir_sprinkleton', [10, 1, 16], { yaw: -90, props: { name: 'Sir Sprinkleton', dialogue: 'crumb_sprinkleton' } });
  add('crumb_pip_pepperpot', [-12, 1, 18], { yaw: 90, props: { name: 'Pip Pepperpot', dialogue: 'crumb_pip', shop: 'pip_stall' } });
  add('vendor_stall', [-15, 1, 18], { yaw: 90, pid: 'pip_stall', props: { title: 'Pip\'s Peppered Provisions', stock: 'rpg:berry_tart:6, rpg:fish_pie:10, rpg:heart_tonic:8' } });
  add('mv_save_station', [12, 1, 24], { props: { style: 'crumb', name: 'Bread Bin Lantern' } });
  add('mv_map_station', [-12, 1, 26], { props: { style: 'crumb', area: 'all', name: 'Recipe Board' } });
  add('rpg_rest_spot', [0, 1, 26], { props: { name: 'Tea Cosy Camp' } });
  // ---- party corner (home kit: the Biscuit Nook set) with Nana and the party table marker
  add('crumb_nana_nibbles', [16, 1, 2], { yaw: -90, props: { name: 'Nana Nibbles', dialogue: 'crumb_nana' } });
  add('rpg_map_marker', [19, 1, 6], { props: { name: 'party_table', label: 'Party Table', color: '#ff9ec4' } });
  add('home_f_nook_rug', [20, 1, 6], { scale: [2, 2, 2] }); add('home_f_nook_table', [20, 1, 6], { scale: [2, 2, 2] });
  add('home_f_nook_cakestand', [20, 2.6, 6], { scale: [2, 2, 2] });
  for (const [x, z, y] of [[17.5, 6, 90], [22.5, 6, -90]]) add('home_f_nook_chair', [x, 1, z], { yaw: y, scale: [2, 2, 2] });
  add('home_f_nook_teapot', [24, 1, 12], { scale: [2, 2, 2] }); add('home_f_nook_lamp', [24, 1, 1], { scale: [2, 2, 2] }); add('home_f_nook_music', [16, 1, 10], { yaw: 90, scale: [2, 2, 2] });
  add('crumb_napkin_flag', [17, 1, 0]); add('crumb_napkin_flag', [23, 1, 0]);
  // ---- a crumb pet trainer and bug catching among the lollipop trees (battle + home kits)
  add('bt_trainer', [-20, 1, 6], { yaw: 90, props: { name: 'Baker Bun', title: 'Crumb Baker', cls: 'crumb', rank: 'adept', sight: 6, intro: 'Fresh out of the oven: my pets!', win: 'Crumbs... well baked, friend.', reward: 40 } });
  add('home_bug_spot', [-26, 1, 14]);
  for (const [x, z] of [[-28, 10], [-30, 18], [-24, 20], [-34, 12]]) add('crumb_lollipop_tree', [x, 1, z]);
  // ---- 1. Jelly Mould Shrine (free) in the west alcove
  add('mv_crumb_jelly_shrine', [-24, 1, -4], { yaw: 90 });
  sign([-21, 1, -1], 'A Jelly Mould Shrine. Wobbly folk squeeze through grates.', 90);
  // ---- 2. east shelves: weevil clocks (levelled), the Jelly Grate alcove with the Golden Whisk, the flour bin
  add('rpg_level_zone', [30, 1, 18], { scale: [2, 1, 2.5], props: { min: 1, max: 3 } });
  add('crumb_spice_rack_cliff', [40, 1, 12], { yaw: -90, scale: [1, 1, 1] });
  add('crumb_cereal_box_tower', [36, 1, 26], { scale: [1, 1, 1] });
  add('rpg_map_marker', [36, 7, 26], { props: { name: 'flour_bin', label: 'Flour Bin', color: '#fff6e0' } });
  add('crumb_flour_drift', [36, 7, 26], { scale: [0.6, 0.5, 0.3] });
  for (const [x, z] of [[33, 24], [33, 28], [38, 30]]) add('crumb_pancake_stack', [x, 1, z]);
  add('crumb_sugar_mite', [26, 1, 14], { props: { $group: 'shelf' } }); add('crumb_sugar_mite', [30, 1, 22], { props: { $group: 'shelf' } });
  add('crumb_egg_trooper', [28, 1, 30], { props: { $group: 'shelf' } }); add('crumb_pea_pod', [34, 1, 16], { props: { $group: 'shelf', $lvl: 3 } });
  add('crumb_egg_timer', [24, 1, 26], { yaw: 90, props: { $group: 'shelf', range: 6 } });
  add('crumb_echo_eclair', [26, 1, 34], { props: { $group: 'shelf', $rank: 'elite', $loot: 'crumb_pantry' } });
  // whisk alcove (x 36..46, z -12..-2), open side west at x 36 behind the Jelly Grate
  wall(41, -12, 10); wall(41, -2, 10); wall(46, -7, 10, 90);
  wall(36, -10.375, 3.25, 90); wall(36, -3.625, 3.25, 90);
  add('crumb_counter_top', [41, 9, -7], { scale: [1.3, 1, 1.3] });
  add('mv_crumb_jelly_grate', [36, 1, -7], { yaw: 90 });
  add('mv_crumb_golden_whisk', [42, 1, -7]);
  add('mv_shard', [44, 1, -10], { props: { area: 'Pantry' } });
  // ---- 3. Lid Hatch -> the cellar (save room + Hot Sauce Shrine + recipe stand)
  // the cupboard over the cellar hole: walled and roofed, its doorway sealed by the Lid Hatch (Golden Whisk)
  wall(0, -40, 8); wall(-4, -36, 8, 90); wall(4, -36, 8, 90); wall(-2.875, -32, 2.25); wall(2.875, -32, 2.25);
  add('crumb_counter_top', [0, 9, -36], { scale: [1.1, 1, 1.1] });
  add('mv_crumb_lid_hatch', [0, 1, -32]);
  sign([3.5, 1, -30.5], 'A saucepan lid sealed with a whisk-shaped lock. The recipe archive is below.', 180);
  add('crumb_counter_top', [0, -6, -36], { scale: [2, 1, 1.5] });          // cellar floor, top -5 (x -8..8, z -42..-30)
  add('mv_room', [0, -5, -36], { scale: [1, 1.75, 0.75], props: { name: 'Recipe Cellar', area: 'Cellar' } });       // x -8..8, z -42..-30, cupboard + cellar
  for (const [x, z, len, yaw] of [[0, -42, 16, 0], [0, -30, 16, 0], [-8, -36, 12, 90], [8, -36, 12, 90]]) add('crumb_tile_wall', [x, -5, z], { yaw, scale: [len / 6, 1.25, 1] });
  add('mv_save_station', [-5, -5, -39], { props: { style: 'crumb', name: 'Cellar Lantern' } });
  add('mv_crumb_sauce_shrine', [5, -5, -39]);
  add('rpg_map_marker', [-5, -5, -32.5], { props: { name: 'recipe_stand', label: 'Recipe Stand', color: '#ffd35a' } });
  add('crumb_recipe_page', [-5, -4.2, -32.5]);
  add('crumb_kettle_geyser', [0, -5, -36], { props: {} });
  sign([3, -5, -33], 'The kettle blows you back up through the hatch. Rest at the lantern first.', 180);
  // ---- 4. Caramel Glass Door (hot sauce) -> spice yard: the Oven Mitt and a secret shortbread wall
  // yard x -46..-30, z -46..-30; door on the east wall at x -30
  wall(-38, -46, 16); wall(-38, -28, 16); wall(-46, -39.75, 12.5, 90); wall(-46, -29.25, 2.5, 90);
  wall(-47, -33.5, 2); wall(-47, -30.5, 2); wall(-48, -32, 3, 90);   // the closet behind the secret wall
  wall(-30, -42.25, 7.5, 90); wall(-30, -31.75, 7.5, 90);
  add('crumb_counter_top', [-38, 9, -37], { scale: [2.1, 1, 2.4] });
  add('mv_crumb_caramel_door', [-30, 1, -37], { yaw: 90 });
  add('mv_room', [-38, 1, -37], { scale: [1, 1, 1.125], props: { name: 'Spice Yard', area: 'Pantry' } });          // x -46..-30, z -46..-28
  add('crumb_spice_rack_cliff', [-42, 1, -42], { yaw: 90 });
  add('mv_crumb_oven_mitt', [-42, 7, -42]);
  add('crumb_pancake_stack', [-38, 1, -42]); add('crumb_layer_cake_terrace', [-40, 1, -38], { scale: [1, 2, 1] });
  add('crumb_candle', [-34, 1, -40], { props: { lit: true } });
  add('crumb_choc_block', [-36, 1, -33]);
  add('mv_crumb_biscuit_wall', [-46, 1, -32], { yaw: 90 });
  add('crumb_fork_ladder', [-40.9, 1, -40], { yaw: 90, props: { length: 6 } });
  add('mv_heart_vessel', [-47, 1, -32]);
  add('crumb_jelly_guard', [-36, 1, -36], { props: { $group: 'yard', $lvl: 4, width: 3, depth: 3 } });
  // ---- 5. Hot Oven Door (oven mitt) -> the Old Oven: Souffle Sultan
  // oven x -16..16, z 36..48 (north), door on its south wall at z 36
  wall(-8.875, 36, 14.25); wall(8.875, 36, 14.25);
  add('crumb_counter_top', [0, 9, 42], { scale: [4.1, 1, 1.6] }); wall(0, 48, 32); wall(-16, 42, 12, 90); wall(16, 42, 12, 90);
  add('mv_crumb_oven_door', [0, 1, 36]);
  add('mv_room', [0, 1, 42], { scale: [2, 1, 0.75], props: { name: 'The Old Oven', area: 'Oven' } });             // x -16..16, z 36..48
  add('rpg_map_marker', [0, 1, 39], { props: { name: 'old_oven', label: 'Old Oven', color: '#ff5a2a' } });
  add('crumb_souffle_sultan', [0, 1, 43], { props: { $group: 'oven', $lvl: 6, $rank: 'boss' } });
  for (const x of [-10, 10]) add('crumb_hob', [x, 1, 44], { props: { power: 1.2, radius: 5 } });
  add('goal_star', [-12, 1.5, 46]);
  add('rpg_loot_chest', [12, 1, 46], { yaw: -90, props: { table: 'crumb_oven', look: 'royal', name: 'Oven hoard' } });
  sign([4, 1, 33], 'The Old Oven. Only an Oven Mitt can open this door.', 180);
  // ---- dressing
  for (const [x, z] of [[-40, 40], [40, 42], [-44, 0], [44, 4], [-20, -20], [20, -22]]) add('crumb_salt_shaker', [x, 1, z]);
  add('crumb_fruit_bowl', [-22, 1, 34]); add('crumb_teacup', [24, 1, -14]); add('crumb_cupcake_mound', [-14, 1, -18]);
  add('crumb_sprinkle_scatter', [0, 1, 12], { scale: [3, 1, 3] });
  add('crumb_fridge_magnets', [-6.6, 1, 15.6], { yaw: 120, props: { text: 'HAPPY B DAY' } });
  for (const [x, z] of [[8, -20], [-8, -24], [20, 30]]) add('crumb_sugar_coin', [x, 1.5, z]);
  // (added last so the other part ids keep their numbers) the cellar is low (5 m to the pantry floor): a closer, steeper camera while the hero is down there (w4_retro)
  add('cam_volume', [0, -5, -36], { scale: [2, 1.2, 1.5], props: { name: 'cellar_cam', mode: 'zoom', dist: 5, pitch: 32, fov: 64, priority: 2, blend: 0.5 } });
  return { version: 1, name: 'Crumb: The Great Pantry', franchise: 'crumb',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, musicTrack: 'crumb', objectives: [{ type: 'reach_goal', label: 'Light the Old Oven: the Goal Star waits behind the Souffle Sultan' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'basic', map: true, energy: 3, areaNames: { Pantry: 'The Great Pantry', Cellar: 'Recipe Cellar', Oven: 'The Old Oven' } }, rpg: rpgData(), dialogues: structuredClone(DIALOGUES) },
    parts: P };
}

// ================================================================== 3. Sunday Roast Raceway
export function racewayLevel() {
  const base = 1;
  const parts = racewayTrack(base);
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = Math.min(32, Math.ceil((mx[0] - mn[0] + 60) / 8)), sz = Math.min(32, Math.ceil((mx[1] - mn[1] + 60) / 8));
  const out = [{ id: 'srr_ground', type: 'crumb_counter_top', pos: [r3(cx), 0, r3(cz)], rot: 0, yaw: 0, scale: [sx, 1, sz], props: {} }, ...parts];
  let n = 0; const add = (type, pos, o = {}) => out.push({ id: 'srrx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: [1, 1, 1], props: o.props || {} });
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p).segs[seg]; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dyaw = 0) => { const k = on(idx, f, lat); add(type, k.pos, { yaw: k.yaw + dyaw, props }); return k; };
  // race: controller on the grid, themed karts (ice-cream body, button wheels, parasol kite), items and coins
  const grid = parts[0]; const gp = (l, f) => localToWorld(grid, [l, DECK_Y, f]);
  const g = on(0, 0.88); add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Sunday Roast Raceway', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  add('kart_racer', gp(3, 24), { yaw: grid.yaw, props: { body: 'icecream', wheels: 'buttons', kite: 'parasol', paint: 'pink', number: 1 } });
  add('kart_racer', gp(-3, 20), { yaw: grid.yaw, props: { body: 'saucer', wheels: 'sponge', kite: 'balloons', paint: 'yellow', number: 2 } });
  add('start', gp(7.5, 24), { yaw: grid.yaw });
  add('crumb_vh_biscuit_bolt', gp(-9.5, 26), { yaw: grid.yaw });
  for (const [idx, f] of [[9, 0.5], [14, 0.5]]) { const q = on(idx, f); add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  for (const [idx, f] of [[2, 0.5], [16, 0.8]]) { const q = on(idx, f); add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  put('kt_banner_arch', 0, 0.88, 0, { width: 15 });
  put('kt_grandstand', 0, 0.45, -11, { length: 22 }, 90);
  for (const [i, f, l] of [[2, 0.5, -26], [5, 0.4, -24], [8, 0.5, -20], [10, 0.5, 18], [11, 0.4, -22]]) { const k = on(i, f, l); add('crumb_lollipop_tree', [k.pos[0], base, k.pos[2]]); }
  for (const [i, f, l] of [[6, 0.4, -16], [6, 0.7, 16], [2, 0.3, 20]]) { const k = on(i, f, l); add('crumb_salt_shaker', [k.pos[0], base, k.pos[2]]); }
  return { version: 1, name: 'Crumb: Sunday Roast Raceway', franchise: 'crumb',
    settings: { sky: 'day', killY: -40, timeLimit: 0, gravity: 1, musicTrack: 'crumb', kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Sunday Roast Raceway in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Sunday Roast Raceway' } } }, parts: out };
}
