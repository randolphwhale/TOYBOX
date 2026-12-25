// node scene.mjs style,sides,view[,pixel] ... -> one sheet, 2 per row
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from '../remodel/serve.mjs';
const out = process.argv[2], shots = process.argv.slice(3).map((s) => { const [style, sides, view, pixel] = s.split(','); return { style, sides, view, pixel: +pixel || 0 }; });
const { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => /error|warn/.test(m.type()) && console.log(m.text().slice(0, 900)));
await p.goto(`http://127.0.0.1:${s.address().port}/dev/terrain/desertScene.html`); await p.waitForFunction('window.ready', null, { timeout: 8000 });
const u = []; for (const q of shots) { u.push(await p.evaluate((q) => window.scene(q), q)); console.log(q, await p.evaluate('window.tris')); }
const j = await p.evaluate(async (u) => { const c = document.createElement('canvas'), n = Math.min(2, u.length); c.width = 960 * n; c.height = 540 * Math.ceil(u.length / n); const g = c.getContext('2d'); for (let i = 0; i < u.length; i++) { const m = new Image(); m.src = u[i]; await m.decode(); g.drawImage(m, (i % n) * 960, Math.floor(i / n) * 540); } return c.toDataURL('image/jpeg', .93); }, u);
fs.writeFileSync(out, Buffer.from(j.split(',')[1], 'base64')); await b.close(); s.close();
