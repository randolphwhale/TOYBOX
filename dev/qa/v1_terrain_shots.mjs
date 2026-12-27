// V1-08 Terrain: real-build screenshots (1280x720) of the shapes pack, styles, scaled parts, patch / poly / ribbon, and play.
// Usage: node dev/qa/v1_terrain_shots.mjs [--build] [--dist /tmp/V1-08/dist] [--out /tmp/V1-08/shots]
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { ROOT, opt, flag, puppeteer, serve, sleep, log } from './lib.mjs';

const dist = opt('dist', '/tmp/V1-08/dist'), out = opt('out', '/tmp/V1-08/shots');
if (flag('build') || !fs.existsSync(path.join(dist, 'index.html'))) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
fs.mkdirSync(out, { recursive: true });

const { registry } = await import(path.join(ROOT, 'src/registry.js'));
await import(path.join(ROOT, 'src/franchises/index.js'));
const shapes = registry.allDefs().filter((d) => d.id.startsWith('shape_')).map((d) => d.id);
const STYLES = ['grass', 'stone', 'checker', 'sand', 'snow', 'sandstone', 'candy', 'ice', 'dirt', 'castle', 'moss', 'jungle', 'autumn', 'mud', 'rock', 'brick', 'wood', 'metal', 'tiles', 'paper', 'cloud', 'crystal', 'lava', 'neon', 'asphalt'];
let id = 1; const P = (type, pos, o = {}) => ({ id: 'p' + id++, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
const parts = [P('start', [0, 0, 70]), P('shape_ground', [0, -1, 0], { scale: [26, 1, 26], props: { style: 'tiles' } })];
shapes.forEach((s, i) => parts.push(P(s, [-40 + (i % 12) * 8, 0, -70 + Math.floor(i / 12) * 11], { props: { style: ['grass', 'stone', 'sand', 'snow', 'candy', 'brick'][Math.floor(i / 12) % 6] } })));
STYLES.forEach((st, i) => { parts.push(P('shape_slope30', [-60 + i * 5, 0, 30], { props: { style: st } })); parts.push(P('shape_dome', [-60 + i * 5, 0, 36], { props: { style: st } })); });
// scaled parts: patterns must keep density and decor must repeat
parts.push(P('grass_block', [40, 0, 50], { scale: [10, 1, 1] }), P('grass_block', [40, 0, 54], { scale: [1, 6, 1] }), P('castle_wall', [60, 0, 50], { scale: [4, 1, 1] }),
  P('fence', [40, 0, 58], { scale: [6, 1, 1] }), P('plank_bridge', [70, 0, 60], { scale: [1, 1, 3] }), P('stairs', [52, 0, 60], { scale: [1, 4, 1] }),
  P('striped_pillar', [32, 0, 60], { scale: [1, 3, 1] }), P('tower_roof', [60, 0, 62], { scale: [2, 2, 2] }), P('ice_block', [46, 0, 66], { scale: [4, 1, 3] }),
  P('spiral_ramp', [85, 0, 40], { props: { turns: 12, radius: 6, width: 3, climb: 5 } }));
// terrain parts
parts.push(P('terrain_patch', [-30, 0, 70], { props: { w: 24, d: 24, hills: 3, seed: 11, style: 'grass' } }),
  P('terrain_poly', [-58, 0, 72], { props: { preset: 'star', size: 16, edge: 'lip', height: 3, style: 'sandstone' } }),
  P('terrain_poly', [-58, 0, 52], { props: { preset: 'island', size: 14, edge: 'round', height: 2.5, style: 'moss' } }),
  P('terrain_ribbon', [10, 0, 105], { props: { profile: 'track', preset: 'figure8', length: 60, width: 10, autoBank: 70, supports: 'pillars' } }),
  P('terrain_ribbon', [-40, 0, 110], { props: { profile: 'tube', preset: 's_bend', length: 30, width: 4 } }),
  P('terrain_ribbon', [60, 0, 110], { props: { profile: 'halfpipe', preset: 'arc', length: 30, width: 8, height: 3 } }),
  P('terrain_ribbon', [30, 0, 80], { props: { profile: 'bridge', preset: 'hill', length: 30, width: 4, supports: 'pillars' } }));
const level = { version: 1, name: 'V1-08 terrain gallery', settings: { sky: 'day', killY: -60 }, parts };

const pp = await puppeteer(); const { srv, url } = serve(dist);
const b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app, { timeout: 90000 }); await sleep(800);
await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
await pg.evaluate((lvl) => { app.store.load(lvl); document.getElementById('ui').style.visibility = 'hidden'; }, level); await sleep(2500);
const views = [
  ['shapes_r1', [-20, 1, -70], 0, 0.42, 30], ['shapes_r1b', [24, 1, -70], 0, 0.42, 30], ['shapes_r2', [-20, 1, -59], 0, 0.42, 30], ['shapes_r2b', [24, 1, -59], 0, 0.42, 30],
  ['shapes_r3', [-20, 1, -48], 0, 0.42, 30], ['shapes_r3b', [24, 1, -48], 0, 0.42, 30], ['shapes_r4', [-20, 1, -37], 0, 0.42, 30], ['shapes_r4b', [24, 1, -37], 0, 0.42, 30],
  ['shapes_r5', [-20, 1, -26], 0, 0.42, 30], ['shapes_r5b', [24, 1, -26], 0, 0.42, 30], ['shapes_r6', [-20, 1, -15], 0, 0.42, 30],
  ['styles', [-30, 0, 33], 0.0, 0.42, 34], ['styles_b', [25, 0, 33], 0.0, 0.42, 34],
  ['scaled', [55, 2, 58], 0.5, 0.45, 40], ['spiral', [85, 20, 40], 0.4, 0.3, 75], ['patch_poly', [-42, 0, 66], 0.3, 0.6, 46], ['ribbons', [15, 2, 100], 0.0, 0.55, 90],
];
for (const [name, t, yaw, pitch, dist] of views) {
  await pg.evaluate((t, yaw, pitch, dist) => { const c = app.editor.cam; c.goalTarget.set(...t); c.target.set(...t); c.goalYaw = c.yaw = yaw; c.goalPitch = c.pitch = pitch; c.goalDist = c.dist = dist; app.editor.select?.([]); }, t, yaw, pitch, dist);
  await sleep(1800); await pg.screenshot({ path: path.join(out, name + '.png') }); log('shot', name);
}
await pg.evaluate(() => { document.getElementById('ui').style.visibility = ''; app.enterPlay(); }); await sleep(5000); await pg.screenshot({ path: path.join(out, 'play.png') }); log('shot play');
log('errors:', errors.length ? errors.slice(0, 10).join('\n') : 'none');
await b.close(); srv.close();
