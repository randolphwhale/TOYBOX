// fold townsfolk (defineNPC): Master Crease the origami sage, and Inkwell the travelling scribe.
import { defineNPC } from '../../systems/npc.js';
import { C } from './models.js';

export const NPCS = [
  defineNPC({ id: 'fold_master_crease', franchise: 'fold', label: 'Master Crease', idle: 'sway', voice: { pitch: 0.75, rate: 0.85 }, height: 1.6, tags: ['sage', 'origami', 'teacher'],
    look: { shape: 'tall', body: C.paper, legs: C.ink, sleeves: C.red, accent: C.red, hat: 'straw', hatC: C.kraft, extras: ['beard', 'belt'], beardC: 0xf2f2f2, beltC: C.ink, hair: 0xe0e0e0, prop: 'scroll', skin: 0xf2c19a },
    bark: 'Fold. Unfold. Breathe.',
    lines: 'Welcome, little sheet, to the Paperfold Kingdom.|Here, everything with a crease can change its shape. Strike a fold, and a wall becomes a bridge!|Beware fire: paper burns. And water makes us soggy and slow... though it puts fires out.|The Great Unraveller has torn through our valley. Will you help? {I will!>A>Then fold your courage and go!}{Tell me more>>Strike crease tabs to send signals. Fold Flat to slip through slits. Ride the wind!}' }),
  defineNPC({ id: 'fold_inkwell_scribe', franchise: 'fold', label: 'Inkwell the Scribe', idle: 'tap', voice: { pitch: 1.2, rate: 1.15 }, height: 1.3, tags: ['scribe', 'ink', 'shopkeeper', 'calligraphy'],
    look: { shape: 'round', body: C.inkBlue, legs: C.ink, sleeves: C.inkBlue, accent: C.yellow, hat: 'beanie', hatC: C.ink, extras: ['apron', 'goggles'], apron: C.cream, hair: 0x2a2340, prop: 'book', skin: 0xffd9b3 },
    bark: 'Fresh ink! Fresh ink!',
    lines: 'Inkwell\'s the name, calligraphy\'s the game!|My Brush Sword paints steps in mid-air. Swing it while jumping, you\'ll see!|Mind the Lantern Yokai. They LOVE setting paper on fire. A splash of water sends them packing.|Want a tip? {Yes please>>A Seal Stamp opens any Wax-Seal Door. The Shredder Shogun keeps one!}{Bye!}' }),
];
