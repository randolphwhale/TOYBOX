// "Thunderfern Valley" showcase level: dino ranch (gear, mounts, Pecking Order critters, nest) -> palm-log bridge ->
// jungle temple (idols open the Stone Face Door, dart wall, geyser, vine swing) -> rope bridge -> Grumblejaw's arena
// on collapsing tiles. Defeating Grumblejaw drops the goal star and the rideable Thunder Monarch.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'fn' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });

  // 1. Dino ranch (top y = 1, z -4..20)
  add('ground_slab', [0, 0, 8], { scale: [3, 1, 3] });
  add('start', [0, 1, 0]);
  add('gear_fern_bone_club', [-2, 1, 2.5]); add('gear_fern_boomerang', [2, 1, 2.5]); add('spell_fern_vine_bridge', [0, 1, 4]); add('gear_fern_roar_horn', [4, 1, 1]);
  add('fern_amber_coin', [-1, 1, 6.5]); add('fern_amber_coin', [0, 1, 6.5]); add('fern_amber_coin', [1, 1, 6.5]);
  add('fern_raptor_mount', [-5, 1, 4], { yaw: 30 }); add('fern_tricera_tank', [6.5, 1, 5], { yaw: -30 }); add('fern_stego_glider', [-8, 1, 12], { yaw: 60 });
  add('fern_nipper', [4, 1, 14]); add('fern_nipper', [6, 1, 15]); add('fern_meat', [2, 1, 10]); add('fern_melon', [-3, 1, 10]);
  add('fern_bonkhead', [-5, 1, 16]); add('fern_compy_nest', [8, 1, 18]);
  add('fern_roar_stone', [-9, 1, 2]); add('fern_egg_nest', [-8, 1, 17]); add('fern_dino_egg', [-2, 1, 13]); add('fern_dino_egg', [5, 1, 9]);
  add('fern_palm_tree', [-10, 1, -2]); add('fern_palm_tree', [10, 1, 0]); add('fern_palm_tree', [10.5, 1, 15]); add('fern_giant_fern', [-6, 1, -2]); add('fern_giant_fern', [7, 1, 19]);
  add('fern_flower_bush', [-3, 1, -3]); add('fern_volcano_cone', [-15, 0, 26], { scale: [1.2, 1.2, 1.2] }); add('fern_fossil_skull', [11, 1, 8], { yaw: -90 });
  add('fern_token', [-10.5, 1, 19.5]);
  // R3-A wayfinding: start sign, the idol hint at the courtyard, a checkpoint + tip before Grumblejaw
  add('signpost', [-2.4, 1, 8.4], { scale: [1.3, 1.3, 1.3], props: { text: 'Temple across the log bridge' } });
  add('fern_amber_coin', [0, 1, 15]); add('fern_amber_coin', [0, 1, 17.5]); add('fern_amber_coin', [0, 1.2, 20.5]);

  // 2. Palm-log bridge over the chasm (z 20..26), then the temple courtyard (top y = 1, z 26..42)
  add('fern_palm_log_bridge', [0, 0.4, 23]);
  add('ground_slab', [0, 0, 34], { scale: [3, 1, 2] });
  add('fern_glyph_pillar', [-3, 1, 27.5]); add('fern_glyph_pillar', [3, 1, 27.5]);
  add('fern_stepped_pyramid', [-7, 1, 35]); add('fern_idol', [-7, 6.2, 35]);
  add('fern_idol', [8, 1, 29]); add('fern_geyser', [6, 1, 33]); add('fern_amber_block', [6, 1, 38], { scale: [1, 2, 1] }); add('fern_idol', [6, 5.4, 38]);
  add('fern_dart_wall', [10.5, 1, 34], { yaw: -90 }); add('fern_amber_gem', [9, 1, 36]);
  add('fern_spitter_frill', [-2, 1, 32]); add('fern_tribal_mask', [2, 2.5, 37]); add('fern_ankylo_basher', [-10, 1, 29]);
  add('gear_fern_vine_whip', [0, 1, 29]); add('spell_fern_fossil_rise', [-2, 1, 29]); add('fern_pteranodon_mount', [-10, 1, 40], { yaw: 90 });
  add('fern_stone_face_door', [0, 1, 41], { props: { need: 3 } });
  add('signpost', [1.4, 1, 27.8], { props: { text: 'Find 3 idols to open the door' } });
  add('fern_temple_block', [-3.5, 1, 41]); add('fern_temple_block', [3.5, 1, 41]); add('fern_temple_block', [-5.5, 1, 41]); add('fern_temple_block', [5.5, 1, 41]);

  // 3. Rope bridge (z 42..48) to Grumblejaw's arena (top y = 1, z 48..64), walled with temple blocks to charge into
  add('fern_rope_bridge', [0, 0, 45]);
  add('ground_slab', [0, 0, 56], { scale: [2.5, 1, 2] });
  for (const x of [-4, -2, 0, 2, 4]) add('fern_collapse_tile', [x, 1, 53]);
  for (const x of [-9, -7, 7, 9]) for (const z of [51, 57, 62]) add('fern_temple_block', [x, 1, z]);
  add('fern_temple_block', [-3, 1, 63]); add('fern_temple_block', [3, 1, 63]); add('fern_glyph_pillar', [0, 1, 63.5]);
  add('fern_grumblejaw', [0, 1, 58], { yaw: 180 });
  add('checkpoint', [-3, 1, 49.4]);
  add('signpost', [3, 1, 49.4], { props: { text: 'Make it charge a wall!' } });
  add('heart', [-8, 1, 49.5]); add('fern_boulder', [8, 1, 49.5]); add('spell_fern_earthquake_stomp', [-6, 1, 49.5]);

  return { version: 1, name: 'Thunderfern Valley: Grumblejaw Awakens', settings: { sky: 'day', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Find 3 idols to open the temple, beat Grumblejaw and grab the Goal Star' }], objectiveMode: 'all' }, parts: P };

}
export const showcase = buildShowcase();
