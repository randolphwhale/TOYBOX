// W6-06 Style meter (combo meter + style ranks). Runtime system attached by parts (style_judge / style_gate) through
// ensureStyle(ctx, owner, opts); released with releaseStyle(ctx, owner) (the last release disposes it).
//
// Feeds (all existing hooks, no shared-file edits):
//   * ctx.hitHooks post   -> player-owned hits on enemies (variety: weapon id / spell id / stomp / pound / dive / head)
//   * ctx.events 'enemyDied' (takedowns, air takedowns, multi-kills), 'score' (team player), 'spell' (cast tag for the
//     next hits), 'playerHurt' (drop a rank), 'playerDied' / 'respawn' (reset), 'sparks' (banked for the rank-up bonus)
//   * movement: player.state transitions polled each substep: double / triple jump, long jump (and long-jump chains),
//     back / side flip, wall jump chains, ledge grab, pound jump, dive roll, big air, air combos (several moves without
//     touching the ground), grind rail / zipline / rope swing rides (points per second + hop-off bonus), stomp chains.
// Rules: the meter holds for `hold` s (default 3) after the last gain, then drains. Repeating the same move or weapon is
// worth less; something different from the last one is worth more. Five ranks (D C B A S). On every rank-up the
// sparks earned during the combo are multiplied by the rank's multiplier (paid as bonus sparks, why 'style') plus a
// flat rank bonus. Taking damage drops one rank; dying resets.
//
// API: getStyle(ctx) -> sys | null.  sys.{points, rank, rankInfo, best, combo, mult, frac, holdLeft, gain(pts, label, o),
//      reset()}.  RANKS: [{id, name, color, at, mult, bonus}] (index 1..5; index 0 = no rank).
// Events: ctx.events.emit('style', {kind:'gain'|'rank'|'reset', label, pts, points, rank, rankId, rankName, color, up}).
import { styleHud } from '../ui/hud/style.js';

export const RANKS = [
  { id: '', name: '', color: '#9aa3b8', at: 0, mult: 1, bonus: 0 },
  { id: 'D', name: 'Dashing', color: '#6fd3ff', at: 60, mult: 1.2, bonus: 2 },
  { id: 'C', name: 'Cool', color: '#52d06a', at: 170, mult: 1.5, bonus: 4 },
  { id: 'B', name: 'Bold', color: '#ffd23f', at: 330, mult: 2, bonus: 8 },
  { id: 'A', name: 'Awesome', color: '#ff8a3d', at: 540, mult: 2.5, bonus: 14 },
  { id: 'S', name: 'Superstar', color: '#ff4dc4', at: 800, mult: 3, bonus: 25 },
];
export const MAX_POINTS = 1000;
export const rankOf = (pts) => { let r = 0; for (let i = 1; i < RANKS.length; i++) if (pts >= RANKS[i].at) r = i; return r; };

// movement moves: base points + label (plain 'jump' and 'fall' are worth nothing)
const MOVES = {
  jump2: [8, 'Double Jump'], jump3: [18, 'Triple Jump'], longjump: [14, 'Long Jump'], backflip: [15, 'Backflip'],
  sideflip: [15, 'Side Flip'], walljump: [12, 'Wall Jump'], ledge: [10, 'Ledge Grab'], poundjump: [13, 'Pound Jump'],
  rollout: [8, 'Dive Roll'], airjump: [6, 'Air Jump'], dive: [5, 'Dive'], climb: [4, 'Climb Up'],
};
const RIDES = { grind_rail: ['Grind!', 'Rail Hop'], zipline: ['Zipline!', 'Zip Drop'], swing_rope: ['Rope Swing!', 'Swing Launch'] };
const AIR = new Set(['jump', 'jump2', 'jump3', 'airjump', 'fall', 'longjump', 'backflip', 'sideflip', 'walljump', 'rollout', 'launched', 'glide', 'dive', 'wallslide', 'bounce', 'poundjump', 'pound', 'ledge', 'climb']);
const MELEE_KINDS = new Set(['stomp', 'pound', 'dive', 'head', 'crush', 'star', 'shell']);
const MULTI = ['', '', 'Double Takedown!', 'Triple Takedown!', 'Quad Takedown!', 'Mega Takedown!'];

