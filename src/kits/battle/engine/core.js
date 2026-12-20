// Battle state machine: createBattle, legalActions, step (state in, choices in, events out). Pure and deterministic.
import { MOVES } from '../data/moves.js';
import { SPECIES } from '../data/species.js';
import { BAG_ITEMS, BEFRIEND_TOOLS, ITEMS } from '../data/items.js';
import { MAJOR } from '../data/types.js';
import { calcStats } from './pets.js';
import { befriendGain } from './progress.js';
import { hashSeed, rnd, rint, roll } from './rng.js';
import {
  setSink, emit, active, alive, abil, itemOf, locksMove, hasType, grounded, speed, damage, heal, changeStats, applyStatus, cureStatus, removeTag,
  clearField, faintCheck, aliveCount, benchOptions, switchIn, freshStay, effOf, statValue, consumeItem, addTag, entryAbility,
} from './mech.js';
import { runMove, DESPERATE } from './fx.js';

const STAGES0 = () => ({ mgt: 0, grd: 0, flr: 0, wil: 0, zip: 0, acc: 0, eva: 0 });
function toBattlePet(rec, side, i, cfgSide) {
  const sp = SPECIES[rec.species]; if (!sp) throw new Error('unknown species ' + rec.species);
  const stats = calcStats(rec);
  const hp = rec.hp == null ? stats.hp : Math.max(0, Math.min(stats.hp, rec.hp | 0));
  const st = rec.status && MAJOR.includes(rec.status) ? { id: rec.status, turns: rec.status === 'dozing' ? 2 : 0, n: rec.status === 'blighted' ? 1 : 0 } : null;
  return {
    uid: rec.uid || `${side}_${i}`, side, idx: i, species: sp.id, name: rec.nickname || sp.name, level: rec.lvl | 0 || 1, baseTypes: [...sp.types], types: [...sp.types],
    ability: rec.ability || sp.abilities[0], item: rec.item || null, itemStart: rec.item || null, itemUsed: null, stats, maxHp: stats.hp, hp, status: st,
    moves: (rec.moves || []).filter((m) => MOVES[m.id || m]).map((m) => { const id = m.id || m; return { id, pp: m.pp ?? MOVES[id].pp, max: MOVES[id].pp }; }),
    stages: STAGES0(), critStage: 0, vol: {}, tags: {}, stay: freshStay(), once: {}, revealed: { ability: false, item: false, moves: {} },
    fainted: hp <= 0, entered: false, wild: !!cfgSide.wild, shimmer: !!rec.shimmer,
  };
}

