// dune Wave 4 TOWN: four more townsfolk (6 with Archivist Nefret and Caravaneer Hasim from mounts.js), their dialogue trees, the
// quest chain "The Day That Would Not End" and the dune loot tables. Used by the open-exploration showcase (level.ext.dialogues /
// level.ext.rpg); makers can copy the trees from there. Every NPC has one job in the chain and one thing they teach:
//   Lens-Grinder Oru      the Sun Wheel (how time moves shadows)               -> quest 1 "The Stuck Sun"
//   Well-Keeper Samira    sand bodies and the Sand Fins in the well            -> quest 2 "Sand in the Well"
//   Kit the Tomb-Mapper   light wells, Sun Seeds and the glyph wall in the tomb -> quest 3 "The Mapper's Lost Page"
//   Old Tamsin Dustwhistle the Sundial Sentinel and shadows as keys           -> quest 4 "Bring Back the Dusk"
import { defineNPC } from '../../systems/npc.js';

const FR = 'dune';
export const oru = defineNPC({
  id: 'dune_npc_lens_grinder', franchise: FR, label: 'Lens-Grinder Oru', idle: 'tap', voice: { pitch: 0.95, rate: 1.05 }, tier: 0, tags: ['craft', 'lens', 'sun', 'dune', 'quest'],
  look: { shape: 'stout', body: 0xc9a56a, legs: 0x6a4a2a, accent: 0xf2b632, hat: 'visor', hatC: 0x2a4fa8, hair: 0xf0e6cc, prop: 'wrench', skin: 0xb8743a, extras: ['belt', 'mustache'], beltC: 0x23202a },
  lines: 'The Sun Wheel turns the day. Turn it, and every shadow in town turns with it.|Shadow Plates switch in the shade, not the sun. Odd? Lovely.', bark: 'Mind the glare!',
  description: 'Squat lens-grinder with goggles and a wrench: knows the Sun Wheel. Quest giver for "The Stuck Sun"',
});
export const samira = defineNPC({
  id: 'dune_npc_well_keeper', franchise: FR, label: 'Well-Keeper Samira', idle: 'sway', voice: { pitch: 1.15, rate: 0.95 }, tier: 0, tags: ['water', 'well', 'dune', 'quest'],
  look: { shape: 'tall', body: 0x2fc6b8, legs: 0xf0e6cc, accent: 0xf2b632, hat: 'hood', hatC: 0xf0e6cc, hair: 0x23202a, prop: 'basket', skin: 0xd9a070, extras: ['scarf'], scarfC: 0x2a4fa8 },
  lines: 'The well gives water, and lately... sand.|Sand flows like water here. Floods, drains, rises at the turn of a wheel.', bark: 'Fresh water!',
  description: 'Tall well-keeper in turquoise: knows the Sand Bodies and the Sand Fins. Quest giver for "Sand in the Well"',
});
export const kit = defineNPC({
  id: 'dune_npc_tomb_mapper', franchise: FR, label: 'Kit the Tomb-Mapper', idle: 'hop', voice: { pitch: 1.35, rate: 1.2 }, tier: 0, tags: ['map', 'explorer', 'child', 'dune', 'quest'],
  look: { shape: 'round', body: 0xd6a85c, legs: 0x8a5a2e, accent: 0xc0443a, hat: 'cap', hatC: 0xc0443a, hair: 0x8a5a2e, prop: 'clipboard', skin: 0xffd0a6, extras: ['belt'] },
  lines: 'I have mapped every tomb in this town! Well. Most. Well. Two.|Light wells! Follow the light down and you never get lost.', bark: 'Map time!',
  description: 'Young tomb-mapper with a clipboard: knows light wells and Sun Seeds. Quest giver for "The Mapper\'s Lost Page"',
});
export const tamsin = defineNPC({
  id: 'dune_npc_dustwhistle', franchise: FR, label: 'Old Tamsin Dustwhistle', idle: 'wave', voice: { pitch: 0.7, rate: 0.8 }, tier: 0, tags: ['elder', 'sundial', 'dune', 'quest'],
  look: { shape: 'tall', body: 0xf0e6cc, legs: 0xb8743a, accent: 0xc0443a, hat: 'straw', hatC: 0xedcf8e, hair: 0xf4f4f4, prop: 'staff', skin: 0xa86a3a, extras: ['collar'] },
  lines: 'When I was a girl the shadows kept the time. Now the time keeps the shadows.|The old Sentinel only opens its eye when its shadow points home.', bark: 'Hm? Shade, please.',
  description: 'Old whistling elder with a straw hat and a staff: knows the Sundial Sentinel. Quest giver for "Bring Back the Dusk"',
});
export const TOWNSFOLK = [oru, samira, kit, tamsin];

