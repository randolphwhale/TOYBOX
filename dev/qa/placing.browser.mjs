// Placing pieces with real mouse and key events: arrow-key placing, Alt = strictly on the slice, slice stepping, "Make a group",
// the view from below, and the older gestures that share those keys.
//   npx vite --port 5199 &   node dev/qa/placing.browser.mjs [--url=http://localhost:5199/] [--shots=/tmp/placing] [--only=slice,view]
// Needs Playwright (a QA tool, not a dependency of the game).
import { createRequire } from 'module';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.split('=').slice(1).join('=') : d; };
const URL0 = arg('url', 'http://localhost:5199/'), SHOTS = arg('shots', ''), ONLY = arg('only', '').split(',').filter(Boolean);
const section = (t) => { const on = !ONLY.length || ONLY.some((o) => t.includes(o)); if (on) console.log(t); return on; };
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire(path.join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright'); }
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 810 } });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message));
await pg.goto(URL0 + '?notitle'); await pg.waitForFunction(() => !!window.app?.editor, null, { timeout: 180000 }); await pg.waitForTimeout(1000);

let bad = 0, n = 0;
const ok = (c, m, x = '') => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); };
const eq = (a, e, m) => ok(JSON.stringify(a) === JSON.stringify(e), m, { got: a, want: e });
const E = (f, a) => pg.evaluate(f, a);
const P = (id, type, pos, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props: {} });
const view = { t: [0, 1, 0], yaw: 0, pitch: 0.62, dist: 24 };
async function load(parts, v = {}) {
  await pg.mouse.move(700, 5);
  await E(([parts, v]) => {
    document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); });
    const ed = app.editor; ed.setTool('select'); ed.replaceLevel({ version: 1, name: 'placing', settings: { sky: 'day', killY: -20 }, parts }, 'test');
    const c = ed.cam; c.goalTarget.set(...v.t); c.goalYaw = v.yaw; c.goalPitch = v.pitch; c.goalDist = v.dist; c.snap();
  }, [parts, { ...view, ...v }]);
  await pg.waitForTimeout(250);
}
const at = (p) => E((p) => { const ed = app.editor; ed.camera.updateMatrixWorld(); const v = ed.cam.target.clone().set(...p).project(ed.camera), r = ed.canvas.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, p);
const point = async (p) => { const [x, y] = await at(p); await pg.mouse.move(x - 12, y); await pg.mouse.move(x, y); return [x, y]; };
const S = () => E(() => { const ed = app.editor, p = ed.curPlacement; return { tool: ed.tool, layerY: ed.layerY, keys: !!ed.keyPlace, pos: p?.pos, on: p?.onPart?.id ?? null, ghosts: ed.scene3d.ghostGroup.children.length, tag: ed.ui.hoverTagEl.classList.contains('tb-hidden') ? null : ed.ui.hoverTagEl.textContent, n: ed.store.parts.length, last: ed.store.parts.at(-1)?.pos, pitch: ed.cam.goalPitch, yaw: ed.cam.goalYaw }; });
const shot = (name) => SHOTS && pg.screenshot({ path: path.join(SHOTS, name + '.png') });
const LAND = [P('g', 'ground_slab', [0, 0, 0])];
const pick = (id) => E((id) => app.editor.pickType(id), id);
let s, q, xy, c;

if (section('arrow keys')) {
  await load(LAND); await pick('coin'); await point([0, 1, 0]); q = await S();
  ok(q.on === 'g', 'the pointer rests the piece on the block', q);
  await pg.keyboard.press('ArrowRight'); s = await S(); eq(s.pos, [q.pos[0] + 1, q.pos[1], q.pos[2]], 'right = one grid step'); ok(s.keys && s.on === null, 'the keys hold it');
  await pg.keyboard.press('ArrowUp'); s = await S(); eq(s.pos, [q.pos[0] + 1, q.pos[1], q.pos[2] - 1], 'up = one step away from the camera');
  await pg.keyboard.press('Shift+ArrowUp'); s = await S(); eq(s.pos[1], q.pos[1] + 0.5, 'Shift + up = half a metre higher');
  await pg.keyboard.press('Shift+ArrowDown'); await pg.keyboard.press('Shift+ArrowDown'); await pg.keyboard.press('Shift+ArrowDown'); s = await S(); eq(s.pos[1], q.pos[1] - 1, 'Shift + down goes on into the block');
  await pg.keyboard.press('PageUp'); s = await S(); eq(s.pos[1], q.pos[1] - 0.5, 'PgUp raises it too');
  await pg.keyboard.press('Alt+ArrowRight'); s = await S(); eq(s.pos[0], +(q.pos[0] + 1.1).toFixed(3), 'Alt = 0.1 m'); ok(pg.url().includes('notitle'), 'Alt + right does not leave the page');
  await pg.keyboard.press('Enter'); q = s; s = await S(); eq([s.n, s.last], [2, q.pos], 'Enter places it there'); ok(s.keys && s.tool === 'place', 'and keeps going');
  for (let i = 0; i < 9; i++) await pg.keyboard.press('ArrowRight');
  s = await S(); eq(s.pos[0], +(q.pos[0] + 9).toFixed(3), 'nine steps on, past the edge of the block'); await shot('keys');
  await E(() => { const c = app.editor.cam; c.goalYaw += 0.4; }); await pg.waitForTimeout(700); ok((await S()).keys, 'turning the view keeps it');
  q = await S(); const [mx, my] = await at([0, 1, 1]); await pg.mouse.move(mx, my); s = await S(); ok(!s.keys && s.on === 'g', 'moving the mouse hands it back', s);
  await pg.keyboard.press('Escape'); s = await S(); ok(s.tool === 'select' && !s.ghosts, 'Esc is done', s);
}

if (section('without a pointer')) {
  await load(LAND, { yaw: Math.PI / 2 }); await E(() => { app.editor.mouse.in = false; });
  await pg.click('.tb-palette .tb-search input'); await pg.keyboard.type('coin'); await pg.waitForTimeout(500); await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);
  s = await S(); ok(s.tool === 'place', 'search + Enter picks a piece', s);
  await pg.keyboard.press('ArrowUp'); q = await S(); ok(q.keys && q.ghosts === 1 && q.pos[1] === q.layerY, 'the first arrow shows it on the slice', q);
  await pg.keyboard.press('ArrowUp'); s = await S(); eq([s.pos[0] - q.pos[0], s.pos[2] - q.pos[2]], [-1, 0], 'directions follow the view');
  for (let i = 0; i < 30; i++) await pg.keyboard.press('ArrowRight');
  await pg.waitForTimeout(900); const sc = await at((await S()).pos); ok(sc[0] > 380 && sc[0] < 1140 && sc[1] > 100 && sc[1] < 760, 'the camera follows it off screen', sc);
  await E(() => { app.editor.ui.search = ''; app.editor.ui.searchInput.value = ''; app.editor.ui.renderGrid(); });
  await load(LAND); const card = await pg.locator('.tb-palette .tb-tile:visible').first().boundingBox().catch(() => null);
  if (card) { await pg.mouse.click(card.x + card.width / 2, card.y + 20); await pg.waitForTimeout(150); await pg.keyboard.press('ArrowRight'); s = await S(); ok(s.keys && s.ghosts === 1, 'a clicked palette piece moves with the arrows too', s); } else ok(false, 'palette card found');
}

