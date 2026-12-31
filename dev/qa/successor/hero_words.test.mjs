// With Lass chosen on the start piece, the editor's own words say Lass, she and her (src/editor/heroWords.js); with Lad they stay as they were.
// The wardrobe shows each of them their own clothes as theirs: her skirt, his shorts (ladwear.js ownOf).
// Opens the start piece's panel, Level settings, the wardrobe and the moves window in the real editor. Run: node dev/qa/successor/hero_words.test.mjs [--shots DIR]
import { createServer } from 'vite';
import { createRequire } from 'module';
import path from 'path';
import { ROOT, opt } from '../lib.mjs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch (e) { pw = require(path.join(process.env.PLAYWRIGHT_DIR || '/opt/node22/lib/node_modules', 'playwright')); }
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen();
const b = await pw.chromium.launch({ args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader'] }), shots = opt('shots', null);
let fail = 0, pass = 0; const ok = (c, m) => { console.log(c ? '  PASS' : '  FAIL', m); if (c) pass++; else fail++; };
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.setDefaultTimeout(60000);
p.on('pageerror', (e) => ok(false, 'page error: ' + e.message.slice(0, 300)));
await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/?notitle`); await p.waitForFunction(() => window.app?.editor, null, { timeout: 90000 }); await p.keyboard.press('Escape');
await p.evaluate(() => app.renderer.setAnimationLoop(null));
const HIS = /\b(Lad|He|he|His|his|Him|him)\b/, HERS = /\b(Lass|She|she|Her|her|hers)\b/;
const words = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].flatMap((r) => [...r.querySelectorAll('*')].filter((e) => !e.closest('select')).flatMap((e) => [...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data), e.dataset.tip, e.dataset.sub])).filter(Boolean).map((t) => t.trim()), sel);
const seen = async (who, name, sel) => {
  const t = await words(sel), wrong = t.filter((x) => (who === 'lass' ? HIS : HERS).test(x)); if (shots) await p.screenshot({ path: path.join(shots, `${who}-${name}.png`) });
  ok(t.some((x) => (who === 'lass' ? HERS : HIS).test(x)) && !wrong.length, `${who}, ${name}${wrong.length ? ': ' + [...new Set(wrong)].slice(0, 6).join(' | ') : ''}`);
};
const pictures = []; for (const who of ['lass', 'lad']) {
  await p.evaluate((w) => { const s = app.store.getLevel().parts.find((x) => x.type === 'start'); s.props = { ...s.props, who: w }; app.editor.setSelection([s.id]); app.editor.ui.renderPanel(); }, who); await p.waitForTimeout(400);
  await seen(who, 'the start piece', '.tb-xsec[data-sec=lad]');
  { const t = await p.evaluate(() => document.querySelector('.tb-ph').textContent); ok(t.includes(who === 'lass' ? 'Lass' : 'Lad') && !(who === 'lass' ? HIS : HERS).test(t), `${who}, the panel's heading`); }
  { const src = await p.waitForFunction(() => document.querySelector('.tb-ph .tb-thumb img')?.src, null, { timeout: 30000 }).then((x) => x.jsonValue(), () => ''); if (who === 'lass') pictures.push(src); ok(src && (who === 'lass' || src !== pictures[0]), `${who}, the panel's picture`); if (shots) await p.screenshot({ path: path.join(shots, `${who}-panel.png`) }); }
  await p.click('[data-open=wardrobe]'); await p.waitForSelector('.we-root');
  for (const tab of ['here', 'change', 'effects']) { await p.click(`.we-tabs [data-tab=${tab}]`); await p.waitForTimeout(shots ? 6000 : 150); await seen(who, 'wardrobe, ' + tab, '.we-modal, .we-root'); }
  { // what the hero already has on is chosen, takes a colour, and the other clothes are there too
    const mine = who === 'lass' ? 'Flared skirt' : 'Shorts'; await p.click('.we-tabs [data-tab=here]'); await p.click('.we-pair button:nth-child(2)'); await p.click('[data-slot=bottom]'); await p.waitForTimeout(shots ? 6000 : 150); if (shots) await p.screenshot({ path: path.join(shots, `${who}-bottoms.png`) });
    const t = await p.evaluate(() => [...document.querySelectorAll('.we-dress .we-tile')].map((e) => [e.textContent, e.classList.contains('on')])), on = t.filter((x) => x[1]).map((x) => x[0]), names = t.map((x) => x[0]);
    ok(on.join() === mine && names[0] === 'Nothing' && names[1] === mine && names.includes('Shorts') && names.includes('Flared skirt') === (who === 'lass'), `${who}, own clothes below the waist: ${on} of ${names.join(', ')}`);
    await p.evaluate(() => { const i = document.querySelector('.we-cols input'); i.value = '#d8437a'; i.dispatchEvent(new Event('change')); }); const wear = () => p.evaluate(() => JSON.stringify(app.store.getLevel().parts.find((x) => x.type === 'start').props.wear?.bottom));
    ok(await wear() === JSON.stringify([who === 'lass' ? 'bellskirt' : 'shorts', '#d8437a']), `${who}, and in another colour: ${await wear()}`);
    await p.click('.we-pair button:nth-child(1)');
  }
  await p.click('.we-foot .primary'); await p.waitForSelector('.we-root', { state: 'detached' });
  await p.evaluate(() => { const s = document.querySelector('.tb-xsec[data-sec=heroMoves]'); if (!s.classList.contains('open')) s.querySelector('.tb-xsec-h').click(); }); await p.waitForSelector('.mv-open'); await seen(who, 'the piece', '.tb-props');
  await p.click('.mv-open'); await p.waitForFunction(() => document.querySelector('.mv-modal') && !document.querySelector('.mv-wait'));
  await p.click('.mv-modal [data-tab=extras]'); await p.waitForTimeout(300); await seen(who, 'moves', '.mv-modal');
  await p.click('.mv-modal .tb-act.primary'); await p.waitForSelector('.mv-modal', { state: 'detached' });
  await p.evaluate(() => { app.editor.setSelection([]); app.editor.ui.showLevelSettings(); app.editor.ui.renderPanel(); }); await p.waitForTimeout(300);
  const t = await p.evaluate(() => document.querySelector('.tb-lad b')?.textContent.trim()); ok(t === (who === 'lass' ? 'Lass' : 'Lad'), `${who}, Level settings: ${t}`);
}
console.log(`[hero_words] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); await b.close(); await server.close(); process.exit(fail ? 1 : 0);
