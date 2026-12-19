// realm Wave 4B showcases (built lazily by the index):
//   rampartRun()      "The Rampart Run": a TIGHT linear course run by the realm clockwork: a pawn file in the bailey, the drawbridge
//                     troll's moat, the drill sergeant's yard (HALT freezes the fuse sprite and the pawns), the grimoire's floe moat,
//                     the messenger on the wall-walk (he lights the arrow wall if he reaches his banner), a ladder crew that plants
//                     the only way up the curtain wall, a rune sentinel, the wyvern courier's sky and a hex swapper by the star.
//   emberholdKeep()   "Emberhold: Town and Keep": the ABILITY-GATED exploration level and the RPG town in one: the town square
//                     (six townsfolk with dialogue trees, quest givers, the Ember Crown chain, levelled enemies) -> armoury (Knight
//                     Suit) -> Armoury Gate -> wizard's tower (Mage Robe) -> Iron Grate cells -> cellar vault (Boss Key, Vault
//                     Mimic) -> five Crown Shards -> Crown Seal -> the Hollow King's throne room -> star.
//   sunkenDungeon()   "The Sunken Dungeon": signature TOP-DOWN DUNGEON (view kit 'rooms' + puzzle kit): entry hall, a sealed
//                     guard room (shutters until cleared, then a small key), a statue puzzle room (realm puzzle skins), the
//                     crystal-switch hall (orange / blue pillars), the dozing ogre's larder, the boss-key vault behind an element
//                     seal, and the Vault Mimic behind the Boss Door.
//   siegeOfGrimgate() "Siege of Grimgate": signature SIEGE DEFENCE (mode kit: survive 3:00, protect the Ember Hearth): three wave
//                     gates send ladder crews, fuse sprites, gobbins and lantern knights at the fort; the defenders' trebuchets,
//                     oil cauldrons, a gate winch and breakable Fort Walls; the messenger rides for reinforcements.
import { DIALOGUES, REALM_RPG } from './town.js';
import { pzRoom } from '../../packs/heads/puzzle.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // keep-stone ground (realm_shape_block is 2 x 1 x 2, origin at its base) whose TOP is at y = top, h metres thick
  const floor = (x, z, w, d, top = 1, h = 1, style = 'realm_keepstone') => add('realm_shape_block', [x, top - h, z], { scale: [r3(w / 2), h, r3(d / 2)], props: { style } });
  const sign = (x, y, z, text, yaw = 0) => add('signpost', [x, y, z], { yaw, props: { text } });
  return { P, add, floor, sign };
}

