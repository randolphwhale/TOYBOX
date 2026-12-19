// fx_share. Round trips and fuzzing for level / game sharing (src/core/share). Headless (node), no browser needed.
//   1. every showcase level: code (native deflate), code (pure-JS deflate), readable file, compact file, raw JSON, link, chat text,
//      parts in shuffled order: re-import == original after normalisation (canonLevel), no warnings
//   2. every starter game + a "kitchen sink" game built from every showcase with story, dialogues, cutscenes, quests, loot, songs,
//      kits, unlocks, credits and a cover: export -> import == original (canonGame)
//   3. cross-compat: native-packed codes unpack with the JS inflater and vice versa; legacy TB1 / TB0 level and TG1 game codes
//   4. fuzz: truncations, flipped letters, garbage, newer versions, zip bombs, hostile JSON (deep nesting, __proto__, markup,
//      javascript: urls, control characters): every input either imports cleanly or throws a ShareError with a known code
// Usage: node dev/qa/fx_share.mjs [--json] [filter] [--fuzz=N]
import { showcases, engine, finish, flag, opt, log, silence } from './lib.mjs';
import zlib from 'zlib';

await engine();
const S = await import('../../src/core/share/index.js');
const C = await import('../../src/core/share/codec.js');
const D = await import('../../src/core/share/deflate.js');
const { sanitize } = await import('../../src/core/share/sanitize.js');
const { GAME_STARTERS, makeCourse } = await import('../../src/editor/game/templates.js');
const GP = await import('../../src/game/GameProject.js');
const { encodeShareCode, minifyLevel, LevelStore } = await import('../../src/core/LevelStore.js');
const notes = [];

const fails = []; const fail = (what, why) => { fails.push(`${what}: ${why}`); };
const KNOWN = new Set(['empty', 'notToybox', 'corrupt', 'truncated', 'checksum', 'newer', 'tooBig', 'missingPart', 'unsupported', 'noLevels', 'wrongKind']);
const t0 = Date.now();
let rng = 12345; const rnd = () => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng / 0x7fffffff; };
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `@${i}: ${a.slice(Math.max(0, i - 60), i + 60)}  !=  ${b.slice(Math.max(0, i - 60), i + 60)}`; };

// ---------------------------------------------------------------- 1. showcase levels
const list = await showcases();
const stats = { levels: 0, json: 0, code: 0, codeJs: 0, file: 0, compact: 0, maxCode: 0 };
for (const sc of list) {
  const want = S.canonLevel(sc.level); const name = 'level ' + sc.key;
  const check = async (label, input, o) => {
    let it; try { it = await S.readShare(input, o); } catch (e) { fail(`${name} [${label}]`, `threw ${e.code || ''} ${e.message}`); return null; }
    if (it.kind !== 'level') { fail(`${name} [${label}]`, 'kind ' + it.kind); return null; }
    const got = S.canonLevel(it.level); if (got !== want) fail(`${name} [${label}]`, 'not equal ' + firstDiff(want, got));
    if (it.warnings.length && !(o?.rawSource && srcErrors.length)) fail(`${name} [${label}]`, 'warnings: ' + it.warnings.join('; '));
    return it;
  };
  const srcErrors = LevelStore.validate(structuredClone(sc.level)).errors; if (srcErrors.length) notes.push(`showcase ${sc.key} itself has: ${[...new Set(srcErrors)].join('; ')}`);
  const { code, env } = await S.exportLevel(sc.level, { author: 'QA' });
  const it = await check('code', code);
  if (it && it.meta.author !== 'QA') fail(name, 'author lost');
  const js = await S.exportLevel(sc.level, { native: false });
  await check('code js-deflate', js.code);
  await check('native code, js inflate', code, { native: false });
  await check('js code, native inflate', js.code);
  const f1 = await S.exportFile(env, { compact: false }); await check('readable file', new TextEncoder().encode(f1.text));
  const f2 = await S.exportFile(env, { compact: true }); await check('compact file', new TextEncoder().encode(f2.text));
  await check('gzip file', zlib.gzipSync(Buffer.from(f1.text)));
  await check('raw JSON', JSON.stringify(sc.level), { rawSource: true });
  await check('link', 'https://example.test/toybox/#lvl=' + encodeURIComponent(code));
  await check('chat text', `look what I made!!\n\n${code.replace(/(.{70})/g, '$1\n')}\n\nhave fun :)`);
  const parts = C.splitParts(code, 500); for (let i = parts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [parts[i], parts[j]] = [parts[j], parts[i]]; }
  await check('parts shuffled', parts.join('\n\n'));
  stats.levels++; stats.json += JSON.stringify(sc.level).length; stats.code += code.length; stats.codeJs += js.code.length; stats.file += f1.text.length; stats.compact += f2.text.length; stats.maxCode = Math.max(stats.maxCode, code.length);
}

