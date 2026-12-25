// Nothing from play is left on the screen in the editor, and a death leaves no old display behind. In the real game: a level that brings up
// many play displays, left by every way out: Backspace, the pause menu, the end of a level, a death, the middle of a death, a restart.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/leavingPlay.test.mjs [--dist DIR] [--shots DIR]
// A new kind of play display: add the piece that brings it up to PIECES (or show it in SHOW), and its class to EXPECT.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 800, height: 450 });
const offenders = []; let n = 0; const seen = new Set();
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 300)}`); log('  FAIL', name, e.message); } };
const PIECES = ['kart_item_box', 'circuit_start_gate', 'match_controller', 'volley_controller', 'volley_net', 'ath_long_jump', 'party_host', 'dogfight_raider', 'satchel_bench', 'style_gate', 'garage_nitro_tank', 'fusion_tome',
  'star_vacuum_field', 'volt_spam_popup', 'carni_key_keeper', 'tide_squid_inker', 'champ_arena_airpuck', 'pz_room', 'ch_start_gate', 'md_hud_counter', 'mv_gate'];
const EXPECT = ['kh', 'r2', 'm2', 'tb-suitall', 'sm-o2', 'sm-spam', 'sm-ink', 'sm-pie', 'mgp'];

await pg.evaluate((types) => {
  const L = app.editor.store.getLevel(), P = (type, pos, o = {}) => ({ id: 'lp_' + type, type, pos, yaw: 0, rot: 0, scale: [1, 1, 1], props: {}, ...o });
  const all = types.filter((t) => app.editor.deps.registry.getDef(t)); window.__missing = types.filter((t) => !all.includes(t));
  app.editor.store.load?.({ ...L, name: 'Leaving play', ext: {}, settings: { ...L.settings, killY: -30, timeLimit: 0, systems: Object.fromEntries(['kart', 'circuit', 'match', 'volley', 'athletics', 'quest', 'puzzle', 'challenge', 'mode', 'party', 'dogfight', 'crafting', 'garage', 'fusion', 'style'].map((k) => [k, { on: true, first: 'start' }])) }, parts: [P('block', [0, -1, 0], { scale: [80, 1, 80] }), P('start', [0, 0, 0]), ...all.map((t, i) => P(t, [Math.round(Math.cos(i / all.length * 6.283) * 26), 0, Math.round(Math.sin(i / all.length * 6.283) * 26)]))] });
  // what a person would see: something drawn, on the page, not transparent
  window.__seen = () => [...document.querySelectorAll('#ui > *, body > *:not(#ui):not(#app)')].filter((e) => {
    const o = { checkOpacity: true, checkVisibilityCSS: true }; if (!e.checkVisibility(o)) return false;
    return [e, ...e.querySelectorAll('*')].some((x) => {
      if (!x.checkVisibility(o)) return false;
      if (x.tagName === 'CANVAS') { if (!x.width || !x.height) return false; const g = x.getContext('2d'); if (!g) return true; const d = g.getImageData(0, 0, x.width, x.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) return true; return false; }
      if (x.closest('.hh-mirror') && !x.closest('.hh-keep')) return false; // the page below a drawing is itself unseen
      const r = x.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
      const c = getComputedStyle(x); return [...x.childNodes].some((t) => t.nodeType === 3 && /\S/.test(t.data)) || c.backgroundImage !== 'none' || !/, 0\)$|transparent/.test(c.backgroundColor);
    });
  }).map((e) => e.id || String(e.className).replace(/\b(hh-mirror|play-only|on|tight)\b/g, '').trim() || e.tagName);
}, PIECES);
await sleep(300);
const seenNow = () => pg.evaluate(() => __seen()), before = new Set(await seenNow());
const added = (l) => l.filter((x) => !before.has(x));
const play = async () => { await pg.evaluate(() => app.enterPlay()); await pg.waitForFunction(() => app.mode === 'play' && app.world && !app._playWait, { timeout: 60000 }); await sleep(500); };
// the displays that wait for something to happen
const SHOW = () => pg.evaluate(() => {
  const w = app.world, c = w.ctx, p = c.player, by = (t) => w.entities.find((e) => e.part?.type === t);
  p.giveSuit('springtail');
  c.kits.kart?.giveItem('gum_glob'); by('volt_spam_popup')?.onTouch(); c.rules?.startTimer?.({ name: 'Countdown', seconds: 90 });
  for (const id of ['tide_ink', 'carni_cream_pie']) { const e = c.combat.fire(id, { from: p.pos.clone().setY(30) }); e?.rec.onImpact(e, { entity: p, point: p.pos.clone() }, c); } // hit in the face
  const s = by('champ_arena_airpuck'); if (s) { const at = s.object3D.localToWorld(p.pos.clone().set(0, 0.1, s.reach()[2])); p.teleport(at); }
});
const show = async () => { await SHOW(); let l; for (let i = 0; i < 12; i++) { await sleep(250); l = await seenNow(); l.forEach((x) => seen.add(x.split(' ')[0])); if (['kh', 'tb-suitall', 'sm-spam', 'sm-pie'].every((q) => l.some((x) => x.startsWith(q)))) break; } return l; };
const die = async (wait = true) => { await pg.evaluate(() => { window.__rw = app.world.rewind.stats.rewinds; app.world.player.kill('test'); }); if (wait) { await pg.waitForFunction(() => app.world.rewind.stats.rewinds > __rw && !app.world.player.dead, { timeout: 30000 }); await sleep(500); } };
const once = async () => { const l = await pg.evaluate(() => [...document.querySelectorAll('.play-only')].map((e) => e.className.replace(/\b(hh-mirror|play-only|on|tight)\b/g, '').trim().split(' ')[0])); assert.deepEqual(l.filter((x, i) => x !== 'sm-pie' && l.indexOf(x) !== i), [], 'two of the same display'); };
// left: the moment play ends, and then what the owners themselves failed to take off (looked at with the last line of defence switched off)
const until = async (f, on = true) => { for (let i = 0; i < 20; i++) { if ((await seenNow()).some((x) => f.test(x)) === on) return true; await sleep(250); } return false; };
const gone = async (name) => {
  await pg.waitForFunction(() => app.mode === 'edit', { timeout: 30000 }); await sleep(120); assert.deepEqual(added(await seenNow()), [], 'on the screen in the editor');
  await sleep(1000); await pg.evaluate(() => { document.body.dataset.play = 'on'; }); await sleep(150); const left = added(await seenNow()).filter((x) => !/^(sm-(pie|ink)|stkt)/.test(x)); if (shots) await pg.screenshot({ path: `${shots}/${name}.png` }); // (a splash and a sticker message go by themselves)
  await pg.evaluate(() => { document.body.dataset.play = 'off'; }); assert.deepEqual(left, [], 'hidden only by the last line of defence');
};

try {
  await test('Backspace', async () => { await play(); await show(); if (shots) await pg.screenshot({ path: `${shots}/play.png` }); await pg.keyboard.press('Backspace'); await gone('backspace'); });
  await test('the displays this check is about did come up', async () => { log('    seen: ' + [...seen].join(' ')); assert.deepEqual(EXPECT.filter((x) => !seen.has(x)), []); });
  await test('a death takes every display back with it, and leaves only one of each', async () => {
    await play(); await show(); await die(); assert.ok(await until(/^(tb-suitall|sm-spam)/, false), 'still there after the death'); assert.deepEqual(await pg.evaluate(() => [...document.querySelectorAll('.kh-name')].filter((e) => e.textContent && e.checkVisibility()).map((e) => e.textContent)), [], 'the kart item is still shown'); await show(); await once(); await pg.keyboard.press('Backspace'); await gone('death');
  });
  await test('a checkpoint reached with the displays up: they come back right, once', async () => {
    await play(); await show(); await pg.evaluate(() => app.world.game.setCheckpoint(app.world.player.pos.clone(), 0)); await pg.waitForFunction(() => app.world.rewind.stats.captures > 1);
    await pg.evaluate(() => { app.world.ctx.race.playerRec.item = null; app.world.player.takeSuit(); }); assert.ok(await until(/^tb-suitall/, false));
    await die(); assert.ok(await until(/^tb-suitall/), 'the suit came back, its display did not'); assert.ok(await until(/^kh/), 'the kart item came back, its display did not'); assert.equal(await pg.evaluate(() => document.querySelector('.kh-name').textContent), 'Gum Glob'); await once(); await pg.keyboard.press('Backspace'); await gone('checkpoint');
  });
  await test('in the middle of a death', async () => { await play(); await show(); await die(false); await sleep(200); await pg.evaluate(() => app.leavePlay()); await gone('mid-death'); });
  await test('the pause menu, after a restart', async () => { await play(); await show(); await pg.evaluate(() => app.restartPlay()); await sleep(700); await show(); await once(); await pg.evaluate(() => app.pauseGame()); await sleep(400); await pg.evaluate(() => [...document.querySelectorAll('.pause button, .pause-b')].find((b) => /Back to editor/.test(b.textContent + b.ariaLabel)).click()); await gone('pause'); });
  await test('the end of a level', async () => { await play(); await show(); await pg.evaluate(() => app.world.game.win?.()); await sleep(1500); await pg.evaluate(() => { const b = [...document.querySelectorAll('.hud-win button')].find((x) => /editor/i.test(x.textContent + x.ariaLabel)); if (b) b.click(); else app.leavePlay(); }); await gone('win'); });
} catch (e) { offenders.push(String(e.message)); }
const missing = await pg.evaluate(() => __missing); if (missing.length) offenders.push('no such piece: ' + missing);
if (errors.length) offenders.push(...errors.slice(0, 5));
await close();
finish({ name: 'leavingPlay', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
