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

export const OBJECTIVE_TYPES = [
  { type: 'reach_goal', label: 'Reach the goal', icon: 'star', blurb: 'Touch the goal star.', fields: [] },
  { type: 'collect', label: 'Collect', icon: 'coin', blurb: 'Pick up a number of things.', fields: [
    { key: 'tag', label: 'What', kind: 'select', options: [['coin', 'Coins'], ['star', 'Stars'], ['key', 'Keys'], ['token', 'Toy tokens'], ['mana', 'Mana potions'], ['wisp', 'Soul wisps']], default: 'coin', allowCustom: true },
    { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 999, step: 1, default: 10 }] },
  { type: 'defeat', label: 'Defeat enemies', icon: 'enemies', blurb: 'Beat enemies (optionally of one kind).', fields: [
    { key: 'tag', label: 'Enemy kind (blank = any)', kind: 'text', placeholder: 'e.g. walker or boss', default: '' },
    { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 999, step: 1, default: 0 }] },
  { type: 'score', label: 'Score goals', icon: 'sports', blurb: 'Get balls into goals, hoops or targets.', fields: [
    { key: 'tag', label: 'Goal tag (blank = any)', kind: 'text', placeholder: 'e.g. hoop', default: '' },
    { key: 'count', label: 'Goals to score', kind: 'number', min: 1, max: 99, step: 1, default: 3 }] },
  { type: 'pins', label: 'Knock down pins', icon: 'sports', blurb: 'Topple bowling pins.', fields: [
    { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 99, step: 1, default: 0 }] },
  { type: 'race', label: 'Race', icon: 'clock', blurb: 'Fly or run through the numbered rings in order, then cross the finish.', fields: [
    { key: 'time', label: 'Time limit (s, 0 = none)', kind: 'number', min: 0, max: 900, step: 5, default: 0 }] },
  { type: 'survive', label: 'Survive', icon: 'heart', blurb: 'Stay alive for a while (dying sets the clock back).', fields: [
    { key: 'time', label: 'Seconds', kind: 'number', min: 5, max: 900, step: 5, default: 60 }] },
  { type: 'deliver', label: 'Deliver', icon: 'items', blurb: 'Carry things onto a delivery pad, or to a townsfolk (set "To").', fields: [
    { key: 'tag', label: 'Item tag (blank = any)', kind: 'text', placeholder: 'e.g. crate', default: '' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 99, step: 1, default: 3 },
    { key: 'to', label: 'To townsfolk (tag, blank = pad)', kind: 'text', placeholder: 'e.g. baker', default: '' }] },
  // W3-07 quest objectives (townsfolk: systems/npc.js)
  { type: 'talk', label: 'Talk to someone', icon: 'items', blurb: 'Talk to a townsfolk (by its tag or type).', fields: [
    { key: 'tag', label: 'Who (tag)', kind: 'text', placeholder: 'e.g. baker', default: '' }] },
  { type: 'fetch', label: 'Collect for someone', icon: 'coin', blurb: 'Collect things, then bring them to a townsfolk.', fields: [
    { key: 'tag', label: 'What (item tag)', kind: 'text', placeholder: 'e.g. flower', default: 'flower' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 99, step: 1, default: 3 },
    { key: 'to', label: 'Bring to (tag)', kind: 'text', placeholder: 'e.g. gardener', default: '' }] },
  { type: 'escort', label: 'Escort', icon: 'flag', blurb: 'Lead a townsfolk to a quest flag with the same tag.', fields: [
    { key: 'tag', label: 'Who (tag)', kind: 'text', placeholder: 'e.g. lost_kid', default: '' }] },
  { type: 'photo', label: 'Take a photo', icon: 'target', blurb: 'Snap something with the Snap Camera (aim + attack).', fields: [
    { key: 'tag', label: 'Subject (tag or type)', kind: 'text', placeholder: 'e.g. npc or realm_gobbin', default: '' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 20, step: 1, default: 1 }] },
  // V2-09 story steps
  { type: 'reach', label: 'Go somewhere', icon: 'flag', blurb: 'Reach a named place: a trigger zone, a named part or a group.', fields: [
    { key: 'tag', label: 'Where (zone / part name)', kind: 'text', placeholder: 'e.g. Old Mill', default: '' }] },
  { type: 'flag', label: 'Make something happen', icon: 'logic', blurb: 'Done when a game flag is set (by a talk choice or a rule).', fields: [
    { key: 'tag', label: 'Flag name', kind: 'text', placeholder: 'e.g. helped Mossby', default: '' }] },
  { type: 'counter', label: 'Raise a counter', icon: 'logic', blurb: 'Done when a rule counter reaches a number.', fields: [
    { key: 'tag', label: 'Counter name', kind: 'text', placeholder: 'e.g. lanterns', default: '' },
    { key: 'count', label: 'Reach', kind: 'number', min: 1, max: 9999, step: 1, default: 3 }] },
  { type: 'have', label: 'Have an item', icon: 'items', blurb: 'Done while the hero holds enough of an item (coins, keys, rule items).', fields: [
    { key: 'tag', label: 'Item', kind: 'text', placeholder: 'e.g. acorn or coin', default: 'coin' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 999, step: 1, default: 1 }] },
  { type: 'watch', label: 'See a cutscene', icon: 'camera', blurb: 'Done when a cutscene has played to the end (or been skipped).', fields: [
    { key: 'tag', label: 'Cutscene name', kind: 'text', placeholder: 'e.g. Bridge opens', default: '' }] },
];
const CH_OPTS = (none) => [['', none], ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((c) => [c, 'Channel ' + c])];
export const OBJECTIVE_COMMON_FIELDS = [{ key: 'label', label: 'Custom text (optional)', kind: 'text', placeholder: 'shown in the checklist', default: '' },
  { key: 'group', label: 'Quest name (groups it in the quest log)', kind: 'text', placeholder: 'e.g. The Lost Loaf', default: '' },
  { key: 'activate', label: 'Starts when', kind: 'select', options: [...CH_OPTS('At level start'), ['story', 'A talk or rule starts the quest']], default: '' },
  { key: 'seq', label: 'Quest steps', kind: 'select', options: [['', 'All at once'], ['yes', 'One after another']], default: '' },
  { key: 'reward', label: 'When done, switch on', kind: 'select', options: CH_OPTS('Nothing'), default: '' },
  { key: 'sparks', label: 'Coins reward', kind: 'number', min: 0, max: 999, step: 5, default: 0 },
  { key: 'optional', label: 'Side quest (not needed to win)', kind: 'select', options: [['', 'Needed to win'], ['yes', 'Optional side quest']], default: '' }];
