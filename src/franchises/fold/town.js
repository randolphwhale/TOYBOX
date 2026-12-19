// fold Wave 4 townsfolk, dialogue trees and the quest chain "The Missing Page" (franchises_B.md 4.8; V3_WAVE4 RPG dimension).
//   Four new townsfolk (defineNPC) join Master Crease and Inkwell the Scribe (npcs.js):
//     Lady Vellum       the kingdom's librarian, a tall vellum scroll with a ribbon bookmark: keeper of the storybook
//     Tuck & Tab        twin cardboard builders who argue in turns (one NPC, two voices in the lines)
//     Postmistress Dot  a brisk envelope courier: runs the Envelope Post network
//     Smudge            a reformed Ink Blot: shy, sells Eraser Nubs and knows the secrets of the Flat Lanes
//   DIALOGUES: a tree for each of the six (level.ext.dialogues) with quest-state conditions, so each says something different
//     before, during and after the chain.
//   rpgData(): ext.rpg for the Scriptorium Isles: the six-quest chain, two loot tables and enemy levelling ($lvl / $group).
import { defineNPC } from '../../systems/npc.js';
import { C } from './models.js';

const FR = 'fold';
export const ladyVellum = defineNPC({ id: 'fold_lady_vellum', franchise: FR, label: 'Lady Vellum', idle: 'sway', voice: { pitch: 0.95, rate: 0.85 }, height: 1.7,
  look: { fr: FR, shape: 'tall', h: 1.25, body: C.cream, legs: C.kraftDark, accent: C.red, sleeves: C.cream, skin: 0xf6e4c8, hat: 'none', extras: ['scarf', 'goggles'], scarfC: C.red, hair: 0x6a4a3a, prop: 'book' },
  lines: 'Welcome to the Scriptorium. Every island here is a chapter.|{What happened?>>A page has been torn out of the storybook. Where it was, the world is simply... blank.} {Goodbye}',
  bark: 'Quiet pages, please.', tags: ['librarian', 'vellum', 'lore', 'quest'], description: 'Lady Vellum: the kingdom\'s librarian and keeper of the storybook. Starts and ends "The Missing Page".' });
export const tuckAndTab = defineNPC({ id: 'fold_tuck_tab', franchise: FR, label: 'Tuck & Tab', idle: 'hop', voice: { pitch: 1.15, rate: 1.2 }, height: 1.2,
  look: { fr: FR, shape: 'box', h: 1.0, body: C.card, legs: C.cardDark, accent: C.yellow, skin: C.kraftLight, hat: 'helmet', hatC: C.yellow, extras: ['belt', 'pack'], beltC: C.ink, hair: C.cardDark, prop: 'hammer' },
  lines: 'TUCK: We build bridges!|TAB: Out of boxes! Mostly!|{Can you build me one?>>TUCK: Bring card. TAB: And glue. TUCK: Mostly card.} {Bye}',
  bark: 'Measure twice, fold once!', tags: ['builder', 'cardboard', 'twins', 'craft'], description: 'Tuck & Tab: twin cardboard builders who finish each other\'s sentences (badly).' });
export const postmistressDot = defineNPC({ id: 'fold_postmistress_dot', franchise: FR, label: 'Postmistress Dot', idle: 'tap', voice: { pitch: 1.35, rate: 1.35 }, height: 1.3,
  look: { fr: FR, shape: 'round', body: C.blue, legs: C.inkBlue, accent: C.red, skin: 0xffe0c0, hat: 'cap', hatC: C.red, extras: ['pack', 'scarf'], scarfC: C.yellow, hair: 0x3a2a24, prop: 'clipboard' },
  lines: 'Post! Post! Mind your fingers, the envelopes snap.|{How does the post work?>>Hop into an Envelope Post and it flings you to the next one with the same name. First class!} {Bye}',
  bark: 'Signed, sealed, delivered!', tags: ['courier', 'post', 'envelope', 'travel'], description: 'Postmistress Dot: runs the Envelope Post fast-travel network; hands out delivery jobs.' });
