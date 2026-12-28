// Shift is crouch, crawl and ground pound, a double tap runs, Tab is free, Backspace goes back to the editor: real key presses in the built
// game. Tab does nothing and never moves the page's focus, switching windows never leaves Lad crouching, and the Backspace that leaves play
// never deletes the editor's selection. Run: node dev/qa/successor/shift_crouch.test.mjs [--dist DIR] [--shots DIR]
import fs from 'fs';
import path from 'path';
import { openApp, ensureDist, sleep, opt } from '../lib.mjs';
const shots = opt('shots', null); if (shots) fs.mkdirSync(shots, { recursive: true });
const A = await openApp(ensureDist(), { width: 1280, height: 720 }), { pg } = A, K = pg.keyboard;
let pass = 0, fail = 0; const ok = (c, m, x = '') => { if (c) pass++; else fail++; console.log(c ? '  PASS' : '  FAIL', m, c ? '' : JSON.stringify(x)); return !!c; };
const ev = (f, ...a) => pg.evaluate(f, ...a), shot = (n) => (shots ? pg.screenshot({ path: path.join(shots, n + '.png') }) : null);
await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 });
const st = () => ev(() => { const p = app.world?.player, c = app.world?.input?.crouch; return { mode: app.mode, state: p?.state, ground: !!p?.grounded, crouch: !!c?.held, y: p?.pos.y, v: p ? Math.hypot(p.vel.x, p.vel.z) : 0, moves: window.__moves || [], focus: document.activeElement?.tagName, hasFocus: document.hasFocus(), parts: app.store.parts.length, sel: app.editor.selection?.size }; });
const until = async (f, ms = 9000) => { const t = Date.now(); let s; do { s = await st(); if (f(s)) return s; await sleep(40); } while (Date.now() - t < ms); return s; };
const hold = async (code, n = 8) => { await K.down(code); for (let i = 0; i < n; i++) { await sleep(50); await K.down(code); } };
const settle = () => until((s) => s.mode === 'play' && s.ground && !s.crouch && s.v < 0.1 && ['idle', 'run', 'walk', 'ground'].includes(s.state) || false, 4000);
const watch = () => ev(() => { window.__moves = []; const w = app.world; let was = ''; const tick = () => { const p = app.world?.player; if (p && p.state !== was) window.__moves.push(was = p.state); if (app.world === w) requestAnimationFrame(tick); }; tick(); });
const place = (x, y, z) => ev((x, y, z) => { const p = app.world.player; p.teleport(new p.pos.constructor(x, y, z)); p.vel.set(0, 0, 0); window.__moves.length = 0; }, x, y, z);
await ev(() => { try { app.editor.ui.modal?.close?.(); } catch (e) {} app.editor.replaceLevel({ version: 1, name: 'Tab', settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [
  { id: 'g', type: 'terrain_block', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [12, 1, 12], props: {} }, { id: 'st', type: 'start', pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'b', type: 'block', pos: [4, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] }, 'tab'); app.editor.setSelection?.(['b']); document.activeElement?.blur?.(); });
let s = await st(); const parts = s.parts, sel = s.sel; ok(sel === 1, 'a piece is selected in the editor', s);

// the Tab that starts play, still held
await hold('Tab', 20); s = await until((x) => x.mode === 'play' && x.ground); await sleep(500); s = await st();
ok(s.mode === 'play' && !s.crouch && s.state !== 'crouch', 'Tab in the editor starts play, and holding on does nothing more', s); await K.up('Tab'); await watch(); await sleep(300);

await hold('Tab', 10); s = await st(); ok(s.mode === 'play' && !s.crouch && s.state !== 'crouch', 'Tab does nothing in play', s); await K.up('Tab');
{
  // focus on a real button on the page: the browser would move on from it
  await ev(() => { const b = document.createElement('button'); b.id = 'qa-a'; b.textContent = 'a'; b.style.cssText = 'position:fixed;left:0;top:0;z-index:9999'; const c = b.cloneNode(); c.id = 'qa-b'; document.body.append(b, c); b.focus(); });
  await hold('Tab', 6); ok(await ev(() => document.activeElement?.id === 'qa-a' && document.hasFocus()), "Tab leaves the page's focus alone"); await K.up('Tab');
  await hold('ShiftLeft', 10); s = await until((x) => x.crouch && x.state === 'crouch', 4000); ok(s.crouch && s.state === 'crouch', 'holding Shift crouches', s); await shot('crouch');
  await K.down('KeyW'); s = await until((x) => x.v > 0.8, 3000); ok(s.v > 0.8 && s.v < 5 && s.crouch, 'and crawls', s); await K.up('KeyW');
  await K.down('Tab'); await sleep(200); ok(await ev(() => document.activeElement?.id === 'qa-a'), "Shift+Tab leaves the page's focus alone"); await K.up('Tab');
  await K.up('ShiftLeft'); s = await until((x) => !x.crouch && x.state !== 'crouch', 4000); ok(!s.crouch && s.state !== 'crouch', 'Shift released stands up', s);
  await ev(() => document.querySelectorAll('#qa-a,#qa-b').forEach((b) => b.remove()));
}
// switching windows: with Shift held
await K.down('ShiftLeft'); await until((x) => x.crouch); await ev(() => window.dispatchEvent(new Event('blur'))); s = await until((x) => !x.crouch, 3000);
ok(!s.crouch, 'leaving the window while crouching lets go of the crouch', s); await K.up('ShiftLeft'); await ev(() => window.dispatchEvent(new Event('focus')));
await place(0, 7, 0); await sleep(150); await K.down('ShiftLeft'); s = await until((x) => /pound/i.test(x.state) || x.moves.some((m) => /pound/i.test(m)), 4000); ok(/pound/i.test(s.state + s.moves), 'Shift in the air is a ground pound', s); await shot('pound'); await K.up('ShiftLeft'); await until((x) => x.ground); await sleep(900);
// a double tap runs, and Shift + jump out of it is a long jump
const run = () => ev(() => !!app.world.player.sprinting);
// taps are timed by the game's own clock, as the game times them: on a slow machine it runs behind the wall clock
const game = (secs) => ev((secs) => new Promise((r) => { const i = app.world.input, t = i._clock; const tick = () => (i._clock - t >= secs ? r() : requestAnimationFrame(tick)); tick(); }), secs);
await place(0, 1.05, 10); await sleep(300); await K.down('KeyW'); await game(0.09); await K.up('KeyW'); await game(0.08); await K.down('KeyW'); s = await until((x) => x.v > 11, 15000); ok(s.v > 11 && await run(), 'tapping W twice and holding it runs', s); await shot('run');
await K.down('ShiftLeft'); await until((x) => x.crouch, 1500); await K.press('Space', { delay: 60 }); s = await until((x) => x.moves.some((m) => /long/i.test(m)), 1500); ok(s.moves.some((m) => /long/i.test(m)), 'Shift then jump out of the run is a long jump', s); await K.up('ShiftLeft'); await K.up('KeyW'); await until((x) => x.ground && x.v < 0.2); await sleep(400);
await place(0, 1.05, 10); await K.down('KeyW'); s = await until((x) => x.v > 8, 12000); await game(0.4); ok(!(await run()), 'holding W once only walks', s); await K.up('KeyW'); await game(0.06); await K.down('KeyW'); await game(0.08); await K.up('KeyW'); await game(0.06); await K.down('KeyW'); await game(0.5); ok(await run(), 'tapping twice while walking runs'); await K.up('KeyW'); await sleep(500);
// back to the editor: the selection survives, also with the key held on
s = await st(); const hint = await ev(() => document.querySelector('.hud-tabhint')?.textContent || ''); ok(/Backspace/.test(hint), 'the hint on screen names Backspace', hint);
await ev(() => app.editor.setSelection?.(['b'])); await hold('Backspace', 20); s = await until((x) => x.mode === 'edit'); await sleep(300); s = await st();
ok(s.mode === 'edit' && s.parts === parts, 'holding Backspace goes back to the editor and deletes nothing', s); await K.up('Backspace');
await ev(() => { app.editor.setSelection?.(['b']); document.activeElement?.blur?.(); }); await K.press('Backspace'); await sleep(200); s = await st(); ok(s.parts === parts - 1, 'the next Backspace deletes the selection as before', s);
// typing in a text field in play
await ev(() => app.enterPlay({})); await until((x) => x.mode === 'play' && x.ground);
await ev(() => { const i = document.createElement('input'); i.id = 'qa-i'; i.value = 'ab'; i.style.cssText = 'position:fixed;left:0;top:0;z-index:9999'; document.body.append(i); i.focus(); }); await K.press('End'); await K.press('Backspace'); await sleep(300);
ok((await st()).mode === 'play' && await ev(() => document.querySelector('#qa-i').value === 'a'), 'Backspace in a text field only deletes a letter');
const errs = A.errors.filter((e) => !/favicon|404/.test(e)); ok(!errs.length, 'no page errors', errs.slice(0, 3)); await A.close();
console.log(`\n[shift_crouch] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