export function createBattle(cfg = {}) {
  const seed = hashSeed(cfg.seed ?? 1);
  const s = {
    kind: 'toybox-battle', v: 1, seed, rng: seed || 0x9e3779b9, turn: 0, format: cfg.format === 'wild' ? 'wild' : 'trainer', phase: 'choose', need: [], queue: [],
    rules: { inverse: false, noItems: false, levelCap: 0, maxTurns: 200, stallTurn: 80, ...(cfg.rules || {}) },
    field: { sky: null, ground: null }, result: null, kos: [], lastHit: null, wild: null, flees: 0,
    sides: (cfg.sides || []).slice(0, 2).map((sd, n) => ({
      id: n, name: sd.name || (n ? 'Foe' : 'Player'), ai: sd.ai ?? (n ? 2 : 2), wild: !!sd.wild || (cfg.format === 'wild' && n === 1),
      party: [], active: -1, hazards: { caltrops: 0, thornbed: 0, syrup: 0, talismans: 0 }, screens: { strikeWall: 0, flairWall: 0, ward: 0, tailwind: 0, steadfast: 0 },
      delayed: [], slotHeals: [], lastOut: null, bag: { ...(sd.bag || {}) }, coins: 0, fainted: 0, switchedAt: -9, bagUses: 0,
      caretaker: false, relay: false, compost: false,
    })),
  };
  if (s.sides.length !== 2) throw new Error('createBattle needs two sides');
  (cfg.sides || []).forEach((sd, n) => {
    let party = (sd.party || []).slice(0, 6);
    if (s.rules.levelCap) party = party.map((r) => (r.lvl > s.rules.levelCap ? { ...r, lvl: s.rules.levelCap, hp: null } : r));
    s.sides[n].party = party.map((r, i) => toBattlePet(r, n, i, s.sides[n]));
    // Item moves, theft and Scout can read the actual held slot even
    // when its passive effect is suppressed. Check items at the arena
    // door for a no-items battle and return them untouched on export.
    if (s.rules.noItems) for (const p of s.sides[n].party) p.item = null;
    s.sides[n].fainted = s.sides[n].party.filter((p) => p.fainted).length;
  });
  if (s.format === 'wild') s.wild = { hearts: 0, wariness: 0, side: 1 };
  const prev = setSink([]);
  // starting field (zone weather, captain gimmicks)
  const f = cfg.field || {};
  if (f.sky) s.field.sky = { id: f.sky, turns: f.turns || 5 };
  if (f.ground) s.field.ground = { id: f.ground, turns: f.turns || 5 };
  for (const n of [0, 1]) {
    const sh = cfg.sides[n].hazards; if (sh) for (const k in sh) s.sides[n].hazards[k] = sh[k];
    const sc = cfg.sides[n].screens; if (sc) for (const k in sc) s.sides[n].screens[k] = sc[k];
  }
  // lead pets enter, faster first (entry abilities in speed order)
  const leads = [0, 1].map((n) => ({ n, i: s.sides[n].party.findIndex(alive) }));
  for (const l of leads) if (l.i < 0) { s.result = { winner: 1 - l.n, reason: 'ko' }; s.phase = 'over'; }
  if (!s.result) {
    for (const l of leads) s.sides[l.n].active = l.i;
    const order = leads.map((l) => ({ ...l, z: speed(s, s.sides[l.n].party[l.i]) })).sort((a, b) => b.z - a.z || a.n - b.n);
    for (const l of order) { const p = s.sides[l.n].party[l.i]; p.entered = true; emit({ t: 'switchIn', side: l.n, uid: p.uid, name: p.name, species: p.species, hp: p.hp, maxHp: p.maxHp, level: p.level, reason: 'start', idx: l.i }); }
    for (const l of order) { const p = s.sides[l.n].party[l.i]; if (alive(p)) entryAbility(s, p); }
    faintCheck(s); checkEnd(s);
  }
  s.startEvents = setSink(prev);
  return s;
}

