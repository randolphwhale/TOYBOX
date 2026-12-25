// Every screen gets the room it was laid out for (640 x 360 units, src/ui/handheld/pane.js), in any window, and keeps one size from its first
// frame. Found on 24 December: the main menu opened in one size and jumped to a larger one when the level behind it had loaded, and in a
// window 950 pixels high the larger one no longer fitted: the key hints lay over the buttons above them.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/screenRoom.test.mjs [--dist DIR] [--shots DIR] [--url URL]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { grid, picture, pixelSize, PIXEL_LINES, ROOM_W, ROOM_H, READABLE } from '../../../src/ui/handheld/pane.js';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 900)}`); log('  FAIL', name, e.message); } };

await test('the room, by calculation: every window size, screen density, pixel setting and look', () => {
  const was = [globalThis.window, picture.source, picture.menu], bad = []; let count = 0;
  try {
    for (const dpr of [1, 1.25, 1.5, 2]) for (let w = 640; w <= 2560; w += 64) for (let h = 360; h <= 1440; h += 9) for (const pixel in PIXEL_LINES) {
      const W = Math.floor(w * dpr), H = Math.floor(h * dpr); globalThis.window = { innerWidth: w, innerHeight: h }; picture.menu = true;
      picture.source = () => ({ w: W, h: H, size: pixelSize(H, pixel) }); const G = grid(); count++;
      if (G.W < ROOM_W - 0.01 || G.H < ROOM_H - 0.01) bad.push(`${w}x${h} at ${dpr}, ${pixel}: ${G.W.toFixed(1)} x ${G.H.toFixed(1)} units`);
      if (G.u < READABLE - 0.01) bad.push(`${w}x${h} at ${dpr}, ${pixel}: a unit is ${G.u.toFixed(2)} pixels`);
    }
  } finally { [globalThis.window, picture.source, picture.menu] = was; }
  assert.ok(count > 40000); assert.deepEqual(bad.slice(0, 8), [], `${bad.length} of ${count}`);
});

const { pg, errors, close, url } = await openApp(opt('dist', DIST), { width: 1500, height: 940 }); const ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
// what stands on something else, sticks out of its button or leaves the window. Lists that scroll are measured where they show
const crowded = () => ev(() => {
  const root = [...document.querySelectorAll('.tb-ctrl,.pause-card,.tbf')].find((e) => e.getClientRects().length && !e.closest('.tb-hidden,.tbf-hidden')) || document.body, out = [], name = (e) => (e.className.split?.(' ')[0] || e.tagName) + ' "' + e.textContent.trim().slice(0, 24) + '"';
  const shows = (e) => { let r = e.getBoundingClientRect(); r = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let p = e; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.visibility === 'hidden' || +c.opacity < 0.05) return null; if (p !== e && /auto|scroll|hidden/.test(c.overflowX + c.overflowY)) { const q = p.getBoundingClientRect(); r = { l: Math.max(r.l, q.left), t: Math.max(r.t, q.top), r: Math.min(r.r, q.right), b: Math.min(r.b, q.bottom) }; } } return r.r - r.l > 3 && r.b - r.t > 3 ? r : null; };
  const all = [...root.querySelectorAll('button,.tbf-hints .tb-hintbar>span,.tbf-logo,h1,h2')].map((e) => [e, shows(e)]).filter((q) => q[1]);
  all.forEach(([a, p], i) => {
    if (p.l < -2 || p.t < -2 || p.r > innerWidth + 2 || p.b > innerHeight + 2) out.push(name(a) + ' leaves the window');
    for (const [b, q] of all.slice(i + 1)) if (!a.contains(b) && !b.contains(a) && Math.min(p.r, q.r) - Math.max(p.l, q.l) > 3 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 3) out.push(name(a) + ' on ' + name(b));
    if (a.tagName === 'BUTTON') { const w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT), box = a.getBoundingClientRect(); for (let t; (t = w.nextNode());) { if (!t.data.trim() || t.parentElement.closest('.hh-text,.tb-key-say')) continue; const g = document.createRange(); g.selectNodeContents(t); const r = g.getBoundingClientRect(); if (r.width && (r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 4 || r.bottom > box.bottom + 4)) out.push(`"${t.data.trim().slice(0, 24)}" sticks out of its button`); } }
  }); return out;
});
const SIZES = [[1500, 940], [1920, 950], [1366, 650], [1280, 720], [1024, 768], [880, 576]];
const everywhere = async (what, go, screens) => {
  const bad = [];
  for (const [w, h] of SIZES) { await pg.setViewport({ width: w, height: h }); for (const s of screens) { await go(s); await sleep(420); const c = await crowded(); if (c.length) bad.push(`${w}x${h} ${s}: ${c.slice(0, 3).join(', ')}`); if (shots) await pg.screenshot({ path: `${shots}/${what}-${s}-${w}.png` }); } }
  assert.deepEqual(bad, [], `${bad.length} crowded`);
};

try {
  await test('the main menu keeps one size from its first frame, while the level behind it loads', async () => {
    await pg.evaluateOnNewDocument(() => { const log = (window.__sizes = []), look = () => { const r = document.querySelector('.tbf'), u = r?.style.getPropertyValue('--u'); if (u && log.at(-1) !== u + (r.classList.contains('tight') ? ' tight' : '')) log.push(u + (r.classList.contains('tight') ? ' tight' : '')); requestAnimationFrame(look); }; requestAnimationFrame(look); });
    await pg.goto(url + (url.includes('?') ? '&' : '?') + 'title', { waitUntil: 'load' }); await until(() => window.__tbFront?.visible); await ev(() => window.__tbFront.go('menu'));
    await until(() => window.app?.mode === 'play' && !!window.app.front); await sleep(1500); const sizes = await ev(() => window.__sizes); assert.equal(sizes.length, 1, 'sizes one after the other: ' + sizes.join(', '));
  });
  await test('the main menus: nothing on top of anything else, nothing cut off', () => everywhere('front', (s) => ev((x) => { const F = window.__tbFront; if (F.screen !== x) F.go(x); }, s), ['menu', 'games', 'make', 'school', 'settings']));
  await test('the pause menu: the same', async () => {
    await pg.goto(url, { waitUntil: 'load' }); await until(() => !!window.app?.editor); await ev(() => app.enterPlay({})); await until(() => app.mode === 'play' && !!app.world?.player); await ev(() => app.pauseGame()); await until(() => app.pause.visible);
    await everywhere('pause', (s) => ev((x) => app.pause.open(x), s), ['main', 'options', 'sound', 'extras', 'moves']);
  });
  assert.deepEqual(errors, []);
} catch (e) { offenders.push(String(e.stack || e).slice(0, 400)); }
await close(); finish({ name: 'screenRoom', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders, notes: [] });
