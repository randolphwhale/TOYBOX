// Stream 0D. Originality lint (PLAN3 6, WAVE7 rules): no real IP, brands or look-alike names. Scans
//   - every part def (id, label, description, tags) from the registry, and every showcase level name / signpost text
//   - every source string in src/** (*.js, *.css, *.html) and index.html (file:line)
// against a blocklist of real game / toy / media names. STRONG names fail; WEAK names (ordinary English words that are also
// characters / generic words, e.g. "Link", "halo", "banjo") are only reported when a related cue word is in the same string.
// Extend the lists below as docs/design/originality.md grows (it is the source of truth once written).
// Usage: node dev/qa/originality.lint.mjs [--json] [--all]
import fs from 'fs';
import path from 'path';
import { engine, showcases, finish, flag, log, table, ROOT } from './lib.mjs';

const STRONG = [
  'nintendo', 'mario', 'luigi', 'wario', 'waluigi', 'bowser', 'yoshi', 'goomba', 'koopa', 'kirby', 'zelda', 'hyrule', 'triforce', 'ganon', 'ganondorf', 'metroid', 'samus',
  'pikmin', 'donkey kong', 'diddy kong', 'star fox', 'smash bros', 'splatoon', 'animal crossing', 'pokemon', 'pokémon', 'pikachu', 'charizard', 'bulbasaur', 'squirtle', 'jigglypuff', 'eevee', 'pokeball', 'poké ball',
  'chain chomp', 'bob-omb', 'thwomp', 'piranha plant', 'rupee', 'sega', 'sonic the hedgehog', 'dr. eggman', 'robotnik', 'chaos emerald', 'sony', 'playstation', 'xbox', 'microsoft', 'steam deck',
  'crash bandicoot', 'spyro', 'rayman', 'kazooie', 'ratchet & clank', 'ratchet and clank', 'jak and daxter', 'sly cooper', 'sackboy', 'astro bot', 'knuckles the echidna',
  'minecraft', 'fortnite', 'roblox', 'among us', 'fall guys', 'rocket league', 'cuphead', 'hollow knight', 'undertale', 'stardew', 'terraria', 'tetris', 'pac-man', 'pacman',
  'mega man', 'megaman', 'street fighter', 'final fantasy', 'chocobo', 'moogle', 'kingdom hearts', 'master chief', 'overwatch', 'warcraft', 'hearthstone', 'yu-gi-oh', 'yugioh', 'digimon', 'tamagotchi',
  'magic: the gathering', 'mario kart', 'kart rider', 'disney', 'mickey', 'pixar', 'marvel', 'batman', 'spider-man', 'spiderman', 'shrek', 'lego', 'playmobil', 'barbie', 'hot wheels', 'transformers', 'hasbro', 'mattel',
  'hello kitty', 'sanrio', 'teletubbies', 'peppa pig', 'paw patrol', 'super mario', 'game boy', 'gameboy', 'wii', 'switch oled', 'amiibo',
];
const WEAK = [['link', /\b(sword|hyrule|elf|hero of time|ocarina)\b/i], ['toad', /\b(mushroom kingdom|princess)\b/i], ['peach', /\b(princess peach|castle)\b/i], ['tails', /\b(sonic|fox)\b/i], ['shadow', /\b(hedgehog)\b/i], ['boo', /\b(mansion|king boo)\b/i], ['navi', /\b(fairy|hey listen)\b/i], ['kong', /\b(donkey|barrel|banana)\b/i], ['ocarina', /\bof time\b/i], ['mushroom kingdom', /./], ['halo', /\b(master chief|spartan|covenant)\b/i], ['creeper', /\b(minecraft|hiss|explod\w*)\b/i], ['banjo', /\b(kazooie|bear)\b/i], ['nerf', /\b(blaster|dart)\b/i], ['celeste', /\b(mountain|strawberr\w*|madeline)\b/i]];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RX = STRONG.map((n) => [n, new RegExp('(^|[^a-z0-9])' + esc(n) + '([^a-z0-9]|$)', 'i')]);
const WRX = WEAK.map(([n, cue]) => [n, new RegExp('\\b' + esc(n) + '\\b', 'i'), cue]);

const hits = [];
function scan(text, where, isCode = false) {
  for (const [n, rx] of RX) {
    if (!rx.test(text)) continue;
    hits.push({ name: n, where, text: text.trim().slice(0, 110), strong: true });
  }
  for (const [n, rx, cue] of WRX) if (rx.test(text) && cue.test(text)) hits.push({ name: n, where, text: text.trim().slice(0, 110), strong: false });
}
// 1. registry + showcases
const { registry } = await engine();
for (const d of registry.allDefs()) scan([d.id.replace(/_/g, ' '), d.label, d.description, ...(d.tags || [])].filter(Boolean).join(' | '), 'def ' + d.id);
for (const sc of await showcases('')) { scan(sc.level?.name || '', 'level ' + sc.key); for (const p of sc.level?.parts || []) for (const v of Object.values(p.props || {})) if (typeof v === 'string' && v.length > 3) scan(v, `level ${sc.key} part ${p.type}`); }
// 2. source strings
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|css|html)$/.test(f.name)) files.push(p); } };
walk(path.join(ROOT, 'src')); files.push(path.join(ROOT, 'index.html'));
const STR = /(['"`])((?:\\.|(?!\1).)*?)\1/g;
for (const f of files) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((ln, i) => {
    if (ln.length > 4000) return; // minified / data blobs
    const strs = []; let m; STR.lastIndex = 0; while ((m = STR.exec(ln))) strs.push(m[2]);
    const cm = ln.indexOf('//'); if (cm >= 0) strs.push(ln.slice(cm + 2)); // comments too (they leak into docs)
    if (strs.length) scan(strs.join(' | '), `${path.relative(ROOT, f)}:${i + 1}`, true);
  });
}
const strong = hits.filter((h) => h.strong), weak = hits.filter((h) => !h.strong);
const byName = {}; for (const h of strong) byName[h.name] = (byName[h.name] || 0) + 1;
log(`scanned ${registry.allDefs().length} defs, ${files.length} source files; strong hits ${strong.length}, weak (review) ${weak.length}`);
if (Object.keys(byName).length) log('by name: ' + Object.entries(byName).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
log(table([...strong, ...weak].slice(0, flag('all') ? 1e9 : 30).map((h) => ({ name: h.name + (h.strong ? '' : ' (weak)'), where: h.where, text: h.text }))));
finish({
  name: 'originality.lint', status: strong.length ? 'FAIL' : weak.length ? 'WARN' : 'PASS',
  summary: `${strong.length} blocklisted real-IP names, ${weak.length} weak hits to review (${STRONG.length} strong + ${WEAK.length} weak names)`,
  metrics: { strong: strong.length, weak: weak.length, byName },
  offenders: [...strong, ...weak].map((h) => `${h.name}${h.strong ? '' : ' (weak)'} @ ${h.where}: ${h.text}`),
});
