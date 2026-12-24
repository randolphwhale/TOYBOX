// Screenshots of a piece, to look at while modelling.
//   node dev/remodel/shot.mjs <id> [kind] [--view=1] [--variant=2] [--size=s|m|l|xl] [--anim=walk,hit] [--times=0.1,0.5] [--y=0.8 --r=0.3 --x=0 --z=0] [--W=460 --H=460 --cols=3] [--out=/tmp/x.jpg]
// kinds: sheet (six angles, old | new | Lad, game camera, hitbox)  turn (8 angles)  anim (each animation over time)  close (face or detail)
//        sizes (S, M, L, XL beside Lad)  variants  compare (legacy, last round, new and Lad in one picture)
// Uses models/r3/<id>.js when it exists; --round=2 shows the last round's.
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'); const a = process.argv.slice(2), o = { id: a[0], kind: a[1] && !a[1].startsWith('--') ? a[1] : 'sheet' }; for (const x of a.slice(1)) { const m = /^--(\w+)=(.*)$/.exec(x); if (m) o[m[1]] = m[2] !== '' && !isNaN(m[2]) ? +m[2] : m[2]; } if (o.anim !== undefined) o.anim = String(o.anim); if (o.times !== undefined) o.times = String(o.times);
o.dir = o.round !== 2 && fs.existsSync(new URL(`../../src/successor/models/r3/${o.id}.js`, import.meta.url)) ? 'r3' : 'pieces';
const s = await serve(), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 800, height: 600 } }); let bad = 0; p.on('pageerror', (e) => { bad = 1; console.log('PAGE ERROR', e.stack?.slice(0, 700)); }); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/404|GPU stall|swiftshader/i.test(m.text())) console.log(m.type(), m.text().slice(0, 400)); });
await p.goto(`http://127.0.0.1:${s.address().port}/shot.html`); await p.waitForFunction('window.ready', null, { timeout: 60000 });
try { const [url, info] = await p.evaluate((q) => window.run(q), o); const out = o.out || `/tmp/shots/${o.id}-${o.kind}.jpg`; fs.mkdirSync(out.replace(/\/[^/]*$/, ''), { recursive: true }); fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out, JSON.stringify(info)); } catch (e) { bad = 1; console.log(e.message.slice(0, 1200)); }
await b.close(); s.close(); process.exit(bad);
