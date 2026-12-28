// Is the live page on this build, and does it play? usage: node dev/merge/live.mjs [url]
// Uses the headless shell, as dev/qa/lib.mjs does: Playwright's full headless Chromium paints the play screen so slowly here that it stalls.
import { puppeteer } from '../qa/lib.mjs';
const pp = await puppeteer(), b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] }), pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 }); const errs = [];
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(process.argv[2] || 'https://randolphwhale.github.io/TOYBOX/successor/?notitle', { timeout: 60000 }); await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 }); await new Promise((r) => setTimeout(r, 1500));
console.log('build', await pg.evaluate(() => document.documentElement.innerHTML.match(/assets-([0-9a-f]+)/)?.[1]));
await pg.evaluate(() => app.enterPlay()); await new Promise((r) => setTimeout(r, 5000));
console.log('mode', await pg.evaluate(() => app.mode), 'errors', errs); await pg.screenshot({ path: '/tmp/live.png' }); await b.close();
