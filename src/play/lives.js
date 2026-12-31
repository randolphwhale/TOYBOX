// What dying costs, while playing: ctx.lives. The setting itself (one small record, game → level → area → zone → rule) is game/dying.js.
//
//   L.rule              what is in force where he last stood (fullDying); falling out of a tower goes by the tower's zone
//   L.limited, L.left   is there a stock of lives, and how many are left      L.shown  the number for the counter: it drops as he respawns
//   L.costly            would dying here cost anything
//   L.gain(n)           more lives; false when they are unlimited             L.lose(n)  fewer, without dying
//   L.over              { reason: 'lives' | 'coins', to } once it is game over  L.holding  he stays down until the level is left or restarted
//   L.setZone(rule, p)  the zones he is in (kits/view)                        L.free(on) a rule makes dying cost nothing, or puts it back
//   events: 'lives' { left, added }, 'gameOver' { reason, to, coins }
//
// Order of a death: whether he can pay goes by the coins he has at that moment. The life is gone at once; the coins go when he is back, so
// that they are seen leaving the counter. Until then they are owed (kept in the save, so quitting does not get out of it).
// Nothing here goes back at a checkpoint rewind: the level's coins do, and what dying has cost since then is taken off again.
import { fullDying, costsLife, costsAnything, FREE, MAX_LIVES } from '../game/dying.js';
import { currentRoom } from '../game/Areas.js';
import { settingsOf } from '../game/forPlay.js';

const PAY_DELAY = 0.45, OVER_TIME = 1.8;

