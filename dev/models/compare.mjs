// Old, round 2 and new side by side with Pip: node dev/models/compare.mjs <id> [--variant=0] [--t=0.6] [--views='[["name",az,el]]'] [--out=/tmp/shots/<id>-cmp.jpg] [--scale=1]
// Needs /tmp/legacy/<id>.json (dev/models/legacy.mjs) and the round 2 checkout (git worktree at 4685f97) in $R2, default /home/user/r2.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { build } from 'esbuild'; import { fileURLToPath } from 'url';
const { chromium } = createRequire('/')('playwright'), DIR = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(DIR, '../..'), R2 = process.env.R2 || '/home/user/r2';
const a = process.argv.slice(2), id = a[0], opt = (k, d) => { const m = a.find((x) => x.startsWith('--' + k + '=')); return m ? m.split('=').slice(1).join('=') : d; }, out = opt('out', `/tmp/shots/${id}-cmp.jpg`);
const W = 'src/successor/models/world', js = (await build({ entryPoints: [path.join(DIR, 'comparepage.js')], bundle: true, write: false, format: 'iife', logLevel: 'error', nodePaths: [path.join(ROOT, 'node_modules')], alias: { NEW: path.join(ROOT, W, id + '.js'), ROUND2: path.join(R2, W, id + '.js') } })).outputFiles[0].text;
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.stack));
await pg.setContent('<body></body>'); await pg.addScriptTag({ content: js });
const png = await pg.evaluate(([l, o]) => window.compare(l, o), [JSON.parse(fs.readFileSync(`/tmp/legacy/${id}.json`)).data, { variant: +opt('variant', -1), t: +opt('t', 0.6), scale: +opt('scale', 1), views: JSON.parse(opt('views', 'null')) }]).catch((e) => (errs.push(String(e)), null));
if (png) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(png.split(',')[1], 'base64')); console.log(out); } if (errs.length) console.log('ERRORS\n' + errs.join('\n')); await br.close();
