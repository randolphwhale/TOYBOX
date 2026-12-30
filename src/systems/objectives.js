// S2 Magic & rules owns. Level objectives (PLAN2 3f). ctx.objectives = createObjectives(ctx) (World builds it, again on restart).
// settings.objectives = [{type, tag?, count?, time?, label?}]   (empty = legacy: the goal star wins)
// settings.objectiveMode = 'all' | 'any'
// API: { list, mode, report(type, {tag, tags, n=1, by}) -> bool, progress(i) -> 0..1, done(i), allDone, onChange(fn) -> unsub,
//        text(i) -> display string, race, ringPassed(index, ent), finishPassed(ent), update(dt) }
// Objective records: {type, tag, count, time, label, n, doneAt}. Emits 'objective' {list, index?, done?}.
// Built-in listeners: 'coin'/'star'/'key' events -> collect; 'enemyDied' -> defeat; 'playerDied' resets survive.
// When the list is complete (mode all/any) the level is won via ctx.game.win({force:true}).
// Race: numbered 'race_ring' parts (props.index 1..N, passed in order) + optional 'finish_line'. The race clock starts at
// ring 1 (or at level start when there are no rings). A race objective's `time` is a limit: too slow => back to ring 1.
// count 0 / missing for defeat, pins, collect = "all of them in the level" (counted from level parts at start).
// W3-07 quests: every objective may carry {group (quest name), activate (channel: inactive until it switches on; reports are
// ignored while inactive), reward (channel switched on when done), sparks (reward), optional (side quest: never gates the
// win), to (townsfolk tag for deliver / fetch)}. New types: talk {tag}, fetch {tag, count, to} (collect-for-NPC: 'collect'
// reports fill ob.have, report('fetch', {to, toTags}) hands in), escort {tag}, photo {tag, count}.
// Extra API: required, blocking (GameState's goal-star gate), active(i), activate(ch), quests() -> grouped quest log rows.
// V2-09 Story (multi-step quests): objectives sharing a `group` form one quest. {seq: 'yes'} on any of them makes the quest's
// steps unlock one after another (only the first unfinished step is active; later ones are hidden as "n more steps"); activate
// 'story' keeps a quest closed until a dialogue ({do:'quest', value: name}) or code calls startQuest(name). New step types: reach
// {tag: zone / part name / $group}, flag {tag: game flag}, counter {tag: rule counter, count}, have {tag: item, count}, watch
// {tag: cutscene name} (polled 5x a second / from director events). API: startQuest(name) -> bool, questState(name) -> 'none' |
// 'active' | 'done', quests() rows gain {seq, current, total, doneCount, progress, startedAt, doneAt}. Events: 'objective'
// {quest: name, started|step|done}.
import * as THREE from 'three';
import { haveItem } from '../logic/actions.js';
import { matchesSchedule } from './calendar.js';

import { OBJECTIVE_TYPES, OBJECTIVE_COMMON_FIELDS, OBJECTIVE_MODES, REPORTED_TYPES, objectiveType, knownType, describeObjective, nice, goalOf, mergeGoals } from '../core/goals.js';
export { rewardText } from '../core/goals.js';
export { OBJECTIVE_TYPES, OBJECTIVE_COMMON_FIELDS, OBJECTIVE_MODES, REPORTED_TYPES, objectiveType, describeObjective, goalOf };
const _warned = new Set();
const warnUnknown = (type, where) => { if (_warned.has(type)) return; _warned.add(type); console.warn(`[objectives] unknown objective type "${type}" (${where}); it can never be completed`); };

const RING_TYPES = new Set(['race_ring']);
const QUEST_TYPES = new Set(['talk', 'fetch', 'escort', 'photo', 'reach', 'flag', 'counter', 'have', 'watch']);
const POLL_TYPES = new Set(['reach', 'flag', 'counter', 'have', 'fetch', 'escort', 'level', 'stat', 'daytime', 'quest', 'party', 'donate', 'decorate']);
const FINISH_TYPES = new Set(['finish_line', 'race_finish']);
function countInLevel(ctx, pred) {
  let n = 0; const reg = ctx.registry;
  for (const p of ctx.level?.parts || []) { if (!p || typeof p.type !== 'string') continue; let d = null; try { d = reg?.getDef?.(p.type); } catch (e) {} const k = pred(p, d); if (k) n += typeof k === 'number' ? k : 1; }
  return n;
}
// coins a part is worth when a 'collect all coins' objective counts the level (core coin parts; franchise coins by tag)
const COIN_WORTH = { coin: 1, big_coin: 10, gem: 5 };
function coinWorth(p, d) {
  if (COIN_WORTH[p.type]) return COIN_WORTH[p.type];
  if (p.type === 'coin_line' || p.type === 'coin_ring' || (d && /coin/.test(p.type) && d.props?.count?.type === 'number')) return Math.max(1, Math.round(+(p.props?.count ?? d?.props?.count?.default ?? 1)));
  return hasTag(d, 'coin') ? 1 : 0;
}
const hasTag = (d, tag) => !!d && (d.id === tag || (Array.isArray(d.tags) && d.tags.includes(tag)));

