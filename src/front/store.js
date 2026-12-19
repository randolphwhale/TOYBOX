// W5a-FRONT: front-end memory 'toybox.front.v1' (try / catch, in-memory fallback: localStorage may throw on every call).
//   { firstRun: { done, scheme: 'km'|'th', choice: 'learn'|'play'|'build'|'skip', at }, lastGame: gameId, lastPlayedAt }
// Settings > Data > "Show the first-run questions again" clears firstRun. The settings themselves live in toybox.settings.v1 (App.js).
export const FRONT_KEY = 'toybox.front.v1';
let mem = null;
export function readFront() {
  let o = mem;
  try { const s = localStorage.getItem(FRONT_KEY); if (s) o = JSON.parse(s); } catch (e) {}
  return o && typeof o === 'object' ? o : {};
}
export function writeFront(patch) {
  const next = { ...readFront(), ...patch }; mem = next;
  try { localStorage.setItem(FRONT_KEY, JSON.stringify(next)); } catch (e) {}
  return next;
}
// raw localStorage helpers that never throw (Settings > Data)
export function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
export function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
export function lsDel(k) { try { localStorage.removeItem(k); return true; } catch (e) { return false; } }
export function lsKeys(prefix = 'toybox.') { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(prefix)) out.push(k); } } catch (e) {} return out.sort(); }
export function lsUsage() { let used = 0; for (const k of lsKeys('')) used += (k.length + (lsGet(k) || '').length) * 2; return { used, quota: 5 * 1024 * 1024 }; }
// Maker School progress ring (toybox.school.v1, W5a-SCHOOL): counts lessons marked done; tolerant of the exact shape
export function schoolProgress() {
  try {
    const o = JSON.parse(lsGet('toybox.school.v1') || 'null'); if (!o || typeof o !== 'object') return { done: 0, total: 0 };
    const map = o.lessons || o.done || o.progress || {}; const vals = Array.isArray(map) ? map : Object.values(map);
    const done = Array.isArray(map) && typeof map[0] === 'string' ? map.length : vals.filter((v) => v === true || (v && typeof v === 'object' && (v.done || v.completed || v.at))).length;
    const total = +o.total || 0;
    return { done, total };
  } catch (e) { return { done: 0, total: 0 }; }
}
