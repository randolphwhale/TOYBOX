// V2-06 Terrain + water tools: drives the REAL editor in the built app with real mouse / keyboard input (1280x720),
// asserts what each flow creates (and that it undoes), takes screenshots, then plays the result.
// Usage: node dev/qa/v2_terrain.browser.mjs [--dist /tmp/V2-06/dist] [--out /tmp/V2-06/shots] [--build]
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { ROOT, opt, flag, puppeteer, serve, sleep, log } from './lib.mjs';

const dist = opt('dist', '/tmp/V2-06/dist'), out = opt('out', '/tmp/V2-06/shots');
if (flag('build') || !fs.existsSync(path.join(dist, 'index.html'))) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
fs.mkdirSync(out, { recursive: true });

let pass = 0, fail = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else { fail++; fails.push(m); } log((c ? '  ok   ' : '  FAIL ') + m); };

let id = 1; const P = (type, pos, o = {}) => ({ id: 'p' + id++, type, pos, rot: 0, yaw: 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
// a level with open ground, a walled basin (floor + 4 walls) and a block to push / pull
const parts = [
  P('start', [0, 0, 26]),
  P('shape_ground', [0, -1, 0], { scale: [8, 1, 8], props: { style: 'grass' } }),
  // basin: floor 8 x 8 at y 0 (top 0.5) with walls 3 high around it, at x = 22
  P('shape_slab', [22, 0, 0], { scale: [4, 1, 4], props: { style: 'stone' } }),
  P('shape_block', [22, 0, -5], { scale: [5, 3, 1], props: { style: 'brick' } }), P('shape_block', [22, 0, 5], { scale: [5, 3, 1], props: { style: 'brick' } }),
  P('shape_block', [17, 0, 0], { scale: [1, 3, 4], props: { style: 'brick' } }), P('shape_block', [27, 0, 0], { scale: [1, 3, 4], props: { style: 'brick' } }),
  P('shape_block', [-20, 0, -10], { props: { style: 'sandstone' } }),
];
const level = { version: 1, name: 'V2-06 terrain tools', settings: { sky: 'day', killY: -60 }, parts };

const pp = await puppeteer(); const { srv, url } = serve(dist);
const b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 }); await sleep(800);
await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it|Skip|Close/.test(x.textContent)) x.click(); }));
await pg.evaluate((lvl) => app.store.load(lvl), level); await sleep(1500);

