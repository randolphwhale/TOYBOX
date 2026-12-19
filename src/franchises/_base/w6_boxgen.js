// Wave 6 content (W6-10 stream 'boxgen'): Daily Box chunk data + the Box Machine part. The generator lives in
// src/systems/boxgen.js (it imports this file; this file only lazy-imports the generator, so there is no import cycle).
//
// ROLES: per-franchise role table (duplicated locally on purpose, see IDEAS2 W6-10: no cross-import with W6-09 Build Buddy).
//   floor {t, s:[base size], ch: collider height at scale 1}: scalable 'xyz' box used for every walkway (verified via registry).
//   bridge {t, s, ch}: long thin walkway spanning a gap. enemy: [[tier-1 ids], [tier-2 ids]]. deco: [ids] (placed at edges).
// CHUNKS: hand-authored pieces in a local frame: entry = (0,0,0) on a floor top, travel is +Z, `exit` = [dx,dy,dz] where the
//   next chunk's entry goes. diff 1..4. fr = null (neutral: resolved through ROLES) or a franchise id (real part ids, only used
//   in that franchise's boxes). Every chunk starts with a floor >= 4 wide covering z 0..3 (checkpoint room) and ends on a
//   floor that contains its exit point. Entries (y = floor TOP for F/BR, part bottom for P / E / D):
//   ['F', x, z0, z1, w, top=0, depth=2]  floor role spanning z0..z1, centred on x, width w
//   ['BR', x, z0, z1, top=0]             bridge role
//   ['P', type, x, y, z, props?, scale?, yaw?]   raw part
//   ['E', tier(1|2), x, z, y=0]  enemy role       ['D', x, z, y=0]  deco role (random pick)
//   ['C', x, y, z, count, spacing=1.5, arc=0]     coin_line (centred, along z)      ['T', x, y, z]  token spot (big_coin if picked)
//   route: [[x, y, z, flag]] waypoints on walkable tops for the verifier bot. flag 'j' = jump towards it from the previous
//   point, 'js' = jump onto a spring / bouncer at this point, then steer to the next point in the air, 'c' = carried (stand still on a moving
//   platform until it brings you within 1.4 m of this point).

import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { npcHub } from '../../systems/npc.js';

export const ROLES = {
  meadow: { floor: { t: 'grass_block', s: [2, 1, 2], ch: 1 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['enemy_walker', 'enemy_shell'], ['enemy_charger', 'enemy_spiky', 'enemy_bouncer']], deco: ['tree', 'bush', 'flowers'] },
  star: { floor: { t: 'star_hull_plate', s: [4, 1, 4], ch: 0.9 }, bridge: { t: 'star_glass_bridge', s: [2.4, 0.3, 8], ch: 0.3 },
    enemy: [['star_trundle_bot', 'star_blip'], ['star_zap_trooper', 'star_rock_mite', 'star_hull_crawler']], deco: ['star_antenna', 'star_crystal_spire', 'star_bubble_plant'] },
  realm: { floor: { t: 'realm_forest_block', s: [4, 2, 4], ch: 2 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['realm_squire_tin', 'realm_bog_slime'], ['realm_gobbin', 'realm_bone_rattler']], deco: ['realm_torch_post', 'realm_crystal_cluster', 'realm_banner_post'] },
  tide: { floor: { t: 'tide_dock_planks', s: [4, 1, 4], ch: 1 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['tide_deckhand_crab', 'tide_urchin'], ['tide_cutlass_swab', 'tide_powder_monkey']], deco: ['tide_palm', 'tide_coral_fan', 'tide_cannonball_pile', 'tide_kelp'] },
  gulch: { floor: { t: 'gulch_mesa_block', s: [4, 2, 4], ch: 2 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['gulch_tumble_rustler', 'gulch_rattle_coil'], ['gulch_clank_deputy', 'gulch_cactus_jack']], deco: ['gulch_cactus', 'gulch_cow_skull', 'gulch_signpost', 'gulch_wanted_board'] },
  gloom: { floor: { t: 'gloom_grave_ground', s: [4, 1, 4], ch: 1 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['gloom_pumpkin_hopper', 'gloom_candle_imp'], ['gloom_shylight', 'gloom_cauldron_blob']], deco: ['gloom_dead_tree', 'gloom_pumpkin_patch', 'gloom_lantern_post', 'gloom_glow_shrooms'] },
  fern: { floor: { t: 'fern_jungle_block', s: [2, 2, 2], ch: 2 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['fern_nipper', 'fern_trilo_roller'], ['fern_bonkhead', 'fern_sabre_cub']], deco: ['fern_giant_fern', 'fern_palm_tree', 'fern_flower_bush'] },
  frost: { floor: { t: 'frost_snow_block', s: [2, 2, 2], ch: 2 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['frost_snowball_imp', 'frost_penguin_courier'], ['frost_frostbite_fox', 'frost_icicle_hog']], deco: ['frost_pine_tree', 'frost_crystal_cluster', 'frost_snowman_deco'] },
  crumb: { floor: { t: 'crumb_sugar_cube', s: [2, 2, 2], ch: 2 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['crumb_jelly_wobbler', 'crumb_sugar_mite'], ['crumb_fork_lancer', 'crumb_gingerbread_guard']], deco: ['crumb_whisk_tree'] },
  dune: { floor: { t: 'dune_sandstone_block', s: [2, 2, 2], ch: 2 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['dune_scarab_roller', 'dune_canopic_hopper'], ['dune_bandage_dancer', 'dune_jackal_sentry']], deco: ['dune_palm', 'dune_jackal_statue', 'dune_sun_shrine'] },
  fold: { floor: { t: 'fold_kraft_block', s: [2, 2, 2], ch: 2 }, bridge: { t: 'plank_bridge', s: [2, 0.3, 6], ch: 0.3 },
    enemy: [['fold_ink_blot', 'fold_glue_slug'], ['fold_scissor_snip', 'fold_paper_samurai']], deco: ['fold_origami_pine', 'fold_blossom_tree'] },
};
export const BOX_FRANCHISES = Object.keys(ROLES);

