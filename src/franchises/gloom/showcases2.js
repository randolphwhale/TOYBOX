// gloom Wave 4 showcases (built lazily by index.js):
//   candleDash()        "Candle Dash": a TIGHT linear course run by the ten clockwork foes. Dark Floors that exist only where the
//                       Candle Procession walks, the Falling Chandelier's light circle, a Rocking Chair launch, Grave Grabbers,
//                       a Waltzing Pair, a Cobweb Shuttle bridge, a Portrait Hopper hall, then a Gazer / Owl / Warden gauntlet.
//   gloomwickManor()    "Gloomwick Manor and Grounds": an OPEN, ability-gated exploration map AND the RPG town: six townsfolk with
//                       dialogue trees, the six-quest chain "The Thirteenth Hour" (snuffers in the graveyard, the dark crypt
//                       cellar, the raven perch, the gallery Wardens, the Wick Seal, The Grandfather). Gates: Rotten Floorboards
//                       (Anvil Drop), Crypt Door (Crypt Key), Raven Door (Raven Sight), Wick Seal (Lamplighter Coat), Sheeted Door
//                       (Ghost Sheet), Attic Hatch (Attic Key), Portrait Wall (secret).
//   moonbeamGallery()   "Moonbeam Gallery": the signature STEALTH + PUZZLE level in FIXED ROOMS (view kit preset 'rooms', mode kit
//                       'Sneak in': every watcher that spots you costs a life, 3 lives). Six rooms: light a candle to cross the Dark
//                       Floor; slip past a Gallery Gazer by snuffing the candles; cross a moonbeam bridge under a Lantern Warden and
//                       a Night Owl; steer the moonbeam with Moon Mirrors to the Moon Dial (puzzle kit room); outwit Statue Knights
//                       and a Snuffer; the moon balcony.
import { DIALOGUES, NPC_DIALOGUE, GLOOM_RPG } from './town.js';
import { pzRoom } from '../../packs/heads/puzzle.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // graveyard floor whose TOP is at y = top (universal shape 'ground' is 8 x 1 x 8, origin at its base)
  const floor = (x, z, w, d, top = 1, h = 1) => add('gloom_shape_ground', [x, top - h, z], { scale: [r3(w / 8), h, r3(d / 8)] });
  // manor floor (4 x 0.4 x 4) stretched to w x d, top at y = top
  const mfloor = (x, z, w, d, top = 1, style = 'boards') => add('gloom_manor_floor', [x, top - 0.4, z], { scale: [r3(w / 4), 1, r3(d / 4)], props: { style } });
  // manor wall runs: along X at z (front +Z), or along Z at x; height h
  const wallX = (x0, x1, z, y = 1, h = 4, yaw = 0) => { const L = Math.abs(x1 - x0); if (L > 0.2) add('gloom_manor_wall', [(x0 + x1) / 2, y, z], { yaw, scale: [r3(L / 4), r3(h / 4), 1] }); };
  const wallZ = (z0, z1, x, y = 1, h = 4, yaw = 90) => { const L = Math.abs(z1 - z0); if (L > 0.2) add('gloom_manor_wall', [x, y, (z0 + z1) / 2], { yaw, scale: [r3(L / 4), r3(h / 4), 1] }); };
  // block (2 x 1 x 2) stretched to w x h x d, base at y
  const block = (x, y, z, w, h, d, type = 'gloom_shape_block') => add(type, [x, y, z], { scale: [r3(w / 2), r3(h), r3(d / 2)] });
  const sign = (x, y, z, text, yaw = 0) => add('signpost', [x, y, z], { yaw, props: { text } });
  return { P, add, floor, mfloor, wallX, wallZ, block, sign };
}

