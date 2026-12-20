// Move resolution and the 47 effect primitives (docs/design/battle.md section 6). A move's fx list is read twice:
// MOD handlers shape the attack before damage (power, crit, payoffs, pierce...), POST handlers run in order afterwards.
import { MOVES, MOVE_LIST } from '../data/moves.js';
import { ITEMS, isSnack } from '../data/items.js';
import { TYPE_IDS, HAZARDS } from '../data/types.js';
import {
  emit, active, alive, foeActive, frac, abil, tAbil, itemOf, hasType, isAirborne, effOf, statValue, speed, damage, heal, consumeItem,
  changeStats, applyStatus, cureStatus, addTag, removeTag, setField, clearField, faintCheck, benchOptions, switchIn, calcDamage, critChance, hitChance,
  rnd, rint, roll, locksMove, takeItem,
} from './mech.js';

// engine-internal fallback when nothing else is usable
export const DESPERATE = { id: 'desperate_tackle', name: 'Desperate Tackle', type: null, cat: 'S', power: 50, acc: null, pp: 1, pri: 0, fx: [{ p: 'hit' }, { p: 'recoil', pct: 25, always: true }], contact: true, flags: {}, hitsVanish: [], target: 'foe', damaging: true };
const fixedRecoil=(pet,f)=>Math.max(1,Math.floor(pet.maxHp*f.pct/100));
export const desperateRecoil=pet=>fixedRecoil(pet,DESPERATE.fx.find(f=>f.p==='recoil'));
const SKY_TYPE = { heatwave: 'ember', downpour: 'brine', whiteout: 'frost', duststorm: 'sand' };
const has = (mv, p) => mv.fx.some((f) => f.p === p);
const fxOf = (mv, p) => mv.fx.find((f) => f.p === p);

// ── entry point: one queued move action ──
export function runMove(s, side, entry) {
  const user = active(s, side);
  if (!alive(user) || user.uid !== entry.uid) return;
  const st = user.stay;
  st.acted = true;
  if (st.flinch) { st.flinch = false; st.lockIn = null; st.charging = null; emit({ t: 'flinch', side, uid: user.uid }); return; }
  if (st.recharge || entry.action.type === 'wait') { st.recharge = false; emit({ t: 'cant', side, uid: user.uid, why: 'recharge' }); return; }
  if (user.status?.id === 'dozing') {
    if (user.status.turns > 0) {
      user.status.turns--; emit({ t: 'cant', side, uid: user.uid, why: 'dozing' });
      if (user.status.turns <= 0) cureStatus(s, user, 'dozing');
      st.lockIn = null; st.charging = null; return;
    }
    cureStatus(s, user, 'dozing');
  }
  if (user.status?.id === 'jolted' && roll(s, 25)) {
    emit({ t: 'cant', side, uid: user.uid, why: 'jolted' }); st.lockIn = null; st.charging = null;
    if (itemOf(s, user) === 'zap_cell') addTag(s, user, 'charged', {});
    return;
  }
  if (user.vol.dizzy) {
    user.vol.dizzy.turns--;
    if (user.vol.dizzy.turns <= 0) cureStatus(s, user, 'dizzy');
    else if (roll(s, 33)) {
      const A = statValue(s, user, 'mgt', { role: 'atk' }), D = statValue(s, user, 'grd', { role: 'def' });
      const dmg = Math.floor(Math.floor(((Math.floor((2 * user.level) / 5) + 2) * 40 * A) / D) / 50) + 2;
      emit({ t: 'dizzyHit', side, uid: user.uid, amount: Math.min(dmg, user.hp) });
      damage(s, user, dmg, 'self'); st.lockIn = null; st.charging = null; faintCheck(s); return;
    }
  }
  // Last Laugh protects the user until its next actual move. Losing a turn
  // to sleep, flinching or a forced recharge does not count as moving.
  st.grudge = false;
  // which move
  let move, mi = entry.action.index;
  if (st.charging) { move = MOVES[st.charging.move]; mi = st.charging.mi; }
  else if (st.lockIn) { move = MOVES[st.lockIn.move]; mi = st.lockIn.mi; }
  else if (mi < 0 || !user.moves[mi]) move = DESPERATE;
  else move = MOVES[user.moves[mi].id];
  const continuing = !!(st.charging || st.lockIn);
  if (move !== DESPERATE && !continuing) {
    const slot = user.moves[mi];
    const foe = foeActive(s, user);
    slot.pp = Math.max(0, slot.pp - (foe && abil(s, foe) === 'looming' ? 2 : 1));
    if (slot.pp === 0 && itemOf(s, user) === 'thermos') { consumeItem(s, user, 'poured its Thermos'); slot.pp = Math.min(slot.max, 10); }
  }
  if (move !== DESPERATE) st.used[move.id] = true;
  if (move === DESPERATE) emit({ t: 'msg', text: `${user.name} has nothing left to use!` });
  emit({ t: 'move', side, uid: user.uid, move: move.id, name: move.name, type: move.type, cat: move.cat });
  if (move.id !== 'guard' && !has(move, 'guard')) st.guardChain = 0;
  const it = itemOf(s, user);
  if (move!==DESPERATE && locksMove(it) &&
      (!st.choiceLock || !user.moves.some(m=>m.id===st.choiceLock && m.pp>0))) st.choiceLock=move.id;
  if (abil(s, user) === 'pigment' && !st.pigment && move.type && !(user.types.length === 1 && user.types[0] === move.type)) {
    st.pigment = true; user.types = [move.type]; emit({ t: 'typeChange', side, uid: user.uid, types: user.types });
  }
  // callMove
  const cm = fxOf(move, 'callMove');
  if (cm) {
    let called = null;
    if (cm.random) {
      const pool = MOVE_LIST.filter((m) => !has(m, 'callMove') && !has(m, 'sacrifice') && !has(m, 'charge') && !has(m, 'lockIn'));
      called = pool[rint(s, pool.length)];
    } else {
      const f = foeActive(s, user); const lm = f && f.stay.lastMove && MOVES[f.stay.lastMove];
      if (lm && !has(lm, 'callMove') && !has(lm, 'charge')) called = lm;
    }
    st.lastMove = move.id;
    if (!called) { emit({ t: 'fail', side, uid: user.uid, move: move.id, why: 'nothing' }); return; }
    emit({ t: 'move', side, uid: user.uid, move: called.id, name: called.name, type: called.type, cat: called.cat, called: true });
    move = called;
  } else if (!continuing) st.lastMove = move.id;
  executeMove(s, side, user, move, { mi, chase: entry.chase, called: !!cm });
}