// ================================================================== The Rampart Run (course runs toward +Z; bailey top y = 1)
export function rampartRun() {
  const { P, add, floor, sign } = builder('rr');
  const Y = 1;
  // 1. the bailey: a pawn file crosses the lane (z 0..16)
  floor(0, 7, 16, 18, Y, 2, 'realm_cobble');
  add('start', [0, Y, 0]);
  sign(-3, Y, 1.5, 'The Rampart Run! Every foe here runs like clockwork: watch one cycle, then go.');
  add('realm_cw_pawn', [-6, Y, 8], { yaw: 90, props: { cells: 6, step: 2, period: 1, rest: 2 } });
  add('realm_cw_pawn', [6, Y, 12], { yaw: -90, props: { cells: 6, step: 2, period: 1, rest: 2, phase: 0.5 } });
  add('realm_hay_bale', [6, Y, 2]); add('realm_banner_post', [-7, Y, 15]); add('realm_banner_post', [7, Y, 15]);
  // 2. the moat: the drawbridge troll lowers and raises his bridge over it (z 16..26)
  add('realm_cw_drawbridge_troll', [0, Y, 15.4], { props: { length: 9, width: 3.2, down: 3.5, up: 2.5 } });
  sign(3, Y, 14.5, 'Cross while the bridge is down. Stomp the troll while it is down and it STAYS down.');
  add('water_sea', [0, -3, 60], { props: { tint: '#2f6f8a', surface: 'ripple' } }); // the moats (and everything under the course)
  // 3. the drill yard: the sergeant's HALT freezes every clockwork thing near him (z 26..42)
  floor(0, 34, 16, 16, Y, 2, 'realm_cobble');
  add('checkpoint', [0, Y, 27]);
  add('realm_cw_drill_sergeant', [-6, Y, 34], { yaw: 90, props: { orders: 'MMHA', radius: 10 } });
  add('realm_cw_fuse_sprite', [0, Y, 34], { props: { shape: 'circle', radius: 4, speed: 3, blast: 1.8 } });
  sign(4.5, Y, 28, 'HALT! The sergeant freezes every clockwork foe near him: run past on the halt.');
  add('realm_weapon_rack', [7, Y, 40], { yaw: -90 });
  // 4. the grimoire's moat: ice floes on the frost page, fire on the flame page (z 42..60)
  add('realm_cw_grimoire', [0, Y, 42.2], { props: { floes: 5, spacing: 3, frost: 4, flame: 1.8, blank: 1.6, hover: 2.2 } });
  sign(-3, Y, 41, 'Hop the floes while the frost page is open. The blank page: stomp the book!');
  // 5. the wall-walk: the messenger runs for his banner; if he reaches it the arrow wall wakes (z 60..82)
  floor(0, 71, 10, 22, Y, 2, 'realm_keepstone');
  add('checkpoint', [0, Y, 61]);
  add('realm_cw_messenger', [-3.5, Y, 62], { props: { length: 16, speed: 3.5, wait: 2, channel: 'A', latch: true } });
  add('realm_arrow_wall', [4.6, Y, 74], { yaw: -90, props: { channel: 'A', rate: 1.2, range: 10 } });
  sign(3, Y, 62.5, 'Stop the messenger before he reaches his banner, or the arrow wall wakes up!');
  add('realm_crenel_wall', [-5.6, Y, 68], { yaw: 90 }); add('realm_crenel_wall', [-5.6, Y, 76], { yaw: 90 });
  // 6. the curtain wall: a ladder crew plants the only way up (z 82..92, upper rampart top y = 6)
  floor(0, 87, 12, 10, Y, 2, 'realm_cobble');
  add('realm_cw_ladder_crew', [0, Y, 82.5], { props: { reach: 8, height: 5, speed: 1.8, stay: 6, rest: 2 } });
  floor(0, 97, 14, 10, 6, 7, 'realm_keepstone');
  sign(-3, Y, 83, 'The gobbins carry the only ladder up the wall. Climb it while it stands.');
  add('realm_castle_stairs', [6.5, Y, 88], { yaw: 0, scale: [0.6, 1, 0.6] });
  // 7. the rampart top: rune sentinel, wyvern courier overhead, hex swapper by the star (z 92..120)
  add('checkpoint', [0, 6, 94]);
  add('realm_cw_rune_sentinel', [0, 6, 99], { props: { cycle: 'fire, frost', hold: 3, range: 4 } });
  floor(0, 110, 8, 12, 6, 7, 'realm_keepstone');
  add('realm_cw_wyvern_courier', [0, 6, 110], { props: { shape: 'circle', radius: 6, speed: 3.5, alt: 4, carry: 0.25 } });
  floor(0, 122, 12, 12, 6, 7, 'realm_keepstone');
  add('realm_cw_hex_swapper', [4, 6, 122], { props: { period: 5, range: 6, hover: 2.4 } });
  add('goal_star', [0, 7, 126]);
  add('realm_knight_statue', [-4.5, 6, 126]); add('realm_banner_post', [4.5, 6, 127]);
  for (const [x, z] of [[-12, 30], [12, 46], [-12, 70], [12, 96]]) add('realm_round_tower', [x, -1, z]);
  for (const [x, z] of [[-14, 10], [14, 22], [-14, 56]]) add('realm_great_oak', [x, -1, z]);
  
  return {
    version: 1, name: 'Emberhold: The Rampart Run', franchise: 'realm',
    settings: { sky: 'day', killY: -6, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Run the ramparts and grab the star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Emberhold: The Ember Crown (quest kit + RPG town)
export function emberholdKeep() {
  const { P, add, floor, sign } = builder('ek');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  const G = 1; // town ground top
  // meadow round the town, with a hole over the sunken cellar vault (x -12..12, z 22..52)
  floor(-46, 0, 68, 160, G - 1, 2, 'realm_meadow'); floor(46, 0, 68, 160, G - 1, 2, 'realm_meadow');
  floor(0, -29, 24, 102, G - 1, 2, 'realm_meadow'); floor(0, 66, 24, 28, G - 1, 2, 'realm_meadow');
  // ---- TOWN SQUARE (hub, 0,0): townsfolk, quest givers, services
  floor(0, 0, 36, 32, G, 1, 'realm_cobble');
  add('start', [0, G, 12], { yaw: 180 });
  sign(-3, G, 13, 'Emberhold. Talk to the folk with a gold ! (press {action}). Open the journal for quests. Five Crown Shards lift the Crown Seal.');
  add('mv_save_station', [5, G, 12], { props: { style: 'classic', name: 'Town Bench' } });
  add('mv_map_station', [-7, G, 8], { props: { area: 'all' } });
  add('rpg_signpost', [3, G, 14], { pid: 'wp_town', yaw: 180, props: { name: 'Emberhold Square' } });
  add('realm_well', [0, G, 0]);
  add('rpg_quest_giver', [-4, G, -6], { yaw: 0, pid: 'g_isolde', props: { name: 'Queen Isolde', look: 'royal', style: 'realm', quest: 'ember_crown, gate_and_gaol, hollow_king', lines: 'Emberhold stands while its people stand.' } });
  add('npc_realm_queen', [-6, G, -8], { yaw: 20, props: { name: 'Queen Isolde', dialogue: 'isolde_talk', wander: 0 } });
  add('npc_realm_hale', [12, G, 6], { yaw: -90, props: { name: 'Smith Hale', dialogue: 'hale_talk', wander: 1 } }); add('realm_anvil', [14, G, 8]);
  add('rpg_quest_giver', [12, G, 2], { yaw: -90, pid: 'g_hale', props: { name: 'Smith Hale', look: 'merchant', style: 'realm', quest: 'hale_gems', lines: 'Steel remembers.' } });
  add('npc_realm_quillon', [-12, G, -2], { yaw: 90, props: { name: 'Wizard Quillon', dialogue: 'quillon_talk', wander: 1 } });
  add('rpg_quest_giver', [-12, G, 2], { yaw: 90, pid: 'g_quillon', props: { name: 'Wizard Quillon', look: 'elder', style: 'realm', quest: 'tower_robe', lines: 'Magic is mostly patience.' } });
  add('npc_realm_bram', [6, G, -4], { props: { name: 'Squire Bram', dialogue: 'bram_talk', wander: 2 } });
  add('rpg_quest_giver', [8, G, -6], { pid: 'g_bram', props: { name: 'Squire Bram', look: 'child', style: 'realm', quest: 'bram_joust', lines: 'Bet you can\'t!' } });
  add('npc_realm_innkeeper', [-12, G, 10], { yaw: 90, props: { name: 'Innkeeper Maud', dialogue: 'maud_talk', wander: 1 } });
  add('rpg_quest_giver', [-14, G, 6], { yaw: 90, pid: 'g_maud', props: { name: 'Innkeeper Maud', look: 'merchant', style: 'realm', quest: 'vault', lines: 'Wipe your boots.' } });
  add('npc_realm_bard', [3, G, 6], { yaw: 180, props: { name: 'Bard Lirra', dialogue: 'lirra_talk', wander: 2 } });
  add('realm_tavern', [-15, G, 12], { yaw: 90 }); add('realm_market_stall', [14, G, -8], { yaw: -90 }); add('realm_thatched_hut', [15, G, 13], { yaw: -90 });
  add('vendor_stall', [9, G, 13], { yaw: 180, props: { title: 'The Gilded Goose', stock: 'rpg:heart_tonic:8, rpg:grand_tonic:30', keeper: 'npc_realm_innkeeper' } });
  add('rpg_rest_spot', [-9, G, 14], { yaw: 180, props: { name: 'Inn bed' } });
  add('rpg_stat_shrine', [0, G, -12], { pid: 'sh_realm', props: { mode: 'point', stat: 'grit' } });
  add('mv_realm_crown_shard', [-16, G, -14], { pid: 'shard1' });
  room(0, G, 0, 36, 12, 32, 'Emberhold Square', 'town');
  // ---- ARMOURY (east, 34,0): the Knight Suit; the Armoury Gate leads to the gate yard (Brannoc, levels 1-3)
  floor(30, 0, 20, 16, G, 1, 'realm_keepstone');
  add('mv_realm_knight_shrine', [32, G, 0], { pid: 'knight' }); add('realm_armour_stand', [36, G, 4], { yaw: -90 }); add('realm_armour_stand', [36, G, -4], { yaw: -90 }); add('realm_weapon_rack', [28, G, 6.5], { yaw: 180 });
  sign(26, G, -4, 'The Knight Suit: crouch to raise the shield; {action} for a Shield Charge that batters walls.', -90);
  add('mv_realm_armoury_gate', [40.5, G, 0], { yaw: 90, props: { width: 3.5, height: 4 } });
  room(30, G, 0, 20, 10, 16, 'Armoury', 'town');
  floor(54, 0, 26, 24, G, 1, 'realm_cobble');
  add('rpg_level_zone', [54, G, 0], { scale: [1.6, 1, 1.5], props: { min: 1, max: 3 } });
  add('realm_gobbin', [50, G, 4], { props: { $group: 'gate_crew' } }); add('realm_gobbin', [52, G, -5], { props: { $group: 'gate_crew' } }); add('realm_squire_tin', [58, G, 3], { props: { $group: 'gate_crew', $lvl: 2 } });
  add('realm_gatewarden_brannoc', [60, G, 0], { yaw: -90, props: { $group: 'gate', $lvl: 3, $rank: 'boss', $loot: 'realm_hoard', arena: 12 } });
  add('realm_fort_wall', [46, G, 9], { props: { look: 'wall', hp: 4 } });
  add('mv_realm_crown_shard', [46, G, 12], { pid: 'shard2' });
  add('realm_gatehouse', [66, G, 0], { yaw: -90 });
  add('rpg_map_marker', [66, G + 8, 0], { props: { name: 'gate_top', label: 'Gatehouse top', color: '#ffd84a' } });
  add('realm_castle_stairs', [62, G, -8], { yaw: 90, scale: [1, 2, 1] }); floor(66, -8, 4, 4, G + 4, 4); add('realm_castle_stairs', [66, G + 4, -4], { yaw: 0, scale: [1, 2, 1] });
  room(54, G, 0, 26, 14, 24, 'Gate Yard', 'town', { needs: 'ability:knight_suit' });
  // ---- WIZARD'S TOWER (west, -34,0): climb to the Mage Robe; the Iron Grate cells beyond
  floor(-32, 0, 18, 18, G, 1, 'realm_keepstone');
  add('realm_round_tower', [-34, G, 0]);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 1.6; floor(-34 + Math.cos(a) * 4.2, Math.sin(a) * 4.2, 2.2, 2.2, G + 1.4 + i * 1.4, 0.5); }
  floor(-34, 0, 4.4, 4.4, G + 8.4, 0.6); add('mv_realm_mage_shrine', [-34, G + 8.4, 0], { pid: 'mage' });
  add('rpg_map_marker', [-34, G + 8.4, 0], { props: { name: 'tower_top', label: 'Tower top', color: '#b48cff' } });
  add('realm_bookshelf', [-27, G, 6], { yaw: -90 }); add('realm_cw_grimoire', [-28, G, -5], { yaw: 180, props: { floes: 0, hover: 2 } });
  sign(-26, G, -2, 'Climb the tower stair. The Mage Robe: in the air press {action} to blink, even through iron bars.', 90);
  add('mv_realm_iron_grate', [-42, G, 0], { yaw: 90, props: { width: 3.5, height: 3.5 } });
  floor(-52, 0, 18, 14, G, 1, 'realm_flagstone');
  add('realm_barred_cell', [-52, G, 5], { yaw: 0 }); add('realm_barred_cell', [-52, G, -5], { yaw: 180 });
  add('mv_realm_crown_shard', [-56, G, 0], { pid: 'shard3' }); add('realm_forge_gem', [-49, G, 2]); add('realm_forge_gem', [-49, G, -2]);
  add('realm_hex_imp', [-54, G, 3]);
  room(-32, G, 0, 18, 16, 18, 'Wizard\'s Tower', 'town');
  room(-52, G, 0, 18, 10, 14, 'The Cells', 'keep', { needs: 'ability:mage_robe' });
  // ---- CELLAR VAULT (south, 0,34): cracked flagstones down to the vault; the Vault Mimic guards the Boss Key (levels 3-5)
  floor(0, 22, 14, 4, G, 1, 'realm_cobble'); floor(0, 30, 14, 4, G, 1, 'realm_cobble'); floor(-4.5, 26, 5, 4, G, 1, 'realm_cobble'); floor(4.5, 26, 5, 4, G, 1, 'realm_cobble');
  add('mv_realm_cracked_flagstones', [0, G - 0.6, 26], { props: { width: 4, depth: 4 } });
  sign(4, G, 22, 'Hollow flagstones: an Anvil Drop ({crouch} in mid-air) breaks through to the cellar vault.');
  add('mv_ability_shrine', [-5, G, 22], { pid: 'anvil', props: { ability: 'ground_pound', style: 'realm' } });
  floor(0, 40, 22, 22, G - 6, 1, 'realm_flagstone');
  floor(0, 27, 6, 6, G - 6, 1, 'realm_flagstone');
  add('rpg_map_marker', [0, G - 6, 34], { props: { name: 'cellar', label: 'Cellar vault', color: '#ff7a2a' } });
  add('rpg_level_zone', [0, G - 6, 40], { scale: [1.4, 1, 1.4], props: { min: 3, max: 5 } });
  add('realm_vault_mimic', [0, G - 6, 44], { yaw: 180, props: { $group: 'vault', $lvl: 5, $rank: 'boss', $loot: 'realm_hoard', arena: 10 } });
  add('mv_realm_boss_key_chest', [-8, G - 6, 48], { pid: 'bosskey' }); add('mv_realm_crown_shard', [8, G - 6, 48], { pid: 'shard4' });
  add('realm_chandelier', [0, G + 0.5, 40]); add('realm_bone_pile', [6, G - 6, 34]); add('realm_dungeon_pillar', [-8, G - 6, 34]);
  add('realm_magic_lift', [-8, G - 6, 30], { props: { height: 6.2 } });
  room(0, G - 6, 38, 22, 10, 26, 'Cellar Vault', 'keep');
  // ---- THRONE ROOM (north, 0,-44): Crown Seal (5 shards), the Hollow King (levels 5-7), Boss Door to the crown
  floor(0, -22, 8, 12, G, 1, 'realm_keepstone');
  add('mv_realm_crown_seal', [0, G, -28], { props: { width: 4, height: 5 } });
  add('mv_realm_crown_shard', [12, G, -14], { pid: 'shard5' });
  floor(0, -46, 30, 34, G, 1, 'realm_keepstone');
  add('rpg_level_zone', [0, G, -46], { scale: [2, 1, 2.2], props: { min: 5, max: 7 } });
  add('realm_hollow_king', [0, G, -52], { props: { $group: 'throne', $lvl: 7, $rank: 'boss', $loot: 'boss', arena: 14 } });
  for (const [x, z] of [[-10, -36], [10, -36], [-10, -48], [10, -48]]) add('realm_dungeon_pillar', [x, G, z]);
  add('realm_great_hearth', [-14, G, -46], { yaw: 90 }); add('realm_feast_table', [10, G, -42], { yaw: 90 });
  add('mv_realm_boss_door', [0, G, -63], { props: { width: 3.4, height: 4.4 } });
  floor(0, -68, 8, 8, G, 1, 'realm_keepstone'); add('realm_throne', [0, G, -70]); add('goal_star', [0, G + 4, -68]);
  room(0, G, -46, 30, 16, 34, 'Throne Room', 'keep', { needs: 'shards:keep:5' });
  for (const [x, z] of [[-24, -24], [24, -24], [-24, 24], [24, 24]]) add('realm_round_tower', [x, G, z]);
  for (const [x, z] of [[-40, 30], [40, 30], [-44, -30], [44, -30]]) add('realm_great_oak', [x, G, z]);
  return {
    version: 1, name: 'Emberhold: Town and Keep', franchise: 'realm',
    settings: { sky: 'dusk', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Mend the Ember Crown: five shards, the Hollow King, the Boss Door' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { town: 'Emberhold', keep: 'The Keep' } }, rpg: REALM_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}

// ================================================================== The Sunken Dungeon (view kit rooms + puzzle kit)
const ROOM_W = 22, ROOM_D = 14;
export function sunkenDungeon() {
  const { P, add, sign } = builder('sd');
  const room = (name, i, j, doors, o = {}) => {
    const cx = i * (ROOM_W + 2), cz = j * (ROOM_D + 2);
    add('vw_block', [cx, -1, cz], { scale: [(ROOM_W + 2) / 2, 0.5, (ROOM_D + 2) / 3], props: { style: o.floor || 'stone' } });
    add('vw_room_zone', [cx, -0.5, cz], { scale: [(ROOM_W + 2) / 20, 1, (ROOM_D + 2) / 14], props: { name, lock: o.lock || 'off', ...(o.cam ? { camera: o.cam } : {}) } });
    add('mv_room', [cx, 0, cz], { scale: [(ROOM_W + 2) / 16, 0.75, (ROOM_D + 2) / 16], props: { name, area: 'Dungeon' } });
    const wall = (x, z, len, along) => { if (len < 0.5) return; add('vw_dungeon_wall', [x, 0, z], { yaw: along === 'x' ? 0 : 90, scale: [r3(len / 4), 1, 1] }); };
    const hw = ROOM_W / 2 + 0.5, hd = ROOM_D / 2 + 0.5, g = 2;
    for (const [side, along, fixed, half] of [['n', 'x', cz + hd, hw], ['s', 'x', cz - hd, hw], ['e', 'z', cx + hw, hd], ['w', 'z', cx - hw, hd]]) {
      const c = along === 'x' ? cx : cz; const L0 = half + 0.5;
      const put = (a, b) => (along === 'x' ? wall((a + b) / 2, fixed, b - a, 'x') : wall(fixed, (a + b) / 2, b - a, 'z'));
      if (doors.includes(side)) { put(c - L0, c - g); put(c + g, c + L0); } else put(c - L0, c + L0);
    }
    for (const [x, z] of [[-ROOM_W / 2 + 1, -ROOM_D / 2 + 1], [ROOM_W / 2 - 1, ROOM_D / 2 - 1]]) add('realm_torch_post', [cx + x, 0, cz + z]);
    return { cx, cz };
  };
  const doorN = (R) => [R.cx, R.cz + ROOM_D / 2 + 0.5]; const doorE = (R) => [R.cx + ROOM_W / 2 + 0.5, R.cz]; const doorW = (R) => [R.cx - ROOM_W / 2 - 0.5, R.cz];
  // 1. Entry Hall (0,0): sword, pots, the first key door north
  const A = room('Entry Hall', 0, 0, 'n');
  add('start', [A.cx, 0, A.cz - 4]); add('gear_base_wooden_sword', [A.cx - 5, 0, A.cz + 1]);
  sign(A.cx + 3, 0, A.cz - 5.5, 'The Sunken Dungeon. Take the sword ({attack} to swing). Small keys open iron doors; the gold key opens the Boss Door.', 180);
  for (const [x, z] of [[7, 4], [8.5, 4.5], [-8, -4]]) add('base_clay_pot', [A.cx + x, 0, A.cz + z]);
  add('realm_bone_pile', [A.cx + 7, 0, A.cz - 4]); add('realm_crown_coin', [A.cx - 9, 0.4, A.cz + 5]);
  // 2. Guard Room (0,1): sealed until the garrison falls; the seal drops a small key
  const Gd = room('Guard Room', 0, 1, 'nse', { lock: 'clear' });
  for (const [x, z, yaw] of [[0, -ROOM_D / 2 - 0.5, 0], [ROOM_W / 2 + 0.5, 0, 90], [0, ROOM_D / 2 + 0.5, 0]]) add('vw_shutter', [Gd.cx + x, 0, Gd.cz + z], { yaw, props: { mode: 'clear', name: 'Guard Room' } });
  add('realm_room_seal', [Gd.cx, 0, Gd.cz], { scale: [2.6, 1, 1.6], props: { reward: 'key', name: 'Guard Room' } });
  for (const [x, z, t] of [[-6, 3, 'realm_gobbin'], [5, -3, 'realm_bone_rattler'], [7, 4, 'realm_gobbin']]) add(t, [Gd.cx + x, 0, Gd.cz + z]);
  add('realm_heart_potion', [Gd.cx - 9, 0, Gd.cz - 5]);
  // 3. Statue Gallery (1,1): a puzzle room with the realm skins (statues onto rune plates opens the exit), mirror-shield beam
  const S = room('Statue Gallery', 1, 1, 'wn', { floor: 'stone' });
  const pz = pzRoom({ id: 'sdpz', name: 'Statue Gallery', at: [S.cx, 0, S.cz], cell: 2, par: 0, props: { floor: 'stone', camera: 'auto' },
    map: ['########', 'E......#', '#.S..g.#', '#..S...#', '#.g....#', '######X#'], legend: { S: [['realm_pz_statue']], g: [['pz_goal']] } });
  P.push(...pz.parts);
  add('realm_key_door', [doorN(S)[0], 0, doorN(S)[1]], { props: {} });
  sign(S.cx - 9, 0, S.cz - 5, 'Push the knight statues onto the glowing tiles to open the gallery.', 0);
  // 4. Crystal Hall (1,2): crystal switches flip the orange / blue pillars; a rune sentinel and a fuse sprite
  const H = room('Crystal Hall', 1, 2, 'sw');
  for (let k = 0; k < 4; k++) add('realm_crystal_pillar', [H.cx - 6 + k * 4, 0, H.cz + (k % 2 ? 2 : -2)], { props: { channel: 'C', colour: k % 2 ? 'blue' : 'orange' } });
  add('realm_crystal_switch', [H.cx + 8, 0, H.cz - 4], { props: { channel: 'C' } }); add('realm_crystal_switch', [H.cx - 8, 0, H.cz + 4], { props: { channel: 'C' } });
  add('realm_cw_rune_sentinel', [H.cx + 2, 0, H.cz + 4], { props: { cycle: 'fire, frost', hold: 3 } });
  add('realm_cw_fuse_sprite', [H.cx - 4, 0, H.cz], { props: { shape: 'line', length: 8, speed: 2.5 } });
  add('realm_castle_key', [H.cx + 9, 0, H.cz + 5]);
  add('realm_key_door', [doorW(H)[0], 0, doorW(H)[1]], { yaw: 90 });
  // 5. Ogre's Larder (0,2): sneak past the dozing ogre (or wake him); the element seal (fire) hides the boss key
  const O = room('Ogre\'s Larder', 0, 2, 'en');
  add('realm_dozing_ogre', [O.cx - 2, 0, O.cz + 1], { yaw: 90 });
  add('realm_feast_table', [O.cx + 5, 0, O.cz - 3]); add('realm_hay_bale', [O.cx - 8, 0, O.cz - 4]);
  sign(O.cx + 8, 0, O.cz - 5, 'Shh. Walk, don\'t run: hard landings wake the ogre. Fire opens the ember seal.', 0);
  add('realm_font_fire', [O.cx + 8, 0, O.cz + 3]);
  add('realm_element_seal', [O.cx - 6, 0, O.cz + ROOM_D / 2 + 0.5], { props: { element: 'fire' } });
  // 6. Key Vault (0,3) and the Boss Door (east wall) to the Mimic's Hoard (1,3)
  const V = room('Key Vault', 0, 3, 'se');
  add('mv_realm_boss_key_chest', [V.cx - 6, 0, V.cz + 3], { pid: 'sd_bosskey' });
  add('realm_torch_sconce', [V.cx - 9, 0, V.cz - 5], { props: { group: 'vault', order: 1, window: 6, channel: 'D' } }); add('realm_torch_sconce', [V.cx - 9, 0, V.cz + 5], { props: { group: 'vault', order: 2, window: 6, channel: 'D' } });
  add('realm_reward_chest', [V.cx - 3, 0, V.cz - 5], { props: { loot: 'gem' } });
  add('mv_realm_boss_door', [doorE(V)[0], 0, doorE(V)[1]], { yaw: 90, props: { width: 3.4, height: 4 } });
  const M = room('Mimic\'s Hoard', 1, 3, 'w', { floor: 'checker' });
  add('realm_vault_mimic', [M.cx + 3, 0, M.cz], { yaw: -90, props: { arena: 9 } });
  add('goal_star', [M.cx + 8, 0.5, M.cz]);
  add('realm_chandelier', [M.cx, 4, M.cz]);
  return {
    version: 1, name: 'Emberhold: The Sunken Dungeon', franchise: 'realm',
    settings: { sky: 'dusk', killY: -10, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Find the Boss Key and beat the Vault Mimic' }], objectiveMode: 'all' },
    ext: { v: 3, view: { preset: 'rooms', rooms: { transition: 'scroll', camera: 'angled', reset: true }, top: { jump: true } }, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { Dungeon: 'The Sunken Dungeon' } } },
    parts: P,
  };
}

// ================================================================== Siege of Grimgate (mode kit: survive + protect)
export function siegeOfGrimgate() {
  const { P, add, floor, sign } = builder('sg');
  const Y = 1;
  floor(0, 0, 110, 110, Y, 2, 'realm_meadow');
  floor(0, 0, 34, 34, Y + 0.01, 0.5, 'realm_cobble');
  add('start', [0, Y, -6]);
  add('md_guard_target', [0, Y, 4], { props: { hp: 24, regen: 2, name: 'Hearth', color: '#ff7a2a' } });
  sign(-3, Y, -7, 'Siege of Grimgate! Hold for 3:00 and keep the Ember Hearth burning. Trebuchets and oil cauldrons fire on their own; {action} behind a trebuchet to loose it early.');
  // the fort: curtain walls with three gates (north, east, west); the gates are Fort Walls the attackers can blow open
  const wall = (x, z, yaw, len) => { for (let i = 0; i < len; i++) add('realm_crenel_wall', [x + (yaw ? 0 : (i - (len - 1) / 2) * 4), Y, z + (yaw ? (i - (len - 1) / 2) * 4 : 0)], { yaw }); };
  wall(-10, 17, 0, 3); wall(10, 17, 0, 3); wall(-10, -17, 0, 3); wall(10, -17, 0, 3); wall(0, -17, 0, 1);
  wall(17, -10, 90, 3); wall(17, 10, 90, 3); wall(-17, -10, 90, 3); wall(-17, 10, 90, 3);
  for (const [x, z] of [[-17, 17], [17, 17], [-17, -17], [17, -17]]) add('realm_curtain_corner', [x, Y, z], { yaw: x < 0 ? (z > 0 ? 90 : 0) : (z > 0 ? 180 : -90) });
  add('realm_fort_wall', [0, Y, 17], { props: { look: 'gate', hp: 8, channel: 'G' } });
  add('realm_fort_wall', [17, Y, 0], { yaw: 90, props: { look: 'palisade', hp: 5 } });
  add('realm_fort_wall', [-17, Y, 0], { yaw: 90, props: { look: 'wall', hp: 6 } });
  // defenders' engines
  add('realm_trebuchet', [-6, Y, 8], { props: { range: 22, period: 7, damage: 3 } });
  add('realm_trebuchet', [6, Y, 8], { props: { range: 22, period: 7, damage: 3 } });
  add('realm_trebuchet', [8, Y, -4], { yaw: 90, props: { range: 22, period: 8, damage: 3 } });
  add('realm_oil_cauldron', [0, Y + 3.6, 15.6], { props: { period: 6, drop: 3.6, linger: 3 } });
  add('realm_wall_walk', [0, Y + 2.6, 15.4], { scale: [1.2, 1, 1] });
  add('realm_castle_stairs', [-5, Y, 12], { yaw: 0, scale: [0.8, 1.3, 0.8] });
  add('realm_gate_winch', [-14, Y, -3], { yaw: 90, props: { channel: 'W' } });
  add('realm_portcullis', [-17, Y, 0], { yaw: 90, props: { channel: 'W', inverted: true } });
  // the messenger rides out the south postern for reinforcements: when he reaches his banner the knights' gate opens (channel R)
  add('realm_cw_messenger', [0, Y, -12], { yaw: 180, props: { length: 10, speed: 2.5, wait: 30, channel: 'R', latch: true } });
  sign(3, Y, -13, 'The messenger rides for help at 0:30. When his banner flies, Ser Cinder rides through the south gate.');
  add('md_spawner', [0, Y, -30], { props: { name: 'Relief', waves: 'realm_lantern_knight*2', start: 'channel', channel: 'R', cap: 2, rest: 40, advance: 'none', color: '#f2c14e' } });
  // three wave gates outside the walls
  add('md_spawner', [0, Y, 40], { yaw: 180, props: { name: 'North camp', waves: 'realm_gobbin*3 | realm_cw_ladder_crew, realm_gobbin*2 | realm_cw_fuse_sprite, realm_gobbin*3 | realm_lantern_knight, realm_cw_ladder_crew*2', loop: true, ramp: 0.12, cap: 5, rest: 7, interval: 1.4, reward: 'heart' } });
  add('md_spawner', [40, Y, 0], { yaw: -90, props: { name: 'East camp', waves: 'realm_bog_slime*2 | realm_gobbin*3 | realm_cw_fuse_sprite*2, realm_archer_reed', loop: true, ramp: 0.1, cap: 4, rest: 9, interval: 1.6, start: 'channel', channel: 'B' } });
  add('md_spawner', [-40, Y, 0], { yaw: 90, props: { name: 'West camp', waves: 'realm_bone_rattler*3 | realm_cursed_armour, realm_bone_rattler*2 | realm_cw_ladder_crew, realm_hex_imp*2', loop: true, ramp: 0.1, cap: 4, rest: 10, interval: 1.6, start: 'channel', channel: 'C', reward: 'coin' } });
  for (const [x, z] of [[-30, 38], [30, 38], [44, -20], [-44, -20]]) add('realm_tourney_tent', [x, Y, z], { yaw: x > 0 ? -90 : 90 });
  for (const [x, z] of [[-6, 30], [6, 30], [30, -6], [-30, 6]]) add('realm_earthwork', [x, Y, z], { yaw: x === 0 || Math.abs(x) < 10 ? 180 : (x > 0 ? -90 : 90) });
  for (const [x, z] of [[-50, 50], [50, 50], [50, -50], [-50, -50]]) add('realm_great_oak', [x, Y, z]);
  add('realm_banner_post', [-3, Y, 6]); add('realm_banner_post', [3, Y, 6]);
  add('realm_heart_potion', [-12, Y, 12]); add('realm_heart_potion', [12, Y, -12]);
  const hud = (type, anchor, x, y, props) => add(type, [0, 1.2, 0], { props: { anchor, x, y, ...props } });
  hud('md_hud_timer', 'tc', 0, 8, { label: 'Hold', warn: 20 });
  hud('md_hud_icon_row', 'tl', 12, 112, { var: 'Lives', icon: 'heart', max: 3, color: '#ff5d73', label: 'Lives' });
  hud('md_hud_bar', 'tc', 0, 70, { var: 'HearthHP', max: 24, label: 'Ember Hearth', color: '#ff7a2a', icon: 'shield' });
  hud('md_hud_counter', 'tr', -12, 64, { var: 'Defeated', icon: 'skull', label: 'Defeated', color: '#ffd23f' });
  hud('md_hud_message', 'bc', 0, -86, { text: 'Wave [Wave]: hold Grimgate!', show: 'var', var: 'Wave', op: '>=', value: 1, style: 'chip' });
  return {
    version: 1, name: 'Emberhold: Siege of Grimgate', franchise: 'realm',
    settings: { sky: 'sunset', killY: -12, timeLimit: 0, gravity: 1 },
    ext: { v: 3, mode: { win: 'survive', time: 180, lives: 3, protect: true, combo: { on: true, window: 3, max: 5 }, title: 'Siege of Grimgate' },
      rules: [
        { id: 'sg_east', name: 'East camp joins', when: { on: 'timer', value: 45 }, then: [{ do: 'setChannel', channel: 'B', value: 'on' }, { do: 'toast', text: 'The east camp joins the siege!' }] },
        { id: 'sg_west', name: 'West camp joins', when: { on: 'timer', value: 90 }, then: [{ do: 'setChannel', channel: 'C', value: 'on' }, { do: 'toast', text: 'Bone-rattlers from the west!' }] },
      ] },
    parts: P,
  };
}
