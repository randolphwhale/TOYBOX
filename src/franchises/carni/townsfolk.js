// carni townsfolk (Wave 4): four more carnival folk (with mounts.js's Barnaby Brassbell and Tilly Sprocket that is six), a dialogue
// tree for each, and the RPG quest chain "The Show Must Wind On" (6 quests) for level.ext.rpg. The trees start quests through the
// RPG kit ({do:'rpgQuest'}) and read quest state ({quest, state}); talk steps complete when you speak to the named folk.
import { defineNPC } from '../../systems/npc.js';

const FR = 'carni';
export const latchford = defineNPC({
  id: 'carni_npc_latchford', franchise: FR, label: 'Mr. Latchford', idle: 'tap', voice: { pitch: 0.75, rate: 0.9 }, tier: 0, tags: ['key keeper', 'shopkeeper', 'winds', 'carnival'],
  look: { shape: 'tall', body: 0x1f5f6b, legs: 0x1b1b24, accent: 0xc9963a, hat: 'tophat', hatC: 0x8a6424, hair: 0xd0d0d0, prop: 'lantern', skin: 0xe8c4a0, extras: ['mustache', 'belt'], beltC: 0xc9963a },
  lines: 'Keys, oil, spare springs. Every wind in this fair is counted, and I do the counting.|A key wound three times goes SPROING. Mind which ride you spend it on.',
  bark: 'Wind wisely.', description: 'The Key Keeper: a precise old gentleman who sells keys and oil and decides how many winds each visitor gets.',
});
export const volanta = defineNPC({
  id: 'carni_npc_volanta', franchise: FR, label: 'Signora Volanta', idle: 'hop', voice: { pitch: 1.2, rate: 1.15 }, tier: 0, tags: ['acrobat', 'trapeze', 'trainer', 'carnival'],
  look: { shape: 'bean', body: 0x6a3a8a, legs: 0xffc23a, accent: 0xffc23a, hat: 'headband', hatC: 0xc8283c, hair: 0x2a1a10, prop: 'flag', skin: 0xd99a6c, extras: ['scarf'], scarfC: 0xffc23a },
  lines: 'Up, up, up! The trapeze waits for no one, cara.|Jump on the beat, and the air holds you a little longer. It is true!',
  bark: 'Allez-hop!', description: 'The trapeze star of the big top: trains young acrobats and runs the trapeze challenge high above the ring.',
});
export const pipQuaver = defineNPC({
  id: 'carni_npc_pip_quaver', franchise: FR, label: 'Pip Quaver', idle: 'sway', height: 1.2, voice: { pitch: 1.45, rate: 1.25 }, tier: 0, tags: ['musician', 'apprentice', 'rhythm', 'carnival'],
  look: { shape: 'round', h: 1.2, body: 0xc8283c, legs: 0xf4e6cc, accent: 0xffd23a, hat: 'cap', hatC: 0x1f5f6b, hair: 0xe0a040, prop: 'whistle', skin: 0xf2c49a, extras: ['goggles'] },
  lines: 'One-two-three, one-two-three! The whole fair is a waltz, if you listen.|The Maestro taught me everything. Well, everything except the bassoon.',
  bark: 'Keep the beat!', description: 'The Maestro\'s apprentice: a tiny, tireless drummer who teaches the beat and runs the rhythm challenges.',
});
export const gus = defineNPC({
  id: 'carni_npc_gus', franchise: FR, label: 'Gus the Night Watchman', idle: 'bob', voice: { pitch: 0.6, rate: 0.85 }, tier: 0, tags: ['watchman', 'lantern', 'lore', 'night', 'carnival'],
  look: { shape: 'stout', body: 0x1c3e4e, legs: 0x5e3a22, accent: 0xffd23a, hat: 'cap', hatC: 0x1b1b24, hair: 0x9a9a9a, prop: 'lantern', skin: 0xc8946a, extras: ['beard'] },
  lines: 'I lock up when the bulbs go out. Some nights the carousel keeps turning on its own.|Seen a lot of fortunes told in that booth. Never seen one come true. Until now.',
  bark: 'Lanterns up!', description: 'The carnival\'s night watchman: lights the lanterns at dusk and knows every ghost story on the midway.',
});
export const TOWNSFOLK = [latchford, volanta, pipQuaver, gus];

