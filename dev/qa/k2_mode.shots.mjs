// k2_mode shots: 1280x720 screenshots of the mode kit in the real build: the four showcases in play (intro banner + count-in, HUD
// widgets, waves, scoring pops), the results card (win and lose, keyboard focus), the Level Settings "How to win / lose" card and the
// HUD layout panel (keyboard nudge + anchor).
// Usage: node dev/qa/k2_mode.shots.mjs [--dist /tmp/k2_mode/dist] [--out /tmp/k2_mode/shots] [filter]
import fs from 'fs';
import path from 'path';
import { engine, openApp, sleep, opt, log, FILTER } from './lib.mjs';

const dist = opt('dist', '/tmp/k2_mode/dist'); const out = opt('out', '/tmp/k2_mode/shots'); fs.mkdirSync(out, { recursive: true });
await engine();
const K = await import('../../src/parts/kit_mode.js');
const [ARENA, SPORTS, SCORE, TYCOON] = K.modeShowcase();
let A; for (let i = 0; i < 3 && !A; i++) { try { A = await openApp(dist, { width: 1280, height: 720 }); } catch (e) { log('  launch retry: ' + e.message); } } const { pg } = A; pg.setDefaultTimeout(180000);
pg.on('pageerror', (e) => log('  [pageerror] ' + (e.stack || e.message).split('\n').slice(0, 5).join(' | ')));
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = async (name) => { await pg.screenshot({ path: path.join(out, name + '.png') }); log('  shot ' + name); };
const want = (n) => !FILTER || n.includes(FILTER);
const state = () => ev(() => { const M = app.world?.ctx?.kits?.mode; return M && { st: M.state, clock: +M.clock.toFixed(1), score: M.score(), lives: M.V.get('Lives'), wave: M.V.get('Wave'), hud: document.querySelectorAll('.md-hud .md-w').length }; });
async function edit(level) {
  await ev(() => { if (app.mode === 'play') app.exitPlay(); }); await sleep(700);
  await ev((lvl) => app.editor.ui.loadShowcase({ franchise: 'meadow', level: lvl }), level); await sleep(600);
}
async function play(level) {
  await edit(level);
  await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.kits?.mode, { timeout: 90000 }).catch(() => log('  play / kit never started'));
}
const until = (clock, ms = 120000) => pg.waitForFunction((c) => { const M = app.world?.ctx?.kits?.mode; return M && (M.running || M.over) && M.clock >= c; }, { timeout: ms }, clock).catch(() => log('  (clock ' + clock + ' not reached)'));
const tp = (x, y, z, yaw = 0) => ev((x, y, z, yaw) => { const w = app.world; w.ctx.player.teleport([x, y, z], yaw); if (w.camera) w.camera.yaw = yaw; }, x, y, z, yaw);

