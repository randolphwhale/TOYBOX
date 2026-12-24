// W3-editor. Built-in Blueprint Stamps ("My Toys" palette tab): small ready-made scenes per franchise, as plain data.
// Positions are relative to the stamp origin (bottom-centre, front = +Z); y is the bottom of each part.
// Parts whose type is not registered are skipped; a stamp is hidden when fewer than half of its parts exist.
import { newestPart } from '../systems/pieceEra.js';
const P = (type, pos, extra = {}) => newestPart({ type, pos, rot: extra.rot ?? 0, yaw: extra.yaw ?? 0, scale: extra.scale ?? [1, 1, 1], props: extra.props ?? {} });
const row = (type, n, x0, y, z0, dx, dz, extra) => Array.from({ length: n }, (_, i) => P(type, [x0 + dx * i, y, z0 + dz * i], extra));

export const BUILTIN_STAMPS = [
  // ---------------- Wobble Meadows
  { id: 'stamp_meadow_garden', franchise: 'meadow', label: 'Flower Garden', description: 'Four grassy blocks with a tree, a bush, flowers and a coin to find.',
    parts: [P('grass_block', [-1, 0, -1]), P('grass_block', [1, 0, -1]), P('grass_block', [-1, 0, 1]), P('grass_block', [1, 0, 1]),
      P('tree', [-1, 1, -1]), P('bush', [1, 1, 1]), P('flowers', [1, 1, -1]), P('flowers', [-1, 1, 1]), P('coin', [0.2, 1.4, 0.2])] },
  { id: 'stamp_meadow_spring_tower', franchise: 'meadow', label: 'Spring Tower', description: 'A spring that bounces you up a column of coins to a cloud with a heart.',
    parts: [P('grass_block', [0, 0, 0], { scale: [1.5, 1, 1.5] }), P('spring', [0, 1, 0]), ...row('coin', 3, 0, 3, 0, 0, 0).map((c, i) => ({ ...c, pos: [0, 3 + i * 1.4, -i * 0.8] })),
      P('cloud_platform', [0, 6.5, -3]), P('heart', [0, 7.3, -3])] },
  { id: 'stamp_meadow_pen', franchise: 'meadow', label: 'Wobbler Pen', description: 'A fenced field with a Wobbler inside and coins in the corners.',
    parts: [P('ground_slab', [0, -1, 0]), P('fence', [-1, 0, -2]), P('fence', [1, 0, -2]), P('fence', [-1, 0, 2]), P('fence', [1, 0, 2]),
      P('fence', [-2, 0, -1], { rot: 1 }), P('fence', [-2, 0, 1], { rot: 1 }), P('fence', [2, 0, -1], { rot: 1 }), P('fence', [2, 0, 1], { rot: 1 }),
      P('enemy_walker', [0, 0, 0]), P('coin', [-1.2, 0.6, -1.2]), P('coin', [1.2, 0.6, 1.2])] },
  // ---------------- Starhopper Squadron
  { id: 'stamp_star_landing', franchise: 'star', label: 'Landing Zone', description: 'A landing pad with a fuel tank, an antenna and a ring of chips.',
    parts: [P('star_landing_pad', [0, 0, 0]), P('star_fuel_tank', [3.8, 0, -2]), P('star_antenna', [-3.8, 0, -2]), ...row('star_chip', 3, -1.5, 1.4, 0, 1.5, 0)] },
  { id: 'stamp_star_outpost', franchise: 'star', label: 'Hull Outpost', description: 'Two hull plates with a wall, a console, a cryo pod and a sentry on guard.',
    parts: [P('star_hull_plate', [-2, 0, 0]), P('star_hull_plate', [2, 0, 0]), P('star_hull_wall', [0, 1, -1.7]), P('star_space_console', [0, 1, 0.4]),
      P('star_cryo_pod', [-3, 1, -0.6]), P('star_laser_sentry', [3, 1, 1])] },
  { id: 'stamp_star_asteroids', franchise: 'star', label: 'Asteroid Hop', description: 'Three asteroids stepping upward, each with a chip on top.',
    parts: [P('star_asteroid', [0, 0, 0]), P('star_asteroid', [4, 1, 4]), P('star_asteroid', [0, 2, 8]), P('star_chip', [0, 2.4, 0]), P('star_chip', [4, 3.4, 4]), P('star_chip', [0, 4.4, 8])] },
  // ---------------- Emberhold
  { id: 'stamp_realm_corner', franchise: 'realm', label: 'Castle Corner', description: 'A round tower and two crenellated walls, guarded by a tin squire.',
    parts: [P('realm_round_tower', [-4, 0, 0]), P('realm_crenel_wall', [0, 0, 0]), P('realm_crenel_wall', [4, 0, 0]), P('realm_banner_post', [2, 3.6, 0]), P('realm_squire_tin', [1, 0, 2.6])] },
  { id: 'stamp_realm_market', franchise: 'realm', label: 'Village Market', description: 'Cobbled road with a market stall, a well, hay and crown coins.',
    parts: [P('realm_cobble_road', [0, 0, 0]), P('realm_cobble_road', [4, 0, 0]), P('realm_market_stall', [0, 0.3, -0.9]), P('realm_well', [4, 0.3, -0.4]),
      P('realm_hay_bale', [1.6, 0.3, 1.2]), P('realm_torch_post', [-1.6, 0.3, 1.4]), ...row('realm_crown_coin', 3, 1, 1.2, 1.6, 1.2, 0)] },
  { id: 'stamp_realm_yard', franchise: 'realm', label: 'Training Yard', description: 'Fences, a weapon rack and a knight statue, with a practice sword to grab.',
    parts: [P('realm_wood_fence', [-1.5, 0, -2]), P('realm_wood_fence', [1.5, 0, -2]), P('realm_weapon_rack', [0, 0, -1.3]), P('realm_knight_statue', [-3.6, 0, -1]),
      P('realm_hay_bale', [2.6, 0, 0.6]), P('gear_realm_practice_sword', [0, 0.3, 0.8])] },
  // ---------------- Brinebeard Bay
  { id: 'stamp_tide_dock', franchise: 'tide', label: 'Pirate Dock', description: 'Two dock sections with posts, barrels, a deck cannon and doubloons.',
    parts: [P('tide_dock_planks', [0, 0, 0]), P('tide_dock_planks', [0, 0, 4]), P('tide_pier_post', [-2.2, 0, 6.2]), P('tide_pier_post', [2.2, 0, 6.2]),
      P('tide_barrel_stack', [-0.8, 1, -1.2]), P('tide_deck_cannon', [1, 1, 4.8]), ...row('tide_doubloon', 3, -1, 1.5, 2.2, 1, 0)] },
  { id: 'stamp_tide_islet', franchise: 'tide', label: 'Treasure Islet', description: 'A sandy cay with a palm, a treasure chest, a dig spot and a grumpy crab.',
    parts: [P('tide_sand_cay', [0, 0, 0]), P('tide_palm', [-2, 1.6, -2]), P('tide_treasure_chest', [1.6, 1.6, 0.8]), P('tide_dig_spot', [-1, 1.6, 2]),
      P('tide_deckhand_crab', [2.2, 1.6, -2]), P('tide_doubloon', [0, 2.2, 0])] },
  { id: 'stamp_tide_wreck', franchise: 'tide', label: 'Sunken Wreck', description: 'Ship ribs on the sea floor with kelp, coral and a pile of treasure.',
    parts: [P('tide_beach_floor', [0, -1, 0]), P('tide_wreck_rib', [0, 0, 0]), P('tide_kelp', [-3, 0, 2.5]), P('tide_kelp', [3, 0, -2.5]), P('tide_coral_fan', [3, 0, 2.5]), P('tide_treasure_pile', [0, 0, 0.5])] },
  // ---------------- Brasswater Gulch
  { id: 'stamp_gulch_street', franchise: 'gulch', label: 'Saloon Street', description: 'A slab of desert with a hitching post, a water trough, barrels and a tumbleweed.',
    parts: [P('gulch_desert_floor', [0, 0, 0]), P('gulch_wanted_board', [0, 1, -3]), P('gulch_hitch_post', [-2, 1, 1.5]), P('gulch_water_trough', [2, 1, 1.5]),
      P('gulch_barrel_stack', [-2.6, 1, -2.4]), P('gulch_tumbleweed', [1, 1, -0.5]), P('gulch_cactus', [3, 1, -2.6])] },
  { id: 'stamp_gulch_rail', franchise: 'gulch', label: 'Rail Line', description: 'Two rail sections, a minecart, a bumper at the end and nuggets to grab.',
    parts: [P('gulch_rail_straight', [0, 0, 0]), P('gulch_rail_straight', [0, 0, 8]), P('gulch_minecart', [0, 0.3, -1]), P('gulch_rail_bumper', [0, 0.3, 11.5]),
      ...row('gulch_nugget', 3, 0, 1.4, 3, 0, 2.5)] },
  { id: 'stamp_gulch_mesa', franchise: 'gulch', label: 'Mesa Hop', description: 'A mesa block and a tall pillar with a golden nugget on top.',
    parts: [P('gulch_mesa_block', [0, 0, 0]), P('gulch_mesa_pillar', [5, 0, 0]), P('gulch_cactus', [-1, 2, -1]), P('gulch_rock_pile', [2, 0, 3.2]), P('gulch_gold_bar', [5, 6.3, 0])] },
  // ---------------- Gloomwick Hollow
  { id: 'stamp_gloom_graves', franchise: 'gloom', label: 'Graveyard Plot', description: 'Graves in a row behind an iron fence, a lantern and a shy little ghost.',
    parts: [P('gloom_grave_ground', [-2, 0, 0]), P('gloom_grave_ground', [2, 0, 0]), P('gloom_gravestone', [-3, 1, -1]), P('gloom_gravestone', [-1, 1, -1]),
      P('gloom_gravestone_round', [1, 1, -1]), P('gloom_grave_cross', [3, 1, -1]), P('gloom_iron_fence', [-2.5, 1, 1.8]), P('gloom_iron_fence', [2.5, 1, 1.8]),
      P('gloom_lantern_post', [0, 1, 1.4]), P('gloom_shylight', [0, 2, -0.2])] },
  { id: 'stamp_gloom_pumpkins', franchise: 'gloom', label: 'Pumpkin Patch', description: 'A pumpkin patch with a scarecrow, a dead tree and candy corn.',
    parts: [P('gloom_pumpkin_patch', [0, 0, 0]), P('gloom_pumpkin_patch', [3, 0, 0]), P('gloom_scare_crow', [1.5, 0, -2.4]), P('gloom_dead_tree', [-3, 0, -1]),
      ...row('gloom_candy_corn', 3, 0, 1.2, 2, 1.5, 0)] },
  { id: 'stamp_gloom_witch', franchise: 'gloom', label: "Witch's Corner", description: 'A witch hut with a bubbling cauldron, glowing mushrooms and a potion.',
    parts: [P('gloom_witch_hut', [0, 0, -1]), P('gloom_cauldron', [2.4, 0, 1.2]), P('gloom_glow_shrooms', [-2, 0, 1.4]), P('gloom_glow_shrooms', [-2.6, 0, -2]), P('gloom_potion_bottle', [2.4, 1.4, 1.2])] },
  // ---------------- Thunderfern Valley
  { id: 'stamp_fern_temple', franchise: 'fern', label: 'Temple Steps', description: 'Temple stairs up to an idol, framed by two glyph pillars.',
    parts: [P('fern_temple_stairs', [0, 0, 0]), P('fern_temple_block', [-1, 0, -2.5]), P('fern_temple_block', [1, 0, -2.5]), P('fern_idol', [0, 2, -2.5]),
      P('fern_glyph_pillar', [-2.6, 0, 0]), P('fern_glyph_pillar', [2.6, 0, 0])] },
  { id: 'stamp_fern_grove', franchise: 'fern', label: 'Jungle Grove', description: 'Jungle blocks with a palm, giant ferns, flowers, amber coins and a nipper.',
    parts: [P('fern_jungle_block', [-1, 0, 0]), P('fern_jungle_block', [1, 0, 0]), P('fern_palm_tree', [-1, 2, 0]), P('fern_giant_fern', [3, 0, -1.5]), P('fern_flower_bush', [1, 2, 0.4]),
      P('fern_nipper', [0, 0, 2.6]), ...row('fern_amber_coin', 3, -1.5, 1, 4, 1.5, 0)] },
  { id: 'stamp_fern_nest', franchise: 'fern', label: 'Dino Nest', description: 'A nest of eggs watched by a compy, with a boulder and ferns around.',
    parts: [P('fern_egg_nest', [0, 0, 0]), P('fern_compy', [2.2, 0, 1]), P('fern_giant_fern', [-2.8, 0, -1]), P('fern_boulder', [2.4, 0, -1.6]), P('fern_dino_egg', [-1.6, 0, 2])] },
  // ---------------- Voltage City
  { id: 'stamp_volt_rooftop', franchise: 'volt', label: 'Rooftop Hangout', description: 'A rooftop with AC units, an antenna, a neon sign, a dish and chip coins.',
    parts: [P('volt_rooftop_slab', [0, 0, 0]), P('volt_ac_unit', [-2.6, 1, -2.6]), P('volt_antenna_mast', [3, 1, -3]), P('volt_neon_sign', [0, 1, -3.6]),
      P('volt_satellite_dish', [2.6, 1, 2]), ...row('volt_chip_coin', 3, -1.5, 1.5, 1, 1.5, 0)] },
  { id: 'stamp_volt_street', franchise: 'volt', label: 'Neon Street', description: 'A street with lamps, cones, a dumpster and a vending bot.',
    parts: [P('volt_street', [0, 0, 0]), P('volt_street_lamp', [-3.4, 0.5, -3]), P('volt_street_lamp', [3.4, 0.5, -3]), P('volt_dumpster', [-2.6, 0.5, 2.6]),
      P('volt_vending_bot', [2.8, 0.5, 2.6]), ...row('volt_traffic_cone', 3, -1.5, 0.5, 0, 1.5, 0)] },
  { id: 'stamp_volt_grind', franchise: 'volt', label: 'Grind Line', description: 'A grind cable with a speed strip run-up and chip coins along the ride.',
    parts: [P('volt_speed_strip', [0, 0, -7.5]), P('volt_grind_cable', [0, 0, 0]), ...row('volt_chip_coin', 4, 0, 2.2, -3.6, 0, 2.4)] },
  // ---------------- Champions' Playground
  { id: 'stamp_champ_pitch', franchise: 'champ', label: 'Mini Pitch', description: 'A grass pitch with a goal at each end and a ball on the centre spot.',
    parts: [P('champ_pitch', [0, 0, 0]), P('champ_soccer_goal', [-7, 0.4, 0], { rot: 1 }), P('champ_soccer_goal', [7, 0.4, 0], { rot: 3 }), P('champ_soccer_ball', [0, 0.4, 0])] },
  { id: 'stamp_champ_course', franchise: 'champ', label: 'Obstacle Course', description: 'Three hurdles, a balance beam and a finish arch, with medals to collect.',
    parts: [...row('champ_hurdle', 3, 0, 0, 0, 0, 3), P('champ_balance_beam', [0, 0, 10.5]), P('champ_finish_arch', [0, 0, 14.5]), ...row('champ_medal_coin', 3, 0, 1.6, 0, 0, 3)] },
  { id: 'stamp_champ_podium', franchise: 'champ', label: "Winner's Podium", description: 'A podium with a trophy, two confetti cannons and bleachers behind.',
    parts: [P('champ_podium', [0, 0, 0]), P('champ_trophy', [0, 1.5, 0]), P('champ_confetti_cannon', [-3.2, 0, 0.4]), P('champ_confetti_cannon', [3.2, 0, 0.4]), P('champ_bleachers', [0, 0, -3.6])] },
];

export function availableBuiltinStamps(registry) {
  const out = [];
  for (const s of BUILTIN_STAMPS) {
    const parts = s.parts.filter((p) => { const d = registry.getDef(p.type); return d && !d.hidden; });
    if (parts.length && parts.length >= s.parts.length / 2) out.push({ ...s, icon: 'stamp', parts });
  }
  return out;
}