function newCtx(s, user, move, o) {
  const target = foeActive(s, user);
  return { s, user, side: user.side, target, move, type: move.type, cat: move.cat, power: move.power, basePower: move.power, critStage: 0, sureCrit: false,
    noMiss: move.acc == null, mul: 1, pierce: {}, atkStat: null, defStat: null, drainPct: 0, payoff: [], mercy: false, dealt: 0, hits: 0, ko: false,
    connected: false, mi: o.mi, chase: o.chase, called: o.called, typeless: move.type == null, firstHitEff: 1, crit: false };
}

function failMove(s, mc, why) {
  emit({ t: 'fail', side: mc.side, uid: mc.user.uid, move: mc.move.id, why });
  mc.user.stay.lockIn = null; mc.user.stay.ramp = null;
}
function missMove(s, mc, why) {
  const { user, target, move } = mc;
  emit({ t: 'miss', side: mc.side, uid: user.uid, move: move.id, why, target: target?.uid });
  user.stay.lockIn = null; user.stay.ramp = null; user.stay.charging = null;
  const cr = move.fx.find((f) => f.p === 'recoil' && f.onMiss);
  if (cr && abil(s, user) !== 'padded') damage(s, user, user.maxHp * cr.onMiss / 100, 'crash');
  if (target && alive(target) && abil(s, target) === 'wound_tight') addTag(s, target, 'woundup', { stacks: 1, max: 3 });
  const sac = fxOf(move, 'sacrifice'); if (sac && sac.effect === 'faint') { user.hp = 0; }
  faintCheck(s);
}

export function executeMove(s, side, user, move, o = {}) {
  const mc = newCtx(s, user, move, o);
  const st = user.stay;
  let target = mc.target;
  // gates
  for (const f of move.fx) if (f.p === 'gate' && !gateOk(s, mc, f)) return failMove(s, mc, 'gate');
  // Casting the same weather twice cannot farm the setup bonus.
  if (move.fx.some(f => f.p === 'weather' && f.id === s.field.sky?.id)) return failMove(s, mc, 'field');
  // Pay-to-boost moves are atomic. A failed cost check must not grant a
  // secondary bonus such as Primeval Howl's extra critical-hit stage.
  if (move.fx.some(f => f.p === 'statSelf' && f.hpCost && user.hp <= user.maxHp * f.hpCost / 100)) return failMove(s, mc, 'hp');
  // two-turn moves
  const ch = move.fx.find((f) => f.p === 'charge' && !f.after);
  if (ch) {
    if (!st.charging) {
      const skip = (ch.skipIf && s.field.sky?.id === ch.skipIf);
      if (!skip && itemOf(s, user) === 'spring_coil') { consumeItem(s, user, 'sprang into action with its Spring Coil'); }
      else if (!skip) {
        if (ch.vanish === 'sky' && [0, 1].some((n) => { const p = active(s, n); return alive(p) && abil(s, p) === 'gravity_core'; })) return failMove(s, mc, 'gravity');
        st.charging = { move: move.id, mi: o.mi, vanish: ch.vanish || null };
        emit({ t: 'charge', side, uid: user.uid, move: move.id, vanish: ch.vanish || null });
        return;
      }
    } else st.charging = null;
  }
  if (move.target === 'foe' && !target) return failMove(s, mc, 'noTarget');
  // lock-in bookkeeping
  const li = fxOf(move, 'lockIn');
  if (li) {
    if (!st.lockIn) st.lockIn = { move: move.id, mi: o.mi, left: li.min - 1 + rint(s, li.max - li.min + 1) };
    else st.lockIn.left--;
  }
  // MOD pass
  for (const f of move.fx) { const h = MOD[f.p]; if (h && h(s, mc, f) === false) return failMove(s, mc, f.p); }
  if (target && move.target === 'foe') {
    // vanished targets
    const v = target.stay.charging?.vanish;
    if (v && !move.hitsVanish.includes(v) && !mc.payoff.some((p) => p.vanish === v)) return missMove(s, mc, 'vanish');
    // guards
    const g = target.stay.guard;
    if (g) {
      if (g.kind === 'bounce' && move.cat === 'U') {
        emit({ t: 'guard', side: target.side, uid: target.uid, kind: 'bounce', reflected: move.id });
        // reflect: the Support move lands on its user instead
        mc.target = user; target = user; mc.bounced = true;
      } else if (g.kind === 'full' && !mc.pierce.guard) {
        if (mc.pierce.guardPct) mc.mul *= mc.pierce.guardPct / 100;
        else {
          emit({ t: 'blocked', side: target.side, uid: target.uid, by: g.move });
          if (g.onContact && move.contact) guardContact(s, target, user, g.onContact);
          if (g.onBlock) guardContact(s, target, user, g.onBlock, move);
          user.stay.lockIn = null; user.stay.ramp = null;
          const cr = move.fx.find((f) => f.p === 'recoil' && f.onMiss);
          if (cr && abil(s, user) !== 'padded') damage(s, user, user.maxHp * cr.onMiss / 100, 'crash');
          if (abil(s, target) === 'wound_tight') addTag(s, target, 'woundup', { stacks: 1, max: 3 });
          const sac = fxOf(move, 'sacrifice'); if (sac && sac.effect === 'faint') user.hp = 0;
          faintCheck(s); return;
        }
      }
    }
    if (target !== user) {
      // accuracy
      if (!roll01(s, hitChance(s, mc))) return missMove(s, mc, 'acc');
      // immunities
      const ta = tAbil(s, target, user);
      const ABSORB = { kiln_heart: 'ember', sponge: 'brine', ground_wire: 'spark', root_drink: 'bloom', sweet_tooth: 'sugar' };
      if (ta && ABSORB[ta] && ABSORB[ta] === (mc.usedType || mc.type)) {
        target.revealed.ability = true;
        emit({ t: 'ability', side: target.side, uid: target.uid, id: ta, text: 'absorbed the move!' });
        if (ta === 'kiln_heart') changeStats(s, target, { flr: 1 }, null);
        if (ta === 'ground_wire') changeStats(s, target, { zip: 1 }, null);
        if (ta === 'root_drink') changeStats(s, target, { mgt: 1 }, null);
        if (ta === 'sponge' || ta === 'sweet_tooth') heal(s, target, target.maxHp / 4, 'ability');
        user.stay.lockIn = null; return;
      }
      if (mc.type === 'sand' && isAirborne(s, target) && !hasType(target, 'gale') && (move.damaging || move.cat === 'U')) return missMove(s, mc, 'airborne');
      if (move.damaging && !mc.typeless && !mc.fixedIgnoresChart && effOf(s, mc.type, target) === 0 && !(mc.dualType && effOf(s, mc.dualType, target) > 0)) return missMove(s, mc, 'immune');
      if (!move.damaging && target.stay.decoy > 0 && !move.flags.sound && !mc.pierce.decoy && move.fx.some((f) => ['status', 'statFoe', 'tag', 'seal', 'encore', 'itemOp', 'abilityOp', 'typeChange', 'statSwap'].includes(f.p))) return failMove(s, mc, 'decoy');
    }
  }
  // damage
  if (move.damaging) doDamage(s, mc);
  else mc.connected = true;
  if (mc.failed) return;
  // POST pass
  for (const f of move.fx) { const h = POST[f.p]; if (h) h(s, mc, f); }
  for (const p of mc.payoff) payoffPost(s, mc, p);
  // recharge after big moves
  if (mc.connected && move.fx.some((f) => f.p === 'charge' && f.after)) st.recharge = true;
  // lock-in end
  if (li && st.lockIn && st.lockIn.left <= 0) { st.lockIn = null; applyStatus(s, user, li.then || 'dizzy', { self: true }); }
  if (move.damaging && mc.dealt > 0 && itemOf(s, user) === 'glass_gem' && alive(user)) damage(s, user, user.maxHp / 10, 'item');
  if (move.damaging && user.stay.sureNext && mc.connected) user.stay.sureNext = false;
  faintCheck(s);
  // item reactions to being hit
  const t = mc.target;
  if (move.damaging && mc.dealt > 0 && t && t !== user && alive(t)) {
    const ti = itemOf(s, t);
    if (ti === 'red_flag' && alive(user) && benchOptions(s, user.side).length && abil(s, user) !== 'unshaken' && !(s.sides[user.side].screens.steadfast > 0)) {
      consumeItem(s, t, 'waved its Red Flag'); forceSwitch(s, user.side, 'random');
    } else if (ti === 'eject_spring' && benchOptions(s, t.side).length) {
      consumeItem(s, t, 'bounced away on its Eject Spring'); requestNeed(s, t.side, 'pivot', { reason: 'eject' });
    }
  }
}

