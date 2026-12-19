// frost Wave 4 townsfolk + RPG layer. Six townsfolk (Granny Marzipan and Fiddler Fennick live in rides.js) with branching Story
// conversations (level.ext.dialogues), the quest chain "Festival of First Light" (level.ext.rpg: 4 linked quests + 2 side quests),
// frost loot tables (gear:@frost = a random frost weapon) and levelled foes ($lvl / $rank / $loot) in the RPG showcase
// "Frostfiddle Village: Festival of First Light" (rpgVillage()).
import { defineNPC } from '../../systems/npc.js';
import { C } from './models.js';

const NP = (o) => defineNPC({ franchise: 'frost', ...o, tags: ['frost', 'townsfolk', ...(o.tags || [])] });
export const braskNpc = NP({ id: 'npc_frost_lift_warden', label: 'Lift-Warden Brask', height: 1.75, idle: 'tap', voice: { pitch: 0.8, rate: 0.95 }, bark: 'Mind the gap at the top!', tags: ['lift', 'guard', 'mountain'],
  look: { shape: 'box', body: C.wool, legs: C.ink, sleeves: C.wool, accent: C.gold, hat: 'helmet', hatC: C.gold, hair: 0x3a2a1e, extras: ['beard', 'belt', 'goggles'], prop: 'whistle', skin: 0xe8b48a },
  description: 'Lift-Warden Brask keeps the ski-lifts running and knows every pylon on the mountain.',
  lines: 'Lift\'s closed until the Cornice King stops dumping snow on my cables.|Ride the gondola? Only once the line is clear.' });
export const pippaNpc = NP({ id: 'npc_frost_pippa', label: 'Pippa Snowshoe', height: 1.2, idle: 'bob', voice: { pitch: 1.35, rate: 1.2 }, bark: 'Race you to the bottom!', tags: ['kid', 'racer', 'sled'],
  look: { shape: 'round', body: 0x2f7bff, legs: C.ink, sleeves: 0x2f7bff, accent: C.gold, hat: 'beanie', hatC: C.gold, hatC2: C.wool, hair: 0xd8873a, extras: ['scarf', 'goggles'], scarfC: C.wool, prop: 'flag', skin: 0xffd9b3 },
  description: 'Pippa Snowshoe is the fastest sledder under ten and wants a rival for the Yodelhorn Descent.',
  lines: 'Bet you can\'t beat my sled!|Drift on the black ice. Trust me.' });
export const odalieNpc = NP({ id: 'npc_frost_odalie', label: 'Sculptor Odalie', height: 1.6, idle: 'sway', voice: { pitch: 1.05, rate: 0.85 }, bark: 'Hold still, I am carving you.', tags: ['artist', 'ice', 'sculpture'],
  look: { shape: 'tall', body: C.auroraV, legs: C.night, sleeves: C.cream, accent: C.aurora, hat: 'bandana', hatC: C.aurora, hair: 0x22303f, extras: ['apron', 'goggles'], apron: C.cream, prop: 'hammer', skin: 0xc68a62 },
  description: 'Sculptor Odalie carves the festival ice statues and needs aurora light to make them glow.',
  lines: 'Ice remembers light. Bring me some.|My swan is missing its glow.' });
export const tumbleNpc = NP({ id: 'npc_frost_tumble', label: 'Tumble the Yeti Cub', height: 1.3, idle: 'bob', voice: { pitch: 1.45, rate: 1.3 }, bark: 'Hrrmf! Snowball?', tags: ['yeti', 'cub', 'friend'],
  look: { shape: 'stout', body: C.fur, legs: C.furShade, sleeves: C.fur, accent: 0x7fb8e0, hat: 'none', hair: C.fur, extras: ['ears_round', 'scarf'], scarfC: C.wool, prop: 'ball', skin: 0x7fb8e0 },
  description: 'Tumble, a yeti cub who lost his way home and only speaks in happy grunts and snowballs.',
  lines: 'Hrrm? Hrrm!|*offers you a snowball*' });
