import { LevelBuilder } from '../../_shared/build.js';

const stage = (name, sky = 'day', settings = {}) => new LevelBuilder(name, { killY: -14, sky, ...settings });
const sign = (b, x, z, text) => b.sign(text, [x, 1, z], { yaw: 180 });
function ground(b, x, z, w, d, y = 1, type = 'tide_beach_floor') {
  b.add(type, [x, y - 1, z], { scale: [w / 8, 1, d / 8] });
}
function dock(b, x, z, w, d, y = 1) {
  b.add('tide_dock_planks', [x, y - 1, z], { scale: [w / 4, 1, d / 4] });
}
function sea(b, z, w, d, amp = 0) {
  b.add('water_sea', [0, 0, 0], { props: { tideAmp: amp, tidePeriod: 22, surface: 'ripple', tint: '#189ca5' } });
  b.add('tide_seabed_floor', [0, -7, z], { scale: [w / 10, 1, d / 10] });
}
function buttons(b, n, ...locations) {
  locations.forEach(([name, x, y, z]) => b.add('tide_pearl', [x, y, z], { pid: 'w2-c' + n + '-button-' + name, props: { $kind: 'w2buttons' } }));
}
function circuit(b, x, z, length, r) {
  for (const [px, pz, yaw] of [[x, z + length / 2, 0], [x + 2 * r, z + length / 2, 180]])
    b.add('gulch_rail_straight', [px, 1, pz], { yaw, props: { length } });
  for (const [dx, dz, yaw] of [[0.5, length + r / 2, 0], [1.5, length + r / 2, 90], [1.5, -r / 2, 180], [0.5, -r / 2, 270]])
    b.add('gulch_rail_curve', [x + dx * r, 1, z + dz], { yaw, props: { radius: r, turn: 'left' } });
}
function quay() {
  const b = stage('Brasswater Quay', 'sunset');
  sea(b, 0, 100, 100);
  dock(b, 0, 0, 40, 38);
  b.start([0, 1, -9]);
  b.door('attic', [0, 1, -16], { entrance: 'from-w2-hub', label: 'Attic Landing' });
  for (const [id, x, z, yaw] of [['c1', 0, 14, 180], ['c2', -10, 14, 180], ['c3', -16, 5, 90], ['c4', 10, 14, 180], ['c5', 16, 5, 270], ['boss', -16, -8, 90], ['secret', 16, -8, 270]]) {
    b.door('w2-' + id, [x, 1, z], { yaw, color: id === 'boss' ? 0xe06943 : id === 'secret' ? 0xa17bcb : 0x319dce });
  }
  b.add('gulch_water_tower', [-7, 1, 1]);
  b.add('tide_mast_sail', [8, 1, -1]);
  for (const z of [-15, 0, 15]) for (const x of [-19, 19]) b.add('tide_pier_post', [x, 1, z]);
  dock(b, -24, 0, 8, 36);
  for (const z of [-12, -4, 4, 12]) b.add('gulch_rail_straight', [-24, 1, z]);
  b.add('gulch_minecart', [-24, 1, -13]);
  b.add('gulch_rail_bumper', [-24, 1, 16.5]);
  b.star('w2-hub-line', 'End of the line', [-24, 1.5, 13]);
  b.add('tide_suit_diver', [18, 1, 10]);
  b.add('tide_glow_anemone', [24, -6, 8]);
  b.star('w2-hub-pearl', 'Pearl diver', [24, -5, 10]);
  const cast = [
    ['tide_captain', 'Captain Rill', 5, 7, 'Last year the train was late. This year it learned to float.'],
    ['gulch_stationmaster', 'Bell', -11, 8, 'The safe car has a big S. Three good hits will do it.'],
    ['tide_diver', 'Coralie', 16, 12, 'Take my diving suit. There’s a star among the glowing anemones just off this pier.'],
    ['gulch_tinker', 'Rivet', -8, -6, 'Light the boiler first. Then the valve will turn.'],
    ['tide_shipwright', 'Keel', 9, -9, 'Stay close to the inside of the bends in Lagoon Lanes.'],
    ['gulch_prospector', 'Flint', -15, -14, 'We’re collecting fifteen buttons made of pearl. Three on every outing.'],
  ];
  for (const [role, who, x, z, say] of cast) {
    b.dialogue(role, { nodes: [{ id: 'hello', who, say }] });
    b.npc('npc_' + role, [x, 1, z], role, { yaw: 180 });
  }
  sign(b, 3, -5, 'Dot: Three local stars for a shot at the Baron. All fifteen pearl buttons open Mine Cart Fugue.');
  b.note('The rail is one cart wide. Set a bumper before the planks end.', [-24, 2, 16]);
  b.note('A luminous plant marks the dive from above. Put the suit where the player can see the landmark.', [18, 2, 10]);
  return b.level();
}

