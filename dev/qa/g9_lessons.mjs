// W5a-SCHOOL (V3_WAVE5 3.4). Maker's Trail lessons cannot rot: in the real build (headless chromium, the real editor), for EVERY lesson
// on a fresh scratch level, each step's done() is false on entry, its demo() ("Do it for me": the same editor commands a maker uses) makes
// done() true, and the runner moves on in order. Then the finished scratch level plays (a World starts with a hero), and the maker's own
// level is byte-identical after the lesson (park / restore). Also: kill-and-reload mid-lesson resumes at the same step.
// Usage: node dev/qa/g9_lessons.mjs [--build] [--dist /tmp/w5a_school/dist] [--only b1-first-level,b3] [--json] [--shots]
import fs from 'fs';
import { ensureDist, puppeteer, serve, sleep, finish, flag, opt, log } from './lib.mjs';

const DIST = ensureDist({ rebuild: flag('build') });
const ONLY = (opt('only', '') || '').split(',').map((x) => x.trim()).filter(Boolean);
const SHOTS = flag('shots'), OUT = opt('out', '/tmp/w5a_school/shots'); if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const offenders = []; const metrics = { lessons: 0, steps: 0, ms: {} };
const ok = (c, m) => { if (c) pass++; else { fail++; offenders.push(m); log('  FAIL ' + m); } return !!c; };

