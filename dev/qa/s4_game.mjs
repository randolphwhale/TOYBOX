// Sweep S4 (game layer, audio, arcade) headless checks:
//   saves     a refused / failing localStorage write (full storage, sandbox) never loses the newer data: GameSave slots and
//             GameProject games read back the latest write in the session, and the next save does not write the old copy back
//   storage   every module here keeps working with localStorage throwing on every call
//   audio     the sound on / off choice persists (toybox.audio.v1) and survives a throwing storage
//   arcade    every cabinet game starts, plays 2 min of random input over 4 seeds, scores, reaches game over, restarts, never throws
// Usage: node dev/qa/s4_game.mjs [--json] [--v]
import { engine, finish, flag, log } from './lib.mjs';
await engine();
const V = flag('v');
const checks = [], fails = [];
const check = (n, ok, info = '') => { checks.push(!!ok); if (!ok) fails.push(`${n}${info ? ' (' + info + ')' : ''}`); if (V || !ok) log(`  ${ok ? 'PASS' : 'FAIL'} ${n}  ${info}`); };

// a controllable localStorage: 'ok' | 'full' (setItem throws QuotaExceeded, reads work) | 'deny' (everything throws)
const mem = new Map(); let mode = 'ok';
globalThis.localStorage = {
  getItem: (k) => { if (mode === 'deny') throw new Error('SecurityError'); return mem.has(k) ? mem.get(k) : null; },
  setItem: (k, v) => { if (mode !== 'ok') throw new Error(mode === 'full' ? 'QuotaExceededError' : 'SecurityError'); mem.set(k, String(v)); },
  removeItem: (k) => { if (mode === 'deny') throw new Error('SecurityError'); mem.delete(k); },
  key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear(),
};

// ---- GameSave
{
  const S = await import('../../src/game/GameSave.js');
  const d = S.emptySave(); d.vars.coins = 1; check('save: first write lands', S.writeSave('g1', 0, d));
  mode = 'full'; d.vars.coins = 2; const ok = S.writeSave('g1', 0, d);
  check('save: a write into full storage reports failure', ok === false);
  check('save: and reading back still gives the newer data', S.readSave('g1', 0)?.vars?.coins === 2, String(S.readSave('g1', 0)?.vars?.coins));
  mode = 'deny'; check('save: storage denied: read / list / delete do not throw', (() => { try { S.readSave('g1', 0); S.listSaves('g1', 3); S.deleteSave('g1', 2); return true; } catch (e) { return false; } })());
  const api = S.createSaveApi({ gameId: 'g2', slot: 1 }); api.setFlag('door'); api.addStar('l1'); api.commit();
  check('save: a game save api works for the session with storage denied', S.createSaveApi({ gameId: 'g2', slot: 1 }).getFlag('door') === true);
  mode = 'ok';
}
// ---- GameProject
{
  const G = await import('../../src/game/GameProject.js');
  const lvl = { version: 1, name: 'L', settings: {}, parts: [{ id: 's', type: 'start', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
  const g = G.makeGame({ title: 'Qa Game', levels: { a: lvl } });
  check('game: saves', G.saveGame(g));
  mode = 'full'; g.title = 'Qa Game 2'; const ok = G.saveGame(g);
  check('game: a save into full storage reports failure (the editor warns)', ok === false);
  check('game: and the game reads back with the newer edit', G.loadGame(g.id)?.title === 'Qa Game 2', G.loadGame(g.id)?.title);
  const g2 = G.makeGame({ title: 'Other', levels: { a: lvl } }); mode = 'ok'; G.saveGame(g2);
  const disk = JSON.parse(mem.get('toybox.games.v1') || '{}');
  check('game: the next successful save writes the newer copy, not the stale disk one', disk[g.id]?.title === 'Qa Game 2', disk[g.id]?.title);
  mode = 'deny'; check('game: storage denied: list / load / save / delete do not throw', (() => { try { G.listGames(); G.loadGame(g.id); G.saveGame(g2); G.deleteGame('nope'); return true; } catch (e) { return false; } })());
  mode = 'ok';
}
// ---- audio prefs
{
  const { sfx } = await import('../../src/audio/Sfx.js');
  sfx.setMuted(true);
  check('audio: mute is saved', /"muted":true/.test(mem.get('toybox.audio.v1') || ''));
  mode = 'deny'; let ok = true; try { sfx.setMuted(false); sfx.setVolume(0.5); sfx.play('coin'); } catch (e) { ok = false; }
  check('audio: storage denied: toggling sound does not throw', ok && sfx.muted === false);
  mode = 'ok'; sfx.setMuted(false);
}
// ---- arcade
{
  const { ArcadeMachine } = await import('../../src/ui/arcade/engine.js');
  const { GAMES } = await import('../../src/ui/arcade/games.js');
  const errs = []; const ce = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 160));
  const g2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  for (const G of GAMES) {
    let plays = 0, overs = 0, best = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const m = new ArcadeMachine([G], {}); m.g = g2d; m.audible = false;
      let r = seed * 99991; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      let hold = 0, held = {};
      for (let f = 0; f < 60 * 120; f++) {
        if (hold-- <= 0) { hold = 3 + ((rnd() * 20) | 0); held = { x: [-1, 0, 1][(rnd() * 3) | 0], y: [-1, 0, 1][(rnd() * 3) | 0], a: rnd() < 0.4, b: rnd() < 0.1 }; }
        const p = { x: held.x, y: held.y, left: held.x < 0 && hold === 0, right: held.x > 0 && hold === 0, up: held.y > 0 && hold === 0, down: held.y < 0 && hold === 0, a: held.a && f % 9 === 0, aHeld: held.a, b: held.b && f % 13 === 0, bHeld: held.b, demo: false };
        const before = m.mode; m.update(1 / 60, p); if (f % 3 === 0) m.draw();
        if (before !== 'play' && m.mode === 'play') plays++; if (before === 'play' && m.mode === 'over') overs++; best = Math.max(best, m.score);
      }
    }
    check(`arcade ${G.id}: starts, scores, ends and restarts`, plays >= 4 && overs >= 3 && best > 0, `plays ${plays}, overs ${overs}, best ${best}`);
  }
  console.error = ce;
  check('arcade: no errors from any game', !errs.length, errs.slice(0, 2).join(' | '));
}
const passed = checks.filter(Boolean).length;
finish({ name: 's4_game', status: fails.length ? 'FAIL' : 'PASS', summary: `${passed}/${checks.length} save / storage / audio / arcade checks pass`, metrics: { checks: checks.length, passed }, offenders: fails });