function flats() {
  const b = stage('Low Tide Flats');
  sea(b, 24, 88, 94, 1.1);
  ground(b, 0, 0, 26, 16, 1.5);
  b.start([0, 1.5, -3]);
  b.sign('Dot: At low tide, the sand turns into a bridge. At high tide, swim out to the wreck.', [3, 1.5, 2], { yaw: 180 });
  for (const s of [-1, 1]) b.add('tide_palm', [9 * s, 1.5, 3]);
  for (let i = 0; i < 7; i++) {
    const x = 3 * Math.sin(i), z = 11 + i * 5;
    ground(b, x, z, 9, 5, 0.25);
    b.add('coin', [x, 0.9, z]);
    if (i % 2) b.add('tide_urchin_roller', [x - 3, 0.25, z], { yaw: 90, props: { shape: 'line', length: 6, speed: 2 } });
  }
  b.add('tide_sunken_hull', [-15, -6, 21]);
  b.add('tide_suit_diver', [-7, 1.5, 5]);
  b.star('w2-c1-wreck', 'Off the bow', [-15, -4, 30]);
  b.add('tide_air_pocket', [-11, -3, 24]);
  ground(b, 14, 24, 12, 12, 1.5);
  b.add('gulch_gear_lift', [14, 1.5, 24]);
  b.star('w2-c1-lift', 'High and dry', [14, 6, 24]);
  b.add('tide_reef_ray', [7, 0.8, 16], { props: { shape: 'line', length: 18, speed: 2.5 } });
  ground(b, 0, 52, 24, 17, 1.5);
  b.add('tide_lighthouse', [-8, 1.5, 54]);
  b.add('gulch_barrel_stack', [5, 1.5, 51]);
  buttons(b, 1, ['palm', 10, 1.5, 6], ['shoal', 2, 0.25, 21], ['barrel', 5, 1.5, 54]);
  b.goal([0, 1.5, 55]);
  b.note('The tide crests above the sandbar while both ends stay dry. Keep the amplitude below the safe beach height.', [0, 2, 22]);
  b.note('The ray ferries explorers to a lift from a different toy set. Both offer a moving surface to aim for.', [7, 2, 19]);
  return b.level();
}

function local() {
  const b = stage('The 4:15 Local', 'sunset');
  ground(b, 10, 14, 56, 60, 1, 'gulch_shape_ground');
  circuit(b, 0, 0, 28, 10);
  b.start([-7, 1, -6]);
  sign(b, -4, -3, 'Dot: Board from the platform. Hit the strongbox three times for a star. Or cross at the signals and climb the freight stack.');
  b.add('gulch_station_platform', [-3.6, 1, 10], { yaw: 90 });
  b.add('gulch_block_signal', [-2, 1, 21], { props: { channel: 'S', cycle: 18, red: 0.3 } });
  b.add('gulch_steam_train', [0, 1, 23], { props: { cars: 'TBSFP', speed: 5, wait: 3, stop: 'S', crew: 'gulch_clank_deputy,-,-,gulch_lasso_lad,-', heist: 'H' } });
  b.star('w2-c2-safe', 'Safe deposit', [-7, 1, 24], { hidden: true, group: 'loot' });
  b.rule({ on: 'channelOn', channel: 'H' }, [{ do: 'appear', group: 'loot' }, { do: 'toast', text: 'Look beside the station signal!' }], { once: true, name: 'Crack the strongbox' });
  b.star('w2-c2-roof', 'Carriage roof', [20, 5, 11]);
  for (const z of [3, 22]) b.add('gulch_crossbuck', [17, 1, z]);
  b.add('gulch_cw_gyro_buzzard', [10, 1, 15], { props: { radius: 6, height: 4, lap: 7 } });
  b.add('gulch_water_crane', [25, 1, 9], { yaw: -90 });
  for (const [i, x] of [24, 28, 32].entries()) dock(b, x, 23, 4, 6, 2 + i);
  buttons(b, 2, ['station', -7, 1, 12], ['yard', 10, 1, 15], ['crane', 28, 1, 9]);
  b.goal([32, 4, 23]);
  b.note('Two parallel straights and four quarter turns make a closed rail. Each end meets the next at the same height.', [0, 2, 28]);
  b.note('The strongbox car sends H on its third hit. The reward appears away from the moving train.', [-7, 2, 24]);
  return b.level();
}

