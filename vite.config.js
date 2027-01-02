// FIXED chunk file names (publishing / the sandbox loader depend on them; every chunk is a sibling in assets/ loaded by relative URL):
//   assets/app.js        entry: boot shell (renderer, sky, level store, registries, sound, pack heads / stubs); P3: <= 1.8 MB
//   assets/three.js      three.js
//   assets/meadow.js     P3: the meadow franchise (src/franchises/meadow/**, the src/parts + _base files it imports, light kit /
//                        extras stubs) + every module two or more lazy chunks share; loaded first at boot (registry.ensureFor),
//                        never depends on another lazy chunk (every lazy chunk may depend on it)
//   assets/play.js       P3: the play engine (src/play/bundle.js: World, HUD, pause card, game runner, hub travel) + what only it
//                        reaches; fetched at boot next to the editor (App.loadPlay; enterPlay / travel / playGame wait for it)
//   assets/editor.js     the editor (src/editor/Editor.js + every module only it reaches), loaded right after the first paint
//   assets/extras.js     wave-6/7 _base part files (party, volley, scorecards, fusion, style, stable, boxgen, hub, garage, dogfight,
//                        satchel, hatchery, athletics, heroes; src/packs/config.js) + what only they reach (their HUD / systems
//                        not used by always-on code); loaded by registry.ensureFor / ensurePacks
//   assets/fr-<id>.js    one per lazy franchise (src/franchises/<id>/**), loaded by registry.ensure*/loadFranchise
//   assets/adventure.js  the rpg_ pieces: quest givers, chests, shrines, gates, companions, Wayposts (src/parts/kit_rpg.js)
//   assets/kit-<name>.js kit engine src/kits/<name>/**, kit UI src/ui/<name>/**, kit part files (src/packs/config.js) (+ what only
//                        they reach), for every name in KIT_NAMES; loaded by ensureKits / registry.ensureFor
//   assets/meta.js       labels, categories, tags, descriptions, prop schemas of the franchise / pack stubs (registry.attachMeta;
//                        fetched with the editor)
//   assets/sound-<id>.js one recorded instrument (src/audio/rec/<id>.js); fetched the first time a song, a block, a theme or the Music
//                        Room wants it
//   assets/sound-mixer.js  the node that plays every note (src/audio/mixerCode.js), for pages that may only load their own files
//   assets/shows.js      showcase levels of the lazy franchises and kit / extras packs (Worlds list, hub portals; ensureShows())
//   assets/front.js      W5a: the play-first front end (src/front/**: title, menus, Game Select); fetched first thing at boot; <= 150 KB
//   assets/school.js     W5a: Maker School lesson engine + lesson data (src/school/**); loaded when a lesson opens; <= 250 KB
//   assets/games.js      W5a: built-in game builder library (src/games/_shared/** + modules two game chunks share); <= 80 KB
//   assets/game-<id>.js  W5a: one built-in game (src/games/<id>/**; unboxing worlds: game-unboxing-w<N>.js); loadBuiltinGame(id);
//                        <= 400 KB (worlds <= 200 KB); among lazy chunks it depends on games.js / meadow.js only
//   assets/index.css
// Chunk plan: dev/build/kitchunks.mjs planChunks() (shared with dev/qa/w3_chunks.mjs, which also checks the built graph).
// Node scripts keep importing everything eagerly: every `@eager-begin ... @eager-end` block (src/franchises/index.js,
// src/franchises/meadow/index.js, src/kits/load.js, src/packs/index.js) is stripped here (dev/build/kitchunks.mjs stripEager). dev/build/manifest.mjs regenerates
// src/franchises/manifest*.gen.js at build / dev start.
import { defineConfig } from 'vite';
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { preloadChunks } from './dev/build/preload.mjs';
import { code as mixerCode } from './src/audio/mixerCode.js';
import { kitNames, kitRe, planChunks, stripEager } from './dev/build/kitchunks.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src') + path.sep;
const norm = (id) => id.split('?')[0].split(path.sep).join('/');

const EAGER_FILES = ['/src/franchises/index.js', '/src/franchises/meadow/index.js', '/src/kits/load.js', '/src/packs/index.js'];
function toyboxChunks() {
  return {
    name: 'toybox-chunks',
    buildStart() {
      if (process.env.TOYBOX_SKIP_MANIFEST) return;
      try { process.stdout.write(execFileSync(process.execPath, [path.join(ROOT, 'dev/build/manifest.mjs')], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })); }
      catch (e) { this.warn('manifest generation failed, using the existing src/franchises/manifest.gen.js: ' + e.message); }
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'assets/sound-mixer.js', source: mixerCode }); },
    transform(code, id) {
      if (!EAGER_FILES.some((f) => norm(id).endsWith(f))) return null;
      const out = stripEager(code);
      if (out == null || !/const EAGER = null;/.test(out)) { this.error(norm(id) + ' lost its @eager-begin / @eager-end markers'); return null; }
      return { code: out, map: null };
    },
  };
}
// kit engines (src/kits/<name>/**), kit UI (src/ui/<kit>/**, CONTRACTS3 17) and kit part bodies (src/packs/<kit>/**) go to kit-<name>.
// App-chunk files must never statically import any lazy chunk: only ctx.kits.<name>, ensureKits(), registry.ensureFor() or a
// dynamic import(). Otherwise app.js imports the lazy chunk at boot and the cycle app <-> chunk throws "Cannot access 'X' before
// initialization" (dev/qa/w3_chunks.mjs guards this, on the source graph and on the built chunks).
const KIT_RE = kitRe(kitNames(ROOT));
let PLAN = null;
function manualChunks(id, meta) {
  const n = norm(id);
  if (n.includes('/node_modules/three/')) return 'three';
  if (n.endsWith('/src/franchises/manifest.meta.gen.js')) return 'meta';
  if (n.endsWith('/src/franchises/manifest.shows.gen.js')) return 'shows';
  const rec = /\/src\/audio\/rec\/(\w+)\.js$/.exec(n); if (rec) return 'sound-' + rec[1];
  if (!PLAN) {
    const graph = new Map(); const ids = [...meta.getModuleIds()].filter((x) => norm(x).includes('/src/'));
    const keep = new Set(ids);
    for (const x of ids) { const inf = meta.getModuleInfo(x); graph.set(x, { imports: inf.importedIds.filter((t) => keep.has(t)), dyn: inf.dynamicallyImportedIds.filter((t) => keep.has(t)) }); }
    PLAN = planChunks(graph, ids.filter((x) => norm(x).endsWith('/src/main.js')), KIT_RE);
  }
  return PLAN.get(id) || 'app'; // everything else (vite helpers) sits in the entry chunk, so no stray auto-named chunks appear
}

export default defineConfig({
  base: './',
  plugins: [toyboxChunks(), preloadChunks()],
  build: {
    chunkSizeWarningLimit: 4000, assetsInlineLimit: 100000, modulePreload: false, cssCodeSplit: false, // one assets/index.css (no per-chunk css files)
    // a model file also holds its gallery views; the game takes only what it uses
    rollupOptions: { input: 'index.html', treeshake: { moduleSideEffects: (id) => !norm(id).includes('/src/successor/models/') }, output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: (a) => (a.name === 'style.css' ? 'assets/index.css' : 'assets/[name][extname]'), manualChunks } },
  },
});
