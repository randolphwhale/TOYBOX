// realm Wave 4B townsfolk + RPG layer + cards. Six townsfolk of Emberhold (defineNPC) with branching Story conversations
// (level.ext.dialogues), the quest chain "The Ember Crown" (level.ext.rpg; each quest requires the one before; levelled enemies),
// two side quests, realm loot tables (registered for every level by the index) and six Legendary cards (defineLegendCard).
// Fish, bugs, the Emberhold Hall furniture set and the "Banners of Emberhold" music theme already ship in the home / music kits.
import { defineNPC } from '../../systems/npc.js';
import { defineLegendCard } from '../../systems/kitdata.js';
import { C } from './common.js';

const NP = (o) => defineNPC({ franchise: 'realm', ...o, tags: ['realm', 'castle', 'medieval', 'townsfolk', ...(o.tags || [])] });
export const TOWNSFOLK = [
  NP({ id: 'npc_realm_hale', label: 'Smith Hale', height: 1.7, idle: 'tap', voice: { pitch: 0.8, rate: 0.9 }, bark: 'Steel remembers every blow.', tags: ['smith', 'forge', 'craft'],
    look: { shape: 'stout', body: C.leather, legs: C.woodDark, sleeves: C.leather, accent: C.ember, hat: 'headband', hatC: C.red, hair: 0x3a2a1a, extras: ['beard', 'apron'], apron: 0x3a2a1a, prop: 'hammer', skin: 0xd8a07a },
    description: 'Smith Hale keeps the Emberhold forge burning and has never once made the same sword twice.', lines: 'Bring me a Forge Gem and I\'ll make that blade sing.|Mind the sparks.' }),
  NP({ id: 'npc_realm_quillon', label: 'Wizard Quillon', height: 1.75, idle: 'float', voice: { pitch: 0.7, rate: 0.8 }, bark: 'Magic is mostly patience. And a little fire.', tags: ['wizard', 'mage', 'tower'],
    look: { shape: 'tall', body: C.purple, legs: C.night, sleeves: C.purple, accent: C.gold, hat: 'wizard', hatC: C.purple, hatC2: C.gold, hair: 0xe8e8f0, extras: ['beard', 'cape'], capeC: C.night, prop: 'staff', skin: 0xf0c8a0 },
    description: 'Wizard Quillon lives at the top of the crooked tower and has lent his spare robe to exactly one hero.', lines: 'Iron bars are only bars if you believe in them.|Do not touch the grimoire. It bites.' }),
  NP({ id: 'npc_realm_bram', label: 'Squire Bram', height: 1.2, idle: 'bob', voice: { pitch: 1.35, rate: 1.25 }, bark: 'One day I\'ll have real armour!', tags: ['squire', 'kid', 'knight'],
    look: { shape: 'bean', body: C.steel, legs: C.leather, sleeves: C.red, accent: C.gold, hat: 'helmet', hatC: C.steel, hair: 0xd8873a, extras: ['scarf'], scarfC: C.red, prop: 'flag', skin: 0xffd9b3 },
    description: 'Squire Bram polishes every helmet in the barracks and practises jousting on a hay bale.', lines: 'I polished the Knight Suit. Twice!|The drawbridge troll can only reach you when the bridge is down.' }),
  NP({ id: 'npc_realm_innkeeper', label: 'Innkeeper Maud', height: 1.55, idle: 'sway', voice: { pitch: 1.0, rate: 1.05 }, bark: 'Hot stew and a warm bed, two crowns!', tags: ['inn', 'tavern', 'food'],
    look: { shape: 'round', body: C.green, legs: C.woodDark, sleeves: C.cream, accent: C.straw, hat: 'bandana', hatC: C.cream, hair: 0x8a3a2a, extras: ['apron'], apron: C.cream, prop: 'mug', skin: 0xf0c0a0 },
    description: 'Innkeeper Maud runs the Gilded Goose and hears every rumour in Emberhold before the town crier does.', lines: 'A knight came in last night white as a sheet. Said the dungeon chests have teeth.|Wipe your boots.' }),
  NP({ id: 'npc_realm_bard', label: 'Bard Lirra', height: 1.6, idle: 'sway', voice: { pitch: 1.2, rate: 1.1 }, bark: 'Shall I sing of your victory? First you need one.', tags: ['bard', 'music', 'song'],
    look: { shape: 'tall', body: C.red, legs: C.night, sleeves: C.gold, accent: C.purpleLight, hat: 'cap', hatC: C.purple, hair: 0x2a1a3a, extras: ['cape'], capeC: C.gold, prop: 'book', skin: 0xc68a62 },
    description: 'Bard Lirra writes a new ballad every time a hero survives Grimgate, and has written very few.', lines: 'The Hollow King was the old king\'s armour. Nobody wore it out.|Every sergeant shouts in four beats.' }),
  NP({ id: 'npc_realm_queen', label: 'Queen Isolde', height: 1.8, idle: 'tap', voice: { pitch: 0.95, rate: 0.85 }, bark: 'Emberhold stands while its people stand.', tags: ['queen', 'royal', 'leader'],
    look: { shape: 'tall', body: C.purple, legs: C.purple, sleeves: C.gold, accent: C.gold, hat: 'crown', hatC: C.gold, hair: 0x6a3a1a, extras: ['cape', 'collar'], capeC: C.red, prop: 'scroll', skin: 0xe8b48a },
    description: 'Queen Isolde rules Emberhold from a throne that has had no crown since the Ember Crown shattered.', lines: 'Five shards. Bring them home.|A crown is just a promise you wear.' }),
].filter(Boolean);
export const NPC_DIALOGUE = { npc_realm_hale: 'hale_talk', npc_realm_quillon: 'quillon_talk', npc_realm_bram: 'bram_talk', npc_realm_innkeeper: 'maud_talk', npc_realm_bard: 'lirra_talk', npc_realm_queen: 'isolde_talk' };

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  isolde_talk: { start: 'hi', nodes: [
    { id: 'hi', say: 'You are the hero Lirra sings about? Good. Emberhold has need of you.', if: Q('ember_crown', 'done'), else: 'ask' },
    { id: 'done', say: 'The Ember Crown burns again. Kneel... no, stand. Heroes should stand. Rise, Ser.', emote: 'happy', do: [{ do: 'give', value: 'realm_crown_purse' }], goto: '$end' },
    { id: 'ask', say: 'The Ember Crown shattered into five shards when the Hollow King woke. What would you know?', choices: [
      { label: 'Who is the Hollow King?', goto: 'king' }, { label: 'Where are the shards?', goto: 'shards' }, { label: 'I serve, Your Majesty', goto: 'serve' }] },
    { id: 'king', say: 'My grandfather\'s armour. Empty. It woke the night the crown cracked and walked down into the Sunken Dungeon.', emote: 'sad', goto: '$end' },
    { id: 'shards', say: 'Scattered: the forge, the wizard\'s tower, Grimgate and the dungeon. Hale and Quillon will help you.', goto: '$end' },
    { id: 'serve', say: 'Then take my writ. The guards will let you through any gate.', set: [{ flag: 'realm_writ' }], goto: '$end' }] },
  hale_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Hm. Soft hands. You\'ll want armour.', if: { item: 'realm_forge_gem', n: 1 }, else: 'b' },
    { id: 'gem', say: 'A Forge Gem! Give it here and I\'ll temper your blade.', choices: [{ label: 'Hand it over', goto: 'thanks', do: [{ do: 'give', value: 'sparks' }] }, { label: 'Keep it', goto: '$end' }] },
    { id: 'thanks', say: 'There. It\'ll cut through Fort Walls like butter. Well. Like cold butter.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'What do you need?', choices: [{ label: 'Armour?', goto: 'armour' }, { label: 'How do I break walls?', goto: 'walls' }, { label: 'Nice anvil', goto: 'anvil' }] },
    { id: 'armour', say: 'The Knight Suit stands in the armoury. Crouch behind the shield and nothing from the front gets through. Press {action} to charge.', goto: '$end' },
    { id: 'walls', say: 'Swords barely scratch stone. Hammers, bombs, a Shield Charge, a trebuchet stone: those bring a wall down.', goto: '$end' },
    { id: 'anvil', say: 'Forged it myself. On another anvil. Don\'t ask.', emote: 'surprised', goto: '$end' }] },
  quillon_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Ah, a visitor! Mind the grimoire, it is in a mood.', emote: 'happy', choices: [
      { label: 'Teach me magic', goto: 'teach' }, { label: 'What does the grimoire do?', goto: 'grim' }, { label: 'Can I borrow your robe?', goto: 'robe' }] },
    { id: 'teach', say: 'Fire melts frost, frost calms fire, storm finds metal. Rune Sentinels only feel the element their runes show.', goto: '$end' },
    { id: 'grim', say: 'It writes ice floes onto the moat, then burns them away. Close it for good and the floes freeze solid.', goto: '$end' },
    { id: 'robe', say: 'It is on the lectern in my tower. With it on, jump and press {action} to blink through iron bars.', set: [{ flag: 'realm_robe_hint' }], goto: '$end' }] },
  bram_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Are you a real knight? Can I hold your sword? Just for a second?', emote: 'happy', choices: [
      { label: 'Any tips, squire?', goto: 'tip' }, { label: 'What are you doing?', goto: 'doing' }, { label: 'Later, Bram', goto: 'later' }] },
    { id: 'tip', say: 'The drill sergeant shouts HALT and every clockwork thing freezes. Count his four beats and run on the halt!', set: [{ flag: 'bram_tip' }], goto: '$end' },
    { id: 'doing', say: 'Polishing. Always polishing. The Hex Swapper swapped me into the moat yesterday.', emote: 'sad', goto: '$end' },
    { id: 'later', say: 'Wait for me!', goto: '$end' }] },
  maud_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Welcome to the Gilded Goose! Stew, a bed, or gossip?', choices: [
      { label: 'Gossip', goto: 'gossip' }, { label: 'What about the dungeon?', goto: 'dungeon' }, { label: 'Stew, please', goto: 'stew' }] },
    { id: 'gossip', say: 'Ogre in the cellar sleeps like a baby until somebody stomps. Tiptoe past him, or wake him and run.', goto: '$end' },
    { id: 'dungeon', say: 'Little keys open little doors. The big gold key opens the boss door. And the chest with teeth? Use a lantern.', goto: '$end' },
    { id: 'stew', say: 'There you go, dear. Mind, it\'s hot.', emote: 'love', do: [{ do: 'give', value: 'sparks' }], goto: '$end' }] },
  lirra_talk: { start: 'a', nodes: [
    { id: 'a', say: 'A hero! Quick, tell me something heroic so I can rhyme it.', emote: 'happy', choices: [
      { label: 'I beat a troll', goto: 'troll' }, { label: 'Sing me something', goto: 'sing' }, { label: 'No time', goto: 'notime' }] },
    { id: 'troll', say: '"The troll on the drawbridge gave a mighty roar, then the bridge went up and he roared no more." Needs work.', goto: '$end' },
    { id: 'sing', say: '"Five shards of ember, scattered and lost; bring them to the throne, whatever the cost."', emote: 'love', set: [{ flag: 'lirra_song' }], goto: '$end' },
    { id: 'notime', say: 'No time is a terrible chorus.', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + side quests + realm loot
export const LOOT = {
  realm_chest: { label: 'Castle chest', rolls: 2, guaranteed: [{ give: 'realm_crown_coin', w: 1, n: [1, 2] }], entries: [{ give: 'sparks', w: 40, n: [5, 12] }, { give: 'realm_heart_potion', w: 20, n: [1, 1] }, { give: 'gear:@realm', w: 15 }, { give: 'table:pantry', w: 25 }] },
  realm_hoard: { label: 'Dragon hoard', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@realm', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [15, 30] }, { give: 'wear:@any', w: 20 }, { give: 'realm_grand_elixir', w: 15 }, { give: 'gear:@realm', w: 20 }, { give: 'table:potions', w: 15 }] },
  realm_armoury: { label: 'Armoury rack', rolls: 2, entries: [{ give: 'gear:@realm', w: 50 }, { give: 'realm_forge_gem', w: 30, n: [1, 1] }, { give: 'sparks', w: 20, n: [3, 9] }] },
};
export const CHAIN = [
  { id: 'ember_crown', name: 'The Ember Crown', giver: 'Queen Isolde', summary: 'The Ember Crown has shattered. Learn what happened from the town.',
    offer: 'The crown broke the night the Hollow King woke. Ask the smith and the wizard what they saw.',
    steps: [{ type: 'talk', who: 'Smith Hale' }, { type: 'talk', who: 'Wizard Quillon' }, { type: 'talk', who: 'Queen Isolde' }], rewards: { xp: 40, sparks: 10 } },
  { id: 'gate_and_gaol', name: 'Gate and Gaol', giver: 'Queen Isolde', requires: 'ember_crown', summary: 'Clear the gobbins out of the gatehouse and beat Gatewarden Brannoc.',
    offer: 'Brannoc held the gatehouse for my father. Now he answers to the Hollow King. Clear his gobbins, then face him.',
    steps: [{ type: 'defeat', enemy: 'gate_crew', n: 3 }, { type: 'defeat', enemy: 'realm_gatewarden_brannoc', n: 1 }, { type: 'talk', who: 'Queen Isolde' }], rewards: { xp: 120, sparks: 30, table: 'realm_chest' } },
  { id: 'tower_robe', name: 'The Wizard\'s Robe', giver: 'Wizard Quillon', requires: 'gate_and_gaol', summary: 'Climb the crooked tower and take the Mage Robe from the lectern.',
    offer: 'My spare robe is at the top of the tower. With it you can blink through the cell bars below the keep.',
    steps: [{ type: 'goto', where: 'tower_top', radius: 5 }, { type: 'talk', who: 'Wizard Quillon' }], rewards: { xp: 80, sparks: 20 } },
  { id: 'vault', name: 'The Hungry Vault', giver: 'Innkeeper Maud', requires: 'tower_robe', summary: 'Go into the cellars and beat the Vault Mimic.',
    offer: 'Something in the cellar vault is eating the treasure. And the treasure hunters. Bring a lantern.',
    steps: [{ type: 'goto', where: 'cellar', radius: 6 }, { type: 'defeat', enemy: 'realm_vault_mimic', n: 1 }], rewards: { xp: 150, sparks: 40, table: 'realm_hoard' } },
  { id: 'hollow_king', name: 'The Hollow King', giver: 'Queen Isolde', requires: 'vault', summary: 'Defeat the Hollow King in the throne room and bring the crown home.',
    offer: 'He waits on my grandfather\'s throne. Level 5 at least, hero, or he will not even notice you.',
    steps: [{ type: 'defeat', enemy: 'realm_hollow_king', n: 1 }, { type: 'talk', who: 'Queen Isolde' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
  { id: 'bram_joust', name: 'Squire\'s Dare', giver: 'Squire Bram', summary: 'Bram dares you to reach the top of the gatehouse and back.',
    offer: 'Top of the gatehouse and back before the bell! Bet you can\'t!', steps: [{ type: 'goto', where: 'gate_top', radius: 4 }, { type: 'talk', who: 'Squire Bram' }], rewards: { xp: 50, sparks: 15 } },
  { id: 'hale_gems', name: 'Gems for the Forge', giver: 'Smith Hale', summary: 'Hale wants two Forge Gems for a masterwork.',
    offer: 'Two Forge Gems, and I\'ll make the finest blade in Emberhold. They glow purple: you can\'t miss them.', steps: [{ type: 'collect', item: 'realm_forge_gem', n: 2 }, { type: 'bring', item: 'realm_forge_gem', n: 2, who: 'Smith Hale' }], rewards: { xp: 60, sparks: 20, table: 'realm_armoury' } },
];
export const REALM_RPG = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT, quests: CHAIN };

// ------------------------------------------------------------------ legend cards (cards kit: appended to the Emberhold set)
export const LEGENDS = [
  defineLegendCard('realm', { id: 'realm_legend_ser_cinder', name: 'Ser Cinder', cost: 6, power: 6, hp: 7, keyword: 'Lance Charge', text: 'When played, deals 3 to the enemy toy in front of it.', art: 'realm_ser_cinder', flavour: 'He has never lost a joust. He has lost several horses.' }),
  defineLegendCard('realm', { id: 'realm_legend_emberjaw', name: 'Wyrm Emberjaw', cost: 9, power: 9, hp: 12, keyword: 'Fire Lane', text: 'At the start of your turn, deals 1 to every enemy toy in one row.', art: 'realm_wyrm_emberjaw', flavour: 'The ember in the crown was once its egg.' }),
  defineLegendCard('realm', { id: 'realm_legend_brannoc', name: 'Gatewarden Brannoc', cost: 5, power: 4, hp: 9, keyword: 'Hold the Gate', text: 'Enemy toys must attack this first.', art: 'realm_gatewarden_brannoc', flavour: 'Forty years at the gate. Nobody passed. Nobody even tried.' }),
  defineLegendCard('realm', { id: 'realm_legend_vault_mimic', name: 'The Vault Mimic', cost: 4, power: 5, hp: 4, keyword: 'Shell Game', text: 'When played, shuffle it with two 0/1 decoy chests.', art: 'realm_vault_mimic', flavour: 'It is a chest. It is also hungry.' }),
  defineLegendCard('realm', { id: 'realm_legend_hollow_king', name: 'The Hollow King', cost: 10, power: 8, hp: 15, keyword: 'Empty Throne', text: 'Cannot be damaged while you control another toy.', art: 'realm_hollow_king', flavour: 'Nobody wore the armour out. Something wore it back in.' }),
  defineLegendCard('realm', { id: 'realm_legend_siege_tower', name: 'The Siege Tower', cost: 6, power: 3, hp: 10, keyword: 'Over the Wall', text: 'Your toys ignore Guard and Armour this turn.', art: 'realm_vh_siege_tower', flavour: 'Slow, ugly and always on time.' }),
].filter(Boolean);
