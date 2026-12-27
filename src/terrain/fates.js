// What in a level can take a block away from its neighbours during play: rules, cutscenes and challenge pieces that move it, show it, hide it
// or destroy it. Land that can go by itself is never drawn as one shape with land that stays (terrain/joins.js), so nothing has to be redrawn
// in the middle of play, and a seam never appears where there was none.
//   fatesOf(level, defOf) -> (part) => '' nothing does | text: the same text means the same things take both parts, together | null: it can go all by itself
// Read from the level as it was made; a part's own $motion, $hidden and signals are joins.js's business.
import { namesOfPart } from '../logic/Groups.js';

const TAKES = new Set(['appear', 'vanish', 'toggle', 'open', 'close', 'lock', 'unlock', 'teleport']); // a rule's actions that move, show or hide what they name
const SELF = new Set(['@self', '@it', '@trigger', 'self', 'it']); // the one part that set the rule off
const ANY = new Set(['stoodOn', 'hit']); // without a group, these can be set off by any piece there is
const SHOWS = /^ch_(timer_bell|gem_ring|hoop|clock_switch)$/; // challenge pieces that show one group and hide another
export const showsGroups = (p) => SHOWS.test(p?.type);
const list = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v]), names = (v) => list(v).flat(3).filter((x) => typeof x === 'string').map((x) => x.trim()).filter(Boolean);

export function fatesOf(level, defOf) {
  const takes = [], add = (refs, each = false) => { if (refs.length) takes.push({ refs: new Set(refs), each }); }; // each: every part it names goes on its own
  const rules = list(level?.ext?.rules).filter((r) => r?.when && typeof r.when === 'object'), acts = (r) => [...list(r.then), ...list(r.else)].filter((a) => a && typeof a === 'object');
  const starts = (r) => { const g = names(r.when.group); return g.length ? g : ANY.has(r.when.on) ? ['*'] : []; };
  for (const r of rules) for (const a of acts(r)) {
    const kills = a.do === 'hurt' && (a.ko || a.value === 'ko' || a.value === 'knockout');
    if (!kills && !TAKES.has(a.do)) continue;
    const to = names(a.do === 'teleport' ? a.who : a.entity ?? a.group ?? a.target ?? (kills ? a.who : null));
    add(to.filter((n) => !SELF.has(n)));
    if (to.some((n) => SELF.has(n))) for (const q of [r, ...rules.filter((q) => acts(q).some((b) => b.do === 'runRule' && [r.id, r.name].includes(b.rule ?? b.value)))]) add(starts(q).filter((n) => !SELF.has(n)), true);
  }
  for (const c of Object.values(level?.ext?.cutscenes || {})) for (const t of list(c?.tracks)) {
    const keys = t?.kind === 'actor' ? list(t.keys).filter((k) => k && typeof k === 'object') : [], moves = keys.some((k) => !['emote', 'appear', 'vanish'].includes(k.do));
    if (moves || keys.some((k) => k.do !== 'emote')) add(names(t.target), moves); // actors walk to the same place one by one, not as a block
  }
  for (const p of level?.parts || []) if (showsGroups(p)) { add(names(p.props?.group)); add(names(p.props?.hide)); }
  return (part) => {
    if (!takes.length) return '';
    const own = new Set(['*', ...namesOfPart(part, defOf(part))]), hits = []; if (part.props?.name) own.add(String(part.props.name).trim());
    for (let i = 0; i < takes.length; i++) if ([...takes[i].refs].some((n) => own.has(n))) { if (takes[i].each) return null; hits.push(i); }
    return hits.join();
  };
}