// ── legality ──
function trapped(s, p) {
  if (hasType(p, 'gloam')) return false;
  if (p.vol.snared) return true;
  const f = active(s, 1 - p.side);
  if (alive(f) && abil(s, f) === 'web_spinner' && grounded(s, p) && p.stay.turns < 2) return true;
  return false;
}
export function moveOptions(s, p) {
  const it=itemOf(s,p),out=[];
  for(let i=0;i<p.moves.length;i++)if(!moveRestriction(s,p,i,it))out.push(i);
  return out;
}
// This is also the explanation shown on a disabled move card. Forced
// continuations run automatically, even on the last PP of a charge.
export function moveRestriction(s,p,i,it=itemOf(s,p)){
  const st=p.stay,m=p.moves[i],mv=MOVES[m?.id];
  if(!mv)return 'Move unavailable';
  if(st.recharge)return 'Recovering';
  if(st.charging)return st.charging.mi===i ? null : 'Charging';
  if(st.lockIn)return st.lockIn.mi===i ? null : 'Locked in';
  if(m.pp<=0)return 'Out of uses';
  if(st.seals[m.id]>0)return 'Sealed';
  if(locksMove(it) && st.choiceLock && st.choiceLock!==m.id &&
      p.moves.some(x=>x.id===st.choiceLock && x.pp>0))return ITEMS[it].name;
  if(st.encore && st.encore.move!==m.id && p.moves.some(x=>x.id===st.encore.move && x.pp>0))return 'Encore';
  if(p.vol.rattled && !mv.damaging)return 'Rattled';
  if(it==='chunky_vest' && !mv.damaging)return ITEMS[it].name;
  if(p.status?.id==='chilled' && mv.pri>0)return 'Chilled';
  return null;
}
export function legalActions(s, side) {
  if (!s || s.phase === 'over') return [];
  const sd = s.sides[side]; const p = active(s, side);
  if (s.phase === 'pivot' || s.phase === 'replace') {
    if (!s.need.some((n) => n.side === side)) return [];
    return benchOptions(s, side).map((to) => ({ type: 'switch', to }));
  }
  if (!alive(p)) return [];
  if (p.stay.recharge) return [{ type: 'wait' }];
  const mo = moveOptions(s, p);
  if (p.stay.charging || p.stay.lockIn) return mo.map((index) => ({ type: 'move', index }));
  const out = mo.length ? mo.map((index) => ({ type: 'move', index })) : [{ type: 'move', index: -1 }];
  if (!trapped(s, p)) for (const to of benchOptions(s, side)) out.push({ type: 'switch', to });
  if (!sd.wild) {
    if (!s.rules.noItems) for (const id in sd.bag) {
      if (!(sd.bag[id] > 0)) continue;
      const b = BAG_ITEMS[id];
      if (b) {
        if (b.kind === 'flee') { if (s.format === 'wild') out.push({ type: 'bag', id }); continue; }
        sd.party.forEach((q, i) => {
          if (b.kind === 'heal' && alive(q) && q.hp < q.maxHp) out.push({ type: 'bag', id, target: i });
          if (b.kind === 'cure' && alive(q) && (q.status || (q === p && Object.keys(q.vol).length))) out.push({ type: 'bag', id, target: i });
          if (b.kind === 'revive' && q.fainted) out.push({ type: 'bag', id, target: i });
          if (b.kind === 'pp' && alive(q) && q.moves.some((m) => m.pp < m.max)) out.push({ type: 'bag', id, target: i });
        });
      } else if (s.format === 'wild' && (BEFRIEND_TOOLS[id] || id.startsWith('treat_')) && befriendPreview(s,side,id).gain>0)
        out.push({ type: 'befriend', tool: id });
    }
    if (s.format === 'wild') { if (!trapped(s, p)) out.push({ type: 'flee' }); }
  }
  else if (s.format === 'wild' && SPECIES[p.species].temperament === 'timid' && !trapped(s, p) && p.hp < p.maxHp / 4) out.push({ type: 'flee' });
  return out;
}
const same = (a, b) => a && b && a.type === b.type && (a.index ?? null) === (b.index ?? null) && (a.to ?? null) === (b.to ?? null) && (a.id ?? null) === (b.id ?? null) && (a.target ?? null) === (b.target ?? null) && (a.tool ?? null) === (b.tool ?? null);
function validate(s, side, a) {
  const legal = legalActions(s, side);
  if (!legal.length) return null;
  const hit = legal.find((x) => same(x, a));
  if (hit) return hit;
  emit({ t: 'illegal', side, got: a || null });
  return legal[0];
}