const view = async (t, yaw, pitch, dist) => { await pg.evaluate((t, yaw, pitch, dist) => { const c = app.editor.cam; c.goalTarget.set(...t); c.target.set(...t); c.goalYaw = c.yaw = yaw; c.goalPitch = c.pitch = pitch; c.goalDist = c.dist = dist; c.apply?.(); }, t, yaw, pitch, dist); await sleep(400); };
const w2s = (p) => pg.evaluate((p) => { const ed = app.editor; ed.camera.updateMatrixWorld(); const v = new ed.camera.position.constructor(p[0], p[1], p[2]).project(ed.camera); const r = ed.canvas.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, p);
const click = async (p, o = {}) => { const [x, y] = await w2s(p); await pg.mouse.move(x, y, { steps: 3 }); await sleep(60); await pg.mouse.down(); await sleep(40); await pg.mouse.up(); await sleep(o.wait ?? 160); };
const drag = async (a, bb, o = {}) => { const [x0, y0] = o.screen ? a : await w2s(a); const [x1, y1] = o.screen ? bb : await w2s(bb); await pg.mouse.move(x0, y0, { steps: 2 }); await sleep(60); if (o.mod) await pg.keyboard.down(o.mod); await pg.mouse.down(); await sleep(o.hold ?? 60); await pg.mouse.move(x1, y1, { steps: o.steps ?? 12 }); await sleep(o.after ?? 120); await pg.mouse.up(); if (o.mod) await pg.keyboard.up(o.mod); await sleep(200); };
const key = async (k) => { await pg.keyboard.press(k); await sleep(120); };
const parts$ = (type) => pg.evaluate((type) => app.store.parts.filter((p) => p.type === type).map((p) => JSON.parse(JSON.stringify(p))), type);
const shot = async (name) => { await sleep(500); await pg.screenshot({ path: path.join(out, name + '.png') }); log('shot', name); };
const undoCount = () => pg.evaluate(() => app.editor.history.undoStack.length);

// ---------------------------------------------------------------- registration
const reg = await pg.evaluate(() => ({ tools: [...document.querySelectorAll('.tb-railbtn[data-tool]')].map((b) => b.dataset.tool), panel: !!document.querySelector('[data-panel="terrain"]') }));
ok(reg.tools.includes('terrain') && reg.tools.includes('water'), 'Terrain (T) and Water (U) tools are in the tool bar: ' + reg.tools.join(','));
ok(reg.panel, 'Terrain panel is registered');

// ---------------------------------------------------------------- Draw land: 4 clicks + close + drag height
await view([0, 0, 0], 0, 0.95, 34);
await key('t'); await sleep(200);
const tool = await pg.evaluate(() => app.editor.tool); ok(tool === 'terrain', 'T picks the Terrain tool');
const panelOpen = await pg.evaluate(() => app.editor.ui.panelOpen('terrain')); ok(panelOpen, 'Terrain panel opens with the tool');
await key('1');
for (const p of [[-8, 0, -4], [-2, 0, -6], [0, 0, 0], [-6, 0, 3]]) await click(p);
await shot('01_drawland_outline');
await click([-8, 0, -4]); // close on the first point
const stage = await pg.evaluate(() => app.editor.ui.hint.textContent); ok(/arrow/.test(stage), 'closing the outline asks for the height arrow');
await shot('02_drawland_height');
// drag the arrow up (arrow base = centroid at y 1)
const before1 = await undoCount();
{ const [ax, ay] = await w2s([-4, 1.6, -1.5]); await drag([ax, ay], [ax, ay - 90], { screen: true }); }
let polys = await parts$('terrain_poly'); ok(polys.length === 1 && polys[0].props.preset === 'custom' && polys[0].props.poly.length >= 4, 'Draw land made a custom Land Shape');
ok(polys[0] && polys[0].props.height > 1.2, 'dragging the arrow raised it: ' + polys[0]?.props.height + ' m');
ok((await undoCount()) === before1 + 1, 'Draw land is one undo step');
await shot('03_drawland_done');
// outline edit: drag a node of the selected poly outward
{ const p = polys[0]; const top = p.pos[1] + p.props.height; const wpt = [p.pos[0] + p.props.poly[0][0], top, p.pos[2] + p.props.poly[0][1]]; await drag(wpt, [wpt[0] - 3, top, wpt[2]]); }
const polys2 = await parts$('terrain_poly'); ok(JSON.stringify(polys2[0]?.props.poly) !== JSON.stringify(polys[0]?.props.poly), 'dragging an outline point reshapes the land');
await pg.keyboard.down('Control'); await key('z'); await pg.keyboard.up('Control');
const polys3 = await parts$('terrain_poly'); ok(JSON.stringify(polys3[0]?.props.poly) === JSON.stringify(polys[0]?.props.poly), 'undo restores the outline');

// ---------------------------------------------------------------- Sculpt: lay a patch, raise stroke, ramp, undo
await pg.evaluate(() => app.editor.clearSelection());
await view([0, 0, 14], 0, 0.85, 30);
await key('t'); await key('2');
ok(await pg.evaluate(() => app.editor.ui.hint.textContent.includes('patch')), 'T 2 switches to Sculpt');
await drag([-6, 0, 8], [6, 0, 18]);
let patches = await parts$('terrain_patch'); ok(patches.length === 1 && patches[0].props.w >= 10 && patches[0].props.h, 'dragging a rectangle lays a flat sculpt patch ' + (patches[0] ? patches[0].props.w + 'x' + patches[0].props.d : ''));
const h0 = patches[0]?.props.h; const before2 = await undoCount();
await key('1'); // raise
{ const top = patches[0].pos[1] + patches[0].props.base; await drag([-1, top, 13], [2, top, 13], { hold: 700, steps: 30, after: 500 }); }
patches = await parts$('terrain_patch'); ok(patches[0]?.props.h !== h0, 'a Raise stroke changes the heights');
ok((await undoCount()) === before2 + 1, 'a stroke is one undo step');
await shot('04_sculpt_raise');
await key('5'); // ramp
{ const top = patches[0].pos[1] + patches[0].props.base; await drag([4, top, 10], [4, top + 0.5, 17], { steps: 20 }); }
await shot('05_sculpt_ramp');
await pg.keyboard.down('Control'); await key('z'); await key('z'); await pg.keyboard.up('Control');
patches = await parts$('terrain_patch'); ok(patches[0]?.props.h === h0, 'undo twice restores the flat patch');
// raise again so the play test has a hill
await key('1'); { const top = patches[0].pos[1] + patches[0].props.base; await drag([-2, top, 12], [3, top, 15], { hold: 900, steps: 30, after: 600 }); }

// ---------------------------------------------------------------- Ribbon: 3 points + Enter
await view([0, 0, -14], 0, 0.9, 34);
await key('t'); await key('3');
for (const p of [[-10, 0, -10], [0, 0, -16], [10, 0, -10]]) await click(p);
await key('Enter');
const ribs = await parts$('terrain_ribbon'); ok(ribs.length === 1 && ribs[0].props.preset === 'custom' && ribs[0].props.pts.length === 3, 'Ribbon: 3 clicks + Enter lays a custom road');
await shot('06_ribbon');
// width dot drag on node 1
{ const r = ribs[0]; const n = r.props.pts[1]; const w = [r.pos[0] + n[0], r.pos[1] + n[1], r.pos[2] + n[2]]; await drag([w[0], w[1], w[2] - 3], [w[0], w[1], w[2] - 6]); }
const ribs2 = await parts$('terrain_ribbon'); ok(Array.isArray(ribs2[0]?.props.nodes) && ribs2[0].props.nodes.some((n) => n.w && n.w > 6.5), 'the side dot widens the road at that point');

// ---------------------------------------------------------------- Push / pull
await view([-20, 0, -10], 0.5, 0.6, 14);
await key('t'); await key('4');
await click([-20, 0.5, -10]);
const blk0 = (await parts$('shape_block')).find((p) => p.pos[0] === -20);
ok(await pg.evaluate(() => app.editor.selection.size === 1), 'click selects the block for push / pull');
await shot('07_pushpull');
{ // +x face arrow: centre (-19, 0.5, -10) plus a gap; drag outward 4 m
  const a = await pg.evaluate(() => { const t = app.editor.selectedParts()[0]; return t.pos; });
  await drag([a[0] + 1.6, 0.5, a[2]], [a[0] + 5.6, 0.5, a[2]], { steps: 16 });
}
const blk1 = await pg.evaluate(() => JSON.parse(JSON.stringify(app.editor.selectedParts()[0])));
ok(blk1.scale[0] > blk0.scale[0] + 0.5, 'dragging the +X face makes it longer: scale ' + blk1.scale[0]);
ok(Math.abs((blk1.pos[0] - blk1.scale[0]) - (blk0.pos[0] - blk0.scale[0])) < 0.05, 'the opposite face stays put');
await shot('08_pushpull_done');
// Ctrl+drag the top face: extrude a new block
const nBlocks = (await parts$('shape_block')).length;
{ const t = blk1; await drag([t.pos[0], 1.5, t.pos[2]], [t.pos[0], 4, t.pos[2]], { mod: 'Control', steps: 14 }); }
ok((await parts$('shape_block')).length === nBlocks + 1, 'Ctrl+drag on a face extrudes a new block');

// ---------------------------------------------------------------- Water: pool, fill, blob, tube, sea, marks
await pg.evaluate(() => app.editor.clearSelection());
await view([0, 0, 0], 0, 0.95, 34);
await key('u'); ok(await pg.evaluate(() => app.editor.tool === 'water'), 'U picks the Water tool');
await key('1');
for (const p of [[4, 0, -3], [10, 0, -4], [11, 0, 2], [5, 0, 3]]) await click(p);
await click([4, 0, -3]); await key('Enter');
let lakes = await parts$('water_poly'); ok(lakes.length === 1 && lakes[0].props.preset === 'custom' && Math.abs(lakes[0].scale[1] - 1.5) < 0.01, 'Pool: outline + Enter makes a 3 m deep custom lake');
await shot('09_water_pool');
// fill the walled basin
await view([22, 0, 0], 0.3, 0.9, 26);
await key('2'); await click([22, 0.5, 0], { wait: 600 });
lakes = await parts$('water_poly'); const filled = lakes.find((l) => l.props.fillSeed);
ok(!!filled, 'Fill: clicking inside the walled basin floods it');
if (filled) { const surf = filled.pos[1] + 2 * filled.scale[1]; ok(surf > 2.4 && surf < 3.01, 'filled to just under the rim (walls 3 m): surface ' + surf.toFixed(2)); }
await shot('10_water_fill');
// level marks through the panel
await pg.evaluate(() => { const b = [...document.querySelectorAll('.tbt-panel button')].find((x) => /Add mark/.test(x.textContent)); b?.click(); });
await sleep(400);
lakes = await parts$('water_poly'); const marked = lakes.find((l) => l.props.fillSeed);
ok(marked && /high=/.test(marked.props.marks || '') && marked.props.name, 'Add mark writes props.marks and names the water: ' + (marked?.props.marks || '') + ' / ' + (marked?.props.name || ''));
await shot('11_water_marks');
// blob with motion, tube, sea
await view([0, 0, 0], 0, 0.95, 34);
await pg.evaluate(() => app.editor.clearSelection());
await key('4');
await pg.evaluate(() => { const b = [...document.querySelectorAll('.tbt-panel .tbt-chip')].find((x) => /^Orbit/.test(x.textContent)); b?.click(); });
await drag([-4, 0, 6], [-4, 0, 8]);
const blobs = await parts$('water_blob'); ok(blobs.length === 1 && blobs[0].props.$motion?.kind === 'orbit', 'Blob: click-drag places a floating blob that takes the chosen motion');
await key('5');
for (const p of [[-12, 0, 0], [-10, 0, -8], [-4, 0, -12]]) await click(p);
await key('Enter');
const tubes = await parts$('water_tube'); ok(tubes.length === 1 && tubes[0].props.preset === 'custom' && tubes[0].props.pts.length === 3, 'Tube: points + Enter makes a custom water tube');
await key('6'); await click([0, 0, -20]);
ok((await parts$('water_sea')).length === 1, 'Sea: one click');
await pg.evaluate(() => { const s = app.store.parts.find((p) => p.type === 'water_sea'); if (s) app.store.removeParts([s.id]); });
await key('7'); await drag([7, 0, -1], [10, 0, 1]); ok((await parts$('current')).length >= 1, 'Current: drag an arrow');
await shot('12_water_all');

// ---------------------------------------------------------------- panel shapes shelf + restyle + swap
await pg.evaluate(() => app.editor.setTool('select'));
await pg.evaluate(() => { app.editor.ui.openPanel('terrain'); });
await sleep(300);
await pg.evaluate(() => { const t = [...document.querySelectorAll('.tbt-tab')].find((x) => /Shapes/.test(x.textContent)); t?.click(); });
await sleep(600);
const tiles = await pg.evaluate(() => document.querySelectorAll('.tbt-panel .tbt-tile').length); ok(tiles >= 50, 'Shapes shelf shows the universal shapes: ' + tiles);
await pg.evaluate(() => { const b = app.store.parts.find((p) => p.type === 'shape_block' && p.pos[0] === 22 && p.pos[2] === -5); app.editor.setSelection([b.id]); });
await sleep(300);
await pg.evaluate(() => { const s = [...document.querySelectorAll('.tbt-panel .tbt-style')].find((x) => /Ice/.test(x.dataset.tip || '')); s?.click(); });
await sleep(300);
ok((await pg.evaluate(() => app.store.parts.find((p) => p.type === 'shape_block' && p.pos[0] === 22 && p.pos[2] === -5)?.props.style)) === 'ice', 'clicking a style restyles the selection');
await shot('13_shapes_shelf');

// ---------------------------------------------------------------- play the result
await pg.evaluate(() => app.editor.setTool('select'));
await pg.evaluate(() => app.enterPlay()); await sleep(5000);
await shot('14_play');
const playOk = await pg.evaluate(() => ({ mode: app.mode, water: app.world?.ctx?.water?.bodies?.length ?? app.world?.ctx?.water?.bodies?.size ?? -1 }));
ok(playOk.mode === 'play', 'the level plays: water bodies ' + playOk.water);
await pg.evaluate(() => app.leavePlay?.()); await sleep(800);

const errs = errors.filter((e) => !/favicon|404/.test(e));
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
log(`\nv2_terrain.browser: ${pass} passed, ${fail} failed`); if (fail) log('failed:\n  ' + fails.join('\n  '));
await b.close(); srv.close();
process.exit(fail ? 1 : 0);
