// dune Wave 4 showcases (original content). Built lazily (functions).
//   1. Gauntlet of the Nine Slabs   tight obstacle course: nine clockwork foes, each a different structural role, on one beat
//   2. The Thousand-Step Oasis       open exploration + RPG town: Sun Wheel shadows, rising sand, a dark tomb, ability gates
//                                    (quest kit), townsfolk with dialogue trees and the quest chain "The Day That Would Not End"
//   3. Solstice Sprint               kart race on dune track pieces (racing.js)
import { DIALOGUES, DUNE_QUESTS, DUNE_LOOT } from './townsfolk.js';
import { solsticeSprint } from './racing.js';

function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  return { P, add };
}

// ================================================================== 1. Gauntlet of the Nine Slabs
export function gauntlet() {
  const { P, add } = builder('dg');
  const floor = (x, z, sx, sz, y = 0) => add('dune_sand_floor', [x, y - 1, z], { scale: [sx / 8, 1, sz / 8] });
  const sign = (x, z, text) => add('signpost', [x, 0, z], { props: { text } });
  // start pad
  floor(0, 3, 10, 10); add('start', [0, 0, 0]); sign(-3, 1.5, 'Nine slabs, one beat. Watch, then move.');
  add('dune_obelisk', [-4.2, 0, 6.5]); add('dune_obelisk', [4.2, 0, 6.5]);
  // 1. GLYPH CRUSHERS (timing gate): three slabs punch across a corridor on a shared pattern
  floor(0, 17, 5, 18);
  for (const [z, ph] of [[11, 0], [16, 0.33], [21, 0.66]]) add('dune_glyph_crusher', [-3.6, 0, z], { props: { pattern: 'X..X..', slot: 0.6, reach: 4.6, width: 3, height: 3, phase: ph } });
  for (const z of [10, 14, 18, 22]) add('dune_tomb_wall', [2.9, 0, z], { yaw: 90 });
  add('dune_sun_coin', [0, 0.5, 13.5]); add('dune_sun_coin', [0, 0.5, 18.5]);
  // 2. SCARAB CONVOY (rideable ferry): a pit you can only cross riding the scarabs' sand balls
  floor(0, 29, 8, 4); add('checkpoint', [0, 0, 29]);
  add('dune_scarab_convoy', [0, -1.2, 39], { props: { shape: 'loop', length: 12, width: 6, count: 3, ball: 1.6, gap: 4.5 } });
  floor(0, 49, 8, 4); sign(3, 48, 'Ride the balls!');
  // 3. PENDULUM CENSERS (sweeper): a narrow plank under swinging censers that leave choking smoke
  floor(0, 58, 2.4, 14);
  for (const [z, ph] of [[54, 0], [58, 0.5], [62, 0]]) { add('dune_pendulum_censer', [0, 4.6, z], { props: { length: 3.8, arc: 80, period: 2.4, phase: ph } }); for (const sx of [-1.55, 1.55]) floor(sx, z, 1, 1, -0.2); } // pads under the censer frames' pillars
  // 4. SAND FIN (lurker): a sand pit where a fin circles, surfacing on its bite nodes
  floor(0, 71, 10, 4); add('checkpoint', [0, 0, 70.5]);
  floor(0, 81, 12, 12);
  add('dune_sand_fin', [0, 0, 81], { props: { radius: 3.6, period: 5, bites: 3, dir: 'ccw' } });
  add('dune_life_loop', [0, 0.4, 81]);
  // 5. MUMMY WRAP (bridge builder): the only way across the next gap is its bandage line while it is held out
  floor(0, 89, 6, 4);
  add('dune_mummy_wrap', [0, 0, 90.4], { props: { length: 9, hold: 2.2, wait: 1.6 } });
  floor(0, 103, 8, 8);
  // 6. HOURGLASS GUARDIAN (living platform): it walks while its sand runs, then freezes: climb it to reach the ledge
  add('dune_hourglass_guardian', [0, 0, 104], { yaw: 90, props: { range: 2.5, speed: 1.5, run: 2.5, flip: 2.5 } });
  add('dune_sandstone_block', [0, 0, 108.2], { scale: [4, 1.6, 1] });
  floor(0, 114, 8, 8, 3.2);
  // 7. MIRROR BEETLE (beam shield): a scorching sunbeam rakes the path; cross while the beetle walks into it and eats the light
  add('checkpoint', [0, 3.2, 112]);
  add('dune_sun_altar', [-7, 3.2, 118], { yaw: 90, props: { scorch: true, eclipse: false } });
  add('dune_mirror_beetle', [-3.4, 3.2, 118], { props: { range: 3, speed: 1.4, pause: 1, turn: 'left' } });
  floor(0, 122, 8, 8, 3.2); add('dune_tomb_wall', [7, 3.2, 118], { yaw: 90 });
  // 8. DUST DEVIL (launcher): ride its lift to a high shelf, or get flung
  floor(0, 132, 10, 10, 3.2);
  add('dune_dust_devil', [0, 3.2, 132], { props: { shape: 'loop', length: 6, width: 5, speed: 2.4, lift: 5, fling: 6 } });
  add('dune_sandstone_block', [4, 3.2, 136], { scale: [2, 2.4, 2] });
  add('dune_lapis_gem', [4, 8.4, 136]);
  // 9. SHADOW HAND + SUN SENTRY (stealth pair): the obelisk's shadow sweeps the yard; inside it the sentry cannot see you
  floor(0, 148, 14, 16, 3.2); add('checkpoint', [0, 3.2, 141.5]);
  add('dune_shadow_hand', [-5, 3.2, 147], { props: { period: 10, reach: 10, effect: 'hide', dir: 'cw' } });
  add('dune_sun_sentry', [5, 3.2, 152], { yaw: 180, props: { sweep: 'sweep', arc: 140, period: 5, range: 12, cone: 20, onSee: 'burn' } });
  sign(-2, 142, 'Walk in the shadow: the Sun Sentry is blind to it');
  add('goal_star', [0, 4.2, 155]);
  for (const x of [-6, 6]) add('dune_lotus_column', [x, 3.2, 156]);
  return { version: 1, name: 'Gauntlet of the Nine Slabs', franchise: 'dune',
    settings: { sky: 'day', killY: -14, timeLimit: 0, objectives: [{ type: 'reach_goal', label: 'Pass the nine clockwork slabs and reach the Goal Star' }], objectiveMode: 'all' }, parts: P };
}

