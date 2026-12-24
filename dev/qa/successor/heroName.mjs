// The hero's name is Lad (w, 2026-12-24). It was Pip, and older branches still say so.
//   node dev/qa/successor/heroName.mjs          list every place that still uses the old name for the hero (exit code 1 if any)
//   node dev/qa/successor/heroName.mjs --fix    rename them: text, code names and file names. Run it on a branch that was cut before
//                                               the rename, after merging `successor` into it, then build (that refreshes the manifests)
// The gate runs the first form (heroName.test.mjs). Other characters are called Pip too, and a pip is also a dot on a die or a
// meter: OTHERS lists those, each with who or what it is. Nothing else may use the word.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// whole words and parts of code names: Pip, pip, PIP, makePip, pipX, PIP_BOX, pip_anim. And his car, the Pipmobile. Not pipe, pips, Pippa or pipsqueak.
const NAME = /(?<![a-z])pip(?![a-z])|(?<![A-Z])Pip(?![a-z])|(?<![A-Z])PIP(?![A-Z]|[a-z]{2})|(?<![A-Z])PIP(?=[XY]\b)|(?<![A-Za-z])pip(?=(?:anim|carry|kit|rig|swoosh|wear|view|stand)\b)|(?<![a-z])[Pp]ip(?=mobile)/g;
const NEW = { pip: 'lad', Pip: 'Lad', PIP: 'LAD' };