export function createLives(ctx, world) {
  const level = world.level, info = ctx.gameInfo, runner = info?.runner || null, base = fullDying((level.ext?.settled ? level.settings : settingsOf(level)).dying, !!info);
  const save = () => (ctx.journey?.source || ctx.save)?.data || (world._noSave ||= {});
  const key = base.per === 'area' ? 'area:' + currentRoom(level) : base.per === 'game' && runner ? 'game' : 'level';
  // one stock for the whole game is in the save; any other belongs to this visit to the level (areas and a restart included)
  const visit = () => (runner ? (runner.run?.world === world ? runner.run : {}) : save());
  const stock = () => { const b = key === 'game' ? save() : visit(); return (b.lives ||= {}); };
  let stood = null, freed = false, lost = 0, waiting = 0, payT = 0, started = false, held = false;
  const offs = [];
  const emit = (n, p) => { try { ctx.events?.emit?.(n, p); } catch (e) { console.error(e); } };

  const L = {
    rewindSkip: true, base, over: null,
    get rule() { const r = stood ? { ...base, ...stood } : base; return freed ? { ...r, ...FREE, ...(r.gear === 'lose' && { gear: 'rest' }) } : r; },
    get limited() { return base.lives > 0; },
    get costly() { return costsAnything(L.rule); },
    get left() { return !L.limited || L.over?.reason === 'lives' ? 0 : stock()[key] ?? base.lives; },
    get shown() { return L.left + (L.over ? 0 : waiting); },
    get holding() { return !!L.over && L.over.to !== 'match'; },
    set(n, why) {
      if (!L.limited || L.over) return;
      n = Math.max(0, Math.min(MAX_LIVES, Math.round(+n || 0))); const added = n - L.left; if (!added) return;
      stock()[key] = n; emit('lives', { left: n, added }); if (n <= 0) end('lives', L.rule, why); else if (n === 1 && added < 0) ctx.game?.toast?.('Last life!');
    },
    gain(n = 1) { if (!L.limited || L.over) return false; L.set(L.left + Math.max(1, Math.round(+n || 1))); return true; },
    lose(n = 1, why) { if (!L.limited || L.over) return false; L.set(L.left - Math.max(1, Math.round(+n || 1)), why); return true; },
    // the coin bonus gives a life once for every so many coins, also when a rewind lets him pick up the same coins again
    bonus(milestone) { const b = visit(); if (!L.limited || L.over) return false; if (milestone > (b.lifeBonus || 0)) { b.lifeBonus = milestone; L.gain(1); return true; } return null; },
    setZone(rule, p) { if (p.grounded || p.mounted || p.climb || p.state === 'swim') stood = rule; },
    free(on = true) { freed = !!on; },
    nextRound() { L.over = null; refill(); },
    update(dt) {
      if (!started) { started = true; if (save().owed) payT = PAY_DELAY; }
      if (payT > 0 && !ctx.player?.dead && !L.holding && (payT -= dt) <= 0) pay();
      if (L.holding && !L.over.done && (L.over.t += dt) >= OVER_TIME) { L.over.done = true; queueMicrotask(() => { if (!world._disposed && ctx.lives === L) leave(); }); }
    },
    dispose() { for (const off of offs) { try { off?.(); } catch (e) {} } offs.length = 0; if (held) ctx.player?.release?.('gameover'); held = false; },
  };
  const refill = () => { delete stock()[key]; };
  // starting over hands the lives out again: a level on its own, or a match. In a game the pause menu's Restart gives nothing back.
  if (world._built && key !== 'game' && (!runner || +level.ext?.mode?.lives > 0)) { refill(); delete visit().lifeBonus; }

  function died() {
    const M = ctx.kits?.mode; if (ctx.game.finished || L.over || (M?.cfg.on && !M.running)) return;
    const r = L.rule, life = costsLife(r), broke = r.coins > 0 && r.short === 'over' && ctx.game.coins < r.coins;
    if (r.coins) save().owed = (save().owed || 0) + r.coins;
    if (life) { const n = L.left - 1; stock()[key] = Math.max(0, n); waiting++; emit('lives', { left: Math.max(0, n), added: -1 }); if (n <= 0) { end('lives', r); return; } }
    if (broke) end('coins', r);
  }
  function end(reason, r, why) {
    if (L.over) return;
    const M = ctx.kits?.mode, match = !!M?.cfg.on && M.running && (M.cfg.rounds > 1 || r.overTo === 'over'); // a match ends its round, or shows its own results
    const to = match ? 'match' : r.overTo === 'leave' && info?.isHub ? 'restart' : r.overTo;
    if (r.overCoins) save().owed = (save().owed || 0) + r.overCoins;
    waiting = 0; L.over = { reason, to, t: 0 }; refill();
    emit('gameOver', { reason, to, coins: r.overCoins });
    if (match) { M.endRound(false, why || (reason === 'lives' ? 'Out of lives' : 'Out of coins')); return; }
    if (runner && to !== 'restart') runner.phase = 'out'; // no restarting out of it from the pause menu
    if (!ctx.player?.dead) { held = true; ctx.player?.hold?.('gameover', { hide: false }); }
  }
  function leave() {
    const H = ctx.hud, again = () => (H?.handlers?.onRestart ? H.handlers.onRestart() : world.restart());
    if (L.over.to === 'restart') again();
    else if (L.over.to === 'leave') { runner.phase = 'play'; runner.leaveLevel(); }
    else if (!H?.showGameOver) { if (runner) runner.quitToTitle(); else world.restart(); }
    else H.showGameOver({ reason: L.over.reason, again: runner ? null : again, leave: () => (runner ? runner.quitToTitle() : H.handlers?.onExit?.()) });
  }
  function pay() {
    const s = save(), n = s.owed || 0, g = ctx.game; delete s.owed; payT = 0;
    if (waiting) { waiting = 0; if (L.left === 1) g.toast?.('Last life!'); }
    if (n > 0) { const had = g.coins; ctx.rewind?.stays.paying(() => g.addCoins(-n)); const gone = had - g.coins; lost += gone; const kept = ctx.journey?.store('purse'); if (kept?.coins > 0) kept.coins = Math.max(0, kept.coins - gone); } // kept: what a restart of the level would hand back
  }

  offs.push(ctx.events?.on?.('playerDied', died), ctx.events?.on?.('respawn', () => { if (!L.holding) payT = PAY_DELAY; }));
  let lostAt = 0;
  ctx.rewind?.add({ name: 'lives', get: () => [lost, freed, stood], set: ([a, b, c]) => { lostAt = a; freed = b; stood = c; }, after: () => { ctx.game.coins = Math.max(0, ctx.game.coins - (lost - lostAt)); } });
  return L;
}