// ================================================================== 2. The Thousand-Step Oasis
export function oasis() {
  const { P, add } = builder('do');
  const floor = (x, z, sx, sz, y = 0) => add('dune_sand_floor', [x, y - 1, z], { scale: [sx / 8, 1, sz / 8] });
  const wallX = (x, zs, y = 0) => { for (const z of zs) add('dune_tomb_wall', [x, y, z], { yaw: 90 }); };
  const wallZ = (z, xs, y = 0) => { for (const x of xs) add('dune_tomb_wall', [x, y, z]); };
  const marker = (name, label, pos, color = '#ffd65a') => add('rpg_map_marker', pos, { props: { name, label, color } });
  const room = (name, area, pos, scale) => add('mv_room', pos, { scale, props: { name, area } });
  // ---------------------------------------------------------------- the town (start)
  floor(0, 0, 48, 48);
  add('start', [0, 0, 18], { yaw: 180 });
  add('signpost', [3, 0, 18], { props: { text: 'The Thousand-Step Oasis. It has been noon for three days. Talk to the townsfolk.' } });
  room('Oasis Town', 'Oasis Town', [0, 0, 0], [3, 1.5, 3]);
  add('dune_sun_wheel', [0, 0, -4], { props: { start: 2, out: 'W' } });
  marker('sun_wheel', 'Sun Wheel', [0, 0, -1.5]); marker('axle_box', 'Axle Box', [0, 0, -7.5], '#c0a060');
  add('dune_urn_cluster', [0.8, 0, -8]);
  add('dune_npc_lens_grinder', [3.6, 0, -2.5], { yaw: -90, props: { name: 'Lens-Grinder Oru', dialogue: 'dune_oru' } });
  add('dune_town_well', [10, 0, 6]);
  add('dune_npc_well_keeper', [10, 0, 9.4], { yaw: 180, props: { name: 'Well-Keeper Samira', dialogue: 'dune_samira' } });
  add('dune_sand_fin', [10, 0, 6], { props: { radius: 4.2, period: 6, bites: 2, dir: 'ccw', combat: true, $group: 'fins' } });
  add('dune_sand_fin', [10, 0, 6], { props: { radius: 5.6, period: 7, bites: 3, dir: 'cw', phase: 0.5, combat: true, $group: 'fins' } });
  add('dune_npc_tomb_mapper', [-8, 0, 8], { yaw: 120, props: { name: 'Kit the Tomb-Mapper', dialogue: 'dune_kit' } });
  add('dune_npc_dustwhistle', [-6, 0, -12], { yaw: 30, props: { name: 'Old Tamsin Dustwhistle', dialogue: 'dune_tamsin' } });
  add('dune_npc_tomb_keeper', [-11, 0, 17], { yaw: 150 });
  add('dune_npc_caravan_trader', [16.5, 0, 17], { yaw: -120 });
  add('dune_market_stall', [17, 0, 13], { yaw: -90 });
  // houses with walkable roofs and a plank bridge; a heart vessel waits on the far roof
  add('dune_flat_house', [-17, 0, -6], { yaw: 90 }); add('dune_flat_house', [-17, 0, 2], { yaw: 90 });
  add('dune_plank_bridge', [-17, 3.9, -2]);
  add('mv_dune_golden_ankh', [-17, 4.0, 3]);
  add('dune_flat_house', [17, 0, -6], { yaw: -90 });
  add('dune_palm', [7, 0, 15]); add('dune_palm', [-14, 0, 12]); add('dune_palm', [20, 0, 4]); add('dune_palm', [-20, 0, -16]);
  // the obelisk shadow puzzle: the plate on its pillar only falls into shade in the AFTERNOON (Sun Wheel), opening the Sand Court
  add('dune_obelisk', [12, 0, -14], { scale: [1.6, 1.6, 1.6] });
  add('dune_sandstone_block', [16, 0, -16.6], { scale: [1, 2, 1] });
  add('dune_shadow_plate', [16, 4, -16.6], { props: { channel: 'S', latch: true } });
  add('signpost', [9, 0, -10], { props: { text: 'Sand Court opens when the obelisk shades its plate' } });
  // a locked treasury: the Sun Cartouche (found high in the Sand Court) opens it
  add('dune_sandstone_block', [-23.5, 0, -16], { scale: [0.5, 2, 3] }); add('dune_sandstone_block', [-21, 0, -19], { scale: [2, 2, 0.5] }); add('dune_sandstone_block', [-21, 0, -13], { scale: [2, 2, 0.5] });
  add('dune_sandstone_block', [-19, 0, -18], { scale: [0.5, 2, 0.5] }); add('dune_sandstone_block', [-19, 0, -14], { scale: [0.5, 2, 0.5] });
  add('mv_dune_cartouche_door', [-19, 0, -16], { yaw: 90 });
  add('rpg_loot_chest', [-21.5, 0, -16], { yaw: 90, pid: 'treasury', props: { table: 'dune_tomb', look: 'royal', name: 'Sunscript treasury' } });
  // ---------------------------------------------------------------- Sand Court (east): the floor rises one mark every Sun Wheel turn
  floor(36, -8, 24, 24);
  wallX(24, [-20, -16, -12, -4, 0, 4]); add('dune_tomb_door', [24, 0, -8], { yaw: 90, props: { channel: 'S' } });
  wallZ(-20, [26, 30, 34, 38, 42, 46]); wallZ(4, [26, 30, 34, 38, 42, 46]); wallX(48, [-18, -14, -10, -6, -2, 2]);
  room('Sand Court', 'Sand Court', [36, 0, -8], [1.5, 1.5, 1.5]);
  add('dune_sand_body', [36, 0, -8], { scale: [5, 1, 5], props: { name: 'court', marks: '0, 2, 4, 6', start: 0, mode: 'step', channel: 'W', rate: 1.2 } });
  add('dune_sandstone_block', [43, 0, -15], { scale: [1.5, 3, 1.5] });
  add('mv_dune_sunmirror_shrine', [43, 6, -15]);
  add('dune_sandstone_block', [43, 0, -1], { scale: [1.5, 5, 1.5] });
  add('mv_dune_sun_cartouche', [43, 10, -1]);
  add('signpost', [27, 0, -12], { props: { text: 'Each turn of the Sun Wheel raises the sand one mark' } });
  add('dune_sun_sail_lift', [30, 0, -16], { props: { rise: 5, time: 3 } });
  add('dune_scarab_roller', [34, 0, -4], { props: { $lvl: 2 } }); add('dune_canopic_hopper', [38, 0, -12], { props: { $lvl: 3 } });
  add('rpg_level_zone', [36, 0, -8], { scale: [3, 1, 3], props: { min: 2, max: 4 } });
  // ---------------------------------------------------------------- the Tomb of the Lens (north): dark, sealed by a Mirror Seal
  floor(0, -36, 20, 16);
  add('dune_mirror_seal', [0, 0, -28]); wallZ(-28, [-3.6, 3.6, -7.6, 7.6]);
  wallX(-10, [-30, -34, -38, -42]); wallX(10, [-30, -34, -38, -42]); wallZ(-44, [-8, -4, 0, 4, 8]);
  add('dune_sandstone_block', [0, 4, -32.5], { scale: [10.4, 0.5, 4.5] }); add('dune_sandstone_block', [0, 4, -42], { scale: [10.4, 0.5, 2] });
  add('dune_light_well', [0, 5, -38.5], { scale: [1, 1, 1] });
  room('Tomb of the Lens', 'Tomb of the Lens', [0, 0, -36], [1.25, 0.8, 1]);
  marker('tomb_mouth', 'Tomb mouth', [0, 0, -30.5], '#9fd8ff'); marker('glyph_wall', 'Glyph wall', [0, 0, -42], '#9fd8ff');
  add('signpost', [-3, 0, -24], { props: { text: 'Mirror Seal: only light opens it. A Sunmirror can carry light here.' } });
  add('dune_sun_seed', [-7.5, 0, -30.5]); add('dune_sun_seed', [7.5, 0, -30.5]);
  add('dune_shade_djinn', [-5, 0, -36], { props: { hp: 3, $lvl: 4 } }); add('dune_shade_djinn', [5, 0, -39], { props: { hp: 3, $lvl: 4, $rank: 'elite' } });
  add('mv_dune_tomb_lens', [6.5, 0, -42]); add('mv_dune_dunecaller_shrine', [-6.5, 0, -42]);
  add('rpg_loot_chest', [0, 0, -43], { yaw: 0, pid: 'tomb_chest', props: { table: 'dune_relics', look: 'iron', name: 'Lens-keeper chest' } });
  add('dune_urn_cluster', [-8.5, 0, -34]); add('dune_urn_cluster', [8.5, 0, -36]);
  add('rpg_level_zone', [0, 0, -36], { scale: [1.2, 1, 1], props: { min: 3, max: 5 } });
  // ---------------------------------------------------------------- the Sundial Court (west): Lens Seal, a second Sun Wheel, the Sentinel
  floor(-40, -10, 32, 32);
  wallX(-24, [-24, -20, -16, -12, -4, 0, 4]); add('mv_dune_lens_seal', [-24, 0, -8], { yaw: 90 });
  room('Sundial Court', 'Sundial Court', [-40, 0, -10], [2, 1.5, 2]);
  add('dune_sun_wheel', [-28, 0, -22], { yaw: 45, props: { start: 2 } });
  add('dune_sundial_sentinel', [-40, 0, -10], { yaw: 90, props: { arena: 13, glyphs: '125, 245, 110', loot: 'goal_star', $group: 'sentinel', $rank: 'boss', $lvl: 6 } });
  add('dune_jackal_sentry', [-28, 0, 2], { yaw: -135, props: { $rank: 'elite', $lvl: 5 } });
  add('dune_obelisk', [-54, 0, -24]); add('dune_obelisk', [-54, 0, 4]);
  add('mv_save_station', [-28, 0, -2], { props: { name: 'Sundial gate' } });
  add('rpg_level_zone', [-40, 0, -10], { scale: [2, 1, 2], props: { min: 5, max: 6 } });
  add('signpost', [-20, 0, -12], { props: { text: 'Sundial Court. Needs the Tomb Lens.' } });
  // ---------------------------------------------------------------- dressing on the dunes outside town
  add('dune_barchan', [0, 0, 32], { scale: [1.4, 1, 1.2] }); add('dune_barchan', [-18, 0, 30], { yaw: 40 });
  add('dune_colossus_head', [22, 0, 30], { yaw: -150 }); add('dune_colossus_hand', [30, 0, 22], { yaw: 20 });
  add('dune_step_pyramid', [-36, 0, 34], { scale: [2, 2, 2] });
  const rpg = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: DUNE_LOOT, quests: DUNE_QUESTS };
  return { version: 1, name: 'The Thousand-Step Oasis', franchise: 'dune',
    settings: { sky: 'day', killY: -20, timeLimit: 0, objectives: [{ type: 'reach_goal', label: 'Bring back the dusk: help the town, open the tomb and wake the Sundial Sentinel' }], objectiveMode: 'all' },
    ext: { v: 3, rpg, dialogues: DIALOGUES, quest: { start: 'basic', map: true, areaNames: {} } }, parts: P };
}

export { solsticeSprint };
export const W4_SHOWCASES = () => [gauntlet(), oasis(), solsticeSprint()];
