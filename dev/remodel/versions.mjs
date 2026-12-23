// Versions of a weapon side by side: legacy | last version | new | wooden sword, from three sides, then held and at game distance.
//   node dev/remodel/versions.mjs <id> [--last=_r2_<id>] [--held=1] [--anim=idle] [--t=0.6] [--W=420] [--out=/tmp/shots/x.jpg]
//   node dev/remodel/versions.mjs --rows='[[{"id":"coin","az":0.4}]]' [--W --H --out]      any cells you like (see versions.html)
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'), a = process.argv.slice(2), o = {}; for (const x of a) { const m = /^--(\w+)=([\s\S]*)$/.exec(x); if (m) o[m[1]] = m[2]; else o.id = x; }
const here = path.dirname(fileURLToPath(import.meta.url)), num = (k, d) => (o[k] === undefined ? d : +o[k]);
let rows; if (o.rows) rows = JSON.parse(o.rows); else {
  const last = o.last || '_r2_' + o.id, has = fs.existsSync(`${here}/../../src/successor/models/pieces/${last}.js`), src = fs.readFileSync(`${here}/../../src/successor/models/pieces/${o.id}.js`, 'utf8'), old = /\bold:\s*'([\w-]+)'/.exec(src)?.[1] || o.id, view = num('held', 1), t = num('t', 0.6), anim = o.anim;
  const row = (f) => [{ id: old, old: true, label: 'legacy' }, ...(has ? [{ id: last, label: 'last version' }] : []), { id: o.id, label: 'new' }, { id: 'gear_base_wooden_sword', label: 'approved sword' }].map((q) => ({ ...q, ...f }));
  const hold = (f) => [...(has ? [{ id: last, label: 'last version, held' }] : []), { id: o.id, label: 'new, held' }, { id: 'gear_base_wooden_sword', label: 'approved sword, held' }].map((q) => ({ ...q, view: q.id.includes('sword') ? 1 : view, t, ...(q.id === 'gear_base_wooden_sword' ? {} : { anim }), ...f }));
  rows = [row({ az: 0.6, el: 0.2 }), row({ az: 1.57, el: 0.08 }), row({ az: 3.6, el: 0.35 }), hold({ az: 0.45, el: 0.12 }), hold({ az: 2.6, el: 0.4, lines: 200, zoom: 1.6 })];
}
const s = await serve(), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 800, height: 600 } }); let bad = 0; p.on('pageerror', (e) => { bad = 1; console.log('PAGE ERROR', e.stack?.slice(0, 700)); });
await p.goto(`http://127.0.0.1:${s.address().port}/versions.html`); await p.waitForFunction('window.ready', null, { timeout: 60000 });
try { const url = await p.evaluate((q) => window.run(q), { rows, W: num('W', 420), H: num('H', num('W', 420)) }); const out = o.out || `/tmp/shots/${o.id || 'rows'}-compare.jpg`; fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out); } catch (e) { bad = 1; console.log(e.message.slice(0, 1200)); }
await b.close(); s.close(); process.exit(bad);