function gateOk(s, mc, f) {
  const { user } = mc;
  if (f.firstTurn && user.stay.turns > 0) return false;
  if (f.foeAttacking) {
    const q = s.queue.find((e) => e.side !== user.side && e.action.type === 'move');
    const foe = foeActive(s, user);
    if (!q || !foe || foe.uid !== q.uid) return false;
    const mv = q.action.index >= 0 && foe.moves[q.action.index] ? MOVES[foe.moves[q.action.index].id] : DESPERATE;
    if (!mv.damaging) return false;
  }
  if (f.notHit && user.stay.hitThisTurn) return false;
  if (f.usedAll && user.moves.some((m) => m.id !== mc.move.id && !user.stay.used[m.id])) return false;
  if (f.once) { if (user.once[mc.move.id]) return false; user.once[mc.move.id] = true; }
  if (f.weather && s.field.sky?.id !== f.weather) return false;
  return true;
}

function guardContact(s, guarder, attacker, eff, move) {
  if (!alive(attacker)) return;
  if (eff.chip) damage(s, attacker, attacker.maxHp / eff.chip, 'guard');
  if (eff.status) applyStatus(s, attacker, eff.status, { user: guarder, src: 'guard' });
  if (eff.tag) addTag(s, attacker, eff.tag, { turns: 3, user: guarder });
  if (eff.st) changeStats(s, attacker, eff.st, guarder);
  if (eff.seal && move) { attacker.stay.seals[move.id] = eff.seal; emit({ t: 'msg', text: `${attacker.name}'s ${move.name} is sealed!` }); }
  faintCheck(s);
}

