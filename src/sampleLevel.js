// Integrator owns (Wave 5 polish: QA-meadow). Built-in showcase level "Sunny Summit", the first level players see:
// meadow (guide, sword, crates, trotter) -> fireball card -> ramp hill of spikies -> lake (boat / toad) -> bow + checkpoint
// -> machine canyon over lava -> fort (switch door, key, cannon) -> summit boss (lands you safely short of the arena).
const P = [];
const add = (type, pos, o = {}) => P.push({ id: 's' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });

// 1. Meadow (top y=1)
add('ground_slab', [0, 0, 8], { scale: [3, 1, 3] });
add('start', [0, 1, 0]);
add('npc_meadow_farmer', [-2.6, 1, 2.6], { yaw: 2.4, props: { name: 'Farmer Tilly', wander: 0, bark: 'Psst! Over here!',
  lines: 'Welcome to Sunny Summit! Big Grumble ran off with the Star, all the way up to the peak.|Take that wooden sword: {attack} swings it. Crates break, baddies bonk!|Spikies hurt to stomp, so grab the Fireball card by the hill and cast it with {cast}.|Trotter by the trees loves a gallop. {action} to ride. Good luck!' } });
add('gear_base_wooden_sword', [2.2, 1, 3]);
// R3-A wayfinding: a start sign (the farmer tells the story; this says where to go), and one at the cannon
add('signpost', [-3, 1, 7.6], { scale: [1.3, 1.3, 1.3], props: { text: 'To the summit! Follow the coins' } });
add('coin_line', [0, 1, 5], { props: { count: 5, spacing: 1.5 } });
add('enemy_walker', [5, 1, 10]);
add('enemy_walker', [-5, 1, 13]);
add('item_box', [-1, 3.6, 9], { props: { contents: 'pu_grow' } });
for (const x of [0, 1, 2]) add('brick', [x, 3.6, 9]);
add('item_box', [3, 3.6, 9], { props: { contents: 'coins' } });
// crate pile to try the sword on
add('fun_crumble_meadow_chunk', [5.5, 1, 15], { props: { drops: 'coins' } });
add('fun_crumble_meadow_chunk', [6.6, 1, 15], { props: { drops: 'coin' } });
add('fun_crumble_meadow_chunk', [6.05, 2, 15], { props: { drops: 'heart', structural: false } });
add('tree', [-9, 1, 2]); add('tree', [9, 1, 6], { props: { variant: 'pine' } }); add('tree', [8, 1, 18], { props: { variant: 'palm' } });
add('tree', [-11, 1, 7], { props: { variant: 'round' } });
add('bush', [-6, 1, 6]); add('bush', [6, 1, 2]);
for (const [x, z] of [[-3, 6], [3, 6.5], [-7, 10], [7, 12], [-2, 16]]) add('flowers', [x, 1, z]);
add('jelly_bouncer', [-8, 1, 16]);
add('coin_ring', [-8, 9, 16], { props: { count: 8, radius: 2 } });
add('travel_trotter', [-8.5, 1, 9.5], { yaw: 0.4 });
add('heart', [9, 1, 10]);
add('enemy_bouncer', [6.5, 1, 8]); // P5: was behind the start and bounced into your back while you read the farmer
add('cloud_platform', [9, 4, 0]); add('cloud_platform', [9, 6.5, -4]);
add('big_coin', [9, 7, -4]);
// spell card right on the path before the hill (spikies ahead can't be stomped)
add('spell_fireball', [0, 1, 18.2]);
add('signpost', [-3, 1, 18.6], { yaw: 0.35, props: { text: 'Spikies? Press {spell1} to pick a spell, then {attack} to cast it. {spell1} again puts it away.' } });

// 2. Ramp hill plateau (top y=3)
add('ramp', [0, 1, 22], { scale: [2, 2, 2] });
add('grass_block', [0, 1, 28], { scale: [6, 2, 4] });
add('enemy_shell', [3, 3, 27]);
add('enemy_spiky', [-2, 3, 30]); add('enemy_spiky', [-4, 3, 27]);
add('spring', [5, 3, 31]);
add('coin_ring', [5, 13, 31], { props: { count: 10, radius: 2.5 } });
add('coin_line', [0, 3, 25], { props: { count: 3, spacing: 1.5 } });
add('mana_potion', [-5, 3, 25]);
add('travel_bounder', [10, 1, 13.5], { yaw: 0 });

