// fold Wave 4 showcases (V3_WAVE4: tight course, open exploration, kit genre). Built lazily; the original "Paperfold Kingdom"
// stays first (showcase.js).
//   1. "Thousand-Fold Dojo"   tight obstacle course on the clockwork roster: flip-book runners, accordion bridge, hole-punch line,
//                             note stairs, stamp crusher hall, orbit guards, pinwheel island, a shredder chase to the star.
//   2. "The Scriptorium Isles" open exploration on the quest + RPG kits: a hub isle with all six townsfolk and "The Missing Page"
//                             chain; the east isle (Crane Wings), north isle (Envelope Post, Royal Seal past a Crane Gap Screen),
//                             the west mural isle behind a Wax-Seal Door (Flat Lane, Bookworm), the Great Valley folded shut by three
//                             crease tabs in order, the dojo ring (Bone Folder) and Empress Kirigami's court past the Dojo Screen.
//   3. "Origami Overpass"     the kart track (kart.js).
import { DIALOGUES, rpgData } from './town.js';
import { origamiOverpass } from './kart.js';
import { QUEST_DEFS } from './quest.js';

// the quest kit reads a gate's need / a shrine's ability / the style from the part's own props, so a level must carry them (the
// editor fills them in from the def when a part is placed; a showcase written as data has to do it itself)
const QDEF = new Map(QUEST_DEFS.map((d) => [d.id, d]));
const withDefaults = (p) => { const d = QDEF.get(p.type); if (!d) return p; const def = {}; for (const [k, v] of Object.entries(d.props || {})) if (v && v.default !== undefined) def[k] = v.default; p.props = { ...def, ...p.props }; return p; };

const mk = (prefix) => { const P = []; const add = (type, pos, o = {}) => { const p = withDefaults({ id: prefix + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: { ...(o.props || {}) } }); if (o.pid) p.$pid = o.pid; P.push(p); return p; }; return { P, add }; };
// craft table = 8 x 1 x 8 per unit of scale, top at y + 1 (scale y = 1)
const table = (add, x, z, w, d, y = 0) => add('fold_craft_table', [x, y, z], { scale: [w / 8, 1, d / 8] });

