import { projectProgress } from '../../game/PlaySettings.js';
// W3-07 Home kit: persistent state (ctx.save.data.home inside a game; a per-level memory fallback in editor test play, so a
// test session keeps your house across plays until the page reloads). One object, compact arrays, versioned.
//   home = { v, day, hour, sparks, bag:{id:n}, rec:{id:{n, big}}, museum:{id:day}, plots:{name:{items:[[fid,x,y,z,yaw4,layer,variant]], wall, floor}},
//            garden:{bed:[[cropId|'', grown, watered, giant, picks] per tile]}, friends:{name:{h, talk, gift, req}}, mail:[{from, text, item, n, day}],
//            stats:{caught, dug, harvested, sold, donated, crafted}, highs:{arcade, hoop}, daily:{key:day}, wxNext, given:{plot:true}, seen:{id:true} }
// Bag ids: fish_* bug_* find_* crop_* seed_* good_* junk_* plus 'f:<furnitureId>' (stored furniture) and 'w:<finishId>' (finishes).
import { itemInfo } from './data/nature.js';

const MEM = new Map(); // level name -> home (editor test play)
export const HOME_V = 1;
export function emptyHome() {
  return { v: HOME_V, day: 1, hour: 8, sparks: 0, bag: {}, rec: {}, museum: {}, plots: {}, garden: {}, friends: {}, mail: [], stats: {}, highs: {}, daily: {}, fair:{}, wxNext: null, given: {}, seen: {}, cracks: {} };
}
function fill(h) {
  const e = emptyHome(); if (!h || typeof h !== 'object') return e;
  for (const k of Object.keys(e)) if (h[k] == null || typeof h[k] !== typeof e[k] || Array.isArray(h[k]) !== Array.isArray(e[k])) h[k] = e[k];
  h.v = HOME_V; return h;
}
export function openHome(ctx) {
  const save = projectProgress(ctx);
  if (save) { save.data.home = fill(save.data.home); return { home: save.data.home, persistent: !!save.active, commit: () => { try { save.commit(); } catch (e) {} } }; }
  const key = String(ctx.level?.name || 'level');
  if (!MEM.has(key)) MEM.set(key, emptyHome());
  return { home: fill(MEM.get(key)), persistent: false, commit: () => {} };
}
export function resetMemoryHome(name) { if (name == null) MEM.clear(); else MEM.delete(String(name)); }

// ------------------------------------------------------------------ bag
export function createBag(home, onChange) {
  const B = {
    count: (id) => +home.bag[id] || 0,
    add(id, n = 1) { if (!id || !(n > 0)) return 0; home.bag[id] = B.count(id) + n; onChange?.('add', id, n); return home.bag[id]; },
    take(id, n = 1) { const c = B.count(id); if (c < n) return false; const left = c - n; if (left) home.bag[id] = left; else delete home.bag[id]; // Unmodified stock is used first by ordinary shops and recipes.
      // A sale cannot leave a stale customised piece behind to reappear on purchase.
      if(id.startsWith('f:')&&home.keeps?.length){
        let kept=0;home.keeps=home.keeps.filter(r=>'f:'+r[0]!==id||++kept<=left);
      }
      onChange?.('take', id, n); return true; },
    list(pred) { return Object.entries(home.bag).filter(([id, n]) => n > 0 && (!pred || pred(id))).map(([id, n]) => ({ id, n, info: infoOf(id) })); },
    kinds: (kind) => B.list((id) => kindOf(id) === kind),
  };
  return B;
}
export function kindOf(id) {
  const s = String(id || '');
  if (s.startsWith('f:')) return 'furniture'; if (s.startsWith('w:')) return 'finish';
  const p = s.split('_')[0]; return { fish: 'fish', bug: 'bug', find: 'find', crop: 'crop', seed: 'seed', good: 'good', junk: 'junk' }[p] || 'other';
}
export function infoOf(id) { return itemInfo(id); }

// ------------------------------------------------------------------ seeded helpers
export function hash(s) { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function seeded(seed) { let a = hash(seed) || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function pickWeighted(rnd, list, w) { let tot = 0; for (const x of list) tot += Math.max(0, w(x)); if (tot <= 0) return list[Math.floor(rnd() * list.length)] || null; let r = rnd() * tot; for (const x of list) { r -= Math.max(0, w(x)); if (r <= 0) return x; } return list[list.length - 1] || null; }