// ── damage phase ──
const roll01 = (s, p) => p >= 1 || rnd(s) < p;
function doDamage(s, mc) {
  const { user, move } = mc; const target = mc.target;
  const delayed = fxOf(move, 'delayedHit');
  if (delayed && !has(move, 'hit')) { mc.connected = true; return; } // the delayed primitive schedules it in POST
  if (!target || !alive(target)) { mc.connected = false; return; }
  const counter = fxOf(move, 'counter');
  if (counter) {
    const taken = user.stay.dmgTaken.filter((d) => (counter.cat === 'any' || d.cat === counter.cat) && d.fromSide !== user.side);
    if (!taken.length) { mc.failed = true; return failMove(s, mc, 'counter'); }
    const amt = Math.max(1, Math.floor(taken[taken.length - 1].amount * counter.mul));
    return landFixed(s, mc, amt);
  }
  const fx = fxOf(move, 'fixed');
  if (fx && !fx.average) return landFixed(s, mc, fx.level ? user.level : Math.max(1, Math.floor(target.hp / 2)));
  const sac = fxOf(move, 'sacrifice');
  if (sac && sac.effect === 'hpDamage') return landFixed(s, mc, user.hp);
  // hit count
  const mh = fxOf(move, 'multiHit');
  let hits = 1, powers = null;
  if (mh) {
    if (mh.party) hits = Math.max(1, s.sides[user.side].party.filter((p) => alive(p) && !p.status).length);
    else if (mh.n) hits = mh.n;
    else {
      const ab = abil(s, user), it = itemOf(s, user);
      if (ab === 'many_hands') hits = mh.max;
      else {
        if (mh.max === 5) { const r = rnd(s); hits = r < 0.35 ? 2 : r < 0.7 ? 3 : r < 0.85 ? 4 : 5; }
        else hits = mh.min + rint(s, mh.max - mh.min + 1);
        if (it === 'loaded_dice') hits = Math.max(hits, Math.min(4, mh.max));
      }
    }
    if (mh.powers) powers = mh.powers;
    else if (mh.rise) powers = Array.from({ length: hits }, (_, i) => mc.power + i * mh.rise);
  }
  for (let i = 0; i < hits; i++) {
    const t = mc.target; if (!alive(t) || !alive(user)) break;
    const crit = mc.sureCrit || user.stay.sureNext || rnd(s) < critChance(s, mc);
    const pw = powers ? powers[i] ?? powers[powers.length - 1] : mc.power;
    const { dmg, eff } = calcDamage(s, mc, Math.max(1, pw), { crit });
    if (eff === 0) { if (i === 0) missMove(s, mc, 'immune'); mc.failed = i === 0; break; }
    if (i === 0) mc.firstHitEff = eff;
    landHit(s, mc, dmg, { crit, eff, hit: hits > 1 ? i + 1 : undefined });
    mc.crit = mc.crit || crit;
  }
  if (hits > 1 && mc.hits > 0) emit({ t: 'msg', text: `Hit ${mc.hits} time${mc.hits > 1 ? 's' : ''}!`, hits: mc.hits });
}
function landFixed(s, mc, amt) {
  const t = mc.target;
  if (!mc.typeless && mc.type && effOf(s, mc.type, t) === 0) { mc.failed = true; return missMove(s, mc, 'immune'); }
  landHit(s, mc, amt, { fixed: true, eff: 1 });
}
export function landHit(s, mc, dmg, o) {
  const { user, move } = mc; const t = mc.target;
  mc.connected = true;
  // decoys soak hits
  if (t.stay.decoy > 0 && !move.flags.sound && !mc.pierce.decoy && t !== user) {
    t.stay.decoy -= dmg; mc.hits++;
    emit({ t: 'decoy', side: t.side, uid: t.uid, hp: Math.max(0, t.stay.decoy), on: t.stay.decoy > 0, hitBy: move.id, amount: dmg });
    if (t.stay.decoy <= 0) t.stay.decoy = 0;
    return;
  }
  const ta = tAbil(s, t, user);
  if (ta === 'decoy_skin' && !t.once.decoySkin) {
    t.once.decoySkin = true; t.revealed.ability = true;
    emit({ t: 'ability', side: t.side, uid: t.uid, id: 'decoy_skin', text: 'shed its paper shell!' });
    damage(s, t, t.maxHp / 8, 'ability'); mc.hits++; return;
  }
  let d = dmg;
  if (t.stay.guard?.kind === 'endure' && d >= t.hp) { d = t.hp - 1; emit({ t: 'guard', side: t.side, uid: t.uid, kind: 'endure', held: true }); }
  if (mc.mercy && d >= t.hp) d = t.hp - 1;
  if (d >= t.hp && t.hp === t.maxHp) {
    if (ta === 'stubborn') { d = t.hp - 1; t.revealed.ability = true; emit({ t: 'ability', side: t.side, uid: t.uid, id: 'stubborn', text: 'hung on stubbornly!' }); }
    else if (itemOf(s, t) === 'sturdy_sash') { d = t.hp - 1; consumeItem(s, t, 'hung on with its Sturdy Sash'); }
  }
  const wasDozing = t.status?.id === 'dozing';
  s.lastHit = d >= t.hp ? { side: user.side, uid: user.uid, target: t.uid } : null;
  const dealt = d > 0 ? damage(s, t, d, 'move', { move: move.id, eff: o.eff, crit: o.crit || undefined, hit: o.hit, fixed: o.fixed || undefined, from: user.uid }) : 0;
  if (d <= 0) emit({ t: 'damage', side: t.side, uid: t.uid, amount: 0, hp: t.hp, maxHp: t.maxHp, src: 'move', move: move.id, eff: o.eff, from: user.uid });
  mc.dealt += dealt; mc.hits++;
  t.stay.hitThisTurn = true; t.stay.dmgTaken.push({ amount: dealt, cat: mc.cat, fromSide: user.side });
  if (t.stay.disguise) { t.stay.disguise = null; emit({ t: 'ability', side: t.side, uid: t.uid, id: 'illusionist', text: "'s illusion broke!", reveal: true }); }
  if (wasDozing && alive(t)) cureStatus(s, t, 'dozing');
  if ((mc.usedType || mc.type) === 'ember' && t.status?.id === 'chilled' && alive(t)) cureStatus(s, t, 'chilled');
  if (itemOf(s, t) === 'kite_string' && !t.once.kiteSnapped && dealt > 0) { t.once.kiteSnapped = true; emit({ t: 'item', side: t.side, uid: t.uid, id: 'kite_string', text: "'s kite string snapped" }); }
  if (s.field.sky?.id === 'downpour' && (mc.usedType || mc.type) === 'brine' && alive(t)) addTag(s, t, 'drenched', { turns: 3 });
  if (t.hp <= 0) mc.ko = true;
  // contact
  if (move.contact && t !== user) contactEffects(s, user, t, mc);
  const ui = itemOf(s, user);
  if (ui === 'echo_shell' && dealt > 0) heal(s, user, dealt / 8, 'item');
}
function contactEffects(s, user, t, mc) {
  const ta = tAbil(s, t, user);
  const gloves = itemOf(s, user) === 'rubber_gloves';
  if (!gloves && ta) {
    const say = (text) => { t.revealed.ability = true; emit({ t: 'ability', side: t.side, uid: t.uid, id: ta, text }); };
    if (ta === 'static_fur' && roll(s, 30) && applyStatus(s, user, 'jolted', { user: t, src: 'ability' })) say('');
    if (ta === 'hot_shell' && roll(s, 30) && applyStatus(s, user, 'singed', { user: t, src: 'ability' })) say('');
    if (ta === 'bristles') { say('pricked its attacker'); damage(s, user, user.maxHp / 8, 'ability'); }
    if (ta === 'gooey') addTag(s, user, 'sugared', { turns: 3 });
    if (ta === 'pop' && t.hp <= 0) { say('popped!'); damage(s, user, user.maxHp / 4, 'ability'); }
  }
  if (!gloves && itemOf(s, t) === 'prickly_pad') { t.revealed.item = true; emit({ t: 'item', side: t.side, uid: t.uid, id: 'prickly_pad', text: "'s Prickly Pad hurt the attacker" }); damage(s, user, user.maxHp / 6, 'item'); }
  if (abil(s, user) === 'magpie' && !user.item && t.item && alive(user)) { user.item = takeItem(t); emit({ t: 'item', side: user.side, uid: user.uid, id: user.item, text: 'snatched the item!', stolen: true, from: t.uid }); }
  if (user.tags.sugared && alive(user)) changeStats(s, user, { zip: -1 }, null);
}

