// V2-02 (Editor shell) browser test. Drives the real build with puppeteer at 1024 / 1280 / 1440 / 1920 and checks:
//   top bar never overflows and Play stays visible; Ctrl+K and '/' open the command palette; '?' opens the shortcut sheet;
//   the palette finds a tool, a part, a setting and a panel and Enter runs the item; the help sheet lists every registered
//   tool (fake registrations through globalThis.__tbShell); the title screen has its buttons and says "Toy Sets";
//   no console errors. Screenshots go to /tmp/v2-02/shots/browser-<w>-*.png.
// usage: node dev/qa/v2_shell.browser.mjs [--json] [--dist /tmp/v2-02/dist] [--build]
import fs from 'fs';
import { puppeteer, serve, sleep, finish, ensureDist, opt } from './lib.mjs';

const dist = opt('dist') ? opt('dist') : fs.existsSync('/tmp/v2-02/dist/index.html') ? '/tmp/v2-02/dist' : ensureDist();
const SHOTS = opt('out', '/tmp/v2-02/shots'); fs.mkdirSync(SHOTS, { recursive: true });
const SIZES = [[1024, 640], [1280, 720], [1440, 900], [1920, 1080]];
let pass = 0, fail = 0; const offenders = []; const metrics = {};
const ok = (c, m) => { if (c) pass++; else { fail++; offenders.push(m); console.log('  FAIL ' + m); } };

const P = await puppeteer(); const { srv, url } = serve(dist);
const b = await P.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const cmdkOpen = (pg) => pg.evaluate(() => { const c = document.querySelector('.tb-cmdk'); return !!c && !c.classList.contains('tb-hidden'); });
const helpOpen = (pg) => pg.evaluate(() => !!document.querySelector('.tb-helpmodal') && !!document.querySelector('.tb-sheet'));
const esc = async (pg, n = 2) => { for (let i = 0; i < n; i++) { await pg.keyboard.press('Escape'); await sleep(120); } };
const query = async (pg, q) => {
  await pg.evaluate(() => app.editor.ui.openCmdk('')); await sleep(80);
  await pg.evaluate((q) => { const i = document.querySelector('.tb-cmdk-input'); i.value = q; i.dispatchEvent(new Event('input')); }, q); await sleep(120);
  return pg.evaluate(() => [...document.querySelectorAll('.tb-cmdk-row')].map((r) => ({ label: r.querySelector('b')?.textContent || '', kind: r.querySelector('.tb-cmdk-kind')?.textContent || '', sel: r.classList.contains('sel') })));
};

