// "Gloomwick Hollow" showcase level (night): candlelit graveyard (lantern, spook-vac, broom) -> ring the Veil Bell to
// raise the spectral bridge and melt the ghost wall -> haunted manor yard (lantern lock opens the bookcase, mirrors,
// elevator, flickering platforms, Headless Coachman) -> wisp platform to Countess Vesper's moonlit garden.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'gw' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });

  // 1. Graveyard (top y = 1, z -4..16)
  add('gloom_grave_ground', [0, 0, 6], { scale: [4, 1, 5] });
  add('start', [0, 1, -1]);
  add('gloom_cobble_path', [0, 1, 3]); add('gloom_cobble_path', [0, 1, 7]); add('gloom_cobble_path', [0, 1, 11]);
  add('gear_gloom_lantern', [-1.5, 1, 1.5]); add('gear_gloom_spook_vac', [1.5, 1, 1.5]); add('spell_gloom_blink', [0, 1, 4]);
  add('gloom_candy_corn', [-1, 1, 6]); add('gloom_candy_corn', [0, 1, 6.5]); add('gloom_candy_corn', [1, 1, 6]);
  add('gloom_gravestone', [-5, 1, 4]); add('gloom_gravestone_round', [-6.5, 1, 7]); add('gloom_grave_cross', [5, 1, 5]); add('gloom_gravestone', [6.5, 1, 8]);
  add('gloom_dead_tree', [-12, 1, 0]); add('gloom_pumpkin_patch', [11, 1, 0]); add('gloom_lantern_post', [-2.5, 1, 9]); add('gloom_lantern_post', [2.5, 1, 9]);
  add('gloom_iron_fence', [-6, 1, -3.5]); add('gloom_iron_fence', [6, 1, -3.5]); add('gloom_iron_fence', [0, 1, -3.5]); // w4: closes the gap behind the start
  add('gloom_broomstick', [-8, 1, 1]); add('gloom_bone_steed', [8, 1, 3]);
  add('gloom_pumpkin_hopper', [4, 1, 11]); add('gloom_bat', [-4, 3, 12]); add('gloom_shylight', [6, 2, 13]);
  add('gloom_jack_checkpoint', [-4, 1, 10]);
  add('gloom_veil_bell', [5, 1, 14.5]);
  // R3-A wayfinding: the start sign names the first job (the bell), tips before each boss
  add('signpost', [2.4, 1, 4.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Ring the Veil Bell to cross!' } });
  add('gloom_candy_corn', [2.4, 1, 10.5]); add('gloom_candy_corn', [3.6, 1, 12.5]);
  add('signpost', [-2.2, 1, 15.6], { props: { text: 'In the Veil: bridge appears' } });
  add('gloom_big_moon', [-14, 12, 40]);

  // 2. Spectral bridge over the misty gap (exists only in the Veil; the lantern shows it too)
  add('gloom_spectral_bridge', [0, 0.65, 19]);
  add('gloom_fog_marsh', [0, -4, 19], { scale: [4, 1, 1.5] });

  // 3. Manor yard (top y = 1, z 22..38) behind a ghost wall that melts in the Veil
  add('gloom_grave_ground', [0, 0, 30], { scale: [4, 1, 4] });
  add('gloom_ghost_wall', [0, 1, 23], { scale: [4, 1, 1] });
  add('gloom_lantern_lock', [-5, 1, 26], { props: { channel: 'A' } });
  add('gloom_sliding_bookcase', [-11, 1, 30], { yaw: 90, props: { channel: 'A' } }); add('gloom_candy_bucket', [-13.5, 1, 30]);
  add('gloom_crooked_house', [10, 1, 33]);
  add('gloom_haunted_elevator', [5, 1, 27], { props: { height: 6 } }); add('gloom_token_capsule', [5, 9.2, 27]);
  add('gloom_flicker_platform', [0, 3, 30]); add('gloom_flicker_platform', [-3, 4.5, 32], { props: { offset: 1 } }); add('gloom_soul_wisp', [-3, 5.8, 32]);
  add('gloom_mirror_portal', [-6, 1, 36], { yaw: 180, props: { pair: 'A' } }); add('gloom_mirror_portal', [12, 7, 33], { yaw: 180, props: { pair: 'A' } });
  add('gloom_trap_floor', [2, 1.01, 34.5]);
  add('gloom_silk_trampoline', [-9, 1, 24]);
  add('gloom_headless_coachman', [4, 1, 33]); add('gloom_candle_imp', [-2, 1, 28]);
  add('gloom_cauldron', [-8, 1, 34]); add('gloom_pumpkin_pie', [-7, 1, 36]);

  // 4. Wisp platform over the second gap -> Countess Vesper's garden (z 46..62)
  add('gloom_wisp_rail', [0, 0.7, 39.5], { props: { length: 7, speed: 2.5 } });
  add('gloom_grave_ground', [0, 0, 54], { scale: [4, 1, 4] });
  add('gloom_jack_checkpoint', [0, 1, 48]);
  add('signpost', [3, 1, 47.4], { props: { text: 'Stomp her when she curtsies!' } });
  add('gloom_moon_gate', [0, 1, 50.5]);
  add('gloom_countess_vesper', [0, 1, 57]);
  add('gloom_candelabra', [-6, 1, 55]); add('gloom_candelabra', [6, 1, 55]); add('gloom_stained_window', [0, 1, 61.5]);
  add('gloom_skeleton_key', [9, 1, 49]); add('gloom_pumpkin_pie', [-9, 1, 49]);
  // (no placed goal star: Countess Vesper drops it when defeated, so the boss can't be walked past)

  return { version: 1, name: 'Gloomwick Hollow: Lanterns & the Veil', settings: { sky: 'night', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Ring the Veil Bell, cross the manor and beat Countess Vesper for the Goal Star' }], objectiveMode: 'all' }, parts: P };

}
export const showcase = buildShowcase();
