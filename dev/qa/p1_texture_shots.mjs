// p1_texture: real-build screenshots (1280x720) of the texture classes fixed in this stream, plus an image streak check.
//   node dev/qa/p1_texture_shots.mjs [--dist /tmp/p1_texture/dist] [--build] [--out /tmp/p1_texture/shots]
// Scenes: the user's resized Inner Corner (grass / moss / brick, tall and wide), tall lip-soil blocks (4 m+ sides), slopes /
// ramps stretched tall, undersides (arch, overhang, sphere), spiral stair, a loop, pattern primitives (fold sheets), kart
// curves. Streak check: per screenshot, the fraction of pixels in textured regions whose local gradient is strongly
// one-directional over a 9x9 window (long smeared lines) is reported (lower is better; printed for before / after runs).
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt } from './lib.mjs';

const OUT = opt('out', '/tmp/p1_texture/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'p1_texture_shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const P = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ type, pos, rot: 0, yaw, scale, props });
const level = (name, parts) => ({ version: 1, name, settings: { sky: 'day' }, parts: [P('start', [0, 0, 30], [1, 1, 1], {}, 180), ...parts].map((p, i) => ({ id: 't' + i, ...p })) });
const SCENES = [
  ['01_inner_corner_tall', [P('ground_slab', [0, -1, 0], [6, 1, 6]), P('shape_corner_in45', [-6, 0, 0], [2, 4, 2]), P('shape_corner_in45', [2, 0, 0], [2, 4, 2], { style: 'moss' }), P('shape_corner_in45', [9, 0, 0], [2, 3, 2], { style: 'brick' })], [4, 7, 22], [2, 4, 0]],
  ['02_inner_corner_back', [P('ground_slab', [0, -1, 0], [6, 1, 6]), P('shape_corner_in45', [-6, 0, 0], [2, 4, 2]), P('shape_corner_in45', [2, 0, 0], [2, 4, 2], { style: 'moss' }), P('shape_corner_in45', [9, 0, 0], [2, 3, 2], { style: 'brick' })], [-10, 6, -14], [2, 3, 0]],
  ['03_tall_blocks_slopes', [P('ground_slab', [0, -1, 0], [6, 1, 6]), P('shape_block', [-8, 0, 0], [2, 8, 2]), P('shape_slope45', [-3, 0, 0], [2, 4, 3]), P('shape_corner_out45', [3, 0, 0], [2, 3, 2]), P('shape_quarter_pipe', [8, 0, 0], [2, 3, 2], { style: 'sand' })], [2, 6, 20], [0, 3, 0]],
  ['04_undersides', [P('ground_slab', [0, -1, 0], [6, 1, 6]), P('shape_arch', [-7, 0, 0], [2, 2, 2]), P('shape_overhang', [1, 0, 0], [2, 2, 2]), P('shape_sphere', [8, 0, 0], [1, 3, 1])], [1, 1.2, 14], [1, 4, 0]],
  ['05_round_and_stairs', [P('ground_slab', [0, -1, 0], [6, 1, 6]), P('shape_spiral_stair', [-8, 0, 0], [1, 1, 1]), P('shape_log', [0, 0, 0], [1, 3, 1]), P('shape_dome', [7, 0, 0], [3, 1, 1]), P('shape_stairs', [12, 0, 0], [1, 3, 1])], [2, 7, 20], [2, 2, 0]],
  ['06_loop_and_patterns', [P('ground_slab', [0, -1, 0], [6, 1, 6]), P('shape_loop', [-6, 0, 0]), P('fold_paper_house', [4, 0, 0]), P('fold_kraft_block', [9, 0, 0], [1, 1, 4]), P('shape_cylinder', [13, 0, 0], [1, 4, 1], { style: 'brick' })], [3, 6, 22], [3, 3, 0]],
  ['07_kart_curves', [P('ground_slab', [0, -1, 0], [8, 1, 8]), P('kt_curve_90_tight', [-10, 0, -6], [1, 1, 1], { width: 24 }), P('kt_taper_narrow', [14, 0, -6], [1, 1, 1], { width: 24 })], [0, 26, 26], [2, 0, -4]],
];
// streak metric: structure tensor coherence over 9x9 windows on luminance, counted where there is texture (gradient energy)
async function streakScore(pg) {
  return pg.evaluate(async () => {
    const cv = app.renderer.domElement; const w = cv.width, h = cv.height; const c2 = document.createElement('canvas'); c2.width = w; c2.height = h; const g = c2.getContext('2d'); app.renderer.render(app.scene, app.camera); g.drawImage(cv, 0, 0);
    const d = g.getImageData(0, 0, w, h).data; const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
    let tex = 0, coh = 0; const R = 4;
    for (let y = R + 1; y < h - R - 1; y += 6) for (let x = R + 1; x < w - R - 1; x += 6) {
      let a = 0, b = 0, c = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = (y + j) * w + x + i; const gx = L[k + 1] - L[k - 1], gy = L[k + w] - L[k - w]; a += gx * gx; b += gx * gy; c += gy * gy; }
      const tr = a + c; if (tr < 81 * 40) continue; tex++; const det = a * c - b * b; const q = Math.sqrt(Math.max(0, tr * tr / 4 - det)); const l1 = tr / 2 + q, l2 = tr / 2 - q; if ((l1 - l2) / (l1 + l2) > 0.9) coh++;
    }
    return { tex, streak: tex ? coh / tex : 0 };
  });
}
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
try {
  for (const [name, parts, camPos, look] of SCENES) {
    await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), level(name, parts));
    try { await pg.waitForFunction(() => !!app.world, { timeout: 20000 }); } catch (e) { res.notes.push(`${name}: no world`); continue; }
    await sleep(1800); await pg.keyboard.press('Enter'); await sleep(300);
    await pg.evaluate((pos, look) => { const w = app.world; w.camera.update = () => {}; app.camera.position.set(...pos); app.camera.lookAt(...look); app.camera.updateMatrixWorld(); }, camPos, look);
    await sleep(700); await pg.screenshot({ path: `${OUT}/${name}.png` });
    const s = await streakScore(pg); res.metrics[name] = +s.streak.toFixed(3); log(`  ${name}: streak-like windows ${(s.streak * 100).toFixed(1)}% of ${s.tex} textured`);
    await pg.evaluate(() => app.exitPlay?.());
    await sleep(800);
  }
  if (app.errors.length) { res.notes.push(...app.errors.slice(0, 5)); }
} finally { await app.close(); }
res.summary = `${SCENES.length} scenes -> ${OUT}; streak score ${Object.values(res.metrics).map((v) => (v * 100).toFixed(1) + '%').join(' ')}`;
finish(res);