if (want('arena') || want('0')) {
  await play(ARENA); await sleep(700); await shot('01_arena_intro'); log('  ' + JSON.stringify(await state()));
  await sleep(1300); await shot('02_arena_countdown');
  await until(16); await tp(0, 1.2, -1, 0); await until(18); log('  ' + JSON.stringify(await state())); await shot('03_arena_wave');
  if (want('arena_lose') || !FILTER || want('arena')) { await ev(() => app.world.ctx.kits.mode.endGame(false, 'The Core fell!')); await sleep(900); await shot('04_results_lose'); log('  focus: ' + await ev(() => document.querySelector('.md-res .tb-navfocus')?.textContent)); }
}
if (want('sports') || want('1')) {
  await play(SPORTS); await until(0.5); await tp(0, 1.2, -12, 0); await until(1.5);
  await ev(() => { const M = app.world.ctx.kits.mode; M.addScore(1, { pos: app.world.ctx.player.pos.clone() }); }); await sleep(250); await shot('10_sports_play'); log('  ' + JSON.stringify(await state()));
  await ev(() => { const w = app.world; const net = [...w.ctx.kits.mode.entities].find((e) => e.shape === 'net'); const b = w.ctx.entities.find((e) => e.part?.type === 'sport_ball'); b.pos.set(net.pos.x, 1.6, net.pos.z + 1.2); b.body?.vel.set(0, 0, 0); }); await sleep(200);
  await tp(0, 1.2, 12, 0); await sleep(500); await shot('11_sports_goal');
}
if (want('score') || want('2')) {
  await play(SCORE); await until(0.5); await tp(0, 1.2, -4.5, 0); await until(4); log('  ' + JSON.stringify(await state())); await shot('20_score_attack');
  await ev(() => { const M = app.world.ctx.kits.mode; for (let i = 0; i < 4; i++) M.addScore(15); M.stats.beats.perfect = 12; M.stats.beats.good = 5; M.stats.beats.miss = 3; M.V.set('Score', 640); }); await sleep(600);
  await ev(() => app.world.ctx.kits.mode.finish(true, "Time's up!")); await sleep(900); await shot('21_results_medal');
}
if (want('tycoon') || want('3')) {
  await play(TYCOON); await until(0.5); await ev(() => app.world.ctx.kits.mode.V.set('Gold', 120)); await tp(-11, 1.2, -3.6, Math.PI); await until(2.5); log('  ' + JSON.stringify(await state())); await shot('30_tycoon_station');
  await pg.keyboard.press('KeyE'); await sleep(900); await shot('31_tycoon_bought');
  await until(12); await tp(-9, 1.2, 1, 0.7); await until(14); await shot('32_tycoon_patch');
  await ev(() => { const M = app.world.ctx.kits.mode; M.V.set('Gold', 520); M.addScore(0); M.checkScore(); }); await sleep(1000); await shot('33_results_win');
  log('  focus: ' + await ev(() => document.querySelector('.md-res .tb-navfocus')?.textContent));
  await pg.keyboard.press('ArrowRight'); await sleep(400); await shot('34_results_keyboard');
}
if (want('editor') || want('4')) {
  await edit(ARENA); await ev(() => { app.editor.clearSelection?.(); app.editor.ui?.schedulePanel?.(); }); await sleep(1500);
  await ev(() => { const c = document.querySelector('.md-card'); c?.scrollIntoView({ block: 'start' }); }); await sleep(600); await shot('40_card_arena');
  await ev(() => { const b = [...document.querySelectorAll('.md-card .presets button')].find((x) => /Versus/.test(x.textContent)); b?.click(); }); await sleep(1200);
  await ev(() => { document.querySelector('.md-card')?.scrollIntoView({ block: 'start' }); }); await sleep(400); await shot('41_card_versus');
  await ev(() => app.editor.undo?.() ?? app.editor.history?.undo?.(app.editor.store)); await sleep(500);
  await ev(() => app.editor.ui.openPanel('hudlayout')); await sleep(3000); await shot('42_hud_layout');
  await ev(() => document.querySelector('.md-lay .scr')?.focus()); await pg.keyboard.press('Tab'); await pg.keyboard.press('Tab'); await sleep(200);
  for (let i = 0; i < 5; i++) await pg.keyboard.press('ArrowDown', { delay: 20 }); await pg.keyboard.down('Shift'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.up('Shift');
  await pg.keyboard.press('Digit5'); await sleep(700); await shot('43_hud_layout_keyboard');
  log('  layout: ' + JSON.stringify(await ev(() => { const v = document.querySelector('.md-lay')?.parentElement?.__view; const id = v?.selected; const p = app.editor.store.get(id); return p && { type: p.type, anchor: p.props.anchor, x: p.props.x, y: p.props.y }; })));
  // mouse drag a widget toward the bottom right
  const box = await ev(() => { const r = [...document.querySelectorAll('.md-lay .wid')].at(-1)?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (box) { await pg.mouse.move(box.x, box.y); await pg.mouse.down(); await pg.mouse.move(box.x + 140, box.y + 120, { steps: 8 }); await pg.mouse.up(); await sleep(600); await shot('44_hud_layout_drag'); }
}
log('errors: ' + A.errors.length); for (const e of A.errors.slice(0, 12)) log('  ' + e);
await A.close();
