// meadow Wave 4 townsfolk + RPG layer + legend cards. Three new folk of Wobble Meadows (Miller Oswin, Beekeeper Honora, Old Grubb
// the mole) join the three base townsfolk (Farmer Tilly, Baker Bun, Pip the Kid: franchises/_base/quests.js); all six get
// branching Story conversations (level.ext.dialogues) and the quest chain "The Sky Garden" (level.ext.rpg, each quest requires
// the one before) used by the exploration showcase "Tilly's Acres" (showcases.js). Loot tables are registered by v4/index.js.
import { defineNPC } from '../../../systems/npc.js';
import { defineLegendCard } from '../../../systems/kitdata.js';
import { MW } from './common.js';

const NP = (o) => defineNPC({ franchise: 'meadow', ...o, tags: ['meadow', 'wobble meadows', 'townsfolk', ...(o.tags || [])] });
export const TOWNSFOLK = [
  NP({ id: 'npc_meadow_miller', label: 'Miller Oswin', height: 1.65, idle: 'sway', voice: { pitch: 0.8, rate: 0.9 }, bark: 'Wind is free. Flour is not.', tags: ['miller', 'windmill', 'flour'],
    look: { shape: 'tall', body: 0xf2ead8, legs: 0x6a5a3a, sleeves: 0xf2ead8, accent: MW.red, hat: 'beanie', hatC: 0xf2ead8, hatC2: MW.red, hair: 0xb8b0a0, extras: ['apron', 'beard'], apron: 0xffffff, beardC: 0xe8e0d0, prop: 'broom', skin: 0xf0c8a0 },
    description: 'Miller Oswin keeps the big windmill turning and is dusted with flour from hat to boots.', lines: 'The sails turn, the stones grind, the bread rises.|Mind the gondolas, they do not stop for anybody.' }),
  NP({ id: 'npc_meadow_beekeeper', label: 'Beekeeper Honora', height: 1.5, idle: 'bob', voice: { pitch: 1.1, rate: 1.0 }, bark: 'Slow hands, happy bees.', tags: ['bees', 'honey', 'hive'],
    look: { shape: 'round', body: 0xfff4d0, legs: 0x5a4a3a, sleeves: 0xfff4d0, accent: MW.honey, hat: 'straw', hatC: MW.honey, hair: 0x3a2a1a, extras: ['goggles', 'belt'], beltC: MW.honey, prop: 'lantern', skin: 0xa86b45 },
    description: 'Beekeeper Honora talks to her bees every morning. She swears they answer.', lines: 'Bzz. That means good morning.|A hive is a little golden town.' }),
  NP({ id: 'npc_meadow_mole', label: 'Old Grubb', height: 1.2, idle: 'tap', voice: { pitch: 0.65, rate: 0.8 }, bark: 'Too bright up here. Far too bright.', tags: ['mole', 'burrow', 'digger', 'underground'],
    look: { shape: 'stout', body: 0x5a4a5a, legs: 0x3a2e3a, sleeves: 0x5a4a5a, accent: 0xff9ab8, hat: 'miner', hatC: MW.sun, hair: 0x5a4a5a, extras: ['goggles', 'nose_long', 'ears_round'], noseC: 0xff9ab8, prop: 'pickaxe', skin: 0x5a4a5a },
    description: 'Old Grubb dug half the tunnels under Wobble Meadows and remembers where every one of them goes. Mostly.', lines: 'Left at the big root, right at the other big root.|I do not do ladders. I do tunnels.' }),
];

