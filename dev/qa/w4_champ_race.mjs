// Wave 4 champ stream: AI race on Champions' Circuit (the stadium kart track). 7 rivals race 3 laps headless on the
// champ_kt_* piece route: all must finish within par, few tows (no piece throws karts off), no NaN, lap events fire.
// Usage: node dev/qa/w4_champ_race.mjs [--laps 3]
import * as L from './lib.mjs';
L.heavySlot('w4_champ_race');
await L.engine(); L.seedRandom(7);
const { championsCircuit } = await import('../../src/franchises/champ/kart.js');
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };
const fails = []; const check = (ok, m) => { if (!ok) fails.push(m); return ok; };
const w = await L.makeWorld(championsCircuit()); L.setInput(w, L.stubInput());
const R = w.ctx.kits?.kart?.race; let row = {};
if (check(R, 'kart race installed')) {
  step(w, 2); R.opts.playerKart = false; R.opts.intro = false; R.opts.laps = +L.opt('laps', 3);
  if (w.ctx.player) w.ctx.player.pos.set(R.ctrl.pos.x + 60, R.ctrl.pos.y + 30, R.ctrl.pos.z + 60);
  const laps = {}; w.ctx.events?.on?.('kartRace', (e) => { laps[e.type] = (laps[e.type] || 0) + 1; });
  R.start(); const T = R.track;
  if (check(T && T.L > 100, `track found (${T?.source} ${T?.L | 0} m)`)) {
    check(T.source === 'kit', `race follows the piece route (${T.source})`);
    const par = (R.opts.laps * T.L) / (R.baseTop * 0.45) + 20; let t = 0, nan = false;
    while (t < par) { step(w, 30); t += 0.5; if (R.racers.some((r) => !r.isPlayer && r.handle && !Number.isFinite(r.handle.pos.x))) { nan = true; break; } if (R.racers.every((r) => r.isPlayer || r.finished)) break; }
    const riv = R.racers.filter((r) => !r.isPlayer), fin = riv.filter((r) => r.finished).length, tows = riv.reduce((a, r) => a + (r.recoveries || 0), 0);
    row = { len: T.L | 0, rivals: riv.length, finished: fin, secs: +t.toFixed(0), par: par | 0, tows, laps: laps.lap || 0, items: laps.itemUsed || 0 };
    check(!nan, 'no NaN'); check(fin === riv.length, `all ${riv.length} rivals finish within par (finished ${fin})`);
    check(tows <= riv.length * 1.5, `tows <= 1.5 per rival (got ${tows})`); check((laps.lap || 0) >= riv.length, `lap events (${laps.lap || 0})`);
  }
}
L.log(JSON.stringify(row));
L.finish({ name: 'w4_champ_race', status: fails.length ? 'FAIL' : 'PASS', summary: fails.length ? fails.length + ' failures' : `Champions' Circuit: ${row.finished}/${row.rivals} rivals finish ${row.secs}s (par ${row.par}), ${row.tows} tows`, offenders: fails, metrics: row });
