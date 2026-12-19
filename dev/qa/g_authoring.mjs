// W5a-INFRA (V3_WAVE5 1.5, rule 1 of section 0): a built-in game is data a maker could have made. For every level of the game:
// src/games/_shared/check.js checkLevel (part types exist and are palette-visible, props inside their hard range, scale inside
// scaleLimitsOf, rules survive the vocab validator, $pids unique and authored, >= 2 maker notes, named groups / paths, dialogues exist),
// then gameDoctor + the Game Doctor (runDoctor) report no error, minify / share-code round trip is identical, no file under
// src/games/<folder> imports engine / editor code, and (when a build is present) the game's chunks are within V3_WAVE5 1.2.
// Stub games (meta.stub, the W5a scaffold) are listed and skipped.
// Usage: node dev/qa/g_authoring.mjs [--game <id>] [--dist DIR] [--json] [--v]
import fs from 'fs';
import path from 'path';
import { engine, finish, log, opt, flag, table, ROOT, silence } from './lib.mjs';
import { resolveGame } from './lib_game.mjs';
import { srcGraph } from '../build/kitchunks.mjs';

const E = await engine();
const imp = (p) => import(path.join(ROOT, p));
const GP = await imp('src/game/GameProject.js');
const GI = await imp('src/games/index.js');
const { checkLevel } = await imp('src/games/_shared/check.js');
const { propRange, scaleLimitsOf } = await imp('src/terrain/index.js');
const { normalizeRule } = await imp('src/logic/Rules.js');
const { runDoctor } = await imp('src/editor/game/GameDoctorPanel.js');
const deps = { registry: E.registry, propRange, scaleLimitsOf, normalizeRule };

const ids = opt('game', '') ? [opt('game', '')] : ['tb-fixture', ...GI.listBuiltinGames().map((g) => g.id)];
const folderOf = (id) => (id === 'tb-fixture' ? '_fixture' : id.replace(/^tb-/, ''));
const { graph } = srcGraph(ROOT);
const dist = opt('dist', process.env.QA_DIST || '/tmp/w5a_infra/dist');
const rows = [], offenders = []; const warns = [];
for (const id of ids) {
  const off = []; let game, stub = false;
  try { game = await resolveGame(id); } catch (e) { offenders.push(`${id}: cannot load: ${e.message}`); continue; }
  try { const m = await imp(`src/games/${folderOf(id)}/index.js`); stub = !!m.meta?.stub; } catch (e) {}
  if (stub) { rows.push({ game: id, levels: Object.keys(game.levels).length, errors: '-', warns: '-', result: 'stub (skipped)' }); continue; }
  let nWarn = 0;
  for (const lid of GP.allLevelIds(game)) {
    const lvl = GP.getLevel(game, lid); if (!lvl) { off.push(`${lid}: unreadable`); continue; }
    for (const f of checkLevel(lvl, deps, { levelId: lid, gameDialogues: game.story?.dialogues })) { if (f.severity === 'error') off.push(`${lid}: ${f.msg}`); else { nWarn++; if (flag('v')) warns.push(`${id}/${lid}: ${f.msg}`); } }
  }
  for (const d of GP.gameDoctor(game)) if (d.severity === 'error') off.push(`gameDoctor: ${d.msg}`);
  const q = silence(); let doc = []; try { doc = runDoctor(game, { registry: E.registry }); } catch (e) { off.push('runDoctor threw: ' + e.message); } finally { q.restore(); }
  for (const d of doc) if (d.severity === 'error') off.push(`Game Doctor: ${d.msg}`); else { nWarn++; if (flag("v")) warns.push(id+" "+(d.levelId||"")+": "+(d.msg||JSON.stringify(d))); }
  // minify / share-code round trip
  try {
    for (const lid of Object.keys(game.levels)) { const a = GP.getLevel(game, lid); const b = GP.getLevel(GP.putLevel(structuredClone({ levels: {} }), lid, a), lid); if (JSON.stringify(a.parts.map((p) => ({ ...p, id: 0 }))) !== JSON.stringify(b.parts.map((p) => ({ ...p, id: 0 }))) || JSON.stringify(a.ext || null) !== JSON.stringify(b.ext || null)) off.push(`${lid}: minify round trip changes the level`); }
    const back = await GP.importGameCode(await GP.exportGameCode(game));
    for (const lid of Object.keys(game.levels)) if (JSON.stringify(back.levels[lid]?.min) !== JSON.stringify(game.levels[lid].min)) off.push(`${lid}: share code round trip changes the level`);
  } catch (e) { off.push('share round trip threw: ' + e.message); }
  // no engine / editor imports
  const dir = path.join(ROOT, 'src/games', folderOf(id)) + path.sep;
  for (const [f, g] of graph) if (f.startsWith(dir)) for (const t of [...g.imports, ...g.dyn]) { const r = path.relative(ROOT, t); if (/^src\/(play|kits|franchises|editor)\//.test(r)) off.push(`${path.relative(ROOT, f)} imports ${r}`); }
  // chunk sizes (when built)
  const ad = path.join(dist, 'assets');
  if (id !== 'tb-fixture' && fs.existsSync(ad)) for (const f of fs.readdirSync(ad).filter((x) => x.startsWith('game-' + folderOf(id)) && x.endsWith('.js'))) {
    const kb = fs.statSync(path.join(ad, f)).size / 1024; const lim = /-w\d\.js$/.test(f) ? 200 : 400; if (kb > lim) off.push(`${f} ${kb.toFixed(0)} KB > ${lim} KB`);
  }
  rows.push({ game: id, levels: Object.keys(game.levels).length, errors: off.length, warns: nWarn, result: off.length ? 'FAIL' : 'ok' });
  offenders.push(...off.map((o) => `${id}: ${o}`));
}
log(table(rows)); if (flag('v')) warns.slice(0, 60).forEach((w) => log('  warn ' + w));
finish({ name: 'g_authoring', status: offenders.length ? 'FAIL' : 'PASS', summary: `${rows.filter((r) => r.result === 'ok').length} game(s) authored as maker data, ${rows.filter((r) => /stub/.test(r.result)).length} stub(s) skipped, ${offenders.length} problem(s)`, metrics: { games: rows.length, problems: offenders.length }, offenders });