// ---------------------------------------------------------------- 2. games
const gameRows = [];
async function gameTrip(label, g) {
  const want = S.canonGame(g); const t = Date.now();
  const { code, env } = await S.exportGame(g, { author: 'QA' });
  const tries = [['code', code], ['js deflate', (await S.exportGame(g, { native: false })).code], ['readable file', new TextEncoder().encode((await S.exportFile(env, { compact: false })).text)], ['compact file', new TextEncoder().encode((await S.exportFile(env, { compact: true })).text)], ['raw GameProject JSON', JSON.stringify(g)], ['parts', C.splitParts(code, 3000).reverse().join('\n')]];
  for (const [how, input] of tries) {
    let it; try { it = await S.readShare(input); } catch (e) { fail(`game ${label} [${how}]`, `threw ${e.code} ${e.message}`); continue; }
    if (it.kind !== 'game') { fail(`game ${label} [${how}]`, 'kind ' + it.kind); continue; }
    const got = S.canonGame(it.game); if (got !== want) fail(`game ${label} [${how}]`, 'not equal ' + firstDiff(want, got));
    if (it.warnings.length) fail(`game ${label} [${how}]`, 'warnings: ' + it.warnings.slice(0, 3).join('; '));
  }
  // the GameProject API wraps the same codes
  try { const g2 = await GP.importGameCode(await GP.exportGameCode(g)); if (S.canonGame(g2) !== want) fail(`game ${label}`, 'exportGameCode/importGameCode not equal'); } catch (e) { fail(`game ${label}`, 'GameProject api threw ' + e.message); }
  const d = S.describe(await S.readShare(code));
  gameRows.push({ game: label, levels: Object.keys(g.levels).length, json: JSON.stringify(g).length, code: code.length, ms: Date.now() - t, has: d.lines.join(', ') });
}
for (const st of GAME_STARTERS) await gameTrip(st.id, st.build({ title: st.label, author: 'QA' }));
// kitchen sink: every showcase level in one game, every kind of game data filled in
if (list.length >= 4) {
  const levels = {}; list.forEach((sc, i) => { levels['s' + i] = sc.level; });
  const ids = Object.keys(levels);
  const worlds = []; for (let i = 0; i < ids.length; i += 12) worlds.push({ id: 'w' + (worlds.length + 1), name: 'World ' + (worlds.length + 1) + ' “quoted” & \'tricky\' 2 < 3 > 1 🎈', hub: ids[i], levels: ids.slice(i + 1, i + 12), select: ['hub', 'map', 'list', 'order'][worlds.length % 4], map: { nodes: { [ids[i + 1]]: [0.2, 0.7] }, style: 'island', bg: 'sea' } });
  const dlg = { intro: { start: 'a', nodes: { a: { who: 'Pip', text: 'Hello! Ünïcødé ✓ 漢字 🎈', choices: [{ text: 'Hi', to: 'b' }] }, b: { text: 'Bye', end: true } } } };
  const cut = { opening: { shots: [{ cam: [1, 2, 3], look: [0, 0, 0], t: 2, text: 'Long ago…' }] } };
  const g = GP.makeGame({ title: 'Kitchen Sink', author: 'QA team', levels, worlds,
    unlocks: [{ target: 'w2', needs: { stars: 3 } }, { target: ids[5], needs: { flag: ['met_pip', 'found_key'], cleared: [ids[2], ids[3]] } }],
    systems: { rpg: { startLevel: 2, quests: { q1: { title: 'Find the key', steps: [{ kind: 'collect', item: 'key', n: 1 }] } }, loot: { chest: [{ item: 'coin', w: 3 }, { item: 'gem', w: 1 }] } }, battle: { rules: 'classic', teamSize: 3 }, cards: { clearPack: false, deck: ['a', 'b'] }, kart: true, home: { garden: true }, challenge: { medals: [30, 45, 60] } },
    story: { dialogues: dlg, cutscenes: cut, intro: [{ text: 'Once upon a time', who: 'Narrator' }, 'Page two'], outro: ['The end'], quests: { main: { title: 'Save the day' } } },
    credits: { sections: [{ title: 'Made by', names: ['QA', 'Friends'] }], after: ids[ids.length - 1] },
    options: { lives: 5, onFinish: 'roam', savesWhen: 'always' }, collectibles: [{ id: 'gem', label: 'Gems', icon: '◆', color: 0x44ffaa, perLevel: true }], saveSlots: 2,
    titleScreen: { bg: ids[0], logo: 'Kitchen Sink', sub: 'Everything at once', style: 'neon', color: 0xff00aa, color2: 0x00ffaa, music: 'song_a', particles: 'bubbles', pressStart: false, prompt: 'Go!' },
    cover: 'data:image/png;base64,' + Buffer.from('fake-png-bytes-for-the-test').toString('base64') });
  // a level with custom songs, rules, vars, quests, loot tables and cards settings in ext
  const l0 = GP.getLevel(g, ids[1]); l0.ext = { ...(l0.ext || {}), songs: { s1: { name: 'Theme', bpm: 120, scale: 'major', tracks: [{ voice: 'lead', steps: [0, null, 2, { n: 4, len: 2 }] }] } }, rpg: { quests: { q: { title: 'Q' } }, loot: { t: [{ item: 'coin', w: 1 }] } }, cards: { clearPack: false }, rules: [{ when: { ev: 'start' }, do: [{ act: 'toast', text: 'hi' }] }], vars: { score: 0 } };
  GP.putLevel(g, ids[1], l0);
  await gameTrip('kitchen-sink', g);
}

