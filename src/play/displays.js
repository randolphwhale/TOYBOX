// ctx.displays: which on-screen displays may be seen right now. One answer for every display, from the maker's Systems & displays
// list (settings.systems, already merged by game/forPlay.js) and the rules that ran since the level started. ui/hud/displayGate.js
// carries it out on the page; this file has no DOM so rules, tests and other systems can ask.
//   state(id)        'on' | 'rest' (Only when it matters, and nothing matters now: faded out but keeping its place) | 'off'
//   visible(id)      state is 'on'
//   needed(id)       can this mechanic stop Lad here? Then its display is never off for good (records: game/systemsList.js)
//   early(id)        should it be there before it is needed, such as a counter at 0?
//   set(id, on)      what the rule "show or hide a display" does; on = null gives it back to the maker's setting
//   tick(dt, words)  looks for things that matter. words(record) reads the display itself, for records without their own `watch`
//
// The promise (w, 2026-12-23): a display that Lad needs is never hidden completely. So Hidden gives way to a need, a rule that is still to
// show it gives way when the need is there, and while a rule hides it, it still pops up for a moment when it matters.
import { DISPLAYS, SYSTEM } from '../game/systemsList.js';
import { rowsOf } from '../game/systemsRecord.js';
import { neededIn, look } from '../game/systems.js';

const MOMENT = 3; // seconds a display stays after something mattered
const ask = (f, ctx, or = false) => { try { return f ? f(ctx, look) : or; } catch (e) { return or; } };

export function createDisplays(ctx) {
  const rows = rowsOf(ctx.level), ruled = new Map(), seen = new Set(), late = new Set(), last = new Map(), until = new Map();
  let time = 0, needs = null, next = 0;
  const here = () => (needs ??= neededIn({ ...ctx.level, settings: ctx.level?.settings || {} }, ctx.gameInfo?.runner?.game || null));
  const first = (id) => rows[id]?.first || SYSTEM[id]?.first;
  const cutscene = () => typeof document !== 'undefined' && document.documentElement.classList.contains('hz-cine');
  const start = (id) => { if (!seen.has(id)) { seen.add(id); until.set(id, time + MOMENT); } return true; };
  // has its moment come? (First appears). Once it was there it stays
  function begun(id) {
    const s = SYSTEM[id]; if (seen.has(id)) return true;
    const f = first(id);
    if (f === 'rule') return D.needed(id) && (late.has(id) || ask(s.now || s.needs, ctx, !s.now && !s.needs)) && start(id);
    return (f === 'start' || !s.needs || late.has(id) || !!ask(s.needs, ctx, true)) && start(id);
  }
  const D = {
    version: 0, ruled,
    row: (id) => rows[id] || {},
    needed: (id) => here().has(id) || late.has(id),
    set(id, on) { if (id === 'sparks' && on !== false) id = 'coins'; /* rules from when shops took sparks */ if (!SYSTEM[id]) return false; if (on == null) ruled.delete(id); else { ruled.set(id, !!on); if (on) until.set(id, time + MOMENT); else until.delete(id); } D.version++; return true; },
    state(id) {
      const s = SYSTEM[id], row = rows[id] || {}; if (!s) return 'on'; if (row.on === false || (s.optional && row.on !== true && !ruled.get(id))) return 'off';
      const moment = () => (time < (until.get(id) ?? -1) || ask(s.hold, ctx) ? 'on' : 'rest');
      if (ruled.get(id) && row.first === 'rule' && row.show === 'matters') return moment(); // the rule was its first appearance
      if (ruled.has(id)) return ruled.get(id) ? 'on' : ask(s.urgent, ctx) ? 'on' : D.needed(id) && !cutscene() ? moment() : 'off';
      if (row.show === 'never') return ask(s.urgent, ctx) ? 'on' : 'off';
      if (row.show === 'hide' && !D.needed(id)) return 'off';
      if (!begun(id)) return 'off';
      return row.show === 'matters' ? moment() : 'on';
    },
    visible: (id) => D.state(id) === 'on',
    early: (id) => D.state(id) !== 'off' && !!SYSTEM[id]?.early && (ruled.get(id) === true || rows[id]?.first === 'start'),
    tick(dt, words) {
      time += dt; if (time < next) return; next = time + 0.1;
      for (const s of DISPLAYS) {
        const id = s.id, r = rows[id];
        if (s.now && !late.has(id) && !here().has(id) && ask(s.now, ctx)) { late.add(id); D.version++; }
        if (r?.show !== 'matters' && ruled.get(id) !== false) continue; // the others need no watching
        const v = s.watch ? String(ask(s.watch, ctx, '')) : words?.(s) ?? '';
        if (last.has(id) && last.get(id) !== v) until.set(id, time + MOMENT);
        last.set(id, v);
      }
    },
  };
  return D;
}