// ================================================================== 1. Thousand-Fold Dojo
export function thousandFoldDojo() {
  const { P, add } = mk('tfd');
  // start court
  table(add, 0, 6, 12, 12);
  add('start', [0, 1, 1]);
  add('fold_torii_gate', [0, 1, 4]);
  add('fold_master_crease', [-4, 1, 3], { yaw: 120, props: { wander: 0, lines: 'A course of a thousand folds. Every one of them keeps time: watch, count, go.' } });
  add('signpost', [3.5, 1, 6], { props: { text: 'Everything here moves on a clock: same pattern every try. Watch first!' } });
  add('fold_lantern_post', [-5, 1, 10]); add('fold_lantern_post', [5, 1, 10]);
  // 1. flip-book runners on a narrow strip: solid pages block, outlines let you through
  table(add, 0, 20, 4, 8);
  add('fold_cw_flipbook', [-1.6, 1, 17.5], { yaw: 90, props: { range: 3.2, speed: 2, flip: 1.6 } });
  add('fold_cw_flipbook', [1.6, 1, 21.5], { yaw: -90, props: { range: 3.2, speed: 2, flip: 1.6, phase: 0.5 } });
  add('coin_line', [0, 1.4, 16.5], { props: { count: 5, spacing: 1.5 } });
  // 2. accordion bridge across a 7 m gap
  add('fold_cw_accordion', [0, 1, 24.3], { props: { length: 7, extend: 1, hold: 1.6 } });
  table(add, 0, 35, 6, 8);
  add('checkpoint', [0, 1, 33]);
  // 3. hole-punch line: holes sweep front to back, then heal
  add('fold_cw_punch', [0, 0.7, 39], { props: { cells: 8, pattern: 'sweep', stepTime: 0.6 } });
  add('fold_cw_punch', [2.2, 0.7, 39], { props: { cells: 8, pattern: 'alternate', stepTime: 0.6 } });
  table(add, 1, 63, 8, 16);
  add('checkpoint', [-1.5, 1, 58]);
  // 4. note stairs up to the crusher deck
  add('fold_cw_notes', [1, 1, 66], { props: { count: 5, pattern: 'zigzag', hold: 1.6 } });
  table(add, 0, 88, 6, 32, 5.5);
  add('checkpoint', [0, 6.5, 74]);
  // 5. stamp crusher hall
  add('fold_cw_stamp', [0, 6.5, 78], { props: { tiles: 4, cell: 2 } });
  add('fold_cw_stamp', [-1.6, 6.5, 88], { props: { tiles: 4, cell: 2, phase: 0.5 } });
  add('fold_cw_orbit', [0, 6.5, 99], { props: { radius: 2, count: 2, turn: 3 } });
  add('coin_line', [0, 7, 82], { props: { count: 6, spacing: 2 } });
  // 6. drop to pinwheel island
  table(add, 0, 114, 10, 8);
  add('fold_cw_pinwheel', [0, 1, 114], { props: { radius: 3.4, blades: 3, turn: 5 } });
  add('checkpoint', [-3.5, 1, 111]);
  // 7. the shredder chase down the final straight, with mortar marks and a sidestepping doll wall
  table(add, 0, 134, 8, 32);
  add('fold_cw_shredder', [0, 1, 119], { props: { width: 7, speed: 2.6, range: 28, start: 'near' } });
  add('fold_cw_mortar', [5.5, 1, 128], { yaw: -90, props: { range: 5, spots: 2, spacing: 2.5, period: 2 } });
  add('fold_cw_chain', [0, 1, 140], { props: { count: 6, gapEvery: 3, spacing: 1.1 } });
  add('goal_star', [0, 1.5, 147]);
  // dressing
  for (const z of [20, 60, 120]) { add('fold_w4_garland', [-6, 1, z], { yaw: 90 }); add('fold_w4_garland', [6, 1, z], { yaw: -90 }); }
  add('fold_w4_backdrop', [0, -6, 160], { scale: [3, 3, 3] });
  add('fold_pagoda', [-10, 1, 6]); add('fold_pagoda', [10, 1, 6]);
  return { version: 1, name: 'Paperfold Kingdom: Thousand-Fold Dojo', franchise: 'fold',
    settings: { sky: 'day', killY: -16, timeLimit: 0, music: 'fold', objectives: [{ type: 'reach_goal', label: 'Run the dojo: every trap keeps time. Reach the Goal Star' }], objectiveMode: 'all' }, parts: P };
}

