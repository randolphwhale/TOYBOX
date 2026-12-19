// stomp showcase "Big Stomp Boulevard": Mayor's plaza (zip into a monster suit) -> Rampage Row (toy buildings, Corps
// tanks, siren tower, Rampage Gauge opening the Size Gate) -> bridge showdown over the canal (Krabbadon + Lumawing) ->
// Monster Island volcano brawl (Gulpgantua, Allegiance Gong, Grow-Ray) -> Titan-Bot Five arena (Megabot Combine Dock).
// Built lazily (function) so nothing happens at import time.
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'stomp' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const Y = 0.5;
  // ---- 1. Mayor's plaza (z -8..14)
  add('stomp_street', [0, 0, 3], { scale: [4, 1, 6] });
  add('start', [0, Y, -4]);
  add('stomp_npc_mayor', [-3, Y, -2], { props: { lines: 'Welcome to Big Stomp Boulevard! Monster Tuesday again...|Zip into that monster suit, smash the toy buildings and GROW. The Rampage Gauge down the road opens the big gate.|Watch out for Shrink-Ray trucks: they knock you down a size!' } });
  add('stomp_npc_fan', [3.5, Y, -2]);
  add('stomp_monster_suit', [0, Y, 3]);
  add('stomp_suit_locker', [-6, Y, 3], { yaw: 90 });
  add('gear_stomp_lamp_post_club', [5, Y, 0]);
  add('spell_stomp_monster_roar', [-5, Y, 7]);
  add('stomp_fountain_plaza', [6, Y, 7]);
  add('stomp_toy_house', [-5, Y, 11]); add('stomp_toy_cottage', [5, Y, 12]);
  add('stomp_lamp_post', [-7, Y, -3]); add('stomp_lamp_post', [7, Y, -3]);
  add('stomp_bolt_coin', [0, Y, 8]); add('stomp_bolt_coin', [0, Y, 9.5]); add('stomp_bolt_coin', [0, Y, 11]);
  // R3-A wayfinding: start sign, the Size Gate rule, a tip at each checkpoint
  add('signpost', [2.6, Y, 4.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Zip into the suit, smash, GROW!' } });
  add('signpost', [-2.6, Y, 17.4], { props: { text: 'Smash buildings: Size Gate opens' } });
  // ---- 2. Rampage Row (z 16..44)
  add('stomp_street', [0, 0, 31], { scale: [5, 1, 8] });
  add('checkpoint', [0, Y, 17]);
  for (let i = 0; i < 4; i++) { const z = 20 + i * 6; add(i % 2 ? 'stomp_corner_shop' : 'stomp_toy_house', [-7, Y, z], { yaw: 90 }); add(i % 2 ? 'stomp_apartment' : 'stomp_corner_shop', [7, Y, z], { yaw: -90 }); }
  add('stomp_floor_block', [-3.5, Y, 40]); add('stomp_floor_block', [-3.5, Y + 2, 40]); add('stomp_floor_block', [-3.5, Y + 4, 40]);
  add('stomp_gas_station', [3.5, Y, 38]);
  add('stomp_corps_tank', [-2, Y, 26]); add('stomp_corps_tank', [3, Y, 32]);
  add('stomp_corps_trooper', [0, Y, 22]); add('stomp_corps_trooper', [2, Y, 29]);
  add('stomp_cone_hopper', [-1, Y, 35]);
  add('stomp_shrink_truck', [0, Y, 42]);
  add('stomp_jet_wing', [0, Y, 38], { props: { height: 9, radius: 10 } }); // P5: was diving on the start plaza within 4 s
  add('stomp_siren_tower', [-9, Y, 36]);
  add('stomp_rampage_gauge', [9, Y, 18], { yaw: -90, props: { score: 220, channel: 'A' } });
  add('stomp_grow_candy', [0, Y, 34]);
  add('stomp_toy_car', [2, Y, 20]); add('stomp_toy_bus', [-3, Y, 31]);
  add('stomp_fire_hydrant', [-4.5, Y, 18]);
  add('stomp_size_gate', [0, Y, 45], { props: { level: 2, channel: 'A' } });
  // ---- 3. Bridge showdown (z 48..72)
  add('stomp_park_lawn', [0, 0, 49.5], { scale: [5, 1, 1] });
  add('stomp_park_lawn', [0, -3.5, 61.5], { scale: [6, 1, 4] });
  add('water', [0, -3, 62], { scale: [6, 3, 4] });
  add('stomp_bridge_span', [0, -2.4, 56.5]); add('stomp_bridge_span', [0, -2.4, 66.5]);
  add('stomp_krabbadon', [0, Y, 63], { yaw: 180 });
  add('stomp_lumawing', [6, Y, 60], { props: { height: 6 } });
  add('stomp_park_lawn', [0, 0, 73.5], { scale: [5, 1, 1] });
  add('checkpoint', [0, Y, 74]);
  add('signpost', [3, Y, 74.4], { props: { text: 'Ring the Gong: make a monster pal' } });
  add('stomp_battery_heart', [-6, Y, 50]); add('gear_stomp_billboard_shield', [6, Y, 50]);
  // ---- 4. Monster Island volcano brawl (z 76..104)
  add('stomp_island_beach', [0, -0.5, 90], { scale: [5, 1, 5] });
  add('stomp_volcano', [-10, Y, 92], { scale: [0.8, 0.8, 0.8] });
  add('stomp_gulpgantua', [5, Y, 94]);
  add('stomp_allegiance_gong', [3, Y, 82], { yaw: 180 });
  add('stomp_grow_pad', [-4, Y, 82]);
  add('stomp_lava_vent', [-4, Y, 98]); add('stomp_lava_vent', [8, Y, 100], { props: { period: 5 } });
  add('stomp_hazard_spring', [0, Y, 100]);
  add('stomp_corps_tank', [10, Y, 86], { props: { team: 'corps' } });
  // ---- 5. Titan-Bot arena (z 106..140)
  add('stomp_street', [0, 0, 108], { scale: [4, 1, 2] });
  add('stomp_street', [0, 0, 124], { scale: [7, 1, 6] });
  add('checkpoint', [0, Y, 108]);
  add('signpost', [3, Y, 108.4], { props: { text: 'Titan-Bot: strike its venting core!' } });
  add('stomp_combine_dock', [-8, Y, 112]);
  add('stomp_npc_sergeant', [-3, Y, 109]);
  add('stomp_office_tower', [11, Y, 116]); add('stomp_office_tower', [-11, Y, 132]); add('stomp_apartment', [11, Y, 128]);
  add('stomp_titan_bot_five', [0, Y, 132], { yaw: 180 });
  add('stomp_hazard_barrier', [6, Y, 110]); add('stomp_hazard_barrier', [-2, Y, 120]);
  add('stomp_corps_depot', [-12, Y, 122]);
  add('stomp_grow_candy', [6, Y, 118]); add('stomp_grow_candy', [-6, Y, 126]);
  return { version: 1, name: 'Big Stomp Boulevard', settings: { sky: 'day', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Stomp down the boulevard, beat Titan-Bot Five and grab its Goal Star' }], objectiveMode: 'all' }, parts: P };

}
