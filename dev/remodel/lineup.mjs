// node dev/remodel/lineup.mjs <id> [az] [out] [--legacy: leave the last round out]   legacy | last round | new | Pip in one line-up, big, plus the handheld game view
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from './serve.mjs';
const [id, az = '0.35', out = `/tmp/shots/${id}-compare.jpg`] = process.argv.slice(2).filter((x) => !x.startsWith('--')), noLast = process.argv.includes('--legacy'), { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/shot.html`); await p.waitForFunction('window.ready');
const url = await p.evaluate(async ([id, az, noLast]) => {
  const { createStage, makeShow, loadOld, boundsOf } = await import('./stage.js'), THREE = await import('three'), c = document.createElement('canvas'), S = createStage(c, { shadow: 2048 }), W = 1500, H = 620; S.R.setPixelRatio(1); S.R.setSize(W, H * 2, false);
  const get = async (n) => { try { return (await import(`./models/pieces/${n}.js`)).default; } catch (e) { return null; } }, now = await get('../r3/' + id), old2 = await get('../pieces/' + id), list = [];
  const r = await fetch(`./old/${now.old || id}.json`); if (r.ok) { list.push(loadOld(await r.json())); await new Promise((k) => setTimeout(k, 80)); }
  for (const m of [noLast ? null : old2, now]) if (m) { const h = makeShow(m); h.animate(0, h.anims[0]); list.push(h.root); }
  S.pip.pose(1, 'stand', 10); list.push(S.pip.root); let x = 0; for (const q of list) { q.rotation.y = q === S.pip.root ? 0 : az; const b = boundsOf(q), w = Math.min(3, b.max.x - b.min.x); q.position.x = x - b.min.x; x += w + 0.25; S.models.add(q); } S.models.position.x = -(x - 0.25) / 2;
  S.setGround(x + 5, 7); const h = 1.15, r2 = Math.max(x / 2 / 2.2, 1.2), ctr = new THREE.Vector3(0, h * 0.85, 0); S.aimSun(0.1, x * 0.6 + 0.6, ctr);
  S.look(0.1, 0.12, r2 / Math.sin(14 * Math.PI / 180) * 1.02, ctr); S.draw(0, H, W, H); S.look(0.1, 0.42, r2 / Math.sin(14 * Math.PI / 180) * 1.9, ctr); S.draw(0, 0, W, H, 206);
  const o = document.createElement('canvas'); o.width = W; o.height = H * 2; o.getContext('2d').drawImage(c, 0, 0); return o.toDataURL('image/jpeg', 0.92);
}, [id, +az, noLast]); fs.mkdirSync('/tmp/shots', { recursive: true }); fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out); await b.close(); s.close(); process.exit(0);
