// W5a-SCHOOL. Maker School progress book: localStorage 'toybox.school.v1' (try / catch, in-memory fallback when storage throws).
//   { v: 1,
//     done: { <lessonId>: { at, best (s), runs, hands?: ['km'|'th'] } },     lessons finished (best = fastest run in seconds)
//     stickers: { <trackId>: at }, diploma: at | 0,                            track stickers + the Maker Diploma (all tracks)
//     current: { id, step, scratch (level JSON), startedAt, t (s spent) } | null,   the lesson in progress (resume after reload)
//     tips: { <toolId>: 1 }, chips: { <chipId>: uses }, help: { off: bool } }  Wing C (first-use tips, suggestion chips)
// Readers outside the school chunk (front end progress ring) may JSON.parse the key themselves: `done` keys count, `diploma` > 0.
export const SCHOOL_KEY = 'toybox.school.v1';
let mem = null;
const blank = () => ({ v: 1, done: {}, stickers: {}, diploma: 0, current: null, tips: {}, chips: {}, help: {} });
function norm(o) {
  const d = blank();
  if (!o || typeof o !== 'object') return d;
  for (const k of ['done', 'stickers', 'tips', 'chips', 'help']) if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) d[k] = o[k];
  d.diploma = +o.diploma || 0;
  d.current = o.current && typeof o.current === 'object' && typeof o.current.id === 'string' ? o.current : null;
  return d;
}
export function readSchool() {
  if (mem) return mem;
  let raw = null; try { raw = globalThis.localStorage?.getItem(SCHOOL_KEY) ?? null; } catch (e) { raw = null; }
  try { mem = norm(raw ? JSON.parse(raw) : null); } catch (e) { mem = blank(); }
  return mem;
}
export function writeSchool(d = mem) {
  mem = norm(d);
  if (typeof CustomEvent === 'function') globalThis.dispatchEvent?.(new CustomEvent('toybox-school-award', {detail:{stickers:mem.stickers,diploma:mem.diploma}}));
  try { globalThis.localStorage?.setItem(SCHOOL_KEY, JSON.stringify(mem)); return true; } catch (e) { return false; }
}
export function updateSchool(fn) { const d = readSchool(); try { fn(d); } catch (e) { console.warn('[school] update', e); } writeSchool(d); return d; }
export function resetSchool() { mem = blank(); writeSchool(mem); return mem; }
export const isDone = (id) => !!readSchool().done[id];
export const doneCount = (ids) => ids.filter((id) => isDone(id)).length;
// for tests: forget the cached copy (the next read goes to storage again)
export function _forget() { mem = null; }
