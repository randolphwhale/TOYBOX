// Battle mechanics shared by the turn loop (core.js), the effect primitives (fx.js) and the AI: accessors, stat stages,
// statuses, damage, healing, switching, hazards, faints, and the ability / held-item hooks (by id).
import { MOVES } from '../data/moves.js';
import { SPECIES } from '../data/species.js';
import { ITEMS, isSnack } from '../data/items.js';
import { single, FIELDS, HAZARDS, MAJOR } from '../data/types.js';
import { rnd, rint, roll } from './rng.js';

// ── event sink (set by step) ──
let EV = [];
export const setSink = (arr) => { const prev = EV; EV = arr; return prev; };
export const emit = (e) => { EV.push(e); };

// ── accessors ──
export const sideOf = (s, n) => s.sides[n];
export const active = (s, n) => { const sd = s.sides[n]; return sd && sd.active >= 0 ? sd.party[sd.active] : null; };
export const alive = (p) => !!p && !p.fainted && p.hp > 0;
export const foeActive = (s, p) => { const f = active(s, 1 - p.side); return alive(f) ? f : null; };
export const frac = (p, d) => Math.max(1, Math.floor(p.maxHp / d));
const aura = (s, id) => [0, 1].some((n) => { const p = active(s, n); return alive(p) && abil(s, p) === id; });
export function abil(s, p) { if (!p || p.stay.suppressed) return null; return p.stay.abilityOverride || p.ability; }
// ability as seen by an attacker (Blunt ignores the target's ability)
export const tAbil = (s, target, user) => (user && abil(s, user) === 'blunt' ? null : abil(s, target));
export const locksMove = id => id==='bold_bandana'||id==='thinking_cap'||id==='racing_stripe';
// Permanent removal releases the move lock. A temporary seal or field
// merely suspends its effect, just like the item's accompanying stat boost.
export function takeItem(p){
  const id=p.item;
  p.item=null;
  p.stay.choiceLock=null;
  return id;
}
export function itemOf(s, p) {
  if (!p || !p.item || s.rules.noItems || p.stay.itemLock > 0) return null;
  if (aura(s, 'butterfingers_field')) return null;
  return p.item;
}
export const hasType = (p, t) => p.types.includes(t);
export function isAirborne(s, p) {
  if (aura(s, 'gravity_core')) return false;
  if (p.tags.tangled) return false;
  if (s.field.ground?.id === 'zerog') return true;
  return abil(s, p) === 'hoverer' || !!p.tags.airborne || (itemOf(s, p) === 'kite_string' && !p.once.kiteSnapped) || hasType(p, 'gale');
}
export const grounded = (s, p) => !isAirborne(s, p);
export function effOf(s, type, target) {
  const grav = aura(s, 'gravity_core');
  let m = 1;
  for (const d of target.types) { let x = single(type, d, !!s.rules.inverse); if (grav && type === 'sand' && d === 'gale' && x === 0) x = 1; m *= x; }
  return m;
}
export const stageMul = (n) => (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
export const accMul = (n) => (n >= 0 ? (3 + n) / 3 : 3 / (3 - n));
export function statValue(s, p, key, o = {}) {
  let raw = p.stats[key];
  if (key === 'zip' && p.stay.rawZip != null) raw = p.stay.rawZip;
  if (p.stay.ownSwap) { const sw = { mgt: 'flr', flr: 'mgt', grd: 'wil', wil: 'grd' }[key]; if (sw) raw = p.stats[sw]; }
  let st = o.ignoreStages ? 0 : p.stages[key] || 0;
  if (o.role === 'atk' && o.crit && st < 0) st = 0;
  if (o.role === 'def' && o.ignorePos && st > 0) st = 0;
  let v = raw * stageMul(st);
  const it = itemOf(s, p); const ab = abil(s, p);
  if (key === 'mgt' && ab === 'sore_loser' && p.status) v *= 1.5;
  if (key === 'wil' && it === 'chunky_vest') v *= 1.5;
  if ((key === 'grd' || key === 'wil') && it === 'handmedown_shell' && SPECIES[p.species]?.evolves.length) v *= 1.5;
  return Math.max(1, v);
}
export function speed(s, p) {
  let v = statValue(s, p, 'zip');
  if (p.status?.id === 'chilled') v *= 0.5;
  if (p.tags.tangled) v *= 0.75;
  if (s.sides[p.side].screens.tailwind > 0) v *= 2;
  if (abil(s, p) === 'weather_runner' && s.field.sky) v *= 1.5;
  const it = itemOf(s, p);
  if (it === 'racing_stripe') v *= 1.5;
  if (it === 'training_weights') v *= 0.5;
  return v;
}

// ── HP ──
export function damage(s, p, amount, src, extra = {}) {
  if (!alive(p) || amount <= 0) return 0;
  const a = Math.min(p.hp, Math.max(1, Math.floor(amount)));
  p.hp -= a;
  emit({ t: 'damage', side: p.side, uid: p.uid, amount: a, hp: p.hp, maxHp: p.maxHp, src, ...extra });
  if (p.hp > 0) snackCheck(s, p);
  return a;
}
export function heal(s, p, amount, src) {
  if (!alive(p) || p.hp >= p.maxHp || amount <= 0) return 0;
  const a = Math.min(p.maxHp - p.hp, Math.max(1, Math.floor(amount)));
  p.hp += a;
  emit({ t: 'heal', side: p.side, uid: p.uid, amount: a, hp: p.hp, maxHp: p.maxHp, src });
  return a;
}
export function consumeItem(s, p, text) {
  const id = p.item; if (!id) return;
  p.itemUsed = takeItem(p); p.revealed.item = true;
  emit({ t: 'item', side: p.side, uid: p.uid, id, text, consumed: true });
}
function snackCheck(s, p) {
  const it = itemOf(s, p); if (!it || !isSnack(it)) return;
  const sweet = abil(s, p) === 'sweet_tooth' ? 1.5 : 1;
  if (it === 'juice_box' && p.hp <= p.maxHp / 2) { consumeItem(s, p, 'drank its Juice Box'); heal(s, p, (p.maxHp / 4) * sweet, 'item'); }
  else if (p.hp <= p.maxHp / 4) {
    const st = { fizzy_pop: 'zip', spice_drop: 'mgt', brain_freeze: 'flr' }[it];
    if (st) { consumeItem(s, p, 'snacked on its ' + ITEMS[it].name); changeStats(s, p, { [st]: 1 }, null); }
  }
}

// ── stat stages ──
export function changeStats(s, p, st, byFoe, o = {}) {
  if (!alive(p)) return false;
  const ab = abil(s, p); let any = false;
  const drops = Object.values(st).some((v) => v < 0);
  if (byFoe && drops) {
    if (ab === 'rustproof' && !(byFoe && abil(s, byFoe) === 'blunt')) { emit({ t: 'ability', side: p.side, uid: p.uid, id: 'rustproof', text: 'Its stats cannot be lowered!' }); p.revealed.ability = true; return false; }
    if (itemOf(s, p) === 'mirror_shard' && !o.reflected) {
      consumeItem(s, p, 'reflected the drop with its Mirror Shard');
      const back = {}; for (const k in st) if (st[k] < 0) back[k] = st[k];
      changeStats(s, byFoe, back, p, { reflected: true }); return false;
    }
  }
  for (const k in st) {
    let by = st[k]; if (!by) continue;
    if (ab === 'backwards') by = -by;
    if (ab === 'wholehearted') by *= 2;
    if (k === 'crit') { const before = p.critStage; p.critStage = Math.max(0, Math.min(3, p.critStage + by)); if (p.critStage !== before) { any = true; emit({ t: 'stat', side: p.side, uid: p.uid, stat: 'crit', by: p.critStage - before, now: p.critStage }); } continue; }
    const before = p.stages[k] || 0, now = Math.max(-6, Math.min(6, before + by));
    if (now === before) { emit({ t: 'stat', side: p.side, uid: p.uid, stat: k, by: 0, now }); continue; }
    p.stages[k] = now; any = true;
    emit({ t: 'stat', side: p.side, uid: p.uid, stat: k, by: now - before, now });
  }
  return any;
}

// ── statuses ──
const TYPE_IMMUNE = { singed: ['ember'], chilled: ['frost'], jolted: ['spark', 'sand'], blighted: ['gear'], leeched: ['bloom'] };
export function canStatus(s, p, id, o = {}) {
  if (!alive(p)) return false;
  const major = MAJOR.includes(id);
  if (major && p.status) return false;
  if (!major && p.vol[id]) return false;
  if ((TYPE_IMMUNE[id] || []).some((t) => hasType(p, t))) return false;
  const ab = o.user ? tAbil(s, p, o.user) : abil(s, p);
  if (!o.self && s.sides[p.side].screens.ward > 0) return false;
  if (id === 'chilled' && (s.field.sky?.id === 'heatwave' || ab === 'warm_blooded')) return false;
  if (id === 'dozing' && s.field.ground?.id === 'livewire' && grounded(s, p)) return false;
  if ((id === 'dizzy' || id === 'rattled') && ab === 'clear_head') return false;
  if (id === 'snared' && s.sides[p.side].screens.steadfast > 0) return false;
  if (!o.self && o.user && p.stay.decoy > 0 && !o.sound && o.user.side !== p.side) return false;
  return true;
}
export function applyStatus(s, p, id, o = {}) {
  if (!canStatus(s, p, id, o)) return false;
  if (MAJOR.includes(id)) {
    p.status = { id, turns: id === 'dozing' ? (o.turns || 2) : 0, n: id === 'blighted' ? (o.n || 1) : 0 };
  } else {
    const v = { turns: 0 };
    if (id === 'dizzy') v.turns = 2 + rint(s, 3);
    if (id === 'rattled') v.turns = o.turns || 3;
    if (id === 'snared') {
      const grip = o.user && itemOf(s, o.user) === 'grip_tape';
      v.turns = grip ? 7 : 4; v.chip = o.noChip ? 0 : grip ? 6 : 8; v.by = o.user ? o.user.uid : null; v.magnet = !!o.magnet;
    }
    if (id === 'leeched') v.by = o.user ? o.user.side : 1 - p.side;
    p.vol[id] = v;
  }
  emit({ t: 'status', side: p.side, uid: p.uid, id, on: true, src: o.src });
  if (itemOf(s, p) === 'cureall_cookie') { consumeItem(s, p, 'ate its Cure-all Cookie'); cureStatus(s, p, id); }
  return true;
}
export function cureStatus(s, p, id) {
  if (!id) { if (p.status) id = p.status.id; else return false; }
  if (MAJOR.includes(id)) { if (!p.status || p.status.id !== id) return false; p.status = null; }
  else { if (!p.vol[id]) return false; delete p.vol[id]; }
  emit({ t: 'status', side: p.side, uid: p.uid, id, on: false });
  return true;
}
export function addTag(s, p, id, o = {}) {
  if (!alive(p)) return false;
  if (id === 'drenched' && abil(s, p) === 'sponge') return false;
  const pin = o.user && itemOf(s, o.user) === 'tag_pin' ? 2 : 0;
  const cur = p.tags[id];
  if (o.stacks) {
    const max = o.max || 3; const n = Math.min(max, (cur?.stacks || 0) + o.stacks);
    if (cur && cur.stacks >= max) return false;
    p.tags[id] = { stacks: n, turns: 0 };
  } else {
    const turns = o.turns ? o.turns + pin : 0;
    if (cur && (!turns || cur.turns >= turns)) return false;
    p.tags[id] = { stacks: 1, turns };
  }
  emit({ t: 'tag', side: p.side, uid: p.uid, id, on: true, stacks: p.tags[id].stacks, turns: p.tags[id].turns });
  return true;
}
export function removeTag(s, p, id) {
  if (!p.tags[id]) return false;
  delete p.tags[id];
  emit({ t: 'tag', side: p.side, uid: p.uid, id, on: false });
  return true;
}

// ── field ──
export function setField(s, slot, id, turns, setter) {
  if (s.field[slot]?.id === id) return false;
  const t = setter && itemOf(s, setter) === 'long_forecast' ? 8 : turns || 5;
  s.field[slot] = { id, turns: t };
  emit({ t: 'field', slot, id, on: true, turns: t });
  // starting conditions that a new sky resolves
  if (id === 'heatwave') for (const n of [0, 1]) { const p = active(s, n); if (alive(p) && p.status?.id === 'chilled') cureStatus(s, p, 'chilled'); }
  return true;
}
export function clearField(s, slot) {
  const f = s.field[slot]; if (!f) return false;
  s.field[slot] = null; emit({ t: 'field', slot, id: f.id, on: false });
  return true;
}

// ── faints ──
export function faintCheck(s) {
  for (const n of [0, 1]) {
    const p = active(s, n);
    if (!p || p.fainted || p.hp > 0) continue;
    p.fainted = true; p.hp = 0; p.status = null;
    s.sides[n].fainted++;
    emit({ t: 'faint', side: n, uid: p.uid });
    const by = s.lastHit && s.lastHit.target === p.uid ? s.lastHit : null;
    // Consume credit exactly once. A revived pet can faint again from
    // residual damage, which should not credit a previous attacker.
    if (by) s.lastHit = null;
    s.kos.push({ side: n, uid: p.uid, by: by ? by.uid : null, bySide: by ? by.side : null, turn: s.turn });
    if (by) {
      const k = active(s, by.side);
      if (alive(k) && k.uid === by.uid) {
        if (abil(s, k) === 'snowballer' && (k.once.snowball || 0) < 1) { k.once.snowball = (k.once.snowball || 0) + 1; emit({ t: 'ability', side: k.side, uid: k.uid, id: 'snowballer', text: 'is on a roll!' }); changeStats(s, k, { mgt: 1 }, null); }
        if (p.stay.grudge) { emit({ t: 'msg', text: `${p.name}'s Last Laugh takes ${k.name} down too!` }); k.hp = 0; faintCheck(s); }
      }
    }
  }
}
export const aliveCount = (s, n) => s.sides[n].party.filter(alive).length;
export const benchOptions = (s, n) => s.sides[n].party.map((p, i) => i).filter((i) => i !== s.sides[n].active && alive(s.sides[n].party[i]));

// ── switching ──
export function freshStay() {
  return { turns: 0, used: {}, lastMove: null, lockIn: null, charging: null, recharge: false, guardChain: 0, guard: null, decoy: 0, choiceLock: null, encore: null,
    seals: {}, abilityOverride: null, suppressed: false, pigment: false, later: [], rawZip: null, ownSwap: false, ramp: null, sureNext: false, grudge: false,
    itemLock: 0, hitThisTurn: false, dmgTaken: [], flinch: false, acted: false, disguise: null };
}
export function leaveField(s, p, reason) {
  if (!p) return;
  const sd = s.sides[p.side];
  if (alive(p)) {
    const ab = abil(s, p);
    if (ab === 'catnap' && p.hp < p.maxHp) { emit({ t: 'ability', side: p.side, uid: p.uid, id: 'catnap', text: 'took a quick catnap' }); heal(s, p, p.maxHp / 3, 'ability'); }
    if (ab === 'caretaker') sd.caretaker = true;
    if (ab === 'relay' && (reason === 'pivot' || reason === 'baton')) sd.relay = true;
    emit({ t: 'switchOut', side: p.side, uid: p.uid, reason });
  }
  // snares this pet set on the foe end
  const f = active(s, 1 - p.side);
  if (f && f.vol.snared && f.vol.snared.by === p.uid) cureStatus(s, f, 'snared');
  if (f && f.stay.rawZip != null && p.stay.rawZip != null) f.stay.rawZip = null;
  p.vol = {}; p.tags = {}; p.critStage = 0; for (const k in p.stages) p.stages[k] = 0;
  p.types = [...p.baseTypes];
  if (p.status?.id === 'blighted') p.status.n = 1;
  p.stay = freshStay();
  sd.lastOut = p.uid;
}
export function switchIn(s, side, idx, reason, o = {}) {
  const sd = s.sides[side];
  const out = active(s, side);
  const pass = o.baton && out ? { stages: { ...out.stages }, crit: out.critStage, decoy: out.stay.decoy } : null;
  if (out && out !== sd.party[idx]) leaveField(s, out, reason);
  sd.active = idx;
  const p = sd.party[idx];
  p.stay = freshStay(); p.entered = true;
  emit({ t: 'switchIn', side, uid: p.uid, name: p.name, species: p.species, hp: p.hp, maxHp: p.maxHp, level: p.level, reason, idx });
  if (pass) { Object.assign(p.stages, pass.stages); p.critStage = pass.crit; p.stay.decoy = pass.decoy; if (pass.decoy) emit({ t: 'decoy', side, uid: p.uid, hp: pass.decoy, on: true }); }
  if (sd.relay) { sd.relay = false; changeStats(s, p, { zip: 1 }, null); }
  if (sd.caretaker) { sd.caretaker = false; if (p.status) cureStatus(s, p); }
  if (sd.compost) { sd.compost = false; heal(s, p, p.maxHp, 'compost'); if (p.status) cureStatus(s, p); }
  // Tidy Paws clears before the hazards bite
  if (abil(s, p) === 'tidy_paws' && Object.values(sd.hazards).some((v) => v)) {
    emit({ t: 'ability', side, uid: p.uid, id: 'tidy_paws', text: 'tidied up the hazards' });
    for (const h in sd.hazards) if (sd.hazards[h]) { sd.hazards[h] = 0; emit({ t: 'hazard', side, id: h, layers: 0, on: false }); }
  }
  if (!o.noHazards) entryHazards(s, p);
  if (alive(p)) entryAbility(s, p);
  faintCheck(s);
}
function entryHazards(s, p) {
  const sd = s.sides[p.side], hz = sd.hazards;
  if (itemOf(s, p) === 'heavy_boots') return;
  const gr = grounded(s, p);
  if (hz.caltrops && gr) damage(s, p, p.maxHp * [0, 1 / 8, 1 / 6, 1 / 4][hz.caltrops], 'hazard', { hazard: 'caltrops' });
  if (hz.thornbed && alive(p)) {
    if (hasType(p, 'gear')) { hz.thornbed = 0; emit({ t: 'hazard', side: p.side, id: 'thornbed', layers: 0, on: false, by: 'crushed' }); }
    else if (gr) applyStatus(s, p, 'blighted', { self: true, n: hz.thornbed >= 2 ? 2 : 1, src: 'hazard' });
  }
  if (hz.syrup && alive(p)) {
    if (hasType(p, 'ember')) { hz.syrup = 0; emit({ t: 'hazard', side: p.side, id: 'syrup', layers: 0, on: false, by: 'melted' }); }
    else if (gr) { changeStats(s, p, { zip: -1 }, null); addTag(s, p, 'sugared', { turns: 3 }); }
  }
  if (hz.talismans && alive(p)) {
    if (hasType(p, 'gale')) { hz.talismans = 0; emit({ t: 'hazard', side: p.side, id: 'talismans', layers: 0, on: false, by: 'scattered' }); }
    else applyStatus(s, p, 'marked', { self: true, src: 'hazard' });
  }
}
const ENTRY_FIELD = { sunspot: ['sky', 'heatwave'], squall_caller: ['sky', 'downpour'], snowherald: ['sky', 'whiteout'], dust_wake: ['sky', 'duststorm'], groundskeeper: ['ground', 'overgrowth'] };
export function entryAbility(s, p) {
  const ab = abil(s, p); if (!ab) return;
  const f = foeActive(s, p);
  const say = (text) => { p.revealed.ability = true; emit({ t: 'ability', side: p.side, uid: p.uid, id: ab, text }); };
  if (ENTRY_FIELD[ab]) { const [slot, id] = ENTRY_FIELD[ab]; if (s.field[slot]?.id !== id) { say('changed the field'); setField(s, slot, id, 4, p); } }
  else if (ab === 'grand_entrance' && f) { say('made a grand entrance!'); changeStats(s, f, { mgt: -1 }, p); }
  else if (ab === 'scout' && f) {
    const mv = f.moves.length ? f.moves[rint(s, f.moves.length)].id : null;
    f.revealed.item = true; if (mv) f.revealed.moves = { ...(f.revealed.moves || {}), [mv]: true };
    say(`scouted ${f.name}: ${f.item ? ITEMS[f.item].name : 'no item'}${mv ? ', ' + MOVES[mv].name : ''}`);
  } else if (ab === 'mimic_coat' && f) {
    const fa = abil(s, f); if (fa && fa !== 'mimic_coat' && fa !== 'illusionist') { p.stay.abilityOverride = fa; say('copied ' + fa.replace(/_/g, ' ')); entryAbility(s, p); }
  } else if (ab === 'illusionist') {
    const sd = s.sides[p.side]; const last = [...sd.party].reverse().find((q) => q !== p && alive(q));
    if (last) { p.stay.disguise = last.uid; emit({ t: 'ability', side: p.side, uid: p.uid, id: ab, text: '', disguise: last.uid, hidden: true }); }
  } else if (ab === 'wound_tight') { addTag(s, p, 'woundup', { stacks: 1, max: 3 }); }
  else if (ab === 'gravity_core') say('made gravity heavy');
  else if (ab === 'looming') say('looms over the field');
  else if (ab === 'butterfingers_field') say('made everyone butterfingered');
  else if (ab === 'web_spinner') say('spun webs across the field');
}

// ── damage calculation ──
const SKY_MUL = { heatwave: { ember: 1.2, brine: 0.75 }, downpour: { brine: 1.2, ember: 0.75 }, whiteout: { frost: 1.2 }, duststorm: { sand: 1.2 } };
const GROUND_MUL = { overgrowth: { bloom: 1.3 }, livewire: { spark: 1.3 }, fogbank: { gloam: 1.3 } };
// mc: move context {user, target, move, type, cat, power, atkStat, defStat, mul, pierce, typesExtra}; o: {crit, avg (no roll), noConsume}
export function calcDamage(s, mc, power, o = {}) {
  const { user, target } = mc;
  let eff = effOf(s, mc.type, target);
  if (mc.dualType) { const e2 = effOf(s, mc.dualType, target); if (e2 > eff) { eff = e2; mc.usedType = mc.dualType; } }
  if (eff === 0) return { dmg: 0, eff: 0 };
  const cat = mc.cat, crit = !!o.crit;
  const atkKey = mc.atkStat || (cat === 'S' ? 'mgt' : 'flr');
  const defKey = mc.defStat || (cat === 'S' ? 'grd' : 'wil');
  const deadU = abil(s, user) === 'deadpan', deadT = tAbil(s, target, user) === 'deadpan';
  const A = statValue(s, user, atkKey, { role: 'atk', crit, ignoreStages: deadT });
  const D = statValue(s, target, defKey, { role: 'def', crit, ignorePos: crit || mc.pierce?.boosts, ignoreStages: deadU });
  const L = user.level;
  const base = Math.floor(Math.floor(((Math.floor((2 * L) / 5) + 2) * power * A) / D) / 50) + 2;
  let m = 1;
  const type = mc.usedType || mc.type;
  if (hasType(user, type) || (mc.dualType && (hasType(user, mc.dualType) || hasType(user, mc.type)))) m *= 1.5;
  m *= eff;
  if (crit) m *= 1.5;
  m *= o.avg ? 0.925 : 0.85 + rnd(s) * 0.15;
  const sky = s.field.sky?.id, gr = s.field.ground?.id;
  if (sky && SKY_MUL[sky]?.[type]) m *= SKY_MUL[sky][type];
  if (gr && GROUND_MUL[gr]?.[type]) m *= GROUND_MUL[gr][type];
  const tsd = s.sides[target.side];
  if (!crit && !mc.pierce?.screens && ((cat === 'S' && tsd.screens.strikeWall > 0) || (cat === 'F' && tsd.screens.flairWall > 0))) m *= 0.5;
  const ua = abil(s, user), ta = tAbil(s, target, user);
  if (cat === 'S' && user.status?.id === 'singed' && ua !== 'sore_loser') m *= 0.7;
  if (ua === 'home_turf' && type === user.types[0] && user.hp <= user.maxHp / 3) m *= 1.5;
  if (ua === 'fine_tuning' && mc.basePower > 0 && mc.basePower <= 60) m *= 1.3;
  if (ua === 'all_in') m *= 1.3;
  if (ua === 'slow_burner' && target.stay.acted) m *= 1.3;
  if (ta === 'thick_hide' && eff > 1) m *= 0.75;
  if (ta === 'fresh_start' && target.hp === target.maxHp) m *= 0.6;
  const ui = itemOf(s, user), ti = itemOf(s, target);
  if (ui && ITEMS[ui]?.family === 'badge' && ITEMS[ui].type === type) m *= 1.2;
  if (ui === 'bold_bandana' && cat === 'S') m *= 1.5;
  if (ui === 'thinking_cap' && cat === 'F') m *= 1.5;
  if (ui === 'glass_gem') m *= 1.3;
  if (ui === 'lagging_hourglass') m *= 1.3;
  if (ui === 'wise_monocle' && eff > 1) m *= 1.2;
  if (ti && ITEMS[ti]?.family === 'wafer' && ITEMS[ti].type === type && eff > 1) { m *= 0.5; if (!o.noConsume) consumeItem(s, target, 'ate its ' + ITEMS[ti].name + ' to soften the hit'); }
  if (target.tags.drenched && type === 'ember') m *= 0.75;
  if (target.tags.creased && cat === 'S') m *= 1 + 0.1 * target.tags.creased.stacks;
  if (user.tags.charged && type === 'spark') { m *= 1.5; if (!o.noConsume) removeTag(s, user, 'charged'); }
  if (target.vol.marked) { m *= 1.3; if (!o.noConsume) cureStatus(s, target, 'marked'); }
  if (target.status?.id === 'dozing' && !o.noConsume) m *= 1.5;
  else if (target.status?.id === 'dozing') m *= 1.5;
  m *= mc.mul || 1;
  return { dmg: Math.max(1, Math.floor(base * m)), eff };
}
export function critChance(s, mc) {
  const stage = (mc.critStage || 0) + mc.user.critStage + (abil(s, mc.user) === 'bullseye' ? 1 : 0) + (itemOf(s, mc.user) === 'lucky_clover' ? 1 : 0);
  return [1 / 24, 1 / 8, 1 / 2, 1][Math.min(3, stage)];
}
export function hitChance(s, mc) {
  const { user, target, move } = mc;
  if (mc.noMiss || move.acc == null) return 1;
  if (target.vol.marked) return 1;
  if (target.status?.id === 'jolted' && mc.type === 'spark') return 1;
  if (target.vol.snared?.magnet && mc.type === 'gear') return 1;
  if (user.stay.sureNext) return 1;
  let acc = move.acc;
  if (s.field.ground?.id === 'fogbank' && acc < 100) acc -= 15;
  const dU = abil(s, user) === 'deadpan', dT = tAbil(s, target, user) === 'deadpan';
  let eva = dU ? 0 : target.stages.eva; if (eva > 0 && target.tags.spotlit) eva = 0;
  const st = Math.max(-6, Math.min(6, (dT ? 0 : user.stages.acc) - eva));
  let p = (acc / 100) * accMul(st);
  if (s.field.sky?.id === 'duststorm' && !hasType(user, 'sand')) p *= 0.9;
  if (itemOf(s, user) === 'spyglass') p *= 1.1;
  return Math.max(0, Math.min(1, p));
}
export const roll01 = (s, p) => rnd(s) < p;
export { rnd, rint, roll };
export const FIELD_TYPE = (id) => FIELDS[id]?.type;
export const HAZARD_MAX = (id) => HAZARDS[id]?.max || 1;