export const OBJECTIVE_MODES = [{ id: 'all', label: 'Complete all goals' }, { id: 'any', label: 'Complete any one goal' }];
// Objective types that systems report but the editor's picker does not list (set from level data: showcases, presets).
// Without these createObjectives used to drop them silently, so e.g. a golf/bowling showcase fell back to "reach the star".
export const REPORTED_TYPES = {
  arcade: 'Score points in an arcade game', arcade_goal: 'Beat an arcade target score', bowling: 'Bowl', golf: 'Play mini golf',
  break: 'Break things', build: 'Build pieces', craft: 'Craft items', dice: 'Roll the dice', garage: 'Tune up a ride in the Garage',
  melody: 'Play a melody', party: 'Win the Party Cup', pins_strike: 'Bowl a strike', race_finish: 'Cross the finish line',
};
export const objectiveType = (type) => OBJECTIVE_TYPES.find((t) => t.type === type) || null;
const knownType = (type) => !!objectiveType(type) || Object.prototype.hasOwnProperty.call(REPORTED_TYPES, type);
const _warned = new Set();
const warnUnknown = (type, where) => { if (_warned.has(type)) return; _warned.add(type); console.warn(`[objectives] unknown objective type "${type}" (${where}); it can never be completed`); };

const plural = (n, one, many = one + 's') => (n === 1 ? one : many);
const COLLECT_WORDS = { coin: 'coin', star: 'star', key: 'key', token: 'toy token', mana: 'mana potion', wisp: 'soul wisp' };
const fmtS = (t) => { t = Math.max(0, Math.round(t)); return t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : `${t}s`; };
const nice = (t) => String(t).replace(/^(meadow|star|realm|tide|gulch|gloom|fern|volt|champ|npc)_/, '').replace(/_/g, ' ');
export function describeObjective(o) {
  if (!o) return '';
  if (o.label) return String(o.label);
  const c = o.count, tag = o.tag;
  switch (o.type) {
    case 'reach_goal': return 'Reach the goal star';
    case 'collect': { const w = COLLECT_WORDS[tag] || String(tag || 'thing').replace(/_/g, ' '); return `Collect ${c} ${plural(c, w)}`; }
    case 'defeat': return tag ? `Defeat ${c} ${String(tag).replace(/^[a-z]+_/, '').replace(/_/g, ' ')}${c === 1 ? '' : 's'}` : `Defeat ${c} ${plural(c, 'enemy', 'enemies')}`;
    case 'score': return `Score ${c} ${plural(c, 'goal')}`;
    case 'pins': return `Knock down ${c} ${plural(c, 'pin')}`;
    case 'race': return o.time > 0 ? `Finish the race in ${fmtS(o.time)}` : 'Finish the race';
    case 'survive': return `Survive ${fmtS(o.time || c)}`;
    case 'deliver': return `Deliver ${c} ${tag ? nice(tag) : 'item'}${c === 1 ? '' : 's'}${o.to ? ' to ' + nice(o.to) : ''}`;
    case 'talk': return tag ? `Talk to ${nice(tag)}` : 'Talk to someone';
    case 'fetch': return `Bring ${c} ${tag ? nice(tag) : 'item'}${c === 1 ? '' : 's'}${o.to ? ' to ' + nice(o.to) : ''}`;
    case 'escort': return tag ? `Escort ${nice(tag)}` : 'Escort your friend';
    case 'photo': return `Photograph ${c > 1 ? c + ' ' : ''}${tag ? nice(tag) : 'something'}`;
    case 'reach': return tag ? `Go to ${tag}` : 'Find the place';
    case 'flag': return tag ? `Make it happen: ${tag}` : 'Make it happen';
    case 'counter': return tag ? `Get ${tag} to ${c}` : `Reach ${c}`;
    case 'have': { const w = COLLECT_WORDS[tag] || String(tag || 'item').replace(/_/g, ' '); return `Have ${c} ${plural(c, w)}`; }
    case 'watch': return tag ? `Watch "${tag}"` : 'Watch the scene';
    default: return REPORTED_TYPES[o.type] ? `${REPORTED_TYPES[o.type]}${c > 1 ? ` (${c})` : ''}` : `${o.type} ${c > 1 ? c : ''}`.trim();
  }
}

