// ctx.effects: everything that changes what Lad can do, in one list, whoever gave it: clothes, rules, pickups, quest abilities, heroes,
// game modifiers. Each giver has a name (its source) and hands over a list of effects; taking the source away takes back exactly what it gave.
//
//   set(source, list, { secs })   source: 'wear:hat', 'rule:jump', 'quest'...; list: [{ id, value }]; secs: how long (absent = until cleared)
//   add(source, id, value)        raises what this source already gives by value (a rule that gives +1 heart twice gives 2)
//   clear(source)   get(source)   sources() -> [{ source, list, left }]   version (goes up with every change)
//   total(id)                     amounts: the sum; percentages: the factor (1 = unchanged); 'max' kinds: the lowest limit, or Infinity
//   move(name)                    true / false / undefined: PlayerController.moveEnabled asks. Order: rules, Move Zones, effects, the level's own set
//   has('ability:dash')           quest abilities (kits/quest/runtime.js)          amounts('stat:') -> { might: 3 } for the RPG kit
//   tune(t, player)               the hero's tuning table (PlayerController._computeTuning)
//
// Two effects of one kind never fight: amounts add up, percentages multiply, a limit is the lowest one, and a move that one source gives
// is there even if another source takes it. An entry { tune: (t, player) => {} } is for a change that has no kind of its own.
// EFFECT_KINDS is also what menus offer: label, unit, range and a note; effectText(list) says a list in words.
import { JUMPS, MOVE_INFO, MOVE_ORDER, moveLabel } from './player/moveset.js';
import { healthWords } from '../core/health.js';

