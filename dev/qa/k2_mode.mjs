// k2_mode: the 'mode' kit (how to win / lose, HUD widgets, score zones, spawners, economy). Headless, ~60 s.
//   1. data: card schema (normMode / packMode / describeMode / presets), 16 md_ defs, rule vocabulary, templates (Mode Arcade validates)
//   2. rules in small crafted levels: score target, combos, versus + sudden death, best-of rounds, lives, collect, reach the goal,
//      last one standing, protect the Core, spotted, beat judge, the win gate on the goal star, endGame / addScore / setRound actions,
//      onScore / onRoundEnd triggers, Score Zone (net + pad, ball reset), Capture Point, Wave Spawner (cap, ramp, loop, march)
//   3. showcase sims (bots with scripted play, see the numbers in --verbose): arena (idle loses, a steady defender wins, a slow one
//      loses), tycoon (idle and never-upgrade lose, a sensible investor wins), score attack (medals spread over skill), sports
// node dev/qa/k2_mode.mjs [--verbose] [--only=data|rules|sims]
import { engine, makeWorld, stubInput, setInput, finish, flag, opt, log, silence } from './lib.mjs';

const VERBOSE = flag('verbose'); const ONLY = opt('only', '');
const fails = []; let checks = 0; const notes = [];
const ok = (cond, what, extra = '') => { checks++; if (!cond) fails.push(what + (extra !== '' ? ' (' + extra + ')' : '')); if (VERBOSE) log((cond ? '  ok   ' : '  FAIL ') + what + (extra !== '' ? '  ' + extra : '')); return !!cond; };
const DT = 1 / 60;

const E = await engine();
const head = await import('../../src/packs/heads/mode.js');
const km = await import('../../src/parts/kit_mode.js');
const vocab = await import('../../src/logic/vocab.js');
const actions = await import('../../src/logic/actions.js');
const S = silence();
const tick = (w, inp, n = 1, fn) => { for (let i = 0; i < n; i++) { fn?.(i); w.update(DT); inp.clearEdges(); } };
const lvl = (mode, parts = [], o = {}) => ({ version: 1, name: o.name || 'QA mode', settings: { sky: 'day', ...(o.settings || {}) }, ext: { mode: { countIn: false, results: false, ...mode }, ...(o.rules ? { rules: o.rules } : {}) },
  parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [6, 1, 6], props: {} }, { id: 's', type: 'start', pos: [0, 1, -10], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
    ...parts.map((p, i) => ({ id: p.id || 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))] });
async function world(level) { const w = await makeWorld(level); const inp = stubInput(); setInput(w, inp); const M = w.ctx.kits.mode; tick(w, inp, 2); return { w, inp, M, p: w.player }; }

