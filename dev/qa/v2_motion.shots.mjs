// V2-04 Motion tool: real-build check of the Motion tool + panel + path widget with real mouse input at 1280x720.
// Builds to /tmp/V2-04/dist (never dist/). If the tree does not build because of another stream's file, build from a copy:
//   node dev/qa/v2_motion.shots.mjs --build [--copy /tmp/V2-04/copy]   (owned files are synced into the copy first)
// Screenshots go to /tmp/V2-04/shots. Exit code 1 when a check fails.
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { openApp, sleep, flag, log, ROOT } from './lib.mjs';
const OUT = '/tmp/V2-04/shots'; fs.mkdirSync(OUT, { recursive: true });
const dist = '/tmp/V2-04/dist';
const ci = process.argv.indexOf('--copy'); const COPY = ci > 0 ? process.argv[ci + 1] : null;
const OWNED = ['src/editor/tools/motionTool.js', 'src/editor/tools/pathWidget.js', 'src/editor/panels/motionPanel.js', 'src/parts/contraptions.js'];
if (flag('build') || !fs.existsSync(dist + '/index.html')) {
  const build = (cwd) => execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
  try { build(ROOT); } catch (e) {
    if (!COPY) throw e;
    log('live tree does not build: building the copy at ' + COPY + ' with this stream\'s files synced in');
    for (const f of OWNED) fs.copyFileSync(path.join(ROOT, f), path.join(COPY, f)); build(COPY);
  }
}
const P = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props });
const LEVEL = {
  version: 1, name: 'Motion Tool Demo', settings: { killY: -30, sky: 'day' },
  parts: [
    P('s', 'start', [-8, 0.2, -8]),
    P('g1', 'ground_slab', [0, -1, 0], {}, { scale: [6, 1, 6] }),
    P('plat', 'grass_block', [-6, 0, 0]),
    P('coin', 'coin', [0, 1.2, -4]),
    P('walker', 'enemy_walker', [5, 0, -5]),
    P('spk', 'spikes', [4, 0, 4]),
    P('old', 'moving_platform', [-10, 2, 6], { offset: [6, 0, 0] }),
  ],
};
let failN = 0; const check = (c, name, info = '') => { log((c ? '  PASS ' : '  FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!c) failN++; };
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg, errors } = app;
const spec = (id) => pg.evaluate((id) => { const p = app.editor.store.getLevel().parts.find((q) => q.id === id); return p?.props?.$motion || null; }, id);
// screen point of a world position (or a part's position)
const scr = (w) => pg.evaluate((w) => {
  const ed = app.editor; const r = ed.canvas.getBoundingClientRect();
  const ent = typeof w === 'string' ? ed.scene3d.entries.get(w) : null; const v = (ent ? ent.holder.position : ed.camera.position).clone();
  if (!ent) v.set(w[0], w[1], w[2]); else v.y += 0.4;
  v.project(ed.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
}, w);
const click = async (xy) => { await pg.mouse.move(xy[0], xy[1]); await sleep(60); await pg.mouse.down(); await sleep(40); await pg.mouse.up(); await sleep(120); };
const drag = async (a, b, steps = 14) => { await pg.mouse.move(a[0], a[1]); await sleep(60); await pg.mouse.down(); for (let i = 1; i <= steps; i++) { await pg.mouse.move(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps); await sleep(16); } await pg.mouse.up(); await sleep(200); };
const clickText = (re, scope = 'body') => pg.evaluate((src, scope) => { const rx = new RegExp(src, 'i'); const el = [...document.querySelectorAll(scope + ' button, ' + scope + ' [role=button]')].find((b) => rx.test(b.textContent.trim()) && b.getClientRects().length > 0); if (el) { el.click(); return true; } return false; }, re.source, scope);
const shot = async (n) => { await sleep(350); await pg.screenshot({ path: `${OUT}/${n}.png` }); };
try {
  await pg.evaluate((lvl) => { app.store.load(structuredClone(lvl)); }, LEVEL);
  await sleep(900);
  await pg.evaluate(() => { const c = app.editor.cam; c.target.set(-1, 0, 0); c.goalTarget.set(-1, 0, 0); c.dist = c.goalDist = 26; });
  await sleep(700);
  const hasTool = await pg.evaluate(async () => { for (let i = 0; i < 50 && !app.editor.motion; i++) await new Promise((r) => setTimeout(r, 100)); return !!app.editor.motion; });
  check(hasTool, 'motion controller installed on the editor');
  // 1. select the block, M -> Motion tool + tab with presets
  await pg.evaluate(() => { app.editor.setSelection(['plat']); });
  await pg.keyboard.press('m'); await sleep(500);
  const tool = await pg.evaluate(() => app.editor.tool);
  const panelUp = await pg.evaluate(() => !!app.editor.ui.panelOpen?.('motion'));
  check(tool === 'motion' && panelUp, 'M opens the Motion tool and its tab', `tool ${tool}, panel ${panelUp}`);
  await shot('01_presets');
  // 2. drag from the block to a spot 6 m away = back and forth
  const a = await scr('plat'); const b = await scr([-6, 0.2, 6]);
  await drag(a, b, 18);
  const s1 = await spec('plat');
  check(s1?.kind === 'line' && Math.hypot(...s1.pts[1]) > 3, 'drag a still part = back-and-forth line', JSON.stringify(s1?.pts));
  await shot('02_line_drag');
  // 3. preview with Space
  const wasPlaying = await pg.evaluate(() => !!app.editor.preview?.playing);
  await pg.keyboard.press('Space'); await sleep(200);
  const nowPlaying = await pg.evaluate(() => !!app.editor.preview?.playing);
  check(wasPlaying !== nowPlaying, 'Space toggles the preview', `${wasPlaying} -> ${nowPlaying}`);
  if (!nowPlaying) await pg.keyboard.press('Space');
  await pg.evaluate(() => { const ed = app.editor; if (ed.scrubPreview) { ed.scrubPreview(1.6); ed.preview.playing = false; } else ed.preview.seek(1.6); }); await sleep(500);
  const moved = await pg.evaluate(() => { const e = app.editor.scene3d.entries.get('plat'); return [e.holder.position.x, e.holder.position.z]; });
  check(Math.abs(moved[1]) > 0.2, 'Space previews: the block moves in the editor', moved.map((x) => x.toFixed(2)).join(','));
  await shot('03_preview');
  await pg.evaluate(() => { const ed = app.editor; if (ed.setPreview) ed.setPreview(false); else ed.preview.reset(); }); await sleep(200);
  // 4. coin -> Orbit preset card
  await pg.evaluate(() => { app.editor.setSelection(['coin']); }); await sleep(500);
  const orbitOk = await clickText(/^Orbit/);
  await sleep(400); const s2 = await spec('coin');
  check(orbitOk && s2?.kind === 'orbit', 'coin + Orbit preset card', JSON.stringify(s2));
  await shot('04_orbit');
  // 5. walker: click points on the ground to draw a path, Enter to finish
  await pg.evaluate(() => { app.editor.setSelection(['walker']); }); await sleep(400);
  for (const q of [[9, 0, -5], [9, 0, 0], [5, 0, 1]]) await click(await scr(q));
  await sleep(200); await shot('05_drawing');
  await pg.keyboard.press('Enter'); await sleep(500);
  const s3 = await spec('walker');
  check(s3?.kind === 'path' && (s3.pts || []).length >= 3, 'click points + Enter = drawn path on the walker', `${s3?.pts?.length} nodes, orient ${s3?.orient}`);
  await shot('06_path_widget');
  // 6. path widget: drag a node, then the bar's Loop toggle
  const n2 = await pg.evaluate(() => { const ed = app.editor; const p = ed.store.getLevel().parts.find((q) => q.id === 'walker'); const q = p.props.$motion.pts[1]; return [p.pos[0] + q[0], p.pos[1] + q[1], p.pos[2] + q[2]]; });
  await drag(await scr(n2), await scr([n2[0] + 2, n2[1], n2[2] + 1]), 12);
  const s4 = await spec('walker');
  const movedNode = s4 && Math.hypot(s4.pts[1][0] - s3.pts[1][0], s4.pts[1][2] - s3.pts[1][2]);
  check(movedNode > 0.8, 'drag a path node', `moved ${movedNode?.toFixed(2)} m`);
  const loopOk = await clickText(/^Loop$/, '.tbpw-bar');
  await sleep(300); const s5 = await spec('walker');
  check(loopOk && !!s5?.closed !== !!s4?.closed, 'path bar Loop toggles the closed route', `closed ${s4?.closed} -> ${s5?.closed}`);
  if (!s5?.closed) { await clickText(/^Loop$/, '.tbpw-bar'); await sleep(300); }
  await shot('07_node_drag_loop');
  // 7. node bubble: wait on the selected node
  const bubble = await pg.evaluate(() => { const b = document.querySelector('.tbpw-bubble'); return !!b && b.getBoundingClientRect().width > 0 && b.textContent.includes('Wait here'); });
  check(bubble, 'node bubble shows for the selected node (wait / speed / signal)');
  // 8. share the walker's route as a track, then spread 4 along it
  const shareOk = await clickText(/^Share as a track/);
  await sleep(500);
  const tr = await pg.evaluate(() => { const L = app.editor.store.getLevel(); return { tracks: L.parts.filter((p) => p.type === 'path_track').length, rides: L.parts.find((p) => p.id === 'walker')?.props?.$motion?.track || '' }; });
  check(shareOk && tr.tracks === 1 && tr.rides, 'Share as a track makes a path_track the walker rides', JSON.stringify(tr));
  await pg.evaluate(() => { app.editor.setSelection(['walker']); }); await sleep(400);
  await pg.evaluate(() => { app.editor.motion.distribute('walker', 4); }); await sleep(600);
  const riders = await pg.evaluate((name) => app.editor.store.getLevel().parts.filter((p) => p.props?.$motion?.track === name).length, tr.rides);
  check(riders === 4, 'spread 4 along the track', `${riders} riders`);
  await shot('08_track_riders');
  // 9. stagger + group: select three bobbing spikes, stagger evenly
  await pg.evaluate(() => { const ed = app.editor; ed.setSelection(['spk']); ed.motion.applyPreset('bob', ['spk']); });
  await sleep(300);
  const ids = await pg.evaluate(() => { const ed = app.editor; const p = ed.store.getLevel().parts.find((q) => q.id === 'spk'); const copies = [1, 2].map((i) => ({ ...structuredClone(p), id: 'spk' + i, pos: [p.pos[0] + i * 2, p.pos[1], p.pos[2]] })); ed.store.addParts(copies); ed.setSelection(['spk', 'spk1', 'spk2']); return ['spk', 'spk1', 'spk2']; });
  await sleep(500);
  const evenOk = await clickText(/^Evenly$/);
  await sleep(300);
  const ph = await pg.evaluate((ids) => ids.map((id) => app.editor.store.getLevel().parts.find((p) => p.id === id).props.$motion.phase), ids);
  check(evenOk && Math.abs(ph[1] - 1 / 3) < 0.01 && Math.abs(ph[2] - 2 / 3) < 0.01, 'Stagger: Evenly fans the start points', ph.join(','));
  await shot('09_stagger');
  // 10. legacy moving_platform still shows and converts
  await pg.evaluate(() => { app.editor.setSelection(['old']); }); await sleep(500);
  await shot('10_legacy');
  // 11. undo restores the stagger
  await pg.evaluate(() => document.activeElement?.blur?.());
  await pg.keyboard.down('Control'); await pg.keyboard.press('z'); await pg.keyboard.up('Control'); await sleep(300);
  const phU = await pg.evaluate((ids) => ids.map((id) => app.editor.store.getLevel().parts.find((p) => p.id === id).props.$motion?.phase ?? 0), ids);
  check(phU.every((x) => !x), 'Ctrl+Z undoes the stagger', phU.join(','));
  // 12. play: movers run in the game
  await pg.evaluate(() => { app.editor.setTool('select'); });
  const lvl = await pg.evaluate(() => app.editor.store.getLevel());
  await pg.evaluate((l) => app.enterPlay({ level: structuredClone(l) }), lvl);
  await sleep(2500);
  const play = await pg.evaluate(() => { const w = app.world; return { movers: w?.ctx?.motion?.movers?.length || 0, old: !!w?.byId?.get('old')?.mover }; });
  check(play.movers >= 4 && play.old, 'play: movers attached (legacy platform on src/motion too)', JSON.stringify(play));
  await pg.evaluate(() => { const w = app.world; const p = w?.player; if (p) p.pos.set(-2, 0.2, -10); w?.camera?.snapBehind?.(); });
  await sleep(1500); await shot('11_play');
} finally {
  log('errors', errors.length ? errors.slice(0, 8).join('\n') : 'none');
  await app.close();
}
check(errors.length === 0, 'no page errors', errors.length + '');
log(`\n[v2_motion.shots] ${failN ? 'FAIL' : 'PASS'}: ${failN} failed; shots in ${OUT}`);
process.exitCode = failN ? 1 : 0;