function boiler() {
  const b = stage('Boiler Bay');
  dock(b, 0, 3, 24, 18);
  b.start([0, 1, -3]);
  sign(b, 3, 1, 'Dot: Light the boiler and turn the valve. Watch the upper dock when the water rises.');
  b.add('gulch_boiler', [-8, 1, 4], { props: { channel: 'A' } });
  b.add('gulch_valve_wheel', [-5, 1, 4], { props: { input: 'A', channel: 'B' } });
  b.add('gulch_steam_whistle', [-10, 1, 8], { props: { channel: 'B' } });
  b.add('water', [0, -5, 30], { scale: [6, 5, 9], group: 'basin' });
  ground(b, 0, 30, 24, 36, -5);
  b.add('tide_sailing_ship', [-6, 0, 18], { props: { shape: 'line', length: 24, speed: 3, pause: 2, colour: 'teal' } });
  b.rule({ on: 'channelOn', channel: 'B' }, { do: 'waterLevel', group: 'basin', value: 3, seconds: 4 }, { once: true, name: 'Pressurise the basin' });
  dock(b, -7, 52, 10, 8, 5);
  b.star('w2-c3-dock', 'High water mark', [-7, 5, 52]);
  b.star('w2-c3-drain', 'The drain', [0, -5, 30]);
  b.add('tide_glow_anemone', [2, -5, 30]);
  for (let i = 0; i < 6; i++) {
    const z = 15 + 6 * i;
    dock(b, 6, z, 5, 4);
    b.add('coin', [6, 1.6, z]);
    if (i % 2) b.add('gulch_steam_geyser', [8, 1, z]);
  }
  dock(b, 6, 55, 14, 14);
  buttons(b, 3, ['boiler', -10, 1, 4], ['pipe', 4, 1, 27], ['wharf', -9, 5, 51]);
  b.goal([6, 1, 58]);
  b.note('Channel A feeds the valve. Channel B raises the basin three metres and sounds the whistle.', [-5, 2, 4]);
  b.note('Float keeps the ferry on the changing water surface. The steam lane stays open on a dry run.', [-6, 2, 18]);
  return b.level();
}

