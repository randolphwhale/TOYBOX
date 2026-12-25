// A level in one style of terrain, played in the real game: high ground, joined steps, ledges, a Cone Hill, a block that moves, one that turns and one that lies
// at a slant. Takes pictures while Lad stands, runs and jumps.
//   node dev/terrain/play.mjs --style=canyon [--look=handheld|console] [--sky=day|sunset|night] [--sides=v1|v2] [--out=/tmp/terrain-play] [--build]
import { createRequire } from 'module'; import fs from 'fs'; import { ensureDist, serve } from '../qa/lib.mjs';
const opt = (k, d) => process.argv.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, dir = opt('out', '/tmp/terrain-play'), style = opt('style', undefined), look = opt('look', 'handheld'), sky = opt('sky', 'day'), sides = opt('sides', 'v2'); fs.mkdirSync(dir, { recursive: true });
const { srv, url } = serve(ensureDist()); // --dist=<folder>: a build that is there already
const b = await createRequire('/')('playwright').chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: +opt('scale', 1) }); p.setDefaultTimeout(60000); let bad = 0;
await p.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no mouse here')); }; }); p.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.message.slice(0, 300)); });
await p.goto(url + '?notitle'); await p.waitForFunction(() => window.app?.editor); await p.keyboard.press('Escape');
await p.evaluate(async ([style, sides, look, sky]) => { let n = 0; const T = (x, y, z, w, h, d, props = {}, type = 'terrain_block', more = {}) => ({ id: 't' + n++, type, pos: [x, y, z], rot: 0, yaw: 0, scale: [w / 8, h, d / 8], props: { style, sides, ...props }, ...more });
  const parts = [{ id: 's', type: 'start', pos: [0, 0, 9], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, T(0, -4, 0, 26, 4, 26), T(-8, 0, -6, 8, 3, 8), T(-10, 3, -8, 4, 3.5, 4), T(-3, 0, -6, 2, 1.5, 4), T(8, 0, -8, 7, 6, 5), T(8, 0, -3.5, 7, 2.2, 4),
    T(3, 0, 3, 1, 1, 1), T(0, -4, -26, 10, 4, 12, { grass: ['top', 'front'] }), T(6, 1.5, 3, 3, 1, 3, { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 3, 0]], mode: 'pingpong', speed: 1.5 } }), T(-7, 1, 5, 4, 1, 4, {}, 'terrain_block', { yaw: 0.6 }), T(9, 0, 7, 5, 0.6, 5, {}, 'land_cone')];
  for (const q of parts) q.pos[2] *= -1; // the game's camera looks this way at the start
  app.store.load({ version: 1, name: style || 'meadow', parts, settings: { sky, look }, exposed: [] }); app.editor.frameLevel(); }, [style, sides, look, sky]);
const name = [style || 'meadow', look, sky, sides].join('-'), shot = (k) => p.screenshot({ path: `${dir}/${name}-${k}.jpg`, type: 'jpeg', quality: 92 });
await p.waitForTimeout(1500); await p.evaluate(() => { app.editor.play(); }); await p.waitForFunction(() => app.world); await p.waitForTimeout(4000); await shot('1');
await p.keyboard.down('w'); await p.waitForTimeout(900); await p.keyboard.press('Space', { delay: 120 }); await p.waitForTimeout(250); await shot('2'); await p.waitForTimeout(700); await p.keyboard.up('w'); await p.waitForTimeout(900); await shot('3');
console.log(name, JSON.stringify(await p.evaluate(() => { const pl = app.world?.player, r = app.renderer?.info?.render; return { at: (pl?.pos || pl?.position)?.toArray?.().map((v) => +v.toFixed(2)), calls: r?.calls, tris: r?.triangles }; })), bad ? 'ERRORS' : ''); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
