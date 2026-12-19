// volt Wave 4 showcases (built lazily by index.js):
//   lineOfTheNight()     "Line of the Night": a TIGHT linear course run by the eleven clockwork foes (glitch swapper, mirror mime,
//                        laser jumprope, beat bouncer, speed camera, courier swarm (or the grind ribbon), bass drop, sign spinner,
//                        neon centipede ferry, ping & pong, pixel flock bridge) up to the star. Chain tokens reward a no-stop run.
//   voltageCentral()     "Voltage Central": an OPEN, ability-gated exploration map AND the RPG town: six townsfolk with dialogue trees,
//                        the six-quest chain "Lights Out" (levelled security bots in the plaza, the substation, the club, the metro).
//                        Gates: Firewall (Root Access), Circuit Lock (Circuit Suit), Speed Shutter (Skater Rig), Club Door (Master
//                        Mixtape), Turnstile (Metro Card). A wall-run tower climbs to a Battery Heart.
//   basslineBoulevard()  "Bassline Boulevard": the signature NEON SIDE-SCROLLER + RHYTHM RUN. View kit side preset (run +X), mode kit
//                        beat judge on Jump (onBeatPress perfect / good -> score), 124 bpm: beat tiles, beat lasers, bass drop,
//                        jumprope, pixel bridge, beat bouncer, ping & pong, a grind ribbon up and a courier swarm to the star.
import { DIALOGUES, NPC_DIALOGUE, VOLT_RPG } from './town.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // street floor whose TOP is at y = top (universal shape 'ground' is 8 x 1 x 8, origin at its base)
  const floor = (x, z, w, d, top = 1, h = 1, style = 'volt_asphalt') => add('volt_shape_ground', [x, top - h, z], { scale: [r3(w / 8), h, r3(d / 8)], props: { style } });
  // block (2 x 1 x 2) stretched to w x h x d, base at y
  const block = (x, y, z, w, h, d, style = 'volt_concrete') => add('volt_shape_block', [x, y, z], { scale: [r3(w / 2), r3(h), r3(d / 2)], props: { style } });
  const coins = (x0, z0, x1, z1, y, n) => { for (let i = 0; i < n; i++) { const f = n > 1 ? i / (n - 1) : 0; add('volt_chip_coin', [x0 + (x1 - x0) * f, y, z0 + (z1 - z0) * f]); } };
  return { P, add, floor, block, coins };
}

