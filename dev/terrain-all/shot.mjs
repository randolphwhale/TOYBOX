// node shot.mjs SITE OUTDIR style,style|all [x,y,z,yaw for a far view]
import { serve } from '/home/user/toybox/dev/qa/lib.mjs'; import { createRequire } from 'module'; import fs from 'fs'; const { chromium } = createRequire('/')('playwright');
const [site, out, list = 'all'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const { url } = serve(site), b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 960, height: 540 } }); pg.setDefaultTimeout(240000); pg.on('pageerror', (e) => console.log('ERR', e.message)); pg.on('console', (m) => /THREE|shader|error/i.test(m.text()) && console.log('C', m.text().slice(0, 300)));
await pg.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('no mouse')); });
let t = Date.now(); await pg.goto(url); await pg.waitForFunction(() => !document.querySelector('#start button').disabled); console.log('page ready', Date.now() - t); await pg.screenshot({ path: out + '/start.jpg', type: 'jpeg' });
const all = await pg.evaluate(() => [...document.querySelectorAll('#start [data-style]')].map((b) => b.dataset.style)), want = list === 'all' ? all : list.split(',');
for (const s of want) { t = Date.now(); if (await pg.evaluate(() => document.querySelector('#start').hidden)) { await pg.keyboard.press('t'); await pg.waitForFunction(() => !document.querySelector('#start').hidden); }
  await pg.click(`[data-style="${s}"]`); await pg.waitForFunction(() => document.querySelector('#start').hidden && app.world?.ctx.time > 0.3); console.log('  world after', Date.now() - t); const t0 = await pg.evaluate(() => app.world.ctx.time); await pg.waitForFunction((x) => app.world.ctx.time > x + 1.5, t0);
  const draw = await pg.evaluate(() => new Promise((r) => { const i = app.renderer.info; i.autoReset = false; requestAnimationFrame(() => { i.reset(); requestAnimationFrame(() => { r([i.render.calls, i.render.triangles, i.memory.geometries, i.memory.textures]); i.autoReset = true; }); }); }));
  await pg.screenshot({ path: `${out}/${s}.jpg`, type: 'jpeg', quality: 90 }); console.log(s, Date.now() - t, await pg.evaluate(() => JSON.stringify([app.world.player.pos.toArray().map((x) => +x.toFixed(1)), ])), 'calls, triangles, geometries, textures', draw.join(' ')); }
await b.close(); process.exit();
