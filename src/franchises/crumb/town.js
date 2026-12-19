// crumb Wave 4 townsfolk, dialogue trees and the quest chain "The Birthday Nobody Baked" (docs/V3_WAVE4.md, RPG dimension).
//   Three new townsfolk (defineNPC) join Nana Nibbles, Sir Sprinkleton and Pip Pepperpot:
//     Madame Brulee   a custard-pot pastry chef with a caramel crust bonnet: proud, dramatic, secretly kind
//     Osgood Strainer a colander librarian who keeps the Pantry recipe archive: everything he hears drips through
//     Little Morsel   a crumb-sized kid who wants a birthday cake nobody remembered to bake
//   DIALOGUES: a branching tree for each of the six (level.ext.dialogues), with quest-state conditions so each townsperson
//     says something different before, during and after the chain.
//   rpgData(): ext.rpg for the Great Pantry: four chained quests, two loot tables and enemy levelling (enemies carry $lvl /
//     $rank / $group; rpg_level_zone parts set the band).
import { defineNPC } from '../../systems/npc.js';
import { C } from './models.js';

const FR = 'crumb';
export const madameBrulee = defineNPC({ id: 'crumb_madame_brulee', franchise: FR, label: 'Madame Brulee', idle: 'sway', voice: { pitch: 1.1, rate: 0.95 }, height: 1.4,
  look: { fr: 'crumb', shape: 'stout', body: C.cream, legs: C.toastDark, accent: C.butterDark, skin: 0xffe9b8, hat: 'chef', extras: ['apron', 'mustache'], apron: C.butter, hair: C.toastDark, prop: 'tray' },
  lines: 'Ah! A guest in my pantry. Mind the crust, it took me all morning.|{Who are you?>>Madame Brulee, first custard of the Crumb Kingdom. Crack my top and you will regret it.} {Goodbye}',
  bark: 'Crisp on top, soft at heart!', tags: ['chef', 'custard', 'quest'], description: 'Madame Brulee: a dramatic custard-pot pastry chef. Starts the Birthday quest chain in the Great Pantry.' });
export const osgoodStrainer = defineNPC({ id: 'crumb_osgood_strainer', franchise: FR, label: 'Osgood Strainer', idle: 'tap', voice: { pitch: 0.8, rate: 0.85 }, height: 1.6,
  look: { fr: 'crumb', shape: 'tall', h: 1.2, body: C.steel, legs: C.steelDark, accent: C.china, skin: C.porcelain, hat: 'cap', hatC: C.steelDark, extras: ['vest', 'goggles'], vestC: C.china, hair: C.steelDark, prop: 'book' },
  lines: 'Shh. This is the recipe archive.|Every recipe ever written passes through me. Most of it... drips out again.|{Any recipes for me?>>Try the Lid Hatch. Only the Golden Whisk opens it.} {I will be quiet}',
  bark: 'Shh!', tags: ['librarian', 'colander', 'recipes'], description: 'Osgood Strainer: a colander librarian who guards the Pantry recipe archive.' });
export const littleMorsel = defineNPC({ id: 'crumb_little_morsel', franchise: FR, label: 'Little Morsel', idle: 'hop', voice: { pitch: 1.8, rate: 1.35 }, height: 0.8,
  look: { fr: 'crumb', shape: 'round', h: 0.8, body: C.cookie, legs: C.cookieDark, accent: C.sprinkle1, skin: C.cookie, hat: 'beanie', hatC: C.sprinkle2, extras: ['scarf'], scarfC: C.sprinkle3, hair: C.choc, prop: 'flag' },
  lines: 'It is my birthday! ...I think everybody forgot.|{Happy birthday!>>Thank you! Will there be cake? Please say there will be cake.} {Bye}',
  bark: 'Is it cake time?', tags: ['kid', 'crumb', 'birthday', 'escort'], description: 'Little Morsel: a crumb-sized kid whose birthday everybody forgot. Follows you once the last chain quest starts.' });
export const TOWNSFOLK = [madameBrulee, osgoodStrainer, littleMorsel];

// ---------------------------------------------------------------- quest chain
export const Q = { flour: 'crumb_missing_ingredients', recipe: 'crumb_recipe_under_lid', oven: 'crumb_light_old_oven', party: 'crumb_birthday_nobody_baked' };
const st = (quest, state) => ({ quest, state });

