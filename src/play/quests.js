// ctx.quests: the quests of this level and of its game (settings.quests, core/goals.js). A quest is a list of goals, one after another; each is
// counted by systems/objectives.js like a goal of the level. Quests made from level goals that share a name are shown beside them.
//   defs: Map id -> quest    find(id or name) -> id    state(id) 'none' | 'active' | 'done'    start(id)    step(id) -> the goal he is at
//   log() -> rows for the screen and the journal    choose(id, k)    show(id, on): on the screen or only in the journal    pay(rewards)
//   offer(npc) -> a talk, when someone has something to say about a quest    marker(npc) 'give' | 'busy' | 'ready' | null
//   use(place) / verb(place): a place where something is used
// How far he is, is in the save (data.quests: { id: { st, i, n, have, done: [steps], off } }), so a quest goes on in the next level.
// Quests of the older RPG kit are read here too, unless that kit runs: then it plays them itself.
import { cleanQuests, describeObjective, goalOf, mergeGoals, oldQuests, rewardText } from '../core/goals.js';
import { matchesSchedule } from '../systems/calendar.js';
import { npcHub } from '../systems/npc.js';

const low = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, '_');
export function createQuests(ctx) {
  const kit = !!ctx.kits?.rpg, O = () => ctx.objectives, mem = (ctx._questMem ||= {}), S = () => { const d = ctx.save?.data || mem; return (d.quests ||= {}); };
  const old = kit ? {} : oldQuests(ctx.gameInfo?.game?.story?.quests, ctx.level?.ext?.rpg?.quests), defs = new Map(Object.entries(mergeGoals(old, cleanQuests(ctx.settings?.quests)))), goals = mergeGoals(ctx.settings?.goals);
  const now = new Map(), offs = [], on = (n, f) => { const off = ctx.events?.on?.(n, f); if (typeof off === 'function') offs.push(off); };
  const places = new Set(), hush = new Set(); let began = false, poll = 0, asking = null;
  const say = (t) => ctx.game?.toast?.(t), play = (n, o) => ctx.audio?.play?.(n, o), tell = (p) => { ctx.events?.emit('objective', { list: O()?.list || [], ...p }); }, fire = (k, id, n) => { try { ctx.rules?.fire?.(k, { value: id, n, groups: [id, defs.get(id)?.name].filter(Boolean) }); } catch (e) { console.error(e); } };
  const stepAt = (id) => { const q = S()[id], d = defs.get(id); return q?.st === 'active' && d ? d.steps[q.i] || null : null; }, his = (npc, name) => !!name && [npc.displayName, npc.tag, ...(npc.tags || [])].some((t) => low(t) === low(name));
  const goalAt = (id) => { const s = stepAt(id), g = s && goalOf(s, goals); if (!g) return null; return g.type === 'talk' && !g.tag ? { ...g, tag: defs.get(id).giver } : g.type === 'fetch' && !g.to ? { ...g, to: defs.get(id).giver } : g; };
  const open = (d) => (!d.during || matchesSchedule(d.during, ctx.clock, ctx.weather?.kind, ctx.save)) && (!d.needs || Q.state(d.needs) === 'done');

  // the goal he is at is watched until it is done
  function enter(id, fresh = true) {
    leave(id); const q = S()[id], g = goalAt(id), s = stepAt(id); if (!q || q.st !== 'active') return; if (!s) return finish(id);
    if (!g) return advance(id); // its goal is gone: it does not hold him up
    if (fresh) { q.n = 0; q.have = 0; } if (g.type === 'choose') { now.set(id, { g, ob: null }); poll = 0; return; }
    const ob = O()?.watch?.({ ...g, count: g.count, survives: '' }, { quest: true, change: (x) => { q.n = x.n; q.have = x.have; }, done: () => { q.n = ob?.count || 1; advance(id); } }); if (!ob) return;
    if (!fresh) { ob.n = Math.min(ob.count, q.n || 0); ob.have = Math.min(ob.count, q.have || 0); } now.set(id, { g, ob });
    if ((g.type === 'talk' || g.type === 'fetch') && ctx._npcHub?.panel) { ob.active = false; hush.add(ob); } // the talk that brought him here is not the next one
  }
  function leave(id) { const w = now.get(id); if (w?.ob) O()?.unwatch?.(w.ob); now.delete(id); }
  function advance(id, to) {
    const q = S()[id], d = defs.get(id); if (!q || !d) return; leave(id); (q.done ||= []).push(q.i); const at = to && to !== 'end' ? d.steps.findIndex((s) => s.id === to) : -1; q.i = to === 'end' ? d.steps.length : at >= 0 ? at : q.i + 1;
    if (q.done.length > 400) return finish(id); // a choice that leads round and round
    if (q.i >= d.steps.length) return finish(id); play('checkpoint', { pitch: 1.2 }); enter(id); tell({ quest: d.name, step: q.i }); fire('questStep', id, q.i);
  }
  function finish(id) {
    const q = S()[id], d = defs.get(id); leave(id); q.st = 'done'; const got = Q.pay(d.rewards); say(`Quest complete: ${d.name}!${got.length ? ' ' + got.join(', ') : ''}`); play('cheer');
    const p = ctx.player?.pos; if (p) ctx.particles?.burst?.('confetti', p.clone().setY(p.y + 1.6), { count: 30 }); tell({ quest: d.name, done: true, questDone: true }); fire('questDone', id); for (const [k, x] of defs) if (x.start === 'level' && x.needs === id) Q.start(k);
  }
  function ask(id) {
    const g = now.get(id)?.g, d = defs.get(id); if (!g || asking) return; asking = id; const npc = O()?.who?.(d.giver) || null;
    try { if (!npcHub(ctx).openTree(npc, { nodes: [{ id: 'c', who: npc ? '' : d.giver || '', say: g.tag || 'What will you do?', choices: g.options.map((o, k) => ({ label: o.label || `Answer ${k + 1}`, do: [{ do: 'questChoice', quest: id, n: k }] })) }] }, { key: 'quest:' + id, onEnd: () => { asking = null; } })) asking = null; } catch (e) { asking = null; console.error(e); }
  }

  const Q = {
    rewindSkip: true, defs, goals,
    find(v) { const k = String(v ?? ''); if (defs.has(k)) return k; const w = low(k); if (w) for (const [id, d] of defs) if (low(id) === w || low(d.name) === w) return id; return null; },
    nameOf: (v) => { const id = Q.find(v); return id ? defs.get(id).name : null; },
    state(v) { const id = Q.find(v); return id ? S()[id]?.st || 'none' : kit && ctx.kits.rpg.quests?.has?.(String(v)) ? ctx.kits.rpg.questState(String(v)) : O()?.questState?.(v) || 'none'; },
    step: (v) => { const id = Q.find(v); return id ? goalAt(id) : null; },
    start(v, { quiet = false } = {}) {
      const id = Q.find(v), d = id && defs.get(id); if (!d) return kit && ctx.kits.rpg.quests?.has?.(String(v)) ? ctx.kits.rpg.startQuest(String(v)) : !!O()?.startQuest?.(v);
      const had = S()[id]; if (had && (had.st === 'active' || !d.repeat) || !open(d)) return false; S()[id] = { st: 'active', i: 0, n: 0, have: 0, done: [] }; if (!quiet) { say('New quest: ' + d.name); play('unlock', { pitch: 0.9 }); }
      enter(id); tell({ quest: d.name, started: true }); fire('questStep', id, 0); return true;
    },
    choose(id, k) { const g = now.get(id)?.g; asking = null; if (g?.type !== 'choose') return; const o = g.options[k] || {}; if (o.flag) { if (ctx.rules?.flags?.set) ctx.rules.flags.set(o.flag, true); else ctx.save?.setFlag?.(o.flag, true); } S()[id].pick = k; advance(id, o.goto); },
    show(id, yes) { const q = S()[id]; if (q) { q.off = !yes; tell({ quest: defs.get(id).name }); } },
    // what a quest or a goal gives. -> it in words
    pay(r) {
      if (!r) return []; const G = ctx.growth, words = rewardText(r, { stats: !!G?.stats, levels: !!G?.hasLevels }); if (r.sparks) ctx.game?.earnCoins?.(r.sparks, 'quest'); if (r.xp) G?.giveXp?.(r.xp, 'quest'); if (r.stat) G?.givePoints?.(r.stat, 'stat'); if (r.skill) G?.givePoints?.(r.skill, 'skill');
      if (r.flag) { if (ctx.rules?.flags?.set) ctx.rules.flags.set(r.flag, true); else ctx.save?.setFlag?.(r.flag, true); } if (r.channel) ctx.signals?.set?.(r.channel, true);
      const L = ctx.loot; for (const t of [r.gives?.length && { rolls: 1, guaranteed: r.gives, entries: [] }, r.table]) if (t) for (const x of L?.roll?.(t) || []) L.take(x); return words;
    },
    log() {
      const rows = []; for (const [id, d] of defs) {
        const q = S()[id], st = q?.st || 'none', w = now.get(id), steps = [];
        if (q) { const seen = [...new Set(q.done || [])].filter((i) => d.steps[i]); for (const i of seen) steps.push({ i, ob: { type: '', n: 1, count: 1, have: 0 }, text: words(id, i), done: true, active: true, progress: 1 }); if (st === 'active') steps.push({ i: q.i, ob: w?.ob || { type: '', n: 0, count: 1, have: 0 }, text: words(id, q.i), done: false, active: true, progress: w?.ob ? w.ob.n / w.ob.count : 0 }); }
        const forks = d.steps.some((s) => goalOf(s, goals)?.type === 'choose'); if (!forks || !q) for (let i = q ? (st === 'done' ? d.steps.length : q.i + 1) : 0; i < d.steps.length; i++) steps.push({ i, ob: { type: '', n: 0, count: 1, have: 0 }, text: words(id, i), done: false, active: false, progress: 0 });
        rows.push({ id, name: d.name, def: d, steps, active: st === 'active' || st === 'done', done: st === 'done', state: st, optional: true, seq: true, off: !!q?.off, total: d.steps.length, current: steps.findIndex((s) => s.active && !s.done) });
      }
      return [...(O()?.quests?.() || []).map((q) => ({ ...q, state: q.done ? 'done' : q.active ? 'active' : 'none' })), ...rows];
    },
    get forStories() { return { quests: defs, questState: Q.state, curStep: Q.step, startQuest: Q.start, advance: (id, to) => S()[id]?.st === 'active' && advance(id, to) }; }, // game/Threads.js
    // ---- people
    // the quest someone has something to say about: the one he can take or is on, else the last he did
    of(npc) { if (kit) return null; const own = npc.questList?.length ? npc.questList.map((x) => Q.find(x)).filter(Boolean) : [...defs].filter(([, d]) => d.start !== 'rule' && his(npc, d.giver)).map(([id]) => id), st = (id) => Q.state(id); return own.find((id) => st(id) === 'active') || own.find((id) => st(id) === 'none' && defs.get(id).start !== 'level' && open(defs.get(id))) || own.find((id) => st(id) === 'none') || own.find((id) => defs.get(id).repeat && open(defs.get(id))) || own[own.length - 1] || null; },
    waitsFor(npc) { for (const [id, { g, ob }] of now) if (ob && ((g.type === 'talk' && his(npc, g.tag)) || (g.type === 'fetch' && his(npc, g.to)))) return { id, g, ob, ready: g.type === 'talk' || O().ready(ob) }; return null; },
    offer(npc) {
      const w = Q.waitsFor(npc); if (w?.ready) return w.g.says ? { nodes: [{ id: 'a', say: w.g.says, emote: 'happy' }] } : null; // his own lines; the end of the talk is the goal
      if (w && w.g.type === 'fetch') return { nodes: [{ id: 'a', say: defs.get(w.id).busy || `Still waiting: ${describeObjective(w.ob).toLowerCase()}. You have ${w.ob.have} of ${w.ob.count}.`, emote: 'worried' }] };
      const id = Q.of(npc), d = id && defs.get(id); if (!d) return null; const st = Q.state(id), again = st === 'done' && d.repeat && open(d);
      if (st === 'none' || again) {
        if (d.start === 'level' && !again) return null; if (!open(d)) return d.busy ? { nodes: [{ id: 'a', say: d.busy }] } : null; const r = rewardText(d.rewards, { stats: !!ctx.growth?.stats, levels: !!ctx.growth?.hasLevels }).join(', ');
        return { nodes: [{ id: 'a', say: d.offer || d.summary || 'I could use a hand.', emote: 'worried' }, { id: 'b', say: `{gold}${d.name}{/}: ${d.summary && d.offer ? d.summary : words(id, 0) + '.'}${r ? ` Reward: ${r}.` : ''}`, choices: [{ label: 'I\'ll do it!', do: [{ do: 'quest', value: id }], goto: 'y' }, { label: 'Not right now', goto: 'n' }] }, { id: 'y', say: 'Thank you! I knew I could count on you.', emote: 'happy', goto: '$end' }, { id: 'n', say: 'Oh. Well, the offer stands.', goto: '$end' }] };
      }
      if (st === 'active') return { nodes: [{ id: 'a', say: d.busy || `How is it going? ${describeObjective(now.get(id)?.ob || goalAt(id))}.`, emote: 'worried' }] };
      return d.thanks ? { nodes: [{ id: 'a', say: d.thanks, emote: 'happy' }] } : null;
    },
    marker(npc) { const w = Q.waitsFor(npc); if (w) return w.ready ? 'ready' : 'busy'; const id = Q.of(npc); if (!id) return null; const d = defs.get(id), st = Q.state(id); return st === 'active' ? 'busy' : (st === 'none' && d.start !== 'level' || st === 'done' && d.repeat) && open(d) ? 'give' : null; },
    // where the goals he is at are, for the map: [{ pos, label, id }]
    targets() { const out = []; for (const [id, { ob }] of now) if (ob && !S()[id]?.off) { const e = O().where(ob); if (e) out.push({ id, pos: e.pos, label: defs.get(id).name }); } for (const ob of O()?.list || []) if (ob.active && ob.n < ob.count) { const e = O().where(ob); if (e) out.push({ pos: e.pos, label: ob.label || describeObjective(ob) }); } return out; },
    // ---- places
    verb(e) { for (const { g } of now.values()) if (g.type === 'use' && O().place(g.tag) === e) return g.verb || 'Use'; for (const g of O()?.list || []) if (g.type === 'use' && g.active && g.n < g.count && O().place(g.tag) === e) return g.verb || 'Use'; return null; },
    use(e) {
      const all = [...[...now.values()].filter((w) => w.ob).map((w) => w.ob), ...(O()?.list || [])].filter((g) => g.type === 'use' && g.active && g.n < g.count && O().place(g.tag) === e), g = all[0]; if (!g) return false;
      if (g.item) { if (!(ctx.bag?.count(g.item) > 0)) { say(`You need the ${(describeObjective({ type: 'have', tag: g.item, count: 1 })).replace(/^Have 1 /, '')}`); play('empty'); return false; } ctx.bag.take(g.item, 1); }
      ctx.particles?.burst?.('sparkle', e.pos.clone().setY(e.pos.y + 1), { count: 18 }); O().report('use', { tag: g.tag }); return true;
    },
    update(dt) {
      if (hush.size && !ctx._npcHub?.panel) { for (const ob of hush) ob.active = true; hush.clear(); }
      if (!began) { began = true; for (const id of Object.keys(S())) if (S()[id]?.st === 'active' && defs.has(id)) enter(id, false); for (const [id, d] of defs) if (d.start === 'level' && !S()[id]) Q.start(id, { quiet: true }); }
      for (const e of places) { e.hub.tick(dt); break; } if ((poll -= dt) > 0) return; poll = 0.5;
      for (const g of [...[...now.values()].map((w) => w.ob), ...(O()?.list || [])]) if (g?.type === 'use' && g.active && g.n < g.count) { const e = O().place(g.tag); if (e && !e.hub && !places.has(e) && !e.interact) { places.add(e); Object.assign(e, { talkRange: 2.4, bubbleY: 1.8, bubble: null, bubbleT: 0, hub: npcHub(ctx), canInteract: () => !!Q.verb(e), interact: () => Q.use(e) }); Object.defineProperty(e, 'prompt', { configurable: true, get: () => Q.verb(e) || 'Use' }); e.hub.add(e); } }
      for (const [id, d] of defs) if (d.start === 'level' && !S()[id] && (d.during || d.needs)) Q.start(id); for (const [id, w] of now) if (w.g.type === 'choose' && !asking && !ctx.paused && !ctx._npcHub?.panel) ask(id);
    },
    dispose() { for (const off of offs) off(); for (const id of [...now.keys()]) leave(id); },
  };
  function words(id, i) { const d = defs.get(id), g = goalOf(d.steps[i], goals), w = i === S()[id]?.i ? now.get(id)?.ob : null; if (!g) return 'Something that is gone'; return describeObjective(w || { ...g, count: Math.max(1, +g.count || 1), ...(g.type === 'talk' && !g.tag ? { tag: d.giver } : g.type === 'fetch' && !g.to ? { to: d.giver } : g.type === 'quest' ? { questName: Q.nameOf(g.tag) } : {}) }); }
  ctx.rewind?.add({ name: 'quests', after() { asking = null; now.clear(); hush.clear(); for (const ob of [...(O()?.others || [])]) if (ob.on?.quest) O().unwatch(ob); if (began) for (const id of Object.keys(S())) if (S()[id]?.st === 'active' && defs.has(id)) enter(id, false); } });
  return Q;
}