function lagoon() {
  const b = stage('Lagoon Lanes');
  sea(b, 0, 170, 140);
  // A bean-shaped circuit with an inward kink after the lighthouse.
  const gates = [[0, -40], [37, -34], [55, -10], [50, 20], [25, 37], [0, 28], [-26, 38], [-52, 26], [-56, -6], [-37, -32]];
  gates.forEach(([x, z], i) => {
    const prev = gates[(i + gates.length - 1) % gates.length], next = gates[(i + 1) % gates.length];
    const theta = Math.atan2(next[0] - prev[0], next[1] - prev[1]);
    if (i) b.add('race_ring', [x, 0, z], { yaw: theta * 180 / Math.PI, scale: [2.5, 2.5, 2.5], props: { index: i } });
    b.add('tide_buoy', [x + 11 * Math.cos(theta), 0, z - 11 * Math.sin(theta)]);
  });
  b.add('circuit_start_gate', [0, 0, -40], { yaw: 90, props: { surface: 'water', laps: 3, width: 14, winPlace: 3, autoStart: true } });
  const fleet = [['Binnacle', '#d34c5f', 4], ['Sparks', '#ffb022', 3], ['Flo', '#428dda', 2], ['Oyster', '#bf6df2', 2], ['Brisket', '#56cc97', 1]];
  fleet.forEach(([name, color, skill], i) => {
    const lane = [-0.8, 0.8, -0.6, 0.6, 0][i];
    b.add('tide_regatta_rival', [i < 2 ? -4 : -11, 0, -40 + 6 * lane], { yaw: 90, props: { name, color, skill, lane, pace: 0.85 } });
  });
  b.add('tide_vh_regatta_cutter', [-4, 0, -40], { yaw: 90, props: { startOccupied: true } });
  b.start([-4, 0.6, -40], { yaw: 90 });
  ground(b, 0, 0, 38, 22);
  b.add('tide_lighthouse', [12, 1, 0]);
  b.add('gulch_windmill', [-9, 1, -3]);
  b.add('tide_sailing_ship', [-15, 0, 16], { yaw: 90, props: { shape: 'line', length: 28, speed: 2.5 } });
  b.star('w2-c4-kink', 'Cut the corner', [0, 0.4, 25]);
  b.star('w2-c4-wide', 'Outside line', [-58, 0.4, -6]);
  buttons(b, 4, ['east', 55, 0.5, -10], ['north', 25, 0.5, 37], ['west', -52, 0.5, 26]);
  b.note('The ring faces along the chord between the previous and next gates. The buoys sit outside that line.', [50, 1, 20]);
  b.note('The five boats share the same course. Separate the lanes where two skippers start side by side.', [-4, 2, -40]);
  return b.level();
}

function reach() {
  const b = stage("Kraken’s Reach", 'night', { startGear: ['tide_cutlass'] });
  b.setExt('player', { air: 25 });
  sea(b, 30, 72, 110);
  dock(b, 0, 0, 18, 14);
  b.start([0, 1, -4]);
  sign(b, 3, 0, 'Dot: Dive by the lights, or cross on top of the reef. Stomp Brine Bess when she stops to catch her breath.');
  b.add('tide_suit_diver', [-4, 1, 4]);
  for (const z of [12, 22, 32, 42]) {
    b.add('tide_glow_anemone', [-6, -6, z]);
    b.add('tide_air_pocket', [-7, -3, z + 3]);
  }
  b.add('tide_sunken_hull', [-13, -6, 25]);
  b.star('w2-c5-trench', 'Salvage rights', [-9, -5, 28]);
  b.add('water_blob', [7, 0, 24]);
  b.star('w2-c5-blob', 'Sea in the sky', [7, 3, 24]);
  for (let i = 0; i < 7; i++) {
    const z = 10 + i * 5.5, x = i % 2 ? 1 : 0;
    ground(b, x, z, 5, 4, 0.65);
    b.add('coin', [x, 1.2, z]);
  }
  b.add('tide_bobber_mine', [3.5, 1, 17], { props: { range: 2, period: 3 } });
  dock(b, 0, 58, 28, 30);
  b.checkpoint([0, 1, 45]);
  b.add('tide_brine_bess', [0, 1, 58], { yaw: 180, group: 'crew', props: { hp: 5, loot: 'none' } });
  b.add('goal_star', [0, 1, 68], { hidden: true, group: 'crown' });
  b.rule({ on: 'defeatedAll', group: 'crew' }, { do: 'appear', group: 'crown' }, { name: 'Reclaim the ship' });
  for (const x of [-11, 11]) {
    b.add('tide_mast_sail', [x, 1, 60]);
    b.add('heart', [x, 1, 54]);
  }
  buttons(b, 5, ['air', -7, -3, 15], ['reef', 1, 0.65, 32], ['mast', 11, 1, 63]);
  b.note('Give the deep route a line of luminous plants and enough air pockets to encourage exploration.', [-6, -4, 12]);
  b.note('Both routes meet at the checkpoint. Keep the boss reward on a deck so it cannot fall into the sea.', [0, 2, 45]);
  return b.level();
}

