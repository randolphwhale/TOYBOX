// Legacy | round 2 | new | the approved Wobbler, crate, Spring Pad and Locked Door | Pip, side by side:  node dev/remodel/row.mjs <id> [id...] [--W=1800 --H=560 --az=0.18 --el=0.14 --lines=200 --dark=1 --out=/tmp/x.jpg]
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'), o = { ids: [] }; for (const x of process.argv.slice(2)) { const m = /^--(\w+)=(.*)$/.exec(x); if (m) o[m[1]] = isNaN(m[2]) ? m[2] : +m[2]; else o.ids.push(x); }
const s = await serve(), b = await chromium.launch(), p = await b.newPage(); let bad = 0; p.on('pageerror', (e) => { bad = 1; console.log('PAGE ERROR', e.message.slice(0, 500)); }); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.log(m.text().slice(0, 400)); });
await p.goto(`http://127.0.0.1:${s.address().port}/row.html`); await p.waitForFunction('window.ready', null, { timeout: 60000 });
try { const [u] = await p.evaluate((q) => window.run(q), o), out = o.out || `/tmp/shots/${o.ids[0]}-row.jpg`; fs.mkdirSync(out.replace(/\/[^/]*$/, ''), { recursive: true }); fs.writeFileSync(out, Buffer.from(u.split(',')[1], 'base64')); console.log(out); } catch (e) { bad = 1; console.log(e.message.slice(0, 900)); }
await b.close(); s.close(); process.exit(bad);
