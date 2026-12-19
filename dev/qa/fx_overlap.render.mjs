// fx_overlap (a) render flicker test (browser). Used by dev/qa/fx_overlap.mjs --render (or --only=all).
// Scenes of overlapping parts (coplanar duplicates, half overlaps with other types, yawed overlaps, 2 mm offsets, kart road
// pieces laid over each other, terrain shapes inside a floor, water over a floor) at scale 0.25 / 1 / 4, in play mode (static
// batches) and in the editor, from near / mid / far cameras at a steep and a grazing pitch. Every view is rendered twice with a
// sub-pixel sideways camera shift. A z-fight or shadow-acne region changes colour wholesale between the two frames (one surface
// wins the depth / shadow test in one frame, the other in the next); a stable scene only changes on anti-aliased edges.
// Metric per view: "flicker pixels" = pixels whose colour changes by more than 48 (any channel) AND whose 3x3 neighbourhood
// changed too (blobs, not 1-px edge lines). Budget: 0.02 % of the frame. Shots of the worst views go to /tmp/fx_overlap/shots.
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { ROOT, opt, flag, openApp, sleep, log } from './lib.mjs';

const DIST = opt('dist', process.env.QA_DIST || '/tmp/fx_overlap/dist');
const OUT = opt('out', '/tmp/fx_overlap/shots');
const BUDGET = 0.0002;

