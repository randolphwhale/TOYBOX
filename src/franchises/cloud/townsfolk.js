// cloud townsfolk (Wave 4): four more academy folk (with mounts.js's Wingmaster Halloway and Quartermistress Pip that is six),
// a dialogue tree for each, and the RPG quest chain "Earning Your Wings" (6 quests, rank-based) for level.ext.rpg.
// The trees start quests through the RPG kit ({do:'rpgQuest'}) and read quest state ({quest, state}); talk / bring steps complete
// when you speak to the named folk (npc displayName = the label below).
import { defineNPC } from '../../systems/npc.js';

const FR = 'cloud';
export const isobar = defineNPC({
  id: 'cloud_npc_isobar', franchise: FR, label: 'Professor Isobar', idle: 'tap', voice: { pitch: 0.95, rate: 1.05 }, tier: 0, tags: ['teacher', 'scientist', 'academy', 'weather', 'cloud'],
  look: { shape: 'tall', body: 0x4f94d8, legs: 0x3a4658, accent: 0xf2c14e, hat: 'tophat', hatC: 0x3a4658, hair: 0xd0d0d0, prop: 'clipboard', skin: 0xe8c4a0, extras: ['goggles', 'mustache'] },
  lines: 'Pressure, humidity, a pinch of silver iodide! Weather is just cooking, cadet.|Seed a puff cloud and it turns heavy. Seed it again and it ices. Once more and it CHARGES.',
  bark: 'Mind the isobars!', description: 'The academy\'s excitable weather professor: teaches cloud seeding, pressure valves and the five cloud states.',
});
export const bosun = defineNPC({
  id: 'cloud_npc_bosun_jo', franchise: FR, label: 'Bosun Marlinspike Jo', idle: 'sway', voice: { pitch: 0.7, rate: 0.9 }, tier: 0, tags: ['sailor', 'bosun', 'convoy', 'cloud'],
  look: { shape: 'stout', body: 0x2a3a6a, legs: 0xf6f2e6, accent: 0xd8342c, hat: 'bandana', hatC: 0xd8342c, hair: 0x6e4a2c, prop: 'whistle', skin: 0xc8946a, extras: ['belt'], beltC: 0x9a6a40 },
  lines: 'Hands to the rigging! A convoy is only as fast as its slowest sloop.|Hop deck to deck when the sloops line up - wait for the pennants to match.',
  bark: 'Heave, cadets, heave!', description: 'Gruff and fair boatswain of the Cadet Frigate: runs the convoy escorts and teaches deck-hopping.',
});
export const wrenna = defineNPC({
  id: 'cloud_npc_wrenna', franchise: FR, label: 'Cadet Wrenna Updike', idle: 'hop', voice: { pitch: 1.35, rate: 1.2 }, tier: 0, tags: ['cadet', 'rival', 'racer', 'cloud'],
  look: { shape: 'round', body: 0xd8342c, legs: 0x2a3a6a, accent: 0xf2c14e, hat: 'cap', hatC: 0xd8342c, hair: 0xe0a040, prop: 'flag', skin: 0xf2c49a, extras: ['goggles'] },
  lines: 'Race you to the Skyway terminus! Loser polishes the propellers.|Junction rings fling you along whichever arm is lit. Switch them on the fly!',
  bark: 'Bet you can\'t keep up!', description: 'A cocky, kind-hearted fellow cadet and your racing rival on the Skyway network.',
});
export const stratus = defineNPC({
  id: 'cloud_npc_old_stratus', franchise: FR, label: 'Old Stratus', idle: 'float', voice: { pitch: 0.6, rate: 0.8 }, tier: 0, tags: ['elder', 'hermit', 'lore', 'cloud'],
  look: { shape: 'round', body: 0xdbe8f7, legs: 0xdbe8f7, accent: 0x8e9cb2, hat: 'hood', hatC: 0x8e9cb2, hair: 0xffffff, prop: 'lantern', skin: 0xe8dcd0, extras: ['beard'] },
  lines: 'I was a cloud once, little one. A long, flat, grey one.|The wind remembers every ship that sailed it.',
  bark: 'Hmm. Rain by evening.', description: 'A drowsy, ancient cloud-spirit who drifts about the islands telling weather lore and hinting at secrets.',
});
export const TOWNSFOLK = [isobar, bosun, wrenna, stratus];

