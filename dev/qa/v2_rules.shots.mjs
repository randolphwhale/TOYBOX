// V2-05 Rules and wires: real-build visual check at 1280x720. Drives the editor with real mouse input:
//   1) box-select the 6 coins, 2) C-drag from a coin to the platform -> wire pop-up card ("collect all 6 coins -> platform poofs in"),
// then the Rules tab, the wires drawn for the selection, the recipes view, and play with the F9 debug HUD (Log and Watch).
// Run: node dev/qa/v2_rules.shots.mjs [--dist /tmp/V2-05/dist] [--build]    Shots go to /tmp/V2-05/shots.
import fs from 'fs';
import { openApp, ensureDist, sleep, log, opt } from './lib.mjs';
const OUT = opt('out', '/tmp/V2-05/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const P = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });
const parts = [P('s', 'start', [0, 0.2, -8])];
for (let i = 0; i < 6; i++) parts.push(P('c' + i, 'coin', [-5 + i * 2, 0.8, -2]));
parts.push(P('pl', 'block', [0, 0, 6], {}, [4, 0.5, 2]));
parts.push(P('sw', 'switch', [-7, 0, 3], { channel: 'A' }), P('dr', 'door', [7, 0, 3], { channel: 'A' }));
const LEVEL = { version: 1, name: 'Wire demo', settings: { killY: -30, sky: 'day' }, parts, ext: { v: 3, rules: [] } };

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg, errors } = app;
const shot = async (n) => { await pg.screenshot({ path: `${OUT}/${n}.png` }); log('shot', n); };
// screen point of a world position, or of a part's box centre (by id)
const scr = (pos) => pg.evaluate((p) => { const ed = app.editor, c = ed.camera, r = ed.canvas.getBoundingClientRect(); c.updateMatrixWorld(); let v;
  if (typeof p === 'string') { const en = ed.scene3d.entries?.get(p); const b = en && ed.scene3d.boxFor(en); v = b && !b.isEmpty() ? b.getCenter(c.position.clone()) : c.position.clone().set(...ed.store.get(p).pos); } else v = c.position.clone().set(...p);
  v.project(c); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, pos);
const drag = async (a, b, steps = 18) => { await pg.mouse.move(...a); await pg.mouse.down(); for (let i = 1; i <= steps; i++) { await pg.mouse.move(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps); await sleep(16); } };
const out = {};
try {
  await pg.evaluate((lvl) => { app.store.load(structuredClone(lvl)); app.editor.frameLevel?.(true); }, LEVEL);
  await sleep(1500);
  await pg.evaluate(() => { const ed = app.editor; ed.cam.focusOn(ed.cam.goalTarget.clone().set(0, 0, 1), 8); ed.cam.flyT = 0; });
  await sleep(3000);
  // action 1: box-select the coins (select tool, drag on empty ground around them)
  await pg.evaluate(() => app.editor.setTool('select'));
  const pts = []; for (let i = 0; i < 6; i++) pts.push(await scr('c' + i));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  await drag([Math.min(...xs) - 22, Math.min(...ys) - 22], [Math.max(...xs) + 22, Math.max(...ys) + 22]); await pg.mouse.up(); await sleep(400);
  out.selected = await pg.evaluate(() => app.editor.selectedParts().map((p) => p.type).join(','));
  if ((out.selected.match(/coin/g) || []).length !== 6) await pg.evaluate(() => app.editor.setSelection(app.store.parts.filter((p) => p.type === 'coin').map((p) => p.id)));
  out.selected2 = await pg.evaluate(() => app.editor.selectedParts().length);
  // action 2: C-drag a coin onto the platform
  await pg.keyboard.press('KeyC'); await sleep(200);
  out.tool = await pg.evaluate(() => app.editor.tool);
  const c0 = await scr('c2'), pl = await scr('pl');
  await drag(c0, pl, 24); await sleep(250); await shot('1_wire_drag');
  await pg.mouse.up(); await sleep(700); await shot('2_wire_card');
  out.afterWire = await pg.evaluate(() => { const r = app.store.getLevel().ext.rules || []; return { n: r.length, rule: r[0] && JSON.stringify(r[0]), hidden: app.store.get('pl')?.props?.$hidden, undo: app.editor.history.undoStack.length }; });
  // accept (click away), show the Rules tab with the coins selected (wires drawn)
  await pg.keyboard.press('Escape'); await sleep(200);
  await pg.evaluate(() => { const ed = app.editor; ed.setTool('select'); ed.setSelection(app.store.parts.filter((p) => p.type === 'coin').map((p) => p.id)); ed.ui.openPanel('rules'); });
  await sleep(900); await shot('3_rules_panel');
  // test-fire from the card (edit mode: the platform pops in place)
  await pg.evaluate(() => document.querySelector('.tbr-mini.test')?.click()); await sleep(250); await shot('3b_test_fire');
  await sleep(1500);
  // a second wire: switch -> door (pair card: on opens, off closes)
  await pg.evaluate(() => app.editor.clearSelection()); await pg.keyboard.press('KeyC'); await sleep(150);
  await drag(await scr('sw'), await scr('dr'), 20); await pg.mouse.up(); await sleep(700); await shot('4_switch_door_card');
  await pg.keyboard.press('Escape'); await sleep(200);
  await pg.evaluate(() => { const ed = app.editor; ed.setTool('select'); ed.setSelection(['sw']); }); await sleep(700); await shot('5_switch_selected');
  // recipes view
  const opened = await pg.evaluate(() => { const b = [...document.querySelectorAll('button,.tbr-btn,[data-act]')].find((x) => /recipe/i.test(x.textContent || '')); if (b) { b.click(); return b.textContent.trim().slice(0, 40); } return null; });
  out.recipesBtn = opened; await sleep(600); await shot('6_recipes');
  await pg.keyboard.press('Escape');
  // play: collect the coins, platform poofs in; F9 log then watch
  out.rules = await pg.evaluate(() => (app.store.getLevel().ext.rules || []).length);
  await pg.evaluate(() => app.enterPlay()); await sleep(2500);
  out.inPlay = await pg.evaluate(() => { const R = app.world.ctx.rules; const g = R.compiled[0]?.r.then[0].group; return { mode: app.mode, platVisibleBefore: R.groups.get(g)?.some((e) => !e.inactive && e.alive !== false) }; });
  await pg.evaluate(() => { const w = app.world, R = w.ctx.rules; const g = R.compiled[0].r.when.group; for (const e of [...R.groups.get(g)]) e.collect?.(w.ctx); const p = w.player; p.teleport(p.pos.clone().set(0, 0.3, 2)); });
  await sleep(2500);
  out.after = await pg.evaluate(() => { const R = app.world.ctx.rules; const g = R.compiled[0]?.r.then[0].group; return { platVisible: R.groups.get(g)?.some((e) => !e.inactive && e.alive !== false), fired: R.stats?.fired, log: R.debugLog.slice(-4).map((r) => r.text) }; });
  await pg.keyboard.press('F9'); await sleep(500); await shot('7_play_f9_log');
  await pg.keyboard.press('F9'); await sleep(500); await shot('8_play_f9_watch');
  await pg.keyboard.press('F9');
  await pg.evaluate(() => app.leavePlay?.()); await sleep(1200);
  await pg.evaluate(() => { app.editor.ui.openPanel('rules'); [...document.querySelectorAll('.tbr-ib')].find((b) => /Back/.test(b.textContent))?.click(); });
  await sleep(300); await pg.evaluate(() => { const d = [...document.querySelectorAll('.tbr-sec,summary,button')].find((x) => /Last play/.test(x.textContent || '') && x.offsetParent); d?.click(); });
  await sleep(600); await shot('9_rules_after_play');
} finally {
  log('result', JSON.stringify(out, null, 1));
  log('errors', errors.length ? errors.slice(0, 10).join('\n') : 'none');
  await app.close();
}