// ------------------------------------------------------------------------------------------------ chunks
export const CHUNKS = [
  // ---------------- neutral (role-resolved, any franchise) ----------------
  { id: 'stroll', label: 'Easy Stroll', diff: 1, fr: null, exit: [0, 0, 10],
    parts: [['F', 0, 0, 10, 5], ['C', 0, 0, 5, 5, 1.5], ['D', -2.1, 3], ['D', 2.1, 7.5]],
    route: [[0, 0, 10]] },
  { id: 'gap_hop', label: 'Gap Hop', diff: 1, fr: null, exit: [0, 0, 12],
    parts: [['F', 0, 0, 4, 4], ['F', 0, 6.5, 12, 4], ['C', 0, 1.2, 5.25, 4, 1.2, 1.5], ['D', 1.6, 11]],
    route: [[0, 0, 3.6], [0, 0, 8, 'j'], [0, 0, 12]] },
  { id: 'steps_up', label: 'Big Steps', diff: 1, fr: null, exit: [0, 3, 14],
    parts: [['F', 0, 0, 4, 5, 0], ['F', 0, 4, 7, 5, 1, 3], ['F', 0, 7, 10, 5, 2, 4], ['F', 0, 10, 14, 5, 3, 5], ['C', 0, 3, 12, 3, 1.2], ['D', -2, 13]],
    route: [[0, 0, 3.4], [0, 1, 5.2, 'j'], [0, 1, 6.4], [0, 2, 8.2, 'j'], [0, 2, 9.4], [0, 3, 11.2, 'j'], [0, 3, 14]] },
  { id: 'steps_down', label: 'Tumble Down', diff: 1, fr: null, exit: [0, -2, 12],
    parts: [['F', 0, 0, 4, 5, 0], ['F', 0, 4, 8, 5, -1], ['F', 0, 8, 12, 5, -2], ['C', 0, -1, 6, 3, 1.2], ['E', 1, 1, 10, -2]],
    route: [[0, 0, 3.8], [0, -1, 7.8], [0, -2, 12]] },
  { id: 'cliff_drop', label: 'Cliff Drop', diff: 1, fr: null, exit: [0, -3, 13],
    parts: [['F', 0, 0, 5, 5, 0], ['F', 0, 7, 13, 6, -3], ['C', 0, -0.5, 6.5, 4, 1.1, 1], ['D', -2.4, 12, -3], ['D', 2.4, 9, -3]],
    route: [[0, 0, 4.8], [0, -3, 8.5], [0, -3, 13]] },
  { id: 'ramp_rise', label: 'Ramp Rise', diff: 1, fr: null, exit: [0, 2, 12],
    parts: [['F', 0, 0, 4, 5, 0], ['P', 'ramp', 0, -0.01, 6, {}, [2.5, 2, 2]], ['F', 0, 8, 12, 5, 2, 4], ['C', 0, 1.2, 6, 3, 1.2], ['D', 2, 11, 2]],
    route: [[0, 0, 3.8], [0, 1, 6], [0, 2, 8.6], [0, 2, 12]] },
  { id: 'bridge_cross', label: 'Bridge Crossing', diff: 1, fr: null, exit: [0, 0, 14],
    parts: [['F', 0, 0, 4, 5], ['BR', 0, 4, 10, 0], ['F', 0, 10, 14, 5], ['C', 0, 0, 7, 4, 1.4], ['D', -2, 12.5]],
    route: [[0, 0, 4], [0, 0, 10], [0, 0, 14]] },
  { id: 'side_step', label: 'Side Step', diff: 1, fr: null, exit: [4, 0, 10],
    parts: [['F', 0, 0, 6, 4], ['F', 4, 4, 10, 4], ['C', 2, 0, 5, 3, 1.2], ['D', -1.4, 1.2]],
    route: [[0, 0, 3], [2.5, 0, 5.5], [4, 0, 10]] },
  { id: 'gap_double', label: 'Double Gap', diff: 2, fr: null, exit: [0, 0, 14],
    parts: [['F', 0, 0, 4, 4], ['F', 0, 6.5, 8.5, 3], ['F', 0, 11, 14, 4], ['C', 0, 0.5, 7.5, 2, 1.2], ['T', 0, 2.8, 7.5]],
    route: [[0, 0, 3.7], [0, 0, 7.6, 'j'], [0, 0, 8.3], [0, 0, 12, 'j'], [0, 0, 14]] },
  { id: 'zigzag', label: 'Zig Zag Isles', diff: 2, fr: null, exit: [0, 0, 18],
    parts: [['F', 0, 0, 3.2, 4], ['F', 1.5, 5, 8, 3], ['F', -1.5, 10, 13, 3], ['F', 0, 15, 18, 4], ['C', 1.5, 0, 6.5, 2, 1.2], ['C', -1.5, 0, 11.5, 2, 1.2], ['T', 3.6, 0.2, 6.5]],
    route: [[0.3, 0, 3], [1.4, 0, 6.2, 'j'], [1.0, 0, 7.8], [-1.2, 0, 11.2, 'j'], [-0.8, 0, 12.8], [0, 0, 16.2, 'j'], [0, 0, 18]] },
  { id: 'patrol', label: 'Patrol Path', diff: 2, fr: null, exit: [0, 0, 12],
    parts: [['F', 0, 0, 12, 6], ['E', 1, 1.2, 6], ['E', 1, -1.5, 9], ['C', -2, 0, 6, 4, 1.4], ['P', 'item_box', 0, 2.6, 4, { contents: 'coins' }], ['D', 2.6, 11.2]],
    route: [[0, 0, 12]] },
  { id: 'spring_ledge', label: 'Spring Ledge', diff: 2, fr: null, exit: [0, 5, 11],
    parts: [['F', 0, 0, 5, 5, 0], ['P', 'spring', 0, 0, 2.4, { power: 24 }], ['F', 0, 5, 11, 5, 5, 7], ['C', 0, 5, 8, 3, 1.2], ['D', -2, 10.4, 5], ['T', 2, 9, 2.4]],
    route: [[0, 0, 1], [0, 0, 2.4, 'js'], [0, 5, 7.5], [0, 5, 11]] },
  { id: 'spike_strip', label: 'Spike Strip', diff: 2, fr: null, exit: [0, 0, 12],
    parts: [['F', 0, 0, 12, 5], ['P', 'spikes', 0, 0, 6, {}, [2.5, 1, 1]], ['C', 0, 2.4, 6, 3, 1, 0], ['D', 2.2, 11]],
    route: [[0, 0, 4.4], [0, 0, 8.8, 'j'], [0, 0, 12]] },
  { id: 'bounce_pit', label: 'Bouncer Pit', diff: 2, fr: null, exit: [0, 2, 16],
    parts: [['F', 0, 0, 4, 4, 0], ['F', 0, 6, 8, 2.4, -1.3, 3], ['P', 'jelly_bouncer', 0, -1.3, 7], ['F', 0, 11, 16, 4, 2, 5], ['C', 0, 3.5, 9, 3, 1.2, 1]],
    route: [[0, 0, 3.7], [0, 0, 7, 'js'], [0, 2, 12.5], [0, 2, 16]] },
  { id: 'pillar_hops', label: 'Pillar Hops', diff: 3, fr: null, exit: [0, 1, 20],
    parts: [['F', 0, 0, 3, 4], ['F', 0, 5, 7, 2.2, 0, 8], ['F', 0.8, 9, 11, 2.2, 0.5, 8], ['F', -0.5, 13, 15, 2.2, 1, 8], ['F', 0, 17, 20, 4, 1, 8], ['C', 0.8, 1.5, 10, 1, 1], ['T', -0.5, 3.2, 14]],
    route: [[0, 0, 2.8], [0, 0, 6, 'j'], [0.1, 0, 6.8], [0.8, 0.5, 10, 'j'], [0.4, 0.5, 10.8], [-0.5, 1, 14, 'j'], [-0.2, 1, 14.8], [0, 1, 18, 'j'], [0, 1, 20]] },
  { id: 'crumble_run', label: 'Crumble Run', diff: 3, fr: null, exit: [0, 0, 15],
    parts: [['F', 0, 0, 3, 4], ['P', 'crumble_platform', 0, -0.5, 4], ['P', 'crumble_platform', 0, -0.5, 6], ['P', 'crumble_platform', 0, -0.5, 8], ['P', 'crumble_platform', 0, -0.5, 10], ['F', 0, 11, 15, 4], ['C', 0, 0, 7, 4, 2]],
    route: [[0, 0, 3], [0, 0, 11.5], [0, 0, 15]] },
  { id: 'firebar_plaza', label: 'Fire Bar Plaza', diff: 3, fr: null, exit: [0, 0, 12],
    parts: [['F', 0, 0, 12, 7], ['P', 'fire_bar', 0, 0, 6, { length: 2.6, speed: 70 }], ['C', -2.8, 0, 6, 4, 1.4], ['E', 2, 2.5, 10], ['D', 3, 1]],
    route: [[-2.9, 0, 2.5], [-2.9, 0, 9.5], [0, 0, 12]] },
  { id: 'ferry', label: 'Sky Ferry', diff: 3, fr: null, exit: [0, 0, 18],
    parts: [['F', 0, 0, 4, 4], ['P', 'moving_platform', 0, -0.5, 5.5, { offset: [0, 0, 6], speed: 2.6, pause: 0.6, startOnStep: true }], ['F', 0, 13, 18, 4], ['C', 0, 1.5, 8.5, 4, 1.4], ['D', 1.6, 16.5]],
    route: [[0, 0, 3.8], [0, 0, 5.4], [0, 0, 11.4, 'c'], [0, 0, 14.5], [0, 0, 18]] },
  { id: 'gauntlet', label: 'Foe Gauntlet', diff: 3, fr: null, exit: [0, 0, 16],
    parts: [['F', 0, 0, 16, 6], ['E', 2, 1.5, 6], ['E', 2, -1.5, 10], ['E', 1, 0, 13], ['P', 'heart', 2.4, 0, 2], ['C', 0, 0, 8, 6, 1.6], ['D', -2.6, 15.2], ['D', 2.6, 15.2]],
    route: [[0, 0, 16]] },
  { id: 'high_low', label: 'High Road, Low Road', diff: 2, fr: null, exit: [0, 0, 16],
    parts: [['F', 0, 0, 16, 5], ['F', 3.5, 5, 7, 2, 1.5, 3.5], ['F', 3.5, 8.5, 10.5, 2, 3, 5], ['F', 3.5, 12, 14, 2, 1.5, 3.5], ['E', 1, -1, 8], ['C', -1, 0, 8, 5, 1.4], ['T', 3.5, 3, 9.5]],
    route: [[0, 0, 16]] },
  { id: 'stair_tower', label: 'Stair Tower', diff: 3, fr: null, exit: [-4, 4, 12],
    parts: [['F', 0, 0, 4, 4, 0], ['F', 0, 4, 7, 4, 1.5, 3.5], ['F', -2, 7, 10, 4, 3, 5], ['F', -4, 10, 14, 4, 4, 6], ['E', 2, -4, 12.5, 4], ['C', -2, 3, 8.5, 2, 1.2], ['T', 1.8, 4.3, 8.5]],
    route: [[0, 0, 3.4], [0, 1.5, 5.4, 'j'], [-0.6, 1.5, 6.4], [-1.8, 3, 8.4, 'j'], [-3, 3, 9.6], [-4, 4, 11.4, 'j'], [-4, 4, 12]] },
  { id: 'saw_alley', label: 'Saw Alley', diff: 4, fr: null, exit: [0, 0, 16],
    parts: [['F', 0, 0, 3, 4], ['F', 0, 5, 7.5, 2.2, 0, 6], ['P', 'saw', 1.7, 0, 6.2], ['F', 0, 10, 12.5, 2.2, 0.8, 6], ['P', 'saw', -1.7, 0.8, 11.2], ['F', 0, 14.5, 16, 4, 0.8, 6], ['T', 0, 3.2, 11.2], ['E', 2, 0.8, 15.5, 0.8]],
    route: [[0, 0, 2.8], [0, 0, 6, 'j'], [0, 0, 7.3], [0, 0.8, 11, 'j'], [0, 0.8, 12.3], [0, 0.8, 15.2, 'j'], [0, 0.8, 16]] },
  { id: 'narrow_beam', label: 'Narrow Beams', diff: 4, fr: null, exit: [0, 0, 18],
    parts: [['F', 0, 0, 3, 4], ['F', 0, 3, 9, 1.2, 0, 6], ['F', 1.6, 11, 15, 1.2, 0, 6], ['F', 0, 15, 18, 4, 0, 6], ['E', 1, 0, 6.5], ['C', 1.6, 0, 13, 3, 1.3]],
    route: [[0, 0, 3], [0, 0, 8.6], [1.5, 0, 11.8, 'j'], [1.6, 0, 15.2], [0, 0, 18]] },

  // ---------------- franchise chunks (real part ids, only in that franchise's boxes) ----------------
  { id: 'star_asteroids', label: 'Asteroid Skip', diff: 2, fr: 'star', exit: [0, 0, 16],
    parts: [['F', 0, 0, 3, 4], ['P', 'star_asteroid', 0, -1.6, 5.5], ['P', 'star_asteroid', 1, -1.6, 9], ['F', 0, 12, 16, 4], ['C', 0, 0.6, 7.3, 3, 1.2, 1], ['P', 'star_crystal_spire', -1.6, 0, 14.5]],
    route: [[0, 0, 2.8], [0, 0, 5.4, 'j'], [0.4, 0, 6.4], [1, 0, 9, 'j'], [0.6, 0, 10], [0, 0, 13, 'j'], [0, 0, 16]] },
  { id: 'star_glassway', label: 'Star-Glass Walk', diff: 1, fr: 'star', exit: [0, 0, 16],
    parts: [['F', 0, 0, 4, 4], ['P', 'star_glass_bridge', 0, -0.3, 8], ['F', 0, 12, 16, 4], ['P', 'star_antenna', 1.6, 0, 1.4], ['C', 0, 0, 8, 5, 1.5], ['E', 1, 0, 14]],
    route: [[0, 0, 4], [0, 0, 12], [0, 0, 16]] },
  { id: 'realm_battlements', label: 'Battlements', diff: 2, fr: 'realm', exit: [0, 2, 14],
    parts: [['F', 0, 0, 4, 4], ['P', 'realm_castle_block', -1, 0, 5], ['P', 'realm_castle_block', 1, 0, 5], ['F', 0, 6, 10, 4, 2, 4], ['P', 'realm_torch_post', -1.6, 2, 9.4], ['F', 0, 10, 14, 4, 2, 4], ['E', 2, 0.5, 12, 2], ['C', 0, 2, 8, 3, 1.2]],
    route: [[0, 0, 3.4], [0, 2, 5.2, 'j'], [0, 2, 14]] },
  { id: 'tide_docks', label: 'Dock Hops', diff: 2, fr: 'tide', exit: [0, 0, 16],
    parts: [['F', 0, 0, 3, 4], ['P', 'water', 0, -1.2, 8.5, {}, [2, 1, 2]], ['P', 'tide_dock_planks', 0, -1, 5.5, {}, [0.6, 1, 0.6]], ['P', 'tide_dock_planks', -1, -1, 9, {}, [0.6, 1, 0.6]], ['P', 'tide_dock_planks', 0.5, -1, 12.5, {}, [0.6, 1, 0.6]], ['F', 0, 13.7, 16, 4], ['P', 'tide_palm', 1.7, 0, 15.2], ['C', 0, 0.3, 9, 4, 2.2]],
    route: [[0, 0, 2.8], [0, 0, 5.4, 'j'], [-0.4, 0, 6.4], [-1, 0, 9, 'j'], [-0.3, 0, 10], [0.5, 0, 12.4, 'j'], [0.3, 0, 14], [0, 0, 16]] },
  { id: 'gulch_boardwalk', label: 'Boardwalk Run', diff: 2, fr: 'gulch', exit: [0, 0, 18],
    parts: [['F', 0, 0, 4, 4], ['P', 'gulch_boardwalk', 0, -1, 7], ['P', 'gulch_boardwalk', 2, -1, 12.6, {}, [1, 1, 0.7]], ['F', 0, 14.6, 18, 4], ['P', 'gulch_cactus', -1.6, 0, 16.8], ['E', 1, 2, 12.6], ['C', 0, 0, 7, 4, 1.4]],
    route: [[0, 0, 4], [0, 0, 9.8], [1.8, 0, 11.6, 'j'], [2, 0, 14.4], [0, 0, 18]] },
  { id: 'gloom_tombs', label: 'Tombstone Steps', diff: 2, fr: 'gloom', exit: [0, 0.71, 16],
    parts: [['F', 0, 0, 3, 4], ['P', 'gloom_tomb_slab', 0, -0.3, 5.2, {}, [1.4, 1.4, 1]], ['P', 'gloom_tomb_slab', -1, 0.1, 8.4, {}, [1.4, 1, 1]], ['P', 'gloom_tomb_slab', 0.6, 0.1, 11.6, {}, [1.4, 1, 1]], ['F', 0, 13, 16, 4, 0.71], ['P', 'gloom_lantern_post', 1.6, 0.71, 15.4], ['C', 0, 1.2, 8.4, 3, 3.2], ['E', 1, -1, 2]],
    route: [[0, 0, 2.8], [0, 0.7, 5.2, 'j'], [-0.4, 0.7, 6.2], [-1, 0.81, 8.4, 'j'], [-0.2, 0.81, 9.6], [0.6, 0.81, 11.6, 'j'], [0.3, 0.81, 12.8], [0, 0.71, 16]] },
  { id: 'fern_moss', label: 'Mossy Climb', diff: 3, fr: 'fern', exit: [0, 3, 18],
    parts: [['F', 0, 0, 3, 4], ['P', 'fern_mossy_slab', 0, 0.5, 5], ['P', 'fern_mossy_slab', -1.2, 1.5, 8.5], ['P', 'fern_mossy_slab', 0.8, 2.5, 12], ['F', 0, 14.5, 18, 4, 3, 6], ['P', 'fern_giant_fern', 1.4, 3, 17], ['C', -1.2, 2.4, 8.5, 1, 1], ['T', 0.8, 4.6, 12]],
    route: [[0, 0, 2.8], [0, 1, 5, 'j'], [-0.5, 1, 6.2], [-1.2, 2, 8.5, 'j'], [-0.4, 2, 9.6], [0.8, 3, 12, 'j'], [0.5, 3, 13.2], [0, 3, 15.6, 'j'], [0, 3, 18]] },
  { id: 'frost_ledges', label: 'Icicle Ledges', diff: 3, fr: 'frost', exit: [0, 2.4, 16],
    parts: [['F', 0, 0, 3, 4], ['P', 'frost_ice_ledge', 0, 0.5, 4.5], ['P', 'frost_ice_ledge', 0, 1.5, 7.5], ['P', 'frost_ice_ledge', 0, 2.1, 10.5], ['F', 0, 12, 16, 4, 2.4, 5], ['P', 'frost_snowman_deco', -1.4, 2.4, 15], ['C', 0, 2.6, 9, 3, 1.5]],
    route: [[0, 0, 2.8], [0, 0.8, 4.5, 'j'], [0, 0.8, 5.2], [0, 1.8, 7.5, 'j'], [0, 1.8, 8.2], [0, 2.4, 10.5, 'j'], [0, 2.4, 11.2], [0, 2.4, 13, 'j'], [0, 2.4, 16]] },
  { id: 'crumb_cookies', label: 'Cookie Stepping Stones', diff: 2, fr: 'crumb', exit: [0, 0, 18],
    parts: [['F', 0, 0, 3, 4], ['P', 'crumb_cookie_step', 0, -0.4, 5], ['P', 'crumb_cookie_step', 1.2, -0.4, 8.5], ['P', 'crumb_cookie_step', -0.6, -0.4, 12], ['F', 0, 14.5, 18, 4], ['P', 'crumb_whisk_tree', 1.6, 0, 17], ['C', 0, 0.2, 8.5, 3, 3.5], ['E', 1, 0, 16.5]],
    route: [[0, 0, 2.8], [0, 0, 5, 'j'], [0.5, 0, 6.3], [1.2, 0, 8.5, 'j'], [0.6, 0, 9.8], [-0.6, 0, 12, 'j'], [-0.3, 0, 13.3], [0, 0, 15.6, 'j'], [0, 0, 18]] },
  { id: 'dune_tiles', label: 'Lapis Causeway', diff: 1, fr: 'dune', exit: [0, 0, 14],
    parts: [['F', 0, 0, 4, 5], ['P', 'dune_lapis_floor', 0, -0.3, 6], ['P', 'dune_lapis_floor', 0, -0.3, 10], ['P', 'dune_sandstone_block', -2.6, -2, 8, {}, [0.6, 2.2, 0.6]], ['P', 'dune_sandstone_block', 2.6, -2, 8, {}, [0.6, 2.2, 0.6]], ['F', 0, 12, 14, 5], ['C', 0, 0, 8, 5, 1.4], ['E', 1, 1, 9]],
    route: [[0, 0, 14]] },
  { id: 'fold_clouds', label: 'Paper Clouds', diff: 3, fr: 'fold', exit: [0, 2, 17],
    parts: [['F', 0, 0, 3, 4], ['P', 'fold_paper_cloud', 0, 0, 5], ['P', 'fold_paper_cloud', 1.2, 0.8, 8.5], ['P', 'fold_paper_cloud', -0.4, 1.4, 12], ['F', 0, 14, 17, 4, 2, 5], ['P', 'fold_blossom_tree', -1.4, 2, 16], ['C', 1.2, 2, 8.5, 1, 1], ['T', -0.4, 3.6, 12]],
    route: [[0, 0, 2.8], [0, 0.7, 5, 'j'], [0.4, 0.7, 5.8], [1.2, 1.5, 8.5, 'j'], [0.6, 1.5, 9.3], [-0.4, 2.1, 12, 'j'], [-0.2, 2.1, 12.8], [0, 2, 15, 'j'], [0, 2, 17]] },
];

