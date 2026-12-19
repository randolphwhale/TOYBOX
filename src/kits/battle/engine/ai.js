// Trainer AI tiers (docs/design/battle.md 14.3). Pure functions of the visible state plus an AI-private seeded RNG
// (derived from the state, never advancing it), so asking for a choice never changes the battle.
import { MOVES } from '../data/moves.js';
import { BAG_ITEMS } from '../data/items.js';
import { HAZARDS } from '../data/types.js';
import { createRng, hashSeed } from './rng.js';
import { createBattle, legalActions, step } from './core.js';
import { setSink, active, alive, abil, itemOf, hasType, effOf, grounded, speed, stageMul, calcDamage, canStatus, hitChance, benchOptions, critChance } from './mech.js';
import { MOD, DESPERATE } from './fx.js';

export const AI_TIERS = { WILD: 0, ROOKIE: 1, CLEVER: 2, CHAMPION: 3 };
const aiRng = (s, side, salt = '') => createRng(hashSeed(`${s.seed}:${s.rng}:${s.turn}:${side}:${s.phase}:${salt}`));

// ── estimates ──
const ESTIMATE_MODS = new Set(['critUp', 'powerBy', 'useStat', 'typeFlex', 'payoff', 'itemOp', 'chase', 'pierce', 'rampUp']);
export function estimate(s, user, target, mv) {
  if (!mv.damaging || !alive(target)) return { dmg: 0, eff: 1, ko: false };
  const mc = { s, user, side: user.side, target, move: mv, type: mv.type, cat: mv.cat, power: mv.power, basePower: mv.power, critStage: 0, mul: 1, pierce: {}, payoff: [], noMiss: mv.acc == null };
  for (const f of mv.fx) {
    if (!ESTIMATE_MODS.has(f.p)) continue;
    if (f.p === 'typeFlex' && f.random) continue;
    if (f.p === 'pierce') { Object.assign(mc.pierce, f, { removeScreens: false }); continue; }
    MOD[f.p](s, mc, f);
  }
  if (mv.type == null) mc.type = null;
  let dmg;
  const fx = mv.fx.find((f) => f.p === 'fixed');
  const eff = mc.type ? effOf(s, mc.type, target) : 1;
  if (mv.fx.some((f) => f.p === 'counter')) dmg = 0;
  else if (fx) dmg = eff === 0 ? 0 : fx.level ? user.level : fx.halfHp ? target.hp / 2 : 0;
  else if (mv.fx.some((f) => f.p === 'sacrifice' && f.effect === 'hpDamage')) dmg = eff === 0 ? 0 : user.hp;
  else {
    const r = calcDamage(s, mc, Math.max(1, mc.power), { avg: true, noConsume: true });
    dmg = r.dmg;
    const c = critChance(s, mc); dmg *= 1 + 0.5 * c;
    const mh = mv.fx.find((f) => f.p === 'multiHit');
    if (mh) dmg *= mh.n || (mh.party ? Math.max(1, s.sides[user.side].party.filter(alive).length) : abil(s, user) === 'many_hands' ? mh.max : mh.max === 5 ? 3.1 : (mh.min + mh.max) / 2);
    if (mh?.rise) dmg *= 1 + mh.rise / mc.power;
  }
  // Count only damage available this turn as a finishing blow. Aftershock
  // has its own initial hit in addition to the delayed one.
  const delayed = mv.fx.find(f => f.p === 'delayedHit');
  const pending = delayed && s.sides[target.side].delayed.some(d => d.move === mv.id && d.fromUid === user.uid);
  let immediate = dmg;
  if (delayed && !mv.fx.some(f => f.p === 'hit')) {
    immediate = 0;
    dmg *= pending ? 0 : delayed.turns === 1 ? 0.95 : 0.7;
  } else if (delayed && !pending) dmg *= 1.65;
  const charge = mv.fx.find(f => f.p === 'charge' && !f.after);
  if (charge && !user.stay.charging && !(charge.skipIf && charge.skipIf === s.field.sky?.id) && itemOf(s, user) !== 'spring_coil') {
    immediate = 0;
    dmg *= charge.vanish ? 0.78 : 0.5;
  }
  if (mv.fx.some(f => f.p === 'mercy') && !target.stay.decoy) dmg = Math.min(dmg,target.hp - 1);
  if (abil(s, target) && { kiln_heart: 'ember', sponge: 'brine', ground_wire: 'spark', root_drink: 'bloom', sweet_tooth: 'sugar' }[abil(s, target)] === mc.type && target.revealed?.ability) dmg = 0;
  if (target.stay.decoy > 0 && !mv.flags.sound && !mc.pierce.decoy) { dmg = Math.min(dmg, target.stay.decoy); immediate = 0; }
  const acc = hitChance(s, { user, target, move: mv, type: mc.type, noMiss: mc.noMiss });
  return { dmg, eff, ko: dmg >= target.hp && immediate >= target.hp, acc };
}
function bestThreat(s, from, to) {
  let best = 0;
  for (const m of from.moves) { const mv = MOVES[m.id]; if (!mv || m.pp <= 0 || !mv.damaging) continue; best = Math.max(best, estimate(s, from, to, mv).dmg * ((mv.acc ?? 100) / 100)); }
  return best;
}
const STATUS_VAL = { dozing: 42, singed: 20, jolted: 24, blighted: 32, chilled: 18, leeched: 26, dizzy: 18, rattled: 10, snared: 12, marked: 10 };
function statusValue(s, me, foe, id) {
  let v = STATUS_VAL[id] || 10;
  const flip = speed(s, foe) > speed(s, me) && speed(s, foe) * 0.5 < speed(s, me);
  if (id === 'singed' && foe.stats.mgt > foe.stats.flr) v += 18;
  if ((id === 'chilled' || id === 'jolted') && flip) v += 18;
  if (id === 'rattled') v += 8 * foe.moves.filter((m) => !MOVES[m.id]?.damaging).length;
  if (id === 'snared' && (foe.vol.leeched || foe.status)) v += 10;
  return v;
}

