// Settings in the real editor and game: the Systems & displays list, the question before an enemy level turns on RPG, areas that follow
// their level, whole-game values, what players may change. The rules themselves: settings_order.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/settingsBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { PIECES_VERSION } from '../../../src/systems/pieceEra.js';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 800 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` });
const ev = (f, a) => pg.evaluate(f, a);
await ev(() => {
  window.L = (o = {}) => ({ version: 1, name: o.name || 'T', settings: { sky: 'day', ...o.settings }, ext: o.ext || {}, parts: [['start', [0, 1.1, 0]], ['terrain_block', [0, 0, 0], {}, [6, 1, 6]], ...(o.parts || [])].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + (i + 1), type, pos, props, scale, rot: 0, yaw: 0 })) });
  window.solid = (q) => [...document.querySelectorAll(q)].some((e) => e.getClientRects().length > 0 && +getComputedStyle(e).opacity > 0.05);
  window.seen = (q) => [...document.querySelectorAll(q)].some((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden');
});
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const load = async (o) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(L(x)); app.editor.clearSelection(); }, o); await sleep(500); };
const play = async (o) => { if (o) await load(o); await ev(() => { app.enterPlay(); }); await until(() => app.mode === 'play' && !!app.world); await sleep(900); };
const stop = async () => { await ev(() => app.exitPlay()); await sleep(300); };
const settings = () => ev(() => JSON.parse(JSON.stringify(app.store.getLevel().settings)));
const rows = () => ev(() => [...document.querySelectorAll('.sy-row')].map((r) => r.dataset.system));
const run = (s) => ev((k) => { for (let i = 0; i < k * 100; i++) app.world.update(0.01); }, s);
const pick = (sel, v) => pg.evaluate((s, x) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v);

// how wide words are depends on the fonts of the machine, so each panel is read in its own font and in two wide ones
const cut = async () => { const bad = []; for (const font of ['', '"DejaVu Sans", Verdana, sans-serif', '"DejaVu Sans Mono", "Courier New", monospace']) bad.push(...await ev((font) => {
  document.documentElement.style.setProperty('--font', font); if (!font) document.documentElement.style.removeProperty('--font');
  const g = document.createElement('canvas').getContext('2d'), out = [];
  for (const e of [...document.querySelectorAll('.tb-props select, [data-scoped], .sy-opts select')].filter((e) => e.getClientRects().length)) {
    const t = e.selectedOptions[0]?.textContent || '', box = e.closest('.tb-roomy');
    if (!box) { if (font.includes('Mono')) continue; const c = getComputedStyle(e); g.font = c.font; const over = g.measureText(t).width - (e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 18); if (over > 0) out.push([t, over, 'plain']); continue; }
    const w = box.querySelector('span'), r = document.createRange(); r.selectNodeContents(w); // what is drawn: all the words, inside the box, clear of its arrow
    const B = box.getBoundingClientRect(), R = r.getBoundingClientRect(), S = e.getBoundingClientRect();
    if (w.textContent !== t || R.left < B.left || R.right > B.right - 18 || R.top < B.top || R.bottom > B.bottom || getComputedStyle(w).textOverflow === 'ellipsis') out.push([t, R.right - B.right + 18, font]);
    if (S.width < B.width - 6 || S.height < B.height - 6) out.push([t, 'the whole box must open the list']);
  }
  return out; }, font)); await ev(() => document.documentElement.style.removeProperty('--font')); assert.deepEqual(bad, []);
  return ev(() => [...document.querySelectorAll('.tb-roomy select')].filter((e) => e.getClientRects().length).map((e) => e.selectedOptions[0].textContent)); };

