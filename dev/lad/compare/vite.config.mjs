// Builds the before-and-after page of the skirt fixes into one self-contained file set:
//   npx vite build --config dev/lad/compare/vite.config.mjs --outDir <dir>
// The page holds one copy of the game. The hero's model code is in it twice: as it is now, and as it was before the skirt
// fixes. `import { PlayerModel } from 'before:PlayerModel'` gives the old one: PlayerModel.js and the player files that lead to
// ladanim.js and lass.js are loaded a second time, with before/ladanim.js and before/lass.js in their place. Everything else
// (World, physics, pieces) is shared, so one run of a move drives both models.
import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.resolve(HERE, '../../../src'), norm = (id) => id.split('?')[0].split(path.sep).join('/');
const P = (f) => path.join(SRC, 'play', f), OLD = { [P('player/ladanim.js')]: path.join(HERE, 'before/ladanim.js'), [P('player/lass.js')]: path.join(HERE, 'before/lass.js') };
const TWICE = new Set([P('PlayerModel.js'), P('player/ladkit.js'), P('player/ladpowers.js'), P('player/ladwear.js'), ...Object.keys(OLD)]);
const TAG = '\0before:';
const before = {
  name: 'before', enforce: 'pre',
  async resolveId(source, importer) {
    if (source === 'before:PlayerModel') return TAG + P('PlayerModel.js');
    if (!importer?.startsWith(TAG)) return null;
    const r = await this.resolve(source, importer.slice(TAG.length), { skipSelf: true });
    return r && TWICE.has(r.id) ? TAG + r.id : r;
  },
  load(id) { if (id.startsWith(TAG)) { const f = id.slice(TAG.length); return fs.readFileSync(OLD[f] || f, 'utf8'); } return null; },
};
export default defineConfig({
  root: HERE, base: './', logLevel: 'warn', plugins: [before],
  build: {
    emptyOutDir: true, chunkSizeWarningLimit: 40000, assetsInlineLimit: 100000, modulePreload: false, cssCodeSplit: false,
    rollupOptions: { input: path.join(HERE, 'index.html'), treeshake: { moduleSideEffects: (id) => !norm(id).includes('/src/successor/models/') },
      output: { inlineDynamicImports: true, entryFileNames: 'page.js', assetFileNames: 'assets/[name]-[hash][extname]' } },
  },
});