// ── MOD handlers (before damage). return false to fail. ──
export const MOD = {
  critUp(s, mc, f) { if (f.stages) mc.critStage += f.stages; },
  powerBy(s, mc, f) {
    const { user, target } = mc; if (!target) return;
    if (f.hpLow) { const r = user.hp / user.maxHp; const [lo, hi] = f.hpLow; mc.power = Math.round(hi - (hi - lo) * Math.min(1, r * 1.0)); if (r <= 0.0625) mc.power = hi; }
    if (f.foeHp) mc.power = Math.max(1, Math.round(f.foeHp * target.hp / target.maxHp));
    if (f.hpHigh) mc.power = Math.max(1, Math.round(mc.basePower * user.hp / user.maxHp));
    if (f.zipRatio) { const a = speed(s, user), b = speed(s, target); const r = f.zipRatio === 'user' ? a / b : b / a; mc.power = Math.round(Math.max(60, Math.min(150, 60 + (r - 1) * 60))); }
    if (f.status && (target.status?.id === f.status || target.vol[f.status])) mc.mul *= f.mul || 2;
    if (f.anyStatus && (target.status || Object.keys(target.vol).length)) mc.mul *= f.anyStatus;
    if (f.boosts) { let n = 0; for (const k in user.stages) if (user.stages[k] > 0) n += user.stages[k]; mc.power = f.boosts + 20 * n; }
    if (f.fainted) { const mine = s.sides[user.side].fainted, theirs = s.sides[target.side].fainted; mc.power += f.fainted * Math.max(0, mine - theirs); }
    if (f.maxHpRatio) { const [lo, hi] = f.maxHpRatio; const r = user.maxHp / target.maxHp; mc.power = Math.round(Math.max(lo, Math.min(hi, 80 * r))); }
  },
  revenge(s, mc, f) { if (mc.user.stay.hitThisTurn) mc.mul *= f.mul || 2; },
  rampUp(s, mc, f) { const r = mc.user.stay.ramp; const n = r && r.move === mc.move.id ? r.n + 1 : 0; mc.rampN = n; mc.power = Math.min(f.maxPow || 999, Math.round(mc.power * Math.pow(f.mul || 2, n))); },
  mercy(s, mc) { mc.mercy = true; },
  chase(s, mc, f) { if (mc.chase) mc.mul *= f.mul || 2; },
  pierce(s, mc, f) { Object.assign(mc.pierce, f); if (f.removeScreens && mc.target) { const sd = s.sides[mc.target.side]; for (const k of ['strikeWall', 'flairWall']) if (sd.screens[k] > 0) { sd.screens[k] = 0; emit({ t: 'screen', side: mc.target.side, id: k, on: false }); } } },
  useStat(s, mc, f) { if (f.atk) mc.atkStat = f.atk; if (f.def) mc.defStat = f.def; },
  typeFlex(s, mc, f) {
    if (f.weather) { const sky = s.field.sky?.id; if (sky) { mc.type = SKY_TYPE[sky]; mc.power *= 2; } }
    if (f.dual) mc.dualType = f.dual;
    if (f.random) { mc.type = TYPE_IDS[rint(s, TYPE_IDS.length)]; if (mc.target && effOf(s, mc.type, mc.target) < 1) mc.type = TYPE_IDS[rint(s, TYPE_IDS.length)]; emit({ t: 'msg', text: `The card shows ${mc.type}!`, type: mc.type }); }
  },
  itemOp(s, mc, f) {
    const { user, target } = mc;
    if (f.op === 'fling') { const it = itemOf(s, user); if (!it) return false; mc.power = ITEMS[it].fling || 60; mc.flung = it; }
    if (f.op === 'knock' && target && itemOf(s, target)) mc.mul *= f.mul || 1.5;
  },
  payoff(s, mc, f) {
    const { user } = mc; const t = f.self ? user : mc.target; if (!t) return;
    let ok = false;
    if (f.tag && t.tags[f.tag]) ok = true;
    if (f.field && (s.field.sky?.id === f.field || s.field.ground?.id === f.field)) ok = true;
    if (f.vanish && mc.target && mc.target.stay.charging?.vanish === f.vanish) ok = true;
    if (!ok) return;
    const stacks = f.tag && t.tags[f.tag] ? t.tags[f.tag].stacks : 0;
    if (f.mul) mc.mul *= f.mul;
    if (f.perStack) mc.power += f.perStack * stacks;
    if (f.noMiss) mc.noMiss = true;
    if (f.sureCrit) mc.sureCrit = true;
    if (f.drain) mc.drainOverride = f.drain;
    mc.payoff.push(f);
    emit({ t: 'msg', text: 'Combo!', payoff: f.tag || f.field || f.vanish, uid: user.uid });
  },
  // gate / charge / lockIn / delayedHit / counter / fixed / multiHit handled by the resolver
};