// ------------------------------------------------------------------ quest chain "The Show Must Wind On"
export const CHAIN = [
  { id: 'sw_roll_up', name: 'Roll Up, Roll Up', giver: 'Barnaby Brassbell', summary: 'The carnival has run down. Win 12 tickets on the midway games, then report to Barnaby.',
    offer: 'The whole fair has run down, friend! Win me twelve tickets on the midway, Whack-a-Cog, the High Striker, the ducks, and we will buy the first spare key.', busy: 'Twelve tickets! The booths are all along the midway.', thanks: 'Twelve tickets! The Key Keeper will be thrilled.',
    steps: [{ type: 'collect', item: 'coin', n: 12 }, { type: 'talk', who: 'Barnaby Brassbell' }], rewards: { xp: 60, sparks: 15 } },
  { id: 'sw_gear_train', name: 'The Gear Train', giver: 'Tilly Sprocket', requires: 'sw_roll_up', summary: 'Wind the gear train in the cog yard and ride the cogs up to the Ferris Wheel platform.',
    offer: 'The Ferris Wheel is jammed. Wind the first cog in the yard and the whole train turns: ride it up to the wheel platform for me?', busy: 'Wind the first cog: every cog that meshes with it turns too!', thanks: 'Listen to that wheel go! You are a natural tinker.',
    steps: [{ type: 'goto', where: 'wheel_platform', radius: 4 }, { type: 'talk', who: 'Tilly Sprocket' }], rewards: { xp: 80, sparks: 20, gear: '@carni' } },
  { id: 'sw_key_thieves', name: 'The Key Thieves', giver: 'Mr. Latchford', requires: 'sw_gear_train', summary: 'Two runaway Tin Drummers made off with spare keys. Stop them on the pier.',
    offer: 'Two of my Tin Drummers ran off with spare keys, down to the pier. Stop them, and mind their drumsticks.', busy: 'The pier, past the Ride Turnstile. Two drummers.', thanks: 'My keys! Every one accounted for.',
    steps: [{ type: 'defeat', enemy: 'key_thieves', n: 2 }, { type: 'talk', who: 'Mr. Latchford' }], rewards: { xp: 100, sparks: 25, table: 'sw_prize' } },
  { id: 'sw_set_tempo', name: 'Set the Tempo', giver: 'Pip Quaver', requires: 'sw_key_thieves', summary: 'Play the opening tune on the Calliope Organ by the bandstand.',
    offer: 'The fair needs its tempo back! The Calliope by the bandstand plays the opening tune: watch the pipes, then step on the pads in the same order.', busy: 'Watch the pipes light, then step the pads in that order!', thanks: 'THAT is the tune! One-two-three, one-two-three!',
    steps: [{ type: 'goto', where: 'calliope', radius: 4 }, { type: 'talk', who: 'Pip Quaver' }], rewards: { xp: 100, sparks: 25 } },
  { id: 'sw_trapeze', name: 'The Trapeze Challenge', giver: 'Signora Volanta', requires: 'sw_set_tempo', summary: 'Reach the high rigging over the big top (behind the Trapeze Curtain).',
    offer: 'You have rhythm now. Show me your nerve! Put on the acrobat suit and climb to the high rigging above the ring.', busy: 'The rigging, cara! Behind the Trapeze Curtain. Jump on the beat!', thanks: 'Bellissimo! A true star of the big top.',
    steps: [{ type: 'goto', where: 'high_rigging', radius: 4 }, { type: 'talk', who: 'Signora Volanta' }], rewards: { xp: 140, sparks: 30, gear: '@carni' } },
  { id: 'sw_fortune', name: 'The Show Must Wind On', giver: 'Gus the Night Watchman', requires: 'sw_trapeze', summary: 'Break Madame Auguri\'s fortune in her booth, so the big top curtain falls.',
    offer: 'It is that fortune machine, Madame Auguri. She dealt the whole fair a bad card. Go and break her fortune, and the show can wind on.', busy: 'Her booth is past the Funhouse Door. Watch her cards: they tell you what comes next.', thanks: 'The lanterns are all lit again. The show winds on!',
    steps: [{ type: 'defeat', enemy: 'carni_madame_auguri', n: 1 }, { type: 'talk', who: 'Gus the Night Watchman' }], rewards: { xp: 300, sparks: 80, gear: '@carni', skill: 1 } },
];
export const LOOT_TABLES = {
  sw_prize: { label: 'Prize crate', rolls: 1, entries: [{ give: 'sparks', w: 50, n: [3, 8] }, { give: 'gear:@carni', w: 25, n: [1, 1] }, { give: 'heart_tonic', w: 25, n: [1, 1] }] },
  sw_trunk: { label: 'Performer\'s trunk', rolls: 2, entries: [{ give: 'sparks', w: 50, n: [3, 8] }, { give: 'gear:@carni', w: 25, n: [1, 1] }, { give: 'wear:@hat', w: 10, n: [1, 1] }, { give: 'heart_tonic', w: 15, n: [1, 1] }] },
};
export const carniRpg = () => ({ enemyLevel: 'auto', spread: 1, xpRate: 1.3, lootRate: 1, loot: structuredClone(LOOT_TABLES), quests: structuredClone(CHAIN) });

