// Turn a piece all the way round before anyone sees it: node dev/models/spin.mjs <id or file> [--variants=0,2 | all] [--t=0,0.6,1.2] [--zoom=1] [--show] [--tag=x] [--out=/tmp/shots]
// One sheet of 24 close views per version and moment (12 round, 6 high, 4 low, top, underside). It also reports two faults by itself:
//   holes: inside faces that can be seen from outside, ringed in magenta (--show paints them instead);  flicker: overlapping faces of different colours in one plane.
// It cannot judge parts that cut through each other or slivers: open every sheet and look.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { build } from 'esbuild'; import { fileURLToPath } from 'url';
const { chromium } = createRequire('/')('playwright'), DIR = path.dirname(fileURLToPath(import.meta.url)), a = process.argv.slice(2), opt = (k, d) => a.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, what = a.find((x) => !x.startsWith('--')), out = opt('out', '/tmp/shots');
const file = fs.existsSync(what) ? path.resolve(what) : ['r3', 'world'].map((d) => path.join(DIR, '../../src/successor/models', d, what + '.js')).find((f) => fs.existsSync(f)); fs.mkdirSync(out, { recursive: true });
const js = (await build({ entryPoints: [path.join(DIR, 'spinpage.js')], bundle: true, write: false, format: 'iife', logLevel: 'error', alias: { PIECE: file } })).outputFiles[0].text;
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage(); pg.on('pageerror', (e) => console.log('ERROR', e.message)); await pg.setContent('<body></body>'); await pg.addScriptTag({ content: js });
const names = await pg.evaluate(() => window.info()), vs = opt('variants', '0') === 'all' ? names.map((_, i) => i) : opt('variants', '0').split(',').map(Number), ts = opt('t', '0.6').split(',').map(Number); let bad = 0;
for (const v of vs) for (const t of ts) { const r = await pg.evaluate((o) => window.spin(o), { variant: v, t, zoom: +opt('zoom', 1), show: a.includes('--show') }), f = `${out}/${path.basename(file, '.js')}-spin-v${v}-t${t}${opt('tag', '') && '-' + opt('tag')}.jpg`; fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64')); bad += r.holes.length + r.flicker.length;
  console.log(`${f}  "${names[v] ?? ''}"  holes: ${r.holes.map((h) => `${h[0]}/${h[1]}:${h[2]}px`).join(' ') || 'none'}  flicker: ${r.flicker.length ? r.flicker.length + ' ' + JSON.stringify(r.flicker.slice(0, 4)) : 'none'}`); }
await br.close(); process.exit(bad ? 1 : 0);
