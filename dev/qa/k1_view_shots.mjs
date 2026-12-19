// k1_view_shots: 1280x720 screenshots of the view kit in the real build: the side-scroller showcase (lane, look-ahead, layer door,
// wall-jump shaft, top-down courtyard zone, free-3D finale), the fixed-room dungeon (room shots, scroll transition, lock-in shutters,
// side-on well room), the two templates, the editor's 2D editing plane and the Level Settings View group.
// Usage: node dev/qa/k1_view_shots.mjs [--dist /tmp/k1_view/dist] [--out /tmp/k1_view/shots] [filter]
import fs from 'fs';
import path from 'path';
import { engine, openApp, sleep, opt, log, FILTER } from './lib.mjs';

const dist = opt('dist', '/tmp/k1_view/dist'); const out = opt('out', '/tmp/k1_view/shots'); fs.mkdirSync(out, { recursive: true });
await engine();
const { viewShowcase } = await import('../../src/parts/kit_view.js');
const { buildSideLevel, buildDungeonLevel } = await import('../../src/packs/heads/view.js');
const [SIDE, DUN] = viewShowcase();
let A; for (let i = 0; i < 3 && !A; i++) { try { A = await openApp(dist, { width: 1280, height: 720 }); } catch (e) { log('  launch retry: ' + e.message); } } const { pg } = A; pg.setDefaultTimeout(180000);
const errs = []; pg.on('pageerror', (e) => { errs.push(e.message); log('  [pageerror] ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')); });
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = async (name) => { await pg.screenshot({ path: path.join(out, name + '.png') }); log('  shot ' + name); };
const SLOW = +opt('slow', 2);
const want = (n) => !FILTER || n.includes(FILTER);
async function play(level) {
  await ev(() => { if (app.mode === 'play') app.exitPlay?.(); });
  await sleep(300);
  await ev((lvl) => app.editor.ui.loadShowcase({ franchise: 'meadow', level: lvl }), level); await sleep(400);
  await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.kits?.view, { timeout: 60000 }).catch(() => log('  play / kit never started'));
  await sleep(1200);
}
const state = () => ev(() => { const w = app.world, p = w.ctx.player, V = w.ctx.kits.view, c = w.camera.camera.position; return { ...V.state(), pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), cam: [c.x, c.y, c.z].map((v) => +v.toFixed(1)) }; });
async function step(name, pos, secs, setup = '', keys = []) {
  if (!want(name)) return;
  try {
    await ev((pos, setup) => { const w = app.world, p = w.ctx.player, V = w.ctx.kits.view; if (setup) new Function('V', 'w', 'p', setup)(V, w, p); if (pos) { p.teleport?.(pos); p.vel?.set?.(0, 0, 0); } }, pos, setup);
    for (const k of keys) await pg.keyboard.down(k);
    await sleep(secs * 1000 * SLOW);
    for (const k of keys) await pg.keyboard.up(k);
    log('  ' + name + ' ' + JSON.stringify(await state()));
    await shot(name);
  } catch (e) { log(`  ${name}: harness ${e.message}`); }
}

// ---------------------------------------------------------------- side-scroller showcase
await play(SIDE);
await step('01_side_start', null, 1.0);
await step('02_side_running', [20, 0.2, 0], 1.0, '', ['KeyD']);
await step('03_side_ledges', [44, 3.2, 0], 0.8, '', ['KeyD']);
await step('04_side_shaft', [72.8, 2.2, 0], 1.2);
await step('05_side_layer_door', [87.2, 8.2, 0], 1.0);
await step('06_side_back_layer', null, 1.4, 'V.setLayer(2)');
await step('07_side_courtyard_top', [128, 2.3, 0], 1.6);
await step('08_side_back_to_lane', [152, 2.3, 4], 1.4);
await step('09_side_finale_free', [178, 2.3, 0], 2.2);
// ---------------------------------------------------------------- fixed-room dungeon showcase
await play(DUN);
await step('10_dun_entry', null, 1.2);
await step('11_dun_sword', [-4.5, 0.2, 1], 1.0);
await step('12_dun_scroll_into_guard', [0, 0.2, 6.6], 0.35, '', ['KeyW']);
await step('13_dun_guard_locked', [0, 0.2, 13], 1.6);
await step('14_dun_guard_cleared', null, 1.6, 'for (const e of [...(V.room?.enemies || [])]) { try { e.die?.(); } catch (err) { e.dead = true; } }');
await step('15_dun_spike_gallery', [20, 0.2, 16], 1.6);
await step('16_dun_west_well_side', [-20, 0.2, 16], 2.0);
await step('17_dun_vault', [0, 0.2, 28], 1.6);
// ---------------------------------------------------------------- templates
if (want('18') || want('19')) {
  await play(buildSideLevel({})); await step('18_tpl_side', [26, 0.2, 0], 1.0, '', ['KeyD']);
  await play(buildDungeonLevel({})); await step('19_tpl_dungeon_aim', [-2, 0.2, 14], 1.2, 'w.ctx.player.loadout?.eq?.give?.("gear_base_wooden_sword")', ['ArrowLeft']);
}
// ---------------------------------------------------------------- editor: 2D plane + Level Settings View group
if (want('20') || want('21')) {
  await ev(() => { if (app.mode === 'play') app.exitPlay?.(); }); await sleep(800);
  await ev((lvl) => app.editor.ui.loadShowcase({ franchise: 'meadow', level: lvl }), SIDE); await sleep(800);
  await ev(() => { app.editor.setSelection?.([]); app.editor.ui.refreshAll?.(); }); await sleep(400);
  if (want('20')) {
    // the View group is in the Level Settings (props panel with nothing selected): scroll it into view
    await ev(() => { const s = [...document.querySelectorAll('.tb-sec-title')].find((e) => e.textContent.trim() === 'View'); s?.scrollIntoView?.({ block: 'center' }); });
    await sleep(400); await shot('20_editor_view_settings');
  }
  if (want('21')) {
    // through the command palette (Ctrl+K), as a maker would
    await pg.mouse.move(640, 360); await pg.keyboard.down('Control'); await pg.keyboard.press('KeyK'); await pg.keyboard.up('Control'); await sleep(500);
    await pg.keyboard.type('2D editing plane', { delay: 20 }); await sleep(400); await pg.keyboard.press('Enter');
    const ok = await pg.waitForFunction(() => app.editor.camera.fov < 30, { timeout: 20000 }).then(() => true).catch(() => false);
    await sleep(1600); await shot('21_editor_2d_plane');
    log('  2D plane ' + JSON.stringify(await ev(() => ({ fov: app.editor.camera.fov, yaw: +app.editor.cam.yaw.toFixed(2), pitch: +app.editor.cam.pitch.toFixed(2), ok: true }))) + ' ' + ok);
  }
}
log('page errors: ' + errs.length + ' console errors: ' + (A.errors || []).length); for (const e of (A.errors || []).slice(0, 12)) log('   ' + e);
await A.close?.(); process.exit(0);
