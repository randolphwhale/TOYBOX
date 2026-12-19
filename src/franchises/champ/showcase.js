// "Champions' Playground" showcase: a mini sports park on one big plaza (top y = 1).
// Start (south) -> soccer pitch vs Rival Strikers, basketball court, ice rink, bowling lane, golf green,
// sprint track with gate/hurdles/finish arch, then Coach Klaxon (mini-boss) and The Grand Champion (boss, drops the goal star).
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'cp' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });

  // Plaza + start area (x -24..24, z -6..42)
  add('ground_slab', [0, 0, 18], { scale: [6, 1, 6] });
  add('ground_slab', [0, 0, -9], { scale: [3, 1, 0.75] }); // P5: apron behind the start (a stray dodgeball used to knock you off the south edge)
  add('start', [0, 1, -3]);
  add('gear_champ_baseball_bat', [-3, 1, -1]); add('gear_champ_foam_finger', [3, 1, -1]);
  add('spell_champ_super_kick', [-1.5, 1, 0.5]); add('spell_champ_home_run', [1.5, 1, 0.5]);
  add('champ_sprintbird', [6, 1, -3], { yaw: -20 }); add('champ_race_kart', [-6, 1, -3], { yaw: 20 });
  add('champ_training_cone', [-2, 1, -5]); add('champ_training_cone', [2, 1, -5]);
  // R3-A wayfinding: start sign (easy first win on the pitch), checkpoint + tip before the arena
  add('signpost', [4.4, 1, 0.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Kick it into the WEST goal!' } });

  // Soccer pitch (x -8..8, z 2..12, top 1.4): score on the WEST goal, the Rival Strikers attack the EAST one
  add('champ_pitch', [0, 1, 7]);
  add('champ_soccer_goal', [-9, 1, 7], { yaw: 90, props: { side: 'player' } });
  add('champ_soccer_goal', [9, 1, 7], { yaw: -90, props: { side: 'rival' } });
  add('champ_soccer_ball', [0, 1.4, 7]); add('champ_kickball', [-3, 1.4, 4]);
  add('champ_rival_striker', [4, 1.4, 5], { props: { team: 'rival' } }); add('champ_rival_striker', [4, 1.4, 9], { props: { team: 'rival' } });
  add('champ_goalie_glove', [-7, 1.4, 7]); add('champ_referee_whistle', [0, 1.4, 11]);
  add('champ_scoreboard', [0, 1, 16], { rot: 2 });
  add('champ_bleachers', [-6, 1, 15]); add('champ_bleachers', [6, 1, 15]);

  // Basketball court (west)
  add('champ_hardwood_floor', [-16, 1, 4]);
  add('champ_basketball_hoop', [-16, 1.3, 6.2], { rot: 2 });
  add('champ_basketball', [-16, 1.3, 2.5]); add('champ_dodge_baller', [-19, 1.3, 3]); // P5: was in throwing range of the start
  add('champ_tennis_turret', [-21, 1, 12], { yaw: 120 }); add('gear_champ_tennis_racket', [-18, 1, 10]);

  // Ice rink (east)
  add('champ_ice_rink', [16, 1, 4]);
  add('champ_hockey_net', [16, 1.25, 5.6], { rot: 2 });
  add('champ_hockey_puck', [16, 1.35, 3]); add('gear_champ_hockey_stick', [16, 1, 0.6]);
  add('champ_puck_pup', [13.5, 1.3, 4]); add('champ_zamboni_brute', [20, 1, 10]); add('champ_bobsled', [21, 1, -2], { yaw: -30 });

  // Bowling lane + golf green (north-west)
  add('champ_bowling_lane', [-16, 1, 22]);
  add('champ_pin_rack', [-16, 1.3, 28.5]); add('champ_bowling_ball', [-16, 1.4, 16.4]);
  add('champ_golf_hole', [-8, 1, 22]); add('champ_golf_ball', [-8, 1.1, 18.6]); add('gear_champ_golf_club', [-8, 1, 17.4]);
  add('champ_mascot_mob', [-3, 1, 28]); add('champ_sports_drink', [-11, 1, 18]);

  // Sprint track (north-east): gate -> hurdles -> finish arch
  for (const z of [18, 24, 30]) add('champ_track_straight', [12, 1, z], { yaw: 90 });
  add('champ_starting_gate', [12, 1.3, 15.8]); add('champ_hurdle', [12, 1.3, 21]); add('champ_hurdle', [12, 1.3, 27]);
  add('champ_finish_arch', [12, 1.3, 32.5]); add('champ_hurdle_hopper', [13, 1.3, 24.5]);
  add('champ_sumo_bumper', [5, 1, 24]); add('champ_pingpong_paddle', [20, 1, 26]); add('champ_shuttle_birdie', [2, 4, 20]);
  for (const z of [19, 22, 25, 28]) add('champ_medal_coin', [11, 2, z]);

  // Championship arena (north): Coach Klaxon (mini-boss) then The Grand Champion
  add('checkpoint', [6.5, 1, 31]);
  add('signpost', [2.6, 1, 30.6], { props: { text: 'Champs: strike when they pose!' } });
  add('champ_coach_klaxon', [-14, 1, 36]); add('champ_cheer_pyramid', [-5, 1, 35]);
  add('champ_grand_champion', [4, 1, 38], { rot: 2 }); add('champ_podium', [4, 1, 41], { rot: 2 });
  add('champ_trophy_statue', [-20, 1, 40]); add('champ_trophy_statue', [20, 1, 40]);
  add('champ_token', [21, 1, 34]); add('heart', [-8, 1, 33]); add('spell_champ_crowd_roar', [-6, 1, 32]);

  return { version: 1, name: "Champions' Playground: The Grand Final", settings: { sky: 'day', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Beat The Grand Champion at the north end and grab the Goal Star' },
      { type: 'score', count: 1, label: 'Warm-up: score a goal on the west net', optional: true }], objectiveMode: 'all' }, parts: P };

}
export const showcase = buildShowcase();
