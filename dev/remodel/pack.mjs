// node dev/remodel/pack.mjs <section>   One gallery holds at most 512 files, so a section is published packed: its thumbnails go inside its section
// file and its old models into a few shared files. Writes dev/remodel/packed/, and packed/<section>.publish.json with the `files` and `remove`
// lists for publish_files (mode patch). Run it again after any change to the section, its modules, thumbs or old models.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = HERE + '/packed', name = process.argv[2], LIMIT = 1.2e6;
if (!name) { console.log('usage: node dev/remodel/pack.mjs <section>'); process.exit(1); }
const s = JSON.parse(fs.readFileSync(`${HERE}/sections/${name}.json`)), dir = path.resolve(HERE, '../../src/successor/models', s.dir || 'pieces'), ids = s.batches.flatMap((b) => b.pieces.map((p) => p.id || p));
fs.mkdirSync(OUT, { recursive: true }); for (const f of fs.readdirSync(OUT)) if (f === name + '.json' || f.startsWith(name + '-old-') || f === name + '.publish.json') fs.unlinkSync(`${OUT}/${f}`);
const have = new Set(fs.readdirSync(HERE + '/old').map((f) => f.replace(/\.json$/, ''))), others = new Set(fs.readdirSync(HERE + '/sections').filter((f) => f.endsWith('.json') && f !== name + '.json' && !f.startsWith('r3-')).flatMap((f) => JSON.parse(fs.readFileSync(`${HERE}/sections/${f}`)).batches.flatMap((b) => b.pieces.map((p) => p.id || p)))), files = [], remove = [], olds = [], packs = [];
const MODELS = path.resolve(HERE, '../../src/successor/models'), seen = new Set(['kit.js', 'pip.js', 'folk.js']); // shared files go up only when they change, by hand
const SHARED = /^(kit|pip|folk|people|worldkit)\.js$|^wardrobe\//; // already in the gallery; only the thread that keeps the gallery sends these
const follow = (mod) => { for (const [, q] of fs.readFileSync(mod, 'utf8').matchAll(/from '(\.[\w./-]+\.js)'/g)) { const f = path.resolve(path.dirname(mod), q), as = path.relative(MODELS, f); if (as.startsWith('..') || seen.has(as)) continue; seen.add(as); if (s.dir === 'r3' && !as.startsWith('r3/')) { if (!SHARED.test(as)) console.log('SHARED FILE, not sent:', as, '(needs to be in the gallery already)'); continue; } if (path.dirname(as) !== (s.dir || 'pieces') || !ids.includes(path.basename(f, '.js'))) files.push({ as: 'models/' + as, path: f }); follow(f); } };
s.pics = {}; s.packs = {};
const legacy = new Set(s.batches.flatMap((b) => b.pieces.filter((p) => p.legacy).map((p) => p.id)));
for (const id of ids) {
  if (legacy.has(id)) { olds.push(id); const f = `${HERE}/thumbs/${id}.jpg`; if (fs.existsSync(f)) s.pics[id] = 'data:image/jpeg;base64,' + fs.readFileSync(f, 'base64'); continue; } // an old model on its own
  const mod = `${dir}/${id}.js`, pic = `${HERE}/thumbs/${id}.jpg`; if (!fs.existsSync(mod)) { console.log('no module:', id); continue; }
  files.push({ as: `models/${s.dir || 'pieces'}/${id}.js`, path: mod });
  if (fs.existsSync(pic)) { s.pics[id] = 'data:image/jpeg;base64,' + fs.readFileSync(pic, 'base64'); remove.push(`thumbs/${id}.jpg`); } else console.log('no thumbnail:', id);
  follow(mod); // helpers it imports, wherever they are
  for (const q of [id, ...[...fs.readFileSync(mod, 'utf8').matchAll(/\bold:\s*['"`]([\w-]+)['"`]/g)].map((m) => m[1])]) if (have.has(q) && !others.has(q) && !olds.includes(q)) olds.push(q); // its own old model and any other it names
}
let cur = null, size = 0;
for (const o of olds) { const t = fs.readFileSync(`${HERE}/old/${o}.json`, 'utf8').trim(); if (!cur || size + t.length > LIMIT) { packs.push(cur = []); size = 0; } cur.push(`${JSON.stringify(o)}:${t}`); size += t.length; s.packs[o] = `${name}-old-${packs.length}`; remove.push(`old/${o}.json`); }
packs.forEach((p, i) => { const f = `${name}-old-${i + 1}.json`; fs.writeFileSync(`${OUT}/${f}`, `{${p.join(',\n')}}\n`); files.push({ as: `old/${f}`, path: `${OUT}/${f}` }); });
fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(s) + '\n'); files.push({ as: `sections/${name}.json`, path: `${OUT}/${name}.json` });
fs.writeFileSync(`${OUT}/${name}.publish.json`, JSON.stringify({ files, remove }));
console.log(`${ids.length} pieces, ${olds.length} old models in ${packs.length} packs, ${files.length} files to publish (was ${ids.length * 2 + olds.length + 1}); lists in ${OUT}/${name}.publish.json`);
