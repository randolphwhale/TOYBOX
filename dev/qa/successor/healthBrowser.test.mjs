// Lad's health in the real editor and game: the controls of a level and of a whole game, the number and the bar on his scarf, and damage
// numbers without RPG. The rules themselves: health.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/healthBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 800 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name, clip) => shots && pg.screenshot({ path: `${shots}/${name}.png`, clip }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const level = (settings, parts = []) => ({ version: 1, name: 'Health', settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.clearSelection(); }, level(...a)); await sleep(500); };
const play = async (...a) => { await load(...a); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world); await sleep(900); };
const pick = (sel, v) => ev(([s, x]) => { const e = [...document.querySelectorAll(s)].find((q) => q.getClientRects().length); if (!e) throw new Error('no ' + s); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]).then(() => sleep(300));
const mine = () => ev(() => app.store.getLevel().settings.health), hurt = (k = 1) => ev((x) => { const p = app.world.player; p.iframes = 0; p.hurt(x, { knockback: false }); }, k), said = () => ev(() => document.querySelector('.hud-hearts').getAttribute('aria-label'));
const drawn = () => ev(() => { const c = document.querySelector('.hud-hearts canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 235 && d[i + 1] > 225 && d[i + 2] > 190) k++; return k; }); // how much cream is on the scarf

try {
  for (const who of ['lad', 'lass']) for (const show of ['number', 'bar']) {
    await test(who + ' ' + show + ' 16 to 4', async () => {
      const l = level({ health: { show, max: 100, hit: 10 } });
      l.parts[0].props.who = who;
      await ev(x => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); }, l);
      await sleep(500); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.player && !app._playWait);
      await sleep(800);
      await ev(() => { const p = app.world.player; for (let i=0;i<8;i++) { p.iframes=0; p.hurt(1,{knockback:false,attacker:{isEnemy:true,part:{props:{$power:1.2}}}}); } });
      await until(() => app.world.ctx.game.health === 4 && app.world.player.model.mien === 'tired');
      await sleep(1300); await shot(who+'-'+show+'-four');
      await ev(() => app.world.ctx.game.heal(1));
      await until(() => app.world.ctx.game.health === 14 && app.world.player.model.mien !== 'tired');
      await sleep(700); await shot(who+'-'+show+'-healed');
    });
  }
  await test('a level: hearts, a number or a bar, each with its own amounts', async () => {
    await load({}); await ev(() => document.querySelector('[data-health=show]').scrollIntoView({ block: 'center' })); assert.equal(await mine(), undefined); await shot('editor-hearts');
    await pick('[data-health=show]', 'number'); assert.deepEqual(await mine(), { show: 'number', max: 100, hit: 10 }); await pick('[data-health=max]', '150'); await pick('[data-health=hit]', '12'); await pick('[data-health=show]', 'bar'); assert.deepEqual(await mine(), { show: 'bar', max: 150, hit: 12 }, 'number and bar share their amounts');
    assert.match(await ev(() => document.querySelector('[data-health=show]').closest('.tb-sec, section, div:has(.tb-row-note)').textContent), /out after 13 hits/); await ev(() => document.querySelector('[data-health=show]').scrollIntoView({ block: 'center' })); await shot('editor-bar');
    await pick('[data-health=show]', 'hearts'); assert.equal(await mine(), undefined, 'the usual hearts are not stored'); await ev(() => app.editor.history.undo()); assert.equal((await mine()).max, 150);
  });
  await test('Damage numbers are added from the list of systems, and bring no RPG', async () => {
    await load({}); assert.equal(await ev(() => !!document.querySelector('.sy-row[data-system=damage]')), false); await pick('.sy-add', 'damage'); assert.deepEqual(await ev(() => app.store.getLevel().settings.systems), { damage: { on: true } });
    await ev(() => document.querySelector('.sy-row[data-system=damage]').scrollIntoView({ block: 'center' })); await shot('editor-numbers'); assert.equal(await ev(() => document.querySelectorAll('.sy-row[data-system=damage] select').length), 0);
    await ev(() => document.querySelector('.sy-row[data-system=damage] .tb-toggle').click()); await sleep(300); assert.equal(await ev(() => app.store.getLevel().settings.systems?.damage?.on ?? false), false);
  });
  for (const show of ['hearts', 'number', 'bar']) await test(`play: ${show}`, async () => {
    await play(show === 'hearts' ? {} : { health: { show, max: 100, hit: 10 } }); const full = await drawn(); await shot(show + '-full', { x: 0, y: 0, width: 640, height: 400 }); await hurt(show === 'hearts' ? 1 : 3); await sleep(150); await shot(show + '-hit', { x: 0, y: 0, width: 640, height: 400 }); await sleep(900);
    assert.equal(await said(), show === 'hearts' ? '2 of 3 hearts' : '70 of 100 health'); if (show !== 'number') assert.ok((await drawn()) < full * 0.9, 'less cream than before'); await shot(show + '-less', { x: 0, y: 0, width: 640, height: 400 });
    await hurt(show === 'hearts' ? 1 : 6); await sleep(900); await shot(show + '-low'); assert.deepEqual(await ev(() => Object.keys(app.world.ctx.kits)), []);
  });
  await test('damage numbers pop from Lad and from an enemy, with hearts and with points', async () => {
    for (const [health, a, b] of [[undefined, '\u22121', '2'], [{ show: 'bar', max: 100, hit: 10 }, '\u221210', '20']]) {
      await play({ ...(health ? { health } : {}), systems: { damage: { on: true } } }, [['enemy_walker', [0, 0, 0], { $hp: 6 }]]);
      const got = await ev(() => { const W = app.world, D = app.hud.damage, e = W.entities.find((x) => x.part?.type === 'enemy_walker'); D.listen(); W.player.iframes = 0; W.player.hurt(1, { knockback: false }); e.invuln = 0; e.onHit({ kind: 'blunt', damage: 2, from: W.player }, W.ctx); W.game.heal(1); return D.list.map((x) => [x.look, x.text]); }); const spots = await ev(() => app.hud.damage.list.map((x) => x.lift)); assert.ok(spots[2] > spots[0], 'two from one place do not cover each other');
      assert.deepEqual(got, [['hurt', a], ['dealt', b], ['heal', a.replace('\u2212', '+')]]); await sleep(250); await shot('numbers-' + (health ? 'points' : 'hearts')); await sleep(1300); assert.equal(await ev(() => app.hud.damage.list.length), 0, 'they go away');
    }
    await play({}); assert.equal(await ev(() => { app.hud.damage.listen(); app.world.player.iframes = 0; app.world.player.hurt(1); return app.hud.damage.list.length + app.world.ctx.hitHooks.filter((x) => x.name === 'damageNumbers').length; }), 0, 'off unless asked for');
  });
  await test('the whole game, and a level of it that says otherwise', async () => {
    await ev(() => { if (app.mode === 'play') app.exitPlay(); const B = window.__tbGameBoard; B.newGame({ title: 'Health test' }); B.openGameBoard(app.editor); B.openSheet('settings'); }); await sleep(900);
    const opts = () => ev(() => window.__tbGameBoard.currentGame().options.health); await pick('.gb-td-right [data-health=show]', 'bar'); await pick('.gb-td-right [data-health=max]', '60'); assert.deepEqual(await opts(), { show: 'bar', max: 60, hit: 10 }); await ev(() => document.querySelector('.gb-td-right [data-health=show]').scrollIntoView({ block: 'center' })); await shot('game');
    await ev(() => { const B = window.__tbGameBoard; B.editLevel(Object.keys(B.currentGame().levels)[0]); }); await sleep(900); await ev(() => { window.__tbGameBoard.closeGameBoard(); app.editor.clearSelection(); }); await sleep(500);
    assert.equal(await ev(() => document.querySelector('[data-health=max]').value), '60', 'the level shows what the game says'); await pick('[data-health=show]', 'hearts'); assert.equal(await mine(), null, 'hearts here, whatever the game says'); await ev(() => document.querySelector('[data-health=show]').scrollIntoView({ block: 'center' })); await shot('level-of-game');
  });
} finally { await close(); }
finish({ name: 'healthBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