// ------------------------------------------------------------------ dialogue trees (level.ext.dialogues)
const Q = (id, state) => ({ quest: id, state });
export const DIALOGUES = {
  dune_oru: { nodes: [
    { id: 'hi', say: 'Ah, a runner! Do you know what time it is? {wave}Noon.{/} It has been noon for three days.', emote: 'worried', if: Q('dune_q_wheel', 'none'), else: 'busy' },
    { id: 'why', say: 'The Sun Wheel on the square is stuck. Sand in the axle. No dusk, no dawn, no cool nights... and no shadows moving.', choices: [
      { label: 'I can fix a wheel.', goto: 'yes', do: [{ do: 'rpgQuest', value: 'dune_q_wheel' }] },
      { label: 'Why do shadows matter?', goto: 'teach' }, { label: 'Not now.', goto: '$end' }] },
    { id: 'teach', say: 'Half this town opens with shade! Stand a Shadow Plate in the dark and its door swings. Turn the Wheel and the dark moves.', goto: 'why' },
    { id: 'yes', say: 'Splendid! Oil the axle box behind the Wheel, then give the Wheel a turn yourself. Watch the shadows swing!', emote: 'happy', goto: '$end' },
    { id: 'busy', say: 'The axle box is right behind the Wheel. Oil it, turn it, come back!', if: Q('dune_q_wheel', 'active'), else: 'done' },
    { id: 'busy2', say: '{gold}Tip:{/} you can turn the Wheel with {action}, or hit it from afar.', goto: '$end' },
    { id: 'done', say: 'Listen to that! The town ticks again. Samira at the well looked troubled, though.', emote: 'happy', goto: '$end' },
  ] },
  dune_samira: { nodes: [
    { id: 'gate', say: 'Welcome to the well. Water for the thirsty, shade for the tired.', if: Q('dune_q_wheel', 'done'), else: 'early' },
    { id: 'hi', say: 'Now the sun moves again, I can see them: fins, cutting through the sand round the well. Sand Fins!', emote: 'surprised', if: Q('dune_q_well', 'none'), else: 'busy' },
    { id: 'ask', say: 'They surface where they bite, always on the same loop. Stomp them when they show their backs?', choices: [
      { label: 'Leave it to me.', goto: 'yes', do: [{ do: 'rpgQuest', value: 'dune_q_well' }] }, { label: 'How do I spot them?', goto: 'tip' }, { label: 'Later.', goto: '$end' }] },
    { id: 'tip', say: 'Watch the little dust puffs. They come up one beat after the puff. Every time. Fins are creatures of habit.', goto: 'ask' },
    { id: 'yes', say: 'Bless you. And mind the sand floor in the courtyard: it rises and falls with the hour.', emote: 'happy', goto: '$end' },
    { id: 'busy', say: 'Two fins still circle. Stomp them when they show their backs!', if: Q('dune_q_well', 'active'), else: 'done' },
    { id: 'busy2', say: 'Patience. Puff, then fin.', goto: '$end' },
    { id: 'done', say: 'Clear water again! Little Kit was asking for a brave runner. Something about a lost page.', emote: 'happy', goto: '$end' },
    { id: 'early', say: 'It is too hot to talk. Oru says the Sun Wheel is stuck... Help him first, then we will talk.', emote: 'sad', goto: '$end' },
  ] },
  dune_kit: { nodes: [
    { id: 'gate', say: 'Shh! I am mapping.', if: Q('dune_q_well', 'done'), else: 'early' },
    { id: 'hi', say: 'You! You beat the fins! You can go in the Tomb of the Lens! I dropped a page of my map in there...', emote: 'surprised', if: Q('dune_q_map', 'none'), else: 'busy' },
    { id: 'ask', say: 'The page is by the glyph wall at the bottom of the light well. Copy the glyphs for me?', choices: [
      { label: 'I will bring it back.', goto: 'yes', do: [{ do: 'rpgQuest', value: 'dune_q_map' }] }, { label: 'Is it dark down there?', goto: 'dark' }, { label: 'Not now, Kit.', goto: '$end' }] },
    { id: 'dark', say: 'Very! The Shade Djinn live in the dark and you cannot hit them there. Take a Sun Seed: you carry the light with you!', goto: 'ask' },
    { id: 'yes', say: 'Yes! I will draw you in the margin. Heroically!', emote: 'happy', goto: '$end' },
    { id: 'busy', say: 'Follow the light well down. The glyph wall is at the bottom!', if: Q('dune_q_map', 'active'), else: 'done' },
    { id: 'busy2', say: 'And remember: Sun Seeds!', goto: '$end' },
    { id: 'done', say: 'My map is whole again! Look, look: there is a door on it that nobody has opened. Old Tamsin knows about doors.', emote: 'happy', goto: '$end' },
    { id: 'early', say: 'Samira says the well is full of fins. I am NOT going near it.', emote: 'worried', goto: '$end' },
  ] },
  dune_tamsin: { nodes: [
    { id: 'gate', say: '*whistles* Hmm? Come back when the young ones have told you their troubles.', if: Q('dune_q_map', 'done'), else: '$end' },
    { id: 'hi', say: 'So Kit found the old door. The Sundial Sentinel guards it. It opens its eye only when its shadow points at its plate.', if: Q('dune_q_dusk', 'none'), else: 'busy' },
    { id: 'ask', say: 'Turn the sun until the shadow falls true, then strike the eye. Do it, and dusk comes back to the dunes for good.', choices: [
      { label: 'I will bring back the dusk.', goto: 'yes', do: [{ do: 'rpgQuest', value: 'dune_q_dusk' }] }, { label: 'Tell me about the old days.', goto: 'old' }, { label: 'Another time.', goto: '$end' }] },
    { id: 'old', say: 'We kept time by shadows. Noon is short, dusk is long, night is for stories. The Sentinel remembers it, even if we forgot.', goto: 'ask' },
    { id: 'yes', say: 'Good. Its plate moves each time you wound it: watch where the shadow must fall next.', emote: 'happy', goto: '$end' },
    { id: 'busy', say: 'The Sentinel waits beyond the Sun Wheel court. Shadow first, then the eye.', if: Q('dune_q_dusk', 'active'), else: 'done' },
    { id: 'busy2', say: '*whistles*', goto: '$end' },
    { id: 'done', say: 'Listen... the evening wind. Thank you, runner. Night is for stories again.', emote: 'love', goto: '$end' },
  ] },
};

