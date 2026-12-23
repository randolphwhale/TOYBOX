// Tab is crouch and ground pound, Backspace goes back to the editor: real key presses in the built game. Holding Tab (with Shift too) never
// moves the page's focus, switching windows never leaves Pip crouching, the Tab that starts play from the editor is not a crouch, and the
// Backspace that leaves play never deletes the editor's selection. Run: node dev/qa/successor/tab_crouch.test.mjs [--dist DIR] [--shots DIR]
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
  { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [12, 1, 12], props: {} }, { id: 'st', type: 'start', pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'b', type: 'block', pos: [4, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] }, 'tab'); app.editor.setSelection?.(['b']); document.activeElement?.blur?.(); });
let s = await st(); const parts = s.parts, sel = s.sel; ok(sel === 1, 'a piece is selected in the editor', s);

// the Tab that starts play, still held
await hold('Tab', 20); s = await until((x) => x.mode === 'play' && x.ground); await sleep(500); s = await st();
ok(s.mode === 'play' && !s.crouch && s.state !== 'crouch', 'Tab in the editor starts play, and holding on is not a crouch', s); await K.up('Tab'); await watch(); await sleep(300);

for (const [name, pre] of [['Tab', null], ['Shift+Tab', 'ShiftLeft']]) {
  // focus on a real button on the page: the browser would move on from it
  await ev(() => { const b = document.createElement('button'); b.id = 'qa-a'; b.textContent = 'a'; b.style.cssText = 'position:fixed;left:0;top:0;z-index:9999'; const c = b.cloneNode(); c.id = 'qa-b'; document.body.append(b, c); b.focus(); });
  if (pre) await K.down(pre); await hold('Tab', 10); s = await until((x) => x.crouch && x.state === 'crouch', 4000);
  ok(s.crouch && s.state === 'crouch', `holding ${name} crouches`, s); if (!pre) await shot('crouch');
  ok(await ev(() => document.activeElement?.id === 'qa-a' && document.hasFocus()), `holding ${name} leaves the page's focus alone`);
  await K.up('Tab'); if (pre) await K.up(pre); s = await until((x) => !x.crouch && x.state !== 'crouch', 4000); ok(!s.crouch && s.state !== 'crouch', `${name} released stands up`, s);
  await ev(() => document.querySelectorAll('#qa-a,#qa-b').forEach((b) => b.remove()));
}
// switching windows: with Tab already held, and with Alt / Ctrl / Meta held first
await K.down('Tab'); await until((x) => x.crouch); await ev(() => window.dispatchEvent(new Event('blur'))); s = await until((x) => !x.crouch, 3000);
ok(!s.crouch, 'leaving the window while crouching lets go of the crouch', s); await K.up('Tab'); await ev(() => window.dispatchEvent(new Event('focus')));
for (const m of ['AltLeft', 'ControlLeft', 'MetaLeft']) {
  await ev((m) => { const o = { bubbles: true, cancelable: true, altKey: m === 'AltLeft', ctrlKey: m === 'ControlLeft', metaKey: m === 'MetaLeft' }; const t = document.body; window.__seen = false;
    t.dispatchEvent(new KeyboardEvent('keydown', { ...o, code: m, key: m.replace('Left', '') })); t.dispatchEvent(new KeyboardEvent('keydown', { ...o, code: 'Tab', key: 'Tab' })); }, m);
  let seen = false; for (let i = 0; i < 8; i++) { await sleep(60); seen ||= (await st()).crouch; } ok(!seen, `${m} then Tab is not a crouch, even if no release ever comes`);
  await ev((m) => { window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus')); }, m);
}
// ground pound, and a jump out of a run: the same finger lets go of Shift before it reaches Tab
await place(0, 7, 0); await sleep(150); await K.down('Tab'); s = await until((x) => /pound/i.test(x.state) || x.moves.some((m) => /pound/i.test(m)), 4000); ok(/pound/i.test(s.state + s.moves), 'Tab in the air is a ground pound', s); await shot('pound'); await K.up('Tab'); await until((x) => x.ground); await sleep(900);
for (const gap of [0, 120]) {
  await place(0, 1.05, 10); await sleep(300); await K.down('KeyW'); await K.down('ShiftLeft'); await until((x) => x.v > 8.5, 5000); const v = (await st()).v;
  if (gap) { await K.up('ShiftLeft'); await sleep(gap); } await K.down('Tab'); await until((x) => x.crouch, 1500); await K.press('Space', { delay: 60 }); s = await until((x) => x.moves.some((m) => /long/i.test(m)), 1500);
  ok(s.moves.some((m) => /long/i.test(m)), `running (${v.toFixed(1)} m/s), ${gap ? 'Shift let go ' + gap + ' ms before Tab' : 'Shift and Tab together'}, then jump: a long jump`, s);
  await K.up('Tab'); await K.up('KeyW'); await K.up('ShiftLeft'); await until((x) => x.ground); await sleep(500);
}
// back to the editor: the selection survives, also with the key held on
s = await st(); const hint = await ev(() => document.querySelector('.hud-tabhint')?.textContent || ''); ok(/Backspace/.test(hint), 'the hint on screen names Backspace', hint);
await K.down('Tab'); await sleep(200); s = await st(); ok(s.mode === 'play', 'Tab no longer leaves play', s); await K.up('Tab');
await ev(() => app.editor.setSelection?.(['b'])); await hold('Backspace', 20); s = await until((x) => x.mode === 'edit'); await sleep(300); s = await st();
ok(s.mode === 'edit' && s.parts === parts, 'holding Backspace goes back to the editor and deletes nothing', s); await K.up('Backspace');
await ev(() => { app.editor.setSelection?.(['b']); document.activeElement?.blur?.(); }); await K.press('Backspace'); await sleep(200); s = await st(); ok(s.parts === parts - 1, 'the next Backspace deletes the selection as before', s);
// typing in a text field in play
await ev(() => app.enterPlay({})); await until((x) => x.mode === 'play' && x.ground);
await ev(() => { const i = document.createElement('input'); i.id = 'qa-i'; i.value = 'ab'; i.style.cssText = 'position:fixed;left:0;top:0;z-index:9999'; document.body.append(i); i.focus(); }); await K.press('End'); await K.press('Backspace'); await sleep(300);
ok((await st()).mode === 'play' && await ev(() => document.querySelector('#qa-i').value === 'a'), 'Backspace in a text field only deletes a letter');
const errs = A.errors.filter((e) => !/favicon|404/.test(e)); ok(!errs.length, 'no page errors', errs.slice(0, 3)); await A.close();
console.log(`\n[tab_crouch] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
