// Stream 0D. Bundle / boot budget (PLAN3 3.10 / 6) on a fresh production build (/tmp/qa/dist; --build forces a rebuild,
// run-all always rebuilds once):
//   initial JS        <= 1.8 MB  (script src + modulepreload in dist/index.html, raw bytes; gzip shown for info)
//   franchise chunk   <= 400 KB  (each assets/fr-*.js; kit-*.js / games.js listed too)
//   W5a chunks        front.js <= 150 KB, school.js <= 250 KB, games.js <= 80 KB, game-<id>.js <= 400 KB, game-unboxing-w<N>.js <= 200 KB
//   boot-to-title     <= 2.5 s   (navigation -> title screen logo, or window.app with the boot banner gone)
//   boot @4x CPU      <= 6 s     (same, Emulation.setCPUThrottlingRate 4)
// Headless SwiftShader on this container: boot times are indicative only (WebGL init is software).
// Usage: node dev/qa/bundle.budget.mjs [--json] [--build]
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { ensureDist, puppeteer, serve, finish, log, table, r2 } from './lib.mjs';
const LIM = { initialMB: 1.8, chunkKB: 400, bootS: 2.5, boot4S: 6 };
const dist = ensureDist();
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const initial = new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g), ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)].map((m) => path.normalize(m[1].replace(/^\.\//, ''))));
const assets = fs.readdirSync(path.join(dist, 'assets')).filter((f) => f.endsWith('.js'));
const sz = (rel) => fs.statSync(path.join(dist, rel)).size;
const gz = (rel) => zlib.gzipSync(fs.readFileSync(path.join(dist, rel))).length;
const rows = assets.map((f) => { const rel = 'assets/' + f; return { file: rel, KB: Math.round(sz(rel) / 1024), gzKB: Math.round(gz(rel) / 1024), initial: initial.has(rel) ? 'yes' : '' }; }).sort((a, b) => b.KB - a.KB);
const initialMB = r2(rows.filter((r) => r.initial).reduce((s, r) => s + r.KB, 0) / 1024, 2);
const totalMB = r2(rows.reduce((s, r) => s + r.KB, 0) / 1024, 2);
const fr = rows.filter((r) => /^assets\/fr-/.test(r.file));
const bigFr = fr.filter((r) => r.KB > LIM.chunkKB);

async function boot(throttle) {
  const pp = await puppeteer(); const { srv, url } = serve(dist);
  const b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
    if (throttle > 1) { const c = await pg.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
    const t0 = Date.now(); await pg.goto(url, { waitUntil: 'domcontentloaded' });
    const how = await pg.waitForFunction(() => (document.querySelector('.tb-title-logo') ? 'title' : window.app && !document.getElementById('boot') ? 'app' : false), { timeout: 60000, polling: 25 }).then((h) => h.jsonValue());
    return { s: (Date.now() - t0) / 1000, how };
  } catch (e) { return { s: NaN, how: 'error ' + e.message.slice(0, 60) }; }
  finally { await b.close(); srv.close(); }
}
const b1 = await boot(1), b4 = await boot(4);
log(table(rows.slice(0, 20)));
log(`initial JS ${initialMB} MB, total JS ${totalMB} MB in ${rows.length} file(s); franchise chunks ${fr.length}`);
log(`boot-to-${b1.how} ${r2(b1.s, 2)} s; at 4x CPU throttle ${r2(b4.s, 2)} s (${b4.how})`);
const off = [];
if (initialMB > LIM.initialMB) off.push(`initial JS ${initialMB} MB > ${LIM.initialMB} MB (${rows.filter((r) => r.initial).map((r) => r.file).join(', ')})`);
for (const r of bigFr) off.push(`${r.file} ${r.KB} KB > ${LIM.chunkKB} KB`);
// W5a-INFRA (V3_WAVE5 1.2): front / school / games / built-in game chunks
const W5_BUDGET = [[/^assets\/front\.js$/, 150], [/^assets\/school\.js$/, 250], [/^assets\/games\.js$/, 80], [/^assets\/game-unboxing-w\d\.js$/, 200], [/^assets\/game-[a-z0-9]+\.js$/, 400]];
for (const r of rows) { const b = W5_BUDGET.find(([re]) => re.test(r.file)); if (b && r.KB > b[1]) off.push(`${r.file} ${r.KB} KB > ${b[1]} KB`); }
if (!(b1.s <= LIM.bootS)) off.push(`boot ${r2(b1.s, 2)} s > ${LIM.bootS} s`);
if (!(b4.s <= LIM.boot4S)) off.push(`boot @4x ${r2(b4.s, 2)} s > ${LIM.boot4S} s`);
if (!fr.length) off.push('no franchise chunks (assets/fr-*.js) yet: everything is in the initial bundle');
finish({
  name: 'bundle.budget', status: off.length ? 'FAIL' : 'PASS',
  summary: `initial JS ${initialMB} MB (<=${LIM.initialMB}), ${fr.length} franchise chunks (${bigFr.length} > ${LIM.chunkKB} KB), boot ${r2(b1.s, 2)} s (<=${LIM.bootS}), @4x ${r2(b4.s, 2)} s (<=${LIM.boot4S})`,
  metrics: { initialMB, totalMB, files: rows.length, frChunks: fr.length, bigFrChunks: bigFr.length, bootS: r2(b1.s, 2), boot4S: r2(b4.s, 2), bootVia: b1.how },
  offenders: off,
});
