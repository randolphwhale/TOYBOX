// W5a-INFRA (V3_WAVE5 1.5): real-build screenshots of every level of a built-in game at 1280x720: the start, the midpoint between the
// Start and the goal, and the goal (hero teleported there, 1.2 s settle) into /tmp/<stream>/shots/<gameId>/<level>-<at>.png. Look at them.
// Usage: node dev/qa/g_shots.browser.mjs --game <id> [--only <levelId,...>] [--out DIR] [--start-only] [--width 1280] [--dist DIR] [--build]
import fs from 'fs';
import path from 'path';
import { ensureDist, openApp, sleep, finish, opt, flag, log } from './lib.mjs';
import { resolveGame } from './lib_game.mjs';
const gameId = opt('game', 'tb-fixture'); const only = (opt('only', '') || '').split(',').filter(Boolean);
const out = path.join(opt('out', '/tmp/w5a_infra/shots'), gameId); fs.mkdirSync(out, { recursive: true });
const game = await resolveGame(gameId);
const GP = await import('../../src/game/GameProject.js');
const levels = GP.allLevelIds(game).filter((id) => !only.length || only.includes(id));
const width = Math.max(320, Math.round(+opt('width', '1280') || 1280));
const A = await openApp(ensureDist(), { width, height: Math.round(width * 9 / 16) }); const { pg } = A;
await pg.evaluate(async (g, from) => {
  await app.loadPlay();
  window.__runner = app.playGame(g, { skipTitle: true, from });
}, JSON.parse(JSON.stringify(game)), levels[0] || null);
// Both the curtain and lazy franchise loading are asynchronous. A successful
// travel request alone need not mean the previous world has been replaced.
const ready = () => pg.waitForFunction(() => !!app.runner && !app._travelWait && !app._travelling, { timeout: 90000, polling: 100 });
async function arrive(lid) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await ready();
    const ok = await pg.evaluate(id => {
      const r = app.runner;
      if (r.cur?.levelId === id && r.phase === 'play' && app.world?.level?.name === r.levelFor(id)?.name) return true;
      return !!r.travelTo('game:' + id, { force: true });
    }, lid);
    if (!ok) { await sleep(250); continue; }
    await ready();
    const loaded = await pg.evaluate(id => app.runner.cur?.levelId === id && app.world?.level?.name === app.runner.levelFor(id)?.name, lid);
    if (loaded) return;
  }
  throw new Error('Travel failed to load ' + lid);
}
const files = [], offenders = [];
for (const lid of levels) {
  try {
    await arrive(lid); await sleep(1500);
    const spots = await pg.evaluate(() => { const ps = app.world?.level?.parts || []; const s = ps.find((p) => p.type === 'start'); const g = ps.find((p) => /goal|finish/.test(p.type)); return { s: s?.pos, g: g?.pos }; });
    const at = [['start', null]];
    if (!flag('start-only') && spots.s && spots.g) at.push(['mid', spots.s.map((v, i) => (v + spots.g[i]) / 2)], ['goal', spots.g.map((v, i) => (i === 1 ? v + 0.5 : i === 2 ? v - 2.5 : v))]);
    for (const [name, pos] of at) {
      if (pos) { await pg.evaluate((p) => { const pl = app.world?.ctx?.player; pl?.teleport?.({ x: p[0], y: p[1] + 1, z: p[2] }); }, pos); await sleep(1200); }
      await pg.evaluate(() => { try { if (app.pause?.visible) app.pause.hide(); } catch (e) {} });
      const current = await pg.evaluate(() => app.runner?.cur?.levelId);
      if (current !== lid) throw new Error('Travelled away before ' + name + ' capture');
      const f = path.join(out, `${lid}-${name}.png`); await pg.screenshot({ path: f }); files.push(f);
    }
  } catch (e) { offenders.push(`${lid}: ${e.message.slice(0, 100)}`); }
}
if (A.errors.length) offenders.push(...A.errors.slice(0, 5));
await A.close();
log(files.join('\n'));
finish({ name: 'g_shots', status: offenders.length ? 'WARN' : 'PASS', summary: `${gameId}: ${files.length} screenshot(s) in ${out}`, metrics: { shots: files.length }, offenders });
