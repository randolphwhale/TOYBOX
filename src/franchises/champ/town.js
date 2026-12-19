// champ Wave 4 townsfolk + RPG layer + cards. Six townsfolk of the Champions' Village (defineNPC) with branching Story conversations
// (level.ext.dialogues), the quest chain "The Unclaimed Cup" (level.ext.rpg; each quest requires the one before) plus side quests,
// champ loot tables (registered for every level by the index) and six Legendary cards (defineLegendCard).
// (champ already has 4 fish, 4 bugs and the 'club' furniture set in the home kit.)
import { defineNPC } from '../../systems/npc.js';
import { defineLegendCard } from '../../systems/kitdata.js';
import { C } from './models.js';

const NP = (o) => defineNPC({ franchise: 'champ', ...o, tags: ['champ', 'sports', 'townsfolk', ...(o.tags || [])] });
export const TOWNSFOLK = [
  NP({ id: 'npc_champ_marshal', label: 'Marshal Tibbet', height: 1.6, idle: 'tap', voice: { pitch: 0.9, rate: 1.05 }, bark: 'Competitors to the start line, please!', tags: ['official', 'leader', 'referee'],
    look: { shape: 'tall', body: C.navy, legs: C.black, sleeves: C.navy, accent: C.gold, hat: 'cap', hatC: C.navy, hair: 0x8a8a8a, extras: ['collar'], prop: 'clipboard', skin: 0xf0c8a0 },
    description: 'Marshal Tibbet has run the Champions\' Cup for thirty seasons and has never once let a cup go unclaimed. Until this year.', lines: 'Rules are rules.|No running on the podium.' }),
  NP({ id: 'npc_champ_juno', label: 'Juno Splitsecond', height: 1.55, idle: 'hop', voice: { pitch: 1.15, rate: 1.35 }, bark: 'Ready, set... I already went.', tags: ['sprinter', 'rival', 'athlete'],
    look: { shape: 'bean', body: C.track, legs: C.navy, sleeves: C.track, accent: C.chalk, hat: 'headband', hatC: C.chalk, hair: 0x2a1a1a, extras: [], prop: 'none', skin: 0x8d5a3a },
    description: 'Juno Splitsecond, the fastest sprinter in the village and the reigning Air Puck champion. She plays fair and talks fast.', lines: 'You blinked. I won.|Practice the bank shot. Off the side wall, into the open corner.' }),
  NP({ id: 'npc_champ_bench', label: 'Bench Crewe', height: 1.75, idle: 'sway', voice: { pitch: 0.7, rate: 0.85 }, bark: 'Leg day. Every day.', tags: ['coach', 'strongman', 'trainer'],
    look: { shape: 'stout', body: C.lime, legs: C.black, sleeves: C.skin, accent: C.black, hat: 'sweatband', hatC: C.track, hair: 0x3a2a1a, extras: ['beard'], prop: 'whistle', skin: 0xe8b48a },
    description: 'Bench Crewe coaches anyone who asks and several people who did not. He spots the Barbell Titan every morning.', lines: 'Lift with your legs!|A good keeper never blinks.' }),
  NP({ id: 'npc_champ_twins', label: 'Pom & Pip Tasselby', height: 1.2, idle: 'hop', voice: { pitch: 1.5, rate: 1.4 }, bark: 'Give us a C! Give us an H!', tags: ['cheerleader', 'twins', 'kids'],
    look: { shape: 'round', body: C.pink, legs: C.chalk, sleeves: C.pink, accent: C.yellow, hat: 'flower', hatC: C.yellow, hair: 0xffc61a, extras: ['scarf'], scarfC: C.yellow, prop: 'flag', skin: 0xffd9b3 },
    description: 'Pom and Pip Tasselby lead the village cheer squad and keep a list of everybody\'s Hype, in crayon.', lines: 'More Hype! MORE!|The crowd wave goes left to right. Ride the top of it!' }),
  NP({ id: 'npc_champ_lindqvist', label: 'Dr. Lindqvist', height: 1.65, idle: 'tap', voice: { pitch: 1.0, rate: 0.9 }, bark: 'Hydrate. Stretch. Repeat.', tags: ['doctor', 'physio', 'curling'],
    look: { shape: 'tall', body: C.chalk, legs: C.navy, sleeves: C.chalk, accent: C.teal, hat: 'none', hair: 0xe8d8a8, extras: ['goggles'], prop: 'book', skin: 0xf6d8c0 },
    description: 'Dr. Lindqvist, team physio and twice Ice Sheet curling champion. She reads the ice like a book.', lines: 'Draw to the button and let your sweepers carry it.|Curl right: the handle turns clockwise. Curl left: counter.' }),
  NP({ id: 'npc_champ_rollo', label: 'Rollo Vox', height: 1.5, idle: 'wave', voice: { pitch: 1.1, rate: 1.5 }, bark: 'AND THE CROWD GOES WILD!', tags: ['commentator', 'announcer', 'press'],
    look: { shape: 'box', body: C.purple, legs: C.black, sleeves: C.purple, accent: C.gold, hat: 'tophat', hatC: C.black, hatC2: C.gold, hair: 0x1a1a1a, extras: ['collar'], prop: 'mug', skin: 0xc68a62 },
    description: 'Rollo Vox, the voice of the Champions\' Cup, commentates on everything, including breakfast.', lines: 'What a save! What a SAVE!|He has never lost a rally. NEVER!' }),
].filter(Boolean);
export const NPC_DIALOGUE = { npc_champ_marshal: 'tibbet_talk', npc_champ_juno: 'juno_talk', npc_champ_bench: 'bench_talk', npc_champ_twins: 'twins_talk', npc_champ_lindqvist: 'lindqvist_talk', npc_champ_rollo: 'rollo_talk' };

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  tibbet_talk: { start: 'hi', nodes: [
    { id: 'hi', say: 'Ah, a competitor! You have heard? The Champions\' Cup has gone missing from its plinth.', emote: 'worried', if: Q('unclaimed_cup', 'done'), else: 'ask' },
    { id: 'done', say: 'The Cup is home and the season can start! Your name goes on the honours board.', emote: 'happy', do: [{ do: 'give', value: 'grand_tonic' }], goto: '$end' },
    { id: 'ask', say: 'Without the Cup there is no tournament. What would you like to know?', choices: [
      { label: 'Who took it?', goto: 'who' }, { label: 'How do I enter the league?', goto: 'league' }, { label: 'Just warming up', goto: 'bye' }] },
    { id: 'who', say: 'Nobody saw. But the Mascot was on night duty, and Rollo never stops talking. Ask them both.', goto: '$end' },
    { id: 'league', say: 'Walk up to the Bracket Board and press {action}. Three rounds: Air Puck, Spot Kick and Curling, one rival each.', goto: '$end' },
    { id: 'bye', say: 'Stretch first. Dr. Lindqvist insists.', goto: '$end' }] },
  juno_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Want to race? You will lose. Want a tip? You might not.', emote: 'happy', if: Q('heat_seven', 'done'), else: 'b' },
    { id: 'a2', say: 'You won Heat 7? On those legs? Fine. Respect.', emote: 'surprised', goto: '$end' },
    { id: 'b', say: 'What do you need?', choices: [
      { label: 'Air Puck tips', goto: 'puck' }, { label: 'Race me', goto: 'race' }, { label: 'Nice headband', goto: 'band' }] },
    { id: 'puck', say: 'Never park in front of your own goal: the crease line stops you. Bank it off the side wall while the keeper is lunging.', goto: '$end' },
    { id: 'race', say: 'Heat 7, the qualifier track. Beat the photo-finish sprinter to the tape and we will talk.', set: [{ flag: 'champ_juno_dare' }], goto: '$end' },
    { id: 'band', say: 'It keeps the sweat AND the losers out of my eyes.', emote: 'happy', goto: '$end' }] },
  bench_talk: { start: 'a', nodes: [
    { id: 'a', say: 'You look like you skip leg day.', emote: 'angry', if: Q('gel_run', 'done'), else: 'b' },
    { id: 'thanks', say: 'You bought me a gel! Here is a tip for free: the Barbell Titan lifts you before it slams. Jump off at the top.', emote: 'love', goto: '$end' },
    { id: 'b', say: 'What do you want to train?', choices: [
      { label: 'Goalkeeping', goto: 'keep' }, { label: 'Vaulting', goto: 'vault' }, { label: 'Nothing, thanks', goto: '$end' }] },
    { id: 'keep', say: 'In the keeper gloves, hold {action} to set your feet. Catch the shot, then let go to send it back.', goto: '$end' },
    { id: 'vault', say: 'The pole needs a run-up. Run, run, RUN, then {action}. No run-up, no vault.', goto: '$end' }] },
  twins_talk: { start: 'a', nodes: [
    { id: 'a', say: 'POM: Are you a champion? PIP: You don\'t LOOK like a champion.', emote: 'happy', choices: [
      { label: 'How do I get Hype?', goto: 'hype' }, { label: 'Seen anything odd?', goto: 'odd' }, { label: 'I am a champion', goto: 'brag' }] },
    { id: 'hype', say: 'POM: Stomps, tricks and wins fill your stars! PIP: Three stars and even the hecklers cheer for you.', goto: '$end' },
    { id: 'odd', say: 'PIP: The Mascot hid something shiny in the press box! POM: We were not supposed to say.', emote: 'surprised', set: [{ flag: 'champ_twins_secret' }], goto: '$end' },
    { id: 'brag', say: 'BOTH: Prove it! Prove it!', emote: 'happy', goto: '$end' }] },
  lindqvist_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Sit. Breathe. Now, what hurts?', choices: [
      { label: 'Curling, how?', goto: 'curl' }, { label: 'My pride', goto: 'pride' }, { label: 'Nothing!', goto: 'fine' }] },
    { id: 'curl', say: 'Aim with left and right, pick your curl with up and down, set the weight, then sweep with {jump} to carry a stone further and straighter.', goto: '$end' },
    { id: 'pride', say: 'Two laps of the Velodrome and an energy gel. Doctor\'s orders.', emote: 'happy', goto: '$end' },
    { id: 'fine', say: 'That is what they all say before the hamstring goes.', goto: '$end' }] },
  rollo_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Folks, we have a NEWCOMER at the microphone! Tell the people your name!', emote: 'happy', choices: [
      { label: 'About the Cup...', goto: 'cup' }, { label: 'Who is the best?', goto: 'best' }, { label: '*wave at the crowd*', goto: 'wave' }] },
    { id: 'cup', say: 'Off the record? The Mascot has never lost a rally, and he HATES giving things back. Return his serves and he will crack.', set: [{ flag: 'champ_rollo_tip' }], goto: '$end' },
    { id: 'best', say: 'Maestro Riposte, the fencing grandmaster. Nobody has touched him in ten years. His guard eats button-mashers.', goto: '$end' },
    { id: 'wave', say: 'AND THE CROWD GOES... mildly polite!', emote: 'happy', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + side quests + champ loot
export const LOOT = {
  champ_kitbag: { label: 'Kit bag', rolls: 2, guaranteed: [{ give: 'heart_tonic', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [5, 12] }, { give: 'second_wind', w: 25, n: [1, 1] }, { give: 'gear:@champ', w: 15 }, { give: 'table:pantry', w: 20 }] },
  champ_trophy_case: { label: 'Trophy case', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@champ', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [15, 30] }, { give: 'wear:@any', w: 20 }, { give: 'grand_tonic', w: 15 }, { give: 'lucky_clover_drop', w: 20, n: [1, 1] }, { give: 'table:potions', w: 15 }] },
  champ_lost_property: { label: 'Lost property', rolls: 2, entries: [{ give: 'sparks', w: 50, n: [3, 9] }, { give: 'dry_towel', w: 25, n: [1, 1] }, { give: 'table:potions', w: 25 }] },
};
export const CHAIN = [
  { id: 'unclaimed_cup', name: 'The Unclaimed Cup', giver: 'Marshal Tibbet', summary: 'The Champions\' Cup is gone from its plinth. Find out who took it.',
    offer: 'No Cup, no season. Rollo hears everything and the Tasselby twins see everything. Ask them, then come back.',
    steps: [{ type: 'talk', who: 'Rollo Vox' }, { type: 'talk', who: 'Pom & Pip Tasselby' }, { type: 'talk', who: 'Marshal Tibbet' }], rewards: { xp: 40, sparks: 10 } },
  { id: 'heat_seven', name: 'Qualifier', giver: 'Marshal Tibbet', requires: 'unclaimed_cup', summary: 'Earn a competitor\'s pass: reach the Press Box at the top of the stands.',
    offer: 'Only competitors may enter the Press Box. Juno will race you for a pass; then climb the stands to the box.',
    steps: [{ type: 'talk', who: 'Juno Splitsecond' }, { type: 'goto', where: 'press_box', radius: 6 }], rewards: { xp: 80, sparks: 20, table: 'champ_kitbag' } },
  { id: 'mascot_rally', name: 'Never Lost a Rally', giver: 'Marshal Tibbet', requires: 'heat_seven', summary: 'Beat the Unbeaten Mascot at its own game and take back the Cup\'s lid.',
    offer: 'The Mascot is in the practice court with the lid of the Cup. Return its serves until it cracks.',
    steps: [{ type: 'defeat', enemy: 'champ_heckler', n: 2 }, { type: 'defeat', enemy: 'champ_unbeaten_mascot', n: 1 }, { type: 'talk', who: 'Rollo Vox' }], rewards: { xp: 150, sparks: 40, table: 'champ_trophy_case' } },
  { id: 'rosettes', name: 'Three Rosettes', giver: 'Dr. Lindqvist', requires: 'mascot_rally', summary: 'The lid opens the Cup\'s case, but the case wants the rosettes of all three event grounds.',
    offer: 'Visit the Velodrome, the Diving Pool and the Sand Pit and stand on each winner\'s spot. The case was built by a sentimental carpenter.',
    steps: [{ type: 'goto', where: 'rosette_velodrome', radius: 4 }, { type: 'goto', where: 'rosette_pool', radius: 4 }, { type: 'goto', where: 'rosette_sand', radius: 4 }, { type: 'talk', who: 'Dr. Lindqvist' }], rewards: { xp: 120, sparks: 30 } },
  { id: 'grand_final', name: 'The Grand Final', giver: 'Marshal Tibbet', requires: 'rosettes', summary: 'Maestro Riposte holds the Cup until someone beats him on the piste.',
    offer: 'The Maestro says the Cup is his until someone touches him with a blade. Bait the lunge, strike the opening. Level 4 at least, mind.',
    steps: [{ type: 'defeat', enemy: 'champ_maestro_riposte', n: 1 }, { type: 'talk', who: 'Marshal Tibbet' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
  { id: 'cheer_squad', name: 'Make Some Noise', giver: 'Pom & Pip Tasselby', summary: 'The twins dare you to climb the Diving Tower and come back to them.',
    offer: 'Top of the Diving Tower, then back here! Bet you won\'t!', steps: [{ type: 'goto', where: 'diving_top', radius: 4 }, { type: 'talk', who: 'Pom & Pip Tasselby' }], rewards: { xp: 50, sparks: 15 } },
  { id: 'gel_run', name: 'Fuel for Bench', giver: 'Bench Crewe', summary: 'Bench wants ten coins for energy gels before his morning set.',
    offer: 'Gels cost coins and I left my wallet on the bench press. Bring me ten coins\' worth.', steps: [{ type: 'collect', item: 'coin', n: 10 }, { type: 'talk', who: 'Bench Crewe' }], rewards: { xp: 60, sparks: 20, table: 'champ_lost_property' } },
];
export const CHAMP_RPG = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT, quests: CHAIN };

// ------------------------------------------------------------------ legend cards (cards kit: appended to the champ set)
export const LEGENDS = [ // keyword lines restate the real card keywords (kw) they carry
  defineLegendCard('champ', { id: 'champ_legend_grand_champion', name: 'The Grand Champion', cost: 9, power: 7, hp: 12, keyword: 'Decathlon', text: 'Grows +1 Power at each of your Winds, and every hit on it is reduced by 1.', kw: { grow: 1, armour: 1 }, art: 'champ_grand_champion', flavour: 'Ten events. Ten golds. One very heavy neck.' }),
  defineLegendCard('champ', { id: 'champ_legend_riposte', name: 'Maestro Riposte', cost: 8, power: 6, hp: 10, keyword: 'Riposte', text: 'Enemy Toys in the neighbouring lanes must attack it, and it deals 2 to any Toy that attacks it.', kw: { guard: 1, prickly: 2 }, art: 'champ_maestro_riposte', flavour: 'Touche. Again. And again.' }),
  defineLegendCard('champ', { id: 'champ_legend_mascot', name: 'The Unbeaten Mascot', cost: 5, power: 4, hp: 6, keyword: 'Return Serve', text: 'The first enemy Trick that targets it hits one of the caster\'s own Toys, and the first damage it takes is ignored.', kw: { mirror: 1, bubble: 1 }, art: 'champ_unbeaten_mascot', flavour: 'It has never lost. It has never let anyone forget it.' }),
  defineLegendCard('champ', { id: 'champ_legend_juno', name: 'Juno Splitsecond', cost: 3, power: 4, hp: 2, keyword: 'False Start', text: 'Attacks the turn it arrives, then swaps slots with a neighbouring friendly Toy.', kw: { zippy: 1, juggle: 1 }, art: 'npc_champ_juno', flavour: 'You blinked.' }),
  defineLegendCard('champ', { id: 'champ_legend_crowd_wave', name: 'The Crowd Wave', cost: 4, power: 2, hp: 6, keyword: 'Mexican Wave', text: 'Friendly Toys in the neighbouring slots have +1 Power, and it gains +1 Power this turn for each other Toy you play.', kw: { cheer: 1, rally: 1 }, art: 'champ_crowd_wave', flavour: 'Stand up. Sit down. Repeat for ninety minutes.' }),
  defineLegendCard('champ', { id: 'champ_legend_cup', name: 'The Champions\' Cup', cost: 6, power: 2, hp: 9, keyword: 'Winner Takes All', text: 'While it is on your shelf, up to 2 unspent Batteries carry over; +2 Power while your Toybox has 8 Stuffing or less.', kw: { bank: 2, laststand: 1 }, art: 'champ_trophy', flavour: 'Engraved with every name but yours. So far.' }),
].filter(Boolean);
