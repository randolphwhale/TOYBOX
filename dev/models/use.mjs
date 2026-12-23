// Furniture review shots. The new model takes the old one's place in the running game (real World, light, hitbox and Pip animation).
//   node dev/models/use.mjs <id> compare [--variant=0]          legacy | round 2 | new | Pip, four angles
//   node dev/models/use.mjs <id> sit|sleep|read|stand           Pip using it: he walks up, presses E, and is filmed from the sides
//   options: --out=/tmp/shots --zoom=1 --at=x,z --night --legacy (any piece as it is in the game today)
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import http from 'http'; import { build } from 'esbuild'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const { chromium } = createRequire('/')('playwright'), DIR = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(DIR, '../..');
const args = process.argv.slice(2), opt = (k, d) => { const m = args.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return m ? m.split('=').slice(1).join('=') || true : d; };
const [id, mode = 'compare'] = args.filter((x) => !x.startsWith('--')), out = opt('out', '/tmp/shots'), R2 = '/tmp/furn-round2'; fs.mkdirSync(out, { recursive: true });
if (!fs.existsSync(R2 + '/src')) { const t = R2 + '-' + process.pid; fs.mkdirSync(t, { recursive: true }); execFileSync('sh', ['-c', `git -C "$1" archive 2f3a2af src/successor/models | tar -x -C "$2"`, 'sh', ROOT, t]); try { fs.renameSync(t, R2); } catch (e) { fs.rmSync(t, { recursive: true, force: true }); } } // round 2, as handed over
const has = (f, d) => (fs.existsSync(f) ? f : d), any = path.join(ROOT, 'src/successor/models/r3/home_f_base_stool.js'), pick = (i) => has(path.join(ROOT, 'src/successor/models/r3', i + '.js'), any), pick2 = (i) => has(path.join(R2, 'src/successor/models/world', i + '.js'), any);
const dir = fs.mkdtempSync('/tmp/furnuse-');
await build({ entryPoints: [path.join(DIR, 'usepage.js')], bundle: true, splitting: true, outdir: dir, format: 'esm', logLevel: 'error', nodePaths: [path.join(ROOT, 'node_modules')], loader: { '.json': 'json', '.css': 'empty', '.woff2': 'empty', '.png': 'dataurl' }, define: { 'import.meta.env': '{}' }, alias: { PIECE: pick(id), ROUND2: pick2(id) } });
fs.writeFileSync(dir + '/index.html', '<body><script type="module" src="usepage.js"></script></body>');
const srv = http.createServer((q, s) => { const f = path.join(dir, path.basename(q.url === '/' ? 'index.html' : q.url)); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(s); }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage(), errs = [];
pg.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 600))); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text().slice(0, 400)); });
let code = 0; try {
  await pg.goto(`http://localhost:${srv.address().port}/`); await pg.waitForFunction(() => window.shoot, null, { timeout: 120000 });
  const r = await pg.evaluate(([m, o]) => window.shoot(m, o), [mode, { id, variant: +opt('variant', -1), zoom: +opt('zoom', 1), night: !!opt('night', false), legacy: !!opt('legacy', false), at: opt('at', null)?.split(',').map(Number) }]);
  const f = path.join(out, `${id}-${mode}${opt('tag', '') ? '-' + opt('tag') : ''}.jpg`); fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; console.log(JSON.stringify(r)); console.log(f);
} catch (e) { errs.push(String(e).slice(0, 600)); } if (errs.length) { code = 1; console.log('ERRORS\n' + [...new Set(errs)].slice(0, 6).join('\n')); }
await br.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code);
