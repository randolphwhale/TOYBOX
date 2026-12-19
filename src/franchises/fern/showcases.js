// fern Wave 4 showcase levels (V3_WAVE4 parity: a tight obstacle course, an open ability-gated exploration level, kit-genre levels).
//   canopyDash()        "Canopy Dash": never touch the tar swamp. Liana bars, a pollen-puffer bounce, a dragonfly ferry, a vine net,
//                       snapjaw stepping logs on the beat, a spore lift, a ptero over the second liana, plummet sloths, a flower lift.
//   thunderfernBasin()  "Thunderfern Basin": a hub basin with four areas (quest kit). Queen Carnivine guards the Raptor Hide in the Tar
//                       Flats; the Raptor Hide opens the Thorn Hedge (temple) and the Bark Wall (canopy); the Frond Glider on the
//                       canopy reaches the Sun Stone; the Sun Gate hides the Thunder Voice; the Spike Bed in the Tar Flats hides the
//                       Bone Key; the Bone Lock in the basin guards the Thunder Egg (goal). Every area is visited twice.
// The RPG level (npcs.js longMigration) and the kart track (kart.js stampedeRun) are the kit-genre showcases.
const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  return { P, add };
}

// ================================================================== 1. Canopy Dash (tight obstacle course)
export function canopyDash() {
  const { P, add } = builder('fcd');
  const slab = (x, top, z, sx = 1.4, sz = 1.4) => add('fern_mossy_slab', [x, top - 0.5, z], { scale: [sx, 1, sz] });
  // the tar swamp far below and the giant palms holding the canopy up
  add('fern_tar_pit', [2, 0, 56], { scale: [8, 1, 32] });
  for (const [x, z, s] of [[-9, 6, 4], [10, 14, 4.5], [-10, 30, 5], [11, 44, 4], [-9, 60, 5.5], [12, 74, 5], [-8, 90, 6], [13, 102, 6], [-7, 112, 6.5]]) add('fern_palm_tree', [x, 0.6, z], { scale: [s, s, s], yaw: x * 17 });
  for (const [x, z] of [[-6, 20], [8, 36], [-7, 52], [9, 66], [-5, 82], [8, 96]]) add('fern_giant_fern', [x, 0.6, z], { scale: [2, 2, 2] });
  // S0 start
  slab(0, 6.5, 0, 2, 2); add('start', [0, 6.5, -1.5]);
  add('signpost', [-2, 6.5, 1.5], { props: { text: 'Never touch the tar!' } });
  // 1. liana bars z 4..14
  add('fern_liana_bars', [0, 6.5, 9], { props: { length: 10, height: 2.4 } });
  slab(0, 6.5, 17); // S2
  for (const z of [6, 9, 12]) add('fern_amber_coin', [0, 7.4, z]);
  // 2. pollen puffer bounce up to S3
  add('fern_cw_pollen_puffer', [0, 6.5, 18.2], { props: { bounce: 7, rest: 2, phase: 0 } });
  slab(0, 11, 23.5, 1.2, 1.2); // S3
  // 3. dragonfly ferry z 25..39 (hang under it or ride on top)
  add('fern_cw_dragonfly', [0, 13.8, 25], { props: { shape: 'line', length: 14, speed: 3, stop: 2 } });
  slab(0, 11, 41.5); add('checkpoint', [-1, 11, 41.5]); // S4
  // 4. vine net up to S5
  add('fern_vine_net', [0, 11, 43.4], { props: { width: 3, height: 6.2 } });
  slab(0, 17, 45.8, 1.2, 1.2); // S5
  // 5. snapjaw logs: stepping stones that gape in a wave
  for (const [i, z] of [[0, 50], [1, 55.6], [2, 61.2]]) add('fern_cw_snapjaw', [0, 16.3, z], { props: { speed: 0, closed: 2.2, open: 1.1, phase: i / 3 } });
  for (const z of [50, 55.6, 61.2]) add('fern_amber_coin', [0, 18, z]);
  slab(0, 17, 66); // S6
  // 6. spore lift up to S7
  add('fern_spore_lift', [0, 17, 66.4], { props: { height: 10, radius: 1.6, lift: 9 } });
  slab(3.5, 25, 70); add('checkpoint', [4.4, 25, 70.8]); // S7
  add('signpost', [2.4, 25, 71.6], { props: { text: 'Rocks fall on glowing rings' } });
  // 7. second liana with a pterodrift circling above
  add('fern_liana_bars', [3.5, 25, 78], { props: { length: 12, height: 2.4 } });
  add('fern_cw_pterodrift', [3.5, 25, 78], { props: { radius: 6, altitude: 7, period: 10, drops: 4 } });
  slab(3.5, 25, 87); // S8
  // 8. plummet sloth corridor
  slab(3.5, 25, 97, 1, 2.4); // S9 z 89.9..104.1
  add('fern_cw_plummet_sloth', [3.5, 25, 94], { props: { height: 6, phase: 0 } });
  add('fern_cw_plummet_sloth', [3.5, 25, 100], { props: { height: 6, phase: 0.5 } });
  for (const z of [92, 97, 102]) add('fern_amber_coin', [3.5, 25.6, z]);
  // 9. flower lift to the goal
  slab(3.5, 25, 106.6, 1, 1); add('fern_flower_lift', [3.5, 25, 106.6], { props: { height: 8, speed: 2.5, wait: 2 } });
  slab(3.5, 33, 111.2); add('goal_star', [3.5, 33.2, 111.6]);
  add('fern_kt_totem_arch', [3.5, 32.65, 112.6], { props: { width: 3 } });
  return { version: 1, name: 'Thunderfern Valley: Canopy Dash', franchise: 'fern',
    settings: { sky: 'day', killY: -6, timeLimit: 0, gravity: 1, music: 'fern', objectives: [{ type: 'reach_goal', label: 'Cross the canopy without touching the tar swamp' }], objectiveMode: 'all' },
    parts: P };
}

