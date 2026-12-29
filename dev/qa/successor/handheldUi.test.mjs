// The play interface in Lad's clothes and cut paper (src/ui/handheld/): drawn on the game's own pixels at every window size and pixel setting,
// inside the screen, nothing cut off, and still working with mouse and keys.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/handheldUi.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log, aim } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 720 });
const offenders = []; let n = 0; const ev = (f, a) => pg.evaluate(f, a), shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` });
const only = opt('only', ''), test = async (name, fn) => { if (only && !name.includes(only)) return; n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 700)}`); log('  FAIL', name, e.message); } };
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const tap = async (k) => { await pg.keyboard.press(k); await sleep(220); };
const talk = (o) => ev((x) => { const h = app.world.ctx._npcHub, e = h.inter[0]; h.closePanel?.(); h.playDialogue({ nodes: [{ id: 'a', say: x.say, emote: 'happy', choices: x.choices?.map((label) => ({ label, end: true })) }] }, e); h.dlg.shown = 999; }, o);
// every drawing that shows: is it as many screen pixels per picture pixel as the game, on the game's own grid, and inside the window?
const drawings = () => ev(() => {
  const dom = app.renderer.domElement, size = app._pixelSize(), r = dom.width / innerWidth, off = size ? (Math.ceil(dom.width / size) * size - dom.width) / 2 : 0, offY = size ? (Math.ceil(dom.height / size) * size - dom.height) / 2 : 0;
  return [...document.querySelectorAll('.hh-pane')].filter((c) => c.getClientRects().length && c.width > 1 && c.checkVisibility?.({ checkOpacity: true, visibilityProperty: true }) !== false).map((c) => {
    const b = c.getBoundingClientRect(), k = (b.width * r) / c.width, gx = (b.left * r + off) / k, gy = (b.top * r + offY) / k;
    return { of: c.parentElement.className, k, size, grid: Math.max(Math.abs(gx - Math.round(gx)), Math.abs(gy - Math.round(gy))) * k, l: b.left, t: b.top, r: b.right, b: b.bottom, ink: c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v) };
  });
});
const check = async (what, least) => {
  // a part that is still sliding to its place lies between two pixels until it stops: give it three seconds, then it has to be on the grid
  let list = await drawings(); for (const t = Date.now(); list.some((d) => d.size && d.grid >= 0.6) && Date.now() - t < 3000; ) { await sleep(150); list = await drawings(); }
  const [w, h] = await ev(() => [innerWidth, innerHeight]); assert.ok(list.length >= least, `${what}: ${list.length} drawings`);
  for (const d of list) {
    assert.ok(d.ink, `${what}: ${d.of} is empty`); assert.ok(d.l > -4 && d.t > -4 && d.r < w + 4 && d.b < h + 4, `${what}: ${d.of} leaves the screen ${JSON.stringify(d)}`);
    if (d.size) { assert.ok(Math.abs(d.k - Math.round(d.k)) < 0.01 && d.k <= d.size + 0.01, `${what}: ${d.of} pixels ${d.k} against ${d.size}`); if (d.k > d.size - 0.01) assert.ok(d.grid < 0.6, `${what}: ${d.of} is ${d.grid} screen pixels off the grid`); } else assert.ok(Math.abs(d.k - 1) < 0.01, `${what}: ${d.of} is enlarged in Console (${d.k})`);
  }
  return list;
};
try {
  await ev(() => { app.store.load({ version: 1, name: 'T', settings: { sky: 'day' }, parts: [['start', [0, 1.1, 0]], ['terrain_block', [0, 0, 0], [5, 1, 5]], ['npc_meadow_baker', [-1.2, 1, 1.4], [1, 1, 1], { wander: 0 }]].map(([type, pos, scale = [1, 1, 1], props = {}], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) }); app.enterPlay(); });
  await until(() => app.mode === 'play' && !!app.world?.ctx._npcHub?.near); // a line he happens to call out would stand in the place of the prompt or the feeling, so the baker keeps quiet
  await ev(() => { const e = app.world.entities.find((q) => q.part?.type === 'npc_meadow_baker'); e.say = () => {}; e.bubble = null; app.world.ctx.game.coins = 47; }); await until(() => document.querySelector('.hud-count.coin')?.textContent === '47'); await sleep(1500);
  await test('hearts, coins and the flag over a neighbour are on the game\'s pixels', async () => {
    assert.equal((await check('play', 3)).find((d) => /hud-hearts/.test(d.of)).k, await ev(() => app._pixelSize()), 'the hearts have the picture\'s own resolution');
    assert.deepEqual(await ev(() => [document.querySelector('.hud-hearts').getAttribute('aria-label'), document.querySelector('.hud-count.coin').textContent, [...document.querySelectorAll('.hn-bubble.prompt')].map((b) => b.textContent)]), ['3 of 3 hearts', '47', ['Talk']]); await shot('play');
  });
  await test('losing and winning back a heart, and a "+N", redraw', async () => {
    const look = () => ev(() => document.querySelector('.hud-hearts canvas').toDataURL()); const full = await look(); await ev(() => { app.world.ctx.game.hearts = 2; app.world.ctx.game.coins = 60; }); await sleep(200); assert.ok(await ev(() => app.hud.cCoin.gain === 13)); await until(() => document.querySelector('.hud-count.coin').textContent === '60'); await sleep(1400); const two = await look(); assert.notEqual(two, full);
    await ev(() => { app.world.ctx.game.hearts = 3; }); await sleep(1400); assert.equal(await look(), full); assert.equal(await ev(() => document.querySelector('.hud-count.coin').textContent), '60');
  });
  await test('the text box: words, answers by key and by mouse', async () => {
    await talk({ say: 'Morning, sunshine! {wave}Nothing{/wave} beats the smell of fresh bread, does it?' }); await sleep(500); await check('text box', 3); assert.match(await ev(() => document.querySelector('.hn-text').textContent), /^Morning, sunshine! Nothing beats .* does it\?$/); await shot('talk');
    await talk({ say: 'Would you carry this loaf?', choices: ['Yes', 'What do I get for it?', 'No'] }); await sleep(500); await check('answers', 3); await shot('answers');
    await tap('ArrowDown'); assert.deepEqual(await ev(() => [...document.querySelectorAll('.hn-choice')].map((b) => b.classList.contains('sel'))), [false, true, false]);
    await pg.evaluate(() => document.exitPointerLock?.()); await ev(() => { window.got = []; app.world.ctx._npcHub.dlg.run.choose = ((f) => function (i) { got.push(i); return f.apply(this, arguments); })(app.world.ctx._npcHub.dlg.run.choose); });
    const at = await ev(() => { const r = document.querySelectorAll('.hn-choice')[2].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); assert.ok(await ev(([x, y]) => document.elementFromPoint(x, y)?.classList.contains('hn-choice'), at), 'the third answer can be clicked where it is drawn');
    await ev(() => document.querySelectorAll('.hn-choice')[2].click()); await sleep(500); assert.deepEqual(await ev(() => got), [2]); await ev(() => app.world.ctx._npcHub.closePanel?.());
  });
  await test('a happy line smiles; only a loving one has the heart', async () => {
    const mood = (m) => ev((x) => { const h = app.world.ctx._npcHub, e = h.npcs?.[0] || app.world.entities.find((q) => q.part?.type === 'npc_meadow_baker'); h.closePanel?.(); h.playDialogue({ nodes: [{ id: 'a', say: 'Hello', emote: x }] }, e); const k = e.emoteKind; h.closePanel?.(); return k; }, m);
    assert.equal(await mood('happy'), 'smile'); await until(() => !!document.querySelector('.hn-bubble.emote.smile')); await shot('smile'); assert.equal(await mood('love'), 'heart'); await sleep(3000);
  });
  await test('the flag stays under what a neighbour calls out', async () => {
    await ev(() => { const h = app.world.ctx._npcHub; h.closePanel?.(); h.near.bubble = 'Fresh buns!'; h.near.bubbleT = 9; });
    await sleep(300); if (await ev(() => app.pause.visible)) { await ev(() => app.pause.hide()); await sleep(300); } // the answers test lets go of the mouse, and on a busy machine the pause menu that belongs to that can open as late as here
    await until(() => { const l = [...document.querySelectorAll('.hn-bubble')].filter((b) => b.style.display !== 'none'), f = l.find((b) => b.classList.contains('prompt')), n = l.find((b) => b.classList.contains('say')); return f && n && n.getBoundingClientRect().bottom <= f.getBoundingClientRect().top + 12; }).catch(async (e) => { // say what was on the screen
      throw new Error('no flag under the words: ' + JSON.stringify(await ev(() => { const h = app.world.ctx._npcHub, e = app.world.entities.find((q) => q.part?.type === 'npc_meadow_baker'); return { near: !!h.near, panel: h.panel?.kind, bubble: e.bubble, left: e.bubbleT, feels: e.emoteKind, away: e.pos.distanceTo(app.world.player.pos), pause: app.pause.visible, shown: [...document.querySelectorAll('.hn-bubble')].map((b) => [b.className, b.style.display, b.textContent, b.getBoundingClientRect().top, b.getBoundingClientRect().bottom]) }; }))); });
    await ev(() => { const e = app.world.ctx._npcHub.near; e.bubble = null; e.bubbleT = 0; });
  });
  await test('text no letter of ours covers is still shown', async () => {
    await talk({ say: 'Où est Zoë? Привет 🍞 ñandú' }); await sleep(400); assert.ok(await ev(() => { const c = document.querySelector('.hn-dlg canvas'), g = c.getContext('2d'), k = c.width / 492; const d = g.getImageData(150 * k, 30 * k, 110 * k, 24 * k).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 140) dark++; return dark > 60; })); await ev(() => app.world.ctx._npcHub.closePanel?.());
  });
  // everything that can be on during play at once: messages, clock, goals, a power, a meter, gear, spells, breath, key strips
  const busy = () => ev(() => {
    const h = app.hud, c = app.world.ctx, L = [{ type: 'collect', count: 10, n: 4 }, { type: 'talk', count: 1, n: 1 }], T = ['Collect ten coins for the baker', 'Press {action} at the old lighthouse door'], O = c.objectives;
    if (app.pause.visible) app.pause.hide(); c._npcHub.closePanel?.(); h.clearToasts(); h.controlsUntil = 0; h.controls.classList.add('fade'); O.list = L; O.text = (i) => T[i]; O.done = (i) => L[i].n >= L[i].count; O.progress = (i) => L[i].n / L[i].count;
    c.level.settings.timeLimit = c.game.time + 80; for (const id of ['fireball', 'ice_bolt', 'chain_lightning']) if (!c.spells.deck.some((d) => d.id === id)) c.spells.add(id); if (!c.equipment.list.length) { c.equipment.give('base_slingshot'); c.equipment.give('base_toy_blaster'); }
    c.player.givePowerup('starshine'); h.addPowerup('starshine', 60); h.clearToasts(); h.toast('Found the golden key!', 60000, 'good'); h.toast('The gate is locked: look for a key', 60000, 'bad'); for (const n of ['airMax', 'airLeft']) Object.defineProperty(c.player, n, { value: n === 'airMax' ? 20 : 4.4, configurable: true });
    h.meters.extern.set('flow', { spec: { label: 'Flow', value: 0.6, color: '#ff2fa8' }, at: Infinity }); const goals = h.widgets.find((w) => w.objS); goals._list = L; goals._buildObj(); goals.expand(600);
  });
  const quiet = () => ev(() => { const h = app.hud, c = app.world.ctx; h.meters.extern.clear(); h.clearToasts(); h.knackT = Math.min(h.knackT, 0.01); c.level.settings.timeLimit = 0; delete c.player.airLeft; delete c.player.airMax; });
  const apart = async (what) => assert.deepEqual(await ev(() => app.hud.layout.overlaps(6).map((o) => o.a + ' over ' + o.b)), [], what + ': nothing lies on something else');
  await test('messages, clock, goals, powers, gear, spells and meters', async () => {
    await busy(); await ev(() => { app.hud.tabhint.classList.remove('dim'); app.hud.tabUntil = performance.now() / 1000 + 30; }); await sleep(1500); const list = (await check('busy', 10)).map((d) => d.of).join(' '); for (const c of ['hud-toast good', 'hud-toast bad', 'hud-timer', 'hx-obj', 'hud-puitem', 'hx-meter', 'hx-weapon', 'hx-spells', 'hz-air', 'hud-tabhint']) assert.ok(list.includes(c), c + ' shows: ' + list);
    await shot('busy'); await apart('busy'); const said = await ev(() => ['.hud-toasts', '.hud-timer', '.hx-obj', '.hx-weapon', '.hx-spells', '.hz-air'].map((q) => document.querySelector(q).textContent));
    assert.match(said[0], /golden key!.*locked/); assert.match(said[1], /^1:[12]\d$/); assert.match(said[2], /ten coins for the baker 4\/10.*Press (E|Enter) at/); assert.match(said[3], /Toy Blaster \d+/); assert.match(said[4], /1 Fire.*Mana \d+ \/ \d+/); assert.equal(said[5], '5');
    await ev(() => { app.hud.clearToasts(); app.hud.knackQ.push('wallKick'); app.hud.callout("Time's up!", { kind: 'bad', ms: 1500 }); }); await sleep(700); const big = (await check('badge', 10)).map((d) => d.of).join(' '); assert.ok(/hz-knack on/.test(big) && /hz-callout on/.test(big), big); await shot('badge'); await quiet(); await sleep(400);
    const look = () => ev(() => document.querySelector('.hx-weapon canvas').toDataURL()), was = await look(); await ev(() => app.world.ctx.equipment.cycle()); await sleep(1500); assert.notEqual(await look(), was, 'another tool, another picture');
  });
  const PAGES = ['main', 'extras', 'muts', 'moves', 'attacks'];
  await test('the pause menu: pages and keys', async () => {
    await ev(() => app.pauseGame()); await sleep(500);
    for (const p of PAGES) { await ev((x) => app.pause.open(x), p); await sleep(200); await check('pause ' + p, 1); await shot('pause-' + p); }
    await ev(() => app.pause.open('main')); await tap('ArrowDown'); await tap('ArrowDown'); await tap('Enter'); assert.equal(await ev(() => app.pause.page), 'moves'); await tap('Escape'); assert.deepEqual(await ev(() => [app.pause.page, app.pause.focused().label]), ['main', 'Moves']); // the levels: oneSettings.test.mjs
    // Moves is one option with two pages: left, right and the arrows on the hat flip between it and Attacks, nothing jumps, and Escape leaves both
    const page = () => ev(() => app.pause.page), spot = () => ev(() => { const q = app.pause.backBtn.getBoundingClientRect(); return [q.left, q.top, q.width].map(Math.round); });
    assert.equal(await ev(() => app.pause.navRows.flat().some((b) => b.label === 'Attacks')), false); await tap('Enter'); const still = await spot(); await tap('ArrowRight'); assert.equal(await page(), 'attacks'); assert.deepEqual(await spot(), still);
    await tap('ArrowRight'); assert.equal(await page(), 'moves'); await tap('ArrowLeft'); assert.equal(await page(), 'attacks'); await tap('Escape'); assert.deepEqual(await ev(() => [app.pause.page, app.pause.focused().label]), ['main', 'Moves']); await tap('Enter');
    for (const [i, to] of [[1, 'attacks'], [0, 'moves']]) { const q = await ev((k) => { const b = app.pause.flipBtns[k].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, i); await aim(pg, ...q); await pg.mouse.down(); await pg.mouse.up(); await sleep(250); assert.equal(await page(), to); }
    await tap('Escape'); assert.equal(await page(), 'main');
    const at = await ev(() => { const r = app.pause.extraBtn.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await aim(pg, ...at); await pg.mouse.down(); await pg.mouse.up(); await sleep(250); assert.equal(await ev(() => app.pause.page), 'extras'); await tap('Escape'); await tap('Escape'); assert.equal(await ev(() => app.pause.visible), false);
  });
  await test('a controller: the pause menu and a conversation', async () => {
    await ev(() => { const g = window.__pad = { index: 0, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [g]; });
    const hold = (b, on) => ev(([i, v]) => { window.__pad.buttons[i] = { pressed: v, value: +v }; }, [b, on]), push = async (b) => { await hold(b, true); await sleep(300); await hold(b, false); await sleep(300); };
    const at = () => ev(() => [app.pause.visible, app.pause.page, app.pause.focused()?.label]);
    await sleep(400); await push(9); await until(() => app.pause.visible); await sleep(300); assert.deepEqual(await at(), [true, 'main', 'Resume']);
    await push(13); assert.equal((await at())[2], 'Restart'); await push(13); await push(0); assert.deepEqual(await at(), [true, 'moves', 'Back']); await push(1); assert.deepEqual(await at(), [true, 'main', 'Moves']);
    await ev(() => { window.__pad.axes[1] = -1; }); await sleep(200); await ev(() => { window.__pad.axes[1] = 0; }); await sleep(200); assert.equal((await at())[2], 'Restart');
    await push(9); await sleep(400); assert.equal(await ev(() => app.pause.visible), false, 'Start closes the menu and it stays closed');
    await talk({ say: 'Press the button to go on.' }); await until(() => app.world.ctx._npcHub.panel); await sleep(500); await push(1); await until(() => !app.world.ctx._npcHub.panel);
    await talk({ say: 'Which one?', choices: ['One', 'Two'] }); await sleep(500); await push(13); assert.equal(await ev(() => app.world.ctx._npcHub.dlg.sel), 1); await push(0); await until(() => !app.world.ctx._npcHub.panel); assert.ok(await ev(() => app.world.player.vel.y < 1), 'the button that ends the talk is not a jump');
    await ev(() => { navigator.getGamepads = () => []; app.pause.handlers.exitLabel = ((f) => (window.__exit = f, () => 'Back to Attic Landing'))(app.pause.handlers.exitLabel); app.pauseGame(); }); await sleep(300); await shot('pause-attic'); await ev(() => { app.pause.handlers.exitLabel = window.__exit; app.pause.hide(); });
  });
  await test('two hands on the keys: the text box shows the key the prompts show', async () => {
    const shows = async () => { await talk({ say: 'Hello there!' }); await sleep(500); const k = await ev(() => document.querySelector('[aria-keyshortcuts]').ariaKeyShortcuts); await ev(() => app.world.ctx._npcHub.closePanel()); await sleep(300); return k; };
    await sleep(800); await tap('w'); await pg.mouse.move(300, 300); await pg.mouse.down(); await pg.mouse.up(); await sleep(800); assert.equal(await shows(), 'Q'); await sleep(800); await tap('ArrowUp'); await until(() => document.body.dataset.inputFamily === 'th'); assert.equal(await shows(), 'Enter');
  });
  await test('every window size and pixel setting, Handheld and Console', async () => {
    for (const [w, h, px, look] of [[1920, 1080, 'fine', 0], [1440, 900, 'fine', 0], [1366, 768, 'medium', 0], [1280, 720, 'chunky', 0], [900, 600, 'fine', 0], [844, 390, 'fine', 0], [1280, 720, 'fine', 1], [1000, 760, 'fine', 1]]) {
      const name = `${w}x${h} ${px}${look ? ' console' : ''}`; await pg.setViewport({ width: w, height: h }); await ev(([p, l]) => { app._pixel = p; app._lookPref = l ? 'console' : 'handheld'; app.resize(); }, [px, look]); await sleep(500);
      await ev(() => { if (app.pause.visible) app.pause.hide(); }); await talk({ say: 'A long line, to see that the box holds all of it and does not run off the screen, however small the window is.', choices: ['Yes, right away', 'No'] }); await sleep(600); await check(name, 3);
      await shot('size-' + name.replace(/ /g, '-')); await ev(() => { app.world.ctx._npcHub.closePanel?.(); app.pauseGame(); }); await sleep(300); for (const p of PAGES) { await ev((x) => app.pause.open(x), p); await sleep(60); await check(name + ' pause ' + p, 1); }
      await busy(); await sleep(1400); await shot('busy-' + name.replace(/ /g, '-')); await check(name + ' busy', 9); await apart(name); await quiet();
    }
  });
  await test('hearts are full again when a level is played a second time in the other look', async () => {
    const cream = () => ev(() => { const c = document.querySelector('.hud-hearts canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] > 230 && d[i + 2] > 200) k++; return k / (c.width * c.height); });
    for (const look of ['console', 'handheld', 'console']) {
      await ev((l) => { app.exitPlay(); app._lookPref = l; app.resize(); app.enterPlay(); }, look); await until(() => app.mode === 'play' && !!app.world?.player && document.querySelector('.hud-hearts').getAttribute('aria-label') === '3 of 3 hearts'); await sleep(1200);
      assert.ok((await cream()) > 0.1, `${look}: three full hearts are drawn full (${await cream()})`);
    }
  });
  const level = async (parts, settings = {}) => { await ev(([list, s]) => { app.exitPlay(); app._lookPref = 'handheld'; app.store.load({ version: 1, name: 'T', settings: { sky: 'day', ...s }, parts: list.map(([type, pos, scale = [1, 1, 1], props = {}], i) => ({ id: 'q' + i, type, pos, rot: 0, yaw: 0, scale, props })) }); app.enterPlay(); }, [parts, settings]); await until(() => app.mode === 'play' && !!app.world?.player); await sleep(800); };
  await test('a controller opens the Noticeboard and gets out of it again', async () => {
    await level([['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], [3, 1, 3]], ['village_noticeboard', [0, 0, 1.3]]]);
    const push = async (b) => { for (const v of [true, false]) { await ev(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: +on }; }, [b, v]); await sleep(300); } }, open = () => ev(() => !!document.querySelector('.hm-pn'));
    await ev(() => { navigator.getGamepads = () => [window.__pad]; }); await push(1); await until(() => !!document.querySelector('.hm-pn')); await sleep(400); await push(13); assert.ok(await open(), 'moving about does not close it'); await push(1); await sleep(300); assert.ok(!(await open()), 'B closes it');
    await ev(() => { navigator.getGamepads = () => []; });
  });
  await test('a controller works the photo page and the Controls window, and gets out of both', async () => {
    await level([['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], [3, 1, 3]]], { timeLimit: 300 }); await ev(() => { navigator.getGamepads = () => [window.__pad]; window.__pad.axes = [0, 0, 0, 0]; });
    const push = async (b) => { for (const v of [true, false]) { await ev(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: +on }; }, [b, v]); await sleep(250); } };
    await ev(() => { app.pause.show(); app.pause.openPhoto(); }); await sleep(500); const at = () => ev(() => app.camera.position.toArray()), was = await at();
    await ev(() => { window.__pad.axes = [0, 1, 0, 0]; }); await sleep(600); await ev(() => { window.__pad.axes = [0, 0, 0, 0]; }); const now = await at(); assert.ok(Math.hypot(...now.map((v, i) => v - was[i])) > 0.5, 'the left stick flies');
    await push(13); assert.equal(await ev(() => app.pause.photo.filter), 'vivid'); await push(0); assert.ok(await ev(() => !!app.pause.photo.prevEl), 'A takes the picture'); await push(1); assert.ok(await ev(() => !app.pause.photo.prevEl && app.pause.photo.active), 'B puts it away');
    await push(1); assert.deepEqual(await ev(() => [app.pause.photo.active, app.pause.visible]), [false, true], 'B goes back to the pause menu');
    const hints = (q) => ev((x) => document.querySelector(x).textContent, q);
    const keysWindow = async () => { await ev(() => app.pause.openSettings()); await until(() => !!document.querySelector('.tbf.overlay [data-opt=keys]')); await ev(() => document.querySelector('.tbf [data-opt=keys] button').click()); await until(() => !!window.__tbControls?.visible); await sleep(200); }, leave = async () => { await push(1); await until(() => !window.__tbFront.visible); };
    await keysWindow(); await sleep(200); await push(13); assert.match(await hints('.tb-ctrl-hints'), /^\s*D-pad\s*Move/, 'one d-pad, named once'); await push(1); await until(() => !window.__tbControls.visible); await leave();
    await ev(() => app.pause.openSettings()); await until(() => document.querySelector('.tbf-hints')?.textContent); await sleep(500); await push(13); assert.match(await hints('.tbf-hints'), /D-pad\s*move.*A\s*choose/, 'Settings names the buttons');
    await tap('ArrowDown'); assert.doesNotMatch(await hints('.tbf-hints'), /D-pad/, 'and the keys again after a key'); await push(1); await sleep(400);
    const ctrl = () => ev(() => [window.__tbControls.visible, window.__tbControls.tab, window.__tbControls.cur.join()]); await keysWindow(); await sleep(200); const a = await ctrl(); await push(13); const b = await ctrl(); assert.notEqual(a[2], b[2], 'down moves'); await push(5); assert.equal((await ctrl())[1], 'vehicle', 'RB turns the page');
    await push(1); await leave(); assert.deepEqual([(await ctrl())[0], await ev(() => app.pause.visible)], [false, true], 'B closes it'); await ev(() => { navigator.getGamepads = () => []; app.pause.resume(); }); await sleep(600); assert.ok(await ev(() => document.querySelector('.hud-timer').getBoundingClientRect().width > 0), 'the clock is still there after the Controls window');
  });
  await test('the boss\'s bar stays at the top beside an open list of goals', async () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 640], [667, 375]]) {
      await pg.setViewport({ width: w, height: h }); await level([['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], [5, 1, 5]], ['enemy_boss', [0, 0, 12]], ['coin', [0, 0.5, 1]]], { timeLimit: 300, objectives: [{ type: 'collect', tag: 'coin', count: 1 }, { type: 'defeat', tag: 'boss', count: 1 }, { type: 'survive', time: 60 }, { type: 'reach_goal' }] });
      await ev(() => { app.world.player.invincible = true; app.hud.widgets.find((x) => x.objS).expand(600); }); await until(() => document.querySelector('.hx-boss.on')); await sleep(900);
      const at = await ev(() => { const r = document.querySelector('.hx-boss').getBoundingClientRect(); return [r.top, r.width]; }); assert.ok(at[0] < h * 0.2 && at[1] >= 200, `${w}x${h}: the bar is ${at[1]} wide at ${at[0]}`); await apart(`${w}x${h} boss`);
    }
  });
  await test('HUD size: a message stays in the middle, under what is above it', async () => {
    await pg.setViewport({ width: 1280, height: 720 }); await level([['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], [3, 1, 3]]], { timeLimit: 300 });
    for (const z of [0.8, 1.3, 1]) {
      await ev((k) => { const d = document.documentElement; if (k === 1) { delete d.dataset.tbHudScale; d.style.removeProperty('--tb-hud-scale'); } else { d.dataset.tbHudScale = k; d.style.setProperty('--tb-hud-scale', k); } app.resize(); app.hud.clearToasts(); app.hud.toast('Found the golden key!', 9000, 'good'); }, z); await sleep(1300);
      const [mid, top, clock] = await ev(() => { const r = document.querySelector('.hud-toast').getBoundingClientRect(), c = document.querySelector('.hud-timer').getBoundingClientRect(); return [(r.left + r.right) / 2, r.top, c.bottom]; }); assert.ok(Math.abs(mid - 640) < 8 && top > clock && top < clock + 90, `size ${z}: its middle is at ${mid}, ${top - clock} below the clock`);
    }
  });
  await test('a maker\'s own counters and clock: on the screen at every HUD size, apart, and no message on them', async () => {
    const hud = (type, y, anchor, label) => [type, [0, 3, -4], [1, 1, 1], { anchor, x: anchor === 'tl' ? 12 : anchor === 'tr' ? -12 : 0, y, label }];
    await level([['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], [3, 1, 3]], hud('md_hud_counter', 12, 'tl', 'One'), hud('md_hud_counter', 64, 'tl', 'Two'), hud('md_hud_counter', 12, 'tr', 'Three'), hud('md_hud_timer', 12, 'tc', 'Clock')]);
    for (const [w, h, z] of [[1280, 720, 1.3], [1280, 720, 0.8], [800, 600, 1.3], [1280, 720, 1]]) {
      await pg.setViewport({ width: w, height: h }); await ev((k) => { const d = document.documentElement; if (k === 1) { delete d.dataset.tbHudScale; d.style.removeProperty('--tb-hud-scale'); } else { d.dataset.tbHudScale = k; d.style.setProperty('--tb-hud-scale', k); } app.resize(); app.hud.clearToasts(); app.hud.toast('A long message about the golden key you found', 9000, 'good'); }, z); await sleep(1400);
      const bad = await ev(() => { const own = [...document.querySelectorAll('.md-w')].map((e) => e.getBoundingClientRect()), all = [...own, ...[...document.querySelectorAll('.hud-toast:not(.out),.hud-hearts')].map((e) => e.getBoundingClientRect())], out = own.length === 4 ? [] : ['only ' + own.length];
        own.forEach((a, i) => { if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) out.push('off the screen ' + i); all.forEach((b, j) => { if (j > i && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push(i + ' on ' + j); }); }); return out; });
      assert.deepEqual(bad, [], `${w}x${h} at ${z}`);
    }
  });
  await test('the Garage: every part\'s name, bar and key fits, on every ride\'s list', async () => {
    const kart = ['kart', [0, 0, 0]]; await pg.setViewport({ width: 1280, height: 720 }); await level([['start', [0, 0.1, -3]], ['terrain_block', [0, -1, 0], [5, 1, 5]], kart, ['garage_bay', [0, 0, 6]]]);
    await ev(() => { const w = app.world, r = w.entities.find((e) => e.part?.type === 'kart'); w.player.pos.copy(r.pos); w.player.mount(r); w.ctx.garage.openPanel(w.entities.find((e) => e.part?.type === 'garage_bay'), r); }); await until(() => document.querySelector('.w7ga .pn.on')); await sleep(400);
    const cut = await ev(async () => { const out = new Set(), pn = document.querySelector('.w7ga .pn'), look = () => { for (const e of pn.querySelectorAll('.v span,.k,.l,.hd b')) if (e.textContent && e.scrollWidth > e.clientWidth + 1) out.add(e.textContent); if (pn.scrollHeight > pn.clientHeight + 1) out.add('the list is too tall at ' + pn.querySelector('.bl').textContent); };
      look(); for (const r of [...pn.querySelectorAll('.rw')]) for (let i = 0; i < 8; i++) { r.querySelector('[data-dir="1"]').click(); await new Promise((f) => setTimeout(f, 50)); look(); } return [...out]; }); assert.deepEqual(cut, []); await shot('garage');
  });
  await test('a kart battle: the racers, the place, the tip and the keys stand apart at every HUD size, and none of it is in photo mode', async () => {
    await level([['start', [0, 0.1, -4]], ['terrain_block', [0, -1, 0], [20, 1, 20]], ['kart', [0, 0, -4]], ['kart_battle_controller', [0, 0, 0], [1, 1, 1], { mode: 'balloon', racers: 6 }]]);
    await ev(() => { const w = app.world, r = w.entities.find((e) => e.part?.type === 'kart'); w.player.pos.copy(r.pos); w.player.mount(r); }); await until(() => document.querySelectorAll('.kh .kh-row').length > 4);
    for (const z of [1.3, 1]) {
      await ev((k) => { const d = document.documentElement; if (k === 1) { delete d.dataset.tbHudScale; d.style.removeProperty('--tb-hud-scale'); } else { d.dataset.tbHudScale = k; d.style.setProperty('--tb-hud-scale', k); } app.resize(); }, z); await sleep(1200);
      const on = await ev(() => { const seen = [...document.querySelectorAll('.kh-row,.kh-pos b,.kh-hint,.hx-hint,.kh-coins,.kh-map')].filter((e) => e.checkVisibility({ checkOpacity: true, visibilityProperty: true })).map((e) => [e.className || 'place', e.getBoundingClientRect()]), out = seen.some((q) => /\bme\b/.test(q[0])) ? [] : ['you are not in the list']; seen.forEach(([n, a], i) => seen.slice(i + 1).forEach(([m, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) out.push(n + ' on ' + m); })); return out; }); assert.deepEqual(on, [], 'size ' + z);
    }
    const left = () => ev(() => [...document.querySelectorAll('#ui > *')].filter((e) => !e.classList.contains('tb-photo') && e.checkVisibility({ checkOpacity: true, visibilityProperty: true }) && e.innerText?.trim()).map((e) => e.className)); await ev(() => { app.pause.show(); app.pause.openPhoto(); }); await sleep(500); assert.deepEqual(await left(), []); await ev(() => { app.pause.photo.close(); app.pause.resume(); }); await sleep(400);
  });
  await test('HUD size reaches every play display, inside the main play screen or beside it', async () => {
    await level([['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], [8, 1, 8]]]);
    const units = []; for (let i = 0; i < 6 && !(await ev(() => !!document.querySelector('.tb-retryall'))); i++) { await ev(() => { if (app.pause.visible) app.pause.resume(); }); await sleep(800); await pg.keyboard.down('KeyR'); await sleep(1200); await pg.keyboard.up('KeyR'); } await until(() => document.querySelector('.tb-retryall')); /* a slow machine opens the pause menu of the level before late */ // the ring round the retry key stands beside the main play screen
    for (const z of [1, 1.3]) {
      await ev((k) => { const d = document.documentElement; if (k === 1) { delete d.dataset.tbHudScale; d.style.removeProperty('--tb-hud-scale'); } else { d.dataset.tbHudScale = k; d.style.setProperty('--tb-hud-scale', k); } app.resize(); }, z); await sleep(700);
      units.push(await ev(() => { const e = document.querySelector('.tb-retryall'); return [parseFloat(e.style.getPropertyValue('--u')), parseFloat(e.style.getPropertyValue('--u0'))]; }));
    }
    await ev(() => { const d = document.documentElement; delete d.dataset.tbHudScale; d.style.removeProperty('--tb-hud-scale'); app.resize(); });
    assert.ok(Math.abs(units[1][0] / units[0][0] - 1.3) < 0.01 && units[1][1] === units[0][1], `one unit is ${units[0]} and then ${units[1]}`);
  });
  assert.deepEqual(errors, []);
} catch (e) { offenders.push(String(e.stack || e).slice(0, 400)); }
await close(); finish({ name: 'handheldUi', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