// ================================================================== 2. The Scriptorium Isles
export function scriptoriumIsles() {
  const { P, add } = mk('tsi');
  add('fold_ink_river', [0, -4, 0], { scale: [40, 2, 30], props: { current: 0 } }); // the ink sea (3 m deep: no swimming round the gates)
  // ---- hub isle: the Scriptorium (x -12..12, z -12..12)
  table(add, 0, 0, 24, 24);
  add('start', [0, 1, 6], { yaw: 180 });
  add('signpost', [2.5, 1, 7], { props: { text: 'The Scriptorium Isles. Talk to everyone (gold ! = a task). East: a bridge. North: the Envelope Post. South: the Great Valley. West: sealed.' } });
  add('mv_save_station', [-8, 1, 8], { props: { style: 'fold', name: 'Scriptorium Lantern' } });
  add('mv_map_station', [8, 1, 8], { props: { style: 'fold' } });
  add('fold_lady_vellum', [0, 1, -2], { pid: 'vellum', props: { dialogue: 'fold_vellum', wander: 0 } });
  add('fold_postmistress_dot', [6, 1, -6], { yaw: -45, props: { dialogue: 'fold_dot', wander: 1 } });
  add('fold_tuck_tab', [-4, 1, -9], { yaw: 20, props: { dialogue: 'fold_tucktab', wander: 1 } });
  add('fold_inkwell_scribe', [-8, 1, 4], { yaw: 90, props: { dialogue: 'fold_inkwell', wander: 0 } });
  add('fold_smudge', [-10, 1, -4], { yaw: 90, props: { dialogue: 'fold_smudge', wander: 0.5 } });
  add('fold_popup_spread', [4, 1, 1], { yaw: -30 });
  add('fold_ink_refill', [-9, 1, 6]); add('fold_matchbook', [-7.5, 1, 6.2]); add('fold_blotting_sheet', [-6, 1, 6]);
  add('fold_envelope_post', [-5, 1, -10.5], { props: { name: 'hub', to: 'north', apex: 10 } });
  add('fold_paper_house', [9, 1, -9], { yaw: -45 }); add('fold_blossom_tree', [-10, 1, 10]); add('fold_lantern_post', [0, 1, 10]);
  add('rpg_loot_chest', [10, 1, 3], { yaw: -90, pid: 'ch_hub', props: { table: 'fold_desk_drawer', look: 'wooden', name: 'Desk drawer' } });
  // ---- east isle (x 32..48): Crane Wings, the blank shore, a torn-paper secret
  table(add, 22, 0, 20, 4);
  table(add, 40, 0, 16, 16);
  add('mv_fold_crane_wings', [40, 1, -4]);
  add('rpg_map_marker', [46, 1, 4], { props: { name: 'blank_shore', label: 'Blank Shore', color: '#f7f3ea' } });
  add('fold_w4_cutting_mat', [46, 1, 4]);
  add('fold_envelope_post', [36, 1, 6], { props: { name: 'east', to: 'hub', apex: 9 } });
  add('rpg_map_marker', [36, 1, 6], { props: { name: 'mail_east', label: 'East Mailbox', color: '#e8443a' } });
  add('mv_fold_torn_wall', [40, 1, 7.5]);
  add('mv_heart_vessel', [40, 1, 9.5]);
  add('fold_w4_card_tower', [44, 1, -5]);
  add('rpg_level_zone', [40, 1, 0], { scale: [2, 1, 2], props: { min: 1, max: 3 } });
  add('fold_crumple_ball', [42, 1, 0], { props: { $group: 'east' } }); add('fold_paper_tiger', [38, 1, 3], { yaw: 180, props: { $group: 'east' } });
  // ---- north isle (z 32..48) reached by Envelope Post; Seal Rock beyond a 9 m gap behind the Crane Gap Screen
  table(add, 0, 40, 16, 16);
  add('fold_envelope_post', [0, 1, 35], { props: { name: 'north', to: 'hub', apex: 10 } });
  add('rpg_map_marker', [0, 1, 35], { props: { name: 'mail_north', label: 'North Mailbox', color: '#e8443a' } });
  add('mv_fold_crane_screen', [0, 1, 47.4]);
  table(add, 0, 61, 8, 8);
  add('mv_fold_royal_seal', [0, 1, 61]);
  add('fold_cw_pinwheel', [-4, 1, 40], { props: { radius: 2.6, blades: 4, turn: 4 } });
  add('fold_w4_honeycomb_tree', [5, 1, 42]); add('fold_origami_pine', [-6, 1, 46]);
  // ---- west isle (x -48..-32): the mural tower behind the Wax-Seal Door
  table(add, -22, 0, 20, 4);
  add('mv_fold_wax_seal_door', [-13.5, 1, 0], { yaw: 90 });
  table(add, -40, 0, 16, 16);
  add('fold_flat_lane', [-40, 1, -6], { props: { width: 12, height: 5, ledges: '-4:1.2, -2:2.2, 0:3.2, 2:2.2, 4:1.2' } });
  add('rpg_map_marker', [-34, 1, -4], { props: { name: 'mural_end', label: 'Mural End', color: '#1d2a5c' } });
  add('fold_blotter', [-36, 1, 2], { props: { $group: 'mural' } }); add('fold_ink_blot', [-44, 1, 3], { props: { $group: 'mural' } });
  add('fold_bookworm', [-42, 1, 5], { props: { $group: 'mural' } });
  add('rpg_level_zone', [-40, 1, 0], { scale: [2, 1, 2], props: { min: 3, max: 5 } });
  add('rpg_loot_chest', [-46, 1, -2], { yaw: 90, pid: 'ch_mural', props: { table: 'fold_desk_drawer', look: 'iron', name: 'Mural drawer' } });
  // ---- south: the Great Valley, folded shut by three crease tabs in order (A then B then C)
  add('fold_crease_switch', [3, 1, -11], { props: { channel: 'A' } });
  add('fold_fold_bridge', [0, 1, -12], { yaw: 180, props: { length: 8, width: 3, channel: 'A' } });
  table(add, 0, -22, 4, 4); add('fold_crease_switch', [1.2, 1, -22.5], { props: { channel: 'B' } });
  add('fold_fold_bridge', [0, 1, -24], { yaw: 180, props: { length: 8, width: 3, channel: 'B' } });
  table(add, 0, -34, 4, 4); add('fold_crease_switch', [1.2, 1, -34.5], { props: { channel: 'C' } });
  add('fold_fold_bridge', [0, 1, -36], { yaw: 180, props: { length: 8, width: 3, channel: 'C' } });
  add('signpost', [-2.5, 1, -10], { props: { text: 'The Great Valley: strike the crease tabs in order. Each one folds the next stretch shut.' } });
  // far rim + dojo ring (z -44..-60)
  table(add, 0, -52, 20, 16);
  add('rpg_map_marker', [0, 1, -46], { props: { name: 'valley_far', label: 'Valley Far Rim', color: '#3bb273' } });
  add('fold_master_crease', [-6, 1, -47], { yaw: 45, props: { dialogue: 'fold_crease', wander: 0 } });
  add('rpg_level_zone', [0, 1, -52], { scale: [2.5, 1, 2], props: { min: 4, max: 6 } });
  for (const [x, z] of [[3, -52], [6, -55], [0, -56]]) add('fold_paper_samurai', [x, 1, z], { yaw: 180, props: { $group: 'dojo' } });
  add('mv_fold_bone_folder', [6, 1, -50]);
  add('fold_w4_garland', [0, 1, -58]);
  add('mv_save_station', [-8, 1, -56], { props: { style: 'fold', name: 'Rim Lantern' } });
  // Empress Kirigami's court past the Dojo Screen and a painted bridge (z -66..-90)
  add('mv_fold_dojo_screen', [0, 1, -60]);
  add('fold_ink_easel', [3, 1, -60.6], { yaw: 180, props: { shape: 'line', length: 8 } });
  table(add, 0, -80, 24, 20);
  add('rpg_map_marker', [0, 1, -74], { props: { name: 'kirigami_court', label: 'Kirigami Court', color: '#e8443a' } });
  add('fold_empress_kirigami', [0, 1, -82], { yaw: 0, props: { $rank: 'boss' } });
  add('rpg_loot_chest', [8, 1, -88], { yaw: -90, pid: 'ch_court', props: { table: 'fold_royal_archive', look: 'royal', name: 'Royal archive' } });
  add('fold_pagoda', [-10, 1, -88]); // Empress Kirigami drops the Goal Star add('fold_pagoda', [10, 1, -76]);
  return { version: 1, name: 'Paperfold Kingdom: The Scriptorium Isles', franchise: 'fold',
    settings: { sky: 'day', killY: -14, timeLimit: 0, music: 'fold', objectives: [{ type: 'reach_goal', label: 'Find the Missing Page: explore the isles, earn the Bone Folder and face Empress Kirigami' }], objectiveMode: 'all' },
    ext: { rpg: rpgData(), dialogues: DIALOGUES, quest: { start: 'all', map: true, deep: true, areaNames: { hub: 'Scriptorium', east: 'East Isle', north: 'North Isle', west: 'Mural Isle', south: 'Great Valley' } } }, parts: P };
}

let _w4 = null;
export const showcasesW4 = () => (_w4 ||= [thousandFoldDojo(), scriptoriumIsles(), origamiOverpass()]);
