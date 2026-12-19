// W5a-SCHOOL Maker's Trail, track B7 Kits: one lesson per kit, each ends with a small playable result. Every scratch level switches its
// kit on (settings.kits) and holds one part of the kit, so the kit's parts are loaded before the first step; need() makes sure anyway.
import { scratch, place, ofType, first, select, patch, setExtKey, ext, count } from '../util.js';
import { playStep, backStep } from './b1_basics.js';

async function need(ed, types) { try { if (types.some((t) => !ed.def(t))) await ed.registry?.ensureFor?.({ parts: types.map((type) => ({ type })) }); } catch (e) {} }
const put = (type, pos, o) => async (ed) => { await need(ed, [type]); place(ed, type, pos, o); };
const has = (type, n = 1) => (ed) => count(ed, type) >= n;
const set = (type, props, label) => async (ed) => { const p = first(ed, type); select(ed, p); patch(ed, p, () => ({ props }), label || 'Edit'); };
const kitLevel = (kit, name, extra, o = {}) => scratch(name, extra, { ...o, settings: { ...(o.settings || {}), kits: [kit] } });
const placeStep = (type, label, say, pos, o = {}) => ({ say, sub: o.sub, target: { palette: type }, done: has(type, o.n || 1), demo: async (ed) => { await need(ed, [type]); for (let i = count(ed, type); i < (o.n || 1); i++) place(ed, type, Array.isArray(pos[0]) ? pos[i] : pos, o.place); } });

// ---- kart: lay pieces on the open end of the last piece (the same placement as the Next piece action), close with the real action
const KT = () => import('../../parts/kit_kart_track.js');
const isPiece = (p) => /^kt_/.test(p.type);
function lastPiece(ed) { const ps = ofType(ed, isPiece).filter((p) => p.type !== 'kt_connector'); return ps[ps.length - 1] || null; }
async function addPiece(ed, type, props = {}) {
  await need(ed, [type]); const m = await KT(); const last = lastPiece(ed); if (!last) return;
  const taken = (s) => ed.store.parts.some((q) => isPiece(q) && q.id !== last.id && m.pieceSockets(q).some((k) => k.type === 'in' && Math.hypot(k.pos[0] - s.pos[0], k.pos[1] - s.pos[1], k.pos[2] - s.pos[2]) < 0.5));
  const sock = m.pieceSockets(last).find((k) => k.type === 'out' && !k.virtual && !taken(k)); if (!sock) return;
  const pl = m.placeOnSocket(sock, type, props);
  const added = ed.addParts([{ type, pos: pl.pos.map((v) => Math.round(v * 1000) / 1000), rot: 0, yaw: Math.round(pl.yaw * 1000) / 1000, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def(type)), ...props, ...(pl.rollIn ? { rollIn: pl.rollIn } : {}) } }], 'Add track piece');
  if (added?.length) ed.setSelection([added[0].id]);
}
const nextStep = (type, label, n, props) => ({ say: `Select the last piece and press **Next piece** on the floating bar, then pick **${label}**.`,
  done: (ed) => count(ed, type) >= n, demo: async (ed) => { const l = lastPiece(ed); select(ed, l); await addPiece(ed, type, props); } });

