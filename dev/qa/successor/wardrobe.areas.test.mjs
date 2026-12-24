// Lad's clothes through a whole game: outfits made for the game, a level that adds its own and dresses him, areas, deaths, a restart,
// and coming back later with the saved file. Run: node dev/qa/successor/wardrobe.areas.test.mjs
import { openGame, resolveGame } from '../lib_game.mjs';
import { newRoom, room } from '../../../src/game/Areas.js';
import assert from 'node:assert/strict';
const game = await resolveGame('tb-school');
const { putLevel } = await import('../../../src/game/GameProject.js');
game.id = 'qa-wardrobe-areas'; game.saveSlots = 3; game.options.memory = { gear: 'game' };
game.options.wardrobe = { when: 'any', from: 'all', effects: true, outfits: { knight: { name: 'Knight', wear: { hat: ['plumehelmet'], top: ['breastplate'] }, gear: ['base_club'], effects: [{ id: 'hearts', value: 2 }] } } };
const [a, b] = Object.keys(game.levels), P = (type, x, props = {}) => ({ id: 't' + x, type, scale: [1, 1, 1], pos: [x, 1, 0], yaw: 0, rot: 0, props });
const ground = { ...P('block', 1), pos: [0, 0, 0], scale: [40, 1, 20] }, level = (name, start = {}, settings = {}) => ({ version: 1, name, settings, ext: {}, parts: [P('start', 0, start), ground, P('checkpoint', 9)] });
const l = level('Atrium'), id = newRoom(l, 'Loft'); room(l, id).level.parts = [P('start', 0), ground, P('checkpoint', 9)]; putLevel(game, a, l);
putLevel(game, b, level('Range', { outfit: 'archer', wear: { hat: ['floppystraw'] } }, { wardrobe: { outfits: { archer: { name: 'Archer', wear: { hat: ['floppystraw'] }, gear: ['base_bow'] } } } }));
const G = await openGame(game, { from: a, unlockAll: true, quiet: false }), ctx = () => G.world().ctx, W = () => ctx().wardrobe;
const now = () => { const g = G.world().game, e = ctx().equipment.list; return [W().outfit, W().worn.hat?.[0], g.maxHearts, g.hearts, e.filter((x) => x === 'base_club').length, e.filter((x) => x === 'base_bow').length].join(); };
const die = () => { G.world().player.dead = true; G.world()._respawnPlayer(); G.frames(3); }, dressed = () => G.world().player.model._layers.wear?.wear?.hat?.[0];
const is = (want, what) => { assert.equal(now(), want, what); assert.equal(dressed(), W().worn.hat?.[0], what + ': and it shows'); }, K = 'knight,plumehelmet,5,5,1,0';
try {
  G.frames(5); is(',,3,3,0,0', 'his own clothes at first'); assert.deepEqual(W().outfits().map((o) => o.id), ['knight']);
  W().wearOutfit('knight'); G.frames(5); is(K, 'the game\'s outfit, with weapon and hearts');
  assert.ok(G.runner.travelTo('area:' + id)); G.frames(5); is(K, 'it goes along into another area');
  die(); is(K, 'and stays on after a death there');
  W().wear('hat', ['cap']); G.frames(3); is(',cap,3,3,0,0', 'his own mix ends the outfit'); die(); is(',cap,3,3,0,0', 'also after a death');
  assert.ok(G.runner.travelTo('area:main')); G.frames(5); is(',cap,3,3,0,0', 'back in the first area he is not dressed again');
  W().wearOutfit('knight'); G.frames(3); G.world().restart(); G.frames(5); is('knight,plumehelmet,5,3,1,0', 'a restart keeps what he chose, with the hearts he walked in with');
  G.travel(b); G.frames(8); is('archer,floppystraw,3,3,0,1', 'a level that dresses him does so, and the club stays behind');
  assert.deepEqual(W().outfits().map((o) => o.id).sort(), ['archer', 'knight'], 'the level\'s outfits join the game\'s');
  W().wearOutfit('knight'); G.frames(3); is(K, 'and he may change there');
  G.travel(a); G.frames(8); is('knight,plumehelmet,5,3,1,0', 'the first level again: still the knight, with the hearts this level remembers');
  assert.equal(G.runner.save.data.wardrobe?.outfit, 'knight', 'and his clothes are in the save file');
  console.log('PASS clothes through a whole game');
} finally { G.close?.(); }
process.exit(0);