// not read at all: recorded test output, w's own words as they were said, and files the build writes from sources that are checked
const SKIP = [/^docs\/qa\//, /^docs\/V3_POLISH\.md$/, /\.gen\.js$/, /^dev\/remodel\/old\//, /^package-lock\.json$/, /^dev\/qa\/successor\/heroName\.(test\.)?mjs$/];

// [which files, what may stay (all of it when missing), who or what it is]
const OTHERS = [
  [/./, /\b(Pip (the Kid|the Grazer Calf|the grazer calf|Quaver|Rattlesby|Pepperpot|Junior|Rally|Piston|Tasselby|Bolts?|Blaster)|(Cadet|Scout|Quartermistress|Paddle|Pogo|Pom &|Pom and) Pip)\b/g, 'townsfolk, rivals and the cadet sidearm'],
  [/./, /\b((gear_)?star_pip_(blaster|bolt)|npc_(star|fern)_pip|(carni_npc|crumb)_pip\w*|(carni|cloud)_pip|dr_pip|pip_(talk|stall|guard))\b/g, 'their ids, which saved levels hold'],
  [/./, /style\/pip\b|\bpip-looks[\w.-]*/g, 'the shared folder of the approved style test'],
  [/^src\/core\/heroIds\.js$/, /`pip`|const OLD = 'pip'/g, 'the old id, so that older levels and saves load'],
  [/^src\/franchises\/meadow\/v4\/|^src\/franchises\/_base\/quests\.js$|^dev\/qa\/v2_story\.shots\.mjs$/, null, 'Pip the Kid of the Meadow'],
  [/^src\/franchises\/fern\/npcs\.js$/, null, 'Pip the Grazer Calf'],
  [/^src\/franchises\/star\/(crew|levels|projectiles)\.js$/, null, 'Cadet Pip, and the bolts of the Pip Blaster'],
  [/^src\/franchises\/crumb\/(rides|showcases|town)\.js$/, null, 'Pip Pepperpot'],
  [/^src\/franchises\/(carni\/townsfolk|champ\/town|cloud\/townsfolk|gulch\/(town|showcases2)|realm\/mounts)\.js$/, null, 'Pip Quaver, Pip Tasselby, Quartermistress Pip, Pip Rattlesby and a pony'],
  [/^src\/(systems\/dogfight|kits\/battle\/data\/trainers)\.js$/, /'Pip'/g, 'a pilot call sign and a skier'],
  [/^docs\/design\/franchises_[AB]\.md$/, null, 'townsfolk and enemies of the legacy worlds'],
  [/^src\/franchises\/(_base\/(fun|logic)|carni\/(mechs|mechs2|windup)|fold\/shapes|volt\/(cw|flow))\.js$|^src\/parts\/enemies_\w+\.js$|^src\/ui\/mode\/(css|hud)\.js$/, /(?<![A-Z])\w*pip\w*/g, 'a dot on a die, a card or a meter'],
  [/^src\/systems\/(style|loadout)\.js$|^docs\/(HOOKS3|V3_WAVE5|design\/\w+)\.md$/, /(?:\*\*Flourish\*\*|\b(?:tier|style|shield|Flourish|spends?|spend a|a)|3-|on"|\() ?-?pip\b/g, 'a dot on a meter'],
  [/^dev\/qa\/w3_home\.test\.mjs$/, /\bpip\b/g, 'Pippa'],
  [/^dev\/qa\/p2_tab\.mjs$/, /\(Pip back to start\)|Pip doesn't have the blinking/g, 'w, quoted'],
  [/^(dev\/qa\/p1_camera\.mjs|src\/gfx\/occluderFade\.js)$/, /Pip and the camera(\."|"\.)/g, 'w, quoted'],
];
const read = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return null; } };
export function scan(text, file) {
  const keep = []; for (const [files, what] of OTHERS) if (files.test(file)) { if (!what) return []; for (const m of text.matchAll(what)) keep.push([m.index, m.index + m[0].length]); }
  const out = [];
  for (const m of text.matchAll(NAME)) {
    const i = m.index; if (keep.some(([a, b]) => i >= a && i < b)) continue;
    let a = i, b = i; while (a > 0 && i - a < 80 && /[A-Za-z0-9+/=]/.test(text[a - 1])) a--; while (b < text.length && b - i < 80 && /[A-Za-z0-9+/=]/.test(text[b])) b++;
    if (b - a > 60 && (text.slice(a, b).match(/[A-Z0-9]/g) || []).length > (b - a) / 4) continue; // packed data, not words
    out.push({ i, word: m[0] });
  }
  return out;
}
export function oldNames() {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, maxBuffer: 1e8 }).toString().split('\n').filter((f) => f && fs.existsSync(path.join(ROOT, f)) && !SKIP.some((s) => s.test(f)));
  const out = [];
  for (const f of files) {
    const inName = scan(f, f), text = /\.(jpe?g|png|mp4|gz|woff2?|glb|zip)$/i.test(f) ? null : read(f), hits = text ? scan(text, f) : [];
    if (inName.length || hits.length) out.push({ file: f, text, hits, inName });
  }
  return out;
}
const swap = (text, hits) => { let s = '', at = 0; for (const { i, word } of hits) { s += text.slice(at, i) + NEW[word]; at = i + word.length; } return s + text.slice(at); };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const found = oldNames();
  if (process.argv.includes('--fix')) {
    let n = 0;
    for (const { file, text, hits, inName } of found) {
      n += hits.length; if (hits.length) fs.writeFileSync(path.join(ROOT, file), swap(text, hits));
      if (!inName.length) continue;
      const to = swap(file, inName); if (fs.existsSync(path.join(ROOT, to))) { console.log(`kept ${file}: ${to} is there already. Merge the two by hand`); continue; }
      fs.mkdirSync(path.dirname(path.join(ROOT, to)), { recursive: true }); fs.renameSync(path.join(ROOT, file), path.join(ROOT, to)); console.log(`${file} -> ${to}`);
    }
    console.log(`${n} places in ${found.length} files renamed. Look through the diff: a new character called Pip belongs in OTHERS.`);
  } else {
    for (const { file, text, hits, inName } of found) {
      if (inName.length) console.log(`${file}: the file name`);
      for (const { i } of hits) console.log(`${file}:${text.slice(0, i).split('\n').length}: ${text.slice(Math.max(0, text.lastIndexOf('\n', i) + 1, i - 60), i + 50).split('\n')[0].trim()}`);
    }
    if (found.length) process.exitCode = 1; else console.log('The hero is Lad everywhere.');
  }
}