// ---------------------------------------------------------------- 3. legacy codes + API edges
{
  const lvl = list[0].level;
  for (const native of [true, false]) {
    const old = await encodeShareCode(lvl);
    try { const it = await S.readShare(old, { native }); if (S.canonLevel(it.level) !== S.canonLevel(lvl)) fail('legacy TB1', 'not equal'); if (!it.legacy) fail('legacy TB1', 'not flagged legacy'); } catch (e) { fail('legacy TB1 native=' + native, e.message); }
  }
  const tb0 = 'TB0.' + Buffer.from(JSON.stringify(minifyLevel(lvl))).toString('base64url');
  try { const it = await S.readShare(tb0); if (S.canonLevel(it.level) !== S.canonLevel(lvl)) fail('legacy TB0', 'not equal'); } catch (e) { fail('legacy TB0', e.message); }
  const g = GAME_STARTERS[1].build({ title: 'Old' });
  const tg1 = 'TG1.' + zlib.deflateRawSync(Buffer.from(JSON.stringify(g))).toString('base64url');
  try { const it = await S.readShare(tg1); if (S.canonGame(it.game) !== S.canonGame(g)) fail('legacy TG1', 'not equal'); } catch (e) { fail('legacy TG1', e.message); }
  // a level code given to importGameCode says so
  try { await GP.importGameCode((await S.exportLevel(lvl)).code); fail('importGameCode(level)', 'did not throw'); } catch (e) { if (e.code !== 'wrongKind') fail('importGameCode(level)', 'code ' + e.code); }
  // add a level into a game / duplicate a game
  const g2 = GP.makeGame({ title: 'Add', levels: { a: makeCourse({ name: 'A' }) } }); const id = GP.addLevelToGame(g2, list[1].level);
  if (!g2.levels[id] || !g2.worlds.at(-1).levels.includes(id)) fail('addLevelToGame', 'level not placed');
  const dup = GP.duplicateGame(g2, { title: 'Copy' }); if (dup.id === g2.id || dup.title !== 'Copy' || Object.keys(dup.levels).length !== Object.keys(g2.levels).length) fail('duplicateGame', 'bad copy');
  // a very long level (well past the old 200 kB limit) still round-trips
  const big = makeCourse({ name: 'Huge', steps: 10 }); const base = big.parts.slice();
  for (let k = 0; big.parts.length < 60000; k++) for (const p of base) big.parts.push({ ...p, id: 'b' + big.parts.length, pos: [p.pos[0] + (k % 40) * 37, p.pos[1] + Math.floor(k / 40) * 9, p.pos[2]], props: { ...p.props, $tags: ['n' + k] } });
  const tb = Date.now(); const { code } = await S.exportLevel(big); const it = await S.readShare(code); const ms = Date.now() - tb;
  if (S.canonLevel(it.level) !== S.canonLevel(big)) fail('huge level', 'not equal');
  stats.huge = { parts: big.parts.length, code: code.length, ms };
}