// ------------------------------------------------------------------------------------------------ Box Machine part
// Stand next to it and press E to open the Box Machine panel: seed input, difficulty, world, Play / Open in editor / Today's box.
function machineMesh(part, kit) {
  const g = kit.group();
  g.add(kit.roundedBox(1.6, 1.5, 1.2, 0.18, 0xff7a3a));
  g.add(kit.at(kit.roundedBox(1.7, 0.22, 1.3, 0.08, 0xffd23f), 0, 1.45, 0));
  // screen with a glowing, bobbing "?"
  g.add(kit.at(kit.box(1.1, 0.7, 0.06, 0x1d2340), 0, 0.55, 0.6));
  const q = kit.group(); q.name = 'q'; const gm = kit.glow(0x7ff3ff);
  q.add(kit.at(kit.mesh(new THREE.BoxGeometry(0.11, 0.11, 0.04), gm), 0, 0, 0));
  q.add(kit.at(kit.mesh(new THREE.BoxGeometry(0.09, 0.16, 0.04), gm), 0, 0.15, 0));
  q.add(kit.at(kit.mesh(new THREE.TorusGeometry(0.13, 0.045, 6, 16, Math.PI * 1.3), gm), 0, 0.34, 0, 0, 0, -0.75));
  q.position.set(0, 0.62, 0.64); g.add(q);
  // crank + chute
  const crank = kit.group(); crank.name = 'crank';
  crank.add(kit.at(kit.cyl(0.06, 0.06, 0.5, 'white', 8), 0, 0, 0, 0, 0, Math.PI / 2));
  crank.add(kit.at(kit.sphere(0.13, 0x4d8dff), 0.45, -0.13, 0));
  crank.position.set(0.8, 0.95, 0); g.add(crank);
  g.add(kit.at(kit.box(0.6, 0.2, 0.35, 0x8d96a3), 0, 0.05, 0.72));
  // little gift boxes on top
  for (const [x, z, c, s] of [[-0.45, -0.1, 0xff5a8a, 0.36], [0.35, 0.15, 0x34c768, 0.3], [0.05, -0.3, 0x9b6bff, 0.26]]) {
    const b = kit.box(s, s, s, c); b.position.set(x, 1.56, z); b.rotation.y = x * 2; g.add(b);
    const rib = kit.box(s + 0.02, s + 0.02, 0.06, 0xffffff); rib.position.set(x, 1.55, z); rib.rotation.y = x * 2; g.add(rib);
  }
  g.userData.refs = { q, crank };
  return g;
}