export const smudge = defineNPC({ id: 'fold_smudge', franchise: FR, label: 'Smudge', idle: 'float', voice: { pitch: 0.7, rate: 0.9 }, height: 1.0,
  look: { fr: FR, shape: 'ghost', h: 0.9, body: C.ink, legs: C.ink, accent: C.inkBlue, skin: C.ink, hat: 'none', extras: ['glow_core'], hair: C.ink, prop: 'none' },
  lines: 'Oh! Sorry. I used to be a blot. Now I mostly just... drip politely.|{Any secrets?>>Flat Lane murals wrap right round the buildings. Look for the doors that are only painted on.} {Bye}',
  bark: 'Drip... sorry.', tags: ['ink', 'blot', 'reformed', 'shop', 'secrets'], description: 'Smudge: a reformed Ink Blot who sells Eraser Nubs and knows where the Flat Lanes hide things.' });
export const TOWNSFOLK = [ladyVellum, tuckAndTab, postmistressDot, smudge].filter(Boolean);

// ---------------------------------------------------------------- quest chain "The Missing Page"
export const Q = { torn: 'fold_mp_torn_page', letters: 'fold_mp_witnesses', valley: 'fold_mp_great_valley', prints: 'fold_mp_inked_footprints', folder: 'fold_mp_bone_folder', page: 'fold_mp_missing_page' };
const st = (quest, state) => ({ quest, state });

