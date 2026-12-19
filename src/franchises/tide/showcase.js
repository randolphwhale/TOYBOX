// tide showcase level "Brinebeard Bay": beach -> harbour (boats + Rising Tide) -> Brine Bess's deck -> Kraken shoal.
// Built lazily (function) so nothing happens at import time.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'tide' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // 1. Beach (top y=1)
  add('tide_beach_floor', [0, 0, 7], { scale: [2, 1, 2.4] });
  add('start', [0, 1, 0]);
  add('tide_message_bottle', [2, 1, 2], { props: { text: 'Ahoy! Grab a cutlass, hop in a boat, and sink the Maelstrom Kraken!' } });
  add('gear_tide_cutlass', [-2, 1, 3]);
  add('gear_tide_cork_popper', [2.5, 1, 5]);
  add('spell_tide_water_jet', [0, 1, 6]);
  add('tide_palm', [-6, 1, 2]); add('tide_palm', [6, 1, 12], { yaw: 120 });
  add('tide_shell_hut', [-5, 1, 11], { yaw: 60 });
  add('tide_treasure_pile', [5, 1, 1]);
  add('coin_line', [0, 1, 9], { props: { count: 5, spacing: 1.5 } });
  add('tide_deckhand_crab', [3, 1, 11]);
  add('tide_cutlass_swab', [-2, 1, 14]);
  add('tide_barrel_stack', [6, 1, 16]);
  add('tide_dig_spot', [-6, 1, 16]);
  add('gear_tide_shovel', [-4.5, 1, 15.5]);
  // R3-A wayfinding: signs at the start, the dock and before each boss
  add('signpost', [-2.2, 1, 7.5], { scale: [1.3, 1.3, 1.3], props: { text: 'Boats at the dock! Press Action to ride' } });
  add('signpost', [-2.6, 1, 15.6], { props: { text: 'Sail across to the pirate ship' } });
  // 2. Harbour: open water with boats and a tide basin
  add('tide_beach_floor', [0, -3, 33], { scale: [5, 1, 4] });
  add('water', [0, -2, 33], { scale: [10, 3, 8] });
  add('tide_dock_planks', [0, 0, 19], { scale: [2, 1, 1] });
  add('tide_rowboat', [-3, 1, 23]);
  add('tide_cannon_raft', [3, 1, 24]);
  add('tide_skipjack', [8, 1, 23]);
  add('tide_sloop', [-11, 1, 30]);
  add('tide_sea_turtle', [10, 1, 28]);
  add('tide_jelly_lantern', [-2, 0, 32]);
  add('tide_hammerhead', [6, -0.5, 36]);
  add('tide_buoy', [0, 1, 30]);
  add('tide_kelp', [-6, -2, 37]); add('tide_coral_fan', [5, -2, 31]);
  add('tide_rock_islet', [14, -2, 36]);
  add('coin_line', [-6, 2.5, 27], { props: { count: 5, spacing: 1.5 } });
  // Rising Tide basin beside the harbour, flipped by the moon dial
  // (QA: the basin's sand block now meets the beach edge at x=-8, so the moon dial no longer floats over the void)
  add('tide_sand_block', [-11.5, 0, 7], { scale: [3.5, 0.5, 3] });
  add('tide_tide_riser', [-12, 1, 7.5], { scale: [1.5, 1, 1.5], props: { low: 0.2, high: 3.5, period: 12 } });
  add('tide_driftwood_raft', [-12, 1.2, 7.5]);
  add('tide_moon_dial', [-9.5, 1, 3.6]);
  add('tide_pearl', [-12, 6.2, 7.5]);
  // 3. Brine Bess's deck
  add('ground_slab', [0, 0, 55], { scale: [2, 1, 1.6] });
  add('checkpoint', [0, 1, 50]);
  add('tide_ship_deck', [0, 1, 56], { scale: [1.5, 1, 1] });
  add('tide_mast_sail', [-5.5, 2.5, 59]);
  add('tide_deck_cannon', [5.5, 2.5, 53], { yaw: -90 });
  add('tide_brine_bess', [0, 2.5, 58]);
  add('tide_clam_heart', [-6, 1, 51]);
  add('signpost', [3, 1, 49.5], { props: { text: 'Brine Bess blocks: hit her back!' } });
  add('tide_rope_swing', [0, 1, 64]);
  // 4. Kraken shoal
  add('tide_beach_floor', [0, 0, 73], { scale: [3, 1, 2.6] });
  add('tide_beach_floor', [0, -3, 92], { scale: [5, 1, 2] });
  add('water', [0, -2, 92], { scale: [10, 3, 4] });
  add('checkpoint', [-4, 1, 70]);
  add('signpost', [3.6, 1, 69], { props: { text: 'Kraken: chop tentacles, then stomp!' } });
  add('tide_lighthouse', [-10, 1, 72]);
  add('tide_maelstrom_kraken', [0, 1, 89], { yaw: 180 });
  add('spring', [3, 1, 82]); add('spring', [-3, 1, 82]);
  add('tide_cannonball_prop', [6, 1, 74]); add('tide_cannonball_prop', [6.6, 1, 74.6]);
  add('tide_deck_cannon', [6, 1, 78], { props: { interval: 6 } });
  add('heart', [-6, 1, 76]);
  add('gear_tide_harpoon_grapple', [-2, 1, 72]);
  add('spell_tide_krakens_grasp', [2, 1, 72]);
  return { version: 1, name: 'Brinebeard Bay', settings: { sky: 'day', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Sail the bay, sink the Maelstrom Kraken and grab its Goal Star' }], objectiveMode: 'all' }, parts: P };

}
