// W5a-SCHOOL (V3_WAVE5 3.4): Maker's Trail lessons clicked through with REAL pointer events in the real build at 1280x720, one lesson
// per track (B1 to B6). For every step: the lesson's pulse ring must sit on a visible control that the dock does not cover; the harness
// clicks the ring's centre with page.mouse (the maker's own click). Steps a single click cannot finish (drags in 3D, typing) are finished
// with a real click on the dock's "Skip step" button, which runs the step's demo through the same editor commands. At the end the finish
// card's "Back to my level" is clicked (in play mode the harness presses the real Tab key, as the lesson says) and the maker's own level must be back, unchanged. Screenshots land in /tmp/w5a_school/shots
// (look at them: dock beside the palette, ring on the right control, finish card).
// Usage: node dev/qa/g9_lessons.browser.mjs [--dist /tmp/w5a_school/dist] [--only b1-first-level,...]
import fs from 'fs';
import { ensureDist, puppeteer, serve, sleep, finish, flag, opt, log } from './lib.mjs';

const DIST = ensureDist({ rebuild: flag('build') });
const OUT = opt('out', '/tmp/w5a_school/shots'); fs.mkdirSync(OUT, { recursive: true });
const PICK = ['b1-first-level', 'b2-make-it-move', 'b3-collect-reveal', 'b4-shapes-styles', 'b5-patterns', 'b6-level-to-game'];
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
let pass = 0, fail = 0; const offenders = []; const rows = [];
const ok = (c, m) => { if (c) pass++; else { fail++; offenders.push(m); log('  FAIL ' + m); } return !!c; };

const P = await puppeteer(); const { srv, url } = serve(DIST);
const b = await P.launch({ headless: 'shell', protocolTimeout: 1800000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
await pg.goto(url + '?notitle', { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app?.editor && !!window.__tbSchool, { timeout: 120000 }); await sleep(900);
await pg.evaluate(() => { document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }); document.querySelector('.tb-school-offer')?.remove(); });
const ev = (f, ...a) => pg.evaluate(f, ...a);
await ev(() => app.editor.replaceLevel({ version: 1, name: 'Mine', settings: { sky: 'sunset', killY: -30, timeLimit: 0 }, parts: [{ id: 'm1', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] }, 'mine'));
const mine = () => ev(() => JSON.stringify(app.editor.store.toJSON().parts));
const mine0 = await mine();
// a real click on a dock button by its text
async function dockClick(text) {
  const c = await ev((t) => { const bt = [...document.querySelectorAll('.tb-school-dock button')].find((x) => x.textContent.trim() === t && x.offsetParent); if (!bt) return null; const r = bt.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, text);
  if (!c) return false; await pg.mouse.click(c[0], c[1]); return true;
}
const state = () => ev(() => { const r = window.__tbSchool.activeLesson(); return r ? { i: r.i, n: r.lesson.steps.length, fin: r.finished } : null; });
// the ring (target) and the dock rectangles
const geom = () => ev(() => {
  const ring = document.querySelector('.tb-school-ring'); const dock = document.querySelector('.tb-school-dock');
  const vis = ring && ring.style.display !== 'none' && ring.offsetWidth > 0; const rr = vis ? ring.getBoundingClientRect() : null; const dr = dock?.getBoundingClientRect();
  return { ring: rr && { x: rr.left + rr.width / 2, y: rr.top + rr.height / 2, w: rr.width, h: rr.height }, dock: dr && { l: dr.left, t: dr.top, r: dr.right, b: dr.bottom } };
});

for (const id of PICK.filter((x) => !ONLY.length || ONLY.includes(x))) {
  const t0 = Date.now(); let clicks = 0, skips = 0, rings = 0, keys = 0;
  await ev(async (id) => { await window.__tbSchool.startLesson(id); }, id); await sleep(700);
  let st = await state(); if (!ok(st, `${id}: did not start`)) continue;
  for (let guard = 0; guard < st.n + 4 && st && !st.fin; guard++) {
    const i = st.i; await sleep(350);
    // in play the maker leaves with the real Backspace key (play overlays sit above the editor UI)
    if (await ev(() => window.app.mode === 'play')) {
      const game = await ev(() => !!(window.app.runner && !window.app.runner.disposed));
      if (!game) { await sleep(1200); await pg.keyboard.press('Backspace'); keys++; await sleep(1200); }
      else for (let k = 0; k < 3 && (await ev(() => window.app.mode === 'play')); k++) {
        // a game run: Esc opens the pause card, its exit button leaves (the lesson says "Press Esc and choose the exit")
        await sleep(900); await pg.keyboard.press('Escape'); keys++; await sleep(700);
        const c = await ev(() => { const bt = document.querySelector('.pause .tb-act.primary'); if (!bt || !bt.offsetParent) return null; const r = bt.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        if (c) { await pg.mouse.click(c[0], c[1]); clicks++; } await sleep(1200);
      }
      st = await state(); if (!st || st.fin || st.i > i) continue;
    }
    const g = await geom();
    if (g.ring) {
      rings++;
      const inDock = g.dock && g.ring.x > g.dock.l && g.ring.x < g.dock.r && g.ring.y > g.dock.t && g.ring.y < g.dock.b;
      ok(!inDock, `${id} step ${i + 1}: the dock covers the step's target`);
      ok(g.ring.x > 0 && g.ring.x < 1280 && g.ring.y > 0 && g.ring.y < 720, `${id} step ${i + 1}: the target is off screen`);
      if (i === 0) await pg.screenshot({ path: `${OUT}/g9b-${id}-ring.png` });
      if (!inDock) { await pg.mouse.click(g.ring.x, g.ring.y); clicks++; await sleep(900); }
    }
    st = await state(); if (!st || st.fin) break;
    if (st.i === i) { ok(await dockClick('Skip step'), `${id} step ${i + 1}: no Skip step button`); skips++; await pg.waitForFunction((i) => { const r = window.__tbSchool.activeLesson(); return !r || r.i > i || r.finished; }, { timeout: 20000, polling: 150 }, i).catch(() => {}); }
    st = await state();
  }
  ok(st?.fin, `${id}: did not reach the finish card`);
  await sleep(500); await pg.screenshot({ path: `${OUT}/g9b-${id}-done.png` });
  ok(await dockClick('Back to my level'), `${id}: no "Back to my level" button on the finish card`); await sleep(900);
  ok(!(await ev(() => !!window.__tbSchool.activeLesson())), `${id}: the lesson is still running after "Back to my level"`);
  ok(await mine() === mine0, `${id}: the maker's own level is not back unchanged`);
  rows.push({ lesson: id, steps: st?.n, rings, clicks, keys, skips, s: ((Date.now() - t0) / 1000).toFixed(1) });
  log(`  ${id}: ${st?.n} steps, ${rings} targets, ${clicks} real target clicks, ${keys} Tab / Esc presses, ${skips} Skip step clicks`);
}
ok(!errors.length, 'page errors: ' + errors.slice(0, 3).join(' | '));
await b.close(); srv.close();
finish({ name: 'g9_lessons.browser', status: fail ? 'FAIL' : 'PASS', summary: `${pass} checks passed, ${fail} failed; ${rows.length} lessons clicked through`, offenders, metrics: { rows } });