export const DIALOGUES = {
  fold_vellum: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.torn, 'none'), else: 'mid', say: 'Shh... oh, a visitor. Forgive me, I am rather upset. Someone has torn a page out of the storybook.', emote: 'sad', choices: [
      { label: 'A page?', goto: 'page' }, { label: 'Who would do that?', goto: 'who' }, { label: 'Not now', goto: 'bye' }] },
    { id: 'page', say: 'The kingdom IS the book. Where the page was, the land is blank: no paper, no ink, nothing at all.', goto: 'ask' },
    { id: 'who', say: 'Someone with very sharp scissors and very tidy cuts. I have my suspicions, but a librarian needs evidence.', goto: 'ask' },
    { id: 'ask', say: 'Will you go and look at the blank shore on the east isle, then come and tell me what you saw?', choices: [
      { label: 'I will look', do: [{ do: 'quest', value: Q.torn }], goto: 'yes' }, { label: 'Is it dangerous?', goto: 'danger' }] },
    { id: 'danger', say: 'Blank things are not dangerous. It is the things that come out of the blank that worry me.', emote: 'worried', goto: 'ask' },
    { id: 'yes', say: 'Thank you. Take the bridge east, and mind the ink sea: it stains.', emote: 'happy', end: true },
    { id: 'mid', if: st(Q.page, 'done'), else: 'chain', say: 'The page is back where it belongs, and the blank land popped up as a whole new chapter. You are in it now, you know.', emote: 'love', end: true },
    { id: 'chain', if: st(Q.folder, 'done'), else: 'wait', say: 'You have the Bone Folder. Then it is time: draw the missing bridge and face whoever holds the page.', choices: [
      { label: 'I am ready', if: st(Q.page, 'none'), do: [{ do: 'quest', value: Q.page }], goto: 'go' }, { label: 'Not yet', goto: 'bye' }] },
    { id: 'go', say: 'The scissors you will hear are hers: Empress Kirigami. Cut where she bites, and keep moving.', emote: 'worried', end: true },
    { id: 'wait', say: 'Every friend in the kingdom has a part of this story. Talk to them all.', end: true },
    { id: 'bye', say: 'Then I shall keep reading. Quietly.', end: true },
  ] },
  fold_dot: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.torn, 'done'), else: 'busy', say: 'Vellum sent you? Then you will want witnesses. Nobody sees more than the post.', choices: [
      { label: 'Witnesses?', if: st(Q.letters, 'none'), goto: 'job' }, { label: 'Letters delivered!', if: st(Q.letters, 'active'), goto: 'check' }, { label: 'Bye', goto: 'bye' }] },
    { id: 'job', say: 'Three letters, three islands, three witnesses. Ride the Envelope Posts: the north mailbox and the east mailbox. Hop in and hold on!', do: [{ do: 'quest', value: Q.letters }], end: true },
    { id: 'check', say: 'Mm-hm. Mm-hm. Everyone saw the same thing: a tall figure with scissors for hands, heading for the Great Valley. Off you go!', end: true },
    { id: 'busy', say: 'Post! Post! No time to chat, unless you are on official business.', end: true },
    { id: 'bye', say: 'First class!', end: true },
  ] },
  fold_tucktab: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.letters, 'done'), else: 'chat', say: 'TUCK: The Great Valley? TAB: Can not cross it. TUCK: Unless it is FOLDED shut.', choices: [
      { label: 'How do I fold a valley?', if: st(Q.valley, 'none'), goto: 'how' }, { label: 'I crossed it', if: st(Q.valley, 'active'), goto: 'did' }, { label: 'Bye', goto: 'bye' }] },
    { id: 'how', say: 'TAB: Three crease tabs. TUCK: In ORDER. TAB: Red, then blue, then green. TUCK: Then the far side comes to you!', do: [{ do: 'quest', value: Q.valley }], end: true },
    { id: 'did', say: 'TUCK: Told you. TAB: You did NOT tell them, I told them. TUCK: Mostly me.', emote: 'happy', end: true },
    { id: 'chat', say: 'TUCK: Bridges! TAB: Boxes! TUCK: Box bridges!', emote: 'happy', end: true },
    { id: 'bye', say: 'TUCK & TAB: Mind the glue!', end: true },
  ] },
  fold_smudge: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.valley, 'done'), else: 'shy', say: 'You are following the scissor-person? I... I saw inky footprints go into the mural. The Flat Lane on the tower.', emote: 'worried', choices: [
      { label: 'Show me', if: st(Q.prints, 'none'), goto: 'job' }, { label: 'Found anything?', goto: 'shop' }, { label: 'Bye', goto: 'bye' }] },
    { id: 'job', say: 'Step into the Flat Lane and you go flat too. Follow the prints to the end of the mural. Some blots live in there. Not nice ones like me.', do: [{ do: 'quest', value: Q.prints }], end: true },
    { id: 'shop', say: 'These fell out of the mural. Coins! Take them, I have no pockets.', do: [{ do: 'give', value: 'coin', n: 3 }], end: true },
    { id: 'shy', say: 'Oh! Sorry. Drip. I will just... be over here.', emote: 'sad', end: true },
    { id: 'bye', say: 'Drip... bye.', end: true },
  ] },
  fold_crease: { start: 'hi', nodes: [
    { id: 'hi', if: st(Q.prints, 'done'), else: 'teach', say: 'You come for the Bone Folder. It is earned, not given. Defeat my three paper students in the dojo ring.', choices: [
      { label: 'I accept', if: st(Q.folder, 'none'), do: [{ do: 'quest', value: Q.folder }], goto: 'yes' }, { label: 'Teach me first', goto: 'teach' }] },
    { id: 'yes', say: 'Good. A crease is a decision. Make yours sharp.', end: true },
    { id: 'teach', say: 'Strike a crease tab and every fold on its channel turns. Fold Flat to slip through slits. Fire burns, water soaks. That is all of it, and none of it.', end: true },
  ] },
  fold_inkwell: { start: 'hi', nodes: [
    { id: 'hi', say: 'Inkwell\'s the name! Fresh ink, and I will write down your progress too.', choices: [
      { label: 'What do you sell?', goto: 'shop' }, { label: 'Any hints?', goto: 'hint' }, { label: 'Bye', goto: 'bye' }] },
    { id: 'shop', say: 'Ink Refills, Matchbooks, Blotting Sheets, all on the shelf by the save lantern. Help yourself, the kingdom is paying.', end: true },
    { id: 'hint', if: st(Q.page, 'active'), else: 'gen', say: 'The Empress is weakest right after she bites through her own cut lines. Strike then!', end: true },
    { id: 'gen', say: 'Ink Easels paint bridges. Paint them before you need them, not while you are falling.', end: true },
    { id: 'bye', say: 'Mind the ink sea!', end: true },
  ] },
};

