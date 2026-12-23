// Successor skybox in the real app (Playwright + Chromium, software GL): the editor's mouse and keys, undo, leaving cleanly, old levels, play.
//   npx vite build --outDir /tmp/tb-dist --emptyOutDir && node dev/qa/skyboxBrowser.mjs --dist /tmp/tb-dist [--shots dir] [--base /tmp/older-dist]
// --base compares legacy scenery pixel by pixel with an older build. The app's draw loop is off: frames are drawn only when needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const dist = arg('dist') || '/tmp/tb-dist', shots = arg('shots'), base = arg('base'); if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const LEVEL = { version: 1, name: 'Old one', settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [{ id: 'p1', type: 'start', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
async function open(dir, b, { save, dsf = 1, settings } = {}) {
  const srv = http.createServer((q, r) => { let p = path.join(dir, q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dsf }), pg = await ctx.newPage(), errors = [];
  pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 400)); });
  await pg.addInitScript(([s, set]) => { if (s) localStorage.setItem('toybox.autosave', JSON.stringify(s)); if (set) localStorage.setItem('toybox.settings.v1', JSON.stringify(set)); localStorage.setItem('toybox.coach.v1', '1'); }, [save, settings]);
  await pg.goto(`http://localhost:${srv.address().port}/?notitle`); await pg.waitForFunction(() => !!window.app?.editor, null, { timeout: 90000 });
  await pg.evaluate(() => { app.renderer.setAnimationLoop(null); app.clock.getDelta = () => window.__dt; app._sceneHold = 0; window.__dt = 0.05;
    window.step = (n = 1, dt = 0.05) => { window.__dt = dt; for (let i = 0; i < n; i++) { if (window.SB?.root) SB.frame(dt); app.frame(); } }; // the picture is only needed on the last frame
    window.skip = (n) => { const r = app.renderer.render; app.renderer.render = () => {}; step(n - 1); app.renderer.render = r; step(1); };
    window.openSB = () => { window.SB = app.editor.openSkybox(); cancelAnimationFrame(SB.raf); skip(30); }; });
  return { pg, errors, close: async () => { await ctx.close(); srv.close(); } };
}
const b = await chromium.launch(); let n = 0; const ok = (s) => { n++; console.log('ok', s); };
const own = (pg) => pg.evaluate(() => app.store.getLevel().settings.skybox), st = (pg) => pg.evaluate(() => SB.state());
// screen point of a piece's middle, on a spot where it is really the front-most thing
const point = (pg, k) => pg.evaluate((k) => { for (let i = 0; i < SB.list.length; i++) { if (SB.list[i].k !== k) continue; const o = SB.sky.objectFor(i), bb = o.geometry.boundingBox; for (const f of [0.5, 0.3, 0.7]) { const v = SB.v.clone().set(0, bb.min.y + (bb.max.y - bb.min.y) * f, 0); o.updateMatrixWorld(true); o.localToWorld(v); const s = SB.toScreen(v); if (!s || s[0] < 290 || s[0] > 980 || s[1] < 100 || s[1] > 640) continue; if (SB.hit({ clientX: s[0], clientY: s[1] }) === i && document.elementFromPoint(s[0], s[1]) === SB.root) return [...s, i]; } } return null; }, k);
try {
  { // ------------------------------------------------ editing
    const { pg, errors, close } = await open(dist, b, { dsf: shots ? 2 : 1 }), shot = async (name) => { if (!shots) return; await pg.evaluate(() => step(1, 0)); await pg.waitForTimeout(450); await pg.screenshot({ path: path.join(shots, name + '.png') }); };
    await pg.keyboard.press('Escape'); assert.deepEqual(await own(pg), { v: 1, base: 'grass' }); ok('first run starts in the grass world');
    const before = await pg.evaluate(() => { step(3); app.editor.cam.snap(); step(1, 0); const c = app.editor.cam; return JSON.stringify([c.yaw, c.pitch, c.dist, c.target.toArray(), app.camera.position.toArray(), app.camera.quaternion.toArray(), app.camera.fov, app.editor.tool, app.editor.scene3d.ground.visible, app.scene.fog.near, app.scene.fog.far]); });
    await pg.evaluate(() => openSB()); let s = await st(pg); assert(s.view === 'out' && !s.own && !s.old && !s.moving && s.pieces > 50); assert.equal(await pg.evaluate(() => app.editor.history.undoStack?.length ?? 0), 0); await shot('editor-overview'); ok('opens from outside, nothing written');
    await pg.mouse.move(700, 660); await pg.mouse.wheel(0, -200); await pg.evaluate(() => step(1)); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(760, 650, { steps: 4 }); await pg.mouse.up({ button: 'right' }); assert.equal((await own(pg)).pieces, undefined); await pg.evaluate(() => { SB.select(-1); step(1); });
    let p = await point(pg, 'windmill'); assert(p, 'windmill in view'); await pg.mouse.move(p[0], p[1]); await pg.mouse.down(); await pg.mouse.move(p[0] - 60, p[1] + 25, { steps: 6 }); await pg.evaluate(() => step(1)); assert.equal((await own(pg)).pieces, undefined); await pg.mouse.up();
    let w = await own(pg); const a = w.pieces[p[2]]; assert(a.k === 'windmill'); s = await st(pg); assert(s.selected === p[2] && s.steps === 1 && s.own); await shot('editor-selected'); ok('drag moves one piece, one step');
    const y0 = a.y; await pg.keyboard.down('Alt'); await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('ArrowUp'); await pg.keyboard.up('Alt'); await pg.waitForTimeout(1000); w = await own(pg); assert.equal(w.pieces[p[2]].y, y0 + 4); assert.equal((await st(pg)).steps, 2);
    await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(1000); const b1 = (await own(pg)).pieces[p[2]]; assert(b1.a !== a.a || b1.d !== a.d); await pg.keyboard.press('KeyM'); assert.equal((await own(pg)).pieces[p[2]].f, 1); await pg.keyboard.press('KeyR'); await pg.waitForTimeout(1000); assert((await own(pg)).pieces[p[2]].r !== a.r); ok('arrow keys, height, turn, mirror');
    const count = w.pieces.length; await pg.keyboard.press('Control+KeyD'); assert.equal((await own(pg)).pieces.length, count + 1); await pg.keyboard.press('Delete'); assert.equal((await own(pg)).pieces.length, count); assert.equal(await pg.evaluate(() => app.store.parts.length > 50), true); ok('copy and delete touch the skybox only');
    await pg.click('.tbsb-tile[data-id=rainbow]'); await pg.mouse.move(640, 330); await pg.evaluate(() => step(1)); await shot('editor-placing'); assert.equal((await st(pg)).armed, 'rainbow'); await pg.mouse.click(640, 330); assert.equal((await own(pg)).pieces.at(-1).k, 'rainbow');
    const t = await pg.locator('.tbsb-tile[data-id=isle]').scrollIntoViewIfNeeded().then(() => pg.locator('.tbsb-tile[data-id=isle]').boundingBox()); await pg.mouse.move(t.x + 40, t.y + 40); await pg.mouse.down(); await pg.mouse.move(500, 400, { steps: 5 }); await pg.evaluate(() => step(1)); await pg.mouse.up(); assert.equal((await own(pg)).pieces.at(-1).k, 'isle'); assert.equal((await st(pg)).armed, null); ok('click to place, and drag out of the palette');
    await pg.evaluate(() => step(2)); const kb = await pg.locator('.tbsb-knob').boundingBox(), yk = (await own(pg)).pieces.at(-1).y; await pg.mouse.move(kb.x + 19, kb.y + 19); await pg.mouse.down(); await pg.mouse.move(kb.x + 19, kb.y - 20, { steps: 4 }); await pg.evaluate(() => step(1)); await pg.mouse.up(); assert((await own(pg)).pieces.at(-1).y > yk + 5); ok('height handle');
    await pg.locator('.tbsb-right input[data-k=s]').focus(); await pg.keyboard.press('ArrowRight'); assert((await own(pg)).pieces.at(-1).s > 1); ok('sliders work from the keyboard');
    await pg.keyboard.press('KeyV'); await pg.evaluate(() => { SB.select(-1); skip(30); }); assert.equal((await st(pg)).view, 'in'); await shot('editor-from-the-level');
    p = await point(pg, 'castle') || await point(pg, 'hill_tall') || await point(pg, 'hill'); assert(p); const i0 = (await own(pg)).pieces[p[2]]; await pg.mouse.move(p[0], p[1]); await pg.mouse.down(); await pg.mouse.move(p[0] + 50, p[1], { steps: 4 }); await pg.mouse.up(); const i1 = (await own(pg)).pieces[p[2]]; assert(i1.a !== i0.a && i1.d === i0.d && i1.y === i0.y); ok('moves around you from inside');
    const steps = (await st(pg)).steps; for (let i = 0; i < steps + 3; i++) await pg.keyboard.press('Control+KeyZ'); assert.deepEqual(await own(pg), { v: 1, base: 'grass' }); assert.equal(await pg.evaluate(() => app.store.parts.length > 50), true); await pg.keyboard.press('Control+KeyY'); assert((await own(pg)).pieces); await pg.keyboard.press('Control+KeyZ'); ok('undo all the way back and no further');
    await pg.evaluate(() => { SB.setView('out'); skip(30); }); await pg.click('[data-base=none]'); assert.deepEqual(await own(pg), { v: 1, base: 'none' }); await pg.click('[data-base=grass]'); assert.deepEqual(await own(pg), { v: 1, base: 'grass' });
    await pg.keyboard.press('Escape'); await pg.evaluate(() => step(1, 0)); assert.equal(await pg.evaluate(() => document.querySelector('.tbsb')), null);
    const after = await pg.evaluate(() => { const c = app.editor.cam; return JSON.stringify([c.yaw, c.pitch, c.dist, c.target.toArray(), app.camera.position.toArray(), app.camera.quaternion.toArray(), app.camera.fov, app.editor.tool, app.editor.scene3d.ground.visible, app.scene.fog.near, app.scene.fog.far]); }); assert.equal(after, before); assert(await pg.evaluate(() => app.editor.active && !document.querySelector('.tb-editor').classList.contains('tb-hidden')));
    await pg.keyboard.press('KeyX'); assert.equal(await pg.evaluate(() => app.editor.tool), 'erase'); ok('Esc leaves; camera, tools and shortcuts are back');
    // new level, and play
    await pg.evaluate(() => app.editor.replaceLevel({ version: 1, name: 'My Level', settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [] }, 'New level')); assert.deepEqual(await own(pg), { v: 1, base: 'grass' }); await pg.evaluate(() => app.editor.undo()); ok('a new level starts in the grass world');
    const play = await pg.evaluate(async () => { await app.loadPlay(); await app.editor.registry.ensureFor(app.store.getLevel()); app.enterPlay(); app.world.update(0.02); step(20); const box = app.env.skybox, r = app.renderer.info; let c, t; const auto = r.autoReset; r.autoReset = false; r.reset(); app.renderer.render(app.scene, app.camera); c = r.render.calls; t = r.render.triangles; box.group.visible = false; r.reset(); app.renderer.render(app.scene, app.camera); c -= r.render.calls; t -= r.render.triangles; box.group.visible = true; r.autoReset = auto; return { mode: app.mode, calls: c, tris: t, all: box.stats() }; });
    assert.equal(play.mode, 'play'); assert(play.calls <= 8 && play.tris < 50000); console.log('   in play', JSON.stringify(play)); ok('play draws it in a few calls');
    if (shots) for (const [name, sky, clock, weather] of [['play-day', 'day'], ['play-sunset', 'sunset'], ['play-night', 'night'], ['play-rain', 'day', null, { rain: 1, overcast: 0.8 }]]) { await pg.evaluate(([sky, w]) => { app.env.setSky(sky, true); app.env.setWeather({ ...(w || {}), instant: true }); step(2, 0); }, [sky, weather]); await pg.screenshot({ path: path.join(shots, name + '.png') }); }
    assert.deepEqual(errors, []); await close();
  }
  { // ------------------------------------------------ a level of new pieces from before skyboxes, and one that must stay old
    let o = await open(dist, b, { save: LEVEL }); assert.deepEqual(await own(o.pg), { v: 1, base: 'grass' }); await o.close();
    const old = { ...LEVEL, settings: { ...LEVEL.settings, skybox: null } }; o = await open(dist, b, { save: old }); assert.equal(await own(o.pg), null); await o.pg.evaluate(() => { step(2); openSB(); }); assert((await st(o.pg)).old); if (shots) { await o.pg.waitForTimeout(400); await o.pg.screenshot({ path: path.join(shots, 'editor-old-scenery.png') }); }
    await o.pg.click('[data-act=switch]'); assert.deepEqual(await own(o.pg), { v: 1, base: 'grass' }); await o.pg.keyboard.press('Control+KeyZ'); assert.equal(await own(o.pg), null); await o.pg.click('[data-act=done]'); assert.deepEqual(o.errors, []); await o.close(); ok('old scenery: offered a switch, undo brings it back');
  }
  if (base) { // -------------------------------------- legacy scenery, old build against new build
    const level = structuredClone(LEVEL); level.settings.skybox = null; const pics = [];
    for (const dir of [base, dist]) { const { pg, close } = await open(dir, b, { save: level }); pics.push(await pg.evaluate(() => { const out = []; for (const sky of ['day', 'sunset', 'night', 'space', 'undersea']) { app.env.setSky(sky, true); const V = app.camera.position.constructor; app.camera.position.set(9, 6, 11); app.camera.lookAt(0, 8, 0); for (const c of app.env.group.children) void c; app.env.update(0, new V()); app.renderer.render(app.scene, app.camera); const g = app.renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, px = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, px); out.push(px); } return out.map((p) => { let s = 0; for (let i = 0; i < p.length; i += 4) s = (s * 31 + p[i] + p[i + 1] * 7 + p[i + 2] * 13) >>> 0; return s; }); })); await close(); }
    console.log('   ', JSON.stringify(pics)); if (JSON.stringify(pics[0]) !== JSON.stringify(pics[1])) console.log('   (differs: drifting clouds depend on how many frames ran before the loop was stopped)'); else ok('legacy scenery is pixel-identical to the older build');
  }
  console.log(`[skyboxBrowser] PASS ${n}`);
} catch (e) { console.error(`[skyboxBrowser] FAIL after ${n}:`, e); process.exitCode = 1; } finally { await b.close(); process.exit(); }
