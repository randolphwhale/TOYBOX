// One small landscape in any style, with Lad in it, to compare styles at play distance and close up.
//   node dev/terrain/scene.mjs --style=meadow,ice [--sides=v2,v1] [--cam=wide,left,right,low,top] [--w=1000] [--h=600] [--pixel=0] [--out=/tmp/terrain-scene]
// Prints the build time, triangles and meshes of each. scene.html holds the landscape.
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from '../remodel/serve.mjs';
const a = process.argv.slice(2), opt = (k, d) => a.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, dir = opt('out', '/tmp/terrain-scene'); fs.mkdirSync(dir, { recursive: true });
const { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); let bad = 0; p.on('pageerror', (e) => { bad = 1; console.log('PAGE ERROR', e.message); }); p.on('console', (m) => { if (m.type() === 'error') { bad = 1; console.log(m.text().slice(0, 1500)); } });
await p.goto(`http://127.0.0.1:${s.address().port}/dev/terrain/scene.html`); await p.waitForFunction('window.ready');
for (const style of opt('style', 'meadow').split(',')) for (const sides of opt('sides', 'v2,v1').split(',')) for (const cam of opt('cam', 'wide').split(',')) { const r = await p.evaluate((q) => window.scene(q), { style, sides, cam, w: +opt('w', 1000), h: +opt('h', 600), pixel: +opt('pixel', 0) }), f = `${dir}/${style}-${sides}-${cam}.jpg`; fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64')); console.log(f, r.ms + ' ms', r.tris + ' triangles', r.meshes + ' meshes'); }
await b.close(); s.close(); process.exit(bad);
