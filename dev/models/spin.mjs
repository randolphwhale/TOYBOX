// Spin a piece before anyone sees it (CRAFT.md): 12 views around, 4 along the ground, 2 from high up, 2 from below, for every variant and time asked for.
// It also counts pixels that show the inside of a one-sided surface (a hole) and pixels that change with the depth range (flicker). Surfaces cutting through each other need eyes: look at the sheets.
//   node dev/models/spin.mjs <id> [--variant=0,1] [--t=0.6,1.2] [--at=0,1,0 --r=0.5] [--views=10:14,40:14] [--mark]      writes /tmp/spin/<id>-<variant>-<t>.jpg
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { build } from 'esbuild'; import { fileURLToPath } from 'url';
const { chromium } = createRequire('/')('playwright'), DIR = path.dirname(fileURLToPath(import.meta.url)), a = process.argv.slice(2), id = a.find((x) => !x.startsWith('--')), opt = (k) => a.find((x) => x.startsWith('--' + k + '='))?.split('=')[1], nums = (s) => s?.split(',').map(Number);
const file = path.join(DIR, '../../src/successor/models/r3', id + '.js'), js = (await build({ entryPoints: [path.join(DIR, 'spinpage.js')], bundle: true, write: false, format: 'iife', logLevel: 'error', alias: { PIECE: file } })).outputFiles[0].text;
const p = [].concat((await import(file)).default)[0], br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); fs.mkdirSync('/tmp/spin', { recursive: true });
for (const variant of nums(opt('variant')) || (p.variants || [0]).map((_, i) => i)) for (const t of nums(opt('t')) || [0.6]) {
  const pg = await br.newPage(); pg.on('pageerror', (e) => console.log('ERROR', e.message)); await pg.setContent('<body></body>'); await pg.addScriptTag({ content: js });
  const { png, notes } = await pg.evaluate((o) => window.spin(o), { variant, t, at: nums(opt('at')), r: +opt('r') || 0, mark: a.includes('--mark'), views: opt('views')?.split(',').map((v) => v.split(':').map(Number)) });
  const out = `/tmp/spin/${id}-${variant}-${t}${opt('at') ? '-close' : ''}.jpg`; fs.writeFileSync(out, Buffer.from(png.split(',')[1], 'base64')); console.log(out, p.variants?.[variant]?.label || '', notes.length ? notes.join('; ') : 'clean'); await pg.close();
}
await br.close();