class BoxMachine extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    this.t = Math.random() * 6; this.refs = this.object3D.userData.refs || {};
    this.talkRange = 2.4; this.prompt = 'Box Machine'; this.bubbleY = 2.4; this.bubble = '';
    this._spin = 0;
  }
  interact() {
    this._spin = 1.2;
    try { this.ctx.audio?.play?.('switch', { pos: this.pos }); } catch (e) {}
    import('../../systems/boxgen.js').then((m) => m.openBoxPanel({ ctx: this.ctx, owner: this, hub: this._hub })).catch((e) => console.error('[boxgen]', e));
  }
  update(dt) {
    this.t += dt;
    try { const h = npcHub(this.ctx); if (h !== this._hub) { this._hub?.remove?.(this); this._hub = h; h.add(this); } h.tick(dt); this.bubble = h.near === this && !h.panel ? 'Roll a level' : ''; } catch (e) {}
    const r = this.refs;
    if (r.q) { r.q.position.y = 0.62 + Math.sin(this.t * 3) * 0.04; r.q.rotation.z = Math.sin(this.t * 1.7) * 0.15; }
    if (r.crank) { if (this._spin > 0) { this._spin -= dt; r.crank.rotation.x += dt * 14; } else r.crank.rotation.x += dt * 0.6; }
  }
  dispose() { try { this._hub?.remove?.(this); } catch (e) {} this._hub = null; }
}
// Hidden helper part the generator adds to every box: shows the title banner once at the start of play.
class BoxBanner extends Entity {
  constructor(part, ctx) { super(part, ctx); this.done = false; this.t = 0; }
  update(dt) {
    if (this.done) return; this.t += dt; if (this.t < 0.6) return; this.done = true;
    const p = this.part.props || {};
    import('../../ui/hud/cutscene.js').then((m) => m.cutsceneUI().banner(String(p.title || 'Daily Box'), String(p.sub || ''), p.color || '#ffb21a', 3.2)).catch(() => {});
  }
}

