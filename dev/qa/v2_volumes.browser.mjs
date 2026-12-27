// V2-07 Volumes, behaviour and camera UI: drives the REAL editor in the built app with real mouse / keyboard input (1280x720),
// asserts what each flow creates (and that it undoes), and takes screenshots to look at.
// Usage: node dev/qa/v2_volumes.browser.mjs [--dist /tmp/v2-07/dist] [--out /tmp/v2-07/shots]
// (the build must include src/editor/tools/volumeTool.js + panels/{behaviorPanel,cameraPanel}.js; see docs/HOOKS3.md V2-07)
import fs from 'fs';
import path from 'path';
import { opt, puppeteer, serve, sleep, log } from './lib.mjs';

const dist = opt('dist', '/tmp/v2-07/dist'), out = opt('out', '/tmp/v2-07/shots');
if (!fs.existsSync(path.join(dist, 'index.html'))) { log('no build at ' + dist); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

let pass = 0, fail = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else { fail++; fails.push(m); } log((c ? '  ok   ' : '  FAIL ') + m); };

let id = 1; const P = (type, pos, o = {}) => ({ id: 'p' + id++, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
// ground, a raised stone island with three enemies, a pool, a lone walker for behaviour / parade
const parts = [
  P('start', [0, 0, 20]),
  P('shape_ground', [0, -1, 0], { scale: [12, 1, 12], props: { style: 'grass' } }),
  P('shape_block', [-14, 0, -6], { scale: [8, 2, 6], props: { style: 'stone' } }),
  P('enemy_walker', [-16, 2, -7]), P('enemy_chaser', [-12, 2, -5]), P('enemy_walker', [-15, 2, -4.5]),
  P('enemy_walker', [8, 0, 4], { yaw: 0 }),
  P('pool', [14, -0.5, -12], { scale: [2, 1, 2] }),
];
const level = { version: 1, name: 'V2-07 volumes', settings: { sky: 'day', killY: -60 }, parts };

const pp = await puppeteer(); const { srv, url } = serve(dist);
const b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await pg.goto(url, { waitUntil: 'load', timeout: 120000 }); await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 }); await sleep(800);
await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it|Skip|Close/.test(x.textContent)) x.click(); }));
await pg.evaluate((lvl) => app.store.load(lvl), level); await sleep(1500);

