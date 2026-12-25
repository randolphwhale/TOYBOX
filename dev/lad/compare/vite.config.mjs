// Builds view.html (one hero in the real World, posed by a scene of ../scenes.mjs) into one self-contained file set, for the
// before-and-after page: npx vite build --config dev/lad/compare/vite.config.mjs --outDir <dir>
import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), norm = (id) => id.split('?')[0].split(path.sep).join('/');
export default defineConfig({
  root: HERE, base: './', logLevel: 'warn',
  build: {
    emptyOutDir: true, chunkSizeWarningLimit: 40000, assetsInlineLimit: 100000, modulePreload: false, cssCodeSplit: false,
    rollupOptions: { input: path.join(HERE, 'view.html'), treeshake: { moduleSideEffects: (id) => !norm(id).includes('/src/successor/models/') },
      output: { inlineDynamicImports: true, entryFileNames: 'view.js', assetFileNames: 'assets/[name]-[hash][extname]' } },
  },
});