// ---------------------------------------------------------------- 4. fuzz
const N = +opt('fuzz', 400);
const fuzzCounts = {}; let fuzzOk = 0;
async function expectSafe(label, input, o) {
  try { const it = await S.readShare(input, o); fuzzOk++; const txt = JSON.stringify(it.level || it.game); if (/<script|javascript:|__proto__/i.test(txt)) fail('fuzz ' + label, 'unsafe content got through'); return it; }
  catch (e) { if (!(e instanceof C.ShareError) || !KNOWN.has(e.code)) { fail('fuzz ' + label, `unexpected ${e?.constructor?.name} ${e?.code} ${String(e?.message).slice(0, 120)}`); return null; } fuzzCounts[e.code] = (fuzzCounts[e.code] || 0) + 1; return e; }
}
const sample = (await S.exportLevel(list[2].level)).code; const gsample = (await S.exportGame(GAME_STARTERS[1].build({}))).code;
const expectCode = async (label, input, want) => { const r = await expectSafe(label, input); if (want && !(r instanceof Error && r.code === want)) fail('fuzz ' + label, `wanted ${want}, got ${r instanceof Error ? r.code : 'success'}`); };
// targeted
await expectCode('empty', '   ', 'empty');
await expectCode('garbage', 'hello there friend', 'notToybox');
await expectCode('newer', sample.replace(/^TB2\./, 'TB9.'), 'newer');
await expectCode('newer file', JSON.stringify({ format: 'toybox-share', tb: 7, kind: 'level', data: {} }), 'newer');
await expectCode('truncated half', sample.slice(0, Math.floor(sample.length / 2)), 'truncated');
await expectCode('truncated 1 char', sample.slice(0, -1), 'truncated');
await expectCode('flip one letter', sample.slice(0, 60) + (sample[60] === 'A' ? 'B' : 'A') + sample.slice(61), null);
await expectCode('bad char', sample.slice(0, 40) + '*' + sample.slice(41), null);
await expectCode('json cut', JSON.stringify(list[0].level).slice(0, 500), 'truncated');
await expectCode('missing part', C.splitParts(gsample, 800).slice(1).join('\n'), 'missingPart');
await expectCode('header junk', 'TB2.Lq.10.abc.AAAA', 'unsupported');
await expectCode('kind junk', 'TB2.Xz.4.0.AAAA', 'unsupported');
await expectCode('game no levels', JSON.stringify({ format: 'toybox-game', title: 'x', levels: {} }), 'noLevels');
await expectCode('json not toybox', '{"hello": 1}', 'notToybox');
// zip bomb: 40 MB of zeros packs to ~40 KB; with a 4 MB cap both inflaters must refuse
{
  const zeros = new Uint8Array(40 * 1024 * 1024); const z = zlib.deflateRawSync(zeros, { level: 9 }); const body = C.b64uEncode(z);
  const bomb = `TB2.Lz.${body.length.toString(36)}.${C.crc32(zeros).toString(36)}.${body}`;
  for (const native of [true, false]) { const r = await expectSafe('zip bomb native=' + native, bomb, { native, maxOut: 4 * 1024 * 1024 }); if (!(r instanceof Error && r.code === 'tooBig')) fail('zip bomb native=' + native, 'not refused as tooBig: ' + (r?.code || 'ok')); }
}
// hostile JSON
{
  const lvl = structuredClone(list[3].level);
  lvl.name = '<img src=x onerror=alert(1)>Evil<script>alert(2)</script>\u202Egnp.exe';
  lvl.parts[0].props = { ...lvl.parts[0].props, text: 'javascript:alert(1)', __proto__x: 1, $tags: ['<b>ok</b>'] };
  const pj = JSON.stringify(lvl).replace('"__proto__x":1', '"__proto__":{"polluted":true},"constructor":{"prototype":{"bad":1}}');
  const it = await expectSafe('hostile level', pj);
  if (it && !(it instanceof Error)) {
    if (/<img|<script|\u202E/.test(it.level.name)) fail('hostile level', 'markup survived in name: ' + it.level.name);
    if (it.level.parts[0].props.text) fail('hostile level', 'javascript: url survived');
    if (({}).polluted || ({}).bad) fail('hostile level', 'prototype polluted');
    if (!it.warnings.some((w) => /cleaned|dropped/.test(w))) fail('hostile level', 'no warning about cleaning');
  }
  let deep = '{"parts":[],"x":'; for (let i = 0; i < 5000; i++) deep += '['; deep += '1'; for (let i = 0; i < 5000; i++) deep += ']'; deep += '}';
  await expectSafe('deep nesting', deep);
  const s = sanitize({ a: 'x'.repeat(300000), b: 'data:text/html;base64,PHNjcmlwdD4=', c: 'data:image/png;base64,AAAA' });
  if (s.value.a.length > 100000 || s.value.b !== '' || s.value.c !== 'data:image/png;base64,AAAA') fail('sanitize', 'limits not applied');
}
// random mutations of real codes and files
const fileSample = (await S.exportFile((await S.exportGame(GAME_STARTERS[4].build({}))).env, { compact: false })).text;
const muts = [
  (s) => s.slice(0, Math.floor(rnd() * s.length)),
  (s) => { const i = Math.floor(rnd() * s.length); return s.slice(0, i) + String.fromCharCode(33 + Math.floor(rnd() * 90)) + s.slice(i + 1); },
  (s) => { const i = Math.floor(rnd() * s.length); return s.slice(0, i) + s.slice(i + 1 + Math.floor(rnd() * 20)); },
  (s) => { const i = Math.floor(rnd() * s.length); return s.slice(0, i) + s.slice(i, i + 50) + s.slice(i); },
  (s) => s.split('').map((c) => (rnd() < 0.002 ? 'Z' : c)).join(''),
  () => Array.from({ length: 20 + Math.floor(rnd() * 400) }, () => String.fromCharCode(Math.floor(rnd() * 0xffff))).join(''),
  () => 'TB' + Math.floor(rnd() * 4) + '.' + 'LGXz'[Math.floor(rnd() * 4)] + 'zjq'[Math.floor(rnd() * 3)] + '.' + Math.floor(rnd() * 1e6).toString(36) + '.' + Math.floor(rnd() * 1e9).toString(36) + '.' + Buffer.from(Array.from({ length: 200 }, () => Math.floor(rnd() * 256))).toString('base64url'),
];
const tf = Date.now();
for (let i = 0; i < N; i++) {
  const base = [sample, gsample, fileSample][i % 3]; const m = muts[i % muts.length];
  const input = i % 3 === 2 && i % 2 ? new TextEncoder().encode(m(base)) : m(base);
  await expectSafe('mutation ' + i, input, { native: i % 4 !== 0 });
}
const fuzzMs = Date.now() - tf;
// raw inflater fuzz: random bytes must only ever throw InflateError
for (let i = 0; i < 300; i++) { const b = new Uint8Array(1 + Math.floor(rnd() * 300)); for (let j = 0; j < b.length; j++) b[j] = Math.floor(rnd() * 256); try { D.inflateRaw(b, 1 << 20); } catch (e) { if (!(e instanceof D.InflateError)) fail('inflate fuzz', e.message); } }

