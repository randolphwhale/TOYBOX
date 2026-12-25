// node dev/lad/shoot.mjs [filter ...] [--out dir]   films the scenes of dev/lad/scenes.mjs through the running vite dev server
// (WHO=lass films Lass; OPT='{"w":400}' changes any option; LAB_URL, default http://localhost:5199). One JPEG contact sheet per scene.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { SCENES } from './scenes.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), oi = args.indexOf('--out');
const out = oi >= 0 ? args.splice(oi, 2)[1] : '/tmp/lad/now';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage();
pg.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
pg.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)); });
const names = Object.keys(SCENES).filter((n) => !args.length || args.some((a) => a.endsWith('$') ? n === a.slice(0, -1) : n.includes(a)));
for (const n of names) {
  const t = Date.now();
  try {
    await pg.goto((process.env.LAB_URL || 'http://localhost:5199') + '/dev/lad/index.html'); // a fresh page per scene: worlds hold GPU memory
    await pg.waitForFunction(() => window.lab, null, { timeout: 120000 });
    const res = await pg.evaluate((o) => window.lab.film(o), { ...SCENES[n], ...(process.env.WHO && { who: process.env.WHO }), ...JSON.parse(process.env.OPT || '{}') });
    fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(res.url.split(',')[1], 'base64'));
    console.log(n, ((Date.now() - t) / 1000).toFixed(1) + 's', process.env.LOG ? JSON.stringify(res.log) : res.log.map((l) => l[1]).filter((x, i, a) => a[i - 1] !== x).join('>'), res.probe ? JSON.stringify(res.probe) : '');
  } catch (e) { console.log(n, 'FAILED', e.message.slice(0, 400)); }
}
await b.close();
