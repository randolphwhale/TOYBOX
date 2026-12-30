// What shows of Lad when something hides him (w, 24 December 2026), on real pixels:
//   - partly covered: nothing at all helps the player see him
//   - mostly covered: his dark shape through the piece, one even tone, nothing else
//   - the peephole: only when what hides him is right at the camera and fills most of the screen
//   node dev/qa/successor/coveredLad.test.mjs [--out /tmp/covered]     --out also saves a picture of every case
// Every case runs the game's own frames by hand. The dark shape is read by drawing the same frame with it switched off.
import fs from 'fs';
import { openApp, ensureDist, opt } from '../lib.mjs';

const OUT = opt('out', ''); if (OUT) fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, name, info = '') => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const P = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });
// ('block' is 2 x 1 x 2 m at scale 1, bottom-centre origin)
const LEVEL = { version: 1, name: 'covered Lad', settings: { sky: 'day' }, parts: [
  P('start', 'start', [0, 0, 0]), P('ground', 'block', [0, -1, 0], [90, 1, 90]),
  P('trunk', 'block', [20, 0, -2], [0.45, 7, 0.45]), P('wall', 'block', [40, 0, -2.5], [4, 5, 0.3]), P('bush', 'bush', [-20, 0, -2.2], [3.4, 3.4, 1.6]),
  P('secret', 'block', [-40, 0, -2.5], [4, 5, 0.3], { $camSolid: true }), P('solid', 'block', [-60, 0, -2.5], [4, 5, 0.3], { $look: { obstruction: 'opaque' } }),
  // a platform overhead that pulls up, and a wall hanging from it
  P('ceiling', 'ground_slab', [80, 11, 0], [1.5, 1, 1.5]), P('pull', 'gravity_shape', [80, 1, 0], [1.5, 1.25, 1.5], { shape: 'flat', toward: 'up' }), P('hung', 'block', [80, 5, -2.5], [4, 6, 0.3]),
  // right at the lens, which stands 8 m behind Lad: see EYE
  P('post', 'block', [0, 0, 33.2], [0.035, 5, 0.03]), P('small', 'block', [20, 1.99, 33.2], [0.28, 0.75, 0.03]), P('beside', 'block', [42.25, 0, 33.2], [2, 5, 0.03]),
  P('close', 'block', [60, 0, 33.2], [2.5, 5, 0.03]), P('far', 'block', [-40, 0, 36.2], [8, 9, 0.03]),
] };
const EYE = [0, 2.6, -8];
const PAGE = () => {
  const w = app.world, p = w.player, rig = w.camera.rig, R = app.renderer, gl = R.getContext(), cam = app.camera;
  app.frame = () => {};
  const T = p.pos.constructor, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const grab = () => { R.render(app.scene, cam); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  window.COV = {
    // Lad at pos seen from `from` (relative to him), looking at his chest
    async run(o) {
      const pos = new T(...o.pos);
      p.teleport ? p.teleport(pos.clone(), o.yaw || 0) : p.pos.copy(pos);
      const eye = pos.clone().add(new T(...o.from)), chest = pos.clone(); chest.y += o.down ? -1 : 1;
      rig.settings.align = 'off';
      const frame = () => {
        p.pos.copy(pos); p.vel.set(0, 0, 0); w.update(1 / 60);
        cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(chest); cam.updateMatrixWorld(true);
        rig._fades(1 / 60, p, cam.position, p.scale || 1); // the rig's own rules, for this lens
      };
      let flips = 0, was = null; const n = o.frames || 28;
      for (let i = 0; i < n; i++) { frame(); R.render(app.scene, cam); await tick(); if (i > n / 2) { const s = rig.cover.covered + '' + rig.cover.filled; if (was !== null && s !== was) flips++; was = s; } }
      const sil = p.model.silhouette, A = grab(); sil.quad.visible = false; const B = grab(); sil.update(0);
      p.model.root.visible = false; const N = grab(); p.model.root.visible = true;
      // the dark shape: pixels that change with it on, and how evenly it darkens them
      let dark = 0, lighter = 0, lad = 0;
      for (let i = 0; i < A.length; i += 4) {
        const a = A[i] + A[i + 1] + A[i + 2], b = B[i] + B[i + 1] + B[i + 2];
        if (b - a > 24) dark++; else if (a - b > 24) lighter++;
        if (Math.abs(B[i] - N[i]) + Math.abs(B[i + 1] - N[i + 1]) + Math.abs(B[i + 2] - N[i + 2]) > 24) lad++;
      }
      R.render(app.scene, cam);
      return { hidden: +rig.cover.hidden.toFixed(2), fill: +rig.cover.fill.toFixed(2), covered: rig.cover.covered, filled: rig.cover.filled, up: +(p.gravityFrame ? new T(0, 1, 0).applyQuaternion(p.gravityFrame.q).y : 1).toFixed(1), k: +sil.k.toFixed(2), hole: +rig.fade.k.toFixed(2), dark, lighter, lad, flips };
    },
  };
};
const app = await openApp(ensureDist(), { width: 640, height: 360 });
const { pg } = app;
try {
  await pg.evaluate((l) => app.enterPlay({ level: l }), LEVEL);
  await pg.waitForFunction(() => app.world?.player && app.world.ctx.time > 0.3, { timeout: 60000 });
  await pg.evaluate(() => { document.getElementById('ui').style.display = 'none'; });
  await pg.evaluate(PAGE);
  // Restore needs the original pixels even if the paint canvas is discarded.
  ok(await pg.evaluate(() => {
    const faces = app.world.player.model._faces;
    return [...faces, faces.mix('wink', 'smile')].every(({ image }) =>
      image.data?.some((v, i) => i % 4 === 3 && v === 255 && image.data[i - 3] < 40));
  }), 'Base and newly painted expressions retain opaque dark strokes for a graphics reset');
  ok(await pg.evaluate(() => {
    const m = app.world.player.model;
    let paint;
    m.head.traverse(o => { if (o.material === m._faceMat) paint = o.geometry; });
    if (!paint?.index?.count) return false;
    const uv = paint.attributes.uv, ids = paint.index.array;
    for (let i = 0; i < ids.length; i += 3) {
      const a = uv.getX(ids[i]), b = uv.getX(ids[i + 1]), c = uv.getX(ids[i + 2]);
      if (Math.max(a, b, c) - Math.min(a, b, c) > 0.5) return false;
    }
    return true;
  }), 'No face triangle samples across the texture seam behind the hair');
  const run = async (name, o) => { const r = await pg.evaluate((o) => COV.run(o), { from: EYE, ...o }); if (OUT) await pg.screenshot({ path: `${OUT}/${name.replace(/\W+/g, '-')}.png` }); console.log(`  ${name}: ${JSON.stringify(r)}`); return r; };
  const nothing = (r) => r.k === 0 && r.dark + r.lighter < 5 && r.hole === 0, shape = (r) => r.k > 0.95 && r.dark > 350 && r.lighter < 5 && r.hole === 0;

  let r = await run('open ground', { pos: [0, 0, 0] });
  ok(nothing(r) && r.hidden === 0, 'open ground: nothing', `${r.hidden} hidden`);
  r = await run('half behind a trunk', { pos: [20.5, 0, 0] });
  ok(nothing(r) && r.hidden > 0.2 && r.hidden < 0.75, 'half behind a trunk: nothing helps', `${r.hidden} hidden`);
  r = await run('behind a trunk', { pos: [20, 0, 0] });
  ok(r.hidden < 0.75 ? nothing(r) : shape(r), 'straight behind the trunk: his dark shape if it hides most of him', `${r.hidden} hidden`);
  r = await run('behind a wall', { pos: [40, 0, 0] });
  ok(shape(r) && r.lad < 30, 'behind a wall: his dark shape, no hole in the wall', JSON.stringify(r));
  r = await run('behind a bush', { pos: [-20, 0, 0] });
  ok(shape(r), 'behind a bush without collision: his dark shape', JSON.stringify(r));
  r = await run('upside down behind a wall', { pos: [80, 10.98, 0], from: [0, -2.6, -8], down: true, frames: 60 });
  ok(r.up < -0.9 && shape(r), 'standing on a ceiling behind a wall: his dark shape', JSON.stringify(r));
  r = await run('behind a secret wall', { pos: [-40, 0, 0] });
  ok(r.dark + r.lighter < 5 && r.hole === 0 && r.lad < 30, 'behind a secret wall: nothing');
  r = await run('behind a solid piece', { pos: [-60, 0, 0] });
  ok(r.dark + r.lighter < 5 && r.hole === 0 && r.lad < 30, 'behind a piece set to Solid: nothing');
  r = await run('post at the lens', { pos: [0, 0, 40] });
  ok(nothing(r), 'a thin post right at the lens across part of him: nothing', JSON.stringify(r));
  r = await run('small board at the lens', { pos: [20, 0, 40] });
  ok(shape(r), 'a small board at the lens that hides him but not most of the screen: his dark shape, no hole', JSON.stringify(r));
  r = await run('board fills the screen beside him', { pos: [40, 0, 40] });
  ok(nothing(r), 'something at the lens that leaves most of him in view: nothing', JSON.stringify(r));
  r = await run('wall at the lens', { pos: [60, 0, 40], frames: 56 });
  ok(r.filled && r.hole > 0.95 && r.lad > 600, 'a wall right at the lens that fills the screen: the peephole opens and shows him', JSON.stringify(r));
  ok(r.flips === 0, 'and it stays open', `${r.flips} changes in 28 frames`);
  r = await run('wall farther off', { pos: [-40, 0, 40] });
  ok(shape(r), 'a wall that fills the screen but stands farther off: his dark shape, no hole', JSON.stringify(r));
} catch (e) { ok(false, 'script: ' + (e.stack || e.message)); }
const errs = app.errors.filter((e) => !/favicon|Failed to load resource/.test(e));
ok(!errs.length, 'no page errors', errs.slice(0, 3).join(' | '));
await app.close();
console.log(fails ? `coveredLad: ${fails} failed` : 'coveredLad: all passed');
process.exit(fails ? 1 : 0);