// ------------------------------------------------------------------ dialogue trees (level.ext.dialogues)
const Q = (quest, state) => ({ quest, state });
function giver(q, prev, o) {
  const id = (s) => q.id + '_' + s;
  return [
    { id: id('done'), if: Q(q.id, 'done'), else: id('act'), say: q.thanks, emote: 'happy', goto: o.after || '$end' },
    { id: id('act'), if: Q(q.id, 'active'), else: id('new'), say: q.busy, emote: 'worried', goto: '$end' },
    { id: id('new'), if: prev ? Q(prev, 'done') : null, else: o.idle || 'idle', say: q.offer, choices: [{ label: 'Leave it to me!', do: [{ do: 'rpgQuest', value: q.id }], goto: id('yes') }, { label: 'Not just yet', goto: '$end' }] },
    { id: id('yes'), say: o.yes || 'Off you go, then!', emote: 'happy', goto: '$end' },
  ];
}
const by = Object.fromEntries(CHAIN.map((q) => [q.id, q]));
const lore = (id, say, more) => ({ id, say, choices: more.map(([label, goto]) => ({ label, goto })) });
export const DIALOGUES = {
  carni_barnaby: { start: 'sw_roll_up_done', nodes: [
    ...giver(by.sw_roll_up, null, { yes: 'Roll up, roll up! Tickets, tickets!' }),
    lore('idle', 'Roll up, roll up! What can old Barnaby do for you?', [['How do the rides work?', 'rides'], ['Who runs the games?', 'games'], ['Just looking!', '$end']]),
    { id: 'rides', say: 'Every ride has a brass key. Press {action} to wind it: once, twice, and the third time it goes double speed, then SPROING!', goto: '$end' },
    { id: 'games', say: 'Whack-a-Cog, the High Striker and the tin ducks. Every prize pays out in tickets. Win big!', goto: '$end' },
  ] },
  carni_tilly: { start: 'sw_gear_train_done', nodes: [
    ...giver(by.sw_gear_train, 'sw_roll_up', { yes: 'Big cog first. The rest follow!' }),
    lore('idle', 'Mind the springs! Need a tinker?', [['How do gears mesh?', 'gears'], ['What is a Mainspring Barrel?', 'barrel'], ['Bye, Tilly', '$end']]),
    { id: 'gears', say: 'Two cogs whose teeth touch turn together, the other way round. A small cog turns faster than a big one. Stand on them!', goto: '$end' },
    { id: 'barrel', say: 'A barrel that stores winds and powers a channel while it has any. Overwind it and it pops a pulse on its burst channel.', goto: '$end' },
  ] },
  carni_latchford: { start: 'sw_key_thieves_done', nodes: [
    ...giver(by.sw_key_thieves, 'sw_gear_train', { yes: 'Bring them to heel. Gently. They are expensive.' }),
    lore('idle', 'Keys, oil, spare springs. What will it be?', [['What is overwinding?', 'over'], ['What is the wristband for?', 'band'], ['Good evening', '$end']]),
    { id: 'over', say: 'Three winds runs a ride at double speed. When it runs down: SPROING. Useful, if you are standing in the right place.', goto: '$end' },
    { id: 'band', say: 'The All-Rides Wristband opens every Ride Turnstile on the pier. Someone left one in the prize crates, I believe.', goto: '$end' },
  ] },
  carni_pip: { start: 'sw_set_tempo_done', nodes: [
    ...giver(by.sw_set_tempo, 'sw_key_thieves', { yes: 'Watch, then play! Just like the Maestro.' }),
    lore('idle', 'One-two-three, one-two-three! Want to learn the beat?', [['Teach me the beat', 'beat'], ['What does the Tempo Lever do?', 'lever'], ['Later, Pip', '$end']]),
    { id: 'beat', say: 'Beat Blocks swap on the beat. The leaving ones flash first. Jump when they flash and you land on the new ones!', emote: 'music', goto: '$end' },
    { id: 'lever', say: 'Pull it and the WHOLE fair changes speed. Slow for learning, fast for showing off!', goto: '$end' },
  ] },
  carni_volanta: { start: 'sw_trapeze_done', nodes: [
    ...giver(by.sw_trapeze, 'sw_set_tempo', { yes: 'Allez-hop! Up you go!' }),
    lore('idle', 'Ah, a new face for the ring! What do you wish to know?', [['How do I jump higher?', 'jump'], ['What is a teeter board?', 'teeter'], ['Ciao!', '$end']]),
    { id: 'jump', say: 'In the acrobat suit, jump ON the beat: higher, and one more flip in the air. Bounce from foe to foe without landing and each bounce goes higher.', goto: '$end' },
    { id: 'teeter', say: 'The weight drops on the downbeat. Stand on the low end, and whoosh! To the rigging.', goto: '$end' },
  ] },
  carni_gus: { start: 'sw_fortune_done', nodes: [
    ...giver(by.sw_fortune, 'sw_trapeze', { idle: 'hello', yes: 'Take my lantern light with you. Watch her cards.' }),
    { id: 'hello', if: { first: true }, else: 'again', say: 'Evening. Lanterns are up. Stay out of the funhouse after dark, if you know what is good for you.', do: [{ do: 'rpgXp', value: 10 }], goto: 'again' },
    lore('again', 'Something on your mind?', [['A ghost story, please', 'ghost'], ['Any secrets?', 'secret'], ['Goodnight, Gus', '$end']]),
    { id: 'ghost', say: 'They say the old carousel horse still gallops at midnight, looking for its key. I have heard the hooves myself.', emote: 'worried', goto: '$end' },
    { id: 'secret', say: 'Those prize crates by the pier look solid. A good stomp says otherwise.', goto: '$end' },
  ] },
};
export const NPC_DIALOGUE = { carni_npc_barker: 'carni_barnaby', carni_npc_keysmith: 'carni_tilly', carni_npc_latchford: 'carni_latchford', carni_npc_pip_quaver: 'carni_pip', carni_npc_volanta: 'carni_volanta', carni_npc_gus: 'carni_gus' };
