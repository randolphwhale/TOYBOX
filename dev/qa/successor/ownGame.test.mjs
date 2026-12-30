// What a player earns, finds, unlocks or chooses in a game belongs to that game and is kept in its save (w, 30 December 2026: "this is
// the case for absolutely everything"). A file under systems, kits, play or parts that keeps something in the browser itself must not be
// a new one. KNOWN lists those that did so before the rule: take each out as it moves into the save.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../src');
const SAVED = ['systems/scorecards.js', 'kits/cards/collection.js', 'kits/kart/race/ghost.js', 'kits/challenge/course.js', 'kits/mode/runtime.js', 'play/camera/options.js']; // the save inside a game and the browser only outside one, or the player's own settings
const KNOWN = ['systems/stickers.js', 'systems/stable.js', 'systems/heroes.js', 'systems/garage.js', 'systems/hatchery.js', 'systems/athletics.js', 'systems/dogfight.js', 'systems/fusion.js', 'franchises/champ/items.js'];
const files = []; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(path.join(d, f.name)) : f.name.endsWith('.js') && files.push(path.join(d, f.name)); };
for (const d of ['systems', 'kits', 'play', 'parts', 'franchises', 'minigames']) if (fs.existsSync(path.join(src, d))) walk(path.join(src, d));
const keeps = files.filter((f) => /localStorage\??\.setItem/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(src, f).split(path.sep).join('/'));
const fresh = keeps.filter((f) => !SAVED.includes(f) && !KNOWN.includes(f)), done = KNOWN.filter((f) => !keeps.includes(f));
if (fresh.length) console.log('FAIL keeps something for all games at once; use ctx.save:', fresh.join(', ')); if (done.length) console.log('FAIL no longer needs its place in KNOWN:', done.join(', '));
console.log(`${keeps.length} files keep something in the browser, ${KNOWN.length} known to share it between games`); process.exit(fresh.length || done.length ? 1 : 0);
