// fold showcase "Paperfold Kingdom": craft-table village (Fold Bridge + crease switch) -> folding playground (stair-slide,
// slit-wall secret, pinwheel updraft) -> river of ink (paper boat) -> pop-up book court + Shredder Shogun -> Wax-Seal Door ->
// The Great Unraveller's arena. Built lazily (function) so nothing runs at import time.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'fold' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // ---- 1. Craft-table village (top y = 1, z -4..20)
  add('fold_craft_table', [0, 0, 8], { scale: [3, 1, 3] });
  add('start', [0, 1, 0]);
  add('fold_master_crease', [-3, 1, 3], { yaw: 150, props: { wander: 0 } });
  add('gear_fold_brush_sword', [2, 1, 3]);
  add('gear_fold_paper_fan', [4, 1, 5]);
  add('spell_fold_fold_flat', [-2, 1, 7]);
  add('fold_paper_house', [-8, 1, 4], { yaw: 60 }); add('fold_paper_house', [8, 1, 2], { yaw: -60 });
  add('fold_origami_pine', [-10, 1, 12]); add('fold_blossom_tree', [10, 1, 10]); add('fold_origami_pine', [-6, 1, -2]);
  add('fold_lantern_post', [0, 1, -3]);
  add('coin_line', [0, 1, 9], { props: { count: 5, spacing: 1.5 } });
  add('fold_crumple_ball', [-5, 1, 14]); add('fold_glue_slug', [6, 1, 15]);
  add('fold_cardboard_box', [5, 1, 9]); add('fold_card_crate', [6.5, 1, 7]);
  add('fold_fortune_bumper', [-9, 1, 17]); add('fold_paper_cloud', [-9, 9, 17]); add('fold_paper_crane_gem', [-9, 10, 17]);
  // R3-A wayfinding: start sign, puzzle hints, a checkpoint + tip before the Unraveller
  add('signpost', [-2.6, 1, 10.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Step on the crease: bridge folds out' } });
  add('signpost', [2.6, 1, 40.6], { props: { text: 'Ride the paper boat across the ink' } });
  add('fold_card_ramp', [9, 1, 17], { yaw: 180 }); add('fold_kraft_block', [9, 1, 13.5], { scale: [1, 1, 1.25] }); add('fold_paper_coin', [9, 3.2, 13.5]);
  // SIGNATURE: Fold Bridge over the gap, linked to a crease switch (channel A)
  add('fold_crease_switch', [3, 1, 18], { props: { channel: 'A' } });
  add('fold_fold_bridge', [0, 1, 20], { props: { length: 8, width: 3, channel: 'A' } });
  add('fold_craft_table', [0, -6, 24], { scale: [1, 1, 0.5] }); // safety floor under the gap
  add('fold_accordion_lift', [0, -5, 24], { props: { height: 6 } });
  // ---- 2. Folding playground (z 28..44)
  add('fold_craft_table', [0, 0, 36], { scale: [3, 1, 2] });
  add('fold_scissor_snip', [4, 1, 31]); add('fold_paper_samurai', [-2, 1, 38]); add('fold_ink_blot', [5, 1, 40]);
  add('fold_stair_slide', [-6, 1, 32]); add('fold_kraft_block', [-6, 1, 35.25], { scale: [1.25, 1.25, 1] }); add('fold_paper_crane_gem', [-6, 3.6, 35.25]);
  add('fold_pinwheel_fan', [-10, 1, 42]); add('fold_paper_cloud', [-10, 9, 42]); add('fold_origami_star', [-10, 10.2, 42]);
  // slit-wall secret alcove
  add('fold_slit_wall', [8, 1, 36], { yaw: 90 }); add('fold_fan_wall', [10, 1, 33.8]); add('fold_fan_wall', [10, 1, 38.2]);
  add('spell_fold_great_unfold', [10.5, 1, 36]); add('fold_seal_stamp', [10.5, 1, 34.8]);
  add('gear_fold_tape_launcher', [1, 1, 30]);
  add('fold_screen_gate', [0, 1, 43.6], { props: { autoBack: 0 } }); add('fold_crease_switch', [-3, 1, 41], { props: { mode: 'plate', channel: 'B' } });
  add('fold_screen_gate', [4.5, 1, 43.6], { props: { channel: 'B' } });
  // ---- 3. River of ink (z 44..60): sail it in a paper boat
  add('fold_craft_table', [0, -3, 52], { scale: [1, 1, 2] });
  add('fold_ink_river', [0, -0.5, 52], { scale: [1.5, 1, 2], props: { current: 2.5 } });
  add('fold_paper_boat', [-2, 1, 42.5]);
  add('fold_lily_pad', [-1.5, 0.75, 48]); add('fold_lily_pad', [1.5, 0.75, 54]);
  add('coin_line', [0, 1.6, 47], { props: { count: 6, spacing: 1.6 } });
  // ---- 4. Pop-up book court (z 60..76)
  add('fold_craft_table', [0, 0, 68], { scale: [3, 1, 2] });
  add('fold_lantern_checkpoint', [2, 1, 61.5]);
  add('fold_inkwell_scribe', [-3, 1, 62], { yaw: 160, props: { wander: 1 } });
  add('gear_fold_mister', [4, 1, 63]); add('fold_heart_envelope', [-5, 1, 63]);
  add('fold_popup_book', [-7, 1, 69], { props: { period: 5 } }); add('fold_paper_crane_gem', [-9, 4.1, 69]);
  add('fold_stamp_press', [7, 1, 64]);
  add('fold_shredder_shogun', [3, 1, 70], { yaw: 180 });
  add('fold_origami_crane', [0, 1, 66], { props: { flock: 3, height: 4.5 } });
  add('fold_lantern_yokai', [-3, 1, 72]);
  add('fold_ink_geyser', [9, 1, 71]); add('fold_paper_cloud', [9, 8, 74]); add('fold_heart_envelope', [9, 9, 74]);
  // the Wax-Seal Door (seal from the alcove or the Shogun) between fan walls
  add('fold_seal_door', [0, 1, 75.5]);
  for (const x of [-3.5, 3.5, -7.5, 7.5, -11, 11]) add('fold_fan_wall', [x, 1, 75.5]);
  add('fold_ruler_bridge', [0, 0.7, 78]);
  // ---- 5. The Great Unraveller's arena (z 80..104)
  add('fold_craft_table', [0, 0, 92], { scale: [4, 1, 3] });
  add('fold_torii_gate', [0, 1, 82]);
  add('fold_lantern_checkpoint', [-3, 1, 81.5]);
  add('signpost', [3.4, 1, 81.5], { props: { text: 'Strike the dragon when it lands!' } });
  add('fold_great_unraveller', [0, 1, 94], { yaw: 180, props: { arena: 9 } });
  add('fold_pagoda', [-13, 1, 101]); add('fold_pagoda', [13, 1, 101]);
  add('heart', [-8, 1, 86]); add('heart', [8, 1, 86]);
  add('fold_water_balloon', [-5, 1, 84]); add('fold_water_balloon', [5, 1, 84]);
  add('gear_fold_candle_wand', [3, 1, 84]); add('spell_fold_crane_flock', [-3, 1, 84]);
  add('fold_push_pin', [-10, 1, 92]); add('fold_push_pin', [10, 1, 92], { props: { color: 'blue' } });
  return { version: 1, name: 'Paperfold Kingdom', settings: { sky: 'day', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Fold, sail and stamp your way to the Great Unraveller: beat it for the Goal Star' }], objectiveMode: 'all' }, parts: P };

}
