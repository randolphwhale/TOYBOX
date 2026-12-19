// W6-09 Build Buddy v1: recipe library.
// A recipe is a function (B) => void that lays out parts through the builder B in a local frame:
// origin = bottom-centre on the ground, front (+Z) faces the camera, y = 0 is the ground surface.
// Parts come from per-franchise ROLE tables (wall, floor, deco, light, enemy, reward...) resolved through
// registry.query, so one recipe reads as a castle gate in Emberhold and an airlock in Starhopper Squadron.
// Every role lists candidates best-first; locked or missing ids fall through to the next one and finally to the
// neutral meadow defaults (GENERIC). Pure data + math: no DOM, no three.js (node-testable, see verifyRoles()).

// ---------------------------------------------------------------- role tables
// floor: big walkable slab | tile: stackable block | wall: long wall | pillar: slim column | tower: tall landmark
// arch: gate | bridge: walkable span | dock: plank deck | stairs: climb piece | tree | deco: small scenery
// prop: medium landmark | house | light | fence | water | hazard | sky: thin floating platform
// enemy: small foes | brute: big foe | flyer | boss | coin | gem | heart | key | checkpoint | chest | power
export const ROLE_NAMES = ['floor', 'tile', 'wall', 'pillar', 'tower', 'arch', 'bridge', 'dock', 'stairs', 'tree', 'deco', 'prop', 'house', 'light', 'fence', 'water',
  'hazard', 'sky', 'enemy', 'brute', 'flyer', 'swimmer', 'boss', 'coin', 'gem', 'heart', 'key', 'checkpoint', 'chest', 'power'];

export const GENERIC = {
  floor: ['ground_slab'], tile: ['grass_block', 'block'], wall: ['castle_wall'], pillar: ['pillar'], tower: ['tower'], arch: ['arch_gate'],
  bridge: ['plank_bridge'], dock: ['plank_bridge'], stairs: ['stairs'], tree: ['tree'], deco: ['bush', 'flowers', 'rock'], prop: ['signpost', 'crystal_cluster', 'banner'],
  house: ['tower'], light: ['lamp_post'], fence: ['fence'], water: ['water'], hazard: ['spikes', 'saw', 'fire_bar'], sky: ['cloud_platform', 'oneway_platform'],
  enemy: ['enemy_walker', 'enemy_shell', 'enemy_spiky'], brute: ['enemy_knight', 'enemy_charger'], flyer: ['enemy_flyer'], swimmer: ['enemy_fish'], boss: ['enemy_golem', 'enemy_boss'],
  coin: ['coin'], gem: ['gem', 'big_coin'], heart: ['heart'], key: ['key'], checkpoint: ['checkpoint'], chest: ['item_box'], power: ['mystery_box', 'item_box'],
};

