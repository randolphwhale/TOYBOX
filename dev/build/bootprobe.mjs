// Boot probe (stream 0C). usage: node dev/build/bootprobe.mjs <distDir> [runs=3] [evalAfterTitle]
// Serves distDir on localhost, loads it in headless Chrome (swiftshader), reports time from navigation to the title screen
// (.tb-title-logo in the DOM), JS bytes fetched before the title, and the JS files fetched in total after 4 s idle.
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path';
const require = createRequire('/home/user/tools/package.json');
const puppeteer = require('puppeteer');
const [dist, runs = '3', js = ''] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
const port = srv.address().port;
const b = await puppeteer.launch({ headless: 'shell', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const res = [];
for (let i = 0; i < +runs; i++) {
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 760 });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const files = []; let titled = false; const before = [];
  pg.on('response', async (r) => { const u = r.url(); if (!u.endsWith('.js')) return; const n = path.basename(u); const sz = fs.statSync(path.join(dist, 'assets', n)).size; files.push([n, sz]); if (!titled) before.push([n, sz]); });
  const t0 = Date.now();
  await pg.goto(`http://localhost:${port}/?title`, { waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('.tb-title-logo', { timeout: 60000 });
  titled = true;
  const tTitle = await pg.evaluate(() => performance.now());
  const met = await pg.metrics(); const script = Math.round(met.ScriptDuration * 1000), heap = Math.round(met.JSHeapUsedSize / 1048576);
  await new Promise((r) => setTimeout(r, 4000));
  let ev; if (js) { try { ev = await pg.evaluate(js); } catch (e) { ev = 'EVALERR ' + e.message; } }
  res.push({ tTitle: Math.round(tTitle), script, heap, wall: Date.now() - t0, jsBeforeTitle: before.reduce((a, x) => a + x[1], 0), before: before.map((x) => x[0]), after4s: files.map((x) => x[0]), errs: errs.slice(0, 5), ev });
  await pg.close();
}
await b.close(); srv.close();
const med = (k) => res.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(res.length / 2)];
console.log(JSON.stringify(res.at(-1), null, 0));
console.log('median boot-to-title ms', med('tTitle'), 'min', Math.min(...res.map((r) => r.tTitle)), 'script ms', med('script'), 'heap MB', med('heap'), 'initial JS bytes', med('jsBeforeTitle'), 'runs', res.map((r) => r.tTitle).join(','));