try {
  await test('a simple level lists three rows; a piece adds one and says so', async () => {
    await load({}); assert.deepEqual(await rows(), ['hearts', 'coins', 'clock']);
    await ev(() => app.store.addParts([{ type: 'mv_ability_shrine', pos: [4, 0.5, -4] }])); await sleep(700);
    assert.ok((await rows()).includes('quest')); assert.ok(await ev(() => [...document.querySelectorAll('.tb-toast')].some((t) => /Ability Shrine turned on Exploration/.test(t.textContent)))); await shot('placed');
  });
  await test('off: the piece stays as scenery, one undo brings the system back', async () => {
    await ev(() => document.querySelector('.sy-row[data-system=quest] .tb-toggle').click()); await sleep(300); assert.deepEqual((await settings()).systems, { quest: { on: false } });
    await play(); assert.deepEqual(await ev(() => { const e = app.world.entities.find((x) => x.part?.type === 'mv_ability_shrine'); return [!!e._static, Object.keys(app.world.ctx.kits)]; }), [true, []]); await stop();
    await ev(() => app.editor.history.undo()); await sleep(200); assert.equal((await settings()).systems, undefined);
  });
  await test('a shot that hits shows a small mark, a kill shows none', async () => {
    await play({ parts: [['enemy_walker', [0, 0.5, 6]]] });
    const marks = await ev(() => {
      const W = app.world, c = W.ctx, el = document.querySelector('.hx-hitmark'), on = () => el.classList.contains('show'), step = () => { W.update(0.01); app.hud.update?.(0.01, c); }, e = W.entities.find((x) => x.part?.type === 'enemy_walker'), out = [];
      const hw = app.hud.widgets.find((x) => x?.flashHit); hw.flashHit('hit'); out.push(on()); hw.flashHit('kill'); out.push(on());
      e.hurt?.(99, { dir: { x: 0, y: 0, z: 1 } }); if (!e.dead) c.events.emit('enemyDied', { entity: e, pos: e.pos.clone() }); step(); out.push(on()); return out;
    });
    assert.deepEqual(marks, [true, false, false]);
  });
  await test('display choices are kept, and choosing the usual again leaves nothing behind', async () => {
    await load({}); await pick('select[data-row=coins][data-key=show]', 'hide'); await sleep(250); assert.equal((await settings()).systems.coins.show, 'hide');
    assert.equal(await ev(() => document.querySelector('select[data-row=coins][data-key=first]').disabled), true); await shot('list');
    await pick('select[data-row=coins][data-key=show]', 'stay'); await sleep(250); assert.equal((await settings()).systems, undefined);
  });
  await test('hide, from the start, when a rule shows it; a restart forgets the rule', async () => {
    await play({ settings: { systems: { hearts: { show: 'hide' }, coins: { first: 'start' }, keys: { first: 'rule' } } }, parts: [['key', [30, 1, 0]]] });
    const look = () => ev(() => ['hearts', 'count.coin', 'count.key'].map((q) => seen('.hud .hud-' + q)));
    assert.deepEqual(await look(), [false, true, false]); await ev(() => { app.world.ctx.displays.set('keys', true); app.world.ctx.displays.set('hearts', true); }); await sleep(500); assert.deepEqual(await look(), [true, true, true]);
    await ev(() => app.restartPlay()); await sleep(800); assert.deepEqual(await look(), [false, true, false]); await stop();
  });
  await test('a rule hides a display; dying rewinds what rules did since the checkpoint', async () => {
    await play({ ext: { rules: [{ id: 'r', name: 'r', when: { on: 'levelStart' }, then: [{ do: 'display', display: 'hearts', value: 'hide' }] }] } }); assert.equal(await ev(() => seen('.hud .hud-hearts')), false);
    await ev(() => { app.world.ctx.displays.set('coins', true); app.world.ctx.player.kill('test'); }); await run(3); assert.equal(await ev(() => app.world.ctx.displays.ruled.has('coins')), false); await stop();
  });
  await test('an older level that hides its clock still shows the last ten seconds', async () => {
    await play({ settings: { timeLimit: 14, hud: { timer: 'off' } } }); assert.equal(await ev(() => seen('.hud .hud-timer')), false); await run(5); await sleep(400); assert.equal(await ev(() => seen('.hud .hud-timer')), true); await stop();
  });
  await test('an enemy level asks before RPG; no means more health and no RPG', async () => {
    const give = async () => { await load({ parts: [['enemy_walker', [4, 0.5, -4]]] }); await ev(() => app.store.patchParts([{ id: 'p3', patch: { props: { $lvl: 6 } } }])); await until(() => /Turn on RPG for this level/.test(document.querySelector('.tb-modal')?.textContent || '')); };
    const answer = async (t) => { await ev((x) => [...document.querySelectorAll('.tb-modal button')].find((b) => b.textContent === x).click(), t); await sleep(300); };
    await give(); await shot('ask'); await answer('No, just more health'); assert.deepEqual((await settings()).systems, { rpg: { enemies: false } });
    await play(); assert.deepEqual(await ev(() => [Object.keys(app.world.ctx.kits), app.world.entities.find((e) => e.part?.type === 'enemy_walker').hp > 1, seen('.hud .hud-hearts')]), [[], true, true]); await stop();
    await give(); await answer('Turn on RPG'); await play(); assert.deepEqual(await ev(() => [Object.keys(app.world.ctx.kits), seen('.rpg-hud'), seen('.hud .hud-hearts')]), [['rpg'], true, false]);
    await ev(() => app.world.ctx.displays.set('rpg', false)); await sleep(900); assert.deepEqual(await ev(() => [solid('.rpg-hud'), seen('.hud .hud-hearts')]), [false, false]); // Lad needs it: it rests, and comes back when it matters
    await ev(() => { app.world.ctx.kits.rpg.state.xp += 3; }); await until(() => solid('.rpg-hud')); await stop();
  });
  await test('spells: only when it matters, needed so not hidden, and free spells may be', async () => {
    const list = () => ev(() => { const s = document.querySelector('select[data-row=spells][data-key=show]'); return [s?.selectedOptions[0].textContent, [...(s?.options || [])].find((o) => o.value === 'hide')?.disabled]; });
    await load({ settings: { systems: { spells: { show: 'hide' } } } }); assert.deepEqual(await list(), ['Hidden', false]);
    await ev(() => app.store.addParts([{ type: 'spell_scroll_fireball', pos: [4, 0.5, -4] }])); await until(() => /back on screen here/.test(document.body.textContent)); await sleep(300); assert.deepEqual(await list(), ['Stays on screen', true]); await ev(() => document.querySelector('.sy-row[data-system=spells]').scrollIntoView({ block: 'center' })); await shot('needed');
    await pick('select[data-row=spells][data-key=show]', 'matters'); await sleep(300); await play(); assert.equal(await ev(() => solid('.hud .hx-spells')), false);
    await ev(() => app.world.ctx.spells.add('fireball')); await until(() => solid('.hud .hx-spells')); await until(() => !solid('.hud .hx-spells')); await shot('resting');
    const before = await ev(() => app.world.ctx.spells.mana); await ev(() => app.world.ctx.spells.cast(0)); await until(() => solid('.hud .hx-spells')); assert.ok(await ev(() => app.world.ctx.spells.mana) < before); await sleep(300); await shot('matters'); await until(() => !solid('.hud .hx-spells')); await stop();
    await pick('select[data-row=spells][data-key=free]', 'none'); await sleep(300); assert.deepEqual((await list())[1], false); await pick('select[data-row=spells][data-key=show]', 'hide'); await sleep(300); assert.deepEqual((await settings()).systems.spells, { show: 'hide', free: true });
    await play(); await ev(() => app.world.ctx.spells.add('fireball')); await sleep(600); assert.deepEqual(await ev(() => { const S = app.world.ctx.spells, ok = S.cast(0); return [ok, S.mana, seen('.hud .hx-spells')]; }), [true, 100, false]); await stop();
  });
  await test('an older level that hides what Lad needs plays as it was made, and the list says so and mends it', async () => {
    await load({ settings: { hud: { hearts: false } }, parts: [['enemy_walker', [9, 0.5, -9]]] }); assert.match(await ev(() => document.querySelector('.sy-row[data-system=hearts]').textContent), /Hidden, but .* can hurt Lad/); await ev(() => document.querySelector('.sy-row[data-system=hearts]').scrollIntoView({ block: 'center' })); await shot('older');
    await play(); assert.equal(await ev(() => seen('.hud .hud-hearts')), false); await stop(); await ev(() => document.querySelector('[data-fix=hearts]').click()); await sleep(300); const s = await settings(); assert.deepEqual([s.systems, s.hud], [undefined, undefined]);
    await play(); assert.equal(await ev(() => seen('.hud .hud-hearts')), true); await stop();
  });
  await test('a new area is the same as its level until it is changed, and can go back', async () => {
    await load({ settings: { gravity: 0.6, weather: { kind: 'rain' } } });
    await ev(async () => { [...document.querySelectorAll('.tb-areas')][0].click(); }); await until(() => [...document.querySelectorAll('button')].some((b) => b.textContent === '+ Interior'));
    await ev(() => [...document.querySelectorAll('button')].find((b) => b.textContent === '+ Interior').click()); await sleep(200);
    await ev(() => [...document.querySelectorAll('.tbAreas button')].find((b) => /apply/i.test(b.textContent)).click()); await sleep(900);
    assert.deepEqual(await settings(), { inherit: 'level', furniture: 2, pieces: { v: PIECES_VERSION, from: 'successor' } }); await shot('area');
    assert.ok((await cut()).filter((t) => t.startsWith('Same as level')).length > 5);
    await ev(() => { app.editor.setSettings({ sky: 'night' }, 'Sky'); app.editor.setSettings({ weather: undefined }, 'Weather'); }); await sleep(400);
    await play(); assert.deepEqual(await ev(() => { const s = app.world.level.settings; return [s.sky, s.gravity, s.weather ?? null]; }), ['night', 0.6, null]); await stop();
    await ev(() => document.querySelector('[data-back=sky]').click()); await sleep(300); assert.equal((await settings()).sky, undefined);
  });
  const game = (options) => ev((o) => { const B = window.__tbGameBoard; B.newGame({ title: 'Settings test' }); const g = B.currentGame(); Object.assign(g.options, o); B.flush(); return Object.keys(g.levels); }, options);
  await test('testing one level of a game uses the game\u2019s values', async () => {
    const ids = await game({ look: 'console', systems: { quest: { on: true } } }); await ev((id) => window.__tbGameBoard.editLevel(id), ids[0]); await sleep(900); await ev(() => { window.__tbGameBoard.closeGameBoard(); app.editor.clearSelection(); app.editor.ui.showLevelSettings(); }); await sleep(400);
    assert.equal(await ev(() => app._look()), 'console'); assert.match(await ev(() => document.querySelector('[data-scoped=look]').selectedOptions[0].textContent), /Same as game \(Console\)/); await shot('gamelevel');
    await play(); assert.ok(await ev(() => Object.keys(app.world.ctx.kits).includes('quest'))); await stop();
  });
  await test('no choice in the level panel is cut off, whatever the game or level above it says', async () => {
    const wide = { look: 'console', systems: { hearts: { show: 'matters', first: 'rule' }, coins: { show: 'hide' }, clock: { first: 'start' } } };
    const own = await load({ settings: { systems: { clock: { first: 'start' }, hearts: { show: 'matters', first: 'rule' } } } }).then(cut); assert.ok(own.length > 5); assert.ok(own.includes('When a rule shows it'));
    const ids = await game(wide); await ev((id) => window.__tbGameBoard.editLevel(id), ids[0]); await sleep(900); await ev(() => { window.__tbGameBoard.closeGameBoard(); app.editor.clearSelection(); app.editor.ui.showLevelSettings(); }); await sleep(400);
    const list = await cut(); assert.ok(list.filter((t) => t.startsWith('Same as game')).length > 5); await shot('labels');
    assert.ok(await ev(() => /Counts up if there is no time limit/.test(document.querySelector('.sy-row[data-system=clock]').textContent)));
    await pick('[data-scoped=look]', 'handheld'); await sleep(250); assert.equal(await ev(() => document.querySelector('[data-scoped=look]').closest('.tb-roomy').querySelector('span').textContent), 'Handheld'); await ev(() => app.editor.history.undo()); await sleep(200);
  });
  await test('Freezing cold is offered where it can snow, and can always be switched off', async () => {
    const cold = async (weather) => { await load({ settings: { weather } }); return ev(() => { const b = [...document.querySelectorAll('.tbsky-check')].find((x) => x.textContent.includes('Freezing cold')); return b ? [b.getAttribute('aria-checked'), /only counts while it snows/.test(b.parentElement.textContent)] : null; }); };
    assert.deepEqual(await cold({ kind: 'snow' }), ['false', false]); assert.equal(await cold({ kind: 'storm' }), null);
    assert.equal(await cold({ kind: 'rain' }), null); assert.deepEqual(await cold({ kind: 'storm', cold: true }), ['true', true]);
    assert.equal(await cold({ plan: { every: 'day', chances: { clear: 6, storm: 1 } } }), null); assert.deepEqual(await cold({ plan: { every: 'day', chances: { clear: 6, snow: 1 } } }), ['false', false]);
    assert.deepEqual(await cold({ plan: { every: 'day', chances: { clear: 6 }, days: [{ when: 'day 4', kind: 'snow' }] } }), ['false', false]);
  });
  await test('one time of day can be shared by every level of a game, and undone', async () => {
    const ids = await game({}), option = () => ev(() => window.__tbGameBoard.currentGame().options.time ?? null), every = async (id) => { await ev((x) => document.querySelector(`[data-every=${x}]`).click(), id); await sleep(500); };
    await ev((id) => { window.__tbGameBoard.editLevel(id); }, ids[0]); await sleep(900); await ev(() => { window.__tbGameBoard.closeGameBoard(); app.editor.setSettings({ time: { v: 1, mode: 'run', start: 20, minutes: 3 } }, 'Time'); app.editor.clearSelection(); app.editor.ui.showSkySettings(); }); await sleep(600);
    await every('share'); const g = await option(); assert.deepEqual([g.mode, g.start, g.keep], ['run', 20, 'game']); assert.equal((await settings()).time, undefined); await shot('sharedtime');
    await play(); assert.deepEqual(await ev(() => [app.world.ctx.sky.owns, Math.floor(app.world.ctx.clock.hours)]), [true, 20]); await stop();
    await ev(() => app.editor.ui.showSkySettings()); await sleep(400); await every('stop'); assert.equal(await option(), null); assert.equal((await settings()).time.start, 20);
  });
  await test('mutators follow the maker and the hero belongs to this game', async () => {
    const inGame = async (opt) => { await ev((o) => { delete window.__tbGameBoard.currentGame().options.playerChanges; Object.assign(window.__tbGameBoard.currentGame().options, o); localStorage.setItem('toybox.hero.v1', JSON.stringify({ v: 1, hero: 'nova' })); window.__tbGameBoard.playFrom(Object.keys(window.__tbGameBoard.currentGame().levels)[0]); }, opt); await until(() => app.mode === 'play' && !!app.world && !!app.runner?.cur); await sleep(1200);
      await ev(() => app.pauseGame()); await sleep(400); const r = await ev(() => [app.world.ctx.heroes.hero.id, seen('.pause button') && app.pause.rowsOf('extras').flat().includes(app.pause.mutBtn)]); if (!opt.playerChanges) await shot('pause'); await ev(() => app.resume());
      if (opt.playerChanges) assert.deepEqual(await ev(() => {
        const ctx = app.world.ctx; ctx.heroes.swap('clover');
        return [ctx.heroes.hero.id, ctx.save.data.heroLook.hero, JSON.parse(localStorage.getItem('toybox.hero.v1')).hero];
      }), ['clover', 'clover', 'nova']);
      await stop(); return r; };
    assert.deepEqual(await inGame({}), ['lad', false]); assert.deepEqual(await inGame({ playerChanges: true }), ['lad', true]); await ev(() => localStorage.removeItem('toybox.hero.v1'));
  });
  await test('the game\u2019s own page has the list and the whole-game values', async () => {
    await ev(() => { window.__tbGameBoard.openGameBoard(app.editor); window.__tbGameBoard.openSheet('settings'); }); await sleep(900);
    await pick('.gb-field .sy-add', 'rpg'); await sleep(200); await pick('.gb-field select[data-row=rpg][data-key=on]', 'false'); await sleep(200);
    assert.equal(await ev(() => window.__tbGameBoard.currentGame().options.systems.rpg.on), false); await pick('.gb-field select[data-key=look]', ''); await sleep(200);
    assert.equal(await ev(() => 'look' in window.__tbGameBoard.currentGame().options), false); await shot('gamepage');
  });
} catch (e) { offenders.push('STOPPED ' + String(e.message).slice(0, 200)); await shot('stopped'); }
if (errors.length) offenders.push(...errors);
await close();
finish({ name: 'settings_browser', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
