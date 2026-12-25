// k2_mode runtime: ctx.kits.mode (API in ./index.js). One service per World build (restart builds a fresh one). It owns the match flow
// (intro count-in -> play -> round end -> results), the score / rival / combo / lives / clock counters (rule vars through ctx.rules, never a
// second store), the win gate (ctx.game.setWinGate), and listens to the systems it unifies: objectives (goal checklist), stealth ('stealth'
// events -> onSpotted), the Beat Clock (onBeatPress), enemies ('enemyDied'), pickups ('coin' / 'star' / 'key'), the hero ('playerDied').
import * as THREE from 'three';
import { normMode, describeMode, fmtClock, isHudType } from '../../packs/heads/mode.js';
import { createModePart } from './parts.js';
import { createModeHud } from '../../ui/mode/hud.js';
import { openModeResults } from '../../ui/mode/results.js';
import { beatClock } from '../../systems/music.js';

const BEST_KEY = 'toybox.mode.best.v1';
const readBest = () => { try { return JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) || '{}') || {}; } catch (e) { return {}; } };
const writeBest = (o) => { try { globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify(o)); } catch (e) { /* storage refused */ } };
const INTRO = 2.6, ROUND_GAP = 3.2;

export function createMode(ctx, world) {
  const level = world?.level || ctx.level || {};
  const cfg = normMode(level.ext?.mode);
  if (cfg.lives > 0 && ctx.lives) cfg.lives = ctx.lives.base.lives; // the card's lives are the level's: one stock, counted by play/lives.js
  const parts = Array.isArray(level.parts) ? level.parts : [];
  const rulesOn = new Set((Array.isArray(level.ext?.rules) ? level.ext.rules : []).map((r) => r?.when?.on).filter(Boolean));
  const local = Object.create(null); // vars before ctx.rules exists (first substep) / headless without rules
  const V = {
    get: (n) => { const R = ctx.rules?.vars; return R ? R.get(n) : +local[n] || 0; },
    set: (n, v) => { const R = ctx.rules?.vars; if (R) return R.set(n, v); local[n] = +v || 0; return local[n]; },
    add: (n, d) => V.set(n, V.get(n) + (+d || 0)),
    declare: (n, v = 0) => { const R = ctx.rules?.vars; if (R?.declare) R.declare(n, { value: v }); else if (!(n in local)) local[n] = v; },
  };
  const sound = (n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
  const burst = (k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
  const toast = (s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
  const fire = (trig, payload) => { try { ctx.rules?.fire?.(trig, payload); } catch (e) { console.error('[mode] rule', trig, e); } };
  const lname = String(level.name || 'level');

  const M = {
    id: 'mode', ctx, world, cfg, V,
    state: 'boot', t: 0, clock: 0, round: 1, wins: { player: 0, rival: 0 }, rounds: [], get lives() { return ctx.lives?.left ?? 0; }, sudden: false, result: null,
    combo: { n: 0, last: -99, best: 0 }, wave: 0,
    stats: { points: 0, rival: 0, goals: 0, defeated: 0, spotted: 0, collected: 0, beats: { perfect: 0, good: 0, miss: 0 }, bestCombo: 0, earned: 0, spent: 0 },
    entities: new Set(), spawners: new Set(), captures: new Set(), guards: new Set(), producers: new Set(), hudParts: new Set(),
    hasHudParts: parts.some((p) => isHudType(p?.type)),
    showsLives: parts.some((p) => isHudType(p?.type) && (p.props?.var ?? (p.type === 'md_hud_icon_row' ? 'Lives' : '')) === 'Lives'), // the maker's own counter takes the place of the one in the corner
    scoring: parts.some((p) => /^md_(score_zone|bumper_scorer|capture_point|seller)$/.test(p?.type)) || ['score', 'best', 'versus'].includes(cfg.win) || JSON.stringify(level.ext?.rules || []).includes('"addScore"'),
    usesRival: cfg.win === 'versus' || parts.some((p) => p?.props?.team === 'rival' || p?.props?.start === 'rival'),
    hud: null, _init: false, _offs: [], _lastBeatT: -9, _spotGrace: 0, _lastCheck: 0, _timeShown: null,
    get running() { return M.state === 'play' || M.state === 'free'; },
    get over() { return M.state === 'over'; },
    get timeLeft() { return cfg.time > 0 ? Math.max(0, cfg.time - M.clock) : null; },
    describe: () => describeMode(cfg),
    card: () => cfg,
    // ------------------------------------------------------------------ parts
    create(part, c) { return createModePart(part, c || ctx, M); },
    add(e) { M.entities.add(e); }, remove(e) { M.entities.delete(e); for (const s of [M.spawners, M.captures, M.guards, M.producers, M.hudParts]) s.delete(e); },
    spawnerList: () => [...M.spawners], stations: () => [...M.entities].filter((e) => e.isStation || e._mdRole),
    // W4K adoption hook: franchise producers / sellers / upgrade stations (def.modeRole) join the station list, the product counters
    // and the results card
    adopted: new Map(),
    adopt(e, role) {
      role = role || e?.def?.modeRole || e?.modeRole; if (!e || !['producer', 'seller', 'upgrade'].includes(role) || M.adopted.has(e)) return false;
      M.adopted.set(e, role); e._mdRole = role; M.entities.add(e);
      if (role === 'producer') { M.producers.add(e); if (M._init) { const pi = prodInfo(e); if (pi) V.declare(pi.name, 0); } }
      return true;
    },
    unadopt(e) { if (!M.adopted.has(e)) return false; M.adopted.delete(e); M.remove(e); return true; },
    // ------------------------------------------------------------------ score + combo
    score: (team = 'player') => V.get(team === 'rival' ? cfg.rivalVar : cfg.scoreVar),
    setScore(n, team = 'player') { V.set(team === 'rival' ? cfg.rivalVar : cfg.scoreVar, n); },
    comboHit() {
      const c = M.combo, now = ctx.time || 0;
      c.n = now - c.last <= cfg.combo.window ? c.n + 1 : 1; c.last = now; if (c.n > c.best) c.best = c.n;
      V.set('Combo', c.n); if (c.n > M.stats.bestCombo) M.stats.bestCombo = c.n;
      if (c.n >= 2) M.hud?.pop(`COMBO x${Math.min(cfg.combo.max, c.n)}`, '#ff9a2e');
      return Math.min(cfg.combo.max, c.n);
    },
    comboBreak() { if (M.combo.n) { M.combo.n = 0; V.set('Combo', 0); } },
    // n points to a team (rule action addScore, zones, bumpers, captures, sellers). o: {team, source (entity | name), entity, pos, noCombo, quiet}
    addScore(n, o = {}) {
      n = +n; if (!Number.isFinite(n) || !n) return 0;
      if (!(M.running || M.state === 'boot')) return 0; // intro / round break / results: nothing counts
      const team = o.team === 'rival' ? 'rival' : 'player';
      let pts = n;
      if (team === 'player' && n > 0 && cfg.combo.on && !o.noCombo) pts = Math.round(n * M.comboHit());
      const vn = team === 'rival' ? cfg.rivalVar : cfg.scoreVar;
      M._adding = true; try { V.add(vn, pts); } finally { M._adding = false; }
      if (pts > 0) { if (team === 'player') M.stats.points += pts; else M.stats.rival += pts; }
      const src = o.source && typeof o.source === 'object' ? o.source : o.entity || null;
      const name = (src && (src.mdName?.() || src.part?.props?.name)) || (typeof o.source === 'string' ? o.source : '') || team;
      if (pts > 0 && !o.quiet) { M.hud?.scorePop(team, pts, o.pos || src?.pos || null); }
      fire('onScore', { entity: src && src.part ? src : undefined, group: name, groups: [name, team, src?.part?.type].filter(Boolean), team, points: pts });
      M.checkScore(team);
      return pts;
    },
    checkScore(team) {
      if (!M.running || !cfg.on) return;
      const me = M.score('player'), them = M.score('rival');
      if (M.sudden && me !== them) { M.endRound(me > them, me > them ? 'Sudden death: you scored!' : 'Sudden death: the rival scored'); return; }
      if (cfg.win === 'score' && me >= cfg.target) M.endRound(true, `${cfg.target} points!`);
      else if (cfg.win === 'versus' && (raw().target != null || !cfg.time)) { if (me >= cfg.target) M.endRound(true, `First to ${cfg.target}!`); else if (them >= cfg.target) M.endRound(false, `The rival reached ${cfg.target}`); }
    },
    // ------------------------------------------------------------------ rounds / end
    setRound(n) {
      n = Math.max(1, Math.round(+n || 1)); if (n === M.round) return;
      M.round = n; V.set('Round', n); M._resetRound(); M._nextRound(`Round ${n}`);
    },
    reachGoal(src) { if (!M.running) return false; if (cfg.win === 'goal') { M.endRound(true, 'You made it!'); return true; } return false; },
    guardDown(g) { if (cfg.protect && M.running) M.endRound(false, `${g.mdName?.() || 'The Core'} fell!`); },
    loseLife(reason) {
      if (!M.running || !ctx.lives?.lose(1, reason)) return;
      M.comboBreak();
    },
    endRound(won, reason) {
      if (!M.running && M.state !== 'boot') return;
      if (cfg.rounds <= 1) { M.finish(won, reason); return; }
      if (won === true) M.wins.player++; else if (won === false) M.wins.rival++;
      M.rounds.push({ round: M.round, won, reason, score: M.score('player'), rival: M.score('rival'), time: M.clock });
      fire('onRoundEnd', { round: M.round, n: M.round, won: !!won, value: won ? 'win' : won === false ? 'lose' : 'draw' });
      const need = Math.ceil(cfg.rounds / 2);
      if (M.wins.player >= need || M.wins.rival >= need || M.rounds.length >= cfg.rounds + 2) { M.finish(M.wins.player > M.wins.rival, M.wins.player > M.wins.rival ? `Won ${M.wins.player}-${M.wins.rival}` : `Lost ${M.wins.player}-${M.wins.rival}`); return; }
      M.state = 'roundEnd'; M.t = 0; M._hold(true);
      M.hud?.banner(won ? 'Round won!' : won === false ? 'Round lost' : 'Draw!', `${reason || ''}  ·  You ${M.wins.player} - ${M.wins.rival} Rival`, won ? '#52d06a' : won === false ? '#ff5d73' : '#c9d3ee', ROUND_GAP - 0.4);
      sound(won ? 'cheer' : 'whistle');
    },
    finish(won, reason) {
      if (M.state === 'over') return;
      if (cfg.rounds <= 1) fire('onRoundEnd', { round: M.round, n: M.round, won: !!won, value: won ? 'win' : 'lose' });
      M.state = 'over'; M.t = 0; M._hold(true);
      const sc = M.score('player'); const medal = cfg.win === 'best' ? (sc >= cfg.medals[2] ? 'gold' : sc >= cfg.medals[1] ? 'silver' : sc >= cfg.medals[0] ? 'bronze' : null) : null;
      if (cfg.win === 'best') won = !!medal;
      const bests = ctx.save?.active ? (ctx.save.data.modeBest ||= {}) : readBest(); const key = lname + '|' + cfg.win; const prev = +bests[key] || 0; const newBest = M.scoring && sc > prev; if (newBest) { bests[key] = sc; if (ctx.save?.active) ctx.save.commit(); else writeBest(bests); }
      M.result = { won: !!won, reason: reason || (won ? 'You win!' : 'Game over'), score: sc, rival: M.score('rival'), time: M.clock, round: M.round, wins: { ...M.wins }, rounds: M.rounds.slice(), medal, best: Math.max(prev, sc), newBest, stats: { ...M.stats, beats: { ...M.stats.beats }, stations: stationRows() }, lives: M.lives };
      try { ctx.events?.emit?.('mode', { over: true, ...M.result }); } catch (e) {}
      sound(won ? 'win' : 'die', { volume: 0.8 });
      if (won) { try { const p = ctx.player?.pos; if (p) burst('confetti', new THREE.Vector3(p.x, p.y + 2, p.z), { count: 60 }); } catch (e) {} }
      if (cfg.results && M.hud) { M.hud.over(M.result); M._res = openModeResults(ctx, M, { onContinue: () => M.proceed(), onRetry: () => M.retry(), onQuit: () => M.quit() }); }
      if (!M._res) { if (won) M.proceed(); }
    },
    endGame(win, text) { if (M.state === 'over') return; if (M.state === 'boot') M._start(); M.finish(!!win, text); },
    proceed() { if (M._proceeded) return; M._proceeded = true; M._close(); M._hold(false); M._allow = true; try { ctx.game?.win?.({ force: true }); } catch (e) { console.error('[mode] win', e); } M._allow = false; },
    retry() { M._close(); try { const h = ctx.hud?.handlers; if (h?.onRestart) h.onRestart(); else world?.restart?.(); } catch (e) { console.error('[mode] retry', e); } },
    quit() { M._close(); try { ctx.hud?.handlers?.onExit?.(); } catch (e) {} },
    _close() { try { M._res?.close?.(); } catch (e) {} M._res = null; },
    _hold(on) { const p = ctx.player; if (!p?.hold) return; try { if (on) { if (!p.isHeldBy?.('mode')) p.hold('mode', { hide: false }); } else p.release('mode'); } catch (e) {} },
    // ------------------------------------------------------------------ beat presses
    judgeBeat() {
      const B = ctx.beat || beatClock(ctx); if (!B) return null;
      const beats = B.beats, bpm = B.bpm || 120; const off = ((beats - Math.round(beats)) * 60) / bpm; const a = Math.abs(off);
      const grade = a <= cfg.beat.perfect ? 'perfect' : a <= cfg.beat.good ? 'good' : 'miss';
      M.stats.beats[grade]++;
      M.hud?.beatPop(grade, off);
      if (grade === 'miss' && cfg.beat.on && cfg.combo.on) M.comboBreak();
      fire('onBeatPress', { grade, item: grade, offset: off, value: grade });
      return { grade, offset: off };
    },
    // ------------------------------------------------------------------ flow
    _start() {
      M._init = true;
      V.declare(cfg.scoreVar, 0); if (M.usesRival) V.declare(cfg.rivalVar, 0);
      if (ctx.lives?.limited) { ctx.rules?.vars?.declare?.('Lives', { value: M.lives, tries: true }); V.set('Lives', M.lives); } if (cfg.rounds > 1) V.set('Round', 1); if (cfg.combo.on) V.declare('Combo', 0);
      V.declare('Defeated', 0); V.declare('Wave', 0); if (cfg.time > 0) V.set('Time', cfg.time); else V.declare('Time', 0);
      if (cfg.currency !== cfg.scoreVar && M.producers.size) V.declare(cfg.currency, 0);
      for (const g of M.guards) g.declare?.();
      for (const e of ctx.entities || []) if (e?.def?.modeRole) M.adopt(e);
      for (const p of M.producers) { const pi = prodInfo(p); if (pi) V.declare(pi.name, 0); }
      M._gate(); M._listen();
      try { M.hud = createModeHud(ctx, M); } catch (e) { console.error('[mode] hud', e); M.hud = null; }
      if (cfg.on && cfg.countIn) M._toIntro(cfg.rounds > 1 ? 'Round 1' : (cfg.title || level.name || 'Ready?')); else M._toPlay();
    },
    _toIntro(title) { M.state = 'intro'; M.t = 0; M._hold(true); M._cd = null; M.hud?.banner(title, describeMode(cfg), '#ffd23f', INTRO - 0.3); },
    _nextRound(title) { if (cfg.countIn) M._toIntro(title); else { M._toPlay(); M.hud?.banner(title, '', '#ffd23f', 1.4); } },
    _toPlay() { M.state = cfg.on ? 'play' : 'free'; M.t = 0; M._hold(false); for (const s of M.spawners) s.onModeStart?.(); },
    _resetRound() {
      ctx.lives?.nextRound(); if (ctx.lives?.limited) V.set('Lives', M.lives);
      M.clock = 0; M.sudden = false; M.combo.n = 0; M.combo.last = -99; V.set(cfg.scoreVar, 0); if (M.usesRival) V.set(cfg.rivalVar, 0); if (cfg.combo.on) V.set('Combo', 0); if (cfg.time > 0) V.set('Time', cfg.time);
      for (const e of M.entities) { try { e.resetRound?.(); } catch (err) { console.error('[mode] reset', err); } }
      const p = ctx.player, sp = world?.spawnPoint;
      if (p && sp) { try { p.respawn?.(sp.pos.clone(), sp.yaw); } catch (e) {} }
    },
    _timeUp() {
      const me = M.score('player'), them = M.score('rival');
      switch (cfg.win) {
        case 'survive': M.endRound(true, 'You survived!'); break;
        case 'best': M.finish(true, "Time's up!"); break;
        case 'none': M.finish(true, "Time's up!"); break;
        case 'versus':
          if (me !== them) M.endRound(me > them, me > them ? 'You outscored the rival!' : 'The rival scored more');
          else if (cfg.sudden) { M.sudden = true; M.hud?.banner('Sudden death!', 'Next point wins', '#ff4d5a', 2); sound('whistle'); }
          else M.endRound(null, 'A tie');
          break;
        default: M.endRound(false, "Time's up!");
      }
    },
    _checkLast() {
      if (cfg.win !== 'last' || !M.running) return;
      let alive = 0; for (const e of ctx.entities || []) if (isFoe(e)) alive++;
      const pending = [...M.spawners].some((s) => !s.done);
      if (alive > 0 || pending) { M._hadFoes = true; return; }
      if (M._hadFoes) M.endRound(true, 'Every enemy defeated!');
    },
    // the win gate: the goal star (win()) and forced wins (rules 'win', objectives done) go through the mode
    _gate() {
      const g = ctx.game; if (!g || typeof g.setWinGate !== 'function') return;
      const gate = (opts) => {
        if (M._allow || !cfg.on || cfg.win === 'classic') return undefined;
        const force = opts === true || !!opts?.force;
        if (M.state === 'over') return M.result?.won ? undefined : false;
        if (opts?.by === 'goals' && cfg.win !== 'goals') return false; // a finished checklist is only the win when the maker chose it as the win
        if (force) { M.endGame(true, cfg.win === 'goals' ? 'Every goal done!' : 'You win!'); return true; }
        if (cfg.win === 'goal') { M.reachGoal(null); return true; }
        if (cfg.win === 'goals') { const O = ctx.objectives; try { O?.report?.('reach_goal', { tag: opts?.tag ?? null }); } catch (e) {} if (O?.list?.length && !O.blocking) { M.endGame(true, 'Every goal done!'); return true; } }
        const now = ctx.time || 0; if (now - (M._gateToast ?? -9) > 2.5) { M._gateToast = now; toast('Not yet: ' + describeMode(cfg).split('.')[0]); }
        return false;
      };
      M._gateFn = gate; M._ungate = g.setWinGate(gate);
    },
    _listen() {
      const ev = ctx.events; if (!ev?.on) return;
      const on = (n, fn) => { const w = (...a) => { if (ctx.kits?.mode !== M) return; try { fn(...a); } catch (e) { console.error('[mode] ' + n, e); } }; const off = ev.on(n, w); M._offs.push(typeof off === 'function' ? off : () => ev.off?.(n, w)); };
      // the score target is re-checked whenever the score / rival var changes by any route (rule actions, franchise stations)
      on('lives', (p) => V.set('Lives', p.left));
      on('ruleVar', (p) => { if (M._adding || !p) return; if (p.name === 'Lives' && M.running && p.value !== M.lives) ctx.lives?.set(p.value); if (p.name === cfg.scoreVar) M.checkScore('player'); else if (M.usesRival && p.name === cfg.rivalVar) M.checkScore('rival'); });
      on('entitySpawned', (e) => { if (e?.def?.modeRole) M.adopt(e); });
      on('entityRemoved', (e) => { if (e && M.adopted.has(e)) M.unadopt(e); });
      on('playerDied', () => { M._spotGrace = 2; if (cfg.lives > 0) M.comboBreak(); });
      on('enemyDied', (p) => { const e = p?.entity; if (e && (e.isProp || e.isProjectile || e.friendly || e.isSummon)) return; M.stats.defeated++; V.add('Defeated', 1); });
      const got = (what, n = 1) => { if (cfg.win !== 'collect' || cfg.what !== what || !M.running) return; M.stats.collected += n; V.set('Collected', M.stats.collected); if (M.stats.collected >= cfg.target) M.endRound(true, `${cfg.target} collected!`); };
      on('coin', (p) => { const n = +p?.added || 0; if (n > 0) got('coin', n); });
      on('star', () => got('star')); on('key', (p) => { if ((p?.keys | 0) > (M._keys | 0)) got('key'); M._keys = p?.keys | 0; });
      on('stealth', (p) => {
        if (!p || p.state !== 'alert' || p.prev === 'alert') return;
        const g = p.entity?.part?.props?.name || p.entity?.def?.label || 'a guard';
        fire('onSpotted', { entity: p.entity, group: g, groups: [g, p.entity?.part?.type].filter(Boolean) });
        if (!M.running || M._spotGrace > 0) return;
        M.stats.spotted++; M._spotGrace = 2.5;
        if (cfg.spotted === 'fail') M.endRound(false, 'Spotted!');
        else if (cfg.spotted === 'life') { M.hud?.banner('Spotted!', '', '#ff4d5a', 1.2); try { ctx.player?.kill?.('spotted'); } catch (e) {} }
      });
    },
    // ------------------------------------------------------------------ system hooks
    update(dt) {
      if (ctx.kits?.mode !== M) return;
      if (!M._init) M._start();
      M.t += dt; if (M._spotGrace > 0) M._spotGrace -= dt;
      if (M.state === 'intro') {
        const left = INTRO - M.t; const n = Math.ceil(left / (INTRO / 3));
        if (left <= 1.6) { const k = Math.max(1, Math.ceil(left / 0.55)); if (k !== M._cd) { M._cd = k; M.hud?.count(k); sound('ui', { pitch: 1 + (3 - k) * 0.15 }); } }
        if (M.t >= INTRO) { M.hud?.count('GO!'); sound('whistle'); M._toPlay(); }
        void n; return;
      }
      if (M.state === 'roundEnd') { if (M.t >= ROUND_GAP) { M.round++; V.set('Round', M.round); M._resetRound(); M._nextRound(`Round ${M.round}`); } return; }
      if (!M.running) return;
      M.clock += dt;
      if (cfg.combo.on && M.combo.n && (ctx.time || 0) - M.combo.last > cfg.combo.window) M.comboBreak();
      // beat presses (only when the card asks for them or a rule listens)
      if (cfg.beat.on || rulesOn.has('onBeatPress')) {
        const b = ctx.input?.[cfg.beat.key];
        if (b?.pressed && (ctx.time || 0) - M._lastBeatT > 0.09 && !ctx.player?.dead) { M._lastBeatT = ctx.time || 0; M.judgeBeat(); }
      }
      // clock + Time counter (whole seconds)
      if (cfg.time > 0) {
        const left = cfg.time - M.clock; const show = Math.max(0, Math.ceil(left - 1e-6));
        if (show !== M._timeShown) { M._timeShown = show; V.set('Time', show); if (show <= 5 && show > 0 && !M.sudden) sound('ui', { pitch: 1.6, volume: 0.5 }); }
        if (left <= 0 && cfg.on && !M.sudden) { M._timeUp(); return; }
      } else { const s = Math.floor(M.clock); if (s !== M._timeShown) { M._timeShown = s; V.set('Time', s); } }
      let wv = 0; for (const s of M.spawners) wv = Math.max(wv, s.waveNo || 0); if (wv !== M.wave) { M.wave = wv; V.set('Wave', wv); }
      if ((M._lastCheck -= dt) <= 0) { M._lastCheck = 0.25; M._checkLast(); }
    },
    frameUpdate(dt) { if (ctx.kits?.mode !== M) return; try { M.hud?.frame(dt); } catch (e) { if (!M._hudErr) { M._hudErr = true; console.error('[mode hud]', e); } } },
    dispose() {
      for (const off of M._offs) { try { off(); } catch (e) {} } M._offs.length = 0;
      try { M._ungate?.(); } catch (e) {} M._ungate = null;
      M._close(); try { M.hud?.dispose(); } catch (e) {} M.hud = null; M._hold(false);
    },
  };
  const raw = () => level.ext?.mode || {};
  // a producer's product: md_producer (product / value) or an adopted franchise producer (modeProduct())
  function prodInfo(p) { if (p?.isProducer) return { name: p.product, value: p.value }; try { const r = p?.modeProduct?.(); if (r && r.name) return { name: String(r.name), value: +r.value || 0 }; } catch (e) {} return null; }
  M.prodInfo = prodInfo;
  // results rows of adopted franchise stations (modeStat() -> [label, text])
  function stationRows() { const out = []; for (const e of M.adopted.keys()) { try { const r = e.modeStat?.(); if (Array.isArray(r) && r.length >= 2 && r[1] !== '' && r[1] != null) out.push([String(r[0]), String(r[1])]); } catch (err) {} } return out.slice(0, 4); }
  function isFoe(e) { return !!e && !e.M && !e.isSpawner && e.alive !== false && !e.dead && !e.dying && !e.inactive && (e.isEnemy || e.def?.category === 'enemies') && !e.friendly && !e.isProjectile && !e.isProp && !e.isSummon && !e.def?.clockwork && !e.def?.structural; }
  M.isFoe = isFoe;
  ctx.rewind?.add({ name: 'mode', roots: [local], put: () => { if ('Lives' in local) local.Lives = M.lives; }, keep: () => null }); // lives that were lost stay lost
  try { ctx.registerSystem?.(M, { phase: 'pre', name: 'mode', pausable: true, builtin: true }); } catch (e) { console.error('[mode] registerSystem', e); }
  return M;
}
export { fmtClock };
