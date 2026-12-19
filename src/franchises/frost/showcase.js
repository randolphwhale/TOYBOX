// frost showcase "Frostfiddle Peaks": festival village -> blizzard pass (warmth!) -> slopes, ski-lift + avalanche sled run ->
// ice-sculpture gallery (statues thaw) -> Chief Yodelmop -> Grandmother Glacier (sun mirrors). Built lazily (function).
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'frost' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // 1. Festival village (top y = 1)
  add('frost_snowfield', [0, 0, 5], { scale: [3, 1, 2] });
  add('start', [0, 1, 0]);
  add('frost_aurora_arch', [0, 1, 3]);
  add('npc_frost_fiddler', [-3, 1, 1], { yaw: 120 });
  add('frost_cocoa_stand', [6, 1, 4], { yaw: -90 });
  add('npc_frost_granny', [7.5, 1, 6.5], { yaw: -120 });
  add('frost_chalet', [-10, 1, 8], { yaw: 90 });
  add('frost_festival_booth', [10, 1, 10], { yaw: -90 });
  add('frost_bunting_poles', [0, 1, 9]);
  add('frost_campfire', [-3, 1, 7]);
  add('gear_frost_snow_shovel', [-1.5, 1, 5]);
  add('gear_frost_snowball_sling', [1.5, 1, 5]);
  add('gear_frost_cocoa_flask', [4, 1, 1]);
  add('spell_frost_hearthglow', [-5, 1, 3]);
  add('frost_snow_pile', [4, 1, 12]);
  add('frost_snowball', [2, 1, 13]);
  add('frost_golem_plinth', [8, 1, 13], { yaw: -90 });
  add('frost_snowman_deco', [-7, 1, 13]);
  add('frost_pine_grove', [-12, 1, -3]); add('frost_pine_tree', [12, 1, -2]); add('frost_pine_tree', [13, 1, 2]);
  add('frost_snowflake', [0, 2, 12]); add('frost_snowflake', [-1, 2, 12]); add('frost_snowflake', [1, 2, 12]);
  // R3-A wayfinding: this long climb had no checkpoint at all; a start sign, puzzle hints and boss tips
  add('signpost', [-2.6, 1, 10.4], { scale: [1.3, 1.3, 1.3], props: { text: 'Cold pass ahead: fires warm you!' } });
  // 2. Blizzard pass: cold snowstorm zone, warm up at the fire / lantern
  add('frost_snowfield', [0, 0, 24.5], { scale: [2, 1, 1.9] });
  add('frost_blizzard_zone', [0, 1, 25], { scale: [1, 1, 0.9] });
  add('frost_lantern_post', [-4, 1, 18]);
  add('frost_campfire', [5, 1, 25]);
  add('frost_snowball_imp', [-3, 1, 23]);
  add('frost_frostbite_fox', [2, 1, 28]);
  add('frost_snowman_sentry', [-6, 1, 31], { yaw: 160 });
  add('frost_crag_rock', [7, 1, 20]); add('frost_crag_marmot', [-8, 1, 22]);
  add('frost_wool_scarf', [0, 1, 20]);
  add('frost_cliff_ledge', [-8, 1, 27], { yaw: 90 });
  add('frost_icicle_trap', [-6.2, 7, 27]);
  add('frost_cocoa_mug', [6, 1, 31]);
  add('checkpoint', [3, 1, 32]);
  add('signpost', [-2.6, 1, 32.6], { props: { text: 'Climb or ride the lift, grab a sled' } });
  // 3. Slopes: climb (or ride the lift) to the plateau, grab a sled, cross the rope line... AVALANCHE!
  add('frost_snow_slope', [0, 1, 37], { scale: [3, 2, 1] });
  add('frost_ski_lift', [10, 1, 37], { props: { length: 12, height: 4, chairs: 3 } });
  add('frost_snowfield', [0, 0, 45], { scale: [2.4, 5, 1] });
  add('gear_frost_racing_skis', [-6, 5, 42]);
  add('frost_husky_sled', [3, 5, 45]);
  add('frost_toboggan', [-3, 5, 45]);
  add('frost_avalanche_trigger', [0, 5, 49], { props: { speed: 7.5, distance: 40, behind: 9, width: 12 } });
  add('frost_sled_chute', [0, 2.3, 60], { scale: [2, 1.333, 2] });
  add('frost_ski_bandit', [2, 4.5, 56], { yaw: 180 }); // P5: was sunk 0.4 m into the chute
  add('frost_snowflake', [0, 5, 54]); add('frost_snowflake', [0, 4.5, 58]); add('frost_snowflake', [0, 4, 62]);
  // 4. Ice-sculpture gallery: ring the Yodel Bell to open the Aurora Gate (and wake the statues!)
  add('frost_snowfield', [0, 1.5, 80], { scale: [3, 1, 2] });
  add('frost_lantern_post', [-5, 2.5, 72]);
  add('frost_frozen_pond', [0, 2.5, 80]);
  add('frost_ice_statue_knight', [-6, 2.5, 78], { yaw: 90, props: { wake: 4 } });
  add('frost_ice_statue_knight', [6, 2.5, 78], { yaw: -90, props: { wake: 4 } });
  add('frost_ice_statue_knight', [0, 2.5, 86], { yaw: 180, props: { wake: 3 } });
  add('frost_penguin_courier', [3, 2.5, 74]);
  add('frost_yodel_bell', [-9, 2.5, 84], { yaw: 90, props: { channel: 'A' } });
  add('checkpoint', [3, 2.5, 72.5]);
  add('signpost', [-3.6, 2.5, 83.6], { props: { text: 'Ring the Yodel Bell: gate opens' } });
  add('frost_aurora_gate', [0, 2.5, 89.4], { props: { channel: 'A' } });
  add('frost_crystal_cluster', [9, 2.5, 72]); add('frost_aurora_crystals', [-10, 2.5, 76]); add('frost_ice_pillar', [10, 2.5, 86]);
  add('gear_frost_ice_picks', [8, 2.5, 80]);
  // 5. Chief Yodelmop's yard
  add('frost_snowfield', [0, 1.5, 100], { scale: [3, 1, 2] });
  add('frost_lantern_post', [-5, 2.5, 92]);
  add('checkpoint', [3, 2.5, 93]);
  add('signpost', [-2.4, 2.5, 93.6], { props: { text: 'Hit the Chief while he is winded' } });
  add('frost_chief_yodelmop', [0, 2.5, 103], { yaw: 180 });
  add('frost_igloo', [-10, 2.5, 104], { yaw: 90 });
  add('heart', [10, 2.5, 96]);
  add('frost_sun_mirror', [-6, 2.5, 107], { props: { range: 8 } });
  add('gear_frost_ember_lantern', [6, 2.5, 107]);
  // 6. Grandmother Glacier's frozen amphitheatre
  add('frost_ice_barrier', [0, 2.5, 110.5], { scale: [2.6, 1.3, 1] }); // full-width ice wall: melt (lantern / mirror) or pound any section
  add('frost_ice_barrier', [-10.1, 2.5, 110.5], { scale: [2.45, 1.3, 1] }); add('frost_ice_barrier', [10.1, 2.5, 110.5], { scale: [2.45, 1.3, 1] });
  add('frost_snowfield', [0, 1.5, 126], { scale: [4, 1, 3] });
  add('frost_grandmother_glacier', [0, 2.5, 132], { yaw: 180 });
  add('frost_sun_mirror', [-11, 2.5, 120]);
  add('frost_sun_mirror', [11, 2.5, 120]);
  add('frost_sun_mirror', [-12, 2.5, 136]);
  add('frost_sun_mirror', [12, 2.5, 136]);
  add('frost_campfire', [-15, 2.5, 114]);
  add('checkpoint', [-4, 2.5, 115]);
  add('signpost', [3, 2.5, 115], { props: { text: 'Sun Mirrors melt her glowing joints!' } });
  add('frost_cocoa_mug', [15, 2.5, 114]);
  add('frost_ice_pillar', [-17, 2.5, 128]); add('frost_ice_pillar', [17, 2.5, 128]);
  add('frost_crystal_cluster', [-8, 2.5, 139]); add('frost_crystal_cluster', [8, 2.5, 139]);
  return { version: 1, name: 'Frostfiddle Peaks', settings: { sky: 'day', killY: -30, timeLimit: 0, weather: { kind: 'snow', intensity: 0.45, cold: false },
    objectives: [{ type: 'reach_goal', label: 'Climb to the peak, melt Grandmother Glacier and grab her Goal Star' }], objectiveMode: 'all' }, parts: P };

}
