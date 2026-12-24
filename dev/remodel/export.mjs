// node dev/remodel/export.mjs id [id...]          one piece each, default props      -> dev/remodel/old/<id>.json
// node dev/remodel/export.mjs 'id|name|{"props"}' with props, saved under another name; ids may be mount:<id>, craft:<id>, weapon:<id>
import { createServer } from 'vite'; import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = process.env.OLD_OUT || path.join(ROOT, 'dev/remodel/old'); process.env.TOYBOX_SKIP_MANIFEST = '1';
const { chromium } = createRequire('/')('playwright');
const vite = await createServer({ root: ROOT, server: { port: 5200 + (process.pid % 700), hmr: false, watch: null }, logLevel: 'error' }); await vite.listen();
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 300)));
await p.goto(vite.resolvedUrls.local[0] + 'dev/remodel/export.html'); await p.waitForFunction('window.ready', null, { timeout: 240000 }); fs.mkdirSync(out, { recursive: true });
for (const a of process.argv.slice(2)) { const [id, name = id.replace(':', '_'), props = '{}'] = a.split('|'); try { const s = await p.evaluate(([i, q]) => window.exportOld(i, q), [id, JSON.parse(props)]); fs.writeFileSync(path.join(out, name + '.json'), s); const o = JSON.parse(s); console.log(name, o.tris + ' tris', o.size.join(' x '), (s.length / 1024).toFixed(0) + ' KB'); } catch (e) { console.log('FAILED', id, e.message.split('\n')[0]); } }
await b.close(); await vite.close(); process.exit(0);
