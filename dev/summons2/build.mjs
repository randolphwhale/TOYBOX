// Builds the prototype into one HTML file that needs no server: node dev/summons2/build.mjs [out.html]
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const here = (f) => fileURLToPath(new URL(f, import.meta.url)), out = process.argv[2] || here('./sum-mons.html');
const r = await build({ entryPoints: [here('./main.js')], bundle: true, write: false, format: 'iife', target: 'es2021', minifyWhitespace: true, minifySyntax: true, legalComments: 'none' });
writeFileSync(out, readFileSync(here('./page.html'), 'utf8').replace('<!--APP-->', () => `<script>${r.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`)); console.log(out, (r.outputFiles[0].text.length / 1024).toFixed(0) + ' KB');
