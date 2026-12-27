// W5a-FRONT acceptance (V3_WAVE5 2.3): the play-first front end in the real build (puppeteer, ?title: headless runs skip the title).
//   boot     title painted <= 2.5 s (window.__toyboxBoot.titleAt), editor not needed for the title, menu or Game Select
//   first    fresh profile -> Enter -> "How do you want to play?" (pick, live test, Enter) -> "What first?": every branch lands where
//            it says (Learn: Hero Camp game runs; Play: the flagship runs; Build with a lesson / straight in: the editor is up); Skip
//            lands on the main menu; the second boot goes title -> menu (no first run)
//   walk     every front screen reached with the keyboard only, in both control modes (Keys + Mouse: WASD; Two Hands: arrows and
//            I J K L), Esc goes back exactly one level from each, nothing traps focus
//   nav      menu.nav rules on the front screens at 30 / 60 / 144 fps (manual MenuNav ticks): tap = 1 move, 1 s hold = MenuNav's count
//            (or fewer when it stops at the edge), Esc = back one level
//   game     Game Select > Play a built-in game -> its title screen; quitting comes back to Game Select; pause > Settings overlays the
//            pause card and Esc returns to it; pause > Edit level makes a maker copy (built-in games are read-only)
//   skip     ?notitle and a #lvl= share link boot straight into the editor even with toybox.forceTitle = 1
//   storage  localStorage throwing on every call: title, first run, menu, Settings changes (kept in memory) all work
//   shots    every screen at 1280x720 and 1024x640 -> /tmp/w5a_front/shots (look at them)
// Usage: node dev/qa/g10_front.browser.mjs [--dist /tmp/w5a_front/dist] [--build] [--only boot,first,walk,nav,game,skip,storage,shots] [--json]
import fs from 'fs';
import { puppeteer, serve, sleep, flag, opt, log, finish, table, ROOT } from './lib.mjs';
import { execSync } from 'child_process';

