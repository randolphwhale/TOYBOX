// W5a-INFRA (V3_WAVE5 1.5): replay every golden of the built-in games (dev/qa/replays/games/<id>/*.json, format v2) in a fresh World
// from the golden's save fixture; FAIL on a divergence > 0.25 m, on a throw / console error, or when `expect` no longer holds.
// Joins run-all. Usage: node dev/qa/g_replay.mjs [--game <id>] [--json] [--v]
import fs from 'fs';
import path from 'path';
import { finish, log, opt, table, readJSON, ROOT } from './lib.mjs';
import { openGame } from './lib_game.mjs';
import { replayGolden, GOLDEN_DIR } from './gamebot/bot.mjs';

const base = path.join(ROOT, 'dev/qa/replays/games');
const games = opt('game', '') ? [opt('game', '')] : fs.existsSync(base) ? fs.readdirSync(base).filter((d) => fs.statSync(path.join(base, d)).isDirectory()) : [];
const rows = [], offenders = [];
for (const id of games) {
  const dir = GOLDEN_DIR(id); if (!fs.existsSync(dir)) { offenders.push(`${id}: no goldens`); continue; }
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const gold = readJSON(path.join(dir, f)); if (!gold || gold.v !== 2) { offenders.push(`${id}/${f}: not a v2 golden`); continue; }
    const G = await openGame(id, { save: gold.save, fresh: true, seed: gold.seed ?? 1 }); let r, errs = [];
    try { if (!G.travel(gold.level, gold.entrance || null)) throw new Error('cannot travel to ' + gold.level); r = replayGolden(G, gold); }
    catch (e) { r = { ok: false, maxE: NaN, first: -1, frames: 0, errs: ['THROW ' + e.message], expectFails: [] }; }
    finally { errs = G.close().filter((e) => /Error|THROW/.test(e)); }
    const ok = r.ok && !errs.length;
    rows.push({ golden: `${id}/${gold.key}`, frames: r.frames, max_m: +(+r.maxE).toFixed(3), diverge: r.first < 0 ? '-' : r.first, errors: errs.length + r.errs.length, ok: ok ? 'yes' : 'NO' });
    if (!ok) offenders.push(`${id}/${gold.key}: ${r.maxE > 0.25 ? `diverges ${(+r.maxE).toFixed(2)} m from frame ${r.first}` : ''}${r.errs.join('; ')}${errs.slice(0, 2).join('; ')}${r.expectFails.join('; ')}`);
  }
}
log(table(rows));
finish({ name: 'g_replay', status: offenders.length ? 'FAIL' : 'PASS', summary: `${rows.filter((r) => r.ok === 'yes').length}/${rows.length} game goldens replay within 0.25 m (${games.join(', ') || 'no games'})`, metrics: { goldens: rows.length, pass: rows.filter((r) => r.ok === 'yes').length }, offenders });