const view = async (t, yaw, pitch, dist) => { await pg.evaluate((t, yaw, pitch, dist) => { const c = app.editor.cam; c.goalTarget.set(...t); c.target.set(...t); c.goalYaw = c.yaw = yaw; c.goalPitch = c.pitch = pitch; c.goalDist = c.dist = dist; c.apply?.(); }, t, yaw, pitch, dist); await sleep(400); };
const w2s = (p) => pg.evaluate((p) => { const ed = app.editor; ed.camera.updateMatrixWorld(); const v = new ed.camera.position.constructor(p[0], p[1], p[2]).project(ed.camera); const r = ed.canvas.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, p);
const click = async (p, o = {}) => { const [x, y] = await w2s(p); await pg.mouse.move(x, y, { steps: 3 }); await sleep(60); if (o.shift) await pg.keyboard.down('Shift'); await pg.mouse.down(); await sleep(40); await pg.mouse.up(); if (o.shift) await pg.keyboard.up('Shift'); await sleep(o.wait ?? 180); };
const drag = async (a, bb, o = {}) => { const [x0, y0] = await w2s(a), [x1, y1] = await w2s(bb); await pg.mouse.move(x0, y0, { steps: 2 }); await sleep(60); if (o.shift) await pg.keyboard.down('Shift'); await pg.mouse.down(); await sleep(50); await pg.mouse.move(x1, y1, { steps: 12 }); await sleep(80); await pg.mouse.up(); if (o.shift) await pg.keyboard.up('Shift'); await sleep(150); return [x1, y1]; };
const key = async (k) => { await pg.keyboard.press(k); await sleep(140); };
const parts$ = (type) => pg.evaluate((type) => app.store.parts.filter((p) => p.type === type).map((p) => JSON.parse(JSON.stringify(p))), type);
const shot = async (name) => { await sleep(450); await pg.screenshot({ path: path.join(out, name + '.png') }); log('shot', name); };
const undoCount = () => pg.evaluate(() => app.editor.history.undoStack.length);
const undo = async () => { await pg.keyboard.down('Control'); await key('z'); await pg.keyboard.up('Control'); await sleep(150); };
const select = (ids) => pg.evaluate((ids) => { app.editor.setSelection(ids); }, ids);
const btn = (sel, text) => pg.evaluate((sel, text) => { const el = [...document.querySelectorAll(sel)].find((x) => !text || x.textContent.trim().includes(text)); if (!el) return false; el.click(); return true; }, sel, text);

// ---------------------------------------------------------------- registration
const reg = await pg.evaluate(() => ({ tool: [...document.querySelectorAll('[data-tool]')].some((b) => b.dataset.tool === 'volume'), panels: [...document.querySelectorAll('[data-panel]')].map((x) => x.dataset.panel) }));
ok(reg.tool, 'Volume tool is in the tool bar');
ok(reg.panels.includes('camera'), 'Camera panel tab is registered: ' + reg.panels.join(','));

// ---------------------------------------------------------------- Volume tool: trigger by drag + height
await view([0, 0, 0], 0.5, 0.9, 30);
await key('o'); ok((await pg.evaluate(() => app.editor.tool)) === 'volume', 'O picks the Volume tool');
ok(await pg.evaluate(() => document.querySelectorAll('.tb-toolmodes:not(.tb-hidden) button').length === 5), 'the tool-mode bar shows the five kinds');
await key('1');
let n0 = await undoCount();
let [hx, hy] = await drag([-4, 0, -3], [1, 0, 2]);
ok((await pg.evaluate(() => app.editor.ui.hint?.textContent || '')).includes('height'), 'after the footprint drag it asks for the height');
await pg.mouse.move(hx, hy - 70, { steps: 8 }); await sleep(200);
await shot('01_trigger_height');
await pg.mouse.down(); await sleep(40); await pg.mouse.up(); await sleep(300);
let trig = await parts$('trigger_zone');
ok(trig.length === 1 && trig[0].props.name === 'Zone 1', 'drag + click made trigger "Zone 1"');
ok(trig[0] && Math.abs(trig[0].scale[0] * 4 - 5) < 0.6 && Math.abs(trig[0].scale[2] * 4 - 5) < 0.6, 'footprint matches the drag (5 x 5 m): ' + JSON.stringify(trig[0]?.scale));
ok(trig[0] && trig[0].scale[1] * 3 > 3.4, 'moving up raised it: ' + (trig[0]?.scale[1] * 3).toFixed(1) + ' m');
ok((await undoCount()) === n0 + 1, 'one undo step');
await shot('02_trigger_done');

// ---------------------------------------------------------------- territory (round) by shift-drag, camera shot by click, current
await key('2'); await drag([3, 0, -5], [9, 0, 1], { shift: true }); await key('Enter');
const terr = await parts$('territory');
ok(terr.length === 1 && terr[0].props.shape === 'cyl' && terr[0].props.name === 'Camp 1', 'Shift-drag territory is round, named Camp 1');
await key('5'); n0 = await undoCount();
await drag([-6, 0, 6], [6, 0, 8]); await key('Enter');
const wind = await parts$('wind_zone');
ok(wind.length === 1 && Math.abs(Math.abs(wind[0].rot * 90 + wind[0].yaw) - 90) < 1, 'wind dragged left->right blows along +X (yaw ' + (wind[0] ? wind[0].rot * 90 + wind[0].yaw : '?') + ')');
await key('3'); await click([0, 0, 4]);
const cams = await parts$('cam_volume');
ok(cams.length === 1 && cams[0].props.name === 'Shot 1', 'click with the Camera kind drops Shot 1 at default size');
await sleep(500);
ok(await pg.evaluate(() => app.editor.ui.panelOpen('camera')), 'drawing a camera volume opens the Camera panel');
await shot('03_camera_volume_panel');

// camera panel: pick shot modes, preview canvas renders, Look through
const modes = await pg.evaluate(() => [...document.querySelectorAll('[data-shot]')].map((x) => x.dataset.shot || x.textContent.trim()));
ok(modes.length >= 9, 'Camera panel shows the nine shot cards: ' + modes.length);
const previewLit = async () => pg.evaluate(() => { const c = document.querySelector('.tb-panel .v7-preview canvas, .v7-preview canvas'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 64) { s += d[i] + d[i + 1] + d[i + 2]; n++; } return s / n / 3; });
await sleep(800); const lit = await previewLit();
ok(lit > 20 && lit < 250, 'shot preview renders the level (mean ' + lit.toFixed(0) + ')');
for (const m of ['topdown', 'side2d', 'fixed']) {
  const did = await pg.evaluate((m) => { const el = document.querySelector(`[data-shot="${m}"]`); if (!el) return false; el.click(); return true; }, m);
  await sleep(700);
  const cv = await parts$('cam_volume');
  ok(did && cv[0]?.props.mode === m, `clicking the ${m} card sets the shot mode`);
  await shot('04_shot_' + m);
}
const lt = await btn('[data-act="look"]:not(.tb-ctx-reg)');
await sleep(800);
ok(lt && (await pg.evaluate(() => !!document.querySelector('.v7-lookbar:not(.tb-hidden), .v7-letterbox'))), 'Look through puts the editor view at the shot');
await shot('05_look_through');
await key('Escape'); await sleep(300);

// ---------------------------------------------------------------- Fence in: select the island enemies, one click
await key('Escape'); await pg.evaluate(() => app.editor.setTool?.('select')); await sleep(200);
await view([-14, 2, -6], 0.4, 0.85, 22);
const isl = (await pg.evaluate(() => app.store.parts.filter((p) => p.type.startsWith('enemy_') && p.pos[1] > 1).map((p) => p.id)));
await select(isl); await sleep(400);
await shot('06_enemies_selected_ctxbar');
n0 = await undoCount();
const fenced = await btn('.tb-ctx-reg[data-act="fence"]');
await sleep(500);
const terr2 = (await parts$('territory')).filter((t) => t.props.name !== 'Camp 1');
ok(fenced && terr2.length === 1, 'Fence in made one camp for the island');
ok(terr2[0] && Math.abs(terr2[0].pos[1] - 2) < 0.01 && Math.abs(terr2[0].pos[0] + 14) < 0.6 && terr2[0].props.shape === 'box', 'the camp sits on the island top, centred on it: ' + JSON.stringify(terr2[0]?.pos));
const zones = await pg.evaluate((ids) => ids.map((id) => app.store.get(id)?.props?.$ai?.zone), isl);
ok(zones.every((z) => z === terr2[0]?.props.name), 'all three enemies are assigned to it: ' + zones.join(','));
ok((await undoCount()) === n0 + 1, 'Fence in is one undo step');
await shot('07_fenced');
await undo();
ok((await parts$('territory')).length === 1 && (await pg.evaluate((ids) => ids.every((id) => !app.store.get(id)?.props?.$ai), isl)), 'undo removes the camp and the assignments');
await pg.keyboard.down('Control'); await pg.keyboard.down('Shift'); await key('z'); await pg.keyboard.up('Shift'); await pg.keyboard.up('Control'); await sleep(200);

// ---------------------------------------------------------------- Behaviour panel on the lone walker
const lone = await pg.evaluate(() => app.store.parts.find((p) => p.type === 'enemy_walker' && p.pos[0] === 8)?.id);
await view([8, 0, 4], 0.3, 0.9, 18);
await select([lone]); await sleep(300);
await btn('.tb-ctx-reg[data-act="behaviour"]'); await sleep(600);
ok(await pg.evaluate(() => app.editor.ui.panelOpen('behaviour')), 'Behaviour opens from the selection bar');
const cards = await pg.evaluate(() => [...document.querySelectorAll('[data-ai]')].map((x) => x.dataset.ai));
ok(cards.length === 9, 'nine pattern cards: ' + cards.join(','));
for (const m of ['circle', 'pace', 'sentry']) {
  await pg.evaluate((m) => document.querySelector(`[data-ai="${m}"]`)?.click(), m); await sleep(700);
  const ai = await pg.evaluate((id) => app.store.get(id)?.props?.$ai, lone);
  ok(ai?.mode === m, `the ${m} card sets $ai.mode = ${m}`);
  await shot('08_behaviour_' + m);
}
// live slider: pace range
await pg.evaluate(() => document.querySelector('[data-ai="pace"]')?.click()); await sleep(500);
const r0 = await pg.evaluate((id) => app.store.get(id)?.props?.$ai?.range, lone);
await pg.evaluate(() => { const s = document.querySelector('input[data-k="range"]'); if (!s) return; s.value = String(+s.value + 2); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(400);
const r1 = await pg.evaluate((id) => app.store.get(id)?.props?.$ai?.range, lone);
ok(r1 > r0, `range slider edits the pattern (${r0} -> ${r1})`);
await pg.evaluate(() => document.querySelector('[data-ai="pace"]')?.click()); await sleep(300);
// Make a parade
n0 = await undoCount();
await btn('button.tb-act', 'Make a parade'); await sleep(700);
const forms = await parts$('formation');
ok(forms.length === 1 && forms[0].props.shape === 'line' && forms[0].props.enemy === 'enemy_walker', 'Make a parade turns the pacer into a line formation');
ok(!(await pg.evaluate((id) => !!app.store.get(id), lone)) && (await undoCount()) === n0 + 1, 'the single enemy is replaced, one undo step');
await shot('09_parade');

// ---------------------------------------------------------------- level camera defaults (no selection)
await pg.evaluate(() => app.editor.setSelection([])); await sleep(300);
await pg.evaluate(() => app.editor.ui.openPanel('camera')); await sleep(800);
await shot('10_level_camera');
const setPreset = await pg.evaluate(() => { const b = [...document.querySelectorAll('.v7-seg button[data-v="2"]')].find((x) => x.textContent.trim() === 'Far'); if (!b) return false; b.click(); return true; });
await sleep(400);
ok(setPreset && (await pg.evaluate(() => app.store.getExt().camera?.preset)) === 'far', 'level camera preset "far" lands in ext.camera');
await undo();
ok((await pg.evaluate(() => app.store.getExt().camera?.preset)) !== 'far', 'and undoes');

ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
log(`\nv2_volumes.browser: ${pass} ok, ${fail} failed`); if (fails.length) log(fails.map((f) => ' - ' + f).join('\n'));
await b.close(); srv.close();
process.exit(fail ? 1 : 0);