// ------------------------------------------------------------------ quest chain "Earning Your Wings"
export const CHAIN = [
  { id: 'cw_cadet_wings', name: 'Wings of a Cadet', giver: 'Wingmaster Halloway', summary: 'Fly the glide slalom on the academy flight deck and land at the finish flag.',
    offer: 'Every cadet starts here: the glide slalom. Through the hoops, land on the finish flag, and report back!', busy: 'The slalom starts at the flight-deck ramp. Finish flag, cadet!', thanks: 'Cadet rank suits you.',
    steps: [{ type: 'goto', where: 'slalom_finish', radius: 4 }, { type: 'talk', who: 'Wingmaster Halloway' }], rewards: { xp: 60, sparks: 15 } },
  { id: 'cw_make_it_rain', name: 'Make It Rain', giver: 'Professor Isobar', requires: 'cw_cadet_wings', summary: 'Seed the cloud over the academy garden, then climb to the Observatory.',
    offer: 'The academy garden is parched! Fire the Cloud Seeder at the garden cloud, then come and see the view from the Observatory.', busy: 'Seed the garden cloud, then up to the Observatory!', thanks: 'Splendid precipitation!',
    steps: [{ type: 'useAt', where: 'academy_garden', verb: 'Seed the cloud' }, { type: 'goto', where: 'observatory', radius: 5 }, { type: 'talk', who: 'Professor Isobar' }], rewards: { xp: 80, sparks: 20, gear: '@cloud' } },
  { id: 'cw_salvage', name: 'Salvage Run', giver: 'Quartermistress Pip', requires: 'cw_make_it_rain', summary: 'Salvage three pieces of rivet-iron from the wreck in the undercloud.',
    offer: 'An old frigate went down in the undercloud. Its rivet-iron is the best there is - fetch me three pieces from the wreck crates?', busy: 'Three bits of rivet-iron, cadet. The wreck is below the cloud deck.', thanks: 'This iron will make a fine hull.',
    steps: [{ type: 'collect', item: 'iron_ore', n: 3 }, { type: 'bring', item: 'iron_ore', n: 3, who: 'Quartermistress Pip' }], rewards: { xp: 90, sparks: 25, table: 'cw_wreck' } },
  { id: 'cw_convoy', name: 'Convoy Escort', giver: 'Bosun Marlinspike Jo', requires: 'cw_salvage', summary: 'Repel the corsair boarding party on the convoy (defeat three boarders).',
    offer: 'Corsairs are boarding the supply convoy! Get out there and throw three of them overboard.', busy: 'The convoy! Boarders on deck!', thanks: 'Ensign, they\'ll be calling you.',
    steps: [{ type: 'defeat', enemy: 'boarders', n: 3 }, { type: 'talk', who: 'Bosun Marlinspike Jo' }], rewards: { xp: 120, sparks: 30, gear: '@cloud' } },
  { id: 'cw_skyway', name: 'The Skyway Race', giver: 'Cadet Wrenna Updike', requires: 'cw_convoy', summary: 'Race Wrenna through the Skyway junctions to the terminus.',
    offer: 'Race you through the Skyway! First to the terminus wins. Go go GO!', busy: 'The terminus is past the last junction ring!', thanks: 'Rematch. Tomorrow. Definitely.',
    steps: [{ type: 'goto', where: 'skyway_terminus', radius: 5 }, { type: 'talk', who: 'Cadet Wrenna Updike' }], rewards: { xp: 120, sparks: 30 } },
  { id: 'cw_final_exam', name: 'The Headmaster\'s Exam', giver: 'Wingmaster Halloway', requires: 'cw_skyway', summary: 'Pass Headmaster Nimbostratus\'s three trials in the Exam Court and graduate as Captain.',
    offer: 'The Headmaster will see you now, cadet. Three trials. Do us proud.', busy: 'The Exam Court is past the Examiner\'s Seal. Three trials!', thanks: 'Captain! I always knew it.',
    steps: [{ type: 'defeat', enemy: 'cloud_headmaster_nimbostratus', n: 1 }, { type: 'talk', who: 'Wingmaster Halloway' }], rewards: { xp: 300, sparks: 80, gear: '@cloud', skill: 1 } },
];
export const LOOT_TABLES = {
  cw_wreck: { label: 'Wreck crate', rolls: 1, guaranteed: [{ give: 'iron_ore', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 60, n: [2, 6] }, { give: 'gear:@cloud', w: 15, n: [1, 1] }, { give: 'heart_tonic', w: 25, n: [1, 1] }] },
  cw_locker: { label: 'Cadet locker', rolls: 2, entries: [{ give: 'sparks', w: 50, n: [3, 8] }, { give: 'gear:@cloud', w: 25, n: [1, 1] }, { give: 'wear:@hat', w: 10, n: [1, 1] }, { give: 'heart_tonic', w: 15, n: [1, 1] }] },
};
export const cloudRpg = () => ({ enemyLevel: 'auto', spread: 1, xpRate: 1.3, lootRate: 1, loot: structuredClone(LOOT_TABLES), quests: structuredClone(CHAIN) });