const JUMP_SPEEDS = [...new Set(Object.values(JUMPS).map((j) => j.vy))];
const scale = (t, keys, f) => { for (const k of keys) if (Number.isFinite(t[k])) t[k] *= f; };
const more = (who, what) => (v) => `${who} ${Math.abs(v)}% ${v < 0 ? 'less' : 'more'}${what ? ' ' + what : ''}`;
export const EFFECT_KINDS = {
  hearts: { label: 'Hearts', kind: 'amount', min: -9, max: 7, step: 1, d: 1, say: (v, health) => `${v > 0 ? '+' : '\u2212'}${healthWords(health, Math.abs(v))}` },
  airJumps: { label: 'Jumps in mid-air', kind: 'amount', min: 1, max: 5, step: 1, d: 1, say: (v) => v === 1 ? 'one more jump in mid-air' : `${v} more jumps in mid-air`, tune: (t, v) => { t.airJumps = Math.max(0, t.airJumps + v); } },
  jump: { label: 'Jump height', kind: 'percent', min: -50, max: 200, step: 5, d: 20, say: (v) => `jumps ${Math.abs(v)}% ${v < 0 ? 'lower' : 'higher'}`, tune: (t, f) => scale(t, JUMP_SPEEDS, Math.sqrt(f)) }, // height goes with the square of the launch
  speed: { label: 'Running speed', kind: 'percent', min: -50, max: 100, step: 5, d: 15, say: (v) => `runs ${Math.abs(v)}% ${v < 0 ? 'slower' : 'faster'}`, tune: (t, f) => scale(t, ['runSpeed', 'groundAccel'], f) },
  swim: { label: 'Swimming speed', kind: 'percent', min: -50, max: 100, step: 5, d: 30, say: (v) => `swims ${Math.abs(v)}% ${v < 0 ? 'slower' : 'faster'}`, tune: (t, f) => scale(t, ['swimSpeed', 'swimAccel'], f) },
  safe: { label: 'Safe time after a hit', kind: 'percent', min: -50, max: 200, step: 10, d: 50, say: (v) => `safe ${Math.abs(v)}% ${v < 0 ? 'shorter' : 'longer'} after a hit`, tune: (t, f) => scale(t, ['iframes'], f) },
  damage: { label: 'Damage he does', kind: 'percent', min: -90, max: 500, step: 5, d: 10, say: (v) => `hits ${Math.abs(v)}% ${v < 0 ? 'softer' : 'harder'}` }, // play/heroHits.js
  xp: { label: 'XP he gets', kind: 'percent', min: -90, max: 500, step: 5, d: 20, note: 'Only where Lad has levels.', say: (v) => `gets ${Math.abs(v)}% ${v < 0 ? 'less' : 'more'} XP` }, // play/growth.js
  melee: { label: 'Damage: fists and hand weapons', kind: 'percent', min: -90, max: 500, step: 5, d: 10, say: more('fists and hand weapons do', 'damage') },
  ranged: { label: 'Damage: shots', kind: 'percent', min: -90, max: 500, step: 5, d: 10, say: more('shots do', 'damage') },
  spells: { label: 'Damage: spells', kind: 'percent', min: -90, max: 500, step: 5, d: 10, say: more('spells do', 'damage') },
  stomps: { label: 'Damage: stomps and other moves', kind: 'percent', min: -90, max: 500, step: 5, d: 10, note: 'A stomp finishes an ordinary foe anyway. This is for tougher ones.', say: more('stomps do', 'damage') },
  friends: { label: 'Damage: his friends', kind: 'percent', min: -90, max: 500, step: 5, d: 20, say: more('friends do', 'damage') },
  crit: { label: 'Chance of a double hit (%)', kind: 'amount', min: 1, max: 100, step: 1, d: 5, say: (v) => `${v}% of hits count double` },
  harm: { label: 'What hits take', kind: 'percent', min: -90, max: 300, step: 5, d: -10, note: 'Whole hearts are rounded, so this is felt most where health is a number or a bar.', say: more('hits take', '') },
  dodge: { label: 'Chance to slip a hit (%)', kind: 'amount', min: 1, max: 90, step: 1, d: 5, say: (v) => `slips ${v}% of hits` },
  revive: { label: 'Gets up once', kind: 'switch', note: 'Once a life: what would knock him out leaves him a last bit of health.', say: () => 'gets up once' },
  spoils: { label: 'Chance to heal by beating a foe (%)', kind: 'amount', min: 1, max: 100, step: 5, d: 20, say: (v) => `${v}% of beaten foes heal` },
  regen: { label: 'Heals by itself (each minute)', kind: 'amount', min: 1, max: 60, step: 1, d: 2, say: (v, health) => `heals ${healthWords(health, v)} a minute` }, // play/bag.js
  wave: { label: 'Stomps make a ring (metres)', kind: 'amount', min: 1, max: 10, step: 0.5, d: 2.5, say: (v) => `stomps hit all within ${v} m` },
  magnet: { label: 'Coins come to him (metres)', kind: 'amount', min: 1, max: 15, step: 0.5, d: 3, say: (v) => `coins come from ${v} m` },
  coins: { label: 'Coins he gets', kind: 'percent', min: -90, max: 500, step: 5, d: 10, say: more('gets', 'coins') },
  mana: { label: 'Mana comes back', kind: 'percent', min: -90, max: 500, step: 5, d: 20, say: (v) => `mana comes back ${Math.abs(v)}% ${v < 0 ? 'slower' : 'faster'}` },
  cooldown: { label: 'Wait between casts', kind: 'percent', min: -90, max: 200, step: 5, d: -10, say: (v) => `waits ${Math.abs(v)}% ${v < 0 ? 'less' : 'longer'} between casts` },
  glide: { label: 'Glide', kind: 'switch', say: () => 'can glide', tune: (t) => { t.glide = true; } },
  rareDrops: { label: 'Rare drops', kind: 'percent', min: -50, max: 300, step: 10, d: 50, note: 'For loot tables. A drop is rare when its chance is 10% or less.', say: (v) => `finds rare drops ${Math.abs(v)}% ${v < 0 ? 'less' : 'more'} often` }, // read where a table is rolled: systems/inside.js, kits/rpg/engine.js
  heartLimit: { label: 'Most hearts he can have', kind: 'max', min: 1, max: 10, step: 1, d: 1, say: (v, health) => `never more than ${healthWords(health, v)}` },
};
// the stats of this level (core/stats.js), so that an effect 'stat:might' has a name in every menu and sentence
export const isMove = (id) => String(id).startsWith('move:') && String(id).slice(5) in MOVE_INFO; // giving one: it is his only while the giver says so (lockedMoves in play/growth.js)
// the moves that a weapon, a garment, a party member or something in a chest gives here. Like a move from a level or a skill, it is not his before (play/bag.js)
const GIVERS = ['$bonus', '$inside', '$loot', 'buffs'];
export function lentMoves(level) {
  const from = [level?.settings?.weapons?.kinds, level?.settings?.wardrobe, level?.ext?.tables, ...(level?.parts || []).flatMap((p) => GIVERS.map((k) => p?.props?.[k]))].filter((x) => x && typeof x === 'object');
  return [...new Set(from.flatMap((x) => [...JSON.stringify(x).matchAll(/"id":"(move:\w+)"/g)].map((m) => m[1])))].filter(isMove);
}
export const moveIds = () => MOVE_ORDER.map((m) => 'move:' + m);
let stats = []; export const nameStats = (list) => { stats = list || []; };
export const effectKind = (id) => { if (EFFECT_KINDS[id]) return EFFECT_KINDS[id]; if (isMove(id)) { const label = moveLabel(id.slice(5)); return { label, kind: 'switch', say: () => `new move: ${label}` }; } if (!String(id).startsWith('stat:')) return null; const s = stats.find((x) => x.id === id.slice(5)); return s ? { label: s.label, kind: 'amount', min: -50, max: 50, step: 1, d: 1, say: (v) => `${v > 0 ? '+' : '\u2212'}${Math.abs(v)} ${s.label}` } : null; };
export const effectIds = () => [...Object.keys(EFFECT_KINDS), ...stats.map((s) => 'stat:' + s.id)];
const kindOf = (id) => EFFECT_KINDS[id]?.kind || (id.startsWith('move:') || id.startsWith('ability:') ? 'switch' : 'amount');
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const clean = (list) => (Array.isArray(list) ? list : []).filter((e) => e && (typeof e.tune === 'function' || typeof e.id === 'string'));

