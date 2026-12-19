// V2-01 (Editor core). 1280x720 screenshots of the editor core features in the real build, for a human (and me) to look at.
//   node dev/qa/v2_core.shots.mjs [--dist /tmp/v2-01/dist] [--out /tmp/v2-01/shots]
import fs from 'fs';
import { openApp, sleep, opt, log } from './lib.mjs';
const dist = opt('dist', process.env.QA_DIST || '/tmp/v2-01/dist'); const outDir = opt('out', '/tmp/v2-01/shots'); fs.mkdirSync(outDir, { recursive: true });
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A; await sleep(500);
const shot = async (n) => { await sleep(350); await pg.screenshot({ path: `${outDir}/${n}.png` }); log('shot', n); };
await pg.evaluate(() => {
  const ed = app.editor; const P = (id, type, pos, props = {}, extra = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...extra });
  ed.store.load({ version: 1, name: 'Core shots', settings: { sky: 'day', killY: -30 }, parts: [
    P('g1', 'grass_block', [0, 0, 0], {}, { scale: [30, 1, 30] }), P('st', 'start', [0, 1, -12]),
    ...[0, 1, 2, 3, 4].map((i) => P('c' + i, 'coin', [-4 + i * 2, 1.5, -2])),
    P('m1', 'block', [-8, 3, 2], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 8]], speed: 3 } }),
    P('m2', 'block', [6, 3, 4], { $motion: { kind: 'orbit', radius: 3, period: 6 } }),
    P('m3', 'block', [0, 4, 8], { $motion: { kind: 'path', pts: [[0, 0, 0], [4, 0, 0], [4, 1, 4], [0, 0, 4]], closed: true, speed: 2 } }),
    P('e1', 'enemy_walker', [-4, 1, 6], { $ai: { mode: 'pace', range: 3, speed: 2 } }),
    P('e2', 'enemy_walker', [4, 1, -6], { $ai: { mode: 'circle', radius: 2, period: 4 } }),
    P('b1', 'block', [8, 1, -4]), P('b2', 'block', [10, 1, -4]), P('b3', 'block', [9, 2, -2]),
  ] });
  ed.history.clear(); ed.cam.goalTarget.set(0, 1, 2); ed.cam.goalDist = 24; ed.cam.snap();
});
await sleep(800);
// 1. preview mid-motion
await pg.evaluate(() => { const ed = app.editor; ed.setPreview(true); ed.scrubPreview(2.2); ed.previewPlayPause(); });
await shot('core_preview');
await pg.evaluate(() => app.editor.setPreview(false));
// 2. group badge + rename popover
await pg.evaluate(() => { const ed = app.editor; ed.setSelection(['c0', 'c1', 'c2', 'c3', 'c4']); ed.groupSelection({ forceNew: true }); ed.cam.goalTarget.set(0, 1.5, -2); ed.cam.goalDist = 14; ed.cam.snap(); });
await shot('core_group_rename');
await pg.evaluate(() => { app.editor.closeCorePop(); });
await shot('core_group_badge');
// 3. outliner
await pg.evaluate(() => { const ed = app.editor; ed.setSelection([]); ed.ui.openPanel?.('outliner'); ed.cam.goalTarget.set(0, 1, 2); ed.cam.goalDist = 24; ed.cam.snap(); });
await shot('core_outliner');
await pg.evaluate(() => { app.editor.ui.closePanel?.('outliner') ?? app.editor.ui.togglePanel?.('outliner'); });
// 4. multi-select scale box
await pg.evaluate(() => { const ed = app.editor; ed.setSelection(['b1', 'b2', 'b3']); ed.setGizmoMode('scale'); ed.cam.goalTarget.set(9, 1.5, -3); ed.cam.goalDist = 11; ed.cam.snap(); });
await shot('core_scale_box');
// 5. motion routes + beads for a selected mover
await pg.evaluate(() => { const ed = app.editor; ed.setGizmoMode('translate'); ed.setSelection(['m3', 'e1']); ed.cam.goalTarget.set(0, 2, 6); ed.cam.goalDist = 18; ed.cam.snap(); });
await shot('core_routes');
await pg.evaluate(() => { const ed = app.editor; ed.setSelection(['m3']); ed.cam.goalTarget.set(2, 3.5, 10); ed.cam.goalDist = 12; ed.cam.snap(); });
await shot('core_route_m3');
await pg.evaluate(() => { const ed = app.editor; ed.setSelection(['e1']); ed.cam.goalTarget.set(-4, 1, 6); ed.cam.goalDist = 11; ed.cam.snap(); });
await shot('core_route_ai');
log(A.errors.length ? A.errors.join('\n') : 'no page errors');
await A.close();