export const ROLES = {
  meadow: {
    floor: ['ground_slab'], tile: ['grass_block'], wall: ['castle_wall'], pillar: ['striped_pillar', 'pillar'], tower: ['tower'], arch: ['arch_gate'], bridge: ['plank_bridge'],
    stairs: ['stairs'], tree: ['tree'], deco: ['bush', 'flowers', 'rock', 'crystal_cluster'], prop: ['signpost', 'banner', 'lollipop'], house: ['tower'], light: ['lamp_post'],
    fence: ['fence'], enemy: ['enemy_walker', 'enemy_shell', 'enemy_spiky', 'enemy_bouncer'], brute: ['enemy_knight', 'enemy_charger'], flyer: ['enemy_flyer'],
    boss: ['enemy_golem'], coin: ['coin'], gem: ['big_coin', 'gem'], heart: ['heart'], key: ['key'], checkpoint: ['checkpoint'], chest: ['item_box'],
  },
  star: {
    floor: ['star_hangar_floor', 'star_hull_plate'], tile: ['star_cargo_pod'], wall: ['star_hull_wall'], pillar: ['star_reactor_pillar'], tower: ['star_antenna', 'star_fuel_tank_deco'],
    arch: ['star_airlock_arch'], bridge: ['star_glass_bridge'], dock: ['star_catwalk', 'star_glass_bridge'], stairs: ['star_hull_ramp'], tree: ['star_crystal_spire', 'star_bubble_plant'],
    deco: ['star_crater_rock', 'star_bubble_plant', 'star_space_console', 'star_cryo_pod'], prop: ['star_holo_sign', 'star_fuel_tank_deco', 'star_comm_dish_deco', 'star_ring_planet_deco'],
    house: ['star_window_corridor'], light: ['star_crystal_spire'], fence: ['star_pipe_bundle'], enemy: ['star_blip', 'star_trundle_bot', 'star_zap_trooper', 'star_hull_crawler'],
    brute: ['star_dock_loader'], flyer: ['star_orbiter', 'star_phase_wisp'], boss: ['star_vanguard_walker'], coin: ['star_chip'], gem: ['star_mega_chip'], heart: ['star_repair_kit'],
    key: ['star_data_core', 'key'], chest: ['star_cargo_crate', 'item_box'],
  },
  realm: {
    floor: ['realm_cobble_road', 'realm_forest_block'], tile: ['realm_castle_block'], wall: ['realm_crenel_wall'], pillar: ['realm_banner_post', 'realm_knight_statue'], tower: ['realm_round_tower'],
    arch: ['realm_castle_gate'], bridge: ['realm_drawbridge_deck', 'realm_stone_bridge'], dock: ['realm_drawbridge_deck'], stairs: ['realm_castle_stairs'], tree: ['realm_great_oak'],
    deco: ['realm_hay_bale', 'realm_rune_stone', 'realm_crystal_cluster', 'realm_mushroom_ring'], prop: ['realm_well', 'realm_market_stall', 'realm_weapon_rack', 'realm_knight_statue'],
    house: ['realm_thatched_hut', 'realm_tourney_tent'], light: ['realm_torch_post'], fence: ['realm_wood_fence'],
    enemy: ['realm_gobbin', 'realm_bog_slime', 'realm_squire_tin', 'realm_bone_rattler'], brute: ['realm_troll_bridgekeeper', 'realm_cursed_armour'], flyer: ['realm_bat_swarm', 'realm_hex_imp'],
    boss: ['realm_wyrm_emberjaw', 'realm_ser_cinder'], coin: ['realm_crown_coin'], gem: ['realm_forge_gem'], heart: ['realm_heart_potion'], key: ['realm_castle_key'],
    checkpoint: ['realm_banner_checkpoint'], chest: ['realm_crown_purse'],
  },
  tide: {
    floor: ['tide_beach_floor', 'tide_sand_cay'], tile: ['tide_sand_block', 'tide_reef_block'], wall: ['tide_hull_section', 'tide_rope_net_wall'], pillar: ['tide_pier_post'], tower: ['tide_lighthouse', 'tide_crows_nest'],
    arch: ['tide_sea_cave_arch'], bridge: ['tide_boardwalk'], dock: ['tide_dock_planks', 'tide_boardwalk'], tree: ['tide_palm'],
    deco: ['tide_coral_fan', 'tide_cannonball_pile', 'tide_barrel_stack', 'tide_kelp'], prop: ['tide_anchor_monument', 'tide_treasure_pile', 'tide_cannon_emplacement', 'tide_jolly_flag'],
    house: ['tide_shell_hut'], light: ['tide_jolly_flag', 'tide_pier_post'], fence: ['tide_barrel_stack'], water: ['water'],
    enemy: ['tide_deckhand_crab', 'tide_cutlass_swab', 'tide_urchin', 'tide_bilge_rat'], brute: ['tide_coral_golem', 'tide_anchor_chucker'], flyer: ['tide_gull_bandit', 'tide_parrot_spy'],
    swimmer: ['tide_hammerhead', 'tide_eel_dart'], boss: ['tide_brine_bess'], coin: ['tide_doubloon'], gem: ['tide_pearl'], heart: ['tide_clam_heart'], key: ['tide_brass_key'], chest: ['tide_treasure_chest'],
  },
  gulch: {
    floor: ['gulch_desert_floor'], tile: ['gulch_mesa_block', 'gulch_freight_crate'], wall: ['gulch_cog_wall'], pillar: ['gulch_mesa_pillar', 'gulch_smokestack'], tower: ['gulch_water_tower', 'gulch_windmill'],
    arch: ['gulch_mine_entrance'], bridge: ['gulch_boardwalk'], dock: ['gulch_boardwalk'], stairs: ['gulch_canyon_ramp'], tree: ['gulch_cactus'],
    deco: ['gulch_rock_pile', 'gulch_cow_skull', 'gulch_barrel_stack', 'gulch_water_trough'], prop: ['gulch_wanted_board', 'gulch_hitch_post', 'gulch_signpost', 'gulch_freight_crate'],
    house: ['gulch_saloon_front', 'gulch_station'], fence: ['gulch_wheel_fence'],
    enemy: ['gulch_tumble_rustler', 'gulch_clank_deputy', 'gulch_rattle_coil', 'gulch_lasso_lad'], brute: ['gulch_gold_golem', 'gulch_steam_hog'], flyer: ['gulch_vulture_vane', 'gulch_mine_bat'],
    boss: ['gulch_iron_baron', 'gulch_boiler_twins'], coin: ['gulch_nugget'], gem: ['gulch_gold_bar'], heart: ['gulch_tonic', 'heart'], chest: ['gulch_tnt_keg', 'item_box'],
  },
  gloom: {
    floor: ['gloom_grave_ground'], tile: ['block'], wall: ['gloom_bookshelf_wall'], pillar: ['gloom_grandfather_clock', 'gloom_candelabra'], tower: ['gloom_crooked_house'], arch: ['gloom_cobweb_arch'],
    stairs: ['gloom_crypt_ramp'], tree: ['gloom_dead_tree'], deco: ['gloom_gravestone', 'gloom_pumpkin_patch', 'gloom_bone_pile', 'gloom_glow_shrooms', 'gloom_grave_cross'],
    prop: ['gloom_cauldron', 'gloom_coffin_stand', 'gloom_signpost', 'gloom_tomb_slab'], house: ['gloom_witch_hut', 'gloom_crypt'], light: ['gloom_lantern_post'], fence: ['gloom_iron_fence'],
    water: ['gloom_fog_marsh', 'water'], enemy: ['gloom_pumpkin_hopper', 'gloom_candle_imp', 'gloom_shylight', 'gloom_cauldron_blob'], brute: ['gloom_mummy_wrap', 'gloom_scare_crow'],
    flyer: ['gloom_bat', 'gloom_lamp_moth'], boss: ['gloom_countess_vesper', 'gloom_headless_coachman'], coin: ['gloom_candy_corn'], gem: ['gloom_soul_wisp'], heart: ['gloom_pumpkin_pie'],
    key: ['gloom_skeleton_key'], checkpoint: ['gloom_jack_checkpoint'], chest: ['gloom_candy_bucket'],
  },
  fern: {
    floor: ['fern_mossy_slab'], tile: ['fern_temple_block', 'fern_jungle_block'], wall: ['fern_vine_wall'], pillar: ['fern_glyph_pillar'], tower: ['fern_idol_head'], arch: ['fern_bone_arch'],
    bridge: ['fern_palm_log_bridge'], dock: ['fern_palm_log_bridge'], stairs: ['fern_temple_stairs'], tree: ['fern_palm_tree'], deco: ['fern_giant_fern', 'fern_flower_bush', 'fern_fossil_skull'],
    prop: ['fern_idol_head', 'fern_ribcage_frame', 'fern_glyph_pillar'], house: ['fern_treetop_walkway'], light: ['fern_glyph_pillar'], fence: ['fern_vine_wall'],
    hazard: ['spikes', 'fern_dart_wall', 'saw'], enemy: ['fern_nipper', 'fern_trilo_roller', 'fern_tar_blob', 'fern_compy'], brute: ['fern_ankylo_basher', 'fern_bonkhead'],
    flyer: ['fern_ptero_snatcher'], boss: ['fern_grumblejaw', 'fern_stegoshield'], coin: ['fern_amber_coin'], gem: ['fern_amber_gem'], heart: ['fern_melon'], chest: ['fern_dino_egg', 'item_box'],
  },
  volt: {
    floor: ['volt_rooftop_slab', 'volt_street'], tile: ['block'], wall: ['volt_billboard'], pillar: ['volt_antenna_mast'], tower: ['volt_antenna_mast'], arch: ['volt_neon_gate'],
    bridge: ['volt_catwalk', 'volt_glass_skybridge'], dock: ['volt_catwalk'], stairs: ['volt_ramp'], tree: ['volt_holo_tree'], deco: ['volt_traffic_cone', 'volt_ac_unit', 'volt_dumpster', 'volt_rooftop_garden'],
    prop: ['volt_vending_bot', 'volt_arcade_cabinet', 'volt_satellite_dish', 'volt_neon_sign'], house: ['volt_subway_entrance'], light: ['volt_street_lamp'], fence: ['volt_neon_barrier'],
    enemy: ['volt_patrol_drone', 'volt_hack_spider', 'volt_courier_bot', 'volt_glitch'], brute: ['volt_riot_bot'], flyer: ['volt_sniper_drone'], boss: ['volt_mecha_bouncer'],
    coin: ['volt_chip_coin'], gem: ['volt_data_shard'], heart: ['volt_zap_cola'], key: ['volt_keycard'], chest: ['volt_neon_crate'],
  },
  champ: {
    floor: ['champ_turf_slab'], tile: ['block'], wall: ['champ_lockers', 'champ_climbing_wall'], pillar: ['champ_referee_chair'], tower: ['champ_scoreboard'], stairs: ['champ_foam_steps'],
    tree: ['champ_trophy_statue'], deco: ['champ_podium', 'champ_lockers', 'champ_referee_chair'], prop: ['champ_bleachers', 'champ_snack_stand', 'champ_scoreboard', 'champ_trophy_statue'],
    house: ['champ_snack_stand'], fence: ['champ_field_fence'], water: ['champ_foam_pit', 'water'],
    enemy: ['champ_puck_pup', 'champ_dodge_baller', 'champ_hurdle_hopper', 'champ_tennis_turret'], brute: ['champ_linebacker_lug', 'champ_sumo_bumper'], flyer: ['champ_shuttle_birdie'],
    boss: ['champ_grand_champion'], coin: ['champ_medal_coin'], gem: ['champ_trophy', 'champ_silver_medal'], heart: ['champ_sports_drink'],
  },
  crumb: {
    floor: ['crumb_counter_top', 'crumb_cutting_board'], tile: ['crumb_sugar_cube'], wall: ['crumb_tile_wall'], pillar: ['crumb_salt_shaker'], tower: ['crumb_mug_tower'],
    bridge: ['crumb_spoon_bridge'], dock: ['crumb_cutting_board'], stairs: ['crumb_cheese_ramp'], tree: ['crumb_whisk_tree'], deco: ['crumb_cupcake_mound', 'crumb_jam_jar', 'crumb_teacup', 'crumb_cereal_ring'],
    prop: ['crumb_cake_tiers', 'crumb_jelly_tower', 'crumb_bread_loaf'], house: ['crumb_cupboard_block'], light: ['crumb_jam_jar'], fence: ['crumb_fork_fence'], sky: ['crumb_cookie_step', 'crumb_toast_slab'],
    enemy: ['crumb_jelly_wobbler', 'crumb_sugar_mite', 'crumb_pea_pod', 'crumb_meatball_roller'], brute: ['crumb_gingerbread_guard', 'crumb_fork_lancer'], flyer: ['crumb_ice_lolly_bat', 'crumb_teabag_drifter'],
    boss: ['crumb_fridge_yeti', 'crumb_head_chef'], coin: ['crumb_sugar_coin'], gem: ['crumb_sprinkle_gem'], heart: ['crumb_cupcake_heart'], key: ['crumb_golden_spoon', 'key'], chest: ['crumb_sugar_crate'],
  },
  frost: {
    floor: ['frost_snowfield', 'frost_frozen_pond'], tile: ['frost_snow_block', 'frost_glacier_block'], wall: ['frost_glacier_block'], pillar: ['frost_ice_pillar'], tower: ['frost_lift_tower'],
    arch: ['frost_aurora_arch'], bridge: ['frost_ice_arch'], dock: ['frost_ice_ledge'], stairs: ['frost_snow_stairs'], tree: ['frost_pine_tree'],
    deco: ['frost_snowman_deco', 'frost_crystal_cluster', 'frost_crag_rock', 'frost_aurora_crystals'], prop: ['frost_festival_booth', 'frost_igloo', 'frost_bunting_poles'], house: ['frost_chalet', 'frost_igloo'],
    fence: ['frost_log_fence'], sky: ['frost_ice_ledge'], enemy: ['frost_snowball_imp', 'frost_penguin_courier', 'frost_crag_marmot', 'frost_frostbite_fox'], brute: ['frost_yodel_yeti', 'frost_snow_golem'],
    flyer: ['frost_icicle_bat', 'frost_blizzard_sprite'], boss: ['frost_chief_yodelmop', 'frost_snow_golem'], coin: ['frost_snowflake'], gem: ['frost_aurora_shard'], heart: ['frost_cocoa_mug'],
    key: ['frost_ice_key'], chest: ['frost_festival_present'],
  },
  fold: {
    floor: ['fold_craft_table'], tile: ['fold_kraft_block', 'fold_washi_block'], wall: ['fold_scroll_wall', 'fold_fan_wall'], pillar: ['fold_pencil_pillar'], tower: ['fold_pagoda'], arch: ['fold_torii_gate'],
    bridge: ['fold_arch_bridge', 'fold_ruler_bridge'], dock: ['fold_ruler_bridge'], stairs: ['fold_paper_steps'], tree: ['fold_blossom_tree', 'fold_origami_pine'],
    deco: ['fold_book_stack', 'fold_eraser_block', 'fold_origami_pine', 'fold_lily_pad'], prop: ['fold_ink_pot', 'fold_tape_roll', 'fold_book_stack'], house: ['fold_paper_house'], light: ['fold_pencil_pillar'],
    fence: ['fold_crayon_fence'], sky: ['fold_paper_cloud'], enemy: ['fold_scissor_snip', 'fold_ink_blot', 'fold_crumple_ball', 'fold_hole_punch'], brute: ['fold_eraser_brute', 'fold_paper_samurai'],
    flyer: ['fold_origami_crane'], boss: ['fold_shredder_shogun'], coin: ['fold_paper_coin'], gem: ['fold_paper_crane_gem'], heart: ['fold_heart_envelope'], checkpoint: ['fold_lantern_checkpoint'],
    chest: ['fold_card_crate'],
  },
  dune: {
    floor: ['dune_sand_floor', 'dune_lapis_floor'], tile: ['dune_sandstone_block'], wall: ['dune_tomb_wall'], pillar: ['dune_lotus_column'], tower: ['dune_obelisk'], arch: ['dune_tomb_gate'],
    bridge: ['dune_sand_arch'], stairs: ['dune_tomb_stairs'], tree: ['dune_palm'], deco: ['dune_urn_cluster', 'dune_broken_column', 'dune_sand_drift', 'dune_sun_shrine'],
    prop: ['dune_jackal_statue', 'dune_sundial', 'dune_sphinx_statue'], house: ['dune_market_awning'], light: ['dune_sun_shrine'], water: ['water'],
    enemy: ['dune_scarab_roller', 'dune_canopic_hopper', 'dune_bandage_dancer', 'dune_basket_cobra'], brute: ['dune_obsidian_golem', 'dune_jackal_sentry'], flyer: ['dune_lapis_bat', 'dune_vulture_glider'],
    boss: ['dune_pharaoh_solstice'], coin: ['dune_sun_coin'], gem: ['dune_lapis_gem'], heart: ['dune_life_loop'], key: ['dune_scarab_key'], chest: ['dune_golden_mask', 'item_box'],
  },
  stomp: {
    floor: ['stomp_park_lawn', 'stomp_street'], tile: ['stomp_floor_block'], wall: ['stomp_billboard', 'stomp_hazard_barrier'], pillar: ['stomp_traffic_light'], tower: ['stomp_apartment', 'stomp_water_tower'],
    arch: ['stomp_overpass'], bridge: ['stomp_arch_bridge'], stairs: ['stomp_on_ramp'], tree: ['stomp_toy_tree'], deco: ['stomp_toy_tree', 'stomp_toy_block_stack', 'stomp_water_tower'],
    prop: ['stomp_corner_shop', 'stomp_gas_station', 'stomp_billboard'], house: ['stomp_toy_house', 'stomp_toy_cottage'], light: ['stomp_lamp_post'], fence: ['stomp_hazard_barrier'],
    enemy: ['stomp_corps_trooper', 'stomp_windup_mecha', 'stomp_cone_hopper', 'stomp_gulpling'], brute: ['stomp_corps_tank', 'stomp_drill_tank'], flyer: ['stomp_heli_spotter'],
    boss: ['stomp_crank_walker'], coin: ['stomp_bolt_coin'], gem: ['stomp_city_medal'], heart: ['stomp_battery_heart'], key: ['stomp_corps_keycard', 'key'],
  },
};