// ── step ──
export function step(state, choices, opts = {}) {
  const s = opts.mutate ? state : structuredClone(state);
  delete s.startEvents; // entry events of createBattle are read once (see index.js)
  const events = [];
  const prev = setSink(events);
  try {
    if (s.phase === 'over') return { state: s, events };
    const pick = (n) => (Array.isArray(choices) ? choices[n] : choices ? choices[n] : null);
    if (s.phase === 'choose') {
      s.turn++;
      emit({ t: 'turn', n: s.turn });
      const entries = [];
      for (const n of [0, 1]) {
        const p = active(s, n); if (!alive(p)) continue;
        const a = validate(s, n, pick(n)); if (!a) continue;
        p.stay.acted = false;
        entries.push({ side: n, uid: p.uid, action: a });
      }
      order(s, entries);
      s.queue = entries; s.phase = 'run';
      for (const e of entries) e.planned = true;
    } else if (s.phase === 'pivot' || s.phase === 'replace') {
      const needs = s.need; s.need = [];
      const wasReplace = s.phase === 'replace';
      // replacements enter in speed order of the incoming pets
      const moves = needs.map((nd) => ({ nd, a: (() => { const lg = legalActions({ ...s, need: needs, phase: wasReplace ? 'replace' : 'pivot' }, nd.side); const a = pick(nd.side); return lg.find((x) => same(x, a)) || (lg.length ? (emit({ t: 'illegal', side: nd.side, got: a || null }), lg[0]) : null); })() }));
      moves.sort((x, y) => (x.a && y.a ? speed(s, s.sides[y.nd.side].party[y.a.to]) - speed(s, s.sides[x.nd.side].party[x.a.to]) : 0));
      for (const { nd, a } of moves) if (a) switchIn(s, nd.side, a.to, wasReplace ? 'replace' : nd.reason || 'pivot', { baton: nd.baton, noHazards: nd.noHazards });
      checkEnd(s);
      if (s.result) return finish(s, events, prev);
      if (s.need.length) { s.phase = 'replace'; return finish(s, events, prev); }
      if (wasReplace) { afterReplace(s); return finish(s, events, prev); }
      s.phase = 'run';
    }
    runQueue(s);
    return finish(s, events, prev);
  } finally { setSink(prev); }
}
function finish(s, events) { if (s.result && s.phase !== 'over') { s.phase = 'over'; emit({ t: 'end', winner: s.result.winner, reason: s.result.reason }); } return { state: s, events }; }

const CLS = { flee: 9, switch: 8, bag: 7, befriend: 7, move: 0, wait: 0 };
function order(s, entries) {
  for (const e of entries) {
    const p = active(s, e.side); const a = e.action;
    e.cls = CLS[a.type] ?? 0; e.pri = 0;
    if (a.type === 'move') {
      const mv = p.stay.charging ? MOVES[p.stay.charging.move] : p.stay.lockIn ? MOVES[p.stay.lockIn.move] : a.index >= 0 && p.moves[a.index] ? MOVES[p.moves[a.index].id] : DESPERATE;
      e.pri = mv.pri;
      const foe = active(s, 1 - e.side);
      if (mv.cat === 'U' && abil(s, p) === 'prompt' && !(foe && hasType(foe, 'trick'))) e.pri += 1;
      if (p.status?.id === 'chilled' && e.pri > 0) e.pri = 0;
      e.move = mv.id;
    }
    e.spd = speed(s, p);
    const it = itemOf(s, p);
    e.tie = rnd(s);
    if (it === 'quick_whistle' && roll(s, 20)) e.spd = 1e9;
    if (it === 'lagging_hourglass') e.spd = -1e9;
  }
  // pursuit: a chase move strikes before the foe's switch
  for (const e of entries) {
    if (e.action.type !== 'move') continue;
    const mv = MOVES[e.move]; if (!mv || !mv.fx.some((f) => f.p === 'chase')) continue;
    if (entries.some((o) => o.side !== e.side && o.action.type === 'switch')) { e.cls = 8.5; e.chase = true; }
  }
  const zg = s.field.ground?.id === 'zerog';
  entries.sort((a, b) => b.cls - a.cls || b.pri - a.pri || (a.cls === 0 && zg && Math.abs(a.spd) < 1e8 && Math.abs(b.spd) < 1e8 ? a.spd - b.spd : b.spd - a.spd) || a.tie - b.tie);
}
export function predictOrder(state, choices) {
  const s = structuredClone(state); const prev = setSink([]);
  try {
    const entries = [];
    for (const n of [0, 1]) { const p = active(s, n); if (!alive(p)) continue; const a = (Array.isArray(choices) ? choices[n] : choices?.[n]) || legalActions(s, n)[0]; if (a) entries.push({ side: n, uid: p.uid, action: a }); }
    order(s, entries); return entries.map((e) => e.side);
  } finally { setSink(prev); }
}