export async function flickerRender() {
  if (flag('build') || !fs.existsSync(path.join(DIST, 'index.html'))) execSync(`npx vite build --outDir ${DIST} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  fs.mkdirSync(OUT, { recursive: true });
  const W = 960, H = 560;
  const app = await openApp(DIST, { width: W, height: H, gc: false });
  const { pg } = app;
  const scenes = sceneList();
  const views = [], offenders = [];
  let shots = 0, bad = 0, worst = 0;
  for (const sc of scenes) {
    if (process.argv.some((a) => a.startsWith('--scene=')) && !sc.key.includes(opt('scene', ''))) continue;
    for (const mode of sc.modes || ['play', 'edit']) {
      const ok = await pg.evaluate(PAGE_LOAD, sc.parts, mode).catch((e) => String(e));
      if (ok !== true) { offenders.push(`${sc.key} ${mode}: could not load (${ok})`); continue; }
      await sleep(mode === 'play' ? 900 : 700);
      for (const D of sc.dists) for (const pitch of [0.55, 0.2]) {
        const r = await pg.evaluate(PAGE_SHOT, { D: D * sc.sc, pitch, yaw: sc.yaw ?? 0.7, focus: sc.focus || [0, 0.5 * sc.sc, 0], save: flag('shots') || process.env.FX_SHOTS === '1' });
        if (!r || r.err) { offenders.push(`${sc.key} ${mode}: ${r?.err || 'no result'}`); continue; }
        shots++;
        const frac = r.flicker / (r.w * r.h);
        const key = `${sc.key}_${mode}_d${D}_p${pitch}`;
        views.push({ key, flicker: r.flicker, frac, changed: r.changed });
        if (r.png) fs.writeFileSync(path.join(OUT, key + '.png'), Buffer.from(r.png.split(',')[1], 'base64'));
        if (r.diff) fs.writeFileSync(path.join(OUT, key + '_diff.png'), Buffer.from(r.diff.split(',')[1], 'base64'));
        worst = Math.max(worst, r.flicker);
        if (frac > BUDGET) { bad++; offenders.push(`${key}: ${r.flicker} flicker px (${(frac * 100).toFixed(3)} %), ${r.changed} changed px`); }
      }
    }
  }
  await pg.evaluate(() => { app.renderer.setAnimationLoop(() => app.frame()); });
  if (app.errors.length) offenders.push(...app.errors.slice(0, 5).map((e) => 'page: ' + e));
  await app.close();
  views.sort((a, b) => b.flicker - a.flicker);
  log(`render: ${shots} views, ${bad} over the flicker budget (${(BUDGET * 100).toFixed(2)} %); worst: ${views.slice(0, 5).map((v) => `${v.key}=${v.flicker}`).join(', ')}`);
  return { shots, bad, worst, offenders, metrics: { shots, bad, worst, top: views.slice(0, 8) } };
}

const P = (id, type, pos, scale = [1, 1, 1], yaw = 0, props = {}) => ({ id, type, pos, rot: 0, yaw, scale, props });
function sceneList() {
  const S = [];
  const floors = ['block', 'grass_block', 'shape_slab', 'shape_plate', 'ground_slab', 'ice_floor', 'shape_disc', 'gulch_desert_floor', 'terrain_poly', 'sand_block', 'star_hangar_floor', 'shape_hex'];
  for (const sc of [1, 4, 0.25]) {
    const parts = [P('st', 'start', [0, 0, -30 * sc])];
    floors.forEach((t, i) => {
      const t2 = floors[(i * 5 + 3) % floors.length];
      const gx = ((i % 4) - 1.5) * 7 * sc, gz = (Math.floor(i / 4) - 1) * 7 * sc;
      parts.push(P('a' + i, t, [gx, 0, gz], [sc, sc * 0.5, sc]));
      parts.push(P('b' + i, t, [gx, 0, gz], [sc, sc * 0.5, sc])); // exact duplicate
      parts.push(P('c' + i, t2, [gx + 0.9 * sc, 0, gz + 0.6 * sc], [sc, sc * 0.5, sc], 25)); // other type, yawed, half overlap
      parts.push(P('d' + i, 'block', [gx - 0.8 * sc, 0.002 * sc, gz - 0.7 * sc], [0.8 * sc, 0.5 * sc, 0.8 * sc], 10)); // 2 mm proud
    });
    // a big ground under it all, coplanar with nothing but overlapped by everything (shadows, depth at the far views)
    parts.push(P('g', 'shape_ground', [0, -1 * sc, 0], [4 * sc, sc, 3 * sc]));
    S.push({ key: 'floors_s' + sc, sc, parts, dists: sc === 1 ? [7, 20, 55] : [7, 22], yaw: 0.7 });
  }
  // same spot, different types (a maker drops a grass block onto a block): identical footprints and tops, different meshes
  const same = [['block', 'grass_block'], ['sand_block', 'snow_block'], ['block', 'shape_block'], ['candy_block', 'sand_block'], ['ground_slab', 'gulch_desert_floor'], ['dune_sand_floor', 'shape_ground'], ['realm_castle_block', 'fern_jungle_block'], ['tide_sand_block', 'shape_cube'], ['shape_slab', 'shape_slab'], ['carni_sawdust_floor', 'ice_floor']];
  for (const sc of [1, 3]) {
    const parts = [P('st', 'start', [0, 0, -40 * sc])];
    same.forEach(([a, b], i) => { if (opt('pair', '') !== '' && +opt('pair') !== i) return; const gx = ((i % 5) - 2) * 9 * sc, gz = (Math.floor(i / 5) - 0.5) * 9 * sc; parts.push(P('s' + i, a, [gx, 0, gz], [sc, sc, sc]), P('t' + i, b, [gx, 0, gz], [sc, sc, sc], i % 3 === 2 ? 90 : 0)); });
    S.push({ key: 'samespot_s' + sc, sc, parts, dists: [12, 40], yaw: 0.5 });
  }
  // the user's report: kart road pieces laid over each other (duplicate straight, a curve over a straight, a yawed long straight)
  S.push({ key: 'kart_overlap', sc: 1, focus: [2, 0, 8], parts: [P('st', 'start', [0, 0, -40]), P('k1', 'kt_straight', [0, 0, 0]), P('k1b', 'kt_straight', [0, 0, 0]), P('k2', 'kt_curve_90', [0, 0, 6]), P('k3', 'kt_straight_long', [3, 0, 4], [1, 1, 1], 35), P('k4', 'kt_straight', [0, 0, 12])], dists: [10, 30, 70], yaw: 2.4 });
  // terrain: patch / poly / ribbon / shapes / water overlapping a ground and each other
  S.push({ key: 'terrain_mix', sc: 1, parts: [P('st', 'start', [0, 0, -40]), P('g', 'shape_ground', [0, -1, 0], [2, 1, 2]), P('t1', 'terrain_patch', [0, 0, 0]), P('t2', 'terrain_poly', [3, 0, -2]), P('t3', 'shape_hill', [-3, 0, -3]), P('t4', 'shape_slab', [-4, 0, 4], [2, 1, 2]), P('t5', 'shape_slab', [-4, 0, 4], [2, 1, 2]), P('t6', 'terrain_ribbon', [2, 0, 6]), P('t7', 'water', [5, -0.5, 5], [1.5, 0.5, 1.5]), P('t8', 'block', [5, -1, 5], [3, 1, 3])], dists: [10, 30], yaw: 0.9 });
  return S;
}

// in page: load a level into the editor (and enter play mode)
const PAGE_LOAD = async (parts, mode) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  app.renderer.setAnimationLoop(() => app.frame());
  if (app.mode === 'play') { app.exitPlay(); await sleep(200); }
  app.store.load({ version: 1, name: 'fx_overlap', settings: { sky: 'day' }, parts });
  await sleep(400);
  if (mode === 'play') { app.enterPlay(); await sleep(200); if (app.mode !== 'play') return 'not in play'; }
  return true;
};
// in page: freeze the loop, render the view twice (sub-pixel sideways shift), count flicker pixels
const PAGE_SHOT = async ({ D, pitch, yaw, focus, save }) => {
  try {
    const r = app.renderer, cam = app.camera, gl = r.getContext();
    r.setAnimationLoop(null);
    const V = cam.position.constructor;
    const f = new V(focus[0], focus[1], focus[2]);
    const dir = new V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const side = new V(Math.cos(yaw), 0, -Math.sin(yaw));
    const put = (s) => { cam.position.copy(f).addScaledVector(dir, D).addScaledVector(side, s); cam.lookAt(f.clone().addScaledVector(side, s)); cam.updateMatrixWorld(true); };
    put(0);
    for (let i = 0; i < 3; i++) { app.env.update(0.0001, f); r.render(app.scene, cam); } // fit near / far / shadow box to this view
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const grab = () => { r.render(app.scene, cam); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    put(0); const A = grab();
    const png = save ? r.domElement.toDataURL('image/png') : null;
    // shift = 0.15 px at the focus distance
    const pxWorld = (2 * D * Math.tan((cam.fov * Math.PI) / 360)) / h;
    put(pxWorld * 0.15); const B = grab();
    const ch = new Uint8Array(w * h); let changed = 0;
    for (let i = 0, j = 0; j < w * h; i += 4, j++) { const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])); if (d > 48) { ch[j] = 1; changed++; } }
    let flicker = 0; const fl = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const j = y * w + x; if (!ch[j]) continue;
      let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += ch[j + dy * w + dx];
      if (n >= 7) { flicker++; fl[j] = 1; }
    }
    let diff = null;
    if (save) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const im = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((h - 1 - y) * w + x), o = (y * w + x) * 4; const v = fl[s] ? 255 : ch[s] ? 120 : 0; im.data[o] = v; im.data[o + 1] = fl[s] ? 0 : v; im.data[o + 2] = fl[s] ? 0 : v; im.data[o + 3] = 255; }
      g.putImageData(im, 0, 0); diff = c.toDataURL('image/png');
    }
    return { flicker, changed, w, h, png, diff };
  } catch (e) { return { err: String(e && e.stack || e).slice(0, 300) }; }
};