// ---------------------------------------------------------------- ext.rpg for the Scriptorium Isles
export function rpgData() {
  return {
    enemyLevel: 'auto', spread: 1, xpRate: 1.3, lootRate: 1,
    loot: {
      fold_desk_drawer: { label: 'Desk drawer', rolls: 2, entries: [{ give: 'sparks', w: 50, n: [3, 8] }, { give: 'table:fold_common', w: 35, n: [1, 1] }, { give: 'heart_tonic', w: 15, n: [1, 1] }] },
      fold_royal_archive: { label: 'Royal archive', rolls: 3, guaranteed: [{ give: 'heart_tonic', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 50, n: [10, 20] }, { give: 'table:fold_elite', w: 50, n: [1, 1] }] },
    },
    quests: [
      { id: Q.torn, name: 'The Torn Page', giver: 'Lady Vellum', summary: 'See the blank shore on the east isle for yourself, then report to Lady Vellum.', offer: 'Look at the blank shore, then tell me what you saw.',
        thanks: 'Blank. Simply blank. Then we need witnesses: ask Postmistress Dot.', steps: [{ type: 'goto', where: 'blank_shore', radius: 5 }, { type: 'talk', who: 'Lady Vellum' }],
        rewards: { xp: 60, sparks: 15 } },
      { id: Q.letters, name: 'Signed, Sealed, Witnessed', giver: 'Postmistress Dot', requires: Q.torn, summary: 'Deliver letters to the north and east mailboxes by Envelope Post, then report to Dot.',
        offer: 'Three letters, three islands, three witnesses.', steps: [{ type: 'goto', where: 'mail_north', radius: 4 }, { type: 'goto', where: 'mail_east', radius: 4 }, { type: 'talk', who: 'Postmistress Dot' }],
        rewards: { xp: 90, sparks: 20, table: 'fold_desk_drawer' } },
      { id: Q.valley, name: 'Folding the Great Valley', giver: 'Tuck & Tab', requires: Q.letters, summary: 'Strike the three valley crease tabs in order and cross the Great Valley to its far rim.',
        offer: 'Three crease tabs. In order!', steps: [{ type: 'goto', where: 'valley_far', radius: 4 }, { type: 'talk', who: 'Tuck & Tab' }],
        rewards: { xp: 120, sparks: 25 } },
      { id: Q.prints, name: 'Inked Footprints', giver: 'Smudge', requires: Q.valley, summary: 'Follow the inked footprints through the Flat Lane mural and clear the blots at its end.',
        offer: 'The prints go into the mural. Follow them.', steps: [{ type: 'goto', where: 'mural_end', radius: 4 }, { type: 'defeat', enemy: 'mural', n: 2 }, { type: 'talk', who: 'Smudge' }],
        rewards: { xp: 160, sparks: 30, table: 'fold_desk_drawer' } },
      { id: Q.folder, name: 'The Bone Folder', giver: 'Master Crease', requires: Q.prints, summary: 'Defeat Master Crease\'s three paper students in the dojo ring.',
        offer: 'Defeat my three students.', steps: [{ type: 'defeat', enemy: 'dojo', n: 3 }, { type: 'talk', who: 'Master Crease' }],
        rewards: { xp: 200, sparks: 40, items: [{ id: 'heart_tonic', n: 2 }] } },
      { id: Q.page, name: 'The Missing Page', giver: 'Lady Vellum', requires: Q.folder, summary: 'Paint the missing bridge with the Ink Easel, face Empress Kirigami and bring the page home.',
        offer: 'Draw the missing bridge and face whoever holds the page.', steps: [{ type: 'goto', where: 'kirigami_court', radius: 6 }, { type: 'defeat', enemy: 'boss', n: 1 }, { type: 'talk', who: 'Lady Vellum' }],
        rewards: { xp: 400, sparks: 100, table: 'fold_royal_archive', skill: 1 } },
    ],
  };
}