// health: how Lad's health is counted here (core/health.js healthOf); without it, in hearts
export const effectText = (list, health) => clean(list).filter((e) => e.value !== false && effectKind(e.id)).map((e) => effectKind(e.id).say(num(e.value), health)).join(', ');

export function createEffects(ctx) {
  const from = new Map(); // source -> { list, left }
  let sums = null;
  const totals = () => {
    if (sums) return sums;
    const s = sums = { t: new Map(), moves: new Map(), tunes: [] };
    for (const { list } of from.values()) for (const e of list) {
      if (e.tune) { s.tunes.push(e.tune); continue; }
      const k = kindOf(e.id), v = num(e.value);
      if (e.id.startsWith('move:')) { const n = e.id.slice(5); s.moves.set(n, s.moves.get(n) === true || e.value !== false); continue; }
      if (k === 'amount') s.t.set(e.id, (s.t.get(e.id) || 0) + v);
      else if (k === 'percent') s.t.set(e.id, (s.t.get(e.id) ?? 1) * Math.max(0.05, 1 + v / 100));
      else if (k === 'max') s.t.set(e.id, Math.min(s.t.get(e.id) ?? Infinity, v));
      else if (e.value !== false) s.t.set(e.id, 1);
    }
    return s;
  };
  // every change goes through here: the hearts in the bar follow how many he can have now
  const change = (fn) => { const g = ctx.effects === E ? ctx.game : null, had = g?.maxHearts; fn(); sums = null; E.version++; g?.heartsMoved?.(g.maxHearts - had); };
  const E = {
    version: 0,
    set(source, list, { secs = 0 } = {}) { change(() => from.set(String(source), { list: clean(list), left: secs > 0 ? secs : null })); return E; },
    add(source, id, value) {
      const list = (from.get(String(source))?.list || []).map((e) => ({ ...e })), e = list.find((x) => x.id === id);
      if (e) e.value = num(e.value) + num(value); else list.push({ id, value });
      return E.set(source, list);
    },
    clear(source) { source = String(source); if (!from.has(source)) return false; change(() => from.delete(source)); return true; },
    get: (source) => from.get(String(source))?.list || null,
    sources: () => [...from].map(([source, { list, left }]) => ({ source, list, left })),
    total(id) { const k = kindOf(id); return totals().t.get(id) ?? (k === 'percent' ? 1 : k === 'max' ? Infinity : 0); },
    has: (id) => totals().t.has(id),
    move: (name) => totals().moves.get(name),
    amounts(prefix) { const o = {}; for (const [k, v] of totals().t) if (k.startsWith(prefix)) o[k.slice(prefix.length)] = v; return o; },
    tune(t, player) {
      const s = totals(); if (!from.size) return;
      for (const [id, v] of s.t) EFFECT_KINDS[id]?.tune?.(t, v);
      for (const f of s.tunes) { try { f(t, player); } catch (e) { console.error('[effect]', e); } }
    },
    tick(dt) { for (const [source, r] of from) if (r.left != null && (r.left -= dt) <= 0) E.clear(source); },
    // checkpoint rewind (World): what each source gave, and how long it still lasts
    image: () => [...from].map(([k, r]) => [k, { ...r }]),
    restore(img) { from.clear(); for (const [k, r] of img) from.set(k, { ...r }); sums = null; E.version++; },
  };
  return E;
}
