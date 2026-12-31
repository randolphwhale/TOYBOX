// Slice: the vertical-slice pieces, one or two for every mechanic (list: /mnt/project-files/successor/plan/SLICE.md).
// Adopted legacy pieces, shown with the legacy library off so every mechanic is reachable now. They keep their ids (old levels
// load unchanged) and are remodelled in the successor look in batches; until then they wear their Build 42 models.
import rideBall from '../../parts/ride_ball.js';
export default {
  id: 'slice', label: 'Slice', glyph: '\u2726', color: 0xff9f1c, accent: 0x2fb7a6,
  blurb: 'One or two pieces for every mechanic: hazards, enemies, items, climbing, weapons, rides, kits and sports. Being remodelled.',
  tags: { look: ['in progress'], mechanic: ['hazards', 'enemies', 'items', 'combat', 'rides', 'kits', 'sports'] },
  defs: [...rideBall],
  adopt: [
    'land_tree', 'land_bush', 'rock', 'fence', 'lamp_post', 'lava', 'spike_trap', 'swing_hammer', 'flame_jet', 'saw', 'thwomper',
    'falling_icicle', 'enemy_walker', 'enemy_charger', 'enemy_flyer', 'enemy_turret', 'enemy_shell', 'cw_flipshell', 'boss_core', 'punching_bag',
    'coin', 'big_coin', 'key', 'padlock_door', 'heart', 'clothes_item', 'changing_room', 'gem', 'mystery_box', 'pu_zoom_boots', 'pu_gilded_cape',
    'travel_bounder', 'travel_zoomstrut', 'spring_pad', 'cannon', 'updraft_fan', 'teleporter', 'conveyor', 'crumble_block', 'brick_block',
    'ladder', 'climb_net', 'climb_pole', 'monkey_bars', 'climb_rope', 'swing_rope', 'npc_meadow_baker', 'npc_meadow_farmer',
    'vendor_stall', 'wooden_signpost', 'village_noticeboard', 'glass_mouth', 'glass_tube', 'glass_bend', 'glass_fork', 'polygon_decor',
    'gear_wooden_sword', 'gear_squeaky_mallet', 'gear_slingshot', 'gear_bow', 'gear_grappling_hook',
    'gear_toy_blaster', 'gear_boardwalk_shotgun', 'gear_discus', 'wooden_crate', 'base_barrel', 'base_beach_ball', 'base_bomb', 'spell_scroll_fireball',
    'spell_scroll_shield_bubble', 'mana_crystal', 'elem_brazier', 'elem_oil_puddle', 'mod_bouncer', 'fusion_primer', 'style_hoop',
    'sneak_lantern_guard', 'bush_hideout', 'sneak_alarm_bell', 'boat', 'hang_glider', 'garage_paint_lime', 'stable_apple',
    'dogfight_raider', 'dogfight_slalom_gate', 'race_ring', 'kt_straight', 'kt_curve_30', 'kt_bank_45', 'kt_ramp_up',
    'race_finish', 'kart_item_box', 'bt_starter', 'bt_healer', 'bt_world_pet', 'pal_treat_meadow', 'card_pack', 'card_duelist',
    'home_bug_spot', 'home_fishing_spot', 'rpg_stat_shrine', 'rpg_companion_recruit', 'party_member', 'townsperson', 'waypost', 'map_marker', 'level_gate', 'rpg_level_zone', 'campsite', 'mv_ability_shrine', 'mv_map_station',
    'mv_save_station', 'ch_split_gate', 'ch_record_board', 'sport_hoop', 'match_goal_red', 'match_goal_blue', 'fun_bowling_lane',
    'fun_bowling_pin', 'fun_bowling_ball', 'volley_net', 'volley_pingpong_ball', 'ath_sprint_lane', 'fun_arcade_hop_lane',
    'satchel_wood', 'satchel_stone', 'satchel_bench', 'sticker_wall', 'home_f_pine_bed', 'home_f_dining_table',
    'home_f_stool', 'home_f_floor_lamp', 'home_f_bookcase', 'home_f_base_lectern', 'home_f_stove', 'pz_block', 'pz_crate',
    'pz_plate', 'pz_goal', 'pz_emitter', 'pz_mirror', 'pz_receiver',
  ],
};