// ---------------------------------------------------------------- dialogue trees (level.ext.dialogues)
export const DIALOGUES = {
  crumb_brulee: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.flour, 'none'), else: 'busy', say: 'You! Yes, you, with the sensible shoes. Do you know what day it is?', emote: 'surprised', choices: [
      { label: 'Tuesday?', goto: 'tues' }, { label: 'Somebody\'s birthday?', goto: 'bday' }, { label: 'Not now', goto: 'bye' }] },
    { id: 'tues', say: 'TUESDAY? It is Little Morsel\'s birthday, and there is no cake! Not a crumb!', emote: 'angry', goto: 'ask' },
    { id: 'bday', say: 'Precisely! Little Morsel\'s. And the whole kingdom forgot. Including, I confess, me.', emote: 'sad', goto: 'ask' },
    { id: 'ask', say: 'I need flour from the bin on the top shelf, but the weevil clocks have taken over the shelves. Will you clear them?', choices: [
      { label: 'Leave it to me', do: [{ do: 'quest', value: Q.flour }], goto: 'yes' }, { label: 'Weevil clocks?', goto: 'weevil' }] },
    { id: 'weevil', say: 'Wind-up weevils. They march on a beat, tick-tock, so learn the beat and they are easy.', goto: 'ask' },
    { id: 'yes', say: 'Magnifique! The flour bin is up the cereal box tower. Bring back good news.', emote: 'happy', end: true },
    { id: 'busy', if: st(Q.flour, 'active'), else: 'after', say: 'The weevils, darling, the weevils! The flour bin is on the top shelf.', end: true },
    { id: 'after', if: st(Q.party, 'done'), else: 'mid', say: 'The cake was a triumph. A TRIUMPH. I may cry into my caramel.', emote: 'love', end: true },
    { id: 'mid', say: 'Flour: done. Now we need the recipe. Osgood keeps it, somewhere under a lid. Do ask him.', end: true },
    { id: 'bye', say: 'Hmph. Then step aside, I am thinking.', end: true },
  ] },
  crumb_osgood: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.flour, 'done'), else: 'shh', say: 'Brulee sent you? About the birthday recipe? Mm. Most irregular.', choices: [
      { label: 'Where is it?', goto: 'where', if: st(Q.recipe, 'none') }, { label: 'I read the recipe', goto: 'read', if: st(Q.recipe, 'active') }, { label: 'Never mind', goto: 'shh' }] },
    { id: 'where', say: 'Under the Saucepan Lid Hatch. Only the Golden Whisk lifts it, and that is behind the Jelly Grate. Squeeze through, if you can wobble.', goto: 'give' },
    { id: 'give', say: 'Read it at the recipe stand down there and come back. Quietly.', do: [{ do: 'quest', value: Q.recipe }], end: true },
    { id: 'read', say: 'Ah. "Bake at full heat in the Old Oven." The Old Oven has not been lit in years. Little Morsel might know more; small folk notice things.', end: true },
    { id: 'shh', say: 'Shh. This is a library. The recipes drip through me as it is.', end: true },
  ] },
  crumb_morsel: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.recipe, 'done'), else: 'sad', say: 'You found the recipe? For MY cake?', emote: 'surprised', choices: [
      { label: 'We need the Old Oven lit', goto: 'oven', if: st(Q.oven, 'none') }, { label: 'The oven is lit!', goto: 'lit', if: st(Q.oven, 'active') }, { label: 'Party time', goto: 'party', if: st(Q.oven, 'done') }] },
    { id: 'oven', say: 'The Old Oven! The Oven Mitt hangs on the spice rack cliff. With it you can open the hot door. Something big lives inside though...', emote: 'worried', do: [{ do: 'quest', value: Q.oven }], end: true },
    { id: 'lit', say: 'I can smell it from here! Go tell me when the big thing in there is gone.', emote: 'happy', end: true },
    { id: 'party', if: st(Q.party, 'none'), else: 'after', say: 'Walk me to the party table? I am small and the shelves are big.', choices: [
      { label: 'Hop on behind me', do: [{ do: 'quest', value: Q.party }], goto: 'go' }, { label: 'In a minute', goto: 'wait' }] },
    { id: 'go', say: 'Yay! Do not go too fast. Crumbs fall off me.', emote: 'happy', end: true },
    { id: 'wait', say: 'Okay. I will practise my candle-blowing.', end: true },
    { id: 'after', say: 'Best. Birthday. EVER.', emote: 'love', end: true },
    { id: 'sad', say: 'It is my birthday today. Nobody remembered. That is okay. Probably.', emote: 'sad', end: true },
  ] },
  crumb_nana: { start: 'hi', nodes: [
    { id: 'hi', say: 'Hello again, dearie. Have you met everybody in the Pantry?', choices: [
      { label: 'Tell me about heat', goto: 'heat' }, { label: 'The birthday party?', goto: 'party', if: st(Q.party, 'active') }, { label: 'Just passing', goto: 'bye' }] },
    { id: 'heat', say: 'Candles and hobs warm things: chocolate melts, dough rises, batter bakes. Mint chills them again. Cook the level, dearie!', goto: 'hi' },
    { id: 'party', say: 'Bring Little Morsel to the party table, I have the candles ready. Oh, I do love a surprise.', emote: 'happy', end: true },
    { id: 'bye', say: 'Mind the hobs!', end: true },
  ] },
  crumb_sprinkleton: { start: 'hi', nodes: [
    { id: 'hi', say: 'Halt! Sir Sprinkleton of the Gumdrop Guard. State your business in the Great Pantry.', choices: [
      { label: 'Exploring', goto: 'explore' }, { label: 'Fighting weevils', goto: 'weevil' }, { label: 'Any secrets?', goto: 'secret' }] },
    { id: 'explore', say: 'Then heed: hot sauce burns through caramel glass, and jelly squeezes where knights cannot.', goto: 'hi' },
    { id: 'weevil', say: 'Excellent! Strike on the off-beat, when their springs are coiled.', emote: 'happy', end: true },
    { id: 'secret', say: 'A knight never tells... but shortbread walls crack if you pound them from above.', emote: 'wave', end: true },
  ] },
  crumb_pip: { start: 'hi', nodes: [
    { id: 'hi', say: 'Ah... ah... CHOO! Sorry. Shopping?', choices: [{ label: 'Show me your wares', do: [{ do: 'shop' }], goto: 'shop' }, { label: 'Bless you', goto: 'bless' }] },
    { id: 'shop', say: 'Tonics, tarts and pies. All lightly peppered.', end: true },
    { id: 'bless', say: 'Thank you! Nobody ever says that. Here, a little something.', do: [{ do: 'give', value: 'coin', n: 3 }], end: true },
  ] },
};

