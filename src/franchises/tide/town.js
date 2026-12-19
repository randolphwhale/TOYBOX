// tide Wave 4 townsfolk + RPG layer + cards. Six townsfolk of Brinebeard Bay (defineNPC) with branching Story conversations
// (level.ext.dialogues), the quest chain "The Moon Pearl" (level.ext.rpg; each quest requires the one before) plus side quests,
// tide loot tables (registered for every level by the index), six Legendary cards (defineLegendCard) and two deep-sea fish.
import { defineNPC } from '../../systems/npc.js';
import { defineLegendCard, defineFish } from '../../systems/kitdata.js';
import { C } from './models.js';

const NP = (o) => defineNPC({ franchise: 'tide', ...o, tags: ['tide', 'pirate', 'sea', 'townsfolk', ...(o.tags || [])] });
export const TOWNSFOLK = [
  NP({ id: 'npc_tide_harbourmistress', label: 'Harbourmistress Greta Gale', height: 1.7, idle: 'tap', voice: { pitch: 0.95, rate: 1.0 }, bark: 'Moorings are two doubloons a night!', tags: ['harbour', 'leader', 'captain'],
    look: { shape: 'tall', body: C.stripe, legs: C.ink, sleeves: C.stripe, accent: C.gold, hat: 'tricorn', hatC: C.ink, hatC2: C.gold, hair: 0xb5482a, extras: ['belt', 'collar'], prop: 'clipboard', skin: 0xe8b48a },
    description: 'Harbourmistress Greta Gale runs Brinebeard Bay\'s docks and has not seen the moon rise over the water for a month.', lines: 'No moon, no tides, no trade.|Every ship in this harbour is stuck in the mud.' }),
  NP({ id: 'npc_tide_shipwright', label: 'Shipwright Odessa', height: 1.6, idle: 'sway', voice: { pitch: 1.05, rate: 0.9 }, bark: 'Measure twice, caulk once.', tags: ['shipwright', 'builder', 'boat'],
    look: { shape: 'box', body: C.plank2, legs: 0x4a3a2a, sleeves: C.sail, accent: C.rope, hat: 'bandana', hatC: C.sash, hair: 0x2a1a1a, extras: ['apron', 'goggles'], apron: C.darkwood, prop: 'hammer', skin: 0x9a6a48 },
    description: 'Shipwright Odessa builds the fastest cutters in the bay and races them in the Regatta every spring.', lines: 'A hull is a promise to the sea.|Mind the fresh tar.' }),
  NP({ id: 'npc_tide_lightkeeper', label: 'Lighthouse Keeper Finn', height: 1.5, idle: 'bob', voice: { pitch: 0.75, rate: 0.85 }, bark: 'Keep the lamp lit, keep the ships safe.', tags: ['lighthouse', 'elder', 'lamp'],
    look: { shape: 'stout', body: 0xf3ead2, legs: C.ink, sleeves: 0xf3ead2, accent: C.sash, hat: 'beanie', hatC: C.sash, hair: 0xe0e0e0, extras: ['beard', 'scarf'], scarfC: C.stripe, prop: 'lantern', skin: 0xf0c8a0 },
    description: 'Lighthouse Keeper Finn has watched the bay for fifty years and remembers the night the Moon Pearl sank.', lines: 'The sea keeps what it takes. Mostly.|Fog\'s coming. Fog\'s always coming.' }),
  NP({ id: 'npc_tide_diver', label: 'Diver Coralie', height: 1.45, idle: 'sway', voice: { pitch: 1.2, rate: 1.15 }, bark: 'Hold your breath and follow the bubbles!', tags: ['diver', 'swimmer', 'pearl'],
    look: { shape: 'round', body: C.teal, legs: C.teal, sleeves: C.teal, accent: C.gold, hat: 'visor', hatC: C.gold, hair: 0x1a1a2a, extras: ['goggles', 'pack'], prop: 'fish', skin: 0xc68a62 },
    description: 'Diver Coralie has touched the bottom of every reef in the bay and knows where the air pockets hide.', lines: 'Air pockets are little silver domes. Swim up into them!|The deep hatches only open for a Pearl Diver suit.' }),
  NP({ id: 'npc_tide_parrot', label: 'Bosun Crackers', height: 0.9, idle: 'float', voice: { pitch: 1.6, rate: 1.4 }, bark: 'Squawk! Pieces of eight!', tags: ['parrot', 'bird', 'pet'],
    look: { shape: 'round', body: 0x3ac86a, legs: C.gold, sleeves: 0xd94a3a, accent: 0x3a8ad8, hat: 'tricorn', hatC: C.ink, hatC2: C.gold, hair: 0xd94a3a, extras: ['nose_long', 'tail', 'eyepatch'], prop: 'none', skin: 0x3ac86a },
    description: 'Bosun Crackers, a one-eyed parrot who outranks most of the crew and repeats every secret he hears.', lines: 'Squawk! Moon Pearl! Moon Pearl!|Crackers wants a cracker!' }),
  NP({ id: 'npc_tide_cabin_kid', label: 'Cabin-Kid Tam', height: 1.1, idle: 'bob', voice: { pitch: 1.45, rate: 1.3 }, bark: 'I\'m gonna sail round the whole world!', tags: ['kid', 'sailor', 'racer'],
    look: { shape: 'bean', body: C.sash, legs: 0x3a4a6a, sleeves: C.foam, accent: C.gold, hat: 'bandana', hatC: C.stripe, hair: 0xd8873a, extras: ['scarf'], scarfC: C.gold, prop: 'flag', skin: 0xffd9b3 },
    description: 'Cabin-Kid Tam swabs the decks of every ship in the harbour and dreams of winning the Regatta.', lines: 'Did you see the gulls? They race too!|Odessa says I can crew for her one day.' }),
].filter(Boolean);
export const NPC_DIALOGUE = { npc_tide_harbourmistress: 'greta_talk', npc_tide_shipwright: 'odessa_talk', npc_tide_lightkeeper: 'finn_talk', npc_tide_diver: 'coralie_talk', npc_tide_parrot: 'crackers_talk', npc_tide_cabin_kid: 'tam_talk' };

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  greta_talk: { start: 'hi', nodes: [
    { id: 'hi', say: 'Ahoy! You there, with the boots. Do you know why the tide has stopped?', emote: 'worried', if: Q('moon_pearl', 'done'), else: 'ask' },
    { id: 'done', say: 'The moon is back on the water and the tide runs again! Free moorings for life, hero.', emote: 'happy', do: [{ do: 'give', value: 'tide_doubloon' }], goto: '$end' },
    { id: 'ask', say: 'The harbour is all mud and stuck keels. What can I tell you?', choices: [
      { label: 'Why did the tide stop?', goto: 'why' }, { label: 'Where should I start?', goto: 'start' }, { label: 'Just looking around', goto: 'bye' }] },
    { id: 'why', say: 'Finn says the Moon Pearl was stolen from the lighthouse lens. No pearl, no pull, no tide. Ask him.', goto: '$end' },
    { id: 'start', say: 'Talk to Finn at the lighthouse. Then Odessa can lend you a boat to reach the islands.', goto: '$end' },
    { id: 'bye', say: 'Mind the gulls. They steal.', goto: '$end' }] },
  odessa_talk: { start: 'a', nodes: [
    { id: 'a', say: 'A boat? I have one cutter left that floats, and the Regatta is next week.', if: Q('sea_legs', 'done'), else: 'b' },
    { id: 'a2', say: 'You brought her back without a scratch! Keep sailing her, she likes you.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'Need something?', choices: [
      { label: 'How do I sail?', goto: 'sail' }, { label: 'What is the Regatta?', goto: 'race' }, { label: 'Nice hammer', goto: 'ham' }] },
    { id: 'sail', say: 'Step aboard and press {action} to take the tiller. The wind fills the sail on its own; ride the wakes for a hop.', goto: '$end' },
    { id: 'race', say: 'Three laps round the buoys, through every ring. The gull-crew cheats, so watch them on the turns.', set: [{ flag: 'tide_regatta' }], goto: '$end' },
    { id: 'ham', say: 'It has driven ten thousand nails. Do not touch it.', emote: 'angry', goto: '$end' }] },
  finn_talk: { start: 'a', nodes: [
    { id: 'a', say: 'The lens is dark. Someone took the Moon Pearl out of it on the night of the fog.', emote: 'sad', if: { item: 'tide_pearl', n: 1 }, else: 'b' },
    { id: 'give', say: 'Is that... a pearl? Not THE pearl, but a start. May I?', choices: [{ label: 'Take it', goto: 'thanks', do: [{ do: 'give', value: 'sparks' }] }, { label: 'Not yet', goto: '$end' }] },
    { id: 'thanks', say: 'The lamp flickers! The real Moon Pearl must be close: deep, past the reef hatch.', emote: 'love', goto: '$end' },
    { id: 'b', say: 'Bosun Barnaby\'s crew rowed out to the reef that night. Two anchors, no manners. Start there.', choices: [
      { label: 'Who is Barnaby?', goto: 'who' }, { label: 'How do I go deep?', goto: 'deep' }] },
    { id: 'who', say: 'The Dreadnought\'s bosun. He reels you in with his chains. Pull away, then hit him after the slam.', goto: '$end' },
    { id: 'deep', say: 'Coralie has a Pearl Diver suit hidden in her shrine. With it you never run out of air.', goto: '$end' }] },
  coralie_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Blub! Sorry, habit. Want to learn to dive?', emote: 'happy', choices: [
      { label: 'Teach me', goto: 'teach' }, { label: 'Where are the air pockets?', goto: 'air' }, { label: 'I can\'t swim', goto: 'swim' }] },
    { id: 'teach', say: 'Your air ring drains underwater. Silver bubble domes refill it. Breath gates only open if you still have lots of air left.', goto: '$end' },
    { id: 'air', say: 'One under the arch, one in the sunken hull, and one by the kelp curtain. Follow the bubbles up.', goto: '$end' },
    { id: 'swim', say: 'Then find the Tidefins shrine on the sandbar first!', emote: 'surprised', goto: '$end' }] },
  crackers_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Squawk! Cracker? Cracker?', choices: [{ label: '*give a cracker*', goto: 'secret' }, { label: 'No crackers, sorry', goto: 'sulk' }] },
    { id: 'secret', say: 'Squawk! Dreadnought! Under the fog! Moon Pearl in the hold! Squawk!', emote: 'happy', set: [{ flag: 'tide_parrot_secret' }], goto: '$end' },
    { id: 'sulk', say: '*turns his back on you and preens*', emote: 'angry', goto: '$end' }] },
  tam_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Are you the hero? Can you race? I bet you can\'t beat the gulls!', emote: 'happy', choices: [
      { label: 'Race the gulls?', goto: 'gulls' }, { label: 'Got any tips?', goto: 'tip' }, { label: 'Later, kid', goto: 'later' }] },
    { id: 'gulls', say: 'Climb the lighthouse steps and jump into the wind. With the Gullwing cape you can glide all the way to the cay!', set: [{ flag: 'tam_dare' }], goto: '$end' },
    { id: 'tip', say: 'Riptides change direction when the moon dial turns. Wait for the arrows to point your way.', goto: '$end' },
    { id: 'later', say: 'Landlubber!', emote: 'happy', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + side quests + tide loot
export const LOOT = {
  tide_chest: { label: 'Sea chest', rolls: 2, guaranteed: [{ give: 'tide_doubloon', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [5, 12] }, { give: 'tide_pearl', w: 20, n: [1, 1] }, { give: 'gear:@tide', w: 15 }, { give: 'table:pantry', w: 25 }] },
  tide_hoard: { label: 'Pirate hoard', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@tide', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [15, 30] }, { give: 'wear:@any', w: 20 }, { give: 'grand_tonic', w: 15 }, { give: 'gear:@tide', w: 20 }, { give: 'table:potions', w: 15 }] },
  tide_wreck: { label: 'Wreck salvage', rolls: 2, entries: [{ give: 'sparks', w: 50, n: [3, 9] }, { give: 'tide_doubloon', w: 30, n: [1, 3] }, { give: 'table:potions', w: 20 }] },
};
export const CHAIN = [
  { id: 'moon_pearl', name: 'The Moon Pearl', giver: 'Harbourmistress Greta Gale', summary: 'The tide has stopped. Find out who took the Moon Pearl from the lighthouse lens.',
    offer: 'No moon on the water, no tide in the bay. Finn at the lighthouse saw something. Ask him, then ask the parrot: that bird hears everything.',
    steps: [{ type: 'talk', who: 'Lighthouse Keeper Finn' }, { type: 'talk', who: 'Bosun Crackers' }, { type: 'talk', who: 'Harbourmistress Greta Gale' }], rewards: { xp: 40, sparks: 10 } },
  { id: 'sea_legs', name: 'Sea Legs', giver: 'Harbourmistress Greta Gale', requires: 'moon_pearl', summary: 'Borrow Odessa\'s cutter and sail out to Gull Cay.',
    offer: 'The thieves sailed for Gull Cay. Odessa will lend you a cutter: sail out and plant our flag at the landing.',
    steps: [{ type: 'talk', who: 'Shipwright Odessa' }, { type: 'goto', where: 'gull_cay', radius: 7 }], rewards: { xp: 80, sparks: 20, table: 'tide_chest' } },
  { id: 'two_anchors', name: 'Two Anchors', giver: 'Harbourmistress Greta Gale', requires: 'sea_legs', summary: 'Beat Bosun Barnaby on the reef and take his chart.',
    offer: 'Barnaby is camped on the reef with his anchors. Clear his deckhands, then take him down. He has the Dreadnought\'s chart.',
    steps: [{ type: 'defeat', enemy: 'reef_crew', n: 3 }, { type: 'defeat', enemy: 'tide_bosun_barnaby', n: 1 }, { type: 'talk', who: 'Lighthouse Keeper Finn' }], rewards: { xp: 150, sparks: 40, table: 'tide_hoard' } },
  { id: 'into_the_deep', name: 'Into the Deep', giver: 'Lighthouse Keeper Finn', requires: 'two_anchors', summary: 'Find the Pearl Diver suit and open the depth hatch to the Dreadnought\'s grave.',
    offer: 'The chart marks a hatch on the sea floor. Only a Pearl Diver can open it. Coralie\'s shrine is by the kelp.',
    steps: [{ type: 'goto', where: 'diver_shrine', radius: 5 }, { type: 'goto', where: 'deep_hatch', radius: 6 }], rewards: { xp: 120, sparks: 30 } },
  { id: 'dreadnought', name: 'The Drowned Dreadnought', giver: 'Lighthouse Keeper Finn', requires: 'into_the_deep', summary: 'Sink the Drowned Dreadnought for good and bring the Moon Pearl home.',
    offer: 'Climb the masts it raises and stomp the ghost-lamp on its deck. Level 4 at least, mind.',
    steps: [{ type: 'defeat', enemy: 'tide_drowned_dreadnought', n: 1 }, { type: 'talk', who: 'Harbourmistress Greta Gale' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
  { id: 'tam_regatta', name: 'Gull Race', giver: 'Cabin-Kid Tam', summary: 'Tam dares you to reach the top of the lighthouse and glide to the cay.',
    offer: 'Top of the lighthouse, then the cay. Bet you can\'t!', steps: [{ type: 'goto', where: 'lamp_top', radius: 4 }, { type: 'goto', where: 'gull_cay', radius: 7 }, { type: 'talk', who: 'Cabin-Kid Tam' }], rewards: { xp: 50, sparks: 15 } },
  { id: 'coralie_pearls', name: 'Pearls for Coralie', giver: 'Diver Coralie', summary: 'Coralie wants three pearls from the reef for her necklace.',
    offer: 'Three pearls, please. The clams on the reef open and shut: grab them when they gape.', steps: [{ type: 'collect', item: 'tide_pearl', n: 3 }, { type: 'bring', item: 'tide_pearl', n: 3, who: 'Diver Coralie' }], rewards: { xp: 60, sparks: 20, table: 'tide_wreck' } },
];
export const TIDE_RPG = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT, quests: CHAIN };

// ------------------------------------------------------------------ legend cards (cards kit: appended to the Brinebeard set)
export const LEGENDS = [
  defineLegendCard('tide', { id: 'tide_legend_brine_bess', name: 'Captain Brine Bess', cost: 7, power: 7, hp: 9, keyword: 'Boarding Party', text: 'When played, summons two 1/1 deckhand crabs.', art: 'tide_brine_bess', flavour: 'Her cutlass has never lost a duel. Her temper has never won one.' }),
  defineLegendCard('tide', { id: 'tide_legend_kraken', name: 'Maelstrom Kraken', cost: 9, power: 9, hp: 14, keyword: 'Undertow', text: 'At the start of your turn, pulls the weakest enemy toy into the deep (-2 health).', art: 'tide_maelstrom_kraken', flavour: 'Eight arms, one appetite.' }),
  defineLegendCard('tide', { id: 'tide_legend_barnaby', name: 'Bosun Two-Anchors', cost: 5, power: 6, hp: 6, keyword: 'Reel In', text: 'Drags an enemy toy to the front row when played.', art: 'tide_bosun_barnaby', flavour: 'One anchor for the ship. One for you.' }),
  defineLegendCard('tide', { id: 'tide_legend_dreadnought', name: 'Drowned Dreadnought', cost: 10, power: 10, hp: 13, keyword: 'Risen', text: 'Gains +1 power every turn it survives.', art: 'tide_drowned_dreadnought', flavour: 'It sank once. It did not stay sunk.' }),
  defineLegendCard('tide', { id: 'tide_legend_moon_dial', name: 'The Moon Dial', cost: 3, power: 1, hp: 6, keyword: 'Turn the Tide', text: 'Swap the power and health of one toy.', art: 'tide_moon_dial', flavour: 'Turn it, and the whole bay turns with it.' }),
  defineLegendCard('tide', { id: 'tide_legend_saucy_gull', name: 'The Saucy Gull', cost: 4, power: 4, hp: 5, keyword: 'Tailwind', text: 'Your other boats and gulls attack first this turn.', art: 'tide_vh_saucy_gull', flavour: 'Fastest sloop in the bay, and she knows it.' }),
].filter(Boolean);

// ------------------------------------------------------------------ two deep-sea fish for the fishing kit
export const FISH = [
  defineFish('tide', { name: 'Ghost Marlin', hab: 'sea', when: 'night', pat: 'zigzag', size: 5, cm: [180, 320], color: 0x9ff5e0, value: 180, fact: 'Glows pale green and only bites when the lighthouse lamp is lit.' }),
  defineFish('tide', { name: 'Lantern Jack', hab: 'sea', when: 'any', pat: 'tugger', size: 3, cm: [30, 70], color: 0xffc94a, value: 60, fact: 'Carries a little light on a stalk to find crabs in the dark.' }),
].filter(Boolean);
