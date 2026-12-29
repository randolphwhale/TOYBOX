// The graphics card is reset while the game waits on the pause menu (the computer slept, the driver restarted): the browser throws away
// all 3D pictures and empties every 2D canvas. Everything must look the same afterwards: no black grass, earth or bricks, no empty interface.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/cardReset.test.mjs [--dist DIR] [--shots DIR]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 720, height: 440 });
const offenders = [], shots = opt('shots', ''); let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 300)}`); log('  FAIL', name, e.message); } };
const ev = (f, a) => pg.evaluate(f, a);
const until = async (f, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await ev(f)) return; throw new Error('waited for ' + f); };
// from the first line of the page on: know every 2D canvas, so that all of them can be emptied, as the browser does
await pg.evaluateOnNewDocument(() => {
  const all = new Set(), get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...a) { const g = get.call(this, type, ...a); if (type === '2d' && g) all.add(this); return g; };
  window.emptyAll = () => { for (const c of all) { const g = get.call(c, '2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.fillStyle = 'transparent'; g.fillRect(0, 0, c.width, c.height); g.restore(); } return all.size; };
  window.full = (c) => get.call(c, '2d').getImageData(0, 0, c.width, c.height).data.some((v) => v);
});
await pg.reload(); await until(() => !!window.app?.store && !!window.app.editor);
await ev(() => {
  const parts = [['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], [14, 1, 14]], ['brick_block', [-3, 1, -4], [1, 1, 1]]];
  app.store.load({ version: 1, name: 'T', settings: { sky: 'day' }, parts: parts.map(([type, pos, scale = [1, 1, 1]], i) => ({ id: 'p' + (i + 1), type, pos, props: {}, scale, rot: [0, 0, 0] })) });
  // the painted textures of everything that is drawn, and the drawings of the play screen
  window.painted = () => { const s = new Set(); app.scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const t of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u?.value)]) if (t?.isTexture && t.image instanceof HTMLCanvasElement) s.add(t.image); }); return [...s]; };
  window.drawings = () => [...document.querySelectorAll('.hh-pane')].filter((c) => c.checkVisibility() && c.getBoundingClientRect().width);
  window.reset = async () => { const x = app.renderer.getContext().getExtension('WEBGL_lose_context') || window.loser; window.loser = x; x.loseContext(); await new Promise((r) => setTimeout(r, 200)); const k = emptyAll(); x.restoreContext(); return k; };
  app.enterPlay();
});
await until(() => app.mode === 'play' && !!app.world && !app.warmup.busy); await sleep(1500);
// the mean colour of a patch of open ground beside him, on the screen itself
const ground = async (name) => {
  const png = await pg.screenshot({ encoding: 'base64' }); if (shots) fs.writeFileSync(`${shots}/${name}.png`, png, 'base64');
  return ev(async (b) => { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(im.width * 0.55, im.height * 0.35, im.width * 0.15, im.height * 0.1).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k]; return m.map((v) => Math.round((v * 4) / d.length)); }, png);
};
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 8);

try {
  const before = await ground('1-before'); let textures = 0;
  await test('every painted texture has its copy', async () => { await until(() => app.keep.waiting === 0 && app.keep.copied > 3); textures = await ev(() => painted().filter(full).length); assert.ok(textures > 2, String(textures)); assert.ok(before[1] > 100, String(before)); });
  await ev(() => app.pauseGame()); await until(() => app.pause.visible); await until(() => !!(window.menu = drawings().filter(full).sort((a, b) => b.width * b.height - a.width * a.height)[0])); await sleep(800);
  await test('on the pause menu: the menu is drawn again', async () => { await ev(() => reset()); await until(() => !app.keep.busy); await sleep(800); await ground('2-menu'); assert.ok(await ev(() => full(window.menu) && full(document.querySelector('.hud-hearts canvas'))), 'an empty drawing'); });
  await ev(() => app.pause.hide()); await sleep(800);
  await test('back in the game: the same ground, every texture and the hearts', async () => {
    const after = await ground('3-after'); assert.ok(near(before, after), `${before} -> ${after}`);
    assert.equal(await ev(() => painted().filter(full).length), textures);
    assert.ok(await ev(() => full(document.querySelector('.hud-hearts canvas'))), 'no hearts');
  });
  await test('how much of him is covered is still measured', async () => { const bad = await ev(async () => { const gl = app.renderer.getContext(); while (gl.getError()); const c = app.world.ctx.camera.rig.cover, take = c.take; let rounds = 0; c.take = (...a) => { rounds++; return take(...a); }; await new Promise((r) => setTimeout(r, 2500)); c.take = take; return { rounds, error: gl.getError() }; }); assert.ok(bad.rounds > 0 && bad.error === 0, JSON.stringify(bad)); });
  await test('a second reset in the middle of play', async () => { await ev(() => reset()); await until(() => !app.keep.busy); await sleep(800); const after = await ground('4-again'); assert.ok(near(before, after), `${before} -> ${after}`); assert.equal(await ev(() => painted().filter(full).length), textures); });
  await test('no errors', async () => assert.deepEqual(errors.filter((e) => !/context/i.test(e)), []));
} finally { await close(); }
finish({ name: 'cardReset', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n - offenders.length} of ${n}`, offenders });
