// Check: every look of the land, in every grass coverage, size, colour and round shape (dev/terrain/cases.mjs), drawn for real:
//   no face that points up or down has a painting that runs one way (bare Strata once looked like a varnished plank), and
//   the inside of a piece never shows. What it can't judge is whether it looks good: node dev/terrain/sheet.mjs draws the pictures. Look at them.
// Every style is drawn (terrainStyles/), the ones not yet offered too.
// Run: node dev/qa/successor/terrainLooks.test.mjs [--all: print every number] [--style=desert: only that one]
import { createRequire } from 'module'; import { serve } from '../../remodel/serve.mjs'; import { SHEETS } from '../../terrain/cases.mjs';
const LIMIT = 1.6, { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); let bad = 0, n = 0;
p.on('pageerror', (e) => { bad++; console.log('FAIL page error', e.message); }); await p.goto(`http://127.0.0.1:${s.address().port}/dev/terrain/sheet.html`); await p.waitForFunction('window.ready');
const styles = process.argv.find((x) => x.startsWith('--style='))?.slice(8).split(',') || Object.keys(await p.evaluate(async () => (await import('/src/gfx/terrainStyles/index.js')).STYLES));
for (const style of styles) for (const sheet of Object.values(SHEETS)) for (const { label: name, parts: list } of sheet.cells) { const label = style === 'meadow' ? name : style + ': ' + name, parts = list.map((q) => ({ ...q, props: { ...q.props, ...(style === 'meadow' ? {} : { style }) } })); n++; const flat = !/joined|Donut|small, top/.test(label) && !(style !== 'meadow' && /4 sections/.test(label)) /* the groove between two sections runs through the middle */ /* joined tops lie at several heights; on a metre of grass single strands are what you see */, r = await p.evaluate((q) => window.judge(q), parts);
  if (process.argv.includes('--all')) console.log(label, r.grain.toFixed(2), r.backs);
  if (flat && r.grain > LIMIT) { bad++; console.log(`FAIL ${label}: the painting on a flat face runs one way, ${r.grain.toFixed(1)} times stronger`); }
  if (r.backs > 2) { bad++; console.log(`FAIL ${label}: the inside shows in ${r.backs} pixels`); } }
await b.close(); s.close(); console.log(`${n} looks checked, ${bad} problems`); process.exit(bad ? 1 : 0);
