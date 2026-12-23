// node dev/remodel/compare.mjs <section or id...> [--out=/tmp/shots/compare.jpg] [--cols=1]
// One picture for w: every piece of a section as legacy, last round, new and Pip, standing in one line at real size.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { serve } from './serve.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire('/')('playwright'), a = process.argv.slice(2), opt = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => x.slice(2).split('=')));
const ids = a.filter((x) => !x.startsWith('--')).flatMap((n) => { const f = `${HERE}/sections/${n}.json`; return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)).batches.flatMap((b) => b.pieces.map((p) => p.id || p)) : [n]; });
if (!ids.length) { console.log('usage: node dev/remodel/compare.mjs <section or id...> [--out=file.jpg] [--cols=1]'); process.exit(1); }
const s = await serve(), b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/shot.html`); await p.waitForFunction('window.ready');
const url = await p.evaluate(async ([list, cols]) => {
  const pics = []; for (const [id, dir] of list) { const [u] = await window.run({ id, dir, kind: 'compare', H: 380, W: 400 }), i = new Image(); i.src = u; await i.decode(); pics.push([i]); }
  const c = document.createElement('canvas'), w = pics[0][0].width, h = pics[0][0].height; c.width = w * cols; c.height = h * Math.ceil(pics.length / cols); const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, c.width, c.height);
  pics.forEach(([i], n) => { const x = (n % cols) * w, y = Math.floor(n / cols) * h; g.drawImage(i, x, y, w - 4, h - 4); }); return c.toDataURL('image/jpeg', 0.9);
}, [ids.map((id) => [id, fs.existsSync(path.join(HERE, '../../src/successor/models/r3', id + '.js')) ? 'r3' : 'pieces']), +(opt.cols || 1)]);
const out = opt.out || '/tmp/shots/compare.jpg'; fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out, ids.length + ' pieces'); process.exit(0);