if (section('selected pieces')) {
  await load([...LAND, P('c', 'coin', [0, 2, 0])]); await E(() => app.editor.setSelection(['c'])); await pg.mouse.move(700, 5);
  await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Shift+ArrowUp'); await pg.keyboard.press('Alt+ArrowRight'); await pg.keyboard.press('Alt+Shift+ArrowDown');
  eq((await S()).last, [1.1, 2.4, 0], 'arrows nudge, Shift is height, Alt is 0.1 m');
}

if (section('strictly on the slice')) {
  await load(LAND); await pick('coin'); await point([0, 1, 0]); s = await S(); ok(s.on === 'g' && s.pos[1] >= 1, 'without Alt: on the block', s);
  await pg.keyboard.down('Alt'); s = await S(); ok(s.on === null && s.pos[1] === 0, 'Alt: on the slice at 0 m', s); ok(/slice/.test(s.tag || ''), 'the tag says so', s.tag); ok(await E(() => !!app.editor.scene3d.ghostFrames?.visible), 'an outline shows it through the block'); await shot('alt_slice');
  await pg.keyboard.up('Alt'); s = await S(); ok(s.on === 'g' && !(await E(() => app.editor.scene3d.ghostFrames.visible)), 'letting go puts it back on the block', s);
  await pg.keyboard.down('Alt'); xy = await point([0, 1, 0]); await pg.mouse.down(); await pg.mouse.up(); s = await S(); eq([s.n, s.last[1]], [2, 0], 'Alt + click places on the slice (no eyedropper)');
  q = s.n; const a0 = await at([-3, 0, 2]), a1 = await at([1, 0, 2]); await pg.mouse.move(...a0); await pg.mouse.down(); await pg.mouse.move(...a1, { steps: 5 }); await pg.mouse.up();
  s = await E(() => app.editor.store.parts.slice(2).map((p) => p.pos[1])); ok(s.length >= 3 && s.every((y) => y === 0), 'Alt + drag lays a row on the slice', s);
  q = await S(); await pg.keyboard.down('Shift'); await pg.mouse.down(); await pg.mouse.move(a1[0] + 80, a1[1] + 10, { steps: 4 }); await pg.mouse.up(); await pg.keyboard.up('Shift'); await pg.keyboard.up('Alt');
  s = await S(); ok(s.yaw !== q.yaw && s.n === q.n, 'Alt + Shift + drag orbits', [q, s]);
  await E(() => app.editor.setLayer(3)); await pg.waitForTimeout(500); await pg.keyboard.down('Alt'); await point([0, 3, 0]); s = await S(); eq([s.pos[1], s.on], [3, null], 'on a raised slice'); await pg.keyboard.up('Alt');
}

