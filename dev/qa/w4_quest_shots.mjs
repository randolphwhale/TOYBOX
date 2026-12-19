// w4_quest_shots: 1280x720 screenshots of "The Lanternroot Depths" in the real build: gates, HUD, side view, map
// screen, warp menu and the editor's Quest panel (wizard + Reachability doctor).
// Usage: node dev/qa/w4_quest_shots.mjs [--dist /tmp/w4_quest/dist] [--out /tmp/w4_quest/shots] [filter]
import fs from 'fs';
import path from 'path';
import { engine, openApp, sleep, opt, log, FILTER } from './lib.mjs';

const dist = opt('dist', '/tmp/w4_quest/dist'); const out = opt('out', '/tmp/w4_quest/shots'); fs.mkdirSync(out, { recursive: true });
await engine();
const { questShowcase } = await import('../../src/parts/kit_quest.js');
const LEVEL = questShowcase();
let A; for (let i = 0; i < 3 && !A; i++) { try { A = await openApp(dist, { width: 1280, height: 720 }); } catch (e) { log('  launch retry: ' + e.message); } } const { pg } = A; pg.setDefaultTimeout(180000);
pg.on('pageerror', (e) => log('  [pageerror] ' + (e.stack || e.message).split('\n').slice(0, 5).join(' | ')));
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = async (name) => { await pg.screenshot({ path: path.join(out, name + '.png') }); log('  shot ' + name); };
const SLOW = +opt('slow', 2); // headless swiftshader runs well under 60 fps: give the camera blends time
const want = (n) => !FILTER || n.includes(FILTER);

await ev((lvl) => app.editor.ui.loadShowcase({ franchise: 'meadow', level: lvl }), LEVEL);
await sleep(400);
await ev(() => app.editor.play());
await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.kits?.quest, { timeout: 60000 }).catch(() => log('  play / kit never started'));
await sleep(1500);
// [name, pos, yawDeg, secs, setup(Q) source]
const PLAN = [
  ['01_hub_start', null, null, 1.5, ''],
  ['02_bramble_gate', [0, 1, 12], 0, 1.6, ''],
  ['03_rootwell_shrine', [-44, 5.6, 0], -90, 1.6, ''],
  ['04_shrine_gained', [-52.6, 5.6, 0], -90, 1.0, ''],
  ['05_cinder_sideview', [0, 1, 33], 0, 3.5, 'Q.grant("double_jump",{silent:true});'],
  ['06_crack_floor', [8, 1, 3], 0, 1.4, ''],
  ['07_gallery_rush_panel', [-4, -13, 2], -90, 1.6, ''],
  ['08_sump_undertow', [12, -13, -15], 180, 1.6, ''],
  ['09_grotto', [12, -13, -32], 180, 1.6, 'Q.grant("swim",{silent:true});'],
  ['10_chasm_anchors', [0, 1, 68], 0, 1.6, 'Q.grant("grapple",{silent:true});'],
  ['11_boss_arena', [0, 1, 103], 0, 1.8, ''],
  ['12_kingseal', [12, 1, 0], 90, 1.4, ''],
  ['13_skyreach_hidden', [30, 1, 0], 90, 2.0, 'Q.bossDown("Hollow King"); Q.grant("reveal");'],
];
for (const [name, pos, yaw, secs, setup] of PLAN) {
  if (!want(name)) continue;
  try {
    await ev((pos, yaw, setup) => {
      const w = app.world, p = w.ctx.player, Q = w.ctx.kits.quest;
      if (setup) new Function('Q', 'w', setup)(Q, w);
      if (pos) { p.teleport?.(pos); if (yaw != null) { p.yaw = (yaw * Math.PI) / 180; p.facing = p.yaw; if (w.camera) w.camera.yaw = p.yaw; } }
    }, pos, yaw, setup);
    await sleep(secs * 1000 * SLOW);
    const st = await ev(() => { const w = app.world, p = w.ctx.player, c = w.camera, Q = w.ctx.kits.quest; const cp = c.camera?.position; return { room: Q.room?.name, pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), camYaw: +(c.yaw ?? 0).toFixed(2), cam: cp ? [cp.x, cp.y, cp.z].map((v) => +v.toFixed(1)) : null, lane: !!c.lane }; });
    log('  ' + name + ' ' + JSON.stringify(st));
    await shot(name);
  } catch (e) { log(`  ${name}: harness ${e.message}`); }
}
// map screen with some progress, then the warp menu
if (want('14_map')) {
  await ev(() => { const Q = app.world.ctx.kits.quest; for (const id of ['double_jump', 'ground_pound', 'dash']) Q.grant(id, { silent: true }); Q.giveItem('root_key', 1, { silent: true }); Q.openMap(); });
  await sleep(900); await shot('14_map');
  await pg.keyboard.press('KeyQ'); await sleep(300); await pg.keyboard.press('ArrowRight'); await sleep(300); await shot('15_map_zoom_nav');
  await pg.keyboard.press('Escape'); await sleep(500);
  const st = await ev(() => ({ open: !!document.querySelector('.mvq-map'), paused: !!app.world?.paused }));
  log('  map closed by Escape: ' + JSON.stringify(st));
}
if (want('16_warp')) {
  await ev(() => { const Q = app.world.ctx.kits.quest; for (const m of Q.markers.filter((m) => m.kind === 'warp')) Q.findWarp(m.id); Q.openWarps(); });
  await sleep(700); await shot('16_warp'); await pg.keyboard.press('Escape'); await sleep(400);
}
// editor: the Quest panel
if (want('17_editor')) {
  await ev(() => { if (app.mode === 'play') app.exitPlay(); }); await sleep(1200);
  await ev(() => app.editor.ui.openPanel?.('quest')); await sleep(1500); await shot('17_editor_wizard');
  await ev(() => { const b = [...document.querySelectorAll('button')].find((x) => /doctor/i.test(x.textContent)); b?.click(); }); await sleep(800); await shot('18_editor_doctor');
  await ev(() => { const b = [...document.querySelectorAll('button')].find((x) => /^\s*Abilities\s*$/i.test(x.textContent)); b?.click(); }); await sleep(600); await shot('19_editor_abilities');
}
log('errors: ' + A.errors.length); for (const e of A.errors.slice(0, 10)) log('  ' + e);
await A.close();