const REG = new WeakMap();
export const getStyle = (ctx) => (ctx && REG.get(ctx)) || null;

export function ensureStyle(ctx, owner, opts = null) {
  if (!ctx) return null;
  let s = REG.get(ctx);
  if (!s) { s = createStyle(ctx); REG.set(ctx, s); }
  if (owner) s.owners.add(owner);
  if (opts) s.configure(opts);
  return s;
}
export function releaseStyle(ctx, owner) {
  const s = ctx && REG.get(ctx); if (!s) return;
  s.owners.delete(owner);
  if (!s.owners.size) { s.dispose(); REG.delete(ctx); }
}

function createStyle(ctx) {
  const hud = styleHud();
  const offs = [];
  const on = (name, fn) => { try { const off = ctx.events?.on?.(name, fn); if (off) offs.push(off); } catch (e) {} };
  const emit = (p) => { try { ctx.events?.emit?.('style', p); } catch (e) {} };
  const play = (n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
  const fx = (k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
  const now = () => ctx.time ?? 0;

  const S = {
    owners: new Set(), points: 0, rank: 0, best: 0, combo: 0, holdLeft: 0, comboSparks: 0, comboMax: 0,
    cfg: { hold: 3, gain: 1, movement: true, combat: true, sparks: true, hud: true },
    get rankInfo() { return RANKS[S.rank]; },
    get mult() { return RANKS[S.rank].mult; },
    get frac() { const r = S.rank, lo = RANKS[r].at, hi = r < 5 ? RANKS[r + 1].at : MAX_POINTS; return Math.max(0, Math.min(1, (S.points - lo) / Math.max(1, hi - lo))); },
    configure(o) {
      const c = S.cfg;
      if (Number.isFinite(+o.hold)) c.hold = Math.max(1, Math.min(10, +o.hold));
      if (Number.isFinite(+o.gain)) c.gain = Math.max(0.25, Math.min(4, +o.gain));
      for (const k of ['movement', 'combat', 'sparks', 'hud']) if (o[k] !== undefined) c[k] = !!o[k];
      if (!c.hud) hud.hide();
    },
    gain(pts, label, o = {}) {
      if (ctx.settings?.style === 'off') return 0;
      try { const lo = ctx.player?.loadout; if (lo?.activeRec && lo._traits?.(lo.activeRec)?.includes('crowdpleaser')) pts *= 1.5; } catch (e) {}
      pts = Math.round(pts * S.cfg.gain); if (!(pts > 0)) return 0;
      const before = S.rank;
      S.points = Math.min(MAX_POINTS, S.points + pts); S.holdLeft = S.cfg.hold; S.combo++;
      S.comboMax = Math.max(S.comboMax, S.combo);
      const r = rankOf(S.points);
      const info = RANKS[r];
      if (S.cfg.hud) hud.feed(label, pts, o.color || (o.move ? '#8fe3ff' : '#ffe27a'));
      emit({ kind: 'gain', label, pts, points: S.points, rank: r, rankId: info.id, rankName: info.name, color: info.color, move: !!o.move });
      if (r > before) setRank(r, true);
      return pts;
    },
    reset(silent) {
      if (S.points <= 0 && !S.rank) return;
      S.points = 0; S.holdLeft = 0; S.combo = 0; S.comboSparks = 0; const was = S.rank; S.rank = 0; S.payRank = 0;
      if (!silent) { emit({ kind: 'reset', rank: 0, prev: was }); if (S.cfg.hud) hud.drop(0); }
    },
    payRank: 0,
  };

  function setRank(r, up) {
    const prev = S.rank; S.rank = r; const info = RANKS[r];
    if (up) S.pipsUsed = 0;
    if (r > S.best) S.best = r;
    if (up && r > S.payRank) {
      // sparks multiplier: bonus = sparks earned this combo x (mult - 1) + flat rank bonus, paid once per rank per combo
      let bonus = 0;
      if (S.cfg.sparks) {
        for (let k = S.payRank + 1; k <= r; k++) bonus += RANKS[k].bonus;
        bonus += Math.floor(S.comboSparks * (info.mult - 1)); S.comboSparks = 0;
        if (bonus > 0) { S._paying = true; try { ctx.game?.addSparks?.(bonus, 'style'); } catch (e) {} S._paying = false; }
      }
      S.payRank = r;
      if (S.cfg.hud) hud.rankUp(r, bonus);
      play(r >= 4 ? 'cheer' : 'unlock', { pitch: 0.9 + r * 0.08 });
      const p = ctx.player?.pos; if (p) { const c = p.clone(); c.y += 1.2; fx('star', c, { count: 6 + r * 3, speed: 5 }); fx('sparkle', c, { count: 10 + r * 4, color: parseInt(info.color.slice(1), 16), speed: 6 }); }
    } else if (!up && S.cfg.hud) hud.drop(r);
    emit({ kind: 'rank', rank: r, prev, up: !!up, rankId: info.id, rankName: info.name, color: info.color, points: S.points });
  }

  // ---------------------------------------------------------------- combat
  const hist = []; // recent variety keys (combat)
  const varietyMult = (h, key) => {
    let m = 1;
    if (!h.length) m = 1.25;
    else if (h[h.length - 1] === key) { let same = 0; for (let i = h.length - 1; i >= 0 && h[i] === key; i--) same++; m = same >= 3 ? 0.3 : 0.55; }
    else if (!h.slice(-4).includes(key)) m = 1.6;
    else m = 1.1;
    h.push(key); if (h.length > 8) h.shift();
    return m;
  };
  const lastHit = new WeakMap();
  let spellTag = null, spellT = -9, killT = -9, killN = 0, stompChain = 0;
  const isPlayerish = (o) => { const p = ctx.player; return !!o && (o === p || o.isPlayer || (o.owner && (o.owner === p || o.owner.isPlayer))); };
  const hitKey = (hit) => {
    const k = hit.kind || 'hit';
    if (MELEE_KINDS.has(k)) return k;
    if (spellTag && now() - spellT < 0.9) return 'spell:' + spellTag;
    const w = ctx.equipment?.active; return w ? 'w:' + w : 'k:' + k;
  };
  const prettyKey = (key) => {
    if (key.startsWith('spell:')) return 'Spell Hit';
    if (key.startsWith('w:')) { const k = key.slice(2).replace(/^[a-z]+_/, '').replace(/_/g, ' '); return k.charAt(0).toUpperCase() + k.slice(1); }
    return 'Hit';
  };
  const hook = {
    name: 'style',
    // stamp before the hit lands so a lethal hit's 'enemyDied' (emitted inside onHit) already counts as ours
    pre(e, hit) {
      if (!hit || !e || e.isPal || !(e.isEnemy || e.isActor)) return undefined;
      if (!isPlayerish(hit.from) && !isPlayerish(hit.owner)) return undefined;
      const prevT = lastHit.get(e); lastHit.set(e, now());
      return { data: { prevT, mine: true } };
    },
    post(e, hit, data, res) {
      if (!S.cfg.combat || res === false || !data?.mine) return;
      const t = now(); const prevT = data.prevT;
      const k = hit.kind;
      if (k === 'stomp' || k === 'pound') {
        if (prevT !== undefined && t - prevT < 0.15) return; // same stomp reported twice
        stompChain++;
        const m = varietyMult(hist, k);
        if (k === 'pound') S.gain(22 * Math.max(0.6, m) + (stompChain - 1) * 10, stompChain > 1 ? 'Pound Chain x' + stompChain : 'Ground Pound');
        else S.gain(20 * Math.max(0.6, m) + (stompChain - 1) * 12, stompChain > 1 ? 'Stomp Chain x' + stompChain : 'Stomp');
        return;
      }
      if (prevT !== undefined && t - prevT < 0.08) return; // multi-hit spam (beams, sprays)
      const key = hitKey(hit); const m = varietyMult(hist, key);
      const base = k === 'dive' ? 14 : k === 'head' ? 12 : 10;
      S.gain(base * m, m >= 1.5 ? 'Switch Up!' : k === 'dive' ? 'Dive Hit' : k === 'head' ? 'Head Bonk' : prettyKey(key), { color: m >= 1.5 ? '#ff9de6' : undefined });
    },
  };
  if (Array.isArray(ctx.hitHooks)) ctx.hitHooks.push(hook);

  on('enemyDied', (ev) => {
    if (!S.cfg.combat) return;
    const e = ev?.entity; const t = now(); const lt = e && lastHit.get(e);
    if (!(lt !== undefined && t - lt < 3) && ev?.style !== 'squash') return;
    killN = t - killT < 1.2 ? killN + 1 : 1; killT = t;
    const air = ctx.player && !ctx.player.grounded;
    S.gain(30 + (air ? 15 : 0), air ? 'Air Takedown' : 'Takedown', { color: '#ffb347' });
    if (killN >= 2) S.gain(20 * (killN - 1), MULTI[Math.min(killN, 5)], { color: '#ff6b9a' });
  });
  on('score', (ev) => { if (S.cfg.combat && ev && ev.team !== 'rival' && ev.n > 0) S.gain(15 * Math.min(5, ev.n), 'Score!', { color: '#7dffb0' }); });
  on('spell', (ev) => { if (ev?.cast) { spellTag = ev.cast; spellT = now(); } });
  on('sparks', (ev) => { if (!S._paying && ev && ev.added > 0 && ev.why !== 'style' && ev.why !== 'spend' && S.rank + S.combo > 0) S.comboSparks += ev.added; });
  on('playerHurt', () => {
    if (S.points <= 0) return;
    const r = S.rank; S.points = r > 0 ? Math.max(0, RANKS[r].at - 1) : 0; S.combo = 0;
    const nr = rankOf(S.points); if (nr !== r) setRank(nr, false); else if (S.cfg.hud) hud.drop(nr);
    if (S.points <= 0) S.reset(true);
  });
  on('playerDied', () => S.reset());
  on('respawn', () => S.reset(true));

  // ---------------------------------------------------------------- movement
  const mhist = [];
  let lastState = null, airT = 0, airChain = 0, wallChain = 0, ride = null, rideAcc = 0, rideT = 0, lastLJ = -9, wasAir = false;
  const move = (key, pts, label) => {
    if (!S.cfg.movement) return;
    let m = 1;
    if (mhist.length && mhist[mhist.length - 1] === key) m = 0.5; else if (mhist.slice(-4).includes(key)) m = 0.8; else if (mhist.length) m = 1.2;
    mhist.push(key); if (mhist.length > 8) mhist.shift();
    airChain++;
    S.gain(pts * m, label, { move: true });
  };
  function moveStep(dt) {
    const p = ctx.player; if (!p || p.dead) { lastState = null; return; }
    const st = p.state; const prev = lastState; lastState = st;
    const mounted = p.mounted; const rideType = mounted?.part?.type;
    // rides (grind rails, ziplines, rope swings): grab bonus, points per second, hop-off bonus
    if (mounted && RIDES[rideType]) {
      if (ride !== mounted) { ride = mounted; rideAcc = 0; rideT = 0; move('ride:' + rideType, 14, RIDES[rideType][0]); }
      rideT += dt; rideAcc += dt * 6;
      if (S.points > 0) S.holdLeft = Math.max(S.holdLeft, Math.min(S.cfg.hold, 1.5));
      if (rideAcc >= 6) { rideAcc -= 6; S.gain(6, RIDES[rideType][0].replace('!', '') + ' ' + rideT.toFixed(0) + 's', { move: true }); }
      airChain = 0; wasAir = false; return;
    }
    if (ride) {
      const r = ride; ride = null;
      if (rideT > 0.25 && AIR.has(st) && (p.vel?.y ?? 0) > 6) move('hop:' + r.part?.type, 12, RIDES[r.part?.type]?.[1] || 'Hop Off');
      airChain = 1; wasAir = true;
    }
    const inAir = !p.grounded && AIR.has(st) && st !== 'swim';
    if (st !== prev && prev !== null) {
      const mv = MOVES[st];
      if (mv) {
        if (st === 'walljump') { wallChain++; move('walljump', mv[0] + Math.min(5, wallChain - 1) * 7, wallChain > 1 ? 'Wall Jump x' + wallChain : mv[1]); }
        else if (st === 'longjump') {
          const chain = now() - lastLJ < 0.7; lastLJ = -9;
          move('longjump', mv[0] + (chain ? 10 : 0), chain ? 'Long Jump Chain' : mv[1]);
        } else if (st === 'climb') { if (prev === 'ledge') move('climb', mv[0], mv[1]); }
        else move(st, mv[0], mv[1]);
      }
    }
    if (inAir) { airT += dt; wasAir = true; }
    else if (wasAir && (p.grounded || st === 'swim')) {
      // landed: air combo / big air bonuses, chains reset
      if (S.cfg.movement) {
        if (airChain >= 3) S.gain(6 * airChain * (airChain - 1) / 2, 'Air Combo x' + airChain, { move: true, color: '#b9a6ff' });
        else if (airT > 1.4 && st !== 'hurt') S.gain(10, 'Big Air', { move: true });
      }
      if (prev === 'longjump' || st === 'crouch' || st === 'crouchslide') lastLJ = prev === 'longjump' ? now() : lastLJ;
      airT = 0; airChain = 0; wallChain = 0; stompChain = 0; wasAir = false;
    }
    if (st === 'longjump') lastLJ = now();
  }

  // ---------------------------------------------------------------- tick
  const sys = {
    name: 'style',
    update(dt) {
      try { moveStep(dt); } catch (e) { if (!S._me) { S._me = true; console.error('[style move]', e); } }
      if (S.points > 0) {
        if (S.holdLeft > 0) S.holdLeft -= dt;
        else {
          S.points = Math.max(0, S.points - (22 + S.rank * 14) * dt);
          const r = rankOf(S.points); if (r < S.rank) setRank(r, false);
          if (S.points <= 0) { S.combo = 0; S.comboSparks = 0; S.payRank = 0; emit({ kind: 'reset', rank: 0 }); }
        }
      }
    },
    frameUpdate() { if (S.cfg.hud) hud.show(S); },
  };
  let unreg = null;
  try { unreg = ctx.registerSystem?.(sys, { phase: 'post', name: 'style', pausable: true }) || null; } catch (e) { unreg = null; }
  S.sys = sys;
  S.tick = (dt) => { if (!unreg) sys.update(dt); }; // fallback when registerSystem is missing (parts call it)
  S.hasSystem = () => !!unreg;
  S.dispose = () => {
    try { unreg?.(); } catch (e) {}
    for (const off of offs) { try { off(); } catch (e) {} }
    offs.length = 0;
    const hk = ctx.hitHooks; if (Array.isArray(hk)) { const i = hk.indexOf(hook); if (i >= 0) hk.splice(i, 1); }
    hud.hide();
  };
  installW3Style(S, ctx, { on, play, fx, now, sys });
  ctx.rewind?.add({ name: 'style', roots: [hist, mhist, lastHit], get: () => [spellTag, spellT, killT, killN, stompChain, lastState, airT, airChain, wallChain, ride, rideAcc, rideT, lastLJ, wasAir], set: (v) => { [spellTag, spellT, killT, killN, stompChain, lastState, airT, airChain, wallChain, ride, rideAcc, rideT, lastLJ, wasAir] = v; } }); // checkpoint rewind (play/rewind.js)
  return S;
}


// =====================================================================================================================
// W3-12 (mech_combat B6): rank perks, Flourish pips + 16 finishers, new score sources, level setting `style`.
//   settings.style: 'off' (no meter, judge parts ignored) | 'score' (meter, no perks) | 'full' (meter + perks; needs no judge part).
//   ctx.style = the running meter; ctx.styleRank() -> 0..5 (only in 'full', else 0); ctx.stylePerks() -> {regen, chargeMul, pips,
//   window, sparkle, doubleSparks}. S.flourish(family) spends a pip (B 1, A 2, S 3 per rank reached) -> true; loadout runs the move.
//   Events: 'flourish' {family, weapon} (loadout), 'style' as before.
// =====================================================================================================================
export const RANK_PERKS = [
  null,
  { id: 'D', label: 'Dashing', desc: 'Mana regen +2/s' },
  { id: 'C', label: 'Cool', desc: 'Charge times -15%' },
  { id: 'B', label: 'Bold', desc: '1 Flourish pip (Attack + Special)' },
  { id: 'A', label: 'Awesome', desc: '2 pips; perfect windows +0.04 s' },
  { id: 'S', label: 'Superstar', desc: '3 pips; trails and footsteps sparkle; defeats drop double sparks' },
];
export const FLOURISHES = {
  blades: { label: 'Curtain Call', desc: 'Dash through up to 6 foes within 6 m' }, greats: { label: 'Earthsplitter', desc: 'An 8 m fissure slam that launches' },
  twins: { label: 'Thousand Cuts', desc: '12 spinning cuts around you' }, polearms: { label: 'Skyhook', desc: 'Launch everything near you into the air' },
  flails: { label: 'Wrecking Orbit', desc: 'Six 4 m wrecking spins' }, bats: { label: 'Out of the Park', desc: 'A home-run cleave that hurls foes and shots' },
  shields: { label: 'Encore Guard', desc: '2 s of auto-parry' }, bows: { label: 'Thread the Needle', desc: 'One arrow bounces through every foe in view' },
  returners: { label: 'Grand Tour', desc: 'The disc circles you, slamming 8 points' }, blasters: { label: 'Full Clip', desc: 'Four wide volleys' },
  streams: { label: 'Deluge', desc: 'Floods a lane with your element' }, lobbers: { label: 'Carpet', desc: 'Five blasts walk forward' },
  trappers: { label: 'Minefield', desc: 'A ring of six charges goes off' }, staves: { label: 'Grand Conduit', desc: 'A nova and 3 free spells' },
  fists: { label: 'Hundred Hands', desc: 'A flurry of blows and an uppercut' }, instruments: { label: 'Crescendo', desc: 'Every foe stops; beat machines and pals trigger' },
};
const PIPS = [0, 0, 0, 1, 2, 3];
function installW3Style(S, ctx, H) {
  const { on, play, fx, now } = H;
  const full = () => ctx.settings?.style === 'full';
  S.pipsUsed = 0;
  Object.defineProperty(S, 'pips', { get: () => (full() ? Math.max(0, PIPS[S.rank] - S.pipsUsed) : 0), configurable: true });
  S.perks = () => { const r = full() ? S.rank : 0; return { regen: r >= 1 ? 2 : 0, chargeMul: r >= 2 ? 0.85 : 1, pips: S.pips, window: r >= 4 ? 0.04 : 0, sparkle: r >= 5, doubleSparks: r >= 5 }; };
  S.flourish = (family) => { if (S.pips <= 0) return false; S.pipsUsed++; S.gain(40, (FLOURISHES[family]?.label || 'Flourish') + '!', { color: '#ffd23f' }); return true; };
  ctx.style = S; ctx.styleRank = () => (full() ? S.rank : 0); ctx.stylePerks = () => S.perks();
  const disp0 = S.dispose; S.dispose = () => { disp0(); if (ctx.style === S) { ctx.style = null; ctx.styleRank = null; ctx.stylePerks = null; } };
  // new score sources (B6)
  const fams = new Map();
  on('parry', (p) => S.gain(p?.kind === 'answer' ? 30 : 25, p?.kind === 'deflect' ? 'Deflect!' : 'Parry!', { color: '#7fd8ff' }));
  on('perfect', (p) => S.gain(20, p?.kind === 'edge' ? 'Edge!' : p?.kind === 'beat' ? 'On Beat!' : p?.kind === 'reload' ? 'Active Reload!' : 'Sweet Spot!', { color: '#ffd23f' }));
  on('catch', () => S.gain(12, 'Catch!'));
  on('weaponHit', (p) => {
    if (p?.weak) S.gain(18, 'Weak Point!', { color: '#ff9de6' });
    const e = p?.entity; if (e && (e.body?.grounded === false) && e._cbLaunchedT && now() - e._cbLaunchedT < 2) S.gain(14, 'Juggle!');
    if ((p?.hit?.launch ?? 0) > 0 && e) e._cbLaunchedT = now();
  });
  on('armorPop', (p) => { if (!p?.left) S.gain(22, 'Guard Break!', { color: '#c0c8d8' }); });
  on('guarded', () => {});
  on('weaponSwing', (p) => { if (!p?.family) return; const t = now(); fams.set(p.family, t); for (const [k, v] of fams) if (t - v > 4) fams.delete(k); if (fams.size >= 3 && !S._arsenalT || (fams.size >= 3 && t - S._arsenalT > 4)) { S._arsenalT = t; S.gain(30, 'Arsenal x' + fams.size, { color: '#b9a6ff' }); } });
  on('weaponSwap', () => { if (S.combo > 0) S.gain(8, 'Swap Strike'); });
  on('fusion', (p) => S.gain(p?.grand ? 80 : 30, p?.grand ? 'Grand Fusion!' : 'Fusion!', { color: '#c58cff' }));
  on('imbueRelease', () => S.gain(15, 'Imbue!', { color: '#c58cff' }));
  on('combatKill', (p) => { const h = p?.hit; if (h?._el || h?.surface || h?.env) S.gain(25, 'Environment Kill!', { color: '#7dffb0' }); if (full() && S.rank >= 5) { try { ctx.game?.addSparks?.(1, 'style-s'); } catch (e) {} } });
  on('styleBonus', (p) => S.gain(p?.pts || 10, p?.label || 'Bonus!'));
  // perks tick: D mana regen, S sparkle feet / trail
  const up0 = H.sys.update;
  let sparkT = 0;
  H.sys.update = (dt) => {
    up0(dt);
    if (!full() || !S.rank) return;
    if (S.rank >= 1) { try { ctx.spells?.addMana?.(2 * dt); } catch (e) {} }
    if (S.rank >= 5 && (sparkT -= dt) <= 0) { sparkT = 0.08; const p = ctx.player; if (p?.pos && Math.hypot(p.vel?.x || 0, p.vel?.z || 0) > 2) fx('sparkle', p.pos.clone().setY(p.pos.y + 0.1), { count: 1, color: 0xff4dc4, size: 0.5 }); }
  };
}
// always-on meter from the level setting (no judge part needed); returns the meter or null when style is off / unset
export function styleFromSettings(ctx) {
  const m = ctx?.settings?.style; if (m !== 'score' && m !== 'full') return null;
  return ensureStyle(ctx, 'settings');
}
