// W5a-INFRA (V3_WAVE5 1.5): run the authored routes of a built-in game with the closed-loop bot (dev/qa/gamebot), one fresh save per
// route (its `save` fixture), and check each route's `expect`. --record writes the golden replays dev/qa/replays/games/<id>/<key>.json
// (format v2). A route that turns the camera (look) fails: goldens must be input-family neutral (Keys + Mouse and Two Hands).
// Usage: node dev/qa/g_route.mjs --game <id> [--only <routeKey,...>] [--record] [--json] [--v]
import fs from 'fs';
import path from 'path';
import { finish, log, flag, opt, table, writeJSON } from './lib.mjs';
import { openGame } from './lib_game.mjs';
import { runRoute, loadRoutes, levelOfKey, goldenFile } from './gamebot/bot.mjs';

const gameId = opt('game', 'tb-fixture'); const only = (opt('only', '') || '').split(',').filter(Boolean);
const routes = await loadRoutes(gameId);
const keys = Object.keys(routes).filter((k) => !only.length || only.includes(k) || only.includes(levelOfKey(k)));
const rows = [], offenders = []; let recorded = 0;
if (!keys.length) offenders.push(`${gameId}: no routes in dev/qa/games/${gameId}/routes*.mjs`);
for (const key of keys) {
  const route = routes[key]; const levelId = levelOfKey(key); const seed = route.seed ?? 1;
  const G = await openGame(gameId, { save: route.save || null, fresh: true, seed });
  let res; let errs = [];
  try {
    if (!G.game.levels[levelId]) throw new Error(`no level ${levelId} in ${gameId}`);
    G.travel(levelId, route.entrance || null);
    res = runRoute(G, route, { levelId });
  } catch (e) { res = { ok: false, reason: 'THROW ' + (e.stack || e.message).split('\n').slice(0, 2).join(' '), frames: 0, deaths: 0, segments: [] }; }
  finally { errs = G.close(); }
  if (res.usedLook) { res.ok = false; res.reason = 'route uses look (camera turns): not input-family neutral'; }
  const hardErrs = errs.filter((e) => /Error|THROW/.test(e));
  rows.push({ route: key, ok: res.ok ? 'yes' : 'NO', s: +(res.frames / 60).toFixed(1), deaths: res.deaths, errors: hardErrs.length, why: (res.reason || '').slice(0, 70) });
  if (!res.ok) offenders.push(`${key}: ${res.reason}`);
  if (res.ok && flag('record')) {
    writeJSON(goldenFile(gameId, key), { v: 2, game: gameId, key, level: levelId, entrance: route.entrance || null, dt: 1 / 60, seed, save: route.save || null, segments: res.segments, expect: route.expect || {} });
    recorded++;
  }
}
log(table(rows));
finish({ name: 'g_route', status: offenders.length ? 'FAIL' : 'PASS', summary: `${gameId}: ${rows.filter((r) => r.ok === 'yes').length}/${rows.length} routes pass${flag('record') ? `, ${recorded} golden(s) written` : ''}`, metrics: { routes: rows.length, pass: rows.filter((r) => r.ok === 'yes').length, recorded }, offenders });
