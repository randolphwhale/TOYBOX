// crumb showcase "Crumb Kingdom": counter-top start -> Heat & Chill lab (knob -> hob -> butter slide / thermometer -> cake
// door; coaster -> freezer -> jelly trampoline) -> sink sea (tap raises dishwater, ice cubes float) -> conveyor oven run ->
// Fridge Yeti arena (blinking hobs melt it) -> The Head Chef's Gloves. Built lazily (function): no import-time work.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'crumb' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // 1. Counter-top start (top y = 1)
  add('crumb_counter_top', [0, 0, 8], { scale: [2, 1, 2.5] });
  add('start', [0, 1, 0]);
  add('crumb_nana_nibbles', [3, 1, 2], { yaw: -120 });
  add('gear_crumb_spatula', [-2, 1, 4]);
  add('gear_crumb_chili_squirter', [2, 1, 6]);
  add('spell_crumb_heat_wave', [-3, 1, 8]);
  add('coin_line', [0, 1, 9], { props: { count: 5, spacing: 1.5 } });
  add('crumb_cookie_step', [-5, 1, 12]);
  add('crumb_jam_jar', [6, 1, 3]);
  add('crumb_teacup', [-6, 1, 3]);
  add('crumb_whisk_whirler', [3, 1, 13]);
  add('crumb_sugar_mite', [-2, 1, 15]); add('crumb_sugar_mite', [-1, 1, 16]);
  add('crumb_windup_mouse', [5, 1, 10]);
  add('crumb_soap_bubble', [-5, 1, 16]);
  add('crumb_salt_shaker', [7, 1, 16]);
  // R3-A wayfinding: start sign, lab puzzle hints, a tip at each boss checkpoint
  add('signpost', [2.6, 1, 8.6], { scale: [1.3, 1.3, 1.3], props: { text: 'To the Heat & Chill lab!' } });
  add('signpost', [-3.4, 1, 19.6], { props: { text: 'Turn the knob: heat opens the door' } });
  add('signpost', [-2.6, 1, 36], { props: { text: 'Next: turn the tap, ride the ice' } });
  // 2. Heat & Chill lab (z 18..38)
  add('crumb_counter_top', [0, 0, 28], { scale: [3, 1, 2.5] });
  add('crumb_hob_knob', [-1.5, 1, 20], { props: { channel: 'A' } });
  add('crumb_hob', [1.6, 1, 25], { props: { channel: 'A', power: 1.5, radius: 6 } });
  add('crumb_thermometer', [-0.8, 1, 25], { props: { channel: 'D', threshold: 0.5 } });
  add('crumb_butter_slab', [5, 1, 25]);
  add('crumb_cupboard_block', [5, 1, 30]);
  add('crumb_cake_tiers', [9.5, 1, 31]);
  add('crumb_recipe_page', [5, 5.1, 30]);
  add('crumb_coaster_plate', [-6, 1, 30], { props: { channel: 'B' } });
  add('crumb_freezer_vent', [-6.5, 1, 34], { props: { channel: 'B' } });
  add('crumb_jelly_mould', [-9.5, 1, 34.5]);
  add('crumb_shelf', [-9.5, 7, 34.5]);
  add('crumb_recipe_page', [-10, 7.2, 34.5]); add('crumb_sprinkle_gem', [-8.6, 7.2, 34.5]);
  add('crumb_gingerbread_guard', [-3, 1, 31]);
  add('crumb_tile_wall', [5, 1, 37.5]); add('crumb_tile_wall', [-5, 1, 37.5]); add('crumb_tile_wall', [10.5, 1, 37.5], { scale: [0.6, 1, 1] }); add('crumb_tile_wall', [-10.5, 1, 37.5], { scale: [0.6, 1, 1] });
  add('crumb_cake_door', [0, 1, 37.5], { props: { channel: 'D' } });
  add('crumb_sir_sprinkleton', [2.5, 1, 35], { yaw: 200 });
  add('gear_crumb_frost_pop_blaster', [-4, 1, 22]);
  add('spell_crumb_flash_freeze', [-7, 1, 25]);
  // 3. Sink sea (z 38..58): the tap raises the dishwater, ice cubes float up
  add('crumb_cheese_ramp', [0, 1, 39.6], { scale: [1, 1.5, 1] });
  add('crumb_sink_basin', [0, 0, 49.5], { scale: [1.6, 1, 1.6] });
  add('crumb_dishwater', [0, 0.4, 49.5], { props: { mode: 'channel', channel: 'C', low: 0.4, high: 3.2, speed: 0.6, w: 13.5, d: 13.5 } });
  add('crumb_tap', [-5, 4, 42.1], { props: { channel: 'C' } });
  add('crumb_ice_cube', [-3, 0.4, 47]); add('crumb_ice_cube', [2.5, 0.4, 52]); add('crumb_ice_cube', [3.5, 0.4, 45.5]);
  add('crumb_mug_tower', [0, 0.4, 49.5]);
  add('crumb_recipe_page', [0, 5.9, 49.5]);
  add('crumb_teacup_paddler', [-4, 0.4, 53]);
  add('checkpoint', [0, 4, 42]);
  // 4. Conveyor oven run (z 58..80)
  add('crumb_counter_top', [0, 0, 69], { scale: [3, 1, 2.75] });
  add('checkpoint', [0, 1, 59.5]);
  add('crumb_oven_conveyor', [0, 1, 66]);
  add('crumb_rolling_pin_roller', [-7, 1, 66], { yaw: 90, props: { length: 4, distance: 8 } });
  add('crumb_mixer_beaters', [7, 1, 66]);
  add('crumb_hob', [8, 1, 75], { props: { channel: '' } });
  add('crumb_kettle_geyser', [8, 1.3, 75]);
  add('crumb_shelf', [8, 10, 75]); add('crumb_token', [8, 10.2, 75]);
  add('crumb_angry_toaster', [-4, 1, 74]);
  add('crumb_pepper_grinder', [4, 1, 61], { yaw: 180 });
  add('crumb_fork_lancer', [-6, 1, 77], { yaw: 90 });
  add('crumb_jelly_wobbler', [3, 1, 77]);
  add('crumb_chili_imp', [-8, 1, 60]);
  add('crumb_egg_trooper', [6, 1, 79]);
  add('crumb_teabag_drifter', [-2, 1, 72]);
  add('crumb_pea_pod', [10, 1, 62], { yaw: -90 });
  add('crumb_cookie_crumble', [-10, 1, 72]);
  add('crumb_butter_sled', [-3, 1, 61]);
  add('crumb_cupcake_heart', [0, 1, 78]);
  // 5. Fridge Yeti arena (z 80..102): blinking hobs melt it
  add('crumb_counter_top', [0, 0, 91], { scale: [3, 1, 2.75] });
  add('checkpoint', [0, 1, 82]);
  add('signpost', [3, 1, 82.4], { props: { text: 'Lure the Yeti onto a hot hob!' } });
  add('crumb_hob', [-5, 1, 88], { props: { channel: '', period: 6, radius: 3.5 } });
  add('crumb_hob', [5, 1, 94], { props: { channel: '', period: 7, radius: 3.5 } });
  add('crumb_hob', [0, 1, 99], { props: { channel: '', period: 5, radius: 3.5 } });
  add('crumb_fridge_yeti', [0, 1, 93], { yaw: 180 });
  add('crumb_ice_lolly_bat', [-7, 2, 96]);
  add('crumb_cupcake_heart', [9, 1, 84]); add('crumb_jam_jar_mana', [-9, 1, 84]);
  // 6. The Head Chef's Gloves (z 102..126)
  add('crumb_counter_top', [0, 0, 114], { scale: [3, 1, 3] });
  add('checkpoint', [0, 1, 104]);
  add('signpost', [3, 1, 104.4], { props: { text: 'Stomp resting mitts, then the hat' } });
  add('crumb_head_chef', [0, 1, 115]);
  add('crumb_cupcake_heart', [-10, 1, 105]); add('crumb_cupcake_heart', [10, 1, 105]);
  add('crumb_tile_wall', [0, 1, 125.7], { yaw: 180, scale: [4, 1.5, 1] });
  return { version: 1, name: 'Crumb Kingdom', settings: { sky: 'day', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: "Cook through the kitchen, beat the Head Chef's Gloves and grab the Goal Star" }], objectiveMode: 'all' }, parts: P };

}
