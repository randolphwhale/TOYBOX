// Vite plugin: <link rel="modulepreload"> tags for what the title needs besides app.js. Without them the browser finds three.js only
// after reading app.js, and the title's chunk only after running it. File names come from the bundle, whatever they are. The bigger
// chunks (meadow, play) are left out on purpose: main.js starts them as soon as it runs, and until then they would slow these down.
const FIRST = ['three', 'front'];
export function preloadChunks() {
  return {
    name: 'toybox-preload', apply: 'build',
    transformIndexHtml(html, ctx) {
      const file = (name) => Object.values(ctx.bundle || {}).find((c) => c.type === 'chunk' && c.name === name)?.fileName;
      return FIRST.map(file).filter(Boolean).map((f) => ({ tag: 'link', injectTo: 'head', attrs: { rel: 'modulepreload', crossorigin: true, href: './' + f } }));
    },
  };
}