const DIST = opt('dist', '/tmp/w5a_front/dist');
const SHOTS = opt('shots', '/tmp/w5a_front/shots');
if (flag('build') || !fs.existsSync(DIST + '/index.html')) execSync(`npx vite build --outDir ${DIST} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const want = (k) => !ONLY.length || ONLY.includes(k);
const rows = [], offenders = [];
const check = (group, name, ok, info = '') => { rows.push({ group, check: name, result: ok ? 'PASS' : 'FAIL', info: String(info).slice(0, 90) }); if (!ok) offenders.push(`${group}/${name}: ${info}`); return ok; };

const pp = await puppeteer(); const { srv, url } = serve(DIST);
const browser = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
async function page({ w = 1280, h = 720, query = '?title', hash = '', throwStorage = false, keepProfile = null } = {}) {
  const ctx = keepProfile || await browser.createBrowserContext();
  const pg = await ctx.newPage(); await pg.setViewport({ width: w, height: h });
  const errors = []; pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200))); pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  if (throwStorage) await pg.evaluateOnNewDocument(() => { const boom = () => { throw new Error('QA: storage denied'); }; for (const k of ['getItem', 'setItem', 'removeItem', 'key', 'clear']) Storage.prototype[k] = boom; Object.defineProperty(Storage.prototype, 'length', { get: boom }); });
  const t0 = Date.now();
  await pg.goto(url + query + hash, { waitUntil: 'load' });
  return { pg, ctx, errors, t0 };
}
const until = (pg, fn, ms = 60000, arg) => pg.waitForFunction(fn, { timeout: ms, polling: 50 }, arg);
const screen = (pg) => pg.evaluate(() => (window.__tbFront?.visible ? window.__tbFront.screen : null));
async function tap(pg, code, n = 1) { for (let i = 0; i < n; i++) { await pg.keyboard.down(code); await sleep(70); await pg.keyboard.up(code); await sleep(170); } }
const ready = (pg) => until(pg, () => !!window.app && !!window.__tbFront?.app, 90000);
async function shot(pg, name) { try { await pg.screenshot({ path: `${SHOTS}/${name}.png` }); } catch (e) {} }
// focus the control matching sel by walking with the keyboard only (geometric nav), then press confirm
async function keyTo(pg, sel, keys, max = 24) {
  const been = new Set(); // back at a control it already left that way (a tall tile beside two short ones): it goes sideways first
  for (let i = 0; i < max; i++) {
    const at = await pg.evaluate((sel) => { const c = window.__tbFront?.nav?.current; const t = document.querySelector('.tbf ' + sel); if (!t) return 'missing'; if (c === t || (c && t.contains(c))) return 'here'; const a = c?.getBoundingClientRect(), b = t.getBoundingClientRect(); if (!a) return ['down', 'down', '']; const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2); const across = dx > 0 ? 'right' : 'left', along = dy > 0 ? 'down' : 'up'; return Math.abs(dy) > 8 ? [along, Math.abs(dx) > 8 ? across : along, c.outerHTML] : [across, across, c.outerHTML]; }, sel);
    if (at === 'missing') return false;
    if (at === 'here') return true;
    await tap(pg, keys[at[been.has(at[2]) ? 1 : 0]]); been.add(at[2]);
  }
  return false;
}
const KM = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', confirm: 'Enter' };
const TH = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', confirm: 'Enter' };
const IJKL = { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', confirm: 'Enter' };

try {
  // ---------------------------------------------------------------- boot + first run (one fresh profile per branch)
  if (want('boot') || want('first')) {
    for (const branch of ['learn', 'play', 'lesson', 'editor', 'skip']) {
      const { pg, ctx, errors } = await page();
      await until(pg, () => !!document.querySelector('.tbf .tb-title-logo'), 30000);
      const boot = await pg.evaluate(() => window.__toyboxBoot || {});
      if (branch === 'learn' && want('boot')) {
        check('boot', 'title painted <= 2.5 s', boot.titleAt > 0 && boot.titleAt <= 2500, `titleAt ${boot.titleAt} ms`);
        await shot(pg, 'title_css_1280');
      }
      await ready(pg); await sleep(500);
      if (branch === 'learn') { check('boot', 'front visible, editor hidden', await pg.evaluate(() => window.__tbFront.visible && !app.editor?.active), await pg.evaluate(() => app.mode)); }
      await tap(pg, 'Enter'); await sleep(300);
      const s1 = await screen(pg);
      if (!check('first', branch + ': Enter -> first run', s1 === 'firstrun', s1)) { await ctx.close(); continue; }
      if (branch === 'skip') {
        await pg.click('.tbf [data-act=skip]'); await sleep(300);
        check('first', 'skip -> main menu', (await screen(pg)) === 'menu', await screen(pg));
        // second boot of the same profile: title -> menu
        const p2 = await page({ keepProfile: ctx }); await until(p2.pg, () => !!document.querySelector('.tbf .tb-title-logo'), 30000); await ready(p2.pg); await sleep(300);
        await tap(p2.pg, 'Enter'); await sleep(300);
        check('first', 'second boot: title -> menu', (await screen(p2.pg)) === 'menu', await screen(p2.pg));
        await ctx.close(); continue;
      }
      // step 1: pick Keys + Mouse with the keyboard, run the live test (move, jump, look), Enter goes on
      await tap(pg, 'Enter'); await sleep(200); // the focused card (Keys + Mouse) starts the test
      await tap(pg, 'KeyW'); await tap(pg, 'Space'); await pg.mouse.move(300, 300); await pg.mouse.move(600, 400, { steps: 8 }); await sleep(250);
      const got = await pg.evaluate(() => [...document.querySelectorAll('.tbf-test > span')].map((s) => s.classList.contains('ok')));
      if (branch === 'learn') { check('first', 'live test lights move / jump / look', got.length === 3 && got.every(Boolean), JSON.stringify(got)); await shot(pg, 'firstrun1_test_1280'); }
      await tap(pg, 'Enter'); await sleep(300);
      const st = await pg.evaluate(() => window.__tbFront.stack.at(-1)?.params?.step);
      check('first', branch + ': step 2 after the test', st === 2, st);
      if (branch === 'learn') await shot(pg, 'firstrun2_1280');
      await pg.click(`.tbf [data-first="${branch}"]`);
      if (branch === 'learn' || branch === 'play') {
        const id = branch === 'learn' ? 'tb-school' : 'tb-unboxing';
        const ok = await until(pg, (id) => window.app?.runner?.game?.id === id, 30000, id).then(() => true, () => false);
        check('first', `${branch} -> ${id} runs`, ok, await pg.evaluate(() => window.app?.runner?.game?.id || window.app?.mode));
      } else {
        const ok = await until(pg, () => !!window.app?.editor?.active && !window.__tbFront.visible, 30000).then(() => true, () => false);
        check('first', `${branch} -> editor`, ok, await pg.evaluate(() => window.app?.mode));
      }
      const fr = await pg.evaluate(() => JSON.parse(localStorage.getItem('toybox.front.v1') || '{}').firstRun);
      check('first', branch + ': remembered', fr?.done === true, JSON.stringify(fr));
      if (errors.length) check('first', branch + ': no page errors', false, errors[0]);
      await ctx.close();
    }
  }

  // ---------------------------------------------------------------- keyboard walk in both control modes
  if (want('walk')) {
    for (const [mode, keys, preset] of [['km', KM, null], ['th', TH, 'arrows'], ['th', IJKL, 'ijkl']]) {
      const { pg, ctx, errors } = await page({ query: '?title' });
      await pg.evaluate((mode, preset) => { localStorage.setItem('toybox.front.v1', JSON.stringify({ firstRun: { done: true } })); localStorage.setItem('toybox.controls.v1', JSON.stringify({ v: 1, scheme: mode, thPreset: preset || 'arrows' })); }, mode, preset);
      await pg.reload({ waitUntil: 'load' }); await ready(pg); await sleep(400);
      const label = mode + (preset ? '/' + preset : '');
      await tap(pg, 'Enter'); await sleep(250);
      check('walk', label + ': title -> menu', (await screen(pg)) === 'menu', await screen(pg));
      for (const tile of ['play', 'make', 'school', 'sets', 'settings', 'credits']) {
        const ok = await keyTo(pg, `[data-tile="${tile}"]`, keys);
        await tap(pg, 'Enter'); await sleep(350);
        const s = await screen(pg); const wantS = tile === 'play' ? 'games' : tile;
        check('walk', `${label}: menu > ${tile}`, ok && s === wantS, `reached=${ok} screen=${s}`);
        if (tile === 'settings') { // Q / R tabs walk every tab and come back
          const tabs = []; for (let i = 0; i < 6; i++) { tabs.push(await pg.evaluate(() => document.querySelector('.tbf [data-settings]')?.dataset.settings)); await tap(pg, 'KeyR'); await sleep(120); }
          check('walk', `${label}: settings tabs with R`, new Set(tabs).size === 6, tabs.join(','));
        }
        await tap(pg, 'Escape'); await sleep(300);
        check('walk', `${label}: Esc from ${wantS} -> menu`, (await screen(pg)) === 'menu', await screen(pg));
      }
      await tap(pg, 'Escape'); await sleep(250);
      check('walk', label + ': Esc from menu -> title', (await screen(pg)) === 'title', await screen(pg));
      if (errors.length) check('walk', label + ': no page errors', false, errors[0]);
      await ctx.close();
    }
  }

  // ---------------------------------------------------------------- menu.nav rules on the front screens
  if (want('nav')) {
    const { pg, ctx } = await page();
    await pg.evaluate(() => localStorage.setItem('toybox.front.v1', JSON.stringify({ firstRun: { done: true } })));
    await pg.reload({ waitUntil: 'load' }); await ready(pg); await sleep(400);
    const DELAY = 0.32, REPEAT = 0.11;
    const expected = (frames, fps) => { const held = (frames - 1) / fps; let n = 1; if (held + 1e-9 >= DELAY) n += Math.floor((held - DELAY) / REPEAT + 1e-9) + 1; return n; };
    const tick = (fps, ms) => pg.evaluate((fps, n) => { for (let i = 0; i < n; i++) globalThis.__tbMenuNav.tick(1 / fps); }, fps, Math.max(1, Math.round((ms / 1000) * fps)));
    const info = () => pg.evaluate(() => globalThis.__tbMenuNav.focus());
    for (const [scr, key] of [['menu', 'KeyD'], ['games', 'KeyS'], ['settings', 'KeyS']]) {
      for (const fps of [30, 60, 144]) {
        const open = async () => { await pg.evaluate((s) => { const F = window.__tbFront; F.show(s === 'menu' ? 'menu' : s); }, scr); await sleep(250); await pg.evaluate(() => { globalThis.__tbMenuNav.manual = true; }); await tick(60, 200); };
        const run = async (ms) => {
          await open(); const i0 = await info(); let frames = 0;
          await pg.keyboard.down(key); const n = Math.max(1, Math.round((ms / 1000) * fps));
          for (let f = 0; f < n; f++) { frames++; await pg.evaluate((fps) => globalThis.__tbMenuNav.tick(1 / fps), fps); }
          await pg.keyboard.up(key); await tick(fps, 300); const i1 = await info();
          return { moves: (i1?.moves ?? 0) - (i0?.moves ?? 0), want: expected(frames, fps) };
        };
        const t = await run(70), hd = await run(1000);
        await pg.keyboard.down('Escape'); await tick(fps, 70); await pg.keyboard.up('Escape'); await tick(fps, 150);
        const back = await screen(pg);
        await pg.evaluate(() => { globalThis.__tbMenuNav.manual = false; });
        const backOk = scr === 'menu' ? back === 'title' : back === 'menu';
        check('nav', `${scr} @${fps}fps`, t.moves === 1 && hd.moves >= 1 && hd.moves <= Math.min(8, hd.want) && backOk, `tap=${t.moves} hold=${hd.moves}/${hd.want} back->${back}`);
      }
    }
    await ctx.close();
  }

  // ---------------------------------------------------------------- built-in game round trip, pause > Settings, Edit level
  if (want('game')) {
    const { pg, ctx, errors } = await page();
    await pg.evaluate(() => localStorage.setItem('toybox.front.v1', JSON.stringify({ firstRun: { done: true } })));
    await pg.reload({ waitUntil: 'load' }); await ready(pg); await sleep(400);
    await pg.evaluate(() => window.__tbFront.show('games')); await sleep(400);
    await pg.click('.tbf [data-game="tb-grandprix"] [data-act="play"]');
    const run = await until(pg, () => window.app?.runner?.phase === 'title', 30000).then(() => true, () => false);
    check('game', 'Play -> the game title screen', run && !(await pg.evaluate(() => window.__tbFront.visible)), await pg.evaluate(() => window.app?.runner?.phase));
    await shot(pg, 'game_title_1280');
    await pg.evaluate(() => window.app.runner.exit()); await sleep(600);
    check('game', 'quit -> back to Game Select', (await screen(pg)) === 'games', await screen(pg));
    // into a level: start the game on slot 0, then pause
    await pg.evaluate(() => { const F = window.__tbFront; return F.playGame('tb-grandprix'); });
    await until(pg, () => window.app?.runner?.phase === 'title', 30000).catch(() => {});
    await pg.evaluate(() => window.app.runner.start(0, { fresh: true })); await sleep(800);
    await pg.evaluate(() => { const r = window.app.runner; if (r.phase !== 'play') { const g = r.game; const id = g.worlds[0]?.levels[0] || Object.keys(g.levels)[0]; r.travelTo(id, { force: true }); } });
    const inLevel = await until(pg, () => !!window.app?.world && window.app.runner?.phase === 'play', 40000).then(() => true, () => false);
    check('game', 'a level of the game runs', inLevel, await pg.evaluate(() => window.app?.runner?.phase));
    if (inLevel) {
      await pg.evaluate(() => window.app.pauseGame()); await sleep(300);
      check('game', 'pause menu offers Settings + Edit level', await pg.evaluate(() => { const p = app.pause, has = (b) => p.focusOn(b) && !b.classList.contains('tb-hidden'); return has(p.editBtn) && has(p.setBtn); }), '');
      await pg.click('.pause-settings'); await sleep(500);
      const ov = await pg.evaluate(() => ({ v: window.__tbFront.visible, o: window.__tbFront.overlay, s: window.__tbFront.screen, top: __tbUi.top()?.id }));
      check('game', 'pause > Settings overlays the pause card', ov.v && ov.o && ov.s === 'settings' && ov.top === 'front', JSON.stringify(ov));
      await shot(pg, 'settings_overlay_1280');
      await tap(pg, 'Escape'); await sleep(300);
      const after = await pg.evaluate(() => ({ v: window.__tbFront.visible, top: __tbUi.top()?.id, pause: !document.querySelector('.pause').classList.contains('tb-hidden') }));
      check('game', 'Esc -> back to the pause card', !after.v && after.top === 'pause' && after.pause, JSON.stringify(after));
      // Helping Hand (I6): only offered when the game opts in; the switch is per save, the skip shows once runner.canSkip()
      const hh = await pg.evaluate(async () => {
        const r = window.app.runner, q = (s) => document.querySelector(s), p = window.app.pause, helps = () => p.focusOn(p.assistBtn), skips = () => p.focusOn(p.skipBtn);
        const re = () => { window.app.pause.hide(); window.app.pauseGame(); };
        const o = { none: !helps() };
        const old = r.game.options.assist, oldF = r.save.fails; r.game.options.assist = { skipAfter: 2 }; re();
        o.skip0 = skips(); o.row = helps(); q('.pause-assist').click(); o.on = r.assistOn();
        r.save.fails = () => 5; re(); o.skip1 = skips();
        r.setAssist(false); r.save.fails = oldF; r.game.options.assist = old; re(); o.after = !helps(); return o;
      });
      check('game', 'Helping Hand: hidden unless offered, switch + skip', hh.none && hh.row && !hh.skip0 && hh.on && hh.skip1 && hh.after, JSON.stringify(hh));
      const before = await pg.evaluate(() => JSON.parse(localStorage.getItem('toybox.games.v1') || '{}'));
      await pg.evaluate(() => app.pause.focusOn(app.pause.editBtn)); await pg.click('.pause-edit');
      const ed = await until(pg, () => !!window.app?.editor?.active, 30000).then(() => true, () => false);
      await sleep(800);
      const copy = await pg.evaluate(() => { const b = window.__tbGameBoard?.currentGame?.(); return b ? { id: b.id, title: b.title, of: b.copyOf?.id } : null; });
      check('game', 'pause > Edit level -> a maker copy in the editor', ed && copy && copy.of === 'tb-grandprix' && !Object.keys(before).includes(copy.id), JSON.stringify(copy));
      await shot(pg, 'edit_copy_1280');
    }
    if (errors.length) check('game', 'no page errors', false, errors[0]);
    await ctx.close();
  }

  // ---------------------------------------------------------------- skip rules
  if (want('skip')) {
    for (const [name, q, hash] of [['?notitle', '?notitle', ''], ['#lvl= share link', '', '#lvl=QA']]) {
      const { pg, ctx } = await page({ query: q });
      await pg.evaluate(() => localStorage.setItem('toybox.forceTitle', '1'));
      await pg.goto(url + q + hash, { waitUntil: 'load' }); await until(pg, () => !!window.app, 90000); await sleep(600);
      const st = await pg.evaluate(() => ({ front: !!window.__tbFront?.visible, editor: !!window.app?.editor?.active || window.app?.mode === 'play' }));
      check('skip', name + ' skips the title', !st.front && st.editor, JSON.stringify(st));
      await ctx.close();
    }
    const { pg, ctx } = await page({ query: '' }); await until(pg, () => !!window.app, 90000); await sleep(400);
    check('skip', 'headless without forceTitle skips the title', !(await pg.evaluate(() => !!window.__tbFront?.visible)), '');
    // the editor's Title screen command brings the front end up on demand
    await pg.evaluate(() => window.app.editor.ui.showTitle()); await until(pg, () => !!window.__tbFront?.visible, 20000).catch(() => {});
    check('skip', 'Browse > Title screen opens the front end', (await screen(pg)) === 'menu', await screen(pg));
    await ctx.close();
  }

  // ---------------------------------------------------------------- storage throwing on every call
  if (want('storage')) {
    const { pg, ctx, errors } = await page({ throwStorage: true });
    const t = await until(pg, () => !!document.querySelector('.tbf .tb-title-logo'), 30000).then(() => true, () => false);
    check('storage', 'title paints', t, '');
    await ready(pg); await sleep(400);
    await tap(pg, 'Enter'); await sleep(300);
    check('storage', 'first run shows', (await screen(pg)) === 'firstrun', await screen(pg));
    await pg.click('.tbf [data-act=skip]'); await sleep(300);
    check('storage', 'skip -> menu', (await screen(pg)) === 'menu', await screen(pg));
    await pg.evaluate(() => window.__tbFront.go('settings', { tab: 'display' })); await sleep(300);
    await pg.click('.tbf [data-opt=hud] button:nth-child(4)'); await sleep(200);
    const hud = await pg.evaluate(() => ({ s: window.app.settings().display.hud, attr: document.documentElement.dataset.tbHudScale }));
    check('storage', 'a Settings change is kept in memory and applied', hud.s === 1.15 && hud.attr === '1.15', JSON.stringify(hud));
    await pg.evaluate(() => window.__tbFront.go('settings', { tab: 'data' })); await sleep(300);
    check('storage', 'Data tab renders', await pg.evaluate(() => !!document.querySelector('.tbf [data-opt=storage]')), '');
    await pg.evaluate(() => window.__tbFront.show('games')); await sleep(400);
    check('storage', 'Game Select renders', await pg.evaluate(() => document.querySelectorAll('.tbf .tbf-box').length >= 8), '');
    const fatal = errors.filter((e) => /pageerror/.test(e));
    check('storage', 'no uncaught errors', !fatal.length, fatal[0] || '');
    await ctx.close();
  }

  // ---------------------------------------------------------------- screenshots of every screen at two sizes
  if (want('shots')) {
    for (const [w, h] of [[1280, 720], [1024, 640]]) {
      const { pg, ctx } = await page({ w, h });
      await pg.evaluate(() => localStorage.setItem('toybox.front.v1', JSON.stringify({ firstRun: { done: true } })));
      await pg.reload({ waitUntil: 'load' }); await ready(pg); await sleep(2500);
      const list = [['title', {}], ['menu', {}], ['games', {}], ['make', {}], ['school', {}], ['sets', {}], ['credits', {}], ['copy', { id: 'tb-unboxing' }], ['firstrun', {}], ['firstrun', { step: 2 }],
        ...['controls', 'camera', 'sound', 'display', 'game', 'data'].map((t) => ['settings', { tab: t }])];
      for (const [s, p] of list) {
        await pg.evaluate((s, p) => { const F = window.__tbFront; if (s === 'title' || s === 'menu') F.show(s); else { F.show('menu'); F.go(s, p); } }, s, p); await sleep(s === 'games' ? 1500 : 700);
        const name = `${s}${p.tab ? '_' + p.tab : p.step ? '_' + p.step : ''}_${w}`;
        await shot(pg, name);
        const clipped = await pg.evaluate(() => { const c = document.querySelector('.tbf-screen'); if (!c) return 'none'; const r = c.getBoundingClientRect(); return r.top < -1 || r.bottom > innerHeight - 40 || r.left < -1 || r.right > innerWidth + 1 ? `${Math.round(r.top)}..${Math.round(r.bottom)}` : ''; });
        check('shots', `${name} fits`, clipped === '', clipped);
      }
      await ctx.close();
    }
  }
} catch (e) { check('harness', 'ran', false, e.stack || e.message); }
finally { try { await browser.close(); } catch (e) {} srv.close(); }

log(table(rows, ['group', 'check', 'result', 'info']));
const fails = rows.filter((r) => r.result !== 'PASS').length;
finish({ name: 'g10_front', status: fails ? 'FAIL' : 'PASS', summary: `${rows.length - fails}/${rows.length} checks pass; shots in ${SHOTS}`, offenders, metrics: { checks: rows.length, fails } });
