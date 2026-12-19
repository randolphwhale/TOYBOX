// Stream V1-10. Real-build screenshots of the clockwork course enemies, territory and parade (1280x720).
//   node dev/qa/v1_ai.shots.mjs [--dist /tmp/v110/dist] [--out /tmp/v110/shots]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, log } from './lib.mjs';

const dist = opt('dist', '/tmp/v110/dist'), out = opt('out', '/tmp/v110/shots');
fs.mkdirSync(out, { recursive: true });
const P = (id, type, pos, props = {}, yaw = 0, scale = [1, 1, 1]) => ({ id, type, pos, yaw, rot: 0, scale, props });
const level = { version: 1, name: 'Clockwork Course', settings: { sky: 'day', killY: -30 }, parts: [
  P('g', 'block', [0, -1, 0], {}, 0, [40, 1, 40]), P('s', 'start', [0, 0, -14], {}),
  // lane A: pacers and gates
  P('a1', 'cw_trundle', [-12, 0, -6], { range: 6 }), P('a2', 'cw_sidler', [-6, 0, -4], {}), P('a3', 'cw_ramrail', [-2, 0, -8], { range: 8 }, 0),
  P('a4', 'cw_boxstep', [4, 0, -8], {}), P('a5', 'cw_pogopod', [8, 0, -6], {}), P('a6', 'cw_popper', [11, 0, -6], { phase: 0.3 }),
  // lane B: platforms, bounce pads and orbiters
  P('blk', 'block', [-10, 0, 6], {}, 0, [2, 1, 2]), P('b1', 'cw_hemcrawler', [-10, 2, 6], {}),
  P('b2', 'cw_whirligig', [-3, 0, 6], {}), P('b3', 'cw_carousel', [4, 0, 6], { count: 5 }), P('b4', 'cw_slamjack', [10, 0, 4], {}),
  P('c1', 'cw_leapfrog', [-14, 0, 12], {}, 90), P('c2', 'cw_bounder', [-4, 0, 14], {}, 90), P('c3', 'cw_stackaroo', [8, 0, 12], {}, 90), P('c4', 'cw_dozer', [14, 0, 12], {}, 180),
  P('c5', 'cw_conga', [-14, 0, 18], { shape: 'line', length: 12 }, 90), P('c6', 'cw_rollstone_chute', [6, 0, 18], { length: 10 }, 90),
  P('t', 'territory', [16, 0, -2], { name: 'camp' }), P('te', 'enemy_walker', [16, 0, -2], {}),
  P('f', 'formation', [-16, 0, 0], { enemy: 'enemy_spiky', count: 4, shape: 'circle', radius: 3 }),
] };
const gallery = process.argv.includes('--gallery');
if (gallery) { // one enemy per bay, 12 m apart, each viewed from 6 m in front
  const ids = ['cw_trundle', 'cw_hemcrawler', 'cw_boxstep', 'cw_conga', 'cw_sidler', 'cw_ramrail', 'cw_whirligig', 'cw_rollstone_chute', 'cw_dozer', 'cw_pogopod', 'cw_leapfrog', 'cw_stackaroo', 'cw_popper', 'cw_slamjack', 'cw_bounder', 'cw_carousel'];
  level.parts = [P('g', 'block', [0, -1, 0], {}, 0, [60, 1, 60]), P('s', 'start', [0, 0, -40], {})];
  ids.forEach((id, i) => { const x = -42 + (i % 8) * 12, z = i < 8 ? -10 : 20; if (id === 'cw_hemcrawler') level.parts.push(P('hb', 'block', [x, 0, z], {}, 0, [1.5, 1, 1])); level.parts.push(P('e' + i, id, [x, id === 'cw_hemcrawler' ? 2 : 0, z], id === 'cw_conga' || id === 'cw_rollstone_chute' ? { length: 8 } : {}, id === 'cw_sidler' ? 180 : 0)); });
  level.gallery = ids;
}
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
await pg.evaluate((L) => { window.app.editor.replaceLevel(L, 'v1ai'); }, level);
await sleep(1500);
await pg.evaluate(() => { const ed = window.app.editor; try { ed.cam?.frameAll?.() || ed.frameAll?.(); } catch (e) {} });
await sleep(800);
await pg.screenshot({ path: path.join(out, '0_editor.png') });
await pg.evaluate(() => window.app.enterPlay());
await sleep(2500);
const views = gallery ? level.gallery.map((id, i) => ['g' + String(i).padStart(2, '0') + '_' + id, [-42 + (i % 8) * 12 + 2.5, 0, (i < 8 ? -10 : 20) - 7], 0.35]) : [['1_laneA', [0, 0, -15], 0], ['2_laneB', [0, 0, -2], 0], ['3_laneC', [0, 0, 4], 0], ['4_parade', [-16, 0, -8], 0], ['5_camp', [16, 0, -10], 0]];
for (const [name, pos, yaw] of views) {
  await pg.evaluate((pos, yaw) => { const w = window.app.world; const p = w.player; p.pos.set(pos[0], pos[1], pos[2]); p.vel?.set?.(0, 0, 0); p.yaw = yaw; try { w.camera?.snapBehind?.(); } catch (e) {} }, pos, yaw);
  await sleep(gallery ? 2200 : 1400);
  await pg.screenshot({ path: path.join(out, name + '.png') });
}
const info = await pg.evaluate(() => { const w = window.app.world; return { ents: w.entities.length, cw: w.entities.filter((e) => e.isClockwork).length, t: w.ctx.time }; });
log(JSON.stringify(info), 'errors:', JSON.stringify(app.errors.slice(0, 8)));
await app.close();
