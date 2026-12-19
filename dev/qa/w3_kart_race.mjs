// W3-03 Kart race rules harness (stream w3_kart_race). Headless checks for docs/design/kart.md sections 3-6 (race layer):
// data tables, item odds, the AI race on every showcase track, items, battle, ghosts, Grand Prix points, rule vocabulary.
// Run: node dev/qa/w3_kart_race.mjs [--json] [--only=<section>] [--verbose]
import * as L from './lib.mjs';

const { log, flag, opt } = L;
const ONLY = opt('only', '');
const VERB = flag('verbose');
const E = await L.engine();
const { THREE } = E;
const P = await import('../../src/parts/kit_kart_race.js');
const KIT = await import('../../src/kits/kart/index.js');
const D = KIT.DATA;
const G = await import('../../src/kits/kart/race/ghost.js');
const GP = await import('../../src/kits/kart/race/gp.js');
const V = await import('../../src/logic/vocab.js');
const A = await import('../../src/logic/actions.js');

const fails = [], notes = [], metrics = {};
const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };
const want = (s) => !ONLY || ONLY.split(',').includes(s);
L.seedRandom(7);

// ------------------------------------------------------------------ data
if (want('data')) {
  check(D.ITEMS.length === 24, `24 items (got ${D.ITEMS.length})`);
  check(new Set(D.ITEM_IDS).size === 24, 'item ids unique');
  for (const it of D.ITEMS) check(it.label && it.tip && it.icon && it.kind && it.color != null, `item ${it.id} has label / tip / icon / kind / colour`);
  check(D.PERSONALITIES.length === 12, `12 personalities (got ${D.PERSONALITIES.length})`);
  check(new Set(D.PERSONALITIES.map((p) => p.body)).size >= 10, 'personalities drive varied bodies');
  check(D.CUPS.length === 6 && D.CUPS.every((c) => c.tracks.length === 4), '6 cups x 4 tracks');
  D.BAND_NAMES.forEach((b, i) => {
    const sum = Object.values(D.ITEM_BANDS).reduce((a, row) => a + row[i], 0);
    check(Math.abs(sum - 100) < 0.01, `band ${b} sums to 100 (got ${sum})`);
  });
  for (const id of D.ITEM_IDS) check(D.ITEM_BANDS[id]?.length === 5 && D.ITEM_BANDS[id].some((v) => v > 0), `item ${id} appears in some band`);
  check(P.default.length === 39, `39 race parts (got ${P.default.length})`);
  check(P.default.every((d) => /^kart_|^kt_/.test(d.id)), 'part ids start with kart_ / kt_');
  check(P.default.every((d) => d.label && d.description), 'every part has label + description');
  check(P.showcases.length === 5, '5 showcase levels');
  metrics.parts = P.default.length;
}

