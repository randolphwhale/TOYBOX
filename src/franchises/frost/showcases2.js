// frost Wave 4 showcases (built lazily):
//   icicleAlley()   "Icicle Alley Slalom": a TIGHT linear course run by the twelve clockwork foes (skier lanes under an icicle row,
//                   marmot bounce to a ledge, lantern-bat gaps, penguin ride past the breather, roller + aurora ribbon field, plough
//                   yak + catapult elk lane, a tracker yetling chase up the last stairs). Two sauna checkpoints.
//   fiddlersValley() "Fiddler's Valley": an OPEN, ability-gated exploration map on the quest kit. Hub with a save sauna and map
//                   lectern; south trail -> Crampon Charm; climb the Rime Wall north -> Sleighbell Key (+ a snowdrift secret with a
//                   heart mug); back through the hub to the Sleighbell Door east -> Hand Warmer + Northstar Compass; back to the hub
//                   to light the hearth that thaws the west Frozen Seal -> the Aurora Seal -> the Cornice King and the goal star.
const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // snow floor whose TOP is at y = top (snowfield is 10 x 1 x 10, origin at its base)
  const floor = (x, z, w, d, top = 1, h = 1) => add('frost_snowfield', [x, top - h, z], { scale: [r3(w / 10), h, r3(d / 10)] });
  // snow block (2 x 2 x 2, origin at base) stretched to w x h x d
  const block = (x, y, z, w, h, d, type = 'frost_snow_block') => add(type, [x, y, z], { scale: [r3(w / 2), r3(h / 2), r3(d / 2)] });
  return { P, add, floor, block };
}