// ---------------------------------------------------------------- role resolution
const isUsable = (d, locked) => d && !d.hidden && !(locked && locked(d));
// -> { role: [id...] } with only ids that exist (registry.query) and are not locked; falls back to GENERIC.
export function resolveRoles(registry, fr, locked = null) {
  const table = ROLES[fr] || ROLES.meadow;
  const avail = new Map();
  for (const d of registry.query({ franchise: [fr, 'meadow'] })) avail.set(d.id, d);
  const out = {};
  for (const role of ROLE_NAMES) {
    const ok = (ids) => (ids || []).filter((id) => isUsable(avail.get(id) || registry.getDef(id), locked));
    let ids = ok(table[role]);
    if (!ids.length) ids = ok(GENERIC[role]);
    out[role] = ids;
  }
  return out;
}
// For tests: every id named in ROLES/GENERIC that does not exist in the registry.
export function verifyRoles(registry) {
  const missing = [];
  const chk = (fr, role, id) => { if (!registry.getDef(id)) missing.push(`${fr}.${role}: ${id}`); };
  for (const [fr, t] of Object.entries(ROLES)) for (const [role, ids] of Object.entries(t)) for (const id of ids) chk(fr, role, id);
  for (const [role, ids] of Object.entries(GENERIC)) for (const id of ids) chk('generic', role, id);
  return missing;
}