export function createObjectives(ctx) {
  const raw = Array.isArray(ctx.settings?.objectives) ? ctx.settings.objectives : [];
  // goals made once (core/goals.js), and the ones watched for a quest, a gate or a rule: counted like the level's own, but not in its list
  const shared = mergeGoals(ctx.settings?.goals), others = [], store = () => { const d = ctx.save?.data || (ctx._goalMem ||= {}); return (d.goals ||= {}); }, survived = ctx.world ? (ctx.world._goalsKept ||= {}) : {};
  const list = [], make = (o) => {
    if (o?.goal) o = goalOf(o, shared);
    if (!o || typeof o.type !== 'string') return null;
    if (!knownType(o.type)) { warnUnknown(o.type, 'level settings'); return null; }
    const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const ob = { type: o.type, tag: str(o.tag), count: Math.max(0, Math.round(+o.count || 0)), time: Math.max(0, +o.time || 0), label: typeof o.label === 'string' ? o.label.trim() : '', n: 0, doneAt: null,
      to: str(o.to), group: str(o.group), activate: str(o.activate), reward: str(o.reward), sparks: Math.max(0, +o.sparks || 0), optional: !!o.optional && o.optional !== 'no', have: 0,
      seq: !!o.seq && o.seq !== 'no' && o.seq !== '',
      goal: str(o.goal), earlier: !!o.earlier, survives: o.survives || '', once: !!o.once, rewards: o.rewards || null, with: str(o.with), radius: Math.max(0, +o.radius || 0), during: str(o.during), verb: str(o.verb), item: str(o.item), keep: o.keep === 'no', says: str(o.says), options: o.options || null };
    ob.active = !ob.activate || (ob.activate !== 'story' && !!ctx.signals?.get?.(ob.activate));
    ob.quest = !!(ob.group || ob.activate || QUEST_TYPES.has(ob.type));
    if (ob.type === 'collect' && !ob.tag) ob.tag = 'coin';
    if (!ob.count) {
      if (ob.type === 'defeat') ob.count = countInLevel(ctx, (p, d) => d?.category === 'enemies' && !d.hidden && (!ob.tag || hasTag(d, ob.tag)));
      else if (ob.type === 'pins') ob.count = countInLevel(ctx, (p, d) => hasTag(d, 'pin'));
      else if (ob.type === 'collect') ob.count = countInLevel(ctx, (p, d) => (ob.tag === 'token' && /_token(_capsule)?$/.test(p.type)) ? (/_capsule$/.test(p.type) ? 5 : 1) : ob.tag === 'coin' ? coinWorth(p, d) : (p.type === ob.tag || hasTag(d, ob.tag)));
    }
    if (ob.type === 'survive') ob.count = Math.max(1, Math.round(ob.time || ob.count || 60));
    if (ob.type === 'reach_goal') ob.count = 1;
    ob.count = Math.max(1, ob.count || 1);
    if (ob.type === 'quest') ob.questName = ctx.quests?.nameOf?.(ob.tag) || ob.tag;
    return ob;
  };
  for (const o of raw) { const ob = make(o); if (ob) list.push(ob); }
  // progress that outlives a try, and what he did before
  let begun = false;
  const begin = () => { begun = true; list.forEach((ob, i) => { ob.key = `${ctx.gameInfo?.levelId || ctx.level?.name || ''}:${i}:${ob.goal || ob.type}`; const had = ob.survives === 'yes' && survived[ob.key]; if (had) Object.assign(ob, had); if (ob.goal && ob.earlier) before(ob); if (ob.n >= ob.count) ob.doneAt = 0; });
    for (const id in shared) { const ob = O.watch({ goal: id, earlier: true }); if (ob) { ob.total = id; if (O.reached(id)) { ob.n = ob.count; ob.doneAt = 0; } } } }; // once the save is there
  function before(ob) { const t = store()[ob.goal]; if (t) { ob.n = Math.min(ob.count, Math.max(ob.n, t.done ? ob.count : t.n || 0)); ob.have = Math.min(ob.count, Math.max(ob.have, t.have || 0)); } }
  // V2-09 quests: group -> {name, seq, idx[], started, startedAt, doneAt}
  const qmap = new Map();
  list.forEach((ob, i) => { if (!ob.group) return; let q = qmap.get(ob.group); if (!q) { q = { name: ob.group, seq: false, idx: [], started: false, startedAt: null, doneAt: null }; qmap.set(ob.group, q); } q.idx.push(i); if (ob.seq) q.seq = true; });
  for (const q of qmap.values()) { q.started = q.seq ? list[q.idx[0]].active : q.idx.some((i) => list[i].active); if (q.started) q.startedAt = 0; }
  const findQuest = (name) => { if (name == null) return null; const k = String(name).trim(); if (qmap.has(k)) return qmap.get(k); const lk = k.toLowerCase(); for (const q of qmap.values()) if (q.name.toLowerCase() === lk) return q; return null; };
  // seq quests: done steps + the first unfinished step are active, later steps wait. -> list of newly opened steps
  const gate = () => {
    const opened = [];
    for (const q of qmap.values()) {
      if (!q.started && (q.seq ? list[q.idx[0]].active : q.idx.some((i) => list[i].active))) { q.started = true; q.startedAt = ctx.game?.time ?? 0; }
      if (!q.seq) continue;
      let first = true;
      for (const i of q.idx) {
        const ob = list[i], done = ob.n >= ob.count;
        const want = q.started && (done || first);
        if (want && !ob.active) { ob.active = true; ob.activeAt = ctx.game?.time ?? 0; if (!done) opened.push(i); }
        else if (!want && ob.active) ob.active = false;
        if (!done) first = false;
      }
    }
    return opened;
  };
  gate();
  // race setup from level parts
  const ringIdx = [];
  for (const p of ctx.level?.parts || []) if (p && RING_TYPES.has(p.type)) ringIdx.push(Math.max(1, Math.round(+p.props?.index || 1)));
  const rings = [...new Set(ringIdx)].sort((a, b) => a - b);
  const hasFinish = (ctx.level?.parts || []).some((p) => p && FINISH_TYPES.has(p.type));
  const raceOb = list.find((o) => o.type === 'race');
  if (raceOb) raceOb.count = rings.length + (hasFinish ? 1 : 0) || 1;
  const race = (rings.length || hasFinish || raceOb) ? {
    rings, hasFinish, k: 0, active: rings.length === 0, t: 0, splits: [], finished: false, best: null, limit: raceOb?.time || 0,
    get nextIndex() { return this.k < this.rings.length ? this.rings[this.k] : null; },
    get total() { return this.rings.length; },
  } : null;

  const subs = new Set();
  const emit = (p) => { try { ctx.events?.emit('objective', p); } catch (e) {} };
  const changed = (extra) => { for (const f of [...subs]) { try { f(list); } catch (e) { console.error(e); } } emit({ list, ...extra }); };
  const low = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, '_'), isIt = (want, tag, tags) => { const w = low(want); return !w || w === 'any' || w === low(tag) || (Array.isArray(tags) && tags.some((t) => low(t) === w)); };
  const matches = (ob, o) => (isIt(ob.tag, o.tag, o.tags) || (['defeat', 'make', 'catch', 'photo'].includes(ob.type) && low(ob.tag).length > 2 && low(o.tag).includes(low(ob.tag)))) && (!ob.to || ob.type === 'escort' || isIt(ob.to, o.to, o.toTags)) && (!ob.with || ob.with === o.with);
  const holds = (item) => { try { return haveItem({ ctx, inv: ctx.rules?.inventory || { get: () => 0 } }, item) | 0; } catch (e) { return 0; } };
  let toastT = -10, winT = -1, pollT = 0;
  const note = (i, field, n) => ctx.rewind?.stays.note('goal', n, null, { i, field }); // play/stays.js
  const setTimeout0 = (fn) => { Promise.resolve().then(fn).catch((e) => console.error(e)); };
  const toast = (s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
  const sound = (n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };

  // what someone gets goes out of the bag, or out of what he collected
  const takeAway = (ob) => { try { const id = itemId(ob.tag); if (ctx.bag?.count(id) > 0) ctx.bag.take(id, Math.min(ob.count, ctx.bag.count(id))); else ctx.rules?.inventory?.add?.(ob.tag, -ob.count); } catch (e) { console.error(e); } }, itemId = (t) => low(t);
  const keepAll = () => {
    for (const ob of list) if (ob.survives === 'yes' && ob.key) survived[ob.key] = { n: ob.n, have: ob.have };
    for (const ob of others) if (ob.total) { const d = store(), t = (d[ob.total] ||= {}); if (t.n !== ob.n || t.have !== ob.have) { t.n = ob.n; t.have = ob.have; ctx.save?.touch?.(); } if (ob.n >= ob.count) t.done = 1; }
  };

  const O = {
    list, race,
    // a goal watched for someone else: a step of a quest, a gate. on: { change(ob), done(ob) }. -> its counter, to be given to unwatch()
    watch(o, on = {}) { const ob = make(o); if (!ob) return null; ob.active = o.active !== false; ob.on = on; if (ob.goal && ob.earlier) before(ob); others.push(ob); listen(); return ob; },
    unwatch(ob) { const i = others.indexOf(ob); if (i >= 0) others.splice(i, 1); }, get others() { return others; }, get shared() { return shared; },
    // a goal made once: has he ever reached it in this game?     how far he is with it
    reached: (id) => !!store()[id]?.done, soFar(id) { const ob = others.find((x) => x.total === id); return ob ? { n: ob.n, count: ob.count, text: describeObjective(ob) } : null; },
    ready: (ob) => ob.have >= ob.count || holds(ob.tag) >= ob.count, mode: ctx.settings?.objectiveMode === 'any' ? 'any' : 'all',
    report(type, o = {}) {
      o = o || {};
      if (typeof type !== 'string' || !knownType(type)) { warnUnknown(String(type), 'report'); return false; }
      let hit = false;
      [...list, ...others].forEach((ob) => {
        if (!ob.active || ob.n >= ob.count) return; const i = list.indexOf(ob);
        // collect-for-NPC: pickups fill the bag ('have'); handing in (report 'fetch' {to}) completes it
        if (ob.type === 'fetch') {
          if (type === 'collect' && isIt(ob.tag || '?', o.tag, o.tags)) { const add = Number.isFinite(+o.n) ? +o.n : 1; ob.picked = true; if (add > 0 && ob.have < ob.count) { if (i >= 0) note(i, 'have', Math.min(ob.count - ob.have, add)); ob.have = Math.min(ob.count, ob.have + add); hit = true; if (ob.have >= ob.count && !ob._full) { ob._full = true; toast(`Got all ${ob.count}! Bring them${ob.to ? ' to ' + nice(ob.to) : ' back'}`); } } }
          else if (type === 'fetch' && isIt(ob.to, o.to, o.toTags) && O.ready(ob)) { if (!ob.keep && !ob.lent) takeAway(ob); ob.n = ob.count; hit = true; O._complete(ob, i); }
          return;
        }
        if (ob.type !== type || !matches(ob, o)) return;
        const add = Number.isFinite(+o.n) ? +o.n : 1; if (add <= 0) return;
        if (i >= 0) note(i, 'n', Math.min(ob.count - ob.n, add)); ob.n = Math.min(ob.count, ob.n + add); hit = true;
        if (ob.n >= ob.count) O._complete(ob, i);
      });
      if (hit) { keepAll(); changed({}); }
      return hit;
    },
    _complete(ob, i) {
      if (ob.doneAt != null) return; ob.doneAt = ctx.game?.time ?? 0; keepAll();
      if (ob.on) { if (ob.total) { emit({ list, goal: ob.total, done: true }); try { ctx.rules?.fire?.('goalDone', { value: ob.total, groups: [ob.total, shared[ob.total]?.name].filter(Boolean) }); } catch (e) { console.error(e); } } try { ob.on.done?.(ob); } catch (e) { console.error(e); } return; }
      sound('checkpoint'); toast('✔ ' + describeObjective(ob));
      const paid = ob.once && ob.key && store()['paid ' + ob.key]; if (ob.once && ob.key) store()['paid ' + ob.key] = 1;
      if (ob.rewards && !paid) { try { ctx.quests?.pay(ob.rewards); } catch (e) { console.error(e); } }
      if (ob.sparks > 0 && !paid) { try { ctx.game?.earnCoins?.(ob.sparks, 'quest'); } catch (e) {} }
      if (ob.reward) { try { ctx.signals?.set?.(ob.reward, true); } catch (e) { console.error(e); } }
      const q = ob.group ? qmap.get(ob.group) : null;
      if (q && q.idx.every((k) => list[k].n >= list[k].count)) { q.doneAt = ctx.game?.time ?? 0; sound('cheer'); toast(`Quest complete: ${ob.group}!`); emit({ list, quest: q.name, done: true, questDone: true }); }
      else if (q?.seq) { const opened = gate(); if (opened.length) { setTimeout0(() => { toast('Next: ' + describeObjective(list[opened[0]])); sound('unlock', { pitch: 1.2 }); }); emit({ list, quest: q.name, step: opened[0] }); } }
      try { const p = ctx.player?.pos; if (p) ctx.particles?.burst('confetti', new THREE.Vector3(p.x, p.y + 2, p.z), { count: 24 }); } catch (e) {}
      emit({ list, index: i, done: true });
      if (O.allDone && winT < 0) winT = 0.9;
    },
    progress: (i) => (list[i] ? Math.min(1, list[i].n / list[i].count) : 0),
    done: (i) => !!list[i] && list[i].n >= list[i].count,
    text: (i) => describeObjective(list[i]),
    // optional (side-quest) objectives never gate the win; a list with only optional ones never auto-wins and never blocks the goal star
    get required() { return list.filter((o) => !o.optional); },
    get allDone() { const r = O.required; return r.length > 0 && (O.mode === 'any' ? r.some((o) => o.n >= o.count) : r.every((o) => o.n >= o.count)); },
    get blocking() { return O.required.length > 0 && !O.allDone; },
    active: (i) => !!list[i]?.active,
    activate(ch) {
      let any = false;
      list.forEach((ob, i) => { if (!ob.active && ob.activate === ch) { ob.active = true; any = true; ob.activeAt = ctx.game?.time ?? 0; } });
      if (any) gate();
      if (any) {
        const groups = [...new Set(list.filter((ob) => ob.activate === ch).map((ob) => ob.group || describeObjective(ob)))];
        sound('unlock'); toast('New quest: ' + groups.join(', ')); changed({ quest: true });
      }
      return any;
    },
    quests() { // [{name, steps:[{i, ob, text, done, active, progress}], active, done, optional, seq, current, total, doneCount, progress}]
      const map = new Map();
      list.forEach((ob, i) => {
        if (!ob.quest) return; const k = ob.group || describeObjective(ob); let q = map.get(k);
        if (!q) { const rec = ob.group ? qmap.get(ob.group) : null; q = { name: k, steps: [], active: false, done: true, optional: true, seq: !!rec?.seq, current: -1, total: 0, doneCount: 0, progress: 0, startedAt: rec?.startedAt ?? null, doneAt: rec?.doneAt ?? null }; map.set(k, q); }
        const done = ob.n >= ob.count;
        const prog = ob.type === 'fetch' ? Math.min(1, (ob.have + (done ? ob.count : 0)) / (2 * ob.count)) : Math.min(1, ob.n / ob.count);
        q.steps.push({ i, ob, text: describeObjective(ob), done, active: ob.active, progress: prog });
        if (ob.active) q.active = true; if (!done) q.done = false; if (!ob.optional) q.optional = false;
        q.total++; if (done) q.doneCount++; else if (ob.active && q.current < 0) q.current = q.steps.length - 1;
      });
      for (const q of map.values()) q.progress = q.total ? q.steps.reduce((a, st) => a + st.progress, 0) / q.total : 0;
      return [...map.values()];
    },
    // V2-09: start a quest by name (dialogue {do:'quest'}, rules, scripts) -> true when it opened something
    startQuest(name) {
      const q = findQuest(name); if (!q) { if (name) console.warn(`[objectives] no quest called "${name}"`); return false; }
      if (q.started && q.idx.every((i) => list[i].active || q.seq)) return false;
      q.started = true; q.startedAt = ctx.game?.time ?? 0;
      if (!q.seq) for (const i of q.idx) { const ob = list[i]; if (!ob.active) { ob.active = true; ob.activeAt = q.startedAt; } }
      gate();
      sound('unlock'); toast('New quest: ' + q.name); changed({ quest: q.name, started: true });
      return true;
    },
    questState(name) {
      const q = findQuest(name);
      if (!q) { const ob = list.find((o) => o.label === name || (o.tag && o.tag === name)); return !ob || !ob.active ? 'none' : ob.n >= ob.count ? 'done' : 'active'; }
      if (q.idx.every((i) => list[i].n >= list[i].count)) return 'done';
      return q.started ? 'active' : 'none';
    },
    questNames: () => [...qmap.keys()],
    onChange(fn) { if (typeof fn !== 'function') return () => {}; subs.add(fn); return () => subs.delete(fn); },
    // ---- race hooks (called by race_ring / finish_line parts)
    ringPassed(index, ent) {
      if (!race || race.finished) return false;
      index = Math.round(+index || 1);
      if (!race.active) {
        if (index === race.rings[0]) { race.active = true; race.t = 0; race.k = 1; race.splits = [0]; sound('whistle'); toast('Go!'); O.report('race', { n: 1 }); changed({ race: true }); return true; }
        O._wrong(race.rings[0]); return false;
      }
      if (index === race.nextIndex) {
        race.k++; race.splits.push(race.t); sound('checkpoint', { pitch: 1 + race.k * 0.05 }); O.report('race', { n: 1 }); changed({ race: true });
        if (race.k >= race.rings.length && !race.hasFinish) O._finishRace();
        return true;
      }
      if (index > (race.nextIndex ?? Infinity) || index < (race.rings[race.k - 1] ?? 0)) O._wrong(race.nextIndex);
      return false;
    },
    finishPassed() {
      if (!race || race.finished) return false;
      if (!race.active && race.rings.length) { O._wrong(race.rings[0]); return false; }
      if (race.k < race.rings.length) { O._wrong(race.nextIndex); return false; }
      O.report('race', { n: 1 }); O._finishRace(); return true;
    },
    _finishRace() {
      race.finished = true; race.active = false; race.splits.push(race.t); race.best = race.t;
      sound('cheer'); toast(`Finish! ${race.t.toFixed(2)}s`);
      const rob = list.find((o) => o.type === 'race'); if (rob && rob.n < rob.count) { rob.n = rob.count; O._complete(rob, list.indexOf(rob)); }
      changed({ race: true });
    },
    _wrong(n) { const t = ctx.game?.time ?? 0; if (n != null && t - toastT > 1.5) { toastT = t; toast(`Ring ${n} first!`); } },
    _resetRace(msg) {
      if (!race) return; race.active = race.rings.length === 0; race.k = 0; race.t = 0; race.splits = []; race.finished = false;
      const rob = list.find((o) => o.type === 'race'); if (rob) { rob.n = 0; rob.doneAt = null; }
      if (msg) { toast(msg); sound('empty'); }
      changed({ race: true });
    },
    update(dt) {
      if (ctx.objectives !== O) return; if (!begun) begin();
      if (race && race.active && !race.finished) {
        race.t += dt;
        if (race.limit > 0 && race.t > race.limit) O._resetRace(race.rings.length ? `Too slow! Back to ring ${race.rings[0]}` : 'Too slow! Try again');
      }
      for (const ob of [...others]) if (ob.active && ob.doneAt == null && ob.n >= ob.count) O._complete(ob, -1); // done before he began
      // survive objectives count whole seconds of being alive
      for (const ob of others.length ? [...list, ...others] : list) {
        const i = list.indexOf(ob); if (ob.type !== 'survive' || ob.n >= ob.count || !ob.active) continue;
        if (ctx.player?.dead || ctx.game?.finished) continue;
        ob._t = (ob._t || 0) + dt; const whole = Math.floor(ob._t);
        if (whole > ob.n) { ob.n = Math.min(ob.count, whole); if (ob.n >= ob.count) O._complete(ob, i); changed({}); }
      }
      // V2-09 polled story steps (5x a second)
      pollT -= dt;
      if (pollT <= 0) { pollT = 0.2; for (const ob of others.length ? [...list, ...others] : list) if (ob.active && ob.n < ob.count && POLL_TYPES.has(ob.type)) O._poll(ob, list.indexOf(ob)); }
      if (winT >= 0) { winT -= dt; if (winT < 0) { winT = -2; try { if (O.allDone) ctx.game?.win?.({ force: true, by: 'goals' }); } catch (e) { console.error(e); } } }
    },
    _poll(ob, i) {
      let n = 0;
      try {
        if (ob.type === 'flag') n = (ctx.rules?.flags?.get ? ctx.rules.flags.get(ob.tag) : ctx.save?.getFlag?.(ob.tag)) ? ob.count : 0;
        else if (ob.type === 'counter') n = Math.max(0, Math.floor(+ctx.rules?.vars?.get?.(ob.tag) || 0));
        else if (ob.type === 'have') n = holds(ob.tag || 'coin');
        else if (ob.type === 'fetch') { const h = Math.min(ob.count, holds(ob.tag)); if (h !== ob.bagged) { ob.bagged = h; if (h > ob.have || !ob.picked) { ob.have = h; ob.on?.change?.(ob); changed({}); } } return; }
        else if (ob.type === 'escort') { if (!ob.to) return; n = lead(ob) ? 1 : 0; if (!n) return; }
        else if (ob.type === 'level') n = ctx.growth?.level || ctx.kits?.rpg?.level || 1;
        else if (ob.type === 'stat') n = ctx.growth?.value?.(ob.tag || 'might') || 0;
        else if (ob.type === 'daytime') n = low(ctx.clock?.phase) === low(ob.tag) || matchesSchedule(ob.tag, ctx.clock, ctx.weather?.kind, ctx.save) ? ob.count : 0;
        else if (ob.type === 'quest') n = (ctx.quests?.state?.(ob.tag) || O.questState(ob.tag)) === 'done' ? ob.count : 0;
        else if (ob.type === 'party') n = ctx.party?.members?.length || ctx.kits?.rpg?.companions?.length || 0;
        else if (ob.type === 'donate' || ob.type === 'decorate') { const H = ctx.kits?.home, wanted = (v) => !ob.tag || low(v) === low(ob.tag); n = !H ? 0 : ob.type === 'donate' ? Object.keys(H.home?.museum || {}).filter(wanted).length : Math.max(0, ...(H.decor?.zones?.() || []).map((z) => z.data().items.filter((v) => wanted(v[0])).length)); if (ob.type === 'donate' && ob.tag && n) n = ob.count; }
        else if (ob.type === 'reach') {
          n = (!ob.during || matchesSchedule(ob.during, ctx.clock, ctx.weather?.kind, ctx.save)) && O._reached(ob) ? ob.count : 0;
          if (!n && ob.time > 0) { ob._t = (ob._t || 0) + 0.2; if (ob._t > ob.time) { ob._t = 0; toast('Too slow! Try again'); } }
        }
      } catch (e) { n = 0; }
      n = Math.min(ob.count, n);
      if (n === ob.n) return;
      ob.n = n; keepAll(); ob.on?.change?.(ob); if (ob.n >= ob.count) O._complete(ob, i); changed({});
    },
    _reached(ob, who = null) {
      const p = who || ctx.player; if (!p?.pos || p.dead || !ob.tag) return false;
      const want = ob.tag.toLowerCase();
      try { for (const c of ctx.world?.volumesAt?.(p.pos, 'trigger') || []) if (String(c.flags?.trigger || '').toLowerCase() === want) return true; } catch (e) {}
      if (!ob._targets || ob._tv !== ctx.entities?.length) {
        ob._tv = ctx.entities?.length;
        ob._targets = (ctx.entities || []).filter((e) => { const P = e.part?.props || {}; const g = Array.isArray(P.$group) ? P.$group : P.$group ? [P.$group] : []; return String(P.name || '').toLowerCase() === want || String(e.displayName || '').toLowerCase() === want || g.some((x) => String(x).toLowerCase() === want); });
      }
      for (const e of ob._targets) {
        if (e.alive === false || e.inactive || !e.pos) continue;
        const sz = Array.isArray(e.def?.size) ? Math.max(+e.def.size[0] || 1, +e.def.size[2] || 1) * Math.max(e.scale?.x || 1, e.scale?.z || 1) : 1;
        const r = ob.radius > 0 ? ob.radius + sz * 0.5 : 2.2 + sz * 0.5;
        if (Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < r && Math.abs(p.pos.y - e.pos.y) < 4 + sz * 0.5) return true;
      }
      return false;
    },
    place: (name) => findPlace(name), who: (name) => findWho(name),
    // the piece a goal is about, if there is one to go to
    where(ob) {
      if (ob.type === 'talk') return findWho(ob.tag); if (ob.type === 'fetch') return O.ready(ob) ? findWho(ob.to) : null; if (ob.type === 'reach' || ob.type === 'use') return findPlace(ob.tag);
      if (ob.type === 'escort') { const n = findWho(ob.tag); return n && !n.escorting && !n._spoken ? n : findPlace(ob.to) || findWho(ob.to); }
      if (ob.type === 'race') return race?.nextIndex ? (ctx.entities || []).find((e) => RING_TYPES.has(e.part?.type) && Math.round(+e.part.props?.index || 1) === race.nextIndex) || null : null; return null;
    },
    dispose() { for (const off of offs) { try { off(); } catch (e) {} } offs.length = 0; },
  };
  const findWho = (name) => { if (!low(name)) return null; for (const e of ctx._npcHub?.npcs || []) if (e.alive !== false && isIt(name, e.tag, [...(e.tags || []), e.displayName])) return e; return null; };
  const findPlace = (name) => { const w = low(name); if (!w) return null; for (const e of ctx.entities || []) { if (e.alive === false || e === ctx.player || !e.pos) continue; const P = e.part?.props || {}; if ([P.name, P.label, P.tag, e.displayName, ...[].concat(P.$group || []), ...(P.$tags || [])].some((v) => v && low(v) === w)) return e; } return null; };
  // someone he leads to a place: they follow him once he has spoken to them
  const lead = (ob) => {
    const npc = findWho(ob.tag), to = findPlace(ob.to) || findWho(ob.to); if (!npc || !to || npc === to) return false; if (!npc.rpgEscort) npc.rpgEscort = { to: ob.to, r: ob.radius || 3 };
    if (npc.pos.distanceTo(to.pos) > (ob.radius || 3) + 1.5) return false; npc.rpgEscort = null; npc.escorting = false; npc.home?.copy?.(npc.pos); npc.say?.('We made it! Thank you!', 3); npc.emote?.('smile', 2.5); return true;
  };
  // event listeners (auto-removed when a restart builds a fresh objectives object)
  const offs = [];
  const on = (name, fn) => { const ev = ctx.events; if (!ev?.on) return; const w = (...a) => { if (ctx.objectives !== O) { O.dispose(); return; } fn(...a); }; const off = ev.on(name, w); offs.push(typeof off === 'function' ? off : () => ev.off?.(name, w)); };
  let hears = false;
  function listen() {
    if (hears) return; hears = true;
    on('coin', (p) => { const n = +p?.added || 0; if (n > 0) O.report('collect', { tag: 'coin', n }); });
    on('star', () => O.report('collect', { tag: 'star' }));
    on('key', (p) => { if (p && p.keys > (O._keys | 0)) O.report('collect', { tag: 'key' }); O._keys = p?.keys | 0; });
    on('enemyDied', (p) => {
      const e = p?.entity; if (e && (e.isProp || e.isProjectile || e.friendly || e.isSummon)) return;
      const d = e?.def || (p?.type ? ctx.registry?.getDef?.(p.type) : null);
      const tags = [...(d?.tags || []), ...(Array.isArray(e?.tags) ? e.tags : [])]; if (e?.isBoss) tags.push('boss');
      tags.push(...[].concat(e?.part?.props?.$group || []), ...(e?.part?.props?.$tags || [])); O.report('defeat', { tag: p?.type || e?.part?.type, tags, with: e?._lastFam || 'melee' });
    });
    on('playerDied', () => { for (const ob of [...list, ...others]) if ((ob.type === 'survive' || ob.survives === 'no') && ob.n < ob.count) { ob.n = 0; ob.have = 0; ob._t = 0; } else if (ob.time > 0) ob._t = 0; changed({}); });
    if (list.some((ob) => !ob.active)) on('signal', (ch, onv) => { if (onv) O.activate(ch); });
    on('cutscene', (p) => { if (p?.done && p.name) O.report('watch', { tag: p.name }); });
    for (const k of ['crafted', 'madePiece']) on(k, (p) => O.report('make', { tag: p?.id, tags: p?.recipe?.tags }));
    on('palTamed', (p) => O.report('catch', { tag: p?.rec?.id || p?.pal?.part?.type })); on('caught', (p) => O.report('catch', { tag: p?.id || p?.kind }));
    on('race', (p) => { if (p?.finished && p.place === 1) O.report('win', { tag: 'race' }); }); on('match', (p) => { if (p?.over && p.won) O.report('win', { tag: 'match' }); }); on('contestWon', (p) => O.report('win', { tag: p?.contest || p?.kind }));
    on('battleWon', () => O.report('win', { tag: 'battle' })); on('duelWon', () => O.report('win', { tag: 'duel' }));
  }
  if (list.length) listen();
  ctx.rewind?.add({ name: 'objectives', roots: [list, qmap, others], get: () => [toastT, winT, pollT], set: (v) => { [toastT, winT, pollT] = v; }, after() { for (const ob of list) { const had = ob.survives === 'yes' && survived[ob.key]; if (had) { ob.n = Math.max(ob.n, had.n); ob.have = Math.max(ob.have, had.have); } } } }); // checkpoint rewind (play/rewind.js)
  return O;
}
