// Core: the pieces every maker needs to reach a system at all (SYSTEMS-MAP 4.3). These are adopted legacy anchors and plain
// tools. They keep their ids (engines find several of them by id) and are restyled in place as the successor look lands.
import planetLand from '../../parts/planetLand.js';
import groundLand from '../../parts/groundLand.js';
import road from '../../parts/road.js';
import gardenFence from '../../parts/gardenFence.js';
import gravityShape from '../../parts/gravityShape.js';
export default {
  id: 'core', label: 'Core', glyph: '\u2302', color: 0x2fb7a6, accent: 0xffc93c,
  blurb: 'The essentials: start, goals, checkpoints, terrain and water tools, logic, zones, cameras, gravity and kit anchors.',
  tags: { look: ['neutral'], mechanic: ['level flow', 'logic', 'terrain', 'water', 'camera', 'gravity', 'kits'] },
  defs: [...planetLand, ...groundLand, ...road, ...gardenFence, ...gravityShape],
  adopt: [
    // level flow
    'start', 'goal_star', 'bonus_star', 'checkpoint', 'entry_point', 'progress_door', 'star_gate', 'hub_portal', /^gateway_/, /^level_link/, /^link_door/,
    // authoring volumes
    'trigger_zone', 'territory', 'formation', 'cam_volume', 'cam_blocker', 'cam_curtain', 'path_track', 'current', 'whirl', /^wind_zone/, /^weather_zone/,
    // terrain and water tools
    // terrain: the prototype starts from the resizable block only (other shapes stay in the legacy library; old levels still load)
    'terrain_block',
    'water_block', 'water_pond', 'water_lake', 'water_ball', 'water_pipe', 'water_ocean', 'waterfall',
    // logic, cutscenes, motion, gravity
    /^logic_/, 'wave_director', 'mutator_dice', 'camera_mark', 'cutscene_trigger', 'boss_intro_trigger', /^wave_/,
    'moving_platform', 'elevator', 'signal_platform', /^gravity_(?!planet$)/,
    // kit anchors
    'kt_grid', 'kart_gp_gate', 'ladmobile', 'lassmobile', 'kart_rival', 'bt_zone', 'bt_trainer', 'bt_arena', 'card_table', 'card_binder', 'home_plot', 'home_room',
    'rpg_quest_giver', 'rpg_loot_chest', 'pz_room', 'mv_room', 'mv_gate', /^md_(?!goal_zone$)/, /^vw_/, 'ch_start_gate', 'ch_goal_gate', 'ch_goal_pole',
    // world controllers
    'sky_controller', 'weather_machine', 'match_controller', 'volley_controller', 'party_host', 'circuit_start_gate', 'style_judge', 'fusion_tome',
    'sticker_book', 'boxgen_machine', 'garage_bay', 'stable_stall',
  ],
};