// ---------------------------------------------------------------- builder
const r2 = (v) => Math.round(v * 100) / 100;
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clampS = (v) => Math.max(0.25, Math.min(6, v));

export function makeBuilder(registry, fr, seed = 1, locked = null) {
  const roles = resolveRoles(registry, fr, locked);
  const rng = mulberry(seed);
  const parts = [];
  const B = {
    fr, roles, parts, rng,
    rand: (a = 0, b = 1) => a + rng() * (b - a),
    jit: (a) => (rng() * 2 - 1) * a,
    has: (role) => roles[role].length > 0,
    // id for a role: i = index (wraps), undefined = random candidate
    pick(role, i) { const l = roles[role]; if (!l.length) return null; return l[(i == null ? Math.floor(rng() * l.length) : i) % l.length]; },
    def: (id) => registry.getDef(id),
    size(id, scale = [1, 1, 1]) { const s = registry.getDef(id)?.size || [1, 1, 1]; return [s[0] * scale[0], s[1] * scale[1], s[2] * scale[2]]; },
    // scale that makes id fill w x h x d (null = keep that axis), honouring the def's scaleMode
    fit(id, w, h, d) {
      const def = registry.getDef(id); const s = def?.size || [1, 1, 1]; const m = def?.scaleMode || 'none';
      const fx = w ? w / s[0] : 1, fy = h ? h / s[1] : 1, fz = d ? d / s[2] : 1;
      if (m === 'xyz') return [clampS(fx), clampS(fy), clampS(fz)].map(r2);
      if (m === 'xz') return [clampS(fx), 1, clampS(fz)].map(r2);
      if (m === 'radial') { const r = clampS(Math.min(fx, fz)); return [r2(r), r2(clampS(fy)), r2(r)]; }
      return [1, 1, 1];
    },
    put(id, x, y, z, o = {}) {
      if (!id || !registry.getDef(id)) return null;
      const scale = o.scale || [1, 1, 1];
      const p = { type: id, pos: [r2(x), r2(y), r2(z)], rot: ((o.rot || 0) % 4 + 4) % 4, yaw: r2(o.yaw || 0), scale, props: o.props || {} };
      parts.push(p); return { part: p, top: y + B.size(id, scale)[1], size: B.size(id, scale) };
    },
    // role shortcut: B.role('enemy', x, y, z, opts, index)
    role(role, x, y, z, o, i) { return B.put(B.pick(role, i), x, y, z, o); },
    // walkable area w x d centred on (x,z); one scaled slab when possible, else a grid. Returns top height.
    slab(x, z, w, d, y = 0, role = 'floor', maxH = 1) {
      const id = B.pick(role, 0); if (!id) return y;
      const s = B.size(id); const m = B.def(id)?.scaleMode;
      if (m === 'xyz' || m === 'xz') { const sc = B.fit(id, w, s[1] > maxH ? maxH : null, d); return B.put(id, x, y, z, { scale: sc }).top; }
      const nx = Math.max(1, Math.round(w / s[0])), nz = Math.max(1, Math.round(d / s[2]));
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) B.put(id, x + (i - (nx - 1) / 2) * s[0], y, z + (k - (nz - 1) / 2) * s[2]);
      return y + s[1];
    },
    // solid column of `role` from y up to y+h with a w x w footprint. Returns top.
    column(x, z, y, h, w = 2, role = 'tile') {
      const id = B.pick(role, 0); if (!id || h <= 0.05) return y;
      const m = B.def(id)?.scaleMode;
      if (m === 'xyz') return B.put(id, x, y, z, { scale: B.fit(id, w, h, w) }).top;
      const s = B.size(id); const n = Math.max(1, Math.round(h / s[1])); let top = y;
      for (let i = 0; i < n; i++) top = B.put(id, x, y + i * s[1], z).top;
      return top;
    },
    // row of `role` pieces from (x0,z0) to (x1,z1), each rotated to follow the line. Returns pieces placed.
    wallLine(x0, z0, x1, z1, y = 0, role = 'wall', h = null) {
      const id = B.pick(role, 0); if (!id) return 0;
      const len = Math.hypot(x1 - x0, z1 - z0); const s = B.size(id);
      const n = Math.max(1, Math.round(len / s[0])); const along = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
      const sc = B.fit(id, len / n, h, null);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; B.put(id, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, { rot: along ? 0 : 1, scale: sc }); }
      return n;
    },
    // reward floating just above a surface
    coin(x, y, z, role = 'coin') { return B.put(B.pick(role, 0), x, y + 0.7, z); },
    coinArc(x0, z0, x1, z1, y, n = 5, h = 2.2) { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); B.coin(x0 + (x1 - x0) * t, y + Math.sin(t * Math.PI) * h, z0 + (z1 - z0) * t); } },
    coinRing(x, z, y, r, n = 8) { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; B.coin(x + Math.cos(a) * r, y, z + Math.sin(a) * r); } },
    // a few random scenery bits in a ring band (designer scatter: no overlaps with the middle)
    scatter(role, n, x, z, y, r0, r1) {
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + B.jit(0.35); const r = B.rand(r0, r1); B.role(role, x + Math.cos(a) * r, y, z + Math.sin(a) * r, { rot: Math.floor(B.rand(0, 4)) }); }
    },
    // enemy facing the front (toward the player's approach)
    foe(role, x, y, z, i) { return B.role(role, x, y, z, { rot: 0 }, i); },
  };
  return B;
}

