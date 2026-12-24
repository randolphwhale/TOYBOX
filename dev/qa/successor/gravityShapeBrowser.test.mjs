// Gravity Shape pieces and "Uncouple gravity fields" in the real editor and game. The physics are in gravityShape.test.mjs.
//   node dev/qa/successor/gravityShapeBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 800 });
const offenders = []; let n = 0; const ev = (f, a) => pg.evaluate(f, a);
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` });
const load = async (parts, select) => { await ev(([ps, sel]) => { if (app.mode === 'play') app.exitPlay(); app.store.load({ version: 1, name: 'T', settings: { sky: 'day' }, parts: ps.map(([type, pos, props = {}, scale = [1, 1, 1], yaw = 0], i) => ({ id: 'p' + i, type, pos, props, scale, yaw, rot: 0 })) }); app.editor.setSelection(sel); app.editor.scene3d.frame?.(); }, [parts, select]); await sleep(900); };
const parts = () => ev(() => JSON.parse(JSON.stringify(app.store.parts)));
const button = () => ev(() => { const b = [...document.querySelectorAll('.tb-act')].find((e) => /Uncouple gravity fields/.test(e.textContent)); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; });
const start = ['start', [0, 30, 24]];
const SHAPES = ['flat', 'ball', 'block', 'log', 'donut', 'cone', 'disc', 'acorn'];
try {
  await test('the button uncouples a planet in one step, and one undo puts it back', async () => {
    await load([start, ['land_acorn', [0, 2, 0], { planet: true, orbitReach: 7, $motion: { kind: 'spin', period: 12 } }, [2, 2, 2]]], ['p1']); await shot('before');
    const was = await parts(); assert.ok(await button()); await sleep(500); await shot('after'); const now = await parts(), f = now.find((p) => p.type === 'gravity_shape');
    assert.equal(now.length, 3); assert.equal(f.props.shape, 'acorn'); assert.equal(f.props.$motion.kind, 'spin'); assert.deepEqual(f.pos, now[1].pos); assert.equal(now[1].props.gravityUncoupled, true); assert.deepEqual(await ev(() => app.editor.selectedParts().map((p) => p.type)), ['gravity_shape']);
    await ev(() => app.editor.history.undo()); await sleep(300); assert.deepEqual(await parts(), was); await ev(() => app.editor.history.redo()); await sleep(300); assert.equal((await parts()).length, 3);
  });
  await test('the button is only there for a planet that still pulls', async () => {
    await load([start, ['land_acorn', [0, 2, 0], {}, [2, 2, 2]], ['land_acorn', [30, 2, 0], { planet: true, gravityUncoupled: true }, [2, 2, 2]]], ['p1']); assert.equal(await button(), false);
    await ev(() => app.editor.setSelection(['p2'])); await sleep(300); assert.equal(await button(), false);
  });
  await test('several planets at once', async () => {
    await load([start, ['land_acorn', [0, 2, 0], { planet: true }, [2, 2, 2]], ['ground_slab', [30, 2, 0], { planet: true }, [1, 8, 1]], ['gravity_planet', [70, 2, 0]]], ['p1', 'p2', 'p3']); assert.ok(await button()); await sleep(400);
    assert.deepEqual((await parts()).filter((p) => p.type === 'gravity_shape').map((p) => p.props.shape), ['acorn', 'block', 'ball']);
  });
  await test('the guides show in the editor and never in play', async () => {
    for (const out of [false, true]) { await load([['start', [0, 1, 40]], ['ground_slab', [0, 0, 40]], ...SHAPES.map((shape, i) => ['gravity_shape', [(i % 4) * 26 - 39, 0, i < 4 ? 0 : -26], { shape, outward: out, reach: 4 }, [1.2, 1.2, 1.2]])], []); await shot(out ? 'outward' : 'inward'); }
    await ev(() => app.enterPlay()); for (let i = 0; i < 100 && !(await ev(() => app.mode === 'play' && !!app.world)); i++) await sleep(150); await sleep(800); await shot('play');
    const seen = await ev(() => app.world.entities.filter((e) => e.part?.type === 'gravity_shape').map((e) => { let on = !!e.mesh; for (let o = e.mesh; o; o = o.parent) if (!o.visible) on = false; return on; }));
    assert.equal(seen.length, 8); assert.ok(seen.every((v) => !v), 'a guide is drawn in play'); await ev(() => app.exitPlay());
  });
} catch (e) { offenders.push('STOPPED ' + String(e.message).slice(0, 200)); await shot('stopped'); }
if (errors.length) offenders.push(...errors);
await close();
finish({ name: 'gravity_shape_browser', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
