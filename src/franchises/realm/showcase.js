// "Emberhold" showcase level: village green (fonts, anvil, mounts) -> castle wall (light the brazier to raise the
// portcullis, or ride the catapult over) -> bailey (swinging log, summoning circle, magic lift) -> rune plate lowers the
// drawbridge over the moat -> Ser Cinder's tourney ground.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'rm' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });

  // 1. Village green (top y = 1)
  add('ground_slab', [0, 0, 12], { scale: [4, 1, 5] });
  add('start', [0, 1, 0]);
  add('realm_cobble_road', [0, 1, 4]); add('realm_cobble_road', [0, 1, 8]); add('realm_cobble_road', [0, 1, 12]); add('realm_cobble_road', [0, 1, 16]);
  add('gear_realm_short_sword', [-2, 1, 2]); add('gear_realm_longbow', [2, 1, 2]); add('spell_realm_fireball', [0, 1, 3.5]);
  add('realm_crown_coin', [-1, 1, 6]); add('realm_crown_coin', [0, 1, 6]); add('realm_crown_coin', [1, 1, 6]);
  add('realm_font_fire', [-7, 1, 7]); add('realm_font_frost', [-3.5, 1, 9]); add('realm_font_storm', [3.5, 1, 9]); add('realm_font_bloom', [7, 1, 7]);
  add('realm_anvil', [10, 1, 1], { yaw: -90 }); add('realm_forge_gem', [8, 1, 3]); add('realm_forge_gem', [12, 1, 3]);
  add('realm_destrier', [-6, 1, 1]); add('realm_griffet', [-10, 1, 3]); add('realm_war_boar', [6, 1, -3]);
  add('realm_thatched_hut', [-12, 1, -4]); add('realm_market_stall', [12, 1, -5]); add('realm_well', [-11, 1, 10]); add('realm_great_oak', [13, 1, 10]);
  add('realm_hay_bale', [-9, 1, -1]); add('realm_torch_post', [-2.5, 1, 15]); add('realm_torch_post', [2.5, 1, 15]);
  add('realm_gobbin', [5, 1, 13]); add('realm_gobbin', [-5, 1, 14]); add('realm_squire_tin', [0, 1, 13]);
  add('realm_heart_potion', [-13, 1, 14]); add('realm_mana_potion', [13, 1, 14]);
  add('realm_catapult', [-12, 1, 15]);
  // R3-A wayfinding: the start sign names the gate puzzle; rune plate hint; checkpoint + tip before Ser Cinder
  add('signpost', [1.6, 1, 10.8], { scale: [1.3, 1.3, 1.3], props: { text: '{cast} a fireball at the brazier: the gate opens!' } });
  add('signpost', [1.8, 1, 28.4], { props: { text: 'Rune plate lowers the drawbridge' } });

  // 2. Castle wall: light the brazier (fire) -> channel A raises the portcullis
  add('realm_crenel_wall', [-4.2, 1, 20]); add('realm_crenel_wall', [4.2, 1, 20]); add('realm_crenel_wall', [-8.2, 1, 20]); add('realm_crenel_wall', [8.2, 1, 20]);
  add('realm_crenel_wall', [-12.2, 1, 20]); add('realm_crenel_wall', [12.2, 1, 20]);
  add('realm_portcullis', [0, 1, 20], { props: { channel: 'A' } });
  add('realm_brazier', [-3, 1, 17], { props: { channel: 'A' } });
  add('realm_ballista', [6, 1, 15]);

  // 3. Bailey
  add('realm_swing_log', [0, 1, 25], { yaw: 90 });
  add('realm_summoning_circle', [-9, 1, 27], { props: { enemy: 'realm_bone_rattler', count: 2, total: 4 } });
  add('realm_round_tower', [11, 1, 28]); add('realm_magic_lift', [7, 1, 26], { props: { height: 6 } }); add('realm_token_capsule', [7, 9.5, 26]);
  add('realm_rune_plate', [4, 1, 30], { props: { channel: 'B' } });
  add('realm_spike_pit', [-4, 1, 30]); add('realm_crown_purse', [-4, 2.4, 30]);
  add('realm_banner_checkpoint', [-2, 1, 22.5]);
  add('realm_bone_rattler', [3, 1, 27]); add('realm_hex_imp', [-6, 3, 24]);

  // 4. Moat + drawbridge (rune plate -> channel B)
  add('ground_slab', [0, -1, 36], { scale: [4, 1, 1] });
  add('water', [0, -0.2, 36], { scale: [8, 1.2, 2] });
  add('realm_drawbridge', [0, 1, 31.7], { props: { channel: 'B' } });

  // 5. Tourney ground + boss
  add('ground_slab', [0, 0, 48], { scale: [4, 1, 2] });
  add('realm_banner_checkpoint', [-3, 1, 41.5]);
  add('realm_tourney_tent', [-10, 1, 46]);
 add('realm_tourney_tent', [10, 1, 46]); add('realm_banner_post', [-5, 1, 41]); add('realm_banner_post', [5, 1, 41]);
  add('realm_ser_cinder', [0, 1, 50]);
  add('realm_royal_cart', [-8, 1, 53]); add('realm_grand_elixir', [9, 1, 53]);
  add('realm_throne', [0, 1, 55]);
  // Ser Cinder guards the throne: beating him wins the level (P5: he drops no goal star, so the win is an objective)

  return { version: 1, name: 'Emberhold: The Ember Crown', settings: { sky: 'day', killY: -30, timeLimit: 0,
    objectives: [{ type: 'defeat', tag: 'realm_ser_cinder', count: 1, label: 'Defeat Ser Cinder at the Ember Throne' }], objectiveMode: 'all' }, parts: P };
}
export const showcase = buildShowcase();