// ---------------------------------------------------------------- recipes (front = +Z, toward the camera)
const G = 'land', E = 'enemies', R = 'items';
export const RECIPES = [
  {
    id: 'gate', label: 'Gate', icon: 'flag', color: '#8a5cf6', tags: [G, E],
    description: 'A grand gate in a wall run, lit pillars, two guards and a coin path through.',
    build(B) {
      const top = B.slab(0, 2, 18, 12);
      const arch = B.pick('arch', 0); const aw = B.size(arch)[0];
      B.put(arch, 0, top, 0);
      const ah = B.size(arch)[1];
      for (const sx of [-1, 1]) {
        const x0 = sx * (aw / 2), x1 = sx * (aw / 2 + 6);
        B.wallLine(x0, 0, x1, 0, top, 'wall', Math.min(ah * 0.8, 4));
        B.role('pillar', x1 + sx * 0.8, top, 0);
        B.role('light', sx * (aw / 2 + 0.9), top, 2);
        B.foe('enemy', sx * 2.2, top, 4, sx > 0 ? 1 : 0);
        B.role('deco', x1 - sx * 1.5, top, 4.5, { rot: 1 });
        B.role('tree', x1 - sx * 0.5, top, -3.5);
      }
      for (let i = 0; i < 5; i++) B.coin(0, top, 6 - i * 2.4);
      B.role('heart', 0, top + 0.6, -4.5);
    },
  },
  {
    id: 'bridge', label: 'Bridge', icon: 'water', color: '#1fa2f0', tags: [G, 'water'],
    description: 'Two banks over a stream, a bridge across, lamps at the ends and coins arcing over.',
    build(B) {
      const bridge = B.pick('bridge', 0); const bs = B.size(bridge); const span = 10;
      const top = B.slab(0, 9, 10, 8); B.slab(0, -9, 10, 8);
      const w = B.pick('water', 0); const ws = B.size(w);
      B.put(w, 0, top - 0.5 - ws[1] * 0.8, 0, { scale: B.fit(w, 14, ws[1] * 0.8, span) });
      const flat = bs[1] < 0.9; const across = bs[0] > bs[2]; // some decks run along their X axis: turn them
      const sc = across ? B.fit(bridge, span + 2, null, Math.min(bs[2], 3)) : B.fit(bridge, Math.min(bs[0], 3), null, span + 2);
      B.put(bridge, 0, flat ? top - bs[1] * sc[1] * 0.5 : top - 0.4, 0, { scale: sc, rot: across ? 1 : 0 });
      const half = (across ? bs[2] * sc[2] : bs[0] * sc[0]) / 2 + 0.7;
      for (const z of [-6, 6]) for (const sx of [-1, 1]) B.role('light', sx * half, top, z);
      B.coinArc(0, 6, 0, -6, top + (flat ? 0.3 : bs[1]), 7, 2);
      B.role('tree', -3.5, top, 11); B.role('deco', 3.5, top, 10.5); B.role('tree', 3.5, top, -11); B.role('deco', -3.5, top, -10.5);
      B.foe('enemy', 1.5, top, -8.5); B.role('heart', -2, top + 0.6, 8);
    },
  },
  {
    id: 'tower', label: 'Lookout Tower', icon: 'up', color: '#3fb950', tags: [G, R],
    description: 'A landmark ringed by rising block steps to a lookout with a gem; a flyer guards the top.',
    build(B) {
      const base = B.slab(0, 0, 12, 12);
      const tw = B.pick('tower', 0); const ts = B.size(tw);
      const sc = B.fit(tw, Math.min(ts[0], 4), null, Math.min(ts[2], 4));
      B.put(tw, 0, base, 0, { scale: sc });
      const r = Math.max(ts[0] * sc[0], ts[2] * sc[2]) / 2 + 1.8; const n = 7; let top = base;
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 - (i / n) * Math.PI * 1.6; const x = Math.cos(a) * r, z = Math.sin(a) * r;
        top = B.column(x, z, base, (i + 1) * 0.9, 2);
        if (i % 2 === 1) B.coin(x, top, z);
      }
      const a = Math.PI / 2 - ((n - 1) / n) * Math.PI * 1.6;
      B.role('gem', Math.cos(a) * r, top + 0.4, Math.sin(a) * r);
      B.foe('flyer', 0, top + 2.5, -r);
      B.role('light', r + 2, base, 3); B.role('light', -r - 2, base, 3);
      B.scatter('deco', 4, 0, 0, base, r + 2.5, r + 3.5);
    },
  },
  {
    id: 'arena', label: 'Arena Ring', icon: 'enemies', color: '#ef4b4b', tags: [E, R],
    description: 'A fenced fighting ring with an open front, lit corners, a brute in the middle and a pack of foes.',
    build(B) {
      const top = B.slab(0, 0, 16, 16); const R0 = 7;
      const sides = [[-R0, -R0, R0, -R0], [-R0, -R0, -R0, R0], [R0, -R0, R0, R0], [-R0, R0, -2.5, R0], [2.5, R0, R0, R0]];
      for (const s of sides) B.wallLine(s[0], s[1], s[2], s[3], top, 'fence');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.role('pillar', sx * (R0 + 0.8), top, sz * (R0 + 0.8)); B.role('light', sx * (R0 - 1), top, sz * (R0 - 1)); }
      B.foe('brute', 0, top, -1);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; B.foe('enemy', Math.cos(a) * 4, top, Math.sin(a) * 4 - 0.5, i); }
      B.coinRing(0, -1, top, 5.5, 10);
      B.role('heart', -1.2, top + 0.6, R0 + 2); B.role('heart', 1.2, top + 0.6, R0 + 2);
      B.role('gem', 0, top + 0.5, -R0 + 1.5);
    },
  },
  {
    id: 'coin_trail', label: 'Coin Trail', icon: 'coin', color: '#e5a000', tags: [R],
    description: 'A winding trail of coins over two little hops, bordered by scenery, ending in a gem.',
    build(B) {
      const top = B.slab(0, -2, 8, 22);
      const pts = []; for (let i = 0; i < 14; i++) { const t = i / 13; pts.push([Math.sin(t * Math.PI * 2) * 2.2, 8 - t * 20]); }
      const hops = [4, 9]; const hopTop = [];
      for (const hi of hops) hopTop[hi] = B.column(pts[hi][0], pts[hi][1], top, 1, 2);
      pts.forEach(([x, z], i) => { const near = hops.find((h) => Math.abs(h - i) <= 0); const y = near != null ? hopTop[near] : top + (hops.some((h) => Math.abs(h - i) === 1) ? 0.6 : 0); B.coin(x, y, z); });
      B.role('gem', pts[13][0], top + 0.5, pts[13][1] - 1.5);
      for (let i = 0; i < 5; i++) { const z = 7 - i * 4.5; B.role(i % 2 ? 'tree' : 'deco', (i % 2 ? -1 : 1) * 4.6, top, z, { rot: i % 4 }); B.role(i % 2 ? 'deco' : 'light', (i % 2 ? 1 : -1) * 4.6, top, z - 2); }
      B.foe('enemy', 0, top, -6);
    },
  },
  {
    id: 'village', label: 'Village Corner', icon: 'map', color: '#d9587a', tags: [G],
    description: 'Two homes on a little plaza with a lamp, a landmark, trees, a fence run and a few treats.',
    build(B) {
      const top = B.slab(0, 0, 16, 14);
      B.role('house', -4.5, top, -3.5, { rot: 0 }, 0); B.role('house', 4.5, top, -3.5, { rot: 0 }, 1);
      B.role('prop', 0, top, -1, {}, 0);
      B.role('light', -2, top, 2.5); B.role('light', 2, top, 2.5);
      B.role('tree', -7, top, 3); B.role('tree', 7, top, -6.5);
      B.wallLine(-7.5, 6, -2, 6, top, 'fence'); B.wallLine(2, 6, 7.5, 6, top, 'fence');
      B.role('deco', 6, top, 3, { rot: 1 }); B.role('deco', -5.5, top, 4.5); B.role('prop', 6.5, top, 1, { rot: 3 }, 1);
      B.coinRing(0, 1.5, top, 2.2, 6); B.role('heart', 0, top + 0.6, 1.5); B.foe('enemy', -1, top, 4.5);
    },
  },
  {
    id: 'boss_pad', label: 'Boss Pad', icon: 'star', color: '#ff5a5a', tags: [E],
    description: 'A big lit stage for a boss, a checkpoint and hearts at the entrance, a prize behind.',
    build(B) {
      const top = B.slab(0, -2, 18, 18);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.role('pillar', sx * 8, top, sz * 8 - 2); B.role('light', sx * 6, top, sz * 6 - 2); }
      B.wallLine(-8, -11, 8, -11, top, 'wall');
      B.foe('boss', 0, top, -4);
      B.role('checkpoint', 0, top, 9); B.role('heart', -2, top + 0.6, 8); B.role('heart', 2, top + 0.6, 8);
      B.role('gem', 0, top + 0.5, -9); B.coinArc(-6, -9, 6, -9, top, 5, 1.5);
      B.role('power', -5, top + 2.6, 4); B.role('deco', 7, top, 5); B.role('deco', -7, top, 5);
    },
  },
  {
    id: 'garden', label: 'Garden', icon: 'land', color: '#2b9a4a', tags: [G],
    description: 'A hedged garden with a pond, a ring of trees, scattered blooms and coins tucked among them.',
    build(B) {
      const top = B.slab(0, 0, 16, 16);
      const w = B.pick('water', 0); const ws = B.size(w);
      B.put(w, 0, top - ws[1] * 0.5 * 0.6, -1, { scale: B.fit(w, 5, ws[1] * 0.6, 4) });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; B.role('tree', Math.cos(a) * 6.3, top, Math.sin(a) * 6.3 - 0.5); }
      B.scatter('deco', 8, 0, -1, top, 3.4, 5.2);
      B.wallLine(-7.8, 7.6, -2.5, 7.6, top, 'fence'); B.wallLine(2.5, 7.6, 7.8, 7.6, top, 'fence');
      B.role('light', -2, top, 7.6); B.role('light', 2, top, 7.6);
      B.coinRing(0, -1, top, 4.3, 8); B.role('gem', 0, top + 1, -1);
      B.foe('enemy', 4, top, 3, 0); B.foe('enemy', -4, top, -4, 1);
    },
  },
  {
    id: 'dock', label: 'Dock', icon: 'water', color: '#16a99c', tags: ['water', R],
    description: 'A shore and a long jetty out over the water, posts and lamps, a swimmer below and a chest at the end.',
    build(B) {
      const top = B.slab(0, 7, 14, 6);
      const w = B.pick('water', 0); const ws = B.size(w);
      B.put(w, 0, top - 0.6 - ws[1] * 0.8, -6, { scale: B.fit(w, 16, ws[1] * 0.8, 14) });
      const dock = B.pick('dock', 0); const ds = B.size(dock);
      const across = ds[0] > ds[2];
      const sc = across ? B.fit(dock, 13, ds[1] > 0.6 ? 0.6 : null, 3) : B.fit(dock, 3, ds[1] > 0.6 ? 0.6 : null, 13);
      const dh = B.size(dock, sc)[1];
      B.put(dock, 0, top - dh, -3.5, { scale: sc, rot: across ? 1 : 0 });
      for (let i = 0; i < 4; i++) { const z = 1.5 - i * 3.6; for (const sx of [-1, 1]) B.role('pillar', sx * 2.1, top - 2.5, z, { scale: B.fit(B.pick('pillar', 0), null, 3, null) }); B.coin(0, top, z - 1.5); }
      B.role('light', 1.8, top, -9.5); B.role('chest', 0, top, -9.5);
      B.foe('swimmer', 4, top - 1.6, -6); B.foe('flyer', -3, top + 3, -5);
      B.role('deco', -4.5, top, 6); B.role('prop', 5, top, 7, { rot: 3 }); B.role('house', -4, top, 8.5, {}, 0); B.role('tree', 6, top, 9);
    },
  },
  {
    id: 'rest_stop', label: 'Checkpoint Rest Stop', icon: 'heart', color: '#e9559b', tags: [R],
    description: 'A calm little camp: checkpoint, hearts, lamps, a signpost, shade trees and a ring of coins.',
    build(B) {
      const top = B.slab(0, 0, 10, 10);
      B.role('checkpoint', 0, top, -1);
      B.role('heart', -1.8, top + 0.6, 1.5); B.role('heart', 1.8, top + 0.6, 1.5);
      B.role('light', -4, top, 4); B.role('light', 4, top, 4);
      B.role('tree', -4, top, -3.5); B.role('tree', 4, top, -3.5);
      B.role('prop', 3, top, 2, { rot: 3 }, 0); B.role('deco', -3.2, top, 1); B.role('deco', 0, top, -4);
      B.coinRing(0, -1, top, 3, 8);
    },
  },
  {
    id: 'obstacle_run', label: 'Obstacle Run', icon: 'obstacles', color: '#f07a1a', tags: [E, 'obstacles'],
    description: 'Hop across platforms over a pit, dodge hazards and a flyer, grab coins mid-air and claim the gem.',
    build(B) {
      const top0 = B.slab(0, 9, 8, 6);
      const pit = B.has('water') ? 'water' : 'floor';
      const lava = B.def('lava') ? 'lava' : null;
      if (lava) B.put(lava, 0, top0 - 1.6, -5, { scale: B.fit(lava, 8, null, 22) }); else B.role(pit, 0, top0 - 1.6, -5, { scale: B.fit(B.pick(pit, 0), 8, 0.8, 22) });
      const steps = [[0, 3.5, 0], [-2, -0.5, 0.6], [1.5, -5, 1.2], [-1, -9.5, 0.6], [1, -14, 1.2]];
      steps.forEach(([x, z, dy], i) => {
        const t = B.column(x, z, top0 - 1.6, 1.6 + dy, i === 2 ? 3 : 2.4);
        if (i === 2) B.role('hazard', x, t, z, {}, 0);
        if (i < steps.length - 1) { const [nx, nz] = steps[i + 1]; B.coin((x + nx) / 2, t + 1.2, (z + nz) / 2); }
      });
      const end = B.slab(0, -20, 8, 6, top0 - 1.6 + 1.2, 'floor');
      B.role('gem', 0, end + 0.5, -21); B.role('hazard', 2.5, end, -19, {}, 1);
      B.foe('flyer', 3, top0 + 2.5, -7); B.foe('enemy', -2, end, -21.5);
      B.role('checkpoint', -2.5, top0, 10); B.role('light', 3, top0, 10);
    },
  },
  {
    id: 'secret_nook', label: 'Secret Nook', icon: 'key', color: '#3f6fd8', tags: [R],
    description: 'A walled hideaway with its door screened by trees: inside a chest, a gem, coins and a heart.',
    build(B) {
      const top = B.slab(0, 0, 12, 12);
      const ws = B.size(B.pick('wall', 0)); const h = Math.min(ws[1], 3.6);
      B.wallLine(-4, -4, 4, -4, top, 'wall', h); B.wallLine(-4, -4, -4, 4, top, 'wall', h); B.wallLine(4, -4, 4, 4, top, 'wall', h);
      B.wallLine(-4, 4, -1.2, 4, top, 'wall', h); B.wallLine(1.2, 4, 4, 4, top, 'wall', h);
      B.role('tree', -1.6, top, 6.3); B.role('tree', 2, top, 6.6); B.role('deco', 0.2, top, 7.2);
      B.role('chest', 0, top, -2.6); B.role('gem', -2, top + 0.4, -2.2); B.role('heart', 2, top + 0.6, -2.2);
      B.role('light', -2.8, top, 1.5); B.coinArc(-2, 1, 2, 1, top, 4, 0.6);
    },
  },
  {
    id: 'stair_climb', label: 'Stair Climb', icon: 'layers', color: '#7a4bd8', tags: [G],
    description: 'A staircase of blocks climbing to a raised terrace with a lamp, a guard and a prize.',
    build(B) {
      const top = B.slab(0, 0, 10, 18);
      let y = top;
      for (let i = 0; i < 5; i++) { y = B.column(0, 6 - i * 2, top, (i + 1) * 0.8, 4); if (i % 2 === 0) B.coin(0, y, 6 - i * 2); }
      const tz = -6; const terrace = B.slab(0, tz, 8, 6, top, 'tile', 99); const tt = Math.max(terrace, y);
      if (terrace < y) B.column(0, tz, terrace, y - terrace, 6);
      B.role('light', -3.2, tt, tz + 2); B.role('light', 3.2, tt, tz + 2);
      B.foe('brute', 0, tt, tz - 0.5); B.role('gem', 0, tt + 0.5, tz - 2.2);
      B.role('tree', -4, top, 4); B.role('deco', 4, top, 4); B.role('deco', -4, top, -1); B.role('tree', 4, top, -1.5);
    },
  },
  {
    id: 'sky_hop', label: 'Sky Hop', icon: 'wings', color: '#4d8dff', tags: [G, R],
    description: 'Floating platforms stepping up into the sky, coins between them and a gem on the highest perch.',
    build(B) {
      const top = B.slab(0, 6, 8, 6);
      B.role('stairs', 0, top, 2, { rot: 2 });
      const n = 6; let x = 0, z = 0, y = top + 2, last = null;
      for (let i = 0; i < n; i++) {
        x = Math.sin(i * 1.3) * 3; z = -1 - i * 3.2; y = top + 1.6 + i * 1.1;
        last = B.role('sky', x, y, z);
        if (i % 2 === 1) B.coin(x, last ? last.top : y, z);
      }
      if (last) { B.role('gem', x, last.top + 0.4, z); B.foe('flyer', x + 3, last.top + 1.5, z + 2); }
      B.role('light', -3, top, 8); B.role('deco', 3, top, 8);
    },
  },
  {
    id: 'vault', label: 'Treasure Vault', icon: 'items', color: '#e5a000', tags: [R, E],
    description: 'A locked vault full of riches; the key sits out front under the eye of a guard.',
    build(B) {
      const top = B.slab(0, 1, 14, 14);
      const ws = B.size(B.pick('wall', 0)); const h = Math.min(Math.max(ws[1], 3.6), 4);
      B.wallLine(-4, -4, 4, -4, top, 'wall', h); B.wallLine(-4, -4, -4, 2, top, 'wall', h); B.wallLine(4, -4, 4, 2, top, 'wall', h);
      B.wallLine(-4, 2, -1.5, 2, top, 'wall', h); B.wallLine(1.5, 2, 4, 2, top, 'wall', h);
      if (B.def('locked_door')) B.put('locked_door', 0, top, 2); else B.role('wall', 0, top, 2, { scale: B.fit(B.pick('wall', 0), 3, h, null) });
      B.role('chest', 0, top, -2.5); B.role('gem', -2, top + 0.4, -2); B.role('gem', 2, top + 0.4, -2);
      B.coinRing(0, -1.2, top, 1.8, 6);
      B.put(B.def('key') ? 'key' : B.pick('key', 0), 3, top + 0.7, 6.5);
      B.foe('brute', 0, top, 5); B.role('light', -3, top, 5); B.role('pillar', -5, top, 2.5); B.role('pillar', 5, top, 2.5);
    },
  },
  {
    id: 'ambush', label: 'Ambush Clearing', icon: 'enemies', color: '#c0392b', tags: [E],
    description: 'An open clearing ringed by cover with foes lurking behind it, a helper box in the middle.',
    build(B) {
      const top = B.slab(0, 0, 16, 16);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6; const cx = Math.cos(a) * 6, cz = Math.sin(a) * 6;
        B.role(i % 2 ? 'tree' : 'deco', cx, top, cz, { rot: i % 4 });
        if (i !== 1) B.foe(i === 4 ? 'brute' : 'enemy', Math.cos(a) * 7.4, top, Math.sin(a) * 7.4, i);
      }
      B.role('power', 0, top + 2.4, 0); B.coinRing(0, 0, top, 2.6, 6);
      B.role('heart', 0, top + 0.6, 6.5); B.foe('flyer', 0, top + 3.5, -4);
    },
  },
  {
    id: 'outpost', label: 'Guard Outpost', icon: 'flag', color: '#b0713a', tags: [E, G],
    description: 'A fenced outpost with a hut, a landmark tower, lamps, sentries and supplies to raid.',
    build(B) {
      const top = B.slab(0, 0, 16, 14);
      B.role('house', -3.5, top, -3); B.role('tower', 4.5, top, -3.5, { scale: B.fit(B.pick('tower', 0), Math.min(B.size(B.pick('tower', 0))[0], 3), null, Math.min(B.size(B.pick('tower', 0))[2], 3)) });
      B.wallLine(-7.5, -7, 7.5, -7, top, 'fence'); B.wallLine(-7.5, -7, -7.5, 5.5, top, 'fence'); B.wallLine(7.5, -7, 7.5, 5.5, top, 'fence');
      B.wallLine(-7.5, 5.5, -2, 5.5, top, 'fence'); B.wallLine(2, 5.5, 7.5, 5.5, top, 'fence');
      B.role('light', -2, top, 6.3); B.role('light', 2, top, 6.3);
      B.foe('brute', 0, top, 3.5); B.foe('enemy', -4, top, 2, 0); B.foe('flyer', 4, top + 3, 1);
      B.role('chest', 5.5, top, 3); B.role('deco', -5.5, top, 3.5); B.role('prop', 0, top, -5, {}, 0);
      B.coinArc(-5, 0, 5, 0, top, 5, 1);
    },
  },
  {
    id: 'plaza', label: 'Town Plaza', icon: 'grid', color: '#16a99c', tags: [G, R],
    description: 'A square plaza around a centrepiece, lamps at the corners, trees and benches, patrolled by two foes.',
    build(B) {
      const top = B.slab(0, 0, 16, 16);
      B.column(0, 0, top, 0.6, 5, 'tile'); B.role('prop', 0, top + 0.6, 0, {}, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.role('light', sx * 5, top, sz * 5); B.role('tree', sx * 7, top, sz * 7); B.role('deco', sx * 7, top, sz * 2.5, { rot: sx > 0 ? 3 : 1 }); }
      B.coinRing(0, 0, top, 3.8, 10);
      B.foe('enemy', -3.5, top, 3.5, 0); B.foe('enemy', 3.5, top, -3.5, 1); B.role('heart', 0, top + 0.6, 6.5);
    },
  },
];

// Build a recipe for a franchise -> parts in the local frame (y = 0 ground). Returns { parts, roles }.
export function buildRecipe(registry, recipeId, fr, seed = 1, locked = null) {
  const r = RECIPES.find((x) => x.id === recipeId); if (!r) return { parts: [], roles: null };
  const B = makeBuilder(registry, fr, seed, locked);
  try { r.build(B); } catch (e) { console.warn('[buddy] recipe failed', recipeId, fr, e); }
  return { parts: B.parts, roles: B.roles };
}
