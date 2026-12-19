// dune showcase "Sunscript Dunes": oasis camp -> sunbeam mirror puzzle opens the tomb door -> flowing-sand hall (hourglass lift,
// rotating hourglass chamber, sand river) -> quicksand crossing -> Sphinx of Riddles -> Pharaoh Solstice's solar court.
// Built lazily (function) so nothing happens at import time.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'dune' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const wallRow = (z, ch) => { for (const x of [-4.4, 4.4, -8.4, 8.4, -11.6, 11.6]) add('dune_tomb_wall', [x, 0, z]); add('dune_tomb_door', [0, 0, z], { props: { channel: ch } }); };
  // 1. Oasis camp
  add('dune_sand_floor', [0, -1, 8], { scale: [3, 1, 3] });
  add('start', [0, 0, 0]);
  add('dune_npc_tomb_keeper', [2.5, 0, 2], { yaw: -150 });
  add('dune_npc_caravan_trader', [-7, 0, 4], { yaw: 120 });
  add('dune_market_awning', [-8, 0, 1], { yaw: 90 });
  add('gear_dune_mirror_shield', [-2, 0, 3]);
  add('gear_dune_crescent_blade', [2, 0, 5]);
  add('spell_dune_sunbeam', [0, 0, 6]);
  add('dune_oasis_pool', [8, 0, 3]);
  add('dune_palm', [11, 0, 0], { yaw: 40 }); add('dune_palm', [5, 0, -1.5], { yaw: 200 }); add('dune_palm', [-11, 0, 9]);
  add('dune_camel_strider', [9, 0, 9], { yaw: -90 });
  add('dune_sand_skiff', [-8.5, 0, 4], { yaw: 0 }); // P5: was parked inside the sun altar, across the sunbeam
  add('dune_urn_cluster', [-5, 0, -2]);
  add('coin_line', [0, 0, 9], { props: { count: 4, spacing: 1.5 } });
  add('dune_scarab_roller', [-5, 0, 10], { yaw: 90 });
  add('dune_canopic_hopper', [6, 0, 11]);
  add('dune_obelisk', [-11, 0, -2]);
  // R3-A wayfinding: the start sign names the first puzzle; tips before the Sphinx and the Pharaoh
  add('signpost', [-2.6, 0, 9.4], { scale: [1.3, 1.3, 1.3], props: { text: 'Turn the mirror: sunbeam opens tomb' } });
  // 2. Sunbeam puzzle: altar -> mirror (turn it once!) -> receiver A -> tomb door
  add('dune_sun_altar', [-10, 0, 15], { yaw: 90, props: { eclipse: false } }); // the court's eclipse disc must not shut the tomb door
  add('dune_sun_mirror', [6, 0, 15], { props: { angle: -90 } });
  add('dune_glyph_receiver', [6, 0, 24], { yaw: 180, props: { channel: 'A', latch: true } });
  add('dune_sun_shrine', [-3, 0, 24]);
  wallRow(28, 'A');
  // 3. Flowing-sand hall
  add('dune_sand_floor', [0, -1, 36], { scale: [3, 1, 4] });
  add('dune_hourglass_lift', [-8, 0, 33], { props: { rise: 4, time: 3 } });
  add('dune_sandstone_block', [-8, 0, 38], { scale: [1.5, 2, 1.5] });
  add('dune_scarab_key', [-8, 4, 38]); add('dune_lapis_gem', [-8.8, 4, 39]);
  add('dune_hourglass_chamber', [8, 0, 35], { props: { radius: 3, wait: 3.5, flipTime: 2 } });
  add('dune_sandstone_block', [8, 0, 40], { scale: [1, 3.25, 1] });
  add('dune_golden_mask', [8, 6.5, 40]);
  add('dune_sand_river', [0, 0, 34], { yaw: 0 });
  add('dune_dart_wall', [-11.5, 0, 43], { yaw: 90, props: { interval: 2.5 } });
  add('dune_spike_floor', [-2, 0, 41], { props: { period: 2.4 } }); add('dune_spike_floor', [2, 0, 41], { props: { period: 2.4, offset: 1.2 } });
  add('dune_jackal_sentry', [9, 0, 49], { yaw: 200 });
  add('dune_bandage_dancer', [-4, 0, 46]);
  add('dune_sand_shark', [3, 0, 47]);
  add('dune_glyph_slab', [0, 0, 49], { props: { height: 3.5 } });
  add('dune_lotus_column', [-11, 0, 50]); add('dune_lotus_column', [11, 0, 32]);
  add('dune_sun_brazier', [-5, 0, 30]); add('dune_sun_brazier', [5, 0, 30], { props: { startLit: true } });
  // 4. Quicksand crossing (gap 52..56) + crumbling side path
  add('dune_quicksand', [0, 0, 54], { scale: [3, 1, 1] });
  add('dune_crumble_slab', [-8, -0.6, 54]);
  // 5. Sphinx of Riddles
  add('dune_sand_floor', [0, -1, 70], { scale: [3, 1, 3.5] });
  add('checkpoint', [0, 0, 58]);
  add('signpost', [3, 0, 58.6], { props: { text: 'Sphinx riddles: stand on the answer' } });
  add('dune_lapis_bat', [-5, 1, 62]); add('dune_lapis_bat', [5, 1, 63]);
  add('dune_sphinx_of_riddles', [0, 0, 78], { yaw: 180, props: { channel: 'C' } });
  add('dune_lotus_column', [-9, 0, 66]); add('dune_lotus_column', [9, 0, 66]);
  add('dune_jackal_statue', [-7, 0, 79], { yaw: 180 }); add('dune_jackal_statue', [7, 0, 79], { yaw: 180 });
  add('dune_life_loop', [10, 0, 60]);
  wallRow(84, 'C');
  // 6. Pharaoh Solstice's solar court
  add('dune_sand_floor', [0, -1, 100], { scale: [4, 1, 4] });
  add('checkpoint', [0, 0, 87]);
  add('signpost', [6, 0, 87.6], { props: { text: 'Bounce his beam back: Mirror Shield!' } });
  add('gear_dune_sun_staff', [-3, 0, 88]); add('spell_dune_solar_flare', [3, 0, 88]);
  add('dune_sun_falcon', [13, 0, 89], { yaw: -90 });
  add('dune_sun_altar', [-15, 0, 95], { yaw: 90 });
  add('dune_sun_prism', [-8, 0, 95], { props: { mode: 'split', angle: -45 } });
  add('dune_glyph_receiver', [-14, 0, 101], { yaw: 135, props: { channel: 'D', combine: 'all', announce: false } });
  add('dune_glyph_receiver', [-2, 0, 101], { yaw: -135, props: { channel: 'D', combine: 'all', announce: false } });
  add('dune_sarcophagus', [-14, 0, 89], { yaw: 90, props: { channel: 'D', contains: 'dune_life_loop' } });
  add('dune_eclipse_disc', [15, 0, 112], { yaw: -90, props: { period: 16, duration: 4 } });
  add('dune_pharaoh_solstice', [0, 0, 105], { yaw: 180 });
  add('dune_curved_wall', [12, 0, 114], { yaw: 0 }); add('dune_curved_wall', [-12, 0, 114], { yaw: -90 });
  add('dune_obelisk', [-15, 0, 115]); add('dune_obelisk', [15, 0, 86]);
  add('dune_sand_geyser', [10, 0, 98], { props: { period: 5 } });
  return { version: 1, name: 'Sunscript Dunes', settings: { sky: 'sunset', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Open the tomb, outwit the Sphinx and beat Pharaoh Solstice for the Goal Star' }], objectiveMode: 'all' }, parts: P };

}