// ================================================================== Line of the Night (course runs toward +Z)
export function lineOfTheNight() {
  const { P, add, floor, block, coins } = builder('ln');
  // 1. start alley: the Glitch Swapper patrols across, the Mirror Mime guards the far end (z -4..20, top 1)
  floor(0, 8, 12, 24);
  add('start', [0, 1, 0]);
  add('signpost', [-3.5, 1, 1.5], { props: { text: 'Line of the Night! Every foe here keeps the beat: watch one bar, then go. Grab chain tokens without stopping for a bonus.' } });
  add('volt_cw_glitch_swapper', [-3, 1, 9], { yaw: 90, props: { shape: 'line', length: 6, radius: 5, every: 8 } });
  add('volt_cw_mirror_mime', [0, 1, 16], { props: { width: 8, depth: 6 } });
  coins(0, 4, 0, 12, 1.6, 4); add('volt_chain_token', [2, 1.6, 6]);
  add('volt_neon_sign', [5.2, 1, 4], { yaw: -90, props: { text: 'LINE OF THE NIGHT', neon: 'magenta', pole: true } });
  // 2. jumprope + the Beat Bouncer at the club gap (z 20..36)
  floor(0, 28, 12, 16);
  add('volt_cw_laser_jumprope', [0, 1, 23], { props: { span: 6, beatsPerTurn: 2 } });
  block(-4.5, 1, 31, 3, 3, 4, 'volt_neon'); block(4.5, 1, 31, 3, 3, 4, 'volt_neon');
  add('volt_cw_beat_bouncer', [0, 1, 31], { props: { hits: 3 } });
  add('signpost', [3.5, 1, 26], { props: { text: 'The bouncer only feels hits ON the beat: three on-beat hits and he is out. Off-beat? He shoves you back.' } });
  add('checkpoint', [3, 1, 35]); add('volt_chain_token', [0, 1.6, 27]);
  // 3. Speed Camera, then the gap: ride the Courier Swarm, or grind the ribbon (z 36..56)
  floor(0, 40, 12, 8);
  add('volt_cw_speed_camera', [0, 1, 40], { props: { width: 6, min: 7 } });
  add('volt_cw_courier_swarm', [-1.5, 0.6, 44.5], { props: { count: 4, range: 11, speed: 2.5 } });
  add('volt_grind_ribbon', [3.5, 1, 42], { props: { shape: 'line', length: 16, neon: 'cyan' } });
  add('signpost', [-4, 1, 42], { props: { text: 'Fast past the speed camera! Then ride the courier drones across, or jump onto the cyan rail and grind.' } });
  // 4. Bass Drop corridor, the Sign Spinner and a kicker up to the high street (z 56..76)
  floor(0, 66, 12, 20);
  block(-3.6, 1, 63, 2, 3.5, 5); block(3.6, 1, 63, 2, 3.5, 5);
  add('volt_cw_bass_drop', [0, 1, 63], { props: { pattern: 'x...x...x.x.x...', lift: 5 } });
  add('volt_cw_sign_spinner', [-3, 1, 72], { props: { faces: 'RSBS', beats: 4 } });
  add('volt_launch_kicker', [3, 1, 72], { props: { ratio: 0.9, min: 6 } });
  add('signpost', [0, 1, 68], { props: { text: 'Up to the high street: bounce off the spinner\'s B face, or hit the kicker at full speed.' } });
  coins(0, 58, 0, 68, 1.6, 4); add('volt_chain_token', [0, 1.6, 66]);
  // 5. high street (top 5, z 76..92) and the Neon Centipede ferry over the drop (z 92..104)
  floor(0, 84, 12, 16, 5, 5, 'volt_concrete');
  add('checkpoint', [3, 5, 80]);
  add('volt_cw_neon_centipede', [0, 4.3, 95], { props: { segments: 6, range: 9, speed: 1.8, pulse: 1.6 } });
  add('signpost', [-4, 5, 88], { props: { text: 'Ride the centipede\'s dark segments: the red light running down its back shocks. Stomp its yellow head to stop it.' } });
  // 6. landing, Ping & Pong over the next gap (z 104..120, gap 120..128)
  floor(0, 112, 12, 16, 5, 5, 'volt_concrete');
  add('volt_cw_ping_pong', [0, 5, 120], { props: { gap: 8, arc: 2.5, beatsPerShot: 2 } });
  add('volt_chain_token', [0, 8, 124]);
  floor(0, 134, 12, 12, 5, 5, 'volt_concrete');
  add('checkpoint', [3, 5, 130]);
  // 7. the Pixel Flock bridge (gap 140..148) and the star (z 148..164)
  add('volt_cw_pixel_flock', [0, 5, 140], { props: { length: 8, bars: 1 } });
  add('signpost', [-4, 5, 136], { props: { text: 'The pixels make a bridge for one bar, then swarm for one bar. Cross while they hold!' } });
  floor(0, 156, 12, 16, 5, 5, 'volt_concrete');
  add('goal_star', [0, 6, 160]);
  coins(0, 150, 0, 156, 5.6, 3);
  // skyline dressing either side
  for (const [x, z, n] of [[-12, 4, 'cyan'], [12, 20, 'magenta'], [-13, 44, 'acid'], [13, 64, 'cyan'], [-12, 96, 'magenta'], [12, 120, 'acid'], [-12, 150, 'cyan']]) add('volt_skyscraper', [x, z > 75 ? -10 : -6, z], { props: { neon: n } });
  add('volt_water_tank', [-4.5, 5, 108]); add('volt_vent_stack', [4.5, 5, 136]); add('volt_billboard', [-5, 5, 150], { yaw: 30 });
  return {
    version: 1, name: 'Voltage City: Line of the Night', franchise: 'volt',
    settings: { sky: 'neon', killY: -14, timeLimit: 0, gravity: 1, music: 'volt', bpm: 124, objectives: [{ type: 'reach_goal', label: 'Run the Line of the Night: every foe keeps the beat. Reach the star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Voltage Central (exploration + RPG town)
export function voltageCentral() {
  const { P, add, floor, block, coins } = builder('vc');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  const npc = (type, pos, yaw, name, wander = 1, pid) => add(type, pos, { yaw, pid, props: { name, dialogue: NPC_DIALOGUE[type], wander } });
  // a wall line with a 4.4 m opening for a gate; along X (axis 'x') or Z (axis 'z'), from a to b, gap centred on c
  const wallLine = (axis, fixed, a, b, c, h = 5) => { const g = 2.2; for (const [s, e] of [[a, c - g], [c + g, b]]) { if (e - s < 0.5) continue; const m = (s + e) / 2, L = e - s; if (axis === 'x') block(m, 1, fixed, L, h, 1, 'volt_neon'); else block(fixed, 1, m, 1, h, L, 'volt_neon'); } };
  // ---- PLAZA / TOWN (x -24..24, z -24..24, top 1)
  floor(0, 0, 48, 48, 1, 1, 'volt_concrete');
  add('start', [0, 1, 14], { yaw: 180 });
  add('rpg_signpost', [3, 1, 12], { pid: 'wp_plaza', yaw: 180, props: { name: 'Voltage Central' } });
  add('signpost', [-3, 1, 12], { props: { text: 'Voltage Central. Folk with a gold ! have work. Open the journal for quests, bag and map. The city is going dark...' } });
  add('rpg_quest_giver', [-4, 1, 4], { yaw: 90, pid: 'g_nyx', props: { name: 'Hacker Nyx', look: 'merchant', style: 'volt', quest: VOLT_RPG.quests.map((q) => q.id).join(', '), lines: 'Someone is switching the city off, block by block.' } });
  npc('npc_volt_nyx', [-6, 1, 2], 90, 'Hacker Nyx', 0);
  npc('npc_volt_dash', [6, 1, 6], -90, 'Courier Dash', 2);
  npc('npc_volt_brothwell', [-14, 1, -6], 90, 'Mr. Brothwell', 0);
  npc('npc_volt_juno', [-16, 1, 6], 90, 'Juno the Shaper', 1);
  npc('npc_volt_lark', [10, 1, 18], 180, 'DJ Lark', 1);
  // plaza dressing + services
  add('volt_noodle_stand', [-18, 1, -8], { yaw: 90 }); add('volt_holo_kiosk', [8, 1, -4]); add('volt_bus_shelter', [16, 1, 21], { yaw: 180 });
  add('volt_lobby_front', [-18, 1, 16], { yaw: 90 }); add('volt_crosswalk_street', [0, 1, -12]);
  add('vendor_stall', [-10, 1, -14], { yaw: 0, props: { title: 'Brothwell\'s Noodles & Batteries', stock: 'rpg:heart_tonic:8, rpg:grand_tonic:30' } });
  add('mv_save_station', [8, 1, 10], { props: { name: 'Bus Stop', style: 'volt' } }); add('rpg_rest_spot', [10, 1, 12], { props: { name: 'Bus Stop' } });
  add('mv_map_station', [-2, 1, -2], { props: { area: 'all', style: 'volt' } });
  add('rpg_stat_shrine', [0, 1, -8], { pid: 'sh_volt', props: { mode: 'point', stat: 'flow' } });
  add('rpg_loot_chest', [-20, 1, 20], { yaw: 90, pid: 'ch_vend', props: { table: 'volt_vending', look: 'iron', name: 'Busted vending machine' } });
  add('volt_street_lamp', [12, 1, 2]); add('volt_street_lamp', [-12, 1, -2]); add('volt_neon_sign', [0, 1, 22], { yaw: 180, props: { text: 'VOLTAGE CENTRAL', neon: 'cyan', pole: true } });
  // ---- EAST: Rail Hub (x 24..60, z -10..10): levelled security bots, Officer Bolt, the Metro Card, Root Access shrine
  floor(42, 0, 36, 20, 1, 1, 'volt_asphalt');
  add('rpg_map_marker', [34, 1, 0], { props: { name: 'rail_hub', label: 'Rail Hub', color: '#2ff3ff' } });
  add('volt_monorail_beam', [42, 1, -8], { yaw: 90 }); add('volt_subway_platform', [42, 1, 7]);
  add('rpg_level_zone', [42, 1, 0], { scale: [2.2, 1, 1.2], props: { min: 1, max: 3 } });
  add('volt_riot_bot', [36, 1, 3], { props: { $group: 'plaza' } }); add('volt_patrol_drone', [44, 1, -3], { props: { $group: 'plaza' } }); add('volt_volt_hound', [50, 1, 2], { props: { $group: 'plaza', $lvl: 2 } });
  add('volt_cw_glitch_swapper', [40, 1, -5], { yaw: 90, props: { shape: 'line', length: 8 } });
  npc('npc_volt_bolt', [30, 1, 6], -90, 'Officer Bolt', 0);
  add('mv_volt_metro_card', [54, 1, -6]);
  add('mv_volt_hack_shrine', [56, 1, 4]);
  add('rpg_loot_chest', [56, 1, -8], { yaw: -90, pid: 'ch_hub', props: { table: 'volt_crate', look: 'iron', name: 'Lost property crate' } });
  room(42, 1, 0, 36, 10, 20, 'Rail Hub', 'Hub');
  //   Speed Shutter (Skater Rig) -> the Rooftop Annex: the Master Mixtape
  wallLine('z', 60, -10, 10, 0);
  add('mv_volt_speed_shutter', [60, 1, 0], { yaw: 90 });
  floor(68, 0, 16, 16, 1, 1, 'volt_steel');
  add('mv_volt_master_mixtape', [70, 1, 0]); add('volt_solar_array', [72, 1, -5]); add('volt_glass_dome', [72, 1, 5]);
  add('mv_volt_battery_heart', [74, 1, 0]);
  room(68, 1, 0, 16, 8, 16, 'Rooftop Annex', 'Hub', { needs: 'ability:volt_skater' });
  // ---- NORTH: Firewall (Root Access) -> the Substation: Circuit Suit
  wallLine('x', -24.5, -12, 12, 0);
  add('mv_volt_firewall_gate', [0, 1, -24.5]);
  floor(0, -38, 24, 28, 1, 1, 'volt_steel');
  add('rpg_map_marker', [0, 1, -36], { props: { name: 'substation', label: 'Substation', color: '#e8ff3a' } });
  add('volt_power_substation', [-6, 1, -44]); add('volt_vent_stack', [7, 1, -46]); add('volt_water_tank', [-8, 1, -30]);
  add('volt_cw_mirror_mime', [0, 1, -34], { props: { width: 10, depth: 8 } });
  add('mv_volt_circuit_shrine', [0, 1, -48]);
  add('rpg_loot_chest', [8, 1, -30], { yaw: -90, pid: 'ch_sub', props: { table: 'volt_server', look: 'iron', name: 'Server rack' } });
  room(0, 1, -38, 24, 10, 28, 'Substation', 'North', { needs: 'ability:volt_hack' });
  // ---- WEST: Circuit Lock (Circuit Suit) -> Juno's skate park: Skater Rig, the wall-run tower to a Battery Heart
  wallLine('z', -24.5, -10, 10, 0);
  add('mv_volt_circuit_lock', [-24.5, 1, 0], { yaw: 90 });
  floor(-42, 0, 36, 24, 1, 1, 'volt_asphalt');
  add('rpg_map_marker', [-34, 1, 4], { props: { name: 'juno_locker', label: 'Juno\'s Locker', color: '#ff2fa8' } });
  add('mv_volt_skater_shrine', [-34, 1, -6]);
  add('volt_wallrun_tower', [-50, 1, 0], { props: { width: 6, floors: 4, ledges: 2 } });
  add('mv_volt_battery_heart', [-50, 17.2, 0]);
  add('volt_cw_neon_centipede', [-44, 1, -8], { yaw: 90, props: { segments: 5, range: 8 } });
  add('volt_beat_tiles', [-30, 1, 8], { yaw: 90, props: { tiles: 4 } });
  add('volt_ad_drum', [-56, 1, 8], { props: { radius: 2.5, height: 5 } });
  room(-42, 1, 0, 36, 22, 24, 'Juno\'s Skate Park', 'West', { needs: 'ability:volt_circuit' });
  // ---- SOUTH-WEST: Club Door (Master Mixtape) -> The Drop: DJ Overdrive
  wallLine('x', 24.5, -22, -2, -12);
  add('mv_volt_club_door', [-12, 1, 24.5]);
  floor(-12, 36, 20, 24, 1, 1, 'volt_neon');
  add('volt_dj_overdrive', [-12, 1, 40], { yaw: 180, props: { $group: 'club', $lvl: 4, $rank: 'elite', arena: 9, dropStar: false } });
  add('volt_beat_lasers', [-18, 1, 30], { props: { beams: 3, width: 4 } });
  add('rpg_loot_chest', [-4, 1, 46], { yaw: -90, pid: 'ch_club', props: { table: 'volt_crate', look: 'iron', name: 'DJ booth stash' } });
  room(-12, 1, 36, 20, 10, 24, 'The Drop', 'Club', { needs: 'item:volt_mixtape_master' });
  // ---- SOUTH-EAST: Turnstile (Metro Card) -> the metro: the Midnight Express and the star
  wallLine('x', 24.5, 2, 24, 12);
  add('mv_volt_turnstile', [12, 1, 24.5]);
  floor(13, 42, 22, 36, 1, 1, 'volt_steel');
  add('rpg_level_zone', [13, 1, 42], { scale: [1.3, 1.2, 2.2], props: { min: 4, max: 6 } });
  add('rpg_map_marker', [13, 1, 40], { props: { name: 'last_stop', label: 'Last Stop', color: '#8a4dff' } });
  add('volt_midnight_express', [13, 1, 44], { props: { $group: 'metro', $lvl: 6, $rank: 'boss', $loot: 'boss', arena: 10, dropStar: false } });
  add('goal_star', [13, 2.5, 58]);
  room(13, 1, 42, 22, 12, 36, 'Last Stop', 'Metro', { needs: 'item:volt_metro_card' });
  room(0, 1, 0, 48, 10, 48, 'Voltage Central', 'Plaza');
  coins(-4, 18, 4, 18, 1.6, 3); coins(26, 0, 32, 0, 1.6, 3);
  for (const [x, z, n] of [[-30, -30, 'cyan'], [30, -24, 'magenta'], [-34, 30, 'acid'], [36, 30, 'cyan'], [30, 20, 'violet']]) add('volt_skyscraper', [x, -6, z], { props: { neon: n } });
  return {
    version: 1, name: 'Voltage City: Voltage Central', franchise: 'volt',
    settings: { sky: 'neon', killY: -12, timeLimit: 0, gravity: 1, music: 'volt', objectives: [{ type: 'reach_goal', label: 'Lights Out: earn your rigs, take back the club and derail the Midnight Express' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { Plaza: 'Voltage Central', Hub: 'Rail Hub', North: 'The Substation', West: 'Juno\'s Skate Park', Club: 'The Drop', Metro: 'Last Stop' } }, rpg: VOLT_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}

// ================================================================== Bassline Boulevard (side-scroller rhythm run along +X, lane z = 0)
export function basslineBoulevard() {
  const { P, add, coins } = builder('bb');
  // street run from x0 to x1 with its TOP at y = top, 4 m deep (shape 'block' is 2 x 1 x 2, origin at its base)
  const run = (x0, x1, top, style = 'volt_asphalt', h) => { const H = h ?? Math.max(2, top + 6); return add('volt_shape_block', [(x0 + x1) / 2, top - H, 0], { scale: [r3((x1 - x0) / 2), H, 2], props: { style } }); };
  const hud = (type, anchor, x, y, props) => add(type, [0, 0, 0], { props: { anchor, x, y, ...props } });
  const sign = (x, y, text) => add('signpost', [x, y, -1.4], { props: { text } });
  // 1. start (x -6..14)
  run(-6, 14, 1); add('start', [0, 1, 0], { yaw: 90 });
  sign(3, 1, 'Bassline Boulevard! Run with {left} {right}. Press {jump} ON the beat for points: the whole street keeps time.');
  coins(5, 0, 12, 0, 1.8, 4);
  // 2. Beat Tiles over the first pit (x 14..26)
  add('volt_beat_tiles', [14, 1, 0], { yaw: 90, props: { tiles: 6, beats: 1 } });
  // 3. Beat Lasers (x 26..42), checkpoint
  run(26, 42, 1, 'volt_concrete');
  add('volt_beat_lasers', [29, 1, 0], { yaw: 90, props: { beams: 4, spacing: 2, width: 3, pattern: '0.1.2.3.' } });
  add('checkpoint', [39, 1, 0]); coins(29, 0, 35, 0, 2.6, 4);
  // 4. Bass Drop and the Laser Jumprope (x 42..56)
  run(42, 56, 1);
  add('volt_cw_bass_drop', [46.5, 1, 0], { props: { pattern: 'x...x...x...xx..', lift: 4.5 } });
  add('volt_cw_laser_jumprope', [52, 1, 0], { yaw: 90, props: { span: 3, beatsPerTurn: 2 } });
  // 5. Pixel Flock bridge (x 56..64)
  add('volt_cw_pixel_flock', [56, 1, 0], { yaw: 90, props: { length: 8, bars: 1 } });
  sign(54.5, 1, 'Pixels: a bridge for one bar, a swarm for the next.');
  // 6. the Beat Bouncer (x 64..80): three hits on the beat
  run(64, 80, 1, 'volt_neon');
  add('volt_cw_beat_bouncer', [71, 1, 0], { yaw: -90, props: { hits: 3 } });
  sign(66, 1, 'The bouncer only feels {attack} on the beat. Three and he is out!');
  add('checkpoint', [77, 1, 0]);
  // 7. Ping & Pong over the gap (x 80..88)
  add('volt_cw_ping_pong', [80, 1, 0], { yaw: 90, props: { gap: 8, arc: 2.2, beatsPerShot: 2 } });
  // 8. Speed Camera, grind ribbon up to the high street (x 88..106, top 1; high street 106..124, top 4)
  run(88, 106, 1);
  add('volt_cw_speed_camera', [94, 1, 0], { yaw: 90, props: { width: 3, min: 6 } });
  add('volt_grind_ribbon', [98, 1, 0], { yaw: 90, props: { shape: 'line', length: 9, rise: 2.4, neon: 'magenta' } });
  add('vw_ledge', [103.5, 2.6, 0], { props: { legs: 1.6, look: 'metal' } });
  run(106, 124, 4, 'volt_concrete');
  coins(108, 0, 118, 0, 5, 5);
  // 9. Courier Swarm over the last pit (x 124..136), the star (x 136..152)
  add('volt_cw_courier_swarm', [124.5, 3.6, 0], { yaw: 90, props: { count: 4, range: 11, speed: 2.4 } });
  run(136, 152, 4, 'volt_neon');
  add('goal_star', [146, 5, 0]);
  // backdrop: the city skyline in parallax
  for (const [x, s] of [[30, 4], [100, 4.4], [170, 4]]) add('vw_backdrop', [x, -6, -28], { scale: [s, 1.4, 1], props: { look: 'city', parallax: 0.5 } });
  for (const [x, n] of [[8, 'magenta'], [48, 'cyan'], [92, 'acid'], [130, 'violet']]) add('volt_skyscraper', [x, -10, -12], { props: { neon: n } });
  // HUD (mode kit): score, beat tip
  hud('md_hud_counter', 'tc', 0, 8, { var: 'Score', icon: 'star', label: 'Score', color: '#ff2fa8', size: 'l' });
  hud('md_hud_message', 'bc', 0, -40, { text: 'Jump on the beat: {jump}', color: '#2ff3ff' });
  return {
    version: 1, name: 'Voltage City: Bassline Boulevard', franchise: 'volt',
    settings: { sky: 'neon', killY: -10, timeLimit: 0, gravity: 1, music: 'volt', bpm: 124, objectives: [{ type: 'reach_goal', label: 'Ride the beat down Bassline Boulevard to the star' }], objectiveMode: 'all' },
    ext: {
      v: 3,
      view: { preset: 'side', side: { axis: 90, layers: 1 } },
      mode: { win: 'goal', time: 0, medals: [40, 90, 150], beat: { on: true, key: 'jump' }, combo: { on: true, window: 2.5, max: 5 }, title: 'Bassline Boulevard' },
      rules: [
        { id: 'bb1', name: 'Perfect beat', when: { on: 'onBeatPress', item: 'perfect' }, then: [{ do: 'addScore', value: 3 }] },
        { id: 'bb2', name: 'Good beat', when: { on: 'onBeatPress', item: 'good' }, then: [{ do: 'addScore', value: 1 }] },
        { id: 'bb3', name: 'Chips score', when: { on: 'collectedAny', group: '#volt_chip_coin' }, then: [{ do: 'addScore', value: 1 }] },
      ],
    },
    parts: P,
  };
}
