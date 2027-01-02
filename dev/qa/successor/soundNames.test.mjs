// Every sound the game asks for by name has to exist. sfx.play() answers an unknown name with the menu click ('ui'), so a mistake is easy to miss.
//   node dev/qa/successor/soundNames.test.mjs [--list]
// Reads the code outside the legacy worlds (src/franchises). soundNames.known.json holds the names that were missing before this check: the list only
// gets shorter. Not seen: names that are put together while the game runs, and names kept in tables.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../..'), SRC = path.join(ROOT, 'src');
const { R, SFX_ALIAS } = await import(path.join(SRC, 'audio/sfxLib.js'));
const FILE = path.join(HERE, 'soundNames.known.json'), known = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const has = (n) => Object.hasOwn(R, n) || Object.hasOwn(SFX_ALIAS, n);
const SKIP = new Set(['franchises', 'audio', 'editor', 'front', 'input']); // the editor, the title screen and the menus have short names of their own

/** the names in a call's first argument: 'a', or both of  x ? 'a' : 'b'  (not the words x is compared with). A helper may take ctx or this.ctx first */
export function namesIn(code) {
  const out = [], call = /(?:\b(?:sfx|sfxAt|_sfx|_audio|_sound|sound|snd)(?:\?\.)?|\b(?:sfx|audio)\??\.play(?:\?\.)?)\(\s*/g;
  for (let m; (m = call.exec(code));) {
    let i = call.lastIndex; const skip = /^(?:this\.)?(?:ctx|K)\s*,\s*/.exec(code.slice(i, i + 24)); if (skip) i += skip[0].length;
    let depth = 0, text = '', j = i;
    for (; j < i + 300; j++) { const c = code[j]; if (c === "'") { const e = code.indexOf("'", j + 1); if (e < 0) break; text += code.slice(j, e + 1); j = e; continue; } if ('([{'.includes(c)) depth++; else if (')]}'.includes(c) && --depth < 0) break; else if (c === ',' && !depth) break; text += c; }
    for (const q of text.matchAll(/(^|[?:(|]\s*)'([a-z][a-z0-9_]*)'(?!\s*[=!]==?)/g)) out.push({ name: q[2], at: m.index });
  }
  return out;
}
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (d !== SRC || !SKIP.has(f.name)) walk(p); } else if (f.name.endsWith('.js')) files.push(p); } })(SRC);

let bad = 0; const check = (ok, text) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + text); };
const see = (s) => namesIn(s).map((x) => x.name).join();
check(see("this.sfx(a === 'fall' ? 'thud' : 'stomp', p)") === 'thud,stomp' && see("sfx(this.ctx, 'boom', { pos })") === 'boom' && see("ctx.audio?.play?.('fire', { kind: 'x' })") === 'fire', 'the reader finds names, both sides of a choice, and nothing else');
const missing = {}; let calls = 0;
for (const f of files) { const code = fs.readFileSync(f, 'utf8'); for (const { name, at } of namesIn(code)) { calls++; if (!has(name)) (missing[name] ??= new Set()).add(`${path.relative(ROOT, f)}:${code.slice(0, at).split('\n').length}`); } }
check(calls > 1000, 'it reads the whole game');
if (process.argv.includes('--list')) { console.log(calls, 'calls'); for (const n of Object.keys(missing).sort()) console.log(`  ${n}: ${[...missing[n]].join(', ')}`); }
for (const n of Object.keys(missing).sort()) if (!known.includes(n)) check(false, `there is no sound called '${n}', so the menu click plays: ${[...missing[n]].join(', ')}`);
for (const n of known) check(!!missing[n], missing[n] ? `known to be missing: '${n}'` : `'${n}' is no longer missing: take it off soundNames.known.json`);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
