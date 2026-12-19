// "Voltage City" showcase level: neon street -> ramp to the rooftops -> grind cable / skybridge -> Flow run -> helipad mini-boss -> MAINFRAME.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'vc' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const R = 6.15; // low-rise roof height

  // 1. Neon street (top y = 0.5)
  for (const [x, z] of [[0, -8], [0, 0], [8, -8], [8, 0], [-8, -8], [-8, 0], [0, -16], [8, -16]]) add('volt_street', [x, 0, z]);
  add('start', [3, 0.5, -9]);
  add('volt_neon_sign', [-7, 0.5, 3], { props: { text: 'VOLTAGE CITY', pole: true } }); // R3-A: was a pink slab edge-on beside the start camera
  add('volt_street_lamp', [3.6, 0.5, -3]); add('volt_vending_bot', [-6.5, 0.5, -6]); // R3-A: was a pink wall filling the right of the first view
  add('volt_hoverbike', [8, 0.5, -6]);
  add('volt_monowheel', [9, 0.5, -1]);
  add('gear_volt_katana', [1, 0.5, -6]);
  add('gear_volt_hack_glove', [-1, 0.5, -6]);
  add('volt_chip_coin', [3, 0.5, -4]); add('volt_chip_coin', [3, 0.5, -2]); add('volt_chip_coin', [3, 0.5, 0]);
  add('volt_patrol_drone', [7, 0.5, 3]);
  add('volt_trash_can', [-2.5, 0.5, -2]); add('volt_hover_ball', [9, 0.5, -13]); // R3-A: was right beside the start, a big pink block filling the first view
  add('volt_holo_crowd', [-4.5, 0.5, 2]);
  // R3-A wayfinding: a sign and a chip trail point from the start to the ramp up to the rooftops
  add('volt_neon_sign', [1.6, 0.5, -1.5], { props: { text: 'UP TO ROOFTOPS', neon: 'cyan', pole: true } });
  add('volt_chip_coin', [1.5, 0.5, 2]); add('volt_chip_coin', [-0.5, 0.5, 3.4]);

  // 2. Ramp up to roof A (z 12..20)
  add('volt_ramp', [-1.5, 0.5, 6], { scale: [1.5, 2.85, 2] });
  add('volt_lowrise', [0, 0, 16]);
  add('volt_riot_bot', [2.5, R, 16]);
  add('volt_ac_unit', [-2.8, R, 18.5]);
  add('volt_zap_cola', [-2.8, R + 1.2, 18.5]);
  add('volt_save_booth', [2.8, R, 13]);
  add('volt_neon_sign', [-2.6, R, 14.5], { props: { text: 'GRIND / BRIDGE', neon: 'magenta', pole: true } });

  // 3. Gap: grind cable (right) or glass skybridge (left) to roof B (z 30..38)
  add('volt_grind_cable', [2, R, 19.5], { props: { offset: [0, 0, 11], neon: 'magenta' } });
  add('volt_glass_skybridge', [-2, R - 0.2, 25]);
  add('volt_lowrise', [0, 0, 34], { props: { neon: 'magenta' } });
  add('volt_speed_strip', [0, R, 32]);
  add('volt_neon_ninja', [0, R, 36.5]);
  add('volt_data_shard', [-2.5, R + 0.3, 33]);
  add('volt_save_booth', [3, R, 34.5]); // R3-A: checkpoint before the wall run and the Mecha-Bouncer
  add('volt_neon_sign', [-2.4, R, 34.6], { props: { text: 'HACK = BRIDGE', neon: 'acid', pole: true } });


  // 4. Wall-run panel across to roof C (z 48..56) + hack door
  add('volt_wall_run_panel', [4.2, R - 1, 43], { yaw: 90 });
  add('volt_holo_bridge', [-1, R - 0.3, 43], { props: { channel: 'B' } });
  add('volt_hack_terminal', [-3, R, 37], { props: { channel: 'B', mode: 'on' } });
  add('volt_lowrise', [0, 0, 52]);
  add('volt_helipad', [0, R, 52]);
  add('volt_mecha_bouncer', [0, R + 0.4, 53]);
  add('volt_token', [3.2, R, 55.4]);
  add('volt_save_booth', [-3.4, R, 54.5]); // R3-A: checkpoint before the MAINFRAME
  add('volt_neon_sign', [3, R, 50], { props: { text: 'COPTER TO BOSS', neon: 'cyan', pole: true } });

  // 5. Rooftop copter hop to the MAINFRAME arena (z 64..80, roof R)
  add('volt_rooftop_copter', [-3, R + 0.4, 49.5]);
  add('volt_bounce_awning', [0, R - 2.6, 59], { yaw: 180 });
  add('volt_rooftop_slab', [0, R - 1, 68], { scale: [2, 1, 2] });
  add('volt_overlord_mainframe', [0, R, 72]);
  add('volt_battery', [-5, R, 64]); add('volt_neon_crate', [5, R, 64]);
  add('volt_antenna_mast', [-7, R, 75]);
  add('volt_neon_gate', [0, R, 63.5], { props: { text: 'MAINFRAME' } });

  return {
    version: 1, name: 'Voltage City: Rooftop Run',
    settings: { sky: 'neon', killY: -20, timeLimit: 0,
      objectives: [{ type: 'reach_goal', label: 'Run the rooftops, shut down the Overlord MAINFRAME and grab its Goal Star' }], objectiveMode: 'all' },

    parts: P,
  };
}
export const showcase = buildShowcase();
