// Goals and quests in the real editor and game: the Goals section, quests, goals for several places, the whole game's, a talk with a giver,
// the journal and the list on the screen. The rules: quests.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/questsBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 900 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const level = (settings, parts = []) => ({ version: 1, name: 'Quests', settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.clearSelection(); }, level(...a)); await sleep(500); };
const key = async (k) => { await pg.keyboard.press(k); await sleep(350); }, play = async () => { await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.ctx.player); await sleep(1200); };
const pick = async (id) => { await ev((i) => app.editor.setSelection([i]), id); await sleep(500); }, props = (id) => ev((i) => app.store.getLevel().parts.find((p) => p.id === i).props, id);

const open = (id) => ev((i) => { const d = document.querySelector(`[data-one="${i}"]`); d.open = true; d.scrollIntoView({ block: 'start' }); }, id), change = async (sel, v) => { assert(await ev(([s, x]) => { const e = document.querySelector(s); if (!e) return false; e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [sel, v]), sel); await sleep(350); }, set = () => ev(() => app.store.getLevel().settings);
const book = async () => { await key('KeyG'); await until(() => !!document.querySelector('.jr-tabs [data-page=quests]')); await ev(() => document.querySelector('.jr-tabs [data-page=quests]').click()); };
const giver = (name, at, more = {}) => ['rpg_quest_giver', at, { name, wander: 0, ...more }];

try {
  await test('a goal of the level becomes one for several places', async () => {
    await load({ levels: { on: true } }, [giver('Mo', [3, 0, 0]), ['enemy_walker', [0, 0, -4]]]); await ev(() => app.editor.ui.showLevelSettings()); await sleep(500);
    await change('[data-goal=add]', 'defeat'); assert.equal((await set()).objectives[0].type, 'defeat'); await ev(() => { const d = document.querySelector('.tb-obj .gl-one'); d.open = true; d.scrollIntoView({ block: 'center' }); }); await sleep(300); await change('.tb-obj [data-goal=reward]', 'xp'); assert.equal((await set()).objectives[0].rewards.xp, 10); await shot('goal');
    await ev(() => document.querySelector('[data-goal=share]').click()); await sleep(400); const s = await set(), id = Object.keys(s.goals)[0]; assert.equal(s.objectives[0].goal, id); assert.equal(s.objectives[0].rewards.xp, 10); await open('g:' + id); await sleep(300); await shot('shared');
  });
  await test('a quest is made from an example, and changed', async () => {
    await change('[data-goal=new-quest]', '0'); let s = await set(); const q = Object.keys(s.quests)[0]; assert.equal(s.quests[q].giver, 'Mo'); await open('q:' + q); await sleep(300); await shot('quest1'); const n = s.quests[q].steps.length;
    await change(`[data-one="q:${q}"] [data-goal=step]`, 'choose'); await change(`[data-one="q:${q}"] [data-goal=step]`, 'goal:' + Object.keys(s.goals)[0]); s = await set(); assert.equal(s.quests[q].steps.length, n + 2); assert.equal(s.quests[q].steps[n + 1].goal, Object.keys(s.goals)[0]); assert.equal(new Set(s.quests[q].steps.map((x) => x.id)).size, n + 2);
    await ev((i) => document.querySelector(`[data-one="q:${i}"] [data-step="1"]`)?.scrollIntoView({ block: 'start' }), q); await shot('quest2'); await ev((i) => document.querySelector(`[data-one="q:${i}"] > .gl-in > .gl-btns`).scrollIntoView({ block: 'end' }), q); await shot('quest3');
    const cut = await ev(() => { const p = document.querySelector('[data-goal=new-quest]').closest('.tb-panel, .tb-right, aside') || document.body, w = p.getBoundingClientRect().right; return [...document.querySelectorAll('.gl-in *')].filter((e) => e.offsetWidth && e.getBoundingClientRect().right > w + 1).length; }); assert.equal(cut, 0, 'nothing sticks out');
  });
  const Q = { bread: { name: 'Bread for the mill', giver: 'Mo', summary: 'The miller is hungry and the bees are generous.', offer: 'Oh, hello! My stomach is louder than the mill.', thanks: 'Best honey in the valley.', steps: [{ type: 'fetch', tag: 'honeycomb', count: 2, to: 'Mo' }, { type: 'use', tag: 'well', verb: 'Drink' }], rewards: { xp: 30, sparks: 12, gives: [{ give: 'fish_pie', w: 1 }] } }, walk: { name: 'A walk to the well', start: 'level', steps: [{ type: 'reach', tag: 'well' }] } };
  await test('in play: marker, talk, list on the screen, journal, reward', async () => {
    await load({ levels: { on: true }, quests: Q }, [giver('Mo', [2, 0, 0], { yaw: 0 }), ['rpg_map_marker', [-5, 0, -4], { name: 'well' }]]); await play(); assert.equal(await ev(() => app.world.ctx.quests.state('walk')), 'active'); await sleep(800); await shot('play');
    await ev(() => app.world.player.teleport({ x: 1, y: 0.05, z: 1.4 })); await sleep(900); await shot('near'); await ev(() => app.world.ctx._npcHub.npcs.values().next().value.interact()); await sleep(2500); await shot('talk1'); await key('KeyQ'); await sleep(3000); await shot('talk2');
    await ev(() => { const H = app.world.ctx._npcHub; for (let i = 0; i < 12 && H.panel; i++) { const d = H.dlg; d.shown = 999; if (d.line.choices?.length) H._choose(d, 0); else H._next(d); } }); await sleep(600); assert.equal(await ev(() => app.world.ctx.quests.state('bread')), 'active'); await shot('list');
    await book(); await until(() => !!document.querySelector('.jr-q')); await sleep(1200); await shot('journal1'); await key('Escape'); await sleep(300);
    await ev(() => { app.world.ctx.bag.add('honeycomb', 2); }); await sleep(900); await ev(() => { app.world.ctx._npcHub.npcs.values().next().value.interact(); const H = app.world.ctx._npcHub; for (let i = 0; i < 12 && H.panel; i++) { H.dlg.shown = 999; H._next(H.dlg); } }); await sleep(500); assert.equal(await ev(() => app.world.ctx.quests.step('bread').type), 'use');
    await ev(() => app.world.player.teleport({ x: -5, y: 0.05, z: -3 })); await sleep(1300); await shot('use'); assert.equal(await ev(() => app.world.ctx.quests.state('walk')), 'done'); await key('KeyQ'); await sleep(700); assert.equal(await ev(() => app.world.ctx.quests.state('bread')), 'done', 'the use key'); await shot('done'); await book(); await until(() => !!document.querySelector('.jr-q.done')); await sleep(1200); await shot('journal2'); await key('Escape');
  });
  await test('a gate and a rule can ask for a goal or a quest', async () => {
    await load({ goals: { foes: { type: 'defeat', count: 2, name: 'Clear the field' } }, quests: Q }, [['rpg_level_gate', [0, 0, 0], { need: 'goal', goal: 'foes' }]]); await pick('p2'); await sleep(300); const names = await ev(() => [...document.querySelectorAll('select option')].map((o) => o.textContent)); assert(names.includes('Clear the field')); await shot('gate');
  });
  await test('the quests of the whole game', async () => {
    const ids = await ev((q) => { const B = window.__tbGameBoard; B.newGame({ title: 'Quest test' }); const g = B.currentGame(); g.options.quests = q; g.options.goals = { foes: { type: 'defeat', count: 2, name: 'Clear the field' } }; B.flush(); return Object.keys(g.levels); }, Q); await ev((id) => window.__tbGameBoard.editLevel(id), ids[0]); await sleep(900); await ev(() => { window.__tbGameBoard.closeGameBoard(); app.editor.clearSelection(); app.editor.ui.showLevelSettings(); }); await sleep(400);
    assert(await ev(() => /From the whole game/.test(document.querySelector('[data-one="q:bread"]').textContent))); await open('q:bread'); await change('[data-one="q:bread"] [aria-label="Name of the quest"]', 'Our bread'); assert.equal((await set()).quests.bread.name, 'Our bread'); assert.equal(await ev(() => window.__tbGameBoard.currentGame().options.quests.bread.name), 'Bread for the mill'); await shot('game');
  });
} finally { await close(); }
finish({ name: 'questsBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
