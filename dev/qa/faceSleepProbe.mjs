// Comparison only. Keep the released recovery code in both variants.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const file = 'src/play/player/ladkit.js';
const proposed = execFileSync('git', ['show', '0bf47f13ac1a749aa22cd093b9a736440f0f76d8:' + file], { encoding: 'utf8' });
const override = { name: 'face-only', setup(b) {
  b.onLoad({ filter: /\/play\/player\/ladkit\.js$/ }, () => ({ contents: proposed }));
} };
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const reference = {};
try {
  for (const variant of ['released', 'with-heroes']) {
    const bundle = await build({
      stdin: { contents: `
        import * as T from 'three';
        import { PlayerModel } from './src/play/PlayerModel.js';
        import { keepPictures } from './src/gfx/keepPictures.js';
        Object.assign(window, { T, PlayerModel, keepPictures });`, resolveDir: process.cwd() },
      bundle: true, write: false, format: 'iife', loader: { '.css': 'empty' },
      define: { 'import.meta.env.DEV': 'false' }, plugins: variant === 'released' ? [] : [override],
    });
    for (const timing of ['settled', 'new-expression', 'new-model']) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const result = await page.evaluate(async timing => {
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        const dom = r.domElement;
        document.body.append(dom);
        r.setSize(384, 280);
        const keep = keepPictures(r, T.Texture);
        const scene = new T.Scene(), cam = new T.OrthographicCamera(-1.92, 1.92, 2.68, -.12, .1, 20);
        cam.position.z = 6;
        scene.background = new T.Color(0x91cef5);
        scene.add(new T.HemisphereLight(0xffffff, 0xffeedd, 2));
        const sun = new T.DirectionalLight(0xffffff, 1.7);
        sun.position.set(2, 4, 3);
        scene.add(sun);
        const heroes = ['lad', 'lass'].map((who, i) => {
          const m = new PlayerModel(null, {}, who);
          m.root.position.x = i ? .85 : -.85;
          scene.add(m.root);
          return m;
        });
        const settle = async () => {
          await wait(2600);
          for (let i = 0; i < 100 && keep.waiting; i++) await wait(100);
          await wait(300);
          if (keep.waiting) throw Error('copy queue did not finish');
        };
        if (timing === 'new-expression') await settle();
        for (const m of heroes) {
          m._faces.mix('wink', 'smile');
          m._faces.mix('weary', 'flat');
          m._faces.mix('heavy', 'open');
        }
        const textures = heroes.flatMap(m => m._faces.slice(0, 6));
        const pixels = t => t.image.data ?? t.image.getContext('2d').getImageData(0, 0, 256, 256).data;
        const original = textures.map(t => new Uint8Array(pixels(t)));
        if (!original.every(p => p.length === 262144 && p.some((v,i) => i % 4 === 3 && v === 255 && p[i-3] < 40))) throw Error('missing initial features');
        // Taking a reference picture must not give the copy timer a chance to run.
        const pictures = () => Array.from({length: 6}, (_, i) => {
          for (const m of heroes) m._faceMat.map = m._faces[i];
          r.render(scene, cam);
          return dom.toDataURL();
        });
        const before = pictures();
        if (timing === 'settled') await settle();
        const copied = keep.copied;
        const event = name => new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error(name)), 15000);
          dom.addEventListener(name, () => { clearTimeout(timer); resolve(); }, {once:true});
        });
        const lost = event('webglcontextlost');
        r.forceContextLoss();
        await lost;
        const canvases = textures.filter(t => t.image instanceof HTMLCanvasElement);
        for (const t of canvases) t.image.width = t.image.width;
        await wait(500);
        const restored = event('webglcontextrestored');
        r.forceContextRestore();
        await restored;
        for (let i = 0; i < 300 && keep.busy; i++) await wait(50);
        if (keep.busy) throw Error('recovery did not complete');
        const after = pictures();
        const rows = textures.map((t, index) => {
          const now = pixels(t);
          return !now.some(v => v) ? 'blank' : original[index].every((v,i) => v === now[i]) ? 'same' : 'changed';
        });
        return { before, copied, restored: keep.restored, canvasCount: canvases.length, lad: rows.slice(0,6), lass: rows.slice(6),
          matches: before.filter((v,i) => v === after[i]).length };
      }, timing);
      await page.close();
      const { before, ...stats } = result;
      const sameArtwork = !reference[timing] || before.every((v,i) => v === reference[timing][i]);
      reference[timing] ??= before;
      console.log('PROBE', variant, timing, JSON.stringify({ ...stats, sameArtwork }));
      assert.deepEqual(errors, []);
      assert.equal(stats.canvasCount, variant === 'released' ? 12 : 0);
      assert(sameArtwork);
      if (variant === 'with-heroes') assert.equal(stats.matches, 6);
    }
  }
} finally { await browser.close(); }