// Compare a utility action with doing damage immediately. A non-finite
// result means it would have no effect, unless we are forced to use it.
function tacticalValue(s, me, foe, mv, threat) {
  let bonus = 0;
  const us = s.sides[me.side], them = s.sides[foe.side];
  const hasAttack = (p,cat) => p.moves.some(m=>m.pp>0 && MOVES[m.id]?.cat === cat);
  for (const f of mv.fx) {
    switch (f.p) {
      case 'statSelf':
        if (f.hpCost) {
          const cost = me.maxHp * f.hpCost / 100;
          if (me.hp <= cost) return -Infinity;
          if (me.hp - cost <= threat || !hasAttack(me,'S')) bonus -= 44;
        }
        break;
      case 'statFoe':
        if (f.st.grd < 0) bonus += hasAttack(me,'S') ? 12 : -15;
        break;
      case 'baton':
        if (!benchOptions(s,me.side).length) return -Infinity;
        // Baton transfers negative stages as well as positive ones.
        bonus += Object.values(me.stages).reduce((a,b)=>a+b,0)*7 +
          me.critStage*11 + (me.stay.decoy ? 27 : 0);
        break;
      case 'screen':
        if (f.id==='steadfast') {
          const useful = foe.moves.some(m=>m.pp>0 && MOVES[m.id]?.fx.some(x=>
            x.p==='flinch' || x.p==='forceOut' || x.id==='snared'));
          bonus += useful ? 17 : -18;
        }
        if (f.id==='both' && us.screens.strikeWall && !us.screens.flairWall) bonus += 38;
        break;
      case 'forceOut':
        if ((!them.wild && !benchOptions(s,foe.side).length) || them.screens.steadfast) return -Infinity;
        bonus += 9 * Object.values(them.hazards).reduce((a,b)=>a+b,0);
        break;
      case 'sweep':
        if (f.allScreens) bonus -= 14 * Object.values(us.screens).filter(x=>x>0).length;
        if (f.ownHazards || f.allHazards) bonus += 8 * Object.values(us.hazards).reduce((a,b)=>a+b,0);
        if (f.allScreens || f.foeScreens) bonus += 10 * Object.values(them.screens).filter(x=>x>0).length;
        break;
      case 'status':
        if (f.magnet) bonus += me.moves.some(m=>m.pp>0 && MOVES[m.id]?.type==='gear' &&
          MOVES[m.id].damaging && MOVES[m.id].acc < 95) ? 16 : -10;
        break;
      case 'sacrifice':
        if (f.effect==='compost' && !us.party.some(p=>p!==me && alive(p) && (p.hp<p.maxHp || p.status))) return -Infinity;
        if (f.effect==='revive' && !us.party.some(p=>p.fainted)) return -Infinity;
        break;
      case 'heal':
        if (f.party && !us.party.some(p=>alive(p) && p.hp<p.maxHp)) return -Infinity;
        if (f.party) bonus += us.party.filter(p=>alive(p) && p.hp < p.maxHp*0.75).length * 7;
        break;
      case 'cure':
        if (f.party && !us.party.some(p=>alive(p) && p.status)) return -Infinity;
        if (f.party) bonus += us.party.filter(p=>alive(p) && p.status).length * 10;
        break;
      case 'statSwap':
        if (['copy','invert','swapAtk'].includes(f.mode) && Object.values(foe.stages).every(n=>n===0) &&
            Object.values(me.stages).every(n=>n===0)) return -Infinity;
        break;
      case 'seal':
        if (!foe.stay.lastMove) return -Infinity;
        break;
      case 'weather': case 'ground':
        if (s.field[f.p==='weather'?'sky':'ground']?.id === f.id) return -Infinity;
        break;
    }
  }
  return bonus;
}

