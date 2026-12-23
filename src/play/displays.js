// ctx.displays: which on-screen displays may be seen right now. One answer for every display, from the maker's Systems & displays
// list (settings.systems, already merged by game/forPlay.js) and the rules that ran since the level started. ui/hud/displayGate.js
// carries it out on the page; this file has no DOM so rules, tests and other systems can ask.
//   visible(id)      show it if it has something to show?
//   mode(id)         'show' | 'hide' | 'auto': for a display that chooses its own moment
//   set(id, on)      what the rule "show or hide a display" does; on = null gives it back to the maker's setting
import { SYSTEM } from '../game/systemsList.js';
import { rowsOf } from '../game/systemsRecord.js';

export function createDisplays(ctx) {
  const rows = rowsOf(ctx.level), ruled = new Map(), seen = new Set();
  // Auto comes at the display's usual moment, Show at once, and a maker's own “First appears” wins over both
  const first = (id) => rows[id]?.first || (rows[id]?.show === 'show' ? 'start' : SYSTEM[id]?.first);
  const D = {
    version: 0, ruled,
    row: (id) => rows[id] || {},
    set(id, on) { if (!SYSTEM[id]) return false; if (on == null) ruled.delete(id); else ruled.set(id, !!on); D.version++; return true; },
    mode(id) {
      if (rows[id]?.on === false) return 'hide';
      if (ruled.has(id)) return ruled.get(id) ? 'show' : 'hide';
      if (rows[id]?.first === 'rule') return 'hide';
      return rows[id]?.show || 'auto';
    },
    visible(id) {
      const s = SYSTEM[id], m = D.mode(id); if (m === 'hide') return false;
      if (!s || ruled.has(id) || seen.has(id)) return true;
      if (first(id) === 'start' || !s.needs) return true;
      let ok = false; try { ok = !!s.needs(ctx); } catch (e) { ok = true; }
      if (ok) seen.add(id); // once needed it stays
      return ok;
    },
    // should a counter that normally waits for its first item be there at 0?
    early: (id) => D.mode(id) !== 'hide' && !!SYSTEM[id]?.early && (ruled.get(id) === true || ((rows[id]?.first || rows[id]?.show) && first(id) === 'start')),
  };
  return D;
}
