// gulch Wave 4 townsfolk + RPG layer + cards. Six townsfolk of Brasswater Gulch (defineNPC) with branching Story conversations
// (level.ext.dialogues), the six-quest chain "The Golden Spike" (level.ext.rpg; each quest requires the one before), gulch loot
// tables (registered for every level), levelled foes in the exploration showcase, and six Legendary cards (defineLegendCard).
import { defineNPC } from '../../systems/npc.js';
import { defineLootTable, defineLegendCard } from '../../systems/kitdata.js';
import { C } from './models.js';

const NP = (o) => defineNPC({ franchise: 'gulch', ...o, tags: ['gulch', 'western', 'townsfolk', ...(o.tags || [])] });
export const TOWNSFOLK = [
  NP({ id: 'npc_gulch_mayor', label: 'Mayor Hattie Brassbuckle', height: 1.6, idle: 'tap', voice: { pitch: 1.0, rate: 1.0 }, bark: 'Order! Order, I say!', tags: ['mayor', 'leader'],
    look: { shape: 'tall', body: 0x5a2a4a, legs: C.black, sleeves: 0x5a2a4a, accent: C.brass, hat: 'tophat', hatC: C.black, hatC2: C.brass, hair: 0xc8c0b8, extras: ['vest', 'goggles'], prop: 'scroll', skin: 0xe8b48a },
    description: 'Mayor Hattie Brassbuckle has promised the town a railway by the end of the month: she just needs the Golden Spike driven.', lines: 'This town runs on brass and nerve.|The railway WILL come.' }),
  NP({ id: 'npc_gulch_stationmaster', label: 'Stationmaster Ozias Pike', height: 1.75, idle: 'sway', voice: { pitch: 0.8, rate: 0.9 }, bark: 'The 4:15 is running late. Again.', tags: ['rail', 'station'],
    look: { shape: 'box', body: 0x2a3a5a, legs: C.black, sleeves: 0x2a3a5a, accent: C.brass, hat: 'cap', hatC: 0x2a3a5a, hatC2: C.brass, hair: 0x3a2a1e, extras: ['mustache', 'belt'], prop: 'flag', skin: 0xd8a070 },
    description: 'Stationmaster Ozias Pike knows every switch, signal and timetable on the Brasswater line.', lines: 'Mind the gap, mind the switch.|Signals red, trains stop. Simple.' }),
  NP({ id: 'npc_gulch_prospector', label: 'Old Nell Nuggetts', height: 1.4, idle: 'bob', voice: { pitch: 1.15, rate: 1.15 }, bark: 'Gold in them hills, I tell ya!', tags: ['miner', 'prospector'],
    look: { shape: 'stout', body: C.rust, legs: 0x4a3a2a, sleeves: C.rust, accent: C.brass, hat: 'miner', hatC: C.brass, hair: 0xe0e0e0, extras: ['pack', 'belt'], prop: 'wrench', skin: 0xc68a62 },
    description: 'Old Nell Nuggetts has dug every tunnel under the gulch and blown up most of them.', lines: 'Dynamite is just a fast shovel.|Ore is ore, gold is gold.' }),
  NP({ id: 'npc_gulch_inventor', label: 'Tinker Wren', height: 1.45, idle: 'tap', voice: { pitch: 1.25, rate: 1.2 }, bark: 'Hold this. No, the other end.', tags: ['inventor', 'steam'],
    look: { shape: 'round', body: C.cream, legs: 0x3a2a1e, sleeves: C.cream, accent: C.brass, hat: 'bandana', hatC: C.teal, hair: 0xb5482a, extras: ['apron', 'goggles'], apron: C.leather, prop: 'wrench', skin: 0xffd9b3 },
    description: 'Tinker Wren builds boilers that fit on your back. Most of them only explode a little.', lines: 'More pressure! Less exploding!|Steam is just water with ambition.' }),
  NP({ id: 'npc_gulch_saloon', label: 'Juniper Fizz', height: 1.55, idle: 'sway', voice: { pitch: 1.1, rate: 1.0 }, bark: 'Sarsaparilla? On the house for heroes.', tags: ['saloon', 'shop'],
    look: { shape: 'tall', body: C.red, legs: C.black, sleeves: C.cream, accent: C.gold, hat: 'none', hair: 0x2a1a1a, extras: ['apron', 'collar'], apron: C.cream, prop: 'mug', skin: 0x9a6a48 },
    description: 'Juniper Fizz runs the Rusty Spur saloon and hears every rumour in the gulch before it happens.', lines: 'Heard the Iron Baron is back.|Wipe your boots, partner.' }),
  NP({ id: 'npc_gulch_kid', label: 'Pip Rattlesby', height: 1.1, idle: 'bob', voice: { pitch: 1.45, rate: 1.3 }, bark: 'I\'m gonna be a deputy!', tags: ['kid', 'deputy'],
    look: { shape: 'round', body: C.sand, legs: 0x3a4a6a, sleeves: C.sand, accent: C.gold, hat: 'cowboy', hatC: C.leather, hair: 0xd8873a, extras: ['scarf'], scarfC: C.red, prop: 'flag', skin: 0xffd9b3 },
    description: 'Pip Rattlesby wears a tin star cut from a bean can and follows real heroes everywhere.', lines: 'Pew pew!|Can I hold your hat?' }),
].filter(Boolean);
export const NPC_DIALOGUE = { npc_gulch_mayor: 'mayor_talk', npc_gulch_stationmaster: 'pike_talk', npc_gulch_prospector: 'nell_talk', npc_gulch_inventor: 'wren_talk', npc_gulch_saloon: 'juniper_talk', npc_gulch_kid: 'pip_talk' };

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  mayor_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Ah, a capable-looking sort! Brasswater needs its railway, and the railway needs the Golden Spike.', if: Q('gs_spike_driver', 'done'), else: 'b' },
    { id: 'done', say: 'The spike is driven and the trains run on time! Brasswater owes you everything. Well. A lot.', emote: 'happy', do: [{ do: 'give', value: 'gulch_gold_bar' }], goto: '$end' },
    { id: 'b', say: 'What can the mayor do for you?', choices: [
      { label: 'Tell me about the railway', goto: 'rail' }, { label: 'Who is stopping it?', goto: 'who' }, { label: 'Just passing', goto: 'bye' }] },
    { id: 'rail', say: 'The line from the mines to the depot is nearly done. Stationmaster Pike has the plans. Talk to him first.', goto: '$end' },
    { id: 'who', say: 'Outlaws on the line, rockfalls in the mine, and that runaway engine they call the Overland Juggernaut.', emote: 'worried', goto: '$end' },
    { id: 'bye', say: 'Mind the cactus.', goto: '$end' }] },
  pike_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Platform two, no ticket, no ride. You got a Rail Pass?', if: { item: 'gulch_rail_pass', n: 1 }, else: 'b' },
    { id: 'pass', say: 'A Rail Pass! The railyard gate will rise for you now. Out past the water tank.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'Trains wait for no one. Questions?', choices: [
      { label: 'How do signals work?', goto: 'sig' }, { label: 'Where is the Rail Pass?', goto: 'where' }, { label: 'Goodbye', goto: '$end' }] },
    { id: 'sig', say: 'Red signal, trains stop. Green, they go. Throw a lever and the switches send them down another line. Simple as pie.', goto: '$end' },
    { id: 'where', say: 'I dropped mine on the bluff above the saloon. Climb the scaffolding, if your knees allow.', goto: '$end' }] },
  nell_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Rockfalls! Every tunnel I dug is blocked. You got a Blasting License?', emote: 'worried', choices: [
      { label: 'Where do I get one?', goto: 'lic' }, { label: 'What is down there?', goto: 'down' }, { label: 'Not today, Nell', goto: 'no' }] },
    { id: 'lic', say: 'Mining Office desk, at the bottom of the old shaft. Stomp through the rotten boards to get there. Then any rockfall is yours to blast.', goto: '$end' },
    { id: 'down', say: 'Ore, gold, a steam rig Wren lost, and a vault nobody remembers the key for.', emote: 'happy', goto: '$end' },
    { id: 'no', say: 'Suit yourself, greenhorn.', goto: '$end' }] },
  wren_talk: { start: 'a', nodes: [
    { id: 'a', say: 'My Steamjack Rig! I left it in the valve hall when the pipes burst. With it you could jump on steam!', if: { flag: 'ability:gulch_steamjack' }, else: 'b' },
    { id: 'have', say: 'You found it! Press action in the air for a steam burst. The valve gates in the mine will turn for you.', emote: 'love', goto: '$end' },
    { id: 'b', say: 'The valve hall is past the rockfall in the east tunnel.', choices: [{ label: 'I will find it', goto: 'ok' }, { label: 'Will it explode?', goto: 'boom' }] },
    { id: 'ok', say: 'Splendid! Bring it back in one piece. Or two. Two is fine.', emote: 'happy', goto: '$end' },
    { id: 'boom', say: 'Only a little!', emote: 'happy', goto: '$end' }] },
  juniper_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Welcome to the Rusty Spur. What will it be?', choices: [
      { label: 'Any rumours?', goto: 'rum' }, { label: 'A sarsaparilla, please', goto: 'drink', do: [{ do: 'heal' }] }, { label: 'Nothing, thanks', goto: '$end' }] },
    { id: 'rum', say: 'They say the old vault behind the bank holds the Golden Spike itself. And the key fell down a steam shaft years ago.', goto: '$end' },
    { id: 'drink', say: 'Fizzes all the way down. Hearts mended!', emote: 'happy', goto: '$end' }] },
  pip_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Are you a real deputy? Can I come? Can I?', emote: 'happy', choices: [{ label: 'Stay here and guard the town', goto: 'guard' }, { label: 'Got a tip for me?', goto: 'tip' }] },
    { id: 'guard', say: 'Yes, sir! Ma\'am! Deputy! I won\'t let a single tumbleweed past!', emote: 'happy', set: [{ flag: 'pip_guard' }], goto: '$end' },
    { id: 'tip', say: 'Behind the saloon there\'s a wobbly wall. I kicked it once and saw gold!', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + loot
export const LOOT = {
  gulch_strongbox: { label: 'Strongbox', rolls: 2, guaranteed: [{ give: 'miners_pasty', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [6, 14] }, { give: 'fuse_bomb', w: 20, n: [1, 2] }, { give: 'gear:@gulch', w: 15 }, { give: 'table:pantry', w: 25 }] },
  gulch_vault: { label: 'Bank vault', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@gulch', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [20, 40] }, { give: 'wear:@any', w: 20 }, { give: 'grand_tonic', w: 15 }, { give: 'gear:@gulch', w: 20 }, { give: 'table:potions', w: 15 }] },
};
for (const [name, table] of Object.entries(LOOT)) defineLootTable('gulch', name, table);
export const CHAIN = [
  { id: 'gs_all_aboard', name: 'All Aboard', giver: 'Mayor Hattie Brassbuckle', summary: 'The mayor wants her railway. Learn what is holding it up.',
    offer: 'Talk to Stationmaster Pike at the platform, then come back to me.', steps: [{ type: 'talk', who: 'Stationmaster Ozias Pike' }, { type: 'talk', who: 'Mayor Hattie Brassbuckle' }], rewards: { xp: 40, sparks: 10 } },
  { id: 'gs_clear_line', name: 'Clear the Line', giver: 'Mayor Hattie Brassbuckle', requires: 'gs_all_aboard', summary: 'Outlaws squat on the rails to the mine. Run them off and reach the mine mouth.',
    offer: 'Three outlaws sit on my railway like it is a porch. Shoo them, then scout the mine mouth.', steps: [{ type: 'defeat', enemy: 'line', n: 3 }, { type: 'goto', where: 'mine_mouth', radius: 6 }], rewards: { xp: 120, sparks: 30, table: 'gulch_strongbox' } },
  { id: 'gs_blasting_day', name: 'Blasting Day', giver: 'Mayor Hattie Brassbuckle', requires: 'gs_clear_line', summary: 'Get a Blasting License in the old shaft and tell Nell.',
    offer: 'Old Nell says every tunnel is blocked. Find the Mining Office desk in the old shaft.', steps: [{ type: 'goto', where: 'mining_office', radius: 5 }, { type: 'talk', who: 'Old Nell Nuggetts' }], rewards: { xp: 120, sparks: 30 } },
  { id: 'gs_pressure', name: 'Pressure Rising', giver: 'Mayor Hattie Brassbuckle', requires: 'gs_blasting_day', summary: 'Blast into the valve hall and bring Tinker Wren her Steamjack Rig.',
    offer: 'Wren lost a contraption in the valve hall. She says it can make you jump on steam. Odd woman. Useful woman.', steps: [{ type: 'goto', where: 'valve_hall', radius: 6 }, { type: 'talk', who: 'Tinker Wren' }], rewards: { xp: 150, sparks: 40 } },
  { id: 'gs_vault', name: 'The Forgotten Vault', giver: 'Mayor Hattie Brassbuckle', requires: 'gs_pressure', summary: 'Ride the steam up the shaft, find the Vault Key and open the old bank vault.',
    offer: 'Juniper swears the Golden Spike sits in the old vault. The key fell down a steam shaft. You can jump on steam now, yes?', steps: [{ type: 'goto', where: 'key_ledge', radius: 5 }, { type: 'goto', where: 'vault', radius: 5 }], rewards: { xp: 200, sparks: 60, table: 'gulch_vault' } },
  { id: 'gs_spike_driver', name: 'The Golden Spike', giver: 'Mayor Hattie Brassbuckle', requires: 'gs_vault', summary: 'The Overland Juggernaut guards the last stretch of line. Stop it and drive the spike.',
    offer: 'You have the spike! One problem: a runaway engine on legs. Make it crash, then drive that spike. Level 4 at least, mind.', steps: [{ type: 'defeat', enemy: 'gulch_overland_juggernaut', n: 1 }, { type: 'talk', who: 'Mayor Hattie Brassbuckle' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
];
export const GULCH_RPG = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT, quests: CHAIN };

// ------------------------------------------------------------------ legend cards (cards kit: appended to the Brasswater set)
export const LEGENDS = [
  defineLegendCard('gulch', { id: 'gulch_legend_iron_baron', name: 'The Iron Baron', cost: 8, power: 9, hp: 10, keyword: 'Full Steam', text: 'Charges the strongest enemy toy when played.', art: 'gulch_iron_baron', flavour: 'Owns the railroad. Wants the rest.' }),
  defineLegendCard('gulch', { id: 'gulch_legend_juggernaut', name: 'Overland Juggernaut', cost: 9, power: 10, hp: 12, keyword: 'Runaway', text: 'Cannot be stopped by walls; crashes for double damage.', art: 'gulch_overland_juggernaut', flavour: 'It walked off its rails and kept going.' }),
  defineLegendCard('gulch', { id: 'gulch_legend_inspector_gage', name: 'Ticket Inspector Gage', cost: 5, power: 5, hp: 6, keyword: 'On the Beat', text: 'Every other turn, punches a hole in an enemy toy.', art: 'gulch_inspector_gage', flavour: 'Tickets, please. Punch. Punch.' }),
  defineLegendCard('gulch', { id: 'gulch_legend_mayor', name: 'Mayor Brassbuckle', cost: 4, power: 3, hp: 7, keyword: 'Rally', text: 'Your other gulch toys get +1 power.', art: 'npc_gulch_mayor', flavour: 'Order! Order, I say!' }),
  defineLegendCard('gulch', { id: 'gulch_legend_golden_spike', name: 'The Golden Spike', cost: 3, power: 2, hp: 4, keyword: 'Last Spike', text: 'When defeated, give every friendly toy +2 health.', art: 'gulch_gold_bar', flavour: 'One spike to join the line.' }),
  defineLegendCard('gulch', { id: 'gulch_legend_freight_beetle', name: 'Freight Beetle', cost: 6, power: 4, hp: 11, keyword: 'Haul', text: 'Carries a friendly toy: it cannot be targeted while carried.', art: 'gulch_cw_freight_beetle', flavour: 'The slowest freight on the line, and the surest.' }),
].filter(Boolean);