export default [
  {
    id: 'b7-kart', track: 'B7', title: 'Kart: Loop and Rivals', minutes: 4, blurb: 'Snap pieces, close the loop, race two rivals', keywords: 'kart race track piece loop rival item box',
    start: () => kitLevel('kart', 'Pebble Loop', [['ground_slab', [12, 0, 15], { scale: [8, 1, 9] }], ['kt_grid', [0, 1, 0], { props: { length: 30, gridSlots: 4 } }], ['kart_racer', [3, 1.4, 20], { props: { number: 1 } }]], { ground: false, startZ: 20, settings: {} }),
    finish: { say: 'A closed loop, an item box and two rivals: a race. Track Doctor (in the command search) checks bigger circuits for you.' },
    steps: [
      { ...nextStep('kt_hairpin', 'Hairpin', 1), say: 'Select the **Start Grid** and press **Next piece** on the floating bar, then pick **Hairpin**.', sub: 'Each new piece snaps onto the open end and gets selected, ready for the next.', target: { part: 'kt_grid' } },
      { ...nextStep('kt_straight_long', 'Long Straight', 1), sub: 'The road now runs back alongside the grid.' },
      nextStep('kt_hairpin', 'Hairpin', 2),
      { say: 'With the last hairpin selected, press **Close the loop**: a connector joins it back to the grid.', done: has('kt_connector'),
        demo: async (ed) => { const l = lastPiece(ed); select(ed, l); const m = await import('../../kits/kart/track/editor.js'); m.closeLoop(ed, [l]); } },
      { say: 'Place a **Kart Item Box** on the long straight and two **Kart Rivals** on the grid.', sub: 'Search *kart* in the palette. Rivals each have a personality: pacer, drifter, bully...',
        done: (ed) => count(ed, 'kart_item_box') >= 1 && count(ed, 'kart_rival') >= 2,
        demo: async (ed) => { await need(ed, ['kart_item_box', 'kart_rival']); if (!count(ed, 'kart_item_box')) place(ed, 'kart_item_box', [24, 1.4, 12]); for (let i = count(ed, 'kart_rival'); i < 2; i++) place(ed, 'kart_rival', [i ? 2.5 : -2.5, 1.4, 14], { props: { personality: i ? 'drifter' : 'pacer' } }); } },
      playStep('Play: walk to the kart, press {action} to hop in, and race your rivals round the loop.'),
      backStep(),
    ],
  },
  {
    id: 'b7-battle', track: 'B7', title: 'Battle: Grass and a Rival', minutes: 3, blurb: 'Encounter grass and a pet trainer', keywords: 'pet battle grass encounter trainer rival starter',
    start: () => kitLevel('battle', 'Clover Route', [['bt_starter', [0, 1, -4]], ['goal_star', [0, 1, 14]]]),
    finish: { say: 'Grass for wild pets, a trainer who spots you, and a reward. That is the whole loop of a pet adventure.' },
    steps: [
      placeStep('bt_zone', 'Encounter Grass', 'Search the palette for *grass* and place **Encounter Grass** across the path.', [0, 1, 3], { sub: 'Wild pets hide in it; its levels and pet type are in the Properties.' }),
      { say: 'Select the grass and set **Levels** to *2-4*: gentle first battles.', target: { prop: 'levels' }, done: (ed) => ofType(ed, 'bt_zone').some((p) => p.props.levels && p.props.levels !== '3-6'), demo: set('bt_zone', { levels: '2-4' }, 'Change Levels') },
      placeStep('bt_trainer', 'Pet Trainer', 'Place a **Pet Trainer** by the star, facing the path.', [2, 1, 10], { place: { yaw: 180 } }),
      { say: 'Give the trainer a name and write what they say when they spot you (**Intro**).', target: { prop: 'intro' }, done: (ed) => ofType(ed, 'bt_trainer').some((p) => p.props.name !== 'Rambler Fern' || p.props.intro !== 'Our eyes met! That means we battle!'),
        demo: set('bt_trainer', { name: 'Rowan', intro: 'A new pet? Let us see what it can do!' }, 'Trainer lines') },
      playStep('Play: pick a pet at the pedestals, cross the grass, then face Rowan.'),
      backStep(),
    ],
  },
  {
    id: 'b7-cards', track: 'B7', title: 'Cards: Table and Shop', minutes: 3, blurb: 'A duel table and a pack shop', keywords: 'trading cards duel table shop pack binder',
    start: () => kitLevel('cards', 'Corner Café', [['card_pack', [-3, 1, -4]], ['goal_star', [6, 1, 10]]]),
    finish: { say: 'Packs to open, a shop to spend at, a table to duel on: the card kit is ready for a whole tournament.' },
    steps: [
      placeStep('card_table', 'Scuffle Table', 'Search *table* and place a **Scuffle Table** in the middle.', [0, 1, 4]),
      { say: 'Select the table and pick a different **Duellist** to sit at it.', target: { prop: 'duelist' }, done: (ed) => ofType(ed, 'card_table').some((p) => p.props.duelist && p.props.duelist !== 'nan_thimble'), demo: set('card_table', { duelist: 'burr' }, 'Change Duellist') },
      placeStep('card_shop', 'Card Shop', 'Place a **Card Shop** near the door so players can buy more packs.', [-6, 1, 6], { place: { yaw: 90 } }),
      playStep('Play: open the pack by the start, then sit at the table for a duel.'),
      backStep(),
    ],
  },
  {
    id: 'b7-home', track: 'B7', title: 'Home: Plot, Villager, Pond', minutes: 3, blurb: 'A home plot, a neighbour and a fishing spot', keywords: 'home cosy plot villager fishing pond house',
    start: () => kitLevel('home', 'Willow Nook', [['home_spot', [8, 1, 8], { props: { kind: 'plaza', name: 'plaza' } }]], { groundScale: [4, 1, 4] }),
    finish: { say: 'A plot to decorate, a neighbour with a personality, a pond to fish: a cosy life game in three parts.' },
    steps: [
      placeStep('home_plot', 'Home Plot', 'Search *plot* and place a **Home Plot** beside the start.', [-8, 1, 4]),
      placeStep('home_villager', 'Villager', 'Place a **Villager** in the plaza.', [8, 1, 6]),
      { say: 'Select the villager and pick another **Name**: each one has a different character.', target: { prop: 'name' }, done: (ed) => ofType(ed, 'home_villager').some((p) => p.props.name && p.props.name !== 'Pippa'), demo: set('home_villager', { name: 'Juniper' }, 'Change Name') },
      placeStep('home_fishing_spot', 'Fishing Pond', 'Place a **Fishing Pond** near the corner.', [6, 1, -6]),
      playStep('Play: say hello to your neighbour, then try a cast at the pond.'),
      backStep(),
    ],
  },
  {
    id: 'b7-rpg', track: 'B7', title: 'RPG: Quest Giver and Chest', minutes: 3, blurb: 'Someone with a job and a reward', keywords: 'rpg quest giver chest loot npc',
    start: () => kitLevel('rpg', 'Mill Lane', [['rock', [-5, 1, 8]], ['goal_star', [0, 1, 14]]]),
    finish: { say: 'Quest givers hand out jobs from the RPG quest list; chests roll their loot table. Mix them with rules for your own story.' },
    steps: [
      placeStep('rpg_quest_giver', 'Quest Giver', 'Search *quest* and place a **Quest Giver** beside the path.', [3, 1, 2], { place: { yaw: -90 } }),
      { say: 'Select them and type new **Chatter**: what they say when there is nothing to do.', target: { prop: 'lines' }, done: (ed) => ofType(ed, 'rpg_quest_giver').some((p) => p.props.lines && p.props.lines !== 'Lovely day for an adventure!'), demo: set('rpg_quest_giver', { lines: 'The old chest behind the rock? Help yourself!' }, 'Change Chatter') },
      placeStep('rpg_loot_chest', 'Loot Chest', 'Place a **Loot Chest** behind the rock.', [-5, 1, 10]),
      { say: 'Make it special: set the chest’s **Look** to *iron*.', target: { prop: 'look' }, done: (ed) => ofType(ed, 'rpg_loot_chest').some((p) => p.props.look && p.props.look !== 'wooden'), demo: set('rpg_loot_chest', { look: 'iron' }, 'Change Look') },
      playStep('Play: talk to the quest giver, then open the chest with {action}.'),
      backStep(),
    ],
  },
  {
    id: 'b7-challenge', track: 'B7', title: 'Challenge: Medal Run', minutes: 3, blurb: 'A timed course with gold, silver, bronze', keywords: 'challenge timed course medal gold record retry',
    start: () => kitLevel('challenge', 'Dash Run', [['ch_start_gate', [0, 1, -3]], ['block', [0, 1, 4], { scale: [2, 1, 1] }], ['block', [0, 2, 9], { scale: [2, 1, 1] }], ['block', [0, 3, 14], { scale: [2, 1, 1] }]], { groundScale: [3, 1, 4] }),
    finish: { say: 'A start gate, a goal gate and three medal times: players will run it again and again for gold.' },
    steps: [
      placeStep('ch_goal_gate', 'Course Goal', 'Search *course* and place a **Course Goal** after the last block.', [0, 1, 19]),
      { say: 'Select the **Course Start** gate and set a **Gold** time: 8 seconds.', target: { prop: 'gold' }, done: (ed) => ofType(ed, 'ch_start_gate').some((p) => +p.props.gold > 0), demo: set('ch_start_gate', { gold: 8 }, 'Change Gold') },
      { say: 'Now **Silver** and **Bronze**: a little slower each (12 and 18).', target: { prop: 'silver' }, done: (ed) => ofType(ed, 'ch_start_gate').some((p) => +p.props.silver > 0 && +p.props.bronze > 0), demo: set('ch_start_gate', { silver: 12, bronze: 18 }, 'Change medals') },
      placeStep('ch_record_board', 'Record Board', 'Place a **Record Board** beside the start: it shows your best times.', [5, 1, -2], { place: { yaw: -30 } }),
      playStep('Play: run the course. Can you get gold?'),
      backStep(),
    ],
  },
  {
    id: 'b7-quest', track: 'B7', title: 'Quest: Ability and Gate', minutes: 4, blurb: 'An ability, a gate that needs it, a save room', keywords: 'quest ability shrine gate save room map explore',
    start: () => kitLevel('quest', 'Hollow Shrine', [['mv_save_station', [-6, 1, -4]], ['goal_star', [0, 1, 16]]]),
    finish: { say: 'Abilities open gates; save lanterns and map rooms tie a big world together. That is the heart of a quest game.' },
    steps: [
      placeStep('mv_ability_shrine', 'Ability Shrine', 'Search *ability* and place an **Ability Shrine** off to the side.', [6, 1, 2]),
      { say: 'Select the shrine and choose the ability it gives: **Comet Dash**.', target: { prop: 'ability' }, done: (ed) => ofType(ed, 'mv_ability_shrine').some((p) => p.props.ability === 'dash'), demo: set('mv_ability_shrine', { ability: 'dash' }, 'Change Ability') },
      placeStep('mv_gate', 'Ability Gate', 'Place an **Ability Gate** across the path to the star.', [0, 1, 10]),
      { say: 'Set the gate’s **Needs** to the same ability, so only a dashing hero gets through.', target: { prop: 'need' }, done: (ed) => ofType(ed, 'mv_gate').some((p) => /dash/.test(String(p.props.need || ''))), demo: set('mv_gate', { need: 'ability:dash' }, 'Change Needs') },
      { say: 'Put the **Save Lantern** in a **Map Room**: place a Map Room box around it.', target: { palette: 'mv_room' }, done: has('mv_room'), demo: put('mv_room', [-6, 1, -4], { props: { name: 'Lantern Room' }, scale: [0.6, 1, 0.6] }) },
      playStep('Play: get the dash at the shrine, then dash through the gate.'),
      backStep(),
    ],
  },
  {
    id: 'b7-view', track: 'B7', title: 'View: Side and Top-Down', minutes: 3, blurb: 'A side-scroller strip and a top-down room', keywords: 'view side scroller top down room camera 2d',
    start: () => kitLevel('view', 'Two Views', [['vw_block', [-8, 1, 4]], ['vw_block', [-4, 2, 4]], ['vw_block', [0, 3, 4]], ['goal_star', [10, 1, 10]]], { groundScale: [4, 1, 3] }),
    finish: { say: 'View zones change how the level is seen while you are inside them. Mix a side strip, a top-down room and the free camera in one level.' },
    steps: [
      placeStep('vw_view_zone', 'View Zone', 'Search *view* and place a **View Zone** over the three side blocks.', [-4, 1, 4], { sub: 'It starts as a side-on view: the strip plays like a side-scroller.' }),
      placeStep('vw_room_zone', 'View Room', 'Place a **View Room** around the star.', [10, 1, 10]),
      { say: 'Select the room and set its **Camera** to *top*.', target: { prop: 'camera' }, done: (ed) => ofType(ed, 'vw_room_zone').some((p) => p.props.camera === 'top'), demo: set('vw_room_zone', { camera: 'top' }, 'Change Camera') },
      playStep('Play: climb the strip side-on, then walk into the top-down room.'),
      backStep(),
    ],
  },
  {
    id: 'b7-mode', track: 'B7', title: 'Mode: Score Target and Spawner', minutes: 4, blurb: 'Win by points, with waves to fight', keywords: 'game mode score target spawner waves bumper',
    start: () => kitLevel('mode', 'Bumper Yard', [['md_hud_counter', [0, 1, -8], { props: { var: 'Score' } }]], { groundScale: [4, 1, 4] }),
    finish: { say: 'The mode card decides how a level is won. Score zones, bumpers and spawners feed it; the HUD shows it.' },
    steps: [
      { say: 'Open **Level Settings ▸ How to win / lose** and pick **Score target**, with a target of 30.', done: (ed) => ext(ed).mode?.win === 'score',
        demo: async (ed) => { setExtKey(ed, 'mode', { ...(ext(ed).mode || {}), win: 'score', target: 30 }, 'Win: score target'); } },
      placeStep('md_bumper_scorer', 'Bumper Scorer', 'Place three **Bumper Scorers** around the yard: each bump scores 10.', [[-6, 1, 4], [0, 1, 8], [6, 1, 4]], { n: 3 }),
      placeStep('md_spawner', 'Wave Spawner', 'Place a **Wave Spawner** at the far side, to keep things lively.', [0, 1, 14]),
      { say: 'Select the spawner and make the **Waves** gentler: delete the last wave (after the last bar).', target: { prop: 'waves' },
        done: (ed) => ofType(ed, 'md_spawner').some((p) => p.props.waves && p.props.waves !== 'enemy_walker*2 | enemy_walker*3 | enemy_walker*2, enemy_bouncer*2'), demo: set('md_spawner', { waves: 'enemy_walker*2 | enemy_walker*3' }, 'Change Waves') },
      playStep('Play: bump the bumpers to 30 points while dodging the waves.'),
      backStep(),
    ],
  },
  {
    id: 'b7-puzzle', track: 'B7', title: 'Puzzle: Push Room', minutes: 4, blurb: 'Three blocks, three tiles, undo built in', keywords: 'puzzle push block sokoban room goal tile undo',
    start: () => kitLevel('puzzle', 'Tile Den', [['pz_room', [0, 1, 4], { props: { cols: 6, rows: 6 } }]], { groundScale: [3, 1, 3], startZ: -6 }),
    finish: { say: 'Puzzle rooms snap everything to a grid and keep an undo of every push, so players can rewind instead of starting over.' },
    steps: [
      placeStep('pz_block', 'Push Block', 'Search *push* and place three **Push Blocks** inside the room.', [[-3, 1, 3], [1, 1, 3], [3, 1, 1]], { n: 3, sub: 'They snap to the room’s tiles.' }),
      placeStep('pz_goal', 'Goal Tile', 'Place three **Goal Tiles** two squares past each block.', [[-3, 1, 7], [1, 1, 7], [3, 1, 5]], { n: 3 }),
      { say: 'Select the room and set a **Par**: 6 pushes for a perfect solve.', target: { prop: 'par' }, done: (ed) => ofType(ed, 'pz_room').some((p) => +p.props.par > 0), demo: set('pz_room', { par: 6 }, 'Change Par') },
      playStep('Play: push all three blocks onto the tiles. A wrong push? Press {swap} to take it back.'),
      backStep(),
    ],
  },
];
