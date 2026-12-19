// carni showcase "Cogwork Carnival": Bulb-Arch entrance (barker, first wind-up platform) -> the Midway (stalls, Tin Duck
// Gallery, High Striker, Juggle Jack, Pie Flinger, Popcorn Kettle, Tin Drummer) -> Ride Row (Key Keeper's limited winds,
// Wind-Up Carousel powering a Belt Pulley that holds the Music-Box Gate open, Music-Box Lift, mounts) -> Acrobat Alley
// (high wire + Tightrope Tabby, trapeze, safety net, drawbridge, Human Cannonball) -> Carousel Cavalry mini-boss -> the Big
// Top: three rings, the sweeping clock hand and Ringmaster Overwind. Built lazily (function).
export function buildShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'carni' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const Y = 0.5;
  // ---- 1. Entrance (z -8..14)
  add('carni_midway_path', [0, 0, 3], { scale: [4, 1, 5.5] });
  add('start', [0, Y, -6]);
  add('carni_bulb_arch', [0, Y, 0]);
  add('carni_npc_barker', [-3, Y, -3], { props: { wander: 1 } });
  add('carni_ticket_booth', [5.5, Y, -4], { yaw: -90 });
  add('carni_lamp_post', [-6.5, Y, 5]); add('carni_lamp_post', [6.5, Y, 5]);
  add('carni_ticket', [0, Y, 4]); add('carni_ticket', [0, Y, 5.5]); add('carni_ticket', [0, Y, 7]);
  add('gear_carni_juggling_clubs', [4, Y, 3]);
  add('spell_carni_master_key', [-4, Y, 3]);
  // R3-A wayfinding: start sign, the Ride Row gate rule, a tip before the Cavalry
  add('signpost', [2.6, Y, 7.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Hop on the wind-up platform!' } });
  // first wind-up lesson: a pit crossed by a Wind-Up Platform
  add('carni_wind_platform', [0, 0, 13], { props: { dz: 7, speed: 2.5, per: 8 } });
  add('carni_boardwalk', [0, 0, 24.5], { scale: [4, 1, 1] });
  // ---- 2. The Midway (z 23..44)
  add('carni_sawdust_floor', [0, 0, 34], { scale: [5, 1, 5] });
  add('checkpoint', [0, Y, 24]);
  add('carni_game_stall', [-7, Y, 28], { yaw: 90 }); add('carni_popcorn_stand', [-7.5, Y, 33], { yaw: 90 });
  add('carni_duck_gallery', [7.5, Y, 30], { yaw: -90, props: { channel: 'D' } });
  add('gear_carni_cork_popgun', [4.5, Y, 27]);
  add('carni_high_striker', [7.5, Y, 38], { yaw: -90, props: { channel: 'E' } });
  add('gear_carni_winding_mallet', [5, Y, 36]);
  add('carni_juggle_jack', [-3, Y, 38]);
  add('carni_pie_flinger', [3, Y, 42]);
  add('carni_popcorn_kettle', [-7, Y, 40], { yaw: 90 });
  add('carni_tin_drummer', [0, Y, 32]);
  add('carni_bunting_line', [0, Y, 44]);
  add('carni_cotton_candy', [-2, Y, 30]);
  // ---- 3. Ride Row (z 46..70)
  add('carni_midway_path', [0, 0, 55], { scale: [7, 1, 5.5] });
  add('checkpoint', [0, Y, 47]);
  add('carni_key_keeper', [-4, Y, 48], { yaw: 90, props: { winds: 10 } });
  add('carni_npc_keysmith', [4, Y, 48]);
  add('signpost', [-1.4, Y, 50.6], { props: { text: 'Wind the carousel: gate opens' } });
  add('carni_wind_carousel', [-6, Y, 58], { props: { beltOut: 'B', start: 0 } });
  add('carni_belt_pulley', [0, Y, 60], { props: { input: 'B', output: 'C', radius: 0 } });
  add('carni_boardwalk', [0, 0, 68]);
  add('carni_wind_gate', [0, Y, 68], { props: { belt: 'C', per: 6 } });
  add('carni_wind_lift', [7, Y, 55], { props: { height: 5 } });
  add('carni_golden_ticket', [7, Y + 6.6, 55]);
  add('carni_spare_spring', [9, Y, 63]); add('carni_spare_spring', [-10, Y, 62]);
  add('carni_carousel_horse', [3.5, Y, 51], { yaw: 180 });
  add('carni_bumper_car', [-2.5, Y, 52]);
  add('carni_windup_elephant', [10, Y, 48], { yaw: 180 });
  add('carni_hoop_lion', [5, Y, 64]);
  add('carni_balloon_hound', [-3, Y + 1.5, 64]);
  add('carni_mirror_mime', [3, Y, 60]);
  add('carni_ferris_wheel', [-13, Y, 54], { yaw: 90 });
  // ---- 4. Acrobat Alley (z 70..104)
  add('carni_boardwalk', [0, 0, 74], { scale: [3, 1, 2] });
  add('checkpoint', [0, Y, 72]);
  add('carni_tightrope', [0, Y, 80], { props: { length: 8, height: 5 } });
  add('carni_tightrope_tabby', [0, Y + 5.1, 80], { props: { span: 3.5 } });
  add('carni_safety_net', [0, Y, 80]);
  add('carni_jack_spring', [-6.5, Y, 76], { props: { start: 1 } });
  add('gear_carni_balance_pole', [6.5, Y, 76]);
  add('carni_boardwalk', [0, 0, 86], { scale: [3, 1, 1] });
  add('carni_wind_bridge', [0, Y, 88.6], { props: { per: 12 } });
  add('carni_boardwalk', [0, 0, 98], { scale: [3, 1, 2.5] });
  add('carni_stilt_strider', [-3, Y, 98]);
  add('carni_wobble_cyclist', [3, Y, 100]);
  add('carni_helter_skelter', [-9, 0, 96]);
  add('carni_wind_trapeze', [9, 0, 90], { yaw: 90, props: { start: 1 } });
  add('carni_human_cannon', [4, Y, 101.5], { props: { pitch: 40, power: 24, free: true, per: 30 } });
  add('carni_spare_spring', [6.5, Y, 100]);
  add('carni_coaster_hill', [-4, Y, 106.5]);
  add('carni_cannon_clown', [-8, Y, 100], { yaw: 180 });
  add('spell_carni_spotlight', [0, Y, 96]);
  // ---- 5. Carousel Cavalry (z 108..130)
  add('carni_sawdust_floor', [0, 0, 120], { scale: [5, 1, 5] });
  add('checkpoint', [0, Y, 111.5]); // P5: was at z 109 over the gap before the sawdust floor (respawn fell to death)
  add('carni_carousel_cavalry', [0, Y, 122]);
  add('signpost', [3, Y, 112], { props: { text: 'Stomp dizzy horses, then wind the key' } });
  add('carni_drum_stand', [-7, Y, 114], { props: { height: 'mid', color: 'teal' } }); add('carni_drum_stand', [7, Y, 128], { props: { height: 'tall', color: 'bulb' } });
  add('carni_cotton_candy', [7, Y + 2.6, 128]);
  add('carni_caravan', [-8, Y, 128], { yaw: 20 });
  // ---- 6. The Big Top (z 132..170)
  add('carni_midway_path', [0, 0, 150], { scale: [10, 1, 10] });
  add('checkpoint', [0, Y, 134]);
  add('carni_npc_keysmith', [-4, Y, 135], { props: { lines: 'This is it: the Big Top. The Ringmaster fights across all three rings.|Jump the giant clock hand when it sweeps by!|When his key runs down he slumps over. THAT is when you strike!' } });
  add('carni_circus_ring', [-11, Y, 154]); add('carni_circus_ring', [0, Y, 154]); add('carni_circus_ring', [11, Y, 154]);
  add('carni_ringmaster_overwind', [0, Y, 154], { props: { ringGap: 11 } });
  add('carni_big_top_wall', [0, Y, 166], { yaw: 180 }); add('carni_big_top_wall', [-12, Y, 163], { yaw: 145 }); add('carni_big_top_wall', [12, Y, 163], { yaw: 215 });
  add('carni_tent_pole', [-17, Y, 142]); add('carni_tent_pole', [17, Y, 142]);
  add('carni_clock_tower', [0, Y, 168.5]);
  add('carni_cotton_candy', [-16, Y, 154]); add('carni_cotton_candy', [16, Y, 154]);
  add('spell_carni_encore', [4, Y, 136]);
  return { version: 1, name: 'Cogwork Carnival', settings: { sky: 'sunset', killY: -30, timeLimit: 0,
    objectives: [{ type: 'reach_goal', label: 'Wind your way through the carnival, beat Ringmaster Overwind for the Goal Star' }], objectiveMode: 'all' }, parts: P };

}
