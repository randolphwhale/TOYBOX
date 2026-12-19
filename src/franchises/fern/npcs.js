// fern Wave 4 townsfolk + RPG layer (franchises_A.md 7.10). Six townsfolk of Moa's Camp, each with a branching Story conversation
// (level.ext.dialogues) that offers their link of the quest chain "The Long Migration" (level.ext.rpg: six linked quests, each
// requires the one before), plus Pip the grazer calf (escort). The RPG showcase "Moa's Camp: The Long Migration" (longMigration())
// ends at Mount Thunder.
//   Elder Moa (camp elder, chain finale)   Egg-keeper Tamsin (1: the stolen egg)   Raptor wrangler Kesh (2: calm the pen)
//   Drummer Bo (3: drum the calf to the ford)   Prof. Gneiss (4: raise the Fossil Bridge)   Explorer Fitz (5: the temple idol, with Moa)
//   6: Moa: the volcano wakes: put Mount Thunder to sleep.
import { defineNPC } from '../../systems/npc.js';
import { FERN } from './models.js';

const NP = (o) => defineNPC({ franchise: 'fern', ...o, tags: ['fern', 'townsfolk', 'jungle', ...(o.tags || [])] });
export const moaNpc = NP({ id: 'npc_fern_moa', label: 'Elder Moa', height: 1.5, idle: 'sway', voice: { pitch: 0.75, rate: 0.85 }, bark: 'The ground remembers.', tags: ['elder', 'leader'],
  look: { shape: 'bean', body: FERN.clay, legs: 0x5a3a22, sleeves: FERN.clay, accent: FERN.amber, hat: 'headband', hatC: FERN.amber, hair: 0xe8e0d0, extras: ['beard', 'cape'], beardC: 0xf2efe6, capeC: 0x3f7a3a, prop: 'staff', skin: 0x9a6a48 },
  description: 'Elder Moa leads the camp at the edge of Thunderfern Valley and reads the rumbles of the volcano like weather.',
  lines: 'The herd moves when the mountain speaks.|Listen. Hear that rumble? Not yet. Soon.' });
export const tamsinNpc = NP({ id: 'npc_fern_tamsin', label: 'Egg-keeper Tamsin', height: 1.45, idle: 'bob', voice: { pitch: 1.15, rate: 1.05 }, bark: 'Gentle with the eggs!', tags: ['eggs', 'nest', 'carer'],
  look: { shape: 'round', body: 0xe8c98a, legs: 0x6a4a2a, sleeves: 0xe8c98a, accent: FERN.berry, hat: 'flower', hatC: FERN.berry, hair: 0x3a2a1a, extras: ['apron'], apron: 0xf6efd8, prop: 'basket', skin: 0xc88a62 },
  description: 'Egg-keeper Tamsin warms every egg in the camp and knows each one by its speckles.',
  lines: 'Every egg is a somebody.|Shh, this one is about to hatch.' });
export const keshNpc = NP({ id: 'npc_fern_kesh', label: 'Raptor-wrangler Kesh', height: 1.7, idle: 'tap', voice: { pitch: 0.95, rate: 1.2 }, bark: 'Never turn your back on a Nipper.', tags: ['raptor', 'tamer', 'rider'],
  look: { shape: 'tall', body: 0x9a5a2a, legs: 0x3a2a1a, sleeves: 0x9a5a2a, accent: 0xf0e8d6, hat: 'bandana', hatC: 0x3f7a3a, hair: 0x1a1a1a, extras: ['belt', 'scarf'], scarfC: FERN.clay, prop: 'spear', skin: 0x7a4a30 },
  description: 'Raptor-wrangler Kesh rides the fastest raptor in the valley and trains every new rider.',
  lines: 'Meat first, then manners.|A raptor that trusts you will outrun a stampede.' });