const RING_TYPES = new Set(['race_ring']);
const QUEST_TYPES = new Set(['talk', 'fetch', 'escort', 'photo', 'reach', 'flag', 'counter', 'have', 'watch']);
const POLL_TYPES = new Set(['reach', 'flag', 'counter', 'have']);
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
  const list = [];
  for (const o of raw) {
    if (!o || typeof o.type !== 'string') continue;
    if (!knownType(o.type)) { warnUnknown(o.type, 'level settings'); continue; }
    const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const ob = { type: o.type, tag: str(o.tag), count: Math.max(0, Math.round(+o.count || 0)), time: Math.max(0, +o.time || 0), label: typeof o.label === 'string' ? o.label.trim() : '', n: 0, doneAt: null,
      to: str(o.to), group: str(o.group), activate: str(o.activate), reward: str(o.reward), sparks: Math.max(0, +o.sparks || 0), optional: !!o.optional && o.optional !== 'no', have: 0,
      seq: !!o.seq && o.seq !== 'no' && o.seq !== '' };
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
    list.push(ob);
  }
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
  const matches = (ob, o) => (!ob.tag || ob.tag === 'any' || ob.tag === o.tag || (Array.isArray(o.tags) && o.tags.includes(ob.tag)))
    && (!ob.to || ob.to === o.to || (Array.isArray(o.toTags) && o.toTags.includes(ob.to)));
  let toastT = -10, winT = -1, pollT = 0;
  const note = (i, field, n) => ctx.rewind?.stays.note('goal', n, null, { i, field }); // play/stays.js
  const setTimeout0 = (fn) => { Promise.resolve().then(fn).catch((e) => console.error(e)); };
  const toast = (s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
  const sound = (n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };

  const O = {
    list, race, mode: ctx.settings?.objectiveMode === 'any' ? 'any' : 'all',
    report(type, o = {}) {
      o = o || {};
      if (typeof type !== 'string' || !knownType(type)) { warnUnknown(String(type), 'report'); return false; }
      let hit = false;
      list.forEach((ob, i) => {
        if (!ob.active || ob.n >= ob.count) return;
        // collect-for-NPC: pickups fill the bag ('have'); handing in (report 'fetch' {to}) completes it
        if (ob.type === 'fetch') {
          if (type === 'collect' && (ob.tag === o.tag || (Array.isArray(o.tags) && o.tags.includes(ob.tag)))) { const add = Number.isFinite(+o.n) ? +o.n : 1; if (add > 0 && ob.have < ob.count) { note(i, 'have', Math.min(ob.count - ob.have, add)); ob.have = Math.min(ob.count, ob.have + add); hit = true; if (ob.have >= ob.count && !ob._full) { ob._full = true; toast(`Got all ${ob.count}! Bring them${ob.to ? ' to ' + nice(ob.to) : ' back'}`); } } }
          else if (type === 'fetch' && (!ob.to || ob.to === o.to || (Array.isArray(o.toTags) && o.toTags.includes(ob.to))) && ob.have >= ob.count) { ob.n = ob.count; hit = true; O._complete(ob, i); }
          return;
        }
        if (ob.type !== type || !matches(ob, o)) return;
        const add = Number.isFinite(+o.n) ? +o.n : 1; if (add <= 0) return;
        note(i, 'n', Math.min(ob.count - ob.n, add)); ob.n = Math.min(ob.count, ob.n + add); hit = true;
        if (ob.n >= ob.count) O._complete(ob, i);
      });
      if (hit) changed({});
      return hit;
    },
    _complete(ob, i) {
      if (ob.doneAt != null) return; ob.doneAt = ctx.game?.time ?? 0;
      sound('checkpoint'); toast('✔ ' + describeObjective(ob));
      if (ob.sparks > 0) { try { ctx.game?.earnCoins?.(ob.sparks, 'quest'); } catch (e) {} }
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
      if (ctx.objectives !== O) return;
      if (race && race.active && !race.finished) {
        race.t += dt;
        if (race.limit > 0 && race.t > race.limit) O._resetRace(race.rings.length ? `Too slow! Back to ring ${race.rings[0]}` : 'Too slow! Try again');
      }
      // survive objectives count whole seconds of being alive
      for (let i = 0; i < list.length; i++) {
        const ob = list[i]; if (ob.type !== 'survive' || ob.n >= ob.count || !ob.active) continue;
        if (ctx.player?.dead || ctx.game?.finished) continue;
        ob._t = (ob._t || 0) + dt; const whole = Math.floor(ob._t);
        if (whole > ob.n) { ob.n = Math.min(ob.count, whole); if (ob.n >= ob.count) O._complete(ob, i); changed({}); }
      }
      // V2-09 polled story steps (5x a second)
      pollT -= dt;
      if (pollT <= 0) { pollT = 0.2; for (let i = 0; i < list.length; i++) { const ob = list[i]; if (ob.active && ob.n < ob.count && POLL_TYPES.has(ob.type)) O._poll(ob, i); } }
      if (winT >= 0) { winT -= dt; if (winT < 0) { winT = -2; try { if (O.allDone) ctx.game?.win?.({ force: true, by: 'goals' }); } catch (e) { console.error(e); } } }
    },
    _poll(ob, i) {
      let n = 0;
      try {
        if (ob.type === 'flag') n = (ctx.rules?.flags?.get ? ctx.rules.flags.get(ob.tag) : ctx.save?.getFlag?.(ob.tag)) ? ob.count : 0;
        else if (ob.type === 'counter') n = Math.max(0, Math.floor(+ctx.rules?.vars?.get?.(ob.tag) || 0));
        else if (ob.type === 'have') n = haveItem({ ctx, inv: ctx.rules?.inventory || { get: () => 0 } }, ob.tag || 'coin') | 0;
        else if (ob.type === 'reach') n = O._reached(ob) ? ob.count : 0;
      } catch (e) { n = 0; }
      n = Math.min(ob.count, n);
      if (n === ob.n) return;
      ob.n = n; if (ob.n >= ob.count) O._complete(ob, i); changed({});
    },
    _reached(ob) {
      const p = ctx.player; if (!p?.pos || p.dead || !ob.tag) return false;
      const want = ob.tag.toLowerCase();
      try { for (const c of ctx.world?.volumesAt?.(p.pos, 'trigger') || []) if (String(c.flags?.trigger || '').toLowerCase() === want) return true; } catch (e) {}
      if (!ob._targets || ob._tv !== ctx.entities?.length) {
        ob._tv = ctx.entities?.length;
        ob._targets = (ctx.entities || []).filter((e) => { const P = e.part?.props || {}; const g = Array.isArray(P.$group) ? P.$group : P.$group ? [P.$group] : []; return String(P.name || '').toLowerCase() === want || String(e.displayName || '').toLowerCase() === want || g.some((x) => String(x).toLowerCase() === want); });
      }
      for (const e of ob._targets) {
        if (e.alive === false || e.inactive || !e.pos) continue;
        const sz = Array.isArray(e.def?.size) ? Math.max(+e.def.size[0] || 1, +e.def.size[2] || 1) * Math.max(e.scale?.x || 1, e.scale?.z || 1) : 1;
        const r = 2.2 + sz * 0.5;
        if (Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < r && Math.abs(p.pos.y - e.pos.y) < 4 + sz * 0.5) return true;
      }
      return false;
    },
    dispose() { for (const off of offs) { try { off(); } catch (e) {} } offs.length = 0; },
  };
  // event listeners (auto-removed when a restart builds a fresh objectives object)
  const offs = [];
  const on = (name, fn) => { const ev = ctx.events; if (!ev?.on) return; const w = (...a) => { if (ctx.objectives !== O) { O.dispose(); return; } fn(...a); }; const off = ev.on(name, w); offs.push(typeof off === 'function' ? off : () => ev.off?.(name, w)); };
  if (list.length) {
    on('coin', (p) => { const n = +p?.added || 0; if (n > 0) O.report('collect', { tag: 'coin', n }); });
    on('star', () => O.report('collect', { tag: 'star' }));
    on('key', (p) => { if (p && p.keys > (O._keys | 0)) O.report('collect', { tag: 'key' }); O._keys = p?.keys | 0; });
    on('enemyDied', (p) => {
      const e = p?.entity; if (e && (e.isProp || e.isProjectile || e.friendly || e.isSummon)) return;
      const d = e?.def || (p?.type ? ctx.registry?.getDef?.(p.type) : null);
      const tags = [...(d?.tags || []), ...(Array.isArray(e?.tags) ? e.tags : [])]; if (e?.isBoss) tags.push('boss');
      O.report('defeat', { tag: p?.type, tags });
    });
    on('playerDied', () => { for (const ob of list) if (ob.type === 'survive' && ob.n < ob.count) { ob.n = 0; ob._t = 0; } changed({}); });
    if (list.some((ob) => !ob.active)) on('signal', (ch, onv) => { if (onv) O.activate(ch); });
    if (list.some((ob) => ob.type === 'watch')) on('cutscene', (p) => { if (p?.done && p.name) O.report('watch', { tag: p.name }); });
  }
  ctx.rewind?.add({ name: 'objectives', roots: [list, qmap], get: () => [toastT, winT, pollT], set: (v) => { [toastT, winT, pollT] = v; } }); // checkpoint rewind (play/rewind.js)
  return O;
}