const P = await puppeteer(); const { srv, url } = serve(DIST);
const b = await P.launch({ headless: 'shell', protocolTimeout: 1800000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message.slice(0, 300))); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
const boot = async () => {
  await pg.goto(url + '?notitle', { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app?.editor && !!window.__tbSchool, { timeout: 120000 }); await sleep(900);
  await pg.evaluate(() => { document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }); document.querySelector('.tb-school-offer')?.remove(); });
};
await boot();
const ev = (f, ...a) => pg.evaluate(f, ...a);
// the maker's own level (must survive every lesson untouched)
await ev(() => { const ed = app.editor; ed.replaceLevel({ version: 1, name: 'Mine', settings: { sky: 'sunset', killY: -30, timeLimit: 0 }, parts: [{ id: 'm1', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'm2', type: 'coin', pos: [1, 1.5, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { $group: 'Mine' } }] }, 'mine'); });
// content hash: empty ext defaults a panel may fill in ({rules: [], dialogues: {}, v...}) are not a change to the maker's level
const mineHash = () => ev(() => { const l = app.editor.store.toJSON(); if (l.ext) { for (const k of Object.keys(l.ext)) { const v = l.ext[k]; if (k === 'v' || v == null || (typeof v === 'object' && !Object.keys(v).length)) delete l.ext[k]; } if (!Object.keys(l.ext).length) delete l.ext; } return JSON.stringify(l); });
const mine0 = await mineHash();
const gamesNow = () => ev(() => Object.keys(localStorage).filter((k) => k.startsWith('toybox.game.')).sort().join(',') + ':' + (window.__tbGameBoard?.currentGame?.()?.id || '-'));
const games0 = await gamesNow();
const lessons = await ev(() => window.__tbSchool.LESSONS.map((L) => ({ id: L.id, track: L.track, n: L.steps.length })));
const want = (L) => !ONLY.length || ONLY.some((o) => L.id === o || L.id.startsWith(o) || L.track.toLowerCase() === o.toLowerCase());
log(`g9_lessons: ${lessons.length} lessons (${lessons.filter(want).length} selected)`);

for (const L of lessons.filter(want)) {
  const t0 = Date.now(); metrics.lessons++;
  await ev(async (id) => { await window.__tbSchool.startLesson(id); }, L.id); await sleep(300);
  // tours build their steps from a built-in level's notes when they start
  if (!L.n) { L.n = await ev(() => window.__tbSchool.activeLesson()?.lesson.steps.length || 0); if (!ok(L.n > 0, `${L.id}: did not start (no steps)`)) continue; }
  for (let i = 0; i < L.n; i++) {
    const st = await ev(() => { const r = window.__tbSchool.activeLesson(); return r ? { i: r.i, done: r.isDone(), fin: r.finished } : null; });
    if (!ok(st && st.i === i, `${L.id}: runner is at step ${st?.i} (expected ${i})`)) break;
    ok(!st.done, `${L.id} step ${i + 1}: done() is already true before the maker did anything`);
    if (SHOTS) await pg.screenshot({ path: `${OUT}/g9-${L.id}-${i + 1}.png` });
    const r = await ev(async () => { const r = window.__tbSchool.activeLesson(); const ok = await r.doIt(); return ok; });
    ok(r, `${L.id} step ${i + 1}: demo() threw`);
    const moved = await pg.waitForFunction((i) => { const r = window.__tbSchool.activeLesson(); return !r || r.i > i || r.finished; }, { timeout: 25000, polling: 100 }, i).then(() => true).catch(() => false);
    metrics.steps++;
    if (!ok(moved, `${L.id} step ${i + 1}: demo() did not make done() true`)) { await ev(() => { const r = window.__tbSchool.activeLesson(); r?.skipStep(); }); await sleep(400); }
  }
  ok(await ev(() => !!window.__tbSchool.activeLesson()?.finished), `${L.id}: lesson did not finish`);
  if (SHOTS) await pg.screenshot({ path: `${OUT}/g9-${L.id}-done.png` });
  // the scratch level the maker made plays
  const played = await ev(async () => {
    const r = window.__tbSchool.activeLesson(); if (!r) return 'no runner';
    if (app.mode === 'play') app.leavePlay?.(); await new Promise((q) => setTimeout(q, 300));
    if (r.lesson.finish?.play === false) return 'skip';
    app.editor.play(); const t = Date.now(); while (Date.now() - t < 20000 && !(app.mode === 'play' && app.world?.ctx?.player)) await new Promise((q) => setTimeout(q, 100));
    const okp = app.mode === 'play' && !!app.world?.ctx?.player; await new Promise((q) => setTimeout(q, 500)); app.leavePlay?.(); await new Promise((q) => setTimeout(q, 400)); return okp ? 'ok' : 'did not start';
  });
  ok(played === 'ok' || played === 'skip', `${L.id}: the finished lesson level does not play (${played})`);
  await ev(() => window.__tbSchool.endLesson()); await sleep(250);
  { const h1 = await mineHash(); if (!ok(h1 === mine0, `${L.id}: the maker's own level changed after the lesson`)) { let k = 0; while (k < h1.length && h1[k] === mine0[k]) k++; log('    was: ' + mine0.slice(Math.max(0, k - 60), k + 140)); log('    now: ' + h1.slice(Math.max(0, k - 60), k + 140)); } }
  ok(await gamesNow() === games0, `${L.id}: the lesson left a game behind in the Library (or changed the open game)`);
  metrics.ms[L.id] = Date.now() - t0;
  log(`  ${L.id}: ${L.n} steps, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

// resume after a reload: start a lesson, do one step, reload, the same lesson is back at step 2 and the maker's level is untouched on disk
if (!ONLY.length || ONLY.includes('resume')) {
  await ev(async () => { await window.__tbSchool.startLesson('b1-move-turn-size'); });
  await sleep(300); await ev(async () => { await window.__tbSchool.activeLesson().doIt(); }); await sleep(500);
  const before = await ev(() => window.__tbSchool.activeLesson()?.i);
  await boot();
  await pg.waitForFunction(() => !!window.__tbSchool?.activeLesson?.(), { timeout: 15000 }).catch(() => {});
  const after = await ev(() => { const r = window.__tbSchool.activeLesson(); return r ? { id: r.lesson.id, i: r.i } : null; });
  ok(after && after.id === 'b1-move-turn-size' && after.i === before, `resume: expected b1-move-turn-size step ${before}, got ${JSON.stringify(after)}`);
  await ev(() => window.__tbSchool.endLesson()); await sleep(300);
  ok(await mineHash() === mine0, 'resume: the maker\'s own level changed across the reload');
}

ok(!errors.length, 'page errors: ' + errors.slice(0, 4).join(' | '));
await b.close(); srv.close();
finish({ name: 'g9_lessons', status: fail ? 'FAIL' : 'PASS', summary: `${pass} checks passed, ${fail} failed; ${metrics.lessons} lessons, ${metrics.steps} steps`, offenders, metrics });