// ---------------------------------------------------------------- report
const res = {
  name: 'fx_share', status: fails.length ? 'FAIL' : 'PASS', summary: fails.length ? `${fails.length} failures` : `all round trips equal, ${N} fuzz inputs safe`, offenders: fails.slice(0, 40),
  ok: fails.length === 0, notes, fails: fails.slice(0, 40), failCount: fails.length, ms: Date.now() - t0,
  levels: stats.levels, levelJsonChars: stats.json, levelCodeChars: stats.code, levelCodeCharsJsDeflate: stats.codeJs, readableFileChars: stats.file, compactFileChars: stats.compact,
  codeVsJson: +(stats.code / stats.json).toFixed(3), longestLevelCode: stats.maxCode, huge: stats.huge, games: gameRows, fuzz: { inputs: N, imported: fuzzOk, refused: fuzzCounts, ms: fuzzMs },
};
if (!flag('json')) {
  log(`fx_share: ${stats.levels} showcase levels x 11 import paths, ${gameRows.length} games x 7 paths, legacy codes, ${N} fuzz inputs`);
  log(`  level codes: ${stats.code.toLocaleString()} letters for ${stats.json.toLocaleString()} chars of JSON (${(100 * stats.code / stats.json).toFixed(1)} %), pure-JS deflate ${(100 * stats.codeJs / stats.code).toFixed(1)} % of native`);
  log(`  huge level: ${stats.huge.parts.toLocaleString()} parts -> ${stats.huge.code.toLocaleString()} letters, export+import ${stats.huge.ms} ms`);
  for (const r of gameRows) log(`  game ${r.game.padEnd(13)} ${String(r.levels).padStart(3)} levels  ${String(r.json).padStart(8)} JSON -> ${String(r.code).padStart(7)} letters  ${r.ms} ms  (${r.has})`);
  for (const n of notes) log('  note: ' + n);
  log(`  fuzz: ${N} inputs, ${fuzzOk} imported, refused ${JSON.stringify(fuzzCounts)} in ${fuzzMs} ms`);
}
finish(res);