export const NPCS2 = [braskNpc, pippaNpc, odalieNpc, tumbleNpc].filter(Boolean);

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  granny_talk: { start: 'hi', nodes: [
    { id: 'hi', say: 'Brr! There you are, dearie. The festival can\'t start without the First Light.', emote: 'worried', if: Q('first_light', 'done'), else: 'ask' },
    { id: 'done', say: 'The sky is singing again! Have a mug on the house.', emote: 'happy', do: [{ do: 'give', value: 'frost_cocoa_mug' }], goto: '$end' },
    { id: 'ask', say: 'What can an old cocoa-maker do for you?', choices: [
      { label: 'What is the First Light?', goto: 'light' }, { label: 'Any tips for the cold?', goto: 'tips' }, { label: 'Just passing through', goto: 'bye' }] },
    { id: 'light', say: 'Every winter the Aurora Stag lights the sky over the peaks. This year it never came. Ask Fiddler Fennick: he\'ll know.', goto: '$end' },
    { id: 'tips', say: 'Blizzards drain your warmth. Saunas, campfires and my cocoa fill it up. And a Hand Warmer lights any hearth ring.', emote: 'happy', goto: '$end' },
    { id: 'bye', say: 'Mind your toes!', goto: '$end' }] },
  brask_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Halt. Lift line\'s buried. The Cornice King sits on the ridge and drops avalanches on my cables.', emote: 'angry', if: Q('ridge_road', 'done'), else: 'b' },
    { id: 'a2', say: 'Ridge is clear and the cables sing. You did that? Then ride for free, forever.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'You look like you can handle a shovel.', choices: [
      { label: 'Where is he?', goto: 'where' }, { label: 'How do I beat him?', goto: 'how' }, { label: 'Not my problem', goto: 'no' }] },
    { id: 'where', say: 'Up the switchback past the pylons. Follow the red flags.', goto: '$end' },
    { id: 'how', say: 'Watch his avalanches: there is always one gap. When he slumps, stomp the gem on his crown. Heat makes him slump sooner.', goto: '$end' },
    { id: 'no', say: 'Then no lift for you.', emote: 'angry', goto: '$end' }] },
  pippa_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Hey! Are you the hero? Prove it!', emote: 'happy', choices: [
      { label: 'Race you!', goto: 'race' }, { label: 'Got a sled tip?', goto: 'tip' }, { label: 'Later, kid', goto: 'later' }] },
    { id: 'race', say: 'The real race is the Yodelhorn Descent! Up here we just sled. Beat me to the bottom flag and I\'ll give you my lucky wax.', set: [{ flag: 'pippa_race' }], goto: '$end' },
    { id: 'tip', say: 'Wax makes the ice faster and Black Ice gives free turbos if you drift. Don\'t tell anyone.', goto: '$end' },
    { id: 'later', say: 'Scaredy-snowman!', emote: 'happy', goto: '$end' }] },
  odalie_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Shh. The swan needs light. Aurora light.', if: { item: 'frost_aurora_shard', n: 1 }, else: 'b' },
    { id: 'give', say: 'Oh! You have a shard. May I?', choices: [{ label: 'Take it', goto: 'thanks', do: [{ do: 'give', value: 'sparks' }] }, { label: 'Not yet', goto: '$end' }] },
    { id: 'thanks', say: 'Look how she glows! Ice remembers. Thank you.', emote: 'love', goto: '$end' },
    { id: 'b', say: 'Aurora shards drift down from the high ridges. The Stag sheds them when it runs.', goto: '$end' }] },
  tumble_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Hrrm! Hrrmf hrrm?', emote: 'sad', choices: [{ label: 'Are you lost?', goto: 'lost' }, { label: '*throw a snowball*', goto: 'snow' }] },
    { id: 'lost', say: '*points up at the cave with the ice door, then at the warm fire, then at the door again*', emote: 'worried', goto: '$end' },
    { id: 'snow', say: '*gets hit, falls over laughing, throws one back*', emote: 'happy', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + side quests + frost loot
export const FROST_RPG = {
  enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1,
  loot: {
    frost_cache: { label: 'Festival cache', rolls: 2, guaranteed: [{ give: 'thaw_tea', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [5, 12] }, { give: 'snowball_bundle', w: 25, n: [1, 2] }, { give: 'gear:@frost', w: 15 }, { give: 'table:pantry', w: 20 }] },
    frost_hoard: { label: 'Yeti hoard', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@frost', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [15, 30] }, { give: 'wear:@any', w: 20 }, { give: 'grand_tonic', w: 15 }, { give: 'gear:@frost', w: 20 }, { give: 'table:potions', w: 15 }] },
  },
  quests: [
    { id: 'first_light', name: 'Festival of First Light', giver: 'Fiddler Fennick', summary: 'The Aurora Stag never came. Find out why the sky is dark.',
      offer: 'No aurora, no festival. Granny says the lift road is blocked and the cub keeps pointing at the ice cave. Start with Lift-Warden Brask?',
      steps: [{ type: 'talk', who: 'Lift-Warden Brask' }, { type: 'talk', who: 'Fiddler Fennick' }], rewards: { xp: 40, sparks: 10 } },
    { id: 'ridge_road', name: 'Clear the Ridge Road', giver: 'Fiddler Fennick', requires: 'first_light', summary: 'Drive back the frost imps on the switchback and topple the Cornice King.',
      offer: 'Brask is right: the Cornice King must go. Clear the imps on the switchback first.',
      steps: [{ type: 'defeat', enemy: 'switchback', n: 3 }, { type: 'goto', where: 'ridge_top', radius: 6 }, { type: 'defeat', enemy: 'frost_cornice_king', n: 1 }, { type: 'talk', who: 'Lift-Warden Brask' }],
      rewards: { xp: 150, sparks: 40, table: 'frost_cache' } },
    { id: 'warm_hearth', name: 'A Warm Way Home', giver: 'Fiddler Fennick', requires: 'ridge_road', summary: 'Light the ridge hearth to thaw the seal on the yeti cave, and bring Tumble home.',
      offer: 'The cub\'s cave is sealed with glacier ice. Heat opens it: light the hearth ring beside it. Tumble will follow you.',
      steps: [{ type: 'useAt', where: 'yeti_cave', verb: 'Warm' }, { type: 'escort', who: 'tumble', where: 'yeti_cave', radius: 4 }], rewards: { xp: 120, sparks: 30, table: 'frost_hoard' } },
    { id: 'aurora_stag', name: 'The Aurora Stag', giver: 'Fiddler Fennick', requires: 'warm_hearth', summary: 'The Stag is trapped in the summit hollow. Calm it and bring back the light.',
      offer: 'The yetis say the Stag is cornered in the summit hollow, half mad with cold. Only a hero can calm it. Level 4 at least, mind.',
      steps: [{ type: 'goto', where: 'summit', radius: 6 }, { type: 'defeat', enemy: 'boss', n: 1 }, { type: 'talk', who: 'Granny Marzipan' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
    { id: 'pippa_wax', name: 'Pippa\'s Challenge', giver: 'Pippa Snowshoe', summary: 'Pippa dares you to reach the bottom flag of the sled run.',
      offer: 'Sled run, bottom flag, go!', steps: [{ type: 'goto', where: 'sled_flag', radius: 4 }, { type: 'talk', who: 'Pippa Snowshoe' }], rewards: { xp: 50, sparks: 15, items: [{ id: 'snowball_bundle', n: 2 }] } },
    { id: 'odalie_tea', name: 'Tea for the Sculptor', giver: 'Sculptor Odalie', summary: 'Odalie\'s hands are frozen. Bring her two cups of thaw tea from the festival caches.',
      offer: 'My fingers are ice. Thaw tea, two cups? The festival caches have it.', steps: [{ type: 'collect', item: 'thaw_tea', n: 2 }, { type: 'bring', item: 'thaw_tea', n: 2, who: 'Sculptor Odalie' }], rewards: { xp: 60, sparks: 20 } },
  ],
};

// ------------------------------------------------------------------ RPG showcase: Frostfiddle Village
export function rpgVillage() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'frv' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // terrain: village plateau, switchback road east, ridge top, yeti cave north, summit hollow far north
  add('frost_snowfield', [0, -0.5, 0], { scale: [5, 1, 4] });
  add('frost_snowfield', [34, 0.5, 0], { scale: [2.4, 1, 1.4] });
  add('frost_snowfield', [34, 3.5, -18], { scale: [2, 1, 1.6] });
  add('frost_snow_stairs', [34, 1.5, -8.5], { yaw: 180, scale: [1.6, 1.5, 0.75] });
  add('frost_snowfield', [0, 2.5, -38], { scale: [3.2, 1, 2] });
  add('frost_snow_slope', [0, 0.5, -24], { yaw: 180, scale: [3, 1.5, 1.5] });
  add('frost_snowfield', [0, 6.5, -66], { scale: [4, 1, 3] });
  add('frost_snow_stairs', [0, 3.5, -50], { yaw: 180, scale: [2, 2, 1] });
  add('start', [0, 0.6, 16], { yaw: 180 });
  add('rpg_signpost', [3, 0.6, 13], { pid: 'wp_village', yaw: 180, props: { name: 'Frostfiddle Village' } });
  add('signpost', [-3, 0.6, 13], { props: { text: 'Frostfiddle Village. Talk to folk with a gold ! over their heads. Open the journal for quests, bag and map.' } });
  // townsfolk (dialogue trees) + the quest giver
  add('rpg_quest_giver', [-6, 0.6, 4], { yaw: 90, pid: 'g_fennick', props: { name: 'Fiddler Fennick', look: 'merchant', style: 'frost', quest: 'first_light, ridge_road, warm_hearth, aurora_stag', lines: 'Play it again, aurora!' } });
  add('npc_frost_granny', [8, 0.6, 6], { yaw: -90, props: { name: 'Granny Marzipan', dialogue: 'granny_talk', wander: 1 } });
  add('npc_frost_lift_warden', [26, 1.6, 4], { yaw: -90, props: { name: 'Lift-Warden Brask', dialogue: 'brask_talk', wander: 1 } });
  add('rpg_quest_giver', [-12, 0.6, -6], { yaw: 60, pid: 'g_pippa', props: { name: 'Pippa Snowshoe', look: 'child', style: 'frost', quest: 'pippa_wax', lines: 'Again! Again!' } });
  add('npc_frost_pippa', [-14, 0.6, -8], { yaw: 60, props: { name: 'Pippa', dialogue: 'pippa_talk', wander: 2 } });
  add('rpg_quest_giver', [12, 0.6, -6], { yaw: -60, pid: 'g_odalie', props: { name: 'Sculptor Odalie', look: 'smith', style: 'frost', quest: 'odalie_tea', lines: 'She glows!' } });
  add('npc_frost_odalie', [14, 0.6, -9], { yaw: -40, props: { name: 'Odalie', dialogue: 'odalie_talk', wander: 0 } });
  add('npc_frost_tumble', [-4, 0.6, -14], { yaw: 0, pid: 'tumble', props: { name: 'Tumble', tag: 'tumble', dialogue: 'tumble_talk', wander: 2 } });
  add('frost_ice_sculpture', [14, 0.6, -12], { props: { look: 'swan' } });
  // village dressing + services
  add('frost_chalet', [-14, 0.6, 8], { yaw: 90 }); add('frost_chalet', [16, 0.6, 12], { yaw: -90 }); add('frost_festival_booth', [8, 0.6, 12], { yaw: 180 });
  add('vendor_stall', [-8, 0.6, 12], { yaw: 180, props: { title: 'Granny\'s Cocoa & Kit', stock: 'rpg:thaw_tea:6, rpg:heart_tonic:8, rpg:snowball_bundle:10, rpg:grand_tonic:30' } });
  add('frost_sauna_hut', [-16, 0.6, -2], { yaw: 90 }); add('rpg_rest_spot', [-12, 0.6, 0], { yaw: 90, props: { name: 'Village Sauna' } });
  add('rpg_stat_shrine', [0, 0.6, -10], { pid: 'sh_frost', props: { mode: 'point', stat: 'grit' } });
  add('frost_campfire', [0, 0.6, 4]); add('frost_lantern_string', [0, 0.6, 9]);
  for (const [x, z] of [[-18, 15], [18, 15], [-19, -14], [19, -15], [-6, 15], [6, 15]]) add('frost_pine_tree', [x, 0.6, z]);
  for (const [x, z] of [[-17, -10], [17, 2]]) add('rpg_loot_chest', [x, 0.6, z], { yaw: x > 0 ? -90 : 90, pid: `cache_${x}_${z}`, props: { table: 'frost_cache', look: 'wooden', name: 'Festival cache' } });
  // sled run side quest
  add('rpg_map_marker', [-16, 0.6, -14], { props: { name: 'sled_flag', label: 'Bottom Flag', color: '#d23c3c' } }); add('frost_toboggan', [-10, 0.6, -12]);
  // switchback (level 1-3) -> ridge top (Cornice King, level 3)
  add('rpg_level_zone', [34, 1.5, 0], { scale: [1.6, 1, 1.2], props: { min: 1, max: 3 } });
  add('frost_snowball_imp', [30, 1.6, 2], { props: { $group: 'switchback' } }); add('frost_snowball_imp', [38, 1.6, -2], { props: { $group: 'switchback' } }); add('frost_snowball_imp', [34, 1.6, 4], { props: { $group: 'switchback', $lvl: 2 } });
  add('frost_slalom_skier', [34, 1.6, -2], { props: { $group: 'switchback', period: 5 } });
  add('frost_lift_tower', [40, 1.6, 6]); add('frost_lift_tower', [40, 4.6, -22]);
  add('rpg_map_marker', [34, 4.6, -18], { props: { name: 'ridge_top', label: 'Ridge Top', color: '#7fd6ff' } });
  add('frost_cornice_king', [34, 4.6, -24], { yaw: 0, props: { $group: 'ridge', $lvl: 3, $rank: 'boss', $loot: 'frost_cache' } });
  add('rpg_loot_chest', [40, 4.6, -24], { yaw: -90, pid: 'ch_ridge', props: { table: 'frost_cache', look: 'iron', name: 'Ridge strongbox' } });
  // yeti cave (north): hearth ring + frozen seal; Tumble's home
  add('frost_hearth_ring', [-4, 3.6, -34], { props: { radius: 6 } });
  add('frost_fire_log', [4, 4, -32]);
  add('frost_frozen_seal', [0, 3.6, -44], { props: { width: 4, height: 4 } });
  add('rpg_map_marker', [0, 3.6, -40], { props: { name: 'yeti_cave', label: 'Yeti Cave', color: '#8ff0d8' } });
  add('frost_crag_rock', [-7, 3.6, -45], { scale: [1.6, 2, 1.4] }); add('frost_crag_rock', [7, 3.6, -45], { scale: [1.6, 2, 1.4] });
  add('rpg_loot_chest', [-6, 3.6, -38], { yaw: 90, pid: 'ch_hoard', props: { table: 'frost_hoard', look: 'royal', name: 'Yeti hoard' } });
  // summit hollow (level 4-6): levelled foes, the Aurora Stag
  add('rpg_level_zone', [0, 7.5, -66], { scale: [4, 1.4, 3], props: { min: 4, max: 6 } });
  add('rpg_level_gate', [0, 3.6, -48], { props: { need: 'level', value: 4, openText: 'The summit path is open!' } });
  add('frost_frostbite_fox', [-8, 7.6, -58], { props: { $group: 'summit' } }); add('frost_blizzard_sprite', [8, 7.6, -58], { props: { $group: 'summit' } });
  add('frost_yodel_yeti', [-10, 7.6, -70], { props: { $group: 'summit', $rank: 'elite', $loot: 'frost_hoard' } });
  add('frost_tracker_yetling', [10, 7.6, -70], { props: { $group: 'summit', $lvl: 5 } });
  add('rpg_map_marker', [0, 7.6, -66], { props: { name: 'summit', label: 'Summit Hollow', color: '#c8a8ff' } });
  add('frost_aurora_stag', [0, 7.6, -76], { yaw: 0, props: { $group: 'summit', $lvl: 7, $rank: 'boss', $loot: 'boss' } });
  add('frost_aurora_arch', [0, 7.6, -82]);
  for (const [x, z] of [[-14, -60], [14, -60], [-14, -76], [14, -76]]) add('frost_aurora_crystals', [x, 7.6, z]);
  return {
    version: 1, name: 'Frostfiddle Village: Festival of First Light', franchise: 'frost',
    settings: { sky: 'dusk', killY: -20, timeLimit: 0, gravity: 1, weather: { snow: 0.3, cold: true }, objectives: [{ type: 'reach_goal', label: 'Bring back the First Light: calm the Aurora Stag' }], objectiveMode: 'all' },
    ext: { rpg: FROST_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}
