// W3-01 Vehicles: the 90 machines (docs/design/mech_vehicles.md section 3: 15 classes x 6), their projectiles and the supply crate.
// Every row = one defineVehicle call. Stats are the design tables' (top m/s, acc s 0-to-top, turn rad/s, mass 1-10, hull hits) plus
// the class extras (stall, climb, ratio, turret, jets, thrust / burn, crush, safe). `was` = legacy ids rebuilt on the record.
import { defineVehicle } from './index.js';
import { defineProjectile, defineProp } from '../api.js';

const W2 = (proj, rate, mounts) => [{ projectile: proj, rate, mounts }];
// [id, label, class, model{style, c, a, d}, stats, traits, extra]
const ROWS = [
  // ---------------------------------------------------------------- 1 drift kart
  ['vh_sprocket', 'Standard Sprocket', 'kart', { style: 'sprocket', c: 0xe8323c, a: 0xffd23f }, { top: 20, acc: 3.2, turn: 1.9, mass: 5, hull: 4 }, [], { was: ['kart'] }],
  ['vh_pennant_racer', 'Pennant Racer', 'kart', { style: 'pennant', c: 0x2f7bff, a: 0xffffff }, { top: 22, acc: 3.6, turn: 1.7, mass: 5, hull: 4 }, ['blaze'], { was: ['champ_race_kart'] }],
  ['vh_box_kart', 'Box Kart', 'kart', { style: 'box', a: 0xff6f91 }, { top: 17, acc: 2.4, turn: 2.2, mass: 2, hull: 2 }, ['kite'], { was: ['fold_box_kart'] }],
  ['vh_bumper_dodgem', 'Bumper Dodgem', 'kart', { style: 'dodgem', c: 0xff4fa3, a: 0xfff07a }, { top: 14, acc: 2.0, turn: 2.6, mass: 6, hull: 8 }, ['bumper'], { was: ['carni_bumper_car'] }],
  ['vh_bathtub', 'Bathtub Racer', 'kart', { style: 'tub', a: 0xd8b25a }, { top: 18, acc: 3.0, turn: 1.9, mass: 4, hull: 4 }, ['floats'], { water: 'float' }],
  ['vh_ice_cream_van', 'Ice Cream Van', 'kart', { style: 'van', c: 0xff9ad8, a: 0x7fd4ff }, { top: 16, acc: 4.0, turn: 1.5, mass: 8, hull: 6 }, ['treats'], { body: { radius: 1.1, height: 2.6 }, seat: [0, 1.0, 0.9] }],
  // ---------------------------------------------------------------- 2 bike
  ['vh_bmx', 'BMX', 'bike', { style: 'bmx', c: 0x37d67a, a: 0x24262c }, { top: 14, acc: 1.8, turn: 2.8, mass: 1, hull: 2, hop: 2.2 }, ['hopper'], { was: ['champ_bmx_bike'] }],
  ['vh_pastel_scooter', 'Pastel Scooter', 'bike', { style: 'scooter', c: 0xb9e4ff, a: 0xffc0de }, { top: 13, acc: 2.0, turn: 2.6, mass: 1, hull: 2 }, ['kick'], { was: ['stomp_toy_scooter'] }],
  ['vh_dirt_hornet', 'Dirt Hornet', 'bike', { style: 'dirt', c: 0xffc21a, a: 0x24262c }, { top: 21, acc: 2.2, turn: 2.0, mass: 2, hull: 3, hop: 1.6 }, ['preload']],
  ['vh_chopper_hog', 'Chopper Hog', 'bike', { style: 'chopper', c: 0x8a2be2, a: 0xc8d0dc }, { top: 24, acc: 3.5, turn: 1.3, mass: 4, hull: 5 }, ['cruiser']],
  ['vh_mono_wheel', 'Mono-Wheel', 'bike', { style: 'mono', c: 0x29d3c8, a: 0x30343c }, { top: 19, acc: 2.6, turn: 3.2, mass: 2, hull: 3 }, ['spin'], { was: ['volt_monowheel'] }],
  ['vh_tallwheel', 'Tallwheel', 'bike', { style: 'tall', c: 0x6b3f22, a: 0xd8b25a }, { top: 12, acc: 3.0, turn: 1.6, mass: 2, hull: 2 }, ['tall'], { body: { height: 2.4 }, seat: [0, 2.1, -0.1] }],
  // ---------------------------------------------------------------- 3 buggy / truck
  ['vh_dune_hopper', 'Dune Hopper', 'buggy', { style: 'dune', c: 0xff8a2a, a: 0x30343c }, { top: 20, acc: 2.8, turn: 1.8, mass: 4, hull: 4 }, ['soak']],
  ['vh_big_stomper', 'Big Stomper', 'buggy', { style: 'monster', c: 0x2fbf4a, a: 0xffd23f }, { top: 16, acc: 3.4, turn: 1.3, mass: 9, hull: 8 }, ['crush'], { was: ['champ_monster_truck'], body: { radius: 1.4, height: 2.6, step: 1.0 }, seat: [0, 2.2, 0] }],
  ['vh_gravel_gremlin', 'Gravel Gremlin', 'buggy', { style: 'rally', c: 0x2f7bff, a: 0xffffff }, { top: 23, acc: 2.6, turn: 1.9, mass: 4, hull: 4 }, ['rally']],
  ['vh_moon_mule', 'Moon Mule', 'buggy', { style: 'rover', c: 0xe9e4d8, a: 0xffb000 }, { top: 12, acc: 3.0, turn: 1.5, mass: 5, hull: 6 }, ['rocker'], { body: { step: 1.0, slope: 52 } }],
  ['vh_steam_wagon', 'Steam Wagon', 'buggy', { style: 'steam', c: 0x6b3f22, a: 0xd8a040 }, { top: 14, acc: 5.0, turn: 1.2, mass: 8, hull: 7 }, ['boiler'], { was: ['gulch_steam_wagon'] }],
  ['vh_rink_buffer', 'Rink Buffer', 'buggy', { style: 'buffer', c: 0x9fe8ff, a: 0x2f7bff }, { top: 8, acc: 3.0, turn: 1.6, mass: 7, hull: 8 }, ['sweeper'], { was: ['champ_ice_buffer'] }],
  // ---------------------------------------------------------------- 4 hover
  ['vh_hoverboard', 'Hoverboard', 'hover', { style: 'board', c: 0x29d3c8, a: 0xff4fa3 }, { top: 14, acc: 2.0, turn: 2.8, mass: 1, hull: 2, hop: 2.5, hover: 0.4 }, ['hopper'], { was: ['hoverboard'], riderPose: 'stand' }],
  ['vh_hoverbike', 'Hoverbike', 'hover', { style: 'bike', c: 0xe8323c, a: 0x30343c }, { top: 28, acc: 2.4, turn: 1.8, mass: 3, hull: 4 }, ['airbrake'], { was: ['volt_hoverbike'] }],
  ['vh_snow_skimmer', 'Snow Skimmer', 'hover', { style: 'skimmer', c: 0xf6f3ea, a: 0x2f7bff }, { top: 20, acc: 2.6, turn: 1.9, mass: 4, hull: 5 }, ['skis'], { was: ['frost_snow_skimmer'] }],
  ['vh_sand_skiff', 'Sand Skiff', 'hover', { style: 'skiff', c: 0xd8b25a, a: 0xf6f3ea }, { top: 18, acc: 4.0, turn: 1.5, mass: 3, hull: 4 }, ['sail'], { was: ['dune_sand_skiff'] }],
  ['vh_maglev_board', 'Mag-Lev Board', 'hover', { style: 'maglev', c: 0x30343c, a: 0x7fd4ff }, { top: 17, acc: 1.8, turn: 2.6, mass: 1, hull: 2, hover: 0.35 }, ['maglev'], { was: ['volt_maglev_board'], riderPose: 'stand' }],
  ['vh_wobble_saucer', 'Wobble Saucer', 'hover', { style: 'saucer', c: 0xc8d0dc, a: 0x7dff9a }, { top: 15, acc: 2.2, turn: 3.0, mass: 4, hull: 6, hover: 1.2 }, ['saucer'], { was: ['travel_wobble_saucer'] }],
  // ---------------------------------------------------------------- 5 boat
  ['vh_motorboat', 'Motorboat', 'boat', { style: 'motor', c: 0xf6f3ea, a: 0x2f7bff }, { top: 12, acc: 3.0, turn: 1.2, mass: 5, hull: 5 }, [], { was: ['boat'] }],
  ['vh_wave_zipper', 'Wave Zipper', 'boat', { style: 'jetski', c: 0xffc21a, a: 0x30343c }, { top: 22, acc: 1.8, turn: 2.4, mass: 2, hull: 3, draft: 0.15 }, ['wakejump'], { was: ['travel_wave_zipper', 'champ_jet_ski', 'tide_jet_skiff'] }],
  ['vh_rowboat', 'Rowboat', 'boat', { style: 'row', c: 0x8a5a2a, a: 0xd8b25a }, { top: 7, acc: 2.0, turn: 1.4, mass: 3, hull: 4 }, ['oars'], { was: ['tide_rowboat'] }],
  ['vh_sloop', 'Sloop', 'boat', { style: 'sloop', c: 0x6b3f22, a: 0xf6f3ea }, { top: 15, acc: 6.0, turn: 0.9, mass: 7, hull: 8, draft: 0.4 }, ['sail'], { was: ['tide_sloop'], body: { radius: 1.6, height: 1.4 } }],
  ['vh_fan_skimmer', 'Fan Skimmer', 'boat', { style: 'airboat', c: 0x2fbf4a, a: 0x30343c }, { top: 18, acc: 2.5, turn: 1.6, mass: 3, hull: 4, draft: 0.12 }, ['shallows']],
  ['vh_churnbelle', 'Churnbelle', 'boat', { style: 'steamer', c: 0xf6f3ea, a: 0xe8323c }, { top: 8, acc: 8.0, turn: 0.6, mass: 10, hull: 12, draft: 0.5 }, ['steamer'], { body: { radius: 2.2, height: 2 }, seat: [0, 2.3, 1.2], camScale: 1.4 }],
  // ---------------------------------------------------------------- 6 submarine
  ['vh_bathy_bulb', 'Bathy Bulb', 'sub', { style: 'bulb', c: 0xffc21a, a: 0x7fd4ff }, { top: 9, acc: 3.0, turn: 1.4, mass: 5, hull: 6, crush: 60 }, ['deep'], { was: ['tide_bathy_bulb'] }],
  ['vh_minnow', 'Minnow', 'sub', { style: 'minnow', c: 0xff8a2a, a: 0xf6f3ea }, { top: 14, acc: 2.0, turn: 2.0, mass: 2, hull: 3, crush: 14 }, ['pipes'], { body: { radius: 0.6, height: 0.9 } }],
  ['vh_pinchbug', 'Pinchbug', 'sub', { style: 'claw', c: 0xe8323c, a: 0xffd23f }, { top: 8, acc: 3.0, turn: 1.5, mass: 5, hull: 6, crush: 30 }, ['claw']],
  ['vh_fizz_fin', 'Fizz Fin', 'sub', { style: 'fin', c: 0x29d3c8, a: 0xffd23f }, { top: 16, acc: 1.2, turn: 2.6, mass: 1, hull: 1, crush: 20 }, ['exposed'], { body: { radius: 0.5, height: 0.7 }, protectsPlayer: false, riderPose: 'stand' }],
  ['vh_hummback', 'Hummback', 'sub', { style: 'whale', c: 0x4a6a8a, a: 0xc8d0dc }, { top: 7, acc: 6.0, turn: 0.8, mass: 9, hull: 12, crush: 45 }, ['moonpool'], { body: { radius: 2.0, height: 2.2 }, camScale: 1.4 }],
  ['vh_squirt_squid', 'Squirt Squid', 'sub', { style: 'squid', c: 0xc85bff, a: 0xff9ad8 }, { top: 12, acc: 1.0, turn: 2.2, mass: 3, hull: 4, crush: 28 }, ['pulse']],
  // ---------------------------------------------------------------- 7 plane
  ['vh_puddlejumper', 'Puddlejumper', 'plane', { style: 'biplane', c: 0xe8323c, a: 0xf6f3ea }, { top: 18, acc: 3.0, turn: 1.8, mass: 3, hull: 5, stall: 6 }, ['stol'], { was: ['travel_puddlejumper'] }],
  ['vh_comet_dart', 'Comet Dart', 'plane', { style: 'fighter', c: 0xc8d0dc, a: 0x2f7bff }, { top: 30, acc: 2.6, turn: 1.9, mass: 3, hull: 6, stall: 10 }, ['afterburner'], { was: ['travel_comet_dart', 'star_dart_fighter'], weapons: W2('vh_bolt', 8, [[0.9, 0.2, 1.3], [-0.9, 0.2, 1.3]]) }],
  ['vh_nova_lancer', 'Nova Lancer', 'plane', { style: 'heavy', c: 0x30343c, a: 0xff8a2a }, { top: 32, acc: 3.4, turn: 1.4, mass: 6, hull: 9, stall: 12 }, ['missiles'], { was: ['star_nova_lancer'], weapons: W2('vh_bolt', 6, [[1.2, 0.2, 1.4], [-1.2, 0.2, 1.4]]) }],
  ['vh_pelican_float', 'Pelican Float', 'plane', { style: 'seaplane', c: 0xf6f3ea, a: 0xff8a2a }, { top: 20, acc: 3.2, turn: 1.5, mass: 4, hull: 6, stall: 7 }, ['floats'], { water: 'float' }],
  ['vh_loop_looper', 'Loop Looper', 'plane', { style: 'stunt', c: 0xffd23f, a: 0xe8323c }, { top: 24, acc: 2.2, turn: 2.6, mass: 2, hull: 4, stall: 5, roll: 4 }, ['smoke']],
  ['vh_crate_goose', 'Crate Goose', 'plane', { style: 'cargo', c: 0x6a7a4a, a: 0xd8b25a }, { top: 16, acc: 4.0, turn: 0.9, mass: 8, hull: 10, stall: 9, roll: 1.4 }, ['dropbay'], { body: { radius: 1.6, height: 1.6 }, camScale: 1.3 }],
  // ---------------------------------------------------------------- 8 helicopter
  ['vh_whirlybee', 'Whirlybee', 'heli', { style: 'classic', c: 0xffc21a, a: 0x30343c }, { top: 14, acc: 2.5, turn: 2.2, mass: 3, hull: 5, climb: 7 }, ['assist'], { was: ['travel_whirlybee'] }],
  ['vh_hoistwing', 'Hoistwing', 'heli', { style: 'crane', c: 0xff8a2a, a: 0x30343c }, { top: 10, acc: 3.0, turn: 1.4, mass: 7, hull: 8, climb: 5 }, ['winch', 'assist'], { body: { radius: 1.6, height: 2 }, camScale: 1.3 }],
  ['vh_parcel_drone', 'Parcel Drone', 'heli', { style: 'drone', c: 0xf6f3ea, a: 0x29d3c8 }, { top: 9, acc: 2.0, turn: 2.6, mass: 2, hull: 4, climb: 6 }, ['standon', 'assist'], { was: ['volt_delivery_drone'], riderPose: 'stand' }],
  ['vh_corps_chopper', 'Corps Chopper', 'heli', { style: 'gunship', c: 0x4a5a3a, a: 0xffd23f }, { top: 17, acc: 2.4, turn: 2.0, mass: 5, hull: 7, climb: 8 }, ['chingun'], { was: ['stomp_corps_chopper'] }],
  ['vh_giant_dragonfly', 'Giant Dragonfly', 'heli', { style: 'dragonfly', c: 0x29d3c8, a: 0x7dff9a }, { top: 20, acc: 0.6, turn: 3.4, mass: 1, hull: 3, climb: 9 }, ['dart'], { was: ['fern_giant_dragonfly'] }],
  ['vh_pinwheel_copter', 'Pinwheel Copter', 'heli', { style: 'pinwheel', c: 0xff4fa3, a: 0xffd23f }, { top: 8, acc: 2.0, turn: 2.0, mass: 1, hull: 2, climb: 4 }, ['pedal'], { was: ['fold_pinwheel_copter'] }],
  // ---------------------------------------------------------------- 9 glider
  ['vh_hang_glider', 'Hang Glider', 'glider', { style: 'hang', c: 0xe8323c, a: 0xffd23f }, { top: 16, turn: 1.5, mass: 1, hull: 2, ratio: 5, stall: 5 }, [], { was: ['hang_glider'] }],
  ['vh_paper_glider', 'Paper Glider', 'glider', { style: 'paper', c: 0xf6f3ea, a: 0x2f7bff }, { top: 13, turn: 1.2, mass: 1, hull: 1, ratio: 7, stall: 4 }, ['paper'], { was: ['travel_paper_glider'] }],
  ['vh_gull_glider', 'Gull Glider', 'glider', { style: 'gull', c: 0xf6f3ea, a: 0x7a8a9a }, { top: 18, turn: 1.6, mass: 1, hull: 3, ratio: 6, stall: 5 }, ['skim'], { was: ['tide_gull_glider'] }],
  ['vh_flapjack_suit', 'Flapjack Suit', 'glider', { style: 'wingsuit', c: 0xff8a2a, a: 0x30343c }, { top: 30, turn: 2.2, mass: 1, hull: 2, ratio: 2.5, stall: 9 }, ['wingsuit'], { riderPose: 'stand' }],
  ['vh_drift_brolly', 'Drift Brolly', 'glider', { style: 'brolly', c: 0xc85bff, a: 0xffd23f }, { top: 6, turn: 3.0, mass: 1, hull: 2, ratio: 2, stall: 0 }, ['brolly'], { riderPose: 'stand' }],
  ['vh_tether_kite', 'Tether Kite', 'glider', { style: 'kite', c: 0x2fbf4a, a: 0xffd23f }, { top: 14, turn: 2.0, mass: 1, hull: 2, ratio: 4, stall: 4 }, ['tether']],
  // ---------------------------------------------------------------- 10 tank
  ['vh_beam_tank', 'Beam Tank', 'tank', { style: 'beam', c: 0x5a6a7a, a: 0xff4fa3 }, { top: 9, acc: 3.0, turn: 1.2, mass: 8, hull: 10, turret: 2.0 }, ['beam'], { was: ['stomp_beam_tank'] }],
  ['vh_pod_popper', 'Pod Popper', 'tank', { style: 'scout', c: 0x7dff9a, a: 0x30343c }, { top: 15, acc: 2.0, turn: 1.8, mass: 4, hull: 5, turret: 3.0 }, ['scout'], { body: { radius: 0.9, height: 1.2 } }],
  ['vh_lobber', 'Lobber', 'tank', { style: 'mortar', c: 0x6a7a4a, a: 0xd8b25a }, { top: 7, acc: 4.0, turn: 1.0, mass: 7, hull: 8, turret: 1.0 }, ['mortar']],
  ['vh_douser', 'Douser', 'tank', { style: 'douser', c: 0xe8323c, a: 0xf6f3ea }, { top: 10, acc: 3.0, turn: 1.3, mass: 7, hull: 8, turret: 2.4 }, ['douser']],
  ['vh_shovelnose', 'Shovelnose', 'tank', { style: 'dozer', c: 0xffc21a, a: 0x30343c }, { top: 8, acc: 3.0, turn: 1.2, mass: 9, hull: 12 }, ['dozer']],
  ['vh_trundle_fort', 'Trundle Fort', 'tank', { style: 'fort', c: 0x8a7a6a, a: 0x2f7bff }, { top: 6, acc: 6.0, turn: 0.8, mass: 10, hull: 16 }, ['fort'], { body: { radius: 2.0, height: 2.6 }, camScale: 1.4 }],
  // ---------------------------------------------------------------- 11 walker mech
  ['vh_tall_order', 'Tall Order', 'mech', { style: 'tall', c: 0x2f7bff, a: 0xffd23f }, { top: 8, acc: 1.4, turn: 2.2, mass: 8, hull: 10, step: 1.2, jets: 1.5 }, ['fist'], { was: ['volt_mech_tall_order'] }],
  ['vh_walker_loader', 'Walker Loader', 'mech', { style: 'loader', c: 0xffc21a, a: 0x30343c }, { top: 7, acc: 1.6, turn: 2.0, mass: 7, hull: 8, step: 1.0, jets: 0 }, ['forklift'], { was: ['star_walker_loader'] }],
  ['vh_unity_megabot', 'Unity Megabot', 'mech', { style: 'giant', c: 0xe8323c, a: 0xf6f3ea }, { top: 9, acc: 2.0, turn: 1.6, mass: 10, hull: 16, step: 2.0, jets: 2.5 }, ['giant'], { was: ['stomp_unity_megabot'], body: { radius: 1.6, height: 5.0, step: 2.0 }, camScale: 1.6, fordDepth: 4 }],
  ['vh_crab_walker', 'Crab Walker', 'mech', { style: 'crab', c: 0xff6a3a, a: 0xffd23f }, { top: 13, acc: 1.2, turn: 2.0, mass: 5, hull: 6, step: 0.8, jets: 0 }, ['sideways'], { was: ['tide_crab_walker'], fordDepth: 99 }],
  ['vh_strutbot', 'Strutbot', 'mech', { style: 'strut', c: 0xc8d0dc, a: 0xe8323c }, { top: 16, acc: 1.0, turn: 2.6, mass: 3, hull: 4, step: 1.0, jets: 0.5 }, ['sprinter']],
  ['vh_skitter_rig', 'Skitter Rig', 'mech', { style: 'spider', c: 0x30343c, a: 0x7dff9a }, { top: 10, acc: 1.2, turn: 2.6, mass: 4, hull: 5, step: 1.4, jets: 0 }, ['spider'], { body: { slope: 70 } }],
  // ---------------------------------------------------------------- 12 rail cart
  ['vh_minecart', 'Minecart', 'rail', { style: 'mine', c: 0x8a5a2a, a: 0x30343c }, { top: 22, acc: 3, mass: 5, hull: 6, safe: 30 }, ['ram'], { railShape: 'hill' }],
  ['vh_handcar', 'Handcar', 'rail', { style: 'handcar', c: 0x6b3f22, a: 0xe8323c }, { top: 12, acc: 4, mass: 3, hull: 4, safe: 24 }, ['pump']],
  ['vh_rocket_cart', 'Rocket Cart', 'rail', { style: 'rocket', c: 0xe8323c, a: 0xffd23f }, { top: 45, acc: 1, mass: 4, hull: 4, safe: 60 }, ['rocket'], { was: ['rocket_cart'], railShape: 'straight' }],
  ['vh_loop_coaster', 'Loop Coaster', 'rail', { style: 'coaster', c: 0xff4fa3, a: 0x7fd4ff }, { top: 30, acc: 3, mass: 4, hull: 6, safe: 80 }, ['coaster'], { was: ['carni_coaster_cart'], railShape: 'wiggle' }],
  ['vh_spark_trolley', 'Spark Trolley', 'rail', { style: 'trolley', c: 0x29d3c8, a: 0xffd23f }, { top: 18, acc: 2.5, mass: 2, hull: 3, safe: 28 }, ['hang'], { riderPose: 'hang' }],
  ['vh_tiny_tender', 'Tiny Tender', 'rail', { style: 'loco', c: 0x2fbf4a, a: 0xffd23f }, { top: 16, acc: 6, mass: 10, hull: 14, safe: 22 }, ['loco'], { body: { radius: 1.2, height: 2.4 } }],
  // ---------------------------------------------------------------- 13 sled / board
  ['vh_toboggan', 'Toboggan', 'sled', { style: 'toboggan', c: 0xc89a5a, a: 0xe8323c }, { top: 26, acc: 3, turn: 1.2, mass: 3, hull: 3 }, ['crew'], { was: ['frost_toboggan', 'crumb_butter_sled'], glide: ['snow', 'ice', 'grass'] }],
  ['vh_bobsled', 'Bobsled', 'sled', { style: 'bob', c: 0xe8323c, a: 0xf6f3ea }, { top: 36, acc: 3, turn: 0.9, mass: 6, hull: 4 }, ['banked'], { was: ['champ_bobsled'], glide: ['ice', 'snow'] }],
  ['vh_powder_plank', 'Powder Plank', 'sled', { style: 'board', c: 0x2f7bff, a: 0xff4fa3 }, { top: 24, acc: 3, turn: 2.2, mass: 1, hull: 2 }, ['carve'], { glide: ['snow', 'sand'], riderPose: 'stand' }],
  ['vh_kerb_hopper', 'Kerb Hopper', 'sled', { style: 'skate', c: 0x30343c, a: 0xffd23f }, { top: 15, acc: 2.5, turn: 2.6, mass: 1, hull: 2 }, ['skate'], { glide: ['road', 'wood', 'metal'], riderPose: 'stand' }],
  ['vh_wave_dancer', 'Wave Dancer', 'sled', { style: 'surf', c: 0x7fd4ff, a: 0xffc21a }, { top: 20, acc: 2.5, turn: 2.4, mass: 1, hull: 2 }, ['surf'], { was: ['tide_wave_dancer', 'tide_wave_rider'], glide: ['water', 'sand'], water: 'float', riderPose: 'stand' }],
  ['vh_husky_sled', 'Husky Sled', 'sled', { style: 'husky', c: 0x8a5a2a, a: 0x2f7bff }, { top: 19, acc: 2.5, turn: 1.5, mass: 4, hull: 4 }, ['huskies'], { was: ['frost_husky_sled'], glide: ['snow', 'ice', 'grass', 'road'], riderPose: 'stand' }],
  // ---------------------------------------------------------------- 14 airship / balloon
  ['vh_driftbloom', 'Driftbloom', 'airship', { style: 'balloon', c: 0xff8a2a, a: 0xffd23f }, { top: 8, acc: 6, turn: 0.6, mass: 4, hull: 5, climb: 3.5 }, ['sandbags'], { was: ['travel_driftbloom', 'carni_big_top_balloon', 'realm_wizard_balloon'] }],
  ['vh_soap_bubble', 'Soap Bubble', 'airship', { style: 'bubble', c: 0xbfe8ff, a: 0xff9ad8 }, { top: 5, acc: 3, turn: 1.0, mass: 1, hull: 1, climb: 2 }, ['bubble'], { was: ['crumb_soap_bubble'], riderPose: 'stand' }],
  ['vh_bumble_blimp', 'Bumble Blimp', 'airship', { style: 'blimp', c: 0xffc21a, a: 0x30343c }, { top: 12, acc: 5, turn: 0.9, mass: 7, hull: 8, climb: 2.5 }, ['engines'], { body: { radius: 1.4, height: 2 }, camScale: 1.4 }],
  ['vh_sky_galleon', 'Sky Galleon', 'airship', { style: 'galleon', c: 0x6b3f22, a: 0xf6f3ea }, { top: 10, acc: 8, turn: 0.6, mass: 10, hull: 20, climb: 2 }, ['galleon', 'engines'], { body: { radius: 2.2, height: 2.4 }, camScale: 1.8 }],
  ['vh_sun_barge', 'Sun Barge', 'airship', { style: 'barge', c: 0xd8b25a, a: 0x2f7bff }, { top: 9, acc: 6, turn: 0.7, mass: 8, hull: 10, climb: 2 }, ['solar', 'engines'], { was: ['dune_sun_barge'], body: { radius: 1.8, height: 1.6 }, camScale: 1.5 }],
  ['vh_bunch_chair', 'Bunch Chair', 'airship', { style: 'chair', c: 0x2fbf4a, a: 0xff4fa3 }, { top: 4, acc: 3, turn: 1.0, mass: 1, hull: 2, climb: 3 }, ['chair']],
  // ---------------------------------------------------------------- 15 rocket
  ['vh_rocket_pod', 'Rocket Pod', 'rocket', { style: 'pod', c: 0xf6f3ea, a: 0xe8323c }, { top: 40, turn: 1.0, mass: 4, hull: 6, thrust: 40, burn: 6 }, ['petals'], { was: ['travel_rocket_pod'] }],
  ['vh_fizz_pack', 'Fizz Pack', 'rocket', { style: 'jetpack', c: 0xc8d0dc, a: 0xff8a2a }, { top: 16, turn: 3.0, mass: 1, hull: 3, thrust: 22, burn: 3 }, ['jetpack'], { riderPose: 'stand' }],
  ['vh_pogo_lander', 'Pogo Lander', 'rocket', { style: 'lander', c: 0xffd23f, a: 0x30343c }, { top: 20, turn: 1.6, mass: 4, hull: 4, thrust: 14, burn: 20 }, ['lander']],
  ['vh_whizzbang', 'Whizzbang', 'rocket', { style: 'firework', c: 0xe8323c, a: 0xffd23f }, { top: 50, turn: 0.6, mass: 1, hull: 1, thrust: 60, burn: 2.5 }, ['firework'], { riderPose: 'hang' }],
  ['vh_rail_rocket_sled', 'Rail Rocket Sled', 'rocket', { style: 'sledge', c: 0xc8d0dc, a: 0x2f7bff }, { top: 60, turn: 0.3, mass: 5, hull: 5, thrust: 50, burn: 4 }, ['sledge'], { was: ['star_rocket_sled'] }],
  ['vh_star_hopper', 'Star Hopper', 'rocket', { style: 'hopper', c: 0x8a2be2, a: 0x7dff9a }, { top: 24, turn: 1.4, mass: 4, hull: 4, thrust: 30, burn: 5 }, ['hopper']],
];

