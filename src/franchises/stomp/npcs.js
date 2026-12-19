// stomp Wave 4 townsfolk + RPG layer. Six townsfolk (Mayor Plumtree, Sergeant Sparkplug and Kiko the Kaiju Fan live in rides.js; Dot
// Girder, Dr. Ottoline Minim-Vale and Benny the Bus Driver are here) with branching Story conversations (level.ext.dialogues), the
// quest chain "Two Sides of the Boulevard" (level.ext.rpg: 4 linked quests + 2 side quests), stomp loot tables (home.js) and a pet
// trainer (bt_trainer cls 'stomp': titan-type pets). Used by the exploration showcase "Downtown Sandbox" (showcases2.js).
import { defineNPC } from '../../systems/npc.js';
import { C } from './models.js';
import { asGiver } from './retro.js';
import { LOOT } from './home.js';

const NP = (o) => asGiver(defineNPC({ franchise: 'stomp', ...o, tags: ['stomp', 'townsfolk', ...(o.tags || [])] }));
export const dotNpc = NP({ id: 'stomp_npc_dot', label: 'Dot Girder', height: 1.6, idle: 'tap', voice: { pitch: 1.1, rate: 1.1 }, bark: 'Knock it down, I\'ll build it better!', tags: ['builder', 'crane', 'construction'],
  look: { shape: 'stout', body: C.orange, legs: C.corpsDark, sleeves: C.orange, accent: C.hazard, hat: 'helmet', hatC: C.hazard, hair: 0x3a2a1e, extras: ['belt', 'goggles'], beltC: C.ink, prop: 'hammer', skin: 0xc68a62 },
  description: 'Dot Girder runs the Rebuild Crew: every toy building a monster knocks down, her tiny builders put back up by morning.',
  lines: 'Smashed it? Lovely. Gives my crew something to do.|Never stand under a crane. Or a kaiju.' });
export const ottolineNpc = NP({ id: 'stomp_npc_ottoline', label: 'Dr. Ottoline Minim-Vale', height: 1.55, idle: 'sway', voice: { pitch: 1.25, rate: 1.15 }, bark: 'Size is relative!', tags: ['scientist', 'shrink', 'lab'],
  look: { shape: 'tall', body: C.white, legs: C.purpleDark, sleeves: C.white, accent: C.beamP, hat: 'none', hair: 0xf4f6fb, extras: ['goggles', 'apron'], apron: C.white, prop: 'clipboard', skin: 0xffd9b3 },
  description: 'Dr. Ottoline Minim-Vale invented the size ray. Her twin sister, Professor Minim, stole it. They are not on speaking terms.',
  lines: 'My sister thinks small. I think SMALLER.|Never point the ray at a mirror.' });
export const bennyNpc = NP({ id: 'stomp_npc_benny', label: 'Benny the Bus Driver', height: 1.75, idle: 'wave', voice: { pitch: 0.8, rate: 0.9 }, bark: 'Next stop: everywhere!', tags: ['driver', 'bus', 'traffic'],
  look: { shape: 'round', body: C.corps, legs: C.ink, sleeves: C.corps, accent: C.hazard, hat: 'cap', hatC: C.corps, hair: 0x2a1e18, extras: ['mustache', 'belt'], beltC: C.hazard, prop: 'whistle', skin: 0x8a5a3a },
  description: 'Benny has driven the number 9 bus down Big Stomp Boulevard for thirty years, through every rampage, and has never once been late.',
  lines: 'Hold tight! Monster crossing.|Thirty years, never late. Gridlock is ruining my record.' });
