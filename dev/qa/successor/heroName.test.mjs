// The hero is Lad: nothing in the repository calls him by his old name (heroName.mjs has the list of what else may be called that), and
// levels, games, outfits and saves from before the change still find him.
import assert from 'node:assert/strict';
import { engine } from '../lib.mjs';
import { oldNames, scan } from './heroName.mjs';

let bad = 0; const test = (name, f) => { try { f(); console.log('ok   ' + name); } catch (e) { bad++; console.log('FAIL ' + name + ': ' + e.message); } };
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
await engine();
const { LevelStore } = await import('../../../src/core/LevelStore.js'), { validateGame } = await import('../../../src/game/GameProject.js');
const { getHero, loadHeroData, HEROES, DEFAULT_HERO } = await import('../../../src/systems/heroes.js'), { renameSkills } = await import('../../../src/core/heroIds.js'), { nodeById } = await import('../../../src/kits/rpg/data/skills.js');

const found = oldNames();
for (const { file, text, hits, inName } of found) {
  if (inName.length) console.log(`FAIL ${file} is named after the hero's old name`);
  for (const { i } of hits) console.log(`FAIL ${file}:${text.slice(0, i).split('\n').length} says ${text.slice(Math.max(0, text.lastIndexOf('\n', i) + 1, i - 40), i + 40).split('\n')[0].trim()}`);
}
if (found.length) { bad++; console.log('The hero is called Lad. `node dev/qa/successor/heroName.mjs --fix` renames these; another character or a dot belongs in OTHERS there.'); }

test('the check sees the old name in words and code, and leaves other words alone', () => {
  const n = (t) => scan(t, 'src/x.js').length;
  for (const t of ["Pip's moves", 'makePip()', 'pipX', 'PIP_BOX', 'pip_anim', './pipkit.js', 'Watch Pip', 'toPip.x', 'Pipmobile']) assert.equal(n(t), 1, t);
  for (const t of ['pipe', 'Pipes', 'pips', 'Pippa', 'halfPipe', 'pipsqueak', 'Pip the Kid', 'gear_star_pip_blaster', 'Lad']) assert.equal(n(t), 0, t);
});
test('the classic hero is Lad, under his new id and his old one', () => {
  assert.equal(HEROES[0].name, 'Lad'); assert.equal(DEFAULT_HERO, 'lad'); assert.equal(getHero('lad'), HEROES[0]); assert.equal(getHero('pip'), HEROES[0]);
});
test('an old level keeps its starting hero and its pedestals', () => {
  const part = (id, type, props) => ({ id, type, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props });
  const s = new LevelStore({ version: 1, name: 'Old', settings: { sky: 'day', killY: -30, timeLimit: 0, hero: 'pip' }, parts: [part('p1', 'hero_pedestal', { hero: 'pip' }), part('p2', 'hero_pedestal', { hero: 'nova' }), part('p3', 'npc_meadow_kid', { name: 'Pip' })] }).getLevel();
  assert.equal(s.settings.hero, 'lad'); assert.deepEqual(s.parts.map((p) => p.props.hero ?? p.props.name), ['lad', 'nova', 'Pip']);
});
test('an old game keeps its starting hero', () => assert.equal(validateGame({ format: 'toybox-game', id: 'g', title: 'Old', options: { hero: 'pip' } }).game.options.hero, 'lad'));
test('a saved outfit and pick from before still load', () => {
  store.set('toybox.hero.v1', JSON.stringify({ v: 1, hero: 'pip', outfit: { on: true, hat: 'knight', colors: {} } }));
  const d = loadHeroData(); assert.equal(d.hero, 'lad'); assert.equal(d.outfit.hat, 'knight');
});
test('skills learnt under the old name are kept', () => {
  const s = renameSkills({ pip: ['pip.move1', 'pip.move2'], nova: ['nova.move1'] }); assert.deepEqual(s, { nova: ['nova.move1'], lad: ['lad.move1', 'lad.move2'] });
  for (const id of s.lad) assert(nodeById(id), id + ' is a skill of his');
});
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