const boxMachine = {
  id: 'boxgen_machine', category: 'contraptions', label: 'Box Machine', franchise: 'meadow', tier: 0,
  tags: ['daily', 'random', 'generator', 'level', 'seed', 'box', 'machine'],
  description: 'Press Action next to it to roll a brand-new random level from a seed (or play today\'s Daily Box)',
  size: [1.7, 1.9, 1.3], scaleMode: 'none', props: {},
  buildMesh: machineMesh,
  colliders: () => [{ shape: 'box', offset: [0, 0, 0], half: [0.8, 0.6], h: 1.6, flags: { solid: true } }],
  create: (part, ctx) => new BoxMachine(part, ctx),
};
const boxBanner = {
  id: 'boxgen_banner', category: 'logic', label: 'Box Banner', hidden: true, franchise: 'meadow', tags: ['boxgen'],
  description: 'Shows the generated level\'s title at the start of play', size: [0.6, 0.6, 0.6], scaleMode: 'none',
  props: { title: { type: 'text', label: 'Title', default: 'Daily Box' }, sub: { type: 'text', label: 'Subtitle', default: '' } },
  buildMesh: (part, kit) => kit.group(), colliders: () => [],
  create: (part, ctx) => new BoxBanner(part, ctx),
};

// Showcase: a small plaza with the Box Machine (press E to roll a level) and a sample run to the goal.
const SP = [];
const sadd = (type, pos, o = {}) => SP.push({ id: 'b' + (SP.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
sadd('ground_slab', [0, -1, 2], { scale: [2, 1, 1.5] });
sadd('start', [0, 0, -3]);
sadd('boxgen_machine', [2.6, 0, 1.5], { yaw: -30 });
sadd('signpost', [-2.4, 0, 0.5], { yaw: 20, props: { text: 'Box Machine: press {action} to roll a level!' } });
sadd('flowers', [-4, 0, 4]); sadd('bush', [5, 0, -2]); sadd('tree', [-6, 0, -3]);
sadd('coin_line', [0, 0, 5], { props: { count: 4, spacing: 1.4 } });
sadd('grass_block', [0, -2, 13], { scale: [2, 2, 2] });
sadd('grass_block', [0, -1, 19], { scale: [2, 2, 1.5] });
sadd('coin_line', [0, 1.4, 9.5], { props: { count: 3, spacing: 1.1, arc: 1.2 } });
sadd('goal_star', [0, 1, 20]);
export const boxgenShowcase = { version: 1, name: 'Box Machine Plaza', settings: { sky: 'day', killY: -20, timeLimit: 0,
  objectives: [{ type: 'reach_goal', label: 'Hop up to the Goal Star, or roll a brand-new level at the Box Machine' }], objectiveMode: 'all' }, parts: SP };


export default [boxMachine, boxBanner];