function runQueue(s) {
  while (s.queue.length) {
    if (s.result) return;
    const e = s.queue.shift();
    act(s, e);
    faintCheck(s);
    checkEnd(s);
    if (s.result) return;
    if (s.need.length) { s.phase = 'pivot'; return; }
  }
  endTurn(s);
}

function act(s, e) {
  const sd = s.sides[e.side]; const p = active(s, e.side);
  if (!alive(p) || p.uid !== e.uid) return;
  const a = e.action;
  if (a.type === 'move' || a.type === 'wait') return runMove(s, e.side, e);
  p.stay.acted = true;
  if (a.type === 'switch') { sd.switchedAt = s.turn; switchIn(s, e.side, a.to, 'switch'); return; }
  if (a.type === 'bag') return useBag(s, e.side, a);
  if (a.type === 'befriend') return befriend(s, e.side, a);
  if (a.type === 'flee') return flee(s, e.side);
}
function useBag(s, side, a) {
  const sd = s.sides[side]; const b = BAG_ITEMS[a.id]; if (!b || !(sd.bag[a.id] > 0)) return;
  sd.bag[a.id]--; sd.bagUses++;
  const q = a.target != null ? sd.party[a.target] : null;
  emit({ t: 'bag', side, id: a.id, target: q ? q.uid : null });
  if (b.kind === 'heal' && q && alive(q)) {
    if (q === active(s, side)) heal(s, q, b.amount, 'bag'); else { const amt = Math.min(q.maxHp - q.hp, b.amount); q.hp += amt; emit({ t: 'heal', side, uid: q.uid, amount: amt, hp: q.hp, maxHp: q.maxHp, src: 'bag', bench: true }); }
  } else if (b.kind === 'cure' && q) { if (q.status) { if (q === active(s, side)) cureStatus(s, q); else { emit({ t: 'status', side, uid: q.uid, id: q.status.id, on: false }); q.status = null; } } if (q === active(s, side)) for (const k of Object.keys(q.vol)) cureStatus(s, q, k); }
  else if (b.kind === 'revive' && q && q.fainted) { q.fainted = false; q.hp = Math.max(1, Math.floor(q.maxHp / 2)); sd.fainted = Math.max(0, sd.fainted - 1); emit({ t: 'heal', side, uid: q.uid, amount: q.hp, hp: q.hp, maxHp: q.maxHp, src: 'bag', revived: true }); }
  else if (b.kind === 'pp' && q) { for (const m of q.moves) m.pp = Math.min(m.max, m.pp + b.amount); emit({ t: 'msg', text: `${q.name}'s moves were refreshed.` }); }
  else if (b.kind === 'flee') { s.result = { winner: null, reason: 'flee' }; emit({ t: 'flee', side, ok: true, smoke: true }); }
}
// This is pure. The preview and the turn use the same target, tool, status
// and zone. Wariness affects a possible escape, never the heart prediction.
export function befriendPreview(s,side,tool) {
  const w = active(s,1-side);
  if (!w || !s.wild || s.rules.noItems || s.rules.storageFull || !(s.sides[side].bag[tool]>0))
    return {gain:0};
  const def = BEFRIEND_TOOLS[tool.startsWith('treat_') ? 'treat_fr' : tool];
  if (!def) return {gain:0};
  const sp = SPECIES[w.species];
  const fav = tool.startsWith('treat_') && sp.favouriteFood === 'pal_' + tool;
  const gain = befriendGain({ tool, species: w.species, hp: w.hp, maxHp: w.maxHp, status: !!w.status, favourite: fav, netBonus: w.status?.id === 'dozing' || !!w.vol.snared || !!w.tags.tangled, seenLine: s.rules.seenLine || 0, zone: s.rules.befriend || 'normal', questOk: s.rules.questOk });
  return {gain,favourite:fav,reusable:!!def.reusable,hearts:Math.min(3,s.wild.hearts+gain)};
}
function befriend(s, side, a) {
  const sd=s.sides[side], w=active(s,1-side), tool=a.tool;
  const {gain,favourite:fav,reusable,hearts}=befriendPreview(s,side,tool);
  if (!(gain>0)) return;
  if (!reusable) sd.bag[tool]--;
  s.wild.hearts=hearts;
  const done = s.wild.hearts >= 3;
  emit({ t: 'befriend', tool, gain, hearts: s.wild.hearts, done, favourite: fav });
  if (done) { s.result = { winner: side, reason: 'befriend', uid: w.uid, species: w.species }; return; }
  if (fav) s.wild.wariness = 0; else s.wild.wariness++;
  const fleeP = [0, 10, 20, 35, 50, 60, 70][Math.min(6, s.wild.wariness)];
  if (roll(s, fleeP)) { s.result = { winner: null, reason: 'wildFled' }; emit({ t: 'flee', side: 1 - side, ok: true, wild: true }); }
}
function flee(s, side) {
  const p = active(s, side), f = active(s, 1 - side);
  if (s.sides[side].wild) { emit({ t: 'flee', side, ok: true, wild: true }); s.result = { winner: null, reason: 'wildFled' }; return; }
  s.flees++;
  const ok = !alive(f) || speed(s, p) >= speed(s, f) || roll(s, Math.min(100, 40 + 20 * s.flees));
  emit({ t: 'flee', side, ok });
  if (ok) s.result = { winner: null, reason: 'flee' };
}