if (section('slice')) {
  await load(LAND); const L = async () => (await S()).layerY;
  await pg.keyboard.press(']'); eq(await L(), 0.5, '] = 0.5 m'); await pg.keyboard.press('Shift+BracketRight'); eq(await L(), 0.6, 'Shift + ] = 0.1 m');
  await pg.keyboard.press(']'); eq(await L(), 1, '] goes back to whole steps'); await pg.keyboard.press('Alt+BracketRight'); eq(await L(), 3.5, 'Alt + ] = five steps');
  await pg.keyboard.press('Alt+BracketLeft'); await pg.keyboard.press('Shift+BracketLeft'); eq(await L(), 0.9, 'and down'); await pg.keyboard.press('['); eq(await L(), 0.5, '[ to the step below');
  await pick('coin'); await pg.keyboard.press('Shift+BracketRight'); await point([9, 0.6, 0]); eq((await S()).pos?.[1], 0.6, 'pieces land on an off-step slice');
  await pg.keyboard.press('Escape'); await pg.click('.tb-layer-val'); await pg.keyboard.type('2,35'); await pg.keyboard.press('Enter'); eq([await L(), await pg.textContent('.tb-layer-val')], [2.35, 'Slice2.35 m'], 'a typed height');
}

if (section('group')) {
  await load([...LAND, P('a', 'coin', [-2, 1, 0]), P('b', 'coin', [0, 1, 0]), P('c', 'coin', [2, 1, 0]), P('t', 'tree', [3, 1, 2])]);
  const chips = () => E(() => [...document.querySelectorAll('.tb-school-chips button')].map((x) => x.textContent));
  await E(() => app.editor.setSelection(['a', 'b', 'c'])); await pg.waitForTimeout(200); c = await chips(); ok(c[0] === 'Make a group' && !c.includes('Make it bob'), 'several coins: make a group', c); await shot('group');
  await pg.click('.tb-school-chips button'); await pg.waitForTimeout(150); s = await E(() => app.editor.store.parts.map((p) => p.props.$group)); ok(s[1] && s[1] === s[2] && s[2] === s[3] && !s[4], 'they are one group', s);
  await pg.keyboard.press('Escape'); c = await chips(); ok(!c.includes('Make a group'), 'a whole group is not offered again', c);
  await E(() => app.editor.undo()); s = await E(() => app.editor.store.parts.map((p) => p.props.$group || null)); ok(s.every((x) => !x), 'one undo step', s);
  for (let i = 0; i < 8; i++) { await E((i) => app.editor.setSelection(i % 2 ? ['a', 't'] : ['b', 't']), i); await pg.waitForTimeout(40); }
  c = await chips(); ok(c.includes('Make a group'), 'still offered after many selections, for mixed pieces too', c);
}