try {
  // ------------------------------------------------------------------ 1. data
  if (!ONLY || ONLY === 'data') {
    const c0 = head.normMode(undefined);
    ok(c0.win === 'classic' && c0.on === false && head.packMode(c0) === null, 'classic card: off, packs to nothing');
    const c1 = head.normMode({ win: 'survive', lives: 300, combo: { window: 99 } });
    ok(c1.time === 120 && c1.lives === 99 && c1.combo.window === 10 && c1.on, 'survive gets a clock; values clamp', JSON.stringify([c1.time, c1.lives, c1.combo.window]));
    const c2 = head.normMode({ win: 'best', medals: [300, 100, 100] });
    ok(c2.medals[0] < c2.medals[1] && c2.medals[1] < c2.medals[2], 'medals sorted and strictly rising', c2.medals.join());
    const rt = head.normMode(head.packMode({ win: 'versus', time: 90, rounds: 3, sudden: false }));
    ok(rt.win === 'versus' && rt.time === 90 && rt.rounds === 3 && rt.sudden === false, 'packMode round-trips');
    for (const k of head.WIN_KINDS) { const d = head.describeMode({ win: k.id, time: 60, target: 7 }); ok(typeof d === 'string' && d.length > 8 && !/undefined|NaN/.test(d), 'describe ' + k.id, d); }
    ok(/3 lives/.test(head.describeMode({ win: 'goal', lives: 3 })) && /best of 3/i.test(head.describeMode({ win: 'versus', rounds: 3 })), 'describe names lose rules');
    for (const p of head.MODE_PRESETS) ok(p.cfg === null || head.normMode(p.cfg).on, 'preset ' + p.id);
    const defs = km.default; const ids = defs.map((d) => d.id);
    ok(defs.length === 16 && ids.every((i) => i.startsWith('md_')), '16 md_ defs', ids.length);
    for (const t of ['md_goal_zone', 'md_score_zone', 'md_spawner', 'md_producer', 'md_seller', 'md_upgrade_station', 'md_capture_point', 'md_bumper_scorer', 'md_hud_counter', 'md_hud_checklist', 'md_hud_timer', 'md_hud_bar', 'md_hud_message', 'md_hud_icon_row'])
      ok(E.registry.getDef(t)?.kit === 'mode' || E.registry.getDef(t), 'registry has ' + t);
    for (const t of ['onScore', 'onRoundEnd', 'onSpotted', 'onBeatPress']) ok(!!vocab.TRIGGERS[t] && vocab.ALL_TRIGGERS.includes(t), 'trigger ' + t);
    for (const a of ['addScore', 'setRound', 'endGame']) ok(!!actions.ACTIONS[a] && vocab.ALL_ACTIONS.includes(a), 'action ' + a);
    const show = km.modeShowcase(); ok(show.length === 4, 'four showcases');
    for (const L of show) { const unknown = L.parts.filter((p) => !E.registry.getDef(p.type)).map((p) => p.type); ok(!unknown.length, 'showcase parts exist: ' + L.name, unknown.join()); ok(head.normMode(L.ext.mode).on, 'showcase has a mode: ' + L.name); }
    const GP = await head.modeGameProject(); const g = head.modeArcadeGame();
    ok(g && Object.keys(g.levels).length === 4 && GP.validateGame(g).ok !== false, 'Mode Arcade game validates', JSON.stringify(GP.validateGame(g).errors || '').slice(0, 120));
  }

  // ------------------------------------------------------------------ 2. rules
  if (!ONLY || ONLY === 'rules') {
    { // score target + onScore rule + combo multiplier + gate
      const { w, inp, M } = await world(lvl({ win: 'score', target: 12, combo: { on: true, window: 2, max: 3 } }, [{ type: 'goal_star', pos: [0, 1, 5] }],
        { rules: [{ id: 'r1', when: { on: 'onScore' }, then: [{ do: 'addVar', var: 'Hits', value: 1 }] }] }));
      ok(M && M.state === 'play', 'mode plays at once without count-in', M?.state);
      M.addScore(1); tick(w, inp, 3); M.addScore(1); tick(w, inp, 3); M.addScore(1);
      ok(M.score() === 6, 'combo: 1 + 2 + 3', M.score());
      tick(w, inp, 3); ok(w.ctx.rules.vars.get('Hits') === 3, 'onScore fires per score', w.ctx.rules.vars.get('Hits'));
      tick(w, inp, 150); ok(M.V.get('Combo') === 0, 'combo breaks after its window');
      ok(w.ctx.game.win() === false && M.state === 'play', 'goal star does not win a score game early');
      M.addScore(3); tick(w, inp, 2); M.addScore(3); tick(w, inp, 2);
      ok(M.state === 'over' && M.result.won && M.score() >= 12, 'score target wins', M.score());
    }
    { // versus + sudden death
      const { w, inp, M } = await world(lvl({ win: 'versus', time: 3, sudden: true }));
      M.addScore(1); M.addScore(1, { team: 'rival' }); tick(w, inp, 60 * 3.2);
      ok(M.state === 'play' && M.sudden, 'tie at time up: sudden death');
      M.addScore(1, { team: 'rival' }); tick(w, inp, 2);
      ok(M.state === 'over' && !M.result.won, 'sudden death: rival point loses');
    }
    { // best of 3 rounds + onRoundEnd + setRound
      const { w, inp, M } = await world(lvl({ win: 'versus', target: 2, rounds: 3, countIn: false }, [], { rules: [{ id: 'r', when: { on: 'onRoundEnd' }, then: [{ do: 'addVar', var: 'Ends', value: 1 }], once: false }] }));
      M.addScore(2); tick(w, inp, 2); ok(M.state === 'roundEnd' && M.wins.player === 1, 'round 1 won');
      tick(w, inp, 60 * 3.5); ok(M.round === 2 && M.running && M.score() === 0, 'round 2 starts fresh', M.round + ' ' + M.state);
      M.addScore(2, { team: 'rival' }); tick(w, inp, 60 * 3.5); M.addScore(2); tick(w, inp, 2);
      ok(M.state === 'over' && M.result.won && M.result.wins.player === 2 && M.result.wins.rival === 1, 'best of 3: 2-1', JSON.stringify(M.result.wins));
      ok(w.ctx.rules.vars.get('Ends') >= 2, 'onRoundEnd fired', w.ctx.rules.vars.get('Ends'));
    }
    { // lives
      const { w, inp, M } = await world(lvl({ win: 'survive', time: 60, lives: 2 }));
      w.ctx.events.emit('playerDied', {}); tick(w, inp, 2); ok(M.V.get('Lives') === 1 && M.running, 'a death costs a life');
      w.ctx.events.emit('playerDied', {}); tick(w, inp, 2); ok(M.state === 'over' && !M.result.won, 'out of lives loses');
    }
    { // survive: time up wins
      const { w, inp, M } = await world(lvl({ win: 'survive', time: 2 }));
      tick(w, inp, 60 * 2.3); ok(M.state === 'over' && M.result.won && M.result.reason === 'You survived!', 'survive the clock wins');
    }
    { // collect + time limit
      const { w, inp, M } = await world(lvl({ win: 'collect', what: 'coin', target: 3, time: 30 }));
      w.ctx.events.emit('coin', { added: 2 }); tick(w, inp, 2); ok(M.running, '2 of 3 coins');
      w.ctx.events.emit('coin', { added: 1 }); tick(w, inp, 2); ok(M.state === 'over' && M.result.won, 'collect N wins');
      const b = await world(lvl({ win: 'collect', target: 3, time: 1 })); tick(b.w, b.inp, 80); ok(b.M.state === 'over' && !b.M.result.won, 'collect: time up loses');
    }
    { // reach the goal (Finish Zone) + goal star routed
      const { w, inp, M, p } = await world(lvl({ win: 'goal' }, [{ type: 'md_goal_zone', pos: [0, 1, 6], props: { width: 4, depth: 4 } }]));
      p.pos.set(0, 1.1, 6); tick(w, inp, 3); ok(M.state === 'over' && M.result.won, 'Finish Zone wins');
      const b = await world(lvl({ win: 'goal' }, [{ type: 'goal_star', pos: [0, 1, 5] }])); b.w.ctx.game.win(); b.tick?.(); tick(b.w, b.inp, 2);
      ok(b.M.state === 'over' && b.M.result.won, 'goal star counts as the goal');
    }
    { // last one standing
      const { w, inp, M } = await world(lvl({ win: 'last' }, [{ type: 'enemy_walker', pos: [6, 1, 6] }, { type: 'enemy_walker', pos: [-6, 1, 6] }]));
      tick(w, inp, 20); ok(M.running, 'two enemies: still playing');
      const foes = w.ctx.entities.filter(M.isFoe); ok(foes.length === 2, 'isFoe sees the two enemies (and not mode parts)', foes.length);
      foes.forEach((e) => e.die('poof')); tick(w, inp, 40);
      ok(M.state === 'over' && M.result.won && M.V.get('Defeated') === 2, 'every enemy defeated wins', M.V.get('Defeated'));
    }
    { // protect the Core
      const { w, inp, M } = await world(lvl({ win: 'survive', time: 120, protect: true }, [{ type: 'md_guard_target', pos: [0, 1, 4], props: { hp: 3, chip: 0.5 } }, { type: 'enemy_walker', pos: [1.2, 1, 4], props: { chase: false, patrol: 0 } }]));
      tick(w, inp, 60 * 4); ok(M.state === 'over' && !M.result.won && /Core/.test(M.result.reason), 'an enemy at the Core wears it down', M.result?.reason + ' hp ' + M.V.get('CoreHP'));
    }
    { // spotted
      const { w, inp, M } = await world(lvl({ win: 'goal', spotted: 'fail' }, [], { rules: [{ id: 'r', when: { on: 'onSpotted' }, then: [{ do: 'addVar', var: 'Seen', value: 1 }] }] }));
      w.ctx.events.emit('stealth', { entity: { part: { props: { name: 'Owl' } } }, state: 'alert', prev: 'suspicious' }); tick(w, inp, 2);
      ok(M.state === 'over' && !M.result.won && w.ctx.rules.vars.get('Seen') === 1, 'spotted = fail; onSpotted fired');
    }
    { // beat judge + onBeatPress rule + addScore action
      const { w, inp, M } = await world(lvl({ win: 'best', time: 60, beat: { on: true, key: 'attack' } }, [], { settings: { bpm: 120 }, rules: [{ id: 'r', when: { on: 'onBeatPress', item: 'perfect' }, then: [{ do: 'addScore', value: 4 }], once: false }] }));
      const B = w.ctx.beat || (await import('../../src/systems/music.js')).beatClock(w.ctx); ok(!!B, 'beat clock present');
      if (B) {
        const t0 = w.ctx.time; const at = (frac) => { w.ctx.time = B.timeOf(Math.ceil(B.beats) + 4 + frac); return M.judgeBeat().grade; };
        ok(at(0.02) === 'perfect', 'on the beat = perfect'); ok(at(0.5) === 'miss', 'half a beat off = miss'); ok(at(-0.2) === 'good', 'a bit early = good', B.bpm);
        w.ctx.time = t0;
        tick(w, inp, 3); ok(M.score() === 4, 'onBeatPress perfect -> addScore 4', M.score());

      }
    }
    { // endGame action from a rule
      const { w, inp, M } = await world(lvl({ win: 'none' }, [], { rules: [{ id: 'r', when: { on: 'timer', value: 1 }, then: [{ do: 'endGame', value: 'lose', text: 'Boom' }] }] }));
      tick(w, inp, 80); ok(M.state === 'over' && !M.result.won && M.result.reason === 'Boom', 'endGame lose from a rule', M.result?.reason);
    }
    { // count-in holds the hero, then plays
      const { w, inp, M } = await world(lvl({ win: 'survive', time: 30, countIn: true }));
      ok(M.state === 'intro', 'count-in first'); tick(w, inp, 60 * 2.8); ok(M.running && M.clock < 0.5, 'then play');
    }
    { // Score Zone net (ball) + pad (hero) + ball goes home
      const { w, inp, M, p } = await world(lvl({ win: 'score', target: 50 }, [{ type: 'md_score_zone', pos: [0, 1, 10], props: { shape: 'net', width: 6, height: 3, points: 1 } }, { type: 'md_score_zone', pos: [-8, 1, 0], props: { shape: 'pad', width: 3, accepts: 'hero', points: 2 } }, { id: 'ball', type: 'sport_ball', pos: [0, 1.4, 4] }]));
      const ball = w.ctx.entities.find((e) => e.part?.id === 'ball'); ok(!!ball, 'ball exists');
      if (ball) { ball.pos.set(0, 1.5, 11.5); if (ball.body) ball.body.vel.set(0, 0, 0); tick(w, inp, 3); ok(M.score() === 1, 'ball in the net scores 1', M.score()); tick(w, inp, 90); ok(ball.pos.distanceTo(new E.THREE.Vector3(0, 1.4, 4)) < 1.5, 'scored ball flies home', ball.pos.toArray().map((v) => v.toFixed(1)).join()); }
      p.pos.set(-8, 1.1, 0); tick(w, inp, 3); ok(M.score() === 3, 'hero on the pad scores 2', M.score());
    }
    { // Capture Point ticks points while owned
      const { w, inp, M, p } = await world(lvl({ win: 'best', time: 60 }, [{ type: 'md_capture_point', pos: [0, 1, 0], props: { radius: 3, time: 1, points: 2 } }]));
      p.pos.set(0, 1.1, 0); tick(w, inp, 60 * 4); ok(M.score() >= 4 && M.score() <= 8, 'captured ring ticks points', M.score());
    }
    { // Wave Spawner: cap, ramp, loop, march toward the Core
      const { w, inp, M } = await world(lvl({ win: 'survive', time: 300 }, [{ type: 'md_guard_target', pos: [0, 1, 0], props: { hp: 999 } }, { type: 'md_spawner', pos: [0, 1, 16], yaw: 180, props: { waves: 'enemy_walker*4', cap: 2, ramp: 0.5, loop: true, rest: 1, interval: 0.3 } }]));
      const sp = M.spawnerList()[0]; let maxOut = 0;
      tick(w, inp, 60 * 5, () => { maxOut = Math.max(maxOut, w.ctx.entities.filter(M.isFoe).length); });
      ok(maxOut === 2, 'cap: at most 2 out at once', maxOut);
      const near = w.ctx.entities.filter(M.isFoe).filter((e) => e.pos.distanceTo(new E.THREE.Vector3(0, 1, 0)) < 8).length; ok(near >= 1, 'spawned enemies march toward the Core', near);
      let killed = 0; for (let k = 0; k < 40 && sp.waveNo < 2; k++) { for (const e of w.ctx.entities.filter(M.isFoe)) { e.die('poof'); killed++; } tick(w, inp, 30); }
      ok(sp.waveNo === 2 && killed === 4, 'wave 1 = 4 enemies, then wave 2', sp.waveNo + ' ' + killed);
      ok(sp._spawnList().length === 6, 'ramp 0.5: wave 2 has 6', sp._spawnList().length);
    }
  }

  // ------------------------------------------------------------------ 3. showcase sims
  if (!ONLY || ONLY === 'sims') {
    const show = km.modeShowcase();
    // arena: a defender bot near the Core stomps one enemy within `reach` every `react` seconds
    async function arena(react, reach, idle = false) {
      const { w, inp, M, p } = await world(show[0]); let cd = 0;
      for (let i = 0; i < 60 * 130 && M.state !== 'over'; i++) {
        tick(w, inp, 1); if (!M.running || idle) continue; cd -= DT;
        const core = [...M.guards][0]; const tgt = w.ctx.entities.filter(M.isFoe).filter((e) => e.pos.distanceTo(core.pos) < 9).sort((a, b) => a.pos.distanceTo(core.pos) - b.pos.distanceTo(core.pos))[0];
        if (!tgt || p.dead) continue; const d = tgt.pos.clone().sub(p.pos); d.y = 0; const L = d.length(); const want = cd <= 0 ? 0.5 : 2.6;
        if (L > want) p.pos.add(d.multiplyScalar(Math.min(L - want, 7 * DT) / L)); else if (L < 2.2 && cd > 0) p.pos.add(d.multiplyScalar(-(4 * DT) / L));
        if (L < reach && cd <= 0) { cd = react; tgt.die('poof'); }
      }
      return M.result ? { won: M.result.won, t: +M.result.time.toFixed(1), reason: M.result.reason, def: M.stats.defeated } : { won: null };
    }
    const aIdle = await arena(0, 0, true), aGood = await arena(1.2, 4), aSlow = await arena(2.5, 3);
    notes.push(['arena idle', JSON.stringify(aIdle)], ['arena 1.2s', JSON.stringify(aGood)], ['arena 2.5s', JSON.stringify(aSlow)]);
    ok(aIdle.won === false && aIdle.t > 8, 'arena: idle loses (not instantly)', JSON.stringify(aIdle));
    ok(aGood.won === true && aGood.def >= 40, 'arena: a steady defender survives 2:00', JSON.stringify(aGood));
    ok(aSlow.won === false && aSlow.t > 45, 'arena: a slow defender falls late', JSON.stringify(aSlow));
    // tycoon: walk (speed m/s) between patches, the stall and upgrade posts; buys the cheapest affordable upgrade before `buyUntil` s
    async function tycoon(speed, buyUntil) {
      const { w, inp, M, p } = await world(show[3]); const prods = [...M.producers], sell = [...M.entities].find((e) => e.isSeller), st = M.stations(); let goal = null;
      const pad = sell.pos.clone(); pad.z += 1.9;
      for (let i = 0; i < 60 * 370 && M.state !== 'over'; i++) {
        tick(w, inp, 1); if (!M.running) continue;
        const gold = M.V.get('Gold'); const carry = M.V.get('Berries') * 3 + M.V.get('Honey') * 9;
        if (!goal) {
          const up = M.clock < buyUntil ? st.filter((x) => x.level < x.maxLv && x.cost <= gold).sort((a, b) => a.cost - b.cost)[0] : null;
          if (up) goal = { k: 'st', e: up, at: up.pos, r: 1.7 }; else if (carry >= 30) goal = { k: 'sell', at: pad, r: 0.6 };
          else { const b = prods.slice().sort((x, y) => (y.stock * y.value - y.pos.distanceTo(p.pos)) - (x.stock * x.value - x.pos.distanceTo(p.pos)))[0]; goal = { k: 'pick', at: b.pos, r: 1.7 }; }
        }
        const d = goal.at.clone().sub(p.pos); d.y = 0; const L = d.length();
        if (L > goal.r) p.pos.add(d.multiplyScalar(Math.min(L, speed * DT) / L)); else { if (goal.k === 'st') goal.e.interact(); goal = null; }
      }
      return { won: M.result?.won ?? null, t: +(M.result?.time ?? 0).toFixed(0), gold: M.V.get('Gold'), earned: M.stats.earned, spent: M.stats.spent };
    }
    const tIdle = await tycoon(0, 0), tNoBuy = await tycoon(6, 0), tInvest = await tycoon(6, 200), tInvestSlow = await tycoon(4, 180);
    notes.push(['tycoon idle', JSON.stringify(tIdle)], ['tycoon never upgrades', JSON.stringify(tNoBuy)], ['tycoon invests', JSON.stringify(tInvest)], ['tycoon invests, slower', JSON.stringify(tInvestSlow)]);
    ok(tIdle.won === false && tIdle.gold === 0, 'tycoon: idle earns nothing and loses');
    ok(tNoBuy.won === false && tNoBuy.gold > 300, 'tycoon: never upgrading falls short (but close)', JSON.stringify(tNoBuy));
    ok(tInvest.won === true && tInvest.t > 180 && tInvest.spent > 0, 'tycoon: investing early wins, not too fast', JSON.stringify(tInvest));
    ok(tInvestSlow.won === true, 'tycoon: a slower investor still wins', JSON.stringify(tInvestSlow));
    // score attack: run from bumper to bumper (speed m/s, pause s between)
    async function attack(speed, pause, beat) {
      const { w, inp, M, p } = await world(show[2]); const bumps = [...M.entities].filter((e) => e.constructor.name === 'BumperScorer'); let last = null, prev = null, wait = 0;
      for (let i = 0; i < 60 * 100 && M.state !== 'over'; i++) {
        tick(w, inp, 1, () => { if (beat && i % 32 === 0) inp.attack.pressed = true; });
        if (!M.running) continue; if (wait > 0) { wait -= DT; continue; } if (!p.grounded) continue;
        const tg = bumps.filter((b) => b !== last && b !== prev).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
        const d = tg.pos.clone().add(new E.THREE.Vector3(Math.sin(i * 0.37) * 0.35, 0, Math.cos(i * 0.53) * 0.35)).sub(p.pos); d.y = 0; const L = d.length(); if (L > 0.3) p.pos.add(d.multiplyScalar(Math.min(L, speed * DT) / L)); if (tg.flash > 0) { prev = last; last = tg; wait = pause; }
      }
      return { score: M.result?.score ?? -1, medal: M.result?.medal ?? null, combo: M.stats.bestCombo, beats: M.stats.beats };
    }
    const sIdle = await attack(0.001, 99), sFast = await attack(7, 0, true), sMid = await attack(5, 0.6), sSlow = await attack(3.5, 1.5);
    notes.push(['attack idle', JSON.stringify(sIdle)], ['attack fast + beat', JSON.stringify(sFast)], ['attack medium', JSON.stringify(sMid)], ['attack slow', JSON.stringify(sSlow)]);
    const med = show[2].ext.mode.medals;
    ok(sIdle.score < med[0], 'score attack: idle gets no medal', sIdle.score);
    ok(sFast.score >= med[2], 'score attack: fast play with beats earns gold', JSON.stringify(sFast));
    ok(sSlow.score >= med[0] * 0.5 && sSlow.score < med[1], 'score attack: slow play gets bronze at best', JSON.stringify(sSlow));
    ok(sMid.score >= med[1] && sMid.score < med[2], 'score attack: medium play earns silver', sMid.score); ok(sFast.score > sMid.score && sMid.score > sSlow.score, 'score attack: skill orders the scores', [sFast.score, sMid.score, sSlow.score].join(' > '));
    // sports: a striker bot puts a ball in the net every `every` seconds (the hoop and pads are bonuses on top)
    async function sports(every) {
      const { w, inp, M } = await world(show[1]); const net = [...M.entities].find((e) => e.shape === 'net');
      const balls = w.ctx.entities.filter((e) => e.isProp && e.part?.type === 'sport_ball'); let n = 0;
      for (let i = 0; i < 60 * 155 && M.state !== 'over'; i++) {
        tick(w, inp, 1); if (!M.running || i % Math.round(every * 60)) continue;
        const b = balls[n++ % balls.length]; if (b._mdHome > 0) continue; b.pos.set(net.pos.x + (n % 2 ? -1.5 : 1.5), 1.6, net.pos.z + 1.2); if (b.body) b.body.vel.set(0, 0, 0);
      }
      return { won: M.result?.won ?? null, t: +(M.result?.time ?? 0).toFixed(0), score: M.result?.score ?? -1, goals: M.stats.goals };
    }
    const g5 = await sports(5), g12 = await sports(12), g20 = await sports(20);
    notes.push(['sports goal / 5 s', JSON.stringify(g5)], ['sports goal / 12 s', JSON.stringify(g12)], ['sports goal / 20 s', JSON.stringify(g20)]);
    ok(g5.won === true && g5.t < 60, 'sports: quick goals chain combos and win early', JSON.stringify(g5));
    ok(g12.won === true && g12.t > 90, 'sports: a goal every 12 s wins near the end', JSON.stringify(g12));
    ok(g20.won === false, 'sports: a goal every 20 s is not enough', JSON.stringify(g20));
  }
} catch (e) { fails.push('crash: ' + (e?.stack || e)); }
S.restore();
const errs = S.errs.filter((e) => !/AudioContext|WebGL|localStorage/.test(e));
ok(errs.length === 0, 'no console errors', errs.slice(0, 3).join(' | ').slice(0, 300));
if (VERBOSE || fails.length) for (const [k, v] of notes) log('  ' + k.padEnd(34) + v);
finish({ name: 'k2_mode', status: fails.length ? 'FAIL' : 'PASS', summary: `${checks - fails.length}/${checks} checks`, offenders: fails });