function baron() {
  const b = stage('Iron Baron and the Loco-Fort', 'sunset', { startGear: ['tide_cutlass'] });
  ground(b, 0, 0, 42, 54, 1, 'gulch_shape_ground');
  b.start([0, 1, -23]);
  sign(b, 3, -22, 'Dot: Strike the engine. When he charges, jump aside and let him hit the wall!');
  b.checkpoint([0, 1, -19]);
  for (const s of [-1, 1]) {
    b.add('block', [s * 18, 1, 0], { scale: [1, 4, 24], props: { color: '#8c5944' } });
    b.add('block', [0, 1, s * 25], { scale: [18, 4, 1], props: { color: '#8c5944' } });
    b.add('heart', [s * 13, 1, -9]);
    b.add('spring', [s * 6, 1, 3]);
    b.add('gulch_water_tower', [s * 12, 1, 17]);
  }
  b.add('gulch_overland_juggernaut', [0, 1, 5], { yaw: 180, group: 'fort', props: { name: 'Iron Baron and the Loco-Fort', hp: 10, size: 2, channel: 'K', dropStar: false } });
  b.add('goal_star', [0, 1, 18], { hidden: true, group: 'key' });
  b.rule({ on: 'channelOn', channel: 'K' }, { do: 'appear', group: 'key' }, { name: 'Derail the Baron' });
  b.note('The solid perimeter interrupts a locomotive charge and causes a stun. Test all four corners.', [18, 2, 0]);
  b.note('Two springboards help the player reach the boiler even when the boss stands still.', [6, 2, 3]);
  return b.level();
}

function fugue() {
  const b = stage('Mine Cart Fugue', 'night');
  ground(b, 0, 38, 8, 88, 1, 'gulch_shape_ground');
  b.start([0, 1, -4]);
  b.add('gulch_minecart', [0, 1, 1]);
  for (let i = 0; i < 10; i++) {
    const z = 4 + 8 * i;
    b.add('gulch_rail_straight', [0, 1, z]);
    b.add('coin', [0, 2, z]);
    if (i % 2) b.add('tide_anchor_drop', [0, 7, z], { props: { hang: 2, rest: 1.5, winch: 2, phase: (i % 4) / 4 } });
    else b.add('tide_pier_post', [3, 1, z]);
  }
  b.add('gulch_rail_bumper', [0, 1, 80]);
  b.star('w2-secret-rail', 'The high note', [0, 3, 50]);
  b.goal([0, 1, 78]);
  b.note('Every other rail gets an anchor. Alternating their phases turns the line into a rhythm challenge.', [0, 2, 12]);
  b.note('The cart can stop against the bumper before the floor ends. Test the run on foot as well.', [0, 2, 80]);
  return b.level();
}

export const world = {
  n: 2, id: 'w2', name: 'Salt and Brass', need: 8, hub: 'w2-hub', color: 0x209ab0,
  map: { style: 'island', nodes: { 'w2-hub': [0.5, 0.6], 'w2-c1': [0.5, 0.15], 'w2-c2': [0.27, 0.24], 'w2-c3': [0.12, 0.5], 'w2-c4': [0.73, 0.24], 'w2-c5': [0.88, 0.5], 'w2-boss': [0.13, 0.8], 'w2-secret': [0.87, 0.8] } },
  levels: { 'w2-hub': quay(), 'w2-c1': flats(), 'w2-c2': local(), 'w2-c3': boiler(), 'w2-c4': lagoon(), 'w2-c5': reach(), 'w2-boss': baron(), 'w2-secret': fugue() },
  missions: {
    'w2-c1': { blurb: 'Catch the low tide or swim for the wreck.' },
    'w2-c2': { blurb: 'Raid the safe car before the train leaves the station.' },
    'w2-c3': { blurb: 'Raise a steam-powered ferry to the high wharf.' },
    'w2-c4': { blurb: 'Three laps against five rival skippers. Finish in the top three.' },
    'w2-c5': { blurb: 'Search the deep before challenging the captain.' },
    'w2-boss': { blurb: 'Dodge the locomotive and strike the boiler.' },
    'w2-secret': { blurb: 'Play a rail-bound duet with the falling anchors.' },
  },
};