// ------------------------------------------------------------------ dialogue trees (level.ext.dialogues)
const Q = (quest, state) => ({ quest, state });
// one quest giver: done / active / offer (when the previous quest is done) / idle chat
function giver(q, prev, o) {
  const id = (s) => q.id + '_' + s;
  return [
    { id: id('done'), if: Q(q.id, 'done'), else: id('act'), say: q.thanks, emote: 'happy', goto: o.after || '$end' },
    { id: id('act'), if: Q(q.id, 'active'), else: id('new'), say: q.busy, emote: 'worried', goto: '$end' },
    { id: id('new'), if: prev ? Q(prev, 'done') : null, else: o.idle || 'idle', say: q.offer, choices: [{ label: 'I\'ll do it!', do: [{ do: 'rpgQuest', value: q.id }], goto: id('yes') }, { label: 'Not just yet', goto: '$end' }] },
    { id: id('yes'), say: o.yes || 'Off you go, then!', emote: 'happy', goto: '$end' },
  ];
}
const byId = Object.fromEntries(CHAIN.map((q) => [q.id, q]));
const lore = (id, say, more) => ({ id, say, choices: more.map(([label, goto]) => ({ label, goto })) });
export const DIALOGUES = {
  cloud_halloway: { start: 'cw_final_exam_done', nodes: [
    // later quest first: graduation, then the exam, then the first lesson
    ...giver(byId.cw_final_exam, 'cw_skyway', { idle: 'cw_cadet_wings_done', yes: 'Stand tall in there. And mind the crosswind trial.' }),
    ...giver(byId.cw_cadet_wings, null, { idle: 'idle', after: 'idle', yes: 'The ramp is at the end of the flight deck. Glide, cadet!' }),
    lore('idle', 'Eyes on the wind, cadet. What do you need?', [['How do wind lanes work?', 'lanes'], ['What comes next for me?', 'next'], ['Dismissed!', '$end']]),
    { id: 'lanes', say: 'Step in a lane and the wind carries you. Turn a Wind Vane and every lane on its channel bends. Junction rings fling you along their lit arm.', goto: '$end' },
    { id: 'next', say: 'Ask around the academy: the Professor, the Quartermistress, the Bosun and young Wrenna all have work for a keen cadet.', goto: '$end' },
  ] },
  cloud_isobar: { start: 'cw_make_it_rain_done', nodes: [
    ...giver(byId.cw_make_it_rain, 'cw_cadet_wings', { yes: 'Science awaits!' }),
    lore('idle', 'Ah, a cadet! Do you know the five cloud states?', [['Tell me', 'states'], ['What does the valve do?', 'valve'], ['Later, Professor', '$end']]),
    { id: 'states', say: 'Vapour, puff, heavy, ice and charged. Each Seeder shot moves a Weather Cloud one state along. Heavy clouds rain - and switch their channel on!', goto: '$end' },
    { id: 'valve', say: 'Turn a Pressure Valve and every Barometer Bobber in the sky rises with the gauge. One wheel, a whole island of platforms!', goto: '$end' },
  ] },
  cloud_pip: { start: 'cw_salvage_done', nodes: [
    ...giver(byId.cw_salvage, 'cw_make_it_rain', { yes: 'Mind the hail skippers down there!' }),
    lore('idle', 'Spares and repairs! Need anything?', [['What do you sell?', 'shop'], ['Bye, Pip', '$end']]),
    { id: 'shop', say: 'Storm Bottles, Pressure Cartridges, slightly singed Flare Pistols. Come back when the stall is open!', goto: '$end' },
  ] },
  cloud_jo: { start: 'cw_convoy_done', nodes: [
    ...giver(byId.cw_convoy, 'cw_salvage', { yes: 'Boarders! Repel boarders!' }),
    lore('idle', 'Hands to the rigging! You want something, cadet?', [['How do I hop between sloops?', 'hop'], ['Aye aye!', '$end']]),
    { id: 'hop', say: 'Watch the pennants. When two sloops fly side by side, jump. Glide if you have the cape. Never look down.', goto: '$end' },
  ] },
  cloud_wrenna: { start: 'cw_skyway_done', nodes: [
    ...giver(byId.cw_skyway, 'cw_convoy', { yes: 'Three, two, one - GO!' }),
    lore('idle', 'Oh, it\'s you. Bet you still can\'t beat my slalom time.', [['Want to race?', 'race'], ['Bye, Wrenna', '$end']]),
    { id: 'race', say: 'Not until you\'ve escorted a convoy. Bosun Jo only races with ensigns!', goto: '$end' },
  ] },
  cloud_stratus: { start: 'hello', nodes: [
    { id: 'hello', if: { first: true }, else: 'again', say: 'Hmm? Oh. A cadet. I was a cloud once, you know. A long, flat, grey one.', emote: 'music', do: [{ do: 'rpgXp', value: 10 }], goto: 'again' },
    lore('again', 'What would you know, little one?', [['A secret, please', 'secret'], ['Weather tomorrow?', 'weather'], ['Goodbye, Old Stratus', '$end']]),
    { id: 'secret', say: 'There is a cracked hull plate on the old wreck. A heavy landing opens it. Heavy... like a Stormcaller.', emote: 'wave', goto: '$end' },
    { id: 'weather', say: 'Rain by evening. Then hail. Then a headmaster. Hmm, hmm.', goto: '$end' },
  ] },
};
// dialogue name per npc type
export const NPC_DIALOGUE = { cloud_npc_wingmaster: 'cloud_halloway', cloud_npc_isobar: 'cloud_isobar', cloud_npc_quartermistress: 'cloud_pip', cloud_npc_bosun_jo: 'cloud_jo', cloud_npc_wrenna: 'cloud_wrenna', cloud_npc_old_stratus: 'cloud_stratus' };
