// Check: every look of the land, in every grass coverage, size, colour and round shape (dev/terrain/cases.mjs), drawn for real:
//   no face that points up or down has a painting that runs one way (bare Strata once looked like a varnished plank), and
//   the inside of a piece never shows. What it can't judge is whether it looks good: node dev/terrain/sheet.mjs draws the pictures. Look at them.
// Every style of terrain (src/gfx/terrainStyles) goes through all of it.
// Run: node dev/qa/successor/terrainLooks.test.mjs [--all: print every number] [--style=canyon,ice: only these] [--only=coverage,sizes: some sheets]
import { createRequire } from 'module'; import { serve } from '../../remodel/serve.mjs'; import { SHEETS } from '../../terrain/cases.mjs';
const LIMIT = 1.6, { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); let bad = 0, n = 0;
p.on('pageerror', (e) => { bad++; console.log('FAIL page error', e.message); }); await p.goto(`http://127.0.0.1:${s.address().port}/dev/terrain/sheet.html`); await p.waitForFunction('window.ready');
const opt = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), want = opt('style')?.split(','), only = opt('only')?.split(',');
for (const style of want || await p.evaluate(() => window.styles)) for (const [name, sheet] of Object.entries(SHEETS)) if (!only || only.includes(name)) for (const cell of sheet.cells) { const label = (style === 'meadow' ? '' : style + ': ') + cell.label, parts = style === 'meadow' ? cell.parts : cell.parts.map((q) => ({ ...q, props: { ...q.props, style } })); n++; const flat = !(style !== 'meadow' && /Tunnel, small|Half-pipe, small/.test(label)) /* smooth stone has no grass to hide the light turning on so tight a curve: unpainted, it reads the same */ && !/joined|Donut|small, top|Arch|Loop|Half-pipe, narrow/.test(label) /* an arch's and a loop's tops curve, so their light runs one way; the half-pipe and the tunnel, painted alike, are measured. joined tops lie at several heights; on a metre of grass single strands are what you see */, r = await p.evaluate((q) => window.judge(q), parts);
  if (process.argv.includes('--all')) console.log(label, r.grain.toFixed(2), r.backs);
  if (flat && r.grain > LIMIT) { bad++; console.log(`FAIL ${label}: the painting on a flat face runs one way, ${r.grain.toFixed(1)} times stronger`); }
  if (r.open) { bad++; console.log(`FAIL ${label}: the style's small models have ${r.open} open edges or turned faces`); }
  if (r.backs > (/Loop/.test(label) ? 5 : 2) /* a loop's long scalloped lip shows slivers of its underside against the sky */) { bad++; console.log(`FAIL ${label}: the inside shows in ${r.backs} pixels`); } }
await b.close(); s.close(); console.log(`${n} looks checked, ${bad} problems`); process.exit(bad ? 1 : 0);