// ------------------------------------------------------------------ Story conversations (branching; each offers its quest)
const Q = (quest, state) => ({ quest, state });
const offer = (q) => [{ do: 'rpgQuest', value: q }];
export const DIALOGUES = {
  tilly_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Look at it! A garden in the clouds, and you planted it. Wobble Meadows will be talking about this for a hundred harvests.', emote: 'love', if: Q('sky_garden', 'done'), else: 'b' },
    { id: 'a2', say: 'Come for supper whenever you like. Bun makes the pies.', goto: '$end' },
    { id: 'b', say: 'You found the Golden Seed! Plant it in the big seed mound by the brook and stand well back.', emote: 'surprised', if: Q('golden_seed', 'done'), else: 'c' },
    { id: 'b2', say: 'Will you plant it?', choices: [{ label: 'Let us grow a beanstalk', do: offer('sky_garden'), goto: 'b3' }, { label: 'How tall will it grow?', goto: 'tall' }] },
    { id: 'b3', say: 'Carry the seed to the mound, climb all the way up, and tell me what is up there!', emote: 'happy', goto: '$end' },
    { id: 'tall', say: 'Grandma said it touched the clouds. Grandma also said sheep can whistle, so who knows.', goto: 'b2' },
    { id: 'c', say: 'Someone has been nibbling my seed rows from underneath! There are molehills all over the farm.', emote: 'worried', if: Q('lost_seeds', 'none'), else: 'd' },
    { id: 'c2', say: 'Will you take a look?', choices: [{ label: 'I will follow the molehills', do: offer('lost_seeds'), goto: 'c3' }, { label: 'What is a burrow hole?', goto: 'hole' }, { label: 'Not right now', goto: '$end' }] },
    { id: 'c3', say: 'Crouch in a burrow hole and down you go. Come back up the same way.', goto: '$end' },
    { id: 'hole', say: 'Round holes with a ring of dirt. Crouch in one and you pop out of its partner somewhere else. The moles made them.', goto: 'c2' },
    { id: 'd', say: 'Everyone in the village needs a hand this week. Grubb, Oswin, Honora: help them and the trail leads somewhere wonderful.', goto: '$end' }] },
  grubb_talk: { start: 'a', nodes: [
    { id: 'a', say: 'The Golden Seed, up in the sunshine at last. Good. It was snoring.', if: Q('golden_seed', 'done'), else: 'b' },
    { id: 'a2', say: 'Off you go to Tilly. I will stay down here. Too bright.', goto: '$end' },
    { id: 'b', say: 'Honey on the hive, eh? Then you are ready. Pound through the cracked floor down here. The Golden Seed sleeps below.', if: Q('hive_honey', 'done'), else: 'c' },
    { id: 'b2', say: 'Will you dig it out?', choices: [{ label: 'I will fetch the seed', do: offer('golden_seed'), goto: '$end' }, { label: 'Why is it buried?', goto: 'why' }] },
    { id: 'why', say: 'My great-great-grandmole hid it from the Wobbleton crows. Then forgot. Classic mole.', goto: 'b2' },
    { id: 'c', say: 'Hm? Nibbling seeds? Not me. That was the Mudnoses. I sent them packing. Tell Tilly sorry anyway.', if: Q('lost_seeds', 'active'), else: 'd' },
    { id: 'c2', say: 'And take a look at the old shrine in my east tunnel. Something bouncy in there.', goto: '$end' },
    { id: 'd', say: 'Found the shrine yet? Boots that let you jump twice. My grandmole wore them to dances.', if: Q('cloud_boots', 'none'), else: 'e' },
    { id: 'd2', say: 'They are past the hedgehog. Want them?', choices: [{ label: 'Yes please', do: offer('cloud_boots'), goto: '$end' }, { label: 'Hedgehog?', goto: 'hog' }] },
    { id: 'hog', say: 'A Shellguard. All spikes in front. Go round it, or bonk its soft back.', goto: 'd2' },
    { id: 'e', say: 'Tunnels everywhere. Mind the roots.', goto: '$end' }] },
  oswin_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Sails turning, scarecrows quiet. That is the finest wind this mill has had all year.', emote: 'happy', if: Q('mill_wind', 'done'), else: 'b' },
    { id: 'a2', say: 'Honora is fretting about her hive. Pop by.', goto: '$end' },
    { id: 'b', say: 'Two scarecrow sentries up on the barn loft call the crows on my sails. Jump up there and flop them.', if: Q('cloud_boots', 'done'), else: 'c' },
    { id: 'b2', say: 'You will need a good jump.', choices: [{ label: 'I have double-jump boots', do: offer('mill_wind'), goto: 'b3' }, { label: 'Why scarecrows?', goto: 'why' }] },
    { id: 'b3', say: 'There is an old shrine up in the loft too. Something heavy in it.', goto: '$end' },
    { id: 'why', say: 'Someone wound them up backwards. They scare everything except crows.', goto: 'b2' },
    { id: 'c', say: 'The loft is too high for you yet, young one. Old Grubb has boots that would help.', goto: '$end' }] },
  honora_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Listen to that hum! The whole hive is singing for you.', emote: 'love', if: Q('hive_honey', 'done'), else: 'b' },
    { id: 'a2', say: 'Grubb said something about a seed. He always says something about a seed.', goto: '$end' },
    { id: 'b', say: 'My hive gate is shut and the orchard is behind it. Fill its two lamps with honey jars and it will open.', if: Q('mill_wind', 'done'), else: 'c' },
    { id: 'b2', say: 'One jar is by the barn, one is somewhere high. Will you?', choices: [{ label: 'Two jars, coming up', do: offer('hive_honey'), goto: '$end' }, { label: 'Do bees mind?', goto: 'mind' }] },
    { id: 'mind', say: 'Not if you hum. Hmmmm.', emote: 'music', goto: 'b2' },
    { id: 'c', say: 'Bzz. That means busy. Come back later, dear.', goto: '$end' }] },
  bun_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Fresh buns! Still warm! You look like a hero who skipped breakfast.', choices: [{ label: 'One bun, please', do: [{ do: 'heal' }], goto: 'eat' }, { label: 'Any gossip?', goto: 'gossip' }, { label: 'Bye, Bun', goto: '$end' }] },
    { id: 'eat', say: 'There. Hearts all full. Off you pop.', emote: 'happy', goto: '$end' },
    { id: 'gossip', say: 'Pip says there is a wall behind the barn that sounds hollow when you knock. Pip says a lot of things.', goto: 'a' }] },
  pip_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Did you know the Bloom Platforms open on the beat? Boom, open. Boom, closed.', choices: [{ label: 'What else do you know?', goto: 'more' }, { label: 'Thanks, Pip', goto: '$end' }] },
    { id: 'more', say: 'Water makes beans grow. Dandelions float you up if you stand still. And Old Grubb snores.', emote: 'happy', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + meadow loot
export const LOOT = {
  meadow_picnic: { label: 'Picnic basket', rolls: 2, guaranteed: [{ give: 'trail_mix', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [5, 12] }, { give: 'sticky_jam_jar', w: 25, n: [1, 2] }, { give: 'gear:@meadow', w: 15 }, { give: 'table:pantry', w: 20 }] },
  meadow_hive: { label: 'Honey cache', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@meadow', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [15, 30] }, { give: 'wear:@any', w: 20 }, { give: 'heart_tonic', w: 20 }, { give: 'gear:@meadow', w: 15 }, { give: 'table:potions', w: 15 }] },
};
export const CHAIN = [
  { id: 'lost_seeds', name: '1. Who Nibbled the Seeds?', giver: 'Farmer Tilly', summary: 'Follow the molehills: crouch in the burrow hole by the vegetable rows and ask Old Grubb.',
    offer: 'Someone has been nibbling my seed rows from underneath!', steps: [{ type: 'goto', where: 'burrows', radius: 6, hint: 'Crouch in the burrow hole by the seed rows' }, { type: 'talk', who: 'Old Grubb' }],
    rewards: { xp: 40, sparks: 10, items: [{ id: 'trail_mix', n: 2 }] } },
  { id: 'cloud_boots', name: '2. Boots for Dancing', giver: 'Old Grubb', requires: 'lost_seeds', summary: 'Get past the Shellguard in the east tunnel and take the Cloudstep Boots from the shrine.',
    offer: 'Boots that let you jump twice. Past the hedgehog.', steps: [{ type: 'goto', where: 'boot_shrine', radius: 3 }, { type: 'talk', who: 'Miller Oswin' }],
    rewards: { xp: 70, sparks: 15, table: 'meadow_picnic' } },
  { id: 'mill_wind', name: '3. Wind in the Sails', giver: 'Miller Oswin', requires: 'cloud_boots', summary: 'Double-jump up to the barn loft and flop the two Scarecrow Sentries.',
    offer: 'Two scarecrows on the loft. Flop them.', steps: [{ type: 'goto', where: 'barn_loft', radius: 5 }, { type: 'defeat', enemy: 'loft', n: 2 }, { type: 'talk', who: 'Beekeeper Honora' }],
    rewards: { xp: 100, sparks: 20, items: [{ id: 'sticky_jam_jar', n: 2 }] } },
  { id: 'hive_honey', name: '4. Honey for the Hive', giver: 'Beekeeper Honora', requires: 'mill_wind', summary: 'Bring two Honey Jars to the Beehive Gate and walk into the orchard behind it.',
    offer: 'Fill both lamps of my hive gate with honey.', steps: [{ type: 'goto', where: 'orchard', radius: 5, hint: 'Carry two Honey Jars into the Beehive Gate' }, { type: 'talk', who: 'Old Grubb' }],
    rewards: { xp: 120, sparks: 30, table: 'meadow_hive' } },
  { id: 'golden_seed', name: '5. The Sleeping Seed', giver: 'Old Grubb', requires: 'hive_honey', summary: 'Ground-pound through the cracked floor in the burrows and find the Golden Seed.',
    offer: 'Pound the cracked floor. The seed is below.', steps: [{ type: 'goto', where: 'deep_burrow', radius: 4 }, { type: 'talk', who: 'Farmer Tilly' }],
    rewards: { xp: 150, sparks: 40, table: 'meadow_picnic' } },
  { id: 'sky_garden', name: '6. The Sky Garden', giver: 'Farmer Tilly', requires: 'golden_seed', summary: 'Plant the Golden Seed in the great seed mound, climb the beanstalk and reach the Sky Garden.',
    offer: 'Plant it, climb it, tell me what is up there!', steps: [{ type: 'goto', where: 'sky_garden', radius: 6, hint: 'Carry the Golden Seed to the mound by the brook' }, { type: 'talk', who: 'Farmer Tilly' }],
    rewards: { xp: 300, sparks: 80, table: 'meadow_hive', skill: 1 } },
];
export const MEADOW_RPG = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT, quests: CHAIN };

// ------------------------------------------------------------------ legend cards (cards kit: appended to the meadow set)
export const LEGENDS = () => [
  defineLegendCard('meadow', { id: 'meadow_legend_wobbleton', name: 'King Wobbleton', cost: 9, power: 8, hp: 14, keyword: 'Wind Him Up', text: 'At the start of your turn, every enemy toy steps back one row.', art: 'meadow_boss_wobbleton', flavour: 'A clockwork king who winds the whole meadow to his own tempo.' }),
  defineLegendCard('meadow', { id: 'meadow_legend_bumblemum', name: 'Queen Bumblemum', cost: 6, power: 5, hp: 8, keyword: 'Swarm', text: 'When played, summons two 1/1 bumblebees.', art: 'meadow_boss_bumblemum', flavour: 'Every bee in the meadow calls her Mum. Even the wasps.' }),
  defineLegendCard('meadow', { id: 'meadow_legend_rootsnap', name: 'Old Rootsnap', cost: 7, power: 7, hp: 9, keyword: 'Tunnel', text: 'Cannot be targeted on the turn it is played.', art: 'meadow_boss_rootsnap', flavour: 'It moves under the lawn like a wave under a blanket.' }),
  defineLegendCard('meadow', { id: 'meadow_legend_strawgantua', name: 'Strawgantua', cost: 10, power: 10, hp: 12, keyword: 'Scare', text: 'Enemy toys with 3 power or less cannot attack it.', art: 'meadow_boss_strawgantua', flavour: 'The tallest scarecrow ever stuffed. The crows built a town in its hat.' }),
  defineLegendCard('meadow', { id: 'meadow_legend_tilly', name: 'Farmer Tilly', cost: 3, power: 2, hp: 6, keyword: 'Harvest', text: 'At the end of your turn, give another toy +1 health.', art: 'npc_meadow_farmer', flavour: 'Her carrots are extra wobbly this year.' }),
  defineLegendCard('meadow', { id: 'meadow_legend_first_beanstalk', name: 'The First Beanstalk', cost: 4, power: 0, hp: 10, keyword: 'Grow', text: 'Gains +1 power each turn, up to 6.', art: 'meadow_beanstalk_seed', flavour: 'Grandma said it touched the clouds.' }),
].filter(Boolean);
