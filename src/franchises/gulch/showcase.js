// gulch showcase level "Brasswater Gulch": frontier town -> steam works (pressure network) -> minecart run through the
// mine -> Iron Baron's walled corral. Built by a function so nothing happens at import time.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'gulch' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  add('gulch_desert_floor', [0, 0, 34], { scale: [3, 1, 9.5] });
  add('start', [0, 1, 0]);
  // 1. Frontier town
  add('gulch_signpost', [2.5, 1, 2]);
  add('gear_gulch_six_popper', [-2, 1, 4]);
  add('gear_gulch_lasso', [2, 1, 5]);
  add('spell_gulch_quick_draw', [0, 1, 7]);
  add('gulch_saloon_front', [-7, 1, 15], { yaw: 90 });
  add('gulch_saloon_doors', [-5, 1, 15], { yaw: 90 });
  add('gulch_water_tower', [8, 1, 16]);
  add('gulch_wanted_board', [4, 1, 10], { yaw: 180 });
  add('gulch_hitch_post', [-4, 1, 6], { yaw: 90 });
  add('gulch_clockwork_mustang', [-6, 1, 5], { yaw: 90 });
  add('gulch_water_trough', [-6, 1, 8.5], { yaw: 90 });
  add('gulch_tumble_rustler', [3, 1, 13]);
  add('gulch_clank_deputy', [-1, 1, 17]);
  add('gulch_cactus', [10, 1, 4]); add('gulch_cactus', [-10, 1, 22], { scale: [1.3, 1.3, 1.3] });
  add('gulch_shooting_target', [9, 1, 9], { yaw: -90 }); add('gulch_shooting_target', [9, 1, 11], { yaw: -90, props: { sway: 1 } });
  add('gulch_nugget', [0, 1, 10]); add('gulch_nugget', [0, 1, 12]); add('gulch_nugget', [0, 1, 14]);
  // R3-A wayfinding: a sign at the start, nuggets toward the steam works, tips before each boss
  add('signpost', [-2.4, 1, 6.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Iron Baron: past the mine!' } });
  add('gulch_nugget', [-1.5, 1, 18.5]); add('gulch_nugget', [-3, 1, 21.5]);
  add('signpost', [-1.6, 1, 22.6], { props: { text: 'Light the boiler, turn the valve' } });
  // 2. Steam works: stoke the boiler, open the valve, ride the piston up
  add('gulch_boiler', [-7, 1, 25], { props: { channel: 'A' } });
  add('gulch_valve_wheel', [-4, 1, 25], { props: { input: 'A', channel: 'B' } });
  add('gulch_steam_whistle', [-9.5, 1, 27], { props: { channel: 'B' } });
  add('gulch_piston_platform', [-7, 1, 30], { props: { channel: 'B', height: 5 } });
  add('gulch_mesa_block', [-7, 1, 34.5], { scale: [1.5, 2.5, 1] });
  add('gulch_token', [-7, 6.2, 35]);
  add('gulch_steam_geyser', [4, 1, 26]);
  add('gulch_gear_lift', [8, 1, 30]);
  add('gulch_cog_wall', [3, 1, 33]);
  add('gulch_smokestack', [-10, 1, 31]);
  add('gulch_boiler_twins', [2, 1, 37]);
  add('checkpoint', [-3, 1, 39]);
  add('signpost', [-4, 1, 33.8], { props: { text: 'Twins: hit them when lids pop!' } });
  add('signpost', [2.6, 1, 40.5], { props: { text: 'Hop in the minecart!' } });
  // 3. Mine rail run
  for (const z of [44, 52, 60, 68]) add('gulch_rail_straight', [0, 1, z]);
  add('gulch_rail_bumper', [0, 1, 72.5]);
  add('gulch_minecart', [0, 1, 42]);
  add('gulch_mine_entrance', [0, 1, 56]);
  add('gulch_minecart_bandit', [0, 1, 64]);
  add('gulch_mech_bison', [-7, 1, 46]);
  add('gulch_crumble_rock', [-7, 1, 53]);
  add('gulch_ore_rock', [-7, 1, 57]);
  add('gulch_gyro_copter', [8, 1, 45]);
  add('gulch_steam_wagon', [8, 1, 53]);
  add('gulch_dynamite_dan', [6, 1, 63]);
  add('gulch_tnt_crate', [-5, 1, 64]);
  // 4. The Iron Baron's corral (walled so his charges crash)
  add('gulch_desert_floor', [0, 0, 84], { scale: [3, 1, 3] });
  add('checkpoint', [-6, 1, 76]);
  add('signpost', [-3.2, 1, 75.6], { props: { text: 'Crash him into walls, then hit!' } });
  add('gulch_iron_baron', [0, 1, 90], { yaw: 180 });
  for (const z of [80, 88, 96]) { add('gulch_mesa_block', [-11, 1, z], { scale: [1, 1.5, 2] }); add('gulch_mesa_block', [11, 1, z], { scale: [1, 1.5, 2] }); }
  add('gulch_mesa_block', [-6, 1, 97], { scale: [2, 1.5, 0.5] }); add('gulch_mesa_block', [6, 1, 97], { scale: [2, 1.5, 0.5] });
  add('gulch_hot_spring', [-7, 1, 82]);
  add('gear_gulch_dynamite_satchel', [6, 1, 78]);
  add('gulch_windmill', [13, 1, 76]);
  return { version: 1, name: 'Brasswater Gulch', settings: { sky: 'sunset', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: "Ride through the mine, beat the Iron Baron and grab his Goal Star" }], objectiveMode: 'all' }, parts: P };

}
