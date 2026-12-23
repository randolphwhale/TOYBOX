// node dev/remodel/shelf.mjs <out.jpg> <id...>   the new pieces in one row between approved ones (crate, Wooden Sword) and Pip, front on and in the handheld view.
// Use it to judge whether a piece is busier or plainer than what w has approved.   --turn=0.4
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from './serve.mjs';
const a = process.argv.slice(2), turn = +(a.find((x) => x.startsWith('--turn='))?.slice(7) ?? 0.4), [out, ...ids] = a.filter((x) => !x.startsWith('--')), { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/shot.html`); await p.waitForFunction('window.ready');
const url = await p.evaluate(async ([ids, turn]) => {
  const { createStage, makeShow, boundsOf } = await import('./stage.js'), THREE = await import('three'), c = document.createElement('canvas'), S = createStage(c, { shadow: 2048 }), W = 1800, H = 560; S.R.setPixelRatio(1); S.R.setSize(W, H * 2, false);
  const get = async (n) => { for (const d of ['r3', 'pieces', 'world']) try { return (await import(`./models/${d}/${n}.js`)).default; } catch (e) {} }, list = [];
  for (const id of ['base_crate', ...ids, 'gear_base_wooden_sword']) { const [n, v] = id.split(':'), h = makeShow(await get(n), { variant: +v || 0 }); h.animate(0, h.anims[0]); h.root.rotation.y = turn; list.push(h.root); } S.pip.pose(1, 'stand', 10); list.push(S.pip.root);
  let x = 0; for (const q of list) { const b = boundsOf(q); q.position.x = x - b.min.x; x += b.max.x - b.min.x + 0.2; S.models.add(q); } S.models.position.x = -(x - 0.2) / 2; S.setGround(x + 4, 6); const ctr = new THREE.Vector3(0, 0.95, 0); S.aimSun(0.1, x * 0.6 + 0.6, ctr);
  const r = x / 2 / (W / H) * 1.06; S.look(0, 0.1, r / Math.tan(14 * Math.PI / 180), ctr); S.draw(0, H, W, H); S.look(0, 0.42, r / Math.tan(14 * Math.PI / 180) * 1.1, ctr); S.draw(0, 0, W, H, 140);
  const o = document.createElement('canvas'); o.width = W; o.height = H * 2; o.getContext('2d').drawImage(c, 0, 0); return o.toDataURL('image/jpeg', 0.92);
}, [ids, turn]); fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out); process.exit(0);