// ================================================================== 2. Thunderfern Basin (open exploration, ability-gated)
export function thunderfernBasin() {
  const { P, add } = builder('ftb');
  const room = (name, area, pos, scale, needs = '') => add('mv_room', pos, { scale, props: { name, area, needs } });
  // terrain
  add('ground_slab', [0, 0, 0], { scale: [6, 1, 6] }); // Basin hub x -24..24 z -24..24 (top 1)
  add('ground_slab', [0, 0, -28], { scale: [0.75, 1, 1] }); // temple causeway z -32..-24
  add('ground_slab', [0, 0, -44], { scale: [4, 1, 3] }); // temple court z -56..-32
  add('ground_slab', [0, 0, -62], { scale: [2, 1, 1.5] }); // vault z -68..-56
  add('ground_slab', [36, 0, 0], { scale: [3, 1, 5] }); // tar flats x 24..48 z -20..20
  add('ground_slab', [-36, 12, 0], { scale: [3, 1, 4] }); // canopy x -48..-24 z -16..16 (top 13)
  add('ground_slab', [-36, 10, -27], { scale: [1, 1, 1] }); // sun ledge x -40..-32 z -31..-23 (top 11)
  add('ground_slab', [0, 0, 30], { scale: [1, 1, 1.5] }); // egg shrine z 24..36
  room('Basin', 'Basin', [0, 1, 0], [3, 1.5, 3]);
  room('Tar Flats', 'Tar Flats', [36, 1, 0], [1.5, 1.5, 2.5]);
  room('Canopy', 'Canopy', [-36, 13, 0], [1.5, 1.5, 2], 'ability:raptor_hide');
  room('Sun Ledge', 'Canopy', [-36, 11, -27], [0.5, 1, 0.5], 'ability:frond_glider');
  room('Temple Court', 'Temple', [0, 1, -44], [2, 1.5, 1.5], 'ability:raptor_hide');
  room('Sun Vault', 'Temple', [0, 1, -62], [1, 1, 0.75], 'item:sun_stone');
  room('Thunder Egg Shrine', 'Basin', [0, 1, 31], [0.5, 1, 0.5], 'item:bone_key');
  // hub
  add('start', [0, 1, 18], { yaw: 180 });
  add('mv_save_station', [5, 1, 18], { props: { name: 'Basin Camp' } });
  add('mv_map_station', [-5, 1, 18], { props: { area: 'all', name: 'Valley Map' } });
  add('signpost', [-2, 1, 15], { props: { text: 'Thunderfern Basin' } });
  for (const [x, z] of [[-18, 18], [18, 18], [-18, -18], [16, -20], [8, 8], [-10, 6]]) add('fern_palm_tree', [x, 1, z], { yaw: x * 11 });
  add('fern_cw_herd_grazer', [-8, 1, -6], { yaw: 90, props: { shape: 'loop', width: 12, depth: 8, phase: 0 } });
  add('fern_nipper', [10, 1, -10]); add('fern_compy', [-12, 1, 12]); add('fern_compy', [-13, 1, 13]);
  add('fern_amber_coin', [0, 1.2, 10]); add('fern_amber_coin', [2, 1.2, 8]); add('fern_amber_coin', [-2, 1.2, 8]);
  // tar flats (east): Queen Carnivine guards the Raptor Hide shrine; the Spike Bed hides the Bone Key
  add('fern_tar_pit', [32, 1, 12], { scale: [1.5, 1, 1.2] }); add('fern_tar_pit', [40, 1, -12], { scale: [1.2, 1, 1.5] });
  add('fern_queen_carnivine', [36, 1, 0], { props: { arena: 12, goalStar: false } });
  add('mv_fern_raptor_shrine', [44, 1, 6], { yaw: -90 });
  add('signpost', [27, 1, 4], { props: { text: 'Stomp a stuck mouth!' } });
  add('mv_fern_spike_bed', [36, 1, -16.2], { props: { width: 6 } });
  add('fern_temple_block', [32.5, 1, -18.5], { scale: [0.5, 2.5, 2] }); add('fern_temple_block', [39.5, 1, -18.5], { scale: [0.5, 2.5, 2] }); add('fern_temple_block', [36, 1, -20.5], { scale: [4, 2.5, 0.5] });
  add('mv_fern_bone_key', [36, 1, -18.6]);
  add('fern_lava_newt', [30, 1, -8]); add('fern_tar_blob', [42, 1, 14]);
  // canopy (west): the Bark Wall up, the Frond Glider shrine, glide to the Sun Ledge
  add('fern_bark_wall', [-24.4, 1, 0], { yaw: 90, props: { width: 6, height: 12.2 } });
  add('signpost', [-21, 1, 3], { props: { text: 'Raptors climb bark' } });
  add('mv_fern_glider_shrine', [-40, 13, 8], { yaw: 90 });
  add('signpost', [-36, 13, -14], { props: { text: 'Glide to the Sun Ledge' } });
  add('mv_fern_sun_stone', [-36, 11, -28]);
  add('mv_fern_amber_heart', [-46, 13, -14]);
  for (const [x, z] of [[-44, 12], [-30, 12], [-44, -12]]) add('fern_palm_tree', [x, 13, z]);
  add('fern_cw_vine_shuttler', [-30, 13, -6], { props: { height: 5 } });
  // temple (north): the Thorn Hedge across the causeway, the Sun Gate into the vault
  add('mv_fern_thorn_hedge', [0, 1, -28], { props: { width: 6 } });
  add('fern_stepped_pyramid', [-10, 1, -44]); add('fern_glyph_pillar', [8, 1, -36]); add('fern_glyph_pillar', [-6, 1, -54]);
  add('fern_tribal_mask', [6, 3, -46]); add('fern_dart_wall', [15.5, 1, -44], { yaw: -90 });
  add('mv_fern_sun_gate', [0, 1, -56], { props: { width: 4 } });
  add('fern_temple_block', [-5, 1, -56], { scale: [3, 2, 0.5] }); add('fern_temple_block', [5, 1, -56], { scale: [3, 2, 0.5] });
  add('mv_fern_voice_shrine', [0, 1, -64]);
  add('mv_fern_vine_curtain', [12, 1, -60], { yaw: -90 }); add('fern_amber_gem', [14, 1, -62]);
  // egg shrine (south): the Bone Lock and the Thunder Egg
  add('mv_fern_bone_lock', [0, 1, 27], { props: { width: 4 } });
  add('fern_temple_block', [-5, 1, 27], { scale: [3, 2, 0.5] }); add('fern_temple_block', [5, 1, 27], { scale: [3, 2, 0.5] });
  add('fern_egg_nest', [0, 1, 32]); add('goal_star', [0, 2.2, 32]);
  return { version: 1, name: 'Thunderfern Valley: Thunderfern Basin', franchise: 'fern',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, music: 'fern', objectives: [{ type: 'reach_goal', label: 'Open the Bone Lock and reach the Thunder Egg' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'basic', abilities: [], energy: 3, map: true, areaNames: { Basin: 'Thunderfern Basin', 'Tar Flats': 'Tar Flats', Canopy: 'High Canopy', Temple: 'Sun Temple' } } },
    parts: P };
}