// ---------------------------------------------------------------- ext.rpg for the Great Pantry
export function rpgData() {
  return {
    enemyLevel: 'auto', spread: 1, xpRate: 1.3, lootRate: 1,
    loot: {
      crumb_pantry: { label: 'Pantry tin', rolls: 2, entries: [{ give: 'sparks', w: 50, n: [3, 8] }, { give: 'berry_tart', w: 30, n: [1, 1] }, { give: 'fish_pie', w: 20, n: [1, 1] }] },
      crumb_oven: { label: 'Oven hoard', rolls: 3, guaranteed: [{ give: 'berry_tart', w: 1, n: [2, 2] }], entries: [{ give: 'sparks', w: 60, n: [10, 20] }, { give: 'fish_pie', w: 40, n: [1, 2] }] },
    },
    quests: [
      { id: Q.flour, name: 'Missing Ingredients', giver: 'Madame Brulee', summary: 'Clear the wind-up weevils from the shelves and reach the flour bin.', offer: 'The weevil clocks have the shelves. Clear three and reach the flour bin.',
        thanks: 'Flour! Real flour! Now, the recipe...', steps: [{ type: 'defeat', enemy: 'shelf', n: 3 }, { type: 'goto', where: 'flour_bin', radius: 4 }, { type: 'talk', who: 'Madame Brulee' }],
        rewards: { xp: 80, sparks: 20, items: [{ id: 'berry_tart', n: 2 }] } },
      { id: Q.recipe, name: 'The Recipe Under the Lid', giver: 'Osgood Strainer', requires: Q.flour, summary: 'Find the Golden Whisk, open the Lid Hatch and read the birthday recipe.',
        offer: 'Under the Lid Hatch. Read it there and come back. Quietly.', steps: [{ type: 'goto', where: 'recipe_stand', radius: 3 }, { type: 'useAt', where: 'recipe_stand', verb: 'Read' }, { type: 'talk', who: 'Osgood Strainer' }],
        rewards: { xp: 120, sparks: 25, table: 'crumb_pantry' } },
      { id: Q.oven, name: 'Lighting the Old Oven', giver: 'Little Morsel', requires: Q.recipe, summary: 'Take the Oven Mitt, open the Hot Oven Door and beat what lives inside.',
        offer: 'The Oven Mitt opens the hot door. Something big lives inside...', steps: [{ type: 'goto', where: 'old_oven', radius: 5 }, { type: 'defeat', enemy: 'oven', n: 1 }, { type: 'talk', who: 'Little Morsel' }],
        rewards: { xp: 200, sparks: 40, table: 'crumb_oven' } },
      { id: Q.party, name: 'The Birthday Nobody Baked', giver: 'Little Morsel', requires: Q.oven, summary: 'Walk Little Morsel to the party table, where Nana Nibbles waits with the cake.',
        offer: 'Walk me to the party table?', steps: [{ type: 'escort', who: 'morsel', where: 'party_table', radius: 3 }, { type: 'talk', who: 'Nana Nibbles' }],
        rewards: { xp: 300, sparks: 80, table: 'crumb_oven', skill: 1 } },
    ],
  };
}