if (section('view')) {
  await load([P('g', 'ground_slab', [0, 4, 0])], { t: [0, 4, 0] });
  await pg.mouse.move(700, 300); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(700, 60, { steps: 6 }); await pg.mouse.move(700, 5); await pg.mouse.up({ button: 'right' }); await pg.waitForTimeout(700);
  s = await S(); ok(s.pitch < -0.3, 'dragging up goes below the ground', s.pitch);
  await E(() => { app.editor.cam.orbitBy(0, -900); }); await pg.waitForTimeout(700); s = await S(); ok(s.pitch < -1.5 && s.pitch > -Math.PI / 2, 'to almost straight up', s.pitch); await shot('below');
  await E(() => { app.editor.cam.goalPitch = -0.8; app.editor.cam.snap(); }); await pick('coin'); await point([0, 4, 0]); s = await S(); ok(s.on === 'g' && s.pos[1] < 4, 'a piece hangs under the block', s);
  q = await at([0, 4, 0]); await E(() => { app.editor.cam.panBy(0, 60); app.editor.cam.snap(); }); s = await at([0, 4, 0]); ok(s[1] > q[1], 'dragging the view down moves it down, from below too', [q, s]);
  await E(() => { app.editor.cam.goalPitch = 0.8; app.editor.cam.snap(); }); q = await at([0, 4, 0]); await E(() => { app.editor.cam.panBy(0, 60); app.editor.cam.snap(); }); s = await at([0, 4, 0]); ok(s[1] > q[1], 'and from above', [q, s]);
}

if (section('unchanged')) {
  await load([...LAND, P('c', 'coin', [0, 1, 0])]); xy = await point([0, 1.5, 0]); await pg.keyboard.down('Alt'); await pg.mouse.down(); await pg.mouse.up(); await pg.keyboard.up('Alt'); s = await E(() => app.editor.placeType); eq(s, 'coin', 'Alt + click in Select copies the type');
  await load([...LAND, P('t', 'tree', [0, 1, 0])]); await pick('coin'); await point([0, 1.8, 0]); await pg.keyboard.press('i'); eq(await E(() => app.editor.placeType), 'tree', 'I copies the type while placing');
  await pg.keyboard.press('Escape'); await point([0, 1.8, 0]); await pg.keyboard.down('Alt'); await pg.mouse.down(); const t1 = await at([3, 1.8, 0]); await pg.mouse.move(...t1, { steps: 6 }); await pg.mouse.up(); await pg.keyboard.up('Alt'); eq(await E(() => app.editor.store.parts.filter((p) => p.type === 'tree').length), 2, 'Alt + drag in Select copies the piece');
  await load(LAND); await pick('coin'); await pg.keyboard.down('Shift'); await point([0.33, 1, 0.41]); s = await S(); await pg.keyboard.up('Shift'); ok(Math.abs(s.pos[0] % 0.5) > 0.01 || Math.abs(s.pos[2] % 0.5) > 0.01, 'Shift is still off-grid', s.pos);
  eq(await E(() => { const r = []; for (const e of document.querySelectorAll('.tb-topbar *, .tb-status *')) if (!e.children.length && /layer/i.test(e.textContent)) r.push(e.textContent); return r; }), [], 'nothing in the bars calls the slice a layer');
}

eq(errors, [], 'no page errors');
console.log(`\n${n - bad} of ${n} checks passed`); await b.close(); process.exitCode = bad ? 1 : 0;