// ================================================================== Icicle Alley Slalom (course runs toward +Z)
export function icicleAlley() {
  const { P, add, floor, block } = builder('ia');
  // 1. start + skier lanes under an icicle row (z 0..24)
  floor(0, 10, 14, 26);
  add('start', [0, 1, 0]);
  add('signpost', [-3, 1, 1.5], { props: { text: 'Icicle Alley! Every foe here runs like clockwork: watch one cycle, then go.' } });
  add('frost_slalom_skier', [-3, 1, 22], { yaw: 180, props: { length: 18, amplitude: 2, wavelength: 6, speed: 4 } });
  add('frost_slalom_skier', [3, 1, 22], { yaw: 180, props: { length: 18, amplitude: 2, wavelength: 6, speed: 4, phase: 0.5 } });
  add('frost_ice_arch', [0, 1, 14]);
  add('frost_icicle_row', [0, 5.2, 14], { props: { count: 6, spacing: 1.6, pattern: '024135', period: 3 } });
  add('frost_snowflake', [0, 2, 8]); add('frost_snowflake', [0, 2, 19]);
  // 2. marmot bounce up a 3.5 m ledge (z 24..34)
  floor(0, 29, 14, 10);
  block(0, 1, 36, 14, 3.5, 4);
  add('frost_geyser_marmot', [-2, 1, 26], { props: { holes: 3, spacing: 2.4, order: '012', period: 3 } });
  add('signpost', [4, 1, 26], { props: { text: 'Bounce on a marmot as it pops up to reach the ledge.' } });
  // 3. lantern-bat gaps (top y = 4.5, z 38..56)
  floor(0, 42, 6, 6, 4.5, 3.5);
  floor(0, 50, 4, 4, 4.5, 3.5);
  floor(0, 58, 6, 6, 4.5, 3.5);
  add('frost_lantern_bat', [0, 8.5, 46], { yaw: 90, props: { chain: 3.5, arc: 55, period: 3 } });
  add('frost_lantern_bat', [0, 8.5, 54], { yaw: 90, props: { chain: 3.5, arc: 55, period: 3, phase: 0.5 } });
  add('frost_aurora_shard', [0, 6, 50]);
  add('frost_sauna_hut', [0, 4.5, 59.5], { yaw: 180 });
  // 4. penguin ride across the breather's ice (z 61..80): the breather sweeps the open floor, the penguin carries you past
  floor(0, 70.5, 14, 19, 4.5, 3.5);
  add('frost_graded_ice', [-3, 4.5, 70.5], { scale: [1, 1, 5], props: { grade: 'blue' } });
  add('frost_curling_penguin', [-3, 4.6, 63], { yaw: 0, props: { range: 14, speed: 4, pause: 1 } });
  add('frost_frost_breather', [5, 4.5, 70], { yaw: -90, props: { range: 10, spread: 30, breath: 1.6, rest: 1.8 } });
  // 5. roller field + aurora ribbon gate (z 80..100)
  floor(0, 90, 16, 20, 4.5, 3.5);
  add('frost_snow_roller', [-5, 4.5, 84], { props: { speed: 4, startSize: 0.5, maxSize: 1.4 } });
  add('frost_aurora_ribbon', [0, 5.5, 96], { yaw: 90, props: { speed: 3, cycle: 4, green: 0.5 } });
  add('frost_flurry_devil', [5, 4.5, 92], { props: { flakes: 6, radius: 1.4, height: 3 } });
  add('frost_sauna_hut', [5, 4.5, 99], { yaw: 180 });
  // 6. plough-yak lane + catapult elk (z 100..124)
  floor(0, 112, 10, 24, 4.5, 3.5);
  add('frost_plough_yak', [0, 4.5, 108], { yaw: 0, props: { range: 12, speed: 1.6, pause: 1 } });
  add('frost_catapult_elk', [6, 4.5, 116], { yaw: -90, props: { marks: 3, distance: 6, spacing: 2.5 } });
  add('frost_ski_fence', [-4.5, 4.5, 112], { yaw: 0 });
  // 7. tracker yetling chase up the stairs to the star (z 124..140)
  add('frost_tracker_yetling', [0, 4.5, 122], { yaw: 0, props: { delay: 2, wake: 6 } });
  add('frost_snow_stairs', [0, 4.5, 126], { scale: [2, 1.5, 1] });
  floor(0, 134, 10, 12, 7.5, 6.5);
  add('goal_star', [0, 8.5, 136]);
  add('frost_aurora_arch', [0, 7.5, 138]);
  for (const [x, z] of [[-9, 6], [9, 14], [-9, 30], [9, 64], [-10, 88], [10, 112]]) add('frost_pine_tree', [x, z > 36 ? 4.5 : 1, z]);
  return {
    version: 1, name: 'Frostfiddle Peaks: Icicle Alley Slalom', franchise: 'frost',
    settings: { sky: 'day', killY: -8, timeLimit: 0, gravity: 1, bpm: 120, weather: { snow: 0.2 }, objectives: [{ type: 'reach_goal', label: 'Run Icicle Alley and grab the star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Fiddler's Valley (quest kit)
export function fiddlersValley() {
  const { P, add, floor, block } = builder('fv');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  // ---- HUB (x -16..16, z -16..16, top 1)
  floor(0, 0, 32, 32);
  add('start', [0, 1, 4], { yaw: 0 });
  add('npc_frost_fiddler', [-3, 1, 6], { yaw: 140, props: { lines: 'Fiddler\'s Valley! Every door here wants something: a charm, a key, or heat.|The Crampon Charm lies down the south trail. With it, the blue Rime Wall up north is a ladder.|The Sleighbell door east needs its key, and the west seal only melts with heat.' } });
  add('frost_sauna_hut', [8, 1, 8], { yaw: -90 });
  add('mv_save_station', [5, 1, 4], { props: { name: 'Hub Sauna' } });
  add('mv_map_station', [-6, 1, 0], { props: { area: 'all' } });
  add('frost_campfire', [0, 1, 0]);
  add('frost_hearth_ring', [-12, 1, 0], { props: { radius: 5.5 } });
  add('signpost', [-10, 1, 3], { props: { text: 'West Grotto: sealed by glacier ice. Light the hearth (a Hand Warmer will do).' } });
  room(0, 1, 0, 32, 10, 32, 'Fiddler\'s Hub', 'Valley');
  // hub walls: north cliff (Rime Wall), east wall (Sleighbell door), west wall (Frozen Seal)
  block(0, 1, -18, 36, 8, 4);
  add('frost_rime_wall', [0, 1, -15.7], { props: { width: 4, height: 8 } });
  block(18, 1, -7.75, 4, 6, 18.5); block(18, 1, 10.75, 4, 6, 12.5); add('mv_frost_rime_door', [18, 1, 3], { yaw: 90 });
  block(-18, 1, -8, 4, 6, 18); block(-18, 1, 11, 4, 6, 12); add('frost_frozen_seal', [-18, 1, 3], { yaw: 90, props: { width: 3, height: 3.5 } });
  // ---- SOUTH TRAIL (open): clockwork hazards -> Crampon Charm shrine
  floor(0, 30, 10, 28);
  add('frost_geyser_marmot', [-2, 1, 22], { props: { holes: 3, spacing: 2, order: '021', period: 2.4 } });
  add('frost_frost_breather', [4, 1, 32], { yaw: -90, props: { range: 7, breath: 1.4, rest: 2 } });
  add('frost_slalom_skier', [-3, 1, 40], { yaw: 180, props: { length: 14, amplitude: 1.5, speed: 3.5 } });
  floor(0, 52, 16, 16);
  add('mv_frost_crampon_shrine', [0, 1, 54]);
  add('frost_aurora_crystals', [-5, 1, 56]); add('frost_aurora_crystals', [5, 1, 56]);
  add('frost_snowflake', [0, 2, 26]); add('frost_snowflake', [0, 2, 36]); add('frost_snowflake', [0, 2, 46]);
  room(0, 1, 38, 16, 10, 44, 'South Trail', 'Valley');
  // ---- NORTH RIDGE (top 9): Sleighbell Key, snowdrift secret, lantern bat + yetling
  floor(0, -30, 24, 20, 9, 8);
  add('mv_frost_sleighbell_key', [6, 9, -34]);
  add('frost_lantern_bat', [0, 13, -28], { yaw: 90, props: { chain: 3, arc: 50, period: 3.2 } });
  add('frost_tracker_yetling', [-6, 9, -36], { props: { delay: 2.2, wake: 8 } });
  add('frost_laden_pine', [-9, 9, -24]);
  block(-10.25, 9, -40, 5.5, 4, 2); block(3.75, 9, -40, 16.5, 4, 2);
  add('mv_frost_snowdrift', [-6, 9, -40.3]);
  floor(-6, -44, 6, 6, 9, 8); add('mv_frost_cocoa_vessel', [-6, 9, -44]);
  add('frost_summit_cairn', [9, 9, -38]);
  room(0, 9, -30, 24, 10, 20, 'North Ridge', 'Ridge');
  room(-6, 9, -44, 6, 6, 6, 'Drift Hollow', 'Ridge', { needs: 'ability:crampons' });
  // ---- EAST HOLLOW (behind the Sleighbell door): Hand Warmer, Northstar Compass, curling penguin, icicle row
  floor(32, 3, 24, 24);
  add('frost_icicle_row', [28, 5.5, 3], { yaw: 90, props: { count: 4, spacing: 1.4, pattern: '0213', period: 2.6 } });
  add('frost_ice_arch', [28, 1, 3], { yaw: 90 });
  add('frost_hand_warmer', [34, 1, 10]);
  add('frost_graded_ice', [36, 1, -2], { scale: [2, 1, 2], props: { grade: 'black' } });
  add('mv_frost_compass', [40, 1, -6]);
  add('frost_wax_block', [40, 1, 10]);
  add('frost_snow_globe', [26, 1, -6]);
  add('frost_snowball_imp', [34, 1, -4]); add('frost_frostbite_fox', [38, 1, 6]);
  room(32, 1, 3, 24, 10, 24, 'East Hollow', 'Valley', { needs: 'item:sleighbell_key' });
  // ---- WEST GROTTO (behind the Frozen Seal): Aurora Seal -> Cornice King arena -> goal star
  floor(-30, 3, 20, 18);
  add('frost_ice_pillar', [-24, 1, -4]); add('frost_ice_pillar', [-24, 1, 10]);
  add('frost_flurry_devil', [-28, 1, 3], { props: { flakes: 5 } });
  block(-40, 1, -5.5, 4, 8, 13); block(-40, 1, 11.5, 4, 8, 13);
  add('mv_frost_aurora_seal', [-40, 1, 3], { yaw: 90 });
  floor(-58, 3, 32, 28);
  add('frost_cornice_king', [-60, 1, 3], { yaw: 90, props: { hp: 8 } });
  add('frost_hearth_ring', [-50, 1, -6], { props: { radius: 4, lit: true } });
  add('goal_star', [-70, 2, 3]);
  add('frost_aurora_arch', [-72, 1, 3], { yaw: 90 });
  room(-30, 1, 3, 20, 10, 18, 'West Grotto', 'Grotto');
  room(-58, 1, 3, 32, 12, 28, 'King\'s Hollow', 'Grotto', { needs: 'item:northstar_compass' });
  for (const [x, z] of [[-14, 14], [14, -14], [12, 14], [-14, -12]]) add('frost_pine_tree', [x, 1, z]);
  return {
    version: 1, name: 'Frostfiddle Peaks: Fiddler\'s Valley', franchise: 'frost',
    settings: { sky: 'dusk', killY: -10, timeLimit: 0, gravity: 1, weather: { snow: 0.25 }, objectives: [{ type: 'reach_goal', label: 'Open every door in the valley and take the star from the Cornice King' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { Valley: 'Fiddler\'s Valley', Ridge: 'North Ridge', Grotto: 'West Grotto' } } },
    parts: P,
  };
}
