// Pictures from dev/wardrobe (window.sheet, window.pair, window.motion). Run it from the root of the repository, after npm ci:
//   node dev/wardrobe/shots.mjs out.jpg motion '{"who":"lad","wears":[{"top":["robe"]},{"top":null,"bottom":["skirt"]}],"turn":[60,90]}'
//   node ... out.jpg pair '{"wears":["farmer",{"top":["robe"]}],"cols":2}'      node ... out.jpg sheet '{"kind":"dressed","who":"lass"}'
import { createRequire } from 'module'; import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';
const ROOT = process.cwd(), [out, fn, opts = '{}'] = process.argv.slice(2);
const { createServer } = await import(pathToFileURL(path.join(ROOT, 'node_modules/vite/dist/node/index.js'))), pw = createRequire(path.join(ROOT, 'package.json'))('playwright');
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen();
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/dev/wardrobe/index.html`, { timeout: 90000 }); await p.waitForFunction(() => window.motion, null, { timeout: 90000 });
const r = await p.evaluate(([f, o]) => window[f](o), [fn, JSON.parse(opts)]); fs.writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); console.log('wrote', out, r.bad?.join() || '');
await b.close(); await server.close(); process.exit(0);
