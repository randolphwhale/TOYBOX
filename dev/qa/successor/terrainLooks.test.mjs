// Check: every look of the land, in every grass coverage, size, colour and round shape (dev/terrain/cases.mjs), drawn for real:
//   no face that points up or down has a painting that runs one way (bare Strata once looked like a varnished plank), and
//   the inside of a piece never shows. What it can't judge is whether it looks good: node dev/terrain/sheet.mjs draws the pictures. Look at them.
// Run: node dev/qa/successor/terrainLooks.test.mjs [--all: print every number]
import { createRequire } from 'module'; import { serve } from '../../remodel/serve.mjs'; import { SHEETS } from '../../terrain/cases.mjs';
const LIMIT = 1.6, { chromium } = createRequire(import.meta.url)('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); let bad = 0, n = 0;
p.on('pageerror', (e) => { bad++; console.log('FAIL page error', e.message); }); await p.goto(`http://127.0.0.1:${s.address().port}/dev/terrain/sheet.html`); await p.waitForFunction('window.ready');
for (const sheet of Object.values(SHEETS)) for (const { label, parts } of sheet.cells) { n++; const flat = !/joined|^path, (bent|climbing)|Donut|small, top|Arch|Loop|Half-pipe, narrow|a little open|flat arch|^(straight|curved), tiny/.test(label) /* (the middle of a bent path is beside it) an arch's and a loop's tops curve, and so do those of a Pipe that is not closed, so their light runs one way; the half-pipe and the tunnel, painted alike, are measured. joined tops lie at several heights; on a metre of grass single strands are what you see */, r = await p.evaluate((q) => window.judge(q), parts);
  if (r.broken) { bad++; console.log(`FAIL ${label}: part of it has no real shape, so it can't be drawn`); }
  if (process.argv.includes('--all')) console.log(label, r.grain.toFixed(2), r.backs);
  if (flat && r.grain > LIMIT) { bad++; console.log(`FAIL ${label}: the painting on a flat face runs one way, ${r.grain.toFixed(1)} times stronger`); }
  if (r.backs > (/Loop|joined to (decks|a low block)|(under|through) a block, joined|^curved slope, (bottom|top left right)$|bare slope, joined|turned slopes/.test(label) ? 6 : 2) /* the grass on a rim beside a deck or a block, or under one, sinks into the rim where it ends; a loop's long scalloped lip shows slivers of its underside against the sky; the thin foot of a curved slope is a knife edge, and so is the side of a slope seen from straight above */) { bad++; console.log(`FAIL ${label}: the inside shows in ${r.backs} pixels`); } }
await b.close(); s.close(); console.log(`${n} looks checked, ${bad} problems`); process.exit(bad ? 1 : 0);