// ── Clever one-ply scoring ──
export function scoreMoves(s, side) {
  const me = active(s, side), foe = active(s, 1 - side);
  const legal = legalActions(s, side).filter((a) => a.type === 'move');
  if (!alive(me) || !alive(foe)) return legal.map((a) => ({ a, score: 0 }));
  const threat = bestThreat(s, foe, me);
  const foeCanKo = threat >= me.hp;
  const ourSpeed = speed(s, me), theirSpeed = speed(s, foe);
  const reversed = s.field.ground?.id === 'zerog';
  const faster = reversed ? ourSpeed <= theirSpeed : ourSpeed >= theirSpeed;
  const forced = MOVES[foe.stay.charging?.move || foe.stay.lockIn?.move];
  const changesOrder = (p, amount) => {
    if (faster || !amount) return false;
    const n = p.stages.zip;
    const next = speed(s,p) * stageMul(Math.max(-4, Math.min(4, n + amount))) / stageMul(n);
    const gap = p === me ? next - theirSpeed : ourSpeed - next;
    return reversed ? gap < 0 : gap > 0;
  };
  const foeBench = benchOptions(s, 1 - side).length;
  const out = [];
  for (const a of legal) {
    const mv = a.index >= 0 && me.moves[a.index] ? MOVES[me.moves[a.index].id] : DESPERATE;
    let sc = 0;
    const fresh = foe.hp / foe.maxHp > 0.5 ? 1.3 : 0.6;
    const counter = mv.fx.find((f) => f.p === 'counter');
    if (counter) {
      let th = 0; for (const m of foe.moves) { const fm = MOVES[m.id]; if (fm?.damaging && m.pp > 0 && (counter.cat === 'any' || fm.cat === counter.cat)) th = Math.max(th, estimate(s, foe, me, fm).dmg); }
      sc = th && th < me.hp ? Math.min(100, (th * counter.mul / foe.hp) * 100) * 0.65 + (th * counter.mul >= foe.hp ? 25 : 0) : -20;
      if (effOf(s, mv.type, foe) === 0) sc = -50;
    } else if (mv.damaging) {
      const e = estimate(s, me, foe, mv);
      const pct = Math.min(100, (e.dmg / foe.hp) * 100);
      sc += pct * (e.acc ?? 1);
      if (e.ko) sc += 40 * (e.acc ?? 1) * (faster || mv.pri > 0 ? 1 : foeCanKo ? 0.3 : 0.9);
      if (e.ko && foeCanKo && mv.pri > 0) sc += 30;
      // Respect a visible Last Laugh. A slower hit may safely follow the
      // opponent's next action, but sleep and recharge keep the trap armed.
      if (e.ko && foe.stay.grudge && (mv.pri > 0 || (mv.pri===0 && faster) ||
          foe.stay.recharge || foe.status?.id==='dozing')) {
        const expendable = me.hp * 3 < me.maxHp && foeBench < benchOptions(s,side).length;
        if(!expendable) sc -= 185;
      }
      for (const f of mv.fx) {
        if (f.p === 'recoil' && f.pct) sc -= pct * f.pct / 100 * 0.4;
        if (f.p === 'recoil' && f.onMiss) sc -= (1 - (e.acc ?? 1)) * 25;
        if (f.p === 'sacrifice') sc -= me.hp / me.maxHp > 0.3 ? 40 + 60 * me.hp / me.maxHp : 5;
        if (f.p === 'drain') sc += Math.min(me.maxHp - me.hp, e.dmg * f.pct / 100) / me.maxHp * 40;
        if (f.p === 'status' && f.chance && canStatus(s, foe, f.id, { user: me })) sc += statusValue(s, me, foe, f.id) * fresh * f.chance / 100;
        if (f.p === 'pivot' && foeBench >= 0 && benchOptions(s, side).length) sc += 4;
        if (f.p === 'charge' && f.after) sc -= 12;
        if (f.p === 'gate' && f.firstTurn && me.stay.turns > 0) sc = -50;
        if (f.p === 'gate' && f.notHit) { const lm = foe.stay.lastMove && MOVES[foe.stay.lastMove]; const idle = foe.status?.id === 'dozing' || foe.stay.recharge || (foe.stay.charging && !foe.stay.charging.vanish) || (lm && !lm.damaging); sc *= idle || (faster && !foe.moves.some((m) => (MOVES[m.id]?.pri || 0) > 0)) ? 1 : 0.2; }
        if (f.p === 'gate' && f.usedAll && me.moves.some((m) => m.id !== mv.id && !me.stay.used[m.id])) sc = -50;
      }
    } else {
      for (const f of mv.fx) {
        switch (f.p) {
          case 'status': if (f.self) { if (f.id === 'dozing') sc += (me.maxHp - me.hp) / me.maxHp * 70 - 22; } else if (canStatus(s, foe, f.id, { user: me })) sc += statusValue(s, me, foe, f.id) * fresh * ((mv.acc ?? 100) / 100); break;
          case 'statSelf': { if (foeCanKo) break; let v = changesOrder(me,f.st.zip) ? 25 : 0; for (const k in f.st) { const cur = me.stages[k] || 0; if (f.st[k] > 0 && cur < 4) v += f.st[k] * (k === 'zip' && faster ? 3 : me.hp > me.maxHp * 0.7 ? 11 : 7); if (f.st[k] < 0) v += f.st[k] * 3; } sc += v * (me.hp / me.maxHp); break; }
          case 'statFoe': { let v = changesOrder(foe,f.st.zip) ? 25 : 0; for (const k in f.st) if ((foe.stages[k] || 0) > -4) v += -f.st[k] * 6; sc += v * ((mv.acc ?? 100) / 100); break; }
          case 'heal': { const miss = (me.maxHp - me.hp) / me.maxHp; if (f.party) sc += s.sides[side].party.filter((p) => alive(p) && p.hp < p.maxHp * 0.7).length * 10; else if (f.delay) sc += miss * 30; else sc += miss > 0.3 ? miss * 70 : -10; break; }
          case 'weather': case 'ground': { const slot = f.p === 'weather' ? 'sky' : 'ground'; if (s.field[slot]?.id === f.id) { sc -= 20; break; } const combo = me.moves.some(m => m.pp > 0 && MOVES[m.id]?.fx.some(x => x.field === f.id || x.skipIf === f.id || x.weather === f.id));
            sc += (combo && !foeCanKo ? 22 : 0) + 8 + 8 * s.sides[side].party.filter((p) => alive(p) && fieldLikes(f.id, p)).length - 6 * s.sides[1 - side].party.filter((p) => alive(p) && fieldLikes(f.id, p)).length; break; }
          case 'hazard': { const hz = s.sides[1 - side].hazards[f.id]; sc += hz < HAZARDS[f.id].max && foeBench >= 1 ? 10 + 6 * foeBench : -15; break; }
          case 'screen': { const up = s.sides[side].screens[f.id === 'both' ? 'strikeWall' : f.id] > 0; const phys = foe.stats.mgt >= foe.stats.flr; sc += up ? -15 : 14 + (f.id === 'strikeWall' ? (phys ? 12 : -8) : f.id === 'flairWall' ? (phys ? -8 : 12) : f.id === 'both' ? 18 : f.id === 'tailwind' ? (speed(s, foe) > speed(s, me) ? 14 : -4) : 0); break; }
          case 'guard': sc += me.stay.guardChain ? -30 : forced && f.kind === 'full' && !forced.fx.some(x => x.guard || x.guardPct) ? 65 : (foe.status || foe.vol.snared || foe.vol.leeched || s.field.sky ? 16 : 7) + ((f.onContact && foe.moves.some((m) => MOVES[m.id]?.contact)) || f.onBlock ? 9 : 0); break;
          case 'tag': if (f.who === 'foe' && !foe.tags[f.id]) sc += 9; else if (f.who === 'self' && !(me.tags[f.id] && (!f.stacks || me.tags[f.id].stacks >= (f.max || 3)))) sc += 10; else sc -= 10; break;
          case 'decoy': sc += me.stay.decoy > 0 || me.hp < me.maxHp * 0.4 ? -20 : 12; break;
          case 'cure': sc += (f.party ? s.sides[side].party.some((p) => alive(p) && p.status) : me.status) ? 22 : -10; break;
          case 'forceOut': { let st = 0; for (const k in foe.stages) st += Math.max(0, foe.stages[k]); sc += foeBench ? 4 + st * 6 + (s.sides[1 - side].hazards.caltrops ? 8 : 0) : -20; break; }
          case 'sacrifice': {
            const low = me.hp < me.maxHp * 0.35, sd = s.sides[side];
            if (f.effect === 'revive') sc += sd.party.some((p) => p.fainted) ? (low ? 66 : 20) : -60;
            else if (f.effect === 'compost') sc += benchOptions(s, side).length ? (low ? 30 + 30 * sd.party.filter((p) => alive(p) && p !== me && (p.hp < p.maxHp * 0.6 || p.status)).length : -25) : -60;
            else if (f.effect === 'grudge') sc += me.stay.grudge ? -50 : foeCanKo && faster && foe.hp > me.hp ? 73 : low ? 22 : -10;
            else sc += low ? 18 : -25;
            break;
          }
          case 'baton': { let st = 0; for (const k in me.stages) st += Math.max(0, me.stages[k]); sc += st * 6 - 5; break; }
          case 'pivot': sc += 3; break;
          case 'sweep': { let v = 0; if (f.ownHazards || f.allHazards) v += Object.values(s.sides[side].hazards).reduce((a, b) => a + b, 0) * 8; if ((f.weather && s.field.sky) || (f.ground && s.field.ground) || f.grounds?.includes(s.field.ground?.id)) v += 12; if ((f.foeScreens || f.allScreens)) v += Object.values(s.sides[1 - side].screens).filter((x) => x > 0).length * 8; sc += v - 4; break; }
          case 'statSwap': { let v = 0; if (f.mode === 'rawZip') v = speed(s, foe) > speed(s, me) && foe.stats.zip > me.stats.zip * 1.2 ? 26 : -10; else if (f.mode === 'ownStats') v = (me.stats.flr > me.stats.mgt) !== (me.moves.filter((m) => MOVES[m.id]?.cat === 'F').length >= me.moves.filter((m) => MOVES[m.id]?.cat === 'S').length) ? 18 : -10; else if (f.mode === 'swapAtk') v = (foe.stages.mgt + foe.stages.flr - me.stages.mgt - me.stages.flr) * 6; else if (f.mode === 'invert') for (const k in foe.stages) v += foe.stages[k] * 5; else if (f.mode === 'copy' || f.mode === 'swapAll') for (const k in foe.stages) v += (foe.stages[k] - (f.mode === 'copy' ? me.stages[k] : -me.stages[k] * 0)) * 4; else v = 4; sc += v; break; }
          case 'callMove': { if (f.foeLast) { const lm = foe.stay.lastMove && MOVES[foe.stay.lastMove]; sc += lm && lm.damaging ? Math.min(100, estimate(s, me, foe, lm).dmg / foe.hp * 100) * 0.9 : lm ? 12 : -30; } else sc += 22; break; }
          case 'encore': sc += foe.stay.lastMove && !MOVES[foe.stay.lastMove]?.damaging ? 18 : 2; break;
          case 'seal': { const lm = foe.stay.lastMove && MOVES[foe.stay.lastMove]; sc += !lm ? -20 : f.turns ? (lm.damaging ? 26 : 14) : 10; break; }
          case 'itemOp': { const bad = ['hot_coal', 'zap_cell', 'bold_bandana', 'thinking_cap', 'racing_stripe', 'training_weights', 'lagging_hourglass', 'glass_gem']; sc += f.op === 'restore' ? (me.itemUsed && !me.item ? 28 : -20) : f.op === 'swap' ? (me.item && bad.includes(me.item) ? 30 : foe.item && !me.item ? 16 : -10) : f.op === 'lock' ? (foe.item ? 14 : -15) : foe.item ? 10 : -15; break; }
          case 'abilityOp': sc += abil(s, foe) ? (f.op === 'suppress' ? 14 : 12) : -15; break;
          case 'typeChange': { if (f.who === 'foe') { const before = Math.max(0, ...me.moves.map((m) => MOVES[m.id]).filter((m) => m?.damaging).map((m) => effOf(s, m.type, foe))); const fake = { ...foe, types: [f.type] }; const after = Math.max(0, ...me.moves.map((m) => MOVES[m.id]).filter((m) => m?.damaging).map((m) => effOf(s, m.type, fake))); sc += (after - before) * 25 + 4; } else sc += 8; break; }
          case 'critUp': sc += f.nextSure ? 10 : me.critStage < 2 ? 8 : -5; break;
          case 'fixed': if (f.average) sc += (foe.hp - me.hp) / me.maxHp * 50; break;
          case 'statReset': { let v = 0; for (const k in foe.stages) v += foe.stages[k] - me.stages[k]; sc += v * 5; break; }
          case 'gate': if (f.weather && s.field.sky?.id !== f.weather) sc -= 60; if (f.once && me.once[mv.id]) sc -= 60; break;
        }
      }
    }
    if (!mv.damaging) sc += tacticalValue(s,me,foe,mv,threat);
    const noEffect = !Number.isFinite(sc);
    if (noEffect) sc = -60;
    if (!mv.damaging && sc > 0 && me.hp > me.maxHp * 0.6 && threat < me.hp * 0.5) sc = sc * 1.4 + 8;
    const airborne = foe.stay.charging?.vanish;
    // A slower attack can land after the target reappears.
    const beforeReturn = airborne && (mv.pri > 0 || (mv.pri === 0 && faster));
    const wasted = noEffect || (beforeReturn && mv.target === 'foe' && !mv.hitsVanish.includes(airborne) &&
        !mv.fx.some(f => f.vanish === airborne || (f.p === 'charge' && !f.after))) ||
      mv.fx.some(f => (f.p === 'mercy' && foe.hp === 1 && !foe.stay.decoy) ||
        (f.p === 'gate' && ((f.firstTurn && me.stay.turns > 0) || (f.weather && s.field.sky?.id !== f.weather) || (f.once && me.once[mv.id]))) ||
        (f.p === 'delayedHit' && !mv.fx.some(x => x.p === 'hit') && s.sides[1-side].delayed.some(d => d.move === mv.id && d.fromUid === me.uid)) ||
        (f.p === 'itemOp' && f.op === 'restore' && (me.item || !me.itemUsed)) ||
        (f.p === 'sacrifice' && f.effect === 'grudge' && me.stay.grudge));
    out.push({ a, mv, score: sc, wasted });
  }
  // A low score can still be chosen by the probabilistic policies.
  // Keep every legal fallback if the monster is locked into a move.
  const usable = out.filter(entry => !entry.wasted);
  return usable.length ? usable : out;
}
const FIELD_LIKES = { heatwave: ['ember'], downpour: ['brine', 'spark', 'gale'], whiteout: ['frost'], duststorm: ['sand', 'gear', 'titan'], overgrowth: ['bloom'], livewire: ['spark'], fogbank: ['gloam'], zerog: [] };
const fieldLikes = (id, p) => (id === 'zerog' ? p.stats.zip < 60 : (FIELD_LIKES[id] || []).some((t) => hasType(p, t)));

