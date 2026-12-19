// "Starhopper Squadron" showcase level: hangar deck -> dart fighter launch -> moon base -> asteroid hop -> planetoid -> Admiral's arena.
// Built lazily (function call) so nothing runs at import time.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'st' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });

  // 1. Hangar deck (top y = 0.6)
  add('star_hangar_floor', [0, 0, 0], { scale: [1.5, 1, 1.5] });
  add('start', [0, 0.6, -3]);
  add('star_holo_projector', [-3, 0.6, -3], { props: { text: 'Commander Vega: "Cadet! Grab a ship or take the lift. The Admiral waits past the asteroid belt!"' } });
  add('star_dart_fighter', [4, 0.6, -2]);
  add('star_comet_courier', [-4.5, 0.6, 2.5]);
  add('star_cargo_pod', [-5, 0.6, -5]); add('star_cargo_pod', [-5, 2.6, -5]); add('star_cargo_crate', [-3, 0.6, -5.5]);
  add('gear_star_pip_blaster', [0, 0.6, 1]);
  add('star_chip', [1.5, 0.6, 3]); add('star_chip', [0, 0.6, 3.5]); add('star_chip', [-1.5, 0.6, 3]);
  // R3-A wayfinding: chips lead over the bridge, holo signs at the start, the lift and the arena door
  add('star_chip', [0, 0.85, 8]); add('star_chip', [0, 0.85, 10]); add('star_chip', [0, 0.85, 12]);
  add('star_holo_sign', [2.6, 0.6, 5.5], { yaw: 180, props: { text: 'MOON BASE' } });
  add('star_space_console', [5, 0.6, -5.4]);
  add('star_reactor_pillar', [5.5, 0.6, 5.5]); add('star_reactor_pillar', [-5.5, 0.6, 5.5]);
  add('star_blip', [-4, 1, 25], { props: { altitude: 2.5 } }); // P5: was over the hangar: its first shot knocked a fresh player off the back edge

  // 2. Glass bridge to moon base (top y = 0.6 -> moon dust y = 1)
  add('star_glass_bridge', [0, 0.5, 10]); // R2: top 0.8 = two walkable 0.2 steps (hangar 0.6 -> moon dust 1.0); at 0.3 its end was a 0.4 lip the hero could not walk up, so a first run stalled there under fire and got knocked off
  add('star_moon_dust_slab', [0, 0, 18], { scale: [1.5, 1, 1.5] });
  add('star_trundle_bot', [3, 1, 18]);
  add('star_zap_trooper', [-3, 1, 21]);
  add('star_crater_rock', [-5, 1, 15]); add('star_crystal_spire', [5, 1, 15]); add('star_crystal_spire', [-5.5, 1, 22]);
  add('star_rocket_sled', [4.5, 1, 21.5]);
  add('star_comm_dish', [5, 1, 23]);
  add('star_gravity_lift', [0, 1, 22.5], { props: { height: 9 } });
  add('checkpoint', [-2, 1, 16]);
  add('star_energy_cell', [2, 1, 14]);
  add('star_holo_sign', [1.9, 1, 19.6], { yaw: 180, props: { text: 'LIFT TO BELT' } });
  add('star_chip', [0, 1, 18.5]); add('star_chip', [0, 1, 20]);

  // 3. Asteroid hop (lift tops out ~y 10) -> drifting belt
  add('star_asteroid', [0, 8.5, 28]);
  add('star_asteroid_belt', [0, 9, 36], { yaw: 90, props: { length: 14, count: 4, speed: 2 } });
  add('star_swarm_hive', [0, 10.5, 28.6], { props: { count: 5 } });
  add('star_mega_chip', [0, 12, 36]);
  add('star_asteroid', [0, 8.5, 44]);
  add('star_token', [0, 10.6, 44]);

  // 4. Planetoid garden + catwalk down to arena level (y = 4)
  add('star_planetoid', [8, 6, 46], { props: { size: 3, style: 'moss' } });
  add('star_catwalk', [0, 2, 50]);
  add('star_hull_plate', [0, 3, 55], { scale: [2, 1, 1.5] });
  add('star_landing_pad', [-5, 4, 55]);
  add('star_laser_sentry', [4, 4, 55]);
  add('star_repair_kit', [2, 4, 53]);
  add('star_airlock_door', [0, 4, 58.5]);
  add('checkpoint', [-2.5, 4, 53.5]); // QA: retry the Admiral without redoing the asteroid belt
  add('star_holo_sign', [2.2, 4, 57], { yaw: 180, props: { text: 'ADMIRAL AHEAD' } });

  // 5. Admiral's arena (top y = 4.6)
  add('star_hangar_floor', [0, 4, 68], { scale: [2.2, 1, 2] });
  add('star_admiral_quasar', [0, 4.6, 70], { props: { arena: 9 } });
  add('star_shield_projector', [-6, 4.6, 74]);
  add('star_mag_mine', [6, 4.6, 64]);
  add('star_fuel_tank', [-7, 4.6, 63]);
  add('star_ring_planet_deco', [7.5, 4.6, 75]);
  add('star_antenna', [-8, 4.6, 76]);

  return {
    version: 1, name: 'Starhopper Squadron: Hangar to Hollow Space',
    settings: { sky: 'space', gravity: 0.6, killY: -30, timeLimit: 0,
      objectives: [{ type: 'reach_goal', label: 'Cross the asteroid belt, beat Admiral Quasar and grab his Goal Star' }], objectiveMode: 'all' },

    parts: P,
  };
}

export const showcase = buildShowcase();
