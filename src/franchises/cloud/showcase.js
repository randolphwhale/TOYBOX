// cloud showcase "Cloudcastle Cadets": academy courtyard (gear, instructors) -> first Wind Lane over the void -> vane junction
// (bend the lane left / right to two treasure islets) -> corsair island (weak deck, storm sail + spark coil reversing a lane) ->
// lane onto a moored galleon where Quartermaster Squall duels you (a second galleon patrols nearby) -> stormy climb -> the
// boarding island facing Admiral Cumulo's dreadnought Anvilhead. Built lazily (function) so nothing happens at import time.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'cloud' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // 1. Academy courtyard (island top at y = 0)
  add('cloud_sky_island', [0, -1, 2], { scale: [3, 1, 3] });
  add('start', [0, 0, -2]);
  add('cloud_npc_wingmaster', [2.5, 0, 0], { yaw: -150 });
  add('cloud_npc_quartermistress', [-6, 0, 1], { yaw: 110 });
  add('cloud_hangar_tent', [-6, 0, -4], { yaw: 90 });
  add('cloud_academy_tower', [6.5, 0, -5]);
  add('cloud_academy_gate', [0, 0, 7]);
  add('gear_cloud_cadet_sabre', [-2, 0, 1]);
  add('gear_cloud_wing_pack', [2, 0, 3]);
  add('gear_cloud_flare_pistol', [-2, 0, 4]);
  add('spell_cloud_tailwind', [0, 0, 4.5]);
  add('cloud_weathercock', [7, 0, 4], { props: { dir: 0, speed: 6, applyOnStart: true } });
  add('cloud_balloon_cluster', [-7, 0, 6]);
  add('cloud_cadet_skiff', [5, 0.2, 9], { yaw: 0 });
  add('cloud_nimbus_ram', [-4, 0, 9], { yaw: 20 });
  add('cloud_puffling', [-4.5, 0, 5]); // P5: was behind the start and hopped into your back
  add('cloud_bounce_cloud', [4.6, 0, 0.6], {}); // P5: no longer overlaps the Wingmaster
  add('cloud_cargo_crate', [-1, 0, 9]);
  // R3-A wayfinding: start sign, junction / island signs, a tip before the Anvilhead
  add('signpost', [2.6, 0, 6.4], { scale: [1.3, 1.3, 1.3], props: { text: 'Walk into the Wind Lane: it flies you!' } });
  // 2. First Wind Lane over the void (start at chest height at the island edge)
  add('cloud_wind_lane', [0, 0.9, 10.5], { props: { length: 27, rise: 2.5, speed: 12 } });
  add('coin_line', [0, 2.2, 16], { props: { count: 6, spacing: 2.2 } });
  add('cloud_storm_petrel', [-6, 5, 24], { props: { flock: 3 } });
  add('cloud_fading_cloud', [4, 1.5, 20]);
  add('cloud_fading_cloud', [6, 2.2, 25]);
  // 3. Vane junction island (top y = 3)
  add('cloud_sky_island', [0, 2, 42], { scale: [2, 1, 2] });
  add('checkpoint', [-1.5, 3, 39]);
  add('signpost', [-3.8, 3, 40.6], { props: { text: 'Hit the vane: the lane bends' } });
  add('cloud_wind_vane', [3, 3, 41], { props: { channel: 'V', start: 0 } });
  add('cloud_puffling', [-3, 3, 44]);
  add('cloud_rigging_rat', [2, 3, 45]);
  add('cloud_wind_lane', [0, 3.9, 47], { props: { length: 18, rise: 0.5, vaneChannel: 'V', vaneBend: 50, color: 'gold' } });
  add('cloud_sky_islet', [-9.8, 2.6, 65], { scale: [1.7, 1, 1.7] });
  add('spell_cloud_cloud_step', [-9.8, 3.4, 65]);
  add('cloud_sky_islet', [9.8, 2.6, 65], { scale: [1.7, 1, 1.7] });
  add('cloud_sky_pearl', [9.8, 3.4, 65]);
  add('cloud_wings_medal', [11, 3.4, 66]);
  add('cloud_gust_sprite', [12, 4, 61]);
  // 4. Corsair island (top y = 4.2)
  add('cloud_sky_island', [0, 3.2, 74], { scale: [2.6, 1, 2.6] });
  add('cloud_deck_floor', [-4, 4.2, 74]);
  add('cloud_weak_deck', [-4, 4.6, 74], { props: { respawn: 12 } });
  add('cloud_ballast_sack', [-2, 4.6, 70]);
  add('cloud_compass_key', [-4, 2.4, 74]);
  add('cloud_deck_swabber', [-3, 4.6, 78]);
  add('cloud_cannon_gremlin', [3, 4.2, 80], { yaw: 180 });
  add('cloud_mast', [0, 4.2, 80]);
  add('cloud_rigging_net', [0, 4.2, 78.5]);
  add('signpost', [2.6, 4.2, 82.4], { props: { text: 'North lane: the Admiral. East: Squall' } });
  add('cloud_spark_coil', [4, 4.2, 70], { props: { channel: 'S', time: 8 } });
  add('cloud_gyro_kite', [-5, 4.4, 68], { yaw: 90 });
  add('gear_cloud_storm_bottle', [2, 4.2, 68]);
  add('gear_cloud_grapnel_bow', [-1, 4.2, 69]);
  // lane east toward the galleon, guarded by a storm sail (reef it with E, or burn it with a flare); the spark coil reverses it
  add('cloud_wind_lane', [7.5, 5.1, 74], { yaw: 90, props: { length: 13, rise: -1.6, speed: 13, reverseChannel: 'S', color: 'cadet' } });
  add('cloud_storm_sail', [13, 3.2, 74], { yaw: 90, props: { manual: true } });
  add('cloud_sky_islet', [13, 2.4, 74]);
  // 5. Moored galleon + Quartermaster Squall; second galleon patrolling
  add('cloud_galleon', [25, 1.2, 74], { props: { mode: 'hold' } });
  add('cloud_quartermaster_squall', [25, 3.6, 76], { yaw: -90 });
  add('cloud_galleon', [44, 2.5, 62], { yaw: 180, props: { mode: 'patrol', radius: 12, speed: 4 } });
  add('cloud_ration_tin', [25, 3.5, 70]);
  // 6. Stormy climb to the boarding island
  add('cloud_wind_lane', [0, 5.1, 84], { props: { length: 24, rise: 5, speed: 12 } });
  add('cloud_storm_cloud', [4, 14, 96], { props: { period: 4, hunt: true, leash: 5 } });
  add('cloud_thunder_eel', [-6, 9, 98]);
  add('cloud_balloon_bomber', [5, 10, 100]);
  add('cloud_kite_sniper', [-8, 6, 104], { props: { altitude: 6 } });
  add('cloud_drift_cloud', [-5, 7.5, 92], { props: { mode: 'line', distance: 8, period: 7 } });
  add('cloud_updraft', [6, 5.2, 88], { props: { height: 7 } });
  add('cloud_cloud_puff', [6, 11.5, 92]);
  add('cloud_cloud_arch', [6, 9.6, 100], {});
  // 7. Boarding island facing the Anvilhead (top y = 10)
  add('cloud_sky_island', [0, 9, 112], { scale: [2.2, 1, 2.2] });
  add('checkpoint', [0, 10, 108]);
  add('cloud_static_jar', [-3, 10, 108]);
  add('spell_cloud_thunderclap', [3, 10, 108]);
  add('signpost', [5.6, 10, 109], { props: { text: 'Knock out its 4 engines!' } });
  add('gear_cloud_rivet_carbine', [-2, 10, 110]);
  add('cloud_deck_cannon', [4, 10, 114], { yaw: -12, props: { elevation: 24, power: 1.6 } });
  add('cloud_deck_cannon', [-4, 10, 114], { yaw: 12, props: { elevation: 24, power: 1.6 } });
  add('cloud_updraft', [-6, 10, 115], { props: { height: 8, strength: 12 } });
  add('cloud_wind_lane', [-7.5, 11, 117], { props: { length: 24, rise: 4, speed: 10, bend: 10, color: 'storm' } });
  add('cloud_wind_lane', [7.5, 15, 141], { yaw: 180, props: { length: 24, rise: -4, speed: 10, bend: 10, color: 'storm' } });
  add('cloud_admiral_cumulo', [0, 14, 131]);
  return { version: 1, name: 'Cloudcastle Cadets', settings: { sky: 'day', killY: -40, weather: { kind: 'wind', intensity: 0.6, windDir: 0, windSpeed: 6 },
    objectives: [{ type: 'reach_goal', label: "Ride the wind lanes, sink Admiral Cumulo's Anvilhead and grab the Goal Star" }], objectiveMode: 'all' }, parts: P };

}