export const boNpc = NP({ id: 'npc_fern_bo', label: 'Drummer Bo', height: 1.35, idle: 'hop', voice: { pitch: 1.05, rate: 1.3 }, bark: 'Boom-ba-da-boom!', tags: ['drum', 'music', 'herd'],
  look: { shape: 'stout', body: 0x3f7a3a, legs: 0x5a3a22, sleeves: 0x3f7a3a, accent: FERN.amber, hat: 'horns', hatC: 0xf0e8d6, hair: 0x5a2a1a, extras: ['belt'], prop: 'ball', skin: 0xb07a50 },
  description: 'Drummer Bo keeps the herd moving with the big hide drum; the grazers follow the beat.',
  lines: 'The herd walks on the beat!|Boom. Boom. Ba-da-BOOM.' });
export const gneissNpc = NP({ id: 'npc_fern_gneiss', label: 'Prof. Gneiss', height: 1.6, idle: 'sway', voice: { pitch: 0.9, rate: 0.95 }, bark: 'Fascinating. Simply fascinating.', tags: ['fossil', 'scholar', 'dig'],
  look: { shape: 'tall', body: 0xc8b48a, legs: 0x5a4a3a, sleeves: 0xc8b48a, accent: 0x3a6a8a, hat: 'straw', hatC: 0x3a6a8a, hair: 0xb8b0a0, extras: ['goggles', 'mustache', 'pack'], prop: 'book', skin: 0xf0c8a0 },
  description: 'Professor Gneiss digs up fossils and is certain the old long-neck skeleton by the ravine can still stand.',
  lines: 'This femur is upside down. Again.|Bones want to be bridges. It is their nature.' });
export const fitzNpc = NP({ id: 'npc_fern_fitz', label: 'Explorer Fitz', height: 1.55, idle: 'wave', voice: { pitch: 1.1, rate: 1.15 }, bark: 'Adventure is just bad planning!', tags: ['explorer', 'map', 'temple'],
  look: { shape: 'bean', body: 0xd8a85a, legs: 0x6a5a3a, sleeves: 0xd8a85a, accent: 0xc8342c, hat: 'cowboy', hatC: 0x8a5a2e, hatC2: 0xc8342c, hair: 0xd88a3a, extras: ['pack', 'scarf'], scarfC: 0xc8342c, prop: 'lantern', skin: 0xffd0a8 },
  description: 'Explorer Fitz has mapped half the temple and been chased out of the other half.',
  lines: 'I have a map! It is mostly question marks.|The masks in the temple do not like visitors.' });
export const pipNpc = NP({ id: 'npc_fern_pip', label: 'Pip the Grazer Calf', height: 1.1, idle: 'bob', voice: { pitch: 1.5, rate: 1.3 }, bark: 'Mrrrm?', tags: ['calf', 'dino', 'escort', 'pet'],
  look: { shape: 'stout', body: 0x8a9a5a, legs: 0x6a7a4a, sleeves: 0x8a9a5a, accent: FERN.clay, hat: 'horns', hatC: 0xf0e8d6, hair: 0x8a9a5a, extras: ['tail'], prop: 'none', skin: 0x8a9a5a },
  description: 'Pip, a horn-faced grazer calf who got left behind when the herd crossed the river.',
  lines: 'Mrrrm!|*nuzzles you*' });
export const NPCS = [moaNpc, tamsinNpc, keshNpc, boNpc, gneissNpc, fitzNpc, pipNpc].filter(Boolean);

