// Every look of the land, from all around, as pictures. Make and LOOK at these before any change to terrain is shown or merged.
//   node dev/terrain/sheet.mjs [--only=overview,coverage,sizes,colours,round] [--match=joined] [--size=230] [--out=/tmp/terrain-sheets] [--pixel] [--style=ice]
// Each row shows a piece from the front, from behind, from above and from below. --match keeps the rows whose label has that text; --size is
// one picture's width, to look closer. --pixel draws them as the Handheld look does.
// A new look, coverage, size or land shape belongs in cases.mjs, which the check terrainLooks.test.mjs also goes through.
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from '../remodel/serve.mjs'; import { SHEETS, OVERVIEW } from './cases.mjs';
const a = process.argv.slice(2), opt = (k, d) => a.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, only = opt('only', '').split(',').filter(Boolean), dir = opt('out', '/tmp/terrain-sheets');
const { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); fs.mkdirSync(dir, { recursive: true }); let bad = 0;
p.on('pageerror', (e) => { bad = 1; console.log('PAGE ERROR', e.message); }); await p.goto(`http://127.0.0.1:${s.address().port}/dev/terrain/sheet.html`); await p.waitForFunction('window.ready');
for (const [name, sheet] of Object.entries({ overview: OVERVIEW, ...SHEETS })) { if (only.length && !only.includes(name)) continue; const cells = sheet.cells.filter((c) => c.label.includes(opt('match', ''))); if (!cells.length) continue; const url = await p.evaluate((q) => window.sheet(q), { ...sheet, cells, style: opt('style', ''), size: +opt('size', sheet.size || 230), per: +opt('per', sheet.per || 2), pixel: a.includes('--pixel') ? 150 : 0 }), f = `${dir}/${name}.jpg`; fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f); }
await b.close(); s.close(); process.exit(bad);
