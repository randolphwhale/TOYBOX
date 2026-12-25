// Pictures of terrain styles in the running game: the same small level, one picture per style and sky.
//   node dev/terrain/game.mjs OUT_FOLDER style,sides,sky[,label] ... [--dist folder] [--cam x,y,z,tx,ty,tz]
import { openApp, opt, DIST, sleep } from '../qa/lib.mjs';
const [out, ...shots] = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && !l[i - 1]?.startsWith('--')), cam = opt('cam', '7,5.2,13,-1.5,1.6,-1').split(',').map(Number);
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 720 });
let n = 0; const block = (w, h, d, pos, props) => ({ id: 'b' + n++, type: 'terrain_block', pos, yaw: 0, rot: 0, scale: [w / 8, h, d / 8], props });
for (const shot of shots) { const [style, sides, sky, name = `${style}-${sides}-${sky}`] = shot.split(','), P = { style, sides };
  const parts = [{ id: 's', type: 'spawn', pos: [1.5, 0, 3], yaw: 0, rot: 0, scale: [1, 1, 1], props: {} }, block(30, 1, 26, [0, -1, -4], P), block(7, 3, 5, [-6.5, 0, -5], P), block(5, 1.5, 5, [-0.5, 0, -5], P), block(5, 6, 5, [6, 0, -9], P), block(3, 1.5, 3, [6.5, 0, -1], P), block(3, 0.6, 3, [-6, 0, 1.5], P),
    ...[0, 1, 2].map((i) => ({ id: 'c' + i, type: 'coin', pos: [-2 + i * 1.5, 2.1, -5], yaw: 0, rot: 0, scale: [1, 1, 1], props: {} }))];
  await pg.evaluate((l) => { if (app.mode === 'play') app.exitPlay(); app.editor.replaceLevel(l, 'pictures'); app.enterPlay({}); }, { version: 1, name: 'Terrain', settings: { sky, killY: -30, timeLimit: 0 }, parts });
  await pg.waitForFunction(() => app.mode === 'play' && app.world?.player, { timeout: 60000 }); await sleep(1500);
  await pg.evaluate((c) => { for (let i = 0; i < 60; i++) app.world.update(1 / 60); const tick = app.camera.updateMatrixWorld; app.camera.updateMatrixWorld = function (...a) { this.position.set(c[0], c[1], c[2]); this.lookAt(c[3], c[4], c[5]); return tick.apply(this, a); }; app.uiRoot.style.visibility = 'hidden'; }, cam);
  await sleep(1500); await pg.screenshot({ path: `${out}/${name}.png` }); await pg.evaluate(() => { delete app.camera.updateMatrixWorld; }); console.log(name); }
if (errors.length) console.log(errors.slice(0, 5)); await close(); process.exit(0);
