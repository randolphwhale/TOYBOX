// Every screen of the game is drawn in one finish (src/ui/handheld/finish.js): the same soft edge, light, shadow, cloth and paper, on the picture's own pixels.
// A play screen therefore never gives itself a shadow, a rounded box, a gradient or a typeface of its own. It says what stands behind each
// element (--hh in units, drawn by ui/handheld/mirror.js) or draws with a Pane. This reads the source and says where that is not so.
//   node dev/qa/successor/finish.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), SRC = path.join(ROOT, 'src');
// Maker's tools keep the editor's look. A new entry needs a reason here.
const MAKER = [/^editor\//, /^ui\/library\//, /^school\//, /^ui\/(quest|rpg|puzzle)\/editor\.js$/, /^ui\/hud\/(rulesDebug|playtest)\.js$/, /^audio\/mixerUi\.js$/, /^gfx\/playDiagnostics\.js$/];
const PART = {
  'ui/mode/css.js': 'the Level Settings card and layout panel below the play part',
  'input/glyphs.js': 'key pictures in the editor and on signs; mirror.js draws them itself in play',
  'ui/hud/menunav.js': 'the ring round the chosen thing in the editor; mirror.js draws the one in play',
  'ui/handheld/mirror.js': 'the finish itself', 'ui/handheld/small.js': 'the finish itself',
  'ui/ui.css': 'the editor; play rules only place things',
};
const OWN = /box-shadow:(?!\s*(none|inset 0 0 \d))|text-shadow:(?!\s*none)|backdrop-filter|border-radius:(?!\s*(0\b|50%))|(?<!mask(-image)?:\s*)linear-gradient\((?!90deg, transparent|180deg, transparent)|\bfont:\s*[\d.]+ [^;]*(Arial|Impact|system-ui)/;
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|css)$/.test(f.name)) files.push(p); } })(SRC);
const offenders = []; let screens = 0; const FINISHED = /handheld\//;
const names = (() => { const s = fs.readFileSync(path.join(SRC, 'ui/handheld/mirror.js'), 'utf8'), body = s.slice(s.indexOf('export const SURFACES'), s.indexOf('const LETTER')); return new Set([...body.matchAll(/^\s{2}(\w+): /gm), ...body.matchAll(/ (\w+): \((?:g|\))/g)].map((m) => m[1])); })();
for (const p of files) {
  const f = path.relative(SRC, p).replace(/\\/g, '/'); if (MAKER.some((r) => r.test(f)) || PART[f]) continue; const text = fs.readFileSync(p, 'utf8');
  const makes = /\.css$/.test(f) || /createElement\(['"]style['"]\)|\.cssText|small\(|mirror\(|units\(/.test(text); if (!makes) continue; screens++;
  text.split('\n').forEach((line, i) => { if (/^\s*(\/\/|\*)/.test(line)) return; const m = OWN.exec(line); if (m && !/drawImage|getContext|ctx2d/.test(line)) offenders.push(`${f}:${i + 1} gives itself a look (${m[0].slice(0, 40)}): use --hh or ui/handheld/small.js`); });
  for (const m of text.matchAll(/--hh:\s*([^;}"'`]+)/g)) for (const one of m[1].split('|')) { const n = one.trim().split(/\s+/)[0]; if (n && !/^\$/.test(n) && !names.has(n) && n !== 'none') offenders.push(`${f}: --hh asks for "${n}", which mirror.js cannot draw`); }
  if (/createElement\(['"]style['"]\)/.test(text) && !FINISHED.test(text) && /position:\s*(fixed|absolute)/.test(text)) offenders.push(`${f} puts a screen up without the shared finish (src/ui/handheld/)`);
}
if (names.size < 30) offenders.push('could not read the surfaces of mirror.js');
if (offenders.length) { console.log(offenders.map((o) => '- ' + o).join('\n')); console.log(`FAIL: ${offenders.length} places outside the shared finish`); process.exit(1); }
console.log(`PASS: ${screens} files that put something on the screen, all in the shared finish (${names.size} surfaces)`);