export const NPCS2 = [dotNpc, ottolineNpc, bennyNpc].filter(Boolean);

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  mayor_talk: { start: 'hi', nodes: [
    { id: 'hi', say: 'Hero! Thank goodness. The boulevard is split in two: half the town wants the monsters gone, half wants them on the parade float.', emote: 'worried', if: Q('two_sides', 'done'), else: 'ask' },
    { id: 'done', say: 'One boulevard again! Monsters on Tuesdays, parades on Saturdays. Here, the key to the city. Do NOT lose it.', emote: 'happy', goto: '$end' },
    { id: 'ask', say: 'What can the office of the Mayor do for you?', choices: [
      { label: 'How can I help?', goto: 'offer' }, { label: 'What is going on?', goto: 'what' }, { label: 'Any advice?', goto: 'tips' }, { label: 'Just looking around', goto: 'bye' }] },
    { id: 'offer', say: 'You moved Gridlock! Take the Key to the City from the plaza, open City Hall and ring the bell on the roof.', emote: 'happy', if: Q('gridlock', 'done'), else: 'offer1', do: [{ do: 'quest', value: 'two_sides' }], goto: '$end' },
    { id: 'offer1', say: 'Hear both sides first: the Sergeant for the city, little Kiko for the monsters. Then come back to me.', do: [{ do: 'quest', value: 'rush_hour' }], goto: '$end' },
    { id: 'what', say: 'Gridlock. A traffic jam so bad it stood up and started walking. Benny the bus driver saw it first. And the Minim sisters are feuding again.', goto: '$end' },
    { id: 'tips', say: 'Size matters here. Shrink to slip through pipes, grow to barge through plaster. Dr. Ottoline can explain. Slowly. Please make her explain slowly.', goto: '$end' },
    { id: 'bye', say: 'Mind the cones!', goto: '$end' }] },
  sergeant_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Cadet! The Corps has orders: contain the monsters. Also, contain the traffic. Mostly the traffic.', emote: 'angry', if: Q('gridlock', 'done'), else: 'b' },
    { id: 'a2', say: 'You stopped Gridlock without a single tank? Unusual. Commendable. Have a keycard.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'State your business.', choices: [
      { label: 'Where is Gridlock?', goto: 'where' }, { label: 'How do I beat it?', goto: 'how' }, { label: 'Can I borrow a tank?', goto: 'tank' }] },
    { id: 'where', say: 'Jammed in the plaza behind the Corps barrier. You need a keycard: the depot behind the cracked shop front has spares. Do not tell the Colonel.', goto: '$end' },
    { id: 'how', say: 'It cannot be hurt while its signal boxes blink. Smash the boxes, then go for the light on its head.', goto: '$end' },
    { id: 'tank', say: 'NO.', emote: 'angry', goto: '$end' }] },
  kiko_talk: { start: 'a', nodes: [
    { id: 'a', say: 'RAWR! Are you on the monster side or the city side?', emote: 'happy', choices: [
      { label: 'Monster side!', goto: 'monster', set: [{ flag: 'stomp_side', value: 'monster' }] }, { label: 'City side.', goto: 'city', set: [{ flag: 'stomp_side', value: 'city' }] }, { label: 'Both?', goto: 'both' }] },
    { id: 'monster', say: 'YES! Find a Kaiju Heart and you can barge through plaster walls! There is one on top of the old water tower. Bet you cannot reach it!', do: [{ do: 'quest', value: 'kiko_tower' }], goto: '$end' },
    { id: 'city', say: 'Booo. Okay, fine, the city is nice too. The buses are nice.', emote: 'sad', goto: '$end' },
    { id: 'both', say: 'Both? Is that allowed? Mayor Plumtree says it is the whole point.', goto: '$end' }] },
  dot_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Watch your step, the crew\'s working. You here to smash something?', choices: [
      { label: 'Maybe...', goto: 'maybe' }, { label: 'How do buildings come back?', goto: 'how' }, { label: 'Need a hand?', goto: 'help' }] },
    { id: 'maybe', say: 'Go on then. Every brick you knock down is a brick my crew gets paid to put back.', emote: 'happy', goto: '$end' },
    { id: 'how', say: 'Rebuild Crew. Tiny hard hats, tiny hammers, big hearts. Four seconds a building. Do not step on them.', goto: '$end' },
    { id: 'help', say: 'My crane is stuck at the top of the scaffold. Climb up and give the hook a kick for me?', do: [{ do: 'quest', value: 'dot_crane' }], goto: '$end' }] },
  ottoline_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Ah, a test subject! I mean, a hero.', if: Q('pocket_sized', 'done'), else: 'b' },
    { id: 'a2', say: 'You fit through the drain! Marvellous. My sister will be furious. Delightful.', emote: 'love', goto: '$end' },
    { id: 'b', say: 'My sister stole my size ray and hid it in her dollhouse lab. Interested in being small?', choices: [
      { label: 'I will fetch your charm', goto: 'take' }, { label: 'How small?', goto: 'small' }, { label: 'And big?', goto: 'big' }, { label: 'No thank you', goto: '$end' }] },
    { id: 'take', say: 'Splendid! Over the pencil bridge, the charm is on my bench. Then come back through the drain pipe. Small.', emote: 'happy', do: [{ do: 'quest', value: 'pocket_sized' }], goto: '$end' },
    { id: 'small', say: 'Pocket-size! The Pocket Charm is on my bench across the drain. Hold crouch to shrink. Tiny, you fit pipes and dollhouse doors.', goto: '$end' },
    { id: 'big', say: 'Size-Ray Arches make you grow. Big heroes barge through Brittle Facades. Titans... please do not become a titan near my lab.', goto: '$end' }] },
  benny_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Thirty years on the number 9. Never late. Until today.', emote: 'sad', if: Q('gridlock', 'done'), else: 'b' },
    { id: 'a2', say: 'Traffic is flowing! I am only four minutes behind schedule. That is basically on time. Hop on any time.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'Gridlock is parked across my whole route.', choices: [{ label: 'I\'ll move it', goto: 'move' }, { label: 'Take another road?', goto: 'road' }] },
    { id: 'move', say: 'You would? The barrier wants a Corps Keycard: the depot behind the cracked shop front has one. And bring a spare tyre. Bring two.', do: [{ do: 'quest', value: 'gridlock' }], goto: '$end' },
    { id: 'road', say: 'There is no other road. It is called Big Stomp BOULEVARD, not Big Stomp Many Roads.', emote: 'angry', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + side quests (loot tables in home.js)
export const STOMP_RPG = {
  enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT,
  quests: [
    { id: 'rush_hour', name: 'Two Sides of the Boulevard', giver: 'Mayor Plumtree', summary: 'The town is split over the monsters, and a walking traffic jam blocks the boulevard. Hear both sides.',
      offer: 'Talk to Sergeant Sparkplug for the city side and Kiko for the monster side. Then we will decide what to do about Gridlock.',
      steps: [{ type: 'talk', who: 'Sergeant Sparkplug' }, { type: 'talk', who: 'Kiko the Kaiju Fan' }, { type: 'talk', who: 'Mayor Plumtree' }], rewards: { xp: 40, sparks: 10 } },
    { id: 'pocket_sized', name: 'Pocket-Sized', giver: 'Dr. Ottoline Minim-Vale', requires: 'rush_hour', summary: 'Find the Pocket Charm in Ottoline\'s lab across the drain, and come back small.',
      offer: 'My bench is on the far side of the storm drain. Take the long way round, fetch the Pocket Charm, then come back THROUGH the drain pipe.',
      steps: [{ type: 'goto', where: 'lab', radius: 5 }, { type: 'talk', who: 'Dr. Ottoline Minim-Vale' }], rewards: { xp: 80, sparks: 20, table: 'stomp_crate' } },
    { id: 'gridlock', name: 'Clear the Jam', giver: 'Benny the Bus Driver', requires: 'pocket_sized', summary: 'Get past the Corps barrier and stop Gridlock, the traffic titan.',
      offer: 'It is in the plaza past the Corps barrier. Smash its signal boxes, then hit the light on its head. Level 3, I would say. Hold tight!',
      steps: [{ type: 'goto', where: 'plaza', radius: 8 }, { type: 'defeat', enemy: 'stomp_boss_gridlock', n: 1 }, { type: 'talk', who: 'Benny the Bus Driver' }], rewards: { xp: 150, sparks: 40, table: 'stomp_vault' } },
    { id: 'two_sides', name: 'One Boulevard', giver: 'Mayor Plumtree', requires: 'gridlock', summary: 'Open City Hall with the Key to the City and ring the boulevard bell from the roof.',
      offer: 'You have earned this: the Key to the City. Open City Hall, climb to the roof and ring the bell. Both sides will hear it.',
      steps: [{ type: 'goto', where: 'city_hall', radius: 5 }, { type: 'goto', where: 'bell', radius: 4 }, { type: 'talk', who: 'Mayor Plumtree' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
    { id: 'dot_crane', name: 'Crane Trouble', giver: 'Dot Girder', summary: 'Climb Dot\'s scaffold and free the stuck crane hook.',
      offer: 'Up the scaffold, kick the hook, come back down. Mind the Rebuild Crew.', steps: [{ type: 'goto', where: 'crane_top', radius: 3 }, { type: 'talk', who: 'Dot Girder' }], rewards: { xp: 50, sparks: 15 } },
    { id: 'kiko_tower', name: 'Monster Lookout', giver: 'Kiko the Kaiju Fan', summary: 'Kiko dares you to climb the old water tower and grab the Kaiju Heart.',
      offer: 'There is a Kaiju Heart on top of the water tower! Bet you cannot reach it. RAWR.', steps: [{ type: 'goto', where: 'water_tower', radius: 4 }, { type: 'talk', who: 'Kiko the Kaiju Fan' }], rewards: { xp: 60, sparks: 20, table: 'stomp_rubble' } },
  ],
};

// a pet trainer for the battle kit (titan-type pets: the cls 'stomp' fills the party when none is given)
export const trainer = (pos, yaw = 0) => ({ type: 'bt_trainer', pos, yaw, props: { name: 'Corporal Cogsworth', title: 'Corps Pet Handler', cls: 'stomp', party: 'Conehop 4, Windmech 5', sight: 6, intro: 'Halt! Corps regulations require a pet battle!', win: 'At ease. Your pets outrank mine.', reward: 30 } });