// ------------------------------------------------------------------ odds (position-weighted)
if (want('odds')) {
  const ids = D.ITEM_IDS; const rows = [];
  for (let band = 0; band < 5; band++) {
    const w = KIT.bandWeights(band, ids, false); const sum = Object.values(w).reduce((a, v) => a + v, 0);
    const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round((v / sum) * 100)}%`).join(', ');
    rows.push({ band: D.BAND_NAMES[band], top });
  }
  if (VERB) log(L.table(rows));
  // leaders get defence / small boosts, the back gets big catch-up items
  const share = (band, set) => { const w = KIT.bandWeights(band, ids, false); const s = Object.values(w).reduce((a, v) => a + v, 0); return set.reduce((a, k) => a + (w[k] || 0), 0) / s; };
  const BIG = ['starburst', 'tow_kite', 'golden_fizz', 'tax_collector', 'jumbo_juice'];
  check(share(0, BIG) < 0.03, `band A big-item share < 3% (${share(0, BIG).toFixed(3)})`);
  check(share(4, BIG) > 0.3, `band E big-item share > 30% (${share(4, BIG).toFixed(3)})`);
  check(KIT.bandFor(1, 8) === 0 && KIT.bandFor(8, 8) >= 3, 'bandFor: 1st -> A, last -> D/E');
  check(KIT.bandFor(4, 8, 9) > KIT.bandFor(4, 8, 0), 'a big gap to the leader moves the band back');
  const flat = KIT.bandWeights(2, ids, true); check(new Set(Object.values(flat)).size === 1, 'chaos set is flat');
  metrics.bigShareA = +share(0, BIG).toFixed(3); metrics.bigShareE = +share(4, BIG).toFixed(3);
}

// ------------------------------------------------------------------ helpers
async function world(level) {
  const w = await L.makeWorld(level); L.setInput(w, L.stubInput()); return w;
}
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };
function startAIRace(w, { laps } = {}) {
  const R = w.ctx.kits.kart.race; step(w, 2);
  R.opts.playerKart = false; R.opts.intro = false; if (laps) R.opts.laps = laps;
  // the player stays on foot off the track (spectator): rivals race alone, no rubber band
  if (w.ctx.player) { w.ctx.player.pos.set(R.ctrl.pos.x + 60, R.ctrl.pos.y + 30, R.ctrl.pos.z + 60); }
  R.start(); return R;
}

// ------------------------------------------------------------------ AI races on every showcase track
const raceLevels = [];
if (want('race')) {
  const cup = P.showcases[0](); const race = P.showcases[1]();
  raceLevels.push({ key: 'single:' + race.name, level: race, ctrl: null });
  const peb = P.showcases[4](); raceLevels.push({ key: 'kt pieces:' + peb.name, level: peb, kit: true });
  for (let r = 1; r <= 4; r++) raceLevels.push({ key: 'cup round ' + r, level: cup, round: r });
  const rows = [];
  for (const it of raceLevels) {
    const w = await world(it.level); const K = w.ctx.kits?.kart; if (!check(K?.race, `${it.key}: kart kit installed`)) continue;
    const R = K.race; step(w, 2);
    if (it.round) { const c = R.ctrls.find((c) => +(c.part.props?.round || 1) === it.round); if (!check(c, `${it.key}: controller`)) continue; R._use(c); R.build(); }
    const events = {}; w.ctx.events?.on?.('kartRace', (e) => { events[e.type] = (events[e.type] || 0) + 1; });
    startAIRace(w, { laps: 3 });
    const T = R.track; if (!check(T && T.L > 100, `${it.key}: track found (${T?.source} ${T?.L | 0} m)`)) continue;
    if (it.kit) check(T.source === 'kit', `${it.key}: race follows the W3-02 piece route (${T.source})`);
    const par = (R.opts.laps * T.L) / (R.baseTop * 0.45) + 20; let t = 0; let nan = false;
    while (t < par) { step(w, 30); t += 0.5; if (R.racers.some((r) => !r.isPlayer && r.handle && !Number.isFinite(r.handle.pos.x))) { nan = true; break; } if (R.racers.every((r) => r.isPlayer || r.finished)) break; }
    const riv = R.racers.filter((r) => !r.isPlayer);
    const fin = riv.filter((r) => r.finished).length; const rec = riv.reduce((a, r) => a + (r.recoveries || 0), 0);
    const times = riv.filter((r) => r.finished).map((r) => r.time); const spread = times.length ? Math.max(...times) - Math.min(...times) : 0;
    const used = events.itemUsed || 0;
    rows.push({ track: it.key, src: T.source, len: T.L | 0, racers: riv.length, finished: fin, secs: t.toFixed(0), tows: rec, spread: spread.toFixed(1), items: used, hits: events.hit || 0, laps: events.lap || 0 });
    check(!nan, `${it.key}: no NaN positions`);
    check(fin === riv.length, `${it.key}: all ${riv.length} rivals finish within par ${par | 0}s (finished ${fin})`);
    check(rec <= riv.length * 1.5, `${it.key}: tows <= 1.5 per rival (got ${rec})`);
    check(used >= riv.length, `${it.key}: rivals use items (${used} in ${R.opts.laps} laps)`);
    check((events.lap || 0) >= riv.length, `${it.key}: lap events fired (${events.lap || 0})`);
    const places = riv.filter((r) => r.finished).map((r) => r.finishOrder).sort((a, b) => a - b);
    check(places.every((p, i) => p === i + 1), `${it.key}: finish order is a permutation`);
    w.dispose?.();
  }
  log(L.table(rows));
  metrics.races = rows;
}

// ------------------------------------------------------------------ every item used at least once without errors
if (want('items')) {
  const w = await world(P.showcases[1]()); const R = startAIRace(w, { laps: 3 }); step(w, 60 * 6);
  const errs = []; const orig = console.error; console.error = (...a) => errs.push(a.join(' '));
  const riv = R.racers.filter((r) => !r.isPlayer);
  let n = 0;
  for (const id of D.ITEM_IDS) {
    const r = riv[n++ % riv.length]; R.items.clearFor(r); R.giveItem(r, id);
    if (D.ITEM_BY_ID[id].hold) { R.items.holdStart(r); step(w, 20); R.items.holdEnd(r, { forward: true }); }
    else { R.items.press(r, {}); if (r.orbit > 0) { R.items.press(r, {}); } }
    step(w, 45);
  }
  step(w, 60 * 8);
  console.error = orig;
  check(errs.length === 0, `items: no console errors (${errs.slice(0, 2).join(' | ')})`);
  check(R.racers.every((r) => !r.handle || Number.isFinite(r.handle.pos.x)), 'items: racers stay finite');
  metrics.itemErrors = errs.length;
  w.dispose?.();
}

// ------------------------------------------------------------------ battle
if (want('battle')) {
  const w = await world(P.showcases[2]()); const R = w.ctx.kits.kart.race; step(w, 2);
  R.opts.playerKart = false; R.opts.intro = false; if (w.ctx.player) w.ctx.player.pos.set(R.ctrl.pos.x + 80, R.ctrl.pos.y + 30, R.ctrl.pos.z);
  let pops = 0, over = 0; w.ctx.events?.on?.('kartRace', (e) => { if (e.type === 'balloon') pops++; if (e.type === 'battleOver') over++; });
  R.start(); let t = 0; while (t < 200 && !over) { step(w, 30); t += 0.5; }
  check(R.isBattle, 'battle: controller is a battle');
  check(pops >= 12, `battle: balloons popped (${pops})`);
  check(over === 1 && t < (R.opts.time || 150) - 5, `battle: last kart standing before the clock runs out (over=${over} t=${t})`);
  metrics.battle = { pops, secs: t, over };
  log(`battle: ${pops} pops, over=${over} after ${t}s`);
  w.dispose?.();
}

// ------------------------------------------------------------------ ghosts
if (want('ghost')) {
  // record a 20 s lap of a fake kart going round a 80 x 60 ellipse, encode, decode, replay
  const h = { pos: new THREE.Vector3(), yaw: 0, driftTier: 0, airborne: false };
  const fakeRace = { playerRec: { handle: h } };
  const rec = new G.GhostRecorder(fakeRace); const truth = [];
  for (let i = 0; i <= 1200; i++) { const t = i / 60, a = t * 0.3; h.pos.set(Math.sin(a) * 80, 1 + Math.sin(a * 2), Math.cos(a) * 60); h.yaw = a + Math.PI / 2; if (i % 3 === 0) truth.push([t, h.pos.clone()]); rec.tick(1 / 60); }
  const g = rec.finish(20.0, [20.0], [6.5, 13.1, 20.0]); const code = g?.code || ''; const back = G.decodeGhost(code);
  check(typeof code === 'string' && code.startsWith('TBG1:'), 'ghost code prefix');
  check(back && Math.abs(back.time - 20) < 0.01 && back.n === g.n && Math.abs(back.sectors[1] - 13.1) < 0.01, `ghost round trip: time, samples, sectors (${back?.n})`);
  const gp = new G.GhostPlayer({}, back, fakeRace); gp.start(); let err = 0, k = 0;
  for (let i = 1; i <= 1140; i++) { gp.tick(1 / 60); const tt = (i - 1) / 60; while (k < truth.length - 1 && truth[k][0] < tt - 1e-6) k++; if (Math.abs(truth[k][0] - tt) < 1e-6) err = Math.max(err, gp.pos.distanceTo(truth[k][1])); }
  check(err < 0.6, `ghost replay stays within 0.6 m of the recorded line (${err.toFixed(3)})`);
  check(G.decodeGhost('nonsense') === null && G.decodeGhost('TBG1:@@@') === null, 'bad ghost codes are rejected');
  metrics.ghostBytes = code.length;
  // time trial: run it with a rival standing in as the player kart is not possible headless; check the level builds a trial
  const w = await world(P.showcases[3]()); const R = w.ctx.kits.kart.race; step(w, 2);
  check(R.mode === 'timetrial' && R.racers.length === 1, `time trial: player only (${R.mode}, ${R.racers.length})`);
  w.dispose?.();
}

// ------------------------------------------------------------------ Grand Prix points
if (want('gp')) {
  GP.resetGp();
  const fake = { uid: 99, ctrl: { part: { props: { cup: 'acorn', round: 1 } } }, opts: { cup: 'acorn', round: 1, rounds: 4 }, mode: 'gp' };
  const names = ['you', 'a', 'b', 'c'];
  let s = null;
  for (let round = 1; round <= 4; round++) {
    fake.opts.round = round; fake.ctrl.part.props.round = round;
    const order = round % 2 ? names : [...names].reverse();
    s = GP.recordGpRound(fake, order.map((n, i) => ({ name: n, isPlayer: n === 'you', place: i + 1 })));
  }
  const st = s ? GP.gpStandings(s) : [];
  const you = st.find((r) => r.isPlayer);
  check(st.length === 4, `gp: 4 rows (${st.length})`);
  check(you && you.points === 2 * D.pointsFor(1) + 2 * D.pointsFor(4), `gp: points add up (${you?.points})`);
  check(st[0].points >= st[st.length - 1].points, 'gp: standings sorted');
  GP.resetGp();
}

// ------------------------------------------------------------------ rules vocabulary
if (want('rules')) {
  const trig = ['kartRaceStart', 'kartCountdown', 'kartLap', 'kartFinalLap', 'kartFinish', 'kartPlace', 'kartItemUsed', 'kartHit', 'kartCoins', 'kartBalloon', 'kartBattleOver', 'kartEliminated'];
  for (const t of trig) check(V.ALL_TRIGGERS.includes(t) && V.TRIGGERS[t], `trigger ${t} registered`);
  const acts = ['kartGiveItem', 'kartBoost', 'kartSlow', 'kartCoins', 'kartSetLaps', 'kartEndRace', 'kartRestart', 'kartTow', 'kartSetDifficulty'];
  for (const a of acts) check(V.ALL_ACTIONS.includes(a) && (A.ACTIONS?.[a] || A.default?.[a]), `action ${a} registered`);
  check(V.ALL_ACTIONS.includes('startRace'), 'startRace action exists');
  // a level rule: on kartLap -> kartCoins 3 ; on kartFinish (place 1) -> kartSetLaps (just to prove it ran)
  const lvl = P.showcases[1]();
  lvl.ext = { ...(lvl.ext || {}), rules: [...(lvl.ext?.rules || []), { id: 'qa1', when: { on: 'kartRaceStart' }, then: [{ do: 'kartSetLaps', value: 1 }] }] };
  const w = await world(lvl); const R = startAIRace(w, { laps: 3 }); step(w, 60 * 6);
  check(R.opts.laps === 1, `rule kartRaceStart -> kartSetLaps 1 ran (laps=${R.opts.laps})`);
  // startRace rule action reaches ctx.race
  check(w.ctx.race === R, 'ctx.race is the kart race');
  w.dispose?.();
}

const status = fails.length ? 'FAIL' : 'PASS';
L.finish({ name: 'w3_kart_race', status, summary: fails.length ? `${fails.length} failed: ${fails.slice(0, 4).join('; ')}` : 'race data, odds, AI races on 5 tracks, 24 items, battle, ghosts, GP, rules', metrics, offenders: fails, notes });