// ================================================================== Candle Dash (course runs toward +Z)
export function candleDash() {
  const { P, add, floor, block, sign } = builder('gd');
  const tiles = (x0, x1, z0, z1, top = 1) => { for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) add('gloom_dark_floor', [x, top - 0.4, z]); };
  // 1. start; the Candle Procession lights a Dark Floor bridge over the pit (z -4..8 ground, pit 8..20)
  floor(0, 2, 12, 12);
  add('start', [0, 1, 0]);
  sign(-3.5, 1, 1.5, 'Candle Dash! Dark Floors are only there in candlelight. Walk right behind the procession.');
  tiles(-1, 1, 9, 19);
  add('gloom_cw_candle_procession', [0, 1, 7.5], { props: { shape: 'line', length: 13, count: 4, gap: 2.2, speed: 1.4, light: 2.6 } });
  add('gloom_candy_corn', [0, 1.6, 4]);
  // 2. the Falling Chandelier: its light circle is the only floor (z 20..24 ground, tiles 24..30, ground 30..40)
  floor(0, 22, 12, 4);
  tiles(-2, 2, 25, 29);
  add('gloom_cw_falling_chandelier', [0, 1, 27], { props: { height: 6, radius: 2.8, hang: 3, rest: 1.4 } });
  sign(4, 1, 21.5, 'Stand in the chandelier light... but not when it shudders.');
  floor(0, 35, 12, 10);
  add('checkpoint', [3.5, 1, 32]);
  // 3. Rocking Chair launch up the 3.5 m ledge (stairs round the side for the careful) (ledge z 40..62, top 4.5)
  add('gloom_cw_rocking_chair', [0, 1, 35], { props: { rock: 2, power: 11 } });
  sign(-4, 1, 33, 'Hop on the rocking chair: it flings you forward at the top of each rock.');
  block(0, 1, 51, 12, 3.5, 22);
  add('gloom_shape_stairs', [-5, 1, 38.9], { scale: [1, 1.75, 1] });
  // 4. Grave Grabbers (a travelling wave of hands) and a Waltzing Pair (top 4.5)
  add('gloom_cw_grave_grabbers', [0, 4.5, 42], { props: { count: 5, spacing: 1.6, step: 0.45, up: 0.9, hold: 0.8 } });
  add('gloom_cw_waltzing_pair', [0, 4.5, 55], { props: { span: 3, length: 6, bars: 4 } });
  add('checkpoint', [4, 4.5, 60]);
  // 5. Cobweb Shuttle spins a bridge over the drop (pit z 62..70)
  add('gloom_cw_cobweb_shuttle', [0, 4.5, 62], { props: { length: 8, speed: 2.5, decay: 2.5 } });
  sign(-3.5, 4.5, 60.5, 'The spider spins your bridge. Follow close: the web frays behind you.');
  // 6. Portrait Hopper hall, then the watcher gauntlet: Gallery Gazer, Night Owl, Lantern Warden (z 70..96, top 4.5)
  floor(0, 83, 14, 26, 4.5, 3.5);
  block(-7.5, 4.5, 76, 1, 4, 12, 'gloom_shape_block');
  add('gloom_cw_portrait_hopper', [-6.8, 6, 76], { yaw: 90, props: { frames: 3, spacing: 4, order: '0121', dwell: 1.8 } });
  add('gloom_candle_stand', [-4, 4.5, 72], { props: { style: 'candelabra', radius: 4, startLit: false } });
  sign(3.5, 4.5, 71, 'Light the candelabra with {action}: a lit frame traps the portrait ghost.');
  add('gloom_cw_gallery_gazer', [0, 4.5, 95.5], { yaw: 180, props: { range: 12, fov: 50, sweep: 60, period: 4 } });
  add('gloom_candle_stand', [3, 4.5, 86], { props: { style: 'candle', radius: 3.5, startLit: true } });
  add('gloom_cw_night_owl', [5.5, 4.5, 82], { props: { order: 'NESW', range: 9, fov: 40 } });
  add('gloom_cw_lantern_warden', [-5, 4.5, 90], { yaw: 90, props: { shape: 'line', length: 10, speed: 1.6, pause: 1.5, range: 8, fov: 50, onSpot: 'hurt' } });
  add('gloom_moon_moths', [3, 4.5, 86], { props: { moths: 4, radius: 1.8 } });
  add('goal_star', [0, 5.5, 93]);
  for (const [x, z, t] of [[-7, 2, 'gloom_dead_tree'], [7, 14, 'gloom_gravestone'], [-8, 26, 'gloom_willow'], [8, 34, 'gloom_grave_cross'], [7, 74, 'gloom_armour_stand'], [-6, 94, 'gloom_armour_stand']]) add(t, [x, z > 40 ? 4.5 : 1, z]);
  add('gloom_big_moon', [30, 30, 60]);
  return {
    version: 1, name: 'Gloomwick Hollow: Candle Dash', franchise: 'gloom',
    settings: { sky: 'night', killY: -12, timeLimit: 0, gravity: 1, musicTrack: 'gloom', objectives: [{ type: 'reach_goal', label: 'Dash through the candlelit course to the star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Gloomwick Manor and Grounds (exploration + RPG town)
export function gloomwickManor() {
  const { P, add, floor, mfloor, wallX, wallZ, block, sign } = builder('gm');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  const npc = (type, pos, yaw, name, wander = 1, pid) => add(type, pos, { yaw, pid, props: { name, dialogue: NPC_DIALOGUE[type], wander } });
  const marker = (name, label, pos, color = '#b79cff') => add('rpg_map_marker', pos, { props: { name, label, color } });
  // ---- THE HOLLOW (town square: x -24..24, z -24..24, top 1)
  floor(0, 0, 48, 48);
  add('start', [0, 1, 18], { yaw: 180 });
  add('rpg_signpost', [3, 1, 15], { pid: 'wp_town', yaw: 180, props: { name: 'Gloomwick Hollow' } });
  sign(-3, 1, 15, 'Gloomwick Hollow. Folk with a gold ! have work. Open the journal for quests, bag and map.', 180);
  add('rpg_quest_giver', [-3, 1, -18], { yaw: 0, pid: 'g_mope', props: { name: 'Mr. Mope', look: 'noble', style: 'gloom', quest: GLOOM_RPG.quests.map((q) => q.id).join(', '), lines: 'The clock... has stopped.' } });
  npc('npc_gloom_mope', [3, 1, -20], 0, 'Mr. Mope', 0);
  npc('npc_gloom_hazel', [-16, 1, 12], 90, 'Witch Hazel', 0);
  npc('npc_gloom_cat', [6, 1, 4], 0, 'The Cat', 2, 'cat');
  add('gloom_witch_hut', [-19, 1, 18], { yaw: 90 });
  add('gloom_cauldron', [-14, 1, 16]);
  add('vendor_stall', [-12, 1, 6], { yaw: 90, props: { title: 'Witch Hazel\'s Potions & Candy Corn', stock: 'rpg:heart_tonic:8, rpg:grand_tonic:30' } });
  add('mv_save_station', [10, 1, 12], { props: { name: 'Lamp-post Bench' } }); add('rpg_rest_spot', [12, 1, 14], { props: { name: 'Lamp-post Bench' } });
  add('mv_map_station', [-2, 1, 2], { props: { area: 'all' } });
  add('rpg_stat_shrine', [0, 1, 8], { pid: 'sh_gloom', props: { mode: 'point', stat: 'nerve' } });
  for (const [x, z] of [[-8, 20], [8, 20], [-8, -8], [8, -8]]) add('gloom_candle_stand', [x, 1, z], { props: { style: 'wall_lamp', radius: 4, startLit: true } });
  for (const [x, z] of [[-22, -22], [22, 22], [20, -20]]) add('gloom_dead_tree', [x, 1, z]);
  add('gloom_hedge_wall', [-12, 1, -22]); add('gloom_hedge_wall', [12, 1, -22]);
  // ---- THE MANOR (north: x -20..20, z -60..-24). Hall, library (west), gallery (east, Raven Door), tower (north, Wick Seal)
  floor(0, -48, 44, 48);
  mfloor(0, -32, 40, 16, 1.02, 'checker'); mfloor(-12, -48, 16, 16, 1.02, 'boards'); mfloor(12, -48, 16, 16, 1.02, 'carpet');
  wallX(-20, -2, -24); wallX(2, 20, -24); // front with the open doorway
  wallZ(-24, -64, -20); wallZ(-24, -64, 20, 1, 4, -90);
  wallX(-20, -14, -40); wallX(-10, -4, -40); wallX(4, 10, -40); wallX(14, 20, -40); // hall / wing divide
  wallZ(-40, -64, -4); wallZ(-40, -64, 4, 1, 4, -90);
  wallX(-20, -2, -64); wallX(2, 20, -64);
  add('gloom_candle_stand', [-8, 1, -30], { props: { style: 'candelabra', radius: 5, startLit: true } }); add('gloom_candle_stand', [8, 1, -30], { props: { style: 'candelabra', radius: 5, startLit: true } });
  add('gloom_grand_stair', [-16, 1, -34], { yaw: 90 }); add('gloom_rug', [0, 1.02, -30]); add('gloom_armour_stand', [-3, 1, -38]); add('gloom_armour_stand', [3, 1, -38]);
  add('gloom_house_clock', [17, 1, -27], { yaw: -90, props: { period: 10, channel: '' } });
  // the secret behind the crooked portrait (the Cat's tip): Ghost Sheet + heart locket
  add('mv_gloom_portrait_wall', [-12, 1, -24], { props: { width: 4, height: 4, depth: 0.6 } });
  floor(-12, -18, 8, 10); wallZ(-14, -22, -16); wallZ(-14, -22, -8, 1, 4, -90); wallX(-16, -8, -13);
  add('mv_gloom_ghost_sheet_shrine', [-13, 1, -19]); add('mv_gloom_heart_locket', [-10, 1, -16]);
  room(-12, 1, -18, 8, 6, 10, 'Secret Study', 'Manor');
  // library (west wing): Miss Quill, biting tomes, the Sheeted Door to a reading nook
  npc('npc_gloom_quill', [-12, 1, -46], 90, 'Miss Quill', 0);
  add('gloom_bookshelf_wall', [-19, 1, -48], { yaw: 90 }); add('gloom_bookshelf_wall', [-19, 1, -54], { yaw: 90 }); add('gloom_tome_biter', [-8, 1, -52]);
  add('gloom_candle_stand', [-14, 1, -42], { props: { style: 'candle', radius: 4, startLit: true } });
  add('mv_gloom_sheeted_door', [-12, 1, -64]);
  floor(-12, -70, 12, 12); wallZ(-64, -76, -18); wallZ(-64, -76, -6, 1, 4, -90); wallX(-18, -6, -76);
  add('rpg_loot_chest', [-12, 1, -72], { pid: 'ch_nook', props: { table: 'gloom_coffin', look: 'wooden', name: 'Reading nook' } });
  room(-12, 1, -48, 16, 8, 16, 'Library', 'Manor');
  // gallery (east wing) behind the Raven Door: Lantern Wardens + the Lamplighter Coat, the Attic Key
  add('mv_gloom_raven_door', [12, 1, -40]);
  add('gloom_cw_lantern_warden', [6, 1, -46], { yaw: 90, props: { shape: 'line', length: 10, speed: 1.4, pause: 1.6, range: 8, onSpot: 'hurt' } });
  add('gloom_cw_gallery_gazer', [12, 1, -63.5], { yaw: 0, props: { range: 10, sweep: 70, period: 5 } });
  add('gloom_portrait', [8, 2.4, -63.7]); add('gloom_portrait', [16, 2.4, -63.7], { props: { tint: 'teal' } });
  add('gloom_hiding_wardrobe', [18.5, 1, -50], { yaw: -90 });
  marker('lamplighter', 'Lamplighter Coat', [16, 1, -58], '#ffc24a'); add('mv_gloom_lamplighter_shrine', [16, 1, -58]);
  add('mv_gloom_attic_key', [7, 1, -58]);
  room(12, 1, -52, 16, 8, 24, 'Gallery', 'Manor', { needs: 'ability:gloom_raven_sight' });
  // the tower stair (north, Wick Seal) -> the clock tower: The Grandfather
  add('mv_gloom_wick_seal', [0, 1, -40]);
  marker('tower_stair', 'Tower Stair', [0, 1, -46], '#ffc24a');
  floor(0, -84, 36, 40);
  wallZ(-64, -104, -18); wallZ(-64, -104, 18, 1, 6, -90); wallX(-18, 18, -104, 1, 6);
  add('rpg_level_zone', [0, 1, -84], { scale: [2.2, 1.2, 2.5], props: { min: 4, max: 6 } });
  add('gloom_the_grandfather', [0, 1, -90], { props: { $group: 'tower', $lvl: 6, $rank: 'boss', $loot: 'boss', arena: 14, dropStar: true } });
  add('gloom_storm_window', [-17, 1, -84], { yaw: 90 }); add('gloom_storm_window', [17, 1, -80], { yaw: -90 });
  room(0, 1, -84, 36, 12, 40, 'Clock Tower', 'Manor', { needs: 'ability:gloom_lamplighter' });
  room(0, 1, -32, 40, 8, 16, 'Great Hall', 'Manor');
  // attic hatch (above the hall stair landing): a loft with a strongbox
  block(-16, 1, -40, 8, 3, 0.1); // stair landing ledge
  add('mv_gloom_attic_hatch', [-16, 4, -42], { yaw: 0 });
  // ---- THE GRAVEYARD (east: x 24..64, z -12..12) with the crack-floor hole into the crypt cellar
  floor(44, 4, 40, 16); floor(44, -10, 40, 4); floor(35, -6, 22, 4); floor(57, -6, 14, 4);
  add('mv_gloom_rotten_floor', [48, 0.4, -6]);
  add('rpg_level_zone', [44, 1, 0], { scale: [2.4, 1, 1.4], props: { min: 1, max: 3 } });
  npc('npc_gloom_ned', [30, 1, 8], -90, 'Gravedigger Ned', 1);
  for (const [x, z] of [[36, -2], [44, 8], [54, 2]]) add('gloom_snuffer', [x, 1, z], { props: { $group: 'yard', range: 14 } });
  for (const [x, z] of [[32, -8], [40, 10], [50, 9], [58, -9]]) add('gloom_candle_stand', [x, 1, z], { props: { style: 'wall_lamp', radius: 4, startLit: true } });
  for (let i = 0; i < 8; i++) add(i % 2 ? 'gloom_gravestone' : 'gloom_gravestone_round', [28 + i * 4.5, 1, i % 2 ? -10.5 : 11]);
  add('gloom_cw_grave_grabbers', [26, 1, 2], { yaw: 90, props: { count: 4, spacing: 1.6 } });
  marker('chapel', 'Old Chapel', [48, 1, 2], '#8cff6a');
  add('gloom_mausoleum', [60, 1, 8]); add('mv_gloom_crypt_door', [56, 1, 8], { yaw: 90 });
  add('rpg_loot_chest', [62, 1, 8], { yaw: -90, pid: 'ch_crypt', props: { table: 'gloom_treasure_crypt', look: 'iron', name: 'Crypt hoard' } });
  sign(46, 1, -1, 'These boards sound hollow... Press {crouch} in mid-air to slam through.');
  room(44, 1, 0, 40, 10, 24, 'Graveyard', 'Grounds');
  // the crypt cellar (top -3): dark; light the candle with {action} to raise the Dark Floor, the Crypt Key, a lift back up
  floor(48, -6, 8, 12, -3); floor(64, -6, 16, 12, -3);
  for (const x of [53, 55]) for (const z of [-10, -8, -6, -4, -2]) add('gloom_dark_floor', [x, -3.4, z]);
  add('gloom_candle_stand', [51, -3, -6], { props: { style: 'candle', radius: 6, startLit: false } });
  sign(46.5, -3, -10, 'Pitch dark. Light the candle ({action}) and the Dark Floor appears.');
  marker('crypt_key', 'Crypt Key', [60, -3, -6], '#8cff6a'); add('mv_gloom_crypt_key', [60, -3, -6]);
  add('gloom_dimling', [62, -3, -2], { props: { breed: 8, cap: 6 } });
  add('mv_elevator', [66, -3, -9], { props: { rise: 4, width: 3 } });
  room(58, -3, -6, 28, 4, 12, 'Crypt Cellar', 'Grounds');
  // ---- ODETTE'S FARM (west: x -64..-24): pumpkin patch, barn roof perch (Raven Sight)
  floor(-44, 0, 40, 32);
  npc('npc_gloom_odette', [-34, 1, 4], 90, 'Farmer Odette', 1);
  for (const [x, z] of [[-30, -8], [-36, -10], [-42, -8], [-30, 10], [-38, 12]]) add('gloom_pumpkin_patch', [x, 1, z]);
  add('gloom_scare_crow', [-40, 1, 0], { props: { $group: 'farm' } });
  block(-54, 1, -4, 10, 4, 10); add('gloom_shape_stairs', [-47.9, 1, 2], { yaw: -90, scale: [1, 2, 1] });
  marker('raven_perch', 'Raven Perch', [-54, 5, -4], '#6a5aa8'); add('mv_gloom_raven_shrine', [-54, 5, -4]);
  add('gloom_bat', [-50, 7, 6]); add('gloom_glare_bat', [-44, 3, -14], { props: { width: 3 } });
  room(-44, 1, 0, 40, 10, 32, 'Odette\'s Farm', 'Grounds');
  room(0, 1, 0, 48, 10, 48, 'Gloomwick Hollow', 'Hollow');
  add('gloom_big_moon', [-40, 40, -120]);
  return {
    version: 1, name: 'Gloomwick Hollow: Gloomwick Manor and Grounds', franchise: 'gloom',
    settings: { sky: 'night', killY: -14, timeLimit: 0, gravity: 1, musicTrack: 'gloom', objectives: [{ type: 'reach_goal', label: 'The Thirteenth Hour: stop The Grandfather in the clock tower' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { Hollow: 'Gloomwick Hollow', Manor: 'Gloomwick Manor', Grounds: 'The Grounds' } }, rpg: GLOOM_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}

// ================================================================== Moonbeam Gallery (fixed rooms, stealth + puzzle)
// Six View Rooms in a line toward +Z, 20 x 16 each (2 m wall gaps), floor top 1. Doors are 4 m gaps in the north / south walls.
export function moonbeamGallery() {
  const { P, add, mfloor, wallX, wallZ, sign } = builder('mg');
  const W = 20, D = 16, STEP = 18;
  const shell = (j, name, style, o = {}) => {
    const cz = j * STEP, hw = W / 2, hd = D / 2, H = o.h || 3;
    if (!o.noFloor) for (const [z0, z1] of o.floorZ || [[-hd, hd]]) mfloor(0, cz + (z0 + z1) / 2, W, z1 - z0, 1, style);
    wallZ(cz - hd, cz + hd, -hw - 0.2, 1, H); wallZ(cz - hd, cz + hd, hw + 0.2, 1, H, -90);
    for (const [side, z] of [['s', cz - hd - 0.2], ['n', cz + hd + 0.2]]) { if ((o.doors || 'ns').includes(side)) { wallX(-hw - 0.4, -2, z, 1, H); wallX(2, hw + 0.4, z, 1, H); } else wallX(-hw - 0.4, hw + 0.4, z, 1, H); }
    if (j > 0) mfloor(0, cz - hd - 1, 4, 2, 1, 'carpet'); // the threshold between rooms
    add('vw_room_zone', [0, 0.5, cz], { scale: [r3((W + 2) / 20), 1, r3(STEP / 14)], props: { name, camera: o.camera || 'angled', transition: 'scroll', lock: 'off' } });
    return cz;
  };
  const tiles = (xs, zs) => { for (const x of xs) for (const z of zs) add('gloom_dark_floor', [x, 0.6, z]); };
  // 0. Foyer: a candle you light to raise a Dark Floor bridge
  let z = shell(0, 'Foyer', 'checker', { doors: 'n', floorZ: [[-8, -2], [2, 8]] });
  add('start', [0, 1, z - 5]);
  sign(-5, 1, z - 6, 'Moonbeam Gallery. Watchers see by light (the owls by dark). Each one that spots you costs a life. Light candles with {action}.');
  tiles([-2, 0, 2], [z - 1, z + 1]);
  add('gloom_candle_stand', [0, 1, z - 3.2], { props: { style: 'candelabra', radius: 5, startLit: false } });
  add('gloom_portrait', [-6, 2.2, z + 7.6], { yaw: 180 }); add('gloom_portrait', [6, 2.2, z + 7.6], { yaw: 180, props: { tint: 'wine' } });
  add('gloom_armchair', [8, 1, z - 5], { yaw: -90 });
  // 1. Portrait Corridor: the Gallery Gazer sees you only in light. Snuff the candles, creep past the creaky boards, or hide
  z = shell(1, 'Portrait Corridor', 'carpet');
  add('gloom_cw_gallery_gazer', [0, 1, z + 7.6], { yaw: 180, props: { range: 14, fov: 50, sweep: 80, period: 5 } });
  for (const [x, dz] of [[-6, -3], [6, 0], [-6, 3]]) add('gloom_candle_stand', [x, 1, z + dz], { props: { style: 'candle', radius: 3.5, startLit: true } });
  add('gloom_creaky_floor', [0, 1.02, z + 1], { scale: [2, 1, 1] }); add('gloom_creaky_floor', [-4, 1.02, z + 5]);
  add('gloom_hiding_wardrobe', [8.8, 1, z + 4], { yaw: -90 });
  sign(4, 1, z - 6, 'The painted eyes only see you in candlelight. Put candles out with {action}.');
  // 2. Moonlit Gallery: a moonbeam bridge over the dark; a Lantern Warden patrols; a Night Owl watches the dark corner
  z = shell(2, 'Moonlit Gallery', 'boards', { floorZ: [[-8, -3], [3, 8]] });
  add('gloom_moon_window', [-9.6, 1, z], { yaw: 90, props: { reach: 14, angle: 35, spread: 24, startOpen: true, cloud: 6 } });
  tiles([-4, -2, 0, 2, 4], [z - 2, z, z + 2]);
  add('gloom_cw_lantern_warden', [-6, 1, z + 5.5], { yaw: 90, props: { shape: 'line', length: 12, speed: 1.4, pause: 1.6, range: 7, fov: 45, onSpot: 'alarm' } });
  add('gloom_cw_night_owl', [8.5, 1, z - 6.5], { props: { order: 'NWSE', range: 8, fov: 40, blackout: 6 } });
  add('gloom_candle_stand', [7, 1, z - 5], { props: { style: 'wall_lamp', radius: 3, startLit: true } });
  sign(-4, 1, z - 6.5, 'Clouds drift over the moon: cross the moonbeam while it shines.');
  // 3. Mirror Room: steer the moonbeam with the Moon Mirrors onto the Moon Dial (puzzle kit room; solving opens the way)
  z = shell(3, 'Mirror Room', 'checker', { noFloor: true });
  const pz = pzRoom({ id: 'mgpz', name: 'Mirror Room', at: [0, 1, z], cell: 2, par: 4, props: { floor: 'night', solve: 'beams' },
    legend: { L: [['gloom_pz_moon_lens', { color: 'white' }, 'E']], M: [['gloom_pz_moon_mirror', { angle: 45 }]], N: [['gloom_pz_moon_mirror', { angle: 45 }]], R: [['gloom_pz_moon_dial', { channel: 'A' }]], S: [['gloom_pz_marble_bust']] },
    map: [
      '#####X###',
      '#.......#',
      '#L..M...#',
      '#.....S.#',
      '#...N..R#',
      '#.......#',
      '####E####',
    ] });
  P.push(...pz.parts);
  mfloor(0, z, W, D, 0.98, 'checker');
  // 4. Statue Hall: the Statue Knights creep while your back is turned; a Snuffer keeps putting out the bridge candle
  z = shell(4, 'Statue Hall', 'crypt', { floorZ: [[-8, -2], [2, 8]] });
  tiles([-1, 1], [z - 1, z + 1]);
  add('gloom_candle_stand', [-4, 1, z - 3], { props: { style: 'candle', radius: 5, startLit: true } });
  add('gloom_snuffer', [6, 1, z + 5], { props: { speed: 1.6, range: 14 } });
  add('gloom_statue_knight', [-6, 1, z + 6], { yaw: 180, props: { speed: 2.4, wake: 12 } }); add('gloom_statue_knight', [6, 1, z - 6], { yaw: 0, props: { speed: 2.4, wake: 12 } });
  sign(4, 1, z - 6.5, 'The knights only move while you look away. The snuffer only wants your candle.');
  // 5. Moon Balcony: moths round the last lamp, and the star under the moon
  z = shell(5, 'Moon Balcony', 'boards', { doors: 's', h: 1.4 });
  add('gloom_candle_stand', [0, 1, z + 2], { props: { style: 'candelabra', radius: 4, startLit: true } });
  add('gloom_moon_moths', [0, 1, z + 2], { props: { moths: 4, radius: 2.2 } });
  add('goal_star', [0, 2, z + 6]);
  add('gloom_big_moon', [0, 26, z + 70]);
  return {
    version: 1, name: 'Gloomwick Hollow: Moonbeam Gallery', franchise: 'gloom',
    settings: { sky: 'night', killY: -10, timeLimit: 0, gravity: 1, musicTrack: 'gloom', objectives: [{ type: 'reach_goal', label: 'Sneak through the Moonbeam Gallery to the moon balcony' }], objectiveMode: 'all' },
    ext: { v: 3, view: { preset: 'rooms', rooms: { transition: 'scroll', camera: 'angled', reset: true } }, mode: { win: 'goal', lives: 3, spotted: 'life' } },
    parts: P,
  };
}