export const VEHICLE_DEFS = ROWS.map(([id, label, cls, model, stats, traits, extra = {}]) => defineVehicle({ id, label, class: cls, model, stats, traits, ...extra })).filter(Boolean);
export const VEHICLE_COUNT = VEHICLE_DEFS.length;

// ---------------------------------------------------------------- projectiles (ctx.combat.fire(id)) and the drop-bay crate
export const VEHICLE_PROJECTILES = [
  defineProjectile({ id: 'vh_bolt', label: 'Wing Bolt', speed: 46, radius: 0.12, life: 1.4, hit: { kind: 'shot', damage: 1 }, color: 0x7fd4ff, trail: 'spark' }),
  defineProjectile({ id: 'vh_shell', label: 'Tank Shell', speed: 30, gravity: 10, radius: 0.22, life: 3, hit: { kind: 'explosion', damage: 3, knock: 8 }, splash: 2.2, color: 0x30343c, trail: 'smoke' }),
  defineProjectile({ id: 'vh_mortar', label: 'Mortar Lob', speed: 20, gravity: 18, radius: 0.28, life: 5, hit: { kind: 'explosion', damage: 3, knock: 8 }, splash: 3, color: 0x6a7a4a, trail: 'smoke' }),
  defineProjectile({ id: 'vh_missile', label: 'Seeker Missile', speed: 30, radius: 0.16, life: 3, homing: 4, hit: { kind: 'explosion', damage: 3, knock: 6 }, splash: 2, color: 0xff8a2a, trail: 'smoke' }),
  defineProjectile({ id: 'vh_pea', label: 'Pea Shot', speed: 34, gravity: 4, radius: 0.1, life: 1, hit: { kind: 'shot', damage: 1, knock: 2 }, color: 0x7dff9a }),
  defineProjectile({ id: 'vh_water', label: 'Water Jet', speed: 22, gravity: 12, radius: 0.2, life: 0.8, pierce: 2, hit: { kind: 'ice', damage: 0, knock: 7, element: 'water' }, color: 0x7fd4ff, hitsProps: true }),
  defineProjectile({ id: 'vh_cannonball', label: 'Broadside Ball', speed: 24, gravity: 10, radius: 0.26, life: 4, hit: { kind: 'blunt', damage: 3, knock: 6 }, splash: 1.8, color: 0x3b4450, trail: 'smoke' }),
  defineProjectile({ id: 'vh_fist', label: 'Rocket Fist', speed: 26, radius: 0.45, life: 0.7, pierce: 3, hit: { kind: 'pound', damage: 3, knock: 10 }, color: 0x2f7bff, hitsProps: true, trail: 'fire' }),
].filter(Boolean);
export const SUPPLY_CRATE = defineProp({ id: 'vh_supply_crate', label: 'Supply Crate', shape: 'box', radius: 0.45, height: 0.9, mass: 3, bounce: 0.1, roll: false, color: 0xd8b25a, category: 'items', tags: ['crate', 'supply', 'vehicle'], description: 'A parachute crate (dropped by the Crate Goose). Kick it, carry it, stack it',
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.roundedBox(0.9, 0.9, 0.9, 0.04, 0xd8b25a)); // plank crate, cross braces, packed chute and straps on top
    for (const z of [-0.455, 0.455]) for (const ry of [0.785, -0.785]) { const b = kit.mesh(new kit.THREE.BoxGeometry(0.08, 1.1, 0.03), 0xa8782e); b.rotation.z = ry; b.position.set(0, 0.45, z); g.add(b); }
    for (const y of [0.02, 0.84]) g.add(kit.at(kit.box(0.94, 0.06, 0.94, 0xa8782e), 0, y, 0));
    const chute = kit.blob(0.3, 0xe85a3a, undefined, 1.2, 0.45, 1.2); chute.position.y = 0.9; g.add(chute); for (const x of [-0.18, 0.18]) g.add(kit.at(kit.box(0.06, 0.04, 0.95, 0x5a5048), x, 0.9, 0)); return g; } });