function matchup(s, p, foe) {
  let off = 0;
  for (const m of p.moves) { const mv = MOVES[m.id]; if (!mv?.damaging || m.pp <= 0) continue; off = Math.max(off, effOf(s, mv.type, foe) * (hasType(p, mv.type) ? 1.5 : 1)); }
  let def = 0;
  for (const t of foe.types) def = Math.max(def, effOf(s, t, p));
  const lm = foe.stay.lastMove && MOVES[foe.stay.lastMove]; if (lm?.damaging) def = Math.max(def, effOf(s, lm.type, p));
  return off - def * 1.1 + (p.hp / p.maxHp) * 1.2 - (p.status ? 0.3 : 0);
}
// Project one more exchange from a simulated board. An attack that only
// sets up a later hit is not a knockout threat this turn. The projection
// uses the resulting speed, screens, statuses and tags, including priority.
function pressure(s, p, foe) {
  let best = 0, first = 0;
  if (p.stay.recharge || p.status?.id === 'dozing') return { best, first };
  const delta = (speed(s,p) - speed(s,foe)) * (s.field.ground?.id === 'zerog' ? -1 : 1);
  const forced = p.stay.charging?.move || p.stay.lockIn?.move;
  for (const m of p.moves) {
    if (forced ? forced !== m.id : m.pp <= 0 || p.stay.seals[m.id] || (p.stay.choiceLock && p.stay.choiceLock !== m.id)) continue;
    const mv = MOVES[m.id];
    if (!mv?.damaging || mv.fx.some(f => f.firstTurn && p.stay.turns > 0)) continue;
    const e = estimate(s, p, foe, mv);
    const impact = (Math.min(1, e.dmg / foe.hp) * 26 + (e.ko ? 37 : 0)) * (e.acc ?? 1);
    best = Math.max(best, impact);
    if (mv.pri > 0 || (mv.pri === 0 && delta > 0)) first = Math.max(first, impact);
  }
  return { best, first };
}
function initiative(s,p,foe) {
  const a = pressure(s,p,foe), b = pressure(s,foe,p);
  // A slower side rarely gets to trade back against a fast finisher.
  return (a.best * (1 - b.first / 72) - b.best * (1 - a.first / 72)) + (a.first - b.first) * 0.25;
}
function reserveValue(s,p,foe) {
  const hz = s.sides[p.side].hazards;
  const exposed = !s.sides[p.side].compost && !s.need.some(nd=>nd.side === p.side && nd.noHazards) && abil(s,p) !== 'tidy_paws' && grounded(s,p) && itemOf(s,p) !== 'heavy_boots';
  const cost = exposed ? Math.floor(p.maxHp * [0, 1/8, 1/6, 1/4][hz.caltrops]) : 0;
  if (p.hp <= cost) return -1000;
  return initiative(s, cost ? {...p,hp:p.hp-cost} : p, foe) + 6*matchup(s,p,foe) - cost*60/p.maxHp;
}
function chooseSwitch(s, side, tier, rng) {
  const legal = legalActions(s, side).filter((a) => a.type === 'switch');
  if (!legal.length) return null;
  const foe = active(s, 1 - side);
  if (tier <= 1 || !alive(foe)) return tier <= 0 ? legal[0] : legal[rng.int(legal.length)];
  let best = legal[0], bv = -1e9;
  for (const a of legal) { const p = s.sides[side].party[a.to]; const v = tier >= 3 ? reserveValue(s,p,foe) : matchup(s,p,foe); if (v > bv) { bv = v; best = a; } }
  return best;
}
function softmax(rng, items, temp) {
  const mx = Math.max(...items.map((x) => x.score));
  const w = items.map((x) => Math.exp((x.score - mx) / temp));
  const tot = w.reduce((a, b) => a + b, 0); let r = rng() * tot;
  for (let i = 0; i < items.length; i++) { r -= w[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

export function chooseAction(s, side, tier) {
  const prev = setSink([]);
  try { return choose(s, side, tier ?? s.sides[side].ai ?? 2); } finally { setSink(prev); }
}
function choose(s, side, tier) {
  const rng = aiRng(s, side);
  if (s.phase === 'pivot' || s.phase === 'replace') return s.need.some((n) => n.side === side) ? chooseSwitch(s, side, tier, rng) : null;
  const legal = legalActions(s, side); if (!legal.length) return null;
  if (legal.length === 1) return legal[0];
  const me = active(s, side), foe = active(s, 1 - side), sd = s.sides[side];
  const moves = legal.filter((a) => a.type === 'move');
  if (tier <= 0) {
    const fl = legal.find((x) => x.type === 'flee'); if (fl && rng() < 0.35) return fl;
    const w = moves.map((a) => { const mv = MOVES[me.moves[a.index]?.id] || DESPERATE; if (mv.fx.some((f) => f.p === 'pivot' || f.p === 'baton')) return 0.2; return mv.damaging ? 2 : 1; });
    let r = rng() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < moves.length; i++) { r -= w[i]; if (r <= 0) return moves[i]; }
    return moves[0];
  }
  // bag healing (rookie: one potion under 25%; clever: up to 2 under 35%)
  const healAt = tier === 1 ? 0.25 : 0.35, maxUses = tier === 1 ? 1 : tier === 2 ? 2 : 3;
  if (sd.bagUses < maxUses && me.hp < me.maxHp * healAt && bestThreat(s, foe, me) < me.hp + 20) {
    const pot = legal.filter((a) => a.type === 'bag' && BAG_ITEMS[a.id]?.kind === 'heal' && a.target === sd.active).sort((a, b) => BAG_ITEMS[b.id].amount - BAG_ITEMS[a.id].amount)[0];
    if (pot) return pot;
  }
  if (tier === 1) {
    const sc = scoreMoves(s, side).filter((x) => !(x.mv.fx.some((f) => f.p === 'guard') && me.stay.guardChain));
    if (!sc.length) return moves[0];
    if (rng() < 0.55) { const dmg = sc.filter((x) => x.mv.damaging).sort((a, b) => estimate(s, me, foe, b.mv).dmg - estimate(s, me, foe, a.mv).dmg); if (dmg.length) return dmg[0].a; }
    return sc[rng.int(sc.length)].a;
  }
  const scored = scoreMoves(s, side);
  if (tier >= 3) return champion(s, side, scored, rng) || pickClever(s, side, scored, rng);
  return pickClever(s, side, scored, rng);
}
function pickClever(s, side, scored, rng) {
  const me = active(s, side), foe = active(s, 1 - side), sd = s.sides[side];
  const best = scored.reduce((a, b) => (b.score > a.score ? b : a), scored[0] || { score: -1e9 });
  const sw = legalActions(s, side).filter((a) => a.type === 'switch');
  if (sw.length && s.turn - sd.switchedAt >= 3 && alive(foe)) {
    const here = matchup(s, me, foe);
    const alt = chooseSwitch(s, side, 2, rng);
    const there = alt ? matchup(s, sd.party[alt.to], foe) : -9;
    const lm = foe.stay.lastMove && MOVES[foe.stay.lastMove];
    const hurting = lm?.damaging && effOf(s, lm.type, me) >= 2 && effOf(s, lm.type, sd.party[alt.to]) <= 0.5;
    if ((best.score < 22 && there > here + 1.2) || hurting) return alt;
  }
  if (!scored.length) return legalActions(s, side)[0];
  return softmax(rng, scored, 15).a;
}

// ── Champion: one-turn lookahead over the top options of both sides ──
function evaluate(s, side) {
  if (s.result) return s.result.winner === side ? 400 : s.result.winner == null ? 0 : -400;
  let v = 0;
  for (const n of [0, 1]) {
    const sg = n === side ? 1 : -1; const sd = s.sides[n];
    for (const p of sd.party) if (alive(p)) v += sg * (45 + 60 * p.hp / p.maxHp - (p.status ? 12 : 0));
    const a = active(s, n);
    if (alive(a)) { let st = 0; for (const k in a.stages) st += a.stages[k]; v += sg * st * 3; if (a.stay.decoy) v += sg * 8; }
    v -= sg * Object.values(sd.hazards).reduce((x, y) => x + y, 0) * 5;
    v += sg * Object.values(sd.screens).filter((x) => x > 0).length * 4;
  }
  const me = active(s,side), foe = active(s,1-side);
  if (alive(me) && alive(foe)) v += 0.48 * initiative(s,me,foe);
  return v;
}
function champion(s, side, scored, rng) {
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, 3).map((x) => x.a);
  const sw = chooseSwitch(s, side, 3, rng); if (sw) top.push(sw);
  // Treat likely answers as the main line and keep a smaller worst-case
  // term. Always use a shared scenario seed for our competing choices.
  const replies = scoreMoves(s, 1 - side).sort((a,b)=>b.score-a.score).slice(0,3);
  const foeScored = replies.map(x=>x.a);
  const weights = replies.map(x=> Math.exp((x.score - replies[0].score) / 18));
  const fsw = chooseSwitch(s, 1 - side, 2, rng); if (fsw) { foeScored.push(fsw); weights.push(replies[0]?.score < 24 ? 0.35 : 0.05); }
  if (!foeScored.length) { foeScored.push(legalActions(s, 1 - side)[0]); weights.push(1); }
  const sum = weights.reduce((a,b)=>a+b,0);
  // known-information model: unrevealed foe items are hidden from the search
  const base = JSON.parse(JSON.stringify(s)); const foeP = base.sides[1 - side].party;
  for (const p of foeP) if (!p.revealed.item) p.item = null;
  const snapshot = JSON.stringify(base);
  let best = null, bv = -1e9;
  top.forEach((mine, i) => {
    const vals = [];
    foeScored.forEach((theirs, j) => {
      if (!theirs) return;
      const c = JSON.parse(snapshot); c.rng = hashSeed(`${s.rng}:scenario:${j}`);
      const ch = []; ch[side] = mine; ch[1 - side] = theirs;
      let r = step(c, ch, { mutate: true }).state; let guard = 0;
      while ((r.phase === 'pivot' || r.phase === 'replace') && guard++ < 4) { const c2 = []; for (const nd of r.need) c2[nd.side] = chooseSwitch(r, nd.side, nd.side === side ? 3 : 2, rng); r = step(r, c2, { mutate: true }).state; }
      vals.push(evaluate(r, side));
    });
    if (!vals.length) return;
    const v = 0.1 * Math.min(...vals) + 0.9 * vals.reduce((a,b,j)=>a+b*weights[j],0) / sum + (scored.find((x) => x.a === mine)?.score || 0) * 0.19;
    if (v > bv) { bv = v; best = mine; }
  });
  return best;
}

// ── headless AI vs AI ──
export function runBattle(cfg, o = {}) {
  let s = createBattle(cfg); const events = o.events ? [...s.startEvents] : null;
  const maxSteps = o.maxSteps || 2000; let steps = 0;
  const tiers = [cfg.sides[0].ai ?? 2, cfg.sides[1].ai ?? 2];
  while (s.phase !== 'over' && steps++ < maxSteps) {
    const ch = [];
    if (s.phase === 'choose') { ch[0] = chooseAction(s, 0, tiers[0]); ch[1] = chooseAction(s, 1, tiers[1]); }
    else for (const nd of s.need) ch[nd.side] = chooseAction(s, nd.side, tiers[nd.side]);
    const r = step(s, ch, { mutate: true }); s = r.state;
    if (events) events.push(...r.events);
    if (o.onStep) o.onStep(s, r.events, ch);
  }
  return { state: s, events, winner: s.result ? s.result.winner : null, turns: s.turn, steps, stuck: s.phase !== 'over' };
}