// ── POST handlers ──
const secondaryBlocked = (s, mc) => mc.move.damaging && (abil(s, mc.user) === 'all_in' || (mc.target && itemOf(s, mc.target) === 'rubber_gloves'));
const tgt = (mc) => (mc.target && alive(mc.target) ? mc.target : null);
const POST = {
  drain(s, mc, f) { if (mc.dealt > 0) heal(s, mc.user, mc.dealt * (mc.drainOverride || f.pct) / 100, 'drain'); },
  recoil(s, mc, f) {
    if (f.onMiss) return;
    if (mc.dealt > 0 && (f.always || abil(s, mc.user) !== 'padded')) damage(s, mc.user, f.always ? fixedRecoil(mc.user, f) : mc.dealt * f.pct / 100, 'recoil');
  },
  statSelf(s, mc, f) {
    if (!mc.connected || !alive(mc.user)) return;
    if (f.chance && !roll(s, f.chance)) return;
    if (f.onKo && !mc.ko) return;
    if (f.hpCost) { const c = mc.user.maxHp * f.hpCost / 100; if (mc.user.hp <= c) return failMove(s, mc, 'hp'); damage(s, mc.user, c, 'self'); }
    let st = f.st;
    if (f.inField) for (const k in f.inField) if (s.field.ground?.id === k || s.field.sky?.id === k) st = f.inField[k];
    changeStats(s, mc.user, st, null);
    if (f.later) mc.user.stay.later.push({ turns: f.later.turns, st: f.later.st });
  },
  statFoe(s, mc, f) {
    const t = tgt(mc); if (!t || !mc.connected) return;
    if (f.chance) { if (secondaryBlocked(s, mc) || !roll(s, f.chance)) return; }
    changeStats(s, t, f.st, mc.bounced ? null : mc.user);
  },
  statReset(s, mc, f) {
    if (!mc.connected) return;
    const who = f.who === 'both' ? [mc.user, mc.target] : [mc.target];
    for (const p of who) if (p && alive(p)) { for (const k in p.stages) p.stages[k] = 0; p.critStage = 0; emit({ t: 'stat', side: p.side, uid: p.uid, stat: 'reset', by: 0, now: 0 }); }
  },
  statSwap(s, mc, f) {
    const { user } = mc; const t = tgt(mc);
    if (f.mode === 'ownStats') { user.stay.ownSwap = !user.stay.ownSwap; emit({ t: 'msg', text: `${user.name} swapped its stats around!` }); return; }
    if (!t || t === user) return failMove(s, mc, 'noTarget');
    if (f.mode === 'swapAll') { const a = { ...user.stages }; Object.assign(user.stages, t.stages); Object.assign(t.stages, a); }
    else if (f.mode === 'copy') Object.assign(user.stages, t.stages);
    else if (f.mode === 'invert') for (const k in t.stages) t.stages[k] = -t.stages[k];
    else if (f.mode === 'swapAtk') { for (const k of ['mgt', 'flr']) { const a = user.stages[k]; user.stages[k] = t.stages[k]; t.stages[k] = a; } }
    else if (f.mode === 'rawZip') { const a = user.stats.zip, b = t.stats.zip; user.stay.rawZip = b; t.stay.rawZip = a; }
    emit({ t: 'stat', side: user.side, uid: user.uid, stat: 'swap', by: 0, now: 0, mode: f.mode, with: t.uid });
  },
  status(s, mc, f) {
    if (!mc.connected) return;
    if (f.self) {
      if (!alive(mc.user)) return;
      if (f.id === 'dozing' && mc.user.status) cureStatus(s, mc.user);
      applyStatus(s, mc.user, f.id, { self: true, turns: f.turns });
      return;
    }
    const t = tgt(mc); if (!t) return;
    if (f.chance) { if (secondaryBlocked(s, mc) || !roll(s, f.chance)) return; }
    const ok = applyStatus(s, t, f.id, { user: mc.bounced ? null : mc.user, turns: f.turns, noChip: f.noChip, magnet: f.magnet, sound: mc.move.flags.sound, src: 'move', self: mc.bounced });
    if (!ok && !mc.move.damaging) emit({ t: 'fail', side: mc.side, uid: mc.user.uid, move: mc.move.id, why: 'status' });
  },
  flinch(s, mc, f) {
    const t = tgt(mc); if (!t || !mc.connected || mc.dealt <= 0) return;
    if (t.stay.acted || secondaryBlocked(s, mc) && f.chance < 100) return;
    if (abil(s, t) === 'unshaken' || s.sides[t.side].screens.steadfast > 0) return;
    if (roll(s, f.chance)) t.stay.flinch = true;
  },
  cure(s, mc, f) {
    if (f.party) { for (const p of s.sides[mc.side].party) if (!p.fainted && p.status) { if (p === active(s, mc.side)) cureStatus(s, p); else { emit({ t: 'status', side: mc.side, uid: p.uid, id: p.status.id, on: false }); p.status = null; } } }
    else if (alive(mc.user)) { if (mc.user.status) cureStatus(s, mc.user); if (mc.user.vol.dizzy) cureStatus(s, mc.user, 'dizzy'); }
  },
  guard(s, mc, f) {
    const st = mc.user.stay; const last = s.queue.length === 0;
    const chance = Math.pow(1 / 3, st.guardChain);
    if (last || !roll01(s, chance)) { st.guardChain = 0; return failMove(s, mc, 'guard'); }
    st.guardChain++;
    st.guard = { kind: f.kind, move: mc.move.id, onContact: f.onContact || null, onBlock: f.onBlock || null };
    emit({ t: 'guard', side: mc.side, uid: mc.user.uid, kind: f.kind });
  },
  decoy(s, mc, f) {
    const u = mc.user; const cost = Math.floor(u.maxHp * (f.hpCost || 25) / 100);
    if (u.stay.decoy > 0 || u.hp <= cost) return failMove(s, mc, 'decoy');
    damage(s, u, cost, 'self'); u.stay.decoy = cost;
    emit({ t: 'decoy', side: u.side, uid: u.uid, hp: cost, on: true });
  },
  screen(s, mc, f) {
    const sd = s.sides[mc.side]; const tape = itemOf(s, mc.user) === 'stagehand_tape' ? 3 : 0;
    const ids = f.id === 'both' ? ['strikeWall', 'flairWall'] : [f.id];
    let any = false;
    for (const id of ids) { if (sd.screens[id] > 0) continue; sd.screens[id] = (f.turns || 5) + tape; any = true; emit({ t: 'screen', side: mc.side, id, on: true, turns: sd.screens[id] }); }
    if (!any) failMove(s, mc, 'screen');
  },
  pivot(s, mc, f) { if (alive(mc.user) && mc.connected && benchOptions(s, mc.side).length) requestNeed(s, mc.side, 'pivot', { noHazards: !!f.noHazards, reason: 'pivot' }); },
  baton(s, mc) { if (alive(mc.user) && benchOptions(s, mc.side).length) requestNeed(s, mc.side, 'pivot', { baton: true, reason: 'baton' }); else failMove(s, mc, 'noAlly'); },
  forceOut(s, mc, f) {
    const t = tgt(mc); if (!t || !mc.connected || t === mc.user) return;
    if (abil(s, t) === 'unshaken' || s.sides[t.side].screens.steadfast > 0) { emit({ t: 'fail', side: mc.side, uid: mc.user.uid, move: mc.move.id, why: 'anchored' }); return; }
    const sd = s.sides[t.side];
    if (sd.wild && s.format === 'wild') { if (mc.user.level >= t.level) { s.result = { winner: null, reason: 'blownAway' }; emit({ t: 'msg', text: `${t.name} was blown away!` }); } return; }
    if (!benchOptions(s, t.side).length) return;
    forceSwitch(s, t.side, f.pick === 'last' ? 'last' : 'random');
  },
  sacrifice(s, mc, f) {
    const u = mc.user; const sd = s.sides[mc.side];
    if (f.effect === 'compost') { sd.compost = true; emit({ t: 'msg', text: `${u.name} returns to the soil...` }); u.hp = 0; }
    else if (f.effect === 'revive') {
      const dead = sd.party.find((p) => p.fainted && p !== u);
      if (!dead) return failMove(s, mc, 'noFainted');
      dead.fainted = false; dead.hp = Math.max(1, Math.floor(dead.maxHp / 2)); sd.fainted = Math.max(0, sd.fainted - 1);
      emit({ t: 'heal', side: mc.side, uid: dead.uid, amount: dead.hp, hp: dead.hp, maxHp: dead.maxHp, src: 'revive', revived: true });
      u.hp = 0;
    } else if (f.effect === 'grudge') { u.stay.grudge = true; emit({ t: 'msg', text: `${u.name} is ready to have the last laugh.` }); }
    else if (f.effect === 'faint' || f.effect === 'hpDamage') { if (alive(u)) u.hp = 0; }
    faintCheck(s);
  },
  weather(s, mc, f) { if (!setField(s, 'sky', f.id, f.turns, mc.user)) failMove(s, mc, 'field'); },
  ground(s, mc, f) { if (!setField(s, 'ground', f.id, f.turns, mc.user)) failMove(s, mc, 'field'); },
  hazard(s, mc, f) {
    const side = 1 - mc.side; const hz = s.sides[side].hazards; const max = Math.min(f.layers || 99, HAZARDS[f.id].max);
    if (hz[f.id] >= max) { if (!mc.move.damaging) failMove(s, mc, 'hazard'); return; }
    hz[f.id]++; emit({ t: 'hazard', side, id: f.id, layers: hz[f.id], on: true });
  },
  sweep(s, mc, f) {
    const clearHaz = (side) => { const hz = s.sides[side].hazards; for (const h in hz) if (hz[h]) { hz[h] = 0; emit({ t: 'hazard', side, id: h, layers: 0, on: false }); } };
    if (f.ownHazards || f.allHazards) clearHaz(mc.side);
    if (f.allHazards) clearHaz(1 - mc.side);
    if (f.weather) clearField(s, 'sky');
    if (f.ground) clearField(s, 'ground');
    if (f.grounds && s.field.ground && f.grounds.includes(s.field.ground.id)) clearField(s, 'ground');
    const clrScreens = (side) => { const sc = s.sides[side].screens; for (const k in sc) if (sc[k] > 0) { sc[k] = 0; emit({ t: 'screen', side, id: k, on: false }); } };
    if (f.foeScreens || f.allScreens) clrScreens(1 - mc.side);
    if (f.allScreens) clrScreens(mc.side);
    if (f.decoy && mc.target && mc.target.stay.decoy > 0) { mc.target.stay.decoy = 0; emit({ t: 'decoy', side: mc.target.side, uid: mc.target.uid, hp: 0, on: false }); }
    if (f.tags) for (const p of [mc.user, mc.target]) if (p) for (const k of Object.keys(p.tags)) removeTag(s, p, k);
  },
  heal(s, mc, f) {
    const u = mc.user; const sd = s.sides[mc.side];
    if (f.delay) { sd.slotHeals.push({ turns: f.delay, pct: f.pct, cure: !!f.cure, name: mc.move.name }); emit({ t: 'msg', text: `${u.name} prepared ${mc.move.name}.` }); return; }
    if (f.party) { let any = false; for (const p of sd.party) if (alive(p) && p.hp < p.maxHp) { any = true; if (p === u) heal(s, p, p.maxHp * f.pct / 100, 'move'); else { const a = Math.min(p.maxHp - p.hp, Math.floor(p.maxHp * f.pct / 100)); p.hp += a; emit({ t: 'heal', side: mc.side, uid: p.uid, amount: a, hp: p.hp, maxHp: p.maxHp, src: 'move', bench: true }); } } if (!any) failMove(s, mc, 'full'); return; }
    let pct = f.pct;
    if (f.weather && s.field.sky) pct = f.weather[s.field.sky.id] ?? f.weather.other ?? pct;
    if (f.field) for (const k in f.field) if (s.field.ground?.id === k || s.field.sky?.id === k) pct = f.field[k];
    if (u.hp >= u.maxHp) { if (!mc.move.fx.some((x) => x.p === 'status' || x.p === 'cure' || x.p === 'payoff')) failMove(s, mc, 'full'); return; }
    heal(s, u, u.maxHp * pct / 100, 'move');
  },
  encore(s, mc, f) {
    const t = tgt(mc); const lm = t?.stay.lastMove;
    const slot = lm && t.moves.find((m) => m.id === lm);
    if (!t || !slot || slot.pp <= 0 || t.stay.encore || has(MOVES[lm], 'callMove')) return failMove(s, mc, 'encore');
    t.stay.encore = { move: lm, turns: f.turns || 3 }; emit({ t: 'msg', text: `${t.name} must keep using ${MOVES[lm].name}!` });
  },
  seal(s, mc, f) {
    const t = tgt(mc); const lm = t?.stay.lastMove; const slot = lm && t.moves.find((m) => m.id === lm);
    if (!t || !slot) { if (!mc.move.damaging) failMove(s, mc, 'seal'); return; }
    if (f.pp) { slot.pp = Math.max(0, slot.pp - f.pp); emit({ t: 'msg', text: `${MOVES[lm].name} lost ${f.pp} PP!` }); }
    if (f.turns) { t.stay.seals[lm] = f.turns; emit({ t: 'msg', text: `${t.name}'s ${MOVES[lm].name} is sealed!` }); }
  },
  itemOp(s, mc, f) {
    const { user } = mc; const t = tgt(mc);
    const say = (p, text, extra) => emit({ t: 'item', side: p.side, uid: p.uid, id: p.item, text, ...extra });
    switch (f.op) {
      case 'destroy': if (t && t.item && isSnack(t.item)) { emit({ t: 'item', side: t.side, uid: t.uid, id: t.item, text: ' was burned away!', consumed: true }); takeItem(t); } break;
      case 'lock': if (t && t.item) { t.stay.itemLock = f.turns || 5; say(t, "'s item is sealed in sand!"); } else failMove(s, mc, 'item'); break;
      case 'fling': if (mc.flung) { const id = mc.flung; takeItem(user); user.itemUsed = id; emit({ t: 'item', side: user.side, uid: user.uid, id, text: ' was flung!', consumed: true });
        if (t && mc.dealt > 0) { if (id === 'hot_coal') applyStatus(s, t, 'singed', { user }); if (id === 'zap_cell') applyStatus(s, t, 'jolted', { user }); if (id === 'prickly_pad') applyStatus(s, t, 'blighted', { user }); } } break;
      case 'restore': if (!user.item && user.itemUsed) { user.item = user.itemUsed; user.itemUsed = null; say(user, ' got its item back!'); } else failMove(s, mc, 'item'); break;
      case 'knock': if (t && t.item && mc.dealt > 0) { emit({ t: 'item', side: t.side, uid: t.uid, id: t.item, text: ' was knocked away!', consumed: true }); takeItem(t); } break;
      case 'steal': if (t && t.item && !user.item && mc.dealt > 0) { user.item = takeItem(t); emit({ t: 'item', side: user.side, uid: user.uid, id: user.item, text: ' stole an item!', stolen: true, from: t.uid }); } break;
      case 'swap': if (t && (t.item || user.item)) { const a = takeItem(user); user.item = takeItem(t); t.item = a; emit({ t: 'msg', text: `${user.name} and ${t.name} swapped items!` }); } else failMove(s, mc, 'item'); break;
      case 'eat': if (t && t.item && isSnack(t.item) && mc.dealt > 0) { emit({ t: 'item', side: t.side, uid: t.uid, id: t.item, text: ' was gulped down!', consumed: true }); takeItem(t); heal(s, user, user.maxHp / 4, 'item'); } break;
    }
  },
  abilityOp(s, mc, f) {
    const { user } = mc; const t = tgt(mc); if (!t) return failMove(s, mc, 'noTarget');
    const ua = abil(s, user), ta = abil(s, t);
    if (f.op === 'swap') { if (!ta || !ua) return failMove(s, mc, 'ability'); user.stay.abilityOverride = ta; t.stay.abilityOverride = ua; emit({ t: 'msg', text: `${user.name} and ${t.name} swapped abilities!` }); }
    if (f.op === 'copy') { if (!ta) return failMove(s, mc, 'ability'); user.stay.abilityOverride = ta; emit({ t: 'msg', text: `${user.name} traced ${t.name}'s ability!` }); }
    if (f.op === 'suppress') { t.stay.suppressed = true; emit({ t: 'msg', text: `${t.name}'s ability was rewritten into nothing!` }); }
    t.revealed.ability = true;
  },
  typeChange(s, mc, f) {
    const p = f.who === 'self' ? mc.user : tgt(mc); if (!p) return;
    const type = f.firstMove ? MOVES[p.moves[0]?.id]?.type : f.type;
    if (!type || (p.types.length === 1 && p.types[0] === type)) return failMove(s, mc, 'type');
    p.types = [type]; emit({ t: 'typeChange', side: p.side, uid: p.uid, types: p.types });
  },
  tag(s, mc, f) {
    if (!mc.connected) return;
    const p = f.who === 'self' ? mc.user : tgt(mc); if (!p) return;
    if (f.remove) { removeTag(s, p, f.id); return; }
    if (f.chance) { if (secondaryBlocked(s, mc) || !roll(s, f.chance)) return; }
    const ok = addTag(s, p, f.id, { turns: f.turns, stacks: f.stacks, max: f.max, user: mc.user });
    if (!ok && !mc.move.damaging && mc.move.fx.length === 1) failMove(s, mc, 'tag');
  },
  delayedHit(s, mc, f) {
    if (!mc.connected) return;
    const u = mc.user; const side = 1 - mc.side;
    const sd = s.sides[side];
    if (sd.delayed.some((d) => d.move === mc.move.id && d.fromUid === u.uid)) return failMove(s, mc, 'already');
    const cat = mc.cat; const atkKey = cat === 'S' ? 'mgt' : 'flr';
    sd.delayed.push({ turns: f.turns, power: f.power || mc.move.power, type: mc.type, cat, atk: statValue(s, u, atkKey, { role: 'atk' }), level: u.level, stab: hasType(u, mc.type), move: mc.move.id, name: mc.move.name, fromUid: u.uid, fromSide: mc.side });
    emit({ t: 'msg', text: `${u.name} set up ${mc.move.name}!`, delayed: mc.move.id });
  },
  rampUp(s, mc) { if (mc.connected) mc.user.stay.ramp = { move: mc.move.id, n: mc.rampN }; },
  critUp(s, mc, f) {
    if (f.self) changeStats(s, mc.user, { crit: f.self }, null);
    if (f.nextSure) { mc.user.stay.sureNext = true; emit({ t: 'msg', text: `${mc.user.name} lines up a perfect shot.` }); }
  },
  fixed(s, mc, f) {
    if (!f.average) return;
    const t = tgt(mc); if (!t) return;
    const avg = Math.floor((mc.user.hp + t.hp) / 2);
    for (const p of [mc.user, t]) { const v = Math.min(p.maxHp, avg); if (v > p.hp) heal(s, p, v - p.hp, 'move'); else if (v < p.hp) damage(s, p, p.hp - v, 'move'); }
  },
  loot(s, mc, f) {
    if (!mc.connected || mc.user.once.loot) return; mc.user.once.loot = true;
    const amt = f.coins * mc.user.level * (abil(s, mc.user) === 'coin_nose' ? 2 : 1);
    s.sides[mc.side].coins += amt; emit({ t: 'coins', side: mc.side, amount: amt });
  },
};
function payoffPost(s, mc, f) {
  const t = f.self ? mc.user : mc.target;
  if (f.status && mc.connected && tgt(mc)) applyStatus(s, mc.target, f.status, { user: mc.user });
  if (f.flinch && tgt(mc) && !mc.target.stay.acted && abil(s, mc.target) !== 'unshaken') mc.target.stay.flinch = true;
  if (f.endField) { if (s.field.sky?.id === f.field) clearField(s, 'sky'); if (s.field.ground?.id === f.field) clearField(s, 'ground'); }
  if (f.cure && alive(mc.user) && mc.user.status) cureStatus(s, mc.user);
  if (f.removeTag && t && t.tags[f.tag]) removeTag(s, t, f.tag);
  if (f.removeTag && f.vanish && mc.target?.stay.charging?.vanish === f.vanish) { mc.target.stay.charging = null; emit({ t: 'msg', text: `${mc.target.name} was knocked out of the sky!` }); }
  if (f.consume && f.tag && t && t.tags[f.tag] && abil(s, mc.user) !== 'combo_artist') removeTag(s, t, f.tag);
}

// ── switching helpers used by primitives and items ──
export function forceSwitch(s, side, pick) {
  const opts = benchOptions(s, side); if (!opts.length) return false;
  const sd = s.sides[side]; let idx = -1;
  if (pick === 'last' && sd.lastOut) idx = opts.find((i) => sd.party[i].uid === sd.lastOut) ?? -1;
  if (idx < 0) idx = opts[rint(s, opts.length)];
  switchIn(s, side, idx, 'forced');
  return true;
}
export function requestNeed(s, side, kind, o = {}) {
  if (s.need.some((n) => n.side === side)) return;
  s.need.push({ side, kind, ...o });
  emit({ t: 'need', side, kind });
}