export function checkEnd(s) {
  if (s.result) return true;
  const a0 = aliveCount(s, 0), a1 = aliveCount(s, 1);
  if (a0 && a1) return false;
  let winner = a0 ? 0 : a1 ? 1 : null;
  if (!a0 && !a1) { const lk = s.kos[s.kos.length - 1]; winner = lk ? (lk.bySide === lk.side || lk.bySide == null ? 1 - lk.side : lk.bySide) : null; }
  s.result = { winner, reason: winner == null ? 'draw' : 'ko' };
  return true;
}

// ── end of turn (design 3.3 step 4) ──
function endTurn(s) {
  const act2 = () => [0, 1].map((n) => active(s, n)).filter(alive).sort((a, b) => speed(s, b) - speed(s, a));
  const sky = s.field.sky?.id, gr = s.field.ground?.id;
  for (const p of act2()) {
    const ab = abil(s, p);
    if (sky && ab === 'weather_sponge') heal(s, p, p.maxHp / 16, 'ability');
    else if (sky === 'whiteout' && !hasType(p, 'frost') && ab !== 'warm_blooded') damage(s, p, p.maxHp / 24, 'weather', { field: sky });
    else if (sky === 'duststorm' && !['sand', 'gear', 'titan'].some((t) => hasType(p, t))) damage(s, p, p.maxHp / 16, 'weather', { field: sky });
  }
  for (const p of act2()) {
    if (gr === 'overgrowth' && grounded(s, p)) heal(s, p, p.maxHp / 16, 'field');
    if (gr === 'livewire' && grounded(s, p) && p.tags.drenched) damage(s, p, p.maxHp / 16, 'field', { field: gr });
  }
  for (const p of act2()) if (p.vol.leeched) { const a = damage(s, p, p.maxHp / 8, 'leech'); const f = active(s, 1 - p.side); if (alive(f) && a) heal(s, f, a, 'leech'); }
  for (const p of act2()) {
    if (p.status?.id === 'singed') damage(s, p, p.maxHp / 16, 'status', { status: 'singed' });
    else if (p.status?.id === 'blighted') { damage(s, p, (p.maxHp * Math.min(15, p.status.n)) / 16, 'status', { status: 'blighted' }); if (p.status) p.status.n++; }
  }
  for (const p of act2()) if (p.vol.snared) { const v = p.vol.snared; if (v.chip) damage(s, p, p.maxHp / v.chip, 'status', { status: 'snared' }); if (alive(p) && --v.turns <= 0) cureStatus(s, p, 'snared'); }
  faintCheck(s);
  // delayed hits and heals land on whoever stands in the slot
  for (const n of [0, 1]) {
    const sd = s.sides[n];
    for (const d of sd.delayed) d.turns--;
    const due = sd.delayed.filter((d) => d.turns <= 0); sd.delayed = sd.delayed.filter((d) => d.turns > 0);
    for (const d of due) {
      const p = active(s, n); if (!alive(p)) continue;
      const v = p.stay.charging?.vanish; if (v === 'sky' || v === 'shadow') { emit({ t: 'miss', side: d.fromSide, uid: d.fromUid, move: d.move, why: 'vanish' }); continue; }
      const eff = effOf(s, d.type, p);
      emit({ t: 'msg', text: `${d.name} lands!`, delayed: d.move });
      if (eff === 0) { emit({ t: 'miss', side: d.fromSide, uid: d.fromUid, move: d.move, why: 'immune' }); continue; }
      const D = statValue(s, p, d.cat === 'S' ? 'grd' : 'wil', { role: 'def' });
      const base = Math.floor(Math.floor(((Math.floor((2 * d.level) / 5) + 2) * d.power * d.atk) / D) / 50) + 2;
      let m = eff * (d.stab ? 1.5 : 1) * (0.85 + rnd(s) * 0.15);
      const tsd = s.sides[n]; if ((d.cat === 'S' && tsd.screens.strikeWall > 0) || (d.cat === 'F' && tsd.screens.flairWall > 0)) m *= 0.5;
      if (p.stay.decoy > 0) { p.stay.decoy = Math.max(0, p.stay.decoy - Math.floor(base * m)); emit({ t: 'decoy', side: n, uid: p.uid, hp: p.stay.decoy, on: p.stay.decoy > 0 }); continue; }
      const loss = Math.max(1, Math.floor(base * m));
      s.lastHit = loss >= p.hp ? { side: d.fromSide, uid: d.fromUid, target: p.uid } : null;
      damage(s, p, loss, 'delayed', { move: d.move, eff, from: d.fromUid });
    }
    for (const h of sd.slotHeals) h.turns--;
    const hd = sd.slotHeals.filter((h) => h.turns <= 0); sd.slotHeals = sd.slotHeals.filter((h) => h.turns > 0);
    for (const h of hd) { const p = active(s, n); if (!alive(p)) continue; emit({ t: 'msg', text: `${h.name} arrives for ${p.name}!` }); heal(s, p, p.maxHp * h.pct / 100, 'delayed'); if (h.cure && p.status) cureStatus(s, p); }
  }
  faintCheck(s);
  // timers
  for (const slot of ['sky', 'ground']) { const f = s.field[slot]; if (f && --f.turns <= 0) clearField(s, slot); }
  for (const n of [0, 1]) {
    const sd = s.sides[n];
    for (const k in sd.screens) if (sd.screens[k] > 0 && --sd.screens[k] === 0) emit({ t: 'screen', side: n, id: k, on: false });
    const p = active(s, n); if (!alive(p)) continue;
    for (const k of Object.keys(p.tags)) { const t = p.tags[k]; if (t.turns > 0 && --t.turns === 0) removeTag(s, p, k); }
    if (p.vol.rattled && --p.vol.rattled.turns <= 0) cureStatus(s, p, 'rattled');
    for (const k of Object.keys(p.stay.seals)) if (--p.stay.seals[k] <= 0) delete p.stay.seals[k];
    if (p.stay.encore && --p.stay.encore.turns <= 0) p.stay.encore = null;
    if (p.stay.itemLock > 0) p.stay.itemLock--;
    for (const l of p.stay.later) if (--l.turns === 0) changeStats(s, p, l.st, null);
    p.stay.later = p.stay.later.filter((l) => l.turns > 0);
  }
  // abilities and items
  for (const p of act2()) {
    const ab = abil(s, p), it = itemOf(s, p);
    if (ab === 'momentum' && p.stages.zip < 6) changeStats(s, p, { zip: 1 }, null);
    if (ab === 'shake_it_off' && p.status && roll(s, 30)) { emit({ t: 'ability', side: p.side, uid: p.uid, id: ab, text: 'shook it off!' }); cureStatus(s, p); }
    if (ab === 'hoarder' && !p.item && p.itemUsed && ['Snack'].includes(itemGroup(p.itemUsed)) && roll(s, 50)) { p.item = p.itemUsed; p.itemUsed = null; emit({ t: 'item', side: p.side, uid: p.uid, id: p.item, text: ' found another snack!' }); }
    if (it === 'leftover_crumbs') heal(s, p, p.maxHp / 16, 'item');
    if (it === 'hot_coal' && !p.status) applyStatus(s, p, 'singed', { self: true, src: 'item' });
    if (it === 'zap_cell' && !p.status) applyStatus(s, p, 'jolted', { self: true, src: 'item' });
  }
  // stall guard
  if (s.turn >= s.rules.stallTurn) for (const p of act2()) damage(s, p, p.maxHp / 8, 'stall');
  for (const n of [0, 1]) { const p = active(s, n); if (p) { p.stay.turns++; p.stay.guard = null; p.stay.hitThisTurn = false; p.stay.dmgTaken = []; p.stay.flinch = false; p.stay.acted = false; } }
  faintCheck(s);
  if (checkEnd(s)) return;
  if (s.turn >= s.rules.maxTurns) {
    // turn limit: the side with more remaining HP share wins
    const share = (n) => s.sides[n].party.reduce((a, p) => a + (alive(p) ? p.hp / p.maxHp : 0), 0);
    const a = share(0), b = share(1);
    s.result = { winner: a === b ? null : a > b ? 0 : 1, reason: 'turnLimit' }; return;
  }
  // replacements
  const needs = [0, 1].filter((n) => !alive(active(s, n)) && benchOptions(s, n).length);
  if (needs.length) { s.need = needs.map((n) => ({ side: n, kind: 'replace' })); s.phase = 'replace'; for (const n of needs) emit({ t: 'need', side: n, kind: 'replace' }); return; }
  afterReplace(s);
}
function afterReplace(s) { s.phase = 'choose'; s.need = []; s.queue = []; }
const itemGroup = (id) => ITEMS[id]?.group;

export const needs = (s) => s.need || [];
export const isOver = (s) => s.phase === 'over' || !!s.result;
export const activePet = (s, side) => active(s, side);
export function exportParty(s, side) {
  return s.sides[side].party.map((p) => ({
    uid: p.uid, species: p.species, hp: p.fainted ? 0 : p.hp, status: p.status ? p.status.id : null,
    moves: p.moves.map((m) => ({ id: m.id, pp: m.pp })), item: s.rules.noItems ? p.itemStart : p.item, itemStart: p.itemStart, entered: p.entered, fainted: p.fainted,
  }));
}
export function effectivenessHint(s, side, moveIndex) {
  const p = active(s, side), f = active(s, 1 - side); if (!alive(p) || !alive(f)) return null;
  const mv = MOVES[p.moves[moveIndex]?.id]; if (!mv || !mv.damaging) return null;
  return effOf(s, mv.type, f);
}