// ------------------------------------------------------------------ RPG data (level.ext.rpg)
const E = (give, w, n = [1, 1]) => ({ give, w, n });
export const DUNE_LOOT = {
  dune_relics: { label: 'Sunscript relics', rolls: 2, pity: 3, entries: [E('sparks', 30, [6, 14]), E('cactus_juice', 16), E('owl_brew', 10), E('gear:dune_crescent_blade', 6), E('gear:dune_glyph_chakram', 6), E('gear:dune_sun_staff', 5), E('gear:dune_scarab_sling', 6), E('wear:@charm', 10), E('xp', 8, [15, 30])] },
  dune_tomb: { label: 'Tomb treasury', rolls: 3, pity: 2, guaranteed: [E('sparks', 1, [20, 40])], entries: [E('gear:dune_obsidian_maul', 8), E('gear:dune_mirror_shield', 8), E('gear:dune_dune_bow', 8), E('gear:dune_lapis_spear', 8), E('wear:@any', 18), E('table:potions', 20), E('grand_tonic', 8)] },
};
export const DUNE_QUESTS = [
  { id: 'dune_q_wheel', name: 'The Stuck Sun', giver: 'Lens-Grinder Oru', summary: 'The Sun Wheel is jammed at noon. Oil its axle box, then turn it yourself.', offer: 'Oil the axle box behind the Sun Wheel, then turn the Wheel.',
    thanks: 'The town ticks again!', steps: [{ type: 'useAt', where: 'axle_box', verb: 'Oil the axle' }, { type: 'goto', where: 'sun_wheel', radius: 4 }, { type: 'talk', who: 'Lens-Grinder Oru' }], rewards: { xp: 80, sparks: 20, table: 'dune_relics' } },
  { id: 'dune_q_well', name: 'Sand in the Well', giver: 'Well-Keeper Samira', requires: 'dune_q_wheel', summary: 'Sand Fins circle the town well. Stomp two when they surface.', offer: 'Stomp the Sand Fins round the well.',
    steps: [{ type: 'defeat', enemy: 'fins', n: 2 }, { type: 'talk', who: 'Well-Keeper Samira' }], rewards: { xp: 120, sparks: 30, items: [{ id: 'cactus_juice', n: 2 }] } },
  { id: 'dune_q_map', name: 'The Mapper\'s Lost Page', giver: 'Kit the Tomb-Mapper', requires: 'dune_q_well', summary: 'Go down the light well into the Tomb of the Lens and copy the glyph wall.', offer: 'Copy the glyph wall at the bottom of the light well.',
    steps: [{ type: 'goto', where: 'tomb_mouth', radius: 4 }, { type: 'useAt', where: 'glyph_wall', verb: 'Copy the glyphs' }, { type: 'talk', who: 'Kit the Tomb-Mapper' }], rewards: { xp: 160, sparks: 40, table: 'dune_tomb' } },
  { id: 'dune_q_dusk', name: 'Bring Back the Dusk', giver: 'Old Tamsin Dustwhistle', requires: 'dune_q_map', summary: 'Wake the Sundial Sentinel with its own shadow and defeat it.', offer: 'Shadow first, then the eye.',
    steps: [{ type: 'defeat', enemy: 'sentinel', n: 1 }, { type: 'talk', who: 'Old Tamsin Dustwhistle' }], rewards: { xp: 300, sparks: 80, table: 'dune_tomb', skill: 1 } },
];