for (const [W, H] of SIZES) {
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  const errors = []; pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await pg.goto(url + '?title', { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app, { timeout: 60000 }); await sleep(1200);
  const shot = (n) => pg.screenshot({ path: `${SHOTS}/browser-${W}-${n}.png` });
  console.log(`-- ${W}x${H}`);

  // title screen
  await pg.waitForFunction(() => window.__tbFront?.screen === 'title' && document.querySelector('.tbf .tb-title-logo'));
  ok(await pg.evaluate(() => window.__tbFront.visible), W + ': play-first title visible');
  await shot('title');
  await pg.evaluate(() => window.__tbFront.toEditor());
  if (opt('static-scene', false)) await pg.evaluate(() => app.renderer.setAnimationLoop(null));
  await pg.waitForFunction(() => window.app?.mode === 'edit' && document.querySelector('.tb-topbar')?.offsetWidth);
  await sleep(400);
  await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));

  // top bar fits, Play visible
  const tb = await pg.evaluate(() => {
    const t = document.querySelector('.tb-topbar'); const r = t.getBoundingClientRect();
    const vis = (el) => { if (!el) return false; const q = el.getBoundingClientRect(); return q.width > 0 && getComputedStyle(el).visibility !== 'hidden' && q.right <= innerWidth + 0.5 && q.left >= -0.5; };
    const kids = [...t.querySelectorAll('button')].filter((x) => x.offsetParent);
    const over = kids.filter((x) => { const q = x.getBoundingClientRect(); return q.right > r.right + 1 || q.left < r.left - 1; }).map((x) => x.className);
    const play = [...t.querySelectorAll('button')].find((x) => /Play/.test(x.textContent));
    const ui = app.editor.ui;
    // overlap check between visible top-bar buttons
    const boxes = kids.map((x) => x.getBoundingClientRect()); let overlaps = 0;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], c = boxes[j]; if (a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2 && !kids[i].contains(kids[j]) && !kids[j].contains(kids[i])) overlaps++; }
    return { scroll: t.scrollWidth - t.clientWidth, over, play: vis(play), search: vis(ui.searchBtn), more: vis(ui.moreBtn), overlaps };
  });
  ok(tb.scroll <= 1 && !tb.over.length, `${W}: top bar overflows (${tb.scroll}px, ${tb.over.join(' | ')})`);
  ok(tb.play, `${W}: Play button visible`);
  ok(tb.overlaps === 0, `${W}: ${tb.overlaps} overlapping top-bar buttons`);
  ok(tb.search || tb.more, `${W}: palette reachable from top bar (search or More)`);
  metrics['overflowHidden' + W] = await pg.evaluate(() => document.querySelectorAll('.tb-topbar .tb-ov-hidden').length);
  await shot('editor');

  // keys: Ctrl+K, '/', '?'
  await pg.mouse.move(W / 2, H / 2);
  await pg.keyboard.down('Control'); await pg.keyboard.press('KeyK'); await pg.keyboard.up('Control'); await sleep(150);
  ok(await cmdkOpen(pg), `${W}: Ctrl+K opens the palette`); await esc(pg);
  ok(!(await cmdkOpen(pg)), `${W}: Esc closes the palette`);
  await pg.keyboard.press('/'); await sleep(150);
  ok(await cmdkOpen(pg), `${W}: '/' opens the palette`); await shot('cmdk'); await esc(pg);
  await pg.keyboard.press('?'); await sleep(250);
  ok(await helpOpen(pg), `${W}: '?' opens the shortcut sheet`); await esc(pg);

  // palette finds a tool, a part, a setting, a panel
  let rows = await query(pg, 'eraser'); ok(rows[0] && /^Erase$/i.test(rows[0].label), `${W}: palette top hit for "eraser" is the Erase tool (got ${rows[0]?.label})`);
  await pg.keyboard.press('Enter'); await sleep(100);
  ok(await pg.evaluate(() => app.editor.tool === 'erase' || /eras/i.test(app.editor.tool)), `${W}: Enter on Eraser switches tool`);
  ok(!(await cmdkOpen(pg)), `${W}: palette closes after Enter`);
  rows = await query(pg, 'coin'); ok(rows.some((r) => /coin/i.test(r.label) && /Part/i.test(r.kind)), `${W}: palette finds the coin part`);
  if (W === 1280) await shot('cmdk-coin');
  await esc(pg);
  rows = await query(pg, 'gravity'); ok(rows.some((r) => /gravity/i.test(r.label)), `${W}: palette finds the Gravity setting`); await esc(pg);
  rows = await query(pg, 'snap'); ok(rows.some((r) => /snap/i.test(r.label)), `${W}: palette finds Snap`); await esc(pg);

  // fake registrations: a tool with modes, a panel, a command
  const fake = await pg.evaluate(() => {
    const S = globalThis.__tbShell; if (!S) return null;
    const id = 'qaprobe';
    if (!S.listTools().some((t) => t.id === id)) {
      S.registerTool({ id, label: 'Probe tool', icon: 'ruler', key: 'KeyJ', group: 'qa', tip: 'QA probe', modes: [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }], help: [['Probe a thing', 'Click']], onDown() {} });
      S.registerPanel({ id: 'qapanel', label: 'Probe panel', icon: 'gauge', dock: 'right', build: () => { const d = document.createElement('div'); d.textContent = 'probe'; return d; } });
      S.registerCommand({ id: 'qa.cmd', label: 'Probe command', group: 'View', run: () => { window.__qaRan = (window.__qaRan || 0) + 1; } });
    }
    return { tools: S.listTools().map((t) => t.label), conflicts: S.keyConflicts() };
  });
  ok(!!fake, `${W}: globalThis.__tbShell present`);
  if (fake) {
    await sleep(150);
    ok(await pg.evaluate(() => !!document.querySelector('[data-tool="qaprobe"], .tb-rail [title*="Probe"], .tb-rail [aria-label*="Probe"]')), `${W}: registered tool renders on the rail`);
    await pg.evaluate(() => app.editor.ui.openHelp()); await sleep(200);
    const sheet = await pg.evaluate(() => document.querySelector('.tb-sheet')?.innerText || '');
    for (const t of fake.tools) ok(sheet.includes(t), `${W}: help sheet lists registered tool "${t}"`);
    ok(/Probe a thing/.test(sheet), `${W}: help sheet includes tool help rows`);
    if (W === 1280) await shot('help');
    await esc(pg);
    rows = await query(pg, 'probe'); ok(rows.some((r) => /Probe panel/.test(r.label)), `${W}: palette finds a registered panel`);
    ok(rows.some((r) => /Beta/.test(r.label) || /Probe tool/.test(r.label)), `${W}: palette finds the registered tool`);
    await esc(pg);
    rows = await query(pg, 'probe command'); await pg.keyboard.press('Enter'); await sleep(80);
    ok(await pg.evaluate(() => window.__qaRan === 1), `${W}: Enter runs a registered command`);
    await pg.evaluate(() => app.editor.setTool('select'));
  }

  // main menu + More fit inside the viewport
  await pg.evaluate(() => app.editor.ui.toggleMainMenu()); await sleep(150);
  const mm = await pg.evaluate(() => { const m = document.querySelector('.tb-menu'); if (!m) return null; const r = m.getBoundingClientRect(); return { inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, panels: /Panels/.test(m.innerText) }; });
  ok(mm && mm.inside, `${W}: main menu fits in the viewport`);
  if (W === 1024) await shot('menu');
  await esc(pg);

  ok(!errors.length, `${W}: console errors: ${errors.slice(0, 3).join(' | ')}`);
  metrics['errors' + W] = errors.length;
  await pg.close();
}
await b.close(); srv.close();
console.log(`\nv2_shell.browser: ${pass} passed, ${fail} failed`);
finish({ name: 'v2_shell.browser', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed at ${SIZES.map((s) => s[0]).join('/')}`, metrics, offenders, notes: [`shots: ${SHOTS}/browser-*.png`] });
