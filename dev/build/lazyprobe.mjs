// Lazy-chunk probe (stream 0C). usage: node dev/build/lazyprobe.mjs <distDir>
// Boots the built app, then for every showcase (franchise + game-mode): load it into the editor, press Play, check the World
// holds no stub defs and nothing threw; checks palette franchise filter loading, the editor re-mesh after a chunk lands, and
// a reload with an autosave that needs a lazy franchise (that chunk must load before the App is built).
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path';
const require = createRequire('/home/user/tools/package.json');
const puppeteer = require('puppeteer');
const [dist] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const served = [];
const srv = http.createServer((q, r) => { let p = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; served.push(path.basename(p)); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
const url = `http://localhost:${srv.address().port}/?notitle`;
const b = await puppeteer.launch({ headless: 'shell', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 760 });
const errs = []; pg.on('pageerror', (e) => errs.push('pageerror ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' || /unknown part type|spawn: unknown|could not load/.test(m.text())) errs.push(m.type() + ' ' + m.text().slice(0, 200)); });
pg.on('requestfailed', (r) => errs.push('requestfailed ' + r.url()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await pg.goto(url, { waitUntil: 'load' });
await pg.waitForFunction(() => window.app && window.__toyboxBoot, { timeout: 60000 });
console.log('boot', JSON.stringify(await pg.evaluate(() => window.__toyboxBoot)));
const list = await pg.evaluate(() => [...(app.editor.ui.specialShowcases?.() || []), ...(app.editor.ui.showcases?.() || [])].map((s, i) => ({ i, key: s.key, name: s.level.name, fr: s.franchise })));
console.log('showcases', list.length);
let bad = 0;
for (const s of list) {
  const e0 = errs.length;
  const r0 = await pg.evaluate((i) => {
    const s = [...(app.editor.ui.specialShowcases?.() || []), ...(app.editor.ui.showcases?.() || [])][i];
    window.__t = performance.now();
    app.editor.replaceLevel(structuredClone(s.level), 'probe'); app.enterPlay();
    return { need: app.editor.registry.franchisesFor(s.level) };
  }, s.i);
  try { await pg.waitForFunction(() => app.mode === 'play' && app.world, { timeout: 30000 }); } catch (e) { console.log('  no play for', s.key); bad++; continue; }
  await sleep(400);
  const r = await pg.evaluate(() => {
    const reg = app.editor.registry; const w = app.world;
    const stubs = w.entities.filter((e) => e.def?.stub).map((e) => e.part.type);
    const out = { ms: Math.round(performance.now() - window.__t), ents: w.entities.length, stubs: stubs.length, ex: stubs.slice(0, 3), loaded: reg.loadedFranchises().length };
    app.exitPlay?.() ?? app.leavePlay();
    return out;
  });
  const ok = !r.stubs && errs.length === e0;
  if (!ok) bad++;
  console.log((ok ? 'ok  ' : 'BAD ') + s.key.padEnd(26) + String(s.name).slice(0, 30).padEnd(31) + `need [${r0.need.join(',')}] ents ${r.ents} stubs ${r.stubs} ${r.ex.join(' ')} ${r.ms} ms loaded ${r.loaded}` + (errs.length > e0 ? '\n   ' + errs.slice(e0, e0 + 3).join('\n   ') : ''));
}
// editor re-mesh: after all those loads, no editor entry may still hold a stub mesh
console.log('editor stub entries', await pg.evaluate(() => [...app.editor.scene3d.entries.values()].filter((e) => app.editor.registry.getDef(e.part.type)?.stub).length));
await pg.close();

// fresh page: palette franchise chip loads its chunk; then autosave reload needing a lazy franchise
const pg2 = await b.newPage(); await pg2.setViewport({ width: 1280, height: 760 });
pg2.on('pageerror', (e) => errs.push('pageerror2 ' + e.message));
await pg2.goto(url, { waitUntil: 'load' }); await pg2.waitForFunction(() => window.app && window.__toyboxBoot, { timeout: 60000 });
const pal = await pg2.evaluate(async () => {
  const reg = app.editor.registry; const ui = app.editor.ui;
  ui.setFrFilter(['gulch']); ui.cat = 'land'; ui.renderGrid();
  const t = performance.now(); while (!reg.isLoaded('gulch') && performance.now() - t < 15000) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 1500));
  const imgs = document.querySelectorAll('.tb-thumb img').length;
  return { gulch: reg.isLoaded('gulch'), ms: Math.round(performance.now() - t), thumbsWithImage: imgs, loaded: reg.loadedFranchises() };
});
console.log('palette chip gulch', JSON.stringify(pal));
const trav = await pg2.evaluate(async () => {
  const s = app.editor.ui.showcases().find((x) => x.franchise === 'dune'); const t = performance.now();
  const r = app.travel(s.level, { title: 'probe' });
  while (!(app.mode === 'play' && app.world && !app._travelling) && performance.now() - t < 20000) await new Promise((q) => setTimeout(q, 50));
  const w = app.world; const out = { r, play: app.mode, ents: w?.entities.length, stubs: w?.entities.filter((e) => e.def?.stub).length, ms: Math.round(performance.now() - t) };
  app.exitPlay(); return out;
});
console.log('travel to dune', JSON.stringify(trav));
const auto = await pg2.evaluate(() => { const s = app.editor.ui.showcases().find((x) => x.franchise === 'frost'); localStorage.setItem('toybox.autosave', JSON.stringify(s.level)); return s.level.name; });
await pg2.reload({ waitUntil: 'load' }); await pg2.waitForFunction(() => window.app && window.__toyboxBoot, { timeout: 60000 });
await sleep(500);
console.log('autosave reload (' + auto + ')', JSON.stringify(await pg2.evaluate(() => ({ boot: window.__toyboxBoot, stubHits: app.editor.registry.stubHits(), stubEntries: [...app.editor.scene3d.entries.values()].filter((e) => app.editor.registry.getDef(e.part.type)?.stub).length, parts: app.store.parts.length }))));
await pg2.evaluate(() => localStorage.removeItem('toybox.autosave'));
await b.close(); srv.close();
console.log('files served:', [...new Set(served)].sort().join(' '));
console.log('errors', errs.length); errs.slice(0, 10).forEach((e) => console.log('  ', e));
console.log('bad', bad);