// 3. Lake
add('ground_slab', [0, -1, 40], { scale: [3, 1, 2] });
add('water', [0, 0, 40], { scale: [6, 1, 4] });
add('plank_bridge', [-3, 2.7, 40], { scale: [1, 1, 16 / 6] });
add('arc_bridge', [3, 3, 40], { scale: [1, 1, 2] });
add('coin_line', [3, 5.2, 36], { props: { count: 6, spacing: 1.5 } });
add('stairs', [-5, 1, 33], { rot: 2 });
add('stairs', [-8, 1, 47]);
add('boat', [-8, 1, 40]);
add('enemy_fish', [8, 0.2, 38]);
add('enemy_fish', [-6, 0.2, 43]);
add('grass_block', [0, 0, 51], { scale: [6, 3, 3] });
add('hoverboard', [5, 3, 50]);
add('gear_base_bow', [-2.2, 3, 49.6]);
add('enemy_turret', [-5, 3, 52], { rot: 2 });
add('checkpoint', [0, 3, 50]);

// 4. Machine canyon over lava (path top y=3)
add('lava', [0, -1, 67], { scale: [4, 1, 6.5] });
add('moving_platform', [0, 2.5, 57.5], { props: { offset: [0, 0, 5], speed: 3, pause: 0.8 } });
add('grass_block', [0, 0, 66], { scale: [2, 3, 2] });
add('fire_bar', [0, 3, 66], { props: { length: 3.5, speed: 80 } });
add('rotating_platform', [0, 2.1, 72], { props: { speed: 35, shape: 'cross' } });
add('crumble_platform', [0, 2.5, 76.5]);
add('crumble_platform', [0, 2.5, 78.5]);
add('coin_line', [0, 4, 70], { props: { count: 4, spacing: 1.5 } });
add('enemy_flyer', [4, 5, 62]);

// 5. Fort (top y=3)
add('grass_block', [0, 0, 90], { scale: [8, 3, 10] });
add('checkpoint', [-3, 3, 82]);
add('swing_hammer', [0, 3, 85], { rot: 1 });
add('switch', [6, 3, 86], { props: { channel: 'A', mode: 'toggle' } });
add('signpost', [6, 3, 83.4], { yaw: Math.PI, props: { text: 'Step here: gate opens' } });
add('block', [-4.75, 3, 95], { scale: [3.25, 3.5, 0.5], props: { color: '#d8743a', pattern: 'brick' } });
add('block', [4.75, 3, 95], { scale: [3.25, 3.5, 0.5], props: { color: '#d8743a', pattern: 'brick' } });
add('door', [0, 3, 95], { props: { channel: 'A' } });
add('enemy_charger', [-5, 3, 89]);
add('fan', [-6, 3, 84], { props: { strength: 12, height: 9 } });
add('coin_ring', [-6, 8, 84], { props: { count: 6, radius: 1.2, vertical: false } });
add('cloud_platform', [-6, 11, 88]);
add('pu_wings', [-6, 11.6, 88]);
add('conveyor', [4, 3, 91], { props: { speed: 3 } });
add('enemy_turret', [5, 3, 98], { rot: 2 });
add('key', [-5, 3, 98]);
add('cannon', [0, 3, 98], { props: { pitch: 60, power: 23 } });
add('signpost', [2.2, 3, 96.6], { props: { text: 'Hop in the cannon: up to the summit!' } });
add('enemy_bomb', [-3, 3, 98]);
add('fun_crumble_meadow_chunk', [6.5, 3, 96.5], { props: { drops: 'heart' } });

// 6. Summit (top y=9): cannon lands you around z~109; the boss sleeps at the far end until you walk up
add('grass_block', [0, 0, 115], { scale: [8, 9, 9] });
// treasure hut: the fort key opens it (side walls + roof, the cliff closes the back)
add('locked_door', [-5.5, 9, 108]);
add('block', [-7.25, 9, 107], { scale: [0.25, 3.5, 1], props: { color: '#d8743a', pattern: 'brick' } });
add('block', [-3.75, 9, 107], { scale: [0.25, 3.5, 1], props: { color: '#d8743a', pattern: 'brick' } });
add('block', [-5.5, 12.5, 107], { scale: [2, 0.3, 1.1], props: { color: '#c0392b', pattern: 'brick' } });
add('big_coin', [-5.5, 9, 106.8]);
add('enemy_boss', [0, 9, 120], { props: { aggro: 10 } });
add('pu_blaster', [-5, 9, 111]);
add('pu_starshine', [6, 9, 121]);
add('pu_cape', [6, 9, 109]);
add('tree', [-7, 9, 122], { props: { variant: 'pine' } }); add('tree', [7, 9, 115], { props: { variant: 'round' } });
add('heart', [-6, 9, 117]);

export const sampleLevel = { version: 1, name: 'Sunny Summit', settings: { sky: 'day', killY: -30, timeLimit: 0,
  objectives: [{ type: 'reach_goal', label: 'Climb to the summit, beat Big Grumble and grab the Goal Star' }], objectiveMode: 'all' }, parts: P };