// ------------------------------------------------------------------ Story conversations (branching; each offers its quest)
const Q = (quest, state) => ({ quest, state });
const offer = (q) => [{ do: 'rpgQuest', value: q }];
export const DIALOGUES = {
  moa_talk: { start: 'a', nodes: [
    { id: 'a', say: 'The mountain sleeps. The herd is safe. You have done what no camp hero has done in a hundred rains.', emote: 'happy', if: Q('mount_thunder', 'done'), else: 'b' },
    { id: 'a2', say: 'Take the Bone Buggy. It was always meant for the one who calms the mountain.', do: [{ do: 'give', value: 'sparks' }], goto: '$end' },
    { id: 'b', say: 'Mount Thunder is awake! Its vents spit fire. Plug them with round boulders while they are quiet, and it will sleep.', emote: 'worried', if: Q('sun_idol', 'done'), else: 'c' },
    { id: 'b2', say: 'Will you go?', choices: [{ label: 'I will put it to sleep', do: offer('mount_thunder'), goto: 'b3' }, { label: 'How do I fight a mountain?', goto: 'how' }] },
    { id: 'b3', say: 'Cross the rope bridge past the temple. Watch the glowing rings: rocks fall there.', goto: '$end' },
    { id: 'how', say: 'You do not fight it. You calm it. Three vents, three boulders. It hands boulders to anyone brave enough to come close.', goto: 'b2' },
    { id: 'c', say: 'The herd must migrate before the mountain wakes. Every hand in camp has a task. Talk to them all.', choices: [
      { label: 'Who needs help first?', goto: 'who' }, { label: 'Tell me about the herd', goto: 'herd' }, { label: 'Goodbye, Elder', goto: '$end' }] },
    { id: 'who', say: 'Tamsin, by the nests. Someone has been stealing eggs. Start there, and each task will lead to the next.', goto: '$end' },
    { id: 'herd', say: 'The grazers follow the drum, fear the roar, and trust whoever feeds them. Remember that: it is the Pecking Order.', goto: '$end' }] },
  tamsin_talk: { start: 'a', nodes: [
    { id: 'a', say: 'My speckled egg is back and warm! You are a hero to a very small somebody.', emote: 'love', if: Q('stolen_egg', 'done'), else: 'b' },
    { id: 'a2', say: 'Kesh says the raptor pen is restless. Maybe you can help there next.', goto: '$end' },
    { id: 'b', say: 'Still chasing that thief? It hides in the thicket to the west. Little green dino, very fast, very rude.', if: Q('stolen_egg', 'active'), else: 'c' },
    { id: 'b2', say: 'Catch it and it drops the egg!', goto: '$end' },
    { id: 'c', say: 'Oh! Oh no. An Egg Thief took my speckled egg into the thicket!', emote: 'sad', choices: [
      { label: 'I will get it back', do: offer('stolen_egg'), goto: 'yes' }, { label: 'What is an Egg Thief?', goto: 'what' }, { label: 'Sorry, I am busy', goto: 'no' }] },
    { id: 'yes', say: 'West, past the palms. Be gentle with the egg!', emote: 'happy', goto: '$end' },
    { id: 'what', say: 'A sneaky little dino that grabs eggs and runs. Catch it and it lets go. Meat calms the big ones, but thieves just want eggs.', goto: 'c' },
    { id: 'no', say: 'Oh. All right. I will keep the other eggs extra warm.', emote: 'sad', goto: '$end' }] },
  kesh_talk: { start: 'a', nodes: [
    { id: 'a', say: 'The pen is quiet and the Nippers respect you. That is rare. Ride well.', emote: 'happy', if: Q('raptor_pen', 'done'), else: 'b' },
    { id: 'a2', say: 'Drummer Bo lost a calf at the river. You have quick legs. Go.', goto: '$end' },
    { id: 'b', say: 'Wild Nippers broke into the pen east of camp. Two of them. Calm them down, then come back.', if: Q('stolen_egg', 'done'), else: 'c' },
    { id: 'b2', say: 'Can you do it?', choices: [{ label: 'On it', do: offer('raptor_pen'), goto: 'b3' }, { label: 'Any tips?', goto: 'tip' }] },
    { id: 'b3', say: 'Stomp them, or throw them meat and they stop biting. Up to you.', goto: '$end' },
    { id: 'tip', say: 'Nippers hunt in pairs. Never let both get behind you. And a roar makes small ones run.', goto: 'b2' },
    { id: 'c', say: 'Not now, I am busy with the raptors. Help Tamsin first, she is in a state.', goto: '$end' }] },
  bo_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Pip is home! Boom-ba-da-BOOM! The whole herd heard that one.', emote: 'happy', if: Q('lost_calf', 'done'), else: 'b' },
    { id: 'a2', say: 'The professor wants to build a bridge out of a skeleton. He is serious. Go see.', goto: '$end' },
    { id: 'b', say: 'Pip, our littlest grazer, wandered off by the pond. Grazers follow the beat; walk with her to the ford by the ravine?', if: Q('raptor_pen', 'done'), else: 'c' },
    { id: 'b2', say: 'She will follow you once you say hello.', choices: [{ label: 'I will bring her', do: offer('lost_calf'), goto: '$end' }, { label: 'Play me a beat first', goto: 'beat' }] },
    { id: 'beat', say: 'Boom. Boom. Ba-da-boom-boom-BOOM!', emote: 'happy', goto: 'b2' },
    { id: 'c', say: 'Boom-ba-da-boom! Busy drumming. Come back when the raptors are calm.', goto: '$end' }] },
  gneiss_talk: { start: 'a', nodes: [
    { id: 'a', say: 'It stands! A bridge of bone over the ravine. I shall write a very long paper.', emote: 'happy', if: Q('fossil_bridge', 'done'), else: 'b' },
    { id: 'a2', say: 'Explorer Fitz went over to the temple already. He will need rescuing. Probably.', goto: '$end' },
    { id: 'b', say: 'The old long-neck by the ravine is missing three bones. They are scattered round my dig site.', if: Q('lost_calf', 'done'), else: 'c' },
    { id: 'b2', say: 'Carry them to its pedestal and it will stand up and make a bridge. Trust me. I am a professor.', choices: [{ label: 'I will find the bones', do: offer('fossil_bridge'), goto: '$end' }, { label: 'Will it really stand?', goto: 'sure' }] },
    { id: 'sure', say: 'Mostly certain. Sixty percent. Fifty-five.', emote: 'worried', goto: 'b2' },
    { id: 'c', say: 'Fascinating... oh, hello. I am mid-dig. Come back when the camp is less noisy.', goto: '$end' }] },
  fitz_talk: { start: 'a', nodes: [
    { id: 'a', say: 'You got the Sun Idol! The masks are asleep and so, finally, am I. Almost.', emote: 'happy', if: Q('sun_idol', 'done'), else: 'b' },
    { id: 'a2', say: 'Elder Moa looks worried. Better see her.', goto: '$end' },
    { id: 'b', say: 'Psst. The temple past the bone bridge has the Sun Idol, and two floating masks that shoot darts at me.', if: Q('fossil_bridge', 'done'), else: 'c' },
    { id: 'b2', say: 'Their painted faces block everything. Hit them from behind or above!', choices: [{ label: 'I will get the idol', do: offer('sun_idol'), goto: '$end' }, { label: 'Why do you want it?', goto: 'why' }] },
    { id: 'why', say: 'Moa says the idol is the only thing that can face the mountain. Also it is very shiny.', goto: 'b2' },
    { id: 'c', say: 'I have a map! It is mostly question marks. There is a ravine in the way. Talk to the professor.', goto: '$end' }] },
  pip_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Mrrrm? *sniffs your hand*', choices: [{ label: '*pat her head*', goto: 'pat' }, { label: 'Come on, Pip!', goto: 'come' }] },
    { id: 'pat', say: '*happy tail wiggle*', emote: 'love', goto: '$end' },
    { id: 'come', say: 'Mrrrm! *trots after you*', emote: 'happy', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + fern loot
export const FERN_RPG = {
  enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1,
  loot: {
    fern_cache: { label: 'Camp cache', rolls: 2, guaranteed: [{ give: 'trail_mix', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [5, 12] }, { give: 'sticky_jam_jar', w: 25, n: [1, 2] }, { give: 'gear:@fern', w: 15 }, { give: 'table:pantry', w: 20 }] },
    fern_temple: { label: 'Temple offering', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@fern', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [15, 30] }, { give: 'wear:@any', w: 20 }, { give: 'heart_tonic', w: 20 }, { give: 'gear:@fern', w: 15 }, { give: 'table:potions', w: 15 }] },
  },
  quests: [
    { id: 'stolen_egg', name: '1. The Stolen Egg', giver: 'Egg-keeper Tamsin', summary: 'An Egg Thief ran into the western thicket with Tamsin\'s speckled egg. Catch it.',
      offer: 'An Egg Thief took my speckled egg into the thicket!', steps: [{ type: 'goto', where: 'thicket', radius: 6 }, { type: 'defeat', enemy: 'thicket', n: 1 }, { type: 'talk', who: 'Egg-keeper Tamsin' }],
      rewards: { xp: 40, sparks: 10, items: [{ id: 'trail_mix', n: 2 }] } },
    { id: 'raptor_pen', name: '2. Trouble in the Pen', giver: 'Raptor-wrangler Kesh', requires: 'stolen_egg', summary: 'Two wild Nippers broke into the raptor pen. Calm them (stomp or feed them).',
      offer: 'Wild Nippers in my pen. Calm them.', steps: [{ type: 'goto', where: 'raptor_pen', radius: 6 }, { type: 'defeat', enemy: 'pen', n: 2 }, { type: 'talk', who: 'Raptor-wrangler Kesh' }],
      rewards: { xp: 80, sparks: 20, table: 'fern_cache' } },
    { id: 'lost_calf', name: '3. Pip on the Beat', giver: 'Drummer Bo', requires: 'raptor_pen', summary: 'Walk Pip the grazer calf from the pond to the river ford.',
      offer: 'Bring Pip to the ford.', steps: [{ type: 'talk', who: 'pip' }, { type: 'escort', who: 'pip', where: 'ford', radius: 4 }, { type: 'talk', who: 'Drummer Bo' }],
      rewards: { xp: 90, sparks: 20, items: [{ id: 'sticky_jam_jar', n: 2 }] } },
    { id: 'fossil_bridge', name: '4. Bones Want to Be Bridges', giver: 'Prof. Gneiss', requires: 'lost_calf', summary: 'Carry three Fossil Bones to the long-neck skeleton\'s pedestal so it stands up over the ravine.',
      offer: 'Three bones, one pedestal, one bridge.', steps: [{ type: 'goto', where: 'dig_site', radius: 6 }, { type: 'goto', where: 'ravine_far', radius: 5, hint: 'Carry the three Fossil Bones to the pedestal by the ravine, then cross the bridge' }, { type: 'talk', who: 'Prof. Gneiss' }],
      rewards: { xp: 120, sparks: 30, table: 'fern_cache' } },
    { id: 'sun_idol', name: '5. The Sun Idol', giver: 'Explorer Fitz', requires: 'fossil_bridge', summary: 'Silence the two temple masks and take the Sun Idol from the top of the pyramid.',
      offer: 'Masks, darts, idol. Easy!', steps: [{ type: 'defeat', enemy: 'temple', n: 2 }, { type: 'goto', where: 'pyramid_top', radius: 3 }, { type: 'talk', who: 'Elder Moa' }],
      rewards: { xp: 160, sparks: 40, table: 'fern_temple' } },
    { id: 'mount_thunder', name: '6. The Mountain Wakes', giver: 'Elder Moa', requires: 'sun_idol', summary: 'Cross the rope bridge to the volcano and plug Mount Thunder\'s three vents with boulders.',
      offer: 'Three vents, three boulders. Calm the mountain.', steps: [{ type: 'goto', where: 'volcano_foot', radius: 8 }, { type: 'waitFor', cond: 'flag', name: 'mount_thunder_asleep', hint: 'Plug all three vents while they are quiet' }, { type: 'talk', who: 'Elder Moa' }],
      rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
  ],
};

// ------------------------------------------------------------------ RPG showcase: Moa's Camp
// camp plateau (top y 1) with the thicket west and the raptor pen east; the ravine north (fossil bridge); the temple plateau
// (top 2.4) with the pyramid; the rope bridge to the volcano foot (top 2.4) where Mount Thunder waits.
export function longMigration() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'flm' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // terrain
  add('ground_slab', [0, 0, 0], { scale: [10, 1, 4] }); // x -40..40, z -16..16
  add('ground_slab', [0, 1.4, -36], { scale: [5, 1, 3] }); // temple plateau z -48..-24
  add('ground_slab', [0, 1.4, -72], { scale: [6, 1, 4] }); // volcano foot z -88..-56
  add('start', [0, 1, 13], { yaw: 180 });
  add('signpost', [-3, 1, 11], { props: { text: 'Moa\'s Camp: talk to all!' } });
  add('rpg_signpost', [3, 1, 11], { pid: 'wp_camp', yaw: 180, props: { name: 'Moa\'s Camp' } });
  // townsfolk
  add('npc_fern_moa', [0, 1, 2], { yaw: 180, props: { name: 'Elder Moa', dialogue: 'moa_talk', wander: 0 } });
  add('npc_fern_tamsin', [-12, 1, 4], { yaw: 90, props: { name: 'Egg-keeper Tamsin', dialogue: 'tamsin_talk', wander: 1 } });
  add('npc_fern_kesh', [22, 1, 4], { yaw: -90, props: { name: 'Raptor-wrangler Kesh', dialogue: 'kesh_talk', wander: 1 } });
  add('npc_fern_bo', [8, 1, 8], { yaw: -120, props: { name: 'Drummer Bo', dialogue: 'bo_talk', wander: 1 } });
  add('npc_fern_gneiss', [-8, 1, -10], { yaw: 0, props: { name: 'Prof. Gneiss', dialogue: 'gneiss_talk', wander: 1 } });
  add('npc_fern_fitz', [10, 1, -10], { yaw: 0, props: { name: 'Explorer Fitz', dialogue: 'fitz_talk', wander: 1 } });
  add('npc_fern_pip', [-30, 1, -8], { yaw: 90, pid: 'pip', props: { name: 'Pip', tag: 'pip', dialogue: 'pip_talk', wander: 1, escort: 'pip' } });
  // camp dressing + services
  add('fern_egg_nest', [-14, 1, 7]); add('fern_dino_egg', [-14, 1.3, 7]); add('fern_egg_incubator', [-16, 1, 2]);
  add('vendor_stall', [-4, 1, 10], { yaw: 180, props: { title: 'Moa\'s Trading Mat', stock: 'rpg:trail_mix:6, rpg:heart_tonic:8, rpg:sticky_jam_jar:10' } });
  add('rpg_rest_spot', [4, 1, -2], { props: { name: 'Camp fire' } });
  add('rpg_stat_shrine', [0, 1, -6], { pid: 'sh_fern', props: { mode: 'point', stat: 'grit' } });
  add('fern_kt_totem_arch', [0, 0.65, -12.5], { props: { width: 8 } }); // gate over the road to the fossil bridge
  for (const [x, z] of [[-18, 14], [18, 14], [-24, -12], [26, -13], [-6, 14], [6, 14], [-36, 12], [36, 12]]) add('fern_palm_tree', [x, 1, z], { yaw: x * 13 });
  for (const [x, z] of [[-20, 0], [16, -4], [30, 12]]) add('fern_giant_fern', [x, 1, z]);
  add('rpg_loot_chest', [-18, 1, -12], { yaw: 90, pid: 'cache_w', props: { table: 'fern_cache', look: 'wooden', name: 'Camp cache' } });
  // 1. thicket (west): the egg thief
  add('rpg_map_marker', [-32, 1, 4], { props: { name: 'thicket', label: 'The Thicket', color: '#3f7a3a' } });
  for (const [x, z] of [[-34, 8], [-30, 10], [-38, 2], [-36, -2], [-28, 0]]) add('fern_flower_bush', [x, 1, z]);
  add('fern_egg_thief', [-34, 1, 4], { props: { $group: 'thicket', $lvl: 1 } });
  add('fern_compy', [-30, 1, 6], { props: { $group: 'thicket_small' } }); add('fern_compy', [-36, 1, 6], { props: { $group: 'thicket_small' } });
  // 2. raptor pen (east)
  add('rpg_map_marker', [32, 1, 2], { props: { name: 'raptor_pen', label: 'Raptor Pen', color: '#9a5a2a' } });
  for (const x of [26, 30, 34, 38]) { add('fern_temple_block', [x, 1, -6], { scale: [1, 0.6, 0.5] }); add('fern_temple_block', [x, 1, 10], { scale: [1, 0.6, 0.5] }); }
  add('fern_nipper', [30, 1, 2], { props: { $group: 'pen', $lvl: 2 } }); add('fern_nipper', [34, 1, 4], { props: { $group: 'pen', $lvl: 2 } });
  add('fern_meat', [24, 1, 0]); add('fern_meat', [24, 1, 2]); add('fern_raptor_mount', [36, 1, -2], { yaw: -90 });
  // 3. pond -> ford (Pip)
  add('rpg_map_marker', [-30, 1, -8], { props: { name: 'pond', label: 'Pond', color: '#4aa8d8' } });
  add('rpg_map_marker', [14, 1, -14], { props: { name: 'ford', label: 'The Ford', color: '#4aa8d8' } });
  add('fern_cw_herd_grazer', [24, 1, -12], { yaw: 90, props: { shape: 'line', length: 10, phase: 0.2 } });
  // 4. dig site + ravine + fossil bridge (north edge z = -16; temple plateau starts at z = -24)
  add('rpg_map_marker', [-10, 1, -12], { props: { name: 'dig_site', label: 'Dig Site', color: '#e8dcc4' } });
  add('fern_fossil_dig', [-12, 1, -12]);
  for (const [x, z] of [[-14, -8], [-26, -14], [30, -14]]) add('fern_fossil_bone', [x, 1.2, z]);
  add('fern_fossil_bridge', [0, 1, -16.2], { yaw: 180, props: { need: 3, length: 10 } });
  add('fern_mossy_slab', [0, 1, -13.2], { scale: [0.6, 1.8, 0.6] });
  add('rpg_map_marker', [0, 2.4, -28], { props: { name: 'ravine_far', label: 'Far Side', color: '#e8dcc4' } });
  // 5. temple plateau: masks, pyramid, idol
  add('fern_stepped_pyramid', [-8, 2.4, -38]);
  add('rpg_map_marker', [-8, 7.4, -38], { props: { name: 'pyramid_top', label: 'Pyramid Top', color: '#ffb02e' } });
  add('fern_idol', [-8, 7.4, -38]);
  add('fern_tribal_mask', [-2, 4.4, -34], { props: { $group: 'temple', $lvl: 3 } }); add('fern_tribal_mask', [-14, 4.4, -32], { props: { $group: 'temple', $lvl: 3 } });
  add('fern_glyph_pillar', [6, 2.4, -30]); add('fern_glyph_pillar', [6, 2.4, -42]); add('fern_dart_wall', [14, 2.4, -36], { yaw: -90 });
  add('rpg_loot_chest', [12, 2.4, -44], { yaw: -90, pid: 'ch_temple', props: { table: 'fern_temple', look: 'royal', name: 'Temple offering' } });
  add('rpg_level_zone', [0, 2.4, -36], { scale: [5, 1, 3], props: { min: 3, max: 4 } });
  // 6. rope bridge -> volcano foot: Mount Thunder
  add('fern_rope_bridge', [0, 2.1, -52]);
  add('rpg_map_marker', [0, 2.4, -60], { props: { name: 'volcano_foot', label: 'Volcano Foot', color: '#ff5a1f' } });
  add('checkpoint', [-3, 2.4, -58]);
  add('fern_mount_thunder', [0, 2.4, -74], { props: { arena: 18, flag: 'mount_thunder_asleep' } });
  add('fern_lava_flow', [-21, 2.4, -72], { props: { width: 4, depth: 30, thick: 0.4, mode: 'channel', channel: 'thunder', rise: 1.2, speed: 0.3 } });
  add('fern_lava_flow', [21, 2.4, -72], { props: { width: 4, depth: 30, thick: 0.4, mode: 'channel', channel: 'thunder', rise: 1.2, speed: 0.3 } });
  add('fern_volcano_cone', [-30, 2.4, -96], { scale: [1.5, 1.5, 1.5] }); add('fern_volcano_cone', [32, 2.4, -98], { scale: [1.2, 1.2, 1.2] });
  return {
    version: 1, name: 'Moa\'s Camp: The Long Migration', franchise: 'fern',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, music: 'fern', objectives: [{ type: 'reach_goal', label: 'Help the camp, then put Mount Thunder to sleep' }], objectiveMode: 'all' },
    ext: { rpg: FERN_RPG, dialogues: DIALOGUES },
    parts: P,
  };
}
